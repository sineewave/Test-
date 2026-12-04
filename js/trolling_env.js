'use strict';
// AquaWorld — 拖钓场景的远洋画面（V3-E）：天空、海平线、涌浪、水下蓝色深渊、雨雾
/* ============================================
   TROLL ENV (V3-E)
   Open blue sea in side view for the trolling mode (js/trolling.js). The boat sails left, so the
   world scrolls to the right: `scroll` (px) is advanced by Trolling every frame and drives the
   swell rows, the near waveline, motes and cloud drift.
   API-compatible with FishingEnv where the shared fight code reads it: light, tod, waveY(x, t), key.
   Cached layers: sky (gradient + sun / moon / stars), the sea-surface band (horizon → near water)
   and the underwater body. Everything per frame is a handful of batched paths.
   Reuses the palette tables and colour helpers of js/scenes/fishing_env.js.
   ============================================ */
class TrollEnv {
  constructor() {
    this.key = ''; this.L = null; this.scroll = 0; this._scrollV = 0; this.light = 1; this.tod = 'noon'; this.weather = 'sunny';
    this.motes = []; this.clouds = []; this.rain = []; this.rays = [];
    this._flash = 0; this._nextBolt = 6;
  }

  /** Layout for a logical size: horizon, near waterline (the cut through the water), bottom. */
  static layout(W, H) {
    const portrait = H > W * 1.05;
    const waterY = Math.round(H * (portrait ? 0.4 : 0.42));
    const horizonY = Math.round(waterY - Math.max(46, H * (portrait ? 0.13 : 0.16)));
    return { W, H, portrait, phone: W < 640, horizonY, waterY, floorY: H - 16, uw: H - waterY };
  }

  ensure(tod, weather, W, H, dpr) {
    if (weather === 'night') tod = 'night';
    const key = `${tod}|${weather}|${W}|${H}|${dpr}|${typeof Quality !== 'undefined' ? Quality.level : ''}`;
    if (key === this.key) return this.L;
    this.key = key; this.tod = tod; this.weather = weather; this.dpr = dpr;
    this.L = TrollEnv.layout(W, H);
    this._palette(); this._buildSky(); this._buildSea(); this._buildUnder(); this._buildDynamic();
    return this.L;
  }

  _palette() {
    const s = FISH_SKY_TOD[this.tod] || FISH_SKY_TOD.noon, w = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
    const grey = _envMul(w.grey, this.tod === 'night' ? 0.28 : 1);
    this.skyTop = _envMix(s.top, grey, w.amt); this.skyMid = _envMix(s.mid, grey, w.amt); this.skyHor = _envMix(s.hor, grey, w.amt * 0.9);
    this.light = s.light * w.light;
    const lk = 0.3 + 0.7 * this.light;
    // open-ocean blues: hazy at the horizon, saturated near the boat, a dark abyss below
    this.seaFar = _envMix(_envMul('#3f86bd', lk), this.skyHor, 0.35);
    this.seaNear = _envMul('#1f6aa8', lk);
    this.wTop = _envMul('#3d9ad8', 0.35 + 0.65 * this.light);
    this.wMid = _envMul('#14599a', 0.4 + 0.6 * this.light);
    this.wDeep = _envMul('#04224d', 0.5 + 0.5 * this.light);
    this.cloudCol = _envMix(this.tod === 'night' ? '#3a4a66' : this.tod === 'evening' ? '#ffd2b8' : '#ffffff', '#5a6470', w.dark);
    this.sun = s;
  }

  _canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * this.dpr)); c.height = Math.max(1, Math.round(h * this.dpr));
    const x = c.getContext('2d'); x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    return [c, x];
  }

  _buildSky() {
    const { W, horizonY } = this.L, h = horizonY + 4;
    const [c, x] = this._canvas(W, h); this.sky = c;
    const g = x.createLinearGradient(0, 0, 0, horizonY);
    g.addColorStop(0, _envCss(this.skyTop)); g.addColorStop(0.62, _envCss(this.skyMid)); g.addColorStop(1, _envCss(this.skyHor));
    x.fillStyle = g; x.fillRect(0, 0, W, h);
    const s = this.sun, rnd = _envRng(808), wk = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
    if (s.moon && !['storm', 'rainy', 'fog'].includes(this.weather)) {
      for (let i = 0; i < 80; i++) {
        const sx = rnd() * W, sy = rnd() * horizonY * 0.9;
        x.globalAlpha = 0.25 + rnd() * 0.6 * (1 - sy / horizonY); x.fillStyle = '#fffbe8';
        x.beginPath(); x.arc(sx, sy, 0.4 + rnd() * 1.1, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
    }
    const vis = 1 - wk.amt * 0.85;
    this.sunX = W * s.sunX; this.sunY = Math.min(horizonY - 10, horizonY * s.sunY);
    if (vis > 0.1) {
      const R = s.sunR * Math.max(0.8, Math.min(1.3, W / 900));
      const halo = x.createRadialGradient(this.sunX, this.sunY, 0, this.sunX, this.sunY, R * 5);
      halo.addColorStop(0, _envCss(s.sun, 0.55 * vis)); halo.addColorStop(1, _envCss(s.sun, 0));
      x.fillStyle = halo; x.fillRect(this.sunX - R * 5, this.sunY - R * 5, R * 10, R * 10);
      x.globalAlpha = vis; x.fillStyle = _envCss(s.sun); x.beginPath(); x.arc(this.sunX, this.sunY, R, 0, Math.PI * 2); x.fill();
      if (s.moon) { x.fillStyle = _envCss(this.skyTop); x.beginPath(); x.arc(this.sunX + R * 0.45, this.sunY - R * 0.2, R * 0.85, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 1;
    }
    this.sunVis = vis;
    // soft haze right on the horizon
    const hz = x.createLinearGradient(0, horizonY - 26, 0, horizonY + 4);
    hz.addColorStop(0, _envCss(this.skyHor, 0)); hz.addColorStop(1, _envCss(_envMix(this.skyHor, '#ffffff', 0.25), 0.6));
    x.fillStyle = hz; x.fillRect(0, horizonY - 26, W, 30);
  }

  /** The sea surface seen in perspective, horizon → near waterline. */
  _buildSea() {
    const { W, horizonY, waterY } = this.L, h = waterY - horizonY + 14;
    const [c, x] = this._canvas(W, h); this.sea = c; this.seaTop = Math.floor(horizonY * this.dpr) / this.dpr; // device-px aligned
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, _envCss(this.seaFar)); g.addColorStop(0.55, _envCss(_envMix(this.seaFar, this.seaNear, 0.6))); g.addColorStop(1, _envCss(this.seaNear));
    x.fillStyle = g; x.fillRect(0, 0, W, h);
    // a bright hairline where sea meets sky
    x.fillStyle = _envCss(_envMix(this.skyHor, '#ffffff', 0.35), 0.55); x.fillRect(0, 0, W, 1.2);
  }

  _buildUnder() {
    const { W, H, waterY } = this.L, top = Math.floor((waterY - 8) * this.dpr) / this.dpr, h = H - top + 2; // device-px aligned → 1:1 blit
    const [c, x] = this._canvas(W, h); this.under = c; this.underTop = top;
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, _envCss(this.wTop)); g.addColorStop(0.35, _envCss(this.wMid)); g.addColorStop(1, _envCss(this.wDeep));
    x.fillStyle = g; x.fillRect(0, 0, W, h);
    // faint far "blue wall" bands: depth cue without any seabed
    const rnd = _envRng(919);
    x.globalAlpha = 0.035;
    for (let i = 0; i < 5; i++) {
      x.fillStyle = _envCss(i % 2 ? this.wDeep : this.wTop);
      const y = h * (0.3 + rnd() * 0.6);
      x.beginPath(); x.ellipse(rnd() * W, y, W * (0.3 + rnd() * 0.3), 18 + rnd() * 30, 0, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
  }

  _buildDynamic() {
    const { W, H, waterY, horizonY } = this.L, rnd = _envRng(4242);
    const q = n => (typeof Quality !== 'undefined' ? Quality.n(n) : n);
    const wk = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
    this.rays = [];
    if (this.tod !== 'night') for (let i = 0; i < 3; i++) this.rays.push({ x: (i + 0.25 + rnd() * 0.5) / 3, w: 24 + rnd() * 46, ph: rnd() * 6.28, sp: 0.05 + rnd() * 0.05 });
    this._rayA = (this.tod === 'evening' ? 0.09 : 0.14) * wk.light;
    // below 高 the light shafts are baked into the underwater layer (additive full-height quads every
    // frame were the priciest part of the scene on phones)
    if (this.rays.length && typeof Quality !== 'undefined' && Quality.level !== '高') {
      const x = this.under.getContext('2d'), top = this.underTop, len = (H - waterY) * 0.75;
      x.save(); x.globalCompositeOperation = 'lighter';
      const g = x.createLinearGradient(0, waterY - top, 0, waterY - top + len); g.addColorStop(0, 'rgba(216,236,255,1)'); g.addColorStop(1, 'rgba(216,236,255,0)');
      x.fillStyle = g;
      for (const r of this.rays) {
        const rx = r.x * W, y0 = waterY - top;
        x.globalAlpha = this._rayA * 0.85;
        x.beginPath(); x.moveTo(rx - r.w / 2, y0); x.lineTo(rx + r.w / 2, y0); x.lineTo(rx + r.w * 1.2 + 60, y0 + len); x.lineTo(rx - r.w * 0.6 + 60, y0 + len); x.fill();
      }
      x.restore();
      this.rays = [];
    }
    this.motes = [];
    for (let i = 0, n = q(28); i < n; i++) this.motes.push({ x: rnd() * W, y: waterY + 12 + rnd() * (H - waterY - 20), r: 0.7 + rnd() * 1.4, p: 0.35 + rnd() * 0.65 });
    // swell rows: farther rows are thinner, slower and denser (parallax)
    this.rows = [];
    const nr = typeof Quality !== 'undefined' && Quality.level === '低' ? 6 : 9;
    for (let r = 0; r < nr; r++) {
      const f = Math.pow((r + 1) / (nr + 1), 1.5);
      const row = { y: horizonY + (waterY - horizonY) * f, f, sp: Math.round(26 + 150 * f), len: 5 + 34 * f, a: 0.1 + 0.26 * f, ph: rnd() * 300 };
      row.strip = this._swellStrip(row, rnd);
      this.rows.push(row);
    }
    this._cloudSprites = [0, 1, 2].map(i => this._makeCloud(i, rnd));
    this.clouds = [];
    for (let i = 0; i < wk.clouds; i++) this.clouds.push({ x: rnd() * (W + 300) - 150, y: horizonY * (0.08 + rnd() * 0.5), s: 0.55 + rnd() * 0.8, v: 4 + rnd() * 8, k: i % 3, a: 0.6 + rnd() * 0.4 });
    this.rain = [];
    const nrain = this.weather === 'storm' ? q(110) : this.weather === 'rainy' ? q(60) : 0;
    for (let i = 0; i < nrain; i++) this.rain.push({ x: rnd() * W, y: rnd() * H, l: 8 + rnd() * 10, v: 420 + rnd() * 260 });
    this._fog = this.weather === 'fog';
  }

  /** One swell row baked into a strip (W + one period wide); drawn each frame at a scrolling offset. */
  _swellStrip(r, rnd) {
    const W = this.L.W, h = Math.ceil(6 + r.f * 6), lk = 0.5 + 0.5 * this.light;
    const [c, x] = this._canvas(W + r.sp * 2, h);
    x.strokeStyle = `rgba(${Math.round(225 * lk)},${Math.round(242 * lk)},255,${r.a})`; x.lineWidth = 0.8 + r.f * 1.6; x.lineCap = 'round';
    x.beginPath();
    const y = h * 0.62;
    for (let k = 0; k * r.sp < W + r.sp * 2; k++) {
      const x0 = k * r.sp + Math.sin(k * 1.7 + r.ph) * r.len * 0.3, l = r.len * (0.75 + 0.5 * rnd());
      x.moveTo(x0, y); x.quadraticCurveTo(x0 + l * 0.5, y - 1.2 - r.f * 2.5, x0 + l, y);
    }
    x.stroke();
    c._h = h; return c;
  }

  _makeCloud(i, rnd) {
    const w = 150 + i * 30, h = 56;
    const [c, x] = this._canvas(w, h);
    x.fillStyle = _envCss(this.cloudCol, 0.9);
    for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(w * (0.18 + k * 0.13), h * (0.58 - Math.sin(k * 1.3) * 0.14), w * (0.1 + rnd() * 0.06), h * (0.24 + rnd() * 0.12), 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = _envCss(_envMul(this.cloudCol, 0.86), 0.5); x.fillRect(w * 0.12, h * 0.66, w * 0.76, h * 0.1);
    return c;
  }

  /** Near waterline height at screen x (moves with the water, i.e. with the scroll). */
  waveY(x, t) {
    const amp = this.weather === 'storm' ? 2.1 : this.weather === 'rainy' ? 1.4 : 1;
    const u = x - this.scroll;
    return this.L.waterY + (Math.sin(u * 0.019 + t * 1.5) * 3 + Math.sin(u * 0.043 - t * 1.1) * 1.6) * amp;
  }

  /* ---------- per frame ---------- */
  drawSky(ctx, t, dt) {
    const { W, horizonY } = this.L, d = this.dpr;
    ctx.drawImage(this.sky, 0, 0, this.sky.width / d, this.sky.height / d);
    for (const c of this.clouds) {
      c.x += (c.v + this._scrollV * 0.04) * dt;
      const sp = this._cloudSprites[c.k], w = sp.width / d * c.s, h = sp.height / d * c.s;
      if (c.x > W + 40) c.x = -w - 40;
      ctx.globalAlpha = c.a; ctx.drawImage(sp, c.x, c.y, w, h);
    }
    ctx.globalAlpha = 1;
    void horizonY;
  }

  /** Sea band down to just above the near waterline, a thin strip that follows the waves, swell rows, glitter. */
  drawSea(ctx, t) {
    const { W, horizonY, waterY } = this.L, d = this.dpr, cut = waterY - 11;
    ctx.save();
    // (no clip: clipping the whole band to the wave path was the most expensive thing on phones)
    const sh = Math.round((cut - this.seaTop) * d);
    ctx.drawImage(this.sea, 0, 0, this.sea.width, sh, 0, this.seaTop, this.sea.width / d, sh / d);
    ctx.fillStyle = _envCss(this.seaNear);
    ctx.beginPath(); ctx.moveTo(-10, cut);
    for (let px = -10; px <= W + 12; px += 12) ctx.lineTo(px, this.waveY(px, t));
    ctx.lineTo(W + 12, cut); ctx.closePath(); ctx.fill();
    // swell rows (baked strips, parallax-scrolled)
    for (const r of this.rows) {
      const off = (this.scroll * (0.12 + 0.88 * r.f) + r.ph + t * 6) % r.sp;
      ctx.drawImage(r.strip, Math.round((off - r.sp * 2) * d) / d, Math.round((r.y - r.strip._h * 0.62) * d) / d, r.strip.width / d, r.strip.height / d);
    }
    // sun / moon glitter path on the water
    if (this.sunVis > 0.2) {
      ctx.fillStyle = _envCss(this.tod === 'night' ? '#dfe8ff' : '#fff3d0', 0.7 * this.sunVis);
      for (let i = 0; i < 22; i++) {
        const f = ((i * 0.618) % 1), y = horizonY + 3 + (waterY - horizonY - 14) * f;
        const a = Math.sin(t * 3.1 + i * 2.3); if (a < 0.25) continue;
        const spread = 8 + 60 * f, x = this.sunX + Math.sin(i * 12.9898) * spread;
        ctx.globalAlpha = (a - 0.25) * this.sunVis; ctx.fillRect(x - (3 + 9 * f), y, 6 + 18 * f, 1 + f * 1.5);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** Underwater body, light shafts and drifting motes (they stream past toward the stern). */
  drawUnder(ctx, t, dt) {
    const { W, H, waterY } = this.L, d = this.dpr;
    ctx.drawImage(this.under, 0, this.underTop, this.under.width / d, this.under.height / d);
    if (this.rays.length && this._rayA > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const len = (H - waterY) * 0.75;
      if (!this._rayGrad) { const g = ctx.createLinearGradient(0, waterY, 0, waterY + len); g.addColorStop(0, 'rgba(216,236,255,1)'); g.addColorStop(1, 'rgba(216,236,255,0)'); this._rayGrad = g; }
      ctx.fillStyle = this._rayGrad;
      for (const r of this.rays) {
        const x = ((r.x * W + this.scroll * 0.25) % (W + 200)) - 100, sw = Math.sin(t * r.sp * 6 + r.ph) * 18;
        ctx.globalAlpha = this._rayA * (0.7 + 0.3 * Math.sin(t * 0.6 + r.ph));
        ctx.beginPath(); ctx.moveTo(x - r.w / 2, waterY); ctx.lineTo(x + r.w / 2, waterY); ctx.lineTo(x + r.w * 1.2 + sw + 60, waterY + len); ctx.lineTo(x - r.w * 0.6 + sw + 60, waterY + len); ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(220,240,255,0.5)';
    const v = this._scrollV || 0;
    for (const m of this.motes) {
      m.x += (v * (0.4 + 0.6 * m.p) + 3) * dt; m.y += Math.sin(t + m.x * 0.01) * 0.05;
      if (m.x > W + 4) { m.x = -4; }
      ctx.globalAlpha = 0.2 + 0.35 * m.p; ctx.fillRect(m.x, m.y, m.r, m.r);
    }
    ctx.globalAlpha = 1;
  }

  /** Bright near waterline + its soft underside. */
  drawSurface(ctx, t) {
    const { W } = this.L;
    ctx.save();
    ctx.beginPath();
    for (let px = -8; px <= W + 8; px += 8) { const y = this.waveY(px, t); px === -8 ? ctx.moveTo(px, y) : ctx.lineTo(px, y); }
    ctx.strokeStyle = _envCss(_envMix(this.skyHor, '#ffffff', 0.55), 0.55 + 0.3 * this.light); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = _envCss(this.wTop, 0.4); ctx.lineWidth = 7; ctx.translate(0, 4.5); ctx.stroke();
    ctx.restore();
  }

  /** Rain, fog banks, storm flashes. */
  drawFront(ctx, t, dt) {
    const { W, H, waterY } = this.L;
    if (this.rain.length) {
      ctx.save(); ctx.strokeStyle = 'rgba(200,220,240,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const r of this.rain) {
        r.y += r.v * dt; r.x += (this._scrollV || 0) * dt * 0.5 - r.v * dt * 0.1;
        if (r.y > waterY + 4) { r.y = -10 - Math.random() * 60; r.x = Math.random() * (W + 60) - 30; }
        ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.l * 0.1, r.y - r.l);
      }
      ctx.stroke(); ctx.restore();
    }
    if (this._fog) {
      ctx.save();
      const g = ctx.createLinearGradient(0, this.L.horizonY - 60, 0, waterY + 20);
      g.addColorStop(0, 'rgba(210,220,226,0)'); g.addColorStop(0.5, 'rgba(210,220,226,0.55)'); g.addColorStop(1, 'rgba(210,220,226,0.1)');
      ctx.fillStyle = g; ctx.fillRect(0, this.L.horizonY - 60, W, waterY - this.L.horizonY + 80); ctx.restore();
    }
    if (this.weather === 'storm') {
      this._nextBolt -= dt;
      if (this._nextBolt <= 0) { this._flash = 1; this._nextBolt = 6 + Math.random() * 9; }
    }
    if (this._flash > 0) { ctx.fillStyle = `rgba(230,240,255,${this._flash * 0.26})`; ctx.fillRect(0, 0, W, H); this._flash = Math.max(0, this._flash - dt * 2.5); }
  }
}
