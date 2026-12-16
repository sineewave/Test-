'use strict';
// AquaWorld — 拖钓（V3-E）：远洋渔场。小雪开着小鲸号拖着三根竿巡航，哪根竿响了就抢哪根
/* ==========================================================================
   TROLLING (V3-E) — zone 'offshore' (远洋渔场)
   A mode of the existing FishingScene, not a new scene: when the current zone is 'offshore' the
   scene's update / render / input / geometry are routed here (prototype wrappers at the bottom),
   but every fight still runs through FishingScene#_hook → FishFight → _updateFight → _endFight →
   _commitCatch → reveal card, so codex records, GameBus 'catch', the basket, story / day hooks and
   any future fight variants (bosses) behave exactly as in normal fishing.

   Loop:   开始拖钓 (fuel coins + stamina + 15 min) → the boat trolls 3 lures behind the stern.
           Speed 慢/中/快 shapes which species bite; seabird flocks (鸟山) and floating weed / logs
           drift past and multiply the bite rate of a lure running under them.
           A fish chases a lure → STRIKE: the rod bends, the clicker screams, a short window to 抢竿
           (tap the rod / its button, keys 1·2·3 or Space). Then the normal fight. Several rods can
           go off together (double hookup): the others wait on the line and may come off meanwhile.
           Fuel runs out after ~70 s of trolling (fights don't burn fuel) → the run ends.
   Rods:   st 'stow' | 'reset' (paying out) | 'set' | 'chase' | 'strike' | 'hooked' (waiting) | 'fight'
   Save:   gs.trolling = { runs, catches, best: { [type]: kg }, tips: {} } (SaveSystem hooks below).
   Drawing of the sea lives in js/trolling_env.js (TrollEnv).
   V4-A: the trip follows the selected voyage route (gs.boat.route, js/voyage.js): its fish pool, sea theme,
   fuel / stamina / time and the co-op's 收购加价 at the end; 小鲸号's upgrades (js/boat.js) add 声呐
   (sonar screen, school forecast, 巨物 shadows), 冷藏舱 (a hold when the basket is full), 大油箱 (longer
   runs) and 夜航灯组 (night routes, night fish). Marked // V4-A.
   ========================================================================== */
const TROLL_ZONE = 'offshore';
const TROLL_COST = { stamina: 6, coins: 30, minutes: 15, fuelSec: 70 };
const TROLL_BITE = { base: 0.0095, sign: 6, window: 2.6, waitWindow: 3.4, shake: 0.035, hold: 26 };
/** V4-I: how often a trip turns into a 巨物战 (js/boss.js). A maxed 小鲸号 made ~2–4 boss fights a trip on the far
 *  routes (sim_economy --bench); the target is about one in 3–5 trips, legendaries rarer still.
 *   shadow   chance per trip (by sonar level) that ONE 巨物 shadow cruises by (彩色声呐+); a lure over it keeps
 *            its fixed strike share (pickSpecies) and the giant that takes it is always trophy size
 *   trophy   chance a trophy-class big game bite (BOSS_LIST trophy) is 巨物 size; + near under birds / drift
 *   giant    always-boss giants (legendaries, 蓝鳍金枪鱼): the sonar's rare boost and the night lights only help up to
 *            these caps, and the boat's 'wary' bonus does not apply — the shadow is how the sonar finds giants
 *   perTrip  巨物 a trip (giants and trophy rolls stop once one has come for a lure; a sonar shadow still can) */
const TROLL_GIANT = { shadow: [0, 0, 0.14, 0.2], trophy: 0.02, near: 0.025, giant: { rare: 1, night: 1.5 }, perTrip: 1,
  // V5-I: 珊瑚环礁 / 火山海沟 have no always-boss giant (远洋 has 蓝鳍, 极光 睡鲨 + 蓝鳍): with a maxed boat a 巨物 came
  // once per 6–7 trips there. These routes roll the sonar shadow and the trophy size more often (≈ 1 per 4–5 trips).
  route: { atoll: { shadow: 2, trophy: 1.9 }, trench: { shadow: 1.4, trophy: 1.35 } } };
/** V5-I: the route's multipliers for the shadow / trophy rolls (1 elsewhere). */
const _trollGiantK = (rid, k) => ((TROLL_GIANT.route && TROLL_GIANT.route[rid]) || {})[k] || 1;
const TROLL_LURES = [
  { id: 'feather', name: '羽毛拟饵', short: '羽毛', col: '#ff7fa0', col2: '#ffe3a3', dist: 0.3, depth: 0.16 },
  { id: 'jig', name: '铁板', short: '铁板', col: '#dfe7ee', col2: '#4a7ad8', dist: 0.56, depth: 0.44 },
  { id: 'plug', name: '大型拟饵', short: '大拟饵', col: '#3fc8a0', col2: '#ffd45a', dist: 0.86, depth: 0.07 },
];
const TROLL_SPEEDS = [
  { id: 'slow', name: '慢', kn: 4, v: 0.55, fuel: 0.75 },
  { id: 'mid', name: '中', kn: 7, v: 1, fuel: 1 },
  { id: 'fast', name: '快', kn: 11, v: 1.6, fuel: 1.4 },
];
// w: base weight · sp: speeds it likes (index into TROLL_SPEEDS) · lure: affinity · sign: what gathers it
const TROLL_FISH = {
  56: { w: 12, sp: [0, 1], lure: { feather: 1.3, jig: 1, plug: 0.25 }, sign: 'birds' },  // 鲭鱼
  50: { w: 8, sp: [0, 1], lure: { feather: 1.1, jig: 0.9, plug: 0.2 }, sign: 'birds' },  // 秋刀鱼
  29: { w: 6, sp: [0, 1], lure: { jig: 1.3, feather: 0.7, plug: 0.4 } },                 // 鲑鱼
  51: { w: 5, sp: [1, 2], lure: { feather: 1.3, plug: 1.1, jig: 0.4 }, sign: 'debris' }, // 鬼头刀
  21: { w: 3.2, sp: [0, 1], lure: { jig: 1.3, feather: 0.8, plug: 0.6 }, sign: 'birds' }, // 金枪鱼
  52: { w: 2.4, sp: [1, 2], lure: { feather: 1.1, plug: 1.2, jig: 0.5 }, sign: 'birds' }, // 黄鳍金枪鱼
  11: { w: 1.4, sp: [0, 1], lure: { jig: 1.1, plug: 0.8, feather: 0.3 }, sign: 'debris' }, // 鲨鱼
  54: { w: 1.2, sp: [0], lure: { jig: 1.4, plug: 0.6, feather: 0.2 } },                   // 锤头鲨
  30: { w: 1.5, sp: [2], lure: { plug: 1.5, feather: 0.5, jig: 0.2 }, sign: 'birds' },    // 旗鱼
  55: { w: 1.1, sp: [1, 2], lure: { plug: 1.3, jig: 0.7, feather: 0.2 } },                // 剑鱼
  53: { w: 0.5, sp: [1, 2], lure: { plug: 1.5, jig: 0.4, feather: 0.1 }, sign: 'birds' }, // 蓝鳍金枪鱼
};
const _TR_SIGN_NAME = { birds: '鸟山', weed: '漂流海藻', log: '漂流木' };
const _trClamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Trolling {
  constructor(sc) {
    this.sc = sc; this.env = new TrollEnv(); this.t = 0;
    this.running = false; this.fuel = 0; this.speed = 1; this.v = 0; this.px = 0;
    this.rods = TROLL_LURES.map((lure, i) => ({ i, lure, st: 'stow', t: 0, fish: null, cool: 0, bend: 0, win: 0, hold: 0, twitch: 0 }));
    this.signs = []; this.nextSign = 5; this.fleeing = []; this.bubbles = [];
    this.active = null; this.run = null; this.last = null; this._clickT = 0;
    this.hold = []; this.runRoute = null; this.shadow = null; this.nextShadow = 20; this._fuelSec = TROLL_COST.fuelSec; this.sonarT = 0; // V4-A
  }
  get gs() { return this.sc.gs; }
  data() { return Trolling.ensure(this.gs); }
  /* ---------- V4-A: route + boat ---------- */
  route() {
    if (typeof Voyage === 'undefined') return null;
    return (this.running && this.runRoute && Voyage.get(this.runRoute)) || Voyage.current(this.gs);
  }
  /** What a run costs on the current route with this boat (TROLL_COST without js/voyage.js). */
  cost() { const r = this.route(); return r ? Voyage.cost(r, this.gs) : { ...TROLL_COST }; }
  eff() { return typeof Boat !== 'undefined' ? Boat.eff(this.gs) : { sonar: 0, bite: 1, rare: 1, signs: 1, wary: 0, shadow: false, hold: 0, fresh: 0, fuel: 1, light: 0, night: false, nightMult: 1, nightBite: 1 }; }
  pool() { const r = this.route(); return (r && r.pool) || TROLL_FISH; }
  isNight() { try { return typeof GameEvents !== 'undefined' ? GameEvents.isNight() : getCurrentTimeOfDay() === 'night'; } catch (e) { return false; } }
  holdSpace() { return Math.max(0, this.eff().hold - (this.hold ? this.hold.length : 0)); }

  /* ---------- geometry ---------- */
  geo() {
    const sc = this.sc, W = sc.W, H = sc.H, L = TrollEnv.layout(W, H);
    const k = _trClamp(Math.min(W / 1100, H / 700), 0.66, 1.12);
    const boatLen = L.phone ? Math.min(W * 0.42, 176) : _trClamp(W * 0.28, 230, 420);
    const bowX = L.phone ? 8 : Math.max(16, W * 0.035), sternX = bowX + boatLen;
    const bob = Math.sin(sc.t * 1.4) * 2 * k;
    const deckY = L.waterY - 15 * k + bob;
    const butt = { x: sternX - 20 * k, y: deckY - 14 * k };
    const rodLen = _trClamp(Math.min(W * 0.2, L.waterY * 0.72), 96, 230);
    const vs = _trClamp(Math.min(W, H * 1.6) / 720, 0.72, 1.4);
    const castMax = W - Math.max(26, W * 0.035);
    return { ...L, boat: true, dockW: sternX, deckY, butt, rodLen, vs, castMin: sternX + 40, castMax, catSpot: { x: sternX - 46 * k, y: deckY }, sternX, bowX, boatLen, k, bob };
  }
  holderLen(G) { return _trClamp(Math.min(G.W * 0.13, G.waterY * 0.5), 62, 150); }
  rodBase(rod, G) {
    const stow = rod.st === 'stow', a = stow ? -1.32 - rod.i * 0.06 : -(0.42 + rod.i * 0.2), len = this.holderLen(G) * (1 - rod.i * 0.05);
    const butt = { x: G.sternX - 7 * G.k - rod.i * 12 * G.k, y: G.deckY - 3 * G.k };
    return { butt, a, len, tip0: { x: butt.x + Math.cos(a) * len, y: butt.y + Math.sin(a) * len } };
  }
  lurePos(rod, G) {
    const L = rod.lure, sc = this.sc;
    const bx = G.sternX + (G.castMax - G.sternX) * L.dist;
    let x = bx;
    if (rod.st === 'reset') { const u = Math.min(1, rod.t / 1.2); x = G.sternX + 14 + (bx - G.sternX - 14) * (1 - Math.pow(1 - u, 2)); }
    const sink = (1 - Math.min(1, this.v)) * 14;
    let y = G.waterY + 9 + (G.floorY - G.waterY) * L.depth * 0.55 + sink + Math.sin(sc.t * 2.2 + rod.i * 1.7) * 3;
    if (L.id === 'plug') y = Math.max(G.waterY + 5, y - this.v * 4);
    if (rod.st === 'reset' && rod.t < 1.2) y = G.waterY + 4 + (y - G.waterY - 4) * Math.min(1, rod.t / 1.2);
    return { x, y };
  }
  rodTip(rod, G) {
    const b = this.rodBase(rod, G), tip = { ...b.tip0 };
    if (rod.bend > 0.01 && rod.st !== 'stow') {
      const lp = this.lurePos(rod, G), dx = lp.x - tip.x, dy = G.waterY - tip.y, d = Math.hypot(dx, dy) || 1;
      tip.x += dx / d * rod.bend * b.len * 0.34; tip.y += dy / d * rod.bend * b.len * 0.34;
    }
    return { ...b, tip };
  }

  /* ---------- run ---------- */
  canStart() {
    const sc = this.sc, gs = this.gs;
    if (this.running || sc.state !== 'idle') return false;
    if (typeof Game !== 'undefined' && (Game._p5Busy || Game._sleeping)) return false;
    const closed = Trolling.closed(); // V3-G 台风封海
    if (closed) { Game.notify(closed, 'warning'); return false; }
    const C = this.cost(), R = this.route(); // V4-A: the route's costs
    const nb = typeof Voyage !== 'undefined' && R ? Voyage.nightBlock(R, gs) : null;
    if (nb) { Game.notify(nb, 'warning'); return false; }
    if ((gs.stamina ?? 100) < C.stamina) { Game.notify('体力不够出航拖钓了，吃根能量棒或者回家睡一觉吧 😴', 'warning'); return false; }
    if ((gs.coins || 0) < C.coins) { Game.notify(`油费不够（需要 ${C.coins} 金币）`, 'warning'); return false; }
    if (sc._basketSpaceLeft() <= 0 && this.eff().hold <= 0) { Game.notify('鱼篮已满，先去整理鱼篮', 'warning'); return false; }
    return true;
  }
  startRun() {
    if (!this.canStart()) return false;
    const sc = this.sc, gs = this.gs, D = this.data(), C = this.cost(), R = this.route();
    gs.coins -= C.coins;
    sc._spendStamina(C.stamina);
    if (typeof Clock !== 'undefined' && Clock.advance) Clock.advance(C.minutes);
    this.runRoute = R ? R.id : 'offshore'; this._fuelSec = C.fuelSec || TROLL_COST.fuelSec; this.hold = []; this.shadow = null; // V4-A
    // V4-I: at most one 巨物 shadow a trip, and only on some trips
    this.nextShadow = Math.random() < (TROLL_GIANT.shadow[this.eff().sonar] || 0) * _trollGiantK(this.runRoute, 'shadow') ? 14 + Math.random() * Math.max(10, this._fuelSec * 0.6) : Infinity; // V5-I: per route
    this.running = true; this.fuel = 1; this.nextSign = 4 + Math.random() * 4; this.signs = [];
    this.run = { strikes: 0, missed: 0, lost: 0, catches: [], haul: 0, route: this.runRoute };
    for (const r of this.rods) { r.st = 'reset'; r.t = 0; r.fish = null; r.cool = 1.5 + r.i * 1.2 + Math.random(); r.bend = 0; }
    D.runs = (D.runs || 0) + 1;
    AudioManager.sfxCastWhoosh?.(0.6);
    this.sc._floater(R && R.id !== 'offshore' ? `出航！${R.name}` : '出航！', this.geo().sternX, this.geo().waterY - 70, '#ffe3a3', 22, 1.2, 'pop');
    UIManager.updateHUD?.();
    Game._requestAutosave?.();
    if (!D.tips.run) { D.tips.run = true; this.say('captain', '三根竿拖着不同的假饵。慢速钓金枪、快速钓旗鱼！哪根竿「响了」就赶紧点它抢竿！', null, 6500); }
    if (R && R.id !== 'offshore' && typeof Boat !== 'undefined') { const B = Boat.ensure(gs); if (!B.tips['r_' + R.id]) { B.tips['r_' + R.id] = true; setTimeout(() => this.say('captain', `${R.name}到了！${R.flavor}。这里的鱼跟家门口不一样——钓上来的鱼，合作社收购还多给 ${Math.round((R.pay - 1) * 100)}%！`, null, 6500), 1600); } }
    GameBus.emit('troll:start', D.runs);
    return true;
  }
  endRun() {
    this.running = false; this.fuel = 0; this.v = 0;
    if (this.shadow && !this.shadow.fading) { this.shadow.fading = true; this.shadow.dur = Math.min(this.shadow.dur, this.shadow.t + 0.8); } // V4-Q: the 巨物 slips away with the boat
    for (const r of this.rods) { if (r.fish) this._flee(r.fish); r.st = 'stow'; r.fish = null; r.bend = 0; }
    const R = this.run || { catches: [] }; this.run = null;
    const names = R.catches.map(c => FISH_TYPES[c]?.name).filter(Boolean);
    const S = this._settle(R); // V4-A: 收购加价 + 冷藏舱
    this.last = { n: names.length, names, strikes: R.strikes, missed: R.missed, bonus: S.bonus, hold: S.hold, holdN: S.holdN, route: R.route };
    const extra = (S.bonus ? ` · 收购加价 +${S.bonus}` : '') + (S.holdN ? ` · 冷藏舱 ${S.holdN} 条卖了 ${S.hold}` : '');
    const txt = names.length ? `拖钓结束：钓到 ${names.length} 条（${[...new Set(names)].join('、')}）${extra}` : `拖钓结束：这一趟空军了…${R.strikes ? `（响竿 ${R.strikes} 次）` : ''}`;
    Game.notify(txt, names.length ? 'success' : 'info');
    this.runRoute = null;
    GameBus.emit('troll:end', this.last);
    Game._requestAutosave?.();
  }
  /** Leaving the scene / zone mid-run: everything is reeled in, nothing refunded. */
  abort() {
    if (this.run) this._settle(this.run); // V4-A: the hold is sold, the haul still gets its 收购加价
    this.running = false; this.fuel = 0; this.v = 0; this.active = null; this.run = null; this.runRoute = null; this.shadow = null;
    for (const r of this.rods) { r.st = 'stow'; r.fish = null; r.bend = 0; }
    this.signs = []; this.fleeing = []; this.bubbles = [];
    this._holdKey = null; this._btnHold = false;
  }
  /** V4-A: route bonus + hold sale (js/voyage.js); plain trolling without it. */
  _settle(R) {
    if (typeof Voyage === 'undefined' || !R) { this.hold = []; return { bonus: 0, hold: 0, holdN: 0 }; }
    try { return Voyage.settle(this, R); } catch (e) { console.warn('voyage settle', e); this.hold = []; return { bonus: 0, hold: 0, holdN: 0 }; }
  }
  setSpeed(i) {
    i = _trClamp(i | 0, 0, TROLL_SPEEDS.length - 1); if (i === this.speed) return;
    this.speed = i; AudioManager.sfxButton?.();
  }

  /* ---------- signs: seabirds / floating weed or logs ---------- */
  _spawnSign(G) {
    const birds = Math.random() < 0.6, k = G.k;
    const far = this.eff().sonar >= 1 ? G.W * 0.45 : 0; // V4-A: the sonar picks schools up well before they're in sight
    const s = { kind: birds ? 'birds' : 'debris', sub: birds ? 'birds' : (Math.random() < 0.6 ? 'weed' : 'log'), x: -110 * k - Math.random() * 60 - far, t: 0, announced: false, ph: Math.random() * 6.28 };
    if (birds) {
      s.birds = [...Array(5 + Math.floor(Math.random() * 4))].map(() => ({ ph: Math.random() * 6.28, r: (26 + Math.random() * 46) * k, h: (46 + Math.random() * 64) * k, sp: 0.8 + Math.random() * 0.7, dive: -1 }));
      s.bait = [...Array(14)].map(() => ({ a: Math.random() * 6.28, r: 8 + Math.random() * 30, d: 0.5 + Math.random() }));
      s.nextDive = 0.6;
    } else s.w = (s.sub === 'weed' ? 70 + Math.random() * 40 : 50 + Math.random() * 20) * k;
    this.signs.push(s);
  }
  /** The strongest sign over this lure: { kind, k 0..1 } or null. */
  signAt(x, G) {
    const R = G.W * 0.13 + 40; let best = null;
    for (const s of this.signs) {
      const d = Math.abs(s.x - x); if (d > R) continue;
      const k = 1 - 0.55 * d / R; if (!best || k > best.k) best = { kind: s.kind, k, sign: s };
    }
    return best;
  }

  /* ---------- species ---------- */
  pickSpecies(rod, G) {
    const sc = this.sc;
    if (sc.debugSpecies && FISH_TYPES[sc.debugSpecies]) return FISH_TYPES[sc.debugSpecies];
    const gear = getFishingGear(this.gs), wt = WEATHER_TYPES[getCurrentWeather()] || WEATHER_TYPES.sunny;
    // V4-A: the route's pool; off the home waters the zone filter is dropped (FISH_INFO zones list dive / dock
    // waters), and a route can relax a species' weather / season / time condition
    const POOL = this.pool(), home = POOL === TROLL_FISH, E = this.eff(), night = this.isNight();
    const ctx0 = typeof fishSpawnContext === 'function' ? fishSpawnContext(home ? TROLL_ZONE : null) : {};
    const ctxFor = id => { const rl = POOL[id] && POOL[id].relax; if (!rl) return ctx0; const c = { ...ctx0 }; if (rl.includes('weather')) delete c.weather; if (rl.includes('season')) delete c.season; if (rl.includes('time')) delete c.timeOfDay; return c; };
    const near = this.signAt(this.lurePos(rod, G).x, G), lx = this.lurePos(rod, G).x;
    let ids = Object.keys(POOL).map(Number).filter(id => FISH_TYPES[id] && FISH_TYPES[id].catchable && (typeof fishAvailable !== 'function' || fishAvailable(id, ctxFor(id))));
    if (!ids.length) return null;
    const rare = id => ['rare', 'legendary'].includes(FISH_TYPES[id].rarity);
    const sh = this.shadow && this.shadow.def && Math.abs(this.shadow.x - lx) < G.W * 0.3 ? this.shadow : null; // a 巨物 shadow under this lure
    const nightFish = id => (POOL[id] && POOL[id].night) || (typeof EVG_NIGHT_FISH !== 'undefined' && EVG_NIGHT_FISH[id]);
    const giant = id => typeof BOSS_LIST !== 'undefined' && BOSS_LIST[id] && !BOSS_LIST[id].trophy; // V4-I: always a 巨物
    if (this.run && (this.run.giants || 0) >= TROLL_GIANT.perTrip) { // V4-I: this trip already had its 巨物 (a shadow's giant still can)
      ids = ids.filter(id => !giant(id) || (sh && sh.def.id === id));
      if (!ids.length) return null;
    }
    const GC = TROLL_GIANT.giant;
    const w = id => {
      const T = POOL[id], g = giant(id);
      return T.w * (T.lure[rod.lure.id] ?? 0.15) * (T.sp.includes(this.speed) ? 1.5 : 0.4)
        * (near ? (T.sign && (T.sign === near.kind) ? 4 : 1.3) : 1) * (rare(id) ? gear.rareBoost * wt.rareMult * (g ? Math.min(E.rare, GC.rare) : E.rare) : wt.commonMult)
        * (night && E.night && nightFish(id) ? (g ? Math.min(E.nightMult, GC.night) : E.nightMult) * (T.night || 1) : 1) // V4-A 夜航灯组 (V4-I: capped for giants)
        * (sh && sh.def.id === id ? 14 : 1)
        * (typeof GameEvents !== 'undefined' ? GameEvents.biteBonus(TROLL_ZONE, id) : 1); // V3-G 鱼汛 / night bonus
    };
    const roll = list => { const tot = list.reduce((s, id) => s + w(id), 0); let r = Math.random() * tot; for (const id of list) { r -= w(id); if (r <= 0) return id; } return list[list.length - 1]; };
    // a lure right over a 巨物 shadow gets a fixed share of strikes, so bigger route pools don't dilute it
    let id = sh && ids.includes(sh.def.id) && Math.random() < 0.25 ? sh.def.id : roll(ids);
    // big fish are wary: they often turn away at the last second (less so under birds / weed)
    const boosted = typeof GameEvents !== 'undefined' && GameEvents.biteBonus(TROLL_ZONE, id) >= 2;
    if (rare(id) && !boosted && !(sh && sh.def.id === id) && Math.random() > 0.45 + (near ? 0.25 : 0) + (giant(id) ? 0 : E.wary)) {
      const small = ids.filter(x => !rare(x));
      if (!small.length) return null; // a short strike: something hit, nothing stuck
      id = roll(small);
    }
    return FISH_TYPES[id];
  }

  /* ---------- rods ---------- */
  _startChase(rod, def, G, delay = 0) {
    const sc = this.sc, lp = this.lurePos(rod, G), near = this.signAt(lp.x, G);
    const f = sc._makeFish(def, rod.lure.dist);
    f.birthScale = Math.min(0.95, 0.42 + Math.random() * 0.42 + (near ? 0.08 : 0)); // ≥ 0.79 = a trophy → 巨物 fight (js/boss.js)
    if (this.shadow && this.shadow.def && this.shadow.def.id === def.id && !this.shadow.taken) { f.birthScale = 0.86 + Math.random() * 0.09; this.shadow.taken = true; f._shadow = true; } // V4-A: the sonar's 巨物
    else if (typeof BOSS_LIST !== 'undefined' && BOSS_LIST[def.id] && BOSS_LIST[def.id].trophy) { // V4-I: trophy size is a rare roll, not one big fish in four
      const spent = this.run && (this.run.giants || 0) >= TROLL_GIANT.perTrip;
      f.birthScale = !spent && Math.random() < (TROLL_GIANT.trophy + (near ? TROLL_GIANT.near : 0)) * _trollGiantK(this.runRoute, 'trophy') ? 0.8 + Math.random() * 0.13 : Math.min(f.birthScale, 0.62 + Math.random() * 0.16); // V5-I: per route
    }
    if (this.run && typeof BossFight !== 'undefined' && BossFight.isBoss(def, f)) this.run.giants = (this.run.giants || 0) + 1; // V4-I
    f._prof = fishFightProfile(def);
    f.x = lp.x + (120 + Math.random() * 150) * G.vs; f.y = Math.min(G.floorY - 30, lp.y + 40 + Math.random() * 70);
    f.baseY = f.y; f.facing = f.targetFacing = -1; f.flipT = 1; f._st = 'chase'; f._rot = 0;
    const T = this.pool()[def.id] || TROLL_FISH[def.id];
    f._refuse = !f._shadow && Math.random() < (T && T.sp.includes(this.speed) ? 0.06 : 0.3);
    rod.fish = f; rod.st = 'chase'; rod.t = -delay; rod.chaseDur = 1 + Math.random() * 0.7;
  }
  _strike(rod, G) {
    const sc = this.sc, lp = this.lurePos(rod, G), gear = getFishingGear(this.gs);
    rod.st = 'strike'; rod.t = 0; rod.win = TROLL_BITE.window * gear.hookWindow; rod.fish._st = 'strike';
    if (this.run) this.run.strikes++;
    if (lp.y - G.waterY < 46) { const wy = this.env.waveY(lp.x, sc.t); sc._splash(lp.x, wy, 14, 1.2); sc._ripple(lp.x, wy, 30, 0, 1); }
    else for (let i = 0; i < 8; i++) this.bubbles.push({ x: lp.x + (Math.random() - 0.5) * 20, y: lp.y, vy: -40 - Math.random() * 50, r: 1 + Math.random() * 2.5, life: 1 });
    sc._shake(4, 0.25);
    // rod tips sit close together: stack the labels when several rods go off at once
    const lift = (this.rods.filter(r => r !== rod && r.st === 'strike').length) * 30;
    // V4-Q: the label goes above the strike badges and their countdown rings (_drawRodBadges: the highest ring,
    // rod 1's, tops out ~63 px over its tip), so the ring never sits on the words
    const tp = this.rodTip(rod, G).tip, ringTop = Math.min(...this.rods.map(r => this.rodTip(r, G).tip.y - 22 - (2 - r.i) * 10 - 21));
    sc._floater(`${rod.i + 1} 号竿响了！`, tp.x, Math.max(G.waterY * 0.18 + 20, ringTop - 20 - lift), '#ffb86b', 22, 1.1, 'bang');
    AudioManager.sfxBiteAlarm?.();
    // double hookup: the school is right there — another lure may go off too
    const near = this.signAt(lp.x, G);
    for (const o of this.rods) {
      if (o === rod || o.st !== 'set' || Math.random() > (near ? 0.34 : 0.14)) continue;
      const d2 = this.pickSpecies(o, G); if (d2) this._startChase(o, d2, G, 0.15 + Math.random() * 0.7);
    }
    const D = this.data();
    if (!D.tips.strike) { D.tips.strike = true; this.say('captain', '竿响了！快点那根竿——抢竿！慢了鱼就跑了！', this.btn(rod.i), 4000); }
  }
  _miss(rod, txt = '跑鱼了…') {
    const sc = this.sc, G = this.geo(), lp = this.lurePos(rod, G);
    if (rod.fish) this._flee(rod.fish);
    sc._floater(txt, lp.x, G.waterY - 30, '#ff8a6b', 17, 1.3);
    AudioManager.sfxSpook?.();
    if (this.run) this.run.missed++;
    rod.fish = null; rod.st = this.running ? 'reset' : 'stow'; rod.t = 0; rod.bend = 0;
  }
  _flee(f) {
    f._st = 'flee'; f.vx = 260 + f.def.speed * 60; f.baseY = f.y + 50; f._rot = 0;
    if (f.targetFacing !== 1) { f.targetFacing = 1; f.flipT = 0; }
    this.fleeing.push(f); if (this.fleeing.length > 6) this.fleeing.shift();
  }
  /** 抢竿: the struck rod becomes the fight through the normal FishingScene path. */
  grab(rod) {
    const sc = this.sc;
    if (!rod || rod.st !== 'strike' || sc.state !== 'idle' || !rod.fish) return false;
    const G = this.geo(), lp = this.lurePos(rod, G), f = rod.fish;
    sc.bobber = { x: lp.x, y: this.env.waveY(lp.x, sc.t), tx: lp.x, df: rod.lure.dist, hookY: lp.y, sinkY: lp.y, landed: true, flyT: 0, flyDur: 0, dip: 0, dipV: 0, from: null, arc: 0, troll: true };
    f._st = 'bite'; f._rot = 0; sc.biter = f;
    sc._setState('bite'); sc._window = rod.win; sc.stateT = rod.t;
    sc._hook();
    if (sc.state !== 'fight') { sc.biter = null; return false; }
    rod.st = 'fight'; rod.fish = null; this.active = rod;
    // the other fish on the line wait (and may shake loose) while this one is fought
    for (const o of this.rods) if (o.st === 'strike') { o.st = 'hooked'; o.t = 0; o.hold = TROLL_BITE.hold * (0.6 + Math.random() * 0.4); }
    return true;
  }
  grabIdx(i) { return this.grab(this.rods[i]); }
  /** Canvas / Space press while trolling: the nearest striking rod. */
  press(x, y) {
    const striking = this.rods.filter(r => r.st === 'strike');
    if (!striking.length) {
      if (x != null && !this.running) return;
      if (x != null) { const G = this.geo(), hit = this.rods.find(r => this._rodHit(r, G, x, y)); if (hit && hit.st === 'set') this.sc._floater('还没动静…', x, y - 20, '#a8e0e3', 14, 0.9); }
      return;
    }
    let pick = striking[0];
    if (x != null) {
      const G = this.geo(); let best = 1e9;
      for (const r of striking) { const tp = this.rodTip(r, G).tip, lp = this.lurePos(r, G); const d = Math.min(Math.hypot(tp.x - x, tp.y - y), Math.hypot(lp.x - x, lp.y - y)); if (d < best) { best = d; pick = r; } }
    }
    this.grab(pick);
  }
  _rodHit(r, G, x, y) {
    const R = this.rodTip(r, G), lp = this.lurePos(r, G);
    const minX = Math.min(R.butt.x, R.tip.x) - 24, maxX = Math.max(R.butt.x, R.tip.x) + 24, minY = Math.min(R.butt.y, R.tip.y) - 24, maxY = Math.max(R.butt.y, R.tip.y) + 24;
    return (x >= minX && x <= maxX && y >= minY && y <= maxY) || Math.hypot(lp.x - x, lp.y - y) < 50;
  }

  /* ---------- update ---------- */
  update(dt) {
    const sc = this.sc, G = this.geo(), st = sc.state;
    this.t += dt;
    const busy = st !== 'idle' || this.rods.some(r => ['strike', 'hooked', 'fight'].includes(r.st));
    const target = this.running && !busy && this.fuel > 0 ? TROLL_SPEEDS[this.speed].v : 0;
    this.v += (target - this.v) * Math.min(1, dt * (target > this.v ? 0.9 : 1.8));
    this.px = this.v * G.W * 0.075; this.env.scroll += this.px * dt; this.env._scrollV = this.px;
    if (this.running && !busy && this.fuel > 0) this.fuel = Math.max(0, this.fuel - dt / (this._fuelSec || TROLL_COST.fuelSec) * TROLL_SPEEDS[this.speed].fuel); // V4-A 大油箱
    const E = this.eff(), night = this.isNight();
    this.sonarT += dt;
    // the fight just ended (landed + revealed, or lost): re-set that rod, the waiting fish strike again
    if (this.active && st === 'lost' && !this._lostMark) { this._lostMark = true; if (this.run) this.run.lost++; }
    if (this.active && st === 'idle') {
      const r = this.active; this.active = null; this._lostMark = false;
      r.st = this.running ? 'reset' : 'stow'; r.t = 0; r.bend = 0;
      for (const o of this.rods) if (o.st === 'hooked') { o.st = 'strike'; o.t = 0; o.win = TROLL_BITE.waitWindow * getFishingGear(this.gs).hookWindow; }
    }
    // signs
    if (this.running && this.fuel > 0 && this.v > 0.2) { this.nextSign -= dt * E.signs; if (this.nextSign <= 0) { this._spawnSign(G); this.nextSign = 13 + Math.random() * 9; } }
    this._updateShadow(dt, G, E);
    for (const s of this.signs) {
      s.x += this.px * dt; s.t += dt;
      if (!s.announced && s.x > G.W * 0.06) { s.announced = true; sc._floater(s.kind === 'birds' ? '鸟山！鱼群就在下面' : `${_TR_SIGN_NAME[s.sub]}！下面藏着鱼`, Math.max(90, s.x + 40), G.horizonY + 8, '#ffe3a3', 16, 1.8, 'pop'); }
      if (s.kind === 'birds') {
        s.nextDive -= dt;
        for (const b of s.birds) if (b.dive >= 0) { b.dive += dt; if (b.dive > 0.34 && !b.splashed) { b.splashed = true; sc._splash(s.x + Math.cos(b.ph) * b.r * 0.4, this.env.waveY(s.x, sc.t), 5, 0.6); } if (b.dive > 1.2) { b.dive = -1; b.splashed = false; } }
        if (s.nextDive <= 0) { const b = s.birds[Math.floor(Math.random() * s.birds.length)]; if (b.dive < 0) b.dive = 0; s.nextDive = 0.5 + Math.random() * 1.1; }
        if (Math.random() < dt * 2.2) sc._splash(s.x + (Math.random() - 0.5) * 70 * G.k, this.env.waveY(s.x, sc.t), 3, 0.45);
      }
    }
    this.signs = this.signs.filter(s => s.x < G.W + 260);
    // rods
    const gear = getFishingGear(this.gs);
    this._clickT -= dt;
    for (const r of this.rods) {
      r.t += dt; r.twitch = Math.max(0, r.twitch - dt * 3);
      const lp = this.lurePos(r, G);
      if (r.st === 'reset') { if (r.t >= 1.3) { r.st = 'set'; r.t = 0; } }
      else if (r.st === 'set') {
        r.cool -= dt;
        if (this.running && this.fuel > 0 && st === 'idle' && this.v > 0.3 && r.cool <= 0) {
          const near = this.signAt(lp.x, G);
          const evWait = typeof GameEvents !== 'undefined' ? GameEvents.biteSpeed(TROLL_ZONE) : 1; // V3-G: < 1 = bites come sooner
          // V3-I: baits act through √biteSpeed here — a run's length is set by fuel, so the full bait bonus (×2 with
          // 幸运鱼饵 ×3 + 夜光鱼饵) doubled the fish per run and made trolling ~3× dock fishing per stamina (sim_economy)
          const rate = TROLL_BITE.base / Math.sqrt(gear.biteSpeed) / Math.max(0.2, evWait) * (near ? 1 + (TROLL_BITE.sign - 1) * near.k : 1) * (0.7 + 0.3 * Math.min(1.4, this.v))
            * E.bite * (night && E.night ? E.nightBite : 1); // V4-A 声呐 / 夜航灯组
          if (Math.random() < rate * dt) {
            const def = this.pickSpecies(r, G);
            if (def) this._startChase(r, def, G);
            else { r.twitch = 1; r.cool = 3; sc._floater('咬了一口…没挂住', lp.x, G.waterY - 24, '#a8e0e3', 14, 1); }
          }
        }
      } else if (r.st === 'chase') {
        const f = r.fish; if (!f) { r.st = 'set'; continue; }
        if (r.t >= 0) {
          const hl = sc._mouth(f, G).hl, tx = lp.x + hl, ty = lp.y, k = Math.min(1, dt * (2.2 + r.t * 2));
          f.x += (tx - f.x) * k; f.y += (ty - f.y) * k;
          if (Math.hypot(tx - f.x, ty - f.y) < 10 || r.t > r.chaseDur + 0.6) {
            if (f._refuse) { this._flee(f); r.fish = null; r.st = 'set'; r.cool = 2; sc._floater('跟了一下…又走了', lp.x, G.waterY - 24, '#a8e0e3', 14, 1.1); }
            else this._strike(r, G);
          }
        }
      } else if (r.st === 'strike') {
        const f = r.fish, hl = sc._mouth(f, G).hl;
        f.x = lp.x + hl + Math.sin(r.t * 15) * 5; f.y = lp.y + Math.sin(r.t * 9) * 4; f._rot = Math.sin(r.t * 13) * 0.22;
        r.bend = 0.62 + 0.12 * Math.sin(r.t * 31);
        if (this._clickT <= 0 && st === 'idle') { this._clickT = 0.06; AudioManager.sfxReelClick?.(0.95); }
        if (Math.random() < dt * 3) sc._ripple(lp.x, this.env.waveY(lp.x, sc.t), 12, 0, 0.6);
        if (r.t > r.win) this._miss(r);
      } else if (r.st === 'hooked') {
        const f = r.fish, hl = f ? sc._mouth(f, G).hl : 0;
        if (f) { f.x = lp.x + hl + Math.sin(r.t * 7) * 4; f.y = lp.y + 6 + Math.sin(r.t * 5) * 4; f._rot = Math.sin(r.t * 6) * 0.15; }
        r.bend = 0.42 + 0.06 * Math.sin(r.t * 17);
        if (!f || r.t > r.hold || Math.random() < dt * TROLL_BITE.shake) this._miss(r, '另一条脱钩了…');
      }
      if (!['strike', 'hooked'].includes(r.st)) r.bend += ((r.st === 'set' ? 0.1 + 0.05 * this.v + r.twitch * 0.3 : r.st === 'chase' && r.t > 0 ? 0.16 : 0) - r.bend) * Math.min(1, dt * 6);
    }
    // fleeing fish
    for (const f of this.fleeing) { f.x += f.vx * dt; f.y += (f.baseY - f.y) * dt; }
    this.fleeing = this.fleeing.filter(f => f.x < G.W + 260);
    // prop wash bubbles
    const n = this.v * (typeof Quality !== 'undefined' ? Quality.particles() : 1) * 26 * dt;
    for (let i = 0; i < Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i++) this.bubbles.push({ x: G.sternX - 6 * G.k, y: G.waterY + 12 * G.k + Math.random() * 8, vx: this.px * (0.4 + Math.random() * 0.5) + 10, vy: -6 - Math.random() * 10, r: 1 + Math.random() * 2.4, life: 1 + Math.random() * 0.8 });
    for (const b of this.bubbles) { b.x += (b.vx || 0) * dt; b.y += b.vy * dt; b.life -= dt; if (b.y < G.waterY + 3) b.life = 0; }
    this.bubbles = this.bubbles.filter(b => b.life > 0);
    if (this.bubbles.length > 120) this.bubbles.splice(0, this.bubbles.length - 120);
    // out of fuel and nothing on: the run is over
    if (this.running && this.fuel <= 0 && st === 'idle' && !this.active && !this.rods.some(r => ['chase', 'strike', 'hooked'].includes(r.st))) this.endRun();
  }

  /** V4-A 彩色声呐: now and then a 巨物's shadow cruises under the boat; a lure near it can raise the giant. */
  _updateShadow(dt, G, E) {
    if (this.shadow) {
      const s = this.shadow; s.t += dt; s.x += (this.px * 0.35 + s.vx) * dt;
      if (s.taken && !s.fading) { s.fading = true; s.dur = Math.min(s.dur, s.t + 0.8); } // it went for a lure
      if (s.t > s.dur || s.x > G.W + 200) this.shadow = null;
      return;
    }
    if (!E.shadow || !this.running || this.fuel <= 0 || this.v < 0.2) return;
    this.nextShadow -= dt;
    if (this.nextShadow > 0) return;
    this.nextShadow = Infinity; // V4-I: one shadow a trip (startRun rolls whether this trip gets one)
    const pool = this.pool(), ctx = typeof fishSpawnContext === 'function' ? fishSpawnContext(pool === TROLL_FISH ? TROLL_ZONE : null) : {};
    const cand = Object.keys(pool).map(Number).filter(id => typeof BOSS_LIST !== 'undefined' && BOSS_LIST[id] && FISH_TYPES[id] && FISH_TYPES[id].catchable && (typeof fishAvailable !== 'function' || fishAvailable(id, (pool[id] && pool[id].relax) ? { ...ctx, weather: pool[id].relax.includes('weather') ? undefined : ctx.weather, season: pool[id].relax.includes('season') ? undefined : ctx.season } : ctx)));
    if (!cand.length) return;
    const def = FISH_TYPES[cand[Math.floor(Math.random() * cand.length)]];
    this.shadow = { def, x: -G.W * 0.1, y: Math.max(G.waterY + (G.floorY - G.waterY) * 0.35, Math.min(G.waterY + (G.floorY - G.waterY) * (0.45 + Math.random() * 0.25), TrollHud.topY() - 40)), vx: 26 + Math.random() * 20, t: 0, dur: 14 + Math.random() * 6, taken: false };
    this.sc._floater(`声呐：${def.name}的影子！`, G.W * 0.5, G.waterY + (G.floorY - G.waterY) * 0.3, '#ff9a8a', 16, 2, 'pop');
    AudioManager.sfxBiteAlarm?.();
  }

  /* ---------- render (replaces FishingScene#render while trolling) ---------- */
  render(dt) {
    const sc = this.sc, ctx = sc.ctx, W = sc.W, H = sc.H;
    if (sc._hintEl && !sc._hintEl.classList.contains('hidden')) sc._hintEl.classList.add('hidden');
    const RT = this.route(); this.env.ensure(getCurrentTimeOfDay(), getCurrentWeather(), W, H, sc.canvas.dpr || 1, RT ? RT.theme : 'offshore'); // V4-A route theme
    sc.update(dt);
    const G = sc._geo(), env = this.env, t = sc.t, st = sc.state;
    ctx.save();
    const cam = sc.cam;
    if (cam.zoom > 0.001) { ctx.translate(cam.fx, cam.fy); ctx.scale(1 + cam.zoom, 1 + cam.zoom); ctx.translate(-cam.fx, -cam.fy); }
    if (cam.shake > 0) { const a = cam.amp * (cam.shake / (cam.shakeDur || 0.3)); ctx.translate((Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a); }
    env.drawSky(ctx, t, dt);
    env.drawUnder(ctx, t, dt);
    this._drawNightLights(ctx, G); // V4-A
    this._drawSonar(ctx, G);       // V4-A
    this._drawSignsUnder(ctx, G);
    this._drawBubbles(ctx);
    // lures + their underwater line, fish at the lures
    for (const r of this.rods) this._drawUnderRod(ctx, G, r, dt);
    for (const f of this.fleeing) sc._drawFishAt(ctx, f, dt, G);
    if (sc.biter) sc._drawFishAt(ctx, sc.biter, dt, G, sc.biter._rot || 0);
    if (sc.hooked && st === 'fight') {
      sc._drawUnderLine(ctx, G);
      if (sc.fight && sc.fight.boss && typeof BossFight !== 'undefined') BossFight.drawUnder(ctx, sc, G); // V3-F 巨物 visuals
      sc._drawFishAt(ctx, sc.hooked, dt, G, sc.hooked._rot || 0);
      sc._drawFightFishFx(ctx, G);
    }
    env.drawSea(ctx, t);
    env.drawSurface(ctx, t);
    sc._drawRipples(ctx);
    this._drawSignsSurface(ctx, G);
    this._drawWake(ctx, G);
    this._drawBoat(ctx, G);
    for (const r of this.rods) if (r !== this.active) this._drawHolderRod(ctx, G, r);
    if (st === 'fight' || st === 'land' || st === 'lost' || (this.active && st !== 'reveal')) sc._drawRodAndLine(ctx, G);
    this._drawCat(ctx, G);
    if (sc.hooked && st === 'land') sc._drawFishAt(ctx, sc.hooked, dt, G, sc.hooked._rot || 0);
    sc._drawParticles(ctx);
    env.drawFront(ctx, t, dt);
    sc._drawFloaters(ctx);
    ctx.restore();
    // V4-A: the zone pill names the route (FishingScene#zone is a getter: shadow it on the instance for this call)
    const swap = RT && RT.id !== 'offshore' && sc.zone && !Object.prototype.hasOwnProperty.call(sc, 'zone');
    if (swap) Object.defineProperty(sc, 'zone', { value: Object.assign(Object.create(sc.zone), { name: RT.name }), configurable: true });
    try { sc._drawHUD(ctx, G); } finally { if (swap) delete sc.zone; }
    if (st === 'idle' || st === 'fight') this._drawRodBadges(ctx, G);
    if (st === 'reveal') sc._drawReveal(ctx, G, dt);
    if (sc._boss && typeof BossFight !== 'undefined') BossFight.drawOverlay(ctx, sc, G, dt); // V3-F: boss bar, intro, result show
    _checkTimeTransition();
    TrollHud.sync(this);
  }

  /* ---------- V4-A: night lights, sonar ---------- */
  _drawNightLights(ctx, G) {
    const E = this.eff(); if (E.light < 2 || !(this.env.tod === 'night' || this.env.tod === 'evening')) return;
    const x = G.sternX - G.boatLen * 0.25, y = G.waterY, R = (G.floorY - G.waterY) * (E.light >= 3 ? 0.9 : 0.6);
    if (!this._lampGrad || this._lampKey !== `${x}|${y}|${R}`) { const g = ctx.createRadialGradient(x, y, 6, x, y + R * 0.3, R); g.addColorStop(0, 'rgba(255,236,170,0.32)'); g.addColorStop(1, 'rgba(255,236,170,0)'); this._lampGrad = g; this._lampKey = `${x}|${y}|${R}`; }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = this._lampGrad; ctx.fillRect(x - R, y, R * 2, R * 1.3);
    // baitfish drawn to the light
    ctx.fillStyle = 'rgba(230,240,220,0.55)';
    for (let i = 0; i < 12; i++) { const a = this.sc.t * (0.8 + (i % 3) * 0.2) + i * 0.52, bx = x + Math.cos(a) * R * 0.35, by = y + R * 0.3 + Math.sin(a * 1.3) * R * 0.15; ctx.beginPath(); ctx.ellipse(bx, by, 3, 1.1, Math.cos(a) > 0 ? 0.3 : -0.3, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  _drawSonar(ctx, G) {
    const E = this.eff(); if (E.sonar < 1) return;
    const sc = this.sc, t = sc.t, ox = G.bowX + G.boatLen * 0.42, oy = G.waterY + 22 * G.k, len = G.floorY - oy, col = E.sonar >= 2 ? '95,224,176' : '168,224,227';
    ctx.save();
    // the cone under the hull with a ping that travels down it
    const half = 0.42 + E.sonar * 0.06;
    ctx.fillStyle = `rgba(${col},0.05)`; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox - Math.tan(half) * len, G.floorY); ctx.lineTo(ox + Math.tan(half) * len, G.floorY); ctx.closePath(); ctx.fill();
    const u = (t * 0.55) % 1, pr = u * len;
    ctx.strokeStyle = `rgba(${col},${(0.35 * (1 - u)).toFixed(3)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox, oy, pr, Math.PI / 2 - half, Math.PI / 2 + half); ctx.stroke();
    // schools still out of sight: a chip at the left edge with the distance
    const ahead = this.signs.filter(s => s.x < -20).sort((a, b) => b.x - a.x)[0];
    if (ahead && this.running) {
      const m = Math.max(10, Math.round(-ahead.x / Math.max(1, G.W) * 400)), y = G.waterY + 40 * G.k;
      ctx.fillStyle = `rgba(${col},0.85)`;
      for (let i = 0; i < 7; i++) { const a = t * 2 + i; ctx.beginPath(); ctx.arc(14 + Math.cos(a) * 6 + i * 2, y + 16 + Math.sin(a * 1.4) * 5, 1.8, 0, Math.PI * 2); ctx.fill(); }
      sc._text(ctx, `声呐：${ahead.kind === 'birds' ? '鱼群' : '漂流物'} ${m} 米`, 12, y, 12, `rgb(${col})`, 'left', true, '700');
    }
    // blips on the fish chasing the lures; bait balls under the birds
    ctx.fillStyle = `rgba(${col},0.8)`;
    for (const s of this.signs) if (s.kind === 'birds' && s.x > -10 && s.x < G.W + 10) { for (let i = 0; i < 5; i++) { ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 6 + i); ctx.fillRect(s.x - 20 + i * 9, G.waterY + 30 * G.k + Math.sin(t * 3 + i) * 4, 3, 3); } }
    ctx.globalAlpha = 1;
    for (const r of this.rods) {
      const f = r.fish; if (!f || r.st !== 'chase' || r.t < 0) continue;
      const boss = typeof BossFight !== 'undefined' && BossFight.isBoss(f.def, f);
      ctx.strokeStyle = boss ? 'rgba(255,120,110,0.9)' : `rgba(${col},0.9)`; ctx.lineWidth = boss ? 2.4 : 1.4;
      ctx.beginPath(); ctx.arc(f.x, f.y, (boss ? 26 : 16) + Math.sin(t * 8) * 2, 0, Math.PI * 2); ctx.stroke();
      if (boss && E.shadow) sc._text(ctx, '巨物！', f.x, f.y - 34, 13, '#ff9a8a', 'center', true, '800');
    }
    // a 巨物's shadow cruising deep (彩色声呐+)
    const s = this.shadow;
    if (s && s.def) {
      const a = Math.min(1, s.t / 1.2, (s.dur - s.t) / 1.2), L = Math.max(90, Math.min(220, (s.def.size?.w || 120) * 1.4)) * G.vs;
      ctx.globalAlpha = 0.55 * Math.max(0, a);
      ctx.fillStyle = 'rgba(4,12,24,0.85)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, L * 0.5, L * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(s.x - L * 0.45, s.y); ctx.lineTo(s.x - L * 0.68, s.y - L * 0.16 + Math.sin(t * 5) * 4); ctx.lineTo(s.x - L * 0.64, s.y + L * 0.14 + Math.sin(t * 5) * 4); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(s.x - L * 0.05, s.y - L * 0.1); ctx.lineTo(s.x + L * 0.05, s.y - L * 0.24); ctx.lineTo(s.x + L * 0.12, s.y - L * 0.1); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = Math.max(0, a);
      ctx.strokeStyle = `rgba(255,120,110,${(0.5 + 0.4 * Math.sin(t * 6)).toFixed(3)})`; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.ellipse(s.x, s.y, L * 0.62, L * 0.24, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      // V4-Q: the label stays clear of the DOM HUD (start card / rod buttons): above it, or not at all
      const ly = Math.min(s.y - L * 0.3, TrollHud.topY() - 14);
      if (this.running && ly > G.waterY + 16) sc._text(ctx, `巨物影子 · ${s.def.name}`, Math.max(80, Math.min(G.W - 80, s.x)), ly, 13, '#ffb4a8', 'center', true, '800');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  _drawUnderRod(ctx, G, r, dt) {
    if (r.st === 'stow' || r === this.active) return;
    const sc = this.sc, lp = this.lurePos(r, G), ex = lp.x - (lp.y - G.waterY) * 0.9, ey = this.env.waveY(ex, sc.t);
    ctx.save();
    ctx.strokeStyle = 'rgba(235,245,250,0.4)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(lp.x, lp.y); ctx.stroke();
    if (r.fish && (r.st === 'strike' || r.st === 'hooked')) { ctx.restore(); sc._drawFishAt(ctx, r.fish, dt, G, r.fish._rot || 0); return; }
    this._drawLure(ctx, r, lp, G);
    ctx.restore();
    if (r.fish && r.st === 'chase' && r.t >= 0) sc._drawFishAt(ctx, r.fish, dt, G);
  }
  _drawLure(ctx, r, p, G) {
    const L = r.lure, k = G.vs, t = this.sc.t, wob = Math.sin(t * 9 + r.i) * 0.12;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(wob); ctx.scale(k, k);
    if (L.id === 'feather') {
      ctx.fillStyle = L.col2; ctx.beginPath(); ctx.ellipse(-4, 0, 4, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = L.col; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(-1, i * 0.8); ctx.quadraticCurveTo(7, i * 2.2 + Math.sin(t * 12 + i) * 1.5, 15, i * 3 + Math.sin(t * 10 + i) * 2); ctx.stroke(); }
    } else if (L.id === 'jig') {
      const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, L.col2); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, L.col);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(4, 0, 11, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(-2, -1.2, 9, 1);
      if (Math.sin(t * 7 + r.i) > 0.8) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(2, -1, 3, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.fillStyle = L.col2; ctx.beginPath(); ctx.ellipse(-3, 0, 6, 4.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1b2f5e'; ctx.beginPath(); ctx.arc(-6, -1, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = L.col; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(2, i * 1.1); ctx.quadraticCurveTo(10, i * 2.4 + Math.sin(t * 11 + i) * 1.5, 19, i * 3.2 + Math.sin(t * 9 + i) * 2.5); ctx.stroke(); }
      // "smoke" bubble trail behind the big plug
      if (this.v > 0.2) { ctx.fillStyle = 'rgba(230,245,255,0.55)'; for (let i = 0; i < 5; i++) { const u = ((t * 2.2 + i / 5) % 1); ctx.globalAlpha = (1 - u) * 0.7; ctx.beginPath(); ctx.arc(22 + u * 40, Math.sin(i * 3 + t) * 3 - u * 4, 1.2 + u * 1.6, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
    }
    ctx.restore();
  }
  _drawHolderRod(ctx, G, r) {
    const sc = this.sc, R = this.rodTip(r, G), lk = this.env.light, { butt, a, len } = R;
    let tip = R.tip;
    if (r.st === 'strike') { tip = { x: tip.x + (Math.random() - 0.5) * 3, y: tip.y + (Math.random() - 0.5) * 3 }; }
    const ctrl = { x: butt.x + Math.cos(a) * len * 0.55, y: butt.y + Math.sin(a) * len * 0.55 };
    ctx.save(); ctx.lineCap = 'round';
    const dark = _envCss(_envMul('#2a2622', 0.5 + 0.5 * lk)), blank = _envCss(_envMul(['#c79a5a', '#d8d2c2', '#5f8fbf'][r.i], 0.5 + 0.5 * lk));
    const pts = [];
    for (let i = 0; i <= 8; i++) { const u = i / 8, v = 1 - u; pts.push({ x: v * v * butt.x + 2 * v * u * ctrl.x + u * u * tip.x, y: v * v * butt.y + 2 * v * u * ctrl.y + u * u * tip.y }); }
    for (let i = 0; i < 8; i++) { ctx.strokeStyle = i < 2 ? dark : blank; ctx.lineWidth = (4.2 - i * 0.4) * G.k; ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i + 1].x, pts[i + 1].y); ctx.stroke(); }
    // reel (spins while line peels off)
    const rp = pts[1];
    ctx.fillStyle = _envCss(_envMul('#b8c2c8', 0.5 + 0.5 * lk)); ctx.beginPath(); ctx.arc(rp.x + 2, rp.y + 4, 4 * G.k, 0, Math.PI * 2); ctx.fill();
    if (r.st === 'strike') { const ra = sc.t * 40; ctx.strokeStyle = '#5a6670'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(rp.x + 2, rp.y + 4); ctx.lineTo(rp.x + 2 + Math.cos(ra) * 4 * G.k, rp.y + 4 + Math.sin(ra) * 4 * G.k); ctx.stroke(); }
    // line above the water: tip → entry point
    if (r.st !== 'stow') {
      const lp = this.lurePos(r, G), ex = lp.x - (lp.y - G.waterY) * 0.9, ey = this.env.waveY(ex, sc.t);
      const taut = r.st === 'strike' || r.st === 'hooked' ? 1 : r.st === 'reset' ? 0.3 : 0.7;
      const sag = (1 - taut) * Math.abs(ex - tip.x) * 0.12 + 4;
      ctx.strokeStyle = r.st === 'strike' ? 'rgba(255,240,200,0.95)' : 'rgba(240,248,252,0.7)'; ctx.lineWidth = r.st === 'strike' ? 1.3 : 0.9;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.quadraticCurveTo((tip.x + ex) / 2, Math.max(tip.y, ey - 10) + sag * 0.6 - (ey - tip.y) * 0.1, ex, ey); ctx.stroke();
    }
    ctx.restore();
  }
  /** Small numbered tags on the rods; a pulsing alarm with the hook-window ring on a strike. */
  _drawRodBadges(ctx, G) {
    const sc = this.sc;
    for (const r of this.rods) {
      if (r.st === 'stow' || r === this.active) continue;
      const tip = this.rodTip(r, G).tip, alarm = r.st === 'strike', wait = r.st === 'hooked';
      const rad = alarm ? 15 : 10, x = tip.x + (alarm ? 6 : 2) + (r.i - 1) * (alarm ? 22 : 8), y = tip.y - (alarm ? 22 : 15) - (2 - r.i) * (alarm ? 10 : 0); // spread: the tips sit close together
      if (!alarm && !wait && sc.state !== 'idle') continue;
      ctx.save();
      const pulse = alarm ? 1 + 0.12 * Math.sin(sc.t * 18) : 1;
      ctx.translate(x, y); ctx.scale(pulse, pulse);
      ctx.fillStyle = alarm ? 'rgba(255,138,107,0.95)' : wait ? 'rgba(255,184,107,0.9)' : 'rgba(10,28,44,0.7)';
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      if (alarm) {
        const left = Math.max(0, 1 - r.t / (r.win || 1));
        ctx.strokeStyle = '#fff4dc'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, rad + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
      }
      sc._text(ctx, alarm ? '!' : String(r.i + 1), 0, 0.5, alarm ? 18 : 12, alarm ? '#071624' : '#eaf6f7', 'center', false, '800');
      ctx.restore();
      if (alarm && G.W >= 640 && r === this.rods.find(o => o.st === 'strike')) sc._text(ctx, `按 ${r.i + 1} 或点竿 · 抢竿！`, x + rad + 12, y, 13, '#ffe3a3', 'left', true, '700');
    }
  }

  _drawSignsUnder(ctx, G) {
    const t = this.sc.t, lk = 0.4 + 0.6 * this.env.light;
    for (const s of this.signs) {
      if (s.x < -200 || s.x > G.W + 200) continue;
      ctx.save();
      if (s.kind === 'birds') {
        // a bait ball boiling just under the surface
        ctx.fillStyle = `rgba(${Math.round(200 * lk)},${Math.round(225 * lk)},${Math.round(240 * lk)},0.7)`;
        const cy = G.waterY + 34 * G.k;
        for (const b of s.bait) {
          const a = b.a + t * 2.4 * b.d, x = s.x + Math.cos(a) * b.r * G.k * 1.4, y = cy + Math.sin(a) * b.r * G.k * 0.55;
          ctx.beginPath(); ctx.ellipse(x, y, 3.2 * G.k, 1.2 * G.k, Math.cos(a) > 0 ? 0.3 : -0.3, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // shade under the floating thing, with a few fish hanging in it
        if (!s._shade) { const g = ctx.createRadialGradient(0, 10, 4, 0, 30, s.w); g.addColorStop(0, 'rgba(4,20,40,0.32)'); g.addColorStop(1, 'rgba(4,20,40,0)'); s._shade = g; }
        ctx.translate(s.x, G.waterY); ctx.fillStyle = s._shade; ctx.fillRect(-s.w, 0, s.w * 2, s.w); ctx.translate(-s.x, -G.waterY);
        if (s.sub === 'weed') {
          ctx.strokeStyle = `rgba(${Math.round(150 * lk)},${Math.round(120 * lk)},40,0.7)`; ctx.lineWidth = 2 * G.k; ctx.lineCap = 'round';
          ctx.beginPath();
          for (let i = 0; i < 6; i++) { const x = s.x - s.w * 0.4 + i * s.w * 0.16; ctx.moveTo(x, G.waterY + 4); ctx.quadraticCurveTo(x + Math.sin(t * 1.3 + i) * 6, G.waterY + 16 * G.k, x + Math.sin(t + i) * 4, G.waterY + (22 + (i % 3) * 8) * G.k); }
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(${Math.round(30 * lk)},${Math.round(60 * lk)},${Math.round(80 * lk)},0.55)`;
        for (let i = 0; i < 3; i++) { const x = s.x + Math.sin(t * 0.7 + i * 2.1) * s.w * 0.4, y = G.waterY + (30 + i * 12) * G.k; ctx.beginPath(); ctx.ellipse(x, y, 9 * G.k, 3 * G.k, 0, 0, Math.PI * 2); ctx.moveTo(x + 9 * G.k, y); ctx.lineTo(x + 14 * G.k, y - 3 * G.k); ctx.lineTo(x + 14 * G.k, y + 3 * G.k); ctx.fill(); }
      }
      ctx.restore();
    }
  }
  _drawSignsSurface(ctx, G) {
    const sc = this.sc, t = sc.t, lk = 0.45 + 0.55 * this.env.light;
    for (const s of this.signs) {
      if (s.x < -220 || s.x > G.W + 220) continue;
      ctx.save();
      if (s.kind === 'birds') {
        ctx.strokeStyle = `rgba(${Math.round(250 * lk)},${Math.round(250 * lk)},${Math.round(250 * lk)},0.95)`; ctx.lineWidth = 1.7 * G.k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const sh = `rgba(${Math.round(40 * lk)},${Math.round(50 * lk)},${Math.round(60 * lk)},0.9)`;
        ctx.beginPath();
        const wings = [];
        for (const b of s.birds) {
          let x = s.x + Math.cos(t * b.sp + b.ph) * b.r, y = G.waterY - b.h + Math.sin(t * b.sp * 2 + b.ph) * 6, sc2 = G.k;
          if (b.dive >= 0) { const u = b.dive; if (u < 0.34) y += (G.waterY - y) * (u / 0.34); else if (u < 0.5) y = G.waterY + 2; else y = G.waterY - (u - 0.5) / 0.7 * b.h; }
          const f = b.dive >= 0 && b.dive < 0.5 ? -0.9 : Math.sin(t * 9 + b.ph);
          ctx.moveTo(x - 8 * sc2, y - f * 4 * sc2); ctx.quadraticCurveTo(x - 4 * sc2, y - 3 * sc2 - f * 2 * sc2, x, y); ctx.quadraticCurveTo(x + 4 * sc2, y - 3 * sc2 - f * 2 * sc2, x + 8 * sc2, y - f * 4 * sc2);
          wings.push([x, y, sc2]);
        }
        ctx.stroke();
        ctx.fillStyle = sh; for (const [x, y, k2] of wings) { ctx.beginPath(); ctx.arc(x, y + 0.5, 1.4 * k2, 0, Math.PI * 2); ctx.fill(); }
      } else if (s.sub === 'weed') {
        const y = this.env.waveY(s.x, t);
        ctx.fillStyle = _envCss(_envMul('#b08a2e', lk)); ctx.strokeStyle = _envCss(_envMul('#7a5c1c', lk)); ctx.lineWidth = 1;
        for (let i = 0; i < 7; i++) { const x = s.x - s.w * 0.45 + i * s.w * 0.15, yy = y - 1 + Math.sin(i * 2.3) * 2; ctx.beginPath(); ctx.ellipse(x, yy, s.w * 0.11, 3.5 * G.k, Math.sin(i) * 0.4, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = _envCss(_envMul('#e0b84a', lk));
        for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(s.x - s.w * 0.4 + i * s.w * 0.1, y - 3 + Math.sin(i * 1.7) * 2, 1.6 * G.k, 0, Math.PI * 2); ctx.fill(); }
      } else {
        const y = this.env.waveY(s.x, t), tilt = Math.sin(t * 0.9 + s.ph) * 0.04;
        ctx.translate(s.x, y); ctx.rotate(tilt);
        ctx.fillStyle = _envCss(_envMul('#7a5434', lk)); ctx.beginPath(); ctx.ellipse(0, 1, s.w / 2, 5 * G.k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = _envCss(_envMul('#9a6e48', lk)); ctx.beginPath(); ctx.ellipse(s.w / 2 - 2, 1, 3 * G.k, 4.5 * G.k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = _envCss(_envMul('#e8e0d0', lk)); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-s.w * 0.3 + i * s.w * 0.15, -2, 1.3, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
      if (s.x > 0 && s.x < G.W) { // a small label so players learn what it means
        ctx.save(); ctx.globalAlpha = Math.min(1, s.t / 0.6) * 0.9;
        sc._text(ctx, _TR_SIGN_NAME[s.sub], s.x, G.waterY - (s.kind === 'birds' ? 130 : 26) * G.k, 12, '#fff4dc', 'center', true, '700');
        ctx.restore();
      }
    }
  }
  _drawBubbles(ctx) {
    if (!this.bubbles.length) return;
    ctx.save(); ctx.fillStyle = 'rgba(230,245,255,0.6)';
    for (const b of this.bubbles) { ctx.globalAlpha = Math.min(1, b.life) * 0.7; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  _drawWake(ctx, G) {
    const sc = this.sc, t = sc.t, v = this.v; if (v < 0.03) return;
    ctx.save();
    const len = (100 + 300 * v) * G.k, x0 = G.sternX - 4;
    ctx.fillStyle = `rgba(245,252,255,${0.35 + 0.25 * Math.min(1, v)})`;
    for (let i = 0; i < 14; i++) {
      const u = i / 14, x = x0 + u * len + Math.sin(t * 3 + i * 1.7) * 4, y = this.env.waveY(x, t) - 1;
      ctx.globalAlpha = (1 - u) * (0.5 + 0.4 * Math.min(1, v));
      ctx.beginPath(); ctx.ellipse(x, y, (8 + 16 * u) * G.k, (2 + 1.6 * (1 - u)) * G.k, 0, 0, Math.PI * 2); ctx.fill();
    }
    // bow wave
    const bx = G.bowX + G.boatLen * 0.08, by = this.env.waveY(bx, t);
    ctx.globalAlpha = 0.5 * Math.min(1, v);
    ctx.beginPath(); ctx.ellipse(bx, by - 2, (10 + 12 * v) * G.k, (3 + 3 * v) * G.k, 0, 0, Math.PI * 2); ctx.fill();
    if (v > 0.8 && Math.random() < 0.3) sc._splash(bx - 4, by, 1, 0.4 + v * 0.2);
    ctx.restore();
  }
  _drawBoat(ctx, G) {
    if (typeof BoatArt !== 'undefined' && typeof Boat !== 'undefined') { // V4-A: paint + upgrades
      const B = Boat.ensure(this.gs);
      BoatArt.draw(ctx, { x0: G.bowX, top: G.deckY, Lb: G.boatLen, k: G.k, lk: this.env.light, night: this.env.tod === 'night', evening: this.env.tod === 'evening', t: this.sc.t, v: this.v, waterY: this.env.L.waterY, paint: Boat.paint(this.gs), flag: Boat.flag?.(this.gs), lv: B ? B.lv : {} }); // V4-I flag
      return;
    }
    const k = G.k, x0 = G.bowX, x1 = G.sternX, Lb = G.boatLen, top = G.deckY, wl = top + 15 * k, keel = top + 33 * k, lk = this.env.light;
    const C = (h, m = 0.42) => _envCss(_envMul(h, m + (1 - m) * lk));
    ctx.save();
    // hull
    const hull = () => { ctx.beginPath(); ctx.moveTo(x0, top - 9 * k); ctx.quadraticCurveTo(x0 + Lb * 0.06, keel - 2 * k, x0 + Lb * 0.24, keel); ctx.lineTo(x1 - Lb * 0.03, keel - 2 * k); ctx.lineTo(x1 + 2 * k, top + 2 * k); ctx.lineTo(x1, top - 2 * k); ctx.lineTo(x0 + Lb * 0.1, top - 4 * k); ctx.closePath(); };
    hull(); ctx.fillStyle = C('#f4f6f2'); ctx.fill();
    ctx.save(); hull(); ctx.clip();
    ctx.fillStyle = C('#2f6fa8'); ctx.fillRect(x0 - 4, top - 2 * k, Lb + 10, 10 * k); // 小鲸号's blue gunwale band
    ctx.fillStyle = C('#c0563f'); ctx.fillRect(x0 - 4, wl - 2 * k, Lb + 10, 3.5 * k);  // boot stripe
    ctx.fillStyle = C('#1d4e6e'); ctx.fillRect(x0 - 4, wl + 1.5 * k, Lb + 10, keel - wl);
    ctx.fillStyle = 'rgba(30,90,150,0.42)'; ctx.fillRect(x0 - 4, this.env.L.waterY + 2, Lb + 10, 60 * k); // seen through the water
    ctx.restore();
    ctx.strokeStyle = C('#4a5a66'); ctx.lineWidth = 1.2; hull(); ctx.stroke();
    // name on the bow
    if (Lb > 150) { ctx.font = `700 ${Math.round(10 * k + 2)}px ${_FISH_UI_FONT}`; ctx.fillStyle = C('#fff4dc'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('小鲸号', x0 + Lb * 0.3, top + 3.4 * k); }
    // cabin with a slanted windscreen toward the bow
    const cx0 = x0 + Lb * 0.16, cx1 = x0 + Lb * 0.5, ch = 38 * k;
    ctx.fillStyle = C('#eef2ee'); ctx.beginPath(); ctx.moveTo(cx0 + 10 * k, top - 4 * k - ch); ctx.lineTo(cx1, top - 4 * k - ch); ctx.lineTo(cx1, top - 4 * k); ctx.lineTo(cx0, top - 4 * k); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C('#4a5a66'); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = C('#2f6fa8'); ctx.fillRect(cx0 + 6 * k, top - 8 * k - ch, cx1 - cx0 - 2 * k, 5 * k); // roof
    ctx.fillStyle = this.env.tod === 'night' ? 'rgba(255,214,140,0.9)' : C('#9fd4ea', 0.3);
    const ww = (cx1 - cx0 - 22 * k) / 3;
    for (let i = 0; i < 3; i++) { const wx = cx0 + 12 * k + i * (ww + 4 * k); ctx.beginPath(); ctx.moveTo(wx + (i === 0 ? 5 * k : 0), top - 30 * k); ctx.lineTo(wx + ww, top - 30 * k); ctx.lineTo(wx + ww, top - 18 * k); ctx.lineTo(wx, top - 18 * k); ctx.closePath(); ctx.fill(); }
    // mast, radar and a fluttering pennant
    const mx = cx0 + (cx1 - cx0) * 0.6, my = top - 8 * k - ch;
    ctx.strokeStyle = C('#5a6670'); ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx, my - 34 * k); ctx.stroke();
    ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(mx - 9 * k, my - 18 * k); ctx.lineTo(mx + 9 * k, my - 18 * k); ctx.stroke();
    const fl = Math.sin(this.sc.t * 8) * 2 * k, fx = mx, fy = my - 34 * k;
    ctx.fillStyle = C('#ff8a6b'); ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + 8 * k, fy + 1 + fl, fx + (16 + this.v * 4) * k, fy + 3 * k + fl); ctx.lineTo(fx, fy + 8 * k); ctx.closePath(); ctx.fill();
    // rod holders on the stern gunwale
    ctx.fillStyle = C('#3a3a3a');
    for (let i = 0; i < 3; i++) { const hx = x1 - 7 * k - i * 12 * k; ctx.fillRect(hx - 2 * k, top - 6 * k, 4 * k, 8 * k); }
    // night: a mast light
    if (this.env.tod === 'night' || this.env.tod === 'evening') {
      const g = ctx.createRadialGradient(mx, my - 36 * k, 0, mx, my - 36 * k, 30 * k); g.addColorStop(0, 'rgba(255,214,140,0.6)'); g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g; ctx.fillRect(mx - 30 * k, my - 66 * k, 60 * k, 60 * k);
    }
    ctx.restore();
  }
  _drawCat(ctx, G) {
    if (typeof Cat === 'undefined') return;
    const sc = this.sc, st = sc.state, t = sc.t;
    if (st === 'reveal' || st === 'bossshow') return;
    if (st === 'lost') this._sadUntil = t + 2;
    const cs = G.catSpot, y = G.deckY - 5 * G.k, scl = 0.92 * G.k * (Cat.GAME_K || 1); // V4-R: 1.4× cat on 小鲸号
    const strike = this.rods.some(r => r.st === 'strike');
    let o;
    if (st === 'land') o = { pose: 'hop', expr: 'happy' };
    else if (st === 'fight') {
      const tip = sc._rodTip(G, sc.rodBend, sc.rodSwing), u = 0.1;
      o = { pose: 'fish', expr: 'serious', grip: { x: G.butt.x + (tip.x - G.butt.x) * u, y: G.butt.y + (tip.y - G.butt.y) * u }, tension: sc.fight ? Math.min(1, 0.35 + sc.fight.T * 0.65) : 0.6 };
    } else if (this._sadUntil > t) o = { pose: 'sit', expr: 'sad' };
    else if (strike) o = { pose: 'hop', expr: 'surprise' };
    else if (this.signs.some(s => s.x > 0 && s.x < G.W)) o = { pose: 'sit', expr: 'happy' };
    else if (!this.running && (this.gs.stamina ?? 100) < (this.gs.maxStamina || 100) * 0.3) o = { pose: 'yawn', expr: 'sleepy' };
    else o = { pose: 'sit', mood: 'neutral' };
    Cat.draw(ctx, cs.x, y, { ...o, t, scale: scl, facing: 1, light: Math.max(0.45, this.env.light ?? 1), outfit: typeof Wardrobe !== 'undefined' ? Wardrobe.look('troll', sc) : null }); // V4-D: outfit
  }

  /* ---------- hint pill text ---------- */
  hint() {
    const strike = this.rods.find(r => r.st === 'strike');
    if (strike) return this.rods.filter(r => r.st === 'strike').length > 1 ? '双响！先抢一根，另一根等着！' : `${strike.i + 1} 号竿响了！快抢竿！`;
    if (!this.running) return (this.gs.stamina ?? 100) <= 0 ? '体力耗尽了，回去休息吧' : '点「开始拖钓」出航';
    if (this.fuel <= 0) return '油用完了，收竿返航…';
    if (this.rods.some(r => r.st === 'chase' && r.t > 0)) return '有鱼在追假饵……';
    if (this.shadow && !this.shadow.taken) return `声呐上有${this.shadow.def.name}的影子——让假饵从它头上过！`; // V4-A
    const G = this.geo();
    if (this.rods.some(r => r.st === 'set' && this.signAt(this.lurePos(r, G).x, G))) return '鸟山/漂流物就在假饵上面，留意！';
    if (this.fuel < 0.2) return '油快用完了，抓紧最后的机会';
    const R = this.route();
    return `${R && R.id !== 'offshore' ? R.name + ' · ' : ''}拖钓中 · 船速「${TROLL_SPEEDS[this.speed].name}」· 等竿子响`;
  }
  btn(i) { return document.querySelector(`#troll-hud .tr-rod[data-a="rod${i}"]`); }
  say(who, text, el, ms = 4500) { if (typeof Story !== 'undefined' && Story.say && !Story.active?.()) Story.say({ who, text, el: el && el.offsetParent ? el : null, ms }); }

  /* ---------- save data / unlock ---------- */
  static ensure(gs) {
    if (!gs) return { tips: {} };
    const d = gs.trolling && typeof gs.trolling === 'object' ? gs.trolling : (gs.trolling = {});
    d.runs = Number(d.runs) || 0; d.catches = Number(d.catches) || 0;
    if (!d.best || typeof d.best !== 'object') d.best = {};
    if (!d.tips || typeof d.tips !== 'object') d.tips = {};
    return d;
  }
  /** Score route is FISHING_ZONES.unlockScore; the boat route: 开放海洋 unlocked + 小鲸号 repaired. */
  static checkUnlock(gs, quiet) {
    if (!gs || !Array.isArray(gs.unlockedZones) || gs.unlockedZones.includes(TROLL_ZONE)) return false;
    const boat = typeof Chapter3 !== 'undefined' && Chapter3.done && Chapter3.done();
    if (!(gs.unlockedZones.includes('ocean') && boat)) return false;
    gs.unlockedZones.push(TROLL_ZONE);
    if (!quiet) { Game.notify('🌊 解锁新区域：远洋渔场！小鲸号可以去远洋拖钓了', 'achievement'); AudioManager.sfxAchievement?.(); }
    return true;
  }
  /** null, or why trolling can't run today (V3-G typhoon). */
  static closed() { try { return typeof GameEvents !== 'undefined' && GameEvents.zoneClosed ? GameEvents.zoneClosed(TROLL_ZONE) : null; } catch (e) { return null; } }
  static lockedTap() {
    const z = FISHING_ZONES.find(x => x.id === TROLL_ZONE), gs = Game.state;
    Game.notify(`${z.name}：探索分达到 ${z.unlockScore}（现在 ${gs.score}），或者解锁「开放海洋」并修好小鲸号`, 'warning');
  }
}

/* ==========================================================================
   DOM HUD (#troll-hud, created on first use inside #viewport): start card, fuel, speed, rod buttons
   ========================================================================== */
const TrollHud = {
  el: null, _c: {},
  build() {
    if (this.el) return this.el;
    const vp = document.getElementById('viewport'); if (!vp) return null;
    const el = this.el = document.createElement('div');
    el.id = 'troll-hud'; el.className = 'troll-hud hidden';
    const ic = (n, s) => (typeof icon === 'function' ? icon(n, s) : '');
    el.innerHTML = `
      <div class="tr-start hidden" role="group" aria-label="远洋拖钓">
        <div class="tr-start-t">${ic('boat', 20)}<span class="tr-start-name">远洋拖钓</span></div>
        <div class="tr-start-sub">油费 <b>${TROLL_COST.coins}</b> 金币 · 体力 <b>${TROLL_COST.stamina}</b> · 航程约 ${TROLL_COST.fuelSec} 秒</div>
        <div class="tr-voy" role="group" aria-label="小鲸号"><button class="tr-voy-b tr-chart" data-a="chart" aria-label="远航海图：换航线">${ic('dock', 16)}<span>航线</span></button><button class="tr-voy-b tr-dock" data-a="dock" aria-label="小鲸号船坞：升级">${ic('boat', 16)}<span>船坞</span></button></div>
        <button class="btn btn-primary tr-go" data-a="go" aria-label="开始拖钓（Enter）">${ic('fishing', 18)}开始拖钓<kbd>Enter</kbd></button>
        <div class="tr-last"></div>
      </div>
      <div class="tr-ctrl hidden">
        <div class="tr-fuel" role="meter" aria-label="油量" aria-valuemin="0" aria-valuemax="100"><span class="tr-fuel-l">油量</span><div class="tr-fuel-track"><div class="tr-fuel-fill"></div></div><span class="tr-hold hidden" aria-label="冷藏舱"></span></div>
        <div class="tr-speed" role="group" aria-label="船速（↑↓）">
          ${TROLL_SPEEDS.map((s, i) => `<button class="tr-sp" data-a="sp${i}" aria-label="船速：${s.name}（${s.kn} 节）">${s.name}</button>`).join('')}
        </div>
      </div>
      <div class="tr-rods hidden" role="group" aria-label="抢竿">
        ${TROLL_LURES.map((l, i) => `<button class="tr-rod" data-a="rod${i}" aria-label="${i + 1} 号竿：${l.name}（按 ${i + 1} 抢竿）"><i style="background:${l.col}"></i><b>${i + 1}</b><span>${l.short}</span><kbd>${i + 1}</kbd></button>`).join('')}
      </div>`;
    vp.appendChild(el);
    const act = (a, e) => {
      const sc = Game.fishing, T = sc && sc._troll; if (!T || !sc._isLive()) return;
      if (a === 'go') T.startRun();
      else if (a === 'chart' || a === 'dock') { if (typeof VoyageUI !== 'undefined') VoyageUI.open(a); } // V4-A
      else if (a.startsWith('sp')) T.setSpeed(Number(a.slice(2)));
      else if (a.startsWith('rod')) {
        const ok = T.grabIdx(Number(a.slice(3)));
        if (ok && e && e.type === 'pointerdown') { sc.pointerDown = true; T._btnHold = true; } // keep holding = reeling
        else if (!ok && T.rods[Number(a.slice(3))].st === 'set') AudioManager.sfxButton?.();
      }
    };
    el.querySelectorAll('[data-a]').forEach(b => {
      b.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); e.stopPropagation(); b._pd = performance.now(); act(b.dataset.a, e); });
      b.addEventListener('click', e => { e.preventDefault(); if (performance.now() - (b._pd || 0) > 600) act(b.dataset.a, e); });
      b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    });
    const up = () => { const sc = Game.fishing, T = sc && sc._troll; if (T && T._btnHold) { T._btnHold = false; sc.pointerDown = false; } };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return el;
  },
  hide() { if (this.el && !this.el.classList.contains('hidden')) this.el.classList.add('hidden'); this._c = {}; },
  /** V4-Q: canvas-space top of the visible HUD blocks (start card, rod buttons); re-measured at most every 0.4 s. */
  topY() {
    const now = performance.now();
    if (this._top && now - this._top.at < 400) return this._top.y;
    let y = Infinity;
    const cv = typeof Game !== 'undefined' && Game.canvas;
    if (this.el && cv && !this.el.classList.contains('hidden')) {
      const off = cv.getBoundingClientRect().top;
      for (const b of this.el.querySelectorAll('.tr-start, .tr-rods')) if (!b.classList.contains('hidden')) { const r = b.getBoundingClientRect(); if (r.height) y = Math.min(y, r.top - off); }
    }
    this._top = { at: now, y };
    return y;
  },
  _set(key, v, fn) { if (this._c[key] !== v) { this._c[key] = v; fn(v); } },
  sync(T) {
    const el = this.build(); if (!el) return;
    const sc = T.sc, st = sc.state;
    const show = typeof Game !== 'undefined' && Game.scene === 'fishing' && (st === 'idle' || st === 'lost');
    this._set('show', show, v => el.classList.toggle('hidden', !v));
    if (!show) return;
    const live = T.running || T.rods.some(r => r.st !== 'stow');
    this._set('live', live, v => { el.querySelector('.tr-start').classList.toggle('hidden', v); el.querySelector('.tr-ctrl').classList.toggle('hidden', !v); el.querySelector('.tr-rods').classList.toggle('hidden', !v); });
    if (!live) {
      // V4-A: the start card reads the route and its costs
      const R = T.route(), C = T.cost();
      this._set('route', R ? `${R.id}|${C.coins}|${C.stamina}|${C.fuelSec}` : 'none', () => {
        el.querySelector('.tr-start-name').textContent = R && R.id !== 'offshore' ? `远航 · ${R.name}` : '远洋拖钓';
        el.querySelector('.tr-start-sub').innerHTML = `油费 <b>${C.coins}</b> 金币 · 体力 <b>${C.stamina}</b> · 航程约 ${C.fuelSec} 秒`;
        el.querySelector('.tr-chart span').textContent = R ? `航线 · ${R.name}` : '航线';
        el.querySelector('.tr-start').dataset.route = R ? R.id : 'offshore';
      });
      this._set('voy', typeof VoyageUI !== 'undefined', v => el.querySelector('.tr-voy').classList.toggle('hidden', !v));
      const closed = Trolling.closed();
      this._set('closed', !!closed, v => { const b = el.querySelector('.tr-go'); b.classList.toggle('tr-closed', v); b.setAttribute('aria-disabled', v ? 'true' : 'false'); });
      const L = T.last, txt = closed ? closed : L ? (L.n ? `上一趟：${L.n} 条 · ${[...new Set(L.names)].join('、')}${L.bonus || L.hold ? ` · 加价 +${(L.bonus || 0) + (L.hold || 0)}` : ''}` : `上一趟：空军${L.strikes ? `（响竿 ${L.strikes} 次）` : ''}`) : '鸟山和漂流物下面鱼最多 · 船速决定来什么鱼';
      this._set('last', txt, v => { el.querySelector('.tr-last').textContent = v; });
      return;
    }
    const pct = Math.round(T.fuel * 100);
    this._set('fuel', pct, v => { el.querySelector('.tr-fuel-fill').style.width = v + '%'; el.querySelector('.tr-fuel').setAttribute('aria-valuenow', v); el.querySelector('.tr-fuel').classList.toggle('low', v < 20); });
    this._set('speed', T.speed, v => el.querySelectorAll('.tr-sp').forEach((b, i) => { b.classList.toggle('on', i === v); b.setAttribute('aria-pressed', i === v ? 'true' : 'false'); }));
    const cap = T.eff().hold; // V4-A 冷藏舱 x/y
    this._set('hold', cap ? `${T.hold.length}/${cap}` : '', v => { const h = el.querySelector('.tr-hold'); h.classList.toggle('hidden', !v); h.textContent = v ? `冷藏 ${v}` : ''; });
    const rs = T.rods.map(r => r.st).join(',');
    this._set('rods', rs, () => el.querySelectorAll('.tr-rod').forEach((b, i) => { const s = T.rods[i].st; b.classList.toggle('strike', s === 'strike'); b.classList.toggle('busy', s === 'chase'); b.classList.toggle('off', s === 'stow' || s === 'reset'); }));
  },
};

/* ==========================================================================
   HOOKS: FishingScene routes to Trolling while the zone is 'offshore'
   ========================================================================== */
(() => {
  if (typeof GENE_ZONE_MAP !== 'undefined' && !GENE_ZONE_MAP[TROLL_ZONE]) GENE_ZONE_MAP[TROLL_ZONE] = 'ocean'; // open-ocean wild genomes
  const P = FishingScene.prototype;
  const orig = { update: P.update, render: P.render, press: P._press, geo: P._geo, hint: P._hintText, cancel: P._cancelAll, depth: P._depthM, bobber: P._drawBobber };
  P._trollMode = function () { const z = this.zone; return !!z && z.id === TROLL_ZONE; };
  P._ensureTroll = function () {
    const T = this._troll || (this._troll = new Trolling(this));
    if (this.env !== T.env) { this._baseEnv = this.env; this.env = T.env; }
    return T;
  };
  P._leaveTroll = function () {
    if (this._baseEnv && this.env !== this._baseEnv) { this.env = this._baseEnv; }
    if (this._troll && (this._troll.running || this._troll.rods.some(r => r.st !== 'stow'))) this._troll.abort();
    TrollHud.hide();
  };
  P.update = function (dt) {
    if (!this._trollMode()) return orig.update.call(this, dt);
    const T = this._ensureTroll();
    this.lastSpawn = this.t; // no ambient fish swim through the trolling view
    orig.update.call(this, dt);
    this.ambient.length = 0;
    T.update(dt);
  };
  P.render = function (dt) {
    if (!this._trollMode()) { if (this._troll && (this.env === this._troll.env || this._troll.running)) this._leaveTroll(); return orig.render.call(this, dt); }
    return this._ensureTroll().render(dt);
  };
  P._geo = function () { return this._trollMode() ? this._ensureTroll().geo() : orig.geo.call(this); };
  P._press = function (x, y) {
    if (!this._trollMode() || this.state !== 'idle') return orig.press.call(this, x, y);
    this._ensureTroll().press(x, y);
  };
  P._hintText = function () { return this._trollMode() && this.state === 'idle' && this._troll ? this._troll.hint() : orig.hint.call(this); };
  P._depthM = function (df) { return this._trollMode() ? 60 * (0.25 + 0.75 * df) : orig.depth.call(this, df); };
  P._drawBobber = function (ctx, b, s) { if (this._trollMode() || (b && b.troll)) return; return orig.bobber.call(this, ctx, b, s); }; // trolling lines have no float
  P._cancelAll = function () { const r = orig.cancel.apply(this, arguments); if (this._troll) this._troll.abort(); return r; };

  // keyboard: 1/2/3 grab (held = reeling, like Space), ↑↓ speed, Enter starts a run
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
  window.addEventListener('keydown', e => {
    const sc = typeof Game !== 'undefined' ? Game.fishing : null;
    if (!sc || !sc._isLive() || !sc._trollMode() || !sc._troll || typing() || (typeof UIManager !== 'undefined' && UIManager.active)) return;
    if (typeof VoyageUI !== 'undefined' && VoyageUI.isOpen()) return; // V4-A
    const T = sc._troll;
    if (sc.state !== 'idle') return;
    if (['1', '2', '3'].includes(e.key)) { e.preventDefault(); if (e.repeat) return; if (T.grabIdx(Number(e.key) - 1)) { sc.spaceDown = true; T._holdKey = e.code; } }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); T.setSpeed(T.speed + 1); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); T.setSpeed(T.speed - 1); }
    else if (e.key === 'Enter' && !T.running && !T.rods.some(r => r.st !== 'stow')) { e.preventDefault(); T.startRun(); }
  });
  window.addEventListener('keyup', e => { const sc = typeof Game !== 'undefined' ? Game.fishing : null, T = sc && sc._troll; if (T && T._holdKey === e.code) { T._holdKey = null; sc.spaceDown = false; } });

  // trolling catches: run log, personal bests, a bigger exploration-score reward. Wrapped now (inside
  // js/day.js's wrapper, which emits GameBus 'catch'), so listeners see info.troll.
  const origCommit = P._commitCatch;
  P._commitCatch = function (fish) {
    const info = origCommit.call(this, fish);
    try {
      if (typeof this._trollMode === 'function' && this._trollMode() && this._troll) {
        const T = this._troll, D = T.data();
        if (T.run) { T.run.catches.push(fish.type); if (typeof Voyage !== 'undefined') T.run.haul = (T.run.haul || 0) + Voyage.value(fish); } // V4-A haul
        D.catches = (D.catches || 0) + 1;
        if (!(D.best[fish.type] >= fish.weightKg)) D.best[fish.type] = fish.weightKg;
        const bonus = Math.round((SCORE_RARITY[fish.def.rarity] || 0) * 0.5);
        if (bonus > 0) Game._addScore(bonus);
        if (info) info.troll = true;
      }
    } catch (e) { console.warn('trolling catch', e); }
    return info;
  };

  // V4-A 冷藏舱: a fish kept while the basket is full goes into the hold (sold on arrival); the reveal card's
  // 「鱼篮已满」 button turns into 「放进冷藏舱」
  const origResolve = P._resolveReveal, origReveal = P._drawReveal;
  const holdCase = sc => {
    if (!sc._trollMode() || !sc._troll || !sc._troll.run) return false;
    const f = sc.hooked; return !!(f && !f.def.stackable && sc.gs.basket.length >= _FISHING_BASKET_CAP && sc._troll.holdSpace() > 0);
  };
  P._resolveReveal = function (keep) {
    if (keep && (this.state === 'reveal' || this.state === 'land') && holdCase(this)) {
      const f = this.hooked, T = this._troll;
      f.scene = 'basket'; f.age = 0; f.captured = false; f._rot = 0; delete f._st; delete f._prof;
      T.hold.push(f);
      Game.notify(`${f.def.name} 放进了冷藏舱（${T.hold.length}/${T.eff().hold}），到港直接卖`, 'success');
      AudioManager.sfxCoin?.();
      this.hooked = null; this.reveal = null; this.revealInfo = null; this.bobber = null;
      UIManager.updateHUD(); Game._requestAutosave?.();
      this._setState('idle');
      return;
    }
    return origResolve.apply(this, arguments);
  };
  P._drawReveal = function (ctx, G, dt) {
    if (!holdCase(this)) return origReveal.apply(this, arguments);
    const real = this.gs;
    this.gs = Object.create(real, { basket: { value: { length: 0 }, configurable: true } }); // draw the keep button enabled
    try { origReveal.apply(this, arguments); } finally { this.gs = real; }
    const b = this.reveal && this.reveal.buttons && this.reveal.buttons[0];
    if (b) { ctx.save(); ctx.fillStyle = '#7fd4ff'; this._rr(ctx, b.x, b.y, b.w, b.h, 14); ctx.fill(); this._text(ctx, '放进冷藏舱', b.x + b.w / 2, b.y + b.h / 2, 16, '#071624', 'center', false, '800'); ctx.restore(); }
  };

  const later = () => {
    // sea chart: the offshore pill says 拖钓 (no diving out here), locked tap explains both routes
    if (typeof UIManager !== 'undefined') {
      UIManager._ZONE_ART = UIManager._ZONE_ART || {};
      UIManager._ZONE_ART.offshore = `<path d="M-56 22 q14 -14 28 0 q14 14 28 0 q14 -14 28 0 q14 14 28 0" fill="none" stroke="#1f5f8a" stroke-width="3" stroke-linecap="round"/>
        <path d="M-46 38 q12 -10 24 0 q12 10 24 0 q12 -10 24 0" fill="none" stroke="#3f8fbf" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M-12 -6 C-10 -28 8 -34 16 -14 Z" fill="#5fa0d8" stroke="#6b4f3a" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M-30 6 C-20 -12 4 -18 22 -10 L36 -20 L31 -6 L40 0 L24 -2 C8 6 -14 12 -30 6 Z" fill="#3a6fa8" stroke="#6b4f3a" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M-30 6 L-48 2" stroke="#6b4f3a" stroke-width="2.2" stroke-linecap="round"/><circle cx="-24" cy="3" r="1.5" fill="#fff4dc"/>
        <path d="M10 -44 q4 -5 8 0 q4 -5 8 0 M28 -34 q3 -4 6 0 q3 -4 6 0 M-36 -30 q3 -4 6 0 q3 -4 6 0" fill="none" stroke="#6b4f3a" stroke-width="1.6" stroke-linecap="round"/>`;
      const origZones = UIManager._refreshZoneView;
      UIManager._refreshZoneView = function (gs, ...a) {
        try { Trolling.checkUnlock(gs); } catch (e) { console.warn('troll unlock', e); }
        const r = origZones.call(this, gs, ...a);
        try {
          const chart = document.querySelector('#zone-view .zone-chart'), mode = chart && chart.dataset.mode, fs = mode === 'port' ? 21 : 17;
          document.querySelectorAll(`#zone-view .zc-act-dive[data-zone="${TROLL_ZONE}"]`).forEach(g => g.remove());
          document.querySelectorAll(`#zone-view .zc-act-fish[data-zone="${TROLL_ZONE}"]`).forEach(g => {
            const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') || '');
            if (m) g.setAttribute('transform', `translate(${(Number(m[1]) + (fs * 3.7 + fs * 0.4) / 2).toFixed(1)} ${m[2]})`);
            const tx = g.querySelector('.zc-act-t'); if (tx) tx.textContent = '拖钓';
            g.setAttribute('aria-label', '在远洋渔场拖钓'); g.classList.add('zc-act-troll');
          });
          const lockG = document.querySelector(`#zone-view .chart-zone.zone-blob-locked[data-zone="${TROLL_ZONE}"]`);
          if (lockG) lockG.setAttribute('onclick', 'Trolling.lockedTap()');
          // first time it's open: the captain points at it
          const D = Trolling.ensure(gs), pill = document.querySelector(`#zone-view .zc-act-troll`);
          if (pill && !D.tips.chart && Game.scene === 'zones') {
            D.tips.chart = true;
            setTimeout(() => { const el = document.querySelector('#zone-view .zc-act-troll'); if (el && Game.scene === 'zones') Trolling.prototype.say('captain', '远洋渔场开放了！开小鲸号去拖钓——鬼头刀、金枪鱼、旗鱼都在那片深蓝里。', el, 6500); }, 500);
          }
        } catch (e) { console.warn('troll chart', e); }
        return r;
      };
    }
    // save / load gs.trolling without touching save.js
    if (typeof SaveSystem !== 'undefined') {
      const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
      SaveSystem.save = function (slotId, name, gs) {
        const ok = origSave.call(this, slotId, name, gs);
        if (!ok || !gs || !gs.trolling) return ok;
        try {
          const all = this.getAll(), d = all[slotId] && all[slotId].data;
          if (d) { d.trolling = JSON.parse(JSON.stringify(gs.trolling)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
        } catch (e) { console.warn('trolling save failed', e); return false; }
        return ok;
      };
      SaveSystem.migrate = function (data) {
        const tr = data && data.trolling && typeof data.trolling === 'object' ? data.trolling : null;
        const d = origMigrate.call(this, data);
        if (typeof Game !== 'undefined') Game._trPending = tr;
        return d;
      };
    }
    if (typeof Game !== 'undefined' && Game._p5InitState) {
      const origInit = Game._p5InitState;
      Game._p5InitState = function () {
        const r = origInit.apply(this, arguments);
        const gs = this.state, pend = this._trPending; this._trPending = null;
        if (gs) { if (pend) gs.trolling = JSON.parse(JSON.stringify(pend)); else delete gs.trolling; Trolling.ensure(gs); Trolling.checkUnlock(gs, true); }
        return r;
      };
    }
    if (typeof GameBus !== 'undefined') {
      GameBus.on('scene', s => {
        if (s !== 'fishing') { TrollHud.hide(); return; }
        const sc = Game.fishing, gs = Game.state;
        if (!sc || !sc._trollMode() || !gs) return;
        const D = Trolling.ensure(gs);
        if (!D.tips.intro) { D.tips.intro = true; setTimeout(() => { const T = sc._troll; if (T && Game.scene === 'fishing') T.say('captain', '这里就是远洋渔场！点「开始拖钓」，小鲸号会拖着三根竿慢慢开。要找鸟山——鸟往下扎的地方，下面全是鱼！', document.querySelector('#troll-hud .tr-go'), 7000); }, 900); }
      });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later); else later();
})();

/* ==========================================================================
   V4-Q 冷藏舱 survives the page closing: while a trip is on, its hold (and the trip's haul for the co-op's
   收购加价) is written next to the save as `trollHold`; on load the boat is back in port, so the captain sells it
   — the same settle as a normal arrival (js/voyage.js) — and says so. Hooks only (save.js untouched).
   ========================================================================== */
(() => {
  if (typeof SaveSystem === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  const liveTroll = () => { const sc = typeof Game !== 'undefined' && Game.fishing; return sc && sc._troll; };
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    const T = liveTroll();
    if (!ok || !gs || !T || T.gs !== gs || !T.run || !(T.hold && T.hold.length)) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) {
        const R = T.run;
        d.trollHold = { fish: T.hold.map(f => this.serializeFish(f)), run: { route: R.route || T.runRoute || 'offshore', haul: R.haul || 0, catches: (R.catches || []).slice(), strikes: R.strikes || 0, missed: R.missed || 0, lost: R.lost || 0 } };
        localStorage.setItem(this.KEY, JSON.stringify(all));
      }
    } catch (e) { console.warn('hold save failed', e); }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const h = data && data.trollHold && typeof data.trollHold === 'object' && Array.isArray(data.trollHold.fish) ? data.trollHold : null;
    const d = origMigrate.call(this, data);
    if (typeof Game !== 'undefined') Game._holdPending = h ? JSON.parse(JSON.stringify(h)) : null;
    return d;
  };
  const later = () => {
    if (typeof Game === 'undefined' || !Game._p5InitState) return;
    const origInit = Game._p5InitState;
    Game._p5InitState = function () {
      const r = origInit.apply(this, arguments);
      const pend = this._holdPending; this._holdPending = null;
      // settle after every other init hook has run (gs.boat is restored by an outer wrapper in js/boat.js)
      if (pend && this.state) { const gs = this.state; setTimeout(() => { if (Game.state === gs) Game._sellSavedHold(gs, pend); }, 0); }
      return r;
    };
    const origNew = Game.newGame;
    if (origNew) Game.newGame = function () { Game._holdPending = null; return origNew.apply(this, arguments); };
    Game._sellSavedHold = function (gs, pend) {
      let fish = [];
      try { fish = pend.fish.filter(f => f && FISH_TYPES[f.type]).map(f => this._reviveFish(SaveSystem._migrateFishGenes({ ...f }, false), 'basket')); } catch (e) { console.warn('hold revive', e); }
      if (!fish.length) return null;
      let S = null;
      try { if (typeof Voyage !== 'undefined') S = Voyage.settle({ hold: fish }, pend.run); } catch (e) { console.warn('hold settle', e); }
      if (!S) { let v = 0; for (const f of fish) { try { v += getSellPrice(f); } catch (e) { /* */ } } gs.coins += v; S = { hold: v, holdN: fish.length, bonus: 0 }; }
      const sold = { n: fish.length, coins: (S.hold || 0) + (S.bonus || 0), names: [...new Set(fish.map(f => f.def.name))] };
      this._autosave?.(); // written at once, so a reload can't sell it twice
      UIManager.updateHUD?.();
      setTimeout(() => { if (Game.state === gs) Game.notify(`小鲸号上次出海没靠港：冷藏舱的 ${sold.n} 条鱼（${sold.names.join('、')}）船长帮你卖了，+${sold.coins} 金币`, 'success'); }, 1200);
      return sold;
    };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later); else later();
})();
