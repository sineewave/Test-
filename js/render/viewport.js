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
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), this.MAX_DPR);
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
