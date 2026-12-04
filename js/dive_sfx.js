'use strict';
// AquaWorld — 潜水音效（阶段 8）：只调用 AudioManager._tone(freq, type, vol, atk, hold, rel, dst, delay)
/* ============================================
   DIVE SFX
   Procedural one-shots built from AudioManager._tone so they follow the global sound switch
   (_tone does nothing while sound is off). Kept separate from js/audio.js on purpose.
   ============================================ */
const DiveSfx = {
  _t(f, type, vol, atk, hold, rel, delay = 0) {
    if (typeof AudioManager === 'undefined' || !AudioManager.enabled || !AudioManager._tone) return;
    try { AudioManager._tone(f, type, vol, atk, hold, rel, null, delay); } catch (e) { /* audio is optional */ }
  },
  /** Soft blub as a bubble rises: a quick upward glide faked with three short notes. */
  bubble(k = 1) { const b = 380 + Math.random() * 160; [b, b * 1.25, b * 1.55].forEach((f, i) => this._t(f, 'sine', 0.035 * k, 0.004, 0.006, 0.05, i * 0.025)); },
  splash() { [260, 200, 150].forEach((f, i) => this._t(f, 'triangle', 0.08, 0.005, 0.03, 0.18, i * 0.04)); this.bubble(1.4); },
  /** Net swish: a fast falling sweep. */
  net() { [900, 700, 520, 400].forEach((f, i) => this._t(f, 'triangle', 0.06, 0.003, 0.01, 0.06, i * 0.018)); },
  netCatch() { [523.25, 783.99, 1046.5].forEach((f, i) => this._t(f, 'sine', 0.14, 0.008, 0.05, 0.22, 0.06 + i * 0.07)); },
  netFull() { this._t(330, 'triangle', 0.08, 0.005, 0.05, 0.12); this._t(262, 'triangle', 0.08, 0.005, 0.05, 0.14, 0.09); },
  focus() { this._t(1480, 'sine', 0.035, 0.002, 0.01, 0.04); },
  shutter() { this._t(2400, 'square', 0.05, 0.001, 0.005, 0.03); this._t(1600, 'square', 0.05, 0.001, 0.005, 0.04, 0.05); this._t(880, 'sine', 0.1, 0.005, 0.02, 0.2, 0.08); },
  newSpecies() { [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => this._t(f, 'sine', 0.12, 0.01, 0.06, 0.3, 0.15 + i * 0.08)); },
  sting() { this._t(1200, 'sawtooth', 0.05, 0.002, 0.02, 0.08); this._t(600, 'square', 0.05, 0.002, 0.03, 0.12, 0.03); this._t(300, 'sine', 0.08, 0.005, 0.04, 0.2, 0.05); },
  hurt() { this._t(220, 'sawtooth', 0.07, 0.004, 0.05, 0.2); this._t(165, 'sine', 0.1, 0.004, 0.06, 0.25, 0.04); },
  eelWarn() { this._t(1760, 'sine', 0.06, 0.002, 0.03, 0.12); this._t(2093, 'sine', 0.05, 0.002, 0.03, 0.14, 0.09); },
  eelScare() { [700, 520, 380].forEach((f, i) => this._t(f, 'triangle', 0.07, 0.004, 0.02, 0.1, i * 0.05)); },
  /** Low rumble that announces the big shadow. */
  rumble() { [55, 58, 52].forEach((f, i) => this._t(f, 'sine', 0.22, 0.4, 0.6, 1.2, i * 0.5)); this._t(110, 'triangle', 0.05, 0.6, 0.6, 1.0, 0.3); },
  roar() { this._t(70, 'sawtooth', 0.12, 0.05, 0.3, 0.6); this._t(92, 'sawtooth', 0.08, 0.05, 0.3, 0.6, 0.06); this._t(46, 'sine', 0.2, 0.05, 0.4, 0.8); },
  heartbeat() { this._t(62, 'sine', 0.26, 0.01, 0.04, 0.16); this._t(55, 'sine', 0.2, 0.01, 0.04, 0.2, 0.18); },
  warn() { this._t(440, 'triangle', 0.06, 0.01, 0.06, 0.1); this._t(392, 'triangle', 0.06, 0.01, 0.06, 0.12, 0.13); },
  chestOpen() { this._t(196, 'triangle', 0.12, 0.005, 0.05, 0.2); [784, 988, 1175, 1568].forEach((f, i) => this._t(f, 'sine', 0.1, 0.006, 0.04, 0.32, 0.12 + i * 0.06)); },
  sparkle() { [2093, 2637, 3136].forEach((f, i) => this._t(f, 'sine', 0.04, 0.003, 0.02, 0.2, i * 0.05)); },
  diary() { [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => this._t(f, 'sine', 0.1, 0.02, 0.1, 0.45, i * 0.12)); },
  surface() { this.splash(); [587.3, 880].forEach((f, i) => this._t(f, 'sine', 0.08, 0.01, 0.05, 0.25, 0.15 + i * 0.08)); },
  blackout() { [392, 330, 262, 196].forEach((f, i) => this._t(f, 'sine', 0.1, 0.05, 0.2, 0.6, i * 0.22)); },
  refill() { [440, 554.37, 659.25].forEach((f, i) => this._t(f, 'sine', 0.06, 0.01, 0.05, 0.2, i * 0.05)); },
  /* ---- v3: 小雪在水下 ---- */
  /** A soft paddle swish each stroke (very quiet; louder when sprinting). */
  paddle(k = 0.6) { const b = 170 + Math.random() * 40; this._t(b * 1.6, 'triangle', 0.012 + 0.014 * k, 0.02, 0.01, 0.09); this._t(b, 'sine', 0.016 + 0.012 * k, 0.03, 0.02, 0.12, 0.02); },
  /** Petting: a little rising chirp + a happy blub. */
  pet() { [880, 1046.5, 1318.5].forEach((f, i) => this._t(f, 'sine', 0.07, 0.006, 0.03, 0.12, i * 0.06)); this.bubble(0.8); },
  /** Food sprinkle: tiny ticks like grains in water. */
  feed() { for (let i = 0; i < 6; i++) this._t(1500 + Math.random() * 900, 'sine', 0.025, 0.002, 0.004, 0.05, 0.03 + i * 0.045); },
  /** Bubble pop at the surface of an exhale. */
  pop(delay = 0) { const f = 600 + Math.random() * 300; this._t(f, 'sine', 0.04, 0.002, 0.004, 0.03, delay); this._t(f * 1.8, 'sine', 0.02, 0.002, 0.003, 0.02, delay + 0.012); },
  /** A turtle / manta glides into view. */
  palArrive() { [392, 523.25, 659.25].forEach((f, i) => this._t(f, 'sine', 0.06, 0.04, 0.08, 0.4, i * 0.14)); },
  rideStart() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._t(f, 'triangle', 0.07, 0.006, 0.04, 0.18, i * 0.05)); this.rideWhoosh(); },
  /** Ride whoosh: a low rushing glide. */
  rideWhoosh() { [140, 175, 210, 175].forEach((f, i) => this._t(f, 'sawtooth', 0.014, 0.12, 0.08, 0.35, i * 0.09)); this._t(90, 'sine', 0.05, 0.2, 0.2, 0.5); },
  letGo() { [784, 587.3].forEach((f, i) => this._t(f, 'sine', 0.06, 0.005, 0.03, 0.14, i * 0.07)); this.bubble(0.7); },
  /** Startle: a springy boing. */
  startle() { [330, 494, 740].forEach((f, i) => this._t(f, 'square', 0.035, 0.002, 0.02, 0.06, i * 0.035)); },
  hideSafe() { [659.25, 587.3, 523.25].forEach((f, i) => this._t(f, 'sine', 0.05, 0.02, 0.05, 0.2, i * 0.1)); },
  hug() { [587.3, 739.99, 880].forEach((f, i) => this._t(f, 'sine', 0.08, 0.01, 0.05, 0.25, i * 0.08)); },
  /** Photo pose: a cheeky two-note "cheese!" */
  pose() { this._t(988, 'triangle', 0.06, 0.005, 0.05, 0.12, 0.12); this._t(1318.5, 'triangle', 0.06, 0.005, 0.07, 0.18, 0.22); },
};
