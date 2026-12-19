// Functional checks + screenshots for phase 7. Usage: node t2.js [desk|phone]
const { open, start, advance, shot, clearToasts } = require('./lib');
const kind = process.argv[2] || 'desk';
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
(async () => {
  const { browser, page, errors } = await open(kind);
  await start(page);
  const P = kind;

  // 1. hunger over time, feeding
  const h0 = await page.evaluate(() => Game.state.tankFish.map(f => f.hunger));
  await advance(page, 600);
  const h1 = await page.evaluate(() => Game.state.tankFish.map(f => f.hunger));
  ok(h1[0] - h0[0] > 15 && h1[0] - h0[0] < 20, `hunger +${(h1[0] - h0[0]).toFixed(1)} over 600 game min (≈17 expected)`);
  await page.evaluate(() => { Game.state.inventory.fish_food = 5; Game.feedFish(); });
  await page.waitForTimeout(16000);
  const h2 = await page.evaluate(() => Game.state.tankFish.map(f => Math.round(f.hunger)));
  ok(h2.some((h, i) => h < h1[i] - 15), `feeding lowered hunger ${h1.map(Math.round)} → ${h2}`);

  // 2. dirty tank
  await page.evaluate(() => { Clock.hold('test'); Game.state.tank.clean = 18; for (const f of Game.state.tankFish) { f.mood = 25; f.hunger = 80; } Game.state.clock.minute = 660; });
  await page.waitForTimeout(2500); await clearToasts(page);
  await shot(page, `${P}_dirty_tank`);
  // cleaning: wipe strokes across the canvas
  await page.evaluate(() => UIManager.tankTool('clean'));
  const st0 = await page.evaluate(() => Game.state.stamina);
  const box = await page.locator('#game-canvas').boundingBox();
  await page.mouse.move(box.x + 40, box.y + box.height * 0.5); await page.mouse.down(); // V7: start below the 「下一步」 note in the top-left
  for (let i = 0; i <= 12; i++) await page.mouse.move(box.x + 40 + (box.width - 80) * i / 12, box.y + box.height * 0.5 + Math.sin(i) * 30);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.25);
  await shot(page, `${P}_cleaning_stroke`);
  const mid = await page.evaluate(() => Game.state.tank.clean);
  await page.evaluate(() => { const tk = Game.tank, W = tk.W, H = tk.H;
    for (let k = 0; k < 16; k++) for (let i = 0; i <= 24; i++) tk._p7StrokeTo(W * (k % 2 ? 1 - i / 24 : i / 24), H * (k + 0.5) / 16);
    for (const xf of [0.02, 0.98]) for (let i = 0; i <= 24; i++) tk._p7StrokeTo(W * xf, H * i / 24); });
  await page.mouse.up();
  const cl = await page.evaluate(() => ({ clean: Game.state.tank.clean, st: Game.state.stamina }));
  ok(mid > 18 && cl.clean === 100, `cleaning raised clean 18 → ${mid.toFixed(0)} (mid) → ${cl.clean}`);
  ok(st0 - cl.st === (typeof AQ === 'undefined' ? 3 : 0) || st0 - cl.st === 0, `cleaning cost ${st0 - cl.st} stamina (V7-A: tank care is free)`);
  await page.waitForTimeout(1700);

  // 3. decor: own items, place several, persist through save/load
  await page.evaluate(() => {
    const inv = Game.state.inventory;
    for (const id of ['deco_castle', 'deco_chest', 'deco_lantern', 'deco_diver', 'deco_anemone', 'deco_coral', 'deco_arch', 'deco_fern', 'deco_moss', 'deco_driftwood', 'deco_clam', 'deco_plant']) inv[id] = (inv[id] || 0) + 1;
    for (const f of Game.state.tankFish) { f.mood = 80; f.hunger = 10; }
    UIManager.tankTool('decor');
    const P = [['deco_castle', .16, .15], ['deco_driftwood', .33, .3], ['deco_chest', .46, .55], ['deco_lantern', .56, .45], ['deco_diver', .63, .62], ['deco_arch', .78, .2], ['deco_anemone', .9, .5], ['deco_fern', .25, .7], ['deco_moss', .38, .75], ['deco_clam', .7, .8], ['deco_plant', .52, .1]];
    for (const [id, x, y] of P) { const it = Game.tank.p7PlaceNew(id); it.x = x; it.y = y; }
    Game.tank._p7.sel = Game.state.tank.decor[2];
    UIManager.p7DecorRefresh(true);
  });
  // drag one item from the tray into the tank (coral)
  const coral = page.locator('.p7-item[data-id="deco_coral"]');
  const cb = await coral.boundingBox();
  await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await page.mouse.down();
  await page.mouse.move(cb.x + cb.width / 2, cb.y - 30, { steps: 3 });
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.62, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(600); await clearToasts(page);
  await shot(page, `${P}_decor_mode`);
  const dec = await page.evaluate(() => ({ n: Game.state.tank.decor.length, coral: Game.state.tank.decor.some(d => d.id === 'deco_coral'), b: Aquarium.beauty() }));
  ok(dec.coral && dec.n === 12, `decor placed ${dec.n} (coral dragged in: ${dec.coral}); beauty ${dec.b.total}, themes ${dec.b.themes.map(t => t.name)}`);
  await page.evaluate(() => { UIManager.tankTool('none'); Game._autosave(); Game.loadSave(1); });
  await page.waitForTimeout(800);
  const dec2 = await page.evaluate(() => ({ n: Game.state.tank.decor.length, first: Game.state.tank.decor[0], f: Game.state.tankFish.map(f => [Math.round(f.hunger), Math.round(f.mood)]) }));
  ok(dec2.n === 12 && dec2.first.id === 'deco_castle' && Math.abs(dec2.first.x - 0.16) < 1e-6, `decor persisted after load (${dec2.n}); fish needs persisted ${JSON.stringify(dec2.f)}`);

  // 4. open hours with visitors + star HUD + coin drops
  await page.evaluate(() => {
    Game.switchScene('tank'); UIManager.p5CloseModal(true);
    Clock.hold('test'); Game.state.clock.minute = 840; Game.state.tank.stars = 3; Game.state.tank.history = [120, 130, 110];
    Game.state.tank.clean = 95;
    const tk = Game.tank; for (const f of Game.state.tankFish) f.mood = 95;
    tk._p7.visitT = 0;
    // a few drops on the sand / sinking
    const W = tk.W; tk._p7.coins.push({ x: W * 0.42, y: tk.H * 0.45, vy: 18, kind: 'coin', v: 3, age: 0, rest: false, ph: 1 }, { x: W * 0.6, y: tk.H * 0.3, vy: 18, kind: 'pearl', v: 0, age: 0, rest: false, ph: 2 }, { x: W * 0.3, y: tk.H * 0.6, vy: 18, kind: 'coin', v: 2, age: 0, rest: false, ph: 3 });
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const tk = Game.tank; for (let i = 0; i < 3; i++) { tk._p7.visitT = 0; tk._p7Visitors(0.01); } tk._p7.visitors.forEach((v, i) => { v.x = tk.W * (0.2 + i * 0.3); if (i === 1) v.stopT = 4; }); UIManager.updateHUD(); });
  await page.waitForTimeout(1200); await clearToasts(page);
  await shot(page, `${P}_visitors_stars_coins`);
  // collect a coin by tapping it
  const coin = await page.evaluate(() => { const c = Game.tank._p7.coins.find(c => c.kind === 'coin'); const r = Game.canvas.getBoundingClientRect(); return { x: r.left + c.x, y: r.top + c.y, coins: Game.state.coins, n: Game.tank._p7.coins.length }; });
  await page.mouse.click(coin.x, coin.y);
  await page.waitForTimeout(250);
  await shot(page, `${P}_coin_collect`);
  const coin2 = await page.evaluate(() => ({ coins: Game.state.coins, n: Game.tank._p7.coins.length }));
  ok(coin2.coins > coin.coins && coin2.n === coin.n - 1, `tapping a coin collected it (+${coin2.coins - coin.coins})`);
  // drops fade after 30 s
  await page.evaluate(() => { for (const c of Game.tank._p7.coins) c.age = 31; });
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => Game.tank._p7.coins.length === 0), 'uncollected drops faded after 30s');

  // 5. invaders: driven off
  await page.evaluate(() => Game.tank.p7SpawnInvader('crab'));
  await page.waitForTimeout(800); await clearToasts(page);
  await shot(page, `${P}_invader_warning`);
  await page.waitForTimeout(2600);
  await shot(page, `${P}_invader_crab`);
  const before = await page.evaluate(() => Game.state.coins);
  for (let i = 0; i < 8; i++) {
    const p = await page.evaluate(() => { const v = Game.tank._p7.invader; if (!v || v.phase === 'flee') return null; const r = Game.canvas.getBoundingClientRect(); return { x: r.left + v.x, y: r.top + v.y - 4 }; });
    if (!p) break; await page.mouse.click(p.x, p.y); await page.waitForTimeout(500);
    if (i === 1) await shot(page, `${P}_invader_hit`);
  }
  const drv = await page.evaluate(() => ({ td: Aquarium.today().invader, coins: Game.state.coins }));
  ok(drv.td === 'driven' && drv.coins > before, `crab driven off, reward +${drv.coins - before}`);
  // jellyfish & seagull look
  await page.evaluate(() => { Game.tank._p7.invader = null; Game.tank.p7SpawnInvader('jellyfish'); });
  await page.waitForTimeout(4500); await clearToasts(page);
  await shot(page, `${P}_invader_jelly`);
  await page.evaluate(() => { Game.tank._p7.invader = null; Game.tank.p7SpawnInvader('seagull'); });
  await page.waitForTimeout(2900); await clearToasts(page);
  await shot(page, `${P}_invader_gull`);
  // ignored → scares
  const m0 = await page.evaluate(() => Aquarium.avgMood());
  await page.evaluate(() => { const v = Game.tank._p7.invader; v.life = 19.9; });
  await page.waitForTimeout(400);
  const sc = await page.evaluate(() => ({ td: Aquarium.today().invader, m: Aquarium.avgMood(), fear: Game.state.tank.fear }));
  ok(sc.td === 'scared' && sc.m < m0 - 10, `ignored seagull scared fish: mood ${m0.toFixed(0)} → ${sc.m.toFixed(0)}, fear ${sc.fear}`);

  // 6. fish detail
  await page.evaluate(() => { Game.state.tankFish[0].hunger = 72; Game.state.tankFish[0].mood = 33; Game.showFishDetail('tank', 0); });
  await page.waitForTimeout(500);
  await shot(page, `${P}_fish_detail`);
  await page.evaluate(() => Game.closeFishDetail());

  // 7. full day: run 06:00 → 22:00 then sleep → summary
  await page.evaluate(() => { Clock.release('test'); Game.state.clock.minute = 480; Game.state.tank.today = Aquarium._freshToday(Game.state); for (const f of Game.state.tankFish) { f.hunger = 30; f.mood = 70; } });
  await advance(page, 840);
  const day = await page.evaluate(() => ({ td: Aquarium.today(), coins: Game.state.coins }));
  ok(day.td.visitors > 0 && day.td.credited === day.td.tickets, `day: ${day.td.visitors} visitors, ${day.td.tickets} tickets credited`);
  await page.evaluate(() => Game.sleep());
  await page.waitForTimeout(2500); await clearToasts(page);
  await shot(page, `${P}_day_summary`);
  const sum = await page.evaluate(() => document.querySelector('.p5-summary')?.innerText || '');
  ok(sum.includes('门票收入'), 'summary shows 门票收入');
  console.log(sum.split('\n').filter(Boolean).slice(0, 30).join(' | '));
  console.log(errors.length ? errors.join('\n') : 'no page errors');
  await browser.close();
})();
