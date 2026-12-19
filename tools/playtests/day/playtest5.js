// Phase 5 full-day playtest: node playtest5.js [desktop|phone]
const L = require('./lib5');
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('  FAIL:', m); } else console.log('  ok:', m); };
const ev = (page, fn, a) => page.evaluate(fn, a);
const clk = page => ev(page, () => ({ ...Game.state.clock, abs: (Game.state.clock.day - 1) * 1440 + Game.state.clock.minute }));

(async () => {
  const kind = process.argv[2] || 'desktop';
  const { browser, page, errors, shot } = await L.open(kind);
  console.log(`== ${kind} ==`);
  await ev(page, () => Game.newGame(1));
  // ① naming + letter
  ok(await L.waitFor(page, () => !!document.querySelector('#p5-modal:not(.hidden) .lt-name')), 'new game opens the naming card');
  ok(await ev(page, () => Game.scene) === 'home', 'new game starts at home');
  const c0 = await clk(page);
  ok(c0.day === 1 && c0.minute <= 362, `day 1 at 06:00 (${c0.day} ${c0.minute})`);
  await page.waitForTimeout(1500);
  ok((await clk(page)).minute === c0.minute, 'clock paused while the letter modal is open');
  await page.fill('.lt-name', '小雪');
  await page.click('.lt-go');
  await page.waitForTimeout(500);
  await shot('letter');
  ok(await ev(page, () => Game.state.player.name) === '小雪', 'player names the cat');
  await page.click('.lt-close');
  await page.waitForTimeout(300);
  ok(await ev(page, () => Story.step()) === 'door', 'after the letter: step ② door');
  await page.waitForTimeout(1600);
  await shot('tutorial_door');
  ok(await ev(page, () => !document.getElementById('story-ring').classList.contains('hidden')), 'door highlighted');
  // ② out the door (tap the canvas target)
  const doorRect = await ev(page, () => Game.home.targetRect('door'));
  await L.clickCanvasRect(page, doorRect);
  ok(await L.waitFor(page, () => Game.scene === 'city', null, 8000), 'tapping the door walks out to town');
  ok(await ev(page, () => Story.step()) === 'dock', 'step ③ dock');
  await page.waitForTimeout(400);
  await shot('tutorial_dock');
  await page.click('.town-label[data-for="zones"]');
  await page.waitForTimeout(500);
  await shot('tutorial_river');
  const beforeTrip = await clk(page);
  await page.click('.zone-blob[onclick*="river"]', { force: true, noWaitAfter: true });
  ok(await L.waitFor(page, () => Game.scene === 'fishing', null, 9000), 'river pick sails to the fishing scene');
  await page.waitForTimeout(400);
  const afterTrip = await clk(page);
  ok(afterTrip.abs - beforeTrip.abs >= 30 && afterTrip.abs - beforeTrip.abs <= 34, `boat out costs ~30 game minutes (${afterTrip.abs - beforeTrip.abs})`);
  ok(await ev(page, () => Story.step()) === 'cast', 'step ④ first cast');
  await page.waitForTimeout(700);
  await shot('tutorial_cast');
  // ④ cast, hook, fight
  const stBefore = await ev(page, () => Game.state.stamina);
  ok(await L.cast(page, 0.6) === 'wait', 'cast');
  const castCost = await ev(page, () => typeof V7Day !== 'undefined' ? V7Day.cost('cast') : 2); // V7-A: 2 → 1
  ok(await ev(page, () => Game.state.stamina) === stBefore - castCost, `cast costs ${castCost} stamina`);
  ok(await L.hook(page) === 'fight', 'hooked');
  ok(await L.waitFor(page, () => Game.fishing.state !== 'fight' || document.querySelector('#story-bubble .stb-text').textContent.includes('张力'), null, 1500) && await ev(page, () => document.querySelector('#story-bubble .stb-text').textContent.includes('张力') || Game.fishing.state !== 'fight'), 'captain explains reel tension during the fight');
  let shotTaken = false;
  const res = await L.fight(page, 0.7, async s => { if (!shotTaken && s.T > 0.42) { shotTaken = true; await shot('cat_fight'); } return false; });
  ok(res === 'land' || res === 'reveal', 'landed the fish: ' + res);
  await L.waitState(page, ['reveal'], 4000);
  await page.waitForTimeout(500);
  ok(await ev(page, () => Story.step()) === 'catch', 'step ⑤ catch');
  await shot('tutorial_keep');
  const keep = await ev(page, () => Game.fishing.reveal.buttons[0]);
  await L.clickCanvasRect(page, keep);
  await page.waitForTimeout(400);
  ok(await ev(page, () => Game.state.basket.length) === 1, 'fish in the basket');
  ok(await ev(page, () => Game.state.today.catches.length) === 1, 'today.catches recorded');
  ok(await ev(page, () => Story.step()) === 'tank', 'step ⑥ tank');
  await page.waitForTimeout(1600);
  await shot('cat_happy');
  // nap once per trip
  await ev(page, () => { Game.state.stamina = 40; });
  await page.click('#nap-btn');
  ok(await ev(page, () => Game.state.stamina) === 65, 'nap +25');
  await page.click('#nap-btn');
  ok(await ev(page, () => Game.state.stamina) === 65, 'second nap on the same trip refused');
  ok(await ev(page, () => document.getElementById('energy-btn').classList.contains('hidden')), 'energy-bar button hidden when none owned');
  // 回家 by boat
  const beforeHome = await clk(page);
  await page.click('#home-btn');
  ok(await L.waitFor(page, () => Game.scene === 'home', null, 5000), '回家 boat ride ends at home');
  const afterHome = await clk(page);
  ok(afterHome.abs - beforeHome.abs >= 30 && afterHome.abs - beforeHome.abs <= 33, `ride home costs ~30 minutes (${afterHome.abs - beforeHome.abs})`);
  // ⑥ basket → tank
  await page.click('.menu-btn[data-panel="basket"]');
  await page.waitForTimeout(500);
  const m1 = (await clk(page)).minute; await page.waitForTimeout(1500);
  ok((await clk(page)).minute === m1, 'clock paused while a panel is open');
  await shot('tutorial_totank');
  await page.click('#panel-basket button[onclick*="toTank"]');
  await page.waitForTimeout(300);
  ok(await ev(page, () => Story.step()) === 'watch', 'step ⑦ watch');
  await ev(page, () => UIManager.closePanel());
  await page.waitForTimeout(400);
  const coinsB = await ev(page, () => Game.state.coins);
  await ev(page, () => Game.home.activate('arch'));
  ok(await L.waitFor(page, () => Game.scene === 'tank', null, 8000), 'arch leads to the aquarium');
  ok(await L.waitFor(page, () => Story.step() === 'done', null, 9000), 'watching the fish completes chapter 1');
  await page.waitForTimeout(700);
  await shot('chapter_done');
  ok(await ev(page, c => Game.state.coins - c, coinsB) === 200, 'chapter reward: +200 coins');
  ok(await ev(page, () => Game.state.inventory.lucky_bait) === 1, 'chapter reward: a lure');
  await page.click('.sb-ok').catch(() => {});
  // no passive regen
  await ev(page, () => { Game.state.stamina = 50; });
  await page.waitForTimeout(2500);
  ok(await ev(page, () => Game.state.stamina) === 50, 'no passive regeneration in the tank');
  // energy bar
  await ev(page, () => { Game.state.coins += 200; Game.buyShopItem('energy_bar'); });
  ok(await ev(page, () => Game.state.inventory.energy_bar) === 1, 'energy bar bought (60 coins)');
  ok(await ev(page, () => { UIManager.updateHUD(); return !document.getElementById('energy-btn').classList.contains('hidden'); }), 'energy-bar button shown when owned');
  ok(await ev(page, () => { Game.useEnergyBar(); return Game.state.stamina; }) === 80, 'energy bar +30');
  // exercise
  await ev(page, () => Game.switchScene('home'));
  const ex0 = await clk(page);
  ok(await ev(page, () => Game.exercise()), 'exercise starts');
  await page.waitForTimeout(1300);
  await shot('home_treadmill');
  await L.waitFor(page, () => !Game._p5Busy, null, 6000);
  const ex1 = await clk(page);
  ok(await ev(page, () => Game.state.maxStamina) === 102 && await ev(page, () => Game.state.stamina) === 70, 'exercise: -10 stamina, +2 max');
  ok(ex1.abs - ex0.abs >= 60 && ex1.abs - ex0.abs <= 62, `exercise costs 1 game hour (${ex1.abs - ex0.abs})`);
  ok(await ev(page, () => Game.exercise()) === false, 'exercise once per day');
  // evening at home → sleep before midnight → full
  await ev(page, () => { Game.state.clock.minute = 1290; });
  await page.waitForTimeout(1200);
  await shot('home_night');
  await ev(page, () => Game.home.activate('bed'));
  ok(await L.waitFor(page, () => !!document.querySelector('#p5-modal:not(.hidden) .p5c-actions [data-a=ok]'), null, 6000), 'bed asks to sleep');
  await page.click('#p5-modal [data-a=ok]');
  ok(await L.waitFor(page, () => !!document.querySelector('#p5-modal:not(.hidden) .ds-go'), null, 8000), 'day summary appears');
  await page.waitForTimeout(600);
  await shot('day_summary');
  const sumTxt = await ev(page, () => document.querySelector('.p5-summary').innerText);
  ok(sumTxt.includes('今日渔获') && sumTxt.includes('明天') && sumTxt.includes('繁育室'), 'summary lists catches, tomorrow, breeding');
  await page.click('.ds-go');
  ok(await L.waitFor(page, () => !Game._sleeping, null, 5000), 'woke up');
  const d2 = await clk(page);
  ok(d2.day === 2 && d2.minute <= 361, `day 2 at 06:00 (${d2.day} ${d2.minute})`);
  ok(await ev(page, () => Game.state.stamina === Game.state.maxStamina), 'slept before midnight: full stamina');
  ok(await ev(page, () => Game.state.today.day === 2 && Game.state.today.catches.length === 0), 'gs.today reset');
  ok(await ev(page, () => !!SaveSystem.load(1) && SaveSystem.load(1).data.clock.day === 2), 'autosaved on the new day');
  await page.waitForTimeout(2200);
  await shot('home_morning');
  // after midnight → 75%
  await ev(page, () => { Game.state.clock.minute = 1450; Game.state.stamina = 10; Game.sleep(); });
  await L.waitFor(page, () => !!document.querySelector('#p5-modal:not(.hidden) .ds-go'), null, 8000);
  await page.click('.ds-go'); await L.waitFor(page, () => !Game._sleeping, null, 5000);
  ok(await ev(page, () => Game.state.stamina) === Math.round(102 * 0.75), 'slept after midnight: 75%');
  // pass out at 02:00 while fishing
  await ev(page, () => { Game.state.coins = 1000; Game.switchScene('fishing'); Game.state.clock.minute = 1556; });
  ok(await L.waitFor(page, () => Game._sleeping, null, 8000), 'passes out at 02:00');
  await page.waitForTimeout(900);
  await shot('passout');
  await L.waitFor(page, () => !!document.querySelector('#p5-modal:not(.hidden) .ds-go'), null, 8000);
  ok(await ev(page, () => Game.state.coins) === 900, 'pass-out costs 10% coins');
  ok(await ev(page, () => document.querySelector('.p5-summary').innerText.includes('船费')), 'summary shows the fine');
  await page.click('.ds-go'); await L.waitFor(page, () => !Game._sleeping, null, 5000);
  ok(await ev(page, () => Game.scene) === 'home', 'woke up at home');
  ok(await ev(page, () => Game.state.stamina) === Math.round(102 * 0.5), 'pass-out: 50% stamina');
  ok(await ev(page, () => Game.state.clock.day) === 4, 'pass-out → next day');
  // save / load mid-day
  await ev(page, () => { Game.state.clock.minute = 777; Game._autosave(); });
  await ev(page, () => { Game.state.clock.minute = 400; Game.loadSave(1); });
  await page.waitForTimeout(500);
  const ld = await clk(page);
  ok(ld.day === 4 && ld.minute >= 777 && ld.minute <= 778, `save/load keeps the clock (${ld.day} ${ld.minute})`);
  ok(await ev(page, () => Game.state.maxStamina === 102 && Game.state.player.name === '小雪' && Game.state.story.done), 'save/load keeps max stamina, name, story');
  // old save migration
  await ev(page, () => {
    const all = SaveSystem.getAll(); const d = JSON.parse(JSON.stringify(all[1].data));
    for (const k of ['clock', 'player', 'maxStamina', 'today', 'story']) delete d[k]; d.stamina = 30;
    all[2] = { name: 'old', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(2);
  });
  await page.waitForTimeout(400);
  ok(await ev(page, () => Game.state.clock.day === 1 && Game.state.clock.minute <= 361 && Game.state.story.done && Game.state.stamina === 30), 'old save → day 1 06:00, story done');
  // tab navigation: 捕捞 → dock map
  await ev(page, () => Game.navTab('fishing'));
  ok(await ev(page, () => Game.scene) === 'zones', '捕捞 tab opens the dock map when not on a trip');
  ok(errors.length === 0, 'no page errors\n' + errors.join('\n'));
  console.log(failures ? `FAILURES: ${failures}` : 'ALL PASS');
  await browser.close();
  process.exit(failures ? 1 : 0);
})();
