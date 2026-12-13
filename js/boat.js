'use strict';
// AquaWorld — 小鲸号升级（V4-A）：声呐、冷藏舱、大油箱、夜航灯组、船漆；后期的主要金币去处
/* ==========================================================================
   BOAT (V4-A)
   gs.boat = { lv: { sonar, cold, tank, light }, paint, paints: [ids], flag, flags: [ids] (V4-I), route, unlocked: [route ids],
               routes: { [routeId]: { runs, catches, best } }, spent, tips: {} }
   Saved through the SaveSystem.save / migrate wrap pattern (js/boss.js); a v3 save without gs.boat
   loads with defaults (everything at Lv 0, 外公蓝, route 远洋渔场).
   Effects are read by js/trolling.js through Boat.eff(gs); the shop / sea chart UI is js/voyage.js.
   BoatArt.draw paints 小鲸号 (trolling scene + the shop preview) with its paint and every upgrade.
   ========================================================================== */
const BOAT_UPGRADES = {
  sonar: {
    name: '声呐', icon: 'search', max: 3, cost: [2000, 8000, 25000],
    blurb: '看见水下的鱼群和巨物的影子',
    lv: [
      { name: '没有声呐', bite: 1, rare: 1, signs: 1, wary: 0, shadow: false },
      { name: '鱼探仪', bite: 1.08, rare: 1.1, signs: 1.2, wary: 0.05, shadow: false },
      { name: '彩色声呐', bite: 1.15, rare: 1.25, signs: 1.35, wary: 0.1, shadow: true },
      { name: '全景声呐', bite: 1.22, rare: 1.45, signs: 1.5, wary: 0.15, shadow: true },
    ],
  },
  cold: {
    name: '冷藏舱', icon: 'basket', max: 4, cost: [1500, 6000, 18000, 40000],
    blurb: '鱼篮满了也能继续钓，到港还有鲜度加价',
    lv: [
      { name: '没有冷藏舱', hold: 0, fresh: 0 },
      { name: '冰块箱', hold: 3, fresh: 0.04 },
      { name: '保温舱', hold: 6, fresh: 0.08 },
      { name: '冷藏舱', hold: 9, fresh: 0.12 },
      { name: '急冻鱼舱', hold: 12, fresh: 0.15 },
    ],
  },
  tank: {
    name: '大油箱', icon: 'energy', max: 3, cost: [2500, 9000, 30000],
    blurb: '一趟开得更久，也能跑更远的航线',
    lv: [
      { name: '原装油箱', fuel: 1 },
      { name: '副油桶', fuel: 1.2 },
      { name: '加大油箱', fuel: 1.4 },
      { name: '远洋油舱', fuel: 1.65 },
    ],
  },
  light: {
    name: '夜航灯组', icon: 'lantern', max: 3, cost: [3000, 10000, 28000],
    blurb: '天黑也能跑远航线，灯光把夜行鱼引过来',
    lv: [
      { name: '只有桅灯', night: false, nightMult: 1, nightBite: 1 },
      { name: '航行灯', night: true, nightMult: 1.5, nightBite: 1.1 },
      { name: '集鱼灯', night: true, nightMult: 2, nightBite: 1.18 },
      { name: '水下灯阵', night: true, nightMult: 2.6, nightBite: 1.25 },
    ],
  },
};
const BOAT_UP_KEYS = ['sonar', 'cold', 'tank', 'light'];
/** Hull colours. band = gunwale band, boot = boot stripe, hull, bottom (below the waterline), roof. */
const BOAT_PAINTS = [
  { id: 'classic', name: '外公蓝', cost: 0, hull: '#f4f6f2', band: '#2f6fa8', boot: '#c0563f', bottom: '#1d4e6e', roof: '#2f6fa8', cabin: '#eef2ee' },
  { id: 'coral', name: '珊瑚红', cost: 2000, hull: '#fff6ec', band: '#e0664f', boot: '#ffd45a', bottom: '#7a2e2a', roof: '#e0664f', cabin: '#fff1e2' },
  { id: 'mint', name: '薄荷绿', cost: 2000, hull: '#f2fbf6', band: '#3fae8f', boot: '#f0c86a', bottom: '#1f5a4e', roof: '#3fae8f', cabin: '#eaf7f0' },
  { id: 'sakura', name: '樱花粉', cost: 3500, hull: '#fff4f8', band: '#ef8fb0', boot: '#8a5fbf', bottom: '#6a3a5e', roof: '#ef8fb0', cabin: '#fff0f5' },
  { id: 'midnight', name: '午夜黑金', cost: 8000, hull: '#39424f', band: '#1d2430', boot: '#d9b25a', bottom: '#11151c', roof: '#d9b25a', cabin: '#4a5462', gold: true },
  { id: 'aurora', name: '极光', cost: 12000, hull: '#f3f8ff', band: '#5fd0b0', boot: '#b48aff', bottom: '#20365a', roof: '#6fb2ff', cabin: '#eef4ff', grad: ['#5fe0b0', '#6fb2ff', '#b48aff'], needRoute: 'aurora' },
  // V4-I: the late-game 船坞 cosmetic line (coins with nowhere else to go; nothing here changes how the boat fishes)
  { id: 'whale', name: '鲸鱼灰', cost: 5000, hull: '#eef1f4', band: '#6c7c8c', boot: '#f2a6b0', bottom: '#3a4654', roof: '#6c7c8c', cabin: '#f2f4f6' },
  { id: 'sunset', name: '晚霞', cost: 9000, hull: '#fff6ee', band: '#ff9a5a', boot: '#7a5ad8', bottom: '#4a2e5e', roof: '#ff8a6b', cabin: '#fff1e6', grad: ['#ffcf5a', '#ff8a6b', '#c86ad8'] },
  { id: 'lagoon', name: '泻湖碧', cost: 10000, hull: '#f4fffc', band: '#3fb8c8', boot: '#ffd45a', bottom: '#1f5a66', roof: '#3fb8c8', cabin: '#ecfbf8', grad: ['#7fe0d4', '#3fb8c8', '#ffd45a'], needRoute: 'atoll' },
  { id: 'lava', name: '熔岩', cost: 15000, hull: '#3a3236', band: '#ff6a2a', boot: '#ffcf5a', bottom: '#1a1214', roof: '#ff6a2a', cabin: '#4a4044', grad: ['#ffcf5a', '#ff6a2a', '#a8282a'], needRoute: 'trench' },
  { id: 'legend', name: '传说金', cost: 40000, hull: '#fff8e6', band: '#d9a640', boot: '#2f6fa8', bottom: '#5a4420', roof: '#d9a640', cabin: '#fff4dc', gold: true, needBoss: 3 },
];
/** V4-I: flags for 小鲸号's mast (drawn by BoatArt._flag). needRoute / needBoss as for paints. */
const BOAT_FLAGS = [
  { id: 'pennant', name: '三角旗', cost: 0, col: '#ff8a6b' },
  { id: 'koi', name: '鲤鱼旗', cost: 3000, col: '#e8584a', col2: '#fff4ec' },
  { id: 'star', name: '星星旗', cost: 4000, col: '#2f5f9a', col2: '#ffd45a' },
  { id: 'fish', name: '小鱼旗', cost: 6000, col: '#4aa8e0', col2: '#ffffff' },
  { id: 'paw', name: '猫爪旗', cost: 8000, col: '#fff6f0', col2: '#f29ab0' },
  { id: 'aurora', name: '极光旗', cost: 12000, col: '#5fe0b0', col2: '#b48aff', needRoute: 'aurora' },
  { id: 'crown', name: '巨物王冠旗', cost: 20000, col: '#2a3a5a', col2: '#ffd45a', needBoss: 5 },
];

const Boat = {
  ensure(gs) {
    if (!gs) return null;
    const b = gs.boat && typeof gs.boat === 'object' ? gs.boat : (gs.boat = {});
    if (!b.lv || typeof b.lv !== 'object') b.lv = {};
    for (const k of BOAT_UP_KEYS) b.lv[k] = Math.max(0, Math.min(BOAT_UPGRADES[k].max, Math.floor(Number(b.lv[k]) || 0)));
    if (!Array.isArray(b.paints)) b.paints = [];
    if (!b.paints.includes('classic')) b.paints.unshift('classic');
    b.paints = b.paints.filter((p, i, a) => BOAT_PAINTS.some(q => q.id === p) && a.indexOf(p) === i);
    if (!b.paints.includes(b.paint)) b.paint = 'classic';
    if (!Array.isArray(b.flags)) b.flags = []; // V4-I
    if (!b.flags.includes('pennant')) b.flags.unshift('pennant');
    b.flags = b.flags.filter((p, i, a) => BOAT_FLAGS.some(q => q.id === p) && a.indexOf(p) === i);
    if (!b.flags.includes(b.flag)) b.flag = 'pennant';
    if (!Array.isArray(b.unlocked)) b.unlocked = [];
    if (!b.unlocked.includes('offshore')) b.unlocked.unshift('offshore');
    const ids = typeof VOYAGE_ROUTES !== 'undefined' ? VOYAGE_ROUTES.map(r => r.id) : ['offshore'];
    b.unlocked = b.unlocked.filter((r, i, a) => ids.includes(r) && a.indexOf(r) === i);
    if (!ids.includes(b.route) || !b.unlocked.includes(b.route)) b.route = 'offshore';
    if (!b.routes || typeof b.routes !== 'object') b.routes = {};
    for (const [k, v] of Object.entries(b.routes)) {
      if (!ids.includes(k) || !v || typeof v !== 'object') { delete b.routes[k]; continue; }
      v.runs = Number(v.runs) || 0; v.catches = Number(v.catches) || 0; v.bonus = Number(v.bonus) || 0;
    }
    b.spent = Number(b.spent) || 0;
    if (!b.tips || typeof b.tips !== 'object') b.tips = {};
    return b;
  },
  get gs() { return typeof Game !== 'undefined' ? Game.state : null; },
  lv(key, gs = this.gs) { const b = this.ensure(gs); return b ? b.lv[key] || 0 : 0; },
  /** Upgrade levels added up (0..13). */
  total(gs = this.gs) { return BOAT_UP_KEYS.reduce((s, k) => s + this.lv(k, gs), 0); },
  maxTotal() { return BOAT_UP_KEYS.reduce((s, k) => s + BOAT_UPGRADES[k].max, 0); },
  /** Every effect at the boat's current levels (all neutral on a new boat). */
  eff(gs = this.gs) {
    // V4-I: memoised on the levels (read several times a frame while trolling; ensure() re-sanitises the save each call)
    const b0 = gs && gs.boat, l0 = b0 && b0.lv, key = l0 ? `${l0.sonar}|${l0.cold}|${l0.tank}|${l0.light}` : null;
    if (key && this._effMemo && this._effMemo.b === b0 && this._effMemo.k === key) return this._effMemo.v;
    const v = this._eff(gs);
    if (key) this._effMemo = { b: b0, k: key, v: Object.freeze(v) };
    return v;
  },
  _eff(gs) {
    const L = k => BOAT_UPGRADES[k].lv[this.lv(k, gs)];
    const s = L('sonar'), c = L('cold'), t = L('tank'), l = L('light');
    return { sonar: this.lv('sonar', gs), bite: s.bite, rare: s.rare, signs: s.signs, wary: s.wary, shadow: s.shadow,
      hold: c.hold, fresh: c.fresh, fuel: t.fuel, light: this.lv('light', gs), night: l.night, nightMult: l.nightMult, nightBite: l.nightBite };
  },
  nextCost(key, gs = this.gs) { const U = BOAT_UPGRADES[key], n = this.lv(key, gs); return n >= U.max ? null : U.cost[n]; },
  paint(gs = this.gs) { const b = this.ensure(gs); return BOAT_PAINTS.find(p => p.id === (b && b.paint)) || BOAT_PAINTS[0]; },
  flag(gs = this.gs) { const b = this.ensure(gs); return BOAT_FLAGS.find(p => p.id === (b && b.flag)) || BOAT_FLAGS[0]; }, // V4-I
  /** V4-I: 巨物 landed so far (gs.bosses, js/boss.js). */
  bossWins(gs = this.gs) { return Object.values((gs && gs.bosses) || {}).reduce((s, x) => s + ((x && x.n) || 0), 0); },
  /** V4-I: why a paint / flag can't be bought yet (null = it can): a route to sail first, or 巨物 to land. */
  lockOf(P, gs = this.gs) {
    const b = this.ensure(gs); if (!P || !b) return null;
    if (P.needRoute && !((b.routes[P.needRoute] || {}).runs > 0)) return `先去${(typeof Voyage !== 'undefined' && Voyage.get(P.needRoute) || {}).name || '远航'}`;
    if (P.needBoss && this.bossWins(gs) < P.needBoss) return `钓到 ${P.needBoss} 条巨物（${this.bossWins(gs)}/${P.needBoss}）`;
    return null;
  },
  repaired(gs = this.gs) {
    try { if (typeof Chapter3 !== 'undefined' && Chapter3.done && Chapter3.done()) return true; } catch (e) { /* */ }
    return !!(gs && Array.isArray(gs.unlockedZones) && gs.unlockedZones.includes('offshore'));
  },
  _spend(n) {
    const gs = this.gs; gs.coins -= n; // (gs.today.coinsSpent is recorded by the coins accessor, js/day.js)
    const b = this.ensure(gs); b.spent += n;
  },
  /** Buy the next level of an upgrade. Returns true when bought. */
  buy(key) {
    const gs = this.gs, U = BOAT_UPGRADES[key]; if (!gs || !U) return false;
    const cost = this.nextCost(key, gs);
    if (cost == null) { Game.notify(`${U.name}已经是最高级了`, 'info'); return false; }
    if ((gs.coins || 0) < cost) { Game.notify(`金币不够：${U.name}升级要 ${cost.toLocaleString()} 金币`, 'warning'); return false; }
    this._spend(cost);
    const b = this.ensure(gs); b.lv[key]++;
    const now = U.lv[b.lv[key]];
    AudioManager.sfxAchievement?.();
    Game.notify(`小鲸号升级：${U.name} Lv${b.lv[key]}「${now.name}」`, 'success');
    GameBus.emit('boat:upgrade', { key, lv: b.lv[key] });
    if (typeof Voyage !== 'undefined') Voyage.checkUnlocks(gs);
    this._after();
    return true;
  },
  buyPaint(id) {
    const gs = this.gs, P = BOAT_PAINTS.find(p => p.id === id); if (!gs || !P) return false;
    const b = this.ensure(gs);
    if (b.paints.includes(id)) return this.setPaint(id);
    const lock = this.lockOf(P, gs); if (lock) { Game.notify(`「${P.name}」船漆：${lock}`, 'warning'); return false; } // V4-I
    if ((gs.coins || 0) < P.cost) { Game.notify(`金币不够：「${P.name}」船漆要 ${P.cost.toLocaleString()} 金币`, 'warning'); return false; }
    this._spend(P.cost); b.paints.push(id); b.paint = id;
    AudioManager.sfxCoin?.();
    Game.notify(`小鲸号刷上了「${P.name}」`, 'success');
    GameBus.emit('boat:paint', id);
    this._after();
    return true;
  },
  /** V4-I: mast flags, bought like paints. */
  buyFlag(id) {
    const gs = this.gs, P = BOAT_FLAGS.find(p => p.id === id); if (!gs || !P) return false;
    const b = this.ensure(gs);
    if (b.flags.includes(id)) return this.setFlag(id);
    const lock = this.lockOf(P, gs); if (lock) { Game.notify(`「${P.name}」：${lock}`, 'warning'); return false; }
    if ((gs.coins || 0) < P.cost) { Game.notify(`金币不够：「${P.name}」要 ${P.cost.toLocaleString()} 金币`, 'warning'); return false; }
    this._spend(P.cost); b.flags.push(id); b.flag = id;
    AudioManager.sfxCoin?.();
    Game.notify(`小鲸号的桅杆上升起了「${P.name}」`, 'success');
    GameBus.emit('boat:flag', id);
    this._after();
    return true;
  },
  setFlag(id) {
    const b = this.ensure(this.gs); if (!b || !b.flags.includes(id)) return false;
    b.flag = id; AudioManager.sfxButton?.(); this._after(); return true;
  },
  setPaint(id) {
    const b = this.ensure(this.gs); if (!b || !b.paints.includes(id)) return false;
    b.paint = id; AudioManager.sfxButton?.(); this._after(); return true;
  },
  _after() {
    UIManager.updateHUD?.();
    Game._requestAutosave?.();
    if (typeof V3HAch !== 'undefined') setTimeout(() => V3HAch.check(), 300);
    if (typeof VoyageUI !== 'undefined' && VoyageUI.isOpen()) VoyageUI.render();
  },
  /** Stats table for the shop: [label, value at lv, value at lv+1]. */
  statRows(key, lv) {
    const L = BOAT_UPGRADES[key].lv, a = L[lv], b = L[Math.min(lv + 1, L.length - 1)];
    const pct = v => (v > 1 ? `+${Math.round((v - 1) * 100)}%` : '—');
    const pp = v => (v > 0 ? `+${Math.round(v * 100)}%` : '—');
    if (key === 'sonar') return [['咬口', pct(a.bite), pct(b.bite)], ['稀有鱼', pct(a.rare), pct(b.rare)], ['鱼群出现', pct(a.signs), pct(b.signs)], ['巨物影子', a.shadow ? '显示' : '—', b.shadow ? '显示' : '—']];
    if (key === 'cold') return [['冷藏格', a.hold ? `${a.hold} 格` : '—', b.hold ? `${b.hold} 格` : '—'], ['到港鲜度加价', pp(a.fresh), pp(b.fresh)]];
    if (key === 'tank') return [['每趟航程', `${Math.round(70 * a.fuel)} 秒`, `${Math.round(70 * b.fuel)} 秒`], ['可跑航线', ['远洋', '珊瑚环礁', '火山海沟', '极光海域'][lv], ['远洋', '珊瑚环礁', '火山海沟', '极光海域'][Math.min(lv + 1, 3)]]];
    if (key === 'light') return [['夜里跑远航线', a.night ? '可以' : '不行', b.night ? '可以' : '不行'], ['夜行鱼', pct(a.nightMult), pct(b.nightMult)], ['夜里咬口', pct(a.nightBite), pct(b.nightBite)]];
    return [];
  },
};

/* ==========================================================================
   BoatArt — 小鲸号 drawn procedurally with its paint and upgrades
   o = { x0 (bow), top (deck y), Lb (length), k (scale), lk (light 0..1), night, t, v (speed 0..1.6),
         waterY (seen-through-water tint top, optional), paint, lv: { sonar, cold, tank, light } }
   ========================================================================== */
const BoatArt = {
  draw(ctx, o) {
    const k = o.k, x0 = o.x0, Lb = o.Lb, x1 = x0 + Lb, top = o.top, wl = top + 15 * k, keel = top + 33 * k, lk = o.lk ?? 1, t = o.t || 0;
    const P = o.paint || BOAT_PAINTS[0], lv = o.lv || {}, night = !!o.night;
    const mul = typeof _envMul === 'function', C = (h, m = 0.42) => (mul ? _envCss(_envMul(h, m + (1 - m) * lk)) : h);
    ctx.save();
    const hull = () => { ctx.beginPath(); ctx.moveTo(x0, top - 9 * k); ctx.quadraticCurveTo(x0 + Lb * 0.06, keel - 2 * k, x0 + Lb * 0.24, keel); ctx.lineTo(x1 - Lb * 0.03, keel - 2 * k); ctx.lineTo(x1 + 2 * k, top + 2 * k); ctx.lineTo(x1, top - 2 * k); ctx.lineTo(x0 + Lb * 0.1, top - 4 * k); ctx.closePath(); };
    // sonar transducer under the keel (seen through the water)
    if (lv.sonar >= 1) {
      const sx = x0 + Lb * 0.42;
      ctx.fillStyle = C('#5a6670'); ctx.beginPath(); ctx.ellipse(sx, keel + 1 * k, 7 * k, 3.2 * k, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C(lv.sonar >= 2 ? '#5fe0b0' : '#a8e0e3'); ctx.beginPath(); ctx.arc(sx, keel + 2.5 * k, 1.6 * k, 0, Math.PI * 2); ctx.fill();
    }
    hull(); ctx.fillStyle = C(P.hull); ctx.fill();
    ctx.save(); hull(); ctx.clip();
    if (P.grad) {
      const g = ctx.createLinearGradient(x0, 0, x1, 0); P.grad.forEach((c, i) => g.addColorStop(i / (P.grad.length - 1), C(c)));
      ctx.fillStyle = g;
    } else ctx.fillStyle = C(P.band);
    ctx.fillRect(x0 - 4, top - 2 * k, Lb + 10, 10 * k);
    ctx.fillStyle = C(P.boot); ctx.fillRect(x0 - 4, wl - 2 * k, Lb + 10, 3.5 * k);
    ctx.fillStyle = C(P.bottom); ctx.fillRect(x0 - 4, wl + 1.5 * k, Lb + 10, keel - wl);
    if (o.waterY != null) { ctx.fillStyle = 'rgba(30,90,150,0.42)'; ctx.fillRect(x0 - 4, o.waterY + 2, Lb + 10, 60 * k); }
    // portholes on a long hull
    if (Lb > 200) { ctx.fillStyle = C(P.gold ? '#d9b25a' : '#e8eef2'); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x0 + Lb * (0.56 + i * 0.09), top + 3 * k, 2.2 * k, 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore();
    ctx.strokeStyle = C(P.gold ? '#d9b25a' : '#4a5a66'); ctx.lineWidth = 1.2; hull(); ctx.stroke();
    if (Lb > 150) { ctx.font = `700 ${Math.round(10 * k + 2)}px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'sans-serif'}`; ctx.fillStyle = C(P.gold ? '#f3d58a' : '#fff4dc'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('小鲸号', x0 + Lb * 0.3, top + 3.4 * k); }
    // big fuel tank: a drum on the foredeck (Lv1), a long tank (Lv2), + an exhaust stack (Lv3)
    if (lv.tank >= 1) {
      const fx = x0 + Lb * 0.07, fy = top - 4 * k;
      if (lv.tank === 1) { ctx.fillStyle = C('#d8574a'); this._rr(ctx, fx, fy - 9 * k, 8 * k, 9 * k, 1.5 * k); ctx.fill(); ctx.fillStyle = C('#ffd45a'); ctx.fillRect(fx + 1.5 * k, fy - 7 * k, 5 * k, 1.4 * k); }
      else { ctx.fillStyle = C('#c94a3e'); this._rr(ctx, fx - 2 * k, fy - 8 * k, Lb * 0.075 + 4 * k, 8 * k, 4 * k); ctx.fill(); ctx.fillStyle = C('#ffd45a'); ctx.fillRect(fx + 1 * k, fy - 6 * k, Lb * 0.06, 1.4 * k); }
    }
    // cabin
    const cx0 = x0 + Lb * 0.16, cx1 = x0 + Lb * 0.5, ch = 38 * k;
    ctx.fillStyle = C(P.cabin); ctx.beginPath(); ctx.moveTo(cx0 + 10 * k, top - 4 * k - ch); ctx.lineTo(cx1, top - 4 * k - ch); ctx.lineTo(cx1, top - 4 * k); ctx.lineTo(cx0, top - 4 * k); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C('#4a5a66'); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = C(P.roof); ctx.fillRect(cx0 + 6 * k, top - 8 * k - ch, cx1 - cx0 - 2 * k, 5 * k);
    ctx.fillStyle = night ? 'rgba(255,214,140,0.9)' : C('#9fd4ea', 0.3);
    const ww = (cx1 - cx0 - 22 * k) / 3;
    for (let i = 0; i < 3; i++) { const wx = cx0 + 12 * k + i * (ww + 4 * k); ctx.beginPath(); ctx.moveTo(wx + (i === 0 ? 5 * k : 0), top - 30 * k); ctx.lineTo(wx + ww, top - 30 * k); ctx.lineTo(wx + ww, top - 18 * k); ctx.lineTo(wx, top - 18 * k); ctx.closePath(); ctx.fill(); }
    if (lv.tank >= 3) { const ex = cx1 - 8 * k, ey = top - 8 * k - ch; ctx.fillStyle = C('#5a6670'); ctx.fillRect(ex, ey - 10 * k, 4 * k, 10 * k); ctx.fillStyle = C('#d8574a'); ctx.fillRect(ex, ey - 10 * k, 4 * k, 2 * k);
      if ((o.v || 0) > 0.05) { ctx.fillStyle = 'rgba(200,205,210,0.35)'; for (let i = 0; i < 3; i++) { const u = ((t * 0.8 + i / 3) % 1); ctx.beginPath(); ctx.arc(ex + 2 * k + u * 16 * k, ey - 12 * k - u * 10 * k, (2 + u * 4) * k, 0, Math.PI * 2); ctx.fill(); } } }
    // radome (全景声呐) on the cabin roof
    if (lv.sonar >= 3) { ctx.fillStyle = C('#f4f6f2'); ctx.beginPath(); ctx.ellipse(cx0 + 18 * k, top - 8 * k - ch, 7 * k, 6 * k, 0, Math.PI, 0); ctx.fill(); ctx.strokeStyle = C('#8a9aa6'); ctx.lineWidth = 0.8; ctx.stroke(); }
    // mast
    const mx = cx0 + (cx1 - cx0) * 0.6, my = top - 8 * k - ch;
    ctx.strokeStyle = C('#5a6670'); ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx, my - 34 * k); ctx.stroke();
    ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(mx - 9 * k, my - 18 * k); ctx.lineTo(mx + 9 * k, my - 18 * k); ctx.stroke();
    // radar bar spinning on the mast (彩色声呐 and up)
    if (lv.sonar >= 2) { const a = Math.cos(t * 2.4); ctx.strokeStyle = C('#2f3a44'); ctx.lineWidth = 2.4 * k; ctx.beginPath(); ctx.moveTo(mx - 10 * k * a, my - 26 * k); ctx.lineTo(mx + 10 * k * a, my - 26 * k); ctx.stroke(); }
    else if (lv.sonar >= 1) { ctx.strokeStyle = C('#5a6670'); ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.moveTo(mx + 9 * k, my - 18 * k); ctx.lineTo(mx + 9 * k, my - 30 * k); ctx.stroke(); }
    // pennant (V4-I: or the flag the player hoisted)
    this._flag(ctx, o.flag || BOAT_FLAGS[0], mx, my - 34 * k, k, t, o.v || 0, C);
    // 冷藏舱: an insulated fish box just aft of the cabin (taller from Lv3), frost puffs at Lv4
    if (lv.cold >= 1) {
      const bw = (lv.cold >= 3 ? 22 : 16) * k, bh = (lv.cold >= 3 ? 13 : 9) * k, bx = cx1 + 3 * k, by = top - 4 * k - bh;
      ctx.fillStyle = C('#f8fbfc'); this._rr(ctx, bx, by, bw, bh, 2 * k); ctx.fill(); ctx.strokeStyle = C('#7a8a96'); ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = C('#4a9ad8'); ctx.fillRect(bx, by + bh * 0.45, bw, 2 * k);
      if (lv.cold >= 2) { ctx.fillStyle = C('#4a9ad8'); ctx.fillRect(bx + bw * 0.35, by - 1.5 * k, bw * 0.3, 1.5 * k); }
      if (lv.cold >= 4) { ctx.fillStyle = 'rgba(230,245,255,0.5)'; for (let i = 0; i < 2; i++) { const u = (t * 0.5 + i / 2) % 1; ctx.globalAlpha = 0.5 * (1 - u); ctx.beginPath(); ctx.arc(bx + bw * (0.3 + i * 0.4), by - 3 * k - u * 8 * k, (1.5 + u * 2.5) * k, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
    }
    // rod holders
    ctx.fillStyle = C('#3a3a3a');
    for (let i = 0; i < 3; i++) { const hx = x1 - 7 * k - i * 12 * k; ctx.fillRect(hx - 2 * k, top - 6 * k, 4 * k, 8 * k); }
    // 夜航灯组: running lights (Lv1) → a string of lamps bow-to-mast (Lv2) → a lamp array over the stern (Lv3)
    const lampOn = night || (o.lampsAlways);
    const lamp = (x, y, r, col) => {
      ctx.fillStyle = lampOn ? col : C('#d8dee2'); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      if (lampOn) ctx.drawImage(this._glow(col, r), x - r * 6, y - r * 6, r * 12, r * 12); // V4-I: a cached sprite (was a radial gradient per lamp per frame)
    };
    if (lv.light >= 1) { lamp(x0 + Lb * 0.05, top - 10 * k, 1.8 * k, 'rgb(255,110,110)'); lamp(cx1 - 2 * k, top - 10 * k - ch, 1.8 * k, 'rgb(120,255,150)'); }
    if (lv.light >= 2) {
      ctx.strokeStyle = C('#4a5a66'); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x0 + 2 * k, top - 9 * k); ctx.quadraticCurveTo((x0 + mx) / 2, my - 4 * k, mx, my - 32 * k); ctx.stroke();
      for (let i = 1; i <= 5; i++) { const u = i / 6, ax = x0 + 2 * k + (mx - x0 - 2 * k) * u, ay = (1 - u) * (1 - u) * (top - 9 * k) + 2 * u * (1 - u) * (my - 4 * k) + u * u * (my - 32 * k); lamp(ax, ay + 2 * k, 1.6 * k, 'rgb(255,226,150)'); }
    }
    if (lv.light >= 3) {
      const ax0 = cx1 + 2 * k, ax1 = x1 - 34 * k, ay = top - 30 * k;
      if (ax1 > ax0 + 8 * k) {
        ctx.strokeStyle = C('#5a6670'); ctx.lineWidth = 1.4 * k; ctx.beginPath(); ctx.moveTo(mx, ay); ctx.lineTo(ax1, ay); ctx.moveTo(ax1, ay); ctx.lineTo(ax1, top - 4 * k); ctx.stroke();
        const n = Math.max(2, Math.floor((ax1 - mx) / (9 * k)));
        for (let i = 0; i < n; i++) { const bx = mx + (ax1 - mx) * (i + 0.5) / n; ctx.strokeStyle = C('#5a6670'); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(bx, ay); ctx.lineTo(bx, ay + 4 * k); ctx.stroke(); lamp(bx, ay + 6 * k, 2.2 * k, 'rgb(255,245,210)'); }
      }
    }
    // mast light at dusk / night
    if (night || o.evening) {
      const g = ctx.createRadialGradient(mx, my - 36 * k, 0, mx, my - 36 * k, 30 * k); g.addColorStop(0, 'rgba(255,214,140,0.6)'); g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g; ctx.fillRect(mx - 30 * k, my - 66 * k, 60 * k, 60 * k);
    }
    ctx.restore();
    return { mx, my, cx0, cx1 };
  },
  /** V4-I: lamp halo sprite (the same radial gradient as before, rendered once per colour / size). */
  _glow(col, r) {
    const m = this._glows || (this._glows = new Map()), q = Math.max(1, Math.round(r * 4)), key = col + '|' + q;
    let c = m.get(key);
    if (!c) {
      const R = q / 4 * 6, S = 3, px = Math.max(8, Math.ceil(R * 2 * S)); // 3× the halo's size: crisp at any DPR
      c = document.createElement('canvas'); c.width = c.height = px;
      const x = c.getContext('2d'), h = px / 2, g = x.createRadialGradient(h, h, 0, h, h, h);
      g.addColorStop(0, col.replace('rgb', 'rgba').replace(')', ',0.5)')); g.addColorStop(1, 'rgba(255,230,170,0)');
      x.fillStyle = g; x.fillRect(0, 0, px, px);
      if (m.size > 64) m.clear();
      m.set(key, c);
    }
    return c;
  },
  /** V4-I: the mast flag. (fx, fy) = top of the staff; C = the scene's light tint. */
  _flag(ctx, F, fx, fy, k, t, v, C) {
    const fl = Math.sin(t * 8) * 2 * k, len = (16 + v * 4) * k, wv = (u, a = 1) => Math.sin(t * 8 - u * 3) * 1.6 * k * u * a;
    { const m = ctx.getTransform(), d = m.a || 1; this.lastFlag = { x: (m.a * fx + m.e) / d, y: (m.d * (fy - 2 * k) + m.f) / d, w: (len * 1.3 + 6 * k), h: 14 * k }; } // V5-V: where the flag is (tests: the caption must not cover it)
    ctx.save();
    if (F.id === 'pennant' || !F.col2) {
      ctx.fillStyle = C(F.col); ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + 8 * k, fy + 1 + fl, fx + len, fy + 3 * k + fl); ctx.lineTo(fx, fy + 8 * k); ctx.closePath(); ctx.fill();
    } else if (F.id === 'koi' || F.id === 'fish') { // a streamer shaped like a fish, mouth at the staff
      const L = len * 1.25, h = 4.2 * k, n = 6;
      ctx.fillStyle = C(F.col); ctx.beginPath(); ctx.moveTo(fx, fy + 1 * k);
      for (let i = 1; i <= n; i++) { const u = i / n; ctx.lineTo(fx + L * u, fy + 1 * k + wv(u) + (1 - u) * 0 - h * 0.1 * u); }
      ctx.lineTo(fx + L + 4 * k, fy - 1 * k + wv(1)); ctx.lineTo(fx + L + 1 * k, fy + h + wv(1)); ctx.lineTo(fx + L + 4 * k, fy + 2 * h + 1 * k + wv(1));
      for (let i = n; i >= 1; i--) { const u = i / n; ctx.lineTo(fx + L * u, fy + 2 * h + 1 * k + wv(u) - h * 0.25 * u); }
      ctx.lineTo(fx, fy + 2 * h + 1 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C(F.col2);
      if (F.id === 'koi') for (let i = 0; i < 3; i++) { const u = 0.3 + i * 0.22; ctx.beginPath(); ctx.arc(fx + L * u, fy + h + wv(u), 1.6 * k, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillRect(fx + L * 0.25, fy + h * 0.8 + wv(0.3), L * 0.5, 1.2 * k); }
      ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(fx + 3 * k, fy + h * 0.8, 1 * k, 0, Math.PI * 2); ctx.fill();
    } else { // a square flag with an emblem
      const w = len * 0.95, h = 10 * k, x = fx, y = fy;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let i = 1; i <= 5; i++) ctx.lineTo(x + w * i / 5, y + wv(i / 5));
      for (let i = 5; i >= 0; i--) ctx.lineTo(x + w * i / 5, y + h + wv(i / 5));
      ctx.closePath();
      if (F.id === 'aurora') { const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, C(F.col)); g.addColorStop(1, C(F.col2)); ctx.fillStyle = g; } else ctx.fillStyle = C(F.col);
      ctx.fill();
      const ex = x + w * 0.5, ey = y + h * 0.5 + wv(0.5);
      ctx.fillStyle = C(F.col2);
      if (F.id === 'star') { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 1.5 : 3.6) * k; ctx.lineTo(ex + Math.cos(a) * r, ey + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
      else if (F.id === 'paw') { ctx.beginPath(); ctx.ellipse(ex, ey + 1.2 * k, 2.4 * k, 2 * k, 0, 0, Math.PI * 2); ctx.fill(); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(ex + (i - 1.5) * 1.8 * k, ey - 1.8 * k - (i === 1 || i === 2 ? 0.8 * k : 0), 0.95 * k, 0, Math.PI * 2); ctx.fill(); } }
      else if (F.id === 'crown') { ctx.beginPath(); ctx.moveTo(ex - 3.5 * k, ey + 2.4 * k); ctx.lineTo(ex - 3.5 * k, ey - 2 * k); ctx.lineTo(ex - 1.7 * k, ey); ctx.lineTo(ex, ey - 2.8 * k); ctx.lineTo(ex + 1.7 * k, ey); ctx.lineTo(ex + 3.5 * k, ey - 2 * k); ctx.lineTo(ex + 3.5 * k, ey + 2.4 * k); ctx.closePath(); ctx.fill(); }
      else if (F.id === 'aurora') { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.moveTo(x + 2 * k, ey + 2 * k); ctx.quadraticCurveTo(ex, ey - 4 * k, x + w - 2 * k, ey); ctx.stroke(); }
    }
    ctx.restore();
  },
  _rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); },
  /** A small portrait for the shop: sky, sea, the boat bobbing. `ov` overrides lv / paint (previews). */
  preview(canvas, t, ov = {}) {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = canvas.clientWidth || 320, H = canvas.clientHeight || 150;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const night = !!ov.night, wy = H * 0.7;
    const sky = ctx.createLinearGradient(0, 0, 0, wy);
    if (night) { sky.addColorStop(0, '#0b1430'); sky.addColorStop(1, '#22305a'); } else { sky.addColorStop(0, '#7cc4e8'); sky.addColorStop(1, '#d8f0f6'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, wy);
    if (night) { ctx.fillStyle = '#fffbe8'; for (let i = 0; i < 24; i++) { ctx.globalAlpha = 0.3 + (i % 3) * 0.2; ctx.fillRect((i * 97) % W, (i * 53) % (wy * 0.8), 1.4, 1.4); } ctx.globalAlpha = 1; }
    const sea = ctx.createLinearGradient(0, wy, 0, H); sea.addColorStop(0, night ? '#1b3a66' : '#3d9ad8'); sea.addColorStop(1, night ? '#071a33' : '#14599a');
    ctx.fillStyle = sea; ctx.fillRect(0, wy, W, H - wy);
    const k = Math.max(0.6, Math.min(1.25, H / 150)), Lb = Math.min(W * 0.72, 300 * k), x0 = (W - Lb) / 2 - 6, top = wy - 15 * k + Math.sin(t * 1.4) * 1.6 * k;
    const gs = Boat.gs, lv = ov.lv || (gs ? Boat.ensure(gs).lv : {}), paint = ov.paint ? BOAT_PAINTS.find(p => p.id === ov.paint) : Boat.paint(gs);
    const flag = ov.flag ? BOAT_FLAGS.find(p => p.id === ov.flag) : Boat.flag(gs); // V4-I
    if (night && lv.light >= 2) { const g = ctx.createRadialGradient(x0 + Lb * 0.7, wy, 4, x0 + Lb * 0.7, wy + 30, Lb * 0.5); g.addColorStop(0, 'rgba(255,236,170,0.4)'); g.addColorStop(1, 'rgba(255,236,170,0)'); ctx.fillStyle = g; ctx.fillRect(0, wy, W, H - wy); }
    this.draw(ctx, { x0, top, Lb, k, lk: night ? 0.6 : 1, night, t, v: 0.6, waterY: wy, paint, lv, flag });
    // waterline sparkle
    ctx.strokeStyle = night ? 'rgba(200,220,255,0.5)' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let x = 0; x <= W; x += 8) { const y = wy + Math.sin(x * 0.05 + t * 1.6) * 1.6; x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
  },
};

/* ==========================================================================
   HOOKS: save / load, achievements, the captain's board (码头 · 赏金猎人) entry
   ========================================================================== */
(() => {
  if (typeof SaveSystem !== 'undefined') {
    const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
    SaveSystem.save = function (slotId, name, gs) {
      const ok = origSave.call(this, slotId, name, gs);
      if (!ok || !gs || !gs.boat) return ok;
      try {
        const all = this.getAll(), d = all[slotId] && all[slotId].data;
        if (d) { d.boat = JSON.parse(JSON.stringify(gs.boat)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
      } catch (e) { console.warn('boat save failed', e); return false; }
      return ok;
    };
    SaveSystem.migrate = function (data) {
      const b = data && data.boat && typeof data.boat === 'object' ? data.boat : null;
      const d = origMigrate.call(this, data);
      Boat._pending = b;
      return d;
    };
  }
  const later = () => {
    if (typeof Game !== 'undefined' && Game._p5InitState) {
      const origInit = Game._p5InitState;
      Game._p5InitState = function () {
        const r = origInit.apply(this, arguments);
        const gs = this.state, pend = Boat._pending; Boat._pending = null;
        if (gs) { if (pend) gs.boat = JSON.parse(JSON.stringify(pend)); else delete gs.boat; Boat.ensure(gs); }
        return r;
      };
      const origNew = Game.newGame;
      if (origNew) Game.newGame = function () { Boat._pending = null; return origNew.apply(this, arguments); };
    }
    // achievements (V3-H panel): appended to its defs, unlocked by its own check / tick
    if (typeof V3HAch !== 'undefined') {
      const origDefs = V3HAch.defs;
      V3HAch.defs = function () {
        const D = origDefs.apply(this, arguments), c = (cur, max) => [Math.min(cur, max), max];
        const routesDone = gs => ['atoll', 'trench', 'aurora'].filter(id => ((Boat.ensure(gs).routes[id] || {}).runs || 0) > 0).length;
        D.push(
          { id: 'v4_boat_1', group: 'sea', name: '新装备', desc: '第一次升级小鲸号', pearls: 1, prog: gs => c(Boat.total(gs), 1) },
          { id: 'v4_boat_all', group: 'sea', name: '最强小鲸号', desc: '声呐、冷藏舱、大油箱、夜航灯组全部升到最高级', pearls: 6, prog: gs => c(Boat.total(gs), Boat.maxTotal()) },
          { id: 'v4_routes_3', group: 'sea', name: '三条航线', desc: '开小鲸号跑过珊瑚环礁、火山海沟和极光海域', pearls: 4, prog: gs => c(routesDone(gs), 3) },
        );
        return D;
      };
    }
    // the captain's board: a 船坞 card on top of the bounty posters once 小鲸号 is repaired
    if (typeof UIManager !== 'undefined' && UIManager._renderBounty) {
      const orig = UIManager._renderBounty;
      UIManager._renderBounty = function (gs) {
        const r = orig.apply(this, arguments);
        try {
          const board = document.getElementById('bounty-board');
          if (board && gs && Boat.repaired(gs) && !board.querySelector('.v4a-dockcard')) {
            const b = Boat.ensure(gs), R = typeof Voyage !== 'undefined' ? Voyage.get(b.route) : null;
            board.insertAdjacentHTML('afterbegin', `<div class="v4a-dockcard">
              <span class="v4a-dc-ic">${icon('boat', 26)}</span>
              <div class="v4a-dc-b"><b>小鲸号船坞</b><small>升级 ${Boat.total(gs)}/${Boat.maxTotal()} · 船漆「${Boat.paint(gs).name}」${R ? ` · 航线：${R.name}` : ''}</small></div>
              <button class="btn btn-sm btn-primary v4a-dc-go" onclick="VoyageUI.open('dock')" aria-label="打开小鲸号船坞">${icon('boat', 16)}进船坞</button></div>`);
          }
        } catch (e) { console.warn('boat dock card', e); }
        return r;
      };
    }
  };
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later); else later(); }
})();
