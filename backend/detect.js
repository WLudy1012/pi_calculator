'use strict';

// 硬件/加速器检测：启动时探测一次，供 /api/info 与前端展示。

const fs = require('fs');
const os = require('os');

function exists(p) {
  try { return fs.existsSync(p); } catch (_) { return false; }
}

function detectGPU() {
  const icdDirs = [
    '/system/etc/OpenCL/vendors',
    '/etc/OpenCL/vendors',
    '/vendor/etc/OpenCL/vendors',
  ];
  const renderNode =
    exists('/dev/dri') || exists('/dev/kgsl') || exists('/dev/mali0') || exists('/dev/renderD128');
  const adrenoLib =
    exists('/vendor/lib64/libOpenCL_adreno.so') ||
    exists('/system/vendor/lib64/libOpenCL_adreno.so') ||
    exists('/system/lib64/libOpenCL_adreno.so');
  const hasICD = icdDirs.some(exists);

  return {
    name: adrenoLib ? 'Qualcomm Adreno' : (renderNode ? 'GPU（存在渲染节点）' : '未检测到 GPU'),
    openclAvailable: hasICD && renderNode,
    reason: hasICD
      ? (renderNode ? 'OpenCL 可用' : '有 OpenCL 库但无渲染设备节点')
      : '无 OpenCL ICD（未注册 OpenCL 计算运行时），Node 无法访问 GPU 计算',
  };
}

function detectNPU() {
  const dirs = ['/vendor/lib64', '/system/vendor/lib64', '/system/lib64'];
  let hasQnn = false;
  for (const p of dirs) {
    try {
      if (exists(p) && fs.readdirSync(p).some((f) => f.startsWith('libQnn'))) { hasQnn = true; break; }
    } catch (_) { /* ignore */ }
  }
  return {
    name: hasQnn ? 'Qualcomm QNN / Hexagon HTP' : '未检测到 NPU',
    present: hasQnn,
    usableForPi: false,
    reason: 'NPU 面向神经网络张量推理，无法加速任意精度整数级数计算',
  };
}

function cpuInfo() {
  let cores = 1;
  try {
    cores = os.availableParallelism ? os.availableParallelism() : (os.cpus().length || 1);
  } catch (_) { /* ignore */ }
  return { cores: Math.max(1, cores), arch: process.arch, platform: process.platform };
}

module.exports = { detectGPU, detectNPU, cpuInfo };
