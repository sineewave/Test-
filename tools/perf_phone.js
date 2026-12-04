// AquaWorld — phone frame-time benchmark (phase 9C).
// iPhone 13 profile + CDP CPU throttling ×4. Sets up each heavy scene, then records requestAnimationFrame
// intervals and main-thread time (CDP Performance metrics) for a few seconds.
// Usage: node tools/perf_phone.js [--quality 高|中|低] [--secs 5] [--profile scene] [--only scene,scene] [--root dir]
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
// --root <dir>: benchmark another checkout (e.g. a worktree of the v2.0 commit) with this script's scenes
const ROOT = path.resolve(arg('root', path.resolve(__dirname, '..')));
const SECS = Number(arg('secs', 5));
const QUALITY = arg('quality', null);
const PROFILE = arg('profile', null);
const ONLY = arg('only', null);

const SCENES = {
  async tank(page) {
    await page.evaluate(() => {
      const gs = Game.state, types = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 24, 27, 28, 4, 5, 8];
      gs.tankFish = [];
      types.forEach((t, i) => { Game._addTankQuiet(t); const f = gs.tankFish[gs.tankFish.length - 1]; f.age = 2000 + i * 300; f.mood = 85; f.hunger = 20; });
      const ids = Object.keys(DECOR_DEFS).filter(id => SHOP_ITEMS.some(s => s.id === id));
      gs.inventory = gs.inventory || {}; gs.tank.decor = [];
      ids.forEach((id, i) => { const it = SHOP_ITEMS.find(s => s.id === id); for (let k = 0; k < (it.maxOwn || 1); k++) { gs.inventory[id] = k + 1; gs.tank.decor.push({ id, x: 0.06 + ((i * 3 + k) % 17) / 18, y: ((i * 7 + k * 3) % 10) / 10, flip: k % 2 === 1, scale: 1 }); } });
      gs.inventory.deluxe_tank = 1; gs.inventory.tank_light = 3; gs.tank.stars = 4; gs.tank.clean = 70;
      gs.clock.minute = 840; Clock.hold('bench');
      Game.switchScene('tank');
    });
    await page.waitForTimeout(800);
    await page.evaluate(() => { const tk = Game.tank; for (let i = 0; i < 4; i++) { tk._p7.visitT = 0; tk._p7Visitors(0.01); } });
  },
  async breed(page) {
    await page.evaluate(() => {
      const gs = Game.state; gs.tankFish = [];
      for (const g of ['M', 'F']) { Game._addTankQuiet(8); const f = gs.tankFish[gs.tankFish.length - 1]; f.gender = g; f.age = 4000; }
      Game.moveToBreedRoom(0, 1);
      const br = gs.breedRoom, now = Game._breedNow();
      for (let i = 0; i < 6; i++) br.eggs.push({ genes: genomeOf(gs.breedRoom.fishA), offType: 8, isMutation: false, mutations: [], laidAt: now, layReal: Date.now(), hatchAt: now + 864e5, gen: 2, parentA: null, parentB: null });
      for (let i = 0; i < 5; i++) br.fry.push({ type: [8, 1, 4, 9, 6][i], genes: wildGenome([8, 1, 4, 9, 6][i]), colorVariant: 'normal', gender: i % 2 ? 'M' : 'F', gen: 2, fedCount: i, mutations: [] });
      Clock.hold('bench'); UIManager.closePanel?.(true); Game.switchScene('breed');
    });
  },
  async fishing(page) {
    await page.evaluate(() => {
      const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'ocean'; gs.stamina = 100;
      gs.clock.minute = 1000; Clock.hold('bench');
      Game.switchScene('fishing');
      const F = Game.fishing; F.debugSpecies = 11; F.power = 0.9; F._cast();
    });
    // wait for the bite, then hook and hold the line
    for (let i = 0; i < 200; i++) { const st = await page.evaluate(() => Game.fishing.state); if (st === 'bite') break; await page.waitForTimeout(50); }
    await page.evaluate(() => {
      const F = Game.fishing; F._hook(); F.pointerDown = true;
      // keep the fight going for the whole measurement
      window.__keepFight = setInterval(() => { const f = F.fight; if (f) { f.D = Math.max(f.D, 0.6); f.S = Math.max(f.S, 0.6); f.redTime = 0; f.slackTime = 0; F.pointerDown = f.T < 0.65; } }, 100);
    });
  },
  async dive(page) {
    await page.evaluate(() => {
      const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'deep'; gs.stamina = 100;
      gs.inventory.dive_basic = 1; gs.inventory.dive_suit3 = 1; gs.inventory.dive_lamp = 1;
      gs.clock.minute = 800; Clock.hold('bench');
      Game._diveNext = true; Game.switchScene('fishing');
    });
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      const d = Game.dive; d._tryCharge(); Clock.hold('bench');
      // park the diver next to a school with jellyfish around
      const s = d.schools[0], j = d.jellies;
      d.cat.x = s.x; d.cat.y = s.y; d.cat.vx = d.cat.vy = 0; d.o2 = 1e9; d.o2Max = 1e9;
      for (let i = 0; i < Math.min(5, j.length); i++) { j[i].x = s.x + (i - 2) * 120; j[i].y = j[i].by = s.y + ((i % 2) ? 90 : -90); }
      window.__keepDive = setInterval(() => { d.o2 = d.o2Max; d.cat.x += Math.sin(performance.now() / 900) * 2; }, 100);
    });
  },
  async trolling(page) { // V3-E: 远洋渔场, a run under way with three lures out
    const ok = await page.evaluate(() => {
      if (typeof Trolling === 'undefined') return false;
      const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'offshore'; gs.stamina = 100; gs.coins = 999;
      gs.clock.minute = 1000; Clock.hold('bench');
      Game.switchScene('fishing');
      return true;
    });
    if (!ok) throw new Error('no trolling in this build');
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const T = Game.fishing._troll; T.startRun(); Clock.hold('bench');
      window.__keepTroll = setInterval(() => { T.fuel = 1; }, 200); // keep cruising for the whole measurement
    });
  },
  async codex(page) { // the species page: the big swimming hero fish + ruler (v2: the old detail panel)
    await page.evaluate(() => {
      const gs = Game.state; Clock.hold('bench');
      for (const id of [1, 2, 4, 8, 11]) gs.collection[id] = gs.collection[id] || 3;
      Game.switchScene('home');
      UIManager.openPanel('codex'); UIManager._codexDetail(8);
    });
  },
  async city(page) {
    await page.evaluate(() => {
      const gs = Game.state; gs.clock.minute = 1320; gs.clock.wx = { today: 'rainy', changeAt: null, changeTo: null, tomorrow: 'rainy' }; Clock.hold('bench');
      Game.switchScene('city'); UIManager._cityAmbient?.();
    });
  },
  async home(page) {
    await page.evaluate(() => { const gs = Game.state; gs.clock.minute = 1290; Clock.hold('bench'); Game.switchScene('home'); });
  },
};

// GPU-accelerated canvas (SwiftShader) so raster runs in the GPU process like on a phone, not on the
// throttled main thread; --cpu-raster falls back to the default software canvas.
const LAUNCH = argv.includes('--cpu-raster') ? {} : { channel: 'chromium', args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
async function measure(name, setup) {
  const browser = await chromium.launch(LAUNCH);
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (QUALITY) await page.addInitScript(q => { try { localStorage.setItem('aqua_quality', q); } catch (e) { /* */ } }, QUALITY);
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game.notify = () => {}; });
  await page.waitForTimeout(600);
  if (arg('dpr', null)) await page.evaluate(d => { Viewport.MAX_DPR = Number(d); }, arg('dpr', null));
  try { await setup(page); } catch (e) { await browser.close(); throw e; } // e.g. a scene this build doesn't have
  await page.evaluate(() => UIManager.p5CloseModal?.(true));
  if (arg('patch', null)) await page.evaluate(arg('patch', null)); // experiments: switch parts of a scene off
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(arg('throttle', 4)) });
  await cdp.send('Performance.enable');
  await page.waitForTimeout(Number(arg('warm', 1500))); // warm caches under throttling (--warm ms)
  if (PROFILE === name) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const frames = await page.evaluate(secs => new Promise(res => {
    const out = []; let last = performance.now(); const end = last + secs * 1000;
    const tick = t => { out.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else res(out); };
    requestAnimationFrame(tick);
  }), SECS);
  const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  if (PROFILE === name) {
    const { profile } = await cdp.send('Profiler.stop');
    const file = path.join(process.env.TMPDIR || '/tmp', `aqua_${name}.cpuprofile`);
    fs.writeFileSync(file, JSON.stringify(profile));
    summarizeProfile(profile);
    console.log('  profile →', file);
  }
  const shot = arg('shots', null);
  if (shot) await page.screenshot({ path: path.join(shot, `perf_${name}.png`) });
  const info = await page.evaluate(() => ({ dpr: Game.canvas.dpr, w: Game.canvas.width, h: Game.canvas.height, q: (typeof Quality !== 'undefined' && Quality.level) || '-' }));
  await browser.close();
  const f = frames.slice(1).sort((a, b) => a - b), n = f.length, el = SECS;
  const d = k => (m1[k] - m0[k]) * 1000;
  return {
    name, frames: n, fps: (n / el).toFixed(1), avg: (f.reduce((s, x) => s + x, 0) / n).toFixed(1), p50: f[Math.floor(n * 0.5)].toFixed(1), p95: f[Math.floor(n * 0.95)].toFixed(1),
    jank: Math.round(100 * f.filter(x => x > 34).length / n) + '%',
    busy: Math.round(d('TaskDuration') / (el * 10)) + '%', script: Math.round(d('ScriptDuration') / el) + 'ms/s', layout: Math.round(d('LayoutDuration') / el) + 'ms/s', style: Math.round(d('RecalcStyleDuration') / el) + 'ms/s',
    dpr: info.dpr, canvas: `${info.w}x${info.h}`, q: info.q, errors: errors.length,
  };
}

function summarizeProfile(p) {
  const self = new Map(), byId = new Map(p.nodes.map(n => [n.id, n]));
  const dt = p.timeDeltas; const counts = new Map();
  p.samples.forEach((id, i) => counts.set(id, (counts.get(id) || 0) + (dt[i] || 0)));
  for (const [id, t] of counts) { const n = byId.get(id); const cf = n.callFrame; const k = `${cf.functionName || '(anon)'} ${path.basename(cf.url || '')}:${cf.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + t); }
  const tot = [...self.values()].reduce((a, b) => a + b, 0);
  console.log('  top self time:');
  [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, t]) => console.log(`    ${(100 * t / tot).toFixed(1).padStart(5)}%  ${k}`));
}

(async () => {
  const rows = [];
  for (const [name, setup] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.split(',').includes(name)) continue;
    try { rows.push(await measure(name, setup)); } catch (e) { console.error(name, e.message); }
    const r = rows[rows.length - 1]; if (r && r.name === name) console.log(JSON.stringify(r));
  }
  console.log('\nscene     fps   avg   p50   p95  jank  busy   script   layout   style   dpr canvas      q');
  for (const r of rows) console.log(`${r.name.padEnd(8)} ${r.fps.padStart(5)} ${r.avg.padStart(5)} ${r.p50.padStart(5)} ${r.p95.padStart(5)} ${r.jank.padStart(5)} ${r.busy.padStart(5)} ${r.script.padStart(8)} ${r.layout.padStart(8)} ${r.style.padStart(7)}  ${r.dpr}  ${r.canvas.padEnd(10)} ${r.q}`);
})();
