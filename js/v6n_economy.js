'use strict';
// AquaWorld — V6-N 数值总把关和防刷：读档不重抽、每日收入上限、跳过日子的代价（睡前预告 + 季节限定倒计时）
/* ==========================================================================
   V6-N — ECONOMY CHECK & ANTI-EXPLOIT (docs/PLAN_V6.md §1 N). Hooks / wraps only, plus a few constants marked
   // V6-N in their own files (DIVE_LOOT in js/core/content.js, HARBOR_MARKET.stallCap in js/harbor_data.js, the
   chest cap in js/scenes/dive.js, FISH_LEVEL_MULT in js/core/data.js).

   1. Reloading does not re-roll. Outcomes that matter draw from a generator seeded by the save's own seed
      (gs.events.seed, already saved by js/events.js) + the game day + what is being rolled:
        chest / clam loot ('chest|day|chest key'), breeding (eggs, clutch size, offspring genomes, fry genders:
        'breed|day|pair|counts'), the shiny fish that swims by ('shiny|day|n-th sighting') and tomorrow's weather
        ('wx|day'). The market / bounties / dailies / fish runs were already seeded per game day (V5-O, V3-G, V4-D).
   2. Daily caps, each with a line in the world:
        treasure coins from chests + clams (DIVE_LOOT.dayCoinCap, js/scenes/dive.js) 「今天的宝箱都被你翻遍啦，明天再来」
        the home tank's ticket income before the public aquarium opens, by star level (V6N.HOME_TICKET_CAP)
        the public aquarium: income above V6N.EXPO_SOFT_CAP a day is paid at V6N.EXPO_OVER_K (a soft cap)
        小帆's harbor stall: HARBOR_MARKET.stallCap fish / stacks per market day
        小憩: V6N.NAPS_PER_DAY a day (it reset per boat trip: home + out again = 60 game minutes for +25 stamina)
        the login gift: a day you slept through (went to bed less than V6N.LOGIN_MIN_AWAKE game minutes after
        06:00) earns no gift the next morning (sleeping at 06:00 seven times paid a whole week of gifts in ~2 minutes)
   3. Skipping days costs something you can see: the sleep confirm previews tomorrow (date · festival / weather /
      fish run / seasonal species about to leave) and, before 18:00, what today still has open; the quest log has a
      「季节限定」 countdown for species leaving at the end of the season.
   4. 难度 presets 轻松 / 标准 / 硬核 (V6N_DIFF below): multipliers on sell prices, shop prices and the daily caps.
   State: gs.v6n = { v, noGiftDay, diff } (SaveSystem hooks, js/day.js pattern); daily counters live in gs.today
   (treasure, naps — saved with the day by js/day.js) and in the harbor's market-day record (stall).
   ========================================================================== */
const V6N = {
  HOME_TICKET_CAP: [150, 300, 500, 750, 1000], // home tank tickets a day by aquarium stars (was a flat EXPO.PRIVATE_CAP 1200)
  EXPO_SOFT_CAP: 3000,       // public aquarium income a day paid in full…
  EXPO_OVER_K: 0.5,          // …above it, visitors' spending counts at this rate
  NAPS_PER_DAY: 2,           // 小憩 a day (still at most one per boat trip)
  LOGIN_MIN_AWAKE: 180,      // game minutes awake (after 06:00) for the next morning's login gift
  LEAVING_DAYS: 7,           // seasonal species show a countdown in their season's last week

  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  st(gs = this.gs()) {
    if (!gs) return null;
    const s = gs.v6n && typeof gs.v6n === 'object' && !Array.isArray(gs.v6n) ? gs.v6n : (gs.v6n = {});
    s.v = 1;
    if (!Number.isFinite(s.noGiftDay)) s.noGiftDay = 0;
    return s;
  },
  day() { try { return Clock.state().day || 1; } catch (e) { return 1; } },

  /* ---------- 1. seeded rolls ---------- */
  /** The save's own seed (js/events.js keeps gs.events.seed in the save). */
  seed(gs = this.gs()) {
    try { const e = typeof GameEvents !== 'undefined' && gs ? GameEvents.ensure(gs) : null; return e && Number.isFinite(e.seed) ? e.seed : 0; } catch (e) { return 0; }
  },
  rng(key, gs = this.gs()) {
    let a = _strHash(`${this.seed(gs)}|${key}`) || 1;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },
  /** Run fn with Math.random drawing from the seeded generator for `key` (restored afterwards, nesting-safe). */
  withSeed(key, fn, gs = this.gs()) {
    if (!gs) return fn();
    const prev = Math.random; Math.random = this.rng(key, gs);
    try { return fn(); } finally { Math.random = prev; }
  },

  /* ---------- 2. caps ---------- */
  homeTicketCap(gs = this.gs()) {
    const stars = Math.max(1, Math.min(5, (gs && gs.tank && gs.tank.stars) || 1));
    const cap = this.HOME_TICKET_CAP[stars - 1];
    return typeof EXPO !== 'undefined' ? Math.min(cap, EXPO.PRIVATE_CAP) : cap;
  },
  /** Public aquarium income a day after the soft cap. */
  expoEff(raw) { return raw <= this.EXPO_SOFT_CAP ? raw : Math.floor(this.EXPO_SOFT_CAP + (raw - this.EXPO_SOFT_CAP) * this.EXPO_OVER_K); },
  stallLeft() {
    if (typeof Harbor === 'undefined' || typeof HARBOR_MARKET === 'undefined') return Infinity;
    const m = Harbor._mk(); return Math.max(0, (HARBOR_MARKET.stallCap || Infinity) - (m.v6nSold || 0));
  },

  /* ---------- 3. what tomorrow brings ---------- */
  seasonName(s) { return (typeof SEASON_CONFIG !== 'undefined' && SEASON_CONFIG[s] && SEASON_CONFIG[s].name) || ''; },
  /** Can the player fish this species at all right now (an open zone, its route)? */
  _reachable(id, gs) {
    const I = typeof FISH_INFO !== 'undefined' ? FISH_INFO[id] : null, def = FISH_TYPES[id];
    if (!def || !def.catchable || !I || !I.seasons) return false;
    const zones = gs.unlockedZones || ['river'];
    const inZone = !I.zones || I.zones.some(z => zones.includes(z)) || FISHING_ZONES.some(z => zones.includes(z.id) && (z.fishPool || []).includes(id));
    if (!inZone) return false;
    try { if (typeof v4cReachable === 'function' && !v4cReachable(id, gs)) return false; } catch (e) { /* */ }
    return true;
  },
  /** Seasonal species that leave when `day`'s season ends: [{ id, name, caught }] (uncaught first). */
  leaving(day = this.day(), gs = this.gs()) {
    if (!gs || typeof FISH_INFO === 'undefined') return [];
    const s = Clock.seasonOf(day), next = Clock.seasonOf(day + CLOCK_SEASON_DAYS);
    const out = [];
    for (const k of Object.keys(FISH_INFO)) {
      const id = Number(k), I = FISH_INFO[id];
      if (!I || !I.seasons || !I.seasons.includes(s) || I.seasons.includes(next) || !this._reachable(id, gs)) continue;
      out.push({ id, name: FISH_TYPES[id].name, caught: !!(gs.collection && gs.collection[id]) });
    }
    return out.sort((a, b) => (a.caught - b.caught) || a.id - b.id);
  },
  /** Days left in `day`'s season, counting `day` itself. */
  seasonDaysLeft(day = this.day()) { return CLOCK_SEASON_DAYS - Clock.dayOfSeason(day) + 1; },
  /** Tomorrow's fish run without touching today's state. */
  runOn(day) {
    if (typeof GameEvents === 'undefined') return null;
    const e = GameEvents.ensure(); if (!e) return null;
    const keep = { rolled: e.rolled, run: e.run };
    try { GameEvents._rollDay(day, true); return e.run && e.run.day === day ? { ...e.run } : null; }
    catch (err) { return null; } finally { e.rolled = keep.rolled; e.run = keep.run; GameEvents._memo = null; }
  },
  names(list, n = 3) { const a = list.slice(0, n).map(x => x.name); return a.join('、') + (list.length > n ? ` 等 ${list.length} 种` : ''); },
  /** Everything the sleep confirm shows. → { head, lines: [{ k, text }], today: [text] } */
  preview(gs = this.gs()) {
    const day = this.day(), tm = day + 1, s = Clock.seasonOf(tm), ds = Clock.dayOfSeason(tm);
    const fest = typeof GameEvents !== 'undefined' ? GameEvents.festivalOn(tm) : null;
    const head = `明天：${this.seasonName(s)}季第 ${ds} 天 · 周${Clock.weekdayOf(tm)}${fest ? ` · ${fest.short || fest.name}${fest.days > 1 ? `（第 ${fest.dayIdx}/${fest.days} 天）` : ''}` : ''}`;
    const lines = [];
    const wx = Clock.state().wx || {}, wname = typeof WEATHER_TYPES !== 'undefined' && WEATHER_TYPES[wx.tomorrow] ? WEATHER_TYPES[wx.tomorrow].name : '';
    if (wname) lines.push({ k: 'weather', text: `天气：${wname}${typeof GameEvents !== 'undefined' && GameEvents.typhoon(tm) ? '（台风，远洋封海）' : ''}` });
    if (!fest) { const up = typeof GameEvents !== 'undefined' ? GameEvents.upcoming(tm) : null; if (up && up.inDays > 0 && up.inDays <= 5) lines.push({ k: 'fest', text: `${up.fest.short || up.fest.name}：还有 ${up.inDays + 1} 天开始` }); }
    const run = this.runOn(tm);
    if (run) { const z = FISHING_ZONES.find(q => q.id === run.zone); lines.push({ k: 'run', text: `鱼汛：${z ? z.name : run.zone} · ${FISH_TYPES[run.type] ? FISH_TYPES[run.type].name : ''}` }); }
    if (Clock.seasonOf(day) !== s) {
      const gone = this.leaving(day, gs);
      lines.push({ k: 'season', text: `换季：明天入${this.seasonName(s)}${gone.length ? `，${this.seasonName(Clock.seasonOf(day))}季限定的${this.names(gone)}要等明年了` : ''}` });
    } else {
      const left = this.seasonDaysLeft(tm), go = this.leaving(tm, gs);
      if (go.length && left <= this.LEAVING_DAYS) lines.push({ k: 'leaving', text: `季节限定：${this.names(go)} 只剩 ${left} 天` });
    }
    // sleeping before 18:00 skips the rest of today
    const today = [];
    if (!Clock.isAfterMidnight() && getGameHour() < 18) { // V6 fix: not after midnight
      const r = typeof GameEvents !== 'undefined' ? GameEvents.run(day) : null;
      if (r && FISH_TYPES[r.type]) today.push(`今天的鱼汛（${FISH_TYPES[r.type].name}）`);
      const f = typeof GameEvents !== 'undefined' ? GameEvents.festivalOn(day) : null;
      if (f) today.push(`${f.short || f.name}`);
      try { if (typeof Dailies !== 'undefined' && Dailies.active(gs)) { const L = Dailies.list(); const open = L.filter(x => !x.done).length; if (open) today.push(`委托 ${L.length - open}/${L.length}`); } } catch (e) { /* */ }
      try { const fb = gs.flashBounty; if (fb && fb.v5o && fb.status !== 'claimed' && fb.status !== 'expired' && _gameNowMs() < fb.expiresAt) today.push(fb.status === 'complete' ? '限时悬赏（还没领奖）' : '限时悬赏'); } catch (e) { /* */ }
    }
    return { head, lines, today };
  },
  previewHTML(gs = this.gs()) {
    const p = this.preview(gs), IC = { weather: 'sunny', fest: 'star', run: 'fish', leaving: 'time', season: 'spring' };
    const row = l => `<div class="v6n-tl v6n-${l.k}">${typeof icon === 'function' ? icon(IC[l.k] || 'info', 14) : ''}<span>${_esc(l.text)}</span></div>`;
    return `<div class="v6n-tmr"><div class="v6n-th">${_esc(p.head)}</div>${p.lines.map(row).join('')}
      ${p.today.length ? `<div class="v6n-tl v6n-miss">${typeof icon === 'function' ? icon('info', 14) : ''}<span>今天还没做完：${_esc(p.today.join(' · '))}。睡了就错过啦</span></div>` : ''}</div>`;
  },
  /** Quest-log section: seasonal species leaving soon (this season's last week), or how long the season still runs. */
  questHTML(gs = this.gs()) {
    if (!gs || !gs.story || !gs.story.done) return '';
    const day = this.day(), left = this.seasonDaysLeft(day), go = this.leaving(day, gs);
    if (!go.length) return '';
    const s = Clock.seasonOf(day), soon = left <= this.LEAVING_DAYS;
    const chips = go.slice(0, 8).map(x => `<span class="v6n-sp${x.caught ? ' got' : ''}">${_esc(x.name)}${x.caught ? '' : '<i>未收集</i>'}</span>`).join('');
    return `<div class="section-head">${typeof icon === 'function' ? icon('time', 16) : ''}季节限定 <span class="ql-prog v6n-left${soon ? ' soon' : ''}">${soon ? `只剩 ${left} 天` : `还有 ${left} 天换季`}</span></div>
      <div class="v6n-season${soon ? ' soon' : ''}"><div class="v6n-sn">${this.seasonName(s)}季限定的鱼，换季后要等明年：</div><div class="v6n-sps">${chips}${go.length > 8 ? `<span class="v6n-sp more">等 ${go.length} 种</span>` : ''}</div></div>`;
  },
};

/* ---------- 难度 presets: three levers, one place ----------
   sell  × every sale (SELL_PRICE_MULT: fish, stacks, the harbor stall, trolling holds, the price labels)
   shop  × 章鱼店长's coin shop (SHOP_ITEMS prices, rounded to 10)
   caps  × the V6-N daily caps (treasure coins, home tank tickets, the aquarium soft cap, 小帆's stall)
   The anti-exploit rules (seeded rolls, the login rule, naps, chest cooldowns) are the same in every preset.
   Stored in gs.v6n.diff (saved with gs.v6n); saves without it are 标准. */
const V6N_DIFF = {
  easy: { id: 'easy', name: '轻松', sell: 1.25, shop: 0.8, caps: 1.5, desc: '鱼卖得贵一点，东西便宜一点，每日上限更宽松' },
  std:  { id: 'std',  name: '标准', sell: 1,    shop: 1,   caps: 1,   desc: '推荐：第一根好鱼竿要攒上几天' },
  hard: { id: 'hard', name: '硬核', sell: 0.8,  shop: 1.25, caps: 0.7, desc: '鱼价低、东西贵、上限紧，每一枚金币都要精打细算' },
};
const V6N_DIFF_IDS = ['easy', 'std', 'hard'];
Object.assign(V6N, {
  _base: null,
  /** The un-scaled values, captured once (before any preset touches them). */
  _captureBase() {
    if (this._base) return this._base;
    this._base = {
      sell: typeof SELL_PRICE_MULT === 'number' ? SELL_PRICE_MULT : 2,
      shop: typeof SHOP_ITEMS !== 'undefined' ? Object.fromEntries(SHOP_ITEMS.map(i => [i.id, i.price])) : {},
      dive: typeof DIVE_LOOT !== 'undefined' ? DIVE_LOOT.dayCoinCap : 0,
      home: this.HOME_TICKET_CAP.slice(), expo: this.EXPO_SOFT_CAP,
      stall: typeof HARBOR_MARKET !== 'undefined' ? HARBOR_MARKET.stallCap : 0,
    };
    return this._base;
  },
  diffId(gs = this.gs()) { const d = gs && gs.v6n && gs.v6n.diff; return V6N_DIFF[d] ? d : 'std'; },
  diff(gs = this.gs()) { return V6N_DIFF[this.diffId(gs)]; },
  /** Set every lever from the base values for this game's preset. */
  applyDifficulty(gs = this.gs()) {
    const B = this._captureBase(), D = this.diff(gs);
    const r10 = v => v >= 50 ? Math.max(10, Math.round(v / 10) * 10) : Math.max(1, Math.round(v));
    SELL_PRICE_MULT = B.sell * D.sell;
    if (typeof SHOP_ITEMS !== 'undefined') for (const it of SHOP_ITEMS) if (B.shop[it.id] != null) it.price = D.shop === 1 ? B.shop[it.id] : r10(B.shop[it.id] * D.shop);
    if (typeof DIVE_LOOT !== 'undefined') DIVE_LOOT.dayCoinCap = Math.round(B.dive * D.caps);
    this.HOME_TICKET_CAP = B.home.map(v => Math.round(v * D.caps / 10) * 10);
    this.EXPO_SOFT_CAP = Math.round(B.expo * D.caps / 100) * 100;
    if (typeof HARBOR_MARKET !== 'undefined') HARBOR_MARKET.stallCap = Math.max(1, Math.round(B.stall * D.caps));
    return D;
  },
  setDifficulty(id, gs = this.gs()) {
    if (!gs || !V6N_DIFF[id]) return null;
    this.st(gs).diff = id;
    const D = this.applyDifficulty(gs);
    try { UIManager.updateHUD?.(); } catch (e) { /* */ }
    GameBus.emit('v6n:difficulty', id);
    return D;
  },
  /** The three preset buttons (new-game card and 设置). */
  diffButtonsHTML(gs = this.gs()) {
    const cur = this.diffId(gs);
    return `<div class="v6n-diffs" role="radiogroup" aria-label="难度">${V6N_DIFF_IDS.map(id => `<button type="button" class="v6n-diff${id === cur ? ' on' : ''}" role="radio" aria-checked="${id === cur}" data-diff="${id}">${V6N_DIFF[id].name}</button>`).join('')}</div>
      <div class="v6n-diff-desc">${_esc(V6N_DIFF[cur].desc)}</div>`;
  },
  bindDiffButtons(root, onPick) {
    root.querySelectorAll('.v6n-diff').forEach(b => b.onclick = () => { this.setDifficulty(b.dataset.diff); AudioManager.sfxButton?.(); onPick && onPick(b.dataset.diff); });
  },
});

(() => {
  if (typeof Game === 'undefined' || typeof SaveSystem === 'undefined') return;

  /* ---------- 1. seeded rolls ---------- */
  if (typeof DiveScene !== 'undefined') {
    const oc = DiveScene.prototype._openChest;
    DiveScene.prototype._openChest = function (c) {
      const gs = this.gs; return V6N.withSeed(`chest|${Clock.state().day}|${c && c.key}`, () => oc.call(this, c), gs);
    };
  }
  {
    const ob = Game._checkBreedRoom;
    Game._checkBreedRoom = function () {
      const gs = this.state, br = gs && gs.breedRoom; if (!br) return ob.apply(this, arguments);
      const key = `breed|${Clock.state().day}|${br.fishA ? br.fishA.id + ':' + br.fishA.type : '-'}|${br.fishB ? br.fishB.id + ':' + br.fishB.type : '-'}|${(br.eggs || []).length}|${(br.fry || []).length}|${br.lastEggTime || 0}`;
      return V6N.withSeed(key, () => ob.apply(this, arguments), gs);
    };
  }
  if (typeof FishingScene !== 'undefined' && FishingScene.prototype.spawnShiny) {
    const os = FishingScene.prototype.spawnShiny;
    FishingScene.prototype.spawnShiny = function (typeId) {
      const r = typeof Revival !== 'undefined' ? Revival.st(this.gs) : null;
      return V6N.withSeed(`shiny|${Clock.state().day}|${r ? r.shinySeen : 0}`, () => os.call(this, typeId), this.gs);
    };
  }
  {
    const ow = Clock.rollWeather;
    Clock.rollWeather = function (c, forceToday) {
      const gs = V6N.gs(); if (!gs || !c || gs.clock !== c) return ow.call(this, c, forceToday);
      V6N.seed(gs); // make sure the seed exists before Math.random is swapped
      return V6N.withSeed(`wx|${c.day}`, () => ow.call(this, c, forceToday), gs);
    };
  }

  /* ---------- 2. caps ---------- */
  // home tank tickets (before the public aquarium opens): a cap by star level
  if (typeof Aquarium !== 'undefined') {
    const op = Aquarium.payTickets;
    Aquarium.payTickets = function (gs = Game.state) {
      const td = gs && this.today(gs);
      if (td && !(typeof Expo !== 'undefined' && Expo.isOpen(gs))) {
        const cap = V6N.homeTicketCap(gs);
        if (td.tickets > cap) {
          td.tickets = cap;
          if (!td.v6nCap) { td.v6nCap = 1; td.capped = true; setTimeout(() => Game.notify?.(`今天来看鱼的客人都看过啦，小鱼缸的门票就收到这儿（今日上限 ${cap}）。星级越高，上限越高`, 'info'), 300); }
        }
      }
      return op.call(this, gs);
    };
  }
  // the public aquarium: a soft cap on a day's income
  if (typeof Expo !== 'undefined') {
    Expo.payout = function (gs = this.gs()) {
      const td = this.today(gs); if (!td) return 0;
      const raw = Math.floor(td.tickets + td.shop + td.cafe), eff = V6N.expoEff(raw);
      const due = eff - td.credited;
      if (due <= 0) return 0;
      td.credited += due; gs.coins += due;
      gs.expo.total.coins += due;
      if (raw > V6N.EXPO_SOFT_CAP && !td.v6nSoft) { td.v6nSoft = 1; Game.notify?.(`${this.displayName(gs)}今天人山人海！后面排队的游客挤不进咖啡馆和礼品店，收入只算一半啦`, 'info'); }
      UIManager.updateHUD?.();
      return due;
    };
  }
  // 小帆's stall: a number of fish per market day
  if (typeof Harbor !== 'undefined') {
    const of = Harbor.sellFish;
    Harbor.sellFish = function (key) {
      if (this.marketOpen() && V6N.stallLeft() <= 0) return { ok: false, why: `小帆：今天的鱼篓装满啦（每次集市收 ${HARBOR_MARKET.stallCap} 条），下周六再来吧！` };
      const r = of.call(this, key);
      if (r && r.ok) { const m = this._mk(); m.v6nSold = (m.v6nSold || 0) + 1; const left = V6N.stallLeft(); if (left <= 2) r.text += left ? `（小帆的鱼篓还能装 ${left} 条）` : '（小帆的鱼篓装满啦）'; }
      return r;
    };
  }
  // 小憩: a couple a day
  {
    const orest = Game.restStamina;
    Game.restStamina = function () {
      const gs = this.state, td = gs && gs.today;
      if (td && !gs.napUsedThisTrip && (gs.stamina ?? 100) < (gs.maxStamina || 100) && (td.naps || 0) >= V6N.NAPS_PER_DAY) {
        this.notify(`今天已经小憩 ${V6N.NAPS_PER_DAY} 次啦，再睡就变成懒猫了。回家好好睡一觉吧`, 'warning'); return;
      }
      const before = gs && gs.stamina;
      const r = orest.apply(this, arguments);
      if (td && gs.stamina > before) td.naps = (td.naps || 0) + 1;
      return r;
    };
  }
  // login gift: not for a day slept through
  {
    const oend = Game._p5EndDay;
    Game._p5EndDay = function (kind) {
      const gs = this.state;
      if (gs && gs.clock && kind === 'sleep' && gs.clock.minute - CLOCK_DAY_START < V6N.LOGIN_MIN_AWAKE) V6N.st(gs).noGiftDay = gs.clock.day + 1;
      return oend.apply(this, arguments);
    };
  }
  if (typeof V5Q !== 'undefined') {
    const ol = V5Q.login;
    V5Q.login = function (gs = (typeof Game !== 'undefined' && Game.state), quiet = false) {
      if (gs && gs.clock) {
        const s = V6N.st(gs), day = Math.max(1, gs.clock.day | 0);
        if (s.noGiftDay === day && gs.loginGameDay !== day) {
          gs.loginGameDay = day; gs.lastLoginDate = 'G' + day; // the streak waits (not reset, not advanced)
          if (!quiet) setTimeout(() => { if (Game.state === gs) Game.notify(`昨天一睁眼就又睡了，今天没有签到礼物哦（醒着玩上 ${V6N.LOGIN_MIN_AWAKE / 60} 小时再睡吧）`, 'info'); }, 900);
          return null;
        }
      }
      return ol.call(this, gs, quiet);
    };
  }

  /* ---------- 3. the sleep confirm previews tomorrow ---------- */
  Game.askSleep = function () {
    if (this._sleeping || this._p5Busy) return;
    const late = Clock.isAfterMidnight(), mx = this.state.maxStamina || 100, early = !late && getGameHour() < 18;
    let pv = ''; try { pv = V6N.previewHTML(this.state); } catch (e) { console.warn('V6-N preview', e); }
    UIManager.p5Confirm({
      title: early ? '现在就睡吗？' : '要睡觉了吗？', icon: 'sleep',
      body: (early ? `现在才 ${Clock.hhmm()}，今天剩下的时间就过去啦。<br>` : '') +
        (late ? `已经过了午夜，睡一觉只能恢复到 <b>${Math.round(mx * 0.75)}</b> 体力（75%）。` : `睡个好觉，体力会<b>全部恢复</b>（${mx}）。`) + pv,
      ok: '睡觉', cancel: '再等等',
      onOk: () => this.sleep(),
    });
  };
  if (typeof QuestLog !== 'undefined') {
    const oh = QuestLog.html;
    QuestLog.html = function () {
      const h = oh.apply(this, arguments);
      try { if (QuestLog.tab === 'guide') return h; /* V6 fix: not in the 解锁指南 tab */ const q = V6N.questHTML(); if (!q) return h; const i = h.lastIndexOf('<div class="ql-foot">'); return i < 0 ? h + q : h.slice(0, i) + q + h.slice(i); } catch (e) { return h; }
    };
  }

  /* ---------- save / load gs.v6n (pattern of js/day.js) ---------- */
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.v6n) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.v6n = JSON.parse(JSON.stringify(gs.v6n)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V6-N save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const v = data && data.v6n && typeof data.v6n === 'object' ? JSON.parse(JSON.stringify(data.v6n)) : null;
    const d = origMigrate.call(this, data);
    Game._v6nPending = v;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v6nPending; this._v6nPending = null;
    if (gs) { gs.v6n = pend || {}; V6N.st(gs); V6N.applyDifficulty(gs); } // 难度: saves without one are 标准
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v6nPending = null; return origNew.apply(this, arguments); };
})();

/* ---------- 难度 UI: on the new-game naming card (next to the coat picker) and in 设置 ---------- */
(() => {
  if (typeof UIManager === 'undefined') return;
  const oLetters = UIManager.openLetters;
  UIManager.openLetters = function (opts = {}) {
    const r = oLetters.apply(this, arguments);
    if (opts && opts.naming) {
      const card = document.querySelector('.lt-naming'), inp = card && card.querySelector('.lt-name');
      if (inp && !card.querySelector('.v6n-diffs')) {
        const box = document.createElement('div'); box.className = 'v6n-diffbox lt-diffbox';
        const paint = () => { box.innerHTML = `<div class="v6n-diff-q">难度（以后可以在设置里改）</div>${V6N.diffButtonsHTML()}`; V6N.bindDiffButtons(box, paint); };
        paint(); inp.parentNode.insertBefore(box, inp);
      }
    }
    return r;
  };
  const oSettings = UIManager._settings;
  UIManager._settings = function (gs) {
    const r = oSettings.apply(this, arguments);
    const el = this._c && this._c('settings'); if (!el || !gs) return r;
    const sec = document.createElement('div'); sec.className = 'settings-section v6n-diff-section';
    const paint = () => {
      sec.innerHTML = `<div class="section-head">${icon('star', 16)}难度</div><div class="settings-card"><div class="settings-row v6n-diff-row">${V6N.diffButtonsHTML(gs)}</div></div>`;
      V6N.bindDiffButtons(sec, id => { paint(); Game.notify?.(`难度改为「${V6N_DIFF[id].name}」：鱼价 ×${V6N_DIFF[id].sell}，商场 ×${V6N_DIFF[id].shop}，每日上限 ×${V6N_DIFF[id].caps}`, 'info'); Game._requestAutosave?.(); });
    };
    paint(); el.insertBefore(sec, el.firstChild);
    return r;
  };
})();
