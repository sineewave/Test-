'use strict';
// AquaWorld — 鱼缸场景：阶段 7 扩展（心情表现、金币掉落、入侵者、青苔与清洁、布置模式、访客剪影）
/* ==========================================================================
   TankScene mixin (Object.assign onto TankScene.prototype). tank.js calls:
     _p7Init / _p7Destroy                     constructor / destroy
     _p7SpeedMult(f), _p7Band(f,bnd,dt)       hungry fish swim slower and lower
     _p7Update(dt)                            end of update(): drops, invaders, debris, visitors, flips
     _p7DrawDecor(ctx,t)                      TankEnv.drawBack, between the mid-ground and the front tufts
     _p7DrawFish(ctx,f,dt,fs)                 per fish (desaturate unhappy fish, happy flips)
     _p7Water(ctx) / _p7Glass(ctx)            after pellets / after the env front layer
     _p7TapUsed()                             true when a pointer press was already used (coin, invader, tool)
   Tools (UIManager.tankTool): 'none' | 'clean' | 'decor'.
   ========================================================================== */
const P7_COIN_LIFE = 30;       // s before an uncollected drop fades away
const P7_INVADER_PATIENCE = 20; // s an invader stays before it scares the fish
const P7_INVADERS = {
  crab:      { name: '饿螃蟹', hp: 5, reward: [6, 10] },
  seagull:   { name: '海鸥',   hp: 4, reward: [5, 9] },
  jellyfish: { name: '水母',   hp: 6, reward: [7, 12] },
};

Object.assign(TankScene.prototype, {
  _p7Init() {
    this._p7 = { coins: [], fx: [], debris: [], visitors: [], invader: null, tool: 'none', drag: null, sel: null,
      algae: null, clean: null, trail: [], visitT: 2, consumed: 0, ghost: null, cleanT: 0, squeakT: 0 };
    const c = this.canvas;
    this._p7Down = e => this._p7PointerDown(e);
    this._p7Move = e => this._p7PointerMove(e);
    this._p7Up = e => this._p7PointerUp(e);
    c.addEventListener('pointerdown', this._p7Down);
    window.addEventListener('pointermove', this._p7Move);
    window.addEventListener('pointerup', this._p7Up);
    window.addEventListener('pointercancel', this._p7Up);
  },
  _p7Destroy() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this._p7Down);
    window.removeEventListener('pointermove', this._p7Move);
    window.removeEventListener('pointerup', this._p7Up);
    window.removeEventListener('pointercancel', this._p7Up);
  },
  _p7Live() { return !this._destroyed && typeof Game !== 'undefined' && Game.scene === 'tank' && Game.tank === this; },
  _p7Pt(e) { return Viewport.toLogical(this.canvas, e.clientX, e.clientY); },
  _p7TapUsed() { return this._p7.tool !== 'none' || performance.now() - this._p7.consumed < 450; },
  _p7Sand(x, f) { return this._theme() === 'png' ? this.H - TANK_SAND_H * (1 - f * 0.8) : this._ensureEnv().sandY(x, f); },
  _p7Snd(seq) { if (typeof AudioManager === 'undefined' || !AudioManager._tone) return; for (const s of seq) AudioManager._tone(...s); },

  /* ---------- needs → motion ---------- */
  _p7Hungry(f) { return Math.max(0, Math.min(1, ((f.hunger ?? 20) - 55) / 45)); },
  _p7SpeedMult(f) { return 1 - 0.45 * this._p7Hungry(f); },
  _p7Band(f, bnd, dt) {
    const hk = this._p7Hungry(f); if (hk <= 0 || f.fleeTimer || f._chasing) return;
    const low = bnd.minY + (bnd.maxY - bnd.minY) * (0.55 + 0.42 * hk);
    if (f.baseY < low) f.baseY += (low - f.baseY) * Math.min(1, dt * 0.35 * hk);
  },

  /* ---------- tool modes ---------- */
  p7SetTool(tool) {
    const P = this._p7, prev = P.tool;
    if (prev === 'clean' && tool !== 'clean') this._p7EndClean(false);
    P.tool = tool; P.drag = null; P.ghost = null;
    if (tool !== 'decor') P.sel = null;
    this.canvas.classList.toggle('p7-clean', tool === 'clean');
    this.canvas.classList.toggle('p7-decor', tool === 'decor');
  },

  /* ---------- pointer ---------- */
  _p7PointerDown(e) {
    if (!this._p7Live() || (e.button != null && e.button > 0)) return;
    const P = this._p7, { x, y } = this._p7Pt(e);
    if (P.tool === 'clean') { this._p7StartStroke(x, y); P.consumed = performance.now(); return; }
    if (P.tool === 'decor') {
      const hit = this._p7DecorHit(x, y);
      if (hit) { const b = this._p7DecorBase(hit); P.drag = { it: hit, ox: x - b.x, oy: y - b.y, sx: x, sy: y, moved: false }; P.sel = hit; }
      else P.sel = null;
      UIManager.p7DecorRefresh?.();
      return;
    }
    // invader first (it is the urgent thing), then drops
    const inv = P.invader;
    if (inv && (inv.phase === 'active' || inv.phase === 'enter') && Math.hypot(inv.x - x, inv.y - y) < inv.r + 26) { this._p7HitInvader(x, y); P.consumed = performance.now(); return; }
    for (let i = P.coins.length - 1; i >= 0; i--) {
      const c = P.coins[i];
      if (Math.hypot(c.x - x, c.y - y) < 30) { this._p7Collect(c); P.coins.splice(i, 1); P.consumed = performance.now(); return; }
    }
  },
  _p7PointerMove(e) {
    if (!this._p7Live()) return;
    const P = this._p7;
    if (P.tool === 'clean' && P.stroke) { const { x, y } = this._p7Pt(e); this._p7StrokeTo(x, y); return; }
    const d = P.drag; if (!d) return;
    const { x, y } = this._p7Pt(e);
    if (!d.moved && Math.hypot(x - d.sx, y - d.sy) < 6 && !d.isNew) return;
    d.moved = true;
    const r = this.canvas.getBoundingClientRect(), inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    d.inside = inside && !UIManager.p7OverTray?.(e.clientX, e.clientY);
    this._p7PlaceAt(d.it, x - (d.ox || 0), y - (d.oy || 0));
  },
  _p7PointerUp(e) {
    const P = this._p7; if (!P) return;
    if (P.stroke) { P.stroke = null; }
    const d = P.drag; if (!d) return;
    P.drag = null;
    const overTray = UIManager.p7OverTray?.(e.clientX, e.clientY);
    const t = Game.state?.tank; if (!t) return;
    if (d.isNew) {
      if (d.moved && d.inside && !overTray) { t.decor.push(d.it); P.sel = d.it; this._p7DecorChanged(true); }
    } else if (d.moved && (overTray || d.inside === false)) {
      t.decor = t.decor.filter(it => it !== d.it); P.sel = null; this._p7DecorChanged(false, '收起了 ' + (DECOR_DEFS[d.it.id]?.name || ''));
    } else if (d.moved) this._p7DecorChanged(false);
    UIManager.p7DecorRefresh?.();
  },

  /* ---------- decorations ---------- */
  _p7DecorS(it) { const env = this._ensureEnv(); return 1.3 * (env.S || 1) * (0.72 + 0.5 * (it.y ?? 0.5)) * (it.scale || 1) * Math.max(0.8, Math.min(1, this.W / 900)); },
  _p7DecorBase(it) { const x = it.x * this.W; return { x, y: this._p7Sand(x, 0.03 + 0.8 * (it.y ?? 0.5)) }; },
  _p7DecorList() {
    const list = (Game.state?.tank?.decor || []).slice(), d = this._p7.drag;
    if (d && d.isNew && d.moved && d.inside) list.push(d.it);
    return list.sort((a, b) => a.y - b.y);
  },
  _p7DrawDecor(ctx, t) {
    if (this._theme() === 'png') return;
    const P = this._p7, env = this._ensureEnv(), glow = env.light ? env.light.glow : 0;
    for (const it of this._p7DecorList()) {
      const b = this._p7DecorBase(it), s = this._p7DecorS(it);
      const lift = P.drag && P.drag.it === it && P.drag.moved;
      if (lift) { ctx.save(); ctx.globalAlpha = P.drag.inside === false ? 0.45 : 0.92; }
      Decor.draw(ctx, it, b.x, b.y - (lift ? 4 : 0), s, t, glow);
      if (lift) ctx.restore();
      if (P.tool === 'decor' && (P.sel === it || lift)) {
        const bx = Decor.box(it.id, s);
        ctx.save(); ctx.strokeStyle = 'rgba(168,224,227,0.85)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); ctx.lineDashOffset = -t * 20;
        ctx.beginPath(); ctx.roundRect(b.x + bx.x0 - 6, b.y + bx.y0 - 6, bx.x1 - bx.x0 + 12, bx.y1 - bx.y0 + 12, 10); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = 'rgba(168,224,227,0.25)';
        ctx.beginPath(); ctx.ellipse(b.x, b.y + 2, (bx.x1 - bx.x0) * 0.42, 5, 0, 0, Env.TAU); ctx.fill();
        ctx.restore();
      }
    }
  },
  _p7DecorHit(x, y) {
    const list = this._p7DecorList();
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i], b = this._p7DecorBase(it), bx = Decor.box(it.id, this._p7DecorS(it));
      if (x >= b.x + bx.x0 - 8 && x <= b.x + bx.x1 + 8 && y >= b.y + bx.y0 - 8 && y <= b.y + bx.y1 + 10) return it;
    }
    return null;
  },
  /** Snap an item's base to the sand: x free, depth from the pointer (above the sand → the back row). */
  _p7PlaceAt(it, x, y) {
    const W = this.W, H = this.H;
    const cx = Math.max(W * 0.03, Math.min(W * 0.97, x));
    const top = this._p7Sand(cx, 0), f = y <= top ? 0 : (y - top) / Math.max(1, H - top);
    it.x = cx / W;
    it.y = Math.max(0, Math.min(1, (f - 0.03) / 0.8));
  },
  /** Begin dragging a new item out of the tray (UI calls this on a vertical drag). */
  p7BeginNew(id, e) {
    const it = { id, x: 0.5, y: 0.4, flip: Math.random() < 0.3, scale: 1, ph: Math.random() };
    const { x, y } = this._p7Pt(e);
    this._p7.drag = { it, isNew: true, ox: 0, oy: -10, sx: x, sy: y, moved: true, inside: false };
    this._p7PlaceAt(it, x, y + 10);
  },
  /** Tap on a tray item: drop it somewhere free near the middle. */
  p7PlaceNew(id) {
    const t = Game.state?.tank; if (!t) return null;
    const xs = [0.5, 0.38, 0.62, 0.3, 0.7, 0.44, 0.56], used = t.decor.map(d => d.x);
    const x = xs.find(v => used.every(u => Math.abs(u - v) > 0.06)) ?? 0.2 + Math.random() * 0.6;
    const it = { id, x, y: 0.25 + Math.random() * 0.4, flip: Math.random() < 0.3, scale: 1, ph: Math.random() };
    t.decor.push(it); this._p7.sel = it;
    this._p7DecorChanged(true);
    return it;
  },
  _p7DecorChanged(placed, msg) {
    for (const it of Game.state.tank.decor) if (it.ph == null) Object.defineProperty(it, 'ph', { value: Math.random(), writable: true, enumerable: false });
    if (placed) this._p7Snd([[520, 'sine', 0.12, 0.005, 0.03, 0.12], [780, 'sine', 0.09, 0.005, 0.03, 0.16, null, 0.05]]);
    if (msg) Game.notify(msg, 'info');
    Game._requestAutosave?.();
    GameBus.emit('aqua:decor');
  },

  /* ---------- per-frame update ---------- */
  _p7Update(dt) {
    const P = this._p7, gs = this.gs, run = typeof Clock !== 'undefined' && Clock.isRunning();
    // happy flips
    for (const f of gs.tankFish) {
      if (f._p7roll > 0) { f._p7roll += dt / 1.1; if (f._p7roll >= 1) f._p7roll = 0; }
      else if ((f.mood ?? 65) > 75 && !f.fleeTimer && !f._chasing && Math.random() < dt / 28) {
        f._p7roll = 0.001;
        for (let i = 0; i < 4; i++) this.clickBubbles.push({ x: f.x + (Math.random() - 0.5) * 12, y: f.y - 6, r: 1 + Math.random() * 1.5, vy: 0.7 + Math.random() * 0.5, drift: (Math.random() - 0.5), alpha: 0.7, life: 1 });
      }
    }
    // coin / pearl drops from happy fish (modest; capped per day)
    if (run && P.tool !== 'clean') {
      const td = Aquarium.today(gs);
      for (const f of gs.tankFish) {
        const m = f.mood ?? 65;
        if (m < 65 || P.coins.length >= 6 || td.dropCoins >= AQ.DROP_CAP) continue;
        if (Math.random() < dt * (m - 60) / 40 / 75) {
          const pearl = Math.random() < 0.025;
          const v = pearl ? 0 : ({ common: 1, uncommon: 2, rare: 4, legendary: 8 }[f.def.rarity] || 1) + (Math.random() < 0.3 ? 1 : 0);
          P.coins.push({ x: f.x, y: f.y + 6, vy: 18, kind: pearl ? 'pearl' : 'coin', v, age: 0, rest: false, ph: Math.random() * 6, from: f.id }); // V5-O: from = the fish that dropped it
          td.drops++;
          this._v5oCredit?.(f, pearl ? 'pearl' : 'coin', pearl ? 1 : v); // V5-O: 「+N 来自 小橘」 over that fish (js/revival.js)
          this._p7Snd([[1320, 'sine', 0.05, 0.003, 0.01, 0.08]]);
        }
      }
    }
    for (let i = P.coins.length - 1; i >= 0; i--) {
      const c = P.coins[i]; c.age += dt;
      const rest = this._p7Sand(c.x, 0.34);
      if (!c.rest) { c.y += c.vy * dt; c.x += Math.sin(c.age * 2 + c.ph) * 0.3; if (c.y >= rest) { c.y = rest; c.rest = true; } }
      if (c.age > P7_COIN_LIFE) P.coins.splice(i, 1);
    }
    // fx particles
    for (const p of P.fx) { p.life -= dt; if (p.vx != null) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.vy * 0.94 + (p.g || 0) * dt; } else if (p.vy) p.y += p.vy * dt; }
    P.fx = P.fx.filter(p => p.life > 0);
    this._p7Debris(dt);
    this._p7Invader(dt, run);
    this._p7Visitors(dt);
    if (P.clean && P.clean.done) { P.clean.doneT -= dt; if (P.clean.doneT <= 0) { P.clean = null; UIManager.tankTool?.('none'); } }
  },

  /* ---------- drops ---------- */
  _p7Collect(c) {
    const gs = this.gs, td = Aquarium.today(gs);
    if (c.kind === 'pearl') { gs.pearls = (gs.pearls || 0) + 1; this._p7Label(c.x, c.y - 14, '+1 珍珠', '#ffd6f0'); }
    else { gs.coins += c.v; td.dropCoins += c.v; this._p7Label(c.x, c.y - 14, `+${c.v}`, '#ffd43b'); }
    this._p7Burst(c.x, c.y, c.kind === 'pearl' ? ['#fff', '#ffd6f0', '#c8f4ff'] : ['#ffe08a', '#ffd43b', '#fff4c8'], 10);
    P7_RING(this._p7.fx, c.x, c.y, c.kind === 'pearl' ? '#ffd6f0' : '#ffe08a');
    if (c.kind === 'pearl') this._p7Snd([[1568, 'sine', 0.14, 0.003, 0.05, 0.4], [2093, 'sine', 0.1, 0.003, 0.05, 0.5, null, 0.08], [2637, 'sine', 0.08, 0.003, 0.05, 0.6, null, 0.16]]);
    else this._p7Snd([[660, 'triangle', 0.12, 0.002, 0.01, 0.06], [1318.5, 'sine', 0.14, 0.003, 0.03, 0.22, null, 0.04], [1975, 'sine', 0.08, 0.003, 0.02, 0.2, null, 0.09]]);
    UIManager.updateHUD();
  },
  _p7Label(x, y, text, color) { this._p7.fx.push({ label: text, x, y, vy: -34, life: 1.3, max: 1.3, color }); },
  _p7Burst(x, y, cols, n) {
    for (let i = 0; i < n; i++) { const a = i / n * Env.TAU + Math.random() * 0.4, sp = 50 + Math.random() * 70; this._p7.fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: cols[i % cols.length], r: 1.2 + Math.random() * 1.8, life: 0.7, max: 0.7, spark: true }); }
  },

  /* ---------- debris (dirty water) ---------- */
  _p7Debris(dt) {
    const P = this._p7, dirt = 1 - (this.gs.tank?.clean ?? 100) / 100, W = this.W, H = this.H;
    const want = dirt > 0.15 ? Math.round((dirt - 0.15) * 46) : 0;
    if (P.debris.length < want && Math.random() < dt * 4) P.debris.push({ x: Math.random() * W, y: H * (0.1 + Math.random() * 0.7), vx: (Math.random() - 0.5) * 6, vy: 1 + Math.random() * 3, r: 0.8 + Math.random() * 1.8, rot: Math.random() * 6, a: 0, col: Math.random() < 0.5 ? [118, 104, 70] : [86, 110, 64] });
    for (const d of P.debris) {
      d.x += (d.vx + Math.sin(this.t * 0.4 + d.rot) * 3) * dt; d.y += d.vy * dt * 0.6; d.rot += dt * 0.3;
      d.a = Math.min(0.7, d.a + dt * 0.5);
      if (d.y > this._floorTop() || d.x < -5 || d.x > W + 5) { d.y = H * 0.08; d.x = Math.random() * W; }
    }
    if (P.debris.length > want) { P.debris[0].a -= dt; if (P.debris[0].a <= 0) P.debris.shift(); }
  },

  /* ---------- invaders ---------- */
  /** Start an invader now (also used by tests). kind: crab | seagull | jellyfish. */
  p7SpawnInvader(kind) {
    const P = this._p7; if (P.invader) return null;
    kind = kind || ['crab', 'seagull', 'jellyfish'][Math.floor(Math.random() * 3)];
    const W = this.W, H = this.H, side = Math.random() < 0.5 ? -1 : 1, def = P7_INVADERS[kind];
    const inv = { kind, def, hp: def.hp, side, phase: 'warn', t: 0, life: 0, flash: 0, kx: 0, ky: 0, r: 26, wob: Math.random() * 6 };
    if (kind === 'crab') { inv.wx = side < 0 ? W * 0.06 : W * 0.94; inv.wy = 18; inv.x = inv.wx; inv.y = -40; inv.r = 30; }
    else if (kind === 'seagull') { inv.wx = W * (0.3 + Math.random() * 0.4); inv.wy = 14; inv.x = inv.wx - side * W * 0.5; inv.y = -60; inv.r = 34; }
    else { inv.wx = side < 0 ? 16 : W - 16; inv.wy = H * (0.3 + Math.random() * 0.2); inv.x = side < 0 ? -50 : W + 50; inv.y = inv.wy; inv.r = 30; }
    P.invader = inv;
    const td = Aquarium.today(this.gs); td.invaderTried = true;
    this._p7Snd([[300, 'sawtooth', 0.05, 0.02, 0.1, 0.12], [360, 'sawtooth', 0.05, 0.02, 0.1, 0.12, null, 0.14], [300, 'sawtooth', 0.05, 0.02, 0.1, 0.12, null, 0.28]]);
    Game.notify(`有东西靠近鱼缸了！${{ crab: '玻璃边上爬来一只饿螃蟹…', seagull: '一只海鸥盯上了水面…', jellyfish: '一只水母漂了进来…' }[kind]}快点它把它赶走！`, 'warning');
    return inv;
  },
  _p7Invader(dt, run) {
    const P = this._p7, gs = this.gs;
    let inv = P.invader;
    if (!inv) {
      // at most one a day, at random while you watch the tank (08:00–20:00)
      const td = Aquarium.today(gs), m = Clock.state().minute;
      if (run && P.tool === 'none' && !td.invaderTried && gs.tankFish.length && m >= 480 && m < 1200 && Game.state?.story?.done !== false && Math.random() < dt / 160) this.p7SpawnInvader();
      return;
    }
    const W = this.W, H = this.H;
    inv.t += dt; inv.flash = Math.max(0, inv.flash - dt * 4);
    inv.kx *= Math.pow(0.02, dt); inv.ky *= Math.pow(0.02, dt);
    if (inv.phase === 'warn') { if (inv.t > 1.6) { inv.phase = 'enter'; inv.t = 0; } return; }
    const ease = (a, b, k) => a + (b - a) * Math.min(1, k);
    if (inv.phase === 'enter' || inv.phase === 'active') {
      inv.life += dt;
      if (inv.kind === 'crab') {
        const floor = this._p7Sand(inv.x, 0.25);
        if (inv.phase === 'enter') { inv.y += 70 * dt; if (inv.y >= floor) { inv.y = floor; inv.phase = 'active'; inv.tx = W * (0.3 + Math.random() * 0.4); } }
        else { inv.x = ease(inv.x, inv.tx, dt * 0.6); inv.y = this._p7Sand(inv.x, 0.25); if (Math.abs(inv.x - inv.tx) < 8) inv.tx = W * (0.15 + Math.random() * 0.7); }
      } else if (inv.kind === 'seagull') {
        inv.x += (inv.side) * 60 * dt; if (inv.x < W * 0.1 || inv.x > W * 0.9) inv.side *= -1;
        const dive = (Math.sin(inv.life * 1.6) + 1) / 2; inv.y = -30 + dive * Math.min(130, H * 0.18);
        if (inv.phase === 'enter' && inv.life > 0.8) inv.phase = 'active';
        if (dive > 0.92 && Math.random() < dt * 6) this.clickBubbles.push({ x: inv.x + (Math.random() - 0.5) * 30, y: 20, r: 1.5 + Math.random() * 2, vy: -0.2, drift: (Math.random() - 0.5) * 2, alpha: 0.9, life: 0.8 });
      } else {
        const tx = inv.phase === 'enter' ? (inv.side < 0 ? W * 0.22 : W * 0.78) : W * 0.5 + Math.sin(inv.life * 0.25) * W * 0.3;
        inv.x = ease(inv.x, tx, dt * 0.35); inv.y = inv.wy + Math.sin(inv.life * 0.8) * 30;
        if (inv.phase === 'enter' && Math.abs(inv.x - tx) < 30) inv.phase = 'active';
      }
      // fish keep away
      for (const f of gs.tankFish) {
        const dx = f.x - inv.x, dy = f.y - inv.y;
        if (Math.hypot(dx, dy) < 130 && !f.fleeTimer) { f.vx = (dx >= 0 ? 1 : -1) * f.def.speed * 2.4; f.fleeTimer = 0.9; this._setFacing(f, dx >= 0 ? 1 : -1); }
      }
      if (inv.life > P7_INVADER_PATIENCE) this._p7Scare(inv);
    } else {
      // leaving: off the nearest edge
      inv.t2 = (inv.t2 || 0) + dt;
      const sp = inv.phase === 'flee' ? 420 : 160;
      if (inv.kind === 'seagull') { inv.y -= sp * dt; inv.x += inv.side * sp * 0.5 * dt; }
      else if (inv.kind === 'crab') { inv.x += (inv.x < W / 2 ? -1 : 1) * sp * dt; }
      else { inv.x += (inv.x < W / 2 ? -1 : 1) * sp * 0.6 * dt; inv.y -= 30 * dt; }
      if (inv.t2 > 3) P.invader = null;
    }
  },
  _p7HitInvader(x, y) {
    const inv = this._p7.invader; if (!inv) return;
    inv.hp--; inv.flash = 1;
    const dx = inv.x - x, dy = inv.y - y, d = Math.hypot(dx, dy) || 1;
    inv.kx = dx / d * 26; inv.ky = dy / d * 18;
    if (inv.kind !== 'seagull') { inv.x += dx / d * 18; }
    this._p7Burst(x, y, ['#fff', '#c8f4ff', '#ffe08a'], 7);
    P7_RING(this._p7.fx, x, y, '#ffffff');
    this._p7Snd([[200 + (inv.def.hp - inv.hp) * 40, 'square', 0.08, 0.002, 0.02, 0.09], [120, 'sine', 0.16, 0.002, 0.03, 0.12]]);
    if (inv.hp > 0) { this._p7Label(inv.x, inv.y - inv.r - 6, ['砰！', '走开！', '嘿！', '去去去！'][inv.hp % 4], '#eaf6f7'); return; }
    inv.phase = 'flee'; inv.t2 = 0;
    const [a, b] = inv.def.reward, coins = a + Math.floor(Math.random() * (b - a + 1));
    this.gs.coins += coins;
    const td = Aquarium.today(this.gs); td.invader = 'driven'; td.invaderKind = inv.def.name;
    this._p7Label(inv.x, inv.y - inv.r - 10, `+${coins} 勇气！`, '#ffd43b');
    this._p7Snd([[523.25, 'triangle', 0.15, 0.01, 0.06, 0.2], [659.25, 'triangle', 0.15, 0.01, 0.06, 0.2, null, 0.08], [1046.5, 'triangle', 0.15, 0.01, 0.08, 0.3, null, 0.16]]);
    Game.notify(`赶走了${inv.def.name}！勇气可嘉，+${coins} 金币`, 'success');
    UIManager.updateHUD();
  },
  _p7Scare(inv) {
    inv.phase = 'leave'; inv.t2 = 0;
    Aquarium.scare(15, this.gs);
    const td = Aquarium.today(this.gs); td.invader = 'scared'; td.invaderKind = inv.def.name;
    for (const f of this.gs.tankFish) { const dir = Math.random() < 0.5 ? -1 : 1; f.vx = dir * f.def.speed * 3.2; f.fleeTimer = 2.2; this._setFacing(f, dir); }
    this._p7Snd([[392, 'sine', 0.1, 0.01, 0.1, 0.3], [330, 'sine', 0.1, 0.01, 0.1, 0.3, null, 0.15], [262, 'sine', 0.1, 0.01, 0.1, 0.4, null, 0.3]]);
    Game.notify(`${inv.def.name}把鱼吓坏了…鱼的心情变差了`, 'warning');
  },

  /* ---------- glass: algae + cleaning ---------- */
  _p7AlgaeSpots() {
    const W = this.W, H = this.H, key = `${Math.round(W)}|${Math.round(H)}`, A = this._p7.algae;
    if (A && A.key === key) return A;
    const rnd = Env.rng(4021), S = Env.clamp(Math.sqrt(W * H) / 1000, 0.55, 1.2), spots = [];
    for (let i = 0; i < 90; i++) {
      let x, y, edge;
      const r0 = rnd();
      if (r0 < 0.72) {
        const side = Math.floor(rnd() * 4), d = Math.pow(rnd(), 1.6) * 0.2;
        if (side === 0) { x = d * W; y = rnd() * H; } else if (side === 1) { x = W - d * W; y = rnd() * H; }
        else if (side === 2) { x = rnd() * W; y = H - d * H * 1.2; } else { x = rnd() * W; y = d * H * 0.8; }
        edge = 1 - d / 0.2;
      } else { x = rnd() * W; y = rnd() * H; edge = 0; }
      const r = (6 + rnd() * 20) * S * (0.7 + edge * 0.5);
      const blobs = Array.from({ length: 3 + Math.floor(rnd() * 4) }, () => ({ dx: (rnd() - 0.5) * r * 1.2, dy: (rnd() - 0.5) * r, r: r * (0.35 + rnd() * 0.5) }));
      spots.push({ x, y, r, blobs, t: Math.min(0.97, rnd() * (1.05 - edge * 0.5)), wiped: false, tone: rnd() });
    }
    // film cells for wipe progress (weighted by how close they are to the edges)
    const cells = [], NX = 10, NY = 6;
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const cx = (i + 0.5) / NX * W, cy = (j + 0.5) / NY * H;
      const e = Math.max(0, 1 - Math.min(cx, W - cx, cy, H - cy) / (Math.min(W, H) * 0.3));
      cells.push({ x: cx, y: cy, w: 0.2 + e, wiped: false, rx: W / NX / 2, ry: H / NY / 2 });
    }
    return (this._p7.algae = { key, spots, cells, S, layer: null, lkey: '' });
  },
  _p7AlgaeLayer() {
    const A = this._p7AlgaeSpots(), W = this.W, H = this.H, dirt = 1 - (this.gs.tank?.clean ?? 100) / 100;
    const lkey = `${Math.round(dirt * 50)}|${this.canvas.dpr || 1}|${W}|${H}`;
    if (A.layer && (A.lkey === lkey || this._p7.clean)) return A;
    A.lkey = lkey;
    if (!A.layer || A.layer.W !== W || A.layer.H !== H || A.layer.s !== (this.canvas.dpr || 1)) A.layer = Env.layer(W, H, this.canvas.dpr || 1);
    const g = A.layer.g;
    g.save(); g.setTransform(A.layer.s, 0, 0, A.layer.s, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    if (dirt > 0.02) {
      // green film creeping in from the edges + a faint overall murk
      const fa = Math.min(0.55, dirt * 0.62), m = Math.min(W, H) * 0.32;
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(78,112,52,${fa})`); gr.addColorStop(1, 'rgba(78,112,52,0)'); g.fillStyle = gr; g.fillRect(rx, ry, rw, rh); };
      edge(0, 0, m, 0, 0, 0, m, H); edge(W, 0, W - m, 0, W - m, 0, m, H);
      edge(0, H, 0, H - m, 0, H - m, W, m); edge(0, 0, 0, m * 0.7, 0, 0, W, m * 0.7);
      g.fillStyle = `rgba(88,104,60,${dirt * 0.14})`; g.fillRect(0, 0, W, H);
      for (const sp of A.spots) {
        const a = Math.max(0, Math.min(1, (dirt - sp.t * 0.9) * 4)) * 0.85;
        if (a <= 0.02 || sp.wiped) continue;
        const col = sp.tone < 0.5 ? [72, 116, 54] : [96, 128, 60];
        for (const b of sp.blobs) {
          const gr = g.createRadialGradient(sp.x + b.dx, sp.y + b.dy, 0, sp.x + b.dx, sp.y + b.dy, b.r);
          gr.addColorStop(0, Env.css(Env.mix(col, [40, 70, 34], 0.4), a)); gr.addColorStop(0.6, Env.css(col, a * 0.75)); gr.addColorStop(1, Env.css(col, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(sp.x + b.dx, sp.y + b.dy, b.r, 0, Env.TAU); g.fill();
        }
        g.fillStyle = `rgba(36,64,30,${a * 0.6})`;
        for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(sp.x + Math.sin(k * 2.3 + sp.tone * 9) * sp.r * 0.5, sp.y + Math.cos(k * 1.7 + sp.tone * 7) * sp.r * 0.4, 1 + sp.r * 0.06, 0, Env.TAU); g.fill(); }
      }
    }
    g.restore();
    return A;
  },
  _p7StartStroke(x, y) {
    const P = this._p7, gs = this.gs, t = gs.tank;
    if (!P.clean) {
      if (t.clean >= 99) { if (!P.cleanHint) { Game.notify('玻璃已经亮晶晶的啦', 'info'); P.cleanHint = true; } return; }
      if ((gs.stamina ?? 0) < AQ.CLEAN_COST) { Game.notify(`体力不够擦玻璃了…（需要 ${AQ.CLEAN_COST}）`, 'warning'); return; }
      gs.stamina -= AQ.CLEAN_COST; UIManager._updateStaminaBar?.(gs);
      if (AQ.CLEAN_COST) this._p7Label(x, y - 24, `−${AQ.CLEAN_COST} 体力`, '#a8e0e3'); // V7-A: free (no −0 label)
      const A = this._p7AlgaeLayer(), dirt = 1 - t.clean / 100;
      for (const sp of A.spots) sp.wiped = false;
      for (const c of A.cells) c.wiped = false;
      const vis = A.spots.filter(sp => dirt - sp.t * 0.9 > 0.02);
      const w0 = vis.reduce((s, sp) => s + sp.r, 0) + A.cells.reduce((s, c) => s + c.w * 18, 0);
      P.clean = { d0: 100 - t.clean, vis, w0, left: w0, done: false };
      GameBus.emit('aqua:clean-start');
    }
    if (P.clean.done) return;
    P.stroke = { x, y };
    this._p7WipeSeg(x, y, x, y);
  },
  _p7StrokeTo(x, y) {
    const s = this._p7.stroke; if (!s || !this._p7.clean || this._p7.clean.done) return;
    if (Math.hypot(x - s.x, y - s.y) < 3) return;
    this._p7WipeSeg(s.x, s.y, x, y); s.x = x; s.y = y;
  },
  _p7WipeSeg(x0, y0, x1, y1) {
    const P = this._p7, C = P.clean, A = this._p7AlgaeLayer(), R = Math.max(26, Math.min(this.W, this.H) * 0.05);
    // erase the glass layer under the sponge (soft stamps along the segment)
    const g = A.layer.g, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / (R * 0.3)));
    g.save(); g.setTransform(A.layer.s, 0, 0, A.layer.s, 0, 0); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      const gr = g.createRadialGradient(x, y, R * 0.45, x, y, R);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, Env.TAU); g.fill();
    }
    g.restore();
    // progress
    const near = (px, py, rr) => { const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy; const k = L ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / L)) : 0; return Math.hypot(px - (x0 + dx * k), py - (y0 + dy * k)) < rr; };
    for (const sp of C.vis) if (!sp.wiped && near(sp.x, sp.y, R + sp.r * 0.4)) { sp.wiped = true; C.left -= sp.r; }
    for (const c of A.cells) if (!c.wiped && near(c.x, c.y, R + Math.min(c.rx, c.ry) * 0.5)) { c.wiped = true; C.left -= c.w * 18; }
    const frac = Math.max(0, C.left / Math.max(1, C.w0));
    this.gs.tank.clean = Math.max(this.gs.tank.clean, 100 - C.d0 * frac);
    // shine trail + squeak
    P.trail.push({ x0, y0, x1, y1, life: 0.55 });
    if (Math.random() < 0.35) P.fx.push({ x: x1 + (Math.random() - 0.5) * R, y: y1 + (Math.random() - 0.5) * R, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 20, c: '#eaffff', r: 1 + Math.random() * 1.6, life: 0.6, max: 0.6, spark: true });
    const now = performance.now();
    if (len > 4 && now - P.squeakT > 110) { P.squeakT = now; this._p7Snd([[1700 + Math.random() * 700, 'sine', 0.025, 0.004, 0.02, 0.05]]); }
    if (frac < 0.07) this._p7EndClean(true);
  },
  _p7EndClean(done) {
    const P = this._p7, C = P.clean; if (!C) return;
    if (!done) { P.clean = null; Game._requestAutosave?.(); return; }
    if (C.done) return;
    C.done = true; C.doneT = 1.4;
    const t = this.gs.tank; t.clean = 100;
    const A = this._p7.algae; if (A && A.layer) { A.layer.g.save(); A.layer.g.setTransform(1, 0, 0, 1, 0, 0); A.layer.g.clearRect(0, 0, A.layer.c.width, A.layer.c.height); A.layer.g.restore(); }
    Aquarium.today(this.gs).cleaned = true;
    for (let i = 0; i < 26; i++) P.fx.push({ x: Math.random() * this.W, y: Math.random() * this.H * 0.85, vy: -10, c: '#ffffff', r: 1.5 + Math.random() * 2.5, life: 0.6 + Math.random() * 0.8, max: 1.4, star: true });
    this._p7Snd([[1046.5, 'sine', 0.12, 0.01, 0.05, 0.3], [1318.5, 'sine', 0.12, 0.01, 0.05, 0.3, null, 0.08], [1568, 'sine', 0.12, 0.01, 0.05, 0.3, null, 0.16], [2093, 'sine', 0.1, 0.01, 0.08, 0.5, null, 0.24]]);
    Game.notify('鱼缸焕然一新！鱼儿们的心情变好了', 'success');
    GameBus.emit('aqua:cleaned');
    Game._requestAutosave?.();
  },

  /* ---------- visitors walking past the glass (09:00–18:00) ---------- */
  _p7Visitors(dt) {
    const P = this._p7, V = P.visitors, W = this.W;
    const open = Aquarium.isOpen() && this.gs.tankFish.length > 0;
    for (const v of V) {
      v.walkT += dt;
      if (v.stopT > 0) { v.stopT -= dt; if (v.stopT <= 0) v.looked = true; if (Math.random() < dt * 0.6) v.heart = 1; }
      else { v.x += v.dir * v.sp * dt; if (!v.looked && Math.abs(v.x - v.stopAt) < 4) v.stopT = 2 + Math.random() * 3.5; }
      if (v.heart > 0) v.heart -= dt * 0.8;
    }
    P.visitors = V.filter(v => v.x > -120 && v.x < W + 120);
    if (!open) return;
    const perHour = Aquarium.visitorsPerDay(this.gs) / 9, want = Math.max(1, Math.min(5, 1 + Math.floor(perHour / 18)));
    P.visitT -= dt;
    if (P.visitT <= 0 && P.visitors.length < want) {
      P.visitT = 2.5 + Math.random() * 5;
      const dir = Math.random() < 0.5 ? 1 : -1, kinds = ['cat', 'otter', 'rabbit'], acc = ['none', 'hat', 'bow', 'balloon', 'scarf', 'kid', 'none'];
      const h = Env.clamp(this.H * 0.17, 74, 150) * (0.85 + Math.random() * 0.25);
      P.visitors.push({ kind: kinds[Math.floor(Math.random() * 3)], acc: acc[Math.floor(Math.random() * acc.length)], dir, x: dir > 0 ? -90 : W + 90,
        sp: 28 + Math.random() * 22, h, stopAt: W * (0.2 + Math.random() * 0.6), stopT: 0, looked: Math.random() < 0.3, walkT: Math.random() * 3, heart: 0, tone: Math.random() });
    }
  },
  _p7DrawVisitor(ctx, v) {
    const H = this.H, h = v.h, look = v.stopT > 0, bob = look ? 0 : Math.abs(Math.sin(v.walkT * 5.5)) * h * 0.025;
    const x = v.x, base = H + h * 0.42 - bob, hr = h * 0.2, hy = base - h * 0.78;
    const fill = `rgba(${6 + v.tone * 8 | 0},${16 + v.tone * 10 | 0},${26 + v.tone * 10 | 0},0.9)`, rim = 'rgba(150,215,222,0.28)';
    ctx.save();
    ctx.fillStyle = fill; ctx.strokeStyle = rim; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    const face = look ? 0 : v.dir; // 0 = facing the glass
    // body: soft shoulders
    ctx.beginPath();
    ctx.moveTo(x - h * 0.27, base + 4); ctx.quadraticCurveTo(x - h * 0.28, hy + hr * 1.3, x - h * 0.1, hy + hr * 1.05);
    ctx.lineTo(x + h * 0.1, hy + hr * 1.05); ctx.quadraticCurveTo(x + h * 0.28, hy + hr * 1.3, x + h * 0.27, base + 4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // a raised arm pointing at the fish while looking
    if (look) {
      const ax = x + (v.tone < 0.5 ? -1 : 1) * h * 0.2, k = Math.sin(v.walkT * 3) * 0.05;
      ctx.lineWidth = h * 0.075; ctx.lineCap = 'round'; ctx.strokeStyle = fill;
      ctx.beginPath(); ctx.moveTo(ax, hy + hr * 1.6); ctx.quadraticCurveTo(ax + (v.tone < 0.5 ? -1 : 1) * h * 0.08, hy + hr * 0.4, ax + (v.tone < 0.5 ? -1 : 1) * h * (0.05 + k), hy - hr * 0.3); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = rim;
    }
    // ears (behind the head)
    ctx.beginPath();
    if (v.kind === 'cat') {
      for (const s of [-1, 1]) { ctx.moveTo(x + s * hr * 0.85 + face * hr * 0.2, hy - hr * 0.25); ctx.lineTo(x + s * hr * 0.6 + face * hr * 0.25, hy - hr * 1.35); ctx.lineTo(x + s * hr * 0.12 + face * hr * 0.2, hy - hr * 0.8); }
    } else if (v.kind === 'rabbit') {
      for (const s of [-1, 1]) { const flop = s > 0 && v.tone > 0.5 ? 0.5 : 0; ctx.ellipse(x + s * hr * 0.42 + face * hr * 0.15 + flop * hr, hy - hr * 1.55 + flop * hr * 0.7, hr * 0.26, hr * 0.85, s * 0.18 + flop * 1.2, 0, Env.TAU); }
    } else {
      for (const s of [-1, 1]) { ctx.moveTo(x + s * hr * 0.95, hy - hr * 0.6); ctx.arc(x + s * hr * 0.82, hy - hr * 0.62, hr * 0.26, 0, Env.TAU); }
    }
    ctx.fill(); ctx.stroke();
    // head (+ a snout bump when walking in profile)
    ctx.beginPath();
    ctx.ellipse(x, hy, hr * (v.kind === 'otter' ? 1.12 : 1), hr * 0.95, 0, 0, Env.TAU);
    if (face) ctx.ellipse(x + face * hr * 0.88, hy + hr * 0.2, hr * 0.34, hr * 0.26, 0, 0, Env.TAU);
    ctx.fill(); ctx.stroke();
    // accessories
    if (v.acc === 'hat') { ctx.beginPath(); ctx.ellipse(x, hy - hr * 0.78, hr * 1.05, hr * 0.18, 0, 0, Env.TAU); ctx.rect(x - hr * 0.6, hy - hr * 1.4, hr * 1.2, hr * 0.62); ctx.fill(); }
    if (v.acc === 'bow') { ctx.fillStyle = 'rgba(255,138,107,0.55)'; ctx.beginPath(); ctx.ellipse(x + hr * 0.55, hy - hr * 0.85, hr * 0.28, hr * 0.17, 0.5, 0, Env.TAU); ctx.ellipse(x + hr * 0.95, hy - hr * 0.6, hr * 0.28, hr * 0.17, 0.5, 0, Env.TAU); ctx.fill(); ctx.fillStyle = fill; }
    if (v.acc === 'scarf') { ctx.fillStyle = 'rgba(95,179,196,0.5)'; ctx.beginPath(); ctx.roundRect(x - hr * 0.95, hy + hr * 0.85, hr * 1.9, hr * 0.38, hr * 0.18); ctx.fill(); ctx.fillStyle = fill; }
    if (v.acc === 'balloon') {
      const bx = x - v.dir * h * 0.3, by = hy - h * 0.55 + Math.sin(v.walkT * 1.3) * 4;
      ctx.strokeStyle = 'rgba(200,220,225,0.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - v.dir * h * 0.22, hy + hr * 1.6); ctx.quadraticCurveTo(bx + 6, by + h * 0.3, bx, by + hr * 0.9); ctx.stroke();
      ctx.fillStyle = 'rgba(255,184,107,0.6)'; ctx.beginPath(); ctx.ellipse(bx, by, hr * 0.7, hr * 0.85, 0, 0, Env.TAU); ctx.fill(); ctx.fillStyle = fill;
    }
    if (v.acc === 'kid') { // a little one on the shoulder
      const kx = x - h * 0.16, ky = hy - hr * 0.2, kr = hr * 0.55;
      ctx.beginPath(); ctx.arc(kx, ky - kr * 0.4, kr, 0, Env.TAU); ctx.moveTo(kx - kr * 0.7, ky - kr * 1.1); ctx.lineTo(kx - kr * 0.5, ky - kr * 1.9); ctx.lineTo(kx - kr * 0.05, ky - kr * 1.35);
      ctx.moveTo(kx + kr * 0.7, ky - kr * 1.1); ctx.lineTo(kx + kr * 0.5, ky - kr * 1.9); ctx.lineTo(kx + kr * 0.05, ky - kr * 1.35); ctx.fill(); ctx.stroke();
    }
    // eyes: two soft glints when looking at the tank
    if (look) {
      ctx.fillStyle = 'rgba(234,246,247,0.75)';
      ctx.beginPath(); ctx.arc(x - hr * 0.35, hy + hr * 0.05, Math.max(1.4, hr * 0.09), 0, Env.TAU); ctx.arc(x + hr * 0.35, hy + hr * 0.05, Math.max(1.4, hr * 0.09), 0, Env.TAU); ctx.fill();
    }
    if (v.heart > 0) {
      const k = 1 - v.heart, hx = x + hr * 0.6, hyy = hy - hr * 1.6 - k * 22;
      ctx.globalAlpha = Math.min(1, v.heart * 2); ctx.fillStyle = '#ff8aa8'; ctx.font = `${Math.round(hr * 0.9)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('♥', hx, hyy);
    }
    ctx.restore();
  },

  /* ---------- drawing ---------- */
  _p7DrawFish(ctx, f, dt, fs) {
    const roll = f._p7roll > 0 ? f._p7roll : 0, mood = f.mood ?? 65;
    const sad = mood < 40;
    if (fs === 1 && !roll && !sad) { drawFish(ctx, f, dt); return; }
    ctx.save();
    if (fs !== 1 || roll) {
      const e = roll ? roll * roll * (3 - 2 * roll) : 0;
      ctx.translate(f.x, f.y - Math.sin(Math.PI * roll) * 12);
      if (roll) ctx.rotate(-e * Env.TAU * (f.facing || 1));
      if (fs !== 1) ctx.scale(fs, fs);
      ctx.translate(-f.x, -f.y);
    }
    if (sad) this._p7DrawSad(ctx, f, dt, 1 - mood / 40); else drawFish(ctx, f, dt);
    ctx.restore();
  },
  /** Unhappy fish look washed out: drawn into a small offscreen, tinted toward grey-blue there
   *  (source-atop, so only the fish's own pixels), then blitted. ctx.filter is far too slow. */
  _p7DrawSad(ctx, f, dt, k) {
    const T = ctx.getTransform(), sc = Math.hypot(T.a, T.b) || 1;
    const R = Math.max(f.def.size.w, f.def.size.h) * 0.85 + 12, px = Math.ceil(R * 2 * sc);
    let oc = this._p7SadC;
    if (!oc) oc = this._p7SadC = document.createElement('canvas');
    if (oc.width < px || oc.height < px) { oc.width = Math.max(px, oc.width); oc.height = Math.max(px, oc.height); }
    const g = oc.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
    g.setTransform(sc, 0, 0, sc, R * sc - f.x * sc, R * sc - f.y * sc);
    drawFish(g, f, dt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(118,132,142,${(0.25 + 0.4 * k).toFixed(2)})`; g.fillRect(0, 0, px, px);
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(oc, 0, 0, px, px, f.x - R, f.y - R, R * 2, R * 2);
  },
  /** Things in the water, in front of the fish: drops, debris, the invader. */
  _p7Water(ctx) {
    const P = this._p7, t = this.t;
    if (P.debris.length) {
      ctx.save();
      for (const d of P.debris) { ctx.globalAlpha = d.a; ctx.fillStyle = Env.css(d.col); ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * 1.6, d.r, d.rot, 0, Env.TAU); ctx.fill(); }
      ctx.restore();
    }
    for (const c of P.coins) {
      const fade = c.age > P7_COIN_LIFE - 4 ? Math.max(0, (P7_COIN_LIFE - c.age) / 4) : 1, blink = c.age > P7_COIN_LIFE - 4 ? 0.6 + 0.4 * Math.sin(c.age * 12) : 1;
      ctx.save(); ctx.globalAlpha = fade * blink;
      if (c.kind === 'pearl') {
        drawGlow(ctx, c.x, c.y, 20, 'rgb(255,220,240)', 0.6);
        const g = ctx.createRadialGradient(c.x - 2, c.y - 2.5, 0.5, c.x, c.y, 7);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#f6e6f0'); g.addColorStop(1, '#c9b0d0');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, 8, 0, Env.TAU); ctx.fill();
      } else {
        const R = 11, spin = Math.cos(c.age * (c.rest ? 1.2 : 5) + c.ph), w = R * Math.max(0.18, Math.abs(spin));
        drawGlow(ctx, c.x, c.y, 22, 'rgb(255,210,90)', 0.45 + 0.15 * Math.sin(t * 4 + c.ph));
        ctx.fillStyle = '#b8822a'; ctx.beginPath(); ctx.ellipse(c.x, c.y + 1, w, R, 0, 0, Env.TAU); ctx.fill();
        const g = ctx.createLinearGradient(c.x - w, c.y - R, c.x + w, c.y + R);
        g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#ffcf5a'); g.addColorStop(1, '#e0a030');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(c.x, c.y, w, R, 0, 0, Env.TAU); ctx.fill();
        if (w > 4) { ctx.strokeStyle = 'rgba(150,96,24,0.8)'; ctx.lineWidth = 1.6; ctx.strokeRect(c.x - w * 0.28, c.y - 3.3, w * 0.56, 6.6); }
      }
      ctx.restore();
    }
    const inv = P.invader;
    if (inv) {
      if (inv.phase === 'warn') {
        const k = inv.t / 1.6;
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const kk = (k * 1.6 + i / 3) % 1;
          ctx.globalAlpha = (1 - kk) * 0.8; ctx.strokeStyle = '#ffb86b'; ctx.lineWidth = 2.5 * (1 - kk) + 0.5;
          ctx.beginPath(); ctx.ellipse(inv.wx, inv.wy, 10 + kk * 60, (10 + kk * 60) * (inv.kind === 'jellyfish' ? 1 : 0.35), 0, 0, Env.TAU); ctx.stroke();
        }
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(inv.t * 14); ctx.fillStyle = '#ffb86b'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('!', inv.wx, inv.wy + (inv.kind === 'jellyfish' ? 0 : 26));
        ctx.restore();
      } else this._p7DrawInvader(ctx, inv);
    }
  },
  _p7DrawInvader(ctx, inv) {
    const t = this.t, x = inv.x + inv.kx, y = inv.y + inv.ky, S = Math.max(0.75, Math.min(1.2, this.W / 1000));
    ctx.save(); ctx.translate(x, y); ctx.scale(S, S);
    if (inv.kind === 'crab') {
      const walk = inv.phase === 'active' ? Math.sin(t * 14) : 0, climbing = inv.phase === 'enter';
      if (climbing) ctx.rotate(inv.side < 0 ? 0.3 : -0.3);
      ctx.strokeStyle = 'rgb(170,70,52)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const lx = s * (8 + i * 6), ph = walk * (i % 2 ? 1 : -1) * 3;
        ctx.beginPath(); ctx.moveTo(lx, 2); ctx.lineTo(lx + s * 9, 8 + ph); ctx.lineTo(lx + s * 13, 16 + ph); ctx.stroke();
      }
      const claw = Math.sin(t * 6) * 0.25;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 18, -4); ctx.quadraticCurveTo(s * 28, -10, s * 30, -20); ctx.stroke();
        ctx.fillStyle = 'rgb(214,96,70)';
        ctx.save(); ctx.translate(s * 31, -24); ctx.rotate(s * (0.3 + claw));
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, 0, 0, Env.TAU); ctx.fill();
        ctx.fillStyle = 'rgb(240,150,120)'; ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(s * 2, -11); ctx.lineTo(4, -4); ctx.fill();
        ctx.restore();
      }
      const g = ctx.createLinearGradient(0, -16, 0, 10); g.addColorStop(0, 'rgb(232,112,78)'); g.addColorStop(1, 'rgb(160,58,44)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -2, 22, 14, 0, 0, Env.TAU); ctx.fill();
      ctx.strokeStyle = 'rgb(150,60,46)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, -15); ctx.lineTo(-7, -22); ctx.moveTo(6, -15); ctx.lineTo(7, -22); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-7, -24, 3, 0, Env.TAU); ctx.arc(7, -24, 3, 0, Env.TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-6, -25, 1, 0, Env.TAU); ctx.arc(8, -25, 1, 0, Env.TAU); ctx.fill();
    } else if (inv.kind === 'seagull') {
      const flap = Math.sin(t * 9), dive = inv.y > 10;
      ctx.rotate(dive ? 0.5 * inv.side : 0.08 * inv.side);
      if (inv.side < 0) ctx.scale(-1, 1);
      ctx.fillStyle = 'rgb(150,160,170)';
      ctx.beginPath(); ctx.moveTo(-4, -4); ctx.quadraticCurveTo(-14, -26 - flap * 14, -34, -18 - flap * 18); ctx.quadraticCurveTo(-16, -8, -2, 2); ctx.fill();
      ctx.fillStyle = 'rgb(240,244,246)'; ctx.beginPath(); ctx.ellipse(0, 0, 24, 11, 0, 0, Env.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(20, -8, 9, 0, Env.TAU); ctx.fill();
      ctx.fillStyle = 'rgb(240,170,60)'; ctx.beginPath(); ctx.moveTo(27, -9); ctx.lineTo(40, -6); ctx.lineTo(27, -4); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(22, -10, 1.8, 0, Env.TAU); ctx.fill();
      ctx.fillStyle = 'rgb(120,130,140)'; ctx.beginPath(); ctx.moveTo(-22, -2); ctx.lineTo(-32, -6); ctx.lineTo(-30, 4); ctx.fill();
      ctx.fillStyle = 'rgb(176,186,196)'; ctx.beginPath(); ctx.moveTo(4, -2); ctx.quadraticCurveTo(-4, -20 + flap * 16, -26, -14 + flap * 20); ctx.quadraticCurveTo(-10, 0, 4, 4); ctx.fill();
    } else {
      const pulse = Math.sin(t * 2.4), bw = 24 + pulse * 3, bh = 20 - pulse * 3;
      drawGlow(ctx, 0, 0, 46, 'rgb(210,150,255)', 0.35);
      ctx.strokeStyle = 'rgba(220,180,255,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const tx = (i - 3) * 6; ctx.beginPath(); ctx.moveTo(tx, 4); ctx.bezierCurveTo(tx + Math.sin(t * 2 + i) * 6, 22, tx - Math.sin(t * 2.3 + i) * 8, 40, tx + Math.sin(t * 1.7 + i) * 5, 56 + (i % 3) * 8); ctx.stroke(); }
      const g = ctx.createRadialGradient(0, -6, 2, 0, -2, bw);
      g.addColorStop(0, 'rgba(250,220,255,0.9)'); g.addColorStop(0.7, 'rgba(200,140,240,0.6)'); g.addColorStop(1, 'rgba(160,100,220,0.35)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-bw, 4); ctx.quadraticCurveTo(-bw, -bh * 1.4, 0, -bh * 1.3); ctx.quadraticCurveTo(bw, -bh * 1.4, bw, 4);
      for (let i = 0; i <= 6; i++) ctx.lineTo(bw - i * bw / 3, 4 + (i % 2 ? 4 : 0));
      ctx.fill();
      ctx.fillStyle = '#2a1840'; ctx.beginPath(); ctx.arc(-6, -6, 2, 0, Env.TAU); ctx.arc(6, -6, 2, 0, Env.TAU); ctx.fill();
    }
    if (inv.flash > 0) { ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, -6, 46, 'rgb(255,255,255)', inv.flash * 0.9); }
    ctx.restore();
    // patience ring (time left before it scares the fish) + hit pips
    if (inv.phase === 'active' || inv.phase === 'enter') {
      const k = Math.min(1, inv.life / P7_INVADER_PATIENCE), ry = Math.max(24, y - inv.r * S - 18);
      ctx.save();
      ctx.fillStyle = 'rgba(7,22,36,0.7)'; ctx.beginPath(); ctx.roundRect(x - 26, ry - 7, 52, 14, 7); ctx.fill();
      ctx.fillStyle = k > 0.7 ? '#ff8a6b' : '#ffb86b'; ctx.beginPath(); ctx.roundRect(x - 23, ry - 3, 46 * (1 - k), 6, 3); ctx.fill();
      for (let i = 0; i < inv.def.hp; i++) { ctx.fillStyle = i < inv.hp ? '#eaf6f7' : 'rgba(234,246,247,0.2)'; ctx.beginPath(); ctx.arc(x - (inv.def.hp - 1) * 4 + i * 8, ry - 13, 2.4, 0, Env.TAU); ctx.fill(); }
      ctx.restore();
    }
  },
  /** On the glass and outside it: algae, the cleaning trail, visitors, labels. */
  _p7Glass(ctx) {
    const P = this._p7, W = this.W, H = this.H, dirt = 1 - (this.gs.tank?.clean ?? 100) / 100;
    if (dirt > 0.02 || P.clean) { const A = this._p7AlgaeLayer(); if (A.layer) Env.blit(ctx, A.layer); }
    if (P.trail.length) {
      ctx.save(); ctx.lineCap = 'round';
      for (const s of P.trail) {
        s.life -= 1 / 60;
        ctx.globalAlpha = Math.max(0, s.life) * 0.5; ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(s.x0, s.y0 - 8); ctx.lineTo(s.x1, s.y1 - 8); ctx.stroke();
        ctx.globalAlpha = Math.max(0, s.life) * 0.25; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(s.x0, s.y0 + 6); ctx.lineTo(s.x1, s.y1 + 6); ctx.stroke();
      }
      ctx.restore();
      P.trail = P.trail.filter(s => s.life > 0);
    }
    if (P.tool === 'clean' && P.stroke) { // the sponge
      const { x, y } = P.stroke;
      ctx.save(); ctx.fillStyle = 'rgba(255,214,120,0.9)'; ctx.strokeStyle = 'rgba(160,110,40,0.9)'; ctx.lineWidth = 1.5;
      ctx.translate(x, y); ctx.rotate(-0.25); ctx.beginPath(); ctx.roundRect(-18, -11, 36, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(95,179,120,0.9)'; ctx.beginPath(); ctx.roundRect(-18, 5, 36, 6, [0, 0, 6, 6]); ctx.fill();
      ctx.restore();
    }
    for (const v of P.visitors) this._p7DrawVisitor(ctx, v);
    // fx: labels, sparks, rings, stars
    for (const p of P.fx) {
      const k = Math.max(0, p.life / (p.max || 1));
      ctx.save();
      if (p.label) { ctx.globalAlpha = Math.min(1, k * 2.5); ctx.font = 'bold 15px "PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,22,36,0.75)'; ctx.strokeText(p.label, p.x, p.y); ctx.fillStyle = p.color; ctx.fillText(p.label, p.x, p.y); }
      else if (p.ring) { ctx.globalAlpha = k * 0.9; ctx.strokeStyle = p.c; ctx.lineWidth = 2 * k + 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, 6 + (1 - k) * 26, 0, Env.TAU); ctx.stroke(); }
      else if (p.star) { const r = p.r * (0.5 + Math.sin(Math.PI * k)); ctx.globalAlpha = Math.sin(Math.PI * k); ctx.fillStyle = p.c; ctx.beginPath(); ctx.moveTo(p.x, p.y - r * 2.4); ctx.lineTo(p.x + r * 0.5, p.y - r * 0.5); ctx.lineTo(p.x + r * 2.4, p.y); ctx.lineTo(p.x + r * 0.5, p.y + r * 0.5); ctx.lineTo(p.x, p.y + r * 2.4); ctx.lineTo(p.x - r * 0.5, p.y + r * 0.5); ctx.lineTo(p.x - r * 2.4, p.y); ctx.lineTo(p.x - r * 0.5, p.y - r * 0.5); ctx.fill(); }
      else { ctx.globalAlpha = k; drawGlow(ctx, p.x, p.y, p.r * 4, p.c, 0.5); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * k + 0.3, 0, Env.TAU); ctx.fill(); }
      ctx.restore();
    }
  },
});

/** Expanding ring effect (pop). */
function P7_RING(fx, x, y, c) { fx.push({ ring: true, x, y, c, life: 0.45, max: 0.45 }); }
