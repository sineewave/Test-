'use strict';
// AquaWorld — AudioManager (phase 9a: mixer, scene ambience, procedural music, soft SFX)
/* ============================================
   AUDIO MANAGER
   Everything is synthesized with the Web Audio API — no audio files, works from file://.

   Graph:   voices ─▶ musicIn(duck) ─▶ musicBus(fader) ─┬▶ master ─▶ compressor ─▶ out(mute) ─▶ speakers
            layers ─▶ group(xfade) ─▶ ambIn(duck) ─▶ ambBus ─┤      ▲
            sfx    ─▶ sfx(fader) ──────────────────────────┘      │
            (music / amb / sfx buses also send to one generated-IR convolver reverb ─▶ master)

   - The AudioContext is created / resumed on the first user gesture (autoplay rules).
   - One 250 ms scheduler (lookahead 0.6 s) drives ambience events and music phrases; it stops while
     the tab is hidden or the game is muted (and the context is suspended then).
   - Noise buffers (white / pink / brown) and the reverb IR are generated once per context and reused.
   - Voice count is tracked; background voices are dropped above BG_VOICES, everything above MAX_VOICES.
   - `_tone(freq, type, vol, atk, hold, rel, dst, delay)` keeps its old signature (used by dive_sfx.js
     and tank_p7.js). Square / sawtooth tones are rounded off with a lowpass.
   ============================================ */

const _AM_STORE = 'aquaworld_audio';
const _amMtof = m => 440 * Math.pow(2, (m - 69) / 12);
const _amRand = (a, b) => a + Math.random() * (b - a);
const _amPick = a => a[Math.floor(Math.random() * a.length)];

const AudioManager = {
  vol: { master: 80, music: 65, amb: 70, sfx: 80 },
  muted: false,
  enabled: true, musicEnabled: true,          // legacy mirrors (HUD button reads these)
  MAX_VOICES: 72, BG_VOICES: 44,
  LOOK: 0.6, TICK_MS: 250,
  _BASE: { master: 0.9, music: 1.0, amb: 0.8, sfx: 0.85 },
  _g: null, _scene: 'tank', _timer: null, _simT: null, _envOverride: null,
  _unlocked: false, _envDirty: true, _lastMusic: 65, _errs: 0, _saveT: null,

  get _ctx() { return this._g ? this._g.ctx : null; },
  get _sfx() { return this._g ? this._g.sfx : null; },
  get _music() { return this._g ? this._g.musicIn : null; },

  /* ================= setup / settings ================= */
  init() {
    this._load();
    const unlock = () => this._unlock();
    for (const ev of ['pointerdown', 'touchend', 'keydown', 'mousedown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this._onVis());
    if (typeof GameBus !== 'undefined') {
      GameBus.on('clock:hour', c => this._onHour(c));
      GameBus.on('clock:weather', () => { this._envDirty = true; });
      GameBus.on('clock:newday', () => { this._envDirty = true; });
    }
  },
  _load() {
    try {
      const s = JSON.parse(localStorage.getItem(_AM_STORE) || '{}') || {};
      if (s.vol && typeof s.vol === 'object') for (const k in this.vol) { const v = +s.vol[k]; if (Number.isFinite(v)) this.vol[k] = Math.max(0, Math.min(100, Math.round(v))); }
      if ('muted' in s) this.muted = !!s.muted; else if (s.enabled === false) this.muted = true;
      if (!s.vol && s.musicEnabled === false) this.vol.music = 0;
      if (Number.isFinite(+s.lastMusic) && +s.lastMusic > 0) this._lastMusic = +s.lastMusic;
    } catch (e) { /* private mode / bad JSON: defaults */ }
    this._sync();
  },
  _save() {
    clearTimeout(this._saveT); this._saveT = null;
    try { localStorage.setItem(_AM_STORE, JSON.stringify({ vol: this.vol, muted: this.muted, lastMusic: this._lastMusic })); } catch (e) { /* ignore */ }
  },
  _saveSoon() { clearTimeout(this._saveT); this._saveT = setTimeout(() => this._save(), 300); },
  _sync() { this.enabled = !this.muted; this.musicEnabled = this.vol.music > 0; },
  _lvl(k) { const v = this.vol[k] / 100; return v * v * this._BASE[k]; },

  /** Set one bus level (0–100): 'master' | 'music' | 'amb' | 'sfx'. */
  setVolume(k, v) {
    if (!(k in this.vol)) return;
    v = Math.max(0, Math.min(100, Math.round(+v || 0)));
    this.vol[k] = v; if (k === 'music' && v > 0) this._lastMusic = v;
    const g = this._g;
    if (g) {
      const node = { master: g.master, music: g.musicBus, amb: g.ambBus, sfx: g.sfx }[k];
      node.gain.setTargetAtTime(this._lvl(k), g.ctx.currentTime, 0.04);
      if (k === 'music' && v === 0) g.mus.q.length = 0;
      if (k === 'amb' || k === 'music') this._envDirty = true;
    }
    this._sync(); this._saveSoon();
  },
  setMuted(m) {
    m = !!m; if (m === this.muted) return;
    this.muted = m; this._sync(); this._save();
    const g = this._g;
    if (m) {
      this._stopTimer();
      if (!g) return;
      const t = g.ctx.currentTime;
      g.out.gain.setTargetAtTime(0, t, 0.03);
      g.mus.q.length = 0;
      for (const G of g.amb.groups) this._grpKill(G, t + 0.25);
      g.amb.cur = null;
      setTimeout(() => { if (this.muted && this._g === g) g.ctx.suspend().catch(() => {}); }, 300);
    } else {
      if (g) { g.ctx.resume().catch(() => {}); g.out.gain.setTargetAtTime(1, g.ctx.currentTime, 0.05); g.schedUntil = 0; }
      this._envDirty = true;
      this._unlock();
    }
  },
  /** Legacy: the HUD speaker button / old toggle — now flips mute. */
  toggle() { this.setMuted(!this.muted); return this.enabled; },
  toggleMusic() { this.setVolume('music', this.vol.music > 0 ? 0 : (this._lastMusic || 65)); this._save(); return this.musicEnabled; },

  _unlock() {
    if (this.muted || document.hidden) return;
    if (!this._g && !this._build()) return;
    const c = this._g.ctx;
    if (c.state !== 'running') c.resume().catch(() => {});
    this._unlocked = true;
    this._startTimer();
  },
  _onVis() {
    const g = this._g; if (!g) return;
    if (document.hidden) { this._stopTimer(); g.ctx.suspend().catch(() => {}); }
    else if (!this.muted && this._unlocked) { g.ctx.resume().catch(() => {}); g.schedUntil = 0; this._envDirty = true; this._startTimer(); }
  },
  _startTimer() { if (!this._timer) this._timer = setInterval(() => this._tick(), this.TICK_MS); },
  _stopTimer() { if (this._timer) { clearInterval(this._timer); this._timer = null; } },

  _build(offline) {
    let c = offline;
    if (!c) {
      try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; c = new AC(); }
      catch (e) { return null; }
    }
    const gain = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const g = { ctx: c, voices: 0, schedUntil: 0, lastEnv: -9, env: null, amb: { groups: [], cur: null }, mus: { q: [], next: 0, n: 0, shift: 0, scene: null, last: null } };
    g.out = gain(this.muted ? 0 : 1, c.destination);
    g.comp = c.createDynamicsCompressor();
    g.comp.threshold.value = -16; g.comp.knee.value = 14; g.comp.ratio.value = 3; g.comp.attack.value = 0.008; g.comp.release.value = 0.25;
    g.comp.connect(g.out);
    g.master = gain(this._lvl('master'), g.comp);
    g.rev = c.createConvolver(); g.rev.buffer = this._makeIR(c);
    g.rev.connect(gain(0.8, g.master));
    g.musicBus = gain(this._lvl('music'), g.master); g.musicIn = gain(1, g.musicBus); g.musicBus.connect(gain(0.5, g.rev));
    g.ambBus = gain(this._lvl('amb'), g.master); g.ambIn = gain(1, g.ambBus); g.ambBus.connect(gain(0.2, g.rev));
    g.sfx = gain(this._lvl('sfx'), g.master); g.sfx.connect(gain(0.16, g.rev));
    g.nb = this._noiseBufs(c);
    if (!offline) this._g = g;
    return g;
  },
  // Warm plate-ish impulse response: decaying noise that gets darker as it decays.
  _makeIR(c) {
    const sr = c.sampleRate, len = Math.floor(sr * 2.6), b = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr, a = 0.85 - 0.7 * Math.min(1, t / 2.2);
        lp += ((Math.random() * 2 - 1) - lp) * a;
        d[i] = t < 0.014 ? 0 : lp * Math.exp(-t * 2.7) * 0.6;
      }
    }
    return b;
  },
  _noiseBufs(c) {
    const sr = c.sampleRate, mk = (sec, fill) => { const b = c.createBuffer(1, Math.floor(sr * sec), sr); fill(b.getChannelData(0)); return b; };
    const white = mk(2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const pink = mk(4, d => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    });
    const brown = mk(4, d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
    return { white, pink, brown };
  },

  /* ================= low-level helpers ================= */
  _t() { return this._simT != null ? this._simT : this._g.ctx.currentTime; },
  _gc() {
    if (this.muted || document.hidden) return null;
    const g = this._g; if (!g) return null;
    if (this._simT == null && g.ctx.state === 'suspended' && this._unlocked) g.ctx.resume().catch(() => {});
    return g.ctx;
  },
  _ok(bg) { const g = this._g; return !!g && g.voices < (bg ? this.BG_VOICES : this.MAX_VOICES); },
  _src(node, t, end, offset) {
    const g = this._g; g.voices++;
    node.onended = () => { g.voices--; try { node.disconnect(); } catch (e) {} };
    if (offset != null) node.start(t, offset); else node.start(t);
    if (end != null) node.stop(end);
    return node;
  },
  _gn(v, dest) { const n = this._g.ctx.createGain(); n.gain.value = v; if (dest) n.connect(dest); return n; },
  _flt(type, f, q, dest) { const n = this._g.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (dest) n.connect(dest); return n; },
  _pan(p, dest) {
    const c = this._g.ctx; if (!c.createStereoPanner) return dest;
    const n = c.createStereoPanner(); n.pan.value = p; n.connect(dest); return n;
  },
  _osc(type, f, t, end, dest) { const o = this._g.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); this._src(o, t, end); return o; },
  /** Gain node with an attack → (hold) → exponential decay envelope; returns [node, endTime]. */
  _env(dest, t, atk, peak, dec, hold = 0) {
    const g = this._gn(0, dest), p = g.gain;
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + atk);
    if (hold) p.setValueAtTime(peak, t + atk + hold);
    p.exponentialRampToValueAtTime(0.0001, t + atk + hold + dec);
    return [g, t + atk + hold + dec + 0.03];
  },
  _lfo(t, f, targets, srcs) {
    const o = this._g.ctx.createOscillator(); o.frequency.value = f;
    for (const [param, depth] of targets) o.connect(this._gn(depth)).connect(param);
    this._src(o, t); srcs.push(o); return o;
  },
  _loop(kind, t, dest, srcs) {
    const s = this._g.ctx.createBufferSource(); s.buffer = this._g.nb[kind]; s.loop = true; s.connect(dest);
    this._src(s, t, null, Math.random() * (s.buffer.duration - 0.2)); srcs.push(s); return s;
  },
  /** Short filtered noise burst from the shared white buffer (optional filter sweep). */
  _burst(t, dur, ftype, f, q, vol, dest, f2, atk = 0.003) {
    if (!this._ok()) return;
    const g = this._g, s = g.ctx.createBufferSource(); s.buffer = g.nb.white; s.loop = true;
    const fl = this._flt(ftype, f, q);
    if (f2) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + dur); }
    const [e, end] = this._env(dest || g.sfx, t, atk, vol, Math.max(0.01, dur - atk));
    s.connect(fl).connect(e);
    this._src(s, t, end, Math.random() * 1.5);
  },
  /** Additive voice: parts = [[ratio, amp, decay, type?], …]. */
  _partials(t, f, parts, vel, dest, atk = 0.004) {
    for (const [r, a, d, ty] of parts) {
      if (!this._ok(dest !== this._g.sfx)) return;
      const [e, end] = this._env(dest, t, atk, vel * a, d);
      this._osc(ty || 'sine', f * r, t, end, e);
    }
  },
  _glide(t, f1, f2, dur, vol, dest, type = 'sine', atk = 0.004) {
    if (!this._ok()) return;
    const [e, end] = this._env(dest || this._g.sfx, t, atk, vol, dur);
    const o = this._osc(type, f1, t, end, e);
    o.frequency.exponentialRampToValueAtTime(f2, t + Math.max(0.01, dur * 0.8));
  },
  _duck(level = 0.3, hold = 2) {
    const g = this._g; if (!g) return;
    const t = this._t();
    for (const p of [g.musicIn.gain, g.ambIn.gain]) {
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t);
      p.setTargetAtTime(level, t, 0.06); p.setTargetAtTime(1, t + hold, 0.5);
    }
  },

  /* Legacy single tone — signature kept for dive_sfx.js / tank_p7.js. */
  _tone(freq, type, vol, atk, hold, rel, dst, delay = 0) {
    const c = this._gc(); if (!c || !this._ok()) return;
    const t = this._t() + (delay || 0) + 0.004;
    let dest = dst || this._g.sfx;
    if (type === 'square' || type === 'sawtooth') { dest = this._flt('lowpass', Math.min(2600, freq * 3.5), 0.4, dest); vol *= 0.75; }
    const [e, end] = this._env(dest, t, Math.max(0.002, atk), vol, Math.max(0.02, rel), hold || 0);
    this._osc(type || 'sine', freq, t, end, e);
  },
  /* Legacy noise helper (same signature), now reusing the shared buffer. */
  _noise(dur, freq, q, vol, type = 'bandpass', delay = 0, sweepTo = null) {
    if (!this._gc()) return;
    this._burst(this._t() + delay + 0.004, dur, type, freq, q, vol, this._g.sfx, sweepTo);
  },

  /* ================= synth voices (music & stingers) ================= */
  _vEpiano(t, m, dur, vel, dest) {
    if (!this._ok(true)) return;
    const c = this._g.ctx, f = _amMtof(m), end = t + dur + 1.3;
    const car = c.createOscillator(), mod = c.createOscillator(), mg = this._gn(0), g = this._gn(0, dest);
    car.frequency.value = f; mod.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(f * 0.06, t + 0.7);
    mod.connect(mg).connect(car.frequency); car.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(vel * 0.4, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, end);
    this._src(car, t, end + 0.02); this._src(mod, t, end + 0.02);
  },
  _vMarimba(t, m, dur, vel, dest) { this._partials(t, _amMtof(m), [[1, 1, 0.9 + Math.min(0.6, dur * 0.3)], [3.93, 0.2, 0.09]], vel, dest, 0.003); },
  _vKalimba(t, m, dur, vel, dest) { this._partials(t, _amMtof(m), [[1, 1, 1.4], [5.4, 0.14, 0.07], [2, 0.07, 0.4]], vel, dest, 0.003); },
  _vBell(t, m, dur, vel, dest) { this._partials(t, _amMtof(m), [[1, 1, 3.2], [2.0, 0.45, 2.1], [2.76, 0.3, 1.3], [4.07, 0.16, 0.8], [5.43, 0.07, 0.4]], vel, dest, 0.004); },
  _vBass(t, m, dur, vel, dest) { this._partials(t, _amMtof(m), [[1, 1, Math.max(0.5, dur)], [2, 0.18, 0.3]], vel, dest, 0.02); },
  _vPad(t, ms, dur, vel, dest) {
    if (!this._ok(true)) return;
    const atk = Math.min(1.3, dur * 0.4), rel = 1.8, end = t + dur + rel;
    const lp = this._flt('lowpass', 900, 0.3), g = this._gn(0, dest); lp.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + atk);
    g.gain.setValueAtTime(vel, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end);
    for (const m of ms) for (const dt of [-7, 7]) { const o = this._osc('triangle', _amMtof(m), t, end + 0.02, lp); o.detune.value = dt; }
  },
  _play(e, dest) {
    const fn = { epiano: '_vEpiano', marimba: '_vMarimba', kalimba: '_vKalimba', bell: '_vBell', bass: '_vBass', pad: '_vPad' }[e.k];
    if (fn) this[fn](e.t, e.m, e.d, e.v, dest || this._g.musicIn);
  },
  /** Play a list of [delay, voice, midi(s), dur, vel] on the sfx bus. */
  _seq(list, base = 0) {
    if (!this._gc()) return;
    const t0 = this._t() + 0.01 + base;
    for (const [d, k, m, dur, v] of list) this._play({ t: t0 + d, k, m, d: dur, v }, this._g.sfx);
  },

  /* ================= SFX ================= */
  sfxButton() { // soft wooden tap
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._burst(t, 0.04, 'bandpass', 1750, 3.2, 0.2);
    this._glide(t, 620, 480, 0.05, 0.05);
  },
  sfxPop() { if (!this._gc()) return; this._glide(this._t() + 0.004, 560, 1100, 0.07, 0.1); },
  sfxLaunch(ratio = 0.5) { if (!this._gc()) return; this._glide(this._t() + 0.004, 350 + ratio * 120, 160, 0.22, 0.18); },
  sfxCatch() { this._seq([[0, 'marimba', 72, 0.3, 0.16], [0.09, 'marimba', 76, 0.3, 0.15], [0.18, 'marimba', 79, 0.5, 0.15]]); },
  sfxCoin() { // pickup: two small bells, up
    if (!this._gc()) return; const t = this._t() + 0.004, P = [[1, 1, 0.35], [2.0, 0.3, 0.2], [3.0, 0.1, 0.1]];
    this._partials(t, 987.8, P, 0.1, this._g.sfx); this._partials(t + 0.07, 1318.5, P, 0.1, this._g.sfx);
  },
  sfxBuy() { // coin clink
    if (!this._gc()) return; const t = this._t() + 0.004, P = [[1, 1, 0.16], [2.76, 0.35, 0.08], [5.4, 0.14, 0.04]];
    this._partials(t, 2093, P, 0.085, this._g.sfx, 0.001); this._partials(t + 0.075, 2490, P, 0.075, this._g.sfx, 0.001);
    this._burst(t, 0.02, 'highpass', 5000, 0.7, 0.04);
  },
  sfxSell() { this.sfxBuy(); this._seq([[0.12, 'kalimba', 88, 0.3, 0.07], [0.2, 'kalimba', 92, 0.3, 0.06], [0.28, 'kalimba', 95, 0.4, 0.06]]); },
  sfxBreed() { this._seq([[0, 'kalimba', 67, 0.3, 0.12], [0.1, 'kalimba', 71, 0.3, 0.11], [0.2, 'kalimba', 74, 0.3, 0.11], [0.3, 'kalimba', 79, 0.5, 0.11], [0.42, 'bell', 83, 0.6, 0.04]]); },
  sfxAchievement() {
    this._seq([[0, 'marimba', 72, 0.3, 0.14], [0.08, 'marimba', 76, 0.3, 0.13], [0.16, 'marimba', 79, 0.3, 0.13], [0.24, 'marimba', 84, 0.5, 0.13],
      [0.42, 'kalimba', 91, 0.4, 0.07], [0.49, 'kalimba', 95, 0.4, 0.06], [0.56, 'bell', 96, 0.8, 0.035]]);
  },
  sfxLevelUp() {
    if (!this._gc()) return; this._duck(0.6, 1);
    this._seq([[0, 'kalimba', 79, 0.2, 0.11], [0.08, 'kalimba', 84, 0.2, 0.11], [0.16, 'kalimba', 88, 0.3, 0.11], [0.26, 'bell', 91, 0.8, 0.04]]);
  },
  sfxToTank() { // splash into the tank + a few bubbles
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._burst(t, 0.24, 'bandpass', 760, 1, 0.18, null, 320);
    for (let i = 0; i < 3; i++) this._glide(t + 0.08 + i * 0.07, _amRand(500, 900), _amRand(1000, 1500), 0.06, 0.05);
  },
  sfxDoor() { // latch, soft wooden thump, a breath of outside air
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._burst(t, 0.025, 'bandpass', 2400, 4, 0.12);
    this._glide(t + 0.03, 120, 70, 0.2, 0.18);
    this._burst(t + 0.03, 0.15, 'lowpass', 420, 0.7, 0.12);
    this._burst(t + 0.08, 0.6, 'bandpass', 700, 0.8, 0.05, null, 1200, 0.2);
  },
  sfxSleep() {
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._duck(0.5, 2.5);
    this._burst(t, 1.0, 'lowpass', 900, 0.5, 0.05, null, 300, 0.4);
    this._seq([[0.1, 'epiano', 69, 0.6, 0.06], [0.55, 'epiano', 65, 1.0, 0.055]]);
  },
  // ── fishing ──
  sfxCastWhoosh(p = 0.5) {
    if (!this._gc() || !this._ok()) return;
    const g = this._g, t = this._t() + 0.004, dur = 0.34 + p * 0.16, s = g.ctx.createBufferSource(); s.buffer = g.nb.white;
    const fl = this._flt('bandpass', 400, 0.9), e = this._gn(0, g.sfx);
    fl.frequency.setValueAtTime(380, t); fl.frequency.exponentialRampToValueAtTime(1800 + p * 900, t + dur * 0.45); fl.frequency.exponentialRampToValueAtTime(600, t + dur);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.16 + p * 0.1, t + dur * 0.45); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(e); this._src(s, t, t + dur + 0.02, Math.random());
  },
  sfxPlop() {
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._glide(t, 320, 950, 0.1, 0.15);
    this._glide(t, 150, 85, 0.12, 0.13);
    this._burst(t + 0.01, 0.14, 'bandpass', 1100, 1.1, 0.08);
  },
  sfxNibble() { if (!this._gc()) return; const t = this._t() + 0.004; this._glide(t, 1150, 980, 0.04, 0.05); this._glide(t + 0.06, 980, 860, 0.04, 0.04); },
  sfxBiteAlarm() {
    if (!this._gc()) return; const t = this._t() + 0.004, P = [[1, 1, 0.3], [2, 0.3, 0.15], [3, 0.1, 0.08]];
    this._burst(t, 0.28, 'bandpass', 900, 0.9, 0.18, null, 500);
    this._partials(t, 1174.7, P, 0.12, this._g.sfx); this._partials(t + 0.1, 1568, P, 0.11, this._g.sfx);
  },
  sfxHookSet(perfect) {
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._glide(t, 190, 90, 0.13, 0.17);
    this._burst(t, 0.07, 'lowpass', 700, 0.7, 0.1);
    if (perfect) this._seq([[0.05, 'bell', 88, 0.4, 0.05], [0.12, 'kalimba', 95, 0.3, 0.06]]);
  },
  sfxReelClick(tension = 0.3) { if (!this._gc()) return; this._burst(this._t() + 0.003, 0.014, 'bandpass', 1700 + tension * 1500, 5, 0.07 + tension * 0.04); },
  sfxWarn() { this._tone(392, 'sine', 0.07, 0.02, 0.08, 0.12); this._tone(370, 'sine', 0.07, 0.02, 0.08, 0.14, null, 0.15); },
  sfxSnap() {
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._burst(t, 0.05, 'highpass', 2500, 0.7, 0.13);
    this._glide(t, 1400, 260, 0.25, 0.1, null, 'triangle');
    this.stingSnap(0.2);
  },
  sfxSpook() { if (!this._gc()) return; const t = this._t() + 0.004; this._burst(t, 0.16, 'bandpass', 1400, 1, 0.07, null, 500); this._glide(t + 0.02, 520, 390, 0.12, 0.05); },
  /** V5-V: a thunder rumble `delay` s after a lightning flash (same synth as the ambient storm layer). */
  sfxThunder(delay = 1) {
    if (!this._gc() || !this._LAYERS.thunder) return;
    try { this._LAYERS.thunder.fire.call(this, this._t() + Math.max(0, delay), 0.7, this._g.sfx); } catch (e) { /* audio is optional */ }
  },
  sfxSplash() {
    if (!this._gc()) return; const t = this._t() + 0.004;
    this._burst(t, 0.5, 'bandpass', 1300, 0.6, 0.26, null, 350);
    this._burst(t + 0.04, 0.25, 'highpass', 3000, 0.7, 0.05);
    for (let i = 0; i < 4; i++) this._glide(t + _amRand(0.06, 0.4), _amRand(1500, 3500), _amRand(900, 1400), 0.04, 0.03);
  },
  sfxCatchChime(rarity = 'common', isNew = false) {
    if (!this._gc()) return;
    if (rarity === 'rare' || rarity === 'legendary') this.stingRare(rarity === 'legendary');
    else this._seq(rarity === 'uncommon'
      ? [[0, 'marimba', 72, 0.3, 0.15], [0.085, 'marimba', 76, 0.3, 0.14], [0.17, 'marimba', 79, 0.3, 0.14], [0.255, 'marimba', 84, 0.6, 0.14]]
      : [[0, 'marimba', 72, 0.3, 0.15], [0.085, 'marimba', 76, 0.3, 0.14], [0.17, 'marimba', 79, 0.6, 0.14]]);
    if (isNew) this.stingNewSpecies(rarity === 'rare' || rarity === 'legendary' ? 1.6 : 0.5);
  },

  /* ================= stingers ================= */
  stingNewSpecies(delay = 0) { // lydian sparkle (F lydian: F A C E G B)
    if (!this._gc()) return; this._duck(0.35, 2.6 + delay);
    this._seq([[0, 'pad', [53, 57, 60, 64], 1.6, 0.04], [0, 'kalimba', 77, 0.3, 0.1], [0.11, 'kalimba', 81, 0.3, 0.1], [0.22, 'kalimba', 84, 0.3, 0.1],
      [0.33, 'kalimba', 88, 0.3, 0.1], [0.44, 'kalimba', 91, 0.4, 0.09], [0.58, 'bell', 95, 1, 0.045]], delay);
  },
  stingRare(legend = false) { // shimmering D major
    if (!this._gc()) return; this._duck(0.3, legend ? 4.2 : 3.2);
    const L = [[0, 'bass', 50, 1.2, 0.12], [0, 'pad', [62, 66, 69, 73], 2.2, 0.05], [0, 'marimba', 74, 0.3, 0.15], [0.1, 'marimba', 78, 0.3, 0.14],
      [0.2, 'marimba', 81, 0.3, 0.14], [0.3, 'marimba', 86, 0.6, 0.14], [0.45, 'bell', 93, 1.2, 0.05]];
    if (legend) L.push([0.75, 'kalimba', 88, 0.3, 0.09], [0.85, 'kalimba', 90, 0.3, 0.09], [0.95, 'kalimba', 93, 0.3, 0.09], [1.05, 'kalimba', 98, 0.5, 0.08], [1.2, 'bell', 86, 1.5, 0.05]);
    this._seq(L);
  },
  stingChapter() { // little fanfare I–IV–V–I
    if (!this._gc()) return; this._duck(0.25, 4.5);
    const b = 0.3, C = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79]], mel = [79, 81, 83, 84], L = [];
    C.forEach((ch, i) => {
      const d = i * b * (i === 3 ? 1.15 : 1), long = i === 3;
      L.push([d, 'pad', ch.map(x => x - 12), long ? 2.4 : b, 0.045], [d, 'bass', ch[0] - 24, long ? 1.6 : b, 0.12]);
      for (const m of ch) L.push([d, 'epiano', m, long ? 1.2 : b, 0.045]);
      L.push([d, 'marimba', mel[i], long ? 1 : b, 0.14]);
    });
    L.push([1.2, 'bell', 96, 1.6, 0.05], [1.32, 'kalimba', 91, 0.4, 0.07]);
    this._seq(L);
  },
  sfxChapter() { this.stingChapter(); },
  stingDaySummary() { // lullaby in F, 3/4
    if (!this._gc()) return; this._duck(0.2, 7);
    const b = 0.6, mel = [[0, 72, 1], [1, 69, 1], [2, 65, 1], [3, 67, 1], [4, 69, 1], [5, 65, 1], [6, 64, 1], [7, 65, 1], [8, 67, 1], [9, 65, 3]];
    const L = [[0, 'pad', [53, 57, 60], 3 * b, 0.04], [3 * b, 'pad', [58, 62, 65], 3 * b, 0.04], [6 * b, 'pad', [55, 60, 64], 3 * b, 0.04], [9 * b, 'pad', [53, 57, 60], 3 * b, 0.045]];
    for (const [i, m, d] of mel) L.push([i * b, 'epiano', m, d * b, 0.075]);
    L.push([9 * b, 'bell', 89, 2, 0.025]);
    this._seq(L, 0.3);
  },
  stingSnap(delay = 0) { // sad little fall (A minor)
    if (!this._gc()) return; this._duck(0.5, 2);
    this._seq([[0, 'epiano', 64, 0.35, 0.06], [0.28, 'epiano', 60, 0.35, 0.055], [0.56, 'epiano', 57, 1.2, 0.055], [0.56, 'pad', [45, 52, 57], 1.4, 0.03]], delay);
  },

  /* ================= environment ================= */
  _keyOf(s) { return ({ home: 'home', tank: 'tank', breed: 'tank', fishing: 'fishing', dive: 'dive' })[s] || 'city'; },
  _curScene() { return (typeof Game !== 'undefined' && Game.scene) || this._scene; },
  _mkEnv(key, tod, weather, zone, minute) {
    const w = weather === 'night' ? 'sunny' : (weather || 'sunny');
    return { key, tod, weather: w, zone, minute, rain: (w === 'rainy' || w === 'storm') ? 1 : 0, storm: w === 'storm' ? 1 : 0, night: tod === 'night' };
  },
  _readEnv() {
    const o = this._envOverride;
    if (o) return this._mkEnv(o.key, o.tod || 'noon', o.weather, o.zone || 'river', o.minute || 720);
    let tod = 'noon', weather = 'sunny', zone = 'river', minute = 720;
    try {
      tod = getCurrentTimeOfDay(); weather = getCurrentWeather(); minute = Clock.state().minute;
      zone = (Game.state && Game.state.currentZone) || 'river';
    } catch (e) { /* title screen / early load */ }
    return this._mkEnv(this._keyOf(this._curScene()), tod, weather, zone, minute);
  },

  switchScene(scene) { this._scene = scene; this._envDirty = true; },

  _tick() {
    const g = this._g;
    if (!g || this.muted || document.hidden || g.ctx.state !== 'running') return;
    try { this._step(g.ctx.currentTime); }
    catch (e) { if (this._errs++ < 3) console.warn('AudioManager', e); }
  },
  _step(now) {
    const g = this._g;
    const sceneKey = this._envOverride ? this._envOverride.key : this._keyOf(this._curScene());
    if (this._envDirty || !g.env || g.env.key !== sceneKey || now - g.lastEnv > 3) {
      g.env = this._readEnv(); g.lastEnv = now; this._envDirty = false;
      this._ambUpdate(g.env, now);
    }
    const from = Math.max(g.schedUntil, now), to = now + this.LOOK;
    if (to > from) {
      this._ambEvents(from, to);
      this._musTick(g.env, from, to);
      g.schedUntil = to;
    }
    this._reap(now);
  },

  /* ================= ambience ================= */
  // Per-scene layer levels (0 = off). Continuous layers are built/destroyed on demand.
  _AMB_DEF: {
    tank: e => ({ hum: 1, bubbles: 1 }),
    home: e => ({ room: 1, tick: 1, wavesFar: e.rain ? 0.6 : 1, rainWin: e.rain, drips: e.rain, crickets: e.night ? 0.45 : 0, thunder: e.storm * 0.5 }),
    city: e => ({ waves: 1, wind: 0.45 + e.storm * 0.5 + (e.weather === 'cloudy' ? 0.15 : 0), gulls: e.night ? 0 : (e.tod === 'morning' ? 1 : 0.7),
      rain: e.rain * 0.8, drops: e.rain * 0.8, crickets: e.night ? 0.8 : 0, thunder: e.storm * 0.8 }),
    fishing: e => {
      const z = e.zone;
      return { lap: 1, wind: ({ ocean: 0.7, polar: 0.95, deep: 0.6, coastal: 0.45 }[z] || 0.3) + e.storm * 0.4,
        reeds: (z === 'river' || z === 'mangrove') ? 0.9 : 0, rain: e.rain, drops: e.rain, stormbed: e.storm, thunder: e.storm,
        crickets: e.night && z !== 'polar' && z !== 'deep' && z !== 'ocean' ? 1 : 0, gulls: (!e.night && (z === 'coastal' || z === 'ocean')) ? 0.6 : 0 };
    },
    dive: e => ({ under: 1, bubbles: 0.7, whale: 1 }),
  },
  // v = layer output level; mk(t) → { out, srcs }; ev layers: rate (events/s) or every (s) + fire(t, level, dest, k)
  _LAYERS: {
    hum: { v: 0.8, mk(t) {
      const o = this._gn(1), s = [];
      this._loop('brown', t, this._flt('lowpass', 160, 0.7, this._gn(0.2, o)), s);
      s.push(this._osc('sine', 100, t, null, this._gn(0.012, o)));
      const tg = this._gn(0.3, o); this._loop('pink', t, this._flt('bandpass', 1600, 0.7, tg), s);
      this._lfo(t, 0.13, [[tg.gain, 0.1]], s);
      return { out: o, srcs: s };
    } },
    room: { v: 0.3, mk(t) { const o = this._gn(1), s = []; this._loop('pink', t, this._flt('lowpass', 350, 0.5, o), s); return { out: o, srcs: s }; } },
    wavesFar: { v: 0.5, mk(t) {
      const o = this._gn(1), s = [], g = this._gn(0.45, o);
      this._loop('brown', t, this._flt('lowpass', 480, 0.5, g), s);
      this._lfo(t, 0.07, [[g.gain, 0.3]], s); return { out: o, srcs: s };
    } },
    waves: { v: 0.6, mk(t) {
      const o = this._gn(1), s = [], g = this._gn(0.45, o), lp = this._flt('lowpass', 900, 0.5, g);
      this._loop('pink', t, lp, s);
      this._lfo(t, 0.09, [[lp.frequency, 380], [g.gain, 0.32]], s);
      this._lfo(t, 0.031, [[g.gain, 0.12]], s); return { out: o, srcs: s };
    } },
    lap: { v: 0.6, mk(t) {
      const o = this._gn(1), s = [], g = this._gn(0.4, o), gb = this._gn(0.35, o);
      this._loop('pink', t, this._flt('bandpass', 550, 0.8, g), s);
      this._loop('brown', t, this._flt('lowpass', 260, 0.6, gb), s);
      this._lfo(t, 0.27, [[g.gain, 0.16]], s); this._lfo(t, 0.43, [[g.gain, 0.12]], s); this._lfo(t, 0.19, [[gb.gain, 0.15]], s);
      return { out: o, srcs: s };
    } },
    wind: { v: 0.45, mk(t) {
      const o = this._gn(1), s = [], g = this._gn(0.5, o), bp = this._flt('bandpass', 500, 1.4, g);
      this._loop('pink', t, bp, s);
      this._lfo(t, 0.05, [[bp.frequency, 280]], s); this._lfo(t, 0.037, [[g.gain, 0.32]], s); return { out: o, srcs: s };
    } },
    reeds: { v: 0.2, mk(t) {
      const o = this._gn(1), s = [], g = this._gn(0.3, o);
      this._loop('white', t, this._flt('bandpass', 4200, 0.7, g), s);
      this._lfo(t, 0.11, [[g.gain, 0.22]], s); this._lfo(t, 0.23, [[g.gain, 0.08]], s); return { out: o, srcs: s };
    } },
    rain: { v: 0.22, mk(t) { const o = this._gn(1), s = []; this._loop('white', t, this._flt('highpass', 1000, 0.5, this._flt('lowpass', 5000, 0.5, o)), s); return { out: o, srcs: s }; } },
    rainWin: { v: 0.28, mk(t) { const o = this._gn(1), s = []; this._loop('pink', t, this._flt('bandpass', 2200, 0.5, o), s); return { out: o, srcs: s }; } },
    stormbed: { v: 0.5, mk(t) {
      const o = this._gn(1), s = [], g = this._gn(0.6, o);
      this._loop('brown', t, this._flt('lowpass', 110, 0.5, g), s); this._lfo(t, 0.06, [[g.gain, 0.4]], s); return { out: o, srcs: s };
    } },
    under: { v: 0.7, mk(t) {
      const o = this._gn(1), s = [], lp = this._flt('lowpass', 260, 0.6, o);
      this._loop('brown', t, lp, s); this._lfo(t, 0.05, [[lp.frequency, 90]], s);
      s.push(this._osc('sine', 46, t, null, this._gn(0.1, o)), this._osc('sine', 69.4, t, null, this._gn(0.05, o)));
      const sh = this._gn(0.03, o); this._loop('pink', t, this._flt('bandpass', 900, 2, sh), s); this._lfo(t, 0.08, [[sh.gain, 0.025]], s);
      return { out: o, srcs: s };
    } },
    // ── sporadic events ──
    bubbles: { ev: 1, rate: 0.6, fire(t, L, dest) {
      const n = 1 + Math.floor(Math.random() * 3.5), p = this._pan(_amRand(-0.6, 0.6), dest);
      let tt = t;
      for (let i = 0; i < n; i++) { const f = _amRand(380, 1300); this._glide(tt, f, f * _amRand(1.5, 2.2), 0.08, 0.07 * L * _amRand(0.5, 1), p); tt += _amRand(0.04, 0.14); }
    } },
    tick: { ev: 1, every: 1, fire(t, L, dest, k) {
      this._burst(t, 0.03, 'bandpass', k % 2 ? 2600 : 3300, 4, 0.09 * L, this._pan(0.35, dest));
    } },
    gulls: { ev: 1, rate: 1 / 13, fire(t, L, dest) {
      const n = 2 + Math.floor(Math.random() * 2), base = _amRand(1350, 1700), p = this._pan(_amRand(-0.8, 0.8), dest);
      for (let i = 0; i < n; i++) {
        if (!this._ok(true)) return;
        const tt = t + i * _amRand(0.28, 0.42), [e, end] = this._env(this._flt('lowpass', 3200, 0.5, p), tt, 0.03, 0.028 * L, 0.22, 0.12);
        const o = this._osc('triangle', base * 0.9, tt, end, e);
        o.frequency.exponentialRampToValueAtTime(base * 1.25, tt + 0.07); o.frequency.exponentialRampToValueAtTime(base * 0.72, tt + 0.36);
        const v = this._g.ctx.createOscillator(); v.frequency.value = 23; v.connect(this._gn(40)).connect(o.frequency); this._src(v, tt, end);
      }
    } },
    crickets: { ev: 1, rate: 0.8, fire(t, L, dest) {
      if (!this._ok(true)) return;
      const f = _amRand(4100, 4700), n = 3 + Math.floor(Math.random() * 3), v = 0.02 * L, g = this._gn(0, this._pan(_amRand(-0.9, 0.9), dest));
      for (let i = 0; i < n; i++) { const pt = t + i * 0.055; g.gain.setValueAtTime(0, pt); g.gain.linearRampToValueAtTime(v, pt + 0.008); g.gain.linearRampToValueAtTime(0, pt + 0.03); }
      this._osc('sine', f, t, t + n * 0.055 + 0.05, g);
    } },
    drops: { ev: 1, rate: 7, fire(t, L, dest) { const f = _amRand(2200, 5200); this._glide(t, f, f * 0.7, 0.014, 0.012 * L * _amRand(0.4, 1), this._pan(_amRand(-0.9, 0.9), dest)); } },
    drips: { ev: 1, rate: 1.1, fire(t, L, dest) { const f = _amRand(1100, 2400); this._glide(t, f, f * 0.55, 0.09, 0.03 * L, this._pan(_amRand(-0.5, 0.5), dest)); } },
    thunder: { ev: 1, rate: 1 / 20, fire(t, L, dest) {
      if (!this._ok(true)) return;
      const g = this._g, s = g.ctx.createBufferSource(); s.buffer = g.nb.brown; s.loop = true;
      const lp = this._flt('lowpass', 900, 0.5), e = this._gn(0, dest), end = t + _amRand(4.5, 6);
      lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(70, t + 3);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.3 * L, t + 0.04); e.gain.exponentialRampToValueAtTime(0.12 * L, t + 0.4);
      e.gain.linearRampToValueAtTime(0.55 * L, t + 0.9); e.gain.exponentialRampToValueAtTime(0.0001, end);
      s.connect(lp).connect(e); this._src(s, t, end + 0.05, Math.random() * 2);
    } },
    whale: { ev: 1, rate: 1 / 22, fire(t, L, dest) {
      if (!this._ok(true)) return;
      const [e, end] = this._env(this._flt('lowpass', 600, 0.5, dest), t, 1.0, 0.035 * L, 1.6, 0.6);
      const o = this._osc('sine', 220, t, end, e); o.frequency.exponentialRampToValueAtTime(150, t + 2.8);
      const o2 = this._osc('sine', 440, t, end, this._gn(0.3, e)); o2.frequency.exponentialRampToValueAtTime(300, t + 2.8);
    } },
  },
  _ambUpdate(env, t) {
    const A = this._g.amb, want = this.vol.amb > 0 && !this._g.noAmb ? env.key : null;
    if (!A.cur || A.cur.key !== want) {
      if (A.cur) this._grpKill(A.cur, t + 1.5);
      A.cur = want && this._AMB_DEF[want] ? this._grpNew(want, t) : null;
    }
    if (A.cur) this._grpLevels(A.cur, this._AMB_DEF[A.cur.key](env), t);
  },
  _grpNew(key, t) {
    const out = this._gn(0, this._g.ambIn);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 1.5);
    const G = { key, out, cont: {}, ev: {} }; this._g.amb.groups.push(G); return G;
  },
  _grpKill(G, until) {
    if (G.dead) return;
    const t = this._t(), p = G.out.gain;
    G.dead = true; G.killAt = until + 0.3;
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t);
    p.linearRampToValueAtTime(0, until);
    for (const id in G.cont) this._layStop(G.cont[id], until + 0.1);
  },
  _layStop(lay, at) { for (const s of lay.srcs) { try { s.stop(at); } catch (e) {} } },
  _grpLevels(G, lv, t) {
    for (const id in G.cont) if (!(id in lv)) lv[id] = 0;
    for (const id in lv) {
      const def = this._LAYERS[id], L = lv[id] || 0; if (!def) continue;
      if (def.ev) { G.ev[id] = L; continue; }
      const cur = G.cont[id];
      if (L > 0.001) {
        if (!cur) {
          if (!this._ok(true)) continue;
          const lay = def.mk.call(this, t); lay.L = L;
          lay.out.gain.setValueAtTime(0, t); lay.out.gain.linearRampToValueAtTime(L * def.v, t + 2.5);
          lay.out.connect(G.out); G.cont[id] = lay;
        } else if (Math.abs(cur.L - L) > 0.01) { cur.L = L; cur.out.gain.setTargetAtTime(L * def.v, t, 1); }
      } else if (cur) {
        cur.out.gain.setTargetAtTime(0, t, 0.6); this._layStop(cur, t + 3); delete G.cont[id];
      }
    }
  },
  _ambEvents(from, to) {
    const G = this._g.amb.cur; if (!G || G.dead) return;
    const dt = to - from;
    for (const id in G.ev) {
      const L = G.ev[id]; if (!L) continue;
      const def = this._LAYERS[id];
      if (def.every) { for (let k = Math.ceil(from / def.every); k * def.every < to; k++) def.fire.call(this, k * def.every, L, G.out, k); continue; }
      for (let m = def.rate * L * dt; m > 0; m -= 1) if (Math.random() < Math.min(1, m) && this._ok(true)) def.fire.call(this, from + Math.random() * dt, L, G.out, 0);
    }
  },
  _reap(now) {
    const A = this._g.amb;
    A.groups = A.groups.filter(G => { if (G.dead && now > G.killAt) { try { G.out.disconnect(); } catch (e) {} return false; } return true; });
  },
  /** City clock-tower bells on the hour (GameBus 'clock:hour'). */
  _onHour(c) {
    const g = this._g; if (!g || this.muted || this.vol.amb <= 0 || !g.amb.cur || g.amb.cur.key !== 'city') return;
    if (this._simT == null && (document.hidden || g.ctx.state !== 'running')) return;
    const h = Math.floor((c && c.minute != null ? c.minute : 720) / 60) % 24, t = this._t() + 0.1, dest = g.amb.cur.out;
    if (h === 12 || h === 18) {
      [76, 72, 74, 67].forEach((m, i) => this._vBell(t + i * 0.7, m, 1, 0.07, dest));
      this._vBell(t + 3.2, 60, 2, 0.09, dest);
    } else this._vBell(t, 67, 2, 0.07, dest);
  },

  /* ================= music ================= */
  _MOODS: {
    morning: { root: 62, mel: [0, 2, 4, 7, 9], cs: [0, 2, 4, 5, 7, 9, 11], prog: 'maj', bpm: 92, dens: 0.72, gap: [5, 10], beats: 4 },
    noon: { root: 65, mel: [0, 2, 4, 6, 7, 9, 11], cs: [0, 2, 4, 6, 7, 9, 11], prog: 'lyd', bpm: 100, dens: 0.74, gap: [5, 9], beats: 4 },
    evening: { root: 63, mel: [0, 2, 4, 7, 9], cs: [0, 2, 4, 5, 7, 9, 11], prog: 'maj', bpm: 80, dens: 0.56, gap: [6, 12], beats: 4 },
    night: { root: 57, mel: [0, 2, 4, 6, 7, 11], cs: [0, 2, 4, 6, 7, 9, 11], prog: 'lyd', bpm: 62, dens: 0.36, gap: [9, 17], beats: 3 },
  },
  _PROGS: {
    maj: [[0, 5, 3, 4], [0, 3, 0, 4], [0, 5, 1, 4], [3, 4, 0, 0], [0, 2, 3, 4], [5, 3, 4, 0], [0, 3, 5, 4]],
    lyd: [[0, 1, 0, 1], [0, 1, 4, 0], [5, 1, 0, 0], [0, 1, 2, 1], [0, 4, 1, 0]],
  },
  _SCN: {
    tank: { dens: 0.6, tempo: 0.86, pad: 1.25, bass: 0, voice: 'epiano', gap: 1.3 },
    home: { dens: 0.85, tempo: 0.93, pad: 1.1, bass: 0.5, voice: 'epiano', gap: 1.1 },
    city: { dens: 1.05, tempo: 1.04, pad: 0.9, bass: 0.8, voice: 'kalimba', gap: 1 },
    fishing: { dens: 1.15, tempo: 1.08, pad: 0.8, bass: 1, voice: 'marimba', gap: 0.9 },
    dive: { dens: 0.3, tempo: 0.7, pad: 1.4, bass: 0, voice: 'epiano', gap: 1.6 },
  },
  _musTick(env, from, to) {
    const g = this._g, mus = g.mus;
    if (this.vol.music <= 0 || g.noMusic) { mus.q.length = 0; return; }
    if (mus.scene !== env.key) { mus.scene = env.key; mus.q.length = 0; mus.next = from + (mus.n ? _amRand(1.5, 3) : 1); }
    if (!mus.q.length && to >= mus.next) this._phrase(Math.max(mus.next, from + 0.05), env);
    while (mus.q.length && mus.q[0].t < to) {
      const e = mus.q.shift();
      if (e.t >= from - 0.05 && this._ok(true)) this._play(e);
    }
  },
  /** One musical phrase (2–4 bars: pad chord + bass + melody with a repeated motif), then a silent gap. */
  _phrase(t0, env) {
    const M = this._MOODS[env.tod] || this._MOODS.noon, S = this._SCN[env.key] || this._SCN.city, mus = this._g.mus;
    if (mus.n++ % 3 === 0) mus.shift = _amPick([0, 0, 0, 5, -5, 2, -2]);
    const root = M.root + mus.shift, bpm = M.bpm * S.tempo * _amRand(0.97, 1.03), beat = 60 / bpm, B = M.beats;
    const bars = Math.random() < 0.25 ? 2 : 4, prog = _amPick(this._PROGS[M.prog]).slice(0, bars);
    const dens = Math.min(1, M.dens * S.dens), voice = env.night ? 'epiano' : S.voice;
    const chord = d => [0, 2, 4].map(k => { const i = d + k; return root + M.cs[i % 7] + 12 * Math.floor(i / 7); });
    const pool = []; for (let o = 0; o < 2; o++) for (const s of M.mel) pool.push(root + 12 + o * 12 + s); pool.push(root + 36);
    const RH = B === 3 ? [[[0, 1], [1, 1], [2, 1]], [[0, 2], [2, 1]], [[0, 1.5], [1.5, 0.5], [2, 1]], [[0, 3]]]
      : [[[0, 1], [1, 1], [2, 2]], [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]], [[0, 0.5], [0.5, 0.5], [1, 1], [2, 2]], [[0, 2], [2, 1], [3, 1]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]], [[0, 4]]];
    let idx = Math.floor(pool.length * _amRand(0.25, 0.5)), motif = null, steps = null;
    const q = [], nightMul = env.night ? 1.15 : 1;
    for (let b = 0; b < bars; b++) {
      const tb = t0 + b * B * beat, ct = chord(prog[b]), pcs = ct.map(x => ((x % 12) + 12) % 12);
      if (S.pad > 0) q.push({ t: tb, k: 'pad', m: ct.map(x => x - 12), d: B * beat, v: 0.03 * S.pad * nightMul });
      if (S.bass > 0) {
        q.push({ t: tb, k: 'bass', m: ct[0] - 24, d: beat * 1.6, v: 0.085 * S.bass });
        if (B === 4 && dens > 0.7 && Math.random() < 0.6) q.push({ t: tb + 2 * beat, k: 'bass', m: ct[Math.random() < 0.5 ? 0 : 2] - 24, d: beat, v: 0.065 * S.bass });
      }
      const reuse = b === 2 && motif, pat = reuse ? motif : _amPick(RH);
      if (b === 0) { motif = pat; steps = []; }
      pat.forEach(([o, d], i) => {
        const last = b === bars - 1 && i === pat.length - 1;
        const st = reuse ? steps[i] : _amPick([-2, -1, -1, 0, 1, 1, 2]);
        if (b === 0) steps.push(st);
        if (i > 0 && !last && Math.random() > dens) return;
        idx = Math.max(0, Math.min(pool.length - 1, idx + (st || 0)));
        let m = pool[idx];
        if (o === 0 || last) { for (const dm of [0, -1, 1, -2, 2, -3, 3]) if (pcs.includes((((m + dm) % 12) + 12) % 12)) { m += dm; break; } }
        q.push({ t: tb + o * beat + _amRand(-0.01, 0.01), k: voice, m, d: (last ? d + 1 : d) * beat, v: _amRand(0.1, 0.135) * (o === 0 ? 1.1 : 0.9) });
      });
    }
    const end = t0 + bars * B * beat;
    mus.next = end + _amRand(M.gap[0], M.gap[1]) * S.gap;
    mus.last = { tod: env.tod, key: env.key, root, bpm: Math.round(bpm), voice, bars, at: t0 };
    q.sort((a, b) => a.t - b.t); mus.q.push(...q);
  },

  /* ================= dev / verification ================= */
  _stats() {
    const g = this._g; if (!g) return { ctx: null };
    const A = g.amb;
    return { ctx: g.ctx.state, voices: g.voices, groups: A.groups.length, amb: A.cur && A.cur.key, layers: A.cur ? Object.keys(A.cur.cont) : [], q: g.mus.q.length, music: g.mus.last, env: g.env };
  },
  /** AnalyserNode tapped on the output (after mute). */
  _tap() { const g = this._g; if (!g) return null; if (!g.an) { g.an = g.ctx.createAnalyser(); g.an.fftSize = 2048; g.out.connect(g.an); } return g.an; },
  /**
   * Render `secs` of a scene offline: { scene, tod, weather, zone, secs, music, amb, at:[[time, fn(AudioManager)], …] }.
   * Uses the real engine with simulated time; returns the rendered AudioBuffer.
   */
  _renderOffline(o = {}) {
    const secs = o.secs || 8, sr = o.sr || 44100, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const oc = new OAC(2, Math.ceil(secs * sr), sr);
    const live = this._g, ov = this._envOverride, mu = this.muted;
    this.muted = false;
    try {
      const g = this._build(oc); this._g = g;
      g.noMusic = o.music === false; g.noAmb = o.amb === false;
      this._envOverride = { key: o.scene || 'tank', tod: o.tod || 'noon', weather: o.weather || 'sunny', zone: o.zone || 'river', minute: o.minute || 720 };
      const at = (o.at || []).slice();
      for (let t = 0; t < secs; t += 0.25) {
        this._simT = t; this._step(t);
        for (const a of at) if (a[0] >= t && a[0] < t + 0.25) a[1](this);
      }
    } finally { this._simT = null; this._g = live; this._envOverride = ov; this.muted = mu; }
    return oc.startRendering();
  },
};
