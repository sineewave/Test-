'use strict';
// AquaWorld — V4-D 小猫的生活（一）：衣柜换装
/* ==========================================================================
   WARDROBE (衣柜)
   - gs.life: the V4-D save block (wardrobe, festival stamps, dailies, photo counters). Persisted with the
     same SaveSystem wrap pattern as js/events.js; old v3 saves load with defaults (starters owned).
   - WARDROBE_ITEMS: 3 slots — hat (帽子), body (衣服), acc (配饰). Unlocks: starter, bought in the
     shop's 「服饰」 tab, achievements (图鉴 / 巨物 / 远洋), festivals (参加就送节日服), daily requests.
     The 4th wardrobe tab 「潜水装」 is the existing dive look list (js/dive_pals.js DIVE_OUTFITS).
   - Drawing: Cat.HOOKS.head / Cat.HOOKS.body (js/render/cat.js, lines marked V4-D). Scenes pass
     `outfit: Wardrobe.look(context, scene)` to Cat.draw — one call per scene (lines marked V4-D).
     Context outfits win: ice fishing's knit hat + scarf replace the wardrobe hat / accessory;
     underwater only the hat shows (over the dive look, never with the brass helmet).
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

/* ---------- drawing (head space) ---------- */
const WardrobeArt = {
  rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); },
  ears(ctx, o) { // ears poking out through the hat (same params as Cat's head())
    const E = typeof Cat !== 'undefined' && Cat._ear; if (!E) return;
    const lx = o.look || 0, droop = o.earDroop || 0;
    E(ctx, -9 + lx * 0.3, -11.5, -1, -0.32 + (o.earL || 0), droop);
    E(ctx, 11 + lx * 0.3, -11.5, 1, 0.32 + (o.earR || 0), droop);
  },
  flower(ctx, x, y, r, col, core) {
    ctx.fillStyle = col;
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, r * 0.36, a, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x, y, r * 0.25, 0, Math.PI * 2); ctx.fill();
  },
  star(ctx, x, y, r, rot = 0) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.48 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath();
  },
  hat: {
    straw(ctx, k, t, o, A) {
      ctx.fillStyle = '#f3d68e'; ctx.strokeStyle = '#b38c48'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-13 + k, -13); ctx.bezierCurveTo(-13 + k, -28, 15 + k, -28, 15 + k, -13); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(160,120,60,0.45)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); for (const yy of [-18, -22]) { ctx.moveTo(-12 + k, yy); ctx.quadraticCurveTo(1 + k, yy - 2, 14 + k, yy); } ctx.stroke();
      A.ears(ctx, o);
      ctx.fillStyle = '#e0614f'; ctx.beginPath(); ctx.moveTo(-13 + k, -13); ctx.lineTo(15 + k, -13); ctx.lineTo(15 + k, -16.5); ctx.bezierCurveTo(5 + k, -18, -3 + k, -18, -13 + k, -16.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f6dc98'; ctx.strokeStyle = '#b38c48'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(1 + k, -12.5, 26, 5.2, -0.03, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(160,120,60,0.4)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(1 + k, -12.5, 20, 3.4, -0.03, 0, Math.PI * 2); ctx.stroke();
    },
    bucket(ctx, k, t, o, A) {
      ctx.fillStyle = '#8fa36a'; ctx.strokeStyle = '#5d6e40'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-12 + k, -12); ctx.lineTo(-10 + k, -24); ctx.quadraticCurveTo(1 + k, -28, 12 + k, -24); ctx.lineTo(14 + k, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      A.ears(ctx, o);
      ctx.fillStyle = '#7c8f58'; ctx.beginPath(); ctx.moveTo(-19 + k, -8); ctx.quadraticCurveTo(1 + k, -16, 21 + k, -8); ctx.lineTo(18 + k, -13.5); ctx.quadraticCurveTo(1 + k, -18.5, -16 + k, -13.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#c8b07a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12 + k, -15.5); ctx.quadraticCurveTo(1 + k, -18.8, 14 + k, -15.5); ctx.stroke();
      // a lure pinned on the side
      ctx.fillStyle = '#ff8a6b'; ctx.beginPath(); ctx.ellipse(9 + k, -20, 2.6, 1.4, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#666'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(11.5 + k, -18.6, 1.2, 0, Math.PI * 1.4); ctx.stroke();
    },
    captain(ctx, k) {
      ctx.save(); ctx.translate(1 + k, -15); ctx.rotate(-0.06);
      ctx.fillStyle = '#fbfbf7'; ctx.strokeStyle = '#8a8f9a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, -9, 15, 5.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#26365c'; ctx.beginPath(); ctx.moveTo(-11.5, -8.5); ctx.lineTo(11.5, -8.5); ctx.lineTo(10.5, 0); ctx.lineTo(-10.5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbfbf7'; ctx.beginPath(); ctx.ellipse(0, -9.5, 13.5, 4.2, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1f2a'; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.quadraticCurveTo(8, 4.5, 16, 1); ctx.lineTo(11, -1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffd45a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-10.5, -1.2); ctx.lineTo(10.5, -1.2); ctx.stroke();
      // gold anchor
      ctx.strokeStyle = '#ffd45a'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(1, -7.2); ctx.lineTo(1, -2.6); ctx.moveTo(-1, -6); ctx.lineTo(3, -6); ctx.moveTo(-1.6, -3.8); ctx.quadraticCurveTo(1, -1.4, 3.6, -3.8); ctx.stroke();
      ctx.restore();
    },
    sakura(ctx, k, t, o, A) {
      ctx.fillStyle = '#7fb069'; ctx.beginPath(); ctx.ellipse(6.5 + k, -15.8, 3.2, 1.4, -0.5, 0, Math.PI * 2); ctx.fill();
      A.flower(ctx, 12 + k, -14, 4.4, '#ffb3c9', '#ffe08a');
      A.flower(ctx, 6 + k, -18.5, 3.4, '#ffd0de', '#ffe08a');
      const p = (t * 0.6) % 1; ctx.globalAlpha = 1 - p; ctx.fillStyle = '#ffc6d6';
      ctx.beginPath(); ctx.ellipse(16 + k + p * 6, -10 + p * 18, 1.6, 1, p * 6, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    },
    matsuri(ctx, k, t) {
      ctx.save(); ctx.beginPath(); ctx.ellipse(1 + k * 0.4, -1, 21.5, 16.8, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#fbf7f2'; ctx.fillRect(-24, -13.5, 48, 6.2);
      ctx.fillStyle = '#e0483c'; for (let x = -22; x < 24; x += 7) { ctx.beginPath(); ctx.moveTo(x, -13.5); ctx.lineTo(x + 3.5, -13.5); ctx.lineTo(x + 1, -7.3); ctx.lineTo(x - 2.5, -7.3); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = 'rgba(150,60,50,0.6)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-18.5, -12.5); ctx.quadraticCurveTo(1, -15, 20.5, -12.5); ctx.stroke();
      const fl = Math.sin(t * 3) * 1.5;
      ctx.fillStyle = '#e0483c'; ctx.strokeStyle = '#a8302a'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(-19, -10.5, 3, 2.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20, -9.5); ctx.quadraticCurveTo(-25, -5 + fl, -26 + fl, 0); ctx.lineTo(-23.5 + fl, 0.6); ctx.quadraticCurveTo(-22, -5, -19, -9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20.5, -11.5); ctx.quadraticCurveTo(-26, -13 - fl, -29, -9 - fl); ctx.lineTo(-27.5, -7.5 - fl); ctx.quadraticCurveTo(-25, -10.5, -20, -10.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    },
    beret(ctx, k) {
      ctx.save(); ctx.translate(2 + k, -16.5); ctx.rotate(0.22);
      ctx.fillStyle = '#9b2f45'; ctx.strokeStyle = '#621a2a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, -1, 16, 6.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.ellipse(-4, -3.5, 8, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#621a2a'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(1, -7); ctx.lineTo(2.4, -10.5); ctx.stroke();
      // maple leaf pin
      ctx.fillStyle = '#ff9a3c'; WardrobeArt.star(ctx, 9.5, 1.2, 4, 0.2); ctx.fill();
      ctx.strokeStyle = '#c0601a'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(9.5, 1.2); ctx.lineTo(10.5, 5.5); ctx.stroke();
      ctx.restore();
    },
    knit(ctx, k, t, o, A) {
      ctx.fillStyle = '#5b8fd8'; ctx.strokeStyle = '#34609e'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-15.5 + k, -9); ctx.bezierCurveTo(-15 + k, -25, 17 + k, -25, 17.5 + k, -9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#34609e'; ctx.lineWidth = 0.8; ctx.beginPath(); for (const rx of [-9, -3, 3, 9]) { ctx.moveTo(rx + k, -10); ctx.quadraticCurveTo(rx + 1 + k, -16, rx + 0.5 + k, -21); } ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); // snowflake
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(1 + k + Math.cos(a) * 3.2, -17 + Math.sin(a) * 3.2); ctx.lineTo(1 + k - Math.cos(a) * 3.2, -17 - Math.sin(a) * 3.2); }
      ctx.stroke();
      A.ears(ctx, o);
      ctx.fillStyle = '#f4f7fb'; ctx.strokeStyle = 'rgba(80,110,160,0.6)'; ctx.lineWidth = 1;
      A.rr(ctx, -17 + k, -11.5, 36, 6, 3); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(1 + k, -25.5, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    },
    bandana(ctx, k, t) {
      ctx.fillStyle = '#d83a3a'; ctx.strokeStyle = '#9a2424'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-18 + k * 0.5, -5); ctx.bezierCurveTo(-19 + k * 0.5, -19, -9 + k, -19.5, 1 + k, -19); ctx.bezierCurveTo(12 + k, -19.5, 20.5 + k * 0.5, -13, 20.5 + k * 0.5, -5);
      ctx.quadraticCurveTo(1, -10, -18 + k * 0.5, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff6f0';
      for (const [x, y] of [[-10, -14], [-3, -16.5], [5, -15], [12, -13], [-6, -10.5], [2, -11.5], [10, -9], [16, -8.5], [-14, -8.5]]) { ctx.beginPath(); ctx.arc(x + k * 0.8, y, 1.1, 0, Math.PI * 2); ctx.fill(); }
      const fl = Math.sin(t * 2.6) * 1.4;
      ctx.fillStyle = '#d83a3a';
      ctx.beginPath(); ctx.moveTo(-17.5, -7); ctx.lineTo(-27 + fl, -3); ctx.lineTo(-24 + fl, 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-17.5, -6); ctx.lineTo(-24 - fl, 5); ctx.lineTo(-20 - fl, 6.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-17.8, -6.4, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    },
    crown(ctx, k, t) {
      ctx.save(); ctx.translate(1.5 + k, -16); ctx.rotate(0.08);
      const g = ctx.createLinearGradient(0, -12, 0, 0); g.addColorStop(0, '#ffe98a'); g.addColorStop(1, '#e0a62a');
      ctx.fillStyle = g; ctx.strokeStyle = '#a8761a'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-10, -10); ctx.lineTo(-5, -5.5); ctx.lineTo(0, -12); ctx.lineTo(5, -5.5); ctx.lineTo(10, -10); ctx.lineTo(9, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff6f8f'; ctx.beginPath(); ctx.arc(0, -3, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6fd0ff'; ctx.beginPath(); ctx.arc(-5.5, -2.4, 1.2, 0, Math.PI * 2); ctx.arc(5.5, -2.4, 1.2, 0, Math.PI * 2); ctx.fill();
      const tw = Math.max(0, Math.sin(t * 3)); if (tw > 0.6) { ctx.fillStyle = `rgba(255,255,255,${(tw - 0.6) * 2.4})`; WardrobeArt.star(ctx, 0, -12, 2.4); ctx.fill(); }
      ctx.restore();
    },
  },
  acc: {
    bell(ctx, k) {
      ctx.fillStyle = '#e0483c'; ctx.strokeStyle = '#a8302a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(1.5 + k * 0.5, 13.2, 11.5, 3, 0, 0, Math.PI); ctx.lineTo(-10 + k * 0.5, 13.2); ctx.ellipse(1.5 + k * 0.5, 12.4, 11.5, 3, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill(); ctx.stroke();
      const g = ctx.createRadialGradient(2 + k - 1, 16.5, 0.5, 2 + k, 17.5, 3.6); g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#e0a62a');
      ctx.fillStyle = g; ctx.strokeStyle = '#9a6c12'; ctx.beginPath(); ctx.arc(2 + k, 17.6, 3.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2 + k, 18.4); ctx.lineTo(2 + k, 20.4); ctx.moveTo(0 + k, 18); ctx.lineTo(4 + k, 18); ctx.stroke();
    },
    bowtie(ctx, k) {
      const x = 2.5 + k, y = 15.2;
      ctx.fillStyle = '#e0483c'; ctx.strokeStyle = '#a8302a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y - 4); ctx.lineTo(x - 7, y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7, y - 4); ctx.lineTo(x + 7, y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; for (const dx of [-4.5, 4.5]) { ctx.beginPath(); ctx.arc(x + dx, y, 0.8, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#c23a30'; WardrobeArt.rr(ctx, x - 2, y - 2.2, 4, 4.4, 1.2); ctx.fill(); ctx.stroke();
    },
    glasses(ctx, k, t, o) {
      const lx = o.look || 0;
      ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 1.4;
      ctx.fillStyle = 'rgba(200,235,255,0.18)';
      for (const [ex, r] of [[-5 + lx, 5.2], [9.5 + lx, 5.6]]) { ctx.beginPath(); ctx.arc(ex, 0.8, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0.2 + lx, 0.2); ctx.quadraticCurveTo(2.2 + lx, -1.4, 3.9 + lx, 0.2); ctx.moveTo(-10.2 + lx, 0); ctx.lineTo(-17.5 + lx * 0.3, -2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.9;
      for (const [ex, r] of [[-5 + lx, 5.2], [9.5 + lx, 5.6]]) { ctx.beginPath(); ctx.arc(ex, 0.8, r * 0.65, -2.5, -1.8); ctx.stroke(); }
    },
    shades(ctx, k, t, o) {
      const lx = o.look || 0;
      ctx.strokeStyle = '#ff7fae'; ctx.lineWidth = 1.4; ctx.fillStyle = 'rgba(40,30,70,0.82)';
      for (const [ex, r] of [[-5 + lx, 6], [9.5 + lx, 6.5]]) { WardrobeArt.star(ctx, ex, 0.8, r); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0.6 + lx, -0.2); ctx.lineTo(3.6 + lx, -0.2); ctx.moveTo(-10.5 + lx, -0.5); ctx.lineTo(-17.5 + lx * 0.3, -2.5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; for (const ex of [-6.5 + lx, 8 + lx]) { ctx.beginPath(); ctx.arc(ex, -1, 1, 0, Math.PI * 2); ctx.fill(); }
    },
    scarf(ctx, k, t) {
      const fl = Math.sin(t * 3.1) * 1.6;
      const stripes = (fn) => { ctx.save(); fn(); ctx.clip(); ctx.fillStyle = '#f4f7f0'; for (let x = -30; x < 30; x += 6) ctx.fillRect(x, -10, 3, 50); ctx.restore(); };
      ctx.fillStyle = '#3aa39a'; ctx.strokeStyle = '#25716b'; ctx.lineWidth = 1.1;
      const tailP = () => { ctx.beginPath(); ctx.moveTo(-7, 14); ctx.quadraticCurveTo(-13, 20 + fl, -14 + fl, 28); ctx.lineTo(-8 + fl, 28.5); ctx.quadraticCurveTo(-7, 21, -2, 15.5); ctx.closePath(); };
      tailP(); ctx.fill(); ctx.stroke(); stripes(tailP);
      const wrapP = () => { ctx.beginPath(); ctx.ellipse(1.5 + k * 0.4, 14, 14.5, 4.4, 0.03, 0, Math.PI * 2); };
      wrapP(); ctx.fillStyle = '#3aa39a'; ctx.fill(); ctx.stroke(); stripes(wrapP);
      wrapP(); ctx.strokeStyle = '#25716b'; ctx.stroke();
    },
    shells(ctx, k) {
      ctx.strokeStyle = '#c9a27a'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-9 + k * 0.4, 11.5); ctx.quadraticCurveTo(2 + k, 19.5, 13 + k * 0.4, 11.5); ctx.stroke();
      const beads = ['#8fe0f5', '#ffffff', '#ffb3c9', '#ffffff', '#8fe0f5'];
      beads.forEach((c, i) => { const u = (i + 1) / 6, x = -9 + k * 0.4 + 22 * u, y = 11.5 + Math.sin(u * Math.PI) * 5.6; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill(); });
      ctx.save(); ctx.translate(2 + k, 18.8);
      ctx.fillStyle = '#ffd0b8'; ctx.strokeStyle = '#d98a6a'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.arc(0, 1.2, 4, Math.PI * 1.15, Math.PI * 1.85, true); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-3.6, 0); ctx.quadraticCurveTo(0, -5.5, 3.6, 0); ctx.quadraticCurveTo(0, 5, -3.6, 0); ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (const a of [-0.8, 0, 0.8]) { ctx.moveTo(0, 2.6); ctx.lineTo(Math.sin(a) * 3, 2.6 - Math.cos(a) * 4.4); } ctx.stroke();
      ctx.restore();
    },
  },
};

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
    if (ctxName === 'fishing' && scene && typeof IceFish !== 'undefined' && IceFish.on && IceFish.on(scene)) { hat = null; acc = null; } // ice fishing: knit hat + scarf win
    if (!hat && !body && !acc) return null;
    return { hat, body: body ? body.look : null, bodyItem: body, acc };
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

  /* ---------- drawing hooks ---------- */
  drawHead(ctx, look, o, cur) {
    const t = o.t || 0, lx = o.look || 0, k = lx * 0.3;
    const swim = cur && cur.pose === 'swim';
    if (!swim && look.acc && WardrobeArt.acc[look.acc.id]) { ctx.save(); WardrobeArt.acc[look.acc.id](ctx, k, t, o, WardrobeArt); ctx.restore(); }
    if (look.hat && WardrobeArt.hat[look.hat.id]) { ctx.save(); WardrobeArt.hat[look.hat.id](ctx, k, t, o, WardrobeArt); ctx.restore(); }
  },
  _BOUNDS: { sit: [-22, -40, 46, 42], walk: [-22, -33, 46, 28], sleep: [-30, -30, 60, 32] },
  drawBody(ctx, kind, look, br, t) {
    const L = look.body; if (!L) return;
    const [bx, by, bw, bh] = this._BOUNDS[kind] || this._BOUNDS.sit;
    ctx.save(); ctx.clip();
    const g = ctx.createLinearGradient(bx, by, bx + bw * 0.6, by + bh);
    g.addColorStop(0, L.main); g.addColorStop(0.7, L.main); g.addColorStop(1, L.dark);
    ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
    try { this._pattern(ctx, kind, L, bx, by, bw, bh, t || 0); } catch (e) { /* pattern is decoration */ }
    // soft shade along the lower / back edge, light on the chest
    const sh = ctx.createRadialGradient(bx + bw * 0.62, by + bh * 0.35, 2, bx + bw * 0.5, by + bh * 0.5, bw * 0.75);
    sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(20,20,50,0.22)');
    ctx.fillStyle = sh; ctx.fillRect(bx, by, bw, bh);
    ctx.restore();
  },
  _pattern(ctx, kind, L, bx, by, bw, bh, t) {
    const sit = kind === 'sit', walk = kind === 'walk';
    switch (L.pat) {
      case 'vest': {
        if (sit) { ctx.fillStyle = '#f5f3f8'; ctx.beginPath(); ctx.moveTo(4, -30); ctx.lineTo(10, -30); ctx.lineTo(9, 0); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle = L.dark; ctx.strokeStyle = L.trim; ctx.lineWidth = 0.9;
        const P = sit ? [[11, -19, 7, 6], [-4, -18, 7, 6], [12, -10, 6, 5]] : walk ? [[-10, -22, 7, 6], [4, -22, 7, 6]] : [[-12, -18, 8, 7], [6, -18, 8, 7]];
        for (const [x, y, w, h] of P) { ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x + w, y + 2); ctx.stroke(); }
        ctx.fillStyle = '#ff8a6b'; ctx.beginPath(); ctx.ellipse(P[0][0] + 3.5, P[0][1] - 1.2, 2.2, 1.1, -0.3, 0, Math.PI * 2); ctx.fill(); // a lure on the pocket
        break;
      }
      case 'sailor': {
        ctx.strokeStyle = 'rgba(44,74,122,0.55)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); for (let y = by + bh - 4; y > by + bh * 0.45; y -= 5) { ctx.moveTo(bx, y); ctx.lineTo(bx + bw, y); } ctx.stroke();
        if (sit) {
          ctx.fillStyle = L.trim; ctx.beginPath(); ctx.moveTo(-17, -24); ctx.lineTo(19, -24); ctx.lineTo(12, -15); ctx.lineTo(7, -20); ctx.lineTo(-3, -20); ctx.lineTo(-12, -16); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-14, -22.5); ctx.lineTo(16, -22.5); ctx.stroke();
          ctx.fillStyle = '#e0483c'; ctx.beginPath(); ctx.moveTo(4, -20); ctx.lineTo(11, -20); ctx.lineTo(7.5, -12); ctx.closePath(); ctx.fill();
        } else { ctx.fillStyle = L.trim; ctx.fillRect(walk ? 10 : 12, by, 12, bh); }
        break;
      }
      case 'coat': {
        ctx.fillStyle = L.dark;
        if (sit) { ctx.beginPath(); ctx.moveTo(1, -26); ctx.lineTo(9, -16); ctx.lineTo(12, -26); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle = L.trim;
        const B = sit ? [[3, -14], [10, -14], [3, -7], [10, -7]] : walk ? [[-6, -20], [-6, -13], [4, -20], [4, -13]] : [[-8, -16], [0, -16], [8, -16]];
        for (const [x, y] of B) { ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = L.trim; ctx.fillRect(bx, by + bh - 4, bw, 1.4);
        break;
      }
      case 'sakura': {
        const pts = [[-10, -22], [2, -18], [13, -24], [-6, -10], [8, -8], [16, -12], [-14, -4], [0, -3], [-2, -27], [-20, -14], [20, -4]];
        for (const [x, y] of pts) WardrobeArt.flower(ctx, x, walk ? y + 2 : sit ? y : y + 4, 2.4, '#fff3f7', L.trim);
        if (sit) { ctx.fillStyle = L.trim; ctx.fillRect(bx, -14, bw, 4); }
        break;
      }
      case 'yukata': {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.9;
        for (const [x, y] of [[-12, -20], [4, -26], [10, -8], [-6, -6], [16, -18]]) { ctx.beginPath(); ctx.arc(x, y, 3, Math.PI, 0); ctx.arc(x + 6, y, 3, Math.PI, 0); ctx.stroke(); }
        for (const [x, y] of [[-2, -18], [12, -27], [-14, -10]]) { // little goldfish
          ctx.fillStyle = '#ff8a4c'; ctx.beginPath(); ctx.ellipse(x, y, 2.6, 1.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.lineTo(x - 5, y - 2); ctx.lineTo(x - 5, y + 2); ctx.closePath(); ctx.fill();
        }
        if (sit) { ctx.fillStyle = L.trim; ctx.fillRect(bx, -13, bw, 4.5); ctx.fillStyle = '#ffd45a'; ctx.fillRect(bx, -11.2, bw, 0.9); }
        else if (walk) { ctx.fillStyle = L.trim; ctx.fillRect(-4, by, 5, bh); }
        if (sit) { ctx.strokeStyle = '#f4f0e8'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(1, -26); ctx.lineTo(7, -14); ctx.moveTo(13, -26); ctx.lineTo(7, -14); ctx.stroke(); }
        break;
      }
      case 'knit': {
        ctx.strokeStyle = L.dark; ctx.lineWidth = 0.8;
        ctx.beginPath(); for (let x = bx + 2; x < bx + bw; x += 4) { ctx.moveTo(x, by); ctx.lineTo(x, by + bh); } ctx.stroke();
        ctx.fillStyle = L.trim; ctx.fillRect(bx, by + bh - 4.5, bw, 3);
        // the big leaf
        const lx0 = sit ? 7 : walk ? 0 : 2, ly0 = sit ? -16 : walk ? -19 : -14;
        ctx.fillStyle = '#ffd45a'; ctx.beginPath(); ctx.moveTo(lx0, ly0 - 6); ctx.quadraticCurveTo(lx0 + 6, ly0 - 1, lx0, ly0 + 5); ctx.quadraticCurveTo(lx0 - 6, ly0 - 1, lx0, ly0 - 6); ctx.fill();
        ctx.strokeStyle = '#b8701c'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(lx0, ly0 - 5); ctx.lineTo(lx0, ly0 + 6); ctx.stroke();
        break;
      }
      case 'puffer': {
        ctx.strokeStyle = L.dark; ctx.lineWidth = 1;
        ctx.beginPath(); for (let y = by + 6; y < by + bh; y += 6) { ctx.moveTo(bx, y); for (let x = bx; x <= bx + bw; x += 8) ctx.quadraticCurveTo(x + 4, y + 2.4, x + 8, y); } ctx.stroke();
        ctx.fillStyle = L.trim; ctx.beginPath();
        if (sit) for (let x = -17; x <= 20; x += 3.2) ctx.arc(x, -25 + Math.sin(x) * 0.6, 2.4, 0, Math.PI * 2);
        for (let x = bx; x <= bx + bw; x += 3.2) ctx.arc(x, by + bh - 2.5, 2, 0, Math.PI * 2);
        ctx.fill();
        if (sit) { ctx.fillStyle = '#fff'; for (const y of [-18, -12, -6]) { ctx.beginPath(); ctx.arc(7.5, y, 1.2, 0, Math.PI * 2); ctx.fill(); } }
        break;
      }
      case 'rain': {
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(bx + bw * 0.38, by + bh * 0.3, bw * 0.12, bh * 0.25, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = L.trim;
        const B = sit ? [[7.5, -19], [7.5, -12], [7.5, -5]] : walk ? [[-4, -20], [6, -20]] : [[-8, -16], [2, -16], [12, -16]];
        for (const [x, y] of B) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = L.dark; ctx.lineWidth = 0.9; if (sit) { ctx.beginPath(); ctx.moveTo(7.5, -26); ctx.lineTo(7.5, 0); ctx.stroke(); }
        break;
      }
    }
  },
};
WardrobeArt.Wardrobe = Wardrobe;
if (typeof Cat !== 'undefined' && Cat.HOOKS) {
  Cat.HOOKS.head = (ctx, look, o, cur) => { try { Wardrobe.drawHead(ctx, look, o, cur); } catch (e) { /* outfit is decoration */ } };
  Cat.HOOKS.body = (ctx, kind, look, br, t) => { try { Wardrobe.drawBody(ctx, kind, look, br, t); } catch (e) { /* */ } };
}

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
    if (this.tab === 'dive') {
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
        <div class="v4w-tip">在家、钓鱼、拖钓和潜水时都会穿着哦（冰钓时会换上毛线帽和围巾）。</div></div></div>
      <div class="v4w-tabs" role="tablist" aria-label="衣柜分类">${tabs}</div>
      <div class="v4w-grid">${cards}</div>`;
  },
  render(gs) {
    const pc = UIManager._c('wardrobe'); if (!pc || !gs) return;
    pc.innerHTML = this.html(gs);
    pc.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.setTab(b.dataset.tab));
    pc.querySelectorAll('[data-off]').forEach(b => b.onclick = e => { e.stopPropagation(); Wardrobe.unequip(b.dataset.off); this.render(gs); });
    pc.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { if (Wardrobe.equip(b.dataset.id)) this.render(gs); });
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
      try { Cat.draw(x, 56, it.slot === 'acc' ? 108 : it.slot === 'body' ? 80 : 92, { pose: 'sit', t: 1.3, scale: it.slot === 'acc' ? 1.35 : it.slot === 'body' ? 1.0 : 1.12, facing: 1, outfit: Wardrobe.lookOf(ids), tint: w.owned[it.id] ? null : 'rgba(10,28,44,0.55)' }); } catch (e) { /* */ }
    });
    pc.querySelectorAll('canvas[data-dive-cv]').forEach(cv => {
      const o = diveOutfit(cv.dataset.diveCv), x = this._ctx(cv, 112, 84);
      try { Cat.draw(x, 52, 44, { pose: 'swim', t: 1.2, scale: 0.86, facing: 1, paddle: 0.4, phase: 2, gear: o.look, outfit: Wardrobe.look('dive'), lite: true, tint: diveOutfitOwned(gs, o) ? null : 'rgba(10,28,44,0.55)' }); } catch (e) { /* */ }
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
      const pose = ph < 6.5 ? 'sit' : ph < 7.6 ? 'hop' : 'sit';
      try { Cat.draw(x, W / 2 - 2, H - 16, { pose, mood: pose === 'hop' ? 'happy' : 'neutral', t, scale: 1.78, facing: 1, outfit: Wardrobe.look('preview') }); } catch (e) { /* */ }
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
        try { Cat.draw(x, 42, it.slot === 'acc' ? 84 : 70, { pose: 'sit', t: 1.3, scale: it.slot === 'acc' ? 1.1 : 0.86, facing: 1, outfit: Wardrobe.lookOf([it.id]) }); } catch (e) { /* */ }
      });
      shelves.scrollTop = top;
    } catch (e) { console.warn('V4-D shop', e); }
    return r;
  };
})();
