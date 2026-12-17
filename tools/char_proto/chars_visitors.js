'use strict';
// AquaWorld · 角色画风统一原型 — 水族馆观众: 10 original visitor types on the same rig.
// Built to read at 40–60 px on a phone: one big silhouette idea each (balloon, cap, ears, spikes, sunhat…),
// a 2-colour outfit, and the shared reactions: wow / heart / photo / point.
const CV = (() => {
  const { TAU, cr, oval, trace, fill, line, mix, rgba, I, B } = CK;
  const sh = (g, pts, col, w, o) => CK.shape(g, pts, col, w, o);
  const V = (id, o) => { CAST[id] = Object.assign({ id, group: 'visitor', exprs: ['neutral', 'happy', 'wow', 'love', 'photo', 'point'], expr0: 'neutral' }, o); };

  function rabbitEars(g, A, o = {}) {
    const droop = (A.E.ear || 0);
    for (const side of [-1, 1]) {
      const flop = o.flop && side > 0 ? 1 : 0;
      g.save(); g.translate(side * 8 + A.yaw * 2, -16); g.rotate(side * (0.14 + droop * 0.4) + flop * 1.25);
      const e = CK.round(cr([[-5, 2], [-6.5, -14], [-4, -28], [0, -31], [4, -28], [6.5, -14], [5, 2]], true, 6)); fill(g, e, A.fur);
      fill(g, cr([[-2.6, 0], [-3.6, -13], [-2, -25], [0, -27], [2, -25], [3.6, -13], [2.6, 0]], true, 5), A.pal.earIn);
      I(g, e, CK.LW, { closed: true }); g.restore();
    }
  }
  function backpack(g, A, col, o = {}) {
    const x0 = -20 * A.bw + A.yaw * 2, top = A.torsoTop + 6;
    const bp = CK.round(cr([[x0 - 4, top], [x0 + 10, top - 2], [x0 + 12, -16], [x0 - 2, -14], [x0 - 7, -22]], true, 5)); sh(g, bp, CK.P(col));
    const fl = cr([[x0 - 4, top + 1], [x0 + 10, top - 1], [x0 + 9, top + 9], [x0 - 4, top + 10]], true, 4); sh(g, fl, mix(CK.P(col), '#000000', 0.15), 0.7);
    if (o.roll) { const r = oval(x0 + 3, top - 4, 9, 3.4, -0.1, 16); sh(g, r, CK.P(o.roll), 0.7); }
  }
  function strap(g, A, col) { line(g, [[-10 * A.bw, A.torsoTop + 1], [-6 * A.bw + A.yaw * 4, -22]], 3 + CK.LW * 1.6, CK.S.ink); line(g, [[-10 * A.bw, A.torsoTop + 1], [-6 * A.bw + A.yaw * 4, -22]], 3, CK.P(col)); }
  function iceCream(g, x, y, col) { const c = [[x - 3.4, y - 4], [x + 3.4, y - 4], [x, y + 6]]; sh(g, c, CK.P('#e7b06a'), 0.6); line(g, [[x - 2, y - 2], [x + 1.5, y + 2]], CK.LW * 0.3, '#a8743a'); const s = cr([[x - 4.4, y - 4], [x - 4, y - 8.5], [x, y - 10.5], [x + 4, y - 8.5], [x + 4.4, y - 4]], true, 5); sh(g, s, CK.P(col), 0.7); fill(g, oval(x - 1.4, y - 8, 1.2, 0.8, 0, 8), 'rgba(255,255,255,0.7)'); }
  function heldBalloon(g, A, col) {
    const p = A.P.pawF || A.P.pawN;
    CK.balloon(g, p[0] - 8, p[1] - 44, CK.P(col), A.t, 1.05, p[0], p[1] - 2);
  }

  /* 1 ── 气球小猫 (calico kitten) */
  V('vis_kitten', {
    name: '气球小猫', role: '小学生 · 第一次来', bg: '#f6e4e8',
    note: '三花小猫，大头小身子。粉色背带裙 + 永远牵着的气球——远远看就是“一个气球在走”。',
    pal: { fur: '#fcf6ea', deep: '#d0bea6', pale: '#fffaf1', earIn: '#f3a69c', nose: '#dc6d70', iris0: '#ffe39a', iris1: '#dd8a2c', rim: '#97521a' },
    size: 0.72, hk: 1.16, bh: 0.82, bw: 0.9, seed: 21, sleeve: '#fcf6ea',
    headOpt: { ears: 'big', cheek: 0.8 }, faceOpt: { whisk: true },
    tail: (g, A) => CH.catTail(g, A, { len: 0.9, w: 6, tip: '#e8913f' }),
    marks: (g, A) => { fill(g, cr([[-30, -26], [-4, -24], [-6, -12], [-14, -3], [-30, -1]], true, 6), CK.Fu('#3a3134')); fill(g, cr([[6, -26], [30, -24], [30, 1], [17, -2], [10, -12]], true, 6), CK.Fu('#e8913f')); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#ff9fb2', hem: 0.75, flare: 1.2 });
      for (const sd of [-1, 1]) line(g, [[sd * 8 + A.yaw * 4, A.torsoTop + 1], [sd * 6 + A.yaw * 5, A.torsoTop + 14]], 2.4, CK.P('#ff7f98'));
      const pk = oval(4 + A.yaw * 6, -22, 4, 3, 0, 12); sh(g, pk, CK.P('#ffffff'), 0.5);
    },
    fx: (g, A) => heldBalloon(g, A, '#ff6b6b'),
  });

  /* 2 ── 海豹爷爷 */
  V('vis_seal', {
    name: '海豹爷爷', role: '退休老水手 · 每周都来', bg: '#e3e9ee',
    note: '圆滚滚的灰斑海豹，白胡子、鸭舌帽、芥末色毛背心、短拐杖。没有腿——鳍状脚一扭一扭地走。',
    pal: { fur: '#9ba6b0', deep: '#66727e', pale: '#dfe5ea', nose: '#2a2e34', iris0: '#e8e2c8', iris1: '#6a6a48', rim: '#3a3a20' },
    bw: 1.32, bh: 0.9, torso: { belly: 3 }, seed: 22, hand: 'flipper', sleeve: '#cfd9e2', bellyCol: '#dfe5ea',
    faceOpt: { nose: 'bear', whisk: true, whiskCol: '#ffffff', whiskL: 1.2, noseY: 5, bushy: true, browCol: '#ffffff' },
    legs: (g, A) => { for (const [i, f] of [[0, A.feet[0]], [1, A.feet[1]]]) { const p = CK.round(cr([[f[0] - 6, f[1]], [f[0] - 3, f[1] - 6], [f[0] + 4, f[1] - 5], [f[0] + 9, f[1] - 1], [f[0] + 8, f[1] + 0.5]], true, 5)); sh(g, p, i ? '#7f8a95' : '#6b7682', 0.9); } },
    body: (g, A) => {
      Rig.top(g, A, { col: '#cfd9e2', hem: 0.1 });
      const v = CK.round(cr([[-14, A.torsoTop + 2], [-4, A.torsoTop + 2], [3 + A.yaw * 8, -34], [10, A.torsoTop + 2], [16, A.torsoTop + 4], [21, -30], [19, -12], [0, -9], [-19, -12], [-21, -30]].map(([x, y]) => [x * A.bw * 0.95, y]), true, 5)); sh(g, v, CK.P('#d9a640'), 0.9);
      g.save(); trace(g, v); g.clip(); for (let y = A.torsoTop; y < 0; y += 4) for (let x = -30; x < 30; x += 4) line(g, [[x, y], [x + 2, y + 2], [x + 4, y]], 0.7, rgba('#8a6420', 0.4)); g.restore();
      const b = oval(3 + A.yaw * 8, -28, 1.4, 1.4, 0, 8); sh(g, b, '#7a5420', 0.4); const b2 = oval(3 + A.yaw * 8, -20, 1.4, 1.4, 0, 8); sh(g, b2, '#7a5420', 0.4);
    },
    head: (g, A) => {
      Rig.roundHead(g, A, { w: 1.1, h: 0.96, muzzle: { col: '#e8edf1', rx: 13, ry: 8, y: 11 } });
      const fx = Math.sin(A.yaw) * 7 + 1;
      for (const [x, y] of [[-14, -10], [-8, -15], [12, -14], [17, -6]]) fill(g, oval(x, y, 1.6, 1.3, 0, 8), rgba('#66727e', 0.6));
      const ms = CK.round(cr([[fx - 12, 10], [fx - 4, 8], [fx, 10], [fx + 4, 8], [fx + 12, 10], [fx + 9, 14], [fx, 12.5], [fx - 9, 14]], true, 5)); sh(g, ms, '#ffffff', 0.6);
      const n = A.faceInfo.nose; const nose = cr([[n[0] - 3, n[1] - 1], [n[0] + 3, n[1] - 1], [n[0], n[1] + 2]], true, 5); sh(g, nose, '#2a2e34', 0.4);
      g.save(); g.translate(1, -14); g.rotate(-0.06);
      const cap = CK.round(cr([[-21, 2], [-19, -6], [-6, -11], [10, -10], [20, -4], [21, 2]], true, 6)); sh(g, cap, CK.P('#8a6a4a'));
      g.save(); trace(g, cap); g.clip(); for (let x = -22; x < 22; x += 3) line(g, [[x, -12], [x + 3, 3]], 0.7, rgba('#4a3420', 0.35)); g.restore();
      const brim = CK.round(cr([[8, 0], [22, -1], [29, 3], [22, 5], [8, 4]], true, 5)); sh(g, brim, CK.P('#6e523a'), 0.8);
      g.restore();
    },
    hold: (g, A, p) => { if (A.o.pose !== 'stand' && A.o.pose !== 'walk') return; const c = cr([[p[0] + 4, p[1] - 3], [p[0] + 6, p[1] + 14], [p[0] + 7, -1]], false, 5); line(g, c, 2.6 + CK.LW * 2, CK.S.ink); line(g, c, 2.6, CK.P('#a8743a')); },
  });

  /* 3 ── 企鹅学生 */
  V('vis_penguin', {
    name: '企鹅学生', role: '春游的小学生 · 成群结队', bg: '#e3ecf5',
    note: '矮矮的小企鹅：白脸、橙嘴、黄色小黄帽 + 红书包。总是三四只排成一队出现。',
    pal: { fur: '#2e3a4c', deep: '#18202c', pale: '#f6f6f2', iris0: '#d9ecff', iris1: '#4a7ab8', rim: '#1f3f6a' },
    size: 0.7, hk: 1.12, bh: 0.86, bw: 1.02, seed: 23, hand: 'flipper', sleeve: '#2e3a4c', bellyCol: '#f6f6f2', lidCol: '#f6f6f2',
    faceOpt: { nose: 'beak', whisk: false, sep: 0.44 },
    legs: (g, A) => { for (const f of A.feet) CT.webFoot(g, f[0] - 1, f[1], CK.P('#f2a63a')); },
    back: (g, A) => backpack(g, A, '#e0483c'),
    body: (g, A) => { strap(g, A, '#b8323a'); },
    head: (g, A) => {
      Rig.roundHead(g, A, { w: 1.02, h: 1.0, jaw: 1.04 });
      g.save(); trace(g, A.headPts); g.clip();
      const fx = Math.sin(A.yaw) * 7;
      const mask = cr([[fx, -4], [fx + 8, -12], [fx + 19, -9], [fx + 22, 4], [fx + 16, 16], [fx, 20], [fx - 16, 16], [fx - 22, 4], [fx - 19, -9], [fx - 8, -12]], true, 6);
      fill(g, mask, CK.Fu('#f6f6f2')); g.fillStyle = rgba('#b9c3cc', 0.5); g.beginPath(); g.ellipse(fx + 12, 14, 12, 7, 0, 0, TAU); g.fill();
      g.restore(); I(g, A.headPts, CK.LW, { closed: true });
      A.faceInfo = CK.face(g, A.E, Object.assign({ fur: '#f6f6f2' }, A.pal, { lid: '#f6f6f2' }), A.yaw, A.P.look, A.blink, 22, A.spec.faceOpt);
      CT.beak(g, A, { len: 9, h: 5, col: '#f2a63a' });
      const hat = CK.round(cr([[-19, -10], [-16, -21], [0, -27], [16, -21], [19, -10]], false, 6).concat([[20, -7], [-20, -7]])); sh(g, hat, CK.P('#ffd23a'));
      const brim = CK.round(cr([[-23, -9], [0, -5], [24, -9], [23, -5], [0, -1.5], [-22, -5]], true, 5)); sh(g, brim, CK.P('#f4be1a'), 0.85);
      fill(g, oval(0, -24, 2, 1.4, 0, 8), '#e0483c');
    },
  });

  /* 4 ── 狐狸情侣 (two) */
  const foxPal = { fur: '#ee8a3e', deep: '#b8601f', pale: '#fff4e6', earIn: '#3a2a22', nose: '#2a1e1a', iris0: '#fff0b0', iris1: '#c88a1a', rim: '#7a4a0a' };
  const foxMarks = (g, A) => { const fx = Math.sin(A.yaw) * 8; fill(g, cr([[fx - 26, 2], [fx - 12, 4], [fx, 9], [fx + 12, 4], [fx + 26, 2], [fx + 18, 15], [fx, 21], [fx - 18, 15]], true, 6), CK.Fu('#fff4e6')); };
  const foxTail = (g, A) => { const pts = cr([[-12 * A.bw, -16], [-26, -14], [-36, -22], [-38, -34]], false, 6), wf = u => 0.6 + 1.1 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.85); I(g, pts, 9 + CK.LW * 2, { light: false, taper: 0, wfn: wf }); Cat.kit.ink(g, pts, 9, { col: A.fur, light: false, taper: 0, wfn: wf }); Cat.kit.ink(g, pts.slice(-8), 9, { col: CK.Fu('#fff4e6'), light: false, taper: 0, wfn: u => 1.2 - 0.9 * u }); };
  V('vis_fox_a', {
    name: '狐狸情侣·阿橙', role: '约会中 · 男生', bg: '#f5e6d6',
    note: '一对狐狸。阿橙：深色耳尖 + 白胸口，青色围巾配米色针织背心，大尾巴带白尖。',
    pal: foxPal, bw: 0.94, bh: 1.02, seed: 24, sleeve: '#f1e6d0', cuff: '#d9cba9',
    headOpt: { ears: 'tall', earTip: '#3a2a22', cheek: 1.6 }, faceOpt: { whisk: false, nose: 'cat' }, eyeC: { nose: '#2a1e1a' },
    tail: foxTail, marks: foxMarks,
    body: (g, A) => { Rig.top(g, A, { col: '#f1e6d0' }); const v = CK.round(cr([[-13, A.torsoTop + 4], [13, A.torsoTop + 4], [17, -26], [15, -12], [-15, -12], [-17, -26]].map(([x, y]) => [x * A.bw, y]), true, 5)); sh(g, v, CK.P('#c9a46a'), 0.85); g.save(); trace(g, v); g.clip(); for (let x = -16; x < 18; x += 4) line(g, [[x, A.torsoTop], [x + 0.5, -10]], 0.8, rgba('#7a5a2a', 0.45)); g.restore(); Rig.kerchief(g, A, '#3f9fa4', { long: 22 }); },
  });
  V('vis_fox_b', {
    name: '狐狸情侣·小柚', role: '约会中 · 女生', bg: '#f5e6d6',
    note: '小柚：宽檐草帽 + 柠檬黄连衣裙，和阿橙同色系的青色缎带——两只站一起就是一对。',
    pal: foxPal, bw: 0.88, bh: 0.98, seed: 25, sleeve: '#ffe07a', eyeC: { lashes: true, nose: '#2a1e1a' },
    headOpt: { ears: 'tall', earTip: '#3a2a22', cheek: 1.4 }, faceOpt: { whisk: false, nose: 'cat' },
    tail: foxTail, marks: foxMarks,
    body: (g, A) => { Rig.top(g, A, { col: '#ffe07a', hem: 0.95, flare: 1.4, pattern: g2 => { for (const [x, y] of [[-12, -20], [-4, -10], [8, -16], [14, -6], [0, -26], [-14, -6]]) fill(g2, oval(x, y, 1.5, 1.5, 0, 8), 'rgba(255,255,255,0.8)'); } }); },
    headwear: (g, A) => {
      g.save(); g.translate(-1, -16); g.rotate(-0.1);
      const brim = CK.round(oval(0, 0, 31, 7.5, 0, 34)); sh(g, brim, CK.P('#ecd39a'));
      const crown = CK.round(cr([[-13, 0], [-12, -9], [0, -13], [12, -9], [13, 0]], false, 6).concat([[13, 1.5], [-13, 1.5]])); sh(g, crown, CK.P('#ecd39a'));
      const band = [[-13, -3.4], [13, -3.4], [13, 0.6], [-13, 0.6]]; sh(g, band, CK.P('#3f9fa4'), 0.6);
      g.save(); trace(g, brim); g.clip(); for (let i = 0; i < 3; i++) line(g, oval(0, 0, 18 + i * 5, 4.5 + i * 1.1, 0, 30).slice(0, 16), 0.6, rgba('#8a6a32', 0.4)); g.restore();
      g.restore();
    },
  });

  /* 5 ── 兔子摄影师 */
  V('vis_bunny', {
    name: '兔子摄影师', role: '鱼类摄影爱好者', bg: '#e6eef0',
    note: '奶油色垂耳兔（一只耳朵耷拉），青色渔夫帽 + 条纹衫，胸前永远挂着相机，“拍照”反应是她的招牌。',
    pal: { fur: '#f6efe4', deep: '#d4c6b4', pale: '#fffaf2', earIn: '#f6c3cf', nose: '#e8888f', iris0: '#e0d0ff', iris1: '#7a5ac8', rim: '#3a2a78' },
    bw: 0.92, bh: 0.96, seed: 26, sleeve: '#ffffff', camCol: '#2f6f86',
    faceOpt: { nose: 'cat', whisk: true, mouthW: 0.9 },
    tail: (g, A) => { const t2 = oval(-16 * A.bw, -20, 5, 4.6, 0, 14); CK.shape(g, t2, A.fur, 0.8); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#ffffff', stripes: { col: '#5fb3c4', gap: 5, w: 2 } });
      if (!A.P.camera) { line(g, [[-9 * A.bw, A.torsoTop + 2], [3 + A.yaw * 6, A.torsoTop + 18], [12 * A.bw, A.torsoTop + 2]], CK.LW * 0.7, '#3a2a28'); CK.camera(g, 3 + A.yaw * 6, A.torsoTop + 21, 0.62, CK.P('#2f6f86'), 0); }
    },
    head: (g, A) => {
      Rig.roundHead(g, Object.assign(A, { spec: Object.assign({}, A.spec, { hatBack: (g2, A2) => rabbitEars(g2, A2, { flop: true }) }) }), { w: 1.02, h: 0.98, muzzle: { col: '#fffaf2', rx: 12, ry: 8, y: 11 } });
      const n = A.faceInfo.nose; fill(g, oval(n[0], n[1] + 4, 1.8, 1.2, 0, 8), '#ffffff');
      g.save(); g.translate(0, -16);
      const crown = CK.round(cr([[-16, 2], [-14, -8], [0, -12], [14, -8], [16, 2]], false, 6).concat([[16, 3], [-16, 3]])); sh(g, crown, CK.P('#5fb3c4'));
      const brim = CK.round(cr([[-24, 3], [-16, 0], [0, 1], [16, 0], [24, 3], [20, 8], [0, 7], [-20, 8]], true, 6)); sh(g, brim, CK.P('#4a9aac'), 0.85);
      g.save(); trace(g, brim); g.clip(); line(g, cr([[-22, 5], [0, 4.5], [22, 5]], false, 6), 0.7, rgba('#ffffff', 0.6)); g.restore();
      g.restore();
    },
  });

  /* 6 ── 刺猬小孩 */
  V('vis_hedgehog', {
    name: '刺猬小孩', role: '跟着爸妈来 · 拿着冰淇淋', bg: '#efe6da',
    note: '最小的观众：圆圆的栗色刺猬，刺从头顶一直披到背后。蓝色背带裤 + 一支粉色冰淇淋。',
    pal: { fur: '#f1dfc4', deep: '#c9ad86', pale: '#fff6e6', earIn: '#e8b0a0', nose: '#2a2020', iris0: '#ffe3b0', iris1: '#9a6a2a', rim: '#5a3a0a' },
    size: 0.66, hk: 1.18, bh: 0.8, bw: 1.0, seed: 27, sleeve: '#f1dfc4',
    faceOpt: { nose: 'bear', noseY: 4.4, whisk: false },
    back: (g, A) => {
      const sp = []; const n = 14; for (let i = 0; i <= n; i++) { const a = Math.PI * (0.55 + i / n * 0.95), r = i % 2 ? 26 : 34; sp.push([Math.cos(a) * r * 0.9 - 4, A.torsoTop + 4 + Math.sin(a) * r * 0.9 * -1 + 26]); }
      const spk = cr(sp.concat([[-2, -14], [-6, A.torsoTop + 10]]), true, 2); sh(g, spk, CK.Fu('#8a5a3a'));
      g.save(); trace(g, spk); g.clip(); g.fillStyle = rgba('#4a2a1a', 0.35); g.beginPath(); g.ellipse(-14, -14, 20, 14, 0, 0, TAU); g.fill(); g.restore();
    },
    body: (g, A) => {
      const ov = CK.round(cr([[-13, -40], [13, -40], [16, -26], [17, -12], [0, -9], [-17, -12], [-16, -26]].map(([x, y]) => [x * A.bw + A.yaw * 4, -12 + (y + 12) * A.bh]), true, 5)); sh(g, ov, CK.P('#5f8fd0'), 0.9);
      for (const sd of [-1, 1]) { line(g, [[sd * 7 + A.yaw * 4, A.torsoTop + 1], [sd * 8 + A.yaw * 4, -12 + (-38 + 12) * A.bh]], 2.6 + CK.LW * 1.4, CK.S.ink); line(g, [[sd * 7 + A.yaw * 4, A.torsoTop + 1], [sd * 8 + A.yaw * 4, -12 + (-38 + 12) * A.bh]], 2.6, CK.P('#5f8fd0')); fill(g, oval(sd * 8 + A.yaw * 4, -12 + (-37 + 12) * A.bh, 1.4, 1.4, 0, 8), CK.P('#ffd23a')); }
    },
    head: (g, A) => {
      const sp = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * (1.02 + i / 12 * 1.0), r = i % 2 ? 24 : 31; sp.push([Math.cos(a) * r, Math.sin(a) * r * 0.95 - 3]); }
      const crown = cr(sp.concat([[18, 8], [-22, 8]]), true, 2); sh(g, crown, CK.Fu('#8a5a3a'));
      Rig.roundHead(g, A, { w: 0.98, h: 0.96, ears: { r: 4.4, y: -15, th: 0.6 }, muzzle: { col: '#fff6e6', rx: 9, ry: 6.5, y: 10 } });
      const fr = cr([[-17, -10], [-10, -19], [-2, -14], [5, -21], [12, -15], [19, -18], [21, -8], [10, -12], [0, -9], [-10, -11]], true, 3); sh(g, fr, CK.Fu('#8a5a3a'), 0.7);
    },
    hold: (g, A, p) => { if (A.P.camera || A.o.pose === 'point' || A.o.pose === 'wow') return; iceCream(g, p[0] + 1, p[1] - 8, '#ff9fb2'); },
  });

  /* 7 ── 小熊猫背包客 */
  V('vis_redpanda', {
    name: '小熊猫背包客', role: '环游世界 · 收集印章', bg: '#f3e2d6',
    note: '红棕色小熊猫，白眉白腮 + 环纹大尾巴。军绿大背包上卷着睡袋，手里一张地图。',
    pal: { fur: '#c8582c', deep: '#8a3418', pale: '#fff4ea', earIn: '#ffffff', nose: '#2a1e1a', iris0: '#ffe0a8', iris1: '#a8601a', rim: '#5a2a0a' },
    bw: 0.96, seed: 28, sleeve: '#f2ead8', legCol: '#3a2a26', pawCol: '#3a2a26', shoe: '#6b4a33',
    faceOpt: { nose: 'bear', noseY: 4.6, whisk: true, whiskCol: '#ffffff' },
    tail: (g, A) => { const pts = cr([[-12, -16], [-26, -18], [-34, -28], [-34, -40]], false, 6), wf = u => 1.1 + 0.2 * Math.sin(u * Math.PI); I(g, pts, 10 + CK.LW * 2, { light: false, taper: 0, wfn: wf }); Cat.kit.ink(g, pts, 10, { col: A.fur, light: false, taper: 0, wfn: wf }); for (const u of [0.3, 0.55, 0.8]) { const i = Math.floor(u * (pts.length - 1)), p = pts[i], q = pts[i + 1], ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; line(g, [[p[0] - Math.cos(ang) * 5.6, p[1] - Math.sin(ang) * 5.6], [p[0] + Math.cos(ang) * 5.6, p[1] + Math.sin(ang) * 5.6]], 3, CK.Fu('#f0b78a')); } },
    back: (g, A) => backpack(g, A, '#6a8a4a', { roll: '#3f9fa4' }),
    body: (g, A) => { Rig.top(g, A, { col: '#f2ead8', hem: 0.2 }); strap(g, A, '#4a6a32'); },
    head: (g, A) => {
      Rig.roundHead(g, A, { w: 1.08, h: 0.96, ears: { r: 8, y: -15, th: 0.7 }, muzzle: { col: '#fff4ea', rx: 10, ry: 7, y: 11 } });
      g.save(); trace(g, A.headPts); g.clip();
      const fx = Math.sin(A.yaw) * 8;
      for (const sd of [-1, 1]) { fill(g, oval(fx + sd * 9, -6, 4.4, 2.6, sd * 0.3, 12), CK.Fu('#fff4ea')); fill(g, oval(fx + sd * 19, 8, 6, 7, 0, 14), CK.Fu('#fff4ea')); B(g, fx + sd * 9, 9, fx + sd * 11, 14, fx + sd * 10, 19, 3, rgba('#6a2810', 0.75), { taper: 0.6 }); }
      g.restore();
      I(g, A.headPts, CK.LW, { closed: true });
      A.faceInfo = CK.face(g, A.E, Object.assign({ fur: A.fur }, A.pal, { lid: A.fur }), A.yaw, A.P.look, A.blink, 22, A.spec.faceOpt);
    },
    hold: (g, A, p) => { if (A.P.camera || A.o.pose !== 'stand') return; g.save(); g.translate(p[0] + 3, p[1] - 6); g.rotate(-0.15); const m = [[-6, -5], [6, -6], [7, 5], [-5, 6]]; sh(g, m, CK.P('#f6e6c8'), 0.6); line(g, [[-2, -5.5], [-1, 5.5]], 0.6, '#b8a07a'); line(g, [[2, -5.8], [3, 5.2]], 0.6, '#b8a07a'); B(g, -4, 2, 0, -2, 4, 1, 0.8, '#e0483c'); g.restore(); },
  });

  /* 8 ── 仓鼠 (in a raincoat) */
  V('vis_hamster', {
    name: '雨衣仓鼠', role: '下雨天也要来看鱼', bg: '#f4eedc',
    note: '最矮的观众，金黄色仓鼠，两颊鼓鼓。明黄雨衣 + 小雨帽，连在一起像一颗会走的柠檬糖。',
    pal: { fur: '#f2c98a', deep: '#c89a5a', pale: '#fffaf0', earIn: '#f2b8b8', nose: '#e08a8a', iris0: '#2a1e1a', iris1: '#2a1e1a', rim: '#000000', pupil: '#120c0a' },
    size: 0.58, hk: 1.24, bh: 0.78, bw: 1.12, seed: 29, sleeve: '#ffd84a', cuff: '#f2b81a',
    faceOpt: { nose: 'cat', whisk: true, blushK: 1.4 },
    body: (g, A) => { Rig.top(g, A, { col: '#ffd84a', hem: 0.7, flare: 1, buttons: [A.torsoTop + 10, A.torsoTop + 18, A.torsoTop + 26], btnCol: '#ffffff' }); },
    head: (g, A) => {
      Rig.roundHead(g, A, { w: 1.14, h: 0.94, jaw: 1.12, ears: { r: 5, y: -17, th: 0.62 }, muzzle: { col: '#fffaf0', rx: 16, ry: 10, y: 10 } });
      g.save(); g.translate(0, -14);
      const hat = CK.round(cr([[-20, 2], [-17, -8], [-4, -13], [10, -12], [19, -6], [24, 1], [30, 5], [22, 6], [0, 5], [-20, 6]], true, 6)); sh(g, hat, CK.P('#ffd84a'));
      g.save(); trace(g, hat); g.clip(); g.fillStyle = rgba('#c89a1a', 0.35); g.beginPath(); g.ellipse(14, 2, 14, 5, 0, 0, TAU); g.fill(); g.restore();
      g.restore();
    },
  });

  /* 9 ── 鸭子游客 */
  V('vis_duck', {
    name: '度假鸭', role: '外地游客 · 戴墨镜', bg: '#e2f0ec',
    note: '白鸭子，头顶一撮翘毛、扁扁的橙嘴。花衬衫 + 墨镜推在头上 + 腰包，标准的“来海边度假”。',
    pal: { fur: '#fbf8f0', deep: '#d6cfc0', pale: '#ffffff', iris0: '#cfe6ff', iris1: '#3a6ab0', rim: '#1a3a70' },
    bw: 1.0, bh: 0.94, seed: 30, hand: 'wing', sleeve: '#fbf8f0', wingTip: '#e8e2d4',
    faceOpt: { nose: 'beak', whisk: false, sep: 0.44 },
    legs: (g, A) => CT.legPair(g, A, CK.P('#f2a63a'), (g2, x, y, c) => CT.webFoot(g2, x, y, c), 4.4),
    tail: (g, A) => { const tl = CK.round(cr([[-14, -26], [-24, -30], [-20, -22], [-14, -18]], true, 4)); CK.shape(g, tl, A.fur, 0.85); },
    body: (g, A) => {
      Rig.top(g, A, { col: '#3fb3a4', hem: 0.15, open: '#fbf8f0', openW: 3, pattern: g2 => { for (const [x, y, c] of [[-12, -38, '#ffd23a'], [10, -42, '#ff8a6b'], [-4, -24, '#ff8a6b'], [14, -20, '#ffd23a'], [-16, -16, '#ffffff']]) { for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; fill(g2, oval(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 1.6, 1.6, 0, 8), CK.P(c)); } fill(g2, oval(x, y, 1, 1, 0, 6), '#e0483c'); } } });
      const bag = CK.round(cr([[-12, -22], [12, -22], [13, -15], [-13, -15]].map(([x, y]) => [x * A.bw + A.yaw * 4, y]), true, 4)); sh(g, bag, CK.P('#e0483c'), 0.8);
    },
    head: (g, A) => {
      const tuft = cr([[-2, -19], [-6, -28], [0, -23], [3, -30], [5, -19]], true, 4); sh(g, tuft, A.fur, 0.7);
      Rig.roundHead(g, A, { w: 0.98, h: 1.0 });
      CT.beak(g, A, { len: 14, h: 6.5, col: '#f2a63a', flat: true });
      g.save(); g.translate(1, -16); g.rotate(-0.08);
      for (const sd of [-1, 1]) { const l = CK.round(oval(sd * 7.5, 0, 7, 4.4, 0, 18)); sh(g, l, '#2a2e3a', 0.8); fill(g, oval(sd * 7.5 - 2, -1.4, 2.2, 1, -0.3, 8), 'rgba(255,255,255,0.45)'); }
      line(g, [[-1, -0.5], [1, -0.5]], CK.LW * 1.2, '#2a2e3a'); g.restore();
    },
  });

  return { rabbitEars, backpack, iceCream };
})();
