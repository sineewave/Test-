'use strict';
// AquaWorld — V4-B 水族馆开张：主题展区、口碑、游客门票 / 纪念品店 / 咖啡馆收入、扩建（后期金币去处）
/* ==========================================================================
   V4-B — THE PUBLIC AQUARIUM ( 水族馆开张 )
   Once the home tank is a 4★ aquarium (or chapter 5 is won) the player can pay to turn grandpa's
   shop into a real public aquarium. The home tank becomes the 主厅 (main hall); next to it are
   themed exhibit halls (主题展区) the player fills with fish from the tank and decorations they own.

   State (saved): gs.expo = {
     v, open, openDay, name, rep 0–100 (口碑), repHist:[last 7 days], price 'cheap'|'std'|'premium',
     halls:[{ id, theme|null, fish:[fishId], decor:[decorId], set 0–3 (布景 level) }],
     up:{ shop 0–5, cafe 0–5 } (V4-I: Lv4–5), reno 0–3 (V4-I 大厅装修, EXPO_RENOS),
     today:{ day, visitors, vAcc, tickets, shop, cafe, credited, comments:[] },
     total:{ visitors, coins, days }, best:{ grade, score }, notes:{}, show:{…} (js/fishshow.js)
   }
   Fish in an exhibit stay in gs.tankFish (they are still fed, grow and keep their mood); a hall only
   references them by id. Ids that left the tank are dropped when read.

   Scores (each hall 0–100, see Expo.hallScore):
     物种契合 30 · 种类多样 20 · 珍稀程度 20 · 布景搭配 15 · 健康快乐 15, × crowd factor for 1–2 fish.
   主厅 score = 100·(1 − e^(−Aquarium.score/350)) (the old star rating feeds it).
   Visitors / day = EXPO.VISIT_K × (1.5·主厅 + Σ halls) × (0.4 + 1.2·rep/100) × day factor × price factor.
   Income per visitor = ticket (10 / 14 / 20) + gift shop [0,1.5,2.5,3.5,4.5,5.5] + café [0,2,3,4.5,5.5,6.5].
   V4-I late-game goals: gift shop / café Lv4–5 and three 大厅装修 (口碑 +2 / +4 / +6, a new look for the corridor).
   口碑 moves 25 % per day toward the target = weighted hall average + price / care / trophy adjustments.
   Before opening, the home tank's own ticket income is capped (EXPO.PRIVATE_CAP / day): late-game
   income comes from the public aquarium, which has to be built up with large coin sinks.
   ========================================================================== */
const EXPO = {
  OPEN_COST: 5000,
  NEED_STARS: 4, NEED_FISH: 6,
  START_HALLS: 2, MAX_HALLS: 4,
  HALL_COST: [0, 0, 10000, 24000],            // buying the 3rd / 4th exhibit hall
  SET_COST: [1500, 4500, 10000],              // 布景 level 1–3 for one hall
  // V4-I: Lv4–5 of the gift shop / café are late-game goals (they pay back slowly, over months of visitors)
  UP_MAX: 5,
  SHOP_COST: [3000, 8000, 16000, 36000, 72000], SHOP_SPEND: [0, 1.5, 2.5, 3.5, 4.5, 5.5],
  CAFE_COST: [3500, 9000, 20000, 42000, 80000], CAFE_SPEND: [0, 2, 3, 4.5, 5.5, 6.5],
  PRICES: {
    cheap:   { name: '实惠', ticket: 10, rep: 6,  visit: 1.1 },
    std:     { name: '标准', ticket: 14, rep: 0,  visit: 1 },
    premium: { name: '高档', ticket: 20, rep: -8, visit: 0.85 },
  },
  VISIT_K: 0.45,
  OPEN: 540, CLOSE: 1140,                     // 09:00 – 19:00
  REP_START: 50, REP_RATE: 0.25,
  PRIVATE_CAP: 1200,                          // the home tank's own ticket income per day before opening
  BASE_SLOTS: 4,                              // fish per hall (+2 per 布景 level)
};
const EXPO_THEMES = {
  river: { id: 'river', name: '河川四季', icon: 'river',  color: '#86c07a', sets: ['stream'], ids: ['deco_sakura', 'deco_croaker'],
    desc: '河川、溪流和红树林的淡水鱼', water: ['#2f6a5a', '#173c36'], props: 'reeds' },
  reef:  { id: 'reef',  name: '热带珊瑚', icon: 'coral',  color: '#ff9c86', sets: ['reef'], ids: ['deco_gf_lantern'],
    desc: '珊瑚礁和热带海域的彩色鱼', water: ['#2a8fa8', '#11506a'], props: 'coral' },
  deep:  { id: 'deep',  name: '深海之光', icon: 'bulb',   color: '#8fb0ff', sets: ['wreck'], ids: ['deco_glowfish'],
    desc: '深海鱼，或者会发光的荧光 / 幽灵品系', water: ['#16244a', '#070c1e'], props: 'glow' },
  polar: { id: 'polar', name: '极地冰原', icon: 'winter', color: '#bfe6ff', sets: ['harbor'], ids: ['deco_ice_lantern'],
    desc: '冷水鱼，或者白化、纯白、银色的「冰雪色」品系', water: ['#5d97b8', '#244f6c'], props: 'ice' },
  ocean: { id: 'ocean', name: '远洋巨影', icon: 'wave',   color: '#6fa8e8', sets: ['harbor', 'wreck'], ids: ['deco_anchor', 'deco_buoy'],
    desc: '外海洄游的大鱼和远洋来客', water: ['#1f5d9a', '#0c2b52'], props: 'rays' },
};
/** V4-I 大厅装修: the corridor's look, bought in order once all four halls stand — a late-game coin goal.
 *  rep = 口碑 target bonus. Colours are read by ExpoView._drawHall (js/visitors.js). */
const EXPO_RENOS = [
  { id: 'plain', name: '老店原样', cost: 0, rep: 0, desc: '外公留下的蓝墙和木地板',
    wall: ['#20364a', '#2d4c5e'], trim: '#183040', stripe: 'rgba(255,255,255,0.035)', floor: ['#8a6a4a', '#6a4c34'], seam: 'rgba(40,24,12,0.25)' },
  { id: 'wood', name: '暖木长廊', cost: 20000, rep: 2, desc: '原木护墙板、暖黄壁灯，游客愿意多待一会儿',
    wall: ['#4a3a2c', '#5e4836'], trim: '#3a2c20', stripe: 'rgba(255,220,160,0.06)', floor: ['#b08a5e', '#8a6a44'], seam: 'rgba(60,36,16,0.25)', lamps: '#ffd890', wainscot: '#7a5a3c' },
  { id: 'coral', name: '珊瑚拱廊', cost: 45000, rep: 4, desc: '珊瑚色拱门和贝壳地砖，像走进一座海底宫殿',
    wall: ['#3a2a44', '#5a3a52'], trim: '#2e1f36', stripe: 'rgba(255,180,200,0.05)', floor: ['#e8d2bc', '#c4a88e'], seam: 'rgba(120,80,60,0.22)', arches: '#ff9c86', lamps: '#ffc6b0' },
  { id: 'dome', name: '海底穹顶', cost: 90000, rep: 6, desc: '玻璃穹顶外就是大海：鱼群从游客头顶游过',
    wall: ['#0c2a4a', '#164466'], trim: '#0a2038', stripe: 'rgba(160,230,255,0.06)', floor: ['#dfe8ee', '#a8bccb'], seam: 'rgba(40,70,100,0.22)', dome: true, lamps: '#bfefff' },
];
const EXPO_GRADES = [[85, 'S'], [70, 'A'], [55, 'B'], [40, 'C'], [0, 'D']];
const EXPO_TOURISTS = ['兔子游客', '三花猫奶奶', '小浣熊', '狸猫大叔', '水獭小妹', '黑猫学长', '橘猫一家', '熊猫宝宝', '企鹅小队', '柴犬爸爸', '仓鼠姐妹', '狐狸画家'];

const Expo = {
  /* ---------- state ---------- */
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  ensure(gs = this.gs()) {
    if (!gs) return null;
    let e = gs.expo;
    if (!e || typeof e !== 'object' || Array.isArray(e)) e = gs.expo = {};
    e.v = 1;
    e.open = !!e.open;
    e.openDay = Number.isFinite(e.openDay) ? e.openDay : null;
    e.name = typeof e.name === 'string' && e.name.trim() ? e.name.slice(0, 12) : '';
    e.rep = Number.isFinite(e.rep) ? Math.max(0, Math.min(100, e.rep)) : EXPO.REP_START;
    if (!Array.isArray(e.repHist)) e.repHist = [];
    if (!EXPO.PRICES[e.price]) e.price = 'std';
    if (!Array.isArray(e.halls)) e.halls = [];
    // normalised in place: the UI and autoArrange hold references to these hall objects
    if (e.halls.some(h => !h || typeof h !== 'object') || e.halls.length > EXPO.MAX_HALLS) e.halls = e.halls.filter(h => h && typeof h === 'object').slice(0, EXPO.MAX_HALLS);
    e.halls.forEach((h, i) => {
      h.id = 'h' + (i + 1);
      if (!EXPO_THEMES[h.theme]) h.theme = null;
      if (!Array.isArray(h.fish) || h.fish.some(x => !Number.isInteger(x))) h.fish = Array.isArray(h.fish) ? h.fish.filter(Number.isInteger) : [];
      if (!Array.isArray(h.decor) || h.decor.some(id => typeof id !== 'string' || !DECOR_DEFS[id])) h.decor = Array.isArray(h.decor) ? h.decor.filter(id => typeof id === 'string' && DECOR_DEFS[id]) : [];
      const s = Math.max(0, Math.min(3, Math.round(Number(h.set) || 0))); if (h.set !== s) h.set = s;
    });
    if (e.open) while (e.halls.length < EXPO.START_HALLS) e.halls.push(this._newHall(e.halls.length));
    if (!e.up || typeof e.up !== 'object') e.up = {};
    e.up.shop = Math.max(0, Math.min(EXPO.UP_MAX, Math.round(Number(e.up.shop) || 0)));
    e.up.cafe = Math.max(0, Math.min(EXPO.UP_MAX, Math.round(Number(e.up.cafe) || 0)));
    e.reno = Math.max(0, Math.min(EXPO_RENOS.length - 1, Math.round(Number(e.reno) || 0))); // V4-I 大厅装修
    if (!e.today || typeof e.today !== 'object') e.today = this._freshToday(gs);
    if (!Array.isArray(e.today.comments)) e.today.comments = [];
    if (!e.total || typeof e.total !== 'object') e.total = { visitors: 0, coins: 0, days: 0 };
    if (!e.best || typeof e.best !== 'object') e.best = { score: 0, grade: null };
    if (!e.notes || typeof e.notes !== 'object') e.notes = {};
    return e;
  },
  _newHall(i) { return { id: 'h' + (i + 1), theme: null, fish: [], decor: [], set: 0 }; },
  _freshToday(gs) { return { day: gs?.clock?.day || 1, visitors: 0, vAcc: 0, tickets: 0, shop: 0, cafe: 0, credited: 0, comments: [] }; },
  today(gs = this.gs()) {
    const e = this.ensure(gs); if (!e) return null;
    if (e.today.day !== gs.clock?.day) e.today = this._freshToday(gs);
    return e.today;
  },
  isOpen(gs = this.gs()) { return !!(gs && gs.expo && gs.expo.open); },
  hallsOpenNow(minute = Clock.state().minute) { return minute >= EXPO.OPEN && minute < EXPO.CLOSE; },
  displayName(gs = this.gs()) {
    const e = this.ensure(gs); if (!e) return '水族馆';
    return e.name || `${(gs.player && gs.player.name) || '团子'}的水族馆`;
  },

  /* ---------- unlock ---------- */
  requirements(gs = this.gs()) {
    const stars = gs?.tank?.stars || 1;
    const ch5 = !!(gs?.story?.ch5 && gs.story.ch5.stage === 'done');
    const fish = (gs?.tankFish || []).length;
    return [
      { id: 'stars', label: `水族馆 ${EXPO.NEED_STARS}★，或赢下「评比之夜」`, ok: stars >= EXPO.NEED_STARS || ch5, cur: `${stars}★${ch5 ? ' · 已夺冠' : ''}` },
      { id: 'fish', label: `鱼缸里至少 ${EXPO.NEED_FISH} 条鱼`, ok: fish >= EXPO.NEED_FISH, cur: `${fish} 条` },
      { id: 'coins', label: `翻修费 ${EXPO.OPEN_COST} 金币`, ok: (gs?.coins || 0) >= EXPO.OPEN_COST, cur: `${Math.floor(gs?.coins || 0)}` },
    ];
  },
  /** The story part of the unlock (stars / trophy) — the 开张 card is offered from here on. */
  unlocked(gs = this.gs()) { return this.requirements(gs)[0].ok && !!(gs?.story?.done ?? true); },
  canOpen(gs = this.gs()) { return !this.isOpen(gs) && this.requirements(gs).every(r => r.ok); },
  openAquarium(gs = this.gs()) {
    const e = this.ensure(gs); if (!e || e.open) return false;
    if (!this.canOpen(gs)) { Game.notify?.('还没达到开张条件呢', 'warning'); return false; }
    gs.coins -= EXPO.OPEN_COST;
    e.open = true; e.openDay = gs.clock?.day || 1; e.rep = Math.max(e.rep, EXPO.REP_START);
    while (e.halls.length < EXPO.START_HALLS) e.halls.push(this._newHall(e.halls.length));
    e.today = this._freshToday(gs);
    this.autoArrange(gs, { onlyEmpty: true });
    Game.notify?.(`🎉 ${this.displayName(gs)}开张大吉！主厅 + ${e.halls.length} 个主题展区开门迎客`, 'achievement');
    AudioManager.sfxAchievement?.();
    UIManager.updateHUD?.(); Game._requestAutosave?.();
    GameBus.emit('expo:open', e);
    return true;
  },

  /* ---------- fish & themes ---------- */
  fishById(id, gs = this.gs()) { return (gs?.tankFish || []).find(f => f.id === id) || null; },
  hallFish(h, gs = this.gs()) { return (h?.fish || []).map(id => this.fishById(id, gs)).filter(Boolean); },
  /** Drop ids of fish that left the tank (sold, moved to the breeding room) and keep each fish in one hall. */
  prune(gs = this.gs()) {
    const e = this.ensure(gs); if (!e) return;
    const seen = new Set();
    for (const h of e.halls) {
      h.fish = h.fish.filter(id => !seen.has(id) && this.fishById(id, gs) && (seen.add(id), true)).slice(0, this.slots(h));
    }
  },
  slots(h) { return EXPO.BASE_SLOTS + 2 * (h?.set || 0); },
  hallOf(fishId, gs = this.gs()) { const e = gs?.expo; return e ? e.halls.find(h => h.fish.includes(fishId)) || null : null; },
  _info(f) { return (typeof FISH_INFO !== 'undefined' && FISH_INFO[f.type ?? f.def?.id]) || {}; },
  _traits(f) { try { return typeof genomeTraits === 'function' ? genomeTraits(genomeOf(f)) : []; } catch (e) { return []; } },
  /** How well a fish fits a theme: 1 = right at home, 0.5 = close enough, 0 = out of place. */
  fit(theme, f) {
    if (!theme || !f) return 0;
    const I = this._info(f), z = I.zones || [], g = I.group, tr = this._traits(f);
    const has = (...a) => a.some(x => z.includes(x));
    switch (theme) {
      case 'river':
        if (g === 'freshwater' && (has('river', 'mangrove') || !z.length)) return 1;
        return g === 'freshwater' || has('river', 'mangrove') ? 0.5 : 0;
      case 'reef':
        if (g === 'reef' && has('tropical', 'coastal') || has('tropical') && g !== 'freshwater') return 1;
        return g === 'reef' || has('tropical', 'coastal') ? 0.5 : 0;
      case 'deep':
        if (has('deep') || g === 'deep' || tr.includes('glow') || tr.includes('ghost')) return 1;
        return tr.includes('melanistic') || tr.includes('metallic') || g === 'pelagic' ? 0.5 : 0;
      case 'polar':
        if (has('polar') || tr.includes('albino') || tr.includes('white')) return 1;
        return tr.includes('ghost') || (f.genes && Array.isArray(f.genes.BC) && f.genes.BC[0] === 'k' && f.genes.BC[1] === 'k') ? 0.5 : 0;
      case 'ocean':
        if (g === 'pelagic' || has('offshore', 'ocean')) return 1;
        return g === 'coastal' || tr.includes('giant') ? 0.5 : 0;
    }
    return 0;
  },
  value(f) {
    let vm = 1; try { vm = Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { /* legacy */ }
    return (f.def?.basePrice || FISH_TYPES[f.type]?.basePrice || 5) * vm;
  },
  /** Decor of a hall that is really available (owned − placed in the home tank − used by earlier halls). */
  hallDecor(h, gs = this.gs()) {
    const e = gs?.expo; if (!e || !h) return [];
    const used = {};
    for (const d of gs.tank?.decor || []) used[d.id] = (used[d.id] || 0) + 1;
    const out = [];
    for (const hh of e.halls) {
      for (const id of hh.decor) {
        if (!DECOR_DEFS[id]) continue;
        const ok = (used[id] || 0) < (gs.inventory?.[id] || 0);
        if (ok) used[id] = (used[id] || 0) + 1;
        if (hh === h) out.push({ id, ok });
      }
      if (hh === h) break;
    }
    return out;
  },
  /** Decor items free to put into a hall (owned, not in the tank, not in any hall). */
  freeDecor(gs = this.gs()) {
    const e = this.ensure(gs), used = {};
    for (const d of gs.tank?.decor || []) used[d.id] = (used[d.id] || 0) + 1;
    for (const h of e?.halls || []) for (const id of h.decor) used[id] = (used[id] || 0) + 1;
    const out = {};
    for (const id of Object.keys(DECOR_DEFS)) { const n = (gs.inventory?.[id] || 0) - (used[id] || 0); if (n > 0) out[id] = n; }
    return out;
  },
  decorMatch(theme, id) {
    const T = EXPO_THEMES[theme], d = DECOR_DEFS[id]; if (!T || !d) return false;
    return T.ids.includes(id) || (d.set && T.sets.includes(d.set));
  },
  decorSlots(h) { return 2 + (h?.set || 0); },

  /* ---------- scores ---------- */
  grade(score) { for (const [t, g] of EXPO_GRADES) if (score >= t) return g; return 'D'; },
  hallScore(h, gs = this.gs()) {
    const F = this.hallFish(h, gs), n = F.length;
    const out = { total: 0, fit: 0, variety: 0, rarity: 0, decor: 0, care: 0, n, grade: 'D', misfits: [], best: null, species: 0 };
    if (!h || !h.theme || !n) return out;
    let fitSum = 0, valSum = 0, best = null, bestV = 0, mood = 0, hunger = 0;
    for (const f of F) {
      const ft = this.fit(h.theme, f); fitSum += ft; if (ft === 0) out.misfits.push(f);
      const v = this.value(f); valSum += v; if (v > bestV) { bestV = v; best = f; }
      mood += f.mood ?? 65; hunger += f.hunger ?? 20;
    }
    out.best = best;
    out.species = new Set(F.map(f => f.type)).size;
    out.fit = 30 * fitSum / n;
    out.variety = 20 * Math.min(1, out.species / 4);
    out.rarity = 20 * (1 - Math.exp(-(valSum / n) / 90));
    const dec = this.hallDecor(h, gs).filter(d => d.ok);
    const matched = dec.filter(d => this.decorMatch(h.theme, d.id)).length;
    out.decor = Math.min(15, 2.5 * h.set + Math.min(7.5, 2.5 * matched) + 0.5 * (dec.length - matched));
    const m = mood / n, hu = hunger / n, clean = gs?.tank?.clean ?? 80;
    out.care = 15 * (m / 100) * (hu > 65 ? 0.6 : 1) * (0.7 + 0.3 * clean / 100);
    out.mood = Math.round(m); out.hunger = Math.round(hu);
    const crowd = n >= 3 ? 1 : 0.55 + 0.15 * n;
    out.total = Math.round(Math.min(100, (out.fit + out.variety + out.rarity + out.decor + out.care) * crowd));
    out.grade = this.grade(out.total);
    return out;
  },
  mainScore(gs = this.gs()) {
    let s = 0; try { s = Aquarium.score(gs); } catch (e) { s = 0; }
    return Math.round(100 * (1 - Math.exp(-s / 350)));
  },
  /** Everything the UI and the visitors need in one pass. */
  report(gs = this.gs()) {
    const e = this.ensure(gs); if (!e) return null;
    this.prune(gs);
    const halls = e.halls.map(h => ({ h, s: this.hallScore(h, gs) }));
    const main = this.mainScore(gs);
    const sum = 1.5 * main + halls.reduce((a, x) => a + x.s.total, 0);
    const P = EXPO.PRICES[e.price];
    const visitors = Math.round(EXPO.VISIT_K * sum * this.repMult(e.rep) * this.dayMult(gs) * P.visit);
    const perHead = P.ticket + EXPO.SHOP_SPEND[e.up.shop] + EXPO.CAFE_SPEND[e.up.cafe];
    return { e, halls, main, sum, visitors, perHead, income: Math.round(visitors * perHead), target: this.repTarget(gs, halls, main), ticket: P.ticket };
  },
  repMult(rep) { return 0.4 + 1.2 * rep / 100; },
  /** Weekend crowds, rain, festivals, typhoons. */
  dayMult(gs = this.gs(), day = gs?.clock?.day || 1) {
    let m = 1;
    const wd = typeof Clock !== 'undefined' ? Clock.weekdayOf(day) : '一';
    if (wd === '六' || wd === '日') m *= 1.2;
    try {
      const t = GameEvents.today();
      if (t.festival) m *= t.festival.id === 'fishshow' ? 1.5 : 1.25;
      if (t.typhoon) m *= 0.6; else if (t.rain) m *= 0.85;
    } catch (err) { /* events not loaded */ }
    return m;
  },
  repTarget(gs, halls, main) {
    const e = gs.expo, filled = halls.filter(x => x.s.n > 0);
    let t = filled.length ? (main * 1.5 + filled.reduce((a, x) => a + x.s.total, 0)) / (1.5 + filled.length) : main * 0.8;
    t -= 6 * Math.max(0, e.halls.length - filled.length); // empty halls disappoint
    t += EXPO.PRICES[e.price].rep;
    t += (EXPO_RENOS[e.reno || 0] || EXPO_RENOS[0]).rep; // V4-I 大厅装修
    const clean = gs.tank?.clean ?? 80, hunger = (typeof Aquarium !== 'undefined') ? Aquarium.avgHunger(gs) : 20;
    if (clean < 45) t -= 10; if (hunger > 65) t -= 10;
    if (gs.story?.ch5?.rep) t += 4;
    const tr = e.show?.trophies || {};
    t += Math.min(12, 4 * (tr.gold || 0) + 2 * (tr.silver || 0) + 1 * (tr.bronze || 0));
    return Math.max(0, Math.min(100, Math.round(t)));
  },

  /* ---------- clock: visitors and money ---------- */
  tick(moved, c) {
    const gs = this.gs(); if (!gs || !moved || !this.isOpen(gs)) return;
    const td = this.today(gs);
    const end = c.minute, start = end - moved, open = Math.max(0, Math.min(end, EXPO.CLOSE) - Math.max(start, EXPO.OPEN));
    if (open > 0) {
      if (!this._rate || this._rate.k !== `${c.day}|${Math.floor(end / 30)}`) {
        const r = this.report(gs);
        this._rate = { k: `${c.day}|${Math.floor(end / 30)}`, v: r.visitors, per: r };
      }
      td.vAcc += this._rate.v / (EXPO.CLOSE - EXPO.OPEN) * open;
      const whole = Math.floor(td.vAcc);
      if (whole > 0) {
        td.vAcc -= whole; td.visitors += whole;
        const e = gs.expo, P = EXPO.PRICES[e.price];
        td.tickets += whole * P.ticket;
        td.shop += whole * EXPO.SHOP_SPEND[e.up.shop];
        td.cafe += whole * EXPO.CAFE_SPEND[e.up.cafe];
        GameBus.emit('expo:visitors', whole);
      }
    }
    if (Math.floor(end / 60) !== Math.floor(start / 60) && end > EXPO.OPEN && start < EXPO.CLOSE + 1) this.payout(gs);
    if (start < EXPO.OPEN && end >= EXPO.OPEN && Game.scene === 'expo') Game.notify?.(`09:00 ${this.displayName(gs)}开门迎客啦！`, 'info');
    if (start < EXPO.CLOSE && end >= EXPO.CLOSE && td.visitors > 0 && (Game.scene === 'expo' || Game.scene === 'tank')) {
      Game.notify?.(`${this.displayName(gs)}打烊啦：今天 ${td.visitors} 位游客，收入 +${typeof V6N !== 'undefined' && V6N.expoEff ? V6N.expoEff(Math.floor(td.tickets + td.shop + td.cafe)) : Math.floor(td.tickets + td.shop + td.cafe)}`, 'success');
    }
  },
  /** Credit what the visitors paid since the last payout (hourly, and at day end). */
  payout(gs = this.gs()) {
    const td = this.today(gs); if (!td) return 0;
    const due = Math.floor(td.tickets + td.shop + td.cafe) - td.credited;
    if (due <= 0) return 0;
    td.credited += due; gs.coins += due;
    gs.expo.total.coins += due;
    UIManager.updateHUD?.();
    return due;
  },
  /** Day end (called from the Aquarium.endDay wrap, before the clock rolls over). */
  endDay(gs = this.gs()) {
    const e = this.ensure(gs); if (!e || !e.open) return null;
    const td = this.today(gs);
    this.payout(gs);
    const r = this.report(gs);
    const before = e.rep;
    e.rep = Math.max(0, Math.min(100, e.rep + (r.target - e.rep) * EXPO.REP_RATE + (e._repBonus || 0)));
    e.rep = Math.round(e.rep * 10) / 10; e._repBonus = 0;
    e.repHist = [...e.repHist, Math.round(e.rep)].slice(-7);
    e.total.visitors += td.visitors; e.total.days++;
    for (const x of r.halls) if (x.s.total > (e.best.score || 0)) e.best = { score: x.s.total, grade: x.s.grade, theme: x.h.theme };
    const comments = td.visitors > 0 ? this.dayComments(gs, r) : [];
    const res = { visitors: td.visitors, tickets: Math.floor(td.tickets), shop: Math.floor(td.shop), cafe: Math.floor(td.cafe),
      income: td.credited, repBefore: Math.round(before), rep: Math.round(e.rep), target: r.target, comments,
      halls: r.halls.map(x => ({ theme: x.h.theme, grade: x.s.grade, score: x.s.total })) };
    GameBus.emit('expo:day', res);
    return res;
  },
  overnight(gs = this.gs()) { const e = this.ensure(gs); if (e) e.today = this._freshToday(gs); this._rate = null; },

  /* ---------- comments (点评) ---------- */
  /** One remark about hall x ({h, s}) or the main hall (x = null). → { text, mood: +1 | 0 | −1 } */
  remark(gs, x, rnd = Math.random) {
    const pool = [], add = (w, text, mood = 0) => pool.push({ w, text, mood });
    const name = f => (f.nick || '').trim() || (typeof fishStrainName === 'function' ? fishStrainName(f) : f.def.name);
    const P = EXPO.PRICES[gs.expo.price];
    if (!x) {
      const b = Aquarium.beauty(gs), m = Aquarium.avgMood(gs);
      add(2, '主厅的大鱼缸好壮观！', 1);
      if (b.themes.length) add(3, `${b.themes[0].name}的造景好有氛围～`, 1);
      if (m > 75) add(2, '鱼们游得好开心呀，看着就治愈。', 1);
      if ((gs.tank?.clean ?? 80) < 45) add(5, '主厅的玻璃有点脏了…', -1);
      if (Aquarium.avgHunger(gs) > 65) add(5, '鱼好像饿了，店主快喂喂它们吧', -1);
    } else {
      const { h, s } = x, T = EXPO_THEMES[h.theme];
      if (!h.theme || !s.n) { add(5, '这个展厅怎么空空的？', -1); }
      else {
        const flavour = { river: ['像小时候家门口的小河～', '水草摇啊摇，好舒服'], reef: ['颜色好热闹，像打翻了颜料盒！', '珊瑚好漂亮！'],
          deep: ['灯光暗暗的，好神秘…', '那些鱼在发光！'], polar: ['看着就觉得凉快～', '冰雪一样的颜色好干净'], ocean: ['好有气势的大家伙！', '感觉站在大海边上'] }[h.theme] || [];
        for (const t of flavour) add(2, t, 1);
        if (s.grade === 'S') { add(6, `「${T.name}」简直是艺术品！`, 1); add(3, '一定要拍照发给朋友！', 1); }
        else if (s.grade === 'A') add(4, `「${T.name}」布置得真用心`, 1);
        if (s.best && this.value(s.best) >= 150) add(5, `哇，是${name(s.best)}！第一次见到真的`, 1);
        if (s.misfits.length) add(5, `${s.misfits[0].def.name}怎么跑到${T.name}里来了？`, -1);
        if (s.species < 2 && s.n >= 2) add(3, '鱼的种类有点少呢', -1);
        if (s.decor < 4) add(3, '布景有点空…', -1);
        if (s.hunger > 65) add(5, '这边的鱼好像饿了…', -1);
        else if (s.mood > 78) add(3, '鱼游得好开心～', 1);
        if (s.n < 3) add(4, '只有一两条鱼，有点冷清', -1);
      }
    }
    if (P.rep < 0) add(2, '门票有点贵…', -1);
    if (P.rep > 0) add(1, '门票好实惠，下次还来！', 1);
    let tot = pool.reduce((a, p) => a + p.w, 0), r = rnd() * tot;
    for (const p of pool) { r -= p.w; if (r <= 0) return p; }
    return pool[pool.length - 1] || { text: '好治愈的水族馆～', mood: 1 };
  },
  dayComments(gs, r = this.report(gs)) {
    const out = [], who = EXPO_TOURISTS.slice(), filled = r.halls.filter(x => x.s.n > 0);
    const n = Math.min(3, Math.max(1, Math.round(gs.expo.today.visitors / 60)));
    for (let i = 0; i < n; i++) {
      const x = i === 0 || !filled.length ? null : filled[(i - 1) % filled.length];
      const c = this.remark(gs, i === 0 && filled.length ? filled[0] : x);
      out.push({ who: who.splice(Math.floor(Math.random() * who.length), 1)[0], text: c.text, mood: c.mood });
    }
    return out;
  },

  /* ---------- management ---------- */
  spend(gs, cost, what) {
    if ((gs.coins || 0) < cost) { Game.notify?.(`金币不够：${what}需要 ${cost} 金币`, 'warning'); return false; }
    gs.coins -= cost;
    AudioManager.sfxCoin?.();
    GameBus.emit('expo:spend', { cost, what });
    UIManager.updateHUD?.(); Game._requestAutosave?.();
    return true;
  },
  nextHallCost(gs = this.gs()) { const n = (gs?.expo?.halls || []).length; return n < EXPO.MAX_HALLS ? EXPO.HALL_COST[n] : null; },
  buyHall(gs = this.gs()) {
    const e = this.ensure(gs), cost = this.nextHallCost(gs); if (!e?.open || cost == null) return false;
    if (!this.spend(gs, cost, '新展厅')) return false;
    e.halls.push(this._newHall(e.halls.length));
    Game.notify?.(`新展厅落成！现在有 ${e.halls.length} 个主题展区`, 'achievement');
    GameBus.emit('expo:upgrade', 'hall');
    return true;
  },
  setCost(h) { return h && h.set < 3 ? EXPO.SET_COST[h.set] : null; },
  buySet(i, gs = this.gs()) {
    const e = this.ensure(gs), h = e?.halls[i], cost = this.setCost(h); if (!e?.open || cost == null) return false;
    if (!this.spend(gs, cost, '展区布景')) return false;
    h.set++;
    Game.notify?.(`展区布景升到 ${h.set} 级：灯光、背景墙和造景都换新了（鱼位 ${this.slots(h)}，装饰位 ${this.decorSlots(h)}）`, 'success');
    GameBus.emit('expo:upgrade', 'set');
    return true;
  },
  upCost(kind, gs = this.gs()) { const lv = gs?.expo?.up?.[kind] || 0; const C = kind === 'shop' ? EXPO.SHOP_COST : EXPO.CAFE_COST; return lv < EXPO.UP_MAX ? C[lv] : null; },
  /* V4-I 大厅装修 */
  reno(gs = this.gs()) { return EXPO_RENOS[(gs?.expo?.reno) || 0] || EXPO_RENOS[0]; },
  /** The next renovation and its cost, or null (all done / the four halls aren't built yet). */
  nextReno(gs = this.gs()) {
    const e = gs?.expo; if (!e || !e.open) return null;
    const n = (e.reno || 0) + 1; if (n >= EXPO_RENOS.length) return null;
    return { ...EXPO_RENOS[n], lv: n, ready: e.halls.length >= EXPO.MAX_HALLS };
  },
  buyReno(gs = this.gs()) {
    const e = this.ensure(gs), R = this.nextReno(gs); if (!e?.open || !R) return false;
    if (!R.ready) { Game.notify?.(`先把 ${EXPO.MAX_HALLS} 个主题展厅都建好，再请装修队来`, 'warning'); return false; }
    if (!this.spend(gs, R.cost, `大厅装修「${R.name}」`)) return false;
    e.reno = R.lv; this._rate = null;
    Game.notify?.(`大厅装修完工：「${R.name}」！口碑 +${R.rep}`, 'achievement');
    GameBus.emit('expo:upgrade', 'reno');
    return true;
  },
  buyUp(kind, gs = this.gs()) {
    const e = this.ensure(gs), cost = this.upCost(kind, gs); if (!e?.open || cost == null) return false;
    if (!this.spend(gs, cost, kind === 'shop' ? '纪念品店' : '海景咖啡馆')) return false;
    e.up[kind]++;
    Game.notify?.(kind === 'shop' ? `纪念品店升到 ${e.up.shop} 级：每位游客多花 ${EXPO.SHOP_SPEND[e.up.shop]} 金币` : `海景咖啡馆升到 ${e.up.cafe} 级：每位游客多花 ${EXPO.CAFE_SPEND[e.up.cafe]} 金币`, 'success');
    GameBus.emit('expo:upgrade', kind);
    return true;
  },
  setPrice(p, gs = this.gs()) { const e = this.ensure(gs); if (!e || !EXPO.PRICES[p]) return; e.price = p; this._rate = null; Game._requestAutosave?.(); },
  setTheme(i, theme, gs = this.gs()) {
    const e = this.ensure(gs), h = e?.halls[i]; if (!h || !EXPO_THEMES[theme]) return;
    if (e.halls.some((o, j) => j !== i && o.theme === theme)) { Game.notify?.(`已经有一个「${EXPO_THEMES[theme].name}」展区了`, 'warning'); return; }
    h.theme = theme; this._rate = null; Game._requestAutosave?.();
  },
  toggleFish(i, fishId, gs = this.gs()) {
    const e = this.ensure(gs), h = e?.halls[i]; if (!h) return false;
    const at = h.fish.indexOf(fishId);
    if (at >= 0) { h.fish.splice(at, 1); this._rate = null; return true; }
    if (h.fish.length >= this.slots(h)) { Game.notify?.(`这个展区最多放 ${this.slots(h)} 条鱼（升级布景可以多放）`, 'warning'); return false; }
    for (const o of e.halls) { const k = o.fish.indexOf(fishId); if (k >= 0) o.fish.splice(k, 1); }
    h.fish.push(fishId); this._rate = null;
    return true;
  },
  toggleDecor(i, id, gs = this.gs()) {
    const e = this.ensure(gs), h = e?.halls[i]; if (!h) return false;
    const at = h.decor.indexOf(id);
    if (at >= 0) { h.decor.splice(at, 1); this._rate = null; return true; }
    if (h.decor.length >= this.decorSlots(h)) { Game.notify?.(`装饰位满了（${this.decorSlots(h)} 个，升级布景可以多放）`, 'warning'); return false; }
    if (!(this.freeDecor(gs)[id] > 0)) { Game.notify?.('这件装饰没有空闲的了（鱼缸里或别的展区在用）', 'warning'); return false; }
    h.decor.push(id); this._rate = null;
    return true;
  },
  /** 一键布展: pick themes for empty halls and fill them with the best-fitting fish and decor. */
  autoArrange(gs = this.gs(), opts = {}) {
    const e = this.ensure(gs); if (!e) return;
    this.prune(gs);
    const used = new Set(), taken = new Set(e.halls.map(h => h.theme).filter(Boolean));
    if (!opts.onlyEmpty) for (const h of e.halls) { h.fish = []; h.decor = []; }
    for (const h of e.halls) for (const id of h.fish) used.add(id);
    const pool = () => (gs.tankFish || []).filter(f => !used.has(f.id));
    for (const h of e.halls) {
      if (h.fish.length && opts.onlyEmpty) continue;
      if (!h.theme || !opts.keepThemes) {
        if (h.theme) taken.delete(h.theme);
        let best = null, bestS = -1;
        for (const t of Object.keys(EXPO_THEMES)) {
          if (taken.has(t)) continue;
          const c = pool().map(f => this.fit(t, f) * Math.pow(this.value(f), 0.4)).filter(v => v > 0).sort((a, b) => b - a).slice(0, this.slots(h));
          const s = c.reduce((a, v) => a + v, 0);
          if (s > bestS) { bestS = s; best = t; }
        }
        h.theme = best || h.theme; if (h.theme) taken.add(h.theme);
      }
      if (!h.theme) continue;
      // best fitting fish, distinct species first
      const cand = pool().filter(f => this.fit(h.theme, f) > 0).sort((a, b) => (this.fit(h.theme, b) - this.fit(h.theme, a)) || (this.value(b) - this.value(a)));
      const species = new Set();
      for (const pass of [0, 1]) for (const f of cand) {
        if (h.fish.length >= this.slots(h) || used.has(f.id)) continue;
        if (pass === 0 && species.has(f.type)) continue;
        h.fish.push(f.id); used.add(f.id); species.add(f.type);
      }
      const free = this.freeDecor(gs);
      const ids = Object.keys(free).filter(id => this.decorMatch(h.theme, id)).sort((a, b) => DECOR_DEFS[b].beauty - DECOR_DEFS[a].beauty);
      for (const id of ids) { if (h.decor.length >= this.decorSlots(h)) break; if ((this.freeDecor(gs)[id] || 0) > 0) h.decor.push(id); }
    }
    this._rate = null;
    Game._requestAutosave?.();
  },

  /* ---------- misc ---------- */
  /** One-time tip when the aquarium can be opened. */
  checkUnlockTip() {
    const gs = this.gs(), e = this.ensure(gs); if (!e || e.open || e.notes.unlockTip) return;
    if (!this.unlocked(gs)) return;
    e.notes.unlockTip = 1;
    setTimeout(() => Game.notify?.('镇上的人都在说：老海的水族馆该正式对外开放啦！去「鱼缸 → 展馆」看看吧', 'achievement'), 1400);
    Game._requestAutosave?.();
  },
};

/* ==========================================================================
   Hooks: clock, save / load, the old ticket system, the day summary, achievements
   ========================================================================== */
GameBus.on('clock:minute', (c, moved) => { try { Expo.tick(moved, c); } catch (e) { console.warn('expo tick', e); } });
GameBus.on('day:start', () => { try { Expo.checkUnlockTip(); } catch (e) { /* */ } });
GameBus.on('aqua:tick', () => { if (Game.state && !(Game.state.expo?.notes?.unlockTip) && Game.state.clock?.minute % 60 === 0) Expo.checkUnlockTip(); });

(() => {
  // state on new game / load (same pattern as js/events.js)
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._v4bPending; this._v4bPending = null;
    if (gs) { if (pend) gs.expo = pend; Expo.ensure(gs); Expo._rate = null; }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v4bPending = null; return origNew.apply(this, arguments); };
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.expo) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.expo = JSON.parse(JSON.stringify(gs.expo)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V4-B save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const ex = data && data.expo && typeof data.expo === 'object' && !Array.isArray(data.expo) ? data.expo : null;
    const d = origMigrate.call(this, data);
    Game._v4bPending = ex;
    return d;
  };

  // The old per-tank ticket system: capped before opening, absorbed into the public aquarium after.
  const origVPD = Aquarium.visitorsPerDay;
  Aquarium.visitorsPerDay = function (gs = Game.state, ...a) {
    if (Expo.isOpen(gs)) return 0; // the 主厅 is part of the public aquarium now (Expo.tick pays)
    return origVPD.call(this, gs, ...a);
  };
  const origPay = Aquarium.payTickets;
  Aquarium.payTickets = function (gs = Game.state) {
    const td = this.today(gs);
    if (!Expo.isOpen(gs) && td && td.tickets > EXPO.PRIVATE_CAP) {
      td.tickets = EXPO.PRIVATE_CAP;
      if (!td.capped) {
        td.capped = true;
        const e = Expo.ensure(gs);
        if (Expo.unlocked(gs) && e && !e.notes['cap' + td.day]) {
          e.notes['cap' + td.day] = 1;
          setTimeout(() => Game.notify?.(`小鱼缸今天接待不下更多客人了（门票上限 ${EXPO.PRIVATE_CAP}）。开张水族馆就能迎接更多游客！`, 'info'), 300);
        }
      }
    }
    return origPay.call(this, gs);
  };
  const origEnd = Aquarium.endDay;
  Aquarium.endDay = function (gs = Game.state) {
    const res = origEnd.call(this, gs);
    try {
      const x = Expo.endDay(gs);
      if (x && res) { res.visitors = x.visitors; res.tickets = x.income; res.comments = x.comments.map(c => ({ who: c.who, text: c.text })); res.expo = x; }
    } catch (e) { console.warn('expo endDay', e); }
    return res;
  };
  const origOver = Aquarium.overnight;
  Aquarium.overnight = function (gs = Game.state) { const r = origOver.call(this, gs); try { Expo.overnight(gs); } catch (e) { /* */ } return r; };

  // Day summary: 口碑 row under the ticket row
  const origSum = UIManager.showDaySummary;
  UIManager.showDaySummary = function (sum) {
    const r = origSum.apply(this, arguments);
    try {
      const x = sum && sum.aqua && sum.aqua.expo; if (!x) return r;
      const body = document.querySelector('#p5-modal .p5-summary .ds-body'); if (!body) return r;
      const d = x.rep - x.repBefore, arrow = d > 0 ? `<span class="ds-plus">↑${d}</span>` : d < 0 ? `<span class="ds-minus">↓${-d}</span>` : '';
      const extra = [x.shop ? `纪念品 +${x.shop}` : '', x.cafe ? `咖啡 +${x.cafe}` : ''].filter(Boolean).join(' · ');
      body.insertAdjacentHTML('beforeend', `<div class="ds-row v4b-ds-row"><span class="ds-ic">${icon('heart', 18)}</span><span class="ds-k">水族馆口碑</span><span class="ds-v">${x.rep} ${arrow}</span>
        <div class="ds-note">门票 +${x.tickets}${extra ? ' · ' + extra : ''} · ${x.halls.filter(h => h.theme).map(h => `${EXPO_THEMES[h.theme].name} ${h.grade}`).join(' · ') || '展区还空着'}</div></div>`);
    } catch (e) { console.warn('expo summary', e); }
    return r;
  };

  // The tank's star badge: once open, its status line talks about the public aquarium.
  const origHud = UIManager.p7Hud;
  if (origHud) UIManager.p7Hud = function () {
    const r = origHud.apply(this, arguments);
    try {
      const gs = Game.state, el = document.getElementById('p7-hud');
      if (el && Expo.isOpen(gs)) {
        const td = Expo.today(gs), st = el.querySelector('.p7-hud-st');
        const txt = Expo.hallsOpenNow() ? `水族馆营业中 · 今日 ${td.visitors} 位游客` : Clock.state().minute < EXPO.OPEN ? '水族馆 09:00 开门' : `已打烊 · 今日 ${td.visitors} 位游客`;
        if (st && st.textContent !== txt) { st.textContent = txt; st.classList.toggle('open', Expo.hallsOpenNow()); }
      }
    } catch (e) { /* */ }
    return r;
  };

  // Achievements (js/achievements.js): the 水族馆 group gets the public-aquarium goals.
  if (typeof V3HAch !== 'undefined') {
    const origDefs = V3HAch.defs;
    V3HAch.defs = function () {
      const list = origDefs.apply(this, arguments), c = (cur, max) => [Math.min(cur, max), max];
      const ex = gs => gs.expo || {};
      list.push(
        { id: 'v4b_open', group: 'aqua', name: '开张大吉', desc: '把外公的鱼缸变成真正的公共水族馆', pearls: 2, prog: gs => c(ex(gs).open ? 1 : 0, 1) },
        { id: 'v4b_halls4', group: 'aqua', name: '四大展区', desc: `水族馆扩建到 ${EXPO.MAX_HALLS} 个主题展区`, pearls: 3, prog: gs => c((ex(gs).halls || []).length * (ex(gs).open ? 1 : 0), EXPO.MAX_HALLS) },
        { id: 'v4b_grade_s', group: 'aqua', name: '镇馆之宝', desc: '布置出一个 S 级主题展区', pearls: 3, prog: gs => c(ex(gs).best && ex(gs).best.grade === 'S' ? 1 : 0, 1) },
        { id: 'v4b_rep80', group: 'aqua', name: '口碑爆棚', desc: '水族馆口碑达到 80', pearls: 3, prog: gs => c(Math.round(ex(gs).open ? ex(gs).rep || 0 : 0), 80) },
        { id: 'v4b_visitors', group: 'aqua', name: '游客如织', desc: '水族馆累计接待 5000 位游客', pearls: 2, prog: gs => c(ex(gs).total ? ex(gs).total.visitors : 0, 5000) },
        { id: 'v4b_show_any', group: 'aqua', name: '评展会新秀', desc: '在年度评展会上拿到名次（前三名）', pearls: 2, prog: gs => { const t = ex(gs).show?.trophies || {}; return c((t.gold || 0) + (t.silver || 0) + (t.bronze || 0), 1); } },
        { id: 'v4b_show_gold', group: 'aqua', name: '金奖育种家', desc: '在年度评展会上夺得金奖', pearls: 5, prog: gs => c(ex(gs).show?.trophies?.gold || 0, 1) },
      );
      return list;
    };
    GameBus.on('expo:open', () => setTimeout(() => V3HAch.check?.(), 600));
    GameBus.on('expo:upgrade', () => setTimeout(() => V3HAch.check?.(), 600));
    GameBus.on('expo:day', () => setTimeout(() => V3HAch.check?.(), 2500));
  }
})();
