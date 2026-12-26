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
    // Advection along a sheared current with two counter-rotating eddies.
    float a=age*(.74+.42*r.y);
    float rad=(1.-exp(-a*1.65))*(.016+.185*r.y);
    float angle=r.x*6.283+sin(4.*a+r.z)*.48+a*(r.z>.53?1.7:-1.1);
    vec2 eddy=vec2(cos(angle),.53*sin(angle))*rad;
    float side=tap.x<0.?1.:-1.;
    p=tap.xy+eddy+vec2(side*a*(.055+.09*k),-.088*a*(.43+k));
    p.y+=.033*(sin(24.*p.x+2.*a)-sin(24.*tap.x))*smoothstep(0.,.45,a);
    opacity=tap.w*exp(-age*.86)*(.62+shine)*smoothstep(0.,.13,age);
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

// Each bird is one instance. Tapered strokes stay continuous even when
// a distant wing becomes narrower than a screen pixel.
const birdVertex = `
layout(location=0) in vec4 bird;
layout(location=1) in float phase;
out vec2 local;
out vec3 motion;
void main(){
  vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-2.;
  local=v;
  motion=vec3(sin(phase),sin(phase-.72),bird.w);
  gl_Position=project(bird.xy+v*vec2(bird.z,abs(bird.z)));
}`;
const birdFragment = `
in vec2 local;
in vec3 motion;
out vec4 color;
float brush(vec2 a,vec2 b,float base,float tip){
  vec2 v=b-a;
  float u=clamp(dot(local-a,v)/dot(v,v),0.,1.);
  return length(local-a-u*v)-mix(base,tip,u);
}
void main(){
  float widthAA=.65*fwidth(local.x);
  float d=brush(vec2(-.61,.105),vec2(.19,0),.022,.105);
  d=min(d,brush(vec2(.19,0),vec2(.67,-.135),.081,.012));
  for(int i=-1;i<=1;i+=2){
    float side=float(i);
    vec2 joint=vec2(side*.65-.04,motion.x*.52-.32);
    vec2 wrist=joint+vec2(side*.32-.09,motion.y*.21+.01);
    vec2 end=wrist+vec2(side*.48-.15,motion.y*.43+.18);
    d=min(d,brush(vec2(.01,0),joint,.097,.111));
    d=min(d,brush(joint,wrist,.111,.084));
    d=min(d,brush(wrist,end,.084,.003));
  }
  vec3 feather=mix(shade(),vec3(.84,.77,.62),.072+hour.z*.53);
  if(motion.z<0.) feather=vec3(1.,.974,.864);
  color=vec4(feather,abs(motion.z)*(1.-smoothstep(-widthAA,widthAA,d)));
}`;
function flock(state, vertices) {
  let count = 0;
  function bird(x, y, s, phase, alpha, sign) {
    vertices[count++] = x;
    vertices[count++] = y;
    vertices[count++] = s * sign;
    vertices[count++] = alpha;
    vertices[count++] = phase;
  }
  const { time, eye, portrait } = state;
  const dx = ((time * 0.012 + 1.12) % 2.76) - 1.29;
  for (let i = 0; i < 10; i++) {
    let x =
      dx * (1 - portrait * 0.54) + portrait * 0.127 - i * 0.024 * (1 - portrait * 0.46) - eye[0] * 0.44;
    let y =
      0.269 -
      portrait * 0.054 +
      Math.sin(i * 4.23) * 0.026 +
      (i % 2) * 0.008 +
      Math.sin(time * 0.27 + i) * 0.008 -
      eye[1] * 0.44;
    bird(x, y, 0.0047 + (i % 4) * 0.0022, time * 3.4 + i * 7.2, 0.87, 1);
  }
  for (let j = 0; j < state.strikes.length; j++) {
    const hit = state.strikes[j];
    const age = time - hit[2];
    if (age >= 6 || hit[3] < 0.9) continue;
    const x = hit[0], y = hit[1];
    for (let i = 0; i < 6; i++) {
      const sign = x < 0 ? 1 : -1;
      const flight = age - i * 0.065;
      if (flight <= 0) continue;
      const climb = 1 - Math.exp(-flight * 1.4);
      bird(
        x + sign * (flight * (0.099 + i * 0.014) + 0.036 * Math.sin(i * 7 + flight)),
        y - climb * (0.09 + Math.max(0, y - 0.47) * 0.55 + 0.046 * Math.sin(i * 4)) -
          0.04 * flight + 0.021 * Math.sin(flight * 2 + i),
        (0.007 + 0.0028 * (i % 3)) * (1 - 0.08 * flight),
        flight * 4.6 + 2.2 * climb + i,
        Math.min(1, flight * 4, (6 - age) * 0.7),
        sign,
      );
    }
  }
  // Negative opacity selects the ivory flock. Bank around the eaves, then
  // follow the tangent out across the valley, opening up the formation.
  for (let i = 0; i < 7; i++) {
    const t = state.chime - .18 - i * .165;
    if (t <= 0) continue;
    const angle = 2.32 * Math.min(t, 1.34);
    const radius = (.081 + i * .003) * Math.min(1, .52 + t);
    const glide = Math.max(0, t - 1.34);
    const x = state.tower[0] + Math.sin(angle) * radius - glide * (.204 - i * .007);
    const y = state.tower[1] - .025 - .084 * t + radius * .235 * Math.cos(angle)
      + .012 * Math.sin(t * 2.5 + i * 4.1) + glide * .044;
    bird(x, y, (.008 + i % 3 * .002) * (1 - .075 * t), t * 5 + i * 2.1,
      -Math.min(1, t * 3, (6 - state.chime) * .82), angle < 1.57 ? 1 : -1);
  }
  return count / 5;
}

export async function createScene(canvas) {
  const names = ['haze', 'ridge0', 'ridge1', 'ridge2', 'pavilion'];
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
  const releases = [];
  function allocate(type) {
    const handle = gl['create' + type]();
    if (!handle) throw Error('WebGL allocation failed: ' + type);
    releases.push(() => gl['delete' + type](handle));
    return handle;
  }
  function dispose() {
    gl.useProgram(null);
    gl.bindVertexArray(null);
    while (releases.length) releases.pop()();
  }
  try {
    return { draw: renderer(canvas, gl, images, allocate), dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

function renderer(canvas, gl, images, allocate) {
  images.forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, allocate('Texture'));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, i ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
  });
  function program(v, f) {
    const pr = allocate('Program');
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
  const birds = program(birdVertex, birdFragment);
  const imprint = program(skyVertex, `in vec2 uv;
    uniform sampler2D image;
    uniform bool flip;
    out vec4 color;
    void main(){ color=texture(image,vec2(uv.x,flip ? 1.-uv.y : uv.y)); }`);
  const locations = new Map();
  for (const pr of [sky, sea, gold, birds, imprint]) {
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
    const count = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const key = gl.getActiveUniform(pr, i).name.replace(/\[0\]$/, '');
      loc[key] = gl.getUniformLocation(pr, key);
      const unit = ['haze', 'farRock', 'midRock', 'nearRock', 'pavilion'].indexOf(key);
      if (unit >= 0) gl.uniform1i(loc[key], unit);
    }
    locations.set(pr, loc);
  }
  const { image: source, flip } = locations.get(imprint);
  const paper = allocate('Texture');
  function sign(mark, width, height) {
    gl.useProgram(imprint);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, paper);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mark);
    gl.uniform1i(source, 7);
    gl.uniform1i(flip, 0);
    gl.viewport(Math.round(width * .048), Math.round(height * .924) - mark.height,
      mark.width, mark.height);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function mesh(stride) {
    const vao = allocate('VertexArray');
    gl.bindVertexArray(vao);
    const vbo = allocate('Buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, stride, gl.FLOAT, false, 0, 0);
    return { vao, vbo };
  }
  const flight = mesh(4);
  const wings = new Float32Array((10 + 6 * 5 + 7) * 5);
  gl.bufferData(gl.ARRAY_BUFFER, wings.byteLength, gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
  gl.vertexAttribDivisor(0, 1);
  gl.vertexAttribDivisor(1, 1);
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
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, allocate('Buffer'));
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return { vao, count: l };
  }
  const grids = [grid(160, 100), grid(330, 194)];
  // On slow devices paint a frozen instant of the sky into a second
  // texture over six frames. Swap only complete frames: no moving seams.
  const layers = [5, 6].map((unit) => ({
    unit, texture: allocate('Texture'), target: allocate('Framebuffer'),
  }));
  const view = new Float64Array(11);
  const cachedView = new Float64Array(11);
  let front = 0, strip = 0, valid = false, cw = 0, ch = 0;
  function prepareLayers(w, h) {
    for (const {unit, texture, target} of layers) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!complete) return false;
    }
    valid = false;
    cw = w;
    ch = h;
    return true;
  }
  let skyTime, skyDrift, skyStars;
  function background(state, w, h, low) {
    const latest = state.strikes[4];
    const movingMist = latest[3] && state.time - latest[2] < 3.6;
    if (!low || state.chime >= 0 || state.meteor[3] || movingMist || ((cw !== w || ch !== h) && !prepareLayers(w, h))) {
      valid = false;
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    view.set(state.hour);
    view.set(state.eye, 3);
    view.set(state.orb, 6);
    view[8] = state.portrait;
    view.set(state.viewport, 9);
    let refresh = !valid;
    for (let i = 0; i < view.length && !refresh; i++) refresh = view[i] !== cachedView[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, layers[1 - front].target);
    if (!refresh) {
      if (!strip) {
        skyTime = state.time;
        skyDrift = state.drift;
        skyStars = state.starlight;
      }
      gl.uniform1f(locations.get(sky).time, skyTime);
      gl.uniform1f(locations.get(sky).drift, skyDrift);
      gl.uniform1f(locations.get(sky).starlight, skyStars);
      // Past z=.08 the sheet is opaque. Bound its lowest possible
      // horizon with the maximum swell, including camera tilt and zoom.
      const horizon = 0.5 + (0.15 - state.eye[1] * 0.81) * state.eye[2] / state.viewport[1];
      const bottom = Math.max(0, Math.floor(h * (1 - horizon)));
      const x = Math.floor(strip * w / 6);
      strip++;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, bottom, Math.floor(strip * w / 6) - x, h - bottom);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (refresh || strip === 6) {
      front = 1 - front;
      strip = 0;
      cachedView.set(view);
      valid = true;
    }
    // Use a textured draw instead of blitting to a discarded back buffer.
    gl.useProgram(imprint);
    gl.uniform1i(source, layers[front].unit);
    gl.uniform1i(flip, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const taps = new Float32Array(20);
  function use(pr, state) {
    gl.useProgram(pr);
    const loc = locations.get(pr);
    gl.uniform3fv(loc.hour, state.hour);
    gl.uniform3fv(loc.eye, state.eye);
    gl.uniform2fv(loc.viewport, state.viewport);
    if (pr === birds) return;
    gl.uniform4fv(loc.strikes, taps);
    gl.uniform1f(loc.time, state.time);
    gl.uniform1f(loc.drift, state.drift);
    if (pr === gold) return;
    gl.uniform2fv(loc.orb, state.orb);
    gl.uniform1f(loc.portrait, state.portrait);
    if (pr === sky) {
      gl.uniform2fv(loc.towerBase, state.tower);
      gl.uniform1f(loc.chime, state.chime);
      gl.uniform4fv(loc.meteor, state.meteor);
      gl.uniform1f(loc.starlight, state.starlight);
    }
  }
  return function draw(state, width, height, quality, mark) {
    if (gl.isContextLost()) {
      if (quality === 2) throw Error('WebGL context lost');
      return;
    }
    for (let i = 0; i < state.strikes.length; i++) taps.set(state.strikes[i], 4 * i);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (quality === 2 && (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height))
      throw Error('4K render target unavailable');
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    use(sky, state);
    background(state, width, height, quality === 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (!grids[quality]) grids[quality] = grid(690, 360);
    const geo = grids[quality];
    use(sea, state);
    gl.bindVertexArray(geo.vao);
    gl.drawElements(gl.TRIANGLE_STRIP, geo.count, gl.UNSIGNED_INT, 0);
    use(birds, state);
    const count = flock(state, wings);
    gl.bindVertexArray(flight.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, flight.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, wings, 0, count * 5);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
    use(gold, state);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.uniform1f(locations.get(gold).density, height / 800 / state.viewport[1]);
    const last = state.strikes[4];
    const first = last[3] && state.time - last[2] < 8 ? 0 : 650;
    gl.drawArrays(gl.POINTS, first, (quality ? 3260 : 1560) - first);
    if (mark) sign(mark, width, height);
  };
}
