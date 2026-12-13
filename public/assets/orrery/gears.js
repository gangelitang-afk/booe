import * as THREE from 'three';

// ---------- 1. 真·渐开线镂空钟表齿轮工厂 ----------
export function createInvoluteGear({
  teeth = 36,
  module = 0.045,
  thickness = 0.09,
  spokes = 5,
  hubRatio = 0.28,
  rimRatio = 0.78,
  material,
  hubMaterial = null,
  screwMaterial = null,
  rubyMaterial = null,
  withRuby = false,
  withScrews = true
} = {}) {
  const group = new THREE.Group();

  const pitchR = (teeth * module) / 2;
  const addendum = module * 0.92;
  const dedendum = module * 1.15;
  const outerR = pitchR + addendum;
  const rootR = Math.max(pitchR - dedendum, pitchR * 0.55);

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  // 构造渐开线轮廓齿形
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const aRoot1 = a0 + step * 0.04;
    const aPitch1 = a0 + step * 0.19;
    const aTip1 = a0 + step * 0.30;
    const aTip2 = a0 + step * 0.50;
    const aPitch2 = a0 + step * 0.61;
    const aRoot2 = a0 + step * 0.76;

    const pts = [
      [Math.cos(aRoot1) * rootR, Math.sin(aRoot1) * rootR],
      [Math.cos(aPitch1) * pitchR, Math.sin(aPitch1) * pitchR],
      [Math.cos(aTip1) * outerR, Math.sin(aTip1) * outerR],
      [Math.cos(aTip2) * outerR, Math.sin(aTip2) * outerR],
      [Math.cos(aPitch2) * pitchR, Math.sin(aPitch2) * pitchR],
      [Math.cos(aRoot2) * rootR, Math.sin(aRoot2) * rootR]
    ];

    if (i === 0) {
      shape.moveTo(pts[0][0], pts[0][1]);
    } else {
      shape.lineTo(pts[0][0], pts[0][1]);
    }
    for (let k = 1; k < pts.length; k++) {
      shape.lineTo(pts[k][0], pts[k][1]);
    }
  }
  shape.closePath();

  // 中心轴孔
  const boreR = Math.max(0.03, pitchR * 0.11);
  const boreHole = new THREE.Path();
  boreHole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(boreHole);

  // 钟表级扇形镂空辐条（当齿轮足够大时）
  const innerCutR = rootR * Math.max(hubRatio + 0.06, 0.32);
  const outerCutR = rootR * Math.min(rimRatio, 0.84);
  if (spokes >= 3 && outerCutR - innerCutR > 0.09 && rootR > 0.32) {
    const sectorAngle = (Math.PI * 2) / spokes;
    const spokePad = Math.min(0.24, Math.max(0.11, 0.14 / Math.sqrt(rootR)));
    for (let s = 0; s < spokes; s++) {
      const aStart = s * sectorAngle + spokePad;
      const aEnd = (s + 1) * sectorAngle - spokePad;
      if (aEnd <= aStart + 0.08) continue;

      const hole = new THREE.Path();
      const segs = 12;
      hole.moveTo(Math.cos(aStart) * innerCutR, Math.sin(aStart) * innerCutR);
      hole.lineTo(Math.cos(aStart) * outerCutR, Math.sin(aStart) * outerCutR);
      for (let j = 1; j <= segs; j++) {
        const a = aStart + ((aEnd - aStart) * j) / segs;
        hole.lineTo(Math.cos(a) * outerCutR, Math.sin(a) * outerCutR);
      }
      hole.lineTo(Math.cos(aEnd) * innerCutR, Math.sin(aEnd) * innerCutR);
      for (let j = segs - 1; j >= 0; j--) {
        const a = aStart + ((aEnd - aStart) * j) / segs;
        hole.lineTo(Math.cos(a) * innerCutR, Math.sin(a) * innerCutR);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const bevelSize = Math.min(thickness * 0.18, module * 0.28, 0.015);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize,
    bevelSegments: 2,
    curveSegments: 6
  });
  // 让齿轮默认水平躺在 XZ 平面上（围绕 Y 轴旋转）
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness / 2, 0);

  const gearMesh = new THREE.Mesh(geo, material);
  gearMesh.castShadow = true;
  gearMesh.receiveShadow = true;
  group.add(gearMesh);

  // 中心车削轮毂台肩
  const hubR = rootR * hubRatio;
  if (hubR > boreR * 1.35) {
    const hubGeo = new THREE.CylinderGeometry(hubR * 0.92, hubR, thickness * 1.55, 28);
    const hub = new THREE.Mesh(hubGeo, hubMaterial || material);
    hub.castShadow = true;
    hub.receiveShadow = true;
    group.add(hub);

    // 轮毂压圈装饰凹环
    const ringGeo = new THREE.TorusGeometry(hubR * 0.72, Math.max(0.008, thickness * 0.12), 10, 28);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, hubMaterial || material);
    ring.position.y = thickness * 0.76;
    group.add(ring);

    // 烤蓝钢固定微螺钉
    if (withScrews && screwMaterial && hubR > 0.16) {
      const nScrews = 3;
      const sr = Math.min(0.026, hubR * 0.16);
      for (let i = 0; i < nScrews; i++) {
        const a = (i / nScrews) * Math.PI * 2 + 0.3;
        const sc = createSlottedScrew(sr, thickness * 0.35, screwMaterial);
        sc.position.set(Math.cos(a) * hubR * 0.56, thickness * 0.82, Math.sin(a) * hubR * 0.56);
        group.add(sc);
      }
    }
  }

  // 中心人造红宝石轴承盖
  if (withRuby && rubyMaterial) {
    const rubyR = Math.max(boreR * 1.25, Math.min(0.075, hubR * 0.48));
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(rubyR * 1.08, rubyR * 0.24, 12, 24),
      hubMaterial || material
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.y = thickness * 0.84;
    group.add(bezel);

    const jewel = new THREE.Mesh(
      new THREE.CylinderGeometry(rubyR * 0.88, rubyR, thickness * 0.42, 24),
      rubyMaterial
    );
    jewel.position.y = thickness * 0.85;
    group.add(jewel);
  }

  group.userData.pitchRadius = pitchR;
  group.userData.teeth = teeth;
  group.userData.module = module;
  return group;
}

// ---------- 2. 瑞士马式勾齿擒纵轮 (Club-Tooth Escape Wheel) ----------
export function createEscapeWheel({ teeth = 15, radius = 0.44, thickness = 0.055, material, rubyMaterial } = {}) {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const innerR = radius * 0.72;

  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const p0 = [Math.cos(a) * innerR, Math.sin(a) * innerR];
    const p1 = [Math.cos(a + step * 0.22) * (radius * 0.86), Math.sin(a + step * 0.22) * (radius * 0.86)];
    const p2 = [Math.cos(a + step * 0.56) * radius, Math.sin(a + step * 0.56) * radius];
    const p3 = [Math.cos(a + step * 0.67) * (radius * 0.96), Math.sin(a + step * 0.67) * (radius * 0.96)];
    const p4 = [Math.cos(a + step * 0.42) * innerR, Math.sin(a + step * 0.42) * innerR];

    if (i === 0) shape.moveTo(p0[0], p0[1]);
    else shape.lineTo(p0[0], p0[1]);
    shape.lineTo(p1[0], p1[1]);
    shape.lineTo(p2[0], p2[1]);
    shape.lineTo(p3[0], p3[1]);
    shape.lineTo(p4[0], p4[1]);
  }
  shape.closePath();

  // 5 扇形优雅镂空
  const spokes = 5;
  const sStep = (Math.PI * 2) / spokes;
  const rIn = radius * 0.22;
  const rOut = innerR * 0.86;
  for (let s = 0; s < spokes; s++) {
    const a1 = s * sStep + 0.16;
    const a2 = (s + 1) * sStep - 0.16;
    const h = new THREE.Path();
    h.moveTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    h.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
    for (let j = 1; j <= 8; j++) {
      const a = a1 + ((a2 - a1) * j) / 8;
      h.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
    }
    h.lineTo(Math.cos(a2) * rIn, Math.sin(a2) * rIn);
    h.closePath();
    shape.holes.push(h);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness / 2, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  group.add(mesh);

  if (rubyMaterial) {
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, thickness * 1.9, 18), rubyMaterial);
    group.add(j);
  }
  return group;
}

// ---------- 3. 自由游丝摆轮与阿基米德蓝钢游丝 (Balance Wheel + Hairspring) ----------
export function createBalanceWheelAssembly({ radius = 0.56, brassMat, goldMat, steelMat, rubyMat } = {}) {
  const assembly = new THREE.Group();

  // 摆轮转动组（负责左右往复高频摆动）
  const wheelGroup = new THREE.Group();
  assembly.add(wheelGroup);

  // 摆轮外圈
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.042, 16, 48), goldMat || brassMat);
  rim.rotation.x = Math.PI / 2;
  rim.castShadow = true;
  wheelGroup.add(rim);

  // 12 颗微调配重金螺丝（环绕摆轮外缘）
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.068, 10), brassMat);
    pin.rotation.z = Math.PI / 2;
    pin.rotation.y = -a;
    pin.position.set(Math.cos(a) * (radius + 0.048), 0, Math.sin(a) * (radius + 0.048));
    wheelGroup.add(pin);
  }

  // 三辐优雅横梁
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.92, 0.022, 0.034), brassMat);
    arm.rotation.y = a;
    wheelGroup.add(arm);
  }

  // 中心避震红宝石套筒 (Incabloc)
  const collet = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.12, 24), goldMat || brassMat);
  wheelGroup.add(collet);
  const jewel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.145, 20), rubyMat);
  wheelGroup.add(jewel);

  // 烤蓝钢阿基米德螺旋游丝（Hairspring，会随摆轮呼吸伸缩！）
  const spiralPts = [];
  const turns = 5.2;
  const samples = 160;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const ang = t * Math.PI * 2 * turns;
    const r = 0.09 + t * (radius * 0.62);
    spiralPts.push(new THREE.Vector3(Math.cos(ang) * r, 0.095, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(spiralPts);
  const springGeo = new THREE.TubeGeometry(curve, 180, 0.0085, 6, false);
  const hairspring = new THREE.Mesh(springGeo, steelMat);
  assembly.add(hairspring);

  assembly.userData.wheelGroup = wheelGroup;
  assembly.userData.hairspring = hairspring;
  return assembly;
}

// ---------- 4. 擒纵叉 (Swiss Anchor Pallet Fork with Ruby Stones) ----------
export function createPalletFork({ scale = 1.0, steelMat, rubyMat } = {}) {
  const group = new THREE.Group();

  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.032 * scale, 0.028 * scale, 0.36 * scale), steelMat);
  stem.position.z = 0.14 * scale;
  group.add(stem);

  // 叉头弧臂
  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(0.18 * scale, 0.018 * scale, 8, 20, Math.PI * 0.72),
    steelMat
  );
  arc.rotation.x = Math.PI / 2;
  arc.rotation.z = Math.PI * 0.14;
  arc.position.z = -0.1 * scale;
  group.add(arc);

  // 双红宝石瓦片
  for (const side of [-1, 1]) {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.024 * scale, 0.036 * scale, 0.068 * scale), rubyMat);
    stone.position.set(side * 0.16 * scale, 0, -0.17 * scale);
    stone.rotation.y = side * 0.35;
    group.add(stone);
  }

  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.032 * scale, 0.08 * scale, 16), rubyMat);
  group.add(pivot);

  return group;
}

// ---------- 5. 棘轮上链轮 (Ratchet Wheel) ----------
export function createRatchetWheel({ teeth = 32, radius = 0.52, thickness = 0.08, material } = {}) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const innerR = radius * 0.84;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.82;
    const a2 = a0 + step * 0.96;
    if (i === 0) shape.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    else shape.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    shape.lineTo(Math.cos(a1) * radius, Math.sin(a1) * radius);
    shape.lineTo(Math.cos(a2) * innerR, Math.sin(a2) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness / 2, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- 6. 车削复古黄铜支柱 (Turned Baluster Pillar) ----------
export function createBalusterPillar({ height = 1.1, radius = 0.09, brassMat, steelMat } = {}) {
  const pts = [
    new THREE.Vector2(radius * 1.32, 0),
    new THREE.Vector2(radius * 1.32, height * 0.08),
    new THREE.Vector2(radius * 0.92, height * 0.13),
    new THREE.Vector2(radius * 1.15, height * 0.18),
    new THREE.Vector2(radius * 0.72, height * 0.28),
    new THREE.Vector2(radius * 1.04, height * 0.5),
    new THREE.Vector2(radius * 0.72, height * 0.72),
    new THREE.Vector2(radius * 1.15, height * 0.82),
    new THREE.Vector2(radius * 0.92, height * 0.87),
    new THREE.Vector2(radius * 1.32, height * 0.92),
    new THREE.Vector2(radius * 1.32, height),
    new THREE.Vector2(0, height)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  const group = new THREE.Group();
  const body = new THREE.Mesh(geo, brassMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  if (steelMat) {
    const capScrew = createSlottedScrew(radius * 0.72, 0.05, steelMat);
    capScrew.position.y = height + 0.015;
    group.add(capScrew);
  }
  return group;
}

// ---------- 7. 一字槽烤蓝钢螺钉 ----------
export function createSlottedScrew(radius = 0.04, height = 0.03, material) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.95, height, 16), material);
  g.add(head);
  const slot = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 1.85, height * 0.45, radius * 0.24),
    new THREE.MeshBasicMaterial({ color: 0x0b0c12 })
  );
  slot.position.y = height * 0.36;
  g.add(slot);
  return g;
}

// ---------- 8. 雕花曲面行星悬臂 (Filigree Planet Cantilever Arm) ----------
export function createFiligreePlanetArm({
  orbitRadius = 2.0,
  armY = 0,
  riserHeight = 0.8,
  brassMat,
  accentMat,
  rubyMat,
  sleeveRadius = 0.2
} = {}) {
  const group = new THREE.Group();

  // 中轴嵌套黄铜轴套（同轴传动管）
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(sleeveRadius, sleeveRadius * 1.04, 0.16, 28),
    accentMat || brassMat
  );
  sleeve.position.y = armY;
  sleeve.castShadow = true;
  group.add(sleeve);

  // 优雅 S 形弯曲悬臂管（双股桁架感）
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sleeveRadius * 0.85, armY, 0),
    new THREE.Vector3(orbitRadius * 0.38, armY - 0.06, 0),
    new THREE.Vector3(orbitRadius * 0.76, armY + 0.04, 0),
    new THREE.Vector3(orbitRadius, armY + 0.12, 0)
  ]);
  const upperTube = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 28, 0.026, 10, false), brassMat);
  upperTube.castShadow = true;
  group.add(upperTube);

  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sleeveRadius * 0.85, armY - 0.06, 0),
    new THREE.Vector3(orbitRadius * 0.45, armY - 0.16, 0),
    new THREE.Vector3(orbitRadius * 0.82, armY - 0.05, 0),
    new THREE.Vector3(orbitRadius, armY + 0.08, 0)
  ]);
  const lowerTube = new THREE.Mesh(new THREE.TubeGeometry(lowerCurve, 24, 0.016, 8, false), accentMat || brassMat);
  group.add(lowerTube);

  // 反向配重泪滴坠（机械平衡美学）
  const cwLen = Math.min(0.65, orbitRadius * 0.24);
  const cwStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, cwLen, 10), brassMat);
  cwStem.rotation.z = Math.PI / 2;
  cwStem.position.set(-sleeveRadius - cwLen * 0.45, armY, 0);
  group.add(cwStem);

  const cwBob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 14), accentMat || brassMat);
  cwBob.scale.set(1.35, 0.85, 0.85);
  cwBob.position.set(-sleeveRadius - cwLen * 0.92, armY, 0);
  group.add(cwBob);

  // 末端行星立柱（车削铜柱 + 宝石托圈）
  const riser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.032, riserHeight, 14),
    brassMat
  );
  riser.position.set(orbitRadius, armY + 0.1 + riserHeight / 2, 0);
  riser.castShadow = true;
  group.add(riser);

  // 底座领圈
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.016, 10, 20), accentMat || brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(orbitRadius, armY + 0.12, 0);
  group.add(collar);

  if (rubyMat) {
    const microJewel = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), rubyMat);
    microJewel.position.set(orbitRadius, armY + 0.08, 0);
    group.add(microJewel);
  }

  return group;
}
