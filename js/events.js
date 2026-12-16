'use strict';
// AquaWorld — V3-G 季节节日、鱼汛、天气事件：日历、咬口加成、封海、奖励、存档
/* ==========================================================================
   GAME EVENTS (V3-G)
   One place that knows what is special about today:
     - 4 festivals on the calendar (one per season, a few days each): 春季樱花钓鱼赛, 夏日祭捞金鱼,
       秋季大黄鱼汛, 冬季冰钓节 — each with its own rule, rewards (coins / bait / energy bars) and a
       limited decoration registered here into DECOR_DEFS.
     - 鱼汛 (fish runs): some mornings one zone + one species is boosted for the day.
     - Weather events: rain → river fish active; 台风 (a summer / autumn storm day) closes the offshore zones.
     - Night fishing bonus for nocturnal species; ice-mode cold-water bonus (js/icefish.js).
   Public API (other modes, e.g. trolling, read these):
     GameEvents.today()                → { day, season, festival, run, typhoon, rain, night, closed:[zoneId] }
     GameEvents.biteBonus(zoneId, typeId) → species weight multiplier (1 = nothing special)
     GameEvents.biteSpeed(zoneId)      → multiplier on the wait before a bite (< 1 = faster)
     GameEvents.zoneClosed(zoneId)     → null, or the reason string (台风封海)
     GameEvents.festivalOn(day) / upcoming(day) / calendar()
     GameEvents.debug.{festival, season, time, typhoon, run, rain, startScoop, reset}
   State: gs.events = { v, seed, tips:{}, rolled, run, bannerDay, fest:{ 'year:id': {...} }, force:{}, pend:[] }
   Saved through SaveSystem.save / migrate wraps (same pattern as js/day.js, js/ui/codex.js).
   ========================================================================== */

const EVG_OFFSHORE = ['ocean', 'deep', 'offshore', 'far_ocean', 'pelagic', 'farsea']; // 台风天封海的远洋水域
const EVG_NIGHT_FISH = { 32: 2.4, 34: 2.6, 49: 2.4, 57: 2.2, 50: 1.8, 55: 1.8, 40: 1.6, 10: 1.6, 27: 1.6, 58: 1.5, 59: 1.5 }; // 鲶鱼 鳗鲡 带鱼 灯笼鱼…
const EVG_RIVALS = ['铁钩船长', '章鱼店长', '龟婆婆', '海獭博士', '鲨老板'];

const EVG_FESTIVALS = {
  sakura: {
    id: 'sakura', season: 'spring', from: 8, to: 10, name: '春季樱花钓鱼赛', short: '樱花钓鱼赛', icon: 'spring', color: '#ff9ab8', decor: 'deco_sakura',
    targets: [31, 47], // 鳜鱼（河川） 真鲷（浅海滩涂）
    desc: '樱花开了，鳜鱼和真鲷最肥！比一比谁钓的最大（按鱼的长度换算樱花分），最后一天晚上公布名次。',
    rewards: '冠军 800 金币 + 珍珠 · 前三名都有奖 · 参赛就送「樱花枝」装饰',
  },
  matsuri: {
    id: 'matsuri', season: 'summer', from: 14, to: 16, name: '夏日祭', short: '夏日祭捞金鱼', icon: 'lantern', color: '#ff8a6b', decor: 'deco_gf_lantern',
    desc: '镇上的夏日祭！小摊上可以捞金鱼：纸网泡久了会破，30 秒内捞得越多越好。每天能玩 3 次。',
    rewards: '每条金鱼 30 金币 · 捞到 3 条送「金鱼灯」装饰 · 6 条以上送鱼饵',
  },
  croaker: {
    id: 'croaker', season: 'autumn', from: 6, to: 9, name: '秋季大黄鱼汛', short: '大黄鱼汛', icon: 'autumn', color: '#ffcf5a', decor: 'deco_croaker',
    target: 48, zone: 'coastal', need: 5,
    desc: '大黄鱼成群回到浅海滩涂，咬口特别好！完成黄鱼汛悬赏：钓到 5 条大黄鱼。',
    rewards: '悬赏 600 金币 + 能量棒 ×2 + 「黄鱼渔篓」装饰',
  },
  icefest: {
    id: 'icefest', season: 'winter', from: 10, to: 13, name: '冬季冰钓节', short: '冰钓节', icon: 'winter', color: '#9fd8ff', decor: 'deco_ice_lantern',
    zone: 'polar', need: 5,
    desc: '极地冰湖凿洞钓鱼！节日期间船长免费带你去极地冰川。挑战：在冰洞里钓到 5 条鱼。',
    rewards: '挑战 700 金币 + 珍珠 ×2 + 能量棒 + 「冰灯」装饰',
  },
};

/* ---------- limited festival decorations (registered into the shared catalog at load) ---------- */
if (typeof DECOR_DEFS !== 'undefined') Object.assign(DECOR_DEFS, {
  deco_sakura:      { name: '樱花枝',   beauty: 26, plant: 0.4, w: 96, h: 104, limited: 'sakura' },
  deco_gf_lantern:  { name: '金鱼灯',   beauty: 24, plant: 0,   w: 58, h: 96,  limited: 'matsuri' },
  deco_croaker:     { name: '黄鱼渔篓', beauty: 22, plant: 0,   w: 84, h: 66,  limited: 'croaker' },
  deco_ice_lantern: { name: '冰灯',     beauty: 28, plant: 0,   w: 60, h: 74,  limited: 'icefest' },
});
if (typeof Decor !== 'undefined') {
  const TAU = Math.PI * 2;
  const blossom = (g, x, y, r, a) => {
    g.fillStyle = 'rgb(255,190,210)';
    for (let i = 0; i < 5; i++) { const q = a + i * TAU / 5; g.beginPath(); g.ellipse(x + Math.cos(q) * r * 0.62, y + Math.sin(q) * r * 0.62, r * 0.55, r * 0.4, q, 0, TAU); g.fill(); }
    g.fillStyle = 'rgb(255,236,242)'; g.beginPath(); g.arc(x, y, r * 0.34, 0, TAU); g.fill();
    g.fillStyle = 'rgb(232,120,150)'; g.beginPath(); g.arc(x, y, r * 0.14, 0, TAU); g.fill();
  };
  Object.assign(Decor.body, {
    deco_sakura(g, s, rnd) {
      // a gnarled cherry branch on a mossy stone, covered in blossoms
      g.fillStyle = 'rgb(110,118,112)'; g.beginPath(); g.ellipse(0, -7 * s, 30 * s, 10 * s, 0, Math.PI, 0); g.fill();
      g.fillStyle = 'rgb(104,150,88)'; g.beginPath(); g.ellipse(-6 * s, -13 * s, 18 * s, 4 * s, 0, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgb(92,58,44)'; g.lineCap = 'round';
      const br = (x0, y0, x1, y1, cx, cy, w) => { g.lineWidth = w * s; g.beginPath(); g.moveTo(x0 * s, y0 * s); g.quadraticCurveTo(cx * s, cy * s, x1 * s, y1 * s); g.stroke(); };
      br(0, -10, -6, -60, 8, -34, 7); br(-6, -60, -34, -86, -18, -80, 4.5); br(-6, -60, 22, -96, 2, -84, 4); br(-2, -40, 32, -58, 16, -44, 3.6); br(14, -78, 40, -84, 28, -86, 2.4);
      const pts = [[-34, -86], [-26, -92], [-40, -78], [22, -96], [12, -100], [30, -90], [32, -58], [40, -66], [26, -64], [-14, -74], [-4, -66], [40, -84], [4, -90], [-20, -96], [18, -78]];
      for (const [x, y] of pts) blossom(g, (x + (rnd() - 0.5) * 3) * s, (y + (rnd() - 0.5) * 3) * s, (5 + rnd() * 2.2) * s, rnd() * TAU);
    },
    deco_gf_lantern(g, s) {
      // red-gold goldfish paper lantern on a bamboo stand
      g.strokeStyle = 'rgb(150,120,64)'; g.lineWidth = 3 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -40 * s); g.stroke();
      g.fillStyle = 'rgb(120,94,52)'; g.beginPath(); g.ellipse(0, -2 * s, 14 * s, 4 * s, 0, 0, TAU); g.fill();
      const body = g.createRadialGradient(-6 * s, -70 * s, 2 * s, 0, -64 * s, 26 * s);
      body.addColorStop(0, 'rgb(255,214,150)'); body.addColorStop(0.45, 'rgb(255,120,80)'); body.addColorStop(1, 'rgb(200,52,40)');
      g.fillStyle = body; g.beginPath(); g.ellipse(0, -64 * s, 17 * s, 21 * s, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(150,30,24,0.55)'; g.lineWidth = 1 * s;
      for (const k of [-0.55, 0, 0.55]) { g.beginPath(); g.ellipse(0, -64 * s, 17 * s * Math.abs(Math.cos(k * 1.3)) + 0.5, 21 * s, 0, 0, TAU); g.stroke(); }
      // tail fins and eyes: it is a goldfish
      g.fillStyle = 'rgb(255,108,70)';
      g.beginPath(); g.moveTo(0, -46 * s); g.quadraticCurveTo(-18 * s, -34 * s, -14 * s, -24 * s); g.quadraticCurveTo(-4 * s, -34 * s, 0, -40 * s); g.quadraticCurveTo(4 * s, -34 * s, 14 * s, -24 * s); g.quadraticCurveTo(18 * s, -34 * s, 0, -46 * s); g.fill();
      g.fillStyle = 'rgb(40,24,24)'; g.beginPath(); g.arc(-7 * s, -74 * s, 2.4 * s, 0, TAU); g.arc(7 * s, -74 * s, 2.4 * s, 0, TAU); g.fill();
      g.fillStyle = 'rgb(240,190,80)'; g.fillRect(-7 * s, -88 * s, 14 * s, 4 * s); g.fillRect(-5 * s, -46 * s, 10 * s, 3 * s);
    },
    deco_croaker(g, s, rnd) {
      // a woven bamboo fish basket overflowing with golden croakers, a little red flag
      g.strokeStyle = 'rgb(120,40,30)'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(24 * s, -30 * s); g.lineTo(28 * s, -66 * s); g.stroke();
      g.fillStyle = 'rgb(226,70,56)'; g.beginPath(); g.moveTo(28 * s, -66 * s); g.lineTo(46 * s, -60 * s); g.lineTo(28 * s, -54 * s); g.fill();
      const fish = (x, y, a) => {
        g.save(); g.translate(x * s, y * s); g.rotate(a);
        const fg = g.createLinearGradient(0, -6 * s, 0, 6 * s); fg.addColorStop(0, 'rgb(214,170,60)'); fg.addColorStop(1, 'rgb(255,226,110)');
        g.fillStyle = fg; g.beginPath(); g.ellipse(0, 0, 14 * s, 5.5 * s, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(12 * s, 0); g.lineTo(20 * s, -5 * s); g.lineTo(20 * s, 5 * s); g.fill();
        g.fillStyle = 'rgb(40,30,20)'; g.beginPath(); g.arc(-9 * s, -1 * s, 1.3 * s, 0, TAU); g.fill();
        g.restore();
      };
      fish(-14, -40, -0.6); fish(6, -44, 0.5); fish(-2, -36, -0.1);
      const bg = g.createLinearGradient(-30 * s, 0, 30 * s, 0); bg.addColorStop(0, 'rgb(150,110,60)'); bg.addColorStop(0.5, 'rgb(212,172,104)'); bg.addColorStop(1, 'rgb(140,100,54)');
      g.fillStyle = bg; g.beginPath(); g.moveTo(-30 * s, -34 * s); g.lineTo(30 * s, -34 * s); g.quadraticCurveTo(28 * s, 0, 0, 0); g.quadraticCurveTo(-28 * s, 0, -30 * s, -34 * s); g.fill();
      g.strokeStyle = 'rgba(100,70,36,0.7)'; g.lineWidth = 1.1 * s;
      for (let y = -28; y < -2; y += 6) { g.beginPath(); g.moveTo(-28 * s, y * s); g.quadraticCurveTo(0, (y + 4) * s, 28 * s, y * s); g.stroke(); }
      for (let x = -22; x <= 22; x += 8) { g.beginPath(); g.moveTo(x * s, -34 * s); g.lineTo(x * 0.6 * s, -2 * s); g.stroke(); }
      g.fillStyle = 'rgb(120,86,44)'; g.beginPath(); g.ellipse(0, -34 * s, 31 * s, 4 * s, 0, 0, TAU); g.fill();
      void rnd;
    },
    deco_ice_lantern(g, s) {
      // a carved ice block lantern with a candle inside
      const ig = g.createLinearGradient(-24 * s, -60 * s, 24 * s, 0);
      ig.addColorStop(0, 'rgba(226,246,255,0.95)'); ig.addColorStop(0.5, 'rgba(160,214,240,0.88)'); ig.addColorStop(1, 'rgba(110,170,210,0.9)');
      g.fillStyle = ig; g.beginPath(); g.moveTo(-22 * s, 0); g.lineTo(-24 * s, -50 * s); g.lineTo(-12 * s, -62 * s); g.lineTo(12 * s, -62 * s); g.lineTo(24 * s, -50 * s); g.lineTo(22 * s, 0); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.4 * s; g.stroke();
      g.fillStyle = 'rgba(40,70,100,0.55)'; g.beginPath(); g.ellipse(0, -28 * s, 10 * s, 14 * s, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgb(250,244,230)'; g.fillRect(-3 * s, -26 * s, 6 * s, 12 * s);
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.moveTo(-18 * s, -6 * s); g.lineTo(-19 * s, -46 * s); g.lineTo(-14 * s, -50 * s); g.lineTo(-13 * s, -8 * s); g.fill();
      g.fillStyle = 'rgb(245,252,255)'; g.beginPath(); g.ellipse(0, -62 * s, 13 * s, 3 * s, 0, 0, TAU); g.fill();
    },
  });
  Object.assign(Decor.anim, {
    deco_sakura(ctx, s, t) { // a petal drifting down
      const u = (t * 0.12) % 1, x = (-30 + Math.sin(t * 0.9) * 14 + u * 30) * s, y = (-96 + u * 90) * s;
      ctx.save(); ctx.globalAlpha = 0.85 * (1 - u * 0.6); ctx.fillStyle = 'rgb(255,196,214)';
      ctx.beginPath(); ctx.ellipse(x, y, 3.4 * s, 2.2 * s, t * 2, 0, TAU); ctx.fill(); ctx.restore();
    },
    deco_gf_lantern(ctx, s, t) { // warm glow pulse + a swaying tail
      const k = 0.55 + 0.2 * Math.sin(t * 2.3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, -64 * s, 2 * s, 0, -64 * s, 40 * s); g.addColorStop(0, `rgba(255,170,90,${(0.42 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = g; ctx.fillRect(-40 * s, -104 * s, 80 * s, 80 * s); ctx.restore();
    },
    deco_ice_lantern(ctx, s, t) { // candle flicker
      const k = 0.7 + 0.18 * Math.sin(t * 9) + 0.12 * Math.sin(t * 23);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, -30 * s, 1 * s, 0, -30 * s, 26 * s); g.addColorStop(0, `rgba(255,214,130,${(0.6 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = g; ctx.fillRect(-26 * s, -56 * s, 52 * s, 52 * s);
      ctx.fillStyle = `rgba(255,236,170,${k.toFixed(3)})`; ctx.beginPath(); ctx.ellipse(0, -30 * s, 2.2 * s, 4 * s, 0, 0, TAU); ctx.fill();
      ctx.restore();
    },
  });
}

/* ---------- the module ---------- */
const GameEvents = {
  FESTIVALS: EVG_FESTIVALS,
  _memo: null, _rev: 0,

  /* ----- state ----- */
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  ensure(gs = this.gs()) {
    if (!gs) return null;
    let e = gs.events;
    if (!e || typeof e !== 'object') e = gs.events = {};
    e.v = 1;
    if (!Number.isFinite(e.seed)) e.seed = Math.floor(Math.random() * 1e6);
    if (!e.tips || typeof e.tips !== 'object') e.tips = {};
    if (!e.fest || typeof e.fest !== 'object') e.fest = {};
    if (!e.force || typeof e.force !== 'object') e.force = {};
    if (!Array.isArray(e.pend)) e.pend = [];
    if (!Array.isArray(e.joined)) e.joined = []; // one entry per festival taken part in ('year:id'), read by achievements
    if (e.run && (typeof e.run !== 'object' || !FISH_TYPES[e.run.type])) e.run = null;
    return e;
  },
  _day() { return (typeof Clock !== 'undefined' && Clock.state().day) || 1; },
  _hash(n) { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); },

  /* ----- calendar ----- */
  /** The festival running on `day` (or null): {…def, dayIdx, days, last, key, year}. */
  festivalOn(day = this._day()) {
    const season = Clock.seasonOf(day), ds = Clock.dayOfSeason(day);
    for (const f of Object.values(EVG_FESTIVALS)) {
      if (f.season === season && ds >= f.from && ds <= f.to) {
        const year = Clock.yearOf(day);
        return { ...f, dayIdx: ds - f.from + 1, days: f.to - f.from + 1, last: ds === f.to, year, key: `${year}:${f.id}`, firstDay: day - (ds - f.from) };
      }
    }
    return null;
  },
  /** Absolute day number of a season day. */
  dayNumber(year, season, ds) { return (year - 1) * CLOCK_SEASON_DAYS * 4 + CLOCK_SEASONS.indexOf(season) * CLOCK_SEASON_DAYS + ds; },
  /** Next festival that has not ended yet, starting at `day`: {fest, start, inDays}. */
  upcoming(day = this._day()) {
    const cur = this.festivalOn(day);
    if (cur) return { fest: cur, start: cur.firstDay, inDays: 0 };
    let best = null;
    for (const f of Object.values(EVG_FESTIVALS)) {
      for (let y = Clock.yearOf(day); y <= Clock.yearOf(day) + 1; y++) {
        const start = this.dayNumber(y, f.season, f.from);
        if (start > day && (!best || start < best.start)) best = { fest: { ...f, key: `${y}:${f.id}`, year: y }, start, inDays: start - day };
      }
    }
    return best;
  },
  /** All four festivals with their dates this year and a status line (calendar UI). */
  calendar(day = this._day()) {
    const y = Clock.yearOf(day);
    return Object.values(EVG_FESTIVALS).map(f => {
      const a = this.dayNumber(y, f.season, f.from), b = this.dayNumber(y, f.season, f.to);
      const status = day < a ? (a - day === 1 ? '明天开始' : `还有 ${a - day} 天`) : day > b ? '今年已结束' : `进行中 · 第 ${day - a + 1}/${b - a + 1} 天`;
      return { ...f, start: a, end: b, now: day >= a && day <= b, past: day > b, status, entry: (this.ensure()?.fest || {})[`${y}:${f.id}`] || null,
        dates: `${SEASON_CONFIG[f.season].name} ${f.from}–${f.to} 日` };
    });
  },

  /* ----- weather events ----- */
  /** Weather of the forecast for `day` (today or tomorrow only). */
  _wxFor(day) {
    const c = Clock.state(), wx = c.wx || {};
    if (day === c.day) return wx.today || 'sunny';
    if (day === c.day + 1) return wx.tomorrow || 'sunny';
    return null;
  },
  /** Is `day` a typhoon day? A summer / autumn storm forecast, most of the time. */
  typhoon(day = this._day()) {
    const e = this.ensure();
    if (e && e.force.typhoonDay === day) return true;
    if (e && e.force.noTyphoonDay === day) return false;
    if (e && e.tyLast === day - 1) return false; // never two typhoon days in a row: offshore trips (ch.7 voyage, trolling) wait one day at most
    const s = Clock.seasonOf(day);
    if (s !== 'summer' && s !== 'autumn') return false;
    if (this._wxFor(day) !== 'storm') return false;
    return this._hash(day * 7.31 + ((e && e.seed) || 0)) < 0.7;
  },
  /** Rain today (or it rained earlier today): river fish are active. */
  rain() {
    const e = this.ensure(); if (e && e.force.rainDay === this._day()) return true;
    const w = Clock.baseWeather(), wx = Clock.state().wx || {};
    return w === 'rainy' || w === 'storm' || wx.today === 'rainy' || wx.today === 'storm';
  },
  /** The night-fishing window: 19:00 → dawn (nocturnal fish wake up at dusk; chapter 7's 夜钓 objective reads this too). */
  isNight() { const m = Clock.state().minute; return m >= 1140 || m < CLOCK_DAY_START; },

  /* ----- fish runs ----- */
  /** Roll today's 鱼汛 once per day (new day, or lazily after a load). */
  _rollDay(day = this._day(), force) {
    const e = this.ensure(), gs = this.gs(); if (!e || !gs) return;
    if (e.rolled === day && !force) return;
    e.rolled = day;
    if (e.run && e.run.day !== day) e.run = null;
    if (day <= 1 || (this.festivalOn(day) || {}).id === 'croaker') return;
    if (this._hash(day * 3.77 + e.seed * 0.013) > 0.4) return;
    const season = Clock.seasonOf(day);
    const zones = (gs.unlockedZones || ['river']).filter(z => !this.zoneClosed(z, day) && FISHING_ZONES.some(q => q.id === z));
    const opts = [];
    for (const zid of zones) {
      const z = FISHING_ZONES.find(q => q.id === zid);
      for (const id of z.fishPool) {
        const d = FISH_TYPES[id];
        if (!d || !d.catchable || d.rarity === 'legendary') continue;
        if (typeof fishAvailable === 'function' && !fishAvailable(id, { zone: zid, season })) continue;
        const I = typeof FISH_INFO !== 'undefined' && FISH_INFO[id];
        if (I && I.weather) continue; // weather-gated species would make a dud run
        opts.push([zid, id]);
      }
    }
    if (!opts.length) return;
    const [zone, type] = opts[Math.floor(this._hash(day * 9.13 + e.seed) * opts.length) % opts.length];
    e.run = { day, zone, type };
  },
  run(day = this._day()) {
    const e = this.ensure(); if (!e) return null;
    this._rollDay(day);
    return e.run && e.run.day === day ? e.run : null;
  },

  /* ----- what is special right now ----- */
  today() {
    const day = this._day(), c = Clock.state();
    const wx = c.wx || {}, key = `${day}|${c.minute >> 3}|${wx.today}|${wx.changeAt}|${this._rev}|${(this.gs() || {}).currentZone}`;
    if (this._memo && this._memo.key === key) return this._memo.v;
    const typhoon = this.typhoon(day);
    const v = {
      day, season: Clock.seasonOf(day), festival: this.festivalOn(day), run: this.run(day), typhoon,
      rain: this.rain(), night: this.isNight(), closed: typhoon ? FISHING_ZONES.filter(z => this.zoneClosed(z.id, day)).map(z => z.id) : [],
    };
    this._memo = { key, v };
    return v;
  },
  /** null, or why `zoneId` is closed today (台风). */
  zoneClosed(zoneId, day = this._day()) {
    if (!this.typhoon(day)) return null;
    const z = typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(q => q.id === zoneId);
    if (EVG_OFFSHORE.includes(zoneId) || (z && z.offshore)) return '台风过境，远洋今天封海，船长不出船。等台风过去再来吧！';
    return null;
  },
  /** Species weight multiplier for the fishing pick (1 = normal). */
  biteBonus(zoneId, typeId) {
    const t = this.today(); let m = 1;
    if (t.run && t.run.zone === zoneId && t.run.type === typeId) m *= 4;
    const f = t.festival;
    if (f && f.id === 'croaker' && typeId === f.target && zoneId === f.zone) m *= 5;
    if (f && f.id === 'sakura' && f.targets.includes(typeId)) m *= 2;
    const I = typeof FISH_INFO !== 'undefined' ? FISH_INFO[typeId] : null;
    if (t.rain && (zoneId === 'river' || zoneId === 'mangrove') && I && I.group === 'freshwater') m *= 1.6;
    if (t.night && EVG_NIGHT_FISH[typeId]) m *= EVG_NIGHT_FISH[typeId];
    if (typeof IceFish !== 'undefined' && IceFish.isIce(zoneId)) m *= IceFish.coldBonus(typeId);
    return m;
  },
  /** Multiplier on the wait for a bite in `zoneId` (< 1 = bites come sooner). */
  biteSpeed(zoneId) {
    const t = this.today(); let m = 1;
    if (t.run && t.run.zone === zoneId) m *= 0.75;
    if (t.festival && t.festival.id === 'croaker' && zoneId === t.festival.zone) m *= 0.7;
    if (t.rain && (zoneId === 'river' || zoneId === 'mangrove')) m *= 0.8;
    if (t.night) m *= 0.9;
    return m;
  },
  /** Bounty hint for content.js _refreshBounties: today's run / festival species (or null). */
  bountyHint() {
    const t = this.today();
    if (t.festival && t.festival.id === 'croaker') return t.festival.target;
    return t.run ? t.run.type : null;
  },
  /** Ice-fest pass: the polar zone opens during 冰钓节 even before it is unlocked. */
  festivalPass(zoneId) { const f = this.today().festival; return !!(f && f.id === 'icefest' && zoneId === f.zone); },

  /** The player took part in festival `fest` (once per festival instance): achievements listen for this. */
  join(fest) {
    const e = this.ensure(); if (!e || !fest) return false;
    if (e.joined.includes(fest.key)) return false;
    e.joined.push(fest.key);
    GameBus.emit('festival:join', { id: fest.id, key: fest.key, year: fest.year });
    return true;
  },

  /* ----- rewards ----- */
  _entry(fest) { const e = this.ensure(); return e.fest[fest.key] || (e.fest[fest.key] = { id: fest.id }); },
  /** Give {coins, pearls, bars, bait, decor} — returns chip html for cards. */
  give(rew) {
    const gs = this.gs(); if (!gs || !rew) return '';
    const inv = gs.inventory || (gs.inventory = {}), out = [];
    if (rew.coins) { gs.coins += rew.coins; out.push(`<span>${icon('coin', 16)}+${rew.coins}</span>`); }
    if (rew.pearls) { gs.pearls = (gs.pearls || 0) + rew.pearls; out.push(`<span>${icon('pearl', 16)}+${rew.pearls}</span>`); }
    if (rew.bait) {
      if ((inv.lucky_bait || 0) < 3) { inv.lucky_bait = (inv.lucky_bait || 0) + 1; out.push(`<span>${icon('bait', 16)}幸运鱼饵</span>`); }
      else { inv.energy_bar = (inv.energy_bar || 0) + 1; out.push(`<span>${icon('energy', 16)}能量棒</span>`); }
    }
    if (rew.bars) { inv.energy_bar = (inv.energy_bar || 0) + rew.bars; out.push(`<span>${icon('energy', 16)}能量棒 ×${rew.bars}</span>`); }
    if (rew.decor && DECOR_DEFS[rew.decor]) { inv[rew.decor] = (inv[rew.decor] || 0) + 1; out.push(`<span>${icon('palette', 16)}${DECOR_DEFS[rew.decor].name}</span>`); }
    try { UIManager.updateHUD(); Game._requestAutosave?.(); } catch (e) { /* */ }
    return out.join('');
  },
  _rewardText(html) { return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); },

  /* sakura tournament */
  sakuraScore(type, cm) { const I = FISH_INFO[type]; return I ? Math.round(Math.min(100, cm / I.cm[1] * 100)) : 0; },
  sakuraBoard(fest) {
    const en = (this.ensure().fest || {})[fest.key] || {};
    const seed = this.ensure().seed + fest.year * 31;
    const rivals = EVG_RIVALS.slice(0, 4).map((n, i) => ({ name: n, score: Math.round([86, 74, 63, 51][i] + (this._hash(seed + i * 17) - 0.5) * 10) }));
    const me = { name: (this.gs()?.player?.name) || '团子', score: en.best ? en.best.score : 0, me: true, best: en.best || null };
    const board = [...rivals, me].sort((a, b) => b.score - a.score || (a.me ? -1 : 1));
    return { board, rank: board.indexOf(me) + 1, me };
  },
  _finishSakura(fest) {
    const en = this._entry(fest); if (en.done) return null;
    en.done = true;
    if (!en.best) return { title: `${fest.name} 结束了`, html: '今年没有参赛…明年樱花开的时候再来吧！', chips: '' };
    const { rank } = this.sakuraBoard(fest);
    en.rank = rank;
    const rew = rank === 1 ? { coins: 800, pearls: 3, bars: 2, bait: 1 } : rank === 2 ? { coins: 500, bars: 1 } : rank === 3 ? { coins: 300, bars: 1 } : { coins: 120 };
    if (!en.decor) { en.decor = 1; rew.decor = fest.decor; }
    const chips = this.give(rew);
    GameBus.emit('festival:done', { id: fest.id, key: fest.key, rank });
    const nm = FISH_TYPES[en.best.type]?.name || '';
    return { title: `${fest.name} · 第 ${rank} 名${rank === 1 ? '！冠军！' : ''}`, html: `最佳：${_esc(nm)} ${en.best.cm.toFixed(1)} cm（樱花分 ${en.best.score}）`, chips };
  },

  /* matsuri goldfish scooping (js/goldfish_scoop.js reports here) */
  matsuriPlaysLeft() { const f = this.today().festival; if (!f || f.id !== 'matsuri') return 0; const en = this._entry(f); return Math.max(0, 3 - ((en.plays || {})[f.dayIdx] || 0)); },
  matsuriResult(count, score) {
    const f = this.today().festival; if (!f || f.id !== 'matsuri') return { chips: '', lines: [] };
    this.join(f);
    const en = this._entry(f); en.plays = en.plays || {}; en.plays[f.dayIdx] = (en.plays[f.dayIdx] || 0) + 1;
    en.best = Math.max(en.best || 0, count);
    const rew = { coins: score * 30 }, lines = [];
    if (count >= 3 && !en.decor) { en.decor = 1; rew.decor = f.decor; lines.push('捞到 3 条，小摊老板送你一盏金鱼灯！'); }
    if (count >= 6 && !en.bait) { en.bait = 1; rew.bait = 1; lines.push('6 条以上，送你一份鱼饵！'); }
    const gs = this.gs();
    if (count >= 1 && !en.pet && gs && gs.basket.length < (typeof _FISHING_BASKET_CAP !== 'undefined' ? _FISHING_BASKET_CAP : 8)) {
      en.pet = 1; const fish = new Fish(1, 'basket'); fish.age = 0; gs.basket.push(fish); lines.push('还带了一条小金鱼回家（放进了鱼篮）。');
    }
    const chips = rew.coins || rew.decor || rew.bait ? this.give(rew) : '';
    return { chips, lines };
  },

  /* catch hook: festival progress */
  onCatch(fish) {
    const gs = this.gs(); if (!gs || !fish) return;
    const t = this.today(), f = t.festival, zone = gs.currentZone;
    if (!f) return;
    if (f.id === 'sakura' && f.targets.includes(fish.type)) {
      this.join(f);
      const en = this._entry(f), cm = fish.lengthCm || 0, score = this.sakuraScore(fish.type, cm);
      const first = !en.best;
      if (!en.best || score > en.best.score) {
        en.best = { type: fish.type, cm, score };
        const { rank } = this.sakuraBoard(f);
        Game.notify(`樱花赛成绩：${fish.def.name} ${cm.toFixed(1)} cm · 樱花分 ${score}（暂列第 ${rank} 名）`, 'achievement');
      } else Game.notify(`${fish.def.name} ${cm.toFixed(1)} cm（樱花分 ${score}），没超过你的最好成绩 ${en.best.score}`, 'info');
      if (first) setTimeout(() => Game.notify('已报名樱花钓鱼赛！最后一天晚上公布名次', 'info'), 1200);
    } else if (f.id === 'croaker' && fish.type === f.target) {
      this.join(f);
      const en = this._entry(f); if (en.done) return;
      en.n = (en.n || 0) + 1;
      if (en.n >= f.need) {
        en.done = true; GameBus.emit('festival:done', { id: f.id, key: f.key });
        const chips = this.give({ coins: 600, bars: 2, decor: f.decor });
        Game.notify(`黄鱼汛悬赏完成！${this._rewardText(chips)}`, 'achievement');
        this.showBanner({ title: '黄鱼汛悬赏完成！', sub: `${f.need} 条大黄鱼，渔港沸腾了！`, chips, color: f.color, icon: f.icon });
      } else Game.notify(`黄鱼汛悬赏：大黄鱼 ${en.n}/${f.need}`, 'success');
    } else if (f.id === 'icefest' && zone === f.zone && typeof IceFish !== 'undefined' && IceFish.isIce(zone)) {
      this.join(f);
      const en = this._entry(f); if (en.done) return;
      en.n = (en.n || 0) + 1; en.kg = Math.round(((en.kg || 0) + (fish.weightKg || 0)) * 100) / 100;
      if (en.n >= f.need) {
        en.done = true; GameBus.emit('festival:done', { id: f.id, key: f.key });
        const chips = this.give({ coins: 700, pearls: 2, bars: 1, decor: f.decor });
        Game.notify(`冰钓节挑战完成！${this._rewardText(chips)}`, 'achievement');
        this.showBanner({ title: '冰钓节挑战完成！', sub: `冰洞里钓到 ${en.n} 条鱼，共 ${en.kg} kg`, chips, color: f.color, icon: f.icon });
      } else Game.notify(`冰钓节挑战：${en.n}/${f.need} 条`, 'success');
    }
  },

  /* ----- day flow ----- */
  _newDay(c) {
    const e = this.ensure(); if (!e) return;
    this._memo = null; this._rev++;
    const day = c ? c.day : this._day();
    // finish festivals that ended (the tournament ranks are announced on the summary card)
    for (const [key, en] of Object.entries(e.fest)) {
      if (en.done || en.id !== 'sakura') continue;
      const [y] = key.split(':').map(Number), f = EVG_FESTIVALS.sakura;
      if (day > this.dayNumber(y, f.season, f.to)) {
        const r = this._finishSakura({ ...f, key, year: y });
        if (r) e.pend.push(r);
      }
    }
    if (this.typhoon(day)) e.tyLast = day;
    this._rollDay(day, true);
  },
  /** Today's banner lines (most important first). */
  bannerItems(t = this.today()) {
    const out = [];
    const f = t.festival;
    if (f) {
      const en = (this.ensure().fest || {})[f.key] || {};
      let sub = f.desc, act = null;
      if (f.id === 'matsuri') act = { label: '去捞金鱼', fn: 'GameEvents.openScoop()' };
      if (f.id === 'croaker') sub = `大黄鱼在浅海滩涂咬口 ×5！黄鱼汛悬赏：${Math.min(en.n || 0, f.need)}/${f.need}`;
      if (f.id === 'icefest') sub = `极地冰湖开放！冰洞挑战：${Math.min(en.n || 0, f.need)}/${f.need} 条`;
      if (f.id === 'sakura') sub = en.best ? `你的最好成绩：樱花分 ${en.best.score}（第 ${this.sakuraBoard(f).rank} 名）` : '钓鳜鱼（河川）或真鲷（浅海滩涂），越长越好！';
      out.push({ kind: 'festival', icon: f.icon, color: f.color, title: `${f.name} · 第 ${f.dayIdx}/${f.days} 天`, sub, act });
    }
    if (t.typhoon) out.push({ kind: 'typhoon', icon: 'storm', color: '#9fb4c8', title: '台风来了！', sub: '开放海洋、深海今天封海。近岸的河川和滩涂还能钓。' });
    if (t.run) { const z = FISHING_ZONES.find(q => q.id === t.run.zone); out.push({ kind: 'run', icon: 'fish', color: '#86c07a', title: `鱼汛：${FISH_TYPES[t.run.type].name}`, sub: `今天${z ? z.name : ''}的${FISH_TYPES[t.run.type].name}成群出现，咬口 ×4！` }); }
    if (t.rain && !t.typhoon) out.push({ kind: 'rain', icon: 'rainy', color: '#6fb2ff', title: '雨天河鱼活跃', sub: '下雨了，河川和红树林的淡水鱼更爱咬钩。' });
    return out;
  },

  /* ----- banner (top of the screen) ----- */
  _bannerEl() {
    let el = document.getElementById('evg-banner');
    if (!el) {
      el = document.createElement('div'); el.id = 'evg-banner'; el.className = 'evg-banner hidden'; el.setAttribute('role', 'status');
      (document.getElementById('game-shell') || document.body).appendChild(el);
    }
    return el;
  },
  /** Show a banner: {title, sub, chips, color, icon, act:{label, fn}, more} — auto-hides after a while. */
  showBanner(b) {
    const el = this._bannerEl(); if (!b) return;
    clearTimeout(this._bannerT);
    el.style.setProperty('--evc', b.color || '#ffcf5a');
    el.dataset.kind = b.kind || '';
    el.innerHTML = `<span class="evg-b-ic">${icon(b.icon || 'star', 24)}</span>
      <span class="evg-b-txt"><b>${_esc(b.title)}</b><small>${_esc(b.sub || '')}</small>${b.chips ? `<span class="evg-b-chips">${b.chips}</span>` : ''}${b.more ? `<span class="evg-b-more">${b.more}</span>` : ''}</span>
      ${b.act ? `<button class="btn btn-sm btn-primary evg-b-act" onclick="${b.act.fn}">${_esc(b.act.label)}</button>` : ''}
      <button class="evg-b-x" onclick="GameEvents.hideBanner()" aria-label="关闭横幅">${icon('close', 16)}</button>`;
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    document.getElementById('game-shell')?.classList.add('evg-has-banner');
    this._bannerT = setTimeout(() => this.hideBanner(), b.life || 9000);
    // V5-Q: the banner keeps off headers / NPC cards / sheets, and after a few seconds folds into a compact chip
    // (tap it to read the whole line again) so a long-lived announcement never parks on someone's dialogue.
    clearTimeout(this._chipT); el.classList.remove('v5q-chip'); el.setAttribute('aria-expanded', 'true');
    const place = () => { if (el.classList.contains('show') && typeof UIManager !== 'undefined' && UIManager.v5qPlace) UIManager.v5qPlace(el, { minH: 40 }); };
    const fold = ms => { clearTimeout(this._chipT); this._chipT = setTimeout(() => { el.classList.add('v5q-chip'); el.setAttribute('aria-expanded', 'false'); place(); UIManager.placeToasts?.(); }, ms); };
    el.onclick = e => { if (!el.classList.contains('v5q-chip') || e.target.closest('.evg-b-x, .evg-b-act')) return; el.classList.remove('v5q-chip'); el.setAttribute('aria-expanded', 'true'); place(); clearTimeout(this._bannerT); this._bannerT = setTimeout(() => this.hideBanner(), 6000); fold(4000); };
    if (!b.act) fold(b.chipAfter || 4200); // a banner with a call to action (去捞金鱼) stays whole until it times out
    place(); clearInterval(this._placeT); this._placeT = setInterval(place, 500);
    UIManager.placeToasts?.();
  },
  hideBanner() {
    const el = document.getElementById('evg-banner'); if (!el) return;
    clearTimeout(this._chipT); clearInterval(this._placeT); el.classList.remove('v5q-chip'); el.style.top = ''; el.style.bottom = ''; el.style.marginTop = ''; el._v5qTop = null; // V5-Q
    clearTimeout(this._bannerT);
    el.classList.remove('show'); el.classList.add('hidden');
    document.getElementById('game-shell')?.classList.remove('evg-has-banner');
  },
  /** Morning (or first scene after a load): announce what is special today, once per day. */
  announce(force) {
    const e = this.ensure(); if (!e) return;
    const day = this._day();
    if (!force && e.bannerDay === day) return;
    const items = this.bannerItems(); if (!items.length) return;
    e.bannerDay = day;
    const [a, ...rest] = items;
    this.showBanner({ ...a, more: rest.map(r => `<i style="--evc:${r.color}">${icon(r.icon, 14)}${_esc(r.title)}</i>`).join(''), life: 11000 });
  },

  /* ----- festival actions ----- */
  openScoop() {
    const f = this.today().festival;
    if (!f || f.id !== 'matsuri') { Game.notify('夏日祭还没开始呢（夏季 14–16 日）', 'info'); return; }
    if (Game.scene === 'fishing' || Game.scene === 'dive') { Game.notify('夏日祭在镇上，先回港口再去吧', 'warning'); return; }
    if (Game._sleeping || Game._p5Busy) return;
    if (Clock.minutesUntilPassOut() <= 40) { Game.notify('太晚了，夏日祭的小摊已经收了', 'warning'); return; }
    if (this.matsuriPlaysLeft() <= 0) { Game.notify('今天捞金鱼的次数用完啦，明天再来！', 'info'); return; }
    this.hideBanner(); UIManager.p5CloseModal?.(true);
    if (typeof GoldfishScoop !== 'undefined') GoldfishScoop.open();
  },

  /* ----- fishing HUD chip (canvas) ----- */
  fishingChip(scene) {
    const t = this.today(), zone = scene.zone.id, f = t.festival, en = f ? ((this.ensure().fest || {})[f.key] || {}) : {};
    if (f && f.id === 'sakura') return { col: f.color, text: en.best ? `樱花赛 · 最佳 ${en.best.cm.toFixed(1)}cm（${en.best.score}分）` : '樱花赛 · 钓鳜鱼或真鲷参赛' };
    if (f && f.id === 'croaker' && zone === f.zone) return { col: f.color, text: `黄鱼汛 · 大黄鱼 ${Math.min(en.n || 0, f.need)}/${f.need}` };
    if (f && f.id === 'icefest' && typeof IceFish !== 'undefined' && IceFish.isIce(zone)) return { col: f.color, text: `冰钓节 · ${Math.min(en.n || 0, f.need)}/${f.need} 条` };
    if (t.run && t.run.zone === zone) return { col: '#86c07a', text: `鱼汛 · ${FISH_TYPES[t.run.type].name} 咬口×4` };
    if (typeof IceFish !== 'undefined' && IceFish.isIce(zone)) return { col: '#9fd8ff', text: '冰钓 · 冷水鱼更活跃' };
    if (t.night) return { col: '#ffd88a', text: '夜钓 · 夜行鱼更爱咬钩' };
    if (t.rain && (zone === 'river' || zone === 'mangrove')) return { col: '#6fb2ff', text: '雨天 · 河鱼活跃' };
    return null;
  },
  drawFishingChip(ctx, scene, G) {
    if (scene.state === 'fight' || scene.state === 'reveal' || scene.state === 'land') return;
    const c = this.fishingChip(scene); if (!c) return;
    const W = G.W, phone = W < 640, fs = phone ? 11.5 : 12.5, h = phone ? 24 : 26;
    ctx.save();
    ctx.font = `700 ${fs}px ${_FISH_UI_FONT}`;
    const mk = c.text + fs; if (this._chipW && this._chipW.k === mk) { /* cached */ } else this._chipW = { k: mk, w: ctx.measureText(c.text).width + 30 };
    const w = this._chipW.w;
    const pad = phone ? 10 : 14;
    const x = phone ? W / 2 - w / 2 : W - pad - w, y = phone ? (scene._hintBottom || 80) + 6 : pad + (phone ? 30 : 34) + 8;
    ctx.fillStyle = 'rgba(10,28,44,0.72)'; scene._rr(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = _envCss(c.col, 0.5); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = c.col; ctx.beginPath(); ctx.arc(x + 13, y + h / 2, 3.6, 0, Math.PI * 2); ctx.fill();
    scene._text(ctx, c.text, x + 22, y + h / 2, fs, '#eaf6f7', 'left', false, '700');
    ctx.restore();
  },

  /* ----- first-time tips (night / ice) ----- */
  /** V4-Q: a bite, a fight (巨物战 included), the catch card or a boss show is on: tips wait. */
  tipBusy() {
    try {
      const b = document.body.classList;
      if (b.contains('boss-show') || b.contains('fish-reveal')) return true;
      const F = typeof Game !== 'undefined' && Game.scene === 'fishing' && Game.fishing;
      return !!(F && ['bite', 'fight', 'land', 'reveal'].includes(F.state));
    } catch (err) { return false; }
  },
  tip(key, title, lines) {
    const e = this.ensure(); if (!e || e.tips[key]) return false;
    if (this.tipBusy()) return false; // V4-Q: not seen yet — callers try again on a later frame
    e.tips[key] = 1;
    let el = document.getElementById('evg-tip');
    if (!el) { el = document.createElement('div'); el.id = 'evg-tip'; el.className = 'evg-tip hidden'; el.setAttribute('aria-hidden', 'true'); (document.getElementById('game-shell') || document.body).appendChild(el); }
    el.innerHTML = `<b>${_esc(title)}</b>${lines.map(l => `<span>${_esc(l)}</span>`).join('')}`;
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._tipT); this._tipT = setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.classList.add('hidden'), 400); }, 8000);
    // V4-Q: a fish bites while the tip is up → it steps aside at once (it was read, or it'd cover the fight)
    // (cut short in its first 3 s, it counts as unseen and comes back after the fight)
    const t0 = Date.now();
    clearInterval(this._tipG); this._tipG = setInterval(() => {
      if (el.classList.contains('hidden')) { clearInterval(this._tipG); return; }
      if (this.tipBusy()) {
        clearInterval(this._tipG); clearTimeout(this._tipT); el.classList.remove('show'); setTimeout(() => el.classList.add('hidden'), 300);
        if (Date.now() - t0 < 3000) delete e.tips[key];
      }
    }, 200);
    return true;
  },

  /* ----- calendar modal ----- */
  openCalendar() {
    const t = this.today(), cal = this.calendar(), up = this.upcoming();
    const items = this.bannerItems(t);
    const todayHtml = items.length ? items.map(i => `<div class="evg-cal-today" style="--evc:${i.color}">${icon(i.icon, 18)}<span><b>${_esc(i.title)}</b><small>${_esc(i.sub)}</small></span>${i.act ? `<button class="btn btn-sm btn-primary" onclick="${i.act.fn}">${_esc(i.act.label)}</button>` : ''}</div>`).join('')
      : `<div class="evg-cal-today quiet">${icon('sunny', 18)}<span><b>平常的一天</b><small>${up ? `下一个节日：${_esc(up.fest.name)}（${up.inDays === 1 ? '明天' : `${up.inDays} 天后`}）` : ''}</small></span></div>`;
    const rows = cal.map(f => {
      const en = f.entry || {};
      let prog = '';
      if (f.id === 'sakura' && en.best) prog = `最佳 ${en.best.cm.toFixed(1)}cm · ${en.rank ? `第 ${en.rank} 名` : `暂列第 ${this.sakuraBoard({ ...f, key: `${Clock.yearOf(t.day)}:${f.id}`, year: Clock.yearOf(t.day) }).rank} 名`}`;
      if (f.id === 'matsuri' && en.best) prog = `最多捞到 ${en.best} 条`;
      if ((f.id === 'croaker' || f.id === 'icefest') && en.n) prog = en.done ? '已完成 ✓' : `${en.n}/${f.need}`;
      const owned = (this.gs()?.inventory || {})[f.decor] > 0;
      return `<div class="evg-cal-row ${f.now ? 'now' : ''} ${f.past ? 'past' : ''}" style="--evc:${f.color}">
        <span class="evg-cal-ic">${icon(f.icon, 22)}</span>
        <span class="evg-cal-main"><b>${_esc(f.name)}</b><small>${f.dates} · ${f.status}</small><small class="evg-cal-desc">${_esc(f.desc)}</small><small class="evg-cal-rew">${icon('gift', 12)}${_esc(f.rewards)}</small>${prog ? `<small class="evg-cal-prog">${_esc(prog)}</small>` : ''}</span>
        <span class="evg-cal-decor ${owned ? 'own' : ''}" title="限定装饰">${icon('palette', 14)}${_esc(DECOR_DEFS[f.decor]?.name || '')}${owned ? ' ✓' : ''}</span>
      </div>`;
    }).join('');
    const card = UIManager.p5Modal(`
      <h3 class="p5c-title evg-cal-title">${icon('time', 22)}节日日历</h3>
      <div class="evg-cal-date">${Clock.longDateLabel()}</div>
      <div class="evg-cal-sec">今天</div>${todayHtml}
      <div class="evg-cal-sec">四季节日</div><div class="evg-cal-list">${rows}</div>
      <div class="p5c-actions"><button class="btn btn-primary evg-cal-close">好的</button></div>`, 'evg-cal', { dismissable: true });
    if (card) card.querySelector('.evg-cal-close').onclick = () => UIManager.p5CloseModal();
  },

  /* ----- day summary additions ----- */
  _decorateSummary(sum) {
    const card = document.querySelector('#p5-modal .p5-summary'); if (!card) return;
    const ev = sum.evg || {};
    const body = card.querySelector('.ds-body');
    if (body && ev.results && ev.results.length) {
      body.insertAdjacentHTML('beforeend', ev.results.map(r => `<div class="ds-row evg-ds-row"><span class="ds-ic">${icon('trophy', 18)}</span><span class="ds-k">${_esc(r.title)}</span><span class="ds-v"></span><div class="ds-note">${r.html}${r.chips ? `<span class="evg-ds-chips">${r.chips}</span>` : ''}</div></div>`).join(''));
    }
    const tm = card.querySelector('.ds-tomorrow');
    const lines = [];
    if (ev.tomorrowFest) lines.push(`<span style="--evc:${ev.tomorrowFest.color}">${icon(ev.tomorrowFest.icon, 16)}明天：${_esc(ev.tomorrowFest.name)}${ev.tomorrowFest.dayIdx > 1 ? ` 第 ${ev.tomorrowFest.dayIdx} 天` : ' 开幕！'}</span>`);
    else if (ev.next) lines.push(`<span style="--evc:${ev.next.fest.color}">${icon(ev.next.fest.icon, 16)}${_esc(ev.next.fest.name)}：${ev.next.inDays} 天后</span>`);
    if (ev.typhoon) lines.push(`<span style="--evc:#9fb4c8">${icon('storm', 16)}台风预警：明天远洋封海</span>`);
    if (tm && lines.length) tm.insertAdjacentHTML('afterend', `<div class="evg-ds-next">${lines.join('')}</div>`);
  },
};

/* ---------- wiring ---------- */
GameBus.on('clock:newday', c => { try { GameEvents._newDay(c); } catch (e) { console.warn('events newday', e); } });
GameBus.on('day:end', sum => {
  try {
    const e = GameEvents.ensure(); if (!e || !sum) return;
    const tomorrow = sum.day + 1;
    sum.evg = { results: e.pend.splice(0), tomorrowFest: GameEvents.festivalOn(tomorrow), next: GameEvents.upcoming(tomorrow), typhoon: GameEvents.typhoon(tomorrow) };
  } catch (err) { console.warn('events day:end', err); }
});
GameBus.on('day:start', () => setTimeout(() => { try { GameEvents.announce(); } catch (e) { console.warn('events banner', e); } }, 1600));
GameBus.on('catch', fish => { try { GameEvents.onCatch(fish); } catch (e) { console.warn('events catch', e); } });
GameBus.on('scene', () => {
  try {
    // after a load: the first scene change announces today's events (once per day)
    const gs = GameEvents.gs(); if (!gs || Game._sleeping) return;
    if (!(gs.story && gs.story.done)) return; // not during the tutorial
    setTimeout(() => GameEvents.announce(), 700);
  } catch (e) { /* */ }
});

(() => {
  // state on new game / load
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._evgPending; this._evgPending = null;
    if (gs) { if (pend) gs.events = pend; GameEvents.ensure(gs); GameEvents._memo = null; GameEvents._rev++; }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._evgPending = null; return origNew.apply(this, arguments); };
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.events) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.events = JSON.parse(JSON.stringify(gs.events)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('events save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const ev = data && data.events && typeof data.events === 'object' && !Array.isArray(data.events) ? data.events : null;
    const d = origMigrate.call(this, data);
    Game._evgPending = ev;
    return d;
  };

  // 台风封海 + 冰钓节 pass on the sea chart routes
  const origGo = Game.goToZone;
  Game.goToZone = function (zoneId) {
    const why = GameEvents.zoneClosed(zoneId);
    if (why) {
      this.notify(why, 'warning');
      GameEvents.showBanner({ kind: 'typhoon', icon: 'storm', color: '#9fb4c8', title: '台风封海', sub: why, life: 6000 });
      return;
    }
    const gs = this.state;
    if (gs && !gs.unlockedZones.includes(zoneId) && GameEvents.festivalPass(zoneId)) {
      gs.unlockedZones.push(zoneId); // the festival boat: open for this trip only
      try { return origGo.call(this, zoneId); } finally { const i = gs.unlockedZones.indexOf(zoneId); if (i >= 0) gs.unlockedZones.splice(i, 1); }
    }
    return origGo.call(this, zoneId);
  };
  if (typeof Game.goDive === 'function') {
    const origDive = Game.goDive;
    Game.goDive = function (zoneId) {
      const why = GameEvents.zoneClosed(zoneId);
      if (why) { this.notify(why.replace('船长不出船', '今天不能潜水'), 'warning'); return; }
      return origDive.apply(this, arguments);
    };
  }

  // Sea chart: run / festival badges, typhoon closures
  const origZones = UIManager._refreshZoneView;
  UIManager._refreshZoneView = function (gs) {
    const r = origZones.apply(this, arguments);
    try { GameEvents._decorateChart(gs || Game.state); } catch (e) { console.warn('events chart', e); }
    return r;
  };

  // Env popover (the calendar in the top bar): today's events + next festival
  const origEnv = UIManager._updateEnvStrip;
  UIManager._updateEnvStrip = function () {
    // the base re-renders the popover every update: keep our node (and its button) alive across re-renders
    const pop0 = document.getElementById('env-pop'), keep = pop0 && pop0.querySelector('.evg-pop');
    if (keep) keep.remove();
    const r = origEnv.apply(this, arguments);
    try {
      if (!Game.state || !Game.state.clock) return r;
      const pop = document.getElementById('env-pop');
      if (pop && !pop.classList.contains('hidden') && !pop.querySelector('.evg-pop')) {
        const t = GameEvents.today(), items = GameEvents.bannerItems(t), up = GameEvents.upcoming();
        const li = items.map(i => `<div class="evg-pop-row" style="--evc:${i.color}">${icon(i.icon, 16)}<span>${_esc(i.title)}</span></div>`).join('');
        const nx = up && up.inDays > 0 ? `<div class="evg-pop-row dim" style="--evc:${up.fest.color}">${icon(up.fest.icon, 16)}<span>${_esc(up.fest.name)} · ${up.inDays === 1 ? '明天' : `${up.inDays} 天后`}</span></div>` : '';
        const html = `${li}${nx}<button class="btn btn-sm evg-pop-cal" onclick="UIManager.toggleEnvPop(false);GameEvents.openCalendar()">${icon('time', 14)}节日日历</button>`;
        const node = keep || document.createElement('div');
        node.className = 'evg-pop';
        if (node._html !== html) { node._html = html; node.innerHTML = html; }
        pop.appendChild(node);
      }
    } catch (e) { console.warn('events env', e); }
    return r;
  };

  // Day summary: festival results + tomorrow's festival / typhoon warning
  const origSum = UIManager.showDaySummary;
  UIManager.showDaySummary = function (sum) {
    const r = origSum.apply(this, arguments);
    try { GameEvents._decorateSummary(sum); } catch (e) { console.warn('events summary', e); }
    return r;
  };
})();

/** Sea-chart badges (SVG, pointer-events none so they never block a zone). */
GameEvents._decorateChart = function (gs) {
  const chart = document.querySelector('#zone-water-map .zone-chart'), svg = chart && chart.querySelector('svg'); if (!svg || !gs) return;
  const mode = chart.dataset.mode || 'land', C = ZONE_CHART[mode]; if (!C) return;
  svg.querySelectorAll('.evg-mk').forEach(n => n.remove());
  const t = this.today(), marks = [];
  const badge = (zid, text, col, ic, cls = '') => {
    const p = C.pos[zid]; if (!p) return;
    const fs = mode === 'port' ? 17 : 14, w = text.length * fs + 30, y = p.y - 74;
    marks.push(`<g class="evg-mk ${cls}" transform="translate(${p.x} ${y})" pointer-events="none">
      <rect x="${-w / 2}" y="${-fs * 0.95}" width="${w}" height="${fs * 1.9}" rx="${fs * 0.95}" fill="${col}" stroke="#6b4f3a" stroke-width="1.6"/>
      <g transform="translate(${-w / 2 + fs * 0.95} 0) scale(${(fs / 20).toFixed(3)}) translate(-12 -12)" color="#3a2a1c">${ic}</g>
      <text x="${fs * 0.6}" y="${fs * 0.36}" font-size="${fs}" text-anchor="middle" class="evg-mk-t">${_esc(text)}</text></g>`);
  };
  const ICON = n => `<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${(typeof _ICON_BODIES !== 'undefined' && _ICON_BODIES[n]) || ''}</g>`;
  if (t.run) badge(t.run.zone, `鱼汛·${FISH_TYPES[t.run.type].name}`, '#c8ee9a', ICON('fish'), 'evg-mk-run');
  const f = t.festival;
  if (f && f.id === 'croaker') badge(f.zone, '黄鱼汛', '#ffe08a', ICON('autumn'), 'evg-mk-fest');
  if (f && f.id === 'icefest') badge(f.zone, '冰钓节', '#cdeeff', ICON('winter'), 'evg-mk-fest');
  if (f && f.id === 'sakura') { badge('river', '樱花赛', '#ffd0de', ICON('spring'), 'evg-mk-fest'); if (gs.unlockedZones.includes('coastal')) badge('coastal', '樱花赛', '#ffd0de', ICON('spring'), 'evg-mk-fest'); }
  for (const zid of t.closed) {
    const p = C.pos[zid]; if (!p) continue;
    marks.push(`<g class="evg-mk evg-mk-closed" transform="translate(${p.x} ${p.y})" pointer-events="none">
      <circle r="58" fill="rgba(60,70,84,0.55)" stroke="#6b4f3a" stroke-width="2" stroke-dasharray="6 5"/>
      <g transform="translate(0 -14) scale(1.8) translate(-12 -12)" color="#f4f7fa">${ICON('storm')}</g>
      <g transform="translate(0 16)"><rect x="-44" y="-13" width="88" height="24" rx="12" fill="#3c4654" stroke="#f4f7fa" stroke-width="1.4"/><text y="5" font-size="14" text-anchor="middle" fill="#f4f7fa" class="evg-mk-t">台风封海</text></g></g>`);
  }
  const acts = svg.querySelector('.zc-acts');
  if (marks.length) { if (acts) acts.insertAdjacentHTML('beforebegin', marks.join('')); else svg.insertAdjacentHTML('beforeend', marks.join('')); }
  // 冰钓节: the polar zone can be visited even while locked
  if (f && f.id === 'icefest' && !gs.unlockedZones.includes(f.zone)) {
    const g = svg.querySelector(`.chart-zone[data-zone="${f.zone}"]`);
    if (g) { g.setAttribute('onclick', `Game.goToZone('${f.zone}')`); g.classList.add('evg-fest-open'); g.querySelector('.zc-sub') && (g.querySelector('.zc-sub').textContent = '冰钓节开放中'); }
  }
};

/* ---------- debug hooks (tests / console) ---------- */
GameEvents.debug = {
  _go(day, minute) {
    const gs = Game.state, c = gs.clock;
    c.day = day; if (minute != null) c.minute = minute;
    Clock.rollWeather(c, c.wx && c.wx.today && WEATHER_TYPES[c.wx.today] ? c.wx.today : 'sunny');
    if (gs.today) gs.today.day = day;
    GameEvents._memo = null; GameEvents._rev++; GameEvents._rollDay(day, true);
    UIManager._updateEnvStrip?.(); UIManager.updateHUD?.();
    return GameEvents.today();
  },
  /** Jump the calendar to festival `id`, day `dayIdx` (1-based). */
  festival(id, dayIdx = 1, minute) { const f = EVG_FESTIVALS[id]; if (!f) return null; const y = Clock.yearOf(Clock.state().day); return this._go(GameEvents.dayNumber(y, f.season, f.from + dayIdx - 1), minute); },
  /** Jump to a season (day `ds` of it, default a quiet day 2). */
  season(s, ds = 2) { const y = Clock.yearOf(Clock.state().day); return this._go(GameEvents.dayNumber(y, s, ds)); },
  time(minute) { Game.state.clock.minute = minute; GameEvents._memo = null; GameEvents._rev++; UIManager._updateEnvStrip?.(); return GameEvents.today(); },
  weather(w) { const c = Game.state.clock; c.wx = { today: w, changeAt: null, changeTo: null, tomorrow: (c.wx && c.wx.tomorrow) || 'sunny' }; GameEvents._memo = null; GameEvents._rev++; UIManager._updateEnvStrip?.(); return GameEvents.today(); },
  typhoon(on = true) { const e = GameEvents.ensure(), d = Clock.state().day; if (on) { e.force.typhoonDay = d; delete e.force.noTyphoonDay; this.weather('storm'); } else { e.force.noTyphoonDay = d; delete e.force.typhoonDay; } GameEvents._memo = null; GameEvents._rev++; return GameEvents.today(); },
  run(zone, type) { const e = GameEvents.ensure(), d = Clock.state().day; e.rolled = d; e.run = zone ? { day: d, zone, type } : null; GameEvents._memo = null; GameEvents._rev++; return GameEvents.today(); },
  rain(on = true) { const e = GameEvents.ensure(); if (on) e.force.rainDay = Clock.state().day; else delete e.force.rainDay; GameEvents._memo = null; GameEvents._rev++; return GameEvents.today(); },
  startScoop() { return GameEvents.openScoop(); },
  reset() { const gs = Game.state; gs.events = null; GameEvents.ensure(gs); GameEvents._memo = null; GameEvents._rev++; },
};
