// V4-A 小鲸号 upgrades + voyage routes playtest with real input. Usage: node tools/playtests/voyage/playtest.js [desktop|phone|both]
// Screenshots: .smoke/playtests/voyage/ (or $VOYAGE_SHOTS). Exits 1 on any FAIL.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.VOYAGE_SHOTS || path.join(ROOT, '.smoke/playtests/voyage')) + '/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };

async function boot(kind) {
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    Game.newGame(1); Story.skip?.(); UIManager.p5CloseModal?.(true); Game._onTrip = false;
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny'; window.getCurrentSeason = () => 'autumn';
    window.__night = false; if (typeof GameEvents !== 'undefined') { GameEvents.isNight = () => window.__night; GameEvents.debug.typhoon(false); }
    window.__n = []; const o = Game.notify; Game.notify = (m, k) => { window.__n.push(m); return o.call(Game, m, k); };
    window.__catches = []; GameBus.on('catch', (f, info) => window.__catches.push({ type: f.type, troll: !!(info && info.troll) }));
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => UIManager.p5CloseModal?.(true));
  // toasts are pointer-transparent but sit over the overlay in screenshots
  await page.addStyleTag({ content: '#notification-area{opacity:0!important}' });
  return { browser, page, errors, kind, touch: kind === 'phone' };
}
const E = (page, fn, arg) => page.evaluate(fn, arg);
async function realClick(t, sel) {
  const { page } = t;
  const loc = page.locator(sel).first();
  // (not locator.scrollIntoViewIfNeeded: it waits for a "stable" element, and a striking rod button shakes forever)
  await E(page, sel => { const el = document.querySelector(sel); if (el && el.closest('#v4a-ui')) el.scrollIntoView({ block: 'nearest' }); }, sel);
  const box = await loc.boundingBox();
  if (!box) return false;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const top = await E(page, ({ x, y, sel }) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(sel)); }, { x, y, sel });
  if (t.touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  return top;
}
async function waitFor(page, fn, ms = 8000, arg) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(page, fn, arg)) return true; await page.waitForTimeout(40); } return false; }
/** Visible clickables in the overlay / trolling HUD that something else covers. */
const audit = (page, label, scope = '#v4a-ui') => E(page, ({ label, scope }) => {
  const out = [];
  for (const el of document.querySelectorAll(`${scope} button, ${scope} [role="button"]`)) {
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('.hidden')) continue;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (y > innerHeight - 2 || x > innerWidth - 2) continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el)) continue;
    out.push(`${label}: "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18)}" covered by ${hit.tagName.toLowerCase()}#${hit.id}.${String(hit.className?.baseVal ?? hit.className).split(' ')[0]}`);
  }
  return out;
}, { label, scope });
const B = page => E(page, () => JSON.parse(JSON.stringify(Game.state.boat || null)));
const hideBubble = page => E(page, () => { if (Story._sayG) Story._sayG.until = 0; });
const confirmOk = async t => { await waitFor(t.page, () => !document.getElementById('p5-modal').classList.contains('hidden'), 3000); await t.page.waitForTimeout(350); return realClick(t, '#p5-modal [data-a=ok]'); };

async function run(kind) {
  const t = await boot(kind), { page, errors } = t, K = kind;
  console.log(`== ${K} ==`);
  // ── 1. defaults on a new game, locked until 小鲸号 is repaired ──
  let b = await B(page);
  ok(b && b.lv.sonar === 0 && b.lv.cold === 0 && b.lv.tank === 0 && b.lv.light === 0 && b.paint === 'classic' && b.route === 'offshore' && b.unlocked.join() === 'offshore', `new game: gs.boat defaults (${JSON.stringify(b && b.lv)})`);
  await E(page, () => VoyageUI.open('dock'));
  ok(await E(page, () => !VoyageUI.isOpen() && window.__n.some(m => /还没修好/.test(m))), 'the dock stays shut before chapter 3');
  await E(page, () => { const gs = Game.state; gs.unlockedZones.push('ocean'); gs.story.ch3 = { stage: 'done' }; gs.story.ch4 = { stage: 'done' }; Trolling.checkUnlock(gs, true); gs.coins = 100000; Game.switchScene('bounty'); });
  await page.waitForTimeout(700);
  await E(page, () => UIManager.p5CloseModal?.(true));
  ok(await E(page, () => !!document.querySelector('#bounty-board .v4a-dockcard')), "the captain's board shows the 船坞 card");
  await page.screenshot({ path: OUT + `${K}_0_bounty.png` });
  ok(await realClick(t, '#bounty-board .v4a-dc-go'), '进船坞 is the top element');
  await page.waitForTimeout(500);
  ok(await E(page, () => VoyageUI.isOpen() && VoyageUI.tab === 'dock' && document.querySelectorAll('#v4a-ui .v4a-up').length === 4), 'the dock opens with 4 upgrade cards');
  ok(await E(page, () => document.querySelector('#v4a-ui .v4a-stats td.up') !== null), 'cards show stats before → after');
  await page.screenshot({ path: OUT + `${K}_1_dock.png` });
  let a = await audit(page, 'dock'); ok(!a.length, `dock click audit (${a.join(' | ') || 'clean'})`);
  ok(await E(page, () => { const s = document.querySelector('#v4a-ui .v4a-body'); return s.scrollWidth <= s.clientWidth + 1; }), 'no horizontal overflow in the dock');

  // ── 2. buying upgrades with real clicks (confirm dialog), not enough coins ──
  const c0 = await E(page, () => Game.state.coins);
  ok(await realClick(t, '#v4a-ui .v4a-buy[data-k="sonar"]'), 'sonar 升级 button is the top element');
  ok(await confirmOk(t), 'confirm dialog OK is clickable over the dock');
  await page.waitForTimeout(300);
  b = await B(page);
  const c1 = await E(page, () => Game.state.coins);
  ok(b.lv.sonar === 1 && c0 - c1 === 2000 && b.spent === 2000, `sonar Lv1 bought for 2000 (${c0} → ${c1}, spent ${b.spent})`);
  ok(await E(page, () => /Lv 1\/3/.test(document.querySelector('#v4a-ui .v4a-up[data-k="sonar"] .v4a-lv').textContent)), 'the card re-renders at Lv 1');
  await E(page, () => { Game.state.coins = 100; });
  await E(page, () => VoyageUI.render());
  await realClick(t, '#v4a-ui .v4a-buy[data-k="tank"]');
  await page.waitForTimeout(300);
  ok(await E(page, () => document.getElementById('p5-modal').classList.contains('hidden') && Game.state.boat.lv.tank === 0 && window.__n.some(m => /金币不够/.test(m))), 'not enough coins: no confirm, nothing bought');
  // every level of everything: the costs add up, effects change, the boat reaches 13/13
  const all = await E(page, () => {
    const gs = Game.state; gs.coins = 1e6; const before = gs.coins, e0 = Boat.eff(gs);
    let n = 0; for (const k of BOAT_UP_KEYS) while (Boat.buy(k)) n++;
    const cost = BOAT_UP_KEYS.reduce((s, k) => s + BOAT_UPGRADES[k].cost.reduce((a, b) => a + b, 0), 0) - 2000;
    const e1 = Boat.eff(gs);
    return { n, spent: before - gs.coins, cost, total: Boat.total(gs), max: Boat.maxTotal(), e0, e1, again: Boat.buy('sonar') };
  });
  ok(all.n === all.max - 1 && all.spent === all.cost && all.total === all.max && !all.again, `all upgrades to max: ${all.n} buys, ${all.spent} coins (= ${all.cost}), ${all.total}/${all.max}, no buy past max`);
  ok(all.e1.hold === 12 && all.e1.fuel > 1.6 && all.e1.shadow && all.e1.night && all.e1.rare > all.e0.rare, 'effects at max: 12-slot hold, ×1.65 fuel, sonar shadows, night routes');
  await E(page, () => V3HAch.check()); await page.waitForTimeout(500);
  ok(await E(page, () => !!(Game.state.achievements.v4_boat_1 && Game.state.achievements.v4_boat_all)), 'achievements 新装备 + 最强小鲸号 unlocked');
  await E(page, () => VoyageUI.render()); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + `${K}_2_dock_max.png` });
  // paint: buy with a click, aurora paint needs the aurora route
  await E(page, () => { Game.state.coins = 20000; VoyageUI.render(); });
  ok(await realClick(t, '#v4a-ui .v4a-paint[data-p="coral"]'), 'paint swatch is the top element');
  await confirmOk(t); await page.waitForTimeout(300);
  b = await B(page);
  ok(b.paint === 'coral' && b.paints.includes('coral') && (await E(page, () => Game.state.coins)) === 18000, '珊瑚红 paint bought and applied');
  await realClick(t, '#v4a-ui .v4a-paint[data-p="classic"]'); await page.waitForTimeout(200);
  ok((await B(page)).paint === 'classic', 'switching back to an owned paint is free');
  await E(page, () => Boat.buyPaint('aurora'));
  ok((await B(page)).paints.indexOf('aurora') < 0, '极光 paint stays locked before the aurora route');
  await E(page, () => Boat.setPaint('coral'));

  // ── 3. the sea chart: routes, requirements, unlocks ──
  await E(page, () => { const gs = Game.state; gs.boat.lv = { sonar: 0, cold: 0, tank: 0, light: 0 }; gs.boat.unlocked = ['offshore']; gs.trolling.runs = 0; VoyageUI.render(); });
  ok(await realClick(t, '#v4a-ui .v4a-tab[data-tab="chart"]'), '远航海图 tab is the top element');
  await page.waitForTimeout(300);
  ok(await E(page, () => document.querySelectorAll('#v4a-ui .v4a-node').length === 4 && document.querySelectorAll('#v4a-ui .v4a-node.lk').length === 3), 'chart: 4 routes, 3 locked');
  ok(await realClick(t, '#v4a-ui .v4a-node[data-r="atoll"]'), 'atoll node is the top element');
  await page.waitForTimeout(200);
  ok(await E(page, () => document.querySelector('#v4a-ui .v4a-ri').dataset.r === 'atoll' && document.querySelectorAll('#v4a-ui .v4a-req li').length === 2 && !!document.querySelector('#v4a-ui .v4a-locktag')), 'atoll info: requirements listed, locked');
  await page.screenshot({ path: OUT + `${K}_3_chart_locked.png` });
  const unl = await E(page, () => {
    const gs = Game.state; gs.trolling.runs = 3; const a = Voyage.checkUnlocks(gs, true).map(r => r.id);
    gs.boat.lv.tank = 1; const b = Voyage.checkUnlocks(gs, true).map(r => r.id);
    gs.boat.lv = { sonar: 3, cold: 4, tank: 3, light: 3 }; for (let i = 1; i <= 60; i++) if (FISH_TYPES[i]) gs.collection[i] = gs.collection[i] || { normal: 1 };
    const c = Voyage.checkUnlocks(gs, true).map(r => r.id); VoyageUI.render(); return { a, b, c };
  });
  ok(!unl.a.length && unl.b.join() === 'atoll' && unl.c.join() === 'trench,aurora', `routes open by upgrades + progress (${JSON.stringify(unl)})`);
  ok(await realClick(t, '#v4a-ui .v4a-node[data-r="trench"]'), 'trench node is the top element');
  await page.waitForTimeout(200);
  ok(await realClick(t, '#v4a-ui .v4a-pick'), '设为航线 is the top element');
  await page.waitForTimeout(200);
  ok((await B(page)).route === 'trench' && await E(page, () => !!document.querySelector('#v4a-ui .v4a-curtag')), 'route set to 火山海沟');
  await page.screenshot({ path: OUT + `${K}_4_chart.png` });
  a = await audit(page, 'chart'); ok(!a.length, `chart click audit (${a.join(' | ') || 'clean'})`);
  ok(await E(page, () => { const s = document.querySelector('#v4a-ui .v4a-body'); return s.scrollWidth <= s.clientWidth + 1; }), 'no horizontal overflow in the chart');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(!(await E(page, () => VoyageUI.isOpen())), 'Escape closes the overlay');

  // ── 4. every route: sail, theme, species pool, a catch, the co-op bonus at the end ──
  const ROUTES = ['offshore', 'atoll', 'trench', 'aurora'];
  for (const [ri, r] of ROUTES.entries()) {
    await E(page, r => { const gs = Game.state; gs.boat.route = r; gs.basket = []; gs.stamina = gs.maxStamina; gs.coins = 50000; gs.currentZone = 'offshore'; Game.switchScene('fishing'); }, r);
    await page.waitForTimeout(900);
    await hideBubble(page);
    const card = await E(page, () => ({ name: document.querySelector('#troll-hud .tr-start-name')?.textContent, sub: document.querySelector('#troll-hud .tr-start-sub')?.textContent, theme: Game.fishing._troll.env.theme }));
    const def = await E(page, r => VOYAGE_ROUTES.find(x => x.id === r), r);
    ok(card.theme === def.theme && card.sub.includes(String(def.fuel)), `${r}: start card + sea theme (${card.name} · ${card.sub} · ${card.theme})`);
    await page.screenshot({ path: OUT + `${K}_5_${r}_idle.png` });
    if (ri === 0) { a = await audit(page, 'troll-idle', '#troll-hud'); ok(!a.length, `start card click audit (${a.join(' | ') || 'clean'})`); }
    const s0 = await E(page, () => ({ coins: Game.state.coins, min: Game.state.clock.minute }));
    ok(await realClick(t, '#troll-hud .tr-go'), `${r}: 开始拖钓 is the top element`);
    await page.waitForTimeout(400);
    const s1 = await E(page, () => ({ coins: Game.state.coins, running: Game.fishing._troll.running, route: Game.fishing._troll.runRoute, fuelSec: Game.fishing._troll._fuelSec, min: Game.state.clock.minute }));
    // (the voyage's game time can also pay aquarium tickets meanwhile, hence the small allowance)
    ok(s1.running && s1.route === r && s0.coins - s1.coins <= def.fuel && s0.coins - s1.coins > def.fuel - 100 && s1.min - s0.min >= def.minutes, `${r}: run started, fuel ${s0.coins - s1.coins} coins, ${s1.min - s0.min} min, ${s1.fuelSec}s range`);
    const pick = await E(page, () => {
      const T = Game.fishing._troll, G = T.geo(), pool = Object.keys(T.pool()).map(Number), c = {};
      T.signs = []; for (let sp = 0; sp < 3; sp++) { T.speed = sp; for (const rod of T.rods) for (let i = 0; i < 300; i++) { const d = T.pickSpecies(rod, G); if (d) c[d.id] = (c[d.id] || 0) + 1; } }
      T.speed = 1; return { pool, got: Object.keys(c).map(Number) };
    });
    ok(pick.got.length >= 3 && pick.got.every(id => pick.pool.includes(id)), `${r}: species come from the route pool (${pick.got.length} kinds)`);
    await page.waitForTimeout(1200);
    // a strike on rod 1 with a pool species → 抢竿 by tapping the rod button → fight → land → keep
    const sp = await E(page, () => { const T = Game.fishing._troll, ids = Object.keys(T.pool()).map(Number).filter(id => FISH_TYPES[id].rarity !== 'legendary' && !BOSS_LIST[id]); return ids[0]; });
    await E(page, sp => { const T = Game.fishing._troll, G = T.geo(); T.rods[0].st = 'set'; T._startChase(T.rods[0], FISH_TYPES[sp], G); T.rods[0].fish._refuse = false; T.rods[0].fish.birthScale = 0.5; }, sp);
    ok(await waitFor(page, () => Game.fishing._troll.rods[0].st === 'strike', 6000), `${r}: rod 1 strikes`);
    await hideBubble(page);
    await page.screenshot({ path: OUT + `${K}_6_${r}_strike.png` });
    const pre0 = await E(page, () => ({ st: Game.fishing.state, rod: Game.fishing._troll.rods[0].st, t: Game.fishing._troll.rods[0].t, win: Game.fishing._troll.rods[0].win }));
    ok(await realClick(t, '#troll-hud .tr-rod[data-a="rod0"]'), `${r}: rod button is the top element`);
    await page.waitForTimeout(150);
    ok(await E(page, () => Game.fishing.state === 'fight'), `${r}: 抢竿 → fight (before: ${JSON.stringify(pre0)}, now ${await E(page, () => Game.fishing.state + '/' + Game.fishing._troll.rods[0].st)})`);
    if (await E(page, () => Game.fishing.state !== 'fight')) { // retry through the API so the rest still runs
      await E(page, sp => { const T = Game.fishing._troll, G = T.geo(); T.rods[0].st = 'set'; T.rods[0].fish = null; T._startChase(T.rods[0], FISH_TYPES[sp], G); T.rods[0].fish._refuse = false; T.rods[0].fish.birthScale = 0.5; }, sp);
      await waitFor(page, () => Game.fishing._troll.rods[0].st === 'strike', 6000); await E(page, () => Game.fishing._troll.grabIdx(0));
    }
    await E(page, () => Game.fishing._endFight('land'));
    ok(await waitFor(page, () => Game.fishing.state === 'reveal', 4000), `${r}: landed → reveal card`);
    await page.waitForTimeout(300);
    await E(page, () => Game.fishing._resolveReveal(true));
    const haul = await E(page, () => Game.fishing._troll.run.haul);
    ok(haul > 0 && (await E(page, sp => window.__catches.some(c => c.type === sp && c.troll), sp)), `${r}: catch committed (haul ${haul})`);
    const pre = await E(page, () => Game.state.coins);
    await E(page, () => { const T = Game.fishing._troll; for (const x of T.rods) if (['chase', 'strike', 'hooked'].includes(x.st)) T._miss(x); T.fuel = 0.0005; });
    ok(await waitFor(page, () => !Game.fishing._troll.running, 6000), `${r}: out of fuel, the run ends`);
    const end = await E(page, r => ({ coins: Game.state.coins, last: Game.fishing._troll.last, rs: Game.state.boat.routes[r], fresh: Boat.eff().fresh, card: document.querySelector('#troll-hud .tr-last')?.textContent }), r);
    const want = Math.round(haul * Math.max(0, def.pay - 1 + end.fresh));
    ok(end.last.bonus === want && end.coins - pre === want && end.rs && end.rs.runs === 1 && end.rs.catches >= 1, `${r}: co-op bonus ${end.last.bonus} (= haul ${haul} × ${(def.pay - 1 + end.fresh).toFixed(2)}), route log ${JSON.stringify(end.rs)}`);
    ok(/上一趟：\d+ 条/.test(end.card || ''), `${r}: start card shows the last trip (${end.card})`);
    if (r !== 'offshore') {
      // a few seconds of real trolling for the screenshot
      await E(page, () => { Game.state.stamina = Game.state.maxStamina; Game.fishing._troll.startRun(); });
      await page.waitForTimeout(1500);
      await E(page, () => { const T = Game.fishing._troll, G = T.geo(); T._spawnSign(G); T.signs[T.signs.length - 1].x = G.W * 0.6; T.nextShadow = 0; });
      await page.waitForTimeout(1600);
      await hideBubble(page);
      await page.screenshot({ path: OUT + `${K}_7_${r}_run.png` });
      ok(await E(page, () => { const T = Game.fishing._troll; return !!(T.shadow && T.shadow.def && BOSS_LIST[T.shadow.def.id]); }), `${r}: 彩色声呐 spots a 巨物 shadow`);
      const sh = await E(page, () => { const T = Game.fishing._troll, G = T.geo(), s = T.shadow; s.x = T.lurePos(T.rods[2], G).x; let n = 0; for (let i = 0; i < 300; i++) { const d = T.pickSpecies(T.rods[2], G); if (d && d.id === s.def.id) n++; } return n; });
      ok(sh > 40, `${r}: a lure over the shadow raises that giant (${sh}/300)`);
      await E(page, () => Game.fishing._troll.endRun());
    }
  }
  ok(await E(page, () => Game.state.boat.routes.aurora.runs >= 1), 'aurora trip logged');
  await E(page, () => V3HAch.check()); await page.waitForTimeout(500);
  ok(await E(page, () => !!Game.state.achievements.v4_routes_3), 'achievement 三条航线 unlocked');
  ok(await E(page, () => Boat.buyPaint('aurora') && Game.state.boat.paint === 'aurora'), '极光 paint opens after the aurora trip');

  // ── 5. 冷藏舱: basket full → the fish goes into the hold, sold on arrival ──
  const hold = await E(page, () => {
    const gs = Game.state, sc = Game.fishing, T = sc._troll; gs.boat.route = 'offshore'; gs.stamina = gs.maxStamina;
    while (gs.basket.length < _FISHING_BASKET_CAP) { const f = new Fish(56, 'basket'); gs.basket.push(f); }
    const ok1 = T.startRun();
    const G = T.geo(); T.rods[0].st = 'set'; T._startChase(T.rods[0], FISH_TYPES[56], G); T.rods[0].fish._refuse = false; T.rods[0].fish.birthScale = 0.5;
    return { ok1, basket: gs.basket.length };
  });
  ok(hold.ok1, 'a run starts with a full basket when the boat has a hold');
  await waitFor(page, () => Game.fishing._troll.rods[0].st === 'strike', 6000);
  await E(page, () => Game.fishing._troll.grabIdx(0));
  await E(page, () => Game.fishing._endFight('land'));
  await waitFor(page, () => Game.fishing.state === 'reveal', 4000);
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + `${K}_8_hold_reveal.png` });
  ok(await E(page, () => Game.fishing.reveal.buttons[0].enabled !== false), 'reveal: the keep button is live (放进冷藏舱)');
  await E(page, () => Game.fishing._resolveReveal(true));
  const h1 = await E(page, () => ({ hold: Game.fishing._troll.hold.length, basket: Game.state.basket.length, coins: Game.state.coins, chip: document.querySelector('#troll-hud .tr-hold')?.textContent }));
  ok(h1.hold === 1 && h1.basket === 8, `kept fish went into the hold (${h1.hold}, basket ${h1.basket}, ${h1.chip})`);
  await E(page, () => { Game.fishing._troll.fuel = 0.0005; });
  await waitFor(page, () => !Game.fishing._troll.running, 6000);
  const h2 = await E(page, () => ({ hold: Game.fishing._troll.hold.length, coins: Game.state.coins, last: Game.fishing._troll.last }));
  ok(h2.hold === 0 && h2.last.holdN === 1 && h2.last.hold > 0 && h2.coins >= h1.coins + h2.last.hold, `the hold sold on arrival (+${h2.last.hold}, bonus ${h2.last.bonus})`);
  await E(page, () => { Game.state.basket = []; });

  // ── 6. night: remote routes need 夜航灯组 ──
  const nt = await E(page, () => {
    window.__night = true; const gs = Game.state, T = Game.fishing._troll; gs.boat.route = 'atoll'; gs.boat.lv.light = 0; gs.stamina = gs.maxStamina;
    const a = T.startRun(); const why = window.__n[window.__n.length - 1];
    gs.boat.lv.light = 1; const b = T.startRun(); if (b) T.endRun();
    gs.boat.route = 'offshore'; gs.boat.lv.light = 0; const c = T.startRun(); if (c) T.endRun();
    window.__night = false; gs.boat.lv.light = 3; return { a, why, b, c };
  });
  ok(!nt.a && /夜航灯/.test(nt.why) && nt.b && nt.c, `night: atoll blocked without lights ("${nt.why}"), allowed with Lv1; 远洋 still fine`);

  // ── 7. save / load, old save without gs.boat ──
  const before = await B(page);
  await E(page, () => { Game.save(1); });
  await page.waitForTimeout(200);
  await E(page, () => Game.loadSave(1)); await page.waitForTimeout(900);
  await E(page, () => UIManager.p5CloseModal?.(true));
  const after = await B(page);
  ok(JSON.stringify(after.lv) === JSON.stringify(before.lv) && after.paint === before.paint && after.unlocked.join() === before.unlocked.join() && after.routes.aurora.runs === before.routes.aurora.runs && after.spent === before.spent, `gs.boat survives save/load (${JSON.stringify(after.lv)}, ${after.paint}, ${after.unlocked})`);
  await E(page, () => { const all = SaveSystem.getAll(); delete all[1].data.boat; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(1); });
  await page.waitForTimeout(900);
  await E(page, () => UIManager.p5CloseModal?.(true));
  b = await B(page);
  ok(b && b.lv.sonar === 0 && b.route === 'offshore' && b.paint === 'classic' && b.unlocked.join() === 'offshore', 'an old (v3) save without gs.boat loads with defaults');
  ok(await E(page, () => { const T = Game.fishing && Game.fishing._troll; return !T || T.cost().coins === 30; }), 'old save: trolling costs the classic 30 coins');

  ok(!errors.length, `no page errors (${errors.slice(0, 3).join(' | ')})`);
  await t.browser.close();
}

(async () => {
  const which = process.argv[2] || 'both';
  for (const k of which === 'both' ? ['desktop', 'phone'] : [which]) {
    try { await run(k); } catch (e) { ok(false, `${k} crashed: ${e.stack || e.message}`); }
  }
  console.log(fails ? `\n${fails} FAIL(s)` : '\nALL VOYAGE CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
