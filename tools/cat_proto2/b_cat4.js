'use strict';
// Direction 4 — 斗篷小旅人 (storybook ink): a small cat in a hooded wool cloak with ear holes,
// a satchel holding 外公's logbook, and a little lantern hooked on the curled tail.
// Cat4.draw(ctx, x, y, { size, pose, t, view, expr, outfit, coat, facing, grip, bust, lite })
//   x,y = ground point (pose 'swim': body centre); size = px from ground to ear tips.
const Cat4 = (() => {
  const { TAU, clamp, lerp, ease, cr, oval, fill, ink, brush, line, trace, mix, rgba, rodPts, cyc, keys, EXPR } = K;
  const INK = '#241a22';
  const COATS = [
    { name: '团子', note: '白猫 · 默认', fur: '#f8f2e7', shade: '#dfd3c3', deep: '#c7b8a6', earIn: '#f4a7a0', nose: '#e0767a', patch: null, tail: null },
    { name: '花卷', note: '三花', fur: '#fbf4e8', shade: '#e2d4c0', deep: '#cbb9a2', earIn: '#f2a39a', nose: '#d86a6c', patch: ['#e58a3a', '#2d2629'], tail: '#e58a3a' },
    { name: '墨点', note: '奶牛 · 黑白', fur: '#f7f1e6', shade: '#dacfbf', deep: '#c4b6a3', earIn: '#d98f8f', nose: '#c45c66', patch: ['#2f2a33', '#2f2a33'], tail: '#2f2a33', tux: true },
  ];
  const OUTFITS = [
    { name: '暮红斗篷', note: '默认 · 羊毛斗篷 + 挎包 + 尾巴提灯', cloak: '#a9483a', cloakD: '#7e3129', lining: '#f0dcb8', trim: '#e9b65a' },
    { name: '苔绿雨蓬 + 草帽', note: '换装 A · 夏日河钓', cloak: '#5d7d4c', cloakD: '#43603a', lining: '#efe2bf', trim: '#d8a447', hat: 'straw' },
    { name: '雪夜毛线帽', note: '换装 B · 冰钓（毛线帽 + 长围巾）', cloak: '#35507a', cloakD: '#253a5b', lining: '#e9e1d2', trim: '#f2c25b', hat: 'knit', scarf: '#d65a4a' },
  ];

  /* ---------------- pose solver ---------------- */
  function pose(o) {
    const t = o.t || 0, P = { bob: 0, lean: 0, sy: 1, lift: [0, 0], fx: [0, 0], pawN: [7, -45], pawF: null, tailA: 0, swing: Math.sin(t * 2.1) * 0.18, rod: null, jump: 0, look: 0, expr: o.expr || 'drowsy', blink: 1, fish: null, marks: [] };
    const bl = cyc(t, 3.7, 0.3); P.blink = bl < 0.04 ? 0.05 : 1;
    switch (o.pose) {
      case 'walk': {
        const w = t * TAU * 1.5;
        P.fx = [Math.sin(w) * 7, Math.sin(w + Math.PI) * 7]; P.lift = [Math.max(0, Math.cos(w)) * 4.5, Math.max(0, Math.cos(w + Math.PI)) * 4.5];
        P.bob = -Math.abs(Math.cos(w)) * 2; P.lean = 0.05; P.swing = Math.sin(w) * 0.35; P.tailA = Math.sin(w) * 0.12; P.hem = Math.sin(w) * 1.6;
        P.pawN = [8 + Math.sin(w + Math.PI) * 1.5, -45]; P.expr = o.expr || 'drowsy'; break;
      }
      case 'cast': {
        const u = cyc(t, 2.8);
        const ang = keys(u, [[0, -0.75], [0.36, -2.45], [0.46, -0.38], [0.6, -0.55], [1, -0.62]], ease);
        P.lean = keys(u, [[0, 0], [0.36, -0.13], [0.46, 0.12], [0.7, 0.02], [1, 0]]);
        P.rod = { ang, bend: keys(u, [[0, 0.05], [0.36, -0.25], [0.44, 0.5], [0.55, 0.1], [1, 0.08]]), fly: u > 0.42 ? clamp((u - 0.42) / 0.2, 0, 1) : 0, u };
        P.pawN = [16, -38]; P.pawF = [9, -36]; P.expr = o.expr || (u > 0.3 && u < 0.6 ? 'focus' : 'drowsy'); P.swing = Math.sin(t * 2.4) * 0.25 - P.lean * 2;
        P.fx = [6, -6]; break;
      }
      case 'reel': {
        const j = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
        P.lean = -0.17 + Math.sin(t * 5.3) * 0.04; P.bob = 0.6 + j * 0.4;
        P.rod = { ang: -0.95 + Math.sin(t * 4.1) * 0.12 + j * 0.02, bend: 0.95 + Math.sin(t * 6) * 0.15, taut: true, crank: t * 9 };
        P.pawN = [17, -36]; P.pawF = [11, -31]; P.expr = o.expr || 'serious'; P.fx = [9, -7]; P.tailA = -0.35 + j * 0.05; P.swing = Math.sin(t * 9) * 0.4;
        P.marks.push('sweat'); break;
      }
      case 'celebrate': {
        const u = cyc(t, 1.1), hop = Math.sin(u * Math.PI);
        P.jump = -hop * 12; P.sy = 1 + (u < 0.12 || u > 0.9 ? -0.06 : 0.04 * hop);
        P.pawN = [27, -104 - hop * 2]; P.pawF = [-24, -104 - hop * 2]; P.midN = [36, -70]; P.midF = [-32, -70]; P.fish = { x: 2, y: -112 - hop * 2, wig: Math.sin(t * 14) * 0.12 };
        P.expr = o.expr || 'happy'; P.tailA = Math.sin(t * 9) * 0.3; P.swing = Math.sin(t * 7) * 0.5; P.lift = [hop * 3, hop * 3]; P.marks.push('spark'); break;
      }
      case 'sleep': P.expr = 'sleepy'; break;
      default: { // idle
        P.sy = 1 + Math.sin(t * 2.2) * 0.012; P.tailA = Math.sin(t * 1.3) * 0.08; P.look = Math.sin(t * 0.37) > 0.6 ? 0.6 : 0;
      }
    }
    return P;
  }

  /* ---------------- parts ---------------- */
  // Sphere projection for facial features: returns [x, depthCos]
  function sph(theta, yaw, R) { const a = theta + yaw; return [Math.sin(a) * R, Math.cos(a)]; }

  function earShape(ctx, bx, by, rot, h, side, C, W, LW, fold) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
    const tipX = side * 1.5 + (fold || 0) * side * 3;
    const out = cr([[-7, 3], [-6, -h * 0.45], [tipX - 1, -h], [tipX + 1.4, -h + 0.6], [6.5, -h * 0.42], [7, 3]], false, 6);
    fill(ctx, out.concat([[0, 6]]), C.earFur || C.fur);
    if (C.earTip) { ctx.save(); trace(ctx, out.concat([[0, 6]])); ctx.clip(); fill(ctx, [[-9, -h * 0.55], [9, -h * 0.62], [9, -h - 4], [-9, -h - 4]], C.earTip); ctx.restore(); }
    fill(ctx, cr([[-3.6, 1.5], [-2.8, -h * 0.4], [tipX * 0.7, -h * 0.74], [3.2, -h * 0.35], [3.8, 1.5]], false, 5), C.earIn);
    ink(ctx, out, LW, { seed: 11 + side * 3, taper: 0.55, light: false, jit: 0.25 });
    ctx.restore();
  }

  function eye(ctx, x, y, sc, side, E, P, C, LW) {
    const rx = 5.0 * sc, ry = 5.7;
    const kind = E.eye, lx = (E.look || P.look || 0) * 1.4 * (side > 0 ? 1 : 0.8);
    if (kind === 'happy') { brush(ctx, x - rx - 0.5, y + 1.5, x, y - 5.5, x + rx + 0.5, y + 1.5, LW * 1.15, INK, { taper: 0.8 }); return; }
    if (kind === 'closed' || (P.blink < 0.2 && kind !== 'wide')) { brush(ctx, x - rx - 0.6, y - 0.2, x, y + 4, x + rx + 0.6, y - 0.4, LW * 1.15, INK, { taper: 0.7 }); brush(ctx, x + side * rx, y - 0.3, x + side * (rx + 2), y - 1.3, x + side * (rx + 3.2), y - 2.4, LW * 0.5, INK); return; }
    let open = E.open; if (kind === 'open' || kind === 'squint' || kind === 'smug') open *= 1;
    const wide = kind === 'wide';
    const R = wide ? 1.12 : 1;
    // eye white/iris
    ctx.save(); trace(ctx, oval(x, y, rx * R, ry * R, 0, 28)); ctx.clip();
    const g = ctx.createLinearGradient(x, y - ry, x, y + ry); g.addColorStop(0, C.iris1 || '#d9822b'); g.addColorStop(1, C.iris0 || '#f6c24d');
    ctx.fillStyle = wide ? '#fffaf0' : g; ctx.fillRect(x - 8, y - 8, 16, 16);
    if (wide) { ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + lx * 0.4, y + 0.4, 3.0 * sc, 0, TAU); ctx.fill(); }
    // pupil
    ctx.fillStyle = INK; ctx.beginPath();
    if (wide) ctx.arc(x + lx * 0.4, y + 0.4, 1.3 * sc, 0, TAU);
    else if (kind === 'teary') ctx.ellipse(x + lx, y + 0.6, 2.5 * sc, 3.2, 0, 0, TAU);
    else ctx.ellipse(x + lx, y + 0.8, 1.25 * sc + (E.pupil || 0), 4.0, 0, 0, TAU);
    ctx.fill();
    // highlights
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath(); ctx.arc(x - 1.4 * sc + lx * 0.3, y - 1.7, kind === 'teary' ? 1.7 : 1.15, 0, TAU); ctx.fill();
    if (kind === 'teary') { ctx.beginPath(); ctx.arc(x + 1.5 * sc, y + 2.2, 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(140,200,240,0.55)'; ctx.fillRect(x - 8, y + ry - 2.2, 16, 3); }
    // upper lid (fur colour) — the sleepy signature
    if (!wide) {
      const lidY = y - ry + 2 * ry * (1 - clamp(open, 0, 1)) * 0.92 * (P.blink < 1 ? 1.6 : 1);
      const tilt = kind === 'smug' ? -side * 0.9 : kind === 'squint' ? side * 1.4 : kind === 'teary' ? -side * 1.2 : 0;
      ctx.fillStyle = C.fur; ctx.beginPath(); ctx.moveTo(x - 9, y - 9); ctx.lineTo(x + 9, y - 9); ctx.lineTo(x + 9, lidY + tilt * 1); ctx.lineTo(x - 9, lidY - tilt * 1); ctx.closePath(); ctx.fill();
      if (kind === 'smug') { ctx.fillStyle = C.fur; ctx.beginPath(); ctx.ellipse(x, y + ry + 2.2, rx * 1.5, 3.4, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
      // heavy lid line with a flick at the outer corner
      const l0 = [x - side * rx * 1.05, lidY - tilt + 0.3], l1 = [x + side * rx * 1.12, lidY + tilt + 0.1];
      brush(ctx, l0[0], l0[1], x, Math.min(l0[1], l1[1]) - 0.9, l1[0], l1[1], LW * 1.35, INK, { taper: 0.35, tlen: 0.25 });
      brush(ctx, l1[0], l1[1], l1[0] + side * 1.4, l1[1] - 0.6, l1[0] + side * 2.8, l1[1] - 2.1, LW * 0.6, INK);
    } else {
      ctx.restore();
      ink(ctx, oval(x, y, rx * R, ry * R, 0, 28), LW * 0.85, { closed: true, jit: 0.2 });
    }
    // lower lid
    brush(ctx, x - rx * 0.8, y + ry * 0.72, x, y + ry * (kind === 'smug' ? 0.55 : 1.15), x + rx * 0.8, y + ry * 0.72, LW * 0.45, INK, { taper: 1 });
  }

  function mouth(ctx, x, y, E, LW, sc) {
    const k = E.mouth, w = 3.4 * sc;
    if (k === 'w' || k === 'smirk') {
      const up = k === 'smirk' ? 1.6 : 0;
      brush(ctx, x - w, y + 0.3 - up * 0.2, x - w * 0.5, y + 2.6, x, y + 0.6, LW * 0.6, INK, { taper: 0.6 });
      brush(ctx, x, y + 0.6, x + w * 0.5, y + 2.6 - up, x + w + up * 0.6, y - up * 0.9, LW * 0.6, INK, { taper: 0.6 });
      return;
    }
    if (k === 'flat') { brush(ctx, x - w * 0.8, y + 1.2, x, y + 1.6, x + w * 0.8, y + 1.0, LW * 0.6, INK); return; }
    if (k === 'wobble') { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12; p.push([x - w * 1.1 + u * w * 2.2, y + 2 + Math.sin(u * TAU * 1.5) * 0.9 - Math.sin(u * Math.PI) * 0.8]); } ink(ctx, p, LW * 0.6, { light: false, taper: 0.6 }); return; }
    let pts;
    if (k === 'open') pts = cr([[x - w * 1.25, y], [x, y + 0.6], [x + w * 1.25, y], [x + w * 0.7, y + 4.4], [x - w * 0.7, y + 4.4]], true, 6);
    else if (k === 'o') pts = oval(x, y + 2.2, 1.9, 2.3, 0, 20);
    else if (k === 'yawn') pts = oval(x, y + 2.8, 2.3, 3.4, 0, 20);
    else if (k === 'grit') pts = cr([[x - w * 1.2, y + 0.6], [x + w * 1.2, y - 0.2], [x + w * 1.0, y + 3.4], [x - w * 1.0, y + 3.6]], true, 4);
    if (!pts) return;
    fill(ctx, pts, k === 'grit' ? '#fffaf0' : '#7a2c36');
    if (k === 'open' || k === 'yawn') { ctx.save(); trace(ctx, pts); ctx.clip(); ctx.fillStyle = '#e8737f'; ctx.beginPath(); ctx.ellipse(x, y + (k === 'yawn' ? 6 : 5), w * 0.8, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    if (k === 'grit') { line(ctx, [[x - w, y + 1.7], [x + w, y + 1.5]], LW * 0.35, INK); line(ctx, [[x, y + 0.3], [x, y + 3.3]], LW * 0.3, INK); }
    ink(ctx, pts, LW * 0.6, { closed: true, jit: 0.2 });
  }

  function marks(ctx, hx, hy, E, P, LW, t) {
    const m = new Set(P.marks); if (E.mark) m.add(E.mark); if (E.sweat) m.add('sweat');
    if (m.has('sweat')) { const x = hx + 22, y = hy - 12 + Math.sin(t * 6) * 0.8; fill(ctx, cr([[x, y - 5], [x + 2.6, y], [x, y + 2.4], [x - 2.6, y]], true, 6), '#bfe6f5'); ink(ctx, cr([[x, y - 5], [x + 2.6, y], [x, y + 2.4], [x - 2.6, y]], true, 6), LW * 0.5, { closed: true }); }
    if (m.has('bang')) { const s = 1 + Math.abs(Math.sin(t * 8)) * 0.08; ctx.save(); ctx.translate(hx + 26, hy - 28); ctx.scale(s, s); ctx.rotate(0.15); fill(ctx, [[-2.2, -10], [2.6, -10], [1.2, 2], [-1, 2]], '#ffd34d'); ink(ctx, [[-2.2, -10], [2.6, -10], [1.2, 2], [-1, 2]], LW * 0.55, { closed: true }); fill(ctx, oval(0.1, 5.2, 1.7, 1.7, 0, 12), '#ffd34d'); ink(ctx, oval(0.1, 5.2, 1.7, 1.7, 0, 12), LW * 0.5, { closed: true }); ctx.restore(); }
    if (m.has('z')) { for (let i = 0; i < 2; i++) { const u = cyc(t, 2.4, i * 0.5), x = hx + 20 + u * 8, y = hy - 22 - u * 14, s = 0.7 + i * 0.3; ctx.globalAlpha = Math.sin(u * Math.PI); line(ctx, [[x - 2.5 * s, y - 2.5 * s], [x + 2.5 * s, y - 2.5 * s], [x - 2.5 * s, y + 2.5 * s], [x + 2.5 * s, y + 2.5 * s]], LW * 0.55, INK); ctx.globalAlpha = 1; } }
    if (m.has('note')) { const x = hx + 24, y = hy - 24 + Math.sin(t * 4) * 1.5; ink(ctx, [[x, y], [x, y - 8], [x + 4, y - 6.5]], LW * 0.5, { light: false, taper: 0 }); fill(ctx, oval(x - 1.6, y + 0.4, 2, 1.5, -0.4, 12), INK); }
    if (m.has('spark')) { for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1, x = hx + Math.cos(a) * 30, y = hy - 22 + Math.sin(a * 1.3) * 10, s = 1.6 + Math.sin(t * 6 + i) * 0.6; fill(ctx, [[x, y - 3 * s], [x + 0.8 * s, y - 0.8 * s], [x + 3 * s, y], [x + 0.8 * s, y + 0.8 * s], [x, y + 3 * s], [x - 0.8 * s, y + 0.8 * s], [x - 3 * s, y], [x - 0.8 * s, y - 0.8 * s]], '#ffe08a'); } }
  }

  /* ---------------- head (with hood) ---------------- */
  function head(ctx, o, P, C, F, LW, yaw, back) {
    const E = Object.assign({}, EXPR[P.expr] || EXPR.drowsy);
    if (P.blink < 1 && E.eye === 'open') E.eye = 'open';
    const R = 22, t = o.t || 0;
    const Y = yaw * 1.25; // projection angle
    const fxOff = Math.sin(Y) * 8;
    ctx.save(); if (E.tilt) ctx.rotate(E.tilt);
    const hoodOn = !F.hat || F.hat === 'straw';
    // --- hood back (behind the head) ---
    if (hoodOn) {
      const hb = cr([[-26 - yaw * 4, -4], [-24 - yaw * 6, -18], [-8 - yaw * 4, -27], [10, -26], [25 - yaw * 2, -14], [27 - yaw * 4, 4], [22, 18], [0, 23], [-22 - yaw * 6, 18]], true, 7);
      fill(ctx, hb, F.cloakD);
      ink(ctx, hb, LW, { closed: true, seed: 21 });
    }
    // --- ears (through the hood) ---
    const earDroop = (E.ear || 0);
    const ears = [[-0.62, -1], [0.62, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R * 0.95); return { ex, d, side }; });
    const earGeom = e => [e.ex * 0.98, -20 + (1 - e.d) * 3, e.side * (0.28 + earDroop * 0.6) + yaw * 0.08, 15 * (0.75 + 0.25 * e.d)];
    for (const e of ears) if (e.d > -0.5) { const [bx, by, rot, h] = earGeom(e); earShape(ctx, bx, by, rot, h, e.side, C, null, LW, earDroop); }
    // --- head ball + cheek tufts ---
    const tuftR = 1 - yaw * 0.85, tuftL = 1 + yaw * 0.2;
    const headPts = cr([
      [0, -20], [13, -18.5], [21.5, -10], [23.5 + yaw * 2, 0], [24 + 4.5 * tuftR + 4.5 * yaw * yaw, 4.5], [22, 6.5], [23 + 3.5 * tuftR, 10.5], [17, 14.5], [7, 17.5],
      [0, 18], [-7, 17.5], [-17, 14.5], [-23 - 3.5 * tuftL, 10.5], [-22, 6.5], [-24 - 4.5 * tuftL, 4], [-23.5, 0], [-21.5, -10], [-13, -18.5],
    ].map(([x, y]) => [x * (1 - yaw * 0.1) + (y > 0 && x > 0 ? yaw * 4 : 0), y]), true, 6);
    // muzzle bump for side views
    fill(ctx, headPts, C.fur);
    ctx.save(); trace(ctx, headPts); ctx.clip();
    // coat patches
    if (C.patch) {
      if (C.tux) { // black mask over the head top/eyes, white muzzle blaze
        fill(ctx, cr([[-30, -30], [30, -30], [30, 4], [18, 8], [fxOff + 6, 1], [fxOff + 2, -10], [fxOff - 2, -10], [fxOff - 6, 1], [-18, 8], [-30, 4]], true, 6), C.patch[0]);
      } else {
        fill(ctx, cr([[-28, -26], [-4, -24], [-6, -12], [-14, -4], [-28, -2]], true, 6), C.patch[1]);
        fill(ctx, cr([[6, -26], [28, -24], [28, 0], [16, -3], [10, -12]], true, 6), C.patch[0]);
      }
    }
    // soft cel shade along the lower-right
    ctx.fillStyle = rgba(C.deep, 0.55); ctx.beginPath(); ctx.ellipse(6, 24, 30, 12, -0.1, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.5); ctx.beginPath(); ctx.ellipse(-8 + fxOff * 0.4, -7, 10, 5, -0.3, 0, TAU); ctx.fill();
    ctx.restore();
    ink(ctx, headPts, LW, { closed: true, seed: 5 });
    if (!back) {
      // --- face ---
      const fx = sph(0, Y, R)[0];
      const eyes = [[-0.46, -1], [0.46, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R); return { ex, d, side }; });
      const ey = 0;
      for (const e of eyes) if (e.d > 0.15) eye(ctx, e.ex, ey, clamp(e.d, 0.45, 1), e.side, E, P, C, LW);
      // brows: short thick dashes (the attitude)
      for (const e of eyes) if (e.d > 0.2) {
        const side = e.side, bx = e.ex, by = ey - 10.2 + (E.browY || 0) + (E.browSplit && side < 0 ? -2.2 : 0);
        const a = (E.brow || 0) * side * 0.9 + (E.browSplit && side < 0 ? -0.35 : 0);
        const L = 3.1 * clamp(e.d, 0.5, 1);
        brush(ctx, bx - Math.cos(a) * L, by - Math.sin(a) * L, bx, by - 0.9, bx + Math.cos(a) * L, by + Math.sin(a) * L, LW * 1.05, C.tux ? '#f3ecdf' : INK, { taper: 0.75 });
      }
      // blush
      if (E.blush || o.pose === 'celebrate') for (const e of eyes) if (e.d > 0.3) { ctx.fillStyle = 'rgba(240,120,120,0.35)'; ctx.beginPath(); ctx.ellipse(e.ex + e.side * 3.5, 7.5, 4.2 * e.d, 2.2, 0, 0, TAU); ctx.fill(); for (let k = 0; k < 3; k++) line(ctx, [[e.ex + e.side * 1.6 + k * 1.6, 8.6], [e.ex + e.side * 1.6 + k * 1.6 + 1, 6.8]], LW * 0.28, 'rgba(200,80,90,0.7)'); }
      // muzzle, nose, mouth
      const nx = fx + Math.sin(Y) * 2.5;
      fill(ctx, cr([[nx - 2.2, 4.4], [nx + 2.2, 4.4], [nx, 6.9]], true, 5), C.nose); ink(ctx, cr([[nx - 2.2, 4.4], [nx + 2.2, 4.4], [nx, 6.9]], true, 5), LW * 0.5, { closed: true });
      mouth(ctx, nx, 6.9, E, LW, 1 - yaw * 0.3);
      // whiskers: long, three per side, past the cheeks
      for (const side of [-1, 1]) {
        const [wx, d] = sph(side * 0.55, Y, R * 0.92); if (d < -0.1) continue;
        const L = 20 + (side > 0 ? yaw * 4 : -yaw * 6);
        for (let k = 0; k < 3; k++) {
          const y0 = 6.5 + k * 1.9, x0 = wx + side * 1;
          brush(ctx, x0, y0, x0 + side * L * 0.55, y0 - 2 + k * 1.6, x0 + side * L, y0 - 1 + k * 4.2 + Math.sin(t * 2 + k) * 0.4, LW * 0.42, C.tux ? '#f4eee4' : INK, { taper: 1, tlen: 0.6 });
        }
      }
    }
    // --- hood cap over the forehead + rim (lining band) ---
    if (hoodOn) {
      const rimC = Math.sin(Y) * 5;
      const rim = cr([[-24.5 - yaw * 2, 3], [-19 + rimC * 0.4, -9.5], [rimC, -13.5], [19 + rimC * 0.6, -9.5], [24.5 - yaw * 2, 3]], false, 8);
      const cap = rim.concat(cr([[27 - yaw * 3, 3], [25.5 - yaw * 2, -14], [10, -27.5], [-8 - yaw * 4, -28.5], [-25 - yaw * 6, -17], [-27 - yaw * 4, 3]], false, 8));
      fill(ctx, cap, o._cloak);
      ctx.save(); trace(ctx, cap); ctx.clip();
      ctx.fillStyle = rgba('#000000', 0.12); ctx.beginPath(); ctx.ellipse(16, -2, 18, 26, 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.12); ctx.beginPath(); ctx.ellipse(-8, -22, 12, 5, -0.25, 0, TAU); ctx.fill();
      // little stitch dashes along the seam
      ctx.setLineDash([1.6, 1.8]); line(ctx, cr([[-14, -21], [0, -25.5], [14, -21]], false, 6), LW * 0.35, rgba(F.lining, 0.9)); ctx.setLineDash([]);
      ctx.restore();
      ink(ctx, cap, LW * 1.05, { closed: true, seed: 33 });
      ink(ctx, rim, LW * 2.2, { col: F.lining, light: false, taper: 0.4, jit: 0.05 });
      ink(ctx, rim.map(p => [p[0], p[1] + 1.6]), LW * 0.4, { light: false, taper: 1, col: rgba(INK, 0.7), tlen: 0.4 });
      // ear holes: dark rims at the ear bases, ears pass through
      for (const e of ears) if (e.d > -0.5) {
        const [bx, by, rot, h] = earGeom(e);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
        fill(ctx, oval(0, 2.3, 7.6, 2.6, 0, 18), F.cloakD); ink(ctx, oval(0, 2.3, 7.6, 2.6, 0, 18), LW * 0.6, { closed: true });
        ctx.restore();
        earShape(ctx, bx, by - 0.5, rot, h * 0.82, e.side, Object.assign({}, C, { earFur: C.fur }), null, LW, earDroop);
      }
    }
    if (F.hat === 'straw' || F.hat === 'knit') hat(ctx, F, LW, yaw, t, earGeom, ears);
    ctx.restore();
    return E;
  }

  function hat(ctx, F, LW, yaw, t, earGeom, ears) {
    if (F.hat === 'straw') {
      const brim = oval(1, -16, 31, 7.5, 0.02, 40);
      const crown = cr([[-15, -16], [-14, -30], [0, -34], [15, -30], [16, -16]], false, 6).concat([[16, -15], [-15, -15]]);
      fill(ctx, brim, '#e6c37a'); ink(ctx, brim, LW, { closed: true, seed: 41 });
      fill(ctx, crown, '#efd08c');
      ctx.save(); trace(ctx, crown); ctx.clip(); for (let i = -16; i < 18; i += 3.2) line(ctx, [[i, -36], [i + 4, -14]], LW * 0.25, 'rgba(160,110,40,0.45)'); ctx.restore();
      fill(ctx, [[-15.4, -21], [16, -21], [16.3, -16.5], [-15.6, -16.5]], '#3f6c78');
      ink(ctx, crown, LW, { closed: true, seed: 42 });
      // a tiny lure pinned to the band
      fill(ctx, oval(9, -19, 2.4, 1.4, 0.3, 12), '#ff8a6b'); line(ctx, [[10.5, -18], [12, -15.5]], LW * 0.3, INK);
      return;
    }
    // knit hat: ribbed cuff, pompom, ear bumps
    const body = cr([[-24, -6], [-22, -20], [-12, -30], [2, -33], [16, -29], [24, -18], [25, -6]], false, 7).concat([[25, -4], [-24, -4]]);
    fill(ctx, body, '#e4dccb');
    ctx.save(); trace(ctx, body); ctx.clip();
    for (let i = -26; i < 28; i += 4) line(ctx, cr([[i, -36], [i + 1, -18], [i, -2]], false, 5), LW * 0.32, 'rgba(120,100,80,0.35)');
    fill(ctx, [[-30, -22], [30, -22], [30, -17], [-30, -17]], '#d65a4a');
    ctx.restore(); ink(ctx, body, LW, { closed: true, seed: 51 });
    const cuff = cr([[-26, -9], [0, -12], [26, -9], [26.5, -2.5], [0, -5], [-26.5, -2.5]], true, 5);
    fill(ctx, cuff, '#d65a4a'); ctx.save(); trace(ctx, cuff); ctx.clip(); for (let i = -28; i < 28; i += 2.6) line(ctx, [[i, -13], [i, 0]], LW * 0.28, 'rgba(90,20,20,0.35)'); ctx.restore(); ink(ctx, cuff, LW, { closed: true });
    const pb = 1 + Math.sin(t * 3) * 0.04, pp = oval(3, -36, 6.5 * pb, 6 * pb, 0, 22);
    fill(ctx, pp, '#f6f0e4'); ink(ctx, pp, LW, { closed: true, jit: 0.45, seed: 9 });
  }

  /* ---------------- body pieces ---------------- */
  function tailAndLantern(ctx, o, P, C, F, LW, yaw, back, lite) {
    const t = o.t || 0, a = P.tailA;
    const bx = back ? 4 : -13 + yaw * 2, by = -11;
    const dir = back ? 1 : -1;
    const tip = [bx + dir * (24 + Math.sin(a) * 4), by - 36 - Math.cos(a) * 2];
    const pts = cr([[bx, by], [bx + dir * 14, by - 1 + a * 6], [bx + dir * 25, by - 12], [bx + dir * 28 + Math.sin(a) * 3, by - 27], tip, [tip[0] - dir * 5, tip[1] + 1], [tip[0] - dir * 6, tip[1] + 5.5]], false, 6);
    const wf = u => 1 - 0.42 * u;
    ink(ctx, pts, 7.2 + LW * 2, { col: INK, light: false, taper: 0, wfn: wf, jit: 0.08 });
    ink(ctx, pts, 7.2, { col: C.fur, light: false, taper: 0, wfn: wf, jit: 0.05 });
    if (C.tail) ink(ctx, pts.slice(-20), 7.2, { col: C.tail, light: false, taper: 0, wfn: u => 0.75 - 0.3 * u, jit: 0.05 });
    const hk = pts[pts.length - 1];
    // lantern on a short wire
    const sw = P.swing, hx = hk[0], hy = hk[1] + 1;
    return { hx, hy, sw, later: () => lanternAt(ctx, hx, hy, sw, t, LW) };
  }
  function lanternAt(ctx, hx, hy, sw, t, LW) {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(sw);
    line(ctx, [[0, 0], [0, 5]], LW * 0.45, INK);
    const fl = 0.85 + Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3) * 0.05;
    const glass = cr([[-4.2, 7], [4.2, 7], [5, 13], [4.2, 18], [-4.2, 18], [-5, 13]], true, 4);
    fill(ctx, glass, mix('#ffcf5e', '#fff2b8', fl - 0.8));
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(0, 13, 1.6, 3.2 * fl, 0, 0, TAU); ctx.fill();
    line(ctx, [[-1.6, 7], [-1.6, 18]], LW * 0.35, '#7a5528'); line(ctx, [[1.6, 7], [1.6, 18]], LW * 0.35, '#7a5528');
    ink(ctx, glass, LW * 0.7, { closed: true });
    const cap = [[-5.6, 7.5], [5.6, 7.5], [3, 4.4], [-3, 4.4]]; fill(ctx, cap, '#b8833a'); ink(ctx, cap, LW * 0.6, { closed: true, taper: 0 });
    const base = [[-5.4, 17.5], [5.4, 17.5], [4.4, 20.2], [-4.4, 20.2]]; fill(ctx, base, '#b8833a'); ink(ctx, base, LW * 0.6, { closed: true });
    ctx.restore();
    return { x: hx + Math.sin(-sw) * 13, y: hy + Math.cos(sw) * 13, fl };
  }

  function glow(ctx, L, r, a) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, r);
    g.addColorStop(0, `rgba(255,214,120,${0.42 * a * L.fl})`); g.addColorStop(0.35, `rgba(255,170,80,${0.16 * a * L.fl})`); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.x, L.y, r, 0, TAU); ctx.fill(); ctx.restore();
  }

  function foot(ctx, x, y, C, LW) {
    const p = cr([[x - 6, y], [x - 5.4, y - 4.6], [x, y - 5.6], [x + 5.6, y - 4.4], [x + 6.4, y]], true, 5);
    fill(ctx, p, C.tux ? '#f7f1e6' : C.fur); ink(ctx, p, LW * 0.9, { closed: true, seed: 61 });
    line(ctx, [[x - 1.2, y - 0.4], [x - 1.2, y - 2.4]], LW * 0.35, INK); line(ctx, [[x + 1.8, y - 0.4], [x + 1.8, y - 2.4]], LW * 0.35, INK);
  }

  function sleeve(ctx, sx, sy, px, py, F, C, LW, under, mid) {
    if (Math.hypot(px - sx, py - sy) > 9) {
      const mx = mid ? mid[0] : (sx + px) / 2 + (under ? -2 : 3), my = mid ? mid[1] : Math.max(sy, py) + 2;
      const pts = cr([[sx, sy], [mx, my], [px, py]], false, 6);
      line(ctx, pts, 8.4 + LW * 2, INK); line(ctx, pts, 8.4, under ? F.cloakD : o_cloak(F));
    }
    // cuff + paw
    const pw = cr([[px - 4.6, py + 1], [px - 3, py - 3.4], [px + 1.5, py - 4], [px + 4.8, py - 1], [px + 4, py + 3.6], [px - 2, py + 4.2]], true, 5);
    fill(ctx, pw, C.tux ? '#f7f1e6' : C.fur); ink(ctx, pw, LW * 0.7, { closed: true, seed: 71 });
    line(ctx, [[px + 0.2, py + 1.2], [px + 0.6, py + 3.6]], LW * 0.3, INK); line(ctx, [[px + 2.6, py + 0.6], [px + 3, py + 3]], LW * 0.3, INK);
  }
  const o_cloak = F => F.cloak;

  function satchel(ctx, x, y, F, LW, t, back) {
    // logbook peeking out of the satchel
    const bk = [[x - 4.5, y - 6.5], [x + 3, y - 8.5], [x + 4.4, y + 1], [x - 3.6, y + 2]];
    fill(ctx, bk, '#2c4064'); line(ctx, [[x - 3.3, y - 5.8], [x + 2.4, y - 7.4]], LW * 0.45, '#e9c46a'); ink(ctx, bk, LW * 0.6, { closed: true });
    line(ctx, [[x + 1.2, y - 7.6], [x + 2.4, y - 1 + Math.sin(t * 2) * 0.6]], LW * 0.5, '#d65a4a');
    const bag = cr([[x - 8, y - 2], [x + 8, y - 3], [x + 9, y + 7], [x + 7, y + 11], [x - 7, y + 11], [x - 9, y + 7]], true, 4);
    fill(ctx, bag, '#8c5b3b');
    ctx.save(); trace(ctx, bag); ctx.clip(); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - 10, y + 7, 22, 6); ctx.restore();
    ink(ctx, bag, LW * 0.85, { closed: true, seed: 81 });
    const flap = cr([[x - 8.4, y - 2.2], [x + 8.4, y - 3.2], [x + 7.4, y + 4], [x, y + 6.2], [x - 7.4, y + 4.6]], true, 4);
    fill(ctx, flap, '#6e4329'); ink(ctx, flap, LW * 0.75, { closed: true });
    // little embossed fish on the flap + brass buckle
    fill(ctx, [[x - 3, y + 1.4], [x + 1.4, y - 0.6], [x + 2.4, y + 1.4], [x + 1.4, y + 3.2]], 'rgba(233,196,106,0.85)');
    fill(ctx, oval(x, y + 5.6, 1.7, 1.5, 0, 10), '#e9b65a'); ink(ctx, oval(x, y + 5.6, 1.7, 1.5, 0, 10), LW * 0.4, { closed: true });
  }

  /** The bell-shaped cloak (body). */
  function cloak(ctx, P, F, LW, yaw, back) {
    const h = P.hem || 0;
    const pts = cr([[-12, -62], [12, -62], [19, -50], [23, -32], [27 + h, -13], [26 + h, -8.5], [15 + h * 0.6, -10.5], [6, -8], [-5, -10.5], [-17 + h * 0.6, -8], [-27 + h, -9.5], [-25.5 + h, -14], [-23, -32], [-19, -50]], true, 6);
    fill(ctx, pts, F.cloak);
    ctx.save(); trace(ctx, pts); ctx.clip();
    // big cel shadow (light from upper-left) + fold strokes
    ctx.fillStyle = rgba('#000000', 0.16); ctx.beginPath(); ctx.moveTo(6 + yaw * 4, -62); ctx.quadraticCurveTo(14, -36, 10 + h, -6); ctx.lineTo(40, -6); ctx.lineTo(40, -62); ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.10); ctx.beginPath(); ctx.ellipse(-12, -44, 6, 16, 0.2, 0, TAU); ctx.fill();
    // lining flash at the hem
    fill(ctx, cr([[-30, -6], [-20 + h, -12.5], [-8, -10.5], [4, -12], [16 + h, -11], [30, -6]], false, 5).concat([[30, 0], [-30, 0]]), F.lining);
    for (const fx of [-14, 2, 15]) brush(ctx, fx + h * 0.4, -14, fx + 1 + h * 0.6, -24, fx - 0.5, -34, LW * 0.55, rgba('#1a0f12', 0.45), { taper: 1 });
    if (!back) { // front opening seam
      const sx = 4 + yaw * 9;
      brush(ctx, sx, -58, sx + 1.5, -34, sx + 0.5 + h * 0.5, -11, LW * 0.75, INK, { taper: 0.6 });
    } else { // patched back: 外公's darn
      const pp = [[-9, -40], [3, -42], [4, -31], [-8, -30]]; fill(ctx, pp, mix(F.cloak, '#e9b65a', 0.45)); ink(ctx, pp, LW * 0.55, { closed: true, light: false });
      for (let i = 0; i < 4; i++) { const x = -8 + i * 3.4; line(ctx, [[x, -43], [x + 1.6, -41]], LW * 0.35, F.lining); }
    }
    ctx.restore();
    ink(ctx, pts, LW * 1.05, { closed: true, seed: 91 });
    return pts;
  }

  function fishProp(ctx, x, y, ang, LW, t, sc = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    const body = cr([[-16, 0], [-6, -7.5], [8, -6.5], [16, 0], [8, 6.5], [-6, 7]], true, 6);
    const tail = cr([[-14, 0], [-23, -7], [-21, 0], [-23, 7]], true, 4);
    fill(ctx, tail, '#e86b45'); ink(ctx, tail, LW * 0.8, { closed: true });
    fill(ctx, body, '#f39a52');
    ctx.save(); trace(ctx, body); ctx.clip(); fill(ctx, [[-20, 2], [20, 1], [20, 10], [-20, 10]], '#ffe2b0'); for (const sx of [-6, -1, 4]) brush(ctx, sx, -7, sx - 1.5, -2, sx + 0.5, 3, 1.6, '#c9532f'); ctx.restore();
    ink(ctx, body, LW * 0.9, { closed: true });
    fill(ctx, oval(9.5, -1.5, 1.6, 1.6, 0, 10), INK); fill(ctx, oval(9.1, -2, 0.5, 0.5, 0, 8), '#fff');
    brush(ctx, -2, -6.5, 2, -11, 6, -6, LW * 0.7, INK);
    ctx.restore();
  }

  /* ---------------- swim (dive) ---------------- */
  function swim(ctx, o, C, F, LW) {
    const t = o.t || 0, k = t * 5.2;
    const pitch = Math.sin(t * 1.3) * 0.06;
    ctx.rotate(pitch);
    // tail streaming
    const tp = cr([[-24, 2], [-34, 2 + Math.sin(k) * 3], [-44, -2 + Math.sin(k - 1) * 4], [-50, -6 + Math.sin(k - 2) * 5], [-49, -12 + Math.sin(k - 2.5) * 5]], false, 6);
    ink(ctx, tp, 6.6 + LW * 2, { col: INK, light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.05 }); ink(ctx, tp, 6.6, { col: C.tail || C.fur, light: false, taper: 0, wfn: u => 1 - 0.45 * u, jit: 0.05 });
    // back legs kicking
    for (const [i, off] of [[0, 0], [1, Math.PI]]) {
      const a = Math.sin(k + off) * 0.6, lx = -18 + i * 4, ly = 10;
      const fx = lx - 10 * Math.cos(a), fy = ly + 6 + 6 * Math.sin(a);
      line(ctx, [[lx, ly], [fx, fy]], 6.6 + LW * 2, INK); line(ctx, [[lx, ly], [fx, fy]], 6.6, i ? F.cloakD : F.cloak);
      const pw = oval(fx - 1, fy + 0.5, 4.4, 3.4, a * 0.5, 14); fill(ctx, pw, C.fur); ink(ctx, pw, LW * 0.8, { closed: true });
    }
    // body: cinched diving smock
    const body = cr([[-28, -2], [-18, -12], [2, -13], [16, -8], [18, 6], [4, 13], [-16, 13], [-27, 8]], true, 6);
    fill(ctx, body, F.cloak);
    ctx.save(); trace(ctx, body); ctx.clip(); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-40, 4, 80, 20);
    fill(ctx, [[-6, -16], [-1, -16], [-1, 16], [-6, 16]], F.lining);
    ctx.restore(); ink(ctx, body, LW, { closed: true, seed: 3 });
    satchel(ctx, -12, 9, F, LW, t);
    // front paws paddling
    for (const [i, off] of [[0, 0.8], [1, 0.8 + Math.PI]]) {
      const a = Math.sin(k + off), sx = 10 - i * 4, sy = 6;
      const px = sx + 10 + a * 6, py = sy + 8 - Math.cos(k + off) * 4;
      line(ctx, [[sx, sy], [px, py]], 6.4 + LW * 2, INK); line(ctx, [[sx, sy], [px, py]], 6.4, i ? F.cloakD : F.cloak);
      const pw = oval(px, py, 3.8, 3.4, 0, 14); fill(ctx, pw, C.fur); ink(ctx, pw, LW * 0.8, { closed: true });
    }
    // brass helmet with cat-ear bumps and a lantern lamp
    const hx = 26, hy = -6, R = 17;
    for (const s of [-1, 1]) { const e = cr([[hx + s * 6 - 5, hy - R + 4], [hx + s * 9, hy - R - 8], [hx + s * 6 + 5, hy - R + 3]], false, 5).concat([[hx + s * 6, hy - R + 6]]); fill(ctx, e, '#c99846'); ink(ctx, e, LW * 0.9, { closed: true }); }
    const hel = oval(hx, hy, R, R * 0.98, 0, 40);
    fill(ctx, hel, '#d6a24d');
    ctx.save(); trace(ctx, hel); ctx.clip(); ctx.fillStyle = 'rgba(120,70,20,0.35)'; ctx.beginPath(); ctx.ellipse(hx + 8, hy + 8, 18, 14, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,246,210,0.55)'; ctx.beginPath(); ctx.ellipse(hx - 8, hy - 9, 6, 3, -0.6, 0, TAU); ctx.fill(); ctx.restore();
    ink(ctx, hel, LW * 1.05, { closed: true, seed: 5 });
    const collar = cr([[hx - 15, hy + 8], [hx - 3, hy + 16], [hx + 10, hy + 15], [hx + 8, hy + 20], [hx - 6, hy + 21], [hx - 17, hy + 13]], true, 4);
    fill(ctx, collar, '#9b6a2e'); ink(ctx, collar, LW * 0.8, { closed: true });
    for (let i = 0; i < 4; i++) fill(ctx, oval(hx - 12 + i * 6, hy + 16 + Math.sin(i) * 0.6, 1, 1, 0, 8), '#f3d58a');
    // porthole with the cat's face (sleepy)
    const px = hx + 5, py = hy + 0.5, pr = 9.6;
    fill(ctx, oval(px, py, pr + 2.4, pr + 2.4, 0, 30), '#8d5f28'); ink(ctx, oval(px, py, pr + 2.4, pr + 2.4, 0, 30), LW * 0.8, { closed: true });
    fill(ctx, oval(px, py, pr, pr, 0, 30), '#bfe4e2');
    ctx.save(); trace(ctx, oval(px, py, pr, pr, 0, 30)); ctx.clip();
    fill(ctx, oval(px - 1, py + 3, 14, 12, 0, 24), C.fur);
    if (C.patch && C.tux) fill(ctx, [[px - 14, py - 14], [px + 14, py - 14], [px + 14, py - 1], [px + 2, py], [px - 14, py - 1]], C.patch[0]);
    const E = EXPR[o.expr] || EXPR.drowsy;
    const P = { blink: cyc(t, 3.7) < 0.04 ? 0.05 : 1, look: 0.5, marks: [] };
    eye(ctx, px - 3.6, py - 0.5, 0.6, -1, Object.assign({}, E, E.eye === 'open' ? { open: 0.6 } : {}), P, C, LW * 0.6);
    eye(ctx, px + 4, py - 0.5, 0.6, 1, Object.assign({}, E, E.eye === 'open' ? { open: 0.6 } : {}), P, C, LW * 0.6);
    fill(ctx, [[px + 0.6, py + 3.6], [px + 2.4, py + 3.6], [px + 1.5, py + 4.8]], C.nose);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(px - 4, py - 5, 4, 1.8, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
    ink(ctx, oval(px, py, pr, pr, 0, 30), LW * 0.6, { closed: true });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; fill(ctx, oval(px + Math.cos(a) * (pr + 1.2), py + Math.sin(a) * (pr + 1.2), 0.9, 0.9, 0, 8), '#f3d58a'); }
    // lamp on top (the lantern, re-mounted)
    const lx = hx - 2, ly = hy - R - 2;
    fill(ctx, [[lx - 3.4, ly + 3], [lx + 3.4, ly + 3], [lx + 3, ly - 3], [lx - 3, ly - 3]], '#ffd56a'); ink(ctx, [[lx - 3.4, ly + 3], [lx + 3.4, ly + 3], [lx + 3, ly - 3], [lx - 3, ly - 3]], LW * 0.6, { closed: true });
    // bubbles
    for (let i = 0; i < 4; i++) { const u = cyc(t, 2.2, i * 0.25), bx = hx - 8 + Math.sin(u * 9 + i) * 2.5, by = hy - R - 4 - u * 46; ctx.globalAlpha = 1 - u; ink(ctx, oval(bx, by, 1.4 + i * 0.5, 1.4 + i * 0.5, 0, 14), LW * 0.45, { closed: true, col: '#e8f6f6', light: false }); ctx.globalAlpha = 1; }
    return { x: lx, y: ly, fl: 0.9 + Math.sin(t * 11) * 0.06 };
  }

  /* ---------------- main ---------------- */
  function draw(ctx, x, y, o = {}) {
    const size = o.size || 80, s = size / 108, fc = o.facing < 0 ? -1 : 1, t = o.t || 0;
    const C = Object.assign({}, COATS[o.coat || 0]); const F = OUTFITS[o.outfit || 0];
    const LW = Math.max(2.2, 1.35 / s);
    o._cloak = F.cloak;
    const view = o.view || '34';
    const yaw = view === 'front' ? 0 : view === 'side' ? 1 : view === 'back' ? 0.15 : 0.45, back = view === 'back';
    const glowOn = o.glow !== false;
    let lantern = null;
    const body = g => {
      g.save(); g.translate(x, y); g.scale(fc * s, s);
      if (o.pose === 'swim') { lantern = swim(g, o, C, F, LW); lantern._swim = true; g.restore(); return; }
      const P = pose(o);
      if (o.pose === 'hold' && o.grip) { const lx = (o.grip.x - x) / (fc * s), ly = (o.grip.y - y) / s; P.pawN = [lx, ly]; P.pawF = [lx - 6, ly + 4]; P.fx = [5, -5]; }
      
      // ground shadow
      g.fillStyle = 'rgba(20,16,30,0.22)'; g.beginPath(); g.ellipse(0, 0, 26 - Math.abs(P.jump) * 0.6, 4.2, 0, 0, TAU); g.fill();
      g.translate(0, P.jump); g.rotate(P.lean); g.scale(1, P.sy);
      g.translate(0, P.bob);
      let tl = null; if (!back) tl = tailAndLantern(g, o, P, C, F, LW, yaw, false);
      // rod (behind the far paw)
      let rod = null;
      if (P.rod) {
        const gx = P.pawN[0] + 1, gy = P.pawN[1] + 1, len = 74;
        rod = rodPts(gx - Math.cos(P.rod.ang) * 9, gy - Math.sin(P.rod.ang) * 9, P.rod.ang, len, P.rod.bend);
      }
      if (P.pawF) sleeve(g, -6 + yaw * 6, -54, P.pawF[0], P.pawF[1], F, C, LW, true, P.midF);
      // feet
      foot(g, -9 + P.fx[1] * 0.6 + yaw * 3, -P.lift[1], C, LW); foot(g, 8 + P.fx[0] * 0.6 + yaw * 4, -P.lift[0], C, LW);
      cloak(g, P, F, LW, yaw, back);
      if (back) tl = tailAndLantern(g, o, P, C, F, LW, yaw, true);
      lantern = tl.later();
      // satchel strap + satchel
      if (!back) {
        const sx = 12 + yaw * 4;
        brush(g, -11 + yaw * 4, -58, 0, -46, sx - 2, -30, LW * 1.6, '#5b3a26', { taper: 0 });
        satchel(g, sx, -27, F, LW, t);
      } else {
        brush(g, 11, -58, 0, -46, -12, -30, LW * 1.6, '#5b3a26', { taper: 0 });
        satchel(g, -15, -27, F, LW, t, true);
      }
      // scarf (outfit B)
      if (F.scarf) {
        const sc = cr([[-15, -61], [0, -56], [15, -61], [16, -54], [0, -49], [-16, -54]], true, 5);
        fill(g, sc, F.scarf); ink(g, sc, LW, { closed: true });
        const tail = cr([[7 + yaw * 4, -54], [11 + yaw * 4, -42 + Math.sin(t * 2) * 1], [8 + yaw * 4 + Math.sin(t * 2.3) * 1.5, -33], [2 + yaw * 4, -34], [2 + yaw * 4, -52]], true, 5);
        fill(g, tail, F.scarf); ink(g, tail, LW * 0.9, { closed: true });
        for (let i = 0; i < 3; i++) line(g, [[3 + yaw * 4 + i * 2.2, -34], [3 + yaw * 4 + i * 2.2 + 0.3, -30.5]], LW * 0.6, F.scarf);
        g.save(); g.setLineDash([1.4, 1.6]); line(g, cr([[-14, -57], [0, -52.5], [14, -57]], false, 5), LW * 0.3, '#f7d9cf'); g.restore();
      }
      // head
      g.save(); g.translate(1 + yaw * 2, -79); const E = head(g, o, P, C, F, LW, back ? 0 : yaw, back); g.restore();
      if (back) { // back of head: hood covers it completely
        g.save(); g.translate(1, -79);
        const hb = cr([[-26, 2], [-25, -14], [-10, -27], [10, -27], [25, -14], [26, 2], [20, 18], [0, 22], [-20, 18]], true, 7);
        if (!F.hat || F.hat === 'straw') { fill(g, hb, F.cloak); g.save(); trace(g, hb); g.clip(); g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(14, 4, 16, 24, 0.2, 0, TAU); g.fill(); g.restore(); ink(g, hb, LW, { closed: true });
          brush(g, 0, -26, 1, -6, 0, 18, LW * 0.6, rgba('#1a0f12', 0.5));
          for (const side of [-1, 1]) { g.save(); g.translate(side * 13, -20); g.rotate(side * 0.28); fill(g, oval(0, 2.3, 7.6, 2.6, 0, 18), F.cloakD); ink(g, oval(0, 2.3, 7.6, 2.6, 0, 18), LW * 0.6, { closed: true }); g.restore(); earShape(g, side * 13, -20.5, side * 0.28, 12.5, side, Object.assign({}, C, { earIn: C.patch ? C.patch[side > 0 ? 0 : 1] : C.shade }), null, LW, 0); }
          if (F.hat === 'straw') hat(g, F, LW, 0, t);
        } else { hat(g, F, LW, 0, t); }
        g.restore();
      }
      // near paw (+ rod)
      if (rod) {
        g.lineCap = 'round';
        line(g, rod.pts, LW * 1.9 + 1.4, INK); line(g, rod.pts, 1.5, '#c9a46a'); line(g, rod.pts.slice(0, 5), 2.6, '#6a4a2e');
        // line + bobber
        const tip = rod.tip; let end, ctrl;
        if (P.rod.taut) { end = [tip[0] + 90, tip[1] + 160]; ctrl = [tip[0] + 40, tip[1] + 60]; }
        else if (P.rod.fly !== undefined) {
          const f = P.rod.fly; end = [lerp(tip[0], 150, f), lerp(tip[1] + 10, 2 + Math.sin(t * 3) * 1.2, f) - Math.sin(f * Math.PI) * 30]; ctrl = [lerp(tip[0], (tip[0] + 150) / 2, f), Math.min(tip[1], end[1]) - 20 * f + 18];
          if (P.rod.u < 0.42) { end = [tip[0] + 2, tip[1] + 14]; ctrl = [tip[0] + 1, tip[1] + 7]; }
        }
        if (end) {
          g.beginPath(); g.moveTo(tip[0], tip[1]); g.quadraticCurveTo(ctrl[0], ctrl[1], end[0], end[1]); g.strokeStyle = rgba('#fffaf0', 0.85); g.lineWidth = Math.max(0.8, 0.7 / s); g.stroke();
          if (!P.rod.taut) { const b = oval(end[0], end[1], 2.6, 3.2, 0, 12); fill(g, b, '#fff7ea'); g.save(); trace(g, b); g.clip(); g.fillStyle = '#e0483c'; g.fillRect(end[0] - 4, end[1] - 4, 8, 4); g.restore(); ink(g, b, LW * 0.5, { closed: true }); }
        }
        if (P.rod.crank !== undefined) { const cx = P.pawN[0] - 3, cy = P.pawN[1] + 4; fill(g, oval(cx, cy, 3, 3, 0, 12), '#9aa3ad'); ink(g, oval(cx, cy, 3, 3, 0, 12), LW * 0.5, { closed: true }); }
      }
      if (o.pose === 'celebrate' && P.fish) fishProp(g, P.fish.x, P.fish.y, P.fish.wig, LW, t, 1.55);
      if (!back) sleeve(g, 10 + yaw * 3, -54, P.pawN[0], P.pawN[1], F, C, LW, false, P.midN);
      g.save(); g.translate(1 + yaw * 2, -79); marks(g, 0, 0, E, P, LW, t); g.restore();
      g.restore();
    };
    const post = (g, b) => { if (o.grain !== false) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.55; g.fillStyle = K.grain(g); g.fillRect(0, 0, b.width, b.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } };
    if (o.lite) body(ctx); else K.layer(ctx, body, post, 1, 0, o.halo === false ? null : 'drop-shadow(0 0 ' + Math.max(1.5, 2.2 * s) + 'px rgba(255,232,196,0.45))');
    // lantern glow (additive, outside the grain layer)
    if (lantern && glowOn) {
      const m = ctx.getTransform(); ctx.save(); ctx.translate(x, y); ctx.scale(fc * s, s);
      if (lantern._swim) ctx.rotate(Math.sin(t * 1.3) * 0.06);
      else { const P = pose(o); ctx.translate(0, P.jump); ctx.rotate(P.lean); ctx.scale(1, P.sy); ctx.translate(0, P.bob); }
      glow(ctx, lantern, lantern._swim ? 46 : 34, o.glowA ?? 1);
      ctx.restore(); void m;
    }
  }

  return {
    id: 4, name: '斗篷小旅人', en: 'STORYBOOK INK · CLOAKED WANDERER', draw, COATS, OUTFITS, INK,
    sizeScale: 1.05, hand: [17, -38], headY: 79, refH: 108,
  };
})();
