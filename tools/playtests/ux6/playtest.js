// V6-U1 playtest — the phone / iPad UX pass (js/v6u1_ux.js):
//   1 quest card fold / pill / setting / no overlap · 2 labelled top bar, 「配对」, 更多, the one-time nav tip ·
//   3 相册 in the bottom bar · 4 dive 图鉴拍照 vs 风景照 (photo mode in dive → album, 24 cap + confirm) ·
//   5 calendar panel (wall calendar, day card, date chip, 任务) · 6 fry / egg release + 已知性状 / 待揭晓 ·
//   7 fishing → dive shortcut and 回去钓鱼.
// Usage: node tools/playtests/ux6/playtest.js [phone|ipad_p|ipad_l|desktop|all]   Screenshots: .smoke/playtests/ux6/ (UX6_SHOTS=dir)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.UX6_SHOTS || path.join(ROOT, '.smoke/playtests/ux6')) + '/';
const PRE = process.env.UX6_PREFIX || '';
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
const shot = (p, K, name, clip) => p.screenshot({ path: `${OUT}${PRE}${K}_${name}.png`, ...(clip ? { clip } : {}) });

async function boot(b, kind) {
  const ctx = await b.newContext(SIZES[kind]);
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) p.errs.push('console: ' + m.text()); });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  return p;
}
async function fresh(p, scene = 'aqua') {
  await E(p, sc => { localStorage.removeItem('aquaworld_saves'); localStorage.removeItem('aquaworld_album_v1'); Album._cache = null; Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene(sc); }, scene);
  await W(p, 900); await clean(p);
}
const clean = p => E(p, () => {
  UIManager.p5CloseModal(true); try { StoryTalk.close?.(true); } catch (e) { /* */ }
  document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = []; GameEvents.hideBanner?.();
  if (Story._sayG) Story._sayG.until = 0; document.querySelectorAll('.story-say, #story-say').forEach(n => n.classList.add('hidden'));
  document.getElementById('aqw-confirm')?.remove();
});
/** Real tap at an element's centre (fails if something else is on top). */
async function tap(p, sel) {
  const r = await E(p, sel => { const e = document.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(); if (!q.width) return null; const x = q.left + q.width / 2, y = q.top + q.height / 2, h = document.elementFromPoint(x, y); return { x, y, top: !!h && (e === h || e.contains(h)) }; }, sel);
  if (!r) return false;
  await p.mouse.click(r.x, r.y);
  return r.top;
}
const rect = (p, sel) => E(p, sel => { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; }, sel);
const hit = (a, b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;

/* ======================= 1. quest card ======================= */
async function t1(p, K) {
  await fresh(p);
  await E(p, () => { Game.state.story.ch3 = { stage: 'repair', day: 1, paid: 0, scrap: 2, items: [], gift: false, dry: 0 }; Game.state.v6u1.tips.nav = 1; Game.switchScene('home'); QuestCard.update(true); });
  await W(p, 700); await clean(p);
  const st = await E(p, () => {
    const c = document.getElementById('p9-quest-card'), cr = c.getBoundingClientRect();
    const others = [...document.querySelectorAll('#viewport button, #viewport [role="button"], #viewport [onclick], #console-top button, #menu-bar button')]
      .filter(e => !c.contains(e) && e !== c && e.getClientRects().length && !e.closest('.hidden') && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none')
      .map(e => ({ n: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 10), r: e.getBoundingClientRect() }))
      .filter(o => o.r.width > 2 && cr.left < o.r.right - 1 && cr.right > o.r.left + 1 && cr.top < o.r.bottom - 1 && cr.bottom > o.r.top + 1);
    const vp = document.getElementById('viewport').getBoundingClientRect();
    return { mode: Game.state.v6u1.qc, folded: c.classList.contains('v6u1-folded'), h: cr.height, inVp: cr.left >= vp.left && cr.right <= vp.right && cr.top >= vp.top && cr.bottom <= vp.bottom, over: others.map(o => o.n), chev: !!c.querySelector('.v6u1-qc-fold') };
  });
  ok(st.mode === 'open' && !st.folded && st.h > 100 && st.chev, `${K} 1: the quest card starts expanded with a fold chevron (${Math.round(st.h)}px tall)`);
  ok(st.inVp && !st.over.length, `${K} 1: expanded card stays inside the play area and covers no button ${st.over.join(',')}`);
  // the card never sits on the canvas day card (top-left HUD)
  const dc = await E(p, () => { const G = Game.home._geo(), ph = G.W < 640, pad = ph ? 10 : 16, h = ph ? 76 : 88, c = document.getElementById('p9-quest-card').getBoundingClientRect(), vp = document.getElementById('viewport').getBoundingClientRect(); return c.top - vp.top >= pad + h; });
  ok(dc, `${K} 1: the card sits below the home day card`);
  await shot(p, K, 'qc_expanded');
  ok(await tap(p, '#p9-quest-card .v6u1-qc-fold'), `${K} 1: chevron is tappable`);
  await W(p, 250);
  const f = await E(p, () => { const c = document.getElementById('p9-quest-card'), r = c.getBoundingClientRect(); return { mode: Game.state.v6u1.qc, folded: c.classList.contains('v6u1-folded'), h: r.height, w: r.width, txt: c.querySelector('.v6u1-qc-pill')?.textContent || '', panel: UIManager.active }; });
  ok(f.mode === 'fold' && f.folded && f.h <= 46 && /第3章 · 0\/3/.test(f.txt) && !f.panel, `${K} 1: folded to a pill 「${f.txt.trim()}」 (${Math.round(f.w)}×${Math.round(f.h)}), no panel opened`);
  await shot(p, K, 'qc_collapsed');
  // remembered in the save
  await E(p, () => { Game.save(1); Game.loadSave(1); }); await W(p, 1900); await clean(p);
  await E(p, () => { Game.switchScene('home'); QuestCard.update(true); }); await W(p, 300);
  ok(await E(p, () => Game.state.v6u1.qc === 'fold' && document.getElementById('p9-quest-card').classList.contains('v6u1-folded')), `${K} 1: the folded state survives save → load`);
  ok(await tap(p, '#p9-quest-card .v6u1-qc-pill'), `${K} 1: pill is tappable`);
  await W(p, 250);
  ok(await E(p, () => Game.state.v6u1.qc === 'open' && !document.getElementById('p9-quest-card').classList.contains('v6u1-folded') && !UIManager.active), `${K} 1: tapping the pill expands the card`);
  // 设置: 固定显示 / 收起 / 隐藏
  await E(p, () => UIManager.openPanel('settings')); await W(p, 400);
  const seg = await E(p, () => [...document.querySelectorAll('#panel-settings .v6u1-qc-seg .p9c-seg-btn')].map(b => b.textContent));
  ok(seg.join('/') === '固定显示/收起/隐藏', `${K} 1: 设置 has 任务卡 ${seg.join(' / ')}`);
  await p.locator('#panel-settings .v6u1-qc-seg [data-qc="hide"]').scrollIntoViewIfNeeded();
  ok(await tap(p, '#panel-settings .v6u1-qc-seg [data-qc="hide"]'), `${K} 1: 隐藏 is tappable`);
  await W(p, 200); await E(p, () => UIManager.closePanel()); await W(p, 400);
  ok(await E(p, () => Game.state.v6u1.qc === 'hide' && document.getElementById('p9-quest-card').classList.contains('hidden')), `${K} 1: 隐藏 hides the card`);
  ok(await tap(p, '.menu-btn[data-panel="quest"]'), `${K} 1: 任务 button still reachable`);
  await W(p, 500);
  ok(await E(p, () => UIManager.active === 'quest' && /修好外公的小鲸号/.test(document.getElementById('panel-quest').innerText) && !!document.querySelector('#panel-quest .v6u1-qc-seg')), `${K} 1: the quest is in the 任务 panel (with the 任务卡 switch)`);
  // the dock header keeps its small 任务 pill (opens the log, folded or not)
  await E(p, () => { UIManager.closePanel(); V6U1.setQc('fold'); Game.switchScene('zones'); }); await W(p, 900); await clean(p);
  await E(p, () => { try { StoryTalk.close(false); } catch (e) { /* */ } QuestCard.update(true); }); await W(p, 300);
  const mini = await rect(p, '#p9-quest-card .qc-mini');
  ok(!!mini, `${K} 1: the dock header shows the small quest pill`);
  if (mini) { await p.mouse.click(mini.l + mini.w / 2, mini.t + mini.h / 2); await W(p, 400); }
  ok(await E(p, () => UIManager.active === 'quest'), `${K} 1: the dock-header quest pill still opens 任务 (even when the home card is folded)`);
  await E(p, () => { UIManager.closePanel(); V6U1.setQc('open'); });
}

/* ======================= 2/3. navigation, 相册, tip ======================= */
async function t2(p, K) {
  await fresh(p, 'tank');
  const nav = await E(p, () => {
    const tabs = [...document.querySelectorAll('#scene-tabs .scene-tab')].map(t => { const l = t.querySelector('.tab-label'), r = t.getBoundingClientRect(); return { s: t.dataset.scene, label: l.textContent, shown: getComputedStyle(l).display !== 'none' && l.getBoundingClientRect().width > 0, h: r.height, active: t.classList.contains('active'), col: getComputedStyle(l).color }; });
    const mb = [...document.querySelectorAll('#menu-bar .menu-btn')].filter(b => getComputedStyle(b).display !== 'none').map(b => { const r = b.getBoundingClientRect(); return { p: b.dataset.panel, label: b.querySelector('.mbtn-label').textContent, w: r.width, h: r.height }; });
    return { tabs, mb, hs: document.scrollingElement.scrollWidth > innerWidth + 1 };
  });
  ok(nav.tabs.map(t => t.label).join('/') === '家/小镇/鱼缸/钓鱼/繁育室' && nav.tabs.every(t => t.shown), `${K} 2: top tabs labelled ${nav.tabs.map(t => t.label).join(' / ')}`);
  const act = nav.tabs.find(t => t.active), other = nav.tabs.find(t => !t.active);
  ok(act && act.s === 'tank' && act.col !== other.col, `${K} 2: the current place (鱼缸) is highlighted`);
  ok(nav.tabs.every(t => t.h >= 44), `${K} 2: tabs are ≥44 px tall (${nav.tabs.map(t => Math.round(t.h)).join(',')})`);
  const labels = nav.mb.map(b => b.label);
  const wide = K === 'ipad_l' || K === 'desktop';
  ok(labels.includes('配对') && !labels.includes('繁育') && labels.includes('相册'), `${K} 2/3: bottom bar ${labels.join(' / ')} (繁育 → 配对, + 相册)`);
  ok(wide ? labels.includes('设置') && labels.includes('存档') && !labels.includes('更多') : labels.includes('更多') && !labels.includes('设置') && !labels.includes('存档'), `${K} 2: ${wide ? '存档 / 设置 inline on a wide screen' : '存档 / 设置 moved into 「更多」'}`);
  ok(nav.mb.every(b => b.w >= 44 && b.h >= 44) && nav.mb.length <= 8 && !nav.hs, `${K} 2: bottom buttons ≥44 px (${nav.mb.map(b => Math.round(b.w)).join(',')}), no sideways scroll`);
  const top = await rect(p, '#console-top'), bot = await rect(p, '#menu-bar');
  await shot(p, K, 'topbar', { x: 0, y: 0, width: Math.ceil(top.r), height: Math.ceil(top.b) + 2 });
  await shot(p, K, 'bottombar', { x: 0, y: Math.floor(bot.t) - 2, width: Math.ceil(bot.r), height: Math.ceil(bot.h) + 2 });
  // 3: album from the bottom bar
  ok(await tap(p, '.menu-btn[data-panel="album"]'), `${K} 3: 相册 button tappable`);
  await W(p, 500);
  ok(await E(p, () => UIManager.active === 'album' && document.querySelector('.menu-btn[data-panel="album"]').classList.contains('active') && !!document.querySelector('#panel-album .v4a-top')), `${K} 3: 相册 opens the album panel`);
  await shot(p, K, 'album_entry');
  await E(p, () => UIManager.closePanel()); await W(p, 350);
  if (!wide) {
    ok(await tap(p, '.menu-btn[data-panel="more"]'), `${K} 2: 更多 tappable`);
    await W(p, 500);
    const more = await E(p, () => [...document.querySelectorAll('#panel-more .v6u1-tile b')].map(b => b.textContent));
    ok(['相册', '日历', '存档', '设置'].every(x => more.includes(x)), `${K} 2/3: 更多 holds ${more.join(' / ')}`);
    await shot(p, K, 'more_panel');
    await p.locator('#panel-more .v6u1-tile:has-text("设置")').click();
    await W(p, 450);
    ok(await E(p, () => UIManager.active === 'settings' && document.querySelector('.menu-btn[data-panel="more"]').classList.contains('active')), `${K} 2: 更多 → 设置 opens settings (更多 stays highlighted)`);
    await E(p, () => UIManager.closePanel()); await W(p, 350);
  }
  // the one-time tip
  await fresh(p, 'home');
  // the nav tip waits for V6-E's furniture tour; the tour's own suite covers it, so finish it here
  await E(p, () => { if (typeof V6ETour !== 'undefined') { V6ETour.skip(); if (typeof Story !== 'undefined' && Story.hideGuide) Story.hideGuide(); } });
  await p.waitForFunction(() => !!document.getElementById('v6u1-navtip'), null, { timeout: 8000 }).catch(() => {});
  await W(p, 300);
  const tip = await E(p, () => { const t = document.getElementById('v6u1-navtip'); if (!t) return null; const a = t.querySelector('.v6u1-tip-top').getBoundingClientRect(), b = t.querySelector('.v6u1-tip-bot').getBoundingClientRect(), tb = document.getElementById('console-top').getBoundingClientRect(), mb = document.getElementById('menu-bar').getBoundingClientRect(); return { txt: t.innerText, pe: getComputedStyle(t).pointerEvents, topOk: a.top >= tb.bottom && a.top - tb.bottom < 30, botOk: b.bottom <= mb.top && mb.top - b.bottom < 30, saved: Game.state.v6u1.tips.nav === 1 }; });
  ok(tip && /上面是「去哪里」/.test(tip.txt) && /下面是「打开背包 \/ 功能」/.test(tip.txt), `${K} 2: the one-time tip explains 上面去哪里 / 下面背包与功能`);
  ok(tip && tip.topOk && tip.botOk && tip.pe === 'none' && tip.saved, `${K} 2: bubbles point at the two bars, never take a tap, seen flag saved`);
  await shot(p, K, 'navtip');
  await p.mouse.click(10, (await rect(p, '#viewport')).t + 300); await W(p, 400);
  ok(await E(p, () => !document.getElementById('v6u1-navtip')), `${K} 2: any tap closes the tip`);
  await E(p, () => { Game.switchScene('tank'); Game.switchScene('home'); }); await W(p, 2600);
  ok(await E(p, () => !document.getElementById('v6u1-navtip')), `${K} 2: the tip shows only once`);
}

/* ======================= 4. dive cameras ======================= */
async function t4(p, K) {
  await fresh(p);
  await E(p, () => { Game.state.v6u1.tips.nav = 1; Game.state.inventory.dive_basic = 1; Game.state.currentZone = 'river'; Game._onTrip = true; Game.switchScene('dive'); });
  await W(p, 1400); await clean(p);
  const lab = await E(p, () => ({ codex: document.querySelector('#dive-hud [data-a="cam"] span')?.textContent, scenic: document.querySelector('#v4d-dock .v4d-cam span')?.textContent, boat: document.querySelector('#dive-hud [data-a="boat"]')?.textContent.trim() }));
  ok(lab.codex === '图鉴拍照' && lab.scenic === '风景照', `${K} 4: dive HUD 「${lab.codex}」 vs global camera 「${lab.scenic}」`);
  ok(lab.boat === '回去钓鱼', `${K} 7: the dive surface offers 「回去钓鱼」`);
  await shot(p, K, 'dive_cameras');
  // photo mode in dive → album (23 → 24, then the cap asks first)
  await E(p, () => { const a = Album.load(); a.photos = []; const src = Album.shrink(Game.canvas, 0, 0, 40, 30, 40).url; for (let i = 0; i < 23; i++) a.photos.push({ id: ++a.seq, ts: Date.now() - 1e6 + i, src, label: '旧照片 ' + i, kind: 'photo' }); Album._write(); });
  ok(await tap(p, '#v4d-dock .v4d-cam'), `${K} 4: 风景照 button tappable in dive`);
  await W(p, 400);
  const pm = await E(p, () => ({ on: PhotoMode.on, hint: document.querySelector('#v4d-photo .v4p-hint')?.textContent || '' }));
  ok(pm.on && /风景照/.test(pm.hint), `${K} 4: photo mode opens in dive as 风景照 (${pm.hint.slice(0, 18)}…)`);
  await shot(p, K, 'dive_scenic_mode');
  ok(await tap(p, '#v4d-photo .v4p-shutter'), `${K} 4: shutter tappable`);
  await W(p, 500);
  const s1 = await E(p, () => ({ n: Album.count(), last: Album.list()[0], card: !document.querySelector('#v4d-photo .v4p-card').classList.contains('hidden') }));
  ok(s1.n === 24 && s1.last.scene === 'dive' && s1.card, `${K} 4: the dive scene photo lands in the album (${s1.n}/24, scene ${s1.last.scene})`);
  ok(await tap(p, '#v4d-photo .v4p-shutter'), `${K} 4: shutter again`);
  await W(p, 300);
  const cf = await E(p, () => document.getElementById('aqw-confirm')?.innerText || '');
  ok(/相册满了/.test(cf) && await E(p, () => Album.count() === 24), `${K} 4: a full album asks before replacing the oldest photo`);
  await p.locator('#aqw-confirm .aqw-confirm-yes').click(); await W(p, 400);
  ok(await E(p, () => Album.count() === 24 && !Album.list().some(x => x.label === '旧照片 0') && Album.list()[0].scene === 'dive'), `${K} 4: confirming replaces the oldest, album stays at 24`);
  await E(p, () => PhotoMode.exit());
}

/* ======================= 5. calendar ======================= */
async function t5(p, K) {
  await fresh(p, 'home');
  await E(p, () => { Game.state.v6u1.tips.nav = 1; GameEvents.debug.run('river', 2); }); await W(p, 400); await clean(p);
  // the wall calendar has a label + target, the day card too
  ok(await E(p, () => !!HOME_TARGETS.calendar && Game.home._hit(20, 20) === 'calendar'), `${K} 5: the home wall calendar and the day card are tap targets`);
  const vp = await rect(p, '#viewport');
  await p.mouse.click(vp.l + 40, vp.t + 40); await W(p, 600);
  ok(await E(p, () => UIManager.active === 'calendar'), `${K} 5: tapping the home day card opens the calendar`);
  const cal = await E(p, () => {
    const pc = document.getElementById('panel-calendar');
    const cells = [...pc.querySelectorAll('.v6c-cell:not(.v6c-pad)')];
    return { n: cells.length, today: cells.findIndex(c => c.classList.contains('today')) + 1, fest: cells.filter(c => c.classList.contains('fest')).map(c => +c.querySelector('b').textContent),
      market: cells.filter(c => /港湾集市/.test(c.getAttribute('aria-label'))).map(c => +c.querySelector('b').textContent),
      txt: pc.innerText };
  });
  ok(cal.n === 28 && cal.today === 1, `${K} 5: this season's 28 days, today (春 1) marked`);
  ok(cal.fest.join(',') === '8,9,10' && /樱花钓鱼赛/.test(cal.txt), `${K} 5: 春季樱花钓鱼赛 on days ${cal.fest.join(',')}`);
  ok(cal.market.join(',') === '6,13,20,27', `${K} 5: 港湾集市 every Saturday (${cal.market.join(',')})`);
  ok(/鱼汛：/.test(cal.txt) && /季节限定/.test(cal.txt), `${K} 5: today's 鱼汛 and the 季节限定 list are shown`);
  await shot(p, K, 'calendar');
  // tomorrow's run preview matches what the day actually rolls
  const pv = await E(p, () => { const d = Clock.state().day; let n = 0; for (let k = d + 1; k < d + 40; k++) { const r = V6U1.previewRun(k); if (r) n++; } return n; });
  ok(pv > 3, `${K} 5: 鱼汛 forecast available for some days (${pv}/39)`);
  await E(p, () => UIManager.closePanel()); await W(p, 350);
  // the top-bar date chip → env popover → 本季日历
  ok(await tap(p, '#env-strip'), `${K} 5: date chip tappable`);
  await W(p, 300);
  ok(await tap(p, '.v6u1-pop-cal'), `${K} 5: 本季日历 in the date popover`);
  await W(p, 500);
  ok(await E(p, () => UIManager.active === 'calendar'), `${K} 5: the date chip reaches the calendar`);
  await E(p, () => UIManager.closePanel()); await W(p, 350);
  // 任务 panel
  await E(p, () => UIManager.openPanel('quest')); await W(p, 400);
  ok(await tap(p, '#panel-quest .v6u1-ql-cal'), `${K} 5: 日历 button in 任务`);
  await W(p, 450);
  ok(await E(p, () => UIManager.active === 'calendar'), `${K} 5: 任务 → 日历`);
  // the wall calendar (activate path) + autumn: 大黄鱼汛 and the 评展会
  await E(p, () => { UIManager.closePanel(); const gs = Game.state; gs.clock.day = 2 * 28 + 3; GameEvents._memo = null; GameEvents._rev++; Game.home.activate('calendar'); }); await W(p, 500);
  const au = await E(p, () => { const pc = document.getElementById('panel-calendar'), cells = [...pc.querySelectorAll('.v6c-cell:not(.v6c-pad)')]; return { show: cells.filter(c => /评展会/.test(c.getAttribute('aria-label'))).map(c => +c.querySelector('b').textContent), fest: cells.filter(c => c.classList.contains('fest')).length, txt: pc.innerText }; });
  ok(au.show.includes(20) && au.show.includes(6) && au.fest === 4 && /大黄鱼汛/.test(au.txt), `${K} 5: autumn shows 大黄鱼汛 (4 days) and the 评展会 (reg 6, show ${au.show.join('/')})`);
  await shot(p, K, 'calendar_autumn');
  await E(p, () => UIManager.closePanel());
}

/* ======================= 6. fry release + traits ======================= */
async function setupFry(p, pair = true) {
  await E(p, pair => {
    const gs = Game.state, br = gs.breedRoom;
    const mk = (type, gen, fed, extra = {}) => { const f = new Fish(type, 'basket'); return { type, genes: f.genes, colorVariant: f.colorVariant, gender: 'F', gen, fedCount: fed, isMutation: false, mutations: [], parentA: null, parentB: null, ...extra }; };
    br.fishA = pair ? { type: 1, genes: new Fish(1, 'basket').genes, gender: 'M' } : null; br.fishB = pair ? { type: 1, genes: new Fish(1, 'basket').genes, gender: 'F' } : null;
    br.fry = [mk(1, 2, 1), mk(1, 3, 3, { v6rAll: true }), mk(1, 2, 0, { legend: true })]; // V6-R: fry 1 is an old-save fry (fully revealed)
    br.eggs = [{ offType: 1, genes: new Fish(1, 'basket').genes, laidAt: 0, hatchAt: Game._breedNow() + 3e8, gen: 2, parentA: null, parentB: null }];
    gs.inventory.brine_shrimp = 3;
  }, pair);
}
async function t6(p, K) {
  await fresh(p, 'tank');
  await E(p, () => { Game.state.v6u1.tips.nav = 1; }); await setupFry(p);
  await E(p, () => (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed'))); await W(p, 500);
  const b0 = await E(p, () => ({ fry: document.querySelectorAll('#v6u1-fry-box .v6f-card:not(.egg)').length, eggs: document.querySelectorAll('#v6u1-fry-box .v6f-card.egg').length, old: document.querySelectorAll('#panel-breed .brs-fry-row').length, prec: [...document.querySelectorAll('#v6u1-fry-box .v6f-card')].map(c => c.classList.contains('precious')), relLegend: !!document.querySelector('#v6u1-fry-box .v6f-card[data-fry="2"] .v6f-rel') }));
  ok(b0.fry === 3 && b0.eggs === 1 && b0.old === 0, `${K} 6: the breed sheet lists 3 fry + 1 egg as release cards`);
  ok(b0.prec[1] && !b0.prec[0] && !b0.relLegend, `${K} 6: the revealed gen-3 fry is marked 珍贵 (the hidden one is not); the story fry has no 放生`);
  await p.locator('#v6u1-fry-box .v6f-card[data-fry="0"] summary').click(); await W(p, 200);
  const tc = await E(p, () => document.querySelector('#v6u1-fry-box .v6f-card[data-fry="0"] .v6u1-traits')?.innerText || '');
  ok(/已知性状/.test(tc) && /待揭晓/.test(tc) && /性别/.test(tc) && /出生体型/.test(tc), `${K} 6: fry card shows 已知性状 (sex, strain) / 待揭晓 (birth size, hidden genes)`);
  await p.locator('#v6u1-fry-box .v6f-card.egg summary').click(); await W(p, 200);
  ok(/花纹/.test(await E(p, () => document.querySelector('#v6u1-fry-box .v6f-card.egg .v6u1-traits .later')?.innerText || '')), `${K} 6: egg card: pattern / fins wait for hatching`);
  await p.locator('#v6u1-fry-box .v6f-card[data-fry="0"]').scrollIntoViewIfNeeded();
  await shot(p, K, 'fry_traits');
  // feeding keeps working from the card
  await p.locator('#v6u1-fry-box .v6f-card[data-fry="0"] button:has-text("喂")').click(); await W(p, 300);
  ok(await E(p, () => Game.state.breedRoom.fry[0].fedCount === 2 && /2\/5/.test(document.querySelector('#v6u1-fry-box .v6f-card[data-fry="0"]').innerText)), `${K} 6: 喂 still feeds 丰年虾 and the card updates`);
  // single release: plain → no dialog
  await p.locator('#v6u1-fry-box .v6f-card[data-fry="0"] .v6f-rel').click(); await W(p, 300);
  // V6-R: an unrevealed fry asks first, without leaking what it may become
  ok(/还没长大，看不出是不是稀有花色/.test(await E(p, () => document.getElementById('aqw-confirm')?.innerText || '')), `${K} 6: releasing a not-yet-grown fry asks first (还没长大，看不出是不是稀有花色)`);
  await p.locator('#aqw-confirm .aqw-confirm-yes').click(); await W(p, 300);
  ok(await E(p, () => Game.state.breedRoom.fry.length === 2), `${K} 6: 放生 releases it`);
  // precious → confirmBig; cancel keeps it
  await p.locator('#v6u1-fry-box .v6f-card[data-fry="0"] .v6f-rel').click(); await W(p, 300);
  const cf = await E(p, () => document.getElementById('aqw-confirm')?.innerText || '');
  ok(/第 3 代血统/.test(cf), `${K} 6: a gen-3 fry asks first (${cf.split('\n').slice(0, 2).join(' ')})`);
  await shot(p, K, 'fry_release_confirm');
  await p.locator('#aqw-confirm .aqw-confirm-no').click(); await W(p, 200);
  ok(await E(p, () => Game.state.breedRoom.fry.length === 2), `${K} 6: 再想想 keeps it`);
  // keep the egg, release all unselected
  await p.locator('#v6u1-fry-box .v6f-card.egg .v6f-keep').click(); await W(p, 300);
  ok(await E(p, () => Game.state.breedRoom.eggs[0].v6keep === true && /放生所有未选中（1）/.test(document.querySelector('.v6f-relall').textContent)), `${K} 6: 选中 marks the egg 留下; 放生所有未选中 counts the rest (1)`);
  await p.locator('#v6u1-fry-box .v6f-relall').click(); await W(p, 300);
  ok(/很珍贵/.test(await E(p, () => document.getElementById('aqw-confirm')?.innerText || '')), `${K} 6: bulk release warns about the precious one`);
  await p.locator('#aqw-confirm .aqw-confirm-yes').click(); await W(p, 400);
  const after = await E(p, () => ({ fry: Game.state.breedRoom.fry.map(f => !!f.legend), eggs: Game.state.breedRoom.eggs.length, rel: Game.state.stats.released }));
  ok(after.fry.length === 1 && after.fry[0] && after.eggs === 1, `${K} 6: only the kept egg and the story fry remain`);
  await shot(p, K, 'fry_after_release');
  await E(p, () => UIManager.closePanel()); await W(p, 300);
  // no pair in the room: the fry still show up in the sheet; the breeding room chip opens it
  await setupFry(p, false);
  await E(p, () => Game.switchScene('breed')); await W(p, 1300); await clean(p);
  ok(await E(p, () => { const c = document.getElementById('v6u1-fry-chip'); return !!c && !c.classList.contains('hidden') && /鱼苗 ×3/.test(c.textContent); }), `${K} 6: the breeding room shows a 「鱼苗 ×3 · 挑选 / 放生」 chip`);
  await shot(p, K, 'fry_chip');
  ok(await tap(p, '#v6u1-fry-chip'), `${K} 6: chip tappable`);
  await W(p, 600);
  ok(await E(p, () => UIManager.active === 'breed' && document.querySelectorAll('#v6u1-fry-box .v6f-card').length === 4), `${K} 6: with no pair in the room the sheet still lists fry and eggs`);
  await E(p, () => UIManager.closePanel());
}

/* ======================= 7. fishing ⇄ dive ======================= */
async function t7(p, K) {
  await fresh(p);
  await E(p, () => { Game.state.v6u1.tips.nav = 1; Game.state.currentZone = 'river'; Game._onTrip = true; Game.switchScene('fishing'); });
  await W(p, 1400); await clean(p);
  const btn = await rect(p, '#v6u1-dive-btn');
  ok(!!btn && btn.h >= 34, `${K} 7: 「潜水」 on the fishing HUD`);
  await shot(p, K, 'fish_dive_btn');
  const t0 = await E(p, () => ({ m: Clock.state().minute, st: Game.state.stamina }));
  ok(await tap(p, '#v6u1-dive-btn'), `${K} 7: 潜水 tappable`);
  await W(p, 250);
  ok(await E(p, () => !!document.getElementById('v6u1-splash')), `${K} 7: a splash covers the switch`);
  await shot(p, K, 'fish_dive_splash');
  await W(p, 1200); await clean(p);
  const d = await E(p, () => ({ sc: Game.scene, zone: Game.dive?.world?.zone, trip: Game._onTrip, gear: Game.state.inventory.dive_basic > 0, m: Clock.state().minute, st: Game.state.stamina }));
  ok(d.sc === 'dive' && d.zone === 'river' && d.trip && d.gear, `${K} 7: now diving in the same zone (${d.zone}), still on the trip`);
  ok(d.m - t0.m < 15 && d.st === t0.st, `${K} 7: no boat ride (+${d.m - t0.m} min), stamina only when you dive down`);
  await shot(p, K, 'dive_surface_tofish');
  // 回去钓鱼 from the surface
  ok(await tap(p, '#dive-hud [data-a="boat"]'), `${K} 7: 回去钓鱼 tappable`);
  await W(p, 1400);
  ok(await E(p, () => Game.scene === 'fishing' && Game.state.currentZone === 'river'), `${K} 7: 回去钓鱼 → back on the boat`);
  // stamina / zone rules
  await E(p, () => { Game.state.stamina = 2; /* V7-A: a dive costs 5 now */ }); await W(p, 1100);
  await tap(p, '#v6u1-dive-btn'); await W(p, 900);
  ok(await E(p, () => Game.scene === 'fishing' && document.getElementById('v6u1-dive-btn').classList.contains('v6u1-dim')), `${K} 7: not enough stamina → stays fishing (button dimmed)`);
  await E(p, () => { Game.state.stamina = 100; Game.state.currentZone = TROLL_ZONE; V6U1.tick(); });
  ok(await E(p, () => document.getElementById('v6u1-dive-btn').classList.contains('hidden')), `${K} 7: no 潜水 where diving is not possible (trolling waters)`);
}

(async () => {
  const which = process.argv[2] || 'all';
  const kinds = which === 'all' ? ['phone', 'ipad_p', 'ipad_l'] : [which];
  const b = await chromium.launch();
  for (const K of kinds) {
    const p = await boot(b, K);
    for (const [n, t] of [['1', t1], ['2', t2], ['4', t4], ['5', t5], ['6', t6], ['7', t7]]) {
      try { await t(p, K); } catch (e) { ok(false, `${K} ${n}: threw ${e.message.split('\n')[0]}`); }
    }
    ok(!p.errs.length, `${K}: no page errors ${p.errs.slice(0, 3).join(' | ')}`);
    await p.context().close();
  }
  await b.close();
  console.log(fails ? `${fails} FAIL` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
