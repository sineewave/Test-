'use strict';
// AquaWorld — 程序化水下环境工具（鱼缸 / 繁育室共用）
/* ============================================
   ENVIRONMENT HELPERS
   Shared Canvas2D building blocks for the procedural tank and breeding room.
   Static art is pre-rendered into offscreen canvases on resize (Env.layer);
   per-frame helpers only draw the animated parts: swaying plants, caustics,
   god-rays, bubbles and marine snow. All coordinates are LOGICAL (CSS) px.
   ============================================ */
const Env = {
  TAU: Math.PI * 2,

  /** Small seeded PRNG (mulberry32) so layouts are stable across resizes. */
  rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  /** Pixel-aligned 1:1 blit of a full-resolution layer (scaled / sub-pixel draws are
   *  many times slower on software-rastered canvases). x, y in logical px. */
  blit(ctx, ly, x = 0, y = 0, dpr = ly.s) {
    const s = ly.s;
    ctx.drawImage(ly.c, Math.round(x * dpr) / dpr, Math.round(y * dpr) / dpr, ly.c.width / s, ly.c.height / s);
  },
  hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; },
  mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
  css(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; },

  canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  },
  /** Offscreen layer for a logical W×H area at `dpr*scale` pixels; g draws in logical px.
   *  A scale < 1 renders soft (it is blurred when drawn back up) — used for distant layers. */
  layer(W, H, dpr, scale = 1) {
    const s = dpr * scale, c = Env.canvas(W * s, H * s), g = c.getContext('2d');
    g.setTransform(s, 0, 0, s, 0, 0);
    return { c, g, W, H, s };
  },

  // ── cached sprites ────────────────────────────────────────
  _sprites: {},
  /** Soft white radial dot (for glows). */
  glowSprite() {
    if (this._sprites.glow) return this._sprites.glow;
    const c = Env.canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (this._sprites.glow = c);
  },
  /** Transparent bubble with a soft rim and a small soft glint (no hard white dot). */
  bubbleSprite() {
    if (this._sprites.bubble) return this._sprites.bubble;
    const c = Env.canvas(48, 48), g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 6, 24, 24, 22);
    gr.addColorStop(0, 'rgba(190,235,245,0.06)'); gr.addColorStop(0.72, 'rgba(190,235,245,0.16)');
    gr.addColorStop(0.9, 'rgba(215,245,250,0.75)'); gr.addColorStop(1, 'rgba(215,245,250,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(24, 24, 22, 0, Env.TAU); g.fill();
    const hl = g.createRadialGradient(17, 16, 0, 17, 16, 7);
    hl.addColorStop(0, 'rgba(255,255,255,0.75)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.fillRect(8, 8, 18, 18);
    return (this._sprites.bubble = c);
  },
  drawBubble(ctx, x, y, r, a) {
    if (a <= 0.01) return;
    ctx.globalAlpha = a;
    ctx.drawImage(Env.bubbleSprite(), x - r * 1.1, y - r * 1.1, r * 2.2, r * 2.2);
  },
  /** God-ray sprite (white, soft sides, fades downwards), tinted copies cached by colour. */
  raySprite(col) {
    const key = 'ray' + ((col[0] >> 3) << 10 | (col[1] >> 3) << 5 | (col[2] >> 3));
    if (this._sprites[key]) return this._sprites[key];
    const w = 64, h = 256, c = Env.canvas(w, h), g = c.getContext('2d');
    const hz = g.createLinearGradient(0, 0, w, 0);
    hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    hz.addColorStop(0.5, 'rgba(255,255,255,1)'); hz.addColorStop(0.7, 'rgba(255,255,255,0.55)');
    hz.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hz; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    const vt = g.createLinearGradient(0, 0, 0, h);
    vt.addColorStop(0, 'rgba(0,0,0,0.9)'); vt.addColorStop(0.08, 'rgba(0,0,0,1)');
    vt.addColorStop(0.45, 'rgba(0,0,0,0.45)'); vt.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = vt; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = Env.css(col); g.fillRect(0, 0, w, h);
    const keys = Object.keys(this._sprites).filter(k => k.startsWith('ray'));
    if (keys.length > 24) delete this._sprites[keys[0]];
    return (this._sprites[key] = c);
  },
  /** rays: [{xf, wf, a, period, ph, drift}] — slanted beams from the top-left, drifting slowly.
   *  Drawn with 'lighter'; ang is the slant (radians, negative = beams travel down-right). */
  drawRays(ctx, rays, W, H, t, col, alpha, ang = -0.3) {
    if (alpha <= 0.005) return;
    const spr = Env.raySprite(col), len = H * 1.35;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of rays) {
      const x = r.xf * W + Math.sin(t * Env.TAU / r.period + r.ph) * r.drift * W;
      const w = Math.max(18, r.wf * W);
      const a = r.a * alpha * (0.72 + 0.28 * Math.sin(t * Env.TAU / (r.period * 0.7) + r.ph * 1.7));
      if (a <= 0.003) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(x, -8); ctx.rotate(ang);
      ctx.drawImage(spr, -w / 2, 0, w, len);
      ctx.restore();
    }
    ctx.restore();
  },

  // ── caustics ──────────────────────────────────────────────
  /** Tileable Worley (F2-F1) caustic web: thin bright lines on transparent. */
  causticTile(size, cells, seed) {
    const r = Env.rng(seed), pts = [];
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++)
      pts.push([(i + 0.12 + 0.76 * r()) / cells * size, (j + 0.12 + 0.76 * r()) / cells * size]);
    const c = Env.canvas(size, size), g = c.getContext('2d');
    const img = g.createImageData(size, size), d = img.data, cs = size / cells, edge = cs * 0.3;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const ci = Math.floor(x / cs), cj = Math.floor(y / cs);
      let f1 = 1e12, f2 = 1e12;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        let ii = ci + di, jj = cj + dj, ox = 0, oy = 0;
        if (ii < 0) { ii += cells; ox = -size; } else if (ii >= cells) { ii -= cells; ox = size; }
        if (jj < 0) { jj += cells; oy = -size; } else if (jj >= cells) { jj -= cells; oy = size; }
        const p = pts[jj * cells + ii], dx = p[0] + ox - x, dy = p[1] + oy - y, dd = dx * dx + dy * dy;
        if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
      }
      let v = 1 - Math.min(1, (Math.sqrt(f2) - Math.sqrt(f1)) / edge);
      v = v * v * v;
      const k = (y * size + x) * 4;
      d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = (v * 255) | 0;
    }
    g.putImageData(img, 0, 0);
    return c;
  },
  causticTiles() {
    if (!this._sprites.caus) this._sprites.caus = [Env.causticTile(256, 5, 11), Env.causticTile(256, 4, 29)];
    return this._sprites.caus;
  },
};

/** Animated caustic light over a masked region (the sand / moss floor).
 *  Two scrolling caustic tiles are summed ('lighter') into a small buffer, tinted,
 *  masked, then added to the scene at low alpha. Buffer is at logical resolution. */
class EnvCaustics {
  constructor() { this.buf = null; }
  /** maskDraw(g) paints the region's alpha in logical coordinates (y from 0 = canvas top). */
  /** res = buffer pixels per logical px (pass the canvas DPR so the final draw is 1:1).
   *  scale/squash size the web: tiles are pre-scaled here so per-frame fills only translate. */
  build(W, H, top, maskDraw, res = 1, scale = 1, squash = 0.4) {
    this.top = Math.max(0, Math.floor(top)); this.W = W; this.H = H; this.res = res;
    this.w = Math.ceil(W * res); this.h = Math.max(1, Math.ceil((H - this.top) * res));
    this.buf = Env.canvas(this.w, this.h); this.bg = this.buf.getContext('2d');
    this.mask = Env.canvas(this.w, this.h);
    const mg = this.mask.getContext('2d'); mg.scale(res, res); mg.translate(0, -this.top); maskDraw(mg);
    this.layers = Env.causticTiles().map((tl, i) => {
      const sc = [1.5, 2.0][i] * scale * res, tw = Math.round(256 * sc), th = Math.round(256 * sc * squash);
      const c = Env.canvas(tw, th), cg = c.getContext('2d');
      cg.drawImage(tl, 0, 0, tw, th);
      return { pat: this.bg.createPattern(c, 'repeat'), tw, th, vx: [6.0, -4.5][i] * res, vy: [4.0, 2.8][i] * res * squash };
    });
  }
  draw(ctx, t, col, alpha) {
    if (!this.buf || alpha <= 0.004) return;
    // The web drifts a few px per second, so the buffer is only re-composed when its
    // integer offsets or the colour change, at most ~15×/s; other frames just blit it.
    const ckey = ((col[0] >> 3) << 10) | ((col[1] >> 3) << 5) | (col[2] >> 3);
    if (ckey !== this.ckey || !(t - this.lastT < 1 / 15) || t < this.lastT) {
      const offs = this.layers.map(Ly => [Math.round(((t * Ly.vx) % Ly.tw + Ly.tw) % Ly.tw), Math.round(((t * Ly.vy) % Ly.th + Ly.th) % Ly.th)]);
      const okey = offs.join() + '|' + ckey;
      if (okey !== this.okey) {
        this.okey = okey; this.ckey = ckey; this.lastT = t;
        const g = this.bg;
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, this.w, this.h);
        for (let i = 0; i < 2; i++) {
          const Ly = this.layers[i];
          g.globalCompositeOperation = i ? 'lighter' : 'source-over';
          g.setTransform(1, 0, 0, 1, offs[i][0] - Ly.tw, offs[i][1] - Ly.th);
          g.fillStyle = Ly.pat;
          g.fillRect(0, 0, this.w + Ly.tw, this.h + Ly.th);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-in'; g.fillStyle = Env.css(col); g.fillRect(0, 0, this.w, this.h);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(this.mask, 0, 0);
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
    ctx.drawImage(this.buf, 0, this.top, this.w / this.res, this.h / this.res);
    ctx.restore();
  }
}

/** God-rays: the beams are pre-rendered into two layers (alternate beams) at logical
 *  resolution and re-rendered only when the light colour changes noticeably. Per frame
 *  each layer is just translated (slow drift) with breathing alpha: two cheap blits. */
class EnvRays {
  constructor(rays, ang = -0.3) { this.rays = rays; this.ang = ang; this.layers = null; this.key = ''; }
  /** dpr: layers at device resolution (phase 9C) so the per-frame draw is a 1:1, pixel-aligned blit —
   *  a scaled full-screen blit was the single most expensive thing in the tank on a software canvas. */
  build(W, H, dpr = 1) {
    this.W = W; this.H = H; this.rh = Math.ceil(H * 0.92); this.pad = Math.ceil(W * 0.04); this.s = dpr;
    this.layers = [0, 1].map(() => Env.canvas((W + this.pad * 2) * dpr, this.rh * dpr));
    this.key = '';
  }
  _render(col) {
    this.layers.forEach((c, i) => {
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      g.setTransform(this.s, 0, 0, this.s, 0, 0);
      g.translate(this.pad, 0);
      // drift 0 and a phase that puts the breathing term at its peak (full beam alpha)
      const rays = this.rays.filter((r, k) => k % 2 === i).map(r => Object.assign({}, r, { drift: 0, ph: Math.PI / 2 / 1.7 }));
      Env.drawRays(g, rays, this.W, this.H, 0, col, 1, this.ang);
    });
  }
  draw(ctx, t, col, alpha) {
    if (!this.layers || alpha <= 0.005) return;
    const key = ((col[0] >> 4) << 8) | ((col[1] >> 4) << 4) | (col[2] >> 4);
    if (key !== this.key) { this.key = key; this._render(col); }
    ctx.save();
    const s = this.s || 1;
    for (let i = 0; i < 2; i++) {
      const per = i ? 29 : 37, ph = i ? 2.1 : 0;
      const x = Math.round((Math.sin(t * Env.TAU / per + ph) * this.pad * 0.9 - this.pad) * s) / s; // whole device px
      ctx.globalAlpha = Math.min(1, alpha * (0.62 + 0.38 * Math.sin(t * Env.TAU / (per * 0.55) + ph * 1.9)));
      ctx.drawImage(this.layers[i], x, 0, this.layers[i].width / s, this.layers[i].height / s);
    }
    ctx.restore();
  }
}

/** Marine snow: slow drifting specks at a few depths. near=false draws the far ones (behind fish). */
class EnvSnow {
  constructor(seed = 7) { this.r = Env.rng(seed); this.p = []; this.W = 0; this.H = 0; }
  resize(W, H, density = 1) {
    const n = Math.round(Env.clamp(W * H / 13000, 28, 120) * density * (typeof Quality !== 'undefined' ? Quality.particles() : 1));
    const sx = this.W ? W / this.W : 1, sy = this.H ? H / this.H : 1;
    for (const q of this.p) { q.x *= sx; q.y *= sy; }
    while (this.p.length < n) {
      const z = this.r();
      this.p.push({ x: this.r() * W, y: this.r() * H, z, s: 0.7 + z * 1.6, a: 0.14 + z * 0.34,
        vy: 2 + z * 5, ph: this.r() * Env.TAU, f: 0.15 + this.r() * 0.3 });
    }
    this.p.length = n; this.W = W; this.H = H;
  }
  update(dt, t) {
    const W = this.W, H = this.H;
    for (const q of this.p) {
      q.y += q.vy * dt; q.x += Math.sin(t * q.f + q.ph) * (3 + q.z * 4) * dt;
      if (q.y > H + 4) { q.y = -4; q.x = this.r() * W; }
      if (q.x < -4) q.x += W + 8; else if (q.x > W + 4) q.x -= W + 8;
    }
  }
  draw(ctx, near, col, alpha = 1) {
    if (alpha <= 0.01) return;
    ctx.fillStyle = Env.css(col);
    for (const q of this.p) {
      if ((q.z > 0.62) !== near) continue;
      ctx.globalAlpha = q.a * alpha;
      ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
    }
    ctx.globalAlpha = 1;
  }
}

/* ── plants ─────────────────────────────────────────────────
   A blade is a ribbon whose centreline sways with a sine wave travelling up it:
     off(s) = (lean·s² + amp·s^1.5·sin(ωt − k·s + φ))·h,  s∈[0,1] base→tip
   Profiles: 'ribbon' (vallisneria / kelp, tapering, optional twist) and 'leaf'
   (sword / anubias: narrow petiole, wide middle, pointed tip). */
const _envL = [], _envR = [], _envC = [];
Env.bladeCenter = function (b, t, n, out) {
  const om = t * Env.TAU / b.period + b.ph;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const off = (b.lean * s * s + b.amp * Math.pow(s, 1.5) * Math.sin(om - s * b.k)) * b.h;
    // shorten slightly as the blade bends so tips do not stretch
    const y = b.y - b.h * s * (1 - 0.35 * (off / b.h) * (off / b.h));
    out[i * 2] = b.x + off; out[i * 2 + 1] = y;
  }
  return om;
};
Env.drawBlade = function (ctx, b, t) {
  const n = b.segs || 10, C = _envC, L = _envL, R = _envR;
  const om = Env.bladeCenter(b, t, n, C);
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    let hw;
    if (b.profile === 'leaf') hw = b.w * 0.5 * (s < 0.14 ? 0.18 + s * 2 : Math.pow(Math.sin(Math.PI * Math.min(1, (s - 0.08) / 0.92)), 0.75));
    else hw = b.w * 0.5 * (1 - s * 0.6) * (b.twist ? 0.45 + 0.55 * Math.abs(Math.cos(s * b.twist + om * 0.5)) : 1);
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1);
    let tx = C[i1 * 2] - C[i0 * 2], ty = C[i1 * 2 + 1] - C[i0 * 2 + 1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    L[i * 2] = C[i * 2] + ty * hw; L[i * 2 + 1] = C[i * 2 + 1] - tx * hw;
    R[i * 2] = C[i * 2] - ty * hw; R[i * 2 + 1] = C[i * 2 + 1] + tx * hw;
  }
  ctx.beginPath();
  ctx.moveTo(L[0], L[1]);
  for (let i = 1; i < n; i++) {
    const mx = (L[i * 2] + L[i * 2 + 2]) / 2, my = (L[i * 2 + 1] + L[i * 2 + 3]) / 2;
    ctx.quadraticCurveTo(L[i * 2], L[i * 2 + 1], mx, my);
  }
  ctx.lineTo(C[n * 2], C[n * 2 + 1]);
  for (let i = n - 1; i >= 1; i--) {
    const mx = (R[i * 2] + R[i * 2 - 2]) / 2, my = (R[i * 2 + 1] + R[i * 2 - 1]) / 2;
    ctx.quadraticCurveTo(R[i * 2], R[i * 2 + 1], mx, my);
  }
  ctx.lineTo(R[0], R[1]);
  ctx.closePath();
  ctx.fillStyle = b.fill; ctx.fill();
  if (b.rib) {
    ctx.beginPath(); ctx.moveTo(C[0], C[1]);
    for (let i = 1; i < n; i++) ctx.lineTo(C[i * 2], C[i * 2 + 1]);
    ctx.strokeStyle = b.rib; ctx.lineWidth = b.ribW || 1; ctx.stroke();
  }
};
/** Build a blade's vertical gradient once (base dark → body → lighter tip). */
Env.bladeFill = function (ctx, b, base, body, tip, a = 1) {
  const g = ctx.createLinearGradient(0, b.y, 0, b.y - b.h);
  g.addColorStop(0, Env.css(base, a)); g.addColorStop(0.45, Env.css(body, a)); g.addColorStop(1, Env.css(tip, a * 0.92));
  return g;
};

/** Stem plants: 'ludwigia' (paired narrow leaves, green below → red above) and
 *  'round' (pennywort-like coin leaves on short petioles). p.stems are blades
 *  (no width) used as swaying stems. glowOut collects leaf points for night glow. */
Env.drawStemPlant = function (ctx, p, t, glowOut) {
  const C = _envC;
  for (const st of p.stems) {
    const n = 12;
    Env.bladeCenter(st, t, n, C);
    // stem
    ctx.beginPath(); ctx.moveTo(C[0], C[1]);
    for (let i = 1; i <= n; i++) ctx.lineTo(C[i * 2], C[i * 2 + 1]);
    ctx.strokeStyle = p.stemCol; ctx.lineWidth = p.stemW || 1.4; ctx.stroke();
    const nodes = Math.max(3, Math.round(st.h / p.gap));
    let band = -1;
    for (let j = 1; j <= nodes; j++) {
      const s = j / nodes, fi = s * n, i0 = Math.min(n - 1, fi | 0), fr = fi - i0;
      const x = C[i0 * 2] + (C[i0 * 2 + 2] - C[i0 * 2]) * fr, y = C[i0 * 2 + 1] + (C[i0 * 2 + 3] - C[i0 * 2 + 1]) * fr;
      const ang = Math.atan2(C[i0 * 2 + 3] - C[i0 * 2 + 1], C[i0 * 2 + 2] - C[i0 * 2]); // points up (≈ -π/2)
      const bd = s < p.bands[0] ? 0 : s < p.bands[1] ? 1 : 2;
      if (bd !== band) { if (band >= 0) ctx.fill(); band = bd; ctx.beginPath(); ctx.fillStyle = p.cols[bd]; }
      const sz = p.leaf * (1 - s * 0.35) * (st.sz || 1);
      if (p.kind === 'ludwigia') {
        const spread = 1.3 - s * 0.5, lz = sz * (0.85 + 0.15 * Math.sin(j * 2.3 + st.ph));
        for (const side of [-1, 1]) {
          const a = ang + side * spread, cx = x + Math.cos(a) * lz * 0.48, cy = y + Math.sin(a) * lz * 0.48;
          ctx.moveTo(cx + Math.cos(a) * lz * 0.48, cy + Math.sin(a) * lz * 0.48);
          ctx.ellipse(cx, cy, lz * 0.48, lz * 0.24, a, 0, Env.TAU);
        }
      } else { // round leaves, alternate sides on short petioles
        const side = j % 2 ? 1 : -1, a = ang + side * 1.15;
        const cx = x + Math.cos(a) * sz * 0.9, cy = y + Math.sin(a) * sz * 0.9 - sz * 0.15;
        ctx.moveTo(cx + sz * 0.62, cy);
        ctx.ellipse(cx, cy, sz * 0.62, sz * 0.46, side * 0.25, 0, Env.TAU);
        if (glowOut && j % 2 === 0) glowOut.push(cx, cy, sz);
      }
      if (j === nodes) ctx.fill();
    }
    if (p.kind === 'round') { // lighter inner disc for soft volume (second pass, same geometry)
      ctx.beginPath(); ctx.fillStyle = p.hi;
      for (let j = 1; j <= nodes; j++) {
        const s = j / nodes, fi = s * n, i0 = Math.min(n - 1, fi | 0), fr = fi - i0;
        const x = C[i0 * 2] + (C[i0 * 2 + 2] - C[i0 * 2]) * fr, y = C[i0 * 2 + 1] + (C[i0 * 2 + 3] - C[i0 * 2 + 1]) * fr;
        const ang = Math.atan2(C[i0 * 2 + 3] - C[i0 * 2 + 1], C[i0 * 2 + 2] - C[i0 * 2]);
        const sz = p.leaf * (1 - s * 0.35) * (st.sz || 1), side = j % 2 ? 1 : -1, a = ang + side * 1.15;
        const cx = x + Math.cos(a) * sz * 0.9, cy = y + Math.sin(a) * sz * 0.9 - sz * 0.15 - sz * 0.07;
        ctx.moveTo(cx + sz * 0.44, cy);
        ctx.ellipse(cx, cy, sz * 0.44, sz * 0.3, side * 0.25, 0, Env.TAU);
      }
      ctx.fill();
    }
  }
};

/** Soft glow points (night plants, warm light) — 'lighter' blended sprites. */
Env.drawGlows = function (ctx, pts, col, alpha, t) {
  if (alpha <= 0.01 || !pts.length) return;
  const spr = Env.glowSprite();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (!Env._glowCol || Env._glowKey !== col.join()) {
    const c = Env.canvas(64, 64), g = c.getContext('2d');
    g.drawImage(spr, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = Env.css(col); g.fillRect(0, 0, 64, 64);
    Env._glowCol = c; Env._glowKey = col.join();
  }
  for (let i = 0; i < pts.length; i += 3) {
    const r = pts[i + 2] * 1.5;
    ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.sin(t * 0.9 + i * 0.37));
    ctx.drawImage(Env._glowCol, pts[i] - r, pts[i + 1] - r, r * 2, r * 2);
  }
  ctx.restore();
};

/* ── static shapes (pre-render only) ─────────────────────── */
/** Smooth closed path through points (quadratic through midpoints). */
Env.smoothPath = function (g, pts) {
  const n = pts.length;
  g.beginPath();
  g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  g.closePath();
};
/** Soft contact shadow on the ground. */
Env.shadow = function (g, x, y, rx, ry, a = 0.35, col = [4, 18, 24]) {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, Env.css(col, a)); gr.addColorStop(1, Env.css(col, 0));
  g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
};
/** A rounded river stone / boulder with soft volume (top-lit, counter-shaded, no white highlight).
 *  pal: {top, bot, light, moss?} colours as [r,g,b]. */
Env.rock = function (g, x, yBase, w, h, rnd, pal) {
  Env.shadow(g, x + w * 0.06, yBase - h * 0.02, w * 0.66, h * 0.2, 0.42);
  const pts = [], k = 11;
  for (let i = 0; i < k; i++) {
    const a = Math.PI + (i / (k - 1)) * Math.PI; // left → over the top → right
    const j = 0.86 + rnd() * 0.2, sq = i === 0 || i === k - 1 ? 0.7 : 1;
    pts.push([x + Math.cos(a) * w * 0.5 * j, yBase + Math.sin(a) * h * j * sq]);
  }
  pts.push([x + w * 0.42, yBase + h * 0.06], [x - w * 0.42, yBase + h * 0.06]);
  Env.smoothPath(g, pts);
  const body = g.createLinearGradient(0, yBase - h, 0, yBase);
  body.addColorStop(0, Env.css(pal.top)); body.addColorStop(1, Env.css(pal.bot));
  g.save(); g.fillStyle = body; g.fill(); g.clip();
  // soft key light (top-left) and core shadow (bottom-right)
  const kl = g.createRadialGradient(x - w * 0.22, yBase - h * 0.95, 0, x - w * 0.22, yBase - h * 0.95, w * 0.75);
  kl.addColorStop(0, Env.css(pal.light, 0.32)); kl.addColorStop(1, Env.css(pal.light, 0));
  g.fillStyle = kl; g.fillRect(x - w, yBase - h * 1.4, w * 2, h * 1.6);
  const cs = g.createLinearGradient(x - w * 0.2, yBase - h, x + w * 0.5, yBase);
  cs.addColorStop(0, 'rgba(0,10,18,0)'); cs.addColorStop(1, 'rgba(0,10,18,0.32)');
  g.fillStyle = cs; g.fillRect(x - w, yBase - h * 1.4, w * 2, h * 1.6);
  // mottled mineral texture
  for (let i = 0; i < 26; i++) {
    const px = x + (rnd() - 0.5) * w * 0.9, py = yBase - rnd() * h, pr = (0.04 + rnd() * 0.09) * w;
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,12,16,0.07)' : Env.css(pal.light, 0.06);
    g.beginPath(); g.ellipse(px, py, pr, pr * 0.6, rnd() * 3, 0, Env.TAU); g.fill();
  }
  // moss / algae on the top surface
  if (pal.moss) {
    // a soft cap of algae on the top, then fine fuzz (no polka dots)
    const cap = g.createLinearGradient(0, yBase - h * 1.05, 0, yBase - h * 0.45);
    cap.addColorStop(0, Env.css(pal.moss, 0.38)); cap.addColorStop(1, Env.css(pal.moss, 0));
    g.fillStyle = cap; g.fillRect(x - w, yBase - h * 1.2, w * 2, h * 0.8);
    g.strokeStyle = Env.css(pal.moss, 0.35); g.lineWidth = 1; g.beginPath();
    for (let i = 0; i < 90; i++) {
      const u = rnd() - 0.5, px = x + u * w * 0.85, py = yBase - h * (0.9 - Math.abs(u) * 1.1) * (0.92 + rnd() * 0.12);
      const a = -Math.PI / 2 + (rnd() - 0.5) * 1.4, l = 1.5 + rnd() * 3;
      g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    }
    g.stroke();
  }
  g.restore();
};
/** Driftwood: a tapered, gently curved log with a couple of limbs and bark grain. */
Env.driftwood = function (g, pts, thick, rnd, pal) {
  const limb = (P, w0, w1) => {
    const n = 28, L = [], R = [];
    const at = s => { // cubic bezier through 4 control points
      const u = 1 - s;
      return [u * u * u * P[0][0] + 3 * u * u * s * P[1][0] + 3 * u * s * s * P[2][0] + s * s * s * P[3][0],
              u * u * u * P[0][1] + 3 * u * u * s * P[1][1] + 3 * u * s * s * P[2][1] + s * s * s * P[3][1]];
    };
    const C = [];
    for (let i = 0; i <= n; i++) C.push(at(i / n));
    for (let i = 0; i <= n; i++) {
      const s = i / n, a = C[Math.max(0, i - 1)], b = C[Math.min(n, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const hw = (w0 + (w1 - w0) * s) * 0.5 * (0.9 + 0.2 * Math.sin(s * 17 + w0));
      L.push([C[i][0] + ty * hw, C[i][1] - tx * hw]); R.push([C[i][0] - ty * hw, C[i][1] + tx * hw]);
    }
    g.beginPath(); g.moveTo(L[0][0], L[0][1]);
    for (const p of L) g.lineTo(p[0], p[1]);
    const e = C[n], le = L[n], re = R[n];
    g.quadraticCurveTo(e[0] + (le[0] - re[0]) * 0 + (e[0] - C[n - 1][0]) * 1.2, e[1] + (e[1] - C[n - 1][1]) * 1.2, re[0], re[1]);
    for (let i = n; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
    g.closePath();
    let minY = 1e9, maxY = -1e9;
    for (const p of C) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    const gr = g.createLinearGradient(0, minY - w0, 0, maxY + w0);
    gr.addColorStop(0, Env.css(pal.top)); gr.addColorStop(1, Env.css(pal.bot));
    g.save(); g.fillStyle = gr; g.fill(); g.clip();
    // bark grain: offset strokes along the limb
    g.lineWidth = 1; g.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const off = (k / 5 - 0.5) * 0.8;
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const p = L[i], q = R[i], x = (p[0] + q[0]) / 2 + (p[0] - q[0]) * off, y = (p[1] + q[1]) / 2 + (p[1] - q[1]) * off;
        if (i) g.lineTo(x, y + Math.sin(i * 1.3 + k) * 0.6); else g.moveTo(x, y);
      }
      g.strokeStyle = k % 2 ? 'rgba(20,12,6,0.16)' : Env.css(pal.light, 0.08); g.stroke();
    }
    // top-lit, bottom shaded
    const sh = g.createLinearGradient(0, minY - w0, 0, maxY + w0);
    sh.addColorStop(0, Env.css(pal.light, 0.14)); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(6,10,14,0.35)');
    g.fillStyle = sh; g.fill();
    g.restore();
  };
  limb(pts.main, thick, thick * 0.4);
  for (const b of pts.limbs || []) limb(b, thick * 0.42, thick * 0.12);
};
/** A broad lanceolate leaf (static), with midrib and faint veins. Returns the leaf frame
 *  {x,y,ang,len,wid,curl} so callers can place things on it (see Env.leafPoint). */
Env.leaf = function (g, L, fill, rib, vein) {
  const { x, y, ang, len, wid, curl } = L, ca = Math.cos(ang), sa = Math.sin(ang);
  const P = (u, v) => [x + ca * u - sa * v, y + sa * u + ca * v];
  const mid = u => curl * len * (u / len) * (u / len); // midline offset across the leaf
  const tip = P(len, mid(len));
  const a1 = P(len * 0.22, -wid * 0.95 + mid(len * 0.22)), a2 = P(len * 0.72, -wid * 0.75 + mid(len * 0.72));
  const b1 = P(len * 0.72, wid * 0.75 + mid(len * 0.72)), b2 = P(len * 0.22, wid * 0.95 + mid(len * 0.22));
  g.beginPath(); g.moveTo(x, y);
  g.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], tip[0], tip[1]);
  g.bezierCurveTo(b1[0], b1[1], b2[0], b2[1], x, y);
  g.closePath(); g.fillStyle = fill; g.fill();
  if (rib) {
    g.save(); g.clip();
    g.beginPath(); g.moveTo(x, y);
    for (let i = 1; i <= 12; i++) { const u = len * i / 12, p = P(u, mid(u)); g.lineTo(p[0], p[1]); }
    g.strokeStyle = rib; g.lineWidth = Math.max(1, wid * 0.06); g.stroke();
    if (vein) {
      g.beginPath();
      for (let i = 1; i < 9; i++) {
        const u = len * (0.08 + i * 0.1), p = P(u, mid(u));
        for (const sd of [-1, 1]) {
          const q = P(u + len * 0.12, mid(u) + sd * wid * 0.85);
          g.moveTo(p[0], p[1]); g.quadraticCurveTo((p[0] + q[0]) / 2 + sa * sd * 2, (p[1] + q[1]) / 2, q[0], q[1]);
        }
      }
      g.strokeStyle = vein; g.lineWidth = 0.8; g.stroke();
    }
    g.restore();
  }
  return L;
};
/** A point on a leaf's upper surface: u∈[0,1] along, v∈[-1,1] across. */
Env.leafPoint = function (L, u, v) {
  const ca = Math.cos(L.ang), sa = Math.sin(L.ang), U = u * L.len;
  const V = L.curl * L.len * u * u + v * L.wid * 0.55 * Math.sin(Math.PI * Math.max(0.05, Math.min(0.95, u)));
  return [L.x + ca * U - sa * V, L.y + sa * U + ca * V];
};
/** Fine grain speckle (sand, moss) — batched by tone. */
Env.grain = function (g, x, y, w, h, rnd, count, tones, inside) {
  for (const [col, a, size] of tones) {
    g.fillStyle = Env.css(col, a); g.beginPath();
    const n = Math.round(count / tones.length);
    for (let i = 0; i < n; i++) {
      const px = x + rnd() * w, py = y + rnd() * h;
      if (inside && !inside(px, py)) continue;
      const s = size * (0.5 + rnd());
      g.rect(px, py, s, s);
    }
    g.fill();
  }
};
/** Render a foreground frond cluster into a soft (downscaled) sprite.
 *  leaves: [{x,y,ang,len,wid,curl}] relative to the sprite's bottom-left anchor (0, h). */
Env.frondSprite = function (w, h, dpr, leaves, fill, edge, mirror = false) {
  const scale = 0.28; // render small, draw large → soft depth-of-field blur
  const ly = Env.layer(w, h, dpr, scale), g = ly.g;
  if (mirror) { g.translate(w, 0); g.scale(-1, 1); }
  if (Array.isArray(fill)) { // [bottom colour, top colour]
    const gr = g.createLinearGradient(0, h, 0, 0);
    gr.addColorStop(0, fill[0]); gr.addColorStop(1, fill[1]); fill = gr;
  }
  for (const L of leaves) {
    Env.leaf(g, Object.assign({}, L, { y: h + L.y }), fill, edge, null);
  }
  // upscale once into a full-resolution sprite so the per-frame draw is not a big upscale
  const full = Env.layer(w, h, dpr);
  full.g.drawImage(ly.c, 0, 0, w, h);
  return full;
};
/** A few pre-rendered sway poses of a frond cluster (each leaf pivots at its base).
 *  Drawn by crossfading neighbouring poses — no per-frame rotation/resampling. */
class EnvFrond {
  constructor(w, h, dpr, leaves, fill, edge, mirror, amp = 0.035, poses = 4) {
    this.w = w; this.h = h; this.mirror = mirror;
    this.poses = Array.from({ length: poses }, (_, i) => {
      const a = (i / (poses - 1) * 2 - 1) * amp;
      return Env.frondSprite(w, h, dpr, leaves.map(L => Object.assign({}, L, { ang: L.ang + a })), fill, edge, mirror);
    });
  }
  /** x = left edge, yBottom = bottom edge (logical). s in [-1, 1] is the sway. */
  draw(ctx, x, yBottom, s, alpha, dpr) {
    const n = this.poses.length, p = (Env.clamp(s, -1, 1) + 1) / 2 * (n - 1), i = Math.min(n - 2, Math.floor(p)), f = p - i;
    ctx.globalAlpha = alpha;
    Env.blit(ctx, this.poses[i], x, yBottom - this.h, dpr);
    ctx.globalAlpha = alpha * f;
    Env.blit(ctx, this.poses[i + 1], x, yBottom - this.h, dpr);
    ctx.globalAlpha = 1;
  }
}
