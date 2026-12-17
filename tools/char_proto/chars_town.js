'use strict';
// AquaWorld · 角色画风统一原型 — 小镇 NPC + 鲸婆婆 on 团子's construction (species kept, same eye/line/paws).
const CT = (() => {
  const { TAU, clamp, lerp, cr, oval, trace, fill, line, mix, rgba, I, B } = CK;
  const sh = (g, pts, col, w, o) => CK.shape(g, pts, col, w, o);

  /* ---------- shared bits ---------- */
  /** A beak / bill from the nose point (head-local). o: len, h, col, tip, hook, open (0..1), flat (duck). */
  function beak(g, A, o) {
    const [nx, ny] = A.faceInfo.nose, E = A.E, open = o.open ?? ({ open: 0.7, o: 0.5, yawn: 0.8, grit: 0.15 }[E.mouth] || 0);
    const L = o.len, h = o.h, x0 = nx - 4, y0 = ny - 2.5;
    const col = CK.P(o.col), tipC = o.tip ? CK.P(o.tip) : col;
    if (open > 0) { const lo = cr([[x0, y0 + h * 0.5], [x0 + L * 0.82, y0 + h * 0.62 + open * 4.2], [x0 + L * 0.2, y0 + h + open * 3]], true, 5); sh(g, lo, mix(col, '#000000', 0.12), 0.8); fill(g, cr([[x0 + 1, y0 + h * 0.55], [x0 + L * 0.6, y0 + h * 0.62 + open * 2.8], [x0 + 2, y0 + h * 0.75 + open * 2]], true, 4), '#9b3a44'); }
    const up = o.flat
      ? cr([[x0, y0 - h * 0.15], [x0 + L * 0.7, y0 - h * 0.05], [x0 + L, y0 + h * 0.35], [x0 + L * 0.92, y0 + h * 0.62], [x0 + L * 0.3, y0 + h * 0.6], [x0, y0 + h * 0.55]], true, 6)
      : cr([[x0, y0], [x0 + L * 0.55, y0 + h * 0.02], [x0 + L, y0 + h * (o.hook ? 0.45 : 0.42)], [x0 + L * (o.hook ? 0.94 : 0.9), y0 + h * (o.hook ? 0.95 : 0.6)], [x0 + L * 0.55, y0 + h * 0.58], [x0, y0 + h * 0.62]], true, 6);
    fill(g, up, col);
    if (o.tip) { g.save(); trace(g, up); g.clip(); g.fillStyle = tipC; g.fillRect(x0 + L * 0.72, y0 - 4, L, h + 8); g.restore(); }
    g.save(); trace(g, up); g.clip(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x0 + L * 0.35, y0 + h * 0.14, L * 0.25, 1.1, 0.05, 0, TAU); g.fill(); g.restore();
    I(g, up, CK.LW * 0.85, { closed: true, jit: 0.1 });
    fill(g, oval(x0 + L * 0.28, y0 + h * 0.2, 0.9, 0.6, 0, 8), rgba(CK.S.ink, 0.7));
  }
  /** Webbed bird / turtle foot. */
  function webFoot(g, x, y, col) {
    const p = cr([[x - 5, y], [x - 3, y - 4.5], [x + 1, y - 5.5], [x + 4, y - 3], [x + 8, y - 0.5], [x + 7, y + 0.6]], true, 5);
    sh(g, p, col, 0.85); for (const dx of [-0.5, 3]) line(g, [[x + dx, y - 0.2], [x + dx + 1, y - 2.6]], CK.LW * 0.32, CK.S.ink);
  }
  function legPair(g, A, col, footFn, w = 9) {
    for (const [i, f] of [[0, A.feet[0]], [1, A.feet[1]]]) { const hip = [f[0] * 0.7, -14]; line(g, [hip, [f[0], f[1] - 3]], w + CK.LW * 2, CK.S.ink); line(g, [hip, [f[0], f[1] - 3]], w, i ? col : mix(col, '#000000', 0.18)); footFn(g, f[0], f[1], col); }
  }

  /* ================================================================ 章鱼店长 */
  function octoMantle(yaw) {
    return CK.round(cr([[0, -42], [15, -38], [24, -24], [26, -6], [24, 8], [17, 15], [0, 17], [-17, 15], [-24, 8], [-26, -6], [-24, -24], [-15, -38]].map(([x, y]) => [x * (1 - yaw * 0.06) + yaw * (y > 0 ? 3 : 1.5), y]), true, 7));
  }
  function tentacle(g, x0, y0, x1, y1, curl, col, pale, w = 7.5, sw = 0) {
    const pts = cr([[x0, y0], [lerp(x0, x1, 0.45) + sw, lerp(y0, y1, 0.5)], [x1, y1], [x1 + curl * 5, y1 - 3.5], [x1 + curl * 3, y1 - 7]], false, 6);
    const inkFn = Cat.kit.ink, wf = u => 1 - 0.72 * u;
    I(g, pts, w + CK.LW * 2, { light: false, taper: 0, wfn: wf, jit: 0.05 });
    inkFn(g, pts, w, { col, light: false, taper: 0, wfn: wf, jit: 0.03 });
    for (const u of [0.35, 0.52, 0.68]) { const p = pts[Math.floor(u * (pts.length - 1))]; fill(g, oval(p[0], p[1] + w * 0.22 * (1 - u), 1.3 * (1 - u * 0.5), 1, 0, 8), pale); }
  }
  CAST.octopus = {
    id: 'octopus', name: '章鱼店长', group: 'town', role: '商场老板 · 话痨', bg: '#fbe3da',
    note: '珊瑚红章鱼，头（外套膜）就是“大头”，五条触手当腿、两条当手——一手算盘一手金币。青色店长帽 + 白围裙。',
    pal: { fur: '#ff9a8a', deep: '#d9644f', pale: '#ffe1d6', iris0: '#ffe9a8', iris1: '#e39a3a', rim: '#9a5a1a' },
    bh: 0.6, hk: 1.25, neck: 9, noTorso: true, noArms: true, seed: 6, bw: 1.1,
    exprs: ['talk', 'happy', 'surprise', 'sad', 'smug', 'think'], expr0: 'talk',
    legs: (g, A) => {
      const col = A.fur, pale = A.pale, t = A.t, walk = A.P.walk;
      const sp = [[-20, -1, -1], [-9, 0, -1], [3, 0.5, 1], [14, 0, 1], [24, -1.5, 1]];
      sp.forEach(([x, y, c], i) => { const w = walk ? Math.sin(A.P.wq + i * 1.3) * 3 : Math.sin(t * 2 + i) * 1.2; tentacle(g, x * 0.45, -26, x + w, y - (walk ? Math.max(0, Math.sin(A.P.wq + i * 1.3)) * 3 : 0), c, i === 0 || i === 4 ? mix(col, A.deep, 0.25) : col, pale, 8.5, c * 3); });
    },
    body: (g, A) => {
      const ap = CK.round(cr([[-16, -40], [16, -40], [19, -26], [16, -14], [0, -11], [-16, -14], [-19, -26]], true, 6)); sh(g, ap, CK.P('#ffffff'), 0.9);
      g.save(); trace(g, ap); g.clip(); g.fillStyle = rgba('#d9c8bf', 0.5); g.beginPath(); g.ellipse(17, -26, 9, 14, 0, 0, TAU); g.fill(); for (let x = -16; x < 18; x += 5) fill(g, oval(x, -13, 2.2, 2, 0, 8), CK.P('#ff9a8a')); g.restore();
      const pk = cr([[-6, -28], [8, -28], [7.4, -19], [-5.4, -19]], true, 3); sh(g, pk, CK.P('#ffffff'), 0.6);
      const coin = oval(1, -27.5, 2.4, 2.4, 0, 10); sh(g, coin, CK.P('#ffcf5a'), 0.5);
    },
    head: (g, A) => {
      const hp = octoMantle(A.yaw); A.headPts = hp;
      fill(g, hp, A.fur);
      g.save(); trace(g, hp); g.clip();
      for (const [x, y, r] of [[-14, -26, 2.6], [10, -32, 2], [16, -18, 1.8], [-18, -10, 1.6]]) fill(g, oval(x, y, r, r * 0.8, 0, 10), rgba(A.deep, 0.45));
      g.fillStyle = rgba(A.deep, 0.5 * CK.S.shade); g.beginPath(); g.ellipse(18, -6, 12, 26, 0.1, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-11, -30, 5, 8, 0.3, 0, TAU); g.fill();
      g.restore();
      I(g, hp, CK.LW, { closed: true, seed: 8 });
      A.faceInfo = CK.face(g, A.E, Object.assign({ fur: A.fur }, A.pal, { lid: A.fur }), A.yaw, A.P.look, A.blink, 22, { nose: 'none', mouthDY: 6.5, eyeY: 3 });
      // shop cap
      g.save(); g.translate(2, -38); g.rotate(-0.12);
      const cap = CK.round(cr([[-12, 1], [-10.5, -6.5], [0, -9.5], [10.5, -6.5], [12, 1]], false, 6).concat([[12, 2.5], [-12, 2.5]])); sh(g, cap, CK.P('#3f9fa4'));
      const brim = CK.round(cr([[-16, 2], [0, 5], [17, 1.5], [15, 4.8], [0, 7.2], [-15, 4.8]], true, 5)); sh(g, brim, CK.P('#2f7f86'), 0.85);
      const bd = [[-11.5, -1.6], [11.5, -1.6], [11.8, 1.4], [-11.8, 1.4]]; fill(g, bd, CK.P('#ffcf5a'));
      g.restore();
    },
    front: (g, A) => {
      const t = A.t, P = A.P, pose = A.o.pose;
      // two arm-tentacles: abacus (near) + coin / wave
      let nE = [26, -40], fE = [-24, -44];
      if (pose === 'wave') nE = [28, -78 + Math.sin(t * 7) * 3];
      if (pose === 'walk') { nE = [22 + Math.sin(P.wq) * 4, -34]; fE = [-20 - Math.sin(P.wq) * 4, -36]; }
      if (pose === 'act') nE = [24, -48];
      tentacle(g, 12, -40, nE[0], nE[1], 1, A.fur, A.pale, 7.2, 4);
      tentacle(g, -12, -40, fE[0], fE[1], -1, mix(A.fur, A.deep, 0.2), A.pale, 7.2, -4);
      if (pose !== 'wave' && pose !== 'walk') { // abacus
        g.save(); g.translate(nE[0] + 6, nE[1] - 2); g.rotate(-0.25 + (pose === 'act' ? Math.sin(t * 9) * 0.06 : 0));
        const fr = [[-9, -7], [9, -7], [9, 7], [-9, 7]]; sh(g, fr, CK.P('#a86a3a'), 0.75); fill(g, [[-7.4, -5.4], [7.4, -5.4], [7.4, 5.4], [-7.4, 5.4]], CK.P('#f6e6c8'));
        for (const yy of [-3.4, 0, 3.4]) { line(g, [[-7.4, yy], [7.4, yy]], 0.6, '#7a5420'); for (let k = 0; k < 4; k++) { const bx = -5.5 + k * 2.4 + (k > 1 ? 3 + (pose === 'act' ? Math.sin(t * 6 + yy) * 1.5 : 0) : 0); fill(g, oval(bx, yy, 1.05, 1.2, 0, 8), CK.P('#d9644f')); } }
        g.restore();
      }
      const c = oval(fE[0] - 2, fE[1] - 4, 3.4, 3.4, 0, 12); sh(g, c, CK.P('#ffcf5a'), 0.7); line(g, [[fE[0] - 2, fE[1] - 6], [fE[0] - 2, fE[1] - 2]], CK.LW * 0.4, '#b8862e');
    },
    act: A => { A.E = CK.EXPR.smug; },
  };

  /* ================================================================ 龟婆婆 */
  CAST.turtle = {
    id: 'turtle', name: '龟婆婆', group: 'town', role: '水族市场 · 懂行情', bg: '#e6f0dc',
    note: '抹茶绿老海龟，龟壳像一个大背包从身后探出来。紫色波点头巾、挂链圆眼镜、粉开衫，拄着珊瑚木拐杖。',
    pal: { fur: '#9cc47e', deep: '#5e8a46', pale: '#e9f2cf', earIn: '#86ad6a', iris0: '#f6e7b0', iris1: '#a07a3a', rim: '#6a4a1a' },
    bw: 1.16, bh: 0.88, lean: 0.07, seed: 7, shoe: null,
    sleeve: '#f0b3c2', cuff: '#e08aa0',
    faceOpt: { nose: 'none', mouthDY: 5, mouthFlat: true, whisk: false, browCol: '#ffffff', browY: 1 },
    exprs: ['drowsy', 'happy', 'surprise', 'sad', 'think', 'talk'], expr0: 'drowsy',
    back: (g, A) => {
      const s = CK.round(cr([[-30, -60], [-6, -66], [16, -60], [24, -40], [22, -18], [8, -8], [-16, -8], [-30, -18], [-35, -40]].map(([x, y]) => [x * A.bw * 0.9 + A.yaw * 2, -12 + (y + 12) * A.bh]), true, 7));
      sh(g, s, CK.P('#8a6a3e'));
      g.save(); trace(g, s); g.clip();
      for (const [cx, cy] of [[-18, -48], [-4, -52], [-24, -30], [-10, -32], [-18, -14], [6, -34]]) { const hx = oval(cx * A.bw * 0.9, -12 + (cy + 12) * A.bh, 7, 6, 0, 6); fill(g, hx, CK.P('#b48a52')); I(g, hx, CK.LW * 0.45, { closed: true, light: false, jit: 0.05 }); }
      g.restore();
      I(g, s, CK.LW, { closed: true });
    },
    legs: (g, A) => legPair(g, A, A.fur, (g2, x, y, c) => { const p = cr([[x - 6.4, y], [x - 5.6, y - 5], [x, y - 6], [x + 6, y - 4.6], [x + 6.8, y]], true, 5); sh(g2, p, c, 0.9); for (const dx of [-3, 0.5, 4]) fill(g2, oval(x + dx, y - 0.8, 1, 0.8, 0, 8), '#f4f0dc'); }, 10),
    body: (g, A) => {
      Rig.top(g, A, { col: '#f0b3c2', hem: 0.35, open: '#fff3e2', openW: 5, buttons: [A.torsoTop + 14, A.torsoTop + 22, A.torsoTop + 30], btnX: 6.5, btnCol: '#ffffff' });
      for (const sd of [-1, 1]) { const pk = cr([[sd * 9 - 4, -24], [sd * 9 + 4, -24], [sd * 9 + 3.6, -17], [sd * 9 - 3.6, -17]].map(([x, y]) => [x * A.bw + A.yaw * 5, y]), true, 3); sh(g, pk, CK.P('#e08aa0'), 0.55); }
    },
    head: (g, A) => {
      // headscarf back knot
      const kn = CK.round(cr([[-24, 4], [-31, 0], [-34, 8], [-27, 11]], true, 5)); sh(g, kn, CK.P('#8a5fa8'), 0.8);
      Rig.roundHead(g, A, { w: 1.06, h: 0.98, muzzle: { col: '#e9f2cf', rx: 13, ry: 8, y: 12 } });
      const scarf = CK.round(cr([[-25, 6], [-25, -12], [-15, -25], [0, -28], [15, -25], [25, -12], [25, 6], [21, -2], [12, -12], [0, -14], [-12, -12], [-21, -2]], true, 6));
      sh(g, scarf, CK.P('#8a5fa8'));
      g.save(); trace(g, scarf); g.clip(); for (const [x, y] of [[-14, -16], [-2, -22], [10, -18], [18, -8], [-20, -4], [4, -12]]) fill(g, oval(x, y, 1.8, 1.8, 0, 8), CK.P('#f2e4ff')); g.fillStyle = rgba('#3a1f52', 0.25); g.beginPath(); g.ellipse(16, -6, 10, 18, 0, 0, TAU); g.fill(); g.restore();
      const tie = cr([[-20, 9], [-14, 14], [-20, 19], [-26, 14]], true, 5); sh(g, tie, CK.P('#8a5fa8'), 0.8);
      Rig.glasses(g, A, { col: '#c8962e', r: 7.4, chain: true });
    },
    hold: (g, A, p) => { if (A.o.pose === 'wave' || A.o.pose === 'wow') return; const c = cr([[p[0] + 2, p[1] - 6], [p[0] + 3.4, p[1] + 14], [p[0] + 4.2, -1]], false, 6); line(g, c, 3.2 + CK.LW * 2, CK.S.ink); line(g, c, 3.2, CK.P('#c98a5a')); const top2 = cr([[p[0] + 2, p[1] - 6], [p[0] - 1, p[1] - 11], [p[0] - 6, p[1] - 9]], false, 5); line(g, top2, 3.2 + CK.LW * 2, CK.S.ink); line(g, top2, 3.2, CK.P('#c98a5a')); },
    act: A => { A.P.pawN = [20, -54]; A.P.midN = [24, -42]; A.E = CK.EXPR.think; },
  };

  /* ================================================================ 海獭博士 */
  CAST.otter = {
    id: 'otter', name: '海獭博士', group: 'town', role: '海洋研究所 · 基因导师', bg: '#e6ecf3',
    note: '栗色海獭，浅色脸 + 大胡须垫，头顶一撮翘毛。及膝白大褂、圆眼镜、胸袋插笔，粗尾巴，手里一支发光试管。',
    pal: { fur: '#94694c', deep: '#5e4030', pale: '#efe0c8', earIn: '#6e503a', nose: '#3a2a28', iris0: '#d8ecff', iris1: '#5b84b8', rim: '#2a4a78' },
    bw: 1.08, seed: 8, sleeve: '#ffffff', cuff: '#dfe6ee', pawCol: '#7a563e',
    faceOpt: { nose: 'otter', whisk: true, whiskL: 1.25, noseY: 5.2 },
    exprs: ['neutral', 'happy', 'surprise', 'sad', 'think', 'wow'], expr0: 'neutral',
    tail: (g, A) => { const pts = cr([[-12, -14], [-26, -10], [-36, -4], [-41, 2]], false, 6); const wf = u => 1.25 - 0.55 * u; I(g, pts, 11 + CK.LW * 2, { light: false, taper: 0, wfn: wf }); Cat.kit.ink(g, pts, 11, { col: mix(A.fur, A.deep, 0.3), light: false, taper: 0, wfn: wf }); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#ffffff', hem: 1.25, flare: 1, open: '#94694c', openW: 4.5 });
      const pk = cr([[7, A.torsoTop + 12], [15, A.torsoTop + 12], [14.6, A.torsoTop + 21], [7.4, A.torsoTop + 21]].map(([x, y]) => [x * A.bw + A.yaw * 4, y]), true, 3); sh(g, pk, CK.P('#ffffff'), 0.6);
      for (const [dx, c] of [[9.5, '#ff8a6b'], [12, '#5fb3c4']]) { line(g, [[dx * A.bw + A.yaw * 4, A.torsoTop + 13], [dx * A.bw + A.yaw * 4, A.torsoTop + 8]], 1.8 + CK.LW, CK.S.ink); line(g, [[dx * A.bw + A.yaw * 4, A.torsoTop + 13], [dx * A.bw + A.yaw * 4, A.torsoTop + 8]], 1.8, CK.P(c)); }
      for (const sd of [-1, 1]) { const lp = cr([[sd * 3 + A.yaw * 9, A.torsoTop], [sd * 12 + A.yaw * 6, A.torsoTop + 2], [sd * 7 + A.yaw * 9, A.torsoTop + 14]], true, 4); sh(g, lp, CK.P('#f1f4f8'), 0.6); }
    },
    head: (g, A) => {
      Rig.roundHead(g, A, { w: 1.08, h: 0.95, ears: { r: 4.6, y: -9, th: 0.92 }, muzzle: { col: '#efe0c8', rx: 20, ry: 15, y: 6 } });
      const fx = Math.sin(A.yaw) * 8 + 1;
      for (const sd of [-1, 1]) { const p = oval(fx + sd * 4.4, 10.6, 5, 3.8, 0, 16); fill(g, p, CK.Fu('#f7ecd9')); I(g, p.slice(sd > 0 ? 0 : 8, sd > 0 ? 10 : 17), CK.LW * 0.45, { light: false, taper: 1 }); for (const [dx, dy] of [[-1.5, -0.5], [1, 0.5], [-0.3, 1.6]]) fill(g, oval(fx + sd * 4.4 + dx, 10.6 + dy, 0.45, 0.45, 0, 6), rgba(CK.S.ink, 0.6)); }
      const n = A.faceInfo.nose; const nose = cr([[n[0] - 3.6, n[1] - 0.6], [n[0] + 3.6, n[1] - 0.6], [n[0] + 2, n[1] + 2], [n[0], n[1] + 2.6], [n[0] - 2, n[1] + 2]], true, 5); sh(g, nose, '#3a2a28', 0.45);
      const tf = cr([[-3, -19], [-1, -27], [2, -21], [5, -28], [6, -19]], true, 4); sh(g, tf, A.fur, 0.7);
      Rig.glasses(g, A, { col: '#5c6d7e', r: 7.8 });
    },
    hold: (g, A, p) => { if (A.o.pose === 'walk' || A.o.pose === 'wave') return; g.save(); g.translate(p[0] + 1, p[1] - 7); g.rotate(0.2); const tb = cr([[-2.6, -9], [2.6, -9], [2.6, 5], [0, 7.4], [-2.6, 5]], true, 4); fill(g, tb, 'rgba(220,240,255,0.65)'); g.save(); trace(g, tb); g.clip(); g.fillStyle = CK.P('#5fd0a0'); g.fillRect(-3, -1 + Math.sin(A.t * 3), 6, 9); g.restore(); I(g, tb, CK.LW * 0.6, { closed: true }); fill(g, [[-3.4, -9.6], [3.4, -9.6], [3.4, -8], [-3.4, -8]], CK.P('#c9ced4')); g.restore(); },
    act: A => { A.P.pawN = [20, -62]; A.P.midN = [26, -46]; A.E = CK.EXPR.wow; },
  };

  /* ================================================================ 鲨老板 */
  function sharkMouth(g, A) {
    const [nx, ny] = A.faceInfo.nose, E = A.E, y = ny + 3, m = E.mouth;
    if (m === 'wobble') { CK.mouth(g, nx, y - 1, E, 1.4, { w: 1.6 }); return; }
    const open = m === 'o' || m === 'yawn' ? 5.5 : m === 'open' ? 3.6 : m === 'grit' ? 2.6 : 2.2, w = m === 'o' ? 5 : 10;
    const up = m === 'smirk' ? 2.4 : 0;
    const mp = cr([[nx - w, y - 0.5], [nx, y + 0.8], [nx + w + up, y - 1.5 - up], [nx + w * 0.7, y + open], [nx, y + open + 1.6], [nx - w * 0.7, y + open]], true, 6);
    fill(g, mp, '#7d2f39');
    g.save(); trace(g, mp); g.clip(); for (let i = -4; i <= 4; i++) { const tx = nx + i * w * 0.22; fill(g, [[tx - 1.2, y - 2], [tx + 1.2, y - 2], [tx, y + 1.6]], '#ffffff'); } if (open > 3) for (let i = -3; i <= 3; i++) { const tx = nx + i * w * 0.24; fill(g, [[tx - 1, y + open + 3], [tx + 1, y + open + 3], [tx, y + open - 0.4]], '#f4f4f4'); } g.restore();
    I(g, mp, CK.LW * 0.6, { closed: true });
  }
  CAST.shark = {
    id: 'shark', name: '鲨老板', group: 'town', role: '鲨鲨海洋世界 · 连锁老板', bg: '#dfe7f1',
    note: '灰蓝色鲨鱼，头顶背鳍、白下巴、腮边三道鳃裂，一口整齐的小尖牙笑。宽肩藏青条纹西装 + 红领带 + 金表链。',
    pal: { fur: '#7f9ab6', deep: '#4f6884', pale: '#eef3f7', iris0: '#dff1ff', iris1: '#6a9ccc', rim: '#2c5a88' },
    bw: 1.2, torso: { shoulder: 1.12 }, seed: 9, sleeve: '#2b3550', cuff: '#ffffff', shoe: '#2a2228', bellyCol: '#eef3f7',
    faceOpt: { nose: 'beak', whisk: false, sep: 0.5 }, eyeC: { pupilK: 0.8 },
    exprs: ['smug', 'happy', 'surprise', 'angry', 'sad', 'talk'], expr0: 'smug',
    tail: (g, A) => { const pts = cr([[-12, -18], [-24, -16], [-32, -12]], false, 6); I(g, pts, 9 + CK.LW * 2, { light: false, taper: 0, wfn: u => 1 - 0.5 * u }); Cat.kit.ink(g, pts, 9, { col: A.fur, light: false, taper: 0, wfn: u => 1 - 0.5 * u }); const f = CK.round(cr([[-30, -14], [-40, -28], [-36, -14], [-42, -2], [-31, -9]], true, 4)); sh(g, f, A.fur, 0.9); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#2b3550', hem: 0.2, open: '#ffffff', openW: 5, pattern: g2 => { for (let x = -26; x < 28; x += 4.2) line(g2, [[x, A.torsoTop], [x + 1, 0]], 0.7, rgba('#c9d4ea', 0.32)); } });
      const sx = 3 + A.yaw * 9;
      const tie = cr([[sx - 2.4, A.torsoTop + 2], [sx + 2.4, A.torsoTop + 2], [sx + 3.4, A.torsoTop + 22], [sx, A.torsoTop + 26], [sx - 3.4, A.torsoTop + 22]], true, 4); sh(g, tie, CK.P('#d6404a'), 0.7);
      for (const sd of [-1, 1]) { const lp = cr([[sx + sd * 5.5, A.torsoTop], [sx + sd * 13, A.torsoTop + 3], [sx + sd * 6.4, A.torsoTop + 18]], true, 4); sh(g, lp, CK.P('#36426a'), 0.6); }
      const ch = cr([[sx + 7, -26], [sx + 12, -22], [sx + 16, -25]], false, 6); line(g, ch, CK.LW * 0.8, CK.P('#e7b84a'));
      const pin = cr([[-10 * A.bw, A.torsoTop + 8], [-7 * A.bw, A.torsoTop + 3], [-5 * A.bw, A.torsoTop + 8]], true, 4); sh(g, pin, CK.P('#e7b84a'), 0.4);
    },
    head: (g, A) => {
      const fin = CK.round(cr([[-10, -17], [-4, -30], [3, -40], [7, -36], [10, -18]], true, 5)); sh(g, fin, mix(A.fur, A.deep, 0.15));
      const hp = Rig.roundHeadPts(A.yaw, { w: 1.14, h: 0.98, jaw: 1.08 }); A.headPts = hp;
      fill(g, hp, A.fur);
      g.save(); trace(g, hp); g.clip();
      fill(g, oval(Math.sin(A.yaw) * 6, 15, 27, 11, 0, 30), CK.Fu('#eef3f7'));
      g.fillStyle = rgba(A.deep, 0.45 * CK.S.shade + 0.1); g.beginPath(); g.ellipse(20, 2, 10, 20, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.32)'; g.beginPath(); g.ellipse(-10, -13, 8, 4, -0.4, 0, TAU); g.fill();
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) B(g, sd * (18 + i * 2.2), -2 + i * 0.6, sd * (19.4 + i * 2.2), 2, sd * (18.6 + i * 2.2), 6 + i * 0.6, CK.LW * 0.5, rgba(CK.S.ink, 0.7));
      g.restore();
      I(g, hp, CK.LW, { closed: true, seed: 9 });
      A.faceInfo = CK.face(g, A.E, Object.assign({ fur: A.fur }, A.pal, A.spec.eyeC, { lid: A.fur }), A.yaw, A.P.look, A.blink, 22, A.spec.faceOpt);
      sharkMouth(g, A);
    },
    act: A => { A.P.pawN = [22, -50]; A.P.midN = [26, -40]; A.E = CK.EXPR.smug; A.P.marks.push('spark'); },
  };

  /* ================================================================ 铁钩船长 */
  CAST.captain = {
    id: 'captain', name: '铁钩船长', group: 'town', role: '码头 · 钓鱼导师', bg: '#f1e3c9',
    note: '最壮的棕熊，白色大胡子、左眼眼罩、右手铁钩（名字由来）。藏青双排扣船长大衣 + 金肩章 + 锚徽船长帽。',
    pal: { fur: '#9a6a44', deep: '#6a4428', pale: '#e9cba4', earIn: '#c49a70', nose: '#3a2a28', iris0: '#d9ecff', iris1: '#3f78b0', rim: '#1f3f6a' },
    bw: 1.32, bh: 1.04, torso: { shoulder: 1.1, belly: 2 }, seed: 10, sleeve: '#2c4470', cuff: '#e7b84a', hand: 'hook', handF: 'mitten', shoe: '#2a2228',
    faceOpt: { nose: 'bear', whisk: false, noseY: 5, bushy: true, browCol: '#f3ece0', browL: 1.2 },
    exprs: ['drowsy', 'happy', 'surprise', 'angry', 'sad', 'proud'], expr0: 'drowsy',
    body: (g, A) => {
      Rig.top(g, A, { col: '#2c4470', hem: 0.75, flare: 0.8, buttons: [A.torsoTop + 14, A.torsoTop + 22, A.torsoTop + 30, A.torsoTop + 38], btnX: -4.5, btnCol: '#e7b84a' });
      for (const by of [A.torsoTop + 14, A.torsoTop + 22, A.torsoTop + 30, A.torsoTop + 38]) { const b = oval(11 + A.yaw * 9, by, 1.7, 1.7, 0, 10); sh(g, b, CK.P('#e7b84a'), 0.4); }
      for (const sd of [-1, 1]) { const ep = CK.round(cr([[sd * 9, A.torsoTop - 1], [sd * 21, A.torsoTop + 1], [sd * 22, A.torsoTop + 5], [sd * 10, A.torsoTop + 5]].map(([x, y]) => [x * A.bw * 0.85 + A.yaw * 4, y]), true, 4)); sh(g, ep, CK.P('#e7b84a'), 0.6); for (let i = 0; i < 4; i++) line(g, [[(sd * 12 + sd * i * 2.6) * A.bw * 0.85 + A.yaw * 4, A.torsoTop + 5], [(sd * 12 + sd * i * 2.6) * A.bw * 0.85 + A.yaw * 4, A.torsoTop + 8]], CK.LW * 0.6, CK.P('#e7b84a')); }
    },
    head: (g, A) => {
      Rig.roundHead(g, A, { w: 1.12, h: 0.98, jaw: 1.05, ears: { r: 7.6, y: -17, th: 0.75 }, muzzle: { col: '#e9cba4', rx: 11, ry: 7.5, y: 8 } });
      const fx = Math.sin(A.yaw) * 7;
      const beard = CK.round(cr([[fx - 22, 6], [fx - 14, 12], [fx - 7, 11], [fx, 14], [fx + 7, 11], [fx + 14, 12], [fx + 22, 5], [fx + 20, 16], [fx + 12, 25], [fx + 4, 28], [fx - 4, 28], [fx - 12, 25], [fx - 20, 16]], true, 6));
      sh(g, beard, CK.Fu('#f3ece0'));
      g.save(); trace(g, beard); g.clip(); g.fillStyle = rgba('#b9ab95', 0.5); g.beginPath(); g.ellipse(fx + 12, 22, 10, 8, 0, 0, TAU); g.fill(); for (const dx of [-10, -3, 4, 11]) B(g, fx + dx, 17, fx + dx + 1, 21, fx + dx, 25, CK.LW * 0.4, rgba(CK.S.ink, 0.4)); g.restore();
      CK.mouth(g, A.faceInfo.nose[0], A.faceInfo.nose[1] + 4, A.E, 1);
      const n = A.faceInfo.nose; const nose = cr([[n[0] - 3.6, n[1] - 0.8], [n[0] + 3.6, n[1] - 0.8], [n[0] + 2.2, n[1] + 2], [n[0], n[1] + 2.8], [n[0] - 2.2, n[1] + 2]], true, 5); sh(g, nose, '#3a2a28', 0.45); fill(g, oval(n[0] - 1.1, n[1], 1.1, 0.6, 0, 8), 'rgba(255,255,255,0.6)');
      const e = A.faceInfo.eyes[0];
      line(g, [[-23, -9], [e.x, e.y - 1], [24, -12]], CK.LW * 1.6, CK.S.ink);
      const pt = CK.round(oval(e.x, e.y + 0.6, 7.2, 6.6, 0, 20)); sh(g, pt, '#2a2228', 0.9);
      // captain hat
      const crown = CK.round(cr([[-22, -12], [-24, -24], [-12, -33], [6, -35], [22, -28], [24, -13]], false, 7).concat([[24, -10], [-22, -10]])); sh(g, crown, CK.P('#2c4470'));
      g.save(); trace(g, crown); g.clip(); g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.ellipse(-8, -29, 10, 3, -0.2, 0, TAU); g.fill(); g.restore();
      const band = CK.round(cr([[-23, -15], [0, -18], [24, -15], [24, -9.5], [0, -12], [-23, -9.5]], true, 6)); sh(g, band, CK.P('#1f3256'), 0.9);
      line(g, cr([[-22, -12.5], [0, -15], [23, -12.5]], false, 6), CK.LW * 0.6, CK.P('#e7b84a'));
      const brim = CK.round(cr([[-18, -10], [0, -7], [22, -10], [20, -5.5], [0, -3.5], [-17, -6]], true, 5)); sh(g, brim, '#1a2236', 0.85);
      g.save(); g.translate(2, -24); const badge = oval(0, 0, 4.6, 4.6, 0, 14); sh(g, badge, CK.P('#e7b84a'), 0.7); line(g, [[0, -2.6], [0, 2.6]], CK.LW * 0.45, '#7a5420'); line(g, cr([[-2.4, 1.2], [0, 3], [2.4, 1.2]], false, 4), CK.LW * 0.45, '#7a5420'); line(g, [[-1.8, -1], [1.8, -1]], CK.LW * 0.45, '#7a5420'); g.restore();
    },
    act: A => { A.P.pawN = [30, -64]; A.P.midN = [28, -48]; A.E = CK.EXPR.proud; },
  };

  /* ================================================================ 鸬鹚老墨 */
  CAST.cormorant = {
    id: 'cormorant', name: '鸬鹚老墨', group: 'town', role: '外公的老对手 · 老渔夫', bg: '#e9e4d2',
    note: '墨黑泛绿的老鸬鹚，青绿色眼睛、黄喉囊、带钩的长喙。斗笠 + 层层蓑衣，翅膀当手，扛一根竹竿。',
    pal: { fur: '#3a4447', deep: '#1a2023', pale: '#f2efe4', iris0: '#9ff0e2', iris1: '#1f9a8a', rim: '#0f5a50', lid: '#3a4447' },
    bw: 0.98, bh: 1.02, lean: 0.06, seed: 11, hand: 'wing', wingTip: '#1d2224', sleeve: '#2f3638', bellyCol: '#3e4648',
    faceOpt: { nose: 'beak', whisk: false, sep: 0.42, browCol: '#9aa6a6' },
    exprs: ['drowsy', 'smug', 'surprise', 'sad', 'think', 'happy'], expr0: 'drowsy',
    legs: (g, A) => legPair(g, A, '#2a2e30', (g2, x, y) => webFoot(g2, x, y, '#2a2e30'), 6),
    tail: (g, A) => { const f = CK.round(cr([[-10, -22], [-26, -12], [-30, -6], [-22, -10], [-12, -14]], true, 4)); sh(g, f, '#1d2224', 0.85); },
    body: (g, A) => {
      const mino = CK.round(cr([[-14, A.torsoTop - 2], [14, A.torsoTop - 2], [22, A.torsoTop + 14], [26, -20], [24, -8], [-24, -8], [-26, -20], [-22, A.torsoTop + 14]], true, 6));
      sh(g, mino, CK.P('#b89858'));
      g.save(); trace(g, mino); g.clip();
      for (let row = 0; row < 4; row++) { const y = A.torsoTop + 4 + row * 11; for (let x = -26; x < 28; x += 3) { const xx = x + (row % 2) * 1.5; B(g, xx, y, xx + 0.6, y + 6, xx - 0.4, y + 12, 1.2, rgba(row % 2 ? '#7a5e2e' : '#e0c890', 0.75), { taper: 1 }); } line(g, [[-30, y], [30, y + 1]], CK.LW * 0.5, rgba(CK.S.ink, 0.5)); }
      g.fillStyle = rgba('#5a4420', 0.35); g.beginPath(); g.ellipse(20, -26, 10, 26, 0, 0, TAU); g.fill();
      g.restore();
      I(g, mino, CK.LW, { closed: true });
      for (let x = -22; x < 24; x += 3.2) B(g, x, -9, x + 0.5, -6, x - 0.3, -3.5, 1.2, rgba('#7a5e2e', 0.9), { taper: 1 });
      const tie = cr([[-4, A.torsoTop + 1], [4, A.torsoTop + 1], [2, A.torsoTop + 6], [-2, A.torsoTop + 6]], true, 3); sh(g, tie, '#6b4a2a', 0.6);
    },
    head: (g, A) => {
      const crest = CK.round(cr([[-14, -14], [-24, -22], [-20, -14], [-28, -14], [-20, -8]], true, 4)); sh(g, crest, '#1d2224', 0.8);
      const hp = Rig.roundHeadPts(A.yaw, { w: 0.96, h: 1.02, jaw: 0.95 }); A.headPts = hp;
      fill(g, hp, A.fur);
      g.save(); trace(g, hp); g.clip();
      fill(g, oval(8 + Math.sin(A.yaw) * 6, 14, 14, 9, 0.15, 20), CK.Fu('#f2efe4'));
      fill(g, oval(17 + Math.sin(A.yaw) * 6, 7, 7, 6.5, 0, 16), CK.P('#f2b43c'));
      g.fillStyle = 'rgba(80,160,140,0.28)'; g.beginPath(); g.ellipse(-8, -12, 10, 5, -0.4, 0, TAU); g.fill();
      g.fillStyle = rgba('#000000', 0.25); g.beginPath(); g.ellipse(14, 22, 26, 10, -0.12, 0, TAU); g.fill();
      g.restore();
      I(g, hp, CK.LW, { closed: true, seed: 12 });
      A.faceInfo = CK.face(g, A.E, Object.assign({ fur: A.fur }, A.pal), A.yaw, A.P.look, A.blink, 22, A.spec.faceOpt);
      beak(g, A, { len: 25, h: 7, col: '#c9ccc4', hook: true, tip: '#5a5e60' });
      // bamboo hat 斗笠 (tilted)
      g.save(); g.translate(0, -19); g.rotate(-0.14);
      const hat = CK.round(cr([[-34, 4], [-12, -6], [0, -15], [12, -6], [34, 4], [0, 6.5]], true, 6), 0.3); sh(g, hat, CK.P('#d8b878'));
      g.save(); trace(g, hat); g.clip(); for (let i = -6; i <= 6; i++) line(g, [[0, -15], [i * 6, 8]], 0.8, rgba('#8a6a32', 0.55)); for (const r of [0.4, 0.7]) line(g, [[-34 * r, 4 - 19 * (1 - r) * 0.55], [0, -15 + 21 * r], [34 * r, 4 - 19 * (1 - r) * 0.55]], 0.8, rgba('#8a6a32', 0.45)); g.fillStyle = rgba('#7a5a22', 0.3); g.beginPath(); g.ellipse(18, 2, 16, 6, 0.2, 0, TAU); g.fill(); g.restore();
      const knob = oval(0, -15, 1.8, 1.4, 0, 10); sh(g, knob, CK.P('#b89858'), 0.5);
      g.restore();
      line(g, cr([[-20, -12], [-17, 8], [-10, 17]], false, 6), CK.LW * 0.5, '#6b4a2a');
    },
    front: (g, A) => { if (A.o.pose === 'walk' || A.o.pose === 'act') { const p = A.P.pawN; const rod = cr([[p[0] - 30, p[1] + 26], [p[0], p[1]], [p[0] + 26, p[1] - 44]], false, 6); line(g, rod, 2.6 + CK.LW * 2, CK.S.ink); line(g, rod, 2.6, CK.P('#c9b36a')); for (const u of [0.3, 0.55, 0.8]) { const q = rod[Math.floor(u * (rod.length - 1))]; line(g, [[q[0] - 1.6, q[1] + 0.6], [q[0] + 1.6, q[1] - 0.6]], CK.LW * 0.7, CK.S.ink); } } },
    act: A => { A.P.pawN = [14, -46]; A.P.midN = [20, -40]; A.E = CK.EXPR.smug; },
  };

  /* ================================================================ 鲸婆婆 (humpback, swims) */
  function whaleBody(yaw) {
    // big round head-body facing right; tail toward the left
    return CK.round(cr([[52, -6], [46, -30], [28, -44], [4, -48], [-20, -42], [-40, -30], [-58, -18], [-74, -12], [-76, -6], [-62, 2], [-40, 16], [-14, 30], [12, 36], [36, 30], [50, 14]], true, 7), 0.6);
  }
  function drawWhale(g, spec, o) {
    const t = o.t || 0, { id: exprId, E } = { id: o.expr || 'drowsy', E: CK.EXPR[o.expr || 'drowsy'] || CK.EXPR.drowsy };
    const pal = spec.pal, fur = CK.Fu(pal.fur), belly = CK.Fu(pal.pale), deep = pal.deep;
    const sw = Math.sin(t * 1.4), blink = !o.noBlink && cyc(t, 4.3, 0.3) < 0.035;
    g.save(); g.translate(0, sw * 2.5 - 50); g.rotate(sw * 0.025);
    // far fin
    finW(g, 26, 16, Math.PI * 0.86 + Math.sin(t * 1.4 + 1) * 0.12, mix(fur, deep, 0.35), belly, true);
    // fluke
    g.save(); g.translate(-72, -8); g.rotate(Math.sin(t * 1.4 - 0.6) * 0.22);
    const fl = CK.round(cr([[2, 0], [-8, -10], [-20, -22], [-26, -20], [-18, -6], [-26, 6], [-20, 10], [-8, 6]], true, 5)); CK.shape(g, fl, mix(fur, deep, 0.15)); g.restore();
    const bp = whaleBody(0);
    fill(g, bp, fur);
    g.save(); trace(g, bp); g.clip();
    const bl = cr([[50, 4], [30, 12], [0, 14], [-30, 6], [-60, -4], [-80, 20], [0, 60], [60, 40]], true, 6); fill(g, bl, belly);
    for (let i = 0; i < 6; i++) { const y = 18 + i * 3.4; B(g, -26 + i * 4, y - 4, 10, y + 1, 44 - i * 2, y - 6, CK.LW * 0.45, rgba(deep, 0.55), { taper: 1 }); }
    g.fillStyle = rgba(deep, 0.42 * CK.S.shade); g.beginPath(); g.ellipse(10, -40, 60, 14, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.32)'; g.beginPath(); g.ellipse(6, -36, 22, 5, -0.08, 0, TAU); g.fill();
    for (const [x, y] of [[34, -34], [26, -40], [40, -24], [16, -44], [44, -14]]) { const k = oval(x, y, 2.2, 1.8, 0, 10); fill(g, k, mix(fur, '#ffffff', 0.18)); I(g, k, CK.LW * 0.35, { closed: true, light: false }); }
    for (const [x, y, r] of [[46, 18, 2.4], [42, 22, 1.8], [49, 12, 1.6]]) { const k = oval(x, y, r, r, 0, 10); fill(g, k, '#d8d2c4'); I(g, k, CK.LW * 0.35, { closed: true, light: false }); fill(g, oval(x, y, r * 0.4, r * 0.4, 0, 6), rgba(CK.S.ink, 0.6)); }
    g.restore();
    I(g, bp, CK.LW * 1.05, { closed: true, seed: 13 });
    // dorsal hump
    const df = cr([[-28, -40], [-22, -47], [-16, -44]], false, 4); line(g, df, CK.LW * 2.2, CK.S.ink);
    // face (head-local frame at the front of the body)
    g.save(); g.translate(26, -10); g.scale(1.05, 1.05);
    const C = Object.assign({ fur }, pal, { lid: fur, lashes: true });
    const fi = CK.face(g, E, C, 0.35, 0, blink, 22, { nose: 'none', mouthDY: 10, mouthW: 2.2, whisk: false, blushY: 2, sep: 0.4 });
    const A = { faceInfo: fi }; Rig.glasses(g, A, { col: '#c8962e', r: 7.4 });
    g.restore();
    // near fin (long, white, knobbly leading edge)
    finW(g, 16, 24, Math.PI * 0.74 + Math.sin(t * 1.4) * 0.16 + (o.pose === 'wave' ? Math.sin(t * 5) * 0.35 + 0.5 : 0), fur, belly, false);
    CK.marks(g, E, [], t, 1.25);
    g.restore();
  }
  function finW(g, x, y, ang, top, under, far) {
    g.save(); g.translate(x, y); g.rotate(ang); g.scale(1, -1);
    const f = CK.round(cr([[0, -4], [16, 0], [34, 6], [48, 14], [50, 18], [44, 18], [28, 12], [12, 8], [-2, 5]], true, 5), 0.3);
    fill(g, f, under);
    g.save(); trace(g, f); g.clip(); g.fillStyle = top; g.beginPath(); g.moveTo(-4, -6); g.lineTo(52, 10); g.lineTo(50, 14); g.quadraticCurveTo(24, 4, -4, 2); g.fill(); g.restore();
    I(g, f, CK.LW * (far ? 0.85 : 1), { closed: true });
    for (let i = 1; i < 5; i++) { const px = 8 + i * 9, py = i * 2.6 + 6; fill(g, oval(px, py + 1.6, 1.4, 1.1, 0.3, 8), rgba(CK.S.ink, 0.45)); }
    g.restore();
  }
  const cyc = Rig.cyc;
  CAST.whalegran = {
    id: 'whalegran', name: '鲸婆婆', group: 'town', role: '开放海洋 · 老座头鲸', bg: '#d6e7ef',
    note: '圆滚滚的座头鲸：头背上的小疙瘩、下巴的藤壶、超长的白色胸鳍是“座头鲸”的标志。团子同款大眼 + 老花圆眼镜。',
    pal: { fur: '#58779a', deep: '#2f4866', pale: '#e3ebf0', iris0: '#e8f4ff', iris1: '#6a9ccc', rim: '#2c5a88' },
    box: { w: 230, h: 170, ox: 120, oy: 120 }, drawFn: drawWhale, bustK: 0.62, bustDY: -10, bustDX: 30, hk: 1, bh: 1,
    exprs: ['drowsy', 'happy', 'surprise', 'sad', 'sleepy', 'love'], expr0: 'drowsy', whale: true,
  };

  return { beak, webFoot, legPair, tentacle };
})();
