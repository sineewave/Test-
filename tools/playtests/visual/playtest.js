// V5-V playtest: the visual pass. Checks the shared time-of-day palette (every hour × weather, smooth, sane), season
// particles per season (present, capped, batched), 画质 低 switching the heavy effects off, the lantern lighting the
// room at night, the phone dock margin for 团子's tail + lantern, true profile hats, the shipyard caption clear of the
// mast flag, the scene transition, palette steps re-lighting the fishing scene without re-seeding it — and no page errors.
// Usage: node tools/playtests/visual/playtest.js [desktop|phone|both]     Screenshots: .smoke/playtests/visual/
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.VISUAL_SHOTS || path.join(ROOT, '.smoke/playtests/visual')) + '/';
fs.mkdirSync(OUT, { recursive: true });
const MODE = process.argv[2] || 'both';
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, arg) => p.evaluate(fn, arg);

async function boot(b, kind, quality) {
  const phone = kind === 'phone';
  const ctx = await b.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) p.errs.push('console: ' + m.text()); });
  if (quality) await p.addInitScript(q => { try { localStorage.setItem('aqua_quality', q); } catch (e) { /* */ } }, quality);
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => {
    localStorage.removeItem('aquaworld_saves');
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua');
    Game.notify = () => {}; Game.state.story.ch2 = Game.state.story.ch2 || { stage: 'done', day: 1 };
    Clock.hold('visual-test');
  });
  await W(p, 300);
  return p;
}
/** Set day / minute / weather and switch scene. */
const at = (p, o) => E(p, o => {
  const c = Game.state.clock; if (o.day) c.day = o.day; if (o.minute != null) c.minute = o.minute;
  if (o.wx) c.wx = { today: o.wx, changeAt: null, changeTo: null, tomorrow: o.wx };
  if (o.zone) { Game.state.unlockedZones = FISHING_ZONES.map(z => z.id); Game.state.currentZone = o.zone; }
  if (o.scene) Game.switchScene(o.scene);
  UIManager.p5CloseModal(true); document.querySelectorAll('.notification').forEach(n => n.remove());
}, o);

async function palettes(p) {
  const r = await E(p, () => {
    const out = { bad: [], maxJump: 0, phases: new Set(), wx: ['sunny', 'cloudy', 'rainy', 'storm', 'fog', 'night'] };
    const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    let prev = null;
    for (let m = 300; m <= 1600; m += 5) {
      for (const wx of out.wx) {
        const P = Atmos.palette(m, wx);
        const cols = [P.sky.top, P.sky.mid, P.sky.hor, P.sea, P.amb, P.rim];
        if (cols.some(c => !Array.isArray(c) || c.length !== 3 || c.some(v => !Number.isFinite(v) || v < -0.5 || v > 255.5))) out.bad.push(`${m}/${wx} colour`);
        for (const k of ['sun', 'lamp', 'light', 'night', 'warm', 'rimA']) if (!(P[k] >= 0 && P[k] <= 1.0001)) out.bad.push(`${m}/${wx} ${k}=${P[k]}`);
        if (!['dawn', 'day', 'golden', 'dusk', 'night'].includes(P.phase)) out.bad.push(`${m} phase ${P.phase}`);
      }
      const P = Atmos.palette(m, 'sunny'); out.phases.add(P.phase);
      if (prev) for (const k of ['top', 'mid', 'hor']) for (let i = 0; i < 3; i++) out.maxJump = Math.max(out.maxJump, Math.abs(P.sky[k][i] - prev.sky[k][i]));
      prev = P;
    }
    const dawn = Atmos.palette(400, 'sunny'), day = Atmos.palette(720, 'sunny'), gold = Atmos.palette(1050, 'sunny'), dusk = Atmos.palette(1130, 'sunny'), night = Atmos.palette(1320, 'sunny');
    const storm = Atmos.palette(720, 'storm');
    return {
      bad: out.bad.slice(0, 5), nBad: out.bad.length, maxJump: Math.round(out.maxJump), phases: [...out.phases].join(','),
      dawnPink: dawn.sky.hor[0] > dawn.sky.hor[2] + 40 && dawn.sky.mid[0] > dawn.sky.mid[2], dayBlue: day.sky.top[2] > day.sky.top[0] + 60 && day.lamp === 0,
      goldWarm: gold.warm > 0.5 && gold.rim[0] > gold.rim[2] + 80, duskPurple: dusk.sky.top[2] > dusk.sky.top[1] && dusk.sky.hor[0] > dusk.sky.hor[2],
      nightDeep: lum(night.sky.top) < 40 && night.sky.top[2] > night.sky.top[0] && night.lamp === 1, stormGrey: storm.light < day.light && storm.lamp > 0.2,
      plateau: Atmos.bucket(600) === Atmos.bucket(900), moving: Atmos.bucket(1050) !== Atmos.bucket(1080),
      sky: Object.keys(Atmos.skyTod(720)).join(','),
    };
  });
  ok(r.nBad === 0, `palette: every 5 min × 6 weathers gives finite colours in 0..255 and 0..1 levels (${r.nBad} bad ${r.bad.join(' ')})`);
  ok(r.maxJump <= 25, `palette: smooth — biggest sky step between 5-minute samples is ${r.maxJump}/255`);
  ok(r.phases === 'night,dawn,day,golden,dusk', `palette: phases in order (${r.phases})`);
  ok(r.dawnPink && r.dayBlue && r.goldWarm && r.duskPurple && r.nightDeep, `palette: dawn pink-gold ${r.dawnPink}, day blue ${r.dayBlue}, golden warm ${r.goldWarm}, dusk purple-orange ${r.duskPurple}, night deep blue + lamps ${r.nightDeep}`);
  ok(r.stormGrey, 'palette: storms darken and switch the lamps on');
  ok(r.plateau && r.moving, 'palette: cache bucket stays put on the day plateau and steps through golden hour');
}

const SEASON = { spring: { day: 5, kind: 'petal' }, summer: { day: 33, kind: 'firefly', minute: 1300 }, autumn: { day: 61, kind: 'leaf' }, winter: { day: 89, kind: 'snow' } };
async function seasons(p, tag) {
  const counts = {};
  for (const [se, o] of Object.entries(SEASON)) {
    await at(p, { day: o.day, minute: o.minute || 720, wx: 'cloudy', zone: 'river', scene: 'fishing' });
    await W(p, 700);
    const r = await E(p, () => { const fx = Game.fishing.env._sfx; return fx ? { kind: fx.kind, n: fx.p.length, cap: fx.cap, se: getCurrentSeason(), shore: !!Game.fishing.env._lights.length } : null; });
    counts[se] = r && r.n;
    ok(r && r.kind === o.kind && r.n > 0 && r.n <= r.cap, `${tag}: fishing in ${se} drifts ${o.kind} (${JSON.stringify(r)})`);
    if (se === 'spring' || se === 'winter') await p.screenshot({ path: OUT + `${tag}_fishing_${se}.png` });
    await at(p, { scene: 'home' }); await W(p, 500);
    const h = await E(p, () => { const fx = Game.home._winFx; return fx ? { kind: fx.kind, n: fx.p.length, cap: fx.cap, frost: !!Game.home._frost } : null; });
    ok(h && h.kind === o.kind && h.n > 0 && h.n <= h.cap && (se !== 'winter' || h.frost), `${tag}: the home window shows ${o.kind}${se === 'winter' ? ' + frost' : ''} (${JSON.stringify(h)})`);
    await at(p, { scene: 'city' }); await W(p, 600);
    const t = await E(p, () => { const T = V5Visual.town; return T.fx ? { kind: T.fx.kind, n: T.fx.p.length, cap: T.fx.cap, raf: !!T.raf } : null; });
    ok(t && t.kind === o.kind && t.n > 0 && t.n <= t.cap, `${tag}: the town drifts ${o.kind} (${JSON.stringify(t)})`);
    if (se === 'autumn') await p.screenshot({ path: OUT + `${tag}_town_autumn.png` });
  }
  // batching: a full frame of snow is one fill call
  const calls = await E(p, () => { const fx = new SeasonFX(100); fx.update(0.016, 'snow', { x: 0, y: 0, w: 300, h: 300 }, { heavy: true }); const c = document.createElement('canvas').getContext('2d'); let n = 0; const of = c.fill.bind(c); c.fill = (...a) => { n++; return of(...a); }; fx.draw(c); return { n, p: fx.p.length }; });
  ok(calls.n === 1 && calls.p > 10, `${tag}: ${calls.p} snowflakes draw in ${calls.n} fill call`);
  // the town loop stops when the town is hidden
  await at(p, { scene: 'aqua' }); await W(p, 300);
  ok(await E(p, () => !V5Visual.town.raf), `${tag}: the town particle loop stops off-screen`);
  return counts;
}

async function quality(b, kind) {
  const p = await boot(b, kind, '低');
  const r = await E(p, () => ({ level: Quality.level, heavy: Atmos.fx.heavy, on: Atmos.fx.on, cap: Atmos.fx.cap(60) }));
  ok(r.level === '低' && !r.heavy && !r.on && r.cap < 25, `${kind}: 画质 低 turns heavy effects off (${JSON.stringify(r)})`);
  await at(p, { day: 89, minute: 720, wx: 'rainy', zone: 'river', scene: 'fishing' }); await W(p, 700);
  const n = await E(p, () => Game.fishing.env._sfx.p.length);
  await at(p, { day: 33, minute: 760, wx: 'sunny', zone: 'river', scene: 'fishing' }); await W(p, 400);
  const shimmer = await E(p, () => Atmos.seasonKinds('fishing'));
  ok(!shimmer.includes('shimmer'), `${kind}: 低 has no heat shimmer (${shimmer})`);
  await at(p, { scene: 'home' }); await W(p, 300);
  const wipe = await E(p, () => { const el = document.getElementById('v5v-wipe'); return el ? { lite: el.classList.contains('lite'), go: el.classList.contains('go') } : null; });
  ok(wipe && wipe.lite, `${kind}: 低 uses the plain fade transition (${JSON.stringify(wipe)})`);
  const blur = await E(p, () => getComputedStyle(document.querySelector('.scene-tabs, #hud-resources, .hud-item') || document.body).backdropFilter);
  ok(!blur || blur === 'none', `${kind}: no backdrop blur at 低 (${blur})`);
  ok(!p.errs.length, `${kind} 低: no page errors (${p.errs.slice(0, 3).join(' | ')})`);
  await p.context().close();
  return n;
}

async function lantern(p, tag) {
  await at(p, { day: 3, minute: 1320, wx: 'sunny', scene: 'home' });
  await E(p, () => { const c = Game.home.cat; c.state = 'idle'; c.x = 640; c.tx = 640; c.until = 99; c.poseT = 0; });
  await W(p, 800);
  const r = await E(p, () => {
    const H = Game.home, L = H._lantern, cv = Game.canvas, G = H._geo(), d = cv.dpr || 1, x = cv.getContext('2d');
    if (!L) return null;
    const px = (G.ox + L.x * G.s) * d, py = (G.floorY + L.y * G.s) * d;
    const lum = (sx, sy) => { const im = x.getImageData(Math.round(sx) - 6, Math.round(sy) - 6, 12, 12).data; let s = 0; for (let i = 0; i < im.length; i += 4) s += 0.299 * im[i] + 0.587 * im[i + 1] + 0.114 * im[i + 2]; return s / (im.length / 4); };
    const near = lum(px + 70 * G.s * d, py - 30 * G.s * d), far = lum(px + 330 * G.s * d, py - 30 * G.s * d); // wall beside 团子 vs the wall well away
    return { a: +L.a.toFixed(2), near: Math.round(near), far: Math.round(far), lit: !!(Cat.lastLantern && Cat.lastLantern.lit) };
  });
  ok(r && r.lit && r.a > 0.5, `${tag}: at 22:00 团子's lantern feeds the room light map (${JSON.stringify(r)})`);
  ok(r && r.near > r.far * 1.25, `${tag}: the wall next to the lantern is clearly brighter than the wall away from it (${r && r.near} vs ${r && r.far})`);
  await p.screenshot({ path: OUT + `${tag}_home_night_lantern.png` });
  await at(p, { minute: 720 }); await W(p, 300);
  ok(await E(p, () => !Game.home._lantern), `${tag}: no lantern pool by day`);
}

async function dock(p, tag, phone) {
  await at(p, { day: 3, minute: 1320, wx: 'sunny', zone: 'river', scene: 'fishing' }); await W(p, 700);
  const r = await E(p, () => { const G = Game.fishing._geo(), L = Cat.lastLantern; return { lx: L && Math.round(L.x), lr: L && Math.round(L.r), dock: G.dockW, cat: Math.round(G.catSpot.x), range: Math.round(G.castMax - G.castMin), tip: Math.round(Game.fishing._rodTip(G).x) }; });
  ok(r.lx != null && r.lx - 12 >= (phone ? 18 : 30), `${tag}: the lantern clears the left edge (glass at x=${r.lx}, dock ${r.dock}px)`);
  ok(r.range > 150 && r.tip > r.cat, `${tag}: cast range still ${r.range}px, rod tip ahead of 团子 (${r.tip} > ${r.cat})`);
  await p.screenshot({ path: OUT + `${tag}_dock.png` });
}

async function hats(p, tag) {
  const r = await E(p, () => {
    const ids = Object.keys(CatWear.hat), seen = {};
    const orig = {}; for (const id of Object.keys(CatWear.sideHat)) { orig[id] = CatWear.sideHat[id]; CatWear.sideHat[id] = function (g, A) { seen[id] = (seen[id] || 0) + 1; return orig[id].call(this, g, A); }; }
    const c = document.createElement('canvas'); c.width = 400; c.height = 400; const x = c.getContext('2d');
    for (const id of ids) Cat.draw(x, 200, 380, { pose: 'walk', t: 0.3 + ids.indexOf(id) * 0.01, scale: 3.1, facing: 1, outfit: { hat: { id } }, lantern: false });
    for (const id of Object.keys(orig)) CatWear.sideHat[id] = orig[id];
    const own = ids.filter(id => CatWear.sideHat[id] && !['matsuri', 'bandana'].includes(id)).length;
    return { ids, missing: ids.filter(id => !CatWear.sideHat[id]), used: ids.filter(id => seen[id]), own };
  });
  ok(!r.missing.length, `${tag}: every hat has a profile version (${r.ids.length} hats, missing ${r.missing.join(',') || 'none'})`);
  ok(r.own >= 8, `${tag}: ${r.own} hats have their own profile drawing (matsuri / bandana wrap round already)`);
  ok(r.used.length === r.ids.length, `${tag}: the walking cat draws the profile hat (${r.used.length}/${r.ids.length})`);
}

async function shipyard(p, tag) {
  await E(p, () => { const gs = Game.state; gs.unlockedZones.push('ocean'); gs.story.ch3 = { stage: 'done' }; gs.story.ch4 = { stage: 'done' }; Trolling.checkUnlock(gs, true); gs.coins = 100000; UIManager.p5CloseModal(true); Game.switchScene('city'); VoyageUI.open('dock'); });
  await W(p, 800);
  const r = await E(p, () => {
    const cap = document.querySelector('.v4a-pv-cap').getBoundingClientRect(), cv = document.querySelector('.v4a-pv-c').getBoundingClientRect(), nb = document.querySelector('.v4a-pv-night').getBoundingClientRect(), f = BoatArt.lastFlag;
    const fr = f && { l: cv.left + f.x, t: cv.top + f.y, r: cv.left + f.x + f.w, b: cv.top + f.y + f.h };
    const hit = (a, b) => a && b && a.l < b.right && a.r > b.left && a.t < b.bottom && a.b > b.top;
    return { flag: fr && Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, Math.round(v)])), capHit: hit(fr, cap), nightHit: hit(fr, nb), capTop: Math.round(cap.top), cvBottom: Math.round(cv.bottom) };
  });
  ok(r.flag && !r.capHit && !r.nightHit, `${tag}: shipyard caption and night toggle stay off the mast flag (${JSON.stringify(r)})`);
  await p.screenshot({ path: OUT + `${tag}_shipyard.png` });
  await E(p, () => VoyageUI.close());
}

async function relight(p, tag) {
  await at(p, { day: 3, minute: 1040, wx: 'sunny', zone: 'river', scene: 'fishing' }); await W(p, 500);
  const a = await E(p, () => { const e = Game.fishing.env; window.__clouds = e.clouds; window.__plants = e.plants; return { key: e.key, top: e.skyTop.map(Math.round) }; });
  await at(p, { minute: 1110 }); await W(p, 400);
  const b = await E(p, () => { const e = Game.fishing.env; return { key: e.key, top: e.skyTop.map(Math.round), same: e.clouds === window.__clouds && e.plants === window.__plants }; });
  ok(a.key !== b.key && b.same && a.top.join() !== b.top.join(), `${tag}: a palette step re-lights the fishing sky without re-seeding clouds / plants (${a.top} → ${b.top})`);
  await at(p, { zone: 'ocean', minute: 1080, scene: 'fishing' }); await W(p, 300);
  ok(await E(p, () => Game.fishing.env._lights.some(l => l[2] === 2)), `${tag}: the far lighthouse is a practical light`);
}

async function transition(p, tag) {
  await at(p, { scene: 'home' }); await W(p, 600);
  const t0 = Date.now();
  const r = await E(p, () => { Game.switchScene('tank'); const el = document.getElementById('v5v-wipe'); return { scene: Game.scene, go: !!(el && el.classList.contains('go')), pe: el && getComputedStyle(el).pointerEvents }; });
  ok(r.scene === 'tank' && r.go && r.pe === 'none' && Date.now() - t0 < 200, `${tag}: switching scenes plays the bubble transition without blocking (${JSON.stringify(r)})`);
  await W(p, 700);
  ok(await E(p, () => !document.getElementById('v5v-wipe').classList.contains('go')), `${tag}: the transition clears itself`);
}

async function weather(p, tag) {
  await at(p, { day: 40, minute: 1000, wx: 'storm', zone: 'coastal', scene: 'fishing' });
  await E(p, () => { Game.fishing.env._nextBolt = 0.05; window.__thunder = 0; const o = AudioManager.sfxThunder; AudioManager.sfxThunder = function (d) { window.__thunder = d; return o.call(this, d); }; });
  await W(p, 600);
  const r = await E(p, () => ({ bolts: Game.fishing.env.bolts || 0, thunder: window.__thunder, rain: Game.fishing.env.rain.length }));
  ok(r.bolts >= 1 && r.thunder > 0.3 && r.rain > 0, `${tag}: storm lightning flashes, then a delayed rumble (${JSON.stringify(r)})`);
  await p.screenshot({ path: OUT + `${tag}_storm.png` });
  await at(p, { day: 89, minute: 720, wx: 'rainy', zone: 'river', scene: 'fishing' }); await W(p, 400);
  ok(await E(p, () => Game.fishing.env.rain.length === 0 && Game.fishing.env._sfx.kind === 'snow'), `${tag}: winter rain falls as snow over the water`);
}

(async () => {
  const b = await chromium.launch();
  const kinds = MODE === 'both' ? ['phone', 'desktop'] : [MODE];
  for (const kind of kinds) {
    console.log(`== ${kind} ==`);
    const phone = kind === 'phone';
    const p = await boot(b, kind, '高');
    if (kind === kinds[0]) await palettes(p);
    const hi = await seasons(p, kind);
    await lantern(p, kind);
    await dock(p, kind, phone);
    await hats(p, kind);
    await shipyard(p, kind);
    await relight(p, kind);
    await transition(p, kind);
    await weather(p, kind);
    ok(!p.errs.length, `${kind}: no page errors (${p.errs.slice(0, 3).join(' | ')})`);
    await p.context().close();
    const lo = await quality(b, kind);
    ok(lo < hi.winter, `${kind}: 低 draws fewer snowflakes than 高 (${lo} < ${hi.winter})`);
  }
  await b.close();
  console.log(fails ? `\n${fails} FAIL` : '\nALL VISUAL CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
