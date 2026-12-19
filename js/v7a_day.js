'use strict';
// AquaWorld — V7-A 一天的节奏和体力：重算体力、海边拾取点（贝壳 / 漂流木 / 海玻璃 / 漂流瓶 / 珍珠）、零食与午睡、按钮上标体力
/* ==========================================================================
   V7-A — A DAY'S RHYTHM & STAMINA (docs/PLAN_V7.md §2 A). Hooks / wraps only, plus a few lines marked // V7-A in
   shared files (js/day.js exercise cost, js/scenes/tank_p7.js the free glass wipe, index.html, style.css).

   1. COSTS. Every stamina cost goes through ONE helper, V7Day.cost(kind, opt), so perks (V7-C skills) can wrap it:
        const base = V7Day.cost; V7Day.cost = function (kind, opt) { let c = base.call(this, kind, opt); …; return c; };
      kinds: 'cast' · 'land' (opt.size 0..1) · 'lost' · 'troll' (opt.base = the route's stamina) · 'dive' · 'blackout'
             · 'clean' · 'exercise'. Fishing kinds (cast / land / lost / troll) are multiplied by V7Day.drain() (time of day).
      The old call sites keep working: DIVE_COST.stamina / .blackoutStamina and AQ.CLEAN_COST are getters onto cost(),
      FishingScene#_spendStamina (fishing, ice fishing, trolling) asks cost() with the kind of the action that called it,
      Game.exercise (js/day.js) asks cost('exercise'). TIME_CONFIG[*].staminaDrain is set from V7_DRAIN.
   2. BEACHCOMBING (拾取点): a few glinting spots each morning — on the town beach (town map), in the harbor (quay,
      pier, lighthouse rocks) and one floating by the dock where you fish. Seeded by the save's seed + the game day
      (V6N.rng, like V6-N: reloading never re-rolls a spot or its loot). A pickup costs no stamina, takes 团子 a moment
      (a little crouch; +V7_COMB.minutes game minutes) and gives a material, sometimes a 漂流瓶 (a tip or a few coins)
      or a rare 珍珠. Driftwood still counts toward 小鲸号 while chapter 3's repair wants it.
   3. SNACKS & REST: cheap snacks in the shop (V7_SNACK_ITEMS, at most V7_SNACK.perDay a day), a lunch nap in bed
      at home (11:00–15:00, once a day), a beginner recipe at 酥饼's (鱼松饭团: 1 common fish). V6-N's caps stay:
      energy bars 2 a day, 小憩 2 a day (one per trip), harbor meals 3 a day.
   4. UI: costs on the buttons (sea chart pills, fishing HUD, dive surface, treadmill / bed labels, tank wipe hint) and
      a 体力 card (tap the stamina meter): what costs what, what is free, today's rests and snacks (eat from here).

   MATERIALS (shared with V7-D crafting): stored as counts in gs.inventory[id] (saved by save.js, old saves → 0).
      mat_shell 贝壳 · mat_driftwood 漂流木 · mat_seaglass 海玻璃      (see V7_MATS; read/write with V7Mats.n / add / take)
      Other materials that already exist: 沉船铜片 / 深海锰结核 in gs.air.mats (js/v6u2_care.js U2_MATS).
   State: gs.v7a = { v, combed, finds: {id: n}, bottles, snacks, lunches } (totals, SaveSystem hooks, js/day.js pattern);
          today's counters live in gs.today (saved with the day): v7comb: [spot ids taken], v7snacks, v7lunch.
   ========================================================================== */

/* ---------- 1. costs ---------- */
const V7_COST = {        // stamina per action before the time-of-day factor (V7-A: old → new)
  cast: 1,               // a cast                          2 → 1
  land: 1.5, landBig: 2, // landing: land + landBig × size  3 + 5×size (3–8) → 1.5 + 2×size, rounded (2–4)
  lost: 1,               // a fish that got away            4 → 1
  dive: 5,               // one dive (+ 1 fill of air)      15 → 5
  blackout: 5,           // passing out underwater          10 → 5
  clean: 0,              // wiping the tank glass           3 → 0 (tank care is free)
  exercise: 10,          // the treadmill (+2 max stamina)  10 (unchanged)
  trollK: 1.4,           // trolling: the route's stamina × this (offshore 6 → 8; was 6 × 1 / 1.4 / 2.5 by time of day)
};
const V7_SELL = { common: 0.6 }; // V7 balance: 0.8 → 0.6 after V7-B made fishing ~2x faster; wild commons sell for a little less (more catches a day must not mean a flood of coins)
const V7_DRAIN = { morning: 1, noon: 1, evening: 1, night: 1.5 }; // fishing × time of day (was 1 / 1 / 1.4 / 2.5)

const V7Day = {
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  /** Time-of-day factor for fishing kinds right now. */
  drain() { try { return V7_DRAIN[getCurrentTimeOfDay()] || 1; } catch (e) { return 1; } },
  /** Stamina for one action of `kind` now (integer ≥ 0). V7-C wraps this. */
  cost(kind, opt = {}) {
    const C = V7_COST;
    let base;
    switch (kind) {
      case 'cast': base = C.cast; break;
      case 'land': base = C.land + C.landBig * Math.max(0, Math.min(1, Number(opt.size) || 0)); break;
      case 'lost': base = C.lost; break;
      case 'troll': base = (Number(opt.base) || 6) * C.trollK; break;
      case 'dive': return C.dive;
      case 'blackout': return C.blackout;
      case 'clean': return C.clean;
      case 'exercise': return C.exercise;
      default: base = Number(opt.base) || 1; // an unknown fishing spend (a later feature): the old rule
    }
    return Math.max(1, Math.round(base * this.drain()));
  },
  /** Size 0..1 of a hooked fish for 'land' (the old formula's (birthScale − 0.35) / 0.55). */
  sizeOf(f) { return Math.max(0, Math.min(1, (((f && f.birthScale) || 0.35) - 0.35) / 0.55)); },
  /** A typical catch (cast + a mid-size fish) — the number shown on buttons. */
  catchCost() { return this.cost('cast') + this.cost('land', { size: 0.38 }); },
  /** "2–4": stamina to land a small … a big fish now. */
  landRange() { const a = this.cost('land', { size: 0 }), b = this.cost('land', { size: 1 }); return a === b ? `${a}` : `${a}–${b}`; },
  /** Small cost chip for buttons: ⚡5 (or 免费). */
  chip(n, cls = '') { return `<small class="v7a-cost${cls ? ' ' + cls : ''}">${n === 0 ? '免费' : `${icon('stamina', 11)}${n}`}</small>`; },
};
// a wild common fish (not bred) sells for V7_SELL.common of its old price — every price label reads getSellPrice too
if (typeof getSellPrice === 'function') {
  const oSell = getSellPrice;
  getSellPrice = function (fish) { // eslint-disable-line no-global-assign
    const p = oSell.apply(this, arguments);
    return fish && fish.def && fish.def.rarity === 'common' && (fish.generation || 1) <= 1 && V7_SELL.common !== 1 ? Math.max(1, Math.round(p * V7_SELL.common)) : p;
  };
}
// the old drain table: the UI (stamina bar ×N, env popover) and the sim read TIME_CONFIG
if (typeof TIME_CONFIG !== 'undefined') for (const k of Object.keys(V7_DRAIN)) if (TIME_CONFIG[k]) TIME_CONFIG[k].staminaDrain = V7_DRAIN[k];
if (typeof DIVE_COST !== 'undefined') {
  Object.defineProperty(DIVE_COST, 'stamina', { configurable: true, enumerable: true, get() { return V7Day.cost('dive'); } });
  Object.defineProperty(DIVE_COST, 'blackoutStamina', { configurable: true, enumerable: true, get() { return V7Day.cost('blackout'); } });
}
if (typeof AQ !== 'undefined') Object.defineProperty(AQ, 'CLEAN_COST', { configurable: true, enumerable: true, get() { return V7Day.cost('clean'); } });

// fishing / ice fishing / trolling: every _spendStamina asks cost() with the kind of the action that called it
if (typeof FishingScene !== 'undefined') {
  const P = FishingScene.prototype, oCast = P._cast, oEnd = P._endFight;
  P._spendStamina = function (base, kind) {
    const k = kind || this._v7Kind || null;
    const cost = k === 'paid' ? Math.max(0, Math.round(base)) : V7Day.cost(k || 'other', { base, size: this._v7Size }); // 'paid': already cost()-ed (trolling)
    this.gs.stamina = Math.max(0, (this.gs.stamina ?? 100) - cost);
    this._staminaFlash = { v: cost, t: 0 };
    UIManager._updateStaminaBar(this.gs);
    return V7Day.drain();
  };
  P._cast = function () { this._v7Kind = 'cast'; try { return oCast.apply(this, arguments); } finally { this._v7Kind = null; } };
  P._endFight = function (res) {
    this._v7Kind = res === 'land' ? 'land' : 'lost'; this._v7Size = V7Day.sizeOf(this.hooked);
    try { return oEnd.apply(this, arguments); } finally { this._v7Kind = null; this._v7Size = 0; }
  };
}
// trolling: a trip's stamina is cost('troll') of the route's own number — the start card, the voyage list and the
// can-start check all read Trolling#cost / Voyage.cost, so they show and check what the trip really takes
if (typeof Trolling !== 'undefined' && Trolling.prototype && Trolling.prototype.startRun) {
  const T = Trolling.prototype, oRun = T.startRun, oCost = T.cost;
  T.cost = function () { const c = Object.assign({}, oCost.apply(this, arguments)); if (!('baseStamina' in c)) { c.baseStamina = c.stamina; c.stamina = V7Day.cost('troll', { base: c.stamina }); } return c; }; // (a route's cost comes from Voyage.cost, already done)
  T.startRun = function () { const sc = this.sc; if (sc) sc._v7Kind = 'paid'; try { return oRun.apply(this, arguments); } finally { if (sc) sc._v7Kind = null; } };
}
if (typeof Voyage !== 'undefined' && Voyage.cost) {
  const oV = Voyage.cost;
  Voyage.cost = function () { const c = oV.apply(this, arguments); if (c && !('baseStamina' in c)) { c.baseStamina = c.stamina; c.stamina = V7Day.cost('troll', { base: c.stamina }); } return c; };
}
// time-of-day toasts: evening no longer costs more
if (typeof _checkTimeTransition === 'function') {
  _checkTimeTransition = function () { // eslint-disable-line no-global-assign
    if (typeof Game === 'undefined' || !Game.state || !Game.state.clock) return;
    const key = Game.state.clock.day + ':' + getCurrentTimeOfDay();
    if (key === _p5LastTodKey) return;
    const first = !_p5LastTodKey; _p5LastTodKey = key;
    if (first) return;
    const tod = getCurrentTimeOfDay(), tc = TIME_CONFIG[tod];
    if (tod === 'evening') setTimeout(() => Game.notify(`${tc.icon} 傍晚了。海边的夕阳很好看，去捡捡贝壳、找邻居聊聊天吧`, 'info'), 50);
    if (tod === 'night') setTimeout(() => Game.notify(`${tc.icon} 天黑了：夜里钓鱼更累（体力 ×${V7_DRAIN.night}）。凌晨 2 点前要回到床上哦`, 'warning'), 50);
  };
}

/* ---------- materials (shared with V7-D) ---------- */
const V7_MATS = {
  mat_shell:     { id: 'mat_shell',     name: '贝壳',   icon: 'shell',     tone: '#f2b8a8', desc: '海浪送上岸的扇贝壳，洗干净亮晶晶的。' },
  mat_driftwood: { id: 'mat_driftwood', name: '漂流木', icon: 'driftwood', tone: '#b48a5a', desc: '被海浪磨得光溜溜的木头，很结实。' },
  mat_seaglass:  { id: 'mat_seaglass',  name: '海玻璃', icon: 'seaglass',  tone: '#8fd3c8', desc: '碎玻璃在海里滚了好多年，变成了磨砂的小宝石。' },
};
const V7Mats = {
  n(id, gs = V7Day.gs()) { return Math.max(0, Math.floor(((gs && gs.inventory) || {})[id] || 0)); },
  add(id, k = 1, gs = V7Day.gs()) { if (!gs || !V7_MATS[id]) return 0; const inv = gs.inventory || (gs.inventory = {}); inv[id] = this.n(id, gs) + k; GameBus.emit('v7a:mat', id, k); return inv[id]; },
  take(id, k = 1, gs = V7Day.gs()) { if (!gs || this.n(id, gs) < k) return false; gs.inventory[id] -= k; GameBus.emit('v7a:mat', id, -k); return true; },
  name(id) { return (V7_MATS[id] && V7_MATS[id].name) || id; },
};
if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, { mat_shell: 'shell', mat_driftwood: 'driftwood', mat_seaglass: 'seaglass', snack_fish: 'fish', snack_rice: 'onigiri' });
if (typeof _ICON_BODIES !== 'undefined') {
  const D = ' fill="currentColor" fill-opacity=".2"';
  Object.assign(_ICON_BODIES, {
    shell: `<path${D} d="M4 15.5C4 10 7.6 5.5 12 5.5S20 10 20 15.5L17 18H7z"/><path d="M12 5.5V18M8.6 7.2 9.6 18M15.4 7.2 14.4 18M5.4 11.2 8 18M18.6 11.2 16 18"/><path d="M10 18v2.2h4V18"/>`,
    seaglass: `<path${D} d="M6 9.5 11 5l7 2.6 1.4 6.8L14.6 19l-7.2-1.8L5 13z"/><path d="M9 9.5l3 2 3.4-1.2M12 11.5v4.2"/>`,
    driftwood: `<path${D} d="M3 15.5c3.4-2.4 6.6-3.4 10.4-3.4H18l3-2.1-.6 3.6-2.6 1.6c-4.2 2.2-10.4 2.6-14.8.3z"/><path d="M14.6 12l1.8-4.2M8.4 14.2h.01M12 15h.01"/>`,
    bottle: `<path${D} d="M10 3h4v3.2l2 2.6V19a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8.8l2-2.6z"/><path d="M10 6.2h4M10.3 11.5h3.4v4.5h-3.4z"/>`,
    onigiri: `<path${D} d="M12 4.2 19.2 16a2 2 0 0 1-1.7 3H6.5a2 2 0 0 1-1.7-3z"/><path d="M8.8 13.4h6.4V19H8.8z" fill="currentColor" fill-opacity=".7"/>`,
  });
}

/* ---------- 3. snacks ---------- */
const V7_SNACK = { perDay: 3, lunch: 20, lunchFrom: 11, lunchTo: 15, lunchMin: 60 };
const V7_SNACK_ITEMS = [
  { id: 'snack_fish', name: '小鱼干', icon: '🐟', desc: '嘎嘣脆，随时吃一包：体力 +12（零食每天最多 3 份）', price: 20, maxOwn: 9, stamina: 12 },
  { id: 'snack_rice', name: '海苔饭团', icon: '🍙', desc: '外公最爱的口味：体力 +20（零食每天最多 3 份）', price: 35, maxOwn: 9, stamina: 20 },
];
if (typeof SHOP_ITEMS !== 'undefined') {
  for (const it of V7_SNACK_ITEMS) if (!SHOP_ITEMS.some(x => x.id === it.id)) SHOP_ITEMS.push({ id: it.id, name: it.name, icon: it.icon, desc: it.desc, price: it.price, maxOwn: it.maxOwn });
  const feed = typeof SHOP_TABS !== 'undefined' && SHOP_TABS.find(t => t.id === 'feed');
  if (feed && feed.items) for (const it of V7_SNACK_ITEMS) if (!feed.items.includes(it.id)) feed.items.push(it.id);
}
// 酥饼's beginner recipe: everyone knows it from the start
if (typeof HARBOR_RECIPES !== 'undefined' && !HARBOR_RECIPES.onigiri) {
  const R = { onigiri: { name: '鱼松饭团', desc: '一条普通的鱼 → 体力 +20', need: { rarity: ['common'], n: 1 }, stamina: 20 } };
  const rest = Object.assign({}, HARBOR_RECIPES);
  for (const k of Object.keys(HARBOR_RECIPES)) delete HARBOR_RECIPES[k];
  Object.assign(HARBOR_RECIPES, R, rest); // first in 酥饼's list
}

Object.assign(V7Day, {
  today(gs = this.gs()) { return (gs && gs.today) || {}; },
  st(gs = this.gs()) {
    if (!gs) return null;
    const s = gs.v7a && typeof gs.v7a === 'object' && !Array.isArray(gs.v7a) ? gs.v7a : (gs.v7a = {});
    s.v = 1;
    for (const k of ['combed', 'bottles', 'snacks', 'lunches', 'pearls']) if (!Number.isFinite(s[k])) s[k] = 0;
    if (!s.finds || typeof s.finds !== 'object') s.finds = {};
    return s;
  },
  snacksLeft(gs = this.gs()) { return Math.max(0, V7_SNACK.perDay - (this.today(gs).v7snacks || 0)); },
  snack(id) { return V7_SNACK_ITEMS.find(s => s.id === id) || null; },
  /** Eat a snack from the bag. → { ok, text } */
  eat(id, gs = this.gs()) {
    const S = this.snack(id), inv = gs && gs.inventory;
    if (!S || !inv) return { ok: false, text: '没有这种零食' };
    if (!(inv[id] > 0)) return { ok: false, text: `没有${S.name}了，商场「饲料」货架有卖（${S.price} 金币）` };
    const mx = gs.maxStamina || 100;
    if ((gs.stamina ?? 0) >= mx) return { ok: false, text: '体力是满的，先留着吧' };
    if (this.snacksLeft(gs) <= 0) return { ok: false, text: `今天已经吃了 ${V7_SNACK.perDay} 份零食，再吃要撑坏啦` };
    inv[id]--; const td = gs.today; if (td) td.v7snacks = (td.v7snacks || 0) + 1;
    const before = gs.stamina ?? 0; gs.stamina = Math.min(mx, before + S.stamina);
    this.st(gs).snacks++;
    AudioManager.sfxCoin?.(); UIManager.updateHUD?.(); UIManager._updateStaminaBar?.(gs); Game._requestAutosave?.();
    GameBus.emit('v7a:snack', id);
    return { ok: true, text: `吃了${S.name}，体力 +${Math.round(gs.stamina - before)}（今天还能吃 ${this.snacksLeft(gs)} 份）` };
  },
  ownedSnacks(gs = this.gs()) { const inv = (gs && gs.inventory) || {}; return V7_SNACK_ITEMS.filter(s => inv[s.id] > 0); },

  /* ---------- lunch nap (bed, 11:00–15:00, once a day) ---------- */
  lunchOpen(gs = this.gs()) {
    if (!gs || !gs.clock) return false;
    const h = getGameHour(); return h >= V7_SNACK.lunchFrom && h < V7_SNACK.lunchTo && gs.clock.minute < CLOCK_MIDNIGHT;
  },
  lunchUsed(gs = this.gs()) { return !!this.today(gs).v7lunch; },
  lunchNap() {
    const gs = this.gs(); if (!gs || Game._sleeping || Game._p5Busy) return false;
    if (!this.lunchOpen(gs) || this.lunchUsed(gs)) return false;
    Game._p5Busy = true; Clock.hold('lunch');
    const done = () => {
      gs.today.v7lunch = 1; this.st(gs).lunches++;
      const before = gs.stamina ?? 0; gs.stamina = Math.min(gs.maxStamina || 100, before + V7_SNACK.lunch);
      Clock.release('lunch'); Clock.advance(V7_SNACK.lunchMin); UIManager._updateEnvStrip?.();
      UIManager.p5Fade(false, { ms: 700 }, () => {
        Game._p5Busy = false; if (Game.home) Game.home.wakeUp();
        Game.notify(`午睡醒啦，神清气爽！体力 +${Math.round(gs.stamina - before)}（午睡每天一次）`, 'success');
        UIManager.updateHUD(); Game._requestAutosave?.(); GameBus.emit('v7a:lunch');
      });
    };
    const go = () => UIManager.p5Fade(true, { text: '午睡中…', sub: `${Clock.hhmm()} → ${Clock.hhmm(gs.clock.minute + V7_SNACK.lunchMin)}`, ms: 700, hold: 700 }, done);
    if (Game.scene === 'home' && Game.home) Game.home.goToBed(go); else go();
    return true;
  },
});

// tapping the bed at noon: 午睡 first; 睡到明天 stays one tap away (Game.askSleep, V6-N's preview confirm, is untouched)
V7Day.askBed = function () {
  const gs = this.gs(), G = Game;
  if (!gs || G._sleeping || G._p5Busy || G.scene !== 'home' || !this.lunchOpen(gs) || this.lunchUsed(gs) || (gs.stamina ?? 0) >= (gs.maxStamina || 100)) return G.askSleep();
  (() => {
    const oAsk = () => G.askSleep(), self = G;
    const card = UIManager.p5Modal(`
      <div class="p5c-ic">${icon('rest', 28)}</div>
      <h3 class="p5c-title">午睡一会儿？</h3>
      <div class="p5c-body">中午在自己床上眯一小时：体力 <b>+${V7_SNACK.lunch}</b>，${Clock.hhmm()} → ${Clock.hhmm(gs.clock.minute + V7_SNACK.lunchMin)}。<br><small>午睡每天一次（11:00–15:00）。</small></div>
      <div class="p5c-actions"><button class="btn" data-a="night">睡到明天…</button><button class="btn btn-primary" data-a="nap">午睡 · +${V7_SNACK.lunch} 体力</button></div>`, 'p5-confirm v7a-lunch', { dismissable: true });
    if (!card) return oAsk();
    card.querySelector('[data-a=nap]').onclick = () => { UIManager.p5CloseModal(true); V7Day.lunchNap(); };
    card.querySelector('[data-a=night]').onclick = () => { UIManager.p5CloseModal(true); oAsk.call(self); };
  })();
};
if (typeof HomeScene !== 'undefined') {
  const oAct = HomeScene.prototype.activate;
  HomeScene.prototype.activate = function (k) {
    if (k !== 'bed') return oAct.apply(this, arguments);
    // the bed's action (it runs after the cat's walk) asks V7Day first; the one-shot stand-in puts Game.askSleep back
    // when called (if the walk is cut short, the next askSleep goes through askBed once, which falls back to it anyway)
    const oAsk = Game.askSleep._v7orig || Game.askSleep, once = () => { Game.askSleep = oAsk; V7Day.askBed(); };
    once._v7orig = oAsk; Game.askSleep = once;
    return oAct.apply(this, arguments);
  };
}

/* ---------- 2. beachcombing ---------- */
const V7_COMB = {
  minutes: 5,                       // game minutes a pickup takes
  perDay: { town: 3, harbor: 2, shore: 1 },
  // town map (#city-map-svg units): on the sand band along the shore, clear of the 码头 label and the pier
  town: [[490, 830], [565, 812], [650, 800], [985, 758], [1040, 708], [1100, 660], [1165, 652]],
  // harbor world (HB_W × HB_H): quay edge, the pier, the lighthouse rocks
  harbor: [[150, 528], [470, 532], [905, 556], [1070, 540], [1130, 566]],
  // what washes up where (weights)
  loot: {
    town:   { mat_shell: 38, mat_seaglass: 28, mat_driftwood: 18, bottle: 12, pearl: 4 },
    harbor: { mat_shell: 40, mat_seaglass: 20, mat_driftwood: 20, bottle: 15, pearl: 5 },
    shore:  { mat_driftwood: 40, mat_shell: 25, mat_seaglass: 15, bottle: 15, pearl: 5 },
  },
  twoChance: 0.25,                  // shells / sea glass sometimes come in pairs
  bottleCoins: [15, 40],
  where: { town: '小镇海滩', harbor: '猫邻港湾', shore: '码头边' },
};
const V7_TIPS = [
  '夜里钓鱼更累：深夜每一竿的体力 ×1.5。早点出海最划算。',
  '潜水主要看氧气：每天船长免费帮你充 3 瓶气，每次下潜只要 5 体力。',
  '小憩每次出海能用一次，一天两次，每次 +25 体力。',
  '中午 11 点到 15 点回家，在床上午睡一小时：体力 +20。',
  '商场「饲料」货架有小鱼干和饭团，零食一天最多吃 3 份。',
  '聊天、送礼、逛店、布置鱼缸、喂鱼擦玻璃，都不花体力。',
  '每天早上，海边都会冲上来新的贝壳、海玻璃和漂流木。',
  '酥饼的厨房：一条普通的鱼就能做鱼松饭团，体力 +20。',
  '鱼汛日去对应的海域，鱼咬钩又快又多。',
  '睡前看看明天的天气和鱼汛，想好明天先去哪儿。',
  '「外公的字迹：潮水退了，再涨上来。今天捡不完的，明天还会有。」',
  '「瓶子里画着一只歪歪扭扭的猫，旁边写着：你好呀，捡到瓶子的人！」',
];

const V7Comb = {
  day() { try { return Clock.state().day || 1; } catch (e) { return 1; } },
  rng(key, gs = V7Day.gs()) {
    if (typeof V6N !== 'undefined' && V6N.rng) return V6N.rng(key, gs);
    let a = _strHash(key) || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  },
  /** Beachcombing opens once the tutorial is done. */
  open(gs = V7Day.gs()) { return !!(gs && gs.story && gs.story.done); },
  harborOpen(gs = V7Day.gs()) { try { return typeof Harbor !== 'undefined' && Harbor.unlocked(gs) && !!(gs.harbor && gs.harbor.intro); } catch (e) { return false; } },
  /** Today's spots: [{ id, where, x, y }] — the same for a save on a given day, whatever you reload. */
  spots(day = this.day(), gs = V7Day.gs()) {
    if (!gs) return [];
    const r = this.rng(`comb|${day}`, gs), out = [];
    const pick = (where, list, n) => {
      const idx = list.map((_, i) => i);
      for (let k = 0; k < n && idx.length; k++) { const i = idx.splice(Math.floor(r() * idx.length), 1)[0]; out.push({ id: `${where[0]}${i}`, where, x: list[i][0], y: list[i][1] }); }
    };
    pick('town', V7_COMB.town, V7_COMB.perDay.town);
    if (this.harborOpen(gs)) pick('harbor', V7_COMB.harbor, V7_COMB.perDay.harbor);
    out.push({ id: 's0', where: 'shore', side: r() < 0.5 ? 0 : 1, x: 0, y: 0 });
    return out;
  },
  taken(gs = V7Day.gs()) { const td = gs && gs.today; if (!td) return []; if (!Array.isArray(td.v7comb)) td.v7comb = []; return td.v7comb; },
  /** Spots still waiting today (optionally only in one place). */
  left(where, gs = V7Day.gs()) {
    if (!this.open(gs)) return [];
    const t = this.taken(gs); return this.spots(this.day(), gs).filter(s => !t.includes(s.id) && (!where || s.where === where));
  },
  /** The loot of a spot (seeded by the day + spot). */
  loot(spot, day = this.day(), gs = V7Day.gs()) {
    const r = this.rng(`comb|${day}|${spot.id}`, gs), T = V7_COMB.loot[spot.where] || V7_COMB.loot.town;
    const tot = Object.values(T).reduce((a, b) => a + b, 0); let x = r() * tot, kind = 'mat_shell';
    for (const [k, w] of Object.entries(T)) { x -= w; if (x <= 0) { kind = k; break; } }
    if (kind === 'bottle') {
      const coins = r() < 0.5, [a, b] = V7_COMB.bottleCoins;
      return coins ? { kind: 'bottle', coins: Math.round(a + r() * (b - a)) } : { kind: 'bottle', tip: V7_TIPS[Math.floor(r() * V7_TIPS.length)] };
    }
    if (kind === 'pearl') return { kind: 'pearl', n: 1 };
    const n = kind !== 'mat_driftwood' && r() < V7_COMB.twoChance ? 2 : 1;
    return { kind: 'mat', id: kind, n };
  },
  /** Pick a spot up. → { spot, loot, text } or null. No stamina; a few game minutes. */
  pick(id, gs = V7Day.gs()) {
    if (!gs || !this.open(gs) || Game._sleeping) return null;
    const spot = this.spots(this.day(), gs).find(s => s.id === id); if (!spot) return null;
    const t = this.taken(gs); if (t.includes(id)) return null;
    const L = this.loot(spot);
    t.push(id);
    const S = V7Day.st(gs); S.combed++;
    let text = '';
    if (L.kind === 'mat') {
      // 小鲸号's repair still wants driftwood: the beach piece goes to the captain's list
      const c3 = typeof Chapter3 !== 'undefined' && Chapter3.s;
      if (L.id === 'mat_driftwood' && c3 && c3.stage === 'repair' && (c3.scrap || 0) < CH3_REPAIR.scrap && Chapter3.addScrap(null)) { L.boat = true; text = `捡到一块漂流木，正好拿去修小鲸号（${Math.min(CH3_REPAIR.scrap, c3.scrap)}/${CH3_REPAIR.scrap}）`; }
      else { V7Mats.add(L.id, L.n, gs); text = `捡到了${V7Mats.name(L.id)}${L.n > 1 ? ' ×' + L.n : ''}（现在有 ${V7Mats.n(L.id, gs)}）`; }
      S.finds[L.id] = (S.finds[L.id] || 0) + L.n;
    } else if (L.kind === 'pearl') {
      gs.pearls = (gs.pearls || 0) + L.n; S.pearls++; S.finds.pearl = (S.finds.pearl || 0) + 1;
      text = '沙子里闪着光……是一颗珍珠！';
    } else {
      S.bottles++; S.finds.bottle = (S.finds.bottle || 0) + 1;
      if (L.coins) { gs.coins += L.coins; text = `漂流瓶里卷着几枚旧硬币：+${L.coins} 金币`; }
      else text = '捡到一个漂流瓶，里面有张纸条';
    }
    Clock.advance(V7_COMB.minutes); UIManager._updateEnvStrip?.();
    UIManager.updateHUD?.(); Game._requestAutosave?.();
    GameBus.emit('v7a:comb', spot, L);
    return { spot, loot: L, text };
  },

  /* ---------- the find card (town / dock): a little 团子 crouches, then the find pops ---------- */
  _cardHost() { return document.getElementById('viewport') || document.body; },
  /** Run the pickup with its little moment. at = {x, y} (client px) where the card appears. */
  play(id, at, opts = {}) {
    if (this._busy) return false;
    const gs = V7Day.gs(); if (!gs || this.taken(gs).includes(id)) return false;
    this._busy = true;
    AudioManager.sfxButton?.();
    const host = this._cardHost(), hr = host.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'v7a-find'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = `${opts.noCat ? '' : '<canvas class="v7a-find-cat" width="96" height="84" aria-hidden="true"></canvas>'}<div class="v7a-find-t"><b>${opts.noCat ? '' : '蹲下来看看…'}</b><small></small></div>`;
    host.appendChild(el);
    const W = el.offsetWidth || 180, H = el.offsetHeight || 70;
    const x = Math.max(8, Math.min(hr.width - W - 8, at.x - hr.left - W / 2)), y = Math.max(8, Math.min(hr.height - H - 8, at.y - hr.top - H - 26));
    el.style.left = x + 'px'; el.style.top = y + 'px';
    requestAnimationFrame(() => el.classList.add('show'));
    const cv = el.querySelector('canvas'); let t0 = performance.now(), phase = 'crouch', raf = 0;
    const drawCat = () => {
      if (!cv || !el.isConnected) return;
      const g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== 96 * dpr) { cv.width = 96 * dpr; cv.height = 84 * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 96, 84);
      const t = (performance.now() - t0) / 1000;
      g.fillStyle = 'rgba(241,221,176,.9)'; g.beginPath(); g.ellipse(48, 76, 40, 7, 0, 0, Math.PI * 2); g.fill();
      try {
        const look = typeof Wardrobe !== 'undefined' ? Wardrobe.look('home') : null;
        if (phase === 'crouch') { g.save(); g.translate(48, 78); g.scale(1.04, 0.88 + Math.sin(t * 9) * 0.02); Cat.draw(g, 0, 0, { pose: 'sit', t, scale: 1.05, facing: 1, mood: 'happy', outfit: look }); g.restore(); }
        else Cat.draw(g, 48, 78, { pose: 'celebrate', t, scale: 1.05, facing: 1, mood: 'happy', outfit: look });
      } catch (e) { /* decoration */ }
      raf = requestAnimationFrame(drawCat);
    };
    if (cv) drawCat();
    const reveal = () => {
      const r = this.pick(id);
      this._busy = false;
      if (!r) { el.remove(); cancelAnimationFrame(raf); return; }
      phase = 'hop'; t0 = performance.now();
      const L = r.loot, ic = L.kind === 'mat' ? V7_MATS[L.id].icon : L.kind === 'pearl' ? 'pearl' : 'bottle';
      el.classList.add('got', 'k-' + (L.kind === 'mat' ? L.id : L.kind));
      el.querySelector('.v7a-find-t').innerHTML = `<b>${icon(ic, 20)}${_esc(L.kind === 'mat' ? V7Mats.name(L.id) + (L.n > 1 ? ' ×' + L.n : '') : L.kind === 'pearl' ? '珍珠 ×1' : '漂流瓶')}</b><small>${_esc(r.text)}</small>`;
      AudioManager.sfxCoin?.();
      Game.notify(r.text, L.kind === 'pearl' ? 'achievement' : 'success');
      if (opts.onDone) try { opts.onDone(r); } catch (e) { console.warn(e); }
      setTimeout(() => { el.classList.remove('show'); setTimeout(() => { cancelAnimationFrame(raf); el.remove(); }, 300); }, 2300);
      if (L.kind === 'bottle' && L.tip) setTimeout(() => this.showTip(L.tip), 900);
      this.refresh();
    };
    setTimeout(reveal, opts.delay ?? 900);
    return true;
  },
  showTip(tip) {
    if (document.querySelector('#p5-modal:not(.hidden)')) { Game.notify('漂流瓶的纸条：' + tip, 'info'); return; }
    const card = UIManager.p5Modal(`
      <div class="p5c-ic">${icon('bottle', 28)}</div>
      <h3 class="p5c-title">漂流瓶里的纸条</h3>
      <div class="p5c-body v7a-tip">${_esc(tip)}</div>
      <div class="p5c-actions"><button class="btn btn-primary" data-a="ok">收好</button></div>`, 'p5-confirm v7a-tip-card', { dismissable: true });
    if (card) card.querySelector('[data-a=ok]').onclick = () => UIManager.p5CloseModal();
  },

  /* ---------- town map spots (#city-view) ---------- */
  _townLayer() {
    const v = document.getElementById('city-view'); if (!v) return null;
    let L = document.getElementById('v7a-comb-town');
    if (!L) { L = document.createElement('div'); L.id = 'v7a-comb-town'; L.className = 'v7a-comb-layer'; v.appendChild(L); }
    return L;
  },
  layoutTown() {
    const L = this._townLayer(), svg = document.getElementById('city-map-svg'), v = document.getElementById('city-view');
    if (!L || !svg || !v) return;
    const spots = Game.scene === 'city' ? this.left('town') : [];
    const key = spots.map(s => s.id).join(',');
    if (L._k !== key) {
      L._k = key;
      L.innerHTML = spots.map(s => `<button type="button" class="v7a-spot" data-id="${s.id}" aria-label="海滩上有东西在闪光（捡起来不花体力）" title="海滩上有东西在闪光 · 不花体力"><i></i></button>`).join('');
      L.querySelectorAll('.v7a-spot').forEach(b => b.onclick = e => {
        e.stopPropagation(); const r = b.getBoundingClientRect();
        if (this.play(b.dataset.id, { x: r.left + r.width / 2, y: r.top })) b.classList.add('taking');
      });
    }
    const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number), r = v.getBoundingClientRect();
    if (vb.length < 4 || !r.width) return;
    const s = r.width / vb[2];
    for (const b of L.querySelectorAll('.v7a-spot')) {
      const sp = spots.find(q => q.id === b.dataset.id); if (!sp) continue;
      b.style.left = `${Math.round((sp.x - vb[0]) * s)}px`; b.style.top = `${Math.round((sp.y - vb[1]) * s)}px`; // whole px: no jitter
    }
  },

  /* ---------- the dock spot (over the fishing canvas) ---------- */
  shoreAt() {
    const fs = Game.fishing, gs = V7Day.gs(); if (!fs || !gs || !Game.canvas) return null;
    if (typeof TROLL_ZONE !== 'undefined' && gs.currentZone === TROLL_ZONE) return null;
    const sp = this.left('shore')[0]; if (!sp) return null;
    const G = fs._geo(), { W } = viewSize(Game.canvas), cr = Game.canvas.getBoundingClientRect(), k = cr.width / (W || cr.width);
    const lx = sp.side ? G.dockW + 22 : Math.max(22, G.dockW * 0.42), ly = G.waterY + (sp.side ? 12 : 26); // by the pilings / under the dock
    return { sp, x: cr.left + lx * k, y: cr.top + ly * k };
  },
  layoutShore() {
    const host = this._cardHost();
    let b = document.getElementById('v7a-comb-shore');
    const live = Game.scene === 'fishing' && Game.fishing && !Game._sleeping && !Game._p5Busy && ['idle', 'wait', 'charge'].includes(Game.fishing.state) && !(Game.fishing._trollMode && Game.fishing._trollMode());
    const at = live ? this.shoreAt() : null;
    if (!at) { if (b) b.classList.add('hidden'); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'v7a-comb-shore'; b.className = 'v7a-spot v7a-spot-shore';
      b.innerHTML = '<i></i>'; b.title = '码头边漂来了什么 · 不花体力'; b.setAttribute('aria-label', '码头边漂来了什么（捡起来不花体力）');
      const stop = e => e.stopPropagation();
      b.addEventListener('pointerdown', stop); b.addEventListener('mousedown', stop); b.addEventListener('touchstart', stop, { passive: true });
      b.onclick = e => { e.stopPropagation(); const a = this.shoreAt(); if (a && this.play(a.sp.id, a)) b.classList.add('hidden'); };
      host.appendChild(b);
    }
    const hr = host.getBoundingClientRect();
    b.style.left = `${Math.round(at.x - hr.left)}px`; b.style.top = `${Math.round(at.y - hr.top)}px`;
    b.classList.remove('hidden');
  },
  /** Fishing HUD: an invisible button over the canvas stamina pill (→ the 体力 card) with a per-catch caption. */
  layoutFishStam() {
    const host = this._cardHost();
    let b = document.getElementById('v7a-fish-stam');
    const fs = Game.fishing, on = Game.scene === 'fishing' && fs && Game.canvas && !Game._sleeping && !(fs._trollMode && fs._trollMode()) && fs.state !== 'reveal' && fs.state !== 'bossshow';
    if (!on) { if (b) b.classList.add('hidden'); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'v7a-fish-stam';
      const stop = e => e.stopPropagation();
      b.addEventListener('pointerdown', stop); b.addEventListener('mousedown', stop); b.addEventListener('touchstart', stop, { passive: true });
      b.onclick = e => { e.stopPropagation(); V7Day.openCard(); };
      host.appendChild(b);
    }
    const { W } = viewSize(Game.canvas), cr = Game.canvas.getBoundingClientRect(), hr = host.getBoundingClientRect(), k = cr.width / (W || cr.width);
    const phone = W < 640, pad = phone ? 10 : 14, h = phone ? 30 : 34, sw = phone ? 126 : 156;
    b.style.left = `${cr.left - hr.left + pad * k}px`; b.style.top = `${cr.top - hr.top + pad * k}px`; b.style.width = `${sw * k}px`; b.style.height = `${h * k}px`;
    const d = V7Day.drain(), cap = `钓一条约 ${V7Day.catchCost()} 体力${d > 1 ? '（深夜）' : ''}`;
    if (b._cap !== cap) { b._cap = cap; b.innerHTML = `<small${d > 1 ? ' style="margin-top:22px"' : ''}>${icon('stamina', 11)}${cap}</small>`; b.title = '体力：点开看看什么花体力、怎么补'; b.setAttribute('aria-label', `体力 · ${cap}，点开看看`); }
    b.classList.remove('hidden');
  },
  refresh() { try { this.layoutTown(); this.layoutShore(); this.layoutFishStam(); } catch (e) { console.warn('V7-A comb', e); } },
};

/* ---------- harbor: glints on the quay / pier / rocks; 团子 walks over and crouches ---------- */
(() => {
  if (typeof HarborScene === 'undefined') return;
  const H = HarborScene, oFrame = H.frame, oTap = H._tap, oDrawMe = H._drawMe, oUpdMe = H._updateMe;
  H.v7Spots = function () { return V7Comb.left('harbor'); };
  H._v7Hit = function (px, py) {
    const w = this.toWorld(px, py), rad = Math.max(30, 26 / this.cam.s);
    return this.v7Spots().find(s => Math.hypot(s.x - w.x, s.y - 10 - w.y) < rad) || null;
  };
  H._tap = function (px, py) {
    const sp = this._v7Hit(px, py);
    if (sp && this.me && !this.me.v7) {
      AudioManager.sfxButton?.();
      const m = this.me; m.with = null; m.goal = null; m.idleT = 12;
      m.v7 = { id: sp.id, x: sp.x, y: sp.y, t: -1 };
      m.path = this.route({ x: m.x, y: m.y }, { x: sp.x - 22, y: sp.y });
      return;
    }
    return oTap.apply(this, arguments);
  };
  H._updateMe = function (dt) {
    const r = oUpdMe.apply(this, arguments), m = this.me;
    if (m && m.v7) {
      m.idleT = Math.max(m.idleT, 4);
      if (!m.path.length && m.v7.t < 0) { m.v7.t = 0; m.facing = 1; }
      if (m.v7.t >= 0) {
        m.v7.t += dt;
        if (m.v7.t >= 0.9 && !m.v7.done) {
          m.v7.done = true;
          const res = V7Comb.pick(m.v7.id);
          if (res) {
            const L = res.loot; this._v7Pop = { text: L.kind === 'mat' ? `${V7Mats.name(L.id)}${L.n > 1 ? ' ×' + L.n : ''}` : L.kind === 'pearl' ? '珍珠！' : '漂流瓶', x: m.v7.x, y: m.v7.y - 70, t: 0 };
            AudioManager.sfxCoin?.(); Game.notify(res.text, L.kind === 'pearl' ? 'achievement' : 'success');
            if (L.kind === 'bottle' && L.tip) setTimeout(() => V7Comb.showTip(L.tip), 900);
          }
        }
        if (m.v7.t >= 2.1) m.v7 = null;
      }
    }
    return r;
  };
  H._drawMe = function (g, env) {
    const m = this.me;
    if (!m || !m.v7 || m.v7.t < 0 || typeof Cat === 'undefined') return oDrawMe.apply(this, arguments);
    try {
      const look = typeof Wardrobe !== 'undefined' ? Wardrobe.look('home') : null;
      if (m.v7.t < 0.9) { g.save(); g.translate(m.x, m.y); g.scale(1.04, 0.88 + Math.sin(this.t * 9) * 0.02); Cat.draw(g, 0, 0, { pose: 'sit', t: this.t, scale: this.ME_SCALE, facing: m.facing, mood: 'happy', light: 1, lantern: !!env.lightsOn, outfit: look }); g.restore(); }
      else Cat.draw(g, m.x, m.y, { pose: 'celebrate', t: this.t, scale: this.ME_SCALE, facing: m.facing, mood: 'happy', light: 1, lantern: !!env.lightsOn, outfit: look });
    } catch (e) { /* decoration */ }
  };
  H.frame = function (dt) {
    const r = oFrame.apply(this, arguments);
    try {
      const spots = this.v7Spots(); if (!spots.length && !this._v7Pop) return r;
      const ctx = this.ctx, k = this.cam.s * this.dpr;
      ctx.save(); ctx.setTransform(k, 0, 0, k, -this.cam.x * k, -this.cam.y * k);
      for (const s of spots) V7Comb.drawGlint(ctx, s.x, s.y - 4, this.t + s.x * 0.01, 1 / Math.max(0.8, this.cam.s));
      const P = this._v7Pop;
      if (P) {
        P.t += dt; const u = Math.min(1, P.t / 1.6);
        ctx.globalAlpha = 1 - u * u; ctx.font = `800 ${16 / Math.max(0.8, this.cam.s) * 1.1}px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'sans-serif'}`; ctx.textAlign = 'center';
        ctx.lineWidth = 4 / this.cam.s; ctx.strokeStyle = 'rgba(60,40,30,.7)'; ctx.fillStyle = '#fff6d6';
        ctx.strokeText(P.text, P.x, P.y - u * 26); ctx.fillText(P.text, P.x, P.y - u * 26);
        if (P.t > 1.6) this._v7Pop = null;
      }
      ctx.restore();
    } catch (e) { /* decoration */ }
    return r;
  };
})();
/** A twinkling glint (canvas): a soft glow, a 4-point star and a small sparkle. */
V7Comb.drawGlint = function (g, x, y, t, sc = 1) {
  const p = 0.5 + 0.5 * Math.sin(t * 3.2), R = (9 + 3 * p) * sc;
  g.save(); g.translate(x, y);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, R * 2.2); gr.addColorStop(0, 'rgba(255,246,200,.75)'); gr.addColorStop(1, 'rgba(255,230,160,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R * 2.2, 0, Math.PI * 2); g.fill();
  g.rotate(Math.sin(t * 1.3) * 0.25); g.fillStyle = '#fffaf0';
  g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? R * 0.28 : R; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill();
  g.globalAlpha = 0.5 + 0.5 * (1 - p); g.beginPath(); g.arc(R * 0.9, -R * 0.8, 2 * sc, 0, Math.PI * 2); g.fill();
  g.restore();
};

/* ---------- 4. UI: costs on buttons, the 体力 card ---------- */
Object.assign(V7Day, {
  /** The 体力 card: what costs what, what is free, today's rests and snacks. */
  openCard() {
    const gs = this.gs(); if (!gs) return null;
    const td = gs.today || {}, inv = gs.inventory || {}, mx = gs.maxStamina || 100, st = Math.round(gs.stamina ?? mx);
    const night = V7_DRAIN.night, fills = typeof AirTanks !== 'undefined' ? AirTanks.fills(gs) : null;
    const naps = typeof V6N !== 'undefined' ? V6N.NAPS_PER_DAY : 2, bars = typeof P5_BARS_PER_DAY !== 'undefined' ? P5_BARS_PER_DAY : 2;
    const meals = typeof Harbor !== 'undefined' && V7Comb.harborOpen(gs) ? Harbor.mealsLeft() : null;
    const combLeft = V7Comb.left(null, gs).length;
    const row = (ic, k, v) => `<div class="v7a-row"><span class="v7a-row-ic">${icon(ic, 18)}</span><span class="v7a-row-k">${k}</span><span class="v7a-row-v">${v}</span></div>`;
    const snackRows = [...V7_SNACK_ITEMS.map(S => ({ S, n: inv[S.id] || 0 })), { S: { id: 'energy_bar', name: '能量棒', stamina: typeof P5_BAR_STAMINA !== 'undefined' ? P5_BAR_STAMINA : 30 }, n: inv.energy_bar || 0, bar: true }]
      .map(({ S, n, bar }) => `<div class="v7a-snack${n ? '' : ' none'}"><span class="v7a-row-ic">${iconFor(S.id, 18)}</span><span class="v7a-row-k">${S.name} <small>+${S.stamina}</small></span><span class="v7a-row-v">×${n}</span>
        <button class="btn btn-sm ${n ? 'btn-primary' : ''}" data-eat="${S.id}" ${n ? '' : 'disabled'}>吃</button></div>`).join('');
    const card = UIManager.p5Modal(`
      <div class="v7a-card">
        <h3 class="p5c-title">${icon('stamina', 22)}体力 <b class="v7a-st">${st}/${mx}</b></h3>
        <div class="v7a-sec">花体力的事</div>
        ${row('fishing', '钓鱼', `每竿 ${this.cost('cast')} · 上鱼 ${this.landRange()}${night > 1 ? `（深夜 ×${night}）` : ''}`)}
        ${row('mask', '潜水', `每次 ${this.cost('dive')} + 1 瓶气${fills != null ? `（今天还能潜 ${fills} 次）` : ''}`)}
        ${typeof TROLL_COST !== 'undefined' ? row('boat', '拖钓', `每趟 ${this.cost('troll', { base: TROLL_COST.stamina })} + 油费`) : ''}
        ${row('stamina', '跑步机', `${this.cost('exercise')}（体力上限 +2，每天一次）`)}
        <div class="v7a-sec v7a-free">不花体力 ${this.chip(0, 'free')}</div>
        <p class="v7a-freelist">聊天 · 送礼 · 逛店买卖 · 布置鱼缸 · 喂鱼和擦玻璃 · 配对繁育 · 捡海边的小东西${combLeft ? `（今天还有 <b>${combLeft}</b> 处在闪光）` : '（今天的都捡完啦）'}</p>
        <div class="v7a-sec">补体力</div>
        ${row('rest', '小憩', `+25 · 每次出海一次（今天 ${td.naps || 0}/${naps}）`)}
        ${row('sleep', '午睡', `+${V7_SNACK.lunch} · 11–15 点在家的床上（今天 ${td.v7lunch ? 1 : 0}/1）`)}
        ${meals != null ? row('food', '酥饼的厨房', `用鱼做饭（今天还能吃 ${meals} 顿）`) : ''}
        ${row('energy', '零食', `今天 ${td.v7snacks || 0}/${V7_SNACK.perDay} · 能量棒 ${td.bars || 0}/${bars}`)}
        <div class="v7a-snacks">${snackRows}</div>
        <p class="v7a-note">商场「饲料」货架有小鱼干、饭团和能量棒。回家睡一觉，体力全满。</p>
        <div class="p5c-actions"><button class="btn" data-a="close">关闭</button></div>
      </div>`, 'p5-confirm v7a-stam-card', { dismissable: true });
    if (!card) return null;
    card.querySelector('[data-a=close]').onclick = () => UIManager.p5CloseModal();
    card.querySelectorAll('[data-eat]').forEach(b => b.onclick = () => {
      const id = b.dataset.eat;
      if (id === 'energy_bar') { if (Game.useEnergyBar()) this.openCard(); return; }
      const r = this.eat(id); Game.notify(r.text, r.ok ? 'success' : 'warning'); if (r.ok) this.openCard();
    });
    return card;
  },
  /** Costs on the fishing HUD buttons (小憩 / 潜水 / 零食). */
  hudTags() {
    const gs = this.gs(); if (!gs) return;
    const nap = document.getElementById('nap-btn');
    if (nap && !nap.querySelector('.v7a-cost')) nap.insertAdjacentHTML('beforeend', '<small class="v7a-cost gain">+25</small>');
    const db = document.getElementById('v6u1-dive-btn');
    if (db) { let c = db.querySelector('.v7a-cost'); const n = this.cost('dive'); if (!c || c._n !== n) { if (c) c.remove(); db.insertAdjacentHTML('beforeend', this.chip(n)); c = db.querySelector('.v7a-cost'); c._n = n; } }
    const ov = document.getElementById('stamina-overlay'); if (!ov) return;
    let sb = document.getElementById('v7a-snack-btn');
    if (!sb) {
      sb = document.createElement('button'); sb.type = 'button'; sb.id = 'v7a-snack-btn'; sb.className = 'stamina-rest-btn btn btn-sm v7a-snack-btn hidden';
      sb.onclick = () => this.openCard(); sb.title = '零食：点开吃一份';
      ov.insertBefore(sb, document.getElementById('energy-btn') || document.getElementById('home-btn') || null);
    }
    const n = this.ownedSnacks(gs).reduce((a, s) => a + (gs.inventory[s.id] || 0), 0);
    sb.classList.toggle('hidden', n <= 0);
    if (sb._n !== n) { sb._n = n; sb.innerHTML = `${icon('onigiri', 16)}<span>零食</span><small class="v7a-cost gain">×${n}</small>`; }
    const lab = ov.querySelector('.stamina-label');
    if (lab && !lab._v7) { lab._v7 = 1; lab.setAttribute('role', 'button'); lab.tabIndex = 0; lab.title = '体力：点开看看什么花体力、怎么补'; lab.onclick = () => this.openCard(); lab.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openCard(); } }; }
  },
  /** Sea chart: a cost badge on each 钓鱼 / 潜水 pill. */
  chartTags() {
    const svg = document.querySelector('#zone-view .zone-chart-svg'); if (!svg) return;
    const NS = 'http://www.w3.org/2000/svg', fish = this.catchCost(), dive = this.cost('dive');
    svg.querySelectorAll('.zc-act').forEach(g => {
      if (g.querySelector('.v7a-zc-cost')) return;
      const bg = g.querySelector('.zc-act-bg'), tx = g.querySelector('.zc-act-t'); if (!bg || !tx) return;
      const w = Number(bg.getAttribute('width')), h = Number(bg.getAttribute('height')), fs = parseFloat(tx.getAttribute('font-size')) || 12;
      const isDive = g.classList.contains('zc-act-dive'), n = isDive ? dive : fish, label = `${n}`;
      const bh = fs * 1.3, bw = fs * (0.62 * label.length + 1.35);
      const b = document.createElementNS(NS, 'g'); b.setAttribute('class', 'v7a-zc-cost'); b.setAttribute('transform', `translate(${(w / 2 - bw * 0.6).toFixed(1)} ${(-h / 2 - bh * 0.5).toFixed(1)})`);
      const k = bh * 0.7 / 20; // the bolt: 20 units tall → 70 % of the badge
      b.innerHTML = `<rect x="0" y="0" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${(bh / 2).toFixed(1)}"/><path transform="translate(${(bh * 0.3 - 5 * k).toFixed(1)} ${(bh * 0.15 - 2 * k).toFixed(1)}) scale(${k.toFixed(3)})" d="M14 2 5 14h6l-1 8 9-12h-6z"/><text x="${(bh * 0.3 + 10 * k).toFixed(1)}" y="${(bh * 0.72).toFixed(1)}" font-size="${(fs * 0.82).toFixed(1)}" text-anchor="start">${label}</text>`;
      g.appendChild(b);
      const t = isDive ? `潜水：每次 ${n} 体力 + 1 瓶气` : `钓鱼：钓一条约 ${n} 体力（每竿 ${this.cost('cast')}，上鱼 ${this.landRange()}）`;
      g.setAttribute('aria-label', `${g.getAttribute('aria-label') || ''}（${t}）`);
      const ti = document.createElementNS(NS, 'title'); ti.textContent = t; g.appendChild(ti);
    });
  },
  /** A stamina pill on the town map (phones / iPad hide the HUD meter): tap → the 体力 card. */
  townPill() {
    const v = document.getElementById('city-view'), gs = this.gs(); if (!v || !gs) return;
    let p = document.getElementById('v7a-town-stam');
    if (!p) { p = document.createElement('button'); p.type = 'button'; p.id = 'v7a-town-stam'; p.className = 'v7a-town-stam'; p.onclick = () => this.openCard(); v.appendChild(p); }
    const st = Math.round(gs.stamina ?? 100), mx = gs.maxStamina || 100, left = V7Comb.left('town', gs).length;
    const key = `${st}|${mx}|${left}`;
    if (p._k === key) return; p._k = key;
    p.innerHTML = `${icon('stamina', 16)}<span class="v7a-ts-bar"><i style="width:${Math.round(st / mx * 100)}%"></i></span><b>${st}</b>${left ? `<small>${icon('sparkle', 12)}海边 ${left}</small>` : ''}`;
    p.setAttribute('aria-label', `体力 ${st}/${mx}${left ? `，海边还有 ${left} 处可以捡` : ''}，点开看看`);
    p.classList.toggle('low', st / mx <= 0.25);
  },
});

/* ---------- wiring ---------- */
(() => {
  if (typeof UIManager === 'undefined' || typeof Game === 'undefined') return;
  // town map: spots + the stamina pill follow the map layout
  const oLay = UIManager._layoutCity;
  UIManager._layoutCity = function () { const r = oLay.apply(this, arguments); try { V7Comb.layoutTown(); V7Day.townPill(); } catch (e) { console.warn('V7-A town', e); } return r; };
  const oZone = UIManager._refreshZoneView;
  UIManager._refreshZoneView = function () { const r = oZone.apply(this, arguments); try { V7Day.chartTags(); } catch (e) { console.warn('V7-A chart', e); } return r; };
  const oSt = UIManager._updateStaminaBar;
  UIManager._updateStaminaBar = function (gs) { const r = oSt.apply(this, arguments); try { V7Day.hudTags(); } catch (e) { /* */ } return r; };
  // the desktop HUD meter opens the card too
  const hs = document.getElementById('hud-stamina');
  if (hs) { hs.style.cursor = 'pointer'; hs.setAttribute('role', 'button'); hs.tabIndex = 0; hs.addEventListener('click', () => V7Day.openCard()); hs.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); V7Day.openCard(); } }); }
  // tank: the glass wipe is free — say so
  const oHint = UIManager._p7Hint;
  if (oHint) UIManager._p7Hint = function (show) {
    const r = oHint.apply(this, arguments);
    const sm = show && document.querySelector('#p7-hint small');
    if (sm) sm.textContent = AQ.CLEAN_COST ? `每次清洁消耗 ${AQ.CLEAN_COST} 体力` : '照顾鱼缸不花体力';
    return r;
  };
  // fishing ⇄ dive button on the fishing HUD: show the cost
  if (typeof V6U1 !== 'undefined' && V6U1._diveBtn) {
    const oDb = V6U1._diveBtn;
    V6U1._diveBtn = function () { const r = oDb.apply(this, arguments); try { V7Day.hudTags(); } catch (e) { /* */ } return r; };
  }
  // home: the treadmill / bed labels carry the cost / the lunch nap
  if (typeof HOME_TARGETS !== 'undefined') {
    if (HOME_TARGETS.treadmill) Object.defineProperty(HOME_TARGETS.treadmill, 'label', { configurable: true, enumerable: true, get() { return `锻炼 · ${V7Day.cost('exercise')} 体力`; } });
    if (HOME_TARGETS.bed) Object.defineProperty(HOME_TARGETS.bed, 'label', { configurable: true, enumerable: true, get() {
      const gs = V7Day.gs(); return gs && V7Day.lunchOpen(gs) && !V7Day.lunchUsed(gs) ? `午睡 +${V7_SNACK.lunch}` : '睡觉';
    } });
  }
  // the dock spot follows the fishing scene; the town spots refresh on a new day
  setInterval(() => { if (Game.state) { V7Comb.layoutShore(); V7Comb.layoutFishStam(); if (Game.scene === 'city') V7Day.townPill(); } }, 300);
  GameBus.on('scene', () => { document.querySelectorAll('.v7a-find.got').forEach(e => e.remove()); setTimeout(() => V7Comb.refresh(), 0); });
  GameBus.on('day:start', () => { V7Comb.refresh(); const n = V7Comb.left(null).length; if (n && V7Comb.open()) setTimeout(() => Game.notify(`海边冲上来了新东西：今天有 ${n} 处在闪光（捡起来不花体力）`, 'info'), 1600); });
  window.addEventListener('resize', () => setTimeout(() => V7Comb.refresh(), 60));
})();

// 酥饼's beginner recipe is known from the start (old saves too)
if (typeof Harbor !== 'undefined') {
  const oEnsure = Harbor.ensure;
  Harbor.ensure = function () { const h = oEnsure.apply(this, arguments); if (h && Array.isArray(h.recipes) && HARBOR_RECIPES.onigiri && !h.recipes.includes('onigiri')) h.recipes.unshift('onigiri'); return h; };
}
// dive HUD (V6-U2): 「可潜 N 次」 counts the air too, now that stamina is cheap
if (typeof DiveScene !== 'undefined') {
  const D = DiveScene.prototype, oUpd = D._updateHud;
  D._updateHud = function () {
    const r = oUpd.apply(this, arguments);
    try {
      const el = this.hudEl, gs = this.gs, t = el && el.querySelector('.dv-stam-t'); if (!t || !gs) return r;
      const st = Math.round(gs.stamina ?? 0), c = V7Day.cost('dive'), air = typeof AirTanks !== 'undefined' ? AirTanks.fills(gs) : 99;
      const n = Math.min(Math.floor(st / Math.max(1, c)), air), html = `${st}<small> · 可潜 ${n} 次</small>`;
      if (t.innerHTML !== html) { // (V6-U2's own update rewrites it whenever its cache key changes)
        t.innerHTML = html;
        const sm = el.querySelector('.dv-stam'); if (sm) { sm.classList.toggle('low', n < 1); sm.title = `体力：每次下潜 ${c}（还要 1 瓶气：今天还有 ${air} 瓶）`; }
      }
    } catch (e) { /* */ }
    return r;
  };
}

/* ---------- save / load gs.v7a (pattern of js/day.js) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.v7a) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.v7a = JSON.parse(JSON.stringify(gs.v7a)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V7-A save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const v = data && data.v7a && typeof data.v7a === 'object' && !Array.isArray(data.v7a) ? JSON.parse(JSON.stringify(data.v7a)) : null;
    const d = origMigrate.call(this, data);
    Game._v7aPending = v;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v7aPending; this._v7aPending = null;
    if (gs) { gs.v7a = pend || {}; V7Day.st(gs); }
    V7Comb._busy = false;
    setTimeout(() => V7Comb.refresh(), 0);
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v7aPending = null; return origNew.apply(this, arguments); };
})();
