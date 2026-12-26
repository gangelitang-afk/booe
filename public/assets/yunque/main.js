import { collection } from './collection.js';
import { breeze } from './sound.js';
import { createScene } from './scene.js';
const $ = (q) => document.querySelector(q);
const canvas = $('#scroll'),
  ui = $('main');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lifetime = new AbortController();
function listen(node, event, handler) {
  node.addEventListener(event, handler, { signal: lifetime.signal });
}
const state = {
  meteor: new Float32Array(4), // head, trail length, intensity
  starlight: 0,
  time: 0,
  tower: [0, 0],
  chime: -1,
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
  sleeping = document.hidden,
  centering = false,
  tap,
  nextStar = 0,
  meteorAge = Infinity,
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
  if (scene && active && !frame && !sleeping) frame = requestAnimationFrame(tick);
}
function invalidate() {
  dirty = true;
  schedule();
}
function stop() {
  cancelAnimationFrame(frame);
  frame = last = elapsed = frames = 0;
  tap = null;
  for (const id of contacts.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  contacts.clear();
  velocity.fill(0);
}
function announce(message, duration = 2200) {
  clearTimeout(toastTimer);
  $('output').value = message;
  if (duration && message) toastTimer = setTimeout(() => ($('output').value = ''), duration);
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
  transition = { from: state.hour.slice(), elapsed: 0 };
  if (i === 2) nextStar = state.time + 9 + Math.random() * 7;
  meteorAge = Infinity;
  state.meteor[3] = 0;
  hours.forEach((button, j) => pressed(button, i === j));
  invalidate();
}
function soundLevel() {
  audio?.set(state.wind, enabled && !sleeping);
}
async function switchSound() {
  const button = $('#sound');
  if (button.disabled || sleeping) return;
  button.disabled = true;
  clearTimeout(suspendTimer);
  try {
    if (!audio) audio = breeze();
    if (!enabled) await audio.resume();
    if (!active || !audio) return;
    enabled = !enabled;
    pressed(button, enabled);
    soundLevel();
    if (sleeping) audio.suspend().catch(() => {});
    else if (enabled) audio.ring(0, 483);
    else suspendTimer = setTimeout(() => audio?.suspend().catch(() => {}), 1000);
  } catch {
    announce('浏览器未能开启声景');
  } finally {
    button.disabled = false;
  }
}
function strike(x, y, strength = 1) {
  const sx = x / innerWidth - 0.5,
    sy = y / innerHeight - 0.5;
  const hit = state.strikes.shift();
  hit[0] = sx * state.viewport[0] / state.eye[2];
  hit[1] = .5 + sy * state.viewport[1] / state.eye[2];
  hit[2] = state.time;
  hit[3] = strength;
  state.strikes.push(hit);
  lastStrike = state.time;
  if (enabled && audio && strength === 1) audio.ring(2 * sx, 450 - 200 * sy);
  invalidate();
}
function distance() {
  const [a, b] = contacts.values();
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
// The near mountain, its lamps and the hit target share this anchor.
function inTower(x, y) {
  const [w, h] = state.viewport;
  const zoom = state.eye[2];
  const dx = (x / innerWidth - .5) * w / zoom - state.tower[0];
  const dy = (y / innerHeight - .5) * h / zoom + .5 - state.tower[1];
  const slop = 9 * h / innerHeight / zoom;
  return dy > -.11 - slop && dy < .004 + slop && Math.abs(dx) < .041 + dy * .21 + slop;
}
function awaken(x) {
  // A single envelope replaces any previous flourish. A still scroll gets one lit pose.
  if (state.chime >= 0 && state.chime < 1.5) return;
  state.chime = paused || motion.matches ? 1.85 : 0;
  if (enabled) audio?.towerBell(2 * x / innerWidth - 1);
  invalidate();
}
listen(canvas, 'pointerdown', (e) => {
  if (!scene || e.button !== 0 || contacts.size >= 2) return;
  canvas.setPointerCapture(e.pointerId);
  contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  velocity.fill(0);
  dragging = contacts.size > 1;
  lighting = !dragging && !inTower(e.clientX, e.clientY) && inSun(e.clientX, e.clientY);
  if (dragging) {
    tap = null;
    pinch = distance();
  }
});
listen(canvas, 'pointermove', (e) => {
  const prev = contacts.get(e.pointerId);
  if (!prev) {
    if (scene) canvas.style.cursor = inTower(e.clientX, e.clientY) ? 'pointer' :
      inSun(e.clientX, e.clientY) ? 'move' : '';
    return;
  }
  const dx = e.clientX - prev.x,
    dy = e.clientY - prev.y;
  if (!dragging && Math.hypot(dx, dy) < 5) return;
  tap = null;
  dragging = true;
  const dt = Math.max(12, e.timeStamp - prev.t);
  prev.x = e.clientX;
  prev.y = e.clientY;
  prev.t = e.timeStamp;
  if (contacts.size === 2) {
    const span = distance();
    zoom(span / pinch);
    pinch = span;
    return;
  }
  const k = -state.viewport[1] / innerHeight / state.eye[2];
  if (lighting) {
    centering = false;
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
});
listen(canvas, 'pointerup', (e) => {
  const contact = contacts.get(e.pointerId);
  if (!contact) return;
  contacts.delete(e.pointerId);
  if (!dragging) {
    const { clientX: x, clientY: y, timeStamp: now } = e;
    const blank = !inTower(x, y) && !lighting && !inSun(x, y);
    const twice = blank && tap && tap.kind === e.pointerType &&
      now - tap.t < 340 && Math.hypot(x - tap.x, y - tap.y) < 25;
    tap = blank && !twice ? { x, y, t: now, kind: e.pointerType } : null;
    if (twice) recenter();
    else if (ui.inert) immerse(false);
    else if (inTower(x, y)) awaken(x);
    else strike(x, y);
  }
  if (e.timeStamp - contact.t > 85) velocity.fill(0);
});
listen(canvas, 'lostpointercapture', (e) => contacts.delete(e.pointerId));
listen(canvas, 'wheel', (e) => {
  e.preventDefault();
  zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -300, 300) * 0.0011));
});
hours.forEach((b, i) => listen(b, 'click', () => select(i)));
listen($('#hide'), 'click', () => immerse(true));
listen($('#pause'), 'click', () => freeze(!paused));
listen($('#sound'), 'click', switchSound);
listen($('#wind'), 'input', (e) => {
  state.wind = e.target.valueAsNumber / 100;
  e.target.style.setProperty('--level', e.target.value + '%');
  soundLevel();
});
function recenter() {
  target[0] = target[1] = 0;
  target[2] = 1;
  centering = true;
  velocity.fill(0);
  invalidate();
}
listen(canvas, 'dblclick', (e) => {
  if (!inTower(e.clientX, e.clientY) && !inSun(e.clientX, e.clientY)) recenter();
});
listen(window, 'keydown', (e) => {
  if (!scene || collect.dialog.open || e.isComposing || e.ctrlKey || e.metaKey || e.altKey ||
      e.target.matches('input:not([type=range]),textarea,[contenteditable]')) return;
  if (e.key === ' ' && e.target.matches('button')) return;
  const key = e.key.toLowerCase();
  if (['1','2','3','h','m','s',' '].includes(key)) {
    e.preventDefault();
    if (e.repeat) return;
    if (key === 's') collect.open();
    else if (key === 'm') switchSound();
    else if (key === 'h') immerse(!ui.inert);
    else if (key === ' ') freeze(!paused);
    else select(Number(key) - 1);
    return;
  }
  if (e.key === 'Escape' && ui.inert) {
    e.preventDefault();
    immerse(false);
  }
  if (e.target.matches('button,input,a') || (e.repeat && e.key === 'Enter')) return;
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
  state.tower[0] = .304 - state.portrait * .17 - state.eye[0] * .74;
  state.tower[1] = .37 - state.eye[1] * .74;
  if (paused) scene.draw(state, Math.round(innerWidth * scale), Math.round(innerHeight * scale), 1);
  else scene.draw(state, width, height, quality);
}
function approach(a, b, factor) {
  if (motion.matches || Math.abs(a - b) < .0001) return b;
  dirty = true;
  return a + (b - a) * factor;
}
// Use visible scene time, including on slow devices and after a tab switch.
function nightSky(dt) {
  if (motion.matches) {
    state.meteor[3] = 0;
    return;
  }
  state.starlight += dt;
  if (chapter !== 2) return;
  const m = state.meteor;
  if (state.time >= nextStar) {
    nextStar = state.time + 9 + Math.random() * 7;
    m[0] = (.08 + .23 * Math.random()) * state.viewport[0];
    m[1] = .094 + Math.random() * .046;
    m[2] = Math.min(.11, state.viewport[0] * .18);
    meteorAge = 0;
  }
  if (meteorAge >= 1.35) return;
  meteorAge += dt;
  m[0] -= dt * m[2] * 2;
  m[1] += dt * m[2] * .71;
  m[3] = Math.sin(Math.PI * Math.min(1, meteorAge / 1.35)) ** 2;
  if (meteorAge >= 1.35) m[3] = 0;
}
function tick(now) {
  frame = 0;
  if (!scene || !active || sleeping) return;
  const ms = last ? now - last : 0,
    dt = Math.min(0.1, Math.max(0, ms * 0.001));
  last = now;
  if (!paused) {
    state.time += dt;
    nightSky(dt);
    if (state.chime >= 0) {
      state.chime += dt;
      if (state.chime >= 6) state.chime = -1;
    }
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
  if (!motion.matches && !contacts.size && Math.hypot(velocity[0], velocity[1]) > 0.002) {
    pan(velocity[0] * dt, velocity[1] * dt);
    const decay = Math.exp(-dt * 7);
    velocity[0] *= decay;
    velocity[1] *= decay;
  }
  if (!paused || dirty) {
    dirty = false;
    const factor = 1 - Math.exp(-dt * (contacts.size ? 23 : 10));
    for (let i = 0; i < 3; i++) state.eye[i] = approach(state.eye[i], target[i], factor);
    if (centering) {
      for (let i = 0; i < 2; i++) state.orb[i] = approach(state.orb[i], 0, factor);
      centering = !!(state.orb[0] || state.orb[1]);
    }
    if (transition) {
      // All passes use the same weights, even when a dissolve is interrupted.
      transition.elapsed += dt;
      const u = motion.matches ? 1 : Math.min(transition.elapsed / 1.65, 1);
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
  else last = 0;
}
const collect = collection(async (width, height, mark) => {
  if (!active || !scene) throw Error('Scene unavailable');
  const id = generation;
  const title = hours[chapter].textContent.trim();
  let png;
  try {
    scene.draw(state, width, height, 2, mark);
    png = new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    paint();
    last = 0;
  }
  const blob = await png;
  return { blob: id === generation ? blob : null, title };
}, announce, listen);
listen($('#print'), 'click', () => { if (scene) collect.open(); });
listen(window, 'resize', resize);
listen(motion, 'change', () => {
  if (motion.matches) {
    meteorAge = Infinity;
    state.meteor[3] = 0;
  }
  freeze(motion.matches);
});
// Focus can move between the paper reader's toolbar and its same-origin frame.
const host = window.frameElement ? window.parent : window;
function sleep(on) {
  if (!active || sleeping === on) return;
  sleeping = on;
  clearTimeout(suspendTimer);
  if (on) stop();
  else invalidate();
  if (!audio) return;
  soundLevel();
  if (on) audio.suspend().catch(() => {});
  else if (enabled) audio.resume().catch(() => {});
}
function syncFocus() {
  sleep(document.hidden || !host.document.hasFocus());
}
listen(document, 'visibilitychange', syncFocus);
listen(host, 'focus', syncFocus);
listen(host, 'blur', () => sleep(host === window || !host.document.hasFocus()));
if (host !== window) {
  listen(window, 'focus', syncFocus);
  listen(window, 'blur', syncFocus);
}
function release() {
  generation++;
  stop();
  delete canvas.dataset.ready;
  scene?.dispose();
  scene = null;
}
listen(window, 'pagehide', (e) => {
  active = false;
  release();
  clearTimeout(suspendTimer);
  clearTimeout(toastTimer);
  if (e.persisted) {
    sleeping = true;
    soundLevel();
    audio?.suspend().catch(() => {});
  } else {
    lifetime.abort();
    audio?.close().catch(() => {});
    audio = null;
    enabled = false;
  }
});
listen(window, 'pageshow', (e) => {
  if (!e.persisted) return;
  active = true;
  syncFocus();
  start();
});
listen(canvas, 'webglcontextlost', (e) => {
  e.preventDefault();
  release();
  announce('正在恢复画卷…', 0);
});
listen(canvas, 'webglcontextrestored', () => {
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
    if (!sleeping) tick(performance.now());
  } catch (error) {
    if (id !== generation) return;
    release();
    console.warn(error);
    document.body.classList.add('static');
    canvas.tabIndex = -1;
    canvas.setAttribute('aria-label', '云阙静态画卷');
    announce('WebGL 2 不可用，当前为静态画卷', 0);
    document.querySelectorAll('button,input').forEach((b) => (b.disabled = true));
  }
}
syncFocus();
freeze(motion.matches);
start();
