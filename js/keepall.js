'use strict';
// AquaWorld — V6-T 每条鱼都能养：家用鱼缸 / 远洋大缸 / 暂养池，功能鱼（叠放）退役，旧存档迁移
/* ==========================================================================
   V6-T — KEEP EVERY FISH
   Player feedback: 「比目鱼、真鲷不能当观赏鱼？看着能繁育却放不进缸，繁育还有什么意义？」
   · Every species has def.habitat: 'home' (家用鱼缸) or 'big' (水族馆「远洋大缸」). def.tankable stays (always true).
   · The big tank is a public-aquarium expansion (Expo must be open). Until it is built, big fish wait in the
     暂养池 (holding pool, KEEP.POOL_CAP slots) or get sold. Big-tank fish grow on the game clock, are fed by the
     staff (KEEP.BIG_UPKEEP coins / fish / day at closing time) and add one hall's worth of visitors to Expo.report.
   · The stack (功能鱼) system is gone: 鲤鱼 / 鳕鱼 are normal fish. Old stacks convert once on load (SaveSystem hook):
     up to KEEP.MIG_FISH_PER_TYPE fish per species into the basket (basket cap permitting), the rest paid at the old
     stack price, with a one-time notice. Quick selling: Game.sellCommonBasket (basket) and the catch card's
     「直接卖掉」 when the basket is full (js/scenes/fishing.js).
   · Breeding: Keep.breedList = home tank + big tank (once built). Home × big pairs are refused; big species lay every
     ~KEEP.BIG_INTERVAL× as long with ≤ KEEP.BIG_CLUTCH eggs, big legends ×KEEP.LEGEND_INTERVAL with 1 egg.
   · Home-tank behaviour: dwell 'bottom' rests on the sand (比目鱼 / 海参 / 蓝点魟), dwell 'patrol' swims steady laps.
   State (saved through SaveSystem hooks, js/core/save.js untouched): gs.keep = {
     v, big:{ built, lvl 0–3, day }, bigFish:[Fish], pool:[Fish], bred:{typeId:1}, mig, notice, upkeep:{ day, paid, due } }
   ========================================================================== */
const KEEP = { // V6-T balance constants (reconcile with V6-N at merge)
  POOL_CAP: 3,                    // 暂养池 slots (free, fish don't grow there)
  BIG_COST: 15000,                // build the 远洋大缸 (needs the public aquarium open)
  BIG_UP_COST: [22000, 45000],    // level 2 / 3
  BIG_CAP: [0, 4, 6, 8],          // fish by level
  BIG_UPKEEP: 60,                 // coins per big-tank fish per day (staff + food), paid at day end
  BIG_GROW: 0.2,                  // big fish grow slowly: × the home tank's growth speed (成鱼 after ~6 game days, 精品 after ~4 weeks)
  BIG_MOOD: [0, 66, 74, 82],      // the mood the staff keeps by level (unpaid upkeep: −25)
  BIG_WEIGHT: 0.4,                // big-tank score weight in Expo visitors (a theme hall = 1, 主厅 = 1.5)
  BIG_INTERVAL: 1.5, BIG_MAXDAYS: 8, BIG_CLUTCH: 2,         // big species in the breeding room
  LEGEND_INTERVAL: 3, LEGEND_MAXDAYS: 12, LEGEND_CLUTCH: 1, // big legends (中华鲟, 皇带鱼, 腔棘鱼, 鲸鲨, …)
  MIG_FISH_PER_TYPE: 4,           // old stacks → at most this many real fish per species into the basket
  MIG_OLD_PRICE: { 14: 10, 25: 6 }, // old stack sale price per fish (basePrice 5 / 3 × SELL_PRICE_MULT 2)
  QUICK_VM_MAX: 1.35,             // 一键卖出 skips fish whose genes are worth more than this (×value) or show a fancy variant
  FIRST_BREED_SCORE: 5,           // 探索分 for raising the first fry of a species (replaces cod's 10 → 5 换积分)
};

const Keep = {
  /* ---------- state ---------- */
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  ensure(gs = this.gs()) {
    if (!gs) return null;
    let k = gs.keep;
    if (!k || typeof k !== 'object' || Array.isArray(k)) k = gs.keep = {};
    k.v = 1;
    if (!k.big || typeof k.big !== 'object') k.big = { built: false, lvl: 0, day: null };
    k.big.built = !!k.big.built;
    k.big.lvl = k.big.built ? Math.max(1, Math.min(KEEP.BIG_CAP.length - 1, Math.round(Number(k.big.lvl) || 1))) : 0;
    if (!Array.isArray(k.bigFish)) k.bigFish = [];
    if (!Array.isArray(k.pool)) k.pool = [];
    if (!k.bred || typeof k.bred !== 'object') k.bred = {};
    if (!k.upkeep || typeof k.upkeep !== 'object') k.upkeep = { day: 0, paid: 0, due: 0 };
    k.mig = Number(k.mig) || 0;
    return k;
  },
  habitat(f) { const d = f && (f.def || FISH_TYPES[f.type ?? f.id] || f); return fishHabitat(d); },
  isBigSpecies(f) { return this.habitat(f) === 'big'; },
  bigBuilt(gs = this.gs()) { return !!(gs && gs.keep && gs.keep.big && gs.keep.big.built); },
  bigCap(gs = this.gs()) { const k = this.ensure(gs); return k ? KEEP.BIG_CAP[k.big.lvl] || 0 : 0; },
  poolCap() { return KEEP.POOL_CAP; },
  bigFish(gs = this.gs()) { return (gs && gs.keep && gs.keep.bigFish) || []; },
  pool(gs = this.gs()) { return (gs && gs.keep && gs.keep.pool) || []; },
  allKept(gs = this.gs()) { return [...this.bigFish(gs), ...this.pool(gs)]; },
  isBigFish(gs, f) { return this.bigFish(gs).includes(f); },
  _mood(gs) { const k = this.ensure(gs); return Math.max(30, (KEEP.BIG_MOOD[k.big.lvl] || 60) - (k.upkeep.unpaid ? 25 : 0)); },

  /** Confirm before losing fish (main's UIManager.confirmBig when present, else act directly). */
  confirm(opts, fn) {
    if (typeof UIManager !== 'undefined' && typeof UIManager.confirmBig === 'function') return UIManager.confirmBig(opts, fn);
    return fn();
  },

  /* ---------- placing fish ---------- */
  /** Where a basket fish would go right now: 'tank' | 'big' | 'pool' | 'full-tank' | 'full-big' */
  target(gs, f) {
    if (!this.isBigSpecies(f)) return gs.tankFish.length < (Game.tankCapacity ? Game.tankCapacity() : 12) ? 'tank' : 'full-tank';
    if (this.bigBuilt(gs) && this.bigFish(gs).length < this.bigCap(gs)) return 'big';
    if (this.pool(gs).length < KEEP.POOL_CAP) return 'pool';
    return 'full-big';
  },
  /** The basket button: 放入鱼缸 / 送去远洋大缸 / 送去暂养池 / 暂养池已满. */
  keepBtnHTML(gs, f, short) {
    const t = this.target(gs, f), on = `onclick="UIManager.fishAct('toTank',${f.id},this)"`;
    if (t === 'tank' || t === 'full-tank') return `<button class="btn btn-sm btn-primary" ${on}>${icon('tank', 16)}${short ? '入缸' : '放入鱼缸'}</button>`;
    if (t === 'big') return `<button class="btn btn-sm btn-primary v6t-bigbtn" ${on}>${icon('wave', 16)}${short ? '进大缸' : '送去远洋大缸'}</button>`;
    if (t === 'pool') return `<button class="btn btn-sm v6t-poolbtn" ${on} title="大型鱼要住水族馆的远洋大缸；建好之前先在暂养池等着">${icon('wave', 16)}${short ? '暂养池' : '送去暂养池'}</button>`;
    return `<span class="income-hint v6t-full" title="远洋大缸和暂养池都满了">${this.bigBuilt(gs) ? '大缸已满' : '暂养池已满'}</span>`;
  },
  /** Basket → big tank / holding pool (Game.toTank calls this for big species). */
  moveBig(idx) {
    const gs = this.gs(), f = gs && gs.basket[idx]; if (!f) return false;
    const t = this.target(gs, f), k = this.ensure(gs);
    if (t === 'full-big') { Game.notify(this.bigBuilt(gs) ? `远洋大缸满了（${this.bigCap(gs)} 条）——升级大缸，或者先卖掉几条` : `暂养池满了（${KEEP.POOL_CAP} 条）。在水族馆建好「远洋大缸」，大鱼就有家了`, 'warning'); return false; }
    gs.basket.splice(idx, 1);
    this._prep(f, t === 'big' ? 'big' : 'pool');
    (t === 'big' ? k.bigFish : k.pool).push(f);
    AudioManager.sfxToTank?.();
    Game.notify(t === 'big' ? `${f.def.name} 搬进了远洋大缸！` : `${f.def.name} 先住进暂养池（${k.pool.length}/${KEEP.POOL_CAP}）`, 'success');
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
  /** Pool → big tank. */
  poolToBig(id) {
    const gs = this.gs(), k = this.ensure(gs), i = k.pool.findIndex(f => f.id === id); if (i < 0) return false;
    if (!this.bigBuilt(gs)) { Game.notify('远洋大缸还没建好：在水族馆「扩建」里修建', 'warning'); return false; }
    if (k.bigFish.length >= this.bigCap(gs)) { Game.notify(`远洋大缸满了（${this.bigCap(gs)} 条）`, 'warning'); return false; }
    const f = k.pool.splice(i, 1)[0]; this._prep(f, 'big'); k.bigFish.push(f);
    Game.notify(`${f.def.name} 从暂养池搬进了远洋大缸`, 'success');
    Game._requestAutosave?.(); this.renderView();
    return true;
  },
  /** Big tank / pool → basket. */
  toBasket(id) {
    const gs = this.gs(), L = this._listOf(gs, id); if (!L) return false;
    if (gs.basket.length >= (typeof _FISHING_BASKET_CAP === 'number' ? _FISHING_BASKET_CAP : 8)) { Game.notify('鱼篮已满！', 'warning'); return false; }
    const f = L.splice(L.findIndex(x => x.id === id), 1)[0]; f.moveTo('basket'); gs.basket.push(f);
    Game.notify(`${f.def.name} 移到了鱼篮`, 'info');
    Game._requestAutosave?.(); this.renderView(); UIManager.updateHUD?.();
    return true;
  },
  _listOf(gs, id) { const k = this.ensure(gs); return k.bigFish.some(f => f.id === id) ? k.bigFish : k.pool.some(f => f.id === id) ? k.pool : null; },
  /** Sell / release a big-tank or pool fish (asks first: it cannot be undone). */
  sellKept(id, release) {
    const gs = this.gs(), L = this._listOf(gs, id); if (!L) return false;
    const f = L.find(x => x.id === id), price = getSellPrice(f);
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
    return [...gs.tankFish.filter(f => f.def && f.def.tankable !== false), ...(this.bigBuilt(gs) ? this.bigFish(gs) : [])];
  },
  /** Why this pair cannot go to the breeding room (null = fine). */
  pairBlock(a, b, gs = this.gs()) {
    const ha = this.habitat(a), hb = this.habitat(b);
    if (ha !== hb) return '体型差太多：家用鱼缸的鱼和远洋大缸的大鱼没法配对';
    if (ha === 'big' && !this.bigBuilt(gs)) return '大型鱼要等「远洋大缸」建好才能繁育';
    return null;
  },
  pairNote(a, b) {
    const legend = [a, b].some(f => f.def.rarity === 'legendary' && this.isBigSpecies(f));
    if (legend) return `传说大鱼繁殖得很慢：间隔约 ${KEEP.LEGEND_INTERVAL} 倍，每窝最多 ${KEEP.LEGEND_CLUTCH} 枚卵`;
    if (this.isBigSpecies(a)) return `大型鱼繁殖较慢：间隔约 ${KEEP.BIG_INTERVAL} 倍，每窝最多 ${KEEP.BIG_CLUTCH} 枚卵，鱼苗长大后搬进远洋大缸`;
    return '';
  },
  /** Breeding-room pace for the current pair: interval multiplier, max days between clutches, clutch cap. */
  breedK(br) {
    const P = [br && br.fishA, br && br.fishB].filter(Boolean).map(p => FISH_TYPES[p.type]).filter(Boolean);
    if (P.some(d => d.rarity === 'legendary' && fishHabitat(d) === 'big')) return { interval: KEEP.LEGEND_INTERVAL, maxDays: KEEP.LEGEND_MAXDAYS, clutch: KEEP.LEGEND_CLUTCH };
    if (P.some(d => fishHabitat(d) === 'big')) return { interval: KEEP.BIG_INTERVAL, maxDays: KEEP.BIG_MAXDAYS, clutch: KEEP.BIG_CLUTCH };
    return { interval: 1, maxDays: 5, clutch: 10 };
  },
  detach(gs, fishes) { const k = this.ensure(gs); k.bigFish = k.bigFish.filter(f => !fishes.includes(f)); },
  /** A parent comes back from the breeding room: home → tank, big → big tank (or the pool). Returns the place name. */
  returnHome(gs, f) {
    const k = this.ensure(gs);
    if (!this.isBigSpecies(f)) { gs.tankFish.push(f); return '鱼缸'; }
    if (this.bigBuilt(gs) && k.bigFish.length < this.bigCap(gs)) { this._prep(f, 'big'); k.bigFish.push(f); return '远洋大缸'; }
    if (k.pool.length < KEEP.POOL_CAP) { this._prep(f, 'pool'); k.pool.push(f); return '暂养池'; }
    this._prep(f, 'big'); k.bigFish.push(f); return '远洋大缸'; // over the cap rather than lose a parent
  },

  /* ---------- the big tank (expansion) ---------- */
  canBuild(gs = this.gs()) { return typeof Expo !== 'undefined' && Expo.isOpen(gs) && !this.bigBuilt(gs); },
  nextCost(gs = this.gs()) {
    const k = this.ensure(gs);
    if (!k.big.built) return KEEP.BIG_COST;
    return KEEP.BIG_UP_COST[k.big.lvl - 1] ?? null;
  },
  build(gs = this.gs()) {
    const k = this.ensure(gs); if (!k) return false;
    if (typeof Expo === 'undefined' || !Expo.isOpen(gs)) { Game.notify('先让水族馆开张，才能扩建远洋大缸', 'warning'); return false; }
    const cost = this.nextCost(gs); if (cost == null) return false;
    if (!Expo.spend(gs, cost, k.big.built ? '升级远洋大缸' : '远洋大缸')) return false;
    if (!k.big.built) { k.big.built = true; k.big.lvl = 1; k.big.day = gs.clock?.day || 1; Game.notify(`🐋 远洋大缸落成！金枪鱼、鲨鱼、蝠鲼这些大家伙终于有家了（${this.bigCap(gs)} 条）`, 'achievement'); }
    else { k.big.lvl++; Game.notify(`远洋大缸升到 Lv${k.big.lvl}：能住 ${this.bigCap(gs)} 条大鱼`, 'success'); }
    // waiting fish move in by themselves
    while (k.pool.length && k.bigFish.length < this.bigCap(gs)) { const f = k.pool.shift(); this._prep(f, 'big'); k.bigFish.push(f); }
    if (typeof Expo !== 'undefined') Expo._rate = null;
    Game._requestAutosave?.(); this.renderView();
    return true;
  },
  /** Big-tank exhibit score 0–100 (same parts as an Expo hall: 契合 30 · 多样 20 · 珍稀 20 · 布景 15 · 照料 15). */
  bigScore(gs = this.gs()) {
    const F = this.bigBuilt(gs) ? this.bigFish(gs) : [], n = F.length, k = gs && gs.keep;
    const out = { total: 0, n, fit: 0, variety: 0, rarity: 0, decor: 0, care: 0, species: 0, grade: 'D' };
    if (!n) return out;
    let val = 0, mood = 0;
    for (const f of F) { val += typeof Expo !== 'undefined' ? Expo.value(f) : f.def.basePrice; mood += f.mood ?? 65; }
    out.species = new Set(F.map(f => f.type)).size;
    out.fit = 30;
    out.variety = 20 * Math.min(1, out.species / 4);
    out.rarity = 20 * (1 - Math.exp(-(val / n) / 90));
    out.decor = 5 * (k.big.lvl || 1);
    out.care = 15 * (mood / n) / 100;
    const crowd = n >= 3 ? 1 : 0.55 + 0.15 * n;
    out.total = Math.round(Math.min(100, (out.fit + out.variety + out.rarity + out.decor + out.care) * crowd));
    out.grade = typeof Expo !== 'undefined' ? Expo.grade(out.total) : 'D';
    return out;
  },
  /** Game clock: big-tank fish grow (fed by the staff); the pool is cramped (no growth, mood stays low). */
  tick(moved) {
    const gs = this.gs(); if (!gs || !gs.keep || !moved) return;
    const k = gs.keep, target = this._mood(gs), kk = 1 - Math.exp(-moved / 120);
    for (const f of k.bigFish) {
      if (!Number.isFinite(f.mood)) f.mood = 65;
      f.mood += (target - f.mood) * kk;
      f.age = (f.age || 0) + (typeof AQ !== 'undefined' ? AQ.GROW_PER_MIN : 1) * KEEP.BIG_GROW * moved * (0.6 + 0.8 * f.mood / 100);
    }
    for (const f of k.pool) { if (!Number.isFinite(f.mood)) f.mood = 50; f.mood += (45 - f.mood) * kk; }
  },
  /** Day end (inside Expo.endDay): pay the staff. Unpaid upkeep makes the big fish sad tomorrow. */
  payUpkeep(gs = this.gs()) {
    const k = this.ensure(gs); if (!k || !k.big.built) return 0;
    const due = KEEP.BIG_UPKEEP * k.bigFish.length, paid = Math.min(due, Math.max(0, Math.floor(gs.coins || 0)));
    gs.coins -= paid;
    k.upkeep = { day: gs.clock?.day || 0, paid, due, unpaid: paid < due };
    if (due) GameBus.emit?.('keep:upkeep', { due, paid });
    return paid;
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
    for (const f of [...d.tankFish, ...d.basket, ...k.bigFish, ...k.pool]) if (Number.isInteger(f.id) && f.id > maxId) maxId = f.id;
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
        <p class="v6t-mig-tip">想快点卖掉普通鱼？鱼篮里有「一键卖出普通鱼」；鱼篮满了时，钓到的普通鱼可以「直接卖掉」。<br>现在每种鱼都能养：小鱼住家里的鱼缸，金枪鱼、鲨鱼这些大家伙住水族馆的「远洋大缸」。</p>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary" data-a="ok">知道啦</button></div>`, 'p5-confirm v6t-mig-card', { dismissable: true });
    if (!card) return;
    k.notice = null; Game._requestAutosave?.();
    card.querySelector('[data-a=ok]').onclick = () => UIManager.p5CloseModal();
  },

  /* ---------- view: the big tank / the holding pool ---------- */
  view: { el: null, cv: null, ctx: null, raf: 0, mode: 'big', W: 0, H: 0, t: 0, last: 0 },
  openView(mode) {
    const gs = this.gs(); if (!gs) return;
    const V = this.view;
    V.mode = mode || (this.bigBuilt(gs) ? 'big' : 'pool');
    if (!V.el || !V.el.isConnected) this._buildView();
    V.el.classList.remove('hidden');
    try { UIManager.closePanel?.(); } catch (e) { /* */ }
    this.renderView(); this._resizeView();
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
  closeView() { const V = this.view; if (V.el) V.el.classList.add('hidden'); cancelAnimationFrame(V.raf); V.raf = 0; },
  _buildView() {
    const V = this.view, el = document.createElement('div');
    el.id = 'v6t-keep'; el.className = 'v6t-keep hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '远洋大缸与暂养池');
    el.innerHTML = `<div class="v6t-sheet">
      <div class="v6t-head"><div class="v6t-tabs" role="tablist">
        <button class="v6t-tab" data-m="big" role="tab">${icon('wave', 16)}远洋大缸</button>
        <button class="v6t-tab" data-m="pool" role="tab">${icon('fish', 16)}暂养池</button></div>
        <button class="btn btn-sm btn-ghost btn-icon v6t-x" aria-label="关闭">${icon('close', 20)}</button></div>
      <div class="v6t-stage"><canvas class="v6t-cv" aria-label="大鱼在缸里游"></canvas><div class="v6t-cap"></div></div>
      <div class="v6t-body"></div></div>`;
    (document.getElementById('viewport') || document.body).appendChild(el);
    V.el = el; V.cv = el.querySelector('.v6t-cv'); V.ctx = V.cv.getContext('2d');
    el.querySelector('.v6t-x').onclick = () => this.closeView();
    el.onclick = e => { if (e.target === el) this.closeView(); };
    el.querySelectorAll('.v6t-tab').forEach(b => { b.onclick = () => { V.mode = b.dataset.m; this.renderView(); }; });
    window.addEventListener('resize', () => { if (V.el && !V.el.classList.contains('hidden')) this._resizeView(); });
  },
  _resizeView() {
    const V = this.view; if (!V.cv) return;
    const r = V.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    V.W = Math.max(60, r.width); V.H = Math.max(60, r.height); V.dpr = dpr;
    V.cv.width = Math.round(V.W * dpr); V.cv.height = Math.round(V.H * dpr);
    V.bg = null;
  },
  renderView() {
    const V = this.view, gs = this.gs(); if (!V.el || V.el.classList.contains('hidden') || !gs) return;
    const k = this.ensure(gs), big = V.mode === 'big';
    V.el.classList.toggle('is-pool', !big);
    V.el.querySelectorAll('.v6t-tab').forEach(b => { const on = b.dataset.m === V.mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const L = big ? k.bigFish : k.pool, built = this.bigBuilt(gs);
    const cap = V.el.querySelector('.v6t-cap');
    if (big) {
      const s = this.bigScore(gs);
      cap.innerHTML = built ? `<b>远洋大缸 Lv${k.big.lvl}</b><small>${L.length}/${this.bigCap(gs)} 条 · 展区 ${s.total} 分 · 每天伙食 ${KEEP.BIG_UPKEEP * L.length} 金币</small>`
        : `<b>远洋大缸</b><small>${typeof Expo !== 'undefined' && Expo.isOpen(gs) ? `在水族馆「扩建」里修建（${KEEP.BIG_COST} 金币）` : '水族馆开张后可以扩建'}</small>`;
    } else cap.innerHTML = `<b>暂养池</b><small>${L.length}/${KEEP.POOL_CAP} 条 · 大鱼在这里等远洋大缸，池子小，长不大</small>`;
    const body = V.el.querySelector('.v6t-body'), keepScroll = body.scrollTop;
    let html = '';
    if (big && !built) {
      const open = typeof Expo !== 'undefined' && Expo.isOpen(gs);
      html += `<div class="v6t-empty">${icon('lock', 22)}<div><b>还没有远洋大缸</b><small>金枪鱼、旗鱼、鲨鱼、蝠鲼、鲸鲨……这些大家伙需要一个大大的展缸。${open ? '' : '先让水族馆开张（4★ 或赢下评比之夜）。'}</small></div>
        ${open ? `<button class="btn btn-sm btn-primary" data-k="build" ${gs.coins >= KEEP.BIG_COST ? '' : 'disabled'}>${icon('coin', 13)}${KEEP.BIG_COST} 修建</button>` : ''}</div>`;
    }
    if (!L.length && (built || !big)) html += `<div class="v6t-empty">${icon('fish', 22)}<div><b>${big ? '大缸还空着' : '暂养池空着'}</b><small>钓到大型鱼后，在鱼篮里点「${big ? '送去远洋大缸' : '送去暂养池'}」。</small></div></div>`;
    html += L.map(f => {
      const stage = getGrowthStage(f.age || 0), price = getSellPrice(f);
      const acts = [];
      if (!big) acts.push(`<button class="btn btn-sm btn-primary" data-k="tobig" data-id="${f.id}" ${built && k.bigFish.length < this.bigCap(gs) ? '' : 'disabled'}>${icon('wave', 14)}进大缸</button>`);
      acts.push(`<button class="btn btn-sm btn-gold" data-k="sell" data-id="${f.id}">卖出 ${price}</button>`);
      acts.push(`<button class="btn btn-sm" data-k="basket" data-id="${f.id}">${icon('basket', 14)}鱼篮</button>`);
      acts.push(`<button class="btn btn-sm" data-k="release" data-id="${f.id}">放生</button>`);
      return `<div class="fish-row r-${f.def.rarity}"><div class="fish-thumb">${UIManager._fishThumbOf(f)}</div>
        <div class="fish-main"><div class="fish-title">${UIManager._fishNameHTML ? UIManager._fishNameHTML(f) : _esc(fishDisplayName(f))}${UIManager._genderBadge(f.gender)}${_rarityChip(f.def.rarity)}</div>
        <div class="fish-meta"><span class="m">${stage.label}</span>${(f.generation || 1) > 1 ? `<span class="m">第${f.generation}代</span>` : ''}<span class="m">心情 ${Math.round(f.mood ?? 60)}</span></div></div>
        <div class="fish-actions">${acts.join('')}</div></div>`;
    }).join('');
    if (big && built) {
      const c = this.nextCost(gs);
      html += `<div class="v6t-note">${icon('info', 14)}大缸里的鱼由水族馆员工喂养（每条每天 ${KEEP.BIG_UPKEEP} 金币，打烊时结算${k.upkeep.unpaid ? '——<b>昨天钱不够，鱼有点不开心</b>' : ''}），会慢慢长大，也能在繁育室配对。远洋大缸也会吸引游客（算大半个展区）。大鱼长得慢：大约一周长成成鱼，一个月才是精品。</div>`;
      if (c != null) html += `<button class="btn btn-sm btn-primary v6t-up" data-k="build" ${gs.coins >= c ? '' : 'disabled'}>${icon('plus', 14)}升级到 Lv${k.big.lvl + 1}（${KEEP.BIG_CAP[k.big.lvl + 1]} 条）· ${c}</button>`;
    }
    body.innerHTML = html; body.scrollTop = keepScroll;
    body.querySelectorAll('[data-k]').forEach(b => {
      b.onclick = () => {
        const a = b.dataset.k, id = Number(b.dataset.id);
        if (a === 'build') this.build(gs);
        else if (a === 'tobig') this.poolToBig(id);
        else if (a === 'sell') this.sellKept(id, false);
        else if (a === 'release') this.sellKept(id, true);
        else if (a === 'basket') this.toBasket(id);
        this.renderView();
      };
    });
  },
  _bgFor(W, H, pool) {
    const V = this.view, key = `${W}|${H}|${pool}|${V.dpr}`;
    if (V.bg && V.bg.key === key) return V.bg.c;
    const c = document.createElement('canvas'); c.width = Math.round(W * V.dpr); c.height = Math.round(H * V.dpr);
    const g = c.getContext('2d'); g.scale(V.dpr, V.dpr);
    const gr = g.createLinearGradient(0, 0, 0, H);
    if (pool) { gr.addColorStop(0, '#4f9fb4'); gr.addColorStop(1, '#2a6378'); }
    else { gr.addColorStop(0, '#1e5f9a'); gr.addColorStop(0.55, '#123d6e'); gr.addColorStop(1, '#0a2347'); }
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    if (pool) { // tiled concrete walls + a drain
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#9aa7ad'; g.fillRect(0, H - 14, W, 14);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(W * 0.5, H - 7, 16, 4, 0, 0, Math.PI * 2); g.fill();
    } else { // light shafts, far rocks, sand
      for (let i = 0; i < 5; i++) {
        const x = W * (0.1 + 0.2 * i + 0.05 * r()), w = 30 + 50 * r();
        const lg = g.createLinearGradient(0, 0, 0, H * 0.8); lg.addColorStop(0, 'rgba(190,230,255,0.13)'); lg.addColorStop(1, 'rgba(190,230,255,0)');
        g.fillStyle = lg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 2.2, H * 0.8); g.lineTo(x + w * 0.6, H * 0.8); g.fill();
      }
      g.fillStyle = 'rgba(8,24,48,0.55)';
      g.beginPath(); g.moveTo(0, H * 0.84);
      for (let x = 0; x <= W; x += W / 8) g.lineTo(x, H * (0.7 + 0.1 * r()));
      g.lineTo(W, H); g.lineTo(0, H); g.fill();
      const sg = g.createLinearGradient(0, H * 0.86, 0, H); sg.addColorStop(0, '#c9b48a'); sg.addColorStop(1, '#9c8762');
      g.fillStyle = sg; g.beginPath(); g.moveTo(0, H * 0.9); g.quadraticCurveTo(W * 0.5, H * 0.85, W, H * 0.91); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    }
    V.bg = { key, c };
    return c;
  },
  _frame(dt) {
    const V = this.view, gs = this.gs(); if (!V.ctx || !gs) return;
    const g = V.ctx, W = V.W, H = V.H, pool = V.mode === 'pool';
    V.t += dt;
    g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    g.drawImage(this._bgFor(W, H, pool), 0, 0, W, H);
    const L = pool ? this.pool(gs) : (this.bigBuilt(gs) ? this.bigFish(gs) : []);
    const maxW = Math.max(120, ...L.map(f => f.def.size.w));
    // big fish art is authored at ~1000 px wide; fit the longest fish into ~55 % of the stage
    const k = Math.max(0.28, Math.min(1, (W * (pool ? 0.42 : 0.55)) / maxW, H / (pool ? 260 : 380)));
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
    if (!L.length) {
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '600 14px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(pool ? '暂养池空着' : this.bigBuilt(gs) ? '大缸还空着' : '远洋大缸 · 待建', W / 2, H * 0.45);
    }
    // glass glint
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
  // basket → tank: big species go to the big tank / holding pool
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
        gs.keep.bigFish = (pend.bigFish || []).map(f => Game._reviveFish(f, 'big'));
        gs.keep.pool = (pend.pool || []).map(f => Game._reviveFish(f, 'pool'));
        for (const f of [...gs.keep.bigFish, ...gs.keep.pool]) if (f.id > _fishId) _fishId = f.id;
      }
      Keep.ensure(gs);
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
        const k = gs.keep;
        d.keep = { v: 1, big: Object.assign({}, k.big), bred: Object.assign({}, k.bred), mig: k.mig || 0, notice: k.notice || null,
          upkeep: Object.assign({}, k.upkeep), bigFish: k.bigFish.map(f => SaveSystem.serializeFish(f)), pool: k.pool.map(f => SaveSystem.serializeFish(f)) };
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
    const k = {
      v: 1, big: raw.big && typeof raw.big === 'object' ? raw.big : { built: false, lvl: 0 },
      bred: raw.bred && typeof raw.bred === 'object' ? raw.bred : {}, mig: Number(raw.mig) || 0,
      notice: raw.notice && typeof raw.notice === 'object' && Array.isArray(raw.notice.rows) ? raw.notice : null,
      upkeep: raw.upkeep && typeof raw.upkeep === 'object' ? raw.upkeep : { day: 0, paid: 0, due: 0 },
      bigFish: Keep._sanitizeList(raw.bigFish, legacy), pool: Keep._sanitizeList(raw.pool, legacy),
    };
    // unique ids across tank, basket, big tank and pool
    let maxId = 0; const seen = new Set();
    const all = [...d.tankFish, ...d.basket, ...k.bigFish, ...k.pool];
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

  // Expo: the big tank counts as one more exhibit hall; the staff are paid at closing time
  if (typeof Expo !== 'undefined') {
    const origReport = Expo.report;
    Expo.report = function (gs = this.gs()) {
      const r = origReport.call(this, gs); if (!r) return r;
      const b = Keep.bigScore(gs); r.big = b;
      if (b.total > 0) {
        r.sum += KEEP.BIG_WEIGHT * b.total;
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
  }

  // Expo panel: a 远洋大缸 card (展区 tab) and a build row (扩建 tab)
  if (typeof ExpoView !== 'undefined') {
    const origHalls = ExpoView._hallsHTML, origBuild = ExpoView._buildHTML, origBind = ExpoView._bindPanel;
    ExpoView._hallsHTML = function (gs) {
      const html = origHalls.call(this, gs), b = Keep.bigScore(gs), built = Keep.bigBuilt(gs);
      const card = `<button class="vx-card v6t-vxcard" data-v6t="view"><span class="vx-cic" style="--c:#4f8fd8">${icon('wave', 18)}</span><span class="vx-ct"><b>远洋大缸</b><small>${built ? `${b.n}/${Keep.bigCap(gs)} 条大鱼 · ${b.total} 分` : `待建 · ${icon('coin', 12)}${KEEP.BIG_COST}`}</small></span>${built && b.n ? this._gradeChip(b.grade) : ''}</button>`;
      return html.replace('<div class="vx-cards">', `<div class="vx-cards">${card}`);
    };
    ExpoView._buildHTML = function (gs) {
      const html = origBuild.call(this, gs), k = Keep.ensure(gs), c = Keep.nextCost(gs);
      const row = `<div class="vx-up v6t-vxup"><span class="vx-cic" style="--c:#4f8fd8">${icon('wave', 18)}</span>
        <span class="vx-ut"><b>远洋大缸 ${k.big.built ? `Lv${k.big.lvl}` : '（未建）'}</b><small>${k.big.built ? `金枪鱼、鲨鱼、蝠鲼的大展缸：${Keep.bigCap(gs)} 条${c != null ? ` → ${KEEP.BIG_CAP[k.big.lvl + 1]} 条` : ''}，吸引游客（大半个展区）；每条每天伙食 ${KEEP.BIG_UPKEEP}` : `给大型鱼一个家：能住 ${KEEP.BIG_CAP[1]} 条，吸引游客（大半个展区）；每条每天伙食 ${KEEP.BIG_UPKEEP} 金币`}</small></span>
        ${c != null ? `<button class="btn btn-sm btn-primary" data-v6t="build" ${gs.coins >= c ? '' : 'disabled'}>${icon('coin', 13)}${c}</button>` : '<span class="vx-max">已满级</span>'}</div>`;
      const i = html.indexOf('<div class="vx-note">');
      return i >= 0 ? html.slice(0, i) + row + html.slice(i) : html + row;
    };
    ExpoView._bindPanel = function (body) {
      origBind.call(this, body);
      body.querySelectorAll('[data-v6t]').forEach(b => {
        b.onclick = () => { if (b.dataset.v6t === 'build') { Keep.build(Game.state); this.renderPanel(); } else Keep.openView('big'); };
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

  // Codex: 可养殖 · 家用鱼缸 / 需大型展缸
  if (typeof UIManager !== 'undefined' && UIManager._codexDetail) {
    const origDetail = UIManager._codexDetail;
    UIManager._codexDetail = function (typeId, dir) {
      const r = origDetail.apply(this, arguments);
      try {
        const def = FISH_TYPES[Number(typeId)], el = this._c('codex'); if (!def || !el) return r;
        const big = fishHabitat(def) === 'big', gs = Game.state, built = Keep.bigBuilt(gs);
        const tag = big ? `<span class="v6t-hab big">${icon('wave', 13)}需大型展缸</span><small class="v6t-hab-sub">${built ? '住水族馆的远洋大缸，可以繁育' : '水族馆「远洋大缸」建好后可以饲养、繁育'}</small>`
          : `<span class="v6t-hab home">${icon('tank', 13)}可养殖</span><small class="v6t-hab-sub">住家里的鱼缸，可以繁育${def.dwell === 'bottom' ? ' · 喜欢趴在沙底' : ''}</small>`;
        const chips = el.querySelector('.cx-chips');
        if (chips) chips.insertAdjacentHTML('afterbegin', `<div class="cx-c v6t-cxc"><span class="cx-c-k">${icon('tank', 14)}饲养</span><span class="cx-c-v">${tag}</span></div>`);
        else el.querySelector('.cx-locked-body')?.insertAdjacentHTML('afterbegin', `<div class="v6t-cxc v6t-cxlock">${tag}</div>`);
        const cap = el.querySelector('.cx-hero-cap');
        if (cap && gs && gs.collection[def.id]) cap.insertAdjacentHTML('beforeend', `<span class="v6t-hab-mini ${big ? 'big' : 'home'}">${big ? '需大型展缸' : '可养殖'}</span>`);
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
