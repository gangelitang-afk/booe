// Static pigments. Same seed at every resolution, including the print.
const { sin, cos, PI } = Math;
const tau = PI * 2;
export const seasons = [
  ['桃溪', '桃花流水鳜鱼肥', '#91af86', '#ddad99'],
  ['听荷', '鱼戏莲叶间', '#55988d', '#96ab77'],
  ['枫渡', '秋水共长天一色', '#999561', '#ca8553'],
  ['寒汀', '独钓寒江雪', '#638e9b', '#8299a2'],
];

export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

export function bank(c, w, h, season, foreground) {
  const r = random(5813 + season);
  const portrait = w < h * 0.95;
  const size = Math.min(w * 0.164, h * 0.236) * (portrait ? 1.39 : 1);
  const [, , jade, tint] = seasons[season];
  function dab(x, y, radius, color, opacity) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color + '00');
    c.globalAlpha = opacity;
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    c.globalAlpha = 1;
  }
  function spot(x, y, a, b, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, a, b, angle, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function line(color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function local(x, y, scale, angle, draw) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.rotate(angle);
    draw();
    c.restore();
  }
  // Pools of celadon wash and stray grains along their edges.
  c.fillStyle = season === 3 ? '#eff0e9' : '#f8f3e6';
  c.fillRect(0, 0, w, h);
  for (const [x, y] of [
    [0.96, 0.4],
    [0.07, 0.74],
    [0.58, 0.36],
    [0.68, 0.74],
  ]) {
    const strong = x < 0.2 || x > 0.8;
    dab(w * x, h * y, size * (strong ? 2.65 : 1.7), jade, strong ? 0.38 : 0.14);
    for (let i = 0; i < 110; i++) {
      const a = r() * tau,
        d = r() * size * 1.84;
      const dx = x * w + d * cos(a),
        dy = y * h + d * sin(a) * 0.68;
      dab(dx, dy, size * (0.04 + r() * 0.45), r() < 0.7 ? jade : tint, (strong ? 0.08 : 0.035) * r());
      spot(dx, dy, 0.3 + r() * 1.5, 0.4 + r(), '#54654528', a);
    }
  }
  // A broken contour is less regular than a stack of concentric rings.
  for (const [x, y, k] of [
    [0.8, 0.32, 1],
    [0.19, 0.73, 0.79],
    [0.59, 0.48, 0.46],
  ]) {
    for (let j = 0; j < 14; j++) {
      const a = r() * tau,
        radius = size * k * (0.8 + j * 0.051);
      c.beginPath();
      c.ellipse(w * x, h * y, radius, radius * 0.74, -0.28, a, a + 0.2 + r() * 2.6);
      line(j % 3 ? '#fffdf4a3' : jade + '44', 0.4 + r() * 1.25);
    }
  }

  // Fish slip under overhanging plants.
  c = foreground;
  c.clearRect(0, 0, w, h);
  function leaf(x, y, k, angle, dark) {
    local(x, y, (size * k) / 100, angle, () => {
      c.scale(1, 0.8);
      const phase = r() * tau;
      function edge(a) {
        const rho = 94 + 5 * sin(a * 7 + phase) + 2 * sin(a * 15) + 1.2 * sin(a * 37 + phase) + 2 * r();
        return [rho * cos(a), rho * sin(a)];
      }
      dab(6, 10, 126, '#123e35', 0.45);
      c.beginPath();
      c.moveTo(3, 0);
      for (let i = 0; i <= 360; i++) c.lineTo(...edge(0.155 + ((tau - 0.33) * i) / 360));
      c.closePath();
      const g = c.createLinearGradient(-45, -83, 35, 92);
      g.addColorStop(0, dark ? '#759973' : '#bdc691');
      g.addColorStop(0.42, dark ? '#386c59' : '#86a67c');
      g.addColorStop(1, dark ? '#164f49' : '#467b6c');
      c.fillStyle = g;
      c.fill();
      line('#163e345c', 0.8);
      c.clip();
      for (let i = 0; i < 95; i++) {
        const a = r() * tau,
          d = r() * 104;
        dab(cos(a) * d, sin(a) * d, 6 + r() * 39, r() < 0.5 ? '#082e2d' : '#eddf99', r() * 0.28);
      }
      for (let i = 0; i < 23; i++) {
        const a = 0.16 + i * 0.27 + r() * 0.08;
        local(0, 0, 1, a, () => {
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(46, -7, 106, 2);
          c.lineTo(42, 6);
          c.closePath();
          c.fillStyle = i % 3 ? '#cfe5b71c' : '#09342d21';
          c.fill();
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(46, -7, 106, 2);
          line('#fcf5bc85', 0.38 + r() * 0.84);
          for (let j = 0; j < 18; j++) {
            const d = 20 + r() * 70,
              side = j % 2 ? 1 : -1;
            c.beginPath();
            c.moveTo(d, -2);
            c.quadraticCurveTo(d + 11, side * 3, d + 19, side * (4 + d * 0.1));
            line('#fcf5bc55', 0.35);
          }
        });
      }
      dab(0, 0, 32, '#eee699', 0.55);
      spot(0, 0, 4, 3, '#e3d992');
      for (let i = 0; i < 1300; i++) {
        const a = r() * tau,
          d = 105 * Math.sqrt(r());
        spot(d * cos(a), d * sin(a), r() * 1.25, r() * 0.75, i % 3 ? '#09362d29' : '#eff1b340', a);
      }
      for (let i = 0; i < 6; i++) {
        const a = tau * r(),
          d = 25 + r() * 50,
          b = r() * 3 + 0.9,
          x = d * cos(a),
          y = d * sin(a);
        spot(x + 1, y + 2, b, b, '#16393577');
        spot(x, y, b, b, '#c1e1cbab');
        spot(x - b * 0.3, y - b * 0.36, b * 0.44, b * 0.35, '#fffef2');
      }
    });
  }

  function lotus(x, y, k) {
    local(x, y, (k * size) / 100, -0.29, () => {
      c.scale(1, 0.85);
      dab(0, 10, 69, '#302524', 0.56);
      for (let j = 0; j < 3; j++) {
        const n = 10 - j * 2;
        for (let i = 0; i < n; i++)
          local(0, 0, 1 - j * 0.208, ((i + j * 0.47) * tau) / n + r() * 0.17, () => {
            const len = 53 + r() * 16;
            const g = c.createLinearGradient(0, -len, 0, 0);
            g.addColorStop(0, '#cc4d55');
            g.addColorStop(0.2, '#efa7a1');
            g.addColorStop(0.65, '#fffbeb');
            g.addColorStop(1, '#f3dca3');
            c.beginPath();
            c.moveTo(0, 0);
            c.bezierCurveTo(-25, -15, -12, -len * 0.66, 0, -len);
            c.bezierCurveTo(13, -len * 0.65, 24, -12, 0, 0);
            c.fillStyle = g;
            c.fill();
            line('#ae444357', 0.52);
            for (let m = -6; m <= 6; m++) {
              c.beginPath();
              c.moveTo(0, -len);
              c.quadraticCurveTo(m * 3.45, -len * 0.48, 0, -4);
              line(m % 2 ? '#fff4ed8f' : '#c5445436', 0.5);
            }
          });
      }
      for (let i = 0; i < 64; i++) {
        const a = r() * tau,
          d = 8 + r() * 9;
        spot(d * cos(a), d * sin(a), 2, 1, i % 2 ? '#ca7424' : '#ffcc4d', a);
      }
      spot(0, 0, 9, 9, '#e9b83f');
      for (let i = 0; i < 9; i++) spot(6 * sin(i * 2.4), 6 * cos(i * 2.4), 1, 1, '#ad7223');
    });
  }

  function bough(x, y, k, angle) {
    local(x, y, (k * size) / 100, angle, () => {
      function twig(len, width, depth) {
        const bend = (r() - 0.52) * len * 0.65;
        c.beginPath();
        c.moveTo(-1, -width * 0.44);
        c.quadraticCurveTo(len * 0.56, bend, len, -width * 0.31);
        c.lineTo(len, width * 0.31);
        c.quadraticCurveTo(len * 0.51, bend + width, 0, width * 0.56);
        c.fillStyle = depth > 2 ? '#322f28e6' : '#3e3b34c9';
        c.fill();
        if (season === 3) {
          c.beginPath();
          c.moveTo(0, width * 0.5);
          c.quadraticCurveTo(len * 0.56, bend + width, len, width * 0.4);
          line('#ffffffde', width * 0.48);
        }
        if (depth > 0) {
          local(len, 0, 1, r() * 0.8 - 0.44, () => twig(len * 0.8, width * 0.6, depth - 1));
          local(len * 0.75, bend * 0.38, 1, (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), () =>
            twig(len * 0.62, width * 0.46, depth - 1),
          );
        }
        if (depth < 2)
          for (let i = 0; i < 3; i++) {
            local(len * r(), (r() - 0.5) * 12, 0.5 + r(), r() * tau, () => {
              if (season === 2) {
                c.fillStyle = ['#b03721dd', '#ce591ad9', '#ac3219ce', '#e59940d9'][Math.floor(r() * 4)];
                for (let j = -2; j <= 2; j++)
                  local(0, 0, 1, j * 0.76, () => {
                    c.beginPath();
                    c.moveTo(0, 0);
                    c.lineTo(3, -6);
                    c.lineTo(0, -17 + Math.abs(j) * 3.5);
                    c.lineTo(-3, -6);
                    c.fill();
                    line('#89332470', 0.45);
                    c.beginPath();
                    c.moveTo(0, 0);
                    c.lineTo(0, -14 + Math.abs(j) * 3);
                    line('#ffe0a580', 0.55);
                  });
              } else {
                for (let j = 0; j < 5; j++) {
                  const a = (j * tau) / 5;
                  spot(
                    cos(a) * 4,
                    sin(a) * 4,
                    4.1,
                    3.4,
                    season === 3 ? '#fffcf2e6' : i ? '#edaaa5e6' : '#ffdfd3f2',
                    a,
                  );
                }
                dab(0, 0, 6, season === 3 ? '#d8ac83' : '#b52e26', 0.86);
                for (let j = 0; j < 13; j++) {
                  const a = (j * tau) / 13;
                  const length = j % 2 ? 2.4 : 3.8;
                  const x = length * cos(a);
                  const y = length * sin(a);
                  c.beginPath();
                  c.moveTo(0, 0);
                  c.lineTo(x, y);
                  line('#942e2dba', 0.23);
                  spot(x, y, 0.37, 0.37, j % 2 ? '#9b4134' : '#fff1b2');
                }
                spot(0, 0, 0.82, 0.82, '#ba3b2a');
              }
            });
          }
      }
      twig(62, 9, 4);
    });
  }

  function reeds(x, y, k) {
    local(x, y, (k * size) / 100, 0, () => {
      for (let j = 0; j < 18; j++) {
        const a = r() * 128,
          b = r() * 125;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(a * 0.28, -b * 1.35, a, -b);
        c.quadraticCurveTo(a * 0.28 + r() * 15, -b * 1.25, 0, 0);
        c.fillStyle = season === 3 ? '#334e5080' : j % 2 ? '#365d43a1' : '#53663c8a';
        c.fill();
      }
    });
  }
  reeds(-size * 0.08, h * 0.84, 0.76);
  if (season === 1) {
    const x = w - size * 0.48,
      y = Math.max(108 + size * 0.53, h * 0.36);
    leaf(x - size * 0.8, y - size * 0.17, 0.46, -2, false);
    leaf(x + size * 0.45, y - size * 0.14, 0.86, 2.85, true);
    leaf(x + size * 0.28, y + size * 0.76, 0.42, 1.9, false);
    leaf(x - size * 0.47, y + size * 0.27, 0.53, 2.03, true);
    lotus(x - size * 0.53, y - size * 0.04, 0.92);
    leaf(size * 0.23, h * 0.748, 0.61, -0.85, true);
    leaf(size * 0.85, h * 0.77, 0.29, 0.21, false);
  } else {
    bough(w + size * 0.12, Math.max(110, h * 0.24), 1.15, 2.74);
    bough(w + size * 0.1, Math.max(115, h * 0.25), 1, 1.87);
    bough(-size * 0.25, h * 0.798, 0.64, -0.3);
  }
}
