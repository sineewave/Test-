'use strict';
// AquaWorld — 远航航线（V4-A）：珊瑚环礁、火山海沟、极光海域；船坞和远航海图界面
/* ==========================================================================
   VOYAGE (V4-A)
   Routes (VOYAGE_ROUTES, js/core/content.js) are trolling trips of 小鲸号: the fishing scene stays in
   zone 'offshore' (js/trolling.js), the selected route (gs.boat.route) picks the fish pool, the sea's
   look (TrollEnv themes, js/trolling_env.js), the fuel / stamina / time cost and the pay:
     · 收购加价  at the end of a trip the co-op adds (route.pay − 1 + 冷藏舱 fresh) × the haul's sale value
     · 冷藏舱    fish kept while the basket is full go into the hold; sold on arrival at full value
   Unlock: route.req — boat upgrade levels + progress (trolling runs, codex species). Once open, a
   route stays open (gs.boat.unlocked).
   UI: #v4a-ui overlay with two tabs — 船坞 (upgrades + paint, a live boat preview) and 远航海图 (the
   route chart). Opened from the trolling start card and the captain's board (js/boat.js).
   ========================================================================== */
const Voyage = {
  routes() { return VOYAGE_ROUTES; },
  get(id) { return VOYAGE_ROUTES.find(r => r.id === id) || null; },
  current(gs = Game.state) { const b = Boat.ensure(gs); return (b && this.get(b.route)) || VOYAGE_ROUTES[0]; },
  pool(route) { return (route && route.pool) || (typeof TROLL_FISH !== 'undefined' ? TROLL_FISH : {}); },
  species(gs) { return Object.keys((gs && gs.collection) || {}).filter(k => FISH_TYPES[k]).length; },
  /** What a trip on `route` costs with this boat. */
  cost(route, gs = Game.state) {
    const e = Boat.eff(gs);
    return { coins: route.fuel, stamina: route.stamina, minutes: route.minutes, fuelSec: Math.round(route.fuelSec * e.fuel) };
  },
  /** Requirement rows: { label, ok, cur, need }. */
  reqs(route, gs = Game.state) {
    const out = [], R = route.req || {};
    for (const k of BOAT_UP_KEYS) if (R[k]) out.push({ label: `${BOAT_UPGRADES[k].name} Lv${R[k]}`, ok: Boat.lv(k, gs) >= R[k], cur: Boat.lv(k, gs), need: R[k], kind: 'boat', key: k });
    if (R.runs) { const n = (gs && gs.trolling && gs.trolling.runs) || 0; out.push({ label: `远洋拖钓 ${R.runs} 趟`, ok: n >= R.runs, cur: n, need: R.runs }); }
    if (R.codex) { const n = this.species(gs); out.push({ label: `图鉴收录 ${R.codex} 种`, ok: n >= R.codex, cur: n, need: R.codex }); }
    return out;
  },
  isUnlocked(id, gs = Game.state) { const b = Boat.ensure(gs); return !!(b && b.unlocked.includes(id)); },
  /** Opens every route whose requirements are met; returns the newly opened ones. */
  checkUnlocks(gs = Game.state, quiet) {
    const b = Boat.ensure(gs); if (!b) return [];
    const got = [];
    for (const r of VOYAGE_ROUTES) {
      if (b.unlocked.includes(r.id)) continue;
      if (this.reqs(r, gs).every(q => q.ok)) { b.unlocked.push(r.id); got.push(r); }
    }
    if (got.length && !quiet) {
      got.forEach((r, i) => setTimeout(() => Game.notify(`🧭 新航线开放：${r.name}！在远航海图里选它`, 'achievement'), 400 + i * 600));
      AudioManager.sfxAchievement?.();
    }
    for (const r of got) GameBus.emit('voyage:unlock', r.id);
    return got;
  },
  /** Choose the route for the next trip. */
  select(id) {
    const gs = Game.state, r = this.get(id); if (!gs || !r) return false;
    if (!this.isUnlocked(id, gs)) { Game.notify(`${r.name}还没开放`, 'warning'); return false; }
    const T = Game.fishing && Game.fishing._troll;
    if (T && (T.running || T.rods.some(x => x.st !== 'stow'))) { Game.notify('正在拖钓，这一趟跑完再换航线', 'warning'); return false; }
    const b = Boat.ensure(gs); if (b.route === id) return true;
    b.route = id; AudioManager.sfxButton?.();
    Game._requestAutosave?.();
    GameBus.emit('voyage:route', id);
    return true;
  },
  /** null, or why `route` can't be sailed right now (no night lights after dark). */
  nightBlock(route, gs = Game.state) {
    if (!route || route.id === 'offshore') return null;
    let night = false; try { night = typeof GameEvents !== 'undefined' ? GameEvents.isNight() : getCurrentTimeOfDay() === 'night'; } catch (e) { night = false; }
    if (night && !Boat.eff(gs).night) return `天黑了：没有夜航灯组，船长不让跑${route.name}（升级「夜航灯组」，或者先跑远洋渔场）`;
    return null;
  },
  /** Value of a landed fish for the trip's haul (what the co-op prices the 收购加价 on). */
  value(fish) {
    if (!fish || !fish.def) return 0;
    if (fish.def.stackable) return (fish.def.basePrice || 1) * (typeof SELL_PRICE_MULT === 'number' ? SELL_PRICE_MULT : 1);
    try { return getSellPrice(fish); } catch (e) { return 0; }
  },
  /** End of a trip: the co-op's bonus on the haul + the 冷藏舱 fish sold at full value. Returns { bonus, hold, holdN }. */
  settle(T, run) {
    const gs = Game.state; if (!gs || !run) return { bonus: 0, hold: 0, holdN: 0 };
    const route = this.get(run.route) || VOYAGE_ROUTES[0], e = Boat.eff(gs);
    const rate = Math.max(0, (route.pay || 1) - 1 + (e.fresh || 0));
    const bonus = Math.round((run.haul || 0) * rate);
    let hold = 0; const fish = (T && T.hold) || [];
    for (const f of fish) hold += this.value(f);
    if (T) T.hold = [];
    if (bonus + hold > 0) gs.coins += bonus + hold;
    const b = Boat.ensure(gs), rs = b.routes[route.id] || (b.routes[route.id] = { runs: 0, catches: 0, bonus: 0 });
    rs.runs++; rs.catches += (run.catches || []).length; rs.bonus += bonus;
    if (bonus + hold > 0) { AudioManager.sfxCoin?.(); UIManager.updateHUD?.(); }
    GameBus.emit('voyage:end', { route: route.id, bonus, hold, holdN: fish.length, rate });
    this.checkUnlocks(gs);
    if (typeof V3HAch !== 'undefined') setTimeout(() => V3HAch.check(), 600);
    return { bonus, hold, holdN: fish.length, rate };
  },
};

/* ==========================================================================
   VoyageUI — #v4a-ui: 船坞 (upgrades) and 远航海图 (routes)
   ========================================================================== */
const V4A_INK = '#6b4f3a';
const V4A_MAP = {
  land: { w: 640, h: 330, r: 42, fs: 17, port: { x: 58, y: 272 }, pos: { offshore: { x: 186, y: 200 }, atoll: { x: 320, y: 92 }, trench: { x: 452, y: 222 }, aurora: { x: 572, y: 92 } } },
  port: { w: 360, h: 430, r: 40, fs: 16, port: { x: 46, y: 392 }, pos: { offshore: { x: 108, y: 300 }, atoll: { x: 262, y: 236 }, trench: { x: 104, y: 150 }, aurora: { x: 260, y: 74 } } },
};
const V4A_ART = {
  offshore: `<path d="M-30 14 q8 -8 15 0 q8 8 15 0 q8 -8 15 0 q8 8 15 0" fill="none" stroke="#1f5f8a" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M-24 24 q7 -6 13 0 q7 6 13 0 q7 -6 13 0" fill="none" stroke="#3f8fbf" stroke-width="2" stroke-linecap="round"/>
    <path d="M-18 4 C-12 -6 4 -10 16 -6 L24 -12 L21 -3 L27 1 L17 0 C6 6 -8 8 -18 4 Z" fill="#3a6fa8" stroke="${V4A_INK}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M4 -26 q3 -4 6 0 q3 -4 6 0 M-16 -18 q3 -3 5 0 q3 -3 5 0" fill="none" stroke="${V4A_INK}" stroke-width="1.4" stroke-linecap="round"/>`,
  atoll: `<ellipse cx="0" cy="8" rx="32" ry="17" fill="#efd9a6" stroke="${V4A_INK}" stroke-width="1.8"/>
    <ellipse cx="2" cy="9" rx="21" ry="9" fill="#7fe0d4" stroke="${V4A_INK}" stroke-width="1.2"/>
    <g fill="#ff8aa0" stroke="${V4A_INK}" stroke-width="1"><circle cx="-6" cy="10" r="2.6"/><circle cx="9" cy="7" r="2.2"/><circle cx="3" cy="12" r="1.8" fill="#ffcf5a"/></g>
    <path d="M-20 4 q2 -18 0 -26" fill="none" stroke="#8a6340" stroke-width="2.4" stroke-linecap="round"/>
    <g fill="#6aa85e" stroke="${V4A_INK}" stroke-width="1.1"><path d="M-20 -22 q-13 -1 -17 7 q8 -4 17 -7 z"/><path d="M-20 -22 q12 -4 17 3 q-8 -3 -17 -3 z"/><path d="M-20 -22 q-3 -9 3 -13 q0 7 -3 13 z"/></g>
    <path d="M18 -2 q1 -12 -1 -18" fill="none" stroke="#8a6340" stroke-width="2" stroke-linecap="round"/><g fill="#7fb86e" stroke="${V4A_INK}" stroke-width="1"><path d="M17 -20 q-9 0 -12 5 q6 -3 12 -5 z"/><path d="M17 -20 q9 -2 12 3 q-6 -2 -12 -3 z"/></g>`,
  trench: `<path d="M-32 20 L-9 -14 L9 -14 L32 20 Z" fill="#7a5a4c" stroke="${V4A_INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M-9 -14 L-4 -6 L0 -12 L4 -5 L9 -14 Z" fill="#ff7a3a" stroke="${V4A_INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M-2 -8 q-6 10 -3 18 M3 -7 q4 8 8 14" fill="none" stroke="#ff9a4a" stroke-width="2" stroke-linecap="round"/>
    <g fill="#b8b0aa" stroke="${V4A_INK}" stroke-width="1" opacity=".95"><circle cx="-2" cy="-22" r="6"/><circle cx="7" cy="-28" r="7"/><circle cx="16" cy="-34" r="5"/></g>
    <path d="M-36 24 q9 -6 18 0 q9 6 18 0 q9 -6 18 0 q9 6 18 0" fill="none" stroke="#2f5f86" stroke-width="2.2" stroke-linecap="round"/>`,
  aurora: `<path d="M-32 -14 C-18 -34 4 -20 14 -30 C22 -36 30 -30 34 -34" fill="none" stroke="#5fe0b0" stroke-width="4" stroke-linecap="round" opacity=".9"/>
    <path d="M-30 -6 C-14 -22 6 -10 18 -20 C26 -26 32 -20 36 -24" fill="none" stroke="#b48aff" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <path d="M-26 22 L-16 -2 L-6 6 L2 -10 L14 4 L24 22 Z" fill="#f4fbff" stroke="${V4A_INK}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M-16 -2 L-12 14 M2 -10 L4 12" fill="none" stroke="#a8d3e6" stroke-width="1.6"/>
    <path d="M-36 24 q9 -5 18 0 q9 5 18 0 q9 -5 18 0 q9 5 18 0" fill="none" stroke="#2f5f86" stroke-width="2" stroke-linecap="round"/>`,
};
const VoyageUI = {
  el: null, tab: 'dock', sel: null, _raf: 0, _pv: null, _night: false, _flash: null,
  isOpen() { return !!(this.el && !this.el.classList.contains('hidden')); },
  build() {
    if (this.el) return this.el;
    const host = document.getElementById('game-shell') || document.body;
    const el = this.el = document.createElement('div');
    el.id = 'v4a-ui'; el.className = 'v4a-ov hidden';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '小鲸号');
    el.innerHTML = `<div class="v4a-sheet">
      <header class="v4a-head">
        <div class="v4a-tabs" role="tablist">
          <button class="v4a-tab" role="tab" data-tab="dock">${icon('boat', 18)}船坞</button>
          <button class="v4a-tab" role="tab" data-tab="chart">${icon('dock', 18)}远航海图</button>
        </div>
        <span class="v4a-coins" aria-label="金币"></span>
        <button class="v4a-x btn-icon" aria-label="关闭">${icon('close', 20)}</button>
      </header>
      <div class="v4a-body"></div></div>`;
    host.appendChild(el);
    el.querySelectorAll('.v4a-tab').forEach(b => b.addEventListener('click', () => { this.tab = b.dataset.tab; AudioManager.sfxButton?.(); this.render(); }));
    el.querySelector('.v4a-x').addEventListener('click', () => this.close());
    el.addEventListener('click', e => { if (e.target === el) this.close(); });
    window.addEventListener('keydown', e => {
      if (!this.isOpen() || e.key !== 'Escape') return;
      const m = document.getElementById('p5-modal'); if (m && !m.classList.contains('hidden')) return;
      e.preventDefault(); e.stopPropagation(); this.close();
    }, true);
    window.addEventListener('resize', () => { if (this.isOpen() && this.tab === 'chart') this.render(); });
    return el;
  },
  open(tab) {
    const gs = Game.state; if (!gs) return;
    if (!Boat.repaired(gs)) { Game.notify('小鲸号还没修好——先完成第三章「远洋」', 'warning'); return; }
    this.build();
    if (tab) this.tab = tab;
    Voyage.checkUnlocks(gs);
    if (!this.sel) this.sel = Boat.ensure(gs).route;
    this.el.classList.remove('hidden');
    requestAnimationFrame(() => this.el && this.el.classList.add('show'));
    this.render();
    AudioManager.sfxButton?.();
    GameBus.emit('voyage:ui', this.tab);
  },
  close() {
    if (!this.el) return;
    this.el.classList.remove('show'); this.el.classList.add('hidden');
    cancelAnimationFrame(this._raf); this._raf = 0; this._pv = null;
    if (typeof TrollHud !== 'undefined') TrollHud._c = {}; // the start card re-reads the route
  },
  render() {
    if (!this.el) return;
    const gs = Game.state; if (!gs) return;
    this.el.querySelectorAll('.v4a-tab').forEach(b => { const on = b.dataset.tab === this.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    this.el.querySelector('.v4a-coins').innerHTML = `${icon('coin', 16)}<b>${Math.floor(gs.coins || 0).toLocaleString()}</b>`;
    this._pv = null; // a hover preview never outlives the card it came from
    const body = this.el.querySelector('.v4a-body'), same = body.dataset.tab === this.tab, top = body.scrollTop;
    body.innerHTML = this.tab === 'chart' ? this._chartHtml(gs) : this._dockHtml(gs);
    body.scrollTop = same ? top : 0; body.dataset.tab = this.tab;
    this.el.querySelector('.v4a-sheet').dataset.tab = this.tab;
    if (this.tab === 'dock') this._wireDock(); else this._wireChart();
    this._flash = null;
  },

  /* ---------- 船坞 ---------- */
  _fmt(n) { return Math.round(n).toLocaleString(); },
  _dockHtml(gs) {
    const b = Boat.ensure(gs), coins = gs.coins || 0;
    const cards = BOAT_UP_KEYS.map(k => {
      const U = BOAT_UPGRADES[k], lv = b.lv[k], max = lv >= U.max, cost = Boat.nextCost(k, gs);
      const pips = Array.from({ length: U.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      const rows = Boat.statRows(k, lv).map(([l, a, n]) => `<tr><th>${l}</th><td>${a}</td>${max ? '' : `<td class="${a !== n ? 'up' : ''}">${n}</td>`}</tr>`).join('');
      const btn = max ? `<span class="v4a-max">${icon('check', 14)}已满级</span>`
        : `<button class="btn ${coins >= cost ? 'btn-primary' : ''} v4a-buy" data-k="${k}" ${coins >= cost ? '' : 'aria-disabled="true"'} aria-label="升级${U.name}，${cost} 金币">${icon('up', 16)}升级 · ${icon('coin', 14)}${this._fmt(cost)}</button>
          ${coins >= cost ? '' : `<small class="v4a-short">还差 ${this._fmt(cost - coins)}</small>`}`;
      return `<div class="v4a-up${this._flash === k ? ' flash' : ''}" data-k="${k}">
        <div class="v4a-up-h"><span class="v4a-up-ic">${icon(U.icon, 22)}</span><div class="v4a-up-t"><b>${U.name}</b><small>${U.blurb}</small></div>
          <div class="v4a-lv"><span class="v4a-pips">${pips}</span><small>Lv ${lv}/${U.max} · ${U.lv[lv].name}</small></div></div>
        <table class="v4a-stats"><thead><tr><th></th><td>现在</td>${max ? '' : `<td>升级后</td>`}</tr></thead><tbody>${rows}</tbody></table>
        <div class="v4a-up-f">${btn}</div></div>`;
    }).join('');
    const paints = BOAT_PAINTS.map(P => {
      const own = b.paints.includes(P.id), on = b.paint === P.id;
      const lock = own ? null : Boat.lockOf(P, gs), locked = !!lock; // V4-I: routes or 巨物 to unlock
      const bg = P.grad ? `linear-gradient(90deg,${P.grad.join(',')})` : P.band;
      const lab = on ? '使用中' : own ? '换上' : locked ? lock : `${this._fmt(P.cost)}`;
      return `<button class="v4a-paint${on ? ' on' : ''}${locked ? ' lk' : ''}" data-p="${P.id}" aria-pressed="${on}" aria-label="船漆：${P.name}（${lab}）">
        <span class="v4a-sw"><i style="background:${bg}"></i><i style="background:${P.boot}"></i><i style="background:${P.bottom}"></i></span>
        <b>${P.name}</b><small>${!own && !locked ? icon('coin', 12) : ''}${lab}</small></button>`;
    }).join('');
    const routes = VOYAGE_ROUTES.filter(r => Voyage.isUnlocked(r.id, gs)).length;
    return `<div class="v4a-dock">
      <div class="v4a-pv">
        <canvas class="v4a-pv-c" aria-label="小鲸号预览" role="img"></canvas>
        <div class="v4a-pv-cap"><b>小鲸号</b><span>升级 ${Boat.total(gs)}/${Boat.maxTotal()} · 航线 ${routes}/${VOYAGE_ROUTES.length} · 船坞花费 ${this._fmt(b.spent)}</span></div>
        <button class="v4a-pv-night btn btn-sm" aria-pressed="${this._night}" aria-label="预览：${this._night ? '夜晚' : '白天'}">${icon(this._night ? 'night' : 'sunny', 16)}${this._night ? '夜晚' : '白天'}</button>
      </div>
      <div class="v4a-ups">${cards}</div>
      <div class="v4a-sec">${icon('palette', 16)}船漆 <small>只是好看，随时可以换</small></div>
      <div class="v4a-paints">${paints}</div>
      ${this._flagsHtml(gs, b)}
    </div>`;
  },
  /** V4-I: mast flags (same cards as the paints). */
  _flagsHtml(gs, b) {
    if (typeof BOAT_FLAGS === 'undefined') return '';
    const cards = BOAT_FLAGS.map(F => {
      const own = b.flags.includes(F.id), on = b.flag === F.id, lock = own ? null : Boat.lockOf(F, gs);
      const lab = on ? '使用中' : own ? '升上' : lock || this._fmt(F.cost);
      const bg = F.id === 'aurora' ? `linear-gradient(90deg,${F.col},${F.col2})` : F.col;
      return `<button class="v4a-paint v4a-flag${on ? ' on' : ''}${lock ? ' lk' : ''}" data-f="${F.id}" aria-pressed="${on}" aria-label="旗帜：${F.name}（${lab}）">
        <span class="v4a-sw"><i style="background:${bg}"></i><i style="background:${F.col2 || F.col}"></i></span>
        <b>${F.name}</b><small>${!own && !lock ? icon('coin', 12) : ''}${lab}</small></button>`;
    }).join('');
    return `<div class="v4a-sec">${icon('star', 16)}桅杆旗帜 <small>挂在桅杆顶上，随风飘</small></div><div class="v4a-paints">${cards}</div>`;
  },
  _wireDock() {
    const el = this.el, gs = Game.state;
    el.querySelectorAll('.v4a-buy').forEach(btn => btn.addEventListener('click', () => {
      const k = btn.dataset.k, U = BOAT_UPGRADES[k], cost = Boat.nextCost(k, gs), lv = Boat.lv(k, gs);
      if (cost == null) return;
      if ((gs.coins || 0) < cost) { Game.notify(`金币不够：还差 ${this._fmt(cost - gs.coins)}`, 'warning'); AudioManager.sfxButton?.(); return; }
      UIManager.p5Confirm({ title: `升级${U.name}`, icon: 'boat', ok: `花 ${this._fmt(cost)} 金币`,
        body: `Lv${lv}「${U.lv[lv].name}」→ <b>Lv${lv + 1}「${U.lv[lv + 1].name}」</b><br>${Boat.statRows(k, lv).filter(r => r[1] !== r[2]).map(r => `${r[0]} ${r[1]} → <b>${r[2]}</b>`).join('<br>')}`,
        onOk: () => { this._flash = k; if (Boat.buy(k)) this.render(); } });
    }));
    el.querySelectorAll('.v4a-flag').forEach(btn => { // V4-I
      btn.addEventListener('click', () => {
        const F = BOAT_FLAGS.find(p => p.id === btn.dataset.f), b = Boat.ensure(gs);
        if (b.flags.includes(F.id)) { Boat.setFlag(F.id); this.render(); return; }
        if (btn.classList.contains('lk')) { Boat.buyFlag(F.id); return; }
        if ((gs.coins || 0) < F.cost) { Game.notify(`金币不够：「${F.name}」要 ${this._fmt(F.cost)} 金币`, 'warning'); return; }
        UIManager.p5Confirm({ title: `升起「${F.name}」`, icon: 'boat', ok: `花 ${this._fmt(F.cost)} 金币`, body: '只是好看。买下以后随时可以换。', onOk: () => { if (Boat.buyFlag(F.id)) this.render(); } });
      });
      btn.addEventListener('pointerenter', () => { this._pv = { flag: btn.dataset.f }; });
      btn.addEventListener('pointerleave', () => { this._pv = null; });
    });
    el.querySelectorAll('.v4a-paint:not(.v4a-flag)').forEach(btn => {
      btn.addEventListener('click', () => {
        const P = BOAT_PAINTS.find(p => p.id === btn.dataset.p), b = Boat.ensure(gs);
        if (b.paints.includes(P.id)) { Boat.setPaint(P.id); this.render(); return; }
        if (btn.classList.contains('lk')) { Boat.buyPaint(P.id); return; }
        if ((gs.coins || 0) < P.cost) { Game.notify(`金币不够：「${P.name}」要 ${this._fmt(P.cost)} 金币`, 'warning'); return; }
        UIManager.p5Confirm({ title: `刷上「${P.name}」`, icon: 'palette', ok: `花 ${this._fmt(P.cost)} 金币`, body: '换个颜色，小鲸号还是小鲸号。买下以后随时可以换回来。', onOk: () => { if (Boat.buyPaint(P.id)) this.render(); } });
      });
      btn.addEventListener('pointerenter', () => { this._pv = { paint: btn.dataset.p }; });
      btn.addEventListener('pointerleave', () => { this._pv = null; });
    });
    el.querySelectorAll('.v4a-up').forEach(card => {
      card.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; const k = card.dataset.k, b = Boat.ensure(gs); if (b.lv[k] >= BOAT_UPGRADES[k].max) return; this._pv = { lv: { ...b.lv, [k]: b.lv[k] + 1 } }; });
      card.addEventListener('pointerleave', () => { this._pv = null; });
    });
    el.querySelector('.v4a-pv-night')?.addEventListener('click', () => { this._night = !this._night; this.render(); });
    const cv = el.querySelector('.v4a-pv-c');
    cancelAnimationFrame(this._raf);
    const t0 = performance.now();
    const loop = () => {
      if (!this.isOpen() || this.tab !== 'dock' || !cv.isConnected) { this._raf = 0; return; }
      try { BoatArt.preview(cv, (performance.now() - t0) / 1000, { ...(this._pv || {}), night: this._night }); } catch (e) { console.warn('boat preview', e); this._raf = 0; return; }
      this._raf = requestAnimationFrame(loop);
    };
    loop();
  },

  /* ---------- 远航海图 ---------- */
  _mode() { const b = this.el && this.el.querySelector('.v4a-body'); const w = (b && b.clientWidth) || window.innerWidth; return w < 600 ? 'port' : 'land'; },
  _chartHtml(gs) {
    const M = V4A_MAP[this._mode()], b = Boat.ensure(gs), sel = Voyage.get(this.sel) || Voyage.current(gs);
    this.sel = sel.id;
    const pts = [M.port, ...VOYAGE_ROUTES.map(r => M.pos[r.id])];
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i], mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2, dx = c.x - a.x, dy = c.y - a.y, L = Math.hypot(dx, dy) || 1, bend = (i % 2 ? 1 : -1) * 0.14 * L;
      const open = Voyage.isUnlocked(VOYAGE_ROUTES[i - 1].id, gs);
      segs.push(`<path class="v4a-seg${open ? '' : ' lk'}" d="M${a.x} ${a.y} Q${(mx - dy / L * bend).toFixed(1)} ${(my + dx / L * bend).toFixed(1)} ${c.x} ${c.y}"/>`);
    }
    const nodes = VOYAGE_ROUTES.map(r => {
      const p = M.pos[r.id], open = Voyage.isUnlocked(r.id, gs), cur = b.route === r.id, on = sel.id === r.id, fs = M.fs, w = r.name.length * fs + 22;
      return `<g class="v4a-node${open ? '' : ' lk'}${on ? ' on' : ''}${cur ? ' cur' : ''}" data-r="${r.id}" role="button" tabindex="0" aria-label="${r.name}${open ? '' : '（未开放）'}${cur ? '（当前航线）' : ''}" transform="translate(${p.x} ${p.y})">
        <circle class="v4a-hit" r="${M.r + 8}" fill="transparent"/>
        <circle class="v4a-disc v4a-disc-${r.theme}" r="${M.r}"/>
        <g class="v4a-art">${V4A_ART[r.theme] || ''}</g>
        ${open ? '' : `<g transform="translate(${M.r * 0.62} ${-M.r * 0.62})"><circle r="11" fill="#fff4dc" stroke="${V4A_INK}" stroke-width="1.5"/><path d="M-4 -1 V-4 a4 4 0 0 1 8 0 V-1" fill="none" stroke="${V4A_INK}" stroke-width="1.6"/><rect x="-5.5" y="-1.5" width="11" height="8.5" rx="2" fill="#c9a24a" stroke="${V4A_INK}" stroke-width="1.3"/></g>`}
        ${cur ? `<g class="v4a-boatpin" transform="translate(${-M.r * 0.7} ${-M.r * 0.72})"><path d="M-11 0 Q0 5 11 0 L9 -3 H-9 Z" fill="#e8806a" stroke="${V4A_INK}" stroke-width="1.3"/><path d="M0 -3 V-15" stroke="${V4A_INK}" stroke-width="1.3"/><path d="M1 -15 L9 -4 H1 Z" fill="#fffaf2" stroke="${V4A_INK}" stroke-width="1.1"/></g>` : ''}
        <g transform="translate(0 ${M.r + fs * 0.9})"><path d="M${-w / 2 - 8} ${-fs * 0.45} L${-w / 2} ${-fs * 0.95} H${w / 2} L${w / 2 + 8} ${-fs * 0.45} L${w / 2} ${fs * 0.05} H${-w / 2} Z" fill="${open ? '#fff4dc' : '#e6d8b9'}" stroke="${V4A_INK}" stroke-width="1.4" stroke-linejoin="round"/>
          <text class="v4a-name" y="${-fs * 0.27}" font-size="${fs}">${r.name}</text></g>
      </g>`;
    }).join('');
    const grid = [...Array(7)].map((_, i) => `<path d="M${(i + 1) * M.w / 8} 0 V${M.h}"/>`).join('') + [...Array(Math.floor(M.h / M.w * 8))].map((_, i) => `<path d="M0 ${(i + 1) * M.w / 8} H${M.w}"/>`).join('');
    const svg = `<svg class="v4a-map-svg" viewBox="0 0 ${M.w} ${M.h}" xmlns="http://www.w3.org/2000/svg">
      <defs><radialGradient id="v4a-paper" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#f7ecd2"/><stop offset=".7" stop-color="#eedcb4"/><stop offset="1" stop-color="#dcc391"/></radialGradient>
        <radialGradient id="v4a-wash" cx="70%" cy="30%" r="80%"><stop offset="0" stop-color="#2f5f86" stop-opacity=".35"/><stop offset="1" stop-color="#9fd0d0" stop-opacity=".25"/></radialGradient></defs>
      <rect width="${M.w}" height="${M.h}" rx="12" fill="url(#v4a-paper)"/>
      <rect width="${M.w}" height="${M.h}" rx="12" fill="url(#v4a-wash)"/>
      <g class="v4a-grid">${grid}</g>
      <path d="M0 ${M.port.y - 46} C${M.port.x - 10} ${M.port.y - 56} ${M.port.x + 24} ${M.port.y - 14} ${M.port.x + 4} ${M.port.y + 12} C${M.port.x - 8} ${M.port.y + 30} ${M.port.x + 30} ${M.h - 10} ${M.port.x + 40} ${M.h} L0 ${M.h} Z" fill="#d9cf9a" stroke="${V4A_INK}" stroke-width="1.8"/>
      <g class="v4a-segs">${segs.join('')}</g>
      <g transform="translate(${M.port.x} ${M.port.y})"><circle r="9" fill="#fff4dc" stroke="${V4A_INK}" stroke-width="1.5"/><path d="M0 -4 V6 M-4 -1 H4 M-5 3 Q0 8 5 3" fill="none" stroke="${V4A_INK}" stroke-width="1.4" stroke-linecap="round"/></g>
      ${nodes}
      <text class="v4a-title" x="${M.w - 16}" y="${M.h - 16}" text-anchor="end" font-size="${M.fs + 1}">小鲸号 · 远航海图</text>
      <rect x="6" y="6" width="${M.w - 12}" height="${M.h - 12}" rx="9" fill="none" stroke="${V4A_INK}" stroke-width="2"/>
    </svg>`;
    return `<div class="v4a-chart" data-mode="${this._mode()}"><div class="v4a-map">${svg}</div>${this._routeInfo(sel, gs)}</div>`;
  },
  _routeInfo(r, gs) {
    const open = Voyage.isUnlocked(r.id, gs), cur = Boat.ensure(gs).route === r.id, c = Voyage.cost(r, gs), e = Boat.eff(gs);
    const pay = Math.round(((r.pay || 1) - 1 + e.fresh) * 100);
    const rar = { common: 'var(--rarity-common)', uncommon: 'var(--rarity-uncommon)', rare: 'var(--rarity-rare)', legendary: 'var(--rarity-legendary)' };
    const fish = Object.keys(Voyage.pool(r)).map(Number).filter(id => FISH_TYPES[id]).sort((a, b) => (FISH_TYPES[b].basePrice || 0) - (FISH_TYPES[a].basePrice || 0)).map(id => {
      const d = FISH_TYPES[id], seen = !!(gs.collection && gs.collection[id]), T = Voyage.pool(r)[id];
      return `<span class="v4a-fc${seen ? '' : ' unk'}" style="--rc:${rar[d.rarity] || '#fff'}">${seen ? d.name : '？？？'}${T && T.night ? `${icon('night', 11)}` : ''}</span>`;
    }).join('');
    const reqs = Voyage.reqs(r, gs).map(q => `<li class="${q.ok ? 'ok' : ''}">${icon(q.ok ? 'check' : 'lock', 13)}${q.label}${q.ok ? '' : ` <small>(${q.cur}/${q.need})</small>`}</li>`).join('');
    const rs = Boat.ensure(gs).routes[r.id];
    const night = Voyage.nightBlock(r, gs);
    const inTroll = Game.scene === 'fishing' && Game.fishing && Game.fishing._trollMode && Game.fishing._trollMode();
    const T = inTroll && Game.fishing._troll, busy = T && (T.running || T.rods.some(x => x.st !== 'stow'));
    const canSail = open && Game.state.unlockedZones.includes('offshore') && !busy;
    const acts = open
      ? `${cur ? `<span class="v4a-curtag">${icon('check', 14)}当前航线</span>` : `<button class="btn v4a-pick" data-r="${r.id}">${icon('dock', 16)}设为航线</button>`}
         ${canSail ? `<button class="btn btn-primary v4a-sail" data-r="${r.id}">${icon('boat', 16)}${inTroll ? '出航！' : '去码头出航'}</button>` : ''}`
      : `<span class="v4a-locktag">${icon('lock', 14)}还没开放</span>`;
    return `<div class="v4a-ri" data-r="${r.id}">
      <div class="v4a-ri-h"><b>${r.name}</b><small>${r.sub}</small></div>
      <div class="v4a-ri-st">
        <span>${icon('coin', 13)}油费 <b>${this._fmt(c.coins)}</b></span><span>${icon('stamina', 13)}体力 <b>${c.stamina}</b></span>
        <span>${icon('time', 13)}航程 <b>${c.fuelSec} 秒</b></span><span>${icon('dock', 13)}距离 <b>${r.nm} 海里</b></span>
        <span>${icon('trophy', 13)}收购加价 <b>${pay > 0 ? `+${pay}%` : '—'}</b></span>
      </div>
      <p class="v4a-ri-wx">${icon('cloudy', 14)}${r.flavor}${night ? `<br><span class="v4a-warn">${icon('night', 13)}${night}</span>` : ''}</p>
      <div class="v4a-ri-fish">${fish || '<small>经典远洋鱼种：鲭鱼、鬼头刀、金枪鱼、旗鱼……</small>'}</div>
      ${reqs ? `<ul class="v4a-req">${reqs}</ul>` : ''}
      ${rs && rs.runs ? `<p class="v4a-ri-log">跑过 ${rs.runs} 趟 · 钓到 ${rs.catches} 条${rs.bonus ? ` · 收购加价共 ${this._fmt(rs.bonus)} 金币` : ''}</p>` : ''}
      <div class="v4a-ri-act">${acts}</div>
    </div>`;
  },
  _wireChart() {
    const el = this.el;
    el.querySelectorAll('.v4a-node').forEach(g => {
      const go = () => { this.sel = g.dataset.r; AudioManager.sfxButton?.(); this.render(); };
      g.addEventListener('click', go);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    el.querySelectorAll('.v4a-pick').forEach(b => b.addEventListener('click', () => { if (Voyage.select(b.dataset.r)) { Game.notify(`航线改为：${Voyage.get(b.dataset.r).name}`, 'success'); this.render(); } }));
    el.querySelectorAll('.v4a-sail').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.r; if (!Voyage.select(id)) return;
      const inTroll = Game.scene === 'fishing' && Game.fishing && Game.fishing._trollMode && Game.fishing._trollMode();
      this.close();
      if (inTroll) Game.fishing._troll.startRun();
      else Game.goToZone('offshore');
    }));
  },
};
