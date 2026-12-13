'use strict';
// AquaWorld — V4-R 团子的衣柜（新造型）：帽子 / 配饰 / 衣服，画在 4B 小渔夫的头和身体上
/* ============================================
   CatWear — wardrobe art for the 4B cat (js/render/cat.js calls these while it renders its cached bitmaps).
   Head space (hat / face): origin = head centre, head radius ≈ 22, top of the skull y ≈ -20, chin y ≈ 18,
     ears based at (±13, -19) rising to y ≈ -34 (3/4 view); A.side = true for the walking profile.
     A.ears / A.earGeom(e) → [bx, by, rot, h]; A.earsThrough() re-draws the ears poking out of a hat.
   Neck space (bell / bowtie / scarf / shells): body space, collar centre at (A.nx, A.ny).
   Garments: painted on the torso path A.tp (body space; A.view 'stand' | 'side' | 'sit'; A.dy = sit drop).
   Every item id matches WARDROBE_ITEMS (js/wardrobe.js).
   ============================================ */
const CatWear = (() => {
  const TAU = Math.PI * 2;
  const K = () => Cat.kit;
  /** Hole in the hat + the ear redrawn poking out of it. */
  function earsThrough(g, A, hole = 'rgba(60,40,30,0.55)', wK = 1, shrink = 0.8) {
    const { fill, oval } = K();
    for (const e of A.ears) {
      if (e.d <= -0.5) continue;
      const [bx, by, rot, h] = A.earGeom(e);
      g.save(); g.translate(bx, by); g.rotate(rot); fill(g, oval(0, 2, 7.2 * wK, 2.3, 0, 18), hole); g.restore();
      if (A.side && e.side < 0 && A.nearEar) A.nearEar(bx, by - 0.6, rot, h * shrink);
      else A.earShape(g, bx, by - 0.6, rot, h * shrink, e.side, A.earC(e.side), A.LW, A.droop);
    }
  }
  const hx = A => A.side ? -2 : A.yaw * 3;
  function star(g, x, y, r, rot = 0) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.48 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
  function flower(g, x, y, r, col, core, A) {
    const { cr, fill, oval } = K();
    for (let i = 0; i < 5; i++) { g.save(); g.translate(x, y); g.rotate(i / 5 * TAU); const p = cr([[0, 0], [-r * 0.5, -r * 0.7], [0, -r * 1.1], [r * 0.5, -r * 0.7]], true, 4); fill(g, p, col); if (A) A.I(g, p, A.LW * 0.35, { closed: true, jit: 0 }); g.restore(); }
    fill(g, oval(x, y, r * 0.3, r * 0.3, 0, 10), core);
  }

  /* ---------- hats ---------- */
  const hat = {
    straw(g, A) {
      const { cr, oval, fill, line, trace } = K(), x0 = hx(A), LW = A.LW;
      const brim = oval(1 + x0, -12, 34, 8, 0.03, 44);
      fill(g, brim, '#e9c67c');
      g.save(); trace(g, brim); g.clip(); for (let r = 20; r < 36; r += 3) { g.strokeStyle = 'rgba(160,110,40,0.35)'; g.lineWidth = LW * 0.25; g.beginPath(); g.ellipse(1 + x0, -12, r, r * 0.235, 0.03, 0, TAU); g.stroke(); } g.fillStyle = 'rgba(120,80,30,0.25)'; g.beginPath(); g.ellipse(6 + x0, -8, 30, 5, 0, 0, Math.PI); g.fill(); g.restore();
      A.I(g, brim, LW, { closed: true, seed: 41 });
      const crown = cr([[-15.5, -11], [-15, -19], [-10, -26.5], [0, -28.5], [10, -26.5], [15, -19], [15.5, -11]].map(([x, y]) => [x + x0, y]), false, 6).concat([[15.5 + x0, -10.5], [-15.5 + x0, -10.5]]);
      fill(g, crown, '#f0d28f');
      g.save(); trace(g, crown); g.clip(); for (let i = -20; i < 20; i += 3.2) line(g, [[i + x0, -32], [i + 4 + x0, -10]], LW * 0.25, 'rgba(160,110,40,0.4)'); fill(g, [[-18 + x0, -15.5], [18 + x0, -15.5], [18 + x0, -11.5], [-18 + x0, -11.5]], '#c9503f'); g.restore();
      A.I(g, crown, LW, { closed: true, seed: 42 });
      earsThrough(g, A, 'rgba(60,40,30,0.55)', 0.9);
      fill(g, oval(11 + x0, -15, 2.5, 1.5, 0.3, 12), '#ff8a6b'); line(g, [[12.6 + x0, -14], [14 + x0, -11.5]], LW * 0.3, A.V.ink);
    },
    bucket(g, A) {
      const { cr, oval, fill, line, trace } = K(), x0 = hx(A), LW = A.LW;
      const crown = cr([[-14, -10], [-13, -21], [-7, -27.5], [3, -28.5], [12, -26], [15, -20], [16, -10]].map(([x, y]) => [x + x0, y]), false, 6).concat([[16 + x0, -9], [-14 + x0, -9]]);
      fill(g, crown, '#8fa36a');
      g.save(); trace(g, crown); g.clip(); g.fillStyle = 'rgba(70,90,40,0.35)'; g.beginPath(); g.ellipse(13 + x0, -16, 9, 14, 0.2, 0, TAU); g.fill(); fill(g, [[-20 + x0, -15.5], [20 + x0, -15.5], [20 + x0, -12], [-20 + x0, -12]], '#c8b07a');
      g.setLineDash([1.4, 1.6]); line(g, cr([[-12, -22], [2, -25.5], [14, -22]].map(([x, y]) => [x + x0, y]), false, 5), LW * 0.3, 'rgba(255,255,230,0.6)'); g.setLineDash([]); g.restore();
      A.I(g, crown, LW, { closed: true, seed: 43 });
      earsThrough(g, A, 'rgba(40,50,25,0.6)', 0.9);
      const brim = cr([[-24, -4], [-19, -11.5], [1, -14], [21, -11.5], [26, -4], [17, -6.5], [1, -8.5], [-16, -6.5]].map(([x, y]) => [x + x0, y]), true, 6);
      fill(g, brim, '#7c8f58'); g.save(); trace(g, brim); g.clip(); g.setLineDash([1.4, 1.6]); line(g, cr([[-21, -6.5], [1, -11], [23, -6.5]].map(([x, y]) => [x + x0, y]), false, 6), LW * 0.3, 'rgba(255,255,230,0.55)'); g.setLineDash([]); g.restore();
      A.I(g, brim, LW, { closed: true, seed: 44 });
      fill(g, oval(9 + x0, -20, 2.6, 1.4, -0.4, 12), '#ff8a6b'); g.strokeStyle = A.V.ink; g.lineWidth = LW * 0.3; g.beginPath(); g.arc(11.5 + x0, -18.6, 1.2, 0, Math.PI * 1.4); g.stroke();
    },
    captain(g, A) {
      const { cr, oval, fill, trace, line } = K(), x0 = hx(A) + 1, LW = A.LW;
      g.save(); g.translate(x0, -24); g.rotate(-0.08);
      const band = cr([[-12, -4], [12, -4], [11, 5], [-11, 5]], true, 3); fill(g, band, '#26365c'); A.I(g, band, LW * 0.9, { closed: true, jit: 0.05 });
      line(g, [[-11, 3.6], [11, 3.6]], LW * 0.5, '#ffd45a');
      const top = oval(0, -5, 17, 6, 0, 30); fill(g, top, '#fbfbf7'); g.save(); trace(g, top); g.clip(); g.fillStyle = 'rgba(140,150,170,0.35)'; g.beginPath(); g.ellipse(3, -2, 16, 4, 0, 0, TAU); g.fill(); g.restore(); A.I(g, top, LW, { closed: true, seed: 45 });
      const peak = cr([[-3, 5], [8, 8.5], [17, 5.5], [11, 3.6]], true, 4); fill(g, peak, '#1a1f2a'); A.I(g, peak, LW * 0.7, { closed: true, jit: 0 });
      g.strokeStyle = '#ffd45a'; g.lineWidth = LW * 0.55; g.lineCap = 'round'; g.beginPath(); g.moveTo(1, -7); g.lineTo(1, -0.4); g.moveTo(-1.4, -5.4); g.lineTo(3.4, -5.4); g.moveTo(-2, -2.4); g.quadraticCurveTo(1, 0.6, 4, -2.4); g.stroke();
      g.restore();
    },
    sakura(g, A) {
      const x0 = hx(A);
      const e = A.ears[A.ears.length - 1], [bx, by] = A.earGeom(e);
      flower(g, bx - 3, by + 4, 4.6, '#ffc6d6', '#ffe08a', A); flower(g, bx + 4, by + 6.5, 3.4, '#ffe1ea', '#ffe08a', A);
      const { oval, fill } = K(); fill(g, oval(bx - 9, by + 6, 3.4, 1.4, -0.5, 12), '#7fb069');
      if (!A.side) { const e0 = A.ears[0], [ax, ay] = A.earGeom(e0); flower(g, ax + 3, ay + 5, 3.2, '#ffd0de', '#ffe08a', A); }
      void x0;
    },
    matsuri(g, A) {
      const { cr, oval, fill, trace } = K(), LW = A.LW, x0 = hx(A);
      const band = A.side ? cr([[-22, -8], [-6, -14.5], [12, -15.5], [20, -11], [19.5, -6.5], [8, -9.5], [-8, -8], [-21, -2]], true, 6)
        : cr([[-24, -4], [-20, -14], [x0, -17.5], [21, -14], [25, -4], [20, -8], [x0, -10.5], [-19, -8]], true, 6);
      fill(g, band, '#fbf7f2'); g.save(); trace(g, band); g.clip(); g.fillStyle = '#e0483c'; for (let x = -26; x < 26; x += 6.4) { g.beginPath(); g.moveTo(x, -20); g.lineTo(x + 3.2, -20); g.lineTo(x - 2, 0); g.lineTo(x - 5.2, 0); g.closePath(); g.fill(); } g.restore();
      A.I(g, band, LW * 0.9, { closed: true, seed: 46 });
      const kx = A.side ? -21 : -24, ky = A.side ? -5 : -6, fl = Math.sin((A.t || 0) * 3) * 1.4;
      for (const [dx, dy] of [[-8, 7 + fl], [-9, -4 - fl]]) { const tl = cr([[kx, ky], [kx + dx * 0.6, ky + dy * 0.5], [kx + dx, ky + dy], [kx + dx + 3, ky + dy + 1], [kx + 1.5, ky + 1]], true, 4); fill(g, tl, '#e0483c'); A.I(g, tl, LW * 0.6, { closed: true, jit: 0.05 }); }
      const k = oval(kx, ky, 3.2, 2.6, 0, 14); fill(g, k, '#e0483c'); A.I(g, k, LW * 0.6, { closed: true, jit: 0 });
    },
    beret(g, A) {
      const { oval, fill, trace, line } = K(), LW = A.LW, x0 = hx(A);
      g.save(); g.translate(2 + x0, -22.5); g.rotate(A.side ? -0.25 : 0.22);
      const b = oval(0, 0, 17.5, 7, 0, 36); fill(g, b, '#9b2f45'); g.save(); trace(g, b); g.clip(); g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(-5, -3, 9, 2.6, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(60,10,20,0.3)'; g.beginPath(); g.ellipse(4, 4, 16, 4, 0, 0, TAU); g.fill(); g.restore();
      A.I(g, b, LW, { closed: true, seed: 47 });
      line(g, [[1, -6.5], [2.2, -10]], LW * 1.2, A.V.ink); line(g, [[1, -6.5], [2.2, -10]], LW * 0.6, '#9b2f45');
      g.fillStyle = '#ff9a3c'; star(g, 10, 1.5, 4.2, 0.2); g.fill(); g.strokeStyle = A.V.ink; g.lineWidth = LW * 0.4; g.stroke();
      g.restore();
    },
    knit(g, A) {
      const { cr, oval, fill, trace, line } = K(), LW = A.LW, x0 = hx(A), k0 = '#5b8fd8', k1 = '#f4f7fb';
      const body = cr([[-25, -4], [-23.5, -18], [-12, -28], [2, -30.5], [16, -27], [24.5, -17], [25.5, -4]].map(([x, y]) => [x + x0, y]), false, 7).concat([[25.5 + x0, -2], [-25 + x0, -2]]);
      fill(g, body, k0);
      g.save(); trace(g, body); g.clip();
      for (let i = -26; i < 28; i += 4) line(g, cr([[i + x0, -34], [i + 1 + x0, -18], [i + x0, -2]], false, 5), LW * 0.3, 'rgba(30,50,90,0.35)');
      fill(g, [[-30, -21], [30, -21], [30, -16.5], [-30, -16.5]].map(([x, y]) => [x + x0, y]), k1);
      for (let i = -22; i < 24; i += 7) fill(g, oval(i + x0, -18.8, 1.3, 1.3, 0, 8), k0);
      g.strokeStyle = '#ffffff'; g.lineWidth = LW * 0.5; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.moveTo(3 + x0 + Math.cos(a) * 3.6, -25.5 + Math.sin(a) * 3.6); g.lineTo(3 + x0 - Math.cos(a) * 3.6, -25.5 - Math.sin(a) * 3.6); } g.stroke();
      g.restore(); A.I(g, body, LW, { closed: true, seed: 51 });
      earsThrough(g, A, 'rgba(20,30,60,0.55)', 1);
      const cuff = cr([[-27, -8.5], [0, -11.5], [27, -8.5], [27.5, -1.5], [0, -4.5], [-27.5, -1.5]].map(([x, y]) => [x + x0, y]), true, 5);
      fill(g, cuff, k1); g.save(); trace(g, cuff); g.clip(); for (let i = -29; i < 29; i += 2.6) line(g, [[i + x0, -13], [i + x0, 1]], LW * 0.26, 'rgba(60,80,120,0.3)'); g.restore(); A.I(g, cuff, LW, { closed: true });
      const pb = 1 + Math.sin((A.t || 0) * 3) * 0.04, pp = oval(4 + x0, -33, 6.4 * pb, 5.9 * pb, 0, 22);
      fill(g, pp, k1); A.I(g, pp, LW, { closed: true, jit: 0.45, seed: 9 });
    },
    bandana(g, A) {
      const { cr, oval, fill, trace } = K(), LW = A.LW, x0 = hx(A);
      const top = A.side ? cr([[-22, -2], [-24, -14], [-14, -25], [2, -27.5], [14, -23.5], [20, -14], [18, -8], [4, -12], [-10, -9]], true, 7)
        : cr([[-24, -3], [-23, -16], [-12, -26], [x0 + 1, -28], [14, -25.5], [23, -16], [25, -3], [12, -10.5], [x0, -12], [-12, -10.5]], true, 7);
      fill(g, top, '#d83a3a');
      g.save(); trace(g, top); g.clip(); g.fillStyle = '#fff6f0'; for (const [x, y] of [[-14, -16], [-6, -22], [4, -22], [12, -18], [-18, -8], [-8, -14], [2, -16], [10, -12], [18, -10]]) { g.beginPath(); g.arc(x + x0 * 0.6, y, 1.3, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(90,10,10,0.3)'; g.beginPath(); g.ellipse(14, -12, 12, 10, 0, 0, TAU); g.fill(); g.restore();
      A.I(g, top, LW, { closed: true, seed: 48 });
      earsThrough(g, A, 'rgba(90,20,20,0.55)', 0.9);
      const kx = A.side ? -23 : -24, ky = -6, fl = Math.sin((A.t || 0) * 2.6) * 1.4;
      for (const [dx, dy] of [[-8 + fl, 4], [-6 - fl, 10]]) { const tl = cr([[kx, ky], [kx + dx, ky + dy], [kx + dx + 3.5, ky + dy + 1.6], [kx + 1.6, ky + 1.6]], true, 3); fill(g, tl, '#d83a3a'); A.I(g, tl, LW * 0.6, { closed: true, jit: 0.05 }); }
      const kn = oval(kx, ky, 2.8, 2.4, 0, 14); fill(g, kn, '#d83a3a'); A.I(g, kn, LW * 0.6, { closed: true, jit: 0 });
    },
    crown(g, A) {
      const { cr, fill, oval } = K(), LW = A.LW, x0 = hx(A);
      g.save(); g.translate(1.5 + x0, -21); g.rotate(A.side ? -0.12 : 0.08);
      const c = [[-9.5, 0], [-11, -11], [-5.2, -5.6], [0, -13], [5.2, -5.6], [11, -11], [9.5, 0]];
      const gr = g.createLinearGradient(0, -12, 0, 0); gr.addColorStop(0, '#ffe98a'); gr.addColorStop(1, '#e0a62a');
      fill(g, c, gr); A.I(g, c, LW * 0.85, { closed: true, jit: 0.05 });
      fill(g, oval(0, -3, 1.8, 1.8, 0, 10), '#ff6f8f'); fill(g, oval(-5.6, -2.4, 1.3, 1.3, 0, 10), '#6fd0ff'); fill(g, oval(5.6, -2.4, 1.3, 1.3, 0, 10), '#6fd0ff');
      for (const [x, y] of [[-11, -11], [0, -13], [11, -11]]) fill(g, oval(x, y - 1, 1.4, 1.4, 0, 10), '#fff3b0');
      void cr; g.restore();
    },
    /** V4-R new item 「黄雨帽 + 小鱼挂饰」: a real sou'wester hat, ears through slits, a brass fish hanging off the brim. */
    souhat(g, A) {
      const { cr, fill, line, trace, mix, rgba } = K(), LW = A.LW, x0 = hx(A);
      const brim = cr([[-35, -9], [-26, -15.5], [0, -18], [26, -15.5], [35, -9], [30, -3.5], [0, -6.5], [-30, -3.5]].map(([x, y]) => [x + x0, y]), true, 8);
      fill(g, brim, '#d99e22'); g.save(); trace(g, brim); g.clip(); g.setLineDash([1.5, 1.8]); line(g, cr([[-31, -8], [0, -12.5], [31, -8]].map(([x, y]) => [x + x0, y]), false, 8), LW * 0.32, 'rgba(90,60,10,0.7)'); g.setLineDash([]); g.fillStyle = 'rgba(120,80,10,0.3)'; g.beginPath(); g.ellipse(x0, -4, 32, 3, 0, 0, TAU); g.fill(); g.restore();
      A.I(g, brim, LW, { closed: true, seed: 44 });
      const crown = cr([[-19, -13], [-18, -24], [-8, -31], [8, -31], [18, -24], [19, -13]].map(([x, y]) => [x + x0, y]), false, 6).concat([[19 + x0, -12.5], [-19 + x0, -12.5]]);
      fill(g, crown, '#efb533'); g.save(); trace(g, crown); g.clip(); g.fillStyle = 'rgba(198,138,29,0.7)'; g.beginPath(); g.ellipse(16 + x0, -16, 12, 18, 0.3, 0, TAU); g.fill(); g.globalAlpha = 0.6; A.B(g, -13 + x0, -16, -10 + x0, -26, -2 + x0, -29, 1.4, '#ffffff', { taper: 1 }); g.globalAlpha = 1; for (let i = -16; i <= 16; i += 8) line(g, [[i + x0, -31], [i * 1.1 + x0, -13]], LW * 0.3, 'rgba(120,80,10,0.35)'); g.restore();
      A.I(g, crown, LW, { closed: true, seed: 45 });
      earsThrough(g, A, 'rgba(80,50,10,0.6)', 0.95);
      A.B(g, -24 + x0, -5, -21, 10, -12, 17, LW * 0.6, '#7a5a20', { taper: 0 }); if (!A.side) A.B(g, 24 + x0, -5, 21, 10, 12, 17, LW * 0.6, '#7a5a20', { taper: 0 });
      Cat.kit.charm(g, 29 + x0, -6, LW, 1.15, Math.sin((A.t || 0) * 2.3) * 0.2); // the little fish charm
      void mix; void rgba;
    },
  };
  /* ---------- V5-V: true profile hats for the walking side view (A.side) ----------
     Head space of the profile head (js/render/cat.js headSidePts): +x = the way the cat faces, skull top ≈ (0, -20.5),
     forehead (18, -11), nose (25, 3), back of the head (-23, 6); far ear base (4.5, -17.5), near ear (-5.5, -18.5).
     Brims are seen edge-on (thin lenses), crowns sit back on the skull, visors / bows point forward. */
  const sideHat = {
    straw(g, A) {
      const { cr, oval, fill, line, trace } = K(), LW = A.LW;
      g.save(); g.translate(-1, -13.5); g.rotate(-0.07);
      const brim = cr([[-31, 0.5], [-24, -2.6], [0, -3.6], [26, -2.6], [33, 0], [26, 2.6], [0, 3.4], [-24, 2.6]], true, 6);
      fill(g, brim, '#e9c67c'); g.save(); trace(g, brim); g.clip(); g.fillStyle = 'rgba(120,80,30,0.3)'; g.fillRect(-34, 0.6, 70, 4); for (let x = -28; x < 32; x += 4) line(g, [[x, -4], [x + 1.5, 4]], LW * 0.22, 'rgba(160,110,40,0.35)'); g.restore();
      A.I(g, brim, LW, { closed: true, seed: 61 });
      const crown = cr([[-15, -1.5], [-15.5, -9], [-11, -15], [-2, -16.5], [8, -15], [13, -9], [13.5, -1.5]], false, 6).concat([[13.5, -1], [-15, -1]]);
      fill(g, crown, '#f0d28f');
      g.save(); trace(g, crown); g.clip(); for (let i = -18; i < 16; i += 3.2) line(g, [[i, -18], [i + 3, 0]], LW * 0.25, 'rgba(160,110,40,0.4)'); fill(g, [[-17, -6], [15, -6], [15, -2], [-17, -2]], '#c9503f'); g.fillStyle = 'rgba(120,80,30,0.22)'; g.beginPath(); g.ellipse(10, -8, 5, 9, 0, 0, TAU); g.fill(); g.restore();
      A.I(g, crown, LW, { closed: true, seed: 62 });
      // ribbon tails fluttering off the back
      const fl = Math.sin((A.t || 0) * 3) * 1.2;
      for (const [dx, dy] of [[-7, 8 + fl], [-9.5, 4 - fl]]) { const tl = cr([[-14.5, -4], [-14.5 + dx * 0.5, -4 + dy * 0.6], [-14.5 + dx, -4 + dy], [-12.5 + dx, -3 + dy], [-13, -2.5]], true, 4); fill(g, tl, '#c9503f'); A.I(g, tl, LW * 0.55, { closed: true, jit: 0.05 }); }
      g.restore();
      earsThrough(g, A, 'rgba(60,40,30,0.55)', 0.85, 0.72);
      fill(g, oval(10, -21, 2.5, 1.5, 0.3, 12), '#ff8a6b');
    },
    bucket(g, A) {
      const { cr, oval, fill, line, trace } = K(), LW = A.LW;
      const crown = cr([[-15, -9], [-14.5, -20], [-9, -27], [1, -28.5], [10, -26.5], [14, -20], [14.5, -10]], false, 6).concat([[14.5, -8.5], [-15, -8.5]]);
      fill(g, crown, '#8fa36a');
      g.save(); trace(g, crown); g.clip(); g.fillStyle = 'rgba(70,90,40,0.35)'; g.beginPath(); g.ellipse(11, -17, 7, 13, 0.15, 0, TAU); g.fill(); fill(g, [[-18, -15], [18, -15], [18, -11.5], [-18, -11.5]], '#c8b07a');
      g.setLineDash([1.4, 1.6]); line(g, cr([[-12, -22], [0, -25.5], [11, -22]], false, 5), LW * 0.3, 'rgba(255,255,230,0.6)'); g.setLineDash([]); g.restore();
      A.I(g, crown, LW, { closed: true, seed: 63 });
      earsThrough(g, A, 'rgba(40,50,25,0.6)', 0.85, 0.72);
      // soft brim seen side-on: droops at the back and over the brow
      const brim = cr([[-25, -1], [-21, -8.5], [-4, -11.5], [16, -11], [25, -4.5], [21, -3.5], [8, -7.5], [-10, -7.5], [-21, -2]], true, 6);
      fill(g, brim, '#7c8f58'); g.save(); trace(g, brim); g.clip(); g.setLineDash([1.4, 1.6]); line(g, cr([[-22, -4], [-3, -9.5], [22, -5.5]], false, 6), LW * 0.3, 'rgba(255,255,230,0.55)'); g.setLineDash([]); g.restore();
      A.I(g, brim, LW, { closed: true, seed: 64 });
      fill(g, oval(-6, -20, 2.6, 1.4, -0.3, 12), '#ff8a6b');
    },
    captain(g, A) {
      const { cr, oval, fill, trace, line } = K(), LW = A.LW;
      g.save(); g.translate(0, -23.5); g.rotate(-0.06);
      const band = cr([[-11, -4], [11, -4], [11.5, 5], [-11.5, 5]], true, 3); fill(g, band, '#26365c'); A.I(g, band, LW * 0.9, { closed: true, jit: 0.05 });
      line(g, [[-11, 3.4], [11, 3.4]], LW * 0.5, '#ffd45a');
      // the white top: a wide flat crown seen edge-on, overhanging the back more than the front
      const top = cr([[-17, -3], [-13, -7.5], [2, -9], [14, -7], [16, -3.5], [10, -2.6], [-6, -2.4]], true, 6); fill(g, top, '#fbfbf7');
      g.save(); trace(g, top); g.clip(); g.fillStyle = 'rgba(140,150,170,0.35)'; g.fillRect(-18, -4.4, 36, 3); g.restore(); A.I(g, top, LW, { closed: true, seed: 65 });
      // visor pointing forward
      const peak = cr([[8, 3.4], [17, 5.4], [23, 7.2], [21, 8.6], [12, 7], [7, 5]], true, 4); fill(g, peak, '#1a1f2a'); A.I(g, peak, LW * 0.7, { closed: true, jit: 0 });
      g.strokeStyle = '#ffd45a'; g.lineWidth = LW * 0.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1, -2); g.lineTo(-1, 3); g.moveTo(-3.2, -0.6); g.lineTo(1.2, -0.6); g.moveTo(-3.6, 1.6); g.quadraticCurveTo(-1, 3.8, 1.6, 1.6); g.stroke();
      g.restore();
    },
    sakura(g, A) {
      // hairpin blossoms clustered behind the near ear, foreshortened a little as they curve round the skull
      const { oval, fill } = K();
      g.save(); g.translate(-4, -13); g.scale(0.88, 1);
      fill(g, oval(-9, 2, 3.6, 1.4, -0.5, 12), '#7fb069'); fill(g, oval(7, 3.5, 3, 1.2, 0.6, 12), '#7fb069');
      flower(g, -4, 0, 4.6, '#ffc6d6', '#ffe08a', A); flower(g, 3.5, 2.5, 3.6, '#ffe1ea', '#ffe08a', A); flower(g, -1, 6, 2.8, '#ffd0de', '#ffe08a', A);
      g.restore();
    },
    beret(g, A) {
      const { cr, fill, trace, line } = K(), LW = A.LW;
      g.save(); g.translate(-3, -23); g.rotate(0.16); // slouches toward the back of the head
      const b = cr([[-19, 1], [-17, -4.5], [-6, -7.5], [8, -7], [16, -3.5], [17, 0.5], [9, 3], [-6, 3.6], [-16, 3.4]], true, 6); fill(g, b, '#9b2f45');
      g.save(); trace(g, b); g.clip(); g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(-2, -4.5, 9, 2.2, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(60,10,20,0.32)'; g.beginPath(); g.ellipse(0, 3, 18, 2.6, 0, 0, TAU); g.fill(); g.restore();
      A.I(g, b, LW, { closed: true, seed: 66 });
      line(g, [[0, -7], [1.4, -10.5]], LW * 1.2, A.V.ink); line(g, [[0, -7], [1.4, -10.5]], LW * 0.6, '#9b2f45');
      g.fillStyle = '#ff9a3c'; star(g, 10, 0.5, 4, 0.25); g.fill(); g.strokeStyle = A.V.ink; g.lineWidth = LW * 0.4; g.stroke();
      g.restore();
    },
    knit(g, A) {
      const { cr, oval, fill, trace, line } = K(), LW = A.LW, k0 = '#5b8fd8', k1 = '#f4f7fb';
      // follows the skull: low over the brow, deep at the back of the head
      const body = cr([[19, -8], [16, -19], [6, -28], [-7, -29.5], [-18, -24], [-24.5, -13], [-26, -2]], false, 7).concat([[-25, -1], [19, -6]]);
      fill(g, body, k0);
      g.save(); trace(g, body); g.clip();
      for (let i = -26; i < 22; i += 4) line(g, cr([[i, -32], [i + 2, -16], [i + 3, 0]], false, 5), LW * 0.3, 'rgba(30,50,90,0.35)');
      fill(g, cr([[-28, -18], [0, -24.5], [22, -18], [22, -13.5], [0, -20], [-28, -13.5]], true, 4), k1);
      for (let i = -20; i < 18; i += 6.5) fill(g, oval(i, -19 + Math.abs(i) * 0.05 - (i > -4 && i < 6 ? 2 : 0), 1.2, 1.2, 0, 8), k0);
      g.restore(); A.I(g, body, LW, { closed: true, seed: 67 });
      earsThrough(g, A, 'rgba(20,30,60,0.55)', 0.95, 0.75);
      const cuff = cr([[20, -11], [0, -12.5], [-26.5, -6], [-27, 1], [0, -5], [20.5, -4]], true, 5);
      fill(g, cuff, k1); g.save(); trace(g, cuff); g.clip(); for (let i = -29; i < 23; i += 2.6) line(g, [[i, -16], [i, 3]], LW * 0.26, 'rgba(60,80,120,0.3)'); g.restore(); A.I(g, cuff, LW, { closed: true });
      const pb = 1 + Math.sin((A.t || 0) * 3) * 0.04, pp = oval(-9, -31, 6.2 * pb, 5.8 * pb, 0, 22);
      fill(g, pp, k1); A.I(g, pp, LW, { closed: true, jit: 0.45, seed: 9 });
    },
    crown(g, A) {
      const { fill, oval } = K(), LW = A.LW;
      g.save(); g.translate(-1, -21); g.rotate(-0.1); g.scale(0.8, 1); // the circlet turned side-on: narrower, back points lower
      const c = [[-10, 0.8], [-11.5, -9], [-6, -4.8], [-0.5, -12], [5, -5.6], [10.5, -11.5], [10, 0]];
      const gr = g.createLinearGradient(0, -12, 0, 0); gr.addColorStop(0, '#ffe98a'); gr.addColorStop(1, '#e0a62a');
      fill(g, c, gr); A.I(g, c, LW * 0.95, { closed: true, jit: 0.05 });
      fill(g, oval(3, -2.6, 1.9, 1.9, 0, 10), '#ff6f8f'); fill(g, oval(-5, -2.2, 1.2, 1.4, 0, 10), '#6fd0ff');
      for (const [x, y] of [[-11.5, -9], [-0.5, -12], [10.5, -11.5]]) fill(g, oval(x, y - 1, 1.4, 1.4, 0, 10), '#fff3b0');
      g.restore();
    },
    souhat(g, A) {
      const { cr, fill, line, trace } = K(), LW = A.LW;
      // sou'wester in profile: a short turned-up front brim and the long rain brim sloping down the back of the neck
      const brim = cr([[26, -17], [14, -18.5], [-6, -17], [-22, -12], [-33, -2], [-38, 7], [-33, 8], [-25, 0], [-12, -8.5], [6, -12], [22, -12.5], [27, -14.5]], true, 8);
      fill(g, brim, '#d99e22'); g.save(); trace(g, brim); g.clip(); g.setLineDash([1.5, 1.8]); line(g, cr([[22, -15], [0, -14.5], [-20, -9], [-33, 3]], false, 8), LW * 0.32, 'rgba(90,60,10,0.7)'); g.setLineDash([]); g.fillStyle = 'rgba(120,80,10,0.3)'; g.beginPath(); g.ellipse(-20, -2, 16, 4, 0.7, 0, TAU); g.fill(); g.restore();
      A.I(g, brim, LW, { closed: true, seed: 68 });
      const crown = cr([[-18, -13], [-17, -24], [-8, -31], [7, -31], [16, -24], [17, -14]], false, 6).concat([[17, -13.5], [-18, -12.5]]);
      fill(g, crown, '#efb533'); g.save(); trace(g, crown); g.clip(); g.fillStyle = 'rgba(198,138,29,0.7)'; g.beginPath(); g.ellipse(-14, -18, 10, 16, -0.2, 0, TAU); g.fill(); g.globalAlpha = 0.6; A.B(g, -4, -27, 4, -30, 12, -26, 1.4, '#ffffff', { taper: 1 }); g.globalAlpha = 1; for (let i = -14; i <= 14; i += 7) line(g, [[i, -31], [i * 1.1, -13]], LW * 0.3, 'rgba(120,80,10,0.35)'); g.restore();
      A.I(g, crown, LW, { closed: true, seed: 69 });
      earsThrough(g, A, 'rgba(80,50,10,0.6)', 0.9, 0.75);
      A.B(g, -2, -11, 6, 4, 8, 16, LW * 0.6, '#7a5a20', { taper: 0 }); // chin strap down the cheek
      Cat.kit.charm(g, 26, -14, LW, 1.1, Math.sin((A.t || 0) * 2.3) * 0.2); // the little fish charm on the front brim
    },
    // matsuri / bandana already wrap round the head in their own profile shapes (A.side branches above)
  };
  sideHat.matsuri = hat.matsuri; sideHat.bandana = hat.bandana;
  for (const id of Object.keys(hat)) { const front = hat[id]; hat[id] = (g, A) => (A.side && sideHat[id] ? sideHat[id](g, A) : front(g, A)); }
  /** Hats whose back part goes behind the ears / head (drawn before the ears). */
  const hatBack = {};

  /* ---------- face accessories (head space, after the face) ---------- */
  const face = {
    glasses(g, A) {
      const { oval, fill } = K(), LW = A.LW;
      for (const e of A.eyes) { const r = A.side ? 5.4 : 6.6, lens = oval(e.x + (A.side ? 0.6 : 0), e.y + 0.8, A.side ? r * 0.7 : r, r, 0, 24); fill(g, lens, 'rgba(200,235,255,0.22)'); A.I(g, lens, LW * 1.1, { closed: true, col: '#6b4a2e', light: false, jit: 0 }); }
      if (A.eyes.length > 1) { const [a, b] = A.eyes; A.B(g, a.x + 6.2, a.y, (a.x + b.x) / 2, a.y - 2, b.x - 6.2, b.y, LW * 0.9, '#6b4a2e', { taper: 0 }); A.B(g, a.x - 6.4, a.y, a.x - 12, a.y - 2, -23, a.y - 3, LW * 0.8, '#6b4a2e', { taper: 0 }); }
      else { const e = A.eyes[0]; A.B(g, e.x - 3.6, e.y, e.x - 10, e.y - 1, -14, e.y - 2, LW * 0.8, '#6b4a2e', { taper: 0 }); }
      void fill;
    },
    shades(g, A) {
      const LW = A.LW;
      for (const e of A.eyes) { g.fillStyle = 'rgba(40,30,70,0.85)'; star(g, e.x + (A.side ? 0.8 : 0), e.y + 0.6, A.side ? 6 : 7.4, 0); g.fill(); g.strokeStyle = '#ff7fae'; g.lineWidth = LW * 1.1; g.lineJoin = 'round'; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(e.x - 2, e.y - 1.4, 1.2, 0, TAU); g.fill(); }
      if (A.eyes.length > 1) { const [a, b] = A.eyes; A.B(g, a.x + 6.6, a.y, (a.x + b.x) / 2, a.y - 1.6, b.x - 6.6, b.y, LW * 0.9, '#ff7fae', { taper: 0 }); }
    },
  };

  /* ---------- neck accessories (body space) ---------- */
  const neckReplacesCollar = { bell: 1, bowtie: 0, scarf: 1, shells: 0 };
  const neck = {
    bell(g, A) {
      const { cr, oval, fill } = K(), LW = A.LW, x = A.nx, y = A.ny;
      if (!A.cloak) { const c = cr([[x - 12, y - 2.5], [x, y], [x + 12, y - 2.5], [x + 12.5, y + 1.8], [x, y + 4.4], [x - 12.5, y + 1.8]], true, 5); fill(g, c, '#e0483c'); A.I(g, c, LW * 0.7, { closed: true, jit: 0.05 }); }
      const by = y + (A.cloak ? 3 : 6.6), bl = oval(x + 0.5, by, 3.6, 3.4, 0, 16);
      const gr = g.createRadialGradient(x - 0.6, by - 1.2, 0.4, x, by, 4); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(1, '#e0a62a');
      fill(g, bl, gr); A.I(g, bl, LW * 0.6, { closed: true, jit: 0 });
      A.line(g, [[x - 2.4, by + 0.6], [x + 3.4, by + 0.6]], LW * 0.4, A.V.ink); A.line(g, [[x + 0.5, by + 0.6], [x + 0.5, by + 3]], LW * 0.4, A.V.ink);
    },
    bowtie(g, A) {
      const { cr, fill } = K(), LW = A.LW, x = A.nx + 0.5, y = A.ny + (A.cloak ? 1 : 3);
      for (const sd of [-1, 1]) { const w = cr([[x, y], [x + sd * 7.5, y - 4.4], [x + sd * 8.2, y + 0.2], [x + sd * 7.2, y + 4.4]], true, 4); fill(g, w, '#e0483c'); A.I(g, w, LW * 0.6, { closed: true, jit: 0.05 }); fill(g, [[x + sd * 4.4, y - 0.6], [x + sd * 5.6, y - 0.6], [x + sd * 5.6, y + 0.6], [x + sd * 4.4, y + 0.6]], '#ffffff'); }
      const k = [[x - 2, y - 2.4], [x + 2, y - 2.4], [x + 2, y + 2.4], [x - 2, y + 2.4]]; fill(g, k, '#c23a30'); A.I(g, k, LW * 0.5, { closed: true, jit: 0 });
    },
    scarf(g, A) {
      const { cr, fill, trace } = K(), LW = A.LW, x = A.nx, y = A.ny, yaw = A.yaw || 0;
      const stripes = pts => { g.save(); trace(g, pts); g.clip(); g.fillStyle = '#f4f7f0'; for (let i = -40; i < 40; i += 6) g.fillRect(x + i, y - 20, 3, 60); g.restore(); };
      const tl = cr([[x + 5 + yaw * 3, y + 3], [x + 9 + yaw * 3, y + 14], [x + 7 + yaw * 3, y + 24], [x + 1 + yaw * 3, y + 23], [x + 1 + yaw * 3, y + 5]], true, 5);
      fill(g, tl, '#3aa39a'); stripes(tl); A.I(g, tl, LW * 0.8, { closed: true });
      const wr = cr([[x - 15, y - 3], [x, y + 2], [x + 15, y - 3], [x + 16, y + 4], [x, y + 9], [x - 16, y + 4]], true, 5);
      fill(g, wr, '#3aa39a'); stripes(wr); A.I(g, wr, LW, { closed: true });
    },
    shells(g, A) {
      const { cr, oval, fill } = K(), LW = A.LW, x = A.nx, y = A.ny + (A.cloak ? 0 : 2);
      A.line(g, cr([[x - 11, y - 1], [x, y + 6], [x + 11, y - 1]], false, 8), LW * 0.4, '#c9a27a');
      ['#8fe0f5', '#ffffff', '#ffb3c9', '#ffffff', '#8fe0f5'].forEach((c, i) => { const u = (i + 1) / 6, bx = x - 11 + 22 * u, by = y - 1 + Math.sin(u * Math.PI) * 7; const b = oval(bx, by, 1.5, 1.5, 0, 10); fill(g, b, c); A.I(g, b, LW * 0.3, { closed: true, jit: 0 }); });
      const sh = cr([[x - 4, y + 8], [x, y + 4.4], [x + 4, y + 8], [x, y + 11]], true, 5); fill(g, sh, '#ffd0b8'); A.I(g, sh, LW * 0.5, { closed: true, jit: 0 });
      for (const a of [-0.8, 0, 0.8]) A.line(g, [[x, y + 10], [x + Math.sin(a) * 3, y + 10 - Math.cos(a) * 4.4]], LW * 0.3, '#d98a6a');
    },
  };

  /* ---------- garments (painted on the torso) ---------- */
  function base(g, A, main, dark, light, pts) {
    const { fill, trace, rgba } = K(), P = pts || A.tp;
    fill(g, P, main);
    g.save(); trace(g, P); g.clip();
    g.fillStyle = rgba(dark, 0.75); g.beginPath(); g.ellipse(22 + A.yaw * 2, -34 + A.dy, 11, 32, 0.12, 0, TAU); g.fill();
    if (light) { g.globalAlpha = 0.55; for (const sx of [-14, -8]) A.B(g, sx, -52 + A.dy, sx - 1, -40 + A.dy, sx - 0.5, -24 + A.dy, 1.4, light, { taper: 1 }); g.globalAlpha = 1; }
    return () => { g.restore(); A.I(g, P, A.LW, { closed: true, seed: 93 }); };
  }
  const grow = (A, k = 1.06, hem = 2) => A.tp.map(([x, y]) => [A.seam * 0.3 + (x - A.seam * 0.3) * k, y > -20 + A.dy ? y + hem : y]);
  const garment = {
    vest(g, A) { // open front: two panels with pockets (the pale bib shows in between)
      const { cr, fill, line, mix } = K(), W = A.G, yaw = A.yaw, dy = A.dy, LW = A.LW, side = A.view === 'side';
      for (const sd of side ? [1] : [-1, 1]) {
        const x0 = side ? 17 : sd < 0 ? -19 : 19 + yaw * 3, xi = side ? 6 : sd * 6 + yaw * 7;
        const p = cr([[sd * 10 + yaw * 2, -61], [x0 * 1.02, -52], [x0 * 1.08, -34], [x0 * 1.05, -18], [xi + sd * 2, -15], [xi, -40], [sd * 6 + yaw * 4, -58]].map(([x, y]) => [side ? x - 10 : x, y + dy]), true, 5);
        fill(g, p, sd > 0 ? W.dark : W.main); A.I(g, p, LW * 0.85, { closed: true, jit: 0.1 });
        const px = (side ? (x0 + xi) / 2 - 10 : (x0 * 1.04 + xi) / 2), pk = [[px - 4.6, -32 + dy], [px + 4.6, -32 + dy], [px + 4.6, -23 + dy], [px - 4.6, -23 + dy]];
        fill(g, pk, sd > 0 ? mix(W.dark, '#000000', 0.12) : W.dark); A.I(g, pk, LW * 0.45, { closed: true, jit: 0 }); line(g, [[px - 4.6, -29.5 + dy], [px + 4.6, -29.5 + dy]], LW * 0.4, A.V.ink);
      }
      if (!side) { const { oval } = K(); fill(g, oval(-11, -44 + dy, 2.6, 1.5, 0.4, 12), '#ff8a6b'); }
    },
    sailor(g, A) {
      const { cr, fill, line } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam;
      const end = base(g, A, W.main, W.dark, '#ffffff');
      for (let y = -22; y < -10; y += 4.5) line(g, [[-30, y + dy], [30, y + dy]], LW * 0.8, 'rgba(44,74,122,0.6)');
      end();
      const col = A.view === 'side' ? cr([[-12, -61], [10, -61], [6, -52], [-14, -46]].map(([x, y]) => [x, y + dy]), true, 4) : cr([[-17, -61], [17, -61], [s + 9, -50], [s, -44], [s - 9, -50]].map(([x, y]) => [x, y + dy]), true, 4);
      fill(g, col, W.trim); A.I(g, col, LW * 0.8, { closed: true, jit: 0.05 });
      line(g, A.view === 'side' ? [[-11, -59 + dy], [8, -59 + dy]] : [[-14, -59 + dy], [14, -59 + dy]], LW * 0.45, '#ffffff');
      if (A.view !== 'side') { const tie = cr([[s - 3.5, -50 + dy], [s + 3.5, -50 + dy], [s, -41 + dy]], true, 3); fill(g, tie, '#e0483c'); A.I(g, tie, LW * 0.6, { closed: true, jit: 0 }); }
    },
    coat(g, A) {
      const { cr, fill, oval } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam, P = grow(A, 1.08, 3);
      const end = base(g, A, W.main, W.dark, '#8fb0e8', P);
      fill(g, [[-30, -15 + dy], [30, -15 + dy], [30, -11 + dy], [-30, -11 + dy]], W.trim);
      end();
      if (A.view !== 'side') {
        for (const sd of [-1, 1]) { const lap = cr([[s, -60 + dy], [s + sd * 9, -61 + dy], [s + sd * 5, -48 + dy]], true, 3); fill(g, lap, W.dark); A.I(g, lap, LW * 0.6, { closed: true, jit: 0 }); }
        for (const [bx, by] of [[s - 4, -42], [s + 4, -42], [s - 4, -32], [s + 4, -32], [s - 4, -22], [s + 4, -22]]) { const b = oval(bx, by + dy, 1.4, 1.4, 0, 10); fill(g, b, W.trim); A.I(g, b, LW * 0.3, { closed: true, jit: 0 }); }
      } else for (const by of [-42, -32, -22]) fill(g, oval(13, by + dy, 1.4, 1.4, 0, 10), W.trim);
    },
    kimono(g, A) {
      const { cr, fill } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam;
      const end = base(g, A, W.main, W.dark, '#ffffff', grow(A, 1.05, 2));
      for (const [x, y] of [[-10, -50], [6, -44], [14, -54], [-6, -30], [10, -24], [-14, -20], [16, -36]]) flower(g, x, y + dy, 2.4, '#fff3f7', W.trim, null);
      fill(g, [[-30, -33 + dy], [30, -33 + dy], [30, -27 + dy], [-30, -27 + dy]], W.trim);
      end();
      if (A.view !== 'side') { A.B(g, s - 9, -61 + dy, s - 3, -48 + dy, s + 2, -34 + dy, LW * 1.6, '#fff8f2', { taper: 0 }); A.B(g, s + 9, -61 + dy, s + 4, -48 + dy, s - 1, -40 + dy, LW * 1.6, '#fff8f2', { taper: 0 }); }
      void cr;
    },
    yukata(g, A) {
      const { cr, fill, oval } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam;
      const end = base(g, A, W.main, W.dark, '#8fa0d8', grow(A, 1.05, 2));
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = LW * 0.4;
      for (const [x, y] of [[-12, -48], [6, -54], [10, -20], [-8, -18]]) { g.beginPath(); g.arc(x, y + dy, 3, Math.PI, 0); g.arc(x + 6, y + dy, 3, Math.PI, 0); g.stroke(); }
      for (const [x, y] of [[-4, -44], [12, -40], [-14, -24]]) { fill(g, oval(x, y + dy, 2.8, 1.7, 0, 12), '#ff8a4c'); fill(g, [[x - 2, y + dy], [x - 5, y - 2 + dy], [x - 5, y + 2 + dy]], '#ff8a4c'); }
      fill(g, [[-30, -33 + dy], [30, -33 + dy], [30, -27 + dy], [-30, -27 + dy]], W.trim); fill(g, [[-30, -30.8 + dy], [30, -30.8 + dy], [30, -29.8 + dy], [-30, -29.8 + dy]], '#ffd45a');
      end();
      if (A.view !== 'side') { A.B(g, s - 9, -61 + dy, s - 3, -48 + dy, s + 2, -34 + dy, LW * 1.5, '#f4f0e8', { taper: 0 }); A.B(g, s + 9, -61 + dy, s + 4, -48 + dy, s - 1, -40 + dy, LW * 1.5, '#f4f0e8', { taper: 0 }); }
      void cr;
    },
    sweater(g, A) {
      const { cr, fill, line } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam;
      const end = base(g, A, W.main, W.dark, '#ffd0a0');
      for (let x = -24; x < 26; x += 4) line(g, [[x, -64 + dy], [x, -8 + dy]], LW * 0.35, 'rgba(150,80,30,0.4)');
      fill(g, [[-30, -17 + dy], [30, -17 + dy], [30, -12 + dy], [-30, -12 + dy]], W.trim);
      const lx = A.view === 'side' ? 8 : s, ly = -40 + dy;
      const leaf = cr([[lx, ly - 7], [lx + 6, ly - 1], [lx, ly + 6], [lx - 6, ly - 1]], true, 6); fill(g, leaf, '#ffd45a'); A.I(g, leaf, LW * 0.5, { closed: true, jit: 0 }); line(g, [[lx, ly - 6], [lx, ly + 7]], LW * 0.4, '#b8701c');
      end();
      const nk = cr([[-12, -61 + dy], [12, -61 + dy], [9, -56 + dy], [-9, -56 + dy]], true, 4); fill(g, nk, W.trim); A.I(g, nk, LW * 0.6, { closed: true, jit: 0.05 });
    },
    puffer(g, A) {
      const { fill, oval } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam, P = grow(A, 1.1, 2);
      const end = base(g, A, W.main, W.dark, '#ffb0a8', P);
      g.strokeStyle = W.dark; g.lineWidth = LW * 0.6;
      for (let y = -54; y < -10; y += 8) { g.beginPath(); g.moveTo(-30, y + dy); for (let x = -30; x <= 30; x += 10) g.quadraticCurveTo(x + 5, y + 2.6 + dy, x + 10, y + dy); g.stroke(); }
      end();
      for (let x = -13; x <= 14; x += 3.4) { const f = oval(x, -60 + dy + Math.sin(x) * 0.5, 2.8, 2.5, 0, 12); fill(g, f, W.trim); }
      A.I(g, [[-15, -58 + dy], [0, -56 + dy], [15, -58 + dy]], LW * 0.4, { light: false, taper: 1 });
      if (A.view !== 'side') for (const y of [-46, -36, -26]) fill(g, oval(s + 1, y + dy, 1.3, 1.3, 0, 10), '#ffffff');
    },
    raincoat(g, A) {
      const { cr, fill, oval } = K(), W = A.G, dy = A.dy, LW = A.LW, s = A.seam, P = grow(A, 1.08, 3);
      const end = base(g, A, W.main, W.dark, '#ffffff', P);
      if (A.view !== 'side') for (const px of [-13, 13 + A.yaw * 4]) { const pk = [[px - 5, -27 + dy], [px + 5, -27 + dy], [px + 5, -19 + dy], [px - 5, -19 + dy]]; fill(g, pk, W.dark); A.I(g, pk, LW * 0.45, { closed: true, jit: 0 }); }
      A.B(g, s, -60 + dy, s + 1.5, -36 + dy, s + 1, -10 + dy, LW * 0.7, null, { taper: 0.4 });
      for (const ty of [-50, -38, -26]) fill(g, oval(A.view === 'side' ? 12 : s + 3.4, ty + dy, 1.3, 1.6, 0, 10), W.trim);
      end();
      if (A.view !== 'side') for (const sd of [-1, 1]) { const f = cr([[s + sd * 1.5, -60 + dy], [s + sd * 12, -62 + dy], [s + sd * 9, -54 + dy]], true, 4); fill(g, f, '#ffe27a'); A.I(g, f, LW * 0.55, { closed: true, jit: 0 }); }
    },
    _default(g, A) { const end = base(g, A, A.G.main || '#888888', A.G.dark || '#555555', '#ffffff'); end(); },
  };
  return { hat, sideHat, hatBack, face, neck, neckReplacesCollar, garment, earsThrough }; // V5-V: sideHat
})();
