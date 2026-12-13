import * as THREE from 'three';

// ---------- 1. 太阳沸腾光球层 GLSL 着色器（颗粒对流 + 临边昏暗） ----------
export function createSunSurfaceMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.06 + vec3(1.7, 9.2, 4.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = normalize(vPos) * 4.2;
        float t = uTime * 0.32;
        float q = fbm(p + vec3(t, -t * 0.6, t * 0.4));
        float gran = fbm(p * 1.9 + vec3(q * 2.1, t * 0.7, -q * 1.5));
        float flare = smoothstep(0.56, 0.88, gran);

        // 太阳黑子微暗斑
        float spots = smoothstep(0.24, 0.34, q);

        // 物理临边昏暗 + 日冕边缘炽亮
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(ndv, 0.45);
        float rimGlow = pow(1.0 - ndv, 3.2);

        vec3 deepAmber = vec3(0.95, 0.30, 0.05);
        vec3 warmGold = vec3(1.65, 0.92, 0.28);
        vec3 hotCore = vec3(2.45, 2.05, 1.25);

        vec3 col = mix(deepAmber, warmGold, gran * 0.85 + 0.15);
        col = mix(col, hotCore, flare * 0.72 * limb);
        col *= mix(0.62, 1.0, spots);
        col = mix(deepAmber * 1.45, col, limb * 0.78 + 0.22);
        col += vec3(1.85, 0.72, 0.18) * rimGlow * 1.15;

        gl_FragColor = vec4(col * uIntensity, 1.0);
      }
    `
  });
}

// ---------- 2. 体积日冕光晕壳 (Additive Fresnel Corona) ----------
export function createSunCoronaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorInner: { value: new THREE.Color(0xffc864) },
      uColorOuter: { value: new THREE.Color(0xd94816) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;

      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        // 柔和径向羽化光晕，彻底消除硬球壳边缘感
        float radialFalloff = pow(ndv, 2.15);
        float angle = atan(vPos.y, vPos.x);
        float rays = 0.84 + 0.16 * sin(angle * 8.0 + uTime * 1.1) * cos(vPos.z * 4.5 - uTime * 0.8);
        vec3 col = mix(uColorOuter, uColorInner, pow(ndv, 0.75)) * 1.45;
        float alpha = radialFalloff * rays * 0.72;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide
  });
}

// ---------- 3. 地球实时昼夜晨昏线 + 夜面城市星火 + 瑞利大气着色器 ----------
export function createEarthShaderMaterial(earthMaps) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: earthMaps.dayMap },
      uNightMap: { value: earthMaps.nightMap },
      uSpecMap: { value: earthMaps.specMap },
      uSunWorldPos: { value: new THREE.Vector3(0, 3.25, 0) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uSpecMap;
      uniform vec3 uSunWorldPos;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunWorldPos - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(L + V);

        float ndl = dot(N, L);
        float dayFactor = smoothstep(-0.14, 0.24, ndl);
        float twilight = exp(-pow((ndl + 0.02) * 6.5, 2.0));

        vec3 dayCol = texture2D(uDayMap, vUv).rgb;
        vec3 nightLights = texture2D(uNightMap, vUv).rgb;
        float oceanSpec = texture2D(uSpecMap, vUv).r;

        // 昼面真实光照 + 海洋镜面太阳反光
        float diff = max(ndl, 0.0);
        float spec = pow(max(dot(N, H), 0.0), 34.0) * oceanSpec * 0.65 * dayFactor;
        vec3 litDay = dayCol * (0.14 + diff * 1.18) + vec3(1.0, 0.94, 0.82) * spec;

        // 晨昏线琥珀晚霞带
        litDay += vec3(0.85, 0.34, 0.14) * twilight * 0.28;

        // 夜面幽暗深蓝 + 温暖城市灯火
        vec3 litNight = dayCol * 0.055 + nightLights * 1.85;

        vec3 col = mix(litNight, litDay, dayFactor);

        // 瑞利散射蔚蓝大气边光
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        col += vec3(0.32, 0.64, 1.0) * fresnel * (0.28 + dayFactor * 0.52);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// ---------- 4. 行星通用大气层边缘光壳 ----------
export function createAtmosphereShellMaterial(colorHex = 0x66aaff, power = 3.2, intensity = 0.65) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uIntensity: { value: intensity }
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
      uniform float uPower;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fres = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0), uPower);
        gl_FragColor = vec4(uColor * uIntensity * 1.4, fres * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

// ---------- 5. 书房光束中的金色浮尘微粒 (Volumetric Atelier Dust) ----------
export function createStudioDustSystem(count = 420) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const r = 1.6 + Math.random() * 9.5;
    const theta = Math.random() * Math.PI * 2;
    const y = -0.6 + Math.random() * 8.2;
    pos[i * 3] = Math.cos(theta) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(theta) * r;

    seeds[i * 3] = Math.random() * 6.283;
    seeds[i * 3 + 1] = 0.4 + Math.random() * 1.1;
    seeds[i * 3 + 2] = 0.3 + Math.random() * 0.7;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xf6d899) },
      uOpacity: { value: 0.48 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * 0.25 * aSeed.y + aSeed.x;
        p.x += sin(t) * 0.28;
        p.y += cos(t * 0.7 + aSeed.x) * 0.22;
        p.z += sin(t * 0.85 - aSeed.x) * 0.28;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((18.0 * aSeed.z * uPixelRatio) / max(-mv.z, 1.0), 1.5, 6.5);
        vAlpha = (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.1 + aSeed.x * 3.0))) * smoothstep(22.0, 5.0, -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float soft = smoothstep(0.5, 0.04, d);
        gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

// ---------- 6. 徕卡微距电影后期着色器（柔和暗角 + 细微胶片颗粒 + 极微色散） ----------
export const CinematicFinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.36 },
    uGrain: { value: 0.018 },
    uAberration: { value: 0.0012 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = centered * dist * uAberration;

      float r = texture2D(tDiffuse, vUv + dir).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir).b;
      vec3 col = vec3(r, g, b);

      // 柔和相机暗角
      float vig = 1.0 - smoothstep(0.42, 1.08, dist * 1.38);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // 细微胶片微粒
      float grain = (rand(vUv * 850.0 + fract(uTime)) - 0.5) * uGrain;
      col += grain;

      gl_FragColor = vec4(col, 1.0);
    }
  `
};
