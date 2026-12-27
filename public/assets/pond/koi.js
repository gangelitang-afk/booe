import { random } from './bank.js';

const { sin, cos, PI, hypot, atan2, min, max } = Math;
const tau = 2 * PI;
const turn = (a) => atan2(sin(a), cos(a));
const palettes = [
  ['#df4826', '#ab2116', '#fff0c8', '#e44b25'],
  ['#303631', '#101d1c', '#9da597', '#263330'],
  ['#fff7de', '#c3bca3', '#cd3019', '#d6371a'],
  ['#dc7623', '#ad4611', '#ffe09d', '#e29128'],
  ['#faf2db', '#c8bfab', '#232f2a', '#b02619'],
];

// Positions are snouts. Widths below are in hundredths of the fish length.
export function shoal(w, h) {
  const tall = w < h * 0.95;
  const positions = tall
    ? [
        [0.589, 0.485, -1.09, 1, 0],
        [0.272, 0.555, -1.28, 0.81, 1],
        [0.45, 0.72, 2.83, 0.73, 2],
        [0.78, 0.665, 1.74, 0.58, 0],
        [0.46, 0.37, -0.52, 0.44, 3],
        [0.69, 0.223, 2.64, 0.5, 4],
      ]
    : [
        [0.55, 0.46, -0.58, 1, 0],
        [0.413, 0.235, -0.32, 0.76, 1],
        [0.59, 0.65, 2.79, 0.83, 2],
        [0.719, 0.486, 1.21, 0.54, 0],
        [0.31, 0.6, 2.31, 0.52, 3],
        [0.64, 0.235, 0.28, 0.55, 4],
        [0.357, 0.735, -0.47, 0.43, 1],
        [0.215, 0.645, 2.29, 0.37, 0],
      ];
  const unit = min(w * 0.227, h * 0.358) * (tall ? min(1.76, h / w) : 1);
  return positions.map(([x, y, a, s, p], i) => {
    const r = random(589 + i);
    const markings = [];
    // Stippled islands of colour are fixed to the spine, even in tight turns.
    for (let j = 0; j < 8; j++) {
      const u = 8 + j * 8,
        v = j === 0 ? 0 : (r() - 0.5) * 16;
      const rad = j === 0 ? 4.7 : r() * 6 + 1;
      for (let n = 0; n < 17; n++) {
        const angle = r() * tau,
          d = rad * r();
        markings.push([
          u + d * cos(angle),
          v + d * sin(angle),
          rad * (0.15 + r() * 0.68),
          j % 3 === 0 ? 3 : 2,
        ]);
      }
    }
    return {
      x: x * w,
      y: y * h,
      a,
      p,
      markings,
      len: unit * s,
      phase: i * 2.1,
      offset: i * 4.1,
      speed: unit * 0.14,
      bend: 0,
      jaw: 0,
    };
  });
}

// Only the two closest fish pursue a grain. The rest keep cruising past the meal.
function follows(f, fish, t) {
  const distance = other => hypot(t.x - other.x, t.y - other.y);
  const own = distance(f);
  let closer = 0;
  for (const other of fish) if (distance(other) < own && ++closer === 2) return false;
  return true;
}

export function swim(f, fish, w, h, dt, time, food, lure) {
  const { x, y, a, len, offset } = f;
  const scale = min(w, h);
  let direction = a + 0.09 * sin(time * 0.64 + offset) + 0.035 * cos(time * 1.4 + offset);
  let speed = 0.135 * len + scale * 0.018;
  let nearest = Infinity,
    target = null;
  for (const grain of food) {
    const d = hypot(grain.x - x, grain.y - y);
    if (d < nearest) {
      nearest = d;
      target = grain;
    }
  }
  if (target && !follows(f, fish, target)) target = null;
  if (lure && !follows(f, fish, lure)) lure = null;
  f.jaw = max(0, f.jaw - dt * 3);
  if (target || lure) {
    const t = target || lure;
    const dist = hypot(t.x - x, t.y - y);
    direction = atan2(t.y - y, t.x - x);
    if (!target && dist < len * 0.36) direction += 1.45;
    speed += min(scale * 0.21, dist * 0.85);
    if (target && dist < len * 0.07 + 5) {
      food.splice(food.indexOf(target), 1);
      f.jaw = 1;
    }
  } else {
    // Turn back before the margin. Keep the title and the tools clear.
    const left = y < h * 0.64 ? max(w * 0.239, min(112, w * 0.31)) : w * 0.1;
    const top = max(h * 0.166, 84),
      bottom = h - max(h * 0.13, w < 761 ? 119 : 69);
    const right = y < h * 0.52 ? w * 0.77 : w * 0.925;
    if (x < left || x > right || y < top || y > bottom) {
      direction = atan2(h * 0.49 - y, w * 0.53 - x);
    }
  }
  let dx = cos(direction),
    dy = sin(direction);
  for (const other of fish) {
    if (other === f) continue;
    const gap = 0.19 * (len + other.len);
    const d = hypot(x - other.x, y - other.y);
    if (d < gap && d > 0) {
      const strength = (1 - d / gap) * (target ? 0.95 : 1.95);
      dx += ((x - other.x) / d) * strength;
      dy += ((y - other.y) / d) * strength;
    }
    // Give the flank of a turning neighbour room, even when sharing a meal.
    const bx = x - other.x + cos(other.a) * other.len * 0.38;
    const by = y - other.y + sin(other.a) * other.len * 0.38;
    const distance = hypot(bx, by);
    if (distance > 0 && distance < gap) {
      const avoid = ((1 - distance / gap) * 1.65) / distance;
      dx += bx * avoid;
      dy += by * avoid;
    }
  }
  const delta = turn(atan2(dy, dx) - a);
  const limit = dt * (target || lure ? 3.6 : 1.2);
  const step = max(-limit, min(limit, delta * dt * 4));
  // Delayed curvature lets the shoulders lead and the tail follow a turn.
  const curvature = max(-1.45, min(1.45, (step / dt) * 1.08));
  f.bend += (curvature - f.bend) * min(1, dt * (target || lure ? 3.7 : 2.2));
  f.speed += (speed * (1 - 0.64 * min(1, Math.abs(delta))) - f.speed) * min(1, dt * 4);
  f.a = turn(a + step);
  f.x += cos(f.a) * dt * f.speed;
  f.y += sin(f.a) * dt * f.speed;
  f.phase += dt * (2.1 + min(5, (f.speed / len) * 6));
  f.x = max(0, min(w, f.x));
  f.y = max(0, min(h, f.y));
}

export function paintFish(c, f) {
  const { len, phase, bend, p } = f;
  const [base, edge, , fin] = palettes[p];
  c.save();
  c.translate(f.x, f.y);
  c.rotate(f.a);
  c.scale(-len / 100, len / 100);
  const nodes = [];
  let x = 0,
    y = 0;
  for (let i = 0; i <= 112; i++) {
    const u = i / 100;
    const a = bend * min(1, u * 1.4) + (u * u * 0.93 + 0.045) * sin(phase - u * 6.5);
    const cs = cos(a),
      sn = sin(a);
    nodes.push([x, y, cs, sn]);
    x += cs;
    y += sn;
  }
  function pt(u, v) {
    const i = Math.floor(u),
      [x, y, cs, sn] = nodes[i];
    return [x - v * sn + (u - i) * cs, y + v * cs + (u - i) * sn];
  }
  const move = (u, v) => c.moveTo(...pt(u, v));
  const to = (u, v) => c.lineTo(...pt(u, v));
  const curve = (a, b, d, e, g, h) => c.bezierCurveTo(...pt(a, b), ...pt(d, e), ...pt(g, h));
  function stroke(color, width) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function fill(color) {
    c.fillStyle = color;
    c.fill();
  }
  function dot(u, v, r, color) {
    c.beginPath();
    c.arc(...pt(u, v), r, 0, tau);
    fill(color);
  }
  function fan(side, u, length, width) {
    const v = side * (u === 25 ? 7 : 5);
    const w = side * width * (0.87 + 0.13 * sin(phase * 1.45 + side * 0.7));
    c.beginPath();
    move(u, v);
    curve(u + 1, v + w * 0.8, u + length * 0.7, v + w * 1.16, u + length, v + w);
    curve(u + length * 0.69, v + w * 0.64, u + length * 1.22, v + w * 0.36, u + length * 0.6, v);
    fill(fin + '72');
    stroke(fin + 'aa', 0.28);
    for (let i = 0; i < 13; i++) {
      c.beginPath();
      move(u, v);
      const t = i / 13;
      curve(
        u + 3,
        v + w * (0.72 - t * 0.54),
        u + length * 0.64,
        v + w * (1.1 - t * 0.63),
        u + length * (1 - 0.2 * t),
        v + w * (1 - 0.68 * t),
      );
      stroke(i % 4 === 0 ? '#fff9dcaf' : edge + '85', 0.22);
    }
  }
  // Diffuse pool shadow, two pairs of fins and a forked fan tail.
  for (const i of [20, 39, 58]) {
    const [a, b] = pt(i, 5);
    const g = c.createRadialGradient(a, b, 1, a, b, 23);
    g.addColorStop(0, '#25433433');
    g.addColorStop(1, '#25433400');
    c.fillStyle = g;
    c.fillRect(a - 23, b - 23, 46, 46);
  }
  for (const s of [-1, 1]) {
    fan(s, 25, 16, 12);
    fan(s, 47, 11, 6);
    c.beginPath();
    move(65, s * 2);
    curve(80, s * 3, 85, s * 15, 102, s * 14);
    curve(95, s * 10, 97, s * 3, 87, 0);
    to(64, 0);
    fill(fin + '9c');
    stroke(edge + '6b', 0.28);
    for (let j = 0; j < 18; j++) {
      const t = j / 18;
      c.beginPath();
      move(68, s * 2 * t);
      curve(81, s * 3 * t, 87, s * 14 * t, 88 + 14 * t * t, s * 14 * t);
      stroke(j % 4 === 1 ? '#ffffe9b3' : edge + '92', 0.16 + j * 0.009);
    }
  }
  c.beginPath();
  move(0, 0);
  curve(0, -6, 13, -11, 24, -11);
  curve(44, -11, 56, -2, 73, -2);
  to(73, 2);
  curve(56, 2, 44, 11, 24, 11);
  curve(13, 11, 0, 6, 0, 0);
  fill(base);
  stroke(edge + '85', 0.45);
  c.save();
  c.clip();
  for (const [u, v, r, idx] of f.markings) {
    dot(u, v, r, palettes[p][idx] + (p === 1 ? '44' : p === 2 || p === 4 ? 'c4' : '64'));
  }
  c.beginPath();
  move(0, -1);
  curve(23, -3, 36, -3, 51, -1);
  to(73, 0);
  for (let i = 21; i >= 4; i -= 2) stroke('#fff7da0a', i);
  for (const s of [-1, 1]) {
    c.beginPath();
    move(0, 0);
    curve(0, 6 * s, 13, 11 * s, 24, 11 * s);
    curve(44, 11 * s, 56, 2 * s, 73, 2 * s);
    for (let i = 14; i >= 2; i -= 2) stroke(s > 0 ? '#221c1617' : '#4216000d', i);
  }
  for (let j = -4; j <= 4; j++) {
    c.beginPath();
    for (let i = 21 + Math.abs(j % 2) * 1.5; i < 70; i += 3.25) {
      const v = j * 2.33,
        taper = min(1, (80 - i) / 42);
      move(i, (v - 1.9) * taper);
      c.quadraticCurveTo(...pt(i + 3.4, v * taper), ...pt(i, (v + 1.9) * taper));
    }
    stroke(j % 2 ? '#fff9ce8f' : '#40221248', 0.22);
  }
  c.restore();
  c.beginPath();
  move(28, 0);
  curve(39, -4, 48, 2, 61, 0);
  curve(52, -1, 37, 5, 28, 0);
  fill(fin + 'bd');
  stroke('#fff2cb9c', 0.46);
  for (const s of [-1, 1]) {
    c.beginPath();
    move(11, s * 9);
    curve(18, s * 10, 22, s * 6, 21, s * 3);
    stroke('#38241585', 0.45);
    dot(9, s * 7.5, 1.68, edge);
    dot(9, s * 7.5, 1.36, '#efd190');
    dot(8.9, s * 7.5, 0.99, '#1c1c16');
    dot(8.55, s * 7.9, 0.31, '#fffce2');
    c.beginPath();
    move(1.3, s * 2.8);
    curve(0, s * 5, 3, s * 6, 4, s * 9);
    stroke(edge, 0.35);
  }
  if (f.jaw > 0) dot(0, 0, 1.65 * f.jaw, edge);
  c.restore();
}
