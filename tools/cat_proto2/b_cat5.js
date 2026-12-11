'use strict';
// Direction 5 — 水彩毛绒团子 (painterly): a long-haired white cat with blue-grey points, heterochromia
// (near eye sea-blue, far eye amber) and a long coral knit scarf. Fur is built from layered short strokes
// over a soft gradient, with a fluffy broken silhouette and a watercolour bleed pass.
// Cat5.draw(ctx, x, y, { size, pose, t, view, expr, outfit, coat, facing, grip, lite })
const Cat5 = (() => {
  const { TAU, clamp, lerp, ease, rng, cr, oval, fill, ink, brush, line, trace, mix, rgba, rodPts, cyc, keys, EXPR } = K;
  const COATS = [
    { name: '团子', note: '白 · 蓝灰点色', base: '#fffcf8', shade: '#bfc8de', hi: '#ffffff', point: '#8ea4bd', pointD: '#647d99', line: '#6a7a98', nose: '#f0a3a8', earIn: '#f6c9cc', stripe: null },
    { name: '橘子酱', note: '奶油橘 · 虎斑', base: '#f8dcb4', shade: '#e2b07c', hi: '#fff3df', point: '#d98a45', pointD: '#b86a2f', line: '#a8774e', nose: '#e99089', earIn: '#f6c3b4', stripe: '#dc9a5a' },
    { name: '烟灰', note: '银烟 · 深色点', base: '#c9cfda', shade: '#959fb3', hi: '#eef0f5', point: '#4f5a70', pointD: '#363f52', line: '#4c5670', nose: '#c98a98', earIn: '#e7b9c2', stripe: null },
  ];
  const OUTFITS = [
    { name: '珊瑚长围巾', note: '默认', scarf: '#e98572', scarfD: '#c9614f', scarfHi: '#f6b2a0' },
    { name: '海风草帽', note: '换装 A · 夏日', scarf: '#7fb4d9', scarfD: '#5b8fb8', scarfHi: '#b9daf0', hat: 'sun' },
    { name: '雪绒毛线帽', note: '换装 B · 冰钓', scarf: '#d9a441', scarfD: '#b57f26', scarfHi: '#f2cf86', hat: 'knit' },
  ];
  const EYE_B = ['#bfe7ff', '#5ea9e6', '#245c9e'], EYE_A = ['#ffe6a6', '#f0a93f', '#a8611c'], DARK = '#2f3e55';

  /* ---------------- pose ---------------- */
  function pose(o) {
    const t = o.t || 0, P = { bob: 0, lean: 0, sy: 1, lift: [0, 0], fx: [0, 0], pawN: [9, -30], pawF: [-3, -29], tailA: Math.sin(t * 1.2) * 0.12, rod: null, jump: 0, look: 0, expr: o.expr || 'neutral', blink: 1, fish: null, marks: [], wind: Math.sin(t * 1.7) };
    P.blink = cyc(t, 4.1, 0.2) < 0.035 ? 0 : 1;
    switch (o.pose) {
      case 'walk': { const w = t * TAU * 1.4; P.fx = [Math.sin(w) * 6, -Math.sin(w) * 6]; P.lift = [Math.max(0, Math.cos(w)) * 4, Math.max(0, -Math.cos(w)) * 4]; P.bob = -Math.abs(Math.cos(w)) * 1.8; P.lean = 0.05; P.pawN = [10 + Math.sin(w + 1) * 3, -28]; P.pawF = [-2 - Math.sin(w + 1) * 3, -27]; P.tailA = Math.sin(w) * 0.15; P.wind = Math.sin(t * 3); break; }
      case 'cast': {
        const u = cyc(t, 2.8);
        const ang = keys(u, [[0, -0.75], [0.36, -2.45], [0.46, -0.38], [0.6, -0.55], [1, -0.62]]);
        P.lean = keys(u, [[0, 0], [0.36, -0.12], [0.46, 0.12], [0.7, 0.02], [1, 0]]);
        P.rod = { ang, bend: keys(u, [[0, 0.05], [0.36, -0.25], [0.44, 0.5], [0.55, 0.1], [1, 0.08]]), fly: u > 0.42 ? clamp((u - 0.42) / 0.2, 0, 1) : 0, u };
        P.pawN = [15, -36]; P.pawF = [9, -33]; P.expr = o.expr || (u > 0.3 && u < 0.6 ? 'focus' : 'neutral'); P.fx = [5, -5]; P.wind = Math.sin(t * 2.4) + P.lean * 3; break;
      }
      case 'reel': {
        const j = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
        P.lean = -0.16 + Math.sin(t * 5.3) * 0.04; P.bob = 0.6 + j * 0.4;
        P.rod = { ang: -0.95 + Math.sin(t * 4.1) * 0.12, bend: 0.95 + Math.sin(t * 6) * 0.15, taut: true, crank: t * 9 };
        P.pawN = [16, -34]; P.pawF = [10, -29]; P.expr = o.expr || 'serious'; P.fx = [8, -6]; P.tailA = -0.4 + j * 0.06; P.marks.push('sweat'); P.wind = 1.4 + j * 0.2; break;
      }
      case 'celebrate': {
        const u = cyc(t, 1.1), hop = Math.sin(u * Math.PI);
        P.jump = -hop * 12; P.sy = 1 + (u < 0.12 || u > 0.9 ? -0.06 : 0.04 * hop);
        P.pawN = [22, -98 - hop * 2]; P.pawF = [-18, -98 - hop * 2]; P.fish = { x: 2, y: -104 - hop * 2, wig: Math.sin(t * 14) * 0.12 };
        P.expr = o.expr || 'happy'; P.tailA = Math.sin(t * 9) * 0.3; P.lift = [hop * 3, hop * 3]; P.marks.push('spark'); P.wind = Math.sin(t * 6) * 1.5; break;
      }
      default: P.sy = 1 + Math.sin(t * 2.1) * 0.012; P.look = Math.sin(t * 0.37) > 0.6 ? 0.6 : 0;
    }
    return P;
  }

  /* ---------------- painterly fur ---------------- */
  function bounds(pts) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; }
  /**
   * Fluffy shape: gradient fill, interior strokes along `flow`, a soft lost-and-found outline, tufts breaking the edge.
   * o: { base, shade, hi, line, seed, tuft (len), n (inner strokes), flow (rad), every (edge step), tip (colour for one end), lw }
   */
  function resample(pts, step) {
    const out = [], n = pts.length; let carry = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let d = carry; while (d < L) { const u = d / L; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); d += step; }
      carry = d - L;
    }
    return out;
  }
  /** Break a smooth outline into leaning fur clumps (pointy-soft teeth biased toward `flow`). */
  function fluffify(pts, T, seed, flow, skip) {
    const P = resample(pts, 1.1), n = P.length, r = rng(seed);
    let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = area > 0 ? -1 : 1, fx = Math.cos(flow), fy = Math.sin(flow);
    const out = [], valleys = [];
    let i = 0;
    while (i < n) {
      const big = r() < 0.22, len = Math.max(3, Math.round((2.6 + r() * 2.6 + (big ? 2.5 : 0)) * Math.max(0.7, T / 3.4))), h = T * 0.62 * (big ? 0.9 + r() * 0.5 : 0.25 + r() * 0.5), lean = 0.55 + r() * 0.25;
      valleys.push(i);
      for (let k = 0; k < len && i < n; k++, i++) {
        const a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; let dx = b[0] - a[0], dy = b[1] - a[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        const nx = -dy * sg, ny = dx * sg, u = k / len;
        let prof = u < lean ? Math.sin(Math.PI / 2 * u / lean) : Math.cos(Math.PI / 2 * (u - lean) / (1 - lean)); prof = Math.pow(Math.max(0, prof), 1.15);
        let hh = h * prof; if (skip && skip(nx, ny)) hh *= 0.15;
        const along = (fx * dx + fy * dy) >= 0 ? 1 : -1; void along;
        out.push([P[i][0] + nx * hh + fx * hh * 0.4, P[i][1] + ny * hh + fy * hh * 0.4, nx, ny, prof]);
      }
    }
    return { pts: out, valleys, sg };
  }
  /**
   * Painterly fur shape: fluffy clumped silhouette, soft gradient, interior strokes along `flow`,
   * a lost-and-found outline, and dark hair partings in the clump valleys on the shadow side.
   * o: { base, shade, hi, line, seed, tuft, n, flow, tipFill, lw, olw, sl, skip }
   */
  function fur(ctx, pts, o) {
    const flow = o.flow ?? Math.PI / 2, lw = o.lw || 1, T = o.tuft ?? 3.2;
    const F = T > 0.3 ? fluffify(pts, T, o.seed || 1, flow, o.skip) : { pts: pts.map(p => [p[0], p[1], 0, 0, 0]), valleys: [] };
    const fp = F.pts;
    const [x0, y0, x1, y1] = bounds(pts), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.max(x1 - x0, y1 - y0) / 2;
    const g = ctx.createLinearGradient(x0 - R * 0.2, y0 - R * 0.25, x1 + R * 0.1, y1 + R * 0.1);
    g.addColorStop(0, o.hi); g.addColorStop(0.42, o.base); g.addColorStop(1, o.shade);
    fill(ctx, fp, g);
    const r = rng((o.seed || 1) * 7 + 3);
    ctx.save(); trace(ctx, fp); ctx.clip();
    { // volume: cool core shadow lower-right, warm bounce at the bottom edge, bright top-left
      const sg = ctx.createRadialGradient(cx + R * 0.45, cy + R * 0.55, R * 0.1, cx + R * 0.35, cy + R * 0.45, R * 1.25);
      sg.addColorStop(0, rgba(o.shade, 0.85)); sg.addColorStop(0.55, rgba(o.shade, 0.35)); sg.addColorStop(1, rgba(o.shade, 0));
      ctx.fillStyle = sg; ctx.fillRect(x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20);
      if (!o.noWarm) { const wg = ctx.createLinearGradient(0, y1 - R * 0.35, 0, y1); wg.addColorStop(0, 'rgba(255,214,170,0)'); wg.addColorStop(1, 'rgba(255,214,170,0.35)'); ctx.fillStyle = wg; ctx.fillRect(x0 - 10, y1 - R * 0.4, x1 - x0 + 20, R * 0.5); }
      const hg = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, 0, cx - R * 0.35, cy - R * 0.45, R * 0.7);
      hg.addColorStop(0, rgba(o.hi, 0.9)); hg.addColorStop(1, rgba(o.hi, 0)); ctx.fillStyle = hg; ctx.fillRect(x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20);
    }
    if (o.tipFill) o.tipFill(ctx);
    const n = o.n ?? 26;
    for (let i = 0; i < n; i++) {
      const p = pts[Math.floor(r() * pts.length)], d = 0.08 + r() * 0.85;
      const x = lerp(p[0], cx, d), y = lerp(p[1], cy, d);
      const lit = ((x - cx) * -0.55 + (y - cy) * -0.83) / R;
      const a = flow + (r() - 0.5) * 0.7, L = (3 + r() * 4.5) * (o.sl || 1);
      const col = lit > 0.05 ? rgba(o.hi, 0.8) : rgba(o.shade, 0.5 + 0.35 * r());
      brush(ctx, x, y, x + Math.cos(a) * L * 0.5 + 0.7, y + Math.sin(a) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L, (0.7 + r() * 0.8) * lw, col, { taper: 1, n: 6 });
    }
    ctx.restore();
    ink(ctx, fp, (o.olw || 0.95) * lw, { closed: true, col: rgba(o.line, 0.62), jit: 0.35, seed: o.seed || 2 });
    // hair partings: from each clump valley, a short stroke inward-along-flow (shadow side only)
    for (const vi of F.valleys) {
      const q = fp[vi]; if (!q) continue; const [px, py, nx, ny] = q;
      if (nx * -0.55 + ny * -0.83 > 0.35 || r() < 0.35) continue;
      const L = T * (0.9 + r() * 0.8);
      brush(ctx, px, py, px - nx * L * 0.5 + Math.cos(flow) * L * 0.2, py - ny * L * 0.5 + Math.sin(flow) * L * 0.2, px - nx * L + Math.cos(flow) * L * 0.3, py - ny * L + Math.sin(flow) * L * 0.3, 0.8 * lw, rgba(o.line, 0.5), { taper: 1, n: 5 });
    }
  }

  /* ---------------- face ---------------- */
  function sph(theta, yaw, R) { const a = theta + yaw; return [Math.sin(a) * R, Math.cos(a)]; }
  function eye(ctx, x, y, sc, side, E, P, irisCols, C, lw) {
    const kind = E.eye, rx = 5.2 * sc, ry = 6.2, lx = (E.look || P.look || 0) * 1.4;
    if (kind === 'happy') { brush(ctx, x - rx, y + 1.5, x, y - 5, x + rx, y + 1.5, 1.8 * lw, DARK, { taper: 0.8 }); return; }
    if (kind === 'closed' || P.blink === 0) { brush(ctx, x - rx, y, x, y + 3.5, x + rx, y - 0.3, 1.7 * lw, DARK, { taper: 0.7 }); for (let k = 0; k < 2; k++) brush(ctx, x + side * (rx - 1 - k * 2), y + 0.4 + k * 0.6, x + side * (rx + 0.5 - k * 2), y + 2, x + side * (rx + 1 - k * 2.2), y + 3.4, 0.7 * lw, DARK); return; }
    const wide = kind === 'wide', open = clamp(E.open ?? 1, 0, 1.2);
    // almond: pointed corners, lifted outer corner
    const lidLift = kind === 'smug' ? 0.45 : kind === 'squint' ? 0.5 : 1;
    const top = y - ry * (wide ? 1.1 : 1), bot = y + ry * (kind === 'smug' ? 0.55 : 0.95);
    const shape = cr([[x - side * rx * 1.08, y + 0.6], [x - side * rx * 0.5, top + 0.6], [x + side * rx * 0.35, top], [x + side * rx * 1.12, y - 1.8], [x + side * rx * 0.55, bot - 0.4], [x - side * rx * 0.4, bot]], true, 6);
    ctx.save(); trace(ctx, shape); ctx.clip();
    fill(ctx, shape, '#fbfdff');
    const ix = x + lx, iy = y + 0.4, ir = (wide ? 4.2 : 5.0) * Math.min(1, sc + 0.2);
    const g = ctx.createRadialGradient(ix - 0.8, iy - 1.4, 0.4, ix, iy, ir);
    g.addColorStop(0, irisCols[0]); g.addColorStop(0.55, irisCols[1]); g.addColorStop(1, irisCols[2]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ix, iy, ir * 0.92, ir, 0, 0, TAU); ctx.fill();
    // iris rays
    ctx.strokeStyle = rgba(irisCols[2], 0.35); ctx.lineWidth = 0.35; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; ctx.beginPath(); ctx.moveTo(ix + Math.cos(a) * ir * 0.45, iy + Math.sin(a) * ir * 0.45); ctx.lineTo(ix + Math.cos(a) * ir * 0.9, iy + Math.sin(a) * ir * 0.9); ctx.stroke(); }
    const pw = wide ? 1.2 : kind === 'teary' ? 2.4 : 1.5 + (E.pupil || 0), ph = wide ? 1.3 : kind === 'teary' ? 3.2 : 3.9;
    ctx.fillStyle = DARK; ctx.beginPath(); ctx.ellipse(ix, iy + 0.2, pw * sc, ph, 0, 0, TAU); ctx.fill();
    // lid shadow + highlights
    const sh = ctx.createLinearGradient(0, top, 0, top + 4); sh.addColorStop(0, 'rgba(40,55,85,0.45)'); sh.addColorStop(1, 'rgba(40,55,85,0)'); ctx.fillStyle = sh; ctx.fillRect(x - 9, top - 1, 18, 6);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ix - 1.6 * sc, iy - 2.2, (kind === 'teary' ? 1.9 : 1.4) * sc, kind === 'teary' ? 1.9 : 1.5, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(ix + 1.7 * sc, iy + 2.1, 0.75, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    if (kind === 'teary') { ctx.fillStyle = 'rgba(170,215,245,0.55)'; ctx.fillRect(x - 9, bot - 2.4, 18, 3); }
    // lowered upper lid
    if (open < 0.95 || kind === 'squint' || kind === 'smug') {
      const lidY = top + (bot - top) * (1 - Math.min(open, 1)) * 0.95;
      const tl = kind === 'squint' ? side * 1.6 : kind === 'smug' ? -side * 0.6 : 0;
      ctx.fillStyle = C.base; ctx.beginPath(); ctx.moveTo(x - 10, top - 8); ctx.lineTo(x + 10, top - 8); ctx.lineTo(x + 10, lidY + tl * (side > 0 ? 1 : -1)); ctx.lineTo(x - 10, lidY - tl * (side > 0 ? 1 : -1)); ctx.fill();
      ctx.restore();
      brush(ctx, x - side * rx * 1.08, y + 0.6 - (y - lidY) * 0.6, x, lidY - 0.6, x + side * rx * 1.12, lidY + tl * 0.6, 1.5 * lw, DARK, { taper: 0.5 });
    } else {
      ctx.restore();
      // upper lash line, heavier toward the outer corner, with two lash flicks
      const up = cr([[x - side * rx * 1.08, y + 0.6], [x - side * rx * 0.5, top + 0.6], [x + side * rx * 0.35, top], [x + side * rx * 1.12, y - 1.8]], false, 6);
      ink(ctx, side > 0 ? up : up.slice().reverse(), 1.7 * lw, { light: false, taper: 0.6, wfn: u => side > 0 ? 0.55 + u * 0.7 : 1.25 - u * 0.7, jit: 0.1 });
    }
    brush(ctx, x + side * rx * 1.05, y - 1.8, x + side * (rx + 1.6), y - 3.2, x + side * (rx + 3.2), y - 3.6, 0.9 * lw, DARK);
    brush(ctx, x + side * rx * 0.75, y - 3.4 - (open < 0.95 ? -2 : 0), x + side * (rx + 1), y - 5.5, x + side * (rx + 2.2), y - 6.2, 0.7 * lw, DARK);
    ink(ctx, cr([[x - side * rx * 0.9, bot - 0.6], [x, bot + 0.2], [x + side * rx * 0.8, bot - 1.2]], false, 5), 0.7 * lw, { col: rgba(DARK, 0.5), light: false });
    if (wide) ink(ctx, shape, 1.1 * lw, { closed: true, col: DARK, light: false });
  }
  function mouth(ctx, x, y, E, lw, C) {
    const k = E.mouth, col = rgba(DARK, 0.85);
    if (k === 'w' || k === 'smirk') { const up = k === 'smirk' ? 1.4 : 0; brush(ctx, x - 3.2, y + 0.4, x - 1.5, y + 2.4, x, y + 0.6, 0.85 * lw, col, { taper: 0.6 }); brush(ctx, x, y + 0.6, x + 1.6, y + 2.4 - up, x + 3.4 + up * 0.5, y + 0.2 - up, 0.85 * lw, col, { taper: 0.6 }); return; }
    if (k === 'flat') { brush(ctx, x - 2.4, y + 1.4, x, y + 1.8, x + 2.4, y + 1.2, 0.85 * lw, col); return; }
    if (k === 'wobble') { const p = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push([x - 3.4 + u * 6.8, y + 2.2 + Math.sin(u * TAU * 1.5) * 0.7 - Math.sin(u * Math.PI) * 0.6]); } ink(ctx, p, 0.85 * lw, { col, light: false, taper: 0.6 }); return; }
    let pts;
    if (k === 'open') pts = cr([[x - 3.8, y + 0.2], [x, y + 0.9], [x + 3.8, y + 0.2], [x + 2.2, y + 4.4], [x - 2.2, y + 4.4]], true, 6);
    else if (k === 'o') pts = oval(x, y + 2.3, 1.7, 2.1, 0, 18);
    else if (k === 'yawn') pts = oval(x, y + 2.8, 2.1, 3.2, 0, 18);
    else if (k === 'grit') pts = cr([[x - 3.6, y + 0.8], [x + 3.6, y + 0.4], [x + 3, y + 3.3], [x - 3, y + 3.5]], true, 4);
    if (!pts) return;
    fill(ctx, pts, k === 'grit' ? '#ffffff' : '#9a4b5c');
    if (k === 'open' || k === 'yawn') { ctx.save(); trace(ctx, pts); ctx.clip(); ctx.fillStyle = '#f08a98'; ctx.beginPath(); ctx.ellipse(x, y + 4.6, 2.6, 2, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    if (k === 'grit') line(ctx, [[x - 3, y + 2], [x + 3, y + 1.8]], 0.4 * lw, rgba(DARK, 0.6));
    ink(ctx, pts, 0.85 * lw, { closed: true, col, light: false });
  }
  function marks(ctx, hx, hy, E, P, lw, t) {
    const m = new Set(P.marks); if (E.mark) m.add(E.mark); if (E.sweat) m.add('sweat');
    if (m.has('sweat')) { const x = hx + 24, y = hy - 12 + Math.sin(t * 6) * 0.8; const d = cr([[x, y - 5], [x + 2.6, y], [x, y + 2.4], [x - 2.6, y]], true, 6); fill(ctx, d, 'rgba(190,230,250,0.9)'); ink(ctx, d, 0.8 * lw, { closed: true, col: '#6fa6cf' }); fill(ctx, oval(x - 0.8, y - 0.4, 0.7, 1.2, 0, 8), '#fff'); }
    if (m.has('bang')) { ctx.save(); ctx.translate(hx + 28, hy - 30); ctx.rotate(0.15); const s = 1 + Math.abs(Math.sin(t * 8)) * 0.08; ctx.scale(s, s); fill(ctx, cr([[-2.2, -10], [2.6, -10], [1.1, 2], [-0.9, 2]], true, 3), '#f6a04d'); fill(ctx, oval(0, 5.4, 1.8, 1.8, 0, 12), '#f6a04d'); ctx.restore(); }
    if (m.has('z')) for (let i = 0; i < 2; i++) { const u = cyc(t, 2.4, i * 0.5), x = hx + 22 + u * 8, y = hy - 22 - u * 14, s = 0.7 + i * 0.3; ctx.globalAlpha = Math.sin(u * Math.PI) * 0.85; line(ctx, [[x - 2.5 * s, y - 2.5 * s], [x + 2.5 * s, y - 2.5 * s], [x - 2.5 * s, y + 2.5 * s], [x + 2.5 * s, y + 2.5 * s]], 1.2 * lw, '#5d7896'); ctx.globalAlpha = 1; }
    if (m.has('note')) { const x = hx + 26, y = hy - 24 + Math.sin(t * 4) * 1.5; line(ctx, [[x, y], [x, y - 8], [x + 4, y - 6.5]], 1.1 * lw, '#e98572'); fill(ctx, oval(x - 1.6, y + 0.4, 2, 1.5, -0.4, 12), '#e98572'); }
    if (m.has('spark')) for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1, x = hx + Math.cos(a) * 32, y = hy - 22 + Math.sin(a * 1.3) * 10, s = 1.5 + Math.sin(t * 6 + i) * 0.6; fill(ctx, [[x, y - 3 * s], [x + 0.7 * s, y - 0.7 * s], [x + 3 * s, y], [x + 0.7 * s, y + 0.7 * s], [x, y + 3 * s], [x - 0.7 * s, y + 0.7 * s], [x - 3 * s, y], [x - 0.7 * s, y - 0.7 * s]], 'rgba(255,226,150,0.95)'); }
  }

  function head(ctx, o, P, C, F, lw, yaw, back) {
    const E = Object.assign({}, EXPR[P.expr] || EXPR.neutral), t = o.t || 0, R = 24, Y = yaw * 1.25;
    ctx.save(); if (E.tilt) ctx.rotate(E.tilt);
    const earD = E.ear || 0;
    const ears = [[-0.6, -1], [0.6, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R); return { ex, d, side }; });
    const drawEar = e => {
      const h = 19 * (0.75 + 0.25 * Math.max(e.d, 0.2)), side = e.side;
      ctx.save(); ctx.translate(e.ex * 0.92, -15 + (1 - e.d) * 2); ctx.rotate(side * (0.3 + earD * 0.7) + yaw * 0.1);
      const pts = cr([[-8, 3], [-6.5, -h * 0.5], [side * 1.2, -h], [6.5, -h * 0.48], [8.5, 3]], true, 6);
      fur(ctx, pts, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 30 + side, n: 4, tuft: 2, every: 9, lw,
        tipFill: g => { const gr = g.createLinearGradient(0, -h, 0, -h * 0.35); gr.addColorStop(0, C.pointD); gr.addColorStop(1, rgba(C.point, 0)); g.fillStyle = gr; g.fillRect(-10, -h - 2, 20, h * 0.7); } });
      if (!back) {
        fill(ctx, cr([[-4.2, 1], [-3.2, -h * 0.45], [side * 0.9, -h * 0.8], [3.4, -h * 0.42], [4.4, 1]], true, 5), C.earIn);
        for (let k = 0; k < 3; k++) brush(ctx, -3 + k * 2.6, 3, -2.4 + k * 2.2 - side, -h * 0.2, -1 + k * 1.6 + side * 2, -h * (0.38 + (k % 2) * 0.12), 1.1 * lw, rgba('#ffffff', 0.9));
      }
      ctx.restore();
    };
    ears.filter(e => e.d < 0.6).forEach(drawEar);
    // fluffy head with cheek ruffs
    const tr = 1 - yaw * 0.7;
    const hp = cr([[0, -22], [14, -20], [22.5, -11], [25, 0], [28 + 2 * tr + yaw * 2, 7], [24, 10], [26 * tr + yaw * 4 + 2, 14], [14, 18.5], [0, 20], [-14, 18.5], [-26, 14], [-24, 10], [-29, 7], [-25, 0], [-22.5, -11], [-14, -20]], true, 5);
    fur(ctx, hp, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 7, n: 30, tuft: 3.6, every: 4, lw, flow: Math.PI / 2,
      tipFill: g => {
        if (C.stripe) { for (let k = 0; k < 3; k++) brush(g, -6 + k * 6 + Math.sin(Y) * 6, -22, -5 + k * 6 + Math.sin(Y) * 6, -16, -4 + k * 5 + Math.sin(Y) * 6, -10, 2.2, rgba(C.stripe, 0.8)); }
        // blue-grey mask around the eyes (points), very soft
        const mx = Math.sin(Y) * 9; const gr = g.createRadialGradient(mx, -2, 2, mx, -2, 18); gr.addColorStop(0, rgba(C.point, 0.0)); gr.addColorStop(0.6, rgba(C.point, 0.14)); gr.addColorStop(1, rgba(C.point, 0)); g.fillStyle = gr; g.fillRect(-30, -30, 60, 50);
        g.fillStyle = rgba(C.shade, 0.6); g.beginPath(); g.ellipse(4, 24, 30, 10, 0, 0, TAU); g.fill();
      } });
    ears.filter(e => e.d >= 0.6).forEach(drawEar);
    if (!back) {
      const eyes = [[-0.46, -1], [0.46, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R); return { ex, d, side }; });
      for (const e of eyes) if (e.d > 0.12) eye(ctx, e.ex, 0.5, clamp(e.d, 0.4, 1), e.side, E, P, e.side > 0 ? EYE_B : EYE_A, C, lw);
      // soft brows (whisker-tuft brows)
      for (const e of eyes) if (e.d > 0.2) {
        const side = e.side, by = -9.8 + (E.browY || 0) + (E.browSplit && side < 0 ? -2.2 : 0), a = (E.brow || 0) * side * 0.85 + (E.browSplit && side < 0 ? -0.35 : 0), L = 3.2 * clamp(e.d, 0.5, 1);
        brush(ctx, e.ex - Math.cos(a) * L, by - Math.sin(a) * L, e.ex, by - 1, e.ex + Math.cos(a) * L, by + Math.sin(a) * L, 1.5 * lw, rgba(C.pointD, 0.85), { taper: 0.9 });
      }
      if (E.blush || o.pose === 'celebrate') for (const e of eyes) if (e.d > 0.3) { const gr = ctx.createRadialGradient(e.ex + e.side * 4, 8.5, 0, e.ex + e.side * 4, 8.5, 6); gr.addColorStop(0, 'rgba(245,130,140,0.45)'); gr.addColorStop(1, 'rgba(245,130,140,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(e.ex + e.side * 4, 8.5, 6, 0, TAU); ctx.fill(); }
      const fx = sph(0, Y, R)[0], nx = fx + Math.sin(Y) * 1.5;
      // muzzle fluff
      const mz = cr([[nx - 6, 6], [nx, 4.2], [nx + 6, 6], [nx + 5, 11], [nx, 12.5], [nx - 5, 11]], true, 5);
      fill(ctx, mz, rgba('#ffffff', 0.7));
      const no = cr([[nx - 2.2, 4.6], [nx + 2.2, 4.6], [nx, 7]], true, 5); fill(ctx, no, C.nose); ink(ctx, no, 0.6 * lw, { closed: true, col: rgba(DARK, 0.5) }); fill(ctx, oval(nx - 0.6, 5.1, 0.8, 0.45, 0, 8), 'rgba(255,255,255,0.8)');
      mouth(ctx, nx, 7, E, lw, C);
      for (const side of [-1, 1]) {
        const [wx, d] = sph(side * 0.5, Y, R * 0.9); if (d < -0.1) continue;
        for (let k = 0; k < 3; k++) { const y0 = 7 + k * 1.7, x0 = wx + side * 2, L = 19 + k * 2; brush(ctx, x0, y0, x0 + side * L * 0.55, y0 - 2.4 + k * 1.4, x0 + side * L, y0 - 1 + k * 3.6 + Math.sin(t * 2 + k) * 0.4, 0.6 * lw, rgba(C.line, 0.65), { taper: 1, tlen: 0.7 }); }
      }
    }
    if (F.hat) hat(ctx, F, C, lw, yaw, t);
    marks(ctx, 0, 0, E, P, lw, t);
    ctx.restore();
  }

  function hat(ctx, F, C, lw, yaw, t) {
    if (F.hat === 'sun') {
      const brim = cr([[-36, -14], [-20, -22], [6, -24], [32, -19], [38, -12], [20, -9], [-6, -9], [-30, -9]], true, 6);
      fill(ctx, brim, '#f1dba6'); ctx.save(); trace(ctx, brim); ctx.clip(); for (let i = 0; i < 10; i++) brush(ctx, -36 + i * 8, -10, -32 + i * 8, -18, -30 + i * 8, -24, 0.8, 'rgba(190,150,90,0.4)'); ctx.restore(); ink(ctx, brim, 1.1 * lw, { closed: true, col: rgba('#a8875a', 0.85) });
      const crown = cr([[-16, -19], [-14, -31], [2, -35], [16, -30], [17, -19]], true, 6); fill(ctx, crown, '#f5e3b5'); ink(ctx, crown, 1.1 * lw, { closed: true, col: rgba('#a8875a', 0.85) });
      fill(ctx, cr([[-16, -24.5], [17, -24.5], [17.2, -19.5], [-16.2, -19.5]], true, 2), F.scarf);
      const rb = cr([[-15, -22], [-24, -18 + Math.sin(t * 2) * 1.5], [-30, -10 + Math.sin(t * 2.4) * 2]], false, 6); ink(ctx, rb, 2.6, { col: F.scarf, light: false, taper: 0.5 });
      fill(ctx, oval(12, -23, 3, 2.4, 0, 12), '#fff3f0'); fill(ctx, oval(12, -23, 1.2, 1.2, 0, 8), '#f6b45a');
      return;
    }
    const body = cr([[-25, -8], [-22, -22], [-10, -31], [4, -33], [17, -28], [25, -17], [26, -8]], true, 7);
    fur(ctx, body, { base: '#f4ede2', shade: '#d8cdbd', hi: '#ffffff', line: '#9b8f80', seed: 77, n: 26, tuft: 1.6, every: 6, lw, flow: Math.PI / 2, sl: 0.6 });
    const cuff = cr([[-27, -10], [0, -14], [27, -10], [27.5, -3], [0, -6.5], [-27.5, -3]], true, 5); fill(ctx, cuff, F.scarf);
    ctx.save(); trace(ctx, cuff); ctx.clip(); for (let i = -28; i < 28; i += 2.4) line(ctx, [[i, -15], [i, 0]], 0.5, rgba(F.scarfD, 0.6)); ctx.restore(); ink(ctx, cuff, 1.1 * lw, { closed: true, col: rgba(F.scarfD, 0.9) });
    const pp = oval(4, -36, 7, 6.4, 0, 30); fur(ctx, pp, { base: F.scarfHi, shade: F.scarf, hi: '#fff6e6', line: F.scarfD, seed: 79, n: 8, tuft: 2.4, every: 3, lw, sl: 0.5 });
  }

  /* ---------------- body ---------------- */
  function scarfBand(ctx, F, lw, yaw, P, t, front) {
    if (!front) { // trailing end, behind the body, flowing in the wind
      const w = P.wind || 0, pts = [];
      for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push([-10 - u * 34, -50 + u * 4 + Math.sin(u * 5 - t * 4) * 2.6 * u - w * u * 5]); }
      const top = pts.map(([x, y]) => [x, y - 3.4]), bot = pts.map(([x, y]) => [x, y + 3.4]).reverse();
      const sh = top.concat(bot); fill(ctx, sh, F.scarfD);
      ctx.save(); trace(ctx, sh); ctx.clip(); for (let i = 0; i < 10; i++) line(ctx, [[pts[i][0], pts[i][1] - 3], [pts[i][0] + 1, pts[i][1] + 3]], 0.5, rgba('#ffffff', 0.25)); ctx.restore();
      ink(ctx, sh, 0.9 * lw, { closed: true, col: rgba(F.scarfD, 0.9), light: false });
      const e = pts[10]; for (let k = 0; k < 4; k++) brush(ctx, e[0] + 0.5, e[1] - 3 + k * 2, e[0] - 3, e[1] - 3 + k * 2.2, e[0] - 5.5 - k * 0.3, e[1] - 2.5 + k * 2.4 + Math.sin(t * 5 + k), 1, F.scarf);
      return;
    }
    const top = cr([[-18, -55], [-8, -51.5], [4, -51], [17, -54.5]], false, 5), bot = cr([[18, -46], [6, -42], [-6, -42.4], [-18, -46.5]], false, 5);
    const band = top.concat(bot);
    fill(ctx, band, F.scarf);
    ctx.save(); trace(ctx, band); ctx.clip();
    const g = ctx.createLinearGradient(-18, -55, 18, -42); g.addColorStop(0, rgba(F.scarfHi, 0.8)); g.addColorStop(0.55, rgba(F.scarf, 0)); g.addColorStop(1, rgba(F.scarfD, 0.85)); ctx.fillStyle = g; ctx.fillRect(-22, -60, 44, 22);
    for (let i = 0; i <= 14; i++) { const u = i / 14, a = top[Math.round(u * (top.length - 1))], b = bot[Math.round((1 - u) * (bot.length - 1))]; line(ctx, [[a[0], a[1] + 0.6], [b[0], b[1] - 0.4]], 0.7, rgba(F.scarfD, 0.55)); }
    brush(ctx, -15, -49.5, 0, -45.5, 15, -49, 1.0 * lw, rgba(F.scarfHi, 0.9));
    ctx.restore(); ink(ctx, band, 1.0 * lw, { closed: true, col: rgba(F.scarfD, 0.95), light: false });
    // knot + two hanging ends with cream stripes and fringe
    const kx = 9 + yaw * 4, sw = Math.sin(t * 2) * 0.8 + (P.wind || 0) * 0.7;
    const end = (x0, w0, len, bend, flip) => {
      const pts = cr([[x0 - w0, -45], [x0 + w0, -45], [x0 + w0 + bend * 0.5 + flip, -45 + len * 0.55], [x0 + w0 * 0.9 + bend + flip * 1.5, -45 + len], [x0 - w0 * 0.9 + bend + flip * 1.5, -45 + len], [x0 - w0 + bend * 0.5, -45 + len * 0.5]], true, 5);
      fill(ctx, pts, F.scarf); ctx.save(); trace(ctx, pts); ctx.clip();
      for (const v of [0.62, 0.78]) { const y = -45 + len * v; ctx.fillStyle = rgba('#fff6ea', 0.9); ctx.fillRect(x0 - 10 + bend * v, y, 22, 2); }
      for (let i = 0; i < 4; i++) line(ctx, [[x0 - w0 + i * w0 * 0.66 + 0.6, -45], [x0 - w0 + i * w0 * 0.66 + bend + 0.6, -45 + len]], 0.6, rgba(F.scarfD, 0.5));
      ctx.fillStyle = rgba(F.scarfD, 0.35); ctx.fillRect(x0 + w0 * 0.2 + bend * 0.5, -46, 8, len + 2); ctx.restore();
      ink(ctx, pts, 0.95 * lw, { closed: true, col: rgba(F.scarfD, 0.95), light: false });
      for (let k = 0; k < 4; k++) { const fx = x0 - w0 * 0.8 + bend + flip * 1.5 + k * w0 * 0.55; brush(ctx, fx, -45 + len - 0.4, fx + 0.2, -43 + len, fx - 0.3 + Math.sin(t * 4 + k) * 0.6, -41.4 + len, 1.0, F.scarfD); }
    };
    end(kx + 3, 3.4, 13, sw * 1.6 + 3, 1.2);
    end(kx, 3.8, 19, sw, 0);
    const kn = oval(kx, -45.5, 4.6, 3.8, 0.3, 18); fill(ctx, kn, F.scarf); ctx.fillStyle = rgba(F.scarfHi, 0.8); ctx.beginPath(); ctx.ellipse(kx - 1.4, -47, 2, 1.2, 0.3, 0, TAU); ctx.fill(); ink(ctx, kn, 1.0 * lw, { closed: true, col: rgba(F.scarfD, 0.95), light: false });
  }

  function tail(ctx, C, lw, P, t, back) {
    const a = P.tailA, dir = back ? 1 : -1, bx = back ? 6 : -15, by = -9;
    const sp = cr([[bx, by], [bx + dir * 16, by - 1 + a * 6], [bx + dir * 28, by - 10], [bx + dir * 32 + Math.sin(a) * 4, by - 26], [bx + dir * 29 + Math.sin(a) * 6, by - 40], [bx + dir * 21 + Math.sin(a) * 6, by - 47]], false, 6);
    // plume outline from the spine
    const L = [], Rr = [];
    for (let i = 0; i < sp.length; i++) {
      const p = sp[i], q = sp[Math.min(sp.length - 1, i + 1)], o = sp[Math.max(0, i - 1)];
      let dx = q[0] - o[0], dy = q[1] - o[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const u = i / (sp.length - 1), w = (4 + Math.sin(Math.min(1, u * 1.2) * Math.PI) * 6.5) * (u > 0.85 ? (1 - u) * 6.6 : 1) + 0.6;
      L.push([p[0] - dy * w, p[1] + dx * w]); Rr.push([p[0] + dy * w, p[1] - dx * w]);
    }
    const pts = L.concat(Rr.reverse());
    fur(ctx, pts, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 13, n: 22, tuft: 3.8, every: 4, lw, flow: -Math.PI / 2 + dir * 0.6,
      tipFill: g => { const e = sp[sp.length - 2]; const gr = g.createRadialGradient(e[0], e[1], 1, e[0], e[1], 15); gr.addColorStop(0, C.pointD); gr.addColorStop(0.55, rgba(C.point, 0.75)); gr.addColorStop(1, rgba(C.point, 0)); g.fillStyle = gr; g.fillRect(e[0] - 20, e[1] - 20, 40, 40); if (C.stripe) for (let k = 2; k < sp.length - 4; k += 5) { const p = sp[k]; g.fillStyle = rgba(C.stripe, 0.6); g.beginPath(); g.ellipse(p[0], p[1], 9, 2, 0.6 * dir, 0, TAU); g.fill(); } } });
  }

  function limb(ctx, sx, sy, px, py, C, lw, under, mid, w = 7) {
    const mx = mid ? mid[0] : (sx + px) / 2 + 2, my = mid ? mid[1] : Math.max(sy, py) + 1;
    const sp = cr([[sx, sy], [mx, my], [px, py]], false, 5);
    const L = [], R = [];
    for (let i = 0; i < sp.length; i++) { const p = sp[i], q = sp[Math.min(sp.length - 1, i + 1)], o = sp[Math.max(0, i - 1)]; let dx = q[0] - o[0], dy = q[1] - o[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; const ww = w * 0.5 * (1 - i / sp.length * 0.2); L.push([p[0] - dy * ww, p[1] + dx * ww]); R.push([p[0] + dy * ww, p[1] - dx * ww]); }
    const pts = L.concat(R.reverse());
    fur(ctx, pts, { base: under ? C.shade : C.base, shade: under ? mix(C.shade, C.line, 0.25) : C.shade, hi: under ? C.base : C.hi, line: C.line, seed: 41 + (under ? 1 : 0), n: 6, tuft: 2, every: 7, lw, sl: 0.6 });
    const pw = cr([[px - 4.4, py + 0.6], [px - 3, py - 3.2], [px + 1.6, py - 3.8], [px + 4.8, py - 0.6], [px + 3.8, py + 3.6], [px - 2, py + 4]], true, 5);
    fur(ctx, pw, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 43, n: 0, tuft: 1.4, every: 5, lw, tipFill: g => { g.fillStyle = rgba(C.point, 0.45); g.beginPath(); g.ellipse(px + 1, py + 3, 5, 2.4, 0, 0, TAU); g.fill(); } });
    line(ctx, [[px + 0.4, py + 1], [px + 0.8, py + 3.4]], 0.6 * lw, rgba(C.line, 0.8)); line(ctx, [[px + 2.6, py + 0.4], [px + 3, py + 2.8]], 0.6 * lw, rgba(C.line, 0.8));
  }
  function footP(ctx, x, y, C, lw, seed) {
    const p = cr([[x - 6.4, y], [x - 5.6, y - 5], [x, y - 6.2], [x + 6, y - 4.8], [x + 6.8, y]], true, 5);
    fur(ctx, p, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed, n: 3, tuft: 1.6, every: 6, lw, skip: (nx, ny) => ny > 0.5, tipFill: g => { g.fillStyle = rgba(C.point, 0.5); g.fillRect(x - 8, y - 2.4, 16, 3); } });
    line(ctx, [[x - 1.3, y - 0.3], [x - 1.3, y - 2.4]], 0.6 * lw, rgba(C.line, 0.9)); line(ctx, [[x + 1.9, y - 0.3], [x + 1.9, y - 2.4]], 0.6 * lw, rgba(C.line, 0.9));
  }
  function fishProp(ctx, x, y, ang, lw, sc) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    const body = cr([[-16, 0], [-6, -8], [8, -7], [16, 0], [8, 7], [-6, 7.4]], true, 6), tl = cr([[-14, 0], [-24, -8], [-21, 0], [-24, 8]], true, 4);
    const g = ctx.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, '#5aa7c9'); g.addColorStop(0.55, '#a8dbe6'); g.addColorStop(1, '#f2f7f4');
    fill(ctx, tl, 'rgba(110,170,200,0.85)'); fill(ctx, body, g);
    ctx.save(); trace(ctx, body); ctx.clip(); for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(40,90,130,0.35)'; ctx.beginPath(); ctx.arc(-8 + i * 3, -3 + (i % 2) * 2, 0.9, 0, TAU); ctx.fill(); } ctx.restore();
    ink(ctx, body, 0.8 * lw, { closed: true, col: 'rgba(40,80,110,0.8)' }); ink(ctx, tl, 0.7 * lw, { closed: true, col: 'rgba(40,80,110,0.7)' });
    fill(ctx, oval(9.5, -1.5, 1.7, 1.7, 0, 10), DARK); fill(ctx, oval(9, -2, 0.6, 0.6, 0, 8), '#fff');
    ctx.restore();
  }

  /* ---------------- swim ---------------- */
  function swim(ctx, o, C, F, lw) {
    const t = o.t || 0, k = t * 5;
    ctx.rotate(Math.sin(t * 1.3) * 0.06);
    // flowing plume tail
    const sp = []; for (let i = 0; i <= 8; i++) { const u = i / 8; sp.push([-22 - u * 38, 2 + Math.sin(k * 0.8 - u * 3) * 5 * u - u * 4]); }
    const L = [], R = []; for (let i = 0; i < sp.length; i++) { const u = i / 8, w = (3 + Math.sin(u * Math.PI * 0.9) * 7) + 0.5; L.push([sp[i][0], sp[i][1] - w]); R.push([sp[i][0], sp[i][1] + w]); }
    fur(ctx, L.concat(R.reverse()), { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 13, n: 14, tuft: 3, every: 4, lw, flow: Math.PI, tipFill: g => { const e = sp[7]; const gr = g.createRadialGradient(e[0], e[1], 1, e[0], e[1], 14); gr.addColorStop(0, C.pointD); gr.addColorStop(1, rgba(C.point, 0)); g.fillStyle = gr; g.fillRect(e[0] - 20, e[1] - 20, 40, 40); } });
    for (const [i, off] of [[0, 0], [1, Math.PI]]) { const a = Math.sin(k + off) * 0.6, lx = -14 + i * 4, ly = 9; limb(ctx, lx, ly, lx - 10 * Math.cos(a), ly + 6 + 6 * Math.sin(a), C, lw, i === 1, null, 7); }
    const body = cr([[-26, -1], [-16, -12], [4, -13], [18, -7], [20, 5], [4, 13], [-16, 13], [-25, 8]], true, 6);
    fur(ctx, body, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 5, n: 28, tuft: 3, every: 5, lw, flow: Math.PI, tipFill: g => { if (C.stripe) for (let s = 0; s < 4; s++) brush(g, -16 + s * 7, -13, -15 + s * 7, -6, -17 + s * 7, 0, 2.4, rgba(C.stripe, 0.7)); } });
    for (const [i, off] of [[0, 0.8], [1, 0.8 + Math.PI]]) { const a = Math.sin(k + off), sx = 10 - i * 4, sy = 5; limb(ctx, sx, sy, sx + 10 + a * 6, sy + 8 - Math.cos(k + off) * 4, C, lw, i === 1, null, 6.6); }
    // head with dive mask + snorkel
    ctx.save(); ctx.translate(28, -6); ctx.scale(0.86, 0.86);
    const P = { blink: cyc(t, 4.1) < 0.035 ? 0 : 1, look: 0.4, marks: [], expr: o.expr || 'focus' };
    head(ctx, Object.assign({}, o, { pose: 'swim' }), P, C, { hat: null }, lw, 0.45, false);
    // snorkel
    const sn = cr([[-12, -6], [-16, -14], [-16, -36], [-11, -42]], false, 6); line(ctx, sn, 5 + lw * 1.6, rgba(DARK, 0.8)); line(ctx, sn, 5, '#ff8a6b'); line(ctx, [[-11, -42], [-7, -43]], 5, '#ff8a6b');
    // mask: rounded glass over both eyes
    const m = cr([[-12, -9], [6, -11], [22, -8], [23, 6], [8, 8], [2, 4], [-4, 8], [-13, 6]], true, 6);
    ctx.fillStyle = 'rgba(190,235,245,0.32)'; trace(ctx, m); ctx.fill();
    ink(ctx, m, 2.6 * lw, { closed: true, col: '#3f8a9a', light: false, jit: 0 });
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-4, -6, 4, 1.4, -0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(14, -6, 3, 1.1, -0.3, 0, TAU); ctx.fill();
    line(ctx, [[-13, -2], [-22, -4]], 2.2, '#3f8a9a');
    ctx.restore();
    for (let i = 0; i < 4; i++) { const u = cyc(t, 2.2, i * 0.25), bx = 16 + Math.sin(u * 9 + i) * 2.5, by = -42 - u * 40; ctx.globalAlpha = 1 - u; ink(ctx, oval(bx, by, 1.4 + i * 0.5, 1.4 + i * 0.5, 0, 14), 0.8, { closed: true, col: '#eaffff', light: false }); ctx.globalAlpha = 1; }
  }

  /* ---------------- main ---------------- */
  function draw(ctx, x, y, o = {}) {
    const size = o.size || 80, s = size / 106, fc = o.facing < 0 ? -1 : 1, t = o.t || 0;
    const C = COATS[o.coat || 0], F = OUTFITS[o.outfit || 0];
    const lw = Math.max(1, 0.85 / s), small = size < 52;
    const view = o.view || '34', yaw = view === 'front' ? 0 : view === 'side' ? 1 : view === 'back' ? 0 : 0.45, back = view === 'back';
    const body = g => {
      g.save(); g.translate(x, y); g.scale(fc * s, s);
      if (o.pose === 'swim') { swim(g, o, C, F, lw); g.restore(); return; }
      const P = pose(o);
      if (o.pose === 'hold' && o.grip) { const lx = (o.grip.x - x) / (fc * s), ly = (o.grip.y - y) / s; P.pawN = [lx, ly]; P.pawF = [lx - 6, ly + 4]; P.fx = [5, -5]; }
      const sh = g.createRadialGradient(0, 0, 2, 0, 0, 26); sh.addColorStop(0, 'rgba(30,40,60,0.28)'); sh.addColorStop(1, 'rgba(30,40,60,0)'); g.fillStyle = sh; g.beginPath(); g.ellipse(0, 0, 28, 5, 0, 0, TAU); g.fill();
      g.translate(0, P.jump); g.rotate(P.lean); g.scale(1, P.sy); g.translate(0, P.bob);
      if (!back) { scarfBand(g, F, lw, yaw, P, t, false); tail(g, C, lw, P, t, false); }
      if (P.pawF && !back) limb(g, -6 + yaw * 4, -42, P.pawF[0], P.pawF[1], C, lw, true, P.midF);
      // haunches + feet
      footP(g, -9 + P.fx[1] * 0.6 + yaw * 3, -P.lift[1], C, lw, 51);
      const bodyPts = cr([[-12, -53], [12, -53], [19, -40], [22, -22], [20, -7], [9, -1.5], [-9, -1.5], [-20, -7], [-22, -22], [-19, -40]], true, 6);
      fur(g, bodyPts, { base: C.base, shade: C.shade, hi: C.hi, line: C.line, seed: 3, n: small ? 10 : 34, tuft: 3.4, every: 5, lw, flow: Math.PI / 2,
        tipFill: gg => { if (C.stripe) for (let k = 0; k < 4; k++) brush(gg, -22, -40 + k * 9, -14, -38 + k * 9, -8, -42 + k * 9, 2.6, rgba(C.stripe, 0.75)); gg.fillStyle = rgba(C.shade, 0.55); gg.beginPath(); gg.ellipse(10, -12, 16, 14, 0, 0, TAU); gg.fill(); } });
      // chest ruff (the signature mane)
      if (!back) {
        const rx0 = yaw * 4;
        const ruff = cr([[rx0 - 16, -52], [rx0 + 16, -52], [rx0 + 18, -41], [rx0 + 11, -31], [rx0 + 3, -26], [rx0 - 4, -28], [rx0 - 12, -32], [rx0 - 18, -41]], true, 6);
        fur(g, ruff, { base: '#ffffff', shade: mix(C.base, C.shade, 0.5), hi: '#ffffff', line: C.line, seed: 21, n: small ? 6 : 26, tuft: 4.4, every: 3, lw, flow: Math.PI / 2, olw: 0.9 });
      }
      footP(g, 8 + P.fx[0] * 0.6 + yaw * 4, -P.lift[0], C, lw, 53);
      if (back) tail(g, C, lw, P, t, true);
      // head
      g.save(); g.translate(1 + yaw * 3, -72);
      head(g, o, P, C, F, lw, back ? 0 : yaw, back);
      g.restore();
      if (!back) scarfBand(g, F, lw, yaw, P, t, true);
      else { const band = cr([[-16, -55], [0, -50.5], [16, -55], [17, -47], [0, -42.5], [-17, -47]], true, 6); fill(g, band, F.scarfD); ink(g, band, lw, { closed: true, col: rgba(F.scarfD, 0.9) }); }
      // rod
      if (P.rod) {
        const gx = P.pawN[0] + 1, gy = P.pawN[1] + 1;
        const rod = rodPts(gx - Math.cos(P.rod.ang) * 9, gy - Math.sin(P.rod.ang) * 9, P.rod.ang, 74, P.rod.bend);
        line(g, rod.pts, 2.4, rgba('#5b4330', 0.9)); line(g, rod.pts, 1.3, '#d8b07a'); line(g, rod.pts.slice(0, 5), 3, '#8a5f3e');
        const tip = rod.tip; let end, ctrl;
        if (P.rod.taut) { end = [tip[0] + 90, tip[1] + 160]; ctrl = [tip[0] + 40, tip[1] + 60]; }
        else { const f = P.rod.fly; end = [lerp(tip[0], 150, f), lerp(tip[1] + 10, 2 + Math.sin(t * 3) * 1.2, f) - Math.sin(f * Math.PI) * 30]; ctrl = [lerp(tip[0], (tip[0] + 150) / 2, f), Math.min(tip[1], end[1]) - 20 * f + 18]; if (P.rod.u < 0.42) { end = [tip[0] + 2, tip[1] + 14]; ctrl = [tip[0] + 1, tip[1] + 7]; } }
        g.beginPath(); g.moveTo(tip[0], tip[1]); g.quadraticCurveTo(ctrl[0], ctrl[1], end[0], end[1]); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(0.8, 0.7 / s); g.stroke();
        if (!P.rod.taut) { const b = oval(end[0], end[1], 2.6, 3.2, 0, 12); fill(g, b, '#fff'); g.save(); trace(g, b); g.clip(); g.fillStyle = '#ff8a6b'; g.fillRect(end[0] - 4, end[1] - 4, 8, 4); g.restore(); }
      }
      if (P.fish) fishProp(g, P.fish.x, P.fish.y, P.fish.wig, lw, 1.5);
      if (!back) limb(g, 9 + yaw * 3, -43, P.pawN[0], P.pawN[1], C, lw, false, P.fish ? [26, -66] : null);
      g.restore();
    };
    if (o.lite) { body(ctx); return; }
    // watercolour: draw once, bleed a blurred copy underneath, then the sharp layer with pigment grain
    const cv = ctx.canvas, b = K.buffer(cv.width, cv.height, 5), bg = b.getContext('2d');
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalCompositeOperation = 'source-over'; bg.globalAlpha = 1; bg.clearRect(0, 0, b.width, b.height);
    bg.setTransform(ctx.getTransform()); body(bg); bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.globalCompositeOperation = 'source-atop'; bg.globalAlpha = 0.35; bg.fillStyle = K.grain(bg); bg.fillRect(0, 0, b.width, b.height); bg.globalAlpha = 1; bg.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dpr = Math.hypot(ctx.getTransform?.().a || 1, 0);
    ctx.globalAlpha = 0.32; ctx.filter = `blur(${Math.max(1.5, 3 * s)}px)`; ctx.drawImage(b, 0, 0);
    ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.drawImage(b, 0, 0); ctx.restore(); void dpr;
  }

  return { id: 5, name: '水彩毛绒团子', draw, COATS, OUTFITS, sizeScale: 1.08, hand: [16, -36], headY: 72, refH: 106 };
})();
