'use strict';
// AquaWorld — 响应式画布（CSS 尺寸 × devicePixelRatio）
/* ============================================
   VIEWPORT
   The canvas backing store follows the canvas's CSS box × DPR (capped).
   Scenes draw in LOGICAL (CSS px) coordinates: canvas.logicalW × canvas.logicalH.
   After every resize the context gets setTransform(dpr,0,0,dpr,0,0) and a
   'viewportresize' event is dispatched on the canvas (detail: {W,H,dpr}).
   ============================================ */
const Viewport = {
  MAX_DPR: 2.5,
  _attached: new WeakSet(),

  attach(canvas) {
    if (this._attached.has(canvas)) { this.fit(canvas); return; }
    this._attached.add(canvas);
    // Sensible defaults until the canvas is laid out (never 0×0).
    if (!canvas.logicalW) { canvas.logicalW = 700; canvas.logicalH = 420; canvas.dpr = 1; canvas.width = 700; canvas.height = 420; }
    const refit = () => this.fit(canvas);
    if (typeof ResizeObserver !== 'undefined') {
      canvas._vpObserver = new ResizeObserver(refit);
      canvas._vpObserver.observe(canvas);
    }
    window.addEventListener('resize', refit);
    window.addEventListener('orientationchange', refit);
    this.fit(canvas);
  },

  /** Re-measure the canvas. Returns true when the logical size or DPR changed. */
  fit(canvas) {
    const r = canvas.getBoundingClientRect();
    const w = r.width, h = r.height;
    const ctx = canvas.getContext('2d');
    if (!(w >= 1 && h >= 1)) { // hidden (display:none) → keep previous size
      ctx.setTransform(canvas.dpr || 1, 0, 0, canvas.dpr || 1, 0, 0);
      return false;
    }
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), this.MAX_DPR, Quality.dprCap());
    const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
    const changed = canvas.width !== bw || canvas.height !== bh ||
      canvas.logicalW !== w || canvas.logicalH !== h || canvas.dpr !== dpr;
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    canvas.logicalW = w; canvas.logicalH = h; canvas.dpr = dpr; canvas.vpMeasured = true;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (changed) {
      canvas.dispatchEvent(new CustomEvent('viewportresize', { detail: { W: w, H: h, dpr } }));
    }
    return changed;
  },

  /** Client (event) coordinates → logical canvas coordinates. */
  toLogical(canvas, clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  },
};

/* ============================================
   QUALITY (画质 高 / 中 / 低) — phase 9C
   Per device (localStorage), not per save. Scales the canvas DPR cap, ambient particle counts
   (marine snow, motes, rain, bubbles) and Fish 2.0 slice counts; 中 / 低 also drop the glass blur
   (backdrop-filter, the most expensive thing to composite over a moving canvas).
   Default: 中 on devices with ≤ 4 cores, 高 otherwise.
   ============================================ */
const Quality = {
  KEY: 'aqua_quality',
  LEVELS: {
    '高': { id: 'high', dpr: 2.5,  particles: 1,    slices: 1,    hint: '最清晰，适合较新的手机和电脑' },
    '中': { id: 'mid',  dpr: 1.75, particles: 0.6,  slices: 0.75, hint: '更省电，画面略柔和' },
    '低': { id: 'low',  dpr: 1.25, particles: 0.35, slices: 0.55, hint: '最流畅，适合老手机' },
  },
  level: null,
  defaultLevel() { const n = navigator.hardwareConcurrency || 4; return n <= 4 ? '中' : '高'; },
  get p() { return this.LEVELS[this.level] || this.LEVELS['高']; },
  dprCap() { return this.p.dpr; },
  particles() { return this.p.particles; },
  /** Scale a particle count (at least `min`). */
  n(count, min = 1) { return Math.max(min, Math.round(count * this.p.particles)); },
  init() {
    let q = null;
    try { q = localStorage.getItem(this.KEY); } catch (e) { /* private mode */ }
    this.apply(this.LEVELS[q] ? q : this.defaultLevel(), false);
  },
  set(q) {
    if (!this.LEVELS[q] || q === this.level) return;
    try { localStorage.setItem(this.KEY, q); } catch (e) { /* */ }
    this.apply(q, true);
  },
  apply(q, live) {
    this.level = q;
    document.documentElement.dataset.quality = this.p.id;
    if (typeof Fish2 !== 'undefined' && Fish2.setSliceScale) Fish2.setSliceScale(this.p.slices);
    if (!live || typeof Game === 'undefined' || !Game.canvas) return;
    for (const sc of [Game.tank, Game.breeding, Game.fishing, Game.dive, Game.home]) {
      if (sc && sc.env) { sc.env.key = ''; if (sc.env.snow) sc.env.snow.p = []; } // rebuild layers, re-seed particles
    }
    Viewport.fit(Game.canvas); // new DPR → 'viewportresize' → scenes rebuild their cached layers
  },
};
Quality.init();

/** Logical (CSS px) size of a canvas; falls back to the backing store if never fitted. */
function viewSize(canvas) {
  return { W: canvas.logicalW || canvas.width, H: canvas.logicalH || canvas.height };
}

/** Draw an image like CSS object-fit:cover over 0,0,W,H (no stretching).
 *  ax/ay pick which part survives the crop (0.5,1 = keep the bottom centre, e.g. the sand). */
function drawImageCover(ctx, img, W, H, ax = 0.5, ay = 1) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
  ctx.drawImage(img, (W - dw) * ax, (H - dh) * ay, dw, dh);
}

/** First touch point (touches or changedTouches) or the mouse event itself. */
function eventPoint(e) {
  const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
  return t ? { clientX: t.clientX, clientY: t.clientY } : { clientX: e.clientX, clientY: e.clientY };
}
