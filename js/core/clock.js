'use strict';
// AquaWorld — 存档内游戏时钟（阶段 5）
/* ============================================
   GAME CLOCK (save-based)
   - State lives in the save: gs.clock = { day:1, minute:360, wx:{…} }.
     minute counts from 00:00 of the current day and runs 06:00 (360) → 02:00 next morning (1560).
   - 1 real second = 1 game minute while playing. Paused on the title screen, while a panel or
     modal is open, while the tab is hidden, and while something holds it (Clock.hold(name)).
   - Seasons: 28 days each (春夏秋冬), a year is 112 days.
   - Weather: a daily forecast rolled at day start from a season-weighted table, with at most one
     mid-day change. Clear nights report the existing 'night' weather key.
   - Loaded right after genes.js: the global time functions below REPLACE the Date.now()-based
     ones there (later function declarations win), so every caller now reads the save clock.
   ============================================ */

/** Tiny event bus shared by the phase-5 systems (clock, day loop, story, home). */
const GameBus = {
  _h: {},
  on(ev, fn) { (this._h[ev] || (this._h[ev] = [])).push(fn); return fn; },
  off(ev, fn) { const a = this._h[ev]; if (a) this._h[ev] = a.filter(f => f !== fn); },
  emit(ev, ...args) {
    for (const fn of (this._h[ev] || []).slice()) { try { fn(...args); } catch (e) { console.warn('GameBus', ev, e); } }
  },
};

const CLOCK_DAY_START = 360;   // 06:00
const CLOCK_MIDNIGHT  = 1440;  // 00:00 (next day)
const CLOCK_PASS_OUT  = 1560;  // 02:00 (next day)
const CLOCK_SEASON_DAYS = 28;
const CLOCK_SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const CLOCK_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

// Season-weighted daily weather (keys of WEATHER_TYPES; 'night' is derived from clear skies after dark)
const WEATHER_TABLE = {
  spring: { sunny: 4, cloudy: 3, rainy: 3, storm: 0.5, fog: 1.5 },
  summer: { sunny: 6, cloudy: 2, rainy: 1.5, storm: 1.5, fog: 0.3 },
  autumn: { sunny: 4, cloudy: 3, rainy: 2, storm: 0.7, fog: 2 },
  winter: { sunny: 3, cloudy: 4, rainy: 1.5, storm: 0.8, fog: 2.5 },
};
// What a day's weather can turn into around midday
const WEATHER_SHIFT = {
  sunny: ['cloudy'], cloudy: ['sunny', 'rainy'], rainy: ['cloudy', 'storm'], storm: ['rainy'], fog: ['sunny', 'cloudy'],
};

const Clock = {
  SPEED: 1,                     // game minutes per real second
  _fallback: { day: 1, minute: CLOCK_DAY_START, wx: { today: 'sunny', changeAt: null, changeTo: null, tomorrow: 'sunny' } },
  _holds: new Set(),
  _acc: 0, _last: 0, _timer: null,
  _warned: {},

  /** The clock object of the running game (or a harmless default on the title screen). */
  state() {
    const gs = (typeof Game !== 'undefined' && Game.state) || null;
    return (gs && gs.clock) || this._fallback;
  },

  /** Make sure gs.clock exists and is valid (new games and migrated saves). */
  ensure(gs) {
    if (!gs) return null;
    let c = gs.clock;
    if (!c || typeof c !== 'object') c = gs.clock = {};
    if (!Number.isFinite(c.day) || c.day < 1) c.day = 1;
    c.day = Math.floor(c.day);
    if (!Number.isFinite(c.minute)) c.minute = CLOCK_DAY_START;
    c.minute = Math.max(CLOCK_DAY_START, Math.min(CLOCK_PASS_OUT, Math.floor(c.minute)));
    if (!c.wx || !WEATHER_TYPES[c.wx.today]) this.rollWeather(c, c.day === 1 ? 'sunny' : null);
    return c;
  },

  /* ---------- calendar ---------- */
  seasonOf(day) { return CLOCK_SEASONS[Math.floor(((day - 1) % (CLOCK_SEASON_DAYS * 4)) / CLOCK_SEASON_DAYS)]; },
  dayOfSeason(day) { return ((day - 1) % CLOCK_SEASON_DAYS) + 1; },
  yearOf(day) { return Math.floor((day - 1) / (CLOCK_SEASON_DAYS * 4)) + 1; },
  weekdayOf(day) { return CLOCK_WEEKDAYS[(day - 1) % 7]; },
  /** "春 3日" */
  dateLabel(day = this.state().day) { return `${SEASON_CONFIG[this.seasonOf(day)].name} ${this.dayOfSeason(day)}日`; },
  /** "第1年 · 春 3日 · 周三" */
  longDateLabel(day = this.state().day) { return `第${this.yearOf(day)}年 · ${this.dateLabel(day)} · 周${this.weekdayOf(day)}`; },
  /** "06:00" for a clock minute */
  hhmm(minute = this.state().minute) { const m = ((minute % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; },
  isAfterMidnight(minute = this.state().minute) { return minute >= CLOCK_MIDNIGHT; },
  minutesUntilPassOut() { return CLOCK_PASS_OUT - this.state().minute; },

  /* ---------- weather ---------- */
  _weighted(table) {
    const ents = Object.entries(table), tot = ents.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * tot;
    for (const [k, w] of ents) { r -= w; if (r <= 0) return k; }
    return ents[0][0];
  },
  rollFor(day) { return this._weighted(WEATHER_TABLE[this.seasonOf(day)] || WEATHER_TABLE.spring); },
  /** New day's weather: today's = yesterday's forecast (if any), maybe one mid-day change, plus tomorrow's forecast. */
  rollWeather(c, forceToday) {
    const today = forceToday || (c.wx && c.wx.tomorrow && WEATHER_TYPES[c.wx.tomorrow] ? c.wx.tomorrow : this.rollFor(c.day));
    let changeAt = null, changeTo = null;
    if (!forceToday && Math.random() < 0.35) {
      const opts = WEATHER_SHIFT[today] || ['cloudy'];
      changeTo = opts[Math.floor(Math.random() * opts.length)];
      changeAt = (10 + Math.floor(Math.random() * 8)) * 60 + (Math.random() < 0.5 ? 0 : 30); // 10:00–17:30
    }
    c.wx = { today, changeAt, changeTo, tomorrow: this.rollFor(c.day + 1) };
    return c.wx;
  },
  /** Base weather key (no night substitution) at a clock minute. */
  baseWeather(minute = this.state().minute) {
    const wx = this.state().wx || {};
    let w = WEATHER_TYPES[wx.today] ? wx.today : 'sunny';
    if (wx.changeAt != null && WEATHER_TYPES[wx.changeTo] && minute >= wx.changeAt) w = wx.changeTo;
    return w;
  },
  /** Readable forecast line for today, e.g. "晴天，15:00 后转多云" */
  todayForecastText() {
    const wx = this.state().wx || {};
    const a = WEATHER_TYPES[wx.today]?.name || '晴天';
    return wx.changeAt != null && WEATHER_TYPES[wx.changeTo] ? `${a}，${this.hhmm(wx.changeAt)} 后转${WEATHER_TYPES[wx.changeTo].name}` : a;
  },

  /* ---------- running / pausing ---------- */
  hold(name) { this._holds.add(name); },
  release(name) { this._holds.delete(name); },
  isHeld(name) { return name ? this._holds.has(name) : this._holds.size > 0; },
  /** Why the clock is paused (null when running). */
  pausedReason() {
    if (typeof Game === 'undefined' || !Game.state || !Game.state.clock) return 'no-game';
    const title = document.getElementById('title-screen');
    if (title && !title.classList.contains('hidden')) return 'title';
    if (document.hidden) return 'hidden';
    if (this._holds.size) return 'hold:' + [...this._holds].join(',');
    if (typeof UIManager !== 'undefined' && UIManager.active) return 'panel';
    for (const id of ['fish-detail-overlay', 'p5-modal']) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) return 'modal';
    }
    return null;
  },
  isRunning() { return !this.pausedReason(); },

  start() {
    if (this._timer) return;
    this._last = performance.now();
    this._timer = setInterval(() => this._step(), 200);
    document.addEventListener('visibilitychange', () => { this._last = performance.now(); });
  },
  _step() {
    const now = performance.now(), dt = Math.min(1000, now - this._last); this._last = now;
    if (!this.isRunning()) return;
    this._acc += dt * this.SPEED;
    let n = 0;
    while (this._acc >= 1000 && n < 5) { this._acc -= 1000; n++; this.advance(1); }
    if (this._acc > 5000) this._acc = 0;
  },

  /**
   * Move time forward by `minutes` game minutes (travel, exercise, ticking). Clamps at 02:00 and
   * fires events on the way: 'clock:minute', 'clock:hour', 'clock:weather', 'clock:warn', 'clock:passout'.
   */
  advance(minutes) {
    const gs = typeof Game !== 'undefined' ? Game.state : null;
    if (!gs || !gs.clock) return 0;
    const c = gs.clock;
    let moved = 0;
    for (let i = 0; i < minutes; i++) {
      if (c.minute >= CLOCK_PASS_OUT) break;
      const prevW = getCurrentWeather();
      c.minute++; moved++;
      if (c.minute % 60 === 0) GameBus.emit('clock:hour', c);
      const w = getCurrentWeather();
      if (w !== prevW) GameBus.emit('clock:weather', w, prevW);
      const warnAt = { 1320: 'late', 1440: 'midnight', 1500: 'one', 1530: 'half' }[c.minute];
      if (warnAt) GameBus.emit('clock:warn', warnAt, c);
      if (c.minute >= CLOCK_PASS_OUT) { GameBus.emit('clock:passout', c); break; }
    }
    if (moved) GameBus.emit('clock:minute', c, moved);
    return moved;
  },

  /** Start the next day at 06:00 (sleep / pass-out). */
  nextDay(gs) {
    const c = this.ensure(gs);
    c.day += 1; c.minute = CLOCK_DAY_START;
    this.rollWeather(c);
    this._acc = 0;
    GameBus.emit('clock:newday', c);
    return c;
  },
};

/* ============================================
   GLOBAL TIME FUNCTIONS (override genes.js)
   ============================================ */
function _getGameMs() { const c = Clock.state(); return ((c.day - 1) * 1440 + c.minute) * 60000; }
function getGameHour() { return Math.floor(Clock.state().minute / 60) % 24; }
function getGameMinute() { return Clock.state().minute % 60; }
function getCurrentSeason() { return Clock.seasonOf(Clock.state().day); }
function getCurrentTimeOfDay() {
  const h = getGameHour();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'noon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}
function getCurrentWeather() {
  const w = Clock.baseWeather();
  return (w === 'sunny' && getCurrentTimeOfDay() === 'night') ? 'night' : w;
}

// Time-of-day toasts (replaces genes.js): once per day, and none on the title screen.
let _p5LastTodKey = ''; // (genes.js owns the old _lastTimeNotified)
function _checkTimeTransition() {
  if (typeof Game === 'undefined' || !Game.state || !Game.state.clock) return;
  const key = Game.state.clock.day + ':' + getCurrentTimeOfDay();
  if (key === _p5LastTodKey) return;
  const first = !_p5LastTodKey;
  _p5LastTodKey = key;
  if (first) return; // just loaded: no toast
  const tod = getCurrentTimeOfDay(), tc = TIME_CONFIG[tod];
  if (tod === 'evening') setTimeout(() => Game.notify(`${tc.icon} 傍晚了，钓鱼更费体力，记得留点力气回家`, 'info'), 50);
  if (tod === 'night') setTimeout(() => Game.notify(`${tc.icon} 天黑了。凌晨 2 点前要回到床上哦`, 'warning'), 50);
}

Clock.start();
