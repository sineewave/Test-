// AquaWorld — economy & pacing simulation (phase 9C).
// Plays a "reasonable player" for N game days with the game's REAL data and formulas: the page is
// loaded in headless Chromium and the sim drives the systems directly (species picking, the fight
// model, sell prices, the aquarium clock / tickets / stars, breeding, lab commissions, chapters, dive
// loot). Only the player's hands are modelled: hook timing, a fight controller with reaction delay,
// and simple shopping / keeping / breeding rules.
//
// V3-I: also plays the v3 systems — 远洋渔场 trolling (the real Trolling#update loop stepped headlessly, a
// human-ish 抢竿 and the fight model incl. 巨物 boss fights), festivals (樱花赛 / 夏日祭 / 黄鱼汛 / 冰钓节),
// chapters 7–8 (1200-coin supplies, night fishing, voyage, deep night legend), resident arcs and the v3
// achievements' pearls — and benchmarks every zone + trolling for coins per stamina / per game hour (--bench).
// V4-A: the late-game coin sink — 小鲸号 upgrades bought when the player is flush (ledger 'boat'), trolling trips on
// the farthest open voyage route (fuel, the co-op's 收购加价), and --bench rows for every route with the boat at
// the route's required levels (req) and maxed out (max).
// V4-I: the late-game goals — gift shop / café Lv4–5 and the 大厅装修 renovations (bought like the other expansions,
// big tickets only when comfortably flush), boat paints / flags once the boat is maxed (one a day when very flush).
//
// V5-I: plays chapters 9–10 (老墨's logbook, the aurora catches + the night song, the final 巨物 fight with the real fight
// model), 泡泡网 diving (鲸婆婆's quest steered by the dive choice; one fragile camera creature a dive, bubbled fish +20 %,
// the struggle), and the V5 systems at plausible-player effort: market timing (grown fish wait for a ×1.2+ day, ≤ a week),
// the harbor (visits ~60 % of days + every 周六 market, chats, two small gifts, heart events, 委托 on half the days,
// 酥饼's meals when tired, a 5-heart companion in the morning — its fishing bonuses are applied), XP care (the game's
// per-second trickle, feeding, 8 pets a day for three favourites), pure-line breeding (觉醒) and shiny sightings.
// It reports coins at the checkpoints, income share by source, coins per stamina by activity and the V5 numbers
// (harbor pacing, levels, awakenings, the sale extras of each multiplier). --noshiny / --nonew switch parts off.
//
// V6-N: the daily caps of js/v6n_economy.js act through the game's own functions (chest + clam coins via
// DiveScene#_openChest, home tank tickets via Aquarium.payTickets, the public aquarium's soft cap via Expo.payout);
// 小帆's stall premium (modelled here) stops after HARBOR_MARKET.stallCap sales a market day. For the V6-N numbers run
// `node tools/sim_economy.js 100 6 --ch6 30` (and the same with --root <checkout before V6-N> for the before column).
//
// V7-G: --style diver|fisher|breeder plays one play style (diver: dives on every trip and photographs every species it meets,
// fisher: never dives, breeder: one short trip a day) and prints the unlock timeline (first day each zone, chapter 3/4 and
// 远洋拖钓 opened); --ch3by <day> holds 小鲸号's launch until that day (a player still grinding the repair). Photo 探索分 come from the game (V7G.SCORE; 25 / 5 on a checkout before V7-G, for --root comparisons).
// Usage: node tools/sim_economy.js [days=30] [seeds=4] [--json out.json] [--quiet] [--root dir] [--bench [--routes]] [--ch6 day] [--noshiny] [--nonew] [--diff easy|std|hard] [--style diver|fisher|breeder] [--ch3by day]
// V4-I: --bench also lists where the 巨物 fights came from per route (species · 影 sonar shadow · 大 trophy size);
//       --routes skips the dock zones (voyage rows only, ~4× faster).
// Prints a per-day table averaged over the seeds, the plan targets, and a few exploit checks.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
// --root <dir>: run against another checkout (e.g. a worktree of the commit before a balance change)
const ROOT = path.resolve(argv.includes('--root') ? argv[argv.indexOf('--root') + 1] : path.resolve(__dirname, '..'));
const BENCH = argv.includes('--bench');
// --ch6 <day>: if chapter 6 (a long, luck-heavy breeding quest) is still open on that day, treat it as finished,
// so chapters 7–8 (V3) get played and measured "when the player gets there"
const CH6_BY = argv.includes('--ch6') ? Number(argv[argv.indexOf('--ch6') + 1]) : 0;
const DAYS_ARG = null, SEEDS_ARG = null; void DAYS_ARG; void SEEDS_ARG;
const JSON_OUT = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const QUIET = argv.includes('--quiet');
const NOSHINY = argv.includes('--noshiny'); // V5-I: shiny sightings off (fishing before/after V5-O)
const NONEW = argv.includes('--nonew');     // V5-I: the player ignores the V5 systems (harbor, petting, market timing, pure lines)
const DIFF = argv.includes('--diff') ? argv[argv.indexOf('--diff') + 1] : null; // V6-N: 难度 preset (easy / std / hard)
const STYLE = argv.includes('--style') ? argv[argv.indexOf('--style') + 1] : null; // V7-G: diver / fisher / breeder
const CH3_BY = argv.includes('--ch3by') ? Number(argv[argv.indexOf('--ch3by') + 1]) : 0; // V7-G: 小鲸号 launches no earlier than this day (a player stuck on the repair)
const numArgs = argv.filter((a, i) => /^\d+$/.test(a) && !['--root', '--json', '--ch6', '--diff', '--style', '--ch3by'].includes(argv[i - 1]));
const DAYS = Number(numArgs[0] || 30);
const SEEDS = Number(numArgs[1] || 4);

/* ======================================================================
   Everything below `simulate` runs inside the page.
   ====================================================================== */
function simulate({ days, seed, bench, ch6By, routesOnly, noShiny, noNew, diff, style, ch3By }) {
  /* ---------- determinism & quiet ---------- */
  let _s = seed >>> 0 || 1;
  Math.random = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const R = Math.random;
  const U = (a, b) => a + R() * (b - a);
  // simulated real time: a game day is ~25 real minutes of play (20 on the clock + menus)
  const REAL0 = Date.UTC(2026, 0, 5, 9, 0, 0);
  let realMs = 0;
  Date.now = () => REAL0 + realMs;
  const realDateStr = () => new Date(REAL0 + realMs).toDateString();
  // V5-O: the market runs on game days now (js/core/data.js getMarketCatFactor reads the save clock) — no override
  window.requestAnimationFrame = () => 0;
  if (Game.raf) cancelAnimationFrame(Game.raf);
  clearInterval(Clock._timer); Clock._timer = null;
  Game.notify = () => {};
  Game._autosave = () => {}; Game._requestAutosave = () => {};
  if (typeof JunkPop !== 'undefined') JunkPop.show = () => {};
  // V5-I: heart events end in an answer (onChoice) — the sim's player takes the first one
  if (typeof StoryTalk !== 'undefined') StoryTalk.play = (l, o) => { if (o && o.onChoice) o.onChoice(0); else if (o && o.onDone) o.onDone(); };
  UIManager.showDaySummary = () => {};
  if (typeof V3HFinale !== 'undefined') V3HFinale.show = (t, cb) => cb && cb();
  if (typeof C910Show !== 'undefined') C910Show.play = (m, cb) => cb && cb(); // V5-I: chapter 9–10 shows
  window.setTimeout = (fn, ms) => 0; // V5-I: nothing scheduled inside the sim (toasts / later beats) — the sim drives every step
  const NOSHINY = !!noShiny || !!noNew; // --noshiny: the V5-O shiny sightings off (before/after compare)
  const NONEW = !!noNew;               // --nonew: the player ignores the V5 systems (harbor, pets, market timing, pure lines)
  const closeModals = () => { try { UIManager.p5CloseModal(true); } catch (e) { /* */ } };

  /* ---------- new game ---------- */
  Game.newGame(1);
  closeModals();
  const gs = Game.state;
  if (diff && typeof V6N !== 'undefined') V6N.setDifficulty(diff, gs); // V6-N: --diff easy | std | hard
  realMs = 0;

  /* ---------- ledger: categorise every coin change ---------- */
  const L = { cat: 'other', days: [] };
  let day = null;
  const desc = Object.getOwnPropertyDescriptor(gs, 'coins');
  Object.defineProperty(gs, 'coins', {
    configurable: true, enumerable: true, get: desc.get,
    set(n) {
      const d = (Number(n) || 0) - desc.get();
      desc.set(n);
      if (!day || !d) return;
      const k = (d > 0 ? 'in_' : 'out_') + L.cat;
      day[k] = (day[k] || 0) + Math.abs(d);
    },
  });
  const as = (cat, fn) => { const p = L.cat; L.cat = cat; try { return fn(); } finally { L.cat = p; } };
  const origPay = Aquarium.payTickets.bind(Aquarium);
  Aquarium.payTickets = g => as('tickets', () => origPay(g));
  // V4-B: the public aquarium's takings (tickets + gift shop + café) and its build-out
  if (typeof Expo !== 'undefined') { const op = Expo.payout.bind(Expo); Expo.payout = g => as('expo', () => op(g)); }
  // V6-T: the big tank's daily staff / food bill is an aquarium cost
  if (typeof Keep !== 'undefined') { const ou = Keep.payUpkeep.bind(Keep); Keep.payUpkeep = g => as('expo', () => ou(g)); }

  /* ---------- helpers ---------- */
  const inv = () => gs.inventory || (gs.inventory = {});
  const has = id => (inv()[id] || 0) > 0;
  const advance = n => { n = Math.max(0, Math.round(n)); for (let i = 0; i < n; i++) { if (gs.clock.minute >= CLOCK_MIDNIGHT - 1) break; Clock.advance(1); } };
  const minute = () => gs.clock.minute;
  const drain = () => TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain;
  const spend = base => { gs.stamina = Math.max(0, gs.stamina - Math.max(1, Math.round(base * drain()))); };
  // V7-A: the game's stamina costs come from V7Day.cost(kind) (js/v7a_day.js); the old formulas before it
  const V7 = typeof V7Day !== 'undefined';
  const spendK = (kind, old, size) => { if (V7) gs.stamina = Math.max(0, gs.stamina - V7Day.cost(kind, { size, base: old })); else spend(old); };
  const sizeOf = f => Math.min(1, Math.max(0, (f.birthScale - 0.35) / 0.55));
  const landCost = f => V7 ? V7Day.cost('cast') + V7Day.cost('land', { size: sizeOf(f) }) : 2 + 3 + 5 * Math.min(1, (f.birthScale - 0.35) / 0.55);
  const mature = f => (f.age || 0) >= GROWTH_STAGES[1].minAge;
  const vmOf = f => { try { return Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { return 1; } };
  const keepScore = f => (f.def.basePrice || 5) * vmOf(f);
  const growPerMin = typeof AQ.GROW_PER_MIN === 'number' ? AQ.GROW_PER_MIN : 0;
  const TANK_VIEW_S = 240; // real seconds a day spent looking at the tank (only matters while growth is view-based)

  /* ---------- fishing ---------- */
  const fakeScene = zone => ({ gs, zone, _fightGrade: 'good', stats: {}, _floater() {}, _geo() { return {}; } });
  // human-ish fight controller: sees tension 0.18 s late, aims for ~0.64, eases off on telegraphs
  function fightOutcome(prof, gear, grade, fish) {
    // V3-F: passing the fish lets FishFight hand back a 巨物 BossFightModel (legendaries, trophy-size big game)
    const F = new FishFight(prof, gear, grade, fish), lag = [], dt = 1 / 60, thr = 0.6 + R() * 0.1, careful = R() < 0.7;
    let hold = true, res = null, lapse = 0, lapseHold = false;
    const boss = !!F.boss;
    while (!res && F.t < (boss ? 150 : 60)) {
      lag.push({ T: F.T, warn: F.warn });
      const seen = lag.length > 11 ? lag.shift() : lag[0];
      hold = seen.T < thr && !(careful && seen.warn > 0.55);
      // now and then a human over-reels or lets go too long (thumb slips, eyes on the fish)
      if (lapse > 0) { lapse -= dt; hold = lapseHold; } else if (R() < dt * 0.2) { lapse = U(0.4, 1.3); lapseHold = R() < 0.6; }
      res = F.update(dt, hold);
    }
    if (boss) {
      stats.boss.fights++; if (res === 'land') stats.boss.won++;
      // V4-I: where the 巨物 came from (sonar shadow / trophy-size big game / an always-boss giant), by species
      const by = stats.boss.by || (stats.boss.by = {}), k = (fish && fish.def ? fish.def.name : '?') + (fish && fish._shadow ? '·影' : BOSS_LIST[fish && fish.type] && BOSS_LIST[fish.type].trophy ? '·大' : '');
      by[k] = (by[k] || 0) + 1;
    }
    return { res: res || 'shake', t: F.t, boss };
  }
  const evToday = () => (typeof GameEvents !== 'undefined' ? GameEvents.today() : {});
  const zoneOpen = z => gs.unlockedZones.includes(z) && !(typeof GameEvents !== 'undefined' && GameEvents.zoneClosed(z));
  function bestZone() {
    // a reasonable player fishes the newest unlocked zone they can still land fish in
    const order = ['river', 'coastal', 'mangrove', 'ocean', 'tropical', 'polar', 'deep'];
    const un = order.filter(zoneOpen).sort((a, b) => FISHING_ZONES.find(z => z.id === a).unlockScore - FISHING_ZONES.find(z => z.id === b).unlockScore); // newest = highest unlock score
    // V3-G festivals: go where the festival fish are (a player who joins in)
    const fest = evToday().festival;
    if (fest && fest.id === 'sakura') return un.includes('coastal') && R() < 0.5 ? 'coastal' : 'river';
    if (fest && (fest.id === 'croaker' || fest.id === 'icefest') && (un.includes(fest.zone) || (GameEvents.festivalPass && GameEvents.festivalPass(fest.zone)))) {
      const en = (GameEvents.ensure().fest || {})[fest.key] || {}; if (!en.done) return fest.zone;
    }
    // chapter 8: the glowing fish bites in the deep at night
    const c8 = gs.story?.ch8;
    if (c8 && c8.stage === 'quest' && c8.prog?.mo && !c8.prog.legend && un.includes('deep') && V3HStory.night()) return 'deep';
    // stay in river/coastal while chapter 3 wants scrap
    const c3 = gs.story?.ch3;
    if (c3 && c3.stage === 'repair' && (c3.scrap || 0) < CH3_REPAIR.scrap) return un.includes('coastal') ? 'coastal' : 'river';
    // chapter 6: tropical (七彩神仙) and polar (斗鱼) hold grandpa's pair
    const c6 = gs.story?.ch6;
    if (c6 && (c6.stage === 'quest')) {
      const own = [...gs.tankFish, ...gs.basket];
      if (!own.some(f => f.type === 8) && un.includes('tropical')) return 'tropical';
      if (!own.some(f => f.type === 9) && un.includes('polar')) return 'polar';
    }
    // the richest open zone by the player's own running estimate (newest as a tie-break / before any data)
    let best = un[un.length - 1] || 'river';
    for (const z of un) if ((econ.zone[z] || 0) > (econ.zone[best] || 0) * 1.15) best = z;
    return best;
  }
  const stats = { casts: 0, hooks: 0, lands: 0, lost: 0, byRarity: {}, boss: { fights: 0, won: 0 }, troll: { runs: 0, strikes: 0, lands: 0, coins: 0, stamina: 0, mins: 0 }, dock: { coins: 0, stamina: 0 } };
  // V7-B: tallies for the fishing-feel numbers (快速收线 / real fights, casts into a 鱼群点, doubles, bonus coins)
  const v7sim = { quick: 0, fights: 0, hot: 0, doubles: 0, combo: 0, harvest: 0 };
  const V7_HOT_SHARE = 0.25; // a shoal boils ~40 % of fishing time; the player gets a cast into it ~60 % of then
  /** One cast-to-result cycle. Returns the landed fish or null. */
  function oneCatch(zoneId) { // dock fishing tally for the trolling comparison
    const s0 = gs.stamina, f = oneCatchRaw(zoneId);
    if (!gs.unlockedZones.includes('offshore')) return f; // compare like with like: only once trolling is open too
    stats.dock.stamina += Math.max(0, s0 - gs.stamina);
    if (f) stats.dock.coins += getSellPrice(f); // V6-T: no stack fish
    return f;
  }
  function oneCatchRaw(zoneId) {
    const zone = FISHING_ZONES.find(z => z.id === zoneId), gear = getFishingGear(gs);
    gs.currentZone = zoneId;
    spendK('cast', 2); stats.casts++;
    const df = Math.min(1, gear.castReach * U(0.88, 1));
    let mins = 1.2 + 0.5 + 0.45 * df; // charge + flight
    // V5-H: the companion / tips shorten the wait (js/harbor.js wraps _landBobber with the same factors)
    const comp = typeof Harbor !== 'undefined' ? Harbor.companion(gs) : null, tip = t => !!(gs.harbor && Array.isArray(gs.harbor.tips) && gs.harbor.tips.includes(t));
    const hr = minute() / 60;
    const waitK = (comp === 'hb_ye' ? 0.8 : 1) * (tip('birds') && hr < 11 ? 0.85 : 1) * (tip('gulls') && hr >= 6 && hr < 18 ? 0.9 : 1);
    // V7-B: snappier bites (V7Fish.baseWait), a close-by approach (~0.8 s), and a cast into a 鱼群点 now and then
    const V7 = typeof V7Fish !== 'undefined' ? V7Fish : null, V7C = V7 && V7.C;
    const v7t = V7 && (stats.v7trip || (stats.v7trip = { n: 0, last: -1e9, catches: 0, harvest: false }));
    const hot = V7 && R() < V7_HOT_SHARE; // share of casts that land in a shoal (it boils ~40 % of the time; the player aims at it)
    const waitOnce = () => V7 ? (hot ? U(V7C.HOT.bite[0], V7C.HOT.bite[1]) : V7.baseWait() * gear.biteSpeed / Math.sqrt(zone.spawnFactor) * waitK) + V7C.BITE.approach
      : ((R() < 0.14 ? U(9, 15) : U(0.8, 3.4)) * gear.biteSpeed / Math.sqrt(zone.spawnFactor)) * waitK + 2.2;
    mins += waitOnce();
    const fsc = fakeScene(zone);
    let def = FishingScene.prototype._pickSpecies.call(fsc, df); // V5-H 小帆 / 潮汐表 / 水色辨鱼 act inside (the wrap reads fsc.gs)
    let shoal = false;
    if (hot) { // V7-B: the shoal's species (a common / uncommon this water gives) bites HOT.shoal of the time
      const sd = v7t.shoal && v7t.shoalZone === zoneId ? FISH_TYPES[v7t.shoal] : null;
      if (!sd || R() < 0.15) { for (let i = 0; i < 8; i++) { const d2 = FishingScene.prototype._pickSpecies.call(fsc, 0.5); if (d2 && (d2.rarity === 'common' || d2.rarity === 'uncommon')) { v7t.shoal = d2.id; v7t.shoalZone = zoneId; break; } } }
      if (v7t.shoal && (def.rarity === 'common' || def.rarity === 'uncommon') && R() < V7C.HOT.shoal) { def = FISH_TYPES[v7t.shoal]; shoal = true; }
    }
    // V5-O shiny sightings: one swims by every SHINY.every s of fishing time (~10–16 casts); the player casts at it
    // (near ~70 % of the time) and SHINY.lure of those bites are that rare species
    if (!NOSHINY && typeof SHINY !== 'undefined' && FishingScene.prototype._shinyPool) {
      const sh = stats.shiny || (stats.shiny = { next: U(SHINY.first[0], SHINY.first[1]) / 8, clock: 0, seen: 0, hooked: 0, landed: 0 });
      sh.clock += 1;
      if (sh.clock >= sh.next) {
        sh.clock = 0; sh.next = U(SHINY.every[0], SHINY.every[1]) / 8;
        const pool = FishingScene.prototype._shinyPool.call(fsc);
        if (pool.length) { sh.seen++; if (R() < 0.7 && R() < SHINY.lure) { def = FISH_TYPES[pool[Math.floor(R() * pool.length)]]; sh.hooked++; fsc._simShiny = true; } }
      }
    }
    try { const L = typeof Chapter8 !== 'undefined' && Chapter8.legendBite(zoneId); if (L) def = L; } catch (e) { /* */ }
    const prof = fishFightProfile(def);
    const nibS = V7 ? (shoal ? 0 : (V7C.BITE.nibbles[def.rarity] || [1, 1]).reduce((a, b) => a + b) / 2 * 0.68 * V7C.BITE.nibK) : prof.nibbles * 0.7; // V7-B: fewer, shorter nibbles
    mins += nibS;
    // hook: a human hits most bites; a better window (hook / glow bait) helps (V5-H 颜颜: the window ×1.25)
    const winK = V7 ? Math.min(Math.max(1, (V7C.WINDOW.max) / prof.window), V7C.WINDOW[def.rarity] || 1) : 1; // V7-B: commons get a wider window
    const pHit = Math.min(0.97, 0.8 * Math.pow(gear.hookWindow * winK * (comp === 'hb_yan' ? 1.25 : 1), 0.5) * (prof.window / 0.7) ** 0.3);
    if (comp === 'hb_su') { // V5-H 酥饼's snacks: +6 stamina every 3rd cast, 5 a trip
      const T = stats.trip || (stats.trip = { casts: 0, snacks: 0 }); T.casts++;
      if (T.casts % 3 === 0 && T.snacks < 5) { T.snacks++; gs.stamina = Math.min(gs.maxStamina, gs.stamina + 6); v5.snack += 6; }
    }
    let tries = 0;
    while (R() > pHit && tries < 3) { tries++; mins += (V7 ? 1.2 : 3) + waitOnce() + nibS; }
    if (tries >= 3) { advance(mins); return null; }
    stats.hooks++;
    const grade = R() < 0.35 * Math.min(1.5, gear.hookWindow) ? 'perfect' : 'good';
    const fish = FishingScene.prototype._makeFish.call(fsc, def, df); // V5-I: the scene stand-in, so 浪伯's +10 % size applies
    if (fsc._simShiny) { fish._shiny = true; fish.birthScale = Math.max(0.7, fish.birthScale); }
    // V7-B: commons / most uncommons / shoal fish land with 快速收线 (the real V7QuickFight, held until it lands)
    let fo;
    const quick = V7 && !fish._shiny && fish.birthScale < 0.9 && (shoal && def.rarity !== 'rare' && def.rarity !== 'legendary' || def.rarity === 'common' || (def.rarity === 'uncommon' && R() < V7C.QUICK.uncommon)) && !(typeof BossFight !== 'undefined' && BossFight.isBoss && BossFight.isBoss(def, fish));
    if (quick) { const Q = new V7QuickFight(prof, gear, grade, fish); let res = null; while (!res && Q.t < 20) res = Q.update(1 / 60, R() > 0.05); fo = { res, t: Q.t + 0.25, boss: false }; }
    else fo = fightOutcome(prof, gear, grade, fish);
    mins += fo.t;
    const rk = def.rarity; const br = stats.byRarity[rk] || (stats.byRarity[rk] = { hooked: 0, landed: 0, t: 0 }); br.hooked++; br.t += fo.t;
    if (fo.res !== 'land') { spendK('lost', 4); stats.lost++; if (v7t) v7t.n = 0; advance(mins + 2); return null; }
    br.landed++; stats.lands++;
    if (fish._shiny) stats.shiny.landed++;
    spendK('land', 3 + 5 * Math.min(1, (fish.birthScale - 0.35) / 0.55), sizeOf(fish));
    const sc = fakeScene(zone); sc._fightGrade = grade;
    FishingScene.prototype._commitCatch.call(sc, fish);
    // V6-T: 鲤鱼 / 鳕鱼 are real fish now; a full basket of plain commons is quick-sold (js/scenes/fishing.js)
    if (gs.basket.length >= 8 && typeof Keep !== 'undefined' && Keep.quickSellable(fish)) sellFish(fish, 'fishing');
    else { if (gs.basket.length >= 8) emptyBasket(); fish.scene = 'basket'; fish.age = 0; gs.basket.push(fish); }
    // V7-B: a known common / uncommon gets the compact card (≈1 s: leap + a glance); a new / rare one the full card
    const compact = V7 && (def.rarity === 'common' || def.rarity === 'uncommon') && (gs.collection[def.id] || 0) > 1;
    mins += compact ? (quick ? 0.6 : 0.85) + 0.4 : 4.5; // leap, reveal card, decide
    if (fo.boss) mins += 6; // the 巨物 show
    if (V7) { // V7-B: double catch from the shoal, the 连钓 bonus and 大丰收 (paid through the game's own V7Fish.award)
      let extra = null;
      if (shoal && quick && R() < V7C.HOT.double) {
        extra = FishingScene.prototype._makeFish.call(fsc, def, 0.5);
        FishingScene.prototype._commitCatch.call(sc, extra); stats.lands++; br.landed++; v7sim.doubles++;
        if (gs.basket.length >= 8) emptyBasket(); extra.scene = 'basket'; extra.age = 0; gs.basket.push(extra);
      }
      const now = minute() + mins;
      v7t.n = now - v7t.last <= V7C.COMBO.gap && v7t.n > 0 ? v7t.n + (extra ? 2 : 1) : (extra ? 2 : 1); v7t.last = now;
      const mult = V7.comboMult(v7t.n);
      if (mult > 1) as('fishing', () => { v7sim.combo += V7.award(Math.max(1, Math.round((getSellPrice(fish) + (extra ? getSellPrice(extra) : 0)) * (mult - 1))), gs); });
      v7t.catches += extra ? 2 : 1;
      if (!v7t.harvest && v7t.catches >= V7C.HARVEST.at) { v7t.harvest = true; as('fishing', () => { v7sim.harvest += V7.award(V7C.HARVEST.coins, gs); }); }
      if (quick) v7sim.quick++; else v7sim.fights++;
      if (hot) v7sim.hot++;
    }
    econ.zone[zoneId] = 0.9 * (econ.zone[zoneId] || 0) + 0.1 * getSellPrice(fish) / landCost(fish); // V7-A
    advance(mins);
    if (!day.firstFishMin) day.firstFishMin = minute();
    return fish;
  }

  /* ---------- keeping / selling ---------- */
  const tankCap = () => Aquarium.capacity(gs);
  const breedStock = new Set(); // fish ids reserved for breeding plans
  /* V5-I: who earned a sale, and how much of it came from the V5 multipliers (each measured on its own:
     level ×FISH_LEVEL_MULT, 觉醒 ×2, the game-day market factor, the harbor stall's ×1.25 / ×1.6) */
  const v6t = { kept: 0, pooled: 0, bigSold: 0, builtDay: 0 }; // V6-T: big tank / holding pool tallies
  const v5 = { level: 0, awake: 0, market: 0, harbor: 0, bubble: 0, snack: 0, meals: 0, mealStam: 0, mealsN: 0, pots: 0, gifts: 0, giftValue: 0, hbVisits: 0, hbSales: 0,
    events: {}, introDay: 0, comp: {}, awakeSold: 0, awakeBorn: 0, awakeFirst: 0, sales: 0, hold: 0, xpFav: [], lv5Day: {}, daily: 0 };
  const isAwake = f => { try { return typeof Bloodline !== 'undefined' && Bloodline.awakened(f); } catch (e) { return false; } };
  const harborOpen = () => !NONEW && typeof Harbor !== 'undefined' && gs.harbor && gs.harbor.intro && Harbor.marketOpen();
  // V6-N: 小帆 takes HARBOR_MARKET.stallCap fish / stack units a market day (js/v6n_economy.js); the rest sell in town
  let stallDay = 0, stallN = 0;
  const stallLeft = () => { if (stallDay !== gs.clock.day) { stallDay = gs.clock.day; stallN = 0; } return (typeof HARBOR_MARKET !== 'undefined' && HARBOR_MARKET.stallCap) ? HARBOR_MARKET.stallCap - stallN : Infinity; };
  const harborMult = type => (Harbor.wanted().includes(type) ? HARBOR_MARKET.wantedMult : HARBOR_MARKET.buyMult);
  function saleCat(f) { return f.bubbled ? 'bubble' : isAwake(f) ? 'awake' : f.generation > 1 ? 'bred' : f._simTroll ? 'troll' : f._simDive ? 'dive' : 'fishing'; }
  function sellFish(f, cat) {
    const p0 = getSellPrice(f), lm = (typeof FISH_LEVEL_MULT !== 'undefined' && FISH_LEVEL_MULT[(f.level || 1) - 1]) || 1, mf = getMarketFactor(f.type);
    let p = p0;
    if (harborOpen() && stallLeft() > 0) { // js/harbor.js fishPrice: getSellPrice × the stall's premium (V5-I: market × stall capped)
      stallN++;
      const k = Math.max(1, Math.min(harborMult(f.type), (HARBOR_MARKET.cap || 99) / mf));
      p = Math.ceil(p0 * k); v5.harbor += p - p0; v5.hbSales++;
    }
    v5.level += p0 - p0 / lm; v5.market += p0 - p0 / mf; v5.sales++;
    if (isAwake(f)) { const am = Bloodline.saleMult ? Bloodline.saleMult(f) : 2; v5.awake += p0 - p0 / am; v5.awakeSold++; try { Bloodline.noteSale && Bloodline.noteSale(f); } catch (e) { /* */ } }
    if (f.bubbled) v5.bubble += p0 - p0 / 1.2;
    { const c = cat || saleCat(f); if (c === 'bred' || c === 'awake') { const t = v6t.bredBy || (v6t.bredBy = {}); const key = f.def.name + (Keep.isBigSpecies(f) ? '*' : ''); t[key] = (t[key] || 0) + p; } } // V6-T: bred sales by species (* = big tank)
    as(cat || saleCat(f), () => { gs.coins += p; });
  }
  function toTank(f) {
    Aquarium.ensureFish(f); f.moveTo('tank'); f.hunger = 25; f.mood = 60; gs.tankFish.push(f);
    if (!day.firstTankMin) day.firstTankMin = minute();
  }
  /** Decide where a fish from the basket goes: tank (maybe evicting a worse one) or the market. */
  function place(f) {
    if (typeof Keep !== 'undefined' && Keep.isBigSpecies(f)) { placeBig(f); return; } // V6-T: big tank / holding pool
    if (!f.def.tankable) { sellFish(f); return; }
    // V6-T: home tank full → a fish that belongs in a built 水草缸 / 珊瑚礁缸 with room moves in there
    if (gs.tankFish.length >= tankCap() && typeof Keep !== 'undefined') {
      const sid = Keep.smallTankOf(f);
      if (sid && Keep.built(gs, sid) && Keep.fishIn(gs, sid).length < Keep.cap(gs, sid)) { Keep._prep(f, 'big'); gs.keep.tanks[sid].fish.push(f); v6t.small = (v6t.small || 0) + 1; return; }
    }
    if (gs.tankFish.length < tankCap()) {
      // room in the tank: keep the first few, then only fish at least as good as the tank's median
      const ks = gs.tankFish.map(keepScore).sort((a, b) => a - b), med = ks[Math.floor(ks.length / 2)] || 0;
      if (gs.tankFish.length < Math.max(5, tankCap() * 0.75) || keepScore(f) >= med) { toTank(f); return; }
      sellFish(f); return;
    }
    const cand = gs.tankFish.filter(x => !breedStock.has(x.id) && !x._simFav);
    if (!cand.length) { sellFish(f); return; }
    // evict the least valuable; grown fish are worth more sold than kept
    cand.sort((a, b) => keepScore(a) - keepScore(b));
    const worst = cand[0];
    if (keepScore(f) > keepScore(worst) * 1.05) {
      gs.tankFish.splice(gs.tankFish.indexOf(worst), 1); sellFish(worst); toTank(f);
    } else sellFish(f);
  }
  /** V6-T: a big fish — into the big tank (evicting a worse one), else the holding pool while the big tank is planned, else sold. */
  function placeBig(f) {
    const k = Keep.ensure(gs), id = Keep.tankOf(f), L = k.tanks[id].fish, cap = Keep.cap(gs, id);
    if (Keep.built(gs, id)) {
      if (L.length < cap) { Keep._prep(f, 'big'); L.push(f); v6t.kept++; return; }
      const cand = L.filter(x => !breedStock.has(x.id)).sort((a, b) => keepScore(a) - keepScore(b));
      if (cand.length && keepScore(f) > keepScore(cand[0]) * 1.05) { L.splice(L.indexOf(cand[0]), 1); sellFish(cand[0]); Keep._prep(f, 'big'); L.push(f); v6t.kept++; return; }
      sellFish(f); return;
    }
    // before its tank: a player who has opened the aquarium keeps the best few in the pool
    // (only fish whose tank can be built next — a pool full of whale sharks would block the first tank)
    if (typeof Expo !== 'undefined' && Expo.isOpen(gs) && k.pool.length < KEEP.POOL_CAP && f.def.rarity !== 'common' && !Keep.lockWhy(gs, id)) { Keep._prep(f, 'pool'); k.pool.push(f); v6t.pooled++; return; }
    sellFish(f);
  }
  function emptyBasket() { const b = gs.basket.splice(0); for (const f of b) place(f); }
  function sellStacks() { /* V6-T: the stack (功能鱼) system is gone */ }
  /** Sell fully grown (精品) tank fish that are not breeding stock — a reasonable player cashes them in. */
  // V5-I market timing: a player who reads 龟婆婆's forecast cashes a grown fish on a good day (market ×1.2+, or the
  // harbor stall on a Saturday), and only lets one go on a poor day after holding it a week
  function cashGrown() {
    let n = 0;
    for (const f of gs.tankFish.slice()) {
      if (n >= (NONEW ? 3 : 4)) break;
      if (breedStock.has(f.id) || (f.age || 0) < GROWTH_STAGES[3].minAge) continue;
      if (f._simFav) continue; // the favourites (named, petted) stay
      if (gs.tankFish.length <= 4) break;
      if (!NONEW) {
        const eff = getMarketFactor(f.type) * (harborOpen() ? harborMult(f.type) : 1);
        f._simGrownDay = f._simGrownDay || gs.clock.day;
        if (eff < 1.2 && gs.clock.day - f._simGrownDay < 7) { v5.hold++; continue; }
      }
      gs.tankFish.splice(gs.tankFish.indexOf(f), 1); sellFish(f); n++;
    }
    // V6-T: grown big-tank fish are cashed the same way once the tank is full (keeps room for new catches / fry)
    if (typeof Keep !== 'undefined') for (const id of Object.keys(KEEP_TANKS)) {
      if (!Keep.built(gs, id)) continue;
      const L = Keep.fishIn(gs, id);
      for (const f of L.slice()) {
        if (L.length < Keep.cap(gs, id) - 1) break;
        if (breedStock.has(f.id) || (f.age || 0) < GROWTH_STAGES[3].minAge) continue;
        const eff = getMarketFactor(f.type);
        f._simGrownDay = f._simGrownDay || gs.clock.day;
        if (!NONEW && eff < 1.2 && gs.clock.day - f._simGrownDay < 7) continue;
        L.splice(L.indexOf(f), 1); sellFish(f); v6t.bigSold++;
      }
    }
  }

  /* ---------- shop ---------- */
  const SHOP = id => SHOP_ITEMS.find(i => i.id === id);
  function buy(id, cat) {
    const it = SHOP(id); if (!it) return false;
    if ((inv()[id] || 0) >= it.maxOwn || gs.coins < it.price) return false;
    as(cat, () => { gs.coins -= it.price; }); inv()[id] = (inv()[id] || 0) + 1;
    day.bought.push(it.name);
    return true;
  }
  const GEAR_PLAN = ['hook_sharp', 'braided_line', 'smooth_reel', 'carbon_rod', 'tank_light', 'rare_rod', 'glow_bait', 'dive_suit1',
    'tank_light', 'deluxe_tank', 'alloy_rod', 'titan_line', 'pro_reel', 'dive_lamp', 'big_net', 'tank_light', 'dive_suit2', 'master_rod', 'dive_suit3', 'legend_rod'];
  function nextGear() {
    const counts = {};
    for (const id of GEAR_PLAN) {
      counts[id] = (counts[id] || 0) + 1;
      if ((inv()[id] || 0) >= counts[id]) continue;
      if (/^dive_/.test(id) && id !== 'dive_basic' && !has('dive_basic')) continue;
      if (id === 'dive_lamp' || id === 'big_net') { if (!has('dive_basic')) continue; }
      return id;
    }
    return null;
  }
  function placeDecor(id) { const t = gs.tank; t.decor.push({ id, x: 0.08 + R() * 0.84, y: R(), flip: R() < 0.5, scale: 1 }); }
  function shop(reserve) {
    // consumables first
    const food = inv().fish_food || 0; if (food < 4) for (let i = food; i < 6; i++) buy('fish_food', 'food');
    // gear: one tier at a time, when it leaves the reserve intact
    for (let k = 0; k < 3; k++) {
      const id = nextGear(); if (!id) break;
      if (gs.coins - SHOP(id).price < reserve) break;
      buy(id, 'gear');
    }
    // decor: spend up to 35% of what is left above the reserve on the best beauty per coin
    let budget = Math.max(0, (gs.coins - reserve) * 0.35);
    for (let k = 0; k < 4; k++) {
      const opts = SHOP_ITEMS.filter(i => i.category === 'tank' && DECOR_DEFS[i.id] && (inv()[i.id] || 0) < i.maxOwn && i.price <= budget);
      if (!opts.length) break;
      opts.sort((a, b) => (DECOR_DEFS[b.id].beauty / b.price) - (DECOR_DEFS[a.id].beauty / a.price));
      const it = opts[0];
      if (buy(it.id, 'decor')) { placeDecor(it.id); budget -= it.price; } else break;
    }
  }

  /* ---------- V4-B public aquarium ---------- */
  // A reasonable owner: opens as soon as it can (keeping a reserve), re-arranges with 一键布展 every evening,
  // and buys the cheapest affordable expansion while a healthy buffer stays in the bank (≤ 2 a day).
  function expoPlay(reserve) {
    if (typeof Expo === 'undefined') return;
    const e = Expo.ensure(gs);
    if (!e.open) {
      if (Expo.canOpen(gs) && gs.coins >= EXPO.OPEN_COST + reserve + 500) { as('expo', () => Expo.openAquarium(gs)); day.bought.push('水族馆开张'); }
      return;
    }
    Expo.autoArrange(gs, { keepThemes: true });
    for (let k = 0; k < 2; k++) {
      const opts = [];
      const hc = Expo.nextHallCost(gs); if (hc != null) opts.push({ cost: hc, go: () => Expo.buyHall(gs), name: '新展厅' });
      e.halls.forEach((h, i) => { const c = Expo.setCost(h); if (c != null && h.fish.length >= 3) opts.push({ cost: c, go: () => Expo.buySet(i, gs), name: '布景' }); });
      for (const kind of ['shop', 'cafe']) { const c = Expo.upCost(kind, gs); if (c != null) opts.push({ cost: c, go: () => Expo.buyUp(kind, gs), name: kind === 'shop' ? '纪念品店' : '咖啡馆' }); }
      const rn = Expo.nextReno && Expo.nextReno(gs); if (rn && rn.ready) opts.push({ cost: rn.cost, go: () => Expo.buyReno(gs), name: '装修' + rn.name }); // V4-I
      if (typeof Keep !== 'undefined') for (const id of Object.keys(KEEP_TANKS)) { // V6-T: a big tank once fish wait for it (or it is nearly full)
        if (KEEP_TANKS[id].small) continue; // (smallTanks() handles 水草缸 / 珊瑚礁缸)
        const bc = Keep.nextCost(gs, id); if (bc == null || Keep.lockWhy(gs, id)) continue;
        const waiting = Keep.pool(gs).filter(f => Keep.tankOf(f) === id).length;
        if (Keep.built(gs, id) ? Keep.fishIn(gs, id).length >= Keep.cap(gs, id) - 1 : waiting >= 1) opts.push({ cost: bc, go: () => { Keep.build(gs, id); v6t.built = v6t.built || {}; if (!v6t.built[id]) v6t.built[id] = gs.clock.day; if (!v6t.builtDay) v6t.builtDay = gs.clock.day; }, name: KEEP_TANKS[id].name });
      }
      opts.sort((a, b) => a.cost - b.cost);
      const o = opts[0]; if (!o || gs.coins - o.cost < reserve + 1500) break;
      if (o.cost >= 20000 && gs.coins < o.cost * 1.3 + 3000) break; // V4-I: the late big-ticket items only when comfortably flush
      as('expo', () => o.go()); day.bought.push(o.name);
    }
    Expo.autoArrange(gs, { keepThemes: true });
  }
  /** V6-T: 水草缸 / 珊瑚礁缸 — cheap early tanks, built (and upgraded) once the home tank is full and the money is there. */
  function smallTanks(reserve) {
    if (typeof Keep === 'undefined' || !gs.story?.done) return;
    for (const id of Object.keys(KEEP_TANKS).filter(i => KEEP_TANKS[i].small)) {
      const c = Keep.nextCost(gs, id); if (c == null || Keep.lockWhy(gs, id)) continue;
      const want = Keep.built(gs, id) ? Keep.fishIn(gs, id).length >= Keep.cap(gs, id) : gs.tankFish.length >= tankCap() - 1;
      if (want && gs.coins - c >= reserve + 300) { as('expo', () => Keep.build(gs, id)); v6t.built = v6t.built || {}; if (!v6t.built[id]) v6t.built[id] = gs.clock.day; day.bought.push(KEEP_TANKS[id].name); }
    }
  }
  function fishShow() {
    if (typeof FishShow === 'undefined') return;
    const c = FishShow.current();
    if (c.regOpen && (!c.entry || c.entry.entries.length < FISHSHOW.maxEntries)) {
      const el = FishShow.eligible(gs).map(f => ({ f, s: FishShow.judge(f) })).sort((a, b) => b.s.total - a.s.total).slice(0, FISHSHOW.maxEntries);
      for (const x of el) as('expo', () => FishShow.enter(x.f.id, gs));
    }
    if (c.today && c.entry && c.entry.entries.length && !c.entry.judged) {
      const res = FishShow.compute(c.year, gs);
      if (res.mine.length) { as('expo', () => FishShow.settle(res, gs)); day.show = res.rank; }
    }
  }

  /* ---------- breeding ---------- */
  const brRoom = () => gs.breedRoom || (gs.breedRoom = { fishA: null, fishB: null, eggs: [], fry: [] });
  function choosePair() {
    const F = (typeof Keep !== 'undefined' ? Keep.breedList(gs) : gs.tankFish.filter(f => f.def.tankable)).filter(mature); // V6-T: + big tank
    const c6 = gs.story?.ch6;
    const pairs = [];
    for (const a of F) for (const b of F) {
      if (a === b || a.gender !== 'M' || b.gender !== 'F') continue;
      if (typeof Keep !== 'undefined' && Keep.pairBlock(a, b, gs)) continue; // V6-T
      let s = (keepScore(a) + keepScore(b)) / 2;
      const key = `${Math.min(a.type, b.type)}-${Math.max(a.type, b.type)}`;
      const res = BREED_CHART[key];
      if (res && FISH_TYPES[res]) s = Math.max(s, FISH_TYPES[res].basePrice * 1.2);
      if (a.type === b.type) s *= 1.15;
      // V5-G: a player who has seen 「纯血」 on the card keeps a line going (same species + pattern), more so the deeper it is
      if (!NONEW && typeof Bloodline !== 'undefined' && a.type === b.type) { const k = Bloodline.key(a); if (k && k === Bloodline.key(b)) s *= 1.2 + 0.25 * Math.max(Bloodline.depth(a), Bloodline.depth(b)); }
      const g = Math.max(a.generation || 1, b.generation || 1);
      s *= 1 + 0.15 * (g - 1);
      if (c6 && c6.stage === 'quest') {
        const rec = Chapter6.recipe({ fishA: a, fishB: b });
        if (rec.ok) s += 1e6;
        else if ([8, 9].includes(a.type) && a.type === b.type) s += 1e4 * g; // grow a 3rd-generation line
      }
      pairs.push({ a, b, s });
    }
    pairs.sort((x, y) => y.s - x.s);
    return pairs[0] || null;
  }
  function manageBreeding() {
    if (!gs.story?.done) return;
    const br = brRoom();
    // swap out a pair that has laid twice, or when a better recipe pair appears
    const best = choosePair();
    const better = best && br.fishA && br.fishB && best.s > 1e5 && !Chapter6.recipe(br).ok;
    if ((br.fishA && br.fishB && (br._clutches || 0) >= 2) || better) {
      as('other', () => { Game.returnFromBreedRoom('a'); Game.returnFromBreedRoom('b'); });
      br._clutches = 0;
    }
    if (!br.fishA && !br.fishB) {
      const p = choosePair();
      if (p) {
        const T = typeof Keep !== 'undefined' ? Keep.breedList(gs) : gs.tankFish.filter(f => f.def.tankable); // V6-T
        const ia = T.indexOf(p.a), ib = T.indexOf(p.b);
        Game.moveToBreedRoom(ia, ib);
        br._clutches = 0;
        if (!day.firstPairDay) day.firstPairDay = gs.clock.day;
      }
    }
    // raise fry worth raising
    const ch2open = !Chapter2.done();
    const c6 = gs.story?.ch6;
    for (let i = (br.fry || []).length - 1; i >= 0; i--) {
      const fry = br.fry[i], def = FISH_TYPES[fry.type];
      const quest = ch2open || fry.legend || def.rarity === 'legendary' || (c6 && c6.stage === 'quest' && [8, 9].includes(fry.type));
      const vm = Genetics2.valueMultiplier(fry.genes);
      let pure = false; try { pure = !NONEW && typeof Bloodline !== 'undefined' && Bloodline.depth(fry) >= 2; } catch (e) { /* */ } // V5-G: a pure line is worth raising
      const worth = quest || pure || def.rarity === 'rare' || (def.basePrice * vm >= 30);
      if (!worth) { br.fry.splice(i, 1); continue; } // let it go to the river
      if (gs.basket.length >= 8) emptyBasket();
      const need = 5 - (fry.fedCount || 0);
      while ((inv().brine_shrimp || 0) < need && buy('brine_shrimp', 'food')) { /* */ }
      if ((inv().brine_shrimp || 0) < need) continue;
      for (let k = 0; k < need; k++) Game.feedFry(i);
      if (!day.firstBredDay) day.firstBredDay = gs.clock.day;
    }
    // babies: fill the lab / keep the best / sell the rest
    for (const f of gs.basket.slice()) {
      if (f.generation > 1) { day.maxGen = Math.max(day.maxGen || 1, f.generation); if (c6 && [8, 9].includes(f.type)) breedStock.add(f.id); }
    }
  }

  /* ---------- lab commissions ---------- */
  function doLab() {
    if (!gs.story?.done) return;
    if (Chapter2.stage() === 'invited') Chapter2.visit();
    let quests = []; try { quests = Lab.ensure(gs); } catch (e) { return; }
    for (const q of quests) {
      if (q.done) continue;
      const c = Lab.candidates(q, gs).find(x => x.ok);
      if (!c) continue;
      if (breedStock.has(c.f.id) && !q.tut) continue;
      as('lab', () => Lab.submit(q.id, c.f.id));
      if (q.tut && Chapter2.stage() !== 'done') as('chapter', () => Chapter2.complete());
    }
  }

  /* ---------- chapters ---------- */
  function chapters() {
    as('chapter', () => {
      try { Chapter2.maybeInvite(); } catch (e) { /* */ }
      try { StoryChapters.check(); } catch (e) { /* */ }
      try { Chapter4.maybeStart(); } catch (e) { /* */ }
    });
    closeModals();
    const st = gs.story || {};
    // ch3: talk to the captain, pay in instalments, gift a fish, launch
    const c3 = st.ch3;
    if (c3 && c3.stage === 'invited') c3.stage = 'repair';
    if (c3 && c3.stage === 'repair') {
      const owe = CH3_REPAIR.coins - (c3.paid || 0);
      const n = Math.min(owe, Math.max(0, Math.floor(gs.coins - 60)));
      if (n > 0) as('repair', () => { gs.coins -= n; c3.paid = (c3.paid || 0) + n; });
      if (!c3.gift) { c3.gift = true; }
      Chapter3.checkReady();
    }
    if (c3 && c3.stage === 'ready' && !(ch3By && gs.clock.day < ch3By)) as('chapter', () => Chapter3.complete()); // V7-G --ch3by
    // ch5: the challenge, then contest night
    const c5 = st.ch5;
    if (c5 && c5.stage === 'invited') { c5.stage = 'challenged'; c5.contestDay = gs.clock.day + CH5_CONTEST.days; c5.round = 1; }
    // ch6: the otter's intro
    const c6 = st.ch6;
    if (c6 && c6.stage === 'invited') { c6.stage = 'quest'; c6.pages = CH6_DIARY_PAGES.map(p => p.id); }
    if (c6 && c6.stage === 'quest') Chapter6.evalSteps();
    if (ch6By && c6 && c6.stage !== 'done' && gs.clock.day >= ch6By) { c6.stage = 'done'; c6.doneDay = gs.clock.day - 1; day.ch6forced = true; }
    if (c6 && c6.stage === 'grown') { c6.letter = c6.credits = true; as('chapter', () => Chapter6.finish()); } // letter + credits read
    // V3-H chapter 7: logbook → turtle → night catches → 1200-coin supplies → voyage → beat the rival
    if (typeof Chapter7 !== 'undefined') {
      try { Chapter7.maybeStart(); } catch (e) { /* */ }
      const c7 = st.ch7 || gs.story?.ch7;
      if (c7) {
        if (!day.ch7Seen) day.ch7Seen = c7.stage;
        if (c7.stage === 'invited') Chapter7.intro();
        if (c7.stage === 'quest' && !c7.prog.turtle) Chapter7.turtle();
        if (c7.stage === 'quest' && !c7.prog.supply) {
          const bars = SHOP('energy_bar').price * Math.max(0, CH7_CFG.supplyBars - (inv().energy_bar || 0));
          if (gs.coins >= CH7_CFG.supplyCoins + bars + 60) {
            while ((inv().energy_bar || 0) < CH7_CFG.supplyBars && buy('energy_bar', 'supply')) { /* */ }
            as('supply', () => Chapter7.supply());
            if (c7.prog.supply) day.ch7Supply = true;
          }
        }
        if (c7.stage === 'quest' && c7.prog.supply && !c7.prog.met) Chapter7.meet();
        if (c7.stage === 'ready') as('chapter', () => Chapter7.report());
      }
    }
    // V3-H chapter 8: otter's brief → night dive + deep photo + 3 diary pages → meet 老墨 at night → the glowing fish
    if (typeof Chapter8 !== 'undefined') {
      try { Chapter8.maybeStart(); } catch (e) { /* */ }
      const c8 = gs.story?.ch8;
      if (c8) {
        if (c8.stage === 'invited') Chapter8.intro();
        if (c8.stage === 'quest') { Chapter8.evalSteps(); if (!c8.prog.mo && c8.prog.nightdive && V3HStory.night()) Chapter8.meetMo(); }
        if (c8.stage === 'finale') { c8.cine = c8.talk = c8.letter = true; as('chapter', () => Chapter8.finish()); }
      }
    }
    // V5-I chapter 9: 老墨's second logbook → 3 catches on the 极光海域 route → the otter's hydrophone (lab) → a night
    // catch there plays the song → report at the dock. Chapter 10: brief → 龟婆婆 → 3000 coins + 5 energy bars → sail
    // (the final 巨物战 at night, see ch10Sail).
    if (typeof Chapter9 !== 'undefined') {
      as('chapter', () => { try { Chapter9.maybeStart(); Chapter10.maybeStart(); } catch (e) { /* */ } });
      const c9 = gs.story?.ch9;
      if (c9) {
        if (c9.stage === 'invited') as('chapter', () => Chapter9.intro());
        if (c9.stage === 'quest' && c9.prog.aurora && !c9.prog.otter) Chapter9.otter();
        if (c9.stage === 'quest' && c9._songPending && !c9.prog.song) Chapter9.song();
        if (c9.stage === 'quest') Chapter9.evalSteps();
        if (c9.stage === 'ready') as('chapter', () => Chapter9.report());
      }
      const c10 = gs.story?.ch10;
      if (c10) {
        if (c10.stage === 'invited') as('chapter', () => Chapter10.intro());
        if (c10.stage === 'quest' && !c10.prog.turtle) Chapter10.turtle();
        if (c10.stage === 'quest' && !c10.prog.supply) {
          const bars = SHOP('energy_bar').price * Math.max(0, CH10_CFG.supplyBars - (inv().energy_bar || 0));
          if (gs.coins >= CH10_CFG.supplyCoins + bars + 200) {
            while ((inv().energy_bar || 0) < CH10_CFG.supplyBars && buy('energy_bar', 'supply')) { /* */ }
            as('supply', () => Chapter10.supply());
          }
        }
        if (c10.stage === 'finale') { c10.cine = c10.talk = c10.letter = c10.end = true; as('chapter', () => Chapter10.finish()); }
      }
    }
    closeModals();
  }
  /** Chapter 10's voyage: the evening it is ready, sail and fight 鲸歌鱼 (the real 巨物 fight model); retry another day. */
  function ch10Sail() {
    if (typeof Chapter10 === 'undefined' || !Chapter10.canSail()) return;
    const c10 = gs.story.ch10; c10.tries = (c10.tries || 0) + 1;
    advance(Math.max(0, CH10_CFG.minute - minute()));
    const def = FISH_TYPES[CH10_CFG.legend], zone = FISHING_ZONES.find(z => z.id === 'polar');
    const fish = FishingScene.prototype._makeFish.call(fakeScene(zone), def, 0.9);
    const fo = fightOutcome(fishFightProfile(def), getFishingGear(gs), 'good', fish);
    advance(fo.t + 20);
    day.ch10Try = fo.res;
    if (fo.res === 'land') {
      const sc = fakeScene(zone); sc._fightGrade = 'good'; gs.currentZone = 'polar';
      as('chapter', () => FishingScene.prototype._commitCatch.call(sc, fish));
      gs.currentZone = gs.unlockedZones.includes('polar') ? 'polar' : 'river';
      chapters();
    }
  }
  function contestNight() {
    const c5 = gs.story?.ch5; if (!c5 || c5.stage !== 'challenged' || c5.contestDay !== gs.clock.day) return;
    const you = Chapter5.scores(gs), rival = Chapter5.rival(c5.round);
    if (you.total >= rival.total) Chapter5.win({ you, rival }); else { c5.round++; c5.contestDay = gs.clock.day + CH5_CONTEST.days; }
    day.contest = `${you.total}:${rival.total}`;
    closeModals();
  }
  const chapterNo = () => {
    const st = gs.story || {};
    if (st.ch10?.stage === 'done') return 10.9; if (st.ch10) return 10; if (st.ch9?.stage === 'done') return 9.9; if (st.ch9) return 9; // V5-I
    if (st.ch8?.stage === 'done') return 8.9; if (st.ch8) return 8;
    if (st.ch7?.stage === 'done') return 7.9; if (st.ch7) return 7;
    if (st.ch6?.stage === 'done' || st.ch6?.stage === 'grown') return 6.9;
    if (st.ch6) return 6; if (st.ch5?.stage === 'done') return 5.9; if (st.ch5) return 5;
    if (st.ch4?.stage === 'done') return 4.9; if (st.ch4) return 4; if (st.ch3?.stage === 'done') return 3.9; if (st.ch3) return 3;
    if (st.ch2?.stage === 'done') return 2.9; if (st.ch2) return 2; if (st.done) return 1.9; return 1;
  };

  /* ---------- diving ---------- */
  const SUIT_IDS = ['dive_basic', 'dive_suit1', 'dive_suit2', 'dive_suit3'];
  const suit = () => { let s = null; for (let i = 0; i < SUIT_IDS.length; i++) if (has(SUIT_IDS[i])) s = DIVE_SUITS[i]; return s; };
  const diveStats = { dives: 0, chests: 0 };
  const chestDays = typeof DIVE_LOOT === 'object' ? DIVE_LOOT.chestDays : 3, clamDays = typeof DIVE_LOOT === 'object' ? DIVE_LOOT.clamDays : 2;
  // V4-BUB / V5-O 泡泡网: 鲸婆婆's quest (free the calf in 开放海洋 → 5 reef photos → show her) is played by steering
  // the next dive there; once learned, each dive bubbles one fragile camera creature home (young, wild-sized, +20 %) and
  // wraps some net fish in bubbles (+20 %); uncommon+ fish wriggle and the player's 补吹一口 seals ~85 % of them.
  const BUBSIM = typeof BubbleSkill !== 'undefined' && typeof BUB !== 'undefined';
  function bubbleZone() {
    if (!BUBSIM || !gs.unlockedZones.includes('ocean')) return null;
    const b = BubbleSkill.st(gs);
    if (b.stage === 'none' || b.stage === 'show' || b.stage === 'spiral') return 'ocean';
    if (b.stage === 'photos') return gs.unlockedZones.includes('tropical') && R() < 0.5 ? 'tropical' : 'coastal';
    return null;
  }
  function bubbleStep(z) {
    const b = BubbleSkill.st(gs);
    if (z === 'ocean' && b.stage === 'none') { b.stage = 'photos'; b.rescued = true; }
    else if (z === 'ocean' && b.stage === 'show') { b.stage = 'done'; b.unlocked = true; b.lv = Math.max(1, b.lv); v5.bubbleDay = v5.bubbleDay || gs.clock.day; }
    else if (z === 'ocean' && b.stage === 'spiral') { b.stage = 'master'; b.lv = 3; }
  }
  function dive(forceZone) {
    const S = suit(); if (!S || gs.stamina < DIVE_COST.stamina + 10) return false;
    const d = diveData(gs);
    forceZone = forceZone || bubbleZone();
    emptyBasket(); // room in the basket: nothing is sold during the dive, so the coin change below is the chests' own
    const c0 = gs.coins;
    // pick the zone with the most closed chests the suit can reach (fragments first)
    let best = null;
    for (const z of gs.unlockedZones) {
      const Z = DIVE_ZONES[z]; if (!Z) continue;
      const frag = DIVE_DIARY.filter(x => x.zone === z && !d.frags.includes(x.id) && x.y <= S.depth).length;
      const W = Z.w, nChest = 4 + Math.round(W / 1500);
      let closed = 0;
      for (let i = 0; i < nChest; i++) { const od = d.opened[`${z}:c${i}`]; if (od == null || gs.clock.day - od >= chestDays) closed++; }
      const sc = frag * 100 + closed + FISHING_ZONES.findIndex(q => q.id === z) * 0.3 + (z === forceZone ? 1e4 : 0);
      if (!best || sc > best.sc) best = { z, sc, nChest };
    }
    if (!best) return false;
    const z = best.z, Z = DIVE_ZONES[z];
    gs.stamina -= DIVE_COST.stamina; d.dives++; diveStats.dives++;
    advance(DIVE_COST.minutes + 3);
    const lamp = has('dive_lamp') ? 1 : 0;
    const chestsPerDive = Math.round(S.o2 / 20) + lamp; // a careful diver opens ~3 chests on 60 s of air
    const fake = { gs, world: { zone: z }, stats: { chests: 0 }, cat: { vx: 0, vy: 0 }, _floater() {}, _sparkle() {}, _sandPuff() {}, _foundFragment() {} };
    let opened = 0;
    for (let i = 0; i < best.nChest && opened < chestsPerDive; i++) {
      const key = `${z}:c${i}`, od = d.opened[key];
      if (od != null && gs.clock.day - od < chestDays) continue;
      const y = Math.min(S.depth, Z.floor) * U(0.7, 1);
      as('dive', () => DiveScene.prototype._openChest.call(fake, { key, kind: 'chest', y, x: 0 }));
      opened++; diveStats.chests++;
    }
    for (let i = 0; i < 3; i++) { const key = `${z}:s${i}`, od = d.opened[key]; if (od != null && gs.clock.day - od < clamDays) continue; as('dive', () => DiveScene.prototype._openChest.call(fake, { key, kind: 'clam', y: Z.floor * 0.8, x: 0 })); }
    for (const fr of DIVE_DIARY.filter(x => x.zone === z && x.y <= S.depth && !d.frags.includes(x.id))) {
      as('dive', () => { gs.coins += 30; }); d.frags.push(fr.id); GameBus.emit('dive:fragment', fr.id);
    }
    // the net: a few small fish (V4-BUB: bubbles share the bag; once learned the bag fills up, one slot can hold a
    // fragile camera creature, and some small fish ride home in bubbles)
    const net = has('big_net') ? 5 : 3, pool = Z.net, bub = BUBSIM && BubbleSkill.unlocked(gs) ? BubbleSkill.lv(gs) : 0;
    const take = [];
    if (bub) {
      const bigs = Z.photo.filter(id => FISH_TYPES[id] && FISH_TYPES[id].size.w < 110 && FISH_TYPES[id].rarity !== 'legendary' && (typeof FISH_INFO === 'undefined' || !FISH_INFO[id] || typeof fishAvailable !== 'function' || fishAvailable(id, fishSpawnContext(z))));
      if (bigs.length && R() < 0.9) take.push({ id: bigs[Math.floor(R() * bigs.length)], big: true, bubbled: true });
    }
    const nNet = bub ? net : Math.round(net * 0.8);
    while (take.length < nNet) take.push({ id: pool[Math.floor(R() * pool.length)], bubbled: bub > 0 && R() < (bub >= 2 ? 0.6 : 0.4) });
    for (const t of take) {
      const f = new Fish(t.id, 'wild'); f.age = 0; f._simDive = true;
      if (t.big) { f.level = 1; f.birthScale = 0.58 + R() * 0.28; } // js/bubble_skill.js _bubPop (V4-I)
      if (t.bubbled) { // V6-T: (no stack fish)
        const win = BUB.strug && BUB.strug[f.def.rarity]; // (no struggle before V5-O)
        if (win && R() > 0.85) continue; // it wriggled free
        f.bubbled = true; BubbleSkill.addCatch(1); diveStats.bubbled = (diveStats.bubbled || 0) + 1; if (t.big) diveStats.big = (diveStats.big || 0) + 1;
        if (BubbleSkill.st(gs).stage === 'spiral' && R() < 0.5) bubbleStep('ocean'); // 鲸婆婆 teaches the spiral on a later ocean dive
      }
      FishingScene.prototype._commitCatch.call({ gs, _fightGrade: 'dive', zone: FISHING_ZONES.find(q => q.id === z) }, f);
      diveStats.value = (diveStats.value || 0) + getSellPrice(f); // V6-T: (no stack fish)
      if (gs.basket.length >= 8) emptyBasket();
      f.scene = 'basket'; gs.basket.push(f);
    }
    bubbleStep(z);
    // photos: first-ever photos give exploration score
    // (v3: the dive spawns 3 of the site's big creatures, a legendary one only 35 % of the time)
    const bigPool = Z.photo.slice(), seen = [];
    for (let i = 0; i < 3 && bigPool.length; i++) { const id = bigPool.splice(Math.floor(R() * bigPool.length), 1)[0]; if (FISH_TYPES[id]?.rarity === 'legendary' && R() > 0.35) continue; seen.push(id); }
    // V7-G: the diver style photographs everything it meets — the small net fish too
    if (style === 'diver') for (const id of Z.net) if (!seen.includes(id) && FISH_TYPES[id]) seen.push(id);
    gs.currentZone = z;
    const PH = typeof V7G !== 'undefined' ? V7G.SCORE : { photoFirst: 25, photoRepeat: 5 }; // the game's own values (DiveScene#_snap)
    d.photos = d.photos || {};
    for (const t of seen) {
      const firstEver = !d.photos[t] && !gs.collection[t];
      d.photos[t] = (d.photos[t] || 0) + 1;
      Game._addScore(firstEver ? PH.photoFirst : PH.photoRepeat); // once per species per dive
      if (!gs.collection[t]) gs.collection[t] = 1; // a photo fills the codex page
      try { GameBus.emit('dive:photo', t, true); } catch (e) { /* */ }
    }
    diveStats.photos = (diveStats.photos || 0) + seen.length;
    if (typeof Chapter8 !== 'undefined' && Chapter8.s && Chapter8.s.stage === 'quest' && V3HStory.night()) Chapter8.latch('nightdive', '');
    diveStats.stamina = (diveStats.stamina || 0) + DIVE_COST.stamina; diveStats.coins = (diveStats.coins || 0) + Math.max(0, gs.coins - c0); // chests + fragments (fish: diveStats.value)
    closeModals();
    return true;
  }

  /* ---------- V3-E trolling: the real Trolling#update stepped headlessly ---------- */
  const OFF = typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(z => z.id === 'offshore');
  let trollScene = null;
  function trollReady() {
    if (!OFF || typeof Trolling === 'undefined' || !gs.unlockedZones.includes('offshore')) return false;
    try { if (Trolling.closed()) return false; } catch (e) { /* */ }
    return gs.coins >= TROLL_COST.coins + 40 && gs.stamina > TROLL_COST.stamina + 0.2 * gs.maxStamina;
  }
  /* ---------- V4-A: 小鲸号 upgrades + voyage routes ---------- */
  const BOATSIM = typeof Boat !== 'undefined' && typeof Voyage !== 'undefined';
  let routeFor = null;
  if (BOATSIM) routeFor = T => { // the farthest open route this trip can afford (fuel, stamina, night lights)
    const b = Boat.ensure(gs); let pick = 'offshore';
    for (const r of VOYAGE_ROUTES) {
      if (!b.unlocked.includes(r.id) || Voyage.nightBlock(r, gs)) continue;
      const c = Voyage.cost(r, gs); if (gs.coins >= c.coins + 400 && gs.stamina > c.stamina + 0.2 * gs.maxStamina) pick = r.id;
    }
    b.route = pick; void T;
  };
  /** Buys the cheapest next upgrade while the player stays comfortably flush (keeps ~40 % + 1500 in hand). */
  function boatShop() {
    if (!BOATSIM || !Boat.repaired(gs)) return;
    for (let n = 0; n < 4; n++) {
      let best = null;
      for (const k of BOAT_UP_KEYS) { const c = Boat.nextCost(k, gs); if (c != null && (!best || c < best.c)) best = { k, c }; }
      if (!best || gs.coins < best.c * 1.4 + 1500) break;
      let ok = false; as('boat', () => { ok = Boat.buy(best.k); });
      if (!ok) break;
      day.bought.push(`${BOAT_UPGRADES[best.k].name}${Boat.lv(best.k, gs)}`);
    }
    // V4-I: once the boat is maxed, now and then a paint or a flag when very flush (one a day, cheapest first)
    if (Boat.total(gs) >= Boat.maxTotal() && typeof BOAT_FLAGS !== 'undefined') {
      const b = Boat.ensure(gs), opts = [];
      for (const P of BOAT_PAINTS) if (!b.paints.includes(P.id) && !Boat.lockOf(P, gs)) opts.push({ c: P.cost, go: () => Boat.buyPaint(P.id), name: '船漆' + P.name });
      for (const F of BOAT_FLAGS) if (!b.flags.includes(F.id) && !Boat.lockOf(F, gs)) opts.push({ c: F.cost, go: () => Boat.buyFlag(F.id), name: F.name });
      opts.sort((x, y) => x.c - y.c);
      const o = opts[0];
      if (o && gs.coins >= o.c * 2 + 8000) { let ok = false; as('boat', () => { ok = o.go(); }); if (ok) day.bought.push(o.name); }
    }
    Voyage.checkUnlocks(gs, true);
  }
  /** One run: fuel + stamina, ~70 s of cruising; each strike a human grabs ~88 % of the time, then the fight model. */
  function trollRun() {
    const sc = Game.fishing; if (!sc) return false;
    if (!trollScene) { sc.zone = OFF; sc.state = 'idle'; sc._ensureTroll(); if (!sc.W) { sc.W = 1280; sc.H = 800; } trollScene = sc; }
    sc._troll.env.ensure(getCurrentTimeOfDay(), getCurrentWeather(), sc.W, sc.H, 1); // the sea's geometry (no drawing)
    sc.zone = OFF; gs.currentZone = 'offshore'; sc.state = 'idle';
    const T = sc._troll;
    if (gs.basket.length >= 7) emptyBasket();
    if (routeFor && typeof Voyage !== 'undefined') routeFor(T); // V4-A: the farthest route the player can sail now
    const C = typeof T.cost === 'function' ? T.cost() : TROLL_COST;
    const c0 = gs.coins, s0 = gs.stamina;
    let ok = false; as('fuel', () => { ok = T.startRun(); });
    if (!ok) return false;
    const os = T._settle; if (os) T._settle = function (Rn) { let res; as('troll', () => { res = os.call(this, Rn); }); return res; }; // V4-A co-op bonus → 'troll'
    const rid = T.runRoute || 'offshore'; stats.troll.routes = stats.troll.routes || {}; stats.troll.routes[rid] = (stats.troll.routes[rid] || 0) + 1;
    stats.troll.runs++;
    const gear = getFishingGear(gs), dt = 1 / 15;
    T.speed = R() < 0.5 ? 0 : 1 + (R() < 0.3 ? 1 : 0); // mostly 慢/中, sometimes 快 for 旗鱼
    let t = 0, fightT = 0, value = 0;
    while (T.running && t < 240) {
      T.update(dt); sc.t += dt; t += dt;
      if (sc.particles && sc.particles.length > 200) sc.particles.length = 0;
      for (const r of T.rods) {
        if (r.st !== 'strike') continue;
        if (r.t < 0.5 + R() * 0.6) continue; // reaction time
        const f = r.fish; stats.troll.strikes++;
        if (R() > 0.9) { T._miss(r); continue; } // fumbled the grab
        r.fish = null; r.st = 'reset'; r.t = 0; r.bend = 0;
        const prof = f._prof || fishFightProfile(f.def), grade = R() < 0.3 ? 'perfect' : 'good';
        const fo = fightOutcome(prof, gear, grade, f); fightT += fo.t + (fo.boss ? 6 : 3);
        if (fo.res !== 'land') { spendK('lost', 4); continue; }
        spendK('land', 3 + 5 * Math.min(1, (f.birthScale - 0.35) / 0.55), sizeOf(f));
        const fake = { gs, zone: OFF, _fightGrade: grade, _floater() {}, _geo() { return {}; }, _trollMode: () => true, _troll: T };
        FishingScene.prototype._commitCatch.call(fake, f);
        stats.troll.lands++; value += getSellPrice(f); stats.troll.value = (stats.troll.value || 0) + getSellPrice(f);
        if (f.def.rarity === 'rare') stats.troll.rare = (stats.troll.rare || 0) + 1; if (f.def.rarity === 'legendary') stats.troll.legend = (stats.troll.legend || 0) + 1;
        f._simTroll = true;
        if (gs.basket.length >= 8) emptyBasket(); f.scene = 'basket'; f.age = 0; gs.basket.push(f); // V6-T: (no stack fish)
      }
    }
    if (T.running) T.endRun();
    if (os) T._settle = os;
    const bonus = T.last ? (T.last.bonus || 0) + (T.last.hold || 0) : 0; // V4-A 收购加价 / 冷藏舱
    value += bonus; stats.troll.value = (stats.troll.value || 0) + bonus; stats.troll.lastCost = C.coins;
    advance(t + fightT);
    const st = s0 - gs.stamina; stats.troll.stamina += st; stats.troll.coins += value - C.coins; stats.troll.mins += C.minutes + t + fightT;
    (stats.troll.log = stats.troll.log || []).push([Math.round(t), stats.troll.strikes, stats.troll.lands, Math.round(st), minute(), T.speed]);
    econ.zone.offshore = 0.8 * (econ.zone.offshore || 0) + 0.2 * (value - C.coins) / Math.max(1, st);
    closeModals();
    return true;
  }

  /* ---------- V3-G festivals ---------- */
  function festivalDay() {
    if (typeof GameEvents === 'undefined') return;
    const f = evToday().festival; if (!f) return;
    if (f.id === 'matsuri') {
      // 夏日祭: up to 3 scooping games a day (score: red 1 / calico 2 / black 3 pts; a decent player scores 3–11)
      while (GameEvents.matsuriPlaysLeft() > 0) {
        const score = Math.round(U(3, 11)), count = Math.max(1, Math.round(score / 1.7));
        GameEvents.matsuriResult(count, score);
        advance(20); day.scoop = (day.scoop || 0) + 1;
      }
    }
  }

  /* ---------- V3-H residents ---------- */
  function townVisit() {
    // V7-A: the player picks up today's beach finds (no stamina, a few minutes each; bottles hold a few coins)
    if (typeof V7Comb !== 'undefined' && !NONEW) { for (const sp of V7Comb.left()) { const r = as('comb', () => V7Comb.pick(sp.id)); if (r) { day.comb = (day.comb || 0) + 1; } } closeModals(); }
    if (typeof NPC === 'undefined' || typeof NpcArcs === 'undefined' || !gs.story?.done) return;
    for (const id of NpcArcs.ids()) {
      try { NPC.greet(id); NPC.talk(id); } catch (e) { /* */ }
      try { if (NpcArcs.next(id)?.ready) as('arcs', () => NpcArcs.play(id)); } catch (e) { /* */ }
    }
    closeModals();
  }
  /* ---------- V5-H harbor: a neighbourly player ---------- */
  // Stops by on market days and on ~60 % of other days (after the first trip): chats with whoever is out, gives two
  // neighbours a fish from the basket (a loved / liked species if there is one, else the cheapest), listens to any
  // heart event that is ready, eats at 酥饼's when tired (recipes from the heart events), and does the harbor's
  // 委托板 request on half the days. Invites a 5-heart neighbour to fish in the morning.
  function harborIntro() {
    if (NONEW || typeof Harbor === 'undefined' || !gs.story?.done) return false;
    const h = Harbor.ensure(gs);
    if (!h.intro && Harbor.introDue(gs)) { try { Harbor.playIntro(); } catch (e) { /* */ } if (h.intro) v5.introDay = gs.clock.day; }
    return !!h.intro;
  }
  function harborInvite() {
    if (!harborIntro()) return;
    const ok = HARBOR_IDS.filter(id => Harbor.canInvite(id).ok);
    if (!ok.length) return;
    const id = ok[Math.floor(R() * ok.length)];
    if (Harbor.invite(id)) { v5.comp[id] = (v5.comp[id] || 0) + 1; advance(10); }
  }
  function harborVisit() {
    if (!harborIntro()) return;
    const market = Harbor.isMarketDay();
    if (!market && R() > 0.6) return;
    v5.hbVisits++; advance(25);
    for (const id of HARBOR_IDS) { try { Harbor.greet(id); Harbor.talk(id); } catch (e) { /* */ } }
    // two gifts from the basket / stacks
    const present = HARBOR_IDS.filter(id => Harbor.present(id) && Harbor.c(id).giftDay !== Harbor.today());
    for (let k = 0; k < 2 && present.length; k++) {
      const id = present.splice(Math.floor(R() * present.length), 1)[0];
      const opts = Harbor.giftOptions(gs).filter(o => !o.item);
      if (!opts.length) break;
      const rank = o => ({ love: 0, like: 1, ok: 2, dislike: 9 }[Harbor.giftKind(id, o.val)]);
      const val = o => o.fish ? getSellPrice(o.fish) : (FISH_TYPES[o.val]?.basePrice || 1) * SELL_PRICE_MULT;
      opts.sort((a, b) => rank(a) - rank(b) || val(a) - val(b));
      const o = opts[0]; if (rank(o) > 2 || (rank(o) === 2 && val(o) > 60)) continue; // nothing suitable: no gift today
      v5.giftValue += val(o); v5.gifts++;
      Harbor.give(id, o.key);
    }
    // heart events
    for (const id of HARBOR_IDS) {
      if (!Harbor.eventReady(id)) continue;
      const n = Harbor.c(id).ev;
      as('harbor', () => Harbor.playEvent(id));
      if (Harbor.c(id).ev > n) (v5.events[id] = v5.events[id] || []).push(gs.clock.day);
      advance(8);
    }
    closeModals();
    // the 委托板 request of the day (half the days)
    if (R() < 0.5 && Harbor.unlocked(gs)) {
      try { const r = Harbor.dailyRequest(gs, gs.clock.day); if (r && !v5['req' + gs.clock.day]) { v5['req' + gs.clock.day] = 1; Harbor.addPts(r.npc, r.pts || 4, true); as('dailies', () => { gs.coins += r.coins || 0; }); v5.daily++; } } catch (e) { /* */ }
    }
    harborCook();
  }
  /** 酥饼's kitchen: eat when it lets the player fish again (stamina ≥ 30 below max). */
  function harborCook() {
    if (NONEW || typeof Harbor === 'undefined' || !gs.harbor || !gs.harbor.intro) return;
    for (const rid of ['pot', 'grill', 'soup']) {
      if (Harbor.mealsLeft() <= 0) break;
      const R0 = HARBOR_RECIPES[rid]; if (!gs.harbor.recipes.includes(rid)) continue;
      if (gs.maxStamina - gs.stamina < Math.min(30, R0.stamina * 0.6)) break;
      const s0 = gs.stamina, m0 = gs.maxStamina, ing = Harbor.ingredients(rid, gs);
      if (!ing) continue;
      const r = Harbor.cook(rid);
      if (r && r.ok) { v5.mealsN++; v5.mealStam += gs.stamina - s0; if (gs.maxStamina > m0) v5.pots++; advance(15); }
    }
  }
  /** Back from a trip (GameBus 'travel:home' in the game): the companion goes home; after the first trip the
   *  player stops by the harbor (cooking there can buy a second trip). */
  function endTrip(n) {
    if (gs.harbor && gs.harbor.companion) gs.harbor.companion = null;
    if (n === 1) harborVisit();
  }
  /* ---------- V5-G care: feeding / petting XP, favourites ---------- */
  // The game's own clock also hands every tank fish a trickle of XP each real second (js/game.js); a game day is
  // ~25 real minutes here. Feeding: each fish eats ~2 pellets a feed (BL cap 5 a day). Petting: the player's three
  // favourites (named, kept), 8 taps a day.
  const XP_SEC = typeof FISH_XP_PER_SEC === 'number' ? FISH_XP_PER_SEC : 0.025;
  function careXp(kind) {
    if (typeof Bloodline === 'undefined') return;
    if (kind === 'feed') { for (const f of gs.tankFish) for (let i = 0; i < 2; i++) Bloodline.onFeed(f); return; }
    if (kind === 'trickle') { for (const f of gs.tankFish) f.gainXp(XP_SEC * 25 * 60); return; }
    if (kind === 'pet' && !NONEW) {
      let favs = gs.tankFish.filter(f => f._simFav);
      if (favs.length < 3) for (const f of gs.tankFish.slice().sort((a, b) => keepScore(b) - keepScore(a))) { if (favs.length >= 3) break; if (!f._simFav) { f._simFav = gs.clock.day; f.nick = f.nick || 'fav'; favs.push(f); } }
      for (const f of favs) { f.tameness = Math.min(100, (f.tameness || 0) + 6); if (f.tameness >= 50) for (let i = 0; i < 8; i++) Bloodline.onPet(f); if (f.level >= 5 && !v5.lv5Day[f.id]) v5.lv5Day[f.id] = gs.clock.day - f._simFav; }
    }
  }
  function achievements() {
    try { gs.checkAchievements?.(); } catch (e) { /* */ }
    try { if (typeof V3HAch !== 'undefined') as('ach', () => V3HAch.unlock(gs)); } catch (e) { /* */ }
  }

  /* ---------- bounties ---------- */
  function claimBounties() {
    const orders = _getBounties(gs);
    orders.forEach((o, i) => { if (o.status === 'available') o.status = 'accepted'; });
    orders.forEach((o, i) => { if (o.status === 'complete') as('bounty', () => Game.claimBounty(i)); });
    const fb = _getFlashBounty(gs); if (fb && fb.status === 'complete') as('bounty', () => Game.claimFlashBounty());
  }

  /* ---------- the tank keeper ---------- */
  function tankChores() {
    if (!gs.tankFish.length) return;
    if (Aquarium.avgHunger(gs) > 30 && has('fish_food')) { inv().fish_food--; Aquarium.feedAll(AQ.FEED_PELLET * 1.6); Aquarium.today(gs).fed++; careXp('feed'); }
    if ((gs.tank.clean ?? 100) < 75 && gs.stamina > 20) { gs.stamina -= AQ.CLEAN_COST; gs.tank.clean = 100; }
  }
  /** Time spent at home looking at the tank: view-based growth, coin drops, the daily invader. */
  function watchTank(sec) {
    const td = Aquarium.today(gs);
    if (!growPerMin) for (const f of gs.tankFish) f.age = (f.age || 0) + sec * Aquarium.growthMult(f);
    let drops = 0;
    for (const f of gs.tankFish) {
      const m = f.mood ?? 65; if (m < 65) continue;
      drops += sec * (m - 60) / 40 / 75 * (({ common: 1, uncommon: 2, rare: 4, legendary: 8 }[f.def.rarity] || 1) + 0.3);
    }
    drops = Math.min(drops, AQ.DROP_CAP - (td.dropCoins || 0));
    if (drops > 0) { as('drops', () => { gs.coins += Math.round(drops); }); td.dropCoins += Math.round(drops); }
    if (!td.invaderTried && R() < 1 - Math.exp(-sec / 160)) { td.invaderTried = true; as('drops', () => { gs.coins += 8; }); }
  }

  /* ---------- the day ---------- */
  const rows = [];
  const firsts = {};
  const econ = { perStamina: 1, zone: {} };
  if (typeof GameEvents !== 'undefined') { const og = GameEvents.give.bind(GameEvents); GameEvents.give = rew => as('festival', () => og(rew)); }
  let lastLogin = 1;
  if (bench) return runBench();
  /** --bench: what a catch / a trolling run is worth in every zone, over random days of the year (fresh sale value). */
  function runBench() {
    day = { day: 0, bought: [] };
    const PRESETS = {
      early: ['hook_sharp', 'braided_line'],
      mid: ['hook_sharp', 'braided_line', 'smooth_reel', 'carbon_rod', 'rare_rod'],
      late: ['hook_sharp', 'braided_line', 'smooth_reel', 'carbon_rod', 'rare_rod', 'glow_bait', 'alloy_rod', 'titan_line', 'pro_reel', 'lucky_bait*3'], // chests hand out 幸运鱼饵
    };
    const out = {};
    gs.unlockedZones = FISHING_ZONES.map(z => z.id);
    if (!gs.story.done) { gs.story.done = true; }
    for (const [pk, items] of Object.entries(routesOnly ? {} : PRESETS)) { // --routes: only the V4-A voyage rows
      gs.inventory = {}; for (const it of items) { const [id, n] = it.split('*'); gs.inventory[id] = Number(n || 1); }
      const zones = FISHING_ZONES.map(z => z.id);
      for (const z of zones) {
        const acc = { n: 0, coins: 0, stamina: 0, mins: 0, rare: 0, legend: 0, boss: 0, bossWon: 0, runs: 0 };
        const N = z === 'offshore' ? 40 : 160;
        for (let i = 0; i < N; i++) {
          gs.clock.day = 1 + Math.floor(R() * 112); gs.clock.minute = 420 + Math.floor(R() * 840);
          gs.clock.wx = { today: Clock.rollFor(gs.clock.day), changeAt: null, changeTo: null, tomorrow: 'sunny' };
          if (typeof GameEvents !== 'undefined') { GameEvents._memo = null; }
          gs.basket = []; gs.stacks = {}; gs.stamina = gs.maxStamina = 400; gs.coins = 1e5;
          const m0 = gs.clock.minute, bf = stats.boss.fights, bw = stats.boss.won;
          let got = [];
          if (z === 'offshore') {
            if (typeof Trolling === 'undefined') break;
            try { if (Trolling.closed()) { i--; continue; } } catch (e) { /* */ }
            const L0 = stats.troll.lands, V0 = stats.troll.value || 0, r0 = stats.troll.rare || 0, l0 = stats.troll.legend || 0;
            if (!trollRun()) continue; acc.runs++;
            // count from the run's own tally (a run can fill the basket, which gets sold mid-run)
            acc.n += stats.troll.lands - L0; acc.coins += (stats.troll.value || 0) - V0 - (stats.troll.lastCost ?? TROLL_COST.coins);
            acc.rare += (stats.troll.rare || 0) - r0; acc.legend += (stats.troll.legend || 0) - l0; gs.basket = []; gs.stacks = {};
          } else {
            const f = oneCatch(z); if (f) got.push(f);
          }
          got = gs.basket.slice(); for (const [t, n] of Object.entries(gs.stacks || {})) for (let k = 0; k < n; k++) got.push({ def: FISH_TYPES[t], stack: true });
          for (const f of got) {
            acc.n++; acc.coins += f.stack ? f.def.basePrice * SELL_PRICE_MULT : getSellPrice(f);
            if (f.def.rarity === 'rare') acc.rare++; if (f.def.rarity === 'legendary') acc.legend++;
          }
          acc.stamina += 400 - gs.stamina; acc.mins += gs.clock.minute - m0 + (z === 'offshore' ? 0 : 0);
          acc.boss += stats.boss.fights - bf; acc.bossWon += stats.boss.won - bw;
        }
        gs.basket = []; gs.stacks = {};
        out[pk + ':' + z] = acc;
      }
    }
    if (BOATSIM) { // V4-A: voyage routes, late gear, the boat at the route's required levels and maxed
      gs.inventory = {}; for (const it of PRESETS.late) { const [id, n] = it.split('*'); gs.inventory[id] = Number(n || 1); }
      routeFor = null;
      const b = Boat.ensure(gs); b.unlocked = VOYAGE_ROUTES.map(r => r.id);
      for (const mode of ['req', 'max']) for (const r of VOYAGE_ROUTES) {
        b.lv = mode === 'max' ? { sonar: 3, cold: 4, tank: 3, light: 3 } : { sonar: 0, cold: 0, tank: 0, light: 0, ...Object.fromEntries(BOAT_UP_KEYS.filter(k => r.req[k]).map(k => [k, r.req[k]])) };
        b.route = r.id; stats.boss.by = {};
        const acc = { n: 0, coins: 0, stamina: 0, mins: 0, rare: 0, legend: 0, boss: 0, bossWon: 0, runs: 0 };
        for (let i = 0; i < 40; i++) {
          gs.clock.day = 1 + Math.floor(R() * 112); gs.clock.minute = 420 + Math.floor(R() * 840);
          gs.clock.wx = { today: Clock.rollFor(gs.clock.day), changeAt: null, changeTo: null, tomorrow: 'sunny' };
          if (typeof GameEvents !== 'undefined') { GameEvents._memo = null; }
          try { if (Trolling.closed() || Voyage.nightBlock(r, gs)) { i--; continue; } } catch (e) { /* */ }
          gs.basket = []; gs.stacks = {}; gs.stamina = gs.maxStamina = 400; gs.coins = 1e5;
          const m0 = gs.clock.minute, bf = stats.boss.fights, bw = stats.boss.won, L0 = stats.troll.lands, V0 = stats.troll.value || 0, r0 = stats.troll.rare || 0, l0 = stats.troll.legend || 0;
          if (!trollRun()) continue; acc.runs++;
          acc.n += stats.troll.lands - L0; acc.coins += (stats.troll.value || 0) - V0 - stats.troll.lastCost;
          acc.rare += (stats.troll.rare || 0) - r0; acc.legend += (stats.troll.legend || 0) - l0;
          acc.stamina += 400 - gs.stamina; acc.mins += gs.clock.minute - m0; acc.boss += stats.boss.fights - bf; acc.bossWon += stats.boss.won - bw;
        }
        acc.by = stats.boss.by; stats.boss.by = {}; // V4-I: 巨物 by species / source
        out[`boat-${mode}:@${r.id}`] = acc;
      }
      gs.basket = []; gs.stacks = {};
    }
    return { bench: out };
  }
  for (let d = 1; d <= days; d++) {
    day = { day: d, bought: [] };
    realMs = (d - 1) * 25 * 60000;
    // login streak: roughly two game days per real day
    const realDay = Math.floor((d - 1) / 2) + 1;
    if (d > 1 && realDay !== lastLogin) { lastLogin = realDay; const rw = LOGIN_REWARDS[(realDay - 1) % 7]; if (rw) { as('login', () => { gs.coins += rw.coins || 0; }); gs.pearls += rw.pearls || 0; if (rw.item) inv()[rw.item] = (inv()[rw.item] || 0) + 1; } }
    const coins0 = gs.coins;
    chapters();
    // morning at home
    advance(d === 1 ? 6 : 12);
    tankChores(); watchTank(TANK_VIEW_S * 0.4);
    manageBreeding(); emptyBasket();
    // out to town → dock → sea
    advance(15); claimBounties(); doLab(); chapters();
    festivalDay(); townVisit();
    careXp('pet'); harborInvite(); // V5-G / V5-H
    // fishing trips until ~20% stamina; a nap per trip; a dive every other day
    const isDiveDay = style === 'fisher' ? false : suit() && (style === 'diver' || d % 2 === 0 || !(diveData(gs).frags || []).length);
    let trips = 0;
    const maxTrips = style === 'breeder' ? 1 : 2; // V7-G: the breeder spends the afternoon with the tanks
    while (trips < maxTrips && gs.stamina > 0.2 * gs.maxStamina + 8 && minute() < 1260) {
      trips++;
      const c7 = gs.story?.ch7, c8 = gs.story?.ch8;
      // chapter 7 wants 3 catches after 19:00, chapter 8 a night dive, 老墨 at night and the deep at night:
      // that day the player goes out late (the afternoon at home) and fishes into the night
      const nightTrip = trips === 1 && ((c7 && c7.stage === 'quest' && c7.prog.turtle && !c7.prog.night) || (c8 && c8.stage === 'quest' && (!c8.prog.nightdive || (c8.prog.mo && !c8.prog.legend) || (c8.prog.nightdive && !c8.prog.mo))));
      if (nightTrip) { advance(Math.max(0, (c8 && c8.stage === 'quest' ? 1140 : 1080) - minute())); chapters(); day.night = true; }
      // V5-I chapter 9: the aurora catches (any trip), then the hydrophone wants a night trip on that route
      const c9 = gs.story?.ch9, ch9Aurora = c9 && c9.stage === 'quest' && !c9.prog.aurora, ch9Night = trips === 1 && c9 && c9.stage === 'quest' && c9.prog.otter && !c9.prog.song;
      if (ch9Night) { advance(Math.max(0, 1150 - minute())); day.night = true; }
      stats.trip = null; // V5-H: 酥饼's snacks count per trip
      stats.v7trip = null; // V7-B: the 连钓 streak and 大丰收 count per visit
      advance(P5_TRAVEL_MIN);
      if (c8 && c8.stage === 'quest' && nightTrip && !c8.prog.nightdive) { dive('deep'); chapters(); }
      else if (isDiveDay && (trips === 1 || style === 'diver')) { dive(); if (style === 'diver') dive(); } // V7-G: the diver dives twice a trip
      // trolling: the voyage of chapter 7, or every other day once 远洋渔场 is open (the sim's player likes variety)
      const voyage = c7 && c7.stage === 'quest' && c7.prog.supply && (!c7.prog.voyage || !c7.prog.rival);
      if (trips === 1 && !nightTrip && trollReady() && (voyage || ch9Aurora || ch9Night || d % 2 === 1)) {
        let napped = false;
        while (minute() < 1290) {
          if (!trollReady()) { if (!napped && gs.stamina < gs.maxStamina - 25) { napped = true; gs.stamina = Math.min(gs.maxStamina, gs.stamina + 25); continue; } break; }
          if (!trollRun()) break;
          day.trollRuns = (day.trollRuns || 0) + 1;
        }
        advance(P5_TRAVEL_MIN); endTrip(trips); emptyBasket(); sellStacks(); claimBounties(); chapters();
        continue;
      }
      const zone = bestZone();
      let napped = false;
      const st0 = gs.stamina, c0 = gs.coins + gs.basket.reduce((s, f) => s + getSellPrice(f), 0);
      while (minute() < 1290) {
        if (style === 'breeder' && gs.stamina <= 0.5 * gs.maxStamina) break; // V7-G
        if (gs.stamina <= 0.2 * gs.maxStamina) {
          if (!napped && gs.stamina < gs.maxStamina - 25) { napped = true; gs.stamina = Math.min(gs.maxStamina, gs.stamina + 25); continue; }
          // an energy bar when a stamina point of fishing clearly beats its price (and the daily limit allows)
          const barMax = typeof P5_BARS_PER_DAY === 'number' ? P5_BARS_PER_DAY : 99, price = SHOP('energy_bar').price;
          // V7-A: shop snacks first (cheaper per stamina, 3 a day), then energy bars
          if (typeof V7Day !== 'undefined' && minute() < 1200 && V7Day.snacksLeft(gs) > 0) {
            const S = V7Day.snack('snack_rice'), sp = SHOP('snack_rice').price;
            if (econ.perStamina > 2 * sp / S.stamina && gs.coins > sp + 300) {
              if (!has('snack_rice')) buy('snack_rice', 'food');
              if (has('snack_rice') && V7Day.eat('snack_rice', gs).ok) { day.snacks = (day.snacks || 0) + 1; continue; }
            }
          }
          if (minute() < 1200 && (day.bars || 0) < barMax && econ.perStamina > 2 * price / 30 && gs.coins > price + 300) {
            if (!has('energy_bar')) buy('energy_bar', 'food');
            if (has('energy_bar')) { inv().energy_bar--; day.bars = (day.bars || 0) + 1; gs.stamina += 30; continue; }
          }
          break;
        }
        if (gs.basket.length >= 8) emptyBasket();
        oneCatch(zone);
        if (!firsts.fish && day.firstFishMin) firsts.fish = { day: d, min: day.firstFishMin };
      }
      advance(P5_TRAVEL_MIN);
      endTrip(trips);
      emptyBasket(); sellStacks();
      { // running estimate of what a stamina point of fishing earns (fresh sale value of the catch)
        const used = st0 - gs.stamina + 30 * (day.bars || 0) + 20 * (day.snacks || 0) + (napped ? 25 : 0);
        const got = day.in_fishing || 0;
        if (used > 20) econ.perStamina = 0.6 * econ.perStamina + 0.4 * got / used;
      }
      claimBounties(); chapters();
      // ch1: the first fish goes into the tank, watch it swim → chapter 1 done
      if (!gs.story.done && gs.tankFish.length) { as('chapter', () => Story.complete()); closeModals(); }
    }
    // afternoon / evening: town, lab, shop, home
    doLab(); chapters();
    cashGrown();
    let reserve = 80 + 100 * ((brRoom().fry || []).length > 0 ? 1 : 0);
    const c7s = gs.story?.ch7; if (c7s && c7s.stage === 'quest' && !c7s.prog.supply) reserve = Math.max(reserve, CH7_CFG.supplyCoins + 240); // saving up for 小鲸号's supplies
    shop(reserve);
    boatShop(); // V4-A
    smallTanks(reserve); expoPlay(reserve); fishShow();
    ch10Sail(); // V5-I
    advance(Math.max(0, 1200 - minute()));
    tankChores(); watchTank(TANK_VIEW_S * 0.6); manageBreeding(); emptyBasket();
    contestNight();
    chapters(); achievements();
    advance(Math.max(0, 1380 - minute())); // 23:00, bed before midnight
    careXp('pet'); careXp('trickle'); // V5-G: evening pets + the day's real-time XP trickle
    // record and sleep
    const t = gs.tank;
    Object.assign(day, {
      stars: t.stars, zones: gs.unlockedZones.length, rod: (['legend_rod', 'master_rod', 'alloy_rod', 'rare_rod', 'carbon_rod'].find(has) || 'wood').replace('_rod', ''),
      chapter: chapterNo(), codex: Object.keys(gs.collection || {}).length, tank: gs.tankFish.length, beauty: Aquarium.beauty(gs).total,
      perStamina: Math.round(econ.perStamina * 10) / 10, bars: day.bars || 0, aqScore: Math.round(Aquarium.score(gs)), mood: Math.round(Aquarium.avgMood(gs)),
      clean: Math.round(gs.tank.clean), cap: tankCap(),
      score: gs.score, coinsEnd: 0, stamina: Math.round(gs.stamina), pearls: gs.pearls || 0, visitors: Aquarium.today(gs).visitors,
      pearlLegend: (gs.pearls || 0) >= ((_getDailyPearlStock(gs)[0] || {}).pricePearl || 1e9),
      maxGen: Math.max(day.maxGen || 1, ...gs.tankFish.map(f => f.generation || 1), ...gs.basket.map(f => f.generation || 1)),
      legend: [...gs.tankFish, ...gs.basket].some(f => f.def.rarity === 'legendary') || (brRoom().fry || []).some(f => FISH_TYPES[f.type]?.rarity === 'legendary'),
      bossWins: Object.values(gs.bosses || {}).reduce((s, b) => s + (b.n || 0), 0), arcs: typeof NpcArcs !== 'undefined' ? NpcArcs.ids().reduce((s, id) => s + NpcArcs.done(id), 0) : 0,
      ach: Object.keys(gs.achievements || {}).length, fest: (evToday().festival || {}).id || '',
      ch7quest: gs.story?.ch7?.stage === 'quest' && !gs.story.ch7.prog.supply, ch7supply: !!gs.story?.ch7?.prog?.supply,
      boatLv: BOATSIM ? Boat.total(gs) : 0, boatRoutes: BOATSIM ? Boat.ensure(gs).unlocked.length : 0, // V4-A
      expoOpen: !!gs.expo?.open, expoRep: Math.round(gs.expo?.rep || 0), expoVisit: typeof Expo !== 'undefined' && gs.expo?.open ? Expo.today(gs).visitors : 0,
      expoHalls: gs.expo?.open ? gs.expo.halls.length : 0,
      // V5-I
      maxSt: gs.maxStamina, bubLv: BUBSIM ? BubbleSkill.lv(gs) : 0,
      hearts: typeof Harbor !== 'undefined' && gs.harbor?.intro ? HARBOR_IDS.reduce((a, id) => a + Harbor.hearts(id).lv, 0) / HARBOR_IDS.length : 0,
      hbEv: typeof Harbor !== 'undefined' && gs.harbor ? HARBOR_IDS.reduce((a, id) => a + (Harbor.c(id).ev || 0), 0) : 0,
      awake: [...gs.tankFish, ...gs.basket].filter(isAwake).length, awakeTypes: gs.bloodline ? Object.keys(gs.bloodline.awakened || {}).length : 0,
      pureMax: typeof Bloodline !== 'undefined' ? Math.max(0, ...gs.tankFish.map(f => Bloodline.depth(f))) : 0,
      lvAvg: gs.tankFish.length ? gs.tankFish.reduce((a, f) => a + (f.level || 1), 0) / gs.tankFish.length : 0,
      lv5: gs.tankFish.filter(f => (f.level || 1) >= 5).length,
      favLv: (() => { const fv = gs.tankFish.filter(f => f._simFav); return fv.length ? fv.reduce((a, f) => a + (f.level || 1), 0) / fv.length : 0; })(),
    });
    Game._sleeping = false; Game._p5Busy = false;
    Game._p5EndDay('sleep');
    Game._sleeping = false; Clock.release('sleep');
    closeModals();
    const br = brRoom(); if (day.nightEggs) br._clutches = (br._clutches || 0) + 1;
    if (br.eggs && br.eggs.some(e => e.laidAt >= Game._morningMs(gs.clock.day) - 1)) br._clutches = (br._clutches || 0) + 1;
    day.coinsEnd = gs.coins; day.net = gs.coins - coins0;
    { // V7-G unlock timeline: the first day each zone / chapter beat was open
      const T = firsts.tl || (firsts.tl = {});
      for (const z of gs.unlockedZones) if (T[z] == null) T[z] = d;
      if (T.ch3 == null && gs.story?.ch3?.stage === 'done') T.ch3 = d;
      if (T.ch4 == null && gs.story?.ch4?.stage === 'done') T.ch4 = d;
      if (T.score200 == null && gs.score >= 200) T.score200 = d;
      T.score = gs.score;
    }
    rows.push(day);
  }
  v5.awakeFirst = gs.bloodline ? Math.min(999, ...Object.values(gs.bloodline.awakened || {}).map(a => a.day || 999)) : 999;
  v5.awakeSeen = gs.bloodline ? (gs.bloodline.seen || []).length : 0;
  if (typeof Keep !== 'undefined') { const k = Keep.ensure(gs); Object.assign(v6t, { lvl: Object.keys(KEEP_TANKS).map(id => k.tanks[id].lvl).join('-'), inBig: Keep.bigFish(gs).length, inPool: k.pool.length, score: Keep.bigScore(gs).total, bredSpecies: Object.keys(k.bred).length }); }
  return { rows, stats, diveStats, firsts, v5, v6t, v7sim, exploits: exploitChecks() };

/** Money-loop checks on the real formulas: aqua-market flips, drops, invaders, bounties, the pass-out fine. */
function exploitChecks() {
  const gs = Game.state, out = {};
  const prices = typeof AQUA_BUY_PRICES === 'object' ? AQUA_BUY_PRICES : { common: 15, uncommon: 45, rare: 150 };
  const mfMax = typeof MARKET_FACTOR_MIN === 'number' ? MARKET_FACTOR_MIN + MARKET_FACTOR_SPAN : 2.0;
  const mult = typeof SELL_PRICE_MULT === 'number' ? SELL_PRICE_MULT : 1;
  // worst case for the game: every variant of every buyable species, sold right away on the best market day
  let worst = { ratio: 0 }, growBest = { perDay: 0 };
  for (const def of Object.values(FISH_TYPES).filter(f => f.catchable && f.rarity !== 'legendary')) {
    for (const v of Object.keys(COLOR_VARIANT_PRICE_MULT)) {
      for (let k = 0; k < 6; k++) {
        // the stall's own fish (same seed → same genome → same price) on six different days
        realMs += 86400000; gs.aquaStock = { date: realDateStr(), items: [], bought: [] };
        const f = Game._makeVariantFish(def.id, v, _aquaSeed(gs, def.id, false));
        f.birthScale = 0.7; f.age = 0; f.level = 1;
        const vm = Genetics2.valueMultiplier(genomeOf(f));
        const buy = typeof aquaBuyPrice === 'function' ? aquaBuyPrice(gs, def.id, v) : Math.ceil((prices[def.rarity] || 99) * (COLOR_VARIANT_PRICE_MULT[v] || 1));
        const fresh = Math.ceil(def.basePrice * mult * 1 * 0.7 * vm * mfMax);
        if (fresh / buy > worst.ratio) worst = { ratio: Math.round(fresh / buy * 100) / 100, sp: def.name, v, buy, fresh };
        if (def.tankable) { // grown to 精品 on game time (~5 game days at mood 75), sold on an average day
          const grown = Math.ceil(def.basePrice * mult * GROWTH_STAGES[3].mult * vm * (mfMax + (typeof MARKET_FACTOR_MIN === 'number' ? MARKET_FACTOR_MIN : 0.6)) / 2);
          const perDay = (grown - buy) / 5;
          if (perDay > growBest.perDay) growBest = { perDay: Math.round(perDay), sp: def.name, v, buy, grown };
        }
      }
    }
  }
  out.flipFresh = worst; out.growAndSell = growBest;
  // V5-I: the same grow-and-sell, but held for the best market day (×max) and with the level a 5-day tank fish has
  // (trickle + happy days + feeding, no petting); harbor stall stacking; the 觉醒 premium over a week of sales
  {
    const T = typeof FISH_XP_THRESHOLDS !== 'undefined' ? FISH_XP_THRESHOLDS : [10, 30, 70, 150], perSec = typeof FISH_XP_PER_SEC === 'number' ? FISH_XP_PER_SEC : 0.025;
    let xp = 5 * (perSec * 25 * 60 + 10 + 6), lv = 1; while (lv < 5 && xp >= T[lv - 1]) { xp -= T[lv - 1]; lv++; }
    const lm = (typeof FISH_LEVEL_MULT !== 'undefined' && FISH_LEVEL_MULT[lv - 1]) || 1;
    const avgF = (mfMax + (typeof MARKET_FACTOR_MIN === 'number' ? MARKET_FACTOR_MIN : 0.6)) / 2;
    out.growAndSellPeak = { perDay: Math.round(((growBest.grown || 0) / avgF * mfMax * lm - (growBest.buy || 0)) / 5), lv, lm, note: 'per tank slot, best market day, 5-day level' };
    if (typeof HARBOR_MARKET !== 'undefined') out.harborStack = { market: mfMax, wanted: HARBOR_MARKET.wantedMult, multiplied: Math.round(mfMax * HARBOR_MARKET.wantedMult * 100) / 100, paid: Math.round(Math.max(mfMax, Math.min(mfMax * HARBOR_MARKET.wantedMult, HARBOR_MARKET.cap || 99)) * 100) / 100 };
    if (typeof BL !== 'undefined') { const d = BL.SELL_DECAY || 1; let sum = 0; for (let i = 0; i < 10; i++) sum += 1 + (BL.SELL_MULT - 1) * Math.pow(d, i); out.awakeWeek = { first: BL.SELL_MULT, avgOf10: Math.round(sum / 10 * 100) / 100 }; }
  }
  out.dropsCapPerDay = AQ.DROP_CAP;
  out.invaderMaxPerDay = Math.max(...Object.values(P7_INVADERS).map(i => i.reward[1]));
  out.passoutFineCap = typeof P5_PASSOUT_FINE_CAP === 'number' ? P5_PASSOUT_FINE_CAP : 'none (10%)';
  out.barsPerDay = typeof P5_BARS_PER_DAY === 'number' ? P5_BARS_PER_DAY : 'unlimited';
  out.bountyRefreshGameDays = typeof BOUNTY_REFRESH_DAYS === 'number' ? BOUNTY_REFRESH_DAYS : BOUNTY_REFRESH_MS / 86400000; // V5-O
  return out;
  }
}

/* ======================================================================
   Node side: run seeds, average, print
   ====================================================================== */
// V5-I: 'dive' = chests + net / bubble fish sold, 'bubble' = bubbled fish sold, 'awake' = 觉醒 fish sold, 'harbor' = heart-event
// gifts, 'dailies' = the harbor's 委托板 request (harbor stall sales stay in the fish's own category; the stall's extra is reported apart)
const INCOME = ['fishing', 'troll', 'tickets', 'expo', 'bred', 'awake', 'lab', 'bounty', 'dive', 'bubble', 'festival', 'arcs', 'ach', 'harbor', 'dailies', 'chapter', 'drops', 'login', 'other'];
const SPEND = ['gear', 'decor', 'food', 'repair', 'fuel', 'supply', 'boat', 'expo', 'other']; // 'boat' = 小鲸号 upgrades (V4-A), 'expo' = aquarium (V4-B)

async function bench() {
  const browser = await chromium.launch();
  const tot = {};
  for (let s = 0; s < SEEDS; s++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(ROOT, 'index.html'));
    await page.waitForTimeout(400);
    const r = await page.evaluate(simulate, { days: 0, seed: 777 + s * 7919, bench: true, routesOnly: argv.includes('--routes'), noShiny: NOSHINY });
    if (errs.length && !QUIET) console.error(`seed ${s}: ${errs.length} page errors, first: ${errs[0]}`);
    for (const [k, a] of Object.entries(r.bench)) {
      const t = tot[k] || (tot[k] = {});
      for (const [q, v] of Object.entries(a)) {
        if (v && typeof v === 'object') { const o = t[q] || (t[q] = {}); for (const [n, c] of Object.entries(v)) o[n] = (o[n] || 0) + c; } else t[q] = (t[q] || 0) + v;
      }
    }
    await page.close();
  }
  await browser.close();
  console.log('zone benchmark (fresh sale value, random days of the year, 07:00–21:00; per catch for fishing, per run for trolling)');
  console.log('gear  zone        unlock  coins/catch  coins/stamina  coins/game-h   rare%  legend%  boss won/fights');
  const out = {};
  for (const [k, a] of Object.entries(tot)) {
    const [pk, z] = k.split(':'), zd = await Promise.resolve(z);
    const per = a.runs ? `${(a.coins / a.runs).toFixed(0)}/run` : (a.coins / Math.max(1, a.n)).toFixed(1);
    const row = { gear: pk, zone: zd, perCatch: a.n ? a.coins / a.n : 0, perStamina: a.coins / Math.max(1, a.stamina), perHour: a.coins / Math.max(1, a.mins) * 60, rare: a.n ? a.rare / a.n : 0, legend: a.n ? a.legend / a.n : 0, boss: `${a.bossWon}/${a.boss}`, runs: a.runs, catchesPerRun: a.runs ? a.n / a.runs : null };
    out[k] = row;
    console.log(`${pk.padEnd(5)} ${zd.padEnd(10)} ${String(per).padStart(11)} ${row.perStamina.toFixed(1).padStart(13)} ${row.perHour.toFixed(0).padStart(13)} ${(row.rare * 100).toFixed(1).padStart(7)} ${(row.legend * 100).toFixed(2).padStart(7)}  ${row.boss}${a.runs ? `   (${row.catchesPerRun.toFixed(1)} fish/run, ${(a.boss / a.runs).toFixed(2)} 巨物/run)` : ''}`);
    if (a.by && Object.keys(a.by).length) console.log('        巨物:', Object.entries(a.by).sort((x, y) => y[1] - x[1]).map(([n, c]) => `${n} ${(c / a.runs).toFixed(2)}`).join(' · '), '(per run; 影 = sonar shadow, 大 = trophy size)');
  }
  if (JSON_OUT) require('fs').writeFileSync(JSON_OUT, JSON.stringify(out, null, 1));
}

/** V5-I: coins at the checkpoints, income share by source, coins per stamina by activity, the V5 systems. */
function v5Report(all, sumCat) {
  const N = all.length, avg = f => all.reduce((s, r) => s + (f(r) || 0), 0) / N, rnd = x => Math.round(x);
  const at = d => d <= DAYS ? rnd(avg(r => r.rows[d - 1].coinsEnd)) : '—';
  console.log('\nV5-I summary (avg of', N, 'seeds)');
  console.log('  coins at day 5/20/35/50/65/80 :', [5, 20, 35, 50, 65, 80].map(at).join(' / '));
  const tot = INCOME.reduce((s, k) => s + sumCat('in_' + k), 0);
  console.log('  income share by source        :', INCOME.map(k => [k, sumCat('in_' + k)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / tot).toFixed(1)}%`).join(' · '), `(total ${rnd(tot)})`);
  const dock = avg(r => r.stats.dock.coins / Math.max(1, r.stats.dock.stamina)), troll = avg(r => r.stats.troll.coins / Math.max(1, r.stats.troll.stamina));
  const diveCS = avg(r => ((r.diveStats.coins || 0) + (r.diveStats.value || 0)) / Math.max(1, r.diveStats.stamina || 0));
  const diveFish = avg(r => (r.diveStats.value || 0) / Math.max(1, r.diveStats.stamina || 0));
  console.log('  coins / stamina by activity   :', `dock fishing ${dock.toFixed(1)} (fresh sale, days with 远洋 open) · trolling ${troll.toFixed(1)} (net of fuel) · diving ${diveCS.toFixed(1)} (chests + fish; fish alone ${diveFish.toFixed(1)})`);
  console.log('  dives / bubbled fish / camera creatures taken home / 泡泡网 learned day / Lv at end:', all.map(r => `${r.diveStats.dives}/${r.diveStats.bubbled || 0}/${r.diveStats.big || 0}/${r.v5.bubbleDay || '—'}/Lv${r.rows[r.rows.length - 1].bubLv}`).join(' | '));
  const sh = all.map(r => r.stats.shiny || {});
  console.log('  shiny: seen / hooked / landed (casts):', sh.map((x, i) => `${x.seen || 0}/${x.hooked || 0}/${x.landed || 0} (${all[i].stats.casts})`).join(' | '));
  const V = k => rnd(avg(r => r.v5[k]));
  console.log('  sale extras (sum over the run): level', V('level'), '· 觉醒', V('awake'), '· market factor', V('market'), '· harbor stall', V('harbor'), `(${V('hbSales')} sales) · bubble`, V('bubble'), '| sales', V('sales'), '· holds for a better day', V('hold'));
  console.log('  harbor: intro day', all.map(r => r.v5.introDay || '—').join('/'), '· visits', V('hbVisits'), '· gifts', V('gifts'), `(fish worth ${V('giftValue')})`, '· 委托 done', V('daily'), '· meals', V('mealsN'), `(+${V('mealStam')} stamina, ${V('pots')} × +1 max)`, '· snacks +' + V('snack'), '· companion days', JSON.stringify(all[0].v5.comp));
  for (const r of all) {
    const ev = r.v5.events, intro = r.v5.introDay || 0, gaps = [];
    for (const id of Object.keys(ev)) { let p = intro; for (const d of ev[id]) { gaps.push(d - p); p = d; } }
    const per = Object.fromEntries(Object.entries(ev).map(([id, ds]) => [id.replace('hb_', ''), ds.join(',')]));
    console.log('  heart events (day per neighbour):', JSON.stringify(per), `· avg ${gaps.length ? (gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : '—'} days apart (from the intro) · ${gaps.length}/15 by day ${DAYS}`);
  }
  const last = r => r.rows[r.rows.length - 1];
  console.log('  harbor hearts avg at day 20/50/80:', [20, 50, 80].map(d => d <= DAYS ? avg(r => r.rows[d - 1].hearts).toFixed(1) : '—').join(' / '));
  console.log('  levels: tank avg Lv d20/d50/d80', [20, 50, 80].map(d => d <= DAYS ? avg(r => r.rows[d - 1].lvAvg).toFixed(2) : '—').join(' / '), '· favourites', [20, 50, 80].map(d => d <= DAYS ? avg(r => r.rows[d - 1].favLv).toFixed(2) : '—').join(' / '),
    '· Lv5 in tank (end)', all.map(r => `${last(r).lv5}/${last(r).tank}`).join(' '), '· days a favourite took to Lv5:', all.map(r => Object.values(r.v5.lv5Day).join(',') || '—').join(' | '));
  console.log('  bloodlines: deepest pure line (end)', all.map(r => last(r).pureMax).join('/'), '· first awakening day', all.map(r => r.v5.awakeFirst < 999 ? r.v5.awakeFirst : '—').join('/'), '· awakened fish seen', all.map(r => r.v5.awakeSeen).join('/'), '· sold', all.map(r => r.v5.awakeSold).join('/'), '· in tank (end)', all.map(r => last(r).awake).join('/'));
  if (all[0].v6t) console.log('  V6-T public tanks: built day (fresh/reef/ocean/deep/giant)', all.map(r => ['fresh', 'reef', 'ocean', 'deep', 'giant'].map(id => (r.v6t.built || {})[id] || '—').join('/')).join(' | '), '· Lv / fish / pool (end)', all.map(r => `${r.v6t.lvl}/${r.v6t.inBig}/${r.v6t.inPool}`).join(' | '), '· score', all.map(r => r.v6t.score).join('/'), '· big fish kept / pooled / grown-sold / small-tank moves', all.map(r => `${r.v6t.kept}/${r.v6t.pooled}/${r.v6t.bigSold}/${r.v6t.small || 0}`).join(' | '), '· first-bred species', all.map(r => r.v6t.bredSpecies).join('/'));
  console.log('  max stamina (end)', all.map(r => last(r).maxSt).join('/'), '· ch10 fight tries', all.map(r => r.rows.filter(x => x.ch10Try).map(x => `d${x.day}:${x.ch10Try}`).join(',') || '—').join(' | '));
}

async function main() {
  if (BENCH) return bench();
  const browser = await chromium.launch();
  const all = [];
  for (let s = 0; s < SEEDS; s++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(ROOT, 'index.html'));
    await page.waitForTimeout(400);
    const r = await page.evaluate(simulate, { days: DAYS, seed: 1234 + s * 7919, ch6By: CH6_BY, noShiny: NOSHINY, noNew: NONEW, diff: DIFF, style: STYLE, ch3By: CH3_BY });
    if (errs.length && !QUIET) console.error(`seed ${s}: ${errs.length} page errors, first: ${errs[0]}`);
    all.push(r);
    await page.close();
  }
  await browser.close();
  { // V7-G: unlock timeline (median first day over the seeds; — = not within the run)
    const keys = ['score200', 'ch3', 'coastal', 'mangrove', 'polar', 'ocean', 'offshore', 'tropical', 'ch4', 'deep'];
    const med = k => { const v = all.map(r => (r.firsts.tl || {})[k]).filter(x => x != null).sort((a, b) => a - b); return v.length * 2 > all.length ? v[Math.floor((v.length - 1) / 2)] : '—'; };
    console.log(`\nUnlock timeline${STYLE ? ` · style ${STYLE}` : ''} (median first day open, ${all.length} seeds × ${DAYS} days):`);
    console.log(keys.map(k => `${k} ${med(k)}`).join(' · '));
    console.log(`探索分 at day ${DAYS}: ${Math.round(all.reduce((a, r) => a + ((r.firsts.tl || {}).score || 0), 0) / all.length)} · photos/run ${Math.round(all.reduce((a, r) => a + (r.diveStats.photos || 0), 0) / all.length)}`);
  }

  const avg = (d, f) => all.reduce((s, r) => s + (f(r.rows[d]) || 0), 0) / all.length;
  const mode = (d, f) => { const c = {}; for (const r of all) { const v = f(r.rows[d]); c[v] = (c[v] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; };
  const rnd = x => Math.round(x);
  const table = [];
  for (let d = 0; d < DAYS; d++) {
    const row = { day: d + 1 };
    for (const k of INCOME) row[k] = rnd(avg(d, r => r['in_' + k]));
    row.income = INCOME.reduce((s, k) => s + row[k], 0);
    row.earned = row.income - row.chapter - row.login; // what the player's own play earned
    row.spent = rnd(SPEND.reduce((s, k) => s + avg(d, r => r['out_' + k]), 0));
    row.coins = rnd(avg(d, r => r.coinsEnd));
    row.stars = avg(d, r => r.stars).toFixed(1);
    row.visit = rnd(avg(d, r => r.expoOpen ? r.expoVisit : r.visitors));
    row.rep = rnd(avg(d, r => r.expoRep));
    row.halls = avg(d, r => r.expoHalls).toFixed(1);
    row.pearls = rnd(avg(d, r => r.pearls));
    row.zones = avg(d, r => r.zones).toFixed(1);
    row.rod = mode(d, r => r.rod);
    row.ch = avg(d, r => r.chapter).toFixed(1);
    row.codex = avg(d, r => r.codex).toFixed(1);
    row.gen = avg(d, r => r.maxGen).toFixed(1);
    row.boat = avg(d, r => r.boatLv).toFixed(1); // V4-A upgrade levels (0..13)
    row.legend = all.filter(r => r.rows[d].legend).length + '/' + all.length;
    row.bought = all[0].rows[d].bought.join(' ');
    table.push(row);
  }
  const cols = ['day', 'income', 'earned', 'fishing', 'troll', 'tickets', 'expo', 'bred', 'lab', 'dive', 'bounty', 'festival', 'chapter', 'spent', 'coins', 'visit', 'rep', 'halls', 'stars', 'pearls', 'zones', 'rod', 'ch', 'codex', 'gen', 'legend', 'boat'];
  const line = r => cols.map(c => String(r[c]).padStart(c === 'rod' ? 6 : c === 'legend' ? 6 : 7)).join('');
  console.log(cols.map(c => c.padStart(c === 'rod' ? 6 : c === 'legend' ? 6 : 7)).join(''));
  for (const r of table) console.log(line(r) + (QUIET ? '' : '   ' + r.bought));

  // milestones
  const firstDay = (pred) => { const ds = all.map(r => { const i = r.rows.findIndex(pred); return i < 0 ? null : i + 1; }); return ds.map(x => x ?? '—').join('/'); };
  console.log('\nmilestones (per seed):');
  console.log('  first fish (game minute, day 1):', all.map(r => r.rows[0].firstFishMin ? Math.round(r.rows[0].firstFishMin - 360) + 'min' : '—').join('/'));
  console.log('  first pair in breeding room day:', firstDay(r => r.firstPairDay));
  console.log('  first bred fish raised day     :', firstDay(r => r.firstBredDay));
  console.log('  3rd zone unlocked day          :', firstDay(r => r.zones >= 3));
  for (const ch of [2, 3, 4, 5, 6]) console.log(`  chapter ${ch} started / done   :`, firstDay(r => r.chapter >= ch), '/', firstDay(r => r.chapter >= ch + 0.9));
  for (const ch of [7, 8, 9, 10]) console.log(`  chapter ${ch} started / done   :`, firstDay(r => r.chapter >= ch), '/', firstDay(r => r.chapter >= ch + 0.9));
  console.log('  ch7 supplies (1200) paid day   :', firstDay(r => r.ch7supply), '| coins on the day ch7 asks for them:', all.map(r => { const i = r.rows.findIndex(x => x.ch7quest); return i < 0 ? '—' : Math.round(r.rows[i].coinsEnd); }).join('/'));
  console.log('  first legendary owned day      :', firstDay(r => r.legend));
  console.log('  boss wins (end) / resident arc parts / achievements:', all.map(r => { const x = r.rows[r.rows.length - 1]; return `${x.bossWins}/${x.arcs}/${x.ach}`; }).join(' | '));
  console.log('  festivals seen                 :', [...new Set(all[0].rows.map(x => x.fest).filter(Boolean))].join(', ') || '—');
  const tr = all.map(r => r.stats.troll);
  console.log('  trolling runs / lands / coins-net per stamina:', tr.map(t => `${t.runs}/${t.lands}/${(t.coins / Math.max(1, t.stamina)).toFixed(1)}`).join(' | '));
  if (process.env.SIMDEBUG) console.log('troll log', JSON.stringify(all[0].stats.troll.log.slice(0, 30)));
  console.log('  dock fishing vs trolling, fresh coins per stamina (days with 远洋渔场 open, avg seeds):', (all.reduce((s, r) => s + r.stats.dock.coins / Math.max(1, r.stats.dock.stamina), 0) / all.length).toFixed(1), 'vs', (all.reduce((s, r) => s + r.stats.troll.coins / Math.max(1, r.stats.troll.stamina), 0) / all.length).toFixed(1));
  console.log('  boss fights won/fought        :', all.map(r => `${r.stats.boss.won}/${r.stats.boss.fights}`).join(' | '));
  console.log('  V4-A boat levels (end) / routes open / trips by route:', all.map(r => { const x = r.rows[r.rows.length - 1]; return `${x.boatLv}/13 · ${x.boatRoutes} · ${JSON.stringify(r.stats.troll.routes || {})}`; }).join(' | '));
  console.log('  V4-A boat level 1st reached day (1 / 5 / 9 / 13):', [1, 5, 9, 13].map(n => firstDay(r => r.boatLv >= n)).join('  '));
  const sumCat = (cat) => Math.round(all.reduce((s, r) => s + r.rows.reduce((a, x) => a + (x[cat] || 0), 0), 0) / all.length);
  console.log('  totals over the run (avg)      :', INCOME.map(k => `${k} ${sumCat('in_' + k)}`).join(' · '));
  console.log('  spent                          :', SPEND.map(k => `${k} ${sumCat('out_' + k)}`).join(' · '));
  console.log('  pearls enough for a pearl-shop legendary:', firstDay(r => r.pearlLegend));
  console.log('  contest nights                 :', all.map(r => r.rows.filter(x => x.contest).map(x => `d${x.day} ${x.contest}`).join(',') || '—').join(' | '));
  const st = all[0].stats;
  console.log('\nfight stats (seed 0):', Object.entries(st.byRarity).map(([k, v]) => `${k} ${v.landed}/${v.hooked} landed, avg ${(v.t / v.hooked).toFixed(1)}s`).join(' · '));
  console.log('  casts', st.casts, 'lands', st.lands, 'lost', st.lost, '| dives', all[0].diveStats.dives, 'chests', all[0].diveStats.chests);
  if (all[0].v7sim && (all[0].v7sim.quick || all[0].v7sim.fights)) { const v = all[0].v7sim; console.log(`  V7-B (seed 1): 快速收线 ${v.quick} / real fights ${v.fights} · casts into a 鱼群点 ${v.hot} · doubles ${v.doubles} · 连钓 bonus ${v.combo} coins · 大丰收 ${v.harvest} coins`); }
  console.log('\nfishing coins per stamina (seed 0) d1/d7/d14/d21/d30:', [0, 6, 13, 20, 29].map(d => all[0].rows[d] && all[0].rows[d].perStamina).join(' / '),
    '| energy bars eaten (avg/day, last week):', (all.reduce((s, r) => s + r.rows.slice(-7).reduce((a, x) => a + x.bars, 0), 0) / all.length / 7).toFixed(1));
  console.log('exploit checks:', JSON.stringify(all[0].exploits));
  v5Report(all, sumCat);
  if (JSON_OUT) require('fs').writeFileSync(JSON_OUT, JSON.stringify({ table, raw: all.map(r => r.rows), v6t: all.map(r => r.v6t) }, null, 1)); // V6-T: + big-tank tallies
}
main().catch(e => { console.error(e); process.exit(1); });
