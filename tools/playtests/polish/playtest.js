// V4-Q polish list regression: toasts vs sheets, trolling strike label / sonar label, 鲸婆婆 width, dive tutorial
// placement, dive floaters, night tips during fights, phone photo preview, shop tabs, 冷藏舱 save, new species in
// dive pools, story guide vs the aquarium hall header.
// Usage: node tools/playtests/polish/playtest.js [desktop|phone|both]   Screenshots: .smoke/playtests/polish/
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.POLISH_SHOTS || path.join(ROOT, '.smoke/playtests/polish')) + '/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, arg) => p.evaluate(fn, arg);

async function boot(b, kind) {
  const phone = kind === 'phone';
  const ctx = await b.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) p.errs.push('console: ' + m.text()); });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await fresh(p);
  return p;
}
async function fresh(p) {
  await E(p, () => {
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua');
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny'; window.getCurrentSeason = () => 'summer';
    if (typeof GameEvents !== 'undefined') GameEvents.debug.typhoon(false);
  });
  await W(p, 900);
  await E(p, () => { UIManager.p5CloseModal(true); document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = []; if (Story._sayG) Story._sayG.until = 0; });
}
const hideSay = p => E(p, () => { if (Story._sayG) Story._sayG.until = 0; });
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

async function enterTroll(p, sonar = 0) {
  await E(p, sonar => {
    const gs = Game.state; gs.unlockedZones.push('ocean'); gs.story.ch3 = { stage: 'done' }; gs.story.ch4 = { stage: 'done' }; gs.coins = 5000;
    Trolling.checkUnlock(gs, true); gs.boat.lv.sonar = sonar; Game.switchScene('zones');
  }, sonar);
  await W(p, 800); await E(p, () => UIManager.p5CloseModal?.(true)); await hideSay(p);
  await p.locator('#zone-view .zc-act-troll').first().click({ force: true });
  await p.waitForFunction(() => Game.scene === 'fishing', null, { timeout: 8000 }); await W(p, 1300);
  await hideSay(p);
}
async function diveZone(p, z) {
  await E(p, z => { const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(x => x.id); gs.inventory.dive_basic = 1; gs.inventory.dive_suit3 = 1; gs.stamina = 100; gs.currentZone = z; Game.goDive(z); }, z);
  await W(p, 2600); await E(p, () => UIManager.p5CloseModal?.(true));
}

async function run(b, kind) {
  const phone = kind === 'phone', K = kind;
  console.log(`== ${K} ==`);
  let p = await boot(b, kind);

  /* 1. toasts avoid an open sheet and queue past the cap */
  await E(p, () => DailiesUI.open()); await W(p, 700);
  await E(p, () => { window.__toastN = 0; new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => { if (n.classList && n.classList.contains('notification')) window.__toastN++; }))).observe(document.getElementById('notification-area'), { childList: true }); for (let i = 0; i < 6; i++) Game.notify(`成就达成：测试成就 ${i} 号`, 'achievement'); });
  await W(p, 450);
  const t1 = await E(p, () => {
    const ts = [...document.querySelectorAll('.notification:not(.leaving)')].map(e => e.getBoundingClientRect());
    const pan = document.getElementById('panel-dailies').getBoundingClientRect();
    const btns = [...document.querySelectorAll('#panel-dailies button')].map(b => b.getBoundingClientRect()).filter(r => r.width);
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return { n: ts.length, q: (UIManager._toastQ || []).length, overBtn: ts.some(t => btns.some(b => hit(t, b))), overSheet: ts.some(t => t.left < pan.right && t.right > pan.left && t.bottom > pan.top + 2 && t.top < pan.bottom) };
  });
  ok(!t1.overBtn, `${K} 1: toasts never cover the 委托板's buttons (${t1.n} shown)`);
  ok(!t1.overSheet, `${K} 1: toasts stay off the open sheet`);
  ok(t1.n <= 3 && t1.n + t1.q === 6, `${K} 1: toasts capped, the rest queued (${t1.n} shown + ${t1.q} queued)`);
  await p.screenshot({ path: OUT + K + '_1_toasts.png' });
  await W(p, 6500);
  ok(await E(p, () => window.__toastN === 6 && !(UIManager._toastQ || []).length), `${K} 1: the queue drains — all 6 toasts get their turn`);
  await E(p, () => UIManager.closePanel()); await W(p, 400); await fresh(p);

  /* 2 + 3. trolling: strike label above the countdown ring; the sonar label clear of the start card / rod buttons */
  await enterTroll(p, 3);
  await E(p, () => { window.__lbl = []; const sc = Game.fishing, o = sc._text; sc._text = function (ctx, s, x, y) { if (/巨物影子/.test(s)) window.__lbl.push({ y, running: Game.fishing._troll.running }); return o.apply(this, arguments); }; });
  await E(p, () => Game.fishing._troll.startRun()); await W(p, 2000);
  await E(p, () => { const T = Game.fishing._troll, G = T.geo(); T._startChase(T.rods[1], FISH_TYPES[51], G); T.rods[1].fish._refuse = false; });
  await p.waitForFunction(() => Game.fishing._troll.rods.some(r => r.st === 'strike'), null, { timeout: 6000 }); await W(p, 200); await hideSay(p);
  const s2 = await E(p, () => {
    const T = Game.fishing._troll, G = T.geo(), fl = Game.fishing.floaters.find(f => /号竿响了/.test(f.text));
    const rings = T.rods.filter(r => r.st === 'strike').map(r => { const tip = T.rodTip(r, G).tip; return tip.y - 22 - (2 - r.i) * 10 - 15 * 1.12 - 5.5; });
    return { fy: fl ? fl.y : null, size: fl ? fl.size : 0, ringTop: Math.min(...rings) };
  });
  ok(s2.fy != null && s2.fy + s2.size * 1.3 / 2 < s2.ringTop, `${K} 2: 「N 号竿响了！」 sits above the countdown ring (label bottom ${s2.fy != null ? Math.round(s2.fy + s2.size * 0.65) : '-'} < ring top ${Math.round(s2.ringTop)})`);
  await p.screenshot({ path: OUT + K + '_2_strike.png' });
  await E(p, () => { const T = Game.fishing._troll; for (const r of T.rods) if (['chase', 'strike', 'hooked'].includes(r.st)) T._miss(r); });
  await W(p, 600);
  await E(p, () => { const T = Game.fishing._troll, G = T.geo(); T.nextShadow = 0; });
  await W(p, 600);
  await E(p, () => { const T = Game.fishing._troll, G = T.geo(); if (T.shadow) { T.shadow.x = G.W * 0.5; T.shadow.vx = -T.px * 0.35; T.shadow.y = G.floorY - 10; T.shadow.dur = 99; } window.__lbl = []; });
  await W(p, 900); await hideSay(p);
  const s3 = await E(p, () => ({ lbl: window.__lbl.slice(-3), top: TrollHud.topY(), shadow: !!Game.fishing._troll.shadow }));
  ok(s3.shadow && s3.lbl.length && s3.lbl.every(l => l.y <= s3.top - 13), `${K} 3: running — the 巨物影子 label stays above the rod buttons (${s3.lbl.map(l => Math.round(l.y)).join(',')} vs HUD top ${Math.round(s3.top)})`);
  await p.screenshot({ path: OUT + K + '_3_sonar_run.png' });
  await E(p, () => { Game.fishing._troll.endRun(); window.__lbl = []; });
  await W(p, 1200);
  const s3b = await E(p, () => ({ lbl: window.__lbl.filter(l => !l.running).length, shadow: !!Game.fishing._troll.shadow, card: !document.querySelector('#troll-hud .tr-start').classList.contains('hidden') }));
  ok(s3b.card && !s3b.shadow && s3b.lbl === 0, `${K} 3: with the start card up the 巨物影子 label is gone (shadow ${s3b.shadow}, ${s3b.lbl} draws)`);
  await p.screenshot({ path: OUT + K + '_3_sonar_card.png' });
  await fresh(p);

  /* 4. 鲸婆婆 fits a phone screen */
  await diveZone(p, 'ocean');
  await E(p, () => { const d = Game.dive; d.cat.y = 100; d._tryCharge(); d.pred.next = 999; const g = d.wg; d.cat.x = g.x - 60; d.cat.y = g.y + 150; d.cat.vx = d.cat.vy = 0; d.cat.inv = 99; });
  await W(p, 2000); await hideSay(p);
  const s4 = await E(p, () => { const d = Game.dive; return { L: d._wgL(), z: d.cam.z, W: d.W }; });
  ok(s4.L * 1.2 * s4.z <= s4.W * 0.9, `${K} 4: 鲸婆婆 (≈${Math.round(s4.L * 1.2 * s4.z)} px incl. fins/flukes) fits the ${s4.W} px view`);
  if (!phone) ok(s4.L === 380, `${K} 4: full size on a wide screen (${s4.L})`);
  await p.screenshot({ path: OUT + K + '_4_whalegran.png' });
  await fresh(p);

  /* 5. the captain's first-dive tip stays clear of the dive buttons */
  await E(p, () => { const gs = Game.state; gs.inventory.dive_basic = 1; gs.stamina = 100; Game.goDive('river'); });
  await W(p, 2600); await E(p, () => UIManager.p5CloseModal?.(true)); await W(p, 1200);
  const s5 = await E(p, () => {
    const b = document.getElementById('story-bubble'), br = b.getBoundingClientRect(), cv = Game.canvas.getBoundingClientRect();
    const hit = (a, c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top;
    const cov = [...document.querySelectorAll('#dive-hud button, #dive-hud .dv-top, #dive-hud .dv-surface:not(.hidden)')].filter(e => e.offsetParent && hit(br, e.getBoundingClientRect())).map(e => e.className.split(' ')[1] || e.className);
    return { vis: !b.classList.contains('hidden') && /面镜/.test(b.textContent), cov, inLowerThird: br.bottom > cv.top + cv.height * 0.7 };
  });
  ok(s5.vis, `${K} 5: the first-dive tip shows`);
  ok(!s5.cov.length && !s5.inLowerThird, `${K} 5: …up top, over no dive control or the joystick (${s5.cov.join(',') || 'clear'})`);
  await p.screenshot({ path: OUT + K + '_5_divetip.png' });
  await fresh(p);

  /* 6. dive floaters stack instead of overprinting; 「藏好了」 is a short cue */
  await diveZone(p, 'coastal');
  await E(p, () => { const d = Game.dive, w = d.world; d.cat.y = 100; d._tryCharge(); d.pred.next = 999; const h = w.hides.find(h => h.y0 > 200) || w.hides[0]; d.cat.x = (h.x0 + h.x1) / 2; d.cat.y = (h.y0 + h.y1) / 2; d.cat.vx = d.cat.vy = 0; d.cat.inv = 99; d.jellies.forEach(j => { j.x = -9999; }); });
  await W(p, 700);
  const s6a = await E(p, () => { const c = Game.dive.cat; return { hidden: !!c.hidden, t: c.hideT }; });
  await E(p, () => { const d = Game.dive, c = d.cat; d._floater('它没发现你～', c.x, c.y - 70, '#a8e0e3', 16, 2); d._floater('-5 氧气', c.x, c.y - 40, '#ff8a6b', 18, 1.3); d._floater('吓跑了！', c.x + 20, c.y - 50, '#a8e0e3', 16, 1.3); d._floater('又一条', c.x - 10, c.y - 60, '#fff', 16, 1.3); });
  const s6 = await E(p, () => {
    const d = Game.dive, k = 1 / Math.max(0.8, d.cam.z), F = d.floaters.slice(-4); let bad = 0;
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) if (Math.abs(F[i].x - F[j].x) < 100 && Math.abs(F[i].y - F[j].y) < (F[i].size + F[j].size) * k * 0.5) bad++;
    return { bad, life: Math.max(...F.map(f => f.life)) };
  });
  ok(s6a.hidden && s6a.t < 1.6, `${K} 6: hiding in the kelp starts the 「藏好了」 cue clock (${s6a.t?.toFixed(2)} s)`);
  ok(s6.bad === 0, `${K} 6: four floaters near the cat don't overprint (${s6.bad} overlaps)`);
  ok(s6.life <= 2, `${K} 6: a crowd of floaters clears quickly (longest life ${s6.life} s)`);
  await W(p, 250); await p.screenshot({ path: OUT + K + '_6_floaters.png' });
  await fresh(p);

  /* 7. 夜钓小贴士 waits out a 巨物战 */
  await E(p, () => { window.getCurrentTimeOfDay = () => 'night'; const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'ocean'; gs.stamina = 100; Game.switchScene('fishing'); });
  await W(p, 400); await E(p, () => UIManager.p5CloseModal?.(true));
  ok(await E(p, () => window.__forceBoss(53)), `${K} 7: a 巨物战 starts at night`);
  await W(p, 1500);
  const s7 = await E(p, () => { const t = document.getElementById('evg-tip'); return { st: Game.fishing.state, shown: !!t && !t.classList.contains('hidden'), seen: !!(GameEvents.ensure().tips || {}).night }; });
  ok(s7.st === 'fight' && !s7.shown && !s7.seen, `${K} 7: no night tip over the fight (and it isn't marked seen)`);
  await p.screenshot({ path: OUT + K + '_7_night_fight.png' });
  await E(p, () => { const sc = Game.fishing; sc.fight = null; sc.hooked = null; document.body.classList.remove('boss-show'); sc._setState('idle'); });
  await W(p, 800);
  ok(await E(p, () => { const t = document.getElementById('evg-tip'); return !!t && !t.classList.contains('hidden') && !!GameEvents.ensure().tips.night; }), `${K} 7: the tip shows once the fight is over`);
  await fresh(p);

  /* 8. photo mode: the frame preview (and polaroid caption) sits above the controls */
  await E(p, () => Game.switchScene('tank')); await W(p, 900);
  await E(p, () => { PhotoMode.enter(); PhotoMode.setFrame('polaroid'); }); await W(p, 500);
  const s8 = await E(p, () => { const f = document.querySelector('#v4d-photo .v4p-frame').getBoundingClientRect(), b = document.querySelector('#v4d-photo .v4p-bottom').getBoundingClientRect(), g = Game.canvas.getBoundingClientRect(); return { fb: f.bottom, gb: g.bottom, gt: g.top, ct: b.top, fh: f.height, gh: g.height }; });
  if (phone) ok(s8.fb <= s8.ct + 1 && s8.gb <= s8.ct + 1 && Math.abs(s8.fh - s8.gh) < 2 && s8.gh > 500, `${K} 8: the viewfinder ends above the controls (frame ${Math.round(s8.fb)} ≤ controls ${Math.round(s8.ct)}, ${Math.round(s8.gh)} px tall)`);
  else ok(Math.abs(s8.fh - s8.gh) < 2, `${K} 8: the frame preview matches the canvas`);
  await p.screenshot({ path: OUT + K + '_8_photo.png' });
  const shot = await E(p, () => { const r = PhotoMode.shoot(); return r && r.w > 0; });
  ok(shot, `${K} 8: a photo is taken from the viewfinder`);
  await E(p, () => PhotoMode.exit()); await W(p, 500);
  ok(await E(p, () => { const g = Game.canvas.getBoundingClientRect(), v = document.getElementById('viewport').getBoundingClientRect(); return Math.abs(g.height - v.height) < 2 && getComputedStyle(document.getElementById('menu-bar')).display !== 'none'; }), `${K} 8: leaving photo mode restores the canvas and bars`);
  await fresh(p);

  /* 9. shop tabs fit */
  await E(p, () => Game.switchScene('shop')); await W(p, 900); await E(p, () => UIManager.p5CloseModal?.(true));
  const s9 = await E(p, () => { const c = document.getElementById('shop-tabs'), cr = c.getBoundingClientRect(); const T = [...c.querySelectorAll('.shop-tab')]; return { n: T.length, bad: T.filter(t => { const r = t.getBoundingClientRect(), s = t.querySelector('span'); return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || r.right > innerWidth || (s && s.scrollWidth > s.clientWidth + 1) || t.scrollWidth > t.clientWidth + 1; }).map(t => t.textContent.trim()), scroll: c.scrollWidth > c.clientWidth + 1 }; });
  ok(s9.n >= 6 && !s9.bad.length && !s9.scroll, `${K} 9: all ${s9.n} shop tabs fit with full labels (${s9.bad.join(',') || 'ok'})`);
  if (phone) ok(await E(p, () => { const t = document.querySelector('#shop-tabs .shop-tab:last-child'); const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest('.shop-tab') === t); }), `${K} 9: the last tab is tappable`);
  await p.screenshot({ path: OUT + K + '_9_shoptabs.png' });
  await fresh(p);

  /* 10. 冷藏舱 survives the page closing mid-trip */
  await enterTroll(p, 0);
  await E(p, () => { Game.state.boat.lv.cold = 2; Game.fishing._troll.startRun(); }); await W(p, 700);
  const h0 = await E(p, () => { const T = Game.fishing._troll; for (const id of [51, 56]) { const f = new Fish(id, 'basket'); f.birthScale = 0.6; T.hold.push(f); } T.run.haul = 200; T.run.catches.push(51, 56); Game._autosave(); const d = JSON.parse(localStorage.getItem('aquaworld_saves'))[Game.slotId].data; return { slot: Game.slotId, coins: Game.state.coins, key: d.trollHold, val: T.hold.reduce((a, f) => a + Voyage.value(f), 0), bonus: Math.round(200 * (Boat.eff().fresh || 0)) }; });
  ok(h0.key && h0.key.fish.length === 2 && h0.key.run.haul === 200, `${K} 10: a mid-trip save carries the hold (${h0.key ? h0.key.fish.length : 0} fish)`);
  await p.reload(); await W(p, 600);
  await E(p, s => Game.loadSave(s), h0.slot); await W(p, 2000);
  const h1 = await E(p, () => ({ coins: Game.state.coins, toast: [...document.querySelectorAll('.notification')].some(n => /冷藏舱的 2 条鱼/.test(n.textContent)), key: !!JSON.parse(localStorage.getItem('aquaworld_saves'))[Game.slotId].data.trollHold, runs: (Game.state.boat.routes.offshore || {}).runs || 0 }));
  ok(h1.toast, `${K} 10: after the reload the captain sells the hold and says so`);
  ok(Math.abs((h1.coins - h0.coins) - (h0.val + h0.bonus)) <= 2 /* per-fish rounding */, `${K} 10: coins +${h1.coins - h0.coins} (= hold ${h0.val} + co-op bonus ${h0.bonus})`);
  ok(!h1.key, `${K} 10: the hold is cleared from the save once sold (no double sale on the next reload)`);
  await p.screenshot({ path: OUT + K + '_10_hold.png' });
  await fresh(p);

  /* 11. the new species dive */
  const pools = await E(p, () => ({ tro: DIVE_ZONES.tropical.net.filter(id => id > 60), coast: [...DIVE_ZONES.coastal.net, ...DIVE_ZONES.coastal.photo].filter(id => id > 60), deep: DIVE_ZONES.deep.net.filter(id => id > 60), polar: DIVE_ZONES.polar.net.filter(id => id > 60), sub: Object.entries(DIVE_ZONES).every(([z, Z]) => [...Z.net, ...Z.photo].every(id => FISH_INFO[id].zones.includes(z))) }));
  ok(pools.tro.length >= 3 && pools.coast.length >= 2 && pools.deep.length >= 2 && pools.polar.length >= 2 && pools.sub, `${K} 11: dive pools list the new reef / shallow / deep / polar species (${JSON.stringify(pools)})`);
  await E(p, () => { window.getCurrentSeason = () => 'summer'; });
  await diveZone(p, 'tropical');
  const s11 = await E(p, () => { const d = Game.dive, c = {}; for (let i = 0; i < 2000; i++) { const id = d._pickNet(); c[id] = (c[id] || 0) + 1; } const nw = [61, 62, 63].map(id => c[id] || 0); return { nw, tot: nw.reduce((a, b) => a + b, 0) }; });
  ok(s11.nw.every(n => n > 60) && s11.tot < 1000, `${K} 11: tropical dives net 镰鱼 / 箱鲀 / 蓝点魟 at uncommon odds (${s11.nw.join('/')} of 2000)`);
  const s11b = await E(p, () => {
    const d = Game.dive; d.cat.y = 300; d._tryCharge(); const c = d.cat;
    const o = d.fish[0]; o.f = new Fish(61, 'wild'); o.f.age = 0; o.x = c.x + c.facing * 40; o.y = c.y; o.friend = false;
    d._netResolve();
    const inBag = d.bag.some(f => f.type === 61);
    d._snap({ f: (() => { const f = new Fish(66, 'wild'); f.age = 7200; return f; })(), o: {}, x: c.x, y: c.y, big: true });
    return { inBag, codex: !!Game.state.collection[66], photo: (diveData(Game.state).photos || {})[66] || 0 };
  });
  ok(s11b.inBag, `${K} 11: the net catches a 镰鱼`);
  ok(s11b.codex && s11b.photo === 1, `${K} 11: photographing a 叶海龙 records it in the codex`);
  await p.screenshot({ path: OUT + K + '_11_dive.png' });
  await fresh(p);

  /* 12. the story guide stays off the aquarium hall header */
  await E(p, () => { const gs = Game.state, st = gs.story; for (const c of ['ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8']) st[c] = { stage: 'done', day: 1 }; st.ch2 = { stage: 'invited', day: 1 }; gs.tank.stars = 4; for (const t of [1, 7, 13, 15, 31, 34, 2, 4]) { const f = new Fish(t, 'tank'); f.age = 8000; gs.tankFish.push(f); } Game.switchScene('expo'); });
  await W(p, 1500); await E(p, () => UIManager.p5CloseModal?.(true)); await W(p, 400);
  const s12 = await E(p, () => { const b = document.getElementById('story-bubble'), br = b.getBoundingClientRect(), h = document.querySelector('#v4b-expo .vx-head'), hr = h.getBoundingClientRect(); return { vis: !b.classList.contains('hidden'), ov: br.top < hr.bottom && br.bottom > hr.top && br.left < hr.right && br.right > hr.left }; });
  ok(s12.vis && !s12.ov, `${K} 12: the chapter-2 guide bubble shows below the hall header, not over it`);
  await p.screenshot({ path: OUT + K + '_12_expo.png' });

  ok(!p.errs.length, `${K}: no page errors ${p.errs.slice(0, 3).join(' | ')}`);
  await p.context().close();
}

(async () => {
  const which = process.argv[2] || 'both';
  const b = await chromium.launch();
  try {
    if (which === 'desktop' || which === 'both') await run(b, 'desktop');
    if (which === 'phone' || which === 'both') await run(b, 'phone');
  } finally { await b.close(); }
  console.log(fails ? `\n${fails} FAIL` : '\nALL POLISH CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
