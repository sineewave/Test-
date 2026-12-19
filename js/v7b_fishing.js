'use strict';
// AquaWorld — V7-B 钓鱼手感：咬钩更快、普通鱼「快速收线」、鱼群点、连钓连击、上鱼特效、轻量渔获卡、大丰收
/* ==========================================================================
   V7-B — FISHING FEEL (docs/PLAN_V7.md §2 B). Rod fishing should be snappy: over the same 5 minutes it should
   land about as much as diving, and stay the place to pick species / sizes and hunt rares.
   Loaded after every other FishingScene wrap (v6r_reveal.js), so these wraps are the outermost ones.
   Two tiny hooks in js/scenes/fishing.js, both marked // V7-B: the base wait before a bite (V7Fish.baseWait)
   and the landing leap's duration (this._landDur).

   1. Bites: the wait before a fish notices the bait is ~0.35–1.5 s (was 0.8–3.4 s, and 14 % of casts sat
      9–15 s); a quiet cast (4 %) waits 3.5–5.5 s. The fish swims in from close by (~0.8 s), commons nibble
      0–1 times (rares 1–2) and each nibble is shorter. After a 太早 / 太晚 the next fish comes sooner.
   2. Hook window: commons ×1.5, uncommons ×1.25 (capped at 0.95 s); rares and legends are unchanged.
      The perfect zone stays the first 30 % of the window.
   3. 快速收线 (V7QuickFight, the FishFight interface): commons always, uncommons most of the time
      (QUICK.uncommon) and every fish from a 鱼群点 land with ~1–2 s of holding (or tapping). A simple tension
      bar that only fails if you let go for QUICK.slack seconds. Rares / legends / a 75 %-roll uncommon keep the
      real fight and get 「大家伙！」; 巨物 (js/boss.js) are untouched.
   4. 鱼群点: every HOT.every s of fishing time a shoal boils the surface (bubbles, jumping fry, splashes, birds
      diving by day, glowing plankton at night) for HOT.life s. A cast that lands in it bites almost at once,
      the bite is usually the shoal's species (picked through _pickSpecies, so zone / season / time / weather
      / events all apply) and a quick catch from it can be a double (HOT.double). It fades after HOT.bites bites.
   5. 连钓: landings within COMBO.gap s of fishing time build a streak; from the 2nd catch each one pays
      COMBO.step × (n − 1) of its sell value as a coin bonus (×1.1, ×1.2 … capped at COMBO.cap). Bonus coins
      (streaks + 大丰收) share a daily cap (COMBO.dayCap × the V6-N 难度 caps multiplier). A lost fish or a
      missed bite ends the streak. HUD badge under the stamina pill.
   6. Juice: quick catches flip out of the water in 0.6 s with a splash, a coin / score pop and a chime; a common
      or uncommon you already have (not a variant / shiny / trophy) gets a compact card that keeps itself
      after CARD.secs (tap it to keep at once, its 放生 button to release, or press on the water to keep it and charge the next cast); new species, rares and
      specials get the full card. 10 catches in one visit → 「大丰收！」 (+HARVEST.coins, once a visit).
   Skills (V7-C) and goals (V7-E) hook here: V7Fish.mult (all 1 by default) and the GameBus events
   'fishing:quick' (type), 'fishing:bigfight' (type), 'fishing:hotspot' (type), 'fishing:hotbite' (type),
   'fishing:double' (type), 'fishing:combo' (n, mult, coins), 'fishing:harvest' (n).
   State: gs.v7b = { v, bestCombo, harvests, quick, bigFights, hotBites, doubles, bonusDay, bonusCoins }
   (SaveSystem hooks, the js/day.js pattern; old saves load with zeros). Trolling (远洋渔场) is left alone.
   ========================================================================== */
const V7FISH_C = {
  WAIT: { quiet: 0.04, quietS: [3.5, 5.5], s: [0.35, 1.5], again: 0.4 },   // s before a fish notices the bait (× gear, zone, events)
  BITE: { approach: 0.8, start: 150, nibK: 0.6, nibbles: { common: [0, 1], uncommon: [1, 1], rare: [1, 2], legendary: [2, 2] } },
  WINDOW: { common: 1.5, uncommon: 1.25, rare: 1, legendary: 1, max: 0.95 },
  QUICK: { uncommon: 0.75, rare: 0, reel: [1.0, 1.35], size: 0.45, tap: 0.14, slack: 3.5, land: 0.6 },
  HOT: { first: [12, 22], every: [30, 48], life: [22, 30], bites: 5, radius: 0.075, rmin: 56, bite: [0.2, 0.5], shoal: 0.75, double: 0.3 },
  COMBO: { gap: 30, step: 0.1, cap: 1.3, dayCap: 150 },
  HARVEST: { at: 10, coins: 30 },
  CARD: { secs: 1.7 },
};
const _V7_RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
const _v7rr = ([a, b]) => a + Math.random() * (b - a);

const V7Fish = {
  C: V7FISH_C,
  /** Skill hooks (V7-C): multiply these. bite < 1 = faster bites; window / perfect > 1 = wider hook / perfect window;
      quickChance > 1 = more uncommons (and, above 0, rares) land with 快速收线; hotspot > 1 = shoals more often;
      double > 1 = more double catches; combo > 1 = a bigger streak bonus step; nibble < 1 = shorter nibbles. */
  mult: { bite: 1, nibble: 1, window: 1, perfect: 1, quickChance: 1, hotspot: 1, double: 1, combo: 1 },
  hotspotsOn: true, // tests of older systems switch the shoals off for deterministic baskets

  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  st(gs = this.gs()) {
    if (!gs) return null;
    const s = gs.v7b && typeof gs.v7b === 'object' && !Array.isArray(gs.v7b) ? gs.v7b : (gs.v7b = {});
    s.v = 1;
    for (const k of ['bestCombo', 'harvests', 'quick', 'bigFights', 'hotBites', 'doubles', 'bonusDay', 'bonusCoins']) s[k] = Math.max(0, Math.floor(Number(s[k]) || 0));
    return s;
  },
  day() { try { return Clock.state().day || 1; } catch (e) { return 1; } },

  /** Base seconds before a fish notices the bait (fishing.js multiplies by gear, zone and events). */
  baseWait() {
    const W = V7FISH_C.WAIT;
    return (Math.random() < W.quiet ? _v7rr(W.quietS) : _v7rr(W.s)) * this.mult.bite;
  },
  /** Streak multiplier for the n-th catch in a row (1 for the first). */
  comboMult(n) { return n <= 1 ? 1 : Math.min(V7FISH_C.COMBO.cap, 1 + V7FISH_C.COMBO.step * this.mult.combo * (n - 1)); },
  /** Daily cap on bonus coins (streaks + 大丰收), scaled like the other V6-N caps. */
  bonusCap() { const k = typeof V6N !== 'undefined' && V6N.diff ? V6N.diff().caps || 1 : 1; return Math.round(V7FISH_C.COMBO.dayCap * k); },
  bonusLeft(gs = this.gs()) { const s = this.st(gs); if (!s) return 0; if (s.bonusDay !== this.day()) { s.bonusDay = this.day(); s.bonusCoins = 0; } return Math.max(0, this.bonusCap() - s.bonusCoins); },
  /** Pay bonus coins within the daily cap. Returns what was paid. */
  award(n, gs = this.gs()) {
    n = Math.max(0, Math.round(n)); if (!n || !gs) return 0;
    const pay = Math.min(n, this.bonusLeft(gs)); if (!pay) return 0;
    this.st(gs).bonusCoins += pay; gs.coins += pay;
    try { UIManager.updateHUD?.(); } catch (e) { /* */ }
    return pay;
  },
  /** Does this hooked fish land with 快速收线? */
  quickFor(sc, f) {
    if (!f || !f.def) return false;
    if (f._shiny) return false;                                   // a shiny is worth a real fight
    const r = _V7_RANK[f.def.rarity] || 0;
    if (f._v7shoal && r <= 1) return true;
    if (r === 0) return true;
    const p = r === 1 ? V7FISH_C.QUICK.uncommon : r === 2 ? V7FISH_C.QUICK.rare : 0;
    return Math.random() < Math.min(1, p * this.mult.quickChance);
  },
  /** Compact (auto-closing) catch card? Commons / uncommons you already have, nothing special about them. */
  compactFor(sc, f, info) {
    if (!f || !f.def || !info) return false;
    if ((_V7_RANK[f.def.rarity] || 0) > 1 || info.isNew || info.isSpecial || f._shiny || f._v7trophy) return false;
    if (sc._boss || (sc.fight && sc.fight.boss)) return false;
    const gs = sc.gs;
    if (gs.basket.length >= _FISHING_BASKET_CAP && !(typeof Keep !== 'undefined' && Keep.quickSellable(f))) return false; // needs a decision
    try { if (typeof Bloodline !== 'undefined' && Bloodline.awakened && Bloodline.awakened(f)) return false; } catch (e) { /* */ }
    return true;
  },
  /** Tests / debug: send a shoal now (x = logical px; default somewhere in the cast range). */
  spawnHotspot(sc, x) { return sc && sc._v7spawnHot ? sc._v7spawnHot(x) : null; },
};

/* ==========================================================================
   快速收线 — same interface as FishFight (T, S, D, P, warn, phase, redStart, snapTime, redTime, inGreen, p, g, t,
   result, update(dt, holding)); `quick` marks it. Hold (or tap) to reel; it only gets away if you let go too long.
   ========================================================================== */
class V7QuickFight {
  constructor(profile, gear, grade, fish) {
    const Q = V7FISH_C.QUICK, r = Math.min(1, profile.rank || 0);
    this.quick = true; this.p = profile; this.g = gear; this.grade = grade;
    this.T = 0.34; this.S = 1; this.D = grade === 'perfect' ? 0.8 : 1; this.t = 0; this.P = 0.3; this.warn = 0;
    this.phase = 'rest'; this.phaseT = 0; this.phaseDur = 1; this.redTime = 0; this.slackTime = 0; this.result = null; this.inGreen = true; this.swing = 0;
    this.redStart = 0.95; this.snapTime = 2;
    const size = fish && fish.birthScale ? Math.max(0, Math.min(1, (fish.birthScale - 0.35) / 0.55)) : 0.4;
    this.need = (Q.reel[r] + Q.size * size) / Math.sqrt(Math.max(0.5, gear.reelSpeed || 1)); // seconds of holding
    this.tug = 0; this._tugAt = 0.35 + Math.random() * 0.3;
  }
  /** A tap reels a bit in on its own (tap-tap-tap works as well as holding). */
  tap() { if (!this.result) { this.D = Math.max(0, this.D - V7FISH_C.QUICK.tap); this.slackTime = 0; } }
  update(dt, holding) {
    if (this.result) return this.result;
    this.t += dt;
    // little tugs: a beat of resistance every ~0.7 s (the fish wriggles), never enough to snap
    if (this.t >= this._tugAt) { this.tug = 1; this._tugAt = this.t + 0.6 + Math.random() * 0.4; }
    this.tug = Math.max(0, this.tug - dt / 0.3);
    this.swing = Math.sin(this.t * 9) * (0.4 + 0.6 * this.tug);
    this.P = 0.3 + 0.4 * this.tug;
    const target = holding ? 0.48 + 0.3 * this.tug : 0.1;
    this.T += (target - this.T) * (1 - Math.exp(-7 * dt));
    this.inGreen = this.T >= FISH_TENSION.green0 && this.T <= FISH_TENSION.green1;
    if (holding) { this.D -= dt / this.need * (1 - 0.45 * this.tug); this.slackTime = Math.max(0, this.slackTime - dt * 2); }
    else { this.D = Math.min(1.1, this.D + dt * 0.06); if (this.t > 0.6) this.slackTime += dt; }
    this.S = Math.max(0, Math.min(1, this.D));
    if (this.T >= this.redStart) { this.redTime += dt; if (this.redTime >= this.snapTime) return (this.result = 'snap'); } else this.redTime = 0;
    if (this.slackTime >= V7FISH_C.QUICK.slack) return (this.result = 'shake');
    if (this.D <= 0) { this.D = 0; return (this.result = 'land'); }
    return null;
  }
}

/* ---------- save / load gs.v7b (pattern of js/day.js) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.v7b) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.v7b = JSON.parse(JSON.stringify(gs.v7b)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V7-B save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const v = data && data.v7b && typeof data.v7b === 'object' && !Array.isArray(data.v7b) ? data.v7b : null;
    const d = origMigrate.call(this, data);
    Game._v7bPending = v;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v7bPending; this._v7bPending = null;
    if (gs) { gs.v7b = pend ? JSON.parse(JSON.stringify(pend)) : {}; V7Fish.st(gs); }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v7bPending = null; return origNew.apply(this, arguments); };
})();

/* ==========================================================================
   Scene wraps
   ========================================================================== */
if (typeof FishingScene !== 'undefined') {
  const P = FishingScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; if (typeof o !== 'function') return; P[name] = function (...a) { return fn.call(this, o, a); }; };
  const C = V7FISH_C, FONT = typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'system-ui,sans-serif';
  const COUNTS = new Set(['idle', 'charge', 'cast', 'wait', 'reel', 'lost']); // fishing time (shoal clock)
  const troll = sc => !!(sc._trollMode && sc._trollMode());
  const ice = sc => !!(typeof IceFish !== 'undefined' && IceFish.on && IceFish.on(sc));
  const night = () => { try { return getCurrentTimeOfDay() === 'night'; } catch (e) { return false; } };
  const seq = list => { try { AudioManager._seq?.(list); } catch (e) { /* audio is optional */ } };

  Object.assign(P, {
    /* ---------- session (one visit to the dock) ---------- */
    _v7sess() { return this._v7s || (this._v7s = { catches: 0, harvest: false, n: 0, last: -1e9, best: 0 }); },
    /** Current streak: { n, mult, left (s until it lapses) }. */
    v7Combo() {
      const s = this._v7sess(), left = s.n > 0 ? Math.max(0, C.COMBO.gap - (this.t - s.last)) : 0;
      return { n: left > 0 ? s.n : 0, mult: left > 0 ? V7Fish.comboMult(s.n) : 1, left };
    },
    _v7breakCombo(why) {
      const s = this._v7sess();
      if (s.n >= 2 && why) { const G = this._geo(); this._floater(`连钓中断（${s.n} 连）`, Math.max(80, G.dockW + 60), G.waterY - 64, '#a8e0e3', 15, 1.4); }
      s.n = 0;
    },

    /* ---------- 鱼群点 ---------- */
    _v7hotOff() { return !V7Fish.hotspotsOn || troll(this) || ice(this) || !!this._boss || (this.gs.story && !this.gs.story.done) || this.debugSpecies; },
    _v7spawnHot(x) {
      const G = this._geo();
      // the shoal's species: what this water would give a medium cast now (zone, season, time, weather, events)
      let def = null;
      for (let i = 0; i < 8 && !def; i++) { const d = this._pickSpecies(0.5); if (d && (_V7_RANK[d.rarity] || 0) <= 1) def = d; }
      if (!def) return null;
      const reach = Math.min(0.92, getFishingGear(this.gs).castReach * 0.95); // somewhere this rod can reach
      const lo = G.castMin + (G.castMax - G.castMin) * 0.12, hi = G.castMin + (G.castMax - G.castMin) * reach;
      const r = Math.max(C.HOT.rmin, G.W * C.HOT.radius);
      const hx = x != null ? Math.max(lo, Math.min(hi, x)) : lo + Math.random() * (hi - lo);
      const h = this._v7hot = { x: hx, r, t: 0, life: _v7rr(C.HOT.life), bites: 0, type: def.id, fade: 0, birds: [], fry: [], seed: Math.random() * 100 };
      if (!night()) for (let i = 0; i < 3; i++) h.birds.push({ a: Math.random() * 6.28, sp: 0.9 + Math.random() * 0.5, h: 0.55 + Math.random() * 0.3, dive: -1, next: 1 + Math.random() * 3 });
      this.stats.hotspots = (this.stats.hotspots || 0) + 1;
      this._floater('鱼群！往水花那里抛竿', Math.max(110, Math.min(G.W - 110, hx)), G.waterY - 58, '#ffe3a3', G.W < 640 ? 16 : 18, 2.2, 'pop');
      seq([[0, 'kalimba', 79, 0.25, 0.06], [0.1, 'kalimba', 84, 0.25, 0.055], [0.2, 'kalimba', 88, 0.35, 0.05]]);
      GameBus.emit('fishing:hotspot', def.id);
      return h;
    },
    /** Is the bobber (or x) inside the live shoal? */
    _v7inHot(x) { const h = this._v7hot; return !!(h && !h.fade && Math.abs(x - h.x) <= h.r * 1.15); },
  });

  /* ---------- 1. bites ---------- */
  // a cast into the shoal bites almost at once
  wrap('_landBobber', function (o, a) {
    const r = o.apply(this, a);
    this._v7hotCast = false;
    const b = this.bobber;
    if (b && !troll(this) && this._v7inHot(b.x)) {
      this._v7hotCast = true;
      this._noticeAt = Math.min(this._noticeAt, this.t + _v7rr(C.HOT.bite) * V7Fish.mult.bite);
      this._floater('落进鱼群了！', b.x, b.y - 52, '#ffe3a3', 16, 1.2, 'pop');
    }
    return r;
  });
  // the shoal's species bites (most of the time); a quest / legend pick (rare+) is never replaced
  wrap('_pickSpecies', function (o, a) {
    const d = o.apply(this, a), h = this._v7shoalPick;
    if (!h || !d || (_V7_RANK[d.rarity] || 0) > 1 || !FISH_TYPES[h] || Math.random() >= C.HOT.shoal) return d;
    this._v7shoalHit = true;
    return FISH_TYPES[h];
  });
  wrap('_notice', function (o, a) {
    const hot = this._v7hotCast && this._v7hot && !this.debugSpecies;
    const aimed0 = this.stats.aimed || 0, shiny0 = this.stats.shinyHooked || 0;
    this._v7shoalPick = hot ? this._v7hot.type : null; this._v7shoalHit = false;
    let r; try { r = o.apply(this, a); } finally { this._v7shoalPick = null; }
    const f = this.biter, b = this.bobber; if (!f || !b || troll(this)) return r;
    const G = this._geo(), B = C.BITE, rk = f.def.rarity;
    // nibbles: commons 0–1, rares 1–2 (a legend keeps 2)
    const nb = B.nibbles[rk] || [1, 1];
    f._nib = Math.min(f._nib, nb[0] + Math.floor(Math.random() * (nb[1] - nb[0] + 1)));
    const moved = (this.stats.aimed || 0) !== aimed0 || (this.stats.shinyHooked || 0) !== shiny0; // the aimed / shiny fish swims from where it is
    const shoalFish = hot && this._v7shoalHit;
    if (!moved) { // start close to the hook, off to the side it came from (a shoal fish is right there)
      const side = f.x < b.x ? -1 : 1, d0 = Math.abs(f.x - b.x), d = Math.min(d0, (shoalFish ? 50 + Math.random() * 30 : B.start + Math.random() * 60) * G.vs);
      f.x = b.x + side * d;
      if (shoalFish) f.y = f.baseY = Math.min(f.y, b.hookY + 20);
    }
    f._spd = Math.max(f._spd, Math.hypot(f.x - b.x, f.y - b.hookY) / (shoalFish ? B.approach * 0.6 : B.approach));
    if (shoalFish) {
      f._v7shoal = true; f._nib = 0;
      this._v7hot.bites++; const st = V7Fish.st(this.gs); if (st) st.hotBites++;
      this.stats.hotBites = (this.stats.hotBites || 0) + 1;
      GameBus.emit('fishing:hotbite', f.type);
      if (this._v7hot.bites >= C.HOT.bites) this._v7hot.fade = 0.001;
    }
    return r;
  });
  // shorter nibbles: each new nibble period is scaled once
  wrap('_updateBiter', function (o, a) {
    const r = o.apply(this, a), f = this.biter;
    if (f && f._st === 'nibble' && f._nibPeriod && f._nibPeriod !== f._v7np) { f._nibPeriod *= C.BITE.nibK * V7Fish.mult.nibble; f._v7np = f._nibPeriod; }
    return r;
  });
  // after 太早 / 太晚 the next fish comes sooner
  const sooner = (o, a, sc, brk) => {
    const r = o.apply(sc, a);
    if (!troll(sc) && Number.isFinite(sc._noticeAt)) sc._noticeAt = sc.t + (sc._noticeAt - sc.t) * C.WAIT.again;
    if (brk) sc._v7breakCombo(true);
    return r;
  };
  wrap('_tooEarly', function (o, a) { return sooner(o, a, this, false); });
  wrap('_missed', function (o, a) { return sooner(o, a, this, true); });

  /* ---------- 2. a kinder hook window for commons ---------- */
  wrap('_bite', function (o, a) {
    const r = o.apply(this, a), f = this.biter;
    if (f && f.def && this._window && !troll(this)) {
      const k = C.WINDOW[f.def.rarity] || 1;
      let w = this._window * k * V7Fish.mult.window;
      if (k > 1) w = Math.max(this._window, Math.min(C.WINDOW.max * Math.max(1, V7Fish.mult.window), w));
      this._window = w;
    }
    return r;
  });

  /* ---------- 3. 快速收线 vs a real fight ---------- */
  wrap('_hook', function (o, a) {
    // V7-C 'perfect' mult: a wider perfect zone (the core counts the first 30 % of the window)
    const pk = V7Fish.mult.perfect || 1, keepT = this.stateT;
    if (pk !== 1 && this._window && this.stateT / this._window <= 0.3 * pk) this.stateT = Math.min(this.stateT, 0.3 * this._window);
    let r; try { r = o.apply(this, a); } finally { if (this.state !== 'fight') this.stateT = keepT; }
    const fight = this.fight, f = this.hooked;
    if (!fight || fight.boss || !f || troll(this)) return r;
    const G = this._geo(), b = this.bobber;
    f._v7trophy = (f.birthScale || 0) >= 0.9;
    if (!f._v7trophy && V7Fish.quickFor(this, f)) {
      const q = new V7QuickFight(fight.p, fight.g, fight.grade, f);
      q.grade = fight.grade; q.hookDepth = fight.hookDepth; q.anchorX = fight.anchorX;
      this.fight = q;
      this._v7double = !!(f._v7shoal && Math.random() < Math.min(0.9, C.HOT.double * V7Fish.mult.double));
      GameBus.emit('fishing:quick', f.type);
    } else {
      this._v7big = { t: 0, rare: (_V7_RANK[f.def.rarity] || 0) >= 2 };
      if (b) this._floater('大家伙！', b.x, b.y - 64, '#ffcf5a', G.W < 640 ? 24 : 28, 1.5, 'bang');
      this._shake(6, 0.35); this._splash(b ? b.x : G.W / 2, G.waterY, 16, 1.3);
      seq([[0, 'marimba', 55, 0.25, 0.16], [0.12, 'marimba', 58, 0.35, 0.15]]);
      const st = V7Fish.st(this.gs); if (st) st.bigFights++;
      GameBus.emit('fishing:bigfight', f.type);
    }
    return r;
  });
  // a tap during 快速收线 reels a bit in
  wrap('_press', function (o, a) {
    if (this.state === 'fight' && this.fight && this.fight.quick) { this.fight.tap(); AudioManager.sfxReelClick?.(0.4); return; }
    // the compact catch card: 放生 button, or anywhere else keeps the fish and starts the next charge
    if (this.state === 'reveal' && this.reveal && this.reveal.compact) {
      const [x, y] = a, rb = this.reveal.release, R0 = this.reveal.card;
      const inR = (q, px, py) => q && px != null && px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h;
      if (inR(rb, x, y)) { this._resolveReveal(false); return; }
      this._resolveReveal(true);
      if (this.state === 'idle' && x != null && !inR(R0, x, y)) return o.apply(this, a); // a press on the water casts on
      return;
    }
    return o.apply(this, a);
  });

  /* ---------- landing: combo, double, pops, 大丰收 ---------- */
  wrap('_endFight', function (o, a) {
    const res = a[0], fight = this.fight, f = this.hooked;
    const quick = !!(fight && fight.quick), dbl = this._v7double; this._v7double = false; this._v7big = null;
    const r = o.apply(this, a);
    if (troll(this)) return r;
    const last = this.stats.fights[this.stats.fights.length - 1];
    if (last && quick) last.quick = true;
    this._landDur = res === 'land' && quick ? C.QUICK.land : null;
    this._v7landQuick = res === 'land' && quick;
    if (res !== 'land' || !f) { this._v7breakCombo(true); return r; }
    const G = this._geo(), st = V7Fish.st(this.gs), S = this._v7sess();
    if (quick && st) st.quick++;
    // double catch from the shoal: a second fish of the same species
    let extra = null;
    if (dbl) {
      extra = this._makeFish(f.def, 0.5);
      const meas = typeof fishInfoMeasure === 'function' ? fishInfoMeasure(extra.type, (extra.birthScale - 0.35) / 0.65) : null;
      if (meas) { extra.lengthCm = meas.cm; extra.weightKg = meas.kg; } else { extra.lengthCm = f.lengthCm; extra.weightKg = f.weightKg; }
      this._commitCatch(extra); this.stats.catches++;
      if (st) st.doubles++;
      this._v7extra = extra;
      this._floater('双鱼！×2', f.x, G.waterY - 70, '#ffe3a3', G.W < 640 ? 22 : 26, 1.6, 'bang');
      GameBus.emit('fishing:double', f.type);
    }
    // streak
    S.n = this.t - S.last <= C.COMBO.gap && S.n > 0 ? S.n + (extra ? 2 : 1) : (extra ? 2 : 1);
    S.last = this.t; S.best = Math.max(S.best, S.n);
    if (st) st.bestCombo = Math.max(st.bestCombo, S.n);
    const mult = V7Fish.comboMult(S.n);
    let coins = 0;
    if (mult > 1) {
      const val = (typeof getSellPrice === 'function' ? getSellPrice(f) : 5) + (extra && typeof getSellPrice === 'function' ? getSellPrice(extra) : 0);
      coins = V7Fish.award(Math.max(1, Math.round(val * (mult - 1))), this.gs);
      this._v7comboPop = { t: 0, n: S.n };
      seq([[0, 'bell', Math.min(96, 76 + S.n * 2), 0.3, 0.05], [0.08, 'bell', Math.min(100, 80 + S.n * 2), 0.4, 0.045]]);
    }
    GameBus.emit('fishing:combo', S.n, mult, coins);
    // pops at the landing spot: score (exp) and bonus coins
    const lx = Math.max(G.dockW + 60, this._leap ? this._leap.x1 + 30 : f.x), ly = G.waterY - 46;
    const pts = (typeof SCORE_RARITY !== 'undefined' && SCORE_RARITY[f.def.rarity]) || 0;
    this._v7pops = (this._v7pops || []).concat([
      pts ? { text: `+${pts * (extra ? 2 : 1)} 经验`, x: lx, y: ly, col: '#a8e0e3', t: -0.15, life: 1.3, coin: false } : null,
      coins ? { text: `+${coins}`, sub: `连钓×${mult.toFixed(1)}`, x: lx + 6, y: ly - 26, col: '#ffd43b', t: -0.3, life: 1.6, coin: true } : null,
    ].filter(Boolean));
    if (quick) { this._splash(f.x, G.waterY, 14, 1.4); AudioManager.sfxCatch?.(); }
    // 大丰收
    S.catches += extra ? 2 : 1;
    if (!S.harvest && S.catches >= C.HARVEST.at) {
      S.harvest = true;
      const paid = V7Fish.award(C.HARVEST.coins, this.gs);
      if (st) st.harvests++;
      this._v7harvest = { t: 0, n: S.catches, coins: paid };
      try { AudioManager.sfxLevelUp?.(); } catch (e) { /* */ }
      GameBus.emit('fishing:harvest', S.catches);
    }
    return r;
  });

  /* ---------- the compact catch card ---------- */
  wrap('_openReveal', function (o, a) {
    const r = o.apply(this, a);
    if (this.state === 'reveal' && this.reveal && !troll(this) && V7Fish.compactFor(this, this.hooked, this.revealInfo)) {
      this.reveal.compact = true;
      try { document.body.classList.remove('fish-reveal'); } catch (e) { /* */ }
    }
    if (this.state === 'reveal' && this.reveal) this.reveal.extra = this._v7extra || null;
    return r;
  });
  wrap('_resolveReveal', function (o, a) {
    const compact = !!(this.reveal && this.reveal.compact), extra = this._v7extra; this._v7extra = null;
    let r;
    if (compact) { // the card says it all: no 「放进了鱼篮」 toast on top
      const on = Game.notify;
      Game.notify = function (m) { if (/放进了鱼篮/.test(String(m))) return; return on.apply(this, arguments); };
      try { r = o.apply(this, a); } finally { Game.notify = on; }
    } else r = o.apply(this, a);
    if (extra) { // the second fish of a double: into the basket, sold if it is full, else released
      const gs = this.gs;
      if (gs.basket.length < _FISHING_BASKET_CAP) { extra.scene = 'basket'; extra.age = 0; extra.captured = false; extra._rot = 0; delete extra._st; delete extra._prof; gs.basket.push(extra); }
      else if (typeof Keep !== 'undefined' && Keep.quickSellable(extra)) { const p = Keep.sellLoose(gs, extra); Game.notify(`鱼篮满了：第二条${extra.def.name} 直接卖掉 +${p}🪙`, 'success'); }
      else { gs.stats.released = (gs.stats.released || 0) + 1; }
      UIManager.updateHUD?.();
    }
    return r;
  });
  wrap('_cancelAll', function (o, a) { const r = o.apply(this, a); this._v7double = false; this._v7big = null; this._landDur = null; this._v7landQuick = false; return r; });

  /* ---------- per-frame ---------- */
  wrap('update', function (o, a) {
    const r = o.apply(this, a), dt = a[0] || 0;
    if (troll(this)) return r;
    // shoal clock (fishing time only)
    const T = this._v7ht || (this._v7ht = { clock: 0, next: _v7rr(C.HOT.first) });
    const h = this._v7hot;
    if (h) {
      h.t += dt;
      if (h.fade) h.fade += dt; else if (h.t >= h.life) h.fade = 0.001;
      if (h.fade >= 2 || this._v7hotOff()) this._v7hot = null;
      else this._v7hotTick(h, dt);
    } else if (COUNTS.has(this.state) && !this._v7hotOff()) {
      T.clock += dt * V7Fish.mult.hotspot;
      if (T.clock >= T.next) { T.clock = 0; T.next = _v7rr(C.HOT.every); this._v7spawnHot(); }
    }
    // the streak lapses
    const S = this._v7sess();
    if (S.n > 0 && this.t - S.last > C.COMBO.gap && !['fight', 'land', 'reveal', 'bossshow', 'bite'].includes(this.state)) S.n = 0;
    // the quick-landing flip
    if (this.state === 'land' && this._v7landQuick && this.hooked) {
      const u = Math.min(1, this.stateT / (this._landDur || 0.85));
      this.hooked._rot = -1.1 + u * 2.2 - Math.sin(u * Math.PI) * Math.PI * 0.9;
    }
    // compact card closes itself
    if (this.state === 'reveal' && this.reveal && this.reveal.compact && this.reveal.t >= C.CARD.secs) this._resolveReveal(true);
    for (const p of this._v7pops || []) p.t += dt;
    if (this._v7pops) this._v7pops = this._v7pops.filter(p => p.t < p.life);
    if (this._v7comboPop) { this._v7comboPop.t += dt; if (this._v7comboPop.t > 0.6) this._v7comboPop = null; }
    if (this._v7harvest) { this._v7harvest.t += dt; if (this._v7harvest.t > 3.2) this._v7harvest = null; }
    if (this._v7big) { this._v7big.t += dt; if (this._v7big.t > 1.8) this._v7big = null; }
    return r;
  });
  P._v7hotTick = function (h, dt) {
    const G = this._geo();
    // jumping fry + bubbles + the odd splash
    if (!h.fade && Math.random() < dt * 2.4) h.fry.push({ x: h.x + (Math.random() - 0.5) * h.r * 1.6, t: 0, dur: 0.45 + Math.random() * 0.25, hgt: (10 + Math.random() * 16) * G.vs, dir: Math.random() < 0.5 ? -1 : 1 });
    for (const f of h.fry) { f.t += dt; if (f.t >= f.dur && !f.done) { f.done = true; this._splash(f.x + f.dir * 8, this.env.waveY(f.x, this.t), 3, 0.5); } }
    h.fry = h.fry.filter(f => f.t < f.dur + 0.05);
    if (!h.fade && Math.random() < dt * 3) this._ripple(h.x + (Math.random() - 0.5) * h.r * 1.4, this.env.waveY(h.x, this.t), 8 + Math.random() * 10, 0, 0.5);
    for (const b of h.birds) {
      b.a += dt * b.sp;
      if (b.dive < 0) { b.next -= dt; if (b.next <= 0 && !h.fade) { b.dive = 0; b.dx = h.x + (Math.random() - 0.5) * h.r; } }
      else { b.dive += dt; if (b.dive > 1.1) { b.dive = -1; b.next = 2 + Math.random() * 3; } else if (b.dive > 0.5 && !b.splashed) { b.splashed = true; this._splash(b.dx, this.env.waveY(b.dx, this.t), 6, 0.7); } }
      if (b.dive < 0) b.splashed = false;
    }
  };

  /* ---------- drawing ---------- */
  // the shoal under the surface (dark flickering fry) — after the ambient fish, before the line
  wrap('_drawUnderLine', function (o, a) {
    const [ctx, G] = a, h = this._v7hot;
    if (h && G && !troll(this)) {
      const al = (h.fade ? Math.max(0, 1 - h.fade / 2) : Math.min(1, h.t / 0.8)) * (night() ? 0.9 : 0.6);
      ctx.save();
      const y0 = G.waterY + 18 * G.vs;
      for (let i = 0; i < 16; i++) {
        const k = (i * 37.7 + h.seed) % 1, ph = this.t * (1.6 + k) + i;
        const x = h.x + Math.sin(ph * 0.9 + i) * h.r * 0.9, y = y0 + (Math.cos(ph * 1.3 + i * 2) * 0.5 + 0.5) * 34 * G.vs;
        ctx.globalAlpha = al * (0.5 + 0.5 * Math.sin(ph * 3));
        ctx.fillStyle = night() ? 'rgba(160,240,255,0.9)' : 'rgba(8,30,40,0.75)';
        const dir = Math.cos(ph * 0.9 + i) >= 0 ? 1 : -1, s = 3.2 * G.vs;
        ctx.beginPath(); ctx.ellipse(x, y, s * 1.6, s * 0.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - dir * s * 1.4, y); ctx.lineTo(x - dir * s * 2.4, y - s * 0.7); ctx.lineTo(x - dir * s * 2.4, y + s * 0.7); ctx.fill();
      }
      ctx.restore();
    }
    return o.apply(this, a);
  });
  // the surface: boil ring, fry leaping, birds
  wrap('_drawRipples', function (o, a) {
    const r = o.apply(this, a), h = this._v7hot, ctx = a[0];
    if (!h || troll(this)) return r;
    const G = this._geo(), t = this.t, al = h.fade ? Math.max(0, 1 - h.fade / 2) : Math.min(1, h.t / 0.8);
    const wy = this.env.waveY(h.x, t);
    ctx.save();
    // boiling water: a lighter patch + rings
    const g = ctx.createRadialGradient(h.x, wy + 2, 2, h.x, wy + 2, h.r * 1.2);
    g.addColorStop(0, `rgba(235,250,255,${0.28 * al})`); g.addColorStop(1, 'rgba(235,250,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(h.x, wy + 2, h.r * 1.2, h.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const u = ((t * 0.7 + i / 3) % 1);
      ctx.strokeStyle = `rgba(240,252,255,${(1 - u) * 0.7 * al})`;
      ctx.beginPath(); ctx.ellipse(h.x, wy + 2, h.r * (0.3 + 0.9 * u), h.r * (0.3 + 0.9 * u) * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // bubbles popping
    ctx.fillStyle = `rgba(245,252,255,${0.85 * al})`;
    for (let i = 0; i < 9; i++) {
      const k = ((i * 0.37 + h.seed) % 1), u = (t * (0.9 + k) + k * 3) % 1;
      const x = h.x + (k - 0.5) * h.r * 1.7 + Math.sin(t * 2 + i) * 4, y = this.env.waveY(x, t) - u * 6;
      ctx.globalAlpha = (1 - u) * al; ctx.beginPath(); ctx.arc(x, y, 1.4 + 2.2 * (1 - u), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = al;
    // leaping fry
    ctx.fillStyle = night() ? 'rgba(190,245,255,0.95)' : 'rgba(200,225,235,0.95)';
    for (const f of h.fry) {
      const u = Math.min(1, f.t / f.dur), x = f.x + f.dir * u * 16, y = this.env.waveY(f.x, t) - Math.sin(u * Math.PI) * f.hgt;
      ctx.save(); ctx.translate(x, y); ctx.rotate(f.dir * (u - 0.5) * 2.2); ctx.scale(f.dir, 1);
      ctx.beginPath(); ctx.ellipse(0, 0, 5 * G.vs, 2 * G.vs, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4 * G.vs, 0); ctx.lineTo(-7.5 * G.vs, -2.5 * G.vs); ctx.lineTo(-7.5 * G.vs, 2.5 * G.vs); ctx.fill();
      ctx.restore();
    }
    // birds circling / diving (day); glowing plankton sparks (night)
    if (night()) {
      for (let i = 0; i < 10; i++) { const k = (i * 0.61 + h.seed) % 1, x = h.x + (k - 0.5) * h.r * 2, y = this.env.waveY(x, t) + 3; ctx.globalAlpha = al * (0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i))); ctx.fillStyle = '#9ff3ff'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.strokeStyle = `rgba(250,250,245,${0.95 * al})`; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const skyY = Math.max(24, wy - Math.min(140, G.waterY * 0.55));
      for (const b of h.birds) {
        let x = h.x + Math.cos(b.a) * h.r * 1.3, y = skyY + (wy - skyY) * (1 - b.h) + Math.sin(b.a * 2) * 6;
        let flap = Math.sin(t * 9 + b.a * 3) * 0.5 + 0.5, s = 9.5 * G.vs;
        if (b.dive >= 0) { const u = Math.min(1, b.dive / 0.5), back = b.dive > 0.5 ? (b.dive - 0.5) / 0.6 : 0; const d = u - back; x = x + (b.dx - x) * u; y = y + (wy - 4 - y) * Math.max(0, d); flap = 0.15; s *= 0.9; }
        ctx.beginPath(); ctx.moveTo(x - s, y - s * 0.2 - flap * s * 0.5); ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.5 * flap, x, y);
        ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.5 * flap, x + s, y - s * 0.2 - flap * s * 0.5); ctx.stroke();
      }
    }
    ctx.restore();
    return r;
  });

  const rr = (sc, ctx, x, y, w, h, r) => sc._rr(ctx, x, y, w, h, r);
  wrap('_drawHUD', function (o, a) {
    const r = o.apply(this, a);
    if (troll(this) || (typeof PhotoMode !== 'undefined' && PhotoMode.on)) return r;
    const ctx = a[0], G = a[1] || this._geo(), W = G.W, phone = W < 640, pad = phone ? 10 : 14, h0 = phone ? 30 : 34;
    ctx.save();
    // 连钓 badge under the stamina pill
    const c = this.v7Combo();
    if (c.n >= 2) {
      let drain = 1; try { drain = TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain; } catch (e) { /* */ }
      const x = pad, y = pad + h0 + (drain > 1 ? 24 : 8), bw = phone ? 92 : 124, bh = phone ? 38 : 42;
      const pop = this._v7comboPop ? 1 + 0.25 * Math.sin(Math.min(1, this._v7comboPop.t / 0.6) * Math.PI) : 1;
      ctx.save(); ctx.translate(x + bw / 2, y + bh / 2); ctx.scale(pop, pop); ctx.translate(-(x + bw / 2), -(y + bh / 2));
      const hotC = c.n >= 5 ? '#ff8a6b' : '#ffb86b';
      ctx.fillStyle = 'rgba(10,28,44,0.82)'; rr(this, ctx, x, y, bw, bh, 12); ctx.fill();
      ctx.strokeStyle = _envCss(hotC, 0.75); ctx.lineWidth = 1.5; ctx.stroke();
      // flame
      const fx = x + 16, fy = y + bh / 2 + 2, fl = 1 + Math.sin(this.t * 12) * 0.08;
      ctx.fillStyle = hotC; ctx.beginPath(); ctx.moveTo(fx, fy - 11 * fl); ctx.quadraticCurveTo(fx + 8, fy - 3, fx + 6, fy + 4); ctx.quadraticCurveTo(fx, fy + 9, fx - 6, fy + 4); ctx.quadraticCurveTo(fx - 8, fy - 3, fx, fy - 11 * fl); ctx.fill();
      ctx.fillStyle = '#ffe3a3'; ctx.beginPath(); ctx.ellipse(fx, fy + 2, 3, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      this._text(ctx, phone ? `连钓×${c.n}` : `连钓 ×${c.n}`, x + 29, y + (phone ? 13 : 14), phone ? 14 : 16, '#eaf6f7', 'left', false, '800');
      this._text(ctx, `金币×${c.mult.toFixed(1)}${c.mult >= C.COMBO.cap && !phone ? ' 满' : ''}`, x + 29, y + bh - (phone ? 11 : 12), phone ? 11 : 12, '#ffd43b', 'left', false, '700');
      // time left
      ctx.fillStyle = 'rgba(168,224,227,0.18)'; rr(this, ctx, x + 8, y + bh - 3.5, bw - 16, 2.5, 1.2); ctx.fill();
      ctx.fillStyle = hotC; rr(this, ctx, x + 8, y + bh - 3.5, Math.max(2, (bw - 16) * c.left / C.COMBO.gap), 2.5, 1.2); ctx.fill();
      ctx.restore();
    }
    // 「大家伙！」 banner when a real fight starts
    if (this._v7big && this.state === 'fight') {
      const u = this._v7big.t / 1.8, al = u < 0.1 ? u / 0.1 : u > 0.75 ? (1 - u) / 0.25 : 1;
      const y = (this._hintBottom || 60) + (phone ? 96 : 104), txt = this._v7big.rare ? '大家伙！稳住张力，慢慢溜' : '有分量！稳住张力';
      ctx.globalAlpha = Math.max(0, al);
      ctx.font = `800 ${phone ? 15 : 17}px ${FONT}`; const tw = ctx.measureText(txt).width + 34;
      ctx.fillStyle = 'rgba(255,207,90,0.94)'; rr(this, ctx, W / 2 - tw / 2, y, tw, phone ? 30 : 34, 17); ctx.fill();
      this._text(ctx, txt, W / 2, y + (phone ? 15 : 17), phone ? 15 : 17, '#3a2400', 'center', false, '800');
      ctx.globalAlpha = 1;
    }
    // coin / exp pops (screen space, they rise)
    for (const p of this._v7pops || []) {
      if (p.t < 0) continue;
      const u = p.t / p.life, al = u < 0.15 ? u / 0.15 : u > 0.7 ? (1 - u) / 0.3 : 1, s = u < 0.12 ? 0.6 + u / 0.12 * 0.5 : 1.1 - Math.min(0.1, u - 0.12);
      ctx.save(); ctx.globalAlpha = Math.max(0, al); ctx.translate(p.x, p.y - u * 34); ctx.scale(s, s);
      if (p.coin) {
        ctx.fillStyle = '#e0a62a'; ctx.beginPath(); ctx.arc(-14, 0, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(-14, 0, 6.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(160,100,10,0.85)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-14, -3.5); ctx.lineTo(-14, 3.5); ctx.stroke();
        this._text(ctx, p.text, 0, 0, 20, p.col, 'left', true, '800');
        if (p.sub) this._text(ctx, p.sub, 0, 17, 11.5, '#ffe3a3', 'left', true, '700');
      } else this._text(ctx, p.text, 0, 0, 15, p.col, 'center', true, '800');
      ctx.restore();
    }
    // 大丰收
    const hv = this._v7harvest;
    if (hv) {
      const u = hv.t / 3.2, al = u < 0.08 ? u / 0.08 : u > 0.8 ? (1 - u) / 0.2 : 1, sc = u < 0.1 ? 0.5 + u / 0.1 * 0.62 : 1.12 - Math.min(0.12, (u - 0.1) * 0.6);
      const cy = Math.min(G.H - 150, Math.max((this._hintBottom || 60) + 70, G.waterY + (G.floorY - G.waterY) * 0.3)); // in the water, clear of the toasts up top
      ctx.save(); ctx.globalAlpha = Math.max(0, al);
      // burst of little fish + coins around the title
      for (let i = 0; i < 14; i++) {
        const ang = i / 14 * Math.PI * 2 + hv.t * 0.6, rad = (phone ? 90 : 140) * Math.min(1, hv.t / 0.5) * (0.85 + 0.15 * Math.sin(i * 3));
        const x = W / 2 + Math.cos(ang) * rad * 1.3, y = cy + Math.sin(ang) * rad * 0.55;
        if (i % 3 === 0) { ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.fillStyle = i % 2 ? '#86e0b0' : '#6fb2ff'; ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-11, -4); ctx.lineTo(-11, 4); ctx.fill(); ctx.restore(); }
      }
      ctx.translate(W / 2, cy); ctx.scale(sc, sc);
      const bw = phone ? 230 : 300, bh = phone ? 78 : 92;
      ctx.fillStyle = 'rgba(11,34,54,0.9)'; rr(this, ctx, -bw / 2, -bh / 2, bw, bh, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,90,0.8)'; ctx.lineWidth = 2; ctx.stroke();
      this._text(ctx, '大丰收！', 0, -bh * 0.14, phone ? 30 : 38, '#ffcf5a', 'center', true, '900');
      this._text(ctx, `这一趟已经钓上 ${hv.n} 条${hv.coins ? `  +${hv.coins}🪙` : ''}`, 0, bh * 0.27, phone ? 13 : 15, '#eaf6f7', 'center', false, '700');
      ctx.restore();
    }
    ctx.restore();
    return r;
  });
  // 快速收线 panel instead of the tension gauge
  wrap('_drawTension', function (o, a) {
    const f = this.fight;
    if (!f || !f.quick) return o.apply(this, a);
    const [ctx, G] = a, W = G.W, phone = W < 640;
    const w = Math.min(phone ? 236 : 340, W - 40), y0 = (this._hintBottom || 60) + (phone ? 8 : 12), h = phone ? 62 : 68;
    let x = W / 2 - w / 2; if (phone) x = Math.max(x, Math.min(W - w - 14, this._rodTip(G).x + 18)); // like the tension gauge: clear of 团子
    const pop = f.t < 0.25 ? 0.85 + 0.15 * Math.sin(f.t / 0.25 * Math.PI / 2) : 1;
    ctx.save();
    ctx.translate(x + w / 2, y0 + h / 2); ctx.scale(pop, pop); ctx.translate(-(x + w / 2), -(y0 + h / 2));
    this._glass(ctx, x - 12, y0, w + 24, h, 14);
    this._text(ctx, '快速收线', x, y0 + 16, phone ? 13 : 14, '#86e0b0', 'left', false, '800');
    this._text(ctx, '按住 / 连点', x + w, y0 + 16, 12, '#9fbac2', 'right', false, '700');
    // reel progress: the fish icon swims toward the rod
    const by = y0 + 34, prog = 1 - Math.max(0, Math.min(1, f.D));
    ctx.fillStyle = 'rgba(168,224,227,0.15)'; rr(this, ctx, x, by - 5, w, 10, 5); ctx.fill();
    ctx.fillStyle = '#86e0b0'; rr(this, ctx, x, by - 5, Math.max(10, w * prog), 10, 5); ctx.fill();
    const fx = x + w * prog;
    ctx.fillStyle = '#eaf6f7'; ctx.beginPath(); ctx.ellipse(fx, by, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(fx + 7, by); ctx.lineTo(fx + 13, by - 5); ctx.lineTo(fx + 13, by + 5); ctx.fill();
    // a simple tension strip: green almost all the way
    const ty = y0 + h - 12, T = Math.min(1, f.T);
    ctx.fillStyle = 'rgba(134,192,122,0.55)'; rr(this, ctx, x, ty - 3, w * 0.92, 6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,108,86,0.6)'; rr(this, ctx, x + w * 0.92, ty - 3, w * 0.08, 6, 3); ctx.fill();
    ctx.fillStyle = '#eaf6f7'; rr(this, ctx, x + w * T - 2, ty - 6, 4, 12, 2); ctx.fill();
    ctx.restore();
  });
  wrap('_hintText', function (o, a) {
    if (troll(this)) return o.apply(this, a);
    if (this.state === 'fight' && this.fight && this.fight.quick) return this.fight.slackTime > 1.2 ? '快收线，鱼要溜了！' : '快速收线！按住或连点';
    if (this.state === 'reveal' && this.reveal && this.reveal.compact) return '点一下继续抛竿';
    const s = o.apply(this, a);
    if (this.state === 'idle' && this._v7hot && !this._v7hot.fade && s === '按住蓄力，松开抛竿') return '鱼群来了！往水花抛竿';
    return s;
  });
  // the cat keeps celebrating while the compact card is up (the full card hides the scene)
  wrap('_drawCat', function (o, a) {
    if (!(this.state === 'reveal' && this.reveal && this.reveal.compact)) return o.apply(this, a);
    const s = this.state; this.state = 'idle';
    try { return o.apply(this, a); } finally { this.state = s; }
  });
  wrap('_drawReveal', function (o, a) {
    const R = this.reveal;
    if (!R || !R.compact) return o.apply(this, a);
    const [ctx, G, dt] = a, f = this.hooked; if (!f) return;
    const W = G.W, phone = W < 640, def = f.def, info = R.info || {};
    const u = Math.min(1, R.t / 0.22), ease = 1 - Math.pow(1 - u, 3), out = R.t > C.CARD.secs - 0.25 ? Math.max(0, (C.CARD.secs - R.t) / 0.25) : 1;
    const cw = Math.min(W - 24, phone ? 340 : 380), ch = phone ? 72 : 78;
    const x0 = W / 2 - cw / 2, y0 = (this._hintBottom || 60) + 10 - (1 - ease) * 30;
    const col = FISH_RARITY_TOKENS[def.rarity] || '#fff';
    ctx.save(); ctx.globalAlpha = ease * out;
    ctx.shadowColor = 'rgba(0,8,16,0.4)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
    ctx.fillStyle = 'rgba(11,34,54,0.94)'; rr(this, ctx, x0, y0, cw, ch, 18); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = _envCss(col, 0.6); ctx.lineWidth = 1.5; rr(this, ctx, x0, y0, cw, ch, 18); ctx.stroke();
    // fish thumbnail
    const tw = ch - 16, tx = x0 + 8, ty = y0 + 8;
    ctx.save(); rr(this, ctx, tx, ty, tw * 1.25, tw, 12); ctx.clip();
    ctx.fillStyle = _envCss(_envMix(col, '#1d4e6e', 0.6), 0.9); ctx.fillRect(tx, ty, tw * 1.25, tw);
    const gsz = f.birthScale || 0.6, sc = Math.min((tw * 1.05) / (def.size.w * gsz), (tw * 0.8) / (def.size.h * gsz));
    ctx.translate(tx + tw * 0.625, ty + tw / 2 + Math.sin(R.t * 4) * 1.5); ctx.scale(sc, sc); ctx.translate(-f.x, -f.y);
    drawFish(ctx, f, dt);
    ctx.restore();
    // text
    const lx = tx + tw * 1.25 + 12, title = (typeof fishDisplayName === 'function' ? fishDisplayName(f) : '') || def.name;
    this._text(ctx, title + (R.extra ? ' ×2' : ''), lx, y0 + ch * 0.32, phone ? 16 : 17, '#eaf6f7', 'left', false, '800');
    const rl = FISH_RARITY_LABEL[def.rarity] || def.rarity;
    ctx.font = `700 11px ${FONT}`; const rw = ctx.measureText(rl).width + 14;
    ctx.fillStyle = _envCss(col, 0.2); rr(this, ctx, lx, y0 + ch * 0.62 - 9, rw, 18, 9); ctx.fill();
    this._text(ctx, rl, lx + rw / 2, y0 + ch * 0.62, 11, col, 'center', false, '700');
    const full = this.gs.basket.length >= _FISHING_BASKET_CAP;
    const sub = `${f.lengthCm ? f.lengthCm.toFixed(0) + ' cm · ' : ''}${full && typeof Keep !== 'undefined' ? `卖 +${Keep.loosePrice(f)}` : '进鱼篮'}${info.grade === 'perfect' ? ' · 完美' : ''}`;
    this._text(ctx, sub, lx + rw + 8, y0 + ch * 0.62, phone ? 12 : 13, '#9fbac2', 'left', false, '600');
    // 放生 button (right)
    const bw = phone ? 54 : 60, bh = phone ? 34 : 36, bx = x0 + cw - bw - 10, by = y0 + ch / 2 - bh / 2;
    R.release = { x: bx, y: by, w: bw, h: bh }; R.card = { x: x0, y: y0, w: cw, h: ch };
    R.buttons = [{ x: x0, y: y0, w: cw - bw - 16, h: ch, keep: true }, { x: bx, y: by, w: bw, h: bh, keep: false }];
    ctx.fillStyle = 'rgba(29,78,110,0.75)'; rr(this, ctx, bx, by, bw, bh, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(168,224,227,0.3)'; ctx.lineWidth = 1; ctx.stroke();
    this._text(ctx, '放生', bx + bw / 2, by + bh / 2, 14, '#eaf6f7', 'center', false, '700');
    // auto-close timer
    ctx.fillStyle = _envCss(col, 0.7); rr(this, ctx, x0 + 14, y0 + ch - 4, Math.max(0, (cw - 28) * (1 - R.t / C.CARD.secs)), 2.5, 1.2); ctx.fill();
    ctx.restore();
  });
  // a new visit to the dock starts a new session (streak, 大丰收)
  const dA = Object.getOwnPropertyDescriptor(P, 'active');
  if (dA && dA.set && dA.get) Object.defineProperty(P, 'active', {
    configurable: true, enumerable: dA.enumerable, get: dA.get,
    set(v) { const was = dA.get.call(this); dA.set.call(this, v); if (v && !was) { this._v7s = null; this._v7hot = null; this._v7harvest = null; } },
  });
}
