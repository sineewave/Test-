'use strict';
// AquaWorld — 钓鱼场景环境（分屏：水上天空 / 水下剖面），7 个水域各自的视觉
/* ============================================
   FISHING ENVIRONMENT
   Split view: sky + distant shore above the waterline, an underwater
   cross-section below. Static parts are pre-rendered into offscreen
   canvases whenever zone / time of day / weather / size changes; only
   cheap animated details (clouds, waves, rays, plants, motes, rain) are
   drawn every frame.
   ============================================ */

// ── small colour helpers (hex / rgb arrays) ──
function _envRgb(h) {
  if (Array.isArray(h)) return h;
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function _envMix(a, b, t) { a = _envRgb(a); b = _envRgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function _envMul(a, k) { a = _envRgb(a); return [a[0] * k, a[1] * k, a[2] * k]; }
function _envCss(a, alpha = 1) { a = _envRgb(a); const r = Math.round(Math.max(0, Math.min(255, a[0]))), g = Math.round(Math.max(0, Math.min(255, a[1]))), b = Math.round(Math.max(0, Math.min(255, a[2]))); return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`; }
function _envRng(seed) { // mulberry32: deterministic scenery per zone
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ── sky by time of day ──
const FISH_SKY_TOD = {
  morning: { top: '#7fb0d6', mid: '#bcd7e4', hor: '#ffd9ad', sun: '#fff0c8', sunX: 0.8, sunY: 0.66, sunR: 20, light: 0.92 },
  noon:    { top: '#4e9bd2', mid: '#8fc5e2', hor: '#d9eff0', sun: '#fffbe6', sunX: 0.72, sunY: 0.24, sunR: 18, light: 1.0 },
  evening: { top: '#30406f', mid: '#9c6c8c', hor: '#ffa56e', sun: '#ffd08c', sunX: 0.82, sunY: 0.86, sunR: 26, light: 0.72 },
  night:   { top: '#050b1e', mid: '#0d1b38', hor: '#233a5c', sun: '#e8f0ff', sunX: 0.8, sunY: 0.3, sunR: 12, light: 0.38, moon: true },
};
// weather grading of the sky: [target colour, amount, light multiplier, cloud count, cloud tint]
const FISH_SKY_WEATHER = {
  sunny:  { grey: '#a7b6c2', amt: 0.0,  light: 1.0,  clouds: 3, dark: 0 },
  cloudy: { grey: '#9aa9b6', amt: 0.38, light: 0.9,  clouds: 6, dark: 0.12 },
  rainy:  { grey: '#6e7d8b', amt: 0.58, light: 0.78, clouds: 7, dark: 0.3 },
  storm:  { grey: '#36404d', amt: 0.72, light: 0.6,  clouds: 8, dark: 0.55 },
  night:  { grey: '#0d1b38', amt: 0.0,  light: 1.0,  clouds: 2, dark: 0.2 },
  fog:    { grey: '#c3ccd1', amt: 0.6,  light: 0.85, clouds: 2, dark: 0 },
};

// ── per-zone underwater palette (ART_DIRECTION §5) ──
const FISH_ZONE_ENV = {
  river:    { water: ['#6fae8e', '#2f6e57', '#10342a'], floor: ['#5a5236', '#2e2a1c'], plant: ['#3f8a5f', '#86c07a'], ray: '#d8f2b0', mote: '#d8efc0', seed: 11, boat: false },
  coastal:  { water: ['#6cc4d2', '#2a7f9c', '#0e3a56'], floor: ['#e8d8b5', '#c9b38a'], plant: ['#3f8a5f', '#86c07a'], ray: '#ffe9b8', mote: '#e6f6f7', seed: 22, boat: false },
  mangrove: { water: ['#7c9e6e', '#3a6450', '#132d24'], floor: ['#5a4a32', '#2c2418'], plant: ['#4f7f4a', '#9ab870'], ray: '#e6eab0', mote: '#d6e0b0', seed: 33, boat: false },
  ocean:    { water: ['#4b8fc4', '#164b7e', '#061a36'], floor: ['#2c3a4c', '#141c28'], plant: ['#2f6a5a', '#5f9a7a'], ray: '#d8ecff', mote: '#cfe6ff', seed: 44, boat: true },
  tropical: { water: ['#5fd2c6', '#1d8a92', '#0a3c4c'], floor: ['#f0dfbc', '#d2bb90'], plant: ['#2f8a6a', '#7fcf8a'], ray: '#fff0c0', mote: '#e8fbf6', seed: 55, boat: false },
  polar:    { water: ['#9fd2e4', '#4a88b0', '#143c5c'], floor: ['#7d8f9e', '#3e4d5c'], plant: ['#4f7f8a', '#8fb8c0'], ray: '#f0faff', mote: '#ffffff', seed: 66, boat: true },
  deep:     { water: ['#1c3c5a', '#0a1e34', '#020812'], floor: ['#141a26', '#07090f'], plant: ['#1d3a4a', '#2e5a6a'], ray: '#7fd8ff', mote: '#5ff0e0', seed: 77, boat: true },
};

class FishingEnv {
  constructor() {
    this.key = ''; this.sky = null; this.under = null;
    this.L = null; this.zone = 'river'; this.tod = 'noon'; this.weather = 'sunny';
    this.plants = []; this.rays = []; this.motes = []; this.clouds = []; this.schools = []; this.rain = []; this.floes = [];
    this._cloudSprites = []; this._glow = null; this._fogSprite = null; this._flash = 0; this._nextBolt = 6;
  }

  /** Split-view layout for a logical size. */
  static layout(W, H) {
    const portrait = H > W * 1.05;
    const waterY = Math.round(H * (portrait ? 0.34 : 0.32));
    const floorY = Math.round(H - Math.max(34, H * 0.085));
    return { W, H, portrait, waterY, floorY, uw: H - waterY };
  }

  /** Rebuild cached layers when anything they depend on changed. Cheap otherwise. */
  ensure(zoneId, tod, weather, W, H, dpr) {
    if (zoneId === 'deep') tod = 'night';
    if (weather === 'night') tod = 'night';
    // V5-V: the sky follows the shared time-of-day palette (js/render/atmos.js). Its bucket only moves during
    // dawn / golden hour / dusk; a bucket step re-bakes sky + water colours without re-seeding anything.
    const ak = typeof Atmos !== 'undefined' && zoneId !== 'deep' ? Atmos.bucket() : '';
    const base = `${zoneId}|${tod}|${weather}|${W}|${H}|${dpr}|${typeof getCurrentSeason === 'function' ? getCurrentSeason() : ''}`, key = base + '|' + ak;
    if (key === this.key) return this.L;
    if (this._base === base && this.L) { this._atmKey = ak; this._relight(); this.key = key; return this.L; }
    this._base = base; this._atmKey = ak;
    this.key = key; this.zone = FISH_ZONE_ENV[zoneId] ? zoneId : 'river'; this.tod = tod; this.weather = weather;
    this.L = FishingEnv.layout(W, H); this.dpr = dpr;
    this._palette();
    this._buildSky();
    this._buildUnder();
    this._buildDynamic();
    return this.L;
  }

  /** V5-V: re-bake only what depends on the light (palette bucket step); clouds, plants and fish keep going. */
  _relight() {
    this._skyPrev = this.sky; this._underPrev = this.under; this._underPrevTop = this.underTop; this._fade = 0; // cross-fade the old light out
    this._palette(); this._buildSky(); this._buildUnder();
    for (const p of this.plants) p.css = null;
    for (const c of this.crabs || []) c.rgb = null;
    if (this.farBig) this.farBig.col = null;
    this._rayGrad = null; this._rayA = (this.tod === 'night' ? 0.05 : 0.16) * ((FISH_SKY_WEATHER[this.weather] || {}).light || 1) * (this._sky && this._sky.light < 0.6 ? 0.6 : 1);
    const rnd = _envRng(FISH_ZONE_ENV[this.zone].seed + 9); this._cloudSprites = [0, 1, 2].map(i => this._makeCloud(i, rnd));
  }
  _palette() {
    const ak = this._atmKey && this.zone !== 'deep' && typeof Atmos !== 'undefined'; // V5-V
    const s = this._sky = ak ? Atmos.skyTod() : (FISH_SKY_TOD[this.tod] || FISH_SKY_TOD.noon), w = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
    const nightK = s.moon || this.tod === 'night' ? 0.28 : s.light < 0.7 ? 0.28 + (s.light - 0.36) * 2.1 : 1; // V5-V: greys darken smoothly toward night
    const grey = _envMul(w.grey, Math.max(0.28, Math.min(1, nightK)));
    this.skyTop = _envMix(s.top, grey, w.amt); this.skyMid = _envMix(s.mid, grey, w.amt); this.skyHor = _envMix(s.hor, grey, w.amt * 0.9);
    this.light = s.light * w.light;
    if (this.zone === 'deep') this.light = 0.3;
    const z = FISH_ZONE_ENV[this.zone];
    const lk = 0.35 + 0.65 * this.light;
    this.wTop = _envMix(_envMul(z.water[0], lk), this.skyHor, 0.12);
    this.wMid = _envMul(z.water[1], 0.4 + 0.6 * this.light);
    this.wDeep = _envMul(z.water[2], 0.55 + 0.45 * this.light);
    this.floorA = _envMul(z.floor[0], 0.35 + 0.55 * this.light); this.floorB = _envMul(z.floor[1], 0.35 + 0.55 * this.light);
    this.plantA = _envMul(z.plant[0], 0.45 + 0.55 * this.light); this.plantB = _envMul(z.plant[1], 0.45 + 0.55 * this.light);
    this.cloudCol = _envMix(this.tod === 'night' ? '#3a4a66' : this.tod === 'evening' ? '#ffd2b8' : '#ffffff', '#5a6470', w.dark);
    if (ak) this.cloudCol = _envMix(_envMix(_envMix('#ffffff', s.rim, s.warm * 0.55), '#3a4a66', Math.max(0, Math.min(1, (0.8 - s.light) / 0.42))), '#5a6470', w.dark); // V5-V: sunlit / dusky clouds
  }

  _canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * this.dpr)); c.height = Math.max(1, Math.round(h * this.dpr));
    const x = c.getContext('2d'); x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    return [c, x];
  }

  // ───────────────────────── sky + far shore ─────────────────────────
  _buildSky() {
    const { W, waterY } = this.L, h = waterY + 6;
    const [c, x] = this._canvas(W, h); this.sky = c;
    const g = x.createLinearGradient(0, 0, 0, waterY);
    g.addColorStop(0, _envCss(this.skyTop)); g.addColorStop(0.6, _envCss(this.skyMid)); g.addColorStop(1, _envCss(this.skyHor));
    x.fillStyle = g; x.fillRect(0, 0, W, h);
    const s = this._sky || FISH_SKY_TOD[this.tod], rnd = _envRng(FISH_ZONE_ENV[this.zone].seed); // V5-V
    const wk = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
    // stars
    if (s.moon && this.weather !== 'storm' && this.weather !== 'rainy' && this.weather !== 'fog') {
      for (let i = 0; i < 70; i++) {
        const sx = rnd() * W, sy = rnd() * waterY * 0.85, r = 0.4 + rnd() * 1.1;
        x.globalAlpha = 0.3 + rnd() * 0.6 * (1 - sy / waterY); x.fillStyle = '#fffbe8';
        x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
      }
      x.globalAlpha = 1;
    }
    // sun / moon with soft halo (dimmed by weather)
    const vis = 1 - wk.amt * 0.85;
    if (vis > 0.1) {
      const sx = W * s.sunX, sy = waterY * s.sunY, R = s.sunR * Math.max(0.8, Math.min(1.3, W / 900));
      const halo = x.createRadialGradient(sx, sy, R * 0.6, sx, sy, R * (s.moon ? 4 : 6));
      halo.addColorStop(0, _envCss(s.sun, (s.moon ? 0.18 : 0.45) * vis)); halo.addColorStop(1, _envCss(s.sun, 0));
      x.fillStyle = halo; x.fillRect(sx - R * 6, sy - R * 6, R * 12, R * 12);
      x.globalAlpha = vis; x.fillStyle = _envCss(s.sun);
      x.beginPath(); x.arc(sx, sy, R, 0, Math.PI * 2); x.fill();
      if (s.moon) { x.fillStyle = _envCss(this.skyMid); x.beginPath(); x.arc(sx + R * 0.45, sy - R * 0.25, R * 0.85, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 1;
    }
    this._drawShore(x, W, waterY, rnd);
    // horizon haze
    const hz = x.createLinearGradient(0, waterY - 30, 0, waterY + 4);
    hz.addColorStop(0, _envCss(this.skyHor, 0)); hz.addColorStop(1, _envCss(this.skyHor, this.weather === 'fog' ? 0.75 : 0.35));
    x.fillStyle = hz; x.fillRect(0, waterY - 30, W, 36);
  }

  /** Distant shore / horizon silhouettes per zone, tinted toward the horizon colour (aerial perspective). */
  _drawShore(x, W, Y, rnd) {
    // V5-V: seasons reach the far shore — autumn turns the greens to rust and gold, winter lays snow on it
    const season = typeof getCurrentSeason === 'function' ? getCurrentSeason() : 'spring';
    const sAdj = c => { const v = _envRgb(c), green = v[1] > v[0] && v[1] > v[2] * 0.9; return season === 'winter' ? _envMix(v, '#eef3f6', green ? 0.62 : 0.3) : season === 'autumn' && green ? _envMix(v, ['#c06a2c', '#d8a040', '#a8482a'][Math.floor(v[2]) % 3], 0.5) : v; };
    const far = k => _envCss(_envMix(season === 'winter' ? _envMix(this.skyHor, '#ffffff', 0.25) : this.skyHor, this.tod === 'night' ? '#02060e' : '#1d3a3a', k));
    const tint = (col, k) => _envCss(_envMix(_envMul(sAdj(col), 0.35 + 0.65 * this.light), this.skyHor, k));
    const hills = (baseY, amp, freq, col, seed) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, Y + 2);
      for (let px = 0; px <= W + 10; px += 10) x.lineTo(px, baseY - amp * (0.5 + 0.5 * Math.sin(px * freq + seed) * Math.sin(px * freq * 0.37 + seed * 2)));
      x.lineTo(W, Y + 2); x.closePath(); x.fill();
    };
    const palm = (px, py, h, col, lean) => {
      x.strokeStyle = col; x.lineWidth = Math.max(1.5, h * 0.06); x.lineCap = 'round';
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + lean * 0.4, py - h * 0.6, px + lean, py - h); x.stroke();
      x.fillStyle = col;
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.55, tx = px + lean, ty = py - h;
        x.beginPath(); x.moveTo(tx, ty);
        x.quadraticCurveTo(tx + Math.cos(a) * h * 0.35, ty + Math.sin(a) * h * 0.25 - h * 0.08, tx + Math.cos(a) * h * 0.5, ty + Math.sin(a) * h * 0.2 + h * 0.12);
        x.quadraticCurveTo(tx + Math.cos(a) * h * 0.3, ty + Math.sin(a) * h * 0.2, tx, ty); x.fill();
      }
    };
    const z = this.zone;
    this._lights = []; // V5-V: windows / lamps on the far shore that glow after dusk (positions; drawn live)
    const hut = (hx, hy, w, h, col) => { // a tiny cabin silhouette with one window
      x.fillStyle = col; x.fillRect(hx - w / 2, hy - h, w, h); x.beginPath(); x.moveTo(hx - w / 2 - 3, hy - h); x.lineTo(hx, hy - h - h * 0.7); x.lineTo(hx + w / 2 + 3, hy - h); x.fill();
      x.fillStyle = _envCss(_envMul('#2a2018', 0.5 + 0.5 * this.light)); x.fillRect(hx - 2.5, hy - h * 0.7, 5, 4.5);
      this._lights.push([hx, hy - h * 0.7 + 2.2, 1]);
    };
    if (z === 'river') {
      hills(Y - 6, Math.min(70, Y * 0.42), 0.006, far(0.55), 1.2);
      hills(Y - 2, Math.min(40, Y * 0.25), 0.011, far(0.3), 3.1);
      // near right bank with trees and reeds
      const bx = W * 0.72;
      x.fillStyle = tint('#3f6a3a', 0.15); x.beginPath(); x.moveTo(bx, Y + 2);
      x.quadraticCurveTo(bx + 40, Y - 16, bx + 120, Y - 18); x.lineTo(W, Y - 22); x.lineTo(W, Y + 2); x.fill();
      for (let i = 0; i < 4; i++) {
        const tx = bx + 80 + i * (W - bx - 60) / 4, th = 34 + rnd() * 30;
        x.fillStyle = tint('#2f5a34', 0.2 + i * 0.03);
        x.beginPath(); x.ellipse(tx, Y - 20 - th * 0.6, th * 0.42, th * 0.6, 0, 0, Math.PI * 2); x.fill();
        x.fillRect(tx - 2, Y - 22 - th * 0.2, 4, th * 0.3);
      }
      x.strokeStyle = tint('#6a8a48', 0.1); x.lineWidth = 1.6;
      for (let i = 0; i < 26; i++) {
        const rx = bx - 10 + rnd() * (W - bx), rh = 14 + rnd() * 22;
        x.beginPath(); x.moveTo(rx, Y + 1); x.quadraticCurveTo(rx + 2, Y - rh * 0.6, rx + 4 - rnd() * 8, Y - rh); x.stroke();
        if (rnd() < 0.4) { x.fillStyle = tint('#7a5230', 0.15); x.beginPath(); x.ellipse(rx + 1, Y - rh * 0.8, 2.2, 5, 0.1, 0, Math.PI * 2); x.fill(); }
      }
      hut(W * 0.52, Y - 4, 16, 11, far(0.42)); // V5-V: a cottage on the far bank
    } else if (z === 'coastal') {
      hills(Y - 4, Math.min(46, Y * 0.3), 0.007, far(0.6), 0.4);
      // beach strip on the right with palms
      const bx = W * 0.6;
      x.fillStyle = tint('#e8d8b5', 0.2); x.beginPath(); x.moveTo(bx, Y + 2); x.quadraticCurveTo(bx + 80, Y - 12, W, Y - 14); x.lineTo(W, Y + 2); x.fill();
      x.fillStyle = tint('#5f8a4a', 0.25); x.beginPath(); x.moveTo(bx + 90, Y - 10); x.quadraticCurveTo(bx + 160, Y - 30, W, Y - 32); x.lineTo(W, Y - 12); x.fill();
      for (let i = 0; i < 4; i++) palm(bx + 110 + i * (W - bx - 100) / 4 + rnd() * 20, Y - 10, 40 + rnd() * 28, tint('#2c4a30', 0.15), (rnd() - 0.4) * 22);
      hut(bx + 60, Y - 9, 18, 12, tint('#8a6a4a', 0.3)); // V5-V: beach hut
    } else if (z === 'mangrove') {
      hills(Y - 10, Math.min(60, Y * 0.4), 0.009, far(0.5), 2.2);
      // canopy band with arched prop roots down to the water
      const col = tint('#2c4a2a', 0.18);
      x.fillStyle = col;
      for (let i = 0; i < 14; i++) {
        const cx = W * 0.35 + i * W * 0.05 + rnd() * 20, cy = Y - 34 - rnd() * 22, r = 22 + rnd() * 20;
        x.beginPath(); x.ellipse(cx, cy, r * 1.3, r * 0.8, 0, 0, Math.PI * 2); x.fill();
      }
      x.strokeStyle = col; x.lineWidth = 2.2;
      for (let i = 0; i < 26; i++) {
        const rx = W * 0.36 + rnd() * W * 0.66, top = Y - 26 - rnd() * 10, sp = 8 + rnd() * 14;
        x.beginPath(); x.moveTo(rx, top); x.quadraticCurveTo(rx + sp, top + 6, rx + sp * 1.4, Y + 2); x.stroke();
      }
      hut(W * 0.3, Y - 12, 16, 10, tint('#4a3a28', 0.35)); x.fillStyle = tint('#4a3a28', 0.35); x.fillRect(W * 0.3 - 7, Y - 12, 2, 13); x.fillRect(W * 0.3 + 5, Y - 12, 2, 13); // V5-V: a stilt house
    } else if (z === 'ocean') {
      // open horizon: far island with a lighthouse
      const ix = W * 0.7;
      x.fillStyle = far(0.55); x.beginPath(); x.moveTo(ix - 60, Y + 1); x.quadraticCurveTo(ix, Y - 22, ix + 70, Y + 1); x.fill();
      x.fillRect(ix + 4, Y - 34, 4, 16); x.beginPath(); x.moveTo(ix + 2, Y - 34); x.lineTo(ix + 6, Y - 40); x.lineTo(ix + 10, Y - 34); x.fill();
      this._lights.push([ix + 6, Y - 35, 2]); // V5-V: the lighthouse lamp
    } else if (z === 'tropical') {
      const isl = (cx, w, h, k) => {
        x.fillStyle = tint('#3f7a54', k); x.beginPath(); x.moveTo(cx - w, Y + 2); x.quadraticCurveTo(cx - w * 0.2, Y - h, cx, Y - h * 0.9); x.quadraticCurveTo(cx + w * 0.4, Y - h * 0.8, cx + w, Y + 2); x.fill();
        x.fillStyle = tint('#f0dfbc', k + 0.1); x.fillRect(cx - w * 0.85, Y - 3, w * 1.7, 5);
      };
      isl(W * 0.42, 90, Math.min(60, Y * 0.4), 0.55); isl(W * 0.86, 130, Math.min(46, Y * 0.3), 0.3);
      for (let i = 0; i < 3; i++) palm(W * 0.8 + i * 34, Y - 6, 30 + rnd() * 20, tint('#2c4a30', 0.25), (rnd() - 0.5) * 18);
      hut(W * 0.42 + 26, Y - 4, 14, 9, tint('#6a5a40', 0.5)); // V5-V
    } else if (z === 'polar') {
      // glacier cliffs and floes
      x.fillStyle = tint('#e8f4fa', 0.35);
      x.beginPath(); x.moveTo(W * 0.45, Y + 2);
      let px = W * 0.45; while (px < W + 20) { const nx = px + 30 + rnd() * 50; x.lineTo(px + 10, Y - 30 - rnd() * 26); x.lineTo(nx, Y - 24 - rnd() * 18); px = nx; }
      x.lineTo(W, Y + 2); x.fill();
      x.fillStyle = tint('#a8d0e0', 0.35); x.fillRect(W * 0.45, Y - 8, W * 0.55, 10);
      x.fillStyle = far(0.4); x.beginPath(); x.moveTo(W * 0.1, Y + 1); x.lineTo(W * 0.18, Y - 26); x.lineTo(W * 0.24, Y - 18); x.lineTo(W * 0.32, Y + 1); x.fill();
    } else if (z === 'deep') {
      // night ocean: flat horizon, tiny ship hull (its light blinks dynamically)
      x.fillStyle = '#0a1426'; x.fillRect(W * 0.78 - 16, Y - 6, 32, 5); x.fillRect(W * 0.78 - 4, Y - 14, 10, 8);
    }
  }

  // ───────────────────────── underwater cross-section ─────────────────────────
  _buildUnder() {
    const { W, H, waterY, floorY } = this.L, top = Math.floor((waterY - 14) * this.dpr) / this.dpr; // device-px aligned → 1:1 blit
    const [c, x] = this._canvas(W, H - top); this.under = c; this.underTop = top;
    x.translate(0, -top);
    const g = x.createLinearGradient(0, waterY, 0, H);
    g.addColorStop(0, _envCss(this.wTop)); g.addColorStop(0.3, _envCss(_envMix(this.wTop, this.wMid, 0.6)));
    g.addColorStop(0.65, _envCss(this.wMid)); g.addColorStop(1, _envCss(this.wDeep));
    x.fillStyle = g; x.fillRect(0, top, W, H - top);
    const rnd = _envRng(FISH_ZONE_ENV[this.zone].seed + 5);
    const farCol = (k, a = 1) => _envCss(_envMix(this.wMid, this.wDeep, k), a);
    const z = this.zone;
    // far background silhouettes (low contrast, blue-shifted)
    x.fillStyle = farCol(0.55, 0.7);
    x.beginPath(); x.moveTo(0, floorY);
    for (let px = 0; px <= W + 20; px += 20) x.lineTo(px, floorY - 30 - (H - waterY) * 0.18 * (0.5 + 0.5 * Math.sin(px * 0.006 + 1.3) * Math.sin(px * 0.013)));
    x.lineTo(W, floorY); x.closePath(); x.fill();
    // V3-C: biome far silhouettes shared with the dive scene (js/render/underwater.js, js/render/biomes.js)
    const B = biomeOf(z);
    Underwater.farStrip(x, B, W, waterY, floorY - 10, farCol(0.5, 0.6), _envCss(_envMix(this.wTop, '#e6f6ff', 0.45), 0.7), _envRng(FISH_ZONE_ENV[z].seed + 17));
    if (z === 'ocean' || z === 'coastal') { // kelp forest silhouettes far back
      x.strokeStyle = farCol(0.4, 0.55); x.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const kx = rnd() * W, kh = (floorY - waterY) * (0.3 + rnd() * 0.4); x.lineWidth = 3 + rnd() * 3;
        x.beginPath(); x.moveTo(kx, floorY); x.bezierCurveTo(kx + 14, floorY - kh * 0.4, kx - 14, floorY - kh * 0.7, kx + 6, floorY - kh); x.stroke();
      }
    }
    if (z === 'mangrove') { // arched prop-root clusters reaching from the surface to the mud
      const clusters = [[0.66, 0.6], [0.84, 0.35], [0.98, 0]];
      for (const [fx, haze] of clusters) {
        const cx = W * fx, col = _envCss(_envMix(_envMul('#3b2c1e', 0.4 + 0.6 * this.light), this.wMid, haze), 0.92);
        x.strokeStyle = col; x.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          const side = k % 2 ? 1 : -1, spread = (30 + rnd() * 90) * side * Math.max(0.4, Math.min(1, W / 1000)), d = floorY - waterY;
          x.lineWidth = 3 + rnd() * 4;
          x.beginPath(); x.moveTo(cx + side * rnd() * 10, waterY - 4);
          x.bezierCurveTo(cx + spread * 0.9, waterY + d * 0.12, cx + spread * 1.1, waterY + d * 0.55, cx + spread * 1.2, floorY + 6); x.stroke();
        }
      }
    }
    if (z === 'polar') { // ice underside hanging from the surface
      x.fillStyle = _envCss(_envMix('#d8f0fa', this.wTop, 0.35), 0.8);
      const ice = (x0, w, d) => { x.beginPath(); x.moveTo(x0, waterY - 1); let px = x0; while (px < x0 + w) { const nx = Math.min(x0 + w, px + 14 + rnd() * 20); x.lineTo((px + nx) / 2, waterY + d * (0.4 + rnd() * 0.6)); x.lineTo(nx, waterY + d * 0.2); px = nx; } x.lineTo(x0 + w, waterY - 1); x.fill(); };
      ice(W * 0.82, W * 0.2, 46); ice(W * 0.55, W * 0.12, 22);
    }
    if (z === 'deep') { // rocky spires
      x.fillStyle = farCol(0.7, 0.9);
      for (let i = 0; i < 5; i++) { const sx = rnd() * W, sw = 30 + rnd() * 50, sh = (floorY - waterY) * (0.25 + rnd() * 0.35); x.beginPath(); x.moveTo(sx - sw, floorY); x.lineTo(sx - sw * 0.2, floorY - sh); x.lineTo(sx + sw * 0.25, floorY - sh * 0.85); x.lineTo(sx + sw, floorY); x.fill(); }
    }
    // floor
    const fg = x.createLinearGradient(0, floorY - 20, 0, H);
    fg.addColorStop(0, _envCss(this.floorA)); fg.addColorStop(1, _envCss(this.floorB));
    x.fillStyle = fg; x.beginPath(); x.moveTo(0, H);
    for (let px = 0; px <= W + 16; px += 16) x.lineTo(px, floorY + Math.sin(px * 0.017 + 0.7) * 6 + Math.sin(px * 0.051) * 3);
    x.lineTo(W, H); x.closePath(); x.fill();
    // rocks and pebbles
    const rockCol = _envMul(z === 'polar' ? '#8a9aa8' : z === 'tropical' || z === 'coastal' ? '#9a8a70' : '#4a4a46', 0.4 + 0.6 * this.light);
    for (let i = 0; i < 7; i++) {
      const rx = rnd() * W, rr = 10 + rnd() * 26, ry = floorY + 4;
      x.fillStyle = _envCss(_envMix(rockCol, this.wDeep, 0.25)); x.beginPath(); x.ellipse(rx, ry, rr * 1.3, rr * 0.7, 0, Math.PI, 0); x.fill();
      x.fillStyle = _envCss(_envMix(rockCol, this.wTop, 0.25), 0.5); x.beginPath(); x.ellipse(rx - rr * 0.2, ry - rr * 0.35, rr * 0.7, rr * 0.25, 0, Math.PI, 0); x.fill();
    }
    for (let i = 0; i < 40; i++) {
      x.fillStyle = _envCss(_envMix(this.floorA, i % 2 ? '#ffffff' : '#000000', 0.18), 0.6);
      x.beginPath(); x.arc(rnd() * W, floorY + 8 + rnd() * (H - floorY - 8), 1 + rnd() * 2.2, 0, Math.PI * 2); x.fill();
    }
    // V3-C: seabed details per biome (pebbles, leaves, ripples, shells, starfish, urchins, mud)
    this._paintBed(x, W, H, floorY, B);
    if (z === 'polar') { x.fillStyle = 'rgba(240,250,255,0.45)'; for (let px = 0; px < W; px += 40) { x.beginPath(); x.ellipse(px + rnd() * 30, floorY + 2, 18 + rnd() * 16, 4, 0, Math.PI, 0); x.fill(); } }
    if (z === 'tropical' || z === 'coastal') { // coral heads (muted so the fish stay the stars)
      const cols = z === 'tropical' ? ['#ff8a6b', '#ffb86b', '#d78bff', '#ff9ab0'] : ['#ff8a6b', '#e8a080'];
      for (let i = 0; i < (z === 'tropical' ? 9 : 4); i++) {
        const cx = rnd() * W, ch = 18 + rnd() * 34, col = _envCss(_envMix(_envMul(cols[i % cols.length], 0.45 + 0.55 * this.light), this.wMid, 0.35));
        x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round';
        if (i % 2) { x.beginPath(); x.ellipse(cx, floorY, ch * 0.9, ch * 0.55, 0, Math.PI, 0); x.fill(); }
        else { x.lineWidth = 4; for (let b = 0; b < 5; b++) { const a = -Math.PI / 2 + (b - 2) * 0.35; x.beginPath(); x.moveTo(cx, floorY); x.quadraticCurveTo(cx + Math.cos(a) * ch * 0.3, floorY - ch * 0.5, cx + Math.cos(a) * ch * 0.7, floorY + Math.sin(a) * ch); x.stroke(); } }
      }
    }
    if (z === 'deep') { // tube worms with glowing tips
      for (let i = 0; i < 6; i++) { const tx = rnd() * W; x.fillStyle = '#2a1c24'; x.fillRect(tx, floorY - 22, 4, 24); x.fillStyle = 'rgba(255,120,140,0.6)'; x.beginPath(); x.arc(tx + 2, floorY - 23, 3.5, 0, Math.PI * 2); x.fill(); }
    }
    // surface reflection band + bottom haze vignette
    const sb = x.createLinearGradient(0, waterY, 0, waterY + 40);
    sb.addColorStop(0, _envCss(_envMix(this.skyHor, '#ffffff', 0.2), 0.28 * this.light + 0.05)); sb.addColorStop(1, _envCss(this.skyHor, 0));
    x.fillStyle = sb; x.fillRect(0, waterY - 14, W, 54);
    const vg = x.createLinearGradient(0, 0, W, 0);
    vg.addColorStop(0, _envCss(this.wDeep, 0.35)); vg.addColorStop(0.18, _envCss(this.wDeep, 0)); vg.addColorStop(0.82, _envCss(this.wDeep, 0)); vg.addColorStop(1, _envCss(this.wDeep, 0.35));
    x.fillStyle = vg; x.fillRect(0, waterY, W, H - waterY);
  }

  _paintBed(x, W, H, floorY, B) {
    const rnd = _envRng(FISH_ZONE_ENV[this.zone].seed + 23), bed = B.bed, lk = 0.45 + 0.55 * this.light;
    const fy = px => floorY + Math.sin(px * 0.017 + 0.7) * 6 + Math.sin(px * 0.051) * 3;
    const tone = c => _envCss(_envMix(_envMul(c, lk), this.wDeep, 0.2));
    if (bed.ripples) {
      const pl = new Path2D(), pd = new Path2D();
      for (let i = 0; i < W / 22 * bed.ripples; i++) { const rx = rnd() * W, ry = fy(rx) + 8 + rnd() * Math.max(6, H - floorY - 16); pd.moveTo(rx - 10, ry + 1.5); pd.quadraticCurveTo(rx, ry - 3, rx + 10, ry + 1.5); pl.moveTo(rx - 9, ry - 0.5); pl.quadraticCurveTo(rx, ry - 5, rx + 9, ry - 0.5); }
      x.lineWidth = 1.4; x.strokeStyle = _envCss(_envMul(this.floorB, 0.75), 0.5); x.stroke(pd); x.strokeStyle = _envCss(_envMix(this.floorA, '#ffffff', 0.3), 0.45); x.stroke(pl);
    }
    for (let i = 0; i < W / 40 * (bed.pebbles || 0); i++) {
      const px = rnd() * W, py = fy(px) + 2 + rnd() * 5, r = 2.5 + rnd() * 4, c = _envMix(_envMul(['#9a9488', '#b8a07a', '#6f7a80', '#d8ccb0', '#8a6a50'][Math.floor(rnd() * 5)], lk), this.wDeep, 0.15);
      x.fillStyle = _envCss(_envMul(c, 0.5), 0.5); x.beginPath(); x.ellipse(px + 1, py + r * 0.45, r * 1.25, r * 0.45, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = _envCss(c); x.beginPath(); x.ellipse(px, py, r * 1.2, r * 0.75, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = _envCss(_envMix(c, '#ffffff', 0.35), 0.7); x.beginPath(); x.ellipse(px - r * 0.3, py - r * 0.35, r * 0.6, r * 0.25, 0, 0, Math.PI * 2); x.fill();
    }
    for (let i = 0; i < W / 45 * (bed.leaves || 0); i++) { const px = rnd() * W; Underwater.leaf(x, px, fy(px) + 3 + rnd() * 6, (rnd() - 0.5) * 0.6, 0.8 + rnd() * 0.4, tone(['#b8742a', '#8a4a20', '#c8a040', '#6a5a20'][Math.floor(rnd() * 4)])); }
    if (bed.mud) { x.fillStyle = _envCss(_envMul('#1e160c', lk), 0.3); for (let i = 0; i < W / 50; i++) { const px = rnd() * W; x.beginPath(); x.ellipse(px, fy(px) + 10 + rnd() * 20, 10 + rnd() * 16, 3, 0, 0, Math.PI * 2); x.fill(); } }
    const cr = B.critters || {};
    for (let i = 0; i < Math.min(6, (cr.star || 0)); i++) { const px = rnd() * W; Underwater.star(x, { x: px, y: fy(px) + 4, rot: rnd() * 6, s: 0.7 + rnd() * 0.4 }, tone(['#ff8a6b', '#ffb86b', '#e86a8a', '#d78bff'][i % 4])); }
    for (let i = 0; i < Math.min(5, (cr.urchin || 0)); i++) { const px = rnd() * W; Underwater.urchin(x, { x: px, y: fy(px) + 4, s: 0.8 + rnd() * 0.3 }, lk); }
    if (bed.shells) for (let i = 0; i < W / 160; i++) { const px = rnd() * W; Underwater.shell(x, { x: px, y: fy(px) + 5, rot: rnd() * 6, s: 0.7 + rnd() * 0.3 }, lk); }
  }

  _buildDynamic() {
    const { W, H, waterY, floorY } = this.L, z = this.zone, rnd = _envRng(FISH_ZONE_ENV[z].seed + 9);
    // swaying foreground plants rooted on the floor
    this.plants = [];
    const kinds = { river: 'reed', coastal: 'grass', mangrove: 'grass', ocean: 'kelp', tropical: 'grass', polar: 'kelp', deep: 'none' };
    const kind = kinds[z];
    const n = kind === 'none' ? 0 : Math.round(Math.max(6, W / (kind === 'kelp' ? 130 : 80)));
    for (let i = 0; i < n; i++) {
      const tall = kind === 'kelp' ? 0.35 + rnd() * 0.4 : kind === 'reed' ? 0.25 + rnd() * 0.35 : 0.1 + rnd() * 0.18;
      this.plants.push({ x: rnd() * W, h: (floorY - waterY) * tall, w: kind === 'kelp' ? 5 + rnd() * 4 : 2 + rnd() * 2.5, ph: rnd() * 6.28, sp: 0.9 + rnd() * 0.6, kind, blades: kind === 'grass' ? 3 : 1, light: rnd() });
    }
    // light rays
    this.rays = [];
    const nr = z === 'deep' ? 0 : Underwater._lvl() === '高' ? 5 : 4; // V3-C: one beam fewer below 高 (pays for the caustics)
    for (let i = 0; i < nr; i++) this.rays.push({ x: (i + 0.3 + rnd() * 0.4) / nr, w: 18 + rnd() * 40, ph: rnd() * 6.28, sp: 0.05 + rnd() * 0.05 });
    const rayLen = (floorY - waterY) * 0.7; // V3-C: the faint tail was most of the fill
    this._rayGrad = null; this._rayLen = rayLen; // gradient is built lazily on the main context
    this._rayCol = FISH_ZONE_ENV[z].ray;
    this._rayA = (this.tod === 'night' ? 0.05 : 0.16) * ((FISH_SKY_WEATHER[this.weather] || {}).light || 1);
    // drifting motes (plankton / bioluminescence)
    this.motes = [];
    const nm = Quality.n(z === 'deep' ? 46 : 26);
    for (let i = 0; i < nm; i++) this.motes.push({ x: rnd() * W, y: waterY + 10 + rnd() * (floorY - waterY), r: 0.6 + rnd() * 1.6, sp: 4 + rnd() * 8, ph: rnd() * 6.28 });
    this._glow = this._makeGlow(FISH_ZONE_ENV[z].mote);
    // V3-C: a small school (boids, shared with the dive scene) wheeling in the background, a crab on the
    // floor, and one big silhouette (whale / manta / turtle / seal) drifting far away
    const B = biomeOf(z), bo = B.boids, sz = Math.max(0.65, Math.min(1, W / 900));
    this.schools = [];
    this.boids = new UWBoids({ schools: 1, n: Underwater.n(bo.n * 0.7, 8), cols: [[_envMix(bo.col[0], this.wMid, 0.35), _envMix(bo.col[1], this.wMid, 0.35)]], size: bo.size * sz,
      backPass: Underwater._lvl() === '高', x0: 30, x1: W - 30, top: () => waterY + (floorY - waterY) * 0.25, bottom: () => floorY - (floorY - waterY) * 0.18, rnd, range: W * 0.45, speed: 30 });
    const crabCol = { river: '#8a5a3a', coastal: '#e0884a', mangrove: '#d8442a', tropical: '#ff6a4a', ocean: '#b8663a', polar: '#c87060', deep: '#e8e0d8' }[z];
    this.crabs = (B.critters.crab ? [0, 1] : []).map(() => ({ x: rnd() * W, dir: rnd() < 0.5 ? -1 : 1, sp: 10 + rnd() * 10, t: rnd() * 3, walk: true, legs: 0, s: 0.75 * sz + 0.2, col: crabCol, big: z === 'mangrove' }));
    const cr = B.critters, bigK = cr.whale ? 'whale' : cr.manta ? 'manta' : cr.turtle ? 'turtle' : cr.seal ? 'seal' : cr.ray ? 'manta' : null;
    this.farBig = bigK ? { k: bigK, x: rnd() * W, y: waterY + (floorY - waterY) * (0.35 + rnd() * 0.25), dir: rnd() < 0.5 ? -1 : 1, s: (bigK === 'whale' ? 0.32 : 0.45) * sz, ph: 0 } : null;
    this._caus = []; this._causComp = null; this._causY0 = this.L.floorY - 12;
    this._causCol = B.caustic ? B.causticCol : null; this._causA = 0.26 * B.caustic * this.light;
    if (this._causCol && this._causA > 0.03) for (let i = 0; i < Underwater.CAUSTIC_FRAMES; i++) this._causStrip(i); // bake now, not mid-cast
    this._rayTint = null;
    // clouds
    const wk = FISH_SKY_WEATHER[this.weather] || FISH_SKY_WEATHER.sunny;
    this._cloudSprites = [0, 1, 2].map(i => this._makeCloud(i, rnd));
    this.clouds = [];
    const nc = z === 'deep' ? 1 : wk.clouds;
    for (let i = 0; i < nc; i++) this.clouds.push({ x: rnd() * (W + 300) - 150, y: waterY * (0.08 + rnd() * 0.45), s: 0.6 + rnd() * 0.8, v: 6 + rnd() * 10, k: i % 3, a: 0.65 + rnd() * 0.35 });
    // rain
    this.rain = [];
    const snowDay = this.weather === 'rainy' && typeof getCurrentSeason === 'function' && getCurrentSeason() === 'winter'; // V5-V: winter rain falls as snow (SeasonFX)
    const nrain = this.weather === 'storm' ? Quality.n(120) : this.weather === 'rainy' && !snowDay ? Quality.n(70) : 0;
    for (let i = 0; i < nrain; i++) this.rain.push({ x: rnd() * W, y: rnd() * H, l: 8 + rnd() * 10, v: 420 + rnd() * 260 });
    this._fogSprite = this.weather === 'fog' ? this._makeFog() : null;
    // polar floes on the surface
    this.floes = z === 'polar' ? [{ x: W * 0.62, w: 70 }, { x: W * 0.9, w: 110 }] : [];
  }

  /** Caustic band along the floor for loop frame i, baked at device resolution (alpha included). */
  _causStrip(i) {
    const st = this._caus || (this._caus = []);
    if (st[i]) return st[i];
    const { W, floorY } = this.L, d = this.dpr, y0 = floorY - 12, h = 46;
    this._causY0 = y0;
    const c = document.createElement('canvas'); c.width = Math.ceil(W * d); c.height = Math.ceil(h * d);
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, -y0 * d);
    const fy = px => floorY + Math.sin(px * 0.017 + 0.7) * 6 + Math.sin(px * 0.051) * 3;
    const band = (a, b) => { const p = new Path2D(); p.moveTo(0, fy(0) + a); for (let px = 16; px <= W + 16; px += 16) p.lineTo(px, fy(px) + a); for (let px = W + 16; px >= 0; px -= 16) p.lineTo(px, fy(px) + b); p.closePath(); return p; };
    const pat = x.createPattern(Underwater.causticFrame(this._causCol, i), 'repeat'); pat.setTransform(new DOMMatrix([1.1, 0, 0, 0.7, 0, 0]));
    x.fillStyle = pat; x.globalAlpha = this._causA; x.fill(band(-2, 18)); x.globalAlpha = this._causA * 0.4; x.fill(band(18, 30));
    return (st[i] = c);
  }
  _makeGlow(col) {
    const [c, x] = this._canvas(32, 32), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, _envCss(col, 0.9)); g.addColorStop(0.3, _envCss(col, 0.35)); g.addColorStop(1, _envCss(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c;
  }
  _makeCloud(i, rnd) {
    const w = 180, h = 70, [c, x] = this._canvas(w, h), col = this.cloudCol;
    const puffs = 5 + i;
    for (let k = 0; k < puffs; k++) {
      const px = 30 + (k / (puffs - 1)) * (w - 60) + (rnd() - 0.5) * 16, r = 14 + rnd() * 16 + (k > 0 && k < puffs - 1 ? 8 : 0), py = h - 18 - r * 0.55;
      const g = x.createRadialGradient(px, py, r * 0.2, px, py, r);
      g.addColorStop(0, _envCss(col, 0.95)); g.addColorStop(0.7, _envCss(col, 0.75)); g.addColorStop(1, _envCss(col, 0));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = _envCss(_envMul(col, 0.85), 0.55); x.beginPath(); x.ellipse(w / 2, h - 18, w * 0.38, 7, 0, 0, Math.PI * 2); x.fill();
    return c;
  }
  _makeFog() {
    const [c, x] = this._canvas(256, 64), g = x.createRadialGradient(128, 32, 0, 128, 32, 128);
    g.addColorStop(0, 'rgba(225,232,236,0.55)'); g.addColorStop(1, 'rgba(225,232,236,0)');
    x.setTransform(this.dpr, 0, 0, this.dpr * 0.25, 0, 0); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return c;
  }

  /** Water surface height at x (logical px). */
  waveY(x, t) {
    const amp = (this.weather === 'storm' ? 2.2 : this.weather === 'rainy' ? 1.5 : 1) * (this.ice ? 0.2 : 1); // V3-G: still water in an ice hole
    return this.L.waterY + (Math.sin(x * 0.021 + t * 1.3) * 2.4 + Math.sin(x * 0.047 - t * 0.9) * 1.3) * amp;
  }

  // ───────────────────────── per-frame drawing ─────────────────────────
  /** Underwater body + sky (clipped above the animated surface) + clouds. */
  drawBack(ctx, t, dt) {
    const { W, H, waterY, floorY } = this.L;
    const d = this.dpr; // phase 9C: draw the cached layers at exactly their pixel size (1:1, no resampling)
    const fading = this._skyPrev && this._fade < 1; // V5-V: a palette step cross-fades over ~1.5 s
    if (fading) { this._fade = Math.min(1, this._fade + dt / 1.5); ctx.drawImage(this._underPrev, 0, this._underPrevTop, this._underPrev.width / d, this._underPrev.height / d); ctx.globalAlpha = this._fade; }
    ctx.drawImage(this.under, 0, this.underTop, this.under.width / d, this.under.height / d);
    ctx.globalAlpha = 1;
    if (!fading && this._skyPrev) { this._skyPrev = this._underPrev = null; }
    // light rays (slow, 10 s+ cycles)
    if (this.rays.length) {
      if (!this._rayGrad) {
        this._rayGrad = ctx.createLinearGradient(0, waterY, 0, waterY + this._rayLen);
        this._rayGrad.addColorStop(0, _envCss(this._rayCol, this._rayA)); this._rayGrad.addColorStop(1, _envCss(this._rayCol, 0));
      }
      ctx.save(); ctx.fillStyle = this._rayGrad;
      for (const r of this.rays) {
        const sx = r.x * W + Math.sin(t * r.sp + r.ph) * 30, lean = this._rayLen * 0.35;
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 0.25 + r.ph);
        ctx.beginPath(); ctx.moveTo(sx - r.w * 0.5, waterY); ctx.lineTo(sx + r.w * 0.5, waterY);
        ctx.lineTo(sx + lean + r.w * 1.6, waterY + this._rayLen); ctx.lineTo(sx + lean - r.w * 0.4, waterY + this._rayLen); ctx.fill();
      }
      ctx.restore();
    }
    // V3-C: caustics dancing on the seabed — each loop frame is baked once into a device-pixel strip
    // (pattern fills are slow on phones); two frames are cross-faded into one strip ~12×/s and that
    // strip is blitted 1:1 every frame.
    if (this._causCol && this._causA > 0.03) {
      const NF = Underwater.CAUSTIC_FRAMES, f = (t * 4) % NF, i0 = Math.floor(f), i1 = (i0 + 1) % NF, u = f - i0;
      let comp = this._causComp;
      if (!comp) { const a = this._causStrip(0); comp = this._causComp = document.createElement('canvas'); comp.width = a.width; comp.height = a.height; this._causCompT = -1; }
      if (Math.abs(t - this._causCompT) > 0.08) {
        this._causCompT = t;
        const x = comp.getContext('2d'); x.globalCompositeOperation = 'copy';
        if (Underwater._lvl() === '低') { x.globalAlpha = 1; x.drawImage(this._causStrip(u < 0.5 ? i0 : i1), 0, 0); }
        else { x.globalAlpha = 1 - u; x.drawImage(this._causStrip(i0), 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = u; x.drawImage(this._causStrip(i1), 0, 0); }
      }
      const m = ctx.getTransform(), y0 = this._causY0;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (Math.abs(m.a - this.dpr) < 1e-3 && Math.abs(m.d - this.dpr) < 1e-3) { ctx.setTransform(1, 0, 0, 1, Math.round(m.e), Math.round(m.f + y0 * m.d)); ctx.drawImage(comp, 0, 0); } // 1:1 device blit
      else ctx.drawImage(comp, 0, y0, comp.width / this.dpr, comp.height / this.dpr); // fight zoom
      ctx.restore();
    }
    // V3-C: far silhouette, background school
    const fb = this.farBig;
    if (fb) {
      fb.x += fb.dir * 7 * dt; fb.ph += dt; if (fb.x > W + 260) fb.x = -260; if (fb.x < -260) fb.x = W + 260;
      Underwater.drawBig(ctx, fb.k, fb.x, fb.y + Math.sin(fb.ph * 0.3) * 6, fb.s, fb.dir, Math.sin(fb.ph * 0.8), fb.col || (fb.col = _envCss(_envMix(this.wMid, this.wDeep, 0.6), 0.45)), this.dpr);
    }
    this.boids.update(dt, t, [], null);
    this.boids.draw(ctx, -100, W + 100, 1);
    // plants
    this._drawPlants(ctx, t);
    for (const c of this.crabs) { // a crab or two pottering about on the floor
      c.t -= dt; if (c.t <= 0) { c.walk = !c.walk; c.t = c.walk ? 1.5 + Math.random() * 3 : 1.5 + Math.random() * 4; if (Math.random() < 0.4) c.dir = -c.dir; }
      if (c.walk) { c.x += c.dir * c.sp * dt; c.legs += dt * c.sp * 0.6; if (c.x < 20 || c.x > W - 20) c.dir = -c.dir; }
      Underwater.drawCrab(ctx, c.x, floorY + Math.sin(c.x * 0.017 + 0.7) * 6 + Math.sin(c.x * 0.051) * 3 + 3, c.s, c.dir, c.walk ? c.legs : 0, c.rgb || (c.rgb = _envMul(c.col, 0.45 + 0.55 * this.light)), c.big, this.dpr);
    }
    // sky above the wave line. V3-C: only the thin band the waves move through is clipped (a full-height
    // clip mask is expensive); everything above it is a plain 1:1 blit.
    const cutPx = Math.max(1, Math.floor((waterY - 8) * d)), cut = cutPx / d;
    const skies = fading ? [[this._skyPrev, 1], [this.sky, this._fade]] : [[this.sky, 1]];
    for (const [sk, a] of skies) { ctx.globalAlpha = a; ctx.drawImage(sk, 0, 0, sk.width, cutPx, 0, 0, sk.width / d, cut); }
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, cut); ctx.lineTo(W, cut);
    for (let px = W; px >= -8; px -= 8) ctx.lineTo(px, this.waveY(px, t));
    ctx.closePath(); ctx.clip();
    for (const [sk, a] of skies) { ctx.globalAlpha = a; ctx.drawImage(sk, 0, cutPx, sk.width, sk.height - cutPx, 0, cut, sk.width / d, sk.height / d - cut); }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.save();
    for (const c of this.clouds) {
      c.x += c.v * dt; if (c.x > W + 150) c.x = -200 - Math.random() * 100;
      ctx.globalAlpha = c.a; const s = c.s * Math.max(0.7, Math.min(1.3, W / 900));
      ctx.drawImage(this._cloudSprites[c.k], c.x, c.y, 180 * s, 70 * s);
    }
    ctx.globalAlpha = 1;
    if (this.zone === 'deep') { // far ship light blinking on the horizon
      const on = 0.55 + 0.45 * Math.sin(t * 2.4);
      ctx.globalAlpha = on; ctx.drawImage(this._makeShipGlow(), W * 0.78 - 14, waterY - 26, 28, 28); ctx.globalAlpha = 1;
    }
    this._drawPractical(ctx, t); // V5-V
    if (this.weather === 'storm') {
      this._nextBolt -= dt;
      if (this._nextBolt <= 0) {
        this._flash = 1; this._boltX = W * (0.3 + Math.random() * 0.6); this._nextBolt = 6 + Math.random() * 8;
        this.bolts = (this.bolts || 0) + 1; // V5-V: the rumble follows the flash, later the farther away it struck
        try { if (typeof Game !== 'undefined' && Game.scene === 'fishing') AudioManager.sfxThunder?.(0.5 + Math.random() * 1.6); } catch (e) { /* audio is optional */ }
      }
      if (this._flash > 0.6) {
        ctx.strokeStyle = 'rgba(255,255,240,0.9)'; ctx.lineWidth = 2; ctx.beginPath();
        let bx = this._boltX, by = 0; ctx.moveTo(bx, by);
        const rr = _envRng(Math.floor(this._boltX)); while (by < waterY - 10) { bx += (rr() - 0.5) * 30; by += 12 + rr() * 16; ctx.lineTo(bx, by); }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  /** V5-V: cabin windows / the lighthouse light up after dusk (the shared palette's lamp level). */
  _drawPractical(ctx, t) {
    const P = typeof Atmos !== 'undefined' && this.zone !== 'deep' ? Atmos.palette() : null;
    if (!P || !this._lights || !this._lights.length || P.lamp < 0.2) return;
    const k = Math.min(1, (P.lamp - 0.2) / 0.5), spr = Atmos.glow('255,206,120');
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [lx, ly, kind] of this._lights) {
      if (kind === 2) { // lighthouse: a slow sweeping flash
        const a = Math.max(0, Math.sin(t * 0.9)) ** 3; ctx.globalAlpha = k * (0.35 + 0.65 * a); ctx.drawImage(spr, lx - 26, ly - 26, 52, 52);
        if (Atmos.fx.on && a > 0.05) { ctx.globalAlpha = k * a * 0.35; ctx.drawImage(spr, lx - 90, ly - 6, 180, 12); }
      } else { ctx.globalAlpha = k * (0.85 + 0.15 * Math.sin(t * 3 + lx)); ctx.drawImage(spr, lx - 12, ly - 12, 24, 24); ctx.fillStyle = 'rgba(255,214,140,0.95)'; ctx.fillRect(lx - 2.5, ly - 2.2, 5, 4.5); }
    }
    ctx.restore();
  }
  _makeShipGlow() {
    if (!this._shipGlow) this._shipGlow = this._makeGlow('#ffd27a');
    return this._shipGlow;
  }

  _drawPlants(ctx, t) {
    if (!this.plants.length) return;
    const { floorY } = this.L;
    ctx.save(); ctx.lineCap = 'round';
    for (const p of this.plants) {
      const sway = Math.sin(t * (2 * Math.PI / 5.5) * p.sp + p.ph) * p.h * 0.12;
      ctx.strokeStyle = p.css || (p.css = _envCss(_envMix(this.plantA, this.plantB, p.light * 0.7)));
      ctx.lineWidth = p.w; ctx.beginPath(); // V3-C: all blades of a clump in one stroke
      for (let b = 0; b < p.blades; b++) {
        const bx = p.x + (b - (p.blades - 1) / 2) * 5, h = p.h * (1 - b * 0.15);
        ctx.moveTo(bx, floorY + 6);
        ctx.quadraticCurveTo(bx + sway * 0.3, floorY - h * 0.5, bx + sway + (b - 1) * 4, floorY - h);
      }
      ctx.stroke();
      if (p.kind === 'reed' && p.light > 0.55) { ctx.fillStyle = _envCss(this.plantB, 0.6); ctx.beginPath(); ctx.ellipse(p.x + sway, floorY - p.h, 3, 6, 0, 0, Math.PI * 2); ctx.fill(); }
      if (p.kind === 'kelp') {
        ctx.fillStyle = _envCss(this.plantB, 0.55);
        for (let k = 1; k < 4; k++) { const f = k / 4, lx = p.x + sway * f * f, ly = floorY - p.h * f; ctx.beginPath(); ctx.ellipse(lx + 5, ly, 6, 2.5, -0.5, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    ctx.restore();
  }

  /** Surface band: waterline, glints, floes. Draw after underwater actors so the surface reads on top. */
  drawSurface(ctx, t) {
    const { W, waterY } = this.L;
    ctx.save();
    // thin bright waterline
    ctx.beginPath();
    for (let px = -8; px <= W + 8; px += 8) { const y = this.waveY(px, t); px === -8 ? ctx.moveTo(px, y) : ctx.lineTo(px, y); }
    ctx.strokeStyle = _envCss(_envMix(this.skyHor, '#ffffff', 0.5), 0.55 + 0.25 * this.light); ctx.lineWidth = 1.5; ctx.stroke();
    // under-surface soft band
    ctx.strokeStyle = _envCss(this.wTop, 0.35); ctx.lineWidth = 6; ctx.translate(0, 4); ctx.stroke(); ctx.translate(0, -4);
    // glints drifting along the surface
    const gl = this.tod === 'night' ? '#cfe0ff' : '#fff6dc';
    ctx.strokeStyle = _envCss(gl, 0.75 * this.light + 0.15); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const gx = ((i * 137.5 + t * (10 + (i % 3) * 6)) % (W + 40)) - 20, a = Math.sin(t * 1.7 + i * 2.1);
      if (a < 0.2) continue;
      const gy = this.waveY(gx, t) + 3 + (i % 4) * 4, gw = 4 + (i % 5) * 3;
      ctx.globalAlpha = (a - 0.2) * 1.2; ctx.beginPath(); ctx.moveTo(gx - gw, gy); ctx.lineTo(gx + gw, gy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (typeof Atmos !== 'undefined' && this.zone !== 'deep') Atmos.rim(ctx, W, waterY, t, { sunX: this._sky && this._sky.sunX }); // V5-V: warm / moonlit rim on the water
    this._drawWindReeds(ctx, t); // V5-V
    for (const f of this.floes) {
      const y = this.waveY(f.x, t), tilt = Math.sin(t * 0.9 + f.x) * 0.03;
      ctx.save(); ctx.translate(f.x, y); ctx.rotate(tilt);
      ctx.fillStyle = 'rgba(190,230,245,0.45)'; ctx.beginPath(); ctx.moveTo(-f.w * 0.5, 0); ctx.lineTo(-f.w * 0.35, f.w * 0.35); ctx.lineTo(f.w * 0.3, f.w * 0.4); ctx.lineTo(f.w * 0.5, 0); ctx.fill();
      ctx.fillStyle = _envCss(_envMul('#f2fbff', 0.5 + 0.5 * this.light)); ctx.beginPath(); ctx.moveTo(-f.w * 0.5, 1); ctx.lineTo(-f.w * 0.42, -f.w * 0.12); ctx.lineTo(f.w * 0.36, -f.w * 0.15); ctx.lineTo(f.w * 0.5, 1); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** V5-V: a clump of reeds / beach grass on the near bank, bending with the wind (gusty in storms). */
  _drawWindReeds(ctx, t) {
    const z = this.zone; if (!['river', 'mangrove', 'coastal', 'tropical'].includes(z) || this.ice) return;
    const { W, waterY } = this.L, w = typeof Atmos !== 'undefined' ? Atmos.wind(t, this.weather) : 0.2;
    const lk = 0.35 + 0.65 * this.light, reed = z === 'river' || z === 'mangrove';
    const col = _envCss(_envMul(reed ? '#5e7a3a' : '#7f9a4a', lk)), tip = _envCss(_envMul('#6a4a2a', lk));
    if (!this._reeds) { const rnd = _envRng(91); this._reeds = Array.from({ length: 11 }, (_, i) => ({ x: 0.9 + i * 0.011 + rnd() * 0.01, h: 18 + rnd() * 26, ph: rnd() * 6 })); }
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.beginPath();
    const tips = [];
    for (const r of this._reeds) {
      const bx = r.x * W, by = waterY + 2, bend = (w * 0.9 + Math.sin(t * (1.6 + w) + r.ph) * (0.08 + w * 0.25)) * r.h * 0.55;
      ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + bend * 0.25, by - r.h * 0.55, bx + bend, by - r.h + Math.abs(bend) * 0.25);
      if (reed && r.h > 30) tips.push([bx + bend * 0.92, by - r.h * 0.86 + Math.abs(bend) * 0.22, bend / r.h]);
    }
    ctx.stroke();
    if (tips.length) { ctx.fillStyle = tip; ctx.beginPath(); for (const [x, y, a] of tips) { ctx.moveTo(x + 2, y); ctx.ellipse(x, y, 2, 5, a * 0.8, 0, Math.PI * 2); } ctx.fill(); }
    ctx.restore();
  }

  /** Front: motes, rain, fog, lightning flash. */
  drawFront(ctx, t, dt) {
    const { W, H, waterY } = this.L;
    ctx.save();
    const deep = this.zone === 'deep';
    for (const m of this.motes) {
      m.y -= m.sp * dt * 0.4; m.x += Math.sin(t * 0.5 + m.ph) * 0.1;
      if (m.y < waterY + 6) m.y = this.L.floorY;
      const a = deep ? 0.35 + 0.45 * Math.sin(t * 1.4 + m.ph) : 0.25;
      if (a <= 0.02) continue;
      ctx.globalAlpha = a; const s = m.r * (deep ? 7 : 4);
      ctx.drawImage(this._glow, m.x - s / 2, m.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    // V5-V: season particles drifting down onto the water (petals / leaves / snow / fireflies by the shore)
    if (typeof SeasonFX !== 'undefined' && this.zone !== 'deep') {
      let kinds = Atmos.seasonKinds('fishing'); const z = this.zone;
      if (z === 'polar') kinds = ['snow'];                                              // it always snows at the ice edge
      else if (z === 'ocean') kinds = kinds.filter(k => k === 'snow' || k === 'shimmer'); // no petals / leaves / fireflies far out at sea
      else if (z === 'tropical') kinds = kinds.filter(k => k !== 'snow');
      const kind = kinds[0] || null, fx = this._sfx || (this._sfx = new SeasonFX(100));
      const box = kind === 'firefly' ? { x: 0, y: waterY * 0.5, w: W, h: waterY * 0.5 } : kind === 'shimmer' ? { x: 0, y: waterY * 0.62, w: W, h: waterY * 0.38 } : { x: 0, y: 0, w: W, h: waterY + 4 };
      fx.update(dt, kind, box, { wind: Atmos.wind(t, this.weather), heavy: this.weather !== 'sunny' && this.weather !== 'night' });
      fx.draw(ctx);
    }
    if (this.rain.length) {
      ctx.strokeStyle = 'rgba(200,220,240,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const r of this.rain) {
        r.y += r.v * dt; r.x -= r.v * dt * 0.12;
        if (r.y > waterY + 4) { r.y = -10 - Math.random() * 60; r.x = Math.random() * (W + 60); }
        ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.l * 0.12, r.y - r.l);
      }
      ctx.stroke();
      // rings where drops hit the surface
      ctx.strokeStyle = 'rgba(220,235,250,0.35)';
      for (let i = 0; i < 10; i++) {
        const p = (t * 1.3 + i * 0.37) % 1, rx = (i * 211.7 + Math.floor(t * 1.3 + i * 0.37) * 97) % W;
        ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.ellipse(rx, this.waveY(rx, t), 2 + p * 12, 1 + p * 3, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // V5-V: splash crowns — two droplets kicked up where each drop lands (one batched path)
      ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(225,238,250,0.6)'; ctx.beginPath();
      const ns = this.weather === 'storm' ? 14 : 9;
      for (let i = 0; i < ns; i++) {
        const p = (t * 1.7 + i * 0.29) % 1; if (p > 0.45) continue;
        const rx = (i * 157.3 + Math.floor(t * 1.7 + i * 0.29) * 131) % W, ry = this.waveY(rx, t), u = p / 0.45, h = Math.sin(u * Math.PI) * 6;
        for (const sd of [-1, 1]) { const dx = rx + sd * (2 + u * 5); ctx.moveTo(dx + 1, ry - h); ctx.arc(dx, ry - h, 1 - u * 0.5, 0, Math.PI * 2); }
      }
      ctx.fill();
    }
    if (this._fogSprite) {
      for (let i = 0; i < 4; i++) {
        const fw = W * 0.9, fx = ((t * (6 + i * 3) + i * W * 0.37) % (W + fw)) - fw, fy = waterY * (0.3 + i * 0.25) - 30;
        ctx.globalAlpha = 0.8; ctx.drawImage(this._fogSprite, fx, fy, fw, 90);
      }
      // V5-V: low banks of fog lying on the water, drifting the other way (one extra layer at 中, two at 高)
      const nl = typeof Atmos === 'undefined' || !Atmos.fx.on ? 0 : Atmos.fx.heavy ? 2 : 1;
      for (let i = 0; i < nl; i++) {
        const fw = W * 1.3, fx = W - (((t * (4 + i * 2.5) + i * W * 0.6) % (W + fw))), fy = waterY - 40 + i * 26;
        ctx.globalAlpha = 0.65 - i * 0.15; ctx.drawImage(this._fogSprite, fx, fy, fw, 70);
      }
      ctx.globalAlpha = 1;
    }
    if (this._flash > 0) { ctx.fillStyle = `rgba(230,240,255,${this._flash * 0.28})`; ctx.fillRect(0, 0, W, H); this._flash = Math.max(0, this._flash - dt * 2.5); }
    ctx.restore();
  }
}
