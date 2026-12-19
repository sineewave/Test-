// V7-A playtest: 一天的节奏和体力 (js/v7a_day.js)
//   1 costs: V7Day.cost per kind, the old call sites (DIVE_COST, AQ.CLEAN_COST, TIME_CONFIG drain), a real cast / dive
//   2 a scripted day 1 (real taps, casts, hooks, fights, dives): ≥ 8 actions and stamina still left
//   3 beachcombing: spots spawn after the tutorial, are seeded per day (reload = same spots + loot, another day differs),
//     give materials / bottles / pearls, cost no stamina (a few minutes); the dock spot; the harbor spot (团子 crouches)
//   4 snacks (shop, eat, 3 a day, reset next morning), energy bars still 2 a day, naps still 2, the lunch nap, 鱼松饭团
//   5 UI: cost chips (sea chart, fishing HUD, dive HUD), the 体力 card, the free tank wipe, the town stamina pill
//   6 save / load + an old save
// Usage: node tools/playtests/day7/playtest.js [desktop|phone|ipad ...]   (default: all three; screenshots of phone and
//        iPad land in .smoke/playtests/day7/ and, with DAY7_SHOTS=<dir>, there too)
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(ROOT, '.smoke/playtests/day7') + '/';
const SHOTS = process.env.DAY7_SHOTS ? process.env.DAY7_SHOTS.replace(/\/?$/, '/') : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, a) => p.evaluate(fn, a);
const DEV = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const clean = p => E(p, () => { document.querySelectorAll('.notification').forEach(n => n.remove()); document.querySelectorAll('.evg-banner').forEach(n => n.classList.remove('show')); document.querySelectorAll('#story-bubble, .story-ring').forEach(n => n.classList.add('hidden')); });

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => { localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(p, 200);
}
async function waitFor(p, fn, a, timeout = 20000) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { if (await E(p, fn, a)) return true; await W(p, 40); } return false; }
const fstate = p => E(p, () => Game.fishing.state);
async function waitState(p, states, timeout = 30000) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { const s = await fstate(p); if (states.includes(s)) return s; await W(p, 15); } return null; }
/** A real cast → hook → fight → keep with the pointer. → 'land' | 'lost' | 'miss' */
async function catchOne(p, touch) {
  const pt = await E(p, () => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.72 }; });
  await p.mouse.move(pt.x, pt.y); await p.mouse.down();
  const t0 = Date.now(); while (Date.now() - t0 < 3000) { if (await E(p, () => Game.fishing.power) >= 0.62) break; await W(p, 8); }
  await p.mouse.up();
  if (await waitState(p, ['wait'], 6000) !== 'wait') return 'nocast';
  if (await waitState(p, ['bite'], 45000) !== 'bite') return 'miss';
  await W(p, 50); await p.mouse.down();
  if (await waitState(p, ['fight', 'wait', 'lost', 'idle'], 3000) !== 'fight') { await p.mouse.up(); await waitState(p, ['idle'], 8000); return 'miss'; }
  let down = true; const t1 = Date.now();
  while (Date.now() - t1 < 45000) {
    const f = await E(p, () => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0 }));
    if (f.st !== 'fight') break;
    const want = f.T < 0.68;
    if (want && !down) { await p.mouse.down(); down = true; } else if (!want && down) { await p.mouse.up(); down = false; }
    await W(p, 10);
  }
  if (down) await p.mouse.up();
  const end = await waitState(p, ['reveal', 'lost', 'idle', 'bossshow'], 8000);
  if (end === 'reveal') { await W(p, 250); await E(p, () => Game.fishing._resolveReveal(true)); }
  if (end === 'bossshow') await E(p, () => { try { BossFight.closeShow(Game.fishing, true); } catch (e) { /* */ } Game.fishing._setState('idle'); });
  await waitState(p, ['idle'], 8000);
  void touch;
  return end === 'reveal' || end === 'bossshow' ? 'land' : 'lost';
}

async function run(b, name) {
  const ctx = await b.newContext(DEV[name]);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); if (/V7-A/.test(m.text())) errs.push('warn: ' + m.text()); });
  const T = `${name}: `;
  const shot = async (n, deliver) => { await W(p, 500); await clean(p); await W(p, 250); await p.screenshot({ path: OUT + `${name}_${n}.png` }); if (deliver && SHOTS && name !== 'desktop') await p.screenshot({ path: SHOTS + `${name}_${deliver}.png` }); };
  const full = name === 'desktop';
  await boot(p);
  ok(await E(p, () => typeof V7Day === 'object' && typeof V7Comb === 'object' && typeof V7_MATS === 'object'), T + 'V7-A loaded');

  /* ---------------- 1. costs ---------------- */
  const c = await E(p, () => {
    const gs = Game.state, at = m => { gs.clock.minute = m; return { cast: V7Day.cost('cast'), small: V7Day.cost('land', { size: 0 }), big: V7Day.cost('land', { size: 1 }), lost: V7Day.cost('lost'), troll: V7Day.cost('troll', { base: 6 }) }; };
    const r = { morning: at(400), evening: at(1100), night: at(1330) }; gs.clock.minute = 400;
    return { ...r, dive: V7Day.cost('dive'), blackout: V7Day.cost('blackout'), clean: V7Day.cost('clean'), ex: V7Day.cost('exercise'), DIVE: DIVE_COST.stamina, BO: DIVE_COST.blackoutStamina, CLEAN: AQ.CLEAN_COST,
      drain: Object.fromEntries(Object.entries(TIME_CONFIG).map(([k, v]) => [k, v.staminaDrain])), catchCost: V7Day.catchCost() };
  });
  ok(c.morning.cast === 1 && c.morning.small === 2 && c.morning.big === 4 && c.morning.lost === 1, T + `fishing costs: cast 1 · land 2–4 · lost 1 (${JSON.stringify(c.morning)})`);
  ok(JSON.stringify(c.evening) === JSON.stringify(c.morning), T + 'evening costs the same as the morning (no ×1.4 any more)');
  ok(c.night.cast === 2 && c.night.small === 2 && c.night.big === 5 && c.night.troll === 13 && c.morning.troll === 8, T + `night ×1.5; trolling 6 × 1.4 (${c.morning.troll} by day, ${c.night.troll} at night) (${JSON.stringify(c.night)})`);
  ok(c.dive === 5 && c.DIVE === 5 && c.blackout === 5 && c.BO === 5, T + `dive 15 → 5, blackout 10 → 5 (DIVE_COST reads V7Day.cost: ${c.DIVE}/${c.BO})`);
  ok(c.clean === 0 && c.CLEAN === 0 && c.ex === 10, T + `tank wipe free (AQ.CLEAN_COST ${c.CLEAN}), treadmill 10`);
  ok(c.drain.morning === 1 && c.drain.noon === 1 && c.drain.evening === 1 && c.drain.night === 1.5, T + `TIME_CONFIG drain ${JSON.stringify(c.drain)}`);
  ok(c.catchCost === 3, T + `a typical catch shown as ~${c.catchCost}`);
  // a wrap (V7-C perks) changes every call site
  const wrap = await E(p, () => { const o = V7Day.cost; V7Day.cost = function (k, opt) { const v = o.call(this, k, opt); return k === 'dive' ? v - 2 : v; }; const r = DIVE_COST.stamina; V7Day.cost = o; return { wrapped: r, back: DIVE_COST.stamina }; });
  ok(wrap.wrapped === 3 && wrap.back === 5, T + `wrapping V7Day.cost reaches DIVE_COST (${JSON.stringify(wrap)})`);

  /* ---------------- 2+3. a scripted day 1 (real taps): beach finds, fishing, dives ---------------- */
  await E(p, () => { const gs = Game.state; gs.clock.minute = 362; gs.stamina = gs.maxStamina; Game.switchScene('city'); });
  await W(p, 700);
  const sp = await E(p, () => ({ spots: V7Comb.spots().map(s => s.id + ':' + s.where), left: V7Comb.left().length, btns: document.querySelectorAll('#v7a-comb-town .v7a-spot').length, town: V7Comb.left('town').length, pill: !!document.querySelector('#v7a-town-stam') }));
  ok(sp.town === 3 && sp.btns === 3 && sp.left === 4, T + `day 1 (tutorial done): 3 glinting spots on the town beach + 1 by the dock (${sp.spots.join(' ')})`);
  ok(sp.pill, T + 'town map: the stamina pill');
  // every town spot is on screen and tappable
  const vis = await E(p, () => [...document.querySelectorAll('#v7a-comb-town .v7a-spot')].map(b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y); return { on: x > 0 && y > 0 && x < innerWidth && y < innerHeight, top: !!hit && (hit === b || b.contains(hit)) }; }));
  ok(vis.every(v => v.on && v.top), T + `town spots on screen and not covered (${JSON.stringify(vis)})`);
  await shot('beach_spots', 'beachcomb_spots');
  const day1 = { actions: [], st0: await E(p, () => Game.state.stamina), m0: await E(p, () => Game.state.clock.minute) };
  const mats0 = await E(p, () => Object.keys(V7_MATS).reduce((a, k) => a + V7Mats.n(k), 0) + (Game.state.pearls || 0));
  for (let i = 0; i < 3; i++) {
    const before = await E(p, () => ({ st: Game.state.stamina, m: Game.state.clock.minute, n: V7Comb.taken().length })), t0 = Date.now();
    const t1 = Date.now(); await p.click('#v7a-comb-town .v7a-spot:not(.taking)');
    ok(Date.now() - t1 < 8000, T + `the spot takes the tap (${Date.now() - t1} ms incl. Playwright's stability wait on the animated map)`);
    if (i === 0) { await W(p, 350); if (SHOTS && !full) await p.screenshot({ path: SHOTS + `${name}_pickup_crouch.png` }); else await p.screenshot({ path: OUT + `${name}_pickup_crouch.png` }); }
    await waitFor(p, n => V7Comb.taken().length > n, before.n, 4000);
    if (i === 0) { await W(p, 300); if (SHOTS && !full) await p.screenshot({ path: SHOTS + `${name}_pickup_found.png` }); else await p.screenshot({ path: OUT + `${name}_pickup_found.png` }); }
    const after = await E(p, () => ({ st: Game.state.stamina, m: Game.state.clock.minute }));
    const real = Math.ceil((Date.now() - t0) / 1000) + 1; // the map's clock also runs 1 game minute a real second
    ok(after.st === before.st && after.m - before.m >= 5 && after.m - before.m <= 5 + real, T + `beach find ${i + 1}: no stamina, ${after.m - before.m} game minutes (5 + the real seconds it took)`);
    day1.actions.push('comb');
    await W(p, 1300); await E(p, () => UIManager.p5CloseModal(true)); await W(p, 1300); // (a bottle's note opens 0.9 s after the find)
  }
  const mats1 = await E(p, () => ({ n: Object.keys(V7_MATS).reduce((a, k) => a + V7Mats.n(k), 0) + (Game.state.pearls || 0), coins: Game.state.coins, inv: Object.fromEntries(Object.keys(V7_MATS).map(k => [k, V7Mats.n(k)])), stats: Game.state.v7a }));
  ok(mats1.n > mats0 || mats1.stats.bottles > 0, T + `the finds land in the bag (${JSON.stringify(mats1.inv)} · bottles ${mats1.stats.bottles} · combed ${mats1.stats.combed})`);
  ok(await E(p, () => document.querySelectorAll('#v7a-comb-town .v7a-spot').length === 0 && V7Comb.left('town').length === 0), T + 'picked spots are gone for today');

  if (full) {
    // out to the river: the dock spot, real catches, dives
    await E(p, () => { Game.state.inventory.dive_basic = 1; Game.switchScene('zones'); });
    await W(p, 500);
    const chart = await E(p, () => [...document.querySelectorAll('.zc-act[data-zone="river"] .v7a-zc-cost text')].map(t => t.textContent));
    ok(chart.length === 2 && chart[0] === '3' && chart[1] === '5', T + `sea chart pills carry their cost (${chart})`);
    await E(p, () => Game.goToZone('river'));
    await waitFor(p, () => Game.scene === 'fishing' && !Game._p5Busy, null, 8000); await W(p, 500);
    ok(await waitFor(p, () => { const b = document.getElementById('v7a-comb-shore'); return b && !b.classList.contains('hidden'); }, null, 3000), T + 'a glint floats by the dock');
    const sb = await E(p, () => ({ st: Game.state.stamina, m: Game.state.clock.minute }));
    await p.click('#v7a-comb-shore', { force: true });
    ok(await waitFor(p, () => V7Comb.taken().includes('s0'), null, 4000), T + 'tapping the dock glint picks it up (no cast)');
    const sa = await E(p, () => ({ st: Game.state.stamina, state: Game.fishing.state }));
    ok(sa.st === sb.st && sa.state === 'idle', T + `dock find: no stamina, no cast (${JSON.stringify(sa)})`);
    day1.actions.push('comb');
    await W(p, 1300); await E(p, () => UIManager.p5CloseModal(true)); await W(p, 300);
    // 3 dives (the 3 free fills), real charges
    for (let i = 0; i < 3; i++) {
      const d = await E(p, () => {
        const gs = Game.state, s0 = gs.stamina, m0 = gs.clock.minute;
        Game._diveNext = true; Game.switchScene('fishing');
        const ok = Game.dive._tryCharge(true), r = { ok, cost: s0 - gs.stamina, min: gs.clock.minute - m0, air: AirTanks.freeLeft(gs) };
        Game.dive._endDive(true); Game._diveNext = false; Game.switchScene('fishing'); return r;
      });
      ok(d.ok && d.cost === 5 && d.min === 45, T + `dive ${i + 1}: 5 stamina, 45 minutes, air left ${d.air}`);
      if (d.ok) day1.actions.push('dive');
    }
    await E(p, () => { Game._onTrip = true; Game.switchScene('fishing'); }); await W(p, 400);
    // real catches until 8+ actions
    let guard = 0;
    while (day1.actions.length < 10 && guard++ < 14) {
      const s0 = await E(p, () => Game.state.stamina);
      const r = await catchOne(p);
      const s1 = await E(p, () => Game.state.stamina);
      if (r === 'land') { day1.actions.push('catch'); ok(s0 - s1 >= 3 && s0 - s1 <= 5, T + `catch ${day1.actions.filter(a => a === 'catch').length}: ${s0 - s1} stamina (cast 1 + land 2–4)`); }
      else if (r === 'lost') ok(s0 - s1 === 2, T + `a lost fish: ${s0 - s1} stamina (cast 1 + lost 1)`);
      await E(p, () => { Game.state.basket = []; if (Game.state.clock.minute > 1000) Game.state.clock.minute = 600; });
    }
    const end = await E(p, () => ({ st: Game.state.stamina, mx: Game.state.maxStamina, m: Game.state.clock.minute }));
    const used = day1.st0 - end.st;
    ok(day1.actions.length >= 8 && end.st > 0, T + `scripted day 1: ${day1.actions.length} actions (${day1.actions.join(', ')}) and still ${end.st}/${end.mx} stamina (used ${used})`);
    ok(used <= 50, T + `those ${day1.actions.length} actions used half the bar or less (${used}) — before V7-A ${3 * 15} for the 3 dives alone`);
    await E(p, () => { Game.state.stamina = 60; UIManager._updateStaminaBar(Game.state); }); await W(p, 400);
  } else {
    await E(p, () => { Game.state.inventory.dive_basic = 1; Game.state.inventory.snack_rice = 2; Game.state.stamina = 60; Game.switchScene('zones'); });
    await W(p, 600); await shot('chart_costs', 'chart_costs');
    await E(p, () => { Game.goToZone('river'); });
    await waitFor(p, () => Game.scene === 'fishing' && !Game._p5Busy, null, 8000); await W(p, 800);
  }
  // fishing HUD chips
  await E(p, () => { Game.state.inventory.snack_rice = 2; UIManager._updateStaminaBar(Game.state); V6U1._diveBtn?.(); });
  await W(p, 400);
  const hud = await E(p, () => ({ nap: document.querySelector('#nap-btn .v7a-cost')?.textContent, dive: document.querySelector('#v6u1-dive-btn .v7a-cost')?.textContent, snack: !document.getElementById('v7a-snack-btn')?.classList.contains('hidden'), cap: document.querySelector('#v7a-fish-stam small')?.textContent }));
  ok(hud.nap === '+25' && hud.dive === '5' && hud.snack && /3/.test(hud.cap || ''), T + `fishing HUD: 小憩 +25 · 潜水 5 · 零食 · "${hud.cap}" (${JSON.stringify(hud)})`);
  await shot('fishing_costs', 'action_costs');
  // the dive HUD (V6-U2's stamina bar): 可潜 N counts the air
  const dv = await E(p, () => { const gs = Game.state; gs.stamina = 60; gs.air.freeUsed = 1; Game._diveNext = true; Game.switchScene('fishing'); Game.dive._updateHud(); return { t: document.querySelector('.dv-stam-t')?.textContent, surf: document.querySelector('.dv-surface-txt')?.textContent }; });
  ok(/可潜 2 次/.test(dv.t || '') && /5/.test(dv.surf || ''), T + `dive HUD: "${dv.t}" (air-limited) · "${(dv.surf || '').slice(0, 40)}"`);
  await shot('dive_hud', 'dive_costs');
  await E(p, () => { Game._diveNext = false; Game.dive._endDive(true); Game.switchScene('fishing'); Game.state.air.freeUsed = 0; });

  /* ---------------- 3b. seeded per day ---------------- */
  const seed = await E(p, () => {
    const gs = Game.state, day = gs.clock.day;
    const a = V7Comb.spots(day).map(s => s.id), la = V7Comb.spots(day).map(s => JSON.stringify(V7Comb.loot(s, day)));
    Game.save(2); Game.loadSave(2); UIManager.p5CloseModal(true);
    const b = V7Comb.spots(day).map(s => s.id), lb = V7Comb.spots(day).map(s => JSON.stringify(V7Comb.loot(s, day)));
    const taken = V7Comb.taken().slice();
    const days = [day + 1, day + 2, day + 3].map(d => V7Comb.spots(d).map(s => s.id).join(','));
    return { same: JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(la) === JSON.stringify(lb), a: a.join(','), days, taken, loot: la };
  });
  ok(seed.same, T + `reload: the same spots and loot (${seed.a})`);
  ok(seed.taken.length >= 3, T + `taken spots survive save / load (${seed.taken})`);
  ok(new Set([seed.a, ...seed.days]).size >= 3, T + `other days roll other spots (${seed.days.join(' | ')})`);
  // a new morning: fresh spots, a toast
  const morn = await E(p, () => { Game._p5EndDay('sleep'); UIManager.p5CloseModal(true); Game._sleeping = false; Clock.release('sleep'); return { left: V7Comb.left().length, taken: V7Comb.taken().length, day: Game.state.clock.day }; });
  ok(morn.left >= 4 && morn.taken === 0, T + `the next morning: ${morn.left} new spots (day ${morn.day})`);
  // loot table over many days: mostly materials, sometimes bottles, rarely pearls
  const dist = await E(p, () => { const out = {}; for (let d = 1; d <= 200; d++) for (const s of V7Comb.spots(d)) { const L = V7Comb.loot(s, d); const k = L.kind === 'mat' ? L.id : L.kind; out[k] = (out[k] || 0) + 1; } return out; });
  const tot = Object.values(dist).reduce((a, b) => a + b, 0);
  ok(dist.mat_shell > dist.bottle && dist.mat_seaglass > dist.pearl && dist.pearl > 0 && dist.pearl / tot < 0.08 && dist.bottle / tot < 0.2, T + `loot over 200 days: ${JSON.stringify(dist)}`);
  // driftwood helps 小鲸号 while chapter 3 wants it
  const boat = await E(p, () => {
    const gs = Game.state; gs.story.ch3 = { stage: 'repair', day: 1, paid: 0, scrap: 1, items: ['driftwood'], gift: false, dry: 0 };
    if (typeof JunkPop !== 'undefined') JunkPop._show0 = JunkPop.show, JunkPop.show = () => {};
    let d = gs.clock.day, sp = null; for (; d < gs.clock.day + 60 && !sp; d++) sp = V7Comb.spots(d).find(s => { const L = V7Comb.loot(s, d); return L.kind === 'mat' && L.id === 'mat_driftwood'; }) ? d : null;
    const day0 = gs.clock.day; gs.clock.day = sp; gs.today.day = sp; gs.today.v7comb = [];
    const s = V7Comb.spots(sp).find(q => { const L = V7Comb.loot(q, sp); return L.kind === 'mat' && L.id === 'mat_driftwood'; });
    const w0 = V7Mats.n('mat_driftwood'), r = V7Comb.pick(s.id);
    const out = { scrap: gs.story.ch3.scrap, boat: r && r.loot.boat, wood: V7Mats.n('mat_driftwood') - w0 };
    gs.story.ch3 = null; gs.clock.day = day0; gs.today.day = day0; gs.today.v7comb = [];
    if (JunkPop._show0) JunkPop.show = JunkPop._show0;
    return out;
  });
  ok(boat.scrap === 2 && boat.boat && boat.wood === 0, T + `beach driftwood counts for 小鲸号 while the repair wants it (${JSON.stringify(boat)})`);

  /* ---------------- 3c. the harbor: 团子 walks over and crouches ---------------- */
  const hb = await E(p, () => { const gs = Game.state; Harbor.ensure(gs).intro = true; gs.clock.minute = 600; Game.switchScene('harbor'); return { spots: V7Comb.left('harbor').map(s => s.id) }; });
  ok(hb.spots.length === 2, T + `harbor open: 2 spots there (${hb.spots})`);
  await W(p, 900); await E(p, () => UIManager.p5CloseModal(true)); await W(p, 300); // (a story letter can arrive on a new day)
  const tapH = await E(p, () => { const H = HarborScene, s = V7Comb.left('harbor')[0]; H.focusX(s.x, true); const sc = H.toScreen(s.x, s.y - 10); const r = H.cv.getBoundingClientRect(); return { id: s.id, x: r.left + sc.x, y: r.top + sc.y, st: Game.state.stamina }; });
  await p.mouse.click(tapH.x, tapH.y);
  ok(await waitFor(p, () => HarborScene.me && HarborScene.me.v7 && HarborScene.me.v7.t >= 0, null, 15000), T + '团子 walks to the harbor glint');
  await E(p, () => { UIManager.p5CloseModal(true); document.querySelectorAll('.notification').forEach(n => n.remove()); }); await W(p, 150);
  await p.screenshot({ path: (SHOTS && !full ? SHOTS : OUT) + `${name}_harbor_crouch.png` });
  ok(await waitFor(p, id => V7Comb.taken().includes(id), tapH.id, 4000) && await E(p, s => Game.state.stamina === s, tapH.st), T + 'and picks it up (no stamina)');
  await E(p, () => UIManager.p5CloseModal(true));

  /* ---------------- 4. snacks, caps, lunch nap, 鱼松饭团 ---------------- */
  await E(p, () => { Game.state.coins = 2000; Game.switchScene('shop'); UIManager.setShopTab('feed'); });
  await W(p, 500);
  const shop = await E(p, () => ({ items: [...document.querySelectorAll('#shop-shelves .shelf-item-name')].map(e => e.textContent), prices: V7_SNACK_ITEMS.map(s => SHOP_ITEMS.find(i => i.id === s.id).price) }));
  ok(shop.items.some(t => t.includes('小鱼干')) && shop.items.some(t => t.includes('海苔饭团')), T + `shop 饲料 shelf sells snacks (${shop.items.join(' · ')}; ${shop.prices})`);
  await shot('snack_shop', 'snack_shop');
  const sn = await E(p, () => {
    const gs = Game.state; gs.inventory.snack_fish = 0; gs.inventory.snack_rice = 0; gs.today.v7snacks = 0;
    for (let i = 0; i < 3; i++) Game.buyShopItem('snack_fish'); Game.buyShopItem('snack_rice'); Game.buyShopItem('snack_rice');
    gs.stamina = 20; const out = [];
    for (const id of ['snack_fish', 'snack_rice', 'snack_fish', 'snack_rice']) { const s0 = gs.stamina, r = V7Day.eat(id); out.push({ ok: r.ok, d: gs.stamina - s0 }); }
    const full = (gs.stamina = gs.maxStamina, V7Day.eat('snack_fish'));
    return { out, left: V7Day.snacksLeft(), inv: [gs.inventory.snack_fish, gs.inventory.snack_rice], full: full.ok };
  });
  ok(sn.out[0].ok && sn.out[0].d === 12 && sn.out[1].d === 20 && sn.out[2].ok && !sn.out[3].ok && sn.left === 0, T + `snacks +12 / +20, 3 a day (${JSON.stringify(sn.out)})`);
  ok(!sn.full, T + 'no snack on a full bar');
  const bars = await E(p, () => { const gs = Game.state; gs.inventory.energy_bar = 4; gs.today.bars = 0; const r = []; for (let i = 0; i < 3; i++) { gs.stamina = 10; r.push(Game.useEnergyBar()); } return r; });
  ok(JSON.stringify(bars) === '[true,true,false]', T + `energy bars: still 2 a day (${bars})`);
  const naps = await E(p, () => { const gs = Game.state; gs.today.naps = 0; const r = []; for (let i = 0; i < 3; i++) { gs.napUsedThisTrip = false; gs.stamina = 10; const s0 = gs.stamina; Game.restStamina(); r.push(gs.stamina - s0); } return r; });
  ok(JSON.stringify(naps) === '[25,25,0]', T + `naps: still 2 a day (${naps})`);
  // lunch nap at home (bed, 11–15)
  await E(p, () => { const gs = Game.state; gs.clock.minute = 12 * 60; gs.stamina = 50; gs.today.v7lunch = 0; Game.switchScene('home'); });
  await W(p, 600);
  const bedLabel = await E(p, () => HOME_TARGETS.bed.label + ' / ' + HOME_TARGETS.treadmill.label);
  ok(/午睡 \+20/.test(bedLabel) && /锻炼 · 10 体力/.test(bedLabel), T + `home labels: ${bedLabel}`);
  await shot('home_lunch', 'home_lunch');
  await E(p, () => Game.home.activate('bed')); await W(p, 300); await waitFor(p, () => !!document.querySelector('#p5-modal:not(.hidden)'), null, 6000);
  ok(await E(p, () => !!document.querySelector('#p5-modal:not(.hidden) .v7a-lunch [data-a=nap]')), T + 'the bed at noon offers a lunch nap (and 睡到明天)');
  await p.click('#p5-modal .v7a-lunch [data-a=nap]');
  ok(await waitFor(p, () => Game.state.today.v7lunch === 1 && !Game._p5Busy, null, 9000), T + 'lunch nap taken');
  const ln = await E(p, () => ({ st: Game.state.stamina, m: Game.state.clock.minute }));
  ok(ln.st === 70 && ln.m >= 780 && ln.m < 800, T + `lunch nap: +20 stamina, an hour (${JSON.stringify(ln)})`);
  const ln2 = await E(p, () => { V7Day.askBed(); const lunch = !!document.querySelector('#p5-modal:not(.hidden) .v7a-lunch'); UIManager.p5CloseModal(true); return lunch; });
  ok(!ln2, T + 'only once a day: the bed asks about the night again');
  const cook = await E(p, () => { const gs = Game.state, h = Harbor.ensure(gs); gs.basket = [new Fish(1, 'wild')]; gs.basket[0].age = 0; gs.stamina = 40; h.meals = { day: Harbor.today(), n: 0, pot: false }; const r = Harbor.cook('onigiri'); return { known: h.recipes.includes('onigiri'), ok: r.ok, st: gs.stamina, basket: gs.basket.length }; });
  ok(cook.known && cook.ok && cook.st === 60 && cook.basket === 0, T + `酥饼's 鱼松饭团 from day one: 1 common fish → +20 (${JSON.stringify(cook)})`);

  /* ---------------- 5. UI: the 体力 card, the free tank wipe ---------------- */
  await E(p, () => { Game.switchScene('city'); });
  await W(p, 500);
  await p.click('#v7a-town-stam');
  await W(p, 400);
  const card = await E(p, () => { const c = document.querySelector('#p5-modal:not(.hidden) .v7a-card'); return c ? { text: c.textContent.replace(/\s+/g, ' '), eat: c.querySelectorAll('[data-eat]').length } : null; });
  ok(card && /每竿 1/.test(card.text) && /每次 5/.test(card.text) && /不花体力/.test(card.text) && /聊天/.test(card.text) && card.eat === 3, T + 'the 体力 card: costs, the free list, rests, snacks');
  await shot('stamina_card', 'stamina_card');
  await E(p, () => UIManager.p5CloseModal(true));
  const tank = await E(p, () => { const gs = Game.state; gs.tank.clean = 40; gs.stamina = 30; Game.switchScene('tank'); UIManager.tankTool('clean'); const hint = document.querySelector('#p7-hint small')?.textContent; Game.tank._p7StartStroke(200, 200); const st = gs.stamina; UIManager.tankTool('none'); return { hint, st }; });
  ok(tank.hint === '照顾鱼缸不花体力' && tank.st === 30, T + `tank wipe: free (${JSON.stringify(tank)})`);

  /* ---------------- 6. save / load + an old save ---------------- */
  const sv = await E(p, () => {
    const gs = Game.state; gs.inventory.mat_shell = 4; gs.today.v7snacks = 2; gs.today.v7comb = ['t1']; const combed = gs.v7a.combed;
    Game.save(3); Game.loadSave(3); UIManager.p5CloseModal(true); const g2 = Game.state;
    const a = { shell: V7Mats.n('mat_shell'), snacks: g2.today.v7snacks, comb: g2.today.v7comb.join(), combed: g2.v7a.combed === combed, raw: !!SaveSystem.getAll()[3].data.v7a };
    const all = SaveSystem.getAll(), d = all[3].data; delete d.v7a; for (const k of Object.keys(V7_MATS)) delete d.inventory[k]; delete d.inventory.snack_fish; delete d.inventory.snack_rice;
    if (d.today) { delete d.today.v7comb; delete d.today.v7snacks; delete d.today.v7lunch; }
    localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(3); UIManager.p5CloseModal(true); const g3 = Game.state;
    const b = { v7a: JSON.stringify(g3.v7a), shell: V7Mats.n('mat_shell'), left: V7Comb.left().length, snacksLeft: V7Day.snacksLeft(), dive: DIVE_COST.stamina, recipe: Harbor.ensure(g3).recipes.includes('onigiri') };
    SaveSystem.delete(3);
    return { a, b };
  });
  ok(sv.a.raw && sv.a.shell === 4 && sv.a.snacks === 2 && sv.a.comb === 't1' && sv.a.combed, T + `V7-A state saved and loaded (${JSON.stringify(sv.a)})`);
  ok(sv.b.shell === 0 && sv.b.left >= 4 && sv.b.snacksLeft === 3 && sv.b.dive === 5 && sv.b.recipe && /"combed":0/.test(sv.b.v7a), T + `an old save without them loads with defaults (${JSON.stringify(sv.b)})`);

  ok(!errs.length, T + 'no page errors ' + errs.slice(0, 4).join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const args = process.argv.slice(2).filter(a => DEV[a]);
  for (const d of args.length ? args : ['desktop', 'phone', 'ipad']) await run(b, d);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
