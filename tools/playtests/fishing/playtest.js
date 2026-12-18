// Automated playtest: full loops + edge cases. Usage: node playtest.js [desktop|phone]
const L = require('./lib');
const assert = (c, m) => { if (!c) { console.log('  FAIL:', m); failures++; } else console.log('  ok:', m); };
let failures = 0;

async function snapshot(page) {
  return page.evaluate(() => ({
    basket: Game.state.basket.length, stacks: JSON.stringify(Game.state.stacks || {}), caught: Game.state.stats.caught,
    released: Game.state.stats.released, coll: JSON.stringify(Game.state.collection), score: Game.state.score, stamina: Game.state.stamina,
  }));
}
async function fullCatch(page, { keep = 'click', species = null, hookFrac = 0.1 } = {}) {
  await page.evaluate(s => { Game.fishing.debugSpecies = s; Game.state.stamina = 100; }, species);
  const before = await snapshot(page);
  if (!(await L.cast(page, 0.5 + Math.random() * 0.5))) return { ok: false, why: 'cast' };
  const h = await L.hookAt(page, hookFrac);
  if (h !== 'fight') { await page.mouse.up(); return { ok: false, why: 'hook:' + h }; }
  const info = await page.evaluate(() => ({ type: Game.fishing.hooked.type, rarity: Game.fishing.hooked.def.rarity, stack: !!Game.fishing.hooked.def.stackable, style: Game.fishing.fight.p.style }));
  const res = await L.fight(page, 0.7);
  if (res !== 'land' && res !== 'reveal') return { ok: false, why: 'fight:' + res, info };
  await L.waitState(page, ['reveal'], 4000);
  await page.waitForTimeout(400);
  const mid = await snapshot(page);
  if (keep === 'click') {
    const b = await page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(), b = Game.fishing.reveal.buttons[0]; return { x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2 }; });
    await page.mouse.click(b.x, b.y);
  } else if (keep === 'enter') await page.keyboard.press('Enter');
  else await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const after = await snapshot(page);
  const c0 = JSON.parse(before.coll)[info.type] || 0, c1 = JSON.parse(after.coll)[info.type] || 0;
  const s0 = JSON.parse(before.stacks)[info.type] || 0, s1 = JSON.parse(after.stacks)[info.type] || 0;
  const okBook = after.caught === before.caught + 1 && c1 === c0 + 1 && mid.caught === after.caught && after.score > before.score;
  let okBasket;
  if (keep === 'esc') okBasket = after.basket === before.basket && s1 === s0 && after.released === before.released + 1;
  // V6-T: no stack fish; with a full basket a plain common catch is sold on the spot
  else okBasket = (after.basket === before.basket + 1 || (before.basket >= 8 && after.basket === before.basket)) && s1 === s0;
  const st = await L.st(page);
  return { ok: okBook && okBasket && st === 'idle', info, okBook, okBasket, st };
}

(async () => {
  const kind = process.argv[2] || 'desktop';
  const { browser, page, errors } = await L.open(kind);
  console.log(`== ${kind} ==`);
  // 1) catches across zones, a few forced species to cover every fight style and rarity
  const plan = [
    ['river', null, 'click'], ['river', 1, 'enter'], ['coastal', null, 'click'], ['coastal', 4, 'esc'],
    ['mangrove', 7, 'enter'], ['ocean', 11, 'enter'], ['ocean', null, 'click'], ['tropical', 9, 'enter'],
    ['deep', 10, 'enter'], ['polar', 19, 'esc'], ['tropical', 6, 'click'], ['river', 14, 'enter'],
  ];
  let wins = 0, tried = 0;
  for (const [zone, sp, keep] of plan) {
    await L.setup(page, { zone, tod: 'noon', weather: 'sunny', species: sp });
    // keep room in the basket
    await page.evaluate(() => { while (Game.state.basket.length > 5) Game.state.basket.pop(); });
    tried++;
    const r = await fullCatch(page, { keep, species: sp });
    if (r.ok) wins++;
    console.log(`  catch ${zone} sp=${sp ?? 'pool'} keep=${keep}:`, r.ok ? 'OK' : 'FAIL', JSON.stringify(r.info || {}), r.why || '', r.okBook === false ? 'BOOK' : '', r.okBasket === false ? 'BASKET' : '');
  }
  assert(wins === tried, `automated catches ${wins}/${tried}`);
  const fights = await page.evaluate(() => Game.fishing.stats.fights);
  const by = {};
  for (const f of fights.filter(f => f.res === 'land')) (by[f.rarity] = by[f.rarity] || []).push(f.dur);
  for (const [r, a] of Object.entries(by)) console.log(`  avg fight ${r}: ${(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1)}s (n=${a.length})`);

  // 2) deliberate line snap: shark, always holding
  await L.setup(page, { zone: 'ocean', species: 11 });
  let s0 = await snapshot(page);
  await L.cast(page, 0.6); await L.hookAt(page, 0.1);
  const stFight = await page.evaluate(() => Game.state.stamina);
  const t0 = Date.now(); let res;
  while (Date.now() - t0 < 15000) { res = await L.st(page); if (res !== 'fight') break; await page.waitForTimeout(30); }
  await page.mouse.up();
  const snapInfo = await page.evaluate(() => ({ st: Game.fishing.state, snap: !!Game.fishing.lineSnap, last: Game.fishing.stats.fights.slice(-1)[0], stamina: Game.state.stamina }));
  let s1 = await snapshot(page);
  assert(snapInfo.last.res === 'snap', `holding against a shark snaps the line (${snapInfo.last.res} after ${snapInfo.last.dur.toFixed(1)}s)`);
  assert(s1.caught === s0.caught && s1.basket === s0.basket, 'snap: no catch recorded');
  const lostCost = await page.evaluate(() => typeof V7Day !== 'undefined' ? V7Day.cost('lost') : 4); // V7-A: costs live in V7Day.cost
  assert(stFight - snapInfo.stamina === lostCost, `snap costs ${lostCost} stamina (${stFight - snapInfo.stamina})`);
  await L.waitState(page, ['idle'], 4000);

  // 3) early tap during nibbles spooks the fish
  await L.setup(page, { zone: 'river', species: 1 });
  await L.cast(page, 0.5);
  const tn = Date.now();
  while (Date.now() - tn < 20000) { const n = await page.evaluate(() => Game.fishing.biter && Game.fishing.biter._st); if (n === 'nibble') break; await page.waitForTimeout(10); }
  await page.mouse.down(); await page.mouse.up();
  const early = await page.evaluate(() => ({ st: Game.fishing.state, biter: Game.fishing.biter && Game.fishing.biter._st, early: Game.fishing.stats.early }));
  assert(early.st === 'wait' && early.biter === 'flee' && early.early >= 1, `early tap spooks: ${JSON.stringify(early)}`);
  // reel in empty
  await page.waitForTimeout(500);
  await page.mouse.down(); await page.mouse.up();
  assert(await L.waitState(page, ['idle'], 2000) === 'idle', 'tap while waiting reels in empty');

  // 4) late hook: let the window pass
  await L.cast(page, 0.5);
  await L.waitState(page, ['bite'], 30000);
  await page.waitForTimeout(1100);
  const late = await page.evaluate(() => ({ st: Game.fishing.state, late: Game.fishing.stats.late }));
  assert(late.st === 'wait' && late.late >= 1, 'missing the hook window loses the fish (太晚)');
  await page.mouse.down(); await page.mouse.up(); await L.waitState(page, ['idle'], 2000);

  // 5) leave mid-fight
  await L.setup(page, { zone: 'river', species: 10 });
  s0 = await snapshot(page);
  await L.cast(page, 0.5); await L.hookAt(page, 0.1);
  const stBefore = await page.evaluate(() => Game.state.stamina);
  await page.waitForTimeout(600);
  await page.evaluate(() => Game.switchScene('tank'));
  await page.mouse.up();
  const left = await page.evaluate(() => ({ st: Game.fishing.state, fight: !!Game.fishing.fight, hooked: !!Game.fishing.hooked, stamina: Game.state.stamina }));
  s1 = await snapshot(page);
  assert(left.st === 'idle' && !left.fight && !left.hooked, 'leaving mid-fight cancels cleanly');
  assert(left.stamina >= stBefore && s1.caught === s0.caught, `leaving: no extra stamina, no catch (${stBefore}->${left.stamina}, caught ${s0.caught}->${s1.caught})`);
  // input while inactive does nothing
  const cp = await page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.7 }; });
  await page.mouse.click(cp.x, cp.y); await page.keyboard.press('Space');
  assert(await page.evaluate(() => Game.fishing.state) === 'idle', 'no input while inactive');
  await page.evaluate(() => Game.switchScene('fishing'));

  // 6) full basket refusal
  await page.evaluate(() => { while (Game.state.basket.length < 8) Game.state.basket.push(new Fish(1, 'basket')); Game.state.stamina = 100; });
  const st6 = await page.evaluate(() => Game.state.stamina);
  await page.mouse.move(cp.x, cp.y); await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.up();
  const full = await page.evaluate(() => ({ st: Game.fishing.state, n: [...document.querySelectorAll('.notification')].map(e => e.textContent).join('|'), stamina: Game.state.stamina }));
  assert(full.st === 'idle' && full.n.includes('鱼篮已满') && full.stamina === st6, 'full basket refuses the cast');
  await page.evaluate(() => { Game.state.basket.length = 0; Game.state.stamina = 0; });
  await page.mouse.down(); await page.waitForTimeout(200); await page.mouse.up();
  const zero = await page.evaluate(() => ({ st: Game.fishing.state, n: [...document.querySelectorAll('.notification')].map(e => e.textContent).join('|') }));
  assert(zero.st === 'idle' && zero.n.includes('体力耗尽'), 'zero stamina refuses the cast');

  // 7) keyboard: Space to cast, hook and reel
  await page.evaluate(() => { Game.state.stamina = 100; Game.fishing.debugSpecies = 1; });
  await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  assert(await L.waitState(page, ['wait'], 3000) === 'wait', 'Space casts');
  await L.waitState(page, ['bite'], 30000); await page.keyboard.down('Space');
  assert(await L.waitState(page, ['fight'], 2000) === 'fight', 'Space hooks');
  const t7 = Date.now(); let down = true;
  while (Date.now() - t7 < 30000) {
    const s = await page.evaluate(() => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0 }));
    if (s.st !== 'fight') break;
    if (s.T < 0.7 && !down) { await page.keyboard.down('Space'); down = true; } else if (s.T >= 0.7 && down) { await page.keyboard.up('Space'); down = false; }
    await page.waitForTimeout(10);
  }
  if (down) await page.keyboard.up('Space');
  assert(await L.waitState(page, ['reveal'], 4000) === 'reveal', 'Space reels the fish in');
  await page.keyboard.press('Enter');

  // 8) frame time while waiting with fish around
  await L.setup(page, { zone: 'tropical', tod: 'noon', weather: 'rainy', species: null });
  await L.cast(page, 0.7);
  const perf = await page.evaluate(() => new Promise(res => {
    const sc = Game.fishing, orig = sc.render.bind(sc), times = []; let frames = 0; const t0 = performance.now();
    sc.render = dt => { const a = performance.now(); orig(dt); times.push(performance.now() - a); frames++; };
    setTimeout(() => { sc.render = orig; times.sort((a, b) => a - b); res({ avg: times.reduce((s, x) => s + x, 0) / times.length, p95: times[Math.floor(times.length * 0.95)], fps: frames / ((performance.now() - t0) / 1000) }); }, 4000);
  }));
  console.log(`  frame time: avg ${perf.avg.toFixed(2)}ms p95 ${perf.p95.toFixed(2)}ms, ${perf.fps.toFixed(0)} fps`);
  assert(errors.length === 0, 'no page errors ' + errors.join('; '));
  console.log(failures ? `FAILURES: ${failures}` : 'ALL PASS');
  await browser.close();
})();
