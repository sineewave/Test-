'use strict';
// AquaWorld — V3-G 夏日祭：捞金鱼小游戏（纸网会破）
/* ==========================================================================
   GOLDFISH SCOOPING (金鱼捞り) — a ~30 s minigame at the summer festival stall.
   Top-down tub of goldfish. Press / touch = dip the paper scoop (poi) into the water, move to chase
   a fish, release = lift: fish under the paper are scooped into the bowl. The wet paper weakens while
   it is in the water (faster when you swish it around) and every fish lifted costs strength by its size;
   at 0 the paper tears (the fish drops back). 3 pois, 30 seconds.
   Fish: red 红金鱼 (1 pt), calico 花金鱼 (2 pts, smaller), black 黑龙睛 (3 pts, quick).
   GameEvents.matsuriResult(count, score) pays the rewards. Clock is held while playing (+20 min after).
   Test hooks: GoldfishScoop.st (state), .fish, .finish().
   ========================================================================== */
const GFS_TIME = 30, GFS_POIS = 3;

const GoldfishScoop = {
  st: null, fish: [],

  open() {
    let ov = document.getElementById('evg-scoop');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'evg-scoop'; ov.className = 'evg-scoop hidden';
      ov.innerHTML = `<canvas class="gfs-cv" aria-label="捞金鱼"></canvas>
        <div class="gfs-hud"><span class="gfs-pill gfs-time">${icon('time', 16)}<b>30</b></span><span class="gfs-pill gfs-score">${icon('fish', 16)}<b>0</b></span><span class="gfs-pill gfs-poi"></span></div>
        <div class="gfs-card"></div>`;
      (document.getElementById('game-shell') || document.body).appendChild(ov);
      this._bind(ov.querySelector('.gfs-cv'));
    }
    this.ov = ov; this.cv = ov.querySelector('.gfs-cv');
    ov.classList.remove('hidden');
    Clock.hold('scoop');
    this.st = { phase: 'intro', t: 0, left: GFS_TIME, pois: GFS_POIS, dur: 1, down: false, px: 0, py: 0, vx: 0, vy: 0, bowl: [], score: 0, tear: 0, splash: [], msg: null };
    this._resize(); this._spawn();
    this._card(`<div class="gfs-kicker">${icon('lantern', 18)}夏日祭 · 金鱼摊</div>
      <h3>捞金鱼</h3>
      <p>按住把纸网放进水里，追到金鱼下面，<b>松开</b>就捞起来！</p>
      <p class="gfs-small">纸网泡久了、甩得太快都会变软，鱼越大越容易破。一共 ${GFS_POIS} 张纸网，${GFS_TIME} 秒。<br>红金鱼 1 分 · 花金鱼 2 分 · 黑龙睛 3 分</p>
      <div class="gfs-acts"><button class="btn gfs-no">下次再来</button><button class="btn btn-primary gfs-go">开始！</button></div>`);
    this.ov.querySelector('.gfs-go').onclick = () => this.start();
    this.ov.querySelector('.gfs-no').onclick = () => this.close();
    this._hud();
    cancelAnimationFrame(this._raf); this._last = performance.now();
    const loop = now => { if (!this.st) return; const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now; this._update(dt); this._draw(); this._raf = requestAnimationFrame(loop); };
    this._raf = requestAnimationFrame(loop);
  },
  start() {
    const s = this.st; if (!s) return;
    s.phase = 'play'; s.left = GFS_TIME; s.t = 0;
    this._card(null); AudioManager.sfxButton?.();
  },
  close() {
    cancelAnimationFrame(this._raf);
    if (this.ov) this.ov.classList.add('hidden');
    Clock.release('scoop');
    this.st = null;
  },
  /** End of the round: rewards card. */
  finish() {
    const s = this.st; if (!s || s.phase === 'done') return;
    s.phase = 'done'; s.down = false;
    const n = s.bowl.length;
    const res = typeof GameEvents !== 'undefined' ? GameEvents.matsuriResult(n, s.score) : { chips: '', lines: [] };
    Clock.release('scoop'); Clock.advance(20); Clock.hold('scoop');
    AudioManager.sfxCatchChime?.(n >= 6 ? 'rare' : 'common', n >= 3);
    const left = typeof GameEvents !== 'undefined' ? GameEvents.matsuriPlaysLeft() : 0;
    this._card(`<div class="gfs-kicker">${icon('lantern', 18)}夏日祭 · 金鱼摊</div>
      <h3>${n ? `捞到 ${n} 条金鱼！` : '一条也没捞到…'}</h3>
      <p class="gfs-big">${s.score} 分</p>
      ${res.lines.map(l => `<p class="gfs-small">${_esc(l)}</p>`).join('')}
      ${res.chips ? `<div class="gfs-chips">${res.chips}</div>` : ''}
      <div class="gfs-acts">${left > 0 ? `<button class="btn gfs-again">再玩一次（剩 ${left} 次）</button>` : ''}<button class="btn btn-primary gfs-ok">收下</button></div>`);
    this.ov.querySelector('.gfs-ok').onclick = () => this.close();
    const ag = this.ov.querySelector('.gfs-again'); if (ag) ag.onclick = () => { this.close(); GameEvents.openScoop(); };
    try { UIManager.updateHUD(); } catch (e) { /* */ }
  },

  _card(html) {
    const c = this.ov.querySelector('.gfs-card');
    if (!html) { c.classList.add('hidden'); c.innerHTML = ''; return; }
    c.innerHTML = html; c.classList.remove('hidden');
  },
  _hud() {
    const s = this.st; if (!s || !this.ov) return;
    const tm = this.ov.querySelector('.gfs-time b'), sc = this.ov.querySelector('.gfs-score b'), po = this.ov.querySelector('.gfs-poi');
    const L = Math.ceil(s.left);
    if (tm && tm.textContent !== String(L)) tm.textContent = L;
    if (sc && sc.textContent !== String(s.score)) sc.textContent = s.score;
    const ph = `${s.pois}|${Math.round(s.dur * 10)}`;
    if (po && po._k !== ph) { po._k = ph; po.innerHTML = `纸网 ${'●'.repeat(s.pois)}${'○'.repeat(Math.max(0, GFS_POIS - s.pois))}<i style="width:${Math.round(s.dur * 100)}%"></i>`; }
  },

  /* ---------- layout / fish ---------- */
  _resize() {
    const r = this.ov.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(280, r.width); this.H = Math.max(360, r.height); this.dpr = dpr;
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    const R = Math.min(this.W * 0.44, (this.H - 150) * 0.5);
    this.tub = { x: this.W / 2, y: this.H / 2 + 22, r: R };
    this.bowlPos = { x: this.W - Math.min(70, this.W * 0.14), y: this.H - 64 };
    this.poiR = Math.max(28, Math.min(46, R * 0.2));
  },
  _spawn() {
    const T = this.tub; this.fish = [];
    const kinds = ['red', 'red', 'red', 'red', 'red', 'red', 'red', 'red', 'calico', 'calico', 'calico', 'black', 'black', 'red'];
    for (const k of kinds) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * T.r * 0.75;
      this.fish.push({ k, x: T.x + Math.cos(a) * d, y: T.y + Math.sin(a) * d, a: Math.random() * Math.PI * 2, sp: 30 + Math.random() * 30, turn: 0, ph: Math.random() * 6,
        size: k === 'black' ? 1.05 : k === 'calico' ? 0.85 : 0.9 + Math.random() * 0.35, pts: k === 'black' ? 3 : k === 'calico' ? 2 : 1, flee: 0, caught: false });
    }
  },

  /* ---------- input ---------- */
  _bind(cv) {
    const pt = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', e => { const s = this.st; if (!s || s.phase !== 'play') return; e.preventDefault(); cv.setPointerCapture?.(e.pointerId); const p = pt(e); s.px = p.x; s.py = p.y; this._dip(); });
    cv.addEventListener('pointermove', e => { const s = this.st; if (!s) return; const p = pt(e); s.vx = p.x - s.px; s.vy = p.y - s.py; s.px = p.x; s.py = p.y; s.moved = (s.moved || 0) + Math.hypot(s.vx, s.vy); });
    const up = e => { const s = this.st; if (!s || !s.down) return; e.preventDefault?.(); this._lift(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { const s = this.st; if (s) s.down = false; });
    window.addEventListener('resize', () => { if (this.st && this.ov && !this.ov.classList.contains('hidden')) { this._resize(); } });
  },
  _inTub(x, y) { const T = this.tub; return Math.hypot(x - T.x, y - T.y) < T.r - 6; },
  _dip() {
    const s = this.st; if (s.pois <= 0 || s.tear > 0) return;
    s.down = true; s.dipT = 0;
    if (this._inTub(s.px, s.py)) {
      s.splash.push({ x: s.px, y: s.py, t: 0 });
      // a splashy dip startles fish right under it
      for (const f of this.fish) if (!f.caught && Math.hypot(f.x - s.px, f.y - s.py) < this.poiR * 1.6 && Math.random() < 0.35) { f.flee = 0.6; f.a = Math.atan2(f.y - s.py, f.x - s.px); }
      AudioManager.sfxPlop?.();
    }
  },
  _lift() {
    const s = this.st; s.down = false;
    if (!this._inTub(s.px, s.py)) return;
    const under = this.fish.filter(f => !f.caught && Math.hypot(f.x - s.px, f.y - s.py) < this.poiR * 0.78).slice(0, 3);
    if (!under.length) { s.splash.push({ x: s.px, y: s.py, t: 0 }); return; }
    for (const f of under) {
      s.dur -= 0.16 * f.size + (f.k === 'black' ? 0.06 : 0);
      if (s.dur <= 0) { this._tear(); f.flee = 0.8; break; }
      f.caught = true; f.fly = 0; f.fx = s.px; f.fy = s.py; f.slot = s.bowl.length;
      s.bowl.push(f.k); s.score += f.pts;
      AudioManager.sfxCoin?.();
    }
    this._hud();
  },
  _tear() {
    const s = this.st; s.dur = 0; s.tear = 0.9; s.down = false; s.pois--;
    s.msg = { text: '啊，纸网破了！', t: 0 };
    AudioManager.sfxSnap?.();
  },

  /* ---------- simulation ---------- */
  _update(dt) {
    const s = this.st; if (!s) return;
    s.t += dt;
    if (s.phase === 'play') {
      s.left -= dt;
      if (s.down && s.pois > 0 && this._inTub(s.px, s.py)) {
        const sp = Math.hypot(s.vx, s.vy) / Math.max(dt, 0.008);
        s.dur -= dt * (0.05 + Math.min(1.4, sp / 900) * 0.4);
        s.dipT = (s.dipT || 0) + dt;
        if (s.dur <= 0) this._tear();
      }
      s.vx *= 0.5; s.vy *= 0.5;
      if (s.tear > 0) { s.tear -= dt; if (s.tear <= 0) { s.tear = 0; if (s.pois > 0) { s.dur = 1; s.msg = { text: '换一张新纸网', t: 0 }; } } }
      if (s.left <= 0 || (s.pois <= 0 && s.tear <= 0) || this.fish.every(f => f.caught)) this.finish();
      this._hud();
    }
    const T = this.tub;
    for (const f of this.fish) {
      if (f.caught) { f.fly = Math.min(1, (f.fly || 0) + dt * 2.2); continue; }
      f.ph += dt * (f.flee > 0 ? 18 : 8);
      let want = f.a + Math.sin(s.t * 0.7 + f.ph * 0.13) * 0.9 * dt;
      // the poi in the water pushes fish away a little (black ones are skittish)
      if (s.down && s.phase === 'play') {
        const d = Math.hypot(f.x - s.px, f.y - s.py);
        if (d < this.poiR * 2.2 && d > this.poiR * 0.5) { const away = Math.atan2(f.y - s.py, f.x - s.px); want += Math.sin(away - f.a) * dt * (f.k === 'black' ? 3 : 1.2); }
      }
      const dc = Math.hypot(f.x - T.x, f.y - T.y);
      if (dc > T.r * 0.78) { const back = Math.atan2(T.y - f.y, T.x - f.x); want += Math.sin(back - f.a) * dt * 4; }
      for (const o of this.fish) { // keep a little personal space (no clumps)
        if (o === f || o.caught) continue;
        const dx = f.x - o.x, dy = f.y - o.y, dd = dx * dx + dy * dy;
        if (dd < 2500 && dd > 0.01) {
          want += Math.sin(Math.atan2(dy, dx) - f.a) * dt * 3;
          // and a soft positional nudge so fish never stack into one blob
          if (dd < 1156) { const d = Math.sqrt(dd), push = (34 - d) * 0.5 * Math.min(1, dt * 6); f.x += dx / d * push; f.y += dy / d * push; }
        }
      }
      f.a = want;
      const v = f.sp * (f.flee > 0 ? 4 : 1) * (f.k === 'black' ? 1.25 : 1);
      f.x += Math.cos(f.a) * v * dt; f.y += Math.sin(f.a) * v * dt;
      if (f.flee > 0) f.flee -= dt;
      if (dc > T.r - 14) { const k = (T.r - 14) / dc; f.x = T.x + (f.x - T.x) * k; f.y = T.y + (f.y - T.y) * k; f.a += Math.PI * 0.6; }
    }
    for (const p of s.splash) p.t += dt;
    s.splash = s.splash.filter(p => p.t < 0.8);
    if (s.msg) { s.msg.t += dt; if (s.msg.t > 1.4) s.msg = null; }
  },

  /* ---------- drawing ---------- */
  _drawFish(x, f, X, Y, a, sc) {
    const sz = 13 * f.size * sc, wag = Math.sin(f.ph) * 0.45;
    const body = f.k === 'black' ? '#2a2630' : f.k === 'calico' ? '#f4ece4' : '#ff6a3c', fin = f.k === 'black' ? '#3c3644' : f.k === 'calico' ? '#ffd0b0' : '#ff9a6a';
    x.save(); x.translate(X, Y); x.rotate(a);
    x.fillStyle = 'rgba(0,20,40,0.18)'; x.beginPath(); x.ellipse(3, 4, sz * 1.05, sz * 0.5, 0, 0, Math.PI * 2); x.fill();
    // tail fan
    x.save(); x.translate(-sz * 0.85, 0); x.rotate(wag);
    x.fillStyle = fin; x.globalAlpha = 0.85; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-sz * 0.9, -sz * 0.9, -sz * 1.15, -sz * 0.4); x.quadraticCurveTo(-sz * 0.7, 0, -sz * 1.15, sz * 0.4); x.quadraticCurveTo(-sz * 0.9, sz * 0.9, 0, 0); x.fill();
    x.restore(); x.globalAlpha = 1;
    x.fillStyle = fin; x.beginPath(); x.ellipse(sz * 0.1, -sz * 0.45, sz * 0.32, sz * 0.14, -0.6 + wag * 0.3, 0, Math.PI * 2); x.ellipse(sz * 0.1, sz * 0.45, sz * 0.32, sz * 0.14, 0.6 - wag * 0.3, 0, Math.PI * 2); x.fill();
    x.fillStyle = body; x.beginPath(); x.ellipse(0, 0, sz, sz * 0.52, 0, 0, Math.PI * 2); x.fill();
    if (f.k === 'calico') { x.fillStyle = '#ff6a3c'; x.beginPath(); x.ellipse(-sz * 0.2, -sz * 0.1, sz * 0.3, sz * 0.22, 0.4, 0, Math.PI * 2); x.fill(); x.fillStyle = '#2a2630'; x.beginPath(); x.ellipse(sz * 0.35, sz * 0.15, sz * 0.16, sz * 0.12, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.ellipse(sz * 0.15, -sz * 0.18, sz * 0.5, sz * 0.12, 0, 0, Math.PI * 2); x.fill();
    const ey = f.k === 'black' ? sz * 0.34 : sz * 0.26, er = f.k === 'black' ? sz * 0.17 : sz * 0.1;
    x.fillStyle = '#111'; x.beginPath(); x.arc(sz * 0.62, -ey, er, 0, Math.PI * 2); x.arc(sz * 0.62, ey, er, 0, Math.PI * 2); x.fill();
    x.restore();
  },
  _draw() {
    const s = this.st, x = this.cv.getContext('2d'), W = this.W, H = this.H, T = this.tub, d = this.dpr; if (!s) return;
    x.setTransform(d, 0, 0, d, 0, 0);
    // festival night: navy sky, lantern string, stall awning
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1a1840'); bg.addColorStop(1, '#3a2048'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = '#c8302c'; x.fillRect(0, 0, W, 34); x.fillStyle = '#fff4e0';
    for (let i = 0; i < W / 40 + 1; i++) { x.beginPath(); x.moveTo(i * 40, 34); x.quadraticCurveTo(i * 40 + 20, 52, i * 40 + 40, 34); x.fill(); }
    for (let i = 0; i < 7; i++) {
      const lx = (i + 0.5) * W / 7, ly = 62 + Math.sin(i * 1.7) * 6, k = 0.75 + 0.25 * Math.sin(s.t * 2 + i);
      const g = x.createRadialGradient(lx, ly, 2, lx, ly, 30); g.addColorStop(0, `rgba(255,170,90,${0.5 * k})`); g.addColorStop(1, 'rgba(255,120,60,0)');
      x.fillStyle = g; x.fillRect(lx - 30, ly - 30, 60, 60);
      x.fillStyle = i % 2 ? '#ff7a4a' : '#ffd06a'; x.beginPath(); x.ellipse(lx, ly, 8, 10, 0, 0, Math.PI * 2); x.fill();
    }
    // the tub
    x.fillStyle = '#2a5a8a'; x.beginPath(); x.arc(T.x, T.y, T.r + 12, 0, Math.PI * 2); x.fill();
    const wg = x.createRadialGradient(T.x - T.r * 0.3, T.y - T.r * 0.3, T.r * 0.1, T.x, T.y, T.r);
    wg.addColorStop(0, '#9fdcf0'); wg.addColorStop(1, '#3f8fc0'); x.fillStyle = wg; x.beginPath(); x.arc(T.x, T.y, T.r, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 2; x.beginPath(); x.arc(T.x, T.y, T.r - 3, Math.PI * 1.1, Math.PI * 1.6); x.stroke();
    const sc = Math.max(0.8, Math.min(1.6, T.r / 150));
    for (const f of this.fish) if (!f.caught) this._drawFish(x, f, f.x, f.y, f.a, sc);
    // light caustic wobble on top
    x.save(); x.beginPath(); x.arc(T.x, T.y, T.r, 0, Math.PI * 2); x.clip(); x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const yy = T.y - T.r + (i + 0.5) * T.r / 3; x.beginPath(); for (let xx = T.x - T.r; xx <= T.x + T.r; xx += 12) x.lineTo(xx, yy + Math.sin(xx * 0.05 + s.t * 1.5 + i) * 4); x.stroke(); }
    x.restore();
    for (const p of s.splash) { x.strokeStyle = `rgba(255,255,255,${0.7 * (1 - p.t / 0.8)})`; x.lineWidth = 1.5; x.beginPath(); x.arc(p.x, p.y, this.poiR * (0.6 + p.t * 1.2), 0, Math.PI * 2); x.stroke(); }
    // bowl with the catch
    const B = this.bowlPos;
    x.fillStyle = 'rgba(200,235,255,0.35)'; x.beginPath(); x.ellipse(B.x, B.y, 44, 30, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(230,248,255,0.8)'; x.lineWidth = 2; x.stroke();
    x.font = `700 13px ${_FISH_UI_FONT}`; x.textAlign = 'center'; x.fillStyle = 'rgba(255,244,224,0.85)'; x.fillText(`鱼碗 ${s.bowl.length}`, B.x, B.y + 48);
    this.fish.forEach((f, i) => {
      if (!f.caught) return;
      const k = 1 - Math.pow(1 - f.fly, 3), slot = (f.slot || 0) % 6; void i;
      const tx = B.x - 22 + (slot % 3) * 22, ty = B.y - 8 + Math.floor(slot / 3) * 14;
      const X = f.fx + (tx - f.fx) * k, Y = f.fy + (ty - f.fy) * k - Math.sin(k * Math.PI) * 60;
      this._drawFish(x, f, X, Y, f.a + s.t * (f.fly < 1 ? 6 : 0.6), sc * (1 - 0.45 * k));
    });
    // the poi (paper scoop) following the pointer
    if (s.phase === 'play') {
      const R = this.poiR, inW = s.down && this._inTub(s.px, s.py);
      x.save(); x.translate(s.px, s.py);
      x.strokeStyle = '#ff5a8a'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(R * 0.7, R * 0.7); x.lineTo(R * 1.9, R * 1.9); x.stroke();
      const wet = 1 - Math.max(0, s.dur);
      x.fillStyle = s.tear > 0 ? 'rgba(255,255,255,0.08)' : `rgba(255,255,255,${(inW ? 0.32 : 0.75) - wet * 0.2})`;
      x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
      if (s.tear > 0) { x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 1.2; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.moveTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95); x.lineTo(Math.cos(a + 0.2) * R * 0.55, Math.sin(a + 0.2) * R * 0.55); } x.stroke(); }
      x.strokeStyle = '#ff5a8a'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.stroke();
      if (inW) { x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, R + 6 + Math.sin(s.t * 8) * 2, 0, Math.PI * 2); x.stroke(); }
      x.restore();
    }
    if (s.msg) { x.save(); x.globalAlpha = Math.min(1, (1.4 - s.msg.t) * 2); x.font = `800 20px ${_FISH_UI_FONT}`; x.textAlign = 'center'; x.fillStyle = '#fff4e0'; x.fillText(s.msg.text, W / 2, T.y - T.r - 22); x.restore(); }
  },
};
