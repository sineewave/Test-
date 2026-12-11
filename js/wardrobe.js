'use strict';
// AquaWorld — V4-D 小猫的生活（一）：衣柜换装
/* ==========================================================================
   WARDROBE (衣柜)
   - gs.life: the V4-D save block (wardrobe, festival stamps, dailies, photo counters). Persisted with the
     same SaveSystem wrap pattern as js/events.js; old v3 saves load with defaults (starters owned).
   - WARDROBE_ITEMS: 3 slots — hat (帽子), body (衣服), acc (配饰). Unlocks: starter, bought in the
     shop's 「服饰」 tab, achievements (图鉴 / 巨物 / 远洋), festivals (参加就送节日服), daily requests.
     The 4th wardrobe tab 「潜水装」 is the existing dive look list (js/dive_pals.js DIVE_OUTFITS).
   - Drawing (V4-R): the 4B cat draws every item itself (js/render/cat_wear.js, by item id) into its cached
     bitmaps. Scenes pass `outfit: Wardrobe.look(context, scene)` to Cat.draw — one call per scene.
     No clothes item = the default rainy-night teal cloak (its hood goes down when a hat is worn).
     Context outfits win: ice fishing's knit hat + yellow scarf + navy cloak replace the wardrobe hat /
     accessory; underwater only the hat shows (over the dive look, never with the brass helmet).
   - 毛色 tab (V4-R): 纯白 / 橘色虎斑 / 奶牛 / 三花, stored in gs.player.coat (picked when starting a new game).
   - UI: #panel-wardrobe (big animated preview + item grid), shop tab 「服饰」.
   ========================================================================== */
if (typeof _ICON_BODIES !== 'undefined') {
  const D = ' fill="currentColor" fill-opacity=".2"';
  if (!_ICON_BODIES.hanger) _ICON_BODIES.hanger = `<path d="M12 7.2a2.2 2.2 0 1 1 2.2-2.2c0 1.3-2.2 1.6-2.2 3.4"/><path${D} d="M12 8.4l8.6 6.6a1.4 1.4 0 0 1-.85 2.5H4.25a1.4 1.4 0 0 1-.85-2.5z"/><path d="M12 8.4l8.6 6.6a1.4 1.4 0 0 1-.85 2.5H4.25a1.4 1.4 0 0 1-.85-2.5z"/>`;
  if (!_ICON_BODIES.camera) _ICON_BODIES.camera = `<path${D} d="M3.5 8.6a2 2 0 0 1 2-2h2.2l1.6-2.1h5.4l1.6 2.1h2.2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 8.6a2 2 0 0 1 2-2h2.2l1.6-2.1h5.4l1.6 2.1h2.2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.8" r="3.6"/><path d="M17.6 9.4h.01"/>`;
  if (!_ICON_BODIES.album) _ICON_BODIES.album = `<rect${D} x="3.5" y="4.5" width="17" height="15" rx="2"/><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.8"/><path d="M4 17.5l5-4.5 3.5 3 3-2.5 4.5 4"/>`;
  if (!_ICON_BODIES.board) _ICON_BODIES.board = `<path d="M6 20.5v-4M18 20.5v-4"/><rect${D} x="3" y="4" width="18" height="12.5" rx="1.6"/><rect x="3" y="4" width="18" height="12.5" rx="1.6"/><path d="M6.5 8h5M6.5 11h4M14 7.5h3.5v5H14z"/>`;
  if (!_ICON_BODIES.download) _ICON_BODIES.download = `<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path${D} d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/><path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>`;
  if (typeof ICONS !== 'undefined') for (const k of ['hanger', 'camera', 'album', 'board', 'download']) if (!ICONS[k]) { try { ICONS[k] = icon(k, 24); } catch (e) { /* */ } }
}

/* ---------- the V4-D save block ---------- */
const V4Life = {
  ensure(gs = typeof Game !== 'undefined' ? Game.state : null) {
    if (!gs) return null;
    const L = gs.life && typeof gs.life === 'object' && !Array.isArray(gs.life) ? gs.life : (gs.life = {});
    L.v = 1;
    const w = L.wardrobe && typeof L.wardrobe === 'object' ? L.wardrobe : (L.wardrobe = {});
    if (!w.owned || typeof w.owned !== 'object') w.owned = {};
    if (!w.seen || typeof w.seen !== 'object') w.seen = {};
    for (const it of WARDROBE_ITEMS) if (it.unlock.starter && !w.owned[it.id]) { w.owned[it.id] = 1; w.seen[it.id] = 1; }
    for (const s of ['hat', 'body', 'acc']) { const it = WARDROBE_BY_ID[w[s]]; if (!it || it.slot !== s || !w.owned[it.id]) w[s] = null; }
    if (!L.fest || typeof L.fest !== 'object') L.fest = {};
    if (!L.stats || typeof L.stats !== 'object') L.stats = {};
    for (const k of ['photos', 'dailies', 'divePhotos']) L.stats[k] = Math.max(0, Math.floor(Number(L.stats[k]) || 0));
    if (!L.dailies || typeof L.dailies !== 'object') L.dailies = { day: 0, list: [] };
    if (!Array.isArray(L.dailies.list)) L.dailies.list = [];
    return L;
  },
};
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.life) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.life = JSON.parse(JSON.stringify(gs.life)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V4-D life save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const life = data && data.life && typeof data.life === 'object' && !Array.isArray(data.life) ? data.life : null;
    const d = origMigrate.call(this, data);
    Game._v4dPending = life;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._v4dPending; this._v4dPending = null;
    if (gs) { if (pend) gs.life = pend; V4Life.ensure(gs); }
    try { GameBus.emit('life:ready'); } catch (e) { /* */ }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v4dPending = null; return origNew.apply(this, arguments); };
})();

/* ---------- items ----------
   draw(ctx, lx, t, o): head space (hat / acc) — origin at the head centre, +x toward the face side.
   Head: top y ≈ -16, sides x ≈ -18 / 20, chin y ≈ 14; ears at (-9,-11.5) / (11,-11.5) point up to y ≈ -23.
   Clothes: { main, dark, trim, pat } painted by Wardrobe._paintBody inside the body's clip. */
const WARDROBE_SLOTS = [
  { id: 'hat', name: '帽子', icon: 'star' },
  { id: 'body', name: '衣服', icon: 'hanger' },
  { id: 'acc', name: '配饰', icon: 'sparkle' },
  { id: 'dive', name: '潜水装', icon: 'wave' },
  { id: 'coat', name: '毛色', icon: 'palette' }, // V4-R
];
const WARDROBE_ITEMS = [
  /* hats */
  { id: 'straw', slot: 'hat', name: '外公的草帽', desc: '有点旧的大草帽，帽檐上还有海盐的味道。', unlock: { starter: true }, ears: true },
  { id: 'bucket', slot: 'hat', name: '渔夫帽', desc: '橄榄绿的渔夫帽，钓鱼服的一部分。', unlock: { price: 260 }, ears: true },
  { id: 'captain', slot: 'hat', name: '船长帽', desc: '白顶金锚的船长帽。赢下巨物战的猫才配戴！', unlock: { boss: 1 } },
  { id: 'sakura', slot: 'hat', name: '樱花发饰', desc: '两朵樱花别在耳边，春天的味道。', unlock: { fest: 'sakura' } },
  { id: 'matsuri', slot: 'hat', name: '祭典头巾', desc: '红白相间的夏日祭头巾，系个结！', unlock: { fest: 'matsuri' } },
  { id: 'beret', slot: 'hat', name: '枫叶贝雷帽', desc: '酒红色贝雷帽，别着一片枫叶。', unlock: { fest: 'croaker' } },
  { id: 'knit', slot: 'hat', name: '雪花毛线帽', desc: '蓝白毛线帽，顶上一颗大绒球。', unlock: { fest: 'icefest' }, ears: true },
  { id: 'bandana', slot: 'hat', name: '海盗头巾', desc: '红底白点的头巾，帮镇上跑腿的勋章。', unlock: { dailies: 3 } },
  { id: 'crown', slot: 'hat', name: '小皇冠', desc: '图鉴收录 30 种鱼的小馆长专属。', unlock: { species: 30 } },
  { id: 'souhat', slot: 'hat', name: '黄雨帽·小鱼挂饰', desc: '老水手的黄油布雨帽，帽檐上挂着一条小黄铜鱼。', unlock: { price: 320 }, ears: true }, // V4-R
  /* clothes */
  { id: 'vest', slot: 'body', name: '钓鱼背心', desc: '口袋很多的卡其色钓鱼背心。', unlock: { price: 380 }, look: { main: '#c8b07a', dark: '#9a8352', trim: '#6e5a34', pat: 'vest' } },
  { id: 'sailor', slot: 'body', name: '水手服', desc: '白色水手服，海军蓝领子和红领巾。', unlock: { price: 520 }, look: { main: '#f6f8fb', dark: '#cfd8e4', trim: '#2c4a7a', pat: 'sailor' } },
  { id: 'coat', slot: 'body', name: '船长外套', desc: '深蓝双排扣外套，远洋水手的荣誉。', unlock: { sea: 10 }, look: { main: '#2f4f86', dark: '#1f3560', trim: '#ffd45a', pat: 'coat' } },
  { id: 'kimono', slot: 'body', name: '樱花春衫', desc: '粉色春衫，落满了樱花瓣。', unlock: { fest: 'sakura' }, look: { main: '#ffc6d6', dark: '#e99ab2', trim: '#d9577e', pat: 'sakura' } },
  { id: 'yukata', slot: 'body', name: '金鱼浴衣', desc: '藏青浴衣上游着小金鱼，配红色腰带。', unlock: { fest: 'matsuri' }, look: { main: '#2e3f6e', dark: '#1f2b4e', trim: '#e0483c', pat: 'yukata' } },
  { id: 'sweater', slot: 'body', name: '秋叶毛衣', desc: '暖橙色毛衣，织着一片大叶子。', unlock: { fest: 'croaker' }, look: { main: '#e9944a', dark: '#bf6f2c', trim: '#fff1d6', pat: 'knit' } },
  { id: 'puffer', slot: 'body', name: '冬日棉袄', desc: '红色小棉袄，领口一圈白绒毛。', unlock: { fest: 'icefest' }, look: { main: '#e0483c', dark: '#a8302a', trim: '#fff7ee', pat: 'puffer' } },
  { id: 'raincoat', slot: 'body', name: '小黄雨衣', desc: '亮黄色雨衣，下雨天也要出门帮忙。', unlock: { dailies: 7 }, look: { main: '#ffd23f', dark: '#d9a91a', trim: '#5b8fd8', pat: 'rain' } },
  /* accessories */
  { id: 'bell', slot: 'acc', name: '铃铛项圈', desc: '叮铃叮铃，走到哪里都听得见。', unlock: { starter: true } },
  { id: 'bowtie', slot: 'acc', name: '红领结', desc: '正式场合必备的小领结。', unlock: { price: 150 } },
  { id: 'glasses', slot: 'acc', name: '圆框眼镜', desc: '像外公一样认真看鱼。图鉴收录 15 种鱼解锁。', unlock: { species: 15 } },
  { id: 'shades', slot: 'acc', name: '星星墨镜', desc: '星星形状的粉框墨镜，海边最酷的猫。', unlock: { price: 300 } },
  { id: 'scarf', slot: 'acc', name: '条纹围巾', desc: '青白条纹围巾，镇上居民一起织的。', unlock: { dailies: 12 } },
  { id: 'shells', slot: 'acc', name: '贝壳项链', desc: '潜水时拍下 5 张照片后，大海送你的项链。', unlock: { divePhotos: 5 } },
];
const WARDROBE_BY_ID = Object.fromEntries(WARDROBE_ITEMS.map(i => [i.id, i]));

/* ---------- drawing ---------- */
// V4-R: the old head-space art (WardrobeArt) was drawn for the phase-5 cat; js/render/cat_wear.js redraws every item for the 4B cat.
const WardrobeArt = {};

/* ---------- wardrobe logic ---------- */
const Wardrobe = {
  gs() { return typeof Game !== 'undefined' ? Game.state : null; },
  w(gs = this.gs()) { const L = V4Life.ensure(gs); return L ? L.wardrobe : null; },
  item(id) { return WARDROBE_BY_ID[id] || null; },
  owned(id, gs = this.gs()) { const w = this.w(gs); return !!(w && w.owned[id]); },
  /** Equipped look for a scene: { hat, body, acc } (items) or null. ctxName: home | fishing | troll | dive | preview */
  look(ctxName = 'home', scene = null) {
    const w = this.w(); if (!w) return null;
    let hat = this.item(w.hat), body = this.item(w.body), acc = this.item(w.acc);
    if (ctxName === 'dive') { body = null; acc = null; }
    const ice = ctxName === 'fishing' && scene && typeof IceFish !== 'undefined' && IceFish.on && IceFish.on(scene);
    if (ice) { hat = this.item('knit'); acc = null; } // ice fishing: knit hat + yellow scarf (+ navy cloak) win — V4-R: drawn by the cat
    if (!hat && !body && !acc && !ice) return null;
    return { hat, body: body ? body.look : null, bodyItem: body, acc, ice: !!ice };
  },
  /** A look holding just these items (previews). */
  lookOf(ids) {
    const o = { hat: null, body: null, bodyItem: null, acc: null };
    for (const id of ids || []) { const it = this.item(id); if (!it) continue; if (it.slot === 'body') { o.body = it.look; o.bodyItem = it; } else o[it.slot] = it; }
    return o;
  },
  equip(id, gs = this.gs()) {
    const w = this.w(gs), it = this.item(id); if (!w || !it) return false;
    if (!w.owned[id]) { Game.notify?.(`还没有「${it.name}」：${this.hint(it)}`, 'info'); return false; }
    w[it.slot] = w[it.slot] === id ? null : id;
    w.seen[id] = 1;
    AudioManager.sfxButton?.();
    Game._requestAutosave?.();
    GameBus.emit('wardrobe:equip', it.slot, w[it.slot]);
    return true;
  },
  unequip(slot) { const w = this.w(); if (!w || !w[slot]) return; w[slot] = null; Game._requestAutosave?.(); GameBus.emit('wardrobe:equip', slot, null); },
  /** Give an item (rewards / unlocks). Returns true when new. */
  grant(id, why, quiet) {
    const gs = this.gs(), w = this.w(gs), it = this.item(id); if (!w || !it || w.owned[id]) return false;
    w.owned[id] = (typeof Clock !== 'undefined' && Clock.state) ? Clock.state().day || 1 : 1;
    if (!quiet) {
      Game.notify?.(`衣柜新衣服：「${it.name}」！${why ? '（' + why + '）' : ''}`, 'achievement');
      AudioManager.sfxAchievement?.();
    }
    this._badge(); Game._requestAutosave?.();
    if (UIManager.active === 'wardrobe') UIManager.refresh('wardrobe');
    GameBus.emit('wardrobe:new', id);
    return true;
  },
  buy(id) {
    const gs = this.gs(), it = this.item(id); if (!gs || !it || !it.unlock.price) return false;
    if (this.owned(id)) { Game.notify?.('已经有啦', 'info'); return false; }
    if (gs.coins < it.unlock.price) { Game.notify?.('金币不足', 'warning'); return false; }
    gs.coins -= it.unlock.price;
    AudioManager.sfxCoin?.();
    this.grant(id, '去家里的衣柜换上吧');
    UIManager.updateHUD?.();
    if (Game.scene === 'shop') UIManager._renderShop?.(gs);
    return true;
  },
  hint(it) {
    const u = it.unlock || {};
    if (u.starter) return '一开始就有';
    if (u.price) return `商场「服饰」${u.price} 金币`;
    if (u.boss) return '赢下一场巨物战';
    if (u.sea) return `在远洋钓到 ${u.sea} 条鱼`;
    if (u.species) return `图鉴收录 ${u.species} 种鱼`;
    if (u.dailies) return `完成 ${u.dailies} 个每日委托`;
    if (u.divePhotos) return `潜水时拍 ${u.divePhotos} 张照片`;
    if (u.fest) return `参加${(typeof EVG_FESTIVALS !== 'undefined' && EVG_FESTIVALS[u.fest]?.name) || '节日'}`;
    return '';
  },
  progress(it, gs = this.gs()) {
    const u = it.unlock || {}, L = V4Life.ensure(gs); if (!gs || !L) return null;
    const c = (cur, max) => [Math.min(cur, max), max];
    if (u.species) return c(Object.keys(gs.collection || {}).filter(k => FISH_TYPES[k]).length, u.species);
    if (u.dailies) return c(L.stats.dailies, u.dailies);
    if (u.divePhotos) return c(L.stats.divePhotos, u.divePhotos);
    if (u.sea) return c(gs.stats?.v3sea || 0, u.sea);
    if (u.boss) return c(typeof V3HAch !== 'undefined' ? V3HAch.bosses(gs) : (gs.stats?.v3boss || 0), u.boss);
    return null;
  },
  /** Play-earned unlocks (slow tick + events). */
  check(quiet) {
    const gs = this.gs(), L = V4Life.ensure(gs); if (!gs || !L) return [];
    const got = [];
    for (const it of WARDROBE_ITEMS) {
      if (L.wardrobe.owned[it.id]) continue;
      const u = it.unlock; let ok = false, why = '';
      if (u.fest) { ok = !!L.fest[u.fest]; why = '节日纪念'; }
      else if (u.price || u.starter) ok = false;
      else { const p = this.progress(it, gs); ok = !!p && p[0] >= p[1]; why = this.hint(it); }
      if (ok && this.grant(it.id, why, quiet)) got.push(it.id);
    }
    return got;
  },
  newCount() { const w = this.w(); if (!w) return 0; return Object.keys(w.owned).filter(id => WARDROBE_BY_ID[id] && !w.seen[id]).length; },
  _badge() { try { const b = document.querySelector('#v4d-dock [data-a="wardrobe"] .v4d-dot'); if (b) b.classList.toggle('on', this.newCount() > 0); } catch (e) { /* */ } },
  /** V4-R: 团子's coat (纯白 / 橘色虎斑 / 奶牛 / 三花) lives in gs.player.coat. */
  coat(gs = this.gs()) { const c = gs && gs.player && gs.player.coat; return typeof Cat !== 'undefined' && Cat.COATS[c] ? c : 'white'; },
  setCoat(id, gs = this.gs()) {
    if (!gs || typeof Cat === 'undefined' || !Cat.COATS[id]) return false;
    if (!gs.player || typeof gs.player !== 'object') gs.player = { name: '团子' };
    gs.player.coat = id; AudioManager.sfxButton?.(); Game._requestAutosave?.(); GameBus.emit('cat:coat', id);
    return true;
  },
};
WardrobeArt.Wardrobe = Wardrobe;

/* ---------- unlock wiring ---------- */
(() => {
  if (typeof GameBus === 'undefined') return;
  const stampFest = ev => {
    const gs = Wardrobe.gs(), L = V4Life.ensure(gs); if (!L || !ev || !ev.id) return;
    if (!L.fest[ev.id]) L.fest[ev.id] = (typeof Clock !== 'undefined' && Clock.state) ? Clock.state().day || 1 : 1;
    setTimeout(() => Wardrobe.check(), 900);
  };
  GameBus.on('festival:join', stampFest);
  GameBus.on('festival:done', stampFest);
  GameBus.on('boss:win', () => setTimeout(() => Wardrobe.check(), 1200));
  GameBus.on('dive:photo', () => { const L = V4Life.ensure(); if (L) { L.stats.divePhotos++; setTimeout(() => Wardrobe.check(), 600); } });
  GameBus.on('life:ready', () => { Wardrobe.check(true); Wardrobe._badge(); });
  setInterval(() => { try { if (Game.state && !Game._sleeping && Game.state.story && Game.state.story.done) Wardrobe.check(); } catch (e) { /* */ } }, 4000);
})();

/* ---------- panel #panel-wardrobe ---------- */
const WardrobeUI = {
  tab: 'hat',
  ensurePanel() {
    if (document.getElementById('panel-wardrobe')) return;
    const ref = document.getElementById('panel-quest'); if (!ref) return;
    const el = document.createElement('div');
    el.id = 'panel-wardrobe'; el.className = 'panel hidden';
    el.innerHTML = `<div class="panel-header"><h2 class="panel-title">${icon('hanger', 20)}衣柜</h2>
      <button class="panel-close" onclick="UIManager.closePanel()" aria-label="关闭">${icon('close', 20)}</button></div><div class="panel-content"></div>`;
    ref.parentElement.insertBefore(el, ref.nextSibling);
  },
  open(tab) { this.ensurePanel(); if (tab) this.tab = tab; UIManager.openPanel('wardrobe'); },
  setTab(t) { this.tab = t; UIManager.refresh('wardrobe'); },
  html(gs) {
    const w = Wardrobe.w(gs), tabs = WARDROBE_SLOTS.map(s => `<button class="v4w-tab${this.tab === s.id ? ' on' : ''}" role="tab" aria-selected="${this.tab === s.id}" data-tab="${s.id}">${icon(s.icon, 16)}<span>${s.name}</span></button>`).join('');
    const worn = ['hat', 'body', 'acc'].map(s => { const it = Wardrobe.item(w[s]); return `<span class="v4w-chip${it ? '' : ' empty'}">${_esc(WARDROBE_SLOTS.find(x => x.id === s).name)}：${it ? _esc(it.name) : '无'}${it ? `<button class="v4w-x" data-off="${s}" aria-label="卸下${_esc(it.name)}">${icon('close', 12)}</button>` : ''}</span>`; }).join('');
    let cards = '';
    if (this.tab === 'coat') { // V4-R: 毛色
      const cur = Wardrobe.coat(gs);
      cards = (typeof Cat !== 'undefined' ? Cat.COAT_IDS : []).map(id => `<button class="v4w-card${cur === id ? ' on' : ''}" data-coat="${id}"><canvas width="112" height="84" data-coat-cv="${id}"></canvas>
          <b>${_esc(Cat.COATS[id].name)}</b><small>${cur === id ? '现在的毛色' : '点一下换成这个毛色'}</small></button>`).join('');
    } else if (this.tab === 'dive') {
      const L = typeof diveLook === 'function' ? diveLook(gs) : null;
      cards = (typeof DIVE_OUTFITS !== 'undefined' ? DIVE_OUTFITS : []).map(o => {
        const own = diveOutfitOwned(gs, o), on = L && L.outfit === o.id;
        return `<button class="v4w-card${on ? ' on' : ''}${own ? '' : ' locked'}" data-dive="${o.id}"><canvas width="112" height="84" data-dive-cv="${o.id}"></canvas>
          <b>${_esc(o.name)}</b><small>${own ? (on ? '潜水时穿着' : _esc(o.desc)) : `${icon('lock', 12)}${_esc(diveOutfitHint(o))} · ${diveOutfitProgress(gs, o)}`}</small></button>`;
      }).join('');
    } else {
      cards = WARDROBE_ITEMS.filter(it => it.slot === this.tab).map(it => {
        const own = !!w.owned[it.id], on = w[it.slot] === it.id, isNew = own && !w.seen[it.id];
        const p = !own ? Wardrobe.progress(it, gs) : null;
        const sub = own ? (on ? '穿着中 · 再点一下卸下' : _esc(it.desc)) : `${icon('lock', 12)}${_esc(Wardrobe.hint(it))}${p ? ` · ${Math.floor(p[0])}/${p[1]}` : ''}`;
        return `<button class="v4w-card${on ? ' on' : ''}${own ? '' : ' locked'}" data-id="${it.id}">${isNew ? '<i class="v4w-new">新</i>' : ''}<canvas width="112" height="84" data-cv="${it.id}"></canvas>
          <b>${_esc(it.name)}</b><small>${sub}</small></button>`;
      }).join('');
    }
    const ownedN = WARDROBE_ITEMS.filter(it => w.owned[it.id]).length;
    return `<div class="v4w-top"><canvas class="v4w-stage" width="200" height="170" aria-label="小猫试衣镜"></canvas>
        <div class="v4w-side"><div class="v4w-count">${icon('hanger', 16)}收集 ${ownedN}/${WARDROBE_ITEMS.length}</div>${worn}
        <div class="v4w-tip">在家、钓鱼、拖钓和潜水时都会穿着哦。不穿衣服时披着雨夜蓝斗篷；冰钓时会换上毛线帽和围巾。</div></div></div>
      <div class="v4w-tabs" role="tablist" aria-label="衣柜分类">${tabs}</div>
      <div class="v4w-grid">${cards}</div>`;
  },
  render(gs) {
    const pc = UIManager._c('wardrobe'); if (!pc || !gs) return;
    pc.innerHTML = this.html(gs);
    pc.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.setTab(b.dataset.tab));
    pc.querySelectorAll('[data-off]').forEach(b => b.onclick = e => { e.stopPropagation(); Wardrobe.unequip(b.dataset.off); this.render(gs); });
    pc.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { if (Wardrobe.equip(b.dataset.id)) this.render(gs); });
    pc.querySelectorAll('[data-coat]').forEach(b => b.onclick = () => { if (Wardrobe.setCoat(b.dataset.coat, gs)) this.render(gs); }); // V4-R
    pc.querySelectorAll('[data-dive]').forEach(b => b.onclick = () => {
      const o = diveOutfit(b.dataset.dive);
      if (!diveOutfitOwned(gs, o)) { Game.notify(`还没解锁：${diveOutfitHint(o)}`, 'info'); return; }
      diveLook(gs).outfit = o.id; AudioManager.sfxButton?.(); Game._requestAutosave?.(); this.render(gs);
    });
    // static previews
    const w = Wardrobe.w(gs);
    pc.querySelectorAll('canvas[data-cv]').forEach(cv => {
      const it = Wardrobe.item(cv.dataset.cv), x = this._ctx(cv, 112, 84);
      const ids = [it.id]; if (it.slot !== 'body' && w.body) ids.push(w.body);
      try { Cat.draw(x, 56, it.slot === 'body' ? 80 : 128, { pose: 'idle', t: 1.3, scale: it.slot === 'body' ? 1.2 : 1.75, facing: 1, outfit: Wardrobe.lookOf(ids), noLantern: it.slot !== 'body', lantern: false, tint: w.owned[it.id] ? null : 'rgba(10,28,44,0.55)' }); } catch (e) { /* */ } // V4-R
    });
    pc.querySelectorAll('canvas[data-coat-cv]').forEach(cv => { const x = this._ctx(cv, 112, 84); try { Cat.draw(x, 60, 80, { pose: 'idle', t: 1.3, scale: 1.2, facing: 1, coat: cv.dataset.coatCv, outfit: Wardrobe.look('preview'), lantern: false }); } catch (e) { /* */ } }); // V4-R
    pc.querySelectorAll('canvas[data-dive-cv]').forEach(cv => {
      const o = diveOutfit(cv.dataset.diveCv), x = this._ctx(cv, 112, 84);
      try { Cat.draw(x, 56, 44, { pose: 'swim', t: 1.2, scale: 0.86, facing: 1, paddle: 0.4, phase: 2, gear: o.look, outfit: Wardrobe.look('dive'), lite: true, tint: diveOutfitOwned(gs, o) ? null : 'rgba(10,28,44,0.55)' }); } catch (e) { /* */ }
    });
    // mark everything in this tab as seen
    if (this.tab !== 'dive') { for (const it of WARDROBE_ITEMS) if (it.slot === this.tab && w.owned[it.id]) w.seen[it.id] = 1; Wardrobe._badge(); }
    this._stage(pc.querySelector('.v4w-stage'));
  },
  _ctx(cv, W, H) { const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); return x; },
  _stage(cv) {
    if (!cv) return;
    const W = 200, H = 170, x = this._ctx(cv, W, H);
    const draw = () => {
      if (!cv.isConnected) return;
      const t = performance.now() / 1000;
      x.clearRect(0, 0, W, H);
      const g = x.createRadialGradient(W / 2, H * 0.62, 6, W / 2, H * 0.62, W * 0.62); g.addColorStop(0, 'rgba(255,227,163,0.30)'); g.addColorStop(1, 'rgba(255,227,163,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(168,224,227,0.10)'; x.beginPath(); x.ellipse(W / 2, H - 16, 66, 10, 0, 0, Math.PI * 2); x.fill();
      const ph = (t % 9);
      const pose = ph < 6.5 ? 'idle' : ph < 7.6 ? 'hop' : 'idle';
      try { Cat.draw(x, W / 2 + 4, H - 14, { pose, mood: pose === 'hop' ? 'happy' : 'neutral', t, scale: 2.2, facing: 1, outfit: Wardrobe.look('preview') }); } catch (e) { /* */ } // V4-R
      requestAnimationFrame(draw);
    };
    draw();
  },
};
(() => {
  if (typeof UIManager === 'undefined') return;
  WardrobeUI.ensurePanel();
  const origRefresh = UIManager.refresh;
  UIManager.refresh = function (id, force) {
    if (id !== 'wardrobe') return origRefresh.call(this, id, force);
    const gs = Game.state, pc = this._c('wardrobe'); if (!gs || !pc) return;
    const top = pc.scrollTop;
    WardrobeUI.render(gs);
    if (!force) pc.scrollTop = top;
    this._updScrollCue?.(pc);
  };

  // Shop: a 「服饰」 tab (章鱼店长 sells the buyable pieces)
  if (typeof SHOP_TABS !== 'undefined' && !SHOP_TABS.some(t => t.id === 'v4wear')) SHOP_TABS.splice(SHOP_TABS.findIndex(t => t.pearl) >= 0 ? SHOP_TABS.findIndex(t => t.pearl) : SHOP_TABS.length, 0, { id: 'v4wear', name: '服饰', icon: 'hanger', items: [] });
  const origShop = UIManager._renderShop;
  UIManager._renderShop = function (gs) {
    const r = origShop.apply(this, arguments);
    try {
      if (this._shopTab !== 'v4wear' || !gs) return r;
      const shelves = document.getElementById('shop-shelves'); if (!shelves) return r;
      const items = WARDROBE_ITEMS.filter(it => it.unlock.price);
      const top = shelves.scrollTop;
      shelves.innerHTML = `<div class="v4w-shop-note">${icon('hanger', 16)}买下的衣服会放进家里的衣柜（家 → 衣柜）。节日、成就和每日委托还能拿到限定款！</div><div class="shelf-grid">${items.map(it => {
        const own = Wardrobe.owned(it.id, gs), can = gs.coins >= it.unlock.price;
        return `<div class="shelf-item${own ? ' shelf-full shelf-owned' : ''}">
          ${own ? `<span class="shelf-badge dim">已拥有</span>` : ''}
          <div class="shelf-item-icon v4w-shop-cv"><canvas width="84" height="64" data-wear="${it.id}"></canvas></div>
          <div class="shelf-item-name">${_esc(it.name)}</div>
          <div class="shelf-item-price">${_coin(it.unlock.price, 16)}</div>
          <div class="shelf-item-desc">${_esc(it.desc)}</div>
          <button class="btn btn-sm ${own || !can ? 'disabled' : 'btn-primary'}" ${own || !can ? 'disabled' : ''} onclick="Wardrobe.buy('${it.id}')">${own ? '已拥有' : can ? '购买' : '金币不足'}</button></div>`;
      }).join('')}</div>`;
      shelves.querySelectorAll('canvas[data-wear]').forEach(cv => {
        const it = Wardrobe.item(cv.dataset.wear), x = WardrobeUI._ctx(cv, 84, 64);
        try { Cat.draw(x, 42, it.slot === 'body' ? 62 : 98, { pose: 'idle', t: 1.3, scale: it.slot === 'body' ? 0.95 : 1.35, facing: 1, outfit: Wardrobe.lookOf([it.id]), noLantern: it.slot !== 'body', lantern: false }); } catch (e) { /* */ } // V4-R
      });
      shelves.scrollTop = top;
    } catch (e) { console.warn('V4-D shop', e); }
    return r;
  };
})();
