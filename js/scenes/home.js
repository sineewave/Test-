'use strict';
// AquaWorld — 家（阶段 5）：侧视小屋，窗外海景随时间与天气变化
/* ============================================
   HOME SCENE
   A cozy side-view room drawn procedurally in "room units" (1 unit = 1 px at s = 1):
   x 0..1100 along the room, y = 0 is the floor line, negative is up the wall.
     door (→ town) · kitchen corner · table with grandpa's letter · window + bed ·
     nightstand lamp · treadmill · archway to the aquarium (→ tank)
   V6-E: the room starts at HOME_X0 < 0 — a dressing nook left of the door (wardrobe, bookshelf + album; the
   windowsill camera), drawn and wired by js/v6e_guide.js.
   The cat wanders, idles, yawns when tired, runs on the treadmill and sleeps in bed.
   Narrow screens pan horizontally (drag, or the camera follows the cat).
   ============================================ */
const HOME_RW = 1100;
const HOME_X0 = -260; // V6-E: the room now starts left of the front door (a dressing nook: wardrobe + bookshelf, js/v6e_guide.js)
const HOME_TARGETS = {
  door:      { x: 36,  y: -214, w: 108, h: 214, label: '出门', icon: 'city',    catX: 92 },
  letter:    { x: 368, y: -104, w: 86,  h: 66,  label: '外公的信', icon: 'codex', catX: 400 },
  bed:       { x: 470, y: -150, w: 262, h: 150, label: '睡觉', icon: 'sleep',   catX: 600 },
  treadmill: { x: 800, y: -128, w: 132, h: 128, label: '锻炼', icon: 'stamina', catX: 852 },
  arch:      { x: 952, y: -238, w: 128, h: 238, label: '鱼缸', icon: 'tank',    catX: 1012, ly: -282 },
};
const HOME_FLOOR_CAT_Y = 26; // the cat walks on the floor band in front of the furniture

/* ---------- colour helpers ---------- */
function _hHex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function _hMix(a, b, u) { const A = Array.isArray(a) ? a : _hHex(a), B = Array.isArray(b) ? b : _hHex(b); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; }
/** V4-I: a white→transparent radial sprite tinted `rgb` (string "r,g,b"), alpha 1 at the centre, 0 at the edge. */
const _hGlowCache = new Map();
function _hGlowSprite(rgb) {
  let c = _hGlowCache.get(rgb); if (c) return c;
  const N = 128; c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, N, N);
  _hGlowCache.set(rgb, c); return c;
}
function _hCss(c, a = 1) { return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`; }
/** Interpolate a keyframe table [[minute, {k: '#hex'|number}], …] at minute m. */
function _hKey(table, m) {
  let i = 0; while (i < table.length - 1 && table[i + 1][0] <= m) i++;
  const [m0, a] = table[i], [m1, b] = table[Math.min(i + 1, table.length - 1)];
  const u = m1 > m0 ? Math.max(0, Math.min(1, (m - m0) / (m1 - m0))) : 0;
  const out = {};
  for (const k of Object.keys(a)) out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * u : _hMix(a[k], b[k], u);
  return out;
}
// Sky / sea / room light through the day (06:00 → 02:00)
const HOME_SKY = [
  [300,  { top: '#1c2250', bot: '#59577e', sea: '#1d2c52', amb: '#5f6898', sun: 0,    lamp: 1 }],
  [370,  { top: '#f1a98c', bot: '#ffe0b5', sea: '#5f8fae', amb: '#ffe2cc', sun: 0.6,  lamp: 0.3 }],
  [480,  { top: '#86c6ea', bot: '#d6f0f6', sea: '#3a8db5', amb: '#fff8ee', sun: 1,    lamp: 0 }],
  [900,  { top: '#76bde6', bot: '#d3eef4', sea: '#2f86b0', amb: '#ffffff', sun: 1,    lamp: 0 }],
  [1050, { top: '#ef9465', bot: '#ffd89c', sea: '#3c6e98', amb: '#ffe0c0', sun: 0.8,  lamp: 0.25 }],
  [1150, { top: '#5a4f8c', bot: '#e48f86', sea: '#2b3f6e', amb: '#c7aac4', sun: 0.25, lamp: 0.8 }],
  [1250, { top: '#111a3c', bot: '#2a3566', sea: '#0f1f3d', amb: '#5d6797', sun: 0,    lamp: 1 }],
  [1600, { top: '#0b1230', bot: '#222b58', sea: '#0b1833', amb: '#535d8e', sun: 0,    lamp: 1 }],
];

class HomeScene {
  constructor(canvas, gs) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.gs = gs; this.t = 0;
    this._active = false;
    this.cam = { x: 0, tx: 0, manualT: 0 };
    this.cat = { x: 640, y: HOME_FLOOR_CAT_Y, tx: 640, facing: 1, state: 'idle', poseT: 0, until: 2, cb: null, mood: 'neutral', hopT: 0, run: 0 };
    this.floaters = []; this.motes = Array.from({ length: 26 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random(), p: i * 1.7 }));
    this.hover = null; this._flash = 0;
    this._bindInput();
  }
  get W() { return viewSize(this.canvas).W; }
  get H() { return viewSize(this.canvas).H; }
  get active() { return this._active; }
  set active(v) {
    v = !!v;
    if (v && !this._active) this._onEnter();
    this._active = v;
  }
  _isLive() { return this._active && !this._destroyed && typeof Game !== 'undefined' && Game.scene === 'home' && Game.home === this; }
  destroy() {
    for (const [tgt, type, fn, opt] of this._listeners || []) tgt.removeEventListener(type, fn, opt);
    this._listeners = []; this._active = false; this._destroyed = true;
  }

  /* ---------- layout ---------- */
  _geo() {
    const W = this.W, H = this.H;
    const s = Math.max(0.5, Math.min(1.6, Math.min(H / 600, W / 600)));
    const floorY = Math.round(H - Math.max(56 * s, H * 0.15));
    const roomW = (HOME_RW - HOME_X0) * s; // V6-E
    const pan = Math.max(0, roomW - W);
    const ox = (pan > 0 ? -this.cam.x : (W - roomW) / 2) - HOME_X0 * s; // V6-E: cam.x is measured from the nook's left edge
    return { W, H, s, floorY, roomW, pan, ox };
  }
  /** Room units → canvas (logical) coordinates. */
  toScreen(G, ux, uy) { return { x: G.ox + ux * G.s, y: G.floorY + uy * G.s }; }
  toRoom(G, px, py) { return { x: (px - G.ox) / G.s, y: (py - G.floorY) / G.s }; }
  /** Canvas-space rect of a tap target (for the story highlight). */
  targetRect(name) {
    const T = HOME_TARGETS[name]; if (!T) return null;
    const G = this._geo(), p = this.toScreen(G, T.x, T.y);
    return { x: p.x, y: p.y, w: T.w * G.s, h: T.h * G.s };
  }
  /** Pan so a target is visible (narrow screens). */
  focus(name) {
    const T = HOME_TARGETS[name], G = this._geo(); if (!T || !G.pan) return;
    this.cam.manualT = 6;
    this.cam.tx = Math.max(0, Math.min(G.pan, (T.x + T.w / 2 - HOME_X0) * G.s - G.W / 2)); // V6-E
  }

  /* ---------- input ---------- */
  _bindInput() {
    const c = this.canvas;
    const pt = e => { const p = eventPoint(e); return Viewport.toLogical(c, p.clientX, p.clientY); };
    let down = null;
    const start = e => {
      if (!this._isLive()) return;
      if (e.touches) e.preventDefault();
      const p = pt(e); down = { x: p.x, y: p.y, camX: this.cam.x, moved: false };
    };
    const move = e => {
      if (!this._isLive()) return;
      const p = pt(e);
      if (down) {
        const dx = p.x - down.x;
        if (Math.abs(dx) > 8) down.moved = true;
        if (down.moved) { const G = this._geo(); this.cam.x = this.cam.tx = Math.max(0, Math.min(G.pan, down.camX - dx)); this.cam.manualT = 4; }
      } else if (!e.touches) {
        this.hover = this._hit(p.x, p.y);
        c.style.cursor = this.hover ? 'pointer' : '';
      }
    };
    const end = e => {
      if (!down) return;
      const d = down; down = null;
      if (!this._isLive() || d.moved) return;
      if (e.cancelable && e.changedTouches) e.preventDefault();
      this._tap(d.x, d.y);
    };
    const np = { passive: false };
    this._listeners = [
      [c, 'mousedown', start, undefined], [window, 'mousemove', move, undefined], [window, 'mouseup', end, undefined],
      [c, 'touchstart', start, np], [c, 'touchmove', move, np], [c, 'touchend', end, np],
    ];
    for (const [tgt, type, fn, opt] of this._listeners) tgt.addEventListener(type, fn, opt);
  }
  _hit(px, py) {
    const G = this._geo(), r = this.toRoom(G, px, py);
    // the cat first
    const c = this.cat;
    const ck = typeof Cat !== 'undefined' && Cat.GAME_K || 1; // V4-R: the cat is drawn 1.4× bigger → bigger tap area
    if (Math.abs(r.x - c.x) < 30 * ck && r.y < c.y + 8 && r.y > c.y - 74 * ck && c.state !== 'sleep') return 'cat';
    for (const [k, T] of Object.entries(HOME_TARGETS)) {
      if (r.x >= T.x && r.x <= T.x + T.w && r.y >= T.y && r.y <= T.y + T.h + 30) return k;
    }
    return null;
  }
  _tap(px, py) {
    const k = this._hit(px, py);
    if (!k) { const G = this._geo(), r = this.toRoom(G, px, py); if (r.y > -20) this.walkTo(Math.max(HOME_X0 + 60, Math.min(1060, r.x))); return; } // V6-E
    AudioManager.sfxButton?.();
    this.activate(k);
  }
  /** Run a target's action (also used by tests and the story). */
  activate(k) {
    if (k === 'cat') { this.cat.state = 'hop'; this.cat.poseT = 0; this.cat.until = 1.25; this._floater('喵～', this.cat.x, -84); return; }
    const T = HOME_TARGETS[k]; if (!T) return;
    if (T.v6e && this._v6eActivate) { this._v6eActivate(k, T); return; } // V6-E: wardrobe / album / camera open at once (the cat strolls over)
    if (this.cat.state === 'sleep' || this.cat.state === 'treadmill') return;
    const act = () => {
      if (k === 'door') { AudioManager.sfxDoor?.(); Game.leaveHome?.('city'); }
      else if (k === 'arch') Game.leaveHome?.('tank');
      else if (k === 'bed') Game.askSleep?.();
      else if (k === 'treadmill') Game.exercise?.();
      else if (k === 'letter') UIManager.openLetters?.();
    };
    // walk over first (short), then act
    const d = Math.abs(this.cat.x - T.catX);
    if (d < 30 || k === 'letter') { act(); if (k === 'letter') this.walkTo(T.catX); return; }
    this.walkTo(T.catX, act, d > 380 ? 'run' : 'walk');
  }

  /* ---------- cat ---------- */
  walkTo(x, cb, gait = 'walk') {
    const c = this.cat;
    if (c.state === 'sleep' || c.state === 'treadmill') return;
    c.tx = x; c.cb = cb || null; c.state = gait; c.poseT = 0;
    c.facing = x >= c.x ? 1 : -1;
  }
  /** Morning: the cat starts curled up in bed, then wakes, yawns and hops down. */
  wakeUp() { const c = this.cat; c.state = 'sleep'; c.x = 600; c.poseT = 0; c.until = 1.6; c.waking = true; c.cb = null; }
  /** Night: walk to bed and curl up (cb when settled). */
  goToBed(cb) {
    const c = this.cat;
    const settle = () => { c.state = 'sleep'; c.x = 600; c.poseT = 0; c.until = 1e9; c.waking = false; cb && setTimeout(cb, 700); };
    if (!this._isLive()) { settle(); return; }
    if (c.state === 'sleep') { cb && setTimeout(cb, 300); return; }
    c.state = 'idle';
    this.walkTo(HOME_TARGETS.bed.catX, settle, Math.abs(c.x - 600) > 300 ? 'run' : 'walk');
  }
  startTreadmill(sec) { const c = this.cat; c.state = 'treadmill'; c.x = 852; c.facing = 1; c.poseT = 0; c.until = sec; c.cb = null; }

  _onEnter() {
    const c = this.cat;
    if (c.state === 'treadmill' && !(Clock.isHeld('exercise'))) c.state = 'idle';
    if (!this._camInit) { this._camInit = true; const G = this._geo(); this.cam.x = this.cam.tx = Math.max(0, Math.min(G.pan, (c.x - HOME_X0) * G.s - G.W / 2)); } // V6-E: start on the cat, not swept in from the nook
    if (c.state === 'sleep' && !c.waking && !Game._sleeping) { c.state = 'idle'; c.until = 1; }
    this.cam.manualT = 0;
  }
  _updateCat(dt) {
    const c = this.cat, gs = this.gs; c.poseT += dt;
    const tired = (gs.stamina ?? 100) < (gs.maxStamina || 100) * 0.3;
    const late = Clock.state().minute >= 1290;
    if (c.state === 'walk' || c.state === 'run') {
      const sp = (c.state === 'run' ? 230 : 120) * (tired ? 0.8 : 1);
      const d = c.tx - c.x;
      if (Math.abs(d) <= sp * dt) {
        c.x = c.tx; c.state = 'idle'; c.poseT = 0; c.until = 2.5 + Math.random() * 4;
        const cb = c.cb; c.cb = null; if (cb) cb();
      } else { c.x += Math.sign(d) * sp * dt; c.facing = Math.sign(d); }
      return;
    }
    if (c.state === 'hop') { if (c.poseT >= c.until) { c.state = 'idle'; c.poseT = 0; c.until = 2 + Math.random() * 3; } return; }
    if (c.state === 'treadmill') { if (c.poseT >= c.until) { c.state = 'idle'; c.poseT = 0; c.until = 3; c.x = 790; c.facing = -1; } return; }
    if (c.state === 'sleep') {
      if (c.waking && c.poseT >= c.until) { c.waking = false; c.state = 'yawnwake'; c.poseT = 0; c.until = 1.6; }
      return;
    }
    if (c.state === 'yawnwake') { if (c.poseT >= c.until) { c.state = 'hop'; c.poseT = 0; c.until = 0.7; } return; }
    // idle: pick something to do now and then
    if (c.poseT >= c.until && !Game._sleeping) {
      const r = Math.random();
      let x;
      if (late) x = 560 + Math.random() * 100;                      // drifts toward the bed at night
      else if (r < 0.25) x = 400 + Math.random() * 40;              // by the table
      else if (r < 0.45) x = 990 + Math.random() * 40;              // peeks into the aquarium
      else if (r < 0.55) x = -200 + Math.random() * 190;            // V6-E: potters about the dressing nook
      else x = 180 + Math.random() * 720;
      if (Math.abs(x - c.x) > 40) this.walkTo(x); else { c.poseT = 0; c.until = 2 + Math.random() * 3; }
    }
  }
  _catPose() {
    const c = this.cat, gs = this.gs;
    const tired = (gs.stamina ?? 100) < (gs.maxStamina || 100) * 0.3 || Clock.state().minute >= 1380;
    switch (c.state) {
      case 'walk': return { pose: 'walk', mood: 'neutral' };
      case 'run': return { pose: 'run', mood: 'neutral' };
      case 'treadmill': return { pose: 'run', mood: 'neutral' };
      case 'hop': return { pose: 'hop', mood: 'happy' };
      case 'sleep': return { pose: 'sleep', mood: 'neutral' };
      case 'yawnwake': return { pose: 'yawn', mood: 'sleepy' };
      default: return tired ? { pose: 'yawn', mood: 'sleepy' } : { pose: c.poseT > 4 && c.until > 5 ? 'sit' : 'idle', mood: 'neutral' }; // V4-R: stands idle (sits when lingering)
    }
  }
  _floater(text, ux, uy) { this.floaters.push({ text, x: ux, y: uy, t: 0 }); }

  /* ---------- update / render ---------- */
  update(dt) {
    this.t += dt;
    this._updateCat(dt);
    const G = this._geo();
    // camera
    if (G.pan > 0) {
      if (this.cam.manualT > 0) this.cam.manualT -= dt;
      else this.cam.tx = Math.max(0, Math.min(G.pan, (this.cat.x - HOME_X0) * G.s - G.W / 2)); // V6-E
      this.cam.x += (this.cam.tx - this.cam.x) * Math.min(1, dt * 3);
      this.cam.x = Math.max(0, Math.min(G.pan, this.cam.x));
    } else this.cam.x = 0;
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter(f => f.t < 1.4);
    if (this._flash > 0) this._flash -= dt;
    if (Clock.baseWeather() === 'storm' && Math.random() < dt * 0.12) { this._flash = 0.35; if (this._isLive()) AudioManager.sfxThunder?.(0.8 + Math.random() * 1.8); } // V5-V: the rumble follows the flash
  }

  render(dt) {
    this.update(dt); this._dt = dt; // V5-V
    const ctx = this.ctx, G = this._geo(), { W, H, s } = G;
    const m = Clock.state().minute, wx = Clock.baseWeather(), L = this._atmosL(m, wx); // V5-V: shared time-of-day palette (js/render/atmos.js)
    this._L = L; this._wx = wx;
    ctx.save();
    ctx.fillStyle = '#2a1d16'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(G.ox, G.floorY); ctx.scale(s, s);
    const left = -G.ox / s - 2, right = (W - G.ox) / s + 2, top = -G.floorY / s - 2, bottom = (H - G.floorY) / s + 2;
    this._room = { left, right, top, bottom };
    this._drawWall(ctx, left, right, top);
    this._drawWindow(ctx, L, wx);
    this._drawSillCamera?.(ctx, L); // V6-E: grandpa's camera on the windowsill
    this._drawWallDecor(ctx, m);
    this._drawFloor(ctx, left, right, bottom);
    this._drawDoor(ctx, L);
    this._drawNook?.(ctx, L); // V6-E: wardrobe + bookshelf (photo album) left of the door
    this._drawKitchen(ctx, m);
    this._drawArch(ctx);
    this._drawBed(ctx);
    this._drawTable(ctx);
    this._drawTreadmill(ctx);
    this._drawSunbeam(ctx, L, wx);
    this._drawCat(ctx, L);
    this._drawLight(ctx, L, left, right, top, bottom); // V5-V: light map (ambient × lamps × 团子's lantern) + bounce glows
    if (typeof Cat !== 'undefined' && Cat.glow && Cat.lastLantern && Cat.lastLantern.lit) Cat.glow(ctx, Cat.lastLantern, this.t, this.cat.state === 'sleep' ? 0.6 : 1.35); // V4-R: the lantern lights the room after the night shade
    this._drawV6EGlow?.(ctx); // V6-E: a soft call on furniture you haven't opened yet (after the light map, like the lantern)
    this._drawLabels(ctx);
    this._drawFloaters(ctx);
    ctx.restore();
    if (this._flash > 0) { ctx.fillStyle = `rgba(230,240,255,${this._flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
    // pan hints
    if (G.pan > 0) {
      ctx.fillStyle = 'rgba(234,246,247,0.55)';
      if (this.cam.x > 6) this._chev(ctx, 12, H * 0.55, -1);
      if (this.cam.x < G.pan - 6) this._chev(ctx, W - 12, H * 0.55, 1);
    }
    this._drawHUD(ctx, G);
    ctx.restore();
  }
  /** V5-V: the room's light record from the shared palette (keys kept from the old HOME_SKY table). */
  _atmosL(m, wx) {
    const P0 = Atmos.palette(m, 'sunny'), Pw = Atmos.palette(m, wx), key = P0.key + '|' + Pw.key + '|' + (typeof getCurrentSeason === 'function' ? getCurrentSeason() : '');
    if (this._atmK === key) return this._atmL;
    let amb = Pw.amb; const st = Atmos.seasonTint(); if (st) amb = amb.map((v, i) => v * (1 - 0.7 * (1 - st[i] / 255))); // autumn: warmer room light, winter: a touch cooler
    this._atmK = key;
    return (this._atmL = { top: P0.sky.top, bot: _hMix(P0.sky.mid, P0.sky.hor, 0.65), sea: P0.sea, amb, sun: P0.sun, lamp: Pw.lamp, rim: P0.rim, warm: P0.warm, night: P0.night, phase: P0.phase });
  }
  _chev(ctx, x, y, d) { ctx.save(); ctx.strokeStyle = 'rgba(234,246,247,0.6)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - d * 2, y - 10); ctx.lineTo(x + d * 6, y); ctx.lineTo(x - d * 2, y + 10); ctx.stroke(); ctx.restore(); }

  _rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  _drawWall(ctx, left, right, top) {
    // wallpaper: warm cream with soft stripes and a tiny shell motif
    const g = ctx.createLinearGradient(0, -560, 0, 0);
    g.addColorStop(0, '#ead2b0'); g.addColorStop(0.6, '#f3e2c6'); g.addColorStop(1, '#efdcbc');
    ctx.fillStyle = g; ctx.fillRect(left, top, right - left, -top);
    ctx.fillStyle = 'rgba(214,180,140,0.18)';
    for (let x = Math.floor(left / 44) * 44; x < right; x += 44) ctx.fillRect(x, -470, 14, 380);
    ctx.fillStyle = 'rgba(190,140,110,0.22)';
    for (let x = Math.floor(left / 88) * 88 + 30; x < right; x += 88) for (let y = -440; y < -120; y += 96) { ctx.beginPath(); ctx.arc(x + ((y / 96) % 2 ? 44 : 0), y, 2.2, 0, Math.PI * 2); ctx.fill(); }
    // attic ceiling: slanted boards + beams (visible on tall screens)
    const ceil = -478;
    if (top < ceil) {
      const cg = ctx.createLinearGradient(0, top, 0, ceil);
      cg.addColorStop(0, '#4a3122'); cg.addColorStop(1, '#7a5238');
      ctx.fillStyle = cg; ctx.fillRect(left, top, right - left, ceil - top);
      ctx.strokeStyle = 'rgba(40,24,14,0.35)'; ctx.lineWidth = 2;
      for (let x = Math.floor(left / 60) * 60; x < right; x += 60) { ctx.beginPath(); ctx.moveTo(x, ceil); ctx.lineTo(x + (x - 550) * 0.25, top); ctx.stroke(); }
    }
    // ceiling beam
    ctx.fillStyle = '#6b4630'; ctx.fillRect(left, ceil - 4, right - left, 22);
    ctx.fillStyle = 'rgba(255,230,190,0.18)'; ctx.fillRect(left, ceil - 4, right - left, 3);
    ctx.fillStyle = 'rgba(30,18,10,0.25)'; ctx.fillRect(left, ceil + 18, right - left, 6);
    // wainscot
    const wg = ctx.createLinearGradient(0, -96, 0, 0);
    wg.addColorStop(0, '#b98a5e'); wg.addColorStop(1, '#9a6c46');
    ctx.fillStyle = wg; ctx.fillRect(left, -96, right - left, 96);
    ctx.fillStyle = '#d6b285'; ctx.fillRect(left, -100, right - left, 7);
    ctx.strokeStyle = 'rgba(70,40,20,0.25)'; ctx.lineWidth = 1.5;
    for (let x = Math.floor(left / 70) * 70; x < right; x += 70) { this._rr(ctx, x + 8, -84, 54, 70, 4); ctx.stroke(); }
  }

  _drawWindow(ctx, L, wx) {
    const x0 = 494, x1 = 706, yT = -428, yB = -214, cx = (x0 + x1) / 2, r = (x1 - x0) / 2;
    const shape = () => { ctx.beginPath(); ctx.moveTo(x0, yB); ctx.lineTo(x0, yT + r); ctx.arc(cx, yT + r, r, Math.PI, 0); ctx.lineTo(x1, yB); ctx.closePath(); };
    // frame shadow
    ctx.save(); ctx.translate(4, 6); shape(); ctx.fillStyle = 'rgba(80,50,30,0.25)'; ctx.fill(); ctx.restore();
    ctx.save(); shape(); ctx.clip();
    const grey = wx === 'storm' ? 0.62 : wx === 'rainy' ? 0.5 : wx === 'cloudy' ? 0.28 : wx === 'fog' ? 0.45 : 0;
    const greyC = wx === 'fog' ? '#c8d2d8' : '#7d8794';
    const top = _hMix(L.top, _hMix(greyC, L.top, 0.35), grey), bot = _hMix(L.bot, _hMix(greyC, L.bot, 0.4), grey);
    const sky = ctx.createLinearGradient(0, yT, 0, yB);
    sky.addColorStop(0, _hCss(top)); sky.addColorStop(0.75, _hCss(bot));
    ctx.fillStyle = sky; ctx.fillRect(x0, yT, x1 - x0, yB - yT);
    const m = Clock.state().minute, night = L.sun < 0.15;
    const horizon = -282;
    // stars + moon
    if (night) {
      ctx.fillStyle = 'rgba(255,250,230,0.85)';
      for (let i = 0; i < 26; i++) { const sx = x0 + ((i * 53) % (x1 - x0)), sy = yT + ((i * 37) % 120); const tw = 0.5 + 0.5 * Math.sin(this.t * 1.3 + i); ctx.globalAlpha = (grey > 0.4 ? 0.2 : 0.85) * tw; ctx.beginPath(); ctx.arc(sx, sy, 1 + (i % 3) * 0.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      const mx = cx + 52, my = yT + 70;
      const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 46); mg.addColorStop(0, 'rgba(255,245,210,0.35)'); mg.addColorStop(1, 'rgba(255,245,210,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - 50, my - 50, 100, 100);
      ctx.fillStyle = '#fff4cf'; ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = _hCss(top); ctx.beginPath(); ctx.arc(mx + 7, my - 5, 13, 0, Math.PI * 2); ctx.fill();
    } else if (grey < 0.5) {
      // sun arc across the window through the day
      const u = Math.max(0, Math.min(1, (m - 360) / (1200 - 360)));
      const sx = x0 + 20 + u * (x1 - x0 - 40), sy = horizon - 20 - Math.sin(u * Math.PI) * 110;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 60); sg.addColorStop(0, `rgba(255,240,190,${0.7 * (1 - grey)})`); sg.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx - 60, sy - 60, 120, 120);
      ctx.fillStyle = `rgba(255,246,214,${1 - grey})`; ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.fill();
    }
    // clouds drifting
    const cloudA = wx === 'sunny' ? 0.6 : wx === 'fog' ? 0.3 : 0.85;
    const cc = _hMix(night ? '#3b4470' : '#ffffff', greyC, grey * 0.8);
    ctx.fillStyle = _hCss(cc, cloudA);
    const nC = wx === 'sunny' ? 2 : 4;
    for (let i = 0; i < nC; i++) {
      const w = 60 + i * 14, px = x0 - 80 + ((this.t * (4 + i * 1.5) + i * 97) % (x1 - x0 + 160)), py = yT + 48 + i * 26;
      ctx.beginPath(); ctx.ellipse(px, py, w * 0.5, 9, 0, 0, Math.PI * 2); ctx.ellipse(px - w * 0.18, py - 7, w * 0.22, 9, 0, 0, Math.PI * 2); ctx.ellipse(px + w * 0.12, py - 9, w * 0.25, 11, 0, 0, Math.PI * 2); ctx.fill();
    }
    // sea
    const sea = _hMix(L.sea, '#55606c', grey * 0.6);
    const sg2 = ctx.createLinearGradient(0, horizon, 0, yB);
    sg2.addColorStop(0, _hCss(_hMix(sea, top, 0.25))); sg2.addColorStop(1, _hCss(_hMix(sea, '#0b1833', 0.25)));
    ctx.fillStyle = sg2; ctx.fillRect(x0, horizon, x1 - x0, yB - horizon);
    // island + lighthouse
    ctx.fillStyle = _hCss(_hMix(sea, '#1b2a33', 0.55));
    ctx.beginPath(); ctx.moveTo(x1 - 70, horizon + 1); ctx.quadraticCurveTo(x1 - 40, horizon - 22, x1 + 5, horizon + 1); ctx.fill();
    ctx.fillStyle = _hCss(_hMix('#f3efe6', sea, night ? 0.6 : 0.15)); ctx.fillRect(x1 - 38, horizon - 38, 7, 24);
    ctx.fillStyle = '#c0563f'; ctx.fillRect(x1 - 38, horizon - 30, 7, 4);
    if (night || L.lamp > 0.5) {
      const a = 0.5 + 0.5 * Math.sin(this.t * 2.4);
      const lg = ctx.createRadialGradient(x1 - 34.5, horizon - 40, 0, x1 - 34.5, horizon - 40, 26); lg.addColorStop(0, `rgba(255,230,150,${0.8 * a})`); lg.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = lg; ctx.fillRect(x1 - 62, horizon - 66, 56, 56);
    }
    // glints / moon path
    ctx.strokeStyle = night ? 'rgba(255,240,200,0.35)' : `rgba(255,255,255,${0.35 * (1 - grey)})`; ctx.lineWidth = 1.4;
    for (let i = 0; i < 9; i++) {
      const gy = horizon + 6 + i * 7.5, gx = (night ? cx + 52 : cx) + Math.sin(this.t * 0.8 + i * 2.1) * (12 + i * 3);
      ctx.beginPath(); ctx.moveTo(gx - 8 - i, gy); ctx.lineTo(gx + 8 + i, gy); ctx.stroke();
    }
    // little sailboat
    const bx = x0 + ((this.t * 3 + 40) % (x1 - x0 + 60)) - 30, by = horizon + 16;
    ctx.fillStyle = _hCss(_hMix('#f6efe4', sea, night ? 0.65 : 0.1));
    ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(bx, by - 20); ctx.lineTo(bx + 11, by - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = _hCss(_hMix('#8a5a3c', sea, night ? 0.6 : 0.1)); ctx.beginPath(); ctx.moveTo(bx - 9, by - 2); ctx.lineTo(bx + 13, by - 2); ctx.lineTo(bx + 9, by + 2); ctx.lineTo(bx - 6, by + 2); ctx.fill();
    // fog veil / rain
    if (wx === 'fog') { const fg = ctx.createLinearGradient(0, yT, 0, yB); fg.addColorStop(0, 'rgba(220,228,232,0.25)'); fg.addColorStop(1, 'rgba(220,228,232,0.7)'); ctx.fillStyle = fg; ctx.fillRect(x0, yT, x1 - x0, yB - yT); }
    if (wx === 'rainy' || wx === 'storm') {
      ctx.strokeStyle = 'rgba(220,235,250,0.45)'; ctx.lineWidth = 1.1;
      const n = wx === 'storm' ? 70 : 42, sp = wx === 'storm' ? 420 : 300;
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const rx = x0 + ((i * 47.3) % (x1 - x0)) + (wx === 'storm' ? -8 : -3), ry = yT + ((i * 91 + this.t * sp) % (yB - yT + 30)) - 20; ctx.moveTo(rx, ry); ctx.lineTo(rx + (wx === 'storm' ? 7 : 3), ry + 14); }
      ctx.stroke();
      if (this._flash > 0) { ctx.fillStyle = `rgba(240,245,255,${this._flash * 1.6})`; ctx.fillRect(x0, yT, x1 - x0, yB - yT); }
    }
    this._drawWindowSeason(ctx, x0, x1, yT, yB, night, wx); // V5-V: petals / fireflies / leaves / snow + frost
    // glass sheen
    const gl = ctx.createLinearGradient(x0, yT, x1, yB); gl.addColorStop(0, 'rgba(255,255,255,0.16)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); gl.addColorStop(0.6, 'rgba(255,255,255,0.08)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(x0, yT, x1 - x0, yB - yT);
    ctx.restore();
    // frame + mullions
    ctx.lineJoin = 'round';
    shape(); ctx.strokeStyle = '#f7ecd9'; ctx.lineWidth = 14; ctx.stroke();
    shape(); ctx.strokeStyle = 'rgba(120,84,56,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = '#f7ecd9'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx, yT); ctx.lineTo(cx, yB); ctx.moveTo(x0, -300); ctx.lineTo(x1, -300); ctx.stroke();
    // curtains (tied back)
    for (const sd of [-1, 1]) {
      const ex = sd < 0 ? x0 - 6 : x1 + 6;
      ctx.fillStyle = '#e98f7a';
      ctx.beginPath(); ctx.moveTo(ex - sd * 2, yT + 30); ctx.lineTo(ex + sd * 28, yT + 30);
      ctx.quadraticCurveTo(ex + sd * 6, -300, ex + sd * 22, yB + 18); ctx.lineTo(ex - sd * 6, yB + 18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(160,70,60,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(ex + sd * 8, yT + 34); ctx.quadraticCurveTo(ex + sd * 2, -300, ex + sd * 8, yB + 16); ctx.stroke();
      ctx.fillStyle = '#ffd27a'; this._rr(ctx, ex - sd * 4 - (sd > 0 ? 18 : 0), -296, 22, 7, 3); ctx.fill();
    }
    // curtain rod
    ctx.fillStyle = '#8a5a3c'; this._rr(ctx, x0 - 30, yT + 24, x1 - x0 + 60, 6, 3); ctx.fill();
    ctx.beginPath(); ctx.arc(x0 - 30, yT + 27, 6, 0, Math.PI * 2); ctx.arc(x1 + 30, yT + 27, 6, 0, Math.PI * 2); ctx.fill();
    // sill + succulent + fish figurine
    ctx.fillStyle = '#f7ecd9'; this._rr(ctx, x0 - 16, yB - 2, x1 - x0 + 32, 10, 3); ctx.fill();
    ctx.fillStyle = 'rgba(120,84,56,0.3)'; ctx.fillRect(x0 - 12, yB + 8, x1 - x0 + 24, 3);
    if (getCurrentSeason() === 'winter') { ctx.fillStyle = '#f4f8fc'; this._rr(ctx, x0 - 14, yB - 6, x1 - x0 + 28, 6, 3); ctx.fill(); } // V5-V: snow drifted on the sill
    ctx.fillStyle = '#d98b6a'; this._rr(ctx, x0 + 12, yB - 16, 18, 14, 3); ctx.fill();
    ctx.fillStyle = '#7fbf86'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x0 + 21 + (i - 2) * 4, yB - 20 - (i % 2) * 3, 3, 7, (i - 2) * 0.35, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#5fb3c4'; ctx.beginPath(); ctx.ellipse(x1 - 26, yB - 9, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x1 - 17, yB - 9); ctx.lineTo(x1 - 10, yB - 15); ctx.lineTo(x1 - 10, yB - 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x1 - 31, yB - 10, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  /** V5-V: season particles seen through the window (clipped by the caller) + frost creeping in from the edges. */
  _drawWindowSeason(ctx, x0, x1, yT, yB, night, wx) {
    const se = getCurrentSeason(), kinds = Atmos.seasonKinds('home', se);
    const fx = this._winFx || (this._winFx = new SeasonFX(36)); // a small window: about half the outdoor count
    const kind = kinds[0] || null;
    fx.update(this._dt || 0.016, kind, { x: x0, y: yT, w: x1 - x0, h: yB - yT }, { k: 0.55, wind: Atmos.wind(this.t, wx) * 0.6, heavy: wx === 'rainy' || wx === 'storm' || wx === 'cloudy' });
    fx.draw(ctx, kind === 'firefly' ? 1 : night ? 0.75 : 1);
    if (se === 'winter') {
      const c = this._frost || (this._frost = this._makeFrost(x1 - x0, yB - yT));
      ctx.drawImage(c, x0, yT, x1 - x0, yB - yT);
    }
  }
  /** Frost on the glass: a white rim fading inwards, with fern-like crystals at 高. Baked once. */
  _makeFrost(w, h) {
    const k = 2, c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    const x = c.getContext('2d'); x.scale(k, k);
    const edge = (x0, y0, x1, y1) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(240,248,255,0.62)'); g.addColorStop(0.5, 'rgba(240,248,255,0.16)'); g.addColorStop(1, 'rgba(240,248,255,0)'); return g; };
    x.fillStyle = edge(0, h, 0, h - 46); x.fillRect(0, h - 46, w, 46);
    x.fillStyle = edge(0, 0, 26, 0); x.fillRect(0, 0, 26, h);
    x.fillStyle = edge(w, 0, w - 26, 0); x.fillRect(w - 26, 0, 26, h);
    x.fillStyle = edge(w / 2, h / 2 + 8, w / 2 + 6, h / 2 - 2); x.fillRect(w / 2 - 14, 0, 28, h); // the mullions catch frost too
    {
      let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      x.strokeStyle = 'rgba(250,253,255,0.55)'; x.lineWidth = 0.7; x.lineCap = 'round'; x.beginPath();
      const fern = (px, py, a, len, d) => { if (d > 3 || len < 3) return; const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len; x.moveTo(px, py); x.lineTo(ex, ey); for (const s of [-0.7, 0.7]) fern(px + (ex - px) * 0.5, py + (ey - py) * 0.5, a + s, len * 0.5, d + 1); fern(ex, ey, a + (rnd() - 0.5) * 0.4, len * 0.6, d + 1); };
      for (let i = 0; i < 14; i++) { const u = rnd(); fern(u * w, h + 2, -Math.PI / 2 + (rnd() - 0.5) * 1.2, 12 + rnd() * 16, 0); }
      for (let i = 0; i < 6; i++) { fern(-2, h * (0.3 + rnd() * 0.7), (rnd() - 0.5) * 0.8, 8 + rnd() * 10, 1); fern(w + 2, h * (0.3 + rnd() * 0.7), Math.PI + (rnd() - 0.5) * 0.8, 8 + rnd() * 10, 1); }
      x.stroke();
    }
    return c;
  }

  _drawWallDecor(ctx, m) {
    // wall clock (shows the real game time)
    const cx = 268, cy = -350;
    ctx.fillStyle = 'rgba(80,50,30,0.2)'; ctx.beginPath(); ctx.arc(cx + 3, cy + 4, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a3c'; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbf3e4'; ctx.beginPath(); ctx.arc(cx, cy, 21.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a3c';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.arc(cx + Math.sin(a) * 17, cy - Math.cos(a) * 17, i % 3 ? 0.9 : 1.6, 0, Math.PI * 2); ctx.fill(); }
    const hh = (m / 60) % 12, mm = m % 60;
    ctx.strokeStyle = '#3a2a20'; ctx.lineCap = 'round';
    ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(hh / 12 * Math.PI * 2) * 10, cy - Math.cos(hh / 12 * Math.PI * 2) * 10); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(mm / 60 * Math.PI * 2) * 15.5, cy - Math.cos(mm / 60 * Math.PI * 2) * 15.5); ctx.stroke();
    ctx.fillStyle = '#ff8a6b'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
    // calendar (day + season colour)
    const day = Clock.state().day, se = getCurrentSeason(), sc = SEASON_CONFIG[se];
    const kx = 386, ky = -282;
    ctx.fillStyle = 'rgba(80,50,30,0.2)'; this._rr(ctx, kx + 3, ky + 4, 52, 60, 5); ctx.fill();
    ctx.fillStyle = '#fffaf0'; this._rr(ctx, kx, ky, 52, 60, 5); ctx.fill();
    ctx.fillStyle = sc.color; this._rr(ctx, kx, ky, 52, 17, [5, 5, 0, 0]); ctx.fill();
    ctx.fillStyle = '#5a3a2a'; ctx.beginPath(); ctx.arc(kx + 14, ky + 2, 2.4, 0, Math.PI * 2); ctx.arc(kx + 38, ky + 2, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3a2a20'; ctx.font = `700 11px ${_FISH_UI_FONT}`; ctx.fillText(`${sc.name}季`, kx + 26, ky + 9.5);
    ctx.font = `800 24px ${_FISH_UI_FONT}`; ctx.fillText(String(Clock.dayOfSeason(day)), kx + 26, ky + 39);
    // framed photo: grandpa and a tiny kitten (abstract silhouettes)
    const px = 64, py = -372;
    ctx.fillStyle = 'rgba(80,50,30,0.2)'; this._rr(ctx, px + 3, py + 4, 62, 50, 4); ctx.fill();
    ctx.fillStyle = '#c99a5e'; this._rr(ctx, px, py, 62, 50, 4); ctx.fill();
    const pg = ctx.createLinearGradient(0, py + 6, 0, py + 44); pg.addColorStop(0, '#9fd2e6'); pg.addColorStop(1, '#3f86a6');
    ctx.fillStyle = pg; ctx.fillRect(px + 6, py + 6, 50, 38);
    ctx.fillStyle = '#4a3a34'; ctx.beginPath(); ctx.arc(px + 24, py + 22, 6, 0, Math.PI * 2); ctx.fill(); this._rr(ctx, px + 16, py + 28, 16, 16, 5); ctx.fill();
    ctx.fillStyle = '#d0c7b5'; ctx.beginPath(); ctx.ellipse(px + 24, py + 16.5, 9, 2.2, 0, 0, Math.PI * 2); ctx.fill(); // straw hat
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px + 41, py + 36, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px + 37, py + 33); ctx.lineTo(px + 37.5, py + 27.5); ctx.lineTo(px + 40.5, py + 31.5); ctx.moveTo(px + 45, py + 33); ctx.lineTo(px + 44.5, py + 27.5); ctx.lineTo(px + 41.5, py + 31.5); ctx.fill();
    // shell garland over the window
    ctx.strokeStyle = 'rgba(120,84,56,0.6)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(470, -446); ctx.quadraticCurveTo(600, -400, 730, -446); ctx.stroke();
    const cols = ['#ffb38a', '#a8e0e3', '#ffe3a3', '#f5b8c8', '#c8e6b0'];
    for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9, x = 470 + u * 260, y = -446 + 4 * u * (1 - u) * 23 * 2 + 6; ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x - 6, y + 5); ctx.closePath(); ctx.fill(); }
    // hanging pothos from the beam
    ctx.strokeStyle = '#6b4630'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(874, -466); ctx.lineTo(874, -420); ctx.stroke();
    ctx.fillStyle = '#d98b6a'; this._rr(ctx, 860, -422, 28, 20, [3, 3, 10, 10]); ctx.fill();
    ctx.fillStyle = '#6fae6a';
    for (let v = 0; v < 3; v++) for (let i = 0; i < 7; i++) {
      const sw = Math.sin(this.t * 0.8 + v + i * 0.4) * 2;
      const lx = 864 + v * 10 + sw * (i / 7), ly = -404 + i * 13 + v * 6;
      ctx.beginPath(); ctx.ellipse(lx + (i % 2 ? 4 : -4), ly, 5, 3.4, (i % 2 ? 0.6 : -0.6), 0, Math.PI * 2); ctx.fill();
    }
    // pendant lamp over the table
    ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(412, -466); ctx.lineTo(412, -330); ctx.stroke();
    ctx.fillStyle = '#e4a66a'; ctx.beginPath(); ctx.moveTo(396, -318); ctx.quadraticCurveTo(412, -346, 428, -318); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.beginPath(); ctx.ellipse(412, -318, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    // string lights along the beam (glow at night)
    this._stringLights = [];
    for (let i = 0; i < 16; i++) { const x = 140 + i * 52, y = -456 + Math.sin(i * 1.7) * 3 + ((i % 2) ? 7 : 3); this._stringLights.push([x, y]); }
    ctx.strokeStyle = 'rgba(60,40,26,0.6)'; ctx.lineWidth = 1; ctx.beginPath();
    this._stringLights.forEach(([x, y], i) => i ? ctx.lineTo(x, y - 2) : ctx.moveTo(x, y - 2)); ctx.stroke();
    this._stringLights.forEach(([x, y], i) => { ctx.fillStyle = ['#ffd27a', '#ff9f8a', '#a8e0e3'][i % 3]; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill(); });
  }

  _drawFloor(ctx, left, right, bottom) {
    const g = ctx.createLinearGradient(0, 0, 0, bottom);
    g.addColorStop(0, '#a5704a'); g.addColorStop(1, '#6e4630');
    ctx.fillStyle = g; ctx.fillRect(left, 0, right - left, bottom);
    ctx.strokeStyle = 'rgba(60,34,20,0.35)'; ctx.lineWidth = 1.2;
    for (let y = 14, row = 0; y < bottom; y += 16 + row * 3, row++) {
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
      for (let x = Math.floor(left / 140) * 140 + (row % 2) * 70; x < right; x += 140) { ctx.beginPath(); ctx.moveTo(x, y - 16 - row * 3 + 1); ctx.lineTo(x, y); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(255,220,170,0.12)'; ctx.fillRect(left, 0, right - left, 3);
    ctx.fillStyle = 'rgba(40,20,10,0.35)'; ctx.fillRect(left, -2, right - left, 3);
    // round rug in the middle
    ctx.save(); ctx.translate(640, 40);
    ctx.fillStyle = '#5fa3b3'; ctx.beginPath(); ctx.ellipse(0, 0, 210, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2dfb8'; ctx.beginPath(); ctx.ellipse(0, 0, 180, 21, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef9a82'; ctx.beginPath(); ctx.ellipse(0, 0, 140, 15.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7ead0'; ctx.beginPath(); ctx.ellipse(0, 0, 92, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // door mat
    ctx.fillStyle = '#c45f4b'; this._rr(ctx, 50, 10, 86, 14, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,200,0.5)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.3; this._rr(ctx, 55, 13, 76, 8, 4); ctx.stroke(); ctx.setLineDash([]);
  }

  _drawDoor(ctx, L) {
    const x = 44, w = 96, h = 206;
    ctx.fillStyle = '#6b4630'; this._rr(ctx, x - 8, -h - 8, w + 16, h + 8, [w / 2 + 8, w / 2 + 8, 0, 0]); ctx.fill();
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#9a6640'); g.addColorStop(1, '#b57d50');
    ctx.fillStyle = g; this._rr(ctx, x, -h, w, h, [w / 2, w / 2, 0, 0]); ctx.fill();
    ctx.strokeStyle = 'rgba(70,40,20,0.35)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * w / 4, -h + 18); ctx.lineTo(x + i * w / 4, 0); ctx.stroke(); }
    // round window in the door shows the outside light
    const sky = _hCss(_hMix(L.top, L.bot, 0.5));
    ctx.fillStyle = '#6b4630'; ctx.beginPath(); ctx.arc(x + w / 2, -h + 46, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sky; ctx.beginPath(); ctx.arc(x + w / 2, -h + 46, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4630'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + w / 2 - 16, -h + 46); ctx.lineTo(x + w / 2 + 16, -h + 46); ctx.moveTo(x + w / 2, -h + 30); ctx.lineTo(x + w / 2, -h + 62); ctx.stroke();
    // knob + bell + hat hook
    ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(x + w - 16, -96, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x + w - 17.5, -97.5, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8b04a'; ctx.beginPath(); ctx.moveTo(x + w + 18, -h + 10); ctx.quadraticCurveTo(x + w + 26, -h + 12, x + w + 26, -h + 24); ctx.lineTo(x + w + 10, -h + 24); ctx.quadraticCurveTo(x + w + 10, -h + 12, x + w + 18, -h + 10); ctx.fill();
    // potted plant by the door
    ctx.fillStyle = '#d98b6a'; this._rr(ctx, 150, -40, 32, 40, [4, 4, 8, 8]); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(150, -40, 32, 6);
    ctx.fillStyle = '#5e9e62';
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.32 + Math.sin(this.t * 0.7 + i) * 0.03; ctx.save(); ctx.translate(166, -40); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(28, 0, 28, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  }

  _drawKitchen(ctx, m) {
    const x0 = 196, x1 = 352;
    // upper shelf with jars
    ctx.fillStyle = '#8a5a3c'; this._rr(ctx, x0 - 6, -236, x1 - x0 + 12, 8, 2); ctx.fill();
    const jars = [['#ffd27a', 22], ['#ef9a82', 30], ['#a8e0e3', 24], ['#c8e6b0', 20], ['#f5b8c8', 26]];
    let jx = x0 + 6;
    for (const [c, h] of jars) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; this._rr(ctx, jx, -236 - h, 20, h, 4); ctx.fill(); ctx.fillStyle = c; this._rr(ctx, jx + 2, -236 - h * 0.62, 16, h * 0.6, 3); ctx.fill(); ctx.fillStyle = '#8a5a3c'; ctx.fillRect(jx + 1, -236 - h - 3, 18, 4); jx += 29; }
    // hanging pans
    ctx.strokeStyle = '#6b4630'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, -186); ctx.lineTo(x1, -186); ctx.stroke();
    for (const [px, r] of [[226, 15], [268, 12], [306, 10]]) {
      ctx.strokeStyle = '#3e4a52'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, -186); ctx.lineTo(px, -186 + 22); ctx.stroke();
      ctx.fillStyle = '#4d5d68'; ctx.beginPath(); ctx.arc(px, -186 + 22 + r, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(px - r * 0.3, -186 + 22 + r * 0.7, r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    // counter + cabinets
    ctx.fillStyle = '#ead4ab'; this._rr(ctx, x0, -92, x1 - x0, 92, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(120,84,56,0.45)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { this._rr(ctx, x0 + 8 + i * 49, -80, 42, 70, 4); ctx.stroke(); ctx.fillStyle = '#b57d50'; ctx.beginPath(); ctx.arc(x0 + 8 + i * 49 + (i === 1 ? 6 : 36), -48, 2.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#c99a5e'; this._rr(ctx, x0 - 6, -100, x1 - x0 + 12, 10, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fillRect(x0 - 4, -100, x1 - x0 + 8, 2);
    // cutting board with a fish-shaped bun + kettle
    ctx.fillStyle = '#d9a86c'; this._rr(ctx, x0 + 14, -106, 52, 6, 2); ctx.fill();
    ctx.fillStyle = '#ffcf7a'; ctx.beginPath(); ctx.ellipse(x0 + 38, -110, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x0 + 48, -110); ctx.lineTo(x0 + 56, -116); ctx.lineTo(x0 + 56, -104); ctx.fill();
    ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.arc(x0 + 32, -111, 1.3, 0, Math.PI * 2); ctx.fill();
    const kx = 318;
    ctx.fillStyle = '#5fb3c4'; ctx.beginPath(); ctx.moveTo(kx - 16, -100); ctx.quadraticCurveTo(kx - 18, -128, kx, -128); ctx.quadraticCurveTo(kx + 18, -128, kx + 16, -100); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3f8a9a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(kx + 14, -112); ctx.lineTo(kx + 26, -122); ctx.stroke();
    ctx.beginPath(); ctx.arc(kx, -130, 8, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(kx - 7, -116, 3, 7, 0.3, 0, Math.PI * 2); ctx.fill();
    // morning steam
    if (m < 600 || (m > 1080 && m < 1200)) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const q = (this.t * 0.4 + i / 3) % 1; ctx.globalAlpha = Math.sin(q * Math.PI) * 0.8; ctx.beginPath(); const sx = kx + 26 + q * 6, sy = -124 - q * 40; ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + Math.sin(this.t * 2 + i) * 6, sy - 8, sx + 2, sy - 16); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
  }

  _drawTable(ctx) {
    // chair (side view)
    ctx.fillStyle = '#a5704a'; this._rr(ctx, 446, -48, 36, 6, 2); ctx.fill();
    ctx.fillRect(476, -112, 6, 112); ctx.fillRect(448, -44, 5, 44);
    ctx.fillStyle = '#ef9a82'; this._rr(ctx, 444, -54, 38, 8, 4); ctx.fill();
    // round table
    ctx.fillStyle = '#8a5a3c'; ctx.fillRect(406, -70, 10, 68); this._rr(ctx, 388, -6, 46, 6, 3); ctx.fill();
    ctx.fillStyle = '#c99a5e'; ctx.beginPath(); ctx.ellipse(411, -72, 46, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b07f4f'; ctx.beginPath(); ctx.ellipse(411, -69, 46, 6, 0, 0, Math.PI); ctx.fill();
    // mug
    ctx.fillStyle = '#f7ecd9'; this._rr(ctx, 432, -90, 14, 16, 3); ctx.fill();
    ctx.strokeStyle = '#f7ecd9'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(447, -82, 4, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    // the letter (bobs and glows while unread)
    const unread = !(this.gs.story && this.gs.story.letterRead);
    const bob = unread ? Math.sin(this.t * 3) * 2 - 2 : 0;
    ctx.save(); ctx.translate(398, -82 + bob); ctx.rotate(-0.12);
    if (unread) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 34); g.addColorStop(0, 'rgba(255,230,150,0.55)'); g.addColorStop(1, 'rgba(255,230,150,0)'); ctx.fillStyle = g; ctx.fillRect(-34, -34, 68, 68); }
    ctx.fillStyle = '#fffaf0'; this._rr(ctx, -15, -9, 30, 19, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,110,80,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-15, -9); ctx.lineTo(0, 2); ctx.lineTo(15, -9); ctx.stroke();
    ctx.fillStyle = '#d9534f'; ctx.beginPath(); ctx.arc(0, 2, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _drawBed(ctx) {
    // nightstand + lamp
    ctx.fillStyle = '#b57d50'; this._rr(ctx, 740, -58, 46, 58, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(70,40,20,0.35)'; ctx.lineWidth = 1.3; this._rr(ctx, 746, -50, 34, 20, 3); ctx.stroke();
    ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(763, -40, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a3c'; ctx.fillRect(760, -84, 5, 26); this._rr(ctx, 752, -60, 22, 4, 2); ctx.fill();
    ctx.fillStyle = '#ffe3a3'; ctx.beginPath(); ctx.moveTo(748, -82); ctx.lineTo(778, -82); ctx.lineTo(771, -104); ctx.lineTo(755, -104); ctx.closePath(); ctx.fill();
    // diary book
    ctx.fillStyle = '#6f8fb0'; this._rr(ctx, 744, -64, 18, 6, 1); ctx.fill();
    // bed frame
    ctx.fillStyle = '#8a5a3c';
    this._rr(ctx, 474, -146, 18, 146, [9, 9, 2, 2]); ctx.fill();
    this._rr(ctx, 712, -102, 16, 102, [8, 8, 2, 2]); ctx.fill();
    ctx.fillStyle = '#a5704a'; this._rr(ctx, 474, -34, 254, 18, 3); ctx.fill();
    ctx.fillStyle = 'rgba(30,18,10,0.45)'; ctx.fillRect(490, -16, 222, 16);
    // mattress
    ctx.fillStyle = '#fbf3e4'; this._rr(ctx, 488, -64, 228, 32, 8); ctx.fill();
    // pillow
    ctx.fillStyle = '#ffffff'; this._rr(ctx, 494, -84, 64, 26, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(160,140,170,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(510, -70); ctx.quadraticCurveTo(526, -74, 542, -70); ctx.stroke();
    // quilt with little fish
    const qg = ctx.createLinearGradient(0, -74, 0, -26); qg.addColorStop(0, '#6fbccb'); qg.addColorStop(1, '#4a98ab');
    ctx.fillStyle = qg; ctx.beginPath(); ctx.moveTo(556, -70); ctx.quadraticCurveTo(640, -78, 716, -70); ctx.lineTo(722, -30); ctx.quadraticCurveTo(640, -22, 552, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7ead0'; ctx.beginPath(); ctx.moveTo(556, -70); ctx.quadraticCurveTo(640, -78, 716, -70); ctx.lineTo(716, -63); ctx.quadraticCurveTo(640, -71, 556, -63); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 6; i++) { const fx = 575 + i * 25, fy = -48 + (i % 2) * 9; ctx.beginPath(); ctx.ellipse(fx, fy, 5, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(fx + 4, fy); ctx.lineTo(fx + 8, fy - 3); ctx.lineTo(fx + 8, fy + 3); ctx.fill(); }
  }

  _drawTreadmill(ctx) {
    const done = this.gs.today && this.gs.today.exercised;
    const run = this.cat.state === 'treadmill';
    // base + belt
    ctx.fillStyle = '#2f4654'; this._rr(ctx, 802, -26, 122, 22, 8); ctx.fill();
    ctx.fillStyle = '#1d2e38'; this._rr(ctx, 808, -28, 104, 8, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(168,224,227,0.35)'; ctx.lineWidth = 1.5;
    const off = run ? (this.t * 160) % 16 : 0;
    for (let x = 812 + 16 - off; x < 908; x += 16) { ctx.beginPath(); ctx.moveTo(x, -27); ctx.lineTo(x - 4, -21); ctx.stroke(); }
    ctx.fillStyle = '#4d6b7c'; ctx.beginPath(); ctx.arc(812, -15, 6, 0, Math.PI * 2); ctx.arc(912, -15, 6, 0, Math.PI * 2); ctx.fill();
    // upright + console + handle
    ctx.strokeStyle = '#4d6b7c'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(914, -24); ctx.lineTo(928, -112); ctx.stroke();
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(926, -98); ctx.lineTo(884, -96); ctx.stroke();
    ctx.fillStyle = '#ff8a6b'; this._rr(ctx, 908, -128, 34, 20, 5); ctx.fill();
    ctx.fillStyle = run ? '#c8f7e0' : done ? '#ffe3a3' : '#a8e0e3'; this._rr(ctx, 913, -124, 24, 11, 3); ctx.fill();
    if (done && !run) { ctx.fillStyle = '#3f8a5f'; ctx.font = `800 9px ${_FISH_UI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', 925, -118.5); }
    // towel + water bottle
    ctx.fillStyle = '#f5b8c8'; this._rr(ctx, 884, -96, 12, 22, 3); ctx.fill();
    ctx.fillStyle = 'rgba(168,224,227,0.8)'; this._rr(ctx, 936, -40, 10, 22, 3); ctx.fill(); ctx.fillStyle = '#5fb3c4'; ctx.fillRect(937, -44, 8, 5);
  }

  _drawArch(ctx) {
    const x0 = 958, x1 = 1074, top = -232, cx = (x0 + x1) / 2, r = (x1 - x0) / 2;
    const shape = (pad = 0) => { ctx.beginPath(); ctx.moveTo(x0 - pad, 0); ctx.lineTo(x0 - pad, top + r); ctx.arc(cx, top + r, r + pad, Math.PI, 0); ctx.lineTo(x1 + pad, 0); ctx.closePath(); };
    shape(12); ctx.fillStyle = '#c99a5e'; ctx.fill();
    ctx.save(); shape(); ctx.clip();
    const g = ctx.createLinearGradient(0, top, 0, 0); g.addColorStop(0, '#0f3a55'); g.addColorStop(1, '#0a2236');
    ctx.fillStyle = g; ctx.fillRect(x0, top, x1 - x0, -top);
    // a big tank glowing in the next room
    const tg = ctx.createLinearGradient(0, -170, 0, -40); tg.addColorStop(0, '#3fa6c0'); tg.addColorStop(1, '#1d6f8a');
    ctx.fillStyle = tg; this._rr(ctx, x0 + 10, -172, x1 - x0 - 8, 132, 6); ctx.fill();
    ctx.fillStyle = '#e8d8b5'; ctx.fillRect(x0 + 10, -56, x1 - x0 - 8, 16);
    ctx.strokeStyle = 'rgba(200,245,250,0.25)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) { const y = -160 + i * 22 + Math.sin(this.t + i) * 3; ctx.beginPath(); ctx.moveTo(x0 + 12, y); ctx.quadraticCurveTo(cx, y + 8 * Math.sin(this.t * 0.7 + i), x1, y); ctx.stroke(); }
    // fish from the real tank (colour from their species)
    const fishes = (this.gs.tankFish || []).slice(0, 5);
    fishes.forEach((f, i) => {
      const ph = this.t * (0.25 + i * 0.05) + i * 1.7;
      let fx = cx + Math.sin(ph) * 42, fy = -140 + i * 17 + Math.sin(ph * 2) * 4, dir = Math.cos(ph) > 0 ? 1 : -1, s = 1;
      if (typeof Bloodline !== 'undefined') ({ fx, fy, dir, s } = Bloodline.archFish(this, ctx, f, i, fx, fy, dir, cx)); // V5-G: tame fish come to the glass when 团子 is near
      ctx.fillStyle = f.def?.body || '#ffb86b';
      ctx.beginPath(); ctx.ellipse(fx, fy, 8 * s, 4.4 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx - dir * 7 * s, fy); ctx.lineTo(fx - dir * 13 * s, fy - 4.5 * s); ctx.lineTo(fx - dir * 13 * s, fy + 4.5 * s); ctx.fill();
    });
    ctx.fillStyle = 'rgba(230,250,255,0.55)';
    for (let i = 0; i < 6; i++) { const q = (this.t * 0.25 + i / 6) % 1; ctx.beginPath(); ctx.arc(x0 + 24 + i * 15, -60 - q * 108, 1.6, 0, Math.PI * 2); ctx.fill(); }
    // cool glow spilling out
    const sg = ctx.createRadialGradient(cx, -100, 0, cx, -100, 120); sg.addColorStop(0, 'rgba(95,179,196,0.25)'); sg.addColorStop(1, 'rgba(95,179,196,0)');
    ctx.fillStyle = sg; ctx.fillRect(x0, top, x1 - x0, -top);
    ctx.restore();
    // plaque
    ctx.fillStyle = '#6b4630'; this._rr(ctx, cx - 36, top - 30, 72, 22, 6); ctx.fill();
    ctx.fillStyle = '#ffe3a3'; ctx.font = `700 12px ${_FISH_UI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('水族馆', cx, top - 19);
  }

  _drawSunbeam(ctx, L, wx) {
    if (L.sun < 0.05 || wx === 'storm' || wx === 'rainy') return;
    const a = L.sun * (wx === 'cloudy' || wx === 'fog' ? 0.35 : 1);
    const m = Clock.state().minute, slant = 120 + (m - 780) * 0.35;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(600, -214, 600 + slant, 40);
    const bc = L.rim ? _hMix('#ffd696', L.rim, L.warm || 0).map(Math.round).join(',') : '255,214,150'; // V5-V: golden hour turns the beam amber
    g.addColorStop(0, `rgba(${bc},${0.14 * a * (1 + (L.warm || 0) * 0.6)})`); g.addColorStop(1, `rgba(${bc},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(500, -214); ctx.lineTo(700, -214); ctx.lineTo(700 + slant, 40); ctx.lineTo(500 + slant, 40); ctx.closePath(); ctx.fill();
    // dust motes in the beam
    ctx.fillStyle = `rgba(255,240,200,${0.5 * a})`;
    for (let mi = 0, nM = Quality.n(this.motes.length); mi < nM; mi++) {
      const d = this.motes[mi];
      const u = (d.y + this.t * 0.02 * d.s) % 1, x = 520 + d.x * 170 + u * slant + Math.sin(this.t * 0.5 + d.p) * 6, y = -200 + u * 230;
      ctx.beginPath(); ctx.arc(x, y, 0.9 * d.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawCat(ctx, L) {
    const c = this.cat, p = this._catPose();
    let y = c.y;
    if (c.state === 'sleep' || c.state === 'yawnwake') y = -60;      // on the bed
    if (c.state === 'treadmill') y = -24;
    const ck = Cat.GAME_K || 1; // V4-R: 1.4× in-game cat
    const light = Math.max(0.42, Math.min(1, (L.amb[0] + L.amb[1] + L.amb[2]) / 765 + L.lamp * 0.25));
    Cat.draw(ctx, c.x, y, { pose: p.pose, mood: p.mood, t: this.t + (c.state === 'hop' ? 0 : 0), scale: 1.12 * ck, facing: c.state === 'sleep' ? 1 : c.facing, light, phase: c.state === 'treadmill' ? this.t * 15 : undefined, outfit: typeof Wardrobe !== 'undefined' ? Wardrobe.look('home', this) : null }); // V4-D: outfit
    if (c.state === 'hop' && c.poseT < 0.05) AudioManager.sfxCoin?.();
  }

  _drawLight(ctx, L, left, right, top, bottom) {
    // V5-V: one light map instead of a flat multiply. The map starts as the ambient colour (warm dawn / evening,
    // deep blue night), the lamps and 团子's lantern are added into it, and it multiplies the room — so the warm
    // pools really cut through the night shade. It is a quarter-resolution canvas (a handful of calls a frame).
    const k0 = L.lamp, LL0 = typeof Cat !== 'undefined' && Cat.lastLantern;
    if (k0 <= 0.02 && !(LL0 && LL0.lit)) { // daytime: no light sources → a flat multiply (skipped entirely in full daylight)
      this._lantern = null;
      if (L.amb[0] + L.amb[1] + L.amb[2] < 760) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = _hCss(L.amb); ctx.fillRect(left, top, right - left, bottom - top); ctx.restore(); }
      this._drawVignette(ctx, left, right, top, bottom);
      return;
    }
    // V5-I: the map covers the room bounds snapped out to a 64-unit grid, so the camera's sub-pixel drift no longer
    // changes its key (it was repainted on about every other frame at night)
    const sx0 = Math.floor(left / 64) * 64, sy0 = Math.floor(top / 64) * 64, sx1 = Math.ceil(right / 64) * 64, sy1 = Math.ceil(bottom / 64) * 64;
    const G = this._geo(), s = G.s, q = 0.125 * s, lw = Math.max(8, Math.ceil((sx1 - sx0) * q)), lh = Math.max(8, Math.ceil((sy1 - sy0) * q));
    const lm = this._lm || (this._lm = document.createElement('canvas'));
    if (lm.width !== lw || lm.height !== lh) { lm.width = lw; lm.height = lh; }
    const x = lm.getContext('2d');
    const k = L.lamp, sprite = col => _hGlowSprite(col);
    const LL = typeof Cat !== 'undefined' && Cat.lastLantern, lit = !!(LL && LL.lit && k > 0.02);
    const sleep = this.cat.state === 'sleep';
    let lx = 0, ly = 0, la = 0;
    if (lit) { lx = LL.x; ly = LL.y; la = (sleep ? 0.55 : 0.95) * Math.min(1, k * 1.2); }
    // the map is only repainted when something in it moved (the lantern by a few units, the light level, the size)
    const key = `${lw}|${lh}|${sx0}|${sy0}|${_hCss(L.amb)}|${Math.round(k * 40)}|${lit ? Math.round(lx / 6) + "," + Math.round(ly / 6) + ',' + Math.round(la * 40) : '-'}`;
    const pool = (px, py, r, a, col) => { if (a <= 0.004) return; x.globalAlpha = Math.min(1, a); x.drawImage(sprite(col), px - r, py - r, r * 2, r * 2); };
    if (this._lmKey !== key && Atmos.fx.on) {
    this._lmKey = key;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.fillStyle = _hCss(L.amb); x.fillRect(0, 0, lw, lh);
    x.setTransform(q, 0, 0, q, -sx0 * q, -sy0 * q);
    x.globalCompositeOperation = 'lighter';
    if (k > 0.02) {
      pool(763, -92, 190, 0.3 * k, '255,190,120');      // nightstand lamp
      pool(412, -290, 230, 0.22 * k, '255,200,130');    // pendant over the table
      pool(1016, -110, 170, 0.22 * k, '120,200,220');   // the aquarium glow through the arch
      pool(600, -470, 420, 0.05 * k, '255,210,150');    // string lights along the beam
      pool(-96, -290, 250, 0.42 * k, '255,196,126');    // V6-E: the brass wall lamp in the dressing nook
    }
    if (lit) {
      pool(lx, ly, 330, la * 0.85, '255,186,104');       // wide warm pool
      pool(lx, ly, 120, la * 0.62, '255,222,160');       // hot core
      pool(lx, 6, 220, la * 0.5, '255,180,100');         // spill across the floor
    }
    } // (the flame's flicker lives in Cat.glow's bloom, so a still cat costs no repaint here)
    this._lantern = lit ? { x: lx, y: ly, a: la } : null;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingQuality = 'low';
    if (Atmos.fx.on) ctx.drawImage(lm, 0, 0, lw, lh, sx0, sy0, lw / q, lh / q);
    else { // 低: a flat multiply (cheaper composite) and the lantern added back on top as light
      ctx.fillStyle = _hCss(L.amb); ctx.fillRect(left, top, right - left, bottom - top);
      if (lit) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, la * 0.42); ctx.drawImage(_hGlowSprite('255,186,104'), lx - 260, ly - 260, 520, 520); }
    }
    ctx.restore();
    // bloom: soft additive halos on the light sources themselves
    if (k > 0.02) {
      // V5-I: the lamp and string-light halos (19 sprites) are summed into one cached half-resolution layer that only
      // changes with the lamp level / the room box; additive, so one 'lighter' blit adds the same light (V6-E: bx0 reaches the nook)
      const bq = 0.5 * s, bx0 = Math.max(sx0, HOME_X0 - 64), by0 = Math.max(sy0, -512), bx1 = Math.min(sx1, 1216), by1 = Math.min(sy1, 64);
      const bw = Math.max(8, Math.ceil((bx1 - bx0) * bq)), bh = Math.max(8, Math.ceil((by1 - by0) * bq));
      const bl = this._bloom || (this._bloom = document.createElement('canvas'));
      const bkey = `${bw}|${bh}|${bx0}|${by0}|${Math.round(k * 40)}|${(this._stringLights || []).length}`;
      if (bl.width !== bw || bl.height !== bh) { bl.width = bw; bl.height = bh; this._bloomKey = null; }
      if (this._bloomKey !== bkey) {
        this._bloomKey = bkey;
        const b = bl.getContext('2d'), kk = Math.round(k * 40) / 40;
        b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.clearRect(0, 0, bw, bh);
        b.setTransform(bq, 0, 0, bq, -bx0 * bq, -by0 * bq); b.globalCompositeOperation = 'lighter';
        const halo = (gx, gy, r, a, col = '255,196,120') => { b.globalAlpha = Math.min(1, a); b.drawImage(_hGlowSprite(col), gx - r, gy - r, r * 2, r * 2); };
        halo(763, -92, 120, 0.24 * kk);
        halo(412, -310, 150, 0.18 * kk);
        halo(1016, -100, 140, 0.14 * kk, '95,190,210');
        halo(-96, -306, 90, 0.26 * kk); // V6-E: nook wall lamp
        for (const [hx0, hy0] of this._stringLights || []) halo(hx0, hy0, 16, 0.4 * kk, '255,214,140');
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(bl, 0, 0, bw, bh, bx0, by0, bw / bq, bh / bq);
      // V4-I: one cached sprite per colour (same linear falloff; alpha via globalAlpha) instead of ~25 radial gradients a frame
      const glow = (gx, gy, r, a, col = '255,196,120') => { ctx.globalAlpha = Math.min(1, a); ctx.drawImage(_hGlowSprite(col), gx - r, gy - r, r * 2, r * 2); ctx.globalAlpha = 1; };
      // V5-V: the lantern's warm light catches the edges of nearby furniture (bounce highlights) — live, it follows 团子
      if (lit && Atmos.fx.on) {
        const spots = [[490, -150, 30], [600, -66, 70], [716, -100, 26], [763, -58, 26], [411, -74, 40], [460, -54, 18], [274, -96, 60], [96, -120, 40], [866, -24, 50], [1016, -40, 40], [166, -40, 22], [-170, -130, 60], [-46, -110, 44]]; // V6-E: + wardrobe, bookshelf
        for (const [fx0, fy0, fr] of spots) {
          const d = Math.hypot(fx0 - lx, (fy0 - ly) * 1.3), a = la * Math.max(0, 1 - d / 300);
          if (a > 0.03) glow(fx0, fy0, fr + 30, a * 0.32, '255,190,110');
        }
      }
      ctx.restore();
      // lit lamp shades
      ctx.fillStyle = `rgba(255,236,180,${0.85 * k})`;
      ctx.beginPath(); ctx.moveTo(748, -82); ctx.lineTo(778, -82); ctx.lineTo(771, -104); ctx.lineTo(755, -104); ctx.closePath(); ctx.fill();
    }
    this._drawVignette(ctx, left, right, top, bottom);
  }
  /** Soft vignette (cached: it only depends on the room bounds). */
  _drawVignette(ctx, left, right, top, bottom) {
    const vk = `${Math.round(left)}|${Math.round(top)}|${Math.round(right)}|${Math.round(bottom)}`;
    if (this._vigK !== vk) {
      this._vigK = vk;
      const g = ctx.createRadialGradient(480, -200, 240, 480, -200, 1020); // V6-E: centred on the wider room
      g.addColorStop(0, 'rgba(20,10,5,0)'); g.addColorStop(1, 'rgba(20,10,5,0.35)'); this._vig = g;
    }
    ctx.fillStyle = this._vig; ctx.fillRect(left, top, right - left, bottom - top);
  }

  _drawLabels(ctx) {
    const sc = 1 / Math.max(0.75, this._geo().s); // keep chips readable on small scales
    const showAll = !window.matchMedia || !window.matchMedia('(hover: hover)').matches;
    for (const [k, T] of Object.entries(HOME_TARGETS)) {
      const hov = this.hover === k;
      if (k === 'letter' && !(this.gs.story && this.gs.story.letterRead) && !hov) continue; // the glow already calls you
      const a = hov ? 1 : showAll ? 0.75 : 0.5;
      const cx = T.x + T.w / 2, cy = T.ly ?? T.y - 16;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(sc * (hov ? 1.08 : 1), sc * (hov ? 1.08 : 1));
      ctx.font = `700 13px ${_FISH_UI_FONT}`;
      let label = T.label;
      if (k === 'treadmill' && this.gs.today && this.gs.today.exercised) label = '今天已锻炼';
      const w = ctx.measureText(label).width + 22;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(10,28,44,0.72)'; this._rr(ctx, -w / 2, -12, w, 24, 12); ctx.fill();
      ctx.strokeStyle = hov ? 'rgba(255,184,107,0.9)' : 'rgba(168,224,227,0.25)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#eaf6f7'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 0.5);
      ctx.restore();
    }
  }
  _drawFloaters(ctx) {
    for (const f of this.floaters) {
      const u = f.t / 1.4;
      ctx.globalAlpha = 1 - u; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(60,40,30,0.6)'; ctx.lineWidth = 3;
      ctx.font = `800 16px ${_FISH_UI_FONT}`; ctx.textAlign = 'center';
      ctx.strokeText(f.text, f.x, f.y - u * 24); ctx.fillText(f.text, f.x, f.y - u * 24);
    }
    ctx.globalAlpha = 1;
  }

  /** Day card: date · time · weather · stamina (the "plan your day" glance). */
  _drawHUD(ctx, G) {
    const gs = this.gs, phone = G.W < 640, pad = phone ? 10 : 16;
    const c = Clock.state();
    const w = phone ? 172 : 214, h = phone ? 76 : 88;
    ctx.save();
    ctx.fillStyle = 'rgba(10,28,44,0.78)'; this._rr(ctx, pad, pad, w, h, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(168,224,227,0.16)'; ctx.lineWidth = 1; ctx.stroke();
    const sc = SEASON_CONFIG[getCurrentSeason()];
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = sc.color; ctx.font = `700 ${phone ? 12 : 13}px ${_FISH_UI_FONT}`;
    ctx.fillText(`${Clock.dateLabel()} · 周${Clock.weekdayOf(c.day)}`, pad + 14, pad + (phone ? 16 : 18));
    ctx.fillStyle = '#eaf6f7'; ctx.font = `800 ${phone ? 22 : 26}px ${_FISH_UI_FONT}`;
    const tt = Clock.hhmm(); ctx.fillText(tt, pad + 14, pad + (phone ? 38 : 44));
    const tw = ctx.measureText(tt).width;
    ctx.fillStyle = '#9fbac2'; ctx.font = `600 ${phone ? 12 : 13}px ${_FISH_UI_FONT}`;
    ctx.fillText(WEATHER_TYPES[getCurrentWeather()]?.name || '', pad + 22 + tw, pad + (phone ? 39 : 45));
    // stamina bar
    const st = Math.round(gs.stamina ?? 100), mx = gs.maxStamina || 100;
    const by = pad + h - (phone ? 15 : 17), bx = pad + 14, bw = w - 28 - (phone ? 52 : 58);
    ctx.fillStyle = 'rgba(168,224,227,0.15)'; this._rr(ctx, bx, by - 3.5, bw, 7, 3.5); ctx.fill();
    ctx.fillStyle = st > mx * 0.6 ? '#86c07a' : st > mx * 0.25 ? '#ffb86b' : '#ff8a6b'; this._rr(ctx, bx, by - 3.5, Math.max(4, bw * st / mx), 7, 3.5); ctx.fill();
    ctx.fillStyle = '#eaf6f7'; ctx.font = `700 ${phone ? 11 : 12}px ${_FISH_UI_FONT}`; ctx.textAlign = 'right';
    ctx.fillText(`${st}/${mx}`, pad + w - 12, by);
    ctx.restore();
  }
}
