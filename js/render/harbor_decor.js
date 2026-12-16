'use strict';
// AquaWorld — V5-H 猫邻港湾：新鱼缸装饰 + 新衣柜单品（画法沿用 decor.js / cat_wear.js）
/* ============================================
   Decor (bodies cached as sprites by js/render/decor.js, animated bits per frame):
     deco_paintfloat 彩绘浮球  (颜颜's market stall / her first heart event)
     deco_seaglow    海灯花    (grown in the harbor garden from 页先生's seeds; glows)
     deco_bottleship 瓶中船    (浪伯 · 9 hearts)       deco_easel   颜颜的画架 (颜颜 · 9 hearts)
     deco_starshell  星图海螺  (页先生 · 6 hearts)     deco_driftbottle 漂流瓶 (小帆 · 9 hearts)
   Wardrobe (drawn on 团子 by CatWear, same ids as WARDROBE_ITEMS):
     hb_sweater 老海的渔夫毛衣 (body · 浪伯 6♥) · hb_whistle 小帆的铜哨子 (neck · 小帆 3♥)
     hb_scarf   守夜围巾 (neck · 页先生 9♥)
   ============================================ */
(() => {
  if (typeof DECOR_DEFS === 'undefined' || typeof Decor === 'undefined' || typeof Env === 'undefined') return;
  Object.assign(DECOR_DEFS, {
    deco_paintfloat:  { name: '彩绘浮球',   beauty: 10, set: 'harbor', plant: 0,   w: 44,  h: 70 },
    deco_seaglow:     { name: '海灯花',     beauty: 14, set: 'reef',   plant: 0.6, w: 58,  h: 74 },
    deco_bottleship:  { name: '瓶中船',     beauty: 40, set: 'harbor', plant: 0,   w: 110, h: 64 },
    deco_easel:       { name: '颜颜的画架', beauty: 32, set: 'harbor', plant: 0,   w: 70,  h: 104 },
    deco_starshell:   { name: '星图海螺',   beauty: 28, set: 'reef',   plant: 0,   w: 70,  h: 50 },
    deco_driftbottle: { name: '漂流瓶',     beauty: 22, set: 'harbor', plant: 0,   w: 64,  h: 40 },
  });
  const T = Env.TAU || Math.PI * 2, C = Env.css;
  const glowAt = (ctx, x, y, r, col, a) => { if (typeof drawGlow === 'function') drawGlow(ctx, x, y, r, col, a); };
  const glass = (g, path, tint) => { path(); g.fillStyle = tint; g.fill(); path(); g.strokeStyle = 'rgba(220,240,245,0.75)'; g.lineWidth = 1.4; g.stroke(); };
  Object.assign(Decor.body, {
    deco_paintfloat(g, s, rnd) {
      // a glass fishing float on a rope, painted with little waves
      g.strokeStyle = 'rgb(168,140,96)'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(4 * s, -14 * s, 0, -24 * s); g.stroke();
      Env.rock(g, 0, 3 * s, 22 * s, 7 * s, rnd, { top: [124, 122, 112], bot: [64, 64, 62], light: [236, 226, 196] });
      const cx = 0, cy = -42 * s, r = 18 * s;
      const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
      gr.addColorStop(0, 'rgba(190,236,240,0.95)'); gr.addColorStop(1, 'rgba(70,150,170,0.85)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, T); g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, T); g.clip();
      for (const [y, c] of [[-6, 'rgba(255,140,160,0.75)'], [2, 'rgba(255,207,90,0.75)'], [10, 'rgba(111,178,255,0.8)']]) { g.strokeStyle = c; g.lineWidth = 3 * s; g.beginPath(); for (let x = -r; x <= r; x += 2) { const yy = cy + y * s + Math.sin(x / (4 * s)) * 2 * s; x === -r ? g.moveTo(cx + x, yy) : g.lineTo(cx + x, yy); } g.stroke(); }
      g.restore();
      g.strokeStyle = 'rgb(168,140,96)'; g.lineWidth = 1.6 * s; for (const a of [-0.9, 0.9]) { g.beginPath(); g.ellipse(cx, cy, r * Math.abs(Math.sin(a)) + 2, r + 1, 0, 0, T); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(cx - r * 0.4, cy - r * 0.45, r * 0.25, r * 0.15, -0.6, 0, T); g.fill();
    },
    deco_seaglow(g, s, rnd) {
      Env.rock(g, 0, 4 * s, 34 * s, 10 * s, rnd, { top: [118, 116, 108], bot: [60, 60, 58], light: [236, 226, 196], moss: [104, 160, 92] });
      g.lineCap = 'round';
      for (const [dx, h, a] of [[-12, 48, -0.2], [0, 60, 0.05], [12, 44, 0.25], [-4, 36, -0.4], [7, 30, 0.45]]) { g.strokeStyle = 'rgb(70,128,84)'; g.lineWidth = 2.2 * s; g.beginPath(); g.moveTo(dx * s, -2 * s); g.quadraticCurveTo((dx + a * 20) * s, -h * 0.5 * s, (dx + a * 34) * s, -h * s); g.stroke(); }
    },
    deco_bottleship(g, s, rnd) {
      // a ship in a bottle lying on a little wooden cradle
      g.fillStyle = 'rgb(120,82,52)'; for (const dx of [-30, 30]) { g.beginPath(); g.moveTo((dx - 10) * s, 0); g.lineTo((dx + 10) * s, 0); g.lineTo((dx + 6) * s, -14 * s); g.lineTo((dx - 6) * s, -14 * s); g.closePath(); g.fill(); }
      const path = () => { g.beginPath(); g.moveTo(-44 * s, -14 * s); g.quadraticCurveTo(-52 * s, -30 * s, -40 * s, -46 * s); g.lineTo(28 * s, -46 * s); g.quadraticCurveTo(36 * s, -42 * s, 38 * s, -36 * s); g.lineTo(50 * s, -34 * s); g.lineTo(50 * s, -24 * s); g.lineTo(38 * s, -22 * s); g.quadraticCurveTo(36 * s, -14 * s, 28 * s, -12 * s); g.lineTo(-40 * s, -12 * s); g.closePath(); };
      glass(g, path, 'rgba(170,220,215,0.35)');
      g.save(); path(); g.clip();
      g.fillStyle = 'rgba(70,140,170,0.6)'; g.fillRect(-46 * s, -22 * s, 90 * s, 12 * s);
      g.fillStyle = 'rgb(122,72,44)'; g.beginPath(); g.moveTo(-26 * s, -22 * s); g.lineTo(20 * s, -22 * s); g.lineTo(14 * s, -16 * s); g.lineTo(-20 * s, -16 * s); g.closePath(); g.fill();
      g.strokeStyle = 'rgb(80,50,30)'; g.lineWidth = 1.4 * s; for (const x of [-12, 4]) { g.beginPath(); g.moveTo(x * s, -22 * s); g.lineTo(x * s, -42 * s); g.stroke(); }
      g.fillStyle = 'rgb(250,246,236)'; for (const [x, h] of [[-12, 18], [4, 16]]) { g.beginPath(); g.moveTo((x + 1) * s, -41 * s); g.quadraticCurveTo((x + 10) * s, (-41 + h / 2) * s, (x + 1) * s, (-41 + h) * s); g.closePath(); g.fill(); }
      g.fillStyle = 'rgb(224,72,60)'; g.beginPath(); g.moveTo(4 * s, -42 * s); g.lineTo(11 * s, -40 * s); g.lineTo(4 * s, -38 * s); g.fill();
      g.restore();
      g.fillStyle = 'rgb(176,134,82)'; g.fillRect(50 * s, -34 * s, 7 * s, 10 * s);
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-20 * s, -41 * s, 16 * s, 2 * s, 0, 0, T); g.fill();
    },
    deco_easel(g, s, rnd) {
      g.strokeStyle = 'rgb(140,100,64)'; g.lineWidth = 4 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-22 * s, 0); g.lineTo(-4 * s, -96 * s); g.moveTo(22 * s, 0); g.lineTo(4 * s, -96 * s); g.moveTo(0, -90 * s); g.lineTo(6 * s, 0); g.stroke();
      g.lineWidth = 3 * s; g.beginPath(); g.moveTo(-26 * s, -34 * s); g.lineTo(26 * s, -34 * s); g.stroke();
      // the painting: sunset pier with a teal-cloaked cat
      const x0 = -26 * s, y0 = -86 * s, w = 52 * s, h = 48 * s;
      g.fillStyle = 'rgb(250,244,230)'; g.fillRect(x0 - 3 * s, y0 - 3 * s, w + 6 * s, h + 6 * s);
      const sky = g.createLinearGradient(0, y0, 0, y0 + h); sky.addColorStop(0, 'rgb(250,170,120)'); sky.addColorStop(0.5, 'rgb(255,214,160)'); sky.addColorStop(0.55, 'rgb(80,140,170)'); sky.addColorStop(1, 'rgb(40,90,120)');
      g.fillStyle = sky; g.fillRect(x0, y0, w, h);
      g.fillStyle = 'rgb(255,236,180)'; g.beginPath(); g.arc(x0 + w * 0.7, y0 + h * 0.48, 7 * s, Math.PI, 0); g.fill();
      g.fillStyle = 'rgb(120,82,52)'; g.fillRect(x0, y0 + h * 0.68, w * 0.6, 4 * s);
      g.fillStyle = 'rgb(35,106,124)'; g.beginPath(); g.moveTo(x0 + w * 0.4, y0 + h * 0.68); g.lineTo(x0 + w * 0.46, y0 + h * 0.5); g.lineTo(x0 + w * 0.52, y0 + h * 0.68); g.fill();
      g.fillStyle = 'rgb(251,246,236)'; g.beginPath(); g.arc(x0 + w * 0.46, y0 + h * 0.48, 3 * s, 0, T); g.fill();
      g.strokeStyle = 'rgb(90,60,40)'; g.lineWidth = 0.8 * s; g.beginPath(); g.moveTo(x0 + w * 0.5, y0 + h * 0.56); g.lineTo(x0 + w * 0.68, y0 + h * 0.36); g.stroke();
      g.strokeStyle = 'rgb(140,100,64)'; g.lineWidth = 2 * s; g.strokeRect(x0 - 3 * s, y0 - 3 * s, w + 6 * s, h + 6 * s);
      // a paint palette leaning on the leg
      g.fillStyle = 'rgb(214,176,124)'; g.beginPath(); g.ellipse(18 * s, -10 * s, 10 * s, 6 * s, -0.3, 0, T); g.fill();
      for (const [dx, c] of [[-4, 'rgb(111,178,255)'], [0, 'rgb(255,207,90)'], [4, 'rgb(255,143,163)']]) { g.fillStyle = c; g.beginPath(); g.arc((18 + dx) * s, -12 * s, 1.8 * s, 0, T); g.fill(); }
    },
    deco_starshell(g, s, rnd) {
      Env.rock(g, 0, 4 * s, 40 * s, 9 * s, rnd, { top: [124, 122, 112], bot: [64, 64, 62], light: [236, 226, 196] });
      const gr = g.createLinearGradient(-30 * s, -40 * s, 30 * s, 0); gr.addColorStop(0, 'rgb(255,226,200)'); gr.addColorStop(1, 'rgb(214,150,120)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-32 * s, -6 * s); g.quadraticCurveTo(-30 * s, -38 * s, 4 * s, -42 * s); g.quadraticCurveTo(30 * s, -40 * s, 34 * s, -20 * s); g.quadraticCurveTo(26 * s, -2 * s, -10 * s, -4 * s); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(150,90,70,0.6)'; g.lineWidth = 1.4 * s; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(14 * s, -22 * s, (18 - i * 4) * s, (14 - i * 3) * s, -0.3, 0.4, 4.6); g.stroke(); }
      g.fillStyle = 'rgb(255,240,190)'; for (const [x, y] of [[-20, -18], [-10, -28], [2, -14], [-14, -10], [8, -32]]) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = (i % 2 ? 1 : 2.4) * s; g.lineTo((x + Math.cos(a) * r / s) * s, (y + Math.sin(a) * r / s) * s); } g.closePath(); g.fill(); }
      g.strokeStyle = 'rgba(255,240,190,0.7)'; g.lineWidth = 0.8 * s; g.beginPath(); g.moveTo(-20 * s, -18 * s); g.lineTo(-10 * s, -28 * s); g.lineTo(8 * s, -32 * s); g.moveTo(-10 * s, -28 * s); g.lineTo(2 * s, -14 * s); g.lineTo(-14 * s, -10 * s); g.stroke();
    },
    deco_driftbottle(g, s, rnd) {
      g.fillStyle = 'rgba(232,216,181,0.9)'; g.beginPath(); g.ellipse(0, 0, 32 * s, 6 * s, 0, 0, T); g.fill();
      g.save(); g.translate(0, -12 * s); g.rotate(-0.25);
      const path = () => { g.beginPath(); g.moveTo(-26 * s, -10 * s); g.lineTo(12 * s, -10 * s); g.quadraticCurveTo(18 * s, -10 * s, 20 * s, -5 * s); g.lineTo(28 * s, -4 * s); g.lineTo(28 * s, 4 * s); g.lineTo(20 * s, 5 * s); g.quadraticCurveTo(18 * s, 10 * s, 12 * s, 10 * s); g.lineTo(-26 * s, 10 * s); g.quadraticCurveTo(-30 * s, 0, -26 * s, -10 * s); g.closePath(); };
      glass(g, path, 'rgba(150,210,190,0.45)');
      g.fillStyle = 'rgb(246,236,210)'; g.beginPath(); g.ellipse(-6 * s, 0, 13 * s, 5 * s, 0, 0, T); g.fill();
      g.strokeStyle = 'rgb(200,80,60)'; g.lineWidth = 1.4 * s; g.beginPath(); g.moveTo(-6 * s, -5 * s); g.lineTo(-6 * s, 5 * s); g.stroke();
      g.fillStyle = 'rgb(176,134,82)'; g.fillRect(28 * s, -3.5 * s, 6 * s, 7 * s);
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(-20 * s, -8 * s, 26 * s, 2 * s);
      g.restore();
      g.fillStyle = 'rgb(255,138,107)'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; g.lineTo(-26 * s + Math.cos(a) * 5 * s, -2 * s + Math.sin(a) * 5 * s); g.lineTo(-26 * s + Math.cos(a + 0.63) * 2 * s, -2 * s + Math.sin(a + 0.63) * 2 * s); } g.fill();
    },
  });
  Object.assign(Decor.anim || (Decor.anim = {}), {
    deco_paintfloat(ctx, s, t) { ctx.save(); ctx.translate(0, Math.sin(t * 1.2) * 1.5 * s); const p = (t * 0.3) % 1; if (p < 0.3) { ctx.fillStyle = `rgba(255,255,255,${0.6 * Math.sin(p / 0.3 * Math.PI)})`; ctx.beginPath(); ctx.ellipse((-8 + p * 40) * s, -46 * s, 1.6 * s, 4 * s, 0.6, 0, T); ctx.fill(); } ctx.restore(); },
    deco_seaglow(ctx, s, t, light) {
      for (const [dx, h, a] of [[-12, 48, -0.2], [0, 60, 0.05], [12, 44, 0.25], [-4, 36, -0.4], [7, 30, 0.45]]) {
        const x = (dx + a * 34) * s + Math.sin(t * 1.4 + dx) * 2 * s, y = -h * s;
        glowAt(ctx, x, y, (10 + light * 12) * s, 'rgb(140,230,255)', 0.35 + light * 0.45);
        for (let i = 0; i < 5; i++) { const an = i * 1.2566 + t * 0.4; ctx.fillStyle = `rgba(${190 + light * 40},245,255,0.95)`; ctx.beginPath(); ctx.ellipse(x + Math.cos(an) * 3.4 * s, y + Math.sin(an) * 3.4 * s, 3 * s, 1.8 * s, an, 0, T); ctx.fill(); }
        ctx.fillStyle = 'rgb(255,243,168)'; ctx.beginPath(); ctx.arc(x, y, 1.6 * s, 0, T); ctx.fill();
      }
    },
    deco_bottleship(ctx, s, t) { const p = (t * 0.22) % 1; if (p > 0.35) return; ctx.fillStyle = `rgba(255,255,255,${0.55 * Math.sin(p / 0.35 * Math.PI)})`; ctx.beginPath(); ctx.ellipse((-40 + p / 0.35 * 80) * s, -40 * s, 2 * s, 5 * s, 0.5, 0, T); ctx.fill(); },
    deco_starshell(ctx, s, t, light) { for (const [x, y, k] of [[-20, -18, 0], [-10, -28, 1.3], [8, -32, 2.6]]) { const a = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.6 + k)); glowAt(ctx, x * s, y * s, (6 + light * 6) * s, 'rgb(255,236,170)', a * (0.3 + light * 0.5)); } },
    deco_driftbottle(ctx, s, t) { const p = (t * 0.5) % 1; ctx.fillStyle = `rgba(220,245,255,${0.6 * (1 - p)})`; ctx.beginPath(); ctx.arc(26 * s, (-22 - p * 30) * s, (1.5 + p) * s, 0, T); ctx.fill(); },
  });
  if (typeof Aquarium !== 'undefined' && Aquarium.DECOR_DESC) Object.assign(Aquarium.DECOR_DESC, {});
  void C;
})();

/* ---------- wardrobe: three pieces from the neighbors ---------- */
(() => {
  if (typeof WARDROBE_ITEMS === 'undefined' || typeof WARDROBE_BY_ID === 'undefined') return;
  const add = it => { if (!WARDROBE_BY_ID[it.id]) { WARDROBE_ITEMS.push(it); WARDROBE_BY_ID[it.id] = it; } };
  add({ id: 'hb_sweater', slot: 'body', name: '老海的渔夫毛衣', desc: '奶白色的麻花渔夫毛衣，外公当年落在浪伯船上的。海风吹不透。', unlock: { harbor: 'hb_lang' }, look: { main: '#efe4cc', dark: '#cdbf9f', trim: '#2c4166', pat: 'cable' } });
  add({ id: 'hb_whistle', slot: 'acc', name: '小帆的铜哨子', desc: '挂在细绳上的小铜哨，吹起来可响了。港湾「同伙」的信物。', unlock: { harbor: 'hb_fan' } });
  add({ id: 'hb_scarf', slot: 'acc', name: '守夜围巾', desc: '页先生织的芥末黄长围巾，带着灯塔小屋的书香。', unlock: { harbor: 'hb_ye' } });
  if (typeof Wardrobe !== 'undefined') {
    const oh = Wardrobe.hint;
    Wardrobe.hint = function (it) { if (it && it.unlock && it.unlock.harbor) { const n = typeof HARBOR_CATS !== 'undefined' ? HARBOR_CATS[it.unlock.harbor]?.name : ''; return `猫邻港湾：${n}的心事`; } return oh.apply(this, arguments); };
  }
  if (typeof CatWear === 'undefined' || typeof Cat === 'undefined') return;
  const TAU = Math.PI * 2;
  CatWear.garment.hb_sweater = (g, A) => {
    const { fill, trace, line, cr } = Cat.kit, W = A.G, dy = A.dy, LW = A.LW, P = A.tp;
    fill(g, P, W.main);
    g.save(); trace(g, P); g.clip();
    g.fillStyle = 'rgba(150,128,90,0.45)'; g.beginPath(); g.ellipse(22 + A.yaw * 2, -34 + dy, 11, 32, 0.12, 0, TAU); g.fill();
    g.strokeStyle = W.dark; g.lineWidth = LW * 0.45;
    const cols = A.view === 'side' ? [-6, 8] : [-14, A.seam, 16];
    for (const cx of cols) { g.beginPath(); for (let y = -62; y < -8; y += 6) { g.moveTo(cx - 3, y + dy); g.quadraticCurveTo(cx + 3, y + 3 + dy, cx - 3, y + 6 + dy); g.moveTo(cx + 3, y + dy); g.quadraticCurveTo(cx - 3, y + 3 + dy, cx + 3, y + 6 + dy); } g.stroke(); }
    g.lineWidth = LW * 0.3; for (const cx of [-8, 9]) { g.beginPath(); g.moveTo(cx, -64 + dy); g.lineTo(cx, -8 + dy); g.stroke(); }
    fill(g, [[-30, -16 + dy], [30, -16 + dy], [30, -8 + dy], [-30, -8 + dy]], W.dark);
    for (let x = -30; x < 30; x += 3) line(g, [[x, -16 + dy], [x, -9 + dy]], LW * 0.25, 'rgba(120,100,70,0.5)');
    g.restore();
    A.I(g, P, LW, { closed: true, seed: 93 });
    const nk = cr([[-12, -62 + dy], [12, -62 + dy], [11, -55 + dy], [-11, -55 + dy]], true, 4);
    fill(g, nk, W.main); A.I(g, nk, LW * 0.7, { closed: true, jit: 0.05 });
    for (let x = -10; x <= 10; x += 3) line(g, [[x, -61 + dy], [x, -56 + dy]], LW * 0.25, 'rgba(120,100,70,0.5)');
  };
  CatWear.neckReplacesCollar.hb_whistle = 0;
  CatWear.neckReplacesCollar.hb_scarf = 1;
  CatWear.neck.hb_whistle = (g, A) => {
    const { cr, fill } = Cat.kit, LW = A.LW, x = A.nx, y = A.ny + (A.cloak ? 0 : 2);
    A.line(g, cr([[x - 10, y - 1], [x + 1, y + 8], [x + 10, y - 1]], false, 8), LW * 0.4, '#5a3a26');
    g.save(); g.translate(x + 1, y + 11); g.rotate(0.35);
    const w = [[-5, -2.4], [5, -2.4], [5, 2.4], [-5, 2.4]]; fill(g, w, '#d9924a'); A.I(g, w, LW * 0.5, { closed: true, jit: 0 });
    fill(g, [[-5, -2.4], [-2, -2.4], [-2, 2.4], [-5, 2.4]], '#b8702e');
    g.fillStyle = '#5a3a26'; g.beginPath(); g.arc(2, 0, 1, 0, TAU); g.fill();
    g.restore();
  };
  CatWear.neck.hb_scarf = (g, A) => {
    const { cr, fill, trace } = Cat.kit, LW = A.LW, x = A.nx, y = A.ny, yaw = A.yaw || 0;
    const stripes = pts => { g.save(); trace(g, pts); g.clip(); g.fillStyle = '#b5492f'; for (let i = -40; i < 40; i += 7) g.fillRect(x - 40, y + i, 80, 2.4); g.restore(); };
    const tl = cr([[x - 5 + yaw * 3, y + 3], [x - 9 + yaw * 3, y + 16], [x - 6 + yaw * 3, y + 30], [x + 1 + yaw * 3, y + 29], [x + 1 + yaw * 3, y + 5]], true, 5);
    fill(g, tl, '#e7b84a'); stripes(tl); A.I(g, tl, LW * 0.8, { closed: true });
    const wr = cr([[x - 15, y - 3], [x, y + 2], [x + 15, y - 3], [x + 16, y + 4], [x, y + 9], [x - 16, y + 4]], true, 5);
    fill(g, wr, '#e7b84a'); stripes(wr); A.I(g, wr, LW, { closed: true });
  };
})();
