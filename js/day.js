'use strict';
// AquaWorld — 一天的循环（阶段 5）：时钟事件、体力 2.0、出海/回家、睡觉、晕倒、日结算数据、存档字段
/* ==========================================================================
   PHASE 5 — THE DAY LOOP
   Loaded right after game.js. Adds functions to Game with Object.assign and wraps a few
   existing ones at runtime (goToZone, switchScene, FishingScene#_commitCatch, SaveSystem
   save/migrate), so game.js / save.js / fishing.js only carry tiny hook edits.
   ========================================================================== */
const P5_SAVE_KEYS = ['clock', 'player', 'maxStamina', 'today', 'story'];
const P5_MAX_STAMINA_CAP = 250;
const P5_TRAVEL_MIN = 30;        // boat ride out / home: 30 game minutes
const P5_PASSOUT_FINE = 0.10;    // passing out costs 10% of your coins…
const P5_PASSOUT_FINE_CAP = 1500; // …but never more than this (phase 9C: a sting, not a lost week of savings)
const P5_BAR_STAMINA = 30, P5_BARS_PER_DAY = 2; // energy bars: +30 each, at most 2 a day (useful, not a money pump)

Object.assign(Game, {
  _onTrip: false, _sleeping: false, _p5Pending: null, _p5Busy: false,

  /** Fill / repair every phase-5 field on this.state (new game, load). Called from _startGame. */
  _p5InitState() {
    const gs = this.state; if (!gs) return;
    const pend = this._p5Pending; this._p5Pending = null;
    if (pend) { for (const k of P5_SAVE_KEYS) if (pend[k] !== undefined && pend[k] !== null) gs[k] = pend[k]; if (Number.isFinite(pend.stamina)) gs.stamina = pend.stamina; }
    Clock.ensure(gs);
    if (!gs.player || typeof gs.player !== 'object') gs.player = {};
    if (typeof gs.player.name !== 'string' || !gs.player.name.trim()) gs.player.name = '团子';
    if (typeof Cat === 'undefined' || !Cat.COATS || !Cat.COATS[gs.player.coat]) gs.player.coat = 'white'; // V4-R: 团子's coat (saved with gs.player; old saves → 纯白)
    gs.maxStamina = Math.max(100, Math.min(P5_MAX_STAMINA_CAP, Math.round(Number(gs.maxStamina) || 100)));
    gs.stamina = Math.max(0, Math.min(gs.maxStamina, Number.isFinite(gs.stamina) ? gs.stamina : gs.maxStamina));
    if (!gs.today || typeof gs.today !== 'object' || gs.today.day !== gs.clock.day) gs.today = this._p5FreshToday();
    if (typeof Story !== 'undefined') Story.ensure(gs);
    gs.napUsedThisTrip = false; this._onTrip = false; this._sleeping = false; this._p5Busy = false;
    for (const h of ['sleep', 'travel', 'exercise']) Clock.release(h);
    this._p5TrackCoins(gs);
    const br = gs.breedRoom || {};
    this._p5Breed = { eggs: (br.eggs || []).filter(e => !e.hatched).length, fry: (br.fry || []).length };
  },
  _p5FreshToday() {
    const gs = this.state;
    return { day: gs.clock.day, catches: [], coinsEarned: 0, coinsSpent: 0, coinLoss: 0,
      codexStart: Object.keys(gs.collection || {}), eggsLaid: 0, eggsHatched: 0, exercised: false, passedOut: false };
  },
  /** Coins earned / spent today: an accessor on this state's `coins` records every change. */
  _p5TrackCoins(gs) {
    let v = Number(gs.coins) || 0;
    const game = this;
    Object.defineProperty(gs, 'coins', {
      configurable: true, enumerable: true,
      get() { return v; },
      set(n) {
        n = Number(n) || 0; const d = n - v; v = n;
        const td = gs.today; if (!td || game._p5NoTrack || !d) return;
        if (d > 0) td.coinsEarned += d; else td.coinsSpent -= d;
      },
    });
  },
  /** 1 s tick (from _startGame): eggs laid / hatched today, read off gs.breedRoom. */
  _p5Tick() {
    const gs = this.state, td = gs && gs.today, br = gs && gs.breedRoom; if (!td || !br) return;
    const eggs = (br.eggs || []).filter(e => !e.hatched).length, fry = (br.fry || []).length;
    const prev = this._p5Breed || { eggs, fry };
    const hatched = Math.max(0, fry - prev.fry);
    td.eggsHatched += hatched;
    const laid = eggs - prev.eggs + hatched;
    if (laid > 0) td.eggsLaid += laid;
    this._p5Breed = { eggs, fry };
  },

  /* ---------- navigation & travel ---------- */
  /** Top-tab navigation (UIManager binds the tabs here). 捕捞 opens the dock map unless already out on the water. */
  navTab(s) {
    if (this._p5Busy || this._sleeping) return;
    if (s === 'fishing') { if (this.scene === 'dive' && this._onTrip) this.switchScene('fishing'); else if (this.scene !== 'fishing') this.switchScene('zones'); return; }
    if ((this.scene === 'fishing' || this.scene === 'dive') && this._onTrip) { this.goHome(['home', 'tank', 'breed'].includes(s) ? s : 'city'); return; }
    this.switchScene(s);
  },
  /** Leave the house (door → town, arch → aquarium). */
  leaveHome(dest) { if (this._p5Busy || this._sleeping) return; this.switchScene(dest || 'city'); },
  /** Advance the clock `min` minutes spread over `ms` real ms (travel / exercise); normal ticking is held meanwhile. */
  _p5SpendTime(min, ms, hold, done) {
    Clock.hold(hold);
    let spent = 0;
    const timer = setInterval(() => {
      if (spent >= min || Clock.state().minute >= CLOCK_PASS_OUT || !this.state) { clearInterval(timer); Clock.release(hold); done && done(); return; }
      spent += Clock.advance(1) || min; UIManager._updateEnvStrip?.();
    }, Math.max(25, ms / min));
    return timer;
  },
  /** 回家: a short boat ride (+30 min) back to the dock, ending at home (or another scene). */
  goHome(target = 'home') {
    if (this._p5Busy || this._sleeping) return;
    this._p5Busy = true;
    UIManager.p5Travel(true, target === 'city' ? '坐船回码头…' : '坐船回家…', P5_TRAVEL_MIN);
    this._p5SpendTime(P5_TRAVEL_MIN, 1500, 'travel', () => {
      this._p5Busy = false;
      UIManager.p5Travel(false);
      if (this._sleeping) return; // passed out on the way
      this._onTrip = false;
      this.switchScene(target);
      GameBus.emit('travel:home', target);
    });
  },

  /* ---------- stamina 2.0 ---------- */
  useEnergyBar() {
    const gs = this.state, inv = gs.inventory || (gs.inventory = {});
    if (!(inv.energy_bar > 0)) { this.notify('没有能量棒了，去商场买一根吧（60 金币）', 'warning'); return false; }
    const mx = gs.maxStamina || 100;
    if ((gs.stamina ?? 0) >= mx) { this.notify('体力是满的，先留着吧', 'info'); return false; }
    const td = gs.today || {};
    if ((td.bars || 0) >= P5_BARS_PER_DAY) { this.notify(`今天已经吃了 ${P5_BARS_PER_DAY} 根能量棒，再吃要撑坏啦。睡一觉吧`, 'warning'); return false; }
    inv.energy_bar--; td.bars = (td.bars || 0) + 1;
    gs.stamina = Math.min(mx, (gs.stamina ?? 0) + P5_BAR_STAMINA);
    AudioManager.sfxCoin?.();
    this.notify('咔嚓咔嚓～吃了一根能量棒，体力 +30', 'success');
    UIManager.updateHUD(); this._requestAutosave();
    return true;
  },
  /** Treadmill at home: once a day, 1 game hour and 10 stamina for +2 max stamina (cap 250). */
  exercise() {
    const gs = this.state, td = gs.today;
    if (this._p5Busy || this._sleeping) return false;
    if (td.exercised) { this.notify('今天已经锻炼过啦，明天再来吧', 'info'); return false; }
    const cost = typeof V7Day !== 'undefined' ? V7Day.cost('exercise') : 10; // V7-A: costs live in one helper
    if ((gs.stamina ?? 0) < cost) { this.notify('体力不够了…先休息一下吧', 'warning'); return false; }
    if (Clock.minutesUntilPassOut() <= 60) { this.notify('太晚了，先睡觉吧', 'warning'); return false; }
    this._p5Busy = true;
    if (this.home) this.home.startTreadmill(2.6);
    this._p5SpendTime(60, 2600, 'exercise', () => {
      this._p5Busy = false;
      td.exercised = true;
      gs.stamina = Math.max(0, (gs.stamina ?? 0) - cost); // V7-A
      const before = gs.maxStamina || 100;
      gs.maxStamina = Math.min(P5_MAX_STAMINA_CAP, before + 2);
      if (gs.maxStamina > before) this.notify(`锻炼完成！体力上限 +2（现在 ${gs.maxStamina}）`, 'achievement');
      else this.notify('锻炼完成！体力上限已经练到顶啦', 'success');
      if (this.home) this.home._floater(gs.maxStamina > before ? '上限 +2' : '呼～', this.home.cat.x, -96);
      UIManager.updateHUD(); this._requestAutosave();
      GameBus.emit('exercise');
    });
    return true;
  },

  /* ---------- sleep / pass-out / new day ---------- */
  askSleep() {
    if (this._sleeping || this._p5Busy) return;
    const late = Clock.isAfterMidnight(), mx = this.state.maxStamina || 100, early = !late && getGameHour() < 18;
    UIManager.p5Confirm({
      title: early ? '现在就睡吗？' : '要睡觉了吗？', icon: 'sleep',
      body: (early ? `现在才 ${Clock.hhmm()}，今天剩下的时间就过去啦。<br>` : '') +
        (late ? `已经过了午夜，睡一觉只能恢复到 <b>${Math.round(mx * 0.75)}</b> 体力（75%）。` : `睡个好觉，体力会<b>全部恢复</b>（${mx}）。`),
      ok: '睡觉', cancel: '再等等',
      onOk: () => this.sleep(),
    });
  },
  sleep() {
    if (this._sleeping || !this.state) return;
    this._sleeping = true; Clock.hold('sleep');
    AudioManager.sfxSleep?.();
    UIManager.closePanel();
    const go = () => UIManager.p5Fade(true, { text: 'zzz…', ms: 900 }, () => this._p5EndDay('sleep'));
    if (this.scene === 'home' && this.home) this.home.goToBed(go); else go();
  },
  _passOut() {
    if (this._sleeping || !this.state) return;
    this._sleeping = true; Clock.hold('sleep');
    UIManager.closePanel(); UIManager.p5CloseModal(true); UIManager.p5Travel(false);
    if (this.fishing) { this.fishing.pointerDown = false; this.fishing.spaceDown = false; }
    UIManager.p5Fade(true, { text: `${this.state.player.name}撑不住睡着了…`, sub: '迷迷糊糊中，好像有人把你背上了船……', ms: 1400, hold: 1600 }, () => this._p5EndDay('passout'));
  },
  _p5EndDay(kind) {
    const gs = this.state; if (!gs) return;
    let loss = 0;
    if (kind === 'passout') {
      loss = Math.min(P5_PASSOUT_FINE_CAP, Math.floor(Math.max(0, gs.coins) * P5_PASSOUT_FINE));
      this._p5NoTrack = true; gs.coins = Math.max(0, gs.coins - loss); this._p5NoTrack = false;
      gs.today.coinLoss = loss; gs.today.passedOut = true;
    }
    this._p5Tick(); // flush today's breed-room counts
    const aqua = typeof Aquarium !== 'undefined' ? Aquarium.endDay(gs) : null; // phase 7: tickets, stars, comments
    const summary = this._p5Summary(kind);
    summary.aqua = aqua;
    const mx = gs.maxStamina || 100, afterMid = Clock.isAfterMidnight();
    gs.stamina = kind === 'passout' ? Math.round(mx * 0.5) : afterMid ? Math.round(mx * 0.75) : mx;
    summary.wakeStamina = gs.stamina; summary.maxStamina = mx;
    Clock.nextDay(gs);
    gs.today = this._p5FreshToday();
    if (typeof Aquarium !== 'undefined') Aquarium.overnight(gs);
    // phase 7: breeding runs on game days — eggs are laid / hatch at 06:00, i.e. over night.
    // Process the morning now so the summary reports them (and today's counters start clean).
    const br = gs.breedRoom;
    if (br) {
      const cnt = () => ({ eggs: (br.eggs || []).filter(e => !e.hatched).length, fry: (br.fry || []).length });
      const before = cnt();
      this._quietBreed = true; try { this._checkBreedRoom(); } finally { this._quietBreed = false; }
      const after = cnt(), hatched = Math.max(0, after.fry - before.fry), laid = Math.max(0, after.eggs - before.eggs + hatched);
      summary.nightEggs = laid; summary.nightHatched = hatched;
      summary.eggsLaid += laid; summary.eggsHatched += hatched;
      this._p5Breed = after;
    }
    gs.napUsedThisTrip = false; this._onTrip = false;
    if (this.scene !== 'home') this.switchScene('home');
    if (this.home) { const c = this.home.cat; c.state = 'sleep'; c.x = 600; c.until = 1e9; c.waking = false; }
    this._autosave();
    GameBus.emit('day:end', summary);
    AudioManager.stingDaySummary?.();
    UIManager.showDaySummary(summary, () => this._p5Wake(summary));
  },
  _p5Wake(summary) {
    if (this.home) this.home.wakeUp();
    UIManager.p5Fade(false, { ms: 1100 }, () => {
      this._sleeping = false; Clock.release('sleep');
      this.notify(`☀️ 早安！${Clock.dateLabel()}，今天${Clock.todayForecastText()}`, 'achievement');
      if (summary.kind === 'passout' && summary.coinLoss) setTimeout(() => this.notify(`铁钩船长把你送回了家，还收了 ${summary.coinLoss} 金币船费…`, 'warning'), 900);
      UIManager.updateHUD();
      GameBus.emit('day:start', this.state.clock);
    });
  },
  /** Everything the 日结算 card shows. */
  _p5Summary(kind) {
    const gs = this.state, td = gs.today, c = gs.clock;
    const start = new Set(td.codexStart || []);
    return {
      kind, day: c.day, minute: c.minute, name: gs.player.name,
      catches: (td.catches || []).slice(), coinsEarned: td.coinsEarned, coinsSpent: td.coinsSpent, coinLoss: td.coinLoss || 0,
      newCodex: Object.keys(gs.collection || {}).filter(k => !start.has(k)).map(Number),
      eggsLaid: td.eggsLaid, eggsHatched: td.eggsHatched, exercised: td.exercised,
      tomorrowDay: c.day + 1, tomorrowWeather: (c.wx && c.wx.tomorrow) || 'sunny', coins: gs.coins,
    };
  },
});

// Clock events → day loop
GameBus.on('clock:passout', () => Game._passOut());
GameBus.on('clock:warn', k => {
  const n = Game.state?.player?.name || '团子';
  const msg = { late: `已经 22:00 了，${n}开始打哈欠了…`, midnight: '午夜了！现在睡觉只能恢复 75% 体力', one: '凌晨 1 点…再不回家就要在外面睡着了', half: `${n}的眼皮在打架…02:00 会撑不住的！` }[k];
  if (msg) Game.notify(msg, k === 'late' ? 'info' : 'warning');
});
GameBus.on('clock:weather', w => { if (w !== 'night' && Game.state) Game.notify(`天气变了：${WEATHER_TYPES[w]?.name || w}`, 'info'); });

// Going out from the dock costs 30 game minutes, ticked during the existing boat animation.
(() => {
  const orig = Game.goToZone;
  Game.goToZone = function (zoneId) {
    if (!this.state.unlockedZones.includes(zoneId) || this._p5Busy || this._sleeping || this.scene === 'fishing' || this.scene === 'dive') return orig.call(this, zoneId);
    this.state.napUsedThisTrip = false; // a new trip: one nap available again
    this._p5Busy = true;
    UIManager.p5Travel(true, '出海中…', P5_TRAVEL_MIN, true);
    this._p5SpendTime(P5_TRAVEL_MIN, 2300, 'travel', () => { this._p5Busy = false; UIManager.p5Travel(false); });
    const r = orig.call(this, zoneId);
    this._onTrip = true;
    return r;
  };
  const origSwitch = Game.switchScene;
  Game.switchScene = function (s) {
    const trip = this._onTrip;
    const r = origSwitch.call(this, s);
    if ((s === 'fishing' || s === 'dive') && trip) this._onTrip = true; // fishing / diving (phase 8) keep the trip going
    GameBus.emit('scene', s);
    return r;
  };
})();

// Today's catches (for the day summary) — every committed catch passes through here.
(() => {
  const P = FishingScene.prototype, orig = P._commitCatch;
  P._commitCatch = function (fish) {
    const info = orig.call(this, fish);
    const td = this.gs.today;
    if (td) td.catches.push({ type: fish.type, rarity: fish.def.rarity, cm: fish.lengthCm || 0 });
    GameBus.emit('catch', fish, info);
    return info;
  };
})();

// Save / load: persist the phase-5 fields without touching save.js.
(() => {
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) {
        for (const k of P5_SAVE_KEYS) if (gs[k] !== undefined) d[k] = JSON.parse(JSON.stringify(gs[k]));
        d.stamina = gs.stamina;
        localStorage.setItem(this.KEY, JSON.stringify(all));
      }
    } catch (e) { console.warn('phase-5 save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const raw = data || {};
    const keep = { stamina: raw.stamina, maxStamina: raw.maxStamina };
    const hadStory = !!(raw.story && typeof raw.story === 'object');
    const d = origMigrate.call(this, data);
    // migration defaults: day 1 at 06:00; an old save that already has a collection skips the tutorial
    if (!d.clock || typeof d.clock !== 'object') d.clock = { day: 1, minute: CLOCK_DAY_START };
    d.maxStamina = Math.max(100, Math.min(P5_MAX_STAMINA_CAP, Number(keep.maxStamina) || 100));
    d.stamina = Number.isFinite(keep.stamina) ? Math.max(0, Math.min(d.maxStamina, keep.stamina)) : d.maxStamina;
    if (!d.player || typeof d.player !== 'object') d.player = { name: '团子' };
    if (!hadStory) d.story = Object.keys(d.collection || {}).length ? { step: 'done', done: true, letterRead: true, migrated: true } : null;
    Game._p5Pending = { clock: d.clock, player: d.player, maxStamina: d.maxStamina, stamina: d.stamina, today: d.today, story: d.story };
    return d;
  };
})();
