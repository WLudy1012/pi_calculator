'use strict';

/**
 * Rabinowitz–Wagon spigot 算法（纯整数、逐位流式）。
 * O(n²) 时间复杂度，主要用于教学对比；大规模计算请用 Chudnovsky。
 */

const GUARD = 10; // 末位（尤其 9 的连续段）不可靠，多算保护位后截断

function spigotRaw(n) {
  const len = Math.floor((10 * (n + 1)) / 3) + 1;
  const A = new Array(len).fill(2);
  let nines = 0;
  let predigit = 0;
  let out = '';

  for (let j = 0; j < n + 1; j++) {
    let q = 0;
    for (let i = len; i > 0; i--) {
      const x = 10 * A[i - 1] + q * i;
      A[i - 1] = x % (2 * i - 1);
      q = Math.floor(x / (2 * i - 1));
    }
    A[0] = q % 10;
    q = Math.floor(q / 10);
    if (q === 9) {
      nines += 1;
    } else if (q === 10) {
      out += String(predigit + 1);
      for (let k = 0; k < nines; k += 1) out += '0';
      predigit = 0;
      nines = 0;
    } else {
      out += String(predigit);
      predigit = q;
      if (nines !== 0) {
        for (let k = 0; k < nines; k += 1) out += '9';
        nines = 0;
      }
    }
  }
  out += String(predigit);
  return out.slice(1);
}

function computePiSpigot(digits) {
  const raw = spigotRaw(digits + GUARD);
  return raw[0] + '.' + raw.slice(1, 1 + digits);
}

module.exports = { computePiSpigot };
