'use strict';
// AquaWorld — Fish 2.0 procedural renderer
// Spine-based fish: the pattern is painted once into a body-space texture (u = head→tail, v = dorsal→ventral),
// then drawn every frame as thin slices laid along a spine carrying a travelling swim wave,
// so stripes/spots bend with the body. Fins are separate soft polygons with phase lag.
//
// Body plans: fish (default), eel, ray (top-down manta), seahorse (upright, curled tail), slug (sea cucumber), mola.
// V3 adds opt-in features: brow (square forehead), puffer (inflation 0..1), hammer, broad bill (billW), spiny / lobed fins,
// fan pectorals, segK (extra spine segments), photophores, spotgrid / scutes patterns, hband / blob / backwash marks.
// Per frame: no gradients (except the optional halo sprite, which is cached), no getImageData, no allocation-heavy work.

const Fish2 = (() => {
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = t => t * t * (3 - 2 * t);
  const hsl = (c, dl = 0, a = 1, ds = 0) =>
    `hsla(${c.h.toFixed(1)},${clamp(c.s + ds, 0, 100).toFixed(1)}%,${clamp(c.l + dl, 0, 100).toFixed(1)}%,${a})`;

  function hexToHsl(hex) {
    const n = parseInt(String(hex || '#888888').replace(/[^0-9a-f]/gi, '').padStart(6, '8').slice(0, 6), 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0, s = 0; const l = (mx + mn) / 2;
    if (d > 0) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? ((b - r) / d + 2) : ((r - g) / d + 4);
      h *= 60;
    }
    return { h, s: s * 100, l: l * 100 };
  }
  const C = c => typeof c === 'string' ? hexToHsl(c) : c ? { h: c.h, s: c.s, l: c.l } : null;
  function lerpColor(a, b, t) { const dh = ((b.h - a.h + 540) % 360) - 180; return { h: (a.h + dh * t + 360) % 360, s: lerp(a.s, b.s, t), l: lerp(a.l, b.l, t) }; }
  function hslToRgb(c) {
    const s = c.s / 100, l = c.l / 100, k = n => (n + c.h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }

  // Deterministic RNG so a fish's pattern never changes between redraws.
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function noise2(seed) {
    const r = rng(seed), P = Array.from({ length: 256 }, () => r());
    const h = (x, y) => P[((x * 73856093) ^ (y * 19349663)) & 255];
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = sstep(x - xi), yf = sstep(y - yi);
      return lerp(lerp(h(xi, yi), h(xi + 1, yi), xf), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), xf), yf);
    };
  }

  // ── Body profiles: half-depth along s (0 = snout, 1 = tail root), [s, top, bottom] in units of half-depth ──
  const PROFILES = {
    slender:  [[0, 0, 0], [0.06, 0.4, 0.38], [0.13, 0.72, 0.68], [0.25, 0.95, 0.9], [0.5, 1, 0.95], [0.75, 0.62, 0.6], [0.92, 0.3, 0.3], [1, 0.26, 0.26]],
    standard: [[0, 0, 0], [0.07, 0.5, 0.48], [0.14, 0.78, 0.76], [0.3, 1, 1], [0.55, 0.92, 0.95], [0.8, 0.5, 0.5], [0.93, 0.28, 0.28], [1, 0.25, 0.25]],
    deep:     [[0, 0, 0], [0.08, 0.55, 0.5], [0.16, 0.85, 0.78], [0.35, 1, 1], [0.6, 0.9, 0.92], [0.82, 0.45, 0.45], [0.94, 0.22, 0.22], [1, 0.2, 0.2]],
    round:    [[0, 0, 0], [0.07, 0.56, 0.55], [0.15, 0.86, 0.86], [0.32, 1, 1.05], [0.6, 0.95, 1], [0.84, 0.55, 0.55], [0.95, 0.3, 0.3], [1, 0.27, 0.27]],
    torpedo:  [[0, 0, 0], [0.05, 0.32, 0.26], [0.15, 0.7, 0.6], [0.36, 1, 0.95], [0.6, 0.84, 0.8], [0.84, 0.36, 0.34], [0.96, 0.14, 0.14], [1, 0.13, 0.13]],
    disc:     [[0, 0, 0], [0.05, 0.5, 0.45], [0.15, 0.86, 0.8], [0.38, 1, 1], [0.62, 0.92, 0.92], [0.84, 0.52, 0.52], [0.95, 0.2, 0.2], [1, 0.17, 0.17]],
    diamond:  [[0, 0, 0], [0.06, 0.38, 0.36], [0.2, 0.75, 0.72], [0.4, 1, 1], [0.62, 0.8, 0.82], [0.84, 0.36, 0.36], [0.95, 0.2, 0.2], [1, 0.18, 0.18]],
    pointy:   [[0, 0, 0], [0.04, 0.16, 0.13], [0.1, 0.36, 0.3], [0.2, 0.75, 0.66], [0.42, 1, 1], [0.66, 0.85, 0.85], [0.86, 0.42, 0.42], [0.96, 0.2, 0.2], [1, 0.18, 0.18]],
    arched:   [[0, 0, 0], [0.06, 0.42, 0.36], [0.14, 0.72, 0.62], [0.32, 1, 0.82], [0.55, 0.95, 0.85], [0.78, 0.55, 0.5], [0.93, 0.27, 0.26], [1, 0.24, 0.24]],
    arowana:  [[0, 0, 0], [0.05, 0.3, 0.5], [0.15, 0.55, 0.86], [0.38, 0.8, 1], [0.62, 0.86, 0.95], [0.84, 0.58, 0.58], [0.95, 0.3, 0.3], [1, 0.27, 0.27]],
    flat:     [[0, 0, 0], [0.04, 0.45, 0.4], [0.12, 0.8, 0.74], [0.4, 1, 1], [0.7, 0.85, 0.85], [0.88, 0.45, 0.45], [0.96, 0.2, 0.2], [1, 0.17, 0.17]],
    angler:   [[0, 0, 0], [0.03, 0.5, 0.65], [0.12, 0.92, 1], [0.32, 1, 1], [0.56, 0.78, 0.78], [0.82, 0.38, 0.38], [0.95, 0.2, 0.2], [1, 0.18, 0.18]],
    eel:      [[0, 0, 0], [0.025, 0.55, 0.5], [0.07, 0.9, 0.85], [0.18, 1, 1], [0.6, 0.92, 0.92], [0.85, 0.62, 0.62], [0.96, 0.25, 0.25], [1, 0.04, 0.04]],
    mola:     [[0, 0, 0], [0.05, 0.55, 0.52], [0.16, 0.88, 0.86], [0.4, 1, 1], [0.7, 0.92, 0.92], [0.9, 0.74, 0.74], [1, 0.62, 0.62]],
    slug:     [[0, 0, 0], [0.04, 0.55, 0.42], [0.12, 0.86, 0.7], [0.35, 1, 0.84], [0.7, 1, 0.84], [0.9, 0.78, 0.62], [0.97, 0.5, 0.4], [1, 0, 0]],
    seahorse: [[0, 0.2, 0.2], [0.13, 0.22, 0.22], [0.18, 0.5, 0.48], [0.22, 0.74, 0.66], [0.27, 0.6, 0.5], [0.32, 0.5, 0.6], [0.4, 0.62, 0.95], [0.48, 0.66, 1], [0.56, 0.56, 0.72], [0.64, 0.42, 0.4], [0.76, 0.28, 0.28], [0.9, 0.17, 0.17], [1, 0.07, 0.07]],
    // V3 body plans
    puffer:   [[0, 0, 0], [0.05, 0.62, 0.58], [0.14, 0.9, 0.92], [0.32, 1, 1.08], [0.55, 0.9, 1], [0.76, 0.5, 0.52], [0.91, 0.27, 0.27], [1, 0.25, 0.25]],
    mahi:     [[0, 0, 0], [0.03, 0.62, 0.42], [0.1, 0.92, 0.72], [0.2, 1, 0.86], [0.4, 0.86, 0.8], [0.64, 0.6, 0.56], [0.84, 0.34, 0.33], [0.96, 0.17, 0.17], [1, 0.15, 0.15]],
    ribbon:   [[0, 0, 0], [0.012, 0.6, 0.55], [0.035, 0.95, 0.9], [0.08, 1, 1], [0.7, 0.95, 0.95], [0.9, 0.55, 0.55], [0.98, 0.15, 0.15], [1, 0.03, 0.03]],
    whale:    [[0, 0, 0], [0.02, 0.5, 0.42], [0.09, 0.8, 0.72], [0.3, 1, 0.95], [0.55, 0.9, 0.85], [0.8, 0.42, 0.4], [0.95, 0.17, 0.17], [1, 0.15, 0.15]],
    catfish:  [[0, 0, 0], [0.04, 0.55, 0.5], [0.12, 0.85, 0.85], [0.26, 1, 1], [0.5, 0.84, 0.88], [0.78, 0.55, 0.58], [0.94, 0.3, 0.3], [1, 0.27, 0.27]],
    sturgeon: [[0, 0, 0], [0.05, 0.22, 0.2], [0.14, 0.55, 0.5], [0.3, 0.95, 0.9], [0.45, 1, 0.95], [0.7, 0.66, 0.6], [0.9, 0.26, 0.24], [1, 0.18, 0.18]],
  };
  function profileAt(prof, s) {
    for (let i = 1; i < prof.length; i++) {
      if (s <= prof[i][0]) {
        const a = prof[i - 1], b = prof[i], hgap = (b[0] - a[0]) || 1, t = (s - a[0]) / hgap;
        const T = tangents(prof), t2 = t * t, t3 = t2 * t; // monotone cubic Hermite → smooth, no plateaus
        const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        let top = h00 * a[1] + h10 * hgap * T[i - 1][0] + h01 * b[1] + h11 * hgap * T[i][0];
        let bot = h00 * a[2] + h10 * hgap * T[i - 1][1] + h01 * b[2] + h11 * hgap * T[i][1];
        const s1 = prof[1][0];
        if (prof[0][1] === 0 && s < s1) { const k = Math.pow(s / s1, 0.55); top = Math.max(top, prof[1][1] * k); bot = Math.max(bot, prof[1][2] * k); } // rounded snout
        const L = prof[prof.length - 1], P = prof[prof.length - 2];
        if (L[1] === 0 && s > P[0]) { const k = Math.sqrt(Math.max(0, 1 - Math.pow((s - P[0]) / (1 - P[0]), 2))); top = P[1] * k; bot = P[2] * k; } // rounded rear (slug)
        return [top, bot];
      }
    }
    const l = prof[prof.length - 1]; return [l[1], l[2]];
  }
  const _tan = new WeakMap();
  function tangents(prof) { // Fritsch–Carlson monotone tangents, per column (top, bottom)
    let T = _tan.get(prof); if (T) return T;
    const n = prof.length; T = prof.map(() => [0, 0]);
    for (const c of [1, 2]) {
      const d = []; for (let i = 0; i < n - 1; i++) d.push((prof[i + 1][c] - prof[i][c]) / ((prof[i + 1][0] - prof[i][0]) || 1));
      for (let i = 0; i < n; i++) {
        let m = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : (d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
        if (i > 0 && i < n - 1 && d[i - 1] * d[i] > 0) { const a = m / d[i - 1], b = m / d[i], r = a * a + b * b; if (r > 9) m *= 3 / Math.sqrt(r); }
        T[i][c - 1] = m;
      }
    }
    _tan.set(prof, T); return T;
  }
  function resolveProfile(body) {
    if (Array.isArray(body)) return body;
    if (typeof body === 'string') return PROFILES[body] || PROFILES.standard;
    if (body && body.a) {
      const out = [], A = resolveProfile(body.a), B = resolveProfile(body.b);
      for (let i = 0; i <= 24; i++) { const s = i / 24, pa = profileAt(A, s), pb = profileAt(B, s); out.push([s, lerp(pa[0], pb[0], body.t), lerp(pa[1], pb[1], body.t)]); }
      out[0][1] = out[0][2] = 0;
      return out;
    }
    return PROFILES.standard;
  }

  /*
   * Phenotype: see species2.js for the full set of fields. Everything has a default here, so a bare
   * { base:'#f80' } is a valid fish. Colours may be hex strings or {h,s,l}.
   */
  const TAILS = {
    round:  [[0, -0.3], [0.45, -0.8], [0.92, -0.58], [1.04, 0], [0.92, 0.58], [0.45, 0.8], [0, 0.3]],
    square: [[0, -0.34], [0.5, -0.78], [1, -0.86, 1], [0.95, 0], [1, 0.86, 1], [0.5, 0.78], [0, 0.34]],
    fan:    [[0, -0.28], [0.42, -1.0], [0.96, -1.0], [1.12, 0], [0.96, 1.0], [0.42, 1.0], [0, 0.28]],
    fork:   [[0, -0.3], [0.5, -0.66], [1, -1, 1], [0.64, -0.42], [0.5, 0, 1], [0.64, 0.42], [1, 1, 1], [0.5, 0.66], [0, 0.3]],
    emarg:  [[0, -0.3], [0.55, -0.76], [1, -0.98, 1], [0.86, -0.42], [0.8, 0], [0.86, 0.42], [1, 0.98, 1], [0.55, 0.76], [0, 0.3]],
    lunate: [[0, -0.16], [0.38, -0.5], [1, -1.18, 1], [0.56, -0.44], [0.38, 0], [0.56, 0.44], [1, 1.18, 1], [0.38, 0.5], [0, 0.16]],
    shark:  [[0, -0.3], [0.5, -0.75], [1.05, -1.3, 1], [0.8, -0.62], [0.48, -0.05], [0.58, 0.22], [0.6, 0.62, 1], [0.34, 0.42], [0, 0.26]],
    lyre:   [[0, -0.3], [0.6, -0.7], [1.55, -1.08, 1], [0.8, -0.46], [0.56, 0], [0.8, 0.46], [1.55, 1.08, 1], [0.6, 0.7], [0, 0.3]],
    delta:  [[0, -0.22], [0.55, -0.7], [1, -1.08], [1.08, 0], [1, 1.08], [0.55, 0.7], [0, 0.22]],
    pointed:[[0, -0.7], [0.7, -0.28], [1, 0, 1], [0.7, 0.28], [0, 0.7]],
    veil:   (() => { const p = []; for (let i = 0; i <= 6; i++) { const u = i / 6; p.push([u, -(0.3 + 0.95 * u)]); } for (let i = 1; i < 8; i++) { const v = -1.25 + 2.5 * i / 8; p.push([1 + 0.12 * Math.cos(v * 1.2) + (i % 2 ? 0.06 : -0.02), v]); } for (let i = 6; i >= 0; i--) { const u = i / 6; p.push([u, 0.3 + 0.95 * u]); } return p; })(),
    clavus: (() => { const p = [[0, -1]]; for (let i = 0; i <= 10; i++) { const v = -0.95 + 1.9 * i / 10; p.push([i % 2 ? 0.3 : 0.18, v]); } p.push([0, 1]); return p; })(),
    // 腔棘鱼 three-lobed (diphycercal) tail: two broad lobes + a small fleshy middle lobe
    diphy:  [[0, -0.42], [0.42, -0.95], [0.68, -1.0], [0.74, -0.4, 1], [0.86, -0.18], [1.12, -0.12], [1.2, 0], [1.12, 0.12], [0.86, 0.18], [0.74, 0.4, 1], [0.68, 1.0], [0.42, 0.95], [0, 0.42]],
  };
  const DEFAULT_FINS = [
    { side: -1, s0: 0.3, s1: 0.68, h: 0.42, peak: 0.45, end: 0.25, sw: [0.45, 0.7] },
    { side: 1, s0: 0.58, s1: 0.82, h: 0.32, peak: 0.45, end: 0.2, sw: [0.5, 0.7] },
  ];

  function normalize(p0) {
    const p = Object.assign({}, p0);
    const q = Object.assign({ plan: 'fish', length: 110, depth: 0.42, body: 'standard', finLen: 1, finAlpha: 0.62, scales: 0.07, lateral: 0.14, gill: 0.21, counter: 1, metallic: 0, glints: 0, span: 1.3 }, p);
    q.base = C(p.base) || { h: 30, s: 80, l: 55 };
    q.second = C(p.second) || { h: (q.base.h + 180) % 360, s: 70, l: 30 };
    q.belly = C(p.belly) || { h: q.base.h, s: Math.max(0, q.base.s - 35), l: Math.min(92, q.base.l + 28) };
    q.fin = C(p.fin) || (() => { const fc = q.second.l > 35 ? lerpColor(q.base, q.second, 0.65) : q.base; return { h: fc.h, s: Math.max(fc.s, 45), l: clamp(Math.max(fc.l, 58), 0, 82) }; })();
    q.finEdge = C(p.finEdge);
    q.tailColor = C(p.tailColor);
    q.pattern = Object.assign({ type: 'none', scale: 1, intensity: 1, seed: 1, phase: 0 }, p.pattern);
    if (q.pattern.color) q.pattern.color = C(q.pattern.color);
    if (q.pattern.edge) q.pattern.edge = C(q.pattern.edge);
    q.marks = (p.marks || []).map(m => Object.assign({}, m, m.color ? { color: C(m.color) } : {}));
    q.special = Object.assign({}, p.special);
    const tail = typeof p.tail === 'string' ? { type: p.tail } : (p.tail || {});
    q.tail = Object.assign({ type: 'fork', len: 0.32, spread: 1.2, flex: 1 }, tail);
    if (q.tail.type === 'veil' && !tail.flex) q.tail.flex = 2.2;
    q.fins = (p.fins || DEFAULT_FINS.map((f, i) => Object.assign({}, f, { h: f.h * (i ? (p.anal || 1) : (p.dorsal || 1)) }))).map(f => Object.assign({ peak: 0.45, end: 0.2, sw: [0.45, 0.7], grow: true }, f, f.color ? { color: C(f.color) } : {}));
    q.pec = p.pec === null ? null : Object.assign({ s: 0.26, y: 0.3, len: 0.46, w: 0.6, droop: 0.55 }, p.pec);
    q.eye = Object.assign({ s: 0.11, y: 0.3, r: 0.085, count: 1 }, p.eye);
    q.eye.color = C(q.eye.color) || { h: 45, s: 60, l: 60 };
    q.mouth = Object.assign({ type: 'normal', y: 0.12, size: 1 }, p.mouth);
    q.swim = Object.assign({ amp: 0.055, freq: 5.5, k: 1.1, env0: 0.06, envP: 2 }, typeof p.swim === 'object' ? p.swim : {});
    if (typeof p.swim === 'number') q.swimK = p.swim;
    if (q.special.albino) {
      q.base = { h: q.base.h, s: 28, l: 88 }; q.second = { h: (q.second.h + 0) % 360, s: 55, l: 78 }; q.belly = { h: 350, s: 18, l: 95 };
      q.fin = { h: q.base.h, s: 35, l: 88 }; q.finEdge = q.finEdge ? { h: 0, s: 40, l: 82 } : null; q.tailColor = null;
      q.eye.color = { h: 355, s: 85, l: 50 }; q.pattern.intensity *= 0.35; q.marks = q.marks.map(m => Object.assign({}, m, { alpha: (m.alpha || 1) * 0.3 }));
    }
    q.profile = resolveProfile(q.body);
    return q;
  }

  // ── Texture painting (body space) ──
  function silhouette(g, m) {
    const { TW, mid, hhK } = m, N = 64;
    g.beginPath();
    for (let i = 0; i <= N; i++) g.lineTo((1 - i / N) * TW, mid - m.top[i] * hhK);
    for (let i = N; i >= 0; i--) g.lineTo((1 - i / N) * TW, mid + m.bot[i] * hhK);
    g.closePath();
  }

  function paintPattern(g, m, P, ph) {
    const { TW, TH, mid, hhK } = m, r = rng(P.seed), n = noise2(P.seed * 7 + 3), sc = clamp(P.scale, 0.3, 2.4);
    const pc = P.color || ph.second, A = clamp(P.intensity, 0, 1) * (P.alpha || 1);
    const col = (dl = 0, a = 1) => hsl(pc, dl, a * A);
    const X = s => (1 - s) * TW, ph0 = P.phase || 0;
    const bar = (cx, w, y0, y1, k, bulge = 0) => {
      g.beginPath();
      const jit = P.jitter ?? 0.9;
      for (let y = y0; y <= y1; y += 3) { const b = bulge * Math.sin(Math.PI * (y - y0) / (y1 - y0 || 1)); g.lineTo(cx + b + (n(k * 3, y / 14) - 0.5) * w * jit - w / 2, y); }
      for (let y = y1; y >= y0; y -= 3) { const b = bulge * Math.sin(Math.PI * (y - y0) / (y1 - y0 || 1)); g.lineTo(cx + b + (n(k * 3 + 1, y / 14) - 0.5) * w * jit + w / 2, y); }
      g.closePath();
    };
    g.save();
    switch (P.type) {
      case 'vbars': { // 竖条：沿身体的竖向色带，边缘有机抖动
        const count = P.count || Math.round(lerp(3, 8, 1 - (sc - 0.4) / 1.8));
        const s0 = P.from ?? 0.14, s1 = P.to ?? 0.92;
        for (let i = 0; i < count; i++) {
          const cx = X(s0 + (s1 - s0) * (i + 0.5 + ph0 * 0.35) / count), w = TW * (s1 - s0) / count * (P.width || 0.38) * (0.8 + r() * 0.4);
          let y0 = P.taper ? mid - m.maxTop * hhK : 0, y1 = P.taper ? mid + hhK * P.taper : TH;
          if (P.v0 != null) y0 = mid + P.v0 * hhK; // V3: limit bars to a band (e.g. tuna belly lines)
          if (P.v1 != null) y1 = mid + P.v1 * hhK;
          if (P.edge) { bar(cx, w + TW * 0.022, y0, y1, i); g.fillStyle = hsl(P.edge, 0, A); g.fill(); }
          bar(cx, w, y0, y1, i); g.fillStyle = col(0, 0.92); g.fill();
        }
        break;
      }
      case 'bands': { // 指定位置的色带（小丑鱼、虎皮鱼）
        (P.bands || []).forEach((b, i) => {
          const cx = X(b[0] + ph0 * 0.012), w = TW * b[1] * (0.92 + r() * 0.16), bulge = (b[2] || 0) * TW;
          const y0 = b[3] != null ? mid - b[3] * hhK : 0, y1 = b[4] != null ? mid + b[4] * hhK : TH;
          if (P.edge) { bar(cx, w + TW * (P.edgeW || 0.024), y0, y1, i, bulge); g.fillStyle = hsl(P.edge, 0, A); g.fill(); }
          bar(cx, w, y0, y1, i, bulge); g.fillStyle = col(0, 0.96); g.fill();
        });
        break;
      }
      case 'saddles': { // 背部鞍斑（弓箭鱼）
        const count = P.count || 5;
        for (let i = 0; i < count; i++) {
          const s = (P.from ?? 0.15) + ((P.to ?? 0.88) - (P.from ?? 0.15)) * (i + 0.5 + ph0 * 0.2) / count, cx = X(s), w = TW * 0.07 * sc * (0.85 + r() * 0.3);
          const depth = hhK * (0.55 + r() * 0.45) * (i % 2 ? 0.75 : 1);
          g.beginPath(); g.ellipse(cx, mid - m.maxTop * hhK * 0.95, w, depth + hhK * 0.4, 0, 0, TAU); g.fillStyle = col(0, 0.9); g.fill();
        }
        break;
      }
      case 'hstripe': {
        const count = P.count || Math.round(lerp(2, 5, 1 - (sc - 0.4) / 1.8));
        for (let i = 0; i < count; i++) {
          const cy = mid + hhK * (-0.6 + 1.2 * (i + 0.5) / count), w = hhK * 0.16 * (sc * 0.8 + 0.4);
          g.beginPath();
          for (let x = 0; x <= TW; x += 3) g.lineTo(x, cy + (n(x / 22, i * 5) - 0.5) * w - w / 2);
          for (let x = TW; x >= 0; x -= 3) g.lineTo(x, cy + (n(x / 22, i * 5 + 2) - 0.5) * w + w / 2);
          g.fillStyle = col(0, 0.9); g.fill();
        }
        break;
      }
      case 'spots': { // 斑点
        const count = P.count || Math.round(lerp(70, 14, (sc - 0.3) / 2.1));
        let yTop = mid - m.maxTop * hhK, yr = (P.region === 'top' ? 0.55 : 1) * (m.maxTop + m.maxBot) * hhK;
        if (P.region === 'mid') { yTop = mid - m.maxTop * hhK * 0.75; yr = (m.maxTop * 0.75 + m.maxBot * 0.35) * hhK; } // V3: flanks only
        else if (P.region === 'bottom') { yTop = mid; yr = m.maxBot * hhK; }
        for (let i = 0; i < count; i++) {
          const x = TW * (0.04 + r() * 0.92), y = yTop + yr * (0.08 + r() * 0.84), rad = hhK * 0.09 * sc * (0.55 + r() * 0.9);
          g.beginPath(); g.ellipse(x, y, rad * 1.15, rad, r() * 3, 0, TAU); g.fillStyle = col(r() * 10 - 5, 0.95); g.fill();
        }
        break;
      }
      case 'pearl': { // 珍珠点（花罗汉）
        const count = P.count || 60;
        for (let i = 0; i < count; i++) {
          const x = TW * (0.06 + r() * 0.8), y = mid + hhK * (-0.85 + r() * 1.5), rad = hhK * 0.045 * sc * (0.6 + r() * 0.8);
          g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fillStyle = col(0, 0.75 + r() * 0.25); g.fill();
        }
        break;
      }
      case 'mottle': { // 云斑（海鳗、比目鱼、翻车鱼）
        const count = P.count || 40;
        for (let i = 0; i < count; i++) {
          const cx = r() * TW, cy = mid + hhK * (-1 + r() * 2), R = hhK * (0.12 + r() * 0.2) * sc, k = 12;
          g.beginPath();
          for (let j = 0; j <= k; j++) { const a = j / k * TAU, rr = R * (0.6 + n(i * 9 + Math.cos(a) * 1.5, Math.sin(a) * 1.5) * 0.8); g.lineTo(cx + Math.cos(a) * rr * 1.3, cy + Math.sin(a) * rr); }
          g.fillStyle = i % 3 === 2 && P.light ? hsl(C(P.light), 0, 0.55 * A) : col(r() * 8 - 4, 0.55 + r() * 0.35); g.fill();
        }
        break;
      }
      case 'calico': { // 花斑：两三色不规则大色块
        const blobs = P.count || Math.round(lerp(10, 4, (sc - 0.4) / 1.8));
        const colors = [col(0, 0.96), hsl(P.third ? C(P.third) : { h: 0, s: 0, l: 12 }, 0, 0.9 * A), col(0, 0.96)];
        for (let i = 0; i < blobs; i++) {
          const cx = TW * (0.08 + r() * 0.86), cy = mid + hhK * (-0.95 + r() * 1.3), R = hhK * (0.32 + r() * 0.42) * sc, k = 18;
          g.beginPath();
          for (let j = 0; j <= k; j++) { const a = j / k * TAU, rr = R * (0.6 + n(i * 9 + Math.cos(a) * 1.5, Math.sin(a) * 1.5) * 0.8); g.lineTo(cx + Math.cos(a) * rr * 1.5, cy + Math.sin(a) * rr); }
          g.fillStyle = colors[i % 3]; g.fill();
        }
        break;
      }
      case 'marble': { // 大理石：流动的波纹（构建时一次性计算）
        const img = g.getImageData(0, 0, TW, TH), d = img.data, f = 0.07 / sc / (m.K || 1), c = hslToRgb(pc), seedOff = ph0 * 6;
        for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
          const i = (y * TW + x) * 4; if (d[i + 3] === 0) continue;
          const v = Math.sin(x * f + n(x / (26 * m.K), y / (26 * m.K)) * 7 + y * f * 0.55 + seedOff);
          const a = clamp((v - 0.1) * 2.4, 0, 1) * A;
          d[i] = lerp(d[i], c[0], a); d[i + 1] = lerp(d[i + 1], c[1], a); d[i + 2] = lerp(d[i + 2], c[2], a);
        }
        g.putImageData(img, 0, 0);
        break;
      }
      case 'gradient': { // 渐变：头到尾换色
        const gr = g.createLinearGradient(TW, 0, 0, 0);
        gr.addColorStop(0, hsl(pc, 0, 0)); gr.addColorStop(0.4 - ph0 * 0.1, hsl(pc, 0, 0.5 * A)); gr.addColorStop(1, hsl(pc, 4, 0.95 * A));
        g.fillStyle = gr; g.fillRect(0, 0, TW, TH);
        break;
      }
      case 'reticulate': { // 网纹：大鳞片网格
        const cell = hhK * 0.36 * sc;
        g.lineWidth = cell * 0.16;
        for (let row = 0, y = mid - m.maxTop * hhK; y < TH + cell; y += cell * 0.72, row++) {
          const off = (row % 2) * cell / 2;
          for (let x = -cell + off; x < TW * 0.86; x += cell) {
            g.beginPath(); g.arc(x, y, cell * 0.56, 0.12 * Math.PI, 0.88 * Math.PI); g.strokeStyle = col(-4, 0.8); g.stroke();
            if (P.shine) { g.beginPath(); g.arc(x, y - cell * 0.1, cell * 0.4, 0.3 * Math.PI, 0.7 * Math.PI); g.strokeStyle = hsl(C(P.shine), 0, 0.35 * A); g.stroke(); }
          }
        }
        break;
      }
      case 'rings': { // 骨环（海马）
        const count = P.count || 26;
        g.lineWidth = Math.max(1, TW / count * 0.16);
        g.strokeStyle = col(0, 0.55);
        for (let i = 1; i < count; i++) { const x = TW * i / count; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + TW * 0.004, TH); g.stroke(); }
        for (let i = 0; i < count * 1.5; i++) { g.beginPath(); g.arc(r() * TW, mid + hhK * (-0.8 + r() * 1.6), hhK * 0.07 * (0.5 + r()), 0, TAU); g.fillStyle = col(10, 0.6); g.fill(); }
        break;
      }
      case 'flowerline': { // 花罗汉“珠线”：体侧中线黑斑
        const count = P.count || 7;
        for (let i = 0; i < count; i++) {
          const s = 0.3 + 0.55 * (i + ph0 * 0.3) / count, R = hhK * (0.2 + r() * 0.12) * sc;
          g.beginPath(); g.ellipse(X(s), mid - hhK * 0.05 + (r() - 0.5) * hhK * 0.2, R * 1.2, R, 0, 0, TAU); g.fillStyle = col(0, 0.88); g.fill();
        }
        break;
      }
      case 'spotgrid': { // V3 鲸鲨：浅色竖纹 + 纵脊之间排成棋盘的白斑
        const cols = P.count || 24, rows = P.rows || 7, s0 = P.from ?? 0.04, s1 = P.to ?? 0.96;
        const vTop = -m.maxTop * 0.92, vBot = P.vBot ?? 0.45, cw = TW * (s1 - s0) / cols;
        g.strokeStyle = col(0, 0.32); g.lineWidth = Math.max(1, cw * 0.09);
        for (let i = 0; i <= cols; i++) { // faint vertical bars between spot columns
          const x = X(s0 + (s1 - s0) * i / cols); g.beginPath(); g.moveTo(x + (n(i, 0) - 0.5) * cw * 0.3, mid + vTop * hhK); g.lineTo(x + (n(i, 3) - 0.5) * cw * 0.3, mid + vBot * hhK); g.stroke();
        }
        g.lineWidth = Math.max(1, hhK * 0.035); g.strokeStyle = col(0, 0.4);
        for (const v of P.ridges || [-0.62, -0.3]) { g.beginPath(); g.moveTo(X(0.12), mid + v * hhK * 0.92); g.quadraticCurveTo(X(0.5), mid + v * hhK * 1.05, X(0.97), mid + v * hhK * 0.45); g.stroke(); }
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const s = s0 + (s1 - s0) * (i + 0.5 + (j % 2) * 0.25) / cols, v = vTop + (vBot - vTop) * (j + 0.5) / rows;
          const head = s < 0.18 ? 0.6 : 1, rad = Math.min(cw * 0.3, hhK * 0.11) * sc * head * (0.75 + r() * 0.5);
          g.beginPath(); g.arc(X(s) + (r() - 0.5) * cw * 0.2, mid + v * hhK + (r() - 0.5) * hhK * 0.06, rad, 0, TAU); g.fillStyle = col(0, 0.92); g.fill();
          if (head < 1) { g.beginPath(); g.arc(X(s + 0.5 / cols / 2), mid + (v + 0.5 / rows) * hhK, rad * 0.8, 0, TAU); g.fill(); } // denser freckles on the head
        }
        break;
      }
      case 'scutes': { // V3 中华鲟：几列骨板
        const count = P.count || 13;
        for (const v of P.rows || [-0.88, -0.15, 0.62]) {
          for (let i = 0; i < count; i++) {
            const s = (P.from ?? 0.2) + ((P.to ?? 0.86) - (P.from ?? 0.2)) * i / (count - 1), ti = Math.round(s * 64);
            const vv = v < -0.5 ? -m.top[ti] * 0.86 : v > 0.5 ? m.bot[ti] * 0.7 : v;
            const w = TW * 0.017 * sc, h = hhK * 0.11 * sc * (1 - s * 0.35);
            const x = X(s), y = mid + vv * hhK;
            g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.closePath();
            g.fillStyle = col(0, 0.9); g.fill(); g.strokeStyle = hsl(ph.belly, 0, 0.55 * A); g.lineWidth = Math.max(1, w * 0.25); g.stroke();
          }
        }
        break;
      }
    }
    g.restore();
  }

  function paintMark(g, m, k, ph) {
    const { TW, TH, mid, hhK } = m, X = s => (1 - s) * TW, a = k.alpha ?? 1;
    const c = k.color || ph.second;
    g.save();
    switch (k.type) {
      case 'eyebar': { // 过眼黑带（蝴蝶鱼、神仙鱼）
        const cx = X(k.s ?? ph.eye.s), w = TW * (k.w || 0.06);
        if (k.edge) { g.fillStyle = hsl(C(k.edge), 0, 0.9 * a); g.fillRect(cx - w / 2 - TW * 0.012, 0, w + TW * 0.024, TH); }
        g.fillStyle = hsl(c, 0, 0.95 * a); g.beginPath(); g.moveTo(cx - w * 0.4, 0); g.lineTo(cx + w * 0.6, 0); g.lineTo(cx + w * 0.45, TH); g.lineTo(cx - w * 0.55, TH); g.fill();
        break;
      }
      case 'ocellus': { // 假眼斑
        const cx = X(k.s), cy = mid + (k.v ?? -0.45) * hhK, R = hhK * (k.r || 0.16);
        g.beginPath(); g.arc(cx, cy, R * 1.45, 0, TAU); g.fillStyle = `rgba(255,255,255,${0.85 * a})`; g.fill();
        g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = hsl(c, 0, a); g.fill();
        break;
      }
      case 'tang': { // 蓝唐“调色板”黑纹
        g.fillStyle = hsl(c, 0, 0.95 * a);
        g.beginPath(); g.moveTo(X(0.12), mid - hhK * 0.15);
        g.bezierCurveTo(X(0.25), mid - hhK * 1.25, X(0.6), mid - hhK * 1.1, X(0.98), mid - hhK * 0.2);
        g.lineTo(X(0.98), mid + hhK * 0.1);
        g.bezierCurveTo(X(0.75), mid - hhK * 0.1, X(0.6), mid + hhK * 0.55, X(0.42), mid + hhK * 0.35);
        g.bezierCurveTo(X(0.3), mid + hhK * 0.15, X(0.18), mid + hhK * 0.3, X(0.12), mid - hhK * 0.15);
        g.fill();
        g.fillStyle = hsl(ph.base, 6, a); // inner pale loop
        g.beginPath(); g.ellipse(X(0.42), mid - hhK * 0.28, TW * 0.12, hhK * 0.22, -0.12, 0, TAU); g.fill();
        break;
      }
      case 'gillslits': {
        g.strokeStyle = hsl(ph.base, -22, 0.55 * a); g.lineWidth = Math.max(1, TW * 0.005);
        for (let i = 0; i < 5; i++) { const x = X(0.2 + i * 0.022); g.beginPath(); g.moveTo(x, mid - hhK * 0.35); g.quadraticCurveTo(x - TW * 0.006, mid, x, mid + hhK * 0.3); g.stroke(); }
        break;
      }
      case 'head': { // 头部色（虎皮鱼红吻、花罗汉红头）
        const gr = g.createLinearGradient(X(0), 0, X(k.to || 0.2), 0);
        gr.addColorStop(0, hsl(c, 0, 0.85 * a)); gr.addColorStop(0.6, hsl(c, 0, 0.55 * a)); gr.addColorStop(1, hsl(c, 0, 0));
        g.fillStyle = gr; g.fillRect(X(k.to || 0.2), 0, TW - X(k.to || 0.2), (k.top ? mid : TH));
        break;
      }
      case 'peduncle': { // 尾柄色斑
        g.fillStyle = hsl(c, 0, 0.9 * a); g.fillRect(0, 0, X(k.s || 0.9), TH);
        break;
      }
      case 'belly': { // 腹部色带
        const gr = g.createLinearGradient(0, mid, 0, mid + m.maxBot * hhK);
        gr.addColorStop(0, hsl(c, 0, 0)); gr.addColorStop(0.5, hsl(c, 0, 0.7 * a)); gr.addColorStop(1, hsl(c, 0, 0.9 * a));
        g.fillStyle = gr; g.fillRect(X(k.to ?? 0.75), mid, TW, TH);
        break;
      }
      case 'lateralDots': { // 侧线光点
        for (let i = 0; i < (k.count || 10); i++) { const s = 0.2 + 0.65 * i / (k.count || 10); g.beginPath(); g.arc(X(s), mid + hhK * 0.05, hhK * 0.06, 0, TAU); g.fillStyle = hsl(c, 0, 0.9 * a); g.fill(); }
        break;
      }
      case 'shoulder': { // 蝠鲼肩部白斑（俯视）
        g.fillStyle = hsl(c, 0, 0.85 * a);
        for (const sgn of [-1, 1]) {
          g.beginPath(); g.moveTo(TW * 0.82, mid + sgn * TH * 0.08);
          g.quadraticCurveTo(TW * 0.62, mid + sgn * TH * 0.42, TW * 0.5, mid + sgn * TH * 0.3);
          g.quadraticCurveTo(TW * 0.62, mid + sgn * TH * 0.2, TW * 0.82, mid + sgn * TH * 0.08); g.fill();
        }
        break;
      }
      // ── V3 marks ──
      case 'hband': { // 纵向色带（霓虹灯鱼蓝线、黄鳍金枪鱼金线、虹鳟粉带）, feathered at both ends
        const xa = X(k.s1 ?? 0.9), xb = X(k.s0 ?? 0.1), f = k.feather ?? 0.18, wave = (k.wave || 0) * hhK;
        const gr = g.createLinearGradient(xa, 0, xb, 0);
        gr.addColorStop(0, hsl(c, 0, 0)); gr.addColorStop(f, hsl(c, 0, 0.95 * a)); gr.addColorStop(1 - f * 0.5, hsl(c, 0, 0.95 * a)); gr.addColorStop(1, hsl(c, 0, k.headFade ? 0 : 0.6 * a));
        g.beginPath();
        for (let i = 0; i <= 24; i++) { const x = lerp(xa, xb, i / 24); g.lineTo(x, mid + (k.v0 ?? -0.3) * hhK * lerp(k.taper ?? 1, 1, i / 24) + Math.sin(i * 0.9) * wave); }
        for (let i = 24; i >= 0; i--) { const x = lerp(xa, xb, i / 24); g.lineTo(x, mid + (k.v1 ?? -0.1) * hhK * lerp(k.taper ?? 1, 1, i / 24) + Math.sin(i * 0.9 + 1) * wave); }
        g.closePath(); g.fillStyle = gr;
        if (k.blur) g.filter = `blur(${(k.blur * hhK).toFixed(1)}px)`; // soft edges (build time only; ignored where unsupported)
        g.fill(); g.filter = 'none';
        break;
      }
      case 'blob': { // 单个色块（炮弹鱼白斑、黄金吊尾柄白棘…）
        g.beginPath(); g.ellipse(X(k.s), mid + (k.v || 0) * hhK, (k.rx || 0.2) * hhK, (k.ry || k.rx || 0.2) * hhK, k.rot || 0, 0, TAU);
        g.fillStyle = hsl(c, 0, a); g.fill();
        if (k.ring) { g.lineWidth = hhK * k.ring; g.strokeStyle = hsl(C(k.ringColor) || { h: 0, s: 0, l: 100 }, 0, a); g.stroke(); }
        break;
      }
      case 'backwash': { // 背部色晕（鬼头刀蓝绿背），可从头到尾换色
        const strips = k.color2 ? 10 : 1, c2 = C(k.color2) || c, yb = mid + (k.v ?? 0) * hhK, yt = mid - m.maxTop * hhK;
        for (let i = 0; i < strips; i++) {
          const cc = lerpColor(c, c2, strips > 1 ? i / (strips - 1) : 0), x1 = Math.round(TW * (1 - i / strips)), x0 = Math.round(TW * (1 - (i + 1) / strips));
          const gr = g.createLinearGradient(0, yt, 0, yb);
          gr.addColorStop(0, hsl(cc, 0, a)); gr.addColorStop(0.55, hsl(cc, 0, 0.75 * a)); gr.addColorStop(1, hsl(cc, 0, 0));
          g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, yb); // integer, non-overlapping strips (no seams)
        }
        break;
      }
      case 'facelines': { // 头部细线（苏眉眼后纹、鳜鱼过眼纹）
        g.strokeStyle = hsl(c, 0, 0.9 * a); g.lineWidth = Math.max(1, hhK * (k.w || 0.05)); g.lineCap = 'round';
        for (const L of k.lines || []) { g.beginPath(); g.moveTo(X(L[0]), mid + L[1] * hhK); g.quadraticCurveTo(X((L[0] + L[2]) / 2), mid + ((L[1] + L[3]) / 2 + (L[4] || 0)) * hhK, X(L[2]), mid + L[3] * hhK); g.stroke(); }
        break;
      }
      case 'photo': { // 发光点（灯笼鱼），烘焙进纹理；运行时另加光晕
        const gc = { h: k.hue ?? 190, s: 100, l: 70 };
        for (const row of k.rows || []) for (let i = 0; i < row[1]; i++) {
          const s = row[1] > 1 ? lerp(row[2], row[3], i / (row[1] - 1)) : row[2], R = hhK * (k.r || 0.08);
          g.beginPath(); g.arc(X(s), mid + row[0] * hhK, R * 1.5, 0, TAU); g.fillStyle = 'rgba(10,20,40,0.55)'; g.fill();
          g.beginPath(); g.arc(X(s), mid + row[0] * hhK, R, 0, TAU); g.fillStyle = hsl(gc, 0, 0.95 * a); g.fill();
        }
        break;
      }
    }
    g.restore();
  }

  function softRim(g, m, strength = 1) { // stacked strokes = soft inner shadow, no ctx.filter needed
    for (let j = 0; j < 8; j++) {
      g.lineWidth = m.hhK * (0.64 - j * 0.075); g.strokeStyle = `rgba(0,10,25,${0.028 * strength})`;
      silhouette(g, m); g.stroke();
    }
  }

  function paintBody(m) {
    const ph = m.ph, { TW, TH, mid, hhK } = m;
    const tex = document.createElement('canvas'); tex.width = TW; tex.height = TH;
    const g = tex.getContext('2d', { willReadFrequently: ph.pattern.type === 'marble' });
    silhouette(g, m); g.save(); g.clip();
    // 1. Countershading: darker back, pale belly.
    const y0 = mid - m.maxTop * hhK, y1 = mid + m.maxBot * hhK, P = y => clamp((y - y0) / (y1 - y0), 0, 1);
    const cs = g.createLinearGradient(0, y0, 0, y1), k = ph.counter;
    cs.addColorStop(0, hsl(ph.base, -16 * k, 1, 6)); cs.addColorStop(P(mid - hhK * 0.3), hsl(ph.base));
    if (ph.counterSharp) { cs.addColorStop(P(mid + hhK * 0.05), hsl(ph.base, 4)); cs.addColorStop(P(mid + hhK * 0.28), hsl(ph.belly)); }
    else { cs.addColorStop(P(mid + hhK * 0.25), hsl(ph.base, 5)); }
    cs.addColorStop(1, hsl(ph.belly));
    g.fillStyle = cs; g.fillRect(0, 0, TW, TH);
    // 2. Pattern + species marks.
    paintPattern(g, m, ph.pattern, ph);
    if (ph.pattern2) paintPattern(g, m, Object.assign({ scale: 1, intensity: 1, seed: ph.pattern.seed + 17, phase: 0 }, ph.pattern2, ph.pattern2.color ? { color: C(ph.pattern2.color) } : {}), ph);
    ph.marks.forEach(k => paintMark(g, m, k, ph));
    if (ph.special.melanistic) { g.fillStyle = 'rgba(8,10,16,0.18)'; g.fillRect(0, 0, TW, TH); }
    // 3. Fine scale texture (very subtle).
    if (ph.scales > 0) {
      g.globalAlpha = ph.scales; g.strokeStyle = '#000'; g.lineWidth = Math.max(0.7, m.K * 0.5);
      const sc = hhK * 0.16;
      for (let row = 0, y = y0 + sc * 0.5; y < y1; y += sc * 0.8, row++) {
        for (let x = (row % 2) * sc / 2; x < TW * 0.8; x += sc) {
          const ti = Math.round(clamp(1 - x / TW, 0, 1) * 64), yt = mid - m.top[ti] * hhK, yb = mid + m.bot[ti] * hhK;
          if (y - yt < sc * 1.1 || yb - y < sc * 1.3) continue; // keep the silhouette edge clean
          g.beginPath(); g.arc(x, y, sc * 0.5, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
        }
      }
      g.globalAlpha = 1;
    }
    // 4. Lateral line.
    if (ph.lateral > 0) {
      g.strokeStyle = `rgba(255,255,255,${ph.lateral})`; g.lineWidth = Math.max(1, hhK * 0.035);
      g.beginPath(); g.moveTo(TW * 0.8, mid - hhK * 0.35); g.quadraticCurveTo(TW * 0.45, mid - hhK * 0.42, TW * 0.04, mid); g.stroke();
    }
    // 5. Gill cover.
    if (ph.gill) {
      const gx = (1 - ph.gill) * TW, top = m.top[Math.round(ph.gill * 64)], bot = m.bot[Math.round(ph.gill * 64)];
      g.strokeStyle = hsl(ph.base, -28, 0.42); g.lineWidth = Math.max(1, hhK * 0.05);
      g.beginPath(); g.ellipse(gx + TW * 0.04, mid + hhK * (bot - top) * 0.25, TW * 0.04, hhK * (top + bot) * 0.36, 0, -Math.PI / 2, Math.PI / 2, true); g.stroke();
    }
    // 6. Specials baked into the texture.
    const S = ph.special;
    if (S.iridescent) { // rainbow interference sheen
      const ir = g.createLinearGradient(TW, y0, 0, y1);
      const h0 = (ph.base.h + (ph.pattern.phase || 0) * 90) % 360;
      for (let i = 0; i <= 5; i++) ir.addColorStop(i / 5, `hsla(${(h0 + i * 60) % 360},90%,62%,0.42)`);
      g.globalCompositeOperation = 'overlay'; g.fillStyle = ir; g.fillRect(0, 0, TW, TH); g.globalCompositeOperation = 'source-over';
    }
    if (ph.metallic > 0 || S.iridescent) { // bright longitudinal sheen band
      const mb = g.createLinearGradient(0, mid - hhK * 0.7, 0, mid + hhK * 0.3), a = Math.max(ph.metallic, S.iridescent ? 0.35 : 0);
      mb.addColorStop(0, 'rgba(255,255,255,0)'); mb.addColorStop(0.5, `rgba(255,250,235,${0.4 * a})`); mb.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = mb; g.fillRect(0, 0, TW, TH);
    }
    if (S.glow) { // photophores along the lateral line
      const gc = { h: S.glowHue ?? 175, s: 100, l: 72 };
      for (let i = 0; i < 9; i++) { const s = 0.22 + 0.62 * i / 8; g.beginPath(); g.arc((1 - s) * TW, mid + hhK * 0.12, hhK * 0.07, 0, TAU); g.fillStyle = hsl(gc, 0, 0.85); g.fill(); }
    }
    if (S.ghost) { // 透骨：pale glassy body + visible skeleton (painted, so it bends with the swim)
      g.fillStyle = 'rgba(225,240,250,0.55)'; g.fillRect(0, 0, TW, TH);
      g.strokeStyle = 'rgba(70,95,120,0.5)'; g.lineWidth = Math.max(1.2, hhK * 0.06);
      g.beginPath(); g.moveTo(TW * 0.86, mid - hhK * 0.05); g.quadraticCurveTo(TW * 0.5, mid - hhK * 0.15, TW * 0.02, mid); g.stroke();
      g.lineWidth = Math.max(0.8, hhK * 0.03);
      for (let i = 0; i < 14; i++) {
        const s = 0.22 + i * 0.052, x = (1 - s) * TW, ti = Math.round(s * 64);
        g.beginPath(); g.moveTo(x - TW * 0.03, mid - m.top[ti] * hhK * 0.8); g.quadraticCurveTo(x + TW * 0.01, mid - hhK * 0.2, x, mid - hhK * 0.08);
        g.quadraticCurveTo(x + TW * 0.01, mid + hhK * 0.2, x - TW * 0.03, mid + m.bot[ti] * hhK * (s < 0.55 ? 0.7 : 0.75)); g.stroke();
      }
      g.fillStyle = 'rgba(160,60,70,0.25)'; g.beginPath(); g.ellipse(TW * 0.68, mid + hhK * 0.3, TW * 0.1, hhK * 0.3, 0, 0, TAU); g.fill(); // organs
      g.beginPath(); g.ellipse(TW * 0.86, mid - hhK * 0.15, TW * 0.05, hhK * 0.35, 0, 0, TAU); g.strokeStyle = 'rgba(70,95,120,0.35)'; g.stroke(); // skull
    }
    // 7. Soft volume: inner rim shadow + gentle top-front sheen.
    softRim(g, m, ph.plan === 'slug' ? 1.6 : 1);
    const sh = g.createRadialGradient(TW * 0.7, mid - hhK * 0.45, 0, TW * 0.7, mid - hhK * 0.45, hhK * 1.4);
    sh.addColorStop(0, `rgba(255,255,255,${0.13 + ph.metallic * 0.25})`); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, 0, TW, TH);
    g.restore();
    // 8. Outline for legibility on busy backgrounds (thicker when small).
    g.strokeStyle = hsl(ph.base, -38, 0.6); g.lineWidth = m.outlineTex; silhouette(g, m); g.stroke();
    return tex;
  }

  // ── Ray (manta) body: painted top-down ──
  const RAY_OUTLINE = [[1, 0], [1.03, -0.05], [1.08, -0.1], [1.05, -0.15], [0.98, -0.16], [0.9, -0.24], [0.72, -0.56], [0.52, -0.88], [0.4, -1, 1], [0.37, -0.9], [0.3, -0.56], [0.18, -0.3], [0.07, -0.15], [0, -0.06], [0, 0]];
  // V4-C 蓝点魟: a round stingray disc (rayShape: 'disc') instead of the manta's pointed wings
  const RAY_DISC = [[1.02, 0], [1.0, -0.22], [0.95, -0.46], [0.86, -0.7], [0.72, -0.88], [0.54, -0.99], [0.38, -0.97], [0.22, -0.82], [0.1, -0.55], [0.03, -0.25], [0, 0]];
  function rayPath(g, TW, TH, shape) {
    const O = shape === 'disc' ? RAY_DISC : RAY_OUTLINE; // V4-C
    const pts = O.concat(O.slice(0, -1).reverse().map(p => [p[0], -p[1], p[2]]));
    g.beginPath(); pts.forEach(p => g.lineTo(p[0] / 1.08 * TW, TH / 2 + p[1] * TH / 2)); g.closePath();
  }
  function paintRay(m) {
    const ph = m.ph, { TW, TH } = m;
    const tex = document.createElement('canvas'); tex.width = TW; tex.height = TH;
    const g = tex.getContext('2d');
    rayPath(g, TW, TH, ph.rayShape); g.save(); g.clip();
    g.save(); g.translate(TW * 0.55, TH / 2); g.scale(1, TH / TW);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, TW * 0.7);
    rg.addColorStop(0, hsl(ph.base, 10)); rg.addColorStop(0.6, hsl(ph.base)); rg.addColorStop(1, hsl(ph.base, -10));
    g.fillStyle = rg; g.fillRect(-TW, -TW, TW * 2, TW * 2); g.restore();
    const mm = { TW, TH, mid: TH / 2, hhK: TH / 2, maxTop: 1, maxBot: 1, K: m.K };
    paintPattern(g, mm, ph.pattern, ph);
    ph.marks.forEach(k => paintMark(g, mm, k, ph));
    if (ph.special.iridescent) { const ir = g.createLinearGradient(0, 0, TW, TH); for (let i = 0; i <= 4; i++) ir.addColorStop(i / 4, `hsla(${(ph.base.h + i * 70) % 360},90%,60%,0.4)`); g.globalCompositeOperation = 'overlay'; g.fillStyle = ir; g.fillRect(0, 0, TW, TH); g.globalCompositeOperation = 'source-over'; }
    if (ph.special.ghost) { g.fillStyle = 'rgba(225,240,250,0.5)'; g.fillRect(0, 0, TW, TH); }
    // spine ridge
    g.strokeStyle = hsl(ph.base, 12, 0.35); g.lineWidth = TH * 0.03; g.beginPath(); g.moveTo(TW * 0.05, TH / 2); g.lineTo(TW * 0.85, TH / 2); g.stroke();
    for (let j = 0; j < 4; j++) { g.lineWidth = TH * (0.12 - j * 0.025); g.strokeStyle = 'rgba(0,10,25,0.06)'; rayPath(g, TW, TH, ph.rayShape); g.stroke(); }
    g.restore();
    g.strokeStyle = hsl(ph.base, -30, 0.6); g.lineWidth = m.outlineTex; rayPath(g, TW, TH, ph.rayShape); g.stroke();
    return tex;
  }

  // ── Seahorse path (unit: body height), smoothed + resampled by arc length at build ──
  const HS_PATH = [[0.5, -0.43], [0.36, -0.44], [0.24, -0.45], [0.13, -0.43], [0.05, -0.36], [0.02, -0.25], [0.05, -0.12], [0.07, 0.0], [0.04, 0.12], [-0.01, 0.23], [-0.03, 0.34], [0.0, 0.43], [0.07, 0.48], [0.13, 0.45], [0.14, 0.39], [0.1, 0.36], [0.07, 0.38]];
  function resamplePath(pts, N) {
    const sm = []; // Catmull-Rom densify
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let j = 0; j < 8; j++) {
        const t = j / 8, t2 = t * t, t3 = t2 * t;
        sm.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    sm.push(pts[pts.length - 1]);
    const cum = [0]; for (let i = 1; i < sm.length; i++) cum.push(cum[i - 1] + Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][1] - sm[i - 1][1]));
    const total = cum[cum.length - 1], xs = new Float32Array(N + 1), ys = new Float32Array(N + 1);
    for (let i = 0, j = 0; i <= N; i++) {
      const d = total * i / N; while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const t = (d - cum[j]) / (cum[j + 1] - cum[j] || 1);
      xs[i] = lerp(sm[j][0], sm[j + 1][0], t); ys[i] = lerp(sm[j][1], sm[j + 1][1], t);
    }
    return { xs, ys, total };
  }

  // ── Build ──
  const MAXN = 72; // V3: ribbon bodies (皇带鱼) use more spine segments; the classic plans still cap at 48
  let SLICE_K = 1; // 画质 slice scale
  function build(phenotype, opts = {}) {
    const ph = normalize(phenotype);
    const ppu = opts.ppu || 1.6; // target screen px per model unit (decides texture resolution + outline width)
    const K = opts.K || clamp(ppu * 1.5, 0.45, 2.6);
    const m = { ph, K, ppu, plan: ph.plan };
    const fl = ph.finLen;
    if (ph.plan === 'seahorse') {
      const path = resamplePath(HS_PATH, 64), H = ph.height || ph.length * 0.6, k = H / 1.02;
      m.L = path.total * k; m.hsx = path.xs.map(v => v * k); m.hsy = path.ys.map(v => v * k);
      const cx = (Math.max(...m.hsx) + Math.min(...m.hsx)) / 2; m.hsx = m.hsx.map(v => v - cx);
    } else m.L = ph.length;
    const L = m.L, Hd = L * ph.depth, hh = Hd / 2;
    m.Hd = Hd; m.hh = hh;
    // profile table
    const top = new Float32Array(65), bot = new Float32Array(65);
    let maxTop = 0, maxBot = 0;
    for (let i = 0; i <= 64; i++) {
      const s = i / 64; let [t, b] = profileAt(ph.profile, s);
      if (ph.hump) { const x = (s - ph.hump.s) / ph.hump.w; if (Math.abs(x) < 1) t += ph.hump.h * (0.5 + 0.5 * Math.cos(x * Math.PI)); }
      if (ph.brow) { // V3 方额头（鬼头刀雄鱼）：the forehead rises almost vertically from the snout
        const B = ph.brow, w = 1 - sstep(clamp((s - B.s * 0.55) / (B.s * 0.45), 0, 1));
        if (w > 0) { const x = clamp(s / (B.k || 0.05), 0, 1); t = Math.max(t, lerp(t, B.h * Math.sqrt(1 - (1 - x) * (1 - x)), w)); } // quarter-ellipse: vertical at the snout, rounding into the nape
      }
      top[i] = t; bot[i] = b; maxTop = Math.max(maxTop, t); maxBot = Math.max(maxBot, b);
    }
    Object.assign(m, { top, bot, maxTop, maxBot });
    // texture
    const pxLen = L * ppu;
    const outlineScreen = pxLen < 45 ? 1.5 : pxLen < 90 ? 1.3 : 1.1;
    m.outlineTex = outlineScreen * K / ppu;
    m.lw = outlineScreen / ppu; // model-unit line width for per-frame strokes
    if (ph.plan === 'ray') {
      m.span = L * ph.span; m.TW = Math.max(8, Math.ceil(L * 1.08 * K)); m.TH = Math.max(8, Math.ceil(m.span * K));
      m.tex = paintRay(m);
    } else {
      m.TW = Math.max(8, Math.min(1400, Math.ceil(L * K)));
      m.TH = Math.max(6, Math.ceil((maxTop + maxBot) * hh * K) + 2); m.mid = maxTop * hh * K + 1; m.hhK = hh * K;
      m.tex = paintBody(m);
    }
    // colours (strings cached; never built per frame)
    const fa = ph.finAlpha * (ph.special.ghost ? 0.55 : 1);
    m.finFill = hsl(ph.fin, 0, fa); m.finRay = hsl(ph.fin, -24, Math.min(0.55, fa * 0.8)); m.finEdge = ph.finEdge ? hsl(ph.finEdge, 0, 0.92) : hsl(ph.fin, -14, Math.min(0.6, fa));
    const tc = ph.tailColor || ph.fin;
    m.tailFill = hsl(tc, 0, fa); m.tailRay = hsl(tc, -24, Math.min(0.55, fa * 0.8)); m.tailEdge = ph.finEdge ? m.finEdge : hsl(tc, -14, Math.min(0.6, fa));
    m.fins = ph.fins.map(f => Object.assign({}, f, {
      fill: f.color ? hsl(f.color, 0, f.alpha ?? fa) : f.col === 'body' ? hsl(ph.base, -6, ph.special.ghost ? 0.6 : 0.97) : m.finFill,
      edge: f.edgeColor ? hsl(C(f.edgeColor), 0, 0.92) : f.col === 'body' ? hsl(ph.base, -32, 0.6) : m.finEdge,
      ray: f.col === 'body' ? null : m.finRay,
      hs: f.h * Hd * (f.grow === false ? 1 : fl * (ph.finH || 1)),
      dots: f.spots ? (() => { const r = rng(ph.pattern.seed * 3 + 7), a = []; for (let i = 0; i < f.spots; i++) a.push([0.1 + r() * 0.8, 0.15 + r() * 0.7, 0.5 + r() * 0.6]); return a; })() : null,
      dotCol: f.spotColor ? hsl(C(f.spotColor), 0, 0.85) : hsl(ph.second, 0, 0.85),
      spineCol: f.spineColor ? hsl(C(f.spineColor), 0, 0.95) : null, bandCol: f.bandColor ? hsl(C(f.bandColor), 0, 0.95) : null,
    }));
    m.pecFill = ph.pec && ph.pec.color ? hsl(C(ph.pec.color), 0, ph.pec.alpha ?? Math.max(fa, 0.8)) : ph.pec && ph.pec.col === 'body' ? hsl(ph.base, -8, 0.97) : hsl(ph.fin, 12, Math.max(0.72, fa));
    m.pecEdge = ph.finEdge ? m.finEdge : hsl(ph.fin, -22, 0.6);
    if (ph.pec && ph.pec.spineColor) m.pecSpine = hsl(C(ph.pec.spineColor), 0, 0.95);
    if (ph.pec && ph.pec.bandColor) m.pecBand = hsl(C(ph.pec.bandColor), 0, 0.95);
    m.eyeIris = hsl(ph.eye.color); m.eyeRing = hsl(ph.base, -40, 0.7);
    m.pupil = ph.special.albino ? '#c0152a' : '#0b0d14';
    m.mouthCol = hsl(ph.base, -42, 0.85);
    m.tail = Object.assign({}, ph.tail, { pts: TAILS[ph.tail.type] || null, len: ph.tail.len * L * (ph.plan === 'fish' ? fl : 1), spread: ph.tail.spread * hh });
    if (ph.tail.spots) { const r = rng(ph.pattern.seed * 5 + 1); m.tail.dots = []; for (let i = 0; i < ph.tail.spots; i++) m.tail.dots.push([0.25 + r() * 0.65, (r() * 2 - 1) * 0.75, 0.5 + r() * 0.7]); m.tail.dotCol = hsl(C(ph.tail.spotColor) || ph.second, 0, 0.8); }
    m.glints = [];
    if (ph.special.sparkle || ph.glints) { const r = rng(ph.pattern.seed * 11 + 5), n = ph.special.sparkle ? 9 : ph.glints; for (let i = 0; i < n; i++) m.glints.push([0.12 + r() * 0.78, (r() * 2 - 1) * 0.7, r() * TAU, 1.6 + r() * 2.2, 0.6 + r() * 0.6]); }
    if (ph.plan === 'slug') { const r = rng(ph.pattern.seed + 99); m.papillae = []; for (let i = 0; i < 13; i++) m.papillae.push([0.08 + 0.84 * (i + r() * 0.6) / 13, 0.25 + r() * 0.3, r() * TAU]); }
    // extents → offset so (x,y) is the visual centre, like v1
    const front = ph.plan === 'seahorse' ? 0 : L / 2 + (ph.bill || 0) * L;
    const back = ph.plan === 'seahorse' ? 0 : L / 2 + (ph.plan === 'ray' ? (ph.tail.len || 0.6) * L * 0.8 : m.tail.pts ? m.tail.len * 0.92 : 0);
    m.ox = (back - front) / 2;
    m.sx = new Float32Array(MAXN + 1); m.sy = new Float32Array(MAXN + 1); m.sa = new Float32Array(MAXN + 1); m.N = 0;
    // scratch for fin polygons. NB: 40 floats truncates the 21-point veil tail's last vertex — kept as-is so the
    // classic fish render pixel-identically; V3 spiny fins / fan pectorals need more room.
    const bigScratch = ph.fins.some(f => f.spiky) || (ph.pec && ph.pec.fan);
    m.pa = new Float32Array(bigScratch ? 128 : 40); m.pb = new Float32Array(bigScratch ? 128 : 40);
    // ── V3 extras (all opt-in; absent fields leave the classic 30 untouched) ──
    m.segK = ph.segK || 1;
    m.pz = 0; // current puffer inflation 0..1 (set per draw)
    if (ph.puffer) m.puffer = Object.assign({ max: 0.55, spines: 22, cycle: 15 }, ph.puffer);
    if (ph.hammer) { m.hammer = Object.assign({ w: 1.35, t: 0.05, s: 0.035 }, ph.hammer); m.hamFill = hsl(ph.base, -4); m.hamEdge = hsl(ph.base, -38, 0.6); }
    if (ph.puffer) m.spineCol = hsl(ph.puffer.spineColor ? C(ph.puffer.spineColor) : ph.base, -18, 0.9);
    m.lobeFill = hsl(ph.base, -6, 0.97); m.lobeEdge = hsl(ph.base, -32, 0.6);
    m.photo = null;
    for (const k of ph.marks) if (k.type === 'photo') {
      m.photo = { hue: k.hue ?? 190, pts: [] };
      for (const row of k.rows || []) for (let i = 0; i < row[1]; i++) m.photo.pts.push([row[1] > 1 ? lerp(row[2], row[3], i / (row[1] - 1)) : row[2], row[0]]);
    }
    if (ph.bill) { m.billFill = hsl(ph.billColor ? C(ph.billColor) : ph.base, -14); }
    return m;
  }

  // ── Spine ──
  function spinePoint(m, s, o, out) { // writes x,y into out[0],out[1]
    const L = m.L, sw = m.ph.swim, ph = o.phase;
    if (m.plan === 'seahorse') {
      const f = s * 64, i = Math.min(63, f | 0), t = f - i;
      let x = lerp(m.hsx[i], m.hsx[i + 1], t), y = lerp(m.hsy[i], m.hsy[i + 1], t);
      if (s > 0.5) { // tail curl breathes
        const k = (s - 0.5) / 0.5, a = 0.16 * Math.sin(ph * 0.5) * k * o.swim, px = m.hsx[32], py = m.hsy[32];
        const dx = x - px, dy = y - py, ca = Math.cos(a), sa = Math.sin(a); x = px + dx * ca - dy * sa; y = py + dx * sa + dy * ca;
      }
      const sway = 0.035 * Math.sin(ph * 0.35) * o.swim; // whole-body rock
      out[0] = x * Math.cos(sway) - y * Math.sin(sway); out[1] = x * Math.sin(sway) + y * Math.cos(sway) + Math.sin(ph * 0.4) * L * 0.012;
      return;
    }
    const A = L * sw.amp * o.swim, env = sw.env0 + (1 - sw.env0) * Math.pow(s, sw.envP);
    out[0] = L * (0.5 - s);
    out[1] = A * env * Math.sin(TAU * sw.k * s - ph) + o.bend * L * 0.75 * ((s - 0.45) * (s - 0.45) - 0.06);
  }
  const _pt = [0, 0];
  function sampleSpine(m, o, N) {
    const { sx, sy, sa } = m;
    for (let i = 0; i <= N; i++) { spinePoint(m, i / N, o, _pt); sx[i] = _pt[0]; sy[i] = _pt[1]; }
    let prev = 0;
    for (let i = 0; i <= N; i++) {
      const a = Math.max(0, i - 1), b = Math.min(N, i + 1);
      let ang = Math.atan2(sy[a] - sy[b], sx[a] - sx[b]);
      if (i > 0) { while (ang - prev > Math.PI) ang -= TAU; while (ang - prev < -Math.PI) ang += TAU; }
      sa[i] = ang; prev = ang;
    }
    m.N = N;
  }
  const P = { x: 0, y: 0, a: 0, nx: 0, ny: 0 };
  function at(m, s) { // interpolated spine frame → P (nx,ny = dorsal normal)
    const f = clamp(s, 0, 1) * m.N, i = Math.min(m.N - 1, f | 0), t = f - i;
    P.x = lerp(m.sx[i], m.sx[i + 1], t); P.y = lerp(m.sy[i], m.sy[i + 1], t); P.a = lerp(m.sa[i], m.sa[i + 1], t);
    P.nx = Math.sin(P.a); P.ny = -Math.cos(P.a);
    return P;
  }
  // V3 puffer inflation: vertical growth factor along the body (1 when not inflated)
  const inflAt = (m, s) => 1 + m.pz * m.puffer.max * Math.pow(Math.sin(Math.PI * clamp(s / 0.88, 0, 1)), 0.75);
  const profTop = (m, s) => { const f = clamp(s, 0, 1) * 64, i = Math.min(63, f | 0), v = lerp(m.top[i], m.top[i + 1], f - i); return m.pz ? v * inflAt(m, s) : v; };
  const profBot = (m, s) => { const f = clamp(s, 0, 1) * 64, i = Math.min(63, f | 0), v = lerp(m.bot[i], m.bot[i + 1], f - i); return m.pz ? v * inflAt(m, s) : v; };

  // Compose base transform B with translate(x,y)·rotate(a)
  function setLocal(ctx, B, x, y, a) {
    const c = Math.cos(a), s = Math.sin(a);
    ctx.setTransform(B.a * c + B.c * s, B.b * c + B.d * s, -B.a * s + B.c * c, -B.b * s + B.d * c, B.a * x + B.c * y + B.e, B.b * x + B.d * y + B.f);
  }

  // ── Fins ──
  function drawFin(ctx, m, f, o, M) {
    const side = f.side, ph = o.phase, pa = m.pa, pb = m.pb, sw = o.swim;
    if (f.spiky) return drawSpinyFin(ctx, m, f, o);
    for (let i = 0; i <= M; i++) {
      const u = i / M, s = lerp(f.s0, f.s1, u), p = at(m, s);
      const d = (side < 0 ? profTop(m, s) : profBot(m, s)) * m.hh * 0.97;
      const ox = side < 0 ? p.nx : -p.nx, oy = side < 0 ? p.ny : -p.ny; // outward normal
      const bx = p.x + ox * d, by = p.y + oy * d;
      const shape = u < f.peak ? Math.pow(sstep(u / f.peak), f.rise || 0.8) : lerp(1, f.end, sstep((u - f.peak) / (1 - f.peak)));
      let hgt = f.hs * shape;
      let swp = lerp(f.sw[0], f.sw[1], u) + Math.sin(ph * 1.1 - s * 5) * 0.13 * (0.4 + sw);
      if (f.flap) { swp += Math.sin(ph + (side < 0 ? 0 : Math.PI)) * f.flap; hgt *= 1 - 0.25 * f.flap * (0.5 + 0.5 * Math.cos(ph * 2 + (side < 0 ? 0 : Math.PI))); }
      if (f.flutter) swp += Math.sin(o.time * f.flutter - u * 6) * 0.25;
      const cs = Math.cos(swp), sn = Math.sin(swp), bkx = -Math.cos(p.a), bky = -Math.sin(p.a);
      pa[i * 2] = bx; pa[i * 2 + 1] = by;
      pb[i * 2] = bx + (ox * cs + bkx * sn) * hgt; pb[i * 2 + 1] = by + (oy * cs + bky * sn) * hgt;
    }
    ctx.beginPath(); ctx.moveTo(pa[0], pa[1]);
    for (let i = 1; i <= M; i++) ctx.lineTo(pa[i * 2], pa[i * 2 + 1]);
    ctx.lineTo(pb[M * 2], pb[M * 2 + 1]);
    for (let i = M - 1; i >= 0; i--) { const mx = (pb[i * 2] + pb[i * 2 + 2]) / 2, my = (pb[i * 2 + 1] + pb[i * 2 + 3]) / 2; ctx.quadraticCurveTo(pb[i * 2 + 2], pb[i * 2 + 3], mx, my); }
    ctx.lineTo(pa[0], pa[1]);
    ctx.fillStyle = f.fill; ctx.fill();
    if (f.ray && M > 3) {
      ctx.beginPath();
      for (let i = 1; i < M; i++) { ctx.moveTo(pa[i * 2], pa[i * 2 + 1]); ctx.lineTo(lerp(pa[i * 2], pb[i * 2], 0.93), lerp(pa[i * 2 + 1], pb[i * 2 + 1], 0.93)); }
      ctx.strokeStyle = f.ray; ctx.lineWidth = m.lw * 0.7; ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(pb[0], pb[1]);
    for (let i = 1; i <= M; i++) ctx.lineTo(pb[i * 2], pb[i * 2 + 1]);
    ctx.strokeStyle = f.edge; ctx.lineWidth = m.lw * (f.edgeW || (m.ph.finEdge ? (m.small ? 0.9 : 1.5) : 0.75)); ctx.stroke();
    if (f.dots) {
      ctx.beginPath();
      for (const d of f.dots) {
        const i = Math.min(M - 1, (d[0] * M) | 0), t = d[0] * M - i;
        const x0 = lerp(pa[i * 2], pa[i * 2 + 2], t), y0 = lerp(pa[i * 2 + 1], pa[i * 2 + 3], t), x1 = lerp(pb[i * 2], pb[i * 2 + 2], t), y1 = lerp(pb[i * 2 + 1], pb[i * 2 + 3], t);
        const x = lerp(x0, x1, d[1]), y = lerp(y0, y1, d[1]), r = m.Hd * 0.035 * d[2];
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fillStyle = f.dotCol; ctx.fill();
    }
    if (f.lobe) { // V3 肉质鳍基（腔棘鱼）：a fleshy body-coloured stalk carrying the fin
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]);
      for (let i = 1; i <= M; i++) ctx.lineTo(pa[i * 2], pa[i * 2 + 1]);
      for (let i = M; i >= 0; i--) { const k = f.lobe * Math.sin(Math.PI * (0.15 + 0.7 * i / M)); ctx.lineTo(lerp(pa[i * 2], pb[i * 2], k), lerp(pa[i * 2 + 1], pb[i * 2 + 1], k)); }
      ctx.closePath(); ctx.fillStyle = m.lobeFill; ctx.fill(); ctx.strokeStyle = m.lobeEdge; ctx.lineWidth = m.lw * 0.7; ctx.stroke();
    }
  }

  // V3 毒棘鳍（狮子鱼）: free spine tips above a notched membrane; optional banded rays.
  function drawSpinyFin(ctx, m, f, o) {
    const n = f.spiky, M = n * 2, side = f.side, ph = o.phase, pa = m.pa, pb = m.pb, sw = o.swim, notch = f.notch ?? 0.35;
    for (let i = 0; i <= M; i++) {
      const u = i / M, s = lerp(f.s0, f.s1, u), p = at(m, s);
      const d = (side < 0 ? profTop(m, s) : profBot(m, s)) * m.hh * 0.95;
      const ox = side < 0 ? p.nx : -p.nx, oy = side < 0 ? p.ny : -p.ny;
      const bx = p.x + ox * d, by = p.y + oy * d;
      const shape = u < f.peak ? Math.pow(sstep(u / f.peak), f.rise || 0.8) : lerp(1, f.end, sstep((u - f.peak) / (1 - f.peak)));
      const hgt = f.hs * shape * (i % 2 ? notch : 1) * (1 + 0.06 * Math.sin(o.time * 2.3 + i));
      const swp = lerp(f.sw[0], f.sw[1], u) + Math.sin(ph * 0.9 - s * 4) * 0.1 * (0.4 + sw) + (f.flutter ? Math.sin(o.time * f.flutter - u * 5) * 0.12 : 0);
      const cs = Math.cos(swp), sn = Math.sin(swp), bkx = -Math.cos(p.a), bky = -Math.sin(p.a);
      pa[i * 2] = bx; pa[i * 2 + 1] = by;
      pb[i * 2] = bx + (ox * cs + bkx * sn) * hgt; pb[i * 2 + 1] = by + (oy * cs + bky * sn) * hgt;
    }
    ctx.beginPath(); ctx.moveTo(pa[0], pa[1]);
    for (let i = 1; i <= M; i++) ctx.lineTo(pa[i * 2], pa[i * 2 + 1]);
    for (let i = M; i >= 0; i--) {
      if (i % 2) ctx.lineTo(pb[i * 2], pb[i * 2 + 1]);
      else { const k = 0.62; ctx.lineTo(lerp(pa[i * 2], pb[i * 2], k), lerp(pa[i * 2 + 1], pb[i * 2 + 1], k)); } // membrane stops short of the spine tip
    }
    ctx.closePath(); ctx.fillStyle = f.fill; ctx.fill();
    spineRays(ctx, m, f, pa, pb, M, 2);
  }
  // Thick tapered spines, optionally banded (two-colour dashes). step = index stride of ray tips.
  function spineRays(ctx, m, f, pa, pb, M, step) {
    const w = Math.max(m.lw * 1.1, m.Hd * (f.rayW || 0.022));
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= M; i += step) { ctx.moveTo(pa[i * 2], pa[i * 2 + 1]); ctx.lineTo(pb[i * 2], pb[i * 2 + 1]); }
    ctx.strokeStyle = f.spineCol || f.edge; ctx.lineWidth = w; ctx.stroke();
    if (f.bandCol && !m.small) {
      const seg = m.Hd * (f.bandLen || 0.07);
      ctx.setLineDash([seg, seg]); ctx.strokeStyle = f.bandCol; ctx.lineWidth = w * 1.05; ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.lineCap = 'butt';
  }

  function tailPath(ctx, m, o, vScale, dv) {
    const T = m.tail, pts = T.pts, p = at(m, 1), ph = o.phase, sw = o.swim;
    const flex = T.flex * (0.4 + 0.6 * sw);
    const beta = p.a + Math.PI + Math.sin(ph - 2.2) * 0.2 * sw * (m.plan === 'eel' ? 0.3 : 1);
    const dx = Math.cos(beta), dy = Math.sin(beta), nx = -Math.sin(beta), ny = Math.cos(beta);
    const pa = m.pa, n = pts.length;
    for (let i = 0; i < n; i++) {
      const u = pts[i][0], v = pts[i][1] * vScale + dv;
      const lag = Math.sin(ph - 2.4 - u * 2.4) * u * u * T.spread * 0.32 * flex;
      const along = u * T.len, across = -v * T.spread + lag;
      pa[i * 2] = p.x + dx * along + nx * across; pa[i * 2 + 1] = p.y + dy * along + ny * across;
    }
    ctx.beginPath(); ctx.moveTo(pa[0], pa[1]);
    for (let i = 1; i < n - 1; i++) {
      if (pts[i][2]) { ctx.lineTo(pa[i * 2], pa[i * 2 + 1]); continue; }
      const nx2 = pts[i + 1][2] ? pa[i * 2 + 2] : (pa[i * 2] + pa[i * 2 + 2]) / 2, ny2 = pts[i + 1][2] ? pa[i * 2 + 3] : (pa[i * 2 + 1] + pa[i * 2 + 3]) / 2;
      ctx.quadraticCurveTo(pa[i * 2], pa[i * 2 + 1], nx2, ny2);
    }
    ctx.lineTo(pa[(n - 1) * 2], pa[(n - 1) * 2 + 1]); ctx.closePath();
    return { x: p.x, y: p.y, dx, dy, nx, ny, n, flex };
  }
  function drawTail(ctx, m, o, lod) {
    const T = m.tail; if (!T.pts) return;
    if (T.double) { tailPath(ctx, m, o, 0.92, 0.12); ctx.fillStyle = m.tailRay; ctx.fill(); }
    const fr = tailPath(ctx, m, o, 1, 0);
    ctx.fillStyle = m.tailFill; ctx.fill();
    ctx.strokeStyle = m.tailEdge; ctx.lineWidth = m.lw * (m.ph.finEdge ? (m.small ? 0.9 : 1.5) : 0.75); ctx.stroke();
    if (lod > 0) {
      const pa = m.pa, n = fr.n; ctx.beginPath();
      for (let i = 1; i < n - 1 && T.type !== 'clavus'; i++) { ctx.moveTo(lerp(fr.x, pa[i * 2], 0.08), lerp(fr.y, pa[i * 2 + 1], 0.08)); ctx.lineTo(lerp(fr.x, pa[i * 2], 0.9), lerp(fr.y, pa[i * 2 + 1], 0.9)); }
      ctx.strokeStyle = m.tailRay; ctx.lineWidth = m.lw * 0.7; ctx.stroke();
    }
    if (T.dots) {
      ctx.beginPath();
      for (const d of T.dots) {
        const lag = Math.sin(o.phase - 2.4 - d[0] * 2.4) * d[0] * d[0] * T.spread * 0.32 * fr.flex;
        const along = d[0] * T.len, across = -d[1] * T.spread * (0.3 + 0.9 * d[0]) + lag, r = m.Hd * 0.045 * d[2];
        const x = fr.x + fr.dx * along + fr.nx * across, y = fr.y + fr.dy * along + fr.ny * across;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fillStyle = T.dotCol; ctx.fill();
    }
  }

  function drawBody(ctx, m, B, N) {
    const { sx, sy, sa, TW, TH, K, tex } = m, sw = TW / N, top0 = m.mid / K, H = TH / K, slug = m.plan === 'slug';
    if (m.plan !== 'seahorse') {
      // Shear mapping: texture columns follow the spine chord, cross-sections stay vertical, so neighbouring
      // slices share their boundary exactly — continuous outline, no gaps, no overlap bumps.
      const px = Math.hypot(B.a, B.b) || 1;
      for (let i = 0; i < N; i++) {
        const x0 = sx[i], y0 = sy[i], x1 = sx[i + 1], y1 = sy[i + 1], dx = x0 - x1, dy = y0 - y1;
        const k = slug ? 1 + 0.07 * Math.sin(TAU * 1.3 * (i + 0.5) / N - m._ph * 0.6) : m.pz ? inflAt(m, (i + 0.5) / N) : 1;
        const e = Math.min(0.25, 0.45 / (px * Math.abs(dx) || 1)); // ~half-pixel seam overlap
        let s0 = TW - (i + 1) * sw - e * sw, s1 = TW - i * sw + e * sw, d0 = -e, d1 = 1 + e;
        if (s0 < 0) { d0 += -s0 / sw; s0 = 0; }
        if (s1 > TW) { d1 -= (s1 - TW) / sw; s1 = TW; }
        ctx.setTransform(B.a * dx + B.c * dy, B.b * dx + B.d * dy, B.c, B.d, B.a * x1 + B.c * y1 + B.e, B.b * x1 + B.d * y1 + B.f);
        ctx.drawImage(tex, s0, 0, s1 - s0, TH, d0, -top0 * k, d1 - d0, H * k);
      }
      ctx.setTransform(B);
      return;
    }
    const ovBase = 0.6 / m.ppu, extH = Math.max(m.maxTop, m.maxBot) * m.hh;
    for (let i = 0; i < N; i++) {
      const x0 = sx[i], y0 = sy[i], x1 = sx[i + 1], y1 = sy[i + 1];
      const ang = Math.atan2(y0 - y1, x0 - x1), len = Math.hypot(x0 - x1, y0 - y1);
      const ov = ovBase + extH * Math.abs(sa[i] - sa[i + 1]) * 0.5;
      setLocal(ctx, B, (x0 + x1) / 2, (y0 + y1) / 2, ang);
      const ovT = len > 1e-6 ? ov * sw / len : 0;
      let sx0 = TW - (i + 1) * sw - ovT, sx1 = TW - i * sw + ovT, d0 = -len / 2 - ov, d1 = len / 2 + ov;
      const kx = (d1 - d0) / (sx1 - sx0);
      if (sx0 < 0) { d0 -= sx0 * kx; sx0 = 0; }
      if (sx1 > TW) { d1 -= (sx1 - TW) * kx; sx1 = TW; }
      ctx.drawImage(tex, sx0, 0, sx1 - sx0, TH, d0, -top0, d1 - d0, H);
    }
    ctx.setTransform(B);
  }

  function drawPectoral(ctx, m, B, o) {
    const pc = m.ph.pec; if (!pc) return;
    const p = at(m, pc.s), d = profBot(m, pc.s) * m.hh * pc.y;
    const ln = pc.len * m.Hd * Math.sqrt(m.ph.finLen), w = ln * pc.w;
    setLocal(ctx, B, p.x - p.nx * d, p.y - p.ny * d, p.a + Math.PI - pc.droop + Math.sin(o.phase * 1.7 + 1) * 0.28 * (0.5 + o.swim * 0.6));
    if (pc.fan) { drawFanPec(ctx, m, pc, ln, o); ctx.setTransform(B); return; }
    if (pc.lobe) { ctx.beginPath(); ctx.ellipse(ln * pc.lobe * 0.45, 0, ln * pc.lobe * 0.6, w * 0.32, 0, 0, TAU); ctx.fillStyle = m.lobeFill; ctx.fill(); ctx.strokeStyle = m.lobeEdge; ctx.lineWidth = m.lw * 0.7; ctx.stroke(); ctx.translate(ln * pc.lobe * 0.8, 0); }
    ctx.beginPath(); ctx.moveTo(0, -w * 0.3);
    ctx.quadraticCurveTo(ln * 0.6, -w * 0.75, ln, -w * 0.1); ctx.quadraticCurveTo(ln * 0.75, w * 0.55, 0, w * 0.25); ctx.closePath();
    ctx.fillStyle = m.pecFill; ctx.fill(); ctx.strokeStyle = m.pecEdge; ctx.lineWidth = m.lw * 0.9; ctx.stroke();
    ctx.strokeStyle = m.finRay; ctx.lineWidth = m.lw * 0.6; ctx.beginPath();
    for (let i = -1; i <= 1; i++) { ctx.moveTo(0, i * w * 0.1); ctx.lineTo(ln * 0.88, -w * 0.12 + i * w * 0.22); }
    ctx.stroke();
    ctx.setTransform(B);
  }

  // V3 扇形胸鳍（狮子鱼）: n banded rays fanning back from the base, membrane only near the base.
  function drawFanPec(ctx, m, pc, ln, o) {
    const n = pc.fan, spread = pc.spread || 1.5, pa = m.pa, pb = m.pb, M = (n - 1) * 2;
    for (let i = 0; i <= M; i++) {
      const u = i / M, ang = (u - 0.5) * spread + Math.sin(o.time * 1.6 - u * 3) * 0.06 * (0.6 + o.swim);
      const L = ln * (0.62 + 0.38 * Math.sin(Math.PI * (0.2 + u * 0.8))) * (i % 2 ? (pc.notch ?? 0.55) : 1);
      pa[i * 2] = 0; pa[i * 2 + 1] = 0; pb[i * 2] = Math.cos(ang) * L; pb[i * 2 + 1] = Math.sin(ang) * L;
    }
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (let i = 0; i <= M; i++) { const k = i % 2 ? 1 : 0.8; ctx.lineTo(pb[i * 2] * k, pb[i * 2 + 1] * k); }
    ctx.closePath(); ctx.fillStyle = m.pecFill; ctx.fill();
    spineRays(ctx, m, { spineCol: m.pecSpine || m.pecEdge, bandCol: m.pecBand, rayW: pc.rayW || 0.018, bandLen: pc.bandLen }, pa, pb, M, 2);
  }

  // Head: eye(s), mouth, barbels, bill, lure. Local frame: +x forward, +y ventral.
  function drawHead(ctx, m, B, o) {
    const ph = m.ph, L = m.L, hh = m.hh;
    const p0 = at(m, 0); const x0 = p0.x, y0 = p0.y, a0 = p0.a;
    const M = ph.mouth, my = M.y * hh, ms = M.size, lw = Math.max(m.lw, L * 0.008);
    // bill (sailfish)
    if (ph.bill) {
      setLocal(ctx, B, x0, y0, a0);
      ctx.beginPath();
      if (ph.billW) { // V3 剑吻（剑鱼）/ 鲟鱼吻：broad flat blade with a near-parallel shaft
        const bw = ph.billW, bl = ph.bill * L, y0 = ph.billY || 0;
        ctx.moveTo(-L * 0.03, y0 - hh * 0.2 * bw); ctx.quadraticCurveTo(bl * 0.3, y0 - hh * 0.07 * bw, bl * 0.9, y0 - hh * 0.035 * bw);
        ctx.lineTo(bl, y0); ctx.lineTo(bl * 0.9, y0 + hh * 0.03 * bw); ctx.quadraticCurveTo(bl * 0.3, y0 + hh * 0.05 * bw, -L * 0.03, y0 + hh * 0.16 * bw);
        ctx.closePath(); ctx.fillStyle = m.billFill; ctx.fill(); ctx.strokeStyle = m.mouthCol; ctx.lineWidth = Math.max(m.lw * 0.6, lw * 0.5); ctx.stroke();
      } else {
        ctx.moveTo(-L * 0.02, -hh * 0.12); ctx.lineTo(ph.bill * L, -hh * 0.01); ctx.lineTo(-L * 0.02, hh * 0.1); ctx.closePath();
        ctx.fillStyle = m.billFill; ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(-L * 0.02, hh * 0.08); ctx.lineTo(L * 0.04, hh * 0.05); ctx.strokeStyle = m.mouthCol; ctx.lineWidth = lw; ctx.stroke();
    }
    // lure (anglerfish)
    if (ph.lure) {
      const pb = at(m, 0.14), d = profTop(m, 0.14) * hh;
      const bx = pb.x + pb.nx * d, by = pb.y + pb.ny * d, sway = Math.sin(o.time * 1.3) * 0.15;
      const len = ph.lure.len * L, ca = Math.cos(pb.a + sway), sa = Math.sin(pb.a + sway);
      const tx = bx + ca * len * 0.8 + pb.nx * len * 0.55, ty = by + sa * len * 0.8 + pb.ny * len * 0.55;
      const ex = tx + ca * len * 0.25 - pb.nx * len * 0.2, ey = ty + sa * len * 0.25 - pb.ny * len * 0.2;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.bezierCurveTo(bx + pb.nx * len * 0.7, by + pb.ny * len * 0.7, tx, ty, ex, ey);
      ctx.strokeStyle = hsl(ph.base, 12, 0.9); ctx.lineWidth = Math.max(lw, L * 0.012); ctx.stroke();
      const pulse = 0.75 + 0.25 * Math.sin(o.time * 2.6);
      const prev = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
      const R = L * 0.16 * pulse; ctx.drawImage(glowSprite(ph.lure.hue), ex - R, ey - R, R * 2, R * 2);
      ctx.globalCompositeOperation = prev;
      ctx.beginPath(); ctx.arc(ex, ey, L * 0.03, 0, TAU); ctx.fillStyle = hsl({ h: ph.lure.hue, s: 100, l: 80 }); ctx.fill();
    }
    setLocal(ctx, B, x0, y0, a0);
    ctx.strokeStyle = m.mouthCol; ctx.lineWidth = lw; ctx.lineCap = 'round';
    switch (M.type) {
      case 'normal': ctx.beginPath(); ctx.moveTo(-L * 0.005, my); ctx.quadraticCurveTo(-L * 0.03 * ms, my + hh * 0.04, -L * 0.055 * ms, my + hh * 0.02); ctx.stroke(); break;
      case 'lips': ctx.beginPath(); ctx.ellipse(-L * 0.01, my, L * 0.025 * ms, hh * 0.09 * ms, 0, 0, TAU); ctx.fillStyle = hsl(M.color ? C(M.color) : ph.base, -10, 0.95); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, my); ctx.lineTo(-L * 0.05 * ms, my + hh * 0.03); ctx.stroke(); break;
      case 'beak': ctx.beginPath(); ctx.ellipse(-L * 0.012, my, L * 0.018 * ms, hh * 0.07 * ms, 0, 0, TAU); ctx.fillStyle = M.color ? hsl(C(M.color), 0, 0.95) : hsl(ph.base, -35, 0.9); ctx.fill(); ctx.strokeStyle = M.color ? m.mouthCol : hsl(ph.base, 10, 0.9); ctx.stroke(); break;
      case 'up': ctx.beginPath(); ctx.moveTo(-L * 0.003, my); ctx.lineTo(-L * 0.09 * ms, my + hh * 0.34 * ms); ctx.stroke(); break;
      case 'hook': ctx.beginPath(); ctx.moveTo(-L * 0.004, my); ctx.quadraticCurveTo(-L * 0.05, my + hh * 0.06, -L * 0.1 * ms, my + hh * 0.02); ctx.stroke(); break;
      case 'under': ctx.beginPath(); ctx.moveTo(-L * 0.05, hh * 0.45); ctx.quadraticCurveTo(-L * 0.08, hh * 0.58, -L * 0.13 * ms, hh * 0.45); ctx.stroke(); break;
      case 'tube': ctx.beginPath(); ctx.arc(-L * 0.004, 0, hh * 0.12, 0, TAU); ctx.fillStyle = m.mouthCol; ctx.fill(); break;
      case 'wide': { // V3 鲸鲨：front-facing filter mouth across the blunt snout
        const op = hh * 0.06 * ms * (0.7 + 0.3 * Math.sin(o.time * 0.8));
        ctx.beginPath(); ctx.moveTo(L * 0.004, my - op); ctx.quadraticCurveTo(-L * 0.05 * ms, my - op * 0.5, -L * 0.1 * ms, my + hh * 0.02);
        ctx.quadraticCurveTo(-L * 0.05 * ms, my + op * 1.6, L * 0.002, my + op); ctx.closePath(); ctx.fillStyle = 'rgba(15,20,30,0.85)'; ctx.fill(); break;
      }
      case 'gape': case 'fangs': {
        const big = M.type === 'fangs', jl = L * (big ? 0.2 : 0.1) * ms, op = hh * (big ? 0.42 : 0.18) * ms * (0.85 + 0.15 * Math.sin(o.time * 0.9));
        ctx.beginPath(); ctx.moveTo(L * 0.01, my - op * 0.2); ctx.quadraticCurveTo(-jl * 0.5, my - op * 0.15, -jl, my);
        ctx.quadraticCurveTo(-jl * 0.5, my + op, L * (big ? 0.02 : 0.005), my + op * 0.8); ctx.closePath();
        ctx.fillStyle = 'rgba(20,4,10,0.92)'; ctx.fill();
        ctx.beginPath(); const nt = big ? 6 : 4;
        for (let i = 0; i < nt; i++) {
          const u = (i + 0.5) / nt, tx = lerp(L * 0.005, -jl * 0.85, u), th = op * (big ? 0.45 : 0.35) * (1 - u * 0.5);
          ctx.moveTo(tx - L * 0.006, my - op * 0.18 * (1 - u)); ctx.lineTo(tx, my - op * 0.18 * (1 - u) + th); ctx.lineTo(tx + L * 0.006, my - op * 0.18 * (1 - u));
          const by2 = lerp(my + op * 0.8, my, u); ctx.moveTo(tx - L * 0.006, by2); ctx.lineTo(tx - L * 0.002, by2 - th * 0.8); ctx.lineTo(tx + L * 0.005, by2);
        }
        ctx.fillStyle = 'rgba(240,240,225,0.95)'; ctx.fill();
        break;
      }
    }
    if (ph.barbels) { // 须
      ctx.beginPath(); const sw = Math.sin(o.time * 2.1) * 0.15;
      for (let i = 0; i < ph.barbels; i++) {
        const bl = L * (ph.barbelLen || 0.1) * (1 - i * 0.25), ang = (ph.barbelAng ?? 1.25) + i * 0.35 + sw, dir = ph.barbelDir || 1;
        ctx.moveTo(-L * 0.015, my + hh * 0.06);
        ctx.quadraticCurveTo(-L * 0.02 + bl * 0.4 * dir, my + hh * 0.06 + bl * 0.5, -L * 0.015 + Math.cos(ang) * bl * dir, my + hh * 0.06 + Math.sin(ang) * bl);
      }
      ctx.strokeStyle = hsl(ph.base, -20, 0.85); ctx.lineWidth = lw * 0.9; ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.setTransform(B);
    // eyes
    const E = ph.eye;
    if (m.hammer) { drawHammer(ctx, m, B, o, 'eyes'); return; }
    for (let e = 0; e < E.count; e++) {
      const es = E.s + e * (E.ds || 0.06), pe = at(m, es), ey = (E.y + e * (E.dy || 0)) * profTop(m, es) * hh;
      const ex = pe.x + pe.nx * ey, eyy = pe.y + pe.ny * ey;
      const r = Math.max(1.3 / (m.ppu || 1), E.r * (E.abs ? L : m.Hd)) * (E.count > 1 ? 0.85 : 1);
      ctx.beginPath(); ctx.arc(ex, eyy, r * 1.12, 0, TAU); ctx.fillStyle = m.eyeRing; ctx.fill();
      ctx.beginPath(); ctx.arc(ex, eyy, r, 0, TAU); ctx.fillStyle = m.eyeIris; ctx.fill();
      ctx.beginPath(); ctx.arc(ex + r * 0.12, eyy + r * 0.02, r * (E.pupil || 0.6), 0, TAU); ctx.fillStyle = m.pupil; ctx.fill();
      ctx.beginPath(); ctx.arc(ex + r * 0.32, eyy - r * 0.32, r * 0.24, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
    }
    if (ph.dome) drawDome(ctx, m, B, o); // V4-C 桶眼鱼
  }

  // V4-C 桶眼鱼: a transparent shield over the head with two green barrel eyes looking up inside it.
  function drawDome(ctx, m, B, o) {
    const D = ph0(m).dome, hh = m.hh, L = m.L, p = at(m, D.s ?? 0.14), top = profTop(m, D.s ?? 0.14) * hh;
    setLocal(ctx, B, p.x, p.y, p.a);
    const rx = (D.w ?? 0.12) * L, ry = top * 0.5 + (D.h ?? 0.9) * hh, cy = -top * 0.5;
    ctx.beginPath(); ctx.ellipse(0, cy, rx, ry, 0, Math.PI, TAU); ctx.lineTo(rx, cy); ctx.closePath();
    ctx.fillStyle = 'rgba(190,235,255,0.16)'; ctx.fill();
    ctx.strokeStyle = 'rgba(225,248,255,0.55)'; ctx.lineWidth = Math.max(m.lw, L * 0.006); ctx.stroke();
    const tilt = Math.sin((o.time || 0) * 0.5) * 0.25; // the eyes swivel up ↔ forward now and then
    for (const k of [-0.28, 0.32]) {
      const ex = k * rx, ew = L * 0.028, eh = ry * 0.78;
      ctx.save(); ctx.translate(ex, -top * 0.55); ctx.rotate(tilt);
      ctx.beginPath(); ctx.rect(-ew, -eh, ew * 2, eh); ctx.fillStyle = 'rgba(70,180,110,0.55)'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -eh, ew * 1.15, 0, TAU); ctx.fillStyle = hsl({ h: 135, s: 95, l: 62 }, 0, 0.95); ctx.fill();
      ctx.beginPath(); ctx.arc(ew * 0.3, -eh - ew * 0.35, ew * 0.4, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.ellipse(-rx * 0.25, cy - ry * 0.55, rx * 0.4, ry * 0.12, -0.25, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill(); // glassy highlight
    ctx.setTransform(B);
  }
  const ph0 = m => m.ph;

  // V3 锤头（锤头鲨）: the cephalofoil read as a T-bar across the snout, an eye at each tip.
  function drawHammer(ctx, m, B, o, part) {
    const H = m.hammer, hh = m.hh, L = m.L, p = at(m, H.s);
    setLocal(ctx, B, p.x, p.y, p.a);
    const up = profTop(m, H.s) * hh + H.w * hh, dn = profBot(m, H.s) * hh + H.w * hh * 0.8, T = H.t * L, sway = Math.sin(o.time * 1.1) * 0.02 * L;
    if (part !== 'eyes') {
    ctx.beginPath();
    ctx.moveTo(-T * 2.2, -profTop(m, H.s + 0.06) * hh * 0.9);
    ctx.quadraticCurveTo(-T * 0.6, -up * 0.6, -T * 0.8 + sway * 0.3, -up);           // rear edge of the upper lobe
    ctx.quadraticCurveTo(T * 0.2, -up * 1.06, T * 0.9, -up * 0.88);                  // rounded tip
    ctx.quadraticCurveTo(T * 1.35, -up * 0.3, T * 1.2, 0);                           // front edge (slightly scalloped)
    ctx.quadraticCurveTo(T * 1.35, dn * 0.3, T * 0.9, dn * 0.88);
    ctx.quadraticCurveTo(T * 0.2, dn * 1.06, -T * 0.8 - sway * 0.3, dn);
    ctx.quadraticCurveTo(-T * 0.6, dn * 0.6, -T * 2.2, profBot(m, H.s + 0.06) * hh * 0.9);
    ctx.closePath();
    ctx.fillStyle = m.hamFill; ctx.fill(); ctx.strokeStyle = m.hamEdge; ctx.lineWidth = m.lw; ctx.stroke();
    }
    if (part === 'plate') { ctx.setTransform(B); return; } // the plate goes under the body so the neck joins seamlessly
    const r = Math.max(1.3 / (m.ppu || 1), m.ph.eye.r * m.Hd);
    for (const y of [-up * 0.86, dn * 0.82]) {
      ctx.beginPath(); ctx.arc(T * 0.45, y, r * 1.12, 0, TAU); ctx.fillStyle = m.eyeRing; ctx.fill();
      ctx.beginPath(); ctx.arc(T * 0.45, y, r, 0, TAU); ctx.fillStyle = m.eyeIris; ctx.fill();
      ctx.beginPath(); ctx.arc(T * 0.5, y, r * 0.6, 0, TAU); ctx.fillStyle = m.pupil; ctx.fill();
    }
    ctx.setTransform(B);
  }

  // V3 河豚鼓气: tiny spines stand up all over the inflated body.
  function drawPufferSpines(ctx, m) {
    const n = m.puffer.spines, k = m.pz, len = m.hh * 0.16 * k;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const s = 0.1 + 0.72 * (i + 0.5) / n;
      for (const side of [-1, 1]) {
        const p = at(m, s + (side > 0 ? 0.5 / n : 0)), d = (side < 0 ? profTop(m, s) : profBot(m, s)) * m.hh;
        const ox = side < 0 ? p.nx : -p.nx, oy = side < 0 ? p.ny : -p.ny, x = p.x + ox * d * 0.96, y = p.y + oy * d * 0.96;
        ctx.moveTo(x, y); ctx.lineTo(x + ox * len - Math.cos(p.a) * len * 0.3, y + oy * len - Math.sin(p.a) * len * 0.3);
      }
    }
    ctx.strokeStyle = m.spineCol; ctx.lineWidth = Math.max(m.lw * 0.8, m.hh * 0.025); ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
  }

  // V3 发光点光晕（灯笼鱼）: additive halos at the photophores, pulsing in a ripple.
  function drawPhotophores(ctx, m, o) {
    const P = m.photo, prev = ctx.globalCompositeOperation, ga = ctx.globalAlpha, spr = glowSprite(P.hue);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < P.pts.length; i++) {
      const q = P.pts[i], p = at(m, q[0]), d = q[1] * m.hh;
      const x = p.x - p.nx * d, y = p.y - p.ny * d, R = m.hh * 0.42 * (0.75 + 0.25 * Math.sin(o.time * 3 - i * 0.7));
      ctx.globalAlpha = ga * 0.75; ctx.drawImage(spr, x - R, y - R, R * 2, R * 2);
    }
    ctx.globalAlpha = ga; ctx.globalCompositeOperation = prev;
  }

  function drawGlints(ctx, m, o) {
    if (!m.glints.length) return;
    const prev = ctx.globalAlpha; ctx.fillStyle = 'rgb(255,250,205)';
    for (const g of m.glints) {
      const tw = Math.pow(0.5 + 0.5 * Math.sin(o.time * g[3] + g[2]), 3); if (tw < 0.05) continue;
      let x, y;
      if (m.plan === 'ray') { x = (g[0] - 0.5) * -m.L * 0.9; y = g[1] * m.span * 0.3; }
      else { const p = at(m, g[0]), d = g[1] * (g[1] < 0 ? profTop(m, g[0]) : profBot(m, g[0])) * m.hh; x = p.x - p.nx * d; y = p.y - p.ny * d; }
      const r = (1.2 / m.ppu + m.Hd * 0.06) * g[4] * (0.5 + tw * 0.7);
      ctx.globalAlpha = prev * tw;
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.28, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.28, y); ctx.closePath();
      ctx.moveTo(x - r * 0.75, y); ctx.lineTo(x, y + r * 0.2); ctx.lineTo(x + r * 0.75, y); ctx.lineTo(x, y - r * 0.2); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = prev;
  }

  // Cached radial glow sprite (one per hue) — the only "gradient" used at draw time.
  const _glow = new Map();
  function glowSprite(hue) {
    const key = Math.round(hue); let s = _glow.get(key); if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `hsla(${key},100%,75%,0.9)`); gr.addColorStop(0.35, `hsla(${key},100%,60%,0.35)`); gr.addColorStop(1, `hsla(${key},100%,50%,0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); _glow.set(key, s); return s;
  }

  function drawRay(ctx, m, B, o) {
    const ph = m.ph, L = m.L, half = m.span / 2, phs = o.phase, TW = m.TW, TH = m.TH, Lw = L * 1.08;
    // tail whip
    ctx.beginPath(); ctx.moveTo(-L / 2 + L * 0.02, 0);
    const tl = (ph.tail.len || 0.6) * L * 0.8;
    for (let i = 1; i <= 6; i++) { const u = i / 6; ctx.lineTo(-L / 2 - u * tl, Math.sin(phs * 0.8 - u * 3) * u * L * 0.05); }
    ctx.strokeStyle = ph.tailColor ? hsl(ph.tailColor, 0, 0.95) : hsl(ph.base, -8, 0.95); ctx.lineWidth = Math.max(m.lw, L * (ph.rayShape === 'disc' ? 0.03 : 0.02)); ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt'; // V4-C: tailColor
    // body strips with flapping wings
    const R = m.ppu * m.span < 50 ? 10 : m.ppu * m.span < 140 ? 18 : 28, sw = (0.6 + 0.4 * o.swim) * (ph.rayShape === 'disc' ? 0.3 : 1); // V4-C: a disc ripples, it doesn't flap
    const Y = v => { const a = Math.abs(v), lift = Math.sin(phs - a * 1.4); return Math.sign(v) * half * a * (1 - 0.34 * a * (0.5 + 0.5 * lift) * sw); };
    const DX = v => { const a = Math.abs(v); return -a * a * L * 0.05 * Math.cos(phs - a * 1.4) * sw; };
    for (let j = 0; j < R; j++) {
      const v0 = -1 + 2 * j / R, v1 = v0 + 2 / R, vc = (v0 + v1) / 2;
      const ya = Y(v0), yb = Y(v1), dx = DX(vc);
      ctx.drawImage(m.tex, 0, (v0 + 1) / 2 * TH, TW, TH / R, -L / 2 + dx, ya - 0.3, Lw, yb - ya + 0.6);
    }
    // eyes at the sides of the head, cephalic lobes curl
    const er = Math.max(1.2 / m.ppu, L * 0.022);
    for (const sg of [-1, 1]) {
      const ex = L * 0.4 + DX(0.17), ey = Y(sg * 0.17);
      ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fillStyle = m.eyeIris; ctx.fill();
      ctx.beginPath(); ctx.arc(ex + er * 0.2, ey, er * 0.55, 0, TAU); ctx.fillStyle = m.pupil; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(L * 0.49, Y(-0.1)); ctx.quadraticCurveTo(L * 0.52, 0, L * 0.49, Y(0.1));
    ctx.strokeStyle = m.mouthCol; ctx.lineWidth = Math.max(m.lw, L * 0.01); ctx.stroke();
    drawGlints(ctx, m, o);
  }

  function drawPapillae(ctx, m, o) {
    ctx.beginPath();
    for (const q of m.papillae) {
      const p = at(m, q[0]), d = profTop(m, q[0]) * m.hh * 0.85, h = q[1] * m.hh * (1 + 0.15 * Math.sin(o.time * 1.5 + q[2]));
      const bx = p.x + p.nx * d, by = p.y + p.ny * d, w = m.L * 0.022;
      const cx = Math.cos(p.a), sy = Math.sin(p.a);
      ctx.moveTo(bx + cx * w, by + sy * w); ctx.quadraticCurveTo(bx + p.nx * h * 1.1, by + p.ny * h * 1.1, bx - cx * w, by - sy * w);
    }
    ctx.fillStyle = hsl(m.ph.second, 0, 0.95); ctx.fill();
    ctx.strokeStyle = hsl(m.ph.base, -30, 0.5); ctx.lineWidth = m.lw * 0.7; ctx.stroke();
    // feeding tentacles at the front
    const p = at(m, 0.0); ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      const a = p.a + i * 0.35 + Math.sin(o.time * 1.2 + i) * 0.12, l = m.hh * (0.55 + 0.1 * Math.abs(i));
      const ex = p.x + Math.cos(a) * l, ey = p.y + Math.sin(a) * l; ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey);
      ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(a + 0.6) * l * 0.3, ey + Math.sin(a + 0.6) * l * 0.3);
      ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(a - 0.6) * l * 0.3, ey + Math.sin(a - 0.6) * l * 0.3);
    }
    ctx.strokeStyle = hsl(m.ph.second, 10, 0.9); ctx.lineWidth = Math.max(m.lw, m.L * 0.012); ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
  }

  /*
   * draw(ctx, model, x, y, opts)
   * opts: { t (s), phase (swim-wave phase; default t·freq), time (s, for twinkle/flutter), facing ±1 (|f|<1 = mid-turn),
   *         scale, swim (0..1.5 intensity), bend (-1..1 C-bend), halo (draw glow sprite for glow fish),
   *         puff (0..1 puffer inflation; default: occasional automatic puffing) }
   */
  function draw(ctx, m, x, y, opts = {}) {
    const ph = m.ph;
    const o = { t: 0, facing: 1, scale: 1, swim: ph.swimK ?? 1, bend: 0, halo: false };
    Object.assign(o, opts);
    if (o.phase == null) o.phase = o.t * (opts.freq || ph.swim.freq);
    if (o.time == null) o.time = o.t;
    m._ph = o.phase;
    ctx.save(); ctx.translate(x, y);
    if (o.halo && ph.special.glow) {
      const R = Math.max(m.L, m.Hd) * 0.9 * o.scale * (0.9 + 0.1 * Math.sin(o.time * 2));
      const prev = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.55;
      ctx.drawImage(glowSprite(ph.special.glowHue ?? 175), -R, -R, R * 2, R * 2);
      ctx.globalAlpha /= 0.55; ctx.globalCompositeOperation = prev;
    }
    ctx.scale(o.facing * o.scale, o.scale); ctx.translate(m.ox, 0);
    const B = ctx.getTransform();
    const pxScale = Math.hypot(B.a, B.b), pxLen = m.L * pxScale;
    if (m.plan === 'ray') { drawRay(ctx, m, B, o); ctx.restore(); return; }
    let N = pxLen < 50 ? 10 : pxLen < 120 ? 14 : pxLen < 220 ? 20 : 26;
    if (m.plan === 'eel') N = Math.round(N * 1.5); else if (m.plan === 'seahorse') N = Math.max(24, Math.round(N * 1.4));
    if (m.segK !== 1) N = Math.round(N * m.segK); // V3 very long bodies
    N = Math.min(MAXN, m.plan === 'seahorse' ? N : Math.max(6, Math.round(N * SLICE_K)));
    m.pz = m.puffer ? clamp(o.puff ?? PUFF_OVERRIDE ?? autoPuff(m, o.time), 0, 1) : 0;
    const M = pxLen < 60 ? 5 : 9, lod = pxLen < 40 ? 0 : 1;
    m.small = pxLen < 45;
    sampleSpine(m, o, N);
    for (const f of m.fins) if (!f.front) drawFin(ctx, m, f, o, f.s1 - f.s0 < 0.06 ? 2 : M);
    drawTail(ctx, m, o, lod);
    if (m.plan === 'slug') drawPapillae(ctx, m, o);
    if (m.hammer) drawHammer(ctx, m, B, o, 'plate');
    drawBody(ctx, m, B, N);
    if (m.pz > 0.2) drawPufferSpines(ctx, m);
    if (m.photo && pxLen > 30) drawPhotophores(ctx, m, o);
    for (const f of m.fins) if (f.front) drawFin(ctx, m, f, o, M);
    if (!m.small) drawPectoral(ctx, m, B, o);
    if (m.plan !== 'slug') drawHead(ctx, m, B, o);
    drawGlints(ctx, m, o);
    ctx.restore();
  }

  // V3 puffer: unless the caller drives opts.puff, a puffer blows itself up now and then (every ~15 s).
  let PUFF_OVERRIDE = null;
  function autoPuff(m, time) {
    const c = m.puffer.cycle, u = (((time || 0) + c * 0.6) % c) / c;
    return u < 0.05 ? sstep(u / 0.05) : u < 0.2 ? 1 : u < 0.28 ? 1 - sstep((u - 0.2) / 0.08) : 0;
  }
  /** Force every puffer drawn until reset (null) to this inflation — fishing sets 1 while one is hooked. */
  function setPuffOverride(v) { PUFF_OVERRIDE = v == null ? null : clamp(Number(v) || 0, 0, 1); }

  /** 画质: scales the slice count (Quality, js/render/viewport.js). */
  function setSliceScale(k) { SLICE_K = Math.max(0.4, Math.min(1, Number(k) || 1)); }
  return { build, draw, normalize, PROFILES, TAILS, hexToHsl, glowSprite, setSliceScale, setPuffOverride };
})();
