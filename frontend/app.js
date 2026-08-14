'use strict';

const digitsInput = document.getElementById('digits');
const rangeInput = document.getElementById('digits-range');
const engineSelect = document.getElementById('engine');
const calcBtn = document.getElementById('calc');
const resultCard = document.getElementById('result-card');
const piDisplay = document.getElementById('pi-display');
const statDigits = document.getElementById('stat-digits');
const statEngine = document.getElementById('stat-engine');
const statTime = document.getElementById('stat-time');
const copyBtn = document.getElementById('copy');
const historyCard = document.getElementById('history-card');
const historyList = document.getElementById('history-list');
const spinner = document.getElementById('spinner');
const maxDigitsEl = document.getElementById('max-digits');
const statusCpu = document.getElementById('status-cpu');
const statusWorkers = document.getElementById('status-workers');
const statusGpu = document.getElementById('status-gpu');
const statusNpu = document.getElementById('status-npu');

let maxDigits = 200000;

const ENGINE_NAMES = {
  chudnovsky: 'Chudnovsky',
  multi: '多线程',
  spigot: 'Spigot',
};

async function init() {
  try {
    const res = await fetch('/api/info');
    if (res.ok) {
      const info = await res.json();
      if (info.maxDigits) {
        maxDigits = info.maxDigits;
        maxDigitsEl.textContent = maxDigits;
        digitsInput.max = maxDigits;
        rangeInput.max = maxDigits;
        document.querySelectorAll('.preset').forEach((b) => {
          b.hidden = parseInt(b.dataset.digits, 10) > maxDigits;
        });
      }
      statusCpu.textContent = `${info.cpu.cores} 核 · ${info.cpu.arch}`;
      statusWorkers.textContent = `${info.workers} 个`;
      statusGpu.textContent = `${info.gpu.name} — ${info.gpu.openclAvailable ? 'OpenCL 可用' : '不可用'}（${info.gpu.reason}）`;
      statusNpu.textContent = `${info.npu.name} — 不适用于 π（${info.npu.reason}）`;
    }
  } catch (_) {
    /* 后端不可达时使用默认值 */
  }
}

function clampDigits(value) {
  return Math.min(maxDigits, Math.max(1, parseInt(value, 10) || 1));
}

function syncInputs(value) {
  const v = clampDigits(value);
  digitsInput.value = v;
  rangeInput.value = v;
  return v;
}

digitsInput.addEventListener('input', () => syncInputs(digitsInput.value));
rangeInput.addEventListener('input', () => syncInputs(rangeInput.value));
digitsInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') compute(syncInputs(digitsInput.value));
});
calcBtn.addEventListener('click', () => compute(syncInputs(digitsInput.value)));
document.querySelectorAll('.preset').forEach((b) => {
  b.addEventListener('click', () => compute(syncInputs(b.dataset.digits)));
});

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

function renderPi(pi) {
  const dot = pi.indexOf('.');
  if (dot === -1) return escapeHtml(pi);
  const int = escapeHtml(pi.slice(0, dot));
  const frac = escapeHtml(pi.slice(dot + 1));
  return `<span class="int">${int}</span><span class="dot">.</span>${frac}`;
}

async function compute(digits) {
  const engine = engineSelect.value;
  calcBtn.disabled = true;
  spinner.classList.remove('hidden');
  try {
    const res = await fetch(`/api/pi?digits=${digits}&engine=${engine}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    piDisplay.innerHTML = renderPi(data.pi);
    statDigits.textContent = data.digits.toLocaleString();
    statEngine.textContent = ENGINE_NAMES[data.engine] || data.engine;
    statTime.textContent = data.elapsedMs.toLocaleString();
    resultCard.classList.remove('hidden');
    addHistory(data);
  } catch (e) {
    alert('计算失败：' + e.message);
  } finally {
    calcBtn.disabled = false;
    spinner.classList.add('hidden');
  }
}

function addHistory(data) {
  historyCard.classList.remove('hidden');
  const li = document.createElement('li');
  const preview = data.pi.length > 60 ? data.pi.slice(0, 60) + '…' : data.pi;
  li.innerHTML =
    `<span class="h-digits">${data.digits.toLocaleString()} 位</span>` +
    `<span class="h-engine">${ENGINE_NAMES[data.engine] || data.engine}</span>` +
    `<span class="h-preview">${escapeHtml(preview)}</span>` +
    `<span class="h-time">${data.elapsedMs.toLocaleString()} ms</span>`;
  historyList.prepend(li);
  while (historyList.children.length > 20) historyList.lastChild.remove();
}

copyBtn.addEventListener('click', async () => {
  const text = piDisplay.textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = '已复制 ✓';
    setTimeout(() => { copyBtn.textContent = '复制'; }, 1500);
  } catch (_) {
    alert('复制失败，请手动选择复制');
  }
});

init();
