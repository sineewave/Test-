'use strict';
// AquaWorld — V7-E 目标与奖励节奏：「下一步」便签、每日小目标 + 宝箱、今日收获、里程碑、成就奖励
/* ==========================================================================
   V7-E — GOALS & REWARD RHYTHM (docs/PLAN_V7.md §2 E). Hooks / wraps only; edits elsewhere are marked // V7-E.
   A steady beat of small rewards and one clear next step, Kairosoft / Stardew style. Nothing is sold, ever.

   1. 「下一步」 NOTE (NextGoal + #v7e-chip): one small tappable chip on home / town / fishing / tank with the single
      most useful next goal. Sources, best first: an unopened chest (4) · rewards to claim (6) · the chapter quest
      (10; 40 while it only waits) · today's goals (20) · UnlockGuide.pick() (30+) · the nearest milestone (95).
      Other modules add sources with NextGoal.add({ id, rank, get(gs, opts) → { text, icon, badge, go } | null })
      (V7-D: bundle progress). On home it merges with V6-U1's quest card: folded → the pill carries the goal;
      expanded → a 「下一步」 footer row inside the card (non-chapter goals; the card already shows the chapter);
      hidden / no chapter → the chip sits where the card would be. 设置 → 界面 → 「下一步便签」 hides it.
      Placement: a per-scene anchor, then pushed down / narrowed until it covers no button or HUD pill.
   2. DAILY GOALS + CHEST, merged into the 委托板 (js/dailies.js): 3 small goals each morning on top of the
      residents' requests, drawn from what is unlocked (UnlockGuide states) — one 钓鱼, one 生活, one 出门 goal.
      Seeded per save + game day through V6N.rng (reloading never re-rolls; the chest contents too). All three
      done → a chest on the board: coins (scaled by zones × the V6-N difficulty caps), a material, a snack and,
      some days, a pearl. An unopened chest is opened for you at bedtime (nothing is lost).
   3. 今日收获: the evening card gets a day rating stamp (平静的一天 → 充实的一天 → 丰收日！ → 大丰收！ → 传奇的一天！),
      a good-day streak, the best catch with its picture, catches by rarity, today's goals, and skill XP when V7-C's
      Skills2 exists (Skills2.dayGains() → [{ name, xp, lv? }], or a diff of Skills2.snapshot() → { id: { name, xp, lv } }).
   4. 里程碑 (#panel-ms): free lifetime reward tracks (钓鱼 / 潜水 / 育苗 / 访客 / 赚钱 / 图鉴 / 每日目标), nodes on a path
      (claimed / ready / locked); rewards are coins, pearls, items / decor, wardrobe pieces and titles for 团子.
      Reached from 更多, the 任务 panel and the chip. A second tab lists achievements with their new rewards.
   5. ACHIEVEMENT REWARDS: every achievement (V3HAch.defs()) also has a small claimable bonus (coins + an item);
      its old pearls stay automatic. A count badge on 任务 / 更多 shows rewards waiting.
   6. NO NAGGING: V7-E toasts (and the 委托板's progress toasts) go through Goals7.say(): messages from one event
      collapse into one toast; while fishing a fight, diving, in a cutscene / dialogue, asleep or travelling they
      wait, and only the two most important are shown afterwards.
   OLD SAVES (no gs.goals7): lifetime totals are rebuilt from the existing stats (catches, dives, fry, codex; coins
   earned ≈ coins held + the aquarium's income; visitors = the public aquarium's total). Milestones and achievements
   already passed are CLAIMABLE, not silently marked claimed: titles, decor and clothes are one-off collectibles a
   long-time player should not miss, opening the panel to a row of ready nodes is the moment this feature is for,
   and the currency in the whole track is bounded (≈60 pearls + a few thousand coins over every milestone, paid once)
   — V6-N's caps limit repeatable daily income, which this is not. One toast on the first load points to the panel.
   State: gs.goals7 (SaveSystem hooks, js/day.js pattern) = { v, chip, old, day: { d, list, chest, rw, ... },
     today: { d, best, bred0, sk0 }, ms: { id: day }, ach: { id: day }, seen: { id: 1 }, titles: { id: day }, title,
     life: { coins, visitors, chests, days }, rate: { day, streak, best, hist: [{ d, t }] }, last, intro }
   ========================================================================== */

if (typeof _ICON_BODIES !== 'undefined') {
  const D = ' fill="currentColor" fill-opacity=".2"';
  if (!_ICON_BODIES.chest) _ICON_BODIES.chest = `<path${D} d="M3.5 11h17v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z"/><path d="M3.5 11h17v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z"/><path d="M3.5 11V9.5a5 5 0 0 1 5-5h7a5 5 0 0 1 5 5V11"/><path d="M10.4 11v3.2h3.2V11M8.4 4.8V11M15.6 4.8V11"/>`;
  if (!_ICON_BODIES.flag) _ICON_BODIES.flag = `<path d="M5.5 21V3.5"/><path${D} d="M5.5 4h12.5l-2.6 4 2.6 4H5.5"/><path d="M5.5 4h12.5l-2.6 4 2.6 4H5.5"/>`;
  if (!_ICON_BODIES.mask) _ICON_BODIES.mask = `<path${D} d="M3.5 9.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3.5a3 3 0 0 1-3 3h-2.2l-1.8-2h-3l-1.8 2H6.5a3 3 0 0 1-3-3z"/><path d="M3.5 9.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3.5a3 3 0 0 1-3 3h-2.2l-1.8-2h-3l-1.8 2H6.5a3 3 0 0 1-3-3z"/><path d="M20.5 10.5h1.5v-5"/>`;
}

/* ---------- tables ---------- */
const G7_GOAL_N = 3;
const G7_CHEST = { base: 40, perZone: 15, pearl: 0.25, snack: { item: 'energy_bar', n: 1 } };
/** Chest materials (weight w). V7-D / V7-A can add theirs with Goals7.addChestItem({ item, n, w }). */
const G7_CHEST_MATS = [{ item: 'fish_food', n: 3, w: 3 }, { item: 'brine_shrimp', n: 4, w: 2 }, { item: 'lucky_bait', n: 1, w: 1 }];
const G7_RATINGS = [
  { min: 0, name: '平静的一天', sub: '海风很舒服，慢慢来' },
  { min: 6, name: '充实的一天', sub: '一点一点，都是收获' },
  { min: 16, name: '丰收日！', sub: '鱼篓沉甸甸的' },
  { min: 30, name: '大丰收！', sub: '胡子都翘起来啦' },
  { min: 55, name: '传奇的一天！', sub: '外公听了也要拍手' },
];
const G7_GOOD = 1; // a 「好日子」 for the streak: 充实 or better
const G7_RAR = ['common', 'uncommon', 'rare', 'legendary'];
const G7_RAR_PTS = { common: 1, uncommon: 2, rare: 5, legendary: 15 };
const G7_TITLES = {
  hundred: '百鱼猫', angler: '海边钓神', legend_angler: '传说钓手', diver: '浪花潜手', abyss: '深海来客',
  nursery: '育苗能手', breeder: '繁育大师', popular: '人气馆长', curator: '名馆之主', saver: '小有积蓄',
  rich_cat: '海边富猫', naturalist: '小小博物家', encyclopedia: '海洋百科', heir: '外公的接班人',
  diligent: '勤快小猫', daily_star: '每日之星',
};
/* Milestone tracks: lifetime totals → rewards. [threshold, [reward…]]; a reward is
   { coins } | { pearls } | { item, n } | { wear: wardrobe id } | { title: G7_TITLES id }. */
const G7_TRACKS = [
  { id: 'catch', name: '钓鱼', icon: 'fishing', verb: '累计钓到', unit: '条', val: gs => (gs.stats && gs.stats.caught) || 0,
    steps: [[10, [{ coins: 100 }, { item: 'fish_food', n: 3 }]], [50, [{ wear: 'bucket' }]], [100, [{ title: 'hundred' }, { pearls: 1 }]], [250, [{ wear: 'vest' }, { coins: 300 }]],
      [500, [{ title: 'angler' }, { pearls: 3 }]], [1000, [{ item: 'deco_driftwood' }, { pearls: 3 }]], [2000, [{ title: 'legend_angler' }, { pearls: 6 }]]] },
  { id: 'dive', name: '潜水', icon: 'mask', verb: '累计潜水', unit: '次', val: gs => (gs.story && gs.story.dive && gs.story.dive.dives) || 0,
    steps: [[3, [{ item: 'energy_bar', n: 2 }]], [10, [{ wear: 'shades' }]], [30, [{ title: 'diver' }, { pearls: 1 }]], [75, [{ item: 'deco_diver' }, { coins: 300 }]], [150, [{ title: 'abyss' }, { pearls: 3 }]]] },
  { id: 'fry', name: '育苗', icon: 'fry', verb: '养大鱼苗', unit: '条', val: gs => (gs.stats && gs.stats.bred) || 0,
    steps: [[1, [{ item: 'brine_shrimp', n: 5 }]], [5, [{ item: 'deco_moss' }, { coins: 150 }]], [20, [{ title: 'nursery' }, { pearls: 1 }]], [50, [{ item: 'breed_boost', n: 2 }, { coins: 400 }]], [100, [{ title: 'breeder' }, { pearls: 4 }]]] },
  { id: 'visit', name: '访客', icon: 'people', verb: '接待访客', unit: '位', val: gs => Goals7.lifeVisitors(gs),
    steps: [[50, [{ coins: 120 }]], [300, [{ wear: 'bowtie' }]], [1000, [{ item: 'deco_anemone' }, { title: 'popular' }]], [3000, [{ item: 'deco_arch' }, { pearls: 2 }]], [10000, [{ title: 'curator' }, { pearls: 5 }]]] },
  { id: 'coins', name: '赚钱', icon: 'coin', verb: '累计赚到', unit: '金币', val: gs => Goals7.lifeCoins(gs),
    steps: [[1000, [{ item: 'lucky_bait', n: 1 }, { item: 'fish_food', n: 3 }]], [5000, [{ title: 'saver' }, { pearls: 1 }]], [20000, [{ item: 'deco_lantern' }, { coins: 500 }]], [50000, [{ title: 'rich_cat' }, { pearls: 3 }]], [150000, [{ item: 'deco_chest' }, { pearls: 5 }]]] },
  { id: 'codex', name: '图鉴', icon: 'codex', verb: '图鉴完成', unit: '%', val: gs => Goals7.codexPct(gs),
    steps: [[10, [{ coins: 150 }]], [25, [{ title: 'naturalist' }, { item: 'deco_fern' }]], [50, [{ item: 'deco_clam' }, { pearls: 2 }]], [75, [{ title: 'encyclopedia' }, { pearls: 4 }]], [100, [{ title: 'heir' }, { pearls: 8 }]]] },
  { id: 'goals', name: '每日目标', icon: 'chest', verb: '打开宝箱', unit: '天', val: gs => (Goals7.st(gs) || { life: {} }).life.chests || 0,
    steps: [[3, [{ item: 'energy_bar', n: 1 }, { coins: 80 }]], [10, [{ title: 'diligent' }, { pearls: 1 }]], [30, [{ wear: 'souhat' }]], [60, [{ wear: 'sailor' }, { pearls: 2 }]], [100, [{ title: 'daily_star' }, { pearls: 5 }]]] },
];
/** Achievement bonus: coins by the achievement's pearl tier + an item by its group (the pearls stay automatic). */
const G7_ACH_ITEM = { base: { item: 'fish_food', n: 2 }, codex: { item: 'lucky_bait', n: 1 }, sea: { item: 'energy_bar', n: 1 }, town: { item: 'brine_shrimp', n: 3 }, aqua: { item: 'fish_food', n: 3 } };

const _g7Night = () => { try { const m = Clock.state().minute; return m >= 1140 || m < CLOCK_DAY_START; } catch (e) { return false; } };
/* The goal pool. cat: one goal per category (钓鱼 / 生活 / 出门) when possible; ok(gs, c) → available today
   (c.U = UnlockGuide states); make(rng, gs, c) → { goal, text, short, … }; ev: the Goals7.hit() key that advances it
   (match(goal, arg) filters); poll(gs): a counter read every second instead (progress = value − value at seeding). */
const G7_POOL = [
  { k: 'catch_n', cat: 'fish', icon: 'fishing', w: 4, ev: 'catch',
    make: r => { const n = 4 + Math.floor(r() * 3); return { goal: n, text: `钓 ${n} 条鱼`, short: `钓 ${n} 条鱼` }; } },
  { k: 'catch_type', cat: 'fish', icon: 'fish', w: 3, ev: 'catch', ok: (gs, c) => c.species.length > 0,
    make: (r, gs, c) => {
      const L0 = c.species.filter(id => !c.reqTypes.includes(id)), L = L0.length ? L0 : c.species;
      const t = L.includes(1) && r() < 0.35 ? 1 : L[Math.floor(r() * L.length)], nm = FISH_TYPES[t].name;
      return { goal: 1, type: t, text: `钓 1 条${nm}`, short: `钓一条${nm}` };
    },
    match: (g, fish) => !!fish && fish.type === g.type },
  { k: 'catch_rare', cat: 'fish', icon: 'sparkle', w: 2, ev: 'catch', ok: (gs, c) => c.hasUnc,
    make: () => ({ goal: 1, text: '钓 1 条「少见」或更稀有的鱼', short: '钓一条少见的鱼' }),
    match: (g, fish) => !!(fish && fish.def && fish.def.rarity && fish.def.rarity !== 'common') },
  { k: 'catch_night', cat: 'fish', icon: 'night', w: 1, ev: 'catch',
    make: () => ({ goal: 1, text: '天黑以后（19:00 起）钓 1 条鱼', short: '夜里钓一条鱼' }), match: () => _g7Night() },
  { k: 'bubble', cat: 'fish', icon: 'wave', w: 2, ev: 'bubble', ok: (gs, c) => c.U.bubble === 'done',
    make: () => ({ goal: 2, text: '用泡泡网带回 2 条鱼', short: '泡泡网带回 2 条鱼' }) },
  { k: 'troll', cat: 'fish', icon: 'boat', w: 2, ev: 'troll', ok: gs => (gs.unlockedZones || []).includes('offshore') && typeof Boat !== 'undefined' && Boat.repaired(gs),
    make: () => ({ goal: 1, text: '开小鲸号去远洋拖钓一次', short: '远洋拖钓一次' }) },
  { k: 'dive_photo', cat: 'out', icon: 'camera', w: 3, ev: 'divephoto', ok: (gs, c) => c.canDive,
    make: () => ({ goal: 2, text: '潜水时给鱼拍 2 张照片', short: '潜水拍 2 张鱼' }) },
  { k: 'dive_once', cat: 'out', icon: 'mask', w: 2, ok: (gs, c) => c.canDive, poll: gs => (gs.today && gs.today.dives) || 0,
    make: () => ({ goal: 1, text: '去海里潜一次水', short: '潜一次水' }) },
  { k: 'harbor', cat: 'out', icon: 'lighthouse', w: 2, ev: 'scene:harbor', ok: (gs, c) => c.U.harbor === 'done',
    make: () => ({ goal: 1, text: '去猫邻港湾逛一逛', short: '去港湾逛逛' }) },
  { k: 'harbor_talk', cat: 'out', icon: 'heart', w: 2, ev: 'htalk', ok: (gs, c) => c.U.harbor === 'done',
    make: () => ({ goal: 1, text: '和一位港湾邻居聊聊天', short: '和港湾邻居聊天' }) },
  { k: 'photo', cat: 'out', icon: 'camera', w: 2, ev: 'photo',
    make: () => ({ goal: 1, text: '拍一张照片（在哪儿拍都行）', short: '拍一张照片' }) },
  { k: 'market', cat: 'out', icon: 'market', w: 1, ev: 'scene:aqua',
    make: () => ({ goal: 1, text: '去水族市场看看今天的行情', short: '去水族市场看看' }) },
  { k: 'feed', cat: 'life', icon: 'feed', w: 3, ok: gs => (gs.tankFish || []).length > 0,
    poll: gs => { try { return typeof Aquarium !== 'undefined' && gs.tank ? (Aquarium.today(gs).fed || 0) : 0; } catch (e) { return 0; } },
    make: () => ({ goal: 2, text: '给鱼缸里的鱼喂 2 次食', short: '喂 2 次鱼' }) },
  { k: 'clean', cat: 'life', icon: 'sparkle', w: 2, ev: 'clean', ok: gs => !!gs.tank,
    make: () => ({ goal: 1, text: '把鱼缸擦干净一次', short: '擦一次鱼缸' }) },
  { k: 'sell', cat: 'life', icon: 'coin', w: 3, ev: 'sell',
    make: r => { const n = 2 + Math.floor(r() * 2); return { goal: n, text: `卖出 ${n} 条鱼`, short: `卖 ${n} 条鱼` }; } },
  { k: 'daily', cat: 'life', icon: 'board', w: 2, ev: 'daily', ok: (gs, c) => c.reqOpen > 0,
    make: () => ({ goal: 1, text: '完成 1 个居民委托', short: '完成一个委托' }) },
  { k: 'fry', cat: 'life', icon: 'shrimp', w: 2, ev: 'fry', ok: gs => ((gs.breedRoom && gs.breedRoom.fry) || []).length > 0,
    make: () => ({ goal: 3, text: '给鱼苗喂 3 次丰年虾', short: '喂鱼苗 3 次' }) },
  { k: 'exercise', cat: 'life', icon: 'stamina', w: 1, ev: 'exercise', ok: gs => !(gs.today && gs.today.exercised),
    make: () => ({ goal: 1, text: '在家里的跑步机上锻炼一次', short: '锻炼一次' }) },
];
const G7_CATS = ['fish', 'life', 'out'];

/* ==========================================================================
   STATE, REWARDS, TOASTS
   ========================================================================== */
const Goals7 = {
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  day() { try { return Clock.state().day || 1; } catch (e) { return 1; } },
  st(gs = this.gs()) {
    if (!gs) return null;
    const g = gs.goals7 && typeof gs.goals7 === 'object' && !Array.isArray(gs.goals7) ? gs.goals7 : (gs.goals7 = {});
    g.v = 1;
    if (typeof g.chip !== 'boolean') g.chip = true;
    for (const k of ['ms', 'ach', 'seen', 'titles']) if (!g[k] || typeof g[k] !== 'object' || Array.isArray(g[k])) g[k] = {};
    if (g.title && !G7_TITLES[g.title]) g.title = null;
    const L = g.life && typeof g.life === 'object' ? g.life : (g.life = {});
    for (const k of ['coins', 'visitors', 'chests', 'days']) L[k] = Math.max(0, Math.floor(Number(L[k]) || 0));
    const R = g.rate && typeof g.rate === 'object' ? g.rate : (g.rate = {});
    for (const k of ['day', 'streak', 'best']) R[k] = Math.max(0, Math.floor(Number(R[k]) || 0));
    if (!Array.isArray(R.hist)) R.hist = [];
    if (g.day && (typeof g.day !== 'object' || !Array.isArray(g.day.list))) g.day = null;
    if (g.today && typeof g.today !== 'object') g.today = null;
    return g;
  },
  save() { try { Game._requestAutosave?.(); } catch (e) { /* */ } },
  active(gs = this.gs()) { return !!(gs && gs.story && gs.story.done); },

  /* ---------- lifetime totals ---------- */
  _liveVisitors(gs) {
    try {
      if (typeof Expo !== 'undefined' && Expo.isOpen(gs)) return Expo.today(gs).visitors || 0;
      return typeof Aquarium !== 'undefined' && gs.tank ? (Aquarium.today(gs).visitors || 0) : 0;
    } catch (e) { return 0; }
  },
  lifeVisitors(gs = this.gs()) { const g = this.st(gs); return g ? g.life.visitors + this._liveVisitors(gs) : 0; },
  lifeCoins(gs = this.gs()) { const g = this.st(gs); return g ? g.life.coins + Math.max(0, Math.floor((gs.today && gs.today.coinsEarned) || 0)) : 0; },
  codexPct(gs = this.gs()) {
    try { const T = V3HAch.total(); return T ? Math.floor(V3HAch.species(gs) / T * 100) : 0; } catch (e) { return 0; }
  },

  /* ---------- rewards ---------- */
  rwText(r) {
    if (r.coins) return `${r.coins} 金币`;
    if (r.pearls) return `珍珠 ×${r.pearls}`;
    if (r.title) return `称号「${G7_TITLES[r.title] || r.title}」`;
    if (r.wear) { const it = typeof Wardrobe !== 'undefined' ? Wardrobe.item(r.wear) : null; return `衣服「${it ? it.name : r.wear}」`; }
    if (r.item) return `${typeof V3H !== 'undefined' ? V3H.itemName(r.item) : r.item}${r.n > 1 ? ' ×' + r.n : ''}`;
    return '';
  },
  rwIcon(r) {
    if (r.coins) return 'coin'; if (r.pearls) return 'pearl'; if (r.title) return 'medal'; if (r.wear) return 'hanger';
    if (r.item) return /^deco_/.test(r.item) ? 'coral' : ((typeof ICON_FOR !== 'undefined' && ICON_FOR[r.item]) || 'gift');
    return 'gift';
  },
  rwChips(list) { return list.map(r => `<span class="v7e-rw">${icon(this.rwIcon(r), 14)}${_esc(this.rwText(r))}</span>`).join(''); },
  /** Hand out [{coins}|{pearls}|{item,n}|{wear}|{title}] → { text, html }. Owned clothes turn into coins. */
  give(list, gs = this.gs()) {
    const g = this.st(gs), words = [], chips = [], rest = [];
    for (const r of list || []) {
      if (r.title) {
        if (!g.titles[r.title]) g.titles[r.title] = this.day();
        g.title = r.title; // the newest title is worn (switch in 里程碑)
        words.push(this.rwText(r)); chips.push(`<span>${icon('medal', 18)}${_esc(this.rwText(r))}</span>`);
      } else if (r.wear) {
        const W = typeof Wardrobe !== 'undefined' ? Wardrobe : null, it = W && W.item(r.wear);
        if (it && !W.owned(r.wear)) { W.grant(r.wear, '里程碑奖励', true); words.push(this.rwText(r)); chips.push(`<span>${icon('hanger', 18)}${_esc(this.rwText(r))}</span>`); }
        else rest.push({ coins: Math.max(100, Math.round(((it && it.unlock && it.unlock.price) || 300) * 0.6 / 10) * 10) });
      } else rest.push(r);
    }
    let rw = { text: '', html: '' };
    try { if (typeof V3H !== 'undefined' && V3H.reward) rw = V3H.reward(rest, gs); } catch (e) { console.warn('V7-E reward', e); }
    if (!rw.text && rest.length && (typeof V3H === 'undefined' || !V3H.reward)) for (const r of rest) { if (r.coins) gs.coins += r.coins; if (r.pearls) gs.pearls = (gs.pearls || 0) + r.pearls; }
    try { UIManager.updateHUD?.(); } catch (e) { /* */ }
    return { text: [...words, rw.text].filter(Boolean).join('、'), html: chips.join('') + (rw.html || '') };
  },

  /* ---------- toasts: one per event, never during a fight / dive / cutscene ---------- */
  _pend: [], _q: [], _pendT: 0,
  /** True while a toast would interrupt something: a fish on the line, a dive, a cutscene / dialogue, sleep, travel. */
  busy() {
    if (typeof Game === 'undefined' || !Game.state || Game._sleeping || Game._p5Busy) return true;
    if (Game.scene === 'dive') return true;
    const f = Game.fishing;
    if (Game.scene === 'fishing' && f && f.state && !['idle', 'wait', 'charge', 'cast'].includes(f.state)) return true;
    try { if (typeof StoryChapters !== 'undefined' && StoryChapters.busy()) return true; } catch (e) { /* */ }
    const m = document.getElementById('p5-modal'); if (m && !m.classList.contains('hidden')) return true;
    if (typeof PhotoMode !== 'undefined' && PhotoMode.on) return true;
    const ts = document.getElementById('title-screen'); if (ts && !ts.classList.contains('hidden')) return true;
    return false;
  },
  /** Queue a toast. Messages said in the same tick collapse into one (the most important, plus a second big one). */
  say(text, o = {}) {
    if (!text) return;
    this._pend.push({ text: String(text), pri: o.pri ?? 2, type: o.type || 'achievement', short: o.short || '', key: o.key || '' });
    if (!this._pendT) this._pendT = setTimeout(() => { this._pendT = 0; this._collapse(); }, 0);
  },
  _collapse() {
    const P = this._pend.splice(0); if (!P.length) return;
    P.sort((a, b) => b.pri - a.pri);
    const top = P[0], second = P.slice(1).find(m => m.pri >= 3 && (!m.key || m.key !== top.key)); // a different kind of news only
    const text = second ? `${top.text}　${second.short || second.text}` : top.text;
    if (!this._q.some(m => m.text === text)) this._q.push({ text, pri: top.pri, type: top.type });
    this._drain();
  },
  _drain() {
    if (!this._q.length || this.busy()) return;
    // after a busy stretch: the two most important; plain progress lines (pri < 2) only when nothing bigger waits —
    // they are on the board / chip anyway
    let out = this._q.splice(0);
    if (out.length > 1) { const big = out.filter(m => m.pri >= 2).sort((a, b) => b.pri - a.pri); out = big.length ? big.slice(0, 2) : out.slice(-1); }
    out.forEach((m, i) => setTimeout(() => { try { Game.notify(m.text, m.type); } catch (e) { /* */ } }, i * 900));
  },
  /** Run fn with Game.notify routed through say() (the 委托板's own toasts join the same queue). */
  _quietly(fn, ctx, args) {
    if (typeof Game === 'undefined' || !Game.notify || Game.notify._g7) return fn.apply(ctx, args);
    const orig = Game.notify;
    const f = (msg, type) => this.say(msg, { pri: type === 'achievement' ? 3 : 1, type: type || 'info', short: String(msg).split('！')[0], key: 'req' });
    f._g7 = 1; Game.notify = f;
    try { return fn.apply(ctx, args); } finally { Game.notify = orig; }
  },
};

/* ==========================================================================
   2. DAILY GOALS + CHEST
   ========================================================================== */
Object.assign(Goals7, {
  _rng(key, gs) {
    if (typeof V6N !== 'undefined' && V6N.rng) return V6N.rng(key, gs);
    let s = 0; const str = `${key}|${(typeof Game !== 'undefined' && Game.slotId) || 1}`;
    for (let i = 0; i < str.length; i++) s = (Math.imul(s, 31) + str.charCodeAt(i)) | 0;
    s = s || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  },
  _ctx(gs) {
    const U = {};
    try { if (typeof UnlockGuide !== 'undefined') for (const x of UnlockGuide.list(gs)) U[x.id] = x.state; } catch (e) { /* guide optional */ }
    const zones = typeof Dailies !== 'undefined' ? Dailies._zones(gs) : (gs.unlockedZones || ['river']);
    let species = []; try { species = typeof Dailies !== 'undefined' ? Dailies._species(gs, zones) : []; } catch (e) { /* */ }
    let reqs = []; try { reqs = typeof Dailies !== 'undefined' && Dailies.active(gs) ? Dailies.ensure(gs).list : []; } catch (e) { /* */ }
    const canDive = U.dive === 'done' || !!(gs.story && gs.story.done);
    return { U, zones, species, hasUnc: species.some(id => FISH_TYPES[id] && FISH_TYPES[id].rarity === 'uncommon'), canDive,
      reqTypes: reqs.filter(r => r.kind === 'catch' && r.type).map(r => r.type), reqOpen: reqs.filter(r => !r.done).length };
  },
  /** Today's goals: seeded from the save's seed + the game day (a reload rolls the same three). */
  generate(gs, d) {
    const r = this._rng(`g7goals|${d}`, gs), c = this._ctx(gs);
    const avail = G7_POOL.filter(p => { try { return !p.ok || p.ok(gs, c); } catch (e) { return false; } });
    const pickW = L => { const tot = L.reduce((s, p) => s + p.w, 0); let x = r() * tot; for (const p of L) { x -= p.w; if (x <= 0) return p; } return L[L.length - 1]; };
    const out = [], used = new Set();
    for (const cat of G7_CATS) { const L = avail.filter(p => p.cat === cat && !used.has(p.k)); if (L.length) { const p = pickW(L); used.add(p.k); out.push(p); } }
    while (out.length < G7_GOAL_N) { const L = avail.filter(p => !used.has(p.k)); if (!L.length) break; const p = pickW(L); used.add(p.k); out.push(p); }
    return out.slice(0, G7_GOAL_N).map((p, i) => {
      const m = p.make(r, gs, c);
      const goal = { id: `${d}-${i}`, k: p.k, icon: p.icon, cur: 0, done: false, ...m };
      if (p.poll) goal.base = p.poll(gs);
      return goal;
    });
  },
  /** The day record (seeds a new day). Null before the tutorial ends. */
  ensureDay(gs = this.gs()) {
    const g = this.st(gs); if (!g || !this.active(gs)) return null;
    const d = this.day();
    if (!g.day || g.day.d !== d) {
      g.day = { d, list: this.generate(gs, d), chest: 'locked', rw: null };
      this.newToday(gs);
      this.save();
    }
    if (!g.today || g.today.d !== d) this.newToday(gs);
    return g.day;
  },
  /** Per-day tracking for 今日收获 (best catch, fry raised, skill XP at the start of the day). */
  newToday(gs = this.gs()) {
    const g = this.st(gs); if (!g) return;
    g.today = { d: this.day(), best: null, bred0: (gs.stats && gs.stats.bred) || 0, sk0: this.skillSnap() };
  },
  goals(gs = this.gs()) { const d = this.ensureDay(gs); return d ? d.list : []; },
  doneN(gs = this.gs()) { return this.goals(gs).filter(x => x.done).length; },
  def(k) { return G7_POOL.find(p => p.k === k) || null; },
  /** An event advanced something: catch / sell / photo / scene:<id> / … (see the wiring at the bottom). */
  hit(ev, n = 1, arg) {
    const gs = this.gs(), d = this.ensureDay(gs); if (!d) return;
    for (const x of d.list) {
      if (x.done) continue;
      const p = this.def(x.k); if (!p || p.ev !== ev) continue;
      try { if (p.match && !p.match(x, arg)) continue; } catch (e) { continue; }
      this.progress(x, x.cur + n);
    }
  },
  /** Counters read every second (feeding, dives). */
  poll(gs = this.gs()) {
    const d = this.ensureDay(gs); if (!d) return;
    for (const x of d.list) {
      if (x.done) continue;
      const p = this.def(x.k); if (!p || !p.poll) continue;
      let v = 0; try { v = p.poll(gs); } catch (e) { continue; }
      if (!Number.isFinite(x.base) || v < x.base) x.base = Math.min(Number.isFinite(x.base) ? x.base : v, v);
      const cur = Math.max(x.cur, v - x.base);
      if (cur > x.cur) this.progress(x, cur);
    }
  },
  progress(x, cur) {
    const gs = this.gs(), d = this.ensureDay(gs); if (!d) return;
    x.cur = Math.min(x.goal, Math.max(0, cur));
    if (x.cur >= x.goal && !x.done) {
      x.done = true; x.doneAt = Clock.state().minute;
      const n = d.list.filter(y => y.done).length;
      if (n >= d.list.length && d.chest === 'locked') {
        d.chest = 'ready';
        AudioManager.sfxAchievement?.();
        this.say(`今日目标全部完成！去委托板打开宝箱吧`, { pri: 4, short: '今日宝箱可以开啦', key: 'goal' });
      } else {
        AudioManager.sfxCoin?.();
        this.say(`今日目标 ✓ ${x.short || x.text}（${n}/${d.list.length}）`, { pri: 3, short: `今日目标 ${n}/${d.list.length}`, key: 'goal' });
      }
    }
    this.save(); this.syncBoard();
  },
  chestReady(gs = this.gs()) { const g = this.st(gs); return !!(g && g.day && g.day.d === this.day() && g.day.chest === 'ready'); },
  /** What today's chest holds (seeded by day: reopening a reload gives the same). */
  chestRoll(gs = this.gs(), d = this.day()) {
    const r = this._rng(`g7chest|${d}`, gs), zones = typeof Dailies !== 'undefined' ? Dailies._zones(gs).length : 1;
    let caps = 1; try { caps = typeof V6N !== 'undefined' ? V6N.diff(gs).caps : 1; } catch (e) { /* */ }
    const coins = Math.max(10, Math.round((G7_CHEST.base + G7_CHEST.perZone * zones) * caps / 10) * 10);
    const mats = G7_CHEST_MATS.filter(m => !m.need || m.need(gs)), tot = mats.reduce((s, m) => s + (m.w || 1), 0);
    let x = r() * tot, mat = mats[0]; for (const m of mats) { x -= (m.w || 1); if (x <= 0) { mat = m; break; } }
    const list = [{ coins }];
    if (mat) list.push({ item: mat.item, n: mat.n || 1 });
    if (G7_CHEST.snack) list.push({ ...G7_CHEST.snack });
    if (r() < G7_CHEST.pearl) list.push({ pearls: 1 });
    return list;
  },
  /** Open today's chest (quiet: at bedtime, no animation). → the reward list, or null. */
  openChest(quiet) {
    const gs = this.gs(), g = this.st(gs), d = g && g.day; if (!d || d.chest !== 'ready') return null;
    const list = this.chestRoll(gs, d.d), out = this.give(list, gs);
    d.chest = 'open'; d.rw = list; d.rwText = out.text; d.auto = !!quiet;
    g.life.chests++;
    if (!quiet) { this._anim = performance.now() + 1800; AudioManager.sfxAchievement?.(); AudioManager.sfxCoin?.(); }
    this.save(); this.syncBoardBtn(); this.tickBadges();
    // the board shows the lid opening now (its HTML stays the same while the animation runs), then rests open
    try { if (UIManager.active === 'dailies') UIManager.refresh('dailies'); } catch (e) { /* */ }
    setTimeout(() => { if (UIManager.active === 'dailies') UIManager.refresh('dailies'); }, 1900);
    return list;
  },
  addChestItem(m) { if (m && m.item && !G7_CHEST_MATS.some(x => x.item === m.item)) G7_CHEST_MATS.push({ n: 1, w: 1, ...m }); },

  /* ---------- 委托板 markup ---------- */
  chestSVG() {
    return `<svg class="v7e-chest-svg" viewBox="0 0 72 64" aria-hidden="true">
      <g class="v7e-ch-rays"><path d="M36 4v8M18 10l5 6M54 10l-5 6M8 24h8M56 24h8"/></g>
      <ellipse cx="36" cy="58" rx="26" ry="4" fill="rgba(0,0,0,.22)"/>
      <g class="v7e-ch-base"><rect x="10" y="30" width="52" height="26" rx="4" fill="#b36a32"/><rect x="10" y="30" width="52" height="7" fill="#8c4e22"/>
        <rect x="18" y="30" width="6" height="26" fill="#ffcf5a"/><rect x="48" y="30" width="6" height="26" fill="#ffcf5a"/>
        <rect x="31" y="34" width="10" height="11" rx="2" fill="#ffe08a" stroke="#8c4e22" stroke-width="1.5"/><circle cx="36" cy="39" r="1.8" fill="#8c4e22"/></g>
      <g class="v7e-ch-glow"><ellipse cx="36" cy="31" rx="20" ry="5" fill="#fff4c4"/></g>
      <g class="v7e-ch-lid"><path d="M10 31V24a12 12 0 0 1 12-12h28a12 12 0 0 1 12 12v7z" fill="#c97c3c"/><path d="M10 31h52" stroke="#8c4e22" stroke-width="2"/>
        <rect x="18" y="12.5" width="6" height="18.5" fill="#ffcf5a"/><rect x="48" y="12.5" width="6" height="18.5" fill="#ffcf5a"/></g>
    </svg>`;
  },
  rowHTML(x) {
    const pct = Math.round(Math.min(1, x.cur / (x.goal || 1)) * 100);
    return `<div class="v7e-g-row${x.done ? ' done' : ''}"><span class="v7e-g-ic">${icon(x.done ? 'check' : x.icon, 15)}</span><span class="v7e-g-t">${_esc(x.text)}</span>
      <span class="v7e-g-bar"><i style="width:${pct}%"></i></span><span class="v7e-g-n">${x.done ? '✓' : `${Math.min(x.cur, x.goal)}/${x.goal}`}</span></div>`;
  },
  boardCardHTML(gs = this.gs()) {
    const d = this.ensureDay(gs); if (!d) return '';
    const n = d.list.filter(x => x.done).length, all = d.list.length;
    const anim = this._anim && performance.now() < this._anim;
    const st = d.chest === 'open' ? (anim ? 'opening' : 'open') : d.chest;
    let box;
    if (d.chest === 'ready') box = `<button type="button" class="btn btn-primary v7e-chest-btn" onclick="Goals7.openChest()">${icon('gift', 16)}打开宝箱</button>`;
    else if (d.chest === 'open') box = `<small class="v7e-chest-cap">${anim ? '哇！' : d.auto ? '睡前自动收下了' : '已打开'}</small>`;
    else box = `<small class="v7e-chest-cap">还差 ${all - n} 个</small>`;
    const rw = d.chest === 'open' && d.rw ? `<div class="v7e-chest-rw">${this.rwChips(d.rw)}</div>` : '';
    return `<div class="v7e-goals v7e-c-${st}" data-g7day="${d.d}">
      <div class="v7e-g-head"><b>${icon('star', 16)}今日小目标</b><small>做完 ${all} 个开宝箱 · 明早 6:00 换新</small><span class="v7e-g-cnt">${n}/${all}</span></div>
      <div class="v7e-g-body"><div class="v7e-g-list">${d.list.map(x => this.rowHTML(x)).join('')}</div>
        <div class="v7e-chest">${this.chestSVG()}${box}</div></div>${rw}</div>`;
  },
  questRowsHTML(gs = this.gs()) {
    const d = this.ensureDay(gs); if (!d) return '';
    const n = d.list.filter(x => x.done).length;
    return `<div class="v7e-ql-goals"><div class="v7e-ql-h">${icon('star', 14)}今日小目标 <span class="ql-prog">${n}/${d.list.length}</span>${d.chest === 'ready' ? `<span class="v7e-ql-chest">${icon('chest', 14)}宝箱可以开了</span>` : d.chest === 'open' ? `<span class="v7e-ql-chest done">${icon('check', 14)}宝箱已开</span>` : ''}</div>
      ${d.list.map(x => `<div class="v4b-row${x.done ? ' done' : ''}"><span class="v4b-rt">${icon(x.done ? 'check' : x.icon, 14)}${_esc(x.text)}</span><span class="v4b-rn">${x.done ? '完成' : `${x.cur}/${x.goal}`}</span></div>`).join('')}</div>`;
  },
  /** Town board button: a glow while the chest waits. */
  syncBoard() {
    try {
      const b = document.getElementById('v4d-board-btn'); if (b) b.classList.toggle('v7e-chest-ready', this.chestReady());
      if (UIManager.active === 'dailies' && !(this._anim && performance.now() < this._anim)) UIManager.refresh('dailies');
    } catch (e) { /* */ }
  },
});

/* ==========================================================================
   3. 今日收获 — day rating, streak, best catch
   ========================================================================== */
Object.assign(Goals7, {
  _rank(c) { return (G7_RAR.indexOf(c.rarity) + 1) * 100000 + Math.round((c.cm || 0) * 10); },
  /** GameBus 'catch': remember the day's best fish (with its genome, for the picture). */
  noteCatch(fish) {
    const gs = this.gs(), g = this.st(gs); if (!g || !fish) return;
    if (!g.today || g.today.d !== this.day()) this.newToday(gs);
    const c = { type: fish.type, rarity: (fish.def && fish.def.rarity) || 'common', cm: Math.round((fish.lengthCm || 0) * 10) / 10 };
    if (g.today.best && this._rank(g.today.best) >= this._rank(c)) return;
    let genes = null; try { genes = typeof genomeOf === 'function' ? JSON.parse(JSON.stringify(genomeOf(fish))) : null; } catch (e) { /* */ }
    g.today.best = { ...c, genes, cv: fish.colorVariant || 'normal', lv: fish.level || 1, nick: fish.nick || '' };
  },
  /* V7-C skills, read softly: Skills2.dayGains() → [{ name, xp, lv }] or Skills2.snapshot() → { id: { name, xp, lv } }. */
  skillSnap() {
    if (typeof Skills2 === 'undefined' || !Skills2) return null;
    try {
      const s = typeof Skills2.snapshot === 'function' ? Skills2.snapshot() : null;
      if (!s || typeof s !== 'object') return null;
      const out = {};
      for (const [id, v] of Object.entries(s)) if (v && Number.isFinite(Number(v.xp))) out[id] = { name: String(v.name || id), xp: Number(v.xp), lv: Number(v.lv) || 0 };
      return out;
    } catch (e) { return null; }
  },
  skillGains(t) {
    if (typeof Skills2 === 'undefined' || !Skills2) return null;
    try {
      if (typeof Skills2.dayGains === 'function') {
        const L = Skills2.dayGains();
        if (Array.isArray(L)) return L.filter(x => x && Number(x.xp) > 0).map(x => ({ name: String(x.name || x.id || ''), xp: Math.round(Number(x.xp)), lv: Number(x.lv) || 0, up: !!x.up }));
      }
      const now = this.skillSnap(), was = t && t.sk0; if (!now) return null;
      return Object.entries(now).map(([id, v]) => { const w = was && was[id]; return { name: v.name, xp: Math.round(v.xp - (w ? w.xp : v.xp)), lv: v.lv, up: !!(w && v.lv > w.lv) }; }).filter(x => x.xp > 0);
    } catch (e) { return null; }
  },
  tierOf(score, legend) { let t = 0; G7_RATINGS.forEach((R, i) => { if (score >= R.min) t = i; }); return legend ? G7_RATINGS.length - 1 : t; },
  /** Close the books for `sum.day` (called from Game._p5Summary, before the night's autosave). Idempotent per day. */
  closeDay(sum) {
    const gs = this.gs(), g = this.st(gs); if (!g || !sum) return null;
    if (g.rate.day === sum.day && g.last && g.last.d === sum.day) return g.last;
    const t = g.today && g.today.d === sum.day ? g.today : null;
    const rar = { common: 0, uncommon: 0, rare: 0, legendary: 0 };
    for (const c of sum.catches || []) if (rar[c.rarity] != null) rar[c.rarity]++;
    let best = t && t.best ? t.best : null;
    if (!best) for (const c of sum.catches || []) if (!best || this._rank(c) > this._rank(best)) best = { type: c.type, rarity: c.rarity, cm: c.cm };
    const day = g.day && g.day.d === sum.day ? g.day : null;
    const goalsDone = day ? day.list.filter(x => x.done).length : 0, goalsAll = day ? day.list.length : 0;
    let reqs = 0; try { reqs = typeof Dailies !== 'undefined' ? Dailies.list().filter(r => r.done && r.doneDay === sum.day).length : 0; } catch (e) { /* */ }
    const bred = t ? Math.max(0, ((gs.stats && gs.stats.bred) || 0) - (t.bred0 || 0)) : 0;
    const dives = (gs.today && gs.today.day === sum.day && gs.today.dives) || 0;
    const visitors = this._liveVisitors(gs);
    const skills = this.skillGains(t);
    const xp = skills ? skills.reduce((s, x) => s + x.xp, 0) : 0;
    let score = 0;
    for (const k of G7_RAR) score += rar[k] * G7_RAR_PTS[k];
    score += (sum.newCodex || []).length * 3 + goalsDone * 2 + (day && day.chest === 'open' ? 3 : 0) + reqs * 2;
    score += Math.min(10, Math.floor((sum.coinsEarned || 0) / 150)) + bred + Math.min(5, dives) + Math.min(4, Math.floor(visitors / 25)) + Math.min(6, Math.floor(xp / 40));
    if (sum.kind === 'passout') score -= 4;
    score = Math.max(0, score);
    const tier = this.tierOf(score, rar.legendary > 0);
    const R = g.rate, good = tier >= G7_GOOD;
    R.streak = good ? (R.day === sum.day - 1 ? R.streak + 1 : 1) : 0;
    R.best = Math.max(R.best, R.streak);
    R.hist = [...R.hist.filter(h => h && h.d !== sum.day), { d: sum.day, t: tier }].slice(-7);
    R.day = sum.day;
    g.life.coins += Math.max(0, Math.floor(sum.coinsEarned || 0));
    g.life.visitors += visitors;
    g.life.days++;
    g.last = { d: sum.day, score, tier, rar, best, goalsDone, goalsAll, chest: day ? day.chest : null, chestAuto: !!(day && day.auto && day.chest === 'open'),
      chestRw: day && day.rw ? day.rw : null, reqs, bred, dives, visitors, skills, streak: R.streak, bestStreak: R.best, hist: R.hist.slice(), title: g.title };
    return g.last;
  },

  /* ---------- the evening card ---------- */
  rateHTML(H) {
    const R = G7_RATINGS[H.tier] || G7_RATINGS[0];
    const dots = H.hist.map(h => `<i class="${h.t >= G7_GOOD ? 'on' : ''}${h.d === H.d ? ' now' : ''}" title="${_esc(G7_RATINGS[h.t] ? G7_RATINGS[h.t].name : '')}"></i>`).join('');
    const streak = H.streak >= 2 ? `好日子连续 <b>${H.streak}</b> 天${H.bestStreak > H.streak ? ` · 最长 ${H.bestStreak} 天` : H.streak >= 3 ? ' · 新纪录！' : ''}`
      : H.tier >= G7_GOOD ? `好日子 <b>1</b> 天${H.bestStreak > 1 ? ` · 最长 ${H.bestStreak} 天` : ''}` : (H.bestStreak ? `最长连续好日子 ${H.bestStreak} 天` : '明天也会是好日子');
    return `<div class="v7e-rate v7e-t${H.tier}">
      <div class="v7e-stamp" role="img" aria-label="今日评价：${_esc(R.name)}"><span>${_esc(R.name)}</span></div>
      <div class="v7e-rate-sub">${_esc(R.sub)}</div>
      <div class="v7e-streak">${icon('star', 14)}<span>${streak}</span><span class="v7e-dots" aria-hidden="true">${dots}</span></div></div>`;
  },
  bestHTML(H) {
    const b = H.best; if (!b || !FISH_TYPES[b.type]) return '';
    const def = FISH_TYPES[b.type];
    let pic = '';
    try { pic = b.genes ? UIManager._fishThumbOf({ type: b.type, genes: b.genes, colorVariant: b.cv || 'normal', level: b.lv || 1 }, 176, 132, 'width:100%;height:100%;object-fit:contain;') : UIManager._fishPortrait(b.type); } catch (e) { try { pic = UIManager._fishPortrait(b.type); } catch (e2) { pic = ''; } }
    const rl = (typeof UI_RARITY_LABEL !== 'undefined' && UI_RARITY_LABEL[b.rarity]) || b.rarity;
    return `<div class="v7e-best r-${b.rarity}"><div class="v7e-best-pic">${pic}</div>
      <div class="v7e-best-t"><small>${icon('trophy', 13)}今日最佳</small><b>${_esc(b.nick || def.name)}</b><span>${b.cm ? `${b.cm} cm · ` : ''}<em class="ds-fish r-${b.rarity}">${_esc(rl)}</em></span></div></div>`;
  },
  decorateSummary(sum) {
    const H = sum && sum.v7e, card = document.querySelector('#p5-modal .p5-summary'); if (!H || !card || card.querySelector('.v7e-rate')) return;
    const g = this.st();
    const tt = card.querySelector('.ds-title'); if (tt && sum.kind !== 'passout') tt.textContent = '今日收获';
    const kick = card.querySelector('.ds-kicker'); if (kick && g && g.title && G7_TITLES[g.title]) kick.insertAdjacentHTML('beforeend', `<span class="v7e-ds-title">「${_esc(G7_TITLES[g.title])}」${_esc(sum.name || '')}</span>`);
    const head = card.querySelector('.ds-head'); if (head) head.insertAdjacentHTML('afterend', this.rateHTML(H) + this.bestHTML(H));
    const rows = [...card.querySelectorAll('.ds-body > .ds-row')], rowOf = k => rows.find(r => (r.querySelector('.ds-k') || {}).textContent === k);
    const fishRow = rowOf('今日渔获');
    if (fishRow && (sum.catches || []).length) {
      const L = (typeof UI_RARITY_LABEL !== 'undefined' && UI_RARITY_LABEL) || {};
      fishRow.insertAdjacentHTML('beforeend', `<div class="v7e-rar" aria-label="按稀有度">${G7_RAR.filter(k => H.rar[k]).map(k => `<span class="v7e-rar-k r-${k}"><i></i>${_esc(L[k] || k)} <b>${H.rar[k]}</b></span>`).join('')}</div>`);
    }
    const coinRow = rowOf('金币') || rows[1];
    let add = '';
    const row = (ic, k, v, extra = '') => `<div class="ds-row v7e-ds-row"><span class="ds-ic">${icon(ic, 18)}</span><span class="ds-k">${k}</span><span class="ds-v">${v}</span>${extra}</div>`;
    if (H.goalsAll) add += row('star', '今日目标', `${H.goalsDone}/${H.goalsAll}${H.chest === 'open' ? ` · ${icon('chest', 15)}宝箱` : ''}`, H.reqs ? `<div class="ds-note">还帮居民完成了 ${H.reqs} 个委托${H.chestAuto ? ' · 宝箱睡前自动收下了' : ''}</div>` : H.chestAuto ? '<div class="ds-note">宝箱睡前自动收下了</div>' : '');
    if (H.skills && H.skills.length) add += row('sparkle', '技能经验', `+${H.skills.reduce((s, x) => s + x.xp, 0)}`, `<div class="ds-chips">${H.skills.map(x => `<span class="ds-fish v7e-sk${x.up ? ' up' : ''}">${_esc(x.name)} +${x.xp}${x.up ? ' 升级！' : ''}</span>`).join('')}</div>`);
    if (add && coinRow) coinRow.insertAdjacentHTML('afterend', add);
    // the stamp lands a beat after the card
    if (H.tier >= 2) setTimeout(() => { if (card.isConnected) AudioManager.sfxAchievement?.(); }, 820);
    try { UIManager._injectIcons?.(card); } catch (e) { /* */ }
  },
});

/* ==========================================================================
   4/5. MILESTONES + ACHIEVEMENT REWARDS
   ========================================================================== */
Object.assign(Goals7, {
  _ms: null,
  milestones() {
    if (this._ms && this._ms.n === G7_TRACKS.length) return this._ms.list;
    const list = [];
    for (const T of G7_TRACKS) T.steps.forEach(([at, rw], i) => list.push({ id: `${T.id}:${at}`, track: T.id, i, at, rw, T }));
    this._ms = { n: G7_TRACKS.length, list };
    return list;
  },
  addTrack(T) { if (T && T.id && Array.isArray(T.steps) && typeof T.val === 'function' && !G7_TRACKS.some(x => x.id === T.id)) { G7_TRACKS.push(T); this._ms = null; } },
  fmt(n, T) { if (T && T.unit === '%') return `${n}%`; return n >= 10000 ? `${n / 10000}万` : String(n); },
  msLabel(m) { return `${m.T.verb} ${this.fmt(m.at, m.T)}${m.T.unit === '%' ? '' : ' ' + m.T.unit}`; },
  val(T, gs = this.gs()) { try { return Math.max(0, Math.floor(Number(T.val(gs)) || 0)); } catch (e) { return 0; } },
  msState(m, gs = this.gs(), v = this.val(m.T, gs)) { const g = this.st(gs); return g.ms[m.id] ? 'claimed' : v >= m.at ? 'ready' : 'locked'; },
  readyMs(gs = this.gs()) { if (!gs) return []; const vals = {}; return this.milestones().filter(m => this.msState(m, gs, vals[m.track] ?? (vals[m.track] = this.val(m.T, gs))) === 'ready'); },
  claimMs(id, quiet) {
    const gs = this.gs(), g = this.st(gs), m = this.milestones().find(x => x.id === id);
    if (!g || !m || this.msState(m, gs) !== 'ready') return null;
    g.ms[id] = this.day(); g.seen[id] = 1;
    const out = this.give(m.rw, gs);
    this._just = { id, until: performance.now() + 1400 };
    if (!quiet) { AudioManager.sfxAchievement?.(); this.say(`里程碑「${this.msLabel(m)}」：${out.text}`, { pri: 3 }); }
    this.save(); this.tickBadges(); this._refreshPanels();
    return out;
  },
  claimAll() {
    const tab = this._tab === 'ach' ? 'ach' : 'ms', ids = tab === 'ach' ? this.readyAch().map(d => d.id) : this.readyMs().map(m => m.id);
    if (!ids.length) return 0;
    const words = [];
    for (const id of ids) { const o = tab === 'ach' ? this.claimAch(id, true) : this.claimMs(id, true); if (o && o.text) words.push(o.text); }
    AudioManager.sfxAchievement?.();
    this.say(`领取了 ${ids.length} 份${tab === 'ach' ? '成就' : '里程碑'}奖励！`, { pri: 3 });
    this._refreshPanels();
    return ids.length;
  },
  /* achievements */
  achDefs() { try { return typeof V3HAch !== 'undefined' ? V3HAch.defs() : []; } catch (e) { return []; } },
  achBonus(d) {
    const coins = Math.max(60, Math.min(460, Math.round((60 + 40 * (d.pearls || 0)) / 10) * 10));
    const it = G7_ACH_ITEM[d.group] || G7_ACH_ITEM.base;
    return [{ coins }, { ...it }];
  },
  achState(d, gs = this.gs()) { const g = this.st(gs); if (!gs || !gs.achievements || !gs.achievements[d.id]) return 'locked'; return g.ach[d.id] ? 'claimed' : 'ready'; },
  readyAch(gs = this.gs()) { if (!gs) return []; return this.achDefs().filter(d => this.achState(d, gs) === 'ready'); },
  claimAch(id, quiet) {
    const gs = this.gs(), g = this.st(gs), d = this.achDefs().find(x => x.id === id);
    if (!g || !d || this.achState(d, gs) !== 'ready') return null;
    g.ach[id] = this.day();
    const out = this.give(this.achBonus(d), gs);
    if (!quiet) { AudioManager.sfxCoin?.(); this.say(`成就「${d.name}」的奖励：${out.text}`, { pri: 3 }); }
    this.save(); this.tickBadges(); this._refreshPanels();
    return out;
  },
  readyCount(gs = this.gs()) { if (!gs || !gs.goals7) return 0; return this.readyMs(gs).length + this.readyAch(gs).length + (this.chestReady(gs) ? 1 : 0); },
  setTitle(id) { const g = this.st(); if (!g || (id && !g.titles[id])) return; g.title = id || null; AudioManager.sfxButton?.(); this.save(); this._refreshPanels(); },
  /** Newly reached milestones → one toast (old saves: silent, see the intro notice). */
  checkMs(gs = this.gs()) {
    const g = this.st(gs); if (!g || !this.active(gs)) return;
    const fresh = this.readyMs(gs).filter(m => !g.seen[m.id]);
    if (!fresh.length) return;
    for (const m of fresh) g.seen[m.id] = 1;
    this.save();
    this.say(fresh.length === 1 ? `里程碑达成：${this.msLabel(fresh[0])}！去「里程碑」领奖吧` : `达成了 ${fresh.length} 个里程碑！去「里程碑」领奖吧`, { pri: 3, short: '里程碑达成', key: 'ms' });
  },

  /* ---------- the panel ---------- */
  _tab: 'ms', _sel: {},
  ensurePanel() {
    if (document.getElementById('panel-ms')) return;
    const ref = document.getElementById('panel-quest'); if (!ref) return;
    const el = document.createElement('div');
    el.id = 'panel-ms'; el.className = 'panel hidden';
    el.innerHTML = `<div class="panel-header"><h2 class="panel-title">${icon('flag', 20)}里程碑</h2>
      <button class="panel-close" onclick="UIManager.closePanel()" aria-label="关闭">${icon('close', 20)}</button></div><div class="panel-content"></div>`;
    ref.parentElement.insertBefore(el, ref.nextSibling);
    UIManager._watchScroll?.(el.querySelector('.panel-content'));
  },
  open(tab) { this.ensurePanel(); if (tab) this._tab = tab === 'ach' ? 'ach' : 'ms'; UIManager.openPanel('ms'); },
  setTab(t) { this._tab = t === 'ach' ? 'ach' : 'ms'; AudioManager.sfxButton?.(); const pc = UIManager._c('ms'); if (pc) pc.scrollTop = 0; UIManager.refresh('ms', true); },
  pick(track, i) { this._sel[track] = i; AudioManager.sfxButton?.(); UIManager.refresh('ms'); },
  _refreshPanels() { try { if (UIManager.active === 'ms' || UIManager.active === 'ach') UIManager.refresh(UIManager.active); } catch (e) { /* */ } },
  trackHTML(T, gs) {
    const v = this.val(T, gs), M = this.milestones().filter(m => m.track === T.id), n = M.length;
    const states = M.map(m => this.msState(m, gs, v));
    // fill: the share of the path up to the value (nodes evenly spaced)
    let k = -1; M.forEach((m, i) => { if (v >= m.at) k = i; });
    let fill = 0; // 0 = the first node's centre, 1 = the last one's (the line spans node centres)
    if (k >= n - 1) fill = 1;
    else if (k >= 0 && n > 1) fill = (k + Math.max(0, Math.min(1, (v - M[k].at) / ((M[k + 1].at - M[k].at) || 1)))) / (n - 1);
    const ready = states.indexOf('ready'), nextL = states.indexOf('locked');
    let sel = this._sel[T.id]; if (!Number.isInteger(sel) || sel < 0 || sel >= n) sel = ready >= 0 ? ready : nextL >= 0 ? nextL : n - 1;
    const just = this._just && performance.now() < this._just.until ? this._just.id : '';
    const nodes = M.map((m, i) => {
      const s = states[i], ic = s === 'claimed' ? 'check' : this.rwIcon(m.rw.find(r => r.title || r.wear) || m.rw[0]);
      return `<button type="button" class="v7e-node ${s}${i === sel ? ' sel' : ''}${m.id === just ? ' just' : ''}" onclick="${s === 'ready' ? `Goals7.claimMs('${m.id}')` : `Goals7.pick('${T.id}',${i})`}" aria-label="${_esc(this.msLabel(m))}：${s === 'claimed' ? '已领取' : s === 'ready' ? '可以领取' : '未达成'}">
        <span class="v7e-dot">${icon(ic, 16)}</span><small>${this.fmt(m.at, T)}</small></button>`;
    }).join('');
    const m = M[sel], s = states[sel];
    const left = m.at - v;
    const act = s === 'ready' ? `<button type="button" class="btn btn-sm btn-primary v7e-claim" onclick="Goals7.claimMs('${m.id}')">${icon('gift', 14)}领取</button>`
      : s === 'claimed' ? `<span class="v7e-tag done">${icon('check', 12)}已领取</span>` : `<span class="v7e-tag">还差 ${this.fmt(left, T)}${T.unit === '%' ? '' : ' ' + T.unit}</span>`;
    return `<section class="v7e-tr" data-tr="${T.id}">
      <div class="v7e-tr-h"><span class="v7e-tr-ic">${icon(T.icon, 18)}</span><b>${_esc(T.name)}</b><small>${_esc(T.verb)} ${this.fmt(v, T)}${T.unit === '%' ? '' : ' ' + T.unit}</small>${ready >= 0 ? `<span class="v7e-tr-ready">${states.filter(x => x === 'ready').length} 个可领</span>` : ''}</div>
      <div class="v7e-path" style="--n:${n}"><span class="v7e-line"><i style="width:${Math.round(fill * 1000) / 10}%"></i></span>${nodes}</div>
      <div class="v7e-tr-rw"><span class="v7e-tr-what">${_esc(this.msLabel(m))}</span><span class="v7e-tr-chips">${this.rwChips(m.rw)}</span>${act}</div></section>`;
  },
  msHTML(gs = this.gs()) {
    const g = this.st(gs); if (!g) return '';
    const all = this.milestones(), got = all.filter(m => g.ms[m.id]).length, rM = this.readyMs(gs).length, rA = this.readyAch(gs).length;
    const tabs = `<div class="v7e-tabs" role="tablist">
      <button type="button" role="tab" class="v7e-tab${this._tab === 'ms' ? ' on' : ''}" aria-selected="${this._tab === 'ms'}" onclick="Goals7.setTab('ms')">${icon('flag', 16)}<span>里程碑</span>${rM ? `<i class="v7e-cnt">${rM}</i>` : `<small>${got}/${all.length}</small>`}</button>
      <button type="button" role="tab" class="v7e-tab${this._tab === 'ach' ? ' on' : ''}" aria-selected="${this._tab === 'ach'}" onclick="Goals7.setTab('ach')">${icon('trophy', 16)}<span>成就</span>${rA ? `<i class="v7e-cnt">${rA}</i>` : ''}</button></div>`;
    if (this._tab === 'ach') {
      let body = ''; try { body = V3HAch.html(gs); } catch (e) { body = ''; }
      return tabs + (rA > 1 ? `<button type="button" class="btn btn-primary btn-sm v7e-claimall" onclick="Goals7.claimAll()">${icon('gift', 14)}全部领取（${rA}）</button>` : '') + `<div class="v7e-achwrap">${body}</div>`;
    }
    const titles = Object.keys(g.titles).filter(id => G7_TITLES[id]);
    const name = (gs.player && gs.player.name) || '团子';
    const head = `<div class="v7e-ms-top"><div class="v7e-ms-who">${icon('medal', 22)}<div><b>${_esc(name)}${g.title ? `<span class="v7e-title">「${_esc(G7_TITLES[g.title])}」</span>` : ''}</b>
        <small>已领取 ${got}/${all.length} 个里程碑 · 全都免费，慢慢来</small></div></div>
      ${titles.length ? `<div class="v7e-titles" role="radiogroup" aria-label="称号">${titles.map(id => `<button type="button" role="radio" aria-checked="${g.title === id}" class="v7e-tchip${g.title === id ? ' on' : ''}" onclick="Goals7.setTitle('${id}')">${_esc(G7_TITLES[id])}</button>`).join('')}${g.title ? `<button type="button" class="v7e-tchip off" onclick="Goals7.setTitle(null)">不戴</button>` : ''}</div>` : ''}
      ${rM > 1 ? `<button type="button" class="btn btn-primary btn-sm v7e-claimall" onclick="Goals7.claimAll()">${icon('gift', 14)}全部领取（${rM}）</button>` : ''}</div>`;
    return tabs + head + G7_TRACKS.map(T => this.trackHTML(T, gs)).join('') + `<div class="ql-foot">${icon('info', 14)}点一下节点看奖励；发光的节点点一下就能领取</div>`;
  },
  /** V3HAch.html → each achievement card gets its bonus line and a 领取 button. */
  decorateAchHTML(h, gs = this.gs()) {
    if (!gs || !gs.achievements) return h;
    const D = this.achDefs(), f = V3HAch._filter || 'all';
    const list = D.filter(d => f === 'all' || (f === 'got' ? gs.achievements[d.id] : !gs.achievements[d.id]));
    const order = []; for (const G of V3H_ACH_GROUPS) for (const d of list) if (d.group === G.id) order.push(d);
    let i = 0;
    return h.replace(/<div class="v3h-ach( got)?">([\s\S]*?<\/small>)/g, (all, got, inner) => {
      const d = order[i++]; if (!d) return all;
      const s = this.achState(d, gs), bonus = this.achBonus(d).map(r => this.rwText(r)).join(' · ');
      const act = s === 'ready' ? `<button type="button" class="btn btn-sm btn-primary v7e-ach-claim" onclick="Goals7.claimAch('${d.id}')">${icon('gift', 13)}领取</button>`
        : s === 'claimed' ? `<span class="v7e-tag done">${icon('check', 11)}已领</span>` : '';
      return `<div class="v3h-ach${got || ''} v7e-ach v7e-a-${s}" data-ach="${d.id}">${inner}<span class="v7e-ach-bonus">${icon('gift', 12)}${_esc(bonus)}${act}</span>`;
    });
  },
});

/* ==========================================================================
   1. 「下一步」 NOTE
   ========================================================================== */
const G7_CH_SHORT = { 3: '修小鲸号' };
const NextGoal = {
  providers: [],
  /** Add a source: { id, rank, get(gs, opts) → { text, bare?, icon, badge?, rank?, go: fn } | null }. */
  add(p) { if (!p || !p.id || typeof p.get !== 'function') return null; this.remove(p.id); this.providers.push(p); this._memo = null; return p; },
  remove(id) { this.providers = this.providers.filter(x => x.id !== id); },
  list(gs = Goals7.gs(), opts = {}) {
    if (!gs) return [];
    const out = [];
    for (const p of this.providers) {
      if (opts.skip && opts.skip.includes(p.id)) continue;
      let r = null; try { r = p.get(gs, opts); } catch (e) { console.warn('V7-E next goal', p.id, e); }
      if (r && r.text) out.push({ src: p.id, rank: r.rank ?? p.rank ?? 50, icon: 'star', ...r });
    }
    return out.sort((a, b) => a.rank - b.rank);
  },
  pick(gs, opts) { return this.list(gs, opts)[0] || null; },
  /** Tap: the chosen goal's action (the standalone chip / the card footer). */
  tap(where) {
    const x = where === 'card' ? this._cardGoal : this._chipGoal; if (!x) return;
    AudioManager.sfxButton?.();
    try { if (typeof x.go === 'function') x.go(); } catch (e) { console.warn('V7-E chip', e); }
  },
  enabled(gs = Goals7.gs()) { const g = Goals7.st(gs); return !!(g && g.chip); },
  setEnabled(on) {
    const g = Goals7.st(); if (!g) return;
    g.chip = !!on; Goals7.save(); AudioManager.sfxButton?.();
    this.update(); try { QuestCard.update(true); } catch (e) { /* */ }
    if (UIManager.active === 'settings') UIManager.refresh('settings');
  },
  short(s, n = 20) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; },
  chapterGoal(info) {
    if (!info) return null;
    const pre = G7_CH_SHORT[info.n] || `第${info.n || '?'}章`, st = (info.steps || []).find(s => !s.done);
    let bare;
    if (info.countdown) bare = info.countdown;
    else if (st) {
      const left = st.max ? Math.max(0, st.max - (st.cur || 0)) : 0;
      if (st.id === 'scrap' && st.max) bare = `还差 ${left} 块${st.label}`;
      else if (st.id === 'coins' && st.max) bare = `还差 ${left} 金币`;
      else if (st.max > 1) bare = `${st.label} ${st.cur || 0}/${st.max}`;
      else bare = st.label;
    } else bare = info.objective || info.title;
    bare = this.short(bare, 16);
    return { text: `${pre}：${bare}`, bare, waiting: !!info.countdown };
  },
  guideText(x, gs) {
    const score = Math.floor(gs.score || 0);
    if (x.id === 'zones') {
      const z = typeof V7G !== 'undefined' ? V7G.nextZone(gs) : null; // V7-G: story step first, then the score
      if (z && !V7G.storyOk(z.id, gs)) return this.short(`${V7G.parts(z.id, gs).find(p => p.k === 'story' && !p.ok).short}：开${z.name}`, 20);
      if (z) return `探索分 ${score}/${z.unlockScore}：解锁${z.name}`;
    }
    if (x.id === 'harbor') return x.next && /正在找你/.test(x.next) ? '去小镇逛逛，有新朋友在找你' : '明天去小镇逛逛';
    const first = String(x.next || '').split(/[，。；]/).find(s => s.trim()) || x.name;
    return this.short(first.length <= 10 ? `${x.name}：${first}` : first, 20);
  },
  _guideMemo: null,
  guidePick(gs) {
    const now = performance.now();
    if (this._guideMemo && now - this._guideMemo.t < 4000 && this._guideMemo.gs === gs) return this._guideMemo.v;
    let v = null; try { v = typeof UnlockGuide !== 'undefined' ? UnlockGuide.pick(gs) : null; } catch (e) { v = null; }
    this._guideMemo = { t: now, gs, v };
    return v;
  },

  /* ---------- the chip ---------- */
  el: null, _chipGoal: null, _cardGoal: null,
  SCENES: ['home', 'city', 'tank', 'fishing'],
  ensure() {
    if (this.el && this.el.isConnected) return this.el;
    const vp = document.getElementById('viewport'); if (!vp) return null;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'v7e-chip'; b.className = 'v7e-chip hidden';
    b.setAttribute('onclick', 'NextGoal.tap()');
    b.innerHTML = '<span class="v7e-chip-ic"></span><span class="v7e-chip-k">下一步</span><span class="v7e-chip-t"></span><span class="v7e-chip-n"></span>';
    vp.appendChild(b);
    this.el = b;
    return b;
  },
  _fishingBusy() { const f = Game.fishing; return !!(f && f.state && !['idle', 'wait', 'charge', 'cast'].includes(f.state)); },
  /** Should the standalone chip show here at all? */
  visibleHere(gs) {
    if (!gs || !this.enabled(gs) || !Goals7.active(gs) || Game._sleeping || Game._p5Busy) return false;
    if (!this.SCENES.includes(Game.scene)) return false;
    if (typeof Story !== 'undefined' && Story.active && Story.active()) return false;
    if (typeof PhotoMode !== 'undefined' && PhotoMode.on) return false;
    try { if (typeof StoryChapters !== 'undefined' && StoryChapters.busy()) return false; } catch (e) { /* */ }
    if (Game.scene === 'fishing' && (this._fishingBusy() || gs.currentZone === 'offshore')) return false;
    return true;
  },
  /** The quest card on home: 'open' | 'fold' | 'hide' | null (not shown). */
  _qc() {
    const c = document.getElementById('p9-quest-card');
    if (!c || c.dataset.where !== 'home' || Game.scene !== 'home') return null;
    if (c.classList.contains('hidden')) return 'hide';
    return c.classList.contains('v6u1-folded') ? 'fold' : 'open';
  },
  update() {
    const gs = Goals7.gs(), el = this.ensure(); if (!el) return;
    const show = this.visibleHere(gs), qc = show ? this._qc() : null;
    // home with the quest card up: the card carries the goal (pill / footer), no second element
    if (!show || qc === 'open' || qc === 'fold') { if (!el.classList.contains('hidden')) el.classList.add('hidden'); this._chipGoal = null; return; }
    const x = this.pick(gs);
    if (!x) { el.classList.add('hidden'); this._chipGoal = null; return; }
    this._chipGoal = x;
    const sig = `${x.icon}|${x.text}|${x.badge || ''}|${x.src}`;
    if (el._sig !== sig) {
      el._sig = sig;
      el.querySelector('.v7e-chip-ic').innerHTML = icon(x.icon, 16);
      el.querySelector('.v7e-chip-t').textContent = x.text;
      const nb = el.querySelector('.v7e-chip-n'); nb.textContent = x.badge || ''; nb.hidden = !x.badge;
      el.dataset.src = x.src;
      el.setAttribute('aria-label', `下一步：${x.text}${x.badge ? '（' + x.badge + '）' : ''}`);
    }
    el.classList.toggle('v7e-hot', x.src === 'chest' || x.src === 'claim');
    el.classList.remove('hidden');
    this.place();
  },
  /** Per-scene anchor (viewport px), then down / narrower until no button or HUD pill is under the chip. */
  place() {
    const el = this.el, vp = document.getElementById('viewport'); if (!el || !vp || el.classList.contains('hidden')) return;
    const V = vp.getBoundingClientRect(); if (!V.width) return;
    const phone = V.width < 640, sc = Game.scene, gut = phone ? 10 : 16;
    let x = gut, y = gut;
    const obs = [];
    const rel = e => { const r = e.getBoundingClientRect(); return { l: r.left - V.left, t: r.top - V.top, r: r.right - V.left, b: r.bottom - V.top }; };
    if (sc === 'home') {
      // under the canvas day card (js/scenes/home.js _drawHUD), where V6-U1 puts the quest card
      const w = phone ? 172 : 214, h = phone ? 76 : 88;
      obs.push({ l: gut, t: gut, r: gut + w, b: gut + h });
      y = phone ? 96 : 116;
    } else if (sc === 'tank') {
      const hud = document.getElementById('p7-hud');
      if (hud && hud.getClientRects().length && getComputedStyle(hud).display !== 'none') { const r = rel(hud); x = Math.max(gut - 2, r.l); y = r.b + 8; }
      else y = phone ? 58 : 64;
    } else if (sc === 'fishing') {
      // canvas HUD (js/scenes/fishing.js _drawHUD): stamina pill top-left, zone pill top-right, the hint pill
      const pad = phone ? 10 : 14, h = phone ? 30 : 34, f = Game.fishing;
      let drain = 1; try { drain = TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain; } catch (e) { /* */ }
      x = pad; y = pad + h + (drain > 1 ? 24 : 8);
      obs.push({ l: pad, t: pad, r: pad + (phone ? 126 : 156), b: pad + h });
      obs.push({ l: V.width - pad - 230, t: pad, r: V.width - pad, b: pad + h });
      if (f && f._hintBottom) obs.push({ l: V.width / 2 - 140, t: f._hintBottom - (phone ? 32 : 36), r: V.width / 2 + 140, b: f._hintBottom });
      // wider screens: centred under the hint pill, clear of the cat and the rod on the left
      if (!phone) { el.style.maxWidth = Math.round(V.width * 0.5) + 'px'; const w = el.offsetWidth || 240; x = Math.max(pad, (V.width - w) / 2); y = Math.max(y, (f && f._hintBottom ? f._hintBottom : pad + 36) + 8); }
    }
    // DOM obstacles: anything tappable or a HUD card inside the play area
    for (const e of document.querySelectorAll('#game-shell button, #game-shell [role="button"], #game-shell [onclick], #viewport .map-hud, #viewport .town-label, #story-bubble, #p7-hud')) {
      if (e === el || el.contains(e) || e.closest('.panel, #p5-modal, #notification-area, #console-top, #menu-bar, svg')) continue;
      if (e.closest('.hidden')) continue;
      const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
      if (r.right <= V.left || r.left >= V.right || r.bottom <= V.top || r.top >= V.bottom) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) continue;
      obs.push(rel(e));
    }
    let maxW = V.width - x - gut;
    const H = phone ? 44 : 40;
    for (let i = 0; i < 10; i++) {
      el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; el.style.maxWidth = Math.max(120, Math.round(maxW)) + 'px';
      const w = Math.min(el.offsetWidth || 160, maxW), box = { l: x, t: y, r: x + w, b: y + H };
      const hit = obs.filter(o => o.l < box.r - 1 && o.r > box.l + 1 && o.t < box.b - 1 && o.b > box.t + 1).sort((a, b) => a.l - b.l)[0];
      if (!hit) break;
      if (hit.l > x + 140) { maxW = hit.l - x - 8; continue; } // something to the right: shorter chip
      y = hit.b + 8;
    }
    el.classList.toggle('v7e-off', y + H > V.height * 0.62); // no room near the top: rather not show than cover the scene
  },

  /* ---------- the home quest card (V6-U1): pill / footer ---------- */
  decorateCard(qc) {
    const el = qc && qc._el; if (!el || el.dataset.where !== 'home') return;
    const gs = Goals7.gs(), on = this.enabled(gs) && Goals7.active(gs) && !el.classList.contains('hidden') && Game.scene === 'home';
    const folded = el.classList.contains('v6u1-folded');
    el.classList.toggle('v7e-merged', on && folded);
    // folded: the pill's title becomes the most useful goal (the chapter step without the chapter name)
    const pill = el.querySelector('.v6u1-qc-pill'), ttl = pill && pill.querySelector('.v6u1-qc-ttl');
    if (ttl) {
      if (on && folded) {
        const x = this.pick(gs); const t = x ? (x.src === 'chapter' ? x.bare || x.text : x.text) : '';
        if (t && ttl.textContent !== t) { ttl.textContent = t; ttl.dataset.g7 = '1'; }
        ttl.classList.toggle('v7e-hot', !!x && (x.src === 'chest' || x.src === 'claim'));
      } else if (ttl.dataset.g7) { // back to V6-U1's chapter title
        const info = qc.current && qc.current();
        ttl.textContent = (info && info.title) || ''; delete ttl.dataset.g7; ttl.classList.remove('v7e-hot');
      }
    }
    // expanded: a 「下一步」 row at the bottom for what the card does not already say
    let row = el.querySelector('.v7e-qc-next');
    const x = on && !folded ? this.pick(gs, { skip: ['chapter'] }) : null;
    this._cardGoal = x;
    if (!x) { if (row) row.remove(); return; }
    if (!row) { el.insertAdjacentHTML('beforeend', '<button type="button" class="v7e-qc-next" onclick="event.stopPropagation();NextGoal.tap(\'card\')"></button>'); row = el.querySelector('.v7e-qc-next'); }
    const html = `${icon(x.icon, 14)}<span class="v7e-qn-k">下一步</span><span class="v7e-qn-t">${_esc(x.text)}</span>${x.badge ? `<span class="v7e-qn-n">${_esc(x.badge)}</span>` : ''}${icon('chevron-right', 14)}`;
    if (row._h !== html) { row._h = html; row.innerHTML = html; row.setAttribute('aria-label', `下一步：${x.text}`); }
    row.classList.toggle('v7e-hot', x.src === 'chest' || x.src === 'claim');
  },
};

/* ---------- built-in sources ---------- */
NextGoal.add({ id: 'chest', rank: 4, get: gs => Goals7.chestReady(gs) ? { text: '今日宝箱可以打开啦！', icon: 'chest', go: () => DailiesUI.open() } : null });
NextGoal.add({ id: 'claim', rank: 6, get: gs => {
  const m = Goals7.readyMs(gs).length, a = Goals7.readyAch(gs).length; if (!m && !a) return null;
  return { text: m ? `里程碑奖励可以领取${m + a > 1 ? `（${m + a}）` : ''}` : `成就奖励可以领取${a > 1 ? `（${a}）` : ''}`, icon: 'gift', go: () => Goals7.open(m ? 'ms' : 'ach') };
} });
NextGoal.add({ id: 'chapter', rank: 10, get: () => {
  if (typeof QuestCard === 'undefined') return null;
  const info = QuestCard.current(); const c = NextGoal.chapterGoal(info); if (!c) return null;
  const steps = info.steps || [], done = steps.filter(s => s.done).length;
  return { text: c.text, bare: c.bare, icon: 'quest', badge: steps.length ? `${done}/${steps.length}` : '', rank: c.waiting ? 40 : 10,
    go: () => { if (Game.scene === 'home' && typeof V6U1 !== 'undefined' && V6U1.qcMode() !== 'hide') V6U1.setQc('open'); else { if (typeof QuestLog !== 'undefined') QuestLog.tab = 'story'; UIManager.openPanel('quest'); } } };
} });
NextGoal.add({ id: 'today', rank: 20, get: gs => {
  const d = Goals7.ensureDay(gs); if (!d || d.chest !== 'locked') return null;
  const n = d.list.filter(x => x.done).length, x = d.list.find(y => !y.done); if (!x) return null;
  return { text: `今日目标 ${n}/${d.list.length}：${x.short || x.text}`, icon: 'star', badge: x.goal > 1 ? `${x.cur}/${x.goal}` : '', go: () => DailiesUI.open() };
} });
NextGoal.add({ id: 'guide', rank: 30, get: gs => {
  const x = NextGoal.guidePick(gs); if (!x || !x.next) return null;
  return { text: NextGoal.guideText(x, gs), icon: 'lock', rank: 30 + Math.min(60, x.rank) / 10,
    go: () => { if (typeof QuestLog !== 'undefined') QuestLog.tab = 'guide'; UIManager.openPanel('quest'); } };
} });
NextGoal.add({ id: 'milestone', rank: 95, get: gs => {
  let best = null;
  for (const T of G7_TRACKS) {
    const v = Goals7.val(T, gs), m = Goals7.milestones().find(q => q.track === T.id && v < q.at); if (!m) continue;
    const f = v / m.at; if (!best || f > best.f) best = { f, m, v };
  }
  if (!best) return null;
  return { text: `里程碑：${best.m.T.name} ${Goals7.fmt(best.v, best.m.T)}/${Goals7.fmt(best.m.at, best.m.T)}`, icon: 'flag', go: () => Goals7.open('ms') };
} });

/* ==========================================================================
   BADGES + TICK
   ========================================================================== */
Object.assign(Goals7, {
  tickBadges() {
    const n = this.active() ? this.readyCount() : 0, t = n ? String(n) : '';
    for (const sel of ['.menu-btn[data-panel="quest"] .mbtn-icon', '.menu-btn[data-panel="more"] .mbtn-icon']) {
      const host = document.querySelector(sel); if (!host) continue;
      let b = host.querySelector('.v7e-mbadge');
      if (!b) { b = document.createElement('span'); b.className = 'v7e-mbadge'; b.setAttribute('aria-hidden', 'true'); host.appendChild(b); }
      if (b.textContent !== t) b.textContent = t;
    }
    const q = document.querySelector('.menu-btn[data-panel="quest"]'); if (q) q.setAttribute('aria-label', n ? `任务（${n} 份奖励可以领取）` : '任务');
  },
  tick() {
    const gs = this.gs(); if (!gs) return;
    if (this.active(gs)) { this.ensureDay(gs); this.poll(gs); this.checkMs(gs); }
    this.tickBadges();
    this.syncBoardBtn();
    NextGoal.update();
    this._drain();
  },
  syncBoardBtn() { const b = document.getElementById('v4d-board-btn'); if (b) b.classList.toggle('v7e-chest-ready', this.chestReady()); },
  /** First load of a save from before V7-E: rebuild lifetime totals; passed milestones stay claimable (see the header). */
  migrateOld(gs) {
    const g = this.st(gs); g.old = this.day();
    const ex = gs.expo && gs.expo.total ? gs.expo.total : {};
    g.life.visitors = Math.max(g.life.visitors, Math.floor(ex.visitors || 0));
    g.life.coins = Math.max(g.life.coins, Math.max(0, Math.floor((gs.coins || 0) - 80)) + Math.floor(ex.coins || 0));
    // milestones already passed: no 「达成」 toast for each — one intro notice instead
    for (const m of this.readyMs(gs)) g.seen[m.id] = 1;
    g.intro = 0;
  },
  introOld() {
    const gs = this.gs(), g = this.st(gs); if (!g || !g.old || g.intro || !this.active(gs)) return;
    const n = this.readyMs(gs).length + this.readyAch(gs).length;
    g.intro = this.day(); this.save();
    if (n) this.say(`新功能「里程碑」：你以前的成绩可以换 ${n} 份奖励啦！去「任务 → 里程碑」领取`, { pri: 3 });
  },
});

/* ==========================================================================
   WIRING
   ========================================================================== */
(() => {
  if (typeof Game === 'undefined' || typeof UIManager === 'undefined' || typeof SaveSystem === 'undefined') return;

  /* ---------- save / load gs.goals7 (js/day.js pattern) ---------- */
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.goals7) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.goals7 = JSON.parse(JSON.stringify(gs.goals7)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V7-E save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const v = data && data.goals7 && typeof data.goals7 === 'object' && !Array.isArray(data.goals7) ? JSON.parse(JSON.stringify(data.goals7)) : null;
    const d = origMigrate.call(this, data);
    Game._g7Pending = v; Game._g7Old = !v; // a save without the block is from before V7-E
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._g7Pending, old = this._g7Old; this._g7Pending = null; this._g7Old = false;
    if (gs) {
      gs.goals7 = pend || {};
      Goals7.st(gs);
      if (!pend && old) { try { Goals7.migrateOld(gs); } catch (e) { console.warn('V7-E migrate', e); } }
      Goals7._q = []; Goals7._pend = [];
      setTimeout(() => { try { if (Game.state === gs) { Goals7.ensureDay(gs); Goals7.tick(); } } catch (e) { /* */ } }, 300);
      setTimeout(() => { try { if (Game.state === gs) Goals7.introOld(); } catch (e) { /* */ } }, 6000);
    }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._g7Pending = null; this._g7Old = false; return origNew.apply(this, arguments); };

  /* ---------- 3. today's harvest: rate the day before the night's autosave ---------- */
  const origSum = Game._p5Summary;
  Game._p5Summary = function (kind) {
    try { if (Goals7.chestReady()) Goals7.openChest(true); } catch (e) { console.warn('V7-E chest', e); } // nothing is lost at bedtime
    const sum = origSum.apply(this, arguments);
    try { sum.v7e = Goals7.closeDay(sum); } catch (e) { console.warn('V7-E day', e); }
    return sum;
  };
  const origShow = UIManager.showDaySummary;
  UIManager.showDaySummary = function (sum) {
    const r = origShow.apply(this, arguments);
    try { Goals7.decorateSummary(sum); } catch (e) { console.warn('V7-E summary', e); }
    return r;
  };

  /* ---------- 2. progress events ---------- */
  GameBus.on('catch', fish => { try { Goals7.noteCatch(fish); Goals7.hit('catch', 1, fish); } catch (e) { console.warn('V7-E catch', e); } });
  GameBus.on('dive:bubble-catch', () => Goals7.hit('bubble'));
  GameBus.on('troll:end', () => Goals7.hit('troll'));
  GameBus.on('dive:photo', () => Goals7.hit('divephoto'));
  GameBus.on('photo:taken', () => Goals7.hit('photo'));
  GameBus.on('harbor:talk', () => Goals7.hit('htalk'));
  GameBus.on('harbor:sell', () => Goals7.hit('sell'));
  GameBus.on('aqua:cleaned', () => Goals7.hit('clean'));
  GameBus.on('daily:done', () => Goals7.hit('daily'));
  GameBus.on('exercise', () => Goals7.hit('exercise'));
  GameBus.on('scene', s => { try { Goals7.hit('scene:' + s); } catch (e) { /* */ } setTimeout(() => { try { Goals7.tick(); } catch (e) { /* */ } }, 60); });
  GameBus.on('day:start', () => { try { Goals7.ensureDay(); Goals7.newToday(); Goals7.tick(); } catch (e) { console.warn('V7-E day start', e); } });
  GameBus.on('life:ready', () => { try { Goals7.ensureDay(); } catch (e) { /* */ } });
  const sold = (fn, name) => function () {
    const gs = this.state, n0 = gs && gs.basket ? gs.basket.length : 0;
    const r = fn.apply(this, arguments);
    try { const n1 = gs && gs.basket ? gs.basket.length : 0; if (n0 > n1) Goals7.hit('sell', n0 - n1); } catch (e) { /* */ }
    return r;
  };
  if (Game.sellFish) Game.sellFish = sold(Game.sellFish);
  if (Game.sellAllBasket) Game.sellAllBasket = sold(Game.sellAllBasket);
  if (Game.feedFry) {
    const of = Game.feedFry;
    Game.feedFry = function () {
      const inv = this.state && this.state.inventory, b0 = inv ? inv.brine_shrimp || 0 : 0;
      const r = of.apply(this, arguments);
      try { if (inv && (inv.brine_shrimp || 0) < b0) Goals7.hit('fry'); } catch (e) { /* */ }
      return r;
    };
  }

  /* ---------- 2. the 委托板: goals on top; its toasts join the V7-E queue ---------- */
  if (typeof Dailies !== 'undefined') {
    const oBoard = Dailies.boardHTML;
    Dailies.boardHTML = function () {
      const h = oBoard.apply(this, arguments);
      try {
        const card = Goals7.boardCardHTML(); if (!card) return h;
        const i = h.indexOf('<div class="v4b-ms">');
        const req = `<div class="section-head v7e-req-h">${icon('board', 16)}居民委托</div>`;
        return i < 0 ? card + h : h.slice(0, i) + card + req + h.slice(i);
      } catch (e) { console.warn('V7-E board', e); return h; }
    };
    const oQ = Dailies.questHTML;
    Dailies.questHTML = function () {
      const h = oQ.apply(this, arguments);
      try { const g = Goals7.questRowsHTML(); if (!g) return h; const i = h.indexOf('<div class="v4b-ql">'); return i < 0 ? h + g : h.slice(0, i) + '<div class="v4b-ql">' + g + h.slice(i + '<div class="v4b-ql">'.length); } catch (e) { return h; }
    };
    for (const k of ['bump', 'complete']) {
      const o = Dailies[k];
      Dailies[k] = function () { return Goals7._quietly(o, this, arguments); };
    }
    const oSync = Dailies._sync;
    Dailies._sync = function () { const r = oSync.apply(this, arguments); try { Goals7.syncBoardBtn(); } catch (e) { /* */ } return r; };
  }

  /* ---------- 1. the quest card on home: pill / footer ---------- */
  if (typeof QuestCard !== 'undefined') {
    const oUpd = QuestCard.update;
    QuestCard.update = function () { const r = oUpd.apply(this, arguments); try { NextGoal.decorateCard(this); } catch (e) { console.warn('V7-E card', e); } return r; };
  }
  window.addEventListener('resize', () => { try { NextGoal.place(); } catch (e) { /* */ } });
  // toasts never land on the chip
  if (typeof UIManager._V5Q_AVOID === 'string' && !UIManager._V5Q_AVOID.includes('#v7e-chip')) UIManager._V5Q_AVOID += ', #v7e-chip:not(.hidden)';

  /* ---------- 4/5. panels ---------- */
  Goals7.ensurePanel();
  const oRefresh = UIManager.refresh;
  UIManager.refresh = function (id, force) {
    if (id !== 'ms') return oRefresh.call(this, id, force);
    const gs = Game.state, pc = this._c('ms'); if (!gs || !pc) return;
    const top = pc.scrollTop;
    pc.innerHTML = Goals7.msHTML(gs);
    if (!force) pc.scrollTop = top;
    this._updScrollCue?.(pc);
  };
  if (typeof V3HAch !== 'undefined') {
    const oh = V3HAch.html;
    V3HAch.html = function (gs) { const h = oh.apply(this, arguments); try { return Goals7.decorateAchHTML(h, gs); } catch (e) { console.warn('V7-E ach', e); return h; } };
    const of = V3HAch.setFilter;
    V3HAch.setFilter = function () { const r = of.apply(this, arguments); if (UIManager.active === 'ms') UIManager.refresh('ms'); return r; };
  }
  // 更多: 里程碑 + 成就 tiles (with the count)
  if (typeof V6U1 !== 'undefined' && V6U1.moreHTML) {
    const om = V6U1.moreHTML;
    V6U1.moreHTML = function () {
      const h = om.apply(this, arguments);
      try {
        const gs = Game.state, rm = Goals7.readyMs(gs).length, ra = Goals7.readyAch(gs).length, all = Goals7.milestones().length, got = Object.keys(Goals7.st(gs).ms).length;
        const tile = (ic, label, sub, fn, n) => `<button type="button" class="v6u1-tile v7e-tile" onclick="${fn}"><span class="v6u1-tile-ic">${icon(ic, 26)}${n ? `<i class="v7e-cnt">${n}</i>` : ''}</span><b>${label}</b><small>${sub}</small></button>`;
        const tiles = tile('flag', '里程碑', rm ? `${rm} 份奖励可领` : `${got}/${all} · 免费奖励`, "Goals7.open('ms')", rm) + tile('trophy', '成就', ra ? `${ra} 份奖励可领` : '成就与奖励', "Goals7.open('ach')", ra);
        const i = h.indexOf('<div class="v6u1-tiles">'); if (i < 0) return h;
        const j = i + '<div class="v6u1-tiles">'.length;
        return h.slice(0, j) + tiles + h.slice(j);
      } catch (e) { return h; }
    };
  }
  // 任务: a 里程碑 button next to 成就
  if (typeof QuestLog !== 'undefined') {
    const oq = QuestLog.html;
    QuestLog.html = function () {
      const h = oq.apply(this, arguments);
      try {
        const gs = Game.state; if (!gs || !Goals7.active(gs)) return h;
        const rm = Goals7.readyMs(gs).length, ra = Goals7.readyAch(gs).length;
        const btn = `<button class="btn btn-sm v7e-ql-ms${rm ? ' btn-primary' : ''}" onclick="Goals7.open('ms')">${icon('flag', 16)}里程碑${rm ? `<i class="v7e-cnt">${rm}</i>` : ''}</button>`;
        const k = '<div class="v3h-ql-links">';
        let out = h.includes(k) ? h.replace(k, k + btn) : h.replace(/(<div class="ql-foot">(?![\s\S]*<div class="ql-foot">))/, `<div class="v3h-ql-links">${btn}</div>$1`);
        if (ra) out = out.replace(/(onclick="UIManager\.openPanel\('ach'\)">)/, `onclick="Goals7.open('ach')">`).replace(/(成就 \d+\/\d+)(<\/button>)/, `$1<i class="v7e-cnt">${ra}</i>$2`);
        return out;
      } catch (e) { return h; }
    };
  }

  /* ---------- 6. 设置 → 界面: 下一步便签 ---------- */
  const oSet = UIManager._settings;
  UIManager._settings = function (gs) {
    const r = oSet.apply(this, arguments);
    try {
      const el = this._c('settings'); if (!el || !gs) return r;
      const on = NextGoal.enabled(gs);
      const row = `<div class="settings-row v7e-set"><span class="settings-row-label">${icon('star', 20)}<span>「下一步」便签<small class="settings-hint">家、小镇、鱼缸、钓鱼时左上角的小便签：今天最值得做的一件事</small></span></span>
        <div class="p9c-seg v7e-seg" role="radiogroup" aria-label="下一步便签"><button type="button" class="p9c-seg-btn${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-chip="on" onclick="NextGoal.setEnabled(true)">显示</button><button type="button" class="p9c-seg-btn${on ? '' : ' on'}" role="radio" aria-checked="${!on}" data-chip="off" onclick="NextGoal.setEnabled(false)">隐藏</button></div></div>`;
      const card = el.querySelector('.v6u1-set .settings-card');
      if (card) card.insertAdjacentHTML('beforeend', row);
      else el.insertAdjacentHTML('afterbegin', `<div class="settings-section v7e-set-sec"><div class="section-head">${icon('quest', 16)}界面</div><div class="settings-card">${row}</div></div>`);
    } catch (e) { console.warn('V7-E settings', e); }
    return r;
  };

  /* ---------- V6-N: the sleep preview mentions today's goals ---------- */
  if (typeof V6N !== 'undefined' && V6N.preview) {
    const op = V6N.preview;
    V6N.preview = function () {
      const p = op.apply(this, arguments);
      try { const d = Goals7.ensureDay(); if (d && p && Array.isArray(p.today) && getGameHour() < 18) { const n = d.list.filter(x => x.done).length; if (n < d.list.length) p.today.push(`今日目标 ${n}/${d.list.length}`); } } catch (e) { /* */ }
      return p;
    };
  }

  setInterval(() => { try { Goals7.tick(); } catch (e) { console.warn('V7-E tick', e); } }, 1000);
  setInterval(() => { try { Goals7._drain(); } catch (e) { /* */ } }, 500);
})();

/* ---------- debug hooks (tests / console) ---------- */
Goals7.debug = {
  /** Force today's goals (list of pool keys) — progress / chest tests. */
  set(keys) {
    const gs = Goals7.gs(), g = Goals7.st(gs), d = Goals7.day(), r = Goals7._rng(`g7dbg|${d}`, gs), c = Goals7._ctx(gs);
    g.day = { d, chest: 'locked', rw: null, list: keys.map((k, i) => { const p = Goals7.def(k); const m = p.make(r, gs, c); const x = { id: `${d}-${i}`, k, icon: p.icon, cur: 0, done: false, ...m }; if (p.poll) x.base = p.poll(gs); return x; }) };
    Goals7.syncBoard(); return g.day;
  },
  regen(day) { const g = Goals7.st(); if (day) Game.state.clock.day = day; g.day = null; return Goals7.ensureDay(); },
};
