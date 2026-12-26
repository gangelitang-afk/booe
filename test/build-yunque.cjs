// Offline terrain baker. Run with Node + sharp. A monochrome relief plus
// coverage per ridge lets the GPU re-light the scroll at any hour.
const sharp = require('sharp');
const dir = __dirname + '/../public/assets/yunque/';
let seed = 50128;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const table = Float32Array.from({ length: 65536 }, rand);
const mix = (a, b, t) => a + (b - a) * t;
const fade = (t) => t * t * (3 - 2 * t);
function noise(x, y, mask = 255) {
  let i = Math.floor(x),
    j = Math.floor(y);
  let u = fade(x - i),
    v = fade(y - j);
  let a = i & mask,
    b = (i + 1) & mask,
    c = (j & mask) * 256,
    d = ((j + 1) & mask) * 256;
  return mix(mix(table[a + c], table[b + c], u), mix(table[a + d], table[b + d], u), v);
}
function fb(x, y, octaves = 7, period = 256) {
  let sum = 0,
    amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (noise(x, y, period - 1) - 0.5);
    x = x * 2 + 4.38;
    y = y * 2 + 9.1;
    amp *= 0.55;
    period = Math.min(256, period * 2);
  }
  return sum;
}
async function cloud() {
  const N = 1024,
    pixels = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) {
    const x = ((i % N) * 8) / N,
      y = (Math.floor(i / N) * 8) / N;
    const a = fb(x, y, 8, 8),
      b = fb(x + 11, y + 53, 8, 8);
    const w = fb(x + a * 2.6, y + b * 2.6, 8, 8);
    pixels[3 * i] = 128 + a * 255;
    pixels[3 * i + 1] = 128 + w * 255;
    pixels[3 * i + 2] = 128 + b * 255;
  }
  await sharp(pixels, { raw: { width: N, height: N, channels: 3 } })
    .webp({ quality: 94 })
    .toFile(dir + 'haze.webp');
}

// x and y are in units of view height. The nearest summit is a level
// terrace, with its own five-storey timber pavilion and windswept pines.
const ranges = [
  [
    [-1.6, 0.42],
    [-0.9, 0.34],
    [-0.65, 0.4],
    [-0.45, 0.29],
    [-0.29, 0.39],
    [-0.22, 0.34],
    [-0.16, 0.41],
    [0.05, 0.45],
    [0.28, 0.33],
    [0.42, 0.4],
    [0.79, 0.28],
    [1.6, 0.45],
  ],
  [
    [-1.6, 0.48],
    [-0.84, 0.39],
    [-0.64, 0.53],
    [-0.49, 0.42],
    [-0.385, 0.3],
    [-0.31, 0.46],
    [-0.25, 0.39],
    [-0.18, 0.51],
    [-0.07, 0.51],
    [0.01, 0.55],
    [0.14, 0.435],
    [0.18, 0.49],
    [0.44, 0.39],
    [0.52, 0.46],
    [0.6, 0.32],
    [0.71, 0.245],
    [0.78, 0.43],
    [0.95, 0.385],
    [1.6, 0.4],
  ],
  [
    [-1.6, 0.5],
    [-0.93, 0.39],
    [-0.76, 0.5],
    [-0.67, 0.42],
    [-0.59, 0.5],
    [-0.525, 0.46],
    [-0.48, 0.565],
    [-0.378, 0.516],
    [-0.325, 0.435],
    [-0.285, 0.46],
    [-0.255, 0.58],
    [-0.21, 0.6],
    [-0.14, 0.602],
    [0.005, 0.64],
    [0.1, 0.56],
    [0.17, 0.53],
    [0.21, 0.485],
    [0.24, 0.49],
    [0.273, 0.393],
    [0.315, 0.365],
    [0.348, 0.39],
    [0.38, 0.453],
    [0.415, 0.42],
    [0.45, 0.56],
    [0.575, 0.52],
    [0.647, 0.46],
    [0.708, 0.51],
    [0.9, 0.42],
    [1.6, 0.56],
  ],
];
async function ridge(layer) {
  const scale = [980, 1280, 1920][layer],
    width = 2 * scale,
    height = Math.ceil(0.72 * scale);
  const bytes = Buffer.alloc(width * height * 4),
    path = ranges[layer];
  const svg = [];
  function line(points, shade, size) {
    svg.push(
      '<polyline points="' +
        points.map(([x, y]) => x + ',' + y).join(' ') +
        '" fill="none" stroke="rgb(' +
        [shade, shade, shade] +
        ')" stroke-width="' +
        size +
        '"/>',
    );
  }
  function poly(points, shade) {
    svg.push(
      '<polygon points="' +
        points.map(([x, y]) => x + ',' + y).join(' ') +
        '" fill="rgb(' +
        [shade, shade, shade] +
        ')"/>',
    );
  }
  function pine(x, y, h) {
    let lean = (rand() - 0.5) * h * 0.9;
    line(
      [
        [x, y + 2],
        [x + lean * 0.24, y - 0.47 * h],
        [x + lean, y - h],
      ],
      18,
      h * 0.066,
    );
    for (let j = 0; j < 9; j++) {
      let t = 0.28 + rand() * 0.72,
        l = h * (0.23 + rand() * 0.42) * (1.25 - t * 0.7) * (j % 2 ? 1 : -1);
      let a = x + lean * t * t,
        b = y - h * t;
      line(
        [
          [a, b],
          [a + l * 0.68, b - h * 0.1],
          [a + l, b - h * 0.07],
        ],
        26,
        h * 0.043,
      );
      for (let k = 0; k < 6; k++) {
        let px = a + l * (0.5 + rand() * 0.75),
          py = b - h * (0.08 + rand() * 0.11),
          r = h * (0.04 + rand() * 0.12);
        poly(
          [
            [px - r, py],
            [px - 0.6 * r, py - 0.35 * r],
            [px, py - r * 0.63],
            [px + r, py],
            [px, py + r * 0.3],
          ],
          16 + Math.floor(rand() * 40),
        );
      }
    }
  }
  const tops = [];
  for (let i = 0; i < width; i++) {
    let x = i / scale - 1;
    const roof = layer === 2 && Math.abs(x - 0.304) < 0.03;
    let j = 1;
    while (path[j][0] < x) j++;
    let [a, b] = path[j - 1],
      [c, d] = path[j];
    const profile = mix(b, d, mix((x - a) / (c - a), fade((x - a) / (c - a)), 0.55));
    const rough = fb(24 * x, layer * 8, 6) * 0.094 + fb(79 * x, 58, 4) * 0.028;
    let top =
      layer === 2
        ? mix(
            0.366 + rough * 0.21,
            profile + rough,
            fade(Math.max(0, Math.min(1, (Math.abs(x - 0.304) - 0.022) / 0.022))),
          )
        : profile + rough;
    tops.push(top);
    if (layer && rand() < 0.022 && !roof && top < 0.49)
      pine(i, top * scale + 1, (0.002 + rand() ** 3 * 0.015) * scale * layer * 0.5);
  }
  // March the exposed vertical face. Warp strata by local slope and
  // measure the grazing light hitting folds of stone from the valley.
  for (let j = 0; j < height; j++) {
    let prev;
    for (let i = 0; i < width; i++) {
      const x = i / scale - 1,
        y = j / scale;
      const dx = (y - 0.41) * (0.054 * Math.sin(38 * x + layer) + 0.15 * Math.sin(x * 10));
      if (y < tops[i] - 0.13) {
        prev = undefined;
        continue;
      }
      let f = fb(x * 16 + 42, y * 7 + layer);
      let u = x + f * 0.044 + dx * 0.32;
      const offset = (u - x) * scale * Math.min(1, Math.abs(y - tops[i]) * 14);
      const sample = Math.max(0, Math.min(width - 1, i + offset));
      const ix = Math.min(width - 2, Math.floor(sample));
      const z = y - mix(tops[ix], tops[ix + 1], sample - ix);
      // Coverage across a pixel projected onto the local ridge normal.
      const slope = (tops[ix + 1] - tops[ix]) * scale;
      const coverage = Math.min(1, 0.5 + z * scale / Math.sqrt(1 + slope * slope));
      if (coverage <= 0) {
        prev = undefined;
        continue;
      }
      // Long ink washes follow the face. Keep the dry-brush grain out of
      // the derivative: a single bright texel becomes a streak at 4K.
      const flutes = fb(u * 65, y * 12, 4) + 0.42 * fb(u * 153, y * 31, 3);
      const relief = fb(u * 24, y * 6, 5) + 0.68 * flutes;
      const side = x > 0 ? 1 : -1;
      const lit = Math.tanh(((prev ?? relief) - relief) * side * scale / 42);
      prev = relief;
      const brush = fb(u * 302, y * 77, 3);
      const col = 74 + 136 * relief + 39 * lit + brush * 30 + rand() * 7 +
        Math.max(0, 1 - z * 63) * 34;
      let p = (j * width + i) * 4;
      bytes[p] = bytes[p + 1] = bytes[p + 2] = Math.max(5, Math.min(198, col));
      bytes[p + 3] = Math.round(coverage * 255);
    }
  }
  if (layer === 2) {
    for (let i = 0; i < 24; i++) {
      let x = 0.303 + (rand() > 0.5 ? 1 : -1) * (0.037 + rand() * 0.066);
      pine(
        (1 + x) * scale,
        tops[Math.floor((1 + x) * scale)] * scale + 4,
        scale * (0.006 + rand() * 0.016),
      );
    }
    // A separate four-sample-per-unit inset keeps fine roof lines and
    // window mullions sharp in portrait prints without a huge ridge map.
    const start = svg.length;
    for (let i = 0; i < 5; i++) {
      const k = 1 - 0.108 * i;
      svg.push('<g transform="translate(0 ' + -i * 27 + ') scale(' + k + ' 1)">');
      poly(
        [
          [-40, 0],
          [40, 0],
          [37, -22],
          [-37, -22],
        ],
        22,
      );
      for (let n = -4; n <= 4; n++) {
        svg.push(
          '<rect x="' +
            (n * 7.8 - 2.8) +
            '" y="-17" width="5.6" height="11" fill="' +
            (rand() > 0.22 ? '#eb3737' : '#642121') +
            '"/>',
        );
        line(
          [
            [n * 7.8, -17],
            [n * 7.8, -6],
          ],
          45,
          0.8,
        );
      }
      line(
        [
          [-43, -3],
          [43, -3],
        ],
        125,
        2,
      );
      for (let n = -8; n <= 8; n++)
        line(
          [
            [n * 5, -9],
            [n * 5, -3],
          ],
          19,
          1,
        );
      line(
        [
          [-42, -9],
          [42, -9],
        ],
        20,
        1.4,
      );
      const peak = i === 4 ? -58 : -38;
      const roof = [
        [-68, -38],
        [-56, -30],
        [-44, -28],
        [-30, -30],
        [-20, -33],
        [0, peak],
        [20, -33],
        [30, -30],
        [44, -28],
        [56, -30],
        [68, -38],
        [54, -23],
        [38, -19],
        [0, -18],
        [-38, -19],
        [-54, -23],
      ];
      poly(roof, 14);
      for (let a = -50; a <= 50; a += 4) {
        line(
          [
            [a * 0.22, peak + 5],
            [a * 0.65, -28],
            [a, -22],
          ],
          79,
          0.7,
        );
      }
      line(roof.slice(0, 11), 210, 1.65);
      line(roof.slice(11), 84, 1.1);
      for (const x of [-39, -24, 24, 39]) {
        line([[x, -2], [x, -20]], 9, 2.1);
        line([[x - 4, -18], [x, -14], [x + 4, -18]], 68, 1.5);
      }
      for (let s of [-1, 1]) {
        line(
          [
            [s * 57, -28],
            [s * 57, -19],
          ],
          12,
          1,
        );
        poly(
          [
            [s * 55, -19],
            [s * 57, -23],
            [s * 59, -19],
          ],
          99,
        );
      }
      svg.push('</g>');
    }
    line(
      [
        [0, -161],
        [0, -193],
      ],
      16,
      2,
    );
    for (let n = 0; n < 6; n++)
      line(
        [
          [-5 + n * 0.6, -164 - n * 3],
          [5 - n * 0.6, -164 - n * 3],
        ],
        28,
        1.5,
      );
    const detail = '<svg width="608" height="832" viewBox="-76 -201 152 208">' +
      svg.splice(start).join('') + '</svg>';
    await sharp(Buffer.from(detail)).webp({ lossless: true }).toFile(dir + 'pavilion.webp');
  }
  let img = sharp(bytes, { raw: { width, height, channels: 4 } });
  if (layer)
    img = img.composite([
      {
        input: Buffer.from(
          '<svg width="' + width + '" height="' + height + '">' + svg.join('') + '</svg>',
        ),
      },
    ]);
  await img.webp({ quality: layer === 2 ? 94 : 89, smartSubsample: true }).toFile(dir + 'ridge' + layer + '.webp');
}
(async () => {
  await cloud();
  for (let i = 0; i < 3; i++) await ridge(i);
})();
