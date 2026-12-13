'use strict';
// AquaWorld — V5-V 时段色调 / 季节粒子 / 天气氛围（全场景共享）
/* ============================================
   ATMOS (V5-V)
   One time-of-day palette for every outdoor view, read from the game clock:
     dawn (pink-gold) → day → golden hour → dusk (purple-orange) → night (deep blue, warm practical lights),
   with smooth keyframe blending and weather greying. Scenes ask for colours instead of keeping their own
   tables, so the house window, the fishing sky, the open sea, the town map and the title all agree.

   Atmos.palette(minute?, wx?)  → { phase, sky:{top,mid,hor}, sea, amb, sun, lamp, light, rim, rimA, night,
                                    sunX, sunY, moon, glow }  (colours are [r,g,b])
   Atmos.bucket(minute?)        → a cache key that only changes while the palette is moving (dawn / dusk);
                                    scenes that bake layers rebuild on it, so plateaus cost nothing.
   Atmos.skyTod(minute?, wx?)   → a FISH_SKY_TOD-shaped record for the baked fishing / trolling skies.
   Atmos.grade(ctx, W, H, o)    → a cheap screen grade (multiply ambient + a warm horizon wash at golden / dusk)
                                    for canvas scenes without their own sky.
   Atmos.glow(rgb)              → cached white→transparent radial sprite ("r,g,b").
   Atmos.fx                     → what the current 画质 allows (heavy effects off at 低).
   SeasonFX                     → batched, capped season particles (petals / leaves / snow / fireflies / shimmer).
   Atmos.wind(t, wx)            → gusty sway value for grass / reeds (stronger in storms).
   ============================================ */
const Atmos = (() => {
  const hex = h => { if (Array.isArray(h)) return h; h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const mix = (a, b, u) => { a = hex(a); b = hex(b); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
  const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  const smooth = u => u * u * (3 - 2 * u);

  // Keyframes (clock minutes; the game day runs 06:00 → 02:00 = 360 → 1560). Plateaus are written twice with
  // identical values so bucket() stays constant through them.
  // top/mid/hor = sky, sea = open water, amb = room / scene multiply light, sun = sunlight 0..1,
  // lamp = how much practical lights glow, light = overall brightness, rim = water rim / reflection light.
  const K = [
    [300,  { top: '#0b1330', mid: '#17244c', hor: '#2c3a68', sea: '#10203f', amb: '#56609a', rim: '#a8c0ff', sun: 0,    lamp: 1,    light: 0.36, rimA: 0.28, sunX: 0.78, sunY: 0.32 }],
    [360,  { top: '#25295a', mid: '#7a6694', hor: '#f0a088', sea: '#2c3d66', amb: '#9a8db2', rim: '#ffb6a0', sun: 0.18, lamp: 0.75, light: 0.52, rimA: 0.45, sunX: 0.88, sunY: 0.96 }],
    [405,  { top: '#7f92c8', mid: '#f2b6b4', hor: '#ffd6a0', sea: '#5f8db0', amb: '#ffdccc', rim: '#ffc89a', sun: 0.62, lamp: 0.25, light: 0.8,  rimA: 0.55, sunX: 0.84, sunY: 0.72 }],
    [480,  { top: '#6cb2e2', mid: '#a6d4ea', hor: '#e0f1ef', sea: '#3a8db5', amb: '#fff6ea', rim: '#fff4d8', sun: 0.95, lamp: 0,    light: 0.97, rimA: 0.3,  sunX: 0.78, sunY: 0.42 }],
    [560,  { top: '#56a4dc', mid: '#90c6e4', hor: '#d9eff0', sea: '#2f86b0', amb: '#ffffff', rim: '#fffbe6', sun: 1,    lamp: 0,    light: 1,    rimA: 0.22, sunX: 0.72, sunY: 0.24 }],
    [940,  { top: '#56a4dc', mid: '#90c6e4', hor: '#d9eff0', sea: '#2f86b0', amb: '#ffffff', rim: '#fffbe6', sun: 1,    lamp: 0,    light: 1,    rimA: 0.22, sunX: 0.72, sunY: 0.24 }],
    [1050, { top: '#6a9cd0', mid: '#e9c08e', hor: '#ffc982', sea: '#3c78a2', amb: '#ffe4c0', rim: '#ffbd6a', sun: 0.88, lamp: 0.12, light: 0.9,  rimA: 0.62, sunX: 0.8,  sunY: 0.66 }],
    [1130, { top: '#383a78', mid: '#b06e90', hor: '#ff9862', sea: '#2f4c7a', amb: '#cfa2bc', rim: '#ff9a66', sun: 0.36, lamp: 0.7,  light: 0.62, rimA: 0.6,  sunX: 0.84, sunY: 0.9 }],
    [1200, { top: '#1b2250', mid: '#45397a', hor: '#a25c7a', sea: '#1b2c58', amb: '#7a78aa', rim: '#e08aa0', sun: 0.06, lamp: 0.95, light: 0.44, rimA: 0.4,  sunX: 0.8,  sunY: 0.4 }],
    [1260, { top: '#0b1330', mid: '#15224a', hor: '#2a3966', sea: '#0f1f3d', amb: '#58639a', rim: '#a8c0ff', sun: 0,    lamp: 1,    light: 0.38, rimA: 0.3,  sunX: 0.8,  sunY: 0.3 }],
    [1600, { top: '#0a1230', mid: '#141f48', hor: '#26345f', sea: '#0b1833', amb: '#535d8e', rim: '#a8c0ff', sun: 0,    lamp: 1,    light: 0.36, rimA: 0.3,  sunX: 0.8,  sunY: 0.3 }],
  ];
  const KC = K.map(([m, v]) => { const o = {}; for (const k in v) o[k] = typeof v[k] === 'string' ? hex(v[k]) : v[k]; return [m, o]; });
  // weather greying: target grey, amount, light multiplier, extra lamp (people switch lights on on dark days)
  const WX = {
    sunny: { grey: '#a7b6c2', amt: 0, light: 1, lamp: 0 },
    night: { grey: '#a7b6c2', amt: 0, light: 1, lamp: 0 },
    cloudy: { grey: '#9aa9b6', amt: 0.34, light: 0.9, lamp: 0.08 },
    rainy: { grey: '#6e7d8b', amt: 0.55, light: 0.78, lamp: 0.25 },
    storm: { grey: '#3a4452', amt: 0.7, light: 0.6, lamp: 0.4 },
    fog: { grey: '#c3ccd1', amt: 0.55, light: 0.86, lamp: 0.12 },
  };
  const STEP = 10; // minutes per bucket while the palette moves (baked layers re-light on these steps and cross-fade)

  function minuteNow() { try { return Clock.state().minute; } catch (e) { return 720; } }
  function wxNow() { try { return Clock.baseWeather(); } catch (e) { return 'sunny'; } }
  function seg(m) { let i = 0; while (i < KC.length - 2 && KC[i + 1][0] <= m) i++; return i; }
  function flat(i) { const a = KC[i][1], b = KC[i + 1][1]; for (const k in a) { const x = a[k], y = b[k]; if (Array.isArray(x) ? (x[0] !== y[0] || x[1] !== y[1] || x[2] !== y[2]) : x !== y) return false; } return true; }

  function phaseOf(m) {
    if (m < 330) return 'night';
    if (m < 450) return 'dawn';
    if (m < 990) return 'day';
    if (m < 1110) return 'golden';
    if (m < 1230) return 'dusk';
    return 'night';
  }
  function raw(m) {
    m = Math.max(KC[0][0], Math.min(KC[KC.length - 1][0], m));
    const i = seg(m), [m0, a] = KC[i], [m1, b] = KC[i + 1], u = smooth(Math.max(0, Math.min(1, (m - m0) / (m1 - m0))));
    const o = {};
    for (const k in a) o[k] = Array.isArray(a[k]) ? mix(a[k], b[k], u) : a[k] + (b[k] - a[k]) * u;
    return o;
  }
  /** The bucket key: constant on plateaus, steps every STEP minutes while the colours move. */
  function bucket(m = minuteNow()) {
    m = Math.max(KC[0][0], Math.min(KC[KC.length - 1][0], m));
    const i = seg(m);
    return flat(i) ? 's' + i : 'm' + Math.floor(m / STEP);
  }
  const _cache = new Map();
  /** stepped = true: quantised to the bucket (for baked layers / DOM writes); otherwise continuous to the minute. */
  function palette(m = minuteNow(), wx = wxNow(), stepped = false) {
    const bk = bucket(m), key = (stepped || bk[0] === 's' ? bk : 'c' + Math.round(m)) + '|' + wx;
    let P = _cache.get(key); if (P) return P;
    // a stepped palette uses the middle of its bucket so everything keyed on the bucket agrees
    const mm = bk[0] === 's' ? KC[seg(m)][0] : stepped ? (Math.floor(m / STEP) + 0.5) * STEP : Math.round(m);
    const r = raw(mm), w = WX[wx] || WX.sunny, dark = r.light < 0.5 ? 0.3 + r.light : 1;
    const grey = mix(w.grey, [0, 0, 0], 1 - dark);
    P = {
      phase: phaseOf(mm), minute: mm, wx, key,
      sky: { top: mix(r.top, grey, w.amt), mid: mix(r.mid, grey, w.amt), hor: mix(r.hor, grey, w.amt * 0.9) },
      sea: mix(r.sea, mix('#55606c', grey, 0.5), w.amt * 0.6),
      amb: wx === 'storm' || wx === 'rainy' ? mix(r.amb, '#9aa5b8', 0.35) : wx === 'fog' ? mix(r.amb, '#d6dde2', 0.25) : r.amb,
      rim: r.rim, rimA: r.rimA * (1 - w.amt * 0.8), sun: r.sun * (1 - w.amt * 0.85), lamp: Math.min(1, r.lamp + w.lamp * (1 - r.lamp)),
      light: r.light * w.light, sunX: r.sunX, sunY: r.sunY, moon: r.sun < 0.12, night: Math.max(0, Math.min(1, (0.75 - r.light) / 0.39)),
      warm: Math.max(0, Math.min(1, (r.rimA - 0.3) / 0.32)) * (1 - w.amt), // how "golden" the moment is (golden / dawn / dusk)
    };
    if (_cache.size > 200) _cache.clear();
    _cache.set(key, P); return P;
  }
  /** A FISH_SKY_TOD-shaped record (for js/scenes/fishing_env.js and js/trolling_env.js). */
  function skyTod(m = minuteNow()) {
    const P = palette(m, 'sunny', true);
    return { top: P.sky.top, mid: P.sky.mid, hor: P.sky.hor, sun: P.moon ? '#e8f0ff' : mix('#fffbe6', P.rim, P.warm * 0.7), sunX: P.sunX, sunY: P.sunY,
      sunR: P.moon ? 12 : 18 + P.warm * 8, light: P.light, moon: P.moon, warm: P.warm, rim: P.rim, rimA: P.rimA, lamp: P.lamp, phase: P.phase };
  }

  /* ---------- quality ---------- */
  const fx = {
    get level() { return (typeof Quality !== 'undefined' && Quality.level) || '高'; },
    get heavy() { return this.level === '高'; },           // shimmer, extra fog layers, frost detail, furniture bounce glows
    get on() { return this.level !== '低'; },              // rim glints, lamp halos, grading washes
    cap(n) { const k = this.level === '高' ? 1 : this.level === '中' ? 0.6 : 0.3; return Math.max(4, Math.round(n * k)); },
  };

  /* ---------- sprites ---------- */
  const _glow = new Map();
  function glow(rgb) {
    let c = _glow.get(rgb); if (c) return c;
    const N = 128; c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.35, `rgba(${rgb},0.45)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, N, N); _glow.set(rgb, c); return c;
  }

  /* ---------- screen grade (canvas scenes without their own sky) ---------- */
  const _wash = { key: '', c: null };
  /** o: { amb: true (multiply ambient), wash: true (warm horizon wash), horizon: y (px), k: strength 0..1 } */
  function grade(ctx, W, H, o = {}) {
    const P = palette(), k = o.k == null ? 1 : o.k;
    if (o.amb !== false) {
      const a = P.amb, lum = (a[0] + a[1] + a[2]) / 765;
      if (lum < 0.985) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = css(mix([255, 255, 255], a, k)); ctx.fillRect(0, 0, W, H); ctx.restore(); }
    }
    const Q = palette(undefined, undefined, true);
    if (o.wash !== false && fx.on && Q.warm > 0.05) {
      const hy = o.horizon == null ? H * 0.45 : o.horizon, key = `${Q.key}|${Math.round(W)}|${Math.round(H)}|${Math.round(hy)}`;
      if (_wash.key !== key) {
        _wash.key = key; const c = _wash.c || (_wash.c = document.createElement('canvas'));
        c.width = 64; c.height = 128; const x = c.getContext('2d'); x.clearRect(0, 0, 64, 128);
        const g = x.createLinearGradient(0, 0, 0, 128), u = Math.max(0.05, Math.min(0.95, hy / H));
        g.addColorStop(0, css(Q.sky.mid, 0)); g.addColorStop(u * 0.6, css(Q.rim, 0.1 * Q.warm)); g.addColorStop(u, css(Q.rim, 0.22 * Q.warm)); g.addColorStop(Math.min(1, u + 0.25), css(Q.rim, 0.06 * Q.warm)); g.addColorStop(1, css(Q.rim, 0));
        x.fillStyle = g; x.fillRect(0, 0, 64, 128);
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k; ctx.drawImage(_wash.c, 0, 0, W, H); ctx.restore();
    }
  }
  /** Rim light along a water surface: a warm reflection column under the sun / moon plus a brighter waterline. */
  function rim(ctx, W, y, t, o = {}) {
    if (!fx.on) return;
    const P = palette(), a = P.rimA * (o.k == null ? 1 : o.k);
    if (a < 0.08) return;
    const sx = (o.sunX == null ? P.sunX : o.sunX) * W, col = P.moon ? '210,225,255' : `${Math.round(P.rim[0])},${Math.round(P.rim[1])},${Math.round(P.rim[2])}`;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // long soft reflection pool under the light source
    ctx.globalAlpha = Math.min(1, a * 0.75); ctx.drawImage(glow(col), sx - W * 0.28, y - 10, W * 0.56, 34);
    // glitter dashes, denser near the source (one stroke)
    ctx.strokeStyle = `rgba(${col},${Math.min(1, a * 1.3).toFixed(3)})`; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.globalAlpha = 1;
    ctx.beginPath();
    const n = fx.heavy ? 18 : 10;
    for (let i = 0; i < n; i++) {
      const sp = (i / n - 0.5) * 2, dx = sp * Math.abs(sp) * W * 0.3 + Math.sin(t * 0.9 + i * 2.3) * 8, on = Math.sin(t * 2.1 + i * 1.7);
      if (on < 0.1) continue;
      const gy = y + 2 + (i % 4) * 3 + Math.abs(sp) * 4, gw = (5 + (1 - Math.abs(sp)) * 9) * on;
      const gx = sx + dx + (o.wave ? 0 : 0);
      ctx.moveTo(gx - gw, gy); ctx.lineTo(gx + gw, gy);
    }
    ctx.stroke(); ctx.restore();
  }
  /** Gusty wind −1..1 (≈ 0.25 calm, up to 1 in storms). */
  function wind(t, wx = wxNow()) {
    const base = wx === 'storm' ? 0.85 : wx === 'rainy' ? 0.45 : wx === 'cloudy' ? 0.3 : 0.18;
    const gust = Math.max(0, Math.sin(t * 0.37) * Math.sin(t * 0.83 + 1.3));
    return base * (0.55 + 0.45 * Math.sin(t * 1.1)) + gust * base * 0.8;
  }
  /** Which season particles a view should show now. scene: 'home' (window) | 'fishing' | 'town' | 'title'. */
  function seasonKinds(scene, season, m = minuteNow(), wx = wxNow()) {
    try { season = season || getCurrentSeason(); } catch (e) { season = 'spring'; }
    const P = palette(m, wx), wet = wx === 'rainy' || wx === 'storm', out = [];
    if (season === 'spring' && wx !== 'storm') out.push('petal');
    if (season === 'summer') { if (P.night > 0.55 && !wet) out.push('firefly'); else if (P.sun > 0.8 && wx === 'sunny' && fx.heavy && scene !== 'home') out.push('shimmer'); }
    if (season === 'autumn') out.push('leaf');
    if (season === 'winter') out.push('snow');
    return out;
  }
  /** Extra warmth for the autumn palette (multiply tint). */
  function seasonTint(season) {
    try { season = season || getCurrentSeason(); } catch (e) { return null; }
    return season === 'autumn' ? [255, 236, 214] : season === 'winter' ? [236, 242, 255] : null;
  }
  return { palette, bucket, skyTod, phaseOf, grade, rim, glow, wind, fx, seasonKinds, seasonTint, mix, css, hex, KEYS: K };
})();

/* ============================================
   SeasonFX — one pooled particle system per view. Every kind is drawn in 1–3 batched calls:
   petals = one path of rotated ellipses per tint, leaves = one path per colour, snow = one path of discs,
   fireflies = glow sprites (≤ 14) + one core path. Counts scale with 画质 and never exceed `cap`.
   ============================================ */
class SeasonFX {
  constructor(cap = 60) { this.cap = cap; this.p = []; this.kind = null; this.t = 0; }
  /** Particles per kind at 高 (scaled by Atmos.fx.cap). */
  static target(kind, heavyWx) {
    return kind === 'snow' ? (heavyWx ? 95 : 55) : kind === 'petal' ? 28 : kind === 'leaf' ? 18 : kind === 'firefly' ? 14 : kind === 'shimmer' ? 6 : 0;
  }
  /** box: { x, y, w, h } spawn / clip region (logical px). opts: { wind, heavy, ground } */
  update(dt, kind, box, opts = {}) {
    this.t += dt;
    if (kind !== this.kind) { this.kind = kind; this.p.length = 0; }
    if (!kind) return;
    const want = Math.min(this.cap, Atmos.fx.cap(SeasonFX.target(kind, opts.heavy) * (opts.k || 1)));
    const B = box, wind = opts.wind == null ? 0.2 : opts.wind;
    while (this.p.length < want) this.p.push(this._spawn(kind, B, true));
    if (this.p.length > want) this.p.length = want;
    for (const q of this.p) {
      q.ph += dt * q.w;
      if (kind === 'snow') { q.y += q.v * dt; q.x += (Math.sin(q.ph) * 12 + wind * 40) * dt; }
      else if (kind === 'petal') { q.y += q.v * dt; q.x += (Math.sin(q.ph) * 22 + 18 + wind * 50) * dt; q.r += dt * q.spin; }
      else if (kind === 'leaf') { q.y += q.v * dt * (0.7 + 0.3 * Math.sin(q.ph * 1.3)); q.x += (Math.sin(q.ph) * 30 + wind * 60) * dt; q.r += dt * q.spin * Math.cos(q.ph); }
      else if (kind === 'firefly') { q.x += Math.cos(q.ph * 0.7 + q.s) * 14 * dt; q.y += Math.sin(q.ph) * 10 * dt; }
      else if (kind === 'shimmer') { q.y -= q.v * dt; }
      const out = q.y > B.y + B.h + 8 || q.x > B.x + B.w + 20 || q.x < B.x - 30 || q.y < B.y - 40;
      if (out || (kind === 'shimmer' && q.y < B.y + B.h * 0.2)) Object.assign(q, this._spawn(kind, B, false));
    }
  }
  _spawn(kind, B, any) {
    const r = Math.random;
    const q = { x: B.x + r() * B.w, y: any ? B.y + r() * B.h : B.y - 8 - r() * 20, v: 0, w: 0.6 + r() * 1.2, ph: r() * 6.28, r: r() * 6.28, spin: (r() - 0.5) * 3, s: 0.6 + r() * 0.8, c: Math.floor(r() * 3) };
    if (kind === 'snow') q.v = 18 + r() * 26;
    else if (kind === 'petal') { q.v = 14 + r() * 16; if (!any && r() < 0.5) { q.x = B.x - 10; q.y = B.y + r() * B.h * 0.7; } }
    else if (kind === 'leaf') { q.v = 22 + r() * 18; q.s = 0.8 + r() * 0.7; if (!any && r() < 0.4) { q.x = B.x - 14; q.y = B.y + r() * B.h * 0.6; } }
    else if (kind === 'firefly') { q.y = B.y + B.h * (0.35 + r() * 0.6); q.x = B.x + r() * B.w; q.w = 0.5 + r() * 0.8; }
    else if (kind === 'shimmer') { q.y = B.y + B.h * (0.85 + r() * 0.15); q.v = 6 + r() * 6; q.s = 30 + r() * 50; }
    return q;
  }
  /** k = overall alpha (e.g. fade at night / behind glass). */
  draw(ctx, k = 1) {
    const P = this.p, kind = this.kind; if (!kind || !P.length || k <= 0.01) return;
    ctx.save();
    if (kind === 'snow') {
      ctx.fillStyle = `rgba(250,252,255,${(0.85 * k).toFixed(3)})`; ctx.beginPath();
      for (const q of P) { ctx.moveTo(q.x + 1.6 * q.s, q.y); ctx.arc(q.x, q.y, 1.6 * q.s, 0, Math.PI * 2); }
      ctx.fill();
    } else if (kind === 'petal') {
      const cols = ['rgba(255,190,210,', 'rgba(255,222,232,'];
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = cols[c] + (0.9 * k).toFixed(3) + ')'; ctx.beginPath();
        for (let i = c; i < P.length; i += 2) { const q = P[i], fl = 0.45 + 0.55 * Math.abs(Math.sin(q.ph)); ctx.moveTo(q.x + 3.4 * q.s, q.y); ctx.ellipse(q.x, q.y, 3.4 * q.s, 2 * q.s * fl, q.r, 0, Math.PI * 2); }
        ctx.fill();
      }
    } else if (kind === 'leaf') {
      const cols = ['rgba(224,104,52,', 'rgba(240,170,60,', 'rgba(196,70,48,'];
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = cols[c] + (0.92 * k).toFixed(3) + ')'; ctx.beginPath();
        for (const q of P) {
          if (q.c !== c) continue;
          // a five-lobed maple leaf (polar star), squashed along one axis by the flutter, rotated
          const s = 4.4 * q.s, fl = 0.35 + 0.65 * Math.abs(Math.cos(q.ph)), cs = Math.cos(q.r), sn = Math.sin(q.r);
          for (let i = 0; i <= 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? s * 0.45 : s, lx = Math.cos(a) * d, ly = Math.sin(a) * d * fl;
            const px = q.x + lx * cs - ly * sn, py = q.y + lx * sn + ly * cs;
            i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.closePath();
        }
        ctx.fill();
      }
    } else if (kind === 'firefly') {
      ctx.globalCompositeOperation = 'lighter';
      const spr = Atmos.glow('200,255,140');
      for (const q of P) { const a = Math.max(0, Math.sin(q.ph * 1.7 + q.s * 4)) * k; if (a < 0.05) continue; ctx.globalAlpha = a * 0.7; ctx.drawImage(spr, q.x - 9, q.y - 9, 18, 18); }
      ctx.globalAlpha = 1; ctx.fillStyle = `rgba(240,255,190,${(0.9 * k).toFixed(3)})`; ctx.beginPath();
      for (const q of P) { if (Math.sin(q.ph * 1.7 + q.s * 4) < 0.2) continue; ctx.moveTo(q.x + 1.2, q.y); ctx.arc(q.x, q.y, 1.2, 0, Math.PI * 2); }
      ctx.fill();
    } else if (kind === 'shimmer') {
      // heat haze: faint wavy bright strands rising off the hot ground (one stroke)
      ctx.strokeStyle = `rgba(255,250,235,${(0.12 * k).toFixed(3)})`; ctx.lineWidth = 2; ctx.beginPath();
      for (const q of P) { for (let i = 0; i <= 6; i++) { const x = q.x - q.s / 2 + i * q.s / 6, y = q.y + Math.sin(this.t * 3 + i * 1.3 + q.ph) * 2; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } }
      ctx.stroke();
    }
    ctx.restore();
  }
}
