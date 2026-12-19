'use strict';
// AquaWorld — V7-F 鱼的习性：家用鱼缸里每种鱼按自己的方式游（独居 / 成对 / 小群 / 鱼群，水层，游法，昼夜节奏）
/* ==========================================================================
   Species behaviour for the home tank (TankScene). Data first: V7F_SPECIES gives every species a
   social style, a water layer and a movement style (+ flags); unknown species fall back to V7F_SHAPE.

   How it plugs in (all wrappers, marked // V7-F):
     · TankScene#update is wrapped outermost. Before the old update runs, each fish's position is noted.
       The old update (and everything chained into it: feeding, flee, bloodline follow / tricks, Keep.dwell,
       critters, doctor shrimp…) runs unchanged. Afterwards, every CALM fish (not fleeing, not chasing food,
       not coming to a tap) is put back where it was and moved by this file instead: a steering model with
       a heading, a speed, a turn rate that follows body size (big fish turn in wide arcs) and soft walls.
       Non-calm fish keep the old movement; only their depth changes are smoothed (no snapping).
     · Schools: boids among members of the same species only (cohesion, alignment, separation; at most
       V7F.NEIGH neighbours), riding a slow ellipse "current" around the tank so they flow in loops.
     · Spacing: every pair of fish keeps a gap that scales with both bodies (solitary fish want more room);
       a hard push stops any two fish from stacking on one point, also while they crowd at food.
     · Rhythm: rest periods, calmer at night on the game clock (nocturnal species the other way round).
     · _p7DrawFish is wrapped to pitch the body a little along the swim direction.
   Per-fish state lives in a WeakMap (nothing is saved). Habits.on = false switches it all off.
   ========================================================================== */
const V7F = {
  NEIGH: 7,          // school / group neighbours looked at per fish (same species only)
  PITCH: 0.55,       // max |vy| / speed (fish swim mostly level)
  TILT: 0.36,        // max body pitch (rad) when drawn
  HARD_Q: 0.72,      // two bodies closer than this (normalised) are pushed apart directly
  HARD_Q_FEED: 0.62, // …a little closer is allowed around food
};

/* Movement styles. sp speed ×, rm turn radius in body lengths, act/rest seconds, rs resting speed ×. */
const V7F_MOVES = {
  swim:    { name: '悠游',     sp: 1.0,  rm: 1.1, act: [12, 30], rest: [3, 8],   rs: 0.14 },
  hover:   { name: '悬停漂',   sp: 0.45, rm: 0.8, act: [6, 14],  rest: [4, 10],  rs: 0.04, bob: 1 },
  cruise:  { name: '绕缸巡游', sp: 1.35, rm: 2.4, act: [999, 999], rest: [0, 0], rs: 1, orbit: 0.55 },
  dart:    { name: '冲停',     sp: 1.0,  rm: 0.45, act: [0.3, 0.75], rest: [0.8, 2.6], rs: 0.06, burst: 2.6 },
  glide:   { name: '波浪滑翔', sp: 0.8,  rm: 1.8, act: [10, 25], rest: [4, 10],  rs: 0.1, wave: 1 },
  meander: { name: '蜿蜒',     sp: 0.6,  rm: 0.7, act: [8, 20],  rest: [6, 14],  rs: 0.06, sway: 1 },
  rest:    { name: '趴底偶滑', sp: 0.7,  rm: 1.0, act: [1.5, 4], rest: [5, 14],  rs: 0 },
  crawl:   { name: '慢爬',     sp: 0.16, rm: 0.6, act: [6, 14],  rest: [6, 14],  rs: 0 },
};
/* Social styles. sep: wanted gap (normalised body distance) to other fish; coh / ali / R (body lengths) for
   same-species neighbours; orbit: weight of the tank-wide loop current. */
const V7F_SOCIAL = {
  solo:   { name: '独居', sep: 2.6 },
  pair:   { name: '成对', sep: 1.5, mate: 1.3 },
  group:  { name: '小群', sep: 1.45, coh: 0.35, ali: 0.25, R: 7, orbit: 0.3 },
  school: { name: '鱼群', sep: 1.12, coh: 0.9, ali: 0.85, R: 9, orbit: 0.6 },
};
/* Water layers as fractions of the swim band [minY, maxY]. bottom = on the sand; hide = near decor / plants. */
const V7F_LAYERS = {
  surface: { name: '水面', b: [0.0, 0.28] },
  upper:   { name: '中上层', b: [0.05, 0.5] },
  mid:     { name: '中层', b: [0.2, 0.75] },
  low:     { name: '中下层', b: [0.5, 1.0] },
  bottom:  { name: '底层', b: [0.82, 1.0] },
  hide:    { name: '躲藏', b: [0.45, 1.0] },
};
/* 'social layer move [flags]'. flags: terr = territorial (chases others off briefly), noct = nocturnal,
   up = holds upright (no body pitch). */
const V7F_SPECIES = {
  1: 'group mid swim', 2: 'pair hide dart', 3: 'school mid swim', 4: 'group mid swim', 5: 'pair mid hover',
  6: 'pair mid hover', 7: 'group low cruise', 8: 'group mid hover', 9: 'solo surface hover terr', 10: 'solo hide meander noct',
  11: 'solo mid cruise', 12: 'solo mid hover', 13: 'school upper swim', 14: 'group low swim', 15: 'group mid swim',
  16: 'school mid swim', 17: 'group mid hover', 18: 'solo mid swim terr', 19: 'solo surface cruise', 20: 'solo upper hover',
  21: 'school mid cruise', 22: 'group mid glide', 23: 'solo bottom crawl up', 24: 'pair hide hover up', 25: 'group low swim',
  26: 'solo bottom rest', 27: 'solo bottom rest noct', 28: 'group surface dart', 29: 'group mid cruise', 30: 'solo upper cruise',
  31: 'solo hide hover', 32: 'solo bottom rest noct', 33: 'group mid cruise', 34: 'solo bottom meander noct', 35: 'group mid cruise',
  36: 'school mid swim', 37: 'solo mid swim terr', 38: 'solo bottom cruise', 39: 'solo mid hover', 40: 'solo hide hover noct',
  41: 'group low swim', 42: 'solo mid cruise', 43: 'solo mid swim terr', 44: 'group mid dart', 45: 'solo mid swim terr',
  46: 'solo hide hover', 47: 'group mid swim', 48: 'group low swim', 49: 'group mid meander', 50: 'school upper cruise',
  51: 'group upper cruise', 52: 'school mid cruise', 53: 'school mid cruise', 54: 'school mid cruise', 55: 'solo upper cruise',
  56: 'school mid cruise', 57: 'school mid swim noct', 58: 'solo mid meander', 59: 'solo low hover noct', 60: 'solo mid cruise',
  61: 'group mid swim', 62: 'solo mid hover', 63: 'solo bottom glide', 64: 'group mid cruise', 65: 'solo upper hover',
  66: 'solo hide hover up', 67: 'school mid cruise', 68: 'solo upper cruise', 69: 'school surface swim', 70: 'solo mid meander noct',
  71: 'solo mid hover noct', 72: 'solo mid meander noct', 73: 'solo bottom meander', 74: 'solo low meander', 75: 'group mid cruise',
  76: 'solo bottom rest', 77: 'solo hide meander', 78: 'solo bottom rest', 79: 'solo low cruise', 80: 'solo mid cruise',
};
/* Fallback for species without an entry (later content), by body shape. */
const V7F_SHAPE = {
  round: 'group mid swim', oval: 'group mid swim', tall: 'pair mid hover', disc: 'solo mid hover', butterfly: 'pair mid hover',
  koi: 'group low swim', betta: 'solo upper hover', eel: 'solo hide meander', torpedo: 'group mid cruise', arowana: 'solo upper cruise',
  parrot: 'group mid swim', flat: 'solo bottom rest', mola: 'solo upper hover', ray: 'solo bottom glide', slug: 'solo bottom crawl up',
  seahorse: 'pair hide hover up',
};

const Habits = {
  on: true,
  _S: new WeakMap(),      // fish → steering state
  _P: new Map(),          // type → profile
  _O: new Map(),          // school / cruise loop currents, by key
  stats: { frames: 0, ms: 0, pairs: 0, neigh: 0 },

  /* ---------- profiles ---------- */
  profile(f) {
    const def = f && f.def; if (!def) return null;
    let p = this._P.get(def.id);
    if (p) return p;
    const src = V7F_SPECIES[def.id] || V7F_SHAPE[def.shape] || 'group mid swim';
    const [social, layer, move, ...fl] = src.split(' ');
    p = { social, layer, move, terr: fl.includes('terr'), noct: fl.includes('noct'), up: fl.includes('up') || def.shape === 'seahorse',
      S: V7F_SOCIAL[social] || V7F_SOCIAL.group, L: V7F_LAYERS[layer] || V7F_LAYERS.mid, M: V7F_MOVES[move] || V7F_MOVES.swim };
    this._P.set(def.id, p);
    return p;
  },
  /** Behaviour table rows (for the codex / tests): [id, name, 社交, 水层, 游法, flags]. */
  table() {
    const rows = [];
    for (const k in FISH_TYPES) { const d = FISH_TYPES[k], p = this.profile({ def: d }); rows.push([d.id, d.name, p.S.name, p.L.name, p.M.name, (p.terr ? '领地 ' : '') + (p.noct ? '夜行 ' : '') + (p.up ? '直立' : '')]); }
    return rows;
  },

  /* ---------- helpers ---------- */
  _rnd(a, b) { return a + Math.random() * (b - a); },
  /** 0.55 (deep night) … 1 (early afternoon), smooth over the game clock. */
  activity(gs) {
    let h = 13;
    try { const m = gs && gs.clock && gs.clock.minute; h = m != null ? (m / 60) % 24 : getGameHour(); } catch (e) { /* */ }
    return 0.775 + 0.225 * Math.cos((h - 13) / 24 * Math.PI * 2);
  },
  /** Body half-sizes on screen (px) — same scaling as the drawing (growth × tank scale × real size). */
  _dims(sc, f, h) {
    const d = f.def, bs = f.birthScale || 0.6, gsc = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
    const k = gsc * sc._fishScale() * (typeof FishSize !== 'undefined' ? FishSize.k(f) : 1);
    h.rx = Math.max(8, d.size.w * 0.5 * k); h.ry = Math.max(5, d.size.h * 0.5 * k);
    h.L = Math.max(h.rx, h.ry) * 2;
    h.dimT = 2;
  },
  /** Where a bottom dweller lies on the sand at x. Dwell-bottom species use V6-T's line (Keep._bottomY). */
  _sandRest(sc, f, h, x) {
    const C = sc._v7f;
    let sand;
    try {
      const env = C && C.env !== undefined ? C.env : (sc._theme() === 'png' ? null : sc._ensureEnv());
      sand = env ? env.sandY(x, 0.32) : sc.H - TANK_SAND_H * 0.75;
    } catch (e) { sand = sc.H - 60; }
    if (f.def.dwell === 'bottom') { const bs = f.birthScale || 0.6, gsc = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1); return sand - f.def.size.h * 0.5 * gsc * (C ? C.fs : sc._fishScale()) * 0.78 + 2; }
    return sand - h.ry * 0.9 + 2;
  },
  _state(sc, f) {
    let h = this._S.get(f);
    if (h) return h;
    const s0 = (f.vx || 0) * 24;
    h = { a: s0 < 0 ? Math.PI : 0, s: Math.abs(s0), vx: s0, vy: 0, mode: 'act', mt: this._rnd(2, 8), gx: f.x, gy: f.y, gt: 0,
      seed: Math.random() * 100, lane: (Math.random() - 0.5) * 0.26, tilt: 0, cd: this._rnd(8, 25), chase: null, spot: -1, spotT: 0,
      px: f.x, py: f.y, lx: f.x, ly: f.y, lb: f.baseY, calm: false, sx: 0, sy: 0, bx: 0, by: 0, n: 0, fresh: true, dimT: 0, rest: false };
    this._dims(sc, f, h);
    this._S.set(f, h);
    return h;
  },
  _calm(f) { return !(f.fleeTimer > 0) && !f._chasing && !f._v5goto; },

  /* ---------- hiding spots: decorations, plants, the driftwood and rocks ---------- */
  _spots(sc) {
    const C = sc._v7f;
    if (C.spots && C.spotsT > 0) return C.spots;
    const W = C.W, out = [], b = C.b, lowY = b.maxY - (b.maxY - b.minY) * 0.12;
    try { for (const it of (sc.gs.tank && sc.gs.tank.decor) || []) { const p = sc._p7DecorBase(it); out.push({ x: p.x, y: Math.min(lowY, p.y - 40) }); } } catch (e) { /* */ }
    for (const u of [0.1, 0.27, 0.74, 0.88]) out.push({ x: W * u, y: lowY - (b.maxY - b.minY) * 0.08 });
    C.spots = out; C.spotsT = 2;
    return out;
  },

  /* ---------- loop currents: schools / cruisers follow a slow breathing ellipse ---------- */
  _orbit(sc, key, band, t) {
    let O = this._O.get(key);
    if (!O) { O = { dir: (typeof key === 'number' ? key : parseInt(key.slice(1), 10) || 0) % 2 ? 1 : -1, t: this._rnd(70, 150), seed: Math.random() * 50 }; this._O.set(key, O); }
    const C = sc._v7f, W = C.W, b = C.b, mx = Math.max(b.m, W * 0.1);
    const cy0 = (band[0] + band[1]) / 2, hy = Math.max(18, (band[1] - band[0]) / 2);
    O.cx = W / 2 + Math.sin(t * 0.011 + O.seed) * W * 0.08;
    O.cy = cy0 + Math.sin(t * 0.017 + O.seed * 2) * hy * 0.2;
    O.rx = Math.max(30, W / 2 - mx - 10) * (0.8 + 0.12 * Math.sin(t * 0.021 + O.seed));
    O.ry = hy * (0.72 + 0.16 * Math.sin(t * 0.023 + O.seed * 3));
    return O;
  },
  /** Unit direction along the loop at (x, y), pulled back onto the fish's lane of the ellipse. */
  _flow(O, x, y, lane, out) {
    const u = (x - O.cx) / O.rx, v = (y - O.cy) / O.ry, r = Math.hypot(u, v) || 1e-3;
    const tu = -v / r * O.dir, tv = u / r * O.dir, k = ((1 + lane) - r) * 1.6;
    let fx = (tu + u / r * k) * O.rx, fy = (tv + v / r * k) * O.ry;
    const m = Math.hypot(fx, fy) || 1; out[0] = fx / m; out[1] = fy / m;
  },

  /* ---------- the frame ---------- */
  pre(sc) {
    for (const f of sc.gs.tankFish || []) {
      const h = this._S.get(f); if (!h) continue;
      // something outside the steering moved the fish (a test, a placement, a resize): accept it
      if (f.baseY !== h.lb && f.y === h.ly && this._calm(f)) { const bob = Math.sin(f.phase * 0.85 + f.id * 0.7) * 12; f.y = f.baseY + bob; }
      h.px = f.x; h.py = f.y; h.pre = true;
    }
  },
  step(sc, dt) {
    const t0 = performance.now(), F = sc.gs.tankFish || [];
    if (!F.length) return;
    const C = sc._v7f || (sc._v7f = { byType: new Map(), spots: null, spotsT: 0, t: 0 });
    C.t += dt; C.spotsT -= dt;
    // per-frame constants (the scene's getters allocate; ask once)
    C.W = sc.W; C.fs = sc._fishScale(); C.b = sc._fishBounds();
    try { C.env = sc._theme() === 'png' ? null : sc._ensureEnv(); } catch (e) { C.env = null; }
    const b = C.b, act = this.activity(sc.gs), food = (sc._foodParticles || []).some(p => !p.eaten && p.alpha > 0.2);
    // groups by species, reused arrays (no garbage per frame)
    for (const arr of C.byType.values()) arr.length = 0;
    for (const f of F) {
      const h = this._state(sc, f);
      if ((h.dimT -= dt) <= 0) this._dims(sc, f, h);
      h.P = this.profile(f);
      let arr = C.byType.get(f.type); if (!arr) C.byType.set(f.type, arr = []); arr.push(f);
      h.calm = this._calm(f) && !(f._u2cd > 0 && food); // between bites at a feeding the old food-seeking keeps the fish
      if (h.calm && h.pre && !h.fresh) { f.x = h.px; f.y = h.py; } // undo the old wander; steering below moves it
      else if (!h.calm && h.pre && !h.fresh) {
        // old movement (flee / food / come-to-tap): keep it, but ease depth changes so nothing snaps
        const dy = f.y - h.py, cap = (90 + 4 * h.ry) * dt;
        if (Math.abs(dy) > cap) f.y = h.py + Math.sign(dy) * cap;
        const ddt = Math.max(dt, 1e-3);
        h.vx = (f.x - h.px) / ddt; h.vy = (f.y - h.py) / ddt;
        if (!isFinite(h.vx) || Math.abs(h.vx) > 400) h.vx = (f.vx || 0) * 24;
        if (!isFinite(h.vy) || Math.abs(h.vy) > 300) h.vy = 0;
        h.a = Math.atan2(h.vy, h.vx); h.s = Math.hypot(h.vx, h.vy); h.chase = null; h.rest = false;
        if (h.mode === 'rest') { h.mode = 'act'; h.mt = this._rnd(4, 10); }
      }
      if (h.fresh && h.P.layer === 'bottom') f.y = this._sandRest(sc, f, h, f.x); // a new bottom dweller settles straight onto the sand
      h.fresh = false; h.pre = false; h.sx = h.sy = 0; h.bx = h.by = 0; h.n = 0;
    }
    for (const [type, arr] of C.byType) {
      if (!arr.length) { C.byType.delete(type); continue; }
      const P = this.profile(arr[0]);
      if (P.social !== 'solo' && arr.length > 1) arr.sort((a, c) => a.id - c.id); // stable leader / mates
    }
    // separation: every pair once, wanted gap scales with both bodies
    let pairs = 0;
    for (let i = 0; i < F.length; i++) {
      const a = F[i], ha = this._S.get(a);
      for (let j = i + 1; j < F.length; j++) {
        const c = F[j], hc = this._S.get(c);
        const dx = c.x - a.x, dy = c.y - a.y, sx = ha.rx + hc.rx, sy = (ha.ry + hc.ry) * 1.15;
        const maxQ = 2.7;
        if (Math.abs(dx) > sx * maxQ || Math.abs(dy) > sy * maxQ) continue;
        pairs++;
        const q = Math.hypot(dx / sx, dy / sy) || 1e-3, ux = dx / sx / q, uy = dy / sy / q;
        const same = a.type === c.type;
        // same-species shoal mates may swim close; anyone else keeps the larger of the two fishes' wishes
        // (so a solitary fish's space is respected by everybody)
        let qa = same && ha.P.social !== 'solo' ? ha.P.S.sep : (ha.P.social === 'solo' ? ha.P.S.sep : 1.5);
        let qc = same && hc.P.social !== 'solo' ? hc.P.S.sep : (hc.P.social === 'solo' ? hc.P.S.sep : 1.5);
        if (!same || ha.P.social === 'solo') { qa = Math.max(qa, Math.min(qc, 1.9)); qc = Math.max(qc, Math.min(qa, 1.9)); }
        if (q < qa) { const k = (1 - q / qa); ha.sx -= ux * k; ha.sy -= uy * k; }
        if (q < qc) { const k = (1 - q / qc); hc.sx += ux * k; hc.sy += uy * k; }
        // hard push: two bodies never stack on one point
        const hq = (a._chasing || c._chasing) ? V7F.HARD_Q_FEED : V7F.HARD_Q;
        if (q < hq) {
          const push = (hq - q) * 0.5, pxv = ux * push * sx, pyv = uy * push * sy;
          const ya = ha.rest ? 0 : (hc.rest ? 1 : 0.5), yc = hc.rest ? 0 : (ha.rest ? 1 : 0.5); // fish lying on the sand only slide sideways
          a.x -= pxv * 0.5; c.x += pxv * 0.5; a.y -= pyv * ya; c.y += pyv * yc;
          if (!ha.calm) a.baseY -= pyv * ya; if (!hc.calm) c.baseY += pyv * yc;
        }
      }
    }
    this.stats.pairs = pairs;
    // shoals: cohesion + alignment with same-species neighbours (capped)
    let neigh = 0;
    for (const arr of C.byType.values()) {
      if (arr.length < 2) continue;
      const P = this._S.get(arr[0]).P;
      if (P.social !== 'school' && P.social !== 'group') continue;
      let gx = 0, gy = 0; for (const o of arr) { gx += o.x; gy += o.y; } gx /= arr.length; gy /= arr.length; // the whole shoal's centre
      for (const f of arr) {
        const h = this._S.get(f), R = P.S.R * Math.max(h.L, 30), R2 = R * R;
        let n = 0, cx = 0, cy = 0, ax = 0, ay = 0;
        for (const o of arr) {
          if (o === f) continue;
          const dx = o.x - f.x, dy = o.y - f.y; neigh++;
          if (dx * dx + dy * dy > R2) continue;
          const ho = this._S.get(o);
          cx += o.x; cy += o.y; ax += ho.vx; ay += ho.vy;
          if (++n >= V7F.NEIGH) break;
        }
        if (n) { h.n = n; h.bx = cx / n - f.x; h.by = cy / n - f.y; const am = Math.hypot(ax, ay) || 1; h.ax = ax / am; h.ay = ay / am; }
        else { h.n = -1; h.bx = gx - f.x; h.by = gy - f.y; } // lost: head for the shoal
        h.gox = gx - f.x; h.goy = gy - f.y; // offset to the whole shoal's centre (stops a shoal from splitting into two rings)
      }
    }
    this.stats.neigh = neigh;
    let pat = null, doc = 0; // doctor shrimp: 1 = the patient waits for it (slow), 2 = being cleaned (holds still)
    try { pat = typeof U2Care !== 'undefined' ? U2Care.patient(sc.gs) : null; const sh = pat && sc._u2c && sc._u2c.shrimp[0]; doc = sh ? (sh.working ? 2 : 1) : 0; } catch (e) { /* */ }
    // steer every calm fish
    const n = Math.min(6, Math.max(1, Math.ceil(dt / 0.05))), sdt = dt / n;
    for (const f of F) {
      const h = this._S.get(f);
      if (!h.calm) { this._tilt(f, h, dt); continue; }
      for (let k = 0; k < n; k++) this._steer(sc, f, h, sdt, b, act, C, f === pat ? doc : 0);
      this._tilt(f, h, dt);
      // hand the result back in the old units so feeding / flee / drawing carry on smoothly
      const face = f.targetFacing || f.facing || 1;
      f.vx = face * Math.max(0.002, h.s / 24);
      f.baseY = f.y - Math.sin(f.phase * 0.85 + f.id * 0.7) * 12;
    }
    for (const f of F) { const h = this._S.get(f); h.lx = f.x; h.ly = f.y; h.lb = f.baseY; }
    this.stats.frames++; this.stats.ms += performance.now() - t0;
  },

  _goal(sc, f, h, b, band, C) {
    const P = h.P, W = C.W, mx = Math.max(b.m, h.rx + 10);
    if (P.layer === 'hide') {
      const sp = this._spots(sc);
      if (h.spot < 0 || h.spot >= sp.length || (h.spotT -= h.gt0 || 0) < 0) { h.spot = (f.id * 7 + (Math.random() * 3 | 0)) % sp.length; h.spotT = this._rnd(40, 90); }
      const s = sp[h.spot];
      if (Math.random() < 0.12) { h.gx = this._rnd(mx, W - mx); h.gy = this._rnd(band[0], band[1]); }
      else { h.gx = Math.max(mx, Math.min(W - mx, s.x + this._rnd(-70, 70))); h.gy = Math.max(b.minY, Math.min(b.maxY, s.y + this._rnd(-50, 20))); }
    } else {
      // pick somewhere ahead-ish more often than behind, so paths are long and gentle
      const dir = Math.cos(h.a) >= 0 ? 1 : -1, ahead = Math.random() < 0.7 ? dir : -dir;
      const span = W - 2 * mx, x = f.x + ahead * this._rnd(0.25, 0.7) * span;
      h.gx = Math.max(mx, Math.min(W - mx, x)); h.gy = this._rnd(band[0], band[1]);
    }
    h.gt = this._rnd(6, 14); h.gt0 = h.gt;
  },

  _steer(sc, f, h, dt, b, act0, C, doc) {
    const healing = doc === 2;
    const P = h.P, M = P.M, S = P.S, W = C.W, t = C.t;
    const act = P.noct ? 1.55 - act0 : act0;
    const arr = C.byType.get(f.type), cnt = arr ? arr.length : 1;
    const shoal = (P.social === 'school' || P.social === 'group') && cnt >= 2;
    const hungry = sc._p7Hungry ? sc._p7Hungry(f) : 0;
    // speed and turn rate from size: v grows gently with body length, the turn radius with it
    const L = h.L, fs = C.fs;
    let v0 = (6 + (f.def.speed || 1) * 8) * Math.max(0.8, Math.min(1.5, Math.pow(L / 70, 0.35)));
    v0 *= (0.55 + 0.45 * act) * (sc._p7SpeedMult ? sc._p7SpeedMult(f) : 1) * (0.9 + (h.seed % 1) * 0.2);
    const bandH = Math.max(40, b.maxY - b.minY);
    const Rturn = Math.max(14, Math.min(Math.min(W, bandH) * 0.15, L * M.rm * Math.max(0.6, Math.sqrt(L / 60))));
    // layer band (hungry fish sink a little, as before)
    const lb = P.L.b, sink = hungry * 0.35;
    const band = [b.minY + bandH * Math.min(0.95, lb[0] + sink * (1 - lb[0])), b.minY + bandH * Math.min(1, lb[1] + sink * (1 - lb[1]) * 0.5)];
    const onSand = P.layer === 'bottom';
    const restY = onSand ? this._sandRest(sc, f, h, f.x) : 0;
    // rhythm: active ↔ rest (schools keep moving; a pair follower copies its leader)
    const mate = P.social === 'pair' && arr ? (arr.indexOf(f) % 2 === 1 ? arr[arr.indexOf(f) - 1] : null) : null;
    const hm = mate && this._S.get(mate);
    if (shoal && P.social === 'school') { h.mode = 'act'; }
    else if (hm && hm.calm) { h.mode = hm.mode; }
    else if ((h.mt -= dt) <= 0) {
      if (h.mode === 'act') { h.mode = M.rest[1] > 0 ? 'rest' : 'act'; h.mt = this._rnd(M.rest[0], M.rest[1]) / act || this._rnd(M.act[0], M.act[1]); }
      else { h.mode = 'act'; h.mt = this._rnd(M.act[0], M.act[1]) * act; if (M.burst) h.gt = 0; }
    }
    if (healing || f._v5wag > 0) h.mode = 'rest';
    const resting = h.mode === 'rest';
    // desired velocity
    let dx = 0, dy = 0, sd = v0 * M.sp, turnK = 1;
    if (resting) sd = v0 * (healing ? 0.03 : M.rs);
    else if (M.burst) { sd = v0 * M.burst; turnK = 2.5; }
    if (shoal && P.social === 'school' && !resting) sd = v0 * Math.max(M.sp, 1.4) * (0.94 + 0.12 * Math.sin(t * 0.05 + (this._S.get(arr[0]).seed))); // the shoal moves as one
    if (shoal && h.n) { const along = ((h.bx + h.gox) * 0.5 * Math.cos(h.a) + (h.by + h.goy) * 0.5 * Math.sin(h.a)) / Math.max(h.L * 2.5, 20); sd *= Math.max(0.7, Math.min(1.45, 1 + along * 0.3)); } // stragglers catch up, leaders ease off
    if (f._v5tr || f._p7roll > 0) sd *= 0.5;
    if (doc === 1) sd = Math.min(sd, v0 * 0.35); // waits at the 'cleaning station'
    // 1) where it is heading: a wander goal, the loop current, or its mate / leader
    let orbitW = shoal ? (P.social === 'school' ? 1 : (S.orbit || 0) * (cnt < 3 ? 0.4 : 1)) : (M.orbit || 0); // a school rides the loop current as one
    const gd = shoal && h.n ? Math.hypot(h.gox, h.goy) : 0;
    const far = shoal && h.n ? Math.min(1, gd / (Math.max(h.L, 24) * 5)) : 0; // away from the shoal: join it first
    if (far) orbitW *= 1 - 0.7 * far;
    if ((h.gt -= dt) <= 0 || Math.hypot(h.gx - f.x, h.gy - f.y) < Math.max(20, h.rx)) this._goal(sc, f, h, b, band, C);
    let gx = h.gx, gy = h.gy;
    if (hm) { // follow the mate: a little behind and beside it
      const back = Math.cos(hm.a) >= 0 ? -1 : 1;
      gx = mate.x + back * h.L * S.mate; gy = mate.y + (h.seed % 2 < 1 ? -1 : 1) * h.ry * 1.6;
    } else if (shoal && arr[0] !== f) { // shoal: drift toward the leader's goal
      const lh = this._S.get(arr[0]); gx = lh.gx + (h.seed % 7 - 3.5) * h.L * 0.5; gy = lh.gy + (h.seed % 5 - 2.5) * h.ry;
    }
    if (onSand) gy = resting ? restY : restY - h.ry * this._lift(M, h, t);
    let tx = gx - f.x, ty = gy - f.y; const tm = Math.hypot(tx, ty) || 1; tx /= tm; ty /= tm;
    const wGoal = 1 - orbitW;
    dx += tx * wGoal; dy += ty * wGoal;
    if (orbitW > 0) {
      const key = shoal ? f.type : 'c' + f.id, O = this._orbit(sc, key, band, t), fl = C.fl || (C.fl = [0, 0]);
      if ((O.t -= dt / Math.max(1, cnt)) <= 0) { O.dir = -O.dir; O.t = this._rnd(80, 160); } // now and then the whole shoal turns about
      this._flow(O, f.x, f.y, h.lane, fl);
      dx += fl[0] * orbitW * 1.4; dy += fl[1] * orbitW * 1.4;
    }
    if (shoal && h.n) {
      const Rr = S.R * Math.max(h.L, 30), cm = Math.hypot(h.bx, h.by);
      if (cm > 1) { const k = S.coh * Math.min(1.6, cm / Rr * 3); dx += h.bx / cm * k; dy += h.by / cm * k; }
      if (far > 0.2 && gd > 1) { const k = S.coh * 1.8 * far; dx += h.gox / gd * k; dy += h.goy / gd * k; }
      if (h.n > 0) { dx += h.ax * S.ali; dy += h.ay * S.ali; }
    }
    // 2) style flavour: meander sways, rays glide in waves, hoverers bob
    if (M.sway) { const s = Math.sin(t * 1.1 + h.seed) * 0.55; const c = Math.cos(s), si = Math.sin(s); const nx = dx * c - dy * si; dy = dx * si + dy * c; dx = nx; }
    if (M.wave) dy += Math.sin(t * 0.55 + h.seed) * 0.45;
    // 3) stay in the band and away from the glass; spacing
    const bm = Math.max(dx * dx + dy * dy, 1e-6) ** 0.5; dx /= bm; dy /= bm;
    if (!onSand) {
      if (f.y < band[0]) dy += Math.min(1.2, (band[0] - f.y) / 40); else if (f.y > band[1]) dy -= Math.min(1.2, (f.y - band[1]) / 40);
    }
    const xLo = Math.max(b.m, h.rx + 6), xHi = W - xLo, look = Rturn * 2.1 + h.rx * 0.5; // room for a full U-turn
    const vxs = Math.cos(h.a);
    if (f.x < xLo + look && vxs < 0.2) { const k = Math.min(2, (xLo + look - f.x) / look); dx += k * k * 1.5; dy += (f.y < (band[0] + band[1]) / 2 ? 1 : -1) * k * 0.4; }
    if (f.x > xHi - look && vxs > -0.2) { const k = Math.min(2, (f.x - (xHi - look)) / look); dx -= k * k * 1.5; dy += (f.y < (band[0] + band[1]) / 2 ? 1 : -1) * k * 0.4; }
    dx += h.sx * 1.4; dy += h.sy * 1.4;
    // territorial: now and then chase an intruder off for a moment
    if (P.terr && !resting && act0 > 0.7) this._territory(sc, f, h, dt, arr);
    if (h.chase) {
      const o = h.chase.o, cx = o.x - f.x, cy = o.y - f.y, cm = Math.hypot(cx, cy) || 1;
      dx = cx / cm; dy = cy / cm; sd = v0 * 2.4; turnK = 2.2;
      if ((h.chase.t -= dt) <= 0 || cm < (h.rx + this._S.get(o).rx) * 1.3 || !this._calm(o)) {
        if (cm < (h.rx + this._S.get(o).rx) * 2) { const dir = o.x >= f.x ? 1 : -1; o.vx = dir * o.def.speed * 2.4; o.fleeTimer = 0.9; sc._setFacing(o, dir); }
        h.chase = null; h.cd = this._rnd(25, 45);
      }
    }
    // 4) turn toward the wanted direction at a rate set by the turn radius (no snapping)
    const want = Math.atan2(dy, dx), dm = Math.hypot(dx, dy);
    if (dm > 0.05 && (h.s > 0.5 || !resting)) {
      let da = want - h.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > Math.PI * 0.9) { // reversing: arc into the open water, not into the wall
        const down = f.y < (band[0] + band[1]) / 2; const right = Math.cos(h.a) >= 0;
        da = Math.abs(da) * ((right ? down : !down) ? 1 : -1);
      }
      const rate = Math.max(0.25, Math.min(4, Math.max(h.s, 8 * fs) / Rturn)) * turnK;
      h.a += Math.max(-rate * dt, Math.min(rate * dt, da));
      h.a = Math.atan2(Math.sin(h.a), Math.cos(h.a));
    }
    const acc = Math.max(4, v0 * (M.burst && !resting ? 5 : 1.1)) * dt;
    h.s += Math.max(-acc * 1.3, Math.min(acc, sd - h.s));
    if (h.s < 0) h.s = 0;
    let vx = Math.cos(h.a) * h.s, vy = Math.sin(h.a) * h.s;
    const pm = V7F.PITCH * Math.max(h.s, 4);
    if (vy > pm) vy = pm; else if (vy < -pm) vy = -pm;
    // spacing also nudges directly (heading turns are slow for big fish)
    vx += h.sx * v0 * 0.45; vy += h.sy * v0 * 0.45;
    // resting / hovering: settle softly toward the goal depth, with a slow bob
    if (resting || M.bob) {
      const ty0 = onSand ? (resting ? restY : gy) : Math.max(band[0], Math.min(band[1], gy));
      const bob = M.bob && !onSand ? Math.sin(t * 0.9 + h.seed) * 3 : 0;
      vy += Math.max(-8, Math.min(8, (ty0 + bob - f.y) * 0.6)) * (resting ? 1 : 0.4);
    }
    if (onSand) { // bottom dwellers: the sand holds them; when gliding they lift a little and settle again
      const ty1 = resting ? restY : restY - h.ry * this._lift(M, h, t);
      const vmax = Math.abs(ty1 - f.y) > h.ry * 3 ? Math.max(v0 * 1.5, 40) : v0; // far above the sand (after a scare): swim down properly
      vy = Math.max(-vmax, Math.min(vmax, (ty1 - f.y) * 1.6));
    }
    h.vx = vx; h.vy = vy; h.rest = resting && onSand && Math.abs(f.y - restY) < 3;
    f.x += vx * dt; f.y += vy * dt;
    // hard limits
    const hx = Math.max(b.minX, h.rx + 2);
    if (f.x < hx) { f.x = hx; if (Math.cos(h.a) < 0) h.s *= 0.9; } // pressed against the glass: slow down while it turns (no snap)
    if (f.x > W - hx) { f.x = W - hx; if (Math.cos(h.a) > 0) h.s *= 0.9; }
    const yLo = b.minY * 0.85, yHi = onSand ? restY + 1 : b.maxY + 12;
    if (f.y < yLo) f.y = yLo; if (f.y > yHi) f.y = yHi;
    // face where it swims (with a dead band so a hovering fish does not flicker)
    if (Math.abs(vx) > Math.max(1.2, h.s * 0.3) && !(f._v5wag > 0)) { const dir = vx > 0 ? 1 : -1; if ((f.targetFacing || f.facing) !== dir) sc._setFacing(f, dir); }
  },
  _lift(M, h, t) {
    if (M === V7F_MOVES.crawl) return 0;
    if (M === V7F_MOVES.rest) return 0.3 + 0.12 * Math.sin(t * 0.8 + h.seed); // flatfish skim just over the sand
    if (M === V7F_MOVES.glide) return 1.6 + 0.9 * Math.sin(t * 0.55 + h.seed);
    return 0.8 + 0.3 * Math.sin(t * 0.4 + h.seed);
  },
  _territory(sc, f, h, dt, arr) {
    if (h.chase || (h.cd -= dt) > 0) return;
    h.cd = 1 + Math.random(); // look around about once a second
    if (Math.random() > 0.3) return;
    const R = h.L * 3;
    let best = null, bd = R;
    for (const o of sc.gs.tankFish) {
      if (o === f || !this._calm(o)) continue;
      const ho = this._S.get(o); if (!ho || ho.L > h.L * 1.4) continue; // it does not pick fights with much bigger fish
      const d = Math.hypot(o.x - f.x, o.y - f.y); if (d < bd) { bd = d; best = o; }
    }
    if (best) h.chase = { o: best, t: this._rnd(0.8, 1.3) };
  },
  _tilt(f, h, dt) {
    let want = 0;
    if (!h.P.up && !h.rest && h.s > 1) {
      const face = f.facing || 1;
      want = face * Math.atan2(h.vy, Math.max(Math.abs(h.vx), 2)) * 0.8;
      if (f.targetFacing != null && f.facing !== f.targetFacing) want *= 0.3; // mid-turn
      const mt = V7F.TILT * Math.min(1, Math.sqrt(70 / Math.max(h.L, 1))); // long bodies pitch less
      want = Math.max(-mt, Math.min(mt, want));
    }
    h.tilt += (want - h.tilt) * Math.min(1, dt * 3);
  },
  tilt(f) { const h = this._S.get(f); return h ? h.tilt : 0; },
  /** Debug / tests: the live state of a fish. */
  peek(f) { return this._S.get(f) || null; },
};

/* ---------- wiring (V7-F) ---------- */
if (typeof TankScene !== 'undefined') {
  const TP = TankScene.prototype;
  const origUpd = TP.update; // V7-F: outermost — feeding, flee, bloodline, Keep.dwell and critters run inside it
  TP.update = function (dt) {
    if (!Habits.on || !this.gs || !this.gs.tankFish) return origUpd.apply(this, arguments);
    try { Habits.pre(this); } catch (e) { /* */ }
    const r = origUpd.apply(this, arguments);
    try { Habits.step(this, Math.min(0.3, Math.max(0, dt || 0))); } catch (e) { console.warn('V7-F habits', e); }
    return r;
  };
  const origDraw = TP._p7DrawFish; // V7-F: pitch the body along the swim direction
  if (typeof origDraw === 'function') TP._p7DrawFish = function (ctx, f, dt, fs) {
    const a = Habits.on ? Habits.tilt(f) : 0;
    if (Math.abs(a) < 0.02) return origDraw.call(this, ctx, f, dt, fs);
    const x = f.x, y = f.y; // no save/restore: rotate in, draw (balanced inside), rotate back out
    ctx.translate(x, y); ctx.rotate(a); ctx.translate(-x, -y);
    try { return origDraw.call(this, ctx, f, dt, fs); } finally { ctx.translate(x, y); ctx.rotate(-a); ctx.translate(-x, -y); }
  };
}
