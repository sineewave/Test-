// V6-E playtest — the home furniture entrances (wardrobe / bookshelf album / windowsill camera), the one-time
// furniture tour in the story bubble, the quest log's 「解锁指南」 tab (states at a fresh / mid / late game, the
// 「下一步做什么」 pick, UnlockGuide.add) and the diving / 鲸婆婆 notices.
// Usage: node tools/playtests/guide/playtest.js [phone|ipad_p|ipad_l|desktop|all]
// Screenshots: .smoke/playtests/guide/ (or $GUIDE_SHOTS)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.GUIDE_SHOTS || path.join(ROOT, '.smoke/playtests/guide')) + '/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, arg) => p.evaluate(fn, arg);
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent },
  ipad_p: { ...devices['iPad Air'], viewport: { width: 820, height: 1180 } },
  ipad_l: { ...devices['iPad Air'], viewport: { width: 1180, height: 820 } },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};

async function boot(b, kind) {
  const ctx = await b.newContext(SIZES[kind]);
  const p = await ctx.newPage(); p.errs = []; p.touch = !!SIZES[kind].hasTouch;
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) p.errs.push('console: ' + m.text()); });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  return p;
}
const clean = p => E(p, () => {
  UIManager.p5CloseModal(true); try { StoryTalk.close?.(true); } catch (e) { /* */ }
  if (UIManager.active) UIManager.closePanel(true);
  document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = []; UIManager.placeToasts?.();
  GameEvents.hideBanner?.(); if (Story._sayG) Story._sayG.until = 0;
});
/** The standard test boot. tour: leave the furniture tour due (else it is marked as seen). */
async function fresh(p, tour) {
  await E(p, tour => {
    localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua');
    if (!tour) Game.state.v6e.hint = 1;
    window.__notes = []; if (!Game._v6eSpy) { Game._v6eSpy = true; const o = Game.notify; Game.notify = function (m, t) { window.__notes.push(String(m)); return o.apply(this, arguments); }; }
  }, !!tour);
  await W(p, 900);
  await clean(p);
}
/** Park 团子 in the middle of the room so a tap never lands on the cat. */
const parkCat = p => E(p, () => { const c = Game.home.cat; c.state = 'idle'; c.x = c.tx = 640; c.until = 999; c.poseT = 0; c.cb = null; });
/** Client-space centre of a home target after panning to it. */
async function targetPoint(p, k) {
  await E(p, k => Game.home.focus(k), k); await W(p, 1500);
  return E(p, k => {
    const r = Game.home.targetRect(k), c = Game.canvas.getBoundingClientRect();
    const x = c.left + r.x + r.w / 2, y = c.top + r.y + r.h / 2, el = document.elementFromPoint(x, y);
    return { x, y, onCanvas: el === Game.canvas, by: el ? (el.id || el.className || el.tagName) : null, vis: x > 0 && x < innerWidth && y > 0 && y < innerHeight };
  }, k);
}
async function tap(p, x, y) { if (p.touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); }

/* ======================= 1. furniture entrances ======================= */
async function t1(p, K) {
  await fresh(p);
  await E(p, () => Game.switchScene('home')); await W(p, 700);
  await parkCat(p);
  const g0 = await E(p, () => ['wardrobe', 'album', 'camera'].map(k => V6E.glow(k)));
  ok(g0.every(Boolean), `${K} 1: all three pieces glow before they have been opened (${g0})`);
  for (const [k, check] of [['wardrobe', 'UIManager.active === "wardrobe"'], ['album', 'UIManager.active === "album"'], ['camera', 'PhotoMode.on']]) {
    await parkCat(p);
    const pt = await targetPoint(p, k);
    ok(pt.vis && pt.onCanvas, `${K} 1: the ${k} is on screen after panning and nothing covers it (${pt.by})`);
    await tap(p, pt.x, pt.y); await W(p, 500);
    const opened = await E(p, c => !!eval(c), check);
    ok(opened, `${K} 1: tapping the ${k} opens it`);
    await E(p, () => { if (PhotoMode.on) PhotoMode.exit(); if (UIManager.active) UIManager.closePanel(); }); await W(p, 900);
  }
  const g1 = await E(p, () => ({ glow: ['wardrobe', 'album', 'camera'].map(k => V6E.glow(k)), used: Object.keys(Game.state.v6e.used).sort().join(',') }));
  ok(g1.glow.every(x => !x) && g1.used === 'album,camera,wardrobe', `${K} 1: once opened the glow stops and the save remembers it (${JSON.stringify(g1)})`);
  // the dock shortcuts are still there
  const dock = await E(p, () => ['wardrobe', 'album', 'camera'].map(a => { const b = document.querySelector(`#v4d-dock [data-a="${a}"]`); return !!b && b.getClientRects().length > 0; }));
  ok(dock.every(Boolean), `${K} 1: the right-edge 衣柜 / 相册 / 相机 shortcuts stay`);
  // labels: no two chips overlap, none overlaps another target's furniture box (room units)
  const lab = await E(p, () => {
    const H = Game.home, G = H._geo(), sc = 1 / Math.max(0.75, G.s), c = H.ctx; c.save(); c.font = `700 13px ${_FISH_UI_FONT}`;
    const R = Object.entries(HOME_TARGETS).map(([k, T]) => { const w = (c.measureText(T.label).width + 22) * sc, h = 24 * sc, cx = T.x + T.w / 2, cy = T.ly ?? T.y - 16; return { k, l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 }; });
    c.restore();
    const bad = []; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j]; if (a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t) bad.push(a.k + '/' + b.k); }
    return bad;
  });
  ok(!lab.length, `${K} 1: room label chips never overlap (${lab.join(' ') || 'none'})`);
  if (!p.touch) {
    const pt = await targetPoint(p, 'wardrobe'); await p.mouse.move(pt.x, pt.y); await W(p, 200);
    ok(await E(p, () => Game.home.hover === 'wardrobe'), `${K} 1: hovering the wardrobe highlights its label`);
    await p.mouse.move(5, 5);
  }
  // the album cover shows the newest photo
  await E(p, () => { const c = document.createElement('canvas'); c.width = 80; c.height = 60; const x = c.getContext('2d'); x.fillStyle = '#e0483c'; x.fillRect(0, 0, 80, 60); Album.add({ src: c.toDataURL('image/jpeg'), w: 80, h: 60, kind: 'test', label: 'test', ts: Date.now() }); });
  const cover = await p.waitForFunction(() => V6E.glow('album') && !!Game.home._v6eAlbumImg(), null, { timeout: 4000, polling: 100 }).then(() => true).catch(() => false); // the JPEG decodes async
  ok(cover, `${K} 1: a new photo puts it on the album cover and makes the album glow again`);
  // screenshots: day + night, nook + windowsill
  if (K !== 'ipad_l') {
    await clean(p);
    for (const [tag, m] of [['day', 600], ['night', 1290]]) {
      await E(p, m => { Game.state.clock.minute = m; const c = Game.home.cat; c.x = c.tx = -40; c.state = 'idle'; c.until = 999; }, m);
      await E(p, () => Game.home.focus('album')); await W(p, 1600);
      await p.screenshot({ path: `${OUT}${K}_home_${tag}_nook.png` });
      await E(p, () => { const c = Game.home.cat; c.x = c.tx = 520; }); await E(p, () => Game.home.focus('camera')); await W(p, 1600);
      await p.screenshot({ path: `${OUT}${K}_home_${tag}_window.png` });
    }
    await E(p, () => { Game.state.clock.minute = 600; });
  }
}

/* ======================= 2. first-visit tour ======================= */
async function t2(p, K) {
  await fresh(p, true);
  ok(await E(p, () => Game.state.v6e.hint === 0 && V6ETour.due()), `${K} 2: the tour is due after the tutorial`);
  await E(p, () => Game.switchScene('home'));
  const shown = await p.waitForFunction(() => String(Story._lastKey).startsWith('v6e-camera') && !Story._bub.classList.contains('hidden'), null, { timeout: 6000 }).then(() => true).catch(() => false);
  ok(shown, `${K} 2: the first visit home shows the tour bubble pointing at the camera`);
  await W(p, 500);
  const ui = await E(p, () => {
    const ring = document.getElementById('story-ring'), rr = ring.getBoundingClientRect(), t = Game.home.targetRect('camera'), c = Game.canvas.getBoundingClientRect();
    const cx = c.left + t.x + t.w / 2, cy = c.top + t.y + t.h / 2;
    const bub = Story._bub, br = bub.getBoundingClientRect(), txt = bub.querySelector('.stb-text').getBoundingClientRect();
    const under = document.elementFromPoint(txt.left + 8, txt.top + txt.height / 2);
    const btns = [...bub.querySelectorAll('.v6e-tb')].map(b => { const r = b.getBoundingClientRect(); return { a: b.dataset.a, hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b, h: r.height }; });
    return { ringOn: !ring.classList.contains('hidden') && cx >= rr.left && cx <= rr.right && cy >= rr.top && cy <= rr.bottom,
      inView: br.left >= 0 && br.right <= innerWidth && br.top >= 0 && br.bottom <= innerHeight, passThrough: !bub.contains(under), btns, hint: Game.state.v6e.hint };
  });
  ok(ui.ringOn, `${K} 2: the ring circles the camera`);
  ok(ui.inView, `${K} 2: the bubble is fully on screen`);
  ok(ui.passThrough, `${K} 2: the bubble text lets taps through (never blocks the room)`);
  ok(ui.btns.length === 2 && ui.btns.every(b => b.hit && b.h >= 30), `${K} 2: 「跳过」 and 「下一个」 are tappable (${JSON.stringify(ui.btns)})`);
  ok(ui.hint > 0, `${K} 2: showing it records the save field`);
  if (K !== 'ipad_l') await p.screenshot({ path: `${OUT}${K}_tour_camera.png` });
  if (p.touch) { const r = await E(p, () => { const b = document.querySelector('.v6e-tb-go').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }); await p.touchscreen.tap(r.x, r.y); }
  else await p.click('.v6e-tb-go');
  const next = await p.waitForFunction(() => String(Story._lastKey).startsWith('v6e-wardrobe'), null, { timeout: 2500 }).then(() => true).catch(() => false);
  ok(next, `${K} 2: 「下一个」 moves on to the wardrobe`);
  await W(p, 1500);
  const wv = await E(p, () => { const t = Game.home.targetRect('wardrobe'); return t.x + t.w / 2 > 0 && t.x + t.w / 2 < Game.canvas.logicalW; });
  ok(wv, `${K} 2: the room pans so the wardrobe is on screen`);
  if (K !== 'ipad_l') await p.screenshot({ path: `${OUT}${K}_tour_wardrobe.png` });
  // auto-advance to the album, then skip
  const alb = await p.waitForFunction(() => String(Story._lastKey).startsWith('v6e-album'), null, { timeout: 7000 }).then(() => true).catch(() => false);
  ok(alb, `${K} 2: it moves on to the album by itself`);
  await E(p, () => document.querySelector('.v6e-tb[data-a="skip"]').click()); await W(p, 300);
  ok(await E(p, () => !V6ETour.run && (Story._bub.classList.contains('hidden') || !String(Story._lastKey).startsWith('v6e-')) && !document.querySelector('.v6e-tour-btns')), `${K} 2: 「跳过」 ends it and removes the buttons`);
  // never again: leave and come back, then save → load
  await E(p, () => Game.switchScene('city')); await W(p, 400); await E(p, () => Game.switchScene('home')); await W(p, 2600);
  ok(await E(p, () => !String(Story._lastKey).startsWith('v6e-') && !V6ETour.run), `${K} 2: coming home again shows no tour`);
  await E(p, () => { Game._autosave(); Game.loadSave(1); }); await W(p, 1500);
  await clean(p); await E(p, () => Game.switchScene('home')); await W(p, 2600);
  const after = await E(p, () => ({ hint: Game.state.v6e.hint, key: String(Story._lastKey) }));
  ok(after.hint > 0 && !after.key.startsWith('v6e-'), `${K} 2: after save / load it stays seen (${JSON.stringify(after)})`);
  if (K === 'desktop') {
    // an old save without the field gets the tour once
    await E(p, () => { const all = JSON.parse(localStorage.getItem('aquaworld_saves')); delete all[1].data.v6e; localStorage.setItem('aquaworld_saves', JSON.stringify(all)); Game.loadSave(1); window.__due = Game.state.v6e && Game.state.v6e.hint === 0 && V6ETour.due(); });
    await E(p, () => { UIManager.p5CloseModal(true); if (Game.scene !== 'home') Game.switchScene('home'); });
    const old = await p.waitForFunction(() => String(Story._lastKey).startsWith('v6e-'), null, { timeout: 6000 }).then(() => true).catch(() => false);
    ok(await E(p, () => window.__due) && old, `${K} 2: an old save (no v6e field) loads with the tour due, and it plays once`);
    await E(p, () => V6ETour.skip());
  }
}

/* ======================= 3. the unlock guide ======================= */
const FRESH = { zones: 'progress', boat: 'locked', dive: 'done', bubble: 'locked', breed: 'done', lab: 'done', expo: 'locked', voyage: 'locked', harbor: 'locked', market: 'locked', invite: 'locked', icefish: 'locked', night: 'done', festival: 'done', wardrobe: 'done' };
const MID = { zones: 'progress', boat: 'progress', dive: 'done', bubble: 'progress', breed: 'done', lab: 'done', expo: 'progress', voyage: 'locked', harbor: 'done', market: 'done', invite: 'progress', icefish: 'done', night: 'done', festival: 'done', wardrobe: 'done' };
const LATE = Object.fromEntries(Object.keys(FRESH).map(k => [k, 'done']));
async function openGuide(p) {
  await E(p, () => { UIManager.openPanel('quest'); QuestLog.setTab('guide'); }); await W(p, 500);
}
async function domStates(p) {
  return E(p, () => Object.fromEntries([...document.querySelectorAll('#panel-quest .ug-row')].map(r => [r.dataset.ug, ['done', 'progress', 'locked'].find(s => r.classList.contains('ug-' + s))])));
}
const diff = (got, want) => Object.keys(want).filter(k => got[k] !== want[k]).map(k => `${k}:${got[k]}≠${want[k]}`);
async function t3(p, K) {
  await fresh(p);
  await E(p, () => Game.switchScene('home')); await W(p, 400);
  await openGuide(p);
  const tabs = await E(p, () => [...document.querySelectorAll('#panel-quest .v6e-qtab')].map(b => b.textContent.trim()));
  ok(tabs.length === 2 && /剧情/.test(tabs[0]) && /解锁指南/.test(tabs[1]), `${K} 3: the quest log has 剧情任务 / 解锁指南 tabs (${tabs.join(' | ')})`);
  let st = await domStates(p);
  ok(!diff(st, FRESH).length, `${K} 3: fresh game states match (${diff(st, FRESH).join(' ') || 'all ' + Object.keys(st).length}）`);
  const fx = await E(p, () => { const n = UnlockGuide.pick(); return { id: n && n.id, text: document.querySelector('#panel-quest .ug-next')?.textContent || '' }; });
  ok(fx.id === 'zones' && /浅海滩涂/.test(fx.text) && /修好小鲸号（第三章）/.test(fx.text) && /下一步做什么/.test(fx.text), `${K} 3: fresh 「下一步做什么」 → 浅海滩涂 needs 小鲸号 (chapter 3) (${fx.id})`); // V7-G
  const txt = await E(p, () => document.getElementById('panel-quest').textContent);
  ok(/剪 5 下/.test(txt) && /5 种小鱼/.test(txt) && /开放海洋需要：修好小鲸号（第三章）\+ 探索分 800）/.test(txt), `${K} 3: 泡泡网's row spells out the real conditions (ghost net ×5, 5 reef photos, ocean = 小鲸号 + 800)`); // V7-G
  ok(/修船费 800 金币/.test(txt) && /5 块漂流木/.test(txt) && /每周六 08:00–16:00/.test(txt) && /5 心/.test(txt), `${K} 3: boat / market / invite rows use the data tables' numbers`);
  ok(await E(p, () => [...document.querySelectorAll('#panel-quest .ug-row')].every(r => r.querySelector('.ug-ic svg') && r.querySelector('.ug-st') && r.querySelector('.ug-how').textContent.length > 10)), `${K} 3: every row has an icon, a state chip and an unlock condition`);
  await W(p, 200);
  if (K !== 'ipad_l') await p.screenshot({ path: `${OUT}${K}_guide_fresh.png` });
  // mid game
  await E(p, () => {
    const gs = Game.state; gs.score = 900; gs.coins = 6000;
    for (const z of ['coastal', 'mangrove', 'polar', 'ocean']) if (!gs.unlockedZones.includes(z)) gs.unlockedZones.push(z);
    gs.story.ch2 = { stage: 'done', day: 1, doneDay: 1 }; gs.story.ch3 = { stage: 'repair', day: 2, paid: 300, scrap: 2, items: [], gift: false, dry: 0 };
    Harbor.ensure(gs).intro = true;
    const b = BubbleSkill.st(gs); b.stage = 'photos'; b.rescued = true; b.photos = [...BubbleSkill.reef()].slice(0, 2);
    UIManager.refresh('quest', true);
  });
  await W(p, 400);
  st = await domStates(p);
  ok(!diff(st, MID).length, `${K} 3: mid game states match (${diff(st, MID).join(' ') || 'ok'})`);
  const mx = await E(p, () => { const n = UnlockGuide.pick(); return { id: n && n.id, next: n && n.next, prog: (UnlockGuide.list().find(x => x.id === 'bubble').prog || {}).label }; });
  ok(mx.id === 'boat' && /修船费|500/.test(mx.next), `${K} 3: mid 「下一步做什么」 → the boat repair (${mx.id}: ${mx.next})`);
  ok(/2\/5/.test(mx.prog || ''), `${K} 3: 泡泡网 progress shows the photos (${mx.prog})`);
  await E(p, () => { document.querySelector('#panel-quest .panel-content, #panel-quest')?.scrollTo?.(0, 0); }); await W(p, 200);
  if (K !== 'ipad_l') await p.screenshot({ path: `${OUT}${K}_guide_mid.png` });
  // late game
  await E(p, () => {
    const gs = Game.state;
    for (const z of FISHING_ZONES) if (!gs.unlockedZones.includes(z.id)) gs.unlockedZones.push(z.id);
    gs.story.ch3 = { stage: 'done', day: 2, doneDay: 3 };
    const bt = Boat.ensure(gs); bt.unlocked = VOYAGE_ROUTES.map(r => r.id);
    const b = BubbleSkill.st(gs); b.stage = 'master'; b.unlocked = true; b.lv = 3;
    Expo.ensure(gs).open = true;
    Harbor.c('hb_lang').pts = HARBOR_HEART_PTS[6];
    UIManager.refresh('quest', true);
  });
  await W(p, 400);
  st = await domStates(p);
  ok(!diff(st, LATE).length, `${K} 3: late game: everything unlocked (${diff(st, LATE).join(' ') || 'ok'})`);
  ok(await E(p, () => !UnlockGuide.pick() && /全部解锁啦/.test(document.querySelector('#panel-quest .ug-next').textContent)), `${K} 3: late 「下一步做什么」 says everything is open`);
  // other modules can add rows
  await E(p, () => { UnlockGuide.add({ id: 'test_sea_god', order: 85, icon: 'star', name: '海神祭坛', state: () => 'locked', how: '测试条件', next: () => '去远航找祭坛', rank: 5 }); UIManager.refresh('quest', true); });
  await W(p, 300);
  const add = await E(p, () => ({ row: !!document.querySelector('#panel-quest .ug-row[data-ug="test_sea_god"]'), pick: UnlockGuide.pick()?.id }));
  ok(add.row && add.pick === 'test_sea_god', `${K} 3: UnlockGuide.add() rows show up and can become the next step (${JSON.stringify(add)})`);
  await E(p, () => { UnlockGuide.remove('test_sea_god'); QuestLog.setTab('story'); });
  await W(p, 300);
  ok(await E(p, () => !!document.querySelector('#panel-quest .ql-wrap') && !document.querySelector('#panel-quest .ug-wrap')), `${K} 3: the 剧情任务 tab still shows the chapters`);
  await E(p, () => UIManager.closePanel(true));
}

/* ======================= 4. dive + 鲸婆婆 notices ======================= */
async function t4(p, K) {
  await fresh(p);
  await E(p, () => Game.switchScene('city')); await W(p, 300);
  // nothing about the whale before 开放海洋 is open
  await W(p, 1200);
  ok(await E(p, () => !window.__notes.some(n => /鲸歌/.test(n))), `${K} 4: no 鲸婆婆 notice while 开放海洋 is locked`);
  // chapter 4 starts → the captain's card, then a toast that says where to dive; the quest log says so too
  await E(p, () => { const st = Game.state.story; st.ch2 = { stage: 'done', day: 1, doneDay: 1 }; st.ch3 = { stage: 'done', day: 2, doneDay: 2 }; window.__ch4 = Chapter4.maybeStart(); });
  ok(await E(p, () => window.__ch4 === true), `${K} 4: chapter 4 starts once 小鲸号 is repaired`);
  await W(p, 1300); await E(p, () => UIManager.p5CloseModal()); await W(p, 2200);
  const dn = await E(p, () => ({ toast: window.__notes.find(n => /潜水解锁/.test(n)) || '', q: QuestLog.info(4), note: Game.state.v6e.notes.dive }));
  ok(/码头/.test(dn.toast) && /潜水/.test(dn.toast), `${K} 4: a toast says where to dive (${dn.toast.slice(0, 40)}…)`);
  ok(dn.q.status === 'active' && /海图/.test(dn.q.objective) && (dn.q.steps || []).length === 2, `${K} 4: the quest log's chapter 4 card explains where to go (${dn.q.objective})`);
  ok(dn.note > 0, `${K} 4: the dive notice is remembered`);
  // 开放海洋 opens → 鲸婆婆's quest is reachable → one toast
  await E(p, () => { window.__notes = []; Game.state.unlockedZones.push('ocean'); });
  const wh = await p.waitForFunction(() => window.__notes.some(n => /鲸歌/.test(n) && /开放海洋/.test(n) && /潜水/.test(n)), null, { timeout: 7000 }).then(() => true).catch(() => false);
  ok(wh, `${K} 4: once 开放海洋 opens, a toast points the way to 鲸婆婆`);
  await E(p, () => { window.__notes = []; V6ENotice.whale(); Game._autosave(); Game.loadSave(1); }); await W(p, 1800); await clean(p);
  await E(p, () => Game.switchScene('city')); await W(p, 2000);
  ok(await E(p, () => !window.__notes.some(n => /鲸歌/.test(n)) && Game.state.v6e.notes.whale > 0 && Game.state.v6e.notes.dive > 0), `${K} 4: neither notice repeats (also after save / load)`);
  ok(await E(p, () => /开放海洋/.test(BubbleSkill.questHTML())), `${K} 4: the quest log's 潜水技能 section is up for 鲸婆婆`);
}

async function run(b, K) {
  console.log(`== ${K} ==`);
  const p = await boot(b, K);
  const steps = { phone: [t1, t2, t3], ipad_p: [t1, t2, t3], ipad_l: [t1, t2], desktop: [t1, t2, t3, t4] }[K];
  for (const fn of steps) {
    try { await fn(p, K); } catch (e) { ok(false, `${K} ${fn.name} threw: ${e.message.split('\n')[0]}`); try { await clean(p); } catch (e2) { /* */ } }
  }
  ok(!p.errs.length, `${K}: no page errors ${p.errs.slice(0, 3).join(' | ')}`);
  await p.context().close();
}

(async () => {
  const arg = process.argv[2] || 'all';
  const kinds = arg === 'all' ? ['phone', 'ipad_p', 'ipad_l', 'desktop'] : [arg];
  const b = await chromium.launch();
  for (const k of kinds) await run(b, k);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
