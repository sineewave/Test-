// Breeding on game days across 2 sleeps + 3-profile income simulation (real game code, clock-driven).
const { open, start, advance } = require('./lib');
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
const sleep = async page => { await page.evaluate(() => { Game.sleep(); }); await page.waitForTimeout(1500); return page.evaluate(() => { const s = document.querySelector('.p5-summary')?.innerText || ''; UIManager.p5CloseModal(); return s; }); };
(async () => {
  const { browser, page, errors } = await open('desk');
  await start(page);
  // ---- breeding: pair at 20:00 day 1 (same species, spring) ----
  await page.evaluate(() => {
    const gs = Game.state; gs.tankFish = [];
    for (const g of ['M', 'F']) { Game._addTankQuiet(4); const f = gs.tankFish[gs.tankFish.length - 1]; f.gender = g; f.age = 4000; f.mood = 80; }
    Game._addTankQuiet(6);
    gs.clock.minute = 1200;
    UIManager._selectedBreed = { a: 0, b: 1 };
    Game.moveToBreedRoom(0, 1);
  });
  const b0 = await page.evaluate(() => ({ next: Game.nextEggAt(), eta: Game.breedEta(Game.nextEggAt()), court: Game.breeding._secsToLay(), since: Game.state.breedRoom.since }));
  ok(b0.eta === '明早', `paired 20:00 day 1 → next eggs: ${b0.eta}; courting value ${b0.court.toFixed(0)} (≤60 = courting tonight)`);
  await page.waitForTimeout(1200); await page.screenshot({ path: require('path').resolve(__dirname, '../../../.smoke/playtests/aquarium') + '/' + 'desk_breed_courting.png' });
  await advance(page, 120); // 22:00: nothing yet
  ok(await page.evaluate(() => Game.state.breedRoom.eggs.length === 0), 'no eggs during the evening');
  let s1 = await sleep(page);
  const d2 = await page.evaluate(() => ({ eggs: Game.state.breedRoom.eggs.length, hatch: Game.breedEta(Game.state.breedRoom.eggs[0]?.hatchAt), day: Game.state.clock.day, td: Game.state.today }));
  ok(d2.eggs > 0 && d2.hatch === '明早', `after sleep 1 (day ${d2.day}): ${d2.eggs} eggs, hatch ${d2.hatch}`);
  ok(/产卵 [1-9]/.test(s1), 'summary 1 reports eggs: ' + (s1.match(/繁育室[^\n]*\n?[^\n]*/)?.[0] || '').replace(/\n/g, ' '));
  await advance(page, 600);
  ok(await page.evaluate(() => Game.state.breedRoom.fry.length === 0), 'eggs do not hatch during day 2');
  await page.evaluate(() => Game.switchScene('breed')); await page.waitForTimeout(1500);
  await page.screenshot({ path: require('path').resolve(__dirname, '../../../.smoke/playtests/aquarium') + '/' + 'desk_breed_eggs_day2.png' });
  const s2 = await sleep(page);
  const d3 = await page.evaluate(() => ({ fry: Game.state.breedRoom.fry.length, eggs: Game.state.breedRoom.eggs.length, day: Game.state.clock.day }));
  ok(d3.fry === d2.eggs, `after sleep 2 (day ${d3.day}): ${d3.fry} fry hatched, ${d3.eggs} new eggs`);
  ok(/孵化 [1-9]/.test(s2), 'summary 2 reports hatches: ' + (s2.match(/繁育室[^\n]*\n?[^\n]*\n?[^\n]*/)?.[0] || '').replace(/\n/g, ' '));
  // fry feeding still works
  const fed = await page.evaluate(() => { const gs = Game.state; gs.inventory.brine_shrimp = 20; const n = gs.basket.length; for (let i = 0; i < 5; i++) Game.feedFry(0); return gs.basket.length - n; });
  ok(fed === 1, 'fry fed 5× grows into the basket');

  // ---- income simulation: 3 profiles × 3 days, real clock ----
  const res = await page.evaluate(async () => {
    const gs0 = Game.state;
    const mk = (type, vm) => { const f = new Fish(type); f.age = 8000; if (vm) { f.genes.SP = ['A', 'A']; } return f; };
    const profiles = {
      start: { fish: [[4], [6]], decor: [], feeds: 1 },
      mid: { fish: [[1], [2], [15], [4], [6], [5], [8], [9, 'albino']], decor: ['deco_plant', 'deco_plant', 'deco_coral', 'deco_stone', 'deco_driftwood', 'deco_fern'], feeds: 2 },
      great: { fish: [[8], [8, 'a'], [9, 'a'], [10], [11], [18], [19], [24], [27], [12], [20], [4], [5], [6], [7], [16], [17], [28], [4], [5]], decor: Object.keys(DECOR_DEFS).concat(['deco_moss', 'deco_plant', 'deco_fern']), feeds: 2 },
    };
    const out = {};
    for (const [name, P] of Object.entries(profiles)) {
      const gs = gs0; gs.clock.day = 10; gs.clock.minute = 360;
      gs.tankFish = P.fish.map(([t, a]) => mk(t, a)); gs.inventory = {};
      gs.tank = null; Aquarium.ensure(gs);
      gs.tank.decor = P.decor.map((id, i) => { gs.inventory[id] = (gs.inventory[id] || 0) + 1; return { id, x: 0.1 + (i % 10) * 0.08, y: 0.5, flip: false, scale: 1 }; });
      gs.tank.stars = 1; gs.tank.history = []; gs.tank.clean = 90;
      if (name === 'great') { gs.inventory.deluxe_tank = 1; gs.inventory.tank_light = 3; }
      out[name] = [];
      for (let d = 0; d < 6; d++) {
        gs.clock.minute = 360; gs.tank.today = Aquarium._freshToday(gs);
        for (let m = 360; m < 1320; m++) {
          if (m === 480 || (P.feeds > 1 && m === 960)) Aquarium.feedAll(40, gs);
          if (m === 1200 && name !== 'start') gs.tank.clean = Math.max(gs.tank.clean, 98); // the keeper wipes the glass daily
          Clock.advance(1);
        }
        const r = Aquarium.endDay(gs);
        out[name].push({ day: d + 1, visitors: r.visitors, tickets: r.tickets, stars: r.stars, score: r.score, beauty: Aquarium.beauty(gs).total, appeal: Math.round(Aquarium.fishAppeal(gs)), mood: r.mood, clean: r.clean });
        gs.clock.day++; Aquarium.overnight(gs);
      }
    }
    return out;
  });
  console.log('\nprofile | day | visitors | tickets | stars | score | beauty | fishAppeal | mood | clean');
  for (const [n, rows] of Object.entries(res)) for (const r of rows) console.log(`${n} | ${r.day} | ${r.visitors} | ${r.tickets} | ${r.stars} | ${r.score} | ${r.beauty} | ${r.appeal} | ${r.mood} | ${r.clean}`);
  console.log(errors.join('\n') || 'no page errors');
  await browser.close();
})();
