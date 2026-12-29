import { bank, random, seasons } from './bank.js';
import { shoal, swim, paintFish } from './koi.js';

const $ = (id) => document.getElementById(id);
const water = $('water');
const shore = $('bank');
const plants = $('plants');
const dialog = document.querySelector('dialog');
const hint = document.querySelector('.hint');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const { min, max, sin, cos, PI } = Math;
let w, h, fish;
let scale;
let season = 1,
  time = 0,
  last = 0,
  frame,
  paused = reduce.matches;
let food = [],
  ripples = [],
  lure,
  pointer,
  keyPoint;
let audio;

function surface(canvas, ratio) {
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  return c;
}

function ring(c, x, y, r, alpha) {
  c.save();
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(x, y, r * (1 - i * 0.18), r * (1 - i * 0.18) * 0.84, -0.17, 0, PI * 2);
    c.lineWidth = 1 + i * 0.3;
    c.strokeStyle = i % 2 ? '#ffffef' : '#39655d';
    c.globalAlpha = alpha * (i === 2 ? 0.24 : 0.56);
    c.stroke();
  }
  c.restore();
}

function paint(c, printing = false) {
  if (!printing) c.clearRect(0, 0, w, h);
  for (const f of fish) paintFish(c, f);
  for (const drop of ripples) {
    const age = time - drop.start;
    ring(c, drop.x, drop.y, 5 + drop.size * (1 - (1 - age / 2) ** 2), (1 - age / 2) ** 2);
  }
  const rand = random(131);
  const s = min(w, h) * 0.01;
  for (let i = 0; i < (season === 3 ? 85 : 22); i++) {
    const x = rand() * w + sin(time * 0.23 + i) * s * 2;
    const y = (rand() * h + time * s * (season === 3 ? 1 : 0.14)) % h;
    const a = rand() * PI + time * 0.12,
      k = s * (0.28 + 0.67 * rand());
    if (season === 1 && i % 3 === 1) ring(c, x, y, k * 3.6 + sin(time + i) * s, 0.28);
    c.beginPath();
    c.ellipse(x, y, k, k * (season === 3 ? 1 : 0.46), a, 0, PI * 2);
    c.fillStyle = ['#dc7d828c', '#e8918385', '#b74a22aa', '#ffffffbe'][season];
    c.fill();
  }
  if (printing) return;
  for (const t of food) {
    c.beginPath();
    c.arc(t.x, t.y, 2.7, 0, PI * 2);
    c.fillStyle = '#8d441e';
    c.fill();
    c.lineWidth = 0.9;
    c.strokeStyle = '#fce2a1';
    c.stroke();
  }
  if (keyPoint) ring(c, keyPoint.x, keyPoint.y, 14, 1);
}

function resize() {
  const width = water.clientWidth,
    height = water.clientHeight;
  if (!width || !height) return;
  // Budget backing-store pixels across three layers, including 3x phones.
  const ratio = min(devicePixelRatio, 4096 / max(width, height), Math.sqrt(5000000 / (width * height)));
  if (w === width && h === height && scale === ratio) return;
  const oldW = w, oldH = h;
  w = width;
  h = height;
  scale = ratio;
  if (!fish || (oldW < oldH * 0.95) !== (w < h * 0.95)) {
    fish = shoal(w, h);
    lure = keyPoint = pointer = null;
    food = [];
    ripples = [];
  } else if (oldW !== w || oldH !== h) {
    // Preserve the scene when the browser chrome or software keyboard moves.
    const layout = shoal(w, h);
    fish.forEach((f, i) => { f.len = layout[i].len; });
    for (const item of [...fish, ...food, ...ripples, lure, keyPoint, pointer]) {
      if (!item) continue;
      item.x *= w / oldW;
      item.y *= h / oldH;
    }
  }
  surface(water, ratio);
  bank(surface(shore, ratio), w, h, season, surface(plants, ratio));
  paint(water.getContext('2d'));
}
function animate(now) {
  frame = requestAnimationFrame(animate);
  if (now - last < 30) return;
  const dt = min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  food = food.filter((t) => time - t.start < 12);
  ripples = ripples.filter((t) => time - t.start < 2);
  if (lure && time - lure.start > 1.7) lure = null;
  for (const f of fish) {
    swim(f, fish, w, h, dt, time, food, lure);
    if (f.jaw === 1) ripple(f, 40);
  }
  paint(water.getContext('2d'));
}
function playback() {
  cancelAnimationFrame(frame);
  $('pause').setAttribute('aria-pressed', paused);
  $('pause').title = $('pause').querySelector('span').textContent = paused ? '继续' : '定格';
  hint.textContent = paused ? '已定格　·　点 ▷ 继续游动' : '轻点投食　·　拖动引鱼';
  if (!paused && !document.hidden && !dialog.open) {
    last = performance.now();
    frame = requestAnimationFrame(animate);
  }
}
$('pause').onclick = () => {
  paused = !paused;
  playback();
};
reduce.onchange = () => {
  paused = reduce.matches;
  playback();
};
document.addEventListener('visibilitychange', playback);

function changeSeason(i) {
  season = i;
  $('verse').textContent = seasons[i][1];
  document.querySelectorAll('[data-season]').forEach((button, n) => {
    button.setAttribute('aria-pressed', i === n);
  });
  if (w) {
    bank(shore.getContext('2d'), w, h, i, plants.getContext('2d'));
    paint(water.getContext('2d'));
    if (!reduce.matches) plants.animate?.([{ opacity: 0.28 }, { opacity: 1 }], { duration: 650 });
  }
}
document.querySelectorAll('[data-season]').forEach((button, i) => (button.onclick = () => changeSeason(i)));
$('hide').onclick = () => {
  const quiet = document.querySelector('main').classList.toggle('quiet');
  $('hide').setAttribute('aria-pressed', quiet);
  $('hide').querySelector('span').textContent = quiet ? '返回' : '观画';
};
document.addEventListener('keydown', (e) => {
  if (!dialog.open && e.key === 'Escape' && document.querySelector('.quiet')) $('hide').click();
});

// A short rising water bubble. No sound or AudioContext until explicitly enabled.
function plop() {
  if (audio?.state !== "running" || $('sound').getAttribute('aria-pressed') !== 'true') return;
  const t = audio.currentTime;
  const o = audio.createOscillator(),
    g = audio.createGain();
  o.frequency.setValueAtTime(330 + Math.random() * 95, t);
  o.frequency.exponentialRampToValueAtTime(1120, t + 0.108);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.085, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g).connect(audio.destination);
  o.onended = () => { o.disconnect(); g.disconnect(); };
  o.start(t);
  o.stop(t + 0.17);
}
$('sound').onclick = async () => {
  const button = $('sound');
  const on = button.getAttribute('aria-pressed') === 'true';
  button.disabled = true;
  try {
    if (on) {
      await audio?.suspend();
    } else {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      await audio.resume();
      if (audio?.state !== 'running') throw Error();
    }
    button.setAttribute('aria-pressed', !on);
    if (!on) plop();
  } catch {
    releaseAudio();
    hint.textContent = '当前浏览器无法播放水声';
  } finally {
    button.disabled = false;
  }
};
function releaseAudio() {
  $('sound').setAttribute('aria-pressed', false);
  audio?.close().catch(() => {});
  audio = null;
}

function ripple({ x, y }, size) {
  ripples.push({ x, y, size, start: time });
  if (ripples.length > 20) ripples.shift();
}
function feed({ x, y }) {
  if (paused) return;
  for (let j = 0; j < 6; j++) {
    food.push({
      x: max(4, min(w - 4, x + cos(j * 2.4) * j * 4)),
      y: max(4, min(h - 4, y + sin(j * 2.4) * j * 4)),
      start: time,
    });
  }
  food = food.slice(-30);
  ripple({ x, y }, min(140, w * 0.26));
  plop();
}
water.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0 || paused) return;
  keyPoint = null;
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, next: 0 };
  water.setPointerCapture(e.pointerId);
};
water.onpointermove = (e) => {
  if (pointer?.id !== e.pointerId || paused) return;
  if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6) pointer.drag = true;
  if (!pointer.drag) return;
  lure = { x: e.clientX, y: e.clientY, start: time };
  if (time > pointer.next) {
    ripple(lure, 56);
    pointer.next = time + 0.15;
  }
};
water.onpointerup = (e) => {
  if (pointer?.id === e.pointerId && !pointer.drag) feed(pointer);
};
water.onpointercancel = water.onlostpointercapture = (e) => {
  if (pointer?.id === e.pointerId) pointer = null;
};
water.onkeydown = (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key)) return;
  e.preventDefault();
  keyPoint ||= { x: w / 2, y: h / 2 };
  if (e.key === 'Enter' || e.key === ' ') {
    if (!e.repeat) feed(keyPoint);
  } else {
    keyPoint.x = max(12, min(w - 12, keyPoint.x + 24 * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft'))));
    keyPoint.y = max(12, min(h - 12, keyPoint.y + 24 * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp'))));
    lure = { ...keyPoint, start: time };
  }
  paint(water.getContext('2d'));
};
water.onblur = () => {
  keyPoint = null;
  paint(water.getContext('2d'));
};

// Prepare the print once. Changing the seal never advances the scene.
const fibre = new Image();
fibre.src = getComputedStyle(document.documentElement).getPropertyValue('--db-fibre').trim().slice(5, -2);
const plate = document.createElement('canvas');
const paper = document.createElement('canvas');
let stamp,
  url,
  edition = 0;
function makePlate() {
  const ratio = min(4, 2560 / max(w, h));
  const c = surface(plate, ratio);
  const foreground = document.createElement('canvas');
  bank(c, w, h, season, surface(foreground, ratio));
  paint(c, true);
  c.drawImage(foreground, 0, 0, w, h);
  if (fibre.naturalWidth) {
    c.save();
    c.globalAlpha = 0.74;
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = c.createPattern(fibre, 'repeat');
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  foreground.width = foreground.height = 0;
  const title = document.querySelector('.inscription span');
  const verse = $('verse');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#fff9eb';
  c.shadowBlur = ratio * 4;
  function column(text, element, face, color) {
    const box = element.getBoundingClientRect();
    const step = box.height / text.length;
    c.fillStyle = color;
    c.font = parseFloat(getComputedStyle(element).fontSize) + 'px ' + face;
    [...text].forEach((ch, i) => c.fillText(ch, box.left + box.width / 2, box.top + step * (i + 0.5)));
  }
  column('一池游鱼', title, '"Ma Shan Zheng",serif', '#24221c');
  column(seasons[season][1], verse, '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif', '#31473d');
  const box = verse.getBoundingClientRect();
  stamp = {
    x: (box.left + box.width / 2) * ratio,
    y: (box.bottom + 14) * ratio,
    size: title.getBoundingClientRect().width * 0.75 * ratio,
  };
  paper.width = plate.width;
  paper.height = plate.height;
  $('save').download = '一池游鱼·' + seasons[season][0] + '.png';
}
function proof() {
  const serial = ++edition;
  const c = paper.getContext('2d');
  c.drawImage(plate, 0, 0);
  const text = Array.from($('name').value.trim() || '止一').slice(0, 4);
  const red = $('style').getAttribute('aria-pressed') === 'true';
  const { x, y, size } = stamp;
  const width = text.length === 2 ? size * 0.57 : size;
  c.save();
  c.translate(x, y);
  c.rotate(-0.04);
  c.strokeStyle = '#b5382c';
  c.lineWidth = size * 0.046;
  c.strokeRect(-width / 2, 0, width, size);
  if (!red) {
    c.fillStyle = '#b5382c';
    c.fillRect(-width / 2, 0, width, size);
  }
  c.fillStyle = red ? '#b5382c' : '#fff6db';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = size * (text.length === 1 ? 0.9 : 0.49) + 'px "Ma Shan Zheng",serif';
  text.forEach((ch, i) => {
    const px = text.length > 2 ? (i < 2 ? 0.235 : -0.235) : 0;
    const py = text.length === 1 || (text.length === 3 && i === 2) ? 0.5 : i % 2 ? 0.75 : 0.25;
    c.fillText(ch, px * size, py * size);
  });
  c.restore();
  $('save').removeAttribute('href');
  paper.toBlob((blob) => {
    if (serial !== edition || !dialog.open) return;
    if (url) URL.revokeObjectURL(url);
    url = blob ? URL.createObjectURL(blob) : paper.toDataURL();
    $('print').src = $('save').href = url;
  });
}
$('seal').onclick = () => {
  if (dialog.open || !w) return;
  dialog.showModal();
  playback();
  makePlate();
  proof();
  if (document.fonts.status === 'loading') {
    const current = stamp;
    document.fonts.ready.then(() => {
      if (current === stamp && dialog.open) {
        makePlate();
        proof();
      }
    });
  }
};
$('style').onclick = () => {
  const red = $('style').getAttribute('aria-pressed') !== 'true';
  $('style').setAttribute('aria-pressed', red);
  $('style').textContent = red ? '朱文' : '白文';
  proof();
};
$('name').oninput = () => {
  const value = $('name').value;
  $('save').removeAttribute('href');
  edition++;
  document.fonts
    .load('32px "Ma Shan Zheng"', value)
    .catch(() => {})
    .then(() => {
      if (dialog.open && value === $('name').value) proof();
    });
};
dialog.onclose = () => {
  if (dialog.open) return;
  edition++;
  if (url) URL.revokeObjectURL(url);
  url = null;
  $('print').removeAttribute('src');
  $('save').removeAttribute('href');
  stamp = null;
  paper.width = paper.height = plate.width = plate.height = 0;
  playback();
};

changeSeason(season);
resize();
const observer = new ResizeObserver(resize);
observer.observe(water);
let density;
function trackDensity() {
  density = matchMedia('(resolution: ' + devicePixelRatio + 'dppx)');
  density.addEventListener('change', trackDensity, { once: true });
  resize();
}
trackDensity();
window.addEventListener('pagehide', (event) => {
  cancelAnimationFrame(frame);
  releaseAudio();
  if (event.persisted) return;
  observer.disconnect();
  density.removeEventListener('change', trackDensity);
  document.removeEventListener('visibilitychange', playback);
  reduce.onchange = null;
  edition++;
  if (url) URL.revokeObjectURL(url);
  paper.width = plate.width = 0;
});
window.addEventListener('pageshow', playback);
playback();
