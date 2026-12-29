import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createStudioEnvMap } from './orrery/textures.js';
import { buildGrandOrrery, SUN_CENTER_Y } from './orrery/mechanism.js';
import { createStudioDustSystem, CinematicFinishShader } from './orrery/shaders.js';
import { OrrerySoundEngine } from './orrery/audio.js';

(() => {
  'use strict';

  const SOLAR_TERMS = [
    '春分', '清明', '谷雨', '立夏', '小满', '芒种',
    '夏至', '小暑', '大暑', '立秋', '处暑', '白露',
    '秋分', '寒露', '霜降', '立冬', '小雪', '大雪',
    '冬至', '小寒', '大寒', '立春', '雨水', '惊蛰'
  ];

  // ---------- DOM 引用 ----------
  const canvas = document.getElementById('stage');
  const loadingOverlay = document.getElementById('loadingOverlay');

  const btnSoundMain = document.getElementById('btnSoundMain');
  const btnAudioMixer = document.getElementById('btnAudioMixer');
  const audioPopover = document.getElementById('audioPopover');
  const chkMusic = document.getElementById('chkMusic');
  const chkMech = document.getElementById('chkMech');
  const sliderMusicVol = document.getElementById('sliderMusicVol');
  const sliderMechVol = document.getElementById('sliderMechVol');
  const musicChapterName = document.getElementById('musicChapterName');

  const btnPause = document.getElementById('btnPause');
  const btnExplode = document.getElementById('btnExplode');
  const btnXRay = document.getElementById('btnXRay');
  const btnDome = document.getElementById('btnDome');
  const btnSyncNow = document.getElementById('btnSyncNow');
  const btnWind = document.getElementById('btnWind');
  const btnStamp = document.getElementById('btnStamp');
  const btnGuide = document.getElementById('btnGuide');
  const guidePanel = document.getElementById('guidePanel');

  const sliderSpeed = document.getElementById('sliderSpeed');
  const sliderExplode = document.getElementById('sliderExplode');
  const speedReadout = document.getElementById('speedReadout');
  const explodeReadout = document.getElementById('explodeReadout');
  const clockReadout = document.getElementById('clockReadout');
  const termReadout = document.getElementById('termReadout');

  const partCard = document.getElementById('partCard');
  const partSubtitle = document.getElementById('partSubtitle');
  const partTitle = document.getElementById('partTitle');
  const partSpec = document.getElementById('partSpec');
  const partDesc = document.getElementById('partDesc');
  const btnClosePart = document.getElementById('btnClosePart');

  const toastSeal = document.getElementById('toastSeal');
  const toastText = document.getElementById('toastText');

  const moodBtns = Array.from(document.querySelectorAll('[data-mood]'));
  const camBtns = Array.from(document.querySelectorAll('[data-cam]'));
  const chapterBtns = Array.from(document.querySelectorAll('[data-chapter]'));

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 辅助：同步原生 range slider 的自定义 CSS 变量 ----------
  function syncRangeCSS(input) {
    if (!input) return;
    input.style.setProperty('--attr-min', input.min || '0');
    input.style.setProperty('--attr-max', input.max || '100');
    input.style.setProperty('--control-value', input.value);
  }

  let toastTimer = null;
  function showToast(msg) {
    toastText.textContent = msg;
    toastSeal.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastSeal.classList.remove('is-show'), 2600);
  }

  // ---------- 核心应用状态 ----------
  const state = {
    paused: reducedMotion,
    speed: 1.0,
    windBoost: 0.0,
    simTime: 24.0,
    explodeTarget: 0.0,
    explodeCurrent: 0.0,
    xray: false,
    domeVisible: true,
    mood: 'study',
    activeCam: 'hero',
    syncRealTime: false,
    autoOrbit: !reducedMotion
  };

  let frame = null;
  let ready = false;
  function invalidate() {
    if (ready && frame === null && !document.hidden && !document.body.classList.contains('static')) {
      frame = requestAnimationFrame(animate);
    }
  }

  // ---------- 1. Three.js 场景与渲染器 ----------
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: canvas.getContext("webgl2"),
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x130f0c);
  scene.fog = new THREE.FogExp2(0x130f0c, 0.032);

  const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.15, 80);
  camera.position.set(6.5, 6.2, 13.0);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 3.62, 0);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.055;
  controls.minDistance = 2.6;
  controls.maxDistance = 19.5;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.minPolarAngle = 0.12;
  controls.autoRotate = state.autoOrbit;
  controls.autoRotateSpeed = 0.28;
  controls.update();

  // 用户手动拖拽镜头时停止自动巡航（不与用户抢镜头）
  controls.addEventListener('start', () => {
    state.autoOrbit = false;
    controls.autoRotate = false;
    camFlight.active = false;
  });

  // ---------- 2. 电影级三套布光系统与 HDR 环境贴图 ----------
  const envCache = {};
  function getEnvMap(preset) {
    if (!envCache[preset]) {
      envCache[preset] = createStudioEnvMap(renderer, preset);
    }
    return envCache[preset].texture;
  }

  const hemiLight = new THREE.HemisphereLight(0xffe9c2, 0x261a12, 0.65);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe0ad, 2.85);
  keyLight.position.set(7.5, 11.5, 6.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 8.5;
  keyLight.shadow.camera.bottom = -3.5;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x88b8ea, 1.35);
  rimLight.position.set(-8.5, 6.2, -7.2);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xd9924c, 6.0, 22, 1.6);
  fillLight.position.set(-4.5, 2.2, 5.5);
  scene.add(fillLight);

  // 柔和微距展台背景圆弧渐变幕（避免纯黑呆板，烘托博物馆空间纵深）
  const backdropMat = new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color(0x0c0a09) },
      uMidColor: { value: new THREE.Color(0x1f1711) },
      uGlowColor: { value: new THREE.Color(0x3a2614) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uGlowColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uMidColor, uTopColor, smoothstep(0.45, 0.92, h));
        float horizonGlow = exp(-pow((d.y - 0.1) * 3.6, 2.0));
        col += uGlowColor * horizonGlow * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false
  });
  const backdropDome = new THREE.Mesh(new THREE.SphereGeometry(42, 32, 24), backdropMat);
  scene.add(backdropDome);

  // ---------- 3. 组装《浑天》精密天文机芯与书房浮尘 ----------
  const orrery = buildGrandOrrery();
  scene.add(orrery.root);

  const studioDust = createStudioDustSystem(380);
  scene.add(studioDust);

  // ---------- 4. 电影级后期管线 (Render -> UnrealBloom -> CinematicFinish -> Output) ----------
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.38, // 柔和克制辉光，不糊细节
    0.58,
    0.92
  );
  composer.addPass(bloomPass);

  const cinematicPass = new ShaderPass(CinematicFinishShader);
  cinematicPass.uniforms.uGrain.value *= 0.42;
  composer.addPass(cinematicPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // ---------- 5. 三套布光方案配置 ----------
  const MOODS = {
    study: {
      label: '斜阳 · 室内弦乐',
      bg: 0x130e0a,
      fogDensity: 0.026,
      topColor: 0x0c0907,
      midColor: 0x22170f,
      glowColor: 0x4b2f16,
      exposure: 1.08,
      keyColor: 0xffe0ad,
      keyInt: 3.1,
      keyPos: [7.5, 11.2, 6.8],
      rimColor: 0x8fb9e6,
      rimInt: 1.35,
      fillColor: 0xdf9248,
      fillInt: 6.5,
      hemiSky: 0xffe7c2,
      hemiGround: 0x2a1c12,
      hemiInt: 0.72,
      sunLightInt: 19.0,
      bloomStrength: 0.36,
      dustColor: 0xf7d894,
      dustOpacity: 0.45
    },
    midnight: {
      label: '子夜 · 星轨夜曲',
      bg: 0x070910,
      fogDensity: 0.032,
      topColor: 0x04060b,
      midColor: 0x0e1320,
      glowColor: 0x243354,
      exposure: 1.02,
      keyColor: 0xffbf6b,
      keyInt: 2.6,
      keyPos: [6.2, 9.2, 7.6],
      rimColor: 0x5288db,
      rimInt: 1.95,
      fillColor: 0xc26c2d,
      fillInt: 5.5,
      hemiSky: 0x7ca2d6,
      hemiGround: 0x151218,
      hemiInt: 0.48,
      sunLightInt: 26.0,
      bloomStrength: 0.48,
      dustColor: 0x9ec4ff,
      dustOpacity: 0.38
    },
    vitrine: {
      label: '展柜 · 晶莹八音盒',
      bg: 0x0f141a,
      fogDensity: 0.024,
      topColor: 0x0b0f15,
      midColor: 0x19212b,
      glowColor: 0x2b3e52,
      exposure: 1.12,
      keyColor: 0xf4f8ff,
      keyInt: 3.05,
      keyPos: [5.5, 13.0, 7.2],
      rimColor: 0x9bd2ff,
      rimInt: 1.85,
      fillColor: 0xd9c6a3,
      fillInt: 5.0,
      hemiSky: 0xe6f0ff,
      hemiGround: 0x20242c,
      hemiInt: 0.78,
      sunLightInt: 16.5,
      bloomStrength: 0.32,
      dustColor: 0xdceeff,
      dustOpacity: 0.32
    }
  };

  const sound = new OrrerySoundEngine();

  function applyMood(moodKey, syncMusicChapter = true) {
    invalidate();
    const m = MOODS[moodKey] || MOODS.study;
    state.mood = moodKey;

    scene.environment = getEnvMap(moodKey);
    scene.background.setHex(m.bg);
    scene.fog.color.setHex(m.bg);
    scene.fog.density = m.fogDensity;

    backdropMat.uniforms.uTopColor.value.setHex(m.topColor);
    backdropMat.uniforms.uMidColor.value.setHex(m.midColor);
    backdropMat.uniforms.uGlowColor.value.setHex(m.glowColor);

    renderer.toneMappingExposure = m.exposure;
    keyLight.color.setHex(m.keyColor);
    keyLight.intensity = m.keyInt;
    keyLight.position.set(...m.keyPos);
    rimLight.color.setHex(m.rimColor);
    rimLight.intensity = m.rimInt;
    fillLight.color.setHex(m.fillColor);
    fillLight.intensity = m.fillInt;
    hemiLight.color.setHex(m.hemiSky);
    hemiLight.groundColor.setHex(m.hemiGround);
    hemiLight.intensity = m.hemiInt;
    orrery.sunLight.intensity = m.sunLightInt;
    bloomPass.strength = m.bloomStrength;
    studioDust.material.uniforms.uColor.value.setHex(m.dustColor);
    studioDust.material.uniforms.uOpacity.value = m.dustOpacity;

    moodBtns.forEach((b) => {
      const active = b.dataset.mood === moodKey;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });

    if (syncMusicChapter) {
      sound.setChapter(moodKey);
      updateChapterUI(moodKey);
    }
  }

  function updateChapterUI(chKey) {
    const chNames = {
      study: '斜阳 · 室内弦乐',
      midnight: '子夜 · 星轨夜曲',
      vitrine: '展柜 · 晶莹八音盒'
    };
    if (musicChapterName) musicChapterName.textContent = chNames[chKey] || chNames.study;
    chapterBtns.forEach((b) => {
      b.classList.toggle('is-active', b.dataset.chapter === chKey);
    });
  }

  // ---------- 6. 电影运镜预设（丝滑飞镜动画） ----------
  const CAM_PRESETS = {
    hero: { pos: new THREE.Vector3(6.5, 6.2, 13.0), target: new THREE.Vector3(0, 3.62, 0) },
    exploded: { pos: new THREE.Vector3(8.5, 8.2, 16.6), target: new THREE.Vector3(0, 4.75, 0) },
    tourbillon: { pos: new THREE.Vector3(0.58, 1.72, 3.72), target: new THREE.Vector3(0, 1.48, 1.42) },
    celestial: { pos: new THREE.Vector3(3.25, 5.25, 3.95), target: new THREE.Vector3(0, SUN_CENTER_Y, 0) },
    top: { pos: new THREE.Vector3(0.0, 11.8, 3.5), target: new THREE.Vector3(0, 2.35, 0) }
  };

  const camFlight = {
    active: false,
    t: 0,
    dur: 1.15,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3()
  };

  // The plinth has radius 3.74. Fit its silhouette and the dome finial
  // inside the HUD without moving the camera into denser fog.
  function framing(key) {
    if (key !== 'hero' && key !== 'exploded') return 1;
    const distance = CAM_PRESETS[key].pos.distanceTo(CAM_PRESETS[key].target);
    const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const vertical = (innerHeight - 132) / innerHeight / (key === 'hero' ? 5.4 : 6.8);
    const horizontal = (innerWidth - 36) / innerHeight / 4.05;
    return Math.max(0.2, Math.min(1, halfHeight * Math.min(vertical, horizontal)));
  }

  function flyToCamera(key, instant = false) {
    invalidate();
    if (key === 'hero' && state.explodeTarget > 0.5) key = 'exploded';
    const p = CAM_PRESETS[key];
    if (!p) return;
    state.activeCam = key === 'exploded' ? 'hero' : key;
    camBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.cam === state.activeCam));

    if (instant || reducedMotion) {
      camFlight.active = false;
      camera.zoom = framing(key);
      camera.updateProjectionMatrix();
      camera.position.copy(p.pos);
      controls.target.copy(p.target);
      controls.update();
      return;
    }

    camFlight.active = true;
    camFlight.t = 0;
    camFlight.fromZoom = camera.zoom;
    camFlight.toZoom = framing(key);
    camFlight.fromPos.copy(camera.position);
    camFlight.toPos.copy(p.pos);
    camFlight.fromTarget.copy(controls.target);
    camFlight.toTarget.copy(p.target);
  }

  // ---------- 7. 交互部件点击检视 (Raycaster) ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  canvas.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointerup', (e) => {
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moved > 6) return; // 拖拽旋转镜头不触发部件卡片

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(orrery.root.children, true);

    // 优先穿透外层透明玻璃罩，选中用户实际想看的内部精密机件
    let chosen = null;
    for (const hit of hits) {
      if (hit.object.material === orrery.mats.sapphireGlass && hits.length > 1) continue;
      if (hit.object.userData && hit.object.userData.partInfo) {
        chosen = hit.object.userData.partInfo;
        break;
      }
    }

    if (chosen) {
      showPartInfo(chosen);
      sound.playInspectChime();
    }
  });

  function showPartInfo(info) {
    partSubtitle.textContent = info.subtitle;
    partTitle.textContent = info.title;
    partSpec.textContent = info.spec;
    partDesc.textContent = info.desc;
    partCard.classList.add('is-open');
  }

  btnClosePart.addEventListener('click', () => {
    partCard.classList.remove('is-open');
  });

  // ---------- 8. UI 控件事件绑定 ----------
  function updateSoundMainBtn() {
    const anyOn = sound.musicEnabled || sound.mechEnabled;
    btnSoundMain.classList.toggle('is-active', anyOn);
    btnSoundMain.setAttribute('aria-pressed', String(anyOn));
    if (sound.musicEnabled && sound.mechEnabled) {
      btnSoundMain.textContent = '配乐 · 奏鸣中';
    } else if (sound.musicEnabled) {
      btnSoundMain.textContent = '仅配乐 · 开';
    } else if (sound.mechEnabled) {
      btnSoundMain.textContent = '仅机芯声 · 开';
    } else {
      btnSoundMain.textContent = '开启配乐';
    }
    chkMusic.checked = sound.musicEnabled;
    chkMech.checked = sound.mechEnabled;
  }

  btnSoundMain.addEventListener('click', () => {
    const on = sound.toggleAllSound();
    updateSoundMainBtn();
    showToast(on ? '已开启电影室内乐配乐与机芯擒纵声' : '已静音');
  });

  const drawers = [...document.querySelectorAll('.dock [aria-controls]')];
  const sections = [[btnAudioMixer, audioPopover], [btnGuide, guidePanel]];
  function closeSections() {
    for (const [button, panel] of sections) {
      panel.classList.remove('is-open');
      button.setAttribute('aria-expanded', 'false');
    }
  }
  function closeDrawers(restoreFocus = false) {
    closeSections();
    for (const button of drawers) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      if (!panel.hidden && restoreFocus) button.focus();
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  }
  for (const button of drawers) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.onclick = () => {
      const opening = panel.hidden;
      closeDrawers();
      partCard.classList.remove('is-open');
      if (opening) {
        panel.hidden = false;
        panel.scrollTop = 0;
        button.setAttribute('aria-expanded', 'true');
        panel.querySelector('button').focus({preventScroll:true});
      }
    };
  }
  for (const [button, panel] of sections) {
    button.onclick = () => {
      const opening = !panel.classList.contains('is-open');
      closeSections();
      if (opening) {
        button.setAttribute('aria-expanded', 'true');
        panel.classList.add('is-open');
        panel.scrollIntoView({block:'nearest'});
      }
    };
  }
  canvas.addEventListener('pointerdown', () => closeDrawers());
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeDrawers(true);
      partCard.classList.remove('is-open');
    }
  });

  chkMusic.addEventListener('change', () => {
    sound.setMusicEnabled(chkMusic.checked);
    updateSoundMainBtn();
  });

  chkMech.addEventListener('change', () => {
    sound.setMechanicsEnabled(chkMech.checked);
    updateSoundMainBtn();
  });

  sliderMusicVol.addEventListener('input', () => {
    syncRangeCSS(sliderMusicVol);
    sound.setMusicVolume(Number(sliderMusicVol.value) / 100);
  });

  sliderMechVol.addEventListener('input', () => {
    syncRangeCSS(sliderMechVol);
    sound.setMechanicsVolume(Number(sliderMechVol.value) / 100);
  });

  chapterBtns.forEach((b) => {
    b.addEventListener('click', () => {
      const ch = b.dataset.chapter;
      sound.setChapter(ch);
      updateChapterUI(ch);
      if (!sound.musicEnabled) {
        sound.setMusicEnabled(true);
        updateSoundMainBtn();
      }
      showToast('乐章切换：' + MOODS[ch].label);
    });
  });

  moodBtns.forEach((b) => {
    b.addEventListener('click', () => {
      applyMood(b.dataset.mood, true);
    });
  });

  camBtns.forEach((b) => {
    b.addEventListener('click', () => {
      flyToCamera(b.dataset.cam);
      closeDrawers(true);
    });
  });

  function setPaused(p) {
    invalidate();
    state.paused = p;
    // 遵循 modern-web-guidance (motion)：按钮文案随状态切换，不叠加 aria-pressed
    btnPause.textContent = p ? '运行' : '定格';
    btnPause.classList.toggle('is-active', p);
  }

  btnPause.addEventListener('click', () => {
    setPaused(!state.paused);
  });

  function setExplodeTarget(val, playSound = true) {
    invalidate();
    const clamped = Math.max(0, Math.min(1, val));
    const wasOpen = state.explodeTarget > 0.5;
    state.explodeTarget = clamped;
    sliderExplode.value = String(Math.round(clamped * 100));
    syncRangeCSS(sliderExplode);
    explodeReadout.textContent = Math.round(clamped * 100) + '%';
    const isOpen = clamped > 0.5;
    btnExplode.classList.toggle('is-active', isOpen);
    btnExplode.setAttribute('aria-pressed', String(isOpen));
    if (playSound && wasOpen !== isOpen) {
      sound.playExplodeSwell(isOpen);
      // 展开爆炸视图时如果当前在全景机位，自动柔和拉远以完整呈现升起的玻璃罩与顶钮！
      if (state.activeCam === 'hero') {
        flyToCamera(isOpen ? 'exploded' : 'hero');
      }
    }
  }

  btnExplode.addEventListener('click', () => {
    setExplodeTarget(state.explodeTarget > 0.5 ? 0 : 1, true);
  });

  sliderExplode.addEventListener('input', () => {
    syncRangeCSS(sliderExplode);
    const v = Number(sliderExplode.value) / 100;
    state.explodeTarget = v;
    explodeReadout.textContent = sliderExplode.value + '%';
    const isOpen = v > 0.5;
    btnExplode.classList.toggle('is-active', isOpen);
    btnExplode.setAttribute('aria-pressed', String(isOpen));
    sound.playRatchetClick(false);
  });

  function setXRay(on) {
    invalidate();
    state.xray = on;
    orrery.setXRayMode(on);
    btnXRay.classList.toggle('is-active', on);
    btnXRay.setAttribute('aria-pressed', String(on));
  }

  btnXRay.addEventListener('click', () => {
    setXRay(!state.xray);
    sound.playInspectChime(state.xray ? 1.25 : 0.85);
  });

  function setDomeVisible(v) {
    invalidate();
    state.domeVisible = v;
    orrery.domeGroup.visible = v;
    btnDome.classList.toggle('is-active', v);
    btnDome.setAttribute('aria-pressed', String(v));
  }

  btnDome.addEventListener('click', () => {
    setDomeVisible(!state.domeVisible);
  });

  // 时光流速滑块（支持 -10x 倒流 至 +10x 加速）
  sliderSpeed.addEventListener('input', () => {
    syncRangeCSS(sliderSpeed);
    const v = Number(sliderSpeed.value);
    state.speed = v;
    state.syncRealTime = false;
    btnSyncNow.classList.remove('is-active');
    speedReadout.textContent = (v >= 0 ? '+' : '') + v.toFixed(1) + '×';
    sliderSpeed.setAttribute('aria-valuetext', speedReadout.textContent);
    sound.playRatchetClick(v < 0);
  });

  // 实时北京时间与节气星象同步
  btnSyncNow.addEventListener('click', () => {
    state.syncRealTime = !state.syncRealTime;
    btnSyncNow.classList.toggle('is-active', state.syncRealTime);
    if (state.syncRealTime) {
      state.speed = 1.0;
      sliderSpeed.value = '1';
      syncRangeCSS(sliderSpeed);
      speedReadout.textContent = '实时 1.0×';
      setPaused(false);
      // 将 simTime 对齐当前真实年内天数，使节气指针落到真实当期节气！
      const now = new Date();
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      const dayOfYear = (now - startOfYear) / 86400000;
      // 春分约在每年第 79 天
      const termPhase = (((dayOfYear - 79) / 365.2422) % 1 + 1) % 1;
      state.simTime = (termPhase * Math.PI * 2) / 0.085;
      showToast('已校准至当前北京时间与当期节气');
      sound.playInspectChime(1.1);
    } else {
      speedReadout.textContent = '+1.0×';
    }
  });

  // 手动上链加速（按住或点按均注入机械飞轮动能！）
  let windingHeld = false;
  const triggerWindPulse = () => {
    state.windBoost = Math.min(14.0, state.windBoost + 5.5);
    if (state.paused) setPaused(false);
    sound.playRatchetClick(false);
  };
  btnWind.addEventListener('pointerdown', () => {
    windingHeld = true;
    triggerWindPulse();
  });
  window.addEventListener('pointerup', () => {
    windingHeld = false;
  });

  // 高清拓印 PNG 导出（含朱砂印章与刊物题跋）
  btnStamp.addEventListener('click', () => {
    composer.render();
    const w = canvas.width;
    const h = canvas.height;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.drawImage(canvas, 0, 0);

    // 底部典雅黑金暗条与题跋
    const pad = Math.round(Math.min(w, h) * 0.036);
    const sealSize = Math.round(Math.min(w, h) * 0.068);
    ctx.strokeStyle = 'rgba(218, 181, 109, 0.42)';
    ctx.lineWidth = Math.max(2, Math.round(w * 0.0014));
    ctx.strokeRect(pad * 0.7, pad * 0.7, w - pad * 1.4, h - pad * 1.4);

    // 左下题跋
    ctx.fillStyle = 'rgba(245, 232, 204, 0.92)';
    ctx.font = `700 ${Math.round(sealSize * 0.44)}px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif`;
    ctx.fillText('渾天 · 精密天文機芯', pad * 1.2, h - pad * 1.65);

    ctx.fillStyle = 'rgba(205, 178, 126, 0.78)';
    ctx.font = `500 ${Math.round(sealSize * 0.24)}px ui-monospace, Menlo, monospace`;
    ctx.fillText(`BOOE.XYZ · ${termReadout.textContent} · ${clockReadout.textContent}`, pad * 1.2, h - pad * 1.12);

    // 右下朱砂方印「止一」
    const sx = w - pad * 1.2 - sealSize;
    const sy = h - pad * 1.1 - sealSize;
    ctx.fillStyle = '#b93b2c';
    ctx.fillRect(sx, sy, sealSize, sealSize);
    ctx.strokeStyle = 'rgba(246, 224, 182, 0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 4, sy + 4, sealSize - 8, sealSize - 8);
    ctx.fillStyle = '#f7ecd6';
    ctx.font = `900 ${Math.round(sealSize * 0.44)}px "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('止一', sx + sealSize / 2, sy + sealSize / 2 + 1);

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `huntian-orrery-${Date.now()}.png`;
    a.click();
    showToast('已拓印高清天文机芯画幅 PNG');
    sound.playInspectChime(1.2);
  });

  // 键盘快捷键
  window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('static') || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      setPaused(!state.paused);
    } else if (e.key === 'e' || e.key === 'E') {
      setExplodeTarget(state.explodeTarget > 0.5 ? 0 : 1, true);
    } else if (e.key === 'x' || e.key === 'X') {
      setXRay(!state.xray);
    } else if (e.key === 'g' || e.key === 'G') {
      setDomeVisible(!state.domeVisible);
    } else if (e.key === 'm' || e.key === 'M') {
      sound.toggleAllSound();
      updateSoundMainBtn();
    } else if (e.key === '1') flyToCamera('hero');
    else if (e.key === '2') flyToCamera('tourbillon');
    else if (e.key === '3') flyToCamera('celestial');
    else if (e.key === '4') flyToCamera('top');
  });

  // 窗口尺寸响应
  window.addEventListener('resize', () => {
    invalidate();
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    const zoom = framing(state.activeCam === 'hero' && state.explodeTarget > 0.5 ? 'exploded' : state.activeCam);
    if (camFlight.active) camFlight.toZoom = zoom;
    else camera.zoom = zoom;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
    studioDust.material.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  });

  // ---------- 9. 初始化布光、滑块变量与实时时钟显示 ----------
  flyToCamera('hero', true);
  applyMood('study', true);
  [sliderSpeed, sliderExplode, sliderMusicVol, sliderMechVol].forEach(syncRangeCSS);
  setPaused(state.paused);
  updateSoundMainBtn();

  // 更新实时北京时间与节气显示
  function updateClockHUD(solarTermIndex) {
    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const hh = pad2(now.getHours());
    const mm = pad2(now.getMinutes());
    const ss = pad2(now.getSeconds());
    clockReadout.textContent = state.syncRealTime
      ? `CST ${hh}:${mm}:${ss}`
      : `T ${state.simTime >= 0 ? '+' : ''}${state.simTime.toFixed(1)}s`;
    termReadout.textContent = '节气 · ' + SOLAR_TERMS[solarTermIndex % 24];
  }

  // ---------- 10. 主渲染循环 ----------
  const clock = new THREE.Clock();
  let realTime = 0;
  let hudTickAcc = 0;

  function animate() {
    frame = null;
    const dt = Math.min(clock.getDelta(), 0.05);
    realTime += dt;

    // 手动上链动量持续衰减
    if (windingHeld) {
      state.windBoost = Math.min(14.0, state.windBoost + dt * 16.0);
      sound.playRatchetClick(false);
    } else {
      state.windBoost *= Math.exp(-dt * 2.4);
      if (state.windBoost < 0.02) state.windBoost = 0;
    }

    // 推进机械与天体模拟时间
    const effectiveSpeed = state.paused ? 0 : state.speed + state.windBoost;
    state.simTime += dt * effectiveSpeed;

    // 爆炸视图丝滑插值
    if (reducedMotion) state.explodeCurrent = state.explodeTarget;
    else state.explodeCurrent += (state.explodeTarget - state.explodeCurrent) * (1 - Math.exp(-dt * 6.5));

    // 电影运镜平滑飞行
    if (camFlight.active) {
      camFlight.t = Math.min(1, camFlight.t + dt / camFlight.dur);
      const ease = 1 - Math.pow(1 - camFlight.t, 3);
      camera.zoom = THREE.MathUtils.lerp(camFlight.fromZoom, camFlight.toZoom, ease);
      camera.updateProjectionMatrix();
      camera.position.lerpVectors(camFlight.fromPos, camFlight.toPos, ease);
      controls.target.lerpVectors(camFlight.fromTarget, camFlight.toTarget, ease);
      if (camFlight.t >= 1) camFlight.active = false;
    }
    controls.update();

    // 更新 3D 天文机芯
    const { tickEvent, solarTermIndex } = orrery.update(
      state.simTime,
      realTime,
      state.explodeCurrent,
      effectiveSpeed
    );

    // 触发与摆轮严格同步的物理擒纵嘀嗒声
    if (tickEvent !== 0 && !state.paused) {
      sound.playEscapementTick(tickEvent, effectiveSpeed);
    }

    // 喂给配乐引擎的实时动态参数
    sound.updateDynamics({
      speedMultiplier: effectiveSpeed,
      paused: state.paused,
      explodeFactor: state.explodeCurrent
    });

    // 更新浮尘与胶片颗粒着色器
    studioDust.material.uniforms.uTime.value = realTime;
    cinematicPass.uniforms.uTime.value = realTime;

    hudTickAcc += dt;
    if (hudTickAcc > 0.12) {
      hudTickAcc = 0;
      updateClockHUD(solarTermIndex);
    }

    composer.render();
    if (!reducedMotion || !state.paused) invalidate();
  }

  function syncVisibility() {
    const stopped = document.hidden || document.body.classList.contains('static');
    sound.setBackgrounded(stopped);
    if (stopped) {
      cancelAnimationFrame(frame);
      frame = null;
      windingHeld = false;
      clock.stop();
    } else if (frame === null) {
      clock.start();
      invalidate();
    }
  }
  document.addEventListener('visibilitychange', syncVisibility);
  canvas.addEventListener('webglcontextlost', syncVisibility);

  // 隐藏加载遮罩并开始首帧渲染
  updateClockHUD(orrery.update(state.simTime, 0, 0, 1).solarTermIndex);
  composer.render();
  if (loadingOverlay) {
    loadingOverlay.classList.add('is-done');
    setTimeout(() => loadingOverlay.remove(), 650);
  }
  ready = true;
  controls.addEventListener('change', invalidate);
  if (!reducedMotion) syncVisibility();

  // 供调试与多角度视觉巡检使用的只读/受控句柄
  window.__ORRERY__ = {
    setMood: (m) => applyMood(m, true),
    setCamera: (k) => flyToCamera(k, true),
    setExplode: (v) => {
      state.explodeTarget = v;
      state.explodeCurrent = v;
      setExplodeTarget(v, false);
      if (v > 0.5) flyToCamera('exploded', true);
    },
    setXRay: (on) => setXRay(on),
    setDome: (on) => setDomeVisible(on),
    showPart: (idx) => {
      const sample = [
        {
          title: '飞行陀飞轮与瑞士马式擒纵机构',
          subtitle: 'FLYING TOURBILLON & ESCAPEMENT',
          spec: '2.5Hz 自由摆轮 · 烤蓝钢阿基米德游丝 · 15 齿勾齿擒纵轮',
          desc: '置于正面黄金视窗的镂空陀飞轮笼架每 60 秒自转一周以抵消重力误差；内部 12 颗微调金螺丝摆轮带动烤蓝钢游丝呼吸伸缩，声学引擎与之逐拍同步。'
        }
      ][idx || 0];
      showPartInfo(sample);
    },
    getState: () => ({ ...state })
  };
})();
