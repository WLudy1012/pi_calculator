'use strict';

/**
 * 多线程计算池：把 Chudnovsky 二分法的求和区间拆成若干子区间，
 * 分发给 worker_threads 并行计算，再按顺序归并三元组。
 * 区间按 sqrt 切分以均衡负载（区间成本 ≈ b² - a²）。
 */

const { Worker } = require('worker_threads');
const os = require('os');
const path = require('path');
const { mergeTriples, isqrt, DIGITS_PER_TERM, computePiChudnovsky } = require('./chudnovsky.js');

const WORKER_FILE = path.join(__dirname, 'pi-worker.js');

let pool = null;
let nextId = 1;
let queue = Promise.resolve(); // 串行化多线程请求，避免同一 worker 被并发占用

function workerCount() {
  let n = 1;
  try {
    n = os.availableParallelism ? os.availableParallelism() : os.cpus().length;
  } catch (_) { /* ignore */ }
  if (!n || n < 1) n = 1;
  const cap = parseInt(process.env.MAX_WORKERS || '8', 10) || 8;
  return Math.max(1, Math.min(n, cap));
}

function ensurePool() {
  if (!pool) {
    const count = workerCount();
    const workers = [];
    for (let i = 0; i < count; i++) {
      const w = new Worker(WORKER_FILE);
      w.on('error', (e) => console.error('[worker] error:', e.message));
      workers.push(w);
    }
    pool = { workers, count };
    console.log(`[pi-pool] 已创建 ${count} 个工作线程`);
  }
  return pool;
}

function runChunk(worker, start, end) {
  return new Promise((resolve) => {
    const id = nextId++;
    const handler = (msg) => {
      if (msg && msg.id === id) {
        worker.off('message', handler);
        resolve([BigInt(msg.P), BigInt(msg.Q), BigInt(msg.T)]);
      }
    };
    worker.on('message', handler);
    worker.postMessage({ type: 'bs', start: String(start), end: String(end), id });
  });
}

/**
 * 多线程计算圆周率，返回 "3.14159..."（含 digits 位可靠小数）。
 */
function computePiMT(digits) {
  const run = async () => {
    const terms = Math.floor(digits / DIGITS_PER_TERM) + 2;
    const p = ensurePool();
    const W = Math.min(p.count, terms);

    if (W <= 1) {
      return computePiChudnovsky(digits);
    }

    // sqrt 负载均衡边界
    const bounds = [0];
    for (let i = 1; i < W; i++) bounds.push(Math.round(terms * Math.sqrt(i / W)));
    bounds.push(terms);

    const tasks = [];
    for (let i = 0; i < W; i++) {
      const s = bounds[i];
      const e = bounds[i + 1];
      if (e <= s) continue;
      tasks.push(runChunk(p.workers[i], s, e));
    }

    const triples = await Promise.all(tasks);
    const [P, Q, T] = mergeTriples(triples);

    const sqrtC = isqrt(10005n * 10n ** BigInt(2 * digits));
    const piInt = (Q * 426880n * sqrtC) / T;
    const s = piInt.toString();
    return s[0] + '.' + s.slice(1);
  };

  const result = queue.then(run, run);
  queue = result.then(() => {}, () => {});
  return result;
}

module.exports = { computePiMT, workerCount, ensurePool };
