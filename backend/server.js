'use strict';

/**
 * 圆周率 π 计算器 —— 后端服务
 * 零第三方依赖，仅使用 Node.js 内置模块（http / fs / path / worker_threads / os）。
 *
 * 计算引擎：
 *   - chudnovsky  二分法（默认，最快，单线程）
 *   - multi       Chudnovsky 求和树多线程并行（worker_threads）
 *   - spigot      Rabinowitz–Wagon 流式算法（慢，教学用）
 *
 *   - 前端静态资源：http://127.0.0.1:3000/
 *   - 计算 API：     GET /api/pi?digits=100&engine=chudnovsky
 *   - 硬件/加速状态：GET /api/info
 *   - 配置查询：     GET /api/limits
 *   - 健康检查：     GET /api/health
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const { computePiChudnovsky } = require('./chudnovsky.js');
const { computePiSpigot } = require('./spigot.js');
const { computePiMT, workerCount } = require('./pi-pool.js');
const { detectGPU, detectNPU, cpuInfo } = require('./detect.js');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = parseInt(process.env.PORT || '3000', 10);
const MAX_DIGITS = parseInt(process.env.MAX_DIGITS || '200000', 10);

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const ENGINES = ['chudnovsky', 'multi', 'spigot'];

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(FRONTEND_DIR, filePath);

  if (!fullPath.startsWith(FRONTEND_DIR + path.sep) && fullPath !== FRONTEND_DIR) {
    sendJSON(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      sendJSON(res, 404, { error: 'Not found: ' + pathname });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) req.destroy();
    });
    req.on('end', () => resolve(data));
    req.on('error', () => resolve(''));
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host || HOST + ':' + PORT}`);
  const pathname = decodeURIComponent(parsed.pathname || '/');

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (pathname === '/api/health') {
    sendJSON(res, 200, { status: 'ok', uptime: Math.round(process.uptime()) });
    return;
  }

  if (pathname === '/api/limits') {
    sendJSON(res, 200, { maxDigits: MAX_DIGITS });
    return;
  }

  if (pathname === '/api/info') {
    sendJSON(res, 200, {
      cpu: cpuInfo(),
      workers: workerCount(),
      gpu: detectGPU(),
      npu: detectNPU(),
      engines: ENGINES,
      maxDigits: MAX_DIGITS,
    });
    return;
  }

  if (pathname === '/api/pi') {
    if (req.method !== 'GET' && req.method !== 'POST') {
      sendJSON(res, 405, { error: 'Method not allowed' });
      return;
    }

    let digitsParam = parsed.searchParams.get('digits');
    let engine = parsed.searchParams.get('engine') || 'chudnovsky';

    if (req.method === 'POST') {
      const body = await readBody(req);
      try {
        const obj = JSON.parse(body || '{}');
        if (obj && obj.digits !== undefined) digitsParam = obj.digits;
        if (obj && obj.engine) engine = obj.engine;
      } catch (_) { /* 忽略非 JSON 请求体 */ }
    }

    if (!ENGINES.includes(engine)) {
      sendJSON(res, 400, { error: `engine 必须是 ${ENGINES.join(' / ')} 之一`, engines: ENGINES });
      return;
    }

    const digits = parseInt(digitsParam, 10);
    if (!Number.isInteger(digits) || digits < 1 || digits > MAX_DIGITS) {
      sendJSON(res, 400, {
        error: `digits 必须是 1 到 ${MAX_DIGITS} 之间的整数`,
        maxDigits: MAX_DIGITS,
      });
      return;
    }

    const start = process.hrtime.bigint();
    let pi;
    try {
      if (engine === 'multi') {
        pi = await computePiMT(digits);
      } else if (engine === 'spigot') {
        pi = computePiSpigot(digits);
      } else {
        pi = computePiChudnovsky(digits);
      }
    } catch (err) {
      sendJSON(res, 500, { error: '计算失败：' + err.message });
      return;
    }
    const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;

    sendJSON(res, 200, {
      pi,
      digits,
      engine,
      elapsedMs: Math.round(elapsedMs * 100) / 100,
      maxDigits: MAX_DIGITS,
    });
    return;
  }

  serveStatic(req, res, pathname);
});

server.listen(PORT, HOST, () => {
  console.log('============================================');
  console.log('  圆周率 π 计算器已启动');
  console.log(`  前端页面  http://${HOST}:${PORT}`);
  console.log(`  计算 API  http://${HOST}:${PORT}/api/pi?digits=100&engine=chudnovsky`);
  console.log(`  最大位数  ${MAX_DIGITS}`);
  console.log(`  CPU 核数  ${cpuInfo().cores}（可用工作线程 ${workerCount()}）`);
  console.log('============================================');
});
