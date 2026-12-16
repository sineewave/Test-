'use strict';
// AquaWorld — V5-H 猫邻港湾：港湾场景（画布 + 镜头 + 邻居小人 + 天气季节时段）与界面（名片、送礼、集市、下厨、日志）
/* ==========================================================================
   HARBOR SCENE  (#scene-harbor: its own canvas and RAF loop while Game.scene === 'harbor')
   World: 1200 × 700 units. The camera fits the world's height on phones (drag to pan sideways; the
   neighbor chips jump to a cat) and the width on wide screens (the sky is cropped from the top).
   Static art (sky, hills, houses, quay, pier, lighthouse) is baked per (time of day, season, weather,
   market, size) into one cached layer; the moving parts (water glints, boats, smoke, gulls, lanterns,
   the lighthouse beam, rain / snow / petals / leaves, the five neighbors and their speech bubbles) are
   drawn per frame — the dynamic actors on an overlay that gets the same night / weather tint.
   Neighbors follow Harbor.where() (their routine), walk between spots along the quay and the pier,
   visit each other now and then and chat in little bubbles (HARBOR_CHATTER).
   ========================================================================== */
const HB_W = 1200, HB_H = 700, HB_HORIZON = 262, HB_DEEP = 880; // HB_DEEP: the sea continues below the world so the camera can lift it above the phone card

const HarborScene = {
  active: false, el: null, cv: null, ctx: null, raf: null, t: 0, last: 0,
  cam: { x: 0, s: 1, y: 0, vx: 0 }, _camX: null,
  cache: { key: '', cv: null }, dyn: null,
  actors: {}, gulls: [], parts: [], clouds: [],
  _visitT: 8, _mutterT: 6, _flash: 0,

  /* ---------- lifecycle ---------- */
  _build() {
    const el = document.getElementById('scene-harbor'); if (!el) return false;
    if (this.el === el && this.cv) return true;
    this.el = el;
    el.innerHTML = `<canvas class="hb-cv" aria-label="猫邻港湾"></canvas>
      <div class="hb-head">
        <button class="btn btn-sm hb-back" aria-label="返回小镇">${icon('back', 18)}<span>返回</span></button>
        <div class="hb-title">${icon('anchor', 18)}<b>猫邻港湾</b><small class="hb-sub"></small></div>
        <button class="btn btn-sm hb-btn" data-a="market" aria-label="港湾集市">${icon('shop', 18)}<span>集市</span></button>
        <button class="btn btn-sm hb-btn" data-a="board" aria-label="委托板">${icon('board', 18)}<span>委托</span></button>
        <button class="btn btn-sm hb-btn" data-a="journal" aria-label="港湾日志">${icon('quest', 18)}<span>日志</span></button>
      </div>
      <div class="hb-chips" role="toolbar" aria-label="猫邻居"></div>
      <div class="hb-card hidden" role="dialog" aria-label="猫邻居"></div>`;
    this.cv = el.querySelector('.hb-cv'); this.ctx = this.cv.getContext('2d');
    el.querySelector('.hb-back').onclick = () => Game.switchScene('city');
    el.querySelectorAll('.hb-btn').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'board') { if (typeof DailiesUI !== 'undefined') DailiesUI.open(); }
      else if (a === 'journal') HarborUI.journal();
      else if (a === 'market') HarborUI.market();
    });
    this._bindInput();
    return true;
  },
  enter() {
    if (!this._build()) return;
    this.active = true;
    HarborUI.close(true);
    this._resize(true);
    this._placeActors(true);
    this._meInit(); // V5-Q: 团子 walks the harbor too
    this._chips();
    this._head();
    if (!this.gulls.length) this._seed();
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    const frame = () => {
      if (!this.active) return;
      this.raf = requestAnimationFrame(frame);
      const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      try { this.frame(dt); } catch (e) { console.warn('harbor frame', e); }
    };
    this.raf = requestAnimationFrame(frame);
    if (!this._resizeHooked) { this._resizeHooked = true; window.addEventListener('resize', () => { if (this.active) this._resize(); }); }
    clearInterval(this._uiT); this._uiT = setInterval(() => { if (this.active) { this._chips(); this._head(); HarborUI.tick(); } }, 1000);
    // first visit: a little welcome from 浪伯
    const h = Harbor.ensure();
    // the story beat: 小帆 runs up the first time you walk into the harbor
    if (!h.intro) { setTimeout(() => { if (this.active && !h.intro && !StoryTalk.open()) Harbor.playIntro(); }, 700); return; }
    if (!h.seen.firstVisit) { h.seen.firstVisit = 1; setTimeout(() => { if (this.active) { const id = HARBOR_IDS.find(i => Harbor.present(i)) || 'hb_lang'; this.say(id, Harbor._fmt('欢迎来到猫邻港湾，{name}！'), 4); } }, 900); }
  },
  leave() {
    if (!this.active) return;
    this.active = false; cancelAnimationFrame(this.raf); this.raf = null; clearInterval(this._uiT);
    HarborUI.close(true);
  },

  /* ---------- layout / camera ---------- */
  _resize(first) {
    const r = this.el.getBoundingClientRect(); if (!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = r.width; this.H = r.height; this.dpr = dpr;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    // portrait phones crop the empty top of the sky (the neighbors read bigger); wide screens crop by width
    const visH = r.width / r.height < 0.9 ? 590 : HB_H;
    const s = Math.max(r.height / visH, r.width / HB_W);
    this.cam.s = s; this.cam.y0 = Math.max(0, HB_H - r.height / s); this.cam.y = this.cam.y0 + (this._lift || 0);
    this.viewW = r.width / s;
    const maxX = Math.max(0, HB_W - this.viewW);
    if (this._camX == null || first) this._camX = this._camX ?? Math.max(0, Math.min(maxX, 362 - this.viewW / 2));
    this.cam.x = Math.max(0, Math.min(maxX, this._camX));
    if (!this.dyn) this.dyn = document.createElement('canvas');
    this.dyn.width = this.cv.width; this.dyn.height = this.cv.height;
    this.cache.key = '';
  },
  maxX() { return Math.max(0, HB_W - this.viewW); },
  /** Pan the camera so world x is centred (phones). */
  focusX(x, instant) { const tx = Math.max(0, Math.min(this.maxX(), x - this.viewW / 2)); if (instant) { this.cam.x = this._camX = tx; } else this._panTo = tx; },
  toScreen(x, y) { return { x: (x - this.cam.x) * this.cam.s, y: (y - this.cam.y) * this.cam.s }; },
  toWorld(px, py) { return { x: px / this.cam.s + this.cam.x, y: py / this.cam.s + this.cam.y }; },

  /* ---------- input ---------- */
  _bindInput() {
    const c = this.cv; let down = null;
    const pt = e => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('pointerdown', e => { const p = pt(e); down = { x: p.x, y: p.y, cx: this.cam.x, moved: false, t: performance.now(), lx: p.x, lt: performance.now() }; this.cam.vx = 0; this._panTo = null; try { c.setPointerCapture(e.pointerId); } catch (err) { /* */ } });
    c.addEventListener('pointermove', e => {
      if (!down) return; const p = pt(e);
      if (Math.abs(p.x - down.x) > 7 || Math.abs(p.y - down.y) > 7) down.moved = true;
      if (down.moved && this.maxX() > 0) {
        const now = performance.now();
        this.cam.x = Math.max(0, Math.min(this.maxX(), down.cx - (p.x - down.x) / this.cam.s)); this._camX = this.cam.x;
        this.cam.vx = -(p.x - down.lx) / this.cam.s / Math.max(0.008, (now - down.lt) / 1000); down.lx = p.x; down.lt = now;
      }
    });
    const up = e => { if (!down) return; const p = pt(e), d = down; down = null; if (!d.moved) this._tap(p.x, p.y); else if (performance.now() - d.lt > 80) this.cam.vx = 0; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', () => { down = null; });
    c.addEventListener('wheel', e => { if (this.maxX() <= 0) return; this.cam.x = Math.max(0, Math.min(this.maxX(), this.cam.x + (e.deltaX || e.deltaY) / this.cam.s)); this._camX = this.cam.x; e.preventDefault(); }, { passive: false });
  },
  /** What is under a screen point: a neighbor, a house, the garden or a stall. */
  hit(px, py) {
    const w = this.toWorld(px, py), pad = Math.max(0, 22 / this.cam.s - 26);
    let best = null, bd = 1e9;
    for (const id of HARBOR_IDS) {
      const a = this.actors[id]; if (!a || !a.vis) continue;
      const k = a.k || 1, x0 = a.x - 28 * k - pad, x1 = a.x + 28 * k + pad, y0 = a.y + a.bob - 84 * k - pad, y1 = a.y + a.bob + 6 + pad;
      if (w.x >= x0 && w.x <= x1 && w.y >= y0 && w.y <= y1) { const d = Math.abs(w.x - a.x) + Math.abs(w.y - (a.y - 35 * k)) * 0.5; if (d < bd) { bd = d; best = { kind: 'cat', id }; } }
    }
    if (best) return best;
    if (Harbor.marketOpen()) for (const id of HARBOR_IDS) { const s = HARBOR_SPOTS['stall_' + id]; if (Math.abs(w.x - s.x - 8) < 44 && w.y > s.y - 70 && w.y < s.y + 8) return { kind: 'stall', id }; }
    const G = HARBOR_SPOTS.garden; if (Math.abs(w.x - G.x) < 34 && w.y > G.y - 46 && w.y < G.y + 10) return { kind: 'garden' };
    const houses = [['hb_lang', 46, 314, 192, 466], ['hb_su', 214, 300, 370, 468], ['hb_yan', 410, 244, 530, 466], ['hb_ye', 990, 150, 1160, 458], ['hb_fan', 776, 470, 916, 628]];
    for (const [id, x0, y0, x1, y1] of houses) if (w.x >= x0 && w.x <= x1 && w.y >= y0 && w.y <= y1) return { kind: 'house', id };
    return null;
  },
  _tap(px, py) {
    const h = this.hit(px, py); if (!h) { HarborUI.close(); return; }
    AudioManager.sfxButton?.();
    if (h.kind === 'cat' || h.kind === 'house') HarborUI.open(h.id);
    else if (h.kind === 'stall') HarborUI.market(h.id);
    else if (h.kind === 'garden') HarborUI.garden();
  },

  /* ---------- actors ---------- */
  _spotPos(spot) { const s = HARBOR_SPOTS[spot]; return s ? { x: s.x, y: s.y } : { x: 362, y: 512 }; },
  _zone(p) { if (p.y >= 575 && Math.abs(p.x - 846) < 80) return 'boat'; if (p.x >= 972) return 'light'; if (p.x >= 628 && p.y >= 545) return 'pier'; return 'quay'; },
  /** Waypoints from p to the pier line (y 556). */
  _toPier(p) {
    const z = this._zone(p);
    if (z === 'quay') return [{ x: 612, y: 532 }, { x: 650, y: 556 }];
    if (z === 'pier') return [];
    if (z === 'boat') return [{ x: p.x, y: 556 }];
    if (p.y < 480) return [{ x: 1002, y: 520 }, { x: 968, y: 556 }];
    return [{ x: 968, y: 556 }];
  },
  route(a, b) {
    const za = this._zone(a), zb = this._zone(b);
    if (za === zb && za !== 'boat') return [b];
    return [...this._toPier(a), ...this._toPier(b).reverse(), b];
  },
  _placeActors(snap) {
    for (const id of HARBOR_IDS) {
      const w = Harbor.where(id), a = this.actors[id] || (this.actors[id] = { id, x: 0, y: 0, path: [], facing: 1, phase: Math.random() * 10, bob: 0, k: 1, vis: false });
      a.where = w;
      a.vis = !!(w && !w.asleep && !w.away);
      if (!a.vis) { a.path = []; a.spot = w && w.spot; continue; }
      const off = this._offset(id, w.spot), tgt = this._spotPos(w.spot); tgt.x += off;
      if (snap || a.spot == null) { a.x = tgt.x; a.y = tgt.y; a.path = []; a.visit = null; }
      else if (a.spot !== w.spot && !a.visit) a.path = this.route({ x: a.x, y: a.y }, tgt);
      a.spot = w.spot; a.home = tgt;
    }
  },
  /** Neighbors sharing a spot stand a little apart. */
  _offset(id, spot) { const same = HARBOR_IDS.filter(i => { const w = Harbor.where(i); return w && !w.asleep && !w.away && w.spot === spot; }); const i = same.indexOf(id); return same.length > 1 ? (i - (same.length - 1) / 2) * 40 : 0; },
  say(id, text, sec = 3.2) { const a = this.actors[id]; if (!a) return; a.bubble = { text, until: this.t + sec, t0: this.t }; },
  _seed() {
    this.gulls = [0, 1, 2, 3].map(i => ({ x: Math.random() * HB_W, y: 90 + i * 34 + Math.random() * 30, v: (14 + Math.random() * 12) * (i % 2 ? -1 : 1), ph: Math.random() * 6, a: 0.7 + Math.random() * 0.3 }));
    this.clouds = [0, 1, 2, 3, 4].map(i => ({ x: Math.random() * HB_W, y: 40 + Math.random() * 150, s: 0.7 + Math.random() * 0.8, v: 3 + Math.random() * 5 }));
  },
  _updateActors(dt) {
    // re-read the routine every frame (cheap) — walks start when the clock moves past a routine hour
    for (const id of HARBOR_IDS) {
      const a = this.actors[id], w = Harbor.where(id);
      if (!a) continue;
      const was = a.vis;
      a.where = w; a.vis = !!(w && !w.asleep && !w.away);
      if (!a.vis) { a.visit = null; continue; }
      if (!was) { const tg = this._spotPos(w.spot); tg.x += this._offset(id, w.spot); const door = this._spotPos(HARBOR_CATS[id].home); a.x = door.x; a.y = door.y; a.spot = w.spot; a.home = tg; a.path = this.route(door, tg); }
      if (a.spot !== w.spot && !a.visit) { const tg = this._spotPos(w.spot); tg.x += this._offset(id, w.spot); a.path = this.route({ x: a.x, y: a.y }, tg); a.spot = w.spot; a.home = tg; }
      // visits: chat on arrival, then walk home
      if (a.visit && !a.path.length && a.visit.lines) {
        const B = this.actors[a.visit.to]; if (B) { a.facing = B.x > a.x ? 1 : -1; if (!B.path.length) B.facing = a.x > B.x ? 1 : -1; }
        a.chat = a.visit.lines.map((l, i) => ({ ...l, at: this.t + 0.3 + i * 3.1 })); a.visit.until = this.t + a.visit.dur; a.visit.lines = null;
      }
      if (a.visit && this.t > a.visit.until && !a.path.length) { a.visit = null; a.path = this.route({ x: a.x, y: a.y }, a.home); }
      // walk along the path
      if (a.path.length) {
        const p = a.path[0], dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), sp = (HARBOR_CATS[id] && id === 'hb_fan' ? 78 : id === 'hb_lang' ? 48 : 58) * dt;
        if (Math.abs(dx) > 0.5) a.facing = dx > 0 ? 1 : -1;
        if (d <= sp) { a.x = p.x; a.y = p.y; a.path.shift(); } else { a.x += dx / d * sp; a.y += dy / d * sp; }
        a.walking = true;
      } else a.walking = false;
      // 小帆 plays: little runs around the plaza
      if (!a.path.length && !a.visit && w.act === 'play' && Math.random() < dt * 0.25) { const c = a.home || a; a.path = [{ x: Math.max(130, Math.min(600, c.x + (Math.random() - 0.5) * 160)), y: c.y + (Math.random() - 0.5) * 18 }]; }
      if (!a.path.length && w.act === 'deliver' && Math.random() < dt * 0.2) { const c = a.home || a; a.path = [{ x: Math.max(130, Math.min(600, c.x + (Math.random() - 0.5) * 220)), y: c.y }]; }
      a.bob = a.spot === 'fan_home' && !a.walking ? this._boatBob() : 0;
      if (!a.walking && !a.visit && !a.path.length) { const tg = a.home; if (tg && w.act !== 'play' && w.act !== 'deliver') { a.facing = tg.x > HB_W * 0.7 ? -1 : id === 'hb_ye' && w.act === 'watch' ? 1 : a.facing; } }
      if (!a.walking && HarborUI.cur === id && this.meArrived(id) && this._zone(a) !== 'boat') a.facing = this.me.x > a.x ? 1 : -1; // V5-Q: turn to 团子
    }
    // visits and chatter
    this._visitT -= dt;
    if (this._visitT <= 0) { this._visitT = 16 + Math.random() * 16; this._startVisit(); }
    this._mutterT -= dt;
    if (this._mutterT <= 0) {
      this._mutterT = 7 + Math.random() * 9;
      const ids = HARBOR_IDS.filter(i => this.actors[i]?.vis && !this.actors[i].bubble);
      if (ids.length) { const id = ids[Math.floor(Math.random() * ids.length)]; this.say(id, Harbor._pick(HARBOR_MUTTER[id]), 2.6); }
    }
    for (const id of HARBOR_IDS) { const a = this.actors[id]; if (a && a.bubble && this.t > a.bubble.until) a.bubble = null; if (a && a.chat && a.chat.length && this.t >= a.chat[0].at) { const c = a.chat.shift(); this.say(c.who, Harbor._fmt(c.text), 3); } }
  },
  _boatBob() { return Math.sin(this.t * 1.3) * 2.2; },
  _startVisit() {
    const live = HARBOR_IDS.filter(i => { const a = this.actors[i]; return a && a.vis && !a.path.length && !a.visit && !(a.where && a.where.market); });
    const opts = HARBOR_CHATTER.filter(c => live.includes(c.a) && live.includes(c.b));
    if (!opts.length) return false;
    const c = opts[Math.floor(Math.random() * opts.length)], A = this.actors[c.a], B = this.actors[c.b];
    const near = Math.abs(A.x - B.x) < 110 && Math.abs(A.y - B.y) < 40;
    const dur = c.lines.length * 3.1 + 2;
    if (!near) {
      const side = B.x > HB_W * 0.8 ? -1 : (A.x < B.x ? -1 : 1);
      const tgt = { x: B.x + side * 40, y: B.y + (this._zone(B) === 'boat' ? -36 : 0) };
      if (this._zone(B) === 'boat') { tgt.x = B.x; tgt.y = 556; }
      A.path = this.route({ x: A.x, y: A.y }, tgt);
      A.visit = { to: c.b, until: 0 };
    } else A.visit = { to: c.b, until: 0 };
    // the chat starts once the visitor has arrived (see _updateActors)
    A.visit.lines = c.lines.map(([w, text]) => ({ who: w === 'a' ? c.a : c.b, text }));
    A.visit.dur = dur; A.visit.until = Infinity; A.chat = [];
    this.lastChat = { a: c.a, b: c.b, at: this.t };
    GameBus.emit('harbor:chat', c.a, c.b);
    return true;
  },

  /* ---------- V5-Q: 团子 (the player) in the harbor ----------
     Starts on the plaza; tapping a neighbor (card / chip) sends 团子 walking over (along the quay / pier routes)
     to stand beside them, facing them, for the chat. A neighbor who is out: 团子 waits by their door. */
  ME_SCALE: 1, ME_SPEED: 74,
  _meInit() {
    if (this.me) { this.me.path = []; this.me.with = null; return; }
    this.me = { x: 404, y: 520, path: [], facing: -1, walking: false, with: null, idleT: 5, goal: null };
  },
  /** Where 团子 stands to talk to neighbor id: beside them on the same footing (pier for the boat). */
  meSpot(id) {
    const m = this.me, a = this.actors[id];
    if (!a || !a.vis) { const d = this._spotPos(HARBOR_CATS[id].home); return { x: d.x + 34, y: d.y + 12, face: -1 }; }
    const z = this._zone(a);
    if (z === 'boat') return { x: Math.max(660, a.x - 40), y: 556, face: 1 };
    const ok = x => x > 24 && x < HB_W - 24 && !(z === 'quay' && x > 630) && !(z === 'pier' && (x < 622 || x > 972)) && !(z === 'light' && x < 978);
    // the clearer side (no other neighbor standing there), nearer side first; crowded both ways: step in front
    const others = HARBOR_IDS.filter(i => i !== id && this.actors[i] && this.actors[i].vis).map(i => this.actors[i]);
    const room = (x, y) => Math.min(99, ...others.map(o => Math.hypot((o.x - x) * 1, (o.y - y) * 2)));
    const near = m && m.x > a.x ? 1 : -1, c = [];
    for (const side of [near, -near]) { const x = a.x + side * 46; if (ok(x)) c.push({ x, y: a.y + 3, face: -side, r: room(x, a.y + 3) }); }
    if (z === 'quay') for (const side of [near, -near]) { const x = a.x + side * 32, y = Math.min(536, a.y + 18); if (ok(x)) c.push({ x, y, face: -side, r: room(x, y) - 6 }); }
    const best = c.find(q => q.r > 36) || c.sort((p, q) => q.r - p.r)[0] || { x: a.x - 46, y: a.y + 3, face: 1 };
    return { x: best.x, y: best.y, face: best.face };
  },
  meGoTo(id) {
    if (!this.me) this._meInit();
    const m = this.me, sp = this.meSpot(id);
    m.with = id; m.goal = sp; m.idleT = 8;
    m.path = this.route({ x: m.x, y: m.y }, { x: sp.x, y: sp.y });
  },
  _updateMe(dt) {
    const m = this.me; if (!m) return;
    // follow a neighbor who wanders off mid-chat (re-route when the spot drifts)
    if (m.with) {
      const sp = this.meSpot(m.with);
      if (m.goal && Math.hypot(sp.x - m.goal.x, sp.y - m.goal.y) > 26) { m.goal = sp; m.path = this.route({ x: m.x, y: m.y }, { x: sp.x, y: sp.y }); }
      if (HarborUI.cur !== m.with) { m.idleT -= dt; if (m.idleT <= 0) m.with = null; }
    } else if (!m.path.length) {
      m.idleT -= dt;
      if (m.idleT <= 0) { // potter about a little where we are
        m.idleT = 6 + Math.random() * 8;
        const z = this._zone(m);
        if (z === 'quay') m.path = [{ x: Math.max(120, Math.min(600, m.x + (Math.random() - 0.5) * 120)), y: Math.max(476, Math.min(530, m.y + (Math.random() - 0.5) * 16)) }];
        else if (z === 'pier') m.path = [{ x: Math.max(640, Math.min(960, m.x + (Math.random() - 0.5) * 100)), y: 556 }];
      }
    }
    if (m.path.length) {
      const p = m.path[0], dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy), sp = this.ME_SPEED * dt;
      if (Math.abs(dx) > 0.5) m.facing = dx > 0 ? 1 : -1;
      if (d <= sp) { m.x = p.x; m.y = p.y; m.path.shift(); } else { m.x += dx / d * sp; m.y += dy / d * sp; }
      m.walking = true;
    } else {
      m.walking = false;
      if (m.with) { const a = this.actors[m.with]; if (a && a.vis) m.facing = a.x > m.x ? 1 : -1; else if (m.goal) m.facing = m.goal.face || m.facing; }
    }
  },
  /** True once 团子 stands beside the neighbor they were sent to. */
  meArrived(id) { const m = this.me; return !!(m && m.with === id && !m.path.length); },
  _drawMe(g, env) {
    const m = this.me; if (!m || typeof Cat === 'undefined') return;
    const chatting = m.with && HarborUI.cur === m.with && !m.walking;
    try {
      Cat.draw(g, m.x, m.y, { pose: m.walking ? 'walk' : 'idle', t: this.t, scale: this.ME_SCALE, facing: m.facing, mood: chatting ? 'happy' : 'neutral',
        light: 1, lantern: !!env.lightsOn, outfit: typeof Wardrobe !== 'undefined' ? Wardrobe.look('home') : null }); // light 1: the dyn layer is tinted as a whole
    } catch (e) { /* decoration */ }
  },

  /* ---------- frame ---------- */
  frame(dt) {
    this.t += dt;
    if (!this.W) this._resize();
    if (!this.W) return;
    // camera inertia / pans
    if (this._panTo != null) { this.cam.x += (this._panTo - this.cam.x) * Math.min(1, dt * 6); if (Math.abs(this._panTo - this.cam.x) < 0.5) { this.cam.x = this._panTo; this._panTo = null; } this._camX = this.cam.x; }
    else if (Math.abs(this.cam.vx) > 1) { this.cam.x = Math.max(0, Math.min(this.maxX(), this.cam.x + this.cam.vx * dt)); this.cam.vx *= Math.pow(0.04, dt); this._camX = this.cam.x; }
    // phones: lift the world so the neighbor stays above the bottom-sheet card
    let lift = 0;
    if (HarborUI.cur && this.W < 760) {
      const a = this.actors[HarborUI.cur], card = HarborUI.card();
      if (a && a.vis && card && !card.classList.contains('hidden')) {
        const top = card.getBoundingClientRect().top - this.cv.getBoundingClientRect().top;
        const feet = (a.y + a.bob - this.cam.y0) * this.cam.s;
        lift = Math.max(0, Math.min(HB_DEEP - HB_H - 10, (feet + 16 - top) / this.cam.s));
      }
    }
    this._lift = (this._lift || 0) + (lift - (this._lift || 0)) * Math.min(1, dt * 7);
    this.cam.y = (this.cam.y0 || 0) + this._lift;
    this._updateActors(dt);
    this._updateMe(dt); // V5-Q
    const env = this.env();
    this._ensureCache(env);
    const ctx = this.ctx, dpr = this.dpr, s = this.cam.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    // cached static world (sx in device px)
    const C = this.cache.cv, k = s * dpr;
    ctx.drawImage(C, Math.round(this.cam.x * k), Math.round(this.cam.y * k), this.cv.width, this.cv.height, 0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(k, 0, 0, k, -this.cam.x * k, -this.cam.y * k);
    this._drawClouds(ctx, env, dt);
    this._drawWater(ctx, env);
    this._drawSmoke(ctx, env);
    // dynamic actors on the overlay (tinted like the static art)
    const d = this.dyn.getContext('2d');
    d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, this.dyn.width, this.dyn.height);
    d.setTransform(k, 0, 0, k, -this.cam.x * k, -this.cam.y * k);
    this._drawBoats(d, env);
    this._drawGarden(d, env);
    const mk = Harbor.marketOpen();
    if (mk) for (const id of HARBOR_IDS) this._stall(d, id, false);
    const list = HARBOR_IDS.map(id => this.actors[id]).filter(a => a && a.vis).sort((a, b) => a.y - b.y);
    // V5-Q: 团子 is depth-sorted in with the neighbors
    const all = this.me ? [...list, { _me: true, y: this.me.y }].sort((a, b) => a.y - b.y) : list;
    for (const a of all) { if (a._me) this._drawMe(d, env); else this._drawActor(d, a, env); }
    if (mk) for (const id of HARBOR_IDS) this._stall(d, id, true);
    this._drawGulls(d, env, dt);
    if (env.tint) { d.save(); d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'source-atop'; for (const [c, al] of env.tint) { d.fillStyle = c; d.globalAlpha = al; d.fillRect(0, 0, this.dyn.width, this.dyn.height); } d.restore(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.dyn, 0, 0);
    ctx.setTransform(k, 0, 0, k, -this.cam.x * k, -this.cam.y * k);
    this._drawLights(ctx, env);
    this._drawWeather(ctx, env, dt);
    // markers + bubbles (screen-crisp, untinted)
    this._bubbles = [];
    for (const a of list) this._drawMarks(ctx, a, env);
    this._layoutBubbles(ctx);
    if (this._flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,255,255,${this._flash * 0.55})`; ctx.fillRect(0, 0, this.cv.width, this.cv.height); this._flash = Math.max(0, this._flash - dt * 2.5); }
  },
  /** Environment of this frame: time of day, season, weather, light and the tint list. */
  env() {
    // V5-Q: with V5-V's Atmos present, the whole harbor is lit from the shared palette: the sky (in _sky), and the land /
    // actor tint below (darkness from palette.light — which already carries the weather — plus a warm wash at golden /
    // dawn / dusk). The old per-weather tints are not stacked on top any more (that doubled the storm / rain greying),
    // and the phase (not the 4-step clock bucket) decides night / evening, so 20:30 no longer shows a sun in a night sky.
    if (typeof Atmos !== 'undefined' && Atmos.palette) { try { return this._envAtmos(); } catch (e) { /* fall back */ } }
    const tod = getCurrentTimeOfDay(), season = getCurrentSeason(), wx = Clock.baseWeather();
    const night = tod === 'night' ? 1 : 0, eve = tod === 'evening' ? 1 : 0;
    const tint = [];
    if (tod === 'morning') tint.push(['rgb(255,176,140)', 0.1]);
    if (tod === 'evening') tint.push(['rgb(122,62,112)', 0.26]);
    if (tod === 'night') tint.push(['rgb(12,26,66)', 0.56]);
    if (wx === 'cloudy') tint.push(['rgb(110,125,140)', 0.12]);
    if (wx === 'rainy') tint.push(['rgb(80,96,116)', 0.22]);
    if (wx === 'storm') tint.push(['rgb(32,40,60)', 0.36]);
    if (wx === 'fog') tint.push(['rgb(226,232,236)', 0.26]);
    const lightsOn = tod === 'night' || tod === 'evening' || wx === 'storm' || (wx === 'fog' && tod !== 'noon');
    const snow = season === 'winter' && (wx === 'rainy' || wx === 'storm');
    return { tod, season, wx, night, eve, tint: tint.length ? tint : null, lightsOn, snow, light: night ? 0.45 : eve ? 0.78 : 1, market: Harbor.marketOpen() };
  },

  _envAtmos() {
    const season = getCurrentSeason(), wx = Clock.baseWeather(), P = Atmos.palette(undefined, wx, true), h = getGameHour();
    const tod = P.phase === 'night' ? 'night' : P.phase === 'golden' || P.phase === 'dusk' ? 'evening' : P.phase === 'dawn' || h < 11 ? 'morning' : 'noon';
    const tint = [], dark = Math.max(0, 1 - P.light);
    if (dark > 0.02) tint.push([Atmos.css(Atmos.mix(P.sky.top, P.amb, 0.25)), Math.min(0.62, dark * 0.88)]);
    if (P.warm > 0.05) tint.push([Atmos.css(P.rim), 0.13 * P.warm]);
    if (wx === 'fog') tint.push(['rgb(226,232,236)', 0.22]); // haze, not darkness
    const night = P.night > 0.5 ? 1 : 0, eve = tod === 'evening' ? 1 : 0;
    const lightsOn = P.lamp > 0.45 || wx === 'storm' || (wx === 'fog' && tod !== 'noon');
    const snow = season === 'winter' && (wx === 'rainy' || wx === 'storm');
    return { tod, season, wx, night, eve, tint: tint.length ? tint : null, lightsOn, snow, light: P.light, market: Harbor.marketOpen(), atmos: P.key };
  },

  /* ---------- static layer ---------- */
  _ensureCache(env) {
    const key = [env.tod, env.season, env.wx, env.market ? 'm' : '', typeof Atmos !== 'undefined' && Atmos.bucket ? Atmos.bucket() : '', this.cam.s.toFixed(3), this.dpr, this.cv.width, this.cv.height].join('|');
    if (this.cache.key === key && this.cache.cv) return;
    this.cache.key = key;
    const k = this.cam.s * this.dpr, W = Math.ceil(HB_W * k), H = Math.ceil(HB_DEEP * k);
    const cv = this.cache.cv || document.createElement('canvas'); cv.width = W; cv.height = H; this.cache.cv = cv;
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
    this._sky(g, env);
    // land + sea layer in day colours, tinted with source-atop, then composited over the sky
    const L = document.createElement('canvas'); L.width = W; L.height = H; const l = L.getContext('2d'); l.setTransform(k, 0, 0, k, 0, 0);
    HarborArt.sea(l, env); HarborArt.far(l, env); HarborArt.lighthouse(l, env); HarborArt.hill(l, env); HarborArt.houses(l, env); HarborArt.quay(l, env); HarborArt.pier(l, env); HarborArt.rocks(l, env);
    if (env.tint) { l.save(); l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-atop'; for (const [c, al] of env.tint) { l.fillStyle = c; l.globalAlpha = al; l.fillRect(0, 0, W, H); } l.restore(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L, 0, 0); g.setTransform(k, 0, 0, k, 0, 0);
    if (env.lightsOn) HarborArt.windows(g, env);
  },
  _sky(g, env) {
    const P = { morning: ['#86bfe0', '#f3d2c4', '#ffe4c2'], noon: ['#4f9fd2', '#9fd3ea', '#e0f2f3'], evening: ['#33467e', '#c46c88', '#ffb26b'], night: ['#08122a', '#16264a', '#2b3f6a'] }[env.tod];
    const grey = { cloudy: ['#8c9cab', 0.45], rainy: ['#7d8b99', 0.62], storm: ['#3f4a5c', 0.75], fog: ['#dfe5e8', 0.6] }[env.wx];
    const col = c => grey ? HarborArt.mix(c, grey[0], env.tod === 'night' ? grey[1] * 0.4 : grey[1]) : c;
    const gr = g.createLinearGradient(0, 0, 0, HB_HORIZON + 40);
    // V5-V merge: when the shared time-of-day palette (Atmos) is present, the harbor sky uses it so every outdoor view agrees
    let A = null; try { if (typeof Atmos !== 'undefined' && Atmos.palette) A = Atmos.palette(undefined, env.wx, true); } catch (e) { A = null; } // V5-Q: stepped = the same bucket the cache is keyed on
    const rgb = c => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
    if (A && A.sky) { gr.addColorStop(0, rgb(A.sky.top)); gr.addColorStop(0.62, rgb(A.sky.mid)); gr.addColorStop(1, rgb(A.sky.hor)); }
    else { gr.addColorStop(0, col(P[0])); gr.addColorStop(0.62, col(P[1])); gr.addColorStop(1, col(P[2])); }
    g.fillStyle = gr; g.fillRect(0, 0, HB_W, HB_HORIZON + 60);
    const clear = !grey || env.wx === 'cloudy';
    if (env.tod === 'night') {
      const r = HarborArt.rng(7);
      for (let i = 0; i < 120; i++) { const x = r() * HB_W, y = r() * (HB_HORIZON - 30), a = (0.35 + r() * 0.6) * (clear ? 1 : 0.25); g.fillStyle = `rgba(255,248,225,${a})`; g.beginPath(); g.arc(x, y, r() < 0.1 ? 1.6 : 0.9, 0, Math.PI * 2); g.fill(); }
      if (clear) {
        HarborArt.glow(g, 860, 110, 90, 'rgba(255,240,200,0.35)');
        const m = document.createElement('canvas'); m.width = m.height = 64; const mg = m.getContext('2d');
        mg.fillStyle = '#fff6d6'; mg.beginPath(); mg.arc(32, 32, 26, 0, Math.PI * 2); mg.fill();
        mg.globalCompositeOperation = 'destination-out'; mg.beginPath(); mg.arc(44, 24, 22, 0, Math.PI * 2); mg.fill();
        g.drawImage(m, 828, 78);
      }
    } else if (clear) {
      const sun = { morning: [250, 196, '#fff2c8', 'rgba(255,214,160,0.55)'], noon: [700, 88, '#fffbe8', 'rgba(255,250,220,0.45)'], evening: [960, 214, '#ffd28a', 'rgba(255,150,90,0.6)'] }[env.tod];
      HarborArt.glow(g, sun[0], sun[1], 150, sun[3]);
      g.fillStyle = sun[2]; g.beginPath(); g.arc(sun[0], sun[1], 30, 0, Math.PI * 2); g.fill();
    }
  },

  /* ---------- per-frame layers ---------- */
  _drawClouds(ctx, env, dt) {
    const grey = env.wx === 'rainy' || env.wx === 'storm', a = env.tod === 'night' ? 0.25 : env.wx === 'cloudy' ? 0.85 : grey ? 0.9 : 0.62;
    const col = grey ? (env.wx === 'storm' ? '#55606f' : '#a3adb7') : env.tod === 'evening' ? '#ffd6c2' : env.tod === 'night' ? '#46557a' : '#ffffff';
    const n = env.wx === 'sunny' ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const c = this.clouds[i]; c.x += c.v * dt * (env.wx === 'storm' ? 3 : 1); if (c.x > HB_W + 160) c.x = -160;
      ctx.globalAlpha = a; ctx.fillStyle = col;
      // one path (circles + flat base) so overlaps do not double the alpha
      ctx.beginPath(); for (const [dx, dy, r] of [[-40, 6, 22], [-12, -6, 30], [22, 0, 26], [48, 8, 18]]) { ctx.moveTo(c.x + dx * c.s + r * c.s, c.y + dy * c.s); ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, Math.PI * 2); }
      ctx.rect(c.x - 40 * c.s, c.y + 6 * c.s, 88 * c.s, 20 * c.s); ctx.fill('nonzero');
    }
    ctx.globalAlpha = 1;
    // a distant sail crossing the horizon
    const sx = ((this.t * 6) % (HB_W + 300)) - 150, sy = HB_HORIZON - 2;
    if (sx > 640) { ctx.fillStyle = env.tod === 'night' ? 'rgba(200,210,230,0.35)' : 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(sx, sy - 18); ctx.lineTo(sx + 9, sy - 2); ctx.lineTo(sx, sy - 2); ctx.fill(); ctx.fillStyle = 'rgba(60,70,90,0.6)'; ctx.fillRect(sx - 7, sy - 2, 18, 3); }
  },
  _drawWater(ctx, env) {
    const t = this.t, night = env.night;
    // glints: short strokes drifting sideways, brighter in the sun / moon column
    const col = night ? '255,240,200' : env.tod === 'evening' ? '255,200,150' : '255,255,255';
    const r = HarborArt.rng(31);
    ctx.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const y = HB_HORIZON + 8 + Math.pow(r(), 1.35) * (HB_DEEP - HB_HORIZON), depth = Math.min(1, (y - HB_HORIZON) / (HB_H - HB_HORIZON));
      let x = (r() * HB_W + t * (6 + depth * 10) * (i % 2 ? 1 : -1)) % HB_W; if (x < 0) x += HB_W;
      if (x < 640 && y < 545) continue; // behind the quay
      if (x > 975 && y < 560) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7), len = 4 + depth * 14, cx = env.tod === 'morning' ? 250 : env.tod === 'evening' ? 960 : env.tod === 'night' ? 860 : 700;
      const col2 = Math.max(0, 1 - Math.abs(x - cx) / 220);
      ctx.strokeStyle = `rgba(${col},${(0.12 + col2 * 0.5) * tw * (env.wx === 'storm' ? 0.4 : 1)})`; ctx.lineWidth = 1 + depth * 1.4;
      ctx.beginPath(); ctx.moveTo(x - len, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
    // waves lapping the quay wall and the pier posts
    ctx.strokeStyle = night ? 'rgba(200,220,255,0.25)' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6;
    for (let x = 0; x < 640; x += 26) { const y = 560 + Math.sin(t * 1.6 + x * 0.05) * 1.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 7, y - 3, x + 14, y); ctx.stroke(); }
    for (let x = 640; x <= 960; x += 40) { const y = 574 + Math.sin(t * 1.8 + x) * 1.6; ctx.beginPath(); ctx.ellipse(x, y, 7, 1.8, 0, 0, Math.PI * 2); ctx.stroke(); }
  },
  _drawSmoke(ctx, env) {
    if (env.wx === 'storm') return;
    for (let i = 0; i < 6; i++) {
      const p = ((this.t * 0.18 + i / 6) % 1), x = 338 + Math.sin(this.t * 0.8 + i) * 4 + p * 26 * (env.wx === 'rainy' ? 0.5 : 1), y = 318 - p * 90;
      ctx.fillStyle = env.night ? `rgba(160,170,200,${(1 - p) * 0.35})` : `rgba(255,255,255,${(1 - p) * 0.6})`;
      ctx.beginPath(); ctx.arc(x, y, 5 + p * 12, 0, Math.PI * 2); ctx.fill();
    }
  },
  _drawBoats(g, env) {
    const t = this.t;
    HarborArt.rowboat(g, 160, 612 + Math.sin(t * 1.5) * 1.6, '#e8806a', Math.sin(t * 1.5 + 1) * 0.03);
    HarborArt.rowboat(g, 528, 606 + Math.sin(t * 1.3 + 2) * 1.6, '#7fb3d0', Math.sin(t * 1.3) * 0.03);
    HarborArt.sailboat(g, 846, 592 + this._boatBob(), t, env);
  },
  _drawGarden(g, env) { HarborArt.garden(g, HARBOR_SPOTS.garden.x, HARBOR_SPOTS.garden.y, Harbor.ensure().garden ? Harbor.gardenStage() : -1, this.t, env); },
  _stall(g, id, front) { const s = HARBOR_SPOTS['stall_' + id]; HarborArt.stall(g, s.x + 8, s.y - 4, id, front, this.t); },
  _drawActor(g, a, env) {
    const w = a.where || {}, t = this.t + a.phase;
    let pose = a.walking ? 'walk' : (w.pose || 'stand');
    if (w.market) pose = 'stand';
    if (pose === 'walk' && !a.walking) pose = 'stand';
    if (a.visit && !a.walking) pose = 'stand';
    const talking = a.bubble && this.t < a.bubble.until;
    const mood = HarborUI.cur === a.id ? (Harbor._mood[a.id] || 'happy') : talking ? 'talk' : (w.act === 'brag' ? 'proud' : 'neutral');
    a.k = 1.2;
    HarborCats.draw(g, a.x, a.y + a.bob, { id: a.id, pose, t, scale: a.k, facing: a.facing, mood });
  },
  _drawGulls(g, env, dt) {
    if (env.wx === 'storm') return;
    g.strokeStyle = '#2b3440'; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const b of this.gulls) {
      b.x += b.v * dt; if (b.x > HB_W + 40) b.x = -40; if (b.x < -40) b.x = HB_W + 40;
      const f = Math.sin(this.t * 6 + b.ph) * 5, y = b.y + Math.sin(this.t * 0.7 + b.ph) * 8;
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(b.x, y, 5, 2.4, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(b.x - 14, y - 2 - f); g.quadraticCurveTo(b.x - 6, y - 8 - f * 0.4, b.x, y); g.quadraticCurveTo(b.x + 6, y - 8 - f * 0.4, b.x + 14, y - 2 - f); g.stroke();
    }
    // one perched on the far lantern pole
    if (!env.night) { const x = 940, y = 468; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y - 5, 6, 4.5, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x + 5, y - 10, 3.4, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffb04a'; g.beginPath(); g.moveTo(x + 8, y - 10); g.lineTo(x + 13, y - 9); g.lineTo(x + 8, y - 8); g.fill(); g.fillStyle = '#9aa6b2'; g.beginPath(); g.ellipse(x - 2, y - 5, 4.5, 2.6, 0.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#2b3440'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y - 5, 6, 4.5, 0, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x + 5, y - 10, 3.4, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#1b2230'; g.beginPath(); g.arc(x + 6, y - 11, 0.9, 0, Math.PI * 2); g.fill(); }
  },
  _drawLights(ctx, env) {
    const t = this.t;
    if (env.lightsOn) {
      for (const [x, y] of [[205, 384], [385, 384], [545, 384], [700, 482], [820, 482], [940, 482]]) {
        const k = 0.85 + 0.15 * Math.sin(t * 7 + x);
        HarborArt.glow(ctx, x, y, 46 * k, 'rgba(255,206,120,0.42)');
        ctx.fillStyle = '#ffe39a'; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
        // reflection on the water for the pier lanterns
        if (y > 450) { ctx.fillStyle = `rgba(255,210,130,${0.18 * k})`; ctx.fillRect(x - 3, 590 + Math.sin(t * 2 + x) * 2, 6, 34); }
      }
      // lighthouse lamp + sweeping beam
      const lx = 1120, ly = 182, ang = Math.PI + Math.sin(t * 0.35) * 1.15;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(ang);
      const gr = ctx.createLinearGradient(0, 0, 520, 0); gr.addColorStop(0, 'rgba(255,240,190,0.55)'); gr.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(520, -70); ctx.lineTo(520, 70); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
      HarborArt.glow(ctx, lx, ly, 60, 'rgba(255,236,170,0.6)');
      // boat lantern + 酥饼's warm doorway
      HarborArt.glow(ctx, 900, 560 + this._boatBob(), 26, 'rgba(255,200,120,0.5)');
    }
    if (env.season === 'winter' && env.lightsOn) { // fairy lights on 酥饼's awning
      for (let i = 0; i < 9; i++) { ctx.fillStyle = ['#ff8a6b', '#ffe39a', '#8fe0f5'][i % 3]; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3 + i); ctx.beginPath(); ctx.arc(232 + i * 15, 402 + Math.sin(i) * 2, 2.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    // the garden's sea-glow flowers
    if (Harbor.ensure().garden && Harbor.gardenStage() >= 3 && (env.night || env.eve)) HarborArt.glow(ctx, HARBOR_SPOTS.garden.x, HARBOR_SPOTS.garden.y - 24, 34, 'rgba(140,230,255,0.5)');
  },
  _drawWeather(ctx, env, dt) {
    const P = this.parts, x0 = this.cam.x, x1 = this.cam.x + this.viewW;
    let kind = null, n = 0;
    if (env.snow) { kind = 'snow'; n = 90; }
    else if (env.wx === 'rainy') { kind = 'rain'; n = 120; } else if (env.wx === 'storm') { kind = 'rain'; n = 200; }
    else if (env.season === 'spring') { kind = 'petal'; n = 22; } else if (env.season === 'autumn') { kind = 'leaf'; n = 20; }
    else if (env.season === 'winter') { kind = 'snow'; n = 30; }
    while (P.length < n) P.push({ x: x0 + Math.random() * (x1 - x0), y: this.cam.y + Math.random() * HB_H, v: 0.6 + Math.random() * 0.8, ph: Math.random() * 6 });
    if (P.length > n) P.length = n;
    for (const p of P) {
      if (kind === 'rain') { p.y += 620 * p.v * dt; p.x -= 120 * dt; }
      else if (kind === 'snow') { p.y += 34 * p.v * dt; p.x += Math.sin(this.t + p.ph) * 12 * dt; }
      else { p.y += 30 * p.v * dt; p.x += (Math.sin(this.t * 0.9 + p.ph) * 26 + 14) * dt; }
      if (p.y > HB_DEEP || p.x < x0 - 30 || p.x > x1 + 30) { p.y = this.cam.y - 10; p.x = x0 + Math.random() * (x1 - x0 + 60); }
      if (kind === 'rain') { ctx.strokeStyle = env.night ? 'rgba(170,190,230,0.4)' : 'rgba(220,235,250,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 4, p.y + 14); ctx.stroke(); }
      else if (kind === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.6 + p.v, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(this.t * p.v * 2 + p.ph); ctx.fillStyle = kind === 'petal' ? 'rgba(255,190,210,0.9)' : ['rgba(232,128,60,0.9)', 'rgba(214,86,52,0.9)', 'rgba(240,186,74,0.9)'][Math.floor(p.ph) % 3]; ctx.beginPath(); ctx.ellipse(0, 0, kind === 'petal' ? 3.6 : 4.6, kind === 'petal' ? 2.2 : 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    }
    if (env.wx === 'fog') { for (let i = 0; i < 3; i++) { const y = 300 + i * 120, x = ((this.t * (8 + i * 4)) % 600) - 300; const gr = ctx.createLinearGradient(0, y - 60, 0, y + 60); gr.addColorStop(0, 'rgba(236,240,242,0)'); gr.addColorStop(0.5, 'rgba(236,240,242,0.35)'); gr.addColorStop(1, 'rgba(236,240,242,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 200, y - 60, HB_W + 600, 120); } }
    if (env.wx === 'storm' && Math.random() < dt * 0.12) this._flash = 1;
  },
  /** Bubbles, the heart-event marker and the "say hello today" dot above a neighbor. */
  _drawMarks(ctx, a, env) {
    if (a.x < this.cam.x - 12 || a.x > this.cam.x + this.viewW + 12) return; // off screen
    const k = a.k || 1, top = a.y + a.bob - 84 * k * (HarborCats.LOOKS[a.id].height), x = Math.max(this.cam.x + 22, Math.min(this.cam.x + this.viewW - 26, a.x));
    if (a.bubble && this.t < a.bubble.until) { this._bubbles.push({ x, y: top - 4, text: a.bubble.text, alpha: Math.min(1, (a.bubble.until - this.t) * 3, (this.t - a.bubble.t0) * 6), t0: a.bubble.t0 }); return; }
    if (Harbor.eventReady(a.id)) {
      const b = Math.sin(this.t * 3) * 2.5;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#14191f'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x, top - 12 + b, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      HarborArt.heart(ctx, x, top - 12 + b, 6.5, '#ff6b8a');
    } else if (Harbor.c(a.id).talkDay !== Harbor.today()) {
      const b = Math.sin(this.t * 2 + a.phase) * 1.5;
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = 'rgba(20,25,31,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(x + 12, top - 6 + b, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#14191f'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(x + 12 + i * 3.4, top - 6 + b, 1.1, 0, Math.PI * 2); ctx.fill(); }
    }
  },

  /** Speech bubbles that would overlap stack upward (the newer one on top). */
  _layoutBubbles(ctx) {
    const B = this._bubbles; if (!B.length) return;
    B.sort((a, b) => a.t0 - b.t0);
    const placed = [];
    for (const b of B) {
      const m = HarborScene.measure(ctx, b.text, 13);
      let y = b.y;
      for (let guard = 0; guard < 6; guard++) {
        const hit = placed.find(r => Math.abs(r.x - b.x) < (r.w + m.w) / 2 + 4 && y - m.h - 9 < r.y && y > r.y - r.h - 9);
        if (!hit) break; y = hit.y - hit.h - 12;
      }
      placed.push({ x: b.x, y, w: m.w, h: m.h });
      // keep the box on screen (the tail still points at the speaker)
      const lo = this.cam.x + m.w / 2 + 6, hi = this.cam.x + this.viewW - m.w / 2 - 6;
      HarborScene.bubble(ctx, b.x, y, b.text, b.alpha, 13, Math.max(lo, Math.min(hi, b.x)));
    }
  },

  /* ---------- HTML: chips + header ---------- */
  _chips() {
    const host = this.el?.querySelector('.hb-chips'); if (!host) return;
    // built once; later updates only touch classes / text, so a tap never lands on a node being replaced
    if (!host.children.length) {
      host.innerHTML = HARBOR_IDS.map(id => `<button class="hb-chip" data-id="${id}">
        <span class="hb-chip-av" style="background:${Portraits.BG[id]}">${HarborUI.face(id, 40, 'neutral')}</span>
        <span class="hb-chip-n">${_esc(Harbor.name(id))}</span><span class="hb-chip-h">${icon('heart', 10)}<b>0</b></span>
        <span class="hb-chip-ev"></span><span class="hb-chip-z">z</span></button>`).join('');
      host.querySelectorAll('.hb-chip').forEach(b => b.onclick = () => { AudioManager.sfxButton?.(); const id = b.dataset.id; const a = this.actors[id]; if (a && a.vis) this.focusX(a.x); else this.focusX(this._spotPos(HARBOR_CATS[id].home).x); HarborUI.open(id); });
    }
    for (const b of host.querySelectorAll('.hb-chip')) {
      const id = b.dataset.id, w = Harbor.where(id), hh = Harbor.hearts(id), ev = Harbor.eventReady(id);
      b.classList.toggle('on', HarborUI.cur === id); b.classList.toggle('away', !!w.away); b.classList.toggle('sleep', !!w.asleep); b.classList.toggle('ev', ev);
      const n = b.querySelector('.hb-chip-h b'); if (n.textContent !== String(hh.lv)) n.textContent = hh.lv;
      const lab = `${Harbor.name(id)}，${hh.lv} 心，${w.label || ''}`; if (b.getAttribute('aria-label') !== lab) b.setAttribute('aria-label', lab);
    }
  },
  _head() {
    const sub = this.el?.querySelector('.hb-sub'); if (!sub) return;
    const mk = Harbor.isMarketDay(), open = Harbor.marketOpen();
    const txt = open ? '集市日 · 营业中' : mk ? (getGameHour() < HARBOR_MARKET.open ? '今天集市日 · 08:00 开张' : '集市收摊啦') : `${Clock.dateLabel()} · 周六有集市`;
    if (sub.textContent !== txt) sub.textContent = txt;
    const mb = this.el.querySelector('.hb-btn[data-a="market"]'); if (mb) mb.classList.toggle('live', open);
  },

  /** Wrapped lines + box size of a bubble. */
  measure(ctx, text, size = 13, maxCh = 11) { // V5-Q: maxCh — a narrower bubble where space is tight
    ctx.save(); ctx.font = `600 ${size}px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : '"PingFang SC","Noto Sans SC",sans-serif'}`;
    const maxW = size * maxCh, lines = []; let cur = '';
    for (const ch of String(text)) { if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; }
    if (cur) lines.push(cur);
    // keep a closing punctuation mark with its line
    for (let i = 1; i < lines.length; i++) if (/^[，。！？、…）」』]/.test(lines[i])) { lines[i - 1] += lines[i][0]; lines[i] = lines[i].slice(1); }
    const L = lines.filter(Boolean), w = Math.max(...L.map(l => ctx.measureText(l).width)) + size * 1.2, lh = size * 1.32, h = L.length * lh + size * 0.7;
    ctx.restore();
    return { lines: L, w, h, lh };
  },
  /** A speech bubble (world / canvas coords): rounded box with a tail, CJK text wrapped. */
  bubble(ctx, x, y, text, alpha = 1, size = 13, boxX = x, maxCh = 11) {
    if (!text || alpha <= 0) return;
    const { lines, w, h, lh } = this.measure(ctx, text, size, maxCh);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `600 ${size}px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : '"PingFang SC","Noto Sans SC",sans-serif'}`;
    const bx = Math.max(x - w + 14, Math.min(x - 14, boxX - w / 2)), by = y - h - 9;
    ctx.fillStyle = 'rgba(255,253,246,0.97)'; ctx.strokeStyle = '#14191f'; ctx.lineWidth = Math.max(1.2, size * 0.11);
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, w, h, size * 0.7); else ctx.rect(bx, by, w, h);
    ctx.moveTo(x - 6, by + h); ctx.lineTo(x, by + h + 8); ctx.lineTo(x + 6, by + h);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,253,246,0.97)'; ctx.fillRect(x - 5, by + h - 2, 10, 3);
    ctx.fillStyle = '#2a2420'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    lines.forEach((l, i) => ctx.fillText(l, bx + size * 0.6, by + size * 0.35 + lh * (i + 0.5)));
    ctx.restore();
  },
};

/* ==========================================================================
   HARBOR ART — the static world (day colours; HarborScene tints the baked layer)
   ========================================================================== */
const HarborArt = {
  OL: '#4a3a30',
  rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; },
  mix(a, b, u) { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); const c = i => Math.round(((A >> i) & 255) + ((((B >> i) & 255) - ((A >> i) & 255)) * u)); return `rgb(${c(16)},${c(8)},${c(0)})`; },
  glow(g, x, y, r, col) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); },
  heart(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.35); g.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); g.fill(); },
  poly(g, pts, fill, line, lw = 2.2) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } },
  rect(g, x, y, w, h, fill, line, lw = 2.2, r = 0) { g.beginPath(); if (r && g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } },
  win(g, x, y, w, h, env, round) {
    const lit = env && env.lightsOn;
    if (round) { g.beginPath(); g.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2); g.fillStyle = lit ? '#ffd98a' : '#bfe1e8'; g.fill(); g.strokeStyle = this.OL; g.lineWidth = 2; g.stroke(); return; }
    this.rect(g, x, y, w, h, lit ? '#ffd98a' : '#bfe1e8', this.OL, 2, 2);
    if (!lit) { g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 3, y + h - 3); g.lineTo(x + w * 0.45, y + 3); g.stroke(); }
    g.strokeStyle = this.OL; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
  },

  sea(g, env) {
    const gr = g.createLinearGradient(0, HB_HORIZON, 0, HB_H);
    gr.addColorStop(0, '#8cc6cf'); gr.addColorStop(0.35, '#4f9db4'); gr.addColorStop(1, '#22607e');
    g.fillStyle = gr; g.fillRect(0, HB_HORIZON, HB_W, HB_H - HB_HORIZON);
    g.fillStyle = '#22607e'; g.fillRect(0, HB_H - 1, HB_W, HB_DEEP - HB_H + 1);
    // soft sky reflection band + the sun / moon column
    const cx = env.tod === 'morning' ? 250 : env.tod === 'evening' ? 960 : env.tod === 'night' ? 860 : 700;
    const col = env.tod === 'evening' ? 'rgba(255,190,120,0.35)' : env.tod === 'night' ? 'rgba(255,240,200,0.25)' : 'rgba(255,250,230,0.3)';
    if (env.wx === 'sunny' || env.wx === 'cloudy' || env.tod === 'night') { const gg = g.createLinearGradient(cx - 90, 0, cx + 90, 0); gg.addColorStop(0, col.replace(/[\d.]+\)$/, '0)')); gg.addColorStop(0.5, col); gg.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gg; g.fillRect(cx - 90, HB_HORIZON, 180, HB_DEEP - HB_HORIZON); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, HB_HORIZON, HB_W, 1.5);
  },
  far(g, env) {
    // a distant headland on the right, blue with distance
    this.poly(g, [[1040, HB_HORIZON], [1080, HB_HORIZON - 22], [1130, HB_HORIZON - 30], [1200, HB_HORIZON - 26], [1200, HB_HORIZON]], '#8fb1c4');
    this.poly(g, [[640, HB_HORIZON], [700, HB_HORIZON - 10], [760, HB_HORIZON - 6], [800, HB_HORIZON]], '#9fbfcc');
  },
  hill(g, env) {
    const S = env.season;
    const far = { spring: '#a7c98e', summer: '#7fae6c', autumn: '#c9a467', winter: '#dfe8ec' }[S], near = { spring: '#8cc078', summer: '#6aa35c', autumn: '#b88d52', winter: '#eef3f5' }[S];
    this.poly(g, [[0, 220], [120, 196], [240, 214], [360, 236], [480, 262], [560, 290], [660, 330], [700, 470], [0, 470]], far);
    this.poly(g, [[0, 300], [140, 282], [300, 300], [440, 318], [560, 338], [650, 372], [680, 470], [0, 470]], near);
    // trees along the ridge
    const r = this.rng(11 + S.length);
    const canopy = { spring: ['#ffc2d6', '#f5a9c4', '#86ba6e'], summer: ['#5f9a52', '#4e8a48', '#78b066'], autumn: ['#e8803a', '#d65a34', '#f0b24a'], winter: ['#c9d6dc', '#b8c8d0', '#d9e3e8'] }[S];
    for (let i = 0; i < 16; i++) {
      const x = 20 + i * 40 + r() * 16, base = 300 + (x / 650) * 70 - 12 + r() * 8, rad = 14 + r() * 10;
      g.fillStyle = '#6b4f3a'; g.fillRect(x - 2, base - 4, 4, 14);
      if (S === 'winter' && r() < 0.5) { g.strokeStyle = '#7a6656'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, base); g.lineTo(x - 8, base - 18); g.moveTo(x, base - 6); g.lineTo(x + 9, base - 20); g.moveTo(x, base); g.lineTo(x, base - 24); g.stroke(); continue; }
      g.fillStyle = canopy[Math.floor(r() * 3)]; g.beginPath(); g.arc(x, base - rad * 0.8, rad, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(x - rad * 0.3, base - rad * 1.1, rad * 0.45, 0, Math.PI * 2); g.fill();
      if (S === 'winter') { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, base - rad * 1.5, rad * 0.8, rad * 0.35, 0, 0, Math.PI * 2); g.fill(); }
    }
    // a blossom / maple tree by the painter's house
    if (S === 'spring' || S === 'autumn') {
      const c = S === 'spring' ? ['#ffc6d8', '#ff9fbf'] : ['#e8763a', '#f2b04a'];
      g.fillStyle = '#6b4f3a'; this.poly(g, [[566, 466], [572, 400], [578, 466]], '#6b4f3a');
      for (const [dx, dy, rr] of [[-24, -84, 24], [8, -96, 28], [30, -76, 22], [0, -70, 26]]) { g.fillStyle = c[(dx + 40) % 2 ? 0 : 1]; g.beginPath(); g.arc(572 + dx, 466 + dy, rr, 0, Math.PI * 2); g.fill(); }
    }
  },
  houses(g, env) {
    const O = this.OL, S = env.season, snow = S === 'winter';
    // street lamps
    for (const x of [205, 385, 545]) { this.rect(g, x - 2.5, 388, 5, 78, '#3b3f4a'); this.rect(g, x - 7, 376, 14, 14, '#3b3f4a', null, 0, 3); this.rect(g, x - 4.5, 379, 9, 8, env.lightsOn ? '#ffe39a' : '#dfe9ec', null, 0, 2); }
    // summer bunting
    if (S === 'summer') { g.strokeStyle = '#7b6157'; g.lineWidth = 1.2; for (const [a, b] of [[205, 385], [385, 545]]) { g.beginPath(); g.moveTo(a, 390); g.quadraticCurveTo((a + b) / 2, 410, b, 390); g.stroke(); for (let i = 1; i < 9; i++) { const u = i / 9, x = a + (b - a) * u, y = 390 + Math.sin(u * Math.PI) * 10; this.poly(g, [[x - 5, y], [x + 5, y], [x, y + 10]], ['#ff8a6b', '#ffcf5a', '#5fb3c4', '#86c07a'][i % 4]); } } }

    /* 浪伯's blue fisherman cottage */
    this.rect(g, 52, 372, 132, 92, '#86aac4', O, 2.4);
    g.strokeStyle = '#6f93ad'; g.lineWidth = 1.4; for (let x = 62; x < 184; x += 12) { g.beginPath(); g.moveTo(x, 374); g.lineTo(x, 462); g.stroke(); }
    this.poly(g, [[40, 380], [118, 314], [196, 380]], '#b65a44', O, 2.4);
    g.strokeStyle = 'rgba(80,30,20,0.35)'; g.lineWidth = 1.4; for (let i = 1; i < 5; i++) { const y = 314 + i * 13; g.beginPath(); g.moveTo(118 - (y - 314) * 1.18, y); g.lineTo(118 + (y - 314) * 1.18, y); g.stroke(); }
    if (snow) this.poly(g, [[44, 376], [118, 316], [192, 376], [176, 370], [118, 326], [60, 370]], '#fbfdff');
    this.rect(g, 104, 418, 28, 46, '#6b4a35', O, 2.2, 3); this.win(g, 111, 424, 14, 14, env, true);
    g.fillStyle = '#d9b25a'; g.beginPath(); g.arc(127, 442, 2, 0, Math.PI * 2); g.fill();
    this.win(g, 146, 392, 26, 22, env);
    // drying net + floats
    g.strokeStyle = 'rgba(238,226,196,0.85)'; g.lineWidth = 1.1;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(58 + i * 7, 384); g.lineTo(58 + i * 7 + 18, 444); g.moveTo(98 - i * 7, 384); g.lineTo(98 - i * 7 - 18, 444); g.stroke(); }
    for (const [x, y] of [[62, 446], [78, 448], [94, 446]]) { g.fillStyle = '#ff8a4c'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); g.strokeStyle = O; g.lineWidth = 1.2; g.stroke(); }
    // fish sign above the door
    this.poly(g, [[104, 406], [124, 400], [134, 406], [124, 412]], '#e8c26a', O, 1.6); this.poly(g, [[134, 406], [140, 400], [140, 412]], '#e8c26a', O, 1.6);
    // lobster pot + buoys
    this.rect(g, 186, 440, 22, 24, '#b98a5e', O, 1.8, 3); g.strokeStyle = O; g.lineWidth = 1; for (let x = 190; x < 208; x += 5) { g.beginPath(); g.moveTo(x, 441); g.lineTo(x, 463); g.stroke(); }
    for (const [x, c] of [[142, '#e0483c'], [154, '#ffffff']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, 432, 5, 7, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = O; g.lineWidth = 1.2; g.stroke(); }

    /* 酥饼小馆 */
    this.rect(g, 226, 362, 132, 102, '#f6e3c0', O, 2.4);
    this.rect(g, 326, 312, 18, 34, '#a85a40', O, 2);
    this.poly(g, [[212, 368], [292, 306], [372, 368]], '#e0703c', O, 2.4);
    g.strokeStyle = 'rgba(120,40,10,0.3)'; g.lineWidth = 1.4; for (let i = 1; i < 5; i++) { const y = 306 + i * 12; g.beginPath(); g.moveTo(292 - (y - 306) * 1.29, y); g.lineTo(292 + (y - 306) * 1.29, y); g.stroke(); }
    if (snow) this.poly(g, [[216, 364], [292, 308], [368, 364], [352, 358], [292, 318], [232, 358]], '#fbfdff');
    this.rect(g, 258, 340, 68, 18, '#fff6e0', O, 1.8, 5);
    g.fillStyle = '#7a4a2a'; g.font = '700 11px "PingFang SC","Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('酥饼小馆', 292, 349.5);
    // awning (red / white scallops)
    for (let i = 0; i < 8; i++) { const x = 228 + i * 16.5; g.fillStyle = i % 2 ? '#fffaf2' : '#e0483c'; g.beginPath(); g.moveTo(x, 400); g.lineTo(x + 16.5, 400); g.lineTo(x + 16.5, 414); g.arc(x + 8.25, 414, 8.25, 0, Math.PI); g.closePath(); g.fill(); }
    g.strokeStyle = O; g.lineWidth = 2; g.beginPath(); g.moveTo(226, 400); g.lineTo(360, 400); g.stroke();
    this.win(g, 238, 426, 46, 28, env);
    this.rect(g, 300, 422, 28, 42, '#8a5a3a', O, 2.2, 3); g.fillStyle = '#ffe3a3'; g.beginPath(); g.arc(323, 444, 2, 0, Math.PI * 2); g.fill();
    // menu board + barrel
    this.poly(g, [[336, 464], [344, 436], [356, 436], [362, 464]], '#3f4a42', O, 1.6); g.strokeStyle = '#f4efe0'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(343, 443 + i * 6); g.lineTo(357, 443 + i * 6); g.stroke(); }

    /* 颜颜's tall studio */
    this.rect(g, 414, 302, 112, 162, '#e7c6dc', O, 2.4);
    this.poly(g, [[406, 308], [470, 248], [534, 308]], '#7b3a63', O, 2.4);
    if (snow) this.poly(g, [[410, 304], [470, 250], [530, 304], [514, 298], [470, 260], [426, 298]], '#fbfdff');
    // big arched studio window with an easel inside
    g.beginPath(); g.moveTo(438, 372); g.lineTo(438, 338); g.arc(470, 338, 32, Math.PI, 0); g.lineTo(502, 372); g.closePath(); g.fillStyle = env.lightsOn ? '#ffd98a' : '#cfe6ee'; g.fill(); g.strokeStyle = O; g.lineWidth = 2.2; g.stroke();
    g.strokeStyle = O; g.lineWidth = 1.3; g.beginPath(); g.moveTo(470, 306); g.lineTo(470, 372); g.moveTo(438, 344); g.lineTo(502, 344); g.stroke();
    g.strokeStyle = '#8a6a50'; g.lineWidth = 2; g.beginPath(); g.moveTo(480, 370); g.lineTo(488, 348); g.lineTo(496, 370); g.stroke(); this.rect(g, 479, 346, 18, 13, '#fffaf0', '#8a6a50', 1.2); g.fillStyle = '#6fb2ff'; g.fillRect(481, 353, 14, 4);
    // balcony
    this.rect(g, 432, 376, 76, 6, '#7b3a63', O, 1.6); for (let x = 436; x < 508; x += 8) { g.strokeStyle = O; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, 382); g.lineTo(x, 392); g.stroke(); } this.rect(g, 432, 390, 76, 4, '#7b3a63', O, 1.4);
    for (const [x, c] of [[440, '#ff8fa3'], [500, '#ffcf5a']]) { this.rect(g, x - 5, 366, 10, 9, '#c98a5e', O, 1.2); g.fillStyle = c; g.beginPath(); g.arc(x, 363, 5, 0, Math.PI * 2); g.fill(); }
    this.rect(g, 456, 418, 28, 46, '#5a7a6a', O, 2.2, 3); this.win(g, 463, 424, 14, 14, env, true);
    for (const [x, y, c] of [[426, 430, '#6fb2ff'], [432, 446, '#ffcf5a'], [500, 438, '#ff8fa3'], [512, 452, '#86c07a'], [420, 452, '#7b3a63']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 4, 3, 0.5, 0, Math.PI * 2); g.fill(); }
    this.win(g, 424, 404, 22, 18, env);
  },
  quay(g, env) {
    const O = this.OL, snow = env.season === 'winter';
    // street (cobbles) + plaza + sea wall
    this.poly(g, [[0, 462], [640, 462], [650, 540], [0, 540]], snow ? '#e8ecee' : '#d9c7a3');
    const r = this.rng(5);
    g.strokeStyle = snow ? 'rgba(160,170,180,0.4)' : 'rgba(120,96,70,0.35)'; g.lineWidth = 1.1;
    for (let y = 468; y < 538; y += 9) for (let x = (y % 18 ? 0 : 10); x < 640; x += 20) { g.beginPath(); g.ellipse(x + r() * 3, y, 8, 3.4, 0, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 462, 640, 6);
    // wall face
    this.poly(g, [[0, 540], [650, 540], [656, 566], [0, 566]], '#9a8f84', O, 2);
    g.strokeStyle = 'rgba(40,30,25,0.4)'; g.lineWidth = 1.2; for (let x = 0; x < 650; x += 34) { g.beginPath(); g.moveTo(x, 540); g.lineTo(x, 566); g.stroke(); } g.beginPath(); g.moveTo(0, 553); g.lineTo(652, 553); g.stroke();
    g.fillStyle = 'rgba(60,110,90,0.35)'; g.fillRect(0, 560, 654, 6);
    // bollards + coiled rope
    for (const x of [60, 470]) { this.rect(g, x - 7, 524, 14, 18, '#3b3f4a', O, 1.6, 4); this.rect(g, x - 9, 520, 18, 6, '#4a505c', O, 1.4, 3); }
    g.strokeStyle = '#c9a77a'; g.lineWidth = 2.4; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(84, 532 - i * 2.5, 12 - i * 2, 4 - i * 0.6, 0, 0, Math.PI * 2); g.stroke(); }
    // crates by the pier root
    this.rect(g, 596, 498, 24, 22, '#b98a5e', O, 1.8); this.rect(g, 604, 478, 20, 20, '#c99a6a', O, 1.8); g.strokeStyle = O; g.lineWidth = 1; g.beginPath(); g.moveTo(596, 509); g.lineTo(620, 509); g.moveTo(604, 488); g.lineTo(624, 488); g.stroke();
    // bench by the sea
    this.rect(g, 540, 494, 44, 5, '#9a6a44', O, 1.4, 2); this.rect(g, 540, 484, 44, 4, '#9a6a44', O, 1.2, 2); for (const x of [544, 578]) this.rect(g, x, 498, 3, 12, '#3b3f4a');
    // the planter (the plants themselves are per frame)
    this.rect(g, 576, 456, 48, 14, '#9a6a44', O, 1.8, 3); g.fillStyle = '#6b4f3a'; g.fillRect(579, 456, 42, 4);
  },
  pier(g, env) {
    const O = this.OL;
    // posts into the water
    for (let x = 640; x <= 968; x += 40) { this.rect(g, x - 5, 556, 10, 76, '#6e4a32', O, 1.6); g.fillStyle = 'rgba(40,90,90,0.4)'; g.fillRect(x - 5, 600, 10, 30); }
    // deck: top surface + front face
    this.poly(g, [[612, 544], [978, 544], [978, 560], [612, 560]], '#c49a6c', O, 2);
    g.strokeStyle = 'rgba(80,50,30,0.4)'; g.lineWidth = 1.2; for (let x = 620; x < 978; x += 13) { g.beginPath(); g.moveTo(x, 545); g.lineTo(x - 2, 559); g.stroke(); }
    this.poly(g, [[612, 560], [978, 560], [978, 568], [612, 568]], '#8a6440', O, 1.8);
    // lantern poles
    for (const x of [700, 820, 940]) { this.rect(g, x - 2.5, 486, 5, 60, '#3b3f4a'); g.strokeStyle = '#3b3f4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 488); g.quadraticCurveTo(x + 6, 478, x, 474); g.stroke(); this.rect(g, x - 6, 474, 12, 14, '#3b3f4a', null, 0, 3); this.rect(g, x - 4, 477, 8, 8, env.lightsOn ? '#ffe39a' : '#dfe9ec', null, 0, 2); }
    // rope rail between the poles
    g.strokeStyle = '#c9a77a'; g.lineWidth = 1.6; for (const [a, b] of [[700, 820], [820, 940]]) { g.beginPath(); g.moveTo(a, 512); g.quadraticCurveTo((a + b) / 2, 526, b, 512); g.stroke(); }
    // life ring
    g.lineWidth = 4.5; g.strokeStyle = '#ff8a6b'; g.beginPath(); g.arc(760, 520, 9, 0, Math.PI * 2); g.stroke(); g.strokeStyle = '#ffffff'; g.setLineDash([5, 5]); g.beginPath(); g.arc(760, 520, 9, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  },
  rocks(g, env) {
    const O = this.OL, snow = env.season === 'winter';
    this.poly(g, [[958, 600], [966, 556], [990, 520], [1010, 488], [1040, 462], [1100, 446], [1200, 438], [1200, 640], [1060, 636], [990, 620]], '#8f877c', O, 2.2);
    this.poly(g, [[990, 520], [1010, 488], [1040, 462], [1100, 446], [1200, 438], [1200, 470], [1110, 476], [1050, 492], [1012, 530]], '#a89f92');
    if (snow) this.poly(g, [[1010, 488], [1040, 462], [1100, 446], [1200, 438], [1200, 452], [1100, 460], [1046, 474]], '#fbfdff');
    g.strokeStyle = 'rgba(40,30,25,0.35)'; g.lineWidth = 1.4; for (const [a, b, c, d] of [[1000, 560, 1040, 540], [1060, 600, 1110, 570], [1130, 520, 1180, 500], [1080, 500, 1120, 490]]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2, b - 8, c, d); g.stroke(); }
    // tide pools
    g.fillStyle = '#6fb6c8'; for (const [x, y, rx] of [[1030, 560, 14], [1110, 590, 18]]) { g.beginPath(); g.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = O; g.lineWidth = 1.2; g.stroke(); }
    g.fillStyle = '#ff8a6b'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; g.lineTo(1114 + Math.cos(a) * 5, 586 + Math.sin(a) * 5); g.lineTo(1114 + Math.cos(a + 0.63) * 2, 586 + Math.sin(a + 0.63) * 2); } g.fill();
    // stone steps up to the keeper's cottage
    for (let i = 0; i < 4; i++) this.rect(g, 1010 + i * 10, 520 - i * 17, 26, 6, '#b8afa2', O, 1.2, 2);
    // keeper's cottage
    this.rect(g, 996, 404, 90, 52, '#f4f1ea', O, 2.2);
    this.poly(g, [[988, 410], [1041, 372], [1094, 410]], '#3f6b55', O, 2.2);
    if (snow) this.poly(g, [[992, 407], [1041, 374], [1090, 407], [1076, 402], [1041, 382], [1006, 402]], '#fbfdff');
    this.rect(g, 1034, 422, 22, 34, '#3f6b55', O, 2, 3); this.win(g, 1004, 418, 20, 18, env); this.win(g, 1062, 418, 18, 18, env);
    // books stacked by the door
    for (let i = 0; i < 3; i++) this.rect(g, 1062, 448 - i * 5, 16, 5, ['#b5492f', '#e7b84a', '#5f8e75'][i], O, 1);
  },
  lighthouse(g, env) {
    const O = this.OL, x = 1120, yb = 446, yt = 202;
    const wb = 30, wt = 19, at = y => wb + (wt - wb) * ((yb - y) / (yb - yt));
    g.save(); g.beginPath(); g.moveTo(x - wb, yb); g.lineTo(x - wt, yt); g.lineTo(x + wt, yt); g.lineTo(x + wb, yb); g.closePath(); g.clip();
    for (let i = 0; i < 6; i++) { const y0 = yb - (yb - yt) * i / 6, y1 = yb - (yb - yt) * (i + 1) / 6; g.fillStyle = i % 2 ? '#d9573f' : '#f6f2ea'; g.fillRect(x - wb, y1, wb * 2, y0 - y1); }
    const sh = g.createLinearGradient(x - wb, 0, x + wb, 0); sh.addColorStop(0, 'rgba(255,255,255,0.18)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(20,30,40,0.3)'); g.fillStyle = sh; g.fillRect(x - wb, yt, wb * 2, yb - yt);
    g.restore();
    g.strokeStyle = O; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x - wb, yb); g.lineTo(x - wt, yt); g.moveTo(x + wb, yb); g.lineTo(x + wt, yt); g.stroke();
    this.rect(g, x - 5, 300, 10, 16, '#2c3b46', O, 1.4, 4); this.rect(g, x - 4, 380, 8, 12, '#2c3b46', O, 1.4, 3);
    this.rect(g, x - 28, yt - 6, 56, 7, '#3b3f4a', O, 1.8, 2);
    g.strokeStyle = '#3b3f4a'; g.lineWidth = 1.4; for (let xx = x - 26; xx <= x + 26; xx += 6.5) { g.beginPath(); g.moveTo(xx, yt - 6); g.lineTo(xx, yt - 16); g.stroke(); } g.beginPath(); g.moveTo(x - 27, yt - 16); g.lineTo(x + 27, yt - 16); g.stroke();
    this.rect(g, x - 15, yt - 40, 30, 34, env.lightsOn ? '#fff1c2' : '#cfe6ee', O, 2, 3);
    g.strokeStyle = O; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, yt - 40); g.lineTo(x, yt - 6); g.stroke();
    this.poly(g, [[x - 20, yt - 40], [x, yt - 62], [x + 20, yt - 40]], '#d9573f', O, 2);
    g.fillStyle = '#3b3f4a'; g.beginPath(); g.arc(x, yt - 64, 3, 0, Math.PI * 2); g.fill();
  },
  windows(g, env) {
    for (const [x, y, r] of [[160, 403, 26], [261, 440, 34], [470, 345, 44], [436, 413, 20], [1014, 427, 20], [1071, 427, 18], [118, 431, 14], [470, 431, 14]]) this.glow(g, x, y, r, 'rgba(255,214,140,0.38)');
  },

  /* ---------- per-frame props ---------- */
  rowboat(g, x, y, col, rot) {
    const O = this.OL; g.save(); g.translate(x, y); g.rotate(rot);
    this.poly(g, [[-34, -8], [34, -8], [26, 6], [-26, 6]], col, O, 2);
    this.poly(g, [[-34, -8], [34, -8], [32, -4], [-32, -4]], '#fffaf2');
    g.strokeStyle = '#8a6440'; g.lineWidth = 3; g.beginPath(); g.moveTo(-8, -10); g.lineTo(-30, 8); g.stroke();
    g.restore();
    g.fillStyle = 'rgba(20,50,70,0.25)'; g.beginPath(); g.ellipse(x, y + 9, 34, 4, 0, 0, Math.PI * 2); g.fill();
  },
  sailboat(g, x, y, t, env) {
    const O = this.OL;
    g.fillStyle = 'rgba(20,50,70,0.28)'; g.beginPath(); g.ellipse(x, y + 32, 70, 6, 0, 0, Math.PI * 2); g.fill();
    // mast + furled sail + pennant
    this.rect(g, x + 22, y - 122, 5, 124, '#7a5232', O, 1.6);
    this.poly(g, [[x + 28, y - 116], [x + 66, y - 12], [x + 28, y - 12]], '#fffaf2', O, 1.8);
    g.strokeStyle = 'rgba(120,110,100,0.4)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + 30, y - 80); g.lineTo(x + 52, y - 40); g.stroke();
    const f = Math.sin(t * 4) * 3; this.poly(g, [[x + 27, y - 122], [x + 50, y - 116 + f], [x + 27, y - 110]], '#e0483c', O, 1.4);
    // cabin with a porthole and a little lantern
    this.rect(g, x - 40, y - 26, 44, 26, '#f6e3c0', O, 2, 4); this.poly(g, [[x - 46, y - 24], [x - 18, y - 36], [x + 10, y - 24]], '#2c4a7a', O, 2);
    this.win(g, x - 30, y - 20, 12, 12, env, true);
    this.rect(g, x + 50, y - 34, 8, 10, '#3b3f4a', O, 1.2, 2); g.fillStyle = env.lightsOn ? '#ffe39a' : '#dfe9ec'; g.fillRect(x + 52, y - 32, 4, 6);
    // hull with stripes
    this.poly(g, [[x - 66, y], [x + 68, y], [x + 54, y + 30], [x - 52, y + 30]], '#2c6a9a', O, 2.2);
    this.poly(g, [[x - 66, y], [x + 68, y], [x + 66, y + 6], [x - 64, y + 6]], '#fffaf2');
    g.fillStyle = '#e0483c'; g.fillRect(x - 60, y + 14, 116, 4);
    g.fillStyle = '#fffaf2'; g.font = '700 10px "PingFang SC","Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('小帆号', x + 22, y + 24);
    // mooring rope to the pier
    g.strokeStyle = '#c9a77a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 62, y + 2); g.quadraticCurveTo(x - 80, y - 10, x - 86, y - 34); g.stroke();
  },
  garden(g, x, y, stage, t, env) {
    if (stage < 0) { g.fillStyle = 'rgba(80,60,40,0.5)'; for (const dx of [-12, 0, 12]) { g.beginPath(); g.ellipse(x + dx, y - 15, 5, 2, 0, 0, Math.PI * 2); g.fill(); } return; }
    const sw = Math.sin(t * 1.6) * 1.5;
    for (const dx of [-14, 0, 14]) {
      const h = [4, 12, 20, 26][stage];
      g.strokeStyle = '#4e8a48'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + dx, y - 14); g.quadraticCurveTo(x + dx + sw, y - 14 - h * 0.6, x + dx + sw * 1.4, y - 14 - h); g.stroke();
      if (stage >= 1) { g.fillStyle = '#78b066'; g.beginPath(); g.ellipse(x + dx - 4, y - 18 - h * 0.3, 4, 2, -0.6, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(x + dx + 4, y - 20 - h * 0.4, 4, 2, 0.6, 0, Math.PI * 2); g.fill(); }
      if (stage === 2) { g.fillStyle = '#8fd0e8'; g.beginPath(); g.ellipse(x + dx + sw * 1.4, y - 16 - h, 3, 4.5, 0, 0, Math.PI * 2); g.fill(); }
      if (stage >= 3) { const cx = x + dx + sw * 1.4, cy = y - 16 - h; for (let i = 0; i < 5; i++) { const a = i * 1.2566 + t * 0.3; g.fillStyle = env.night || env.eve ? '#bff4ff' : '#8fd8f0'; g.beginPath(); g.ellipse(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 3.4, 2.2, a, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#fff3a8'; g.beginPath(); g.arc(cx, cy, 2.2, 0, Math.PI * 2); g.fill(); }
    }
  },
  /** Market stall: back (poles, awning, sign) or front (counter with goods). */
  stall(g, x, y, id, front, t) {
    const O = this.OL, C = HarborCats.LOOKS[id], col = C.accent, col2 = id === 'hb_fan' ? '#ffffff' : '#fffaf2';
    const A = y - 108; // awning line (above the stallholder's ears)
    if (!front) {
      for (const dx of [-40, 40]) this.rect(g, x + dx - 2, A, 4, y + 10 - A, '#7a5232', O, 1.2);
      for (let i = 0; i < 6; i++) { const xx = x - 44 + i * 14.67; g.fillStyle = i % 2 ? col2 : col; g.beginPath(); g.moveTo(xx, A - 10); g.lineTo(xx + 14.67, A - 10); g.lineTo(xx + 14.67, A + 2); g.arc(xx + 7.33, A + 2, 7.33, 0, Math.PI); g.closePath(); g.fill(); }
      g.strokeStyle = O; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 46, A - 10); g.lineTo(x + 46, A - 10); g.stroke();
      this.rect(g, x - 18, A - 26, 36, 14, '#fff6e0', O, 1.4, 4);
      g.fillStyle = '#5a3a26'; g.font = '700 9px "PingFang SC","Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText({ hb_lang: '鱼饵', hb_yan: '画摊', hb_su: '小吃', hb_ye: '种子', hb_fan: '收鱼' }[id], x, A - 19);
      return;
    }
    const cy = y - 6; // counter top (in front of the cat's legs)
    this.rect(g, x - 42, cy, 84, 20, '#c99a6a', O, 1.8, 3);
    g.fillStyle = 'rgba(80,50,30,0.25)'; g.fillRect(x - 40, cy + 9, 80, 2);
    if (id === 'hb_lang') for (let i = 0; i < 4; i++) { this.rect(g, x - 32 + i * 17, cy - 13, 11, 13, '#cfe6ee', O, 1.2, 2); g.fillStyle = '#c0603e'; g.fillRect(x - 32 + i * 17, cy - 13, 11, 4); }
    if (id === 'hb_yan') { for (let i = 0; i < 3; i++) { const bx = x - 26 + i * 26; g.fillStyle = ['#6fb2ff', '#ff8fa3', '#ffcf5a'][i]; g.beginPath(); g.arc(bx, cy - 6, 6.5, 0, Math.PI * 2); g.fill(); g.strokeStyle = O; g.lineWidth = 1.2; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(bx - 2.4, cy - 8.4, 2, 0, Math.PI * 2); g.fill(); } }
    if (id === 'hb_su') { this.rect(g, x - 34, cy - 9, 26, 9, '#fffaf2', O, 1.2, 4); for (let i = 0; i < 3; i++) { g.fillStyle = '#e8b878'; g.beginPath(); g.arc(x - 28 + i * 7, cy - 11, 3.4, 0, Math.PI * 2); g.fill(); } g.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + 22 + Math.sin(t * 2 + i) * 2, cy - 12 - ((t * 10 + i * 6) % 18), 2.2, 0, Math.PI * 2); g.fill(); } this.rect(g, x + 12, cy - 9, 20, 9, '#3b3f4a', O, 1.2, 3); }
    if (id === 'hb_ye') for (let i = 0; i < 4; i++) { this.rect(g, x - 34 + i * 18, cy - 12, 11, 12, '#f6efdc', O, 1, 1); g.fillStyle = '#5f8e75'; g.beginPath(); g.arc(x - 28.5 + i * 18, cy - 6, 2.6, 0, Math.PI * 2); g.fill(); }
    if (id === 'hb_fan') { this.rect(g, x - 34, cy - 9, 68, 9, '#8a6440', O, 1.2, 2); for (let i = 0; i < 3; i++) { g.fillStyle = ['#ffb86b', '#7fb3d0', '#e8806a'][i]; g.beginPath(); g.ellipse(x - 18 + i * 18, cy - 10, 7, 2.8, 0, 0, Math.PI * 2); g.fill(); } }
  },
};

/* ==========================================================================
   HARBOR UI — the neighbor card (in the scene) and the sheets (gift / cook / market / journal / garden)
   ========================================================================== */
const HarborUI = {
  cur: null,
  _faces: new Map(),
  face(id, size, mood = 'neutral') { const k = `${id}|${size}|${mood}`; let v = this._faces.get(k); if (!v) { v = Portraits.svg(id, { size, mood }); this._faces.set(k, v); } return v; },
  card() { return HarborScene.el?.querySelector('.hb-card'); },
  heartsHTML(id) {
    const h = Harbor.hearts(id); let s = '';
    for (let i = 0; i < 10; i++) s += `<span class="hb-h${i < h.lv ? ' on' : i === h.lv && h.next ? ' part' : ''}"${i === h.lv && h.next ? ` style="--p:${Math.round(h.frac * 100)}%"` : ''}>${icon('heart', 12)}</span>`;
    return `<span class="hb-hearts" title="好感 ${h.pts}${h.next ? ' / ' + h.next : '（满）'}" aria-label="${h.lv} 心">${s}</span>`;
  },
  open(id) {
    if (!HARBOR_CATS[id]) return;
    this.cur = id; Harbor.greet(id);
    HarborScene.meGoTo?.(id); // V5-Q: 团子 walks over to chat
    Clock.hold('harbor-card');
    const a = HarborScene.actors[id]; if (a && a.vis && HarborScene.maxX() > 0) HarborScene.focusX(a.x);
    this.render();
    HarborScene._chips();
    GameBus.emit('harbor:card', id);
  },
  close(silent) {
    const el = this.card(); this.cur = null; Clock.release('harbor-card');
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
    if (!silent) HarborScene._chips?.();
  },
  tick() { if (this.cur) { const el = this.card(); if (el && el._sig !== this._sig(this.cur)) this.render(); } },
  _sig(id) { const c = Harbor.c(id), w = Harbor.where(id); return [c.pts, c.talkDay, c.giftDay, c.ev, w.label, Harbor.companion(), Harbor._cur[id], Harbor._mood[id], Harbor.mealsLeft()].join('|'); },
  render() {
    const id = this.cur, el = this.card(); if (!id || !el) return;
    const C = HARBOR_CATS[id], c = Harbor.c(id), d = Harbor.today(), w = Harbor.where(id), hh = Harbor.hearts(id);
    const talked = c.talkDay === d, gifted = c.giftDay === d, ev = Harbor.nextEvent(id), evReady = ev && Harbor.present(id);
    const inv = Harbor.canInvite(id), mood = Harbor._mood[id] || (w.asleep ? 'neutral' : 'neutral');
    const line = Harbor._cur[id] || (w.asleep ? C.lines.sleep : w.away ? Harbor._fmt(C.lines.busy) : '');
    const nextEv = C.events[c.ev];
    const btn = (a, ic, label, o = {}) => `<button class="btn hb-act${o.primary ? ' btn-primary' : ''}${o.fresh ? ' fresh' : ''}" data-a="${a}" ${o.disabled ? 'aria-disabled="true"' : ''} ${o.title ? `title="${_esc(o.title)}"` : ''}>${icon(ic, 18)}<span>${label}</span></button>`;
    el.innerHTML = `<button class="hb-x" aria-label="关闭">${icon('close', 20)}</button>
      <div class="hb-card-top">
        <div class="hb-card-av" style="background:${Portraits.BG[id]}">${this.face(id, 96, mood)}</div>
        <div class="hb-card-meta"><div class="hb-card-name">${_esc(C.name)}<small>${_esc(C.role)}</small></div>
          ${this.heartsHTML(id)}
          <div class="hb-card-where">${icon(w.asleep ? 'sleep' : w.away ? 'boat' : 'time', 14)}${_esc(w.label || '')}</div></div>
      </div>
      <div class="hb-card-bubble" aria-live="polite">${_esc(line || C.blurb)}</div>
      <div class="hb-acts">
        ${btn('talk', 'info', '聊天', { fresh: !talked && Harbor.present(id), disabled: !Harbor.present(id), title: talked ? '今天聊过了' : '每天第一次聊天：好感 +2' })}
        ${btn('gift', 'gift', gifted ? '已送礼' : '送礼', { disabled: gifted || !Harbor.present(id) })}
        ${evReady ? btn('event', 'heart', '心事', { primary: true }) : ''}
        ${hh.lv >= HARBOR_COMPANION_HEARTS ? btn('invite', 'fishing', Harbor.companion() === id ? '约好了' : '一起钓鱼', { disabled: !inv.ok, title: inv.ok ? HARBOR_COMPANION[id].desc : inv.why }) : ''}
        ${id === 'hb_su' && Harbor.ensure().recipes.length ? btn('cook', 'food', '下厨') : ''}
        ${w.market ? btn('stall', 'shop', '逛摊子') : ''}
      </div>
      <div class="hb-card-foot">${icon('star', 12)}${nextEv ? (hh.lv >= nextEv.hearts ? `心事「${_esc(nextEv.title)}」${Harbor.present(id) ? '：点「心事」' : '：等TA回来'}` : `${nextEv.hearts} 心时会有心事 ${c.ev + 1}/3`) : '三段心事都听完了'}
        ${hh.lv >= HARBOR_COMPANION_HEARTS ? ` · 陪钓：${_esc(HARBOR_COMPANION[id].name)}` : ` · ${HARBOR_COMPANION_HEARTS} 心可邀请陪钓`}</div>`;
    el.classList.remove('hidden');
    el._sig = this._sig(id);
    UIManager._injectIcons?.(el);
    el.querySelector('.hb-x').onclick = () => this.close();
    el.querySelectorAll('.hb-act').forEach(b => b.onclick = () => this.act(b.dataset.a, b));
  },
  act(a, b) {
    const id = this.cur; if (!id) return;
    if (b && b.getAttribute('aria-disabled') === 'true') { const t = b.getAttribute('title'); if (t) Game.notify?.(t, 'info'); return; }
    if (a === 'talk') { const r = Harbor.talk(id); this.render(); this._pop(); if (r && r.gained) this._float('+' + HARBOR_TALK_PTS); }
    else if (a === 'gift') this.gift(id);
    else if (a === 'event') { this.close(true); Harbor.playEvent(id, () => { if (HarborScene.active) this.open(id); }); }
    else if (a === 'invite') { if (Harbor.invite(id)) { HarborScene.say(id, Harbor._fmt(HARBOR_CATS[id].lines.fish.start[0]), 3); this.render(); } }
    else if (a === 'cook') this.cook();
    else if (a === 'stall') this.market(id);
  },
  _pop() { const b = this.card()?.querySelector('.hb-card-bubble'); if (b) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } },
  _float(txt) { const p = this.card()?.querySelector('.hb-card-av'); if (!p) return; const f = document.createElement('span'); f.className = 'npc-float'; f.innerHTML = `${icon('heart', 16)}${txt}`; p.appendChild(f); setTimeout(() => f.remove(), 1300); },

  gift(id) {
    const gs = Game.state, C = HARBOR_CATS[id], opts = Harbor.giftOptions(gs);
    const order = { love: 0, like: 1, ok: 2, dislike: 3 };
    opts.sort((x, y) => order[Harbor.giftKind(id, x.val)] - order[Harbor.giftKind(id, y.val)]);
    const TAG = { love: `<span class="gift-tag love">${icon('heart', 12)}最爱</span>`, like: '<span class="gift-tag like">喜欢</span>', ok: '', dislike: '<span class="gift-tag hb-dis">不喜欢</span>' };
    const nm = v => typeof v === 'number' ? FISH_TYPES[v]?.name : V3H.itemName(v);
    const thumb = o => o.fish ? UIManager._fishThumbOf(o.fish, 96, 78, 'width:48px;height:38px;object-fit:contain;') : o.item ? `<span class="hb-gift-ic">${icon(ICON_FOR?.[o.item] || 'gift', 26)}</span>` : UIManager._fishThumb(o.val);
    const card = UIManager.p5Modal(`
      <div class="gift-head"><div class="gift-av" style="background:${Portraits.BG[id]}">${this.face(id, 64, 'happy')}</div>
        <div><h3 class="p5c-title" style="text-align:left;margin:0">送礼给${_esc(C.name)}</h3>
        <div class="gift-favs">最爱：${C.loves.map(nm).filter(Boolean).join('、')}<br>喜欢：${C.likes.map(nm).filter(Boolean).join('、')}</div></div></div>
      <div class="gift-list">${opts.length ? opts.map(o => `<button class="gift-row" data-k="${o.key}"><span class="gift-th">${thumb(o)}</span><span class="gift-nm">${_esc(o.name)}<small>${_esc(o.sub || '')}</small></span>${TAG[Harbor.giftKind(id, o.val)]}</button>`).join('')
        : `<div class="empty-state"><div class="empty-ic">${icon('basket', 28)}</div><div>鱼篮是空的，先去钓几条鱼吧！</div></div>`}</div>
      <div class="p5c-actions"><button class="btn hb-cancel">算了</button></div>`, 'p6-gift hb-sheet', { dismissable: true });
    if (!card) return;
    card.querySelector('.hb-cancel').onclick = () => UIManager.p5CloseModal();
    card.querySelectorAll('.gift-row').forEach(b => b.onclick = () => {
      UIManager.p5CloseModal(true);
      const r = Harbor.give(id, b.dataset.k); if (!r) return;
      this.render(); this._pop(); this._float((r.pts > 0 ? '+' : '') + r.pts);
      HarborScene.say(id, r.kind === 'love' ? '♥♥♥' : r.kind === 'like' ? '♥' : r.kind === 'dislike' ? '呜……' : '谢谢！', 2.2);
    });
  },
  cook() {
    const gs = Game.state, h = Harbor.ensure(gs), left = Harbor.mealsLeft();
    const rows = Object.entries(HARBOR_RECIPES).map(([rid, R]) => {
      const known = h.recipes.includes(rid), ing = known ? Harbor.ingredients(rid, gs) : null;
      const what = ing ? ing.map(p => FISH_TYPES[p.type].name).join('、') : known ? '食材不够' : '还没学会';
      return `<div class="hb-row${known ? '' : ' locked'}"><span class="hb-row-ic">${icon(known ? 'food' : 'lock', 22)}</span>
        <span class="hb-row-t"><b>${_esc(R.name)}</b><small>${_esc(R.desc)}</small><small class="hb-row-ing">${known ? '会用掉：' : ''}${_esc(what)}</small></span>
        <button class="btn btn-sm ${ing && left > 0 ? 'btn-primary' : ''}" data-r="${rid}" ${ing && left > 0 ? '' : 'aria-disabled="true"'}>做一份</button></div>`;
    }).join('');
    const card = UIManager.p5Modal(`
      <div class="gift-head"><div class="gift-av" style="background:${Portraits.BG.hb_su}">${this.face('hb_su', 64, 'hungry')}</div>
        <div><h3 class="p5c-title" style="text-align:left;margin:0">酥饼的厨房</h3><div class="gift-favs">做好就吃，马上恢复体力。今天还能吃 ${left} 顿。</div></div></div>
      <div class="hb-list">${rows}</div>
      <div class="p5c-actions"><button class="btn hb-cancel">关闭</button></div>`, 'hb-sheet', { dismissable: true });
    if (!card) return;
    card.querySelector('.hb-cancel').onclick = () => UIManager.p5CloseModal();
    card.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      const r = Harbor.cook(b.dataset.r);
      Game.notify?.(r.ok ? r.text : r.why, r.ok ? 'success' : 'warning');
      if (r.ok) { HarborScene.say('hb_su', '趁热吃！', 2.4); this.cook(); this.render(); }
    });
  },
  market(focus) {
    const gs = Game.state, open = Harbor.marketOpen(), mk = Harbor.isMarketDay();
    const wanted = Harbor.wanted();
    const stall = id => {
      const S = HARBOR_MARKET.stalls[id], w = Harbor.where(id);
      let body = '';
      if (S.sells) body = S.sells.map((it, i) => {
        const left = Harbor.stockLeft(id, i), name = it.item ? V3H.itemName(it.item) + (it.n > 1 ? ' ×' + it.n : '') : it.name;
        const desc = it.item ? (HARBOR_ITEMS[it.item]?.desc || (DECOR_DEFS[it.item] ? `鱼缸装饰 · 美观 ${DECOR_DEFS[it.item].beauty}` : '')) : it.desc;
        const ok = open && left > 0 && gs.coins >= it.price;
        return `<div class="hb-row"><span class="hb-row-ic">${icon(ICON_FOR?.[it.item] || 'food', 22)}</span><span class="hb-row-t"><b>${_esc(name)}</b><small>${_esc(desc)} · 剩 ${left}</small></span>
          <button class="btn btn-sm ${ok ? 'btn-primary' : ''}" data-buy="${id}:${i}" ${ok ? '' : 'aria-disabled="true"'}>${icon('coin', 14)}${it.price}</button></div>`;
      }).join('');
      if (S.buys) {
        const fish = Harbor.giftOptions(gs).filter(o => !o.item && (!o.fish || !o.fish.nick));
        body = `<div class="hb-wanted">今天特别想要：${wanted.map(t => `<span class="hb-chipw">${_esc(FISH_TYPES[t].name)} ×${HARBOR_MARKET.wantedMult}</span>`).join('')}<small>其他鱼 ×${HARBOR_MARKET.buyMult}</small></div>` +
          (fish.length ? fish.slice(0, 12).map(o => { const p = Harbor.fishPrice(o.key, gs); return p ? `<div class="hb-row"><span class="hb-row-ic">${icon('fish', 22)}</span><span class="hb-row-t"><b>${_esc(o.name)}</b><small>${_esc(o.sub)} · 平时 ${p.base}</small></span>
            <button class="btn btn-sm ${open ? 'btn-primary' : ''}" data-sell="${o.key}" ${open ? '' : 'aria-disabled="true"'}>卖 ${p.price}</button></div>` : ''; }).join('') : `<div class="hb-empty">鱼篮里没有鱼可以卖。</div>`);
      }
      return `<section class="hb-stall${focus === id ? ' on' : ''}" data-id="${id}"><div class="hb-stall-h"><span class="hb-stall-av" style="background:${Portraits.BG[id]}">${this.face(id, 36, 'happy')}</span><b>${_esc(S.title)}</b><small>${_esc(w.market ? '在摊子上' : '')}</small></div>${body}</section>`;
    };
    const note = open ? `营业中 · 到 ${HARBOR_MARKET.close}:00 收摊` : mk ? (getGameHour() < HARBOR_MARKET.open ? `今天是集市日，${HARBOR_MARKET.open}:00 开张` : '今天的集市已经收摊啦') : `每周六 ${HARBOR_MARKET.open}:00–${HARBOR_MARKET.close}:00 · 下次：${this._nextMarket()}`;
    const card = UIManager.p5Modal(`
      <div class="p5c-ic">${icon('shop', 28)}</div><h3 class="p5c-title">港湾集市日</h3><div class="p5c-body hb-mk-note">${_esc(note)}</div>
      <div class="hb-list hb-market">${HARBOR_IDS.map(stall).join('')}</div>
      <div class="p5c-actions"><button class="btn hb-cancel">关闭</button></div>`, 'hb-sheet hb-market-sheet', { dismissable: true });
    if (!card) return;
    card.querySelector('.hb-cancel').onclick = () => UIManager.p5CloseModal();
    if (focus) setTimeout(() => card.querySelector(`.hb-stall[data-id="${focus}"]`)?.scrollIntoView({ block: 'nearest' }), 30);
    card.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { if (b.getAttribute('aria-disabled') === 'true') { Game.notify?.(open ? '买不了：金币不足或卖完了' : '集市还没开张', 'info'); return; } const [nid, i] = b.dataset.buy.split(':'); const r = Harbor.buy(nid, Number(i)); Game.notify?.(r.ok ? r.text : r.why, r.ok ? 'success' : 'warning'); if (r.ok) { HarborScene.say(nid, '谢谢惠顾！', 2); this.market(nid); } });
    card.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { if (b.getAttribute('aria-disabled') === 'true') { Game.notify?.('集市还没开张', 'info'); return; } const r = Harbor.sellFish(b.dataset.sell); Game.notify?.(r.ok ? r.text : r.why, r.ok ? 'success' : 'warning'); if (r.ok) { HarborScene.say('hb_fan', '成交！', 2); this.market('hb_fan'); } });
  },
  _nextMarket() { const d = Harbor.today(); for (let i = 1; i <= 7; i++) if (Harbor.isMarketDay(d + i)) return `${Clock.dateLabel(d + i)}（${i} 天后）`; return ''; },
  garden() {
    const gs = Game.state, h = Harbor.ensure(gs), st = h.garden ? Harbor.gardenStage() : -1, seeds = gs.inventory?.hb_seed || 0;
    const txt = st < 0 ? (seeds ? `花圃空着。你有 ${seeds} 颗海灯花种子，种一颗吧？` : '花圃空着。集市日在页先生的种子摊买海灯花种子，种下三天就会开花。') : st >= HARBOR_GARDEN_DAYS ? '海灯花开了！淡蓝色的花瓣在微微发光。' : `海灯花在长大（${['刚种下', '发芽了', '长出花苞'][st]}），还要 ${HARBOR_GARDEN_DAYS - st} 天开花。`;
    const can = st < 0 ? seeds > 0 : st >= HARBOR_GARDEN_DAYS;
    const card = UIManager.p5Modal(`<div class="p5c-ic">${icon('plant', 28)}</div><h3 class="p5c-title">港湾小花圃</h3><div class="p5c-body">${_esc(txt)}</div>
      <div class="p5c-actions"><button class="btn hb-cancel">关闭</button>${st < 0 || st >= HARBOR_GARDEN_DAYS ? `<button class="btn btn-primary hb-do" ${can ? '' : 'aria-disabled="true"'}>${st < 0 ? '种下' : '收获'}</button>` : ''}</div>`, 'p5-confirm hb-sheet', { dismissable: true });
    if (!card) return;
    card.querySelector('.hb-cancel').onclick = () => UIManager.p5CloseModal();
    card.querySelector('.hb-do')?.addEventListener('click', e => { if (e.currentTarget.getAttribute('aria-disabled') === 'true') { Game.notify?.('没有海灯花种子', 'info'); return; } UIManager.p5CloseModal(true); const r = st < 0 ? Harbor.plant() : Harbor.harvest(); Game.notify?.(r.ok ? r.text : r.why, r.ok ? 'success' : 'warning'); });
  },
  journal() {
    const h = Harbor.ensure(), gs = Game.state;
    const nm = v => typeof v === 'number' ? FISH_TYPES[v]?.name : V3H.itemName(v);
    const cats = HARBOR_IDS.map(id => {
      const C = HARBOR_CATS[id], hh = Harbor.hearts(id), c = Harbor.c(id);
      return `<div class="hb-row hb-jrow"><span class="hb-stall-av" style="background:${Portraits.BG[id]}">${this.face(id, 44, 'happy')}</span>
        <span class="hb-row-t"><b>${_esc(C.name)}<small> · ${_esc(C.role)}</small></b>${this.heartsHTML(id)}<small>${_esc(C.blurb)}</small><small>最爱：${C.loves.map(nm).filter(Boolean).join('、')} · 不喜欢：${C.dislikes.map(nm).filter(Boolean).join('、')}</small><small>心事 ${c.ev}/3 · 家：${_esc(C.homeName)}</small></span></div>`;
    }).join('');
    const tips = Object.entries(HARBOR_TIPS).map(([k, T]) => `<div class="hb-row${h.tips.includes(k) ? '' : ' locked'}"><span class="hb-row-ic">${icon(h.tips.includes(k) ? 'fishing' : 'lock', 20)}</span><span class="hb-row-t"><b>${_esc(T.name)}</b><small>${h.tips.includes(k) ? _esc(T.desc) : `${_esc(Harbor.name(T.from))}的心事里会教你`}</small></span></div>`).join('');
    const comp = HARBOR_IDS.map(id => `<div class="hb-row${Harbor.hearts(id).lv >= HARBOR_COMPANION_HEARTS ? '' : ' locked'}"><span class="hb-row-ic">${icon('fishing', 20)}</span><span class="hb-row-t"><b>${_esc(Harbor.name(id))} · ${_esc(HARBOR_COMPANION[id].name)}</b><small>${_esc(HARBOR_COMPANION[id].desc)}</small></span></div>`).join('');
    const rec = Object.entries(HARBOR_RECIPES).map(([k, R]) => `<div class="hb-row${h.recipes.includes(k) ? '' : ' locked'}"><span class="hb-row-ic">${icon(h.recipes.includes(k) ? 'food' : 'lock', 20)}</span><span class="hb-row-t"><b>${_esc(R.name)}</b><small>${_esc(R.desc)}</small></span></div>`).join('');
    const card = UIManager.p5Modal(`<div class="p5c-ic">${icon('anchor', 28)}</div><h3 class="p5c-title">港湾日志</h3>
      <div class="hb-list hb-journal"><div class="divider-label">猫邻居</div>${cats}<div class="divider-label">钓鱼窍门</div>${tips}<div class="divider-label">陪钓（${HARBOR_COMPANION_HEARTS} 心）</div>${comp}<div class="divider-label">酥饼的食谱</div>${rec}
      <div class="ql-foot">${icon('info', 14)}每周六是港湾集市日；小花圃种海灯花；邻居们每天会在委托板上托你办一件事。</div></div>
      <div class="p5c-actions"><button class="btn hb-cancel">关闭</button></div>`, 'hb-sheet', { dismissable: true });
    if (!card) return;
    card.querySelector('.hb-cancel').onclick = () => UIManager.p5CloseModal();
    void gs;
  },
};
