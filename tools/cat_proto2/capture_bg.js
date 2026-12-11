// Captures real game backgrounds with the current cat hidden, and records where/how big the
// cat would have been drawn (in screenshot pixels).  Usage:
//   node tools/cat_proto2/capture_bg.js [outDir] [--live dirA,b,c]
// Without --live: writes bg_<scene>.jpg + placements.js (window.CAT_PLACEMENTS) into outDir
// (default tools/cat_proto2/bg).  With --live <dir>: instead swaps the game's Cat.draw for the
// prototype cat (cats2.js, direction a1|a2|a3) and screenshots the real game in motion.
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const args = process.argv.slice(2);
const liveIdx = args.indexOf('--live');
const live = liveIdx >= 0 ? args[liveIdx + 1].split(',') : null;
const OUT = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : path.join(__dirname, 'bg'));
fs.mkdirSync(OUT, { recursive: true });

const PATCH = () => {
  const orig = Cat.draw;
  window.__catCalls = [];
  Cat.draw = function (ctx, x, y, opts = {}) {
    const cv = ctx.canvas;
    if (cv && cv === Game.canvas) {
      const m = ctx.getTransform();
      const r = cv.getBoundingClientRect(), k = r.width / cv.width;
      // local origin (ground point, or body centre for swim) in CSS px, scale = CSS px per cat unit
      const px = (m.a * x + m.c * y + m.e) * k + r.left, py = (m.b * x + m.d * y + m.f) * k + r.top;
      const sc = Math.hypot(m.a, m.b) * k * (opts.scale || 1);
      window.__catCalls.push({ x: px, y: py, s: sc, pose: opts.pose, mood: opts.mood, facing: opts.facing, tension: opts.tension,
        grip: opts.grip ? { x: (m.a * opts.grip.x + m.c * opts.grip.y + m.e) * k + r.left, y: (m.b * opts.grip.x + m.d * opts.grip.y + m.f) * k + r.top } : null,
        pitch: opts.pitch, surface: opts.surface, light: opts.light });
      if (window.__catCalls.length > 40) window.__catCalls.shift();
    }
    if (window.__altCat) {
      ctx.save();
      try { window.__altCat(ctx, x, y, opts); } finally { ctx.restore(); }
      return;
    }
    if (window.__hideCat && cv === Game.canvas) return;
    return orig.call(this, ctx, x, y, opts);
  };
};

async function boot(b) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { Game.newGame(1); Story.skip?.(); UIManager.p5CloseModal?.(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await p.waitForTimeout(900);
  await p.evaluate(() => UIManager.p5CloseModal?.(true));
  await p.evaluate(PATCH);
  if (live) {
    for (const f of ['core.js', 'a1.js', 'a2.js', 'a3.js']) await p.addScriptTag({ path: path.join(__dirname, f) });
  }
  return p;
}

const SCENES = [
  { id: 'home', go: async p => { await p.evaluate(() => { window.getCurrentTimeOfDay = () => 'noon'; Game.switchScene('home'); }); await p.waitForTimeout(1500);
      await p.evaluate(() => { const h = Game.home || Game.scenes?.home; const c = h && h.cat; if (c) { c.state = 'idle'; c.x = 40; c.facing = 1; } }); await p.waitForTimeout(400); } },
  { id: 'fish', go: async p => { await p.evaluate(() => { window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny';
      Game.state.unlockedZones = FISHING_ZONES.map(z => z.id); Game.state.currentZone = 'river'; Game.switchScene('fishing'); Game.state.stamina = 100; }); await p.waitForTimeout(1500); } },
  { id: 'dive', go: async p => { await p.evaluate(() => { Game.state.unlockedZones = ['river', 'coastal', 'ocean']; Game.state.inventory.dive_basic = 1; Game.state.currentZone = 'coastal';
      Game.switchScene('dive'); }); await p.waitForTimeout(1800);
      await p.evaluate(() => { const d = Game.dive; if (d && d.cat) { d.cat.y = Math.max(d.cat.y, 220); d.cat.vx = d.cat.vy = 0; d.charged = true; } });
      await p.waitForTimeout(1500); } },
];

(async () => {
  const b = await chromium.launch();
  const p = await boot(b);
  const places = {}; let fightShots = false;
  for (const S of SCENES) {
    await S.go(p);
    const sc = await p.evaluate(() => Game.scene);
    if (live) {
      for (const dir of live) {
        await p.evaluate(d => { window.__altCat = (ctx, x, y, o) => Cats2.gameDraw(d, ctx, x, y, o); }, dir);
        await p.waitForTimeout(700);
        await p.screenshot({ path: path.join(OUT, `${dir}_ingame_${S.id}.png`) });
        if (S.id === 'fish' && dir === live[live.length - 1]) fightShots = true;
      }
      if (S.id === 'fish') { // a real cast → bite → fight, then one frame per direction
        const st = () => p.evaluate(() => Game.fishing.state);
        const pt = await p.evaluate(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.6 }; });
        await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
        let s0 = ''; const t0 = Date.now();
        while (Date.now() - t0 < 45000) { s0 = await st(); if (s0 === 'bite') break; await p.waitForTimeout(30); }
        if (s0 === 'bite') {
          await p.mouse.down(); await p.waitForTimeout(500);
          for (const dir of live) {
            await p.evaluate(d => { window.__altCat = (ctx, x, y, o) => Cats2.gameDraw(d, ctx, x, y, o); }, dir);
            await p.waitForTimeout(250);
            await p.screenshot({ path: path.join(OUT, `${dir}_ingame_fishfight.png`) });
          }
          await p.mouse.up();
        } else console.log('no bite', s0);
      }
      await p.evaluate(() => { window.__altCat = null; });
      console.log('live', S.id, sc);
      continue;
    }
    await p.evaluate(() => { window.__hideCat = true; window.__catCalls = []; });
    await p.waitForTimeout(400);
    const calls = await p.evaluate(() => window.__catCalls.slice(-1)[0] || null);
    await p.screenshot({ path: path.join(OUT, `bg_${S.id}.jpg`), type: 'jpeg', quality: 82 });
    await p.evaluate(() => { window.__hideCat = false; });
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, `orig_${S.id}.jpg`), type: 'jpeg', quality: 70 });
    places[S.id] = { scene: sc, cat: calls, vw: 390, vh: 844, dpr: 2 };
    console.log(S.id, sc, JSON.stringify(calls));
  }
  if (!live) fs.writeFileSync(path.join(OUT, 'placements.js'), 'window.CAT_PLACEMENTS = ' + JSON.stringify(places, null, 1) + ';\n');
  await b.close();
})();
