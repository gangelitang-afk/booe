import { common, skyVertex, skyFragment, seaVertex, seaFragment } from './light.js';

const pointVertex = `
uniform float density;
out vec4 pigment;
float hash(float n){return fract(sin(n)*4382.398);}
void main(){
  float id=float(gl_VertexID);
  vec3 r=vec3(hash(id+12.8),hash(id*9.2),hash(id*.33));
  float k=r.z*r.z;
  vec2 p=vec2(fract(r.x+drift*.012*(.3+k))*2.5-1.25,r.y);
  p.y+=.025*sin(31.*r.x+time*.45)+.021*cos(11.*p.x+drift);
  p-=eye.xy*(k+.54);
  float size=(.8+3.1*k);
  float shine=pow(.5+.5*sin(48.*r.y+time*(1.+2.*r.x)),3.);
  vec3 tint=gilt();
  float opacity=shine*.83*smoothstep(.21,.63,p.y);
  if(p.y<.28){
    opacity=shine*(.48+hour.z*.52)*(1.-smoothstep(.09,.31,p.y));
    size*=.59;
  }
  if(gl_VertexID<650){
    vec4 tap=strikes[gl_VertexID%5];
    float age=time-tap.z;
    float angle=r.x*6.283+age*.72;
    float l=(1.-exp(-age*1.38))*(.03+.23*r.y);
    p=tap.xy+vec2(cos(angle)*l,sin(angle)*l*.54-age*.11*k);
    opacity=tap.w*exp(-age*.97)*(.73+shine);
    size*=1.43;
  }
  gl_Position=project(p);
  gl_PointSize=density*size*eye.z;
  pigment=vec4(tint*1.4,opacity);
}`;
const pointFragment = `
in vec4 pigment;
out vec4 color;
void main(){
  vec2 v=abs(gl_PointCoord-.5);
  float r=length(v);
  color=vec4(pigment.rgb,pigment.a*(1.-smoothstep(.03,.49,r)));
}`;

// Hinged, tapered primaries. A click launches another flock from that
// point with a spreading formation and a delayed downstroke per bird.
function flock(state) {
  const vertices = [];
  function bird(x, y, s, phase, alpha, sign) {
    const lift = Math.sin(phase),
      tip = Math.sin(phase - 0.63);
    function shape(tone, ...points) {
      for (let j = 1; j < points.length - 1; j++) {
        for (const [a, b] of [points[0], points[j], points[j + 1]])
          vertices.push(x + a * s * sign, y + b * s, tone, alpha);
      }
    }
    shape(0.09, [-1, 0.11], [-0.14, -0.13], [0.65, -0.09], [1.15, -0.19], [0.8, 0.01], [-0.21, 0.09]);
    for (const side of [-1, 1]) {
      const a = side * 0.64 - 0.14,
        b = lift * 0.66 - 0.25;
      const c = side * 1.32 - 0.37,
        d = b + tip * 0.68 + 0.13;
      shape(side < 0 ? 0.16 : 0.3, [0.27, 0], [a, b - 0.06], [a + 0.06, b + 0.16], [-0.4, 0.07]);
      shape(0.05, [a, b - 0.06], [c, d], [c + 0.24, d + 0.18], [a + 0.06, b + 0.16]);
    }
  }
  const { time, eye, portrait } = state;
  for (let i = 0; i < 10; i++) {
    let dx = ((time * 0.012 + 1.12) % 2.76) - 1.29;
    let x =
      dx * (1 - portrait * 0.54) + portrait * 0.127 - i * 0.024 * (1 - portrait * 0.46) - eye[0] * 0.44;
    let y =
      0.279 -
      portrait * 0.059 +
      Math.sin(i * 4.23) * 0.026 +
      (i % 2) * 0.008 +
      Math.sin(time * 0.27 + i) * 0.008 -
      eye[1] * 0.44;
    bird(x, y, 0.0047 + (i % 4) * 0.0022, time * 3.4 + i * 7.2, 0.87, 1);
  }
  for (const [x, y, t, power] of state.strikes) {
    const age = time - t;
    if (age >= 6 || power < 0.9) continue;
    for (let i = 0; i < 6; i++) {
      const sign = x < 0 ? 1 : -1;
      bird(
        x + sign * (age * (0.08 + i * 0.018) + 0.024 * Math.sin(i * 7)),
        y - (1 - Math.exp(-age * 0.92)) * (0.12 + 0.12 * Math.sin(i * 7)) - 0.038 * age,
        0.007 + 0.003 * (i % 3),
        age * 5 + i,
        Math.min(1, age * 4, (6 - age) * 0.7),
        sign,
      );
    }
  }
  return new Float32Array(vertices);
}

export async function createScene(canvas) {
  const names = ['haze', 'ridge0', 'ridge1', 'ridge2'];
  const images = await Promise.all(
    names.map(async (name) => {
      const image = new Image();
      image.src = new URL('./' + name + '.webp', import.meta.url);
      await image.decode();
      return image;
    }),
  );
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) throw Error('需要 WebGL 2');
  images.forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, i ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
  });
  function program(v, f) {
    const pr = gl.createProgram();
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const sh = gl.createShader(kind);
      gl.shaderSource(sh, common + code);
      gl.compileShader(sh);
      gl.attachShader(pr, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(pr);
    return pr;
  }
  const sky = program(skyVertex, skyFragment);
  const sea = program(seaVertex, seaFragment);
  const gold = program(pointVertex, pointFragment);
  const birds = program(
    `
    layout(location=0) in vec4 bird;
    out vec4 plumage;
    void main(){
      gl_Position=project(bird.xy);
      plumage=vec4(mix(shade(),vec3(.88,.76,.58),bird.z+hour.z*.62),bird.w);
    }`,
    `in vec4 plumage; out vec4 color; void main(){color=plumage;}`,
  );
  const locations = new Map();
  for (const pr of [sky, sea, gold, birds]) {
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS))
      throw Error(
        gl.getProgramInfoLog(pr) +
          gl
            .getAttachedShaders(pr)
            .map((s) => gl.getShaderInfoLog(s))
            .join(' '),
      );
    gl.useProgram(pr);
    const loc = {};
    for (const key of [
      'hour',
      'eye',
      'orb',
      'viewport',
      'strikes',
      'time',
      'drift',
      'portrait',
      'density',
    ])
      loc[key] = gl.getUniformLocation(pr, key);
    locations.set(pr, loc);
    ['haze', 'farRock', 'midRock', 'nearRock'].forEach((key, i) =>
      gl.uniform1i(gl.getUniformLocation(pr, key), i),
    );
  }
  function mesh(stride) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, stride, gl.FLOAT, false, 0, 0);
    return { vao, vbo };
  }
  const flight = mesh(4);
  function grid(nx, ny) {
    const { vao } = mesh(2);
    const points = new Float32Array((nx + 1) * (ny + 1) * 2);
    const indices = new Uint32Array((2 * (nx + 1) + 1) * ny);
    let k = 0,
      l = 0;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        points[k++] = i / nx;
        points[k++] = j / ny;
        if (j < ny) {
          indices[l++] = j * (nx + 1) + i;
          indices[l++] = (j + 1) * (nx + 1) + i;
        }
      }
      if (j < ny) indices[l++] = 0xffffffff;
    }
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return { vao, count: l };
  }
  const grids = [grid(160, 100), grid(330, 194)];
  // On slow devices reuse the distant mist across several crest updates.
  // Never reuse it when the view, light or export dimensions change.
  const cache = gl.createFramebuffer(),
    layer = gl.createRenderbuffer();
  let cachedView = '',
    strip = 0,
    cw = 0,
    ch = 0;
  function background(state, w, h, low) {
    if (!low) {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    const view = [...state.hour, ...state.eye, ...state.orb, state.portrait, ...state.viewport].join(',');
    if (w !== cw || h !== ch) {
      cw = w;
      ch = h;
      gl.bindRenderbuffer(gl.RENDERBUFFER, layer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cache);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, layer);
      cachedView = '';
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, cache);
    // Sweep across the haze like a rolling shutter instead of stalling
    // every few frames. A moving camera always gets a full refresh.
    if (view === cachedView) {
      const start = Math.floor((strip * w) / 8);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(start, 0, Math.floor(((strip + 1) * w) / 8) - start, h);
      strip = (strip + 1) % 8;
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    cachedView = view;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  return function draw(state, width, height, quality) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    function use(pr) {
      gl.useProgram(pr);
      const loc = locations.get(pr);
      gl.uniform3fv(loc.hour, state.hour);
      gl.uniform3fv(loc.eye, state.eye);
      gl.uniform2fv(loc.orb, state.orb);
      gl.uniform2fv(loc.viewport, state.viewport);
      gl.uniform4fv(loc.strikes, state.strikes.flat());
      for (const key of ['time', 'drift', 'portrait']) gl.uniform1f(loc[key], state[key]);
      gl.uniform1f(loc.density, height / 800 / state.viewport[1]);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    use(sky);
    background(state, width, height, quality === 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (!grids[quality]) grids[quality] = grid(690, 360);
    const geo = grids[quality];
    use(sea);
    gl.bindVertexArray(geo.vao);
    gl.drawElements(gl.TRIANGLE_STRIP, geo.count, gl.UNSIGNED_INT, 0);
    use(birds);
    const wings = flock(state);
    gl.bindVertexArray(flight.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, flight.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, wings, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, wings.length / 4);
    gl.bindVertexArray(null);
    use(gold);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, [1560, 3260, 3260][quality]);
  };
}
