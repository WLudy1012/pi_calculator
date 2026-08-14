'use strict';

// 工作线程：计算 Chudnovsky 二分法在 [start, end) 区间的三元组。
const { parentPort } = require('worker_threads');
const { bs } = require('./chudnovsky.js');

parentPort.on('message', (msg) => {
  if (msg && msg.type === 'bs') {
    const [P, Q, T] = bs(BigInt(msg.start), BigInt(msg.end));
    // BigInt 以字符串回传，避免结构化克隆兼容问题
    parentPort.postMessage({ id: msg.id, P: P.toString(), Q: Q.toString(), T: T.toString() });
  }
});
