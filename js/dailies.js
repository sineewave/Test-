'use strict';
// AquaWorld — V4-D 小猫的生活（三）：每日委托
/* ==========================================================================
   DAILY REQUESTS (每日委托)
   Every morning 2–3 small requests from the town's residents, scaled to the zones you have opened:
     catch   钓 N 条某种鱼          (GameBus 'catch', fish.type)
     zone    在某片海域钓 N 条鱼      (GameBus 'catch', gs.currentZone)
     wear    戴着帽子钓 N 条鱼        (GameBus 'catch' while the wardrobe hat slot is set)
     deliver 送一条某种鱼给居民        (委托板 「交付」: takes one from the basket / stacks)
     photo   拍一张……的照片            (GameBus 'photo:taken' meta: night / tank / fishing / rain / hat / dive)
   Rewards: coins (scaled), +3 friendship with the resident, sometimes bait / an energy bar / a decoration;
   finishing 3 / 7 / 12 requests unlocks wardrobe pieces (js/wardrobe.js 'dailies' unlocks).
   State: gs.life.dailies = { day, list:[req], seen } (saved by js/wardrobe.js); counters gs.life.stats.dailies.
   UI: the 委托板 button on the town map → #panel-dailies; a section in the quest log; toasts on progress.
   ========================================================================== */
const DAILY_NPCS = ['octopus', 'turtle', 'captain', 'otter'];
const DAILY_FLAVOR = {
  octopus: { catch: '店里要做{fish}寿司，八只手都等着呢！', zone: '想要{zone}的新鲜货摆上货架。', deliver: '想在收银台旁边养一条{fish}当吉祥物。', photo: '想把照片贴在商场门口！', wear: '想看看{name}戴帽子钓鱼的样子，当店里的海报！' },
  turtle: { catch: '市场上{fish}缺货了，老主顾天天问。', zone: '{zone}的鱼最近卖得好，帮婆婆进点货吧。', deliver: '老朋友想要一条{fish}，婆婆走不动啦。', photo: '婆婆想看看外面的风景，拍给她看看吧。', wear: '婆婆说戴帽子钓鱼才有渔夫的样子。' },
  captain: { catch: '船上的伙计们馋{fish}了！', zone: '去{zone}转转，看看那边的鱼情。', deliver: '老船长要一条{fish}，说是有用。', photo: '船长想要一张照片挂在船舱里。', wear: '戴上帽子！海上太阳大，别晒坏了。' },
  otter: { catch: '研究所要观察{fish}的鳞片。', zone: '需要{zone}的鱼做样本记录。', deliver: '研究所想借一条{fish}做基因比对。', photo: '博士想收集一张特别的照片做记录。', wear: '研究表明：戴帽子钓鱼的猫更专心！（博士说的）' },
};
const DAILY_PHOTOS = [
  { id: 'night', text: '拍一张月光下的照片', note: '夜里（19:00 以后）在家、鱼缸、码头都行', ok: m => m.tod === 'night' },
  { id: 'tank', text: '在鱼缸前拍一张照片', note: '去鱼缸，点相机按钮', ok: m => m.scene === 'tank' },
  { id: 'fishing', text: '拍一张钓鱼时的照片', note: '钓鱼时点右上角的相机', ok: m => m.scene === 'fishing' },
  { id: 'home', text: '在家里拍一张小猫照', note: '在家点右上角的相机', ok: m => m.scene === 'home' },
  { id: 'hat', text: '戴着帽子拍一张照片', note: '先去衣柜戴一顶帽子', ok: m => !!(m.wearing && m.wearing.hat) },
  { id: 'rain', text: '拍一张下雨天的照片', note: '今天会下雨，别错过', ok: m => m.wx === 'rainy' || m.wx === 'storm', need: () => { try { const w = Clock.baseWeather(); return w === 'rainy' || w === 'storm'; } catch (e) { return false; } } },
  { id: 'dive', text: '潜水时拍一张照片', note: '潜到水下，用拍照模式或潜水相机', ok: m => m.scene === 'dive', need: gs => !!(gs.story && gs.story.dive && (gs.story.dive.dives || 0) > 0) },
];
const DAILY_ITEMS = [{ item: 'lucky_bait', n: 1 }, { item: 'energy_bar', n: 1 }, { item: 'fish_food', n: 3 }, { item: 'deco_moss' }, { item: 'deco_fern' }, { item: 'deco_anemone' }, { pearls: 1 }];

const Dailies = {
  gs() { return typeof Game !== 'undefined' ? Game.state : null; },
  st(gs = this.gs()) { const L = typeof V4Life !== 'undefined' ? V4Life.ensure(gs) : null; return L ? L.dailies : null; },
  active(gs = this.gs()) { return !!(gs && gs.story && gs.story.done); },
  today() { try { return Clock.state().day || 1; } catch (e) { return 1; } },
  list() { const d = this.ensure(); return d ? d.list : []; },
  /** Today's list (generates it on a new day). */
  ensure(gs = this.gs()) {
    const d = this.st(gs); if (!d) return null;
    if (!this.active(gs)) return d;
    const day = this.today();
    if (d.day !== day) { d.day = day; d.list = this.generate(gs, day); d.seen = false; this._sync(); }
    return d;
  },
  _rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; },
  _zones(gs) { return (gs.unlockedZones || ['river']).filter(z => z !== 'offshore' && FISHING_ZONES.some(Z => Z.id === z)); },
  /** Species you can catch any time of day in your zones this season (common / uncommon). */
  _species(gs, zones) {
    let season = 'spring'; try { season = getCurrentSeason(); } catch (e) { /* */ }
    const out = new Set();
    for (const z of zones) {
      const Z = FISHING_ZONES.find(x => x.id === z); if (!Z) continue;
      for (const id of Z.fishPool || []) {
        const def = FISH_TYPES[id], inf = typeof FISH_INFO !== 'undefined' ? FISH_INFO[id] : null;
        if (!def || !def.catchable || !['common', 'uncommon'].includes(def.rarity)) continue;
        if (inf && ((inf.seasons && !inf.seasons.includes(season)) || inf.times || inf.weather)) continue;
        out.add(id);
      }
    }
    return [...out];
  },
  generate(gs, day) {
    const rng = this._rng(day * 7919 + (Game.slotId || 1) * 104729 + 17), pick = a => a[Math.floor(rng() * a.length)];
    const zones = this._zones(gs), sp = this._species(gs, zones), zN = zones.length;
    const n = zN >= 3 ? 3 : 2 + (rng() < 0.5 ? 1 : 0);
    const npcs = DAILY_NPCS.slice().sort(() => rng() - 0.5).slice(0, n);
    const kinds = ['catch', 'zone', 'photo', 'deliver', 'wear'];
    const used = new Set(), out = [];
    const baseCoins = 50 + zN * 24;
    for (let i = 0; i < n; i++) {
      const npc = npcs[i];
      let kind = null;
      for (let t = 0; t < 12 && !kind; t++) { const k = i === 0 ? 'catch' : pick(kinds); if (!used.has(k) || (k === 'catch' && t > 8)) kind = k; }
      used.add(kind);
      const r = { id: `${day}-${i}`, kind, npc, cur: 0, goal: 1, done: false };
      const fl = (DAILY_FLAVOR[npc] || {})[kind] || '';
      if (kind === 'catch' && sp.length) {
        const type = pick(sp), def = FISH_TYPES[type];
        r.type = type; r.goal = def.rarity === 'common' ? 2 + Math.floor(rng() * 2) : 1;
        r.text = `帮${NPCS[npc].name}钓 ${r.goal} 条${def.name}`; r.coins = baseCoins + r.goal * 14 + (def.basePrice || 10);
      } else if (kind === 'zone' || (kind === 'catch' && !sp.length)) {
        r.kind = 'zone'; r.zone = pick(zones); r.goal = 3 + Math.floor(rng() * 3);
        r.text = `在${FISHING_ZONES.find(z => z.id === r.zone).name}钓 ${r.goal} 条鱼`; r.coins = baseCoins + r.goal * 12;
      } else if (kind === 'deliver') {
        const pool = sp.filter(id => FISH_TYPES[id].rarity === 'common'); const type = pick(pool.length ? pool : (sp.length ? sp : [1]));
        r.type = type; r.text = `送一条${FISH_TYPES[type].name}给${NPCS[npc].name}`; r.coins = baseCoins + 30 + (FISH_TYPES[type].basePrice || 10) * 2;
      } else if (kind === 'wear') {
        r.goal = 2; r.text = '戴着帽子钓 2 条鱼'; r.note = '衣柜在家里（右上角「衣柜」）'; r.coins = baseCoins + 20;
      } else { // photo
        r.kind = 'photo';
        const P = DAILY_PHOTOS.filter(p => !p.need || p.need(gs)); const p = pick(P);
        r.photo = p.id; r.text = p.text; r.note = p.note; r.coins = baseCoins + 10;
      }
      r.flavor = fl.replace('{fish}', r.type ? FISH_TYPES[r.type].name : '鱼').replace('{zone}', r.zone ? FISHING_ZONES.find(z => z.id === r.zone).name : '海边').replace('{name}', gs.player?.name || '团子');
      r.coins = Math.round(r.coins / 10) * 10;
      r.pts = 3;
      if (rng() < 0.45) r.item = pick(DAILY_ITEMS);
      out.push(r);
    }
    return out;
  },
  progress(r) { return { cur: Math.min(r.cur, r.goal), goal: r.goal, pct: Math.round(Math.min(1, r.cur / r.goal) * 100) }; },
  rewardText(r) {
    const bits = [`${r.coins} 金币`, `${NPCS[r.npc]?.name || ''}好感 +${r.pts}`];
    if (r.item) bits.push(r.item.pearls ? `珍珠 +${r.item.pearls}` : `${typeof V3H !== 'undefined' && V3H.itemName ? V3H.itemName(r.item.item) : r.item.item}${r.item.n > 1 ? ' ×' + r.item.n : ''}`);
    return bits;
  },
  /** Progress events. */
  bump(r, n = 1) {
    if (!r || r.done) return;
    r.cur = Math.min(r.goal, r.cur + n);
    if (r.cur >= r.goal) this.complete(r);
    else { Game.notify?.(`委托进度：${r.text}（${r.cur}/${r.goal}）`, 'info'); this._sync(); }
    Game._requestAutosave?.();
  },
  complete(r) {
    if (!r || r.done) return;
    r.done = true; r.cur = r.goal; r.doneDay = this.today();
    const gs = this.gs(), L = V4Life.ensure(gs);
    const list = [{ coins: r.coins }]; if (r.item) list.push(r.item);
    let words = `+${r.coins} 金币`;
    try { if (typeof V3H !== 'undefined' && V3H.reward) { const rw = V3H.reward(list, gs); words = rw.text || words; } else gs.coins += r.coins; } catch (e) { gs.coins += r.coins; }
    try { if (typeof NPC !== 'undefined' && NPCS[r.npc]) NPC._addPts(r.npc, r.pts || 3); } catch (e) { /* */ }
    if (L) L.stats.dailies++;
    AudioManager.sfxAchievement?.();
    Game.notify?.(`委托完成！${NPCS[r.npc]?.name || ''}：「谢谢你！」 ${words}`, 'achievement');
    UIManager.updateHUD?.();
    setTimeout(() => { try { Wardrobe.check(); } catch (e) { /* */ } }, 700);
    GameBus.emit('daily:done', r);
    this._sync(); Game._requestAutosave?.();
  },
  /** 委托板 「交付」: hand over one fish of the requested species. */
  deliver(id) {
    const r = this.list().find(x => x.id === id), gs = this.gs(); if (!r || r.done || r.kind !== 'deliver' || !gs) return false;
    const key = this.fishKey(r.type, gs);
    if (!key) { Game.notify?.(`鱼篮里还没有${FISH_TYPES[r.type].name}，先去钓一条吧`, 'warning'); return false; }
    if (key[0] === 'b') { const i = gs.basket.findIndex(f => String(f.id) === key.slice(1)); if (i < 0) return false; gs.basket.splice(i, 1); }
    else { if (!(gs.stacks?.[r.type] > 0)) return false; gs.stacks[r.type]--; }
    UIManager.refresh?.('basket');
    this.complete(r);
    return true;
  },
  fishKey(type, gs = this.gs()) {
    const b = (gs.basket || []).filter(f => f.type === type).sort((a, c) => (a.nick ? 1 : 0) - (c.nick ? 1 : 0) || (a.level || 1) - (c.level || 1));
    if (b.length && !b[0].nick) return `b${b[0].id}`;
    if ((gs.stacks?.[type] || 0) > 0) return `s${type}`;
    return b.length ? `b${b[0].id}` : null;
  },
  pending() { return this.list().filter(r => !r.done).length; },
  _sync() {
    try {
      const btn = document.getElementById('v4d-board-btn');
      if (btn) { const L = this.list(), done = L.filter(r => r.done).length; btn.querySelector('.v4b-n').textContent = L.length ? `${done}/${L.length}` : '—'; btn.classList.toggle('all-done', L.length > 0 && done === L.length); btn.classList.toggle('fresh', !!(this.st() && this.st().seen === false && L.length)); }
      if (UIManager.active === 'dailies') UIManager.refresh('dailies');
    } catch (e) { /* */ }
  },

  /* ---------- markup ---------- */
  cardHTML(r, compact) {
    const N = NPCS[r.npc] || { name: '' }, p = this.progress(r), gs = this.gs();
    const face = typeof Portraits !== 'undefined' && Portraits.svg ? `<span class="v4b-face" style="background:${(Portraits.BG && Portraits.BG[r.npc]) || '#eee'}">${this._face(r.npc, compact ? 34 : 46, r.done ? 'happy' : 'neutral')}</span>` : '';
    const ic = { catch: 'fishing', zone: 'boat', wear: 'hanger', deliver: 'gift', photo: 'camera' }[r.kind] || 'star';
    let act = '';
    if (!r.done && r.kind === 'deliver') { const has = !!this.fishKey(r.type, gs); act = `<button class="btn btn-sm ${has ? 'btn-primary' : ''}" data-deliver="${r.id}" ${has ? '' : 'aria-disabled="true"'}>${icon('gift', 14)}${has ? '交付' : '鱼篮里没有'}</button>`; }
    if (!r.done && r.kind === 'photo' && !compact) act = `<button class="btn btn-sm" data-photo="1" ${typeof PhotoMode !== 'undefined' && PhotoMode.can() ? '' : 'aria-disabled="true"'}>${icon('camera', 14)}拍照</button>`;
    if (!r.done && r.kind === 'wear' && !compact) act = `<button class="btn btn-sm" data-wear="1">${icon('hanger', 14)}衣柜</button>`;
    if (compact) return `<div class="v4b-row${r.done ? ' done' : ''}">${face}<span class="v4b-rt">${icon(r.done ? 'check' : ic, 14)}${_esc(r.text)}</span><span class="v4b-rn">${r.done ? '完成' : `${p.cur}/${p.goal}`}</span></div>`;
    return `<div class="v4b-card${r.done ? ' done' : ''}" data-id="${r.id}">${face}
      <div class="v4b-body"><div class="v4b-who">${_esc(N.name)}<small>${_esc(N.place || '')}</small></div>
        <div class="v4b-text">${icon(ic, 16)}<b>${_esc(r.text)}</b></div>
        ${r.flavor ? `<div class="v4b-flavor">「${_esc(r.flavor)}」</div>` : ''}
        ${r.note && !r.done ? `<div class="v4b-note">${icon('info', 12)}${_esc(r.note)}</div>` : ''}
        <div class="v4b-prog"><span class="v4b-bar"><i style="width:${p.pct}%"></i></span><span class="v4b-num">${r.done ? '已完成' : `${p.cur}/${p.goal}`}</span></div>
        <div class="v4b-rw">${this.rewardText(r).map(t => `<span>${_esc(t)}</span>`).join('')}</div></div>
      ${r.done ? `<span class="v4b-stamp">${icon('check', 18)}完成</span>` : act ? `<div class="v4b-act">${act}</div>` : ''}</div>`;
  },
  /** Portrait SVGs carry fresh gradient ids on every call: cache them so re-rendered markup stays identical (the quest log diffs its HTML). */
  _faces: new Map(),
  _face(id, size, mood) { const k = `${id}|${size}|${mood}`; let v = this._faces.get(k); if (!v) { v = Portraits.svg(id, { size, mood }); this._faces.set(k, v); } return v; },
  nextMilestone() {
    const L = V4Life.ensure(), n = L ? L.stats.dailies : 0;
    const it = WARDROBE_ITEMS.filter(i => i.unlock.dailies && !Wardrobe.owned(i.id)).sort((a, b) => a.unlock.dailies - b.unlock.dailies)[0];
    return { n, it };
  },
  boardHTML() {
    const gs = this.gs();
    if (!this.active(gs)) return `<div class="v4a-empty">${icon('board', 28)}<p>完成新手引导以后，镇上的居民每天早上都会在这里贴出委托。</p></div>`;
    const d = this.ensure(gs), L = d.list, done = L.filter(r => r.done).length, m = this.nextMilestone();
    const ms = m.it ? `<div class="v4b-ms">${icon('hanger', 14)}累计完成 ${m.it.unlock.dailies} 个委托送「${_esc(m.it.name)}」（已完成 ${m.n}）</div>` : `<div class="v4b-ms">${icon('heart', 14)}已完成 ${m.n} 个委托，镇上的大家都很感谢你！</div>`;
    return `<div class="v4b-head"><div><b>${_esc(Clock.dateLabel ? Clock.dateLabel() : '')}的委托</b><small>每天早上 6:00 换新 · 今天完成 ${done}/${L.length}</small></div></div>
      ${ms}<div class="v4b-list">${L.map(r => this.cardHTML(r)).join('')}</div>
      <div class="ql-foot">${icon('info', 14)}钓鱼、拍照的委托做完会自动完成；送鱼的委托在这里点「交付」。</div>`;
  },
  questHTML() {
    if (!this.active()) return '';
    const L = this.list(); if (!L.length) return '';
    return `<div class="section-head">${icon('board', 16)}今日委托 <span class="ql-prog">${L.filter(r => r.done).length}/${L.length}</span></div>
      <div class="v4b-ql">${L.map(r => this.cardHTML(r, true)).join('')}<button class="btn btn-sm v4b-open" onclick="DailiesUI.open()">${icon('board', 14)}打开委托板</button></div>`;
  },
};

/* ---------- panel + town button ---------- */
const DailiesUI = {
  ensurePanel() {
    if (document.getElementById('panel-dailies')) return;
    const ref = document.getElementById('panel-quest'); if (!ref) return;
    const el = document.createElement('div');
    el.id = 'panel-dailies'; el.className = 'panel hidden';
    el.innerHTML = `<div class="panel-header"><h2 class="panel-title">${icon('board', 20)}委托板</h2>
      <button class="panel-close" onclick="UIManager.closePanel()" aria-label="关闭">${icon('close', 20)}</button></div><div class="panel-content"></div>`;
    ref.parentElement.insertBefore(el, ref.nextSibling);
  },
  open() { this.ensurePanel(); const d = Dailies.ensure(); if (d) d.seen = true; Dailies._sync(); UIManager.openPanel('dailies'); },
  render() {
    const pc = UIManager._c('dailies'); if (!pc) return;
    pc.innerHTML = Dailies.boardHTML();
    pc.querySelectorAll('[data-deliver]').forEach(b => b.onclick = () => { if (Dailies.deliver(b.dataset.deliver)) this.render(); });
    pc.querySelectorAll('[data-photo]').forEach(b => b.onclick = () => { if (typeof PhotoMode !== 'undefined' && PhotoMode.can()) { UIManager.closePanel(); PhotoMode.enter(); } else Game.notify?.('回家、去鱼缸、钓鱼或潜水时才能拍照哦', 'info'); });
    pc.querySelectorAll('[data-wear]').forEach(b => b.onclick = () => WardrobeUI.open('hat'));
  },
  buildTownButton() {
    if (document.getElementById('v4d-board-btn')) return;
    const city = document.getElementById('city-view'); if (!city) return;
    const b = document.createElement('button');
    b.id = 'v4d-board-btn'; b.className = 'v4d-board-btn'; b.setAttribute('aria-label', '每日委托板');
    b.innerHTML = `<span class="v4b-ic">${icon('board', 26)}</span><span class="v4b-l">每日委托<b class="v4b-n">—</b></span>`;
    b.addEventListener('click', e => { e.stopPropagation(); this.open(); });
    city.appendChild(b);
    Dailies._sync();
  },
};

/* ---------- wiring ---------- */
(() => {
  if (typeof GameBus === 'undefined' || typeof UIManager === 'undefined') return;
  DailiesUI.ensurePanel(); DailiesUI.buildTownButton();
  const origRefresh = UIManager.refresh;
  UIManager.refresh = function (id, force) {
    if (id !== 'dailies') return origRefresh.call(this, id, force);
    const pc = this._c('dailies'); if (!pc || !Game.state) return;
    const top = pc.scrollTop; DailiesUI.render();
    if (!force) pc.scrollTop = top;
    this._updScrollCue?.(pc);
  };
  // quest log: today's requests (a section at the end of the log)
  if (typeof QuestLog !== 'undefined') {
    const oh = QuestLog.html;
    QuestLog.html = function () {
      const h = oh.apply(this, arguments);
      try { const q = Dailies.questHTML(); if (!q) return h; const i = h.lastIndexOf('<div class="ql-foot">'); return i < 0 ? h + q : h.slice(0, i) + q + h.slice(i); } catch (e) { return h; } // after the chapters + residents (keeps their layout as it was)
    };
  }
  GameBus.on('life:ready', () => { Dailies.ensure(); Dailies._sync(); });
  GameBus.on('day:start', () => {
    const d = Dailies.ensure(); Dailies._sync();
    if (d && d.list.length && Dailies.active()) setTimeout(() => Game.notify?.(`镇上的委托板贴出了 ${d.list.length} 个新委托！`, 'info'), 3400);
  });
  GameBus.on('scene', s => { if (s === 'city') { Dailies.ensure(); Dailies._sync(); } });
  GameBus.on('catch', fish => {
    try {
      const gs = Dailies.gs(); if (!gs || !fish || !Dailies.active(gs)) return;
      const L = Dailies.ensure(gs).list, w = typeof Wardrobe !== 'undefined' ? Wardrobe.w(gs) : null;
      for (const r of L) {
        if (r.done) continue;
        if (r.kind === 'catch' && fish.type === r.type) Dailies.bump(r);
        else if (r.kind === 'zone' && gs.currentZone === r.zone) Dailies.bump(r);
        else if (r.kind === 'wear' && w && w.hat) Dailies.bump(r);
      }
    } catch (e) { console.warn('dailies catch', e); }
  });
  GameBus.on('photo:taken', meta => {
    try {
      if (!Dailies.active()) return;
      for (const r of Dailies.list()) {
        if (r.done || r.kind !== 'photo') continue;
        const P = DAILY_PHOTOS.find(p => p.id === r.photo);
        if (P && P.ok(meta || {})) Dailies.bump(r);
      }
    } catch (e) { console.warn('dailies photo', e); }
  });
  // the board updates when the basket changes (deliver button state)
  setInterval(() => { try { if (UIManager.active === 'dailies' && Game.state) { const pc = UIManager._c('dailies'); const h = Dailies.boardHTML(); if (pc && pc._v4Last !== h) { pc._v4Last = h; const top = pc.scrollTop; DailiesUI.render(); pc.scrollTop = top; } } } catch (e) { /* */ } }, 1500);
})();

/* ---------- debug hooks (tests / console) ---------- */
Dailies.debug = {
  regen(day) { const d = Dailies.st(); if (!d) return null; d.day = 0; if (day) Game.state.clock.day = day; return Dailies.ensure(); },
  set(list) { const d = Dailies.st(); d.day = Dailies.today(); d.list = list; Dailies._sync(); return d; },
};
