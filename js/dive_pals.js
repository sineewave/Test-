'use strict';
// AquaWorld — v3 小雪在水下：潜水装扮、摸摸鱼、喂鱼、骑海龟 / 蝠鲼、躲进海草、拍照姿势、捡宝动作
/* ============================================
   DIVE PALS & LOOKS  (loaded right after js/scenes/dive.js)
   - DIVE_OUTFITS: data-driven diving looks (Cat.draw swim `gear`). `unlock` = earned in play,
     `price` = for a later shop. The choice lives in gs.diveLook (persisted like js/aquarium.js does gs.tank).
   - DiveScene mixins: friendship (摸摸鱼 → the fish follows for a while), feeding (喂鱼 → fish gather),
     riding (骑乘 a turtle / manta that cruises by), hiding polish, interaction targets for taps / the 互动 button.
   gs.diveLook = { outfit, friends, rides, fed, pets: { type: n } }
   ============================================ */
const DIVE_OUTFITS = [
  { id: 'snorkel', name: '泳镜呼吸管', desc: '圆圆的粉色泳镜，配一根橙色呼吸管。', unlock: null, price: 0,
    look: { eyes: 'goggles', rim: '#ff8fae', rimD: '#b9557a', lens: 'rgba(205,242,255,0.26)', strap: '#3d86a8', snorkel: { tube: '#ffb44d', tubeD: '#b8701c', tip: '#ff6f6f' } } },
  { id: 'classic', name: '外公的面镜', desc: '外公当年的面镜和黄色气瓶，老派又可靠。', unlock: null, price: 0,
    look: { eyes: 'mask', tank: true } },
  { id: 'sea', name: '海蓝潜水服', desc: '海水一样的蓝色潜水服，袖口是白浪花。', unlock: { friends: 3 }, price: 600,
    look: { eyes: 'goggles', rim: '#8fe0f5', rimD: '#2f6fae', lens: 'rgba(205,242,255,0.26)', strap: '#1d4e6e', snorkel: { tube: '#ffe3a3', tubeD: '#a8873a', tip: '#5fb3c4' },
      suit: { main: '#2f84a2', dark: '#1d5a70', trim: '#bdeef2', belly: 'rgba(168,224,227,0.28)' } } },
  { id: 'sakura', name: '樱花潜水服', desc: '粉粉的樱花色，配白色泳镜。', unlock: { friends: 8 }, price: 900,
    look: { eyes: 'goggles', rim: '#ffffff', rimD: '#d97a9c', lens: 'rgba(255,230,240,0.24)', strap: '#d97a9c', snorkel: { tube: '#ffffff', tubeD: '#d97a9c', tip: '#ff9ab0' },
      suit: { main: '#f4a6c0', dark: '#d9809f', trim: '#fff0f5', belly: 'rgba(255,255,255,0.3)' } } },
  { id: 'orca', name: '虎鲸潜水服', desc: '黑白分明的虎鲸配色，骑过大家伙才敢穿。', unlock: { rides: 3 }, price: 1200,
    look: { eyes: 'goggles', rim: '#ffd45a', rimD: '#a87a1a', lens: 'rgba(205,242,255,0.26)', strap: '#26303c', snorkel: { tube: '#ffd45a', tubeD: '#a87a1a', tip: '#ff6f6f' },
      suit: { main: '#2a3442', dark: '#1a222c', trim: '#f4f6f8', belly: 'rgba(244,246,248,0.9)', spot: '#f4f6f8' } } },
  { id: 'brass', name: '复古铜盔', desc: '老式铜头盔，圆窗里露出小雪的脸。', unlock: { frags: 3 }, price: 2000,
    look: { eyes: 'helmet', brass: { a: '#ffe08a', b: '#d99a3a', c: '#7a4d18' }, suit: { main: '#8a7a5c', dark: '#6a5c44', trim: '#d9b25a', belly: 'rgba(255,240,200,0.18)' } } },
];
const DIVE_OUTFIT_DEFAULT = 'snorkel';
const DIVE_FEED_PER_DIVE = 3;       // pinches of fish food per dive
const DIVE_FRIEND_TIME = 28;        // seconds a petted fish follows you
const DIVE_FRIEND_MAX = 4;          // at most this many followers
const DIVE_PET_RANGE = 120;         // how close a fish must be to pet it (world px)
const DIVE_RIDE_RANGE = 170;        // how close a pal must be to grab on
const DIVE_RIDE_TIME = 11;          // seconds a pal lets you ride
const DIVE_RIDE_O2 = 0.5;           // oxygen use while riding (×)
const DIVE_PAL_ZONES = { coastal: 'turtle', tropical: 'turtle', ocean: 'manta' };

/** gs.diveLook, repaired / defaulted (old saves have none). */
function diveLook(gs = typeof Game !== 'undefined' ? Game.state : null) {
  if (!gs) return null;
  const d = gs.diveLook && typeof gs.diveLook === 'object' ? gs.diveLook : (gs.diveLook = {});
  if (!DIVE_OUTFITS.some(o => o.id === d.outfit)) d.outfit = DIVE_OUTFIT_DEFAULT;
  for (const k of ['friends', 'rides', 'fed']) d[k] = Math.max(0, Math.floor(Number(d[k]) || 0));
  if (!d.pets || typeof d.pets !== 'object') d.pets = {};
  return d;
}
function diveOutfit(id) { return DIVE_OUTFITS.find(o => o.id === id) || DIVE_OUTFITS[0]; }
/** Is this look unlocked? (owned via inventory `outfit_<id>` for a later shop, or earned by play) */
function diveOutfitOwned(gs, o) {
  if (!o.unlock) return true;
  if (gs && gs.inventory && gs.inventory['outfit_' + o.id] > 0) return true;
  const L = diveLook(gs) || {}, u = o.unlock;
  if (u.friends && (L.friends || 0) < u.friends) return false;
  if (u.rides && (L.rides || 0) < u.rides) return false;
  if (u.frags && (((gs && gs.story && gs.story.dive && gs.story.dive.frags) || []).length) < u.frags) return false;
  return true;
}
function diveOutfitHint(o) {
  const u = o.unlock || {};
  if (u.friends) return `和 ${u.friends} 条鱼交朋友（摸摸鱼）`;
  if (u.rides) return `骑海龟或蝠鲼 ${u.rides} 次`;
  if (u.frags) return `找到 ${u.frags} 页外公的日记`;
  return '';
}
function diveOutfitProgress(gs, o) {
  const u = o.unlock || {}, L = diveLook(gs) || {};
  if (u.friends) return `${Math.min(u.friends, L.friends || 0)}/${u.friends}`;
  if (u.rides) return `${Math.min(u.rides, L.rides || 0)}/${u.rides}`;
  if (u.frags) return `${Math.min(u.frags, ((gs.story && gs.story.dive && gs.story.dive.frags) || []).length)}/${u.frags}`;
  return '';
}

/* ---------- save / load gs.diveLook without touching save.js (same pattern as js/aquarium.js gs.tank) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.diveLook) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.diveLook = JSON.parse(JSON.stringify(gs.diveLook)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('dive look save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const look = data && data.diveLook && typeof data.diveLook === 'object' ? data.diveLook : null;
    const d = origMigrate.call(this, data);
    Game._diveLookPending = look;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._diveLookPending; this._diveLookPending = null;
    if (gs) { if (pend) gs.diveLook = pend; diveLook(gs); }
    return r;
  };
})();

/* ============================================
   DiveScene mixins
   ============================================ */
if (typeof DiveScene !== 'undefined') Object.assign(DiveScene.prototype, {
  _palsEnter() {
    diveLook(this.gs);
    this.feedLeft = DIVE_FEED_PER_DIVE; this.feed = null; this.pellets = [];
    this.pal = null; this.palNext = 12 + Math.random() * 8; this.ride = null;
    this._petScored = new Set(); this.catTrail = []; this._trailT = 0; this._ctxTg = null;
  },
  _palsCharge() { this.feedLeft = DIVE_FEED_PER_DIVE; this._petScored = new Set(); this._hudCache && (this._hudCache.feed = null); },
  _gearLook() { const L = diveLook(this.gs); return diveOutfit(L ? L.outfit : DIVE_OUTFIT_DEFAULT).look; },
  _ownedLooks() { return DIVE_OUTFITS.filter(o => diveOutfitOwned(this.gs, o)).map(o => o.id); },
  _checkLooks(before) {
    for (const o of DIVE_OUTFITS) if (!before.includes(o.id) && diveOutfitOwned(this.gs, o)) {
      Game.notify(`解锁新装扮：${o.name}！浮上水面点「换装」试试`, 'achievement');
      DiveSfx.sparkle?.();
    }
  },

  /* ---------- what can be done right now (互动 button / E) ---------- */
  _interactTarget() {
    if (this.ride) return { kind: 'letgo' };
    if (!this.charged || this.black) return null;
    const c = this.cat, p = this.pal;
    if (p && p.st === 'cruise' && Math.hypot(p.x - c.x, p.y - c.y) < DIVE_RIDE_RANGE) return { kind: 'ride', pal: p };
    let best = null, bd = DIVE_PET_RANGE;
    for (const o of this.fish) {
      if (o.flee > 0 || o.friend || (o.petCd || 0) > 0) continue;
      const d = Math.hypot(o.x - c.x, o.y - c.y); if (d < bd) { bd = d; best = o; }
    }
    return best ? { kind: 'pet', o: best } : null;
  },
  interact() {
    if (!this._isLive() || this.black || this._paused()) return false;
    const tg = this._interactTarget();
    if (!tg) { if (this.charged) this._floater('游近一条鱼，或者等海龟、蝠鲼游过来', this.cat.x, this.cat.y - 60, '#a8e0e3', 14, 1.6); return false; }
    if (tg.kind === 'letgo') return this.letGo();
    if (tg.kind === 'ride') return this.startRide(tg.pal);
    return this.petFish(tg.o);
  },
  /** A quick tap on the canvas (screen coords): pet the fish / grab the pal under the finger; while riding, let go. */
  tapAt(sx, sy) {
    if (this.black || this.photo.on) return false;
    if (this.ride) return this.letGo();
    if (!this.charged) return false;
    const cam = this.cam, z = cam.z, wx = (sx - this.W / 2) / z + cam.x, wy = (sy - this.H / 2) / z + cam.y, c = this.cat;
    const p = this.pal;
    if (p && p.st === 'cruise' && Math.hypot(wx - p.x, wy - p.y) < (p.kind === 'manta' ? 150 : 90)) {
      if (Math.hypot(p.x - c.x, p.y - c.y) < DIVE_RIDE_RANGE * 1.4) return this.startRide(p);
      this._floater(p.kind === 'manta' ? '游近一点，抓住蝠鲼！' : '游近一点，抓住海龟！', c.x, c.y - 60, '#a8e0e3', 14, 1.4); return false;
    }
    let best = null, bd = 48;
    for (const o of this.fish) { const d = Math.hypot(o.x - wx, o.y - wy); if (d < bd) { bd = d; best = o; } }
    if (!best) return false;
    if (Math.hypot(best.x - c.x, best.y - c.y) > DIVE_PET_RANGE * 1.35) { this._floater('游近一点再摸摸它', c.x, c.y - 60, '#a8e0e3', 14, 1.4); return false; }
    if (best.friend) { best.wig = 1; best.friend.t = Math.max(best.friend.t, DIVE_FRIEND_TIME * 0.6); this._hearts(best.x, best.y - 14, 3); DiveSfx.pet?.(); return true; }
    if (best.flee > 0) { this._floater('它被吓到了，慢慢靠近', c.x, c.y - 60, '#a8e0e3', 14, 1.4); return false; }
    return this.petFish(best);
  },

  /* ---------- 摸摸鱼 ---------- */
  petFish(o) {
    if (!this.charged || !o) return false;
    const c = this.cat, gs = this.gs, L = diveLook(gs), def = o.f.def;
    const before = this._ownedLooks();
    c.facing = o.x >= c.x ? 1 : -1; c.vx *= 0.4; c.vy *= 0.4;
    c.act = { k: 'reach', t: 0, dur: 0.9 }; c.expr = { k: 'pet', t: 1.8 };
    o.wig = 1; o.flee = 0; o.petCd = 2.5; o.vx *= 0.2;
    const friends = this.fish.filter(f => f.friend).sort((a, b) => a.friend.t - b.friend.t);
    if (friends.length >= DIVE_FRIEND_MAX) friends[0].friend = null;
    o.friend = { t: DIVE_FRIEND_TIME, slot: 0 };
    L.friends++; L.pets[o.f.type] = (L.pets[o.f.type] || 0) + 1;
    this.stats.pets = (this.stats.pets || 0) + 1;
    this._hearts(o.x, o.y - 12, 5);
    let pts = 0;
    if (!this._petScored.has(o.f.type) && this._petScored.size < 5) { this._petScored.add(o.f.type); pts = 2; Game._addScore?.(pts); }
    this._floater(`${def.name} 成了好朋友${pts ? `  探索 +${pts}` : ''}`, o.x, o.y - 34, '#ffc2d6', 15, 1.8, true);
    DiveSfx.pet?.();
    this._checkLooks(before);
    if (L.friends === 1) setTimeout(() => this._isLive() && Story.say?.({ who: 'captain', text: '哈，鱼也认得温柔的猫！它会跟着你游一会儿——朋友可不能用网捞哦。', ms: 4800 }), 900);
    GameBus.emit('dive:pet', o.f.type);
    Game._requestAutosave?.();
    return true;
  },
  _hearts(x, y, n) { for (let i = 0; i < n; i++) this.particles.push({ k: 'heart', x: x + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 30, vy: -30 - Math.random() * 40, r: 3 + Math.random() * 2.5, life: 1.3, max: 1.3, d: i * 0.08, col: i % 2 ? '#ff8fab' : '#ffb3c8' }); },

  /* ---------- 喂鱼 ---------- */
  feedFish() {
    if (!this._isLive() || this.black || this._paused()) return false;
    const c = this.cat;
    if (!this.charged || c.y < DIVE_SURFACE_Y) { Game.notify('潜到水下才能喂鱼哦', 'info'); return false; }
    if (this.feedLeft <= 0) { this._floater('这次带的鱼食撒完了', c.x, c.y - 60, '#ffe3a3', 14, 1.6); DiveSfx.netFull(); return false; }
    this.feedLeft--;
    c.act = { k: 'feed', t: 0, dur: 0.85, spawn: true }; c.expr = { k: 'happy', t: 1.4 };
    diveLook(this.gs).fed++;
    this._btnPulse('feed');
    GameBus.emit('dive:feed');
    return true;
  },
  _sprinkle() {
    const c = this.cat, x = c.x + c.facing * 52 * (Cat.GAME_K || 1), y = c.y - 2, /* V4-R: the 1.4× cat's paw */ n = Math.max(8, Quality.n(16));
    for (let i = 0; i < n; i++) this.pellets.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 8, vx: c.facing * (30 + Math.random() * 90) + (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 40, ph: Math.random() * 6, life: 14 + Math.random() * 3, bites: 3, r: 2.4 + Math.random() * 1.4 });
    this.feed = { x: x + c.facing * 40, y: y + 20, t: 15 };
    DiveSfx.feed?.();
  },

  /* ---------- 骑乘: a sea turtle (coastal / tropical) or a manta (ocean) cruises by ---------- */
  _palSpawn() {
    const kind = DIVE_PAL_ZONES[this.world.zone]; if (!kind) return;
    const w = this.world, vw = this.W / this.cam.z, c = this.cat;
    let dir = Math.random() < 0.5 ? 1 : -1;
    let x = this.cam.x - dir * (vw / 2 + 180);
    if (x < 200 || x > w.W - 200) { dir = -dir; x = this.cam.x - dir * (vw / 2 + 180); }
    x = Math.max(160, Math.min(w.W - 160, x));
    const y = Math.max(220, Math.min(w.floorAt(x) - 170, c.y + (Math.random() - 0.5) * 160));
    this.pal = { kind, x, y, by: y, dir, sp: kind === 'manta' ? 120 : 82, ph: Math.random() * 6, t: 0, st: 'cruise', life: 38, f: null };
    // the manta is the codex's own 蝠鲼 (same drawing, and it can be photographed); the turtle is drawn here
    const mdef = kind === 'manta' && typeof FISH_TYPES !== 'undefined' ? Object.values(FISH_TYPES).find(d => d && d.name === '蝠鲼') : null;
    if (mdef && typeof Fish !== 'undefined') { const f = new Fish(mdef.id, 'wild'); f.age = 7200; f.birthScale = 1; f.facing = f.targetFacing = dir; f.flipT = 1; this.pal.f = f; }
    this._warn(kind === 'manta' ? '一只蝠鲼滑过来了！游到它身边，点它或「骑上」' : '一只海龟游过来了！游到它身边，点它或「骑上」', 3.5);
    DiveSfx.palArrive?.();
  },
  _palUpdate(dt) {
    const w = this.world; this._palDt = dt;
    if (!this.pal) {
      if (this.charged && !this.black && DIVE_PAL_ZONES[w.zone] && (this.palNext -= dt) <= 0) this._palSpawn();
      return;
    }
    const p = this.pal, ridden = this.ride && this.ride.pal === p, vw = this.W / this.cam.z;
    p.t += dt; p.ph += dt * (ridden ? 2.4 : 1.2);
    const sp = ridden ? (p.kind === 'manta' ? 390 : 300) : p.st === 'leave' ? p.sp * 1.5 : p.sp;
    p.x += p.dir * sp * dt;
    p.y = p.by + Math.sin(p.ph * 0.6) * (ridden ? 12 : 26);
    p.by = Math.max(150, Math.min(w.floorAt(p.x) - 150, p.by));
    if (ridden) {
      const r = this.ride; r.t += dt;
      if (p.x < 240 || p.x > w.W - 240) this.letGo('到头啦，松手！');
      else if (r.t > DIVE_RIDE_TIME) this.letGo(p.kind === 'manta' ? '蝠鲼要潜下去了，松手～' : '海龟累了，松手～');
    } else if (p.st === 'cruise' && (p.t > p.life || p.x < 200 || p.x > w.W - 200)) p.st = 'leave';
    if (!ridden && (p.st === 'leave' || p.t > 6) && Math.abs(p.x - this.cam.x) > vw / 2 + 520) { this.pal = null; this.palNext = 40 + Math.random() * 25; }
  },
  startRide(p) {
    if (!p || this.ride || !this.charged || this.black) return false;
    const c = this.cat, L = diveLook(this.gs), before = this._ownedLooks();
    this.ride = { pal: p, t: 0 }; p.st = 'cruise'; this._warnT = 0;
    c.act = { k: 'ride', t: 0, dur: Infinity }; c.facing = p.dir; c.expr = { k: 'happy', t: 1.5 };
    if (this.photo.on) this.toggleCamera(false);
    L.rides++; this.stats.rides = (this.stats.rides || 0) + 1;
    this._floater(p.kind === 'manta' ? '抓住蝠鲼啦！' : '骑上海龟啦！', c.x, c.y - 60, '#ffe3a3', 17, 1.6, true);
    if (L.rides === 1) { Game._addScore?.(5); Game.notify(p.kind === 'manta' ? '第一次骑蝠鲼！探索 +5' : '第一次骑海龟！探索 +5', 'achievement'); }
    DiveSfx.rideStart?.();
    this._checkLooks(before);
    GameBus.emit('dive:ride', p.kind);
    Game._requestAutosave?.();
    return true;
  },
  letGo(why) {
    const r = this.ride; if (!r) return false;
    const c = this.cat, p = r.pal;
    this.ride = null; c.act = null;
    if (why !== true) {
      c.vx = p.dir * 180; c.vy = -40;
      this._floater(typeof why === 'string' ? why : '松手啦', c.x, c.y - 60, '#a8e0e3', 15, 1.4);
      DiveSfx.letGo?.();
    }
    p.st = 'leave'; p.by += 60;
    return true;
  },
  /** Riding: the cat lies on the pal's back; up / down nudges its course. */
  _rideStep(dt, inp) {
    const p = this.ride.pal, c = this.cat, w = this.world;
    p.by = Math.max(150, Math.min(w.floorAt(p.x) - 150, p.by + inp.y * 160 * dt));
    const off = p.kind === 'manta' ? (p.f ? { x: 2, y: -28 } : { x: -10, y: -40 }) : { x: -4, y: -44 };
    c.x = p.x + off.x * p.dir; c.y = p.y + off.y;
    c.vx = p.dir * (p.kind === 'manta' ? 390 : 300); c.vy = Math.cos(p.ph * 0.6) * 0.6 * 12 * 2.4;
    c.facing = p.dir;
    if (Math.random() < dt * 5) this.particles.push({ k: 'bub', x: p.x - p.dir * 50, y: p.y + (Math.random() - 0.5) * 30, vx: -p.dir * 40, vy: -20 - Math.random() * 30, r: 1.5 + Math.random() * 2.5, life: 2, max: 2, ph: Math.random() * 6, d: 0 });
    if ((this._whooshT = (this._whooshT || 0) - dt) <= 0) { this._whooshT = 1.6; DiveSfx.rideWhoosh?.(); }
  },

  /* ---------- per-frame: friends, food, pals, trail ---------- */
  _palsUpdate(dt) {
    const c = this.cat;
    if ((this._trailT -= dt) <= 0) { this._trailT = 0.06; this.catTrail.push({ x: c.x, y: c.y }); if (this.catTrail.length > 44) this.catTrail.shift(); }
    let slot = 0;
    for (const o of this.fish) if (o.friend) o.friend.slot = slot++;
    // the pinch of food leaves the paw mid-throw
    if (c.act && c.act.k === 'feed' && c.act.spawn && c.act.t > c.act.dur * 0.45) { c.act.spawn = false; this._sprinkle(); }
    const w = this.world;
    for (const q of this.pellets) {
      q.ph += dt; q.life -= dt;
      q.vx *= Math.exp(-2 * dt); q.vy += (16 - q.vy) * Math.min(1, dt * 1.5);
      q.x += (q.vx + Math.sin(q.ph * 2.2) * 8) * dt; q.y += q.vy * dt;
      const fl = w.floorAt(q.x) - 4; if (q.y > fl) { q.y = fl; q.vy = 0; }
    }
    this.pellets = this.pellets.filter(q => q.life > 0 && !q.eaten);
    if (this.feed) {
      this.feed.t -= dt;
      if (this.pellets.length) { let sx = 0, sy = 0; for (const q of this.pellets) { sx += q.x; sy += q.y; } this.feed.x = sx / this.pellets.length; this.feed.y = sy / this.pellets.length; }
      if (this.feed.t <= 0 || !this.pellets.length) this.feed = null;
    }
    this._palUpdate(dt);
  },
  /** The point `L` px behind the cat along the path it swam (straight out behind it when the trail is short). */
  _trailPoint(L) {
    const tr = this.catTrail, c = this.cat; let acc = 0, prev = c;
    for (let i = tr.length - 1; i >= 0; i--) {
      const q = tr[i], seg = Math.hypot(q.x - prev.x, q.y - prev.y);
      if (acc + seg >= L) { const u = (L - acc) / (seg || 1); return { x: prev.x + (q.x - prev.x) * u, y: prev.y + (q.y - prev.y) * u }; }
      acc += seg; prev = q;
    }
    return { x: prev.x - c.facing * (L - acc), y: prev.y };
  },
  /** Fish steering override: friends follow the cat's trail; hungry fish go for the food. */
  _palSteer(o, dt, calm) {
    if (o.wig > 0) o.wig = Math.max(0, o.wig - dt * 1.4);
    if (o.petCd > 0) o.petCd -= dt;
    if (o.friend) {
      o.friend.t -= dt;
      if (o.friend.t <= 0 || !this.charged || this.black) { o.friend = null; o.home = o.x; o.fy = o.y; return null; }
      // a snake of friends: each one keeps a set distance behind the cat, measured along the path it swam
      const p = this._trailPoint(50 + o.friend.slot * 38);
      const tx = p.x + Math.sin(o.ph * 1.3 + o.friend.slot) * 8, ty = p.y + 14 + Math.cos(o.ph * 1.1 + o.friend.slot * 2) * 8;
      const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(this.ride ? 480 : 400, d * 3.5);
      const vx = dx / d * sp, vy = dy / d * sp, k = Math.min(1, dt * 4); o.vx += (vx - o.vx) * k; o.vy += (vy - o.vy) * k; // snappier than wandering
      return { x: vx, y: vy };
    }
    if (this.feed && !calm) {
      const fd = this.feed; if (Math.hypot(o.x - fd.x, o.y - fd.y) > 620) return null;
      // each fish picks a pellet (by its own seed so they spread out), nibbles it, then mills around the cloud
      o.eatCd = Math.max(0, (o.eatCd || 0) - dt);
      const n = this.pellets.length, seed = (o.f.id || 0) * 7 + Math.floor(o.ph * 0.15);
      const q = n && o.eatCd <= 0 ? this.pellets[seed % n] : null;
      const a = o.ph * 0.9 + (o.f.id || 0), rr = 40 + ((o.f.id || 0) % 5) * 14;
      const tx = q ? q.x : fd.x + Math.cos(a) * rr, ty = q ? q.y : fd.y + Math.sin(a) * rr * 0.6;
      if (q && Math.hypot(q.x - o.x, q.y - o.y) < 16) { if (--q.bites <= 0) q.eaten = true; o.wig = 0.6; o.eatCd = 1.4 + Math.random(); }
      const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(o.sp * 2.6, d * 3);
      return { x: dx / d * sp, y: dy / d * sp };
    }
    return null;
  },

  /* ---------- drawing ---------- */
  _drawPalsUnder(ctx) {
    const p = this.pal;
    if (p) {
      const vw = this.W / this.cam.z;
      if (Math.abs(p.x - this.cam.x) < vw / 2 + 260) {
        if (p.f && typeof drawFish === 'function') {
          const f = p.f, sc = f.def.size.w > 140 ? 1.25 : 1.5; f.targetFacing = p.dir; f.vx = (this.ride && this.ride.pal === p ? 390 : p.sp) / 90;
          ctx.save(); ctx.translate(p.x, p.y); ctx.scale(sc, sc); f.x = 0; f.y = 0; drawFish(ctx, f, this._palDt || 0.016); ctx.restore(); f.x = p.x; f.y = p.y;
        } else if (p.kind === 'manta') this._drawManta(ctx, p);
        else this._drawTurtle(ctx, p);
      }
    }
    // food pellets
    if (this.pellets.length) {
      ctx.fillStyle = '#ffc878'; ctx.strokeStyle = 'rgba(110,60,20,0.7)'; ctx.lineWidth = 1;
      for (const q of this.pellets) { ctx.globalAlpha = Math.min(1, q.life / 2); ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // friendship trail: a dotted sparkle line from the cat back to the last friend + a heart over each friend
    let far = -1; for (const o of this.fish) if (o.friend) far = Math.max(far, o.friend.slot);
    if (far >= 0) {
      const Lmax = 50 + far * 38, step = Quality.level === '低' ? 24 : 12;
      for (let L = 20, i = 0; L <= Lmax; L += step, i++) {
        const q = this._trailPoint(L), a = 0.55 * (1 - L / (Lmax + 30)) * (0.6 + 0.4 * Math.sin(this.t * 5 + i));
        ctx.fillStyle = `rgba(255,205,225,${a.toFixed(3)})`; ctx.beginPath(); ctx.arc(q.x, q.y + 14, 1.6 + (i % 3 === 0 ? 0.9 : 0), 0, Math.PI * 2); ctx.fill();
      }
      for (const o of this.fish) if (o.friend) {
        const hy = o.y - 24 + Math.sin(this.t * 3 + o.friend.slot) * 2.5, s = 3.6, a = Math.min(1, o.friend.t / 3);
        ctx.globalAlpha = 0.85 * a; ctx.fillStyle = '#ff8fab'; ctx.beginPath();
        ctx.moveTo(o.x, hy + s * 0.9); ctx.bezierCurveTo(o.x - s * 1.6, hy - s * 0.2, o.x - s * 0.7, hy - s * 1.4, o.x, hy - s * 0.5);
        ctx.bezierCurveTo(o.x + s * 0.7, hy - s * 1.4, o.x + s * 1.6, hy - s * 0.2, o.x, hy + s * 0.9); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
    // a soft ring on what the 互动 button would act on
    const tg = this._ctxTg;
    if (tg && (tg.kind === 'pet' || tg.kind === 'ride')) {
      const o = tg.kind === 'pet' ? tg.o : tg.pal, r = tg.kind === 'pet' ? 26 : 70;
      ctx.strokeStyle = `rgba(255,214,230,${(0.45 + 0.25 * Math.sin(this.t * 5)).toFixed(3)})`; ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * 0.7, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  },
  _drawTurtle(ctx, p) {
    const fl = Math.sin(p.ph * 2.4);
    const flip = (x, y, ang, len, wid, fill, line) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(0, -wid * 0.5); ctx.quadraticCurveTo(len * 0.55, -wid * 1.05, len, 0); ctx.quadraticCurveTo(len * 0.5, wid * 0.7, 0, wid * 0.5); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,230,0.22)'; ctx.beginPath(); ctx.arc(len * 0.35, -wid * 0.15, wid * 0.18, 0, Math.PI * 2); ctx.arc(len * 0.62, -wid * 0.05, wid * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.dir * 1.25, 1.25); ctx.rotate(Math.sin(p.ph * 1.2) * 0.04);
    flip(-36, 6, 2.75 + fl * 0.2, 22, 9, '#5f7f40', '#2f4220');            // far rear
    flip(24, 2, 2.3 + fl * 0.45, 40, 13, '#5f7f40', '#2f4220');            // far front
    // head + neck
    ctx.fillStyle = '#93b260'; ctx.strokeStyle = '#3f5a2a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(46, 4, 13, 8.5, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(60, 1, 14, 10.5, 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(60,90,40,0.35)'; for (const [a, b] of [[56, -4], [62, -6], [52, 2]]) { ctx.beginPath(); ctx.arc(a, b, 1.8, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#1d2a14'; ctx.beginPath(); ctx.arc(65, -1.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(65.8, -2.4, 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3f5a2a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(67, 4, 4.5, 0.2, 1.3); ctx.stroke();
    // shell
    const g = ctx.createLinearGradient(0, -32, 0, 12); g.addColorStop(0, '#b48a44'); g.addColorStop(1, '#6a4a22');
    ctx.beginPath(); ctx.moveTo(-50, 8); ctx.bezierCurveTo(-46, -32, 38, -36, 46, 6); ctx.quadraticCurveTo(0, 16, -50, 8); ctx.closePath();
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#3e2a12'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(62,42,18,0.55)'; ctx.lineWidth = 1.6; ctx.fillStyle = 'rgba(230,200,120,0.18)';
    for (let i = -2; i <= 2; i++) {
      const cx = i * 17 - 2, cy = -12 + Math.abs(i) * 4, r = 9;
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + Math.PI / 6; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8); } ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#e3d39a'; ctx.strokeStyle = '#8a7a4a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(-2, 10, 42, 4.6, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-34, -14); ctx.quadraticCurveTo(-10, -30, 18, -26); ctx.stroke();
    flip(-34, 9, 2.6 - fl * 0.2, 22, 9, '#7f9f50', '#3f5a2a');             // near rear
    flip(26, 8, 2.5 - fl * 0.45, 44, 14, '#8fae5a', '#3f5a2a');             // near front paddle
    ctx.restore();
  },
  _drawManta(ctx, p) {
    const fl = Math.sin(p.ph * 1.7);
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.dir * 1.8, 1.8);
    // tail
    ctx.strokeStyle = '#1a2c3c'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-44, 0); ctx.quadraticCurveTo(-90, 6 + fl * 6, -128, 2 - fl * 8); ctx.stroke();
    // far wing (behind, rising and falling)
    ctx.fillStyle = '#2a4c68'; ctx.strokeStyle = '#0e1c28'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(34, -5); ctx.quadraticCurveTo(4, -44 + fl * 26, -26, -70 + fl * 44); ctx.quadraticCurveTo(-30, -32, -46, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
    // body
    const g = ctx.createLinearGradient(0, -16, 0, 14); g.addColorStop(0, '#4a7aa0'); g.addColorStop(1, '#1d3448');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 52, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(210,228,238,0.5)'; ctx.beginPath(); ctx.ellipse(10, -8, 10, 3.2, -0.3, 0, Math.PI * 2); ctx.ellipse(-8, -9, 9, 3, 0.3, 0, Math.PI * 2); ctx.fill();
    // cephalic fins + eye
    ctx.fillStyle = '#24425c';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(54, s * 6, 9, 3.6, s * 0.35 + Math.sin(p.ph * 3) * 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#0b141c'; ctx.beginPath(); ctx.arc(42, -4, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(42.7, -4.7, 0.8, 0, Math.PI * 2); ctx.fill();
    // near wing (toward the viewer): white belly shows on the up-stroke
    const wy = 60 - fl * 46;
    const ng = ctx.createLinearGradient(0, 0, 0, Math.max(10, wy)); ng.addColorStop(0, '#3f6d92'); ng.addColorStop(1, fl > 0.1 ? '#e6f0f5' : '#2c5070');
    ctx.fillStyle = ng; ctx.beginPath(); ctx.moveTo(36, 5); ctx.quadraticCurveTo(6, wy * 0.6, -22, wy); ctx.quadraticCurveTo(-30, wy * 0.35, -48, 4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#0e1c28'; ctx.stroke();
    ctx.strokeStyle = 'rgba(230,242,248,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(30, 7); ctx.quadraticCurveTo(4, wy * 0.6 + 3, -20, wy - 3); ctx.stroke();
    ctx.restore();
  },
  /** Hiding: a few swaying blades drawn over the cat (or dark roots); rocks just shade it. */
  _drawHideCover(ctx, h) {
    const c = this.cat, t = this.t, k = c.hideK;
    if (h.rock || h.wreck || k < 0.05) return;
    const root = !!h.root, kind = h.plant && h.plant.kind;
    const col = root ? ['#5a4630', '#2e2418'] : kind === 'reed' ? ['#7a9a50', '#3a5228'] : ['#3f8a5f', '#1f4a32'];
    ctx.save(); ctx.globalAlpha = 0.88 * k;
    const n = Quality.level === '低' ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const bx = c.x - 46 + i * (92 / (n - 1)) + Math.sin(i * 2.1) * 6, by = c.y + 44, hh = 64 + (i % 3) * 14, sw = Math.sin(t * 1.3 + i * 1.7) * 9;
      const g = ctx.createLinearGradient(0, by - hh, 0, by); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bx - 4.5, by);
      if (root) { ctx.lineTo(bx - 3, by - hh); ctx.lineTo(bx + 3, by - hh); ctx.lineTo(bx + 4.5, by); }
      else { ctx.quadraticCurveTo(bx + sw * 0.5 - 7, by - hh * 0.55, bx + sw, by - hh); ctx.quadraticCurveTo(bx + sw * 0.5 + 7, by - hh * 0.5, bx + 4.5, by); }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  },

  /* ---------- HUD: 互动 button label, food count ---------- */
  _hudPals(el, C) {
    const tg = this._ctxTg = this._interactTarget();
    const kind = tg ? tg.kind : '';
    if (C.act !== kind) {
      C.act = kind;
      const b = el.querySelector('.dv-btn-act');
      if (b) {
        b.classList.toggle('hidden', !kind);
        const lab = { pet: ['heart', '摸摸'], ride: ['wave', '骑上'], letgo: ['back', '松手'] }[kind];
        if (lab) { b.querySelector('.ico')?.remove(); b.insertAdjacentHTML('afterbegin', icon(lab[0], 24)); b.querySelector('span').textContent = lab[1]; b.dataset.kind = kind; b.setAttribute('aria-label', `${lab[1]}（E）`); this._btnPulse('act'); }
      }
    }
    if (C.feed !== this.feedLeft) {
      C.feed = this.feedLeft;
      const b = el.querySelector('.dv-btn-feed');
      if (b) { b.querySelector('.dv-cnt').textContent = this.feedLeft; b.classList.toggle('empty', this.feedLeft <= 0); }
    }
  },

  /* ---------- 换装 ---------- */
  openLooks() {
    if (!this._isLive()) return;
    const gs = this.gs, L = diveLook(gs);
    const card = UIManager.p5Modal(`
      <div class="dvl"><h3 class="dvl-title">${icon('palette', 20)}潜水装扮</h3>
        <p class="dvl-sub">摸摸鱼交朋友、骑海龟和蝠鲼、寻找外公的日记，都能解锁新装扮。</p>
        <div class="dvl-grid">${DIVE_OUTFITS.map(o => { const own = diveOutfitOwned(gs, o); return `
          <button class="dvl-card${o.id === L.outfit ? ' on' : ''}${own ? '' : ' locked'}" data-id="${o.id}"${own ? '' : ' aria-disabled="true"'}>
            <canvas width="240" height="150"></canvas><b>${_esc(o.name)}</b>
            <small>${own ? _esc(o.desc) : `${icon('lock', 12)}${_esc(diveOutfitHint(o))} · ${diveOutfitProgress(gs, o)}`}</small></button>`; }).join('')}</div>
        <div class="p5c-actions"><button class="btn btn-primary dvl-close">好了</button></div></div>`, 'dvl-card-modal', { dismissable: true });
    if (!card) return;
    const paint = () => card.querySelectorAll('.dvl-card').forEach(b => {
      const cv = b.querySelector('canvas'), x = cv.getContext('2d'), o = diveOutfit(b.dataset.id);
      x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 120, 75);
      Cat.draw(x, 56, 42, { pose: 'swim', t: performance.now() / 1000, scale: 0.92, facing: 1, paddle: 0.5, phase: performance.now() / 1000 * 6, gear: o.look, expr: b.classList.contains('on') ? 'happy' : null, tint: b.classList.contains('locked') ? 'rgba(10,28,44,0.55)' : null });
    });
    paint();
    let raf = 0; const loop = () => { if (!card.isConnected || document.getElementById('p5-modal').classList.contains('hidden')) return; paint(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    card.querySelectorAll('.dvl-card').forEach(b => b.onclick = () => {
      const o = diveOutfit(b.dataset.id);
      if (!diveOutfitOwned(gs, o)) { Game.notify(`还没解锁：${diveOutfitHint(o)}`, 'info'); return; }
      L.outfit = o.id;
      card.querySelectorAll('.dvl-card').forEach(x => x.classList.toggle('on', x === b));
      DiveSfx.pose?.(); Game._requestAutosave?.();
    });
    card.querySelector('.dvl-close').onclick = () => { cancelAnimationFrame(raf); UIManager.p5CloseModal(); };
  },
});
