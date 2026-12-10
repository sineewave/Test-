// AquaWorld — species availability sweep (V3-I).
// Loads the game in headless Chromium and samples the REAL species pickers — FishingScene#_pickSpecies for
// every fishing zone and Trolling#pickSpecies for 远洋渔场 and every V4-A voyage route (V4-C: keys 'offshore@atoll' …,
// with the boat upgraded to the route's requirements) — under every season × time of day × weather,
// with the events layer (night / rain bonuses, ice fishing in winter) as the game computes it.
// Dive nets / photos and breeding are listed as the other ways to get a species.
//
// For every species it reports the best per-bite chance and the expected number of in-season game days a
// player who TARGETS it (best zone, fishing whenever it can bite) needs to see one bite, using:
//   - ~BITES_PER_DAY bites a game day (stamina-limited: casting 2 + landing 3–8 stamina, a nap, ~25 real min),
//     spread over the day like play is (morning 5 h, noon 6 h, evening 4 h, night 5 h of the 06:00–02:00 day),
//     divided by the time-of-day stamina drain (evening ×1.4, night ×2.5 → fewer casts),
//   - the season's weather table (js/core/clock.js) incl. the 35 % midday change for evening / night.
// Flags: NEVER = no zone / mode can produce it; RARE-ish = more than LIMIT in-season days (legendary: 2×).
//
// Usage: node tools/spawn_sweep.js [--n 4000] [--json out.json]
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const N = Number(arg('n', 4000));
const BITES_PER_DAY = 25;
const LIMIT = { common: 2, uncommon: 5, rare: 10, legendary: 20 }; // in-season game days of targeted fishing

function sweep({ N }) {
  let _s = 12345;
  Math.random = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'], TODS = ['morning', 'noon', 'evening', 'night'];
  const ctx = { season: 'spring', tod: 'morning', wx: 'sunny' };
  window.getCurrentSeason = () => ctx.season;
  window.getCurrentTimeOfDay = () => ctx.tod;
  window.getCurrentWeather = () => (ctx.wx === 'sunny' && ctx.tod === 'night' ? 'night' : ctx.wx);
  const gs = Game.state;
  if (typeof GameEvents !== 'undefined') {
    GameEvents.today = () => ({ festival: null, run: null, typhoon: false, closed: [], rain: ['rainy', 'storm'].includes(ctx.wx), night: ctx.tod === 'night' });
  }
  if (typeof IceFish !== 'undefined') IceFish.isIce = z => z === 'polar' && ctx.season === 'winter';
  // weather at a time of day in a season: today's roll; from noon on a 35 % chance it has changed
  const wxDist = (season, tod) => {
    const T = WEATHER_TABLE[season], tot = Object.values(T).reduce((a, b) => a + b, 0), out = {};
    const late = { morning: 0, noon: 0.5, evening: 1, night: 1 }[tod] * 0.35;
    for (const [w, p0] of Object.entries(T)) {
      const p = p0 / tot; out[w] = (out[w] || 0) + p * (1 - late);
      const to = WEATHER_SHIFT[w] || ['cloudy']; for (const u of to) out[u] = (out[u] || 0) + p * late / to.length;
    }
    return out;
  };
  const res = {}; // res[zone][season][tod][wx] = { id: p }
  const sample = fn => { const c = {}; for (let i = 0; i < N; i++) { const d = fn(); const id = d ? d.id : 0; c[id] = (c[id] || 0) + 1; } for (const k in c) c[k] /= N; return c; };
  gs.inventory = gs.inventory || {};
  const fishZones = FISHING_ZONES.filter(z => z.id !== 'offshore');
  for (const season of SEASONS) for (const tod of TODS) for (const wx of Object.keys(WEATHER_TABLE[season])) {
    Object.assign(ctx, { season, tod, wx });
    for (const z of fishZones) {
      const sc = { zone: z, gs };
      (res[z.id] = res[z.id] || {});
      ((res[z.id][season] = res[z.id][season] || {})[tod] = res[z.id][season][tod] || {})[wx] =
        sample(() => FishingScene.prototype._pickSpecies.call(sc, 0.6 + Math.random() * 0.4));
    }
    if (typeof Trolling !== 'undefined') {
      // a sensible troller: three lures, all speeds tried, a sign (birds / debris) over the lure ~40 % of the time.
      // V4-C: a real Trolling object (V4-A's pickSpecies reads route / pool / boat), once per voyage route
      const routes = typeof VOYAGE_ROUTES !== 'undefined' ? VOYAGE_ROUTES : [{ id: 'offshore', pool: null, req: {} }];
      const rods = TROLL_LURES.map((lure, i) => ({ i, lure }));
      for (const RT of routes) {
        const key = RT.id === 'offshore' ? 'offshore' : 'offshore@' + RT.id;
        const fake = Object.create(Trolling.prototype);
        Object.assign(fake, { sc: { gs, debugSpecies: null }, speed: 1, shadow: null, running: false, lurePos: () => ({ x: 0 }), signAt: () => null });
        fake.route = () => RT;
        if (typeof Boat !== 'undefined') { // the boat this route asks for (night lights let it sail after dark)
          const B = Boat.ensure(gs), keep = { ...B.lv };
          for (const k of BOAT_UP_KEYS) B.lv[k] = Math.max(B.lv[k] || 0, (RT.req && RT.req[k]) || 0);
          const E = Boat.eff(gs); Object.assign(B.lv, keep);
          fake.eff = () => E;
        }
        (res[key] = res[key] || {});
        ((res[key][season] = res[key][season] || {})[tod] = res[key][season][tod] || {})[wx] = sample(() => {
          fake.speed = Math.floor(Math.random() * 3);
          const r = Math.random(); fake.signAt = () => (r < 0.25 ? { kind: 'birds', k: 0.8 } : r < 0.4 ? { kind: 'debris', k: 0.8 } : null);
          return Trolling.prototype.pickSpecies.call(fake, rods[Math.floor(Math.random() * 3)], {});
        });
      }
    }
  }
  const wx = {}; for (const s of SEASONS) { wx[s] = {}; for (const t of TODS) wx[s][t] = wxDist(s, t); }
  const other = {};
  const add = (id, how) => { (other[id] = other[id] || []).push(how); };
  for (const [z, Z] of Object.entries(DIVE_ZONES)) { for (const id of Z.net) add(id, '潜水网·' + z); for (const id of Z.photo) add(id, '潜水拍照·' + z); }
  for (const [k, v] of Object.entries(BREED_CHART)) add(v, '繁育 ' + k);
  for (const [id, I] of Object.entries(FISH_INFO)) if (I.story) add(+id, '剧情·第' + I.story + '章'); // V4-C: 鲸歌鱼 (chapter-10 boss)
  const species = Object.values(FISH_TYPES).map(f => ({ id: f.id, name: f.name, rarity: f.rarity, catchable: f.catchable, info: FISH_INFO[f.id] ? { z: FISH_INFO[f.id].zones, s: FISH_INFO[f.id].seasons, t: FISH_INFO[f.id].times, w: FISH_INFO[f.id].weather } : null }));
  return { res, wx, other, species, zones: FISHING_ZONES.map(z => ({ id: z.id, name: z.name, unlock: z.unlockScore })) };
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(400);
  await page.evaluate(() => { Game.newGame(1); try { UIManager.p5CloseModal(true); } catch (e) { /* */ } Game.notify = () => {}; });
  const R = await page.evaluate(sweep, { N });
  await browser.close();
  if (errs.length) console.error('page errors:', errs.slice(0, 3));

  const TOD_H = { morning: 5, noon: 6, evening: 4, night: 5 }, DRAIN = { morning: 1, noon: 1, evening: 1.4, night: 2.5 };
  const totW = Object.entries(TOD_H).reduce((s, [t, h]) => s + h / DRAIN[t], 0);
  const rows = [];
  for (const sp of R.species) {
    let best = { p: 0 }, perZone = [];
    for (const z of Object.keys(R.res)) {
      const seasons = {};
      for (const [s, byT] of Object.entries(R.res[z])) {
        let pDay = 0; // expected bites of this species per game day of fishing here in season s
        for (const [t, byW] of Object.entries(byT)) {
          let pt = 0;
          for (const [w, dist] of Object.entries(byW)) {
            const p = dist[sp.id] || 0; pt += p * (R.wx[s][t][w] || 0);
            if (p > best.p) best = { p, z, s, t, w };
          }
          pDay += pt * BITES_PER_DAY * (TOD_H[t] / DRAIN[t]) / totW;
        }
        seasons[s] = pDay;
      }
      perZone.push({ z, seasons });
    }
    // the best zone per season; days to first bite in the best season, and how many seasons it bites in
    const bySeason = {};
    for (const s of ['spring', 'summer', 'autumn', 'winter']) {
      let b = { z: null, d: 0 }; for (const pz of perZone) if ((pz.seasons[s] || 0) > b.d) b = { z: pz.z, d: pz.seasons[s] };
      bySeason[s] = b;
    }
    const bestS = Object.entries(bySeason).sort((a, b) => b[1].d - a[1].d)[0];
    const days = bestS[1].d > 0 ? 1 / bestS[1].d : Infinity;
    const nSeasons = Object.values(bySeason).filter(b => b.d > 0.02).length;
    const zonesCatch = perZone.filter(pz => Object.values(pz.seasons).some(v => v > 0)).map(pz => pz.z);
    for (const z of [...zonesCatch]) if (z.includes('@') && !zonesCatch.includes(z.split('@')[0])) zonesCatch.push(z.split('@')[0]); // V4-C: a route counts for 'offshore'
    const other = R.other[sp.id] || [];
    const lim = LIMIT[sp.rarity] || 10;
    let flag = '';
    if (!zonesCatch.length && !other.length) flag = 'NEVER';
    else if (!zonesCatch.length) flag = sp.catchable && !other.some(o => o.startsWith('剧情')) ? 'NO-CATCH' : ''; // V4-C: story-only legends are fine
    else if (days > lim) flag = 'RARE-ISH';
    const infoZones = (sp.info && sp.info.z) || [];
    const missingZones = other.some(o => o.startsWith('剧情')) ? [] : infoZones.filter(z => !zonesCatch.includes(z) && !other.some(o => o.endsWith('·' + z)));
    rows.push({ id: sp.id, name: sp.name, rarity: sp.rarity, days, bestZone: bestS[1].z, bestSeason: bestS[0], nSeasons, best, zonesCatch, other, flag, missingZones });
  }
  const f = x => (x === Infinity ? '∞' : x < 10 ? x.toFixed(2) : x.toFixed(0));
  console.log('id  name         rarity     days*  seasons  best zone/season      peak p/bite (condition)                      other ways                flag');
  for (const r of rows) {
    const cond = r.best.p ? `${(r.best.p * 100).toFixed(1)}% ${r.best.z}/${r.best.s}/${r.best.t}/${r.best.w}` : '—';
    console.log(`${String(r.id).padEnd(3)} ${r.name.padEnd(8, '　')} ${r.rarity.padEnd(9)} ${f(r.days).padStart(6)}  ${String(r.nSeasons).padStart(4)}     ${String(r.bestZone || '—').padEnd(9)}${r.bestSeason.padEnd(8)} ${cond.padEnd(44)} ${(r.other.slice(0, 2).join(',') || '').padEnd(24)} ${r.flag}${r.missingZones.length ? ' codex-zone-not-catchable:' + r.missingZones.join('/') : ''}`);
  }
  console.log(`\n* days = expected in-season game days of targeted fishing (best zone) for one bite, at ~${BITES_PER_DAY} bites/day; limits ${JSON.stringify(LIMIT)}`);
  const bad = rows.filter(r => r.flag);
  console.log(`flagged: ${bad.length}`, bad.map(r => `${r.id}${r.name}(${r.flag})`).join(' '));
  const out = arg('json', null);
  if (out) require('fs').writeFileSync(out, JSON.stringify({ rows, res: R.res }, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
