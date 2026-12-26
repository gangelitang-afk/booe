// Filtered air, and the inharmonic partials of a small hanging bronze bell.
// The context is constructed only inside a press of the sound button.
export function breeze() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 6;
  limiter.ratio.value = 10;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.24;
  master.connect(limiter).connect(ctx.destination);
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 7, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const plane = buffer.getChannelData(c);
    for (let i = 0; i < plane.length; i++) plane[i] = Math.random() * 2 - 1;
  }
  const air = ctx.createBufferSource();
  air.buffer = buffer;
  air.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  filter.Q.value = 0.62;
  const rumble = ctx.createBiquadFilter();
  rumble.type = 'highpass';
  rumble.frequency.value = 65;
  const swell = ctx.createGain();
  swell.gain.value = 0.76;
  const gust = ctx.createOscillator();
  const depth = ctx.createGain();
  depth.gain.value = 70;
  gust.frequency.value = 0.106;
  gust.connect(depth).connect(filter.frequency);
  air.connect(rumble).connect(filter).connect(swell).connect(master);
  air.start();
  gust.start();
  let next = 0, nextTower = 0;
  let timer;
  let on = false;
  const voices = new Set();
  function ring(pan, pitch, distant = false, tower = false) {
    const now = ctx.currentTime;
    if (!on || ctx.state !== 'running') return;
    // Reserve space for the pavilion even in a dense sequence of gusts.
    if (tower) {
      if (now < nextTower || voices.size >= 8) return;
      nextTower = now + 3.1;
    } else {
      if (now < next || voices.size >= 6) return;
      next = now + .13;
    }
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(master);
    voices.add(p);
    const tail = distant ? 6 : 2.9;
    const partials = tower ? [1, 1.004, 1.503, 2.013, 2.68, 3.95, 5.31] :
      distant ? [1, 1.007, 2.04, 3.17, 4.26] : [1, 2.71, 4.09, 5.48];
    partials.forEach((partial, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const end = now + tail / (1 + i * 0.31);
      o.frequency.value = pitch * partial;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime((tower ? .15 : distant ? .076 : .127) / (1 + i), now + (distant ? .07 : .014));
      g.gain.exponentialRampToValueAtTime(.00001, end);
      g.gain.linearRampToValueAtTime(0, end + .02);
      o.connect(g).connect(p);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
        if (!i) {
          p.disconnect();
          voices.delete(p);
        }
      };
      o.start(now);
      o.stop(end + .03);
    });
    if (!distant) {
      swell.gain.cancelScheduledValues(now);
      swell.gain.setTargetAtTime(1.2, now, .054);
      swell.gain.setTargetAtTime(.76, now + .13, .32);
    }
  }
  function distantBell() {
    timer = setTimeout(() => {
      if (!on) return;
      ring(Math.random() * 1.2 - .6, 171 + Math.random() * 8, true);
      distantBell();
    }, 14500 + Math.random() * 16200);
  }
  return {
    ring,
    towerBell: (pan) => ring(pan, 146, true, true),
    set(wind, enabled) {
      if (on !== enabled) {
        on = enabled;
        if (on) distantBell();
        else clearTimeout(timer);
      }
      filter.frequency.cancelScheduledValues(ctx.currentTime);
      master.gain.cancelScheduledValues(ctx.currentTime);
      filter.frequency.setTargetAtTime(225 + wind * 470, ctx.currentTime, 0.25);
      master.gain.setTargetAtTime(on ? 0.24 : 0, ctx.currentTime, 0.15);
    },
    close() {
      on = false;
      clearTimeout(timer);
      air.stop();
      gust.stop();
      return ctx.close();
    },
    suspend: () => ctx.suspend(),
    resume: () => ctx.resume(),
  };
}
