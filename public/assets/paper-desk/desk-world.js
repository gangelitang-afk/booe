/* ============================================================================
   数字基地 · 插画级可漫步 3D 立体纸艺书斋庭院 (Illustrated Walkable Pop-Up World)
   遵循 papercraft 十二条纸艺准则：
   - 100% 多层手绘套印纸卡 + 真实纸厚 + 裁切暗边 + 彩色柔和投影（零纯色低模方块）
   - 完整微缩庭院：青溪荷塘、红栏拱桥、青石小径、远景叠山、交插松柏银杏竹林、石灯笼、纸帆船
   - 5 座精绘微缩地标建筑 + 1 只可点地/WASD 漫步的 3D 立体纸人主角「止一」
   - 方向二：点击任意地标电影级特写推近运镜（左 64% 实时 3D 特写 + 右 36% 手账折页抽屉）
   - 晨雾 / 午后 / 落日 / 深夜四时段真实天光 + 萤火虫 / 落叶 / 炊烟 / 纸鹤 / 毛毡钢琴
   ============================================================================ */

import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, boxFold, prismFold, platform, layeredCard } from 'papercraft/lib/paperkit-3d.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { FeltPianoPlayer } from 'papercraft/lib/paper-music.js';
import { createHarness } from './harness.js';

const host = document.getElementById('paper-canvas-host');
if (host) {
  bootCourtyardWorld(host);
}

function bootCourtyardWorld(canvasHost) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  // ---- 1. 专属中国风手账纸艺色盘（青宣底地 + 碧溪 + 朱砂 + 松青 + 银杏金 + 暖玉墙） ----
  const C = {
    ground: '#d6d0b8',
    washA: '#c9c5aa',
    washB: '#dbd6be',
    washC: '#cfcba9',
    path: '#f2e6c9',
    stream: '#4a9890',
    streamDeep: '#2e6e6a',
    foam: '#f7eed8',
    plaster: '#f2e6cf',
    plasterWarm: '#e8d7b8',
    timber: '#8b5734',
    timberDark: '#5b361e',
    roofRed: '#be4633',
    roofPine: '#46614e',
    roofSlate: '#455966',
    cinnabar: '#b83d2e',
    brass: '#d89f3f',
    windowGlow: '#ffc966',
    stone: '#b8a98d',
    pine: '#4c6d45',
    pineDark: '#385437',
    bamboo: '#6c8d55',
    ginkgo: '#dfa03c',
    apricot: '#d6783a',
    bushA: '#4e7c62',
    bushB: '#859855',
    hill: '#849b87',
    ink: '#352215',
    cream: '#faf4e6',
    cloak: '#375873',
    hat: '#d9a441',
  };

  // 四时段真实天光：晨雾 / 午后（day 默认） / 落日金 / 深夜月灯
  const GARDEN_MOODS = {
    dawn: {
      key: '#ffd4be', ki: 2.55, dir: [0.82, 0.55, 0.45],
      fill: '#c6cbe6', fi: 0.92,
      sky: '#f3dce2', skyG: '#8f8b9c', si: 0.55,
      leak: '#807094', wrap: 0.34, glow: 0.65, lamp: 1.6,
      post: {
        exposure: 0.88, tint: [1.02, 0.99, 1.02], saturation: 0.94,
        haze: '#e5d4d6', hazeStart: 32, hazeEnd: 92, hazeAmount: 0.38,
        vignette: 0.06, vignetteColor: '#2a2238', shadowTint: '#2b2c4e', shadowLift: 0.02,
      },
    },
    dusk: {
      key: '#ffab73', ki: 3.2, dir: [-0.88, 0.38, 0.48],
      fill: '#7b6ea8', fi: 1.15,
      sky: '#c298bd', skyG: '#5e4b6e', si: 0.85,
      leak: '#734a78', wrap: 0.35, glow: 1.18, lamp: 4.4,
      post: {
        exposure: 0.95, tint: [1.04, 0.96, 0.98], saturation: 1.04,
        haze: '#d4968e', hazeStart: 30, hazeEnd: 90, hazeAmount: 0.38,
        vignette: 0.11, vignetteColor: '#1f152e', shadowTint: '#251e48', shadowLift: 0.02,
      },
    },
    night: {
      key: '#bdd0ff', ki: 1.55, dir: [-0.65, 0.88, 0.52],
      fill: '#6f87c4', fi: 0.72,
      sky: '#324c98', skyG: '#1c2036', si: 0.82,
      leak: '#203072', wrap: 0.42, glow: 1.55, lamp: 6.2,
      post: {
        exposure: 0.96, tint: [0.98, 0.98, 1.04], saturation: 1.1,
        haze: '#111d42', hazeStart: 28, hazeEnd: 88, hazeAmount: 0.52,
        vignette: 0.15, vignetteColor: '#090c20', shadowTint: '#141c44', shadowLift: 0.04,
      },
    },
  };

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const isPortrait = aspect < 1.0;

  // 引导线曲线：碧溪（从右后流向左前，经东荷塘）与青石小径（蜿蜒串起庭院五处地标）
  const streamX = (z) => 6.2 - z * 0.55 + Math.sin(z * 0.17 + 0.6) * 2.2 + Math.sin(z * 0.29) * 1.1;
  const POND = { x: 11.4, z: -0.6, rx: 5.4, rz: 3.4 };
  const inPond = (x, z, k = 1) => ((x - POND.x) / (POND.rx * k)) ** 2 + ((z - POND.z) / (POND.rz * k)) ** 2 < 1;
  const pondPts = (k) => Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2;
    const w = 1 + 0.06 * Math.sin(a * 3 + 0.8) + 0.04 * Math.sin(a * 5);
    return [POND.x + Math.cos(a) * POND.rx * k * w, POND.z + Math.sin(a) * POND.rz * k * w];
  });
  const streamDist = (x, z) => {
    let d = 1e9;
    for (let s = -4; s <= 4; s += 0.35) d = Math.min(d, Math.hypot(x - streamX(z + s), s));
    return d;
  };
  const onSteppingStones = (x, z) => Math.abs(z - (-5.25)) < 1.35 && x > 4.2 && x < 10.6;
  const inWaterSlow = (x, z) => streamDist(x, z) < 2.25 || inPond(x, z, 0.96);

  // Precomputed O(1) spatial water lookup grid over the courtyard [-26..26] x [-28..22] (0.125 unit cells):
  // eliminates thousands of per-frame trig loops during WalkField 8-foot & obstacle-slide queries!
  const WG_X0 = -26, WG_Z0 = -28, WG_INV = 8, WG_W = 52 * WG_INV + 1, WG_H = 50 * WG_INV + 1;
  const WATER_GRID = new Uint8Array(WG_W * WG_H);
  for (let iz = 0; iz < WG_H; iz++) {
    const wz = WG_Z0 + iz / WG_INV, row = iz * WG_W;
    for (let ix = 0; ix < WG_W; ix++) {
      if (inWaterSlow(WG_X0 + ix / WG_INV, wz)) WATER_GRID[row + ix] = 1;
    }
  }
  const inWater = (x, z) => {
    const ix = Math.round((x - WG_X0) * WG_INV), iz = Math.round((z - WG_Z0) * WG_INV);
    if (ix >= 0 && ix < WG_W && iz >= 0 && iz < WG_H) return WATER_GRID[iz * WG_W + ix] === 1;
    return inWaterSlow(x, z);
  };

  // 拱桥中心坐标（小径在此处跨越碧溪通往东南邮局塔）
  const BRIDGE_Z = 4.6;
  const BRIDGE_X = streamX(BRIDGE_Z);
  const BRIDGE_YAW = Math.atan2(streamX(BRIDGE_Z + 1) - streamX(BRIDGE_Z - 1), 2) + Math.PI / 2;

  const HERO_START = [-1.4, 2.2];

  // 启动 papercraft 引擎（开启 play: true 行走物理 + 柔和微距移轴虚化 maxBlur: 10 + 彩色软影）
  const H = createHarness({
    ground: C.ground,
    stock: '#f7f0e0',
    moods: GARDEN_MOODS,
    autoOpen: false,
    play: true,
    roam: true,
    heroHeight: 3.1,
    light: { key: '#ffdeb4', keyIntensity: 3.15, leak: '#945d31', softness: 0.25, maxPenumbra: 1.35 },
    lens: {
      maxBlur: isPortrait ? 6 : 10.5,
      focusBand: 0.44,
      ramp: 0.34,
      haze: '#ded2b4',
      hazeStart: 42,
      hazeEnd: 118,
      hazeAmount: 0.24,
      exposure: 0.85,
      contrast: 1.15,
      vignette: 0.04,
    },
    view: {
      pitch: isPortrait ? 47 : 44,
      dist: isPortrait ? 58 : 56,
      fov: 25,
      target: [0, 1.4, -3.2],
      closer: 1.0,
    },
    bounds: { x0: -56, x1: 56, z0: -52, z1: 36 },
    walkArea: { x0: -19, x1: 19, z0: -17, z1: 12 },
    subject: HERO_START,
  });

  const T = H.THREE;
  const D = P2.draw2;
  const rnd = P2.rng(2026);
  const between = (a, b) => a + rnd() * (b - a);
  canvasHost.appendChild(H.renderer.domElement);

  let RES = 1;
  const popup = (pts, paint, o = {}) => H.popup(pts, paint, { res: RES, ...o });

  // ---- 2. 手绘套印庭院底纸：青宣水彩晕染 + 碧溪荷塘 + 蜿蜒青石径 + 建筑庭坪 + 草花点缀 ----
  H.printGround(({ g, ppu, X, Z, rnd: gr, washes, torn, band, ribbon, drifts }) => {
    washes([C.washA, C.washB, C.washB, C.washC, '#ddd8c2'], {
      scales: [[40, 180, 420, 0.24], [85, 65, 160, 0.16]],
    });

    // 五处建筑脚下的微暖青石庭坪（让每座建筑稳稳扎根在地面上）
    const plazas = [
      [0, -9.8, 6.2, 4.4],
      [11.4, -4.8, 4.6, 3.6],
      [-11.8, -4.4, 5.2, 3.8],
      [11.0, 6.6, 4.2, 3.4],
      [-9.8, 5.2, 4.4, 3.4],
    ];
    for (const [px, pz, rx, rz] of plazas) {
      const pts = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return [px + Math.cos(a) * rx, pz + Math.sin(a) * rz];
      });
      torn(pts, P2.rgba('#e9dfc3', 0.85), 'rgba(255,250,238,0.45)');
    }

    // 碧溪：浅米撕边岸线 -> 碧青溪水 -> 深水水道 -> 白色手绘水波纹
    torn(band(streamX, (z) => 2.85 + Math.sin(z * 0.35) * 0.18), '#f1e6cb');
    torn(band(streamX, (z) => 2.28 + Math.sin(z * 0.28 + 1) * 0.18), C.stream, 'rgba(250,244,228,0.35)');
    ribbon(streamX, 1.9, P2.rgba(C.streamDeep, 0.52), undefined, undefined, 0.38);

    // 东荷塘：碧绿荷叶与粉白小荷花
    torn(pondPts(1.13), '#f1e6cb');
    torn(pondPts(1.0), C.stream, 'rgba(250,244,228,0.35)');
    torn(pondPts(0.58), P2.rgba(C.streamDeep, 0.5), 'rgba(0,0,0,0)');

    // 溪水与荷塘白色手绘涟漪
    for (let k = 0; k < 120; k++) {
      const z = H.bounds.z0 + gr() * (H.bounds.z1 - H.bounds.z0);
      const x = streamX(z) + (gr() - 0.5) * 3.1;
      const l = (0.55 + gr() * 0.9) * ppu;
      g.strokeStyle = k % 3 !== 0 ? P2.rgba(C.foam, 0.82) : P2.rgba(C.streamDeep, 0.62);
      g.lineWidth = (k % 3 !== 0 ? 0.1 : 0.08) * ppu;
      g.beginPath();
      g.moveTo(X(x) - l / 2, Z(z));
      g.quadraticCurveTo(X(x), Z(z) - 0.1 * ppu, X(x) + l / 2, Z(z));
      g.stroke();
    }
    for (let k = 0; k < 56; k++) {
      const a = gr() * 6.283, r = Math.sqrt(gr()) * 0.82;
      const x = POND.x + Math.cos(a) * POND.rx * r, z = POND.z + Math.sin(a) * POND.rz * r;
      const l = (0.4 + gr() * 0.6) * ppu;
      g.strokeStyle = P2.rgba(C.foam, 0.8);
      g.lineWidth = 0.09 * ppu;
      g.beginPath();
      g.moveTo(X(x) - l / 2, Z(z));
      g.quadraticCurveTo(X(x), Z(z) - 0.09 * ppu, X(x) + l / 2, Z(z));
      g.stroke();
    }
    // 荷叶与荷花
    for (let k = 0; k < 10; k++) {
      const a = gr() * 6.283, r = 0.45 + gr() * 0.4;
      const x = POND.x + Math.cos(a) * POND.rx * r, z = POND.z + Math.sin(a) * POND.rz * r;
      const rr = (0.38 + gr() * 0.22) * ppu;
      g.fillStyle = '#5a8a52';
      g.beginPath();
      g.moveTo(X(x), Z(z));
      g.arc(X(x), Z(z), rr, a, a + 5.55);
      g.closePath();
      g.fill();
      if (k % 3 === 0) {
        g.fillStyle = '#f5d6dc';
        g.beginPath();
        g.arc(X(x) + rr * 0.25, Z(z) - rr * 0.18, rr * 0.3, 0, 7);
        g.fill();
        g.fillStyle = '#e5b858';
        g.beginPath();
        g.arc(X(x) + rr * 0.25, Z(z) - rr * 0.18, rr * 0.11, 0, 7);
        g.fill();
      }
    }

    // 蜿蜒青石庭院主干道 + 通往五大建筑的支路（手绘石板颗粒）
    const drawStoneRoad = (pts, width = 2.0) => {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // 暗苔边
      g.strokeStyle = P2.rgba('#7f8a58', 0.24);
      g.lineWidth = (width + 0.65) * ppu;
      g.beginPath();
      pts.forEach(([px, pz], i) => (i ? g.lineTo(X(px), Z(pz)) : g.moveTo(X(px), Z(pz))));
      g.stroke();
      // 浅暖沙石路面
      g.strokeStyle = C.path;
      g.lineWidth = width * ppu;
      g.stroke();
      // 路面浅高光心线
      g.strokeStyle = P2.rgba('#fff9eb', 0.48);
      g.lineWidth = (width * 0.46) * ppu;
      g.stroke();
      // 沿路铺设一块块青石步石
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
        const seg = Math.hypot(x1 - x0, z1 - z0);
        const steps = Math.max(2, Math.floor(seg / 0.85));
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const sx = x0 + (x1 - x0) * u + (gr() - 0.5) * 0.35;
          const sz = z0 + (z1 - z0) * u + (gr() - 0.5) * 0.35;
          g.fillStyle = s % 2 === 0 ? P2.rgba('#d8ccb0', 0.55) : P2.rgba('#fbf3df', 0.65);
          g.beginPath();
          g.ellipse(X(sx), Z(sz), (0.34 + gr() * 0.18) * ppu, (0.24 + gr() * 0.14) * ppu, gr() * 3, 0, 7);
          g.fill();
        }
      }
      g.restore();
    };

    // 中庭环形交汇小径
    drawStoneRoad([[0, -6.2], [-1.2, -1.6], [-1.4, 2.2], [-4.8, 3.8], [-8.8, 4.8]], 2.15);
    drawStoneRoad([[-1.2, -1.6], [-6.6, -2.5], [-10.2, -3.8]], 1.85);
    drawStoneRoad([[-1.4, 2.2], [BRIDGE_X - 3.6, BRIDGE_Z - 0.6], [BRIDGE_X, BRIDGE_Z], [BRIDGE_X + 3.6, BRIDGE_Z + 0.6], [10.4, 6.4]], 2.0);
    drawStoneRoad([[0, -6.2], [5.2, -5.6]], 1.7);
    drawStoneRoad([[9.4, -4.9], [10.6, -4.4]], 1.7);

    // 北溪青石汀步（跨溪石磴，主角与访客可从容涉溪前往东畔游乐亭！）
    for (const [sx, sz, ang] of [[5.9, -5.45, -0.08], [7.0, -5.32, 0.06], [8.1, -5.18, -0.05], [9.15, -5.02, 0.08]]) {
      g.save();
      g.translate(X(sx), Z(sz));
      g.rotate(ang);
      g.fillStyle = P2.rgba('#244f4b', 0.32);
      g.beginPath(); g.ellipse(2, 3, 0.56 * ppu, 0.42 * ppu, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f3e8ce';
      g.beginPath(); g.ellipse(0, 0, 0.52 * ppu, 0.38 * ppu, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = P2.rgba('#9b8b6d', 0.55);
      g.lineWidth = 1.4;
      g.stroke();
      g.restore();
    }

    // 庭院自然疏朗的小草笔触与点缀野花
    drifts((x, y) => {
      if (gr() < 0.78) {
        g.strokeStyle = P2.rgba(gr() < 0.5 ? '#6e8050' : '#8e9c60', 0.68);
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (gr() - 0.5) * 3, y - 4.5 - gr() * 5);
        g.stroke();
      } else {
        g.fillStyle = gr() < 0.55 ? '#f5ead0' : '#c9533a';
        for (let q = 0; q < 5; q++) {
          const t = (q / 5) * 6.283;
          g.beginPath();
          g.arc(x + Math.cos(t) * 2.1, y + Math.sin(t) * 2.1, 1.5, 0, 7);
          g.fill();
        }
      }
    });
  });

  // 禁止角色踩入碧溪与荷塘（红栏拱桥桥面与北溪青石汀步允许顺利跨溪！）
  H.walk.block((x, z) => inWater(x, z) && !onSteppingStones(x, z));

  // ---- 3. 多层手绘套印纸卡印刷器（严守 papercraft Law 4：每片卡皆有层叠阴影+裁切亮边） ----
  const paintTileRoof = (roofCol, trimCol = C.brass) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(roofCol, 0.14), P2.shade(roofCol, -0.18), 0.5);
    P.marks('scallop', { color: P2.shade(roofCol, -0.36), alpha: 0.62, size: 0.14 });
    P.layer(() => {
      g.fillStyle = P2.shade(roofCol, -0.25);
      g.fillRect(box.x0 - 0.1, box.y0, box.w + 0.2, box.h * 0.12);
      g.fillStyle = trimCol;
      g.fillRect(box.x0 - 0.1, box.y1 - box.h * 0.11, box.w + 0.2, box.h * 0.09);
    }, trimCol, { lip: 0.7 });
    P.innerShade(P2.shade(roofCol, -0.58), { alpha: 0.36, blurPx: 7 });
  };

  const paintTimber = (col, accent = null) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(col, 0.14), P2.shade(col, -0.15), 0.5);
    P.marks('stripe', { color: P2.shade(col, -0.28), alpha: 0.36, size: 0.13 });
    if (accent) {
      P.layer(() => {
        g.fillStyle = accent;
        g.fillRect(box.x0 - 0.1, box.y1 - box.h * 0.16, box.w + 0.2, box.h * 0.12);
      }, accent, { lip: 0.65 });
    }
    P.innerShade(P2.shade(col, -0.55), { alpha: 0.35, blurPx: 6 });
  };

  const paintFacade = ({ wall = C.plaster, trim = C.timber, doorCol = C.roofPine, windows = 2, archDoor = true, plaque = null } = {}) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(wall, 0.06), P2.shade(wall, -0.1), 0.45);
    P.marks('dot', { color: P2.shade(wall, -0.22), alpha: 0.28, size: 0.03, density: 0.35 });

    // 木构梁柱边框
    P.layer(() => {
      g.fillStyle = trim;
      const postW = box.w * 0.075;
      g.fillRect(box.x0, box.y0, postW, box.h);
      g.fillRect(box.x1 - postW, box.y0, postW, box.h);
      g.fillRect(box.x0, box.y1 - box.h * 0.11, box.w, box.h * 0.11);
      g.fillRect(box.x0, box.y0, box.w, box.h * 0.1);
      g.fillRect(box.x0, box.y0 + box.h * 0.52, box.w, box.h * 0.06);
    }, trim, { lip: 0.72 });

    // 暖光木格窗（P.glow 供黄昏与夜晚自发光）
    const drawWin = (cx, cy, ww, wh) => {
      P.layer(() => {
        g.fillStyle = C.timberDark;
        g.fillRect(cx - ww / 2 - 0.08, cy - wh / 2 - 0.08, ww + 0.16, wh + 0.16);
      }, C.timberDark, { lip: 0.6 });
      P.glow((gg) => {
        gg.fillStyle = C.windowGlow;
        gg.fillRect(cx - ww / 2, cy - wh / 2, ww, wh);
      });
      P.draw(() => {
        g.fillStyle = C.windowGlow;
        g.fillRect(cx - ww / 2, cy - wh / 2, ww, wh);
        g.strokeStyle = C.timberDark;
        g.lineWidth = Math.max(0.06, ww * 0.08);
        g.strokeRect(cx - ww / 2, cy - wh / 2, ww, wh);
        g.beginPath();
        g.moveTo(cx, cy - wh / 2); g.lineTo(cx, cy + wh / 2);
        g.moveTo(cx - ww / 2, cy); g.lineTo(cx + ww / 2, cy);
        g.stroke();
      });
    };

    if (windows >= 2) {
      drawWin(box.x0 + box.w * 0.28, box.y0 + box.h * 0.72, box.w * 0.22, box.h * 0.22);
      drawWin(box.x0 + box.w * 0.72, box.y0 + box.h * 0.72, box.w * 0.22, box.h * 0.22);
    } else if (windows === 1) {
      drawWin(0, box.y0 + box.h * 0.62, box.w * 0.34, box.h * 0.28);
    }

    // 拱门或木门
    if (archDoor) {
      const dw = box.w * 0.24, dh = box.h * 0.42;
      P.layer(() => {
        g.fillStyle = C.timberDark;
        g.beginPath();
        g.arc(0, box.y0 + dh * 0.72, dw * 0.56, 0, Math.PI);
        g.lineTo(-dw * 0.56, box.y0);
        g.lineTo(dw * 0.56, box.y0);
        g.closePath();
        g.fill();
        g.fillStyle = doorCol;
        g.beginPath();
        g.arc(0, box.y0 + dh * 0.7, dw * 0.44, 0, Math.PI);
        g.lineTo(-dw * 0.44, box.y0);
        g.lineTo(dw * 0.44, box.y0);
        g.closePath();
        g.fill();
      }, doorCol, { lip: 0.65 });
    }

    // 牌匾（如朱砂「止」匾）
    if (plaque) {
      P.layer(() => {
        g.fillStyle = C.cinnabar;
        g.fillRect(-box.w * 0.14, box.y0 + box.h * 0.49, box.w * 0.28, box.h * 0.14);
        g.strokeStyle = C.brass;
        g.lineWidth = 0.05;
        g.strokeRect(-box.w * 0.14, box.y0 + box.h * 0.49, box.w * 0.28, box.h * 0.14);
      }, C.cinnabar, { lip: 0.6 });
    }
    P.innerShade(P2.shade(wall, -0.5), { alpha: 0.32, blurPx: 8 });
  };

  // 自然景观轮廓与分层套印（树冠、松柏、竹丛、灌木、远山、石灯笼）
  const mound = (w, h, lobes = 7, depth = 0.18, n = 48) => P2.shape.mound(rnd, { w, h, lobes, depth, n });
  const peak = (w, h, lean = 0.15) => {
    const p = [[w / 2, 0]];
    for (let i = 1; i < 26; i++) {
      const t = i / 26, x = w / 2 - t * w, k = Math.min(1, Math.abs(x / (w / 2) - lean));
      p.push([x, h * (1 - Math.pow(k, 1.65)) * (0.95 + 0.05 * Math.sin(t * 11))]);
    }
    p.push([-w / 2, 0]);
    return p;
  };

  const treeOutline = (w, h) => P2.fromDrawing((g) => {
    D.rect(g, -w * 0.1, 0, w * 0.2, h * 0.38, 0.08);
    D.ell(g, 0, h * 0.64, w * 0.45, h * 0.34);
    D.ell(g, -w * 0.25, h * 0.56, w * 0.25, h * 0.24);
    D.ell(g, w * 0.26, h * 0.54, w * 0.25, h * 0.23);
  }, { w: w + 0.2, h: h + 0.1, name: 'garden-tree' });

  const pineOutline = (w, h) => P2.fromDrawing((g) => {
    D.rect(g, -w * 0.09, 0, w * 0.18, h * 0.26, 0.05);
    D.poly(g, [[-w * 0.48, h * 0.22], [0, h * 0.62], [w * 0.48, h * 0.22]]);
    D.poly(g, [[-w * 0.38, h * 0.46], [0, h * 0.84], [w * 0.38, h * 0.46]]);
    D.poly(g, [[-w * 0.26, h * 0.68], [0, h * 0.99], [w * 0.26, h * 0.68]]);
  }, { w: w + 0.15, h: h + 0.1, name: 'garden-pine' });

  const paintLeafTree = (leafCol) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(leafCol, 0.16), P2.shade(leafCol, -0.18), 0.45);
    P.layer(() => {
      g.fillStyle = C.timberDark;
      g.fillRect(-box.w * 0.12, box.y0 - 0.1, box.w * 0.24, box.h * 0.34);
    }, C.timberDark, { lip: 0.6 });
    P.layer(() => {
      g.fillStyle = P2.shade(leafCol, 0.18);
      g.beginPath();
      g.ellipse(-box.w * 0.08, box.y0 + box.h * 0.68, box.w * 0.3, box.h * 0.2, 0, 0, Math.PI * 2);
      g.fill();
    }, P2.shade(leafCol, 0.18), { lip: 0.72 });
    P.marks('leaf', { color: P2.shade(leafCol, -0.35), alpha: 0.55, size: 0.13, region: { ...box, y0: box.y0 + box.h * 0.34 } });
    P.marks('leaf', { color: P2.shade(leafCol, 0.38), alpha: 0.45, size: 0.11, region: { ...box, y0: box.y0 + box.h * 0.44 } });
    P.innerShade(P2.shade(leafCol, -0.58), { alpha: 0.38, blurPx: 7 });
  };

  const paintPine = (pineCol) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(pineCol, 0.14), P2.shade(pineCol, -0.2), 0.5);
    P.layer(() => {
      g.fillStyle = C.timberDark;
      g.fillRect(-box.w * 0.12, box.y0 - 0.1, box.w * 0.24, box.h * 0.25);
    }, C.timberDark, { lip: 0.6 });
    P.marks('scallop', { color: P2.shade(pineCol, -0.34), alpha: 0.5, size: 0.14, region: { ...box, y0: box.y0 + box.h * 0.22 } });
    P.marks('leaf', { color: P2.shade(pineCol, 0.32), alpha: 0.42, size: 0.1, region: { ...box, y0: box.y0 + box.h * 0.3 } });
    P.innerShade(P2.shade(pineCol, -0.6), { alpha: 0.4, blurPx: 7 });
  };

  const paintBush = (col, flowers = false) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(col, 0.16), P2.shade(col, -0.18), 0.45);
    P.marks('leaf', { color: P2.shade(col, -0.34), alpha: 0.5, size: 0.14 });
    if (flowers) {
      P.draw(() => {
        for (let i = 0; i < 9; i++) {
          const fx = box.x0 + box.w * (0.14 + (i * 0.088));
          const fy = box.y0 + box.h * (0.35 + Math.sin(i * 2.1) * 0.25);
          g.fillStyle = i % 2 === 0 ? '#faf1d8' : '#d65b45';
          g.beginPath(); g.arc(fx, fy, box.w * 0.036, 0, Math.PI * 2); g.fill();
        }
      });
    }
    P.innerShade(P2.shade(col, -0.58), { alpha: 0.38, blurPx: 6 });
  };

  const paintHillSail = (col) => (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(col, 0.14), P2.shade(col, -0.14), 0.55);
    P.layer(() => {
      g.fillStyle = P2.rgba('#f4edd8', 0.38);
      g.fillRect(box.x0 - 0.1, box.y1 - box.h * 0.22, box.w + 0.2, box.h * 0.24);
    }, '#f4edd8', { lip: 0.5 });
    P.innerShade(P2.shade(col, -0.46), { alpha: 0.32, blurPx: 8 });
  };

  // 共享高频树种印刷材质与轮廓（合理剪刀步长降低 4 倍冗余三角面，双面共享材质减少 1/3 DrawCall！）
  const PTS_GINKGO = P2.roughen(treeOutline(5.6, 7.2), rnd, { step: 0.22 });
  const PTS_APRICOT = P2.roughen(treeOutline(5.4, 6.8), rnd, { step: 0.22 });
  const PTS_PINE = P2.roughen(pineOutline(4.6, 8.2), rnd, { step: 0.22 });
  const PTS_PINE_DARK = P2.roughen(pineOutline(4.2, 7.4), rnd, { step: 0.22 });
  const MAT_GINKGO = H.printed(PTS_GINKGO, paintLeafTree(C.ginkgo), { cross: true });
  const MAT_APRICOT = H.printed(PTS_APRICOT, paintLeafTree(C.apricot), { cross: true });
  const MAT_PINE = H.printed(PTS_PINE, paintPine(C.pine), { cross: true });
  const MAT_PINE_DARK = H.printed(PTS_PINE_DARK, paintPine(C.pineDark), { cross: true });

  // 竹丛（修长三竿青竹 + 顶部竹叶团）
  const bambooPts = P2.fromDrawing((g) => {
    D.rect(g, -0.9, 0, 0.2, 6.4, 0.05);
    D.rect(g, -0.05, 0, 0.22, 7.6, 0.05);
    D.rect(g, 0.72, 0, 0.19, 5.9, 0.05);
    D.rect(g, -0.95, 0, 1.9, 0.35, 0.06);
    D.ell(g, -0.8, 5.8, 0.95, 0.78);
    D.ell(g, 0.06, 7.0, 1.1, 0.85);
    D.ell(g, 0.85, 5.4, 0.92, 0.72);
  }, { w: 4.4, h: 8.6, name: 'bamboo-clump' });
  const MAT_BAMBOO = H.printed(bambooPts, (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(C.bamboo, 0.15), P2.shade(C.pine, -0.15), 0.5);
    P.draw(() => {
      g.strokeStyle = P2.shade(C.pineDark, -0.2);
      g.lineWidth = 0.07;
      for (let y = 0.9; y < 5.4; y += 0.9) {
        g.beginPath(); g.moveTo(box.x0, y); g.lineTo(box.x1, y); g.stroke();
      }
    });
    P.marks('leaf', { color: P2.shade(C.bamboo, 0.32), alpha: 0.5, size: 0.12, region: { ...box, y0: box.y0 + box.h * 0.55 } });
    P.innerShade(C.pineDark, { alpha: 0.35, blurPx: 5 });
  }, { cross: true });

  // 石灯笼（夜晚暖光发光 + 灯池照明）
  const lanternPts = P2.fromDrawing((g) => {
    D.rect(g, -0.45, 0, 0.9, 0.35, 0.06);
    D.rect(g, -0.16, 0.3, 0.32, 1.25, 0.04);
    D.rect(g, -0.38, 1.48, 0.76, 0.65, 0.06);
    D.poly(g, [[-0.64, 2.08], [0, 2.68], [0.64, 2.08]]);
  }, { w: 1.4, h: 2.75, name: 'stone-lantern' });
  const lanternPaint = (P) => {
    const { box, g } = P;
    P.gradient(P2.shade(C.stone, 0.1), P2.shade(C.stone, -0.16), 0.45);
    P.marks('dot', { color: P2.shade(C.stone, -0.35), alpha: 0.4, size: 0.03 });
    P.glow((gg) => {
      gg.fillStyle = C.windowGlow;
      gg.fillRect(-0.22, box.y0 + box.h * 0.58, 0.44, box.h * 0.16);
    });
    P.draw(() => {
      g.fillStyle = C.windowGlow;
      g.fillRect(-0.22, box.y0 + box.h * 0.58, 0.44, box.h * 0.16);
      g.fillStyle = C.roofSlate;
      g.fillRect(box.x0, box.y0 + box.h * 0.76, box.w, box.h * 0.24);
    });
    P.innerShade('#4a3c2d', { alpha: 0.36, blurPx: 4 });
  };
  const MAT_LANTERN = H.printed(lanternPts, lanternPaint);

  // Warm radial paper-glow pools under each stone lantern (zero shader PointLight loop cost, silky dusk/night ambience!)
  const lanternPoolMat = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgb(255,255,255)');
    gr.addColorStop(0.45, 'rgb(165,165,165)');
    gr.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const alphaTex = new T.CanvasTexture(c);
    return new T.MeshBasicMaterial({
      color: '#ffbe6b', alphaMap: alphaTex, transparent: true, opacity: 0,
      depthWrite: false, blending: T.AdditiveBlending,
    });
  })();
  const lanternPoolGeo = new T.PlaneGeometry(5.6, 5.6);
  const LANTERN_POOLS = [];

  function addStoneLantern(x, z, yaw = 0) {
    const lp = popup(lanternPts, null, { materials: MAT_LANTERN, x, z, yaw, scale: 1.05, solid: 0.55 });
    H.glowing(lp.group);
    const pool = new T.Mesh(lanternPoolGeo, lanternPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.035, z);
    pool.visible = false;
    H.scene.add(pool);
    LANTERN_POOLS.push(pool);
    return lp;
  }

  function bushStack(x, z, { scale = 1, yaw = 0, flowers = false } = {}) {
    const w = between(3.6, 5.2), col = rnd() < 0.55 ? C.bushA : C.bushB;
    const node = layeredCard([
      { pts: P2.roughen(mound(w, w * 0.44, 6, 0.18, 42), rnd, { step: 0.2 }), paint: paintBush(P2.shade(col, -0.08), false), z: 0 },
      { pts: P2.roughen(mound(w * 0.74, w * 0.32, 5, 0.14, 36), rnd, { step: 0.2 }), paint: paintBush(P2.shade(col, 0.16), flowers), z: 0.38 },
    ], H.cardOpts(x, z, scale, null, RES));
    return popup(null, null, { node, height: w * 0.44, x, z, yaw, scale, sway: 0.55 });
  }

  function hillock(x, z, { w = 13, h = 9.5, n = 4, col = C.hill, yaw = 0 } = {}) {
    const layers = Array.from({ length: n }, (_, k) => ({
      pts: P2.roughen(peak(w * (1 - k * 0.08), h * (1 - k * 0.18), 0.15 + (k % 2 ? 0.06 : -0.06)), rnd, { step: 0.38 }),
      paint: paintHillSail(P2.shade(col, -0.18 + k * 0.11)),
      z: k * 0.75,
    }));
    const node = layeredCard(
      layers.map((L, k) => ({ ...L, pts: L.pts.map(([px, py]) => [px + (k - 1.5) * w * 0.1, py]) })),
      H.cardOpts(x, z, 1, null, 0.65)
    );
    node.traverse((o) => { if (o.isMesh) o.castShadow = false; }); // 远山位于画面后缘，无需向画外投射阴影
    return popup(null, null, { node, height: h, x, z, yaw });
  }

  // ---- 4. 可行走的红栏折纸拱桥（跨溪连接主庭院与邮局塔，WalkField 真坡度！） ----
  function buildWalkableBridge(bx, bz, yaw) {
    const span = 7.4, width = 2.6, hs = span / 2, hw = width / 2;
    const A1 = 22 * Math.PI / 180, A2 = 7 * Math.PI / 180;
    const L1 = 0.56 * hs / Math.cos(A1), z1 = hs - L1 * Math.cos(A1), h1 = L1 * Math.sin(A1), L2 = z1 / Math.cos(A2) + 0.08;
    const deckH = (u) => {
      u = Math.abs(u);
      return u >= hs ? 0 : u >= z1 ? (hs - u) * Math.tan(A1) : h1 + (z1 - u) * Math.tan(A2);
    };
    const g = new T.Group();
    const base = { paper: H.paper, thickness: 0.08, edgeWidth: 0.06, pxPerUnit: 56 };
    const plankPaint = paintTimber(C.timber);

    const ramps = [];
    for (const s of [1, -1]) {
      const F = new T.Group(); F.position.set(0, 0.015, s * hs); F.rotation.y = s > 0 ? 0 : Math.PI;
      const rp = new T.Group(); F.add(rp);
      rp.add(makeCard(P2.shape.rect(width, L1), { ...base, seed: 700 + (s > 0 ? 1 : 2), paint: plankPaint, folds: ['bottom', 'top'], back: 'kraft' }));
      const cp = new T.Group(); cp.position.set(0, L1, 0.05); rp.add(cp);
      cp.add(makeCard(P2.shape.rect(width, L2), { ...base, seed: 704 + (s > 0 ? 1 : 2), paint: plankPaint, folds: ['bottom'], back: 'kraft' }));
      g.add(F); ramps.push({ rp, cp });
    }

    const sidePts = (() => {
      const ext = hs * 1.06, aw = hs * 0.58, ah = Math.max(0.15, deckH(0) * 0.68);
      const pts = [[-ext, 0], [-aw, 0]];
      for (let i = 1; i < 14; i++) {
        const a = Math.PI - (Math.PI * i) / 14;
        pts.push([Math.cos(a) * aw, Math.sin(a) * ah]);
      }
      pts.push([aw, 0], [ext, 0]);
      for (let i = 0; i <= 20; i++) {
        const x = ext - (2 * ext * i) / 20;
        pts.push([x, deckH(x) + 1.05]);
      }
      return pts;
    })();

    const railPaint = (P) => {
      const { box, g: gg } = P;
      P.gradient(P2.shade(C.cinnabar, 0.1), P2.shade(C.cinnabar, -0.18), 0.5);
      P.layer(() => {
        gg.fillStyle = C.brass;
        for (let i = -3; i <= 3; i++) {
          gg.fillRect(i * (box.w * 0.13) - 0.06, box.y0, 0.12, box.h);
        }
      }, C.brass, { lip: 0.6 });
      P.innerShade('#4a1912', { alpha: 0.36, blurPx: 5 });
    };

    const sides = [];
    for (const sg of [1, -1]) {
      const F = new T.Group();
      F.position.set(sg * (hw + 0.1), 0, 0);
      F.rotation.y = sg > 0 ? -Math.PI / 2 : Math.PI / 2;
      const pv = new T.Group(); F.add(pv);
      pv.add(makeCard(sidePts, { ...base, seed: 710 + sg, paint: railPaint, back: 'mirror', folds: ['bottom'] }));
      g.add(F); sides.push(pv);
    }

    const follow = (p) => {
      const flat = Math.PI / 2;
      for (const r of ramps) {
        r.rp.rotation.x = -(flat - p * A1);
        r.cp.rotation.x = -p * (A1 - A2);
      }
      for (const pv of sides) pv.rotation.x = -(1 - p) * flat - p * (14 * Math.PI / 180);
    };
    follow(0);
    g.userData.follow = follow;
    const bp = popup(null, null, { node: g, height: deckH(0) + 1.1, x: bx, z: bz, yaw, level: true, order: 1.5 });
    // Pure-math world-space walk surface: zero updateWorldMatrix traversals and zero Vector3 allocations per foot step!
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    H.walk.add({
      heightAt(wx, wz) {
        const dx = wx - bx, dz = wz - bz;
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        if (Math.abs(lx) > hw + 0.25 || Math.abs(lz) > hs + 0.25) return null;
        return deckH(lz);
      },
    });
    return bp;
  }

  buildWalkableBridge(BRIDGE_X, BRIDGE_Z, BRIDGE_YAW);

  // ---- 5. 交互系统：5 大精绘微缩地标 + 直点趣味道具 + 彩蛋动物 + 物理弹簧动画 ----
  const ZONES = [];
  const ZONE_MAP = new Map();
  const PROPS = [];
  const PROP_MAP = new Map();
  const STEP_ANIMATORS = [];
  const STEAM_EMITTERS = [];
  const MUSIC_SWAY_TARGETS = []; // 开启琴声后跟随节拍轻轻摇晃的建筑节点
  let musicGroove = 0;           // 0 = 琴声关闭（完全保持原样），1 = 琴声开启（全场随琴声轻摇）
  let musicBeatClock = 0;
  let heroRainTimer = 0;         // 下下签触发：专属小乌云跟在主角头顶下雨的剩余秒数
  let heroRainDropAccum = 0;
  let startHeroRainFn = null;
  let clearHeroRainFn = null;
  let launchConfettiCannonsFn = null;
  const makeSpring = (k = 180, d = 14, val = 0) => ({
    x: val, v: 0, target: val, k, d,
    step(dt) {
      const n = Math.max(1, Math.ceil(dt * 180)), h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += (this.k * (this.target - this.x) - this.d * this.v) * h;
        this.x += this.v * h;
      }
      return this.x;
    },
    impulse(dv) { this.v += dv; },
  });

  function registerZone(cfg) {
    const meshes = [];
    cfg.groups.forEach((grp) => {
      grp.traverse((o) => {
        if (o.isMesh) {
          o.userData.zoneId = cfg.id;
          meshes.push(o);
        }
      });
    });
    const z = { ...cfg, anchor: new T.Vector3(...cfg.anchor), meshes };
    ZONES.push(z);
    ZONE_MAP.set(cfg.id, z);
    return z;
  }

  function registerProp(cfg) {
    const meshes = [];
    cfg.groups.forEach((grp) => {
      grp.traverse((o) => {
        if (o.isMesh) {
          o.userData.propId = cfg.id;
          meshes.push(o);
        }
      });
    });
    const p = { ...cfg, meshes };
    PROPS.push(p);
    PROP_MAP.set(cfg.id, p);
    return p;
  }

  // Zero-allocation GPU InstancedMesh particle pools (confetti, ribbons/feathers, hearts, raindrops):
  // eliminates all runtime Mesh/Material allocations, scene.add/remove churn and WebGL material.dispose() stalls!
  const burstGeo = new T.PlaneGeometry(0.28, 0.28);
  const ribbonGeo = new T.PlaneGeometry(0.18, 0.56);
  const rainDropGeo = new T.PlaneGeometry(0.06, 0.44);
  const heartGeo = (() => {
    const s = new T.Shape();
    s.moveTo(0, -0.14);
    s.bezierCurveTo(0.18, 0.02, 0.2, 0.22, 0.08, 0.22);
    s.bezierCurveTo(0.02, 0.22, 0, 0.14, 0, 0.1);
    s.bezierCurveTo(0, 0.14, -0.02, 0.22, -0.08, 0.22);
    s.bezierCurveTo(-0.2, 0.22, -0.18, 0.02, 0, -0.14);
    return new T.ShapeGeometry(s);
  })();

  const _pm = new T.Matrix4(), _pp = new T.Vector3(), _pq = new T.Quaternion(), _ps = new T.Vector3(), _pe = new T.Euler(), _pc = new T.Color();
  function createParticlePool(geo, capacity, unlit = false, opacity = 1) {
    const mat = unlit
      ? new T.MeshBasicMaterial({ color: 0xffffff, transparent: opacity < 1, opacity, side: T.DoubleSide })
      : new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide });
    const mesh = new T.InstancedMesh(geo, mat, capacity);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) mesh.setColorAt(i, _pc.set(0xffffff));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = 0;
    mesh.visible = false;
    H.scene.add(mesh);
    const slots = Array.from({ length: capacity }, () => ({
      on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      ax: 0, ay: 0, az: 0, rx: 0, ry: 0, rz: 0,
      s0: 1, grav: 8.5, sway: 0, t: 0, life: 1, col: new T.Color(),
    }));
    let cursor = 0;
    return {
      emit(cfg) {
        const p = slots[cursor];
        cursor = (cursor + 1) % capacity;
        p.on = true;
        p.x = cfg.x; p.y = cfg.y; p.z = cfg.z;
        p.vx = cfg.vx; p.vy = cfg.vy; p.vz = cfg.vz;
        p.ax = Math.random() * 3.14; p.ay = Math.random() * 3.14; p.az = cfg.az ?? 0;
        p.rx = cfg.rx ?? 0; p.ry = cfg.ry ?? 0; p.rz = cfg.rz ?? 0;
        p.s0 = cfg.s0 ?? 1;
        p.grav = cfg.grav ?? 8.5;
        p.sway = cfg.sway ?? 0;
        p.t = 0;
        p.life = cfg.life ?? 1;
        p.col.set(cfg.color);
      },
      update(dt) {
        let shown = 0;
        for (let i = 0; i < capacity; i++) {
          const p = slots[i];
          if (!p.on) continue;
          p.t += dt;
          if (p.t >= p.life) { p.on = false; continue; }
          p.vy -= p.grav * dt;
          const swayX = p.sway ? Math.sin(p.t * 4.5 + i) * p.sway * dt : 0;
          p.x += p.vx * dt + swayX;
          p.y = Math.max(0.1, p.y + p.vy * dt);
          p.z += p.vz * dt;
          p.ax += p.rx * dt; p.ay += p.ry * dt; p.az += p.rz * dt;
          const sc = p.s0 * Math.max(0.01, 1 - Math.pow(p.t / p.life, 2.2));
          _pp.set(p.x, p.y, p.z);
          _pe.set(p.ax, p.ay, p.az);
          _pq.setFromEuler(_pe);
          _ps.setScalar(sc);
          mesh.setMatrixAt(shown, _pm.compose(_pp, _pq, _ps));
          mesh.setColorAt(shown, p.col);
          shown++;
        }
        mesh.count = shown;
        mesh.visible = shown > 0;
        if (shown > 0) {
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      },
    };
  }

  const confettiPool = createParticlePool(burstGeo, 96, false);
  const ribbonPool = createParticlePool(ribbonGeo, 96, false);
  const heartPool = createParticlePool(heartGeo, 28, false);
  const rainPool = createParticlePool(rainDropGeo, 56, true, 0.86);
  const ALL_PARTICLE_POOLS = [confettiPool, ribbonPool, heartPool, rainPool];

  function spawnPaperBurst(origin, { count = 9, colors = [C.cinnabar, C.brass, C.cream, C.pine], speed = 3.0, lift = 4.2, life = 0.95 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const spd = speed * (0.65 + Math.random() * 0.6);
      confettiPool.emit({
        x: origin[0], y: origin[1], z: origin[2],
        vx: Math.cos(a) * spd, vy: lift * (0.75 + Math.random() * 0.45), vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 9, ry: (Math.random() - 0.5) * 9, rz: (Math.random() - 0.5) * 7,
        grav: 8.5, sway: 0, s0: 1, life: life * (0.85 + Math.random() * 0.35),
        color: colors[i % colors.length],
      });
    }
  }

  // 上上签专属：三连发高空剪纸礼炮齐鸣（绚丽彩带 + 金星纸花漫天飘落！）
  launchConfettiCannonsFn = (origin) => {
    clearHeroRainFn?.();
    const palette = ['#e04332', '#f2b830', '#faf4e6', '#4ba394', '#e86f8c', '#ffcf5c'];
    const fireVolley = (ox, oy, oz, count) => {
      for (let i = 0; i < count; i++) {
        const useRibbon = i % 2 === 0;
        const pool = useRibbon ? ribbonPool : confettiPool;
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const spd = 2.6 + Math.random() * 5.2;
        pool.emit({
          x: ox + (Math.random() - 0.5) * 0.5, y: oy, z: oz + (Math.random() - 0.5) * 0.5,
          vx: Math.cos(a) * spd, vy: 8.2 + Math.random() * 5.4, vz: Math.sin(a) * spd,
          rx: (Math.random() - 0.5) * 12, ry: (Math.random() - 0.5) * 12, rz: (Math.random() - 0.5) * 10,
          grav: 6.4, sway: useRibbon ? 1.8 : 0.6, s0: 0.95 + Math.random() * 0.55,
          life: 1.75 + Math.random() * 0.65, color: palette[i % palette.length],
        });
      }
    };
    fireVolley(origin[0], origin[1], origin[2], 24);
    setTimeout(() => fireVolley(origin[0] - 2.6, origin[1] + 0.6, origin[2] - 1.2, 20), 210);
    setTimeout(() => fireVolley(origin[0] + 2.8, origin[1] + 0.8, origin[2] - 0.8, 22), 420);
  };

  function spawnRainDrop(x, y, z) {
    rainPool.emit({
      x: x + (Math.random() - 0.5) * 1.9, y, z: z + (Math.random() - 0.5) * 1.4,
      vx: -0.35, vy: -8.6 - Math.random() * 2.5, vz: 0.15,
      rx: 0, ry: 0, rz: 0.08, az: 0.06, grav: 4.5, sway: 0, s0: 1,
      life: 0.44 + Math.random() * 0.1, color: Math.random() < 0.5 ? '#8fc3dc' : '#c6e2f0',
    });
  }

  function spawnFeathers(origin, count = 3) {
    for (let i = 0; i < count; i++) {
      ribbonPool.emit({
        x: origin[0] + (Math.random() - 0.5) * 0.8,
        y: origin[1] + (Math.random() - 0.5) * 0.4,
        z: origin[2] + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * 1.4, vy: 0.4 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 1.4,
        rx: (Math.random() - 0.5) * 3.2, ry: (Math.random() - 0.5) * 4.0, rz: (Math.random() - 0.5) * 3.0,
        grav: 1.15, sway: 2.2 + Math.random() * 1.4, s0: 0.85,
        life: 2.2 + Math.random() * 0.7, color: i === 0 ? '#fffaf0' : C.cream,
      });
    }
  }

  function spawnHearts(origin, count = 4) {
    for (let i = 0; i < count; i++) {
      heartPool.emit({
        x: origin[0] + (Math.random() - 0.5) * 0.6,
        y: origin[1] + 0.3,
        z: origin[2] + (Math.random() - 0.5) * 0.6,
        vx: (Math.random() - 0.5) * 0.85, vy: 1.6 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.85,
        rx: 0, ry: (Math.random() - 0.5) * 3.0, rz: (Math.random() - 0.5) * 1.2,
        grav: -0.25, sway: 1.4, s0: 1,
        life: 1.15 + Math.random() * 0.35, color: i % 2 === 0 ? '#d84a3c' : '#f07b6b',
      });
    }
  }

  function spawnDashPuff(origin) {
    const useRibbon = Math.random() < 0.45;
    const cols = [C.brass, '#fff3cf', C.cinnabar, C.cream];
    (useRibbon ? ribbonPool : confettiPool).emit({
      x: origin[0] + (Math.random() - 0.5) * 0.65,
      y: origin[1] + 0.25 + Math.random() * 0.9,
      z: origin[2] + (Math.random() - 0.5) * 0.65,
      vx: (Math.random() - 0.5) * 2.2, vy: 1.5 + Math.random() * 1.3, vz: (Math.random() - 0.5) * 2.2,
      rx: (Math.random() - 0.5) * 10, ry: (Math.random() - 0.5) * 10, rz: (Math.random() - 0.5) * 9,
      grav: 2.2, sway: 0, s0: useRibbon ? 1.15 : 1.1,
      life: 0.48 + Math.random() * 0.22, color: cols[Math.floor(Math.random() * cols.length)],
    });
  }

  // =========================================================================
  // 地标 01（北中 C 位）：实验室工坊 · 双层木构工坊楼 + 旋转黄铜浑天风车 + 炊烟
  // =========================================================================
  {
    const lx = 0, lz = -10.2;
    const deck = platform({
      w: 7.4, d: 4.8, h: 0.72, paper: H.paper, seed: 101,
      paints: { face: paintTimber(C.timberDark, C.cinnabar), deck: paintTimber(C.timber), support: paintTimber(C.timberDark) },
      print: H.cardOpts(lx, lz),
    });
    const dPop = popup(null, null, { node: deck, height: 0.72, x: lx, z: lz, level: true, solid: 3.4, order: 2.0 });
    const dTop = deck.userData.deck;

    const studio = boxFold({
      w: 5.4, d: 3.8, wallH: 3.6, roofH: 2.35, overhang: 0.34, paper: H.paper, seed: 108,
      paints: {
        front: paintFacade({ wall: C.plaster, trim: C.timber, doorCol: C.roofSlate, windows: 2, archDoor: true, plaque: 'lab' }),
        gable: paintFacade({ wall: C.plasterWarm, trim: C.timber, windows: 1, archDoor: false }),
        roof: paintTileRoof(C.roofSlate, C.brass),
      },
      print: H.cardOpts(lx, lz - 1.5),
    });
    // 屋顶冒烟小砖囱
    const chCard = makeCard(P2.shape.rect(0.68, 1.45), {
      paper: H.paper, thickness: 0.08, edgeWidth: 0.05, back: 'kraft', seed: 112, folds: ['bottom'],
      paint: (P) => { P.gradient('#b85c3c', '#8c3f26', 0.5); P.marks('brick', { color: '#4d2012', alpha: 0.55, size: 0.14 }); },
    });
    chCard.position.set(-1.55, -0.3, 0);
    studio.userData.ridge.add(chCard);
    STEAM_EMITTERS.push({ object: chCard, offset: [0, 1.5, 0] });

    // 屋顶旋转黄铜浑天风车轮（8 辐条镂空纸轮，悬停/聚焦时加速旋转！）
    const vanePts = P2.fromDrawing((g) => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        D.poly(g, [
          [-s * 0.12, 1.2 + c * 0.12],
          [c * 1.18 - s * 0.2, 1.2 + s * 1.18 + c * 0.2],
          [c * 1.18 + s * 0.2, 1.2 + s * 1.18 - c * 0.2],
          [s * 0.12, 1.2 - c * 0.12],
        ]);
      }
      D.ell(g, 0, 1.2, 0.34, 0.34);
    }, { w: 2.55, h: 2.55, name: 'lab-windmill' });
    const vaneCard = makeCard(vanePts, {
      paper: H.paper, thickness: 0.07, edgeWidth: 0.05, back: 'mirror', seed: 118, folds: [],
      paint: (P) => {
        const { g } = P;
        P.gradient(P2.shade(C.brass, 0.16), P2.shade(C.brass, -0.18), 0.45);
        P.layer(() => { g.fillStyle = C.cinnabar; g.beginPath(); g.arc(0, 1.2, 0.24, 0, Math.PI * 2); g.fill(); }, C.cinnabar, { lip: 0.5 });
      },
    });
    const vaneHub = new T.Group();
    vaneHub.position.set(1.35, 0.65, 1.2);
    vaneCard.position.set(0, -1.2, 0);
    vaneHub.add(vaneCard);
    studio.userData.ridge.add(vaneHub);

    const sPop = popup(null, null, { node: studio, height: 6.0, parent: dTop, x: 0, z: -2.2, order: dPop.order + 0.35 });
    MUSIC_SWAY_TARGETS.push({ obj: sPop.group, phase: 0.0, amp: 0.042, squash: 0.032 });
    H.glowing(sPop.group);
    H.lamp(lx, 3.8, lz + 1.5, 1.15, 22);

    const labHover = makeSpring(170, 13, 0);
    let labBoost = 0;
    STEP_ANIMATORS.push((t, dt) => {
      const hv = labHover.step(dt);
      labBoost = Math.max(0, labBoost - dt * 1.1);
      vaneHub.rotation.z -= dt * (0.95 + hv * 2.2 + labBoost * 5.0);
      sPop.group.position.y = Math.max(0, hv * 0.16);
    });

    H.spots.lab = [lx, lz];
    registerZone({
      id: 'lab', label: '01 · 实验室工坊', short: '实验室', sub: '12 项研究与工具', tone: 'red',
      pos: [lx, lz],
      entryPos: [lx, -6.2],
      anchor: [lx, 8.25, lz - 0.5],
      cam: { target: [lx, 3.2, lz], dist: 29, pitch: 34, yaw: -12 },
      groups: [dPop.group, sPop.group],
      onHover: (on) => { labHover.target = on ? 1 : 0; },
      onActivate: () => {
        labBoost = 1.6;
        spawnPaperBurst([lx, 5.8, lz], { count: 10, colors: [C.brass, C.cinnabar, C.cream, C.roofSlate] });
      },
    });
    registerProp({
      id: 'windmill',
      groups: [vaneHub],
      onTrigger: () => {
        labBoost = 2.4;
        spawnPaperBurst([lx + 1.35, 6.2, lz - 1.0], { count: 9, colors: [C.brass, C.cinnabar, C.cream] });
        if (piano.running) piano.chime([76, 81, 88]);
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: '⚙️ 浑天黄铜风车加速运转！' } }));
      },
    });
  }

  // =========================================================================
  // 地标 02（东畔临水）：一起玩游乐亭 · 八角朱柱纸亭 + 临水栈台 + 真六面翻滚红骰
  // =========================================================================
  let rollRedDieFn = null;
  {
    const px = 11.4, pz = -5.2;
    const pavFoot = P2.shape.ngon(6, 2.35);
    const pavNode = prismFold(pavFoot, {
      h: 2.9, roof: 'pyramid', roofH: 2.1, center: true, paper: H.paper, seed: 204,
      paints: {
        wall: paintFacade({ wall: C.plaster, trim: C.cinnabar, doorCol: C.roofRed, windows: 1, archDoor: false }),
        roof: paintTileRoof(C.roofRed, C.brass),
      },
      print: H.cardOpts(px, pz),
    });
    const pavPop = popup(null, null, { node: pavNode, height: 5.1, x: px, z: pz, yaw: -0.22, solid: 2.4, order: 2.3 });
    MUSIC_SWAY_TARGETS.push({ obj: pavPop.group, phase: 0.7, amp: 0.046, squash: 0.035 });
    H.glowing(pavPop.group);
    H.lamp(px - 0.6, 3.4, 0.4, 1.1, 24);

    // 临水木栈台（伸向东荷塘边，托起真六面套印红骰与扇形双扑克）
    const jx = px - 2.6, jz = pz + 3.4;
    const jetty = platform({
      w: 4.5, d: 2.8, h: 0.65, paper: H.paper, seed: 210,
      paints: { face: paintTimber(C.timberDark, C.cinnabar), deck: paintTimber(C.timber), support: paintTimber(C.timberDark) },
      print: H.cardOpts(jx, jz),
    });
    const jPop = popup(null, null, { node: jetty, height: 0.65, x: jx, z: jz, yaw: -0.18, level: true, solid: 1.9, order: 2.5 });
    const jTop = jetty.userData.deck;

    // 真六面立体朱砂红骰（1~6 点全套印！直接点击就会腾空翻滚，并精准把掷出的点数朝上落地！）
    const PIP_COORDS = {
      1: [[0, 0.5]],
      2: [[-0.26, 0.28], [0.26, 0.72]],
      3: [[-0.27, 0.26], [0, 0.5], [0.27, 0.74]],
      4: [[-0.26, 0.28], [0.26, 0.28], [-0.26, 0.72], [0.26, 0.72]],
      5: [[-0.26, 0.28], [0.26, 0.28], [0, 0.5], [-0.26, 0.72], [0.26, 0.72]],
      6: [[-0.26, 0.25], [0.26, 0.25], [-0.26, 0.5], [0.26, 0.5], [-0.26, 0.75], [0.26, 0.75]],
    };
    const makeDieFacePaint = (num) => (P) => {
      const { box, g } = P;
      P.gradient(P2.shade(C.cinnabar, 0.14), P2.shade(C.cinnabar, -0.16), 0.45);
      P.layer(() => {
        g.fillStyle = num === 1 || num === 4 ? '#fff4d4' : C.cream;
        const rad = num === 1 ? 0.2 : 0.125;
        for (const [dx, dy] of PIP_COORDS[num]) {
          g.beginPath(); g.arc(dx, box.y0 + box.h * dy, rad, 0, Math.PI * 2); g.fill();
        }
      }, C.cream, { lip: 0.55 });
      P.innerShade('#54140c', { alpha: 0.36, blurPx: 4 });
    };
    const dieS = 1.26, dieH = dieS * 0.5;
    const dieRoot = new T.Group();
    const dieSpin = new T.Group();
    dieSpin.position.y = dieH;
    dieRoot.add(dieSpin);
    const dieFaceRect = P2.shape.rect(dieS, dieS);
    const faceSpecs = [
      { n: 1, pos: [0, dieH, 0], rot: [-Math.PI / 2, 0, 0] },     // +Y 顶面 1 点
      { n: 6, pos: [0, -dieH, 0], rot: [Math.PI / 2, 0, 0] },     // -Y 底面 6 点
      { n: 2, pos: [0, 0, dieH], rot: [0, 0, 0] },                // +Z 前面 2 点
      { n: 5, pos: [0, 0, -dieH], rot: [0, Math.PI, 0] },         // -Z 背面 5 点
      { n: 3, pos: [-dieH, 0, 0], rot: [0, -Math.PI / 2, 0] },    // -X 左面 3 点
      { n: 4, pos: [dieH, 0, 0], rot: [0, Math.PI / 2, 0] },      // +X 右面 4 点
    ];
    for (const fs of faceSpecs) {
      const fHolder = new T.Group();
      fHolder.position.set(...fs.pos);
      fHolder.rotation.set(...fs.rot);
      const fc = makeCard(dieFaceRect, {
        paper: H.paper, thickness: 0.05, edgeWidth: 0.04, back: 'kraft', seed: 220 + fs.n, folds: [],
        paint: makeDieFacePaint(fs.n), pxPerUnit: 64,
      });
      fc.position.y = -dieH;
      fHolder.add(fc);
      dieSpin.add(fHolder);
    }
    const diePop = popup(null, null, { node: dieRoot, height: dieS, parent: jTop, x: -0.9, z: -1.3, yaw: 0.3, order: jPop.order + 0.35 });

    // 扇形双牌立卡
    const makePlayCard = (suitCol, isDia) => [
      P2.shape.roundedRect(1.12, 1.56, 0.12),
      (P) => {
        const { box, g } = P;
        P.gradient(C.cream, '#e8d9bc', 0.4);
        P.layer(() => {
          g.fillStyle = suitCol;
          if (isDia) {
            g.beginPath(); g.moveTo(0, box.y0 + box.h * 0.24); g.lineTo(0.32, box.y0 + box.h * 0.5);
            g.lineTo(0, box.y0 + box.h * 0.76); g.lineTo(-0.32, box.y0 + box.h * 0.5); g.closePath(); g.fill();
          } else {
            g.beginPath(); g.arc(0, box.y0 + box.h * 0.5, 0.28, 0, Math.PI * 2); g.fill();
          }
        }, suitCol, { lip: 0.55 });
        P.innerShade(C.timberDark, { alpha: 0.32, blurPx: 4 });
      },
    ];
    const c1Pop = popup(...makePlayCard(C.cinnabar, true), { parent: jTop, x: 0.58, z: -1.25, yaw: -0.06, order: jPop.order + 0.4 });
    const c2Pop = popup(...makePlayCard(C.roofPine, false), { parent: jTop, x: 1.22, z: -1.08, yaw: -0.28, order: jPop.order + 0.45 });

    const playHover = makeSpring(180, 14, 0);
    const cardFan = makeSpring(170, 11, 0);
    const DIE_TARGET_ROT = {
      1: [0, 0],
      2: [-Math.PI / 2, 0],
      3: [0, -Math.PI / 2],
      4: [0, Math.PI / 2],
      5: [Math.PI / 2, 0],
      6: [Math.PI, 0],
    };
    let dieT = 0, dieYaw = 0.3, dieStartYaw = 0.3, dieEndYaw = 0.3;
    let dieStartX = 0, dieStartZ = 0, dieEndX = 0, dieEndZ = 0, lastDieVal = 1;

    rollRedDieFn = () => {
      let val = 1 + Math.floor(Math.random() * 6);
      if (val === lastDieVal) val = (val % 6) + 1;
      lastDieVal = val;
      const [txRot, tzRot] = DIE_TARGET_ROT[val];
      dieStartX = dieSpin.rotation.x;
      dieStartZ = dieSpin.rotation.z;
      dieEndX = txRot + Math.PI * 2 * (1 + Math.floor(Math.random() * 2));
      dieEndZ = tzRot + Math.PI * 2 * (1 + Math.floor(Math.random() * 2));
      dieStartYaw = diePop.group.rotation.y;
      dieEndYaw = dieYaw + Math.PI * 0.75 + Math.random() * 0.8;
      dieYaw = dieEndYaw;
      dieT = 1.0;
      cardFan.impulse(8.5);
      spawnPaperBurst([jx - 0.8, 2.3, jz - 1.2], { count: 10, colors: [C.cinnabar, C.roofPine, C.brass, C.cream] });
      if (piano.running) piano.chime([69, 74, 81]);
      return val;
    };

    STEP_ANIMATORS.push((t, dt) => {
      const hv = playHover.step(dt);
      const cf = cardFan.step(dt);
      if (dieT > 0) {
        dieT = Math.max(0, dieT - dt * 1.25);
        const u = 1 - dieT;
        const ease = 1 - Math.pow(1 - u, 3);
        const arc = Math.sin(u * Math.PI);
        const bounce = u > 0.78 ? Math.abs(Math.sin(((u - 0.78) / 0.22) * Math.PI)) * 0.35 : 0;
        diePop.group.position.y = arc * 2.75 + bounce;
        diePop.group.rotation.y = dieStartYaw + (dieEndYaw - dieStartYaw) * ease;
        dieSpin.rotation.x = dieStartX + (dieEndX - dieStartX) * ease;
        dieSpin.rotation.z = dieStartZ + (dieEndZ - dieStartZ) * ease;
        if (dieT === 0) {
          dieSpin.rotation.x = DIE_TARGET_ROT[lastDieVal][0];
          dieSpin.rotation.z = DIE_TARGET_ROT[lastDieVal][1];
        }
      } else {
        diePop.group.position.y = Math.max(0, hv * 0.22);
      }
      c1Pop.group.position.x = 0.58 - hv * 0.14 - cf * 0.28;
      c1Pop.group.position.y = Math.max(0, hv * 0.16 + cf * 0.36);
      c2Pop.group.position.x = 1.22 + hv * 0.18 + cf * 0.34;
      c2Pop.group.position.y = Math.max(0, hv * 0.2 + cf * 0.44);
    });

    H.spots.play = [px, pz];
    registerZone({
      id: 'play', label: '02 · 临水游乐亭', short: '一起玩', sub: '5 款桌游与肉鸽', tone: 'green',
      pos: [jx, jz],
      entryPos: [10.0, -3.5],
      anchor: [px - 0.8, 5.9, pz + 0.6],
      cam: { target: [px - 1.0, 2.5, pz + 1.4], dist: 27, pitch: 34, yaw: 14 },
      groups: [pavPop.group, jPop.group],
      onHover: (on) => { playHover.target = on ? 1 : 0; },
      onActivate: () => { rollRedDieFn(); },
    });
    registerProp({
      id: 'die',
      groups: [diePop.group],
      onTrigger: () => {
        const val = rollRedDieFn();
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: `🎲 红骰翻滚落地 · 掷出 ${val} 点！`, die: val } }));
      },
    });
    registerProp({
      id: 'cards',
      groups: [c1Pop.group, c2Pop.group],
      onTrigger: () => {
        cardFan.impulse(12.5);
        spawnPaperBurst([jx + 0.9, 2.0, jz - 1.1], { count: 7, colors: [C.cinnabar, C.roofPine, C.cream] });
        if (piano.running) piano.chime([74, 78, 83]);
      },
    });
  }

  // =========================================================================
  // 地标 03（西侧松林）：认识我档案阁 · 松瓦书阁 + 门前可展开画卷屏风
  // =========================================================================
  {
    const ax = -11.8, az = -4.6;
    const archHouse = boxFold({
      w: 5.0, d: 3.6, wallH: 3.4, roofH: 2.2, overhang: 0.32, paper: H.paper, seed: 305,
      paints: {
        front: paintFacade({ wall: C.plaster, trim: C.timberDark, doorCol: C.cinnabar, windows: 2, archDoor: true, plaque: '止' }),
        gable: paintFacade({ wall: C.plasterWarm, trim: C.timberDark, windows: 1, archDoor: false }),
        roof: paintTileRoof(C.roofPine, C.brass),
      },
      print: H.cardOpts(ax, az),
    });
    const aPop = popup(null, null, { node: archHouse, height: 5.6, x: ax, z: az, yaw: 0.28, solid: 2.9, order: 2.2 });
    MUSIC_SWAY_TARGETS.push({ obj: aPop.group, phase: 1.4, amp: 0.044, squash: 0.032 });
    H.glowing(aPop.group);
    H.lamp(ax + 1.6, 3.2, 0.2, 1.05, 23);

    // 门前立体档案画卷立屏（火漆朱砂方印 + 露出北美衬线简历白卡，靠近/聚焦时轻盈弹起！）
    const scrollLayers = [
      {
        pts: P2.shape.roundedRect(2.6, 2.2, 0.14),
        paint: (P) => {
          const { box, g } = P;
          P.gradient('#e6d7ba', '#cebc9d', 0.45);
          P.layer(() => { g.fillStyle = C.cinnabar; g.fillRect(-0.34, box.y0 + box.h * 0.34, 0.68, 0.68); }, C.cinnabar, { lip: 0.65 });
          P.innerShade('#6b553b', { alpha: 0.35, blurPx: 5 });
        },
        z: 0,
      },
      {
        pts: P2.shape.roundedRect(2.15, 1.85, 0.1),
        paint: (P) => {
          const { box, g } = P;
          P.fill(C.cream);
          P.draw(() => {
            g.fillStyle = C.ink;
            g.fillRect(-0.7, box.y0 + box.h * 0.72, 0.9, 0.12);
            g.fillStyle = '#7e6c57';
            for (let i = 0; i < 4; i++) g.fillRect(-0.7, box.y0 + box.h * (0.54 - i * 0.11), 1.4 - (i % 2) * 0.3, 0.05);
          });
          P.innerShade('#756046', { alpha: 0.25, blurPx: 4 });
        },
        z: 0.28,
      },
    ];
    const scrollPop = popup(null, null, {
      node: layeredCard(scrollLayers, H.cardOpts(ax + 2.7, az + 2.3)),
      height: 2.2, x: ax + 2.7, z: az + 2.3, yaw: 0.32, order: aPop.order + 0.4,
    });

    const aboutHover = makeSpring(170, 14, 0);
    const aboutOpen = makeSpring(150, 12, 0);
    STEP_ANIMATORS.push((t, dt) => {
      const hv = aboutHover.step(dt);
      const op = aboutOpen.step(dt);
      scrollPop.group.position.y = Math.max(0, hv * 0.32 + op * 0.55);
      scrollPop.group.rotation.y = 0.32 + hv * 0.18 + op * 0.32;
    });

    H.spots.about = [ax, az];
    registerZone({
      id: 'about', label: '03 · 止一档案阁', short: '认识我', sub: '自白与北美履历', tone: 'red',
      pos: [ax + 1.2, az + 1.5],
      entryPos: [-9.0, -2.8],
      anchor: [ax, 6.4, az],
      cam: { target: [ax + 0.6, 2.7, az + 0.5], dist: 27, pitch: 34, yaw: -16 },
      groups: [aPop.group],
      onHover: (on) => { aboutHover.target = on ? 1 : 0; },
      onActivate: () => {
        aboutOpen.target = 1;
        setTimeout(() => { aboutOpen.target = 0; }, 1600);
        spawnPaperBurst([ax + 2.4, 2.5, az + 2.0], { count: 8, colors: [C.cinnabar, C.cream, C.brass] });
      },
    });
    registerProp({
      id: 'scroll',
      groups: [scrollPop.group],
      onTrigger: () => {
        aboutOpen.target = 1;
        aboutOpen.impulse(6.5);
        setTimeout(() => { aboutOpen.target = 0; }, 1100);
        spawnPaperBurst([ax + 2.7, 2.5, az + 2.3], { count: 7, colors: [C.cinnabar, C.cream, C.brass] });
        if (piano.running) piano.chime([69, 74, 78]);
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: '📜 火漆画卷轻展了一下，走近档案阁可揭封全卷' } }));
      },
    });
  }

  // =========================================================================
  // 地标 04（东南桥头）：飞书邮局塔 · 朱砂六角钟塔 + 升旗机关 + 盘旋纸飞机
  // =========================================================================
  let launchAirplaneFn = null;
  {
    const tx = 11.0, tz = 6.6;
    const hex = P2.shape.ngon(6, 1.55);
    const towerNode = prismFold(hex, {
      h: 4.1, roof: 'pyramid', roofH: 1.85, center: true, paper: H.paper, seed: 412,
      paints: {
        wall: (P) => {
          const { box, g } = P;
          P.gradient(P2.shade(C.cinnabar, 0.12), P2.shade(C.cinnabar, -0.16), 0.45);
          P.layer(() => {
            g.fillStyle = C.cream;
            g.fillRect(box.x0 + box.w * 0.18, box.y0 + box.h * 0.58, box.w * 0.64, box.h * 0.22);
            g.fillStyle = C.brass;
            g.fillRect(box.x0, box.y0 + box.h * 0.46, box.w, box.h * 0.06);
          }, C.cream, { lip: 0.6 });
          P.glow((gg) => {
            gg.fillStyle = C.windowGlow;
            gg.beginPath(); gg.arc(0, box.y0 + box.h * 0.69, box.w * 0.18, 0, Math.PI * 2); gg.fill();
          });
          P.innerShade('#4e150e', { alpha: 0.38, blurPx: 5 });
        },
        roof: paintTileRoof(C.timberDark, C.brass),
      },
      print: H.cardOpts(tx, tz),
    });
    const tPop = popup(null, null, { node: towerNode, height: 6.0, x: tx, z: tz, yaw: -0.25, solid: 1.9, order: 2.4 });
    MUSIC_SWAY_TARGETS.push({ obj: tPop.group, phase: 2.1, amp: 0.052, squash: 0.038 });
    H.glowing(tPop.group);

    // 塔侧可竖起的纸艺黄铜小红旗
    const flagCard = makeCard(P2.fromDrawing((g) => {
      D.rect(g, -0.08, 0, 0.16, 1.4, 0.03);
      D.rect(g, 0.04, 0.85, 0.85, 0.52, 0.06);
    }, { w: 2.2, h: 1.65, name: 'post-flag' }), {
      paper: H.paper, thickness: 0.06, edgeWidth: 0.04, back: 'mirror', seed: 418, folds: [],
      paint: (P) => {
        const { g } = P;
        P.fill(C.brass);
        P.layer(() => { g.fillStyle = C.cinnabar; g.beginPath(); g.arc(0.48, 1.1, 0.16, 0, Math.PI * 2); g.fill(); }, C.cinnabar, { lip: 0.4 });
      },
    });
    const flagPivot = new T.Group();
    flagPivot.position.set(1.5, 2.2, 0.2);
    flagPivot.add(flagCard);
    flagPivot.rotation.z = -1.25;
    towerNode.add(flagPivot);

    // 立体折翼纸飞机（真起飞绕整个庭院飞行一圈！）
    const planeGrp = new T.Group();
    const wingGeo = new T.BufferGeometry();
    wingGeo.setAttribute('position', new T.BufferAttribute(new Float32Array([
      0, 0, 1.1,  -1.1, 0.26, -0.72,  -0.16, 0.09, -0.64,
      0, 0, 1.1,   0.16, 0.09, -0.64,   1.1, 0.26, -0.72,
      0, 0, 1.1,  -0.16, 0.09, -0.64,   0, -0.38, -0.62,
      0, 0, 1.1,   0, -0.38, -0.62,     0.16, 0.09, -0.64,
    ]), 3));
    wingGeo.computeVertexNormals();
    const pMesh = new T.Mesh(wingGeo, new T.MeshLambertMaterial({ color: C.cream, side: T.DoubleSide }));
    pMesh.castShadow = true;
    const pStripe = new T.Mesh(new T.PlaneGeometry(0.18, 1.2), new T.MeshLambertMaterial({ color: C.cinnabar, side: T.DoubleSide }));
    pStripe.rotation.x = -Math.PI / 2; pStripe.position.set(0, 0.08, 0.02);
    planeGrp.add(pMesh, pStripe);
    const planeBase = new T.Vector3(tx - 2.6, 0.85, tz + 0.5);
    planeGrp.position.copy(planeBase);
    planeGrp.rotation.set(-0.18, 0.88, 0.08);
    H.scene.add(planeGrp);

    const talkHover = makeSpring(180, 14, 0);
    const flagSpring = makeSpring(210, 12, -1.25);
    let planeFlight = -1;

    launchAirplaneFn = () => {
      planeFlight = 0;
      flagSpring.target = 0.06;
      setTimeout(() => { flagSpring.target = -1.25; }, 2600);
      spawnPaperBurst([tx, 3.6, tz], { count: 9, colors: [C.cinnabar, C.brass, C.cream] });
    };

    STEP_ANIMATORS.push((t, dt) => {
      const hv = talkHover.step(dt);
      flagPivot.rotation.z = flagSpring.step(dt) + (hv > 0.1 ? Math.sin(t * 9) * 0.08 : 0);
      if (planeFlight >= 0) {
        planeFlight += dt * 0.34;
        if (planeFlight >= 1) {
          planeFlight = -1;
          planeGrp.position.copy(planeBase);
          planeGrp.rotation.set(-0.18, 0.88, 0.08);
        } else {
          const u = planeFlight, a = u * Math.PI * 2;
          const x = planeBase.x - Math.sin(u * Math.PI) * 14 * Math.cos(a * 0.55 + 0.25);
          const z = planeBase.z - (1 - Math.cos(a)) * 6.5 - Math.sin(u * Math.PI) * 3.0;
          const y = planeBase.y + Math.sin(u * Math.PI) * 6.5 + Math.sin(u * Math.PI * 3) * 0.5;
          const prev = planeGrp.position.clone();
          planeGrp.position.set(x, y, z);
          planeGrp.lookAt(x + (x - prev.x) * 2, y + (y - prev.y) * 2, z + (z - prev.z) * 2);
          planeGrp.rotateZ(Math.sin(u * Math.PI * 2) * 0.45);
        }
      } else {
        planeGrp.position.set(planeBase.x, planeBase.y + (reducedMotion ? 0 : Math.sin(t * 1.9) * 0.09) + hv * 0.35, planeBase.z);
        planeGrp.rotation.set(-0.18 - hv * 0.2, 0.88 + Math.sin(t * 0.9) * 0.06, 0.08);
      }
    });

    H.spots.talk = [tx, tz];
    registerZone({
      id: 'talk', label: '04 · 桥头邮局塔', short: '来信', sub: '私密信箱直达飞书', tone: 'red',
      pos: [tx - 1.5, tz - 0.8],
      entryPos: [9.3, 5.9],
      anchor: [tx, 6.4, tz],
      cam: { target: [tx - 0.6, 3.0, tz], dist: 27, pitch: 33, yaw: 14 },
      groups: [tPop.group],
      onHover: (on) => { talkHover.target = on ? 1 : 0; flagSpring.target = on ? -0.35 : -1.25; },
      onActivate: () => { launchAirplaneFn(); },
    });
    registerProp({
      id: 'airplane',
      groups: [planeGrp],
      onTrigger: () => {
        launchAirplaneFn();
        if (piano.running) piano.chime([76, 81, 86]);
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: '✈️ 折纸飞机起飞，绕庭院盘旋一周！' } }));
      },
    });
  }

  // =========================================================================
  // 地标 05（西南竹林）：随便逛逛 · 竹林签亭（5 组造型迥异的立体竹签组合！）与青瓷茶席
  // =========================================================================
  let shakeFortuneFn = null;
  {
    const rx = -10.0, rz = 5.2;
    const tubeFoot = P2.shape.ngon(8, 1.35);
    const tubeNode = prismFold(tubeFoot, {
      h: 2.6, roof: 'flat', center: true, paper: H.paper, seed: 517,
      paints: { wall: paintTimber(C.roofPine, C.brass), roof: paintTimber(C.timberDark) },
      print: H.cardOpts(rx, rz),
    });
    const tPop = popup(null, null, { node: tubeNode, height: 2.6, x: rx, z: rz, yaw: 0.2, solid: 1.6, order: 2.5 });

    // 构建单支手绘纸签工具函数（支持自定义高度、色系、朱砂/金箔/翡翠顶饰与红穗）
    const buildStickCard = (w, h, bodyTop, bodyBot, tipCol, seed, hasTassel = false) => makeCard(
      P2.shape.roundedRect(w, h, w * 0.22),
      {
        paper: H.paper, thickness: 0.06, edgeWidth: 0.04, back: 'mirror', seed, folds: [], pxPerUnit: 68,
        paint: (P) => {
          const { box, g } = P;
          P.gradient(bodyTop, bodyBot, 0.45);
          P.layer(() => {
            g.fillStyle = tipCol;
            g.fillRect(box.x0 - 0.05, box.y1 - box.h * 0.28, box.w + 0.1, box.h * 0.28);
            g.fillStyle = C.brass;
            g.fillRect(box.x0 - 0.05, box.y1 - box.h * 0.34, box.w + 0.1, box.h * 0.06);
          }, tipCol, { lip: 0.55 });
          P.draw(() => {
            g.fillStyle = C.ink;
            for (let i = 0; i < 3; i++) {
              g.fillRect(-w * 0.18, box.y0 + box.h * (0.25 + i * 0.14), w * 0.36, 0.06);
            }
            if (hasTassel) {
              g.fillStyle = C.cinnabar;
              g.beginPath(); g.arc(0, box.y1 - box.h * 0.14, w * 0.28, 0, Math.PI * 2); g.fill();
            }
          });
          P.innerShade(C.timberDark, { alpha: 0.34, blurPx: 4 });
        },
      }
    );

    // 5 组肉眼立即可辨的立体签筒组合（上上签礼炮齐鸣，下下签飘来专属小乌云淋雨！）
    const FORTUNE_COMBOS = [
      {
        grade: 'supreme',
        name: '上上签 · 朱砂金签',
        toast: '🎆 上上签 ·「朱砂金签」礼炮齐鸣！',
        colors: [C.cinnabar, C.brass, '#fff3cf'],
        sticks: [
          { w: 0.46, h: 2.65, x: 0, z: 0.06, rz: 0, top: '#f7dfa8', bot: '#d9ad54', tip: C.cinnabar, tassel: true },
          { w: 0.34, h: 1.75, x: -0.58, z: -0.04, rz: 0.24, top: '#ecd8a8', bot: '#c9a66b', tip: C.brass },
          { w: 0.34, h: 1.72, x: 0.58, z: -0.04, rz: -0.24, top: '#ecd8a8', bot: '#c9a66b', tip: C.brass },
        ],
      },
      {
        grade: 'good',
        name: '上吉签 · 翡翠双签',
        toast: '🎋 上吉签 ·「翡翠双签」双喜临门！',
        colors: [C.stream, C.brass, C.cream],
        sticks: [
          { w: 0.44, h: 2.38, x: -0.54, z: 0.06, rz: 0.36, top: '#b8e0ce', bot: '#5d9c8c', tip: C.brass, tassel: true },
          { w: 0.44, h: 2.38, x: 0.54, z: -0.05, rz: -0.36, top: '#b8e0ce', bot: '#5d9c8c', tip: C.cinnabar, tassel: true },
        ],
      },
      {
        grade: 'mid',
        name: '中吉签 · 三色步步签',
        toast: '🎋 中吉签 ·「三色步步签」稳步高升！',
        colors: [C.cinnabar, C.bamboo, C.ginkgo],
        sticks: [
          { w: 0.4, h: 1.65, x: -0.66, z: 0.06, rz: 0.18, top: '#f2c8b0', bot: '#c9684b', tip: C.cinnabar },
          { w: 0.4, h: 2.22, x: 0, z: 0.0, rz: 0.02, top: '#c4dcb6', bot: '#68915c', tip: C.roofPine },
          { w: 0.42, h: 2.75, x: 0.66, z: -0.06, rz: -0.16, top: '#fae2a0', bot: '#d69938', tip: C.brass, tassel: true },
        ],
      },
      {
        grade: 'low',
        name: '下下签 · 乌云独签',
        toast: '🌧️ 下下签 ·「乌云独签」一朵小乌云飘到止一头顶下雨啦！',
        colors: ['#6d8299', '#9ab4c9', '#3f4f61'],
        sticks: [
          { w: 0.48, h: 2.85, x: 0.14, z: 0.05, rz: -0.32, top: '#a7b6c4', bot: '#5d6c7d', tip: '#344150', tassel: false },
        ],
      },
      {
        grade: 'supreme',
        name: '上上大吉 · 五签齐绽',
        toast: '🎆 上上大吉 ·「五签齐绽」满院礼炮齐鸣！',
        colors: [C.cinnabar, C.ginkgo, C.stream, C.cream],
        sticks: [
          { w: 0.32, h: 1.85, x: -0.86, z: 0.08, rz: 0.62, top: '#f4d9a6', bot: '#c9934c', tip: C.cinnabar },
          { w: 0.34, h: 2.25, x: -0.45, z: 0.04, rz: 0.3, top: '#c5e0cc', bot: '#5f967c', tip: C.roofPine },
          { w: 0.38, h: 2.65, x: 0, z: 0.0, rz: 0, top: '#fae5ab', bot: '#d89f3f', tip: C.cinnabar, tassel: true },
          { w: 0.34, h: 2.25, x: 0.45, z: -0.04, rz: -0.3, top: '#f5d2be', bot: '#cc6f4a', tip: C.brass },
          { w: 0.32, h: 1.85, x: 0.86, z: -0.08, rz: -0.62, top: '#faf4e6', bot: '#d8ccb0', tip: C.cinnabar },
        ],
      },
    ];

    const sticksHolder = new T.Group();
    const comboGroups = FORTUNE_COMBOS.map((combo, ci) => {
      const cg = new T.Group();
      combo.sticks.forEach((st, si) => {
        const sc = buildStickCard(st.w, st.h, st.top, st.bot, st.tip, 540 + ci * 10 + si, st.tassel);
        sc.position.set(st.x, 0, st.z);
        sc.rotation.z = st.rz;
        cg.add(sc);
      });
      cg.visible = ci === 0;
      sticksHolder.add(cg);
      return cg;
    });
    const sticksPop = popup(null, null, { node: sticksHolder, height: 2.9, parent: tubeNode.userData.top, x: 0, z: 0, order: tPop.order + 0.35 });

    const teaPts = P2.fromDrawing((g) => {
      D.rect(g, -0.82, 0, 1.64, 0.24, 0.08);
      D.rect(g, -0.62, 0.22, 1.24, 1.05, 0.2);
    }, { w: 1.72, h: 1.35, name: 'celadon-tea' });
    const teaPop = popup(teaPts, (P) => {
      const { box, g } = P;
      P.gradient('#94baa8', '#5e8878', 0.45);
      P.layer(() => { g.fillStyle = C.cinnabar; g.fillRect(box.x0 + box.w * 0.15, box.y0 + box.h * 0.48, box.w * 0.7, box.h * 0.12); }, C.cinnabar, { lip: 0.55 });
      P.innerShade('#324d43', { alpha: 0.36, blurPx: 4 });
    }, { x: rx + 2.6, z: rz + 0.6, scale: 1.1 });
    MUSIC_SWAY_TARGETS.push({ obj: teaPop.group, phase: 2.9, amp: 0.055, squash: 0.036 });
    STEAM_EMITTERS.push({ object: teaPop.group, offset: [0, 1.4, 0] });

    const randHover = makeSpring(180, 14, 0);
    const stickSpring = makeSpring(170, 9.5, 0);
    let shakeT = 0;
    let curComboIdx = 0;

    shakeFortuneFn = (forceIdx = null) => {
      let nextIdx = typeof forceIdx === 'number'
        ? ((forceIdx % FORTUNE_COMBOS.length) + FORTUNE_COMBOS.length) % FORTUNE_COMBOS.length
        : Math.floor(Math.random() * FORTUNE_COMBOS.length);
      if (forceIdx == null && nextIdx === curComboIdx) nextIdx = (curComboIdx + 1) % FORTUNE_COMBOS.length;
      curComboIdx = nextIdx;
      comboGroups.forEach((cg, idx) => { cg.visible = idx === curComboIdx; });
      const combo = FORTUNE_COMBOS[curComboIdx];
      shakeT = 1.0;
      stickSpring.x = -0.75;
      stickSpring.impulse(14.5);

      if (combo.grade === 'supreme') {
        // 上上签：三连发高空剪纸礼炮齐鸣！
        launchConfettiCannonsFn?.([rx, 4.4, rz]);
        if (piano.running) piano.chime([62, 69, 74, 78, 81, 86]);
      } else if (combo.grade === 'low') {
        // 下下签：专属小乌云飘到主角头顶淋雨！
        spawnPaperBurst([rx, 3.8, rz], { count: 7, colors: combo.colors, speed: 2.0, lift: 2.4 });
        startHeroRainFn?.(7.0);
        if (piano.running) piano.chime([74, 72, 69, 65]);
      } else {
        clearHeroRainFn?.();
        spawnPaperBurst([rx, 4.1, rz], { count: 11, colors: combo.colors });
        if (piano.running) piano.chime([66, 71, 74, 78]);
      }
      return combo;
    };

    STEP_ANIMATORS.push((t, dt) => {
      const hv = randHover.step(dt);
      const lk = stickSpring.step(dt);
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt * 1.45);
        tPop.group.rotation.z = Math.sin(shakeT * 28) * 0.2 * shakeT;
        tPop.group.position.y = Math.abs(Math.sin(shakeT * 16)) * 0.36 * shakeT;
      } else {
        tPop.group.rotation.z = musicGroove > 0.002 ? Math.sin(musicBeatClock + 2.6) * 0.052 * musicGroove : tPop.group.rotation.z * 0.85;
        tPop.group.position.y = 0;
        tPop.group.scale.y = musicGroove > 0.002 ? 1 + Math.abs(Math.sin(musicBeatClock + 2.6)) * 0.032 * musicGroove : 1;
      }
      sticksPop.group.position.y = Math.max(-0.4, hv * 0.26 + lk * 0.95);
    });

    H.spots.random = [rx, rz];
    registerZone({
      id: 'random', label: '✦ 竹林签亭', short: '随便逛逛', sub: '摇支纸签漫游', tone: 'green',
      pos: [rx + 1.4, rz - 0.6],
      entryPos: [-7.8, 4.2],
      anchor: [rx, 5.2, rz],
      cam: { target: [rx + 0.6, 2.3, rz], dist: 25, pitch: 34, yaw: -14 },
      groups: [tPop.group, teaPop.group],
      onHover: (on) => { randHover.target = on ? 1 : 0; },
      onActivate: () => { shakeFortuneFn(); },
    });
    registerProp({
      id: 'fortune-sticks',
      groups: [sticksPop.group],
      onTrigger: () => {
        const combo = shakeFortuneFn();
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: combo?.toast || '🎋 竹签弹出！' } }));
      },
    });
  }

  // ---- 6. 丰盈微缩庭院造景：远山叠障 + 交插松柏银杏竹林 + 灌木花丛 + 石灯笼 + 荷塘纸帆船 ----
  // 远景层叠剪纸远山（柔和移轴景深衬托出微缩世界感）
  hillock(-21, -24, { w: 18, h: 11.5, n: 4, col: '#849e8a', yaw: 0.12 });
  hillock(-2, -26, { w: 22, h: 13.0, n: 4, col: '#7d9889', yaw: -0.05 });
  hillock(19, -23, { w: 19, h: 11.0, n: 4, col: '#8a9e82', yaw: -0.16 });

  // 荷塘上悠然漂浮的折纸小帆船
  const boatPts = P2.fromDrawing((g) => {
    D.poly(g, [[-1.15, 0.36], [1.15, 0.36], [0.72, 0], [-0.72, 0]]);
    D.rect(g, -0.05, 0.32, 0.1, 1.45);
    D.poly(g, [[0.04, 0.5], [0.04, 1.72], [0.95, 0.56]]);
  }, { w: 2.4, h: 1.85, name: 'pond-boat' });
  const boatPop = popup(boatPts, (P) => {
    const { box, g } = P;
    P.fill(C.cream);
    P.marks('stripe', { color: C.cinnabar, alpha: 0.5, size: 0.11 });
    P.layer(() => { g.fillStyle = C.cinnabar; g.fillRect(box.x0 - 0.1, box.y0, box.w + 0.2, box.h * 0.22); }, C.cinnabar, { lip: 0.55 });
    P.innerShade('#4a2410', { alpha: 0.32, blurPx: 5 });
  }, { x: POND.x + 1.8, z: POND.z + 1.1, yaw: -0.45, scale: 1.05 });
  STEP_ANIMATORS.push((t) => {
    boatPop.group.rotation.z = Math.sin(t * 1.4) * 0.06;
    boatPop.group.position.x = POND.x + 1.8 + Math.sin(t * 0.45) * 0.45;
  });

  // 6 盏温暖石灯笼点亮桥头与庭院小径
  addStoneLantern(-4.8, -6.4, 0.2);
  addStoneLantern(4.8, -6.2, -0.2);
  addStoneLantern(BRIDGE_X - 3.9, BRIDGE_Z - 1.5, 0.3);
  addStoneLantern(BRIDGE_X + 3.6, BRIDGE_Z + 1.6, -0.3);
  addStoneLantern(-7.2, 2.2, 0.4);
  addStoneLantern(5.2, -0.5, -0.2);

  // 中景与远景交插立体树林（全部 cross: true，从任何角度看都是饱满 3D 纸雕！）
  const treeSpots = [
    // 北工坊两侧松柏与银杏
    [-8.5, -14.2, PTS_PINE, MAT_PINE, 1.08], [-15.8, -12.6, PTS_GINKGO, MAT_GINKGO, 1.05], [-19.5, -6.2, PTS_PINE_DARK, MAT_PINE_DARK, 1.12],
    [8.2, -14.5, PTS_GINKGO, MAT_GINKGO, 1.06], [15.5, -12.2, PTS_PINE, MAT_PINE, 1.04], [19.5, -5.8, PTS_APRICOT, MAT_APRICOT, 1.02],
    // 西南竹林
    [-14.8, 3.6, bambooPts, MAT_BAMBOO, 1.06], [-13.2, 8.6, bambooPts, MAT_BAMBOO, 0.98], [-16.6, 6.2, PTS_PINE_DARK, MAT_PINE_DARK, 0.96],
    [-6.6, 9.2, PTS_APRICOT, MAT_APRICOT, 0.92],
    // 东岸与东南邮局后景
    [16.8, 3.2, PTS_GINKGO, MAT_GINKGO, 0.98], [14.8, 9.6, PTS_PINE, MAT_PINE, 1.02], [4.2, 10.6, PTS_APRICOT, MAT_APRICOT, 0.9],
    // 远缘环绕衬景
    [-23.5, 1.5, PTS_GINKGO, MAT_GINKGO, 1.15], [23.0, -1.2, PTS_PINE_DARK, MAT_PINE_DARK, 1.12],
    [-11.5, -17.5, PTS_APRICOT, MAT_APRICOT, 1.15], [11.8, -17.2, PTS_PINE_DARK, MAT_PINE_DARK, 1.12],
  ];
  for (const [tx, tz, pts, mat, sc] of treeSpots) {
    if (inWater(tx, tz)) continue;
    popup(pts, null, { materials: mat, x: tx, z: tz, scale: sc, cross: true, sway: 0.72, solid: 1.05 });
  }

  // 层叠灌木丛、野花与前景微距衬景（营造 1:50 微缩立体书摄影感）
  const shrubSpots = [
    [-6.6, -9.8, 0.92, true], [6.4, -9.4, 0.88, false], [-15.4, -1.2, 0.95, true],
    [-6.8, -0.2, 0.78, true], [14.6, -7.8, 0.92, true], [6.2, 8.8, 0.88, true],
    [-3.2, 9.6, 0.95, true], [13.2, 4.6, 0.82, false],
    // 前景底角大灌木（被微距移轴虚化，景深立现！）
    [-14.5, 13.8, 1.45, true], [14.2, 14.2, 1.45, false],
  ];
  for (const [sx, sz, sc, fl] of shrubSpots) {
    if (!inWater(sx, sz)) bushStack(sx, sz, { scale: sc, yaw: between(-0.35, 0.35), flowers: fl });
  }

  // 鼠标屏幕归一化坐标（供飞鹤实时感应光标并灵巧躲避！）
  const curPointerNDC = { x: -9, y: -9, active: false };

  // 空中 8 字滑翔的折纸飞鹤 / 飞鸽（鼠标划过会敏捷闪避、急扇双翼、侧倾拉升并抖落纸羽毛！）
  {
    const craneGrp = new T.Group();
    const craneVisual = new T.Group();
    craneGrp.add(craneVisual);
    const body = new T.Mesh(new T.OctahedronGeometry(0.5, 0), new T.MeshLambertMaterial({ color: C.cream }));
    body.scale.set(0.65, 0.55, 1.5); body.castShadow = true;
    const neck = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 1.02), new T.MeshLambertMaterial({ color: C.cinnabar }));
    neck.position.set(0, 0.3, 0.8); neck.rotation.x = -0.58;
    const tail = new T.Mesh(new T.BoxGeometry(0.16, 0.14, 0.96), new T.MeshLambertMaterial({ color: C.cream }));
    tail.position.set(0, 0.28, -0.84); tail.rotation.x = 0.5;
    const wShape = (sign) => {
      const s = new T.Shape(); s.moveTo(0, 0.34); s.lineTo(sign * 1.72, -0.2); s.lineTo(0, -0.52); s.closePath();
      const g = new T.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
    };
    const wL = new T.Mesh(wShape(-1), new T.MeshLambertMaterial({ color: C.cream, side: T.DoubleSide }));
    const wR = new T.Mesh(wShape(1), new T.MeshLambertMaterial({ color: C.cream, side: T.DoubleSide }));
    wL.castShadow = wR.castShadow = true;
    craneVisual.add(body, neck, tail, wL, wR);
    H.scene.add(craneGrp);

    const craneEvade = new T.Vector3();
    const craneEvadeVel = new T.Vector3();
    const craneProj = new T.Vector3();
    const camRight = new T.Vector3();
    const camUp = new T.Vector3();
    let cranePanic = 0;
    let craneBank = 0;
    let craneRoll = 0;
    let craneWingPhase = 0;
    let lastDodgeFeatherAt = -9;

    const baseCranePos = (u, out) => {
      out.set(Math.sin(u) * 13.8, 7.6 + Math.cos(u * 2.2) * 1.1, -3.2 + Math.sin(u * 2) * 6.8);
      return out;
    };
    const cpNow = new T.Vector3(), cpNext = new T.Vector3(), cpPrev = new T.Vector3();

    STEP_ANIMATORS.push((t, dt) => {
      if (reducedMotion) { craneGrp.position.set(0, 8.6, -9); return; }
      const u = t * 0.35;
      baseCranePos(u, cpNow);
      baseCranePos(u + 0.05, cpNext);

      // 实时检测鼠标是否靠近飞鹤：靠近则敏捷侧飞拉升躲避并飘落纸羽毛！
      if (curPointerNDC.active && !activeFocusId) {
        craneProj.copy(craneGrp.position).project(H.camera);
        const dx = craneProj.x - curPointerNDC.x;
        const dy = craneProj.y - curPointerNDC.y;
        const sDist = Math.hypot(dx, dy);
        if (sDist < 0.22) {
          const strength = (1 - sDist / 0.22);
          const nx = sDist > 1e-3 ? dx / sDist : (Math.random() < 0.5 ? 1 : -1);
          const ny = sDist > 1e-3 ? dy / sDist : 1;
          camRight.setFromMatrixColumn(H.camera.matrixWorld, 0).normalize();
          camUp.setFromMatrixColumn(H.camera.matrixWorld, 1).normalize();
          const impulse = (18 + strength * 26) * dt;
          craneEvadeVel.addScaledVector(camRight, nx * impulse);
          craneEvadeVel.addScaledVector(camUp, (ny * 0.65 + 0.55) * impulse);
          craneEvadeVel.y += (5.5 + strength * 7.5) * dt;
          cranePanic = Math.min(1.6, cranePanic + dt * 6.5);
          craneBank = Math.max(-1.15, Math.min(1.15, craneBank + (nx >= 0 ? -1 : 1) * dt * 8.0));
          if (t - lastDodgeFeatherAt > 0.34) {
            lastDodgeFeatherAt = t;
            spawnFeathers([craneGrp.position.x, craneGrp.position.y, craneGrp.position.z], 3);
            if (piano.running) piano.chime([86, 91]);
          }
        }
      }

      // 弹簧回弹：光标离开后飞鹤优雅滑回原航线
      craneEvadeVel.x += (-2.8 * craneEvade.x - 3.0 * craneEvadeVel.x) * dt;
      craneEvadeVel.y += (-3.2 * craneEvade.y - 3.2 * craneEvadeVel.y) * dt;
      craneEvadeVel.z += (-2.8 * craneEvade.z - 3.0 * craneEvadeVel.z) * dt;
      craneEvade.addScaledVector(craneEvadeVel, dt);
      craneEvade.clampLength(0, 7.5);
      craneEvade.y = Math.max(-1.8, Math.min(5.2, craneEvade.y));

      cranePanic = Math.max(0, cranePanic - dt * 1.45);
      craneBank *= Math.exp(-dt * 4.5);
      if (craneRoll > 0) craneRoll = Math.max(0, craneRoll - dt * 1.65);

      cpPrev.copy(craneGrp.position);
      craneGrp.position.copy(cpNow).add(craneEvade);
      const lookX = craneGrp.position.x + (cpNext.x - cpNow.x) * 3.0 + craneEvadeVel.x * 0.25;
      const lookY = craneGrp.position.y + (cpNext.y - cpNow.y) * 3.0 + craneEvadeVel.y * 0.25;
      const lookZ = craneGrp.position.z + (cpNext.z - cpNow.z) * 3.0 + craneEvadeVel.z * 0.25;
      craneGrp.lookAt(lookX, lookY, lookZ);
      craneVisual.rotation.z = craneBank + (craneRoll > 0 ? Math.sin(craneRoll * Math.PI) * Math.PI * 2 : 0);

      craneWingPhase += dt * (5.2 + cranePanic * 12.5);
      const fl = Math.sin(craneWingPhase) * (0.52 + Math.min(0.32, cranePanic * 0.24));
      wL.rotation.z = fl; wR.rotation.z = -fl;
    });

    registerProp({
      id: 'crane',
      groups: [craneGrp],
      onTrigger: () => {
        cranePanic = 1.6;
        craneRoll = 1.0;
        craneEvadeVel.y += 9.5;
        craneEvadeVel.x += (Math.random() - 0.5) * 9;
        spawnFeathers([craneGrp.position.x, craneGrp.position.y, craneGrp.position.z], 6);
        if (piano.running) piano.chime([81, 86, 93]);
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: '🕊️ 折纸飞鹤敏捷翻身拉升，抖落几片雪白纸羽！' } }));
      },
    });
  }

  // 庭院小黄狗（自带欢快摇尾巴、点击抚摸撒爱心、主角走近会屁颠屁颠跟着走一段，超出领地后乖乖回院巡游！）
  {
    const DOG_HOME = { x: 2.6, z: 1.4 };
    const DOG_TERRITORY = 9.2;
    const dogRoot = new T.Group();
    const dogPivot = new T.Group();
    dogRoot.add(dogPivot);

    const dogBodyPiece = P2.drawnPiece((g, ink) => {
      g.fillStyle = ink('#e09342');
      D.ell(g, -0.08, 0.5, 0.62, 0.36);
      D.ell(g, 0.45, 0.8, 0.34, 0.31);
      D.ell(g, 0.72, 0.72, 0.16, 0.12);
      D.poly(g, [[0.24, 1.02], [0.32, 1.34], [0.46, 1.04]]);
      D.poly(g, [[0.46, 1.02], [0.6, 1.32], [0.68, 0.98]]);
      D.rect(g, -0.48, 0, 0.21, 0.44, 0.06);
      D.rect(g, 0.18, 0, 0.21, 0.44, 0.06);
      g.fillStyle = ink(C.cream);
      D.ell(g, 0.44, 0.62, 0.23, 0.19);
      D.ell(g, 0.68, 0.71, 0.13, 0.1);
      D.ell(g, -0.04, 0.32, 0.4, 0.16);
      g.fillStyle = ink(C.cinnabar);
      D.rect(g, 0.2, 0.56, 0.36, 0.1, 0.04);
      g.fillStyle = ink(C.brass, 'print');
      D.ell(g, 0.42, 0.55, 0.065, 0.065);
      g.fillStyle = ink(C.ink, 'print');
      D.ell(g, 0.45, 0.85, 0.048, 0.052);
      D.ell(g, 0.78, 0.75, 0.062, 0.052);
    }, { w: 1.9, h: 1.5, name: 'courtyard-dog' });
    const dogBodyCard = makeCard(dogBodyPiece[0], {
      paint: dogBodyPiece[1], paper: H.paper, thickness: 0.06, edgeWidth: 0.04, pxPerUnit: 72, seed: 612, back: 'mirror', folds: [],
    });
    dogPivot.add(dogBodyCard);

    // 独立欢快摇摆的小卷尾（跟随时高速摇尾巴！）
    const dogTailPiece = P2.drawnPiece((g, ink) => {
      g.fillStyle = ink('#e09342');
      D.poly(g, [[0, 0], [-0.36, 0.42], [-0.18, 0.58], [0.12, 0.16]]);
      g.fillStyle = ink(C.cream);
      D.ell(g, -0.26, 0.48, 0.12, 0.12);
    }, { w: 0.75, h: 0.75, name: 'dog-tail' });
    const dogTailHub = new T.Group();
    dogTailHub.position.set(-0.56, 0.52, -0.06);
    const dogTailCard = makeCard(dogTailPiece[0], {
      paint: dogTailPiece[1], paper: H.paper, thickness: 0.04, edgeWidth: 0.03, pxPerUnit: 72, seed: 613, back: 'mirror', folds: [],
    });
    dogTailHub.add(dogTailCard);
    dogPivot.add(dogTailHub);

    const dogPop = popup(null, null, { node: dogRoot, height: 1.55, x: DOG_HOME.x, z: DOG_HOME.z, scale: 1.12, sway: 0.12, order: 2.85 });

    const dogState = {
      x: DOG_HOME.x, z: DOG_HOME.z,
      tx: DOG_HOME.x + 1.2, tz: DOG_HOME.z - 0.8,
      mode: 'roam', // 'roam' | 'follow' | 'return'
      followLeft: 0,
      cooldown: 0,
      pause: 1.2,
      hop: 0,
      spin: 0,
      excited: 0,
      facing: 1,
      stepPhase: 0,
    };

    const canDogStep = (nx, nz) => !inWater(nx, nz) && Math.hypot(nx - DOG_HOME.x, nz - DOG_HOME.z) <= DOG_TERRITORY + 0.6;

    STEP_ANIMATORS.push((t, dt) => {
      const pc = window.__papercraft;
      const hp = pc?.heroPos;
      if (dogState.cooldown > 0) dogState.cooldown = Math.max(0, dogState.cooldown - dt);
      if (dogState.excited > 0) dogState.excited = Math.max(0, dogState.excited - dt);
      if (dogState.hop > 0) dogState.hop = Math.max(0, dogState.hop - dt * 2.4);
      if (dogState.spin > 0) dogState.spin = Math.max(0, dogState.spin - dt * 1.9);

      // 主角靠近小狗 -> 小狗欢呼一声并摇着尾巴跟在主角身后走一会儿！
      if (hp) {
        const dHero = Math.hypot(hp.x - dogState.x, hp.z - dogState.z);
        const heroInRange = Math.hypot(hp.x - DOG_HOME.x, hp.z - DOG_HOME.z) <= DOG_TERRITORY;
        if (dogState.mode === 'roam' && dHero < 4.2 && heroInRange && dogState.cooldown <= 0) {
          dogState.mode = 'follow';
          dogState.followLeft = 11.5;
          dogState.hop = 1.0;
          dogState.excited = 2.6;
          spawnHearts([dogState.x, 1.5, dogState.z], 3);
          if (piano.running) piano.chime([76, 81]);
        } else if (dogState.mode === 'follow') {
          dogState.followLeft -= dt;
          if (dogState.followLeft <= 0 || !heroInRange || dHero > 9.5) {
            dogState.mode = 'return';
            dogState.cooldown = 4.5;
            dogState.hop = 0.7;
            dogState.tx = DOG_HOME.x + (Math.random() - 0.5) * 2.2;
            dogState.tz = DOG_HOME.z + (Math.random() - 0.5) * 2.2;
          }
        }
      }

      let moveSpeed = 0;
      if (dogState.mode === 'follow' && hp) {
        const dx = hp.x - dogState.x, dz = hp.z - dogState.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.85) {
          const spd = Math.min(5.2, 2.6 + (dist - 1.85) * 1.15);
          const nx = dogState.x + (dx / dist) * spd * dt;
          const nz = dogState.z + (dz / dist) * spd * dt;
          if (canDogStep(nx, nz)) {
            dogState.x = nx; dogState.z = nz;
            moveSpeed = spd;
            if (Math.abs(dx) > 0.08) dogState.facing = dx >= 0 ? 1 : -1;
          }
        } else if (Math.abs(dx) > 0.12) {
          dogState.facing = dx >= 0 ? 1 : -1;
        }
      } else {
        const dx = dogState.tx - dogState.x, dz = dogState.tz - dogState.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
          if (dogState.mode === 'return') dogState.mode = 'roam';
          dogState.pause -= dt;
          if (dogState.pause <= 0) {
            for (let tries = 0; tries < 8; tries++) {
              const ang = Math.random() * Math.PI * 2;
              const rad = 1.0 + Math.random() * 2.8;
              const cx = DOG_HOME.x + Math.cos(ang) * rad;
              const cz = DOG_HOME.z + Math.sin(ang) * rad;
              if (!inWater(cx, cz)) { dogState.tx = cx; dogState.tz = cz; break; }
            }
            dogState.pause = 1.4 + Math.random() * 2.4;
          }
        } else {
          const spd = dogState.mode === 'return' ? 2.8 : 1.45;
          const nx = dogState.x + (dx / dist) * spd * dt;
          const nz = dogState.z + (dz / dist) * spd * dt;
          if (!inWater(nx, nz)) {
            dogState.x = nx; dogState.z = nz;
            moveSpeed = spd;
            if (Math.abs(dx) > 0.06) dogState.facing = dx >= 0 ? 1 : -1;
          } else {
            dogState.tx = DOG_HOME.x; dogState.tz = DOG_HOME.z;
          }
        }
      }

      dogPop.group.position.x = dogState.x;
      dogPop.group.position.z = dogState.z;
      const trotBounce = moveSpeed > 0.1 ? Math.abs(Math.sin((dogState.stepPhase += dt * moveSpeed * 3.8))) * 0.16 : 0;
      const joyHop = dogState.hop > 0 ? Math.sin(dogState.hop * Math.PI) * 0.85 : 0;
      const dogBeatBounce = musicGroove > 0.002 ? Math.abs(Math.sin(musicBeatClock + 1.1)) * 0.11 * musicGroove : 0;
      const dogBeatTilt = musicGroove > 0.002 ? Math.sin(musicBeatClock + 1.1) * 0.1 * musicGroove : 0;
      dogPivot.position.y = trotBounce + joyHop + dogBeatBounce;
      dogPivot.scale.x += (dogState.facing - dogPivot.scale.x) * (1 - Math.exp(-dt * 12));
      dogPivot.rotation.y = dogState.spin > 0 ? (1 - dogState.spin) * Math.PI * 2 : 0;
      dogPivot.rotation.z = (moveSpeed > 0.1 ? Math.sin(dogState.stepPhase) * 0.08 : 0) + dogBeatTilt;

      const wagRate = (dogState.mode === 'follow' || dogState.excited > 0) ? 18 : (musicGroove > 0.3 ? 11.5 : (moveSpeed > 0.1 ? 9 : 4.2));
      const wagAmp = (dogState.mode === 'follow' || dogState.excited > 0) ? 0.42 : (musicGroove > 0.3 ? 0.32 : 0.18);
      dogTailHub.rotation.z = Math.sin(t * wagRate) * wagAmp;
    });

    registerProp({
      id: 'dog',
      groups: [dogPop.group],
      onTrigger: () => {
        dogState.hop = 1.0;
        dogState.spin = 1.0;
        dogState.excited = 3.2;
        if (dogState.mode === 'roam') {
          dogState.mode = 'follow';
          dogState.followLeft = 10.0;
        }
        spawnHearts([dogState.x, 1.5, dogState.z], 5);
        if (piano.running) piano.chime([76, 81, 88]);
        window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: '🐕 小黄狗开心转圈摇尾巴，准备跟着你逛院子！' } }));
      },
    });
  }

  // ---- 7. 3D 可漫步立体纸人主角「止一」（青布大氅 + 竹笠 + 手提发光小纸灯笼，零穿插卡纸！） ----
  function buildScholarHero() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const PROFILE = -Math.PI / 2, TH = 0.05, GAP = 0.03, SIDE = 0.015;
    const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '' } = {}) => {
      const m = makeCard(pts, { paint, paper: H.paper, thickness: TH, edgeWidth: 0.04, pxPerUnit: 64, seed, back, folds: [] });
      m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
    };
    const Z = { hat: 0.16, face: 0.08, coat: 0, legs: -0.15 };
    const coatFront = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink(C.cloak); D.rect(gg, -0.4, 0, 0.8, 1.32, 0.22);
      gg.fillStyle = ink(C.cinnabar); D.poly(gg, [[-0.28, 1.3], [0.28, 1.3], [0.14, 1.02], [-0.14, 1.02]]);
      gg.fillStyle = ink(C.brass, 'print'); D.rect(gg, -0.38, 0.55, 0.76, 0.07);
    }, { w: 0.9, h: 1.36, name: 'hero-coat' });
    card(coatFront, 801, { y: 0.78, z: Z.coat, name: 'coat' });

    const coatSide = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink(P2.shade(C.cloak, -0.1)); D.rect(gg, -0.22, 0, 0.44, 1.26, 0.18);
    }, { w: 0.5, h: 1.3, name: 'hero-coat-side' });
    card(coatSide, 802, { y: 0.8, z: -0.28, ry: PROFILE, name: 'coat side' });

    const legFront = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink('#2b3842'); D.rect(gg, -0.1, 0.2, 0.2, 0.76, 0.05);
      gg.fillStyle = ink('#4a2a18'); D.rect(gg, -0.12, 0, 0.24, 0.22, 0.07);
    }, { w: 0.3, h: 1.0, name: 'hero-leg' });
    const legs = [-0.2, 0.2].map((x, i) => {
      const hip = new T.Group(); hip.position.set(x, 0.94, Z.legs); body.add(hip);
      card(legFront, 810 + i, { y: -0.96, parent: hip, name: `leg ${i}` });
      return hip;
    });

    const face = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink('#f3dcc0'); D.ell(gg, 0, 0.36, 0.34, 0.36);
      gg.fillStyle = ink('#2a180d', 'print'); D.ell(gg, -0.11, 0.36, 0.04, 0.048); D.ell(gg, 0.11, 0.36, 0.04, 0.048);
      gg.fillStyle = ink('#b85b42', 'print'); D.rect(gg, -0.06, 0.19, 0.12, 0.03, 0.015);
    }, { w: 0.76, h: 0.76, name: 'hero-face' });
    card(face, 804, { y: 1.9, z: Z.face, name: 'face' });

    // 宽檐竹笠（高辨识度剪纸轮廓，后侧半鳍零穿插！）
    const hatArt = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink(C.hat); D.poly(gg, [[-0.68, 0.06], [0, 0.56], [0.68, 0.06], [0.58, 0], [-0.58, 0]]);
      gg.fillStyle = ink(C.cinnabar, 'print'); D.rect(gg, -0.32, 0.06, 0.64, 0.07);
    }, { w: 1.44, h: 0.62, name: 'hero-hat' });
    const hatSideArt = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink(P2.shade(C.hat, -0.08)); D.poly(gg, [[-0.24, 0.05], [0, 0.52], [0.24, 0.05], [0.2, 0], [-0.2, 0]]);
    }, { w: 0.54, h: 0.58, name: 'hero-hat-side' });
    card(hatArt, 806, { y: 2.38, z: Z.hat, name: 'hat' });
    card(hatSideArt, 807, { y: 2.38, z: -0.32, ry: PROFILE, name: 'hat side' });

    const armArt = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink(C.cloak); D.rect(gg, -0.1, 0.14, 0.2, 0.66, 0.09);
      gg.fillStyle = ink('#f3dcc0'); D.ell(gg, 0, 0.08, 0.08, 0.08);
    }, { w: 0.28, h: 0.85, name: 'hero-arm' });
    const arms = [-0.52, 0.52].map((x, i) => {
      const sh = new T.Group(); sh.position.set(x, 1.96, Z.coat); body.add(sh);
      card(armArt, 820 + i, { y: -0.78, parent: sh, name: `arm ${i}` });
      return sh;
    });

    // 右手提一盏会发光的暖黄小纸灯笼
    const lanternArt = P2.drawnPiece((gg, ink) => {
      gg.fillStyle = ink(C.cinnabar); D.rect(gg, -0.16, 0.36, 0.32, 0.07); D.rect(gg, -0.16, 0, 0.32, 0.07);
      gg.fillStyle = ink(C.windowGlow); D.rect(gg, -0.18, 0.06, 0.36, 0.32, 0.08);
    }, { w: 0.44, h: 0.48, name: 'hand-lantern' });
    card(lanternArt, 830, { y: -1.16, z: 0.16, parent: arms[1], name: 'hand lantern' });

    // 疾跑专属轻功飘带（仅双击疾跑时从背后呼呼扬起，平时隐藏保持干净！）
    const dashAura = new T.Group();
    const trailMatA = new T.MeshBasicMaterial({ color: C.brass, transparent: true, opacity: 0.82, side: T.DoubleSide });
    const trailMatB = new T.MeshBasicMaterial({ color: '#fff4d4', transparent: true, opacity: 0.78, side: T.DoubleSide });
    const trailL = new T.Mesh(new T.PlaneGeometry(0.18, 2.3), trailMatA);
    const trailR = new T.Mesh(new T.PlaneGeometry(0.15, 2.0), trailMatB);
    trailL.position.set(-0.32, 1.35, -1.25); trailL.rotation.x = Math.PI / 2 - 0.18;
    trailR.position.set(0.32, 1.15, -1.12); trailR.rotation.x = Math.PI / 2 - 0.14;
    dashAura.add(trailL, trailR);
    dashAura.visible = false;
    body.add(dashAura);

    const stepLen = 1.15, R = stepLen / (2 * 1.15);
    const legFn = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; return u >= 1 ? A * (3 - 2 * u) : A * (2 * (u * u * (3 - 2 * u)) - 1); };
    g.userData.body = body;
    g.userData.dashAura = dashAura;
    g.userData.trailL = trailL;
    g.userData.trailR = trailR;
    g.userData.stride = (walked, gait) => {
      const fast = (window.__papercraft?.getSpeedMult?.() || 1) > 2.2;
      const ph = (walked / (fast ? 0.92 : stepLen)) * Math.PI;
      const amp = fast ? 1.38 : 1.0;
      const l0 = legFn(ph, gait) * amp, l1 = legFn(ph + Math.PI, gait) * amp;
      legs[0].rotation.x = -l0; legs[1].rotation.x = -l1;
      arms[0].rotation.x = l0 * (fast ? 1.05 : 0.72); arms[1].rotation.x = l1 * (fast ? 0.65 : 0.28);
      const rainShiver = heroRainTimer > 0 ? Math.sin(heroRainTimer * 34) * 0.04 : 0;
      const musicBob = musicGroove > 0.002 ? Math.abs(Math.sin(musicBeatClock + 0.4)) * 0.09 * musicGroove : 0;
      body.position.y = Math.abs(Math.sin(ph)) * (fast ? 0.24 : 0.06) * gait + musicBob;
      body.rotation.z = (musicGroove > 0.002 ? Math.sin(musicBeatClock + 0.4) * 0.075 * musicGroove : 0) + rainShiver;
    };
    return g;
  }

  const scholarDoll = buildScholarHero();
  const heroPop = popup(null, null, { node: scholarDoll, height: 3.0, x: HERO_START[0], z: HERO_START[1], scale: 1.08, sway: 0.15, order: 2.9 });
  H.setHero(heroPop, { stride: scholarDoll.userData.stride, step: 1.05 });

  // 下下签专属：跟着主角头顶下雨的立体多层剪纸小乌云（平时隐藏，抽中下下签立刻飘落头顶！）
  {
    const cloudGrp = new T.Group();
    const cloudBack = makeCard(P2.shape.mound(rnd, { w: 3.1, h: 1.45, lobes: 5, depth: 0.24 }), {
      paper: H.paper, thickness: 0.07, edgeWidth: 0.05, back: 'mirror', seed: 912, folds: [], pxPerUnit: 56,
      paint: (P) => {
        P.gradient('#536478', '#2e3a4a', 0.5);
        P.marks('dot', { color: '#1b2430', alpha: 0.35, size: 0.04 });
        P.innerShade('#17202b', { alpha: 0.45, blurPx: 5 });
      },
    });
    const cloudFront = makeCard(P2.shape.mound(rnd, { w: 2.35, h: 1.15, lobes: 4, depth: 0.22 }), {
      paper: H.paper, thickness: 0.06, edgeWidth: 0.04, back: 'mirror', seed: 913, folds: [], pxPerUnit: 56,
      paint: (P) => {
        P.gradient('#6c8096', '#3d4c5e', 0.5);
        P.innerShade('#1e2936', { alpha: 0.4, blurPx: 4 });
      },
    });
    cloudFront.position.set(0.28, -0.1, 0.26);
    const boltPts = [[0.08, 0.45], [-0.26, 0.02], [0.02, 0.02], [-0.18, -0.52], [0.28, 0.08], [0.0, 0.08]];
    const boltShape = new T.Shape(boltPts.map(([x, y]) => new T.Vector2(x, y)));
    const boltMesh = new T.Mesh(new T.ShapeGeometry(boltShape), new T.MeshBasicMaterial({ color: '#ffe066', side: T.DoubleSide }));
    boltMesh.position.set(0.05, -0.25, 0.36);
    boltMesh.visible = false;
    cloudGrp.add(cloudBack, cloudFront, boltMesh);
    cloudGrp.visible = false;
    H.scene.add(cloudGrp);

    let boltFlashT = 0;
    startHeroRainFn = (sec = 7.0) => {
      heroRainTimer = sec;
      boltFlashT = 0.48;
      cloudGrp.visible = true;
      cloudGrp.scale.setScalar(0.15);
    };
    clearHeroRainFn = () => {
      heroRainTimer = 0;
      cloudGrp.visible = false;
    };

    STEP_ANIMATORS.push((t, dt) => {
      const hp = window.__papercraft?.heroPos;
      if (heroRainTimer > 0 && hp) {
        heroRainTimer = Math.max(0, heroRainTimer - dt);
        cloudGrp.visible = true;
        const targetSc = heroRainTimer < 0.65 ? Math.max(0.05, heroRainTimer / 0.65) : 1.0;
        const curSc = cloudGrp.scale.x + (targetSc - cloudGrp.scale.x) * (1 - Math.exp(-dt * 10));
        cloudGrp.scale.setScalar(curSc);
        cloudGrp.position.set(hp.x, hp.y + 4.35 + Math.sin(t * 3.6) * 0.14, hp.z);
        cloudGrp.rotation.y = Math.sin(t * 1.4) * 0.12;
        if (boltFlashT > 0) {
          boltFlashT = Math.max(0, boltFlashT - dt);
          boltMesh.visible = Math.floor(boltFlashT * 22) % 2 === 0;
        } else {
          boltMesh.visible = false;
        }
        heroRainDropAccum += dt;
        if (heroRainDropAccum >= 0.042) {
          heroRainDropAccum = 0;
          spawnRainDrop(hp.x, hp.y + 4.2, hp.z);
          spawnRainDrop(hp.x, hp.y + 3.9, hp.z);
        }
        if (heroRainTimer === 0) cloudGrp.visible = false;
      } else if (cloudGrp.visible) {
        cloudGrp.visible = false;
      }
    });
  }

  // 点击地面漫步目的地涟漪环
  const walkRing = new T.Mesh(
    new T.RingGeometry(0.32, 0.56, 20),
    new T.MeshBasicMaterial({ color: C.cinnabar, transparent: true, opacity: 0, side: T.DoubleSide })
  );
  walkRing.rotation.x = -Math.PI / 2;
  walkRing.position.y = 0.06;
  H.scene.add(walkRing);

  // ---- 8. 庭院生态系统：落叶花瓣 + 金色尘粒 + 夜间萤火虫 + 炊烟茶气 + 游走橘猫 ----
  const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 2026, wind: [0.55, 0.2] });
  life.puffs({ at: STEAM_EMITTERS, perEmitter: 4, life: 4.6, rise: 0.42, size: [0.16, 0.34], colors: ['#faf2e4', '#ece0ca'], day: 1, night: 1 });
  life.fallers({ count: reducedMotion ? 6 : 22, colors: [C.ginkgo, C.apricot, '#f4dce0'], cut: 'leaf', size: [0.16, 0.26], fall: [0.45, 0.85], sway: 0.48, day: 1, night: 0.15 });
  life.motes({ count: reducedMotion ? 8 : 30, colors: ['#fff3cf', '#ffe29c'], size: [0.032, 0.056], speed: [0.15, 0.36], height: [0.4, 2.5], glow: 0.9, day: 1, night: 0.15 });
  life.flyers({
    count: reducedMotion ? 4 : 18, colors: ['#ffdf7d', '#ffbe4a', '#fff0b8'], size: 0.09, roam: 3.4, height: [0.45, 2.2], glow: 2.0,
    anchors: [[POND.x, POND.z], [BRIDGE_X, BRIDGE_Z], [0, -8], [-10, 4], [9, 6]], day: 0, night: 1,
  });
  life.cloudShadows?.({ count: 3, size: [5, 9], opacity: 0.05, speed: 0.14, day: 1, night: 0 });
  life.reset(H.target);
  H.onStep((t, dt) => life.update(dt, H.target));
  H.onRestart(() => life.reset(H.target));

  // ---- 9. 方向二核心：电影级特写运镜控制器 + 跨桥涉溪智能寻路 + 双击疾跑 ----
  let activeFocusId = null;     // null = 全景漫步；'lab'|'play'|'about'|'talk'|'random' = 特写模式
  let walkQueue = [];           // 跨桥/涉溪途经航点队列 [{ x, z }, ...]
  let pendingZoneId = null;     // 走过去到达后自动触发界面的目标建筑 ID
  let suppressAutoZoneId = null;// 刚关闭某建筑抽屉时抑制原地重复触发，走开后自动恢复
  let walkDash = false;         // 是否处于双击飞速疾跑状态
  let dashPuffAccum = 0;
  let stuckTimer = 0;
  let stuckBestDist = Infinity;
  let walkRingT = 0;
  let introClock = 0;
  let introDone = reducedMotion;

  // 精确计算拱桥东西两端接驳点与北溪汀步接驳点（确保小纸人永不卡水！）
  const brEndA = [BRIDGE_X + 4.35 * Math.sin(BRIDGE_YAW), BRIDGE_Z + 4.35 * Math.cos(BRIDGE_YAW)];
  const brEndB = [BRIDGE_X - 4.35 * Math.sin(BRIDGE_YAW), BRIDGE_Z - 4.35 * Math.cos(BRIDGE_YAW)];
  const BRIDGE_WEST = brEndA[0] < brEndB[0] ? brEndA : brEndB;
  const BRIDGE_EAST = brEndA[0] < brEndB[0] ? brEndB : brEndA;
  const STEP_WEST = [4.9, -5.45];
  const STEP_MID = [7.4, -5.25];
  const STEP_EAST = [9.8, -4.85];

  const getBankRegion = (x, z) => {
    if (x <= streamX(z) - 0.2) return 'WEST';
    return z < 0.6 ? 'EAST_NORTH' : 'EAST_SOUTH';
  };

  function buildRouteTo(tx, tz) {
    const pc = window.__papercraft;
    const fx = pc?.heroPos ? pc.heroPos.x : HERO_START[0];
    const fz = pc?.heroPos ? pc.heroPos.z : HERO_START[1];
    const fromR = getBankRegion(fx, fz);
    const toR = getBankRegion(tx, tz);
    const pts = [];
    if (fromR === toR) {
      pts.push([tx, tz]);
    } else if (fromR === 'WEST' && toR === 'EAST_NORTH') {
      pts.push(STEP_WEST, STEP_MID, STEP_EAST, [tx, tz]);
    } else if (fromR === 'EAST_NORTH' && toR === 'WEST') {
      pts.push(STEP_EAST, STEP_MID, STEP_WEST, [tx, tz]);
    } else if (fromR === 'WEST' && toR === 'EAST_SOUTH') {
      pts.push(BRIDGE_WEST, [BRIDGE_X, BRIDGE_Z], BRIDGE_EAST, [tx, tz]);
    } else if (fromR === 'EAST_SOUTH' && toR === 'WEST') {
      pts.push(BRIDGE_EAST, [BRIDGE_X, BRIDGE_Z], BRIDGE_WEST, [tx, tz]);
    } else if (fromR === 'EAST_NORTH' && toR === 'EAST_SOUTH') {
      pts.push(STEP_EAST, STEP_MID, STEP_WEST, [2.6, 0.4], BRIDGE_WEST, [BRIDGE_X, BRIDGE_Z], BRIDGE_EAST, [tx, tz]);
    } else if (fromR === 'EAST_SOUTH' && toR === 'EAST_NORTH') {
      pts.push(BRIDGE_EAST, [BRIDGE_X, BRIDGE_Z], BRIDGE_WEST, [2.6, 0.4], STEP_WEST, STEP_MID, STEP_EAST, [tx, tz]);
    }
    return pts.map(([x, z]) => ({ x: Math.max(-18.2, Math.min(18.2, x)), z: Math.max(-15.5, Math.min(11.2, z)) }));
  }

  function stopWalking() {
    walkQueue = [];
    pendingZoneId = null;
    walkDash = false;
    stuckTimer = 0;
    stuckBestDist = Infinity;
    window.__papercraft?.setSpeedMult?.(1);
    window.__papercraft?.steer(null);
  }

  function startWalkTo(tx, tz, { dash = false, targetZone = null, speedMult = null } = {}) {
    if (activeFocusId) clearFocus();
    walkQueue = buildRouteTo(tx, tz);
    pendingZoneId = targetZone;
    walkDash = Boolean(dash);
    stuckTimer = 0;
    stuckBestDist = Infinity;
    const mult = speedMult ?? (dash ? 5.4 : 1.38);
    window.__papercraft?.setSpeedMult?.(mult);
    walkRing.material.color.set(dash ? C.brass : C.cinnabar);
    walkRing.position.set(tx, 0.08, tz);
    walkRingT = 1.0;
    if (dash) {
      const hp = window.__papercraft?.heroPos;
      if (hp) {
        spawnPaperBurst([hp.x, hp.y + 0.7, hp.z], { count: 14, colors: [C.brass, '#fff3cf', C.cinnabar, C.cream], speed: 4.2, lift: 3.4, life: 0.65 });
      }
      if (piano.running) piano.chime([76, 83, 88]);
    }
  }

  function walkToZone(id, { dash = false, speedMult = null } = {}) {
    const z = ZONE_MAP.get(id);
    if (!z) { clearFocus(); return; }
    if (activeFocusId === id) {
      triggerZoneShowcase(id);
      return;
    }
    const [ex, ez] = z.entryPos || z.pos;
    const hp = window.__papercraft?.heroPos;
    const dist = hp ? Math.hypot(hp.x - ex, hp.z - ez) : 99;
    // 人已经站在该建筑门口 -> 直接触发特写与抽屉！
    if (dist <= 2.35) {
      stopWalking();
      focusZone(id);
      return;
    }
    // 如果本来就已经在走向同一建筑，再次点击立刻切换成「飞速疾跑」！
    const boost = dash || pendingZoneId === id;
    startWalkTo(ex, ez, { dash: boost, targetZone: id, speedMult: boost ? 5.4 : (speedMult ?? 1.55) });
  }

  const camState = {
    tx: 0, ty: 1.4, tz: -2.0,
    yaw: reducedMotion ? 0 : -11,
    pitch: reducedMotion ? (isPortrait ? 47 : 44) : 29,
    dist: reducedMotion ? (isPortrait ? 58 : 54) : (isPortrait ? 48 : 44),
  };
  let userDragYaw = 0, userDragPitch = 0;
  let pointerNX = 0, pointerNY = 0;

  H.setCameraController((t, dt, ctx) => {
    if (!introDone) {
      introClock += dt;
      if (introClock >= 1.95) {
        introDone = true;
        document.getElementById('paper-world-shell')?.classList.add('is-entered');
      }
    }

    // 决定镜头目标参数（全景随主角缓缓游移 vs 特写精准定焦并大幅左偏给右侧抽屉留出 100% 无遮挡舞台！）
    let goalTx, goalTy, goalTz, goalYaw, goalPitch, goalDist;
    if (activeFocusId && ZONE_MAP.has(activeFocusId)) {
      const z = ZONE_MAP.get(activeFocusId);
      const radYaw = (z.cam.yaw * Math.PI) / 180;
      // 桌面端将镜头目标右移 +5.0，使建筑与摇骰/纸飞机 100% 落在左侧无遮挡黄金舞台
      const rightShift = isPortrait ? 0 : 5.0;
      const forwardShift = isPortrait ? 3.2 : 0;
      goalTx = z.cam.target[0] + Math.cos(radYaw) * rightShift;
      goalTy = z.cam.target[1];
      goalTz = z.cam.target[2] - Math.sin(radYaw) * rightShift + forwardShift;
      goalYaw = z.cam.yaw + (reducedMotion ? 0 : Math.sin(t * 0.35) * 1.6 - pointerNX * 2.2);
      goalPitch = z.cam.pitch + (reducedMotion ? 0 : pointerNY * 1.2);
      goalDist = isPortrait ? z.cam.dist + 9 : z.cam.dist + 2.5;
    } else if (!introDone) {
      const u = Math.min(1, introClock / 1.85);
      const e = 1 - Math.pow(1 - u, 3);
      goalTx = 0; goalTy = 1.4; goalTz = -3.2;
      goalYaw = -11 + 11 * e;
      goalPitch = 29 + ((isPortrait ? 47 : 44) - 29) * e;
      goalDist = (isPortrait ? 48 : 46) + 10 * e;
    } else {
      const hp = window.__papercraft?.heroPos;
      const fx = hp ? Math.max(-6.5, Math.min(6.5, hp.x * 0.42)) : 0;
      const fz = hp ? Math.max(-7.0, Math.min(2.5, -3.2 + hp.z * 0.32)) : -3.2;
      goalTx = fx; goalTy = 1.4; goalTz = fz;
      const pYaw = (!isPortrait && !reducedMotion) ? -pointerNX * 3.8 : 0;
      const pPit = (!isPortrait && !reducedMotion) ? pointerNY * 2.0 : 0;
      goalYaw = userDragYaw + pYaw + Math.sin(t * 0.22) * 0.6;
      goalPitch = Math.max(35, Math.min(56, (isPortrait ? 47 : 44) + userDragPitch + pPit));
      goalDist = isPortrait ? 58 : 56;
    }

    const k = 1 - Math.exp(-dt * (activeFocusId ? 6.2 : 4.2));
    camState.tx += (goalTx - camState.tx) * k;
    camState.ty += (goalTy - camState.ty) * k;
    camState.tz += (goalTz - camState.tz) * k;
    camState.yaw += (goalYaw - camState.yaw) * k;
    camState.pitch += (goalPitch - camState.pitch) * k;
    camState.dist += (goalDist - camState.dist) * k;

    const ry = (camState.yaw * Math.PI) / 180;
    const rp = (camState.pitch * Math.PI) / 180;
    ctx.target.set(camState.tx, camState.ty, camState.tz);
    ctx.camera.position.set(
      camState.tx + Math.sin(ry) * Math.cos(rp) * camState.dist,
      camState.ty + Math.sin(rp) * camState.dist,
      camState.tz + Math.cos(ry) * Math.cos(rp) * camState.dist
    );
    ctx.camera.lookAt(ctx.target);

    // 精准微距对焦：特写时锁定建筑本体，漫步时锁定主角与庭院中心
    if (activeFocusId && ZONE_MAP.has(activeFocusId)) {
      const z = ZONE_MAP.get(activeFocusId);
      ctx.setFocus(z.cam.target[0], z.cam.target[1], z.cam.target[2]);
    } else {
      ctx.setFocus(camState.tx, camState.ty, camState.tz);
    }
    if (ctx.target.distanceTo(ctx.shadowAt) > 2.2) {
      ctx.shadowAt.copy(ctx.target);
      ctx.fitShadow(ctx.lights, ctx.shadowAt);
    }
  });

  // 启动引擎并优雅折起整个庭院！
  H.cue(0.08, () => H.setOpen(true));
  H.start();
  if (reducedMotion) document.getElementById('paper-world-shell')?.classList.add('is-entered');

  // ---- 10. 毛毡钢琴曲与四时段天光平滑切换 ----
  const PIANO_SCORE = {
    bpm: 62, beats: 4, seed: 37, gain: 0.3,
    bars: [
      { chord: [50, 57, 62, 66], bass: [[0, 38]], melody: [[1, 74], [2.5, 76], [3.5, 78]] },
      { chord: [47, 54, 59, 62], bass: [[0, 35]], melody: [[0.5, 74], [2, 71], [3, 69]] },
      { chord: [43, 50, 55, 59], bass: [[0, 31]], melody: [[1, 67], [2, 69], [3, 74]] },
      { chord: [45, 52, 57, 61], bass: [[0, 33]], melody: [[0.5, 76], [2, 74], [3.5, 69]] },
    ],
  };
  const piano = new FeltPianoPlayer(PIANO_SCORE);

  const MOOD_CYCLE = ['dawn', 'day', 'dusk', 'night'];
  const AUTO_CYCLE_SEC = 30;
  let currentMood = 'day';
  let moodFrom = 'day', moodTo = 'day', moodProg = 1, moodSpeed = 1.15;
  let autoCycleMood = true;
  let autoCycleClock = 0;
  const MOOD_NIGHT = { dawn: 0.25, day: 0, dusk: 0.65, night: 1.0 };
  const cycleBtn = document.getElementById('pdesk-mood-cycle');

  function setAutoCycleMood(on) {
    autoCycleMood = Boolean(on);
    autoCycleClock = 0;
    if (cycleBtn) {
      cycleBtn.classList.toggle('is-active', autoCycleMood);
      cycleBtn.setAttribute('aria-pressed', String(autoCycleMood));
    }
  }

  function setMood(nextMood, { auto = false } = {}) {
    if (!auto) autoCycleClock = 0;
    if (nextMood === moodTo) return;
    moodFrom = moodTo;
    moodTo = nextMood;
    currentMood = nextMood;
    moodProg = 0;
    moodSpeed = auto ? 0.34 : 1.15;
    document.querySelectorAll('[data-set-mood]').forEach((btn) => {
      const on = btn.dataset.setMood === nextMood;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    document.getElementById('paper-world-shell')?.classList.toggle('is-night', nextMood === 'night' || nextMood === 'dusk');
    if (!auto && piano.running) piano.chime(nextMood === 'night' ? [62, 66, 69, 74] : [69, 74, 78, 81]);
  }

  // ---- 11. 步进循环：四时 30s 自然轮转 + 琴声驱动全场轻摇 + 航点疾跑 + 粒子 ----
  let nearbyZoneId = null;
  const nearbyToast = document.getElementById('pdesk-nearby-toast');
  const nearbyLabel = document.getElementById('pdesk-nearby-label');

  H.onStep((t, dt) => {
    // 四时 30 秒自然轮转（可随时手动点击时段或开关 ↻ 轮转按钮）
    if (autoCycleMood && introDone) {
      autoCycleClock += dt;
      if (autoCycleClock >= AUTO_CYCLE_SEC) {
        autoCycleClock = 0;
        const idx = MOOD_CYCLE.indexOf(currentMood);
        const nextMood = MOOD_CYCLE[(idx + 1) % MOOD_CYCLE.length];
        setMood(nextMood, { auto: true });
      }
    }

    if (moodProg < 1) {
      moodProg = Math.min(1, moodProg + dt * moodSpeed);
      const e = moodProg * moodProg * (3 - 2 * moodProg);
      H.mixMood(moodFrom, moodTo, e);
      const nl = MOOD_NIGHT[moodFrom] + (MOOD_NIGHT[moodTo] - MOOD_NIGHT[moodFrom]) * e;
      life.setNight(nl);
      const poolAlpha = Math.max(0, (nl - 0.12) * 0.44);
      lanternPoolMat.opacity = poolAlpha;
      for (const pl of LANTERN_POOLS) pl.visible = poolAlpha > 0.005;
    }

    // 开启琴声时，全场建筑、主角与小狗跟随 62 BPM 琴声轻轻摇晃；关琴声时平滑归零保持原样！
    const targetGroove = piano.running ? 1 : 0;
    musicGroove += (targetGroove - musicGroove) * Math.min(1, dt * 3.0);
    if (musicGroove < 0.001) musicGroove = 0;
    if (musicGroove > 0) {
      musicBeatClock += dt * (PIANO_SCORE.bpm / 60) * Math.PI;
      for (const m of MUSIC_SWAY_TARGETS) {
        const s = Math.sin(musicBeatClock + m.phase);
        m.obj.rotation.z = s * m.amp * musicGroove;
        m.obj.scale.y = 1 + Math.abs(s) * m.squash * musicGroove;
      }
    } else {
      for (const m of MUSIC_SWAY_TARGETS) {
        if (m.obj.rotation.z !== 0) m.obj.rotation.z = 0;
        if (m.obj.scale.y !== 1) m.obj.scale.y = 1;
      }
    }

    // 航点漫步导航（自动跨桥涉溪，抵达目标建筑门口才展开界面！）
    const pc = window.__papercraft;
    const isSprinting = walkDash && walkQueue.length > 0;
    if (scholarDoll.userData.dashAura) {
      scholarDoll.userData.dashAura.visible = isSprinting;
      if (isSprinting) {
        scholarDoll.userData.trailL.rotation.z = Math.sin(t * 28) * 0.22;
        scholarDoll.userData.trailR.rotation.z = Math.cos(t * 28) * 0.22;
      }
    }

    if (walkQueue.length && pc?.heroPos) {
      const wp = walkQueue[0];
      const dx = wp.x - pc.heroPos.x;
      const dz = wp.z - pc.heroPos.z;
      const dist = Math.hypot(dx, dz);
      const isLast = walkQueue.length === 1;
      const arriveR = isLast ? (pendingZoneId ? 1.55 : 0.95) : 1.35;

      // 双击疾跑时的显著金朱色风痕与纸屑尾迹
      if (walkDash) {
        dashPuffAccum += dt;
        if (dashPuffAccum >= 0.026) {
          dashPuffAccum = 0;
          spawnDashPuff([pc.heroPos.x, pc.heroPos.y, pc.heroPos.z]);
        }
      }

      if (dist < arriveR) {
        walkQueue.shift();
        stuckTimer = 0;
        stuckBestDist = Infinity;
        if (!walkQueue.length) {
          const arrivedZone = pendingZoneId;
          stopWalking();
          if (arrivedZone) focusZone(arrivedZone);
        }
      } else {
        if (dist < stuckBestDist - 0.15) {
          stuckBestDist = dist;
          stuckTimer = 0;
        } else {
          stuckTimer += dt;
          if (stuckTimer > 0.85) {
            // 若被树桩或屋角微蹭卡住，平滑跳过或直接抵达
            if (!isLast) {
              walkQueue.shift();
              stuckTimer = 0;
              stuckBestDist = Infinity;
            } else {
              const arrivedZone = pendingZoneId;
              stopWalking();
              if (arrivedZone && dist < 3.6) focusZone(arrivedZone);
            }
          }
        }
        if (walkQueue.length) pc.steer(dx, dz);
      }
    }

    // 地面点击涟漪动画（含水面漾水花碧青涟漪）
    if (walkRingT > 0) {
      walkRingT = Math.max(0, walkRingT - dt * 1.35);
      const u = 1 - walkRingT;
      walkRing.scale.setScalar(0.5 + u * 2.4);
      walkRing.material.opacity = walkRingT * 0.88;
    } else {
      walkRing.material.opacity = 0;
    }

    // 靠近建筑感应：走出刚关闭的建筑门口后解除抑制；手动 WASD 走近新建筑门口时自动触发进入！
    if (pc?.heroPos && !activeFocusId) {
      if (suppressAutoZoneId) {
        const sz = ZONE_MAP.get(suppressAutoZoneId);
        const [ex, ez] = sz?.entryPos || sz?.pos || [0, 0];
        if (!sz || Math.hypot(pc.heroPos.x - ex, pc.heroPos.z - ez) > 3.9) {
          suppressAutoZoneId = null;
        }
      }

      let best = null, bestD = 5.4;
      for (const z of ZONES) {
        const [ex, ez] = z.entryPos || z.pos;
        const d = Math.hypot(pc.heroPos.x - ex, pc.heroPos.z - ez);
        if (d < bestD) { bestD = d; best = z; }
      }
      const nextId = best ? best.id : null;
      if (nextId !== nearbyZoneId) {
        nearbyZoneId = nextId;
        if (nearbyToast) {
          nearbyToast.hidden = !best;
          if (best && nearbyLabel) nearbyLabel.textContent = `走到「${best.label}」门口`;
        }
        if (best) best.onHover?.(true);
      }

      // 手动操控走到建筑门口（无自动寻路中且未处于刚关闭冷却）-> 自动开门！
      if (best && bestD < 2.25 && !walkQueue.length && !pendingZoneId && best.id !== suppressAutoZoneId) {
        focusZone(best.id);
      }
    } else if (nearbyZoneId && activeFocusId) {
      nearbyZoneId = null;
      if (nearbyToast) nearbyToast.hidden = true;
    }

    for (const fn of STEP_ANIMATORS) fn(t, dt);

    // Zero-GC InstancedMesh 粒子池更新（纸屑 / 彩带羽毛 / 爱心 / 雨滴）
    for (const pool of ALL_PARTICLE_POOLS) pool.update(dt);
  });

  // ---- 12. 轻量悬浮路牌（零回流缓存几何尺寸） + 帧同步节流射线拾取 ----
  const pinsLayer = document.getElementById('paper-pins-layer');
  const pinEls = new Map();
  const pinMeta = new Map();
  let lastPinTap = { id: null, time: 0 };
  if (pinsLayer) {
    for (const z of ZONES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `desk-pin desk-pin--${z.id === 'random' ? 'fortune' : 'core'} desk-pin--${z.tone}`;
      btn.dataset.zone = z.id;
      btn.innerHTML = `<span class="desk-pin__body"><strong class="desk-pin__title">${z.label}</strong><small class="desk-pin__sub">${z.sub}</small></span>`;
      btn.addEventListener('mouseenter', () => setHoverZone(z.id));
      btn.addEventListener('mouseleave', () => { if (hoveredZone === z.id) setHoverZone(null); });
      btn.addEventListener('click', () => {
        const now = performance.now();
        const isDbl = lastPinTap.id === z.id && (now - lastPinTap.time) < 380;
        lastPinTap = { id: z.id, time: now };
        walkToZone(z.id, { dash: isDbl, speedMult: isDbl ? 5.4 : 2.6 });
      });
      pinsLayer.appendChild(btn);
      pinEls.set(z.id, btn);
      pinMeta.set(z.id, { hw: 76, lastX: -9999, lastY: -9999 });
    }
  }

  // 缓存画布与路牌几何尺寸（仅在初始化和 resize 时读取一次，彻底根除每帧 getBoundingClientRect 与 offsetWidth 同步回流！）
  const canvasRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  let pinForceSync = true;
  function measureLayoutMetrics() {
    const r = H.renderer.domElement.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      canvasRect.left = r.left;
      canvasRect.top = r.top;
      canvasRect.width = r.width;
      canvasRect.height = r.height;
    }
    for (const z of ZONES) {
      const el = pinEls.get(z.id);
      const meta = pinMeta.get(z.id);
      if (el && meta) {
        const w = el.offsetWidth;
        if (w > 0) meta.hw = Math.max(54, w * 0.5 + 10);
      }
    }
    pinForceSync = true;
  }
  requestAnimationFrame(measureLayoutMetrics);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => measureLayoutMetrics());
    ro.observe(canvasHost);
  }

  let hoveredZone = null;
  function setHoverZone(id) {
    if (hoveredZone === id) return;
    const prev = hoveredZone;
    hoveredZone = id;
    if (prev && ZONE_MAP.has(prev)) ZONE_MAP.get(prev).onHover?.(false);
    if (id && ZONE_MAP.has(id)) ZONE_MAP.get(id).onHover?.(true);
    for (const z of ZONES) {
      const el = pinEls.get(z.id);
      if (el) el.classList.toggle('is-hovered', z.id === id);
    }
  }

  // ---- 无字动态剪纸小手光标（合并全局 pointermove，零布局读取） ----
  const shellEl = document.getElementById('paper-world-shell');
  const cursorEl = document.getElementById('pdesk-cursor');
  const useCustomCursor = Boolean(cursorEl && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
  let curState = 'idle';
  let curVisible = false;

  function setCursorVisual(state) {
    if (!useCustomCursor) return;
    if (curState !== state) {
      curState = state;
      cursorEl.dataset.state = state;
    }
  }

  const readerEl = document.getElementById('pdesk-reader');
  window.addEventListener('pointermove', (e) => {
    if (!isPortrait && !reducedMotion) {
      pointerNX = (e.clientX / Math.max(1, canvasRect.width)) * 2 - 1;
      pointerNY = (e.clientY / Math.max(1, canvasRect.height)) * 2 - 1;
    }
    if (!useCustomCursor || !shellEl) return;
    if (document.documentElement.dataset.viewMode === 'editorial' || readerEl?.open) {
      if (curVisible) { cursorEl.classList.remove('is-visible'); curVisible = false; }
      return;
    }
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (curVisible) { cursorEl.classList.remove('is-visible'); curVisible = false; }
      return;
    }
    cursorEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    if (!curVisible) { cursorEl.classList.add('is-visible'); curVisible = true; }

    if (e.target !== H.renderer.domElement) {
      const clickable = e.target?.closest?.('button, a, .desk-pin, [role="button"]');
      setCursorVisual(clickable ? 'interact' : 'idle');
    }
  }, { passive: true });

  if (useCustomCursor && shellEl) {
    shellEl.classList.add('has-custom-cursor');
    window.addEventListener('pointerdown', () => cursorEl.classList.add('is-down'), { passive: true });
    window.addEventListener('pointerup', () => cursorEl.classList.remove('is-down'), { passive: true });
    document.addEventListener('mouseleave', () => {
      if (curVisible) { cursorEl.classList.remove('is-visible'); curVisible = false; }
      curPointerNDC.active = false;
    });
  }

  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const _groundHit = new T.Vector3();
  const allPropMeshes = PROPS.flatMap((p) => p.meshes);
  const allZoneMeshes = ZONES.flatMap((z) => z.meshes);
  let dragStart = null;
  let lastCanvasTap = { time: 0, x: 0, y: 0, type: null, id: null };
  let hoverClientX = -1, hoverClientY = -1, hoverDirty = false, hoverCheckAccum = 0;

  const setRayFromClient = (clientX, clientY) => {
    if (!canvasRect.width || !canvasRect.height) measureLayoutMetrics();
    if (!canvasRect.width || !canvasRect.height) return false;
    pointer.x = ((clientX - canvasRect.left) / canvasRect.width) * 2 - 1;
    pointer.y = -((clientY - canvasRect.top) / canvasRect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, H.camera);
    return true;
  };

  const pickGroundPt = (clientX, clientY) => {
    if (!setRayFromClient(clientX, clientY)) return null;
    return raycaster.ray.intersectPlane(groundPlane, _groundHit) ? _groundHit : null;
  };

  const pickProp = (clientX, clientY, rayReady = false) => {
    if (!rayReady && !setRayFromClient(clientX, clientY)) return null;
    const hits = raycaster.intersectObjects(allPropMeshes, false);
    for (const h of hits) {
      let vis = true;
      for (let o = h.object; o; o = o.parent) if (!o.visible) { vis = false; break; }
      if (vis) return h.object.userData.propId;
    }
    return null;
  };

  const pickZone = (clientX, clientY, rayReady = false) => {
    if (!rayReady && !setRayFromClient(clientX, clientY)) return null;
    const hits = raycaster.intersectObjects(allZoneMeshes, false);
    return hits.length ? hits[0].object.userData.zoneId : null;
  };

  // pointermove 仅记录坐标（0 次布局读取、0 次三角网格射线检测），由帧循环按 30Hz 合并拾取！
  H.renderer.domElement.addEventListener('pointermove', (e) => {
    if (canvasRect.width && canvasRect.height) {
      curPointerNDC.x = ((e.clientX - canvasRect.left) / canvasRect.width) * 2 - 1;
      curPointerNDC.y = -((e.clientY - canvasRect.top) / canvasRect.height) * 2 + 1;
      curPointerNDC.active = true;
    }

    if (dragStart && e.buttons === 1) {
      userDragYaw = Math.max(-18, Math.min(18, userDragYaw - e.movementX * 0.14));
      userDragPitch = Math.max(-8, Math.min(10, userDragPitch + e.movementY * 0.1));
      setCursorVisual('drag');
      hoverDirty = false;
      return;
    }

    hoverClientX = e.clientX;
    hoverClientY = e.clientY;
    hoverDirty = true;
  }, { passive: true });

  function updateCanvasHover() {
    hoverDirty = false;
    if (!curPointerNDC.active || !setRayFromClient(hoverClientX, hoverClientY)) return;
    const pid = pickProp(hoverClientX, hoverClientY, true);
    if (pid) {
      setHoverZone(null);
      setCursorVisual('interact');
      return;
    }
    const zid = pickZone(hoverClientX, hoverClientY, true);
    setHoverZone(zid);
    if (zid) {
      setCursorVisual('interact');
      return;
    }
    if (activeFocusId) {
      setCursorVisual('idle');
      return;
    }
    const gp = raycaster.ray.intersectPlane(groundPlane, _groundHit) ? _groundHit : null;
    if (gp && inWater(gp.x, gp.z) && !onSteppingStones(gp.x, gp.z)) {
      setCursorVisual('water');
    } else {
      setCursorVisual('idle');
    }
  }

  H.renderer.domElement.addEventListener('pointerleave', () => {
    curPointerNDC.active = false;
  });

  H.renderer.domElement.addEventListener('pointerdown', (e) => {
    dragStart = { x: e.clientX, y: e.clientY };
  });

  H.renderer.domElement.addEventListener('pointerup', (e) => {
    if (!dragStart) return;
    const moved = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
    dragStart = null;
    if (moved >= 7) return;

    const now = performance.now();
    if (!setRayFromClient(e.clientX, e.clientY)) return;

    // 1. 优先响应趣味道具直点（复用同一条射线，零重复布局读取）
    const propId = pickProp(e.clientX, e.clientY, true);
    if (propId && PROP_MAP.has(propId)) {
      PROP_MAP.get(propId).onTrigger?.();
      lastCanvasTap = { time: now, x: e.clientX, y: e.clientY, type: 'prop', id: propId };
      return;
    }

    // 2. 点击建筑：人走过去才触发界面；双击（或走途中再点）直接飞速疾跑前往！
    const hitId = pickZone(e.clientX, e.clientY, true);
    if (hitId) {
      const isDbl = lastCanvasTap.type === 'zone' && lastCanvasTap.id === hitId && (now - lastCanvasTap.time) < 380;
      lastCanvasTap = { time: now, x: e.clientX, y: e.clientY, type: 'zone', id: hitId };
      walkToZone(hitId, { dash: isDbl });
      return;
    }

    // 3. 特写模式下点击左侧空地：优雅退回全景
    if (activeFocusId) {
      clearFocus();
      return;
    }

    // 4. 全景模式下：点水面漾起水花涟漪；单击陆地轻快漫步，双击陆地轻功疾跑！
    const pt = raycaster.ray.intersectPlane(groundPlane, _groundHit) ? _groundHit : null;
    if (pt) {
      if (inWater(pt.x, pt.z) && !onSteppingStones(pt.x, pt.z)) {
        walkRing.material.color.set(C.foam);
        walkRing.position.set(pt.x, 0.08, pt.z);
        walkRingT = 1.0;
        spawnPaperBurst([pt.x, 0.35, pt.z], { count: 6, colors: [C.foam, C.stream, '#cdeae5'], speed: 1.8, lift: 2.2, life: 0.72 });
      } else {
        const isDbl = lastCanvasTap.type === 'ground'
          && (now - lastCanvasTap.time) < 380
          && Math.hypot(e.clientX - lastCanvasTap.x, e.clientY - lastCanvasTap.y) < 32;
        lastCanvasTap = { time: now, x: e.clientX, y: e.clientY, type: 'ground', id: null };
        const gx = Math.max(-18, Math.min(18, pt.x));
        const gz = Math.max(-15, Math.min(11, pt.z));
        startWalkTo(gx, gz, { dash: isDbl, targetZone: null });
      }
    }
  });

  // 手动按 WASD / 方向键时立刻让位给手动操控（按住 Shift 可手动疾跑）；按 Space/Enter 进入附近地标
  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      stopWalking();
      if (e.shiftKey) window.__papercraft?.setSpeedMult?.(2.4);
      if (activeFocusId) clearFocus();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!walkQueue.length) window.__papercraft?.setSpeedMult?.(2.4);
    } else if ((e.code === 'Space' || e.code === 'Enter') && nearbyZoneId && !activeFocusId) {
      e.preventDefault();
      focusZone(nearbyZoneId);
    } else if (e.code === 'Escape' && activeFocusId) {
      clearFocus();
    }
  });
  window.addEventListener('keyup', (e) => {
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !walkDash) {
      window.__papercraft?.setSpeedMult?.(1);
    }
  });

  const projV = new T.Vector3();
  function syncPinPositions(force = false) {
    if (!pinsLayer || document.documentElement.dataset.viewMode === 'editorial') return;
    if (activeFocusId && !force && !pinForceSync) return; // 特写模式下路牌已隐藏，无需每帧重写 DOM transform
    if (!canvasRect.width || !canvasRect.height) return;
    for (const z of ZONES) {
      const el = pinEls.get(z.id);
      const meta = pinMeta.get(z.id);
      if (!el || !meta) continue;
      projV.copy(z.anchor).project(H.camera);
      const hw = meta.hw;
      const sx = Math.max(hw, Math.min(canvasRect.width - hw, (projV.x * 0.5 + 0.5) * canvasRect.width + canvasRect.left));
      const sy = Math.max(82, Math.min(canvasRect.height - 96, (-projV.y * 0.5 + 0.5) * canvasRect.height + canvasRect.top));
      if (force || pinForceSync || Math.abs(sx - meta.lastX) >= 0.1 || Math.abs(sy - meta.lastY) >= 0.1) {
        meta.lastX = sx;
        meta.lastY = sy;
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }
    pinForceSync = false;
  }
  H.onStep((_t, dt) => {
    syncPinPositions(false);
    if (hoverDirty) {
      hoverCheckAccum += dt;
      if (hoverCheckAccum >= 0.032) {
        hoverCheckAccum = 0;
        updateCanvasHover();
      }
    }
  });
  window.addEventListener('resize', () => requestAnimationFrame(() => { measureLayoutMetrics(); syncPinPositions(true); }));

  // ---- 13. 两拍式无遮挡特写聚焦（镜头先到位演完 3D 招牌动画 -> 右侧折页再优雅滑出！） ----
  let focusAnimTimer = null;
  let focusDrawerTimer = null;

  function triggerZoneShowcase(id) {
    if (id === 'play') {
      const val = rollRedDieFn ? rollRedDieFn() : 6;
      window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: `🎲 亭前红骰落地 · 掷出 ${val} 点！`, die: val } }));
      return;
    }
    if (id === 'talk') {
      launchAirplaneFn?.();
      window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: '✈️ 纸飞机起飞，绕庭院盘旋一周！' } }));
      return;
    }
    if (id === 'random') {
      const combo = shakeFortuneFn?.();
      window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: combo?.toast || '✦ 竹林签筒摇响 · 好签弹出！' } }));
      return;
    }
    ZONE_MAP.get(id)?.onActivate?.();
  }

  function focusZone(id) {
    if (!ZONE_MAP.has(id)) {
      clearFocus();
      return;
    }
    if (focusAnimTimer) { clearTimeout(focusAnimTimer); focusAnimTimer = null; }
    if (focusDrawerTimer) { clearTimeout(focusDrawerTimer); focusDrawerTimer = null; }

    stopWalking();
    activeFocusId = id;
    document.getElementById('paper-world-shell')?.classList.add('is-focused');
    if (piano.running) piano.chime([69, 73, 76, 81]);

    // 第 1 拍（0ms）：先收起旧抽屉并高亮导航坞，让出 100% 完整 3D 舞台给特写运镜！
    window.dispatchEvent(new CustomEvent('booe:desk-focus', { detail: { zone: id, phase: 'approach' } }));

    // 镜头推近同时紧凑衔接 3D 机关与右侧折页滑出（左 64% 舞台完全无遮挡，告别 1.08s 干等延迟！）
    const showDelay = reducedMotion ? 20 : 120;
    const hasHeroToy = (id === 'play' || id === 'talk' || id === 'random');
    const drawerDelay = reducedMotion ? 40 : (hasHeroToy ? 220 : 150);

    focusAnimTimer = setTimeout(() => {
      if (activeFocusId !== id) return;
      triggerZoneShowcase(id);
    }, showDelay);

    // 第 3 拍（动画高潮落定后）：右侧轻折页抽屉丝滑展开，左侧继续清晰欣赏 3D 建筑
    focusDrawerTimer = setTimeout(() => {
      if (activeFocusId !== id) return;
      window.dispatchEvent(new CustomEvent('booe:desk-focus', { detail: { zone: id, phase: 'open' } }));
    }, drawerDelay);
  }

  function clearFocus() {
    if (focusAnimTimer) { clearTimeout(focusAnimTimer); focusAnimTimer = null; }
    if (focusDrawerTimer) { clearTimeout(focusDrawerTimer); focusDrawerTimer = null; }
    if (!activeFocusId) return;
    suppressAutoZoneId = activeFocusId;
    activeFocusId = null;
    pinForceSync = true;
    document.getElementById('paper-world-shell')?.classList.remove('is-focused');
    window.dispatchEvent(new CustomEvent('booe:desk-focus', { detail: { zone: null, phase: 'close' } }));
  }

  // 绑定顶栏时段按钮、四时轮转开关与附近提示条按钮
  document.querySelectorAll('[data-set-mood]').forEach((btn) => {
    btn.addEventListener('click', () => setMood(btn.dataset.setMood, { auto: false }));
  });
  cycleBtn?.addEventListener('click', () => {
    setAutoCycleMood(!autoCycleMood);
    window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: autoCycleMood ? '☀️ 四时 30 秒自然轮转已开启' : '⏸️ 四时轮转已暂停，保持当前天光' } }));
  });
  document.getElementById('pdesk-nearby-enter')?.addEventListener('click', () => {
    if (nearbyZoneId) focusZone(nearbyZoneId);
  });

  const musicBtn = document.getElementById('pdesk-music-btn');
  async function toggleMusic() {
    if (!piano.running) {
      if (musicBtn) { musicBtn.setAttribute('aria-pressed', 'true'); musicBtn.textContent = '♪ 奏乐中'; }
      await piano.start();
    } else {
      piano.stop();
      if (musicBtn) { musicBtn.setAttribute('aria-pressed', 'false'); musicBtn.textContent = '♪ 琴声'; }
    }
  }
  musicBtn?.addEventListener('click', toggleMusic);

  // 暴露接口给 desk-ui.js 与验收脚本
  window.__booeDesk = {
    walkToZone,
    focusZone,
    clearFocus,
    setMood,
    setAutoCycleMood,
    toggleMusic,
    rollDie: () => (rollRedDieFn ? rollRedDieFn() : 6),
    launchPlane: () => launchAirplaneFn?.(),
    shakeFortune: (forceIdx = null) => {
      const combo = shakeFortuneFn?.(forceIdx);
      if (combo?.toast) window.dispatchEvent(new CustomEvent('booe:stage-toast', { detail: { text: combo.toast } }));
      return combo;
    },
    triggerProp: (id) => PROP_MAP.get(id)?.onTrigger?.(),
    getState: () => ({
      activeFocusId,
      pendingZoneId,
      walkDash,
      walkQueueLen: walkQueue.length,
      cursorState: curState,
      currentMood,
      autoCycleMood,
      musicRunning: piano.running,
      musicGroove: +musicGroove.toFixed(2),
      heroRainTimer: +heroRainTimer.toFixed(2),
    }),
    setRenderSuspended(on) {
      window.__papercraft?.setPaused?.(Boolean(on));
      if (!on) requestAnimationFrame(() => { measureLayoutMetrics(); syncPinPositions(true); });
    },
    pause() {
      if (piano.running) toggleMusic();
      window.__papercraft?.setPaused?.(true);
    },
    resume() {
      window.__papercraft?.setPaused?.(false);
      window.__papercraft?.resume();
      requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); measureLayoutMetrics(); syncPinPositions(true); });
    },
    replayIntro() {
      clearFocus();
      stopWalking();
      introClock = 0;
      introDone = false;
      window.__papercraft?.setOpen(false);
      setTimeout(() => window.__papercraft?.setOpen(true), 420);
    },
  };
}
