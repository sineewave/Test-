'use strict';
// AquaWorld — V5-H 猫邻港湾：五只猫邻居的画法（场景小人 + 立绘），沿用团子的墨线画法（Cat.kit）
/* ============================================
   NEIGHBOR CATS  (drawn with the same kit as js/render/cat.js: variable-width dark ink lines,
   flat fills with a soft shade from the lower right, chibi proportions — head ≈ body)
   HarborCats.draw(ctx, x, y, { id, pose, t, scale, facing, mood, light, prop })
     x,y     ground point under the cat;  scale 1 ≈ 66 px from the ground to the ear tips
     pose    'stand' | 'walk' | 'sit' | 'act' (the neighbor's own activity: brag-whistle, paint, nibble,
             read, spyglass) | 'wave'
     mood    'neutral' | 'happy' | 'talk' | 'sad' | 'surprise' | the neighbor's own: 'proud' (浪伯),
             'shy' (颜颜), 'hungry' (酥饼), 'think' (页先生), 'smug' (小帆)
     light   0..1 scene light (night tint)
   HarborCats.portrait(id, mood, px) → data-URL PNG of the bust (cached), used by Portraits.svg for the
     five ids (so the shared dialogue / gift / 委托板 markup shows them with no other change).
   Five silhouettes:
     hb_lang  浪伯   tall, stooped grey tabby, navy watch cap, cream cable sweater, corncob whistle, notched ear
     hb_yan   颜颜   slim lilac-point, folded ears, plum beret, sage smock with paint smudges, brush
     hb_su    酥饼   round ginger-and-white, floppy toque, tomato kerchief, white apron, ladle
     hb_ye    页先生 slim black tuxedo cat, tall ears, round glasses, long mustard scarf, green vest, book
     hb_fan   小帆   tiny brown tabby kitten, big ears, striped shirt, red neckerchief, tilted sailor cap, plaster
   ============================================ */
const HarborCats = (() => {
  const TAU = Math.PI * 2;
  const K = () => Cat.kit;
  const INK = '#14191f';

  /* ---------- the five looks ---------- */
  const LOOKS = {
    hb_lang: {
      fur: '#a3a9ae', shade: '#80878e', deep: '#646b73', stripe: '#5b626b', muzzle: '#eeebe4', earIn: '#d8a3a0', nose: '#b77477',
      iris0: '#e7e2a0', iris1: '#98a24a', pupil: '#1f2416',
      height: 1.1, bodyW: 0.98, headK: 0.96, ears: 'notch', tail: 'long', stripes: 'tabby', beard: true, brows: 'bushy',
      top: '#efe4cc', topD: '#cdbf9f', topL: '#fffaf0', pattern: 'cable', accent: '#2c4166', accent2: '#c0603e',
    },
    hb_yan: {
      fur: '#f4ede6', shade: '#ddd2ca', deep: '#c7b8b1', point: '#a998ad', muzzle: '#fbf6f1', earIn: '#e7b3bf', nose: '#c98293',
      iris0: '#cfe3ff', iris1: '#6b8fd6', pupil: '#1d2a4a',
      height: 0.94, bodyW: 0.88, headK: 1, ears: 'fold', tail: 'fluffy', stripes: 'point', brows: 'soft',
      top: '#a9c4a1', topD: '#86a37f', topL: '#d4e6cc', pattern: 'smock', accent: '#7b3a63', accent2: '#ffcf5a',
    },
    hb_su: {
      fur: '#f2a95f', shade: '#dc8c44', deep: '#c07332', stripe: '#d17e38', muzzle: '#fff8ee', earIn: '#f2a39a', nose: '#d96f6c',
      iris0: '#ffe3a8', iris1: '#b9773a', pupil: '#2a1a10',
      height: 0.92, bodyW: 1.34, headK: 1.03, ears: 'round', tail: 'short', stripes: 'ginger', brows: 'soft', bib: true,
      top: '#f4c94e', topD: '#d5a933', topL: '#fde79a', pattern: 'apron', accent: '#e0483c', accent2: '#ffffff',
    },
    hb_ye: {
      fur: '#33323b', shade: '#25242c', deep: '#1a1920', muzzle: '#f4f1ea', earIn: '#b98a92', nose: '#c78b93', rim: '#6c6a7c',
      iris0: '#d9f2a6', iris1: '#5ea456', pupil: '#0f1a10',
      height: 1.04, bodyW: 0.86, headK: 0.96, ears: 'tall', tail: 'long', stripes: 'tux', brows: 'none', bib: true, glasses: true,
      top: '#3f6b55', topD: '#2c5040', topL: '#5f8e75', pattern: 'vest', accent: '#e7b84a', accent2: '#b5492f',
    },
    hb_fan: {
      fur: '#bf8f61', shade: '#a27548', deep: '#86603a', stripe: '#7f5934', muzzle: '#f8eddd', earIn: '#f0a9a0', nose: '#d77874',
      iris0: '#fff0a0', iris1: '#e0a22c', pupil: '#2a1a08',
      height: 0.8, bodyW: 0.84, headK: 1.12, ears: 'big', tail: 'kitten', stripes: 'tabby', brows: 'soft', plaster: true,
      top: '#f8f8fb', topD: '#d5dbe6', topL: '#ffffff', pattern: 'stripes', accent: '#e0483c', accent2: '#2c4a7a',
    },
  };
  const IDS = Object.keys(LOOKS);

  /* ---------- helpers ---------- */
  const lerp = (a, b, u) => a + (b - a) * u;
  /** Fill + ink outline. */
  function shape(g, pts, col, LW, o = {}) { K().fill(g, pts, col); K().I(g, pts, LW * (o.w || 1), Object.assign({ closed: true, jit: 0.12 }, o)); }
  /** Soft shade (lower right) and a light (upper left), clipped to a shape. */
  function shadeIn(g, pts, dark, light, cx, cy, rx, ry) {
    const { trace } = K();
    g.save(); trace(g, pts); g.clip();
    if (dark) { g.fillStyle = dark; g.beginPath(); g.ellipse(cx + rx * 0.55, cy + ry * 0.45, rx * 0.9, ry * 0.85, 0.3, 0, TAU); g.fill(); }
    if (light) { g.fillStyle = light; g.beginPath(); g.ellipse(cx - rx * 0.4, cy - ry * 0.45, rx * 0.5, ry * 0.32, -0.4, 0, TAU); g.fill(); }
    g.restore();
  }
  /** A limb as a thick inked stroke (outline + fill) ending in a round paw. */
  function limb(g, pts, w, col, paw, LW) {
    const { line, oval } = K();
    line(g, pts, w + LW * 1.5, INK); line(g, pts, w, col);
    if (paw) { const [x, y] = pts[pts.length - 1]; shape(g, oval(x, y, w * 0.62, w * 0.55, 0, 16), paw, LW, { w: 0.7, jit: 0 }); }
  }

  /* ---------- parts ---------- */
  function ear(g, L, side, hx, hy, R, LW, t) {
    const { cr } = K();
    const twitch = typeof t === 'object' ? t.tw[side > 0 ? 1 : 0] : Math.max(0, Math.sin(t * 0.9 + side * 2.1) - 0.97) * 14; // V5-I: t may be a quantized frame (cached heads)
    const fold = L.ears === 'fold';
    const bx = hx + side * R * (fold ? 0.66 : 0.52), by = hy - R * (fold ? 0.5 : 0.62);
    g.save(); g.translate(bx, by); g.rotate(side * ((fold ? 0.55 : 0.22) + twitch * 0.02));
    let h = R * 0.74, w = R * 0.36, tip = side * 2;
    if (L.ears === 'tall') { h = R * 0.95; w = R * 0.33; }
    if (L.ears === 'big') { h = R * 0.9; w = R * 0.46; tip = side * 3; }
    if (L.ears === 'round') { h = R * 0.55; w = R * 0.36; }
    if (L.ears === 'fold') {
      // folded ear: a small rounded flap tipping forward
      w = R * 0.42; h = R * 0.62;
      const p = cr([[-w, 4], [-w * 0.9, -h * 0.35], [-w * 0.2, -h * 0.7], [w * 0.7, -h * 0.55], [w * 1.0, -h * 0.05], [w, 4]], false, 6).concat([[0, 6]]);
      shape(g, p, L.point || L.fur, LW, { jit: 0.2 });
      const f = cr([[-w * 0.6, -h * 0.4], [-w * 0.1, -h * 0.66], [w * 0.75, -h * 0.5], [w * 0.95, -h * 0.02], [w * 0.2, -h * 0.12]], true, 5);
      shape(g, f, K().mix(L.point || L.fur, '#000000', 0.12), LW * 0.7, { jit: 0.1 });
      g.restore(); return;
    }
    const round = L.ears === 'round' ? 0.6 : 0.2;
    const p = cr([[-w, 4], [-w * 0.86, -h * 0.45], [tip - w * round, -h], [tip + w * round, -h + 1], [w * 0.88, -h * 0.42], [w, 4]], false, 6).concat([[0, 6]]);
    K().fill(g, p, L.point || L.fur);
    K().fill(g, cr([[-w * 0.5, 2], [-w * 0.42, -h * 0.4], [tip * 0.6, -h * 0.76], [w * 0.45, -h * 0.38], [w * 0.52, 2]], false, 5), L.earIn);
    if (L.ears === 'notch' && side > 0) { g.fillStyle = 'rgba(0,0,0,0)'; g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(w * 0.62, -h * 0.62, w * 0.28, 0, TAU); g.fill(); g.restore(); }
    K().I(g, p, LW, { seed: 11 + side * 5, taper: 0.4, light: false, jit: 0.2 });
    if (L.ears === 'notch' && side > 0) K().I(g, K().oval(w * 0.62, -h * 0.62, w * 0.28, w * 0.28, 0, 12).slice(6, 16), LW * 0.6, { taper: 1, light: false, jit: 0 });
    g.restore();
  }
  /** Eyes + brows + mouth + whiskers + blush for a mood (head space). */
  function face(g, L, hx, hy, R, LW, mood, t, look, blinkOk) {
    const { cr, oval, fill, line, B } = K();
    const ex = R * 0.42, ey = hy + R * 0.06, lx = look * R * 0.12;
    const blink = blinkOk && mood !== 'happy' && (typeof t === 'object' ? t.blink : ((t * 0.37 + L.height) % 4.1) > 3.95);
    const eye = (side) => {
      const x = hx + side * ex + lx, y = ey;
      const m = mood;
      if (m === 'happy' || m === 'proud' || blink) {
        const up = blink ? 0.3 : 1;
        B(g, x - R * 0.16, y + 1.5, x, y - R * 0.16 * up, x + R * 0.16, y + 1.5, LW * 1.15, INK, { taper: 0.6 });
        return;
      }
      if (m === 'smug' && side > 0) { B(g, x - R * 0.15, y, x, y - R * 0.04, x + R * 0.15, y, LW * 1.1, INK, { taper: 0.6 }); return; }
      if (m === 'hungry') { // sparkly star eyes
        g.fillStyle = INK; g.beginPath(); g.ellipse(x, y, R * 0.15, R * 0.18, 0, 0, TAU); g.fill();
        g.fillStyle = '#ffd45a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = (i % 2 ? 0.42 : 1) * R * 0.11; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill();
        return;
      }
      const wide = m === 'surprise' ? 1.18 : 1, rx = R * 0.15 * wide, ry = R * 0.19 * wide * (m === 'think' && side < 0 ? 0.25 : 1);
      if (m === 'think' && side < 0) { B(g, x - rx, y, x, y + 1.5, x + rx, y, LW, INK, { taper: 0.5 }); return; }
      const P = oval(x, y, rx, ry, 0, 24);
      const gr = g.createLinearGradient(0, y - ry, 0, y + ry); gr.addColorStop(0, L.iris1); gr.addColorStop(1, L.iris0);
      fill(g, P, gr);
      const pr = m === 'surprise' ? 0.32 : (m === 'shy' ? 0.5 : 0.55), plook = m === 'shy' ? -0.55 : (m === 'think' ? 0.2 : look * 0.6);
      g.fillStyle = L.pupil; g.beginPath(); g.ellipse(x + plook * rx, y + ry * (m === 'shy' ? 0.25 : 0.08) - (m === 'think' ? ry * 0.3 : 0), rx * pr, ry * (m === 'surprise' ? 0.45 : 0.78), 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(20,25,31,0.22)'; g.save(); K().trace(g, P); g.clip(); g.fillRect(x - rx - 1, y - ry - 1, rx * 2 + 2, ry * 0.5); g.restore();
      K().I(g, P, LW * 0.75, { closed: true, jit: 0, light: false });
      // lash line (heavier on top)
      B(g, x - rx * 1.12, y - ry * 0.25, x, y - ry * 1.32, x + rx * 1.12, y - ry * 0.25, LW * 1.1, INK, { taper: 0.7 });
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - rx * 0.32, y - ry * 0.4, rx * 0.34, 0, TAU); g.fill();
      g.beginPath(); g.arc(x + rx * 0.35, y + ry * 0.38, rx * 0.16, 0, TAU); g.fill();
      if (m === 'sad' && side > 0) { g.fillStyle = 'rgba(140,200,255,0.9)'; g.beginPath(); g.ellipse(x + rx * 0.6, y + ry * 1.25 + (typeof t === 'object' ? t.tear : Math.sin(t * 3)) * 0.6, rx * 0.25, ry * 0.32, 0, 0, TAU); g.fill(); }
    };
    // blush
    const bl = mood === 'shy' ? 0.62 : (mood === 'happy' || mood === 'proud' || mood === 'hungry' ? 0.42 : 0.26);
    g.fillStyle = `rgba(255,128,150,${bl})`;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(hx + s * R * 0.6 + lx, hy + R * 0.32, R * 0.17, R * 0.09, 0, 0, TAU); g.fill(); }
    if (mood === 'shy') { g.strokeStyle = 'rgba(200,60,90,0.5)'; g.lineWidth = LW * 0.4; for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(hx + s * R * 0.6 + i * 3 + lx, hy + R * 0.27); g.lineTo(hx + s * R * 0.6 + i * 3 - 1.5 + lx, hy + R * 0.37); g.stroke(); } }
    eye(-1); eye(1);
    // brows
    if (L.brows === 'bushy') {
      const lift = mood === 'surprise' ? -4 : mood === 'sad' ? 1 : mood === 'proud' ? -2 : 0, tilt = mood === 'sad' ? -1 : mood === 'talk' ? 0.4 : 0;
      for (const s of [-1, 1]) {
        const p = cr([[hx + s * R * 0.2 + lx, ey - R * 0.33 + lift - tilt * s * 2], [hx + s * R * 0.42 + lx, ey - R * 0.42 + lift], [hx + s * R * 0.66 + lx, ey - R * 0.3 + lift + tilt * s * 2], [hx + s * R * 0.42 + lx, ey - R * 0.3 + lift]], true, 5);
        shape(g, p, '#f3f1ec', LW * 0.6, { jit: 0.3 });
      }
    } else if (L.brows === 'soft') {
      const lift = mood === 'surprise' ? -3.5 : 0, sad = mood === 'sad' || mood === 'shy';
      for (const s of [-1, 1]) B(g, hx + s * R * 0.28 + lx, ey - R * 0.36 + lift + (sad ? -s * 0 - 2 : 0), hx + s * R * 0.42 + lx, ey - R * 0.42 + lift - (sad ? 2 : 0), hx + s * R * 0.56 + lx, ey - R * 0.36 + lift + (sad ? 2 : 0), LW * 0.7, 'rgba(20,25,31,0.75)', { taper: 1 });
    }
    // nose + mouth
    const nx = hx + lx * 1.2, ny = hy + R * 0.3;
    fill(g, cr([[nx - R * 0.07, ny - R * 0.03], [nx + R * 0.07, ny - R * 0.03], [nx, ny + R * 0.05]], true, 4), L.nose);
    const my = ny + R * 0.06;
    if (mood === 'talk' || mood === 'surprise' || mood === 'hungry' || mood === 'happy') {
      const o = mood === 'surprise' ? 0.11 : mood === 'happy' ? 0.1 : 0.09, h = mood === 'surprise' ? 0.13 : mood === 'talk' ? 0.1 + (typeof t === 'object' ? t.mouth : Math.abs(Math.sin(t * 9))) * 0.04 : 0.09;
      const P = mood === 'surprise' ? oval(nx, my + R * 0.1, R * o * 0.8, R * h, 0, 16) : cr([[nx - R * o * 1.5, my + R * 0.02], [nx + R * o * 1.5, my + R * 0.02], [nx + R * o, my + R * h * 1.4], [nx - R * o, my + R * h * 1.4]], true, 5);
      fill(g, P, '#a84a5c'); K().I(g, P, LW * 0.6, { closed: true, jit: 0, light: false });
      fill(g, oval(nx, my + R * h * (mood === 'surprise' ? 1.4 : 1.1), R * o * 0.7, R * 0.035, 0, 10), '#ff8fa3');
      if (mood === 'hungry') { g.fillStyle = 'rgba(160,215,255,0.9)'; g.beginPath(); g.ellipse(nx + R * 0.16, my + R * 0.22 + (typeof t === 'object' ? t.drool : (t * 8 % 4)), R * 0.035, R * 0.07, 0, 0, TAU); g.fill(); }
    } else if (mood === 'sad' || mood === 'shy') {
      line(g, cr([[nx - R * 0.1, my + R * 0.06], [nx - R * 0.03, my + R * 0.02], [nx + R * 0.04, my + R * 0.06], [nx + R * 0.1, my + R * 0.03]], false, 4), LW * 0.55, INK);
    } else if (mood === 'smug' || mood === 'proud') {
      B(g, nx - R * 0.14, my + R * 0.02, nx + R * 0.02, my + R * 0.12, nx + R * 0.18, my - R * 0.02, LW * 0.7, INK, { taper: 0.5 });
      if (mood === 'smug') fill(g, oval(nx + R * 0.08, my + R * 0.1, R * 0.05, R * 0.06, 0.4, 10), '#ff8fa3');
    } else {
      line(g, cr([[nx - R * 0.13, my + R * 0.03], [nx - R * 0.06, my + R * 0.09], [nx, my + R * 0.02], [nx + R * 0.06, my + R * 0.09], [nx + R * 0.13, my + R * 0.03]], false, 4), LW * 0.55, INK);
    }
    // whiskers
    g.strokeStyle = L.stripes === 'tux' ? 'rgba(240,240,250,0.65)' : 'rgba(20,25,31,0.45)'; g.lineWidth = LW * 0.32; g.lineCap = 'round';
    for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(nx + s * R * 0.3, ny + R * 0.08 + i * 2); g.quadraticCurveTo(nx + s * R * 0.62, ny + R * 0.04 + i * 3, nx + s * R * 0.98, ny + R * 0.02 + i * 4.6); g.stroke(); }
  }

  /** Head (ears, skull, coat pattern, face, hats) centred at (hx,hy), radius R. */
  function head(g, L, id, hx, hy, R, LW, mood, t, look, blinkOk) {
    const { cr, oval, fill, line, B } = K();
    // back hats / long-ear layers
    ear(g, L, -1, hx, hy, R, LW, t); ear(g, L, 1, hx, hy, R, LW, t);
    // skull with cheek fluff
    const fl = L.beard ? 1.12 : 1;
    const P = cr([[hx, hy - R], [hx + R * 0.86, hy - R * 0.62], [hx + R * 1.08, hy - R * 0.02], [hx + R * 1.12 * fl, hy + R * 0.36], [hx + R * 0.86, hy + R * 0.55], [hx + R * 0.42, hy + R * 0.74], [hx, hy + R * 0.78],
      [hx - R * 0.42, hy + R * 0.74], [hx - R * 0.86, hy + R * 0.55], [hx - R * 1.12 * fl, hy + R * 0.36], [hx - R * 1.08, hy - R * 0.02], [hx - R * 0.86, hy - R * 0.62]], true, 6);
    fill(g, P, L.fur);
    const { trace } = K();
    g.save(); trace(g, P); g.clip();
    // coat pattern
    if (L.stripes === 'tabby' || L.stripes === 'ginger') {
      g.strokeStyle = L.stripe; g.lineCap = 'round';
      g.lineWidth = R * 0.08;
      for (const [dx, h] of [[-0.18, 0.3], [0, 0.36], [0.18, 0.3]]) { g.beginPath(); g.moveTo(hx + dx * R, hy - R * 0.98); g.lineTo(hx + dx * R * 0.8, hy - R * (0.98 - h)); g.stroke(); }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.lineWidth = R * (0.07 - i * 0.012); g.beginPath(); g.moveTo(hx + s * R * 1.1, hy + R * (0.02 + i * 0.16)); g.quadraticCurveTo(hx + s * R * 0.92, hy + R * (0.04 + i * 0.16), hx + s * R * (0.76 + i * 0.03), hy + R * (0.12 + i * 0.17)); g.stroke(); }
    }
    if (L.stripes === 'point') { // lilac mask
      const gr = g.createRadialGradient(hx, hy + R * 0.32, R * 0.05, hx, hy + R * 0.28, R * 0.62); gr.addColorStop(0, K().rgba(L.point, 0.45)); gr.addColorStop(0.6, K().rgba(L.point, 0.18)); gr.addColorStop(1, K().rgba(L.point, 0));
      g.fillStyle = gr; g.fillRect(hx - R * 1.2, hy - R * 0.4, R * 2.4, R * 1.3);
    }
    // muzzle / chin
    if (L.stripes !== 'point') {
      const m = cr([[hx - R * 0.5, hy + R * 0.34], [hx - R * 0.26, hy + R * 0.12], [hx, hy + R * 0.2], [hx + R * 0.26, hy + R * 0.12], [hx + R * 0.5, hy + R * 0.34], [hx + R * 0.3, hy + R * 0.7], [hx, hy + R * 0.8], [hx - R * 0.3, hy + R * 0.7]], true, 5);
      fill(g, m, L.muzzle);
      if (L.stripes === 'tux' || L.stripes === 'ginger') fill(g, cr([[hx - R * 0.08, hy + R * 0.18], [hx, hy - R * 0.5], [hx + R * 0.08, hy + R * 0.18]], true, 4), L.muzzle);
    }
    if (L.beard) { // white cheek tufts (old)
      for (const s of [-1, 1]) fill(g, cr([[hx + s * R * 0.62, hy + R * 0.2], [hx + s * R * 1.16, hy + R * 0.3], [hx + s * R * 1.0, hy + R * 0.46], [hx + s * R * 1.14, hy + R * 0.56], [hx + s * R * 0.7, hy + R * 0.6]], true, 4), '#f1efe9');
    }
    // soft shade + light
    g.fillStyle = K().rgba(L.shade, 0.55); g.beginPath(); g.ellipse(hx + R * 0.55, hy + R * 0.35, R * 0.75, R * 0.65, 0.3, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(hx - R * 0.42, hy - R * 0.55, R * 0.42, R * 0.22, -0.4, 0, TAU); g.fill();
    g.restore();
    K().I(g, P, LW, { closed: true, seed: 7 + id.length, jit: 0.16 });
    if (L.rim) { g.save(); trace(g, P); g.clip(); line(g, cr([[hx - R * 0.98, hy + R * 0.1], [hx - R * 0.86, hy - R * 0.55], [hx - R * 0.3, hy - R * 0.94]], false, 5), LW * 0.9, L.rim); g.restore(); }
    face(g, L, hx, hy, R, LW, mood, t, look, blinkOk);
    if (L.glasses) {
      const lx = look * R * 0.12;
      g.strokeStyle = '#c99a4a'; g.lineWidth = LW * 0.75;
      for (const s of [-1, 1]) { const P2 = oval(hx + s * R * 0.42 + lx, hy + R * 0.06, R * 0.28, R * 0.26, 0, 24); fill(g, P2, 'rgba(210,240,255,0.18)'); g.beginPath(); K().trace(g, P2); g.stroke(); }
      line(g, [[hx - R * 0.14 + lx, hy + R * 0.02], [hx + R * 0.14 + lx, hy + R * 0.02]], LW * 0.6, '#c99a4a');
      g.fillStyle = 'rgba(255,255,255,0.55)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(hx + s * R * 0.42 + lx - R * 0.1, hy - R * 0.06, R * 0.06, R * 0.03, -0.6, 0, TAU); g.fill(); }
    }
    if (L.plaster) { g.save(); g.translate(hx + R * 0.5, hy - R * 0.32); g.rotate(-0.5); shape(g, [[-R * 0.16, -R * 0.06], [R * 0.16, -R * 0.06], [R * 0.16, R * 0.06], [-R * 0.16, R * 0.06]], '#f7d3b0', LW * 0.5, { jit: 0 }); g.fillStyle = 'rgba(160,110,80,0.6)'; g.fillRect(-R * 0.03, -R * 0.03, R * 0.06, R * 0.06); g.restore(); }
    hat(g, L, id, hx, hy, R, LW, t);
  }

  function hat(g, L, id, hx, hy, R, LW, t) {
    const { cr, oval, fill, line } = K();
    if (id === 'hb_lang') { // navy watch cap, rolled cuff
      const top = cr([[hx - R * 0.86, hy - R * 0.48], [hx - R * 0.72, hy - R * 0.98], [hx, hy - R * 1.2], [hx + R * 0.72, hy - R * 0.98], [hx + R * 0.86, hy - R * 0.48]], false, 6).concat([[hx + R * 0.86, hy - R * 0.44], [hx - R * 0.86, hy - R * 0.44]]);
      fill(g, top, L.accent); g.save(); K().trace(g, top); g.clip(); g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = LW * 0.5; for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(hx + i * R * 0.13, hy - R * 1.25); g.lineTo(hx + i * R * 0.13, hy - R * 0.4); g.stroke(); } g.restore();
      K().I(g, top, LW, { closed: true, jit: 0.1 });
      const cuff = cr([[hx - R * 0.95, hy - R * 0.62], [hx, hy - R * 0.76], [hx + R * 0.95, hy - R * 0.62], [hx + R * 0.98, hy - R * 0.4], [hx, hy - R * 0.52], [hx - R * 0.98, hy - R * 0.4]], true, 5);
      shape(g, cuff, '#24365a', LW);
      fill(g, oval(hx + R * 0.5, hy - R * 0.55, R * 0.09, R * 0.07, 0, 10), L.accent2);
    } else if (id === 'hb_yan') { // plum beret, tilted
      g.save(); g.translate(hx + R * 0.12, hy - R * 0.94); g.rotate(0.22);
      const b = oval(0, 0, R * 0.7, R * 0.28, 0, 32); shape(g, b, L.accent, LW);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(-R * 0.25, -R * 0.1, R * 0.35, R * 0.1, 0, 0, TAU); g.fill();
      line(g, [[0, -R * 0.3], [R * 0.05, -R * 0.46]], LW * 1.3, INK); line(g, [[0, -R * 0.3], [R * 0.05, -R * 0.46]], LW * 0.7, L.accent);
      fill(g, oval(R * 0.42, R * 0.05, R * 0.08, R * 0.06, 0, 10), '#6fb2ff'); fill(g, oval(R * 0.56, -R * 0.02, R * 0.06, R * 0.05, 0, 10), L.accent2);
      g.restore();
    } else if (id === 'hb_su') { // floppy apprentice toque
      const sway = (typeof t === 'object' ? t.sway : Math.sin(t * 1.6)) * R * 0.04;
      const top = cr([[hx - R * 0.6, hy - R * 0.72], [hx - R * 0.9, hy - R * 1.1], [hx - R * 0.5, hy - R * 1.5], [hx + sway, hy - R * 1.42], [hx + R * 0.55, hy - R * 1.55], [hx + R * 1.02 + sway, hy - R * 1.2], [hx + R * 0.62, hy - R * 0.72]], true, 6);
      shape(g, top, '#fbfbf6', LW); shadeIn(g, top, 'rgba(160,170,190,0.35)', null, hx, hy - R * 1.1, R * 0.8, R * 0.4);
      const band = cr([[hx - R * 0.66, hy - R * 0.84], [hx, hy - R * 0.94], [hx + R * 0.66, hy - R * 0.84], [hx + R * 0.68, hy - R * 0.62], [hx, hy - R * 0.72], [hx - R * 0.68, hy - R * 0.62]], true, 5);
      shape(g, band, '#f1efe6', LW * 0.9);
    } else if (id === 'hb_fan') { // tilted sailor cap
      g.save(); g.translate(hx + R * 0.18, hy - R * 0.92); g.rotate(0.24);
      const top = oval(0, -R * 0.08, R * 0.6, R * 0.22, 0, 28); shape(g, top, '#ffffff', LW);
      const band = cr([[-R * 0.5, -R * 0.02], [R * 0.5, -R * 0.02], [R * 0.46, R * 0.2], [-R * 0.46, R * 0.2]], true, 3); shape(g, band, L.accent2, LW * 0.9);
      fill(g, oval(R * 0.36, R * 0.08, R * 0.07, R * 0.07, 0, 10), '#ffd45a');
      g.restore();
      // ribbon tails fluttering
      const fl = (typeof t === 'object' ? t.rib : Math.sin(t * 4)) * R * 0.05;
      for (const k of [0, 1]) { const p = cr([[hx - R * 0.32, hy - R * 0.8], [hx - R * (0.52 + k * 0.08), hy - R * (0.62 - k * 0.1) + fl], [hx - R * (0.6 + k * 0.08), hy - R * (0.48 - k * 0.1) + fl], [hx - R * (0.5 + k * 0.06), hy - R * (0.45 - k * 0.1)], [hx - R * 0.26, hy - R * 0.74]], true, 4); shape(g, p, L.accent2, LW * 0.6, { jit: 0 }); }
    }
  }

  /** Torso + outfit. */
  function torso(g, L, id, bx, by, BW, BH, LW, t, sit) {
    const { cr, oval, fill, line, mix } = K();
    const w = BW, h = BH;
    const P = cr([[bx - w * 0.52, by - h], [bx - w * 0.8, by - h * 0.62], [bx - w * 0.98, by - h * 0.2], [bx - w * 0.82, by - 1], [bx + w * 0.82, by - 1], [bx + w * 0.98, by - h * 0.2], [bx + w * 0.8, by - h * 0.62], [bx + w * 0.52, by - h]], true, 6);
    fill(g, P, L.top);
    const { trace } = K();
    g.save(); trace(g, P); g.clip();
    const pat = L.pattern;
    if (pat === 'cable') { // aran cable knit
      g.strokeStyle = L.topD; g.lineWidth = LW * 0.55;
      for (const cx of [-w * 0.5, 0, w * 0.5]) { g.beginPath(); for (let y = by - h; y < by; y += 6) { g.moveTo(bx + cx - 3, y); g.quadraticCurveTo(bx + cx + 3, y + 3, bx + cx - 3, y + 6); g.moveTo(bx + cx + 3, y); g.quadraticCurveTo(bx + cx - 3, y + 3, bx + cx + 3, y + 6); } g.stroke(); }
      g.lineWidth = LW * 0.4; for (const cx of [-w * 0.25, w * 0.25]) { g.beginPath(); g.moveTo(bx + cx, by - h); g.lineTo(bx + cx, by); g.stroke(); }
      fill(g, [[bx - w, by - 7], [bx + w, by - 7], [bx + w, by], [bx - w, by]], L.topD);
    } else if (pat === 'smock') {
      g.fillStyle = L.topD; g.fillRect(bx - w, by - 6, w * 2, 6);
      for (const [dx, dy, c, r] of [[-0.4, 0.5, '#6fb2ff', 0.13], [0.3, 0.35, '#ffcf5a', 0.11], [0.1, 0.7, '#ff8fa3', 0.1], [-0.15, 0.25, '#7b3a63', 0.07], [0.5, 0.7, '#6fb2ff', 0.07]]) { g.fillStyle = c; g.beginPath(); g.ellipse(bx + dx * w, by - h + dy * h, r * w, r * w * 0.8, 0.4, 0, TAU); g.fill(); }
    } else if (pat === 'apron') {
      const ap = cr([[bx - w * 0.5, by - h * 0.72], [bx + w * 0.5, by - h * 0.72], [bx + w * 0.72, by - 2], [bx - w * 0.72, by - 2]], true, 3);
      fill(g, ap, '#fffdf6'); K().I(g, ap, LW * 0.6, { closed: true, jit: 0.05 });
      fill(g, [[bx - w * 0.22, by - h * 0.45], [bx + w * 0.22, by - h * 0.45], [bx + w * 0.22, by - h * 0.25], [bx - w * 0.22, by - h * 0.25]], '#f2ece0');
      line(g, [[bx - w * 0.9, by - h * 0.52], [bx + w * 0.9, by - h * 0.52]], LW * 0.9, '#e9e2d2');
      g.fillStyle = 'rgba(200,120,60,0.35)'; g.beginPath(); g.ellipse(bx + w * 0.25, by - h * 0.18, w * 0.08, w * 0.05, 0, 0, TAU); g.fill();
    } else if (pat === 'vest') {
      fill(g, [[bx - w * 0.2, by - h], [bx + w * 0.2, by - h], [bx + w * 0.12, by], [bx - w * 0.12, by]], L.muzzle);
      for (const yy of [0.4, 0.62, 0.84]) fill(g, oval(bx + w * 0.3, by - h + yy * h, 1.8, 1.8, 0, 8), L.accent);
    } else if (pat === 'stripes') {
      g.fillStyle = L.accent2; for (let y = by - h * 0.72; y < by; y += 7.5) g.fillRect(bx - w, y, w * 2, 3.4);
    }
    g.fillStyle = 'rgba(20,30,50,0.2)'; g.beginPath(); g.ellipse(bx + w * 0.62, by - h * 0.35, w * 0.55, h * 0.7, 0.15, 0, TAU); g.fill();
    g.restore();
    K().I(g, P, LW, { closed: true, seed: 31 + id.length, jit: 0.12 });
    // collar pieces
    if (id === 'hb_su') { const k = cr([[bx - w * 0.5, by - h * 1.02], [bx, by - h * 0.86], [bx + w * 0.5, by - h * 1.02], [bx + w * 0.2, by - h * 0.74], [bx, by - h * 0.66], [bx - w * 0.2, by - h * 0.74]], true, 4); shape(g, k, L.accent, LW * 0.9); }
    if (id === 'hb_fan') { const k = cr([[bx - w * 0.55, by - h * 1.02], [bx + w * 0.55, by - h * 1.02], [bx + w * 0.1, by - h * 0.7], [bx, by - h * 0.52], [bx - w * 0.1, by - h * 0.7]], true, 4); shape(g, k, L.accent, LW * 0.9); }
    if (id === 'hb_lang') { // corncob whistle on a cord
      line(g, cr([[bx - w * 0.4, by - h * 1.0], [bx - w * 0.1, by - h * 0.6], [bx + w * 0.3, by - h * 0.98]], false, 6), LW * 0.45, '#7a4e2a');
      g.save(); g.translate(bx - w * 0.08, by - h * 0.56); g.rotate(0.5);
      const wh = [[-6, -2.6], [6, -2.6], [6, 2.6], [-6, 2.6]]; shape(g, wh, '#e8c26a', LW * 0.6, { jit: 0 });
      g.fillStyle = 'rgba(150,100,40,0.55)'; for (let i = -4; i <= 4; i += 2.6) for (const yy of [-1, 1]) { g.beginPath(); g.arc(i, yy, 0.8, 0, TAU); g.fill(); }
      g.restore();
    }
    if (id === 'hb_ye') { // long mustard scarf with stripes, one tail trailing
      const fl = (typeof t === 'object' ? t.fl : Math.sin(t * 1.3)) * 2;
      const tail = cr([[bx + w * 0.3, by - h * 0.95], [bx + w * 0.55, by - h * 0.5], [bx + w * 0.6 + fl, by - h * 0.05], [bx + w * 0.3 + fl, by - h * 0.02], [bx + w * 0.18, by - h * 0.85]], true, 5);
      const wrap = cr([[bx - w * 0.68, by - h * 1.06], [bx, by - h * 0.9], [bx + w * 0.68, by - h * 1.06], [bx + w * 0.7, by - h * 0.82], [bx, by - h * 0.7], [bx - w * 0.7, by - h * 0.82]], true, 5);
      for (const p of [tail, wrap]) { fill(g, p, L.accent); g.save(); trace(g, p); g.clip(); g.fillStyle = L.accent2; for (let y = by - h * 1.1; y < by; y += 9) g.fillRect(bx - w, y, w * 2, 2.6); g.restore(); K().I(g, p, LW * 0.85, { closed: true, jit: 0.1 }); }
      for (let i = 0; i < 4; i++) line(g, [[bx + w * 0.34 + i * 2.2 + fl, by - h * 0.03], [bx + w * 0.34 + i * 2.2 + fl, by + 3]], LW * 0.45, L.accent);
    }
    void mix; void sit;
  }

  function tail(g, L, bx, by, BW, LW, t, pose) {
    const { line, cr } = K();
    const sw = Math.sin(t * (pose === 'walk' ? 3.2 : 1.3)) * 4;
    const len = L.tail === 'short' ? 0.55 : L.tail === 'kitten' ? 0.8 : 1;
    // rises from the lower back, arcs out to the side and curls up past the hip
    const x0 = bx - BW * 0.55, y0 = by - 6;
    const ctrl = [[x0, y0], [x0 - 14 * len, y0 - 2], [x0 - 22 * len, y0 - 14 * len], [x0 - 20 * len + sw * 0.5, y0 - 30 * len], [x0 - 12 * len + sw, y0 - 38 * len]];
    const pts = cr(ctrl, false, 5);
    const w = L.tail === 'fluffy' ? 10 : L.tail === 'short' ? 10 : 7;
    line(g, pts, w + LW * 1.6, INK); line(g, pts, w, L.point || L.fur);
    const n = pts.length - 1;
    if (L.stripes === 'tabby' || L.stripes === 'ginger') { g.strokeStyle = L.stripe; g.lineWidth = w * 0.45; for (const u of [0.35, 0.6, 0.85]) { const p = pts[Math.round(u * n)], q = pts[Math.min(n, Math.round(u * n) + 1)]; const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; g.beginPath(); g.moveTo(p[0] - Math.cos(a) * w * 0.45, p[1] - Math.sin(a) * w * 0.45); g.lineTo(p[0] + Math.cos(a) * w * 0.45, p[1] + Math.sin(a) * w * 0.45); g.stroke(); } }
    const tip = pts[n];
    if (L.pattern === 'smock') { g.fillStyle = '#6fb2ff'; g.beginPath(); g.arc(tip[0], tip[1], w * 0.5, 0, TAU); g.fill(); }
    if (L.stripes === 'tux') { g.fillStyle = L.muzzle; g.beginPath(); g.arc(tip[0], tip[1], w * 0.42, 0, TAU); g.fill(); }
  }

  /* ---------- props ---------- */
  function prop(g, L, id, kind, x, y, LW, t) {
    const { oval, fill, line, cr } = K();
    if (kind === 'brush') { line(g, [[x, y], [x + 4, y - 16]], LW * 1.6, INK); line(g, [[x, y], [x + 4, y - 16]], LW * 0.9, '#b8864e'); fill(g, oval(x + 4.5, y - 18, 2, 3.2, 0.25, 10), '#6fb2ff'); return; }
    if (kind === 'ladle') { line(g, [[x, y], [x + 3, y - 18]], LW * 1.6, INK); line(g, [[x, y], [x + 3, y - 18]], LW * 0.9, '#c8a06a'); shape(g, oval(x + 4, y - 21, 5, 3.6, 0, 14), '#d9b27a', LW * 0.6, { jit: 0 }); return; }
    if (kind === 'onigiri') { const p = cr([[x - 6, y + 3], [x, y - 7], [x + 6, y + 3]], true, 5); shape(g, p, '#fbfbf6', LW * 0.6, { jit: 0 }); fill(g, [[x - 3.4, y], [x + 3.4, y], [x + 3.4, y + 3.5], [x - 3.4, y + 3.5]], '#2c3b2c'); return; }
    if (kind === 'book') {
      const flip = Math.max(0, Math.sin(t * 0.6) - 0.85) * 6;
      const l = cr([[x - 14, y - 3], [x - 1, y], [x - 1, y + 9], [x - 14, y + 6]], true, 3), r = cr([[x + 1, y], [x + 14, y - 3], [x + 14, y + 6], [x + 1, y + 9]], true, 3);
      shape(g, l, '#f6efdc', LW * 0.6, { jit: 0 }); shape(g, r, '#f6efdc', LW * 0.6, { jit: 0 });
      g.strokeStyle = 'rgba(80,70,60,0.4)'; g.lineWidth = 0.8; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x - 12, y + i * 2.2); g.lineTo(x - 3, y + 2 + i * 2.2); g.moveTo(x + 3, y + 2 + i * 2.2); g.lineTo(x + 12, y + i * 2.2); g.stroke(); }
      line(g, [[x - 15, y + 7], [x, y + 11], [x + 15, y + 7]], LW * 0.9, '#3f6b55');
      if (flip > 0) { const p = cr([[x + 1, y], [x + 8 - flip, y - 6 - flip], [x + 8 - flip, y + 3 - flip], [x + 1, y + 9]], true, 3); shape(g, p, '#fffaf0', LW * 0.5, { jit: 0 }); }
      return;
    }
    if (kind === 'spyglass') { g.save(); g.translate(x, y); g.rotate(-0.35); const tb = [[-2, -3], [16, -4], [16, 4], [-2, 3]]; shape(g, tb, '#c99a4a', LW * 0.7, { jit: 0 }); shape(g, [[16, -5], [22, -5.5], [22, 5.5], [16, 5]], '#8a6230', LW * 0.7, { jit: 0 }); g.restore(); return; }
    if (kind === 'rod') { line(g, [[x, y], [x + 30, y - 34]], LW * 1.5, INK); line(g, [[x, y], [x + 30, y - 34]], LW * 0.8, '#a8763e'); g.strokeStyle = 'rgba(240,240,240,0.7)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x + 30, y - 34); g.quadraticCurveTo(x + 40, y - 10, x + 42, y + 30); g.stroke(); return; }
    if (kind === 'sketch') { g.save(); g.translate(x, y); g.rotate(-0.15); shape(g, [[-10, -8], [10, -8], [10, 8], [-10, 8]], '#fffaf0', LW * 0.6, { jit: 0 }); g.fillStyle = '#6fb2ff'; g.fillRect(-7, 1, 14, 4); g.fillStyle = '#ffcf5a'; g.beginPath(); g.arc(4, -3, 2.4, 0, TAU); g.fill(); g.restore(); return; }
  }

  /* ---------- V5-I: cached head / torso bitmaps (the js/render/cat.js approach) ----------
     The five neighbours were drawn stroke by stroke every frame (~110 draw calls each). The head and the torso are now
     rendered once per (neighbour, mood, quantized animation frame, size bucket) into small offscreen canvases; the
     shadow, tail, legs, arms and props stay live, so walking / waving / the activities animate as before. */
  const _bm = new Map(); let _bmHit = 0, _bmMiss = 0;
  const BM_MAX = 160;
  const q2 = v => Math.round(v * 2) / 2;
  /** The head / scarf animation of a moment, quantized (a few steps per wiggle; eyes / look in 1/8 steps). */
  function frameOf(t, L, mood, blinkOk) {
    const tw = [-1, 1].map(s => Math.round(Math.max(0, Math.sin(t * 0.9 + s * 2.1) - 0.97) * 14 / 0.14) * 0.14);
    return { tw, blink: !!blinkOk && mood !== 'happy' && ((t * 0.37 + L.height) % 4.1) > 3.95, tear: Math.round(Math.sin(t * 3)), mouth: q2(Math.abs(Math.sin(t * 9))),
      drool: Math.floor(t * 8 % 4), sway: q2(Math.sin(t * 1.6)), rib: q2(Math.sin(t * 4)), fl: q2(Math.sin(t * 1.3)) };
  }
  /** Blit a cached bitmap of fn(g) drawn in local units over the box (x0,y0,w,h), at the device resolution of ctx. */
  function cached(ctx, key, x0, y0, w, h, fn) {
    const m = ctx.getTransform(), ks = Math.hypot(m.a, m.b) || 1;
    const b = Math.ceil(Math.log2(Math.max(0.05, ks)) * 4 - 1e-6), kq = Math.pow(2, b / 4), k2 = key + '|' + b;
    let bm = _bm.get(k2);
    if (bm) { _bm.delete(k2); _bm.set(k2, bm); _bmHit++; }
    else {
      _bmMiss++;
      const pad = 1, cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * kq) + pad * 2); cv.height = Math.max(1, Math.ceil(h * kq) + pad * 2);
      const g = cv.getContext('2d');
      g.setTransform(kq, 0, 0, kq, -x0 * kq + pad, -y0 * kq + pad);
      fn(g);
      bm = { cv, x: x0 - pad / kq, y: y0 - pad / kq, w: cv.width / kq, h: cv.height / kq };
      _bm.set(k2, bm); if (_bm.size > BM_MAX) _bm.delete(_bm.keys().next().value);
    }
    ctx.drawImage(bm.cv, bm.x, bm.y, bm.w, bm.h);
  }
  function headC(ctx, L, id, hx, hy, R, LW, mood, Q, look) {
    const lq = Math.round(look * 8) / 8;
    const key = `H|${id}|${mood}|${lq}|${Q.blink ? 1 : 0}|${Q.tw.join(',')}|${mood === 'talk' ? Q.mouth : ''}|${mood === 'hungry' ? Q.drool : ''}|${mood === 'sad' ? Q.tear : ''}|${id === 'hb_su' ? Q.sway : ''}|${id === 'hb_fan' ? Q.rib : ''}|${LW.toFixed(2)}|${R}`;
    ctx.save(); ctx.translate(hx, hy);
    cached(ctx, key, -R * 1.55, -R * 1.9, R * 3.1, R * 2.85, g => head(g, L, id, 0, 0, R, LW, mood, Q, lq, true));
    ctx.restore();
  }
  function torsoC(ctx, L, id, by, BW, BH, LW, Q, sit) {
    const key = `T|${id}|${sit ? 1 : 0}|${id === 'hb_ye' ? Q.fl : ''}|${LW.toFixed(2)}|${BW}|${BH}`;
    ctx.save(); ctx.translate(0, by);
    cached(ctx, key, -BW * 1.3 - 6, -BH * 1.25 - 6, BW * 2.6 + 12, BH * 1.25 + 16, g => torso(g, L, id, 0, 0, BW, BH, LW, Q, sit));
    ctx.restore();
  }

  /* ---------- the figure ---------- */
  /** Draw a whole neighbor at ground point (x,y) in caller space. */
  function draw(ctx, x, y, o = {}) {
    const id = o.id, L = LOOKS[id]; if (!L || typeof Cat === 'undefined') return;
    const t = o.t || 0, pose = o.pose || 'stand', facing = o.facing || 1, mood = o.mood || 'neutral';
    const k = (o.scale || 1) * 0.58 * L.height;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k * facing, k);
    const LW = Math.max(2.4, 3.1 / Math.max(0.5, k * 0.9));
    // shadow
    ctx.fillStyle = 'rgba(10,20,30,0.22)'; ctx.beginPath(); ctx.ellipse(0, 1, 28 * L.bodyW, 5.5, 0, 0, TAU); ctx.fill();
    const walk = pose === 'walk', sit = pose === 'sit';
    // V5-I: standing / sitting still (the market stalls, chats, the dock) → legs, arms and torso are one cached bitmap;
    // the idle bob is quantized to 5 steps so it still breathes
    const still = (pose === 'stand' || sit) && !o.prop;
    const bob0 = walk ? Math.abs(Math.cos(t * 8)) * 2.6 : Math.sin(t * 2.1 + L.height * 3) * 0.9;
    const step = walk ? Math.sin(t * 8) : 0, bob = still ? Math.round(bob0 / 0.45) * 0.45 : bob0;
    const BW = 23 * L.bodyW, BH = (sit ? 30 : 38) * (id === 'hb_lang' ? 1.08 : 1), by = (sit ? -4 : -7) - bob;
    const R = 26 * L.headK;
    const stoop = id === 'hb_lang' ? 3 : 0;
    const hx = stoop, hy = by - BH - R * 0.62 + (sit ? 2 : 0);
    // tail (behind)
    tail(ctx, L, 0, by + 4, BW, LW, t, pose);
    const act = pose === 'act', wave = pose === 'wave';
    const sh = [[-BW * 0.66, by - BH * 0.82], [BW * 0.66, by - BH * 0.82]];
    const armSw = walk ? step * 6 : 0;
    const pawFur = L.stripes === 'point' ? L.point : (L.muzzle || L.fur);
    const Q = frameOf(t, L, mood, true); // V5-I: cached torso + head
    const legsAndBackArm = g => {
      const { oval } = K();
      if (sit) {
        for (const s of [-1, 1]) shape(g, oval(s * 10 + 6, -3, 9, 5, 0, 16), L.muzzle || L.fur, LW, { w: 0.8 });
      } else {
        for (const s of [-1, 1]) { const lift = walk ? Math.max(0, s * step) * 4 : 0, dx = walk ? s * step * 4 : 0; limb(g, [[s * 9, by - 4], [s * 9 + dx, -3 - lift]], 9, L.top === '#f8f8fb' ? '#2c4a7a' : K().mix(L.fur, '#000000', 0.08), null, LW); shape(g, oval(s * 9 + dx + 2, -3 - lift, 8, 4.6, 0, 16), L.muzzle && L.stripes !== 'point' ? L.muzzle : L.fur, LW, { w: 0.8 }); }
      }
      limb(g, [sh[0], [-BW * 0.92 - armSw, by - BH * 0.35]], 9, L.topD || L.top, pawFur, LW);
    };
    const look = o.look ?? (walk ? 0.6 : Math.sin(t * 0.31 + L.height * 7) * 0.5);
    if (still) {
      const key = `B|${id}|${sit ? 1 : 0}|${bob.toFixed(2)}|${id === 'hb_ye' ? Q.fl : ''}|${LW.toFixed(2)}`;
      cached(ctx, key, -BW * 1.3 - 14, by - BH * 1.25 - 6, BW * 2.6 + 28, BH * 1.25 - by + 12, g => {
        legsAndBackArm(g);
        torso(g, L, id, 0, by, BW, BH, LW, Q, sit);
        limb(g, [sh[1], [BW * 0.92, by - BH * 0.35]], 9, L.top, pawFur, LW); // the front arm at rest (clear of the head)
      });
      headC(ctx, L, id, hx, hy, R, LW, mood, Q, look);
      ctx.restore();
      return;
    }
    legsAndBackArm(ctx);
    // body
    torsoC(ctx, L, id, by, BW, BH, LW, Q, sit);
    // head
    headC(ctx, L, id, hx, hy, R, LW, mood, Q, look);
    // front arm + activity prop
    let paw;
    if (wave) { const a = Math.sin(t * 9) * 0.3; paw = [BW * 1.05 + Math.cos(-1.3 + a) * 6, by - BH * 1.25 + Math.sin(-1.3 + a) * 6]; }
    else if (act) {
      if (id === 'hb_lang') { const u = (Math.sin(t * 1.1) + 1) / 2; paw = [lerp(BW * 0.8, BW * 0.2, u), lerp(by - BH * 0.35, hy + R * 0.55, u)]; }
      else if (id === 'hb_yan') paw = [BW * 1.0 + Math.sin(t * 2.2) * 3, by - BH * 0.75 + Math.cos(t * 2.2) * 2];
      else if (id === 'hb_su') { const u = (Math.sin(t * 2.4) + 1) / 2; paw = [lerp(BW * 0.6, BW * 0.18, u), lerp(by - BH * 0.4, hy + R * 0.62, u)]; }
      else if (id === 'hb_ye') paw = [BW * 0.4, by - BH * 0.55];
      else paw = [BW * 0.45, hy + R * 0.18];
    } else paw = [BW * 0.92 + armSw, by - BH * 0.35];
    if (act && id === 'hb_ye') { prop(ctx, L, id, 'book', 0, by - BH * 0.62, LW, t); limb(ctx, [sh[0], [-BW * 0.35, by - BH * 0.5]], 9, L.topD || L.top, pawFur, LW); }
    if (act && id === 'hb_fan') prop(ctx, L, id, 'spyglass', BW * 0.3, hy + R * 0.12, LW, t);
    limb(ctx, [sh[1], paw], 9, L.top, pawFur, LW);
    if (act && id === 'hb_yan') prop(ctx, L, id, 'brush', paw[0], paw[1], LW, t);
    if (act && id === 'hb_su') prop(ctx, L, id, 'onigiri', paw[0] + 2, paw[1] - 4, LW, t);
    if (o.prop) prop(ctx, L, id, o.prop, paw[0], paw[1], LW, t);
    // musical note while the old fisherman toots his whistle
    if (act && id === 'hb_lang' && Math.sin(t * 1.1) > 0.7) { ctx.fillStyle = INK; ctx.font = '700 14px sans-serif'; ctx.fillText('♪', hx + R * 0.7, hy - R * 0.2 - (t * 10 % 8)); }
    // night tint
    ctx.restore();
  }

  /* ---------- portraits ---------- */
  const _pcache = new Map();
  /** Bust portrait as a PNG data URL (cached per id × mood × size). */
  function portrait(id, mood = 'neutral', px = 120) {
    const key = `${id}|${mood}|${px}`; let u = _pcache.get(key); if (u) return u;
    const L = LOOKS[id]; if (!L || typeof document === 'undefined') return '';
    const S = Math.round(px * 2), cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), k = S / 120;
    g.scale(k, k);
    // bust: head big, shoulders cropped by the frame
    const R = 37 * (L.headK > 1.05 ? 1.03 : 1), hx = 60, hy = 60;
    const LW = 2.6;
    g.save();
    const BW = 34 * Math.min(1.25, L.bodyW), BH = 46;
    torso(g, L, id, 60, 136, BW, BH, LW, 0.6, false);
    head(g, L, id, hx, hy, R, LW, mood, 1.3, 0, false);
    if (mood === 'surprise') { g.fillStyle = INK; g.font = '900 16px sans-serif'; g.fillText('!', 96, 26); }
    if (mood === 'think') { g.fillStyle = INK; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(92 + i * 6, 22 - i * 2, 1.6 + i * 0.4, 0, TAU); g.fill(); } }
    if (mood === 'shy') { g.strokeStyle = '#6fb2ff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(94, 30); g.quadraticCurveTo(99, 36, 96, 40); g.quadraticCurveTo(92, 36, 94, 30); g.stroke(); }
    g.restore();
    u = cv.toDataURL('image/png');
    _pcache.set(key, u);
    return u;
  }

  return { draw, portrait, LOOKS, IDS, stats: () => ({ cache: _bm.size, hits: _bmHit, miss: _bmMiss }), clearCache: () => _bm.clear(), MOODS: ['neutral', 'happy', 'talk', 'sad', 'surprise'], SPECIAL: { hb_lang: 'proud', hb_yan: 'shy', hb_su: 'hungry', hb_ye: 'think', hb_fan: 'smug' } };
})();

/* ---------- Portraits.svg learns the five neighbors (dialogue, gift picker, 委托板, town labels) ---------- */
(() => {
  if (typeof Portraits === 'undefined') return;
  Object.assign(Portraits.BG, { hb_lang: '#dfe6ee', hb_yan: '#efe4f0', hb_su: '#ffe8cf', hb_ye: '#e3eee0', hb_fan: '#dde8f6' });
  const orig = Portraits.svg;
  Portraits.svg = function (id, opts = {}) {
    if (!HarborCats.LOOKS[id]) return orig.call(this, id, opts);
    const size = opts.size || 120, url = HarborCats.portrait(id, opts.mood || 'neutral', Math.min(160, Math.max(48, size)));
    return `<img class="portrait pt-${id} hb-portrait${opts.cls ? ' ' + opts.cls : ''}" src="${url}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  };
})();
