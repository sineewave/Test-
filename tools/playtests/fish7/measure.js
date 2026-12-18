// V7-B 钓鱼手感 — timing benchmark at normal speed (real time, real input).
// A human-ish bot plays rod fishing in each zone and one dive, and reports seconds per landed fish, the failure
// rate and where the time goes (waiting / approach / nibble / bite / fight / land / card), plus fish netted per
// real minute on a dive. Run it before and after a fishing-feel change and compare.
//
// Usage: node tools/playtests/fish7/measure.js [--casts 12] [--zones river,coastal,...] [--dive 1] [--fish 1] [--json out.json]
//
// The bot (deliberately a casual iPad player, not a perfect one):
//   - casts at a random power 0.55–0.95 (reads the power meter);
//   - taps a bite after a reaction time of 0.30 ± 0.08 s (touch); taps early on a nibble 4 % of the time;
//   - reels in and recasts when nothing has come near the bait for 12 s;
//   - fights with a 0.18 s perception lag (holds while tension < 0.6–0.7, eases off on telegraphs), and now and
//     then over-reels or lets go too long (the sim_economy controller);
//   - reads a full catch card for 1.0 s and taps 收下; a card that closes on its own is not tapped.
// Stamina is refilled and the basket emptied before every cast; noon, sunny, the game clock held.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const CASTS = Number(arg('casts', 12));
const ZONES = String(arg('zones', 'river,coastal,mangrove,ocean,tropical,polar,deep')).split(',').filter(Boolean);
const DIVE = Number(arg('dive', 1)), FISH = Number(arg('fish', 1));
const DIVE_SECS = Number(arg('diveSecs', 150));
const JSON_OUT = arg('json', null);
const R = Math.random, U = (a, b) => a + R() * (b - a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function boot(viewport = { width: 1180, height: 820 }) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(600);
  await page.evaluate(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; });
  await page.waitForTimeout(500);
  await page.evaluate(() => UIManager.p5CloseModal(true));
  return { browser, page, errors };
}

/* ---------------- rod fishing ---------------- */
async function fishZone(page, zone, casts) {
  await page.evaluate(zone => {
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny';
    Clock.hold('measure');
    const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = zone;
    if (Game.scene !== 'fishing') Game.switchScene('fishing');
    const sc = Game.fishing; sc._cancelAll(); sc.debugSpecies = null;
    // wall-clock time by phase (the frame interval goes to the phase the frame started in)
    const M = window.__m = { cat: {}, last: performance.now() };
    if (!sc.__mWrapped) {
      sc.__mWrapped = true;
      const ou = sc.update.bind(sc);
      sc.update = function (dt) {
        const now = performance.now(), d = Math.min(0.25, (now - window.__m.last) / 1000); window.__m.last = now;
        let k = this.state;
        if (k === 'wait') k = !this.biter || this.biter._st === 'flee' ? 'wait' : this.biter._st === 'nibble' ? 'nibble' : 'approach';
        else if (k === 'charge' || k === 'cast') k = 'cast';
        else if (k === 'fight' && this.fight && this.fight.quick) k = 'quick';
        else if (k === 'reveal' || k === 'bossshow') k = 'card';
        else if (k === 'reel' || k === 'lost') k = 'reel';
        if (window.__m.on) window.__m.cat[k] = (window.__m.cat[k] || 0) + d;
        return ou(dt);
      };
    }
  }, zone);
  await page.waitForTimeout(300);
  const box = await page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.75 }; });
  await page.mouse.move(box.x, box.y);
  const S = () => page.evaluate(() => {
    const sc = Game.fishing, b = sc.biter, f = sc.fight;
    return { st: sc.state, bst: b && b._st, nib: b ? b._nib : null, T: f ? f.T : 0, warn: f ? f.warn : 0, quick: !!(f && f.quick), power: sc.power,
      catches: sc.stats.catches, card: sc.state === 'reveal' && sc.reveal ? (sc.reveal.compact ? 'compact' : 'full') : null };
  });
  const out = { zone, casts: 0, landed: 0, fails: {}, cycles: [], fishes: [], stamina: 0, coins: 0, quick: 0, fights: 0 };
  await page.evaluate(() => { window.__m.cat = {}; window.__m.on = true; window.__m.last = performance.now(); });
  const t0 = Date.now(); let lastLand = t0;
  for (let c = 0; c < casts; c++) {
    let s = await S();
    // wait for idle (a lost fish / reel animation / auto-closing card)
    for (let i = 0; i < 400 && s.st !== 'idle' && s.card !== 'compact'; i++) { await sleep(20); s = await S(); }
    out.coins += await page.evaluate(() => { const gs = Game.state, v = gs.basket.reduce((a, f) => a + getSellPrice(f), 0); gs.stamina = gs.maxStamina || 100; gs.basket.length = 0; return v; });
    const st0 = await page.evaluate(() => Game.state.stamina), c0 = s.catches;
    const early0 = await page.evaluate(() => [Game.fishing.stats.early || 0, Game.fishing.stats.late || 0]);
    // charge to a random power
    const want = U(0.55, 0.95);
    await page.mouse.down();
    for (let i = 0; i < 300; i++) { s = await S(); if (s.st === 'charge' && s.power >= want - 0.03) break; await sleep(8); }
    await page.mouse.up();
    out.casts++;
    // wait for a bite (with early taps, patience and the reaction delay)
    let lastNib = null, emptyT = Date.now(), outcome = null, down = false;
    const tw = Date.now();
    while (Date.now() - tw < 60000) {
      s = await S();
      if (s.st === 'bite') {
        await sleep(Math.max(0, (Math.max(0.2, Math.min(0.55, 0.3 + (R() + R() + R() - 1.5) * 0.11)) * 1000) - 20));
        await page.mouse.down(); down = true;
        break;
      }
      if (s.st === 'fight') { down = false; break; }
      if (s.st !== 'wait' && s.st !== 'cast') break;
      if (s.bst === 'nibble' && s.nib !== lastNib) { if (lastNib !== null && R() < 0.04) { await page.mouse.down(); await sleep(60); await page.mouse.up(); } lastNib = s.nib; }
      if (s.bst === 'approach' || s.bst === 'nibble') emptyT = Date.now();
      if (s.st === 'wait' && !s.bst && Date.now() - emptyT > 12000) { await page.mouse.down(); await sleep(50); await page.mouse.up(); outcome = 'gaveup'; break; }
      await sleep(15);
    }
    // hook → fight / quick catch
    s = await S();
    for (let i = 0; i < 20 && s.st === 'bite'; i++) { await sleep(15); s = await S(); }
    if (s.st === 'fight' || (down && s.st !== 'wait')) {
      const quick = s.quick; if (quick) out.quick++; else if (s.st === 'fight') out.fights++;
      const lag = [], thr = U(0.6, 0.7), careful = R() < 0.7;
      let lapse = 0, lapseHold = false, lastT = Date.now();
      while (true) {
        s = await S();
        if (s.st === 'bossshow') { await sleep(1500); await page.keyboard.press('Enter'); await sleep(200); continue; }
        if (s.st !== 'fight') break;
        const now = Date.now(), dt = (now - lastT) / 1000; lastT = now;
        lag.push({ t: now, T: s.T, warn: s.warn });
        while (lag.length > 1 && now - lag[1].t >= 180) lag.shift();
        const seen = lag[0];
        let hold = seen.T < thr && !(careful && seen.warn > 0.55);
        if (lapse > 0) { lapse -= dt; hold = lapseHold; } else if (R() < dt * 0.2) { lapse = U(0.4, 1.3); lapseHold = R() < 0.6; }
        if (hold && !down) { await page.mouse.down(); down = true; } else if (!hold && down) { await page.mouse.up(); down = false; }
        await sleep(12);
      }
    }
    if (down) { await page.mouse.up(); down = false; }
    // land → card
    for (let i = 0; i < 200; i++) { s = await S(); if (s.st !== 'land') break; await sleep(20); }
    if (s.st === 'bossshow') { await sleep(1500); await page.keyboard.press('Enter'); await sleep(300); s = await S(); }
    if (s.st === 'reveal') {
      const card = s.card;
      if (card === 'full') { await sleep(1000); await page.keyboard.press('Enter'); }
      else await sleep(400); // a glance at the compact card, then the next cast's press keeps it
      for (let i = 0; i < 300 && card === 'full'; i++) { s = await S(); if (s.st !== 'reveal') break; await sleep(20); }
    }
    for (let i = 0; i < 300 && s.st !== 'idle' && s.card !== 'compact'; i++) { await sleep(20); s = await S(); }
    const after = await page.evaluate(() => ({ c: Game.fishing.stats.catches, st: Game.state.stamina, early: Game.fishing.stats.early || 0, late: Game.fishing.stats.late || 0, last: Game.fishing.stats.fights.slice(-1)[0], lastFish: Game.fishing._v7mLast || null }));
    out.stamina += Math.max(0, st0 - after.st);
    if (after.c > c0) {
      out.landed += after.c - c0; const now = Date.now(); out.cycles.push((now - lastLand) / 1000); lastLand = now;
      const v = await page.evaluate(() => { const L = Game.fishing.stats.fights.slice(-1)[0]; return L ? { rarity: L.rarity, dur: L.dur, quick: !!L.quick } : null; });
      if (v) out.fishes.push(v);
    } else {
      const why = outcome || (after.early > early0[0] ? 'early' : after.late > early0[1] ? 'late' : after.last && after.last.res && after.last.res !== 'land' ? after.last.res : 'other');
      out.fails[why] = (out.fails[why] || 0) + 1;
    }
  }
  out.total = (Date.now() - t0) / 1000;
  out.cat = await page.evaluate(() => { window.__m.on = false; return window.__m.cat; });
  out.coins += await page.evaluate(() => { const gs = Game.state, v = gs.basket.reduce((a, f) => a + getSellPrice(f), 0); gs.basket.length = 0; return v; });
  return out;
}

/* ---------------- diving: one bot dive session ---------------- */
async function dive(page, secs) {
  await page.evaluate(() => {
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny';
    const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'coastal';
    gs.story.ch4 = { stage: 'done' }; gs.inventory.dive_basic = 1;
    Game._onTrip = false; Game.switchScene('dive');
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => UIManager.p5CloseModal(true));
  const res = await page.evaluate(async secs => {
    const d = Game.dive, gs = Game.state, out = { dives: 0, netted: 0, banked: 0, stamina: 0, swipes: 0, under: 0, coins: 0 };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const t0 = performance.now();
    let mode = 'down', lastBag = 0, inRange = 0, last = performance.now(), explore = 1, pause = 0;
    while ((performance.now() - t0) / 1000 < secs) {
      const now = performance.now(), dt = (now - last) / 1000; last = now;
      // free air for the benchmark (a player has 3 fills a day; measured: the rate while diving)
      if (gs.air) { gs.air.day = Clock.state().day; gs.air.freeUsed = 0; }
      if (gs.stamina < 40) gs.stamina = gs.maxStamina || 100;
      if (gs.basket.length) { out.banked += gs.basket.length; out.coins += gs.basket.reduce((a, f) => a + getSellPrice(f), 0); gs.basket.length = 0; }
      const c = d.cat; d.keys = {};
      if (pause > 0) { pause -= dt; await sleep(30); continue; } // a human looks at the catch / the toast for a moment
      if (!d.charged && mode === 'up') { mode = 'down'; pause = 1.0; continue; }
      if (d.charged) out.under += dt;
      if (mode === 'down' && d.charged && (d.bag.length >= d.gear.net || d.o2 < 12)) mode = 'up';
      if (mode === 'up') { d.keys.u = true; }
      else {
        // a human sees only the screen: chase the nearest nettable fish in view, else swim on
        const vw = d.W / 2 / (d.cam.z || 1), vh = d.H / 2 / (d.cam.z || 1);
        let best = null, bd = 1e9;
        for (const o of d.fish) { if (o.friend || Math.abs(o.x - d.cam.x) > vw || Math.abs(o.y - d.cam.y) > vh) continue; const dd = Math.hypot(o.x - c.x, o.y - c.y); if (dd < bd) { bd = dd; best = o; } }
        if (!d.charged) d.keys.d = true;
        if (best) {
          const dx = best.x - c.x, dy = best.y - c.y;
          if (dx > 40) d.keys.r = true; else if (dx < -40) d.keys.l = true;
          if (dy > 24) d.keys.d = true; else if (dy < -24) d.keys.u = true;
          const front = Math.sign(dx || 1) === c.facing || Math.abs(dx) < 30;
          inRange = bd < 80 && front ? inRange + dt : 0;
          if (inRange > 0.35 && d.netCd <= 0) { if (d.useNet()) out.swipes++; inRange = 0; }
        } else {
          if (c.x > d.world.W - 300) explore = -1; else if (c.x < 300) explore = 1;
          d.keys[explore > 0 ? 'r' : 'l'] = true; if (c.y < 260) d.keys.d = true;
        }
      }
      if (d.bag.length > lastBag) { out.netted += d.bag.length - lastBag; pause = 0.4; }
      lastBag = d.bag.length;
      const ch = d.charged;
      await sleep(30);
      if (!ch && d.charged) { out.dives++; out.stamina += DIVE_COST.stamina; }
      if (ch && !d.charged) { lastBag = 0; }
    }
    d.keys = {};
    out.secs = (performance.now() - t0) / 1000;
    return out;
  }, secs);
  return res;
}

const med = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
(async () => {
  const report = { zones: [], dive: null };
  if (FISH) {
    // two browsers in parallel (each zone set on its own page keeps 60 fps on a 4-core box)
    const halves = [ZONES.filter((_, i) => i % 2 === 0), ZONES.filter((_, i) => i % 2 === 1)].filter(h => h.length);
    await Promise.all(halves.map(async zs => {
      const { browser, page, errors } = await boot();
      for (const z of zs) {
        const r = await fishZone(page, z, CASTS);
        report.zones.push(r);
        const time = Object.values(r.cat).reduce((s, x) => s + x, 0) || 1;
        const pc = k => Math.round(100 * (r.cat[k] || 0) / time);
        console.log(`${z.padEnd(9)} casts ${r.casts} landed ${r.landed} fail ${((1 - r.landed / r.casts) * 100).toFixed(0)}% ${JSON.stringify(r.fails)} | median ${med(r.cycles).toFixed(1)}s mean ${(r.total / Math.max(1, r.landed)).toFixed(1)}s per fish | wait ${pc('wait')}% appr ${pc('approach')}% nib ${pc('nibble')}% bite ${pc('bite')}% fight ${pc('fight')}% quick ${pc('quick')}% land ${pc('land')}% card ${pc('card')}% cast ${pc('cast')}% reel ${pc('reel')}% idle ${pc('idle')}% | stamina/fish ${(r.stamina / Math.max(1, r.landed)).toFixed(1)} coins/stamina ${(r.coins / Math.max(1, r.stamina)).toFixed(2)} | quick ${r.quick} fights ${r.fights}`);
      }
      if (errors.length) console.log('page errors:', errors.slice(0, 3).join(' | '));
      await browser.close();
    }));
    const all = report.zones;
    const cyc = all.flatMap(r => r.cycles), landed = all.reduce((s, r) => s + r.landed, 0), casts = all.reduce((s, r) => s + r.casts, 0), total = all.reduce((s, r) => s + r.total, 0);
    const cat = {}; for (const r of all) for (const [k, v] of Object.entries(r.cat)) cat[k] = (cat[k] || 0) + v;
    const time = Object.values(cat).reduce((s, x) => s + x, 0) || 1;
    console.log(`ALL       casts ${casts} landed ${landed} fail ${((1 - landed / casts) * 100).toFixed(0)}% | median ${med(cyc).toFixed(1)}s mean ${(total / landed).toFixed(1)}s per fish | fish per 5 min ${(300 * landed / total).toFixed(1)} | ` + Object.entries(cat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(100 * v / time)}%`).join(' '));
    const stam = all.reduce((s, r) => s + r.stamina, 0), coins = all.reduce((s, r) => s + r.coins, 0);
    report.all = { casts, landed, median: med(cyc), mean: total / landed, per5: 300 * landed / total, cat, stamina: stam, coins };
    console.log(`          stamina/fish ${(stam / landed).toFixed(1)} · coins/stamina ${(coins / stam).toFixed(2)} (sell value at catch)`);
    const byR = {}; for (const r of all) for (const f of r.fishes) { const b = byR[f.rarity] || (byR[f.rarity] = { n: 0, dur: 0, quick: 0 }); b.n++; b.dur += f.dur; if (f.quick) b.quick++; }
    console.log('fight seconds by rarity:', Object.entries(byR).map(([k, b]) => `${k} ${(b.dur / b.n).toFixed(1)}s (n=${b.n}, quick ${b.quick})`).join(' · '));
  }
  if (DIVE) {
    const { browser, page, errors } = await boot();
    const d = await dive(page, DIVE_SECS);
    report.dive = d;
    console.log(`DIVE      ${d.secs.toFixed(0)}s: ${d.dives} dives, netted ${d.netted} (${(60 * d.netted / d.secs).toFixed(1)}/min, ${(300 * d.netted / d.secs).toFixed(1)} per 5 min), underwater ${(100 * d.under / d.secs).toFixed(0)}%, ${(d.netted / Math.max(1, d.dives)).toFixed(1)} fish / ${(d.secs / Math.max(1, d.dives)).toFixed(0)}s per dive, stamina/fish ${(d.stamina / Math.max(1, d.netted)).toFixed(1)}, banked ${d.banked}, coins/stamina ${(d.coins / Math.max(1, d.stamina)).toFixed(2)}`);
    if (errors.length) console.log('page errors:', errors.slice(0, 3).join(' | '));
    await browser.close();
  }
  if (JSON_OUT) require('fs').writeFileSync(JSON_OUT, JSON.stringify(report, null, 1));
})();
