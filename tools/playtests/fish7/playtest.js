// V7-B playtest — 钓鱼手感 (js/v7b_fishing.js): snappy bites, 快速收线 for commons vs real fights for rares, 鱼群点
// spawn + effect (fast bite, the shoal's species, doubles), the 连钓 streak bonus + its caps, the compact vs full
// catch card, 大丰收, save / load, and screenshots at phone / iPad size.
// Usage: node tools/playtests/fish7/playtest.js [--shots <dir>]   (screenshots default to .smoke/playtests/fish7)
const path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const argv = process.argv.slice(2);
const OUT = path.resolve(argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : path.join(ROOT, '.smoke/playtests/fish7')) + '/';
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const E = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, ms) => p.waitForTimeout(ms);

async function boot(b, kind) {
  const opts = kind === 'phone' ? { ...devices['iPhone 13'] } : kind === 'ipad' ? { ...devices['iPad Air'], viewport: { width: 820, height: 1180 } } : { viewport: { width: 1440, height: 900 } };
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push('console: ' + m.text()); });
  await p.goto('file://' + path.join(ROOT, 'index.html')); await wait(p, 900);
  await E(p, () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('fishing'); });
  await wait(p, 1200);
  await E(p, () => {
    UIManager.p5CloseModal(true); Clock.hold('fish7');
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny';
    const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'river'; gs.stamina = 100;
    document.querySelectorAll('.notification').forEach(n => n.remove());
  });
  await wait(p, 300);
  return { p, errs, ctx };
}
const st = p => E(p, () => Game.fishing.state);
async function waitState(p, states, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await st(p); if (states.includes(s)) return s; await wait(p, 15); } return null; }
async function pt(p, fx = 0.6, fy = 0.75) { return E(p, ({ fx, fy }) => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * fx, y: r.top + r.height * fy }; }, { fx, fy }); }
/** Cast with a real press: charge until the power meter reaches `power`. */
async function cast(p, power = 0.6) {
  const c = await pt(p); await p.mouse.move(c.x, c.y); await p.mouse.down();
  const t0 = Date.now(); while (Date.now() - t0 < 3000) { if (await E(p, () => Game.fishing.state === 'charge' && Game.fishing.power) >= power - 0.02) break; await wait(p, 5); }
  await p.mouse.up();
  return waitState(p, ['wait'], 3000);
}
/** Power that lands the bobber at logical x. */
const powerFor = (p, x) => E(p, x => { const F = Game.fishing, G = F._geo(); return Math.min(1, (x - G.castMin) / (G.castMax - G.castMin) / getFishingGear(Game.state).castReach); }, x);
/** One catch with real input: cast, hook after `react` ms, hold until it lands. Returns info. */
async function catchOne(p, { species = null, power = 0.6, react = 200, hold = true } = {}) {
  await E(p, s => { Game.fishing.debugSpecies = s; Game.state.stamina = 100; }, species);
  if (!(await cast(p, power))) return { ok: false, why: 'cast' };
  const tw = Date.now();
  if (!(await waitState(p, ['bite'], 15000))) return { ok: false, why: 'nobite' };
  const biteAfter = (Date.now() - tw) / 1000;
  await wait(p, react); await p.mouse.down();
  if (await waitState(p, ['fight'], 2000) !== 'fight') { await p.mouse.up(); return { ok: false, why: 'hook' }; }
  const info = await E(p, () => ({ quick: !!Game.fishing.fight.quick, big: !!Game.fishing._v7big, rarity: Game.fishing.hooked.def.rarity, type: Game.fishing.hooked.type }));
  const t0 = Date.now();
  if (hold) { while (Date.now() - t0 < 20000) { if (await st(p) !== 'fight') break; await wait(p, 20); } }
  const fightS = (Date.now() - t0) / 1000;
  await p.mouse.up();
  return { ok: true, biteAfter, fightS, ...info };
}
/** A catch that gets the compact card (a rare colour variant / trophy size / shiny rightly gets the full card: retry). */
async function compactCatch(p, sp) {
  for (let i = 0; i < 5; i++) {
    await catchOne(p, { species: sp, power: 0.5 });
    await waitState(p, ['reveal'], 3000);
    if (await E(p, () => !!(Game.fishing.reveal && Game.fishing.reveal.compact))) return true;
    await clearCard(p);
  }
  return false;
}
const clearCard = async p => { const s = await st(p); if (s === 'land') await waitState(p, ['reveal'], 3000); if (await st(p) === 'reveal') { await p.keyboard.press('Enter'); await waitState(p, ['idle'], 3000); } };

(async () => {
  const b = await chromium.launch();
  /* ======================= desktop: the mechanics ======================= */
  {
    const { p, errs } = await boot(b, 'desktop');
    await E(p, () => { V7Fish.hotspotsOn = false; });
    // ---- 1. wait times ----
    const w = await E(p, () => {
      const F = Game.fishing, G = F._geo(), xs = [];
      for (let i = 0; i < 2000; i++) {
        F.bobber = { x: 0, y: 0, tx: G.castMin + 100, df: 0.5, hookY: G.waterY + 80, sinkY: 0, landed: false, flyT: 0, flyDur: 0.5, dip: 0, dipV: 0, from: null, arc: 0 };
        F.ambient = []; F._shinyFish = null; F._landBobber(); xs.push(F._noticeAt - F.t);
      }
      F._setState('idle'); F.bobber = null; F.biter = null;
      xs.sort((a, b) => a - b);
      return { med: xs[1000], p90: xs[1800], quiet: xs.filter(x => x > 3).length / xs.length, max: xs[1999] };
    });
    ok(w.med < 1.5 && w.p90 < 2.2, `river bite wait: median ${w.med.toFixed(2)} s, p90 ${w.p90.toFixed(2)} s (was ~2.1 s / ~10 s)`);
    ok(w.quiet < 0.08 && w.max < 7.5, `quiet casts are rare: ${(w.quiet * 100).toFixed(1)} % wait > 3 s (max ${w.max.toFixed(1)} s; was 14 % at 9–15 s)`);
    // nibbles + approach: a real cast with a common bites within ~3 s
    const bites = [];
    for (let i = 0; i < 4; i++) { const r = await catchOne(p, { species: 14 }); bites.push(r.biteAfter || 99); await clearCard(p); }
    bites.sort((a, b) => a - b);
    ok(bites[1] < 3.6, `real casts with a 鲤鱼: bite after ${bites.map(x => x.toFixed(1)).join(' / ')} s (approach + nibbles included)`);
    const win = await E(p, () => {
      const F = Game.fishing, prof = fishFightProfile(FISH_TYPES[14]), prof2 = fishFightProfile(FISH_TYPES[11]);
      const run = id => { F.biter = F._makeFish(FISH_TYPES[id], 0.5); F.biter._prof = fishFightProfile(FISH_TYPES[id]); F.bobber = { x: 300, y: 300, tx: 300, hookY: 400, dip: 0, dipV: 0, landed: true }; F._bite(); const w = F._window; F._setState('idle'); F.biter = null; F.bobber = null; return w; };
      return { common: run(14), base: prof.window, rare: run(11), rareBase: prof2.window };
    });
    ok(win.common > win.base * 1.15 && win.common <= 0.9501 && Math.abs(win.rare - win.rareBase) < 1e-6, `hook window: 鲤鱼 ${win.base.toFixed(2)} → ${win.common.toFixed(2)} s, 鲨鱼 stays ${win.rare.toFixed(2)} s`);

    // ---- 2. quick catch for commons vs a real fight for rares ----
    const q = await catchOne(p, { species: 14, power: 0.5 });
    ok(q.ok && q.quick && !q.big, `common 鲤鱼 → 快速收线 (quick=${q.quick})`);
    ok(q.ok && q.fightS < 2.6, `快速收线 lands in ${q.fightS.toFixed(1)} s of holding`);
    const lastQ = await E(p, () => Game.fishing.stats.fights.slice(-1)[0]);
    ok(lastQ && lastQ.res === 'land' && lastQ.quick, 'the landing is logged as a quick catch');
    await clearCard(p);
    // tapping works too
    await E(p, () => { Game.fishing.debugSpecies = 13; Game.state.stamina = 100; });
    await cast(p, 0.5); await waitState(p, ['bite']); await wait(p, 150); await p.mouse.down(); await waitState(p, ['fight'], 2000); await p.mouse.up();
    let taps = 0; const tt = Date.now();
    while (Date.now() - tt < 6000 && await st(p) === 'fight') { await p.mouse.down(); await wait(p, 40); await p.mouse.up(); await wait(p, 90); taps++; }
    ok(['land', 'reveal'].includes(await st(p)), `tap-tap-tap also reels a common in (${taps} taps, ${((Date.now() - tt) / 1000).toFixed(1)} s)`);
    await clearCard(p);
    // letting go for good: it gets away (rarely fails, but it can)
    await E(p, () => { Game.fishing.debugSpecies = 14; Game.state.stamina = 100; });
    await cast(p, 0.5); await waitState(p, ['bite']); await wait(p, 150); await p.mouse.down(); await waitState(p, ['fight'], 2000); await p.mouse.up();
    await waitState(p, ['lost', 'idle'], 7000);
    ok(await E(p, () => Game.fishing.stats.fights.slice(-1)[0].res) === 'shake', 'never reeling: the quick fish shakes off after a few seconds');
    await waitState(p, ['idle'], 3000);
    // rare: a real fight + 「大家伙！」
    const r = await catchOne(p, { species: 19, power: 0.7, hold: false });
    ok(r.ok && !r.quick && r.big, `rare 红龙鱼 → real fight with 「大家伙！」 (quick=${r.quick}, big=${r.big})`);
    await wait(p, 300);
    await p.screenshot({ path: OUT + 'desk_bigfight.png' });
    await E(p, () => Game.fishing._cancelAll());
    // uncommons: mostly quick; rares never; legends never; boss untouched
    const share = await E(p, () => {
      const F = Game.fishing, n = 2000; let u = 0, rr = 0;
      for (let i = 0; i < n; i++) { if (V7Fish.quickFor(F, F._makeFish(FISH_TYPES[26], 0.5))) u++; if (V7Fish.quickFor(F, F._makeFish(FISH_TYPES[11], 0.5))) rr++; }
      return { u: u / n, r: rr / n, boss: !!new FishFight(fishFightProfile(FISH_TYPES[58]), getFishingGear(Game.state), 'good').boss };
    });
    ok(share.u > 0.65 && share.u < 0.85 && share.r === 0 && share.boss, `uncommon 比目鱼 quick ${(share.u * 100).toFixed(0)} %, rare 0 %, 海龙王 still a 巨物`);
    // skill multipliers are one object
    ok(await E(p, () => ['bite', 'window', 'quickChance', 'perfect', 'hotspot', 'double', 'combo', 'nibble'].every(k => V7Fish.mult[k] === 1)), 'V7Fish.mult exposes bite / window / quickChance / perfect / hotspot / double / combo / nibble (all 1)');

    // ---- 3. 鱼群点 ----
    await E(p, () => { V7Fish.hotspotsOn = true; Game.fishing.debugSpecies = null; Game.fishing._v7hot = null; Game.fishing._v7ht = { clock: 0, next: 0.5 }; Game.state.basket.length = 0; });
    await wait(p, 900);
    const hot = await E(p, () => { const F = Game.fishing, h = F._v7hot, G = F._geo(); if (!h) return null; const reachX = G.castMin + (G.castMax - G.castMin) * getFishingGear(Game.state).castReach; return { x: h.x, r: h.r, type: h.type, rarity: FISH_TYPES[h.type].rarity, reach: h.x <= reachX, inPool: Game.fishing.zone.fishPool.includes(h.type), life: h.life }; });
    ok(!!hot, 'the shoal clock spawns a 鱼群点 by itself');
    ok(hot && hot.reach && hot.inPool && ['common', 'uncommon'].includes(hot.rarity) && hot.life >= 20 && hot.life <= 30, `it sits within the rod's reach, holds a ${hot && hot.rarity} from this zone's pool, lasts ${hot && hot.life.toFixed(0)} s`);
    await wait(p, 600);
    await p.screenshot({ path: OUT + 'desk_hotspot.png' });
    // pool respects season / time: every shoal species can bite here now
    const pools = await E(p, () => { const F = Game.fishing, ctx = fishSpawnContext('river'), out = new Set(); for (let i = 0; i < 40; i++) { const h = V7Fish.spawnHotspot(F); if (h) out.add(h.type); } F._v7hot = null; return [...out].map(id => ({ id, ok: fishAvailable(id, ctx) })); });
    ok(pools.length && pools.every(x => x.ok), `shoal species respect season / time / zone (${pools.map(x => x.id).join(',')})`);
    // the shoal's species bites most of the time (statistics through the real _notice)
    const shoal = await E(p, () => {
      const F = Game.fishing, G = F._geo(), h = V7Fish.spawnHotspot(F, G.castMin + (G.castMax - G.castMin) * 0.5); let hit = 0, n = 300;
      for (let i = 0; i < n; i++) {
        F._v7hot = h; h.bites = 0; h.fade = 0; F._v7hotCast = true; F.ambient = []; F._shinyLure = null; F._aimLure = null; F.biter = null;
        F.bobber = { x: h.x, y: G.waterY, tx: h.x, df: 0.5, hookY: G.waterY + 80, landed: true };
        F._notice(); if (F.biter && F.biter.type === h.type) hit++;
      }
      F.biter = null; F.bobber = null; F._v7hotCast = false; F._setState('idle');
      return { hit: hit / n, type: h.type };
    });
    ok(shoal.hit > 0.6, `a cast into the shoal: its species bites ${(shoal.hit * 100).toFixed(0)} % of the time`);
    // a real cast into it: fast bite, a double catch (forced for the test)
    await E(p, () => { V7Fish.C.HOT.double = 1; V7Fish.C.HOT.shoal = 1; Game.state.basket.length = 0; Game.fishing.debugSpecies = null; });
    const hx = await E(p, () => { const F = Game.fishing, G = F._geo(); const h = V7Fish.spawnHotspot(F, G.castMin + (G.castMax - G.castMin) * 0.45); h.life = 60; return h.x; });
    const pw = await powerFor(p, hx);
    const bb = await E(p, () => [Game.state.basket.length, Game.state.stats.caught, Game.fishing.stats.hotBites || 0]);
    let hc = null;
    for (let i = 0; i < 4 && !(hc && hc.ok && hc.quick); i++) { hc = await catchOne(p, { power: pw, react: 150 }); if (!(hc.ok && hc.quick)) { await E(p, () => Game.fishing._cancelAll()); } }
    ok(hc && hc.ok && hc.biteAfter < 1.6, `cast into the 鱼群点 bites after ${hc && hc.biteAfter.toFixed(2)} s`);
    await waitState(p, ['reveal'], 3000); await wait(p, 200);
    await p.screenshot({ path: OUT + 'desk_double.png' });
    await p.keyboard.press('Enter'); await waitState(p, ['idle'], 3000);
    const ba = await E(p, () => [Game.state.basket.length, Game.state.stats.caught, Game.fishing.stats.hotBites || 0, Game.state.v7b.doubles]);
    ok(ba[2] > bb[2], `the bite came from the shoal (hot bites ${bb[2]} → ${ba[2]})`);
    ok(ba[0] - bb[0] === 2 && ba[1] - bb[1] === 2 && ba[3] >= 1, `double catch: basket +${ba[0] - bb[0]}, caught +${ba[1] - bb[1]}`);
    await E(p, () => { V7Fish.C.HOT.double = 0.3; V7Fish.C.HOT.shoal = 0.75; });
    // it fades after its bites / its life
    const fade = await E(p, () => { const F = Game.fishing, h = V7Fish.spawnHotspot(F); h.life = 0.2; return true; });
    await wait(p, 2800);
    ok(fade && await E(p, () => !Game.fishing._v7hot), 'the shoal fades when its time is up');
    await E(p, () => { V7Fish.hotspotsOn = false; Game.fishing._v7hot = null; });

    // ---- 4. 连钓 streak + caps ----
    await E(p, () => { Game.fishing._v7s = null; Game.state.basket.length = 0; const s = V7Fish.st(); s.bonusCoins = 0; s.bonusDay = V7Fish.day(); });
    const comboCoins = [];
    for (let i = 0; i < 3; i++) {
      const c0 = await E(p, () => Game.state.coins);
      const rr2 = await catchOne(p, { species: 14, power: 0.5 });
      await waitState(p, ['reveal'], 3000);
      const c1 = await E(p, () => ({ coins: Game.state.coins, combo: Game.fishing.v7Combo() }));
      comboCoins.push({ d: c1.coins - c0, n: c1.combo.n, m: c1.combo.mult, ok: rr2.ok });
      if (i === 2) { await wait(p, 300); await p.screenshot({ path: OUT + 'desk_combo.png' }); }
      await p.keyboard.press('Enter'); await waitState(p, ['idle'], 3000);
    }
    ok(comboCoins.map(c => c.n).join() === '1,2,3', `streak counts up: ${comboCoins.map(c => c.n).join(' → ')}`);
    ok(comboCoins[0].d === 0 && comboCoins[1].d >= 1 && comboCoins[2].d >= comboCoins[1].d && Math.abs(comboCoins[2].m - 1.2) < 1e-9, `bonus coins 0 / ${comboCoins[1].d} / ${comboCoins[2].d} (×1.1, ×1.2)`);
    const caps = await E(p, () => {
      const s = V7Fish.st(), cap = V7Fish.bonusCap(); s.bonusDay = V7Fish.day(); s.bonusCoins = cap - 3;
      const c0 = Game.state.coins, paid = V7Fish.award(50), paid2 = V7Fish.award(10);
      V6N.setDifficulty('hard'); const hard = V7Fish.bonusCap(); V6N.setDifficulty('std');
      return { m6: V7Fish.comboMult(1 + Math.round((V7Fish.C.COMBO.cap - 1) / V7Fish.C.COMBO.step)), m20: V7Fish.comboMult(20), capM: V7Fish.C.COMBO.cap, cap, paid, paid2, coins: Game.state.coins - c0, hard };
    });
    const V7Cap = caps.capM;
    ok(Math.abs(caps.m6 - V7Cap) < 1e-9 && caps.m20 === V7Cap, `streak multiplier caps at ×${caps.m20}`);
    ok(caps.paid === 3 && caps.paid2 === 0 && caps.coins === 3, `daily bonus cap ${caps.cap} (硬核 ${caps.hard}): only what is left is paid`);
    // the streak lapses after the gap; a lost fish ends it
    const lapse = await E(p, () => { const F = Game.fishing, s = F._v7sess(); s.n = 4; s.last = F.t - V7Fish.C.COMBO.gap - 1; return true; });
    await wait(p, 100);
    ok(lapse && await E(p, () => Game.fishing.v7Combo().n === 0), 'the streak lapses after COMBO.gap s without a catch');
    await E(p, () => { const F = Game.fishing, s = F._v7sess(); s.n = 3; s.last = F.t; F._v7breakCombo(true); });
    ok(await E(p, () => Game.fishing.v7Combo().n === 0), 'a lost fish ends the streak');
    await E(p, () => { V7Fish.st().bonusCoins = 0; });

    // ---- 5. compact vs full catch card ----
    await E(p, () => { Game.state.basket.length = 0; Game.fishing._v7s = null; });
    const newSp = await E(p, () => [32, 15, 1, 25, 33, 13].find(id => !Game.state.collection[id] && FISH_TYPES[id].rarity === 'common'));
    await catchOne(p, { species: newSp, power: 0.5 });
    await waitState(p, ['reveal'], 3000);
    const full = await E(p, () => ({ compact: !!Game.fishing.reveal.compact, cls: document.body.classList.contains('fish-reveal') }));
    ok(!full.compact && full.cls, `a new species gets the full card (${newSp})`);
    await wait(p, 2200);
    ok(await st(p) === 'reveal', 'the full card waits for the player');
    await p.keyboard.press('Enter'); await waitState(p, ['idle'], 3000);
    await E(p, () => document.querySelectorAll('.notification').forEach(n => n.remove()));
    await compactCatch(p, newSp);
    await waitState(p, ['reveal'], 3000);
    const cmp = await E(p, () => { const F = Game.fishing, f = F.hooked; return { compact: !!F.reveal.compact, cls: document.body.classList.contains('fish-reveal'), info: F.reveal.info, bs: f && f.birthScale, v: f && f.colorVariant, shiny: f && f._shiny, basket: Game.state.basket.length }; });
    ok(cmp.compact && !cmp.cls, `the same species again: compact card (no dim backdrop, toasts stay put) ${cmp.compact ? '' : JSON.stringify(cmp)}`);
    const b0 = cmp.basket, t0 = Date.now(); await waitState(p, ['idle'], 4000);
    const auto = (Date.now() - t0) / 1000;
    const after = await E(p, () => ({ b: Game.state.basket.length, toast: [...document.querySelectorAll('.notification')].map(n => n.textContent).join('|') }));
    ok(after.b === b0 + 1 && auto < 2.6, `it keeps the fish by itself after ${auto.toFixed(1)} s (basket ${b0} → ${after.b})`);
    ok(!/放进了鱼篮/.test(after.toast), 'no 「放进了鱼篮」 toast on top of the compact card');
    // a press on the water keeps it and starts the next charge at once
    await compactCatch(p, newSp);
    await waitState(p, ['reveal'], 3000);
    const b1 = await E(p, () => Game.state.basket.length);
    const cp = await pt(p, 0.6, 0.8); await p.mouse.move(cp.x, cp.y); await p.mouse.down(); await wait(p, 120);
    const pass = await E(p, () => ({ st: Game.fishing.state, b: Game.state.basket.length }));
    await p.mouse.up(); await waitState(p, ['wait'], 3000);
    ok(pass.st === 'charge' && pass.b === b1 + 1, `a press on the water while the compact card is up keeps the fish and charges the next cast (${pass.st})`);
    await E(p, () => Game.fishing._cancelAll()); await waitState(p, ['idle'], 2000);
    // 放生 on the compact card
    await compactCatch(p, newSp);
    await waitState(p, ['reveal'], 3000); await wait(p, 100);
    const rel = await E(p, () => { const r = Game.canvas.getBoundingClientRect(), b = Game.fishing.reveal.release; return b ? { x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2, b: Game.state.basket.length, rel: Game.state.stats.released || 0 } : null; });
    if (rel) { await p.mouse.click(rel.x, rel.y); await wait(p, 200); }
    const rel2 = await E(p, () => ({ st: Game.fishing.state, b: Game.state.basket.length, rel: Game.state.stats.released || 0 }));
    ok(rel && rel2.b === rel.b && rel2.rel === rel.rel + 1 && rel2.st === 'idle', `its 放生 button releases the fish ${JSON.stringify([rel, rel2])}`);
    // rares always get the full card
    ok(await E(p, () => { const F = Game.fishing, f = F._makeFish(FISH_TYPES[19], 0.5); return !V7Fish.compactFor(F, f, { isNew: false }) && V7Fish.compactFor(F, F._makeFish(FISH_TYPES[14], 0.5), { isNew: false }); }), 'rare fish keep the full card; a known common is compact');

    // ---- 6. 大丰收 ----
    await E(p, () => { const s = Game.fishing._v7sess(); s.catches = 9; s.harvest = false; V7Fish.st().bonusCoins = 0; });
    const h0 = await E(p, () => ({ coins: Game.state.coins, n: V7Fish.st().harvests }));
    await catchOne(p, { species: 14, power: 0.5 });
    await wait(p, 200);
    const h1 = await E(p, () => ({ on: !!Game.fishing._v7harvest, coins: Game.state.coins, n: V7Fish.st().harvests, again: Game.fishing._v7sess().harvest }));
    ok(h1.on && h1.n === h0.n + 1 && h1.coins - h0.coins >= V7FISH_C_HARVEST(), `10 catches in one visit → 大丰收 (+${h1.coins - h0.coins} coins incl. the streak) ${JSON.stringify([h0, h1])}`);
    await waitState(p, ['reveal'], 3000); await wait(p, 150);
    await p.screenshot({ path: OUT + 'desk_harvest.png' });
    await p.keyboard.press('Enter'); await waitState(p, ['idle'], 3000);
    // a new visit starts a new session
    await E(p, () => { Game.switchScene('tank'); Game.switchScene('fishing'); });
    ok(await E(p, () => Game.fishing._v7sess().catches === 0 && Game.fishing.v7Combo().n === 0), 'leaving the dock and coming back starts a fresh session');

    // ---- 7. save / load ----
    const sv = await E(p, () => {
      const s = V7Fish.st(); s.bestCombo = 7; s.harvests = 2; s.doubles = 3;
      SaveSystem.save(3, 'fish7', Game.state); const raw = SaveSystem.load(3).data.v7b;
      Game.loadSave(3); const a = V7Fish.st();
      const all = SaveSystem.getAll(); delete all[3].data.v7b; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
      Game.loadSave(3); const old = V7Fish.st(); SaveSystem.delete(3);
      return { raw: raw && raw.bestCombo, a: [a.bestCombo, a.harvests, a.doubles].join(), old: [old.bestCombo, old.harvests, old.v].join() };
    });
    ok(sv.raw === 7 && sv.a === '7,2,3', `gs.v7b saves and loads (${sv.a})`);
    ok(sv.old === '0,0,1', 'an old save without gs.v7b loads with zeros');
    ok(errs.length === 0, 'desktop: no page errors' + (errs[0] ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  }

  /* ======================= phone + iPad: layout & screenshots ======================= */
  for (const kind of ['phone', 'ipad']) {
    const { p, errs } = await boot(b, kind);
    await E(p, () => { Game.state.collection[14] = 1; Game.state.collection[13] = 1; V7Fish.hotspotsOn = false; });
    // hotspot
    const hx = await E(p, () => { const F = Game.fishing, G = F._geo(); const h = V7Fish.spawnHotspot(F, G.castMin + (G.castMax - G.castMin) * 0.5); h.life = 90; return h.x; });
    await wait(p, 1600);
    await p.screenshot({ path: OUT + `${kind}_hotspot.png` });
    // quick catch
    await E(p, () => { Game.fishing.debugSpecies = 14; });
    const pw = await powerFor(p, hx);
    await cast(p, pw); await waitState(p, ['bite']); await wait(p, 150); await p.mouse.down(); await waitState(p, ['fight'], 2000);
    const lay = await E(p, () => { const F = Game.fishing, G = F._geo(); return { quick: !!(F.fight && F.fight.quick), W: G.W, hint: F._hintBottom }; });
    await wait(p, 300);
    await p.screenshot({ path: OUT + `${kind}_quick.png` });
    ok(lay.quick, `${kind}: 快速收线 panel up (${await st(p)})`);
    await waitState(p, ['land', 'reveal'], 4000); await p.mouse.up();
    await waitState(p, ['reveal'], 3000); await wait(p, 120);
    // the streak + compact card
    await E(p, () => { const F = Game.fishing, s = F._v7sess(); s.n = 4; s.last = F.t; F._v7comboPop = { t: 0.25, n: 4 }; if (F.reveal) { F.reveal.t = 0.35; F.reveal.compact = true; } }); // layout check: a rare colour variant would rightly get the full card
    await wait(p, 60);
    await p.screenshot({ path: OUT + `${kind}_compact_streak.png` });
    const card = await E(p, () => { const F = Game.fishing, R = F.reveal, G = F._geo(); if (!R || !R.compact) return null; const b = R.buttons[0], rl = R.release; return { inside: b.x >= 0 && b.x + b.w + rl.w <= G.W + 1 && rl.x + rl.w <= G.W, relH: rl.h, top: b.y, hint: F._hintBottom }; });
    ok(card && card.inside && card.relH >= 34, `${kind}: compact card fits the width, 放生 button ≥ 34 px tall`);
    ok(card && card.top >= card.hint, `${kind}: compact card sits below the hint pill`);
    await waitState(p, ['idle'], 3000);
    // the streak badge does not cover the hint pill or the zone pill
    const badge = await E(p, () => { const F = Game.fishing, G = F._geo(), phone = G.W < 640, pad = phone ? 10 : 14, bw = phone ? 92 : 124; const ctx = Game.canvas.getContext('2d'); ctx.font = `700 ${phone ? 14 : 16}px sans-serif`; const hw = ctx.measureText(F._hintText()).width + 32; return { right: pad + bw, hintL: G.W / 2 - hw / 2 }; });
    ok(badge.right <= badge.hintL + 2, `${kind}: 连钓 badge clears the hint pill (${badge.right.toFixed(0)} ≤ ${badge.hintL.toFixed(0)})`);
    // 大丰收
    await E(p, () => { const F = Game.fishing; F._v7harvest = { t: 0.6, n: 10, coins: 30 }; });
    await wait(p, 80);
    await p.screenshot({ path: OUT + `${kind}_harvest.png` });
    // a real big fight
    await E(p, () => { Game.fishing._v7harvest = null; Game.fishing._v7hot = null; Game.fishing.debugSpecies = 19; Game.state.stamina = 100; });
    await cast(p, 0.6); await waitState(p, ['bite']); await wait(p, 150); await p.mouse.down(); await waitState(p, ['fight'], 2000); await wait(p, 400);
    await p.screenshot({ path: OUT + `${kind}_bigfight.png` });
    await p.mouse.up(); await E(p, () => Game.fishing._cancelAll());
    ok(errs.length === 0, `${kind}: no page errors` + (errs[0] ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  }
  await b.close();
  console.log(`screenshots: ${OUT}`);
  console.log(fails ? `\n${fails} FAILED` : '\nALL FISH7 CHECKS PASSED'); process.exit(fails ? 1 : 0);
})();
function V7FISH_C_HARVEST() { return 30; }
