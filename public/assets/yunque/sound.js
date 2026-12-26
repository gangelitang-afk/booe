// Filtered air, and the inharmonic partials of a small hanging bronze bell.
// The context is constructed only inside a press of the sound button.
export async function breeze() {
  const ctx = new AudioContext();
  await ctx.resume();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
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
  filter.Q.value = 1;
  const gust = ctx.createOscillator();
  const depth = ctx.createGain();
  depth.gain.value = 70;
  gust.frequency.value = 0.106;
  gust.connect(depth).connect(filter.frequency);
  air.connect(filter).connect(master);
  air.start();
  gust.start();
  function ring(pan, pitch) {
    if (ctx.state !== 'running') return;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(master);
    const now = ctx.currentTime;
    [1, 2.71, 4.09, 5.48].forEach((partial, i) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.frequency.value = pitch * partial;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.14 / (1 + i), now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.00001, now + 4 / (1 + 0.4 * i));
      o.connect(g).connect(p);
      o.start(now);
      o.stop(now + 4.1);
    });
  }
  return {
    ring,
    set(wind, on) {
      filter.frequency.setTargetAtTime(225 + wind * 470, ctx.currentTime, 0.25);
      master.gain.setTargetAtTime(on ? 0.24 : 0, ctx.currentTime, 0.15);
    },
    suspend: () => ctx.suspend(),
    resume: () => ctx.resume(),
  };
}
