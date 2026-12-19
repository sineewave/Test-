// V7-A: measures the stamina economy of a fresh player by actually playing it (real casts, hooks and fights in the
// fishing scene, real dive charges): stamina and game minutes per catch / lost fish / dive / boat trip at each time of
// day, then a few scripted days built from those numbers (how many actions a 100-stamina bar holds and when it runs out).
// Usage: node tools/playtests/day7/measure.js [--root <checkout>] [--catches N] [--json out.json]
//   --root: measure another checkout (e.g. a worktree of the commit before V7-A) for a before / after table.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const ROOT = path.resolve(arg('--root', path.resolve(__dirname, '../../..')));
const N_MORNING = Number(arg('--catches', 8)); // real catches in the morning sample (the others take 3)
const JSON_OUT = arg('--json', null);
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, a) => p.evaluate(fn, a);

async function waitFor(p, fn, a, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (await E(p, fn, a)) return true; await W(p, 30); }
  return false;
}
const fstate = p => E(p, () => Game.fishing.state);
async function waitState(p, states, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const s = await fstate(p); if (states.includes(s)) return s; await W(p, 15); }
  return null;
}
async function canvasPoint(p) { return E(p, () => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.75 }; }); }
const quiet = p => E(p, () => { try { UIManager.p5CloseModal(true); } catch (e) { /* */ } try { UIManager.closePanel(); } catch (e) { /* */ } document.querySelectorAll('.notification').forEach(n => n.remove()); });

/** One cast → hook → fight → keep, played with the mouse. → { res, dSt, dMin } */
async function oneCatch(p) {
  await quiet(p);
  const s0 = await E(p, () => ({ st: Game.state.stamina, m: (Game.state.clock.day - 1) * 1440 + Game.state.clock.minute }));
  const pt = await canvasPoint(p);
  await p.mouse.move(pt.x, pt.y); await p.mouse.down();
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) { if (await E(p, () => Game.fishing.power) >= 0.67) break; await W(p, 8); }
  await p.mouse.up();
  if (await waitState(p, ['wait'], 6000) !== 'wait') return { res: 'nocast' };
  const castSt = await E(p, () => Game.state.stamina);
  let res = 'miss';
  if (await waitState(p, ['bite'], 45000) === 'bite') {
    await W(p, 60); await p.mouse.down();
    const s = await waitState(p, ['fight', 'wait', 'lost', 'idle'], 3000);
    if (s === 'fight') {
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
      res = end === 'reveal' || end === 'bossshow' ? 'land' : 'lost';
      if (end === 'reveal') { await W(p, 300); await E(p, () => Game.fishing._resolveReveal(true)); }
      if (end === 'bossshow') await E(p, () => { try { BossFight.closeShow(Game.fishing, true); } catch (e) { /* */ } Game.fishing._setState('idle'); });
    } else { await p.mouse.up(); res = 'miss'; }
  } else res = 'nobite';
  await waitState(p, ['idle'], 8000);
  const s1 = await E(p, () => ({ st: Game.state.stamina, m: (Game.state.clock.day - 1) * 1440 + Game.state.clock.minute }));
  await E(p, () => { Game.state.basket = []; });
  return { res, dSt: s0.st - s1.st, castSt: s0.st - castSt, dMin: s1.m - s0.m };
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 500);
  await E(p, () => { localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(p, 300);
  const info = await E(p, () => ({
    dive: typeof DIVE_COST !== 'undefined' ? { ...DIVE_COST, stamina: DIVE_COST.stamina } : null,
    drain: Object.fromEntries(Object.entries(TIME_CONFIG).map(([k, v]) => [k, v.staminaDrain])),
    clean: typeof AQ !== 'undefined' ? AQ.CLEAN_COST : null, troll: typeof TROLL_COST !== 'undefined' ? TROLL_COST.stamina : null,
    naps: typeof V6N !== 'undefined' ? V6N.NAPS_PER_DAY : null, v7: typeof V7Day !== 'undefined',
  }));
  // boat trip: out and home
  const trip = await E(p, async () => {
    const m = () => (Game.state.clock.day - 1) * 1440 + Game.state.clock.minute;
    const m0 = m(); Game.goToZone('river');
    await new Promise(r => { const t = setInterval(() => { if (!Game._p5Busy && Game.scene === 'fishing') { clearInterval(t); r(); } }, 50); });
    return { out: m() - m0 };
  });
  const TODS = [['morning', 390, N_MORNING], ['noon', 720, 3], ['evening', 1080, 3], ['night', 1320, 3]];
  const rows = {};
  for (const [tod, minute, n] of TODS) {
    await E(p, mm => { const gs = Game.state; gs.clock.minute = mm; gs.stamina = gs.maxStamina; gs.basket = []; if (gs.today) gs.today.naps = 0; gs.napUsedThisTrip = false; Game.switchScene('fishing'); }, minute);
    await W(p, 400);
    const out = [];
    let guard = 0;
    while (out.filter(x => x.res === 'land').length < n && guard++ < n * 3) {
      await E(p, mm => { if (Game.state.clock.minute > mm + 150) Game.state.clock.minute = mm; Game.state.stamina = Game.state.maxStamina; }, minute); // stay in this part of the day
      const r = await oneCatch(p); out.push(r);
    }
    // dives at this time of day (charge only: stamina + minutes; the air fill is reset so all four samples get one)
    const dive = await E(p, mm => {
      const gs = Game.state; gs.clock.minute = mm; gs.stamina = gs.maxStamina; gs.inventory.dive_basic = 1;
      if (gs.air) gs.air.freeUsed = 0;
      Game._diveNext = true; Game.switchScene('fishing');
      const d = Game.dive, s0 = gs.stamina, m0 = gs.clock.minute;
      const ok = d._tryCharge(true); const r = { ok, dSt: s0 - gs.stamina, dMin: gs.clock.minute - m0 };
      d._endDive(true); return r;
    }, minute);
    rows[tod] = { catches: out, dive };
  }
  // home: a boat ride back
  const home = await E(p, async () => {
    Game._diveNext = false; Game.switchScene('fishing'); Game._onTrip = true;
    const m = () => (Game.state.clock.day - 1) * 1440 + Game.state.clock.minute;
    const m0 = m(); Game.goHome('home');
    await new Promise(r => { const t = setInterval(() => { if (!Game._p5Busy) { clearInterval(t); r(); } }, 50); });
    return m() - m0;
  });
  await b.close();

  /* ---------- tables ---------- */
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
  const morning = rows.morning.catches.filter(x => x.res === 'land');
  const minPerCatch = avg(rows.morning.catches.map(x => x.dMin)) * rows.morning.catches.length / Math.max(1, morning.length);
  console.log(`root: ${ROOT}${info.v7 ? '  (V7-A loaded)' : ''}`);
  console.log(`constants: dive ${JSON.stringify(info.dive)} · drain ${JSON.stringify(info.drain)} · tank clean ${info.clean} · trolling ${info.troll} · naps/day ${info.naps}`);
  console.log(`boat trip: out ${trip.out} min · home ${home} min`);
  console.log('\ntime     stamina/cast  stamina/catch  stamina/lost  game-min/catch  catches/100  stamina/dive  min/dive  dives/100');
  const table = {};
  for (const [tod] of TODS) {
    const R = rows[tod], land = R.catches.filter(x => x.res === 'land'), lost = R.catches.filter(x => x.res === 'lost');
    const cast = avg(R.catches.filter(x => x.castSt != null).map(x => x.castSt)), perCatch = avg(land.map(x => x.dSt)), perLost = lost.length ? avg(lost.map(x => x.dSt)) : null;
    const mins = tod === 'morning' ? minPerCatch : avg(land.map(x => x.dMin));
    const row = { cast, perCatch, perLost, mins, per100: 100 / Math.max(0.1, perCatch), dive: R.dive.dSt, diveMin: R.dive.dMin, dives100: Math.floor(100 / Math.max(1, R.dive.dSt)), n: land.length, lostN: lost.length };
    table[tod] = row;
    console.log(`${tod.padEnd(8)} ${cast.toFixed(1).padStart(12)}  ${perCatch.toFixed(1).padStart(13)}  ${perLost == null ? '     —' : perLost.toFixed(1).padStart(12)}  ${mins.toFixed(1).padStart(14)}  ${row.per100.toFixed(1).padStart(11)}  ${String(row.dive).padStart(12)}  ${String(row.diveMin).padStart(8)}  ${String(row.dives100).padStart(9)}   (${land.length} landed, ${lost.length} lost)`);
  }
  /* scripted days from the measured numbers: start out at 06:30 (after the 30-minute ride), fish / dive until the bar is
     empty or it is 22:00; the 3 free air fills a day; the time of day sets the cost of each action */
  const todOf = m => { const h = Math.floor(m / 60) % 24; return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'noon' : h >= 17 && h < 21 ? 'evening' : 'night'; };
  const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
  function day(plan, max = 100, extra = 0) {
    let st = max + extra, m = 390, dives = 0, catches = 0, acts = [];
    const diveLeft = () => plan.dives - dives;
    while (m < 1320) {
      const t = table[todOf(m)];
      if (diveLeft() > 0 && st >= t.dive) { st -= t.dive; m += t.diveMin + 2; dives++; acts.push('dive'); continue; }
      if (plan.fish && st >= t.perCatch) { st -= t.perCatch; m += minPerCatch; catches++; acts.push('catch'); continue; }
      break;
    }
    return { catches, dives, actions: catches + dives, out: st < Math.min(table[todOf(m)].perCatch, table[todOf(m)].dive) ? hhmm(m) : `time (${hhmm(m)})`, left: Math.round(st) };
  }
  const days = {
    'day 1 · fishing only (100)': day({ fish: true, dives: 0 }),
    'day 1 · 3 dives, then fishing (100)': day({ fish: true, dives: 3 }),
    'day 1 · dives only (100, 3 free fills)': day({ fish: false, dives: 3 }),
    'day 2 · 3 dives + fishing, 2 naps (+50)': day({ fish: true, dives: 3 }, 102, 50),
    'day 3 · same + 2 energy bars (+60)': day({ fish: true, dives: 3 }, 104, 110),
  };
  console.log('\nscripted days (start 06:30 on the water; minutes per catch from the morning sample):');
  for (const [k, v] of Object.entries(days)) console.log(`  ${k.padEnd(42)} catches ${String(v.catches).padStart(3)} · dives ${v.dives} · actions ${String(v.actions).padStart(3)} · stamina out at ${v.out} (left ${v.left})`);
  if (errs.length) console.log('\npage errors:', errs.slice(0, 5));
  if (JSON_OUT) require('fs').writeFileSync(JSON_OUT, JSON.stringify({ info, trip, home, table, days, rows }, null, 1));
})();
