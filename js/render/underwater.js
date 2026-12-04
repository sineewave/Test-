'use strict';
// AquaWorld — 水下共享渲染器（v3.0 水下场景 2.0）：焦散、光束、海雪、鱼群、视差剪影、海洋伙伴
/* ============================================
   UNDERWATER  (V3-C)
   Shared, cache-friendly drawing helpers for the dive scene (js/scenes/dive_env.js) and the fishing
   scene's underwater half (js/scenes/fishing_env.js). Per-zone looks live in js/render/biomes.js.

   Performance rules (phones, Quality 高/中/低 in js/render/viewport.js):
   - Everything expensive is pre-rendered once into small sprites: caustic frames (128² tileable,
     generated lazily one frame at a time), the god-ray beam, glow dots, blurred foreground fronds.
   - Per frame we only blit sprites / fill batched paths (one fill per fish school, one per snow layer).
   - Counts scale with Quality.n(); caustic cross-fading is skipped on 低.
   Colour helpers (_envMix, _envMul, _envCss, _envRng) come from js/scenes/fishing_env.js.
   ============================================ */
const Underwater = {
  /* ---------- depth colour grading ---------- */
  /** Water colour at world depth y (px) for a biome: piecewise blend of the grade stops. */
  gradeAt(b, y) {
    const g = b.grade;
    if (y <= g[0][0]) return _envRgb(g[0][1]);
    for (let i = 1; i < g.length; i++) {
      if (y <= g[i][0]) { const u = (y - g[i - 1][0]) / (g[i][0] - g[i - 1][0]); return _envMix(g[i - 1][1], g[i][1], u * u * (3 - 2 * u)); }
    }
    const last = g[g.length - 1];
    return _envMix(last[1], '#010307', Math.min(0.8, (y - last[0]) / 1400));
  },
  _lvl() { return typeof Quality !== 'undefined' ? Quality.level : '高'; },
  n(c, min = 0) { return typeof Quality !== 'undefined' ? Math.max(min, Math.round(c * Quality.particles())) : c; },

  /* ---------- sprites ---------- */
  _glows: {},
  /** Soft round glow (64²), cached per colour. */
  glow(col) {
    if (this._glows[col]) return this._glows[col];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, _envCss(_envMix(col, '#ffffff', 0.55), 1)); g.addColorStop(0.25, _envCss(col, 0.55)); g.addColorStop(1, _envCss(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (this._glows[col] = c);
  },
  /** A god-ray beam: soft horizontal profile, bright at the top, fading out downward. 48×512. */
  ray() {
    if (this._ray) return this._ray;
    const c = document.createElement('canvas'); c.width = 48; c.height = 512;
    const x = c.getContext('2d');
    const h = x.createLinearGradient(0, 0, 48, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)'); h.addColorStop(0.3, 'rgba(255,255,255,0.55)'); h.addColorStop(0.5, 'rgba(255,255,255,1)'); h.addColorStop(0.7, 'rgba(255,255,255,0.55)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = h; x.fillRect(0, 0, 48, 512);
    x.globalCompositeOperation = 'destination-in';
    const v = x.createLinearGradient(0, 0, 0, 512);
    v.addColorStop(0, 'rgba(0,0,0,0.6)'); v.addColorStop(0.08, 'rgba(0,0,0,1)'); v.addColorStop(0.45, 'rgba(0,0,0,0.45)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = v; x.fillRect(0, 0, 48, 512);
    return (this._ray = c);
  },
  /** Out-of-focus bubble for the foreground. */
  bokeh() {
    if (this._bokeh) return this._bokeh;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(28, 26, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.75, 'rgba(230,250,255,0.18)'); g.addColorStop(0.9, 'rgba(240,252,255,0.45)'); g.addColorStop(1, 'rgba(240,252,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill();
    return (this._bokeh = c);
  },

  /* ---------- caustics: tileable animated Worley (F2−F1) network ---------- */
  CAUSTIC_SIZE: 128,
  CAUSTIC_FRAMES: 12,
  _caus: {},
  /** Frame i of the caustic loop tinted `col` (generated on first use, ≈1 ms each). */
  causticFrame(col, i) {
    const set = this._caus[col] || (this._caus[col] = { frames: [], pats: [] });
    if (set.frames[i]) return set.frames[i];
    const S = this.CAUSTIC_SIZE, G = 4, cell = S / G, NF = this.CAUSTIC_FRAMES, ph = i / NF * Math.PI * 2;
    const px = new Float32Array(G * G), py = new Float32Array(G * G);
    const rnd = _envRng(9137);
    for (let k = 0; k < G * G; k++) {
      const bx = (k % G + 0.2 + rnd() * 0.6) * cell, by = (Math.floor(k / G) + 0.2 + rnd() * 0.6) * cell, a0 = rnd() * 6.283, r = cell * (0.16 + rnd() * 0.12), dir = rnd() < 0.5 ? 1 : -1;
      px[k] = bx + Math.cos(a0 + ph * dir) * r; py[k] = by + Math.sin(a0 + ph * dir) * r * 0.8;
    }
    const c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data, rgb = _envRgb(col);
    const edge = cell * 0.2;
    for (let yy = 0; yy < S; yy++) {
      const cy = Math.floor(yy / cell);
      for (let xx = 0; xx < S; xx++) {
        const cx = Math.floor(xx / cell);
        let d1 = 1e9, d2 = 1e9;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          let gx = cx + ox, gy = cy + oy, sx = 0, sy = 0;
          if (gx < 0) { gx += G; sx = -S; } else if (gx >= G) { gx -= G; sx = S; }
          if (gy < 0) { gy += G; sy = -S; } else if (gy >= G) { gy -= G; sy = S; }
          const k = gy * G + gx, dx = px[k] + sx - xx, dy = py[k] + sy - yy, dd = dx * dx + dy * dy;
          if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
        }
        const v = Math.sqrt(d2) - Math.sqrt(d1);
        let b = Math.max(0, 1 - v / edge); b = b * b * (0.65 + 0.35 * b);
        const o = (yy * S + xx) * 4;
        d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = Math.round(b * 235);
      }
    }
    x.putImageData(img, 0, 0);
    return (set.frames[i] = c);
  },
  /** [{pat, a}] patterns to blend for time t (cross-faded pair; a single frame on 低). */
  caustics(ctx, col, t, fps = 5) {
    const NF = this.CAUSTIC_FRAMES, f = (t * fps) % NF, i0 = Math.floor(f), i1 = (i0 + 1) % NF, u = f - i0;
    const set = this._caus[col] || (this._caus[col] = { frames: [], pats: [] });
    const pat = i => set.pats[i] || (set.pats[i] = ctx.createPattern(this.causticFrame(col, i), 'repeat'));
    if (this._lvl() === '低') return [{ pat: pat(u < 0.5 ? i0 : i1), a: 1 }];
    return [{ pat: pat(i0), a: 1 - u }, { pat: pat(i1), a: u }];
  },

  /* ---------- blurred foreground fronds ---------- */
  _fore: {},
  /** Sprite for a foreground frond (blur baked in once). Returns { c, w, h } in logical px. */
  foreSprite(kind, col, v) {
    const key = `${kind}|${col}|${v}`;
    if (this._fore[key]) return this._fore[key];
    const rnd = _envRng(v * 31 + kind.length * 7), w = kind === 'root' ? 260 : kind === 'fan' || kind === 'coral' ? 260 : 150, h = kind === 'fan' || kind === 'coral' ? 300 : 460, sc = 1;
    const c = document.createElement('canvas'); c.width = w * sc; c.height = h * sc;
    const x = c.getContext('2d'); x.scale(sc, sc);
    try { x.filter = 'blur(3px)'; } catch (e) { /* older browsers: crisp is fine */ }
    x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round'; x.lineJoin = 'round';
    const cx = w / 2;
    if (kind === 'reed' || kind === 'seagrass') {
      const n = kind === 'reed' ? 4 : 7;
      for (let i = 0; i < n; i++) {
        const bx = cx + (rnd() - 0.5) * w * 0.45, top = h * (0.08 + rnd() * 0.4), lean = (rnd() - 0.5) * 60, bw = kind === 'reed' ? 6 + rnd() * 4 : 9 + rnd() * 6;
        x.beginPath(); x.moveTo(bx - bw / 2, h); x.quadraticCurveTo(bx + lean * 0.3 - bw / 2, (h + top) / 2, bx + lean, top);
        x.quadraticCurveTo(bx + lean * 0.3 + bw / 2, (h + top) / 2, bx + bw / 2, h); x.fill();
        if (kind === 'reed' && rnd() < 0.6) { x.beginPath(); x.ellipse(bx + lean * 0.92, top + 30, 5, 16, lean * 0.004, 0, Math.PI * 2); x.fill(); }
      }
    } else if (kind === 'kelp') {
      for (let s = 0; s < 2; s++) {
        const bx = cx + (s - 0.5) * 40, lean = (rnd() - 0.5) * 50;
        x.lineWidth = 7; x.beginPath(); x.moveTo(bx, h); x.bezierCurveTo(bx + 20, h * 0.65, bx - 20 + lean, h * 0.35, bx + lean, 10); x.stroke();
        for (let j = 1; j < 9; j++) {
          const f = j / 9, ly = h - (h - 10) * f, lx = bx + lean * f + Math.sin(f * 7 + s) * 10, side = j % 2 ? 1 : -1;
          x.beginPath(); x.ellipse(lx + side * 18, ly, 26, 8, side * -0.55, 0, Math.PI * 2); x.fill();
        }
      }
    } else if (kind === 'root') {
      // arching mangrove prop roots hanging from the top of the sprite
      for (let i = 0; i < 4; i++) {
        const sx = cx + (rnd() - 0.5) * 60, sp = (rnd() - 0.5) * 220, end = h * (0.6 + rnd() * 0.4);
        x.lineWidth = 9 + rnd() * 8; x.beginPath(); x.moveTo(sx, -10); x.bezierCurveTo(sx + sp * 0.2, end * 0.4, sx + sp * 0.8, end * 0.7, sx + sp, end); x.stroke();
        x.lineWidth = 3; x.beginPath(); x.moveTo(sx + sp * 0.5, end * 0.6); x.lineTo(sx + sp * 0.5 + (rnd() - 0.5) * 50, end * 0.6 + 60); x.stroke();
      }
    } else if (kind === 'coral') {
      // staghorn coral silhouette: chunky forking branches
      const br = (bx, by, a, len, d, lw) => {
        const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
        x.lineWidth = lw; x.beginPath(); x.moveTo(bx, by); x.lineTo(ex, ey); x.stroke();
        if (d < 3) { br(ex, ey, a - 0.35 - rnd() * 0.3, len * (0.62 + rnd() * 0.2), d + 1, lw * 0.72); br(ex, ey, a + 0.3 + rnd() * 0.3, len * (0.6 + rnd() * 0.2), d + 1, lw * 0.72); }
        else { x.beginPath(); x.arc(ex, ey, lw * 0.7, 0, Math.PI * 2); x.fill(); }
      };
      for (let i = 0; i < 3; i++) br(cx + (i - 1) * 40, h, -Math.PI / 2 + (i - 1) * 0.35, 90 + rnd() * 30, 0, 16);
    } else if (kind === 'fan') {
      // sea fan + branching coral silhouette
      x.lineWidth = 3;
      for (let b = 0; b < 13; b++) { const a = -Math.PI / 2 + (b - 6) * 0.13; x.beginPath(); x.moveTo(cx, h); x.quadraticCurveTo(cx + Math.cos(a) * h * 0.45, h + Math.sin(a) * h * 0.55, cx + Math.cos(a) * h * 0.9, h + Math.sin(a) * h * 0.9); x.stroke(); }
      x.lineWidth = 1.6;
      for (let r = 0.3; r < 0.95; r += 0.12) { x.beginPath(); x.arc(cx, h, h * r, -Math.PI / 2 - 0.8, -Math.PI / 2 + 0.8); x.stroke(); }
    }
    return (this._fore[key] = { c, w, h, sc });
  },

  /* ---------- bitmap cache for small animated critters (one drawImage instead of dozens of path calls) ---------- */
  _spr: {},
  /** Cached bitmap of draw(x) painted around (0,0) within the logical box [x0,x1]×[y0,y1], at `res` px per unit. */
  sprite(key, x0, y0, x1, y1, res, draw) {
    const k = key + '|' + res; let s = this._spr[k];
    if (s) return s;
    const c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * res); c.height = Math.ceil((y1 - y0) * res);
    const x = c.getContext('2d'); x.setTransform(res, 0, 0, res, -x0 * res, -y0 * res); draw(x);
    return (this._spr[k] = { c, x0, y0, w: x1 - x0, h: y1 - y0 });
  },
  /** Far creature silhouette (whale / manta / turtle / seal) as a cached bitmap, 4 flap frames. */
  BIG_BOX: { whale: [-310, -62, 212, 116], manta: [-124, -96, 76, 92], turtle: [-42, -32, 50, 32], seal: [-78, -24, 60, 24] },
  drawBig(ctx, kind, px, py, s, dir, flap, col, res) {
    const bx = this.BIG_BOX[kind], f = Math.round((flap + 1) * 1.5), fl = f / 1.5 - 1;
    const sp = this.sprite(`big|${kind}|${col}|${dir}|${f}|${s.toFixed(3)}`, bx[0] * s - 2, bx[1] * s - 2, bx[2] * s + 2, bx[3] * s + 2, res, x => this[kind](x, 0, 0, s, 1, fl, col));
    if (dir > 0) ctx.drawImage(sp.c, px + sp.x0, py + sp.y0, sp.w, sp.h);
    else { ctx.save(); ctx.translate(px, py); ctx.scale(-1, 1); ctx.drawImage(sp.c, sp.x0, sp.y0, sp.w, sp.h); ctx.restore(); }
  },
  /** Crab as a cached bitmap (4 leg phases per direction). col: hex string or [r,g,b]. */
  drawCrab(ctx, px, py, s, dir, legs, col, big, res) {
    const f = ((Math.round(legs / (Math.PI / 2)) % 4) + 4) % 4, css = _envCss(col); // col: hex or rgb array
    const sp = this.sprite(`crab|${css}|${big ? 1 : 0}|${dir}|${f}|${s.toFixed(3)}`, -20 * s, -22 * s, 20 * s, 4 * s, res, x => this.crab(x, 0, 0, s, dir, f * Math.PI / 2, col, big));
    ctx.drawImage(sp.c, px + sp.x0, py + sp.y0, sp.w, sp.h);
  },

  /* ---------- small painters (world space, ctx already transformed) ---------- */
  /** A rounded boulder. c = base rgb. */
  rock(x, r, c, opt = {}) {
    const ry = r.r * r.sq;
    x.save(); x.translate(r.x, r.y); x.rotate(r.tilt);
    const g = x.createLinearGradient(0, -ry, 0, ry * 0.5);
    g.addColorStop(0, _envCss(_envMix(c, '#ffffff', 0.2))); g.addColorStop(0.55, _envCss(c)); g.addColorStop(1, _envCss(_envMul(c, 0.5)));
    x.fillStyle = g; x.beginPath();
    x.moveTo(-r.r * 1.25, ry * 0.3);
    x.bezierCurveTo(-r.r * 1.3, -ry * 0.6, -r.r * 0.5, -ry * 1.15, r.r * 0.1, -ry);
    x.bezierCurveTo(r.r * 0.8, -ry * 0.95, r.r * 1.3, -ry * 0.3, r.r * 1.2, ry * 0.3);
    x.closePath(); x.fill();
    x.strokeStyle = _envCss(_envMul(c, 0.45), 0.6); x.lineWidth = 1.5; x.stroke();
    // facets + cracks
    x.fillStyle = _envCss(_envMul(c, 0.78), 0.55);
    x.beginPath(); x.moveTo(r.r * 0.25, -ry * 0.98); x.bezierCurveTo(r.r * 0.9, -ry * 0.8, r.r * 1.25, -ry * 0.2, r.r * 1.2, ry * 0.3); x.lineTo(r.r * 0.5, ry * 0.3); x.quadraticCurveTo(r.r * 0.55, -ry * 0.4, r.r * 0.25, -ry * 0.98); x.fill();
    x.strokeStyle = _envCss(_envMul(c, 0.5), 0.5); x.lineWidth = 1.3;
    const sd = r.seed;
    x.beginPath(); x.moveTo(-r.r * 0.2 + Math.sin(sd) * r.r * 0.3, -ry * 0.95); x.lineTo(-r.r * 0.05 + Math.sin(sd * 2) * 8, -ry * 0.45); x.lineTo(r.r * 0.15, -ry * 0.1);
    x.moveTo(r.r * 0.5, -ry * 0.7); x.lineTo(r.r * 0.62 + Math.cos(sd) * 6, -ry * 0.3); x.stroke();
    if (opt.cap) { // moss / algae / snow / sponge cap
      x.fillStyle = opt.cap; x.beginPath(); x.ellipse(-r.r * 0.15, -ry * 0.9, r.r * 0.7, ry * 0.22, -0.1, Math.PI, 0); x.fill();
    }
    if (opt.barnacles) {
      x.fillStyle = opt.barnacles;
      for (let i = 0; i < 6; i++) { const a = Math.PI + 0.3 + i * 0.45 + Math.sin(sd + i) * 0.1; x.beginPath(); x.arc(Math.cos(a) * r.r * 0.9, Math.sin(a) * ry * 0.85 + 2, 2 + (i % 3), 0, Math.PI * 2); x.fill(); }
    }
    x.restore();
  },
  star(x, d, col) {
    x.save(); x.translate(d.x, d.y); x.rotate(d.rot); x.scale(d.s, d.s * 0.55);
    x.fillStyle = col; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 3.6 : 10; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,240,220,0.35)'; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.4; x.beginPath(); x.arc(Math.cos(a) * 5, Math.sin(a) * 5, 1.1, 0, Math.PI * 2); x.fill(); }
    x.restore();
  },
  shell(x, d, k) {
    x.save(); x.translate(d.x, d.y); x.rotate(d.rot * 0.2); x.scale(d.s, d.s);
    x.fillStyle = _envCss(_envMul('#f2e2c8', k)); x.strokeStyle = _envCss(_envMul('#b89a78', k)); x.lineWidth = 1;
    x.beginPath(); x.moveTo(-7, 0); x.quadraticCurveTo(0, -11, 7, 0); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); for (let i = -2; i <= 2; i++) { x.moveTo(0, 0); x.lineTo(i * 2.6, -6 + Math.abs(i)); } x.stroke();
    x.restore();
  },
  urchin(x, d, k, col = '#4a3460') {
    x.save(); x.translate(d.x, d.y); x.scale(d.s, d.s);
    x.strokeStyle = _envCss(_envMul(_envMix(col, '#000000', 0.3), k)); x.lineWidth = 1.1;
    x.beginPath(); for (let i = 0; i < 17; i++) { const a = Math.PI + i * Math.PI / 16; x.moveTo(0, -3); x.lineTo(Math.cos(a) * 12, -3 + Math.sin(a) * 12); } x.stroke();
    x.fillStyle = _envCss(_envMul(col, k)); x.beginPath(); x.ellipse(0, -2, 6.5, 4.8, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.ellipse(-2, -4, 2.5, 1.4, 0, 0, Math.PI * 2); x.fill();
    x.restore();
  },
  leaf(x, px, py, rot, s, col) {
    x.save(); x.translate(px, py); x.rotate(rot); x.scale(s, s * 0.5);
    x.fillStyle = col; x.beginPath(); x.moveTo(-9, 0); x.quadraticCurveTo(0, -7, 9, 0); x.quadraticCurveTo(0, 7, -9, 0); x.fill();
    x.strokeStyle = 'rgba(40,24,10,0.35)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(-9, 0); x.lineTo(10, 0); x.stroke();
    x.restore();
  },

  /** Far silhouettes for a flat cross-section (fishing scene): biome-specific shapes along a strip.
   *  topY = water surface, baseY = far floor line; col = hazy fill, ice = pale fill for icebergs. */
  farStrip(x, B, W, topY, baseY, col, ice, rnd) {
    const k = B.far.kind, depth = baseY - topY;
    x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round';
    const arch = (cx, s) => { const h = 150 * s, w = 170 * s, ay = baseY + 4;
      x.beginPath(); x.moveTo(cx - w * 0.6, ay); x.bezierCurveTo(cx - w * 0.62, ay - h * 0.8, cx - w * 0.3, ay - h * 1.05, cx, ay - h); x.bezierCurveTo(cx + w * 0.35, ay - h * 1.02, cx + w * 0.62, ay - h * 0.7, cx + w * 0.6, ay);
      x.lineTo(cx + w * 0.32, ay); x.bezierCurveTo(cx + w * 0.3, ay - h * 0.55, cx - w * 0.28, ay - h * 0.6, cx - w * 0.3, ay); x.closePath(); x.fill(); };
    if (k === 'bank' || k === 'dunes') {
      x.lineWidth = 2;
      for (let i = 0; i < W / 26; i++) { const tx = rnd() * W, th = (k === 'bank' ? 26 : 14) + rnd() * 30; x.beginPath(); for (let j = -2; j <= 2; j++) { x.moveTo(tx + j * 3, baseY + 4); x.quadraticCurveTo(tx + j * 4, baseY - th * 0.5, tx + j * 7, baseY - th * (1 - Math.abs(j) * 0.15)); } x.stroke(); }
      if (k === 'dunes') arch(W * (0.25 + rnd() * 0.5), 0.7);
      else for (let i = 0; i < 3; i++) { const lx = rnd() * W; x.save(); x.translate(lx, baseY - 6); x.rotate((rnd() - 0.5) * 0.5); x.lineWidth = 8; x.beginPath(); x.moveTo(-50, 0); x.lineTo(50, 0); x.moveTo(15, 0); x.lineTo(28, -18); x.stroke(); x.restore(); }
    } else if (k === 'reefwall') {
      for (let i = 0; i < W / 40; i++) { const bx = rnd() * W, r = 10 + rnd() * 22; x.beginPath(); x.ellipse(bx, baseY + 2, r * 1.3, r, 0, Math.PI, 0); x.fill(); }
      x.lineWidth = 1.3; for (let i = 0; i < W / 90; i++) { const fx = rnd() * W, h = 20 + rnd() * 30; x.beginPath(); for (let b = 0; b < 7; b++) { const a = -Math.PI / 2 + (b - 3) * 0.2; x.moveTo(fx, baseY); x.lineTo(fx + Math.cos(a) * h, baseY + Math.sin(a) * h); } x.stroke(); }
      arch(W * (0.6 + rnd() * 0.3), 0.6);
    } else if (k === 'void') {
      arch(W * (0.3 + rnd() * 0.4), 0.9);
    } else if (k === 'roots') {
      for (let i = 0; i < W / 70; i++) { const rx = rnd() * W, sp = (rnd() - 0.5) * 90; x.lineWidth = 2.5 + rnd() * 3; x.beginPath(); x.moveTo(rx, topY - 4); x.bezierCurveTo(rx + sp * 0.2, topY + depth * 0.3, rx + sp * 0.8, topY + depth * 0.6, rx + sp, baseY + 4); x.stroke(); }
    } else if (k === 'icebergs') {
      x.fillStyle = ice;
      for (let i = 0; i < Math.max(2, W / 380); i++) { const bx = rnd() * W, w = 50 + rnd() * 90, h = depth * (0.25 + rnd() * 0.35);
        x.beginPath(); x.moveTo(bx - w, topY); x.lineTo(bx - w * 0.7, topY + h * 0.5); x.lineTo(bx - w * 0.2, topY + h * 0.85); x.lineTo(bx + w * 0.15, topY + h); x.lineTo(bx + w * 0.6, topY + h * 0.55); x.lineTo(bx + w, topY); x.closePath(); x.fill(); }
    } else if (k === 'spires') {
      for (let i = 0; i < W / 110; i++) { const sx = rnd() * W, sw = 14 + rnd() * 22, sh = depth * (0.15 + rnd() * 0.35); x.beginPath(); x.moveTo(sx - sw, baseY + 4); x.lineTo(sx - sw * 0.25, baseY - sh); x.lineTo(sx + sw * 0.15, baseY - sh * 0.9); x.lineTo(sx + sw, baseY + 4); x.fill(); }
    }
  },

  /* ---------- critters (decoration only) ---------- */
  /** Side-view crab. legs: walk phase; claw: 0..1 raised; big: fiddler-crab claw. */
  crab(x, px, py, s, dir, legs, col, big) {
    x.save(); x.translate(px, py); x.scale(s * dir, s);
    const dark = _envCss(_envMul(col, 0.6)), body = _envCss(col);
    x.strokeStyle = dark; x.lineWidth = 1.6; x.lineCap = 'round';
    x.beginPath();
    for (let i = 0; i < 3; i++) {
      for (const sd of [-1, 1]) {
        const lx = sd * (3 + i * 2.6), ph = legs + i * 1.3 + (sd > 0 ? 0 : Math.PI), lift = Math.max(0, Math.sin(ph)) * 2.2;
        x.moveTo(lx, -4); x.lineTo(lx + sd * 4.5, -7 - lift); x.lineTo(lx + sd * 7 + Math.cos(ph) * 1.5, 0 - lift * 0.3);
      }
    }
    x.stroke();
    x.fillStyle = body; x.beginPath(); x.ellipse(0, -6, 9, 5.5, 0, Math.PI * 1.02, Math.PI * 1.98); x.lineTo(8, -5); x.quadraticCurveTo(0, -2, -8, -5); x.fill();
    // claws
    x.fillStyle = body; x.strokeStyle = dark; x.lineWidth = 1.4;
    const cs = big ? 1.9 : 1;
    x.beginPath(); x.moveTo(7, -7); x.lineTo(11, -11); x.stroke();
    x.beginPath(); x.ellipse(12, -13, 3.2 * cs, 2.2 * cs, -0.6, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(-7, -7); x.lineTo(-10, -11); x.stroke();
    x.beginPath(); x.ellipse(-10.5, -12.5, 2.6, 1.9, 0.6, 0, Math.PI * 2); x.fill();
    // eye stalks
    x.strokeStyle = dark; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-2.5, -10); x.lineTo(-3, -14); x.moveTo(2.5, -10); x.lineTo(3, -14); x.stroke();
    x.fillStyle = '#10141c'; x.beginPath(); x.arc(-3, -14.5, 1.3, 0, Math.PI * 2); x.arc(3, -14.5, 1.3, 0, Math.PI * 2); x.fill();
    x.restore();
  },
  /** Tiny clownfish-like fish (orange, white bands). */
  clown(x, px, py, dir, s, wag) {
    x.save(); x.translate(px, py); x.scale(dir * s, s);
    x.fillStyle = '#ff7a2a'; x.beginPath(); x.ellipse(0, 0, 7, 3.8, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(-6, 0); x.lineTo(-10, -3.5 + wag); x.lineTo(-10, 3.5 + wag); x.fill();
    x.fillStyle = '#ffffff'; x.fillRect(1.2, -3.4, 1.8, 6.8); x.fillRect(-4, -2.8, 1.5, 5.6);
    x.fillStyle = '#121620'; x.beginPath(); x.arc(4.4, -0.8, 0.9, 0, Math.PI * 2); x.fill();
    x.restore();
  },
  /** Silhouettes for far creatures (filled in one flat colour). flap: −1..1 */
  turtle(x, px, py, s, dir, flap, col) {
    x.save(); x.translate(px, py); x.scale(s * dir, s); x.fillStyle = col;
    x.beginPath(); x.ellipse(0, 0, 30, 17, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(36, -2, 10, 7, 0.1, 0, Math.PI * 2); x.fill();
    x.save(); x.translate(10, 6); x.rotate(0.5 + flap * 0.6); x.beginPath(); x.ellipse(14, 0, 22, 6, 0, 0, Math.PI * 2); x.fill(); x.restore();
    x.save(); x.translate(10, -6); x.rotate(-0.5 - flap * 0.6); x.beginPath(); x.ellipse(14, 0, 20, 5, 0, 0, Math.PI * 2); x.fill(); x.restore();
    x.save(); x.translate(-22, 8); x.rotate(0.6 - flap * 0.3); x.beginPath(); x.ellipse(-6, 0, 10, 4, 0, 0, Math.PI * 2); x.fill(); x.restore();
    x.restore();
  },
  manta(x, px, py, s, dir, flap, col) {
    x.save(); x.translate(px, py); x.scale(s * dir, s); x.fillStyle = col;
    const f = flap * 22;
    x.beginPath(); x.moveTo(60, 0);
    x.quadraticCurveTo(30, -12, 0, -14 - f * 0.2); x.quadraticCurveTo(-30, -60 - f, -54, -70 - f); x.quadraticCurveTo(-36, -22, -40, -4);
    x.lineTo(-120, 2); x.lineTo(-40, 6);
    x.quadraticCurveTo(-36, 22, -54, 66 + f * 0.6); x.quadraticCurveTo(-30, 56 + f * 0.5, 0, 14); x.quadraticCurveTo(30, 12, 60, 0); x.fill();
    x.beginPath(); x.moveTo(58, -4); x.quadraticCurveTo(72, -10, 70, -2); x.moveTo(58, 4); x.quadraticCurveTo(72, 10, 70, 2); x.fill();
    x.restore();
  },
  whale(x, px, py, s, dir, flap, col) {
    x.save(); x.translate(px, py); x.scale(s * dir, s); x.fillStyle = col;
    x.beginPath(); x.moveTo(200, 10);
    x.bezierCurveTo(196, -40, 120, -58, 20, -52); x.bezierCurveTo(-80, -46, -170, -20, -240, -4 + flap * 6);
    x.lineTo(-300, -36 + flap * 24); x.quadraticCurveTo(-286, -6 + flap * 10, -306, 26 + flap * 20); x.lineTo(-240, 8 + flap * 6);
    x.bezierCurveTo(-170, 26, -60, 50, 40, 46); x.bezierCurveTo(130, 42, 196, 40, 200, 10); x.fill();
    x.beginPath(); x.moveTo(60, 34); x.quadraticCurveTo(20, 90 + flap * 10, -30, 100 + flap * 12); x.quadraticCurveTo(0, 60, 20, 38); x.fill();
    x.restore();
  },
  seal(x, px, py, s, dir, flap, col) {
    x.save(); x.translate(px, py); x.scale(s * dir, s); x.fillStyle = col;
    x.beginPath(); x.moveTo(56, -2); x.quadraticCurveTo(54, -16, 36, -16); x.bezierCurveTo(10, -18, -30, -14, -50, -2);
    x.lineTo(-74, -12 + flap * 8); x.lineTo(-66, 0); x.lineTo(-74, 12 + flap * 8); x.lineTo(-50, 4);
    x.bezierCurveTo(-20, 16, 20, 16, 40, 10); x.quadraticCurveTo(56, 8, 56, -2); x.fill();
    x.beginPath(); x.ellipse(10, 12, 12, 4, 0.6 + flap * 0.4, 0, Math.PI * 2); x.fill();
    x.restore();
  },
  /** Translucent drifting jelly (decoration). */
  jelly(x, px, py, r, ph, col, a) {
    const pulse = Math.max(0, Math.sin(ph * 1.5)), wd = 1 + pulse * 0.12, sq = 1 - pulse * 0.15;
    x.globalAlpha = a; x.fillStyle = col; x.strokeStyle = col; x.lineWidth = Math.max(0.8, r * 0.08);
    x.beginPath(); x.moveTo(px - r * wd, py); x.bezierCurveTo(px - r * wd, py - r * 1.2 * sq, px + r * wd, py - r * 1.2 * sq, px + r * wd, py); x.closePath(); x.fill();
    x.beginPath();
    for (let i = 0; i < 4; i++) { const bx = px + (i - 1.5) * r * 0.45; x.moveTo(bx, py); x.quadraticCurveTo(bx + Math.sin(ph * 2 + i) * r * 0.4, py + r * 1.2, bx + Math.sin(ph * 1.3 + i) * r * 0.3, py + r * (2 + (i % 2) * 0.6)); }
    x.stroke(); x.globalAlpha = 1;
  },
};

/* ============================================
   FISH SCHOOLS (boids) — decoration: they school, wheel and scatter from threats.
   opts: { schools, n, cols:[[body,back],…], size, x0, x1, top(x), bottom(x), rnd, speed }
   ============================================ */
class UWBoids {
  constructor(o) {
    this.o = o; this.schools = [];
    const rnd = o.rnd;
    for (let s = 0; s < o.schools; s++) {
      const x = o.x0 + (s + 0.25 + rnd() * 0.5) * (o.x1 - o.x0) / o.schools;
      const top = o.top(x), bot = o.bottom(x), y = top + (bot - top) * (0.3 + rnd() * 0.5);
      const col = o.cols[s % o.cols.length], n = o.n, f = [];
      for (let i = 0; i < n; i++) f.push({ x: x + (rnd() - 0.5) * 120, y: y + (rnd() - 0.5) * 60, vx: 30, vy: 0, ph: rnd() * 6.28, s: 0.8 + rnd() * 0.4 });
      this.schools.push({ x, y, home: x, tx: x, ty: y, rt: 0, col, f, fear: 0, range: o.range || 700, sp: (o.speed || 60) * (0.85 + rnd() * 0.3) });
    }
  }
  /** threats: [{x, y, r, k}] — fish within r flee with strength k. view: {x0,x1,y0,y1} to skip far schools. */
  update(dt, t, threats, view) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    const o = this.o;
    for (const S of this.schools) {
      const far = view && (S.x < view.x0 - 900 || S.x > view.x1 + 900);
      // wander target: wheel around the home range
      S.rt -= dt;
      if (S.rt <= 0) {
        S.rt = 3 + Math.random() * 5;
        S.tx = Math.max(o.x0, Math.min(o.x1, S.home + (Math.random() - 0.5) * 2 * S.range));
        const top = o.top(S.tx), bot = o.bottom(S.tx);
        S.ty = top + (bot - top) * (0.2 + Math.random() * 0.7);
      }
      let cx = 0, cy = 0, ax = 0, ay = 0; const n = S.f.length;
      for (const f of S.f) { cx += f.x; cy += f.y; ax += f.vx; ay += f.vy; }
      cx /= n; cy /= n; ax /= n; ay /= n; S.x = cx; S.y = cy;
      if (far) { // off screen: move as a blob, cheap
        const dx = S.tx - cx, dy = S.ty - cy, d = Math.hypot(dx, dy) || 1, mx = dx / d * S.sp * dt, my = dy / d * S.sp * 0.5 * dt;
        for (const f of S.f) { f.x += mx; f.y += my; f.vx = dx / d * S.sp; f.vy = 0; }
        continue;
      }
      S.fear = Math.max(0, S.fear - dt);
      for (let i = 0; i < n; i++) {
        const f = S.f[i];
        let fx = (cx - f.x) * 0.8 + (ax - f.vx) * 1.4 + (S.tx - cx) * 0.35, fy = (cy - f.y) * 0.9 + (ay - f.vy) * 1.4 + (S.ty - cy) * 0.35;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const g = S.f[j], dx = f.x - g.x, dy = f.y - g.y, d2 = dx * dx + dy * dy;
          if (d2 < 260 && d2 > 0.01) { const k = (260 - d2) / 260 * 140 / Math.sqrt(d2); fx += dx * k; fy += dy * k * 1.4; }
        }
        let flee = 0;
        for (const th of threats) {
          const dx = f.x - th.x, dy = f.y - th.y, d2 = dx * dx + dy * dy;
          if (d2 < th.r * th.r) { const d = Math.sqrt(d2) || 1, k = (1 - d / th.r) * th.k; fx += dx / d * k * 1400; fy += dy / d * k * 900; flee = Math.max(flee, k); }
        }
        if (flee > 0.05) S.fear = Math.max(S.fear, 1.2);
        // floor / surface
        const bot = o.bottom(f.x), top = o.top(f.x);
        if (f.y > bot) fy -= (f.y - bot) * 6; if (f.y < top) fy += (top - f.y) * 6;
        f.vx += fx * dt; f.vy += fy * dt;
        const sp = Math.hypot(f.vx, f.vy), max = S.sp * (S.fear > 0 ? 3.6 : 1.25) * (0.9 + f.s * 0.1), min = S.sp * 0.45;
        if (sp > max) { f.vx *= max / sp; f.vy *= max / sp; } else if (sp < min && sp > 0.01) { f.vx *= min / sp; f.vy *= min / sp; }
        f.vy *= 0.985;
        f.x += f.vx * dt; f.y += f.vy * dt;
        f.ph += dt * (6 + sp * 0.06);
      }
    }
  }
  /** One batched path per school (body), one for the darker back. */
  draw(x, x0, x1, light = 1, sz = 1) {
    const size = (this.o.size || 1) * sz;
    for (const S of this.schools) {
      if (S.x < x0 - 300 || S.x > x1 + 300) continue;
      if (S._lk !== light) { S._lk = light; S._body = _envCss(_envMul(S.col[0], light)); S._back = _envCss(_envMul(S.col[1], light)); }
      const body = S._body, back = S._back;
      for (let pass = 0; pass < (this.o.backPass === false ? 1 : 2); pass++) {
        x.fillStyle = pass ? back : body; x.beginPath();
        for (const f of S.f) {
          if (f.x < x0 - 30 || f.x > x1 + 30) continue;
          const sp = Math.hypot(f.vx, f.vy) || 1, k = size * f.s, c = f.vx / sp * k, s = f.vy / sp * k, w = Math.sin(f.ph) * 2.2, fx = f.x, fy = f.y;
          // local (lx, ly) → world: fx + lx·c − ly·s, fy + lx·s + ly·c   (no allocations: this runs for every fish)
          if (!pass) {
            x.moveTo(fx + 9 * c, fy + 9 * s);
            x.lineTo(fx + 2 * c + 3.4 * s, fy + 2 * s - 3.4 * c); x.lineTo(fx - 6 * c + s, fy - 6 * s - c);
            x.lineTo(fx - 11 * c - (w - 4) * s, fy - 11 * s + (w - 4) * c); x.lineTo(fx - 9 * c - w * 0.6 * s, fy - 9 * s + w * 0.6 * c); x.lineTo(fx - 11 * c - (w + 4) * s, fy - 11 * s + (w + 4) * c);
            x.lineTo(fx - 6 * c - s, fy - 6 * s + c); x.lineTo(fx + 2 * c - 3.2 * s, fy + 2 * s + 3.2 * c); x.closePath();
          } else {
            x.moveTo(fx + 8 * c + 0.6 * s, fy + 8 * s - 0.6 * c); x.lineTo(fx + 2 * c + 3.4 * s, fy + 2 * s - 3.4 * c); x.lineTo(fx - 6 * c + s, fy - 6 * s - c); x.lineTo(fx + c + 1.2 * s, fy + s - 1.2 * c); x.closePath();
          }
        }
        x.fill();
      }
    }
  }
}
