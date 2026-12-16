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
/* V4-A: per-route looks (VOYAGE_ROUTES[].theme). sea* / w* tint the water, sky* the sky (mixed in by skyAmt),
   horizon = baked silhouettes, under = baked floor features, plus per-frame flavour (aurora, smoke, embers, snow, floes). */
const TROLL_THEMES = { // V4-A
  offshore: null,
  atoll: { seaFar: '#4fbfc6', seaNear: '#1f9fb0', wTop: '#5fd8d0', wMid: '#1c8fa4', wDeep: '#0a4466', sky: '#9fe4f0', skyAmt: 0.18, horizon: 'atoll', under: 'coral', front: null, label: '珊瑚环礁' },
  trench: { seaFar: '#41586a', seaNear: '#253f55', wTop: '#3a6a84', wMid: '#1c3a52', wDeep: '#2a0f0c', sky: '#7a5a52', skyAmt: 0.38, horizon: 'volcano', under: 'vents', front: 'ash', label: '火山海沟' },
  aurora: { seaFar: '#3d6b8c', seaNear: '#1b4a6e', wTop: '#4a8fb4', wMid: '#17496e', wDeep: '#041a33', sky: '#16244a', skyAmt: 0.42, horizon: 'ice', under: 'ice', front: 'snow', aurora: true, label: '极光海域' },
};
class TrollEnv {
  constructor() {
    this.theme = 'offshore'; this.T = null; // V4-A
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

  ensure(tod, weather, W, H, dpr, theme = 'offshore') {
    if (weather === 'night') tod = 'night';
    const base = `${tod}|${weather}|${W}|${H}|${dpr}|${typeof Quality !== 'undefined' ? Quality.level : ''}|${theme}`;
    const ak = typeof Atmos !== 'undefined' ? Atmos.bucket() : '', key = base + '|' + ak; // V5-V: shared time-of-day palette
    if (key === this.key) return this.L;
    if (this._base === base && this.L) { // V5-V: palette step → re-bake the light, keep swell rows / motes / clouds going
      this.key = key; this._atmKey = ak; this._skyPrev = this.sky; this._fade = 0;
      // V5-Q: keep the previous sea band, underwater body, swell strips, clouds and surface colours too, so every baked
      // layer cross-fades with the sky (they used to jump on each 10-minute palette step)
      this._prev = { sea: this.sea, seaTop: this.seaTop, under: this.under, underTop: this.underTop, near: this.seaNear, skyHor: this.skyHor, wTop: this.wTop, light: this.light,
        rows: (this.rows || []).map(r => r.strip), clouds: this._cloudSprites };
      this._palette(); this._buildSky(); this._buildSea(); this._buildUnder(); this._bakeRays(this._bakedRays);
      const rnd = _envRng(4243); for (const row of this.rows || []) row.strip = this._swellStrip(row, rnd); this._cloudSprites = [0, 1, 2].map(i => this._makeCloud(i, rnd));
      return this.L;
    }
    this._base = base; this._atmKey = ak; this._prev = null; this._skyPrev = null; // V5-Q
    this.key = key; this.tod = tod; this.weather = weather; this.dpr = dpr;
    this.theme = theme; this.T = TROLL_THEMES[theme] || null; // V4-A
    this.L = TrollEnv.layout(W, H);
    this._palette(); this._buildSky(); this._buildSea(); this._buildUnder(); this._buildDynamic();
    return this.L;
  }

  _palette() {
    const s = this._atmKey && typeof Atmos !== 'undefined' ? Atmos.skyTod() : (FISH_SKY_TOD[this.tod] || FISH_SKY_TOD.noon), w = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny; // V5-V
    const grey = _envMul(w.grey, s.moon || this.tod === 'night' ? 0.28 : Math.max(0.28, Math.min(1, s.light < 0.7 ? 0.28 + (s.light - 0.36) * 2.1 : 1)));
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
    if (s.rim) this.cloudCol = _envMix(_envMix(_envMix('#ffffff', s.rim, s.warm * 0.55), '#3a4a66', Math.max(0, Math.min(1, (0.8 - s.light) / 0.42))), '#5a6470', w.dark); // V5-V
    this.sun = s;
    const T = this.T; // V4-A route palette
    if (T) {
      const dk = this.tod === 'night' ? 0.35 : 1;
      this.skyTop = _envMix(this.skyTop, _envMul(T.sky, dk), T.skyAmt); this.skyMid = _envMix(this.skyMid, _envMul(T.sky, dk), T.skyAmt * 0.8); this.skyHor = _envMix(this.skyHor, _envMul(T.sky, dk), T.skyAmt * 0.6);
      this.seaFar = _envMix(_envMul(T.seaFar, lk), this.skyHor, 0.3); this.seaNear = _envMul(T.seaNear, lk);
      this.wTop = _envMul(T.wTop, 0.35 + 0.65 * this.light); this.wMid = _envMul(T.wMid, 0.4 + 0.6 * this.light); this.wDeep = _envMul(T.wDeep, 0.5 + 0.5 * this.light);
      if (T.front === 'ash') this.cloudCol = _envMix(this.cloudCol, '#6a5a56', 0.45);
    }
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
    if (this.T) this._buildHorizon(x); // V4-A
  }
  /* ---------- V4-A route scenery (baked) ---------- */
  _buildHorizon(x) {
    const { W, horizonY: hy } = this.L, T = this.T, lk = 0.35 + 0.65 * this.light, rnd = _envRng(5150 + T.horizon.length);
    const C = (h, a = 1) => _envCss(_envMix(_envMul(h, lk), this.skyHor, 0.35), a);
    this._crater = null;
    if (T.horizon === 'atoll') {
      // low sandy islets with palms along the horizon
      for (let i = 0; i < 3; i++) {
        const cx = W * (0.2 + i * 0.3 + rnd() * 0.08), w = 50 + rnd() * 60;
        x.fillStyle = C('#e6d6a0'); x.beginPath(); x.ellipse(cx, hy + 1, w, 4.5, 0, Math.PI, 0); x.fill();
        x.fillStyle = C('#3f7a4a'); x.beginPath(); x.ellipse(cx - w * 0.1, hy - 1, w * 0.55, 5, 0, Math.PI, 0); x.fill();
        for (let p = 0, n = 2 + Math.floor(rnd() * 3); p < n; p++) {
          const px = cx - w * 0.5 + rnd() * w, ph = 12 + rnd() * 12, lean = (rnd() - 0.5) * 8;
          x.strokeStyle = C('#5a4a36'); x.lineWidth = 1.6; x.beginPath(); x.moveTo(px, hy - 2); x.quadraticCurveTo(px + lean * 0.4, hy - ph * 0.6, px + lean, hy - ph); x.stroke();
          x.fillStyle = C('#2f6a3a');
          for (let f = 0; f < 5; f++) { const a = -Math.PI / 2 + (f - 2) * 0.62; x.beginPath(); x.ellipse(px + lean + Math.cos(a) * 6, hy - ph + Math.sin(a) * 3 + 2, 7, 1.8, a, 0, Math.PI * 2); x.fill(); }
        }
      }
    } else if (T.horizon === 'volcano') {
      const cx = W * 0.72, bw = Math.min(260, W * 0.36), h = Math.min(70, hy * 0.5);
      x.fillStyle = C('#3a2c2a'); x.beginPath(); x.moveTo(cx - bw, hy + 1); x.quadraticCurveTo(cx - bw * 0.3, hy - h * 0.6, cx - bw * 0.1, hy - h); x.lineTo(cx + bw * 0.08, hy - h); x.quadraticCurveTo(cx + bw * 0.3, hy - h * 0.6, cx + bw, hy + 1); x.closePath(); x.fill();
      const g = x.createRadialGradient(cx, hy - h, 2, cx, hy - h, bw * 0.4); g.addColorStop(0, 'rgba(255,120,50,0.75)'); g.addColorStop(1, 'rgba(255,120,50,0)');
      x.fillStyle = g; x.fillRect(cx - bw * 0.4, hy - h - bw * 0.4, bw * 0.8, bw * 0.6);
      x.strokeStyle = 'rgba(255,130,60,0.65)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(cx - 4, hy - h + 2); x.quadraticCurveTo(cx - bw * 0.15, hy - h * 0.5, cx - bw * 0.25, hy - 4); x.moveTo(cx + 6, hy - h + 2); x.quadraticCurveTo(cx + bw * 0.12, hy - h * 0.4, cx + bw * 0.2, hy - 6); x.stroke();
      this._crater = { x: cx, y: hy - h };
      x.fillStyle = C('#4a3a36'); x.beginPath(); x.ellipse(W * 0.18, hy + 1, 80, 14, 0, Math.PI, 0); x.fill();
    } else if (T.horizon === 'ice') {
      for (let i = 0; i < 5; i++) {
        const cx = W * (0.06 + i * 0.22 + rnd() * 0.06), w = 26 + rnd() * 50, h = 10 + rnd() * 26;
        x.fillStyle = C('#e8f4fb'); x.beginPath(); x.moveTo(cx - w, hy + 1);
        const n = 4 + Math.floor(rnd() * 3);
        for (let k = 1; k <= n; k++) x.lineTo(cx - w + (2 * w) * k / (n + 1), hy - h * (0.4 + rnd() * 0.6));
        x.lineTo(cx + w, hy + 1); x.closePath(); x.fill();
        x.fillStyle = C('#9cc4dc', 0.8); x.beginPath(); x.moveTo(cx, hy + 1); x.lineTo(cx + w * 0.3, hy - h * 0.6); x.lineTo(cx + w, hy + 1); x.closePath(); x.fill();
      }
    }
  }
  _buildFloor(x, top) {
    const { W, H } = this.L, T = this.T, rnd = _envRng(7070), lk = 0.3 + 0.7 * this.light, fy = H - top;
    this._vents = null;
    if (T.under === 'coral') {
      x.fillStyle = _envCss(_envMul('#c8b88a', lk * 0.8)); x.beginPath(); x.moveTo(0, fy);
      for (let px = 0; px <= W; px += 20) x.lineTo(px, fy - 18 - Math.sin(px * 0.013) * 8 - rnd() * 4);
      x.lineTo(W, fy); x.closePath(); x.fill();
      const cols = ['#ff8aa0', '#ffb86b', '#b48aff', '#5fd0a0', '#ff7a5a', '#ffd45a'];
      for (let i = 0; i < Math.round(W / 34); i++) {
        const cx = rnd() * W, cy = fy - 20 - rnd() * 10, s = 8 + rnd() * 16, c = _envCss(_envMix(_envMul(cols[i % cols.length], lk), this.wDeep, 0.35));
        x.fillStyle = c; x.strokeStyle = c; x.lineCap = 'round';
        if (i % 3 === 0) { x.lineWidth = 3; x.beginPath(); for (let b = 0; b < 4; b++) { const a = -Math.PI / 2 + (b - 1.5) * 0.45; x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a) * s * 0.6, cy + Math.sin(a) * s * 0.5, cx + Math.cos(a) * s, cy + Math.sin(a) * s); } x.stroke(); }
        else if (i % 3 === 1) { x.beginPath(); x.ellipse(cx, cy, s * 0.8, s * 0.5, 0, Math.PI, 0); x.fill(); }
        else { for (let b = 0; b < 3; b++) { x.beginPath(); x.ellipse(cx + (b - 1) * s * 0.4, cy - s * 0.3 - (b % 2) * 4, s * 0.22, s * 0.55, (b - 1) * 0.3, 0, Math.PI * 2); x.fill(); } }
      }
    } else if (T.under === 'vents') {
      x.fillStyle = _envCss(_envMul('#2a1e1c', 0.7 + 0.3 * lk)); x.beginPath(); x.moveTo(0, fy);
      for (let px = 0; px <= W; px += 24) x.lineTo(px, fy - 14 - Math.abs(Math.sin(px * 0.009)) * 22 - rnd() * 6);
      x.lineTo(W, fy); x.closePath(); x.fill();
      this._vents = [];
      const nv = Math.max(2, Math.round(W / 300));
      for (let i = 0; i < nv; i++) {
        const vx = W * (0.15 + i / nv * 0.8) + rnd() * 30, vh = 26 + rnd() * 30, vy = fy - 18;
        x.fillStyle = _envCss('#3a2a26'); x.beginPath(); x.moveTo(vx - 10, vy); x.lineTo(vx - 4, vy - vh); x.lineTo(vx + 4, vy - vh); x.lineTo(vx + 10, vy); x.closePath(); x.fill();
        const g = x.createRadialGradient(vx, vy - vh, 1, vx, vy - vh, 36); g.addColorStop(0, 'rgba(255,120,50,0.55)'); g.addColorStop(1, 'rgba(255,120,50,0)');
        x.fillStyle = g; x.fillRect(vx - 36, vy - vh - 36, 72, 72);
        this._vents.push({ x: vx, y: top + vy - vh });
      }
      const gl = x.createLinearGradient(0, fy - 80, 0, fy); gl.addColorStop(0, 'rgba(255,90,40,0)'); gl.addColorStop(1, 'rgba(255,90,40,0.16)');
      x.fillStyle = gl; x.fillRect(0, fy - 80, W, 80);
    } else if (T.under === 'ice') {
      // an ice shelf hanging under the surface at the far right, pale light through it
      const sx = W * 0.62;
      x.fillStyle = _envCss(_envMul('#cfe6f2', 0.5 + 0.5 * lk), 0.55); x.beginPath(); x.moveTo(sx, 8);
      for (let px = sx; px <= W + 10; px += 18) x.lineTo(px, 8 + 14 + Math.sin(px * 0.05) * 6 + rnd() * 10 + (px - sx) * 0.08);
      x.lineTo(W + 10, 0); x.lineTo(sx, 0); x.closePath(); x.fill();
      x.fillStyle = _envCss(_envMul('#20384e', 0.6 + 0.4 * lk)); x.beginPath(); x.moveTo(0, fy);
      for (let px = 0; px <= W; px += 30) x.lineTo(px, fy - 10 - rnd() * 8);
      x.lineTo(W, fy); x.closePath(); x.fill();
    }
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
    if (this.T) this._buildFloor(x, top); // V4-A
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
    if (this.rays.length && typeof Quality !== 'undefined' && Quality.level !== '高') { this._bakedRays = this.rays; this._bakeRays(this.rays); this.rays = []; }
    else this._bakedRays = null;
    this._dynRest(rnd, q);
  }
  /** Below 高 the light shafts live in the underwater layer (V5-V: split out so a palette step can re-bake them). */
  _bakeRays(rays) {
    if (!rays || !rays.length) return;
    const { W, H, waterY } = this.L;
    {
      const x = this.under.getContext('2d'), top = this.underTop, len = (H - waterY) * 0.75;
      x.save(); x.globalCompositeOperation = 'lighter';
      const g = x.createLinearGradient(0, waterY - top, 0, waterY - top + len); g.addColorStop(0, 'rgba(216,236,255,1)'); g.addColorStop(1, 'rgba(216,236,255,0)');
      x.fillStyle = g;
      for (const r of rays) {
        const rx = r.x * W, y0 = waterY - top;
        x.globalAlpha = this._rayA * 0.85;
        x.beginPath(); x.moveTo(rx - r.w / 2, y0); x.lineTo(rx + r.w / 2, y0); x.lineTo(rx + r.w * 1.2 + 60, y0 + len); x.lineTo(rx - r.w * 0.6 + 60, y0 + len); x.fill();
      }
      x.restore();
    }
  }
  _dynRest(rnd, q) {
    const { W, H, waterY, horizonY } = this.L, wk = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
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
    // V4-A flavour particles
    this.flakes = []; this.floes = []; this.puffs = []; this._ventBub = [];
    const T = this.T;
    if (T && T.front === 'snow') for (let i = 0, n = q(70); i < n; i++) this.flakes.push({ x: rnd() * W, y: rnd() * H, r: 0.8 + rnd() * 1.8, v: 18 + rnd() * 30, ph: rnd() * 6.28 });
    if (T && T.front === 'ash') for (let i = 0, n = q(40); i < n; i++) this.flakes.push({ x: rnd() * W, y: rnd() * H, r: 0.8 + rnd() * 1.4, v: 10 + rnd() * 16, ph: rnd() * 6.28, ember: rnd() < 0.25 });
    if (T && T.under === 'ice') for (let i = 0; i < 4; i++) this.floes.push({ x: rnd() * (W + 200), w: 24 + rnd() * 40, ph: rnd() * 6.28 });
    if (T && T.horizon === 'volcano') for (let i = 0; i < 7; i++) this.puffs.push({ u: i / 7, s: 0.6 + rnd() * 0.6 });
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
  /** V5-Q: a palette step is still cross-fading (this._fade runs 0 → 1 in drawSky). */
  _fading() { return !!(this._prev && this._skyPrev && this._fade < 1); }
  drawSky(ctx, t, dt) {
    const { W, horizonY } = this.L, d = this.dpr;
    if (this._skyPrev && this._fade < 1) { // V5-V: cross-fade a palette step
      this._fade = Math.min(1, this._fade + dt / 1.5); ctx.drawImage(this._skyPrev, 0, 0, this._skyPrev.width / d, this._skyPrev.height / d); ctx.globalAlpha = this._fade;
    } else { this._skyPrev = null; this._prev = null; } // V5-Q: the other layers' fade ends with the sky's
    ctx.drawImage(this.sky, 0, 0, this.sky.width / d, this.sky.height / d); ctx.globalAlpha = 1;
    const pc = this._fading() ? this._prev.clouds : null, f = this._fade;
    for (const c of this.clouds) {
      c.x += (c.v + this._scrollV * 0.04) * dt;
      const sp = this._cloudSprites[c.k], w = sp.width / d * c.s, h = sp.height / d * c.s;
      if (c.x > W + 40) c.x = -w - 40;
      if (pc && pc[c.k]) { ctx.globalAlpha = c.a * (1 - f); ctx.drawImage(pc[c.k], c.x, c.y, w, h); ctx.globalAlpha = c.a * f; } // V5-Q
      else ctx.globalAlpha = c.a;
      ctx.drawImage(sp, c.x, c.y, w, h);
    }
    ctx.globalAlpha = 1;
    void horizonY;
    if (this.T) this._drawThemeSky(ctx, t, dt); // V4-A
  }
  _drawThemeSky(ctx, t) {
    const { W, horizonY } = this.L, T = this.T;
    if (T.aurora) {
      // green / blue / violet curtains, strongest at dusk and night (a faint shimmer by day)
      const a = this.tod === 'night' ? 0.55 : this.tod === 'evening' ? 0.38 : 0.12;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      const bands = [['95,224,176', 0.16, 1], ['111,178,255', 0.28, 0.7], ['180,138,255', 0.4, 0.55]];
      for (const [rgb, yf, w] of bands) {
        const y0 = horizonY * yf;
        for (let L = 0; L < 2; L++) {
          ctx.strokeStyle = `rgba(${rgb},${(a * w * (L ? 0.5 : 0.25)).toFixed(3)})`; ctx.lineWidth = L ? 6 : 26;
          ctx.beginPath();
          for (let x = -20; x <= W + 20; x += 24) { const y = y0 + Math.sin(x * 0.006 + t * 0.35 + yf * 9) * 18 + Math.sin(x * 0.017 - t * 0.6) * 7; if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    if (T.horizon === 'volcano' && this._crater) {
      // a smoke plume drifting off the crater, a glow that breathes
      const c = this._crater, gl = 0.5 + 0.5 * Math.sin(t * 0.9);
      ctx.save();
      ctx.fillStyle = `rgba(255,110,50,${(0.12 + 0.1 * gl).toFixed(3)})`; ctx.beginPath(); ctx.arc(c.x, c.y, 16 + gl * 6, 0, Math.PI * 2); ctx.fill();
      for (const p of this.puffs) {
        const u = (p.u + t * 0.03) % 1, x = c.x - u * 160 * p.s, y = c.y - 8 - u * horizonY * 0.55, r = 8 + u * 34 * p.s;
        ctx.globalAlpha = (1 - u) * 0.45; ctx.fillStyle = 'rgb(110,98,96)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Sea band down to just above the near waterline, a thin strip that follows the waves, swell rows, glitter. */
  drawSea(ctx, t) {
    const { W, horizonY, waterY } = this.L, d = this.dpr, cut = waterY - 11;
    ctx.save();
    // (no clip: clipping the whole band to the wave path was the most expensive thing on phones)
    const sh = Math.round((cut - this.seaTop) * d), P = this._fading() ? this._prev : null, f = this._fade;
    if (P && P.sea) { const ph = Math.min(P.sea.height, Math.round((cut - P.seaTop) * d)); ctx.drawImage(P.sea, 0, 0, P.sea.width, ph, 0, P.seaTop, P.sea.width / d, ph / d); ctx.globalAlpha = f; } // V5-Q
    ctx.drawImage(this.sea, 0, 0, this.sea.width, sh, 0, this.seaTop, this.sea.width / d, sh / d);
    ctx.globalAlpha = 1;
    ctx.fillStyle = _envCss(P && P.near ? _envMix(P.near, this.seaNear, f) : this.seaNear);
    ctx.beginPath(); ctx.moveTo(-10, cut);
    for (let px = -10; px <= W + 12; px += 12) ctx.lineTo(px, this.waveY(px, t));
    ctx.lineTo(W + 12, cut); ctx.closePath(); ctx.fill();
    // swell rows (baked strips, parallax-scrolled)
    this.rows.forEach((r, i) => {
      const off = (this.scroll * (0.12 + 0.88 * r.f) + r.ph + t * 6) % r.sp, x = Math.round((off - r.sp * 2) * d) / d, y = Math.round((r.y - r.strip._h * 0.62) * d) / d;
      const ps = P && P.rows[i]; // V5-Q: old strip out, new strip in
      if (ps) { ctx.globalAlpha = 1 - f; ctx.drawImage(ps, x, y, ps.width / d, ps.height / d); ctx.globalAlpha = f; }
      ctx.drawImage(r.strip, x, y, r.strip.width / d, r.strip.height / d);
      ctx.globalAlpha = 1;
    });
    // sun / moon glitter path on the water
    if (this.sunVis > 0.2) {
      ctx.fillStyle = _envCss(this.tod === 'night' || this.sun.moon ? '#dfe8ff' : this.sun.rim ? _envMix('#fff3d0', this.sun.rim, this.sun.warm || 0) : '#fff3d0', 0.7 * this.sunVis); // V5-V: golden glitter at sunset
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
    const { W, H, waterY } = this.L, d = this.dpr, P = this._fading() ? this._prev : null;
    if (P && P.under) { ctx.drawImage(P.under, 0, P.underTop, P.under.width / d, P.under.height / d); ctx.globalAlpha = this._fade; } // V5-Q
    ctx.drawImage(this.under, 0, this.underTop, this.under.width / d, this.under.height / d);
    ctx.globalAlpha = 1;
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
    if (this._vents && this._vents.length) { // V4-A: columns of bubbles off the hydrothermal vents
      if (this._ventBub.length < 60 && Math.random() < dt * 14) { const v = this._vents[Math.floor(Math.random() * this._vents.length)]; this._ventBub.push({ x: v.x + (Math.random() - 0.5) * 6, y: v.y, r: 1 + Math.random() * 2.2, vy: 30 + Math.random() * 30, life: 1 }); }
      ctx.fillStyle = 'rgba(255,200,160,0.5)';
      ctx.globalAlpha = 0.6; ctx.beginPath(); // V4-I: the full-alpha ones in one path, only the fading ones one by one
      for (const b of this._ventBub) { b.y -= b.vy * dt; b.x += Math.sin(t * 3 + b.y * 0.05) * 0.3; if (b.y < waterY + 30) b.life -= dt * 2; if (b.life >= 1) { ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); } }
      ctx.fill();
      for (const b of this._ventBub) if (b.life < 1) { ctx.globalAlpha = Math.max(0, b.life) * 0.6; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
      this._ventBub = this._ventBub.filter(b => b.life > 0);
      ctx.globalAlpha = 1;
    }
  }

  /** Bright near waterline + its soft underside. */
  drawSurface(ctx, t) {
    const { W } = this.L, P = this._fading() ? this._prev : null, f = this._fade; // V5-Q: blend the waterline colours too
    const hor = P && P.skyHor ? _envMix(P.skyHor, this.skyHor, f) : this.skyHor, wTop = P && P.wTop ? _envMix(P.wTop, this.wTop, f) : this.wTop, lt = P ? P.light + (this.light - P.light) * f : this.light;
    ctx.save();
    ctx.beginPath();
    for (let px = -8; px <= W + 8; px += 8) { const y = this.waveY(px, t); px === -8 ? ctx.moveTo(px, y) : ctx.lineTo(px, y); }
    ctx.strokeStyle = _envCss(_envMix(hor, '#ffffff', 0.55), 0.55 + 0.3 * lt); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = _envCss(wTop, 0.4); ctx.lineWidth = 7; ctx.translate(0, 4.5); ctx.stroke();
    ctx.restore();
    if (this.floes && this.floes.length) { // V4-A: ice floes drifting past toward the stern
      const lk = 0.45 + 0.55 * this.light;
      ctx.save();
      for (const f of this.floes) {
        const x = ((f.x + this.scroll * 0.9) % (W + 240)) - 120, y = this.waveY(x, t);
        ctx.fillStyle = _envCss(_envMul('#f2f9fd', lk)); ctx.beginPath(); ctx.moveTo(x - f.w / 2, y + 1); ctx.lineTo(x - f.w * 0.4, y - 4); ctx.lineTo(x + f.w * 0.3, y - 5); ctx.lineTo(x + f.w / 2, y + 1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = _envCss(_envMul('#9cc4dc', lk), 0.6); ctx.fillRect(x - f.w * 0.45, y + 1, f.w * 0.9, 3);
      }
      ctx.restore();
    }
  }

  /** Rain, fog banks, storm flashes. */
  drawFront(ctx, t, dt) {
    const { W, H, waterY } = this.L;
    // V5-Q: season particles out at sea, kept light: only snow (winter) or the summer heat shimmer — no petals / leaves
    // far from shore (V5-V's rule for the open ocean). Routes with their own snow / ash front skip it. Winter rain
    // falls as snow here too. They drift toward the stern with the boat.
    let snowDay = false;
    if (typeof SeasonFX !== 'undefined' && typeof Atmos !== 'undefined' && !(this.flakes && this.flakes.length) && !(this.T && this.T.front)) {
      const kinds = Atmos.seasonKinds('fishing').filter(k => k === 'snow' || k === 'shimmer'), kind = kinds[0] || null;
      snowDay = kind === 'snow' && (this.weather === 'rainy' || this.weather === 'storm');
      if (kind || this._sfx) {
        const fx = this._sfx || (this._sfx = new SeasonFX(70));
        const box = kind === 'shimmer' ? { x: 0, y: waterY * 0.62, w: W, h: waterY * 0.38 } : { x: 0, y: 0, w: W, h: waterY + 4 };
        fx.update(dt, kind, box, { wind: Atmos.wind(t, this.weather) + (this._scrollV || 0) * 0.012, heavy: snowDay, k: snowDay ? 0.9 : 0.6 });
        fx.draw(ctx, 0.9);
      }
    }
    if (this.rain.length && !snowDay) {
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
    if (this.flakes && this.flakes.length) { // V4-A: snow (极光海域) / ash and embers (火山海沟)
      const ash = this.T && this.T.front === 'ash';
      ctx.save();
      // V4-I: one path per colour × above / below the water (was one fill per flake: ~70 fills a frame)
      const P = this._flakeP || (this._flakeP = [[], [], [], []]); for (const q of P) q.length = 0;
      for (const f of this.flakes) {
        f.y += (f.ember ? -f.v * 0.8 : f.v) * dt; f.x += (Math.sin(t * 0.8 + f.ph) * 10 + (this._scrollV || 0) * 0.3) * dt;
        if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
        if (f.y < -6) { f.y = H; f.x = Math.random() * W; }
        if (f.x > W + 6) f.x = -6;
        P[(f.ember ? 2 : 0) + (f.y > waterY ? 1 : 0)].push(f);
      }
      for (let i = 0; i < 4; i++) {
        if (!P[i].length) continue;
        ctx.fillStyle = i >= 2 ? 'rgba(255,150,70,0.85)' : ash ? 'rgba(150,140,136,0.6)' : 'rgba(250,252,255,0.85)';
        ctx.globalAlpha = i % 2 ? 0.25 : 1;
        ctx.beginPath(); for (const f of P[i]) { ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); } ctx.fill();
      }
      ctx.restore();
    }
  }
}
