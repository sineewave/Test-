'use strict';
// AquaWorld — V6-E 小屋里的入口 + 解锁指南
/* ==========================================================================
   V6-E — FIND THINGS AT HOME, KNOW HOW TO UNLOCK THINGS
   iPad playtest: the wardrobe and the album (small floating buttons on the right edge) were never found, and
   nobody knew how 泡泡网 / 潜水 / 港湾 / 远航 / 水族馆 open up. This file:
     1. FURNITURE — the home room gets a dressing nook left of the front door (js/scenes/home.js: HOME_X0) with a
        big wardrobe (→ WardrobeUI) and a bookshelf holding the photo album face-out (→ AlbumUI, its cover shows
        your latest photo), plus grandpa's old camera on the windowsill (→ PhotoMode). They are HOME_TARGETS like
        睡觉 / 锻炼, so they get the same tap test and label chips; a soft pulsing glow calls until each one has been
        opened once (the wardrobe also glows while it holds clothes you haven't looked at). A brass wall lamp lights
        the nook in the V5-V light map. The right-edge dock (#v4d-dock) stays as a shortcut.
     2. FIRST-VISIT TOUR — once, on the first quiet visit home after the tutorial: three short lines in the story
        bubble (js/story.js), each pans to and rings a piece of furniture. Never blocks: the bubble ignores taps
        except for its own 「下一个 / 跳过」 buttons, and it gives way to every story / chapter guide.
     3. UNLOCK GUIDE — a 「解锁指南」 tab in the quest log (js/questlog.js): every major feature with an icon, a state
        (已解锁 / 进行中 / 未解锁), the real unlock condition (read from each feature's own gating code and data
        tables, so numbers follow the data) and the current progress, under a 「下一步做什么」 card that picks the
        most relevant feature still to open. Other modules add rows with UnlockGuide.add({...}).
     4. NOTICES — a toast when the captain starts chapter 4 (diving: where to go), a quest-log objective for
        chapter 4, and a one-time toast when 鲸婆婆's quest becomes reachable (开放海洋 open, the calf not yet freed).
   State: gs.v6e = { v, hint (day the tour was shown, 0 = never), used: { wardrobe, album, camera: day },
                     albumSeen (ts of the newest photo when the album was last opened), notes: { dive, whale } }
   saved through the same SaveSystem save / migrate / _p5InitState wraps as js/wardrobe.js (gs.life).
   ========================================================================== */

/* ---------- state + save hooks ---------- */
const V6E = {
  ensure(gs = typeof Game !== 'undefined' ? Game.state : null) {
    if (!gs) return null;
    const v = gs.v6e && typeof gs.v6e === 'object' && !Array.isArray(gs.v6e) ? gs.v6e : (gs.v6e = {});
    v.v = 1;
    v.hint = Math.max(0, Math.floor(Number(v.hint) || 0));
    if (!v.used || typeof v.used !== 'object' || Array.isArray(v.used)) v.used = {};
    if (!v.notes || typeof v.notes !== 'object' || Array.isArray(v.notes)) v.notes = {};
    v.albumSeen = Math.max(0, Number(v.albumSeen) || 0);
    return v;
  },
  day() { try { return Clock.state().day || 1; } catch (e) { return 1; } },
  /** A piece of furniture (or its dock shortcut) was opened. */
  use(k) {
    const v = this.ensure(); if (!v) return;
    if (k === 'album') { const p = this.latestPhoto(); v.albumSeen = Math.max(v.albumSeen, (p && p.ts) || 1); }
    if (!v.used[k]) { v.used[k] = this.day(); Game._requestAutosave?.(); }
  },
  latestPhoto() { try { return typeof Album !== 'undefined' ? Album.list()[0] || null : null; } catch (e) { return null; } },
  /** Should this piece of furniture glow (never opened · new clothes · a photo you haven't looked at)? */
  glow(k, gs = Game.state) {
    const v = this.ensure(gs); if (!v) return false;
    if (!v.used[k]) return true;
    if (k === 'wardrobe') { try { return typeof Wardrobe !== 'undefined' && Wardrobe.newCount() > 0; } catch (e) { return false; } }
    if (k === 'album') { const p = this.latestPhoto(); return !!(p && p.ts && p.ts > v.albumSeen); }
    return false;
  },
};
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.v6e) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.v6e = JSON.parse(JSON.stringify(gs.v6e)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V6-E save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const v = data && data.v6e && typeof data.v6e === 'object' && !Array.isArray(data.v6e) ? data.v6e : null;
    const d = origMigrate.call(this, data);
    Game._v6ePending = v;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._v6ePending; this._v6ePending = null;
    if (gs) { gs.v6e = pend ? JSON.parse(JSON.stringify(pend)) : null; V6E.ensure(gs); }
    V6ETour.run = null;
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v6ePending = null; V6ETour.run = null; return origNew.apply(this, arguments); };
})();
// the dock shortcuts count as "opened" too
(() => {
  const wrap = (obj, name, k, after) => {
    if (!obj || typeof obj[name] !== 'function') return;
    const o = obj[name];
    obj[name] = function () { const r = o.apply(this, arguments); try { if (!after || after.call(this)) V6E.use(k); } catch (e) { /* bookkeeping only */ } return r; };
  };
  if (typeof WardrobeUI !== 'undefined') wrap(WardrobeUI, 'open', 'wardrobe');
  if (typeof AlbumUI !== 'undefined') wrap(AlbumUI, 'open', 'album');
  // V6 fix: the bottom-bar 相册 button opens the panel directly — count that too
  if (typeof UIManager !== 'undefined') wrap(UIManager, 'openPanel', 'album', function () { return this.active === 'album'; });
  if (typeof PhotoMode !== 'undefined') wrap(PhotoMode, 'enter', 'camera', function () { return this.on; });
})();

/* ==========================================================================
   1. FURNITURE (HomeScene mixins; home.js calls _drawNook / _drawSillCamera / _drawV6EGlow / _v6eActivate)
   ========================================================================== */
if (typeof HOME_TARGETS !== 'undefined') Object.assign(HOME_TARGETS, {
  wardrobe: { x: -242, y: -264, w: 140, h: 264, label: '衣柜', icon: 'hanger', catX: -170, v6e: true, ly: -296 },
  album:    { x: -94,  y: -214, w: 102, h: 214, label: '相册', icon: 'album',  catX: -40,  v6e: true, ly: -250 },
  camera:   { x: 532,  y: -256, w: 76,  h: 44,  label: '拍照', icon: 'camera', catX: 566,  v6e: true, ly: -272 },
});
const V6E_INK = '#4a2c1c';

(() => {
  if (typeof HomeScene === 'undefined') return;
  const P = HomeScene.prototype, TAU = Math.PI * 2;
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const ink = (ctx, w = 2.2) => { ctx.strokeStyle = V6E_INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); };
  const fillInk = (ctx, fill, w) => { ctx.fillStyle = fill; ctx.fill(); ink(ctx, w); };

  P._v6eActivate = function (k, T) {
    if (k === 'wardrobe') WardrobeUI.open();
    else if (k === 'album') AlbumUI.open();
    else if (k === 'camera') PhotoMode.enter();
    const c = this.cat;
    if (c.state !== 'sleep' && c.state !== 'treadmill' && c.state !== 'yawnwake' && Math.abs(c.x - T.catX) > 30) this.walkTo(T.catX, null, Math.abs(c.x - T.catX) > 380 ? 'run' : 'walk');
  };

  /* ---------- the dressing nook ---------- */
  P._drawNook = function (ctx, L) {
    if (this._room && this._room.left > 12) return; // panned away: the whole nook (rug included) is left of the view
    const t = this.t || 0, night = !!(L && L.lamp > 0.5);
    ctx.save();
    // round rag rug in front of the wardrobe
    ctx.save(); ctx.translate(-112, 36);
    ctx.fillStyle = '#c96f5a'; ctx.beginPath(); ctx.ellipse(0, 0, 118, 15, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2dfb8'; ctx.beginPath(); ctx.ellipse(0, 0, 98, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6fbccb'; ctx.beginPath(); ctx.ellipse(0, 0, 70, 8.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f7ead0'; ctx.beginPath(); ctx.ellipse(0, 0, 38, 4.6, 0, 0, TAU); ctx.fill();
    ctx.restore();
    this._v6eWhale(ctx, t);
    this._v6eLamp(ctx, night, L);
    this._v6eWardrobe(ctx, t, L);
    this._v6eShelf(ctx, t);
    ctx.restore();
  };

  /** Oval frame above the wardrobe: a painted humpback and her calf (a nod to 鲸婆婆). */
  P._v6eWhale = function (ctx, t) {
    const cx = -172, cy = -370, rx = 40, ry = 28;
    ctx.fillStyle = 'rgba(80,50,30,0.22)'; ctx.beginPath(); ctx.ellipse(cx + 3, cy + 4, rx + 6, ry + 6, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy, rx + 6, ry + 6, 0, 0, TAU); fillInk(ctx, '#c99a5e', 2);
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.clip();
    const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry); g.addColorStop(0, '#bfe3ec'); g.addColorStop(0.45, '#6fb4c8'); g.addColorStop(1, '#2f6f8e');
    ctx.fillStyle = g; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - rx, cy - 14 + i * 5); ctx.quadraticCurveTo(cx, cy - 18 + i * 5 + Math.sin(t * 0.6 + i) * 1.5, cx + rx, cy - 14 + i * 5); ctx.stroke(); }
    const whale = (x, y, s, dir) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(s * dir, s);
      ctx.beginPath(); ctx.moveTo(-22, 2); ctx.quadraticCurveTo(-8, -10, 14, -6); ctx.quadraticCurveTo(24, -3, 22, 4); ctx.quadraticCurveTo(8, 10, -14, 6);
      ctx.lineTo(-24, 10); ctx.lineTo(-27, 0); ctx.lineTo(-22, 2); ctx.closePath(); fillInk(ctx, '#33506e', 1.4);
      ctx.fillStyle = '#e8eef2'; ctx.beginPath(); ctx.moveTo(-6, 6); ctx.quadraticCurveTo(10, 8, 21, 3); ctx.quadraticCurveTo(10, 4, -6, 6); ctx.fill();
      ctx.fillStyle = '#e8eef2'; ctx.beginPath(); ctx.ellipse(2, 7, 7, 2, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#17222e'; ctx.beginPath(); ctx.arc(14, -1, 1.1, 0, TAU); ctx.fill();
      ctx.restore();
    };
    whale(cx - 4, cy + 6, 1, 1); whale(cx + 20, cy + 14, 0.5, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i++) { const q = (t * 0.2 + i / 4) % 1; ctx.beginPath(); ctx.arc(cx + 16 + Math.sin(i * 2 + t) * 2, cy - 2 - q * 22, 1 + i % 2 * 0.6, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ink(ctx, 1.6);
    // brass hanger nail + cord
    ctx.strokeStyle = 'rgba(74,44,28,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx - 20, cy - ry - 4); ctx.lineTo(cx, cy - ry - 18); ctx.lineTo(cx + 20, cy - ry - 4); ctx.stroke();
    ctx.fillStyle = '#e0b35a'; ctx.beginPath(); ctx.arc(cx, cy - ry - 18, 2.4, 0, TAU); ctx.fill();
  };

  /** Brass wall lamp between the wardrobe and the bookshelf (a light source in the V5-V light map). */
  P._v6eLamp = function (ctx, night, L) {
    const x = -96, y = -300;
    ctx.fillStyle = '#b5874a'; rr(ctx, x - 6, y + 8, 12, 22, 4); ctx.fill(); ink(ctx, 1.6);
    ctx.strokeStyle = '#8a6434'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.quadraticCurveTo(x + 14, y + 6, x + 6, y - 6); ctx.stroke();
    const lit = L ? Math.max(0, Math.min(1, L.lamp)) : 0;
    ctx.beginPath(); ctx.moveTo(x - 12, y + 2); ctx.lineTo(x + 18, y + 2); ctx.lineTo(x + 12, y - 18); ctx.lineTo(x - 6, y - 18); ctx.closePath();
    fillInk(ctx, lit > 0.3 ? `rgb(255,${226 + 10 * lit | 0},${150 + 40 * lit | 0})` : '#f1cf8e', 1.8);
    ctx.strokeStyle = 'rgba(160,100,50,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 9, y - 4); ctx.lineTo(x + 15, y - 4); ctx.stroke();
    if (lit > 0.3) { ctx.fillStyle = `rgba(255,246,214,${0.85 * lit})`; ctx.beginPath(); ctx.ellipse(x + 3, y + 3, 11, 2.6, 0, 0, TAU); ctx.fill(); }
  };

  /** The big wardrobe: honey wood, an arched fish panel, a porthole mirror, brass fish handles, grandpa's hat on top. */
  P._v6eWardrobe = function (ctx, t, L) {
    const x0 = -236, w = 128, x1 = x0 + w, top = -238;
    const newClothes = (() => { try { return typeof Wardrobe !== 'undefined' && Wardrobe.newCount() > 0; } catch (e) { return false; } })();
    // wall shadow
    ctx.fillStyle = 'rgba(80,50,30,0.22)'; rr(ctx, x0 + 4, top - 8, w + 8, -top + 4, 6); ctx.fill();
    // feet
    for (const fx of [x0 + 8, x1 - 22]) { ctx.beginPath(); ctx.moveTo(fx, -14); ctx.lineTo(fx + 14, -14); ctx.lineTo(fx + 11, 0); ctx.lineTo(fx + 3, 0); ctx.closePath(); fillInk(ctx, '#6e4630', 1.6); }
    // carcass
    rr(ctx, x0, top, w, -top - 12, 6); fillInk(ctx, '#a8703f', 2.4);
    // plinth + cornice
    rr(ctx, x0 - 5, -30, w + 10, 16, 3); fillInk(ctx, '#7e5034', 2);
    rr(ctx, x0 - 9, top - 14, w + 18, 18, 4); fillInk(ctx, '#7e5034', 2.2);
    ctx.fillStyle = 'rgba(255,230,190,0.28)'; ctx.fillRect(x0 - 6, top - 12, w + 12, 3);
    // scalloped wave trim under the cornice
    ctx.fillStyle = '#c99a5e';
    ctx.beginPath(); for (let i = 0; i < 8; i++) { const sx = x0 + 4 + i * 15; ctx.moveTo(sx, top + 4); ctx.arc(sx + 7.5, top + 4, 7.5, 0, Math.PI); } ctx.fill();
    ctx.strokeStyle = 'rgba(74,44,28,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); for (let i = 0; i < 8; i++) { const sx = x0 + 4 + i * 15; ctx.moveTo(sx + 15, top + 4); ctx.arc(sx + 7.5, top + 4, 7.5, 0, Math.PI); } ctx.stroke();
    // doors
    const dy = top + 18, dh = -30 - dy - 6, dw = 55;
    const door = (dx) => { rr(ctx, dx, dy, dw, dh, 5); fillInk(ctx, '#c48a55', 1.8); ctx.fillStyle = 'rgba(255,236,200,0.18)'; ctx.fillRect(dx + 3, dy + 3, 3, dh - 6); };
    door(x0 + 7); door(x1 - 7 - dw);
    // left door: an arched panel with a carved fish
    const lx = x0 + 7, px = lx + 9, pw = dw - 18, py = dy + 14, ph = dh - 30;
    ctx.beginPath(); ctx.moveTo(px, py + ph); ctx.lineTo(px, py + pw / 2); ctx.arc(px + pw / 2, py + pw / 2, pw / 2, Math.PI, 0); ctx.lineTo(px + pw, py + ph); ctx.closePath();
    ctx.fillStyle = '#b57c48'; ctx.fill(); ctx.strokeStyle = 'rgba(74,44,28,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.save(); ctx.translate(px + pw / 2, py + ph * 0.42 + Math.sin(t * 0.8) * 0.6);
    ctx.fillStyle = '#9c6536'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 7, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-20, -7); ctx.lineTo(-20, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,190,0.35)'; ctx.beginPath(); ctx.arc(7, -1.5, 1.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,190,0.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(2, 0, 5, -0.9, 0.9); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,230,190,0.32)'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(px + pw / 2 + 10 - i * 3, py + ph * 0.42 - 14 - i * 8, 1.6 + i * 0.5, 0, TAU); ctx.stroke(); }
    // right door: a brass porthole mirror that catches the window's sky
    const rx0 = x1 - 7 - dw, mcx = rx0 + dw / 2, mcy = dy + dh * 0.36, mr = 17;
    ctx.beginPath(); ctx.arc(mcx, mcy, mr + 4.5, 0, TAU); fillInk(ctx, '#e0b35a', 1.8);
    ctx.save(); ctx.beginPath(); ctx.arc(mcx, mcy, mr, 0, TAU); ctx.clip();
    const top0 = L && L.top ? L.top : [134, 198, 234], bot0 = L && L.bot ? L.bot : [214, 240, 246];
    const mg = ctx.createLinearGradient(mcx - mr, mcy - mr, mcx + mr, mcy + mr);
    mg.addColorStop(0, _hCss(_hMix(top0, '#ffffff', 0.35))); mg.addColorStop(1, _hCss(_hMix(bot0, '#9fb8c4', 0.4)));
    ctx.fillStyle = mg; ctx.fillRect(mcx - mr, mcy - mr, mr * 2, mr * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.moveTo(mcx - mr, mcy + 2); ctx.lineTo(mcx + 2, mcy - mr); ctx.lineTo(mcx + 9, mcy - mr); ctx.lineTo(mcx - mr, mcy + 9); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(mcx, mcy, mr, 0, TAU); ink(ctx, 1.4);
    ctx.fillStyle = '#8a6434'; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; ctx.beginPath(); ctx.arc(mcx + Math.cos(a) * (mr + 2.3), mcy + Math.sin(a) * (mr + 2.3), 1.1, 0, TAU); ctx.fill(); }
    // little waves carved under the mirror
    ctx.strokeStyle = 'rgba(74,44,28,0.45)'; ctx.lineWidth = 1.2;
    for (let r = 0; r < 2; r++) { ctx.beginPath(); for (let i = 0; i < 3; i++) { const wx = rx0 + 12 + i * 11, wy = dy + dh * 0.68 + r * 9; ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 2.75, wy - 4, wx + 5.5, wy); ctx.quadraticCurveTo(wx + 8.25, wy + 4, wx + 11, wy); } ctx.stroke(); }
    // seam (a bright gap + a sleeve peeking out while new clothes wait inside)
    const sx = x0 + w / 2;
    ctx.strokeStyle = 'rgba(40,22,12,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx, dy + 2); ctx.lineTo(sx, dy + dh - 2); ctx.stroke();
    if (newClothes) {
      const wig = Math.sin(t * 2.2) * 1.5;
      ctx.beginPath(); ctx.moveTo(sx, dy + dh * 0.62); ctx.quadraticCurveTo(sx + 9 + wig, dy + dh * 0.68, sx + 6 + wig, dy + dh * 0.8); ctx.lineTo(sx, dy + dh * 0.78); ctx.closePath(); fillInk(ctx, '#f5b8c8', 1.3);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(sx + 3 + wig, dy + dh * 0.76, 4, 1.6);
    }
    // brass fish handles
    for (const [hx, dir] of [[sx - 7, -1], [sx + 7, 1]]) {
      ctx.save(); ctx.translate(hx, dy + dh * 0.52); ctx.scale(dir, 1);
      ctx.beginPath(); ctx.ellipse(0, 0, 3, 6.5, 0, 0, TAU); fillInk(ctx, '#f0c062', 1.2);
      ctx.beginPath(); ctx.moveTo(0, 5.5); ctx.lineTo(-3, 10); ctx.lineTo(3, 10); ctx.closePath(); fillInk(ctx, '#f0c062', 1.2);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-0.8, -2.5, 1, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // on top: a striped hatbox and grandpa's straw hat
    const hb = x0 + 16;
    rr(ctx, hb, top - 38, 40, 24, 4); fillInk(ctx, '#f2e6cc', 1.8);
    ctx.save(); rr(ctx, hb, top - 38, 40, 24, 4); ctx.clip(); ctx.fillStyle = '#6fbccb'; for (let i = 0; i < 6; i++) ctx.fillRect(hb + 2 + i * 8, top - 38, 4, 24); ctx.restore();
    rr(ctx, hb, top - 38, 40, 24, 4); ink(ctx, 1.8);
    rr(ctx, hb - 3, top - 42, 46, 8, 3); fillInk(ctx, '#e98f7a', 1.8);
    const hx = x1 - 34, hy = top - 15;
    ctx.beginPath(); ctx.ellipse(hx, hy, 30, 6, -0.04, 0, TAU); fillInk(ctx, '#e8cf8e', 1.8);
    ctx.beginPath(); ctx.moveTo(hx - 15, hy - 1); ctx.quadraticCurveTo(hx - 15, hy - 19, hx, hy - 19); ctx.quadraticCurveTo(hx + 15, hy - 19, hx + 15, hy - 1); ctx.closePath(); fillInk(ctx, '#f1dca0', 1.8);
    ctx.fillStyle = '#d9534f'; ctx.fillRect(hx - 15, hy - 7, 30, 4.5);
    ctx.strokeStyle = 'rgba(160,120,60,0.5)'; ctx.lineWidth = 0.8;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(hx + i * 5, hy - 17); ctx.lineTo(hx + i * 6, hy - 8); ctx.stroke(); }
  };

  /** Bookshelf: four shelves of books; the photo album faces out on the second shelf (cover = your latest photo). */
  P._v6eShelf = function (ctx, t) {
    const x0 = -90, w = 94, x1 = x0 + w, top = -206;
    ctx.fillStyle = 'rgba(80,50,30,0.22)'; rr(ctx, x0 + 4, top + 4, w + 4, -top - 2, 4); ctx.fill();
    rr(ctx, x0, top, w, -top, 4); fillInk(ctx, '#8a5a3c', 2.4);
    ctx.fillStyle = '#5a3826'; ctx.fillRect(x0 + 7, top + 8, w - 14, -top - 16);
    const shelves = [-152, -100, -50, -8];
    // books (deterministic)
    let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const cols = ['#e98f7a', '#6fbccb', '#ffd27a', '#86c07a', '#f5b8c8', '#5f8fb0', '#e8b04a', '#c96f5a', '#a8e0e3', '#9b7fc4'];
    const books = (xa, xb, base, hMax) => {
      let x = xa;
      while (x < xb - 5) {
        const bw = Math.min(xb - x, 5 + Math.floor(rnd() * 5)), bh = hMax - 10 + rnd() * 10, c = cols[Math.floor(rnd() * cols.length)];
        rr(ctx, x, base - bh, bw, bh, 1.2); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = 'rgba(40,22,12,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 1, base - bh + 4, bw - 2, 1.4); ctx.fillRect(x + 1, base - 7, bw - 2, 1.2);
        x += bw + 0.6;
      }
    };
    const xa = x0 + 8, xb = x1 - 8;
    // row 1 (top compartment): books + a leaning one + a jar of sea glass
    books(xa, xa + 44, shelves[0], 40);
    ctx.save(); ctx.translate(xa + 48, shelves[0]); ctx.rotate(0.32); rr(ctx, 0, -36, 7, 36, 1.2); ctx.fillStyle = '#5f8fb0'; ctx.fill(); ctx.strokeStyle = 'rgba(40,22,12,0.55)'; ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore();
    rr(ctx, xb - 20, shelves[0] - 22, 18, 22, 4); ctx.fillStyle = 'rgba(220,240,244,0.55)'; ctx.fill(); ctx.strokeStyle = 'rgba(40,22,12,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    for (const [gx, gy, gc] of [[-14, -6, '#86c07a'], [-8, -5, '#6fbccb'], [-11, -11, '#a8e0e3'], [-6, -12, '#ffd27a']]) { ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(xb + gx, shelves[0] + gy, 2.6, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#c99a5e'; ctx.fillRect(xb - 21, shelves[0] - 25, 20, 4);
    // row 2: the photo album, face out on a little stand, + two books
    books(xb - 18, xb, shelves[1], 38);
    this._v6eAlbum(ctx, xa + 30, shelves[1], t);
    // row 3: books + a spiral shell
    books(xa, xa + 52, shelves[2], 36);
    ctx.save(); ctx.translate(xb - 14, shelves[2] - 8);
    ctx.beginPath(); ctx.moveTo(-10, 6); ctx.quadraticCurveTo(-10, -10, 4, -8); ctx.quadraticCurveTo(12, -4, 8, 6); ctx.closePath(); fillInk(ctx, '#ffd7c2', 1.2);
    ctx.strokeStyle = 'rgba(200,110,90,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(1, -1, 4.5, 0.5, 4.5); ctx.stroke(); ctx.beginPath(); ctx.arc(1, -1, 2, 0.5, 4.5); ctx.stroke();
    ctx.restore();
    // row 4: a woven basket with yarn + a stack of sea charts
    rr(ctx, xa + 2, shelves[3] - 30, 44, 30, [3, 3, 7, 7]); fillInk(ctx, '#d9a86c', 1.3);
    ctx.strokeStyle = 'rgba(120,80,40,0.55)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(xa + 2, shelves[3] - 30 + i * 7.5); ctx.lineTo(xa + 46, shelves[3] - 30 + i * 7.5); ctx.stroke(); }
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(xa + 2 + i * 7.3, shelves[3] - 30); ctx.lineTo(xa + 2 + i * 7.3, shelves[3]); ctx.stroke(); }
    ctx.fillStyle = '#e98f7a'; ctx.beginPath(); ctx.arc(xa + 16, shelves[3] - 32, 6, 0, TAU); ctx.fill(); ctx.fillStyle = '#6fbccb'; ctx.beginPath(); ctx.arc(xa + 29, shelves[3] - 33, 5.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(xa + 16, shelves[3] - 32, 3.4, 0, 4); ctx.stroke();
    for (let i = 0; i < 4; i++) { rr(ctx, xb - 30, shelves[3] - 5 - i * 5, 28, 4.6, 1); ctx.fillStyle = ['#f2e6cc', '#e8d8b5', '#f7ecd9', '#dcc9a0'][i]; ctx.fill(); ctx.strokeStyle = 'rgba(40,22,12,0.4)'; ctx.lineWidth = 0.7; ctx.stroke(); }
    // shelf planks
    for (const sy of shelves.slice(0, 3)) { rr(ctx, x0 + 3, sy, w - 6, 6, 1.5); ctx.fillStyle = '#a5704a'; ctx.fill(); ctx.strokeStyle = 'rgba(40,22,12,0.5)'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = 'rgba(255,230,190,0.3)'; ctx.fillRect(x0 + 4, sy, w - 8, 1.5); }
    rr(ctx, x0 - 4, top - 6, w + 8, 9, 3); fillInk(ctx, '#7e5034', 2);
    // on top: a trailing pothos + a ship in a bottle
    ctx.fillStyle = '#d98b6a'; rr(ctx, x0 + 10, top - 26, 22, 20, [3, 3, 8, 8]); ctx.fill(); ink(ctx, 1.4);
    ctx.fillStyle = '#6fae6a';
    for (let i = 0; i < 6; i++) { const sw = Math.sin(t * 0.8 + i * 0.6) * 1.5; ctx.beginPath(); ctx.ellipse(x0 + 14 + (i % 2 ? 9 : -2) + sw * (i / 6), top - 22 + i * 9, 5, 3.3, i % 2 ? 0.6 : -0.6, 0, TAU); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(x0 + 21, top - 30, 9, 6, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x0 + 28, top - 34, 6, 4, 0.5, 0, TAU); ctx.fill();
    const bx = x1 - 30, by = top - 18;
    ctx.fillStyle = '#7e5034'; rr(ctx, bx - 4, by + 7, 32, 5, 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx + 12, by, 16, 8, 0, 0, TAU); ctx.fillStyle = 'rgba(200,235,240,0.5)'; ctx.fill(); ink(ctx, 1.3);
    rr(ctx, bx + 27, by - 3, 6, 6, 1.5); ctx.fillStyle = '#c99a5e'; ctx.fill();
    ctx.fillStyle = '#5f8fb0'; ctx.beginPath(); ctx.ellipse(bx + 12, by + 5, 13, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4f8fc0'; ctx.beginPath(); ctx.moveTo(bx + 4, by + 2); ctx.quadraticCurveTo(bx + 12, by + 6, bx + 20, by + 2); ctx.lineTo(bx + 18, by + 4); ctx.lineTo(bx + 6, by + 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(bx + 12, by + 2); ctx.lineTo(bx + 12, by - 6); ctx.stroke();
    ctx.fillStyle = '#fffaf2'; ctx.beginPath(); ctx.moveTo(bx + 12.5, by - 6); ctx.lineTo(bx + 18, by + 1); ctx.lineTo(bx + 12.5, by + 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(bx + 6, by - 4, 4, 1.5, -0.3, 0, TAU); ctx.fill();
  };

  /** The album itself: teal cloth, gold corners, a photo window (the newest photo, else a painted seaside). */
  P._v6eAlbum = function (ctx, cx, base, t) {
    const w = 40, h = 36;
    ctx.save(); ctx.translate(cx, base); ctx.rotate(-0.07);
    ctx.fillStyle = '#6e4630'; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-6, -14); ctx.lineTo(-3, -14); ctx.lineTo(-10, 0); ctx.fill(); // stand
    rr(ctx, -w / 2 + 3, -h - 2, w, h, 3); ctx.fillStyle = 'rgba(30,16,8,0.35)'; ctx.fill();
    rr(ctx, -w / 2, -h - 4, w, h, 3); fillInk(ctx, '#3f8a9a', 1.6);
    ctx.fillStyle = '#2f6f7c'; ctx.fillRect(-w / 2, -h - 4, 5, h);
    ctx.fillStyle = '#e0b35a';
    for (const [qx, qy, sx, sy] of [[w / 2, -h - 4, -1, 1], [w / 2, -4, -1, -1]]) { ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + sx * 8, qy); ctx.lineTo(qx, qy + sy * 8); ctx.closePath(); ctx.fill(); }
    const fx = -w / 2 + 9, fy = -h + 1, fw = w - 15, fh = 19;
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(fx - 2, fy - 2, fw + 4, fh + 4);
    const img = this._v6eAlbumImg();
    if (img) {
      const k = Math.max(fw / img.naturalWidth, fh / img.naturalHeight), sw = fw / k, sh = fh / k;
      try { ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, fx, fy, fw, fh); } catch (e) { /* decoration only */ }
    } else {
      const g = ctx.createLinearGradient(0, fy, 0, fy + fh); g.addColorStop(0, '#ffd9a8'); g.addColorStop(0.55, '#8fd0e0'); g.addColorStop(1, '#3f86a6');
      ctx.fillStyle = g; ctx.fillRect(fx, fy, fw, fh);
      ctx.fillStyle = '#fff4cf'; ctx.beginPath(); ctx.arc(fx + fw * 0.7, fy + 7, 3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(fx + 7, fy + fh - 5, 3.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx + 4.5, fy + fh - 7); ctx.lineTo(fx + 5, fy + fh - 10.5); ctx.lineTo(fx + 7, fy + fh - 8); ctx.moveTo(fx + 9.5, fy + fh - 7); ctx.lineTo(fx + 9, fy + fh - 10.5); ctx.lineTo(fx + 7, fy + fh - 8); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,22,12,0.5)'; ctx.lineWidth = 0.8; ctx.strokeRect(fx, fy, fw, fh);
    ctx.fillStyle = '#ffe3a3'; ctx.font = `800 6.5px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'sans-serif'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('相 册', fx + fw / 2, -7.5);
    // a ribbon bookmark
    ctx.fillStyle = '#e0483c'; ctx.beginPath(); ctx.moveTo(w / 2 - 12, -4); ctx.lineTo(w / 2 - 12, 5 + Math.sin(t * 1.6) * 0.8); ctx.lineTo(w / 2 - 9.5, 2.5); ctx.lineTo(w / 2 - 7, 5 + Math.sin(t * 1.6 + 1) * 0.8); ctx.lineTo(w / 2 - 7, -4); ctx.fill();
    ctx.restore();
  };
  P._v6eAlbumImg = function () {
    let seq = 0; try { seq = typeof Album !== 'undefined' ? Album.load().seq : 0; } catch (e) { return null; }
    if (!seq) return null;
    if (this._v6eAiSeq !== seq) {
      this._v6eAiSeq = seq; this._v6eAi = null;
      const p = V6E.latestPhoto();
      if (p && p.src) { const im = new Image(); im.src = p.src; this._v6eAi = im; }
    }
    const im = this._v6eAi; return im && im.complete && im.naturalWidth ? im : null;
  };

  /* ---------- grandpa's camera on the windowsill ---------- */
  P._drawSillCamera = function (ctx) {
    const x = 546, base = -216, w = 46, h = 26;
    if (this._room && (this._room.right < x - 12 || this._room.left > x + w + 12)) return;
    ctx.save();
    // strap hanging over the sill edge
    ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 2, base - h + 9); ctx.quadraticCurveTo(x - 7, base - 4, x - 2, base + 10); ctx.quadraticCurveTo(x + 6, base + 13, x + 12, base + 7); ctx.stroke();
    ctx.fillStyle = 'rgba(60,40,26,0.3)'; rr(ctx, x + 3, base - 2, w, 4, 2); ctx.fill();
    // body: black leather with a silver top plate
    rr(ctx, x, base - h, w, h, 5); fillInk(ctx, '#363a42', 2);
    ctx.save(); rr(ctx, x, base - h, w, h, 5); ctx.clip();
    ctx.fillStyle = '#cfd6dc'; ctx.fillRect(x, base - h, w, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 18; i++) ctx.fillRect(x + 2 + (i * 7.3) % (w - 4), base - 16 + (i * 3.7) % 13, 1.2, 1.2);
    ctx.restore();
    rr(ctx, x, base - h, w, h, 5); ink(ctx, 2);
    ctx.strokeStyle = 'rgba(40,22,12,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 1, base - h + 8); ctx.lineTo(x + w - 1, base - h + 8); ctx.stroke();
    // viewfinder hump + shutter + winder
    rr(ctx, x + 13, base - h - 8, 20, 10, 3); fillInk(ctx, '#cfd6dc', 1.6);
    ctx.fillStyle = '#5a6a78'; rr(ctx, x + 17, base - h - 5, 7, 4, 1); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 8, base - h - 2, 3.2, 0, TAU); fillInk(ctx, '#e0483c', 1.3);
    rr(ctx, x + 4, base - h - 4, 7, 4, 1.5); fillInk(ctx, '#9aa6b0', 1.2);
    // lens
    const lx = x + w / 2, ly = base - 11;
    ctx.beginPath(); ctx.arc(lx, ly, 11, 0, TAU); fillInk(ctx, '#cfd6dc', 1.8);
    ctx.beginPath(); ctx.arc(lx, ly, 8, 0, TAU); fillInk(ctx, '#23262c', 1.2);
    const lg = ctx.createRadialGradient(lx - 2, ly - 2, 0, lx, ly, 6); lg.addColorStop(0, '#8fd0e0'); lg.addColorStop(0.6, '#2f6f8e'); lg.addColorStop(1, '#102030');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(lx - 2.2, ly - 2.4, 1.6, 0, TAU); ctx.fill();
    // brass name plate
    ctx.fillStyle = '#e0b35a'; rr(ctx, x + 4, base - 10, 7, 4, 1); ctx.fill();
    ctx.restore();
  };

  /* ---------- glow on furniture you haven't opened yet (drawn after the light map) ---------- */
  const GLOW = {
    wardrobe: { x: -172, y: -130, r: 120, sp: [-118, -232] },
    album:    { x: -44,  y: -118, r: 64,  sp: [-14, -138] },
    camera:   { x: 569,  y: -232, r: 46,  sp: [596, -250] },
  };
  P._drawV6EGlow = function (ctx) {
    const k = this._L ? this._L.lamp : 0;
    if (k > 0.02) { // the nook's wall lamp shade glows through the night shade (like the nightstand lamp in _drawLight)
      const x = -96, y = -300;
      ctx.fillStyle = `rgba(255,236,180,${0.85 * Math.min(1, k)})`;
      ctx.beginPath(); ctx.moveTo(x - 12, y + 2); ctx.lineTo(x + 18, y + 2); ctx.lineTo(x + 12, y - 18); ctx.lineTo(x - 6, y - 18); ctx.closePath(); ctx.fill();
    }
    if (typeof PhotoMode !== 'undefined' && PhotoMode.on) return;
    const t = this.t || 0, gs = this.gs || Game.state;
    for (const k of Object.keys(GLOW)) {
      if (!V6E.glow(k, gs)) continue;
      const G = GLOW[k], hov = this.hover === k, pul = 0.5 + 0.5 * Math.sin(t * 2.2 + G.x * 0.01);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (hov ? 0.3 : 0.14) + 0.1 * pul;
      ctx.drawImage(_hGlowSprite('255,214,140'), G.x - G.r, G.y - G.r * 1.1, G.r * 2, G.r * 2.2);
      ctx.globalAlpha = 1;
      // a twinkling four-point sparkle
      const s = 3.5 + 3 * pul, [sx, sy] = G.sp;
      ctx.fillStyle = `rgba(255,246,210,${0.55 + 0.45 * pul})`;
      ctx.beginPath(); ctx.moveTo(sx, sy - s * 1.8); ctx.quadraticCurveTo(sx, sy, sx + s * 1.8, sy); ctx.quadraticCurveTo(sx, sy, sx, sy + s * 1.8); ctx.quadraticCurveTo(sx, sy, sx - s * 1.8, sy); ctx.quadraticCurveTo(sx, sy, sx, sy - s * 1.8); ctx.fill();
      ctx.restore();
    }
  };
})();

/* ==========================================================================
   2. FIRST-VISIT TOUR (the story bubble; lowest priority: after the tutorial, chapter guides and Story.say lines)
   ========================================================================== */
const V6ETour = {
  STEPS: [
    { k: 'camera', text: '窗台上是外公的老相机，点一下就能拍照！' },
    { k: 'wardrobe', text: '门边的大衣柜里有好多衣服，可以给我换装、换毛色～' },
    { k: 'album', text: '书架上那本相册，收着我们拍的每一张照片。' },
  ],
  STEP_MS: 5200, SETTLE_MS: 1400,
  run: null, _homeSince: 0,
  due(gs = Game.state) { const v = V6E.ensure(gs); return !!(v && !v.hint && gs.story && gs.story.done && !(typeof Story !== 'undefined' && Story.active())); },
  /** The guide line for the story bubble right now (or null). */
  guide() {
    const gs = Game.state, H = Game.home, now = performance.now();
    const here = gs && Game.scene === 'home' && H && !Game._sleeping && !(typeof PhotoMode !== 'undefined' && PhotoMode.on) && !UIManager.active;
    if (!here) { if (Game.scene !== 'home') { this.run = null; this._homeSince = 0; } return null; }
    if (!this._homeSince) this._homeSince = now;
    if (!this.run) {
      if (!this.due(gs) || now - this._homeSince < this.SETTLE_MS) return null;
      this.start();
    }
    const r = this.run;
    if (now - r.t0 > this.STEP_MS) { this.next(); if (!this.run) return null; }
    const S = this.STEPS[this.run.i];
    if (!this.run.focused) { this.run.focused = true; H.focus(S.k); }
    return { who: 'cat', text: S.text, rect: H.targetRect(S.k), key: 'v6e-' + S.k, mood: 'happy', v6e: true };
  },
  start() {
    const v = V6E.ensure(); if (!v) return;
    v.hint = V6E.day();
    this.run = { i: 0, t0: performance.now(), focused: false };
    Game._requestAutosave?.();
  },
  next() {
    if (!this.run) return;
    this.run.i++; this.run.t0 = performance.now(); this.run.focused = false;
    if (this.run.i >= this.STEPS.length) this.run = null;
  },
  skip() { this.run = null; const v = V6E.ensure(); if (v && !v.hint) v.hint = V6E.day(); },
  /** The 「下一个 / 跳过」 row inside the bubble while the tour line is showing. */
  syncBtns() {
    const bub = typeof Story !== 'undefined' && Story._bub; if (!bub) return;
    let row = bub.querySelector('.v6e-tour-btns');
    const on = !bub.classList.contains('hidden') && String(Story._lastKey || '').startsWith('v6e-') && !!this.run;
    if (!on) { if (row) { row.remove(); bub.classList.remove('v6e-tour'); } return; }
    if (!row) {
      row = document.createElement('div'); row.className = 'v6e-tour-btns';
      row.innerHTML = '<span class="v6e-tour-dots"></span><button type="button" class="v6e-tb" data-a="skip">跳过</button><button type="button" class="v6e-tb v6e-tb-go" data-a="next"></button>';
      row.addEventListener('click', e => {
        const b = e.target.closest('[data-a]'); if (!b) return; e.stopPropagation();
        AudioManager.sfxButton?.();
        if (b.dataset.a === 'skip') this.skip(); else this.next();
      });
      for (const ev of ['pointerdown', 'mousedown', 'touchstart']) row.addEventListener(ev, e => e.stopPropagation(), { passive: true });
      (bub.querySelector('.stb-main') || bub).appendChild(row);
      bub.classList.add('v6e-tour');
    }
    const i = this.run.i, last = i >= this.STEPS.length - 1, go = row.querySelector('[data-a="next"]'), lbl = last ? '知道啦' : '下一个 ›';
    if (go.textContent !== lbl) go.textContent = lbl;
    const dots = row.querySelector('.v6e-tour-dots'), dk = String(i);
    if (dots.dataset.k !== dk) { dots.dataset.k = dk; dots.innerHTML = this.STEPS.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join(''); }
  },
};
(() => {
  if (typeof StoryChapters !== 'undefined' && StoryChapters.guide) {
    const og = StoryChapters.guide;
    StoryChapters.guide = function () { const g = og.apply(this, arguments); if (g) return g; try { return V6ETour.guide(); } catch (e) { console.warn('V6-E tour', e); return null; } };
  }
  if (typeof Story !== 'undefined' && Story._render) {
    const orr = Story._render;
    Story._render = function (g) { const r = orr.apply(this, arguments); try { V6ETour.syncBtns(); } catch (e) { /* the buttons are a bonus */ } return r; };
  }
})();

/* ==========================================================================
   3. UNLOCK GUIDE — a data table any module can extend:
     UnlockGuide.add({ id, order, icon, name,
       state(gs) → 'done' | 'progress' | 'locked',
       how(gs) → the unlock condition (friendly Chinese; string or function),
       progress(gs) → { label, cur, max } | string | null,
       next(gs) → one line "what to do now" (null = nothing to do) — feeds 「下一步做什么」,
       rank: number | (gs) → number (lower = more relevant; story-critical ≈ 10, side features ≈ 90),
       go(gs) → { label, fn } | null (an optional button) })
   ========================================================================== */
const UNLOCK_STATES = { done: '已解锁', progress: '进行中', locked: '未解锁' };
const UnlockGuide = {
  entries: [],
  add(e) {
    if (!e || !e.id) return null;
    const i = this.entries.findIndex(x => x.id === e.id);
    if (i >= 0) this.entries[i] = { ...this.entries[i], ...e }; else this.entries.push(e);
    this.entries.sort((a, b) => (a.order ?? 500) - (b.order ?? 500));
    return e;
  },
  remove(id) { this.entries = this.entries.filter(x => x.id !== id); },
  _v(f, gs, d = null) { try { return typeof f === 'function' ? f(gs) : (f ?? d); } catch (e) { console.warn('unlock guide', e); return d; } },
  /** Evaluate every entry against a game state. */
  list(gs = Game.state) {
    if (!gs) return [];
    return this.entries.map(e => {
      let st = this._v(e.state, gs, 'locked'); if (!UNLOCK_STATES[st]) st = 'locked';
      let pr = this._v(e.progress, gs, null); if (typeof pr === 'string') pr = { label: pr };
      return { id: e.id, icon: e.icon || 'star', name: e.name, state: st, how: String(this._v(e.how, gs, '') || ''), prog: pr,
        next: st === 'done' ? null : this._v(e.next, gs, null), rank: Number(this._v(e.rank, gs, 100)) || 100, go: this._v(e.go, gs, null) };
    });
  },
  /** The most relevant feature still to open: in-progress before locked, then by rank. */
  pick(gs = Game.state, list = this.list(gs)) {
    const c = list.filter(x => x.state !== 'done' && x.next);
    c.sort((a, b) => (a.state === 'progress' ? 0 : 1) - (b.state === 'progress' ? 0 : 1) || a.rank - b.rank);
    return c[0] || null;
  },
  counts(list) { return { done: list.filter(x => x.state === 'done').length, all: list.length }; },
  html(gs = Game.state) {
    const list = this.list(gs), nx = this.pick(gs, list), n = this.counts(list);
    const next = nx
      ? `<div class="ug-next"><div class="ug-next-k">${icon('star', 14)}下一步做什么</div>
          <div class="ug-next-b"><span class="ug-ic ug-${nx.state}">${icon(nx.icon, 22)}</span><div><b>${_esc(nx.name)}</b><p>${_esc(nx.next)}</p></div></div></div>`
      : `<div class="ug-next ug-next-all"><div class="ug-next-k">${icon('star', 14)}下一步做什么</div><div class="ug-next-b"><span class="ug-ic ug-done">${icon('trophy', 22)}</span><div><b>全部解锁啦！</b><p>去把图鉴写满、接研究所的传说委托，或者把水族馆经营到五星吧。</p></div></div></div>`;
    const rows = list.map(x => {
      const p = x.prog, pct = p && p.max ? Math.round(Math.min(1, (p.cur || 0) / p.max) * 100) : null;
      const bar = pct != null ? `<div class="ql-sbar ug-bar"><i style="width:${pct}%"></i></div>` : '';
      const go = x.go && x.go.fn ? `<button class="btn btn-sm ug-go" onclick="${x.go.fn}">${_esc(x.go.label)}</button>` : '';
      return `<div class="ug-row ug-${x.state}${nx && nx.id === x.id ? ' ug-pick' : ''}" data-ug="${_esc(x.id)}">
        <span class="ug-ic ug-${x.state}">${icon(x.icon, 20)}</span>
        <div class="ug-body"><div class="ug-head"><b>${_esc(x.name)}</b><span class="ug-st ug-st-${x.state}">${x.state === 'done' ? icon('check', 12) : x.state === 'locked' ? icon('lock', 12) : icon('time', 12)}${UNLOCK_STATES[x.state]}</span></div>
          ${p && p.label ? `<div class="ug-prog">${_esc(p.label)}</div>${bar}` : ''}
          <div class="ug-how">${_esc(x.how)}</div>${go}</div></div>`;
    }).join('');
    return `<div class="ql-wrap ug-wrap">${next}
      <div class="section-head">${icon('lock', 16)}功能解锁 <span class="ql-prog">${n.done}/${n.all}</span></div>
      <div class="ug-list">${rows}</div>
      <div class="ql-foot">${icon('time', 14)}今天是 ${Clock.longDateLabel()}</div></div>`;
  },
};

/* ---------- the built-in rows (conditions read from the real gating code; numbers from the data tables) ---------- */
(() => {
  const zone = id => (typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(z => z.id === id)) || null;
  const zname = id => zone(id)?.name || id;
  const zscore = id => zone(id)?.unlockScore ?? 0;
  const has = (gs, id) => (gs.unlockedZones || []).includes(id);
  const ch1 = gs => !!(gs.story && gs.story.done);
  const stage = (C, d = 'none') => { try { return typeof C !== 'undefined' && C ? C.stage() : d; } catch (e) { return d; } };
  const score = gs => Math.floor(gs.score || 0);
  const days = n => n <= 0 ? '今天' : n === 1 ? '明天' : `${n} 天后`;
  const canDive = gs => ch1(gs) || (typeof diveGear === 'function' && diveGear(gs).has);
  const seaZones = () => FISHING_ZONES.filter(z => z.id !== 'offshore' && !z.locked);

  UnlockGuide.add({
    id: 'zones', order: 10, icon: 'fishing', name: '钓鱼区域', rank: 30,
    state: gs => seaZones().every(z => has(gs, z.id)) ? 'done' : 'progress',
    how: gs => { // V7-G: each zone needs its story step AND its score
      const groups = {};
      for (const z of seaZones().filter(z => V7G.GATES[z.id]).sort((a, b) => a.unlockScore - b.unlockScore)) {
        const P = V7G.parts(z.id, gs), st = P.filter(p => p.k === 'story').map(p => p.label).join(' + '), sc = P.find(p => p.k === 'score');
        (groups[st] || (groups[st] = [])).push(sc ? `${z.name} ${sc.need}` : z.name);
      }
      const list = Object.entries(groups).map(([st, zs]) => `${st}：${zs.join(' · ')}`).join('；');
      return `新海域要跟着剧情走，剧情和探索分缺一不可（数字是要攒的探索分）。${list}。探索分主要靠钓到新鱼（越稀有越多），悬赏和拍新照片也加一点。`;
    },
    progress: gs => { const Z = seaZones(), n = Z.filter(z => has(gs, z.id)).length; return { label: `已解锁 ${n}/${Z.length} 片海域 · 探索分 ${score(gs)}`, cur: n, max: Z.length }; },
    next: gs => { // V7-G
      const z = V7G.nextZone(gs); if (!z) return null;
      if (!V7G.storyOk(z.id, gs)) return `「${z.name}」${V7G.lockText(z.id, gs)}。`;
      return `多去钓鱼攒探索分：再拿 ${Math.max(0, z.unlockScore - score(gs))} 分就能解锁「${z.name}」（${score(gs)}/${z.unlockScore}）。`;
    },
  });

  UnlockGuide.add({
    id: 'boat', order: 20, icon: 'boat', name: '小鲸号 / 远洋拖钓', rank: 10,
    state: gs => has(gs, 'offshore') ? 'done' : stage(typeof Chapter3 !== 'undefined' ? Chapter3 : null) !== 'none' ? 'progress' : 'locked',
    how: () => {
      const R = typeof CH3_REPAIR !== 'undefined' ? CH3_REPAIR : { coins: 800, scrap: 5, triggerDays: 3, triggerScore: 200, scrapZones: ['river', 'coastal'] };
      return `第三章「远洋」：完成第一章后，等第二章（海獭博士的第一个委托）完成 ${R.triggerDays} 天，或探索分第一次到 ${R.triggerScore}，铁钩船长就会捎来字条。去码头找他，凑齐修船费 ${R.coins} 金币、${R.scrap} 块漂流木（在${R.scrapZones.map(zname).join('、')}钓鱼时偶尔会挂上钩），再送船长一条鱼，小鲸号就修好了。修好后浅海滩涂和红树林马上开放；再攒到探索分 ${zscore('ocean')} 解锁「${zname('ocean')}」，就能开小鲸号去「${zname('offshore')}」拖钓（${zname('offshore')}只能靠小鲸号开放，光有探索分不行）。`;
    },
    progress: gs => {
      const g = stage(typeof Chapter3 !== 'undefined' ? Chapter3 : null), R = CH3_REPAIR;
      if (has(gs, 'offshore')) return { label: `${zname('offshore')}已开放，可以拖钓了` };
      if (g === 'none') {
        const dl = typeof Chapter3 !== 'undefined' ? Chapter3.daysLeft() : null;
        if (!ch1(gs)) return { label: '先完成第一章（新手引导）' };
        return { label: dl != null ? `第三章将在${days(dl)}开始 · 或探索分 ${score(gs)}/${R.triggerScore}` : `探索分 ${score(gs)}/${R.triggerScore}（或完成第二章后等 ${R.triggerDays} 天）`, cur: score(gs), max: R.triggerScore };
      }
      if (g === 'invited') return { label: '船长捎来字条：去码头找他' };
      if (g === 'repair') { const p = Chapter3.parts(); return { label: `修船：金币 ${p.coins}/${R.coins} · 漂流木 ${p.scrap}/${R.scrap} · 下酒菜 ${p.giftOk ? '✓' : '还没送'}`, cur: Chapter3.partsDone(), max: 3 }; }
      if (g === 'ready') return { label: '材料都凑齐了！回码头找船长下水', cur: 3, max: 3 };
      return { label: `小鲸号修好了！再解锁${zname('ocean')}就能拖钓（探索分 ${score(gs)}/${zscore('ocean')}）`, cur: score(gs), max: zscore('ocean') };
    },
    next: gs => {
      const g = stage(typeof Chapter3 !== 'undefined' ? Chapter3 : null), R = CH3_REPAIR;
      if (g === 'none') { if (!ch1(gs)) return '先跟着气泡提示完成第一章。'; const dl = Chapter3.daysLeft(); return dl != null ? `船长会在${days(dl)}捎来字条；探索分到 ${R.triggerScore} 会更早（现在 ${score(gs)}）。` : `完成海獭博士的第一个委托（第二章），或把探索分攒到 ${R.triggerScore}（现在 ${score(gs)}），船长就会来找你。`; }
      if (g === 'invited') return '船长捎来字条了：出门 → 镇上的赏金猎人小屋或码头，找铁钩船长。';
      if (g === 'repair') { const p = Chapter3.parts(); return !p.coinsOk ? `修小鲸号：去码头交修船费（还差 ${R.coins - p.coins} 金币）。` : !p.scrapOk ? `修小鲸号：在${R.scrapZones.map(zname).join('或')}钓鱼，还差 ${R.scrap - p.scrap} 块漂流木。` : '修小鲸号：送船长一条鱼当下酒菜（找他聊天 → 送礼）。'; }
      if (g === 'ready') return '修船材料齐了！回码头找船长，小鲸号要下水啦。';
      return `小鲸号修好了！再攒 ${Math.max(0, zscore('ocean') - score(gs))} 探索分解锁「${zname('ocean')}」，就能去远洋拖钓。`;
    },
  });

  UnlockGuide.add({
    id: 'dive', order: 30, icon: 'mask', name: '潜水', rank: 20,
    state: gs => canDive(gs) ? 'done' : 'locked',
    how: () => `完成第一章后就能潜水：出门 → 码头 → 海图上任意已解锁的海域点「潜水」（每次 ${typeof DIVE_COST !== 'undefined' ? DIVE_COST.stamina : 15} 体力）。第一次下水时铁钩船长会送你外公的潜水装备（商场也有卖）。修好小鲸号之后，船长会正式教你潜水，开启第四章「深蓝」：在海底找回外公的日记。`,
    progress: gs => {
      const g = stage(typeof Chapter4 !== 'undefined' ? Chapter4 : null), fr = ((gs.story && gs.story.dive && gs.story.dive.frags) || []).length, T = typeof DIVE_DIARY !== 'undefined' ? DIVE_DIARY.length : 10;
      if (!canDive(gs)) return { label: '先完成第一章（新手引导）' };
      if (g === 'invited') return { label: `第四章进行中：潜水找外公的日记（${fr}/${T} 页）`, cur: fr, max: T };
      if (g === 'done') return { label: `外公的日记 ${fr}/${T} 页`, cur: fr, max: T };
      return { label: `已经能潜水了 · 第四章「深蓝」在修好小鲸号后开始${fr ? ` · 日记 ${fr}/${T} 页` : ''}` };
    },
    next: () => '先跟着气泡提示完成第一章：钓到第一条鱼，把它放进鱼缸。',
  });

  UnlockGuide.add({
    id: 'bubble', order: 40, icon: 'bubble', name: '泡泡网 Lv1–3', rank: 35,
    state: gs => { const b = BubbleSkill.st(gs); return b.unlocked ? 'done' : (b.stage !== 'none' || has(gs, 'ocean')) ? 'progress' : 'locked'; },
    how: () => `在「${zname('ocean')}」潜水，循着鲸歌往右下方游，帮鲸婆婆剪开缠住小鲸的鬼网（剪 ${typeof WG_CUTS !== 'undefined' ? WG_CUTS : 5} 下）；再去「${zname('coastal')}」或「${zname('tropical')}」潜水，用相机拍 ${BUB.photosNeed} 种小鱼给她看，她就会教你「泡泡网」Lv1。用泡泡带回 ${BUB.lv2At} 条鱼升到 Lv2；带回 ${BUB.lv3At} 条后再去找她，学会 Lv3「泡泡螺旋」。（${zname('ocean')}${V7G.lockText('ocean', Game.state).replace(/（现在 \d+）| · .*$/g, '')}）`,
    progress: gs => {
      const b = BubbleSkill.st(gs);
      if (b.stage === 'master') return { label: `Lv3「泡泡螺旋」· 已带回 ${b.catches} 条`, cur: 3, max: 3 };
      if (b.unlocked && b.stage === 'spiral') return { label: `Lv${b.lv} · 鲸婆婆在${zname('ocean')}等你学「泡泡螺旋」`, cur: b.lv, max: 3 };
      if (b.unlocked && b.lv < 2) return { label: `Lv1 · 泡泡带回 ${b.catches}/${BUB.lv2At} 条 → Lv2`, cur: b.catches, max: BUB.lv2At };
      if (b.unlocked) return { label: `Lv2 · 泡泡带回 ${b.catches}/${BUB.lv3At} 条 → 再找鲸婆婆学 Lv3`, cur: b.catches, max: BUB.lv3At };
      if (b.stage === 'show') return { label: '照片拍齐了！拿给鲸婆婆看', cur: 2, max: 3 };
      if (b.stage === 'photos') return { label: `给鲸婆婆的小鱼照片 ${b.photos.length}/${BUB.photosNeed}`, cur: b.photos.length, max: BUB.photosNeed };
      if (has(gs, 'ocean')) return { label: `${zname('ocean')}已开放：去那里潜水，找到被困住的小鲸`, cur: 0, max: 3 };
      return { label: `${zname('ocean')}：${V7G.lockShort('ocean', gs)} · 探索分 ${score(gs)}/${zscore('ocean')}`, cur: score(gs), max: zscore('ocean') }; // V7-G
    },
    next: gs => {
      const b = BubbleSkill.st(gs);
      if (!has(gs, 'ocean') && b.stage === 'none') return `解锁「${zname('ocean')}」${V7G.lockText('ocean', gs)}。那里藏着鲸婆婆。`; // V7-G
      if (!canDive(gs)) return '先完成第一章，才能去潜水。';
      if (b.stage === 'none') return `去码头，在海图的「${zname('ocean')}」点「潜水」，循着鲸歌往右下方游，帮被鬼网缠住的小鲸剪开网。`;
      if (b.stage === 'photos') return `去「${zname('coastal')}」或「${zname('tropical')}」潜水，用相机拍小鱼给鲸婆婆看（${b.photos.length}/${BUB.photosNeed} 种）。`;
      if (b.stage === 'show') return `照片拍齐了！去「${zname('ocean')}」潜水，游到鲸婆婆身边。`;
      return null;
    },
  });

  UnlockGuide.add({
    id: 'breed', order: 50, icon: 'breed', name: '繁育室', rank: 70, state: () => 'done',
    how: '一开始就能用：在菜单「繁育」里，从鱼缸选一条雄鱼(♂)和一条雌鱼(♀)送进繁育室（两条都要长到「小鱼」阶段）。它们第二天早上产卵，孵出的鱼苗喂 5 次丰年虾就长大。',
    progress: gs => { const n = (gs.stats && gs.stats.bred) || 0; return { label: n ? `已经培育出 ${n} 条鱼宝宝` : '还没有培育过鱼宝宝' }; },
  });

  UnlockGuide.add({
    id: 'lab', order: 60, icon: 'flask', name: '海洋研究所（实验室）', rank: 70, state: () => 'done',
    how: '一开始就开着：镇上的「海洋研究所」里，海獭博士每周发布「梦想鱼委托」——按要求繁育出鱼交给他，换金币和珍珠；「基因图鉴」记下你发现的每一种性状。第一章完成后的第二天，博士会写信请你过去（第二章）。',
    progress: gs => { const c = gs.story && gs.story.ch2; return { label: c && c.stage === 'done' ? '第二章完成 · 每周来接新委托' : c ? '第二章进行中：繁育一条第 2 代的鱼交给博士' : '第一章完成后的第二天会收到博士的信' }; },
  });

  UnlockGuide.add({
    id: 'expo', order: 70, icon: 'people', name: '水族馆（对外开张）', rank: 60,
    state: gs => { if (typeof Expo === 'undefined') return 'locked'; if (Expo.isOpen(gs)) return 'done'; return Expo.requirements(gs).some(r => r.ok) ? 'progress' : 'locked'; },
    how: () => `把家里的鱼缸经营成真正的水族馆：鱼缸评到 ${EXPO.NEED_STARS}★（或赢下第五章「评比之夜」）、鱼缸里至少有 ${EXPO.NEED_FISH} 条鱼、准备好 ${EXPO.OPEN_COST} 金币翻修费，然后去「鱼缸 → 展馆」开张。开张后有游客门票、纪念品店和咖啡馆收入。`,
    progress: gs => {
      if (Expo.isOpen(gs)) return { label: `${Expo.displayName(gs)} 营业中 · 口碑 ${Math.round(gs.expo.rep || 0)}` };
      const R = Expo.requirements(gs);
      return { label: R.map(r => `${r.ok ? '✓' : '·'} ${r.id === 'stars' ? `鱼缸 ${r.cur}/${EXPO.NEED_STARS}★` : r.id === 'fish' ? `鱼 ${r.cur}/${EXPO.NEED_FISH}` : `金币 ${r.cur}/${EXPO.OPEN_COST}`}`).join('  '), cur: R.filter(r => r.ok).length, max: R.length };
    },
    next: gs => {
      const R = Expo.requirements(gs), miss = R.find(r => !r.ok);
      if (!miss) return '条件都满足了！去「鱼缸 → 展馆」让水族馆开张吧。';
      if (miss.id === 'stars') return `让鱼缸评到 ${EXPO.NEED_STARS}★：多放鱼、摆装饰、把鱼喂饱哄开心（现在 ${miss.cur}）。`;
      if (miss.id === 'fish') return `鱼缸里再放几条鱼（${miss.cur}，要 ${EXPO.NEED_FISH} 条）。`;
      return `攒够 ${EXPO.OPEN_COST} 金币翻修费（现在 ${miss.cur}）。`;
    },
  });

  UnlockGuide.add({
    id: 'voyage', order: 80, icon: 'anchor', name: '远航航线', rank: 50,
    state: gs => {
      if (typeof Voyage === 'undefined' || !Boat.repaired(gs) || !has(gs, 'offshore')) return 'locked';
      const open = VOYAGE_ROUTES.filter(r => Voyage.isUnlocked(r.id, gs) || Voyage.reqs(r, gs).every(q => q.ok)).length;
      return open >= VOYAGE_ROUTES.length ? 'done' : 'progress';
    },
    how: gs => {
      const rs = VOYAGE_ROUTES.filter(r => Object.keys(r.req || {}).length).map(r => `${r.name}（${Voyage.reqs(r, gs).map(q => q.label).join('、')}）`).join('；');
      return `修好小鲸号、开放「${zname('offshore')}」后，在赏金猎人小屋的「小鲸号船坞」或拖钓出发卡片上打开「远航海图」。升级小鲸号、多跑远洋拖钓、多收集图鉴，就能开放新航线：${rs}。`;
    },
    progress: gs => {
      if (!Boat.repaired(gs) || !has(gs, 'offshore')) return { label: '先修好小鲸号、开放远洋渔场' };
      const open = VOYAGE_ROUTES.filter(r => Voyage.isUnlocked(r.id, gs) || Voyage.reqs(r, gs).every(q => q.ok));
      const nx = VOYAGE_ROUTES.find(r => !open.includes(r));
      const miss = nx ? Voyage.reqs(nx, gs).filter(q => !q.ok).map(q => `${q.label} ${q.cur}/${q.need}`).join('、') : '';
      return { label: `航线 ${open.length}/${VOYAGE_ROUTES.length}${nx ? ` · 下一条「${nx.name}」还差：${miss}` : ''}`, cur: open.length, max: VOYAGE_ROUTES.length };
    },
    next: gs => {
      if (!Boat.repaired(gs) || !has(gs, 'offshore')) return null;
      const nx = VOYAGE_ROUTES.find(r => !(Voyage.isUnlocked(r.id, gs) || Voyage.reqs(r, gs).every(q => q.ok))); if (!nx) return null;
      return `开放「${nx.name}」：${Voyage.reqs(nx, gs).filter(q => !q.ok).map(q => `${q.label}（${q.cur}/${q.need}）`).join('、')}。船坞在赏金猎人小屋。`;
    },
  });

  UnlockGuide.add({
    id: 'harbor', order: 90, icon: 'lighthouse', name: '猫邻港湾', rank: 45,
    state: gs => { if (typeof Harbor === 'undefined') return 'locked'; const h = gs.harbor; return h && h.intro ? 'done' : Harbor.introDue(gs) ? 'progress' : 'locked'; },
    how: '完成第一章后的第二天起，去镇上（城市地图）逛逛，港湾的小帆会跑来找你——之后城市地图上就多了「猫邻港湾」，住着五只猫邻居。（如果正有章节邀请在等你，他会晚一两天再来。）',
    progress: gs => {
      const h = gs.harbor;
      if (h && h.intro) return { label: `认识了 ${HARBOR_IDS.filter(id => h.cats[id] && h.cats[id].met).length}/${HARBOR_IDS.length} 位邻居` };
      if (Harbor.introDue(gs)) return { label: '小帆在镇上找你！去城市地图逛逛' };
      if (!ch1(gs)) return { label: '先完成第一章（新手引导）' };
      return { label: '明天去镇上逛逛' };
    },
    next: gs => Harbor.introDue(gs) ? '去镇上（城市地图）逛逛，港湾的小帆正在找你！' : ch1(gs) ? '明天去镇上逛逛，会有新朋友来找你。' : null,
  });

  UnlockGuide.add({
    id: 'market', order: 100, icon: 'market', name: '港湾集市', rank: 90,
    state: gs => gs.harbor && gs.harbor.intro ? 'done' : 'locked',
    how: () => `每周六 ${String(HARBOR_MARKET.open).padStart(2, '0')}:00–${HARBOR_MARKET.close}:00，猫邻港湾的栈桥上摆出集市：浪伯的鱼饵、颜颜的画、酥饼的小吃、页先生的种子，小帆还会高价收鱼。先认识港湾的邻居才能去。`,
    progress: gs => {
      if (!(gs.harbor && gs.harbor.intro)) return { label: '先解锁猫邻港湾' };
      if (Harbor.marketOpen()) return { label: '今天开市中！' };
      const d = V6E.day(), wd = (d - 1) % 7; let n = (HARBOR_MARKET_WEEKDAY - wd + 7) % 7;
      if (n === 0 && Clock.state().minute / 60 >= HARBOR_MARKET.close) n = 7;
      return { label: n === 0 ? `今天 ${String(HARBOR_MARKET.open).padStart(2, '0')}:00 开市` : `下次集市：周六（${days(n)}）` };
    },
    next: () => '先解锁猫邻港湾（见上面）。',
  });

  UnlockGuide.add({
    id: 'invite', order: 110, icon: 'heart', name: '邀请邻居钓鱼', rank: 95,
    state: gs => { if (typeof Harbor === 'undefined' || !(gs.harbor && gs.harbor.intro)) return 'locked'; return HARBOR_IDS.some(id => Harbor.hearts(id).lv >= HARBOR_COMPANION_HEARTS) ? 'done' : 'progress'; },
    how: () => `每天和港湾的邻居聊聊天、送他们喜欢的东西，好感到 ${HARBOR_COMPANION_HEARTS} 心后就能邀请TA陪你钓鱼（每天约一位）：TA会坐在码头上陪你，还会带来各自的小加成。`,
    progress: gs => {
      if (!(gs.harbor && gs.harbor.intro)) return { label: '先解锁猫邻港湾' };
      let best = null; for (const id of HARBOR_IDS) { const h = Harbor.hearts(id); if (!best || h.lv > best.lv) best = { id, lv: h.lv }; }
      return { label: `好感最高：${Harbor.name(best.id)} ${best.lv}/${HARBOR_COMPANION_HEARTS} 心`, cur: Math.min(best.lv, HARBOR_COMPANION_HEARTS), max: HARBOR_COMPANION_HEARTS };
    },
    next: gs => gs.harbor && gs.harbor.intro ? `去猫邻港湾找邻居聊天、送礼，好感到 ${HARBOR_COMPANION_HEARTS} 心就能约TA钓鱼。` : null,
  });

  const ICE = typeof EVG_FESTIVALS !== 'undefined' ? EVG_FESTIVALS.icefest : null;
  UnlockGuide.add({
    id: 'icefish', order: 120, icon: 'winter', name: '冰钓', rank: 80,
    state: gs => has(gs, 'polar') ? 'done' : 'locked',
    how: () => `冬天去「${zname('polar')}」钓鱼就是冰钓：先凿个冰洞，蓄力决定下钩有多深，冷水鱼特别爱咬钩。${zname('polar')}${V7G.lockText('polar', Game.state).replace(/（现在 \d+）| · .*$/g, '')}${ICE ? `；冬季${ICE.name}（冬 ${ICE.from}–${ICE.to} 日）期间，没解锁也能坐节日船去` : ''}。`,
    progress: gs => {
      const se = getCurrentSeason(), sn = SEASON_CONFIG[se] ? SEASON_CONFIG[se].name : se;
      if (!has(gs, 'polar')) return { label: `${zname('polar')}：${V7G.lockShort('polar', gs)} · 探索分 ${score(gs)}/${zscore('polar')}`, cur: score(gs), max: zscore('polar') }; // V7-G
      return { label: se === 'winter' ? '现在是冬天，极地冰川结冰了，可以冰钓！' : `冬天才会结冰（现在是${sn}季）` };
    },
    next: gs => `解锁「${zname('polar')}」${V7G.lockText('polar', gs)}，冬天去那里冰钓。`, // V7-G
  });

  UnlockGuide.add({
    id: 'night', order: 130, icon: 'night', name: '夜钓', rank: 85, state: () => 'done',
    how: '晚上 19:00 以后出海钓鱼就是夜钓：团子提着灯笼，浮漂会发光，鳗鲡、鲶鱼、带鱼、灯笼鱼这些夜里才爱出来的鱼更容易上钩。记得 02:00 前回家睡觉！',
    progress: () => { const m = Clock.state().minute; return { label: (m >= 1140 || m < CLOCK_DAY_START) ? '现在就是夜里，出海试试！' : `现在 ${Clock.hhmm()}，19:00 天黑` }; },
  });

  UnlockGuide.add({
    id: 'festival', order: 140, icon: 'lantern', name: '节日', rank: 85, state: () => 'done',
    how: () => `每个季节都有节日：${Object.values(EVG_FESTIVALS).map(f => `${f.name}（${SEASON_CONFIG[f.season].name} ${f.from}–${f.to} 日）`).join('、')}。节日那几天去参加，有限定奖励和节日服装。`,
    progress: () => {
      const u = typeof GameEvents !== 'undefined' ? GameEvents.upcoming() : null; if (!u) return null;
      return { label: u.inDays === 0 ? `${u.fest.name}正在进行！` : `下一个：${u.fest.name}（${days(u.inDays)}）` };
    },
  });

  UnlockGuide.add({
    id: 'wardrobe', order: 150, icon: 'hanger', name: '衣柜 · 相册 · 相机', rank: 99, state: () => 'done',
    how: '一开始就能用：家里门边的大衣柜可以换装、换毛色；书架上的相册收着你拍的照片；窗台上的老相机可以拍照（在家、鱼缸、钓鱼、潜水时，右上角的「相机」按钮也能拍）。新衣服来自商场的「服饰」、节日、成就和委托板。',
    progress: gs => {
      let own = 0, all = 0, ph = 0;
      try { const w = Wardrobe.w(gs); all = WARDROBE_ITEMS.length; own = WARDROBE_ITEMS.filter(i => w && w.owned[i.id]).length; } catch (e) { /* */ }
      try { ph = Album.count(); } catch (e) { /* */ }
      return { label: `衣服 ${own}/${all} 件 · 相册 ${ph} 张照片`, cur: own, max: all || 1 };
    },
    go: () => typeof WardrobeUI !== 'undefined' ? { label: '打开衣柜', fn: 'WardrobeUI.open()' } : null,
  });
})();

/* ---------- the quest log gets two tabs: 剧情任务 · 解锁指南 ---------- */
(() => {
  if (typeof QuestLog === 'undefined') return;
  QuestLog.tab = 'story';
  QuestLog.setTab = function (t) {
    this.tab = t === 'guide' ? 'guide' : 'story';
    AudioManager.sfxButton?.();
    const el = UIManager._c?.('quest'); if (el) el.scrollTop = 0;
    UIManager.refresh('quest', true);
  };
  const oh = QuestLog.html;
  QuestLog.html = function () {
    const gs = Game.state, list = UnlockGuide.list(gs), n = UnlockGuide.counts(list), g = this.tab === 'guide';
    const tabs = `<div class="v6e-qtabs" role="tablist">
      <button class="v6e-qtab${g ? '' : ' on'}" role="tab" aria-selected="${!g}" onclick="QuestLog.setTab('story')">${icon('quest', 16)}<span>剧情任务</span></button>
      <button class="v6e-qtab${g ? ' on' : ''}" role="tab" aria-selected="${g}" onclick="QuestLog.setTab('guide')">${icon('lock', 16)}<span>解锁指南</span><small>${n.done}/${n.all}</small></button></div>`;
    return tabs + (g ? UnlockGuide.html(gs) : oh.apply(this, arguments));
  };
  // the panel closes → back on the story tab next time (the story is what usually changed)
  const oc = UIManager.closePanel;
  UIManager.closePanel = function () { const was = this.active; const r = oc.apply(this, arguments); if (was === 'quest') QuestLog.tab = 'story'; return r; };
})();

/* ==========================================================================
   4. NOTICES — diving (chapter 4) and 鲸婆婆's quest
   ========================================================================== */
const V6ENotice = {
  _quiet() {
    if (!Game.state || Game._sleeping || Game.scene === 'dive' || Game.scene === 'fishing') return false;
    if (typeof StoryChapters !== 'undefined' && StoryChapters.modalOpen()) return false;
    if (document.getElementById('title-screen') && !document.getElementById('title-screen').classList.contains('hidden')) return false;
    return true;
  },
  /** Chapter 4 started: once the captain's card is put away, say where diving happens. */
  dive() {
    const v = V6E.ensure(); if (!v || v.notes.dive) return;
    v.notes.dive = V6E.day(); Game._requestAutosave?.();
    let tries = 0;
    const go = () => {
      if (!Game.state) return;
      if (!this._quiet() && tries++ < 40) { setTimeout(go, 700); return; }
      Game.notify('🤿 潜水解锁啦！出门 → 码头 → 海图上任意海域点「潜水」下水，找外公的铁皮盒子（任务日志 ·「解锁指南」有说明）', 'achievement');
    };
    setTimeout(go, 1200);
  },
  /** 开放海洋 is open, the calf not yet freed, and diving is possible: point the way to 鲸婆婆 once. */
  whale() {
    const gs = Game.state, v = V6E.ensure(gs); if (!v || v.notes.whale || typeof BubbleSkill === 'undefined') return false;
    const b = BubbleSkill.st(gs);
    if (b.stage !== 'none' || !(gs.unlockedZones || []).includes('ocean')) return false;
    if (!(gs.story && gs.story.done) && !(typeof diveGear === 'function' && diveGear(gs).has)) return false;
    if (!this._quiet()) return false;
    v.notes.whale = V6E.day(); Game._requestAutosave?.();
    const z = (typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(x => x.id === 'ocean')?.name) || '开放海洋';
    Game.notify(`🐋 ${z}深处传来低沉的鲸歌……好像有谁被困住了。去码头，在海图的「${z}」点「潜水」，循着歌声往右下方游（任务日志里有说明）`, 'achievement');
    return true;
  },
};
(() => {
  if (typeof Chapter4 !== 'undefined' && Chapter4.maybeStart) {
    const om = Chapter4.maybeStart;
    Chapter4.maybeStart = function () { const r = om.apply(this, arguments); if (r) try { V6ENotice.dive(); } catch (e) { /* */ } return r; };
    // the quest log's chapter-4 card says where to go (QuestLog.ch4 reads Chapter4.questInfo when it exists)
    if (!Chapter4.questInfo) Chapter4.questInfo = function () {
      if (!this.active()) return null;
      const gs = Game.state, d = (gs.story && gs.story.dive) || {}, fr = (d.frags || []).length;
      return { status: 'active', objective: '去码头，在海图上任意海域点「潜水」下水，在海底找外公的铁皮盒子（日记）。',
        steps: [{ icon: 'mask', label: '在海图上点「潜水」下水', done: (d.dives || 0) > 0, note: (d.dives || 0) > 0 ? '' : '出门 → 码头 → 海图，每片海域下面都有「潜水」' },
          { icon: 'codex', label: '找到外公日记的第一页', done: fr > 0, note: fr ? '' : '铁皮盒子藏在海底，靠近会闪光' }],
        tip: '氧气条快用完时就浮上去换气，别逞强！' };
    };
  }
  if (typeof GameBus !== 'undefined') {
    GameBus.on('scene', sc => { V6ETour._homeSince = 0; if (sc !== 'home') V6ETour.run = null; });
    GameBus.on('scene', () => setTimeout(() => { try { V6ENotice.whale(); } catch (e) { /* */ } }, 1500));
    GameBus.on('day:start', () => setTimeout(() => { try { V6ENotice.whale(); } catch (e) { /* */ } }, 4000));
  }
  setInterval(() => { try { if (Game.state) V6ENotice.whale(); } catch (e) { /* */ } }, 5000);
})();
