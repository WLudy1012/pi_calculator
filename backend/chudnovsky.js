'use strict';

/**
 * Chudnovsky 算法（二进制分割 / binary splitting）。
 * 相比 spigot 的 O(n^2)，本算法约 O(n log^2 n)，且求和树可拆分为
 * 相互独立的子区间，便于在多线程间并行计算后归并。
 */

const C = 640320n;
const C3_OVER_24 = (C ** 3n) / 24n; // 精确整除
const A0 = 13591409n;
const B = 545140134n;
const DIGITS_PER_TERM = 14.1816474627254776555;

/** 大整数开平方（牛顿迭代），返回 floor(sqrt(n)) */
function isqrt(n) {
  if (n < 2n) return n;
  const bits = n.toString(2).length;
  let x = 1n << BigInt(Math.ceil(bits / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

/**
 * 二进制分割：返回区间 [a, b) 的三元组 [P, Q, T]。
 * 相邻区间可归并：P=P1*P2, Q=Q1*Q2, T=Q2*T1 + P1*T2。
 */
function bs(a, b) {
  if (b - a === 1n) {
    if (a === 0n) {
      return [1n, 1n, A0];
    }
    const P = (6n * a - 5n) * (2n * a - 1n) * (6n * a - 1n);
    const Q = a * a * a * C3_OVER_24;
    let T = P * (A0 + B * a);
    if (a & 1n) T = -T;
    return [P, Q, T];
  }
  const m = (a + b) >> 1n;
  const [P1, Q1, T1] = bs(a, m);
  const [P2, Q2, T2] = bs(m, b);
  return [P1 * P2, Q1 * Q2, Q2 * T1 + P1 * T2];
}

/** 归并任意数量的三元组（按顺序），供多线程结果汇总使用 */
function mergeTriples(triples) {
  let [P, Q, T] = triples[0];
  for (let i = 1; i < triples.length; i++) {
    const [P2, Q2, T2] = triples[i];
    T = Q2 * T + P * T2;
    Q = Q * Q2;
    P = P * P2;
  }
  return [P, Q, T];
}

/**
 * 计算圆周率，返回 "3.14159..."，含 `digits` 位可靠小数。
 */
function computePiChudnovsky(digits) {
  const terms = Math.floor(digits / DIGITS_PER_TERM) + 2;
  const [P, Q, T] = bs(0n, BigInt(terms));
  const sqrtC = isqrt(10005n * 10n ** BigInt(2 * digits));
  const piInt = (Q * 426880n * sqrtC) / T;
  const s = piInt.toString();
  return s[0] + '.' + s.slice(1);
}

module.exports = { computePiChudnovsky, bs, mergeTriples, isqrt, DIGITS_PER_TERM };
