/*!
 * Love Gacha — WebAudio sound engine.
 * Every sound is synthesised at runtime: no audio files, no network, tiny repo.
 * An AudioContext is only created after a user gesture (iOS requirement).
 */
(function (root) {
  'use strict';

  var engine = null;

  function SoundEngine() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicNodes = [];
    this.noiseBuffer = null;
    this.failed = false;
  }

  SoundEngine.prototype.ensure = function () {
    if (this.ctx || this.failed) return this.ctx;
    var Ctor = root.AudioContext || root.webkitAudioContext;
    if (!Ctor) { this.failed = true; return null; }
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.master);
      this.buildNoise();
    } catch (err) {
      this.failed = true;
      this.ctx = null;
    }
    return this.ctx;
  };

  SoundEngine.prototype.buildNoise = function () {
    var ctx = this.ctx;
    if (!ctx || this.noiseBuffer) return;
    var len = Math.floor(ctx.sampleRate * 0.6);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  };

  SoundEngine.prototype.resume = function () {
    var ctx = this.ensure();
    if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  };

  SoundEngine.prototype.now = function () {
    // Lazily create the context first: callers compute timestamps before
    // scheduling, and a null context would throw.
    var ctx = this.ensure();
    return ctx ? ctx.currentTime : 0;
  };

  SoundEngine.prototype.setSfx = function (on) {
    this.sfxOn = !!on;
  };

  SoundEngine.prototype.setMusic = function (on) {
    this.musicOn = !!on;
    if (!on) this.stopMusic();
  };

  /* ------------------------------------------------------------- primitives */

  SoundEngine.prototype.tone = function (opts) {
    if (!this.sfxOn || this.failed) return;
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = opts.at != null ? opts.at : this.now();
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var dest = opts.music ? this.musicGain : this.sfxGain;
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.freqEnd != null) {
      if (opts.exp) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), t0 + opts.dur);
      else osc.frequency.linearRampToValueAtTime(Math.max(1, opts.freqEnd), t0 + opts.dur);
    }
    if (opts.detune) osc.detune.value = opts.detune;
    var peak = Math.max(0.0001, opts.peak == null ? 0.2 : opts.peak);
    var attack = opts.attack == null ? 0.006 : opts.attack;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.02, opts.dur));
    osc.connect(gain);
    var out = gain;
    if (opts.filter) {
      var f = ctx.createBiquadFilter();
      f.type = opts.filter;
      f.frequency.value = opts.filterFreq || 1200;
      f.Q.value = opts.filterQ == null ? 1 : opts.filterQ;
      gain.connect(f);
      out = f;
    }
    out.connect(dest);
    osc.start(t0);
    osc.stop(t0 + Math.max(attack + 0.03, opts.dur) + 0.03);
  };

  SoundEngine.prototype.noise = function (opts) {
    if (!this.sfxOn || this.failed) return;
    var ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    var t0 = opts.at != null ? opts.at : this.now();
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = opts.loop === true;
    var filter = ctx.createBiquadFilter();
    filter.type = opts.filter || 'bandpass';
    filter.frequency.value = opts.freq || 900;
    filter.Q.value = opts.q == null ? 1.2 : opts.q;
    var gain = ctx.createGain();
    var peak = opts.peak == null ? 0.12 : opts.peak;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack || 0.005));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.03, opts.dur));
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + Math.max(0.05, opts.dur) + 0.03);
  };

  /* ---------------------------------------------------------------- effects */

  SoundEngine.prototype.tap = function () {
    this.tone({ type: 'triangle', freq: 880, freqEnd: 1250, dur: 0.07, peak: 0.16 });
    this.tone({ type: 'sine', freq: 1760, dur: 0.045, peak: 0.07 });
  };

  SoundEngine.prototype.whoosh = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    this.noise({ filter: 'bandpass', freq: 700, q: 0.8, dur: 0.26, peak: 0.09, attack: 0.05 });
  };

  SoundEngine.prototype.spinTick = function (intensity) {
    var base = 520 + Math.round((intensity || 0) * 380);
    this.tone({ type: 'square', freq: base, freqEnd: base * 1.06, dur: 0.028, peak: 0.05 });
  };

  SoundEngine.prototype.crunch = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    for (var i = 0; i < 5; i++) {
      this.noise({
        filter: 'bandpass',
        freq: 1500 + Math.random() * 2400,
        q: 6,
        dur: 0.035,
        peak: 0.055,
        at: this.now() + i * 0.035
      });
    }
    this.tone({ type: 'sawtooth', freq: 220, freqEnd: 90, dur: 0.22, peak: 0.07, filter: 'lowpass', filterFreq: 900 });
  };

  SoundEngine.prototype.riser = function (bars) {
    var ctx = this.ensure();
    if (!ctx || !this.sfxOn) return;
    var dur = bars || 1.6;
    var t0 = this.now();
    this.tone({ type: 'sawtooth', freq: 120, freqEnd: 900, dur: dur, peak: 0.075, exp: true, attack: 0.5, filter: 'lowpass', filterFreq: 2600, filterQ: 2 });
    this.tone({ type: 'sine', freq: 240, freqEnd: 1800, dur: dur, peak: 0.05, exp: true, attack: 0.6 });
    this.noise({ filter: 'highpass', freq: 400, dur: dur, peak: 0.05, attack: dur * 0.9, at: t0 });
  };

  SoundEngine.prototype.drumroll = function (ms) {
    var ctx = this.ensure();
    if (!ctx || !this.sfxOn) return;
    var total = (ms || 1400) / 1000;
    var t0 = this.now();
    var steps = Math.floor(total / 0.055);
    for (var i = 0; i < steps; i++) {
      var p = i / steps;
      this.noise({
        filter: 'bandpass',
        freq: 900 + p * 2200,
        q: 4,
        dur: 0.03,
        peak: 0.02 + p * 0.075,
        at: t0 + i * 0.055
      });
    }
  };

  SoundEngine.prototype.revealCommon = function () {
    this.tone({ type: 'sine', freq: 392, dur: 0.2, peak: 0.16 });
    this.tone({ type: 'sine', freq: 523, dur: 0.24, peak: 0.13, at: this.now() + 0.09 });
  };

  SoundEngine.prototype.revealRare = function () {
    var notes = [523, 659, 784, 1046];
    for (var i = 0; i < notes.length; i++) {
      this.tone({ type: 'triangle', freq: notes[i], dur: 0.26, peak: 0.15, at: this.now() + i * 0.075 });
      this.tone({ type: 'sine', freq: notes[i] * 2, dur: 0.12, peak: 0.05, at: this.now() + i * 0.075 });
    }
  };

  SoundEngine.prototype.revealEpic = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = this.now();
    var notes = [523, 659, 784, 1046, 1318];
    for (var i = 0; i < notes.length; i++) {
      this.tone({ type: 'square', freq: notes[i], dur: 0.32, peak: 0.1, at: t0 + i * 0.062, filter: 'lowpass', filterFreq: 3200 });
      this.tone({ type: 'triangle', freq: notes[i] / 2, dur: 0.4, peak: 0.1, at: t0 + i * 0.062 });
    }
    this.noise({ filter: 'highpass', freq: 3000, dur: 0.7, peak: 0.05, attack: 0.02, at: t0 });
    this.subBoom(0.5);
  };

  SoundEngine.prototype.revealLegendary = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = this.now();
    // brass-ish stab
    var chord = [261.63, 329.63, 392.0, 523.25];
    for (var c = 0; c < chord.length; c++) {
      this.tone({ type: 'sawtooth', freq: chord[c], dur: 1.1, peak: 0.075, attack: 0.02, at: t0, filter: 'lowpass', filterFreq: 2200, filterQ: 3 });
      this.tone({ type: 'sawtooth', freq: chord[c] * 1.005, dur: 1.1, peak: 0.05, attack: 0.02, at: t0, detune: 8 });
    }
    var run = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    for (var i = 0; i < run.length; i++) {
      this.tone({ type: 'triangle', freq: run[i], dur: 0.2, peak: 0.14, at: t0 + 0.12 + i * 0.06 });
    }
    this.subBoom(0.7);
    this.noise({ filter: 'highpass', freq: 2600, dur: 1.2, peak: 0.06, attack: 0.03, at: t0 });
  };

  SoundEngine.prototype.revealMythic = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = this.now();
    // choir-ish pad + sparkle cascade + big boom
    var pad = [130.81, 164.81, 196.0, 261.63, 329.63, 392.0];
    for (var i = 0; i < pad.length; i++) {
      this.tone({ type: 'sine', freq: pad[i], dur: 2.4, peak: 0.07, attack: 0.35, at: t0 });
      this.tone({ type: 'triangle', freq: pad[i] * 2, dur: 2.0, peak: 0.03, attack: 0.5, at: t0, detune: -6 });
    }
    var sparkle = [1046.5, 1174.66, 1318.51, 1567.98, 2093.0];
    for (var s = 0; s < sparkle.length; s++) {
      this.tone({ type: 'sine', freq: sparkle[s], dur: 0.5, peak: 0.09, at: t0 + 0.18 + s * 0.08 });
    }
    for (var k = 0; k < 14; k++) {
      this.tone({
        type: 'sine',
        freq: 1600 + Math.random() * 2600,
        dur: 0.12,
        peak: 0.035,
        at: t0 + 0.3 + Math.random() * 1.2
      });
    }
    this.subBoom(1.0);
    this.noise({ filter: 'highpass', freq: 3800, dur: 2.0, peak: 0.05, attack: 0.4, at: t0 });
  };

  SoundEngine.prototype.subBoom = function (power) {
    var ctx = this.ensure();
    if (!ctx || !this.sfxOn) return;
    var p = power || 0.5;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var t0 = this.now();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t0);
    osc.frequency.exponentialRampToValueAtTime(28, t0 + 0.55);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.22 * p + 0.05, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.75);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + 0.85);
  };

  SoundEngine.prototype.boing = function () {
    this.tone({ type: 'sine', freq: 160, freqEnd: 560, dur: 0.2, peak: 0.18, exp: true });
    this.tone({ type: 'sine', freq: 560, freqEnd: 200, dur: 0.16, peak: 0.1, exp: true, at: this.now() + 0.16 });
  };

  SoundEngine.prototype.pop = function () {
    this.tone({ type: 'sine', freq: 700, freqEnd: 1400, dur: 0.06, peak: 0.14 });
    this.noise({ filter: 'bandpass', freq: 2400, q: 3, dur: 0.04, peak: 0.06 });
  };

  SoundEngine.prototype.coin = function () {
    var t0 = this.now();
    this.tone({ type: 'triangle', freq: 1318, freqEnd: 1760, dur: 0.09, peak: 0.12 });
    this.tone({ type: 'sine', freq: 2093, dur: 0.32, peak: 0.085, at: t0 + 0.07 });
    this.noise({ filter: 'highpass', freq: 5200, dur: 0.035, peak: 0.035 });
    this.tone({ type: 'square', freq: 990, dur: 0.05, peak: 0.05, at: t0 + 0.24, filter: 'lowpass', filterFreq: 2600 });
  };

  SoundEngine.prototype.squeak = function () {
    this.tone({ type: 'square', freq: 1200, freqEnd: 1900, dur: 0.12, peak: 0.05, filter: 'lowpass', filterFreq: 3000 });
    this.tone({ type: 'square', freq: 1500, freqEnd: 1000, dur: 0.1, peak: 0.04, at: this.now() + 0.1 });
  };

  SoundEngine.prototype.honk = function () {
    this.tone({ type: 'sawtooth', freq: 220, dur: 0.16, peak: 0.09, filter: 'lowpass', filterFreq: 1400 });
    this.tone({ type: 'sawtooth', freq: 185, dur: 0.18, peak: 0.08, filter: 'lowpass', filterFreq: 1200, at: this.now() + 0.17 });
  };

  SoundEngine.prototype.airhorn = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = this.now();
    for (var i = 0; i < 3; i++) {
      this.tone({
        type: 'sawtooth',
        freq: i % 2 ? 466 : 415,
        dur: i === 2 ? 0.7 : 0.12,
        peak: 0.075,
        at: t0 + i * 0.15,
        filter: 'lowpass',
        filterFreq: 2400
      });
    }
  };

  SoundEngine.prototype.ding = function (kind) {
    var map = { mythic: 1568, legendary: 1318, epic: 1046, rare: 880, common: 660 };
    var f = map[kind] || 880;
    this.tone({ type: 'sine', freq: f, dur: 0.6, peak: 0.12 });
    this.tone({ type: 'sine', freq: f * 2, dur: 0.35, peak: 0.06, at: this.now() + 0.01 });
  };

  SoundEngine.prototype.error = function () {
    this.tone({ type: 'square', freq: 200, freqEnd: 120, dur: 0.16, peak: 0.08, filter: 'lowpass', filterFreq: 900 });
  };

  SoundEngine.prototype.notification = function () {
    this.tone({ type: 'sine', freq: 1046, dur: 0.12, peak: 0.11 });
    this.tone({ type: 'sine', freq: 1568, dur: 0.14, peak: 0.08, at: this.now() + 0.1 });
  };

  /* ----------------------------------------------------------------- music */

  // A bouncy little loop: plucky bass, chord stabs and a sparkle arpeggio.
  var SEQ = {
    chords: [
      [261.63, 329.63, 392.0],   // C
      [220.0, 261.63, 329.63],   // Am
      [174.61, 220.0, 261.63],   // F
      [196.0, 246.94, 293.66]    // G
    ],
    arp: [0, 2, 1, 2, 0, 2, 1, 3],
    bpm: 116
  };

  SoundEngine.prototype.startMusic = function () {
    var ctx = this.ensure();
    if (!ctx || !this.musicOn || this.musicTimer) return;
    this.musicGain.gain.cancelScheduledValues(this.now());
    this.musicGain.gain.setValueAtTime(0.0001, this.now());
    this.musicGain.gain.linearRampToValueAtTime(0.5, this.now() + 1.4);
    var beat = 60 / SEQ.bpm;
    var step = beat / 2;
    var self = this;
    this.musicStep = 0;
    this.musicTimer = setInterval(function () { self.musicTick(step); }, step * 1000);
    this.musicTick(step);
  };

  SoundEngine.prototype.musicTick = function (step) {
    if (!this.musicOn || !this.ctx) return;
    var ctx = this.ctx;
    if (ctx.state === 'suspended') return;
    var s = this.musicStep++;
    var bar = Math.floor(s / 8) % SEQ.chords.length;
    var chord = SEQ.chords[bar];
    var beat = s % 8;
    var t0 = this.now() + 0.02;
    var musicTone = function (opts) { opts.music = true; opts.sfxOnOverride = true; return opts; };
    var prevSfx = this.sfxOn;
    this.sfxOn = true;
    try {
      if (beat % 2 === 0) {
        this.tone(musicTone({ type: 'triangle', freq: chord[0] / 2, dur: step * 1.6, peak: 0.16, at: t0, filter: 'lowpass', filterFreq: 700 }));
      }
      if (beat === 0 || beat === 3 || beat === 6) {
        this.tone(musicTone({ type: 'square', freq: chord[1], dur: step * 1.2, peak: 0.055, at: t0, filter: 'lowpass', filterFreq: 2000 }));
        this.tone(musicTone({ type: 'square', freq: chord[2], dur: step * 1.2, peak: 0.045, at: t0, filter: 'lowpass', filterFreq: 2000 }));
      }
      var arpNote = chord[SEQ.arp[beat % SEQ.arp.length] % chord.length];
      this.tone(musicTone({ type: 'sine', freq: arpNote * 4, dur: 0.14, peak: 0.045, at: t0 }));
      if (beat === 0 || beat === 4) {
        this.noise({ filter: 'lowpass', freq: 220, q: 1, dur: 0.12, peak: 0.06, at: t0 });
      }
      if (beat === 2 || beat === 6) {
        this.noise({ filter: 'highpass', freq: 5200, q: 0.7, dur: 0.05, peak: 0.03, at: t0 });
      }
    } finally {
      this.sfxOn = prevSfx;
    }
  };

  SoundEngine.prototype.stopMusic = function () {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx && this.musicGain) {
      try {
        this.musicGain.gain.cancelScheduledValues(this.now());
        this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, this.now());
        this.musicGain.gain.linearRampToValueAtTime(0.0001, this.now() + 0.4);
      } catch (err) { /* context gone */ }
    }
  };

  SoundEngine.prototype.duckMusic = function (amount, ms) {
    if (!this.ctx || !this.musicGain || !this.musicOn) return;
    var self = this;
    try {
      var g = this.musicGain.gain;
      g.cancelScheduledValues(this.now());
      g.setValueAtTime(this.musicGain.gain.value, this.now());
      g.linearRampToValueAtTime(Math.max(0.02, 0.5 * (1 - (amount || 0.7))), this.now() + 0.12);
      setTimeout(function () {
        if (!self.musicOn) return;
        try {
          self.musicGain.gain.linearRampToValueAtTime(0.5, self.now() + 0.5);
        } catch (err) { /* noop */ }
      }, ms || 900);
    } catch (err) { /* noop */ }
  };

  SoundEngine.prototype.play = function (name, arg) {
    switch (name) {
      case 'tap': return this.tap();
      case 'whoosh': return this.whoosh();
      case 'spinTick': return this.spinTick(arg);
      case 'crunch': return this.crunch();
      case 'riser': return this.riser(arg);
      case 'drumroll': return this.drumroll(arg);
      case 'revealMythic': return this.revealMythic();
      case 'revealLegendary': return this.revealLegendary();
      case 'revealEpic': return this.revealEpic();
      case 'revealRare': return this.revealRare();
      case 'revealCommon': return this.revealCommon();
      case 'subBoom': return this.subBoom(arg);
      case 'boing': return this.boing();
    case 'pop': return this.pop();
    case 'coin': return this.coin();
      case 'squeak': return this.squeak();
      case 'honk': return this.honk();
      case 'airhorn': return this.airhorn();
      case 'ding': return this.ding(arg);
      case 'error': return this.error();
      case 'notification': return this.notification();
      default: return undefined;
    }
  };

  SoundEngine.prototype.revealFor = function (tier) {
    switch (tier) {
      case 'mythic': return this.revealMythic();
      case 'legendary': return this.revealLegendary();
      case 'epic': return this.revealEpic();
      case 'rare': return this.revealRare();
      default: return this.revealCommon();
    }
  };

  engine = new SoundEngine();
  root.LoveGachaSound = engine;
})(window);
