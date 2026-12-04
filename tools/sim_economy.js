// AquaWorld — economy & pacing simulation (phase 9C).
// Plays a "reasonable player" for N game days with the game's REAL data and formulas: the page is
// loaded in headless Chromium and the sim drives the systems directly (species picking, the fight
// model, sell prices, the aquarium clock / tickets / stars, breeding, lab commissions, chapters, dive
// loot). Only the player's hands are modelled: hook timing, a fight controller with reaction delay,
// and simple shopping / keeping / breeding rules.
//
// Usage: node tools/sim_economy.js [days=30] [seeds=4] [--json out.json] [--quiet]
// Prints a per-day table averaged over the seeds, the plan targets, and a few exploit checks.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');

const argv = process.argv.slice(2);
const DAYS = Number(argv.find(a => /^\d+$/.test(a)) || 30);
const SEEDS = Number(argv.filter(a => /^\d+$/.test(a))[1] || 4);
const JSON_OUT = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const QUIET = argv.includes('--quiet');

/* ======================================================================
   Everything below `simulate` runs inside the page.
   ====================================================================== */
function simulate({ days, seed }) {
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
  window.getMarketCatFactor = function (catKey) { // same formula as data.js, on the simulated date
    const s = realDateStr() + catKey; let h = 0;
    for (let i = 0; i < s.length; i++) h = Math.imul(31, h) + s.charCodeAt(i) | 0;
    return Math.round((0.6 + (((h >>> 0) % 1000) / 1000) * 1.4) * 100) / 100;
  };
  window.requestAnimationFrame = () => 0;
  if (Game.raf) cancelAnimationFrame(Game.raf);
  clearInterval(Clock._timer); Clock._timer = null;
  Game.notify = () => {};
  Game._autosave = () => {}; Game._requestAutosave = () => {};
  if (typeof JunkPop !== 'undefined') JunkPop.show = () => {};
  if (typeof StoryTalk !== 'undefined') StoryTalk.play = (l, o) => { o && o.onDone && o.onDone(); };
  UIManager.showDaySummary = () => {};
  const closeModals = () => { try { UIManager.p5CloseModal(true); } catch (e) { /* */ } };

  /* ---------- new game ---------- */
  Game.newGame(1);
  closeModals();
  const gs = Game.state;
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

  /* ---------- helpers ---------- */
  const inv = () => gs.inventory || (gs.inventory = {});
  const has = id => (inv()[id] || 0) > 0;
  const advance = n => { n = Math.max(0, Math.round(n)); for (let i = 0; i < n; i++) { if (gs.clock.minute >= CLOCK_MIDNIGHT - 1) break; Clock.advance(1); } };
  const minute = () => gs.clock.minute;
  const drain = () => TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain;
  const spend = base => { gs.stamina = Math.max(0, gs.stamina - Math.max(1, Math.round(base * drain()))); };
  const mature = f => (f.age || 0) >= GROWTH_STAGES[1].minAge;
  const vmOf = f => { try { return Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { return 1; } };
  const keepScore = f => (f.def.basePrice || 5) * vmOf(f);
  const growPerMin = typeof AQ.GROW_PER_MIN === 'number' ? AQ.GROW_PER_MIN : 0;
  const TANK_VIEW_S = 240; // real seconds a day spent looking at the tank (only matters while growth is view-based)

  /* ---------- fishing ---------- */
  const fakeScene = zone => ({ gs, zone, _fightGrade: 'good', _floater() {}, _geo() { return {}; } });
  // human-ish fight controller: sees tension 0.18 s late, aims for ~0.64, eases off on telegraphs
  function fightOutcome(prof, gear, grade) {
    const F = new FishFight(prof, gear, grade), lag = [], dt = 1 / 60, thr = 0.6 + R() * 0.1, careful = R() < 0.7;
    let hold = true, res = null, lapse = 0, lapseHold = false;
    while (!res && F.t < 60) {
      lag.push({ T: F.T, warn: F.warn });
      const seen = lag.length > 11 ? lag.shift() : lag[0];
      hold = seen.T < thr && !(careful && seen.warn > 0.55);
      // now and then a human over-reels or lets go too long (thumb slips, eyes on the fish)
      if (lapse > 0) { lapse -= dt; hold = lapseHold; } else if (R() < dt * 0.2) { lapse = U(0.4, 1.3); lapseHold = R() < 0.6; }
      res = F.update(dt, hold);
    }
    return { res: res || 'shake', t: F.t };
  }
  function bestZone() {
    // a reasonable player fishes the newest unlocked zone they can still land fish in
    const order = ['river', 'coastal', 'mangrove', 'ocean', 'tropical', 'polar', 'deep'];
    const un = order.filter(z => gs.unlockedZones.includes(z));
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
    return un[un.length - 1] || 'river';
  }
  const stats = { casts: 0, hooks: 0, lands: 0, lost: 0, byRarity: {} };
  /** One cast-to-result cycle. Returns the landed fish or null. */
  function oneCatch(zoneId) {
    const zone = FISHING_ZONES.find(z => z.id === zoneId), gear = getFishingGear(gs);
    gs.currentZone = zoneId;
    spend(2); stats.casts++;
    const df = Math.min(1, gear.castReach * U(0.88, 1));
    let mins = 1.2 + 0.5 + 0.45 * df; // charge + flight
    const waitOnce = () => (R() < 0.14 ? U(9, 15) : U(0.8, 3.4)) * gear.biteSpeed / Math.sqrt(zone.spawnFactor) + 2.2;
    mins += waitOnce();
    const def = FishingScene.prototype._pickSpecies.call(fakeScene(zone), df);
    const prof = fishFightProfile(def);
    mins += prof.nibbles * 0.7;
    // hook: a human hits most bites; a better window (hook / glow bait) helps
    const pHit = Math.min(0.97, 0.8 * Math.pow(gear.hookWindow, 0.5) * (prof.window / 0.7) ** 0.3);
    let tries = 0;
    while (R() > pHit && tries < 3) { tries++; mins += 3 + waitOnce() + prof.nibbles * 0.7; }
    if (tries >= 3) { advance(mins); return null; }
    stats.hooks++;
    const grade = R() < 0.35 * Math.min(1.5, gear.hookWindow) ? 'perfect' : 'good';
    const fish = FishingScene.prototype._makeFish.call(null, def, df);
    const fo = fightOutcome(prof, gear, grade);
    mins += fo.t;
    const rk = def.rarity; const br = stats.byRarity[rk] || (stats.byRarity[rk] = { hooked: 0, landed: 0, t: 0 }); br.hooked++; br.t += fo.t;
    if (fo.res !== 'land') { spend(4); stats.lost++; advance(mins + 2); return null; }
    br.landed++; stats.lands++;
    spend(3 + 5 * Math.min(1, (fish.birthScale - 0.35) / 0.55));
    const sc = fakeScene(zone); sc._fightGrade = grade;
    FishingScene.prototype._commitCatch.call(sc, fish);
    if (fish.def.stackable) { gs.stacks = gs.stacks || {}; gs.stacks[fish.type] = (gs.stacks[fish.type] || 0) + 1; }
    else { if (gs.basket.length >= 8) emptyBasket(); fish.scene = 'basket'; fish.age = 0; gs.basket.push(fish); }
    mins += 4.5; // leap, reveal card, decide
    advance(mins);
    if (!day.firstFishMin) day.firstFishMin = minute();
    return fish;
  }

  /* ---------- keeping / selling ---------- */
  const tankCap = () => Aquarium.capacity(gs);
  const breedStock = new Set(); // fish ids reserved for breeding plans
  function sellFish(f, cat) { as(cat || (f.generation > 1 ? 'bred' : 'fishing'), () => { gs.coins += getSellPrice(f); }); }
  function toTank(f) {
    Aquarium.ensureFish(f); f.moveTo('tank'); f.hunger = 25; f.mood = 60; gs.tankFish.push(f);
    if (!day.firstTankMin) day.firstTankMin = minute();
  }
  /** Decide where a fish from the basket goes: tank (maybe evicting a worse one) or the market. */
  function place(f) {
    if (!f.def.tankable) { sellFish(f); return; }
    if (gs.tankFish.length < tankCap()) {
      // room in the tank: keep the first few, then only fish at least as good as the tank's median
      const ks = gs.tankFish.map(keepScore).sort((a, b) => a - b), med = ks[Math.floor(ks.length / 2)] || 0;
      if (gs.tankFish.length < Math.max(5, tankCap() * 0.75) || keepScore(f) >= med) { toTank(f); return; }
      sellFish(f); return;
    }
    const cand = gs.tankFish.filter(x => !breedStock.has(x.id));
    if (!cand.length) { sellFish(f); return; }
    // evict the least valuable; grown fish are worth more sold than kept
    cand.sort((a, b) => keepScore(a) - keepScore(b));
    const worst = cand[0];
    if (keepScore(f) > keepScore(worst) * 1.05) {
      gs.tankFish.splice(gs.tankFish.indexOf(worst), 1); sellFish(worst); toTank(f);
    } else sellFish(f);
  }
  function emptyBasket() { const b = gs.basket.splice(0); for (const f of b) place(f); }
  function sellStacks() {
    const st = gs.stacks || {};
    const mult = typeof SELL_PRICE_MULT === 'number' ? SELL_PRICE_MULT : 1;
    for (const [t, n] of Object.entries(st)) if (n > 0) { as('fishing', () => { gs.coins += n * (FISH_TYPES[t]?.basePrice || 1) * mult; }); st[t] = 0; }
  }
  /** Sell fully grown (精品) tank fish that are not breeding stock — a reasonable player cashes them in. */
  function cashGrown() {
    let n = 0;
    for (const f of gs.tankFish.slice()) {
      if (n >= 3) break;
      if (breedStock.has(f.id) || (f.age || 0) < GROWTH_STAGES[3].minAge) continue;
      if (gs.tankFish.length <= 4) break;
      gs.tankFish.splice(gs.tankFish.indexOf(f), 1); sellFish(f); n++;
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

  /* ---------- breeding ---------- */
  const brRoom = () => gs.breedRoom || (gs.breedRoom = { fishA: null, fishB: null, eggs: [], fry: [] });
  function choosePair() {
    const F = gs.tankFish.filter(f => f.def.tankable && mature(f));
    const c6 = gs.story?.ch6;
    const pairs = [];
    for (const a of F) for (const b of F) {
      if (a === b || a.gender !== 'M' || b.gender !== 'F') continue;
      let s = (keepScore(a) + keepScore(b)) / 2;
      const key = `${Math.min(a.type, b.type)}-${Math.max(a.type, b.type)}`;
      const res = BREED_CHART[key];
      if (res && FISH_TYPES[res]) s = Math.max(s, FISH_TYPES[res].basePrice * 1.2);
      if (a.type === b.type) s *= 1.15;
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
        const T = gs.tankFish.filter(f => f.def.tankable);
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
      const worth = quest || def.rarity === 'rare' || (def.basePrice * vm >= 30);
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
    if (c3 && c3.stage === 'ready') as('chapter', () => Chapter3.complete());
    // ch5: the challenge, then contest night
    const c5 = st.ch5;
    if (c5 && c5.stage === 'invited') { c5.stage = 'challenged'; c5.contestDay = gs.clock.day + CH5_CONTEST.days; c5.round = 1; }
    // ch6: the otter's intro
    const c6 = st.ch6;
    if (c6 && c6.stage === 'invited') { c6.stage = 'quest'; c6.pages = CH6_DIARY_PAGES.map(p => p.id); }
    if (c6 && c6.stage === 'quest') Chapter6.evalSteps();
    closeModals();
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
  function dive() {
    const S = suit(); if (!S || gs.stamina < DIVE_COST.stamina + 10) return false;
    const d = diveData(gs);
    // pick the zone with the most closed chests the suit can reach (fragments first)
    let best = null;
    for (const z of gs.unlockedZones) {
      const Z = DIVE_ZONES[z]; if (!Z) continue;
      const frag = DIVE_DIARY.filter(x => x.zone === z && !d.frags.includes(x.id) && x.y <= S.depth).length;
      const W = Z.w, nChest = 4 + Math.round(W / 1500);
      let closed = 0;
      for (let i = 0; i < nChest; i++) { const od = d.opened[`${z}:c${i}`]; if (od == null || gs.clock.day - od >= chestDays) closed++; }
      const sc = frag * 100 + closed + FISHING_ZONES.findIndex(q => q.id === z) * 0.3;
      if (!best || sc > best.sc) best = { z, sc, nChest };
    }
    if (!best) return false;
    const z = best.z, Z = DIVE_ZONES[z];
    gs.stamina -= DIVE_COST.stamina; d.dives++; diveStats.dives++;
    advance(DIVE_COST.minutes + 3);
    const lamp = has('dive_lamp') ? 1 : 0;
    const chestsPerDive = Math.round(S.o2 / 20) + lamp; // a careful diver opens ~3 chests on 60 s of air
    const fake = { gs, world: { zone: z }, stats: { chests: 0 }, _floater() {}, _sparkle() {}, _sandPuff() {}, _foundFragment() {} };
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
    // the net: a few small fish
    const net = has('big_net') ? 5 : 3, pool = Z.net;
    for (let i = 0; i < Math.round(net * 0.8); i++) {
      const f = new Fish(pool[Math.floor(R() * pool.length)], 'wild'); f.age = 0;
      FishingScene.prototype._commitCatch.call({ gs, _fightGrade: 'dive', zone: FISHING_ZONES.find(q => q.id === z) }, f);
      if (f.def.stackable) { gs.stacks[f.type] = (gs.stacks[f.type] || 0) + 1; continue; }
      if (gs.basket.length >= 8) emptyBasket();
      f.scene = 'basket'; gs.basket.push(f);
    }
    // photos: first-ever photos give exploration score
    for (const t of Z.photo) { const k = 'photo_' + t; if (!d['_simPh' + k]) { d['_simPh' + k] = 1; Game._addScore(25); } }
    closeModals();
    return true;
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
    if (Aquarium.avgHunger(gs) > 30 && has('fish_food')) { inv().fish_food--; Aquarium.feedAll(AQ.FEED_PELLET * 1.6); Aquarium.today(gs).fed++; }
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
  const econ = { perStamina: 1 };
  let lastLogin = 1;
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
    // fishing trips until ~20% stamina; a nap per trip; a dive every other day
    const isDiveDay = suit() && (d % 2 === 0 || !(diveData(gs).frags || []).length);
    let trips = 0;
    while (trips < 2 && gs.stamina > 0.2 * gs.maxStamina + 8 && minute() < 1260) {
      trips++;
      advance(P5_TRAVEL_MIN);
      if (isDiveDay && trips === 1) dive();
      const zone = bestZone();
      let napped = false;
      const st0 = gs.stamina, c0 = gs.coins + gs.basket.reduce((s, f) => s + getSellPrice(f), 0);
      while (minute() < 1290) {
        if (gs.stamina <= 0.2 * gs.maxStamina) {
          if (!napped && gs.stamina < gs.maxStamina - 25) { napped = true; gs.stamina = Math.min(gs.maxStamina, gs.stamina + 25); continue; }
          // an energy bar when a stamina point of fishing clearly beats its price (and the daily limit allows)
          const barMax = typeof P5_BARS_PER_DAY === 'number' ? P5_BARS_PER_DAY : 99, price = SHOP('energy_bar').price;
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
      emptyBasket(); sellStacks();
      { // running estimate of what a stamina point of fishing earns (fresh sale value of the catch)
        const used = st0 - gs.stamina + 30 * (day.bars || 0) + (napped ? 25 : 0);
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
    const reserve = 80 + 100 * ((brRoom().fry || []).length > 0 ? 1 : 0);
    shop(reserve);
    advance(Math.max(0, 1200 - minute()));
    tankChores(); watchTank(TANK_VIEW_S * 0.6); manageBreeding(); emptyBasket();
    contestNight();
    advance(Math.max(0, 1380 - minute())); // 23:00, bed before midnight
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
    });
    Game._sleeping = false; Game._p5Busy = false;
    Game._p5EndDay('sleep');
    Game._sleeping = false; Clock.release('sleep');
    closeModals();
    const br = brRoom(); if (day.nightEggs) br._clutches = (br._clutches || 0) + 1;
    if (br.eggs && br.eggs.some(e => e.laidAt >= Game._morningMs(gs.clock.day) - 1)) br._clutches = (br._clutches || 0) + 1;
    day.coinsEnd = gs.coins; day.net = gs.coins - coins0;
    rows.push(day);
  }
  return { rows, stats, diveStats, firsts, exploits: exploitChecks() };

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
  out.dropsCapPerDay = AQ.DROP_CAP;
  out.invaderMaxPerDay = Math.max(...Object.values(P7_INVADERS).map(i => i.reward[1]));
  out.passoutFineCap = typeof P5_PASSOUT_FINE_CAP === 'number' ? P5_PASSOUT_FINE_CAP : 'none (10%)';
  out.barsPerDay = typeof P5_BARS_PER_DAY === 'number' ? P5_BARS_PER_DAY : 'unlimited';
  out.bountyRefreshRealHours = BOUNTY_REFRESH_MS / 3600000;
  return out;
  }
}

/* ======================================================================
   Node side: run seeds, average, print
   ====================================================================== */
const INCOME = ['fishing', 'tickets', 'bred', 'lab', 'bounty', 'dive', 'chapter', 'drops', 'login', 'other'];
const SPEND = ['gear', 'decor', 'food', 'repair', 'other'];

async function main() {
  const browser = await chromium.launch();
  const all = [];
  for (let s = 0; s < SEEDS; s++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(ROOT, 'index.html'));
    await page.waitForTimeout(400);
    const r = await page.evaluate(simulate, { days: DAYS, seed: 1234 + s * 7919 });
    if (errs.length && !QUIET) console.error(`seed ${s}: ${errs.length} page errors, first: ${errs[0]}`);
    all.push(r);
    await page.close();
  }
  await browser.close();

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
    row.visit = rnd(avg(d, r => r.visitors));
    row.pearls = rnd(avg(d, r => r.pearls));
    row.zones = avg(d, r => r.zones).toFixed(1);
    row.rod = mode(d, r => r.rod);
    row.ch = avg(d, r => r.chapter).toFixed(1);
    row.codex = avg(d, r => r.codex).toFixed(1);
    row.gen = avg(d, r => r.maxGen).toFixed(1);
    row.legend = all.filter(r => r.rows[d].legend).length + '/' + all.length;
    row.bought = all[0].rows[d].bought.join(' ');
    table.push(row);
  }
  const cols = ['day', 'income', 'earned', 'fishing', 'tickets', 'bred', 'lab', 'dive', 'bounty', 'chapter', 'spent', 'coins', 'visit', 'stars', 'pearls', 'zones', 'rod', 'ch', 'codex', 'gen', 'legend'];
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
  console.log('  first legendary owned day      :', firstDay(r => r.legend));
  console.log('  pearls enough for a pearl-shop legendary:', firstDay(r => r.pearlLegend));
  console.log('  contest nights                 :', all.map(r => r.rows.filter(x => x.contest).map(x => `d${x.day} ${x.contest}`).join(',') || '—').join(' | '));
  const st = all[0].stats;
  console.log('\nfight stats (seed 0):', Object.entries(st.byRarity).map(([k, v]) => `${k} ${v.landed}/${v.hooked} landed, avg ${(v.t / v.hooked).toFixed(1)}s`).join(' · '));
  console.log('  casts', st.casts, 'lands', st.lands, 'lost', st.lost, '| dives', all[0].diveStats.dives, 'chests', all[0].diveStats.chests);
  console.log('\nfishing coins per stamina (seed 0) d1/d7/d14/d21/d30:', [0, 6, 13, 20, 29].map(d => all[0].rows[d] && all[0].rows[d].perStamina).join(' / '),
    '| energy bars eaten (avg/day, last week):', (all.reduce((s, r) => s + r.rows.slice(-7).reduce((a, x) => a + x.bars, 0), 0) / all.length / 7).toFixed(1));
  console.log('exploit checks:', JSON.stringify(all[0].exploits));
  if (JSON_OUT) require('fs').writeFileSync(JSON_OUT, JSON.stringify({ table, raw: all.map(r => r.rows) }, null, 1));
}
main().catch(e => { console.error(e); process.exit(1); });
