import * as THREE from 'three';
import {
  createInvoluteGear,
  createEscapeWheel,
  createBalanceWheelAssembly,
  createPalletFork,
  createRatchetWheel,
  createBalusterPillar,
  createSlottedScrew,
  createFiligreePlanetArm
} from './gears.js';
import {
  createBrushedBrassMaps,
  createWalnutWoodMaps,
  createHorizonDialMaps,
  createEclipticBandMaps,
  createMakerPlaqueTexture,
  createMoonPhaseDialTexture,
  createPlanetTextures
} from './textures.js';
import {
  createSunSurfaceMaterial,
  createSunCoronaMaterial,
  createEarthShaderMaterial,
  createAtmosphereShellMaterial
} from './shaders.js';

export const SUN_CENTER_Y = 4.18;

// 辅助函数：将交互部件信息绑定到整个子树，方便 Raycaster 精准拾取
function tagInspectable(obj, info) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.userData.partInfo = info;
    }
  });
}

// 辅助函数：注册可爆炸拆解图层
function registerExplodable(list, obj, offsetVec, rotOffset = null) {
  obj.userData.basePos = obj.position.clone();
  obj.userData.baseRot = obj.rotation.clone();
  obj.userData.explodeOffset = offsetVec;
  obj.userData.explodeRot = rotOffset;
  list.push(obj);
}

// 计算两啮合外齿轮的精确中心坐标与啮合相位
function meshedPos(cx, cz, z1, z2, mod, angleRad) {
  const dist = (mod * (z1 + z2)) / 2;
  return {
    x: cx + Math.cos(angleRad) * dist,
    z: cz + Math.sin(angleRad) * dist,
    ratio: -z1 / z2,
    phase: angleRad * (1 + z1 / z2) + Math.PI / z2
  };
}

export function buildGrandOrrery() {
  const root = new THREE.Group();
  const explodables = [];
  const animatedGears = []; // { mesh, ratio, basePhase, axis }
  const planetOrbits = [];  // { group, speed, baseAngle, spinMesh, spinSpeed, extra }
  const xrayTargets = [];   // 保存原材质以支持 X-Ray 透视剖面模式

  // ==================== 1. PBR 物理材质库 ====================
  const brassLinear = createBrushedBrassMaps({
    baseHex: '#d4a95a',
    darkHex: '#8d6428',
    lightHex: '#f1d79e',
    radial: false,
    seed: 101
  });
  const brassRadial = createBrushedBrassMaps({
    baseHex: '#cfa152',
    darkHex: '#855d24',
    lightHex: '#efd192',
    radial: true,
    seed: 202
  });
  const genevaMaps = createBrushedBrassMaps({
    baseHex: '#cbb489',
    darkHex: '#8d7956',
    lightHex: '#ece0c4',
    genevaStripes: true,
    seed: 303
  });
  const bronzeMaps = createBrushedBrassMaps({
    baseHex: '#8b6434',
    darkHex: '#4f3618',
    lightHex: '#b88b4f',
    radial: false,
    seed: 404
  });
  const walnutMaps = createWalnutWoodMaps();
  const horizonMaps = createHorizonDialMaps();
  const eclipticMaps = createEclipticBandMaps();
  const plaqueTex = createMakerPlaqueTexture();
  const moonDialTex = createMoonPhaseDialTexture();
  const planetTex = createPlanetTextures();

  const mats = {
    brassPolished: new THREE.MeshStandardMaterial({
      color: 0xe6c173,
      map: brassLinear.map,
      roughnessMap: brassLinear.roughnessMap,
      bumpMap: brassLinear.bumpMap,
      bumpScale: 0.008,
      metalness: 0.94,
      roughness: 0.24
    }),
    brassGear: new THREE.MeshStandardMaterial({
      color: 0xdcb261,
      map: brassRadial.map,
      roughnessMap: brassRadial.roughnessMap,
      bumpMap: brassRadial.bumpMap,
      bumpScale: 0.012,
      metalness: 0.93,
      roughness: 0.28
    }),
    roseGold: new THREE.MeshStandardMaterial({
      color: 0xd98f64,
      map: brassRadial.map,
      roughnessMap: brassRadial.roughnessMap,
      metalness: 0.94,
      roughness: 0.23
    }),
    genevaBridge: new THREE.MeshStandardMaterial({
      color: 0xd9cca9,
      map: genevaMaps.map,
      roughnessMap: genevaMaps.roughnessMap,
      bumpMap: genevaMaps.bumpMap,
      bumpScale: 0.015,
      metalness: 0.9,
      roughness: 0.26
    }),
    agedBronze: new THREE.MeshStandardMaterial({
      color: 0x99703c,
      map: bronzeMaps.map,
      roughnessMap: bronzeMaps.roughnessMap,
      bumpMap: bronzeMaps.bumpMap,
      bumpScale: 0.014,
      metalness: 0.88,
      roughness: 0.36
    }),
    bluedSteel: new THREE.MeshStandardMaterial({
      color: 0x22498a,
      metalness: 0.92,
      roughness: 0.18
    }),
    polishedSteel: new THREE.MeshStandardMaterial({
      color: 0xdce2ea,
      metalness: 0.96,
      roughness: 0.16
    }),
    rubyJewel: new THREE.MeshPhysicalMaterial({
      color: 0xc21438,
      emissive: 0x3b0411,
      emissiveIntensity: 0.45,
      metalness: 0.05,
      roughness: 0.08,
      transmission: 0.42,
      ior: 1.77,
      thickness: 0.25,
      clearcoat: 1.0
    }),
    walnut: new THREE.MeshStandardMaterial({
      map: walnutMaps.map,
      roughnessMap: walnutMaps.roughnessMap,
      bumpMap: walnutMaps.bumpMap,
      bumpScale: 0.018,
      metalness: 0.04,
      roughness: 0.34
    }),
    obsidian: new THREE.MeshPhysicalMaterial({
      color: 0x131110,
      metalness: 0.12,
      roughness: 0.14,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12
    }),
    horizonDial: new THREE.MeshStandardMaterial({
      map: horizonMaps.map,
      bumpMap: horizonMaps.bumpMap,
      bumpScale: 0.024,
      roughnessMap: horizonMaps.roughnessMap,
      metalness: 0.48,
      roughness: 0.34,
      emissive: 0x1c140a,
      emissiveIntensity: 0.22
    }),
    eclipticBand: new THREE.MeshStandardMaterial({
      map: eclipticMaps.map,
      bumpMap: eclipticMaps.bumpMap,
      bumpScale: 0.018,
      metalness: 0.82,
      roughness: 0.3,
      side: THREE.DoubleSide
    }),
    // 博物馆级 AR 增透蓝宝石水晶玻璃：极高通透度 + 精致曲面反射与边缘折射轮廓，绝不发白遮挡内部机芯
    sapphireGlass: new THREE.MeshPhysicalMaterial({
      color: 0xdce8f8,
      metalness: 0.04,
      roughness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 0.82,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.FrontSide
    }),
    plaque: new THREE.MeshStandardMaterial({
      map: plaqueTex,
      metalness: 0.84,
      roughness: 0.28
    })
  };

  // X-Ray 蓝图剖析替换材质
  const xrayMetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x6cb8ff,
    emissive: 0x164278,
    emissiveIntensity: 0.55,
    metalness: 0.2,
    roughness: 0.25,
    transparent: true,
    opacity: 0.28,
    wireframe: false,
    depthWrite: false
  });
  const xrayWireMat = new THREE.MeshBasicMaterial({
    color: 0x8fd4ff,
    wireframe: true,
    transparent: true,
    opacity: 0.32
  });

  // ==================== 2. 无缝暗黑胡桃木/绒面展台桌面 (Atelier Pedestal Table) ====================
  // 使用径向渐变暗色绒木桌面 + 外缘自然融入暗背景，彻底消除条状木纹拉伸和生硬地平线！
  const deskCanvas = document.createElement('canvas');
  deskCanvas.width = 512;
  deskCanvas.height = 512;
  const dCtx = deskCanvas.getContext('2d');
  const dGrad = dCtx.createRadialGradient(256, 256, 30, 256, 256, 256);
  dGrad.addColorStop(0.0, '#2a1f18');
  dGrad.addColorStop(0.38, '#1b1410');
  dGrad.addColorStop(0.72, '#100d0b');
  dGrad.addColorStop(1.0, '#090807');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 512, 512);
  // 细腻同心微绒纹理
  for (let i = 0; i < 160; i++) {
    const r = 18 + (i / 160) * 230;
    dCtx.strokeStyle = i % 2 === 0 ? 'rgba(218,179,108,0.022)' : 'rgba(0,0,0,0.05)';
    dCtx.lineWidth = 1.2;
    dCtx.beginPath();
    dCtx.arc(256, 256, r, 0, Math.PI * 2);
    dCtx.stroke();
  }
  const deskTex = new THREE.CanvasTexture(deskCanvas);
  deskTex.colorSpace = THREE.SRGBColorSpace;

  const deskAlphaCanvas = document.createElement('canvas');
  deskAlphaCanvas.width = 256;
  deskAlphaCanvas.height = 256;
  const daCtx = deskAlphaCanvas.getContext('2d');
  const daGrad = daCtx.createRadialGradient(128, 128, 42, 128, 128, 126);
  daGrad.addColorStop(0.0, '#ffffff');
  daGrad.addColorStop(0.62, '#ffffff');
  daGrad.addColorStop(0.88, '#555555');
  daGrad.addColorStop(1.0, '#000000');
  daCtx.fillStyle = daGrad;
  daCtx.fillRect(0, 0, 256, 256);
  const deskAlphaTex = new THREE.CanvasTexture(deskAlphaCanvas);

  const deskMat = new THREE.MeshStandardMaterial({
    map: deskTex,
    alphaMap: deskAlphaTex,
    transparent: true,
    metalness: 0.14,
    roughness: 0.72,
    envMapIntensity: 0.32
  });
  const desk = new THREE.Mesh(new THREE.CircleGeometry(14.5, 96), deskMat);
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = 0.0;
  desk.receiveShadow = true;
  root.add(desk);

  // 展台微嵌双道黄铜细圈装饰线
  const deskInlay = new THREE.Mesh(new THREE.TorusGeometry(4.32, 0.016, 12, 96), mats.agedBronze);
  deskInlay.rotation.x = Math.PI / 2;
  deskInlay.position.y = 0.008;
  root.add(deskInlay);

  const deskInlayOuter = new THREE.Mesh(new THREE.TorusGeometry(4.52, 0.009, 10, 96), mats.agedBronze);
  deskInlayOuter.rotation.x = Math.PI / 2;
  deskInlayOuter.position.y = 0.008;
  root.add(deskInlayOuter);

  // ==================== 3. TIER 0：胡桃木与黑曜石阶梯底座 ====================
  const plinthGroup = new THREE.Group();
  root.add(plinthGroup);

  // 4 枚精雕黄铜底脚
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const footPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.28, 0.0),
      new THREE.Vector2(0.36, 0.09),
      new THREE.Vector2(0.32, 0.18),
      new THREE.Vector2(0.22, 0.24),
      new THREE.Vector2(0.26, 0.28)
    ];
    const foot = new THREE.Mesh(new THREE.LatheGeometry(footPts, 24), mats.agedBronze);
    foot.position.set(Math.cos(a) * 3.18, 0.0, Math.sin(a) * 3.18);
    foot.castShadow = true;
    foot.receiveShadow = true;
    plinthGroup.add(foot);
  }

  // 底层车削胡桃木大底座 (LatheGeometry 精密线脚剖面)
  const plinthProfile = [
    new THREE.Vector2(0.0, 0.14),
    new THREE.Vector2(3.68, 0.14),
    new THREE.Vector2(3.74, 0.22),
    new THREE.Vector2(3.64, 0.34),
    new THREE.Vector2(3.48, 0.44),
    new THREE.Vector2(3.52, 0.56),
    new THREE.Vector2(3.30, 0.68),
    new THREE.Vector2(3.26, 0.92),
    new THREE.Vector2(3.12, 1.02),
    new THREE.Vector2(0.0, 1.02)
  ];
  const walnutPlinth = new THREE.Mesh(new THREE.LatheGeometry(plinthProfile, 64), mats.walnut);
  walnutPlinth.castShadow = true;
  walnutPlinth.receiveShadow = true;
  plinthGroup.add(walnutPlinth);

  // 底座黑曜石镜面内盘
  const obsidianTop = new THREE.Mesh(new THREE.CylinderGeometry(3.04, 3.08, 0.06, 64), mats.obsidian);
  obsidianTop.position.y = 1.03;
  obsidianTop.receiveShadow = true;
  plinthGroup.add(obsidianTop);

  // 3 道环绕黄铜包边线脚
  for (const [r, y, tube] of [
    [3.70, 0.20, 0.036],
    [3.50, 0.56, 0.028],
    [3.14, 1.02, 0.042]
  ]) {
    const trim = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 84), mats.brassPolished);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = y;
    trim.castShadow = true;
    plinthGroup.add(trim);
  }

  // 正面黄铜造办铭牌（含朱砂「止一」印）
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 0.54, 3.47);
  plaqueGroup.rotation.x = -0.22;
  const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.06), mats.brassPolished);
  plaqueFrame.castShadow = true;
  plaqueGroup.add(plaqueFrame);
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.45), mats.plaque);
  plaqueFace.position.z = 0.032;
  plaqueGroup.add(plaqueFace);
  plinthGroup.add(plaqueGroup);

  tagInspectable(plinthGroup, {
    title: '胡桃木黑曜石基座 · 造办铭牌',
    subtitle: 'PLINTH & MAKER PLAQUE',
    spec: '黑胡桃木大漆 · 黑曜石内盘 · 铜铸四足',
    desc: '阶梯车削基座承托全套天文机芯，底部嵌入铜铸调平四足，正面镶嵌「浑天 · 止一造办」鎏金铭牌与朱砂印记。'
  });
  registerExplodable(explodables, plinthGroup, new THREE.Vector3(0, -0.45, 0));

  // 右侧可转动黄铜发条上链摇柄 (Winding Crank)
  const winderGroup = new THREE.Group();
  winderGroup.position.set(3.32, 0.72, 0.45);
  winderGroup.rotation.y = -0.14;
  root.add(winderGroup);

  const winderCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 24), mats.agedBronze);
  winderCollar.rotation.z = Math.PI / 2;
  winderGroup.add(winderCollar);

  const winderCrankSpin = new THREE.Group();
  winderCrankSpin.position.x = 0.18;
  winderGroup.add(winderCrankSpin);

  const winderShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 16), mats.polishedSteel);
  winderShaft.rotation.z = Math.PI / 2;
  winderCrankSpin.add(winderShaft);

  // 外露小棘轮
  const sideRatchet = createRatchetWheel({ teeth: 24, radius: 0.22, thickness: 0.05, material: mats.brassGear });
  sideRatchet.rotation.z = Math.PI / 2;
  sideRatchet.position.x = 0.08;
  winderCrankSpin.add(sideRatchet);

  // S 形摇臂 + 胡桃木握柄
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.09), mats.brassPolished);
  crankArm.position.set(0.2, 0.22, 0);
  crankArm.castShadow = true;
  winderCrankSpin.add(crankArm);

  const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.28, 20), mats.walnut);
  crankKnob.rotation.z = Math.PI / 2;
  crankKnob.position.set(0.34, 0.45, 0);
  crankKnob.castShadow = true;
  winderCrankSpin.add(crankKnob);

  const crankCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), mats.brassPolished);
  crankCap.position.set(0.48, 0.45, 0);
  winderCrankSpin.add(crankCap);

  tagInspectable(winderGroup, {
    title: '发条上链摇柄 · 棘轮止逆组',
    subtitle: 'MAINSPRING WINDING CRANK',
    spec: '24 齿精钢棘轮 · 双向惯性调速联动',
    desc: '拖动底部时光刻度尺或点击「手动上链」按钮时，上链摇柄与内部主发条鼓同步联动，为整套天体轮系注入动力。'
  });
  registerExplodable(explodables, winderGroup, new THREE.Vector3(1.15, -0.25, 0.15));

  // ==================== 4. TIER 1：镂空瑞士制表级精密齿轮机芯层 ====================
  const movementGroup = new THREE.Group();
  root.add(movementGroup);

  // 下夹板（镂空花瓣形日内瓦条纹主夹板，y = 1.10）
  const mainplateShape = new THREE.Shape();
  mainplateShape.absarc(0, 0, 2.86, 0, Math.PI * 2, false);
  // 4 个优雅扇形视窗孔，透出下方黑曜石反射
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * 1.92, Math.sin(a) * 1.92, 0.42, 0, Math.PI * 2, true);
    mainplateShape.holes.push(h);
  }
  const mainplateGeo = new THREE.ExtrudeGeometry(mainplateShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 48
  });
  mainplateGeo.rotateX(-Math.PI / 2);
  const lowerPlate = new THREE.Mesh(mainplateGeo, mats.genevaBridge);
  lowerPlate.position.y = 1.07;
  lowerPlate.castShadow = true;
  lowerPlate.receiveShadow = true;
  movementGroup.add(lowerPlate);

  // 8 根车削黄铜支柱（支撑上环桥板）
  const pillarsGroup = new THREE.Group();
  movementGroup.add(pillarsGroup);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pillar = createBalusterPillar({
      height: 0.92,
      radius: 0.082,
      brassMat: mats.brassPolished,
      steelMat: mats.bluedSteel
    });
    pillar.position.set(Math.cos(a) * 2.66, 1.13, Math.sin(a) * 2.66);
    pillarsGroup.add(pillar);
  }

  // ---- 真·渐开线啮合轮系 A：中央同轴行星驱动塔（6 层嵌套齿轮 + 阶梯轴套） ----
  const gearTrainGroup = new THREE.Group();
  movementGroup.add(gearTrainGroup);

  const M = 0.044; // 统一齿轮模数，确保所有啮合齿轮齿距严格咬合！
  const centerStackSpecs = [
    { z: 48, y: 1.24, ratio: 1.0, spokes: 6, mat: mats.brassGear, name: '主动力中心大轮' },
    { z: 42, y: 1.38, ratio: -1.35, spokes: 6, mat: mats.agedBronze, name: '土星同轴传动轮' },
    { z: 36, y: 1.51, ratio: 1.95, spokes: 5, mat: mats.brassGear, name: '木星同轴传动轮' },
    { z: 30, y: 1.63, ratio: -2.85, spokes: 5, mat: mats.roseGold, name: '火星同轴传动轮' },
    { z: 24, y: 1.75, ratio: 4.15, spokes: 5, mat: mats.brassPolished, name: '地球恒星日齿轮' },
    { z: 18, y: 1.87, ratio: -6.4, spokes: 4, mat: mats.brassGear, name: '水金内圈高速轮' }
  ];

  // 中央精钢主心轴
  const centralAxle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 2.75, 28),
    mats.polishedSteel
  );
  centralAxle.position.y = 2.48;
  gearTrainGroup.add(centralAxle);

  for (const spec of centerStackSpecs) {
    const g = createInvoluteGear({
      teeth: spec.z,
      module: M,
      thickness: 0.075,
      spokes: spec.spokes,
      material: spec.mat,
      hubMaterial: mats.brassPolished,
      screwMaterial: mats.bluedSteel,
      rubyMaterial: mats.rubyJewel,
      withRuby: false,
      withScrews: spec.z >= 30
    });
    g.position.set(0, spec.y, 0);
    gearTrainGroup.add(g);
    animatedGears.push({ mesh: g, ratio: spec.ratio, basePhase: 0 });
  }

  // ---- 真·渐开线啮合轮系 B：左前主发条鼓与动力传动链 (严格 pitchR1 + pitchR2 中心距!) ----
  const g1Pos = meshedPos(0, 0, 48, 28, M, 2.38);
  const g1 = createInvoluteGear({
    teeth: 28,
    module: M,
    thickness: 0.08,
    spokes: 5,
    material: mats.roseGold,
    hubMaterial: mats.brassPolished,
    screwMaterial: mats.bluedSteel,
    rubyMaterial: mats.rubyJewel,
    withRuby: true
  });
  g1.position.set(g1Pos.x, 1.24, g1Pos.z);
  gearTrainGroup.add(g1);
  animatedGears.push({ mesh: g1, ratio: g1Pos.ratio, basePhase: g1Pos.phase });

  // 与 g1 同轴的二级小齿，驱动上方大发条棘轮鼓
  const g1Pinion = createInvoluteGear({
    teeth: 14,
    module: M,
    thickness: 0.09,
    spokes: 0,
    material: mats.polishedSteel,
    withScrews: false
  });
  g1Pinion.position.set(g1Pos.x, 1.44, g1Pos.z);
  gearTrainGroup.add(g1Pinion);
  animatedGears.push({ mesh: g1Pinion, ratio: g1Pos.ratio, basePhase: 0 });

  // 支柱轴贯穿 g1
  const g1Axle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.85, 16), mats.polishedSteel);
  g1Axle.position.set(g1Pos.x, 1.52, g1Pos.z);
  gearTrainGroup.add(g1Axle);

  // 主发条鼓大轮（与 g1Pinion 精准啮合！）
  const barrelPos = meshedPos(g1Pos.x, g1Pos.z, 14, 34, M, 3.65);
  const barrelGear = createInvoluteGear({
    teeth: 34,
    module: M,
    thickness: 0.14,
    spokes: 0,
    hubRatio: 0.45,
    material: mats.agedBronze,
    hubMaterial: mats.brassPolished,
    screwMaterial: mats.bluedSteel,
    withRuby: true,
    rubyMaterial: mats.rubyJewel
  });
  barrelGear.position.set(barrelPos.x, 1.44, barrelPos.z);
  gearTrainGroup.add(barrelGear);
  const barrelRatio = g1Pos.ratio * barrelPos.ratio;
  animatedGears.push({ mesh: barrelGear, ratio: barrelRatio, basePhase: barrelPos.phase });

  // 主发条鼓上方棘轮 + 烤蓝钢止逆爪
  const barrelRatchet = createRatchetWheel({
    teeth: 36,
    radius: 0.56,
    thickness: 0.065,
    material: mats.polishedSteel
  });
  barrelRatchet.position.set(barrelPos.x, 1.62, barrelPos.z);
  gearTrainGroup.add(barrelRatchet);
  animatedGears.push({ mesh: barrelRatchet, ratio: barrelRatio, basePhase: 0 });

  const barrelBridge = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.24), mats.genevaBridge);
  barrelBridge.position.set(barrelPos.x, 1.78, barrelPos.z);
  barrelBridge.rotation.y = 0.52;
  barrelBridge.castShadow = true;
  gearTrainGroup.add(barrelBridge);

  // ---- 真·渐开线啮合轮系 C：右侧二十四节气变速轮系（3 级阶梯传动） ----
  const r1Pos = meshedPos(0, 0, 36, 26, M, -0.32);
  const r1 = createInvoluteGear({
    teeth: 26,
    module: M,
    thickness: 0.08,
    spokes: 5,
    material: mats.brassPolished,
    hubMaterial: mats.agedBronze,
    screwMaterial: mats.bluedSteel,
    rubyMaterial: mats.rubyJewel,
    withRuby: true
  });
  r1.position.set(r1Pos.x, 1.51, r1Pos.z);
  gearTrainGroup.add(r1);
  const r1Ratio = 1.95 * r1Pos.ratio;
  animatedGears.push({ mesh: r1, ratio: r1Ratio, basePhase: r1Pos.phase });

  // 与 r1 同轴下轮
  const r1Sub = createInvoluteGear({
    teeth: 16,
    module: M,
    thickness: 0.085,
    spokes: 0,
    material: mats.roseGold,
    withScrews: false
  });
  r1Sub.position.set(r1Pos.x, 1.32, r1Pos.z);
  gearTrainGroup.add(r1Sub);
  animatedGears.push({ mesh: r1Sub, ratio: r1Ratio, basePhase: 0 });

  const r1Axle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.85, 16), mats.polishedSteel);
  r1Axle.position.set(r1Pos.x, 1.52, r1Pos.z);
  gearTrainGroup.add(r1Axle);

  // 二级右外轮（与 r1Sub 精准啮合！）
  const r2Pos = meshedPos(r1Pos.x, r1Pos.z, 16, 30, M, 0.72);
  const r2 = createInvoluteGear({
    teeth: 30,
    module: M,
    thickness: 0.08,
    spokes: 6,
    material: mats.brassGear,
    hubMaterial: mats.brassPolished,
    screwMaterial: mats.bluedSteel,
    rubyMaterial: mats.rubyJewel,
    withRuby: true
  });
  r2.position.set(r2Pos.x, 1.32, r2Pos.z);
  gearTrainGroup.add(r2);
  const r2Ratio = r1Ratio * r2Pos.ratio;
  animatedGears.push({ mesh: r2, ratio: r2Ratio, basePhase: r2Pos.phase });

  // 右后方高速差速副轮（与 r1 精准啮合！）
  const r3Pos = meshedPos(r1Pos.x, r1Pos.z, 26, 18, M, -1.35);
  const r3 = createInvoluteGear({
    teeth: 18,
    module: M,
    thickness: 0.075,
    spokes: 4,
    material: mats.roseGold,
    rubyMaterial: mats.rubyJewel,
    withRuby: true,
    withScrews: false
  });
  r3.position.set(r3Pos.x, 1.51, r3Pos.z);
  gearTrainGroup.add(r3);
  animatedGears.push({ mesh: r3, ratio: r1Ratio * r3Pos.ratio, basePhase: r3Pos.phase });

  // ---- 真·渐开线啮合轮系 D：左后青金石月相复杂功能副盘 ----
  const moonPos = meshedPos(0, 0, 42, 29, M, -2.25);
  const moonGear = createInvoluteGear({
    teeth: 29,
    module: M,
    thickness: 0.075,
    spokes: 5,
    material: mats.agedBronze,
    hubMaterial: mats.brassPolished,
    withRuby: false
  });
  moonGear.position.set(moonPos.x, 1.38, moonPos.z);
  gearTrainGroup.add(moonGear);
  const moonGearRatio = -1.35 * moonPos.ratio;
  animatedGears.push({ mesh: moonGear, ratio: moonGearRatio, basePhase: moonPos.phase });

  // 青金石双满月珐琅盘（与 29 齿朔望月齿轮同轴慢转）
  const moonDialMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.045, 42),
    new THREE.MeshStandardMaterial({
      map: moonDialTex,
      metalness: 0.35,
      roughness: 0.22
    })
  );
  moonDialMesh.position.set(moonPos.x, 1.72, moonPos.z);
  gearTrainGroup.add(moonDialMesh);
  animatedGears.push({ mesh: moonDialMesh, ratio: moonGearRatio * 0.5, basePhase: 0 });

  const moonBezel = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.032, 12, 42), mats.brassPolished);
  moonBezel.rotation.x = Math.PI / 2;
  moonBezel.position.set(moonPos.x, 1.75, moonPos.z);
  gearTrainGroup.add(moonBezel);

  // ---- 额外精密过轮（填满后方透视视野，360° 无死角机械密度） ----
  const b1Pos = meshedPos(0, 0, 30, 22, M, -1.18);
  const b1 = createInvoluteGear({
    teeth: 22,
    module: M,
    thickness: 0.075,
    spokes: 5,
    material: mats.brassPolished,
    rubyMaterial: mats.rubyJewel,
    withRuby: true,
    withScrews: false
  });
  b1.position.set(b1Pos.x, 1.63, b1Pos.z);
  gearTrainGroup.add(b1);
  animatedGears.push({ mesh: b1, ratio: -2.85 * b1Pos.ratio, basePhase: b1Pos.phase });

  const b2Pos = meshedPos(b1Pos.x, b1Pos.z, 22, 16, M, -1.95);
  const b2 = createInvoluteGear({
    teeth: 16,
    module: M,
    thickness: 0.07,
    spokes: 4,
    material: mats.agedBronze,
    rubyMaterial: mats.rubyJewel,
    withRuby: true,
    withScrews: false
  });
  b2.position.set(b2Pos.x, 1.63, b2Pos.z);
  gearTrainGroup.add(b2);
  animatedGears.push({ mesh: b2, ratio: -2.85 * b1Pos.ratio * b2Pos.ratio, basePhase: b2Pos.phase });

  tagInspectable(gearTrainGroup, {
    title: '渐开线多层同轴传动轮系',
    subtitle: 'INVOLUTE COAXIAL GEAR TRAIN',
    spec: '统一模数 m=0.044 · 30+ 啮合齿盘 · 红宝石轴承',
    desc: '中央 6 层同轴嵌套黄铜轮分别驱动六大行星公转，周围以精确节圆中心距啮合主发条鼓、29 齿青金石朔望月副盘与节气变速轮组。'
  });
  registerExplodable(explodables, gearTrainGroup, new THREE.Vector3(0, -0.1, 0));

  // ==================== 5. 正前方核心炫技部件：外露飞行陀飞轮与瑞士擒纵机构 ====================
  const tourbillonGroup = new THREE.Group();
  const tourbPos = meshedPos(0, 0, 48, 24, M, Math.PI / 2); // 精准置于正前方 +Z 轴！
  tourbillonGroup.position.set(tourbPos.x, 1.54, tourbPos.z);
  movementGroup.add(tourbillonGroup);

  // 底部啮合驱动大齿轮（直接咬合中央 48 齿主轮！）
  const tourbDriveGear = createInvoluteGear({
    teeth: 24,
    module: M,
    thickness: 0.075,
    spokes: 5,
    material: mats.brassPolished,
    hubMaterial: mats.roseGold,
    rubyMaterial: mats.rubyJewel,
    withRuby: true
  });
  tourbDriveGear.position.y = -0.30; // y = 1.24 与主轮完全同高咬合！
  tourbillonGroup.add(tourbDriveGear);
  animatedGears.push({ mesh: tourbDriveGear, ratio: tourbPos.ratio, basePhase: tourbPos.phase });

  // 陀飞轮旋转框架 (Tourbillon Carriage)
  const tourbillonCage = new THREE.Group();
  tourbillonGroup.add(tourbillonCage);

  const cageLowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.026, 12, 48), mats.polishedSteel);
  cageLowerRing.rotation.x = Math.PI / 2;
  cageLowerRing.position.y = -0.16;
  tourbillonCage.add(cageLowerRing);

  const cageUpperRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.024, 12, 48), mats.brassPolished);
  cageUpperRing.rotation.x = Math.PI / 2;
  cageUpperRing.position.y = 0.20;
  tourbillonCage.add(cageUpperRing);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 12), mats.polishedSteel);
    post.position.set(Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62);
    tourbillonCage.add(post);

    const sc = createSlottedScrew(0.028, 0.025, mats.bluedSteel);
    sc.position.set(Math.cos(a) * 0.62, 0.22, Math.sin(a) * 0.62);
    tourbillonCage.add(sc);
  }

  // 勾齿擒纵轮 (Club-Tooth Escape Wheel)
  const escapeWheel = createEscapeWheel({
    teeth: 15,
    radius: 0.34,
    thickness: 0.048,
    material: mats.roseGold,
    rubyMaterial: mats.rubyJewel
  });
  escapeWheel.position.set(-0.22, -0.05, 0.16);
  tourbillonCage.add(escapeWheel);

  // 瑞士马式擒纵叉 + 双红宝石瓦片
  const palletFork = createPalletFork({
    scale: 0.9,
    steelMat: mats.polishedSteel,
    rubyMat: mats.rubyJewel
  });
  palletFork.position.set(-0.08, -0.05, 0.02);
  tourbillonCage.add(palletFork);

  // 自由游丝摆轮 + 烤蓝钢阿基米德游丝
  const balanceAssembly = createBalanceWheelAssembly({
    radius: 0.52,
    brassMat: mats.brassPolished,
    goldMat: mats.roseGold,
    steelMat: mats.bluedSteel,
    rubyMat: mats.rubyJewel
  });
  balanceAssembly.position.y = 0.06;
  tourbillonCage.add(balanceAssembly);

  // 跨桥日内瓦条纹陀飞轮上表桥（配红宝石黄金套筒 + 烤蓝钢螺钉）
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.88, 0.14, 0),
    new THREE.Vector3(-0.46, 0.34, 0),
    new THREE.Vector3(0, 0.37, 0),
    new THREE.Vector3(0.46, 0.34, 0),
    new THREE.Vector3(0.88, 0.14, 0)
  ]);
  const tourbBridge = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 32, 0.045, 12, false),
    mats.genevaBridge
  );
  tourbBridge.scale.set(1, 0.68, 1.65);
  tourbBridge.castShadow = true;
  tourbillonGroup.add(tourbBridge);

  const centerChaton = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 24), mats.brassPolished);
  centerChaton.position.y = 0.28;
  tourbillonGroup.add(centerChaton);
  const centerRuby = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.11, 20), mats.rubyJewel);
  centerRuby.position.y = 0.285;
  tourbillonGroup.add(centerRuby);

  for (const sx of [-0.84, 0.84]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.36, 18), mats.brassPolished);
    foot.position.set(sx, -0.02, 0);
    tourbillonGroup.add(foot);
    const sc = createSlottedScrew(0.05, 0.035, mats.bluedSteel);
    sc.position.set(sx, 0.18, 0);
    tourbillonGroup.add(sc);
  }

  tagInspectable(tourbillonGroup, {
    title: '飞行陀飞轮与瑞士马式擒纵机构',
    subtitle: 'FLYING TOURBILLON & ESCAPEMENT',
    spec: '2.5Hz 自由摆轮 · 烤蓝钢阿基米德游丝 · 15 齿勾齿擒纵轮',
    desc: '置于正面黄金视窗的镂空陀飞轮笼架每 60 秒自转一周以抵消重力误差；内部 12 颗微调金螺丝摆轮带动烤蓝钢游丝呼吸伸缩，声学引擎与之逐拍同步。'
  });
  registerExplodable(explodables, tourbillonGroup, new THREE.Vector3(0, 0.22, 1.35));

  // ==================== 6. TIER 2：二十四节气与十二地支雕刻地平盘 ====================
  const horizonGroup = new THREE.Group();
  horizonGroup.position.y = 2.04;
  root.add(horizonGroup);

  // 镂空环形地平刻度盘（外径 3.08，内窗半径 1.62，透出下方齿轮与陀飞轮！）
  const horizonRingGeo = new THREE.RingGeometry(1.62, 3.06, 96, 1);
  // 修正 RingGeometry UV 使其与 2048×2048 圆形刻度盘纹理严格同心映射
  const posAttr = horizonRingGeo.attributes.position;
  const uvAttr = horizonRingGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    uvAttr.setXY(i, vx / 6.12 + 0.5, vy / 6.12 + 0.5);
  }
  horizonRingGeo.rotateX(-Math.PI / 2);

  const horizonFace = new THREE.Mesh(horizonRingGeo, mats.horizonDial);
  // 精准置于 deckBody 上倒角 (y = 0.058) 之上，彻底展现 2048px 雕刻二十四节气与十二地支盘面！
  horizonFace.position.y = 0.064;
  horizonFace.receiveShadow = true;
  horizonGroup.add(horizonFace);

  // 环盘实体黄铜厚托底
  const deckShape = new THREE.Shape();
  deckShape.absarc(0, 0, 3.12, 0, Math.PI * 2, false);
  const deckHole = new THREE.Path();
  deckHole.absarc(0, 0, 1.60, 0, Math.PI * 2, true);
  deckShape.holes.push(deckHole);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 72
  });
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.translate(0, -0.04, 0);
  const deckBody = new THREE.Mesh(deckGeo, mats.agedBronze);
  deckBody.castShadow = true;
  deckBody.receiveShadow = true;
  horizonGroup.add(deckBody);

  // 内外鎏金凸缘圈 + 12 颗地支烤蓝钢压圈螺钉
  const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(3.10, 0.055, 16, 96), mats.brassPolished);
  outerBezel.rotation.x = Math.PI / 2;
  outerBezel.position.y = 0.05;
  outerBezel.castShadow = true;
  horizonGroup.add(outerBezel);

  const innerBezel = new THREE.Mesh(new THREE.TorusGeometry(1.61, 0.042, 14, 72), mats.brassPolished);
  innerBezel.rotation.x = Math.PI / 2;
  innerBezel.position.y = 0.055;
  horizonGroup.add(innerBezel);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sc = createSlottedScrew(0.036, 0.028, mats.bluedSteel);
    sc.position.set(Math.cos(a) * 2.98, 0.072, Math.sin(a) * 2.98);
    horizonGroup.add(sc);
  }

  // 烤蓝钢二十四节气指针（绕中轴扫描刻度盘）
  const seasonPointerGroup = new THREE.Group();
  seasonPointerGroup.position.y = 0.095;
  horizonGroup.add(seasonPointerGroup);

  const pointerRing = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.018, 10, 48), mats.bluedSteel);
  pointerRing.rotation.x = Math.PI / 2;
  seasonPointerGroup.add(pointerRing);

  const pointerNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.92, 4), mats.bluedSteel);
  pointerNeedle.rotation.x = -Math.PI / 2;
  pointerNeedle.scale.set(1, 1, 0.25);
  pointerNeedle.position.set(0, 0.01, -2.14);
  seasonPointerGroup.add(pointerNeedle);

  const pointerRuby = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 12), mats.rubyJewel);
  pointerRuby.position.set(0, 0.03, -1.66);
  seasonPointerGroup.add(pointerRuby);

  tagInspectable(horizonGroup, {
    title: '二十四节气与十二地支地平盘',
    subtitle: 'HORIZON SOLAR-TERM & VERNIER DIAL',
    spec: '360° 游标刻度 · 二分二至朱砂点 · 烤蓝钢节气针',
    desc: '黑曜石漆面雕刻 360° 精密分度、中国传统二十四节气与十二地支，中空视窗直通下方机芯与飞行陀飞轮。'
  });
  registerExplodable(explodables, horizonGroup, new THREE.Vector3(0, 0.45, 0));

  // ==================== 7. TIER 3：东方浑天仪多轴鎏金星环组 ====================
  const armillaryGroup = new THREE.Group();
  armillaryGroup.position.y = SUN_CENTER_Y;
  root.add(armillaryGroup);

  // 4 根优雅 S 形卷草黄铜支架（连接地平盘与外子午环）
  const cradleGroup = new THREE.Group();
  cradleGroup.position.y = -SUN_CENTER_Y; // 以绝对高度放置方便与地平盘严丝合缝
  armillaryGroup.add(cradleGroup);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 2.58, 2.08, Math.sin(a) * 2.58),
      new THREE.Vector3(Math.cos(a) * 2.94, 2.72, Math.sin(a) * 2.94),
      new THREE.Vector3(Math.cos(a) * 2.78, 3.45, Math.sin(a) * 2.78),
      new THREE.Vector3(Math.cos(a) * 2.52, SUN_CENTER_Y, Math.sin(a) * 2.52)
    ]);
    const strut = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 32, 0.052, 12, false), mats.agedBronze);
    strut.castShadow = true;
    cradleGroup.add(strut);

    // 支架底部装饰法兰
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 18), mats.brassPolished);
    baseFoot.position.set(Math.cos(a) * 2.58, 2.11, Math.sin(a) * 2.58);
    cradleGroup.add(baseFoot);

    // 支架中段鎏金锁箍
    const midKnot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), mats.brassPolished);
    midKnot.position.set(Math.cos(a) * 2.88, 2.98, Math.sin(a) * 2.88);
    cradleGroup.add(midKnot);
  }

  // 外固定子午大环 (Outer Meridian Ring, R = 2.52)
  const meridianRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.52, 0.055, 16, 96),
    mats.brassPolished
  );
  meridianRing.castShadow = true;
  armillaryGroup.add(meridianRing);

  // 外环精细刻度钉（每 15° 一颗黄铜凸钉）
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const stud = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.13, 0.025), mats.agedBronze);
    stud.position.set(Math.cos(a) * 2.52, Math.sin(a) * 2.52, 0);
    stud.rotation.z = a;
    armillaryGroup.add(stud);
  }

  // 天顶装饰鎏金宝顶（Zenith Finial）
  const finialPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.02),
    new THREE.Vector2(0.07, 0.10),
    new THREE.Vector2(0.11, 0.22),
    new THREE.Vector2(0.04, 0.36),
    new THREE.Vector2(0.01, 0.48),
    new THREE.Vector2(0.0, 0.50)
  ];
  const zenithFinial = new THREE.Mesh(new THREE.LatheGeometry(finialPts, 20), mats.brassPolished);
  zenithFinial.position.y = 2.54;
  zenithFinial.castShadow = true;
  armillaryGroup.add(zenithFinial);

  // 赤道正交环 (Equatorial Fixed Ring, R = 2.48)
  const eqOuterRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.48, 0.042, 14, 96),
    mats.agedBronze
  );
  eqOuterRing.rotation.x = Math.PI / 2;
  eqOuterRing.castShadow = true;
  armillaryGroup.add(eqOuterRing);

  // 旋转黄道二十八宿宽环带（倾角 23.44° —— 浑天仪灵魂部件！）
  const eclipticPivot = new THREE.Group();
  eclipticPivot.rotation.z = (23.44 * Math.PI) / 180;
  armillaryGroup.add(eclipticPivot);

  const eclipticBand = new THREE.Mesh(
    new THREE.CylinderGeometry(2.34, 2.34, 0.30, 96, 1, true),
    mats.eclipticBand
  );
  eclipticBand.castShadow = true;
  eclipticPivot.add(eclipticBand);

  // 黄道带上下鎏金压边
  for (const dy of [-0.155, 0.155]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.345, 0.022, 10, 96), mats.brassPolished);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = dy;
    eclipticPivot.add(rim);
  }

  // 内层正交二分二至子午环（随黄道缓缓岁差旋转）
  const colureRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.26, 0.026, 12, 84),
    mats.roseGold
  );
  colureRing.rotation.y = Math.PI / 2;
  eclipticPivot.add(colureRing);

  // 上下分段倾斜南北天极轴（避开中央炽金日核，避免黑棍穿日，极具真浑天仪构造美感！）
  for (const dir of [-1, 1]) {
    const poleShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.96, 14),
      mats.bluedSteel
    );
    poleShaft.position.y = dir * 1.98;
    eclipticPivot.add(poleShaft);

    const innerCollar = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 10, 20), mats.brassPolished);
    innerCollar.rotation.x = Math.PI / 2;
    innerCollar.position.y = dir * 1.52;
    eclipticPivot.add(innerCollar);

    const poleCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), mats.rubyJewel);
    poleCap.position.y = dir * 2.46;
    eclipticPivot.add(poleCap);
  }

  tagInspectable(armillaryGroup, {
    title: '二十八宿黄道浑天环组',
    subtitle: 'GIMBALED ARMILLARY SPHERE (23.44°)',
    spec: '23.44° 黄赤交角 · 二十八宿星官鎏金带 · 烤蓝钢天极轴',
    desc: '承袭宋代水运仪象台与欧洲古典浑天仪结构：外子午大环固定天顶，内黄道环以真实 23.44° 倾角携东方二十八宿星官与星图缓缓岁差旋动。'
  });
  registerExplodable(explodables, armillaryGroup, new THREE.Vector3(0, 1.35, 0));

  // ==================== 8. TIER 4：日心说太阳核心与六大精密行星臂 ====================
  const orreryCoreGroup = new THREE.Group();
  orreryCoreGroup.position.y = SUN_CENTER_Y;
  root.add(orreryCoreGroup);

  // 中央日球支架托杯
  const sunStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 1.48, 20), mats.brassPolished);
  sunStem.position.y = -0.92;
  orreryCoreGroup.add(sunStem);

  const sunCup = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.022, 12, 48), mats.brassPolished);
  sunCup.rotation.x = Math.PI / 2;
  sunCup.position.y = -0.18;
  orreryCoreGroup.add(sunCup);

  // 太阳光球层 (Custom GLSL Shader)
  const sunSurfaceMat = createSunSurfaceMaterial();
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 48), sunSurfaceMat);
  orreryCoreGroup.add(sunMesh);

  // 太阳体积日冕层 (Custom GLSL Additive Radial Glow)
  const sunCoronaMat = createSunCoronaMaterial();
  const sunCorona = new THREE.Mesh(new THREE.SphereGeometry(0.76, 40, 40), sunCoronaMat);
  orreryCoreGroup.add(sunCorona);

  // 太阳内部真实动态点光源（把黄铜环和齿轮的阴影投射到桌面！）
  const sunLight = new THREE.PointLight(0xffbe66, 18.0, 18.0, 1.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.0012;
  sunLight.shadow.radius = 3.2;
  orreryCoreGroup.add(sunLight);

  tagInspectable(sunMesh, {
    title: '炽金恒星日核 · 体积日冕着色器',
    subtitle: 'VOLUMETRIC SOLAR PHOTOSPHERE CORE',
    spec: '3D FBM 对流颗粒 · 物理临边昏暗 · 实时点光源投影',
    desc: '手写 GLSL 光球层模拟太阳表面沸腾米粒组织与日冕羽流，同时作为中心真实光源，将旋转行星与黄铜环的实时光影投射到整台机芯。'
  });

  // 地球专用昼夜着色器材质
  const earthMat = createEarthShaderMaterial(planetTex.earth);

  // 六大行星配置（轨道半径全部在浑天环内部优雅错落，绝不穿模！）
  const planetDefs = [
    {
      key: 'mercury',
      name: '水星 · 辰星',
      sub: 'MERCURY · 88 DAYS',
      orbitR: 0.72,
      radius: 0.075,
      armY: -1.16,
      riserH: 1.04,
      sleeveR: 0.16,
      speed: 4.15,
      spinSpeed: 0.6,
      baseAngle: 0.8,
      info: {
        title: '水星 · 辰星公转臂',
        subtitle: 'MERCURY · INNER COAXIAL STAGE',
        spec: '87.97 地球日周期 · 陨坑玄武岩微雕球体',
        desc: '由中轴最内层高速 18 齿黄铜轮驱动，以最高角速度贴近太阳运行。'
      }
    },
    {
      key: 'venus',
      name: '金星 · 太白',
      sub: 'VENUS · 225 DAYS',
      orbitR: 0.98,
      radius: 0.11,
      armY: -1.32,
      riserH: 1.24,
      sleeveR: 0.21,
      speed: 2.35,
      spinSpeed: -0.35,
      baseAngle: 2.6,
      info: {
        title: '金星 · 太白启明臂',
        subtitle: 'VENUS · RETROGRADE SPIN',
        spec: '224.7 地球日周期 · 逆向自转硫酸云层',
        desc: '表面覆盖程序化鎏金旋涡云带与琥珀大气边缘散射，遵循真实的自东向西逆向自转。'
      }
    },
    {
      key: 'earth',
      name: '地球与月球 · 地月系统',
      sub: 'EARTH & LUNA · 365.25 DAYS',
      orbitR: 1.30,
      radius: 0.155,
      armY: -1.48,
      riserH: 1.40,
      sleeveR: 0.26,
      speed: 1.45,
      spinSpeed: 2.8,
      baseAngle: 4.35,
      info: {
        title: '地球与月球 · 实时昼夜晨昏仪',
        subtitle: 'EARTH-MOON SYSTEM (23.4° TILT)',
        spec: '实时晨昏线着色器 · 夜面城市星火 · 独立月球子臂',
        desc: '地球按 23.4° 真实倾角自转，背阳夜面自动点亮温暖城市灯火，晨昏交界呈现晚霞带，并搭载独立黄铜微型支臂驱动月球绕转。'
      }
    },
    {
      key: 'mars',
      name: '火星 · 荧惑',
      sub: 'MARS · 687 DAYS',
      orbitR: 1.58,
      radius: 0.105,
      armY: -1.64,
      riserH: 1.56,
      sleeveR: 0.31,
      speed: 0.88,
      spinSpeed: 2.4,
      baseAngle: 0.25,
      info: {
        title: '火星 · 荧惑公转臂',
        subtitle: 'MARS · RUST-OCHRE CANYON',
        spec: '687 地球日周期 · 极冠冰帽与铁锈地貌',
        desc: '红褐色砂岩凹凸微雕球体配两极白冰冠，由第 4 层玫瑰金同轴轮驱动。'
      }
    },
    {
      key: 'jupiter',
      name: '木星 · 岁星与伽利略卫星',
      sub: 'JUPITER · 11.86 YEARS',
      orbitR: 1.84,
      radius: 0.215,
      armY: -1.80,
      riserH: 1.72,
      sleeveR: 0.37,
      speed: 0.44,
      spinSpeed: 3.6,
      baseAngle: 2.05,
      info: {
        title: '木星 · 岁星与伽利略双卫',
        subtitle: 'JUPITER & GALILEAN MOONS',
        spec: '11.86 年周期 · 湍流条带与大红斑 · 微型卫星臂',
        desc: '太阳系最大气态巨行星，配大红斑反气旋与两枚绕转微型黄铜卫星臂。'
      }
    },
    {
      key: 'saturn',
      name: '土星 · 镇星与卡西尼环',
      sub: 'SATURN · 29.45 YEARS',
      orbitR: 2.04,
      radius: 0.175,
      armY: -1.96,
      riserH: 2.28, // 略抬高于赤道面，使宽阔光环与木星、黄道环零碰撞且构图极富层次！
      sleeveR: 0.43,
      speed: 0.24,
      spinSpeed: 3.1,
      baseAngle: 5.35,
      info: {
        title: '土星 · 镇星与卡西尼环缝',
        subtitle: 'SATURN · CASSINI RING SYSTEM',
        spec: '29.45 年周期 · 26.7° 环倾角 · 真实卡西尼环缝',
        desc: '香槟金扁球体环绕半透明 A/B/C 多层冰晶星环，清晰刻画卡西尼环缝与恩克缝。'
      }
    }
  ];

  // 微细鎏金轨道参考丝环
  const orbitGuidesGroup = new THREE.Group();
  orreryCoreGroup.add(orbitGuidesGroup);

  for (const pd of planetDefs) {
    // 轨道参考细线
    const guide = new THREE.Mesh(
      new THREE.TorusGeometry(pd.orbitR, 0.0045, 8, 96),
      mats.agedBronze
    );
    guide.rotation.x = Math.PI / 2;
    guide.position.y = pd.armY + 0.12 + pd.riserH - 0.05;
    orbitGuidesGroup.add(guide);

    // 行星公转总组
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.y = pd.baseAngle;
    orreryCoreGroup.add(orbitGroup);

    // 雕花曲面黄铜悬臂
    const arm = createFiligreePlanetArm({
      orbitRadius: pd.orbitR,
      armY: pd.armY,
      riserHeight: pd.riserH,
      brassMat: mats.brassPolished,
      accentMat: mats.agedBronze,
      rubyMat: mats.rubyJewel,
      sleeveRadius: pd.sleeveR
    });
    orbitGroup.add(arm);

    const planetHolder = new THREE.Group();
    planetHolder.position.set(pd.orbitR, pd.armY + 0.10 + pd.riserH + pd.radius * 0.92, 0);
    orbitGroup.add(planetHolder);

    // 托住行星的微型黄铜赤道环箍
    const cradleRing = new THREE.Mesh(
      new THREE.TorusGeometry(pd.radius * 1.16, 0.009, 8, 32),
      mats.brassPolished
    );
    cradleRing.rotation.x = Math.PI * 0.36;
    planetHolder.add(cradleRing);

    let spinMesh;
    const extra = {};

    if (pd.key === 'mercury') {
      spinMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius, 28, 28),
        new THREE.MeshStandardMaterial({
          map: planetTex.mercury.map,
          bumpMap: planetTex.mercury.bumpMap,
          bumpScale: 0.015,
          roughness: 0.85,
          metalness: 0.08
        })
      );
      planetHolder.add(spinMesh);
    } else if (pd.key === 'venus') {
      spinMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius, 32, 32),
        new THREE.MeshStandardMaterial({
          map: planetTex.venus.map,
          roughness: 0.65,
          metalness: 0.04
        })
      );
      planetHolder.add(spinMesh);
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius * 1.07, 24, 24),
        createAtmosphereShellMaterial(0xffc978, 2.8, 0.52)
      );
      planetHolder.add(atmo);
    } else if (pd.key === 'earth') {
      const earthTilt = new THREE.Group();
      earthTilt.rotation.z = (23.44 * Math.PI) / 180;
      planetHolder.add(earthTilt);

      spinMesh = new THREE.Mesh(new THREE.SphereGeometry(pd.radius, 40, 40), earthMat);
      earthTilt.add(spinMesh);

      const clouds = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius * 1.022, 32, 32),
        new THREE.MeshStandardMaterial({
          map: planetTex.earth.cloudMap,
          transparent: true,
          opacity: 0.72,
          roughness: 0.9,
          depthWrite: false
        })
      );
      earthTilt.add(clouds);
      extra.clouds = clouds;

      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius * 1.075, 28, 28),
        createAtmosphereShellMaterial(0x52a6ff, 3.0, 0.65)
      );
      earthTilt.add(atmo);

      // 独立月球微型黄铜臂与月球
      const moonPivot = new THREE.Group();
      planetHolder.add(moonPivot);
      const moonArm = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.28, 8), mats.brassPolished);
      moonArm.rotation.z = Math.PI / 2;
      moonArm.position.set(0.14, -0.05, 0);
      moonPivot.add(moonArm);

      const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 20, 20),
        new THREE.MeshStandardMaterial({ map: planetTex.moon.map, roughness: 0.9 })
      );
      moonMesh.position.set(0.29, 0.01, 0);
      moonPivot.add(moonMesh);
      extra.moonPivot = moonPivot;
    } else if (pd.key === 'mars') {
      spinMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius, 30, 30),
        new THREE.MeshStandardMaterial({
          map: planetTex.mars.map,
          bumpMap: planetTex.mars.bumpMap,
          bumpScale: 0.015,
          roughness: 0.82
        })
      );
      planetHolder.add(spinMesh);
    } else if (pd.key === 'jupiter') {
      spinMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius, 36, 36),
        new THREE.MeshStandardMaterial({
          map: planetTex.jupiter.map,
          roughness: 0.58,
          metalness: 0.04
        })
      );
      spinMesh.scale.set(1, 0.94, 1);
      planetHolder.add(spinMesh);

      const jAtmo = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius * 1.055, 24, 24),
        createAtmosphereShellMaterial(0xf0c286, 3.4, 0.36)
      );
      jAtmo.scale.set(1, 0.94, 1);
      planetHolder.add(jAtmo);

      // 两枚伽利略微型卫星臂
      const moons = [];
      for (const [mDist, mR, mSpd] of [[0.32, 0.026, 4.2], [0.41, 0.032, 2.5]]) {
        const mp = new THREE.Group();
        planetHolder.add(mp);
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, mDist, 6), mats.agedBronze);
        wire.rotation.z = Math.PI / 2;
        wire.position.set(mDist / 2, -0.06, 0);
        mp.add(wire);
        const mSphere = new THREE.Mesh(new THREE.SphereGeometry(mR, 14, 14), mats.brassPolished);
        mSphere.position.set(mDist, -0.01, 0);
        mp.add(mSphere);
        moons.push({ pivot: mp, speed: mSpd });
      }
      extra.galileanMoons = moons;
    } else if (pd.key === 'saturn') {
      const satTilt = new THREE.Group();
      satTilt.rotation.z = (26.7 * Math.PI) / 180;
      satTilt.rotation.x = 0.16;
      planetHolder.add(satTilt);

      spinMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.radius, 36, 36),
        new THREE.MeshStandardMaterial({
          map: planetTex.saturn.map,
          roughness: 0.62
        })
      );
      spinMesh.scale.set(1, 0.9, 1);
      satTilt.add(spinMesh);

      // 真实卡西尼环缝土星环
      const ringGeo = new THREE.RingGeometry(pd.radius * 1.38, pd.radius * 2.55, 72, 1);
      const rPos = ringGeo.attributes.position;
      const rUv = ringGeo.attributes.uv;
      const rIn = pd.radius * 1.38;
      const rOut = pd.radius * 2.55;
      for (let i = 0; i < rPos.count; i++) {
        const len = Math.hypot(rPos.getX(i), rPos.getY(i));
        const u = (len - rIn) / (rOut - rIn);
        rUv.setXY(i, u, 0.5);
      }
      ringGeo.rotateX(-Math.PI / 2);

      const saturnRings = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          map: planetTex.saturn.ringMap,
          transparent: true,
          opacity: 0.92,
          roughness: 0.6,
          metalness: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      satTilt.add(saturnRings);
    }

    spinMesh.castShadow = true;
    spinMesh.receiveShadow = true;
    tagInspectable(orbitGroup, pd.info);
    planetOrbits.push({
      group: orbitGroup,
      speed: pd.speed,
      baseAngle: pd.baseAngle,
      spinMesh,
      spinSpeed: pd.spinSpeed,
      extra
    });
  }

  registerExplodable(explodables, orreryCoreGroup, new THREE.Vector3(0, 0.92, 0));

  // ==================== 9. TIER 5：博物馆级蓝宝石水晶玻璃钟罩 (Bell Jar Dome) ====================
  const domeGroup = new THREE.Group();
  root.add(domeGroup);

  // 优雅钟罩外廓 Lathe 曲线（直壁 + 穹顶弧线）
  const domePts = [];
  const domeR = 3.04;
  const wallBottom = 2.09;
  const wallTop = 4.65;
  domePts.push(new THREE.Vector2(domeR, wallBottom));
  domePts.push(new THREE.Vector2(domeR, wallTop));
  const arcSteps = 28;
  for (let i = 1; i <= arcSteps; i++) {
    const t = i / arcSteps;
    const theta = t * (Math.PI / 2);
    const r = Math.cos(theta) * domeR;
    const y = wallTop + Math.sin(theta) * (domeR * 0.88);
    domePts.push(new THREE.Vector2(Math.max(0.01, r), y));
  }
  const domeGeo = new THREE.LatheGeometry(domePts, 72);
  const domeMesh = new THREE.Mesh(domeGeo, mats.sapphireGlass);
  domeMesh.renderOrder = 10;
  domeGroup.add(domeMesh);

  // 叠加一层超精致的蓝宝石水晶边缘菲涅尔折射轮廓（仅在玻璃弯曲切线边缘发光，正视完全零遮挡！）
  const domeFresnelMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xdbeeff) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float edge = pow(1.0 - ndv, 3.8);
        gl_FragColor = vec4(uColor * 1.15, edge * 0.42);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const domeEdgeGlow = new THREE.Mesh(domeGeo, domeFresnelMat);
  domeEdgeGlow.renderOrder = 11;
  domeGroup.add(domeEdgeGlow);

  // 玻璃罩底端细黄铜镶边圈
  const domeRim = new THREE.Mesh(new THREE.TorusGeometry(domeR + 0.01, 0.025, 12, 84), mats.brassPolished);
  domeRim.rotation.x = Math.PI / 2;
  domeRim.position.y = wallBottom + 0.02;
  domeGroup.add(domeRim);

  // 玻璃罩顶部黄铜提钮
  const domeTopY = wallTop + domeR * 0.88;
  const knobPts = [
    new THREE.Vector2(0.0, domeTopY - 0.02),
    new THREE.Vector2(0.24, domeTopY),
    new THREE.Vector2(0.18, domeTopY + 0.07),
    new THREE.Vector2(0.09, domeTopY + 0.14),
    new THREE.Vector2(0.15, domeTopY + 0.26),
    new THREE.Vector2(0.10, domeTopY + 0.38),
    new THREE.Vector2(0.0, domeTopY + 0.42)
  ];
  const domeKnob = new THREE.Mesh(new THREE.LatheGeometry(knobPts, 24), mats.brassPolished);
  domeKnob.castShadow = true;
  domeGroup.add(domeKnob);

  tagInspectable(domeGroup, {
    title: '蓝宝石水晶防尘钟罩',
    subtitle: 'SAPPHIRE CRYSTAL MUSEUM CLOCHE',
    spec: '折射率 IOR 1.48 · 物理透射与清漆高光 · 黄铜顶钮',
    desc: '采用物理透射着色器模拟吹制水晶钟罩的曲面反射与边缘折射，在「爆炸拆解」视图下将沿垂直轴线优雅升起。'
  });
  registerExplodable(explodables, domeGroup, new THREE.Vector3(0, 2.75, 0));

  // ==================== 10. 登记 X-Ray 透视替换表 ====================
  root.traverse((obj) => {
    if (obj.isMesh && obj !== desk && obj !== sunMesh && obj !== sunCorona && obj !== domeMesh && obj !== domeEdgeGlow) {
      xrayTargets.push({ mesh: obj, originalMaterial: obj.material });
    }
  });

  // ==================== 11. 实时驱动更新接口 ====================
  const sunWorldPos = new THREE.Vector3();
  let lastEscapementTick = 0;

  function update(simTime, realTime, explodeFactor, speedMultiplier) {
    // 1. 爆炸拆解视图插值（使用平滑三次缓动）
    const e = explodeFactor * explodeFactor * (3 - 2 * explodeFactor);
    for (const obj of explodables) {
      const bp = obj.userData.basePos;
      const off = obj.userData.explodeOffset;
      obj.position.set(bp.x + off.x * e, bp.y + off.y * e, bp.z + off.z * e);
    }

    // 2. 所有真渐开线啮合齿轮按严格传动比转动
    for (const g of animatedGears) {
      g.mesh.rotation.y = g.basePhase + simTime * 0.22 * g.ratio;
    }

    // 3. 飞行陀飞轮笼架（60s 一周）+ 摆轮高频往复摆动 + 游丝呼吸 + 擒纵叉拍打！
    tourbillonCage.rotation.y = simTime * ((Math.PI * 2) / 60);
    const beatHz = 2.5; // 瑞士 18,000 vph 经典古董表频率（每秒 5 拍 = 2.5 完整周期）
    const oscPhase = simTime * beatHz * Math.PI * 2;
    const balanceAngle = Math.sin(oscPhase) * 2.15;
    balanceAssembly.userData.wheelGroup.rotation.y = balanceAngle;
    // 蓝钢游丝真实呼吸扩张收缩！
    const springBreath = 1.0 + Math.sin(oscPhase) * 0.065;
    balanceAssembly.userData.hairspring.scale.set(springBreath, 1.0, springBreath);
    // 擒纵轮间歇步进感（平滑脉冲）
    const halfBeats = Math.floor(simTime * beatHz * 2);
    const beatFrac = simTime * beatHz * 2 - halfBeats;
    const stepEase = Math.min(1, beatFrac * 5.0);
    escapeWheel.rotation.y = -((halfBeats + stepEase) * ((Math.PI * 2) / 30));
    // 擒纵叉左右拍打
    palletFork.rotation.y = Math.sin(oscPhase) > 0 ? 0.22 : -0.22;

    // 返回是否触发了新的一拍擒纵（交给音频引擎发真实嘀嗒声！）
    let tickEvent = 0;
    if (halfBeats !== lastEscapementTick) {
      tickEvent = halfBeats % 2 === 0 ? 1 : -1; // 1 = tick, -1 = tock
      lastEscapementTick = halfBeats;
    }

    // 4. 黄道二十八宿环缓缓岁差转动 + 节气指针旋转
    eclipticPivot.rotation.y = simTime * 0.045;
    seasonPointerGroup.rotation.y = -simTime * 0.085;

    // 5. 发条摇柄随速度旋转反馈
    winderCrankSpin.rotation.x = simTime * 0.65;

    // 6. 太阳表面与日冕着色器动画
    sunSurfaceMat.uniforms.uTime.value = realTime;
    sunCoronaMat.uniforms.uTime.value = realTime;
    sunMesh.rotation.y = realTime * 0.12;

    // 实时同步太阳世界坐标给地球昼夜晨昏线着色器（爆炸视图时依然准确！）
    sunMesh.getWorldPosition(sunWorldPos);
    earthMat.uniforms.uSunWorldPos.value.copy(sunWorldPos);

    // 7. 六大行星公转 + 自转 + 卫星运行
    for (const p of planetOrbits) {
      p.group.rotation.y = p.baseAngle + simTime * 0.14 * p.speed;
      if (p.spinMesh) {
        p.spinMesh.rotation.y = simTime * 0.4 * p.spinSpeed;
      }
      if (p.extra.clouds) {
        p.extra.clouds.rotation.y = simTime * 0.48 * p.spinSpeed;
      }
      if (p.extra.moonPivot) {
        p.extra.moonPivot.rotation.y = simTime * 1.85;
      }
      if (p.extra.galileanMoons) {
        for (const m of p.extra.galileanMoons) {
          m.pivot.rotation.y = simTime * 0.55 * m.speed;
        }
      }
    }

    return { tickEvent, solarTermIndex: Math.floor((((simTime * 0.085) / (Math.PI * 2)) % 1 + 1) % 1 * 24) };
  }

  // X-Ray 透视模式切换
  function setXRayMode(enabled) {
    for (let i = 0; i < xrayTargets.length; i++) {
      const item = xrayTargets[i];
      if (enabled) {
        item.mesh.material = i % 3 === 0 ? xrayWireMat : xrayMetalMat;
      } else {
        item.mesh.material = item.originalMaterial;
      }
    }
  }

  return {
    root,
    mats,
    sunLight,
    domeGroup,
    tourbillonGroup,
    winderCrankSpin,
    update,
    setXRayMode
  };
}
