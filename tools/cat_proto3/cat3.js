'use strict';
// Round 3 — direction 04 斗篷小旅人, refined into three variants:
//   4A 经典红斗篷        polished storybook ink (dark ink, half-lidded amber eyes with a warm catch-light)
//   4B 雨夜蓝斗篷·小渔夫  oilskin teal cloak, sou'wester brim (mustard underside), brass fish charm, storm lantern
//   4C 圆润软萌版        rounder + bigger head, thin warm-brown ink, soft shading, more blush
// Cat3.draw(ctx, x, y, { v, size, pose, t, expr, outfit, coat, facing, grip, yaw, glow, grain })
//   x,y = ground point (pose 'swim': body centre); size = px from ground to ear tips.
//   pose: idle | walk | cast | reel | celebrate | hold (paws at o.grip) | swim
const Cat3 = (() => {
  const { TAU, clamp, lerp, ease, cr, oval, fill, ink, brush, line, trace, mix, rgba, rodPts, cyc, keys } = K;

  /* ------------------------------------------------------------ variants */
  const VARIANTS = {
    '4A': {
      id: '4A', name: '经典红斗篷', ink: '#22171d', lwK: 0.92, minLW: 1.9,
      headK: 1, headY: -80, bodySX: 1, bodySY: 1, refH: 113,
      eyeK: 1.13, eyeY: 2.2, lid: 0.31, pupilW: 1.95, hlR: 1.75, brow: 'dash', flick: 0.32, blush: 0.38, whisk: 2,
      hood: 'classic', shade: 'cel', grain: 0.5, halo: 0.42, sheen: 0, charm: null, lantern: 'box',
      iris0: '#ffe08a', iris1: '#d9822b', irisRim: '#9a4f16',
      cel: { paw: -118, fish: -132 },
      outfits: [
        { name: '暮红斗篷', note: '默认', cloak: '#ad4738', cloakD: '#7c2d27', cloakL: '#cf6a52', lining: '#f2dfbb', trim: '#e8b55a', strap: '#5b3a26' },
        { name: '外公的草帽', note: '苔绿斗篷 · 兜帽放下', cloak: '#5f7f4d', cloakD: '#41603a', cloakL: '#7f9f66', lining: '#efe2bf', trim: '#d8a447', strap: '#5b3a26', hat: 'straw' },
        { name: '雪花毛线帽', note: '冰钓 · 长围巾', cloak: '#36517c', cloakD: '#25395a', cloakL: '#4f6d99', lining: '#e9e1d2', trim: '#f2c25b', strap: '#5b3a26', hat: 'knit', scarf: '#d65a4a' },
      ],
    },
    '4B': {
      id: '4B', name: '雨夜蓝斗篷·小渔夫', ink: '#14191f', lwK: 0.92, minLW: 1.9,
      headK: 1, headY: -80, bodySX: 1.02, bodySY: 1, refH: 113,
      eyeK: 1.12, eyeY: 2.6, lid: 0.3, pupilW: 1.95, hlR: 1.75, brow: 'dash', flick: 0.32, blush: 0.34, whisk: 2,
      hood: 'souwester', shade: 'cel', grain: 0.42, halo: 0.42, sheen: 1, charm: 'fish', lantern: 'storm',
      iris0: '#ffe39a', iris1: '#dd8a2c', irisRim: '#97521a',
      cel: { paw: -120, fish: -136 },
      outfits: [
        { name: '雨夜蓝油布斗篷', note: '默认', cloak: '#236a7c', cloakD: '#154352', cloakL: '#4596a6', lining: '#e7b84a', trim: '#e7b84a', strap: '#3d2a1e' },
        { name: '经典黄油布', note: '暴风雨天 · 老水手黄', cloak: '#e3ac2f', cloakD: '#b37e1c', cloakL: '#f6cd63', lining: '#1f4a5c', trim: '#1f4a5c', strap: '#3d2a1e', yellow: true },
        { name: '冰钓 · 毛线帽', note: '兜帽放下 · 长围巾', cloak: '#284a63', cloakD: '#183247', cloakL: '#41698a', lining: '#e7b84a', trim: '#e7b84a', strap: '#3d2a1e', hat: 'knit', scarf: '#e7b84a', knitCol: ['#eef0f2', '#2a6276'] },
      ],
    },
    '4C': {
      id: '4C', name: '圆润软萌版', ink: '#5a3a2f', lwK: 0.6, minLW: 1.25,
      headK: 1.24, headY: -71, bodySX: 1.1, bodySY: 0.82, refH: 112,
      eyeK: 1.22, eyeY: 3.8, lid: 0.22, pupilW: 2.5, hlR: 2.0, brow: 'dot', flick: 0, blush: 0.6, whisk: 2,
      hood: 'round', shade: 'soft', grain: 0.14, halo: 0.5, sheen: 0, charm: 'bell', lantern: 'round',
      iris0: '#ffe7a0', iris1: '#e49445', irisRim: '#b5652a',
      cel: { hug: true },
      outfits: [
        { name: '莓果红斗篷', note: '默认', cloak: '#d8665a', cloakD: '#b14d48', cloakL: '#f08b78', lining: '#ffe0c2', trim: '#f2c46a', strap: '#9a6a4a' },
        { name: '樱花春衫', note: '樱粉斗篷 · 耳边花', cloak: '#f2a2b4', cloakD: '#d47c92', cloakL: '#ffc4d0', lining: '#fff6ea', trim: '#f2c46a', strap: '#9a6a4a', flowers: true },
        { name: '雪花毛线帽', note: '冰钓 · 长围巾', cloak: '#6f8fc0', cloakD: '#53709f', cloakL: '#94b0db', lining: '#f6f1e6', trim: '#f2c46a', strap: '#9a6a4a', hat: 'knit', scarf: '#f08b78', knitCol: ['#f7f3ea', '#e66f62'] },
      ],
    },
  };
  const COATS = [
    { name: '团子', note: '白猫', fur: '#fbf6ec', shade: '#e6dccd', deep: '#cdbfae', earIn: '#f6aaa2', nose: '#e8787d' },
    { name: '花卷', note: '三花', fur: '#fcf6ea', shade: '#e8dac6', deep: '#d0bea6', earIn: '#f3a69c', nose: '#dc6d70', patch: ['#e8913f', '#3a3134'], tail: '#e8913f' },
    { name: '墨点', note: '奶牛', fur: '#f9f4ea', shade: '#e0d6c6', deep: '#c8baa7', earIn: '#e0979a', nose: '#c95f69', patch: ['#33303a', '#33303a'], tail: '#33303a', tux: true, lidSide: -1 },
  ];

  COATS.push({ name: '橘子', note: '橘色虎斑', fur: '#f5b36a', shade: '#e49a4e', deep: '#c97a36', earIn: '#f3a69c', nose: '#e07670', tabby: '#c86a2c', white: '#fffaf1' });
  let V = VARIANTS['4A']; // current variant while drawing
  const I = (ctx, pts, w, o = {}) => ink(ctx, pts, w, Object.assign({ col: V.ink }, o));
  const B = (ctx, x0, y0, cx, cy, x1, y1, w, col, o) => brush(ctx, x0, y0, cx, cy, x1, y1, w, col || V.ink, o);

  /* ------------------------------------------------------------ expressions */
  // eye: lid (default half-lidded) | open | focus | wide | squint | closed | happy | teary | smug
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
  };

  /* ------------------------------------------------------------ pose solver (body space) */
  function pose(o) {
    const t = o.t || 0, P = { bob: 0, lean: 0, sy: 1, lift: [0, 0], fx: [0, 0], pawN: [6.5, -42], pawF: null, tailA: 0, swing: Math.sin(t * 2.1) * 0.16, rod: null, jump: 0, look: 0, expr: o.expr || 'drowsy', blink: 1, fish: null, marks: [], hem: 0 };
    const bl = cyc(t, 3.9, 0.3); P.blink = bl < 0.035 ? 0.05 : 1;
    if (o.noBlink) P.blink = 1;
    switch (o.pose) {
      case 'walk': {
        const w = t * TAU * 1.5;
        P.fx = [Math.sin(w) * 7, Math.sin(w + Math.PI) * 7]; P.lift = [Math.max(0, Math.cos(w)) * 4.5, Math.max(0, Math.cos(w + Math.PI)) * 4.5];
        P.bob = -Math.abs(Math.cos(w)) * 2; P.lean = 0.05; P.swing = Math.sin(w) * 0.35; P.tailA = Math.sin(w) * 0.12; P.hem = Math.sin(w) * 1.6;
        P.pawN = [7 + Math.sin(w + Math.PI) * 1.2, -42]; break;
      }
      case 'cast': {
        const u = o.castU ?? cyc(t, 2.8);
        const ang = keys(u, [[0, -0.75], [0.36, -2.3], [0.46, -0.42], [0.6, -0.58], [1, -0.62]], ease);
        P.lean = keys(u, [[0, 0], [0.36, -0.12], [0.46, 0.13], [0.7, 0.03], [1, 0]]);
        P.rod = { ang, bend: keys(u, [[0, 0.05], [0.36, -0.25], [0.44, 0.5], [0.55, 0.12], [1, 0.08]]), fly: u > 0.42 ? clamp((u - 0.42) / 0.22, 0, 1) : 0, u };
        P.pawN = [17, -40]; P.pawF = [10, -37]; P.expr = o.expr || (u > 0.3 && u < 0.62 ? 'focus' : 'drowsy'); P.swing = Math.sin(t * 2.4) * 0.25 - P.lean * 2;
        P.fx = [6, -6]; P.hem = -P.lean * 10; break;
      }
      case 'reel': {
        const j = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
        P.lean = -0.2 + Math.sin(t * 5.3) * 0.04; P.bob = 0.6 + j * 0.4;
        P.rod = { ang: -0.92 + Math.sin(t * 4.1) * 0.1 + j * 0.02, bend: 1.0 + Math.sin(t * 6) * 0.12, taut: true, crank: t * 9 };
        P.pawN = [18, -38]; P.pawF = [11, -33]; P.expr = o.expr || 'serious'; P.fx = [10, -6]; P.tailA = -0.35 + j * 0.05; P.swing = Math.sin(t * 9) * 0.45; P.hem = 3;
        break;
      }
      case 'celebrate': {
        const u = o.hopU ?? cyc(t, 1.1), hop = Math.sin(u * Math.PI);
        P.jump = -hop * 12; P.sy = 1 + (u < 0.12 || u > 0.9 ? -0.06 : 0.04 * hop);
        if (V.cel.hug) { // big-headed chibi: hug the fish in front of the tummy instead of lifting it
          P.pawN = [21, -40]; P.pawF = [-15, -38]; P.midN = [24, -50]; P.midF = [-20, -48]; P.fish = { x: 3, y: -36, wig: Math.sin(t * 14) * 0.08 - 0.08, sc: 1.75 }; P.hug = true;
        } else {
          const py = V.cel.paw - hop * 2;
          P.pawN = [21, py]; P.pawF = [-18, py]; P.midN = [32, -70]; P.midF = [-28, -70]; P.fish = { x: 2, y: V.cel.fish - hop * 2, wig: Math.sin(t * 14) * 0.12 };
        }
        P.expr = o.expr || 'happy'; P.tailA = Math.sin(t * 9) * 0.3; P.swing = Math.sin(t * 7) * 0.5; P.lift = [hop * 3, hop * 3]; P.marks.push('spark'); P.hem = Math.sin(t * 9) * 1.5; break;
      }
      default: { // idle
        P.sy = 1 + Math.sin(t * 2.2) * 0.012; P.tailA = Math.sin(t * 1.3) * 0.08; P.look = Math.sin(t * 0.37) > 0.7 ? 0.5 : 0;
      }
    }
    return P;
  }

  /* ------------------------------------------------------------ face parts */
  const sph = (theta, Y, R) => [Math.sin(theta + Y) * R, Math.cos(theta + Y)];

  function earShape(ctx, bx, by, rot, h, side, C, LW, fold, inner = true) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
    const r = V.hood === 'round' ? 1.12 : 1;
    const tipX = side * 1.4 + (fold || 0) * side * 3;
    const out = cr([[-7.2 * r, 3], [-6.4 * r, -h * 0.42], [tipX - 1.4 * r, -h + 0.4], [tipX + 1.4 * r, -h + 0.6], [6.6 * r, -h * 0.4], [7.2 * r, 3]], false, 6);
    fill(ctx, out.concat([[0, 6]]), C.earFur || C.fur);
    if (inner) {
      const inn = cr([[-3.8 * r, 2], [-3 * r, -h * 0.38], [tipX * 0.7, -h * 0.74], [3.2 * r, -h * 0.34], [3.9 * r, 2]], false, 5);
      fill(ctx, inn, C.earIn);
      if (V.shade === 'soft') { ctx.save(); trace(ctx, inn); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-1.2, -h * 0.25, 1.6, h * 0.3, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    }
    I(ctx, out, LW, { seed: 11 + side * 3, taper: 0.5, light: false, jit: V.shade === 'soft' ? 0.08 : 0.22 });
    ctx.restore();
  }

  function eye(ctx, x, y, sc, side, E, P, C, LW) {
    const rx = 5.0 * V.eyeK * sc, ry = 5.9 * V.eyeK;
    const kind = E.eye, lx = (E.look ?? P.look ?? 0) * 1.3 * V.eyeK;
    if (kind === 'happy') {
      B(ctx, x - rx - 0.4, y + 1.8, x, y - 6.4 * V.eyeK, x + rx + 0.4, y + 1.8, LW * 1.25, null, { taper: 0.85 });
      return;
    }
    if (kind === 'closed' || (P.blink < 0.2 && kind !== 'wide')) {
      B(ctx, x - rx - 0.5, y + 0.4, x, y + 4.6 * V.eyeK, x + rx + 0.5, y + 0.4, LW * 1.2, null, { taper: 0.75 });
      if (V.flick) B(ctx, x + side * (rx + 0.2), y + 0.2, x + side * (rx + 1.8), y - 0.6, x + side * (rx + 3), y - 2, LW * 0.55);
      return;
    }
    const wide = kind === 'wide', R = wide ? 1.13 : 1;
    const ex = rx * R, ey = ry * R;
    const shape = oval(x, y, ex, ey, 0, 36);
    const cover = { lid: V.lid, open: V.lid * 0.45, focus: V.lid * 0.85, squint: 0.5, smug: 0.5, teary: 0.04, wide: 0 }[kind] ?? V.lid;
    const tilt = { squint: 1.9, teary: -1.7, smug: 0.5, lid: -0.4, focus: 0.5 }[kind] || 0;
    const bulge = { squint: 0.5, smug: 0.8, teary: 1.2 }[kind] ?? 1.25;
    const ly = y - ey + 2 * ey * cover;
    const lidAt = xx => { const u = clamp((xx - x) / ex, -1.25, 1.25) * side; return ly + tilt * (-u) - bulge * (1 - u * u); };

    ctx.save(); trace(ctx, shape); ctx.clip();
    const g = ctx.createLinearGradient(x, y - ey, x, y + ey);
    g.addColorStop(0, V.iris1); g.addColorStop(0.55, V.iris0); g.addColorStop(1, '#fff3c2');
    if (wide) {
      ctx.fillStyle = '#fffbf2'; ctx.fillRect(x - 12, y - 12, 24, 24);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + lx * 0.4, y + 0.5, 3.4 * sc * V.eyeK, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = g; ctx.fillRect(x - 12, y - 12, 24, 24);
      // darker rim for depth
      ink(ctx, shape, 1.6 * V.eyeK, { closed: true, col: rgba(V.irisRim, 0.55), light: false, jit: 0 });
      // warm reflected light along the bottom (the lantern's catch-light)
      ctx.fillStyle = 'rgba(255,246,205,0.65)'; ctx.beginPath(); ctx.ellipse(x + 0.4, y + ey * 0.72, ex * 0.62, 1.7 * V.eyeK, 0, 0, TAU); ctx.fill();
    }
    // pupil
    ctx.fillStyle = mix(V.ink, '#000000', 0.2); ctx.beginPath();
    if (wide) ctx.arc(x + lx * 0.4, y + 0.5, 1.25 * sc * V.eyeK, 0, TAU);
    else if (kind === 'teary') ctx.ellipse(x + lx, y + 0.8, 2.9 * sc * V.eyeK, 3.6 * V.eyeK, 0, 0, TAU);
    else ctx.ellipse(x + lx, y + 1.0, V.pupilW * sc, 3.9 * V.eyeK, 0, 0, TAU);
    ctx.fill();
    // catch-lights: big warm one under the lid + a small sparkle
    const hr = V.hlR * (kind === 'teary' ? 1.3 : 1);
    const hx = x - 1.7 * sc * V.eyeK + lx * 0.3;
    let hy = wide ? y - 1.6 : lidAt(hx) + hr + 0.7; hy = Math.min(hy, y + ey * 0.3);
    ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.ellipse(hx, hy, hr, hr * 1.1, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 2.0 * sc * V.eyeK + lx * 0.3, y + ey * 0.42, 0.8 * V.eyeK, 0, TAU); ctx.fill();
    if (kind === 'teary') { ctx.fillStyle = 'rgba(150,210,245,0.6)'; ctx.fillRect(x - 12, y + ey - 2.6, 24, 4); ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.arc(x + 1.2, y + 2.6, 1.0 * V.eyeK, 0, TAU); ctx.fill(); }
    // upper lid in fur colour
    if (!wide) {
      const lf = C.lidSide === side ? C.patch[0] : C.fur;
      const lidPath = () => { ctx.beginPath(); ctx.moveTo(x - ex - 3, y - ey - 4); ctx.lineTo(x + ex + 3, y - ey - 4); for (let i = 0; i <= 16; i++) { const xx = x + ex + 2 - i / 16 * (2 * ex + 4); ctx.lineTo(xx, lidAt(xx)); } ctx.closePath(); };
      // repaint the lid inside a slightly larger oval so no iris fringe survives the anti-aliased clip edge
      ctx.restore(); ctx.save(); trace(ctx, oval(x, y, ex + 0.9, ey + 0.9, 0, 36)); ctx.clip(); ctx.fillStyle = lf; lidPath(); ctx.fill();
      if (kind === 'smug') { ctx.fillStyle = lf; ctx.beginPath(); ctx.ellipse(x, y + ey + 1.2, ex * 1.5, 3.4 * V.eyeK, 0, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
    if (!wide) {
      const lp = []; for (let i = 0; i <= 14; i++) { const xx = x - ex * 1.0 + i / 14 * ex * 2.04; lp.push([xx, lidAt(xx) + 0.2]); }
      if (side < 0) lp.reverse();
      I(ctx, lp, LW * (V.brow === 'dot' ? 1.15 : 1.3), { light: false, taper: 0.45, tlen: 0.22, jit: 0.06 });
      const o = lp[lp.length - 1];
      if (V.flick) B(ctx, o[0] - side * 0.4, o[1], o[0] + side * 1.3 * V.flick, o[1] - 0.3, o[0] + side * 2.4 * V.flick, o[1] - 1.7 * V.flick, LW * 0.55);
      // lower rim (thin)
      const sm = kind === 'smug' ? 0.55 : 1.05;
      B(ctx, x - ex * 0.82, y + ey * 0.6, x, y + ey * sm, x + ex * 0.82, y + ey * 0.6, LW * 0.42, rgba(V.ink, 0.85), { taper: 1 });
    } else I(ctx, shape, LW * 0.85, { closed: true, jit: 0.15 });
  }

  function mouth(ctx, x, y, E, LW, sc) {
    const k = E.mouth, w = 3.3 * sc * (V.hood === 'round' ? 0.9 : 1);
    if (k === 'w' || k === 'smirk') {
      const up = k === 'smirk' ? 1.5 : 0;
      B(ctx, x - w, y + 0.2 - up * 0.2, x - w * 0.5, y + 2.5, x, y + 0.5, LW * 0.62, null, { taper: 0.6 });
      B(ctx, x, y + 0.5, x + w * 0.5, y + 2.5 - up, x + w + up * 0.6, y - up * 0.9, LW * 0.62, null, { taper: 0.6 });
      return;
    }
    if (k === 'flat') { B(ctx, x - w * 0.8, y + 1.2, x, y + 1.6, x + w * 0.8, y + 1.0, LW * 0.6); return; }
    if (k === 'wobble') { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12; p.push([x - w * 1.1 + u * w * 2.2, y + 2.2 + Math.sin(u * TAU * 1.5) * 0.8 - Math.sin(u * Math.PI) * 0.9]); } I(ctx, p, LW * 0.6, { light: false, taper: 0.6 }); return; }
    let pts;
    if (k === 'open') pts = cr([[x - w * 1.2, y + 0.2], [x, y + 1.0], [x + w * 1.2, y + 0.2], [x + w * 0.75, y + 4.6], [x, y + 5.4], [x - w * 0.75, y + 4.6]], true, 6);
    else if (k === 'o') pts = oval(x, y + 2.4, 1.9, 2.4, 0, 20);
    else if (k === 'yawn') pts = oval(x, y + 3, 2.4, 3.5, 0, 20);
    else if (k === 'grit') pts = cr([[x - w * 1.2, y + 0.8], [x + w * 1.2, y + 0.1], [x + w * 1.0, y + 3.5], [x - w * 1.0, y + 3.7]], true, 4);
    if (!pts) return;
    fill(ctx, pts, k === 'grit' ? '#fffaf0' : '#7d2f39');
    if (k === 'open' || k === 'yawn') { ctx.save(); trace(ctx, pts); ctx.clip(); ctx.fillStyle = '#f07e88'; ctx.beginPath(); ctx.ellipse(x, y + (k === 'yawn' ? 6.2 : 5.4), w * 0.8, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    if (k === 'grit') { line(ctx, [[x - w, y + 1.9], [x + w, y + 1.7]], LW * 0.32, V.ink); line(ctx, [[x, y + 0.5], [x, y + 3.5]], LW * 0.28, V.ink); }
    I(ctx, pts, LW * 0.58, { closed: true, jit: 0.15 });
  }

  function marks(ctx, hx, hy, E, P, LW, t, k = 1) {
    const m = new Set(P.marks); if (E.mark) m.add(E.mark);
    const lw = LW * 0.75;
    if (m.has('sweat')) { const x = hx + 25 * k, y = hy - 14 * k + Math.sin(t * 6) * 0.8; const d = cr([[x, y - 5.5], [x + 2.9, y], [x, y + 2.6], [x - 2.9, y]], true, 6); fill(ctx, d, '#c4e9f7'); I(ctx, d, lw * 0.7, { closed: true }); fill(ctx, oval(x - 0.8, y - 0.4, 0.8, 1.2, 0, 8), '#ffffff'); }
    if (m.has('bang')) { const s = (1 + Math.abs(Math.sin(t * 8)) * 0.08) * k; ctx.save(); ctx.translate(hx + 27 * k, hy - 30 * k); ctx.scale(s, s); ctx.rotate(0.15); const b = [[-2.4, -11], [2.8, -11], [1.3, 2], [-1.1, 2]]; fill(ctx, b, '#ffd34d'); I(ctx, b, lw * 0.75, { closed: true }); fill(ctx, oval(0.1, 5.6, 1.9, 1.9, 0, 12), '#ffd34d'); I(ctx, oval(0.1, 5.6, 1.9, 1.9, 0, 12), lw * 0.7, { closed: true }); ctx.restore(); }
    if (m.has('z')) { for (let i = 0; i < 2; i++) { const u = cyc(t, 2.4, i * 0.5), x = hx + (22 + u * 8) * k, y = hy - (24 + u * 14) * k, s = (0.8 + i * 0.35) * k; ctx.globalAlpha = 0.4 + 0.6 * Math.sin(u * Math.PI); line(ctx, [[x - 2.5 * s, y - 2.5 * s], [x + 2.5 * s, y - 2.5 * s], [x - 2.5 * s, y + 2.5 * s], [x + 2.5 * s, y + 2.5 * s]], lw * 0.8, V.ink); ctx.globalAlpha = 1; } }
    if (m.has('note')) { const x = hx + 26 * k, y = hy - 26 * k + Math.sin(t * 4) * 1.5; I(ctx, [[x, y], [x, y - 8 * k], [x + 4.5 * k, y - 6.5 * k]], lw * 0.8, { light: false, taper: 0 }); fill(ctx, oval(x - 1.8 * k, y + 0.4, 2.3 * k, 1.7 * k, -0.4, 12), V.ink); }
    if (m.has('spark')) { for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1, x = hx + Math.cos(a) * 32 * k, y = hy + (-24 + Math.sin(a * 1.3) * 10) * k, s = (1.8 + Math.sin(t * 6 + i) * 0.6) * k; fill(ctx, [[x, y - 3 * s], [x + 0.8 * s, y - 0.8 * s], [x + 3 * s, y], [x + 0.8 * s, y + 0.8 * s], [x, y + 3 * s], [x - 0.8 * s, y + 0.8 * s], [x - 3 * s, y], [x - 0.8 * s, y - 0.8 * s]], '#ffe08a'); } }
  }

  /** Eyes, brows, blush, nose, mouth, whiskers (head-local coords; R = head radius). */
  function face(ctx, E, P, C, LW, Y, t, R = 22, opts = {}) {
    const eyes = [[-0.43, -1], [0.43, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R); return { ex, d, side }; });
    const ey = V.eyeY;
    // blush first (under the eyes)
    const bl = Math.max(V.blush * (E.blush ? 1.6 : 1), 0);
    for (const e of eyes) if (e.d > 0.3) {
      const bx = e.ex + e.side * 4.2 * e.d, by = ey + 7.4 * V.eyeK;
      const gr = ctx.createRadialGradient(bx, by, 0, bx, by, 5.5 * V.eyeK);
      gr.addColorStop(0, `rgba(244,120,128,${0.55 * bl})`); gr.addColorStop(1, 'rgba(244,120,128,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(bx, by, 5.5 * V.eyeK * e.d, 3.6 * V.eyeK, 0, 0, TAU); ctx.fill();
      if (V.blush > 0.5 || E.blush) for (let k = 0; k < 3; k++) line(ctx, [[bx - 2.2 + k * 1.9, by + 1.1], [bx - 1.2 + k * 1.9, by - 1.1]], LW * 0.32, `rgba(214,86,96,${0.55 * Math.min(1, bl)})`);
    }
    for (const e of eyes) if (e.d > 0.15) eye(ctx, e.ex, ey, clamp(e.d, 0.5, 1), e.side, E, P, C, LW);
    // brows
    for (const e of eyes) if (e.d > 0.2) {
      const side = e.side, bx = e.ex + side * 0.4, by = ey - (V.brow === 'dot' ? 8.9 : 9.4) * V.eyeK + (E.browY || 0) + (E.browSplit && side < 0 ? -2.2 : 0);
      const a = (E.brow || 0) * side * 0.9 + (E.browSplit && side < 0 ? -0.35 : 0);
      const col = C.tux ? '#f3ecdf' : V.ink;
      if (V.brow === 'dot') { ctx.save(); ctx.translate(bx, by - 0.6); ctx.rotate(a * 0.8); ctx.fillStyle = rgba(col === V.ink ? V.ink : col, 0.85); ctx.beginPath(); ctx.ellipse(0, 0, 1.9 * clamp(e.d, 0.6, 1), 1.05, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      else { const L = 3.1 * clamp(e.d, 0.5, 1); B(ctx, bx - Math.cos(a) * L, by - Math.sin(a) * L, bx, by - 0.9, bx + Math.cos(a) * L, by + Math.sin(a) * L, LW * 1.05, col, { taper: 0.75 }); }
    }
    // nose + mouth
    const fx = sph(0, Y, R)[0], nx = fx + Math.sin(Y) * 2.2, ny = ey + 4.6 * (V.hood === 'round' ? 1.12 : 1);
    const nose = cr([[nx - 2.3, ny - 0.3], [nx + 2.3, ny - 0.3], [nx, ny + 2.3]], true, 5);
    fill(ctx, nose, C.nose); I(ctx, nose, LW * 0.45, { closed: true, jit: 0 });
    fill(ctx, oval(nx - 0.7, ny + 0.2, 0.7, 0.45, 0, 8), 'rgba(255,255,255,0.7)');
    mouth(ctx, nx, ny + 2.3, E, LW, 1 - Math.abs(Y) * 0.3);
    // whiskers
    if (!opts.noWhisk) for (const side of [-1, 1]) {
      const [wx, d] = sph(side * 0.62, Y, R * 0.96); if (d < 0) continue;
      const L = (V.hood === 'round' ? 10 : 13) * (0.7 + 0.3 * d);
      for (let k = 0; k < V.whisk; k++) {
        const y0 = ny + 1.2 + k * 2.4, x0 = wx + side * 2;
        B(ctx, x0, y0, x0 + side * L * 0.55, y0 - 1.4 + k * 1.2, x0 + side * L, y0 - 0.6 + k * 3.0 + Math.sin(t * 2 + k) * 0.3, LW * 0.38, C.tux ? '#f4eee4' : rgba(V.ink, 0.9), { taper: 1, tlen: 0.6 });
      }
    }
    return eyes;
  }

  /* ------------------------------------------------------------ head (with hood / hat) */
  function headPts(yaw) {
    const r = V.hood === 'round';
    const raw = r ? [
      [0, -20], [14, -18.5], [22.5, -10], [25, 0], [26.5 - yaw * 2, 6], [24.5, 11], [18.5, 16], [8, 19], [0, 19.4], [-8, 19], [-18.5, 16], [-24.5, 11], [-26.5, 6], [-25, 0], [-22.5, -10], [-14, -18.5],
    ] : [
      [0, -20], [13, -18.5], [21.5, -10], [23.5 + yaw * 2, 0], [28 - yaw * 3, 4.5], [22.5, 6.8], [26 - yaw * 2, 10.5], [17, 14.8], [7, 17.6], [0, 18], [-7, 17.6], [-17, 14.8], [-26.5, 10.5], [-22.5, 6.8], [-28.5, 4], [-23.5, 0], [-21.5, -10], [-13, -18.5],
    ];
    return cr(raw.map(([x, y]) => [x * (1 - yaw * 0.08) + (y > 0 && x > 0 ? yaw * 3 : 0), y]), true, 6);
  }

  function head(ctx, o, P, C, F, LW, yaw) {
    const E = Object.assign({}, EXPR[P.expr] || EXPR.drowsy);
    const t = o.t || 0, R = 22, Y = yaw;
    ctx.save(); if (E.tilt) ctx.rotate(E.tilt);
    const hoodUp = !F.hat && !F.bare;
    const earDroop = E.ear || 0;
    const ears = [[-0.64, -1], [0.64, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R * 0.95); return { ex, d, side }; });
    const earH = V.hood === 'round' ? 13.5 : 15;
    const earGeom = e => [e.ex * 0.98, -19 + (1 - e.d) * 3, e.side * (0.3 + earDroop * 0.6) + Y * 0.1, earH * (0.75 + 0.25 * e.d)];
    // --- hood back / collar ---
    if (hoodUp) {
      let hb;
      if (V.hood === 'souwester') hb = cr([[-27, -6], [-25, -19], [-9, -29], [10, -28], [25, -17], [28, -4], [32, 8], [36.5, 17], [24, 21], [0, 23], [-24, 21], [-36.5, 17], [-32, 8], [-28, -4]], true, 7);
      else if (V.hood === 'round') hb = cr([[-28, -4], [-25, -19], [-9, -28.5], [10, -28], [25, -18], [28.5, -2], [25, 15], [0, 23], [-25, 15]], true, 7);
      else hb = cr([[-26.5, -4], [-24.5, -18.5], [-8, -27.5], [10, -26.5], [25.5, -14], [27.5, 4], [22, 18], [0, 23], [-22.5, 18]], true, 7);
      hb = hb.map(([x, y]) => [x - yaw * 4 * (x < 0 ? 1.4 : 0.6), y]);
      fill(ctx, hb, F.cloakD);
      if (V.hood === 'souwester') { ctx.save(); trace(ctx, hb); ctx.clip(); for (const sd of [-1, 1]) fill(ctx, cr([[sd * 38, 18], [sd * 30, 21], [sd * 24, 19], [sd * 31, 13]], true, 5).map(([x, y]) => [x - yaw * 4, y]), F.lining); ctx.restore(); }
      I(ctx, hb, LW, { closed: true, seed: 21 });
    } else if (!F.bare) {
      // hood pushed down: soft bunched collar behind the chin
      const col = cr([[-27, 8], [-22, 21], [0, 27], [22, 21], [27, 8], [17, 14], [0, 17], [-17, 14]], true, 6);
      fill(ctx, col, F.cloakD); ctx.save(); trace(ctx, col); ctx.clip(); B(ctx, -14, 15, -10, 20, -6, 24, LW * 0.5, rgba(V.ink, 0.5)); B(ctx, 12, 15, 10, 20, 7, 24, LW * 0.5, rgba(V.ink, 0.5)); ctx.restore();
      I(ctx, col, LW, { closed: true, seed: 22 });
    }
    // --- ears (behind the hood front) ---
    const earC = side => (C.tux && side < 0) ? Object.assign({}, C, { fur: C.patch[0], earIn: '#b9767c' }) : C;
    for (const e of ears) if (e.d > -0.5) { const [bx, by, rot, h] = earGeom(e); earShape(ctx, bx, by, rot, h, e.side, earC(e.side), LW, earDroop); }
    // --- head ball ---
    const hp = headPts(yaw);
    fill(ctx, hp, C.fur);
    ctx.save(); trace(ctx, hp); ctx.clip();
    const fxOff = Math.sin(Y) * 8;
    if (C.patch) {
      if (C.tux) { const lx = sph(-0.43, Y, R)[0]; fill(ctx, cr([[-34, -30], [lx + 6, -30], [lx + 9.5, -12], [lx + 9, V.eyeY + 4], [lx + 2, V.eyeY + 9.5], [lx - 8, V.eyeY + 8], [-34, 4]], true, 6), C.patch[0]); }
      else { fill(ctx, cr([[-30, -26], [-4, -24], [-6, -12], [-14, -3], [-30, -1]], true, 6), C.patch[1]); fill(ctx, cr([[6, -26], [30, -24], [30, 1], [17, -2], [10, -12]], true, 6), C.patch[0]); }
    }
    if (C.tabby) tabbyHead(ctx, C, Y, fxOff, LW);
    if (V.shade === 'soft') {
      const g = ctx.createRadialGradient(-6, -4, 4, 4, 8, 30); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0)'); g.addColorStop(1, rgba(C.deep, 0.55));
      ctx.fillStyle = g; ctx.fillRect(-32, -30, 64, 60);
    } else {
      ctx.fillStyle = rgba(C.deep, 0.5); ctx.beginPath(); ctx.ellipse(7, 25, 30, 12, -0.12, 0, TAU); ctx.fill();
    }
    ctx.restore();
    I(ctx, hp, LW, { closed: true, seed: 5, jit: V.shade === 'soft' ? 0.08 : 0.18 });
    // --- face ---
    face(ctx, E, P, C, LW, Y, t, R);
    if (o.goggles) goggles(ctx, Y, R, LW, t);
    // --- hood front: cap over the forehead + lining rim ---
    if (hoodUp) {
      const rimC = Math.sin(Y) * 5;
      const deep = V.hood === 'round' ? 1.5 : 0;
      const rim = cr([[-25 - yaw * 2, 3], [-19.5 + rimC * 0.4, -10 - deep], [rimC, -14 - deep], [19.5 + rimC * 0.6, -10 - deep], [25 - yaw * 2, 3]], false, 8);
      const cap = rim.concat(cr([[27.5 - yaw * 3, 3], [26, -14.5], [10, -28], [-8 - yaw * 4, -29], [-25.5 - yaw * 6, -17.5], [-27.5 - yaw * 4, 3]], false, 8));
      fill(ctx, cap, F.cloak);
      ctx.save(); trace(ctx, cap); ctx.clip();
      if (V.shade === 'soft') { const g = ctx.createLinearGradient(-20, -28, 20, 0); g.addColorStop(0, rgba(F.cloakL, 0.7)); g.addColorStop(0.5, rgba(F.cloak, 0)); g.addColorStop(1, rgba(F.cloakD, 0.6)); ctx.fillStyle = g; ctx.fillRect(-30, -32, 60, 40); }
      else { ctx.fillStyle = rgba(F.cloakD, 0.55); ctx.beginPath(); ctx.ellipse(18, -2, 16, 26, 0.3, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(F.cloakL, 0.55); ctx.beginPath(); ctx.ellipse(-9, -22, 11, 4.5, -0.25, 0, TAU); ctx.fill(); }
      if (V.sheen) { ctx.globalAlpha = 0.5; B(ctx, -18, -18, -10, -25, 2, -26, 1.6, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1; }
      ctx.setLineDash([1.6, 1.9]); line(ctx, cr([[-14, -21.5], [0, -26], [14, -21.5]], false, 6), LW * 0.32, rgba(F.lining, 0.85)); ctx.setLineDash([]);
      ctx.restore();
      I(ctx, cap, LW * 1.02, { closed: true, seed: 33, jit: V.shade === 'soft' ? 0.08 : 0.18 });
      if (V.hood === 'souwester') souwesterBrim(ctx, F, LW, yaw, rimC, t);
      else {
        I(ctx, rim, LW * 2.3 + 1.2, { col: F.lining, light: false, taper: 0.35, jit: 0.04 });
        I(ctx, rim.map(p => [p[0], p[1] + 1.9]), LW * 0.42, { light: false, taper: 1, col: rgba(V.ink, 0.75), tlen: 0.4 });
      }
      // ear holes, ears through them
      for (const e of ears) if (e.d > -0.5) {
        const [bx, by, rot, h] = earGeom(e);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
        const ho = oval(0, 2.4, 7.8 * (V.hood === 'round' ? 1.1 : 1), 2.7, 0, 18); fill(ctx, ho, mix(F.cloakD, '#000000', 0.25)); I(ctx, ho, LW * 0.6, { closed: true, jit: 0.1 });
        ctx.restore();
        earShape(ctx, bx, by - 0.5, rot, h * 0.84, e.side, earC(e.side), LW, earDroop);
      }
      if (F.flowers) flowers(ctx, LW, ears, earGeom);
    } else if (F.hat) hat(ctx, F, LW, yaw, t, ears, earGeom, C, earDroop, earC);
    ctx.restore();
    return E;
  }

  function souwesterBrim(ctx, F, LW, yaw, rimC, t) {
    // sou'wester: an upturned front brim wider than the head (we see its mustard underside), stitched
    const k = 1 - yaw * 0.15;
    const outer = cr([[-35 * k - yaw * 3, 6], [-28 * k + rimC * 0.3, -11], [rimC, -20.5], [28 * k + rimC * 0.6, -11], [35 * k - yaw * 3, 6]], false, 10);
    const inner = cr([[28.5 * k - yaw * 3, 4.5], [21 * k + rimC * 0.6, -8], [rimC, -13.4], [-21 * k + rimC * 0.3, -8], [-28.5 * k - yaw * 3, 4.5]], false, 10);
    const band = outer.concat(inner);
    fill(ctx, band, F.lining);
    ctx.save(); trace(ctx, band); ctx.clip();
    I(ctx, outer, 3.4, { col: F.cloak, light: false, taper: 0, jit: 0 });
    ctx.fillStyle = rgba(mix(F.lining, '#000000', 0.3), 0.35); ctx.beginPath(); ctx.ellipse(rimC, 0, 40, 9, 0, 0, TAU); ctx.fill();
    ctx.setLineDash([1.5, 1.8]); line(ctx, cr([[-31.5 * k, 4.5], [-24.5 * k + rimC * 0.3, -9.4], [rimC, -16.4], [24.5 * k + rimC * 0.6, -9.4], [31.5 * k, 4.5]], false, 8), LW * 0.32, rgba(mix(F.lining, '#000000', 0.5), 0.85)); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-14, -14, 6, 1.3, -0.45, 0, TAU); ctx.fill();
    ctx.restore();
    I(ctx, band, LW * 0.95, { closed: true, seed: 37, jit: 0.12 });
    // rain dripping off the brim tips
    for (const [dx, ph] of [[-34, 0], [33, 0.45]]) {
      const u = cyc(t, 1.9, ph), dy = 7 + (u > 0.55 ? (u - 0.55) * 60 : 0), sz = u > 0.55 ? 1 : 0.6 + u * 0.7;
      if (dy > 30) continue;
      const d = cr([[dx, dy - 2.2 * sz], [dx + 1.6 * sz, dy + 0.9], [dx, dy + 2.4 * sz], [dx - 1.6 * sz, dy + 0.9]], true, 5);
      fill(ctx, d, 'rgba(210,240,250,0.95)'); I(ctx, d, LW * 0.32, { closed: true, col: rgba(V.ink, 0.6), jit: 0 });
    }
  }

  function flowers(ctx, LW, ears, earGeom) {
    const e = ears[0]; const [bx, by] = earGeom(e);
    for (const [dx, dy, s] of [[-6, 2, 1], [1, 5, 0.75]]) {
      ctx.save(); ctx.translate(bx + dx, by + dy); ctx.scale(s, s);
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate(i / 5 * TAU); const p = cr([[0, 0], [-2.6, -3.6], [0, -5.6], [2.6, -3.6]], true, 4); fill(ctx, p, '#ffe1ea'); I(ctx, p, LW * 0.35, { closed: true, jit: 0 }); ctx.restore(); }
      fill(ctx, oval(0, 0, 1.5, 1.5, 0, 10), '#f2c46a'); ctx.restore();
    }
  }

  function hat(ctx, F, LW, yaw, t, ears, earGeom, C, earDroop, earC) {
    const holes = (yTop, wK) => {
      for (const e of ears) if (e.d > -0.5) {
        const [bx, by, rot, h] = earGeom(e);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
        const ho = oval(0, 2.0, 7.4 * wK, 2.4, 0, 18); fill(ctx, ho, 'rgba(60,40,30,0.55)');
        ctx.restore(); earShape(ctx, bx, by - 0.6, rot, h * 0.8, e.side, earC(e.side), LW, earDroop);
      }
    };
    if (F.hat === 'straw') {
      const crown = cr([[-15.5, -11], [-15, -19], [-10, -26.5], [0, -28.5], [10, -26.5], [15, -19], [15.5, -11]], false, 6).concat([[15.5, -10.5], [-15.5, -10.5]]);
      const brim = oval(1, -12, 34, 8, 0.03, 44);
      fill(ctx, brim, '#e9c67c');
      ctx.save(); trace(ctx, brim); ctx.clip(); for (let r = 20; r < 36; r += 3) { ctx.strokeStyle = 'rgba(160,110,40,0.35)'; ctx.lineWidth = LW * 0.25; ctx.beginPath(); ctx.ellipse(1, -12, r, r * 0.235, 0.03, 0, TAU); ctx.stroke(); } ctx.fillStyle = 'rgba(120,80,30,0.25)'; ctx.beginPath(); ctx.ellipse(6, -8, 30, 5, 0, 0, Math.PI); ctx.fill(); ctx.restore();
      I(ctx, brim, LW, { closed: true, seed: 41 });
      fill(ctx, crown, '#f0d28f');
      ctx.save(); trace(ctx, crown); ctx.clip(); for (let i = -20; i < 20; i += 3.2) line(ctx, [[i, -32], [i + 4, -10]], LW * 0.25, 'rgba(160,110,40,0.4)'); fill(ctx, [[-18, -15.5], [18, -15.5], [18, -11.5], [-18, -11.5]], '#c9503f'); ctx.restore();
      I(ctx, crown, LW, { closed: true, seed: 42 });
      holes(-25, 0.9);
      fill(ctx, oval(11, -15, 2.5, 1.5, 0.3, 12), '#ff8a6b'); line(ctx, [[12.6, -14], [14, -11.5]], LW * 0.3, V.ink);
      return;
    }
    // knit beanie (ears poke through), ribbed cuff, pompom
    const [k0, k1] = F.knitCol || ['#e4dccb', '#d65a4a'];
    const body = cr([[-25, -4], [-23.5, -18], [-12, -28], [2, -30.5], [16, -27], [24.5, -17], [25.5, -4]], false, 7).concat([[25.5, -2], [-25, -2]]);
    fill(ctx, body, k0);
    ctx.save(); trace(ctx, body); ctx.clip();
    for (let i = -26; i < 28; i += 4) line(ctx, cr([[i, -34], [i + 1, -18], [i, -2]], false, 5), LW * 0.3, 'rgba(110,100,90,0.3)');
    fill(ctx, [[-30, -21], [30, -21], [30, -16.5], [-30, -16.5]], k1);
    for (let i = -22; i < 24; i += 7) fill(ctx, oval(i, -18.8, 1.3, 1.3, 0, 8), k0);
    ctx.restore(); I(ctx, body, LW, { closed: true, seed: 51 });
    holes(-20, 1);
    const cuff = cr([[-27, -8.5], [0, -11.5], [27, -8.5], [27.5, -1.5], [0, -4.5], [-27.5, -1.5]], true, 5);
    fill(ctx, cuff, k1); ctx.save(); trace(ctx, cuff); ctx.clip(); for (let i = -29; i < 29; i += 2.6) line(ctx, [[i, -13], [i, 1]], LW * 0.26, 'rgba(40,20,20,0.3)'); ctx.restore(); I(ctx, cuff, LW, { closed: true });
    const pb = 1 + Math.sin(t * 3) * 0.04, pp = oval(4, -33, 6.4 * pb, 5.9 * pb, 0, 22);
    fill(ctx, pp, k0 === '#e4dccb' ? '#f6f0e4' : k0); I(ctx, pp, LW, { closed: true, jit: 0.45, seed: 9 });
  }

  /* ------------------------------------------------------------ lantern */
  function lanternAt(ctx, hx, hy, sw, t, LW, sc = 1) {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(sw); ctx.scale(sc, sc);
    const fl = 0.86 + Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3) * 0.05;
    const brass = V.lantern === 'storm' ? '#b98a3e' : '#c08a3c', brassD = '#7d5524';
    // hanging ring
    ctx.strokeStyle = V.ink; ctx.lineWidth = LW * 0.5; ctx.beginPath(); ctx.arc(0, 1.8, 2.1, Math.PI * 1.05, Math.PI * 1.95 + TAU, false); ctx.stroke();
    if (V.lantern === 'round') {
      const glass = oval(0, 12, 6.2, 6.6, 0, 26);
      glassFill(ctx, glass, 0, 12, 7, fl);
      line(ctx, [[0, 5.4], [0, 18.6]], LW * 0.3, rgba(brassD, 0.6));
      I(ctx, glass, LW * 0.7, { closed: true, jit: 0.05 });
      const cap = cr([[-4.6, 6.2], [0, 3.2], [4.6, 6.2]], false, 5).concat([[4.6, 6.6], [-4.6, 6.6]]); fill(ctx, cap, brass); I(ctx, cap, LW * 0.55, { closed: true, jit: 0 });
      const base = oval(0, 18.6, 3.8, 1.6, 0, 14); fill(ctx, base, brass); I(ctx, base, LW * 0.5, { closed: true, jit: 0 });
    } else if (V.lantern === 'storm') {
      const glass = cr([[-4.6, 6.6], [4.6, 6.6], [6.4, 12.4], [4.6, 18.2], [-4.6, 18.2], [-6.4, 12.4]], true, 5);
      glassFill(ctx, glass, 0, 12.4, 7, fl);
      for (const gx of [-3.6, 0, 3.6]) line(ctx, cr([[gx * 0.85, 6.6], [gx * 1.35, 12.4], [gx * 0.85, 18.2]], false, 4), LW * 0.32, brassD);
      line(ctx, [[-6.2, 12.4], [6.2, 12.4]], LW * 0.32, brassD);
      I(ctx, glass, LW * 0.65, { closed: true, jit: 0.05 });
      const cap = cr([[-5.8, 7], [-3.4, 3.6], [3.4, 3.6], [5.8, 7]], false, 4).concat([[5.8, 7.4], [-5.8, 7.4]]); fill(ctx, cap, brass); I(ctx, cap, LW * 0.55, { closed: true, jit: 0 });
      const base = [[-5.6, 17.8], [5.6, 17.8], [4.8, 20.6], [-4.8, 20.6]]; fill(ctx, base, brass); I(ctx, base, LW * 0.55, { closed: true, jit: 0 });
    } else {
      const glass = cr([[-4.4, 7], [4.4, 7], [5.2, 13], [4.4, 18.4], [-4.4, 18.4], [-5.2, 13]], true, 4);
      glassFill(ctx, glass, 0, 13, 6.5, fl);
      line(ctx, [[-1.9, 7], [-2.1, 18.4]], LW * 0.32, brassD); line(ctx, [[1.9, 7], [2.1, 18.4]], LW * 0.32, brassD);
      I(ctx, glass, LW * 0.65, { closed: true, jit: 0.05 });
      const cap = [[-5.8, 7.6], [5.8, 7.6], [3.1, 4.2], [-3.1, 4.2]]; fill(ctx, cap, brass); I(ctx, cap, LW * 0.55, { closed: true, taper: 0, jit: 0 });
      const base = [[-5.6, 17.9], [5.6, 17.9], [4.6, 20.6], [-4.6, 20.6]]; fill(ctx, base, brass); I(ctx, base, LW * 0.55, { closed: true, jit: 0 });
    }
    ctx.restore();
    const cy = V.lantern === 'round' ? 12 : 12.8;
    return { x: hx - Math.sin(sw) * cy * sc, y: hy + Math.cos(sw) * cy * sc, fl };
  }
  function glassFill(ctx, glass, cx, cy, r, fl) {
    fill(ctx, glass, '#ffd968');
    ctx.save(); trace(ctx, glass); ctx.clip();
    const g = ctx.createRadialGradient(cx, cy + 1, 0, cx, cy, r * 1.3);
    g.addColorStop(0, '#fffbe6'); g.addColorStop(0.35 * fl, '#ffe48a'); g.addColorStop(1, '#f0a83c');
    ctx.fillStyle = g; ctx.fillRect(cx - 10, cy - 10, 20, 20);
    // flame
    const f = cr([[cx, cy - 3.8 * fl], [cx + 1.6, cy + 0.4], [cx, cy + 2.2], [cx - 1.6, cy + 0.4]], true, 6);
    fill(ctx, f, '#ffffff');
    ctx.restore();
  }
  function glow(ctx, L, r, a, warm = 1) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, r);
    g.addColorStop(0, `rgba(255,222,140,${0.5 * a * L.fl})`); g.addColorStop(0.18, `rgba(255,196,100,${0.3 * a * L.fl})`); g.addColorStop(0.5, `rgba(255,160,70,${0.1 * a * L.fl * warm})`); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.x, L.y, r, 0, TAU); ctx.fill(); ctx.restore();
  }

  /* ------------------------------------------------------------ body pieces */
  function tailAndLantern(ctx, o, P, C, F, LW, yaw) {
    const t = o.t || 0, a = P.tailA;
    const bx = -12 + yaw * 2, by = -11, dir = -1;
    const tip = [bx + dir * (24 + Math.sin(a) * 4), by - 36 - Math.cos(a) * 2];
    const pts = cr([[bx, by], [bx + dir * 14, by - 1 + a * 6], [bx + dir * 25, by - 12], [bx + dir * 28 + Math.sin(a) * 3, by - 27], tip, [tip[0] - dir * 5, tip[1] + 1], [tip[0] - dir * 6, tip[1] + 5.5]], false, 6);
    const tw = V.hood === 'round' ? 8.2 : 7.2, wf = u => 1 - 0.4 * u;
    I(ctx, pts, tw + LW * 2, { light: false, taper: 0, wfn: wf, jit: 0.06 });
    ink(ctx, pts, tw, { col: C.fur, light: false, taper: 0, wfn: wf, jit: 0.04 });
    if (C.tail) ink(ctx, pts.slice(-20), tw, { col: C.tail, light: false, taper: 0, wfn: u => 0.72 - 0.3 * u, jit: 0.04 });
    if (C.tabby) for (const u of [0.34, 0.5, 0.64, 0.78]) { const i = Math.floor(u * (pts.length - 1)), a = pts[i], b = pts[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, r = tw * 0.5 * (1 - 0.4 * u); B(ctx, a[0] - Math.cos(ang) * r, a[1] - Math.sin(ang) * r, a[0], a[1] + 0.6, a[0] + Math.cos(ang) * r, a[1] + Math.sin(ang) * r, 2.2, C.tabby, { taper: 0.6 }); }
    const hk = pts[pts.length - 1];
    return { hx: hk[0], hy: hk[1] + 1, sw: P.swing };
  }

  function foot(ctx, x, y, C, LW) {
    const r = V.hood === 'round' ? 1.12 : 1;
    const p = cr([[x - 6.2 * r, y], [x - 5.4 * r, y - 4.8 * r], [x, y - 5.8 * r], [x + 5.6 * r, y - 4.6 * r], [x + 6.6 * r, y]], true, 5);
    fill(ctx, p, C.fur); I(ctx, p, LW * 0.9, { closed: true, seed: 61 });
    line(ctx, [[x - 1.2, y - 0.4], [x - 1.2, y - 2.4]], LW * 0.32, V.ink); line(ctx, [[x + 1.9, y - 0.4], [x + 1.9, y - 2.4]], LW * 0.32, V.ink);
  }

  function sleeve(ctx, sx, sy, px, py, F, C, LW, under, mid) {
    if (Math.hypot(px - sx, py - sy) > 9) {
      const mx = mid ? mid[0] : (sx + px) / 2 + (under ? -2 : 3), my = mid ? mid[1] : Math.max(sy, py) + 2;
      const pts = cr([[sx, sy], [mx, my], [px, py]], false, 6);
      line(ctx, pts, 8.6 + LW * 2, V.ink); line(ctx, pts, 8.6, under ? F.cloakD : F.cloak);
      if (!under) line(ctx, pts.slice(0, Math.floor(pts.length * 0.7)), 2.2, rgba(F.cloakL, 0.6));
      // cuff band
      const n = pts.length, a = pts[n - 3], b = pts[n - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.save(); ctx.translate(b[0] - Math.cos(ang) * 3.2, b[1] - Math.sin(ang) * 3.2); ctx.rotate(ang);
      fill(ctx, [[-1.6, -4.8], [1.6, -4.8], [1.6, 4.8], [-1.6, 4.8]], F.lining); I(ctx, [[-1.6, -4.8], [1.6, -4.8], [1.6, 4.8], [-1.6, 4.8]], LW * 0.45, { closed: true, jit: 0, taper: 0 });
      ctx.restore();
    }
    const pw = cr([[px - 4.6, py + 1], [px - 3, py - 3.4], [px + 1.5, py - 4], [px + 4.8, py - 1], [px + 4, py + 3.6], [px - 2, py + 4.2]], true, 5);
    fill(ctx, pw, C.fur); I(ctx, pw, LW * 0.72, { closed: true, seed: 71 });
    line(ctx, [[px + 0.2, py + 1.2], [px + 0.6, py + 3.6]], LW * 0.28, V.ink); line(ctx, [[px + 2.6, py + 0.6], [px + 3, py + 3]], LW * 0.28, V.ink);
  }

  function satchel(ctx, x, y, F, LW, t) {
    const bk = [[x - 4.5, y - 6.5], [x + 3, y - 8.5], [x + 4.4, y + 1], [x - 3.6, y + 2]];
    fill(ctx, bk, '#2c4064'); line(ctx, [[x - 3.3, y - 5.8], [x + 2.4, y - 7.4]], LW * 0.42, '#e9c46a'); I(ctx, bk, LW * 0.55, { closed: true });
    line(ctx, [[x + 1.2, y - 7.6], [x + 2.4, y - 1 + Math.sin(t * 2) * 0.6]], LW * 0.45, '#d65a4a');
    const bag = cr([[x - 8, y - 2], [x + 8, y - 3], [x + 9, y + 7], [x + 7, y + 11], [x - 7, y + 11], [x - 9, y + 7]], true, 4);
    fill(ctx, bag, '#8c5b3b');
    ctx.save(); trace(ctx, bag); ctx.clip(); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - 10, y + 7, 22, 6); ctx.restore();
    I(ctx, bag, LW * 0.8, { closed: true, seed: 81 });
    const flap = cr([[x - 8.4, y - 2.2], [x + 8.4, y - 3.2], [x + 7.4, y + 4], [x, y + 6.2], [x - 7.4, y + 4.6]], true, 4);
    fill(ctx, flap, '#6e4329'); I(ctx, flap, LW * 0.7, { closed: true });
    fill(ctx, [[x - 3, y + 1.4], [x + 1.4, y - 0.6], [x + 2.4, y + 1.4], [x + 1.4, y + 3.2]], 'rgba(233,196,106,0.85)');
    fill(ctx, oval(x, y + 5.6, 1.7, 1.5, 0, 10), '#e9b65a'); I(ctx, oval(x, y + 5.6, 1.7, 1.5, 0, 10), LW * 0.4, { closed: true, jit: 0 });
  }

  /** Bell cloak with folds; L = lantern position (body space) for the warm bounce light. */
  function cloak(ctx, P, F, LW, yaw, L) {
    const h = P.hem || 0;
    const hemPts = [[28 + h, -7.5], [20 + h, -10], [12.5 + h * 0.7, -6.5], [4 + h * 0.5, -9.8], [-4 + h * 0.4, -6.5], [-12 + h * 0.3, -9.6], [-20 + h * 0.6, -6.8], [-28 + h, -8.5]];
    const pts = cr([[-11, -62], [11, -62], [18.5, -50], [22.5, -32], [26.5 + h, -14]].concat(hemPts).concat([[-26.5 + h, -14], [-22.5, -32], [-18.5, -50]]), true, 6);
    fill(ctx, pts, F.cloak);
    ctx.save(); trace(ctx, pts); ctx.clip();
    if (V.shade === 'soft') {
      const g = ctx.createLinearGradient(-26, 0, 28, 0); g.addColorStop(0, rgba(F.cloakL, 0.55)); g.addColorStop(0.45, rgba(F.cloak, 0)); g.addColorStop(1, rgba(F.cloakD, 0.75));
      ctx.fillStyle = g; ctx.fillRect(-32, -66, 64, 62);
    } else {
      ctx.fillStyle = rgba(F.cloakD, 0.8); ctx.beginPath(); ctx.moveTo(7 + yaw * 4, -62); ctx.quadraticCurveTo(15, -36, 11 + h, -4); ctx.lineTo(40, -4); ctx.lineTo(40, -62); ctx.fill();
      ctx.fillStyle = rgba(F.cloakL, 0.45); ctx.beginPath(); ctx.ellipse(-12, -42, 5.5, 17, 0.18, 0, TAU); ctx.fill();
    }
    // folds: soft valleys toward the raised hem points + light ridges
    for (const [vx, top] of [[20 + h, -44], [4 + h * 0.5, -48], [-12 + h * 0.3, -46]]) {
      const g = ctx.createLinearGradient(0, top, 0, -8); g.addColorStop(0, rgba(F.cloakD, 0)); g.addColorStop(1, rgba(F.cloakD, V.shade === 'soft' ? 0.5 : 0.75));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(vx * 0.45, top); ctx.quadraticCurveTo(vx - 2.5, -24, vx - 3.6, -6); ctx.lineTo(vx + 3.6, -6); ctx.quadraticCurveTo(vx + 2.5, -24, vx * 0.45 + 1, top); ctx.fill();
      B(ctx, vx * 0.5, top + 8, vx - 0.6, -24, vx, -9, LW * 0.5, rgba(V.ink, V.shade === 'soft' ? 0.35 : 0.5), { taper: 1 });
    }
    for (const rx of [12.5 + h * 0.7, -4 + h * 0.4, -20 + h * 0.6]) B(ctx, rx * 0.5, -44, rx - 0.5, -26, rx, -9, 1.6, rgba(F.cloakL, 0.55), { taper: 1 });
    if (V.sheen) { ctx.globalAlpha = 0.55; for (const [sx, l] of [[-15, 16], [-8, 10], [9, 12]]) B(ctx, sx, -50, sx - 1.2, -50 + l * 0.5, sx - 0.6, -50 + l + 8, 1.3, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1; }
    // warm bounce from the lantern
    if (L) { ctx.globalCompositeOperation = 'source-atop'; const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, 34); g.addColorStop(0, 'rgba(255,200,110,0.55)'); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.fillRect(-40, -70, 80, 70); ctx.globalCompositeOperation = 'source-over'; }
    // lining flash at the hem
    fill(ctx, cr(hemPts.map(([x, y]) => [x * 1.05, y - 3.2]), false, 5).concat([[34, 0], [-34, 0]]), F.lining);
    // front opening seam + toggles
    const sx = 4 + yaw * 9;
    B(ctx, sx, -58, sx + 1.5, -34, sx + 0.5 + h * 0.5, -11, LW * 0.7, null, { taper: 0.6 });
    if (V.sheen) for (const ty of [-44, -30]) { const tg = oval(sx + 1.2, ty, 1.1, 2.6, 0.2, 12); fill(ctx, tg, '#e7d3a8'); I(ctx, tg, LW * 0.4, { closed: true, jit: 0 }); }
    ctx.restore();
    I(ctx, pts, LW * 1.02, { closed: true, seed: 91, jit: V.shade === 'soft' ? 0.08 : 0.18 });
    return pts;
  }

  function charm(ctx, x, y, LW, t, F, sc = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); x = 0; y = 0; LW /= sc;
    if (V.charm === 'fish') {
      const sw = Math.sin(t * 2.3) * 0.25;
      ctx.save(); ctx.translate(x, y); ctx.rotate(sw);
      line(ctx, [[0, 0], [0, 4.5]], LW * 0.35, V.ink);
      ctx.translate(0, 8.5); ctx.rotate(Math.PI / 2 - 0.15);
      const body = cr([[-4.4, 0], [-1, -2.6], [3.4, -1.6], [4.6, 0], [3.4, 1.6], [-1, 2.6]], true, 5), tail = [[-3.8, 0], [-7, -2.6], [-6.2, 0], [-7, 2.6]];
      fill(ctx, tail, '#d9a443'); I(ctx, tail, LW * 0.45, { closed: true, jit: 0 });
      fill(ctx, body, '#f0c35c'); ctx.save(); trace(ctx, body); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-4, -2.6, 8, 1.2); ctx.restore(); I(ctx, body, LW * 0.5, { closed: true, jit: 0 });
      fill(ctx, oval(2.4, -0.4, 0.6, 0.6, 0, 8), V.ink);
      ctx.restore();
    } else if (V.charm === 'bell') {
      const b = oval(x, y + 2.4, 2.8, 2.6, 0, 16); fill(ctx, b, '#f2c46a'); I(ctx, b, LW * 0.6, { closed: true, jit: 0 });
      line(ctx, [[x - 1.6, y + 3.4], [x + 1.6, y + 3.4]], LW * 0.4, V.ink); fill(ctx, oval(x - 1, y + 1.5, 0.7, 0.5, 0, 8), '#fff8e0');
    }
    ctx.restore();
  }

  function fishProp(ctx, x, y, ang, LW, t, sc = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    const body = cr([[-16, 0], [-6, -7.5], [8, -6.5], [16, 0], [8, 6.5], [-6, 7]], true, 6);
    const tail = cr([[-14, 0], [-23, -7.5], [-20.5, 0], [-23, 7.5]], true, 4);
    fill(ctx, tail, '#e86b45'); I(ctx, tail, LW * 0.8, { closed: true });
    fill(ctx, body, '#f59d54');
    ctx.save(); trace(ctx, body); ctx.clip(); fill(ctx, [[-20, 2], [20, 1], [20, 10], [-20, 10]], '#ffe4b4'); for (const sx of [-6, -1, 4]) brush(ctx, sx, -7, sx - 1.5, -2, sx + 0.5, 3, 1.6, '#cf5a33'); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(2, -4.2, 6, 1.4, -0.05, 0, TAU); ctx.fill(); ctx.restore();
    I(ctx, body, LW * 0.9, { closed: true });
    fill(ctx, oval(9.5, -1.5, 1.7, 1.7, 0, 10), V.ink); fill(ctx, oval(9.1, -2, 0.6, 0.6, 0, 8), '#fff');
    B(ctx, -2, -6.5, 2, -11, 6, -6, LW * 0.7);
    ctx.restore();
  }

  /* ------------------------------------------------------------ swim (dive) */
  function swim(ctx, o, C, F, LW) {
    const t = o.t || 0, k = t * 5.2;
    ctx.rotate(Math.sin(t * 1.3) * 0.06);
    const hK = V.hood === 'round' ? 1.12 : 1;
    // cape streaming behind
    const wv = i => Math.sin(k * 0.6 - i * 0.9) * (2 + i * 1.4);
    const capeTop = [[6, -12], [-10, -13 + wv(0) * 0.3], [-28, -12 + wv(1)], [-46, -10 + wv(2)], [-60, -9 + wv(3)]];
    const capeBot = [[-58, 0 + wv(3) * 1.1], [-44, 3 + wv(2)], [-28, 6 + wv(1)], [-10, 8], [6, 6]];
    const cape = cr(capeTop.concat(capeBot), true, 6);
    fill(ctx, cape, F.cloak);
    ctx.save(); trace(ctx, cape); ctx.clip();
    fill(ctx, cr(capeBot.map(([x, y]) => [x, y - 3.2]), false, 6).concat([[6, 14], [-62, 14]]), F.lining);
    for (let i = 1; i < 4; i++) B(ctx, -14 * i + 4, -10 + wv(i - 1) * 0.6, -14 * i - 2, -3 + wv(i), -14 * i - 4, 3 + wv(i), LW * 0.5, rgba(V.ink, 0.45), { taper: 1 });
    if (V.sheen) { ctx.globalAlpha = 0.5; B(ctx, -8, -10, -24, -11 + wv(1), -40, -8 + wv(2), 1.3, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1; }
    ctx.restore(); I(ctx, cape, LW, { closed: true, seed: 7 });
    // tail streaming under the cape
    const tp = cr([[-22, 6], [-32, 8 + Math.sin(k) * 3], [-42, 6 + Math.sin(k - 1) * 4], [-48, 2 + Math.sin(k - 2) * 5], [-47, -3 + Math.sin(k - 2.5) * 5]], false, 6);
    I(ctx, tp, 6.6 * hK + LW * 2, { light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.05 }); ink(ctx, tp, 6.6 * hK, { col: C.tail || C.fur, light: false, taper: 0, wfn: u => 1 - 0.45 * u, jit: 0.05 });
    // back legs kicking
    for (const [i, off] of [[0, 0], [1, Math.PI]]) {
      const a = Math.sin(k + off) * 0.6, lx = -14 + i * 4, ly = 9;
      const fx = lx - 10 * Math.cos(a), fy = ly + 6 + 6 * Math.sin(a);
      line(ctx, [[lx, ly], [fx, fy]], 6.8 + LW * 2, V.ink); line(ctx, [[lx, ly], [fx, fy]], 6.8, C.fur);
      const pw = oval(fx - 1, fy + 0.5, 4.4 * hK, 3.4 * hK, a * 0.5, 14); fill(ctx, pw, C.fur); I(ctx, pw, LW * 0.8, { closed: true });
    }
    // body (smock)
    const body = cr([[-20, -3], [-12, -12.5], [4, -13], [14, -8], [16, 6], [4, 13], [-12, 13], [-19, 7]], true, 6);
    fill(ctx, body, F.cloak);
    ctx.save(); trace(ctx, body); ctx.clip(); ctx.fillStyle = rgba(F.cloakD, 0.8); ctx.fillRect(-40, 4, 80, 20);
    fill(ctx, [[-4, -16], [0, -16], [0, 16], [-4, 16]], F.lining); ctx.restore(); I(ctx, body, LW, { closed: true, seed: 3 });
    satchel(ctx, -10, 9, F, LW, t);
    // front paws paddling
    for (const [i, off] of [[0, 0.8], [1, 0.8 + Math.PI]]) {
      const a = Math.sin(k + off), sx = 10 - i * 4, sy = 6;
      const px = sx + 10 + a * 6, py = sy + 8 - Math.cos(k + off) * 4;
      line(ctx, [[sx, sy], [px, py]], 6.6 + LW * 2, V.ink); line(ctx, [[sx, sy], [px, py]], 6.6, i ? F.cloakD : F.cloak);
      const pw = oval(px, py, 3.9 * hK, 3.5 * hK, 0, 14); fill(ctx, pw, C.fur); I(ctx, pw, LW * 0.8, { closed: true });
    }
    // brass helmet with cat-ear domes
    const hx = 27, hy = -7, R = 21 * hK;
    for (const sd of [-1, 1]) {
      const ex = hx + sd * 10 * hK - 1, ey = hy - R * 0.72;
      const e = cr([[ex - 6.5, ey + 4], [ex - 3, ey - 6], [ex + sd * 1.2, ey - 11], [ex + 3.2, ey - 6], [ex + 6.5, ey + 4]], false, 6);
      fill(ctx, e, sd < 0 ? '#b8863a' : '#cf9c48'); ctx.save(); trace(ctx, e); ctx.clip(); fill(ctx, cr([[ex - 2.6, ey + 2], [ex + sd * 0.6, ey - 6.5], [ex + 2.6, ey + 2]], false, 4), 'rgba(246,170,162,0.55)'); ctx.restore(); I(ctx, e, LW * 0.85, { closed: true });
    }
    const hel = oval(hx, hy, R, R * 0.97, 0, 44);
    fill(ctx, hel, V.hood === 'souwester' ? '#c79a4c' : '#d6a24d');
    ctx.save(); trace(ctx, hel); ctx.clip();
    ctx.fillStyle = 'rgba(120,70,20,0.38)'; ctx.beginPath(); ctx.ellipse(hx + 9, hy + 9, 19, 15, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,210,0.6)'; ctx.beginPath(); ctx.ellipse(hx - 9, hy - 10, 6, 2.8, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
    I(ctx, hel, LW * 1.02, { closed: true, seed: 5 });
    const collar = cr([[hx - 17, hy + 11], [hx - 4, hy + 19.5], [hx + 11, hy + 18.5], [hx + 9, hy + 24], [hx - 7, hy + 25], [hx - 19, hy + 16]], true, 4);
    fill(ctx, collar, '#9b6a2e'); I(ctx, collar, LW * 0.8, { closed: true });
    for (let i = 0; i < 4; i++) fill(ctx, oval(hx - 13 + i * 6.4, hy + 20 + Math.sin(i) * 0.6, 1.1, 1.1, 0, 8), '#f3d58a');
    // porthole with the face inside
    const px = hx + 4, py = hy + 1.5, pr = 13.5 * hK;
    fill(ctx, oval(px, py, pr + 2.6, pr + 2.6, 0, 30), '#8d5f28'); I(ctx, oval(px, py, pr + 2.6, pr + 2.6, 0, 30), LW * 0.8, { closed: true });
    fill(ctx, oval(px, py, pr, pr, 0, 30), '#c8e8e4');
    ctx.save(); trace(ctx, oval(px, py, pr, pr, 0, 30)); ctx.clip();
    const fk = 0.62 * hK; ctx.translate(px - 0.5, py - V.eyeY * fk * 0.6 + 0.5); ctx.scale(fk, fk);
    fill(ctx, oval(0, 4, 30, 26, 0, 30), C.fur);
    if (C.patch && C.tux) fill(ctx, [[-30, -30], [30, -30], [30, 0], [4, 2], [0, -8], [-4, 2], [-30, 0]], C.patch[0]);
    const E = Object.assign({}, EXPR[o.expr] || EXPR.drowsy), P = { blink: cyc(t, 3.9) < 0.035 ? 0.05 : 1, look: 0.4, marks: [] };
    face(ctx, E, P, C, LW / fk * 0.62, 0.2, t, 22, { noWhisk: true });
    ctx.restore();
    ctx.save(); trace(ctx, oval(px, py, pr, pr, 0, 30)); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(px - 4.5, py - 6, 5, 2, -0.6, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(120,200,210,0.15)'; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2); ctx.restore();
    I(ctx, oval(px, py, pr, pr, 0, 30), LW * 0.6, { closed: true });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; fill(ctx, oval(px + Math.cos(a) * (pr + 1.3), py + Math.sin(a) * (pr + 1.3), 0.95, 0.95, 0, 8), '#f3d58a'); }
    // the lantern, re-mounted on a bracket on top of the helmet
    const bx = hx - 1, by = hy - R - 1;
    line(ctx, [[bx - 4, by + 4], [bx - 4, by - 3], [bx + 2, by - 3]], LW * 0.7, V.ink);
    const Lp = lanternAt(ctx, bx + 2, by - 4.5, 0.05 + Math.sin(t * 1.7) * 0.08, t, LW, 0.82);
    if (V.charm === 'fish') charm(ctx, hx - 15, hy + 12, LW, t, F);
    // bubbles
    for (let i = 0; i < 4; i++) { const u = cyc(t, 2.2, i * 0.25), bbx = hx + 14 + Math.sin(u * 9 + i) * 2.5, bby = hy - 6 - u * 46; ctx.globalAlpha = 1 - u; I(ctx, oval(bbx, bby, 1.4 + i * 0.5, 1.4 + i * 0.5, 0, 14), LW * 0.45, { closed: true, col: '#e8f6f6', light: false }); ctx.globalAlpha = 1; }
    return Lp;
  }

  /* ------------------------------------------------------------ main */
  function draw(ctx, x, y, o = {}) {
    V = VARIANTS[o.v || '4A'];
    const size = o.size || 80, s = size / V.refH, fc = o.facing < 0 ? -1 : 1, t = o.t || 0;
    const C = Object.assign({}, COATS[o.coat || 0]); const F = V.outfits[o.outfit || 0];
    const LW = V.lwK * Math.max(V.minLW, 1.35 / s);
    const yaw = o.yaw ?? 0.2;
    const glowOn = o.glow !== false;
    const BX = (g, fn) => { g.save(); g.scale(V.bodySX, V.bodySY); fn(); g.restore(); };
    let lantern = null, P = null;
    const body = g => {
      g.save(); g.translate(x, y); g.scale(fc * s, s);
      if (o.pose === 'swim') { lantern = swim(g, o, C, F, LW); lantern._swim = true; g.restore(); return; }
      P = pose(o);
      if (o.pose === 'hold' && o.grip) { const lx = (o.grip.x - x) / (fc * s) / V.bodySX, ly = (o.grip.y - y) / s / V.bodySY; P.pawN = [lx, ly]; P.pawF = [lx - 6, ly + 4]; P.fx = [5, -5]; P.expr = o.expr || 'drowsy'; }
      // ground shadow
      g.fillStyle = 'rgba(20,16,30,0.22)'; g.beginPath(); g.ellipse(0, 0, 27 * V.bodySX - Math.abs(P.jump) * 0.6, 4.4, 0, 0, TAU); g.fill();
      g.translate(0, P.jump); g.rotate(P.lean); g.scale(1, P.sy); g.translate(0, P.bob);
      let tl, rod = null, Lb = null;
      BX(g, () => {
        tl = tailAndLantern(g, o, P, C, F, LW, yaw);
        Lb = { x: tl.hx - Math.sin(tl.sw) * 12, y: tl.hy + Math.cos(tl.sw) * 12 };
        if (P.rod) { const gx = P.pawN[0] + 1, gy = P.pawN[1] + 1; rod = rodPts(gx - Math.cos(P.rod.ang) * 9, gy - Math.sin(P.rod.ang) * 9, P.rod.ang, o.rodLen || 76, P.rod.bend); }
        if (P.pawF && !P.hug) sleeve(g, -6 + yaw * 6, -54, P.pawF[0], P.pawF[1], F, C, LW, true, P.midF);
        foot(g, -9 + P.fx[1] * 0.6 + yaw * 3, -P.lift[1], C, LW); foot(g, 8 + P.fx[0] * 0.6 + yaw * 4, -P.lift[0], C, LW);
        cloak(g, P, F, LW, yaw, o.noLantern ? null : Lb);
        lantern = o.noLantern ? null : lanternAt(g, tl.hx, tl.hy, tl.sw, t, LW);
        // satchel strap + satchel
        const sx = 12 + yaw * 4;
        B(g, -11 + yaw * 4, -58, 0, -46, sx - 2, -30, LW * 1.6, F.strap, { taper: 0 });
        satchel(g, sx, -27, F, LW, t);
        if (V.charm) charm(g, sx + 8.6, -29.5, LW, t, F, 1.35);
        // clasp (+ charm)
        const cx = 3 + yaw * 8, cy = -59;
        const cl = oval(cx, cy, 2.6, 2.3, 0, 14); fill(g, cl, F.trim); I(g, cl, LW * 0.5, { closed: true, jit: 0 }); fill(g, oval(cx - 0.8, cy - 0.7, 0.8, 0.6, 0, 8), 'rgba(255,255,255,0.7)');
        if (F.scarf) {
          const sc = cr([[-15, -61], [0, -56], [15, -61], [16, -54], [0, -49], [-16, -54]], true, 5);
          fill(g, sc, F.scarf); I(g, sc, LW, { closed: true });
          const tail = cr([[7 + yaw * 4, -54], [11 + yaw * 4, -42 + Math.sin(t * 2) * 1], [8 + yaw * 4 + Math.sin(t * 2.3) * 1.5, -33], [2 + yaw * 4, -34], [2 + yaw * 4, -52]], true, 5);
          fill(g, tail, F.scarf); I(g, tail, LW * 0.9, { closed: true });
          for (let i = 0; i < 3; i++) line(g, [[3 + yaw * 4 + i * 2.2, -34], [3 + yaw * 4 + i * 2.2 + 0.3, -30.5]], LW * 0.6, F.scarf);
          g.save(); g.setLineDash([1.4, 1.6]); line(g, cr([[-14, -57], [0, -52.5], [14, -57]], false, 5), LW * 0.3, 'rgba(255,255,255,0.6)'); g.restore();
        }
      });
      // head
      g.save(); g.translate(1 + yaw * 2, V.headY); g.scale(V.headK, V.headK); const E = head(g, o, P, C, F, LW / V.headK * (V.hood === 'round' ? 1.08 : 1), yaw); g.restore();
      BX(g, () => {
        if (rod) {
          line(g, rod.pts, LW * 1.9 + 1.4, V.ink); line(g, rod.pts, 1.6, '#c9a46a'); line(g, rod.pts.slice(0, 5), 2.8, '#6a4a2e');
          const tip = rod.tip; let end, ctrl;
          if (P.rod.taut) { end = [tip[0] + 70, tip[1] + 150]; ctrl = [tip[0] + 30, tip[1] + 55]; }
          else if (P.rod.fly !== undefined) {
            const f = P.rod.fly, CX = o.castX ?? 150; end = [lerp(tip[0], CX, f), lerp(tip[1] + 10, 2 + Math.sin(t * 3) * 1.2, f) - Math.sin(f * Math.PI) * 30]; ctrl = [lerp(tip[0], (tip[0] + CX) / 2, f), Math.min(tip[1], end[1]) - 20 * f + 18];
            if (P.rod.u < 0.42) { end = [tip[0] + 2, tip[1] + 14]; ctrl = [tip[0] + 1, tip[1] + 7]; }
          }
          if (o.lineEnd && P.rod.taut) { end = [(o.lineEnd.x - x) / (fc * s) / V.bodySX, (o.lineEnd.y - y) / s / V.bodySY]; ctrl = [(tip[0] + end[0]) / 2 + 6, (tip[1] + end[1]) / 2 - 8]; }
          if (end) {
            g.beginPath(); g.moveTo(tip[0], tip[1]); g.quadraticCurveTo(ctrl[0], ctrl[1], end[0], end[1]); g.strokeStyle = rgba('#fffaf0', 0.9); g.lineWidth = Math.max(0.9, 0.8 / s); g.stroke();
            if (!P.rod.taut) { const b = oval(end[0], end[1], 2.7, 3.3, 0, 12); fill(g, b, '#fff7ea'); g.save(); trace(g, b); g.clip(); g.fillStyle = '#e0483c'; g.fillRect(end[0] - 4, end[1] - 4, 8, 4); g.restore(); I(g, b, LW * 0.5, { closed: true }); }
          }
          if (P.rod.crank !== undefined) { const cx = P.pawN[0] - 3, cy = P.pawN[1] + 4; fill(g, oval(cx, cy, 3, 3, 0, 12), '#9aa3ad'); I(g, oval(cx, cy, 3, 3, 0, 12), LW * 0.5, { closed: true }); }
        }
        if (o.pose === 'celebrate' && P.fish) fishProp(g, P.fish.x, P.fish.y, P.fish.wig, LW, t, P.fish.sc || 1.6);
        if (P.hug) sleeve(g, -8 + yaw * 6, -52, P.pawF[0], P.pawF[1], F, C, LW, true, P.midF);
        sleeve(g, 10 + yaw * 3, -54, P.pawN[0], P.pawN[1], F, C, LW, false, P.midN);
      });
      g.save(); g.translate(1 + yaw * 2, V.headY); marks(g, 0, 0, E, P, LW, t, V.headK); g.restore();
      g.restore();
      if (lantern) lantern = { x: lantern.x * V.bodySX, y: lantern.y * V.bodySY, fl: lantern.fl };
    };
    const post = (g, b) => { const a = o.grain ?? V.grain; if (a > 0) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; g.fillStyle = K.grain(g); g.fillRect(0, 0, b.width, b.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } };
    const halo = o.halo ?? V.halo;
    if (o.lite) body(ctx); else K.layer(ctx, body, post, 1, 0, halo ? 'drop-shadow(0 0 ' + Math.max(1.2, 2 * s) + 'px rgba(255,236,204,' + halo + '))' : null);
    if (lantern && glowOn) {
      ctx.save(); ctx.translate(x, y); ctx.scale(fc * s, s);
      if (lantern._swim) ctx.rotate(Math.sin(t * 1.3) * 0.06);
      else { ctx.translate(0, P.jump); ctx.rotate(P.lean); ctx.scale(1, P.sy); ctx.translate(0, P.bob); }
      glow(ctx, lantern, lantern._swim ? 52 : 40, o.glowA ?? 1);
      if (!lantern._swim) { // warm pool of light on the ground under the lantern
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(lantern.x, -P.bob - P.jump); ctx.scale(1, 0.22);
        const gp = ctx.createRadialGradient(0, 0, 0, 0, 0, 34); gp.addColorStop(0, `rgba(255,200,110,${0.32 * lantern.fl * (o.glowA ?? 1)})`); gp.addColorStop(1, 'rgba(255,170,80,0)');
        ctx.fillStyle = gp; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill(); ctx.restore();
      }
      if (lantern._swim && o.beam !== false) { // forward beam
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(lantern.x, 0, lantern.x + 120, 0); g.addColorStop(0, 'rgba(255,228,150,0.28)'); g.addColorStop(1, 'rgba(255,228,150,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lantern.x + 3, lantern.y - 2); ctx.lineTo(lantern.x + 120, lantern.y - 34); ctx.lineTo(lantern.x + 120, lantern.y + 30); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      ctx.restore();
    }
  }

  /* ============================================================ bare body (what is under the 4B cloak) */
  // A small upright chibi cat: head ≈ 1 : body ≈ 1.2 (ear tip → chin : chin → ground), pear-shaped torso with a
  // pale chest/belly bib and a little chest ruff, short stubby legs, mitten paws with pink toe beans, long tail
  // that curls up at the tip (the 4B lantern hooks into that curl), teal collar with the brass fish tag.
  const BARE = { bare: true, cloak: '#236a7c', cloakD: '#154352', cloakL: '#4596a6', lining: '#e7b84a', trim: '#e7b84a', strap: '#3d2a1e' };
  const WEAR = {
    rain: { name: '黄色雨衣 + 雨帽', note: '暴雨天', coat: '#efb533', coatD: '#c68a1d', coatL: '#ffd86c', hat: 'souhat' },
    knit: { name: '毛线帽 + 围巾', note: '冰钓', hat: 'knit', scarf: '#e7b84a', knitCol: ['#eef0f2', '#2a6276'], mitt: '#2a6276' },
    vest: { name: '夏日背心 + 草帽', note: '河钓', vest: '#c9b27c', vestD: '#9a8352', hat: 'straw' },
  };
  const paleOf = C => C.white || (C.tabby ? '#fffaf1' : mix(C.fur, '#ffffff', 0.6));
  const BEAN = '#f29aa3';

  function tabbyHead(ctx, C, Y, fxOff, LW) {
    // white muzzle + chin, forehead "M", cheek stripes
    fill(ctx, cr([[fxOff - 15, 6], [fxOff - 8, 1.5], [fxOff, 3.5], [fxOff + 8, 1.5], [fxOff + 15, 6], [fxOff + 13, 16], [fxOff, 21], [fxOff - 13, 16]], true, 6), C.white);
    for (const dx of [-5.5, 0, 5.5]) B(ctx, fxOff + dx, -19, fxOff + dx * 1.1, -14, fxOff + dx * 0.8, -9.5, 2.6, C.tabby, { taper: 0.9 });
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) { const x0 = sd * 27 + fxOff * 0.3, y0 = 0 + k * 4.5; B(ctx, x0, y0, x0 - sd * 4, y0 + 0.4, x0 - sd * 8, y0 + 1.8, 2.2, C.tabby, { taper: 0.9 }); }
  }

  function goggles(ctx, Y, R, LW, t) {
    const ex = [sph(-0.43, Y, R)[0], sph(0.43, Y, R)[0]], ey = V.eyeY, cx = (ex[0] + ex[1]) / 2;
    I(ctx, cr([[-26, ey - 2], [cx, ey - 4.5], [26, ey - 2]], false, 6), 3.6, { col: '#2a6276', light: false, taper: 0, jit: 0 });
    const L = ex[0] - 8.6, Rr = ex[1] + 8.6;
    const m = cr([[L, ey - 6.5], [cx, ey - 9], [Rr, ey - 6.5], [Rr + 1.2, ey + 3.5], [cx + 3, ey + 6.2], [cx, ey + 3.4], [cx - 3, ey + 6.2], [L - 1.2, ey + 3.5]], true, 6);
    fill(ctx, m, 'rgba(160,220,232,0.38)');
    ctx.save(); trace(ctx, m); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(L + 5, ey - 4, 5, 1.6, -0.35, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + 5, ey - 4, 3, 1.1, -0.35, 0, TAU); ctx.fill(); ctx.restore();
    I(ctx, m, 3.2, { closed: true, col: '#e7b84a', light: false, jit: 0 });
    I(ctx, m.map(([x, y]) => [cx + (x - cx) * 1.1, ey + (y - ey) * 1.14]), LW * 0.6, { closed: true, jit: 0.05 });
    // snorkel on the far side, up past the ear
    const sn = cr([[Rr - 4, ey + 10], [Rr + 4, ey + 8], [Rr + 6, ey - 8], [Rr + 6, -30], [Rr + 3, -36]], false, 6);
    I(ctx, sn, 4.2 + LW * 1.6, { light: false, taper: 0, jit: 0 }); ink(ctx, sn, 4.2, { col: '#e7b84a', light: false, taper: 0, jit: 0 });
    for (const u of [0.55, 0.75]) { const p = sn[Math.floor(u * (sn.length - 1))]; line(ctx, [[p[0] - 2.4, p[1]], [p[0] + 2.4, p[1]]], 1.2, '#2a6276'); }
  }

  function torsoPts(yaw) {
    if (yaw > 0.6) return cr([[-7, -61], [9, -61], [14.5, -52], [17, -38], [18.5, -26], [15, -16.5], [5, -12], [-9, -12], [-15, -17], [-16, -30], [-14, -46]], true, 6); // profile: round tummy forward
    const k = 1 - yaw * 0.14;
    const raw = [[-12, -61], [12, -61], [17, -52], [19.5, -38], [19.5 + yaw * 3, -26], [16 + yaw * 2, -16.5], [7, -12], [-7, -12], [-15.5, -16.5], [-19, -26], [-19.5, -38], [-17, -52]];
    return cr(raw.map(([x, y]) => [x * k + yaw * (y < -40 ? 2 : 4), y]), true, 6);
  }

  function bodyMarks(ctx, C, yaw, back, LW) {
    const pale = paleOf(C), bx = yaw * 8;
    if (C.tux) { // black saddle over the shoulders / far side
      if (back) fill(ctx, cr([[-24, -64], [22, -64], [22, -40], [8, -30], [-6, -36], [-24, -28]], true, 6), C.patch[0]);
      else fill(ctx, cr([[-26, -64], [-2 + bx, -64], [-6 + bx, -52], [-12 + bx, -40], [-26, -32]], true, 6), C.patch[0]);
    } else if (C.patch) { // calico: orange shoulder, black hip
      if (back) { fill(ctx, cr([[2, -64], [24, -60], [24, -42], [8, -44]], true, 6), C.patch[0]); fill(ctx, cr([[-24, -30], [-6, -30], [-4, -16], [-24, -12]], true, 6), C.patch[1]); }
      else { fill(ctx, cr([[8 + bx, -64], [26, -62], [26, -44], [14 + bx, -46]], true, 6), C.patch[0]); fill(ctx, cr([[-26, -34], [-13, -32], [-12, -16], [-26, -12]], true, 6), C.patch[1]); }
    }
    if (C.tabby) {
      if (back) { for (let i = 0; i < 4; i++) { const y = -54 + i * 10; B(ctx, -18, y + 3, 0, y - 2, 18, y + 3, 3, C.tabby, { taper: 0.8 }); } B(ctx, 0, -60, 1, -40, 0, -18, 3, C.tabby, { taper: 0.6 }); }
      else for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const y = -50 + i * 11, x = sd * 21 + yaw * 3; B(ctx, x, y, x - sd * 5, y + 1.5, x - sd * 8, y + 4.5, 2.8, C.tabby, { taper: 0.9 }); }
    }
    if (!back && yaw > 0.6) { const bib = cr([[4, -60], [10, -59], [15, -44], [16.5, -28], [12, -15], [5, -14], [6, -30], [4, -46]], true, 6); fill(ctx, bib, pale); I(ctx, bib.slice(30, 60), LW * 0.4, { col: rgba(C.deep, 0.8), light: false, taper: 1, jit: 0.35 }); }
    else if (!back) { // pale chest + belly bib
      const k = 1 - yaw * 0.35;
      const bib = cr([[-7 * k + bx, -59], [7 * k + bx, -59], [11.5 * k + bx, -42], [11 * k + bx, -26], [5 * k + bx, -15], [-5 * k + bx, -15], [-11 * k + bx, -26], [-11.5 * k + bx, -42]], true, 6);
      fill(ctx, bib, pale);
      if (!C.tabby) { I(ctx, bib.slice(7, 33), LW * 0.4, { col: rgba(C.deep, 0.85), light: false, taper: 1, jit: 0.35 }); I(ctx, bib.slice(39, 64), LW * 0.4, { col: rgba(C.deep, 0.85), light: false, taper: 1, jit: 0.35 }); }
    }
    // cel shade on the shadow side + under the tummy
    ctx.fillStyle = rgba(C.deep, 0.42); ctx.beginPath(); ctx.ellipse(22 + yaw * 2, -32, 10, 30, 0.12, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(C.deep, 0.3); ctx.beginPath(); ctx.ellipse(2, -9, 22, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-12 + bx * 0.4, -46, 3.4, 9, 0.2, 0, TAU); ctx.fill();
  }

  function pawBeans(ctx, x, y, C, LW, r = 5.6, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const p = cr([[-r, 0.5], [-r * 0.8, -r * 0.8], [0, -r * 1.12], [r * 0.8, -r * 0.8], [r, 0.5], [r * 0.6, r * 0.95], [-r * 0.6, r * 0.95]], true, 6);
    fill(ctx, p, paleOf(C)); I(ctx, p, LW * 0.75, { closed: true, jit: 0.1 });
    fill(ctx, cr([[-r * 0.42, r * 0.35], [0, -r * 0.05], [r * 0.42, r * 0.35], [r * 0.25, r * 0.7], [-r * 0.25, r * 0.7]], true, 5), BEAN);
    for (const [bx, by] of [[-0.62, -0.32], [-0.22, -0.68], [0.22, -0.68], [0.62, -0.32]]) fill(ctx, oval(bx * r, by * r, r * 0.17, r * 0.2, 0, 10), BEAN);
    ctx.restore();
  }

  function furArm(ctx, sx, sy, px, py, C, LW, mid, col, beans) {
    const mx = mid ? mid[0] : (sx + px) / 2 + 2, my = mid ? mid[1] : (sy + py) / 2 + 1;
    const pts = cr([[sx, sy], [mx, my], [px, py]], false, 6);
    line(ctx, pts, 8.4 + LW * 2, V.ink); line(ctx, pts, 8.4, col || C.fur);
    if (C.tabby && !col) for (const u of [0.35, 0.6]) { const p = pts[Math.floor(u * (pts.length - 1))]; line(ctx, [[p[0] - 3.4, p[1] - 1], [p[0] + 3.4, p[1] + 1]], 2, C.tabby); }
    if (beans) { pawBeans(ctx, px, py, C, LW); return; }
    const pw = cr([[px - 4.6, py + 1], [px - 3, py - 3.4], [px + 1.5, py - 4], [px + 4.8, py - 1], [px + 4, py + 3.6], [px - 2, py + 4.2]], true, 5);
    fill(ctx, pw, beans === false && C.mitt ? C.mitt : paleOf(C)); I(ctx, pw, LW * 0.72, { closed: true, seed: 71 });
    line(ctx, [[px + 0.2, py + 1.2], [px + 0.6, py + 3.6]], LW * 0.28, V.ink); line(ctx, [[px + 2.6, py + 0.6], [px + 3, py + 3]], LW * 0.28, V.ink);
  }

  function leg(ctx, hx, hy, fx, fy, C, LW, far) {
    line(ctx, [[hx, hy], [fx, fy - 3]], 10 + LW * 2, V.ink); line(ctx, [[hx, hy], [fx, fy - 3]], 10, far ? mix(C.fur, C.deep, 0.35) : C.fur);
    foot(ctx, fx, fy, Object.assign({}, C, { fur: paleOf(C) }), LW);
  }

  function collar(ctx, yaw, LW, t, F) {
    const c = cr([[-11.5 + yaw * 3, -61.5], [0 + yaw * 4, -59], [11.5 + yaw * 4, -61.5], [12 + yaw * 4, -57.2], [0 + yaw * 4, -54.6], [-12 + yaw * 3, -57.2]], true, 5);
    fill(ctx, c, '#2a6276'); I(ctx, c, LW * 0.7, { closed: true, jit: 0.05 });
    const sv = V; V = VARIANTS['4B']; charm(ctx, 1 + yaw * 5, -55.8, LW, t, F, 1.05); V = sv;
  }

  function headBack(ctx, C, LW, t) {
    const hp = headPts(0);
    for (const sd of [-1, 1]) { const Ce = (C.tux && sd > 0) ? Object.assign({}, C, { fur: C.patch[0] }) : C; earShape(ctx, sd * 13.4, -19, sd * 0.3, 15, sd, Object.assign({}, Ce, { earIn: mix(Ce.fur, C.deep, 0.35) }), LW, 0, true); }
    fill(ctx, hp, C.fur);
    ctx.save(); trace(ctx, hp); ctx.clip();
    if (C.tux) fill(ctx, cr([[-4, -30], [34, -30], [34, 8], [10, 10], [2, -6]], true, 6), C.patch[0]);
    else if (C.patch) { fill(ctx, cr([[-34, -30], [-2, -30], [-6, -8], [-34, -2]], true, 6), C.patch[0]); fill(ctx, cr([[8, -30], [34, -30], [34, 0], [14, -4]], true, 6), C.patch[1]); }
    if (C.tabby) for (let i = 0; i < 4; i++) B(ctx, -16 + i * 10.6, -19, -15 + i * 10.6, -10, -14 + i * 10.6, -2, 2.8, C.tabby, { taper: 0.9 });
    ctx.fillStyle = rgba(C.deep, 0.45); ctx.beginPath(); ctx.ellipse(8, 24, 30, 13, -0.1, 0, TAU); ctx.fill();
    ctx.restore();
    I(ctx, hp, LW, { closed: true, seed: 5 });
    for (const sd of [-1, 1]) B(ctx, sd * 24, 6, sd * 30, 5, sd * 35, 6, LW * 0.38, rgba(V.ink, 0.9), { taper: 1 }); // whisker tips peeking out
  }

  /** Raincoat jacket / summer vest worn on the bare torso. */
  function jacket(ctx, W, yaw, LW, back) {
    const pts = cr([[-13, -62], [13, -62], [19, -52], [22, -36], [24 + yaw * 3, -20], [24 + yaw * 3, -13], [0, -10.5], [-24, -13], [-23, -20], [-21.5, -36], [-19, -52]], true, 6);
    fill(ctx, pts, W.coat);
    ctx.save(); trace(ctx, pts); ctx.clip();
    ctx.fillStyle = rgba(W.coatD, 0.75); ctx.beginPath(); ctx.moveTo(8 + yaw * 4, -62); ctx.quadraticCurveTo(16, -36, 13, -8); ctx.lineTo(40, -8); ctx.lineTo(40, -62); ctx.fill();
    ctx.globalAlpha = 0.6; for (const sx of [-14, -7]) B(ctx, sx, -52, sx - 1, -40, sx - 0.5, -24, 1.4, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1;
    if (!back) {
      const sx = 2 + yaw * 9; B(ctx, sx, -60, sx + 1.5, -36, sx + 1, -12, LW * 0.7);
      for (const ty of [-50, -38, -26]) { const tg = oval(sx + 3.4, ty, 1.2, 2.7, 0.2, 12); fill(ctx, tg, '#3b2a1f'); }
      for (const px of [-13, 13 + yaw * 4]) { const pk = [[px - 5, -27], [px + 5, -27], [px + 5, -19], [px - 5, -19]]; fill(ctx, pk, W.coatD); I(ctx, pk, LW * 0.45, { closed: true, jit: 0 }); }
    }
    ctx.restore(); I(ctx, pts, LW, { closed: true, seed: 93 });
    // collar flaps
    if (!back) for (const sd of [-1, 1]) { const f = cr([[sd * 1.5 + yaw * 4, -60], [sd * 12 + yaw * 3, -62], [sd * 9 + yaw * 4, -54]], true, 4); fill(ctx, f, W.coatL); I(ctx, f, LW * 0.55, { closed: true, jit: 0 }); }
  }
  function vest(ctx, W, yaw, LW) {
    for (const sd of [-1, 1]) {
      const x0 = sd < 0 ? -19 : 19 + yaw * 3, xi = sd * 6 + yaw * 7;
      const p = cr([[sd * 10 + yaw * 2, -61], [x0 * 1.02, -52], [x0 * 1.08, -34], [x0 * 1.05, -18], [xi + sd * 2, -15], [xi, -40], [sd * 6 + yaw * 4, -58]], true, 5);
      fill(ctx, p, sd > 0 ? W.vestD : W.vest); I(ctx, p, LW * 0.85, { closed: true, jit: 0.1 });
      const px = (x0 * 1.04 + xi) / 2; const pk = [[px - 4.6, -32], [px + 4.6, -32], [px + 4.6, -23], [px - 4.6, -23]];
      fill(ctx, pk, sd > 0 ? mix(W.vestD, '#000000', 0.12) : W.vestD); I(ctx, pk, LW * 0.45, { closed: true, jit: 0 }); line(ctx, [[px - 4.6, -29.5], [px + 4.6, -29.5]], LW * 0.4, V.ink);
    }
    // a lure pinned on the chest pocket
    fill(ctx, oval(-11, -44, 2.6, 1.5, 0.4, 12), '#ff8a6b'); I(ctx, oval(-11, -44, 2.6, 1.5, 0.4, 12), LW * 0.35, { closed: true, jit: 0 });
  }
  function souHat(ctx, LW, t, ears, earGeom, C, earDroop, earC) {
    // a real sou'wester hat: dome crown + brim that dips at the back, ears through slits
    const brim = cr([[-35, -9], [-26, -15.5], [0, -18], [26, -15.5], [35, -9], [30, -3.5], [0, -6.5], [-30, -3.5]], true, 8);
    fill(ctx, brim, '#d99e22'); ctx.save(); trace(ctx, brim); ctx.clip(); ctx.setLineDash([1.5, 1.8]); line(ctx, cr([[-31, -8], [0, -12.5], [31, -8]], false, 8), LW * 0.32, 'rgba(90,60,10,0.7)'); ctx.setLineDash([]); ctx.restore();
    I(ctx, brim, LW, { closed: true, seed: 44 });
    const crown = cr([[-19, -13], [-18, -24], [-8, -31], [8, -31], [18, -24], [19, -13]], false, 6).concat([[19, -12.5], [-19, -12.5]]);
    fill(ctx, crown, '#efb533'); ctx.save(); trace(ctx, crown); ctx.clip(); ctx.fillStyle = 'rgba(198,138,29,0.7)'; ctx.beginPath(); ctx.ellipse(16, -16, 12, 18, 0.3, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.6; B(ctx, -13, -16, -10, -26, -2, -29, 1.4, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1; for (let i = -16; i <= 16; i += 8) line(ctx, [[i, -31], [i * 1.1, -13]], LW * 0.3, 'rgba(120,80,10,0.35)'); ctx.restore();
    I(ctx, crown, LW, { closed: true, seed: 45 });
    for (const e of ears) if (e.d > -0.5) { const [bx, by, rot, h] = earGeom(e); ctx.save(); ctx.translate(bx, by); ctx.rotate(rot); fill(ctx, oval(0, 2, 6.8, 2.2, 0, 16), 'rgba(80,50,10,0.6)'); ctx.restore(); earShape(ctx, bx, by - 0.6, rot, h * 0.8, e.side, earC(e.side), LW, earDroop); }
    // chin strap
    B(ctx, -24, -5, -21, 10, -12, 17, LW * 0.6, '#7a5a20', { taper: 0 }); B(ctx, 24, -5, 21, 10, 12, 17, LW * 0.6, '#7a5a20', { taper: 0 });
  }

  function swimBare(ctx, o, C, F, LW, W) {
    const t = o.t || 0, k = t * 5.2, pale = paleOf(C);
    ctx.rotate(Math.sin(t * 1.3) * 0.05);
    // tail streaming
    const tp = cr([[-22, 0], [-32, 2 + Math.sin(k) * 3], [-42, 0 + Math.sin(k - 1) * 4], [-49, -5 + Math.sin(k - 2) * 5], [-47, -11 + Math.sin(k - 2.5) * 5], [-43, -12]], false, 6);
    I(ctx, tp, 7.2 + LW * 2, { light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.05 }); ink(ctx, tp, 7.2, { col: C.tail || C.fur, light: false, taper: 0, wfn: u => 1 - 0.45 * u, jit: 0.05 });
    // far legs + arm
    const legs = [];
    for (const [i, off] of [[1, Math.PI], [0, 0]]) {
      const a = Math.sin(k + off) * 0.6, lx = -15 + i * 3, ly = 7;
      legs.push([i, lx, ly, lx - 11 * Math.cos(a), ly + 5 + 6 * Math.sin(a), a]);
    }
    const legDraw = ([i, lx, ly, fx, fy, a]) => { line(ctx, [[lx, ly], [fx, fy]], 9 + LW * 2, V.ink); line(ctx, [[lx, ly], [fx, fy]], 9, i ? mix(C.fur, C.deep, 0.35) : C.fur); if (i) { const pw = oval(fx - 1, fy + 0.5, 4.6, 3.6, a * 0.5, 14); fill(ctx, pw, pale); I(ctx, pw, LW * 0.8, { closed: true }); } else pawBeans(ctx, fx - 2, fy + 1, C, LW, 5.2, Math.PI / 2 + a * 0.4); };
    legDraw(legs[0]);
    const armF = [Math.sin(k + 0.8 + Math.PI), Math.cos(k + 0.8 + Math.PI)];
    furArm(ctx, 8, 0, 20 + armF[0] * 6, 7 - armF[1] * 4, C, LW, null, W && W.coat ? W.coatD : mix(C.fur, C.deep, 0.35));
    // torso (horizontal bean) + markings
    const tor = cr([[-24, -1], [-16, -10.5], [0, -12], [13, -9], [17, 1], [10, 10], [-6, 11.5], [-20, 8]], true, 6);
    fill(ctx, tor, C.fur);
    ctx.save(); trace(ctx, tor); ctx.clip();
    if (C.tux) fill(ctx, cr([[-30, -14], [16, -14], [10, -4], [-8, -2], [-30, 0]], true, 5), C.patch[0]);
    else if (C.patch) { fill(ctx, cr([[2, -14], [20, -14], [18, -2], [6, -4]], true, 5), C.patch[0]); fill(ctx, cr([[-30, -14], [-14, -14], [-12, 2], [-30, 4]], true, 5), C.patch[1]); }
    if (C.tabby) for (let i = 0; i < 4; i++) B(ctx, -18 + i * 9, -13, -17 + i * 9, -6, -19 + i * 9, -1, 2.8, C.tabby, { taper: 0.8 });
    fill(ctx, cr([[-18, 6], [-4, 4.5], [12, 4], [14, 14], [-18, 14]], true, 5), pale);
    ctx.fillStyle = rgba(C.deep, 0.35); ctx.fillRect(-30, 7, 60, 8);
    ctx.restore(); I(ctx, tor, LW, { closed: true, seed: 3 });
    legDraw(legs[1]);
    return () => { // near arm drawn after the head
      const a = [Math.sin(k + 0.8), Math.cos(k + 0.8)];
      furArm(ctx, 10, 2, 23 + a[0] * 7, 9 - a[1] * 4, C, LW);
    };
  }

  function drawBare(ctx, x, y, o) {
    V = VARIANTS['4B'];
    const size = o.size || 80, s = size / V.refH, fc = o.facing < 0 ? -1 : 1, t = o.t || 0;
    const C = Object.assign({}, COATS[o.coat || 0]); const W = o.wear ? WEAR[o.wear] : null;
    const F = Object.assign({}, BARE, W ? { hat: W.hat === 'souhat' ? null : W.hat, souhat: W.hat === 'souhat', knitCol: W.knitCol } : {});
    if (W && W.mitt) C.mitt = W.mitt;
    const LW = V.lwK * Math.max(V.minLW, 1.35 / s);
    const view = o.view || '34', back = view === 'back';
    const yaw = view === 'front' || back ? 0 : view === 'side' ? 0.72 : (o.yaw ?? 0.26);
    let lamp = null, P = null;
    const body = g => {
      g.save(); g.translate(x, y); g.scale(fc * s, s);
      const sit = o.pose === 'sit', dy = sit ? 13 : 0;
      if (o.pose === 'swim') {
        const near = swimBare(g, o, C, F, LW, W);
        g.save(); g.translate(29, -11); g.scale(0.86, 0.86); head(g, Object.assign({}, o, { goggles: true }), { blink: 1, look: 0.3, marks: [], expr: o.expr || 'happy' }, C, F, LW / 0.86, 0.22); g.restore();
        near(); g.restore(); return;
      }
      P = pose(Object.assign({}, o, { pose: ['idle', 'wave', 'sit'].includes(o.pose) || !o.pose ? 'idle' : o.pose }));
      const wk = t * TAU * 1.5;
      let pawN = P.pawN, pawF = P.pawF, midN = P.midN, midF = P.midF, beans = false;
      const side = yaw > 0.6, shN = side ? [4, -53] : [12 + yaw * 3, -53], shF = side ? [-1, -54] : [-12 + yaw * 6, -53];
      if (!P.rod && o.pose !== 'celebrate') {
        const sw = o.pose === 'walk' ? Math.sin(wk) * (side ? 8 : 5) : 0;
        pawN = [16 + yaw * 4 + sw, -33]; pawF = [-17 + yaw * 5 - sw, -33]; midN = [18 + yaw * 4 + sw * 0.4, -44]; midF = [-19 + yaw * 5 - sw * 0.4, -44];
        if (side) { pawN = [6 + sw, -32]; pawF = [2 - sw, -33]; midN = [5 + sw * 0.3, -43]; midF = [0 - sw * 0.3, -44]; }
        if (o.pose === 'wave') { pawN = [27 + yaw * 2, -70 + Math.sin(t * 6) * 1.5]; midN = [27, -52]; beans = true; }
        if (sit) { pawN = [6 + yaw * 6, -17]; pawF = [-7 + yaw * 6, -17]; midN = [14 + yaw * 4, -30]; midF = [-15 + yaw * 5, -30]; }
      }
      g.fillStyle = 'rgba(20,16,30,0.22)'; g.beginPath(); g.ellipse(0, 0, 25, 4.4, 0, 0, TAU); g.fill();
      g.translate(0, P.jump); g.rotate(P.lean); g.scale(1, P.sy); g.translate(0, P.bob);
      const armCol = W && W.coat ? W.coat : null, armColD = W && W.coat ? W.coatD : mix(C.fur, C.deep, 0.3);
      let rod = null, tl = null;
      g.save(); g.scale(V.bodySX, V.bodySY);
      if (!back) {
        tl = tailAndLantern(g, o, P, C, F, LW, yaw);
        if (o.lantern) lamp = lanternAt(g, tl.hx, tl.hy, tl.sw, t, LW);
        if (P.rod) { const gx = pawN[0] + 1, gy = pawN[1] + 1; rod = rodPts(gx - Math.cos(P.rod.ang) * 9, gy - Math.sin(P.rod.ang) * 9, P.rod.ang, o.rodLen || 76, P.rod.bend); }
        furArm(g, shF[0], shF[1] + dy, pawF[0], pawF[1], C, LW, midF, armColD);
      }
      g.translate(0, dy);
      // legs
      const fN = side ? [3 + P.fx[0] * 0.9, -P.lift[0]] : [8 + P.fx[0] * 0.6 + yaw * 5, -P.lift[0]], fF = side ? [-3 + P.fx[1] * 0.9, -P.lift[1]] : [-9 + P.fx[1] * 0.6 + yaw * 2, -P.lift[1]];
      if (!sit) {
        leg(g, side ? -3 : -8 + yaw * 2, -16, fF[0], fF[1], C, LW, side);
        if (!side) leg(g, 8 + yaw * 4, -16, fN[0], fN[1], C, LW);
      }
      // torso
      const tp = torsoPts(yaw);
      fill(g, tp, C.fur); g.save(); trace(g, tp); g.clip(); bodyMarks(g, C, yaw, back, LW); g.restore();
      I(g, tp, LW, { closed: true, seed: 91 });
      if (!back) { // chest ruff tuft under the chin
        const bx = yaw * 8;
        for (const [a, b] of [[-5, -2], [-1, 2], [3, 6]]) B(g, bx + a, -56, bx + (a + b) / 2, -51.5, bx + b, -55, LW * 0.45, rgba(V.ink, 0.6), { taper: 1 });
      }
      if (!sit && side) leg(g, 4, -16, fN[0], fN[1], C, LW);
      if (sit) { // haunches on the ground, little feet poking forward
        for (const sd of [-1, 1]) { const th = oval(sd * 12.5 + yaw * 4, -9 - dy, 10.5, 9, sd * 0.25, 22); fill(g, th, C.fur); g.save(); trace(g, th); g.clip(); g.fillStyle = rgba(C.deep, 0.35); g.beginPath(); g.ellipse(sd * 12 + 6, -2 - dy, 10, 6, 0, 0, TAU); g.fill(); g.restore(); I(g, th, LW * 0.9, { closed: true }); }
        for (const sd of [-1, 1]) foot(g, sd * 7.5 + yaw * 6, 1 - dy, Object.assign({}, C, { fur: paleOf(C) }), LW);
      }
      if (W && W.coat) jacket(g, W, yaw, LW, back);
      if (W && W.vest) vest(g, W, yaw, LW);
      if (back) {
        for (const sd of [-1, 1]) furArm(g, sd * 13, -52, sd * 18, -33, C, LW, [sd * 20, -44], armCol);
        const tb = cr([[0, -17], [12, -13], [26, -17], [33, -31], [33.5, -45], [30, -53], [26.5, -50]], false, 6);
        I(g, tb, 7.4 + LW * 2, { light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.06 }); ink(g, tb, 7.4, { col: C.tail || C.fur, light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.04 }); fill(g, oval(1.5, -16.5, 4.6, 3.6, 0, 16), C.tail && !C.tux ? C.fur : (C.tail || C.fur));
        if (C.tabby) for (const i of [14, 22, 30, 38]) { const a = tb[i], b = tb[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2; B(g, a[0] - Math.cos(ang) * 3.4, a[1] - Math.sin(ang) * 3.4, a[0], a[1], a[0] + Math.cos(ang) * 3.4, a[1] + Math.sin(ang) * 3.4, 2.2, C.tabby, { taper: 0.6 }); }
      } else {
        if (!(W && W.coat)) collar(g, yaw, LW, t, F);
        if (o.satchel) { const sx = 12 + yaw * 4; B(g, -11 + yaw * 4, -58, 0, -46, sx - 2, -30, LW * 1.6, F.strap, { taper: 0 }); satchel(g, sx, -27, F, LW, t); charm(g, sx + 8.6, -29.5, LW, t, F, 1.35); }
        if (W && W.scarf) {
          const sc = cr([[-15, -61], [0, -56], [15, -61], [16, -54], [0, -49], [-16, -54]], true, 5);
          fill(g, sc, W.scarf); I(g, sc, LW, { closed: true });
          const tl2 = cr([[7 + yaw * 4, -54], [11 + yaw * 4, -42 + Math.sin(t * 2)], [8 + yaw * 4 + Math.sin(t * 2.3) * 1.5, -33], [2 + yaw * 4, -34], [2 + yaw * 4, -52]], true, 5);
          fill(g, tl2, W.scarf); I(g, tl2, LW * 0.9, { closed: true });
          g.save(); g.setLineDash([1.4, 1.6]); line(g, cr([[-14, -57], [0, -52.5], [14, -57]], false, 5), LW * 0.3, 'rgba(255,255,255,0.6)'); g.restore();
        }
      }
      g.restore();
      // head
      const hy = V.headY + dy;
      g.save(); g.translate(1 + yaw * 2, hy); g.scale(V.headK, V.headK);
      let E = null;
      if (back) { headBack(g, C, LW / V.headK, t); if (F.hat === 'knit' || F.hat === 'straw') hat(g, F, LW, 0, t, [], () => [0, 0, 0, 0], C, 0, () => C); }
      else {
        if (F.souhat) { const Fs = Object.assign({}, F); E = head(g, o, P, C, Fs, LW / V.headK, yaw); }
        else E = head(g, o, P, C, F, LW / V.headK, yaw);
      }
      g.restore();
      if (F.souhat && !back) { // hat on top of the bare head
        g.save(); g.translate(1 + yaw * 2, hy); g.scale(V.headK, V.headK);
        const R = 22, ears = [[-0.64, -1], [0.64, 1]].map(([th, side]) => { const [ex, d] = sph(th, yaw, R * 0.95); return { ex, d, side }; });
        const earGeom = e => [e.ex * 0.98, -19 + (1 - e.d) * 3, e.side * 0.3 + yaw * 0.1, 15 * (0.75 + 0.25 * e.d)];
        souHat(g, LW / V.headK, t, ears, earGeom, C, 0, side => C);
        g.restore();
      }
      g.save(); g.scale(V.bodySX, V.bodySY);
      if (!back) {
        if (rod) {
          line(g, rod.pts, LW * 1.9 + 1.4, V.ink); line(g, rod.pts, 1.6, '#c9a46a'); line(g, rod.pts.slice(0, 5), 2.8, '#6a4a2e');
          const tip = rod.tip; let end = null, ctrl;
          if (P.rod.fly !== undefined) { const f = P.rod.fly, CX = o.castX ?? 150; end = [lerp(tip[0], CX, f), lerp(tip[1] + 10, 2, f) - Math.sin(f * Math.PI) * 30]; ctrl = [lerp(tip[0], (tip[0] + CX) / 2, f), Math.min(tip[1], end[1]) - 20 * f + 18]; if (P.rod.u < 0.42) { end = [tip[0] + 2, tip[1] + 14]; ctrl = [tip[0] + 1, tip[1] + 7]; } }
          if (end) { g.beginPath(); g.moveTo(tip[0], tip[1]); g.quadraticCurveTo(ctrl[0], ctrl[1], end[0], end[1]); g.strokeStyle = 'rgba(255,250,240,0.9)'; g.lineWidth = Math.max(0.9, 0.8 / s); g.stroke(); const bb = oval(end[0], end[1], 2.7, 3.3, 0, 12); fill(g, bb, '#fff7ea'); g.save(); trace(g, bb); g.clip(); g.fillStyle = '#e0483c'; g.fillRect(end[0] - 4, end[1] - 4, 8, 4); g.restore(); I(g, bb, LW * 0.5, { closed: true }); }
        }
        furArm(g, shN[0], shN[1] + dy, pawN[0], pawN[1], C, LW, midN, armCol, beans);
      }
      g.restore();
      if (E) { g.save(); g.translate(1 + yaw * 2, hy); marks(g, 0, 0, E, P, LW, t, V.headK); g.restore(); }
      g.restore();
      if (lamp) lamp = { x: lamp.x * V.bodySX, y: lamp.y * V.bodySY, fl: lamp.fl };
    };
    const post = (g, b) => { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = V.grain; g.fillStyle = K.grain(g); g.fillRect(0, 0, b.width, b.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
    K.layer(ctx, body, post, 1, 0, 'drop-shadow(0 0 ' + Math.max(1.2, 2 * s) + 'px rgba(255,236,204,' + V.halo + '))');
    if (lamp && o.glow !== false) { ctx.save(); ctx.translate(x, y); ctx.scale(fc * s, s); ctx.translate(0, P.jump); ctx.rotate(P.lean); ctx.scale(1, P.sy); ctx.translate(0, P.bob); glow(ctx, lamp, 40, 1); ctx.restore(); }
  }

  return { draw, drawBare, VARIANTS, COATS, EXPR, WEAR };
})();
