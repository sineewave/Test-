'use strict';
// AquaWorld · 角色画风统一原型 — the shared construction kit (style directions A / B).
// Built on 团子's own drawing kit (Cat.kit from js/render/cat.js: Catmull-Rom shapes, variable-width ink).
// The face pieces (eye, brows, blush, nose, mouth, whiskers, expression marks, ear, mitten paw, foot) are
// copied from js/render/cat.js so every character has 团子's exact eye construction; the copies only take
// colours and a few proportions as parameters. For A2 these should be hoisted into Cat.kit instead of copied.
const CK = (() => {
  const Kt = Cat.kit;
  const { TAU, clamp, lerp, cr, oval, trace, fill, ink, brush, line, mix, rgba } = Kt;

  /* ------------------------------------------------------------ the two style directions */
  // A: strict 团子 — same ink colour, line weight, wobble, grain and blush as js/render/cat.js (V).
  // B: 团子 construction with a softer, rounder line (thinner, warm plum-charcoal ink, no wobble, rounder
  //    silhouettes) and pastel accents on clothes / props for the townsfolk. 团子 himself stays as he is.
  const STYLES = {
    A: { id: 'A', ink: '#14191f', lwK: 0.92, minLW: 1.9, jit: 0.18, grain: 0.36, round: 0, pastel: 0, fur: 0, blush: 0.34, hlR: 1.75, lidW: 1.3, inner: 0.85, shade: 1, eyeK: 1, cheek: 1 },
    B: { id: 'B', ink: '#4a3848', lwK: 0.68, minLW: 1.45, jit: 0.02, grain: 0.14, round: 0.95, pastel: 0.38, fur: 0.07, blush: 0.62, hlR: 2.15, lidW: 1.0, inner: 0.55, shade: 0.62, eyeK: 1.08, cheek: 0.4 },
  };
  let S = STYLES.A;
  const use = d => { S = STYLES[d] || STYLES.A; EV.eyeK = 1.12 * S.eyeK; return S; };
  /** Accent colour for the current direction (B lifts it toward a pastel). */
  const P = c => (S.pastel ? mix(c, '#fff8f0', S.pastel) : c);
  /** Fur / skin colour (B lifts it a touch). */
  const Fu = c => (S.fur ? mix(c, '#fffaf2', S.fur) : c);

  let LW = 1.8; // current line width (body units), set per draw
  const setLW = w => { LW = w; };
  const I = (ctx, pts, w, o = {}) => ink(ctx, pts, w, Object.assign({}, o, { col: o.col || S.ink, jit: (o.jit ?? 0.18) * (S.jit / 0.18) }));
  const B = (ctx, x0, y0, cx, cy, x1, y1, w, col, o = {}) => brush(ctx, x0, y0, cx, cy, x1, y1, w, col || S.ink, Object.assign({}, o, { jit: (o.jit ?? 0.1) * (S.jit / 0.18) }));
  /** B: pull a closed outline toward the ellipse of its own bounding box (rounder silhouettes). */
  function round(pts, k = 1) {
    const r = S.round * k; if (!r) return pts;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
    return pts.map(([x, y]) => { const a = Math.atan2((y - cy) / ry, (x - cx) / rx); const ex = cx + Math.cos(a) * rx, ey = cy + Math.sin(a) * ry; return [lerp(x, ex, r * 0.32), lerp(y, ey, r * 0.32)]; });
  }
  /** Flat fill + ink outline. */
  function shape(ctx, pts, col, w = 1, o = {}) { fill(ctx, pts, col); I(ctx, pts, LW * w, Object.assign({ closed: true }, o)); }
  /** Soft cel shade from the lower right + a soft light upper left, clipped to pts (团子's recipe). */
  function cel(ctx, pts, deep, box, o = {}) {
    const [cx, cy, rx, ry] = box;
    ctx.save(); trace(ctx, pts); ctx.clip();
    ctx.fillStyle = rgba(deep, (o.a ?? 0.42) * S.shade); ctx.beginPath(); ctx.ellipse(cx + rx * 0.62, cy + ry * 0.12, rx * 0.55, ry * 1.1, 0.12, 0, TAU); ctx.fill();
    if (o.bottom !== false) { ctx.fillStyle = rgba(deep, 0.3 * S.shade); ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.95, rx * 1.1, ry * 0.28, 0, 0, TAU); ctx.fill(); }
    if (o.light !== false) { ctx.fillStyle = `rgba(255,255,255,${0.4 * (o.la ?? 1)})`; ctx.beginPath(); ctx.ellipse(cx - rx * 0.55, cy - ry * 0.35, rx * 0.16, ry * 0.38, 0.2, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  /* ------------------------------------------------------------ face pieces (copied from js/render/cat.js) */
  const EV = { eyeK: 1.12, eyeY: 2.6, lid: 0.3, pupilW: 1.95, flick: 0.32, whisk: 2 };
  const EXPR = {
    drowsy: { eye: 'lid', mouth: 'w', brow: 0, browY: 0.6, ear: 0.08 },
    neutral: { eye: 'open', mouth: 'w', brow: 0, browY: 0, ear: 0 },
    happy: { eye: 'happy', mouth: 'open', brow: -0.15, browY: -1.4, blush: 1, ear: -0.12, mark: 'note' },
    surprise: { eye: 'wide', mouth: 'o', brow: -0.35, browY: -3.2, ear: -0.28, mark: 'bang' },
    serious: { eye: 'squint', mouth: 'grit', brow: 0.6, browY: 1.6, ear: 0.18, mark: 'sweat', look: 0.7 },
    sleepy: { eye: 'closed', mouth: 'yawn', brow: -0.15, browY: 0.8, ear: 0.5, mark: 'z' },
    sad: { eye: 'teary', mouth: 'wobble', brow: -0.62, browY: -0.6, ear: 0.62, tear: 1, blush: 0.6 },
    smug: { eye: 'smug', mouth: 'smirk', brow: 0.15, browY: 0, browSplit: 1, ear: -0.06, tilt: -0.1, mark: 'spark', look: 0.6, blush: 0.5 },
    focus: { eye: 'focus', mouth: 'flat', brow: 0.32, browY: 0.8, ear: 0, look: 0.8 },
    // new for the cast (same parts, new combinations)
    talk: { eye: 'open', mouth: 'open', brow: -0.1, browY: -0.6, ear: 0 },
    shy: { eye: 'lid', mouth: 'wobble', brow: -0.45, browY: -0.4, ear: 0.3, blush: 1.4, look: -0.7 },
    angry: { eye: 'squint', mouth: 'grit', brow: 0.8, browY: 1.8, ear: 0.3, mark: 'vein' },
    proud: { eye: 'happy', mouth: 'smirk', brow: 0.1, browY: -1, ear: -0.1, mark: 'spark', blush: 0.6, tilt: -0.08 },
    think: { eye: 'focus', mouth: 'flat', brow: 0.4, browY: 0.4, browSplit: 1, ear: 0.05, look: -0.8, mark: 'dots' },
    hungry: { eye: 'wide', mouth: 'open', brow: -0.3, browY: -2, ear: -0.1, mark: 'drool', blush: 0.8 },
    wow: { eye: 'wide', mouth: 'open', brow: -0.4, browY: -3.4, ear: -0.3, mark: 'shine', blush: 0.6 },
    love: { eye: 'happy', mouth: 'w', brow: -0.2, browY: -1.2, ear: -0.12, mark: 'heart', blush: 1.6 },
    photo: { eye: 'wink', mouth: 'open', brow: -0.1, browY: -1, ear: -0.05, blush: 0.6 },
    point: { eye: 'open', mouth: 'open', brow: -0.25, browY: -1.6, ear: -0.15, look: 0.9, blush: 0.4 },
  };
  const EXPR_NAME = { drowsy: '平常', neutral: '平常', happy: '开心', surprise: '惊讶', serious: '认真', sleepy: '困', sad: '难过', smug: '得意', focus: '专注', talk: '说话', shy: '害羞', angry: '生气', proud: '骄傲', think: '思考', hungry: '馋', wow: '哇！', love: '喜欢', photo: '拍照', point: '指给你看' };

  function earShape(ctx, bx, by, rot, h, side, C, fold, inner = true, o = {}) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
    const tipX = side * 1.4 + (fold || 0) * side * 3, w = o.w || 7.2;
    let out = cr([[-w, 3], [-w * 0.9, -h * 0.42], [tipX - 1.4 * (o.tip || 1), -h + 0.4], [tipX + 1.4 * (o.tip || 1), -h + 0.6], [w * 0.92, -h * 0.4], [w, 3]], false, 6);
    if (o.notch) { const k = Math.floor(out.length * 0.72); out[k] = [out[k][0] - side * 2.6, out[k][1] + 1.2]; out[k + 1] = [out[k + 1][0] - side * 1.2, out[k + 1][1] + 0.4]; }
    fill(ctx, out.concat([[0, 6]]), C.earFur || C.fur);
    if (o.tipCol) { ctx.save(); trace(ctx, out.concat([[0, 6]])); ctx.clip(); ctx.fillStyle = o.tipCol; ctx.fillRect(-w - 2, -h - 2, w * 2 + 4, h * 0.45); ctx.restore(); }
    if (inner) fill(ctx, cr([[-w * 0.53, 2], [-w * 0.42, -h * 0.38], [tipX * 0.7, -h * 0.74], [w * 0.44, -h * 0.34], [w * 0.54, 2]], false, 5), C.earIn);
    if (o.tuft) for (const dx of [-1.2, 1.4]) B(ctx, dx, -1, dx * 1.6, -h * 0.25, dx * 1.2, -h * 0.45, LW * 0.4, rgba(S.ink, 0.6));
    I(ctx, out, LW, { seed: 11 + side * 3, taper: 0.5, light: false, jit: 0.22 });
    ctx.restore();
  }

  function eye(ctx, x, y, sc, side, E, look, C, blink) {
    const rx = 5.0 * EV.eyeK * sc * (C.eyeW || 1), ry = 5.9 * EV.eyeK * (C.eyeH || 1);
    const kind = E.eye, lx = (E.look ?? look ?? 0) * 1.3 * EV.eyeK;
    const iris0 = C.iris0 || '#ffe39a', iris1 = C.iris1 || '#dd8a2c', irisRim = C.rim || '#97521a', lidC = C.lid || C.fur;
    if (kind === 'happy' || (kind === 'wink' && side > 0)) { B(ctx, x - rx - 0.4, y + 1.8, x, y - 6.4 * EV.eyeK, x + rx + 0.4, y + 1.8, LW * 1.25, null, { taper: 0.85 }); return; }
    if (kind === 'xx') { B(ctx, x - rx, y - 3.5, x, y, x - rx, y + 3.5, LW * 1.1, null, { taper: 0.5 }); B(ctx, x + rx, y - 3.5, x, y, x + rx, y + 3.5, LW * 1.1, null, { taper: 0.5 }); return; }
    if (kind === 'closed' || (blink && kind !== 'wide')) {
      B(ctx, x - rx - 0.5, y + 0.4, x, y + 4.6 * EV.eyeK, x + rx + 0.5, y + 0.4, LW * 1.2, null, { taper: 0.75 });
      B(ctx, x + side * (rx + 0.2), y + 0.2, x + side * (rx + 1.8), y - 0.6, x + side * (rx + 3), y - 2, LW * 0.55);
      return;
    }
    const k2 = kind === 'wink' ? 'open' : kind;
    const wide = k2 === 'wide', R = wide ? 1.13 : 1, ex = rx * R, ey = ry * R;
    const shp = oval(x, y, ex, ey, 0, 36);
    const cover = { lid: EV.lid, open: EV.lid * 0.45, focus: EV.lid * 0.85, squint: 0.5, smug: 0.5, teary: 0.04, wide: 0 }[k2] ?? EV.lid;
    const tilt = { squint: 1.9, teary: -1.7, smug: 0.5, lid: -0.4, focus: 0.5 }[k2] || 0;
    const bulge = { squint: 0.5, smug: 0.8, teary: 1.2 }[k2] ?? 1.25;
    const ly = y - ey + 2 * ey * cover;
    const lidAt = xx => { const u = clamp((xx - x) / ex, -1.25, 1.25) * side; return ly + tilt * (-u) - bulge * (1 - u * u); };
    ctx.save(); trace(ctx, shp); ctx.clip();
    const g = ctx.createLinearGradient(x, y - ey, x, y + ey);
    g.addColorStop(0, iris1); g.addColorStop(0.55, iris0); g.addColorStop(1, mix(iris0, '#fffbe8', 0.6));
    if (wide) {
      ctx.fillStyle = '#fffbf2'; ctx.fillRect(x - 12, y - 12, 24, 24);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + lx * 0.4, y + 0.5, 3.4 * sc * EV.eyeK, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = g; ctx.fillRect(x - 12, y - 12, 24, 24);
      ink(ctx, shp, 1.6 * EV.eyeK, { closed: true, col: rgba(irisRim, 0.55), light: false, jit: 0 });
      ctx.fillStyle = 'rgba(255,246,205,0.55)'; ctx.beginPath(); ctx.ellipse(x + 0.4, y + ey * 0.72, ex * 0.62, 1.7 * EV.eyeK, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = mix(C.pupil || S.ink, '#000000', 0.2); ctx.beginPath();
    if (wide) ctx.arc(x + lx * 0.4, y + 0.5, 1.25 * sc * EV.eyeK, 0, TAU);
    else if (k2 === 'teary') ctx.ellipse(x + lx, y + 0.8, 2.9 * sc * EV.eyeK, 3.6 * EV.eyeK, 0, 0, TAU);
    else ctx.ellipse(x + lx, y + 1.0, EV.pupilW * sc * (C.pupilK || 1), 3.9 * EV.eyeK, 0, 0, TAU);
    ctx.fill();
    const hr = S.hlR * (k2 === 'teary' ? 1.3 : 1), hx = x - 1.7 * sc * EV.eyeK + lx * 0.3;
    let hy = wide ? y - 1.6 : lidAt(hx) + hr + 0.7; hy = Math.min(hy, y + ey * 0.3);
    ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.ellipse(hx, hy, hr, hr * 1.1, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 2.0 * sc * EV.eyeK + lx * 0.3, y + ey * 0.42, 0.8 * EV.eyeK, 0, TAU); ctx.fill();
    if (k2 === 'teary') { ctx.fillStyle = 'rgba(150,210,245,0.6)'; ctx.fillRect(x - 12, y + ey - 2.6, 24, 4); ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.arc(x + 1.2, y + 2.6, 1.0 * EV.eyeK, 0, TAU); ctx.fill(); }
    if (!wide) {
      const lidPath = () => { ctx.beginPath(); ctx.moveTo(x - ex - 3, y - ey - 4); ctx.lineTo(x + ex + 3, y - ey - 4); for (let i = 0; i <= 16; i++) { const xx = x + ex + 2 - i / 16 * (2 * ex + 4); ctx.lineTo(xx, lidAt(xx)); } ctx.closePath(); };
      ctx.restore(); ctx.save(); trace(ctx, oval(x, y, ex + 0.9, ey + 0.9, 0, 36)); ctx.clip(); ctx.fillStyle = lidC; lidPath(); ctx.fill();
      if (k2 === 'smug') { ctx.fillStyle = lidC; ctx.beginPath(); ctx.ellipse(x, y + ey + 1.2, ex * 1.5, 3.4 * EV.eyeK, 0, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
    if (!wide) {
      const lp = []; for (let i = 0; i <= 14; i++) { const xx = x - ex + i / 14 * ex * 2.04; lp.push([xx, lidAt(xx) + 0.2]); }
      if (side < 0) lp.reverse();
      I(ctx, lp, LW * S.lidW, { light: false, taper: 0.45, tlen: 0.22, jit: 0.06 });
      const e = lp[lp.length - 1];
      B(ctx, e[0] - side * 0.4, e[1], e[0] + side * 1.3 * EV.flick, e[1] - 0.3, e[0] + side * 2.4 * EV.flick, e[1] - 1.7 * EV.flick, LW * 0.55);
      if (C.lashes) for (let i = 0; i < 2; i++) B(ctx, e[0] - side * (1.6 + i * 2.2), e[1] - 0.6 + i * 0.3, e[0] - side * (0.6 + i * 2.2), e[1] - 2.4, e[0] + side * (0.6 - i * 2.2), e[1] - 3.6 + i * 0.6, LW * 0.45);
      const sm = k2 === 'smug' ? 0.55 : 1.05;
      B(ctx, x - ex * 0.82, y + ey * 0.6, x, y + ey * sm, x + ex * 0.82, y + ey * 0.6, LW * 0.42, rgba(S.ink, S.inner), { taper: 1 });
    } else I(ctx, shp, LW * 0.85, { closed: true, jit: 0.15 });
  }

  function mouth(ctx, x, y, E, sc, o = {}) {
    const k = E.mouth, w = 3.3 * sc * (o.w || 1);
    if (k === 'w' || k === 'smirk' || k === 'puff') {
      const up = k === 'smirk' ? 1.5 : 0;
      if (o.flat) { B(ctx, x - w * 1.2, y + 0.6, x, y + 2.6 - up, x + w * 1.2 + up, y + 0.2 - up, LW * 0.62, null, { taper: 0.6 }); return; }
      B(ctx, x - w, y + 0.2 - up * 0.2, x - w * 0.5, y + 2.5, x, y + 0.5, LW * 0.62, null, { taper: 0.6 });
      B(ctx, x, y + 0.5, x + w * 0.5, y + 2.5 - up, x + w + up * 0.6, y - up * 0.9, LW * 0.62, null, { taper: 0.6 });
      return;
    }
    if (k === 'flat') { B(ctx, x - w * 0.8, y + 1.2, x, y + 1.6, x + w * 0.8, y + 1.0, LW * 0.6); return; }
    if (k === 'wobble') { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12; p.push([x - w * 1.1 + u * w * 2.2, y + 2.2 + Math.sin(u * TAU * 1.5) * 0.8 - Math.sin(u * Math.PI) * 0.9]); } I(ctx, p, LW * 0.6, { light: false, taper: 0.6 }); return; }
    let pts;
    if (k === 'open') pts = cr([[x - w * 1.2, y + 0.2], [x, y + 1.0], [x + w * 1.2, y + 0.2], [x + w * 0.75, y + 4.6], [x, y + 5.4], [x - w * 0.75, y + 4.6]], true, 6);
    else if (k === 'o') pts = oval(x, y + 2.4, 1.9 * (o.w || 1), 2.4, 0, 20);
    else if (k === 'yawn') pts = oval(x, y + 3, 2.4 * (o.w || 1), 3.5, 0, 20);
    else if (k === 'grit') pts = cr([[x - w * 1.2, y + 0.8], [x + w * 1.2, y + 0.1], [x + w * 1.0, y + 3.5], [x - w * 1.0, y + 3.7]], true, 4);
    if (!pts) return;
    fill(ctx, pts, k === 'grit' ? '#fffaf0' : '#7d2f39');
    if (k === 'open' || k === 'yawn') { ctx.save(); trace(ctx, pts); ctx.clip(); ctx.fillStyle = '#f07e88'; ctx.beginPath(); ctx.ellipse(x, y + (k === 'yawn' ? 6.2 : 5.4), w * 0.8, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    if (k === 'grit') { line(ctx, [[x - w, y + 1.9], [x + w, y + 1.7]], LW * 0.32, S.ink); line(ctx, [[x, y + 0.5], [x, y + 3.5]], LW * 0.28, S.ink); }
    I(ctx, pts, LW * 0.58, { closed: true, jit: 0.15 });
  }

  function heart(ctx, x, y, s, col = '#ff8fab') {
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.5);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); ctx.fill();
  }
  function star(ctx, x, y, s, col) { fill(ctx, [[x, y - 3 * s], [x + 0.8 * s, y - 0.8 * s], [x + 3 * s, y], [x + 0.8 * s, y + 0.8 * s], [x, y + 3 * s], [x - 0.8 * s, y + 0.8 * s], [x - 3 * s, y], [x - 0.8 * s, y - 0.8 * s]], col); }
  /** Expression marks (head-local, k = head scale). */
  function marks(ctx, E, extra, t, k = 1) {
    const m = new Set(extra || []); if (E.mark) m.add(E.mark);
    const lw = LW * 0.75;
    if (m.has('sweat')) { const x = 25 * k, y = -14 * k + Math.sin(t * 6) * 0.8; const d = cr([[x, y - 5.5], [x + 2.9, y], [x, y + 2.6], [x - 2.9, y]], true, 6); fill(ctx, d, '#c4e9f7'); I(ctx, d, lw * 0.7, { closed: true }); fill(ctx, oval(x - 0.8, y - 0.4, 0.8, 1.2, 0, 8), '#ffffff'); }
    if (m.has('bang')) { const s = (1 + Math.abs(Math.sin(t * 8)) * 0.08) * k; ctx.save(); ctx.translate(27 * k, -30 * k); ctx.scale(s, s); ctx.rotate(0.15); const b = [[-2.4, -11], [2.8, -11], [1.3, 2], [-1.1, 2]]; fill(ctx, b, '#ffd34d'); I(ctx, b, lw * 0.75, { closed: true }); const dot = oval(0.1, 5.6, 1.9, 1.9, 0, 12); fill(ctx, dot, '#ffd34d'); I(ctx, dot, lw * 0.7, { closed: true }); ctx.restore(); }
    if (m.has('z')) { for (let i = 0; i < 2; i++) { const u = ((t / 2.4 + i * 0.5) % 1), x = (22 + u * 8) * k, y = -(24 + u * 14) * k, s = (0.8 + i * 0.35) * k; ctx.globalAlpha = 0.4 + 0.6 * Math.sin(u * Math.PI); line(ctx, [[x - 2.5 * s, y - 2.5 * s], [x + 2.5 * s, y - 2.5 * s], [x - 2.5 * s, y + 2.5 * s], [x + 2.5 * s, y + 2.5 * s]], lw * 0.8, S.ink); ctx.globalAlpha = 1; } }
    if (m.has('note')) { const x = 26 * k, y = -26 * k + Math.sin(t * 4) * 1.5; I(ctx, [[x, y], [x, y - 8 * k], [x + 4.5 * k, y - 6.5 * k]], lw * 0.8, { light: false, taper: 0 }); fill(ctx, oval(x - 1.8 * k, y + 0.4, 2.3 * k, 1.7 * k, -0.4, 12), S.ink); }
    if (m.has('spark')) { for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1, x = Math.cos(a) * 32 * k, y = (-24 + Math.sin(a * 1.3) * 10) * k, s = (1.8 + Math.sin(t * 6 + i) * 0.6) * k; star(ctx, x, y, s, '#ffe08a'); } }
    if (m.has('shine')) { for (let i = 0; i < 4; i++) { const a = -2.6 + i * 0.55, r = (34 + Math.sin(t * 5 + i) * 2) * k; const x = Math.cos(a) * r, y = Math.sin(a) * r - 6 * k; ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); const ln = [[0, -4 * k], [0, 3 * k]]; line(ctx, ln, LW * 0.9, '#ffd34d'); ctx.restore(); } star(ctx, 30 * k, -30 * k, 2.2 * k, '#fff3b0'); }
    if (m.has('heart')) { for (let i = 0; i < 3; i++) { const q = (t * 0.8 + i / 3) % 1; ctx.globalAlpha = (1 - q) * 0.95; const hx = (-14 + i * 13 + Math.sin(q * 6 + i) * 3) * k, hy = (-30 - q * 20) * k, hs = (3 + i * 0.5) * k; heart(ctx, hx, hy, hs + LW * 0.25, S.ink); heart(ctx, hx, hy, hs); ctx.globalAlpha = 1; } }
    if (m.has('vein')) { ctx.save(); ctx.translate(20 * k, -20 * k); for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); B(ctx, 1.2 * k, -4 * k, 2.8 * k, -2.4 * k, 4 * k, -1.2 * k, LW * 0.8, '#e0483c'); } ctx.restore(); }
    if (m.has('dots')) { for (let i = 0; i < 3; i++) fill(ctx, oval((22 + i * 5) * k, (-26 - i * 3) * k, (1.1 + i * 0.35) * k, (1.1 + i * 0.35) * k, 0, 10), rgba(S.ink, 0.85)); }
    if (m.has('drool')) { const d = cr([[5 * k, 13 * k], [7 * k, 18 * k], [5.6 * k, 20 * k], [4 * k, 18 * k]], true, 5); fill(ctx, d, '#bfe6f6'); I(ctx, d, lw * 0.5, { closed: true }); }
  }

  /**
   * Eyes, brows, blush, nose, mouth, whiskers (head-local, R = head radius) — cat.js face() with options:
   *   sep (eye angle, default 0.43), eyeY, nose: 'cat' | 'bear' | 'otter' | 'none', noseY, whisk, mouthW, mouthFlat, brows: false
   */
  const sph = (theta, Y, R) => [Math.sin(theta + Y) * R, Math.cos(theta + Y)];
  function face(ctx, E, C, Y, look, blink, R = 22, o = {}) {
    const sep = o.sep ?? 0.43, ey = o.eyeY ?? EV.eyeY;
    const eyes = [[-sep, -1], [sep, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R); return { ex, d, side }; });
    const bl = S.blush * (E.blush ? 1.6 * Math.max(1, E.blush) : 1) * (o.blushK ?? 1);
    for (const e of eyes) if (e.d > 0.3) {
      const bx = e.ex + e.side * 4.2 * e.d, by = ey + 7.4 * EV.eyeK + (o.blushY || 0);
      const gr = ctx.createRadialGradient(bx, by, 0, bx, by, 5.5 * EV.eyeK);
      gr.addColorStop(0, `rgba(244,120,128,${Math.min(0.85, 0.55 * bl)})`); gr.addColorStop(1, 'rgba(244,120,128,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(bx, by, 5.5 * EV.eyeK * e.d, 3.6 * EV.eyeK, 0, 0, TAU); ctx.fill();
      if (E.blush) for (let k = 0; k < 3; k++) line(ctx, [[bx - 2.2 + k * 1.9, by + 1.1], [bx - 1.2 + k * 1.9, by - 1.1]], LW * 0.32, `rgba(214,86,96,${0.55 * Math.min(1, bl)})`);
    }
    for (const e of eyes) if (e.d > 0.15) eye(ctx, e.ex, ey, clamp(e.d, 0.5, 1), e.side, E, look, C, blink);
    if (o.brows !== false) for (const e of eyes) if (e.d > 0.2) {
      const side = e.side, bx = e.ex + side * 0.4, by = ey - 9.4 * EV.eyeK + (E.browY || 0) + (E.browSplit && side < 0 ? -2.2 : 0) + (o.browY || 0);
      const a = (E.brow || 0) * side * 0.9 + (E.browSplit && side < 0 ? -0.35 : 0);
      const L = 3.1 * clamp(e.d, 0.5, 1) * (o.browL || 1), col = o.browCol || S.ink;
      if (o.bushy) { const p = cr([[bx - Math.cos(a) * L * 1.5, by - Math.sin(a) * L * 1.5 + 1], [bx - L * 0.6, by - 2.4], [bx + L * 0.8, by - 2.1 + Math.sin(a) * L], [bx + Math.cos(a) * L * 1.6, by + Math.sin(a) * L * 1.6 + 0.6], [bx, by + 0.9]], true, 5); fill(ctx, p, col); I(ctx, p, LW * 0.4, { closed: true }); }
      else B(ctx, bx - Math.cos(a) * L, by - Math.sin(a) * L, bx, by - 0.9, bx + Math.cos(a) * L, by + Math.sin(a) * L, LW * 1.05, col, { taper: 0.75 });
    }
    const fx = sph(0, Y, R)[0], nx = fx + Math.sin(Y) * 2.2, ny = ey + (o.noseY ?? 4.6);
    const nose = o.nose || 'cat';
    if (nose === 'cat') {
      const n = cr([[nx - 2.3, ny - 0.3], [nx + 2.3, ny - 0.3], [nx, ny + 2.3]], true, 5);
      fill(ctx, n, C.nose || '#e8787d'); I(ctx, n, LW * 0.45, { closed: true, jit: 0 }); fill(ctx, oval(nx - 0.7, ny + 0.2, 0.7, 0.45, 0, 8), 'rgba(255,255,255,0.7)');
    } else if (nose === 'bear' || nose === 'otter') {
      const wk = nose === 'otter' ? 1.25 : 1.05;
      const n = cr([[nx - 3.4 * wk, ny - 0.8], [nx + 3.4 * wk, ny - 0.8], [nx + 2 * wk, ny + 1.9], [nx, ny + 2.6], [nx - 2 * wk, ny + 1.9]], true, 5);
      fill(ctx, n, C.nose || '#3a2a28'); I(ctx, n, LW * 0.45, { closed: true, jit: 0 }); fill(ctx, oval(nx - 1.1, ny, 1.1, 0.6, 0, 8), 'rgba(255,255,255,0.6)');
    }
    if (nose !== 'beak') mouth(ctx, nx, ny + (nose === 'none' ? 0 : 2.3) + (o.mouthDY || 0), E, 1 - Math.abs(Y) * 0.3, { w: o.mouthW, flat: o.mouthFlat });
    if (E.tear) { const tx = eyes[0].ex + 1, ty = ey + 7; const d = cr([[tx, ty - 1], [tx + 1.6, ty + 2.6], [tx, ty + 4], [tx - 1.6, ty + 2.6]], true, 5); fill(ctx, d, 'rgba(170,220,250,0.9)'); }
    if (o.whisk) for (const side of [-1, 1]) {
      const [wx, d] = sph(side * 0.62, Y, R * 0.96); if (d < 0) continue;
      const L = 13 * (0.7 + 0.3 * d) * (o.whiskL || 1);
      for (let k = 0; k < EV.whisk; k++) {
        const y0 = ny + 1.2 + k * 2.4, x0 = wx + side * 2;
        B(ctx, x0, y0, x0 + side * L * 0.55, y0 - 1.4 + k * 1.2, x0 + side * L, y0 - 0.6 + k * 3.0, LW * 0.38, o.whiskCol || rgba(S.ink, 0.9), { taper: 1, tlen: 0.6 });
      }
    }
    return { eyes: eyes.map(e => ({ x: e.ex, y: ey, d: e.d, side: e.side })), nose: [nx, ny] };
  }

  /* ------------------------------------------------------------ limbs (from cat.js) */
  function foot(ctx, x, y, col, o = {}) {
    const w = o.w || 1;
    const p = cr([[x - 6.2 * w, y], [x - 5.4 * w, y - 4.8], [x, y - 5.8], [x + 5.6 * w, y - 4.6], [x + 6.6 * w, y]], true, 5);
    fill(ctx, p, col); I(ctx, p, LW * 0.9, { closed: true, seed: 61 });
    if (o.toes !== false) { line(ctx, [[x - 1.2, y - 0.4], [x - 1.2, y - 2.4]], LW * 0.32, S.ink); line(ctx, [[x + 1.9, y - 0.4], [x + 1.9, y - 2.4]], LW * 0.32, S.ink); }
  }
  /** Shoe (for townsfolk in shoes / boots). */
  function shoe(ctx, x, y, col, o = {}) {
    const w = o.w || 1, h = o.h || 6.2;
    const p = cr([[x - 6 * w, y], [x - 5.6 * w, y - h * 0.8], [x - 1, y - h], [x + 5.2 * w, y - h * 0.7], [x + 7.6 * w, y - 1.4], [x + 7 * w, y]], true, 5);
    fill(ctx, p, col); ctx.save(); trace(ctx, p); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - 6 * w, y - h, 12 * w, 1.6); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x - 8 * w, y - 1.8, 18 * w, 2); ctx.restore();
    I(ctx, p, LW * 0.9, { closed: true, seed: 63 });
  }
  const BEAN = '#f29aa3';
  function pawBeans(ctx, x, y, col, r = 5.6, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const p = cr([[-r, 0.5], [-r * 0.8, -r * 0.8], [0, -r * 1.12], [r * 0.8, -r * 0.8], [r, 0.5], [r * 0.6, r * 0.95], [-r * 0.6, r * 0.95]], true, 6);
    fill(ctx, p, col); I(ctx, p, LW * 0.75, { closed: true, jit: 0.1 });
    fill(ctx, cr([[-r * 0.42, r * 0.35], [0, -r * 0.05], [r * 0.42, r * 0.35], [r * 0.25, r * 0.7], [-r * 0.25, r * 0.7]], true, 5), BEAN);
    for (const [bx, by] of [[-0.62, -0.32], [-0.22, -0.68], [0.22, -0.68], [0.62, -0.32]]) fill(ctx, oval(bx * r, by * r, r * 0.17, r * 0.2, 0, 10), BEAN);
    ctx.restore();
  }
  /** Mitten paw (the cat's closed paw). */
  function mitten(ctx, px, py, col, k = 1) {
    const pw = cr([[px - 4.6 * k, py + 1 * k], [px - 3 * k, py - 3.4 * k], [px + 1.5 * k, py - 4 * k], [px + 4.8 * k, py - 1 * k], [px + 4 * k, py + 3.6 * k], [px - 2 * k, py + 4.2 * k]], true, 5);
    fill(ctx, pw, col); I(ctx, pw, LW * 0.72, { closed: true, seed: 71 });
    line(ctx, [[px + 0.2 * k, py + 1.2 * k], [px + 0.6 * k, py + 3.6 * k]], LW * 0.28, S.ink); line(ctx, [[px + 2.6 * k, py + 0.6 * k], [px + 3 * k, py + 3 * k]], LW * 0.28, S.ink);
  }
  /** Sleeve as a thick inked stroke + optional cuff; ends in the hand drawn by `hand`. */
  function limb(ctx, pts, w, col, o = {}) {
    line(ctx, pts, w + LW * 2, S.ink); line(ctx, pts, w, col);
    if (o.light) line(ctx, pts.slice(0, Math.floor(pts.length * 0.7)), w * 0.25, rgba('#ffffff', 0.35));
    if (o.cuff) {
      const n = pts.length, a = pts[n - 3], b = pts[n - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.save(); ctx.translate(b[0] - Math.cos(ang) * 3.2, b[1] - Math.sin(ang) * 3.2); ctx.rotate(ang);
      const hw = w * 0.56, cf = [[-1.6, -hw], [1.6, -hw], [1.6, hw], [-1.6, hw]]; fill(ctx, cf, o.cuff); I(ctx, cf, LW * 0.45, { closed: true, jit: 0, taper: 0 });
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------ small shared props */
  function camera(ctx, x, y, k = 1, col = '#3b4a5a', flash = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    const b = cr([[-8, -5], [8, -5], [8.6, 5], [-8.6, 5]], true, 2); fill(ctx, b, col); I(ctx, b, LW * 0.75 / k, { closed: true, jit: 0 });
    fill(ctx, [[-4, -5], [-2, -8], [3, -8], [5, -5]], col); I(ctx, [[-4, -5], [-2, -8], [3, -8], [5, -5]], LW * 0.6 / k, { closed: false, jit: 0, light: false, taper: 0 });
    const l = oval(0.5, 0.5, 3.8, 3.8, 0, 16); fill(ctx, l, '#a8e0e3'); I(ctx, l, LW * 0.6 / k, { closed: true, jit: 0 }); fill(ctx, oval(-0.7, -0.8, 1.2, 1, 0, 8), '#ffffff');
    fill(ctx, oval(6, -3, 1.2, 1, 0, 8), '#ffd34d');
    if (flash > 0) { ctx.globalAlpha = flash; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; line(ctx, [[6 + Math.cos(a) * 4, -4 + Math.sin(a) * 4], [6 + Math.cos(a) * (8 + flash * 5), -4 + Math.sin(a) * (8 + flash * 5)]], 1.6 / k, '#fff6b0'); } star(ctx, 6, -4, 1.8 * flash, '#ffffff'); ctx.globalAlpha = 1; }
    ctx.restore();
  }
  function balloon(ctx, x, y, col, t, k = 1, sx = 0, sy = 0) {
    const bx = x + Math.sin(t * 1.3) * 2 * k, by = y + Math.cos(t * 1.1) * 1.5 * k;
    const str = cr([[sx, sy], [lerp(sx, bx, 0.5) + 3 * k, lerp(sy, by, 0.5)], [bx, by + 12 * k]], false, 8);
    line(ctx, str, LW * 0.35, rgba(S.ink, 0.7));
    const b = cr([[bx, by - 12 * k], [bx + 10 * k, by - 4 * k], [bx + 7 * k, by + 8 * k], [bx, by + 11.5 * k], [bx - 7 * k, by + 8 * k], [bx - 10 * k, by - 4 * k]], true, 6);
    fill(ctx, b, col); ctx.save(); trace(ctx, b); ctx.clip(); ctx.fillStyle = rgba(mix(col, '#000000', 0.4), 0.35); ctx.beginPath(); ctx.ellipse(bx + 6 * k, by + 4 * k, 7 * k, 10 * k, 0.3, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(bx - 4 * k, by - 5 * k, 2 * k, 3.6 * k, 0.4, 0, TAU); ctx.fill(); ctx.restore();
    I(ctx, b, LW * 0.8, { closed: true });
    fill(ctx, [[bx - 1.6 * k, by + 13 * k], [bx + 1.6 * k, by + 13 * k], [bx, by + 11 * k]], col);
  }
  function grain(ctx, w, h) { if (!S.grain || typeof K === 'undefined') return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = S.grain; ctx.fillStyle = K.grain(ctx); ctx.fillRect(0, 0, w, h); ctx.restore(); }

  return { STYLES, use, get S() { return S; }, P, Fu, setLW, get LW() { return LW; }, I, B, round, shape, cel, EV, EXPR, EXPR_NAME, earShape, eye, mouth, heart, star, marks, face, sph,
    foot, shoe, pawBeans, mitten, limb, camera, balloon, grain, BEAN,
    TAU, clamp, lerp, cr, oval, trace, fill, line, mix, rgba };
})();
