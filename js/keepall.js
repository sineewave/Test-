'use strict';
// AquaWorld — V6-T 每条鱼都能养：家用鱼缸 / 水族馆大型展缸（开放海域缸 · 深海巨缸 · 超大巨型缸）/ 暂养池，功能鱼退役
/* ==========================================================================
   V6-T — KEEP EVERY FISH
   Player feedback: 「比目鱼、真鲷不能当观赏鱼？看着能繁育却放不进缸，繁育还有什么意义？」 + the S.E.A. Aquarium idea:
   the public aquarium grows into tank TYPES that can't be mixed, unlocked step by step.
   · Every species: def.habitat 'home' | 'big' and def.tankType 'fresh' | 'reef' | 'coast' | 'ocean' | 'deep' | 'giant'
     (FISH_TANK_TYPES, js/core/data.js). def.tankable stays (always true).
   · Home fish live in the home tank; their tankType decides which exhibit halls they fit (水草缸 = 河川四季, 珊瑚礁缸 =
     热带珊瑚 …) — Expo.toggleFish refuses a fish that doesn't fit, with a friendly 「X 需要 Y」 message.
   · Big fish need the public aquarium's tank of their type (KEEP_TANKS, built in order: 开放海域缸 → 深海巨缸 /
     超大巨型缸). Until it is built they wait in the 暂养池 (KEEP.POOL_CAP) or get sold. Big-tank fish grow slowly on
     the game clock, are fed by the staff (KEEP.BIG_UPKEEP / fish / day) and each tank adds visitors to Expo.report.
   · The stack (功能鱼) system is gone: 鲤鱼 / 鳕鱼 are normal fish. Old stacks convert once on load (SaveSystem hook):
     up to KEEP.MIG_FISH_PER_TYPE fish per species into the basket (basket cap permitting), the rest paid at the old
     stack price, with a one-time notice. Quick selling: Game.sellCommonBasket and the catch card's 「直接卖掉」.
   · Breeding: Keep.breedList = home tank + every built big tank. Home × big and cross-tank pairs are refused; big
     species lay ×KEEP.BIG_INTERVAL as slowly with ≤ KEEP.BIG_CLUTCH eggs, big legends ×KEEP.LEGEND_INTERVAL with 1.
   · Home-tank behaviour: dwell 'bottom' rests on the sand (比目鱼 / 海参 / 蓝点魟), dwell 'patrol' swims steady laps.
   Later (room left in the data, not built): free arrangement across tanks, per-tank shapes, diving inside tanks.
   State (saved through SaveSystem hooks, js/core/save.js untouched): gs.keep = { v:2,
     tanks:{ <KEEP_TANKS id>:{ built, lvl, day, fish:[Fish] } }, pool:[Fish], bred:{typeId:1}, mig, notice, upkeep }
   ========================================================================== */
const KEEP = { // V6-T balance constants (reconcile with V6-N at merge)
  POOL_CAP: 3,                    // 暂养池 slots (free, fish don't grow there)
  BIG_UPKEEP: 60,                 // coins per big-tank fish per day (staff + food), paid at day end
  BIG_GROW: 0.15,                 // big fish grow slowly: × the home tank's growth speed (成鱼 after ~8 game days, 精品 after ~5 weeks)
  BIG_MOOD: [0, 66, 74, 82],      // the mood the staff keeps by tank level (unpaid upkeep: −25)
  BIG_WEIGHT: 0.3,                // each big tank's score weight in Expo visitors (a theme hall = 1, 主厅 = 1.5)
  SMALL_UPKEEP: 15,               // coins per fish per day in the 水草缸 / 珊瑚礁缸 (small fish eat little)
  SMALL_GROW: 0.6,                // small public tanks: × the home tank's growth speed
  SMALL_WEIGHT: 0.15,             // each small public tank's score weight in Expo visitors (once the aquarium is open)
  BIG_INTERVAL: 1.5, BIG_MAXDAYS: 8, BIG_CLUTCH: 2,         // big species in the breeding room
  LEGEND_INTERVAL: 3, LEGEND_MAXDAYS: 12, LEGEND_CLUTCH: 1, // big legends (中华鲟, 皇带鱼, 腔棘鱼, 鲸鲨, …)
  MIG_FISH_PER_TYPE: 4,           // old stacks → at most this many real fish per species into the basket
  MIG_OLD_PRICE: { 14: 10, 25: 6 }, // old stack sale price per fish (basePrice 5 / 3 × SELL_PRICE_MULT 2)
  QUICK_VM_MAX: 1.35,             // 一键卖出 skips fish whose genes are worth more than this (×value) or show a fancy variant
  FIRST_BREED_SCORE: 5,           // 探索分 for raising the first fry of a species (replaces cod's 10 → 5 换积分)
};
/** The public aquarium's tanks. 水草缸 / 珊瑚礁缸 (small) are cheap and early and take home fish of that tankType; the big
 *  ones need the aquarium open and take the big species of their tankType. The home tank keeps mixing anything small.
 *  wide: the stage is this many screens wide on a phone (it scrolls sideways). */
const KEEP_TANKS = {
  // small public tanks: cheap and early (no need to open the aquarium first); home fish of the matching tankType
  fresh: { name: '水草缸', icon: 'plant', color: '#6cc07a', small: true, cost: 1200, upCost: [3000, 6000], cap: [0, 6, 9, 12], needs: null, wide: 1,
    desc: '淡水小鱼：金鱼、锦鲤、七彩神仙、霓虹灯鱼……', water: ['#3f8a6a', '#24604a', '#123828'] },
  reef: { name: '珊瑚礁缸', icon: 'coral', color: '#ff9c86', small: true, cost: 2500, upCost: [4000, 8000], cap: [0, 6, 9, 12], needs: 'fresh', wide: 1,
    desc: '珊瑚礁小鱼：小丑鱼、蓝唐鱼、皇帝神仙……', water: ['#2a9fc0', '#1a6f96', '#0c3f62'] },
  ocean: { name: '开放海域缸', icon: 'wave', color: '#4f8fd8', cost: 15000, upCost: [22000, 45000], cap: [0, 4, 6, 8], needs: null, wide: 1,
    desc: '金枪鱼、旗鱼、剑鱼、锤头鲨、珍鲹这些远洋快手', water: ['#1e5f9a', '#123d6e', '#0a2347'] },
  deep: { name: '深海巨缸', icon: 'bulb', color: '#8a8fe8', cost: 24000, upCost: [36000], cap: [0, 3, 5], needs: 'ocean', wide: 1,
    desc: '腔棘鱼、皱鳃鲨：要冷、要暗的老古董', water: ['#162452', '#0c1534', '#05091a'] },
  giant: { name: '超大巨型缸', icon: 'wave', color: '#43b8c8', cost: 45000, upCost: [70000], cap: [0, 3, 5], needs: 'ocean', wide: 2.4,
    desc: '鲸鲨、蝠鲼、皇带鱼、睡鲨……最大的家伙们', water: ['#2a86b8', '#175a8a', '#0b3058'] },
};

const Keep = {
  /* ---------- state ---------- */
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  ensure(gs = this.gs()) {
    if (!gs) return null;
    let k = gs.keep;
    if (!k || typeof k !== 'object' || Array.isArray(k)) k = gs.keep = {};
    k.v = 2;
    if (!k.tanks || typeof k.tanks !== 'object') k.tanks = {};
    for (const id of Object.keys(KEEP_TANKS)) {
      let t = k.tanks[id]; if (!t || typeof t !== 'object') t = k.tanks[id] = {};
      t.built = !!t.built;
      t.lvl = t.built ? Math.max(1, Math.min(KEEP_TANKS[id].cap.length - 1, Math.round(Number(t.lvl) || 1))) : 0;
      if (!Array.isArray(t.fish)) t.fish = [];
    }
    if (!Array.isArray(k.pool)) k.pool = [];
    if (!k.bred || typeof k.bred !== 'object') k.bred = {};
    if (!k.upkeep || typeof k.upkeep !== 'object') k.upkeep = { day: 0, paid: 0, due: 0 };
    k.mig = Number(k.mig) || 0;
    return k;
  },
  _def(f) { return f && (f.def || FISH_TYPES[f.type ?? f.id] || f); },
  habitat(f) { return fishHabitat(this._def(f)); },
  isBigSpecies(f) { return this.habitat(f) === 'big'; },
  tankType(f) { return fishTankType(this._def(f)); },
  /** Which public big tank a big species needs (null for home fish). */
  tankOf(f) { if (!this.isBigSpecies(f)) return null; const t = this.tankType(f); return KEEP_TANKS[t] && !KEEP_TANKS[t].small ? t : 'ocean'; },
  /** The small public tank a home fish may move into (水草缸 / 珊瑚礁缸), or null. */
  smallTankOf(f) { if (this.isBigSpecies(f)) return null; const t = this.tankType(f); return KEEP_TANKS[t] && KEEP_TANKS[t].small ? t : null; },
  bigIds() { return Object.keys(KEEP_TANKS).filter(id => !KEEP_TANKS[id].small); },
  tankName(id) { return (KEEP_TANKS[id] || FISH_TANK_TYPES[id] || { name: '鱼缸' }).name; },
  tank(gs, id) { const k = this.ensure(gs); return k && k.tanks[id]; },
  built(gs, id) { const t = gs && gs.keep && gs.keep.tanks && gs.keep.tanks[id]; return !!(t && t.built); },
  anyBuilt(gs = this.gs()) { return this.bigIds().some(id => this.built(gs, id)); },
  bigBuilt(gs = this.gs()) { return this.anyBuilt(gs); }, // (V6-T first pass name)
  cap(gs, id) { const t = this.tank(gs, id); return t ? KEEP_TANKS[id].cap[t.lvl] || 0 : 0; },
  fishIn(gs, id) { const t = gs && gs.keep && gs.keep.tanks && gs.keep.tanks[id]; return (t && t.fish) || []; },
  poolCap() { return KEEP.POOL_CAP; },
  bigFish(gs = this.gs()) { const out = []; for (const id of this.bigIds()) out.push(...this.fishIn(gs, id)); return out; },
  /** Every fish in a public tank (small + big). */
  publicFish(gs = this.gs()) { const out = []; for (const id of Object.keys(KEEP_TANKS)) out.push(...this.fishIn(gs, id)); return out; },
  pool(gs = this.gs()) { return (gs && gs.keep && gs.keep.pool) || []; },
  allKept(gs = this.gs()) { return [...this.publicFish(gs), ...this.pool(gs)]; },
  isBigFish(gs, f) { return this.publicFish(gs).includes(f); },
  tankIdOfFish(gs, f) { return Object.keys(KEEP_TANKS).find(id => this.fishIn(gs, id).includes(f)) || null; },
  _mood(gs, id) { const k = this.ensure(gs), t = k.tanks[id]; return Math.max(30, (KEEP.BIG_MOOD[t.lvl] || 60) - (k.upkeep.unpaid ? 25 : 0)); },
  /** 「蓝鳍金枪鱼需要开放海域缸」 */
  needText(f) { const d = this._def(f); return this.isBigSpecies(f) ? `${d.name}需要${this.tankName(this.tankOf(f))}` : `${d.name}是${FISH_TANK_TYPES[this.tankType(f)].kind}，适合${FISH_TANK_TYPES[this.tankType(f)].name}`; },

  /** Confirm before losing fish (main's UIManager.confirmBig when present, else act directly). */
  confirm(opts, fn) {
    if (typeof UIManager !== 'undefined' && typeof UIManager.confirmBig === 'function') return UIManager.confirmBig(opts, fn);
    return fn();
  },

  /* ---------- placing fish ---------- */
  /** Where a basket fish would go right now: 'tank' | 'big' | 'pool' | 'full-tank' | 'full-big' */
  target(gs, f) {
    if (!this.isBigSpecies(f)) return gs.tankFish.length < (Game.tankCapacity ? Game.tankCapacity() : 12) ? 'tank' : 'full-tank';
    const id = this.tankOf(f);
    if (this.built(gs, id) && this.fishIn(gs, id).length < this.cap(gs, id)) return 'big';
    if (this.pool(gs).length < KEEP.POOL_CAP) return 'pool';
    return 'full-big';
  },
  /** The basket button: 放入鱼缸 / 送去开放海域缸 / 送去暂养池 / 暂养池已满. */
  keepBtnHTML(gs, f, short) {
    const t = this.target(gs, f), on = `onclick="UIManager.fishAct('toTank',${f.id},this)"`, id = this.tankOf(f);
    if (t === 'tank' || t === 'full-tank') return `<button class="btn btn-sm btn-primary" ${on}>${icon('tank', 16)}${short ? '入缸' : '放入鱼缸'}</button>`;
    if (t === 'big') return `<button class="btn btn-sm btn-primary v6t-bigbtn" ${on}>${icon(KEEP_TANKS[id].icon, 16)}${short ? '进展缸' : `送去${this.tankName(id)}`}</button>`;
    if (t === 'pool') return `<button class="btn btn-sm v6t-poolbtn" ${on} title="${_esc(this.needText(f))}；建好之前先在暂养池等着">${icon('wave', 16)}${short ? '暂养池' : '送去暂养池'}</button>`;
    return `<span class="income-hint v6t-full" title="${_esc(this.needText(f))}">${this.built(gs, id) ? `${this.tankName(id)}已满` : '暂养池已满'}</span>`;
  },
  /** Basket → its big tank / holding pool (Game.toTank calls this for big species). */
  moveBig(idx) {
    const gs = this.gs(), f = gs && gs.basket[idx]; if (!f) return false;
    const t = this.target(gs, f), k = this.ensure(gs), id = this.tankOf(f), nm = this.tankName(id);
    if (t === 'full-big') { Game.notify(this.built(gs, id) ? `${nm}满了（${this.cap(gs, id)} 条）——升级展缸，或者先卖掉几条` : `暂养池满了（${KEEP.POOL_CAP} 条）。${this.needText(f)}：在水族馆「扩建」里修建`, 'warning'); return false; }
    gs.basket.splice(idx, 1);
    this._prep(f, t === 'big' ? 'big' : 'pool');
    (t === 'big' ? k.tanks[id].fish : k.pool).push(f);
    AudioManager.sfxToTank?.();
    Game.notify(t === 'big' ? `${f.def.name} 搬进了${nm}！` : `${this.needText(f)}，先住进暂养池（${k.pool.length}/${KEEP.POOL_CAP}）`, 'success');
    Game._requestAutosave?.();
    UIManager.refresh?.('basket'); UIManager.updateHUD?.();
    return true;
  },
  _prep(f, where) {
    f.scene = where; f.captured = false;
    if (!Number.isFinite(f.mood)) f.mood = 65;
    if (where === 'big') f.mood = Math.max(f.mood, 60);
    f.x = 0; f.y = 0; f._v6t = null;
  },
  /** Pool → its big tank. */
  poolToBig(fid) {
    const gs = this.gs(), k = this.ensure(gs), i = k.pool.findIndex(f => f.id === fid); if (i < 0) return false;
    const f = k.pool[i], id = this.tankOf(f), nm = this.tankName(id);
    if (!this.built(gs, id)) { Game.notify(`${this.needText(f)}：在水族馆「扩建」里修建`, 'warning'); return false; }
    if (this.fishIn(gs, id).length >= this.cap(gs, id)) { Game.notify(`${nm}满了（${this.cap(gs, id)} 条）`, 'warning'); return false; }
    k.pool.splice(i, 1); this._prep(f, 'big'); k.tanks[id].fish.push(f);
    Game.notify(`${f.def.name} 从暂养池搬进了${nm}`, 'success');
    Game._requestAutosave?.(); this.renderView();
    return true;
  },
  _listOf(gs, fid) {
    const k = this.ensure(gs);
    for (const id of Object.keys(KEEP_TANKS)) if (k.tanks[id].fish.some(f => f.id === fid)) return k.tanks[id].fish;
    return k.pool.some(f => f.id === fid) ? k.pool : null;
  },
  /** Big tank / pool → basket. */
  toBasket(fid) {
    const gs = this.gs(), L = this._listOf(gs, fid); if (!L) return false;
    if (gs.basket.length >= (typeof _FISHING_BASKET_CAP === 'number' ? _FISHING_BASKET_CAP : 8)) { Game.notify('鱼篮已满！', 'warning'); return false; }
    const f = L.splice(L.findIndex(x => x.id === fid), 1)[0]; f.moveTo('basket'); gs.basket.push(f);
    Game.notify(`${f.def.name} 移到了鱼篮`, 'info');
    Game._requestAutosave?.(); this.renderView(); UIManager.updateHUD?.();
    return true;
  },
  /** Sell / release a big-tank or pool fish (asks first: it cannot be undone). */
  sellKept(fid, release) {
    const gs = this.gs(), L = this._listOf(gs, fid); if (!L) return false;
    const f = L.find(x => x.id === fid), price = getSellPrice(f);
    const go = () => {
      const i = L.indexOf(f); if (i < 0) return;
      L.splice(i, 1);
      if (release) { gs.stats.released = (gs.stats.released || 0) + 1; Game.notify(`${f.def.name} 回到了大海`, 'info'); }
      else { gs.coins += price; try { Bloodline.noteSale?.(f); } catch (e) { /* */ } AudioManager.sfxSell?.(); Game.notify(`卖出 ${f.def.name} +${price}🪙`, 'success'); }
      Game._requestAutosave?.(); UIManager.updateHUD?.(); this.renderView();
    };
    return this.confirm({ title: release ? `放生 ${fishDisplayName(f)}？` : `卖掉 ${fishDisplayName(f)}？`, body: release ? '放生后就找不回来了。' : `卖出可得 ${price} 金币，卖掉就找不回来了。`, ok: release ? '放生' : '卖出', cancel: '再想想', danger: true }, go);
  },

  /* ---------- quick sell ---------- */
  /** A plain common fish: no name, wild (gen 1), no fancy variant / gene value ≤ KEEP.QUICK_VM_MAX, not bubbled, no mutation. */
  quickSellable(f) {
    if (!f || !f.def || f.def.rarity !== 'common' || (f.nick || '').trim() || (f.generation || 1) > 1 || f.bubbled || (f.mutations && f.mutations.length)) return false;
    try {
      const g = genomeOf(f), v = genomeVariant(g);
      if (Genetics2.valueMultiplier(g) > KEEP.QUICK_VM_MAX || !['normal', 'stripe', 'spot'].includes(v)) return false; // a pretty one is worth a look
    } catch (e) { /* legacy */ }
    try { if (typeof Bloodline !== 'undefined' && Bloodline.awakened && Bloodline.awakened(f)) return false; } catch (e) { /* */ }
    return true;
  },
  loosePrice(f) { try { return getSellPrice(f); } catch (e) { return Math.ceil((f.def.basePrice || 5) * SELL_PRICE_MULT); } },
  sellLoose(gs, f) { const p = this.loosePrice(f); gs.coins += p; try { Bloodline.noteSale?.(f); } catch (e) { /* */ } UIManager.updateHUD?.(); return p; },
  quickSellInfo(gs = this.gs()) {
    const L = (gs?.basket || []).filter(f => this.quickSellable(f));
    return { n: L.length, coins: L.reduce((s, f) => s + this.loosePrice(f), 0), list: L };
  },

  /* ---------- breeding ---------- */
  breedList(gs = this.gs()) {
    if (!gs) return [];
    return [...gs.tankFish.filter(f => f.def && f.def.tankable !== false), ...this.publicFish(gs)];
  },
  /** Why this pair cannot go to the breeding room (null = fine). */
  pairBlock(a, b, gs = this.gs()) {
    const ha = this.habitat(a), hb = this.habitat(b);
    if (ha !== hb) return '体型差太多：家用鱼缸的鱼和水族馆大展缸的大鱼没法配对';
    if (ha === 'big') {
      const ta = this.tankOf(a), tb = this.tankOf(b);
      if (ta !== tb) return `${a.def.name}住${this.tankName(ta)}，${b.def.name}住${this.tankName(tb)}，水域不同，没法配对`;
      if (!this.built(gs, ta)) return `${this.needText(a)}：建好之后才能繁育`;
    }
    return null;
  },
  pairNote(a, b) {
    const legend = [a, b].some(f => f.def.rarity === 'legendary' && this.isBigSpecies(f));
    if (legend) return `传说大鱼繁殖得很慢：间隔约 ${KEEP.LEGEND_INTERVAL} 倍，每窝最多 ${KEEP.LEGEND_CLUTCH} 枚卵`;
    if (this.isBigSpecies(a)) return `大型鱼繁殖较慢：间隔约 ${KEEP.BIG_INTERVAL} 倍，每窝最多 ${KEEP.BIG_CLUTCH} 枚卵，鱼苗长大后搬进${this.tankName(this.tankOf(a))}`;
    return '';
  },
  /** Breeding-room pace for the current pair: interval multiplier, max days between clutches, clutch cap. */
  breedK(br) {
    const P = [br && br.fishA, br && br.fishB].filter(Boolean).map(p => FISH_TYPES[p.type]).filter(Boolean);
    if (P.some(d => d.rarity === 'legendary' && fishHabitat(d) === 'big')) return { interval: KEEP.LEGEND_INTERVAL, maxDays: KEEP.LEGEND_MAXDAYS, clutch: KEEP.LEGEND_CLUTCH };
    if (P.some(d => fishHabitat(d) === 'big')) return { interval: KEEP.BIG_INTERVAL, maxDays: KEEP.BIG_MAXDAYS, clutch: KEEP.BIG_CLUTCH };
    return { interval: 1, maxDays: 5, clutch: 10 };
  },
  detach(gs, fishes) { const k = this.ensure(gs); for (const id of Object.keys(KEEP_TANKS)) k.tanks[id].fish = k.tanks[id].fish.filter(f => !fishes.includes(f)); },
  /** A parent comes back from the breeding room: home → tank, big → its big tank (or the pool). Returns the place name. */
  returnHome(gs, f) {
    const k = this.ensure(gs);
    if (!this.isBigSpecies(f)) { gs.tankFish.push(f); return '鱼缸'; }
    const id = this.tankOf(f), nm = this.tankName(id);
    if (this.built(gs, id) && k.tanks[id].fish.length < this.cap(gs, id)) { this._prep(f, 'big'); k.tanks[id].fish.push(f); return nm; }
    if (k.pool.length < KEEP.POOL_CAP || !this.built(gs, id)) { this._prep(f, 'pool'); k.pool.push(f); return '暂养池'; }
    this._prep(f, 'big'); k.tanks[id].fish.push(f); return nm; // over the cap rather than lose a parent
  },

  /* ---------- the big tanks (public-aquarium expansions) ---------- */
  /** null = can build now, else why not. */
  lockWhy(gs, id) {
    const T = KEEP_TANKS[id]; if (!T) return '没有这种展缸';
    if (T.small) {
      if (gs && gs.story && gs.story.done === false) return '先跟外公学会养鱼';
      if (T.needs && !this.built(gs, T.needs)) return `先建好${this.tankName(T.needs)}`;
      return null;
    }
    if (typeof Expo === 'undefined' || !Expo.isOpen(gs)) return '水族馆开张后可以扩建';
    if (T.needs && !this.built(gs, T.needs)) return `先建好${this.tankName(T.needs)}`;
    return null;
  },
  nextCost(gs = this.gs(), id = 'ocean') {
    const t = this.tank(gs, id), T = KEEP_TANKS[id]; if (!t || !T) return null;
    return !t.built ? T.cost : T.upCost[t.lvl - 1] ?? null;
  },
  build(gs = this.gs(), id = 'ocean') {
    const k = this.ensure(gs), t = k && k.tanks[id], T = KEEP_TANKS[id]; if (!t) return false;
    const why = this.lockWhy(gs, id); if (why) { Game.notify(`${T.name}：${why}`, 'warning'); return false; }
    const cost = this.nextCost(gs, id); if (cost == null) return false;
    if (!this._spend(gs, cost, t.built ? `升级${T.name}` : T.name)) return false;
    if (!t.built) { t.built = true; t.lvl = 1; t.day = gs.clock?.day || 1; Game.notify(`🐋 ${T.name}落成！${T.desc}终于有家了（${this.cap(gs, id)} 条）`, 'achievement'); }
    else { t.lvl++; Game.notify(`${T.name}升到 Lv${t.lvl}：能住 ${this.cap(gs, id)} 条`, 'success'); }
    // waiting fish of this tank move in by themselves
    for (const f of k.pool.slice()) { if (t.fish.length >= this.cap(gs, id)) break; if (this.tankOf(f) !== id) continue; k.pool.splice(k.pool.indexOf(f), 1); this._prep(f, 'big'); t.fish.push(f); }
    if (typeof Expo !== 'undefined') Expo._rate = null;
    Game._requestAutosave?.(); this.renderView();
    return true;
  },
  _spend(gs, cost, what) {
    if (typeof Expo !== 'undefined' && Expo.spend) return Expo.spend(gs, cost, what);
    if ((gs.coins || 0) < cost) { Game.notify(`金币不够：${what}需要 ${cost} 金币`, 'warning'); return false; }
    gs.coins -= cost; UIManager.updateHUD?.(); return true;
  },
  /** Home tank / basket → a small public tank (水草缸 / 珊瑚礁缸). */
  toSmall(fid, gs = this.gs()) {
    let L = gs.tankFish, i = L.findIndex(f => f.id === fid);
    if (i < 0) { L = gs.basket; i = L.findIndex(f => f.id === fid); }
    if (i < 0) return false;
    const f = L[i], id = this.smallTankOf(f);
    if (!id) { Game.notify(`${this.needText(f)}，水族馆还没有它的展缸——就住家里的鱼缸吧`, 'info'); return false; }
    if (!this.built(gs, id)) { Game.notify(`${this.needText(f)}：先建好${this.tankName(id)}`, 'warning'); return false; }
    if (this.fishIn(gs, id).length >= this.cap(gs, id)) { Game.notify(`${this.tankName(id)}满了（${this.cap(gs, id)} 条）`, 'warning'); return false; }
    L.splice(i, 1);
    try { for (const h of gs.expo?.halls || []) h.fish = h.fish.filter(x => x !== fid); } catch (e) { /* */ }
    this._prep(f, 'big'); gs.keep.tanks[id].fish.push(f);
    Game.notify(`${f.def.name} 搬进了${this.tankName(id)}`, 'success');
    Game._requestAutosave?.(); UIManager.updateHUD?.(); this.renderView();
    return true;
  },
  /** Small public tank → home tank. */
  toHome(fid, gs = this.gs()) {
    const L = this._listOf(gs, fid); if (!L) return false;
    const cap = Game.tankCapacity ? Game.tankCapacity() : 12;
    if (gs.tankFish.length >= cap) { Game.notify(`家里的鱼缸满了（${cap} 条）`, 'warning'); return false; }
    const f = L.splice(L.findIndex(x => x.id === fid), 1)[0]; f.moveTo('tank');
    if (typeof Aquarium !== 'undefined') { Aquarium.ensureFish(f); f.hunger = Math.min(f.hunger, 30); }
    gs.tankFish.push(f);
    Game.notify(`${f.def.name} 回到了家里的鱼缸`, 'info');
    Game._requestAutosave?.(); UIManager.updateHUD?.(); this.renderView();
    return true;
  },
  /** One big tank's exhibit score 0–100 (same parts as an Expo hall: 契合 30 · 多样 20 · 珍稀 20 · 布景 15 · 照料 15). */
  tankScore(gs, id) {
    const t = gs && gs.keep && gs.keep.tanks && gs.keep.tanks[id];
    const F = t && t.built ? t.fish : [], n = F.length;
    const out = { id, total: 0, n, fit: 0, variety: 0, rarity: 0, decor: 0, care: 0, species: 0, grade: 'D' };
    if (!n) return out;
    let val = 0, mood = 0;
    for (const f of F) { val += typeof Expo !== 'undefined' ? Expo.value(f) : f.def.basePrice; mood += f.mood ?? 65; }
    out.species = new Set(F.map(f => f.type)).size;
    out.fit = 30;
    out.variety = 20 * Math.min(1, out.species / 4);
    out.rarity = 20 * (1 - Math.exp(-(val / n) / 90));
    out.decor = 15 * t.lvl / (KEEP_TANKS[id].cap.length - 1);
    out.care = 15 * (mood / n) / 100;
    const crowd = n >= 3 ? 1 : 0.55 + 0.15 * n;
    out.total = Math.round(Math.min(100, (out.fit + out.variety + out.rarity + out.decor + out.care) * crowd));
    out.grade = typeof Expo !== 'undefined' ? Expo.grade(out.total) : 'D';
    return out;
  },
  /** All big tanks: { total (Σ), n, tanks:{id:score} } */
  bigScore(gs = this.gs()) {
    const out = { total: 0, n: 0, tanks: {} };
    out.weighted = 0;
    for (const id of Object.keys(KEEP_TANKS)) { const s = this.tankScore(gs, id); out.tanks[id] = s; out.total += s.total; out.n += s.n; out.weighted += s.total * (KEEP_TANKS[id].small ? KEEP.SMALL_WEIGHT : KEEP.BIG_WEIGHT); }
    return out;
  },
  /** Game clock: big-tank fish grow slowly (fed by the staff); the pool is cramped (no growth, mood stays low). */
  tick(moved) {
    const gs = this.gs(); if (!gs || !gs.keep || !gs.keep.tanks || !moved) return;
    const k = gs.keep, kk = 1 - Math.exp(-moved / 120);
    for (const id of Object.keys(KEEP_TANKS)) {
      const t = k.tanks[id]; if (!t || !t.fish.length) continue;
      const target = this._mood(gs, id);
      for (const f of t.fish) {
        if (!Number.isFinite(f.mood)) f.mood = 65;
        f.mood += (target - f.mood) * kk;
        f.age = (f.age || 0) + (typeof AQ !== 'undefined' ? AQ.GROW_PER_MIN : 1) * (KEEP_TANKS[id].small ? KEEP.SMALL_GROW : KEEP.BIG_GROW) * moved * (0.6 + 0.8 * f.mood / 100);
      }
    }
    for (const f of k.pool) { if (!Number.isFinite(f.mood)) f.mood = 50; f.mood += (45 - f.mood) * kk; }
  },
  /** Day end (inside Expo.endDay): pay the staff. Unpaid upkeep makes the big fish sad tomorrow. */
  payUpkeep(gs = this.gs()) {
    const k = this.ensure(gs); if (!k) return 0;
    const due = KEEP.BIG_UPKEEP * this.bigFish(gs).length + KEEP.SMALL_UPKEEP * (this.publicFish(gs).length - this.bigFish(gs).length); if (!due) return 0;
    const paid = Math.min(due, Math.max(0, Math.floor(gs.coins || 0)));
    gs.coins -= paid;
    k.upkeep = { day: gs.clock?.day || 0, paid, due, unpaid: paid < due };
    if (due) GameBus.emit?.('keep:upkeep', { due, paid });
    // V6 fix: say so — the nightly upkeep used to vanish silently
    if (due) setTimeout(() => Game.notify?.(paid < due ? `展缸伙食费 ${due} 金币，只付得起 ${paid}——鱼有点不开心` : `付了展缸伙食费 ${paid} 金币`, paid < due ? 'warning' : 'info'), 1200);
    return paid;
  },
  /** Exhibit halls: may this home fish go into a hall of this theme? (Expo.fit > 0 = the theme's waters / look.) */
  hallFits(theme, f) { try { return Expo.fit(theme, f) > 0; } catch (e) { return true; } },
  hallRefusal(theme, f) {
    const T = EXPO_THEMES[theme], ok = Object.keys(EXPO_THEMES).filter(t => this.hallFits(t, f)).map(t => `「${EXPO_THEMES[t].name}」`);
    return `${this.needText(f)}，放不进「${T ? T.name : '这个展区'}」${ok.length ? `——放到${ok.join('或')}吧` : ''}`;
  },

  /* ---------- first-bred bonus (探索分) ---------- */
  noteBred(baby) {
    const gs = this.gs(), k = this.ensure(gs); if (!k || !baby) return;
    if (k.bred[baby.type]) return;
    k.bred[baby.type] = 1;
    if (KEEP.FIRST_BREED_SCORE > 0 && typeof Game._addScore === 'function') {
      Game._addScore(KEEP.FIRST_BREED_SCORE);
      Game.notify(`🧬 第一次养大${baby.def.name}的鱼苗！探索 +${KEEP.FIRST_BREED_SCORE}`, 'achievement');
    }
  },

  /* ---------- save migration ---------- */
  /** Old stacks (gs.stacks) → real basket fish (up to MIG_FISH_PER_TYPE per species, basket cap) + coins for the rest. */
  migrateStacks(d) {
    const st = d.stacks && typeof d.stacks === 'object' ? d.stacks : {};
    const k = d.keep;
    const cap = typeof _FISHING_BASKET_CAP === 'number' ? _FISHING_BASKET_CAP : 8;
    const rows = [];
    let coins = 0, made = 0, total = 0;
    let maxId = 0;
    for (const f of [...d.tankFish, ...d.basket, ...Object.values(k.tanks).flatMap(t => t.fish || []), ...k.pool]) if (Number.isInteger(f.id) && f.id > maxId) maxId = f.id;
    for (const [t, nRaw] of Object.entries(st)) {
      const type = Number(t), n = Math.max(0, Math.floor(Number(nRaw) || 0)), def = FISH_TYPES[type];
      if (!n || !def) continue;
      total += n;
      const room = Math.max(0, cap - d.basket.length), fishN = Math.min(n, KEEP.MIG_FISH_PER_TYPE, room);
      for (let i = 0; i < fishN; i++) {
        const seed = _strHash(`v6t-mig|${type}|${i}|${maxId}`);
        const g = wildGenome(type, { seed });
        d.basket.push({ id: ++maxId, type, age: 0, birthScale: 0.55 + ((seed >>> 8) % 100) / 100 * 0.15, gender: i % 2 ? 'F' : 'M',
          level: 1, xp: 0, genes: g, colorVariant: genomeVariant(g), parentA: null, parentB: null, generation: 1, tameness: 0, nick: '', mutations: [], revealed: null });
      }
      const price = KEEP.MIG_OLD_PRICE[type] ?? Math.ceil((def.basePrice || 1) * SELL_PRICE_MULT);
      const c = (n - fishN) * price;
      coins += c; made += fishN;
      rows.push({ type, n, fish: fishN, coins: c });
    }
    d.stacks = {};
    if (!total) return null;
    d.coins = (Number(d.coins) || 0) + coins;
    return { rows, coins, fish: made, total };
  },
  _sanitizeList(L, legacy) {
    return (Array.isArray(L) ? L : []).filter(f => f && typeof f === 'object' && FISH_TYPES[f.type]).map(f => SaveSystem._migrateFishGenes(f, legacy));
  },

  /* ---------- one-time notice ---------- */
  showNotice() {
    const gs = this.gs(), k = gs && gs.keep, N = k && k.notice; if (!N) return;
    if (typeof UIManager === 'undefined' || !UIManager.p5Modal) return;
    const m = document.getElementById('p5-modal');
    if (m && !m.classList.contains('hidden')) { clearTimeout(this._noticeT); this._noticeT = setTimeout(() => this.showNotice(), 1500); return; }
    const parts = N.rows.map(r => `<li><span class="v6t-mig-th">${UIManager._fishThumb(r.type)}</span><span><b>${_esc(FISH_TYPES[r.type].name)} ×${r.n}</b><small>${r.fish ? `${r.fish} 条放进了鱼篮` : ''}${r.fish && r.coins ? ' · ' : ''}${r.coins ? `${r.fish ? '其余' : '鱼篮放不下，全部'}按老价钱换成 ${r.coins} 金币` : ''}</small></span></li>`).join('');
    const card = UIManager.p5Modal(`
      <div class="p5c-ic">${icon('fish', 28)}</div>
      <h3 class="p5c-title">鱼篓里的鱼都变成真正的鱼啦</h3>
      <div class="p5c-body v6t-mig">
        <p>「功能鱼」的叠放鱼篓取消了：<b>鲤鱼</b>和<b>鳕鱼</b>现在和别的鱼一样，可以入缸、可以繁育。</p>
        <ul class="v6t-mig-list">${parts}</ul>
        ${N.coins ? `<p class="v6t-mig-coins">${icon('coin', 16)}共 +${N.coins} 金币已经放进钱包</p>` : ''}
        <p class="v6t-mig-tip">想快点卖掉普通鱼？鱼篮里有「一键卖出普通鱼」；鱼篮满了时，钓到的普通鱼可以「直接卖掉」。<br>现在每种鱼都能养：小鱼住家里的鱼缸；金枪鱼、鲨鱼、鲸鲨这些大家伙住水族馆的「开放海域缸」「超大巨型缸」。</p>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary" data-a="ok">知道啦</button></div>`, 'p5-confirm v6t-mig-card', { dismissable: true });
    if (!card) return;
    k.notice = null; Game._requestAutosave?.();
    card.querySelector('[data-a=ok]').onclick = () => UIManager.p5CloseModal();
  },

  /* ---------- view: the big tanks / the holding pool ---------- */
  view: { el: null, cv: null, ctx: null, raf: 0, mode: 'ocean', W: 0, H: 0, t: 0, last: 0 },
  /** mode: a KEEP_TANKS id or 'pool' ('big' = the first built tank). */
  openView(mode) {
    const gs = this.gs(); if (!gs) return;
    const V = this.view;
    if (!mode || mode === 'big') mode = this.bigIds().find(id => this.built(gs, id)) || Object.keys(KEEP_TANKS).find(id => this.built(gs, id)) || (this.pool(gs).length ? 'pool' : 'fresh');
    V.mode = mode;
    if (!V.el || !V.el.isConnected) this._buildView();
    V.el.classList.remove('hidden');
    try { UIManager.closePanel?.(); } catch (e) { /* */ }
    this.renderView();
    V.last = performance.now();
    cancelAnimationFrame(V.raf);
    const step = now => {
      if (!V.el || V.el.classList.contains('hidden')) { V.raf = 0; return; }
      V.raf = requestAnimationFrame(step);
      const dt = Math.min(0.05, (now - V.last) / 1000); V.last = now;
      this._frame(dt);
    };
    V.raf = requestAnimationFrame(step);
  },
  tabIds() { return ['home', ...Object.keys(KEEP_TANKS), 'pool']; },
  switchTo(m) {
    const V = this.view;
    if (m === 'home') { this.closeView(); if (typeof Game !== 'undefined' && Game.scene !== 'tank') Game.switchScene('tank'); return; }
    V.mode = m; this.renderView();
    const b = V.el && V.el.querySelector(`.v6t-tab[data-m="${m}"]`); if (b && b.scrollIntoView) try { b.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* old Safari */ }
  },
  switchBy(d) { const L = this.tabIds(), i = L.indexOf(this.view.mode); const j = Math.max(0, Math.min(L.length - 1, i + d)); if (j !== i) this.switchTo(L[j]); },
  closeView() { const V = this.view; if (V.el) V.el.classList.add('hidden'); cancelAnimationFrame(V.raf); V.raf = 0; },
  _buildView() {
    const V = this.view, el = document.createElement('div');
    el.id = 'v6t-keep'; el.className = 'v6t-keep hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '水族馆大型展缸与暂养池');
    const tabs = `<button class="v6t-tab v6t-hometab" data-m="home" role="tab">${icon('home', 16)}家里鱼缸</button>` + Object.entries(KEEP_TANKS).map(([id, T]) => `<button class="v6t-tab" data-m="${id}" role="tab">${icon(T.icon, 16)}${T.name}</button>`).join('');
    el.innerHTML = `<div class="v6t-sheet">
      <div class="v6t-head"><div class="v6t-tabs" role="tablist">${tabs}<button class="v6t-tab" data-m="pool" role="tab">${icon('fish', 16)}暂养池</button></div>
        <button class="btn btn-sm btn-ghost btn-icon v6t-x" aria-label="关闭">${icon('close', 20)}</button></div>
      <div class="v6t-stage"><div class="v6t-scroll"><canvas class="v6t-cv" aria-label="大鱼在缸里游"></canvas></div><div class="v6t-cap"></div></div>
      <div class="v6t-body"></div></div>`;
    (document.getElementById('viewport') || document.body).appendChild(el);
    V.el = el; V.cv = el.querySelector('.v6t-cv'); V.ctx = V.cv.getContext('2d'); V.sc = el.querySelector('.v6t-scroll');
    el.querySelector('.v6t-x').onclick = () => this.closeView();
    el.onclick = e => { if (e.target === el) this.closeView(); };
    el.querySelectorAll('.v6t-tab').forEach(b => { b.onclick = () => this.switchTo(b.dataset.m); });
    // swipe left / right on the stage switches tanks; inside a wide tank a drag pans (mouse too), the edges switch
    const st = el.querySelector('.v6t-stage');
    st.addEventListener('pointerdown', e => { V._sw = { x: e.clientX, y: e.clientY, sl: V.sc.scrollLeft, t: performance.now(), mouse: e.pointerType === 'mouse' }; });
    st.addEventListener('pointermove', e => { const w = V._sw; if (w && w.mouse && e.buttons && V.sc.scrollWidth > V.sc.clientWidth + 4) V.sc.scrollLeft = w.sl - (e.clientX - w.x); });
    const end = e => {
      const w = V._sw; V._sw = null; if (!w) return;
      const dx = e.clientX - w.x, dy = e.clientY - w.y; if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
      const wide = V.sc.scrollWidth > V.sc.clientWidth + 4;
      if (wide) { const atL = w.sl <= 2, atR = w.sl >= V.sc.scrollWidth - V.sc.clientWidth - 2; if (!(dx > 0 && atL) && !(dx < 0 && atR)) return; }
      this.switchBy(dx < 0 ? 1 : -1);
    };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', () => { V._sw = null; });
    window.addEventListener('resize', () => { if (V.el && !V.el.classList.contains('hidden')) this._resizeView(); });
  },
  /** The giant tank is several screens wide on a narrow stage (scrolls sideways). */
  _resizeView() {
    const V = this.view; if (!V.cv) return;
    const T = KEEP_TANKS[V.mode], vw = V.sc.clientWidth || 300;
    const wide = T && T.wide > 1 && vw < 760 ? Math.round(vw * T.wide) : vw;
    V.cv.style.width = wide + 'px';
    V.el.classList.toggle('is-wide', wide > vw);
    const r = V.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    V.W = Math.max(60, r.width); V.H = Math.max(60, r.height); V.dpr = dpr;
    V.cv.width = Math.round(V.W * dpr); V.cv.height = Math.round(V.H * dpr);
    V.bg = null; V._sized = V.mode;
  },
  renderView() {
    const V = this.view, gs = this.gs(); if (!V.el || V.el.classList.contains('hidden') || !gs) return;
    const k = this.ensure(gs), pool = V.mode === 'pool', id = pool ? null : V.mode, T = KEEP_TANKS[id];
    V.el.classList.toggle('is-pool', pool);
    V.el.querySelectorAll('.v6t-tab').forEach(b => { const on = b.dataset.m === V.mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.classList.toggle('locked', !!KEEP_TANKS[b.dataset.m] && !this.built(gs, b.dataset.m)); });
    if (V._sized !== V.mode) { this._resizeView(); if (V.sc) V.sc.scrollLeft = 0; V._pan = true; }
    const L = pool ? k.pool : k.tanks[id].fish, built = !pool && this.built(gs, id), small = !!(T && T.small);
    const cap = V.el.querySelector('.v6t-cap');
    if (!pool) {
      const s = this.tankScore(gs, id);
      cap.innerHTML = built ? `<b>${T.name} Lv${k.tanks[id].lvl}</b><small>${L.length}/${this.cap(gs, id)} 条 · 展区 ${s.total} 分 · 每天伙食 ${(small ? KEEP.SMALL_UPKEEP : KEEP.BIG_UPKEEP) * L.length} 金币${T.wide > 1 && V.el.classList.contains('is-wide') ? ' · 左右滑动看全景' : ''}</small>`
        : `<b>${T.name}</b><small>${_esc(this.lockWhy(gs, id) || `在水族馆「扩建」里修建（${T.cost} 金币）`)}</small>`;
    } else cap.innerHTML = `<b>暂养池</b><small>${L.length}/${KEEP.POOL_CAP} 条 · 大鱼在这里等它们的展缸，池子小，长不大</small>`;
    const body = V.el.querySelector('.v6t-body'), keepScroll = body.scrollTop;
    let html = '';
    if (!pool && !built) {
      const why = this.lockWhy(gs, id);
      html += `<div class="v6t-empty">${icon('lock', 22)}<div><b>还没有${T.name}</b><small>${_esc(T.desc)}需要一个大大的展缸。${why ? _esc(why) + '。' : ''}</small></div>
        ${!why ? `<button class="btn btn-sm btn-primary" data-k="build" ${gs.coins >= T.cost ? '' : 'disabled'}>${icon('coin', 13)}${T.cost} 修建</button>` : ''}</div>`;
    }
    if (!L.length && (built || pool)) html += `<div class="v6t-empty">${icon('fish', 22)}<div><b>${pool ? '暂养池空着' : `${T.name}还空着`}</b><small>${small ? `把家里鱼缸或鱼篮里的${FISH_TANK_TYPES[id].kind}搬进来吧。` : `钓到大型鱼后，在鱼篮里点「${pool ? '送去暂养池' : `送去${T.name}`}」。`}</small></div></div>`;
    html += L.map(f => {
      const stage = getGrowthStage(f.age || 0), price = getSellPrice(f), tid = this.tankOf(f);
      const acts = [];
      if (pool && tid && KEEP_TANKS[tid]) acts.push(`<button class="btn btn-sm btn-primary" data-k="tobig" data-id="${f.id}" ${this.built(gs, tid) && this.fishIn(gs, tid).length < this.cap(gs, tid) ? '' : 'disabled'}>${icon(KEEP_TANKS[tid].icon, 14)}进${this.tankName(tid)}</button>`);
      if (small) acts.push(`<button class="btn btn-sm" data-k="home" data-id="${f.id}">${icon('home', 14)}回家里</button>`);
      acts.push(`<button class="btn btn-sm btn-gold" data-k="sell" data-id="${f.id}">卖出 ${price}</button>`);
      if (!small) acts.push(`<button class="btn btn-sm" data-k="basket" data-id="${f.id}">${icon('basket', 14)}鱼篮</button>`);
      acts.push(`<button class="btn btn-sm" data-k="release" data-id="${f.id}">放生</button>`);
      return `<div class="fish-row r-${f.def.rarity}"><div class="fish-thumb">${UIManager._fishThumbOf(f)}</div>
        <div class="fish-main"><div class="fish-title">${UIManager._fishNameHTML ? UIManager._fishNameHTML(f) : _esc(fishDisplayName(f))}${UIManager._genderBadge(f.gender)}${_rarityChip(f.def.rarity)}</div>
        <div class="fish-meta"><span class="m">${stage.label}</span>${(f.generation || 1) > 1 ? `<span class="m">第${f.generation}代</span>` : ''}<span class="m">心情 ${Math.round(f.mood ?? 60)}</span>${pool ? `<span class="m">要住${this.tankName(tid)}</span>` : ''}</div></div>
        <div class="fish-actions">${acts.join('')}</div></div>`;
    }).join('');
    if (built && small) { // fish from home / the basket that belong here
      const cand = [...gs.tankFish, ...gs.basket].filter(f => this.smallTankOf(f) === id);
      if (cand.length) html += `<div class="section-head v6t-candh">${icon('plus', 16)}可以搬进来的${FISH_TANK_TYPES[id].kind}<span class="count">${cand.length} 条</span></div>` + cand.map(f => `<div class="fish-row r-${f.def.rarity} v6t-cand"><div class="fish-thumb">${UIManager._fishThumbOf(f)}</div>
        <div class="fish-main"><div class="fish-title">${UIManager._fishNameHTML ? UIManager._fishNameHTML(f) : _esc(fishDisplayName(f))}${UIManager._genderBadge(f.gender)}</div><div class="fish-meta"><span class="m">${gs.tankFish.includes(f) ? '在家里鱼缸' : '在鱼篮'}</span></div></div>
        <div class="fish-actions"><button class="btn btn-sm btn-primary" data-k="tosmall" data-id="${f.id}" ${L.length < this.cap(gs, id) ? '' : 'disabled'}>${icon(T.icon, 14)}搬进来</button></div></div>`).join('');
    }
    if (built) {
      const c = this.nextCost(gs, id);
      html += small ? `<div class="v6t-note">${icon('info', 14)}${T.name}只住${FISH_TANK_TYPES[id].kind}，不能混养（家里的鱼缸什么小鱼都能住）。员工每天喂食（每条 ${KEEP.SMALL_UPKEEP} 金币），鱼会慢慢长大，也能在繁育室配对；水族馆开张后还会吸引游客。</div>` : `<div class="v6t-note">${icon('info', 14)}展缸里的鱼由水族馆员工喂养（每条每天 ${KEEP.BIG_UPKEEP} 金币，打烊时结算${k.upkeep.unpaid ? '——<b>昨天钱不够，鱼有点不开心</b>' : ''}），也能在繁育室配对。每个大展缸都会吸引游客（算小半个展区）。大鱼长得慢：一周多长成成鱼，一个多月才是精品。</div>`;
      if (c != null) html += `<button class="btn btn-sm btn-primary v6t-up" data-k="build" ${gs.coins >= c ? '' : 'disabled'}>${icon('plus', 14)}升级到 Lv${k.tanks[id].lvl + 1}（${T.cap[k.tanks[id].lvl + 1]} 条）· ${c}</button>`;
    }
    body.innerHTML = html; body.scrollTop = keepScroll;
    body.querySelectorAll('[data-k]').forEach(b => {
      b.onclick = () => {
        const a = b.dataset.k, fid = Number(b.dataset.id);
        if (a === 'build') this.build(gs, id);
        else if (a === 'tobig') this.poolToBig(fid);
        else if (a === 'sell') this.sellKept(fid, false);
        else if (a === 'release') this.sellKept(fid, true);
        else if (a === 'basket') this.toBasket(fid);
        else if (a === 'home') this.toHome(fid);
        else if (a === 'tosmall') this.toSmall(fid);
        this.renderView();
      };
    });
  },
  _bgFor(W, H, mode) {
    const V = this.view, key = `${W}|${H}|${mode}|${V.dpr}`, pool = mode === 'pool';
    if (V.bg && V.bg.key === key) return V.bg.c;
    const c = document.createElement('canvas'); c.width = Math.round(W * V.dpr); c.height = Math.round(H * V.dpr);
    const g = c.getContext('2d'); g.scale(V.dpr, V.dpr);
    const gr = g.createLinearGradient(0, 0, 0, H), wc = pool ? ['#4f9fb4', '#3a8198', '#2a6378'] : KEEP_TANKS[mode].water;
    gr.addColorStop(0, wc[0]); gr.addColorStop(0.55, wc[1]); gr.addColorStop(1, wc[2]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    if (pool) { // tiled concrete walls + a drain
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#9aa7ad'; g.fillRect(0, H - 14, W, 14);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(W * 0.5, H - 7, 16, 4, 0, 0, Math.PI * 2); g.fill();
    } else {
      const deep = mode === 'deep', n = Math.max(5, Math.round(W / 150));
      if (!deep) for (let i = 0; i < n; i++) { // light shafts
        const x = W * (i + 0.25 * r()) / n, w = 30 + 50 * r();
        const lg = g.createLinearGradient(0, 0, 0, H * 0.8); lg.addColorStop(0, 'rgba(190,230,255,0.13)'); lg.addColorStop(1, 'rgba(190,230,255,0)');
        g.fillStyle = lg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 2.2, H * 0.8); g.lineTo(x + w * 0.6, H * 0.8); g.fill();
      } else for (let i = 0; i < W / 9; i++) { g.fillStyle = `rgba(150,200,255,${0.1 + 0.25 * r()})`; g.beginPath(); g.arc(r() * W, r() * H * 0.8, 0.6 + r() * 1.2, 0, Math.PI * 2); g.fill(); } // marine snow
      g.fillStyle = 'rgba(8,24,48,0.55)';
      g.beginPath(); g.moveTo(0, H * 0.84);
      for (let x = 0; x <= W; x += W / (n + 3)) g.lineTo(x, H * (0.7 + 0.1 * r()));
      g.lineTo(W, H); g.lineTo(0, H); g.fill();
      const sg = g.createLinearGradient(0, H * 0.86, 0, H); sg.addColorStop(0, deep ? '#4a4a5c' : '#c9b48a'); sg.addColorStop(1, deep ? '#2c2c3a' : '#9c8762');
      g.fillStyle = sg; g.beginPath(); g.moveTo(0, H * 0.9); g.quadraticCurveTo(W * 0.5, H * 0.85, W, H * 0.91); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      if (mode === 'giant') { g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 3; for (let x = W / 3; x < W - 10; x += W / 3) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } } // acrylic panel seams
    }
    V.bg = { key, c };
    return c;
  },
  _frame(dt) {
    const V = this.view, gs = this.gs(); if (!V.ctx || !gs) return;
    const g = V.ctx, W = V.W, H = V.H, pool = V.mode === 'pool';
    V.t += dt;
    g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    g.drawImage(this._bgFor(W, H, V.mode), 0, 0, W, H);
    const L = pool ? this.pool(gs) : (this.built(gs, V.mode) ? this.fishIn(gs, V.mode) : []);
    const maxW = Math.max(120, ...L.map(f => f.def.size.w));
    // big fish art is authored at ~1000 px wide; fit the longest fish into ~55 % of the visible stage
    const vis = Math.min(W, (V.sc && V.sc.clientWidth) || W);
    const small = !pool && KEEP_TANKS[V.mode] && KEEP_TANKS[V.mode].small; // small fish are drawn a little larger in their own tank
    const k = Math.max(0.28, Math.min(small ? 1.5 : 1, (vis * (pool ? 0.42 : small ? 0.3 : 0.55)) / maxW, H / (pool ? 260 : small ? 240 : 380)));
    const floor = pool ? H - 18 : H * 0.86;
    for (const f of L) {
      let s = f._v6t;
      const half = f.def.size.w * 0.5 * k;
      if (!s || s.W !== W || s.H !== H) {
        s = f._v6t = { W, H, x: half + Math.random() * Math.max(1, W - 2 * half), y: H * (0.25 + Math.random() * 0.45), ph: Math.random() * 6.28 };
        f.vx = (Math.random() < 0.5 ? -1 : 1) * f.def.speed * 0.4; f.facing = f.targetFacing = Math.sign(f.vx) || 1; f.flipT = 1;
      }
      const ray = f.def.shape === 'ray', slow = pool ? 0.35 : 1;
      const sp = f.def.speed * 0.4 * slow * (ray ? 0.8 : 1);
      if (Math.abs(f.vx) < sp * 0.9) f.vx = (f.vx >= 0 ? 1 : -1) * sp;
      s.x += f.vx * dt * 24 * Math.max(0.6, k);
      if (s.x < half + 6 && f.vx < 0) { f.vx = Math.abs(f.vx); f.targetFacing = 1; f.flipT = 0; }
      if (s.x > W - half - 6 && f.vx > 0) { f.vx = -Math.abs(f.vx); f.targetFacing = -1; f.flipT = 0; }
      s.ph += dt * (ray ? 0.7 : 0.45);
      const yMin = 18 + f.def.size.h * 0.5 * k, yMax = floor - f.def.size.h * 0.5 * k - 4;
      if (Math.random() < dt * 0.08) s.y = yMin + Math.random() * Math.max(1, yMax - yMin);
      f.x = Math.max(half, Math.min(W - half, s.x));
      f.y = Math.max(yMin, Math.min(yMax, s.y + Math.sin(s.ph + f.id) * (ray ? 18 : 8) * k));
      g.save(); g.translate(f.x, f.y); g.scale(k, k); g.translate(-f.x, -f.y);
      try { drawFish(g, f, dt); } catch (e) { /* one odd fish must not stop the view */ }
      g.restore();
    }
    // V6 merge: in a wide tank, fish swimming off screen get a marker at that edge (「← 鲸鲨」); tapping it glides there,
    // so the view never looks empty while the fish are just around the corner
    V._marks = [];
    if (L.length && V.sc && W > vis + 4) {
      const sl = V.sc.scrollLeft || 0, by = { l: [], r: [] };
      for (const f of L) { if (f.x < sl - 4) by.l.push(f); else if (f.x > sl + vis + 4) by.r.push(f); }
      g.font = '700 13px system-ui, sans-serif'; g.textBaseline = 'middle';
      for (const side of ['l', 'r']) by[side].forEach((f, i) => {
        const label = (side === 'l' ? '‹ ' : '') + (f.nick || f.def.name) + (side === 'r' ? ' ›' : '');
        const w = g.measureText(label).width + 20, h = 30, y = H * 0.3 + i * 38;
        const x = side === 'l' ? sl + 8 : sl + vis - 8 - w;
        g.fillStyle = 'rgba(6,30,48,0.72)'; g.beginPath(); if (g.roundRect) g.roundRect(x, y - h / 2, w, h, 15); else g.rect(x, y - h / 2, w, h); g.fill();
        g.fillStyle = '#eaf6f7'; g.textAlign = 'center'; g.fillText(label, x + w / 2, y + 1);
        V._marks.push({ x, y: y - h / 2, w, h, fx: f.x });
      });
      if (!V._markTap && V.cv) {
        V._markTap = true;
        V.cv.addEventListener('click', e => {
          const m = (V._marks || []).find(m => e.offsetX >= m.x - 6 && e.offsetX <= m.x + m.w + 6 && e.offsetY >= m.y - 6 && e.offsetY <= m.y + m.h + 6);
          if (!m || !V.sc) return;
          const vw = V.sc.clientWidth, to = Math.max(0, Math.min(V.sc.scrollWidth - vw, m.fx - vw / 2));
          try { V.sc.scrollTo({ left: to, behavior: 'smooth' }); } catch (err) { V.sc.scrollLeft = to; }
        });
      }
    }
    // a wide tank opens centred on its first fish (the rest are a swipe away)
    if (V._pan && L.length && V.sc && W > vis + 4) { V._pan = false; V.sc.scrollLeft = Math.max(0, Math.min(W - vis, L[0].x - vis / 2)); }
    else if (V._pan && (W <= vis + 4 || !L.length)) V._pan = false;
    if (!L.length) {
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '600 14px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(pool ? '暂养池空着' : this.built(gs, V.mode) ? `${this.tankName(V.mode)}还空着` : `${this.tankName(V.mode)} · 待建`, vis / 2 + ((V.sc && V.sc.scrollLeft) || 0), H * 0.45);
    }
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(W * 0.06, 0); g.lineTo(W * 0.14, 0); g.lineTo(W * 0.04, H); g.lineTo(0, H); g.fill();
  },

  /* ---------- home tank behaviour ---------- */
  _bottomY(scene, f, fs) {
    const bs = f.birthScale || 0.6, gsc = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
    const half = f.def.size.h * 0.5 * gsc * fs * 0.78;
    let sand;
    try { sand = scene._theme() === 'png' ? scene.H - TANK_SAND_H * 0.75 : scene._ensureEnv().sandY(f.x, 0.32); } catch (e) { sand = scene.H - 60; }
    return sand - half + 2;
  },
  dwell(scene, f, x0, dt) {
    const d = f.def.dwell; if (!d) return;
    const s = f._dw || (f._dw = { mode: 'rest', t: 2 + Math.random() * 6, lane: null });
    if (d === 'bottom') {
      const free = f._chasing || f.fleeTimer > 0;
      if (!free) {
        s.t -= dt;
        if (s.t <= 0) { s.mode = s.mode === 'rest' ? 'glide' : 'rest'; s.t = s.mode === 'rest' ? 4 + Math.random() * 8 : 1.2 + Math.random() * 2.2; }
        if (s.mode === 'rest') { f.x = x0; f.vx = (f.vx >= 0 ? 1 : -1) * 0.001; }
        else f.vx = (f.vx >= 0 ? 1 : -1) * Math.max(0.1, f.def.speed * 0.3);
      }
      const bnd = scene._fishBounds(), fsc = scene._fishScale ? scene._fishScale() : 1;
      const half = f.def.size.w * 0.5 * fsc + 6, lo = Math.max(bnd.m, half), hi = Math.min(scene.W - bnd.m, scene.W - half);
      if (f.x < lo) { f.x = lo; if (f.vx < 0) { f.vx = -f.vx; scene._setFacing(f, 1); } } else if (f.x > hi) { f.x = hi; if (f.vx > 0) { f.vx = -f.vx; scene._setFacing(f, -1); } }
      const ty = this._bottomY(scene, f, fsc);
      f.baseY = ty; f.y += (ty - f.y) * Math.min(1, dt * 4);
      f._dwRest = !free && s.mode === 'rest';
    } else if (d === 'patrol' && !f._chasing && !(f.fleeTimer > 0)) {
      if (s.lane == null || Math.abs(f.baseY - s.lane) > 60) s.lane = f.baseY;
      s.t -= dt; if (s.t <= 0) { s.t = 10 + Math.random() * 10; const b = scene._fishBounds(); s.lane = b.minY + Math.random() * (b.maxY - b.minY); }
      f.baseY += (s.lane - f.baseY) * Math.min(1, dt * 0.6);
      const cruise = f.def.speed * 0.4 * 1.3;
      if (Math.abs(f.vx) < cruise) f.vx = (f.vx >= 0 ? 1 : -1) * cruise;
    }
  },
};
/* ---------- Game hooks ---------- */
Object.assign(Game, {
  /** V6-T 「一键卖出普通鱼」: sell every plain common fish in the basket (asks first). */
  sellCommonBasket() {
    const gs = this.state; if (!gs) return;
    const info = Keep.quickSellInfo(gs);
    if (!info.n) { this.notify('鱼篮里没有可以一键卖出的普通鱼', 'info'); return; }
    const go = () => {
      let total = 0, n = 0;
      for (const f of Keep.quickSellInfo(gs).list) { const i = gs.basket.indexOf(f); if (i < 0) continue; gs.basket.splice(i, 1); total += Keep.sellLoose(gs, f); n++; }
      this._requestAutosave();
      AudioManager.sfxSell?.();
      this.notify(`卖出 ${n} 条普通鱼 +${total}🪙`, 'success');
      UIManager.refresh?.('basket'); UIManager.refresh?.('library'); UIManager.updateHUD();
    };
    Keep.confirm({ title: `一键卖出 ${info.n} 条普通鱼？`, body: `没起名、没特殊花色的野生普通鱼一共 ${info.n} 条，可得 ${info.coins} 金币。`, ok: '全部卖出', cancel: '再想想' }, go);
  },
});

GameBus.on('clock:minute', (c, moved) => { try { Keep.tick(moved); } catch (e) { console.warn('keep tick', e); } });


(() => {
  // basket → tank: big species go to their big tank / the holding pool
  const origToTank = Game.toTank;
  Game.toTank = function (idx) {
    const f = this.state?.basket?.[idx];
    if (f && Keep.isBigSpecies(f)) return Keep.moveBig(idx);
    return origToTank.call(this, idx);
  };
  // first fry of a species raised → 探索分
  const origFeedFry = Game.feedFry;
  Game.feedFry = function (idx) {
    const gs = this.state, before = gs?.stats?.bred || 0;
    const r = origFeedFry.apply(this, arguments);
    if (gs && (gs.stats.bred || 0) > before) { try { Keep.noteBred(gs.basket[gs.basket.length - 1]); } catch (e) { console.warn(e); } }
    return r;
  };
  // state on new game / load
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._v6tPending; this._v6tPending = null;
    if (gs) {
      if (pend) {
        gs.keep = pend;
        for (const id of Object.keys(pend.tanks || {})) { const t = pend.tanks[id]; t.fish = (t.fish || []).map(f => Game._reviveFish(f, 'big')); }
        gs.keep.pool = (pend.pool || []).map(f => Game._reviveFish(f, 'pool'));
      }
      Keep.ensure(gs);
      for (const f of Keep.allKept(gs)) if (f.id > _fishId) _fishId = f.id;
      gs.stacks = {};
      if (gs.keep.notice) { clearTimeout(Keep._noticeT); Keep._noticeT = setTimeout(() => Keep.showNotice(), 900); }
    }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v6tPending = null; return origNew.apply(this, arguments); };
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.keep) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) {
        const k = gs.keep, tanks = {};
        for (const [id, t] of Object.entries(k.tanks || {})) tanks[id] = { built: !!t.built, lvl: t.lvl || 0, day: t.day || null, fish: (t.fish || []).map(f => SaveSystem.serializeFish(f)) };
        d.keep = { v: 2, tanks, bred: Object.assign({}, k.bred), mig: k.mig || 0, notice: k.notice || null,
          upkeep: Object.assign({}, k.upkeep), pool: k.pool.map(f => SaveSystem.serializeFish(f)) };
        d.stacks = {};
        localStorage.setItem(this.KEY, JSON.stringify(all));
      }
    } catch (e) { console.warn('V6-T save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const raw = data && data.keep && typeof data.keep === 'object' && !Array.isArray(data.keep) ? data.keep : {};
    const legacy = !(Number(data && data.version) >= 3);
    const d = origMigrate.call(this, data);
    const tanks = {};
    for (const id of Object.keys(KEEP_TANKS)) {
      const t = raw.tanks && raw.tanks[id] && typeof raw.tanks[id] === 'object' ? raw.tanks[id] : {};
      tanks[id] = { built: !!t.built, lvl: Number(t.lvl) || 0, day: t.day || null, fish: Keep._sanitizeList(t.fish, legacy) };
    }
    const k = {
      v: 2, tanks, bred: raw.bred && typeof raw.bred === 'object' ? raw.bred : {}, mig: Number(raw.mig) || 0,
      notice: raw.notice && typeof raw.notice === 'object' && Array.isArray(raw.notice.rows) ? raw.notice : null,
      upkeep: raw.upkeep && typeof raw.upkeep === 'object' ? raw.upkeep : { day: 0, paid: 0, due: 0 },
      pool: Keep._sanitizeList(raw.pool, legacy),
    };
    // a big fish saved in the wrong tank (data changed) waits in the pool
    for (const id of Object.keys(tanks)) for (const f of tanks[id].fish.slice()) {
      const want = KEEP_TANKS[id].small ? Keep.smallTankOf(f) : Keep.tankOf(f);
      if (want !== id) { tanks[id].fish.splice(tanks[id].fish.indexOf(f), 1); (Keep.isBigSpecies(f) ? k.pool : d.tankFish).push(f); }
    }
    // V6 fix: only big species wait in the pool — anything else (data changed) goes home, so the pool view can't break
    for (const f of k.pool.slice()) if (!Keep.isBigSpecies(f)) { k.pool.splice(k.pool.indexOf(f), 1); d.tankFish.push(f); }
    // unique ids across tank, basket, big tanks and pool
    let maxId = 0; const seen = new Set();
    const all = [...d.tankFish, ...d.basket, ...Object.values(tanks).flatMap(t => t.fish), ...k.pool];
    for (const f of all) if (Number.isInteger(f.id) && f.id > maxId) maxId = f.id;
    for (const f of all) { if (!Number.isInteger(f.id) || f.id <= 0 || seen.has(f.id)) f.id = ++maxId; seen.add(f.id); }
    // V6-T: the old stacks (鲤鱼 / 鳕鱼 鱼篓) become real fish + coins, once
    d.keep = k;
    try {
      const res = Keep.migrateStacks(d);
      if (res) { k.mig = 1; k.notice = res; }
    } catch (e) { console.warn('V6-T stack migration failed', e); d.stacks = {}; }
    delete d.keep;
    Game._v6tPending = k;
    return d;
  };

  // Expo: each big tank counts as part of an exhibit hall; the staff are paid at closing time;
  // halls only take fish that fit their waters (水草缸 / 珊瑚礁缸 / …)
  if (typeof Expo !== 'undefined') {
    const origReport = Expo.report;
    Expo.report = function (gs = this.gs()) {
      const r = origReport.call(this, gs); if (!r) return r;
      const b = Keep.bigScore(gs); r.big = b;
      if (b.total > 0) {
        r.sum += b.weighted;
        const P = EXPO.PRICES[r.e.price];
        r.visitors = Math.round(EXPO.VISIT_K * r.sum * this.repMult(r.e.rep) * this.dayMult(gs) * P.visit);
        r.income = Math.round(r.visitors * r.perHead);
      }
      return r;
    };
    const origEnd = Expo.endDay;
    Expo.endDay = function (gs = this.gs()) {
      const res = origEnd.call(this, gs);
      try { const paid = Keep.payUpkeep(gs); if (res) res.keepUpkeep = paid; } catch (e) { console.warn('V6-T upkeep', e); }
      return res;
    };
    const origToggle = Expo.toggleFish;
    Expo.toggleFish = function (i, fishId, gs = this.gs()) {
      const e = this.ensure(gs), h = e?.halls[i], f = this.fishById(fishId, gs);
      if (h && f && h.theme && !h.fish.includes(fishId) && !Keep.hallFits(h.theme, f)) { Game.notify?.(Keep.hallRefusal(h.theme, f), 'warning'); return false; }
      return origToggle.call(this, i, fishId, gs);
    };
  }

  // 展缸 button in the tank tool bar: opens the tank screens (tabs 家里鱼缸 / 水草缸 / 珊瑚礁缸 / 开放海域缸 / …)
  {
    const btnHTML = () => `<button class="tt-btn tt-v6t" data-tool="tanks" type="button" onclick="Keep.openView()" title="水族馆的展缸"><span class="tt-ic">${icon('wave', 22)}</span><span class="tt-l">展缸</span></button>`;
    const sync = () => {
      const bar = document.getElementById('tank-tools'), gs = Game.state; if (!bar || !gs) return;
      let b = bar.querySelector('.tt-v6t');
      if (!b) { bar.insertAdjacentHTML('beforeend', btnHTML()); b = bar.querySelector('.tt-v6t'); }
      const show = !(gs.story && gs.story.done === false) || Keep.allKept(gs).length > 0;
      b.classList.toggle('hidden', !show);
    };
    const origHUD = UIManager.updateHUD;
    UIManager.updateHUD = function (...a) { const r = origHUD.apply(this, a); try { sync(); } catch (e) { /* */ } return r; };
  }

  // Expo panel: a card per big tank (展区 tab) and build rows (扩建 tab)
  if (typeof ExpoView !== 'undefined') {
    const origHalls = ExpoView._hallsHTML, origBuild = ExpoView._buildHTML, origBind = ExpoView._bindPanel;
    ExpoView._hallsHTML = function (gs) {
      const html = origHalls.call(this, gs), b = Keep.bigScore(gs);
      const cards = Object.entries(KEEP_TANKS).map(([id, T]) => {
        const s = b.tanks[id], built = Keep.built(gs, id);
        return `<button class="vx-card v6t-vxcard${built ? '' : ' v6t-locked'}" data-v6t="view:${id}"><span class="vx-cic" style="--c:${T.color}">${icon(T.icon, 18)}</span><span class="vx-ct"><b>${T.name}</b><small>${built ? `${s.n}/${Keep.cap(gs, id)} 条 · ${s.total} 分` : `待建 · ${icon('coin', 12)}${T.cost}`}</small></span>${built && s.n ? this._gradeChip(s.grade) : ''}</button>`;
      }).join('');
      return html.replace('<div class="vx-cards">', `<div class="vx-cards">${cards}`);
    };
    ExpoView._buildHTML = function (gs) {
      const html = origBuild.call(this, gs), k = Keep.ensure(gs);
      const rows = Object.entries(KEEP_TANKS).map(([id, T]) => {
        const t = k.tanks[id], c = Keep.nextCost(gs, id), why = Keep.lockWhy(gs, id);
        const btn = c == null ? '<span class="vx-max">已满级</span>' : why ? `<span class="vx-max">${icon('lock', 12)}${_esc(why)}</span>` : `<button class="btn btn-sm btn-primary" data-v6t="build:${id}" ${gs.coins >= c ? '' : 'disabled'}>${icon('coin', 13)}${c}</button>`;
        return `<div class="vx-up v6t-vxup"><span class="vx-cic" style="--c:${T.color}">${icon(T.icon, 18)}</span>
          <span class="vx-ut"><b>${T.name} ${t.built ? `Lv${t.lvl}` : '（未建）'}</b><small>${_esc(T.desc)}：${t.built ? `${Keep.cap(gs, id)} 条${c != null ? ` → ${T.cap[t.lvl + 1]} 条` : ''}` : `能住 ${T.cap[1]} 条`}，吸引游客；每条每天伙食 ${T.small ? KEEP.SMALL_UPKEEP : KEEP.BIG_UPKEEP}</small></span>${btn}</div>`;
      }).join('');
      const i = html.indexOf('<div class="vx-note">');
      return i >= 0 ? html.slice(0, i) + rows + html.slice(i) : html + rows;
    };
    ExpoView._bindPanel = function (body) {
      origBind.call(this, body);
      body.querySelectorAll('[data-v6t]').forEach(b => {
        const [a, id] = b.dataset.v6t.split(':');
        b.onclick = () => { if (a === 'build') { Keep.build(Game.state, id); this.renderPanel(); } else Keep.openView(id); };
      });
    };
  }

  // Home tank: bottom dwellers rest on the sand, patrol fish swim steady laps
  if (typeof TankScene !== 'undefined') {
    const P = TankScene.prototype, origUpd = P.update, origDraw = P._p7DrawFish;
    P.update = function (dt) {
      const pre = [];
      for (const f of this.gs.tankFish || []) if (f.def.dwell) pre.push(f, f.x);
      origUpd.call(this, dt);
      for (let i = 0; i < pre.length; i += 2) Keep.dwell(this, pre[i], pre[i + 1], dt);
    };
    if (origDraw) P._p7DrawFish = function (ctx, f, dt, fs) {
      if (f.def.dwell !== 'bottom') return origDraw.call(this, ctx, f, dt, fs);
      // lying on the sand: a soft contact shadow and a slightly flattened body
      const bs = f.birthScale || 0.6, gsc = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
      const w = f.def.size.w * 0.5 * gsc * fs, h = f.def.size.h * 0.5 * gsc * fs;
      ctx.save(); ctx.fillStyle = 'rgba(30,22,10,0.22)'; ctx.beginPath(); ctx.ellipse(f.x, f.y + h * 0.7, w * 0.9, Math.max(2, h * 0.22), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(f.x, f.y + h * 0.2); ctx.scale(1, 0.8); ctx.translate(-f.x, -(f.y + h * 0.2));
      origDraw.call(this, ctx, f, dt, fs);
      ctx.restore();
    };
  }

  // Breeding room: giants are drawn small enough to fit next to their partner
  if (typeof BreedingScene !== 'undefined') {
    const P = BreedingScene.prototype, origMake = P._makeFish;
    P._makeFish = function (data, xFrac) {
      const o = origMake.call(this, data, xFrac), def = o.def; if (!def) return o;
      const fit = Math.min(this.W * 0.36, 170), gs0 = (o.birthScale || 0.7) + (1 - (o.birthScale || 0.7)) * Math.min((o.age || 0) / 7200, 1);
      if (def.size.w * gs0 > fit) { o.birthScale = Math.max(0.25, fit / def.size.w); o.age = 0; }
      return o;
    };
  }

  // Codex: 可养殖 · 家用鱼缸（珊瑚礁缸）/ 需开放海域缸
  if (typeof UIManager !== 'undefined' && UIManager._codexDetail) {
    const origDetail = UIManager._codexDetail;
    UIManager._codexDetail = function (typeId, dir) {
      const r = origDetail.apply(this, arguments);
      try {
        const def = FISH_TYPES[Number(typeId)], el = this._c('codex'); if (!def || !el) return r;
        const gs = Game.state, big = fishHabitat(def) === 'big', TT = FISH_TANK_TYPES[fishTankType(def)];
        const tid = big ? Keep.tankOf({ def }) : null, nm = big ? Keep.tankName(tid) : TT.name, built = big && Keep.built(gs, tid);
        const tag = big ? `<span class="v6t-hab big">${icon(KEEP_TANKS[tid].icon, 13)}需${nm}</span><small class="v6t-hab-sub">${built ? `住水族馆的${nm}，可以繁育` : `水族馆的「${nm}」建好后可以饲养、繁育`}</small>`
          : `<span class="v6t-hab home">${icon('tank', 13)}可养殖</span><small class="v6t-hab-sub">家用鱼缸 · ${TT.kind}（展区：${TT.name}），可以繁育${def.dwell === 'bottom' ? ' · 喜欢趴在沙底' : ''}</small>`;
        const chips = el.querySelector('.cx-chips');
        if (chips) chips.insertAdjacentHTML('afterbegin', `<div class="cx-c v6t-cxc"><span class="cx-c-k">${icon('tank', 14)}饲养</span><span class="cx-c-v">${tag}</span></div>`);
        else el.querySelector('.cx-locked-body')?.insertAdjacentHTML('afterbegin', `<div class="v6t-cxc v6t-cxlock">${tag}</div>`);
        const cap = el.querySelector('.cx-hero-cap');
        if (cap && gs && gs.collection[def.id]) cap.insertAdjacentHTML('beforeend', `<span class="v6t-hab-mini ${big ? 'big' : 'home'}">${big ? `需${nm}` : `可养殖 · ${TT.name}`}</span>`);
      } catch (e) { console.warn('V6-T codex', e); }
      return r;
    };
  }

  // Gene table: body-locked plans (eel / ray / seahorse / slug / mola) keep their silhouette — say so on 体型 / 鳍型
  if (typeof _geneRowData === 'function') {
    const origRows = _geneRowData;
    _geneRowData = function (f) { // eslint-disable-line no-global-assign
      const rows = origRows(f);
      try {
        const T = (typeof SPECIES2 !== 'undefined' && SPECIES2[f.type ?? f.def?.id]) || {};
        if (GENE_LOCK_PLANS.has(T.plan || 'fish') || T.lockBody) for (const r of rows) if (r.k === 'BS' || r.k === 'FN') r.value = `${r.value}（体形固定，只遗传）`;
      } catch (e) { /* */ }
      return rows;
    };
  }
})();
