'use strict';
// AquaWorld · 角色画风统一原型 — one chibi rig for the whole cast, in 团子's body space.
// Body units like js/render/cat.js: ground y = 0, torso -61…-12, head centre -80 (radius 22), ears to ≈ -114.
// Head : body ≈ 1 : 1.2 for adults; kids get a bigger head (hk) on a smaller body (size).
//   Rig.draw(ctx, x, y, spec, { pose, t, scale, facing, expr, dir, light, tint })
//     pose  'stand' | 'walk' | 'wave' | 'act' | 'wow' | 'heart' | 'photo' | 'point' | 'swim' (whale)
//     scale 1 ≈ 62 px from the ground to the ear tips (same as Cat.draw)
//   Rig.bust(ctx, cx, cy, size, spec, opts) — head-and-shoulders, clipped to a rounded square.
// A character spec = palette + proportions + hooks (back / legs / body / neck / head / front / hand / fx).
const Rig = (() => {
  const { TAU, clamp, lerp, cr, oval, trace, fill, line, mix, rgba, I, B } = CK;
  const U = 0.55;            // px per body unit at scale 1 (as Cat)
  const cyc = (t, p, off = 0) => ((t / p + off) % 1 + 1) % 1;

  /* ------------------------------------------------------------ head shapes (head-local, R = 22) */
  function catHeadPts(yaw, o = {}) {
    const ck = (o.cheek ?? 1) * CK.S.cheek, w = o.w || 1;
    const raw = [[0, -20], [13, -18.5], [21.5, -10], [23.5 + yaw * 2, 0], [23.5 + 4.5 * ck - yaw * 3, 4.5], [22.5, 6.8], [22.5 + 3.5 * ck - yaw * 2, 10.5], [17, 14.8], [7, 17.6], [0, 18], [-7, 17.6], [-17, 14.8], [-22.5 - 4 * ck, 10.5], [-22.5, 6.8], [-23.5 - 5 * ck, 4], [-23.5, 0], [-21.5, -10], [-13, -18.5]];
    return CK.round(cr(raw.map(([x, y]) => [x * w * (1 - yaw * 0.08) + (y > 0 && x > 0 ? yaw * 3 : 0), y]), true, 6));
  }
  function roundHeadPts(yaw, o = {}) {
    const w = o.w || 1, h = o.h || 1, jaw = o.jaw ?? 1;
    const raw = [[0, -21], [14, -18.5], [22, -9], [24, 3], [20 * jaw, 13], [9 * jaw, 18.5], [0, 19.5], [-9 * jaw, 18.5], [-20 * jaw, 13], [-24, 3], [-22, -9], [-14, -18.5]];
    return CK.round(cr(raw.map(([x, y]) => [x * w * (1 - yaw * 0.06) + (y > 0 ? yaw * 2.5 : yaw * 1), y * h]), true, 7));
  }

  /* ------------------------------------------------------------ torso (cat.js torsoPts, scaled) */
  function torsoPts(yaw, bw = 1, bh = 1, o = {}) {
    const k = 1 - yaw * 0.14, belly = o.belly ?? 0, sh = o.shoulder ?? 1;
    const raw = [[-12 * sh, -61], [12 * sh, -61], [17 * sh, -52], [19.5 + belly * 0.5, -38], [19.5 + yaw * 3 + belly, -26], [16 + yaw * 2 + belly * 0.6, -16.5], [7, -12], [-7, -12], [-15.5 - belly * 0.6, -16.5], [-19 - belly, -26], [-19.5 - belly * 0.5, -38], [-17 * sh, -52]];
    return CK.round(cr(raw.map(([x, y]) => [x * k * bw + yaw * (y < -40 ? 2 : 4), -12 + (y + 12) * bh]), true, 6), 0.6);
  }
  /** A garment outline around the torso: grow, plus a hem that flares below the torso (smock / coat / dress). */
  function garmentPts(A, o = {}) {
    const { yaw, bw, bh } = A, g = o.grow ?? 1.06, hem = o.hem ?? 0, fl = o.flare ?? 1;
    const top = A.torsoTop, bot = -12 + hem * 10;
    const k = 1 - yaw * 0.14;
    const raw = [[-12.5, top], [12.5, top], [17.6, top + 9 * bh], [20.2, -38 * bh + (1 - bh) * -12], [20.5 + yaw * 3 + hem * 4 * fl, -26 + (1 - bh) * 10], [19 + hem * 6 * fl + yaw * 2, bot - 2], [8, bot + 0.8], [-8, bot + 0.8], [-19 - hem * 6 * fl, bot - 2], [-20.5 - hem * 4 * fl, -26 + (1 - bh) * 10], [-20.2, -38 * bh + (1 - bh) * -12], [-17.6, top + 9 * bh]];
    return CK.round(cr(raw.map(([x, y]) => [x * k * bw * g + yaw * (y < -40 ? 2 : 4), y]), true, 6), 0.5);
  }

  /* ------------------------------------------------------------ pose solver (body space, facing right) */
  function solve(spec, o) {
    const t = o.t || 0, pose = o.pose || 'stand';
    const P = { pose, frame: 0, bob: 0, lean: spec.lean || 0, sy: 1, lift: [0, 0], fx: [0, 0], pawN: [17, -33], pawF: [-14, -34], midN: [19, -44], midF: [-17, -44],
      tailA: Math.sin(t * 1.3) * 0.08, yaw: 0.2, look: 0, tilt: 0, marks: [], jump: 0, hem: 0, flash: 0, walk: false, wq: 0 };
    if (pose === 'walk') {
      const w = t * TAU * 1.5, fr = Math.floor(cyc(w, TAU) * 8) % 8, wq = fr / 8 * TAU;
      P.walk = true; P.frame = fr; P.wq = wq; P.yaw = 0.42;
      P.fx = [Math.sin(wq) * 7, Math.sin(wq + Math.PI) * 7]; P.lift = [Math.max(0, Math.cos(wq)) * 4.5, Math.max(0, Math.cos(wq + Math.PI)) * 4.5];
      P.bob = -Math.abs(Math.cos(wq)) * 2.2; P.lean += 0.05; P.tailA = Math.sin(wq) * 0.14; P.hem = Math.sin(wq) * 1.6;
      const sw = Math.sin(wq) * 8;
      P.pawN = [9 + sw, -32]; P.pawF = [-3 - sw, -33]; P.midN = [7 + sw * 0.3, -43]; P.midF = [-3 - sw * 0.3, -44];
    } else if (pose === 'wave') {
      const s = Math.sin(t * 7);
      P.pawN = [27 + s * 3, -84 + Math.abs(s) * 2]; P.midN = [29, -60]; P.tilt = -0.05; P.sy = 1 + Math.sin(t * 2.2) * 0.012;
    } else if (pose === 'wow') {
      const u = cyc(t, 1.1), hop = Math.max(0, Math.sin(u * TAU)) * (u < 0.5 ? 1 : 0);
      P.jump = -hop * 6; P.pawN = [19, -70 - hop * 3]; P.pawF = [-14, -71 - hop * 3]; P.midN = [26, -52]; P.midF = [-22, -52]; P.sy = 1 + hop * 0.03;
    } else if (pose === 'heart') {
      const s = Math.sin(t * 2.4);
      P.lean += s * 0.05; P.pawN = [7, -45]; P.pawF = [1, -47]; P.midN = [18, -40]; P.midF = [-13, -41]; P.tilt = 0.08 + s * 0.03;
    } else if (pose === 'photo') {
      const u = cyc(t, 2.2); P.flash = u > 0.62 && u < 0.78 ? Math.sin((u - 0.62) / 0.16 * Math.PI) : 0;
      P.pawN = [21, -71]; P.pawF = [9, -70]; P.midN = [24, -50]; P.midF = [-10, -52]; P.camera = [17, -76];
    } else if (pose === 'point') {
      const s = Math.sin(t * 5) * 1.2;
      P.pawN = [36, -88 + s]; P.midN = [27, -62]; P.pawF = [-14, -34]; P.midF = [-17, -44]; P.look = 0.9; P.tilt = -0.06;
    } else if (pose === 'act') {
      P.sy = 1 + Math.sin(t * 2.2) * 0.012;
    } else { // stand / idle
      P.sy = 1 + Math.sin(t * 2.2) * 0.012; P.look = Math.sin(t * 0.37) > 0.7 ? 0.5 : 0;
    }
    return P;
  }

  /* ------------------------------------------------------------ draw */
  let comp = null, compG = null;
  function exprFor(spec, o) {
    const id = o.expr || { wow: 'wow', heart: 'love', photo: 'photo', point: 'point' }[o.pose] || spec.expr0 || 'drowsy';
    return { id, E: CK.EXPR[id] || CK.EXPR.drowsy };
  }
  function draw(ctx, x, y, spec, opts = {}) {
    const o = Object.assign({ pose: 'stand', t: 0, scale: 1, facing: 1, dir: 'A', light: 1 }, opts);
    CK.use(o.dir);
    const fc = o.facing < 0 ? -1 : 1, size = spec.size || 1, s = o.scale * U * size;
    const m = ctx.getTransform(), ks = Math.hypot(m.a, m.b) || 1, dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const k = ks * s, sCss = k / Math.max(1, dpr);
    CK.setLW(CK.S.lwK * Math.max(CK.S.minLW, 1.35 / sCss) / (o.bust ? 1 : 1));
    const X = spec.box || { w: 190, h: 200, ox: 95, oy: 165 };
    const pw = Math.min(2048, Math.ceil(X.w * k)), ph = Math.min(2048, Math.ceil(X.h * k));
    if (!comp) { comp = document.createElement('canvas'); compG = comp.getContext('2d'); }
    if (comp.width < pw || comp.height < ph) { comp.width = Math.max(comp.width, pw); comp.height = Math.max(comp.height, ph); }
    const g = compG;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, pw + 2, ph + 2);
    const ox = fc > 0 ? X.ox : X.w - X.ox;
    g.setTransform(k * fc, 0, 0, k, ox * k, X.oy * k);
    try { (spec.drawFn || drawBody)(g, spec, o); } catch (e) { if (!draw._w) { draw._w = 1; console.error('Rig.draw', spec.id, e); } window.__drawErr = (window.__drawErr || []).concat(spec.id + ': ' + e.message); }
    CK.grain(g, pw, ph);
    if (o.tint || o.light < 0.99) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = o.tint || `rgba(24,34,78,${((1 - o.light) * 0.5).toFixed(3)})`; g.fillRect(0, 0, pw, ph); g.globalCompositeOperation = 'source-over'; }
    ctx.drawImage(comp, 0, 0, pw, ph, x - ox * s, y - X.oy * s, pw / ks, ph / ks);
  }

  /** The rig: tail → far arm → back → legs → torso + clothes → head → front → near arm → marks. */
  function drawBody(g, spec, o) {
    const t = o.t || 0, P = solve(spec, o), { id: exprId, E } = exprFor(spec, o);
    const pal = spec.pal, bw = spec.bw || 1, bh = spec.bh || 1, hk = spec.hk || 1;
    const blink = !o.noBlink && cyc(t + (spec.seed || 0), 3.9, 0.3) < 0.035;
    const torsoTop = -12 - 49 * bh, headY = torsoTop - 19 * hk + (spec.neck || 0);
    const A = { g, t, P, E, exprId, spec, pal, bw, bh, hk, yaw: P.yaw, torsoTop, headY, blink, LW: CK.LW, S: CK.S, dir: o.dir, o };
    A.fur = CK.Fu(pal.fur); A.pale = CK.Fu(pal.pale || mix(pal.fur, '#ffffff', 0.6)); A.deep = pal.deep || mix(pal.fur, '#000000', 0.25);
    A.sleeve = spec.sleeve ? CK.P(spec.sleeve) : A.fur; A.sleeveFar = mix(A.sleeve, A.deep, 0.32);
    // shoulders
    const shN = spec.shN || [10 + P.yaw * 3, torsoTop + 7], shF = spec.shF || [-7 + P.yaw * 6, torsoTop + 7];
    if (o.pose === 'act' && spec.act) spec.act(A); // signature activity: may move the paws / add marks
    // ground shadow
    if (!spec.noShadow) { g.fillStyle = 'rgba(20,16,30,0.22)'; g.beginPath(); g.ellipse(0, 0, 27 * Math.max(0.8, bw) - Math.abs(P.jump) * 0.6, 4.4, 0, 0, TAU); g.fill(); }
    g.save();
    g.translate(0, P.jump); g.rotate(P.lean); g.scale(1, P.sy); g.translate(0, P.bob);
    if (spec.tail) spec.tail(g, A);
    if (spec.back) spec.back(g, A);
    if (P.pawF && !spec.noArms) arm(g, A, shF, P.pawF, P.midF, true);
    // legs / feet
    const fN = [8 + P.fx[0] * 0.6 + P.yaw * 4, -P.lift[0]], fF = [-9 + P.fx[1] * 0.6 + P.yaw * 3, -P.lift[1]];
    A.feet = [fF, fN];
    if (spec.legs) spec.legs(g, A); else for (const [i, f] of [[0, fF], [1, fN]]) {
      const hip = [f[0] * 0.7, -14], col = spec.legCol ? CK.P(spec.legCol) : (i ? A.fur : mix(A.fur, A.deep, 0.35));
      line(g, [hip, [f[0], f[1] - 3]], 10 * Math.max(0.85, bw * 0.9) + CK.LW * 2, CK.S.ink); line(g, [hip, [f[0], f[1] - 3]], 10 * Math.max(0.85, bw * 0.9), col);
      if (spec.shoe) CK.shoe(g, f[0], f[1], CK.P(spec.shoe), { w: 0.95 }); else CK.foot(g, f[0], f[1], A.pale);
    }
    // torso (fur), then clothes
    const tp = torsoPts(P.yaw, bw, bh, spec.torso || {});
    A.torso = tp;
    if (!spec.noTorso) {
      fill(g, tp, A.fur);
      g.save(); trace(g, tp); g.clip();
      if (spec.belly !== false) { const bk = 1 - P.yaw * 0.35, bx = P.yaw * 8; fill(g, cr([[-7 * bk * bw + bx, torsoTop + 2], [7 * bk * bw + bx, torsoTop + 2], [11.5 * bk * bw + bx, -42 * bh], [11 * bk * bw + bx, -26], [5 * bk + bx, -15], [-5 * bk + bx, -15], [-11 * bk * bw + bx, -26], [-11.5 * bk * bw + bx, -42 * bh]], true, 6), spec.bellyCol ? CK.Fu(spec.bellyCol) : A.pale); }
      g.restore();
      CK.cel(g, tp, A.deep, [0, (torsoTop - 12) / 2, 20 * bw, (-12 - torsoTop) / 2]);
      I(g, tp, CK.LW, { closed: true, seed: 91 });
    }
    if (spec.body) spec.body(g, A);
    // head
    g.save(); g.translate(1 + P.yaw * 2 + (spec.headX || 0), headY); if (P.tilt) g.rotate(P.tilt); g.scale(hk, hk);
    A.headSpace = true;
    (spec.head || catHead)(g, A);
    g.restore();
    if (spec.front) spec.front(g, A);
    // near arm (+ held prop)
    if (!spec.noArms) arm(g, A, shN, P.pawN, P.midN, false);
    if (P.camera) CK.camera(g, P.camera[0], P.camera[1], 0.95, CK.P(spec.camCol || '#3b4a5a'), P.flash);
    if (spec.fx) spec.fx(g, A);
    // expression marks
    if (!o.noMarks) { g.save(); g.translate(1 + P.yaw * 2, headY); g.scale(hk, hk); CK.marks(g, E, P.marks, t, 1); g.restore(); }
    g.restore();
  }

  function arm(g, A, sh, paw, mid, far) {
    const spec = A.spec;
    const mx = mid ? mid[0] : (sh[0] + paw[0]) / 2 + (far ? -2 : 3), my = mid ? mid[1] : Math.max(sh[1], paw[1]) + 2;
    const col = far ? A.sleeveFar : A.sleeve, hand = (far ? spec.handF : spec.hand) || spec.hand || 'mitten';
    const pts = cr([[sh[0], sh[1]], [mx, my], [paw[0], paw[1]]], false, 6);
    if (hand === 'wing' || hand === 'flipper' || hand === 'fin') {
      // one tapered shape from the shoulder to the tip (birds, seals, sharks)
      const w = hand === 'wing' ? 9.5 : 8.5, tipCol = spec.wingTip ? CK.Fu(spec.wingTip) : col;
      const n = pts.length, L = [], R = [];
      for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, u = i / (n - 1), ww = w * (hand === 'wing' ? (1 - u * 0.55) : (1 - u * 0.3)) * 0.5 + (hand === 'flipper' && u > 0.8 ? 1.4 : 0); L.push([pts[i][0] + Math.cos(ang) * ww, pts[i][1] + Math.sin(ang) * ww]); R.push([pts[i][0] - Math.cos(ang) * ww, pts[i][1] - Math.sin(ang) * ww]); }
      const tip = pts[n - 1], a2 = pts[n - 2], ang2 = Math.atan2(tip[1] - a2[1], tip[0] - a2[0]);
      const ext = [tip[0] + Math.cos(ang2) * (hand === 'wing' ? 6 : 4), tip[1] + Math.sin(ang2) * (hand === 'wing' ? 6 : 4)];
      const sh2 = cr(L.concat([ext]).concat(R.reverse()), true, 2);
      fill(g, sh2, far ? mix(col, '#000000', 0.12) : col);
      if (hand === 'wing') { g.save(); trace(g, sh2); g.clip(); for (let i = 0; i < 3; i++) { const p = pts[Math.floor(n * (0.45 + i * 0.17))]; B(g, p[0] - 3, p[1] + 2, p[0], p[1] + 5, p[0] + 4, p[1] + 7, CK.LW * 0.45, rgba(CK.S.ink, 0.5)); } g.fillStyle = rgba(tipCol, 0.9); g.beginPath(); g.ellipse(ext[0], ext[1], 6, 4, ang2, 0, TAU); g.fill(); g.restore(); }
      I(g, sh2, CK.LW * 0.85, { closed: true, jit: 0.1 });
      return;
    }
    if (Math.hypot(paw[0] - sh[0], paw[1] - sh[1]) > 5) CK.limb(g, pts, spec.armW || 8.2, col, { cuff: spec.cuff ? CK.P(spec.cuff) : null, light: !far && !!spec.sleeve });
    const pawCol = spec.pawCol ? CK.Fu(spec.pawCol) : A.pale;
    if (hand === 'hook' && !far) {
      const cuffP = [paw[0] - 1, paw[1] + 1];
      const cf = oval(cuffP[0], cuffP[1], 4.4, 3.6, 0.3, 14); fill(g, cf, '#6b4a33'); I(g, cf, CK.LW * 0.7, { closed: true });
      const hk = cr([[paw[0] + 1, paw[1] - 1], [paw[0] + 4, paw[1] - 7], [paw[0] + 9.5, paw[1] - 8.5], [paw[0] + 12, paw[1] - 4], [paw[0] + 9.6, paw[1] - 0.8]], false, 6);
      line(g, hk, 3.4 + CK.LW * 2, CK.S.ink); line(g, hk, 3.4, '#b9c3cc'); line(g, hk.slice(0, 18), 1.1, '#eef3f7');
      return;
    }
    if (hand === 'tentacle') return;
    CK.mitten(g, paw[0], paw[1], pawCol, spec.pawK || 1);
    if (!far && spec.hold) spec.hold(g, A, paw);
  }

  /* ------------------------------------------------------------ head helpers (head-local) */
  /** Cat head: ears (type), head fill, markings hook, chin shade, outline, face, headwear hook. */
  function catHead(g, A) {
    const spec = A.spec, E = A.E, pal = A.pal, Y = A.yaw, R = 22, H = spec.headOpt || {};
    const droop = E.ear || 0, ears = [[-0.64, -1], [0.64, 1]].map(([th, side]) => { const [ex, d] = CK.sph(th, Y, R * 0.95); return { ex, d, side }; });
    const C = { fur: CK.Fu(H.earFur || pal.fur), earIn: pal.earIn || '#f3a69c' };
    const et = H.ears || 'normal';
    if (spec.hatBack) spec.hatBack(g, A);
    for (const e of ears) {
      const h = (et === 'tall' ? 19 : et === 'big' ? 19.5 : et === 'fold' ? 9 : et === 'round' ? 13.5 : 15) * (0.75 + 0.25 * e.d);
      const bx = e.ex * (et === 'big' ? 1.06 : 0.98), by = -19 + (1 - e.d) * 3 + (et === 'fold' ? 2 : 0);
      const rot = e.side * (0.3 + droop * 0.6 + (et === 'big' ? 0.12 : 0) + (et === 'fold' ? 0.5 : 0)) + Y * 0.1;
      CK.earShape(g, bx, by, rot, h, e.side, C, et === 'fold' ? 1.6 : droop, true, { w: et === 'big' ? 8.4 : et === 'round' ? 7.8 : 7.2, notch: et === 'notch' && e.side > 0, tip: et === 'round' ? 2.2 : 1, tipCol: H.earTip, tuft: H.tuft });
    }
    const hp = catHeadPts(Y, H);
    A.headPts = hp;
    fill(g, hp, A.fur);
    g.save(); trace(g, hp); g.clip();
    if (spec.marks) spec.marks(g, A);
    g.fillStyle = rgba(A.deep, 0.5 * CK.S.shade + 0.1); g.beginPath(); g.ellipse(7, 25, 30, 12, -0.12, 0, TAU); g.fill();
    g.restore();
    I(g, hp, CK.LW, { closed: true, seed: 5, jit: 0.18 });
    A.faceInfo = CK.face(g, E, Object.assign({ fur: A.fur }, pal, spec.eyeC || {}, { lid: spec.lidCol ? CK.Fu(spec.lidCol) : A.fur }), Y, A.P.look, A.blink, R, Object.assign({ whisk: true }, spec.faceOpt || {}));
    if (spec.headwear) spec.headwear(g, A);
  }
  /** Round head (bear / otter / seal / turtle / hamster …): optional round ears + muzzle patch. */
  function roundHead(g, A, o = {}) {
    const spec = A.spec, E = A.E, pal = A.pal, Y = A.yaw, R = 22;
    if (spec.hatBack) spec.hatBack(g, A);
    if (o.ears) for (const side of [-1, 1]) {
      const [ex, d] = CK.sph(side * (o.ears.th || 0.72), Y, R); if (d < -0.3) continue;
      const er = o.ears.r || 7, ey = o.ears.y ?? -16, droop = (A.E.ear || 0) * 2;
      const p = oval(ex * (o.ears.k || 1), ey + droop, er * (0.7 + 0.3 * d), er, side * 0.2, 18);
      fill(g, p, A.fur); fill(g, oval(ex * (o.ears.k || 1) + side * 0.4, ey + droop + 0.8, er * 0.52 * (0.7 + 0.3 * d), er * 0.55, side * 0.2, 14), pal.earIn || A.deep); I(g, p, CK.LW, { closed: true });
    }
    const hp = roundHeadPts(Y, o);
    A.headPts = hp;
    fill(g, hp, A.fur);
    g.save(); trace(g, hp); g.clip();
    if (o.muzzle) { const mz = o.muzzle; fill(g, oval(Math.sin(Y) * 7 + (mz.x || 0), mz.y ?? 9, mz.rx || 11, mz.ry || 8, 0, 24), CK.Fu(mz.col || A.pale)); }
    if (spec.marks) spec.marks(g, A);
    g.fillStyle = rgba(A.deep, 0.5 * CK.S.shade + 0.1); g.beginPath(); g.ellipse(7, 27, 30, 12, -0.12, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(-10, -12, 7, 4, -0.4, 0, TAU); g.fill();
    g.restore();
    I(g, hp, CK.LW, { closed: true, seed: 6, jit: 0.18 });
    A.faceInfo = CK.face(g, E, Object.assign({ fur: A.fur }, pal, spec.eyeC || {}, { lid: spec.lidCol ? CK.Fu(spec.lidCol) : A.fur }), Y, A.P.look, A.blink, R, Object.assign({ whisk: false, nose: 'bear' }, spec.faceOpt || {}));
    if (spec.headwear) spec.headwear(g, A);
  }

  /* ------------------------------------------------------------ clothes helpers */
  /** Top garment around the torso. o: col, hem (0..1.6 flare below), flare, grow, open (coat opening col), buttons, stripes, collar. Returns pts. */
  function top(g, A, o) {
    const pts = garmentPts(A, o), col = CK.P(o.col), dk = mix(col, '#1a1424', 0.28);
    fill(g, pts, col);
    g.save(); trace(g, pts); g.clip();
    if (o.stripes) for (let y = A.torsoTop + 4; y < 0; y += o.stripes.gap || 6) { g.fillStyle = CK.P(o.stripes.col); g.fillRect(-40, y, 80, o.stripes.w || 2.6); }
    if (o.pattern) o.pattern(g, pts);
    if (o.open) { const sx = 3 + A.yaw * 9; fill(g, cr([[sx - 5, A.torsoTop - 2], [sx + 5, A.torsoTop - 2], [sx + (o.openW || 4), 0], [sx - (o.openW || 4), 0]], true, 4), CK.P(o.open)); }
    CK.cel(g, pts, dk, [0, (A.torsoTop - 12) / 2, 21 * A.bw, (-12 - A.torsoTop) / 2], { a: 0.5 });
    if (o.folds !== false && o.hem) for (const vx of [12, -2, -14]) B(g, vx * 0.5 * A.bw, -40, vx * A.bw - 0.5, -24, vx * A.bw * 1.1, -4 + (o.hem || 0) * 9, CK.LW * 0.42, rgba(CK.S.ink, 0.42), { taper: 1 });
    g.restore();
    if (o.open) { const sx = 3 + A.yaw * 9; B(g, sx - 5, A.torsoTop, sx - 4, -30, sx - (o.openW || 4), -12 + (o.hem || 0) * 9, CK.LW * 0.6, null, { taper: 0.5 }); B(g, sx + 5, A.torsoTop, sx + 4.5, -30, sx + (o.openW || 4), -12 + (o.hem || 0) * 9, CK.LW * 0.6, null, { taper: 0.5 }); }
    if (o.buttons) for (const by of o.buttons) { const sx = 3 + A.yaw * 9 + (o.btnX || 0); const b = oval(sx, by, 1.7, 1.7, 0, 10); fill(g, b, CK.P(o.btnCol || '#e7b84a')); I(g, b, CK.LW * 0.4, { closed: true, jit: 0 }); }
    I(g, pts, CK.LW, { closed: true, seed: 93 });
    return pts;
  }
  /** Neckerchief / scarf knot at the collar. */
  function kerchief(g, A, col, o = {}) {
    const c = CK.P(col), y = A.torsoTop + 1, x = 2 + A.yaw * 8;
    const band = cr([[-13, y - 1], [x, y + 3], [13, y - 1], [13.5, y + 3.5], [x, y + 7], [-13.5, y + 3.5]], true, 5); CK.shape(g, band, c, 0.9);
    if (o.long) { const tl = cr([[x + 4, y + 4], [x + 9, y + 18], [x + 7, y + o.long], [x + 2, y + o.long - 1], [x + 1, y + 6]], true, 5); CK.shape(g, tl, c, 0.85); for (let i = 0; i < 3; i++) line(g, [[x + 2.6 + i * 1.8, y + o.long - 0.5], [x + 2.8 + i * 1.8, y + o.long + 3]], CK.LW * 0.55, c); }
    else { const tri = cr([[x - 5, y + 4], [x + 5, y + 4], [x, y + 13]], true, 4); CK.shape(g, tri, c, 0.85); const kn = oval(x, y + 4.6, 2.6, 2.2, 0, 12); CK.shape(g, kn, mix(c, '#000000', 0.15), 0.6); }
    if (o.dots) { g.save(); trace(g, band); g.clip(); for (let i = -12; i < 14; i += 4) fill(g, oval(i, y + 2.4, 0.8, 0.8, 0, 8), 'rgba(255,255,255,0.75)'); g.restore(); }
  }
  /** Glasses on the face (uses A.faceInfo.eyes). */
  function glasses(g, A, o = {}) {
    const eyes = A.faceInfo.eyes, col = o.col || '#c8962e', r = o.r || 7.6;
    for (const e of eyes) { if (e.d < 0.2) continue; const p = oval(e.x, e.y + 0.6, r * (0.6 + 0.4 * e.d), r * 0.92, 0, 24); g.fillStyle = 'rgba(220,240,255,0.18)'; trace(g, p); g.fill(); line(g, p.concat([p[0]]), CK.LW * 2.2, CK.S.ink); line(g, p.concat([p[0]]), CK.LW * 1.0, col); }
    const a = eyes[0], b = eyes[1];
    line(g, [[a.x + r * 0.8, a.y - 1], [(a.x + b.x) / 2, a.y - 2.4], [b.x - r * 0.8, b.y - 1]], CK.LW * 1.6, CK.S.ink); line(g, [[a.x + r * 0.8, a.y - 1], [(a.x + b.x) / 2, a.y - 2.4], [b.x - r * 0.8, b.y - 1]], CK.LW * 0.7, col);
    if (o.chain) { const c = cr([[b.x + r, b.y + 1], [b.x + r + 3, b.y + 14], [b.x + r - 2, b.y + 24]], false, 6); g.setLineDash([1.4, 1.4]); line(g, c, CK.LW * 0.55, col); g.setLineDash([]); }
  }

  /* ------------------------------------------------------------ bust */
  function bust(ctx, cx, cy, size, spec, opts = {}) {
    // the head (≈ 50 units wide with ears) fills ~75 % of the frame; head centre a bit above the middle
    const base = size / 38 * 0.84 * (spec.bustK || 1) / (spec.hk || 1), s = base * U;
    const headY = -12 - 49 * (spec.bh || 1) - 19 * (spec.hk || 1) + (spec.neck || 0);
    ctx.save();
    if (!opts.noClip) { ctx.beginPath(); ctx.roundRect(cx - size / 2, cy - size / 2, size, size, size * 0.16); ctx.clip(); }
    const y0 = cy + size * 0.04 - headY * s + (spec.bustDY || 0) * s;
    draw(ctx, cx - (1 + 0.2 * 2) * s - (spec.bustDX || 0) * s, y0, spec, Object.assign({ pose: 'stand', scale: base / (spec.size || 1), noShadow: true, bust: true }, opts));
    ctx.restore();
  }

  return { U, draw, bust, solve, catHead, roundHead, catHeadPts, roundHeadPts, torsoPts, garmentPts, top, kerchief, glasses, arm, cyc };
})();
