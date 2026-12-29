// ============================================================================
// 浑天 · 电影级生成式室内乐配乐引擎 & 瑞士机芯物理声学合成器
// - 4 声部实时编曲：温暖大提琴弦乐铺底 / 晶莹钢片琴时钟琶音 / 东方古筝竖琴滑音旋律 / 玻璃琴泛音
// - 3 套乐章随光影氛围自动演变（斜阳室内乐 / 子夜星轨曲 / 展柜八音盒）
// - 自建 3.6 秒木质天文台立体声卷积混响 + 柔和磁带乒乓延迟
// - 独立物理建模机芯声：瑞士马式擒纵双音嘀嗒、发条棘轮咔哒、爆炸视图黄铜共鸣、部件检视泛音
// ============================================================================

const NOTE_FREQ = {};
(function initNotes() {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let oct = 1; oct <= 7; oct++) {
    for (let i = 0; i < 12; i++) {
      const midi = (oct + 1) * 12 + i;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      NOTE_FREQ[names[i] + oct] = freq;
      // 降号别名
      const flats = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' };
      if (flats[names[i]]) NOTE_FREQ[flats[names[i]] + oct] = freq;
    }
  }
})();

function f(name) {
  return NOTE_FREQ[name] || 440;
}

// 三套对应不同光影心境的电影配乐乐章
const CHAPTERS = {
  study: {
    name: '斜阳 · 室内弦乐',
    bpm: 78,
    filterCut: 1450,
    chords: [
      { bass: 'D2', pad: ['D3', 'A3', 'E4', 'F4'], arp: ['D4', 'A4', 'E5', 'F5', 'A4', 'C5', 'E5', 'D5'] },
      { bass: 'Bb1', pad: ['Bb2', 'F3', 'D4', 'A4'], arp: ['Bb3', 'F4', 'D5', 'A4', 'C5', 'E5', 'D5', 'A4'] },
      { bass: 'F2', pad: ['F3', 'C4', 'G4', 'A4'], arp: ['F4', 'C5', 'G5', 'E5', 'A4', 'C5', 'E5', 'G4'] },
      { bass: 'A1', pad: ['A2', 'E3', 'C4', 'D4'], arp: ['A3', 'E4', 'C5', 'D5', 'E5', 'A4', 'G4', 'E4'] }
    ],
    melodyScale: ['D4', 'E4', 'F4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5'],
    // 精心谱写的东方五声融合室内乐主旋律乐句（step -> [noteIdx, durationBeats, slideFromIdx?]）
    motifs: [
      [
        [0, 5, 2.0, 3], [4, 4, 1.0, null], [6, 3, 1.5, null], [10, 5, 2.5, 4],
        [16, 6, 1.5, 5], [19, 5, 1.0, null], [22, 3, 2.0, null], [26, 2, 2.5, 1]
      ],
      [
        [2, 7, 2.0, 5], [6, 6, 1.5, null], [10, 5, 1.5, null], [14, 3, 2.5, null],
        [18, 4, 1.5, 3], [22, 5, 1.5, null], [26, 8, 3.0, 6]
      ]
    ]
  },
  midnight: {
    name: '子夜 · 星轨夜曲',
    bpm: 66,
    filterCut: 1080,
    chords: [
      { bass: 'A1', pad: ['A2', 'E3', 'B3', 'C4'], arp: ['A3', 'E4', 'B4', 'C5', 'E5', 'B4', 'G4', 'E4'] },
      { bass: 'F1', pad: ['F2', 'C3', 'A3', 'E4'], arp: ['F3', 'C4', 'A4', 'E5', 'G5', 'E5', 'C5', 'A4'] },
      { bass: 'D2', pad: ['D3', 'A3', 'E4', 'F4'], arp: ['D4', 'A4', 'E5', 'F5', 'A5', 'E5', 'C5', 'A4'] },
      { bass: 'E2', pad: ['E3', 'B3', 'D4', 'G#4'], arp: ['E4', 'B4', 'D5', 'E5', 'G#4', 'B4', 'E5', 'B4'] }
    ],
    melodyScale: ['A3', 'B3', 'C4', 'E4', 'G4', 'A4', 'B4', 'C5', 'E5'],
    motifs: [
      [
        [0, 5, 2.5, 3], [6, 7, 2.0, null], [12, 6, 2.0, 5], [18, 4, 2.5, null],
        [24, 8, 3.0, 6]
      ],
      [
        [2, 6, 2.0, null], [8, 5, 1.5, 3], [14, 8, 2.5, 7], [20, 6, 2.0, null],
        [26, 5, 3.0, 4]
      ]
    ]
  },
  vitrine: {
    name: '展柜 · 晶莹八音盒',
    bpm: 86,
    filterCut: 1950,
    chords: [
      { bass: 'E2', pad: ['E3', 'B3', 'F#4', 'G#4'], arp: ['E4', 'B4', 'F#5', 'G#5', 'B5', 'F#5', 'E5', 'B4'] },
      { bass: 'C#2', pad: ['C#3', 'G#3', 'D#4', 'E4'], arp: ['C#4', 'G#4', 'E5', 'B4', 'F#5', 'E5', 'G#4', 'B4'] },
      { bass: 'A1', pad: ['A2', 'E3', 'B3', 'D#4'], arp: ['A3', 'E4', 'B4', 'D#5', 'E5', 'B4', 'G#4', 'E4'] },
      { bass: 'B1', pad: ['B2', 'F#3', 'C#4', 'D#4'], arp: ['B3', 'F#4', 'C#5', 'D#5', 'F#5', 'C#5', 'B4', 'F#4'] }
    ],
    melodyScale: ['E4', 'F#4', 'G#4', 'B4', 'C#5', 'E5', 'F#5', 'G#5', 'B5'],
    motifs: [
      [
        [0, 5, 1.5, null], [4, 6, 1.5, null], [8, 7, 2.0, 5], [14, 5, 1.5, null],
        [18, 8, 2.0, 7], [24, 6, 2.5, null], [28, 5, 2.0, 3]
      ],
      [
        [2, 7, 1.5, null], [6, 5, 1.5, null], [10, 4, 2.0, 3], [16, 6, 2.0, 5],
        [22, 8, 2.5, null], [28, 7, 2.5, 6]
      ]
    ]
  }
};

export class OrrerySoundEngine {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.musicEnabled = false;
    this.mechEnabled = false;
    this.musicVolume = 0.72;
    this.mechVolume = 0.65;
    this.chapterKey = 'study';

    // 动态联动状态（由 3D 主循环持续喂入）
    this.speedMultiplier = 1.0;
    this.paused = false;
    this.explodeFactor = 0.0;

    // 乐句步进调度器
    this._schedulerId = null;
    this._nextStepTime = 0;
    this._stepIndex = 0; // 每小节 8 个八分音符，4 个和弦 = 32 步一循环
    this._cycleCount = 0;
    this._padNodes = [];
    this._lastTickAudioMs = 0;
    this._lastRatchetMs = 0;
  }

  _initContext() {
    if (this.initialized) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    const ctx = new AC();
    this.ctx = ctx;

    // 1. 母带总线：温暖胶片均衡 + 柔顺压限器
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.92;

    const lowWarmth = ctx.createBiquadFilter();
    lowWarmth.type = 'lowshelf';
    lowWarmth.frequency.value = 135;
    lowWarmth.gain.value = 2.6;

    const silkyHigh = ctx.createBiquadFilter();
    silkyHigh.type = 'highshelf';
    silkyHigh.frequency.value = 8800;
    silkyHigh.gain.value = -2.8;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 16;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.015;
    comp.release.value = 0.24;

    this.masterGain.connect(lowWarmth);
    lowWarmth.connect(silkyHigh);
    silkyHigh.connect(comp);
    comp.connect(ctx.destination);

    // 2. 独立配乐与机芯混音总线
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.0001;
    this.mechBus = ctx.createGain();
    this.mechBus.gain.value = 0.0001;

    // 3. 3.6 秒木质天文台立体声卷积混响
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this._createHallImpulse(ctx, 3.6, 2.7);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.52;
    this.reverbNode.connect(this.reverbSend);
    this.reverbSend.connect(this.masterGain);

    // 4. 温暖磁带延迟回声（供钢片琴与古筝旋律使用）
    this.delayL = ctx.createDelay(1.2);
    this.delayR = ctx.createDelay(1.2);
    this.delayL.delayTime.value = 0.38;
    this.delayR.delayTime.value = 0.57;
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2100;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.34;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.26;

    const delayMerge = ctx.createChannelMerger(2);
    this.delayInput = ctx.createGain();
    this.delayInput.connect(this.delayFilter);
    this.delayFilter.connect(this.delayL);
    this.delayL.connect(this.delayR);
    this.delayR.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayFilter);
    this.delayL.connect(delayMerge, 0, 0);
    this.delayR.connect(delayMerge, 0, 1);
    delayMerge.connect(this.delayWet);
    this.delayWet.connect(this.masterGain);
    this.delayWet.connect(this.reverbNode);

    // 5. 连接配乐与机芯总线（干湿合理分配）
    this.musicBus.connect(this.masterGain);
    this.musicBus.connect(this.reverbNode);

    const mechReverbGain = ctx.createGain();
    mechReverbGain.gain.value = 0.22;
    this.mechBus.connect(this.masterGain);
    this.mechBus.connect(mechReverbGain);
    mechReverbGain.connect(this.reverbNode);

    // 6. 缓存一小段白噪声缓冲，供物理冲击/风铃瞬态使用
    const noiseLen = Math.floor(ctx.sampleRate * 0.4);
    this.noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nd = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;

    this.initialized = true;
    return true;
  }

  // 生成高真实度木质音乐厅脉冲响应（早期反射 + 柔和立体声散射尾音）
  _createHallImpulse(ctx, duration, decay) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // 随时间高频逐渐衰减，模拟空气与胡桃木吸音
        const damp = 0.14 + (1 - t) * 0.42;
        lp = lp + damp * (white - lp);
        data[i] = lp * env * 0.55;
      }
      // 添加早期木墙反射尖峰
      const early = ch === 0 ? [0.014, 0.031, 0.056, 0.088] : [0.019, 0.037, 0.064, 0.095];
      early.forEach((sec, idx) => {
        const p = Math.floor(sec * sr);
        if (p < len) data[p] += (0.28 / (idx + 1)) * (idx % 2 === 0 ? 1 : -1);
      });
    }
    return buf;
  }

  // ==================== 开关与混音控制 ====================
  setMusicEnabled(enabled) {
    if (enabled) {
      if (!this._initContext()) return false;
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    this.musicEnabled = enabled;
    if (this.initialized) {
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(enabled ? this.musicVolume * 0.72 : 0.0001, now, 0.28);
      if (enabled) {
        this._startScheduler();
      } else {
        this._stopScheduler();
      }
    }
    return this.musicEnabled;
  }

  setMechanicsEnabled(enabled) {
    if (enabled) {
      if (!this._initContext()) return false;
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    this.mechEnabled = enabled;
    if (this.initialized) {
      const now = this.ctx.currentTime;
      this.mechBus.gain.cancelScheduledValues(now);
      this.mechBus.gain.setTargetAtTime(enabled ? this.mechVolume * 0.85 : 0.0001, now, 0.1);
    }
    return this.mechEnabled;
  }

  toggleAllSound() {
    const next = !(this.musicEnabled || this.mechEnabled);
    this.setMusicEnabled(next);
    this.setMechanicsEnabled(next);
    if (next) this.playInspectChime(0.85);
    return next;
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.initialized && this.musicEnabled) {
      this.musicBus.gain.setTargetAtTime(this.musicVolume * 0.72, this.ctx.currentTime, 0.08);
    }
  }

  setMechanicsVolume(v) {
    this.mechVolume = Math.max(0, Math.min(1, v));
    if (this.initialized && this.mechEnabled) {
      this.mechBus.gain.setTargetAtTime(this.mechVolume * 0.85, this.ctx.currentTime, 0.08);
    }
  }

  setChapter(presetKey) {
    if (!CHAPTERS[presetKey] || this.chapterKey === presetKey) return;
    this.chapterKey = presetKey;
    if (this.initialized && this.musicEnabled) {
      // 柔和过渡到新乐章的第一和弦
      const ch = CHAPTERS[presetKey];
      this._triggerWarmPad(ch.chords[0], this.ctx.currentTime + 0.05, 5.5);
    }
  }

  updateDynamics({ speedMultiplier, paused, explodeFactor }) {
    this.speedMultiplier = speedMultiplier;
    this.paused = paused;
    this.explodeFactor = explodeFactor;
  }

  // ==================== 电影级多声部编曲调度器 ====================
  // Keep the playhead and the listener's mix while the audio clock is frozen.
  setBackgrounded(hidden) {
    if (!this.ctx) return;
    if (hidden) {
      this._stopScheduler();
      this.ctx.suspend().catch(() => {});
    } else if (this.musicEnabled || this.mechEnabled) {
      this.ctx.resume().catch(() => {});
      if (this.musicEnabled && !this._schedulerId) this._scheduleInterval();
    }
  }

  _startScheduler() {
    if (this._schedulerId) return;
    this._nextStepTime = this.ctx.currentTime + 0.08;
    this._stepIndex = 0;
    // 立即铺入第一声温暖室内弦乐，消除等待空窗
    const chapter = CHAPTERS[this.chapterKey];
    this._triggerWarmPad(chapter.chords[0], this._nextStepTime, 6.2);

    this._scheduleInterval();
  }

  _scheduleInterval() {
    this._schedulerId = window.setInterval(() => this._scheduleLoop(), 60);
  }

  _stopScheduler() {
    if (this._schedulerId) {
      clearInterval(this._schedulerId);
      this._schedulerId = null;
    }
  }

  _scheduleLoop() {
    if (!this.musicEnabled || !this.ctx) return;
    const chapter = CHAPTERS[this.chapterKey];
    const lookahead = 0.22;

    while (this._nextStepTime < this.ctx.currentTime + lookahead) {
      this._playStep(this._stepIndex, this._nextStepTime, chapter);
      // 根据时钟运行倍率微调配乐律动感（最高加快至 1.32x，保持优雅不失真）
      const speedBoost = this.paused ? 0.86 : 1.0 + Math.min(0.32, Math.max(0, Math.abs(this.speedMultiplier) - 1) * 0.04);
      const stepSec = (60 / (chapter.bpm * speedBoost)) * 0.5; // 八分音符步长
      this._nextStepTime += stepSec;
      this._stepIndex = (this._stepIndex + 1) % 32;
      if (this._stepIndex === 0) this._cycleCount++;
    }
  }

  _playStep(step, time, chapter) {
    const chordIdx = Math.floor(step / 8);
    const barStep = step % 8;
    const chord = chapter.chords[chordIdx];
    const beatSec = 60 / chapter.bpm;

    // 1. 每小节第一拍：温暖室内大提琴弦乐和声铺底 + 低音提琴长音
    if (barStep === 0) {
      const dur = beatSec * 4.4;
      this._triggerWarmPad(chord, time, dur);
      this._triggerCelloBass(f(chord.bass), time, dur * 0.96);
      // 爆炸拆解视图打开时，自动叠加空灵玻璃琴高音泛音！
      if (this.explodeFactor > 0.25) {
        const hiNote = chord.pad[chord.pad.length - 1];
        this._triggerGlassHarmonica(f(hiNote) * 2.0, time + 0.15, dur * 0.85, 0.065 * this.explodeFactor);
      }
    }

    // 2. 精密钟表钢片琴（Celesta / Music Box）流动琶音（暂停时舒缓留白）
    if (!this.paused || barStep % 2 === 0) {
      const arpNote = chord.arp[barStep % chord.arp.length];
      // 3-against-4 细微强弱起伏，像星际穿越的精密律动
      const accent = barStep === 0 ? 1.0 : barStep === 3 || barStep === 6 ? 0.82 : 0.56;
      // 加入 6ms 人类演奏微弹性
      const humanize = (Math.random() - 0.5) * 0.01;
      const octaveLift = this.explodeFactor > 0.6 && barStep % 4 === 2 ? 2.0 : 1.0;
      this._triggerCelesta(f(arpNote) * octaveLift, time + Math.max(0, humanize), 0.115 * accent);

      // 高速时光穿梭时叠加十六分音符晶莹碎音
      if (!this.paused && Math.abs(this.speedMultiplier) > 2.2 && barStep % 2 === 1) {
        const extraNote = chord.arp[(barStep + 3) % chord.arp.length];
        this._triggerCelesta(f(extraNote) * 2.0, time + beatSec * 0.25, 0.055);
      }
    }

    // 3. 东方古筝 / 音乐会竖琴主旋律（每轮交替两个精心谱写的乐句）
    const motif = chapter.motifs[this._cycleCount % chapter.motifs.length];
    for (const [mStep, scaleIdx, durBeats, slideIdx] of motif) {
      if (mStep === step) {
        const noteFreq = f(chapter.melodyScale[scaleIdx % chapter.melodyScale.length]);
        const fromFreq = slideIdx != null ? f(chapter.melodyScale[slideIdx % chapter.melodyScale.length]) : null;
        this._triggerGuzhengHarp(noteFreq, time + 0.012, durBeats * beatSec, 0.16, fromFreq);
      }
    }

    // 4. 每 16 步（半循环）轻敲一声浑厚的天文青铜微钟泛音
    if (step === 0 || step === 16) {
      this._triggerCelestialBell(f(chord.pad[2]) * 0.5, time, 0.07);
    }
  }

  // ---- 乐器 1：温暖多声部室内弦乐铺底 (Warm Chamber Strings) ----
  _triggerWarmPad(chord, startTime, duration) {
    const ctx = this.ctx;
    const chapter = CHAPTERS[this.chapterKey];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const cutBase = chapter.filterCut * (1.0 + this.explodeFactor * 0.45);
    filter.frequency.setValueAtTime(cutBase * 0.55, startTime);
    filter.frequency.exponentialRampToValueAtTime(cutBase, startTime + duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(cutBase * 0.65, startTime + duration);
    filter.Q.value = 0.9;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.088, startTime + Math.min(1.6, duration * 0.35));
    env.gain.setValueAtTime(0.082, startTime + duration * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.8);

    filter.connect(env);
    env.connect(this.musicBus);

    chord.pad.forEach((noteName, idx) => {
      const baseF = f(noteName);
      // 每个音使用双微失谐锯齿/三角波营造真实合奏厚度
      for (const detune of [-5.5, 5.5]) {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(baseF, startTime);
        osc.detune.setValueAtTime(detune, startTime);

        const pan = ctx.createStereoPanner();
        pan.pan.value = (idx % 2 === 0 ? -0.35 : 0.35) + (detune > 0 ? 0.12 : -0.12);

        const voiceGain = ctx.createGain();
        voiceGain.gain.value = idx === 0 ? 0.24 : 0.19;

        osc.connect(voiceGain);
        voiceGain.connect(pan);
        pan.connect(filter);

        osc.start(startTime);
        osc.stop(startTime + duration + 0.9);
      }
    });
  }

  // ---- 乐器 2：低音大提琴呼吸长音 (Bowed Cello Pedal) ----
  _triggerCelloBass(freq, startTime, duration) {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 0.5, startTime); // 浑厚低八度共鸣

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, startTime);
    lp.frequency.exponentialRampToValueAtTime(420, startTime + duration * 0.4);
    lp.frequency.exponentialRampToValueAtTime(210, startTime + duration);

    const g1 = ctx.createGain();
    g1.gain.value = 0.55;
    const g2 = ctx.createGain();
    g2.gain.value = 0.45;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.15, startTime + 0.85);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.55);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);
    lp.connect(env);
    env.connect(this.musicBus);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.65);
    osc2.stop(startTime + duration + 0.65);
  }

  // ---- 乐器 3：钟表钢片琴 / 精密八音盒 (FM Celesta & Music Box) ----
  _triggerCelesta(freq, startTime, gainPeak) {
    const ctx = this.ctx;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, startTime);

    // 真实金属簧片/音叉非整数倍泛音 (2.756x)
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.756, startTime);
    modGain.gain.setValueAtTime(freq * 0.42, startTime);
    modGain.gain.exponentialRampToValueAtTime(1.0, startTime + 0.22);

    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(freq * 2.0, startTime);
    shimmerGain.gain.setValueAtTime(0.16, startTime);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(gainPeak * 0.26, startTime + 0.32);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.1);

    const pan = ctx.createStereoPanner();
    // 音高越靠右，立体声场自然展开
    pan.pan.value = Math.max(-0.68, Math.min(0.68, (Math.log2(freq / 520)) * 0.45));

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(env);
    env.connect(pan);
    pan.connect(this.musicBus);
    pan.connect(this.delayInput);

    carrier.start(startTime);
    mod.start(startTime);
    shimmer.start(startTime);
    carrier.stop(startTime + 2.2);
    mod.stop(startTime + 0.35);
    shimmer.stop(startTime + 0.6);
  }

  // ---- 乐器 4：东方古筝 / 音乐会竖琴拨弦（支持典雅微滑音） ----
  _triggerGuzhengHarp(freq, startTime, duration, gainPeak, slideFromFreq = null) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc.type = 'triangle';
    osc2.type = 'sawtooth';

    if (slideFromFreq) {
      // 古筝柔美上滑音 / 下滑音
      osc.frequency.setValueAtTime(slideFromFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.14);
      osc2.frequency.setValueAtTime(slideFromFreq * 2.0, startTime);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2.0, startTime + 0.14);
    } else {
      osc.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2.0, startTime);
    }

    // 拨弦高频随阻尼快速收敛（模拟真实丝弦共振）
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 6.5, startTime);
    lp.frequency.exponentialRampToValueAtTime(freq * 1.35, startTime + Math.min(1.6, duration));
    lp.Q.value = 1.6;

    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(gainPeak * 0.32, startTime + 0.48);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 1.2);

    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.46;

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(env);
    env.connect(pan);
    pan.connect(this.musicBus);
    pan.connect(this.delayInput);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + duration + 1.3);
    osc2.stop(startTime + duration + 1.3);
  }

  // ---- 乐器 5：空灵玻璃琴高音泛音（用于爆炸拆解/子夜星光） ----
  _triggerGlassHarmonica(freq, startTime, duration, gainPeak) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = 4.6;
    vibG.gain.value = freq * 0.0035;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + duration * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.reverbNode);

    osc.start(startTime);
    vib.start(startTime);
    osc.stop(startTime + duration + 0.1);
    vib.stop(startTime + duration + 0.1);
  }

  // ---- 乐器 6：浑厚天文青铜余韵钟 ----
  _triggerCelestialBell(freq, startTime, gainPeak) {
    const ctx = this.ctx;
    const ratios = [1.0, 2.0, 2.98, 4.16];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * r, startTime);
      const env = ctx.createGain();
      const amp = gainPeak / (idx * 1.45 + 1);
      const decay = 4.2 / (idx * 0.9 + 1);
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(amp, startTime + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
      osc.connect(env);
      env.connect(this.musicBus);
      osc.start(startTime);
      osc.stop(startTime + decay + 0.1);
    });
  }

  // ==================== 物理建模瑞士机芯声学 Foley ====================

  // 1. 瑞士马式擒纵机构「嘀 / 嗒」双音（严格与 3D 摆轮物理节拍同步！）
  playEscapementTick(polarity = 1, speed = 1.0) {
    if (!this.mechEnabled || !this.ctx || !this.initialized) return;
    const nowMs = performance.now();
    // 防止极高速快进时声音过载，限制最小间隔 42ms，形成绵密机械蜂鸣质感
    if (nowMs - this._lastTickAudioMs < 42) return;
    this._lastTickAudioMs = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const isTick = polarity > 0;
    const speedFactor = Math.min(1.35, 0.92 + Math.abs(speed) * 0.05);

    // 瞬态红宝石撞击声（高通窄带金属点击）
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (isTick ? 4400 : 3550) * speedFactor;
    bp.Q.value = 6.5;

    const clickEnv = ctx.createGain();
    const vol = (isTick ? 0.14 : 0.115) * (Math.abs(speed) > 4 ? 0.72 : 1.0);
    clickEnv.gain.setValueAtTime(vol, t);
    clickEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

    clickSrc.connect(bp);
    bp.connect(clickEnv);
    clickEnv.connect(this.mechBus);
    clickSrc.start(t, Math.random() * 0.2, 0.028);

    // 黄铜表桥微型腔体共振（1.7kHz / 1.45kHz 短金属叮声）
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime((isTick ? 1780 : 1460) * speedFactor, t);
    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(vol * 0.42, t);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
    bodyOsc.connect(bodyEnv);
    bodyEnv.connect(this.mechBus);
    bodyOsc.start(t);
    bodyOsc.stop(t + 0.032);
  }

  // 2. 发条上链棘轮咔哒声（拖动时间尺或摇动上链柄时）
  playRatchetClick(reverse = false) {
    if (!this.mechEnabled || !this.ctx || !this.initialized) return;
    const nowMs = performance.now();
    if (nowMs - this._lastRatchetMs < 36) return;
    this._lastRatchetMs = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f0 = reverse ? 2100 : 2850;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.48, t + 0.028);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.11, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

    osc.connect(env);
    env.connect(this.mechBus);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  // 3. 爆炸视图展开 / 收合：黄铜共鸣和声滑音
  playExplodeSwell(opening = true) {
    if ((!this.mechEnabled && !this.musicEnabled) || !this.ctx || !this.initialized) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = opening ? ['D4', 'A4', 'E5', 'A5'] : ['A5', 'E5', 'A4', 'D4'];
    notes.forEach((n, i) => {
      this._triggerCelesta(f(n), t + i * 0.085, 0.085);
    });
  }

  // 4. 点击检视 3D 机械部件时的微泛音提示
  playInspectChime(pitchFactor = 1.0) {
    if ((!this.mechEnabled && !this.musicEnabled) || !this.ctx || !this.initialized) return;
    const chapter = CHAPTERS[this.chapterKey];
    const scale = chapter.melodyScale;
    const note = scale[Math.floor(Math.random() * 4) + 3];
    this._triggerCelesta(f(note) * pitchFactor, this.ctx.currentTime + 0.01, 0.08);
  }
}
