'use strict';
// AquaWorld — V6 play tweaks from the iPad playtest:
//  1. Rod fishing: the fish you can see matter. A cast that lands near a visible fish gives that species a real
//     chance to be the one that bites (the shiny already had this; now every fish does, weaker for rarer fish).
//     Before, every bite was rolled from the zone pool and the swimming fish were only scenery.
//  2. Diving: riding a turtle / manta is slower and lasts longer (it turns at the edge of the map instead of
//     dropping you), and the camera focuses faster while riding so you can actually take photos on the ride.

/* ---------- 1. aim at the fish you want ---------- */
const AIM = {
  lure: { common: 0.85, uncommon: 0.78, rare: 0.55, legendary: 0.3 }, // chance per try that the aimed fish takes the bait (V6.1: was 0.6/0.5/0.32/0.18)
  tries: 2,           // a hesitant fish gets a second look before another fish can come
  radius: 0.11,       // × screen width (min 100 px): how close the bobber must land
};
if (typeof FishingScene !== 'undefined') {
  const P = FishingScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; if (typeof o !== 'function') return; P[name] = function (...a) { return fn.call(this, o, a); }; };
  wrap('_landBobber', function (o, a) {
    const r = o.apply(this, a);
    this._aimLure = null; this._aimTry = 0;
    const b = this.bobber;
    if (!b || this.debugSpecies || this._shinyLure || !Array.isArray(this.ambient)) return r; // the shiny keeps its own stronger pull
    const G = this._geo(), R = Math.max(100, G.W * AIM.radius);
    let best = null, bd = 1e9;
    for (const f of this.ambient) {
      if (!f || f._shiny || !f.def || f.x < 0 || f.x > G.W) continue;
      const d = Math.hypot(f.x - b.x, (f.y - b.hookY) * 0.6);
      if (d < R && d < bd) { bd = d; best = f; }
    }
    if (best) {
      this._aimLure = best;
      // it noticed the bait: show its name, so the player learns that aiming works
      if (typeof this._floater === 'function') this._floater(`${best.def.name} 注意到鱼饵了`, b.x, b.y - 46, '#d8f3ff', 14, 1.4);
      this._noticeAt = Math.min(this._noticeAt, this.t + 1.2 + Math.random() * 1.2);
    }
    return r;
  });
  wrap('_notice', function (o, a) {
    const f = this._aimLure; this._aimLure = null;
    const boss = typeof BossFight !== 'undefined' && BossFight.retryDef && BossFight.retryDef(this);
    const p = f && f.def ? (AIM.lure[f.def.rarity] ?? 0.4) : 0;
    if (f && !boss && !this.debugSpecies && this.ambient.includes(f) && Math.random() >= p) {
      // V6.1: it hesitates — sniffs the bait and circles back once, instead of a random fish stealing the hook at once
      this._aimTry = (this._aimTry || 1) + 1;
      if (this._aimTry <= AIM.tries) {
        this._aimLure = f; this._noticeAt = this.t + 1.6 + Math.random();
        f.vx = (this.bobber && this.bobber.x > f.x ? 1 : -1) * Math.abs(f.vx || 20); f.targetFacing = Math.sign(f.vx); f.flipT = 0;
        if (typeof this._floater === 'function' && this.bobber) this._floater(`${f.def.name} 犹豫了一下…`, this.bobber.x, this.bobber.y - 46, '#d8f3ff', 14, 1.4);
        return;
      }
      if (typeof this._floater === 'function' && this.bobber) this._floater(`${f.def.name} 游走了`, this.bobber.x, this.bobber.y - 46, '#9fbac2', 13, 1.3);
    }
    this._aimTry = 0;
    if (!f || boss || this.debugSpecies || !this.ambient.includes(f) || Math.random() >= p) return o.apply(this, a);
    this.debugSpecies = f.type;
    let r; try { r = o.apply(this, a); } finally { this.debugSpecies = null; }
    const bt = this.biter;
    if (bt && bt.type === f.type) { // the very fish you aimed at swims to the hook
      bt.x = f.x; bt.y = bt.baseY = f.y; bt.birthScale = f.birthScale; if (f.genes) bt.genes = f.genes; if (f.colorVariant) bt.colorVariant = f.colorVariant;
      bt.facing = bt.targetFacing = f.facing; bt.flipT = 1;
      this.ambient.splice(this.ambient.indexOf(f), 1);
      this.stats.aimed = (this.stats.aimed || 0) + 1;
    }
    return r;
  });
}

/* ---------- 2. a longer, calmer ride you can photograph from ---------- */
if (typeof DiveScene !== 'undefined') {
  const D = DiveScene.prototype;
  const RIDE = { speed: { turtle: 290, manta: 340 }, time: 18 }; // still faster than swimming (270), a bit calmer than before (300 / 390)
  try { if (typeof DIVE_RIDE_TIME !== 'undefined') { /* const in dive_pals.js: enforced below via the update wrap */ } } catch (e) {}
  const oUpd = D._palsUpdate;
  if (typeof oUpd === 'function') D._palsUpdate = function (dt, ...rest) {
    const r = this.ride, p = r && r.pal;
    if (p) {
      // slow the pal down: dive_pals moves it at 300 / 390 px/s; undo the difference after its step
      const x0 = p.x, t0 = r.t, w = this.world;
      const res = oUpd.call(this, dt, ...rest);
      if (this.ride && this.ride.pal === p) {
        const want = RIDE.speed[p.kind] || 290;
        p.x = x0 + p.dir * want * dt;
        // turn around near the map edge instead of being dropped
        if ((p.dir < 0 && p.x < 380) || (p.dir > 0 && p.x > w.W - 380)) { p.dir = -p.dir; this.cat.facing = p.dir; }
        // keep the ride going up to RIDE.time (dive_pals lets go at its own 11 s)
        this.ride.t = t0 + dt;
      }
      return res;
    }
    return oUpd.call(this, dt, ...rest);
  };
  // dive_pals drops you at 11 s or at the edge; block those early let-gos while a ride is younger than RIDE.time
  const oLet = D.letGo;
  if (typeof oLet === 'function') D.letGo = function (why, ...rest) {
    const r = this.ride;
    if (r && why !== true && typeof why === 'string' && r.t < RIDE.time && /到头|累了|潜下去/.test(why)) return false;
    if (r && r.t >= RIDE.time && typeof why === 'string' && /到头/.test(why)) why = r.pal.kind === 'manta' ? '蝠鲼要潜下去了，松手～' : '海龟累了，松手～';
    return oLet.call(this, why, ...rest);
  };
  const oRide = D._rideStep;
  if (typeof oRide === 'function') D._rideStep = function (dt, inp) {
    const res = oRide.call(this, dt, inp);
    const p = this.ride && this.ride.pal;
    if (p) { this.cat.vx = p.dir * (RIDE.speed[p.kind] || 290); if (this.ride.t >= RIDE.time) this.letGo(p.kind === 'manta' ? '蝠鲼要潜下去了，松手～' : '海龟累了，松手～'); }
    return res;
  };
  // the camera focuses twice as fast while riding (targets drift through the frame quicker)
  const oPhoto = D._updatePhoto;
  if (typeof oPhoto === 'function') D._updatePhoto = function (dt) { return oPhoto.call(this, this.ride && this.photo && this.photo.on ? dt * 2 : dt); };
}

/* ---------- 3. driftwood for 小鲸号 also turns up while diving (V6: players who prefer diving got stuck at 2/5) ---------- */
if (typeof DiveScene !== 'undefined' && typeof Chapter3 !== 'undefined') {
  const D = DiveScene.prototype;
  const tryScrap = (sc, why) => {
    try {
      const c = Chapter3.s; if (!c || c.stage !== 'repair' || (c.scrap || 0) >= CH3_REPAIR.scrap) return;
      const zone = sc.world && sc.world.zone; if (!CH3_REPAIR.scrapZones.includes(zone)) return;
      sc._v6scrap = sc._v6scrap || {}; if (sc._v6scrap[why]) return; // at most one per dive from each source
      c.dry = (c.dry || 0) + 1;
      if (Math.random() >= (CH3_REPAIR.diveChance || 0.5) && c.dry < CH3_REPAIR.scrapPity) return;
      sc._v6scrap[why] = 1;
      const item = Chapter3.addScrap(null);
      if (item && sc._floater && sc.cat) sc._floater(`捡到一块${item.name}！`, sc.cat.x, sc.cat.y - 70, '#ffd98a', 17, 1.8, true);
    } catch (e) { /* the boat quest is a bonus here */ }
  };
  const oOpen = D._openChest;
  if (typeof oOpen === 'function') D._openChest = function (c, ...r) { const res = oOpen.call(this, c, ...r); if (this.charged) tryScrap(this, 'chest'); return res; };
  const oEnd = D._endDive;
  if (typeof oEnd === 'function') D._endDive = function (...a) { if (this.charged && this.bag && this.bag.length) tryScrap(this, 'net'); const r = oEnd.apply(this, a); this._v6scrap = null; return r; };
}

/* ---------- 4. the dive film roll belongs to one game: clear it on new game / load (V6 fix) ---------- */
if (typeof Game !== 'undefined' && typeof Game._p5InitState === 'function') {
  const oInit = Game._p5InitState;
  Game._p5InitState = function () { try { if (typeof DiveRoll !== 'undefined') DiveRoll.clear(); } catch (e) { /* album optional */ } return oInit.apply(this, arguments); };
}

/* ---------- 5. nicer fish linger, and the cast distance tells you what to expect (V6.1) ---------- */
if (typeof FishingScene !== 'undefined') {
  const P = FishingScene.prototype;
  const oUpd = P.update;
  if (typeof oUpd === 'function') P.update = function (dt, ...rest) {
    const r = oUpd.call(this, dt, ...rest);
    try {
      const G = this._geo && this._geo(); if (!G || !Array.isArray(this.ambient)) return r;
      for (const f of this.ambient) {
        if (!f || !f.def || f.def.rarity === 'common' || f._shiny) continue;
        // uncommon+ fish patrol: they turn back at the screen edge a few times before swimming off
        if (f._laps == null) f._laps = f.def.rarity === 'uncommon' ? 1 : f.def.rarity === 'rare' ? 2 : 3;
        const left = (G.dockW || 0) + 40, right = G.W - 40;
        if (f._laps > 0 && ((f.vx < 0 && f.x < left) || (f.vx > 0 && f.x > right))) { f.vx = -f.vx; f.targetFacing = Math.sign(f.vx) || 1; f.flipT = 0; f._laps--; }
      }
    } catch (e) { /* scenery only */ }
    return r;
  };
  const oLand = P._landBobber;
  if (typeof oLand === 'function') P._landBobber = function (...a) {
    const r = oLand.apply(this, a);
    try {
      const b = this.bobber; if (!b || this._aimLure || this._shinyLure) return r;
      const s = this.stats || (this.stats = {}); s._distHints = (s._distHints || 0) + 1;
      if (s._distHints <= 6 && typeof this._floater === 'function') { // only the first few casts of a visit: a gentle lesson
        const t = b.df > 0.7 ? '远投 · 稀有鱼更容易出现' : b.df < 0.3 ? '近岸 · 常见鱼多，咬得快' : '中距离 · 什么都可能';
        this._floater(t, b.x, b.y - 40, '#bfe3e2', 13, 1.5);
      }
    } catch (e) { /* hint only */ }
    return r;
  };
}

/* ---------- 6. fish sizes in the home tank follow real body length (V6.1) ----------
   Species art is drawn at sizes that are too close together (a clownfish 68 px, a goldfish 80 px). In the tank each fish
   is scaled so an adult's width ≈ 20.8 × (real length in cm)^0.45: tiny fish stay readable, big ones are clearly big.
   Big species (≥ 60 cm) also never look smaller than 70 % of adult, even when freshly caught or born. */
const REAL_CM = { 1: 20, 2: 9, 3: 30, 4: 25, 5: 15, 6: 15, 7: 60, 8: 18, 9: 6, 10: 150, 11: 90, 12: 25, 13: 4, 14: 50, 15: 22, 16: 6,
  17: 20, 18: 25, 19: 60, 20: 180, 21: 100, 22: 450, 23: 30, 24: 10, 25: 80, 26: 45, 27: 30, 28: 18, 29: 75, 30: 300, 31: 40, 32: 70,
  33: 50, 34: 80, 35: 50, 36: 3.5, 37: 30, 38: 300, 39: 20, 40: 30, 41: 50, 42: 150, 43: 35, 44: 18, 45: 30, 46: 80, 47: 40, 48: 50,
  49: 120, 50: 30, 51: 120, 52: 180, 53: 250, 54: 400, 55: 300, 56: 35, 57: 8, 58: 800, 59: 180, 60: 1200, 61: 20, 62: 25, 63: 35,
  64: 150, 65: 140, 66: 35, 67: 80, 68: 400, 69: 6, 70: 30, 71: 15, 72: 75, 73: 30, 74: 200, 75: 60, 76: 40, 77: 120, 78: 50, 79: 600, 80: 1500 };
const FishSize = {
  A: 20.8, EXP: 0.45, MAX_W: 185, K_MIN: 0.55, K_MAX: 1.8,
  /** Multiplier on a fish's drawn size so its adult width matches its real length. */
  speciesK(f) {
    const d = f && f.def; if (!d || !d.size) return 1;
    const cm = REAL_CM[d.id]; if (!cm) return 1;
    const want = Math.min(this.MAX_W, this.A * Math.pow(cm, this.EXP));
    return Math.max(this.K_MIN, Math.min(this.K_MAX, want / Math.max(d.size.w, d.size.h || 0))); // body length = the longer side (seahorses stand upright)
  },
  /** Young big fish: never below 70 % of adult on screen. */
  youthK(f) {
    const cm = f && f.def && REAL_CM[f.def.id]; if (!cm || cm < 60) return 1;
    const bs = f.birthScale || 0.6, gsc = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
    return gsc < 0.7 ? 0.7 / gsc : 1;
  },
  k(f) { return this.speciesK(f) * this.youthK(f); },
};
if (typeof TankScene !== 'undefined') {
  const T = TankScene.prototype;
  const oP7 = T._p7DrawFish;
  if (typeof oP7 === 'function') T._p7DrawFish = function (ctx, f, dt, fs) { return oP7.call(this, ctx, f, dt, (fs || 1) * FishSize.k(f)); };
}
