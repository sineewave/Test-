// V3-A species checks: node tools/test_species_v3.js
// 1. data (Node): FISH_TYPES 1–80, FISH_INFO schema for all 80, zones ⊇ fishing pools + dive lists, fishAvailable gates,
//    V4-C: species 61–80 — voyage-route pools (FISH_INFO.routes), every route has its signature species.
// 2. render (headless Chromium): every species × several colour variants builds and draws without errors / NaN,
//    puffers inflate, and the classic 30 keep a stable per-frame cost.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

// ── 1. data ──
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, module: undefined };
vm.createContext(ctx);
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n;this.__last = true;', ctx, { filename: f });
for (const f of ['js/core/data.js', 'js/core/fishinfo.js', 'js/core/content.js']) {
  try { load(f); } catch (e) { if (f !== 'js/core/content.js') throw e; } // content.js may reference browser globals late; arrays load first
}
const get = n => vm.runInContext(`typeof ${n} === 'undefined' ? undefined : ${n}`, ctx);
const FT = get('FISH_TYPES'), FI = get('FISH_INFO'), KINDS = get('FISH_FIGHT_KINDS'), avail = get('fishAvailable');
const ZONES = get('FISHING_ZONES'), DIVE = get('DIVE_ZONES');
const ids = Object.keys(FT).map(Number).sort((a, b) => a - b);
ok(ids.length === 80 && ids[0] === 1 && ids[79] === 80, `80 species, ids 1..80 (${ids.length})`); // V4-C
const SEASONS = ['spring', 'summer', 'autumn', 'winter'], TIMES = ['morning', 'noon', 'evening', 'night'];
const WEATHER = ['sunny', 'cloudy', 'rainy', 'storm', 'fog', 'night'], GROUPS = ['freshwater', 'coastal', 'reef', 'pelagic', 'deep'];
const ZONE_IDS = ZONES.map(z => z.id);
const shapeKeys = ['round', 'oval', 'flat', 'tall', 'disc', 'betta', 'butterfly', 'koi', 'eel', 'torpedo', 'parrot', 'arowana', 'mola', 'ray', 'slug', 'seahorse'];
let schemaBad = [];
for (const id of ids) {
  const d = FT[id], I = FI[id];
  const typeOk = d.id === id && d.name && ['common', 'uncommon', 'rare', 'legendary'].includes(d.rarity) && d.size && d.size.w > 0 && d.basePrice > 0 && shapeKeys.includes(d.shape) && typeof d.catchable === 'boolean';
  const infoOk = I && GROUPS.includes(I.group) && Array.isArray(I.zones) && I.zones.every(z => ZONE_IDS.includes(z)) &&
    (I.seasons === null || (I.seasons.length && I.seasons.every(x => SEASONS.includes(x)))) &&
    (I.times === null || (I.times.length && I.times.every(x => TIMES.includes(x)))) &&
    (I.weather === null || (I.weather.length && I.weather.every(x => WEATHER.includes(x)))) &&
    typeof I.bait === 'string' && I.bait && KINDS[I.fight] && typeof I.fightLabel === 'string' && I.fightLabel &&
    I.cm.length === 2 && I.cm[0] > 0 && I.cm[1] >= I.cm[0] && I.kg.length === 2 && I.kg[0] > 0 && I.kg[1] >= I.kg[0] &&
    [I.fact, I.note, I.hint].every(t => typeof t === 'string' && t.length >= 6);
  if (!typeOk || !infoOk) schemaBad.push(id);
}
ok(!schemaBad.length, `FISH_TYPES + FISH_INFO schema valid for all ${ids.length} ${schemaBad.length ? '(bad: ' + schemaBad.join(',') + ')' : ''}`);
let zoneBad = [];
for (const z of ZONES) for (const id of z.fishPool) if (!FI[id].zones.includes(z.id)) zoneBad.push(`${id}@${z.id}`);
for (const [zid, Z] of Object.entries(DIVE)) for (const id of [...Z.net, ...Z.photo]) if (!FI[id].zones.includes(zid)) zoneBad.push(`${id}@dive:${zid}`);
ok(!zoneBad.length, `FISH_INFO zones cover every fishing pool and dive list ${zoneBad.join(' ')}`);
const pooled = new Set(ZONES.flatMap(z => z.fishPool));
// V4-C: the voyage routes (V4-A) are fishing pools too
const ROUTES = get('VOYAGE_ROUTES') || [];
const routePooled = new Set(ROUTES.flatMap(r => Object.keys(r.pool || {}).map(Number)));
ok(ids.filter(id => id > 30 && FT[id].catchable && id !== 80).every(id => pooled.has(id) || routePooled.has(id)), 'every catchable new species is in a fishing pool or a voyage route');
{ // V4-C
  const nw = ids.filter(id => id > 60);
  const routeBad = nw.filter(id => { const I = FI[id]; if (!I.routes) return false; return !I.routes.every(r => ROUTES.some(R => R.id === r)) || (id !== 80 && !I.routes.every(r => ROUTES.find(R => R.id === r).pool[id])); });
  ok(!routeBad.length && nw.filter(id => FI[id].routes).length >= 16, `V4-C: 16+ new species list voyage routes and sit in those route pools ${routeBad.join(',')}`);
  for (const r of ['atoll', 'trench', 'aurora']) {
    const sig = nw.filter(id => (FI[id].routes || []).includes(r) && !FI[id].zones.some(z => z !== 'offshore'));
    const all = nw.filter(id => ROUTES.find(R => R.id === r).pool[id]);
    ok(all.length >= 4 && sig.length >= 3, `route ${r}: ${all.length} new species, ${sig.length} only found there`);
  }
  const rar = nw.reduce((o, id) => (o[FT[id].rarity] = (o[FT[id].rarity] || 0) + 1, o), {});
  ok(rar.common >= 1 && rar.uncommon >= 4 && rar.rare >= 4 && rar.legendary >= 1 && rar.legendary <= 3, `V4-C rarity mix ${JSON.stringify(rar)}`);
  const names = ids.map(id => FT[id].name);
  ok(new Set(names).size === names.length, 'no duplicate species names');
  ok(FT[80].rarity === 'legendary' && FI[80].story === 10 && !ROUTES.find(R => R.id === 'aurora').pool[80], '鲸歌鱼: chapter-10 legend, not in the aurora pool before the story adds it');
  ok(nw.every(id => FT[id].rarity !== 'legendary' || FT[id].habitat === 'big'), 'V4-C legends live in the big tank (no pearl-stall legends)'); // V6-T: every species is tankable now
}
ok(ids.filter(id => id > 30 && FT[id].catchable).every(id => FT[id].catchRate > 0), 'catchable new species have a catch rate');
// classic 30 untouched by the gates (availability = economy unchanged)
const allCtx = []; for (const season of SEASONS) for (const timeOfDay of TIMES) for (const weather of WEATHER) allCtx.push({ season, timeOfDay, weather });
ok(ids.filter(id => id <= 30 && FT[id].catchable).every(id => allCtx.every(c => avail(id, Object.assign({ zone: FI[id].zones[0] }, c)))), 'classic species are available in every season / time / weather');
// legendaries: strict conditions, never breed-only; whale shark is dive-photo only
for (const id of [38, 58, 59]) {
  const I = FI[id], n = allCtx.filter(c => avail(id, Object.assign({ zone: I.zones[0] }, c))).length;
  ok(FT[id].catchable && I.seasons && I.times && I.weather && n > 0 && n <= allCtx.length * 0.05, `${FT[id].name} catchable only under strict conditions (${n}/${allCtx.length} combos)`);
}
ok(FT[60].catchable === false && !pooled.has(60) && Object.values(DIVE).some(Z => Z.photo.includes(60)) && !avail(60, { zone: 'ocean' }), '鲸鲨 is dive-photo only');
ok(!avail(34, { zone: 'river', season: 'summer', timeOfDay: 'noon', weather: 'sunny' }) && avail(34, { zone: 'river', season: 'summer', timeOfDay: 'night', weather: 'rainy' }), '鳗鲡 only at night');
ok(!avail(31, { zone: 'coastal' }) && avail(31, { zone: 'river' }), 'zone gate works');
ok(avail(51, { zone: 'ocean', season: 'summer', timeOfDay: 'morning', weather: 'night' }) !== undefined, 'fishAvailable tolerates the derived "night" weather key');
const meas = get('fishInfoMeasure');
const m0 = meas(53, 0, () => 0.5), m1 = meas(53, 1, () => 0.5);
ok(m0.cm >= 140 && m1.cm <= 320 && m1.kg > m0.kg, `size from FISH_INFO: 蓝鳍 ${m0.cm}cm/${m0.kg}kg … ${m1.cm}cm/${m1.kg}kg`);
for (const id of [38, 53, 54, 55, 58, 60]) ok(FT[id].habitat === 'big', `${FT[id].name} needs the big tank`); // V6-T (was: not tankable)
ok(Object.values(FT).every(d => d.tankable && (d.habitat === 'home' || d.habitat === 'big')), 'V6-T: every species can be kept (habitat home / big)');

// ── 2. render ──
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('skip render checks (no playwright)'); return done(); }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(ROOT, 'proto/species_v3.html') + '?ids=1&t=1');
  await page.waitForFunction(() => (window.__frames || 0) > 0);
  const r = await page.evaluate(() => {
    const out = { bad: [], puff: null, ms: {} };
    const cv = document.createElement('canvas'); cv.width = cv.height = 400; const g = cv.getContext('2d');
    const variants = ['normal', 'albino', 'melanistic', 'sparkle', 'skeleton', 'iridescent', 'stripe', 'spot', 'gradient'];
    for (const id of Object.keys(FISH_TYPES).map(Number)) for (const v of variants) {
      try {
        const m = Fish2.build(fishToPhenotype({ id: 7, type: id, def: FISH_TYPES[id], genes: genomeForVariant(id, v), colorVariant: v }), { ppu: 1.4 });
        for (const t of [0, 0.7, 3.1, 9.4]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 400, 400); Fish2.draw(g, m, 200, 200, { t, scale: 1.2, swim: 0.8, halo: true, puff: t > 3 ? 1 : undefined }); }
        if (!(m.L > 0) || !Number.isFinite(m.sx[3] + m.sy[3])) out.bad.push(id + v);
      } catch (e) { out.bad.push(`${id}/${v}: ${e.message}`); }
    }
    // puffer: inflated silhouette is taller
    const ph = fishToPhenotype({ type: 39, def: FISH_TYPES[39], genes: genomeForVariant(39, 'normal') }), m = Fish2.build(ph, { ppu: 2 });
    const height = puff => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 400, 400); Fish2.draw(g, m, 200, 200, { t: 1, scale: 1.5, puff }); const d = g.getImageData(0, 0, 400, 400).data; let y0 = 400, y1 = 0; for (let y = 0; y < 400; y++) for (let x = 100; x < 300; x++) if (d[(y * 400 + x) * 4 + 3] > 40) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return y1 - y0; };
    out.puff = [height(0), height(1)];
    // V4-C: every new species has a template and draws visible pixels at codex (big) and tank (small) size
    out.v4c = [];
    for (let id = 61; id <= 80; id++) {
      const ph2 = fishToPhenotype({ type: id, def: FISH_TYPES[id], genes: genomeForVariant(id, 'normal') });
      const cover = ppu => { const mm = Fish2.build(ph2, { ppu }); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 400, 400); Fish2.draw(g, mm, 200, 200, { t: 1.2, scale: ppu, swim: 0.7, halo: true }); const d = g.getImageData(0, 0, 400, 400).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) n++; return n; };
      const big = cover(1.4), small = cover(0.35);
      out.v4c.push({ id, ok: !!SPECIES2[id] && big > 150 && small > 10, big, small });
    }
    // per-frame cost: classic 30 vs new 30 (ms per 100 draws each at a tank-like scale)
    for (const [k, list] of [['v2', [...Array(30)].map((_, i) => i + 1)], ['v3', [...Array(30)].map((_, i) => i + 31)], ['v4', [...Array(20)].map((_, i) => i + 61).concat([...Array(10)].map((_, i) => i + 61))]]) { // V4-C: 61–80 (+ 61–70 again = 30 draws)
      const ms = list.map(id => Fish2.build(fishToPhenotype({ type: id, def: FISH_TYPES[id], genes: genomeForVariant(id, 'normal') }), { ppu: 1.05 }));
      const t0 = performance.now();
      for (let f = 0; f < 40; f++) for (const mm of ms) Fish2.draw(g, mm, 200, 200, { t: f / 30, scale: 1, swim: 0.6 });
      out.ms[k] = +((performance.now() - t0) / 40).toFixed(2);
    }
    return out;
  });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  ok(!r.bad.length, `all ${Object.keys(FT).length} species × 9 variants build and draw ${r.bad.slice(0, 6).join(' ')}`);
  ok(r.puff[1] > r.puff[0] * 1.3, `河豚 inflates (${r.puff[0]}px → ${r.puff[1]}px tall)`);
  ok(r.ms.v3 < r.ms.v2 * 1.6, `per-frame cost: 30 classic ${r.ms.v2} ms, 30 new ${r.ms.v3} ms`);
  ok(r.ms.v4 < r.ms.v2 * 1.8, `per-frame cost: 30 V4-C draws ${r.ms.v4} ms`); // V4-C
  ok(r.v4c && r.v4c.every(x => x.ok), `V4-C species have their own template and visible pixels at codex + tank size ${JSON.stringify((r.v4c || []).filter(x => !x.ok))}`);
  await browser.close();
  done();
})();
function done() { console.log(fail ? `\n${fail} FAILED` : '\nALL SPECIES V3 TESTS PASSED'); process.exit(fail ? 1 : 0); }
