'use strict';
// AquaWorld · 角色画风统一原型 — 港湾 5 只猫邻居, redrawn on 团子's rig (same head, eye, paws, line).
// Identities from js/harbor_data.js + js/render/harbor_cats.js; silhouettes split by height / girth,
// ear type and one big outfit shape each (cap, beret, toque, long scarf, sailor cap).
const CAST = {};
const CH = (() => {
  const { TAU, cr, oval, trace, fill, line, mix, rgba, I, B } = CK;

  /* ---------- shared cat bits ---------- */
  /** Tail from cat.js tailPts / drawTail, with length / thickness / tip / stripes options. */
  function catTail(g, A, o = {}) {
    const a = A.P.tailA, L = o.len || 1, bx = -12 * A.bw + A.yaw * 2, by = -11 - (o.lift || 0);
    const tip = [bx - (24 + Math.sin(a) * 4) * L, by - (36 * L) - Math.cos(a) * 2];
    const pts = o.curl === false
      ? cr([[bx, by], [bx - 12 * L, by - 2 + a * 5], [bx - 20 * L, by - 10 * L], [bx - 24 * L + Math.sin(a) * 3, by - 22 * L]], false, 6)
      : cr([[bx, by], [bx - 14 * L, by - 1 + a * 6], [bx - 25 * L, by - 12 * L], [bx - 28 * L + Math.sin(a) * 3, by - 26 * L], [tip[0] - 1, tip[1] + 3], [tip[0] + 4 * L, tip[1] - 1.5]], false, 6);
    const tw = o.w || 7.2, wf = o.fluffy ? (u => 1 + 0.5 * Math.sin(u * Math.PI)) : (u => 1 - 0.4 * u);
    I(g, pts, tw + CK.LW * 2, { light: false, taper: 0, wfn: wf, jit: 0.06 });
    const inkFn = Cat.kit.ink;
    inkFn(g, pts, tw, { col: A.fur, light: false, taper: 0, wfn: wf, jit: 0.04 });
    if (o.tip) inkFn(g, pts.slice(-Math.floor(pts.length * 0.4)), tw, { col: CK.Fu(o.tip), light: false, taper: 0, wfn: u => (o.fluffy ? 1.2 : 0.72) - 0.3 * u, jit: 0.04 });
    if (o.stripes) for (const u of [0.3, 0.46, 0.62, 0.78]) { const i = Math.floor(u * (pts.length - 1)), p = pts[i], q = pts[i + 1], ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2, r = tw * 0.5 * (1 - 0.4 * u); B(g, p[0] - Math.cos(ang) * r, p[1] - Math.sin(ang) * r, p[0], p[1] + 0.6, p[0] + Math.cos(ang) * r, p[1] + Math.sin(ang) * r, 2.2, o.stripes, { taper: 0.6 }); }
  }
  /** Pale muzzle (cat.js tabbyHead white part). */
  function muzzle(g, A, col, k = 1) {
    const fx = Math.sin(A.yaw) * 8;
    fill(g, cr([[fx - 15 * k, 6], [fx - 8 * k, 1.5], [fx, 3.5], [fx + 8 * k, 1.5], [fx + 15 * k, 6], [fx + 13 * k, 16], [fx, 21], [fx - 13 * k, 16]], true, 6), CK.Fu(col));
  }
  function tabbyStripes(g, A, col, o = {}) {
    const fx = Math.sin(A.yaw) * 8;
    if (o.forehead !== false) for (const dx of [-5.5, 0, 5.5]) B(g, fx + dx, -19, fx + dx * 1.1, -14, fx + dx * 0.8, -9.5, 2.6, col, { taper: 0.9 });
    if (o.cheeks !== false) for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) { const x0 = sd * 27 + fx * 0.3, y0 = k * 4.5; B(g, x0, y0, x0 - sd * 4, y0 + 0.4, x0 - sd * 8, y0 + 1.8, 2.2, col, { taper: 0.9 }); }
  }
  function bodyStripes(g, A, col) {
    g.save(); trace(g, A.torso); g.clip();
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const y = A.torsoTop + 11 + i * 11 * A.bh, x = sd * 21 * A.bw + A.yaw * 3; B(g, x, y, x - sd * 5, y + 1.5, x - sd * 8, y + 4.5, 2.8, col, { taper: 0.9 }); }
    g.restore();
  }
  const H = (fn, ...a) => g => fn(g, ...a);

  /* ---------- props ---------- */
  function whistle(g, x, y) { const b = cr([[x - 2, y - 1.6], [x + 6, y - 2.6], [x + 7.5, y], [x + 6, y + 2.6], [x - 2, y + 1.6]], true, 4); CK.shape(g, b, '#e2b04a', 0.6); fill(g, oval(x + 5.4, y, 1.4, 1.4, 0, 8), '#7a5420'); }
  function brush(g, x, y, ang, col) { g.save(); g.translate(x, y); g.rotate(ang); const st = [[-1.1, 3], [1.1, 3], [0.8, -16], [-0.8, -16]]; CK.shape(g, st, '#a86a3a', 0.55); const fer = [[-1.4, -16], [1.4, -16], [1.3, -19], [-1.3, -19]]; CK.shape(g, fer, '#c9ced4', 0.5); const tip = cr([[-1.6, -19], [1.6, -19], [0.4, -25.5], [-0.4, -25.5]], true, 4); CK.shape(g, tip, CK.P(col), 0.55); g.restore(); }
  function ladle(g, x, y, ang) { g.save(); g.translate(x, y); g.rotate(ang); line(g, [[0, 4], [0, -18]], 2.4 + CK.LW * 2, CK.S.ink); line(g, [[0, 4], [0, -18]], 2.4, '#d7dde2'); const bowl = cr([[-6, -18], [6, -18], [4.6, -24], [0, -26], [-4.6, -24]], true, 5); CK.shape(g, bowl, '#c9d1d8', 0.7); g.restore(); }
  function book(g, x, y, ang, col) { g.save(); g.translate(x, y); g.rotate(ang); const c = [[-7, -9], [7, -9], [7, 9], [-7, 9]]; CK.shape(g, c, CK.P(col), 0.7); fill(g, [[-5.5, -9], [5.5, -9], [5.5, -7.6], [-5.5, -7.6]], '#fff7e6'); line(g, [[-3, -3], [4, -3]], CK.LW * 0.4, '#e7b84a'); line(g, [[-3, 0], [4, 0]], CK.LW * 0.4, '#e7b84a'); g.restore(); }
  function spyglass(g, x, y, ang) { g.save(); g.translate(x, y); g.rotate(ang); const b1 = [[-3.4, -3], [8, -2.6], [8, 2.6], [-3.4, 3]]; CK.shape(g, b1, '#8c5b3b', 0.7); const b2 = [[8, -3.4], [16, -3.8], [16, 3.8], [8, 3.4]]; CK.shape(g, b2, '#e2b04a', 0.7); const l = oval(16.4, 0, 1.4, 3.8, 0, 12); fill(g, l, '#a8e0e3'); I(g, l, CK.LW * 0.5, { closed: true }); g.restore(); }

  /* ================================================================ 浪伯 */
  CAST.hb_lang = {
    id: 'hb_lang', name: '浪伯', group: 'harbor', role: '老渔夫 · 吹牛大王', bg: '#e9e2d4',
    note: '最高、微微驼背的灰虎斑。藏青毛线帽 + 米色麻花毛衣，缺口耳和白眉毛一眼认出。',
    pal: { fur: '#a3a9ae', deep: '#646b73', pale: '#eeebe4', earIn: '#d8a3a0', nose: '#b77477', iris0: '#e7e2a0', iris1: '#98a24a', rim: '#5c6a24' },
    bh: 1.07, bw: 1.02, lean: 0.05, seed: 1,
    headOpt: { ears: 'notch', cheek: 1.35 }, faceOpt: { whisk: true, bushy: true, browCol: '#f1efe9', browL: 1.25 },
    sleeve: '#efe4cc', cuff: '#d9cba9',
    exprs: ['drowsy', 'proud', 'happy', 'surprise', 'sad', 'talk'], expr0: 'drowsy',
    tail: (g, A) => catTail(g, A, { len: 1.1, stripes: '#5b626b' }),
    marks: (g, A) => { muzzle(g, A, '#eeebe4', 1.05); tabbyStripes(g, A, '#5b626b'); const fx = Math.sin(A.yaw) * 8; fill(g, cr([[fx - 6, 15], [fx + 6, 15], [fx + 3, 23], [fx, 25], [fx - 3, 23]], true, 5), '#f6f4ef'); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#efe4cc', hem: 0.25, pattern: (g2) => { for (const x of [-9, 0, 9]) { const p = []; for (let y = A.torsoTop + 6; y < -10; y += 1.5) p.push([x * A.bw + A.yaw * 6 + Math.sin(y * 0.7) * 1.6, y]); line(g2, p, 1.4, '#cdbf9f'); } for (let x = -24; x < 26; x += 2.4) line(g2, [[x, -16], [x, -8]], 0.9, rgba('#9b8a66', 0.5)); line(g2, [[-30, -16.5], [30, -16.5]], 1, rgba('#9b8a66', 0.6)); } });
      const rn = CK.round(cr([[-11, A.torsoTop - 2], [0, A.torsoTop + 1], [11, A.torsoTop - 2], [11.5, A.torsoTop + 3.5], [0, A.torsoTop + 6.5], [-11.5, A.torsoTop + 3.5]], true, 5)); CK.shape(g, rn, CK.P('#e2d5b8'), 0.8);
      line(g, [[-8, A.torsoTop + 2], [3, A.torsoTop + 16]], CK.LW * 0.5, '#8a6a3e');
      whistle(g, 3 + A.yaw * 6, A.torsoTop + 17);
    },
    headwear: (g, A) => {
      const cap = CK.round(cr([[-21, -12], [-19.5, -21], [-9, -28.5], [6, -29], [18, -23], [22, -12]], false, 7).concat([[22.5, -9], [-21.5, -9]]));
      CK.shape(g, cap, CK.P('#2c4166'));
      g.save(); trace(g, cap); g.clip(); for (let x = -20; x < 22; x += 3.2) line(g, [[x, -27], [x + 1, -12]], 0.8, rgba('#000000', 0.18)); g.restore();
      const cuff = CK.round(cr([[-22.5, -15.5], [0, -18.5], [23, -15.5], [23.5, -9], [0, -11.5], [-23, -9]], true, 6)); CK.shape(g, cuff, CK.P('#3a5584'));
      g.save(); trace(g, cuff); g.clip(); for (let x = -22; x < 24; x += 2.6) line(g, [[x, -16], [x, -4]], 0.9, rgba('#000000', 0.2)); g.restore();
      const pom = oval(-3, -30, 3.2, 2.4, 0, 12); CK.shape(g, pom, CK.P('#c0603e'), 0.6);
    },
    act: A => { A.P.pawN = [30, -76 + Math.sin(A.t * 5) * 3]; A.P.midN = [30, -55]; A.P.pawF = [-6, -40]; A.P.midF = [-14, -48]; A.E = CK.EXPR.proud; A.P.marks.push('spark'); },
  };

  /* ================================================================ 颜颜 */
  CAST.hb_yan = {
    id: 'hb_yan', name: '颜颜', group: 'harbor', role: '画家 · 害羞', bg: '#ece6ef',
    note: '最纤细的重点色（暹罗式）猫，折耳贴着头。梅子色贝雷帽 + 鼠尾草绿罩衫，衣摆蹭着颜料点。',
    pal: { fur: '#f4ede6', deep: '#c7b8b1', pale: '#fbf6f1', earIn: '#e7b3bf', nose: '#c98293', iris0: '#cfe3ff', iris1: '#6b8fd6', rim: '#3d5a99' },
    bw: 0.88, bh: 0.96, seed: 2,
    headOpt: { ears: 'fold', earFur: '#a998ad', cheek: 0.8 }, eyeC: { lashes: true }, faceOpt: { whisk: true },
    sleeve: '#a9c4a1', cuff: '#86a37f', pawCol: '#a998ad',
    exprs: ['drowsy', 'shy', 'happy', 'surprise', 'sad', 'focus'], expr0: 'drowsy',
    tail: (g, A) => catTail(g, A, { len: 1, fluffy: true, w: 7.6, tip: '#a998ad' }),
    marks: (g, A) => { const fx = Math.sin(A.yaw) * 8; const gr = g.createRadialGradient(fx, 10, 2, fx, 10, 18); gr.addColorStop(0, CK.Fu('#a998ad')); gr.addColorStop(0.55, rgba(CK.Fu('#a998ad'), 0.55)); gr.addColorStop(1, rgba('#a998ad', 0)); g.fillStyle = gr; g.beginPath(); g.ellipse(fx, 11, 19, 14, 0, 0, TAU); g.fill(); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#a9c4a1', hem: 0.9, flare: 1.2, pattern: g2 => { const dots = [[-14, -20, '#ff8a6b'], [-9, -9, '#ffcf5a'], [10, -14, '#6fb2ff'], [14, -6, '#d78bff'], [4, -24, '#ff8a6b']]; for (const [x, y, c] of dots) fill(g2, cr([[x - 2.4, y], [x, y - 2], [x + 2.6, y - 0.4], [x + 1.4, y + 2.2], [x - 1.6, y + 1.8]], true, 4), CK.P(c)); } });
      const pk = cr([[-15, -30], [-6, -30], [-6.5, -21], [-14.5, -21]], true, 3); CK.shape(g, pk, CK.P('#86a37f'), 0.6);
      brush(g, -10, -30, -0.15, '#ff8a6b');
      const col = CK.round(cr([[-11, A.torsoTop - 1], [0, A.torsoTop + 5], [11, A.torsoTop - 1], [8, A.torsoTop + 3], [0, A.torsoTop + 8], [-8, A.torsoTop + 3]], true, 5)); CK.shape(g, col, '#fbf6f1', 0.7);
    },
    hold: (g, A, p) => { if (A.o.pose === 'walk') return; brush(g, p[0] + 1, p[1] - 2, 0.5, '#7b3a63'); },
    headwear: (g, A) => {
      const b = CK.round(oval(-2, -21, 21, 7.5, -0.18, 30)); CK.shape(g, b, CK.P('#7b3a63'));
      g.save(); trace(g, b); g.clip(); g.fillStyle = rgba('#000000', 0.18); g.beginPath(); g.ellipse(6, -16, 20, 6, -0.18, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(-10, -25, 7, 2.2, -0.2, 0, TAU); g.fill(); g.restore();
      line(g, [[-3, -28], [-1.5, -32]], CK.LW * 1.6, CK.S.ink); line(g, [[-3, -28], [-1.5, -32]], CK.LW * 0.8, CK.P('#7b3a63'));
    },
    act: A => { A.P.pawN = [26, -62 + Math.sin(A.t * 3) * 4]; A.P.midN = [26, -46]; A.E = CK.EXPR.focus; },
  };

  /* ================================================================ 酥饼 */
  CAST.hb_su = {
    id: 'hb_su', name: '酥饼', group: 'harbor', role: '学徒厨师 · 贪吃', bg: '#f6e7d2',
    note: '最圆的橘白猫：宽身、圆耳、短尾。高高的厨师帽 + 番茄红领巾 + 白围裙，手里总有汤勺。',
    pal: { fur: '#f2a95f', deep: '#c07332', pale: '#fff8ee', earIn: '#f2a39a', nose: '#d96f6c', iris0: '#ffe3a8', iris1: '#b9773a', rim: '#7a4a1c' },
    bw: 1.34, bh: 0.94, torso: { belly: 3.5 }, seed: 3,
    headOpt: { ears: 'round', cheek: 1.5, w: 1.06 }, faceOpt: { whisk: true },
    sleeve: '#f4c94e', cuff: '#ffffff',
    exprs: ['happy', 'hungry', 'surprise', 'sad', 'talk', 'sleepy'], expr0: 'happy',
    tail: (g, A) => catTail(g, A, { len: 0.62, w: 8.4, curl: false, stripes: '#d17e38' }),
    marks: (g, A) => { muzzle(g, A, '#fff8ee', 1.1); const fx = Math.sin(A.yaw) * 8; fill(g, cr([[fx - 3, -20], [fx + 3, -20], [fx + 5, 4], [fx - 5, 4]], true, 4), CK.Fu('#fff8ee')); tabbyStripes(g, A, '#d17e38', { forehead: false }); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#f4c94e', hem: 0.15, grow: 1.05 });
      const ap = CK.round(cr([[-13, A.torsoTop + 10], [13, A.torsoTop + 10], [16, -24], [17, -6], [0, -3.5], [-17, -6], [-16, -24]].map(([x, y]) => [x * A.bw * 0.95 + A.yaw * 5, y]), true, 6)); CK.shape(g, ap, CK.P('#ffffff'), 0.9);
      g.save(); trace(g, ap); g.clip(); g.fillStyle = rgba('#c9b9a3', 0.45); g.beginPath(); g.ellipse(18, -18, 12, 18, 0, 0, TAU); g.fill(); g.restore();
      const pk = cr([[-6, -24], [8, -24], [7.5, -15], [-5.5, -15]].map(([x, y]) => [x + A.yaw * 5, y]), true, 3); CK.shape(g, pk, CK.P('#ffffff'), 0.6);
      Rig.kerchief(g, A, '#e0483c', { dots: true });
    },
    hold: (g, A, p) => { if (A.o.pose === 'walk' || A.o.pose === 'wow') return; ladle(g, p[0] + 1, p[1] - 1, 0.35); },
    headwear: (g, A) => {
      const band = CK.round(cr([[-17, -17], [0, -19.5], [17, -17], [17.5, -9.5], [0, -12], [-17.5, -9.5]], true, 6));
      const puff = CK.round(cr([[-16, -17], [-22, -26], [-17, -37], [-6, -41], [5, -42], [16, -37], [21, -27], [16, -17]], true, 6));
      CK.shape(g, puff, CK.P('#ffffff')); g.save(); trace(g, puff); g.clip(); g.fillStyle = rgba('#c9b9a3', 0.5); g.beginPath(); g.ellipse(14, -26, 9, 14, 0, 0, TAU); g.fill(); for (const x of [-7, 4]) B(g, x, -38, x + 1, -30, x + 0.5, -20, CK.LW * 0.45, rgba(CK.S.ink, 0.45)); g.restore();
      CK.shape(g, band, CK.P('#ffffff'));
    },
    act: A => { A.P.pawN = [14, -62 + Math.abs(Math.sin(A.t * 6)) * -4]; A.P.midN = [24, -48]; A.E = CK.EXPR.hungry; },
  };

  /* ================================================================ 页先生 */
  CAST.hb_ye = {
    id: 'hb_ye', name: '页先生', group: 'harbor', role: '灯塔看守 · 书虫', bg: '#dfe6e1',
    note: '瘦高的黑白燕尾服猫，耳朵最尖最长。圆眼镜 + 一条拖到膝盖的芥末黄长围巾 + 墨绿马甲，夹着书。',
    pal: { fur: '#3a3942', deep: '#1a1920', pale: '#f4f1ea', earIn: '#b98a92', nose: '#c78b93', iris0: '#d9f2a6', iris1: '#5ea456', rim: '#2e5a28' },
    bw: 0.86, bh: 1.06, seed: 4,
    headOpt: { ears: 'tall', cheek: 0.7 }, faceOpt: { whisk: true, whiskCol: '#f4eee4', browCol: '#cfc8d6' },
    sleeve: '#f4f1ea', cuff: '#d9d3c8',
    exprs: ['drowsy', 'think', 'happy', 'surprise', 'sad', 'smug'], expr0: 'drowsy',
    tail: (g, A) => catTail(g, A, { len: 1.12, w: 6.6 }),
    marks: (g, A) => { muzzle(g, A, '#f4f1ea', 0.95); const fx = Math.sin(A.yaw) * 8; fill(g, cr([[fx - 2.4, -4], [fx + 2.4, -4], [fx + 4, 4], [fx - 4, 4]], true, 4), CK.Fu('#f4f1ea')); g.fillStyle = 'rgba(160,170,200,0.28)'; g.beginPath(); g.ellipse(-12, -13, 8, 4, -0.5, 0, TAU); g.fill(); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#f4f1ea', hem: 0, grow: 1.03 });
      const v = CK.round(cr([[-13, A.torsoTop + 2], [-3, A.torsoTop + 2], [2 + A.yaw * 8, -36], [9, A.torsoTop + 2], [14, A.torsoTop + 3], [18, -30], [17, -11], [0, -9], [-17, -11], [-18, -30]].map(([x, y]) => [x * A.bw, y]), true, 5)); CK.shape(g, v, CK.P('#3f6b55'), 0.9);
      for (const by of [-30, -23, -16]) { const b = oval(2 + A.yaw * 8, by, 1.4, 1.4, 0, 8); CK.shape(g, b, CK.P('#e7b84a'), 0.4); }
      Rig.kerchief(g, A, '#e7b84a', { long: 44 });
      g.save(); const x = 2 + A.yaw * 8 + 4; for (const y of [A.torsoTop + 14, A.torsoTop + 22, A.torsoTop + 30]) { line(g, [[x + 1.4, y], [x + 7.6, y + 0.4]], 1.6, CK.P('#b5492f')); } g.restore();
    },
    hold: (g, A, p) => { if (A.o.pose === 'walk') return; book(g, p[0] - 1, p[1] - 6, -0.2, '#b5492f'); },
    headwear: (g, A) => Rig.glasses(g, A, { col: '#c8962e', r: 7.6 }),
    act: A => { A.P.pawN = [14, -58]; A.P.midN = [22, -46]; A.P.pawF = [6, -56]; A.P.midF = [-8, -48]; A.E = CK.EXPR.think; },
  };

  /* ================================================================ 小帆 */
  CAST.hb_fan = {
    id: 'hb_fan', name: '小帆', group: 'harbor', role: '小水手 · 调皮鬼', bg: '#e1ebf3',
    note: '最小的棕虎斑小猫：大头、大耳、短身子。歪戴的水手帽 + 海魂衫 + 红领巾，脸上贴着创可贴。',
    pal: { fur: '#bf8f61', deep: '#86603a', pale: '#f8eddd', earIn: '#f0a9a0', nose: '#d77874', iris0: '#fff0a0', iris1: '#e0a22c', rim: '#8a5a12' },
    size: 0.8, hk: 1.14, bh: 0.84, bw: 0.92, seed: 5,
    headOpt: { ears: 'big', cheek: 0.9 }, faceOpt: { whisk: true },
    sleeve: '#f8f8fb', cuff: '#2c4a7a',
    exprs: ['happy', 'smug', 'surprise', 'sad', 'talk', 'wow'], expr0: 'happy',
    tail: (g, A) => catTail(g, A, { len: 0.92, w: 6.2, stripes: '#7f5934' }),
    marks: (g, A) => { muzzle(g, A, '#f8eddd', 0.95); tabbyStripes(g, A, '#7f5934'); const fx = Math.sin(A.yaw) * 8; const pl = [[fx + 9, 9], [fx + 17, 6.5], [fx + 18.5, 10], [fx + 10.5, 12.5]]; fill(g, pl, '#f1d3a9'); I(g, pl, CK.LW * 0.45, { closed: true, jit: 0 }); for (const d of [[13, 9], [15, 8.4]]) fill(g, oval(fx + d[0], d[1] + 0.8, 0.5, 0.5, 0, 6), '#c9a477'); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#f8f8fb', hem: 0.1, stripes: { col: '#2c4a7a', gap: 5.6, w: 2.4 } });
      Rig.kerchief(g, A, '#e0483c');
    },
    hold: (g, A, p) => { if (A.o.pose !== 'act') return; spyglass(g, p[0] - 2, p[1] + 1, -0.25); },
    headwear: (g, A) => {
      g.save(); g.translate(4, -18); g.rotate(0.26);
      const crown = CK.round(cr([[-15, 0], [-13, -8], [0, -11], [13, -8], [15, 0]], false, 6).concat([[14, 2], [-14, 2]])); CK.shape(g, crown, CK.P('#ffffff'));
      const band = [[-15.5, -1], [15.5, -1], [15, 4], [-15, 4]]; CK.shape(g, band, CK.P('#2c4a7a'), 0.8);
      const brim = CK.round(cr([[-12, 4], [0, 9], [12, 4], [10, 6.5], [0, 7.5], [-10, 6.5]], true, 5)); CK.shape(g, brim, '#20283a', 0.7);
      const anc = oval(0, -5, 2.2, 2.2, 0, 10); CK.shape(g, anc, CK.P('#e7b84a'), 0.5);
      g.restore();
    },
    act: A => { A.P.pawN = [18, -78]; A.P.midN = [26, -58]; A.P.pawF = [10, -76]; A.P.midF = [-6, -56]; A.E = CK.EXPR.focus; },
  };

  return { catTail, muzzle, tabbyStripes, bodyStripes, whistle, brush, ladle, book, spyglass, H };
})();
