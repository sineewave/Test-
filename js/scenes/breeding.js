'use strict';
// AquaWorld — 繁育室场景
/* ============================================
   BREEDING ROOM ENVIRONMENT (procedural)
   Warm, dense and private: a floating-plant mat shades the surface, warm light
   falls through its gaps, sword plants and crypts crowd the sides, a java-moss
   carpet covers the floor and two broad anubias leaves hold the eggs.
   Layers: bg (static: water, light, blurred plant walls, floating mat)
     → plants (animated) → mid (static: egg leaves, sponge filter, moss carpet)
     → dappled light on the moss, rays, far snow, filter bubbles
     … eggs / fry / fish drawn by BreedingScene …
     → near snow, dark foreground fronds
   ============================================ */
const BREED_PAL = {
  top:[26,42,36], mid:[48,70,48], low:[58,68,42], warm:[255,198,124],
  far:[56,78,48], near:[38,58,34], haze:[84,92,58],
  moss:[50,78,34], mossDeep:[22,36,18], mossHi:[132,156,70],
  leafDark:[28,62,34], leaf:[56,104,56], leafHi:[116,156,80],
  crypt:[86,96,50], cryptHi:[150,140,78],
};
const BREED_RAYS = [
  { xf:0.16, wf:0.07, a:0.20, period:33, ph:0.0, drift:0.02 },
  { xf:0.38, wf:0.11, a:0.16, period:41, ph:2.0, drift:0.02 },
  { xf:0.56, wf:0.05, a:0.13, period:29, ph:4.1, drift:0.02 },
  { xf:0.72, wf:0.08, a:0.10, period:37, ph:1.3, drift:0.02 },
];

class BreedEnv {
  constructor() {
    this.key = ''; this.caus = new EnvCaustics(); this.snow = new EnvSnow(23);
    this.rays = new EnvRays(BREED_RAYS, -0.22); this.bubbles = []; this.bt = 0;
  }
  /** Top of the moss carpet at x (soft cushions). */
  mossTopAt(x) {
    const u = x / this.W;
    return this.floor - this.amp * (0.55 + 0.25 * Math.sin(u * 9.1 + 0.7) + 0.2 * Math.sin(u * 23.7 + 2.2));
  }
  ensure(W, H, dpr) {
    const key = `${Math.round(W)}|${Math.round(H)}|${dpr}`;
    if (key !== this.key) { this.key = key; this.build(W, H, dpr); }
  }

  build(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    const mossH = this.mossH = Math.round(Env.clamp(H * 0.11, 48, 96));
    this.floor = H - mossH; this.amp = mossH * 0.3;
    const S = this.S = Env.clamp(Math.sqrt(W * H) / 1000, 0.5, 1.25);
    const P = BREED_PAL, rnd = Env.rng(4242), kq = Env.clamp(W / 1200, 0.45, 1.2);

    // ── static background ───────────────────────────────
    const bg = this.bg = Env.layer(W, H, dpr), g = bg.g;
    const wg = g.createLinearGradient(0, 0, 0, H);
    wg.addColorStop(0, Env.css(P.top)); wg.addColorStop(0.35, Env.css(P.mid));
    wg.addColorStop(0.78, Env.css(P.low)); wg.addColorStop(1, Env.css(Env.mix(P.low, [0, 0, 0], 0.3)));
    g.fillStyle = wg; g.fillRect(0, 0, W, H);
    const wl = g.createRadialGradient(W * 0.3, H * 0.02, 0, W * 0.3, H * 0.02, Math.max(W, H) * 0.8);
    wl.addColorStop(0, Env.css(P.warm, 0.22)); wl.addColorStop(0.5, Env.css(P.warm, 0.07)); wl.addColorStop(1, Env.css(P.warm, 0));
    g.fillStyle = wl; g.fillRect(0, 0, W, H);
    // blurred walls of plants: two depths, tallest at the sides (privacy), open in the middle
    const wall = (scale, col, n, hMul, seed) => {
      const ly = Env.layer(W, H, dpr, scale), r = Env.rng(seed), fill = Env.css(col);
      for (let i = 0; i < n; i++) {
        const u = r(), side = Math.pow(Math.min(1, Math.abs(u - 0.5) * 2.2), 1.2);
        const len = H * (0.12 + side * (0.3 + r() * 0.25) + r() * 0.06) * hMul;
        Env.leaf(ly.g, { x: u * W, y: this.floor + mossH * 0.3, ang: -Math.PI / 2 + (r() - 0.5) * 0.9, len, wid: len * (0.1 + r() * 0.08), curl: (r() - 0.5) * 0.3 }, fill);
      }
      g.drawImage(ly.c, 0, 0, W, H);
    };
    wall(0.2, P.far, Math.round(70 * kq), 1.15, 5);
    const hz = g.createLinearGradient(0, H * 0.35, 0, this.floor);
    hz.addColorStop(0, Env.css(P.haze, 0)); hz.addColorStop(1, Env.css(P.haze, 0.3));
    g.fillStyle = hz; g.fillRect(0, H * 0.35, W, this.floor - H * 0.35 + mossH);
    wall(0.4, P.near, Math.round(40 * kq), 0.85, 9);
    // floating plants shading the surface, with gaps where the light falls through
    const mat = Env.layer(W, H, dpr, 0.5), mg = mat.g, gaps = BREED_RAYS.map(r => r.xf * W);
    for (let x = -20; x < W + 20; x += (14 + rnd() * 16) * S) {
      const gap = gaps.some(gx => Math.abs(gx - x) < W * 0.035);
      if (gap && rnd() < 0.85) continue;
      const r = (12 + rnd() * 16) * S, y = rnd() * H * 0.025;
      mg.fillStyle = 'rgba(18,30,20,0.92)'; mg.beginPath(); mg.ellipse(x, y, r, r * 0.45, 0, 0, Env.TAU); mg.fill();
      mg.fillStyle = 'rgba(70,96,52,0.35)'; mg.beginPath(); mg.ellipse(x, y + r * 0.2, r * 0.8, r * 0.22, 0, 0, Env.TAU); mg.fill();
      if (rnd() < 0.6) { // dangling roots
        const len = H * (0.04 + rnd() * 0.12);
        mg.strokeStyle = 'rgba(52,58,40,0.5)'; mg.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          const rx = x + (rnd() - 0.5) * r;
          mg.beginPath(); mg.moveTo(rx, y);
          mg.bezierCurveTo(rx + 4, y + len * 0.3, rx - 4, y + len * 0.6, rx + (rnd() - 0.5) * 6, y + len * (0.7 + rnd() * 0.3)); mg.stroke();
        }
      }
    }
    g.drawImage(mat.c, 0, 0, W, H);
    // soft vignette baked in
    const vg = g.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.62);
    vg.addColorStop(0, 'rgba(8,12,6,0)'); vg.addColorStop(1, 'rgba(8,12,6,0.45)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    // ── animated plants ─────────────────────────────────
    const blade = (x, y, h, w, cols, o = {}) => {
      const b = { x, y, h, w, profile: o.profile || 'leaf', segs: 10, amp: o.amp ?? (0.02 + rnd() * 0.03),
        period: 4.5 + rnd() * 2.5, ph: rnd() * Env.TAU, k: 1.5 + rnd(), lean: o.lean ?? 0, twist: o.twist || 0 };
      b.fill = Env.bladeFill(g, b, cols[0], cols[1], cols[2]);
      if (o.rib) b.rib = o.rib;
      return b;
    };
    const swordCols = [P.leafDark, P.leaf, P.leafHi], cryptCols = [Env.mix(P.crypt, [0, 0, 0], 0.35), P.crypt, P.cryptHi];
    this.plants = [];
    const rosette = (cx, n, hMin, hMax, wMin, wMax, cols, spread) => {
      for (let i = 0; i < n; i++) {
        const f = n > 1 ? i / (n - 1) - 0.5 : 0, x = cx + f * 14 * S;
        this.plants.push(blade(x, this.mossTopAt(x) + mossH * 0.35, H * (hMin + rnd() * (hMax - hMin)), (wMin + rnd() * (wMax - wMin)) * S, cols,
          { lean: f * spread + (rnd() - 0.5) * 0.08, rib: 'rgba(150,180,100,0.25)' }));
      }
    };
    rosette(W * 0.05, 7, 0.3, 0.5, 26, 38, swordCols, 0.7);
    rosette(W * 0.955, 7, 0.28, 0.46, 26, 36, swordCols, 0.7);
    rosette(W * 0.25, 5, 0.12, 0.2, 18, 24, swordCols, 0.9);
    rosette(W * 0.4, 4, 0.09, 0.15, 22, 30, cryptCols, 0.9);
    rosette(W * 0.63, 5, 0.1, 0.16, 22, 30, cryptCols, 0.9);
    rosette(W * 0.78, 5, 0.12, 0.22, 18, 24, swordCols, 0.9);
    for (let i = 0, n = Math.round(10 * kq); i < n; i++) { // a few ribbons between the rosettes
      const x = W * (0.12 + rnd() * 0.76), mid = Math.abs(x / W - 0.5) < 0.18;
      this.plants.push(blade(x, this.mossTopAt(x) + mossH * 0.3, H * (mid ? 0.08 + rnd() * 0.06 : 0.16 + rnd() * 0.16), (4 + rnd() * 3) * S,
        [P.leafDark, Env.mix(P.leaf, P.haze, 0.25), Env.mix(P.leafHi, P.haze, 0.2)], { profile: 'ribbon', twist: 2 + rnd() * 2, amp: 0.05 + rnd() * 0.04, lean: (rnd() - 0.5) * 0.15 }));
    }
    this.plants.sort((a, b) => b.h - a.h); // tall ones behind

    // ── static mid-ground: egg leaves, sponge filter, java moss carpet ──
    const mid = this.mid = Env.layer(W, H, dpr), m = mid.g;
    const len = Env.clamp(Math.min(W * 0.2, H * 0.3), 90, 250);
    this.eggLeaves = [
      { x: W * 0.11, y: this.floor - mossH * 0.55, ang: -0.3, len, wid: len * 0.26, curl: 0.05 },
      { x: W * 0.89, y: this.floor - mossH * 0.6, ang: Math.PI + 0.34, len: len * 0.92, wid: len * 0.25, curl: -0.05 },
    ];
    for (const L of this.eggLeaves) {
      // petiole down into the moss
      m.strokeStyle = 'rgba(48,82,42,1)'; m.lineWidth = Math.max(3, len * 0.035); m.lineCap = 'round';
      m.beginPath(); m.moveTo(L.x, L.y); m.quadraticCurveTo(L.x - Math.cos(L.ang) * len * 0.12, L.y + mossH * 0.3, L.x - Math.cos(L.ang) * len * 0.1, H); m.stroke();
      Env.shadow(m, ...Env.leafPoint(L, 0.5, 0), len * 0.5, len * 0.12, 0.25, [10, 16, 8]);
      const lg = m.createLinearGradient(L.x, L.y - L.wid, L.x, L.y + L.wid);
      lg.addColorStop(0, Env.css(Env.mix(P.leaf, P.leafHi, 0.35))); lg.addColorStop(1, Env.css(P.leafDark));
      Env.leaf(m, L, lg, 'rgba(170,200,120,0.45)', 'rgba(150,190,110,0.18)');
    }
    // sponge filter in the back-right corner: sponge on the moss, lift tube to the surface
    const sx = W * 0.935, sw = 30 * S, sh = 46 * S, sy = this.mossTopAt(sx) + mossH * 0.25;
    this.tube = { x: sx, top: H * 0.03, bottom: sy - sh, w: 9 * S };
    const tg = m.createLinearGradient(sx - this.tube.w / 2, 0, sx + this.tube.w / 2, 0);
    tg.addColorStop(0, 'rgba(180,200,180,0.22)'); tg.addColorStop(0.3, 'rgba(220,235,220,0.10)'); tg.addColorStop(1, 'rgba(160,180,160,0.25)');
    m.fillStyle = tg; m.fillRect(sx - this.tube.w / 2, this.tube.top, this.tube.w, this.tube.bottom - this.tube.top);
    const spg = m.createLinearGradient(sx - sw / 2, 0, sx + sw / 2, 0);
    spg.addColorStop(0, 'rgba(46,40,30,1)'); spg.addColorStop(0.4, 'rgba(84,74,52,1)'); spg.addColorStop(1, 'rgba(36,32,24,1)');
    m.fillStyle = spg; m.beginPath(); m.roundRect(sx - sw / 2, sy - sh, sw, sh, 5 * S); m.fill();
    Env.grain(m, sx - sw / 2, sy - sh, sw, sh, rnd, sw * sh * 0.5, [[[20, 18, 12], 0.4, 1.2], [[120, 108, 80], 0.25, 1]]);
    m.fillStyle = 'rgba(60,64,58,1)'; m.fillRect(sx - sw * 0.55, sy - sh - 4 * S, sw * 1.1, 5 * S);

    // java moss: dark cushion + thousands of tiny fronds (batched by tone)
    const mossPath = (gg, lift = 0) => {
      gg.beginPath(); gg.moveTo(0, H + 1);
      for (let x = 0; x <= W + 6; x += 6) gg.lineTo(x, this.mossTopAt(x) - lift);
      gg.lineTo(W, H + 1); gg.closePath();
    };
    const mgr = m.createLinearGradient(0, this.floor - this.amp, 0, H);
    mgr.addColorStop(0, Env.css(P.moss)); mgr.addColorStop(0.5, Env.css(Env.mix(P.moss, P.mossDeep, 0.5))); mgr.addColorStop(1, Env.css(P.mossDeep));
    mossPath(m); m.fillStyle = mgr; m.fill();
    const fuzz = (count, cols, yFrom, yTo, len) => {
      m.lineWidth = Math.max(0.8, S); m.lineCap = 'round';
      for (const [col, a] of cols) {
        m.strokeStyle = Env.css(col, a); m.beginPath();
        for (let i = 0; i < count / cols.length; i++) {
          const x = rnd() * W, top = this.mossTopAt(x), y = top + (yFrom + rnd() * (yTo - yFrom)) * (H - top);
          const an = -Math.PI / 2 + (rnd() - 0.5) * 2.2, l = len * (0.5 + rnd());
          m.moveTo(x, y); m.quadraticCurveTo(x + Math.cos(an) * l * 0.5 + 1, y + Math.sin(an) * l * 0.5, x + Math.cos(an) * l, y + Math.sin(an) * l);
        }
        m.stroke();
      }
    };
    const area = W * mossH;
    fuzz(area * 0.06, [[P.mossDeep, 0.6], [Env.mix(P.moss, P.mossDeep, 0.3), 0.6]], 0.15, 1, 7 * S);
    fuzz(area * 0.05, [[P.moss, 0.7], [Env.mix(P.moss, P.mossHi, 0.35), 0.6]], -0.02, 0.6, 6 * S);
    fuzz(W * 1.6, [[Env.mix(P.moss, P.mossHi, 0.6), 0.55], [P.mossHi, 0.4]], -0.04, 0.12, 5 * S);
    // a warm light catching the moss cushions
    const ml = m.createLinearGradient(0, this.floor - this.amp, 0, this.floor + mossH * 0.4);
    ml.addColorStop(0, Env.css(P.warm, 0.12)); ml.addColorStop(1, Env.css(P.warm, 0));
    mossPath(m); m.fillStyle = ml; m.fill();
    this.caus.build(W, H, this.floor - this.amp * 1.2, cg => {
      const gr = cg.createLinearGradient(0, this.floor - this.amp, 0, H);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)');
      mossPath(cg); cg.fillStyle = gr; cg.fill();
      for (const L of this.eggLeaves) Env.leaf(cg, L, 'rgba(0,0,0,0.7)');
    }, dpr, 1.3, 0.55);

    // ── foreground fronds ───────────────────────────────
    const fw = this.fw = Env.clamp(W * 0.15, 60, 220), fh = this.fh = Env.clamp(Math.min(H * 0.55, W * 0.6), 150, 460);
    const ffill = ['rgba(14,18,8,0.92)', 'rgba(40,48,22,0.84)'];
    const leavesL = [
      { x: -0.2 * fw, y: 0, ang: -1.32, len: fh * 0.95, wid: fw * 0.24, curl: 0.25 },
      { x: 0.02 * fw, y: 0, ang: -0.92, len: fh * 0.66, wid: fw * 0.27, curl: 0.3 },
      { x: -0.1 * fw, y: 0, ang: -0.5, len: fw * 1.2, wid: fw * 0.24, curl: 0.3 },
    ];
    this.frondL = new EnvFrond(fw * 1.5, fh, dpr, leavesL, ffill, 'rgba(110,120,60,0.3)', false);
    const leavesR = [
      { x: -0.1 * fw, y: 0, ang: -1.42, len: fh * 0.85, wid: fw * 0.22, curl: 0.22 },
      { x: 0.12 * fw, y: 0, ang: -0.98, len: fh * 0.62, wid: fw * 0.26, curl: 0.3 },
      { x: 0.08 * fw, y: 0, ang: -0.52, len: fw * 1.0, wid: fw * 0.22, curl: 0.28 },
    ];
    this.frondR = new EnvFrond(fw * 1.5, fh, dpr, leavesR, ffill, 'rgba(110,120,60,0.3)', true);
    this.rays.build(W, H, dpr);
    this.snow.resize(W, H, 0.8);
    this.bubbles.length = 0;
  }

  /** Egg i sits on one of the two broad leaves (alternating); overflow rests on the moss. */
  eggSpot(i) {
    const leaf = this.eggLeaves[i % 2], k = Math.floor(i / 2);
    // eggs are ~14px wide: keep them that far apart along the leaf, whatever its size
    const step = Math.max(0.1, 15 / leaf.len), cols = Math.max(2, Math.min(5, Math.floor(0.56 / step) + 1));
    if (k < cols * 2) {
      // a loose clutch along the midrib, second row just beside it
      const row = Math.floor(k / cols), c = k % cols;
      const u = 0.36 + c * step + row * step * 0.5, v = (row ? 0.3 : -0.12) + ((c * 7) % 3 - 1) * 0.1;
      const [x, y] = Env.leafPoint(leaf, u, v);
      return { x, y: y - 4 };
    }
    const x = this.W * (0.3 + ((i * 0.37) % 0.4));
    return { x, y: this.mossTopAt(x) + 4 };
  }

  update(dt, t) {
    this.snow.update(dt, t);
    const tb = this.tube;
    this.bt -= dt;
    if (this.bt <= 0) {
      this.bt = 0.18 + Math.random() * 0.25;
      this.bubbles.push({ x: tb.x + (Math.random() - 0.5) * tb.w * 0.4, y: tb.bottom, r: (1.4 + Math.random() * 1.6) * Math.max(0.8, this.S), v: 50 + Math.random() * 25, ph: Math.random() * 6 });
    }
    for (const b of this.bubbles) { b.y -= b.v * dt; b.x = tb.x + Math.sin(t * 3 + b.ph) * tb.w * 0.18; }
    this.bubbles = this.bubbles.filter(b => b.y > tb.top + 4);
  }

  drawBack(ctx, t, dt) {
    const W = this.W, H = this.H;
    this.update(dt, t);
    Env.blit(ctx, this.bg);
    for (const b of this.plants) Env.drawBlade(ctx, b, t);
    Env.blit(ctx, this.mid);
    this.caus.draw(ctx, t * 0.6, [255, 214, 150], 0.14);
    this.rays.draw(ctx, t, [255, 206, 140], 1);
    this.snow.draw(ctx, false, [230, 210, 160], 0.7);
    ctx.save();
    for (const b of this.bubbles) Env.drawBubble(ctx, b.x, b.y, b.r, 0.75);
    ctx.restore();
  }

  drawFront(ctx, t) {
    const W = this.W, H = this.H, fh = this.fh, fw = this.fw, d = this.dpr;
    this.snow.draw(ctx, true, [235, 215, 170], 0.75);
    ctx.save();
    this.frondL.draw(ctx, -fw * 0.2, H + fh * 0.04, Math.sin(t * Env.TAU / 6.8), 0.95, d);
    this.frondR.draw(ctx, W - this.frondR.w + fw * 0.2, H + fh * 0.08, -Math.sin(t * Env.TAU / 5.6 + 1.3), 0.95, d);
    ctx.restore();
  }
}

/* ============================================
   BREEDING SCENE  (繁育室场景)
   ============================================ */
class BreedingScene {
  constructor(canvas, gs) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.gs = gs;
    this.active = false;
    this.t = 0;
    this._fishA = null;
    this._fishB = null;
    // B4: animation state keyed by the egg / fry OBJECT, so removing one from the
    // middle of breedRoom.eggs / breedRoom.fry never shifts the others' animations.
    this._eggAnims = new WeakMap();
    this._fryAnimMap = new WeakMap();
    this._eggCount = 0;
    this._particles = [];
    this._heartTimer = 0;
    this.env = new BreedEnv();
    // The breeding room has no pointer input of its own (feeding is done from the
    // breed panel); the only listener is the viewport resize.
    this._onResize = () => this._clampToBounds();
    canvas.addEventListener('viewportresize', this._onResize);
  }

  get W(){ return viewSize(this.canvas).W; }
  get H(){ return viewSize(this.canvas).H; }

  /** The environment for the current canvas size (rebuilt on resize). */
  _env() { this.env.ensure(this.W, this.H, this.canvas.dpr||1); return this.env; }
  /** Lowest y fry may swim to: just above the moss carpet. */
  _fryMaxY() { return Math.min(this.H*0.92, this._env().floor - 4); }

  destroy() {
    this.canvas.removeEventListener('viewportresize', this._onResize);
    this.active = false; this._destroyed = true;
  }

  /** Compatibility views in breedRoom order (Game._checkBreedRoom reads _eggAnim[i]). */
  get _eggAnim() { return (this.gs.breedRoom?.eggs||[]).map(e => this._eggAnimFor(e)); }
  get _fryAnims() { return (this.gs.breedRoom?.fry||[]).map(f => this._fryAnimFor(f)); }

  _eggAnimFor(egg) {
    let ea = this._eggAnims.get(egg);
    if(!ea) {
      // eggs sit on the two broad anubias leaves (alternating); the slot is resolved
      // against the current layout so they stay on the leaf through resizes
      ea = { slot: this._eggCount++, pulse: Math.random()*Math.PI*2, col: this._eggColour(egg) };
      Object.defineProperty(ea, 'x', { get: () => this._env().eggSpot(ea.slot).x, enumerable: true });
      Object.defineProperty(ea, 'y', { get: () => this._env().eggSpot(ea.slot).y, enumerable: true });
      // freshly laid while we watch: drift down from the pair to the leaf (after the laying shimmer)
      // (laidAt is game-clock ms; layReal is the real ms of laying, for this animation only)
      if(this._layFx && Date.now() - (egg.layReal||0) < 4000) {
        ea.drop = { x: this._layFx.x + (Math.random()-0.5)*18, y: this._layFx.y + (Math.random()-0.5)*10, t0: (egg.layReal||Date.now()) + 650, sway: Math.random()*6.28 };
      }
      this._eggAnims.set(egg, ea);
    }
    return ea;
  }

  /** Pastel egg tint hinting at the baby's dominant base colour (from the predicted genome). */
  _eggColour(egg) {
    try {
      const c = Genetics2.express(migrateGenes(egg.genes, null, egg.offType)).base;
      return { h: c.h, s: Math.min(70, c.s * 0.75 + 8), l: Math.max(64, Math.min(82, c.l + 22)) };
    } catch(e) { return { h: 40, s: 55, l: 74 }; }
  }

  /** Courtship countdown (0–60, Infinity when not courting). Phase 7: Game.nextEggAt() is game-clock
   *  ms of a 06:00 and eggs come while everyone sleeps, so the pair courts through the evening before:
   *  from 18:00 (60) down to 02:00 (0) when the eggs are due the next morning. */
  _secsToLay() {
    const next = typeof Game !== 'undefined' && Game.state === this.gs && Game.nextEggAt ? Game.nextEggAt() : null;
    if(!next) return Infinity;
    const now = Game._breedNow(), min = Clock.state().minute;
    if(next <= now) return 0;
    if(Game._breedDay(next) - Game._breedDay(now) > 1 || min < 1080) return Infinity;
    return 60 * (1 - Math.min(1, (min - 1080) / (CLOCK_PASS_OUT - 1080)));
  }

  _fryAnimFor(fry) {
    let fa = this._fryAnimMap.get(fry);
    if(!fa) {
      const W = this.W, H = this.H;
      fa = {
        x: W*(0.3 + Math.random()*0.4),
        y: H*(0.7 + Math.random()*0.15),
        vx: (Math.random()>0.5?1:-1)*(0.3+Math.random()*0.4),
        vy: (Math.random()-0.5)*0.2,
        facing: 1, wobble: 0,
        phase: Math.random()*Math.PI*2,
        seed: Math.random()*6.283,
      };
      this._fryAnimMap.set(fry, fa);
    }
    return fa;
  }

  _clampToBounds() {
    const W = this.W, H = this.H;
    for(const f of [this._fishA, this._fishB]) {
      if(!f) continue;
      f.baseY = H*0.45;
      f.x = Math.max(Math.min(52, W*0.12), Math.min(W - Math.min(52, W*0.12), f.x));
      f.y = Math.max(10, Math.min(H-10, f.y));
    }
    for(const fry of this.gs.breedRoom?.fry||[]) {
      const fa = this._fryAnimMap.get(fry); if(!fa) continue;
      fa.x = Math.max(W*0.08, Math.min(W*0.92, fa.x));
      fa.y = Math.max(H*0.55, Math.min(this._fryMaxY(), fa.y));
    }
  }

  _syncFish() {
    const br = this.gs.breedRoom;
    // B5: compare object identity, not species — a same-species swap must redraw.
    if(br.fishA && (!this._fishA || this._fishA._src !== br.fishA)) {
      this._fishA = this._makeFish(br.fishA, 0.28);
    }
    if(br.fishB && (!this._fishB || this._fishB._src !== br.fishB)) {
      this._fishB = this._makeFish(br.fishB, 0.72);
    }
    if(!br.fishA) this._fishA = null;
    if(!br.fishB) this._fishB = null;
  }

  _makeFish(data, xFrac) {
    const W = this.W, H = this.H;
    const def = FISH_TYPES[data.type];
    return {
      _src: data,
      id: 0, type: data.type, def, genes: data.genes||null,
      colorVariant: data.colorVariant||'normal', gender: data.gender||'M',
      birthScale: data.birthScale||0.7, age: Math.max(data.age||0, 3600),
      level: data.level||1, xp: data.xp||0,
      x: W*xFrac, y: H*0.45, baseY: H*0.45,
      vx: xFrac < 0.5 ? 0.7 : -0.7,
      facing: xFrac < 0.5 ? 1 : -1, targetFacing: xFrac < 0.5 ? 1 : -1,
      flipT: 1, phase: Math.random()*Math.PI*2, wobblePhase: Math.random()*Math.PI*2,
      wobble: 0, glowPulse: Math.random()*Math.PI*2,
    };
  }

  render(dt) {
    if(!this.active) return;
    this.t += dt;
    this._syncFish();
    const ctx = this.ctx, W = this.W, H = this.H;
    const br = this.gs.breedRoom;

    // Courtship: in the last minute before laying the pair chases and circles each other.
    const toLay = this._secsToLay();
    const courting = !!(this._fishA && this._fishB) && toLay <= 60;
    this._court = courting ? Math.min(1, (this._court||0) + dt*0.8) : Math.max(0, (this._court||0) - dt*0.6);
    const ck = this._court, urge = courting ? 1 - Math.max(0, toLay)/60 : 0; // 0 → 1 as laying nears
    const cx = W*0.5, cy = H*0.42, R = Math.min(W*0.2, H*0.3) * (1 - urge*0.55);

    // Update fish positions
    [this._fishA, this._fishB].forEach((f, i) => {
      if(!f) return;
      const turn = d => { if(f.targetFacing!==d){ f.targetFacing=d; f.flipT=0; } };
      // free swim (gentle pull to the centre when paired)
      let nx = f.x + f.vx * 40 * dt;
      let ny = f.y + (H*0.45 + Math.sin(f.phase + this.t*0.8) * 16 - f.y) * Math.min(1, dt*3);
      if(ck > 0) {
        // orbit target: B trails A by ~3/4 turn, so it reads as a chase; the circle tightens over the minute
        f.orbit = (f.orbit ?? (i ? -Math.PI*0.75 : 0)) + dt * (1.1 + urge*1.6);
        const a = f.orbit;
        const tx = cx + Math.cos(a) * R * 1.3, ty = cy + Math.sin(a) * R * 0.5 + Math.sin(this.t*3 + i) * 4;
        const k = Math.min(1, dt * 2.4);
        nx += (tx - nx) * k * ck; ny += (ty - ny) * k * ck;
      }
      const vx = (nx - f.x) / Math.max(dt, 1e-3) / 40;
      f.x = nx; f.y = ny; f.baseY = H*0.45;
      if(ck > 0.05) { f.vx = vx; if(Math.abs(vx) > 0.08) turn(vx > 0 ? 1 : -1); }
      const mg = Math.min(52, W*0.12);
      if(f.x < mg) { f.x=mg; f.vx=Math.abs(f.vx); turn(1); }
      if(f.x > W-mg) { f.x=W-mg; f.vx=-Math.abs(f.vx); turn(-1); }
      // Gently attract toward center when both fish present
      if(br.fishA && br.fishB && ck < 0.05) {
        const pull = (W/2 - f.x) * 0.25 * dt;
        f.vx = Math.max(-1.2, Math.min(1.2, f.vx + pull));
        if(Math.abs(f.vx) > 0.06) turn(f.vx > 0 ? 1 : -1);
      }
    });

    // Laying: a short shimmer where the pair meets, then the eggs drift down to the leaves.
    if(br.lastEggTime && br.lastEggTime !== this._seenEggTime) {
      const fresh = this._seenEggTime != null && Date.now() - (br.lastLayReal||0) < 4000;
      this._seenEggTime = br.lastEggTime;
      if(fresh && this._fishA && this._fishB) {
        const x = (this._fishA.x + this._fishB.x)/2, y = (this._fishA.y + this._fishB.y)/2;
        this._layFx = { x, y, t: 0 };
        for(let k=0;k<26;k++){
          const a = k/26*Math.PI*2, sp = 30 + Math.random()*70;
          this._particles.push({ x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp*0.7 - 10, c: ['#fff4c8','#ffe08a','#ffd6f0','#c8f4ff'][k%4], r: 1.2 + Math.random()*1.8, life: 1.1, maxLife: 1.1, sparkle: true });
        }
      }
    }
    if(this._seenEggTime == null) this._seenEggTime = br.lastEggTime || 0;
    if(this._layFx) { this._layFx.t += dt; if(this._layFx.t > 6) this._layFx = null; }

    // Update fry positions — slow drift that pulls toward centre-bottom
    const fry = br.fry || [];
    const gatherX = W*0.5, gatherY = H*0.78, fryMaxY = this._fryMaxY();
    fry.forEach(fo => {
      const fa = this._fryAnimFor(fo), k = fa.seed;
      const pullX = (gatherX + Math.sin(this.t*0.3+k)*W*0.14 - fa.x) * 0.4 * dt;
      const pullY = (gatherY + Math.cos(this.t*0.25+k)*H*0.05 - fa.y) * 0.6 * dt;
      fa.vx = Math.max(-0.9, Math.min(0.9, fa.vx + pullX + (Math.random()-0.5)*0.04));
      fa.vy = Math.max(-0.5, Math.min(0.5, fa.vy + pullY + (Math.random()-0.5)*0.02));
      fa.x += fa.vx * 40 * dt;
      fa.y += fa.vy * 40 * dt;
      fa.x = Math.max(W*0.08, Math.min(W*0.92, fa.x));
      fa.y = Math.max(H*0.55, Math.min(fryMaxY, fa.y));
      if(Math.abs(fa.vx) > 0.05) fa.facing = fa.vx > 0 ? 1 : -1;
      fa.phase = (fa.phase||0) + dt*2.5;
      fa.wobble = Math.sin(fa.phase) * 0.3;
    });

    // Update particles
    this._particles.forEach(p => { p.x+=p.vx*dt; p.y+=p.vy*dt; p.life-=dt; });
    this._particles = this._particles.filter(p => p.life > 0);
    // Spawn floating hearts between breeding pair
    if(this._fishA && this._fishB){
      this._heartTimer = (this._heartTimer||0) + dt;
      const every = courting ? 0.5 - urge*0.25 : 1.4;
      if(this._heartTimer > every){
        this._heartTimer = 0;
        // while courting, little hearts rise from each fish in turn
        const src = courting ? (this._heartFlip = !this._heartFlip) ? this._fishA : this._fishB : null;
        const mx = src ? src.x + (Math.random()-0.5)*16 : (this._fishA.x+this._fishB.x)/2+(Math.random()-0.5)*28;
        const my = src ? src.y - 10 : (this._fishA.y+this._fishB.y)/2+(Math.random()-0.5)*14;
        const life = courting ? 1.8 : 1.4;
        this._particles.push({x:mx,y:my,vx:(Math.random()-0.5)*18,vy:-(22+Math.random()*18),c:'♥',isHeart:true,r:0,life,maxLife:life,size:courting?1+urge*0.5:1});
      }
    }

    // Draw everything
    const env = this._env();
    env.drawBack(ctx, this.t, dt);
    this._drawEggs(ctx, W, H, br.eggs||[]);
    this._drawFry(ctx, W, H, br.fry||[]);
    if(ck > 0 && this._fishA && this._fishB) this._drawCourtGlow(ctx, ck, urge);
    if(this._fishA) drawFish(ctx, this._fishA, dt);
    if(this._fishB) drawFish(ctx, this._fishB, dt);
    this._drawLayShimmer(ctx);
    env.drawFront(ctx, this.t);
    this._drawParticles(ctx);
    this._drawOverlay(ctx, W, H, br, courting);
  }

  /** Soft warm glow and a faint dotted ring around the courting pair. */
  _drawCourtGlow(ctx, ck, urge) {
    const a = this._fishA, b = this._fishB, x = (a.x+b.x)/2, y = (a.y+b.y)/2;
    const r = Math.max(40, Math.hypot(a.x-b.x, a.y-b.y) * 0.75);
    drawGlow(ctx, x, y, r * 1.4, 'rgb(255,150,190)', 0.18 * ck * (0.8 + 0.2*Math.sin(this.t*4)));
    ctx.save();
    ctx.globalAlpha = 0.35 * ck; ctx.strokeStyle = '#ffc2dc'; ctx.lineWidth = 1.2; ctx.setLineDash([2, 7]);
    ctx.lineDashOffset = -this.t * 18;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI*2); ctx.stroke();
    ctx.restore();
  }

  /** The laying moment: an expanding pearly ring + glow where the pair met. */
  _drawLayShimmer(ctx) {
    const fx = this._layFx; if(!fx || fx.t > 1.4) return;
    const k = fx.t / 1.4, e = 1 - Math.pow(1 - k, 3);
    drawGlow(ctx, fx.x, fx.y, 30 + 50*e, 'rgb(255,236,180)', 0.55 * (1 - k));
    ctx.save();
    ctx.globalAlpha = 0.8 * (1 - k); ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 2 * (1 - k) + 0.5;
    ctx.beginPath(); ctx.arc(fx.x, fx.y, 12 + 60*e, 0, Math.PI*2); ctx.stroke();
    ctx.globalAlpha = 0.5 * (1 - k); ctx.beginPath(); ctx.arc(fx.x, fx.y, 6 + 34*e, 0, Math.PI*2); ctx.stroke();
    ctx.restore();
  }

  _drawEggs(ctx, W, H, eggs) {
    const now = Game._breedNow ? Game._breedNow() : Date.now(); // game-clock ms (laidAt / hatchAt)
    eggs.forEach((egg, i) => {
      const ea = this._eggAnimFor(egg);
      ea.pulse += 0.04;
      const pulsScale = 1 + Math.sin(ea.pulse)*0.08;
      // drifting down from the pair after laying (sways like a seed, eases onto the leaf)
      let ex = ea.x, ey = ea.y, grow = 1;
      if(ea.drop) {
        const k = (Date.now() - ea.drop.t0) / 2400;
        if(k < 0) return; // still inside the fish
        if(k < 1) {
          const e = 1 - Math.pow(1 - k, 2.2);
          ex = ea.drop.x + (ea.x - ea.drop.x) * e + Math.sin(ea.drop.sway + k*7) * 10 * (1 - k);
          ey = ea.drop.y + (ea.y - ea.drop.y) * e;
          grow = 0.6 + 0.4*k;
        } else ea.drop = null;
      }
      const progress = Math.max(0, Math.min((now-egg.laidAt)/(egg.hatchAt-egg.laidAt), 1));
      // Egg colour: pastel of the baby's predicted base colour, warming slightly as it nears hatching
      const c = ea.col, cl = c.l - progress*8;
      drawGlow(ctx, ex, ey, 14*pulsScale*grow, `hsl(${c.h|0},${c.s|0}%,${cl|0}%)`, 0.5);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.scale(pulsScale*grow, pulsScale*grow);
      // Egg shape
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI*2);
      ctx.fillStyle = `hsla(${c.h|0},${c.s|0}%,${cl|0}%,0.93)`;
      ctx.fill();
      ctx.strokeStyle = `hsla(${c.h|0},${Math.min(90,c.s+20)|0}%,${(cl-22)|0}%,0.55)`; ctx.lineWidth = 0.8; ctx.stroke();
      // a tiny baby inside: two eye dots appear as it develops
      if(progress > 0.45) {
        ctx.fillStyle = `rgba(30,24,40,${Math.min(0.8,(progress-0.45)*2.2)})`;
        ctx.beginPath(); ctx.arc(-1.6, 1, 0.9, 0, Math.PI*2); ctx.arc(1.6, 1, 0.9, 0, Math.PI*2); ctx.fill();
      }
      // Sheen
      ctx.beginPath(); ctx.ellipse(-2,-3,2.5,1.5,0.5,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,255,0.45)'; ctx.fill();
      // Progress crack lines when >80%
      if(progress > 0.8) {
        ctx.strokeStyle=`rgba(80,40,10,${(progress-0.8)*3})`;
        ctx.lineWidth=0.8;
        ctx.beginPath(); ctx.moveTo(-2,2); ctx.lineTo(1,-3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(2,0); ctx.lineTo(-1,3); ctx.stroke();
      }
      ctx.restore();
      // Hatch label (game days): 明早 / 后天早上 …
      const eta = Game.breedEta ? Game.breedEta(egg.hatchAt) : '';
      ctx.save(); ctx.globalAlpha=0.55;
      ctx.fillStyle='#7dd8ff'; ctx.font='8px sans-serif'; ctx.textAlign='center';
      ctx.fillText(eta==='即将'?'即将孵化':eta, ex, ey+16);
      ctx.restore();
      // V5-Q: the line generation over the egg (纯N / 将觉醒)
      const gl = typeof V6R!=='undefined' ? V6R.genLabel(egg, true) : typeof Bloodline!=='undefined' && Bloodline.genLabel ? Bloodline.genLabel(egg) : ''; // V6-R
      if(gl) this._v5qGenTag(ctx, ex, ey-15, gl);
    });
  }

  /** V5-Q: a small pill tag (canvas) — gold 纯N, a brighter gradient for 将觉醒. */
  _v5qGenTag(ctx, x, y, txt) {
    ctx.save();
    ctx.font = '700 9px "PingFang SC","Noto Sans SC",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(txt).width + 8, h = 12, aw = txt === '将觉醒';
    ctx.fillStyle = aw ? 'rgba(255,214,110,0.95)' : 'rgba(20,34,52,0.78)';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 6); else ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
    ctx.strokeStyle = aw ? 'rgba(255,255,255,0.7)' : 'rgba(255,214,110,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = aw ? '#3a2a05' : '#ffe3a3'; ctx.fillText(txt, x, y + 0.5);
    ctx.restore();
  }

  _drawFry(ctx, W, H, fry) {
    if(!fry.length) return;
    fry.forEach((f, i) => {
      const fa = this._fryAnimFor(f);
      const progress = Math.min((f.fedCount||0) / 5, 1);
      const sz = 4 + progress * 8;
      // V6-R: silhouette → colours (2 feeds) → full pattern (4 feeds); V6R draws the body
      if(typeof V6R!=='undefined' && V6R.drawFryBody(ctx, f, fa, sz)) {} else {
      // translucent grey fry take on their genome's colour as they grow
      if(!fa.col) { try { const c = Genetics2.express(migrateGenes(f.genes, f.colorVariant, f.type)).base; fa.col = { h: c.h, s: c.s, l: c.l }; } catch(e) { fa.col = { h: 40, s: 30, l: 60 }; } }
      const k = 0.25 + progress * 0.75, cs = fa.col.s * k, cl = 62 + (Math.max(30, Math.min(70, fa.col.l)) - 62) * k;
      const bodyCol = `hsl(${fa.col.h|0},${cs|0}%,${cl|0}%)`;
      const finCol  = `hsla(${fa.col.h|0},${(cs*0.8)|0}%,${(cl-14)|0}%,0.75)`;
      const dir = fa.facing;  // 1=right, -1=left
      const wob = fa.wobble;
      // soft pale halo so the tiny grey fry read against the dark moss
      drawGlow(ctx, fa.x, fa.y, sz*2.8+4, 'rgb(255,236,190)', 0.26);
      ctx.save();
      ctx.translate(fa.x, fa.y);
      ctx.scale(dir, 1);
      ctx.globalAlpha = 0.9;
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-sz, wob*sz*0.4);
      ctx.bezierCurveTo(-sz*1.7, wob*sz*0.4-sz*0.5, -sz*1.9, wob*sz*0.4, -sz*1.7, wob*sz*0.4+sz*0.5);
      ctx.fillStyle = finCol; ctx.fill();
      // Body
      ctx.beginPath(); ctx.ellipse(0, 0, sz, sz*0.5, wob*0.18, 0, Math.PI*2);
      ctx.fillStyle = bodyCol; ctx.fill();
      // Dorsal nub
      ctx.beginPath(); ctx.ellipse(sz*0.1, -sz*0.5, sz*0.25, sz*0.18, -0.3, 0, Math.PI*2);
      ctx.fillStyle = finCol; ctx.fill();
      // Eye
      if(sz > 5){
        ctx.beginPath(); ctx.arc(sz*0.55, -sz*0.06, Math.max(1, sz*0.18), 0, Math.PI*2);
        ctx.fillStyle = '#111'; ctx.fill();
        ctx.beginPath(); ctx.arc(sz*0.58, -sz*0.10, Math.max(0.4, sz*0.07), 0, Math.PI*2);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      }
      ctx.restore();
      } // V6-R
      // Growth progress dots above fry (unscaled)
      ctx.save(); ctx.globalAlpha = 0.75;
      for(let j=0; j<5; j++){
        ctx.beginPath(); ctx.arc(fa.x+(j-2)*4, fa.y-sz-7, 1.6, 0, Math.PI*2);
        ctx.fillStyle = j < (f.fedCount||0) ? '#ffd43b' : 'rgba(255,255,255,0.15)';
        ctx.fill();
      }
      ctx.restore();
      // V5-Q: line generation tag over the growth dots (纯N / 将觉醒)
      const gl = typeof V6R!=='undefined' ? V6R.genLabel(f) : typeof Bloodline!=='undefined' && Bloodline.genLabel ? Bloodline.genLabel(f) : ''; // V6-R
      if(gl) this._v5qGenTag(ctx, fa.x, fa.y-sz-17, gl);
    });
  }

  _drawParticles(ctx) {
    this._particles.forEach(p => {
      const t=p.life/p.maxLife;
      ctx.save(); ctx.globalAlpha=t*0.9;
      if(p.isHeart){
        const s=p.size||1, wob=Math.sin((1-t)*9+p.x)*3;
        ctx.font=`bold ${(10+t*4)*s}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
        drawGlow(ctx, p.x+wob, p.y, 12*s, 'rgb(255,80,140)', 0.4);
        ctx.fillStyle='#ff6b9d';
        ctx.fillText('♥', p.x+wob, p.y);
      } else if(p.sparkle){
        const r=p.r*(0.6+t*0.6);
        drawGlow(ctx, p.x, p.y, r*4, p.c, 0.5);
        ctx.fillStyle=p.c; ctx.beginPath();
        ctx.moveTo(p.x, p.y-r*2); ctx.lineTo(p.x+r*0.5, p.y-r*0.5); ctx.lineTo(p.x+r*2, p.y); ctx.lineTo(p.x+r*0.5, p.y+r*0.5);
        ctx.lineTo(p.x, p.y+r*2); ctx.lineTo(p.x-r*0.5, p.y+r*0.5); ctx.lineTo(p.x-r*2, p.y); ctx.lineTo(p.x-r*0.5, p.y-r*0.5); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawOverlay(ctx, W, H, br, courting) {
    const season = getCurrentSeason();
    const sc = SEASON_CONFIG[season];
    // Top info bar
    if(br.fishA || br.fishB) {
      ctx.save();
      ctx.fillStyle='rgba(0,0,0,0.50)'; ctx.fillRect(0,0,W,28);
      ctx.fillStyle='#a0e4ff'; ctx.font='bold 11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      const nm = d => { const n = fishDisplayName(d) || FISH_TYPES[d.type]?.name || '?'; return n.length > 12 ? n.slice(0, 11) + '…' : n; };
      const label = br.fishA && br.fishB
        ? `${nm(br.fishA)} ♥ ${nm(br.fishB)}`
        : `${nm(br.fishA||br.fishB)} 在等待伴侣...`;
      ctx.fillText(label, W/2, 14);
      ctx.restore();
      if(courting) { // pulsing "courting" pill under the bar
        ctx.save();
        const a = 0.75 + 0.25*Math.sin(this.t*5), txt = '💞 求偶中 · 快要产卵了';
        ctx.font = 'bold 12px sans-serif'; const tw = ctx.measureText(txt).width + 22;
        ctx.globalAlpha = a; ctx.fillStyle = 'rgba(80,20,50,0.6)';
        ctx.beginPath(); ctx.roundRect(W/2 - tw/2, 34, tw, 22, 11); ctx.fill();
        ctx.fillStyle = '#ffc2dc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, W/2, 45);
        ctx.restore();
      }
    }
    // Season badge (top-right)
    {
      ctx.save();
      const bw=70, bh=18, bx=W-bw-6, by=6;
      ctx.fillStyle='rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.roundRect(bx,by,bw,bh,6); ctx.fill();
      ctx.fillStyle=sc.color; ctx.font='10px sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      const rateTxt=(1/sc.intervalMult)>1?`×${(1/sc.intervalMult).toFixed(1)}`:`×${(1/sc.intervalMult).toFixed(1)}`;
      ctx.fillText(`${sc.icon} ${sc.name}  ${rateTxt}`, bx+bw/2, by+bh/2);
      ctx.restore();
    }
    // Egg count badge
    if(br.eggs && br.eggs.length > 0) {
      ctx.save();
      ctx.fillStyle='rgba(0,0,0,0.50)';
      ctx.beginPath(); ctx.roundRect(W/2-44,H-28,88,22,8); ctx.fill();
      ctx.fillStyle='#7dd8ff'; ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(`🥚 ${br.eggs.length} 枚鱼卵`, W/2, H-17);
      ctx.restore();
    }
    // Empty hint
    if(!br.fishA && !br.fishB) {
      ctx.save(); ctx.globalAlpha=0.35;
      ctx.fillStyle='#88d8ff'; ctx.font='12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('繁育室空置', W/2, H/2-10);
      ctx.fillStyle='#60b8e0'; ctx.font='10px sans-serif';
      ctx.fillText('点下面的「配对」送入两条鱼', W/2, H/2+12); // V6-U1: the bottom 繁育 button is now 配对
      ctx.restore();
    }
  }

  spawnHatchParticles(x, y) {
    for(let i=0;i<12;i++){
      const a=(i/12)*Math.PI*2;
      this._particles.push({x,y,vx:Math.cos(a)*(40+Math.random()*60),vy:Math.sin(a)*(40+Math.random()*60)-50,c:['#80d8ff','#4fc3f7','#b3e5fc','#a0e4ff'][i%4],r:2+Math.random()*2,life:0.8,maxLife:0.8});
    }
  }
}
