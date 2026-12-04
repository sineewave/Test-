'use strict';
// AquaWorld — V3-F 巨物战：多阶段搏斗（冲刺 / 深潜 / 跃出水面 / 拉锯 / 翻滚 / 靠船）+ 巨物结算演出
/* ==========================================================================
   BOSS FIGHTS
   Loaded right after js/scenes/fishing.js. The fight model is created through the shared
   FishFight constructor (fishing.js, marked // V3-F): `new FishFight(profile, gear, grade, fish)`
   returns a BossFightModel when BossFight.isBoss(def, fish) says so — so every caller of the
   fight model (the dock, trolling …) gets boss fights for free. The model has the same
   interface as FishFight (T, S, D, P, warn, phase, phaseT, phaseDur, redStart, snapTime, redTime,
   inGreen, p, g, t, result, update(dt, holding)) plus `boss` (the boss def) and `timeScale`.

   Public API
     BossFight.isBoss(def, info)            def = FISH_TYPES entry; info = fish | {frac} | size fraction 0..1
     BossFight.create(profile, gear, grade, def, fish)  → BossFightModel
     BossFight.maybe(profile, gear, grade, fish)        → model or null (used by FishFight)
     BossFight.LIST                          boss defs by type id
     window.__forceBoss(typeId, {grade, frac}) start a boss fight right now (tests / debug)
     BossFight.enabled = false                switch 巨物 off (plain FishFight for everyone)
     profile.noBoss = true                    opt one fight out (e.g. a mode that wants the plain model)
   Note: catches forced with the scene's `debugSpecies` test hook never roll a trophy size, so
   older playtests stay deterministic; legendary giants (always bosses) still are.
   Scene glue (FishingScene hooks, all tolerant of a missing scene feature):
     onHook, frame, onLanded, onLost, openShow, press, closeShow, hint, drawUnder, drawOverlay,
     retryDef, onNotice
   State: gs.bosses = { [typeId]: { n, best:{cm,kg,day}, firstDay, tries, lost } } (saved via the
   SaveSystem wrap pattern of js/day.js; old saves load with {}).
   ========================================================================== */

/** Phase kinds. tele = telegraph seconds, dur = action seconds [min, max]. */
const BOSS_PHASES = {
  intro: { name: '巨物来袭', col: '#ffcf5a' },
  run:   { name: '冲刺', col: '#ff8a6b', tele: 0.95, dur: [2.6, 3.4], warn: '它要冲刺了！准备放线', act: '冲刺！松手放线，别硬拉' },
  dive:  { name: '深潜', col: '#6fb2ff', tele: 0.85, dur: [3.6, 4.6], warn: '它要往深处钻了！', act: '深潜！轻点收线，稳在绿区' },
  leap:  { name: '跃出水面', col: '#ffe3a3', tele: 1.05, dur: [1.15, 1.15], warn: '它要跳了！准备松手', act: '跳起来了！快松手！' },
  tug:   { name: '拉锯', col: '#86c07a', tele: 0.6, dur: [4.6, 5.6], warn: '拉锯战要开始了', act: '拉锯！跟着节奏收放，耗它体力' },
  roll:  { name: '翻滚', col: '#d78bff', tele: 0.7, dur: [3.6, 4.4], warn: '它要翻身了！', act: '翻滚绞线！跟着摆动收放' },
  rest:  { name: '喘息', col: '#a8e0e3', dur: [2.1, 2.6], act: '它累了，趁机收线！' },
  boat:  { name: '靠船', col: '#ffcf5a', act: '最后一下！收线拉到船边！' },
};
/** Bosses: always (legendary giants) or trophy (big game only when it rolls a trophy size). */
const BOSS_LIST = {
  53: { title: '大洋之王', hp: 48, power: 1.0, script: ['run', 'dive', 'tug', 'leap', 'run', 'dive'] },
  38: { title: '长江活化石', hp: 48, power: 0.98, script: ['dive', 'tug', 'leap', 'dive', 'run'] },
  58: { title: '传说中的海龙王', hp: 42, power: 0.94, script: ['roll', 'dive', 'run', 'roll', 'leap'] },
  59: { title: '四亿年的幽灵', hp: 40, power: 0.96, script: ['dive', 'tug', 'roll', 'dive'] },
  30: { title: '扬帆的闪电', hp: 32, power: 0.96, trophy: true, script: ['leap', 'run', 'leap', 'tug'] },
  55: { title: '深蓝剑客', hp: 34, power: 0.98, trophy: true, script: ['run', 'leap', 'dive', 'leap'] },
  54: { title: '锤头霸主', hp: 32, power: 0.98, trophy: true, script: ['run', 'tug', 'dive', 'run'] },
  52: { title: '黄金长鳍', hp: 30, power: 0.95, trophy: true, script: ['run', 'dive', 'tug', 'leap'] },
  11: { title: '深海霸主', hp: 32, power: 0.98, trophy: true, script: ['tug', 'run', 'dive', 'roll'] },
};
const BOSS_TROPHY_FRAC = 0.68;   // size fraction (birthScale 0.35..1 → 0..1) that makes big game a 巨物
const BOSS_INTRO = 2.2;          // seconds of 「巨物来袭！」
const BOSS_SPOOL = 1.7;          // D beyond this: the reel is empty → line gone
const BOSS_RETRY_S = 90;         // a lost boss lingers this long (real seconds) for one more try

class BossFightModel {
  constructor(profile, gear, grade, def, fish) {
    const B = BOSS_LIST[def.id];
    this.boss = B; this.def = def; this.typeId = def.id; this.fish = fish || null;
    this.p = Object.assign({}, profile, { style: 'boss', kind: 'boss', label: BOSS_PHASES.intro.name, power: B.power, reel: 0.14, stamina: B.hp });
    this.g = gear;
    this.T = grade === 'perfect' ? 0.5 : 0.44; this.S = grade === 'perfect' ? 0.9 : 1; this.D = grade === 'perfect' ? 0.92 : 1;
    this.t = 0; this.P = 0.3; this.warn = 0; this.phase = 'rest'; this.phaseT = 0; this.phaseDur = BOSS_INTRO;
    this.redTime = 0; this.slackTime = 0; this.result = null; this.inGreen = false; this.swing = 0;
    this.redStart = gear.redStart; this.snapTime = gear.snapTime * 1.3;
    this.saves = { snap: 1, slack: 1 };
    this.events = []; this._seq = 0; this.si = -1; this.timeScale = 1;
    this.bp = 'intro'; this.stage = 'act'; this.bpT = 0; this.bpDur = BOSS_INTRO;
    this.seen = ['intro']; this.reason = null; this.greenT = 0;
  }
  get phaseName() { return BOSS_PHASES[this.bp].name; }
  _jit() { this._seq++; return ((this._seq * 7919) % 100) / 100; }
  _set(bp, stage, dur) {
    const fresh = bp !== this.bp;
    this.bp = bp; this.stage = stage; this.bpT = 0; this.bpDur = dur;
    this.p.label = BOSS_PHASES[bp].name;
    if (fresh && !this.seen.includes(bp)) this.seen.push(bp);
    this.events.push({ type: 'stage', bp, stage, fresh });
  }
  _start(bp) {
    const ph = BOSS_PHASES[bp];
    if (bp === 'boat') return this._set('boat', 'act', 1e9);
    if (ph.tele) return this._set(bp, 'tele', ph.tele);
    this._set(bp, 'act', ph.dur[0] + (ph.dur[1] - ph.dur[0]) * this._jit());
  }
  _nextStep() {
    if (this.S <= 0.06) return this._start('boat');
    const sc = this.boss.script;
    this.si = (this.si + 1) % sc.length;
    this._start(sc[this.si]);
  }
  /** Phase machine: intro → (telegraph → action → 喘息)… → 靠船 once the boss is spent. */
  _advance() {
    if (this.bpT < this.bpDur) return;
    const bp = this.bp, ph = BOSS_PHASES[bp];
    if (bp === 'intro' || bp === 'rest') return this._nextStep();
    if (this.stage === 'tele') {
      if (bp === 'leap') return this._set('leap', 'air', ph.dur[0]), this.events.push({ type: 'leapOut' });
      return this._set(bp, 'act', ph.dur[0] + (ph.dur[1] - ph.dur[0]) * this._jit());
    }
    if (bp === 'leap' && this.stage === 'air') { this.events.push({ type: 'leapIn' }); return this._set('leap', 'splash', 0.9); }
    if (this.S <= 0.06) return this._start('boat');
    this._start('rest');
  }
  /** Raw pull by phase (before power and fatigue). Sets warn / swing / legacy phase names. */
  _pull() {
    const bp = this.bp, st = this.stage, u = this.bpT / (this.bpDur || 1), t = this.t;
    this.warn = st === 'tele' ? 0.4 + 0.6 * Math.min(1, u) : 0;
    this.swing = 0;
    if (st === 'tele') return bp === 'leap' ? 0.5 + 0.2 * u : bp === 'dive' ? 0.55 + 0.15 * u : 0.42 + 0.08 * u;
    switch (bp) {
      case 'intro': return 0.4 + 0.06 * Math.sin(t * 2);
      case 'run': return 1.2 * (u < 0.1 ? 0.5 + u * 5 : 1) + 0.04 * Math.sin(t * 9);
      case 'dive': return 0.92 + 0.05 * Math.sin(t * 2.2);
      case 'leap': return st === 'air' ? 1.0 : 0.32 + 0.3 * Math.max(0, 1 - u * 2);
      case 'tug': {
        const k = (this.bpT % 1.3) / 1.3;
        if (k > 0.8) this.warn = 0.35 + (k - 0.8) * 2.5;
        return k < 0.28 ? 1.05 : 0.42 + 0.05 * Math.sin(t * 3);
      }
      case 'roll': {
        const s = this.swing = Math.sin(this.bpT * Math.PI * 2 / 1.15 - Math.PI / 2);
        return 0.34 + 0.78 * Math.pow((1 + s) / 2, 1.5);
      }
      case 'rest': return 0.3 + 0.04 * Math.sin(t * 1.5);
      case 'boat': {
        const k = (this.bpT % 2.4) / 2.4; // one last thrash every 2.4 s, telegraphed
        if (k > 0.72 && k < 0.84) this.warn = 0.5;
        return k >= 0.84 ? 0.85 : 0.34 + 0.04 * Math.sin(t * 2);
      }
    }
    return 0.4;
  }
  /** Advance; returns null or 'snap' | 'shake' | 'land' (same contract as FishFight#update). */
  update(dt, holding) {
    if (this.result) return this.result;
    this.t += dt; this.bpT += dt;
    this._advance();
    const bp = this.bp, st = this.stage, air = bp === 'leap' && st === 'air';
    this.timeScale = air ? 0.42 : (bp === 'leap' && st === 'splash' && this.bpT < 0.25) ? 0.7 : 1;
    // legacy phase names (fishing.js reads them for sounds / hints)
    this.phase = st === 'tele' ? 'warn' : (st !== 'tele' && ['run', 'dive', 'tug', 'roll'].includes(bp)) || air ? 'pull' : 'rest';
    this.phaseT = this.bpT; this.phaseDur = this.bpDur;
    const fatigue = 0.74 + 0.26 * this.S;
    const P = this.P = this._pull() * this.p.power * fatigue;
    let target, k;
    if (air) { target = holding ? 1.22 : 0.24; k = holding ? 6 : 4.5; } // bow to the king: slack line while it's airborne
    else { target = holding ? 0.27 + 0.72 * P : Math.max(0, 0.62 * P - 0.13); k = holding ? 3.2 : 3.6; }
    if (bp === 'intro') target = 0.3 + 0.3 * P;
    this.T += (target - this.T) * (1 - Math.exp(-k * dt));
    const T = this.T, green = T >= FISH_TENSION.green0 && T <= FISH_TENSION.green1;
    this.inGreen = green; if (green) this.greenT += dt;
    // stamina: each phase tires it at its own rate while you keep the line in the comfort zone
    const mult = { intro: 0, run: 1.25, dive: 1.4, leap: 2.2, tug: 1.7, roll: 1.5, rest: 0.35, boat: 0 }[bp] * (st === 'tele' ? 0.6 : 1);
    this.S = Math.max(0, this.S - dt / this.boss.hp * mult * (green ? 1 : T > FISH_TENSION.green1 ? 0.5 : 0.12));
    // distance
    if (holding && bp !== 'intro') {
      let rate = this.p.reel * this.g.reelSpeed * (0.35 + 0.65 * (1 - this.S)) * Math.max(0.15, 1 - 0.6 * Math.min(P, 1)) * (T > FISH_TENSION.slack ? 1 : 0.4);
      if (bp === 'rest') rate *= 2.2; else if (bp === 'boat') rate *= 2.6; else if (air) rate *= 0.2;
      this.D -= dt * rate;
    } else if (!holding) this.D += dt * P * (bp === 'run' && st === 'act' ? 0.1 : 0.045);
    if (bp === 'dive' && st === 'act') this.D += dt * 0.02;
    this.D = Math.max(bp === 'boat' ? 0 : 0.2, this.D);
    if (this.D >= BOSS_SPOOL) { this.reason = 'spool'; return (this.result = 'snap'); }
    // snap: one rescue per fight (鱼线撑住了！)
    if (T >= this.redStart) {
      this.redTime += dt * Math.min(3, 1 + 2 * (T - this.redStart) / (1 - this.redStart)) * (air ? 1.4 : 1);
      if (this.redTime >= this.snapTime) {
        if (this.saves.snap > 0) { this.saves.snap--; this.redTime = this.snapTime * 0.3; this.T = this.redStart - 0.16; this.events.push({ type: 'save', what: 'snap' }); }
        else { this.reason = air ? 'leap' : 'snap'; return (this.result = 'snap'); }
      }
    } else this.redTime = Math.max(0, this.redTime - dt);
    // slack: one rescue too
    if (this.t > BOSS_INTRO && !air && T < FISH_TENSION.slack) {
      this.slackTime += dt;
      if (this.slackTime >= 2.4) {
        if (this.saves.slack > 0) { this.saves.slack--; this.slackTime = 0.6; this.events.push({ type: 'save', what: 'slack' }); }
        else { this.reason = 'slack'; return (this.result = 'shake'); }
      }
    } else this.slackTime = Math.max(0, this.slackTime - dt * 2);
    if (bp === 'boat' && this.D <= 0) { this.D = 0; return (this.result = 'land'); }
    return null;
  }
}

const BossFight = (() => {
  const LIST = BOSS_LIST, PH = BOSS_PHASES;
  const FONT = typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'system-ui,sans-serif';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const easeOut = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
  const qn = (n, min = 1) => (typeof Quality !== 'undefined' && Quality.n ? Quality.n(n, min) : n);
  const lowQ = () => typeof Quality !== 'undefined' && Quality.level === '低';
  let enabled = true;

  /* ---------------- who is a boss ---------------- */
  function sizeFrac(info) {
    if (info == null) return null;
    if (typeof info === 'number') return info;
    if (typeof info.frac === 'number') return info.frac;
    if (typeof info.birthScale === 'number') return (info.birthScale - 0.35) / 0.65;
    return null;
  }
  function isBoss(def, info) {
    if (!enabled || !def) return false;
    const B = LIST[def.id]; if (!B) return false;
    if (!B.trophy) return true;
    const f = sizeFrac(info);
    return f != null && f >= BOSS_TROPHY_FRAC;
  }
  function create(profile, gear, grade, def, fish) { return new BossFightModel(profile, gear, grade, def, fish); }
  function maybe(profile, gear, grade, fish) {
    const id = (profile && profile.typeId) ?? (fish && fish.type);
    const def = typeof FISH_TYPES !== 'undefined' ? FISH_TYPES[id] : null;
    return def && isBoss(def, fish) ? create(profile, gear, grade, def, fish) : null;
  }
  function sizeClass(def, fish) {
    const f = clamp(sizeFrac(fish) ?? 0.5, 0, 1), leg = def.rarity === 'legendary';
    return (leg ? '传说 · ' : '') + (f >= 0.85 ? '超巨型' : f >= 0.6 ? '巨型' : '大型');
  }

  /* ---------------- save state ---------------- */
  function bosses(gs) { gs = gs || (typeof Game !== 'undefined' && Game.state); if (!gs) return {}; if (!gs.bosses || typeof gs.bosses !== 'object' || Array.isArray(gs.bosses)) gs.bosses = {}; return gs.bosses; }
  function sanitize(R) {
    const out = {}; if (!R || typeof R !== 'object' || Array.isArray(R)) return out;
    const num = v => (Number.isFinite(+v) ? +v : 0);
    for (const [k, r] of Object.entries(R)) {
      if (!LIST[k] || !r || typeof r !== 'object') continue;
      const o = { n: Math.max(0, Math.round(num(r.n))), firstDay: num(r.firstDay) || 0, tries: Math.max(0, Math.round(num(r.tries))), lost: Math.max(0, Math.round(num(r.lost))) };
      if (r.best && num(r.best.cm) > 0) o.best = { cm: num(r.best.cm), kg: num(r.best.kg), day: num(r.best.day) || 1 };
      out[k] = o;
    }
    return out;
  }

  /* ---------------- scene glue: fight ---------------- */
  function ui(sc) { return sc._boss || (sc._boss = { introT: 0, callout: null, flash: 0, lost: null, retry: null }); }
  function live(text) { const el = typeof document !== 'undefined' && document.getElementById('boss-live'); if (el) el.textContent = text; }

  function onHook(sc, f, G) {
    const fight = sc.fight, U = ui(sc);
    U.introT = 0; U.callout = null; U.flash = 0; U.lost = null; U.cls = sizeClass(f.def, f); U.sil = 0;
    U.retried = !!(U.retry && U.retry.type === f.type && U.retry.used);
    U.retry = null;
    sc._shake(9, 0.6); sc._zoom(0.06, fight.anchorX, fight.hookDepth);
    for (let i = 0; i < 3; i++) sc._ripple(fight.anchorX, G.waterY, 30 + i * 18, i * 0.15, 1);
    const B = bosses(sc.gs), r = B[f.type] || (B[f.type] = { n: 0, firstDay: 0, tries: 0, lost: 0 });
    r.tries++;
    try { AudioManager.sfxWarn?.(); } catch (e) { /* */ }
    live(`巨物来袭！${f.def.name}`);
  }

  /** Per-frame: consume model events (juice) and steer the hooked fish. Returns [tx, ty, rot]. */
  function frame(sc, f, G, dt, tx, ty, rot) {
    const fight = sc.fight, U = ui(sc), bp = fight.bp, st = fight.stage, u = fight.bpT / (fight.bpDur || 1);
    for (const e of fight.events.splice(0)) {
      if (e.type === 'stage' && (e.stage === 'tele' || (e.fresh && e.stage !== 'splash'))) {
        const ph = PH[e.bp];
        U.callout = { t: 0, name: ph.name, sub: e.stage === 'tele' ? ph.warn : ph.act, col: ph.col };
        if (e.bp === 'boat') { sc._shake(4, 0.3); live('靠船！最后一下'); }
        if (e.stage === 'tele') live(ph.warn);
      } else if (e.type === 'leapOut') {
        sc._splash(f.x, G.waterY, qn(26, 10), 1.8); sc._ripple(f.x, G.waterY, 50, 0, 1); sc._shake(6, 0.35);
        try { AudioManager.sfxSplash?.(); } catch (x) { /* */ }
      } else if (e.type === 'leapIn') {
        sc._splash(f.x, G.waterY, qn(34, 12), 2.1); sc._ripple(f.x, G.waterY, 60, 0, 1); sc._ripple(f.x, G.waterY, 36, 0.2, 1); sc._shake(10, 0.45);
        U.callout = { t: 0, name: '入水！', sub: '快收线，别让线松了', col: '#a8e0e3' };
        try { AudioManager.sfxSplash?.(); } catch (x) { /* */ }
      } else if (e.type === 'save') {
        U.flash = 1;
        sc._floater(e.what === 'snap' ? '鱼线撑住了！最后一次机会' : '鱼还挂着！快收线', f.x, G.waterY - 46, '#ffcf5a', 20, 1.8, 'pop');
        sc._shake(5, 0.3);
        try { AudioManager.sfxWarn?.(); } catch (x) { /* */ }
      }
    }
    // movement per phase
    const vs = G.vs, k = 4;
    let follow = k;
    if (bp === 'intro') { ty += 26 * vs; rot = 0.1 * Math.sin(fight.t * 2); }
    else if (bp === 'run' && st === 'act') {
      tx += 80 * vs * Math.min(1, fight.bpT * 1.5); ty = lerp(ty, G.waterY + 16 * vs, 0.55); rot = -0.12;
      if (Math.random() < dt * 12) sc._splash(f.x - 30, G.waterY, 2, 0.7); // wake
      follow = 6;
    } else if (bp === 'dive') { ty += (st === 'act' ? 80 : 28 * fight.warn) * vs; rot = st === 'act' ? 0.42 : 0.25 * fight.warn; }
    else if (bp === 'leap') {
      if (st === 'tele') { ty = lerp(ty, G.waterY + 22 * vs, Math.min(1, u * 1.5)); rot = -0.25 * u; }
      else if (st === 'air') {
        const arc = Math.sin(Math.PI * clamp(u, 0, 1)), hl0 = sc._mouth(f, G).hl, tb = tensionBox(sc, G), top = tb.phone ? tb.bottom + 6 : 96;
        const hgt = clamp(G.waterY - top - hl0 * 0.5, 24, 170 * Math.min(1.25, vs)); // clear the water, stay under the HUD
        tx += 40 * vs * u; ty = G.waterY + 4 - arc * hgt; rot = -0.85 + 1.7 * clamp(u, 0, 1); follow = 22;
        if (Math.random() < dt * 30) sc._splash(f.x, f.y + 8, 1, 0.4); // spray off its flanks
      } else { ty += 34 * vs * (1 - u); rot = 0.35 * (1 - u); follow = 8; }
    } else if (bp === 'roll') { const s = fight.swing || 0; tx += s * 34 * vs; rot = s * 0.9; }
    else if (bp === 'tug') { if (fight.P > 0.75) { tx += 30 * vs; rot = -0.1; } }
    else if (bp === 'rest') { rot = 0.05 * Math.sin(fight.t * 1.3); ty -= 8 * vs; }
    else if (bp === 'boat') { ty = lerp(ty, G.waterY + 20 * vs, 0.6); rot = fight.P > 0.6 ? Math.sin(fight.t * 18) * 0.25 : 0.04; }
    fight.followK = follow;
    const half = sc._mouth(f, G).hl * 1.12; // keep the whole giant on screen
    tx = clamp(tx, G.dockW + half * 0.6, G.W - half - 8);
    ty = Math.min(ty, G.floorY - half * 0.5 - 14); // …and above the seabed when it dives
    // tense line near the red zone: a constant creak of spray at the entry point
    if (fight.T > fight.redStart - 0.04 && Math.random() < dt * 8 && sc.bobber) sc._splash(sc.bobber.x, G.waterY, 1, 0.5);
    return [tx, ty, rot];
  }

  function onLanded(sc, fight, f) {
    const gs = sc.gs, B = bosses(gs), r = B[f.type] || (B[f.type] = { n: 0, firstDay: 0, tries: 1, lost: 0 });
    const day = (gs.clock && gs.clock.day) || 1, first = !Object.values(B).some(x => x.n > 0);
    r.n++; if (!r.firstDay) r.firstDay = day;
    const cm = +f.lengthCm || 0, kg = +f.weightKg || 0, rec = !r.best || cm > r.best.cm;
    if (rec) r.best = { cm, kg, day };
    // the print: reuse the codex record when this catch set it, else a print of this very fish
    let best = null;
    try {
      const cr = gs.codexRecords && gs.codexRecords[f.type];
      if (cr && cr.best && Math.abs(cr.best.cm - cm) < 0.001) best = cr.best;
    } catch (e) { /* */ }
    if (!best) {
      let g = ''; try { g = Genetics2.pack(genomeOf(f)); } catch (e) { g = ''; }
      best = { cm, kg, day, ts: Date.now(), zone: gs.currentZone || '', g, v: f.colorVariant || 'normal' };
    }
    sc._bossShowPending = { type: f.type, best, n: r.n, firstBoss: first, rec, dur: fight.t, seen: fight.seen.filter(x => x !== 'intro'), saves: 2 - fight.saves.snap - fight.saves.slack, perfect: fight.grade === 'perfect' };
    ui(sc).callout = null;
    sc._bossFirst = first; // the 巨物猎人 toast waits until the show closes
    live(`钓到巨物 ${f.def.name}！`);
  }

  const LOST_TIP = {
    snap: ['线绷断了', '它冲刺或发力时要松手放线，红区别硬拉。'],
    leap: ['它跃出水面时你还在收线', '看到「要跳了」就松手，等它入水再收。'],
    slack: ['线太松，鱼吐钩了', '跃出水面后、喘息时要马上按住收线。'],
    spool: ['线被拉光了', '别一直放线，它喘息时赶紧收回来。'],
  };
  function onLost(sc, fight, res, f) {
    const U = ui(sc), B = bosses(sc.gs), r = B[f.type] || (B[f.type] = { n: 0, firstDay: 0, tries: 1, lost: 0 });
    r.lost++;
    sc.floaters = sc.floaters.filter(x => !/^(鱼线撑住了|鱼还挂着)/.test(x.text)); // the rescue text would overlap 「线断了」
    const why = fight.reason || (res === 'snap' ? 'snap' : 'slack'), tip = LOST_TIP[why] || LOST_TIP.snap;
    const can = !U.retried; // one more try while it lingers nearby
    U.lost = { t: 0, name: f.def.name, phase: PH[fight.bp].name, why: tip[0], tip: tip[1], hp: fight.S, retry: can };
    U.retry = can ? { type: f.type, birthScale: f.birthScale, zone: sc.zone.id, until: performance.now() + BOSS_RETRY_S * 1000, used: false } : null;
    U.callout = null;
    live(`${f.def.name} 挣脱了：${tip[0]}`);
  }
  /** A lingering boss comes back on the next bite (same zone, within BOSS_RETRY_S). */
  function retryDef(sc) {
    const R = sc._boss && sc._boss.retry;
    if (!R || R.used || R.zone !== sc.zone.id || performance.now() > R.until) return null;
    return (typeof FISH_TYPES !== 'undefined' && FISH_TYPES[R.type]) || null;
  }
  function onNotice(sc, f) {
    // the debugSpecies test hook never rolls a trophy giant (keeps old playtests deterministic); __forceBoss is the boss hook
    if (sc.debugSpecies && !sc._forcingBoss && LIST[f.type] && LIST[f.type].trophy) f.birthScale = Math.min(f.birthScale, 0.78);
    const R = sc._boss && sc._boss.retry;
    if (!R || R.used || R.type !== f.type || R.zone !== sc.zone.id || performance.now() > R.until) return;
    R.used = true; f.birthScale = R.birthScale;
  }

  function hint(sc) {
    const f = sc.fight, bp = f.bp, st = f.stage;
    if (f.T >= f.redStart) return st === 'air' ? '它在空中！快松手！' : '线要断了！快松手！';
    if (f.D > BOSS_SPOOL - 0.28) return '线快放完了！按住收线！';
    if (f.t > BOSS_INTRO && st !== 'air' && f.T < FISH_TENSION.slack + 0.04) return '线太松了，收线！';
    if (bp === 'intro') return '巨物上钩！按住收线，稳住张力';
    const ph = PH[bp];
    return st === 'tele' ? ph.warn : st === 'splash' ? '入水了！快按住收线' : ph.act;
  }

  /* ---------------- result show ---------------- */
  function openShow(sc) {
    const P = sc._bossShowPending; if (!P) return false;
    sc._bossShowPending = null;
    const f = sc.hooked; if (!f) return false;
    f.x = 0; f.y = 0; f._rot = 0; f.facing = f.targetFacing = 1; f.flipT = 1;
    const n = qn(70, 24), conf = [];
    const cols = ['#ffcf5a', '#ff8a6b', '#86c07a', '#6fb2ff', '#d78bff', '#ffe3a3', '#eaf6f7'];
    for (let i = 0; i < n; i++) conf.push({ x: Math.random(), y: -Math.random() * 0.6, vx: (Math.random() - 0.5) * 0.12, vy: 0.12 + Math.random() * 0.16, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 8, w: 5 + Math.random() * 5, col: cols[i % cols.length] });
    sc.bossShow = Object.assign({ t: 0, conf, spray: [], drops: [], stamped: false, btn: null }, P);
    sc._setState('bossshow');
    showClass(true);
    try { AudioManager.sfxCatchChime?.('legendary', true); } catch (e) { /* */ }
    live(`巨物猎人！${f.def.name}`);
    return true;
  }
  function showClass(on) { try { document.body.classList.toggle('boss-show', !!on); } catch (e) { /* */ } }
  function closeShow(sc, silent) {
    sc.bossShow = null; showClass(false);
    sc.state = 'land'; // _openReveal / _resolveReveal accept a landed fish
    if (silent) { sc.state = 'reveal'; return; }
    const first = sc._bossFirst; sc._bossFirst = false;
    sc._openReveal();
    // the achievement system (js/achievements.js) owns the 巨物猎人 toast; tell it after the show
    setTimeout(() => { try { if (typeof GameBus !== 'undefined') GameBus.emit('boss:win', { first }); } catch (e) { /* */ } }, 300);
    const q = _momentQueue.splice(0); for (const a of q) setTimeout(() => { try { _origMoment && _origMoment.apply(Codex, a); } catch (e) { /* */ } }, 600);
  }
  function press(sc, x, y) {
    const S = sc.bossShow; if (!S || S.t < 1.1) return;
    if (x == null) return closeShow(sc);
    const b = S.btn; if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) closeShow(sc);
  }
  // A codex 新纪录 card arriving mid-show waits until the show closes.
  const _momentQueue = []; let _origMoment = null;
  function wrapMoment() {
    if (typeof Codex === 'undefined' || !Codex.moment || Codex.moment._v3f) return;
    _origMoment = Codex.moment;
    const w = function () {
      const sc = typeof Game !== 'undefined' && Game.fishing;
      if (sc && (sc.state === 'bossshow' || sc._bossShowPending)) { _momentQueue.push([...arguments]); return; }
      return _origMoment.apply(this, arguments);
    };
    w._v3f = true; Codex.moment = w;
  }

  /* ---------------- drawing helpers ---------------- */
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function text(ctx, s, x, y, size, col, align = 'center', weight = '700', shadow = true) {
    ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (shadow) { ctx.fillStyle = 'rgba(4,14,24,0.78)'; ctx.fillText(s, x + 1, y + 1.5); }
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  function fitSize(ctx, s, size, maxW, weight = '800') {
    ctx.font = `${weight} ${size}px ${FONT}`; const w = ctx.measureText(s).width;
    return w > maxW ? Math.max(10, Math.floor(size * maxW / w)) : size;
  }
  function bigTitle(ctx, s, x, y, size, c0 = '#fff3c4', c1 = '#ffb43a') {
    ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size * 0.16); ctx.strokeStyle = 'rgba(40,18,4,0.85)'; ctx.strokeText(s, x, y);
    const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2); g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillText(s, x, y);
  }
  function star(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.28, y - r * 0.28); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.28, y + r * 0.28); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.28, y + r * 0.28); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.28, y - r * 0.28); ctx.closePath(); ctx.fill(); }

  /** World space, before the hooked fish: a looming silhouette and a bubble trail. */
  function drawUnder(ctx, sc, G) {
    const fight = sc.fight, f = sc.hooked; if (!fight || !fight.boss || !f) return;
    const hl = sc._mouth(f, G).hl;
    if (f.y < G.waterY + 4) return;
    const U = ui(sc), intro = fight.bp === 'intro' ? 1 - clamp(fight.t / BOSS_INTRO, 0, 1) : 0;
    const rx = hl * (1.55 + 0.9 * intro), ry = hl * (0.5 + 0.25 * intro);
    ctx.save();
    const g = ctx.createRadialGradient(f.x, f.y + 6, 0, f.x, f.y + 6, rx);
    g.addColorStop(0, `rgba(2,10,20,${0.42 + 0.25 * intro})`); g.addColorStop(1, 'rgba(2,10,20,0)');
    ctx.fillStyle = g; ctx.translate(f.x, f.y + 6); ctx.scale(1, ry / rx); ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // bubbles streaming off a diving / running boss
    if (!lowQ() && (fight.bp === 'dive' || fight.bp === 'run') && fight.stage === 'act') {
      U.bub = U.bub || [];
      if (U.bub.length < 26 && Math.random() < 0.5) U.bub.push({ x: f.x - f.facing * hl * 0.6, y: f.y, r: 1 + Math.random() * 2.4, t: 0 });
    }
    if (U.bub && U.bub.length) {
      ctx.save(); ctx.strokeStyle = 'rgba(220,240,250,0.55)'; ctx.lineWidth = 1;
      for (const b of U.bub) { b.t += 1 / 60; b.y -= 0.9; b.x += Math.sin(b.t * 6) * 0.3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
      U.bub = U.bub.filter(b => b.t < 1.6 && b.y > G.waterY + 4);
    }
  }

  /** Screen space, after the HUD: intro banner, boss bar, callouts, danger vignette, lost card, result show. */
  function drawOverlay(ctx, sc, G, dt) {
    const U = sc._boss;
    if (sc.state === 'bossshow' && sc.bossShow) return drawShow(ctx, sc, G, dt);
    if (sc.state === 'fight' && sc.fight && sc.fight.boss) {
      U.introT += dt;
      drawVignette(ctx, sc, G, dt);
      drawBossBar(ctx, sc, G);
      drawCallout(ctx, sc, G, dt);
      if (U.introT < BOSS_INTRO + 0.4) drawIntro(ctx, sc, G);
    }
    if (U && U.lost) { U.lost.t += dt; if (U.lost.t > 4.2 || sc.state === 'fight') U.lost = null; else drawLost(ctx, sc, G); }
  }

  function drawIntro(ctx, sc, G) {
    const U = sc._boss, t = U.introT, W = G.W, H = G.H, f = sc.hooked; if (!f) return;
    const a = t < 0.25 ? t / 0.25 : t > BOSS_INTRO ? Math.max(0, 1 - (t - BOSS_INTRO) / 0.4) : 1;
    const bar = Math.round(H * 0.085 * a);
    ctx.save();
    ctx.fillStyle = 'rgba(2,8,14,0.92)'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    const cy = Math.max(G.waterY * 0.55 + 40, H * 0.36), phone = W < 640;
    // backdrop band
    ctx.globalAlpha = a;
    const bg = ctx.createLinearGradient(0, cy - 80, 0, cy + 80); bg.addColorStop(0, 'rgba(4,14,24,0)'); bg.addColorStop(0.5, 'rgba(4,14,24,0.72)'); bg.addColorStop(1, 'rgba(4,14,24,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, cy - 90, W, 180);
    // sonar rings
    for (let i = 0; i < 3; i++) { const u = ((t * 0.9 + i / 3) % 1); ctx.strokeStyle = `rgba(255,207,90,${(1 - u) * 0.35})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(W / 2, cy, 60 + u * W * 0.4, (60 + u * W * 0.4) * 0.22, 0, 0, Math.PI * 2); ctx.stroke(); }
    const pop = t < 0.35 ? 0.6 + 0.5 * easeOut(t / 0.35) : 1.1 - Math.min(0.1, (t - 0.35) * 0.4);
    const size = Math.min(phone ? 46 : 68, W * 0.12);
    ctx.save(); ctx.translate(W / 2 + (t < 0.6 ? (Math.random() - 0.5) * 8 * (1 - t / 0.6) : 0), cy - size * 0.45); ctx.scale(pop, pop);
    bigTitle(ctx, '巨物来袭！', 0, 0, size);
    ctx.restore();
    const B = sc.fight.boss, name = `${f.def.name} · ${B.title}`;
    const ns = fitSize(ctx, name, phone ? 18 : 22, W - 48);
    text(ctx, name, W / 2, cy + size * 0.42, ns, '#eaf6f7', 'center', '800');
    const est = f.lengthCm >= 100 ? `估计 ${Math.max(1, Math.floor(f.lengthCm / 50) / 2)} 米以上` : `估计 ${Math.floor(f.lengthCm / 10) * 10} 厘米以上`;
    const chip = `${U.cls || '巨型'} · ${est}`;
    ctx.font = `700 13px ${FONT}`; const cw = ctx.measureText(chip).width + 24;
    ctx.fillStyle = 'rgba(255,207,90,0.18)'; rr(ctx, W / 2 - cw / 2, cy + size * 0.42 + 18, cw, 26, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,90,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    text(ctx, chip, W / 2, cy + size * 0.42 + 31, 13, '#ffcf5a', 'center', '700', false);
    ctx.restore();
  }

  /** Same geometry as FishingScene#_drawTension, so the boss bar sits right under it. */
  function tensionBox(sc, G) {
    const W = G.W, phone = W < 640, tip = sc._rodTip(G);
    const w = Math.min(phone ? 236 : 380, W - 40);
    let x = W / 2 - w / 2; if (phone) x = Math.max(x, Math.min(W - w - 14, tip.x + 18));
    const y0 = (sc._hintBottom || 60) + (phone ? 8 : 12), h = phone ? 14 : 16;
    return { x, w, y0, bottom: y0 + h + (phone ? 44 : 48), phone };
  }
  function drawBossBar(ctx, sc, G) {
    const f = sc.fight, fish = sc.hooked, tb = tensionBox(sc, G), phone = tb.phone;
    const h = phone ? 46 : 52, x = phone ? 12 : tb.x - 12, w = phone ? G.W - 24 : tb.w + 24;
    const y = phone ? G.H - h - 96 : tb.bottom + 8; // phone: under the water, above the dock buttons, so the sky stays free for leaps
    if (y + h > G.waterY + (G.floorY - G.waterY) * 0.55 && !phone) return; // tiny landscape: keep the water visible
    const S = f.S, ph = PH[f.bp];
    ctx.save();
    ctx.fillStyle = 'rgba(28,14,10,0.82)'; rr(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,90,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    // crown + name
    const nm = fish ? fish.def.name : '巨物';
    ctx.fillStyle = '#ffcf5a'; const cx0 = x + 16, cy0 = y + 15;
    ctx.beginPath(); ctx.moveTo(cx0 - 7, cy0 + 4); ctx.lineTo(cx0 - 7, cy0 - 4); ctx.lineTo(cx0 - 3.5, cy0); ctx.lineTo(cx0, cy0 - 6); ctx.lineTo(cx0 + 3.5, cy0); ctx.lineTo(cx0 + 7, cy0 - 4); ctx.lineTo(cx0 + 7, cy0 + 4); ctx.closePath(); ctx.fill();
    text(ctx, nm, x + 28, cy0, phone ? 13 : 14, '#ffe3a3', 'left', '800', false);
    // phase chip (right)
    ctx.font = `800 12px ${FONT}`;
    const lab = f.stage === 'tele' ? `${ph.name}!` : ph.name, lw = ctx.measureText(lab).width + 18;
    const pulse = f.stage === 'tele' ? 0.55 + 0.45 * Math.abs(Math.sin(sc.t * 10)) : 1;
    ctx.globalAlpha = pulse; ctx.fillStyle = ph.col; rr(ctx, x + w - 12 - lw, cy0 - 10, lw, 20, 10); ctx.fill(); ctx.globalAlpha = 1;
    text(ctx, lab, x + w - 12 - lw / 2, cy0, 12, '#1a0c06', 'center', '800', false);
    // script dots (desktop) between name and chip
    if (!phone) {
      ctx.font = `800 14px ${FONT}`; const nx = x + 28 + ctx.measureText(nm).width + 14;
      const steps = f.boss.script.concat('boat'), room = (x + w - 22 - lw) - nx, gap = Math.min(16, room / steps.length);
      steps.forEach((s, i) => {
        const cur = (f.bp === 'boat' && s === 'boat') || (i === f.si && f.bp !== 'boat'), done = f.bp === 'boat' ? s !== 'boat' : i < f.si;
        ctx.fillStyle = cur ? PH[s].col : done ? 'rgba(255,227,163,0.55)' : 'rgba(255,227,163,0.18)';
        ctx.beginPath(); ctx.arc(nx + i * gap + 4, cy0, cur ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
      });
    }
    // stamina bar: 体力 [=====] 85%
    const by = y + h - (phone ? 17 : 20), bh = phone ? 9 : 11, bx = x + 44, bw = w - 44 - 52;
    text(ctx, '体力', x + 14, by + bh / 2, 12, '#c9a97a', 'left', '700', false);
    ctx.fillStyle = 'rgba(255,227,163,0.12)'; rr(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#ff6b4a'); g.addColorStop(1, '#ffcf5a');
    ctx.fillStyle = S > 0.06 ? g : '#86c07a'; rr(ctx, bx, by, Math.max(bh, bw * S), bh, bh / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx + bw * 0.06 - 1, by, 2, bh); // 靠船 threshold tick
    text(ctx, `${Math.round(S * 100)}%`, x + w - 14, by + bh / 2, 12, '#ffe3a3', 'right', '800', false);
    ctx.restore();
  }
  function drawCallout(ctx, sc, G, dt) {
    const U = sc._boss, c = U.callout; if (!c || U.introT < BOSS_INTRO * 0.8) return;
    c.t += dt; const life = 1.6; if (c.t > life) { U.callout = null; return; }
    const u = c.t / life, a = u > 0.75 ? (1 - u) / 0.25 : 1, s = u < 0.1 ? 0.7 + 3 * u : 1;
    const W = G.W, cy = lerp(G.waterY, G.floorY, 0.3), phone = W < 640;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, cy); ctx.scale(s, s);
    bigTitle(ctx, c.name, 0, -12, phone ? 30 : 40, '#ffffff', c.col);
    const ss = fitSize(ctx, c.sub, phone ? 14 : 16, W - 40, '700');
    text(ctx, c.sub, 0, phone ? 18 : 22, ss, '#eaf6f7', 'center', '700');
    ctx.restore();
  }
  function drawVignette(ctx, sc, G, dt) {
    const f = sc.fight, U = sc._boss, W = G.W, H = G.H;
    const danger = Math.max(f.redTime / f.snapTime, f.T >= f.redStart ? 0.35 : 0, clamp((f.D - (BOSS_SPOOL - 0.3)) / 0.3, 0, 1));
    U.flash = Math.max(0, (U.flash || 0) - dt * 1.5);
    const slow = f.timeScale < 1 ? 1 - f.timeScale : 0;
    if (danger < 0.05 && U.flash <= 0 && slow <= 0) return;
    ctx.save();
    if (danger > 0.05 || U.flash > 0) {
      const a = clamp(danger, 0, 1) * (0.45 + 0.25 * Math.abs(Math.sin(sc.t * 12))) + U.flash * 0.5;
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(255,60,40,0)'); g.addColorStop(1, `rgba(255,60,40,${a.toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (danger > 0.5) {
        const msg = f.D > BOSS_SPOOL - 0.3 ? '线快放完了！' : '线快断了！松手！';
        bigTitle(ctx, msg, W / 2, W < 640 ? H - 178 : H - Math.max(70, H * 0.12), W < 640 ? 24 : 30, '#ffffff', '#ff6b4a'); // phone: above the boss bar
      }
    }
    if (slow > 0) { // slow-mo: cool tint + speed lines
      ctx.fillStyle = `rgba(160,210,255,${(slow * 0.18).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255,255,255,${(slow * 0.35).toFixed(3)})`; ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) { const y = ((i * 97 + sc.t * 40) % H); ctx.beginPath(); ctx.moveTo(i % 2 ? 0 : W - 80, y); ctx.lineTo(i % 2 ? 80 : W, y); ctx.stroke(); }
      text(ctx, '慢动作', 16, H - 24, 12, 'rgba(234,246,247,0.85)', 'left', '800');
    }
    ctx.restore();
  }
  function drawLost(ctx, sc, G) {
    const L = sc._boss.lost, W = G.W, phone = W < 640;
    const a = L.t < 0.3 ? L.t / 0.3 : L.t > 3.6 ? Math.max(0, (4.2 - L.t) / 0.6) : 1;
    const cw = Math.min(W - 32, 360), ch = L.retry ? 138 : 116, x = W / 2 - cw / 2;
    const y = clamp(lerp(G.waterY, G.floorY, 0.18), (sc._hintBottom || 60) + 12, G.H - ch - 16);
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,28,44,0.92)'; rr(ctx, x, y, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,138,107,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    const t1 = `${L.name} 挣脱了…`;
    text(ctx, t1, W / 2, y + 22, fitSize(ctx, t1, phone ? 18 : 20, cw - 24), '#ffb86b', 'center', '800');
    const t2 = `在「${L.phase}」时 · ${L.why}`;
    text(ctx, t2, W / 2, y + 48, fitSize(ctx, t2, 13, cw - 24, '700'), '#eaf6f7', 'center', '700', false);
    const t3 = `再来：${L.tip}`;
    text(ctx, t3, W / 2, y + 72, fitSize(ctx, t3, 13, cw - 24, '600'), '#a8e0e3', 'center', '600', false);
    text(ctx, `它只剩 ${Math.round(L.hp * 100)}% 体力了`, W / 2, y + 94, 12, '#9fbac2', 'center', '600', false);
    if (L.retry) text(ctx, '它还在附近！马上再抛一竿还有机会', W / 2, y + 118, fitSize(ctx, '它还在附近！马上再抛一竿还有机会', 13, cw - 24, '800'), '#ffcf5a', 'center', '800', false);
    ctx.restore();
  }

  /** Full-screen celebration: big fish + 小雪 + stats + 鱼拓, then the normal keep / release card. */
  function showLayout(G) {
    const W = G.W, H = G.H, wide = W >= 760 && W > H * 1.05;
    const L = { wide };
    if (wide) {
      const colW = Math.min(W * 0.56, 760), px = Math.min(W * 0.36, 420);
      L.title = { x: W / 2, y: Math.max(56, H * 0.1) };
      L.stage = { x: W * 0.05, y: L.title.y + 64, w: colW, h: Math.min(H * 0.5, colW * 0.56) };
      L.stats = { x: L.stage.x, y: L.stage.y + L.stage.h + 16, w: colW };
      L.print = { x: W * 0.05 + colW + Math.max(24, (W * 0.9 - colW - px) / 2), y: L.stage.y + 10, w: px, h: px * 380 / 600 };
      L.btn = { w: 200, h: 48 }; L.btn.x = L.print.x + px / 2 - 100; L.btn.y = Math.min(H - 70, L.print.y + L.print.h + 70);
    } else {
      const pw = Math.min(W - 40, 420);
      L.title = { x: W / 2, y: Math.max(52, H * 0.075) };
      L.stage = { x: 16, y: L.title.y + 58, w: W - 32, h: Math.min(H * 0.27, (W - 32) * 0.62) };
      L.stats = { x: 16, y: L.stage.y + L.stage.h + 10, w: W - 32 };
      L.btn = { w: Math.min(W - 64, 260), h: 48 }; L.btn.x = W / 2 - L.btn.w / 2; L.btn.y = H - L.btn.h - Math.max(22, H * 0.035);
      const top = L.stats.y + 74, room = L.btn.y - 16 - top, ph = Math.min(pw * 380 / 600, room);
      L.print = { w: ph * 600 / 380, h: ph }; L.print.x = W / 2 - L.print.w / 2; L.print.y = top + Math.max(0, (room - ph) / 2);
    }
    return L;
  }
  function drawShow(ctx, sc, G, dt) {
    const S = sc.bossShow, f = sc.hooked, W = G.W, H = G.H; if (!f) return;
    S.t += dt; const t = S.t, ease = easeOut(t / 0.5);
    const L = showLayout(G), def = f.def, B = LIST[def.id] || { title: '' };
    ctx.save();
    // backdrop: deep sea + slowly turning gold rays
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b2a44'); bg.addColorStop(0.55, '#0a1d33'); bg.addColorStop(1, '#06121f');
    ctx.globalAlpha = Math.min(1, t / 0.3); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const sx = L.stage.x + L.stage.w / 2, sy = L.stage.y + L.stage.h / 2;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.12);
    const n = lowQ() ? 10 : 16, R = Math.max(W, H);
    for (let i = 0; i < n; i++) { ctx.rotate(Math.PI * 2 / n); ctx.fillStyle = i % 2 ? 'rgba(255,207,90,0.07)' : 'rgba(255,240,200,0.04)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R, -R * 0.09); ctx.lineTo(R, R * 0.09); ctx.fill(); }
    ctx.restore();
    ctx.globalAlpha = 1;
    // title
    const tsz = Math.min(L.wide ? 60 : 44, W * 0.12), tp = t < 0.45 ? 0.5 + 0.6 * easeOut(t / 0.45) : 1.1 - Math.min(0.1, (t - 0.45) * 0.5);
    ctx.save(); ctx.translate(L.title.x, L.title.y); ctx.scale(tp, tp);
    text(ctx, S.firstBoss ? '首次征服巨物' : `第 ${S.n} 条 ${def.name}`, 0, -tsz * 0.82, L.wide ? 15 : 13, '#ffe3a3', 'center', '800');
    bigTitle(ctx, '巨物猎人', 0, 0, tsz);
    ctx.restore();
    const sub = `${def.name} · ${B.title}`;
    text(ctx, sub, L.title.x, L.title.y + tsz * 0.75, fitSize(ctx, sub, L.wide ? 18 : 15, W - 40), '#eaf6f7', 'center', '800');
    // stage: water line + the fish held up, 小雪 proud beside it
    const st = L.stage, gsz = f.birthScale || 0.6;
    const catH = L.wide ? Math.min(st.h * 0.72, 160) : Math.min(st.h * 0.5, 96), catS = catH / 70, catW = 64 * catS;
    const fishW = st.w - catW - 16;
    const sc2 = Math.min(fishW * 0.7 / (def.size.w * gsz), st.h * (L.wide ? 0.42 : 0.5) / (def.size.h * gsz)) * (0.8 + 0.2 * ease); // drawn fins / tail reach ~1.5× the nominal size
    const fx = st.x + catW + 8 + fishW / 2, fy = st.y + st.h * 0.46 + Math.sin(t * 1.6) * 3;
    // podium / dock planks
    ctx.fillStyle = 'rgba(138,100,64,0.9)'; rr(ctx, st.x, st.y + st.h - 14, st.w, 14, 6); ctx.fill();
    ctx.fillStyle = 'rgba(90,62,38,0.9)'; ctx.fillRect(st.x + 6, st.y + st.h - 3, st.w - 12, 3);
    // hanging scale hook + rope
    ctx.strokeStyle = 'rgba(234,246,247,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx, st.y - 6); ctx.lineTo(fx, fy - def.size.h * gsz * sc2 * 0.45); ctx.stroke();
    ctx.fillStyle = '#c8d2d8'; rr(ctx, fx - 16, st.y - 18, 32, 14, 4); ctx.fill();
    // glow
    const gl = ctx.createRadialGradient(fx, fy, 0, fx, fy, fishW * 0.6); gl.addColorStop(0, 'rgba(255,227,163,0.28)'); gl.addColorStop(1, 'rgba(255,227,163,0)');
    ctx.fillStyle = gl; ctx.fillRect(st.x, st.y - 20, st.w, st.h + 20);
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(-0.06 + Math.sin(t * 1.3) * 0.03); ctx.scale(sc2, sc2); ctx.translate(-f.x, -f.y);
    try { drawFish(ctx, f, dt); if (typeof _drawFishSparkles === 'function') _drawFishSparkles(ctx, f, sc.t); } catch (e) { /* */ }
    ctx.restore();
    // drips off the fish
    if (Math.random() < dt * (lowQ() ? 6 : 14)) S.drops.push({ x: fx + (Math.random() - 0.5) * fishW * 0.7, y: fy + def.size.h * gsz * sc2 * 0.3, v: 0 });
    ctx.fillStyle = 'rgba(200,235,250,0.85)';
    for (const d of S.drops) { d.v += 600 * dt; d.y += d.v * dt; ctx.beginPath(); ctx.ellipse(d.x, d.y, 1.6, 2.8, 0, 0, Math.PI * 2); ctx.fill(); }
    S.drops = S.drops.filter(d => d.y < st.y + st.h - 14);
    // spray burst when the show opens
    if (!S.sprayed) { S.sprayed = true; for (let i = 0; i < qn(40, 14); i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 140 + Math.random() * 260; S.spray.push({ x: fx, y: fy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 2.5, life: 0.8 + Math.random() * 0.6 }); } }
    for (const p of S.spray) { p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; ctx.globalAlpha = clamp(p.life / 0.4, 0, 1); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1; S.spray = S.spray.filter(p => p.life > 0);
    // 小雪: sitting proudly beside the catch; a happy hop every few seconds
    if (typeof Cat !== 'undefined') {
      const cx = st.x + catW * 0.55, cy = st.y + st.h - 14, hop = (t % 3.2) > 2.6;
      try {
        Cat.draw(ctx, cx, cy, hop ? { pose: 'hop', mood: 'happy', t: sc.t, scale: catS, facing: 1 } : { pose: 'sit', mood: 'proud', t: sc.t, scale: catS, facing: 1 });
      } catch (e) { /* */ }
    }
    // stats chips
    const wt = f.weightKg >= 1 ? `${f.weightKg.toFixed(1)} kg` : `${Math.round(f.weightKg * 1000)} g`;
    const chips = [['长度', `${f.lengthCm.toFixed(1)} cm`], ['重量', wt], ['搏斗', `${Math.round(S.dur)} 秒`]];
    if (S.rec && S.n > 1) chips.push(['', '新纪录！']);
    const cgap = 8, chW = (L.stats.w - cgap * (chips.length - 1)) / chips.length, chH = L.wide ? 54 : 48;
    chips.forEach(([k, v], i) => {
      const x = L.stats.x + i * (chW + cgap), y = L.stats.y, a = clamp((t - 0.4 - i * 0.12) / 0.3, 0, 1);
      ctx.globalAlpha = a; ctx.fillStyle = k ? 'rgba(255,227,163,0.1)' : 'rgba(255,138,107,0.9)'; rr(ctx, x, y + (1 - a) * 10, chW, chH, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,90,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      if (k) { text(ctx, k, x + chW / 2, y + chH * 0.3, 11, '#c9a97a', 'center', '700', false); text(ctx, v, x + chW / 2, y + chH * 0.66, fitSize(ctx, v, L.wide ? 19 : 16, chW - 10, '800'), '#fff3c4', 'center', '800', false); }
      else text(ctx, v, x + chW / 2, y + chH / 2, fitSize(ctx, v, 16, chW - 10, '800'), '#1a0c06', 'center', '800', false);
    });
    ctx.globalAlpha = 1;
    // phases you beat
    const seen = S.seen.map(k => PH[k] && PH[k].name).filter(Boolean).join(' · ');
    if (seen) text(ctx, `击败：${seen}${S.saves ? ` · 险中求胜 ×${S.saves}` : ''}${S.perfect ? ' · 完美提竿' : ''}`, L.stats.x + L.stats.w / 2, L.stats.y + chH + 14, fitSize(ctx, `击败：${seen}`, 12, L.stats.w - 10, '700'), '#a8e0e3', 'center', '700', false);
    // the 鱼拓 print stamps in
    const pt = t - 1.0;
    if (pt > 0 && typeof Codex !== 'undefined' && Codex.printCanvas) {
      if (!S.stamped) { S.stamped = true; sc._shake && sc._shake(3, 0.15); try { AudioManager.sfxPop?.(); } catch (e) { /* */ } }
      const P = L.print, sIn = pt < 0.28 ? 1.35 - 0.35 * easeOut(pt / 0.28) : 1;
      ctx.save(); ctx.translate(P.x + P.w / 2, P.y + P.h / 2); ctx.rotate(-0.025); ctx.scale(sIn, sIn); ctx.globalAlpha = clamp(pt / 0.2, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-P.w / 2 + 6, -P.h / 2 + 8, P.w, P.h);
      ctx.fillStyle = '#6e4a32'; ctx.fillRect(-P.w / 2 - 6, -P.h / 2 - 6, P.w + 12, P.h + 12);
      try { ctx.drawImage(Codex.printCanvas(def.id, S.best), -P.w / 2, -P.h / 2, P.w, P.h); } catch (e) { ctx.fillStyle = '#efe5cd'; ctx.fillRect(-P.w / 2, -P.h / 2, P.w, P.h); }
      ctx.restore();
      const lab = '鱼拓已收进图鉴';
      text(ctx, lab, P.x + P.w / 2, P.y + P.h + (L.wide ? 24 : 18), 12, '#ffe3a3', 'center', '700');
    }
    // confetti
    for (const c of S.conf) {
      c.vy += 0.02 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.vr * dt;
      if (c.y > 1.05) { c.y = -0.05; c.x = Math.random(); }
      ctx.save(); ctx.translate(c.x * W, c.y * H); ctx.rotate(c.r); ctx.scale(1, Math.abs(Math.cos(c.r * 1.7)) * 0.8 + 0.2);
      ctx.fillStyle = c.col; ctx.fillRect(-c.w / 2, -c.w * 0.3, c.w, c.w * 0.6); ctx.restore();
    }
    // a few twinkles around the fish
    ctx.fillStyle = '#fffbe8';
    for (let i = 0; i < 8; i++) { const a = i * 0.8 + t * 0.5, tw = Math.max(0, Math.sin(t * 3 + i * 1.7)); ctx.globalAlpha = tw; star(ctx, fx + Math.cos(a) * fishW * 0.45, fy + Math.sin(a * 1.3) * st.h * 0.4, 5); }
    ctx.globalAlpha = 1;
    // continue button
    const b = S.btn = { x: L.btn.x, y: L.btn.y, w: L.btn.w, h: L.btn.h }, ready = t >= 1.1;
    ctx.globalAlpha = ready ? 1 : 0.4;
    ctx.fillStyle = '#ffcf5a'; rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
    text(ctx, '继续', b.x + b.w / 2, b.y + b.h / 2, 17, '#1a0c06', 'center', '800', false);
    if (W >= 640) text(ctx, 'Enter 继续', b.x + b.w / 2, b.y + b.h + 14, 11, 'rgba(234,246,247,0.6)', 'center', '600', false);
    ctx.restore();
  }

  /* ---------------- debug / tests ---------------- */
  /** Start a boss fight right now in the fishing scene. opts: { grade:'perfect'|'good', frac:0..1 } */
  function force(typeId = 53, opts = {}) {
    if (typeof Game === 'undefined' || !Game.state || !FISH_TYPES[typeId]) return false;
    if (Game.scene !== 'fishing') Game.switchScene('fishing');
    const sc = Game.fishing; if (!sc) return false;
    sc._cancelAll();
    if ((Game.state.stamina ?? 100) < 12) Game.state.stamina = 12;
    const G = sc._geo(), df = 0.85, x = G.castMin + (G.castMax - G.castMin) * 0.8;
    sc.bobber = { x, y: G.waterY, tx: x, df, hookY: sc._hookY(df, G), sinkY: sc._hookY(df, G), landed: true, flyT: 0, flyDur: 0, dip: 0, dipV: 0, from: null, arc: 0 };
    const keep = sc.debugSpecies; sc.debugSpecies = typeId; sc._forcingBoss = true; sc._notice(); sc._forcingBoss = false; sc.debugSpecies = keep;
    const f = sc.biter;
    const frac = opts.frac != null ? opts.frac : LIST[typeId] && LIST[typeId].trophy ? 0.85 : 0.6;
    f.birthScale = 0.35 + 0.65 * clamp(frac, 0, 1);
    f.x = x - 30; f.y = sc.bobber.hookY; f._st = 'bite';
    sc._window = 1; sc._setState('bite'); sc.stateT = opts.grade === 'good' ? 0.6 : 0;
    sc._hook();
    return !!(sc.fight && sc.fight.boss);
  }

  /* ---------------- wiring: save / load, codex moment ---------------- */
  if (typeof SaveSystem !== 'undefined') {
    const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
    SaveSystem.save = function (slotId, name, gs) {
      const ok = origSave.call(this, slotId, name, gs);
      if (!ok || !gs || !gs.bosses) return ok;
      try {
        const all = this.getAll(), d = all[slotId] && all[slotId].data;
        if (d) { d.bosses = JSON.parse(JSON.stringify(gs.bosses)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
      } catch (e) { console.warn('boss save failed', e); return false; }
      return ok;
    };
    SaveSystem.migrate = function (data) {
      const b = data && data.bosses && typeof data.bosses === 'object' ? data.bosses : null;
      const d = origMigrate.call(this, data);
      BossFight._pending = b;
      return d;
    };
  }
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => {
    if (typeof Game !== 'undefined') {
      const origInit = Game._p5InitState;
      Game._p5InitState = function () {
        const r = origInit ? origInit.apply(this, arguments) : undefined;
        const gs = this.state, pend = BossFight._pending; BossFight._pending = null;
        if (gs) gs.bosses = sanitize(pend || gs.bosses);
        return r;
      };
      const origNew = Game.newGame;
      if (origNew) Game.newGame = function () { BossFight._pending = null; return origNew.apply(this, arguments); };
    }
    wrapMoment();
    if (!document.getElementById('boss-live')) {
      const el = document.createElement('div'); el.id = 'boss-live'; el.className = 'boss-live'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
  });
  if (typeof window !== 'undefined') window.__forceBoss = (id, opts) => force(id, opts);

  return {
    LIST, PHASES: PH, TROPHY_FRAC: BOSS_TROPHY_FRAC, Model: BossFightModel,
    isBoss, create, maybe, sizeClass, bosses, sanitize, force,
    onHook, frame, onLanded, onLost, retryDef, onNotice, hint, openShow, closeShow, press, showLayout,
    drawUnder, drawOverlay,
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; },
    _pending: null,
  };
})();
