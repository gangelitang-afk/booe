import * as THREE from 'three';

// ---------- 确定性伪随机与 2D 值噪声 ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, seed = 1337) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, seed = 1337) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x, y, octaves = 5, seed = 1337) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + i * 79);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return val / norm;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureTexture(canvas, { srgb = true, repeatX = 1, repeatY = 1, aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// ---------- 1. 自建 HDR 摄影棚环境贴图（金属与玻璃高光灵魂） ----------
export function createStudioEnvMap(renderer, preset = 'study') {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const palettes = {
    study: {
      bg: 0x16110d,
      key: 0xffe4b8,
      keyInt: 7.5,
      rim: 0x9ec5e8,
      rimInt: 4.0,
      warmBounce: 0xd9934c,
      bounceInt: 3.4,
      topStrip: 0xfff3de,
      topInt: 5.5,
      accent: 0xc95238
    },
    midnight: {
      bg: 0x090b12,
      key: 0xffc67c,
      keyInt: 8.2,
      rim: 0x5c89c9,
      rimInt: 4.8,
      warmBounce: 0x9e5f28,
      bounceInt: 2.6,
      topStrip: 0xdce7ff,
      topInt: 3.6,
      accent: 0xd14c34
    },
    vitrine: {
      bg: 0x11151b,
      key: 0xf4f8ff,
      keyInt: 7.2,
      rim: 0xaad4ff,
      rimInt: 5.6,
      warmBounce: 0xe6cfa8,
      bounceInt: 2.4,
      topStrip: 0xffffff,
      topInt: 6.4,
      accent: 0x7ab4e6
    }
  };
  const p = palettes[preset] || palettes.study;
  envScene.background = new THREE.Color(p.bg);

  // 柔和渐变摄影棚柔光箱贴图（消除硬边白色方块倒影，让黄铜与玻璃反射如丝绸般顺滑）
  const makeSoftboxTex = (hex, intensity) => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const col = new THREE.Color(hex);
    const r = Math.min(255, Math.round(col.r * 255));
    const g = Math.min(255, Math.round(col.g * 255));
    const b = Math.min(255, Math.round(col.b * 255));
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0.0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.42, `rgba(${r},${g},${b},0.65)`);
    grad.addColorStop(0.78, `rgba(${r},${g},${b},0.16)`);
    grad.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { tex, scalar: intensity };
  };

  // 高对比暗幕围壳（金属在暗底上反射柔边灯带才会显高级）
  const addSoftbox = (w, h, pos, rot, colorHex, intensity) => {
    const { tex, scalar } = makeSoftboxTex(colorHex, intensity);
    const col = new THREE.Color(1, 1, 1).multiplyScalar(scalar);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  // 主侧柔光窗（模拟书房斜阳/展柜主灯）
  addSoftbox(14, 10, [14, 9, 10], [0, -Math.PI * 0.35, 0], p.key, p.keyInt * 0.85);
  // 顶置柔光带（在圆形黄铜环上拉出丝滑弧形高光，而非生硬白块）
  addSoftbox(20, 4.5, [2, 17, 4], [Math.PI / 2, 0, 0.25], p.topStrip, p.topInt * 0.62);
  addSoftbox(14, 3.2, [-7, 16, -6], [Math.PI / 2, 0, -0.5], p.key, p.topInt * 0.48);
  // 冷色轮廓边光带（金属倒角锐利分隔）
  addSoftbox(7, 15, [-16, 6, -9], [0, Math.PI * 0.36, 0], p.rim, p.rimInt * 0.78);
  addSoftbox(16, 3.2, [0, 4, -18], [0, 0, 0], p.rim, p.rimInt * 0.52);
  // 暖色低位桌面反射卡
  addSoftbox(14, 5, [8, -4, 12], [-0.4, -Math.PI * 0.25, 0], p.warmBounce, p.bounceInt * 0.72);
  // 极克制的朱砂/暖铜细线反射点缀
  addSoftbox(3.5, 10, [-12, 3, 12], [0, Math.PI * 0.75, 0], p.accent, 1.8);

  // 顶部与底部漫射环带
  const hemiGeo = new THREE.SphereGeometry(28, 24, 16);
  const hemiMat = new THREE.MeshBasicMaterial({
    color: p.bg,
    side: THREE.BackSide
  });
  envScene.add(new THREE.Mesh(hemiGeo, hemiMat));

  const rt = pmrem.fromScene(envScene, 0.032, 0.1, 100);
  pmrem.dispose();
  return rt;
}

// ---------- 2. 拉丝黄铜 / 古铜 / 日内瓦条纹 纹理组 ----------
export function createBrushedBrassMaps({
  baseHex = '#cfa45d',
  darkHex = '#8d652c',
  lightHex = '#ecd096',
  radial = false,
  genevaStripes = false,
  seed = 101
} = {}) {
  const size = 512;
  const colCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);

  const cCtx = colCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  const rand = mulberry32(seed);

  // 基底色
  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (genevaStripes) {
    // 瑞士高级制表「日内瓦条纹 Côtes de Genève」
    const stripeCount = 8;
    const stripeW = size / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const x0 = i * stripeW;
      const gCol = cCtx.createLinearGradient(x0, 0, x0 + stripeW, 0);
      gCol.addColorStop(0.0, darkHex);
      gCol.addColorStop(0.18, lightHex);
      gCol.addColorStop(0.52, baseHex);
      gCol.addColorStop(0.88, lightHex);
      gCol.addColorStop(1.0, darkHex);
      cCtx.fillStyle = gCol;
      cCtx.fillRect(x0, 0, stripeW, size);

      const gR = rCtx.createLinearGradient(x0, 0, x0 + stripeW, 0);
      gR.addColorStop(0.0, '#626262');
      gR.addColorStop(0.35, '#2b2b2b');
      gR.addColorStop(0.7, '#4d4d4d');
      gR.addColorStop(1.0, '#666666');
      rCtx.fillStyle = gR;
      rCtx.fillRect(x0, 0, stripeW, size);

      const gB = bCtx.createLinearGradient(x0, 0, x0 + stripeW, 0);
      gB.addColorStop(0.0, '#626262');
      gB.addColorStop(0.5, '#a8a8a8');
      gB.addColorStop(1.0, '#626262');
      bCtx.fillStyle = gB;
      bCtx.fillRect(x0, 0, stripeW, size);

      // 每条内部的弧形抛光细丝
      for (let a = 0; a < 95; a++) {
        const y = rand() * size;
        const alpha = 0.06 + rand() * 0.1;
        bCtx.strokeStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
        bCtx.lineWidth = 0.8;
        bCtx.beginPath();
        bCtx.arc(x0 + stripeW * 0.5, y + stripeW * 0.85, stripeW * 0.92, Math.PI * 1.18, Math.PI * 1.82);
        bCtx.stroke();
      }
    }
  } else if (radial) {
    // 车床同心圆拉丝（齿轮、刻度盘）
    const cx = size / 2;
    const cy = size / 2;
    for (let i = 0; i < 650; i++) {
      const r = 6 + rand() * (size * 0.52);
      const bright = rand() > 0.48;
      cCtx.strokeStyle = bright
        ? `rgba(255,244,214,${0.04 + rand() * 0.08})`
        : `rgba(54,34,12,${0.04 + rand() * 0.09})`;
      cCtx.lineWidth = 0.6 + rand() * 1.3;
      cCtx.beginPath();
      cCtx.arc(cx, cy, r, 0, Math.PI * 2);
      cCtx.stroke();

      rCtx.strokeStyle = bright ? 'rgba(30,30,30,0.16)' : 'rgba(130,130,130,0.16)';
      rCtx.lineWidth = 0.8 + rand() * 1.2;
      rCtx.beginPath();
      rCtx.arc(cx, cy, r, 0, Math.PI * 2);
      rCtx.stroke();

      bCtx.strokeStyle = bright ? 'rgba(215,215,215,0.2)' : 'rgba(45,45,45,0.2)';
      bCtx.lineWidth = 0.7 + rand() * 1.0;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r, 0, Math.PI * 2);
      bCtx.stroke();
    }
  } else {
    // 线状拉丝金属（表壳、浑天环、支柱）
    for (let i = 0; i < 900; i++) {
      const y = rand() * size;
      const bright = rand() > 0.47;
      cCtx.fillStyle = bright
        ? `rgba(255,242,208,${0.03 + rand() * 0.07})`
        : `rgba(48,30,10,${0.03 + rand() * 0.08})`;
      cCtx.fillRect(0, y, size, 0.7 + rand() * 1.4);

      rCtx.fillStyle = bright ? 'rgba(28,28,28,0.18)' : 'rgba(125,125,125,0.15)';
      rCtx.fillRect(0, y, size, 0.8 + rand() * 1.5);

      bCtx.fillStyle = bright ? 'rgba(205,205,205,0.22)' : 'rgba(55,55,55,0.22)';
      bCtx.fillRect(0, y, size, 0.7 + rand() * 1.2);
    }
  }

  // 轻微岁月包浆斑驳（让材质真实而非塑料镜面）
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 24 + rand() * 76;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, 'rgba(65,42,16,0.065)');
    g.addColorStop(1, 'rgba(65,42,16,0)');
    cCtx.fillStyle = g;
    cCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const gr = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    gr.addColorStop(0, 'rgba(155,155,155,0.16)');
    gr.addColorStop(1, 'rgba(155,155,155,0)');
    rCtx.fillStyle = gr;
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  return {
    map: configureTexture(colCanvas, { srgb: true }),
    roughnessMap: configureTexture(roughCanvas, { srgb: false }),
    bumpMap: configureTexture(bumpCanvas, { srgb: false })
  };
}

// ---------- 3. 胡桃木 / 黑曜石精雕底座木纹 ----------
export function createWalnutWoodMaps() {
  const w = 1024;
  const h = 512;
  const col = makeCanvas(w, h);
  const rough = makeCanvas(w, h);
  const bump = makeCanvas(w, h);

  const cCtx = col.getContext('2d');
  const rCtx = rough.getContext('2d');
  const bCtx = bump.getContext('2d');

  const cImg = cCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const ny = y / h;
      const warp = fbm2D(nx * 5.5, ny * 2.2, 4, 307) * 0.45;
      const ring = Math.sin((ny * 26 + warp * 14) * Math.PI) * 0.5 + 0.5;
      const fine = fbm2D(nx * 46, ny * 6.5, 3, 911);
      const pore = valueNoise2D(nx * 190, ny * 28, 709);

      const t = ring * 0.65 + fine * 0.35;
      const poreDark = pore > 0.84 ? 0.68 : 1.0;

      // 深胡桃木漆面暖栗色
      const r = Math.min(255, Math.max(0, (36 + t * 58) * poreDark));
      const g = Math.min(255, Math.max(0, (21 + t * 34) * poreDark));
      const b = Math.min(255, Math.max(0, (14 + t * 21) * poreDark));

      const idx = (y * w + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      // 丝光大漆：木孔略糙，木肉温润
      const rv = Math.round(78 + (1 - t) * 42 + (pore > 0.84 ? 65 : 0));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      const bv = Math.round(118 + t * 44 - (pore > 0.84 ? 46 : 0));
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: configureTexture(col, { srgb: true }),
    roughnessMap: configureTexture(rough, { srgb: false }),
    bumpMap: configureTexture(bump, { srgb: false })
  };
}

// ---------- 4. 2048×2048 精密天球地平二十四节气 + 十二地支雕刻盘 ----------
export function createHorizonDialMaps() {
  const size = 2048;
  const cx = size / 2;
  const cy = size / 2;

  const col = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const ctx = col.getContext('2d');
  const bCtx = bump.getContext('2d');
  const rCtx = rough.getContext('2d');

  // 深黑曜石漆底 + 暖暗金径向微光
  const bgGrad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
  bgGrad.addColorStop(0.0, '#1e1915');
  bgGrad.addColorStop(0.52, '#141210');
  bgGrad.addColorStop(0.76, '#1a1612');
  bgGrad.addColorStop(0.92, '#231c14');
  bgGrad.addColorStop(1.0, '#17130f');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#4e4e4e';
  rCtx.fillRect(0, 0, size, size);

  // 内圈瑞士玑镂太阳纹（Guilloché rosette）
  ctx.save();
  ctx.translate(cx, cy);
  bCtx.save();
  bCtx.translate(cx, cy);
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(218, 179, 108, 0.14)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 190, Math.sin(a) * 190);
    ctx.lineTo(Math.cos(a) * 535, Math.sin(a) * 535);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(180,180,180,0.35)';
    bCtx.lineWidth = 1.5;
    bCtx.beginPath();
    bCtx.moveTo(Math.cos(a) * 190, Math.sin(a) * 190);
    bCtx.lineTo(Math.cos(a) * 535, Math.sin(a) * 535);
    bCtx.stroke();
  }
  ctx.restore();
  bCtx.restore();

  // 同心鎏金环线
  const rings = [
    { r: 992, w: 7, c: '#d8b26a' },
    { r: 974, w: 2.5, c: '#9f7b3e' },
    { r: 878, w: 4, c: '#d8b26a' },
    { r: 742, w: 3.5, c: '#c89e57' },
    { r: 626, w: 2.5, c: '#a68142' },
    { r: 538, w: 4.5, c: '#dfb972' },
    { r: 410, w: 2, c: '#8c6b36' }
  ];
  for (const rg of rings) {
    ctx.strokeStyle = rg.c;
    ctx.lineWidth = rg.w;
    ctx.beginPath();
    ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
    ctx.stroke();

    bCtx.strokeStyle = '#d4d4d4';
    bCtx.lineWidth = rg.w + 1;
    bCtx.beginPath();
    bCtx.arc(cx, cy, rg.r, 0, Math.PI * 2);
    bCtx.stroke();

    rCtx.strokeStyle = '#262626';
    rCtx.lineWidth = rg.w + 2;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rg.r, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // 外圈 360° 游标精密刻度
  for (let deg = 0; deg < 360; deg++) {
    const a = (deg * Math.PI) / 180 - Math.PI / 2;
    const isMajor = deg % 15 === 0;
    const isMid = deg % 5 === 0;
    const rOuter = 972;
    const rInner = isMajor ? 928 : isMid ? 944 : 956;
    const lw = isMajor ? 3.5 : isMid ? 2.0 : 1.1;

    ctx.strokeStyle = isMajor ? '#f0cf8b' : isMid ? '#c9a35f' : '#856a3b';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
    ctx.stroke();

    if (isMajor) {
      bCtx.strokeStyle = '#dadada';
      bCtx.lineWidth = lw;
      bCtx.beginPath();
      bCtx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
      bCtx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
      bCtx.stroke();

      // 角度数字
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 903, cy + Math.sin(a) * 903);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = '#e7c57f';
      ctx.font = '600 22px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(deg) + '°', 0, 0);
      ctx.restore();
    }
  }

  // 二十四节气环（春分在 0° 东方位起算）
  const solarTerms = [
    '春分', '清明', '谷雨', '立夏', '小满', '芒种',
    '夏至', '小暑', '大暑', '立秋', '处暑', '白露',
    '秋分', '寒露', '霜降', '立冬', '小雪', '大雪',
    '冬至', '小寒', '大寒', '立春', '雨水', '惊蛰'
  ];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const isCardinal = i % 6 === 0; // 二分二至

    // 宫格径向分割线
    const sepA = a - Math.PI / 24;
    ctx.strokeStyle = 'rgba(205, 165, 96, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(sepA) * 744, cy + Math.sin(sepA) * 744);
    ctx.lineTo(cx + Math.cos(sepA) * 876, cy + Math.sin(sepA) * 876);
    ctx.stroke();

    // 二分二至朱砂点缀
    if (isCardinal) {
      ctx.fillStyle = '#c84232';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 856, cy + Math.sin(a) * 856, 8.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx + Math.cos(a) * 806, cy + Math.sin(a) * 806);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = isCardinal ? '#f5dca4' : '#d5b270';
    ctx.font = `${isCardinal ? '700 40px' : '600 34px'} "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(solarTerms[i], 0, 0);
    ctx.restore();

    bCtx.save();
    bCtx.translate(cx + Math.cos(a) * 806, cy + Math.sin(a) * 806);
    bCtx.rotate(a + Math.PI / 2);
    bCtx.fillStyle = '#e5e5e5';
    bCtx.font = `${isCardinal ? '700 40px' : '600 34px'} "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif`;
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText(solarTerms[i], 0, 0);
    bCtx.restore();
  }

  // 十二地支 + 罗马时辰环
  const branches = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;

    ctx.save();
    ctx.translate(cx + Math.cos(a) * 684, cy + Math.sin(a) * 684);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = i % 3 === 0 ? '#e35542' : '#ebd093';
    ctx.font = '700 46px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(branches[i], 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(cx + Math.cos(a) * 580, cy + Math.sin(a) * 580);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#bfa069';
    ctx.font = '600 28px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(romans[i], 0, 0);
    ctx.restore();
  }

  // 精细星象方位罗盘指针花纹
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const isMain = i % 2 === 0;
    const rLen = isMain ? 520 : 475;
    ctx.strokeStyle = isMain ? 'rgba(235, 200, 128, 0.55)' : 'rgba(180, 145, 86, 0.35)';
    ctx.lineWidth = isMain ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 210, cy + Math.sin(a) * 210);
    ctx.lineTo(cx + Math.cos(a) * rLen, cy + Math.sin(a) * rLen);
    ctx.stroke();
  }

  return {
    map: configureTexture(col, { srgb: true }),
    bumpMap: configureTexture(bump, { srgb: false }),
    roughnessMap: configureTexture(rough, { srgb: false })
  };
}

// ---------- 5. 黄道二十八宿星官鎏金环带 ----------
export function createEclipticBandMaps() {
  const w = 2048;
  const h = 256;
  const col = makeCanvas(w, h);
  const bump = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  // 古铜拉丝底
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#7a5926');
  bg.addColorStop(0.14, '#c79b52');
  bg.addColorStop(0.5, '#b68941');
  bg.addColorStop(0.86, '#c79b52');
  bg.addColorStop(1.0, '#6a4b1e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 中间暗漆刻槽带
  ctx.fillStyle = '#241c13';
  ctx.fillRect(0, 44, w, h - 88);

  bCtx.fillStyle = '#868686';
  bCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#626262';
  bCtx.fillRect(0, 44, w, h - 88);

  // 上下细金边线
  ctx.fillStyle = '#f1d494';
  ctx.fillRect(0, 40, w, 5);
  ctx.fillRect(0, h - 45, w, 5);
  bCtx.fillStyle = '#dfdfdf';
  bCtx.fillRect(0, 40, w, 5);
  bCtx.fillRect(0, h - 45, w, 5);

  // 360 精细刻线
  for (let i = 0; i < 360; i++) {
    const x = (i / 360) * w;
    const major = i % 10 === 0;
    ctx.strokeStyle = major ? '#f3d79b' : 'rgba(220,185,115,0.45)';
    ctx.lineWidth = major ? 2.2 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x, 45);
    ctx.lineTo(x, major ? 74 : 60);
    ctx.moveTo(x, h - 45);
    ctx.lineTo(x, major ? h - 74 : h - 60);
    ctx.stroke();
  }

  // 二十八宿名与星图点线
  const mansions = [
    '角', '亢', '氐', '房', '心', '尾', '箕',
    '斗', '牛', '女', '虚', '危', '室', '壁',
    '奎', '娄', '胃', '昴', '毕', '觜', '参',
    '井', '鬼', '柳', '星', '张', '翼', '轸'
  ];
  const rand = mulberry32(2828);
  const step = w / mansions.length;

  for (let i = 0; i < mansions.length; i++) {
    const xCenter = (i + 0.5) * step;
    const xSep = i * step;

    ctx.strokeStyle = 'rgba(235, 198, 124, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(xSep, 46);
    ctx.lineTo(xSep, h - 46);
    ctx.stroke();

    // 宿名
    ctx.fillStyle = i % 7 === 0 ? '#e65a44' : '#f4da9c';
    ctx.font = '700 46px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mansions[i], xCenter, h * 0.5 - 6);

    bCtx.fillStyle = '#ededed';
    bCtx.font = '700 46px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText(mansions[i], xCenter, h * 0.5 - 6);

    // 微型星官连线点
    const pts = [];
    for (let s = 0; s < 3; s++) {
      pts.push([xSep + 14 + rand() * (step - 28), h * 0.72 + (rand() - 0.5) * 26]);
    }
    ctx.strokeStyle = 'rgba(240, 212, 146, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.stroke();

    ctx.fillStyle = '#fff0c4';
    for (const pt of pts) {
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    map: configureTexture(col, { srgb: true }),
    bumpMap: configureTexture(bump, { srgb: false })
  };
}

// ---------- 6. 底座黄铜铭牌（含朱砂印章） ----------
export function createMakerPlaqueTexture() {
  const w = 1024;
  const h = 320;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  // 鎏金古铜底
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0.0, '#c2974f');
  grad.addColorStop(0.45, '#e2be78');
  grad.addColorStop(1.0, '#9c7334');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 暗色内刻框
  ctx.fillStyle = '#1b1611';
  ctx.fillRect(18, 18, w - 36, h - 36);

  ctx.strokeStyle = '#dcb76d';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // 四角铆钉装饰
  const corners = [[48, 48], [w - 48, 48], [48, h - 48], [w - 48, h - 48]];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#d7b066';
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#332515';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 3);
    ctx.lineTo(cx + 6, cy + 3);
    ctx.stroke();
  }

  // 主铭文
  ctx.fillStyle = '#f3d99d';
  ctx.font = '900 72px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('渾 天 · 精 密 天 文 機 芯', w * 0.46, h * 0.42);

  // 副铭文
  ctx.fillStyle = '#bfa065';
  ctx.font = '600 24px Georgia, "Times New Roman", serif';
  ctx.fillText('GRAND BRASS ORRERY & TOURBILLON · BOOE.XYZ · NO. 01 · MMXXVI', w * 0.46, h * 0.74);

  // 右侧朱砂小印「止一」
  ctx.fillStyle = '#b93b2c';
  ctx.fillRect(w - 142, h * 0.28, 76, 134);
  ctx.strokeStyle = '#f0cc8b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(w - 137, h * 0.28 + 5, 66, 124);
  ctx.fillStyle = '#f7ebd4';
  ctx.font = '900 42px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif';
  ctx.fillText('止', w - 104, h * 0.42);
  ctx.fillText('一', w - 104, h * 0.62);

  return configureTexture(canvas, { srgb: true, repeatX: 1, repeatY: 1 });
}

// ---------- 7. 青金石月相副盘纹理 ----------
export function createMoonPhaseDialTexture() {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(404);

  // 青金石珐琅底
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.5);
  g.addColorStop(0, '#1e355c');
  g.addColorStop(0.75, '#13223e');
  g.addColorStop(1, '#0b1427');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 金粉繁星
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.2;
    ctx.fillStyle = `rgba(246, 217, 146, ${0.4 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 双金色满月
  for (const [mx, my] of [[cx, cy - 118], [cx, cy + 118]]) {
    const mg = ctx.createRadialGradient(mx - 14, my - 14, 6, mx, my, 68);
    mg.addColorStop(0, '#fff3c4');
    mg.addColorStop(0.55, '#e2b85f');
    mg.addColorStop(1, '#9d742c');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, 66, 0, Math.PI * 2);
    ctx.fill();
  }

  // 外金圈刻度
  ctx.strokeStyle = '#dfb86f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.stroke();

  return configureTexture(canvas, { srgb: true });
}

// ---------- 8. 行星 PBR 程序化纹理工厂 ----------
export function createPlanetTextures() {
  const planets = {};

  // --- 水星：陨坑玄武岩 ---
  {
    const w = 512, h = 256;
    const c = makeCanvas(w, h);
    const b = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const img = ctx.createImageData(w, h);
    const bImg = bCtx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbm2D((x / w) * 8, (y / h) * 4, 5, 11);
        const crater = Math.pow(Math.abs(valueNoise2D((x / w) * 24, (y / h) * 12, 23) - 0.5) * 2, 0.7);
        const v = n * 0.7 + crater * 0.3;
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.round(92 + v * 92);
        img.data[idx + 1] = Math.round(84 + v * 84);
        img.data[idx + 2] = Math.round(78 + v * 74);
        img.data[idx + 3] = 255;
        const bv = Math.round(v * 255);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    planets.mercury = {
      map: configureTexture(c, { srgb: true }),
      bumpMap: configureTexture(b, { srgb: false })
    };
  }

  // --- 金星：鎏金硫酸云涡 ---
  {
    const w = 512, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / w, ny = y / h;
        const swirl = fbm2D(nx * 6 + Math.sin(ny * 8) * 0.4, ny * 9, 5, 41);
        const band = Math.sin(ny * 18 + swirl * 4) * 0.5 + 0.5;
        const v = swirl * 0.65 + band * 0.35;
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.round(188 + v * 58);
        img.data[idx + 1] = Math.round(142 + v * 68);
        img.data[idx + 2] = Math.round(82 + v * 56);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    planets.venus = { map: configureTexture(c, { srgb: true }) };
  }

  // --- 地球：昼面海陆 + 夜面城市星火 + 云层 + 海洋高光遮罩 ---
  {
    const w = 1024, h = 512;
    const dayC = makeCanvas(w, h);
    const nightC = makeCanvas(w, h);
    const cloudC = makeCanvas(w, h);
    const specC = makeCanvas(w, h);

    const dCtx = dayC.getContext('2d');
    const nCtx = nightC.getContext('2d');
    const clCtx = cloudC.getContext('2d');
    const sCtx = specC.getContext('2d');

    const dImg = dCtx.createImageData(w, h);
    const nImg = nCtx.createImageData(w, h);
    const clImg = clCtx.createImageData(w, h);
    const sImg = sCtx.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      const lat = Math.abs((y / h) * 2 - 1);
      for (let x = 0; x < w; x++) {
        const u = (x / w) * Math.PI * 2;
        const v = y / h;
        // 用 sin/cos 采样消除经度 0/360 接缝！
        const sx = Math.cos(u) * 1.85;
        const sz = Math.sin(u) * 1.85;
        const cont = fbm2D(sx + 4.2, v * 4.2 + sz * 0.75, 5, 77);
        const detail = fbm2D(sx * 3.2 - 1.3, v * 11 + sz * 2.1, 4, 193);
        const elev = cont * 0.78 + detail * 0.22;

        const idx = (y * w + x) * 4;
        const isIce = lat > 0.84 - detail * 0.08;
        const isLand = elev > 0.51;

        let r, g, b, oceanSpec = 0, city = 0;
        if (isIce) {
          r = 228; g = 236; b = 242;
          oceanSpec = 60;
        } else if (isLand) {
          const heightT = Math.min(1, (elev - 0.51) / 0.32);
          const arid = fbm2D(sx * 2.1 + 9, v * 5.2, 3, 551);
          if (heightT > 0.68) {
            // 山脉雪峰
            r = 162 + heightT * 52;
            g = 152 + heightT * 50;
            b = 140 + heightT * 46;
          } else if (arid > 0.58 && lat < 0.48) {
            // 沙漠与古铜赭色陆地
            r = 178 + detail * 30;
            g = 142 + detail * 24;
            b = 92 + detail * 18;
          } else {
            // 翠绿森林与平原
            r = 46 + detail * 42;
            g = 94 + detail * 54;
            b = 58 + detail * 28;
          }
          // 沿海温带城市灯火
          const coastal = elev < 0.61 && lat < 0.64 && lat > 0.08;
          if (coastal) {
            const cNoise = valueNoise2D(sx * 18, v * 36 + sz * 12, 888);
            if (cNoise > 0.74) city = (cNoise - 0.74) / 0.26;
          }
        } else {
          // 海洋深浅蓝
          const depthT = Math.min(1, (0.51 - elev) / 0.34);
          r = 16 + (1 - depthT) * 24;
          g = 48 + (1 - depthT) * 58;
          b = 98 + (1 - depthT) * 62;
          oceanSpec = 220;
        }

        dImg.data[idx] = Math.round(r);
        dImg.data[idx + 1] = Math.round(g);
        dImg.data[idx + 2] = Math.round(b);
        dImg.data[idx + 3] = 255;

        // 夜面灯光
        nImg.data[idx] = Math.round(city * 255);
        nImg.data[idx + 1] = Math.round(city * 195);
        nImg.data[idx + 2] = Math.round(city * 105);
        nImg.data[idx + 3] = 255;

        // 海洋反射度
        sImg.data[idx] = oceanSpec;
        sImg.data[idx + 1] = oceanSpec;
        sImg.data[idx + 2] = oceanSpec;
        sImg.data[idx + 3] = 255;

        // 云层
        const cl = fbm2D(sx * 2.4 + 12, v * 6.5 + sz * 1.4, 5, 999);
        const clAlpha = cl > 0.54 ? Math.min(255, Math.round(((cl - 0.54) / 0.32) * 235)) : 0;
        clImg.data[idx] = 248;
        clImg.data[idx + 1] = 248;
        clImg.data[idx + 2] = 252;
        clImg.data[idx + 3] = clAlpha;
      }
    }
    dCtx.putImageData(dImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    clCtx.putImageData(clImg, 0, 0);
    sCtx.putImageData(sImg, 0, 0);

    planets.earth = {
      dayMap: configureTexture(dayC, { srgb: true }),
      nightMap: configureTexture(nightC, { srgb: true }),
      cloudMap: configureTexture(cloudC, { srgb: true }),
      specMap: configureTexture(specC, { srgb: false })
    };
  }

  // --- 月球 ---
  {
    const w = 256, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbm2D((x / w) * 7, (y / h) * 3.5, 4, 301);
        const v = 138 + n * 86;
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.round(v);
        img.data[idx + 1] = Math.round(v * 0.97);
        img.data[idx + 2] = Math.round(v * 0.92);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    planets.moon = { map: configureTexture(c, { srgb: true }) };
  }

  // --- 火星：铁锈红砂岩与峡谷 ---
  {
    const w = 512, h = 256;
    const c = makeCanvas(w, h);
    const b = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const img = ctx.createImageData(w, h);
    const bImg = bCtx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const lat = Math.abs((y / h) * 2 - 1);
      for (let x = 0; x < w; x++) {
        const n = fbm2D((x / w) * 7, (y / h) * 3.8, 5, 444);
        const idx = (y * w + x) * 4;
        if (lat > 0.89 - n * 0.05) {
          img.data[idx] = 228; img.data[idx + 1] = 218; img.data[idx + 2] = 212;
        } else {
          img.data[idx] = Math.round(135 + n * 88);
          img.data[idx + 1] = Math.round(62 + n * 52);
          img.data[idx + 2] = Math.round(38 + n * 34);
        }
        img.data[idx + 3] = 255;
        const bv = Math.round(n * 255);
        bImg.data[idx] = bv; bImg.data[idx + 1] = bv; bImg.data[idx + 2] = bv; bImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    planets.mars = {
      map: configureTexture(c, { srgb: true }),
      bumpMap: configureTexture(b, { srgb: false })
    };
  }

  // --- 木星：湍流条带 + 大红斑 ---
  {
    const w = 1024, h = 512;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const turb = fbm2D(nx * 10, ny * 18, 4, 612) * 0.065;
        const bandVal = Math.sin((ny + turb) * Math.PI * 14) * 0.5 + 0.5;
        const fineBand = Math.cos((ny + turb * 0.7) * Math.PI * 28) * 0.5 + 0.5;
        const bMix = bandVal * 0.7 + fineBand * 0.3;

        // 大红斑 (nx ~ 0.62, ny ~ 0.63)
        const dx = (nx - 0.62) / 0.075;
        const dy = (ny - 0.63) / 0.045;
        const spotDist = Math.sqrt(dx * dx + dy * dy);
        const spot = spotDist < 1 ? Math.pow(1 - spotDist, 1.4) : 0;

        let r = 178 + bMix * 62;
        let g = 136 + bMix * 66;
        let b = 98 + bMix * 58;

        if (spot > 0) {
          r = r * (1 - spot * 0.7) + 206 * spot * 0.7;
          g = g * (1 - spot * 0.7) + 84 * spot * 0.7;
          b = b * (1 - spot * 0.7) + 52 * spot * 0.7;
        }
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.round(r);
        img.data[idx + 1] = Math.round(g);
        img.data[idx + 2] = Math.round(b);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    planets.jupiter = { map: configureTexture(c, { srgb: true }) };
  }

  // --- 土星：香槟金大气 + 真实卡西尼环缝光环 ---
  {
    const w = 512, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const turb = fbm2D(nx * 6, ny * 12, 3, 733) * 0.025;
        const band = Math.sin((ny + turb) * Math.PI * 16) * 0.5 + 0.5;
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.round(196 + band * 44);
        img.data[idx + 1] = Math.round(172 + band * 42);
        img.data[idx + 2] = Math.round(124 + band * 38);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // 环带纹理（1024 x 64，从内环到外环）
    const rw = 1024, rh = 32;
    const rc = makeCanvas(rw, rh);
    const rCtx = rc.getContext('2d');
    for (let x = 0; x < rw; x++) {
      const t = x / rw; // 0 = 内缘, 1 = 外缘
      let alpha = 0;
      let bright = 0.8;
      if (t > 0.08 && t < 0.24) {
        // C 环（淡薄）
        alpha = 0.28 + Math.sin(t * 140) * 0.06;
        bright = 0.65;
      } else if (t >= 0.24 && t < 0.62) {
        // B 环（明亮致密）
        alpha = 0.78 + Math.sin(t * 220) * 0.14;
        bright = 0.94 + Math.cos(t * 95) * 0.06;
      } else if (t >= 0.62 && t < 0.69) {
        // 卡西尼环缝（Cassini Division）
        alpha = 0.04;
        bright = 0.3;
      } else if (t >= 0.69 && t < 0.94) {
        // A 环 + 恩克环缝
        const encke = Math.abs(t - 0.87) < 0.012;
        alpha = encke ? 0.06 : 0.58 + Math.sin(t * 180) * 0.1;
        bright = 0.84;
      }
      const rCol = Math.round(230 * bright);
      const gCol = Math.round(206 * bright);
      const bCol = Math.round(158 * bright);
      rCtx.fillStyle = `rgba(${rCol},${gCol},${bCol},${alpha.toFixed(3)})`;
      rCtx.fillRect(x, 0, 1, rh);
    }

    planets.saturn = {
      map: configureTexture(c, { srgb: true }),
      ringMap: configureTexture(rc, { srgb: true })
    };
  }

  return planets;
}
