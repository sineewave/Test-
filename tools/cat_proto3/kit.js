'use strict';
// Shared drawing kit (copied from cat_proto2/b_common.js for round 3: variants 4A / 4B / 4C).
// Everything is procedural: Catmull-Rom shapes, tapered brush strokes, paper grain, offscreen buffers.
const K = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => u * u * (3 - 2 * u);
  const easeOut = u => 1 - (1 - u) * (1 - u);
  const easeIn = u => u * u;
  const back = u => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
  /** Deterministic pseudo-random generator (mulberry32). */
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  /** Smooth 1-D value noise (for line wobble). */
  function noise1(x, seed = 0) {
    const i = Math.floor(x), f = x - i;
    const h = n => { const s = Math.sin((n + seed * 57.3) * 127.1) * 43758.5453; return s - Math.floor(s); };
    return lerp(h(i), h(i + 1), ease(f)) * 2 - 1;
  }

  /** Catmull-Rom spline through control points [[x,y],...] → dense point list. */
  function cr(ctrl, closed = true, seg = 8) {
    const n = ctrl.length, out = [];
    const P = i => closed ? ctrl[(i + n) % n] : ctrl[clamp(i, 0, n - 1)];
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let k = 0; k < seg; k++) {
        const t = k / seg, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    if (!closed) out.push(ctrl[n - 1].slice());
    return out;
  }
  /** Ellipse as a point list (for ink-outlined ovals). */
  function oval(cx, cy, rx, ry, rot = 0, n = 40) {
    const out = [], c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; out.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return out;
  }
  function trace(ctx, pts, closed = true) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (closed) ctx.closePath();
  }
  function fill(ctx, pts, style) { trace(ctx, pts, true); ctx.fillStyle = style; ctx.fill(); }
  function xf(pts, fn) { return pts.map(p => fn(p[0], p[1])); }
  function mirrorX(pts) { return pts.map(p => [-p[0], p[1]]); }

  /**
   * Variable-width ink line along a point list. w = base width; opts:
   *   closed, taper (0..1 end taper for open lines), light [lx,ly] (thinner on the lit side),
   *   jit (width noise), seed, col, minW.
   */
  function ink(ctx, pts, w, o = {}) {
    const n = pts.length; if (n < 2) return;
    const closed = !!o.closed, L = o.light || [-0.55, -0.83], jit = o.jit ?? 0.18, seed = o.seed || 1;
    const taper = o.taper ?? (closed ? 0 : 1), minW = o.minW ?? w * 0.25, pow = o.pow ?? 0.7;
    const left = [], right = [];
    let len = 0; const cum = [0];
    for (let i = 1; i < n; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(len); }
    let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sgn = area > 0 ? -1 : 1; // make (nx,ny) point outward for closed shapes
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const nx = -dy * sgn, ny = dx * sgn;
      const u = len ? cum[i] / len : 0;
      let ww = w;
      if (!closed && taper) { const e = Math.min(u, 1 - u) * 2; ww *= lerp(1, Math.pow(clamp(e * (o.tlen ? 1 / o.tlen : 2.2), 0, 1), pow), taper); }
      if (o.light !== false) ww *= 0.72 + 0.55 * clamp(0.5 - 0.5 * (nx * L[0] + ny * L[1]), 0, 1); // thick on the shadow side
      if (o.wfn) ww *= o.wfn(u, i);
      ww *= 1 + jit * noise1(cum[i] * 0.18, seed);
      ww = Math.max(minW, ww) * 0.5;
      left.push([pts[i][0] + nx * ww, pts[i][1] + ny * ww]); right.push([pts[i][0] - nx * ww, pts[i][1] - ny * ww]);
    }
    ctx.beginPath();
    if (closed) {
      ctx.moveTo(left[0][0], left[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]); ctx.closePath();
      ctx.moveTo(right[n - 1][0], right[n - 1][1]); for (let i = n - 2; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]); ctx.closePath();
      ctx.fillStyle = o.col || '#231c26'; ctx.fill('evenodd');
    } else {
      ctx.moveTo(left[0][0], left[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath(); ctx.fillStyle = o.col || '#231c26'; ctx.fill();
      if (o.cap !== false) { // round the ends slightly
        ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], Math.max(minW * 0.5, 0.01), 0, TAU); ctx.arc(pts[n - 1][0], pts[n - 1][1], Math.max(minW * 0.5, 0.01), 0, TAU); ctx.fill();
      }
    }
  }
  /** Tapered brush stroke along a quadratic curve. */
  function brush(ctx, x0, y0, cx, cy, x1, y1, w, col, o = {}) {
    const pts = []; const N = o.n || 10;
    for (let i = 0; i <= N; i++) { const t = i / N, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; pts.push([a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1]); }
    ink(ctx, pts, w, { col, taper: o.taper ?? 1, light: false, jit: o.jit ?? 0.1, seed: o.seed || 3, minW: o.minW ?? w * 0.08, tlen: o.tlen, pow: o.pow, cap: o.cap });
  }
  /** Simple round-capped line. */
  function line(ctx, pts, w, col, cap = 'round') {
    trace(ctx, pts, false); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke();
  }

  /* ---------- paper grain + offscreen buffers ---------- */
  let grainPat = null, grainCv = null;
  function grain(ctx) {
    if (!grainCv) {
      grainCv = document.createElement('canvas'); grainCv.width = grainCv.height = 160;
      const g = grainCv.getContext('2d'), r = rng(7), id = g.createImageData(160, 160);
      for (let i = 0; i < id.data.length; i += 4) { const v = r(); const k = v < 0.5 ? 0 : 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = k; id.data[i + 3] = Math.abs(v - 0.5) * 70; }
      g.putImageData(id, 0, 0);
      g.globalAlpha = 0.16; g.strokeStyle = '#000'; g.lineWidth = 0.6;
      for (let i = 0; i < 70; i++) { const x = r() * 160, y = r() * 160, a = r() * TAU, l = 3 + r() * 10; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    }
    if (!grainPat || grainPat._ctx !== ctx) { grainPat = ctx.createPattern(grainCv, 'repeat'); grainPat._ctx = ctx; }
    return grainPat;
  }
  const bufs = new Map();
  function buffer(w, h, slot = 0) {
    const key = w + 'x' + h + ':' + slot; let c = bufs.get(key);
    if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; bufs.set(key, c); if (bufs.size > 40) bufs.delete(bufs.keys().next().value); }
    return c;
  }
  /** Draw fn into an offscreen copy of ctx (same transform), run post(bctx), composite back. */
  function layer(ctx, fn, post, alpha = 1, slot = 0, filter = null) {
    const cv = ctx.canvas, b = buffer(cv.width, cv.height, slot), g = b.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.clearRect(0, 0, b.width, b.height);
    g.setTransform(ctx.getTransform());
    fn(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (post) post(g, b);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha *= alpha; if (filter) ctx.filter = filter; ctx.drawImage(b, 0, 0); ctx.restore();
    return b;
  }

  /* ---------- colour ---------- */
  function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, u) { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], u)).toString(16).padStart(2, '0')).join(''); }
  function rgba(c, a) { const A = hex(c); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; }

  /* ---------- shared props ---------- */
  /** Point on a quadratic. */
  function qpt(x0, y0, cx, cy, x1, y1, t) { const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; return [a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1]; }
  /** Rod geometry: grip point, angle (rad, 0 = +x), length, bend toward the line → { pts, tip }. */
  function rodPts(gx, gy, ang, len, bend) {
    const tipStraight = [gx + Math.cos(ang) * len, gy + Math.sin(ang) * len];
    const nx = -Math.sin(ang), ny = Math.cos(ang); // bend pulls toward +normal (down for rods pointing right/up)
    const cx = gx + Math.cos(ang) * len * 0.55 + nx * bend * len * 0.18, cy = gy + Math.sin(ang) * len * 0.55 + ny * bend * len * 0.18;
    const tip = [tipStraight[0] + nx * bend * len * 0.42, tipStraight[1] + ny * bend * len * 0.42];
    const pts = []; for (let i = 0; i <= 16; i++) pts.push(qpt(gx, gy, cx, cy, tip[0], tip[1], i / 16));
    return { pts, tip };
  }
  /** Seeded set of fish-colour pairs reused by the "celebrate" fish. */
  const FISH = { body: '#ff9a5c', belly: '#ffe0b0', fin: '#ff7448', stripe: '#d85a3a' };

  /** Cycle helpers: phase in [0,1) for period p. */
  const cyc = (t, p, off = 0) => ((t / p + off) % 1 + 1) % 1;
  /** Piecewise keyframes: keys [[u, value], ...] (u ascending), eased. */
  function keys(u, ks, fn = ease) {
    if (u <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) if (u <= ks[i][0]) { const a = ks[i - 1], b = ks[i]; return lerp(a[1], b[1], fn((u - a[0]) / (b[0] - a[0] || 1))); }
    return ks[ks.length - 1][1];
  }

  /** Expression presets shared by all three directions (each style renders them its own way). */
  const EXPR = {
    neutral: { eye: 'open', open: 1, brow: 0, browY: 0, mouth: 'w', ear: 0 },
    happy: { eye: 'happy', open: 1, brow: -0.1, browY: -1, mouth: 'open', blush: 1, ear: -0.1, mark: 'note' },
    surprise: { eye: 'wide', open: 1.15, pupil: 0.55, brow: -0.3, browY: -3, mouth: 'o', ear: -0.25, mark: 'bang' },
    serious: { eye: 'squint', open: 0.55, brow: 0.55, browY: 1.2, mouth: 'grit', ear: 0.15, sweat: 1, look: 0.6 },
    sleepy: { eye: 'closed', open: 0, brow: -0.15, browY: 0.5, mouth: 'yawn', ear: 0.45, mark: 'z' },
    sad: { eye: 'teary', open: 0.95, brow: -0.6, browY: -0.5, mouth: 'wobble', ear: 0.6, tear: 1 },
    smug: { eye: 'smug', open: 0.5, brow: 0.2, browY: 0, browSplit: 1, mouth: 'smirk', ear: -0.05, tilt: -0.12, mark: 'spark', look: 0.7 },
    drowsy: { eye: 'open', open: 0.5, brow: 0, browY: 0.4, mouth: 'w', ear: 0.08 },
    focus: { eye: 'open', open: 0.8, brow: 0.3, browY: 0.6, mouth: 'flat', ear: 0, look: 0.8 },
  };
  const EXPR_LIST = [['happy', '开心'], ['surprise', '惊讶（咬钩了！）'], ['serious', '认真（拉鱼）'], ['sleepy', '困'], ['sad', '委屈'], ['smug', '得意']];
  const POSES = [['idle', '待机'], ['walk', '走路'], ['cast', '抛竿'], ['reel', '拉鱼搏斗'], ['swim', '潜水游泳'], ['celebrate', '举鱼庆祝']];

  return { TAU, clamp, lerp, ease, easeOut, easeIn, back, rng, noise1, cr, oval, trace, fill, xf, mirrorX, ink, brush, line, grain, layer, buffer, hex, mix, rgba, qpt, rodPts, FISH, cyc, keys, EXPR, EXPR_LIST, POSES };
})();
