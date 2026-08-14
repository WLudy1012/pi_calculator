# 圆周率 π 计算器

前后端分离的圆周率计算程序，前端运行于 `http://127.0.0.1:3000`，后端提供 REST API。零第三方依赖，仅使用 Node.js 内置模块（含 `worker_threads`）。

## 目录结构

```
pi-calculator/
├── backend/
│   ├── server.js        # 后端：HTTP 服务 + API + 静态资源托管
│   ├── chudnovsky.js    # Chudnovsky 算法（二进制分割）
│   ├── spigot.js        # Rabinowitz–Wagon 流式算法
│   ├── pi-worker.js     # 工作线程（计算二分法子区间）
│   ├── pi-pool.js       # 多线程池（worker_threads）
│   └── detect.js        # CPU/GPU/NPU 硬件检测
├── frontend/
│   ├── index.html       # 页面
│   ├── style.css        # 样式
│   └── app.js           # 交互逻辑
├── package.json
└── README.md
```

## 启动

```bash
cd pi-calculator
npm start            # 或 node backend/server.js
```

访问 <http://127.0.0.1:3000>。

## 计算引擎

| 引擎 | 参数值 | 算法 | 说明 |
| --- | --- | --- | --- |
| Chudnovsky | `chudnovsky` | 二进制分割 | 默认，最快，约 O(n log²n) |
| 多线程 | `multi` | Chudnovsky 求和树并行 | worker_threads 拆分区间并行归并 |
| Spigot | `spigot` | 流式逐位 | O(n²)，教学对比用 |

## API

### `GET /api/pi?digits=N&engine=chudnovsky`

计算圆周率到 `N` 位小数。`engine` 可选（默认 `chudnovsky`）。

```json
{ "pi": "3.14159265...", "digits": 100, "engine": "chudnovsky", "elapsedMs": 0.32, "maxDigits": 200000 }
```

### `GET /api/info`

返回硬件与加速状态：

```json
{
  "cpu": { "cores": 8, "arch": "arm64", "platform": "android" },
  "workers": 8,
  "gpu": { "name": "Qualcomm Adreno", "openclAvailable": false, "reason": "无 OpenCL ICD…" },
  "npu": { "name": "Qualcomm QNN / Hexagon HTP", "usableForPi": false, "reason": "仅面向神经网络…" },
  "engines": ["chudnovsky", "multi", "spigot"],
  "maxDigits": 200000
}
```

另有 `GET /api/limits` 与 `GET /api/health`。

## 关于加速的实测结论（重要）

本机（Termux / Android · arm64 · 8 核）实测：

| 场景 | 耗时 |
| --- | --- |
| Chudnovsky 20 万位（单线程） | **0.74 s** |
| Chudnovsky 20 万位（8 线程并行求和） | 0.84 s |
| Spigot 4000 位 | 0.8 s（对比：Chudnovsky 仅 2.4 ms） |

- **CPU 多线程**：已实现 `worker_threads` 池，把 Chudnovsky 二分法求和树拆成 8 个区间并行计算再归并，结果与单线程逐位一致。但**实测并无加速**——原因是 Chudnovsky 的耗时约 **77% 在大整数开方（`isqrt(10005·10^2N)`）**，而该步骤（以及最终除法）是**串行**的单次大整数运算，Node 的 BigInt 无法跨线程拆分；可并行的求和部分只占 ~17%，因此被 Amdahl 定律限制，并行开销反而使整体略慢。
- **GPU**：检测到 Qualcomm Adreno GPU 及其驱动库，但系统**未注册 OpenCL ICD、且无渲染设备节点**，Node 无法访问 GPU 计算。若浏览器支持 WebGPU，理论上可在前端用 compute shader 做并行算术，但任意精度（千位级）大整数在 GPU 上需自实现多字乘法/除法，工程量大且通常无优势，故未实现。
- **NPU**：检测到 Qualcomm QNN / Hexagon HTP，但 NPU 只做神经网络张量推理（矩阵乘/卷积），**与任意精度整数级数求 π 的工作负载不匹配**，无法加速本程序。

结论：在 Node 单进程 + 系统 BigInt 的前提下，**单线程 Chudnovsky 已接近可达到的最优**（比 spigot 快约 330 倍）。真正的大规模并行加速（如 y-cruncher）依赖并行 FFT 大整数乘法，需要原生模块或 C/C++ 库，超出纯 Node 内置能力。

## 配置

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 监听地址 |
| `PORT` | `3000` | 端口（前端即运行于该端口） |
| `MAX_DIGITS` | `200000` | 允许的最大小数位数 |
| `MAX_WORKERS` | `8` | 多线程池大小上限 |

```bash
PORT=3000 MAX_DIGITS=1000000 MAX_WORKERS=8 node backend/server.js
```
