// web/audio.js — Zero-asset Web Audio API synthesizer with soothing toilet SPA music & tactile office juice

export class OfficeAudio {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
    this.muted = false;
    this.lastShootAt = 0;
    this.lastHelperShootAt = 0;
    this.lastOrbAt = 0;
    this.toiletBgmNodes = null;
    this.toiletMelodyTimer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        const len = Math.floor(this.ctx.sampleRate * 0.14);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(flag) {
    this.muted = !!flag;
    if (this.muted) this.stopToiletMusic();
  }

  tone(freq, dur, type = 'sine', vol = 0.08, endFreq = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  noiseBurst(dur, filterFreq, vol = 0.05, filterType = 'bandpass') {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.015);
  }

  // Soothing SPA / elevator-jazz background chord + gentle music-box notes during 「带薪如厕」!
  startToiletMusic(durationSec = 3.0) {
    this.stopToiletMusic();
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    // Soft stall-door latch click first
    this.noiseBurst(0.025, 1400, 0.05, 'bandpass');
    this.tone(240, 0.04, 'triangle', 0.04, 170);

    // Master soothing gain + warm lowpass filter
    const master = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(720, now);

    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.11, now + 0.35);
    master.connect(lp);
    lp.connect(this.ctx.destination);

    // Warm dreamy Fmaj7 pad (F3, A3, C4, E4)
    const padFreqs = [174.61, 220.0, 261.63, 329.63];
    const oscs = padFreqs.map((f, idx) => {
      const o = this.ctx.createOscillator();
      o.type = idx % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f, now);
      // Gentle slow detune for lush spa warmth
      o.detune.setValueAtTime((idx - 1.5) * 4, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      o.connect(g);
      g.connect(master);
      o.start(now);
      return o;
    });

    this.toiletBgmNodes = { master, oscs };

    // Relaxing slow music-box arpeggio floating on top
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 783.99];
    let stepIdx = 0;
    const playNote = () => {
      if (this.muted || !this.ctx || !this.toiletBgmNodes) return;
      const freq = melody[stepIdx % melody.length];
      stepIdx += 1;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.62);
    };
    setTimeout(playNote, 120);
    this.toiletMelodyTimer = setInterval(playNote, 430);

    // Safety auto-fade if duration elapses
    setTimeout(() => {
      if (this.toiletBgmNodes) this.stopToiletMusic();
    }, Math.max(1000, (durationSec + 0.5) * 1000));
  }

  stopToiletMusic() {
    if (this.toiletMelodyTimer) {
      clearInterval(this.toiletMelodyTimer);
      this.toiletMelodyTimer = null;
    }
    if (!this.toiletBgmNodes || !this.ctx) {
      this.toiletBgmNodes = null;
      return;
    }
    const { master, oscs } = this.toiletBgmNodes;
    this.toiletBgmNodes = null;
    const now = this.ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      oscs.forEach(o => {
        try { o.stop(now + 0.28); } catch {}
      });
    } catch {}
  }

  // Crisp mechanical blue-switch keystroke (main) OR light high-pitched forward ping (helper)
  playShoot(powered = false, isHelper = false) {
    const now = performance.now();
    if (isHelper) {
      if (now - this.lastHelperShootAt < 95) return;
      this.lastHelperShootAt = now;
      // Distinct crisp light "forward tap" so helper sounds unmistakably active!
      this.tone(940, 0.036, 'sine', 0.034, 1180);
      return;
    }
    if (now - this.lastShootAt < 50) return;
    this.lastShootAt = now;
    if (powered) {
      this.noiseBurst(0.022, 3400, 0.055, 'highpass');
      this.tone(860, 0.045, 'triangle', 0.05, 480);
    } else {
      this.noiseBurst(0.016, 2800, 0.04, 'bandpass');
      this.tone(620, 0.032, 'triangle', 0.03, 380);
    }
  }

  playLaneSwitch() {
    this.tone(440, 0.04, 'triangle', 0.045, 620);
  }

  // Helper landed ("啪-叮!" crisp folder slap + stamp confirmation)
  playHelperLand() {
    this.noiseBurst(0.032, 1800, 0.075, 'bandpass');
    this.tone(360, 0.06, 'triangle', 0.075, 580);
    setTimeout(() => this.tone(880, 0.09, 'sine', 0.06, 1046.5), 40);
  }

  playOrb(combo = 1) {
    const now = performance.now();
    if (now - this.lastOrbAt < 34) return;
    this.lastOrbAt = now;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.tone(freq, 0.095, 'sine', 0.072, freq * 1.08);
  }

  playKill(isBonus = false, kind = '') {
    if (isBonus) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        setTimeout(() => this.tone(f, 0.13, 'triangle', 0.085), i * 55);
      });
    } else if (kind === 'im' || kind === 'im_voice' || kind === 'im_spammer') {
      this.tone(420, 0.065, 'sine', 0.075, 920);
    } else {
      this.tone(300, 0.085, 'triangle', 0.065, 580);
    }
  }

  playShieldBreak() {
    this.noiseBurst(0.065, 4200, 0.09, 'highpass');
    this.tone(1320, 0.09, 'triangle', 0.075, 780);
    setTimeout(() => this.tone(1760, 0.08, 'sine', 0.06, 1180), 30);
  }

  playClearAll() {
    this.noiseBurst(0.10, 2200, 0.08, 'bandpass');
    [440, 554.37, 659.25, 880, 1108.73, 1318.51].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.18, 'triangle', 0.09, f * 1.05), i * 48);
    });
  }

  playPromotion() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, 'triangle', 0.095), i * 65);
    });
  }

  playSkill(key, payload = {}) {
    if (key === 'toilet') {
      this.startToiletMusic(payload.duration || 3.0);
    } else if (key === 'coffee') {
      this.noiseBurst(0.03, 5000, 0.10, 'highpass');
      setTimeout(() => this.noiseBurst(0.11, 3200, 0.065, 'bandpass'), 35);
      this.tone(540, 0.12, 'sawtooth', 0.055, 1080);
    } else if (key === 'blame') {
      // Crisp parabolic throw "swoosh!" (double swoosh if 2 helpers!)
      const count = payload.count || 1;
      for (let i = 0; i < count; i++) {
        setTimeout(() => {
          this.noiseBurst(0.06, 2400, 0.05, 'bandpass');
          this.tone(320, 0.14, 'sine', 0.075, 920);
        }, i * 70);
      }
    }
  }

  playLevelUp() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => this.tone(f, 0.15, 'triangle', 0.085), idx * 65);
    });
  }

  playBreach() {
    this.tone(175, 0.19, 'sawtooth', 0.095, 92);
  }

  playBossWarn() {
    this.tone(310, 0.14, 'square', 0.05, 220);
  }

  playVictory() {
    this.stopToiletMusic();
    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, idx) => {
      setTimeout(() => this.tone(f, 0.24, 'triangle', 0.095), idx * 90);
    });
  }
}
