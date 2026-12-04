// V3-G playtest: festivals, fish runs, weather events, night fishing, ice fishing, goldfish scooping.
// Usage: node tools/playtests/events/playtest.js [outDir]   (desktop 1440×900 and phone 390×844, deviceScaleFactor 2)
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..');
const OUT = (process.argv[2] || require('path').resolve(__dirname, '../../../.smoke/playtests/events')).replace(/\/?$/, '/');
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await p.evaluate(() => {
    Game.newGame(1); Story.skip?.(); UIManager.p5CloseModal?.(true);
    const st = Game.state.story; for (const k of ['ch2', 'ch3', 'ch4', 'ch5', 'ch6']) st[k] = { stage: 'done', day: 1 }; // chapters are tested elsewhere
    Game.state.unlockedZones = FISHING_ZONES.map(z => z.id);
  });
  await W(p, 1000);
  await p.evaluate(() => UIManager.p5CloseModal?.(true));
}
/** Go fishing at `zone` on calendar day spec, time, weather (no fish run unless asked). */
async function fishAt(p, { zone, fest, festDay = 1, season, ds = 3, minute = 600, weather = 'sunny', run = null }) {
  await p.evaluate(({ zone, fest, festDay, season, ds, minute, weather, run }) => {
    const gs = Game.state; Game.fishing && Game.fishing._cancelAll(); GameEvents.hideBanner();
    if (fest) GameEvents.debug.festival(fest, festDay, minute); else GameEvents.debug.season(season, ds);
    GameEvents.debug.time(minute); GameEvents.debug.weather(weather); GameEvents.debug.run(run && run[0], run && run[1]);
    const e = GameEvents.ensure(); delete e.force.typhoonDay; e.force.noTyphoonDay = Clock.state().day; GameEvents._rev++;
    gs.currentZone = zone; gs.stamina = gs.maxStamina || 100; Clock.hold('test');
    if (Game.scene !== 'fishing') Game.switchScene('fishing');
    Game.fishing.debugSpecies = null;
  }, { zone, fest, festDay, season, ds, minute, weather, run });
  await W(p, 900);
}
async function canvasPt(p, fx = 0.6, fy = 0.75) { return p.evaluate(({ fx, fy }) => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * fx, y: r.top + r.height * fy }; }, { fx, fy }); }
async function waitState(p, states, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const s = await p.evaluate(() => Game.fishing.state); if (states.includes(s)) return s; await W(p, 20); }
  return null;
}
async function press(p, pt, touch) { if (touch) await p.touchscreen.tap(pt.x, pt.y); else { await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await W(p, 30); await p.mouse.up(); } }
/** Real cast with the mouse: hold until the power meter reaches `power`. */
async function cast(p, power = 0.6) {
  const pt = await canvasPt(p);
  await p.mouse.move(pt.x, pt.y); await p.mouse.down();
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) { const pw = await p.evaluate(() => Game.fishing.power); if (pw >= power - 0.04) break; await W(p, 8); }
  await p.mouse.up();
  return waitState(p, ['wait'], 5000);
}
async function fight(p) {
  let down = true; const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    const s = await p.evaluate(() => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0 }));
    if (s.st !== 'fight') { if (down) await p.mouse.up(); return s.st; }
    const want = s.T < 0.66;
    if (want && !down) { await p.mouse.down(); down = true; } else if (!want && down) { await p.mouse.up(); down = false; }
    await W(p, 10);
  }
  if (down) await p.mouse.up();
  return 'timeout';
}
async function realClick(p, sel, touch) {
  const loc = p.locator(sel).first();
  const box = await loc.boundingBox(); if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await p.evaluate(({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
/** Commit a catch through the real fishing bookkeeping (emits GameBus 'catch'). */
const commit = (p, type, cm) => p.evaluate(({ type, cm }) => { const f = new Fish(type, 'wild'); f.birthScale = 0.6; f.lengthCm = cm || 40; f.weightKg = 1.2; return Game.fishing._commitCatch(f); }, { type, cm });
const banner = p => p.evaluate(() => { const b = document.getElementById('evg-banner'); return b && !b.classList.contains('hidden') ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });

/* ======================= desktop: everything, with asserts ======================= */
async function desktop(b) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); });
  await boot(p);
  const P = 'd_';

  // --- API + calendar ---
  const api = await p.evaluate(() => ({
    fns: ['today', 'biteBonus', 'biteSpeed', 'zoneClosed', 'festivalOn', 'upcoming', 'calendar'].every(k => typeof GameEvents[k] === 'function'),
    t: GameEvents.today(), d7: GameEvents.festivalOn(7), d8: GameEvents.festivalOn(8), d10: GameEvents.festivalOn(10), up: GameEvents.upcoming(1),
    cal: GameEvents.calendar(1).map(f => f.id), decor: ['deco_sakura', 'deco_gf_lantern', 'deco_croaker', 'deco_ice_lantern'].every(id => !!DECOR_DEFS[id] && !!Decor.body[id]),
  }));
  ok(api.fns, 'GameEvents API: today / biteBonus / biteSpeed / zoneClosed / festivalOn / upcoming / calendar');
  ok(!api.t.festival && !api.t.run && !api.t.typhoon, 'day 1 is quiet (no festival, no run, no typhoon)');
  ok(!api.d7 && api.d8 && api.d8.id === 'sakura' && api.d10.last, 'calendar: 樱花钓鱼赛 runs spring 8–10');
  ok(api.up && api.up.fest.id === 'sakura' && api.up.inDays === 7, `upcoming festival from day 1: ${api.up && api.up.fest.name} in ${api.up && api.up.inDays} days`);
  ok(api.cal.join() === 'sakura,matsuri,croaker,icefest', '4 festivals, one per season');
  ok(api.decor, '4 limited festival decorations registered in DECOR_DEFS (from js/events.js)');

  // --- night fishing ---
  await fishAt(p, { zone: 'river', season: 'summer', minute: 1380, weather: 'sunny' });
  const nf = await p.evaluate(() => ({ on: NightFish.on(Game.fishing), eel: GameEvents.biteBonus('river', 34), cat: GameEvents.biteBonus('river', 32), carp: GameEvents.biteBonus('river', 14), sp: GameEvents.biteSpeed('river') }));
  ok(nf.on, 'night: fishing scene is in night mode (lantern, glowing bobber)');
  ok(nf.eel >= 2 && nf.cat >= 2 && nf.carp === 1, `night-only fish bite bonus (鳗鲡 ×${nf.eel}, 鲶鱼 ×${nf.cat}, 鲤鱼 ×${nf.carp})`);
  ok(nf.sp < 1, `bites come a little sooner at night (×${nf.sp})`);
  ok(await p.evaluate(() => { const t = document.getElementById('evg-tip'); return !!t && t.classList.contains('show') && /夜钓/.test(t.textContent); }), 'first-time night tip shown');
  ok(await cast(p, 0.7) === 'wait', 'night: real cast lands');
  // the night pick favours nocturnal fish
  const share = await p.evaluate(() => {
    const F = Game.fishing, cnt = () => { let n = 0; for (let i = 0; i < 1500; i++) if ([32, 34].includes(F._pickSpecies(0.6).id)) n++; return n / 1500; };
    const on = cnt(), bb = GameEvents.biteBonus; GameEvents.biteBonus = () => 1; const off = cnt(); GameEvents.biteBonus = bb; return { on, off };
  });
  ok(share.on > share.off * 1.6, `night picks: 鲶鱼 + 鳗鲡 ${(share.off * 100).toFixed(0)}% → ${(share.on * 100).toFixed(0)}% of river bites with the night bonus`);
  await W(p, 600);
  await p.screenshot({ path: OUT + P + 'night.png' });

  // --- ice fishing + 冬季冰钓节 (polar still locked: the festival boat takes you) ---
  await p.evaluate(() => { const gs = Game.state; Game.fishing._cancelAll(); gs.unlockedZones = gs.unlockedZones.filter(z => z !== 'polar'); GameEvents.debug.festival('icefest', 1, 660); GameEvents.debug.weather('cloudy'); Clock.hold('test'); Game.switchScene('zones'); GameEvents.announce(true); });
  await W(p, 900);
  ok(/冰钓节/.test(await banner(p)), 'icefest: morning banner announces 冬季冰钓节');
  ok(await p.evaluate(() => !!document.querySelector('.chart-zone.evg-fest-open[data-zone="polar"]') && !!document.querySelector('.evg-mk-fest')), 'icefest: sea chart opens the locked polar zone with a 冰钓节 badge');
  await p.screenshot({ path: OUT + P + 'icefest_banner.png' });
  await p.evaluate(() => GameEvents.hideBanner());
  await p.evaluate(() => Game.goToZone('polar'));
  await W(p, 3600);
  const ice0 = await p.evaluate(() => ({ scene: Game.scene, zone: Game.state.currentZone, locked: !Game.state.unlockedZones.includes('polar'), ice: IceFish.on(Game.fishing), hint: Game.fishing._hintText() }));
  ok(ice0.scene === 'fishing' && ice0.zone === 'polar' && ice0.locked, `festival pass: sailed to the polar zone (scene=${ice0.scene}) without unlocking it`);
  ok(ice0.ice, 'winter + polar → ice-fishing mode');
  ok(/凿/.test(ice0.hint), `ice: hint asks to drill first ("${ice0.hint}")`);
  await p.evaluate(() => { Game.state.stamina = 100; Game.fishing.debugSpecies = 25; });
  await press(p, await canvasPt(p));
  await W(p, 500);
  ok(await p.evaluate(() => Game.fishing._evgIce && Game.fishing._evgIce.drillT > 0 && Game.fishing.state === 'idle'), 'ice: first press starts drilling (no cast yet)');
  await p.screenshot({ path: OUT + P + 'ice_drill.png' });
  await W(p, 1500);
  ok(await p.evaluate(() => Game.fishing._evgIce.drilled), 'ice: hole drilled after the auger animation');
  ok(await cast(p, 0.6) === 'wait', 'ice: real cast drops the line down the hole');
  const ice1 = await p.evaluate(() => { const F = Game.fishing, G = F._geo(); return { bx: F.bobber.x, hole: G.holeX, df: F.bobber.df, cod: GameEvents.biteBonus('polar', 25) }; });
  ok(Math.abs(ice1.bx - ice1.hole) <= 5, `ice: bobber sits in the hole (x=${ice1.bx.toFixed(1)}, hole=${ice1.hole})`);
  ok(ice1.df > 0.4 && ice1.df < 0.8, `ice: power sets the depth (df=${ice1.df.toFixed(2)})`);
  ok(ice1.cod >= 2, `ice: cold-water bonus (鳕鱼 ×${ice1.cod})`);
  await W(p, 500);
  await p.screenshot({ path: OUT + P + 'ice.png' });
  const bite = await waitState(p, ['bite'], 30000);
  ok(bite === 'bite', 'ice: a fish bites');
  await W(p, 120);
  await p.mouse.down();
  const fs = await waitState(p, ['fight', 'wait'], 3000);
  ok(fs === 'fight', 'ice: hooked through the hole (same fight loop)');
  await W(p, 900);
  await p.screenshot({ path: OUT + P + 'ice_fight.png' });
  const res = await fight(p);
  ok(res === 'land' || res === 'reveal', `ice: fight ends with the fish landed (${res})`);
  await waitState(p, ['reveal'], 4000); await W(p, 400);
  await p.keyboard.press('Enter'); await W(p, 400);
  const ice2 = await p.evaluate(() => { const f = GameEvents.today().festival; return (GameEvents.ensure().fest[f.key] || {}).n || 0; });
  ok(ice2 === 1, `icefest challenge counts the ice catch (${ice2}/5)`);
  for (let i = 0; i < 4; i++) await commit(p, [25, 35, 29, 26][i], 50);
  const ice3 = await p.evaluate(() => { const f = GameEvents.today().festival, en = GameEvents.ensure().fest[f.key]; return { done: en.done, decor: Game.state.inventory.deco_ice_lantern || 0 }; });
  ok(ice3.done && ice3.decor === 1, 'icefest challenge complete → 冰灯 decoration + rewards');
  ok(/冰钓节挑战完成/.test(await banner(p)), 'icefest completion banner');
  await W(p, 500);
  await p.screenshot({ path: OUT + P + 'icefest_scene.png' });

  // --- 春季樱花钓鱼赛 ---
  await fishAt(p, { zone: 'river', fest: 'sakura', festDay: 1, minute: 480 });
  await p.evaluate(() => GameEvents.announce(true)); await W(p, 400);
  ok(/樱花钓鱼赛/.test(await banner(p)), 'sakura: banner announces the tournament');
  ok(await p.evaluate(() => GameEvents.biteBonus('river', 31) >= 2), 'sakura: 鳜鱼 bite bonus during the tournament');
  await commit(p, 31, 48.5);
  await W(p, 600);
  const sk = await p.evaluate(() => { const f = GameEvents.today().festival, en = GameEvents.ensure().fest[f.key]; return { best: en.best, rank: GameEvents.sakuraBoard(f).rank, chip: GameEvents.fishingChip(Game.fishing) }; });
  ok(sk.best && sk.best.cm === 48.5 && sk.best.score > 0, `sakura: best entry recorded (${sk.best && sk.best.cm} cm, 樱花分 ${sk.best && sk.best.score}, rank ${sk.rank})`);
  ok(sk.chip && /樱花赛/.test(sk.chip.text), 'sakura: fishing HUD chip shows the tournament');
  ok(await p.evaluate(() => GameEvents.ensure().joined.some(k => /sakura/.test(k)) && GameEvents.ensure().joined.some(k => /icefest/.test(k))), 'festival participation recorded in gs.events.joined (+ GameBus festival:join)');
  await p.screenshot({ path: OUT + P + 'sakura_scene.png' });
  await p.evaluate(() => { Game.switchScene('city'); }); await W(p, 300);
  await p.evaluate(() => GameEvents.announce(true)); await W(p, 400);
  await p.screenshot({ path: OUT + P + 'sakura_banner.png' });
  // last day → sleep → ranks on the day summary
  const coins0 = await p.evaluate(() => { GameEvents.debug.festival('sakura', 3, 1300); Game.switchScene('home'); return Game.state.coins; });
  await W(p, 500);
  await p.evaluate(() => Game.sleep());
  await W(p, 3500);
  const sum = await p.evaluate(() => { const c = document.querySelector('#p5-modal .p5-summary'); return { row: c ? (c.querySelector('.evg-ds-row') || {}).textContent || '' : '', coins: Game.state.coins, decor: Game.state.inventory.deco_sakura || 0 }; });
  ok(/樱花钓鱼赛/.test(sum.row) && /第 \d 名/.test(sum.row), `day summary announces the tournament result ("${sum.row.replace(/\s+/g, ' ').slice(0, 40)}")`);
  ok(sum.coins > coins0 && sum.decor === 1, `sakura rewards paid (+${sum.coins - coins0} coins, 樱花枝 decoration)`);
  await p.screenshot({ path: OUT + P + 'sakura_summary.png' });
  await realClick(p, '.ds-go'); await W(p, 2500);
  await p.evaluate(() => { UIManager.p5CloseModal(true); GameEvents.hideBanner(); });

  // --- 秋季大黄鱼汛 ---
  await p.evaluate(() => { GameEvents.debug.festival('croaker', 1, 600); GameEvents.debug.weather('sunny'); const e = GameEvents.ensure(); e.force.noTyphoonDay = Clock.state().day; GameEvents._rev++; Game.switchScene('city'); Game.switchScene('zones'); GameEvents.announce(true); });
  await W(p, 900);
  ok(/大黄鱼汛/.test(await banner(p)), 'croaker: banner announces 秋季大黄鱼汛');
  ok(await p.evaluate(() => !!document.querySelector('.evg-mk-fest')), 'croaker: sea chart badge on 浅海滩涂');
  await p.screenshot({ path: OUT + P + 'croaker_banner.png' });
  const cr = await p.evaluate(() => { const gs = Game.state; gs.bounties = null; _refreshBounties(gs, Date.now()); return { bonus: GameEvents.biteBonus('coastal', 48), bounty: gs.bounties.orders.some(o => o.fishTypeId === 48) }; });
  ok(cr.bonus >= 5, `croaker: 大黄鱼 bite bonus ×${cr.bonus}`);
  ok(cr.bounty, 'croaker: the bounty board offers a 大黄鱼 order (content.js hook)');
  await fishAt(p, { zone: 'coastal', fest: 'croaker', festDay: 1, minute: 600 });
  for (let i = 0; i < 5; i++) await commit(p, 48, 60);
  const cr2 = await p.evaluate(() => { const f = GameEvents.today().festival, en = GameEvents.ensure().fest[f.key]; return { n: en.n, done: en.done, decor: Game.state.inventory.deco_croaker || 0 }; });
  ok(cr2.done && cr2.n === 5 && cr2.decor === 1, `croaker bounty: 5 大黄鱼 → done, 黄鱼渔篓 decoration (n=${cr2.n})`);
  await W(p, 400);
  await p.screenshot({ path: OUT + P + 'croaker_scene.png' });

  // --- fish run (鱼汛) ---
  await fishAt(p, { zone: 'river', season: 'spring', ds: 20, minute: 720 });
  const base = await p.evaluate(() => { const F = Game.fishing; let n = 0; for (let i = 0; i < 600; i++) if (F._pickSpecies(0.5).id === 14) n++; return n / 600; });
  await p.evaluate(() => GameEvents.debug.run('river', 14));
  const boosted = await p.evaluate(() => { const F = Game.fishing; let n = 0; for (let i = 0; i < 600; i++) if (F._pickSpecies(0.5).id === 14) n++; return n / 600; });
  ok(boosted > base * 1.8, `fish run: 鲤鱼 share of river bites ${(base * 100).toFixed(0)}% → ${(boosted * 100).toFixed(0)}%`);
  ok(await p.evaluate(() => GameEvents.biteSpeed('river') < 1 && GameEvents.biteBonus('river', 14) === 4), 'fish run: ×4 weight and faster bites in that zone');
  await p.evaluate(() => { Game.fishing._cancelAll(); Game.switchScene('zones'); GameEvents.announce(true); });
  await W(p, 900);
  ok(/鱼汛/.test(await banner(p)), 'fish run: banner');
  ok(await p.evaluate(() => !!document.querySelector('.evg-mk-run')), 'fish run: sea chart marker');
  await p.screenshot({ path: OUT + P + 'fish_run.png' });

  // --- rain → river fish active ---
  const rain = await p.evaluate(() => { GameEvents.debug.run(null); GameEvents.debug.weather('rainy'); return { rain: GameEvents.today().rain, b: GameEvents.biteBonus('river', 14), m: GameEvents.biteBonus('coastal', 3), item: GameEvents.bannerItems().some(i => i.kind === 'rain') }; });
  ok(rain.rain && rain.b >= 1.6 && rain.m === 1 && rain.item, `rain: river fish active (鲤鱼 ×${rain.b}, sea fish ×${rain.m})`);

  // --- typhoon ---
  await p.evaluate(() => { GameEvents.debug.season('summer', 20); GameEvents.debug.typhoon(true); Game.switchScene('city'); Game.switchScene('zones'); GameEvents.hideBanner(); });
  await W(p, 900);
  const ty = await p.evaluate(() => ({ t: GameEvents.today().typhoon, ocean: !!GameEvents.zoneClosed('ocean'), deep: !!GameEvents.zoneClosed('deep'), river: !!GameEvents.zoneClosed('river'), marks: document.querySelectorAll('.evg-mk-closed').length, want: GameEvents.today().closed.filter(z => document.querySelector(`#zone-view .chart-zone[data-zone="${z}"]`)).length }));
  ok(ty.t && ty.ocean && ty.deep && !ty.river, 'typhoon: ocean + deep closed, river open');
  ok(ty.marks >= 2 && ty.marks === ty.want, `typhoon: sea chart marks ${ty.marks} closed zones (ocean, deep${ty.want > 2 ? ', 远洋渔场' : ''})`); // V3-E: offshore closes too
  const hit = await realClick(p, '.zc-act-fish[data-zone="ocean"]');
  await W(p, 1200);
  const ty2 = await p.evaluate(() => ({ scene: Game.scene }));
  ok(hit && ty2.scene === 'zones', `typhoon: real click on 开放海洋 钓鱼 is refused (scene=${ty2.scene})`);
  ok(/台风封海/.test(await banner(p)), 'typhoon: clear message banner');
  await p.screenshot({ path: OUT + P + 'typhoon.png' });
  await p.evaluate(() => { GameEvents.debug.typhoon(false); GameEvents.hideBanner(); });

  // --- 夏日祭 goldfish scooping ---
  await p.evaluate(() => { GameEvents.debug.festival('matsuri', 1, 1140); GameEvents.debug.weather('sunny'); const e = GameEvents.ensure(); e.force.noTyphoonDay = Clock.state().day; GameEvents._rev++; Game.switchScene('city'); GameEvents.announce(true); });
  await W(p, 900);
  ok(/夏日祭/.test(await banner(p)), 'matsuri: banner announces 夏日祭');
  await p.screenshot({ path: OUT + P + 'matsuri_banner.png' });
  ok(await realClick(p, '.evg-b-act'), 'matsuri: 去捞金鱼 button is clickable');
  await W(p, 600);
  ok(await p.evaluate(() => !document.getElementById('evg-scoop').classList.contains('hidden') && Clock.isHeld('scoop')), 'matsuri: scooping overlay open, clock held');
  await p.screenshot({ path: OUT + P + 'scoop_intro.png' });
  await realClick(p, '.gfs-go'); await W(p, 300);
  const basket0 = await p.evaluate(() => Game.state.basket.length);
  for (let k = 0; k < 4; k++) {
    const f = await p.evaluate(() => { const g = GoldfishScoop, r = g.cv.getBoundingClientRect(), f = g.fish.find(o => !o.caught && o.k === 'red'); f.sp = 0; f.flee = 0; f.x = g.tub.x + (Math.random() - 0.5) * 60; f.y = g.tub.y + (Math.random() - 0.5) * 60; for (const o of g.fish) if (o !== f && !o.caught && Math.hypot(o.x - f.x, o.y - f.y) < 90) { o.x = g.tub.x - g.tub.r * 0.6; o.y = g.tub.y + g.tub.r * 0.5; } return { x: r.left + f.x, y: r.top + f.y }; });
    await p.mouse.move(f.x - 30, f.y); await p.mouse.down(); await p.mouse.move(f.x, f.y, { steps: 3 }); await W(p, 120);
    if (k === 1) await p.screenshot({ path: OUT + P + 'scoop_play.png' });
    await p.mouse.up(); await W(p, 250);
  }
  const sc = await p.evaluate(() => ({ n: GoldfishScoop.st.bowl.length, score: GoldfishScoop.st.score, dur: GoldfishScoop.st.dur }));
  ok(sc.n >= 3, `matsuri: scooped ${sc.n} goldfish with real drags (paper strength ${sc.dur.toFixed(2)})`);
  await p.evaluate(() => GoldfishScoop.finish()); await W(p, 700);
  await p.screenshot({ path: OUT + P + 'scoop_end.png' });
  const gf = await p.evaluate(() => ({ decor: Game.state.inventory.deco_gf_lantern || 0, basket: Game.state.basket.length, left: GameEvents.matsuriPlaysLeft() }));
  ok(gf.decor === 1, 'matsuri: 3+ goldfish → 金鱼灯 decoration');
  ok(gf.basket === basket0 + 1, 'matsuri: took a goldfish home (basket +1)');
  ok(gf.left === 2, `matsuri: plays left today ${gf.left}`);
  await realClick(p, '.gfs-ok'); await W(p, 300);
  ok(await p.evaluate(() => document.getElementById('evg-scoop').classList.contains('hidden') && !Clock.isHeld('scoop')), 'matsuri: closing the stall releases the clock');
  // paper tears when abused
  const torn = await p.evaluate(() => { GameEvents.openScoop(); GoldfishScoop.start(); const s = GoldfishScoop.st; s.down = true; s.px = GoldfishScoop.tub.x; s.py = GoldfishScoop.tub.y; for (let i = 0; i < 400 && s.pois === 3; i++) { s.vx = 40; GoldfishScoop._update(1 / 60); } const r = { pois: s.pois }; GoldfishScoop.close(); return r; });
  ok(torn.pois === 2, 'matsuri: wet, swished paper tears (a poi is used up)');

  // --- calendar from the top bar ---
  await p.evaluate(() => GameEvents.hideBanner());
  ok(await realClick(p, '#env-strip'), 'env strip clickable');
  await W(p, 300);
  ok(await realClick(p, '.evg-pop-cal'), 'env popover: 节日日历 button');
  await W(p, 500);
  ok(await p.evaluate(() => document.querySelectorAll('.evg-cal-row').length === 4 && !!document.querySelector('.evg-cal-row.now')), 'calendar modal lists the 4 festivals, today highlighted');
  await p.screenshot({ path: OUT + P + 'calendar.png' });
  await realClick(p, '.evg-cal-close'); await W(p, 300);

  // --- save / load (+ an old save without gs.events) ---
  const sv = await p.evaluate(() => { Game.save(2); const before = JSON.stringify(Game.state.events.fest); return before; });
  await p.reload(); await W(p, 600);
  const ld = await p.evaluate(() => { Game.loadSave(2); return JSON.stringify(Game.state.events.fest); });
  ok(ld === sv && ld.length > 10, 'save / load keeps festival progress (gs.events)');
  const old = await p.evaluate(() => { const all = SaveSystem.getAll(); delete all[2].data.events; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(2); const e = Game.state.events; return !!e && typeof e.fest === 'object' && Number.isFinite(e.seed); });
  ok(old, 'an old save without events loads with defaults');
  ok(!errs.length, `desktop: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}

/* ======================= phone 390×844: screenshots + touch ======================= */
async function phone(b) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  const P = 'p_';
  await fishAt(p, { zone: 'river', season: 'summer', minute: 1380, weather: 'sunny' });
  await p.evaluate(() => { const F = Game.fishing; F.power = 0.7; F._cast(); }); await W(p, 1800);
  ok(await p.evaluate(() => NightFish.on(Game.fishing) && Game.fishing.state === 'wait'), 'phone night fishing');
  await p.screenshot({ path: OUT + P + 'night.png' });
  await fishAt(p, { zone: 'polar', fest: 'icefest', festDay: 2, minute: 700, weather: 'sunny' });
  await press(p, await canvasPt(p), true); await W(p, 1900);
  await p.evaluate(() => { const F = Game.fishing; F.power = 0.65; F._cast(); }); await W(p, 1600);
  ok(await p.evaluate(() => IceFish.on(Game.fishing) && Game.fishing._evgIce.drilled && Game.fishing.state === 'wait'), 'phone ice: tap drills the hole, then the line goes down');
  await p.screenshot({ path: OUT + P + 'ice.png' });
  await p.evaluate(() => { Game.fishing._cancelAll(); Game.switchScene('city'); GameEvents.announce(true); }); await W(p, 700);
  await p.screenshot({ path: OUT + P + 'icefest_banner.png' });
  // sakura
  await fishAt(p, { zone: 'river', fest: 'sakura', festDay: 2, minute: 480 });
  await commit(p, 31, 45);
  await W(p, 500);
  await p.screenshot({ path: OUT + P + 'sakura_scene.png' });
  await p.evaluate(() => { Game.switchScene('city'); GameEvents.announce(true); }); await W(p, 700);
  await p.screenshot({ path: OUT + P + 'sakura_banner.png' });
  // croaker
  await p.evaluate(() => { GameEvents.debug.festival('croaker', 2, 600); GameEvents.debug.weather('cloudy'); Game.switchScene('zones'); GameEvents.announce(true); }); await W(p, 900);
  await p.screenshot({ path: OUT + P + 'croaker_banner.png' });
  await fishAt(p, { zone: 'coastal', fest: 'croaker', festDay: 2, minute: 600, weather: 'cloudy' });
  await commit(p, 48, 55);
  await W(p, 500);
  await p.screenshot({ path: OUT + P + 'croaker_scene.png' });
  // fish run
  await p.evaluate(() => { Game.fishing._cancelAll(); GameEvents.debug.season('spring', 20); GameEvents.debug.weather('sunny'); GameEvents.debug.run('river', 14); Game.switchScene('city'); Game.switchScene('zones'); GameEvents.announce(true); }); await W(p, 900);
  ok(/鱼汛/.test(await banner(p)), 'phone fish run banner');
  await p.screenshot({ path: OUT + P + 'fish_run.png' });
  // typhoon
  await p.evaluate(() => { GameEvents.debug.run(null); GameEvents.debug.season('autumn', 20); GameEvents.debug.typhoon(true); Game.switchScene('city'); Game.switchScene('zones'); GameEvents.announce(true); }); await W(p, 900);
  ok(/台风/.test(await banner(p)), 'phone typhoon banner');
  await p.screenshot({ path: OUT + P + 'typhoon.png' });
  // matsuri with touch
  await p.evaluate(() => { GameEvents.debug.typhoon(false); GameEvents.debug.festival('matsuri', 2, 1140); GameEvents.debug.weather('sunny'); Game.switchScene('city'); GameEvents.announce(true); }); await W(p, 900);
  await p.screenshot({ path: OUT + P + 'matsuri_banner.png' });
  ok(await realClick(p, '.evg-b-act', true), 'phone: 去捞金鱼 tap');
  await W(p, 500);
  await realClick(p, '.gfs-go', true); await W(p, 300);
  let caught = 0;
  for (let k = 0; k < 3; k++) {
    const f = await p.evaluate(() => { const g = GoldfishScoop, r = g.cv.getBoundingClientRect(), f = g.fish.find(o => !o.caught && o.k !== 'black'); f.sp = 0; f.flee = 0; f.x = g.tub.x; f.y = g.tub.y; for (const o of g.fish) if (o !== f && !o.caught && Math.hypot(o.x - f.x, o.y - f.y) < 90) { o.x = g.tub.x + g.tub.r * 0.5; o.y = g.tub.y + g.tub.r * 0.5; } return { x: r.left + f.x, y: r.top + f.y }; });
    await p.touchscreen.tap(f.x, f.y); await W(p, 300);
    caught = await p.evaluate(() => GoldfishScoop.st.bowl.length);
    if (k === 0) await p.screenshot({ path: OUT + P + 'scoop_play.png' });
  }
  ok(caught >= 2, `phone: tap-scooped ${caught} goldfish`);
  await p.evaluate(() => GoldfishScoop.finish()); await W(p, 600);
  await p.screenshot({ path: OUT + P + 'scoop_end.png' });
  await realClick(p, '.gfs-ok', true); await W(p, 300);
  await p.evaluate(() => GameEvents.openCalendar()); await W(p, 500);
  await p.screenshot({ path: OUT + P + 'calendar.png' });
  ok(!errs.length, `phone: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try { await desktop(b); await phone(b); }
  catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL EVENTS CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
