import { inscription } from './inscription.js';
import { breeze } from './sound.js';
import { createScene } from './scene.js';
const $ = (q) => document.querySelector(q);
const canvas = $('canvas'),
  ui = $('main');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const state = {
  time: 0,
  drift: 0,
  wind: 0.36,
  orb: [0, 0],
  eye: [0, 0, 1],
  hour: [1, 0, 0],
  strikes: Array.from({ length: 5 }, () => [0, 0, 0, 0]),
};
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const hours = [...document.querySelectorAll('#hours button')];
const target = [0, 0, 1],
  velocity = [0, 0],
  contacts = new Map();
let width,
  height,
  scene,
  scale,
  quality = 1,
  ratio = 1,
  paused = motion.matches;
let audio,
  enabled = false,
  suspendTimer,
  toastTimer,
  chapter = 0,
  dirty = true,
  active = true,
  generation = 0,
  frame = 0,
  transition;
let last = 0,
  frames = 0,
  elapsed = 0,
  dragging = false,
  lighting = false,
  pinch = 0,
  lastStrike = -1;
function schedule() {
  if (scene && active && !frame && !document.hidden) frame = requestAnimationFrame(tick);
}
function invalidate() {
  dirty = true;
  schedule();
}
function stop() {
  cancelAnimationFrame(frame);
  frame = last = elapsed = frames = 0;
  contacts.clear();
  velocity.fill(0);
}
function announce(message, duration = 2200) {
  clearTimeout(toastTimer);
  $('output').value = message;
  if (duration) toastTimer = setTimeout(() => ($('output').value = ''), duration);
}
function pressed(el, on) {
  el.setAttribute('aria-pressed', String(on));
}
function freeze(on) {
  const button = $('#pause');
  paused = on;
  pressed(button, paused);
  button.title = paused ? '继续播放' : '暂停';
  button.setAttribute('aria-label', button.title);
  frames = elapsed = last = 0;
  invalidate();
}
function immerse(on) {
  ui.inert = on;
  if (on) {
    canvas.focus({ preventScroll: true });
    announce('轻点画面或按 Esc 返回', 1600);
  } else announce('');
}
function select(i) {
  if (chapter === i) return;
  chapter = i;
  transition = { from: state.hour.slice(), start: performance.now() };
  hours.forEach((button, j) => pressed(button, i === j));
  invalidate();
}
function soundLevel() {
  audio?.set(state.wind, enabled);
}
async function switchSound() {
  const button = $('#sound');
  button.disabled = true;
  clearTimeout(suspendTimer);
  try {
    if (!audio) audio = breeze();
    if (!enabled) await audio.resume();
    if (!active || !audio) return;
    enabled = !enabled;
    pressed(button, enabled);
    soundLevel();
    if (enabled) audio.ring(0, 483);
    else suspendTimer = setTimeout(() => audio?.suspend(), 1000);
  } catch {
    announce('浏览器未能开启声景');
  } finally {
    button.disabled = false;
  }
}
function strike(x, y, strength = 1) {
  const sx = x / innerWidth - 0.5,
    sy = y / innerHeight - 0.5;
  state.strikes.shift();
  state.strikes.push([
    (sx * state.viewport[0]) / state.eye[2],
    0.5 + (sy * state.viewport[1]) / state.eye[2],
    state.time,
    strength,
  ]);
  lastStrike = state.time;
  if (enabled && audio && strength === 1) audio.ring(2 * sx, 450 - 200 * sy);
  invalidate();
}
function distance() {
  const [a, b] = [...contacts.values()];
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
}
function zoom(factor) {
  target[2] = clamp(target[2] * factor, 1, 2.65);
  invalidate();
}
function pan(dx, dy) {
  target[0] = clamp(target[0] + dx, -0.45, 0.45);
  target[1] = clamp(target[1] + dy, -0.155, 0.215);
  invalidate();
}
// Match the shader's projected disc for direct manipulation of the light.
function inSun(x, y) {
  const [u, v, zoom] = state.eye;
  const [w, h] = state.viewport;
  const dx =
    ((x / innerWidth - 0.5) * w) / zoom + 0.048 - state.portrait * 0.031 + u * 0.13 - state.orb[0];
  const dy =
    ((y / innerHeight - 0.5) * h) / zoom +
    0.197 -
    state.portrait * 0.024 -
    state.hour[2] * 0.005 -
    state.hour[1] * 0.04 +
    v * 0.13 -
    state.orb[1];
  return Math.hypot(dx, dy) < 0.11 - state.portrait * 0.03;
}
canvas.onpointerdown = (e) => {
  if (!scene || e.button !== 0 || contacts.size >= 2) return;
  canvas.setPointerCapture(e.pointerId);
  contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  velocity.fill(0);
  dragging = contacts.size > 1;
  lighting = !dragging && inSun(e.clientX, e.clientY);
  if (dragging) pinch = distance();
};
canvas.onpointermove = (e) => {
  const prev = contacts.get(e.pointerId);
  if (!prev) {
    canvas.style.cursor = inSun(e.clientX, e.clientY) ? 'move' : '';
    return;
  }
  const dx = e.clientX - prev.x,
    dy = e.clientY - prev.y;
  if (!dragging && Math.hypot(dx, dy) < 5) return;
  dragging = true;
  const dt = Math.max(12, e.timeStamp - prev.t);
  contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  if (contacts.size === 2) {
    const span = distance();
    zoom(span / pinch);
    pinch = span;
    return;
  }
  const k = -state.viewport[1] / innerHeight / state.eye[2];
  if (lighting) {
    const bound = state.viewport[0] * 0.385;
    state.orb[0] = clamp(state.orb[0] - dx * k, -bound, bound);
    state.orb[1] = clamp(state.orb[1] - dy * k, -0.16, 0.133);
    invalidate();
    return;
  }
  velocity[0] = clamp((dx * k * 1000) / dt, -0.53, 0.53);
  velocity[1] = clamp((dy * k * 1000) / dt, -0.32, 0.32);
  pan(dx * k, dy * k);
  if (!paused && state.time - lastStrike > 0.165) strike(e.clientX, e.clientY, 0.48);
};
canvas.onpointerup = (e) => {
  const contact = contacts.get(e.pointerId);
  if (!contact) return;
  contacts.delete(e.pointerId);
  if (!dragging) {
    if (ui.inert) immerse(false);
    else strike(e.clientX, e.clientY);
  }
  if (e.timeStamp - contact.t > 85) velocity.fill(0);
};
canvas.onlostpointercapture = (e) => contacts.delete(e.pointerId);
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -300, 300) * 0.0011));
};
hours.forEach((b, i) => (b.onclick = () => select(i)));
$('#hide').onclick = () => immerse(true);
$('#pause').onclick = () => freeze(!paused);
$('#sound').onclick = switchSound;
$('#wind').oninput = (e) => {
  state.wind = e.target.valueAsNumber / 100;
  e.target.style.setProperty('--level', e.target.value + '%');
  soundLevel();
};
function recenter() {
  target.splice(0, 3, 0, 0, 1);
  state.orb.fill(0);
  velocity.fill(0);
  invalidate();
}
canvas.ondblclick = recenter;
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && ui.inert) {
    e.preventDefault();
    immerse(false);
  }
  if (e.key.toLowerCase() === 'h') immerse(!ui.inert);
  if (e.target.matches('button,input,a')) return;
  if (e.repeat && (e.key === ' ' || e.key === 'Enter')) return;
  if (e.key === ' ') {
    e.preventDefault();
    freeze(!paused);
  }
  if (e.key === 'ArrowLeft') pan(-0.07, 0);
  if (e.key === 'ArrowRight') pan(0.07, 0);
  if (e.key === 'ArrowUp') pan(0, -0.05);
  if (e.key === 'ArrowDown') pan(0, 0.05);
  if (e.key === '+' || e.key === '=') zoom(1.18);
  if (e.key === '-') zoom(0.85);
  if (e.key === 'Enter') strike(innerWidth * 0.5, innerHeight * 0.68);
  if (e.key === '0') recenter();
});

function resize() {
  const aspect = innerWidth / innerHeight;
  state.viewport = [Math.min(1.94, aspect), Math.min(1, 1.94 / aspect)];
  state.portrait = clamp((1 - aspect) * 2.2, 0, 1);
  scale = Math.min(devicePixelRatio, 2, Math.sqrt(2100000 / (innerWidth * innerHeight)));
  width = Math.round(innerWidth * scale * ratio);
  height = Math.round(innerHeight * scale * ratio);
  invalidate();
}
// A still frame can use the full pixel budget even after a slow animation.
function paint() {
  if (paused) scene.draw(state, Math.round(innerWidth * scale), Math.round(innerHeight * scale), 1);
  else scene.draw(state, width, height, quality);
}
function tick(now) {
  frame = 0;
  if (!scene || !active || document.hidden) return;
  const ms = last ? now - last : 0,
    dt = Math.min(0.1, Math.max(0, ms * 0.001));
  last = now;
  if (!paused) {
    state.time += dt;
    state.drift += dt * (0.24 + state.wind * 2.3);
    // Re-evaluate in batches so occasional slow frames don't resize the canvas.
    if (ms > 0 && ms < 1500) {
      elapsed += ms;
      frames++;
      if (frames >= 32 || elapsed > 1060) {
        const avg = elapsed / frames;
        const next =
          avg > 33
            ? Math.max(0.64, ratio * (avg > 60 ? 0.68 : 0.87))
            : avg < 19
              ? Math.min(1, ratio + 0.08)
              : ratio;
        if (next !== ratio) {
          ratio = next;
          quality = ratio < 0.8 ? 0 : 1;
          resize();
        }
        frames = elapsed = 0;
      }
    }
  }
  if (!contacts.size && Math.hypot(...velocity) > 0.002) {
    pan(velocity[0] * dt, velocity[1] * dt);
    velocity[0] *= Math.exp(-dt * 7);
    velocity[1] *= Math.exp(-dt * 7);
  }
  if (!paused || dirty) {
    dirty = false;
    function approach(a, b, speed) {
      if (Math.abs(a - b) < 0.0001) return b;
      invalidate();
      return a + (b - a) * (1 - Math.exp(-dt * speed));
    }
    for (let i = 0; i < 3; i++) {
      state.eye[i] = approach(state.eye[i], target[i], contacts.size ? 23 : 10);
    }
    if (transition) {
      // All passes use the same weights, even when a dissolve is interrupted.
      const u = motion.matches ? 1 : clamp((now - transition.start) / 1650, 0, 1);
      const mix = u * u * (3 - 2 * u);
      for (let i = 0; i < 3; i++)
        state.hour[i] = transition.from[i] * (1 - mix) + Number(i === chapter) * mix;
      if (u < 1) invalidate();
      else transition = null;
    }
    paint();
    if (!canvas.dataset.ready) {
      performance.mark('yunque-draw');
      canvas.dataset.ready = 'true';
    }
  }
  if (!paused || dirty) schedule();
}
async function print() {
  if (!scene) return;
  const button = $('#print');
  button.disabled = true;
  announce('正在收卷…', 0);
  await document.fonts.ready;
  if (!scene) {
    button.disabled = false;
    return;
  }
  const scale = 3840 / Math.max(innerWidth, innerHeight);
  const w = Math.round(innerWidth * scale),
    h = Math.round(innerHeight * scale);
  const name = '云阙 · ' + hours[chapter].textContent.trim() + ' · ' + Date.now() + '.png';
  try {
    scene.draw(state, w, h, 2, inscription(w, h));
    canvas.toBlob((blob) => {
      button.disabled = false;
      if (!active) return;
      if (!blob) {
        announce('收卷未完成，请重试');
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      announce('已收卷  ·  ' + w + ' × ' + h);
    }, 'image/png');
  } catch {
    button.disabled = false;
    announce('收卷未完成，请重试');
  } finally {
    if (scene) paint();
    last = 0;
  }
}
$('#print').onclick = print;
addEventListener('resize', resize);
motion.addEventListener('change', () => freeze(motion.matches));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
  else invalidate();
  if (enabled && audio) document.hidden ? audio.suspend() : audio.resume();
});
function release() {
  generation++;
  stop();
  delete canvas.dataset.ready;
  scene?.dispose();
  scene = null;
}
addEventListener('pagehide', (e) => {
  active = false;
  release();
  clearTimeout(suspendTimer);
  clearTimeout(toastTimer);
  if (e.persisted) audio?.suspend();
  else {
    audio?.close();
    audio = null;
    enabled = false;
  }
});
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  active = true;
  if (enabled) audio?.resume();
  start();
});
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  release();
  announce('正在恢复画卷…', 0);
});
canvas.addEventListener('webglcontextrestored', () => {
  if (active) start();
});
async function start() {
  const id = ++generation;
  resize();
  try {
    const next = await createScene(canvas);
    if (id !== generation) return next.dispose();
    scene = next;
    announce('');
    tick(performance.now());
  } catch (error) {
    if (id !== generation) return;
    release();
    console.error(error);
    announce('此设备无法运行 WebGL 2，展示静态画卷', 0);
    document.querySelectorAll('button,input').forEach((b) => (b.disabled = true));
  }
}
freeze(motion.matches);
start();
