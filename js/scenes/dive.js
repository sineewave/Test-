'use strict';
// AquaWorld — 潜水冒险（阶段 8）：横版潜水、氧气、网捕、拍照、危险生物、宝箱和外公的日记
/* ============================================
   DIVE SCENE  (Game.scene === 'dive')
   - Entry: sea chart 潜水 pill → Game.goDive(zone) → the usual boat ride (+30 min) → this scene.
   - The cat starts at the surface by the boat. Swimming below the surface starts a dive:
     15 stamina + 45 game minutes (the clock is held while you are under water).
   - Oxygen (60 s base, suits up to 130 s) drains under water; surfacing refills it and empties the
     net into the basket (FishingScene#_commitCatch bookkeeping: codex, bounties, stats, day stats,
     story, autosave). At 0 you black out: gentle fade, back at the boat, net lost, −10 stamina.
   - Net (J / Space / 网): short swipe arc in front, catches small/medium fish (3, or 5 with 大号渔网).
   - Camera (K / C / 拍照): frame a creature for 1 s → photo → codex sighting + exploration score.
   - Hazards: jellyfish (−8 O₂), eels (glint → lunge, net scares them), a predator shadow in deep zones
     (warning → slow pass; hide in kelp/rocks or lose O₂ and drop the net), currents.
   - Treasure: chests, clams and grandpa's tin boxes (外公的日记 fragments, DIVE_DIARY).
   State in the save: gs.story.dive = { frags:[], opened:{key:day}, photos:{type:n}, dives, best }.
   World geometry: js/scenes/dive_env.js (DiveWorld). Sounds: js/dive_sfx.js (DiveSfx).
   v3 (小雪在水下): swim gait / expressions / act hooks here; looks, 摸摸鱼, 喂鱼, 骑乘, 躲藏 in js/dive_pals.js.
   Taps: a quick tap on a fish / turtle / manta interacts (摸摸 / 骑上); the 互动 button (E) does the same
   for whatever is nearest; 喂鱼 (F) scatters a pinch of food.
   ============================================ */
const DIVE_NET_REACH = 92, DIVE_NET_ARC = 1.35, DIVE_NET_TIME = 0.32, DIVE_NET_CD = 0.5;
const DIVE_FOCUS_TIME = 1.0;
const DIVE_SPEED = 270, DIVE_ACCEL = 980, DIVE_DRAG = 2.3;
const DIVE_SURFACE_Y = 34;
const DIVE_JELLY_O2 = 8, DIVE_EEL_O2 = 10, DIVE_PREDATOR_O2 = 15;
const DIVE_RARITY_COL = { common: '#b7c5cc', uncommon: '#5fd0a0', rare: '#6fb2ff', legendary: '#ffcf5a' };
const _DV_FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';

/* ---------- icons used by the dive UI (added to the shared icon set) ---------- */
(() => {
  if (typeof _ICON_BODIES === 'undefined') return;
  const D = ' fill="currentColor" fill-opacity=".2"';
  Object.assign(_ICON_BODIES, {
    mask: `<path${D} d="M3.5 9.8a3.2 3.2 0 0 1 3.2-3.2h10.6a3.2 3.2 0 0 1 3.2 3.2v2.6a3.2 3.2 0 0 1-3.2 3.2h-3l-2.3-2.1-2.3 2.1h-3a3.2 3.2 0 0 1-3.2-3.2z"/><path d="M20.5 8.5h1.2v8a3 3 0 0 1-3 3h-2.2"/>`,
    net: `<circle${D} cx="9" cy="9" r="5.6"/><path d="M5.1 5.1l7.8 7.8M12.9 5.1l-7.8 7.8M3.4 9h11.2M9 3.4v11.2" stroke-width="1.2"/><path d="M13.1 13.1l7.4 7.4"/>`,
    camera: `<path${D} d="M3.5 8.6a2 2 0 0 1 2-2h2.2l1.6-2.1h5.4l1.6 2.1h2.2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.8" r="3.6"/><path d="M17.6 9.4h.01"/>`,
    oxygen: `<rect${D} x="7.5" y="6.5" width="9" height="14.5" rx="4.5"/><path d="M10.5 6.5V3.6h3v2.9M13.5 4.6h3.2M10 11.5h4"/>`,
    chest: `<path${D} d="M4 10.5h16v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M4 10.5V9a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v1.5M4 10.5h16M10.5 10.5v3h3v-3"/>`,
    diary: `<path${D} d="M5.5 4.5h10.5a2 2 0 0 1 2 2v13H7.5a2 2 0 0 1-2-2z"/><path d="M5.5 17.5a2 2 0 0 1 2-2H18M9 8.5h5.5M9 11.5h4"/>`,
  });
  if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, { dive_basic: 'mask', dive_suit1: 'mask', dive_suit2: 'mask', dive_suit3: 'mask', big_net: 'net', dive_lamp: 'bulb' });
})();

/* ---------- save data + gear ---------- */
function diveData(gs = Game.state) {
  if (!gs) return null;
  if (!gs.story || typeof gs.story !== 'object') { if (typeof Story !== 'undefined') Story.ensure(gs); else gs.story = {}; }
  const d = gs.story.dive && typeof gs.story.dive === 'object' ? gs.story.dive : (gs.story.dive = {});
  if (!Array.isArray(d.frags)) d.frags = [];
  if (!d.opened || typeof d.opened !== 'object') d.opened = {};
  if (!d.photos || typeof d.photos !== 'object') d.photos = {};
  d.dives = d.dives || 0; d.best = d.best || 0;
  return d;
}
/** V6-N: treasure coins still to be found today (chests + clams; gs.today is saved with the day, so reloads keep the count). */
function diveTreasureLeft(gs = Game.state) {
  const cap = (typeof DIVE_LOOT !== 'undefined' && DIVE_LOOT.dayCoinCap) || Infinity, td = gs && gs.today;
  if (!td) return cap;
  return Math.max(0, cap - (td.treasure || 0));
}
function diveTreasureAdd(gs, n) { const td = gs && gs.today; if (td && n > 0) td.treasure = (td.treasure || 0) + n; }
/** Best owned suit tier → oxygen / depth; net capacity; lamp. */
function diveGear(gs = Game.state) {
  const inv = (gs && gs.inventory) || {};
  let tier = 0;
  for (let i = 1; i < DIVE_SUITS.length; i++) if (inv[DIVE_SUITS[i].id] > 0) tier = i;
  const s = DIVE_SUITS[tier];
  return { has: inv.dive_basic > 0 || tier > 0, tier, o2: s.o2, depth: s.depth, net: inv.big_net > 0 ? 5 : 3, lamp: inv.dive_lamp > 0 };
}

/* ============================================
   SCENE
   ============================================ */
class DiveScene {
  constructor(canvas, gs) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.gs = gs;
    this._active = false; this.t = 0; this.world = null;
    this.keys = {}; this.mouse = { down: false, x: 0, y: 0 }; this.joy = null;
    this.stats = { netted: 0, photos: 0, stings: 0, chests: 0, blackouts: 0, dives: 0 };
    this._mask = document.createElement('canvas');
    this._glow = null;
    this._bindInput();
  }
  get W() { return viewSize(this.canvas).W; }
  get H() { return viewSize(this.canvas).H; }
  get active() { return this._active; }
  set active(v) {
    v = !!v;
    if (v && !this._active) { this._active = true; this._enter(); }
    else if (!v && this._active) { this._leave(); this._active = false; }
  }
  _isLive() { return this._active && !this._destroyed && typeof Game !== 'undefined' && Game.scene === 'dive' && Game.dive === this; }
  destroy() {
    if (this._active) this._leave();
    for (const [tgt, type, fn, opt] of this._listeners || []) tgt.removeEventListener(type, fn, opt);
    this._listeners = []; this._active = false; this._destroyed = true;
  }
  _paused() {
    if (typeof UIManager !== 'undefined' && UIManager.active) return true;
    const m = document.getElementById('p5-modal'); if (m && !m.classList.contains('hidden')) return true;
    return !!(Game._p5Busy || Game._sleeping);
  }

  /* ---------- enter / leave ---------- */
  _enter() {
    const gs = this.gs = Game.state;
    diveData(gs);
    const zid = DIVE_ZONES[gs.currentZone] ? gs.currentZone : 'river';
    if (!this.world || this.world.zone !== zid) this.world = new DiveWorld(zid);
    const w = this.world;
    this.gear = diveGear(gs);
    this.o2Max = this.gear.o2; this.o2 = this.o2Max;
    this.cat = { x: w.boatX + 110, y: 6, vx: 0, vy: 0, facing: 1, pitch: 0, paddle: 0, hurt: 0, inv: 0, hidden: null, bubbleT: 0.4, puffT: 0,
      // v3 animation state: swim-cycle phase, smoothed facing (turn-around), bank, tail lag, dash, flow, look, act / expression timers
      swimPh: 0, faceX: 1, bank: 0, tailLag: 0, dash: 0, flow: 0, lookX: 3, lookY: 0, idleT: 0, startT: 0, act: null, expr: null, _pp: 0, _stroke: 0, hideK: 0 };
    this._palsEnter?.();
    this.cam = { x: this.cat.x, y: 120, z: 1 };
    this.charged = false; this.underT = 0; this.bag = [];
    this.netT = -1; this.netCd = 0; this.netHit = false;
    this.photo = { on: false, target: null, focus: 0, cd: 0, last: {} };
    this.particles = []; this.floaters = []; this.flash = 0; this.flashCol = '255,255,255'; this.shutter = 0; this.shake = 0;
    this.black = null; this.lowBeat = 0; this._warnMsg = ''; this._warnT = 0; this._limitT = 0;
    this.photosThisDive = new Set();
    this._spawnAll();
    this._chestState();
    this._buildHud();
    this._hud(true);
    this.t = 0;
    const st = diveData(gs);
    if (!st.tipped) {
      st.tipped = true;
      setTimeout(() => this._isLive() && Story.say?.({ who: 'captain', text: '面镜戴好了？往下游就是下潜！看着氧气条，快用完了就浮上来换气。', ms: 5200 }), 600);
    }
  }
  _leave() {
    if (this.charged) this._endDive(true);
    if (this.bag && this.bag.length) this._bankBag();
    Clock.release('dive');
    this.photo && (this.photo.on = false);
    this.keys = {}; this.mouse.down = false; this.joy = null;
    this._hud(false);
  }

  /* ---------- population ---------- */
  _spawnAll() {
    const w = this.world, Z = w.Z;
    this.fish = []; this.big = []; this.schools = []; this.jellies = []; this.eels = [];
    const nFish = 12 + Math.round(w.W / 500);
    for (let i = 0; i < nFish; i++) this._spawnFish(true);
    // big & rare creatures (camera only)
    const pool = Z.photo.filter(id => this._inSeason(id)); // V4-Q
    const nBig = Math.min(pool.length, 3);
    for (let i = 0; i < nBig; i++) {
      const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      if (FISH_TYPES[id]?.rarity === 'legendary' && Math.random() > 0.35) continue; // 翻车鱼: a lucky sight
      this._spawnBig(id);
    }
    for (let i = 0; i < Z.schools; i++) this._spawnSchool(i);
    for (let i = 0; i < Z.jelly; i++) {
      const x = 700 + Math.random() * (w.W - 900), fl = w.floorAt(x);
      const y = 260 + Math.random() * Math.max(80, fl - 420);
      this.jellies.push({ x, y, by: y, r: 15 + Math.random() * 10, ph: Math.random() * 6, vx: (Math.random() - 0.5) * 14, hue: w.zone === 'deep' ? 190 + Math.random() * 90 : Math.random() < 0.5 ? 330 : 280, flash: 0 });
    }
    for (const l of w.lairs) this.eels.push({ lair: l, st: 'hide', t: 0, ext: 0.05, cd: 1 + Math.random() * 2, glint: Math.random() * 3, ax: 0, ay: 0, hit: false, f: null });
    this.pred = { st: Z.predator ? 'idle' : 'off', t: 0, next: 22 + Math.random() * 14, x: 0, y: 0, dir: 1, spotted: false };
  }
  /** V4-Q: the new species (61+) keep to their seasons / hours under water too (the classic dive lists stay as they were). */
  _inSeason(id) {
    if (id <= 60 || typeof fishAvailable !== 'function' || typeof fishSpawnContext !== 'function') return true;
    const c = fishSpawnContext(null); return fishAvailable(id, { season: c.season, timeOfDay: c.timeOfDay });
  }
  _pickNet() {
    let ids = this.world.Z.net.filter(id => FISH_TYPES[id] && this._inSeason(id));
    if (!ids.length) ids = this.world.Z.net.filter(id => FISH_TYPES[id]);
    const wt = id => ({ common: 3, uncommon: 1.4 }[FISH_TYPES[id].rarity] || 0.5);
    let r = Math.random() * ids.reduce((s, id) => s + wt(id), 0);
    for (const id of ids) { r -= wt(id); if (r <= 0) return id; }
    return ids[0];
  }
  _spawnFish(initial) {
    const w = this.world, id = this._pickNet(), def = FISH_TYPES[id];
    const f = new Fish(id, 'wild'); f.age = 0;
    f.birthScale = Math.random() < 0.06 ? 0.9 + Math.random() * 0.1 : 0.58 + Math.random() * 0.28;
    let x = 0, tries = 0;
    const view = this.W / (this.cam?.z || 1);
    do { x = 450 + Math.random() * (w.W - 650); tries++; } while (!initial && Math.abs(x - this.cam.x) < view * 0.65 && tries < 12);
    const fl = w.floorAt(x), deep = def.rarity === 'uncommon';
    const y0 = deep ? Math.min(fl - 120, 420) : 120, y1 = deep ? fl - 50 : Math.min(fl - 50, 950);
    const y = y0 + Math.random() * Math.max(30, y1 - y0);
    const dir = Math.random() < 0.5 ? -1 : 1;
    f.facing = f.targetFacing = dir; f.flipT = 1;
    this.fish.push({ f, x, y, vx: dir * 30, vy: 0, home: x, range: 260 + Math.random() * 380, sp: 32 + def.speed * 22, ph: Math.random() * 6, fy: y, flee: 0 });
  }
  _spawnBig(id) {
    const w = this.world, def = FISH_TYPES[id]; if (!def) return;
    const f = new Fish(id, 'wild'); f.age = 7200; f.birthScale = 1;
    const large = def.size.w >= 110 || def.rarity === 'legendary';
    const fl = x => w.floorAt(x);
    const x = 900 + Math.random() * (w.W - 1200), dir = Math.random() < 0.5 ? -1 : 1;
    const y = large ? 300 + Math.random() * Math.max(100, Math.min(fl(x), w.D) - 650) : fl(x) - 80 - Math.random() * 120;
    f.facing = f.targetFacing = dir; f.flipT = 1;
    this.big.push({ f, x, y, by: y, vx: dir, home: x, large, scale: large ? (def.size.w > 140 ? 1.25 : 1.5) : 0.85, sp: large ? 30 + def.speed * 18 : 14, ph: Math.random() * 6, range: large ? w.W : 220 });
  }
  _spawnSchool(i) {
    const w = this.world, x = 800 + (i + 0.3 + Math.random() * 0.4) * (w.W - 1200) / Math.max(1, w.Z.schools);
    const y = 220 + Math.random() * Math.max(60, Math.min(w.floorAt(x) - 200, 1100) - 220);
    const n = 12 + Math.floor(Math.random() * 8), m = [];
    for (let k = 0; k < n; k++) m.push({ ox: (Math.random() - 0.5) * 110, oy: (Math.random() - 0.5) * 50, x: x + (Math.random() - 0.5) * 100, y: y + (Math.random() - 0.5) * 40, vx: 0, vy: 0, ph: Math.random() * 6, s: 1.15 + Math.random() * 0.5 });
    this.schools.push({ x, y, vx: (Math.random() < 0.5 ? -1 : 1) * 40, home: x, m, scare: 0, col: w.Z.school });
  }
  _chestState() {
    const d = diveData(this.gs), day = Clock.state().day;
    for (const c of this.world.chests) {
      const od = d.opened[c.key];
      const again = c.kind === 'tin' ? Infinity : c.kind === 'clam' ? DIVE_LOOT.clamDays : DIVE_LOOT.chestDays;
      c.open = od != null && day - od < again ? 1 : 0; c.prog = 0; c.anim = c.open ? 1 : 0;
      if (c.kind === 'tin' && d.frags.includes(c.frag)) c.open = c.anim = 1;
    }
  }

  /* ---------- input ---------- */
  _bindInput() {
    const c = this.canvas;
    const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
    const KEY = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd' };
    const onKeyDown = e => {
      if (!this._isLive() || typing()) return;
      if (KEY[e.code]) { this.keys[KEY[e.code]] = true; e.preventDefault(); return; }
      if (this._paused()) return;
      if (e.repeat) return;
      if (e.code === 'KeyJ' || e.code === 'Space') { e.preventDefault(); this.useNet(); }
      else if (e.code === 'KeyE') { e.preventDefault(); this.interact?.(); }
      else if (e.code === 'KeyF') { e.preventDefault(); this.feedFish?.(); }
      else if (e.code === 'KeyK' || e.code === 'KeyC') { e.preventDefault(); this.toggleCamera(); }
      else if (e.code === 'Escape' && this.photo.on) { e.preventDefault(); this.toggleCamera(false); }
    };
    const onKeyUp = e => { if (KEY[e.code]) this.keys[KEY[e.code]] = false; };
    const pt = e => Viewport.toLogical(c, e.clientX, e.clientY);
    // a quick tap / click (short, barely moved) also interacts with what is under it (js/dive_pals.js tapAt)
    const tapEnd = (t0, x0, y0, x, y) => { if (performance.now() - t0 < 300 && Math.hypot(x - x0, y - y0) < 14 && this._isLive() && !this._paused()) this.tapAt?.(x, y); };
    const onMouseDown = e => { if (e.button !== 0 || !this._isLive()) return; const p = pt(e); this.mouse = { down: true, x: p.x, y: p.y, x0: p.x, y0: p.y, t0: performance.now() }; };
    const onMouseMove = e => { if (!this.mouse.down) return; const p = pt(e); this.mouse.x = p.x; this.mouse.y = p.y; };
    const onMouseUp = () => { const m = this.mouse; if (m.down) tapEnd(m.t0, m.x0, m.y0, m.x, m.y); m.down = false; };
    const onTouchStart = e => {
      if (!this._isLive()) return;
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (this.joy) break;
        const p = pt(t); this.joy = { id: t.identifier, ox: p.x, oy: p.y, x: p.x, y: p.y, t0: performance.now() };
      }
    };
    const onTouchMove = e => {
      if (!this.joy || !this._isLive()) return;
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === this.joy.id) { const p = pt(t); this.joy.x = p.x; this.joy.y = p.y; }
    };
    const onTouchEnd = e => { const j = this.joy; if (!j) return; for (const t of e.changedTouches) if (t.identifier === j.id) { this.joy = null; if (e.type === 'touchend') tapEnd(j.t0, j.ox, j.oy, j.x, j.y); } };
    const onBlur = () => { this.keys = {}; this.mouse.down = false; this.joy = null; };
    const np = { passive: false };
    this._listeners = [
      [window, 'keydown', onKeyDown, undefined], [window, 'keyup', onKeyUp, undefined], [window, 'blur', onBlur, undefined],
      [c, 'mousedown', onMouseDown, undefined], [window, 'mousemove', onMouseMove, undefined], [window, 'mouseup', onMouseUp, undefined],
      [c, 'touchstart', onTouchStart, np], [c, 'touchmove', onTouchMove, np], [c, 'touchend', onTouchEnd, np], [c, 'touchcancel', onTouchEnd, undefined],
    ];
    for (const [tgt, type, fn, opt] of this._listeners) tgt.addEventListener(type, fn, opt);
  }
  _catScreen() { const { cat, cam } = this; return { x: (cat.x - cam.x) * cam.z + this.W / 2, y: (cat.y - cam.y) * cam.z + this.H / 2 }; }
  _input() {
    let ix = (this.keys.r ? 1 : 0) - (this.keys.l ? 1 : 0), iy = (this.keys.d ? 1 : 0) - (this.keys.u ? 1 : 0);
    if (this.joy) {
      const R = 54, dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy, d = Math.hypot(dx, dy);
      if (d > 6) { const k = Math.min(1, d / R) / d; ix += dx * k; iy += dy * k; }
    }
    if (this.mouse.down) {
      const s = this._catScreen(), dx = this.mouse.x - s.x, dy = this.mouse.y - s.y, d = Math.hypot(dx, dy);
      if (d > 16) { const k = Math.min(1, (d - 16) / 110) / d; ix += dx * k; iy += dy * k; }
    }
    const L = Math.hypot(ix, iy); if (L > 1) { ix /= L; iy /= L; }
    return { x: ix, y: iy };
  }

  /* ---------- actions ---------- */
  useNet() {
    if (!this._isLive() || this.black || this._paused()) return false;
    if (this.netCd > 0) return false;
    this.netT = 0; this.netCd = DIVE_NET_CD; this.netHit = false;
    DiveSfx.net();
    this._btnPulse('net');
    return true;
  }
  toggleCamera(on) {
    if (!this._isLive() || this.black) return;
    this.photo.on = on == null ? !this.photo.on : !!on;
    this.photo.target = null; this.photo.focus = 0;
    this._btnPulse('cam');
    this._hudBtns();
  }

  /* ---------- dive lifecycle ---------- */
  _tryCharge() {
    const gs = this.gs, need = DIVE_COST.stamina;
    if ((gs.stamina ?? 0) < need) {
      if (this.t - (this._staminaNag || -9) > 3) { this._staminaNag = this.t; Game.notify(`体力不够潜水了（需要 ${need}），吃根能量棒或者回家休息吧`, 'warning'); }
      return false;
    }
    gs.stamina = Math.max(0, gs.stamina - need);
    UIManager._updateStaminaBar?.(gs); UIManager.updateHUD();
    const d = diveData(gs); d.dives++; this.stats.dives++;
    if (gs.today) gs.today.dives = (gs.today.dives || 0) + 1;
    this.charged = true; this._capNoted = false; this.underT = 0; // V6-N: cap line once per dive
    this.photosThisDive = new Set();
    this._palsCharge?.();
    this.o2Max = this.gear.o2; this.o2 = Math.max(this.o2, this.o2Max * 0.999);
    Clock.release('dive');
    Clock.advance(DIVE_COST.minutes); UIManager._updateEnvStrip?.();
    if (this._active) Clock.hold('dive');
    this._floater(`-${need} 体力 · +${DIVE_COST.minutes} 分钟`, this.cat.x, this.cat.y - 50, '#ffe3a3', 15, 1.8);
    this._splash(this.cat.x, 0, 12);
    DiveSfx.splash();
    return true;
  }
  _endDive(quiet) {
    if (!this.charged) return;
    this.charged = false; Clock.release('dive');
    const d = diveData(this.gs); d.best = Math.max(d.best, Math.round(this._maxDepth || 0));
    this._bankBag(quiet);
    if (!quiet) { DiveSfx.surface(); this._splash(this.cat.x, 0, 16); }
    Game._requestAutosave?.();
  }
  /** Net → basket through the fishing scene's bookkeeping. */
  _bankBag(quiet) {
    const gs = this.gs; if (!this.bag.length) return;
    let kept = 0, freed = 0;
    for (const f of this.bag) {
      const info = FishingScene.prototype._commitCatch.call({ gs, _fightGrade: 'dive' }, f);
      // V6-T: (stack fish removed — 鲤鱼 / 鳕鱼 go into the basket like every fish)
      if (gs.basket.length >= _FISHING_BASKET_CAP) { freed++; gs.stats.released = (gs.stats.released || 0) + 1; continue; }
      f.scene = 'basket'; f.age = 0; f.captured = false; f._rot = 0; f.x = 200; f.y = 200;
      gs.basket.push(f); kept++;
      if (info && info.isNew) setTimeout(() => Game.notify(`📖 图鉴新发现：${f.def.name}`, 'achievement'), 400);
    }
    this.bag = [];
    if (!quiet || kept) Game.notify(`网兜里的 ${kept} 条鱼放进了鱼篮${freed ? `（鱼篮满了，放生了 ${freed} 条）` : ''}`, kept ? 'success' : 'warning');
    if (kept) AudioManager.sfxCoin?.();
    UIManager.updateHUD(); Game._requestAutosave?.();
    this._hudNet();
  }
  _loseO2(n, x, y, why) {
    if (this.cat.inv > 0 || this.black) return false;
    this.o2 = Math.max(0, this.o2 - n);
    this.cat.inv = 1.3; this.cat.hurt = 1; this.flash = 0.55; this.shake = 0.3;
    this._startle(x, y, false);
    this._floater(`-${n} 氧气`, this.cat.x, this.cat.y - 40, '#ff8a6b', 18, 1.3);
    if (why) this._floater(why, this.cat.x, this.cat.y - 64, '#ffe3a3', 14, 1.6);
    const dx = this.cat.x - x, dy = this.cat.y - y, d = Math.hypot(dx, dy) || 1;
    this.cat.vx += dx / d * 260; this.cat.vy += dy / d * 260;
    return true;
  }
  _blackout() {
    if (this.black) return;
    if (this.ride) this.letGo?.(true);
    this.black = { t: 0, done: false };
    this.stats.blackouts++;
    this.photo.on = false; this._hudBtns();
    DiveSfx.blackout();
  }
  _blackoutRecover() {
    const gs = this.gs, lost = this.bag.length;
    for (const f of this.bag) this._dropFish(f, this.cat.x, this.cat.y);
    this.bag = [];
    this.charged = false; Clock.release('dive');
    gs.stamina = Math.max(0, (gs.stamina ?? 0) - DIVE_COST.blackoutStamina);
    UIManager._updateStaminaBar?.(gs); UIManager.updateHUD();
    const w = this.world;
    this.cat.x = w.boatX + 110; this.cat.y = 4; this.cat.vx = 0; this.cat.vy = 0;
    this.cam.x = this.cat.x; this.cam.y = 120;
    this.o2 = this.o2Max;
    this._hudNet();
    Game._requestAutosave?.();
    Story.say?.({ who: 'captain', text: `嘿！还好老船长一直盯着水面，一把把你捞上来了。${lost ? '网兜里的鱼趁乱溜走了……' : ''}氧气不够就早点上来，宝箱和照片都还在！`, ms: 5600 });
    Game.notify(`晕过去了……体力 -${DIVE_COST.blackoutStamina}${lost ? `，网里的 ${lost} 条鱼溜走了` : ''}`, 'warning');
  }
  _dropFish(f, x, y) {
    // the fish swims off again (it stays in this dive site)
    f.captured = false;
    this.fish.push({ f, x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30, vx: (Math.random() < 0.5 ? -1 : 1) * 200, vy: -40, home: x, range: 400, sp: 40 + f.def.speed * 22, ph: Math.random() * 6, fy: y, flee: 1.2 });
  }

  /* ---------- update ---------- */
  update(dt) {
    if (!this.world) return;
    this.t += dt;
    const w = this.world, cat = this.cat, gs = this.gs;
    if (this.black) { this._updateBlackout(dt); this._updateCreatures(dt, true); this._updateParticles(dt); return; }
    const inp = this._input();
    const photoSlow = this.photo.on ? 0.5 : 1;
    const surfaced = cat.y < DIVE_SURFACE_Y;
    let sp;
    if (this.ride && this._rideStep) { this._rideStep(dt, inp); sp = Math.hypot(cat.vx, cat.vy); } // holding on to a turtle / manta
    else {
      // swimming with gentle inertia
      cat.vx += inp.x * DIVE_ACCEL * photoSlow * dt; cat.vy += inp.y * DIVE_ACCEL * photoSlow * dt;
      const drag = Math.exp(-DIVE_DRAG * dt); cat.vx *= drag; cat.vy *= drag;
      if (!inp.y && !surfaced) cat.vy -= 10 * dt; // a little buoyancy
      const cur = w.currentAt(cat.x, cat.y); cat.vx += cur.vx * 2.2 * dt; cat.vy += cur.vy * 2.2 * dt;
      sp = Math.hypot(cat.vx, cat.vy); const maxSp = DIVE_SPEED * photoSlow + Math.hypot(cur.vx, cur.vy) * 0.7;
      if (sp > maxSp) { cat.vx *= maxSp / sp; cat.vy *= maxSp / sp; }
      cat.x += cat.vx * dt; cat.y += cat.vy * dt;
    }
    // bounds, floor, surface
    cat.x = Math.max(60, Math.min(w.W - 60, cat.x));
    const fl = w.floorAt(cat.x) - 24;
    if (cat.y > fl) { cat.y = fl; if (cat.vy > 0) cat.vy *= -0.15; if (Math.abs(cat.vx) > 40 && (cat.puffT -= dt) <= 0) { cat.puffT = 0.12; this._sandPuff(cat.x - cat.facing * 20, fl + 22, 3); } }
    else if (cat.y > fl - 26 && sp > 120 && (cat.puffT -= dt) <= 0) { cat.puffT = 0.2; this._sandPuff(cat.x - cat.facing * 24, w.floorAt(cat.x), 2); }
    const top = Math.max(w.waveY(cat.x, this.t) - 2, w.iceAt(cat.x) + 26);
    if (cat.y < top) { cat.y = top; if (cat.vy < 0) cat.vy = 0; }
    // depth limit by suit
    if (cat.y > this.gear.depth) {
      cat.vy -= (cat.y - this.gear.depth) * 7 * dt + 40 * dt;
      this._limitT = 0.6;
    }
    this._limitT = Math.max(0, this._limitT - dt);
    // facing / pitch / paddle
    if (Math.abs(cat.vx) > 25) cat.facing = cat.vx > 0 ? 1 : -1;
    const tp = Math.max(-0.75, Math.min(0.75, Math.atan2(cat.vy, Math.abs(cat.vx) + 60) * 0.9));
    cat.pitch += (tp - cat.pitch) * Math.min(1, dt * 6);
    cat.paddle += (Math.min(1, sp / DIVE_SPEED) - cat.paddle) * Math.min(1, dt * 5);
    cat.inv = Math.max(0, cat.inv - dt); cat.hurt = Math.max(0, cat.hurt - dt * 1.6);
    cat.hidden = surfaced || this.ride ? null : w.hiddenAt(cat.x, cat.y);
    if (cat.hidden !== cat._hidPrev) { if (cat.hidden && !cat._hidPrev) cat.hideT = 0; cat._hidPrev = cat.hidden; } // V4-Q: 「藏好了」 is a short cue
    cat.hideT = (cat.hideT || 0) + dt;
    this._animCat(dt, sp, inp, surfaced);
    this._maxDepth = Math.max(this._maxDepth || 0, cat.y / DIVE_M);
    // dive start / end
    if (!this.charged && cat.y > 62) {
      if (!this._tryCharge(true)) { cat.y = 60; cat.vy = Math.min(cat.vy, -90); } // V6-U2: true = a real swim-down (needs a filled air tank, js/v6u2_care.js)
    }
    if (this.charged && cat.y < DIVE_SURFACE_Y - 6) this._endDive(false);
    // oxygen
    if (this.charged && !surfaced) {
      this.underT += dt;
      this.o2 = Math.max(0, this.o2 - dt * (this.ride ? DIVE_RIDE_O2 : 1)); // riding a pal: slow, easy breathing
      if (this.o2 <= 0) { this._blackout(); return; }
      const frac = this.o2 / this.o2Max;
      if (frac < 0.25) {
        this.lowBeat -= dt;
        if (this.lowBeat <= 0) { this.lowBeat = 0.45 + frac * 2.4; DiveSfx.heartbeat(); }
      }
    } else if (surfaced && this.o2 < this.o2Max) {
      const was = this.o2; this.o2 = Math.min(this.o2Max, this.o2 + this.o2Max * 0.9 * dt);
      if (was < this.o2Max && this.o2 >= this.o2Max) DiveSfx.refill();
    }
    // exhale: a burst of bubbles from the snorkel tip / regulator / helmet valve; holding the breath when oxygen is low
    if (!surfaced && (cat.bubbleT -= dt) <= 0) {
      const hold = this._holdingBreath();
      cat.bubbleT = hold ? 3.6 + Math.random() * 2 : (cat.dash > 0.5 ? 1.1 : 2) + Math.random() * 1.1;
      const m = this._mouth(); const n = hold ? 1 : 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.particles.push({ k: 'bub', x: m.x, y: m.y, vx: cat.facing * 10 + (Math.random() - 0.5) * 10, vy: -30 - Math.random() * 30, r: 1.6 + Math.random() * 2.6, life: 4, max: 4, ph: Math.random() * 6, d: i * 0.08 });
      if (Math.random() < (hold ? 1 : 0.45)) DiveSfx.bubble(hold ? 0.4 : 0.6);
      else if (Math.random() < 0.5) { DiveSfx.pop(0.25); DiveSfx.pop(0.42); }
    }
    // net
    this.netCd = Math.max(0, this.netCd - dt);
    if (this.netT >= 0) {
      this.netT += dt;
      if (!this.netHit && this.netT > DIVE_NET_TIME * 0.4) { this.netHit = true; this._netResolve(); }
      if (this.netT > DIVE_NET_TIME) this.netT = -1;
    }
    for (const v of w.vents) if (Math.abs(v.x - cat.x) < 1400 && Math.random() < dt * 6) // the vent breathes warm bubbles
      this.particles.push({ k: 'bub', x: v.x + (Math.random() - 0.5) * 14, y: v.y - 120, vx: (Math.random() - 0.5) * 12, vy: -40 - Math.random() * 40, r: 1.5 + Math.random() * 3.5, life: 5, max: 5, ph: Math.random() * 6, d: 0 });
    this._palsUpdate?.(dt); // v3: friends, food, turtle / manta
    this._updateCreatures(dt, false);
    this._updatePhoto(dt);
    this._updateChests(dt);
    this._updateParticles(dt);
    this._updateCamera(dt);
    this.flash = Math.max(0, this.flash - dt * 1.6); this.shutter = Math.max(0, this.shutter - dt * 3); this.shake = Math.max(0, this.shake - dt);
    if (this._warnT > 0) this._warnT -= dt;
  }
  _mouth() {
    const c = this.cat, a = c.pitch * c.facing;
    const b = Cat.swimBreath ? Cat.swimBreath(this._gearLook?.()) : { x: 30, y: 4 }, ck = Cat.GAME_K || 1, ox = b.x * ck * c.facing, oy = b.y * ck; // V4-R: 1.4× cat
    return { x: c.x + ox * Math.cos(a) - oy * Math.sin(a), y: c.y + ox * Math.sin(a) + oy * Math.cos(a) };
  }
  _holdingBreath() { return this.charged && this.o2 / this.o2Max < 0.3 && !this.ride; }
  /** v3: gait (idle float → cruise → dash), animated turn-around, bank, tail lag, flow, act / expression timers, paddle sounds. */
  _animCat(dt, sp, inp, surfaced) {
    const c = this.cat, spN = Math.min(1.3, sp / DIVE_SPEED), k = Math.min(1, dt * 6);
    const riding = !!this.ride;
    c.swimPh += dt * (riding ? 1.4 : 2.2 + 9 * Math.min(1, spN));
    // sprinting = holding full speed for a moment: paws tuck in, body streamlines (short swims keep paddling)
    c.fullT = !riding && !this.photo.on && spN > 0.86 && Math.hypot(inp.x, inp.y) > 0.8 ? (c.fullT || 0) + dt : 0;
    const wantDash = c.fullT > 1.1 ? 1 : riding ? 0.7 : 0;
    c.dash += (wantDash - c.dash) * Math.min(1, dt * (wantDash > c.dash ? 3 : 5));
    // turning around: faceX sweeps through 0 instead of snapping (Cat.draw squashes the drawing)
    const df = c.facing - c.faceX; c.faceX += Math.sign(df) * Math.min(Math.abs(df), dt * 7);
    const pr = dt > 0 ? (c.pitch - c._pp) / dt : 0; c._pp = c.pitch;
    c.bank += (Math.max(-1, Math.min(1, pr * 0.35)) - c.bank) * k;
    c.tailLag += ((Math.max(-1, Math.min(1, -pr * 0.5)) + (1 - Math.abs(c.faceX)) * 0.9) - c.tailLag) * Math.min(1, dt * 5);
    c.flow += (Math.min(1.4, spN * 1.05 + c.dash * 0.3 + (riding ? 0.4 : 0)) - c.flow) * k;
    c.idleT = sp < 25 && !riding && !surfaced ? c.idleT + dt : 0;
    c.startT = Math.max(0, c.startT - dt);
    if (c.act && c.act.dur !== Infinity) { c.act.t += dt; if (c.act.t >= c.act.dur) c.act = null; }
    if (c.expr && (c.expr.t -= dt) <= 0) c.expr = null;
    c.hideK += ((c.hidden && !c.act ? 1 : 0) - c.hideK) * Math.min(1, dt * 4); // (a hug / pose shows through the cover)
    // a soft swish on each stroke while really swimming
    const st = Math.floor(c.swimPh / Math.PI);
    if (st !== c._stroke) { c._stroke = st; if (!surfaced && !riding && spN > 0.25 && this.charged) DiveSfx.paddle?.(Math.min(1, spN)); }
    this._lookAround(dt);
  }
  /** Head turns toward the nearest interesting creature; a new species makes the cat curious (? bubble). */
  _lookAround(dt) {
    const c = this.cat; let best = null, bd = 260, isNew = false;
    const seen = this._curSeen || (this._curSeen = {}); // each new species is stared at for a few seconds, not forever
    const consider = (x, y, type, big) => {
      const d = Math.hypot(x - c.x, y - c.y) - (big ? 80 : 0); if (d >= bd) return;
      bd = d; best = { x, y, type }; isNew = !this.gs.collection[type] && (seen[type] || 0) < 3.5;
    };
    for (const o of this.fish) consider(o.x, o.y, o.f.type, false);
    for (const b of this.big) consider(b.x, b.y, b.f.type, true);
    if (this.pal) { const d = Math.hypot(this.pal.x - c.x, this.pal.y - c.y) - 60; if (d < bd) { bd = d; best = { x: this.pal.x, y: this.pal.y }; isNew = false; } }
    let lx = 3, ly = 0;
    if (best) {
      const fx = (best.x - c.x) * c.facing, fy = best.y - c.y;
      lx = fx < -20 ? 0.6 : Math.max(2, Math.min(5.8, 3 + fx / 70));
      ly = Math.max(-1, Math.min(1, fy / 140));
    } else if (c.idleT > 1.5) { lx = 3 + Math.sin(this.t * 0.7) * 2.4; ly = Math.sin(this.t * 0.45) * 0.4; } // idle: look around
    const k = Math.min(1, dt * 4); c.lookX += (lx - c.lookX) * k; c.lookY += (ly - c.lookY) * k;
    c.curious = !!(best && isNew && this.charged && c.dash < 0.5);
    if (c.curious) seen[best.type] = (seen[best.type] || 0) + dt;
  }
  /** Startled (eel / predator / sting): wide eyes, fur puff, a quick backpedal away from the source. */
  _startle(x, y, push = true, kick = 150) {
    const c = this.cat; if (this.black) return;
    const fresh = c.startT <= 0.2;
    c.startT = 1.1;
    if (push && !this.ride && fresh) { const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy) || 1; c.vx += dx / d * kick; c.vy += dy / d * kick * 0.6; }
    if (fresh && this.t - (this._startleSfx || -9) > 1.2) { this._startleSfx = this.t; DiveSfx.startle?.(); }
  }
  _updateCamera(dt) {
    const { cam, cat, world: w } = this;
    cam.z = Math.max(0.8, Math.min(1.55, Math.sqrt(this.W * this.H) / 680));
    const vw = this.W / cam.z, vh = this.H / cam.z;
    const tx = cat.x + cat.vx * 0.35, ty = cat.y + cat.vy * 0.25 + (cat.y < 120 ? vh * 0.12 : 0);
    const k = 1 - Math.exp(-3.5 * dt);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    cam.x = Math.max(vw / 2, Math.min(w.W - vw / 2, cam.x));
    cam.y = Math.max(-vh * 0.32, Math.min(w.D + 140 - vh / 2, cam.y));
  }

  /* ---------- creatures ---------- */
  _updateCreatures(dt, calm) {
    const w = this.world, cat = this.cat, csp = Math.hypot(cat.vx, cat.vy), t = this.t;
    // nettable fish: wander, scatter when you rush them
    for (const o of this.fish) {
      const dx = o.x - cat.x, dy = o.y - cat.y, d = Math.hypot(dx, dy);
      const fear = calm ? 0 : this.photo.on ? 55 : csp > 150 ? 150 : csp > 70 ? 95 : 62;
      if (d < fear && !cat.hidden && !o.friend && !(this.feed && this.feed.t > 0 && csp < 150 && !calm)) { o.flee = 1.1; o.fx = dx / (d || 1); o.fyv = dy / (d || 1); }
      o.ph += dt;
      let tvx, tvy;
      if (o.flee > 0) { o.flee -= dt; tvx = (o.fx || 1) * o.sp * 3.2; tvy = (o.fyv || 0) * o.sp * 2; o.home = o.x; }
      else {
        if (Math.abs(o.x - o.home) > o.range && Math.sign(o.vx) === Math.sign(o.x - o.home)) o.vx = -o.vx;
        tvx = Math.sign(o.vx || 1) * o.sp; tvy = (o.fy - o.y) * 0.6 + Math.sin(o.ph * 0.8) * 10;
      }
      const ov = this._palSteer ? this._palSteer(o, dt, calm) : null; // v3: friendship trail / food
      if (ov) { tvx = ov.x; tvy = ov.y; o.flee = 0; }
      const cur = w.currentAt(o.x, o.y);
      o.vx += (tvx - o.vx) * Math.min(1, dt * 3); o.vy += (tvy - o.vy) * Math.min(1, dt * 3);
      o.x += (o.vx + cur.vx * 0.5) * dt; o.y += (o.vy + cur.vy * 0.5) * dt;
      if (o.x < 140 || o.x > w.W - 140) { o.vx = -o.vx; o.x = Math.max(140, Math.min(w.W - 140, o.x)); }
      const fl = w.floorAt(o.x) - 34; if (o.y > fl) { o.y = fl; o.fy = Math.min(o.fy, fl - 20); }
      if (o.y < 70) { o.y = 70; o.fy = Math.max(o.fy, 140); }
      o.f.targetFacing = o.vx >= 0 ? 1 : -1;
      o.f.vx = Math.abs(o.vx) / 60;
    }
    const want = 12 + Math.round(w.W / 500);
    if (this.fish.length < want && Math.random() < dt * 0.4) this._spawnFish(false);
    // big creatures cruise the whole site; rare ones hover near the reef
    for (const b of this.big) {
      b.ph += dt;
      if (b.large) {
        b.x += b.vx * b.sp * dt; b.y = b.by + Math.sin(b.ph * 0.35) * 30;
        if (b.x < 300 || b.x > w.W - 300) { b.vx = -b.vx; b.x = Math.max(300, Math.min(w.W - 300, b.x)); }
        const fl = w.floorAt(b.x) - 90; if (b.y > fl) b.by -= 30 * dt;
      } else {
        if (Math.abs(b.x - b.home) > b.range) b.vx = Math.sign(b.home - b.x);
        b.x += b.vx * b.sp * dt; b.y = b.by + Math.sin(b.ph * 0.7) * 8;
      }
      b.f.targetFacing = b.vx >= 0 ? 1 : -1; b.f.vx = b.sp / 90;
    }
    // schools
    for (const s of this.schools) {
      const d = Math.hypot(s.x - cat.x, s.y - cat.y);
      const fd = this.feed && this.feed.t > 0 ? this.feed : null;
      if (!calm && d < 190 && !cat.hidden && !(fd && csp < 150)) s.scare = 1.4;
      if (fd && Math.hypot(s.x - fd.x, s.y - fd.y) < 800) { const kk = Math.min(1, dt * 0.8); s.x += (fd.x - s.x) * kk; s.y += (fd.y + 20 - s.y) * kk; }
      s.scare = Math.max(0, s.scare - dt);
      s.x += s.vx * dt;
      if (Math.abs(s.x - s.home) > 520) s.vx = -Math.sign(s.x - s.home) * Math.abs(s.vx);
      s.y += Math.sin(t * 0.4 + s.home) * 8 * dt;
      for (const m of s.m) {
        m.ph += dt;
        let tx = s.x + m.ox + Math.sin(m.ph * 0.9) * 8, ty = s.y + m.oy + Math.cos(m.ph * 0.7) * 5;
        let ax = (tx - m.x) * 2.2, ay = (ty - m.y) * 2.2;
        if (s.scare > 0) { const dx = m.x - cat.x, dy = m.y - cat.y, dd = Math.hypot(dx, dy) || 1; if (dd < 260) { ax += dx / dd * 900 * s.scare; ay += dy / dd * 900 * s.scare; } }
        m.vx += ax * dt; m.vy += ay * dt; const dm = Math.exp(-2.6 * dt); m.vx *= dm; m.vy *= dm;
        m.x += m.vx * dt; m.y += m.vy * dt;
        const fl = w.floorAt(m.x) - 16; if (m.y > fl) m.y = fl; if (m.y < 40) m.y = 40;
      }
    }
    // jellyfish: pulse-and-drift; touching stings
    for (const j of this.jellies) {
      j.ph += dt; const pulse = Math.max(0, Math.sin(j.ph * 1.6));
      j.by += -pulse * 14 * dt + 5 * dt; j.y = j.by;
      j.x += (j.vx + w.currentAt(j.x, j.y).vx * 0.6) * dt;
      const fl = w.floorAt(j.x) - 90; if (j.by > fl) j.by = fl; if (j.by < 180) j.by = 180;
      if (j.x < 400 || j.x > w.W - 200) j.vx = -j.vx;
      j.flash = Math.max(0, j.flash - dt * 2);
      if (!calm && this.charged) {
        const dx = cat.x - j.x, dy = cat.y - (j.y + j.r * 0.6);
        if (Math.abs(dx) < j.r + 70 && Math.abs(dy) < j.r + 80 && cat.startT < 0.3) cat.startT = 0.5;
        if (Math.abs(dx) < j.r + 22 && dy > -j.r - 14 && dy < j.r * 2.6) {
          if (this._loseO2(DIVE_JELLY_O2, j.x, j.y, '被水母蛰了！')) { j.flash = 1; this.flashCol = '255,170,220'; this.stats.stings++; DiveSfx.sting(); }
        }
      }
    }
    // eels: glint → telegraph → lunge → retract
    for (const e of this.eels) this._updateEel(e, dt, calm);
    this._updatePredator(dt, calm);
  }
  _eelHead(e) {
    const l = e.lair, len = 150 * e.ext;
    const a = e.st === 'lunge' || e.st === 'out' || e.st === 'back' ? e.aim : (l.dir > 0 ? -0.15 : Math.PI + 0.15);
    return { x: l.x + Math.cos(a) * len, y: l.y + Math.sin(a) * len, a };
  }
  _updateEel(e, dt, calm) {
    const cat = this.cat, l = e.lair;
    e.t += dt; e.cd = Math.max(0, e.cd - dt); e.glint -= dt;
    const dx = cat.x - l.x, dy = cat.y - l.y, d = Math.hypot(dx, dy);
    const facingOk = dx * l.dir > -60;
    switch (e.st) {
      case 'hide':
        e.ext += (0.12 + Math.sin(e.t * 0.8) * 0.04 - e.ext) * Math.min(1, dt * 3);
        if (e.glint <= 0) e.glint = 2.2 + Math.random() * 2;
        if (!calm && this.charged && e.cd <= 0 && d < 250 && facingOk && !cat.hidden) { e.st = 'warn'; e.t = 0; e.aim = Math.atan2(dy, dx); DiveSfx.eelWarn(); this._startle(l.x, l.y, true, 70); }
        break;
      case 'warn': // 0.9 s telegraph: eyes glint, head pokes out and trembles
        e.ext += (0.3 - e.ext) * Math.min(1, dt * 6);
        e.aim = Math.atan2(dy, dx) * 0.3 + e.aim * 0.7; // tracks a little, then commits
        if (e.t > 0.9) { e.st = 'lunge'; e.t = 0; e.hit = false; e.tx = cat.x; e.ty = cat.y; e.aim = Math.atan2(cat.y - l.y, cat.x - l.x); }
        break;
      case 'lunge':
        e.ext = Math.min(1, e.ext + dt / 0.2);
        if (e.ext >= 1) { e.st = 'out'; e.t = 0; }
        break;
      case 'out': if (e.t > 0.35) { e.st = 'back'; e.t = 0; } break;
      case 'back':
        e.ext = Math.max(0.1, e.ext - dt * 1.1);
        if (e.ext <= 0.11) { e.st = 'hide'; e.t = 0; e.cd = 2.6; }
        break;
      case 'scared':
        e.ext = Math.max(0, e.ext - dt * 3);
        if (e.t > 6) { e.st = 'hide'; e.t = 0; e.cd = 1.5; }
        break;
    }
    if ((e.st === 'lunge' || e.st === 'out') && !e.hit && !calm) {
      const h = this._eelHead(e);
      if (Math.hypot(h.x - cat.x, h.y - cat.y) < 40) { e.hit = true; // V4-R: 1.4× cat body
 if (this._loseO2(DIVE_EEL_O2, h.x, h.y, '海鳗突袭！')) { this.flashCol = '255,200,150'; DiveSfx.hurt(); } }
    }
  }
  scareEel(e) {
    e.st = 'scared'; e.t = 0;
    const h = this._eelHead(e);
    this._floater('吓跑了！', h.x, h.y - 30, '#a8e0e3', 16, 1.3);
    for (let i = 0; i < 10; i++) this.particles.push({ k: 'bub', x: h.x, y: h.y, vx: (Math.random() - 0.5) * 80, vy: -20 - Math.random() * 60, r: 1.5 + Math.random() * 2.5, life: 2, max: 2, ph: Math.random() * 6, d: 0 });
    DiveSfx.eelScare();
  }
  _updatePredator(dt, calm) {
    const p = this.pred, cat = this.cat, w = this.world; if (p.st === 'off') return;
    p.t += dt;
    const vw = this.W / this.cam.z;
    switch (p.st) {
      case 'idle':
        if (!calm && this.charged && cat.y > 420) p.next -= dt;
        if (p.next <= 0) {
          p.st = 'warn'; p.t = 0; p.dir = Math.random() < 0.5 ? 1 : -1; p.spotted = false;
          this._warn('有个巨大的影子靠近了……快躲进海草或岩石后面！', 4);
          DiveSfx.rumble();
          p.lost = false;
          if (!cat.hidden) this._startle(cat.x - p.dir * 300, cat.y, true);
        }
        break;
      case 'warn':
        if (p.t > 4) {
          p.st = 'pass'; p.t = 0;
          p.y = Math.max(260, Math.min(w.D - 220, cat.y + (Math.random() - 0.5) * 120));
          p.x = this.cam.x - p.dir * (vw / 2 + 700);
          p.sp = 210;
        }
        break;
      case 'pass': {
        p.x += p.dir * p.sp * dt;
        p.y += Math.sin(p.t * 0.6) * 10 * dt;
        const hx = p.x + p.dir * 330, hy = p.y;
        if (!p.spotted && !calm && this.charged) {
          const dx = cat.x - hx, dy = cat.y - hy;
          const seen = !cat.hidden && Math.abs(dy) < 300 && dx * p.dir > -380 && dx * p.dir < 520;
          if (seen) this._predatorSpot();
          else if (cat.hidden && !p.lost && Math.abs(dy) < 340 && dx * p.dir > -420 && dx * p.dir < 560) { // it sniffs around, then loses interest
            p.lost = true; this.stats.hidPred = (this.stats.hidPred || 0) + 1;
            this._floater('它没发现你～', cat.x, cat.y - 70, '#a8e0e3', 16, 2);
            DiveSfx.hideSafe?.(); GameBus.emit('dive:hid', 'predator');
          }
        }
        if (p.lost) { p.y += Math.sign(p.y - cat.y || 1) * 50 * dt; p.sp = Math.min(300, p.sp + 40 * dt); } // veers away
        if ((p.dir > 0 && p.x - 700 > this.cam.x + vw / 2) || (p.dir < 0 && p.x + 700 < this.cam.x - vw / 2)) { p.st = 'idle'; p.next = 30 + Math.random() * 20; }
        break;
      }
    }
  }
  _predatorSpot() {
    const p = this.pred; p.spotted = true; p.sp = 420; p.eye = 1;
    DiveSfx.roar(); this.shake = 0.6;
    this._startle(p.x + p.dir * 330, p.y, false);
    const lostFish = this.bag.length;
    for (const f of this.bag) this._dropFish(f, this.cat.x, this.cat.y);
    this.bag = []; this._hudNet();
    this.cat.inv = 0;
    this._loseO2(DIVE_PREDATOR_O2, p.x + p.dir * 330, p.y, lostFish ? `被发现了！网里的鱼吓跑了` : '被发现了！');
    this.flashCol = '120,140,170';
  }
  _netResolve() {
    const cat = this.cat, dir = { x: cat.facing * Math.cos(cat.pitch), y: Math.sin(cat.pitch) };
    const hit = (x, y, reach) => {
      const dx = x - cat.x, dy = y - cat.y, d = Math.hypot(dx, dy);
      if (d > reach) return false;
      const dot = (dx * dir.x + dy * dir.y) / (d || 1);
      return d < 30 || dot > Math.cos(DIVE_NET_ARC * 0.62);
    };
    // eels: startle
    for (const e of this.eels) if (e.st !== 'scared' && e.st !== 'hide') { const h = this._eelHead(e); if (hit(h.x, h.y, DIVE_NET_REACH + 30)) this.scareEel(e); }
    let caught = 0, full = false, rare = null;
    for (let i = this.fish.length - 1; i >= 0; i--) {
      const o = this.fish[i]; if (o.friend || !hit(o.x, o.y, DIVE_NET_REACH)) continue; // friends are never netted
      if (this.bag.length >= this.gear.net) { full = true; continue; }
      this.fish.splice(i, 1); o.f.captured = true;
      this.bag.push(o.f); caught++; this.stats.netted++;
      const col = DIVE_RARITY_COL[o.f.def.rarity] || '#fff';
      this._floater(`+ ${o.f.def.name}`, o.x, o.y - 26, col, 17, 1.5, true);
      this._sparkle(o.x, o.y, 12, o.f.def.rarity === 'common' ? '#ffe3a3' : col);
    }
    for (const b of this.big) if (hit(b.x, b.y, DIVE_NET_REACH + 20)) rare = b;
    if (caught) { DiveSfx.netCatch(); this._hudNet(); this.shake = 0.12; cat.expr = { k: 'happy', t: 1.5 }; }
    else if (full) { DiveSfx.netFull(); this._floater('网兜满了！浮上去倒进鱼篮', cat.x, cat.y - 50, '#ffe3a3', 15, 1.8); }
    else if (rare) this._floater(rare.large ? '太大了，网不住！拍张照吧' : '太稀有了，用相机记录它吧', cat.x, cat.y - 50, '#a8e0e3', 15, 1.8);
  }

  /* ---------- camera / photos ---------- */
  _photoFrame() {
    const s = this._catScreen(), W = this.W, H = this.H;
    const fw = Math.min(W * 0.46, 380), fh = Math.min(fw * 0.72, H * 0.5);
    let cx = s.x + this.cat.facing * Math.min(W * 0.2, 210), cy = s.y - 10;
    cx = Math.max(fw / 2 + 8, Math.min(W - fw / 2 - 8, cx)); cy = Math.max(fh / 2 + 8, Math.min(H - fh / 2 - 8, cy));
    return { x: cx - fw / 2, y: cy - fh / 2, w: fw, h: fh, cx, cy };
  }
  _photoTargets() {
    const out = [];
    for (const o of this.fish) out.push({ o, x: o.x, y: o.y, f: o.f });
    for (const b of this.big) out.push({ o: b, x: b.x, y: b.y, f: b.f, big: true });
    if (this.pal && this.pal.f) out.push({ o: this.pal, x: this.pal.x, y: this.pal.y, f: this.pal.f, big: true }); // v3: the manta you can ride
    for (const e of this.eels) if (e.ext > 0.3) { const h = this._eelHead(e); if (!e.f) { e.f = new Fish(10, 'wild'); e.f.age = 7200; e.f.birthScale = 1; } out.push({ o: e, x: h.x, y: h.y, f: e.f, eel: true }); }
    return out;
  }
  _updatePhoto(dt) {
    const P = this.photo; P.cd = Math.max(0, P.cd - dt);
    if (!P.on) { P.target = null; P.focus = 0; return; }
    const fr = this._photoFrame(), z = this.cam.z, W = this.W, H = this.H, cam = this.cam;
    let best = null, bd = 1e9;
    for (const c of this._photoTargets()) {
      const sx = (c.x - cam.x) * z + W / 2, sy = (c.y - cam.y) * z + H / 2;
      if (sx < fr.x || sx > fr.x + fr.w || sy < fr.y || sy > fr.y + fr.h) continue;
      if ((P.last[c.f.id] || -9) > this.t - 3) continue;
      const d = Math.hypot(sx - fr.cx, sy - fr.cy) - (c.big ? 60 : 0);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best || !P.target || best.o !== P.target.o) { P.target = best; P.focus = 0; P._tick = 0; return; }
    P.target = best;
    if (P.cd > 0) return;
    P.focus += dt;
    P._tick = (P._tick || 0) - dt; if (P._tick <= 0) { P._tick = 0.25; DiveSfx.focus(); }
    if (P.focus >= DIVE_FOCUS_TIME) this._snap(best);
  }
  _snap(c) {
    const P = this.photo, gs = this.gs, d = diveData(gs);
    const type = c.f.type, def = FISH_TYPES[type]; if (!def) return;
    const variant = (c.f && c.f.colorVariant) || 'normal';
    P.focus = 0; P.cd = 0.8; P.last[c.f.id] = this.t;
    this.shutter = 1; DiveSfx.shutter(); this.stats.photos++;
    const firstEver = !d.photos[type] && !gs.collection[type];
    d.photos[type] = (d.photos[type] || 0) + 1;
    let isNew = false;
    if (!gs.collectionVariants[`${type}_${variant}`]) {
      isNew = !gs.collection[type];
      const pearls = gs.addCollection(type, variant);
      if (pearls > 0) { gs.pearls = (gs.pearls || 0) + pearls; Game.notify(`✨ 图鉴完成！+${pearls}🐚`, 'achievement'); }
    }
    let pts = 0;
    if (!this.photosThisDive.has(type)) { this.photosThisDive.add(type); pts = typeof V7G !== 'undefined' ? V7G.photoScore(firstEver) : (firstEver ? 25 : 5); } // V7-G: 8 / 2
    if (pts) Game._addScore?.(pts);
    if (isNew) { DiveSfx.newSpecies(); Game.notify(`📷 新图鉴（照片）：${def.name}！探索分 +${pts}`, 'achievement'); }
    this._floater(`📷 ${def.name}${pts ? `  探索 +${pts}` : ''}`, c.x, c.y - 40, isNew ? '#ffcf5a' : '#eaf6f7', 17, 1.8, true);
    // the cat strikes a pose for the shot (and looks proud after a great one); the polaroid shows the selfie
    const kind = Math.random() < 0.5 ? 'peace' : 'thumb';
    this.cat.act = { k: 'pose', t: 0, dur: 1.5, kind };
    if (isNew || c.big || (def.rarity && def.rarity !== 'common')) this.cat.expr = { k: 'proud', t: 3.4 };
    DiveSfx.pose?.();
    this._showPhoto(c, def, isNew, kind);
    UIManager.updateHUD(); Game._requestAutosave?.();
    GameBus.emit('dive:photo', type, isNew);
  }

  /* ---------- treasure ---------- */
  _updateChests(dt) {
    const cat = this.cat; this._grabChest = null;
    for (const c of this.world.chests) {
      if (c.open) { c.anim = Math.min(1, c.anim + dt * 2.2); continue; }
      const near = Math.hypot(cat.x - c.x, cat.y - (c.y - 20)) < (c.kind === 'clam' ? 50 : 60) * (Cat.GAME_K || 1); // V4-R: bigger cat, longer reach
      if (near && this.charged) {
        this._grabChest = c;
        c.prog += dt / 0.55;
        if (c.prog >= 1 && c.kind !== 'tin' && diveTreasureLeft(this.gs) <= 0) { c.prog = 0; this._treasureCapped(c); continue; } // V6-N: today's treasure is used up
        if (c.prog >= 1) this._openChest(c);
      } else c.prog = Math.max(0, c.prog - dt * 2);
    }
  }
  /** V6-N: the chest / clam stays shut — today's treasure coins are used up (one friendly line per dive, a nudge per chest). */
  _treasureCapped(c) {
    const now = this.t || 0;
    if (c._capT != null && now - c._capT < 2.5) return; c._capT = now;
    this._floater('宝箱都翻遍啦，明天再来', c.x, c.y - 56, '#ffe3a3', 15, 2.4, true);
    if (!this._capNoted) { this._capNoted = true; Game.notify?.('今天的宝箱都被你翻遍啦，明天再来（每天的宝藏金币有上限）', 'info'); GameBus.emit('dive:treasure-cap'); }
  }
  _openChest(c) {
    const gs = this.gs, d = diveData(gs), day = Clock.state().day, inv = gs.inventory || (gs.inventory = {});
    if (c.kind !== 'tin' && diveTreasureLeft(gs) <= 0) { this._treasureCapped?.(c); return false; } // V6-N: daily treasure cap (also guards direct calls)
    c.open = 1; c.anim = 0; c.prog = 0; d.opened[c.key] = day; this.stats.chests++;
    this.cat.act = { k: 'hug', t: 0, dur: 1.9, item: c.kind }; this.cat.expr = { k: 'happy', t: 1.9 }; this.cat.vy = -150; this.cat.vx *= 0.3; DiveSfx.hug?.(); // grab-and-hug
    const depthK = 1 + c.y / DIVE_LOOT.chestDepth, zi = Math.max(0, FISHING_ZONES.findIndex(z => z.id === this.world.zone));
    const loot = [];
    if (c.kind === 'tin') {
      loot.push({ coins: 30 });
    } else if (c.kind === 'clam') {
      if (Math.random() < 0.38) loot.push({ pearls: 1 }); else loot.push({ coins: Math.round((8 + Math.random() * 18) * depthK) });
    } else {
      loot.push({ coins: Math.round((DIVE_LOOT.coinMin + Math.random() * (DIVE_LOOT.coinMax - DIVE_LOOT.coinMin)) * depthK * (1 + zi * DIVE_LOOT.chestZone)) }); // V6-N: was 25–70 (coinMin–coinMax)
      const r = Math.random();
      if (r < 0.2) loot.push({ pearls: 1 + (Math.random() < 0.25 ? 1 : 0) });
      else if (r < 0.36) {
        const decos = SHOP_ITEMS.filter(i => i.category === 'tank' && /^deco_/.test(i.id) && (inv[i.id] || 0) < i.maxOwn);
        if (decos.length) loot.push({ item: decos[Math.floor(Math.random() * decos.length)] });
      } else if (r < 0.43 && !(inv.glow_bait > 0)) loot.push({ item: SHOP_ITEMS.find(i => i.id === 'glow_bait') });
      else if (r < 0.55 && (inv.lucky_bait || 0) < 3) loot.push({ item: SHOP_ITEMS.find(i => i.id === 'lucky_bait') });
      else if (r < 0.68) loot.push({ item: SHOP_ITEMS.find(i => i.id === 'energy_bar') });
    }
    let y = c.y - 50;
    if (c.kind !== 'tin') for (const L of loot) if (L.coins) { L.coins = Math.min(L.coins, diveTreasureLeft(gs)); diveTreasureAdd(gs, L.coins); } // V6-N: today's cap
    for (const L of loot) {
      if (L.coins) { gs.coins += L.coins; this._floater(`+${L.coins} 金币`, c.x, y, '#ffb86b', 18, 1.8, true); }
      if (L.pearls) { gs.pearls = (gs.pearls || 0) + L.pearls; this._floater(`+${L.pearls} 珍珠`, c.x, y, '#f4e8ff', 18, 1.8, true); }
      if (L.item) { inv[L.item.id] = (inv[L.item.id] || 0) + 1; this._floater(`得到 ${L.item.name}！`, c.x, y, '#a8e0e3', 17, 2.2, true); Game.notify(`宝箱里有：${L.item.name}`, 'success'); }
      y -= 24;
    }
    this._sparkle(c.x, c.y - 16, c.kind === 'clam' ? 14 : 26, c.kind === 'clam' ? '#f6eaff' : '#ffd27a');
    this._sandPuff(c.x, c.y, 6);
    DiveSfx.chestOpen(); setTimeout(() => DiveSfx.sparkle(), 220);
    UIManager.updateHUD(); Game._requestAutosave?.();
    if (c.kind === 'tin') this._foundFragment(c.frag);
  }
  _foundFragment(id) {
    const gs = this.gs, d = diveData(gs);
    const frag = DIVE_DIARY.find(x => x.id === id); if (!frag || d.frags.includes(id)) return;
    d.frags.push(id);
    DiveSfx.diary();
    Game._autosave?.();
    GameBus.emit('dive:fragment', id);
    const n = d.frags.length;
    setTimeout(() => {
      if (!Game.state) return;
      const card = UIManager.p5Modal(`
        <div class="lt-paper dv-frag"><div class="dv-frag-kicker">${icon('diary', 16)}外公的日记 · 找到第 ${n} / ${DIVE_DIARY.length} 页</div>
          <h3 class="dv-frag-title">${_esc(frag.title)}</h3><p>${_esc(frag.body)}</p><p class="lt-sign">—— 外公</p></div>
        <div class="p5c-actions"><button class="btn dv-frag-diary">${icon('codex', 18)}翻开日记本</button><button class="btn btn-primary lt-close">收好</button></div>`,
        'p5-letter dv-frag-card', { dismissable: true, onClose: () => GameBus.emit('dive:fragment-read', id) });
      if (!card) return;
      card.querySelector('.lt-close').onclick = () => UIManager.p5CloseModal();
      card.querySelector('.dv-frag-diary').onclick = () => { UIManager.p5CloseModal(true); GameBus.emit('dive:fragment-read', id); UIManager.openLetters({ tab: 'diary' }); };
    }, 650);
  }

  /* ---------- particles ---------- */
  _splash(x, y, n) { for (let i = 0; i < n; i++) this.particles.push({ k: 'bub', x: x + (Math.random() - 0.5) * 40, y: y + 10 + Math.random() * 20, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 60, r: 1.5 + Math.random() * 3, life: 1.6, max: 1.6, ph: Math.random() * 6, d: 0 }); }
  _sandPuff(x, y, n) {
    const col = _envCss(_envMix(this.world.env.floor[0], '#ffffff', 0.15));
    for (let i = 0; i < n; i++) this.particles.push({ k: 'sand', x: x + (Math.random() - 0.5) * 20, y: y - 4, vx: (Math.random() - 0.5) * 50, vy: -10 - Math.random() * 30, r: 5 + Math.random() * 8, life: 1.2, max: 1.2, col });
  }
  _sparkle(x, y, n, col) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 120; this.particles.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, r: 2 + Math.random() * 3, life: 0.9 + Math.random() * 0.5, max: 1.4, col }); }
  }
  _floater(text, x, y, col, size, life, pop) {
    // V4-Q: stack instead of overprinting — a new line that lands on a live one moves up above it;
    // a crowd near the cat gets shorter lives so the pile clears quickly
    let near = 0;
    const zk = 1 / Math.max(0.8, (this.cam && this.cam.z) || 1); // floaters are drawn at size / zoom (world units)
    for (let k = 0; k < 6; k++) {
      const hit = this.floaters.find(f => f.t < f.life * 0.85 && Math.abs(f.x - x) < 110 && Math.abs(f.y - y) < (f.size + size) * zk * 0.6 + 4);
      if (!hit) break;
      y = hit.y - (hit.size + size) * zk * 0.6 - 6; near++;
    }
    if (near) { life = Math.min(life, 1.3); for (const f of this.floaters) if (Math.abs(f.x - x) < 110 && Math.abs(f.y - y) < 120) f.life = Math.min(f.life, f.t + 1.2); }
    this.floaters.push({ text, x, y, col, size, t: 0, life, pop }); if (this.floaters.length > 24) this.floaters.shift();
  }
  _updateParticles(dt) {
    for (const p of this.particles) {
      if (p.d > 0) { p.d -= dt; continue; }
      p.life -= dt;
      if (p.k === 'bub') { p.ph += dt * 4; p.x += (p.vx + Math.sin(p.ph) * 14) * dt; p.y += p.vy * dt; p.vy = Math.max(-90, p.vy - 40 * dt); p.vx *= Math.exp(-dt); if (p.y < this.world.waveY(p.x, this.t) + 2) p.life = 0; }
      else if (p.k === 'heart') { p.x += (p.vx + Math.sin(p.life * 5) * 12) * dt; p.y += p.vy * dt; p.vy *= Math.exp(-0.8 * dt); }
      else if (p.k === 'sand') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt); p.r += dt * 10; }
      else { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-2.5 * dt); p.vy = p.vy * Math.exp(-2.5 * dt) + 20 * dt; }
    }
    this.particles = this.particles.filter(p => p.life > 0);
    if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
    for (const f of this.floaters) { f.t += dt; f.y -= 22 * dt; }
    this.floaters = this.floaters.filter(f => f.t < f.life);
  }
  _updateBlackout(dt) {
    const b = this.black; b.t += dt;
    if (!b.done && b.t > 1.6) { b.done = true; this._blackoutRecover(); }
    if (b.t > 3.4) this.black = null;
  }
  _warn(msg, secs) { this._warnMsg = msg; this._warnT = secs; }

  /* ============================================
     RENDER
     ============================================ */
  render(dt) {
    if (!this.world) return;
    if (!this._paused() && !this._freeze) this.update(dt); else dt = 0; // _freeze: tests / screenshots hold a frame
    const ctx = this.ctx, W = this.W, H = this.H, dpr = this.canvas.dpr || 1, cam = this.cam, w = this.world, t = this.t;
    const tod = typeof getCurrentTimeOfDay === 'function' ? getCurrentTimeOfDay() : 'noon';
    const todLight = (FISH_SKY_TOD[w.zone === 'deep' ? 'night' : tod] || FISH_SKY_TOD.noon).light;
    const z = cam.z;
    let sx = 0, sy = 0; if (this.shake > 0) { sx = (Math.random() - 0.5) * 10 * this.shake; sy = (Math.random() - 0.5) * 10 * this.shake; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    w.drawWater(ctx, cam, W, H, todLight);
    w.drawFar(ctx, cam, W, H, todLight, t);
    // world space
    ctx.save();
    ctx.translate(W / 2 + sx, H / 2 + sy); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
    const x0 = cam.x - W / 2 / z - 40, x1 = cam.x + W / 2 / z + 40;
    const lightHere = Math.max(0.55, w.lightAt(cam.y, todLight)); // colours stay readable; darkness comes from the mask
    w.drawSurface(ctx, cam, t, tod, x0, x1);
    w.drawRays(ctx, cam, H, todLight, t, x0, x1);
    this._drawPredator(ctx);
    w.drawCurrents(ctx, t, x0, x1);
    w.drawRocks(ctx, Math.max(0.3, lightHere), x0, x1);
    w.drawTerrain(ctx, Math.max(0.25, lightHere), x0, x1);
    w.drawLairs(ctx, x0, x1);
    w.drawVents(ctx, x0, x1);
    w.drawCorals(ctx, Math.max(0.3, lightHere), t, x0, x1);
    this._drawChests(ctx, x0, x1);
    const hl = this.pred.st === 'warn' || this.pred.st === 'pass' ? 0.6 + 0.4 * Math.sin(t * 5) : 0;
    w.drawPlants(ctx, Math.max(0.3, lightHere), t, x0, x1, hl);
    w.drawLife(ctx, this, dt, x0, x1); // V3-C: ambient schools + critters (decoration, js/scenes/dive_env.js)
    this._drawWhales?.(ctx, x0, x1); // V4-BUB: 鲸婆婆 + calf (js/whale_gran.js)
    this._drawEels(ctx, x0, x1);
    this._drawSchools(ctx, x0, x1);
    this._drawFishes(ctx, dt, x0, x1);
    this._drawJellies(ctx, x0, x1);
    this._drawCat(ctx);
    w.drawFore(ctx, this); // V3-C: blurred foreground fronds / bubbles in front of the cat
    this._drawNet(ctx);
    this._drawBubbles?.(ctx); // V4-BUB: 泡泡网 bubbles + charge meter (js/bubble_skill.js)
    this._drawParticles(ctx);
    this._drawFloaters(ctx);
    ctx.restore();
    // screen space: darkness, glows, overlays
    this._drawDarkness(ctx, todLight);
    this._drawGlows(ctx, todLight);
    w.drawLight(ctx, this); // V3-C: marine snow (lamp-lit) + bioluminescence
    this._drawOverlays(ctx);
    this._updateHud();
  }

  _drawFishes(ctx, dt, x0, x1) {
    const vis = o => o.x > x0 - 140 && o.x < x1 + 140;
    for (const o of this.fish) {
      if (!vis(o)) { o.f.wobblePhase = (o.f.wobblePhase || 0) + dt * 3.5; continue; }
      if (o.wig > 0) { // petted: a happy wiggle
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(Math.sin(this.t * 38) * 0.22 * o.wig); ctx.scale(1 + 0.08 * o.wig, 1 - 0.06 * o.wig);
        o.f.x = 0; o.f.y = 0; drawFish(ctx, o.f, dt); ctx.restore(); o.f.x = o.x; o.f.y = o.y;
      } else { o.f.x = o.x; o.f.y = o.y; drawFish(ctx, o.f, dt); }
    }
    for (const b of this.big) {
      if (b.x < x0 - 400 || b.x > x1 + 400) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.scale, b.scale);
      b.f.x = 0; b.f.y = 0; drawFish(ctx, b.f, dt);
      ctx.restore();
      if (!b.large && FISH_TYPES[b.f.type].rarity !== 'common') { // rare reef fish twinkle so you notice them
        ctx.fillStyle = 'rgba(255,240,180,0.8)';
        for (let i = 0; i < 3; i++) { const a = this.t * 1.3 + i * 2.1, r = 34; const px = b.x + Math.cos(a) * r, py = b.y + Math.sin(a) * r * 0.5, s = 2 + Math.sin(this.t * 3 + i);
          ctx.beginPath(); ctx.moveTo(px, py - s * 1.6); ctx.lineTo(px + s * 0.5, py); ctx.lineTo(px, py + s * 1.6); ctx.lineTo(px - s * 0.5, py); ctx.fill(); }
      }
    }
  }
  _drawSchools(ctx, x0, x1) {
    for (const s of this.schools) {
      if (s.x < x0 - 300 || s.x > x1 + 300) continue;
      const [body, fin] = s.col;
      for (const m of s.m) {
        const d = m.vx + s.vx * 0.2 >= 0 ? 1 : -1, wag = Math.sin(this.t * 12 + m.ph) * 0.35, k = m.s;
        ctx.save(); ctx.translate(m.x, m.y); ctx.scale(d * k, k); ctx.rotate(Math.max(-0.5, Math.min(0.5, m.vy / 300)) * d);
        ctx.fillStyle = fin; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-12, -4 + wag * 3); ctx.lineTo(-12, 4 + wag * 3); ctx.closePath(); ctx.fill();
        ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = fin; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.ellipse(0, -1.6, 6, 1.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#17203a'; ctx.beginPath(); ctx.arc(4.6, -0.6, 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }
  _drawJellies(ctx, x0, x1) {
    const deep = this.world.zone === 'deep';
    for (const j of this.jellies) {
      if (j.x < x0 - 80 || j.x > x1 + 80) continue;
      const pulse = Math.max(0, Math.sin(j.ph * 1.6)), r = j.r, sq = 1 - pulse * 0.16, wd = 1 + pulse * 0.1;
      const hue = j.hue, a = deep ? 0.7 : 0.55;
      ctx.save(); ctx.translate(j.x, j.y);
      // tentacles
      ctx.strokeStyle = `hsla(${hue},80%,82%,${a * 0.7})`; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const bx = (i - 2.5) * r * 0.3, L = r * (1.8 + (i % 3) * 0.4);
        ctx.beginPath(); ctx.moveTo(bx, r * 0.2);
        for (let s = 1; s <= 6; s++) { const u = s / 6; ctx.lineTo(bx + Math.sin(j.ph * 2 + i + u * 4) * 5 * u, r * 0.2 + L * u); }
        ctx.stroke();
      }
      // oral arms
      ctx.strokeStyle = `hsla(${hue},70%,75%,${a * 0.8})`; ctx.lineWidth = 3;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo((i - 0.5) * r * 0.3, r * 0.2); ctx.quadraticCurveTo((i - 0.5) * r * 0.6 + Math.sin(j.ph + i) * 6, r * 1.1, (i - 0.5) * r * 0.2, r * 1.6); ctx.stroke(); }
      // bell
      const g = ctx.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r * 1.1);
      g.addColorStop(0, `hsla(${hue},90%,92%,${a})`); g.addColorStop(0.7, `hsla(${hue},75%,78%,${a * 0.75})`); g.addColorStop(1, `hsla(${hue},70%,70%,${a * 0.35})`);
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(-r * wd, r * 0.25);
      ctx.bezierCurveTo(-r * wd, -r * 1.05 * sq, r * wd, -r * 1.05 * sq, r * wd, r * 0.25);
      for (let i = 4; i >= -4; i--) ctx.lineTo(i / 4 * r * wd, r * 0.25 + (i % 2 ? 3 : 0));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `hsla(${hue},90%,95%,${a})`; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.2 * pulse})`; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45 * sq, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2); ctx.fill();
      if (j.flash > 0) { ctx.globalAlpha = j.flash; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.restore();
    }
  }
  _drawEels(ctx, x0, x1) {
    for (const e of this.eels) {
      const l = e.lair; if (l.x < x0 - 200 || l.x > x1 + 200) continue;
      const h = this._eelHead(e), shake = e.st === 'warn' ? Math.sin(this.t * 60) * 2 : 0;
      const hx = h.x + shake, hy = h.y;
      if (e.ext > 0.02) {
        // body from the crevice: thick, mottled
        const mx = (l.x + hx) / 2 - Math.sin(h.a) * 14 * Math.sin(this.t * 5), my = (l.y + hy) / 2 + Math.cos(h.a) * 14 * Math.sin(this.t * 5);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#2a3a24'; ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.quadraticCurveTo(mx, my, hx, hy); ctx.stroke();
        ctx.strokeStyle = '#5f7a3e'; ctx.lineWidth = 16; ctx.stroke();
        ctx.strokeStyle = 'rgba(220,210,120,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([3, 7]); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255,240,170,0.25)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(l.x, l.y + 4); ctx.quadraticCurveTo(mx, my + 5, hx, hy + 5); ctx.stroke();
        // head
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(h.a);
        const open = e.st === 'lunge' || e.st === 'out' ? 0.6 : e.st === 'warn' ? 0.25 : 0.08;
        ctx.fillStyle = '#5f7a3e'; ctx.strokeStyle = '#2a3a24'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-6, -10); ctx.quadraticCurveTo(14, -11, 20, -2 - open * 6); ctx.lineTo(4, 0); ctx.lineTo(20, 2 + open * 6); ctx.quadraticCurveTo(14, 11, -6, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
        if (open > 0.2) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(8 + i * 4, -2 - open * 4); ctx.lineTo(10 + i * 4, -open * 2); ctx.lineTo(12 + i * 4, -2 - open * 4); ctx.fill(); } }
        ctx.restore();
      }
      // eye glint (always findable): brighter during the telegraph
      const eg = e.st === 'warn' ? 1 : e.glint < 0.35 && e.st === 'hide' ? 1 - e.glint / 0.35 : e.st === 'hide' ? 0.35 : 0.6;
      const ex = hx + Math.cos(h.a - 0.9) * 9, ey = hy + Math.sin(h.a - 0.9) * 9;
      ctx.fillStyle = `rgba(255,236,120,${eg})`; ctx.beginPath(); ctx.arc(ex, ey, 2.6, 0, Math.PI * 2); ctx.fill();
      if (eg > 0.6) {
        ctx.strokeStyle = `rgba(255,250,200,${eg})`; ctx.lineWidth = 1.6; const s = 7 + eg * 5;
        ctx.beginPath(); ctx.moveTo(ex - s, ey); ctx.lineTo(ex + s, ey); ctx.moveTo(ex, ey - s); ctx.lineTo(ex, ey + s); ctx.stroke();
      }
      if (e.st === 'warn') { // "!" telegraph
        const a = 0.6 + 0.4 * Math.sin(this.t * 20);
        ctx.font = `900 30px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 5; ctx.strokeStyle = `rgba(40,20,10,${a})`; ctx.fillStyle = `rgba(255,214,90,${a})`;
        ctx.strokeText('!', l.x, l.y - 46); ctx.fillText('!', l.x, l.y - 46);
        // the line it will strike along
        ctx.strokeStyle = `rgba(255,214,90,${0.35 * a})`; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
        ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + Math.cos(e.aim) * 160, l.y + Math.sin(e.aim) * 160); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  _drawPredator(ctx) {
    const p = this.pred; if (p.st !== 'pass') return;
    const L = 900, d = p.dir, t = this.t;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(d, 1);
    const sway = Math.sin(t * 1.4) * 0.12;
    ctx.fillStyle = 'rgba(2,8,14,0.74)';
    for (let pass = 0; pass < 2; pass++) {
      if (pass) { ctx.fillStyle = 'rgba(3,10,18,0.45)'; ctx.scale(1.03, 1.06); }
      ctx.beginPath();
      ctx.moveTo(L * 0.38, 0);                                         // snout
      ctx.bezierCurveTo(L * 0.3, -L * 0.09, L * 0.05, -L * 0.12, -L * 0.2, -L * 0.07);
      ctx.lineTo(-L * 0.06, -L * 0.2); ctx.lineTo(-L * 0.02, -L * 0.1); // dorsal fin
      ctx.bezierCurveTo(-L * 0.25, -L * 0.06, -L * 0.42, -L * 0.03, -L * 0.48, 0);
      ctx.lineTo(-L * 0.62, -L * 0.13 + sway * 60); ctx.lineTo(-L * 0.56, 0); ctx.lineTo(-L * 0.62, L * 0.11 + sway * 60); // tail
      ctx.lineTo(-L * 0.47, L * 0.02);
      ctx.bezierCurveTo(-L * 0.3, L * 0.07, -L * 0.05, L * 0.1, L * 0.1, L * 0.08);
      ctx.lineTo(L * 0.02, L * 0.16); ctx.lineTo(L * 0.14, L * 0.07);   // pectoral fin
      ctx.bezierCurveTo(L * 0.28, L * 0.06, L * 0.36, L * 0.03, L * 0.38, 0);
      ctx.fill();
      if (!pass) { ctx.strokeStyle = 'rgba(140,190,215,0.22)'; ctx.lineWidth = 4; ctx.stroke(); } // faint rim light so it reads against dark water
    }
    // a pale eye: turns red when it spots you
    const eye = p.spotted ? '255,90,80' : '200,230,240';
    const g = ctx.createRadialGradient(L * 0.3, -L * 0.03, 0, L * 0.3, -L * 0.03, 22);
    g.addColorStop(0, `rgba(${eye},0.95)`); g.addColorStop(1, `rgba(${eye},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L * 0.3, -L * 0.03, 22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  _drawChests(ctx, x0, x1) {
    const t = this.t;
    for (const c of this.world.chests) {
      if (c.x < x0 - 80 || c.x > x1 + 80) continue;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.tilt);
      const lid = c.open ? Math.min(1, c.anim) : Math.sin(Math.min(1, c.prog) * Math.PI) * 0.15 + (c.prog > 0 ? Math.sin(t * 30) * 0.03 : 0);
      if (c.kind === 'clam') {
        ctx.fillStyle = '#c9a7b8'; ctx.strokeStyle = '#6e4d5e'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(0, -6, 24, 9, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
        if (c.open && c.anim < 1.01) { ctx.fillStyle = '#f6eef8'; ctx.beginPath(); ctx.arc(0, -8, 4, 0, Math.PI * 2); ctx.fill(); }
        ctx.save(); ctx.translate(-22, -6); ctx.rotate(-lid * 0.9);
        ctx.fillStyle = '#d8b8c8'; ctx.beginPath(); ctx.ellipse(22, 0, 24, 12, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(110,77,94,0.5)'; ctx.lineWidth = 1.2;
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(22 + i * 9, -11 + Math.abs(i) * 2); ctx.stroke(); }
        ctx.restore();
      } else {
        const tin = c.kind === 'tin';
        const body = tin ? '#7f9aa8' : '#8a5a34', dark = tin ? '#3f5560' : '#4a2c18', band = tin ? '#c9b48a' : '#e0b450';
        const w = tin ? 34 : 46, h = tin ? 20 : 26;
        ctx.fillStyle = body; ctx.strokeStyle = dark; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.rect(-w / 2, -h, w, h); ctx.fill(); ctx.stroke();
        ctx.fillStyle = band; ctx.fillRect(-w / 2 + 6, -h, 5, h); ctx.fillRect(w / 2 - 11, -h, 5, h);
        if (c.open) { // inside glow
          ctx.fillStyle = tin ? '#e9e2c8' : '#3a2210'; ctx.fillRect(-w / 2 + 2, -h - 2, w - 4, 5);
          if (!tin && c.anim < 1) { const g = ctx.createRadialGradient(0, -h, 0, 0, -h, 50); g.addColorStop(0, `rgba(255,220,120,${0.8 * (1 - c.anim)})`); g.addColorStop(1, 'rgba(255,220,120,0)'); ctx.fillStyle = g; ctx.fillRect(-50, -h - 50, 100, 60); }
        }
        // lid on a hinge at the back
        ctx.save(); ctx.translate(-w / 2, -h); ctx.rotate(-lid * 1.9);
        ctx.fillStyle = body; ctx.strokeStyle = dark;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.35); ctx.quadraticCurveTo(w / 2, -h * 0.75, w, -h * 0.35); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = band; ctx.fillRect(6, -h * 0.55, 5, h * 0.55); ctx.fillRect(w - 11, -h * 0.55, 5, h * 0.55);
        if (!c.open) { ctx.fillStyle = '#ffd76a'; ctx.strokeStyle = dark; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.rect(w / 2 - 4, -4, 8, 8); ctx.fill(); ctx.stroke(); }
        ctx.restore();
        if (tin && !c.open) { // a curl of paper sticking out of grandpa's tin
          ctx.fillStyle = '#f7ecd2'; ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(w / 2 - 4, -h + 2); ctx.quadraticCurveTo(w / 2 + 6, -h - 6, w / 2 + 10, -h + 4); ctx.lineTo(w / 2 + 2, -h + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
      // closed treasure twinkles so you can spot it
      if (!c.open) {
        const tw = Math.max(0, Math.sin(t * 2.2 + c.x * 0.01));
        if (tw > 0.6) { const a = (tw - 0.6) / 0.4, s = 5 + a * 5; ctx.strokeStyle = `rgba(255,246,210,${a})`; ctx.lineWidth = 1.6; const px = c.kind === 'clam' ? 10 : 14, py = c.kind === 'clam' ? -14 : -30;
          ctx.beginPath(); ctx.moveTo(px - s, py); ctx.lineTo(px + s, py); ctx.moveTo(px, py - s); ctx.lineTo(px, py + s); ctx.stroke(); }
      }
      ctx.restore();
      if (!c.open && c.prog > 0.02) { // opening ring
        ctx.strokeStyle = 'rgba(255,227,163,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(c.x, c.y - 66, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, c.prog)); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,227,163,0.25)'; ctx.beginPath(); ctx.arc(c.x, c.y - 66, 13, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  /** Everything Cat.draw needs for the swim pose: gait, turn, expression, current act, outfit. */
  _catDrawOpts() {
    const c = this.cat, surf = c.y < DIVE_SURFACE_Y, t = this.t;
    const mood = this.o2 / this.o2Max < 0.25 && this.charged ? 'tense' : surf ? 'happy' : 'neutral';
    let expr = null;
    if (c.startT > 0) expr = 'startled';
    else if (this._holdingBreath()) expr = 'puff';
    else if (c.expr) expr = c.expr.k;
    else if (c.curious) expr = 'curious';
    else if (c.idleT > 5 && !surf) expr = 'sleepy';
    else if (this.ride) expr = 'happy';
    let act = null, actK = 0.5, extra = {};
    if (c.act) { act = c.act.k; actK = c.act.dur === Infinity ? 0.5 : c.act.t / c.act.dur; extra = { item: c.act.item, poseKind: c.act.kind }; }
    else if (c.startT > 0.6 && !surf) { act = 'startle'; actK = Math.min(0.5, (1.1 - c.startT) * 2); }
    else if (this._grabChest) { act = 'grab'; actK = 0.5; extra.reachY = Math.max(0, Math.min(12, (this._grabChest.y - c.y - 20) / (Cat.GAME_K || 1))); } // V4-R
    else if (c.hideK > 0.5) { act = 'hide'; actK = 0.5; }
    const turn = c.faceX;
    return { pose: 'swim', t, scale: Cat.GAME_K || 1, lantern: (this._darkA || 0) > 0.12 || (typeof GameEvents !== 'undefined' && GameEvents.isNight()), facing: turn >= 0 ? 1 : -1, turn,
      pitch: surf ? 0 : c.pitch - (1 - Math.abs(c.faceX)) * 0.3, paddle: surf ? 0.3 : c.paddle, phase: c.swimPh,
      dash: surf ? 0 : c.dash, bank: c.bank, tailLag: c.tailLag, flow: surf ? 0.1 : c.flow, look: c.lookX, lookY: c.lookY,
      hurt: c.hurt, surface: surf, mood, expr, act, actK, ...extra, fluff: Math.min(1, c.startT * 1.4),
      gear: this._gearLook?.(), lite: Quality.level === '低', outfit: typeof Wardrobe !== 'undefined' ? Wardrobe.look('dive', this) : null, // V4-D: the hat
      tint: c.hideK > 0.05 ? `rgba(18,62,52,${(0.42 * c.hideK).toFixed(3)})` : null };
  }
  _drawCat(ctx) {
    const c = this.cat, surf = c.y < DIVE_SURFACE_Y, t = this.t;
    const blink = c.inv > 0 && Math.floor(c.inv * 12) % 2 === 0;
    this._drawPalsUnder?.(ctx);
    ctx.save();
    if (blink) ctx.globalAlpha = 0.55;
    Cat.draw(ctx, c.x, c.y + (surf ? Math.sin(t * 2) * 2 : 0), this._catDrawOpts());
    ctx.restore();
    this._drawPalsOver?.(ctx);
    if (c.hidden && c.hideK > 0.3) { // tuck the cat behind its hiding place (own foreground blades: independent of the environment renderer)
      this._drawHideCover?.(ctx, c.hidden);
      // V4-Q: a 1.6 s cue when the cat ducks in (not a permanent label), and only when no floater is talking over it
      const a = Math.min(1, (c.hideK - 0.3) / 0.4) * Math.max(0, Math.min(1, (1.6 - (c.hideT || 0)) / 0.4));
      const busy = this.floaters.some(f => Math.abs(f.x - c.x) < 120 && Math.abs(f.y - (c.y - 66)) < 40);
      if (a > 0.02 && !busy) {
        ctx.save(); ctx.globalAlpha = a;
        ctx.font = `700 13px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(168,224,227,0.95)';
        ctx.fillText('藏好了', c.x, c.y - 66 - Math.min(1, c.hideT || 0) * 8); // V4-R: above the 1.4× cat
        ctx.restore();
      }
    }
    if (this._limitT > 0 && !surf) {
      ctx.font = `700 14px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,227,163,0.95)';
      ctx.fillText(`潜水服只能到 ${Math.round(this.gear.depth / DIVE_M)} 米`, c.x, c.y + 70);
    }
  }
  _drawNet(ctx) {
    if (this.netT < 0) return;
    const c = this.cat, u = Math.min(1, this.netT / DIVE_NET_TIME), e = 1 - Math.pow(1 - u, 3);
    const base = c.pitch;
    const a = -DIVE_NET_ARC * 0.6 + DIVE_NET_ARC * 1.2 * e;   // sweep top → bottom
    const R = DIVE_NET_REACH * 0.78;
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.facing, 1); ctx.rotate(base);
    // swish trail
    ctx.strokeStyle = `rgba(235,250,255,${0.7 * (1 - u * 0.7)})`; ctx.lineWidth = 18; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, R, -DIVE_NET_ARC * 0.6, a); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - u)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R + 8, -DIVE_NET_ARC * 0.6, a); ctx.stroke();
    // pole + hoop + mesh
    const hx = Math.cos(a) * R, hy = Math.sin(a) * R;
    ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(18, 6); ctx.lineTo(hx * 0.7, hy * 0.7); ctx.stroke();
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(a + Math.PI / 2);
    ctx.strokeStyle = '#e8d8b5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,216,181,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(i * 8, -9 + Math.abs(i) * 1.5); ctx.quadraticCurveTo(i * 4, 16, 0, 22); } ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  _drawParticles(ctx) {
    for (const p of this.particles) {
      if (p.d > 0) continue;
      const a = Math.max(0, Math.min(1, p.life / p.max));
      if (p.k === 'heart') {
        const s = p.r; ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = p.col || '#ff8fab';
        ctx.beginPath(); ctx.moveTo(p.x, p.y + s * 0.9); ctx.bezierCurveTo(p.x - s * 1.6, p.y - s * 0.2, p.x - s * 0.7, p.y - s * 1.4, p.x, p.y - s * 0.5);
        ctx.bezierCurveTo(p.x + s * 0.7, p.y - s * 1.4, p.x + s * 1.6, p.y - s * 0.2, p.x, p.y + s * 0.9); ctx.fill(); ctx.globalAlpha = 1;
      } else if (p.k === 'bub') {
        ctx.strokeStyle = `rgba(230,248,255,${0.75 * Math.min(1, a * 2)})`; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${0.55 * a})`; ctx.beginPath(); ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.3, 0, Math.PI * 2); ctx.fill();
      } else if (p.k === 'sand') {
        ctx.fillStyle = p.col.replace('rgb(', 'rgba(').replace(')', `,${0.35 * a})`); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = p.col; ctx.globalAlpha = a; const s = p.r * (0.6 + a);
        ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.8); ctx.lineTo(p.x + s * 0.5, p.y); ctx.lineTo(p.x, p.y + s * 1.8); ctx.lineTo(p.x - s * 0.5, p.y); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(p.x - s * 1.8, p.y); ctx.lineTo(p.x, p.y - s * 0.5); ctx.lineTo(p.x + s * 1.8, p.y); ctx.lineTo(p.x, p.y + s * 0.5); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }
  _drawFloaters(ctx) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const z = this.cam.z;
    for (const f of this.floaters) {
      const u = f.t / f.life, a = u < 0.12 ? u / 0.12 : u > 0.75 ? (1 - u) / 0.25 : 1;
      const s = f.pop && u < 0.15 ? 1 + (0.15 - u) * 3 : 1;
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `800 ${Math.round(f.size * s / Math.max(0.8, z))}px ${_DV_FONT}`;
      ctx.lineWidth = 4 / Math.max(0.8, z); ctx.strokeStyle = 'rgba(7,22,36,0.75)'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  /* ---------- light & darkness ---------- */
  _glowSprite(col = '#ffffff') {
    const cache = this._glows || (this._glows = {});
    if (cache[col]) return cache[col];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, _envCss(_envMix(col, '#ffffff', 0.5), 1)); g.addColorStop(0.3, _envCss(col, 0.5)); g.addColorStop(1, _envCss(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (cache[col] = c);
  }
  /** Depth darkness with light holes (the cat, the lamp, glowing creatures). Screen space, half resolution. */
  _drawDarkness(ctx, todLight) {
    const W = this.W, H = this.H, cam = this.cam, z = cam.z, w = this.world;
    const y0 = cam.y - H / 2 / z, y1 = cam.y + H / 2 / z;
    const dk = y => Math.max(0, Math.min(0.96, 1 - w.lightAt(y, todLight) * 1.25));
    const maxA = Math.max(dk(y0), dk(y1));
    if (maxA < 0.03) return;
    const m = this._mask, s = Quality.level === '高' ? 0.5 : Quality.level === '中' ? 0.4 : 0.3, mw = Math.ceil(W * s), mh = Math.ceil(H * s);
    if (m.width !== mw || m.height !== mh) { m.width = mw; m.height = mh; }
    const x = m.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, mw, mh);
    const g = x.createLinearGradient(0, 0, 0, mh), deep = w.zone === 'deep';
    for (let i = 0; i <= 4; i++) { const y = y0 + (y1 - y0) * i / 4; g.addColorStop(i / 4, `rgba(${deep ? '1,4,12' : '2,8,18'},${dk(y).toFixed(3)})`); }
    x.fillStyle = g; x.fillRect(0, 0, mw, mh);
    // punch light
    x.globalCompositeOperation = 'destination-out';
    const toS = (wx, wy) => [((wx - cam.x) * z + W / 2) * s, ((wy - cam.y) * z + H / 2) * s];
    const hole = (wx, wy, r, a) => {
      const [px, py] = toS(wx, wy), R = r * z * s; if (px < -R || px > mw + R || py < -R || py > mh + R) return;
      const gg = x.createRadialGradient(px, py, 0, px, py, R);
      gg.addColorStop(0, `rgba(0,0,0,${a})`); gg.addColorStop(0.5, `rgba(0,0,0,${a * 0.55})`); gg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gg; x.fillRect(px - R, py - R, R * 2, R * 2);
    };
    const c = this.cat;
    hole(c.x, c.y, this.gear.lamp ? 190 : 120, this.gear.lamp ? 0.95 : 0.62);
    const LL = Cat.lastLantern; if (LL && LL.lit) hole(LL.x, LL.y, 105, 0.75); // V4-R: 团子's storm lantern lights the dark water
    if (this.gear.lamp) { // a warm cone in front of the mask
      const [px, py] = toS(c.x + c.facing * 26, c.y - 4), R = 560 * z * s, ang = c.facing > 0 ? c.pitch : Math.PI - c.pitch;
      const gg = x.createRadialGradient(px, py, 10 * s, px, py, R);
      gg.addColorStop(0, 'rgba(0,0,0,0.36)'); gg.addColorStop(0.5, 'rgba(0,0,0,0.2)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gg;
      for (const sp of [0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66]) { x.beginPath(); x.moveTo(px, py); x.arc(px, py, R, ang - sp, ang + sp); x.closePath(); x.fill(); } // feathered edges
    }
    for (const j of this.jellies) hole(j.x, j.y, deep ? 90 : 60, deep ? 0.7 : 0.35);
    for (const p of w.plants) if (p.kind === 'tube') hole(p.x, p.base - p.tall * 0.8, 110, 0.45);
    for (const v of w.vents) hole(v.x, v.y - 60, 220, 0.5);
    for (const ch of w.chests) if (!ch.open) hole(ch.x, ch.y - 16, 46, 0.35);
    for (const e of this.eels) if (e.st === 'warn') { const h = this._eelHead(e); hole(h.x, h.y, 70, 0.6); }
    for (const b of this.big) if (b.f.type === 27) hole(b.x + b.f.facing * 40, b.y - 30, 80, 0.6); // anglerfish lure
    x.globalCompositeOperation = 'source-over';
    ctx.drawImage(m, 0, 0, mw, mh, 0, 0, W, H);
    // lamp tint
    if (this.gear.lamp && maxA > 0.3) {
      const [px, py] = [(c.x - cam.x) * z + W / 2, (c.y - cam.y) * z + H / 2];
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const R = 520 * z, ang = c.facing > 0 ? c.pitch : Math.PI - c.pitch;
      const gg = ctx.createRadialGradient(px, py, 0, px, py, R);
      gg.addColorStop(0, `rgba(255,214,150,${0.05 * maxA})`); gg.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = gg;
      for (const sp of [0.2, 0.3, 0.4, 0.5, 0.6]) { ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, R, ang - sp, ang + sp); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    this._darkA = maxA;
  }
  /** Bioluminescence and plankton above the darkness. */
  _drawGlows(ctx, todLight) {
    const W = this.W, H = this.H, cam = this.cam, z = cam.z, w = this.world, t = this.t;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const deep = w.zone === 'deep', surfY = (0 - cam.y) * z + H / 2;
    const glowK = Math.max(deep ? 0.35 : 0, Math.min(1, ((cam.y - 700) / 900)));
    // motes: plankton in the shallows, bioluminescence in the deep (screen-wrapped, slight parallax)
    const motesCol = glowK > 0.1 ? w.env.mote : '#e6f6f7';
    const spr = this._glowSprite(deep ? '#5ff0e0' : glowK > 0.2 ? '#7fe8ff' : motesCol);
    const nMotes = Quality.n(w.motes.length);
    for (let mi = 0; mi < nMotes; mi++) {
      const m = w.motes[mi];
      const px = ((m.x * 1600 - cam.x * 0.85 * z * m.k) % W + W) % W, py = ((m.y * 1400 - cam.y * 0.85 * z * m.k - t * m.sp) % H + H) % H;
      if (py < surfY + 12) continue;
      const a = glowK > 0.1 ? glowK * (0.35 + 0.45 * Math.sin(t * 1.3 + m.ph)) : 0.18;
      if (a < 0.03) continue;
      const sz = m.r * (glowK > 0.1 ? 9 : 4) * Math.max(0.8, z);
      ctx.globalAlpha = a; ctx.drawImage(spr, px - sz / 2, py - sz / 2, sz, sz);
    }
    // tinted glow sprites (cached per colour): jellies, tube-worm tips, the vent
    const S = (wx, wy) => [(wx - cam.x) * z + W / 2, (wy - cam.y) * z + H / 2];
    const glow = (sx, sy, rad, col, a) => {
      if (a < 0.02 || sx < -rad || sx > W + rad || sy < -rad || sy > H + rad) return;
      ctx.globalAlpha = Math.min(1, a); ctx.drawImage(this._glowSprite(col), sx - rad, sy - rad, rad * 2, rad * 2);
    };
    const dark = this._darkA || 0;
    if (dark > 0.25) {
      for (const j of this.jellies) { const [sx, sy] = S(j.x, j.y); glow(sx, sy, 60 * z, deep ? '#7fe8ff' : '#d0a8ff', 0.4 * dark * (0.7 + 0.3 * Math.sin(j.ph * 1.6))); }
      for (const p of w.plants) if (p.kind === 'tube') { const [px] = S(p.x, 0); if (px < -200 || px > W + 200) continue; for (const st of p.stalks) { const [sx, sy] = S(p.x + st.dx, p.base - st.h); glow(sx, sy, 20 * z, '#ff7896', 0.6 * dark); } }
      for (const v of w.vents) { const [sx, sy] = S(v.x, v.y - 20); glow(sx, sy, 140 * z, '#ff8c50', 0.3 * dark * (0.8 + 0.2 * Math.sin(t * 3))); }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------- overlays: vignette, low O₂, photo, flashes, blackout, joystick ---------- */
  _drawOverlays(ctx) {
    const W = this.W, H = this.H, t = this.t;
    // soft vignette always
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(2,10,20,0)'); vg.addColorStop(1, 'rgba(2,10,20,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // low oxygen: pulsing red-violet edges
    const frac = this.o2 / this.o2Max;
    if (this.charged && frac < 0.25) {
      const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 / (0.45 + frac * 2.4))), 6);
      const a = (0.42 + 0.4 * (1 - frac / 0.25)) * (0.6 + 0.4 * beat);
      const lg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
      lg.addColorStop(0, 'rgba(120,20,40,0)'); lg.addColorStop(0.55, `rgba(140,24,50,${a * 0.35})`); lg.addColorStop(1, `rgba(160,26,56,${a})`);
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    }
    // predator warning: darkness creeping in from the side it comes from
    const p = this.pred;
    if (p.st === 'warn' || (p.st === 'pass' && p.t < 2)) {
      const k = p.st === 'warn' ? Math.min(1, p.t / 1.5) : 1 - p.t / 2, side = p.dir > 0 ? 0 : W;
      const lg = ctx.createLinearGradient(side, 0, W / 2, 0);
      lg.addColorStop(0, `rgba(2,6,12,${0.65 * k})`); lg.addColorStop(1, 'rgba(2,6,12,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
      if (p.st === 'warn') {
        const ax = p.dir > 0 ? 34 : W - 34, a = 0.5 + 0.5 * Math.sin(t * 8);
        ctx.save(); ctx.translate(ax, H / 2); ctx.scale(p.dir > 0 ? 1 : -1, 1);
        ctx.fillStyle = `rgba(255,214,90,${a})`; ctx.beginPath(); ctx.moveTo(-14, -22); ctx.lineTo(10, 0); ctx.lineTo(-14, 22); ctx.lineTo(-6, 0); ctx.fill();
        ctx.restore();
      }
    }
    // hurt / sting flash
    if (this.flash > 0) { ctx.fillStyle = `rgba(${this.flashCol},${this.flash * 0.45})`; ctx.fillRect(0, 0, W, H); }
    // photo viewfinder
    if (this.photo.on) this._drawViewfinder(ctx);
    if (this.shutter > 0) { ctx.fillStyle = `rgba(255,255,255,${this.shutter * 0.85})`; ctx.fillRect(0, 0, W, H); }
    // joystick (touch)
    const coarse = this._coarse ?? (this._coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches));
    if (this.joy || coarse) {
      const j = this.joy || { ox: 86, oy: H - 96, x: 86, y: H - 96 }, R = 54;
      let dx = j.x - j.ox, dy = j.y - j.oy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      ctx.fillStyle = `rgba(10,28,44,${this.joy ? 0.4 : 0.22})`; ctx.strokeStyle = `rgba(168,224,227,${this.joy ? 0.55 : 0.3})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(j.ox, j.oy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = `rgba(234,246,247,${this.joy ? 0.85 : 0.45})`; ctx.beginPath(); ctx.arc(j.ox + dx, j.oy + dy, 22, 0, Math.PI * 2); ctx.fill();
      if (!this.joy) { ctx.font = `700 12px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(234,246,247,0.7)'; ctx.fillText('按住拖动游泳', j.ox, j.oy - R - 10); }
    }
    // blackout fade
    if (this.black) {
      const b = this.black, a = b.t < 1.6 ? b.t / 1.6 : b.t < 2.2 ? 1 : Math.max(0, 1 - (b.t - 2.2) / 1.2);
      ctx.fillStyle = `rgba(3,8,18,${a})`; ctx.fillRect(0, 0, W, H);
      if (a > 0.5) { ctx.globalAlpha = (a - 0.5) * 2; ctx.font = `700 20px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#a8e0e3'; ctx.fillText(b.t < 2.2 ? '眼前一黑……' : '咳咳……回到船边了', W / 2, H / 2); ctx.globalAlpha = 1; }
    }
  }
  _drawViewfinder(ctx) {
    const fr = this._photoFrame(), P = this.photo, W = this.W, H = this.H;
    ctx.save();
    ctx.fillStyle = 'rgba(4,12,22,0.32)';
    ctx.fillRect(0, 0, W, fr.y); ctx.fillRect(0, fr.y + fr.h, W, H - fr.y - fr.h); ctx.fillRect(0, fr.y, fr.x, fr.h); ctx.fillRect(fr.x + fr.w, fr.y, W - fr.x - fr.w, fr.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    const L = 26;
    for (const [cx, cy, sx, sy] of [[fr.x, fr.y, 1, 1], [fr.x + fr.w, fr.y, -1, 1], [fr.x, fr.y + fr.h, 1, -1], [fr.x + fr.w, fr.y + fr.h, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx, cy + sy * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * L, cy); ctx.stroke();
    }
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.moveTo(fr.cx - 10, fr.cy); ctx.lineTo(fr.cx + 10, fr.cy); ctx.moveTo(fr.cx, fr.cy - 10); ctx.lineTo(fr.cx, fr.cy + 10); ctx.stroke();
    ctx.font = `700 12px ${_DV_FONT}`; ctx.fillStyle = 'rgba(255,120,110,0.95)'; ctx.textAlign = 'left';
    ctx.beginPath(); ctx.arc(fr.x + 16, fr.y + 18, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText('REC · 对准生物保持 1 秒', fr.x + 26, fr.y + 22);
    const tg = P.target;
    if (tg) {
      const cam = this.cam, z = cam.z, sx = (tg.x - cam.x) * z + W / 2, sy = (tg.y - cam.y) * z + H / 2;
      const r = (tg.big ? 70 : 38) * z, u = Math.min(1, P.focus / DIVE_FOCUS_TIME);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe3a3'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * u); ctx.stroke();
      const type = tg.f.type, known = !!this.gs.collection[type];
      const name = known ? FISH_TYPES[type].name : '？？？';
      ctx.font = `800 14px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7,22,36,0.8)';
      ctx.strokeText(name + (known ? '' : ' · 新物种'), sx, sy - r - 10); ctx.fillStyle = known ? '#eaf6f7' : '#ffcf5a'; ctx.fillText(name + (known ? '' : ' · 新物种'), sx, sy - r - 10);
    }
    ctx.restore();
  }

  /* ============================================
     HUD (DOM: #dive-hud)
     ============================================ */
  _buildHud() {
    const el = this.hudEl = document.getElementById('dive-hud'); if (!el) return;
    el.innerHTML = `
      <div class="dv-top">
        <div class="dv-o2" role="meter" aria-label="氧气" aria-valuemin="0" aria-valuemax="100"><span class="dv-ic">${icon('oxygen', 18)}</span><div class="dv-o2-track"><div class="dv-o2-fill"></div></div><span class="dv-o2-t">60s</span></div>
        <div class="dv-chip dv-depth" title="深度">${icon('down', 16)}<b>0</b><small>m</small></div>
        <div class="dv-chip dv-net" title="网兜">${icon('net', 16)}<span class="dv-slots"></span></div>
      </div>
      <div class="dv-warn hidden" role="alert"></div>
      <div class="dv-photo hidden"><div class="dv-photo-pic"><canvas width="168" height="112"></canvas></div><b></b><small></small></div>
      <div class="dv-surface hidden">
        <div class="dv-surface-txt">往下游就是下潜 · <b>${DIVE_COST.stamina}</b> 体力 / <b>${DIVE_COST.minutes}</b> 分钟一次</div>
        <div class="dv-surface-btns"><button class="btn btn-sm" data-a="look">${icon('palette', 16)}换装</button><button class="btn btn-sm" data-a="boat">${icon('fishing', 16)}回船钓鱼</button><button class="btn btn-sm" data-a="home">${icon('home', 16)}回家</button></div>
      </div>
      <div class="dv-actions">
        <button class="dv-btn dv-btn-act hidden" data-a="act" aria-label="互动（E）">${icon('heart', 24)}<span>摸摸</span><kbd>E</kbd></button>
        <button class="dv-btn dv-btn-feed" data-a="feed" aria-label="喂鱼（F）">${icon('food', 24)}<span>喂鱼</span><b class="dv-cnt">${DIVE_FEED_PER_DIVE}</b><kbd>F</kbd></button>
        <button class="dv-btn dv-btn-cam" data-a="cam" aria-label="拍照（K）">${icon('camera', 28)}<span>拍照</span><kbd>K</kbd></button>
        <button class="dv-btn dv-btn-net" data-a="net" aria-label="挥网（J）">${icon('net', 30)}<span>网</span><kbd>J</kbd></button>
      </div>`;
    const act = a => { if (a === 'net') this.useNet(); else if (a === 'cam') this.toggleCamera(); else if (a === 'boat') this.toBoat(); else if (a === 'home') this.toHome();
      else if (a === 'act') this.interact?.(); else if (a === 'feed') this.feedFish?.(); else if (a === 'look') this.openLooks?.(); };
    el.querySelectorAll('[data-a]').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b._pd = performance.now(); act(b.dataset.a); });
      b.addEventListener('click', e => { e.preventDefault(); if (performance.now() - (b._pd || 0) > 600) act(b.dataset.a); });
      b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    });
    this._hudCache = {};
    this._hudNet(); this._hudBtns();
  }
  _hud(show) {
    const el = this.hudEl || document.getElementById('dive-hud'); if (!el) return;
    el.classList.toggle('hidden', !show);
  }
  _btnPulse(a) { const b = this.hudEl?.querySelector(`[data-a="${a}"]`); if (!b) return; b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); }
  _hudBtns() { const b = this.hudEl?.querySelector('[data-a="cam"]'); if (b) b.classList.toggle('on', !!this.photo?.on); }
  _hudNet() {
    const el = this.hudEl?.querySelector('.dv-slots'); if (!el) return;
    let h = '';
    for (let i = 0; i < this.gear.net; i++) { const f = this.bag[i]; h += f ? `<i class="on" style="color:${DIVE_RARITY_COL[f.def.rarity]}" title="${_esc(f.def.name)}">${icon('fish', 14)}</i>` : '<i></i>'; }
    el.innerHTML = h;
    this.hudEl.querySelector('.dv-net').classList.toggle('full', this.bag.length >= this.gear.net);
  }
  _updateHud() {
    const el = this.hudEl; if (!el) return;
    const C = this._hudCache, frac = Math.max(0, this.o2 / this.o2Max);
    const pct = Math.round(frac * 1000) / 10;
    if (C.o2 !== pct) {
      C.o2 = pct;
      el.querySelector('.dv-o2-fill').style.width = pct + '%';
      el.querySelector('.dv-o2-t').textContent = Math.ceil(this.o2) + 's';
      el.querySelector('.dv-o2').setAttribute('aria-valuenow', Math.round(pct));
      el.querySelector('.dv-o2').classList.toggle('low', frac < 0.25 && this.charged);
    }
    const m = Math.max(0, Math.round(this.cat.y / DIVE_M));
    if (C.m !== m) { C.m = m; el.querySelector('.dv-depth b').textContent = m; }
    const surf = this.cat.y < DIVE_SURFACE_Y && !this.black;
    if (C.surf !== surf) { C.surf = surf; el.querySelector('.dv-surface').classList.toggle('hidden', !surf); el.classList.toggle('at-surface', surf); }
    // warnings: predator / low oxygen / depth limit
    let warn = '';
    if (this._warnT > 0) warn = this._warnMsg;
    else if (this.charged && frac < 0.25) warn = '氧气不足！快上浮换气';
    if (this.black) warn = '';
    if (C.warn !== warn) { C.warn = warn; const w = el.querySelector('.dv-warn'); w.textContent = warn; w.classList.toggle('hidden', !warn); }
    this._hudPals?.(el, C);
  }
  _showPhoto(c, def, isNew, poseKind) {
    const el = this.hudEl?.querySelector('.dv-photo'); if (!el) return;
    const cv = el.querySelector('canvas'), x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    const g = x.createLinearGradient(0, 0, 0, 112); const wc = this.world.waterAt(c.y, 1);
    g.addColorStop(0, _envCss(_envMix(wc, '#ffffff', 0.25))); g.addColorStop(1, _envCss(_envMul(wc, 0.7)));
    x.fillStyle = g; x.fillRect(0, 0, 168, 112);
    const def0 = c.f.def, bs = c.f.birthScale || 1;
    const sc = Math.min(1.25, 130 / def0.size.w, 86 / def0.size.h) / Math.max(0.4, bs);
    try {
      const k = poseKind ? 0.72 : 1;
      const save = { x: c.f.x, y: c.f.y }; x.save(); x.translate(poseKind ? 110 : 84, poseKind ? 46 : 58); x.scale(sc * k, sc * k); c.f.x = 0; c.f.y = 0; drawFish(x, c.f, 0); x.restore(); c.f.x = save.x; c.f.y = save.y;
      // selfie: 小雪 posing in the corner
      if (poseKind) Cat.draw(x, 36, 88, { pose: 'swim', t: this.t, scale: 0.58, facing: 1, act: 'pose', actK: 0.5, poseKind, paddle: 0.1, gear: this._gearLook?.(), lite: true, outfit: typeof Wardrobe !== 'undefined' ? Wardrobe.look('dive', this) : null }); // V4-D
    } catch (e) { /* the polaroid is decoration */ }
    el.querySelector('b').textContent = def.name;
    el.querySelector('small').textContent = (isNew ? '新图鉴！' : `第 ${diveData(this.gs).photos[def.id]} 张`) + (poseKind ? ' · 合影' : '');
    el.classList.toggle('new', !!isNew);
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._photoT); this._photoT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /* ---------- leaving ---------- */
  toBoat() {
    if (!this._isLive()) return;
    if (this.cat.y > DIVE_SURFACE_Y) { Game.notify('先浮到水面上吧', 'info'); return; }
    Game.switchScene('fishing');
  }
  toHome() {
    if (!this._isLive()) return;
    if (this.cat.y > DIVE_SURFACE_Y) { Game.notify('先浮到水面上吧', 'info'); return; }
    Game.goHome();
  }
}

/* ============================================
   GAME HOOKS
   ============================================ */
Object.assign(Game, {
  dive: null,
  /** Sea chart 潜水: needs the dive set (free from the captain once chapter 1 is done) and 15 stamina. */
  goDive(zoneId) {
    const gs = this.state; if (!gs) return;
    if (!gs.unlockedZones.includes(zoneId)) { this.notify('该区域尚未解锁', 'warning'); return; }
    if (this._p5Busy || this._sleeping) return;
    const inv = gs.inventory || (gs.inventory = {});
    if (!diveGear(gs).has) {
      if (gs.story && gs.story.done) {
        inv.dive_basic = 1;
        Story.say?.({ who: 'captain', text: '要下水？拿着，这是你外公当年的潜水装备——面镜、气瓶、脚蹼，一样不少。别贪深，氧气要紧！', ms: 5600 });
        this.notify('铁钩船长送你一套潜水装备！', 'achievement');
        this._requestAutosave();
      } else { this.notify('需要「潜水装备」——章鱼店长的商场有卖（潜水）', 'warning'); return; }
    }
    if ((gs.stamina ?? 0) < DIVE_COST.stamina) { this.notify(`体力不够潜水了（每次 ${DIVE_COST.stamina}）`, 'warning'); return; }
    this._diveNext = true;
    this.goToZone(zoneId);
    if (this.scene !== 'zones' && this.scene !== 'dive') { /* goToZone refused (busy) */ }
  },
});
(() => {
  const origSwitch = Game.switchScene;
  Game.switchScene = function (s) {
    if (s === 'fishing' && this._diveNext) s = 'dive';
    this._diveNext = false;
    if (s === 'dive' && !this.dive && this.canvas && this.state) this.dive = new DiveScene(this.canvas, this.state);
    if (s === 'dive') Clock.release('dive');
    return origSwitch.call(this, s);
  };
  const origTeardown = Game._teardown;
  Game._teardown = function () {
    if (this.dive) { try { this.dive.active = false; this.dive.destroy(); } catch (e) { console.warn('dive destroy failed', e); } }
    this.dive = null; this._diveNext = false; Clock.release('dive');
    return origTeardown.apply(this, arguments);
  };
  // passing out / sleeping while diving: leave the water first (net is banked, clock released)
  const origPass = Game._passOut;
  Game._passOut = function () { if (this.dive && this.dive.active) this.dive.active = false; return origPass.apply(this, arguments); };
})();

/* ---------- grandpa's diary: fragments become pages in the 外公的日记 tab ---------- */
(() => {
  if (typeof P5_DIARY === 'undefined') return;
  const at = Math.max(0, P5_DIARY.findIndex(d => d.title === '关于那条鱼'));
  const pages = DIVE_DIARY.map(d => ({
    title: d.title, body: d.body, frag: d.id,
    need: gs => !!(gs && gs.story && gs.story.dive && Array.isArray(gs.story.dive.frags) && gs.story.dive.frags.includes(d.id)),
    lock: `潜水时，在「${(FISHING_ZONES.find(z => z.id === d.zone) || {}).name || d.zone}」${Math.round(d.y / DIVE_M)} 米深处`,
  }));
  P5_DIARY.splice(at >= 0 ? at : P5_DIARY.length, 0, ...pages);
})();
