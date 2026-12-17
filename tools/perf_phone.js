// AquaWorld — phone frame-time benchmark (phase 9C).
// iPhone 13 profile + CDP CPU throttling ×4. Sets up each heavy scene, then records requestAnimationFrame
// intervals and main-thread time (CDP Performance metrics) for a few seconds.
// Usage: node tools/perf_phone.js [--quality 高|中|低] [--secs 5] [--profile scene] [--only scene,scene] [--root dir] [--ops] [--json out]
// V5-I: harbor / harbor_market scenes (the five neighbours).
// V4-I: scenes for every voyage route (troll_atoll / troll_trench / troll_aurora, boat maxed) and the public aquarium
// hall (expo). --ops counts 2D-canvas calls per frame instead of timing (deterministic, so it still means something
// on a busy machine): draw calls (fill / stroke / fillRect / drawImage / text), gradients created, save/restore,
// and canvas pixels cleared/filled by full-size fillRect / drawImage. --json writes the rows.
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
const OPS = argv.includes('--ops');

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
  async tank_keepall(page) { // V6-T: a full home tank of the newly keepable species (bottom dwellers, patrol fish, long eels)
    await SCENES.tank(page);
    await page.evaluate(() => {
      const gs = Game.state, types = [26, 26, 47, 47, 48, 29, 35, 33, 50, 56, 23, 69, 49, 14, 25, 63, 67, 70, 71, 72, 73, 75, 77, 78, 1, 4, 8, 10];
      gs.tankFish = [];
      types.forEach((t, i) => { Game._addTankQuiet(t); const f = gs.tankFish[gs.tankFish.length - 1]; f.age = 2000 + i * 300; f.mood = 85; f.hunger = 20; });
    });
    await page.waitForTimeout(600);
  },
  async bigtank(page) { // V6-T: the 开放海域缸 screen (its own canvas over the tank) with a full Lv3 tank
    const ok = await page.evaluate(() => {
      if (typeof Keep === 'undefined') return false;
      const gs = Game.state; Game.switchScene('tank'); Clock.hold('bench');
      const k = Keep.ensure(gs); k.tanks.ocean.built = true; k.tanks.ocean.lvl = 3;
      for (const t of [21, 52, 53, 54, 30, 55, 64, 68]) { const f = new Fish(t, 'big'); f.age = 5000; Keep._prep(f, 'big'); k.tanks.ocean.fish.push(f); }
      Keep.openView('ocean'); return true;
    });
    if (!ok) throw new Error('no big tank in this build');
    await page.waitForTimeout(600);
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
  // V4-I: every voyage route (V4-A), the boat maxed out (sonar shadows, night lights), a run under way
  ...Object.fromEntries(['atoll', 'trench', 'aurora'].map(rid => ['troll_' + rid, async page => {
    const ok = await page.evaluate(rid => {
      if (typeof Voyage === 'undefined' || !Voyage.get(rid)) return false;
      const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'offshore'; gs.stamina = 100; gs.coins = 99999;
      const b = Boat.ensure(gs); b.lv = { sonar: 3, cold: 4, tank: 3, light: 3 }; b.unlocked = VOYAGE_ROUTES.map(r => r.id); b.route = rid;
      gs.clock.minute = rid === 'aurora' ? 1230 : 1000; Clock.hold('bench');
      Game.switchScene('fishing');
      return true;
    }, rid);
    if (!ok) throw new Error('no voyage routes in this build');
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const T = Game.fishing._troll; T.startRun(); Clock.hold('bench'); T.nextShadow = 2;
      window.__keepTroll = setInterval(() => { T.fuel = 1; }, 200);
    });
  }])),
  async expo(page) { // V4-B: the public aquarium hall, 4 halls with fish, visitors walking
    const ok = await page.evaluate(() => {
      if (typeof Expo === 'undefined' || typeof ExpoView === 'undefined') return false;
      const gs = Game.state; gs.tankFish = [];
      [1, 2, 4, 5, 6, 8, 9, 13, 16, 18, 25, 26, 27, 29, 35, 40, 41, 43, 44, 57].forEach((t, i) => { Game._addTankQuiet(t); const f = gs.tankFish[gs.tankFish.length - 1]; f.age = 3000 + i * 200; f.mood = 85; f.hunger = 20; });
      gs.tank.stars = 5; gs.coins = 1e6; gs.clock.minute = 720; Clock.hold('bench');
      const e = Expo.ensure(gs); e.open = true; e.openDay = 1; e.rep = 80;
      while (e.halls.length < EXPO.MAX_HALLS) e.halls.push(Expo._newHall(e.halls.length));
      e.halls.forEach(h => { h.set = 3; }); e.up.shop = 3; e.up.cafe = 3;
      Expo.autoArrange(gs, {});
      Game.switchScene('tank'); ExpoView.open('halls');
      return true;
    });
    if (!ok) throw new Error('no public aquarium in this build');
    await page.waitForTimeout(1500);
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
  // V5-I: 猫邻港湾 — the five neighbours out and about (10:30 on a weekday: whistling, painting, delivering, reading,
  // playing), and the same at night with the lamps lit (most are home / asleep then, so the day is the heavy case)
  async harbor(page) {
    const ok = await page.evaluate(() => {
      if (typeof Harbor === 'undefined' || typeof HarborScene === 'undefined') return false;
      Harbor.debug.unlock(); const gs = Game.state; gs.clock.day = 3; gs.clock.minute = 630;
      gs.clock.wx = { today: 'sunny', changeAt: null, changeTo: null, tomorrow: 'sunny' }; Clock.hold('bench');
      for (const id of HARBOR_IDS) Harbor.c(id).met = true;
      Game.switchScene('harbor');
      return true;
    });
    if (!ok) throw new Error('no harbor in this build');
    await page.waitForTimeout(800);
  },
  async harbor_market(page) {
    const ok = await page.evaluate(() => {
      if (typeof Harbor === 'undefined' || typeof HarborScene === 'undefined') return false;
      Harbor.debug.unlock(); const gs = Game.state; gs.clock.day = 6; gs.clock.minute = 600; // 周六 10:00, all five at their stalls
      gs.clock.wx = { today: 'sunny', changeAt: null, changeTo: null, tomorrow: 'sunny' }; Clock.hold('bench');
      for (const id of HARBOR_IDS) Harbor.c(id).met = true;
      Game.switchScene('harbor');
      return true;
    });
    if (!ok) throw new Error('no harbor in this build');
    await page.waitForTimeout(800);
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
  if (OPS) await page.addInitScript(() => { // V4-I: count 2D calls (window.__ops), reset by the measurement
    const P = CanvasRenderingContext2D.prototype, c = window.__ops = {};
    const kinds = { fill: 'draw', stroke: 'draw', fillRect: 'draw', strokeRect: 'draw', drawImage: 'img', fillText: 'text', strokeText: 'text', createLinearGradient: 'grad', createRadialGradient: 'grad', createPattern: 'grad', save: 'save', getImageData: 'read', putImageData: 'read', measureText: 'measure' };
    for (const [m, k] of Object.entries(kinds)) { const o = P[m]; if (typeof o !== 'function') continue; P[m] = function () { c[k] = (c[k] || 0) + 1; if ((m === 'fillRect' || m === 'drawImage') && this.canvas && this.canvas.width * this.canvas.height > 2e5) { const w = m === 'fillRect' ? arguments[2] : (arguments.length >= 5 ? arguments[arguments.length - 2] : (arguments[0].width || 0)); if (w >= (this.canvas.logicalW || this.canvas.width) * 0.9) c.full = (c.full || 0) + 1; } return o.apply(this, arguments); }; }
    const fset = Object.getOwnPropertyDescriptor(P, 'filter'); if (fset && fset.set) Object.defineProperty(P, 'filter', { configurable: true, get: fset.get, set(v) { if (v && v !== 'none') c.filter = (c.filter || 0) + 1; fset.set.call(this, v); } });
    const sb = Object.getOwnPropertyDescriptor(P, 'shadowBlur'); if (sb && sb.set) Object.defineProperty(P, 'shadowBlur', { configurable: true, get: sb.get, set(v) { if (v > 0) c.shadow = (c.shadow || 0) + 1; sb.set.call(this, v); } });
  });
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
  if (OPS) await page.evaluate(() => { for (const k of Object.keys(window.__ops)) delete window.__ops[k]; });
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
  const info = await page.evaluate(() => ({ dpr: Game.canvas.dpr, w: Game.canvas.width, h: Game.canvas.height, q: (typeof Quality !== 'undefined' && Quality.level) || '-', ops: window.__ops ? { ...window.__ops } : null }));
  await browser.close();
  const f = frames.slice(1).sort((a, b) => a - b), n = f.length, el = SECS;
  const d = k => (m1[k] - m0[k]) * 1000;
  return {
    name, frames: n, fps: (n / el).toFixed(1), avg: (f.reduce((s, x) => s + x, 0) / n).toFixed(1), p50: f[Math.floor(n * 0.5)].toFixed(1), p95: f[Math.floor(n * 0.95)].toFixed(1),
    jank: Math.round(100 * f.filter(x => x > 34).length / n) + '%',
    busy: Math.round(d('TaskDuration') / (el * 10)) + '%', script: Math.round(d('ScriptDuration') / el) + 'ms/s', layout: Math.round(d('LayoutDuration') / el) + 'ms/s', style: Math.round(d('RecalcStyleDuration') / el) + 'ms/s',
    dpr: info.dpr, canvas: `${info.w}x${info.h}`, q: info.q, errors: errors.length,
    ops: info.ops ? Object.fromEntries(Object.entries(info.ops).map(([k, v]) => [k, Math.round(v / Math.max(1, n) * 10) / 10])) : null, // per frame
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
  if (OPS) { // V4-I
    console.log('\nper frame  draw   img  text  grad  save  full  filter shadow');
    for (const r of rows) { const o = r.ops || {}; console.log(`${r.name.padEnd(12)} ${['draw', 'img', 'text', 'grad', 'save', 'full', 'filter', 'shadow'].map(k => String(o[k] || 0).padStart(5)).join(' ')}`); }
  }
  if (arg('json', null)) fs.writeFileSync(arg('json', null), JSON.stringify(rows, null, 1));
})();
