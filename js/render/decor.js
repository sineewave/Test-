'use strict';
// AquaWorld — 鱼缸装饰（阶段 7）：目录 + 程序化绘制（env.js 风格：低对比、偏冷、柔和体积）
/* ============================================
   TANK DECORATIONS
   DECOR_DEFS: id → { name, beauty, set, plant(coverage weight), w, h (logical px at scale 1) }.
   Decor.draw(ctx, it, x, y, s, t, light) draws one placed item with its base centre at (x, y).
   Static bodies are pre-rendered once per (id, size bucket, flip) into a sprite; animated parts
   (swaying leaves, tentacles, the chest lid, lantern glow, diver bubbles) are drawn per frame.
   ============================================ */
const DECOR_SETS = {
  reef:   { name: '珊瑚礁',   color: '#ff9c86' },
  stream: { name: '雨林溪流', color: '#86c07a' },
  wreck:  { name: '沉船遗迹', color: '#e0b46a' },
};
const DECOR_DEFS = {
  deco_plant:     { name: '翠绿水草', beauty: 6,  set: 'stream', plant: 1,   w: 64,  h: 120 },
  deco_stone:     { name: '奇幻礁石', beauty: 7,  set: null,     plant: 0,   w: 110, h: 56 },
  deco_coral:     { name: '珊瑚丛',   beauty: 10, set: 'reef',   plant: 0.3, w: 70,  h: 64 },
  deco_moss:      { name: '苔藓球',   beauty: 4,  set: 'stream', plant: 0.5, w: 34,  h: 28 },
  deco_fern:      { name: '铁皇冠',   beauty: 8,  set: 'stream', plant: 1,   w: 80,  h: 86 },
  deco_driftwood: { name: '沉木',     beauty: 12, set: 'stream', plant: 0,   w: 170, h: 80 },
  deco_diver:     { name: '小潜水员', beauty: 10, set: 'wreck',  plant: 0,   w: 40,  h: 62 },
  deco_anemone:   { name: '海葵',     beauty: 14, set: 'reef',   plant: 0.5, w: 66,  h: 60 },
  deco_lantern:   { name: '海底灯笼', beauty: 14, set: 'wreck',  plant: 0,   w: 40,  h: 64 },
  deco_arch:      { name: '石拱门',   beauty: 18, set: 'reef',   plant: 0,   w: 150, h: 104 },
  deco_chest:     { name: '宝箱',     beauty: 22, set: 'wreck',  plant: 0,   w: 70,  h: 52 },
  deco_clam:      { name: '大砗磲',   beauty: 30, set: 'reef',   plant: 0,   w: 92,  h: 50 },
  deco_castle:    { name: '城堡废墟', beauty: 45, set: 'wreck',  plant: 0,   w: 150, h: 160 },
};

const Decor = {
  _sprites: new Map(),

  def(id) { return DECOR_DEFS[id] || null; },

  /** Draw one item. it = {id, flip, scale, ph}; s = total scale (env scale × depth × item scale). */
  draw(ctx, it, x, y, s, t, light) {
    const d = DECOR_DEFS[it.id]; if (!d) return;
    const ph = it.ph || 0;
    ctx.save();
    ctx.translate(x, y);
    if (it.flip) ctx.scale(-1, 1);
    // contact shadow on the sand
    Env.shadow(ctx, 0, 0, d.w * s * 0.55, d.h * s * 0.08 + 3, 0.38);
    const spr = this._sprite(it.id, s);
    if (spr) Env.blit(ctx, spr.ly, -spr.ox, -spr.oy);
    const fn = this.anim[it.id];
    if (fn) fn.call(this, ctx, s, t + ph * 7.3, light || 0, ph);
    ctx.restore();
  },

  /** Bounding box of an item (for hit tests), relative to its base point. */
  box(id, s) {
    const d = DECOR_DEFS[id] || { w: 60, h: 60 };
    return { x0: -d.w * s * 0.55, x1: d.w * s * 0.55, y0: -d.h * s * 1.05, y1: d.h * s * 0.06 };
  },

  /** Pre-rendered static body, cached by id and size bucket (≈6% steps). */
  _sprite(id, s) {
    const draw = this.body[id]; if (!draw) return null;
    // phase 9C: sprites at the canvas DPR so every blit is 1:1 (a 2→2.5 scaled blit costs several times more)
    const b = Math.max(0.2, Math.round(s * 16) / 16), dpr = (typeof Game !== 'undefined' && Game.canvas && Game.canvas.dpr) || Math.min(2, (window.devicePixelRatio || 1));
    const key = `${id}|${b}|${dpr}`;
    let sp = this._sprites.get(key);
    if (sp) return sp;
    const d = DECOR_DEFS[id], W = Math.ceil(d.w * b * 1.5 + 16), H = Math.ceil(d.h * b * 1.35 + 16);
    const ly = Env.layer(W, H, dpr), g = ly.g;
    const ox = W / 2, oy = H - Math.ceil(d.h * b * 0.12 + 6);
    g.translate(ox, oy);
    draw.call(this, g, b, Env.rng(_strHash(id)));
    sp = { ly, ox, oy };
    if (this._sprites.size > 160) this._sprites.clear();
    this._sprites.set(key, sp);
    return sp;
  },

  /* ── static bodies: drawn at origin = base centre, s = scale ── */
  body: {
    deco_stone(g, s, rnd) {
      const pal = { top: [138, 132, 120], bot: [70, 68, 66], light: [236, 226, 196], moss: [104, 160, 92] };
      Env.rock(g, -10 * s, 0, 82 * s, 48 * s, rnd, pal);
      Env.rock(g, 32 * s, 4 * s, 40 * s, 20 * s, rnd, { top: [124, 128, 116], bot: [62, 66, 66], light: [236, 226, 196] });
    },
    deco_coral(g, s, rnd) {
      const hue = [220, 140, 112];
      const branch = (bx, by, len, ang, depth, w) => {
        if (depth < 0 || len < 3) return;
        const ex = bx + Math.sin(ang) * len, ey = by - Math.cos(ang) * len;
        g.strokeStyle = Env.css(Env.mix([120, 64, 58], hue, 0.55 + (3 - depth) * 0.12)); g.lineWidth = w;
        g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.sin(ang) * len * 0.3 + 2, by - len * 0.6, ex, ey); g.stroke();
        if (depth === 0) { g.fillStyle = Env.css(Env.mix(hue, [255, 220, 190], 0.25), 0.9); g.beginPath(); g.arc(ex, ey, w * 0.62, 0, Env.TAU); g.fill(); }
        branch(ex, ey, len * (0.68 + rnd() * 0.1), ang - 0.35 - rnd() * 0.2, depth - 1, w * 0.74);
        branch(ex, ey, len * (0.64 + rnd() * 0.1), ang + 0.35 + rnd() * 0.2, depth - 1, w * 0.74);
      };
      g.lineCap = 'round';
      branch(0, -4 * s, 26 * s, 0, 3, 7.5 * s);
      branch(-9 * s, -3 * s, 19 * s, -0.5, 2, 6 * s);
      branch(9 * s, -3 * s, 20 * s, 0.5, 2, 6 * s);
      Env.rock(g, 0, 4 * s, 44 * s, 15 * s, rnd, { top: [124, 120, 110], bot: [66, 64, 62], light: [236, 226, 196] });
    },
    deco_moss(g, s, rnd) {
      const r = 14 * s;
      const gr = g.createRadialGradient(-r * 0.3, -r * 1.35, r * 0.1, 0, -r, r * 1.1);
      gr.addColorStop(0, 'rgb(118,170,92)'); gr.addColorStop(0.6, 'rgb(64,116,62)'); gr.addColorStop(1, 'rgb(30,66,42)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, -r * 0.92, r * 1.08, r, 0, 0, Env.TAU); g.fill();
      // fuzz: short strands all around the rim
      g.lineWidth = Math.max(0.8, s * 0.9); g.lineCap = 'round';
      for (let i = 0; i < 70; i++) {
        const a = rnd() * Env.TAU, rr = r * (0.75 + rnd() * 0.3), px = Math.cos(a) * rr * 1.08, py = -r * 0.92 + Math.sin(a) * rr;
        const l = (1.5 + rnd() * 2.5) * s;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(140,196,110,0.55)' : 'rgba(30,70,40,0.45)';
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
      }
    },
    deco_driftwood(g, s, rnd) {
      const P = (x, y) => [x * s, y * s];
      Env.driftwood(g, {
        main: [P(-82, 2), P(-40, -6), P(8, -26), P(70, -40)],
        limbs: [[P(-16, -14), P(-12, -40), P(-30, -56), P(-38, -76)], [P(30, -30), P(44, -48), P(62, -58), P(80, -62)]],
      }, 22 * s, rnd, { top: [122, 92, 64], bot: [56, 40, 30], light: [230, 200, 160] });
    },
    deco_diver(g, s) {
      // boots + legs
      g.fillStyle = 'rgb(70,64,58)';
      g.beginPath(); g.roundRect(-10 * s, -6 * s, 8 * s, 6 * s, 2 * s); g.roundRect(2 * s, -6 * s, 8 * s, 6 * s, 2 * s); g.fill();
      const suit = g.createLinearGradient(-12 * s, 0, 12 * s, 0);
      suit.addColorStop(0, 'rgb(150,136,104)'); suit.addColorStop(1, 'rgb(98,88,70)');
      g.fillStyle = suit;
      g.beginPath(); g.roundRect(-9 * s, -24 * s, 7 * s, 19 * s, 3 * s); g.roundRect(2 * s, -24 * s, 7 * s, 19 * s, 3 * s); g.fill();
      g.beginPath(); g.roundRect(-12 * s, -42 * s, 24 * s, 21 * s, 7 * s); g.fill();
      // arms
      g.beginPath(); g.roundRect(-17 * s, -40 * s, 7 * s, 16 * s, 3.5 * s); g.roundRect(10 * s, -40 * s, 7 * s, 16 * s, 3.5 * s); g.fill();
      g.fillStyle = 'rgb(84,76,64)'; g.fillRect(-12 * s, -27 * s, 24 * s, 3 * s); // belt
      // brass helmet
      const hg = g.createRadialGradient(-4 * s, -56 * s, 1, 0, -51 * s, 13 * s);
      hg.addColorStop(0, 'rgb(236,196,120)'); hg.addColorStop(0.55, 'rgb(186,136,64)'); hg.addColorStop(1, 'rgb(116,80,40)');
      g.fillStyle = hg; g.beginPath(); g.arc(0, -51 * s, 12 * s, 0, Env.TAU); g.fill();
      g.fillStyle = 'rgb(150,108,52)'; g.beginPath(); g.ellipse(0, -40.5 * s, 13 * s, 3.5 * s, 0, 0, Env.TAU); g.fill();
      // window
      g.fillStyle = 'rgb(28,58,66)'; g.beginPath(); g.arc(1.5 * s, -51 * s, 6 * s, 0, Env.TAU); g.fill();
      g.strokeStyle = 'rgb(214,170,96)'; g.lineWidth = 1.6 * s; g.stroke();
      g.fillStyle = 'rgba(200,240,240,0.35)'; g.beginPath(); g.ellipse(-0.5 * s, -53 * s, 2.2 * s, 1.4 * s, -0.5, 0, Env.TAU); g.fill();
      // air hose
      g.strokeStyle = 'rgb(60,56,52)'; g.lineWidth = 2 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-10 * s, -56 * s); g.bezierCurveTo(-24 * s, -60 * s, -26 * s, -30 * s, -20 * s, -12 * s); g.stroke();
    },
    deco_anemone(g, s) {
      // stubby column on a rock
      Env.rock(g, 0, 3 * s, 54 * s, 14 * s, Env.rng(41), { top: [116, 116, 108], bot: [62, 62, 60], light: [236, 226, 196] });
      const cg = g.createLinearGradient(0, -22 * s, 0, 0);
      cg.addColorStop(0, 'rgb(214,120,110)'); cg.addColorStop(1, 'rgb(130,64,70)');
      g.fillStyle = cg; g.beginPath();
      g.moveTo(-15 * s, -2 * s); g.quadraticCurveTo(-18 * s, -14 * s, -13 * s, -22 * s); g.lineTo(13 * s, -22 * s); g.quadraticCurveTo(18 * s, -14 * s, 15 * s, -2 * s); g.closePath(); g.fill();
      g.fillStyle = 'rgb(236,150,128)'; g.beginPath(); g.ellipse(0, -22 * s, 14 * s, 4 * s, 0, 0, Env.TAU); g.fill();
    },
    deco_lantern(g, s) {
      // half-buried ship lantern: frame drawn here, glass glow animated
      g.fillStyle = 'rgb(58,52,46)';
      g.beginPath(); g.roundRect(-14 * s, -10 * s, 28 * s, 10 * s, 2 * s); g.fill();               // base
      g.beginPath(); g.moveTo(-13 * s, -46 * s); g.lineTo(13 * s, -46 * s); g.lineTo(9 * s, -54 * s); g.lineTo(-9 * s, -54 * s); g.closePath(); g.fill(); // cap
      g.strokeStyle = 'rgb(58,52,46)'; g.lineWidth = 2.4 * s;
      g.beginPath(); g.arc(0, -58 * s, 5 * s, Math.PI, 0); g.stroke();                              // ring
      g.fillStyle = 'rgba(70,90,80,0.55)'; g.fillRect(-11 * s, -46 * s, 22 * s, 36 * s);              // glass (dim)
      g.strokeStyle = 'rgb(74,66,56)'; g.lineWidth = 2 * s;
      g.strokeRect(-11 * s, -46 * s, 22 * s, 36 * s);
      g.beginPath(); g.moveTo(0, -46 * s); g.lineTo(0, -10 * s); g.moveTo(-11 * s, -28 * s); g.lineTo(11 * s, -28 * s); g.stroke();
      // verdigris / rust
      g.fillStyle = 'rgba(96,150,120,0.4)'; g.beginPath(); g.ellipse(-8 * s, -50 * s, 5 * s, 2 * s, 0.2, 0, Env.TAU); g.fill();
      g.fillStyle = 'rgba(150,90,50,0.35)'; g.beginPath(); g.ellipse(6 * s, -6 * s, 6 * s, 2.5 * s, 0, 0, Env.TAU); g.fill();
    },
    deco_arch(g, s, rnd) {
      const pal = { top: [140, 134, 122], bot: [72, 72, 70], light: [236, 226, 196], moss: [104, 150, 96] };
      // two pillars + a lintel made of stacked rocks
      const pillar = x => { for (let i = 0; i < 4; i++) Env.rock(g, x + (rnd() - 0.5) * 6 * s, -i * 22 * s, (40 - i * 3) * s, 26 * s, rnd, pal); };
      pillar(-50 * s); pillar(50 * s);
      // arch: a bent slab
      g.save();
      const ag = g.createLinearGradient(0, -110 * s, 0, -70 * s);
      ag.addColorStop(0, 'rgb(150,144,130)'); ag.addColorStop(1, 'rgb(84,84,80)');
      g.fillStyle = ag; g.beginPath();
      g.moveTo(-70 * s, -78 * s); g.quadraticCurveTo(0, -128 * s, 70 * s, -78 * s);
      g.lineTo(52 * s, -70 * s); g.quadraticCurveTo(0, -102 * s, -52 * s, -70 * s); g.closePath(); g.fill();
      g.clip();
      g.fillStyle = 'rgba(104,150,96,0.35)'; g.fillRect(-80 * s, -130 * s, 160 * s, 22 * s);
      for (let i = 0; i < 18; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,12,16,0.1)' : 'rgba(236,226,196,0.08)'; g.beginPath(); g.ellipse((rnd() - 0.5) * 130 * s, -96 * s + rnd() * 20 * s, 6 * s, 3 * s, 0, 0, Env.TAU); g.fill(); }
      g.restore();
    },
    deco_chest(g, s) {
      // body (the lid is animated)
      const wg = g.createLinearGradient(0, -30 * s, 0, 0);
      wg.addColorStop(0, 'rgb(128,86,52)'); wg.addColorStop(1, 'rgb(70,44,28)');
      g.fillStyle = wg; g.beginPath(); g.roundRect(-30 * s, -30 * s, 60 * s, 30 * s, 3 * s); g.fill();
      g.strokeStyle = 'rgba(30,18,10,0.45)'; g.lineWidth = 1 * s;
      for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(-30 * s, -i * 10 * s); g.lineTo(30 * s, -i * 10 * s); g.stroke(); }
      g.fillStyle = 'rgb(176,134,62)';
      g.fillRect(-30 * s, -30 * s, 4 * s, 30 * s); g.fillRect(26 * s, -30 * s, 4 * s, 30 * s); g.fillRect(-3 * s, -30 * s, 6 * s, 30 * s);
      g.fillStyle = 'rgb(214,170,82)'; g.beginPath(); g.roundRect(-4 * s, -24 * s, 8 * s, 9 * s, 1.5 * s); g.fill();
      g.fillStyle = 'rgba(96,150,120,0.35)'; g.beginPath(); g.ellipse(-18 * s, -2 * s, 10 * s, 3 * s, 0, 0, Env.TAU); g.fill();
    },
    deco_clam(g, s) {
      // giant clam: wavy shell halves, colourful mantle between them
      const shell = (dir) => {
        const sg = g.createLinearGradient(0, -40 * s, 0, 0);
        sg.addColorStop(0, 'rgb(206,198,176)'); sg.addColorStop(1, 'rgb(124,116,100)');
        g.fillStyle = sg; g.beginPath(); g.moveTo(-44 * s, -4 * s);
        for (let i = 0; i <= 8; i++) { const u = i / 8, x = -44 * s + u * 88 * s, y = (dir < 0 ? -30 : -18) * s * Math.sin(Math.PI * u) - (i % 2 ? 5 : 0) * s - 4 * s; g.lineTo(x, y); }
        g.lineTo(44 * s, 0); g.lineTo(-44 * s, 0); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(80,72,60,0.35)'; g.lineWidth = 1 * s;
        for (let i = 1; i < 8; i++) { const x = -44 * s + i * 11 * s; g.beginPath(); g.moveTo(x * 0.3, 0); g.lineTo(x, (dir < 0 ? -26 : -15) * s * Math.sin(Math.PI * i / 8)); g.stroke(); }
      };
      shell(-1);
      // mantle
      const mg = g.createLinearGradient(-40 * s, 0, 40 * s, 0);
      mg.addColorStop(0, 'rgb(70,120,150)'); mg.addColorStop(0.5, 'rgb(110,96,170)'); mg.addColorStop(1, 'rgb(64,140,140)');
      g.fillStyle = mg; g.beginPath(); g.moveTo(-40 * s, -8 * s);
      for (let i = 0; i <= 16; i++) { const u = i / 16; g.lineTo(-40 * s + u * 80 * s, -10 * s - Math.sin(Math.PI * u) * 12 * s + Math.sin(u * 40) * 2 * s); }
      g.lineTo(40 * s, -6 * s); g.closePath(); g.fill();
      g.fillStyle = 'rgba(200,230,255,0.35)';
      for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(-32 * s + i * 6 * s, -12 * s - Math.sin(Math.PI * i / 11) * 9 * s, 1.2 * s, 0, Env.TAU); g.fill(); }
      shell(1);
    },
    deco_castle(g, s, rnd) {
      const stone = (x, y, w, h, c0, c1) => {
        const gr = g.createLinearGradient(x, y, x + w, y + h);
        gr.addColorStop(0, `rgb(${c0})`); gr.addColorStop(1, `rgb(${c1})`);
        g.fillStyle = gr; g.fillRect(x, y, w, h);
      };
      // back tower
      stone(-24 * s, -150 * s, 48 * s, 150 * s, '150,144,132', '86,84,80');
      for (let i = 0; i < 4; i++) stone((-24 + i * 13) * s, -160 * s, 8 * s, 10 * s, '150,144,132', '110,106,98');
      // broken top: bite out of the right battlement
      g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(6 * s, -162 * s); g.lineTo(28 * s, -162 * s); g.lineTo(28 * s, -128 * s); g.lineTo(14 * s, -140 * s); g.closePath(); g.fill();
      g.restore();
      // low wall with a doorway
      stone(-74 * s, -62 * s, 148 * s, 62 * s, '138,132,120', '78,78,74');
      g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(52 * s, -62 * s); g.lineTo(76 * s, -62 * s); g.lineTo(76 * s, -26 * s); g.lineTo(60 * s, -40 * s); g.closePath(); g.fill(); // ruined corner
      g.restore();
      // brick lines
      g.strokeStyle = 'rgba(30,34,36,0.28)'; g.lineWidth = 1;
      for (let row = 0; row < 14; row++) {
        const y = -row * 11 * s;
        const x0 = row < 6 ? -74 * s : -24 * s, x1 = row < 6 ? 74 * s : 24 * s;
        g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
        for (let x = x0 + ((row % 2) ? 8 : 0) * s; x < x1; x += 16 * s) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 11 * s); g.stroke(); }
      }
      // openings: door + tower windows
      g.fillStyle = 'rgb(14,30,36)';
      g.beginPath(); g.moveTo(-14 * s, 0); g.lineTo(-14 * s, -30 * s); g.arc(0, -30 * s, 14 * s, Math.PI, 0); g.lineTo(14 * s, 0); g.closePath(); g.fill();
      g.beginPath(); g.roundRect(-6 * s, -118 * s, 12 * s, 20 * s, [6 * s, 6 * s, 0, 0]); g.fill();
      g.beginPath(); g.roundRect(-46 * s, -44 * s, 10 * s, 14 * s, [5 * s, 5 * s, 0, 0]); g.roundRect(36 * s, -44 * s, 10 * s, 14 * s, [5 * s, 5 * s, 0, 0]); g.fill();
      // top light + moss + shade
      const sh = g.createLinearGradient(0, -160 * s, 0, 0);
      sh.addColorStop(0, 'rgba(236,226,196,0.12)'); sh.addColorStop(1, 'rgba(4,14,20,0.3)');
      g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(-80 * s, -170 * s, 160 * s, 172 * s);
      g.fillStyle = 'rgba(100,150,90,0.5)';
      for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse((rnd() - 0.5) * 150 * s, -rnd() * 60 * s - (rnd() < 0.4 ? 90 * s : 0), (2 + rnd() * 5) * s, (1.5 + rnd() * 2) * s, 0, 0, Env.TAU); g.fill(); }
      g.restore();
      // rubble
      Env.rock(g, -60 * s, 4 * s, 30 * s, 12 * s, rnd, { top: [140, 134, 122], bot: [72, 72, 70], light: [236, 226, 196] });
      Env.rock(g, 66 * s, 4 * s, 22 * s, 10 * s, rnd, { top: [140, 134, 122], bot: [72, 72, 70], light: [236, 226, 196] });
    },
  },

  /* ── animated parts (per frame) ── */
  anim: {
    deco_plant(ctx, s, t) {
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 6 * s, h = (70 + (i * 37 % 50)) * s, sw = Math.sin(t * 0.9 + i * 0.8) * 8 * s + Math.sin(t * 0.5 + i) * 4 * s;
        const w = (5 + (i % 3)) * s;
        ctx.beginPath(); ctx.moveTo(x - w * 0.5, 0);
        ctx.bezierCurveTo(x - w * 0.5 + sw * 0.2, -h * 0.4, x + sw * 0.6 - w * 0.3, -h * 0.75, x + sw, -h);
        ctx.bezierCurveTo(x + sw * 0.6 + w * 0.3, -h * 0.75, x + w * 0.5 + sw * 0.2, -h * 0.4, x + w * 0.5, 0);
        ctx.closePath();
        const gr = ctx.createLinearGradient(0, 0, 0, -h);
        gr.addColorStop(0, 'rgb(30,74,54)'); gr.addColorStop(0.5, i % 2 ? 'rgb(70,140,90)' : 'rgb(62,128,84)'); gr.addColorStop(1, 'rgb(128,184,116)');
        ctx.fillStyle = gr; ctx.fill();
      }
    },
    deco_fern(ctx, s, t) {
      // Java fern: dark lanceolate leaves fanning from a little rhizome
      ctx.fillStyle = 'rgb(66,54,40)'; ctx.beginPath(); ctx.ellipse(0, -3 * s, 16 * s, 5 * s, 0, 0, Env.TAU); ctx.fill();
      const leaves = [-0.95, -0.55, -0.2, 0.15, 0.5, 0.9];
      leaves.forEach((a, i) => {
        const sw = Math.sin(t * 0.7 + i * 0.9) * 0.05;
        Env.leaf(ctx, { x: (i - 2.5) * 3 * s, y: -4 * s, ang: -Math.PI / 2 + a * 0.9 + sw, len: (54 + (i % 3) * 14) * s, wid: 9 * s, curl: a * 0.12 },
          i % 2 ? 'rgb(52,104,68)' : 'rgb(44,92,60)', 'rgba(20,46,30,0.55)', 'rgba(150,200,140,0.25)');
      });
    },
    deco_anemone(ctx, s, t) {
      ctx.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const u = i / 21 - 0.5, bx = u * 26 * s, by = -22 * s;
        const ang = -Math.PI / 2 + u * 2.2 + Math.sin(t * 1.1 + i * 0.7) * 0.18;
        const len = (20 + (i * 13 % 9)) * s;
        const mx = bx + Math.cos(ang) * len * 0.55 + Math.sin(t * 1.3 + i) * 3 * s, my = by + Math.sin(ang) * len * 0.55;
        const ex = bx + Math.cos(ang + Math.sin(t * 1.2 + i) * 0.35) * len, ey = by + Math.sin(ang) * len;
        ctx.strokeStyle = i % 2 ? 'rgb(236,160,140)' : 'rgb(220,132,124)'; ctx.lineWidth = 4 * s;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        ctx.fillStyle = 'rgb(250,206,180)'; ctx.beginPath(); ctx.arc(ex, ey, 2.4 * s, 0, Env.TAU); ctx.fill();
      }
    },
    deco_lantern(ctx, s, t, light) {
      const k = 0.65 + 0.35 * Math.sin(t * 1.6) * Math.sin(t * 0.7 + 1), a = (0.35 + light * 0.65) * k;
      drawGlow(ctx, 0, -28 * s, 46 * s * (1 + light * 0.6), 'rgb(255,190,110)', 0.55 * a);
      ctx.fillStyle = `rgba(255,214,140,${0.25 + 0.55 * a})`;
      ctx.fillRect(-10 * s, -45 * s, 9 * s, 16 * s); ctx.fillRect(1 * s, -45 * s, 9 * s, 16 * s);
      ctx.fillRect(-10 * s, -27 * s, 9 * s, 16 * s); ctx.fillRect(1 * s, -27 * s, 9 * s, 16 * s);
      ctx.fillStyle = `rgba(255,240,200,${0.5 * a + 0.2})`; ctx.beginPath(); ctx.ellipse(0, -24 * s, 2.5 * s, 4 * s, 0, 0, Env.TAU); ctx.fill();
    },
    deco_diver(ctx, s, t) {
      // a bubble escapes the helmet every couple of seconds
      for (let i = 0; i < 3; i++) {
        const p = ((t * 0.45 + i / 3) % 1), y = -62 * s - p * 70 * s, x = 4 * s + Math.sin(p * 9 + i) * 3 * s;
        Env.drawBubble(ctx, x, y, (1.6 + p * 1.6) * s, (1 - p) * 0.8);
      }
      ctx.globalAlpha = 1;
    },
    deco_chest(ctx, s, t) {
      // lid opens every ~9 s for ~2.5 s; bubbles and a gold glint escape while open
      const cyc = t % 9, open = cyc < 0.6 ? cyc / 0.6 : cyc < 2.4 ? 1 : cyc < 3 ? 1 - (cyc - 2.4) / 0.6 : 0;
      const e = open * open * (3 - 2 * open);
      if (e > 0.02) {
        drawGlow(ctx, 0, -32 * s, 30 * s, 'rgb(255,214,120)', 0.55 * e);
        ctx.fillStyle = `rgba(255,214,110,${0.85 * e})`;
        ctx.beginPath(); ctx.ellipse(-8 * s, -31 * s, 7 * s, 3 * s, 0, 0, Env.TAU); ctx.ellipse(7 * s, -32 * s, 6 * s, 3 * s, 0, 0, Env.TAU); ctx.fill();
        for (let i = 0; i < 5; i++) {
          const p = Math.min(1, Math.max(0, (cyc - 0.3 - i * 0.18) / 1.8));
          if (p <= 0 || p >= 1) continue;
          Env.drawBubble(ctx, (i - 2) * 6 * s + Math.sin(p * 8 + i) * 4 * s, -34 * s - p * 80 * s, (2 + (i % 3)) * s, (1 - p) * 0.9);
        }
        ctx.globalAlpha = 1;
      }
      // lid: rotates up around the back hinge
      ctx.save(); ctx.translate(0, -30 * s); ctx.scale(1, 1 - e * 1.6);
      const lg = ctx.createLinearGradient(0, -14 * s, 0, 0);
      lg.addColorStop(0, 'rgb(148,102,62)'); lg.addColorStop(1, 'rgb(96,62,38)');
      ctx.fillStyle = lg; ctx.beginPath();
      ctx.moveTo(-31 * s, 0); ctx.lineTo(-31 * s, -6 * s); ctx.quadraticCurveTo(0, -20 * s, 31 * s, -6 * s); ctx.lineTo(31 * s, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgb(176,134,62)'; ctx.fillRect(-31 * s, -7 * s, 4 * s, 7 * s); ctx.fillRect(27 * s, -7 * s, 4 * s, 7 * s); ctx.fillRect(-3 * s, -13 * s, 6 * s, 13 * s);
      ctx.restore();
    },
  },
};

/* ============================================
   V3-H — NEW DECORATIONS + 「海港灯塔」 theme
   沉船 · 彩珊瑚丛 · 海扇 · 红白浮标 · 老船锚 · 小灯塔 · 海龟摆件 · 海盗宝藏 · 发光的大鱼
   Shop entries / rewards: js/v3h_home.js. Same recipe as above: muted, cool, soft volume,
   static bodies cached as sprites, only the moving bits per frame.
   ============================================ */
DECOR_SETS.harbor = { name: '海港灯塔', color: '#8fc4e8' };
Object.assign(DECOR_DEFS, {
  deco_seafan:     { name: '海扇',       beauty: 12, set: 'reef',   plant: 0.4, w: 76,  h: 96 },
  deco_coralbush:  { name: '彩珊瑚丛',   beauty: 20, set: 'reef',   plant: 0.4, w: 96,  h: 78 },
  deco_buoy:       { name: '红白浮标',   beauty: 8,  set: 'harbor', plant: 0,   w: 44,  h: 66 },
  deco_anchor:     { name: '老船锚',     beauty: 16, set: 'harbor', plant: 0,   w: 76,  h: 100 },
  deco_lighthouse: { name: '小灯塔',     beauty: 36, set: 'harbor', plant: 0,   w: 64,  h: 150 },
  deco_turtle:     { name: '海龟摆件',   beauty: 24, set: 'harbor', plant: 0,   w: 76,  h: 48 },
  deco_wreck:      { name: '沉船',       beauty: 50, set: 'wreck',  plant: 0,   w: 210, h: 140 },
  deco_treasure:   { name: '海盗宝藏',   beauty: 34, set: 'wreck',  plant: 0,   w: 92,  h: 62 },
  deco_glowfish:   { name: '发光的大鱼', beauty: 60, set: null,     plant: 0,   w: 170, h: 120 },
});
(() => {
  const T = Env.TAU, C = Env.css, M = Env.mix;
  const wood = (g, x0, y0, x1, y1, a, b) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, C(a)); gr.addColorStop(1, C(b)); return gr; };
  const ROCK = { top: [124, 122, 112], bot: [64, 64, 62], light: [236, 226, 196] };
  Object.assign(Decor.body, {
    deco_wreck(g, s, rnd) {
      g.save(); g.rotate(-0.1);
      // hull (bow up on the right), planked, a dark breach amidships
      const hull = () => { g.beginPath(); g.moveTo(-100 * s, 6 * s); g.lineTo(-94 * s, -52 * s); g.quadraticCurveTo(-30 * s, -64 * s, 46 * s, -60 * s); g.lineTo(96 * s, -78 * s); g.quadraticCurveTo(104 * s, -56 * s, 88 * s, -26 * s); g.quadraticCurveTo(64 * s, 6 * s, 30 * s, 10 * s); g.closePath(); };
      hull(); g.fillStyle = wood(g, 0, -80 * s, 0, 10 * s, [118, 92, 68], [52, 42, 36]); g.fill();
      g.save(); hull(); g.clip();
      g.strokeStyle = 'rgba(20,14,10,0.35)'; g.lineWidth = 1.2 * s;
      for (let i = 1; i < 8; i++) { const y = -60 * s + i * 9 * s; g.beginPath(); g.moveTo(-104 * s, y + 4 * s); g.quadraticCurveTo(0, y - 2 * s, 104 * s, y - 16 * s + i * 2 * s); g.stroke(); }
      for (let i = 0; i < 9; i++) { const x = -86 * s + i * 22 * s; g.beginPath(); g.moveTo(x, -66 * s); g.lineTo(x + 2 * s, 12 * s); g.stroke(); }
      // breach
      g.fillStyle = 'rgb(12,24,30)'; g.beginPath();
      g.moveTo(-40 * s, -40 * s); g.lineTo(-30 * s, -48 * s); g.lineTo(-18 * s, -42 * s); g.lineTo(-8 * s, -50 * s); g.lineTo(2 * s, -36 * s); g.lineTo(-4 * s, -18 * s); g.lineTo(-22 * s, -12 * s); g.lineTo(-38 * s, -20 * s); g.closePath(); g.fill();
      // algae and shade
      const sh = g.createLinearGradient(0, -80 * s, 0, 12 * s); sh.addColorStop(0, 'rgba(236,226,196,0.10)'); sh.addColorStop(1, 'rgba(2,12,18,0.42)');
      g.fillStyle = sh; g.fillRect(-110 * s, -90 * s, 220 * s, 110 * s);
      g.fillStyle = 'rgba(96,146,96,0.35)';
      for (let i = 0; i < 34; i++) { g.beginPath(); g.ellipse((rnd() - 0.5) * 190 * s, -rnd() * 30 * s - 30 * s, (2 + rnd() * 5) * s, (1 + rnd() * 2) * s, 0, 0, T); g.fill(); }
      g.restore();
      // portholes (glass lit in the anim)
      for (const [x, y] of [[22, -40], [46, -44], [70, -52]]) { g.fillStyle = 'rgb(176,134,72)'; g.beginPath(); g.arc(x * s, y * s, 6.5 * s, 0, T); g.fill(); g.fillStyle = 'rgb(20,40,46)'; g.beginPath(); g.arc(x * s, y * s, 4.6 * s, 0, T); g.fill(); }
      // deck rail + broken mast with a torn sail
      g.strokeStyle = 'rgb(84,64,48)'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(-90 * s, -58 * s); g.quadraticCurveTo(-30 * s, -70 * s, 46 * s, -66 * s); g.stroke();
      for (let i = 0; i < 7; i++) { const x = -82 * s + i * 20 * s; g.beginPath(); g.moveTo(x, -60 * s - i * 0.6 * s); g.lineTo(x, -68 * s - i * 0.6 * s); g.stroke(); }
      g.strokeStyle = 'rgb(92,70,50)'; g.lineWidth = 6 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-20 * s, -62 * s); g.lineTo(-46 * s, -138 * s); g.stroke();
      g.lineWidth = 3.4 * s; g.beginPath(); g.moveTo(-58 * s, -112 * s); g.lineTo(-14 * s, -124 * s); g.stroke();
      g.fillStyle = 'rgba(214,206,178,0.42)'; g.beginPath();
      g.moveTo(-54 * s, -110 * s); g.lineTo(-18 * s, -120 * s); g.lineTo(-22 * s, -96 * s); g.lineTo(-30 * s, -100 * s); g.lineTo(-36 * s, -86 * s); g.lineTo(-44 * s, -94 * s); g.closePath(); g.fill();
      g.restore();
      // sand drift over the stern and rubble
      const sd = g.createLinearGradient(0, -22 * s, 0, 4 * s); sd.addColorStop(0, 'rgba(184,166,128,0)'); sd.addColorStop(0.5, 'rgba(184,166,128,0.85)'); sd.addColorStop(1, 'rgba(160,142,108,0.95)');
      g.fillStyle = sd; g.beginPath(); g.ellipse(-60 * s, 4 * s, 70 * s, 20 * s, 0, Math.PI, T); g.fill();
      Env.rock(g, 92 * s, 6 * s, 30 * s, 12 * s, rnd, ROCK);
    },
    deco_coralbush(g, s, rnd) {
      Env.rock(g, 0, 5 * s, 80 * s, 16 * s, rnd, ROCK);
      // brain coral dome (left)
      const bx = -22 * s, by = -2 * s, br = 20 * s;
      const bg = g.createRadialGradient(bx - br * 0.3, by - br * 1.2, 1, bx, by - br * 0.6, br * 1.2);
      bg.addColorStop(0, 'rgb(214,206,140)'); bg.addColorStop(1, 'rgb(130,124,74)');
      g.fillStyle = bg; g.beginPath(); g.ellipse(bx, by, br, br * 0.9, 0, Math.PI, T); g.fill();
      g.strokeStyle = 'rgba(90,80,40,0.45)'; g.lineWidth = 1.1 * s;
      for (let i = 0; i < 7; i++) { g.beginPath(); const yy = by - (i + 1) * 2.4 * s; for (let k = 0; k <= 12; k++) { const x = bx - br * Math.sqrt(Math.max(0, 1 - ((i + 1) / 8) ** 2)) * (1 - 2 * k / 12); const y = yy + Math.sin(k * 1.9 + i) * 1.4 * s; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      // staghorn (centre-right, violet)
      g.lineCap = 'round';
      const hue = [186, 120, 176];
      const branch = (x, y, len, ang, d, w) => {
        if (d < 0 || len < 3) return;
        const ex = x + Math.sin(ang) * len, ey = y - Math.cos(ang) * len;
        g.strokeStyle = C(M([90, 54, 84], hue, 0.5 + (3 - d) * 0.14)); g.lineWidth = w;
        g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
        if (d === 0) { g.fillStyle = C(M(hue, [255, 230, 250], 0.4)); g.beginPath(); g.arc(ex, ey, w * 0.55, 0, T); g.fill(); }
        branch(ex, ey, len * 0.7, ang - 0.45 - rnd() * 0.2, d - 1, w * 0.78);
        if (rnd() < 0.85) branch(ex, ey, len * 0.66, ang + 0.4 + rnd() * 0.25, d - 1, w * 0.78);
      };
      branch(12 * s, -2 * s, 24 * s, 0.15, 3, 6 * s);
      branch(26 * s, 0, 18 * s, 0.6, 2, 5 * s);
      // orange tube coral (front)
      for (let i = 0; i < 6; i++) {
        const x = (-4 + i * 5) * s + (rnd() - 0.5) * 2 * s, h = (10 + rnd() * 12) * s, w = 3.6 * s;
        g.fillStyle = wood(g, 0, -h, 0, 0, [236, 150, 96], [150, 76, 52]); g.beginPath(); g.roundRect(x - w / 2, -h, w, h, w / 2); g.fill();
        g.fillStyle = 'rgb(96,40,30)'; g.beginPath(); g.ellipse(x, -h, w * 0.42, w * 0.25, 0, 0, T); g.fill();
      }
    },
    deco_seafan(g, s, rnd) {
      Env.rock(g, 0, 4 * s, 40 * s, 12 * s, rnd, ROCK);
    },
    deco_anchor(g, s, rnd) {
      g.save(); g.rotate(0.22);
      const iron = (w) => { g.strokeStyle = 'rgb(58,60,62)'; g.lineWidth = w + 2.4 * s; g.stroke(); g.strokeStyle = 'rgb(104,96,88)'; g.lineWidth = w; g.stroke(); };
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, -84 * s); g.lineTo(0, -6 * s); iron(7 * s);                         // shank
      g.beginPath(); g.moveTo(-20 * s, -70 * s); g.lineTo(20 * s, -70 * s); iron(5.5 * s);           // stock
      g.beginPath(); g.moveTo(-30 * s, -22 * s); g.quadraticCurveTo(-26 * s, 0, 0, -4 * s); g.quadraticCurveTo(26 * s, 0, 30 * s, -22 * s); iron(6.5 * s); // arms
      g.fillStyle = 'rgb(84,80,76)';
      for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 30 * s, -22 * s); g.lineTo(d * 37 * s, -32 * s); g.lineTo(d * 24 * s, -26 * s); g.closePath(); g.fill(); }
      g.lineWidth = 3 * s; g.strokeStyle = 'rgb(88,84,80)'; g.beginPath(); g.arc(0, -90 * s, 6 * s, 0, T); g.stroke();   // ring
      // rust blooms
      g.fillStyle = 'rgba(150,84,44,0.45)';
      for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((rnd() - 0.5) * 8 * s, -10 * s - rnd() * 70 * s, (2 + rnd() * 2.5) * s, (1.5 + rnd() * 2) * s, 0, 0, T); g.fill(); }
      // old rope wound round the shank
      g.strokeStyle = 'rgb(168,140,96)'; g.lineWidth = 2.6 * s;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(0, (-52 + i * 5) * s, 6.4 * s, 2.2 * s, -0.2, 0, Math.PI); g.stroke(); }
      g.beginPath(); g.moveTo(5 * s, -38 * s); g.quadraticCurveTo(18 * s, -20 * s, 12 * s, 2 * s); g.stroke();
      g.restore();
      Env.rock(g, -14 * s, 4 * s, 34 * s, 9 * s, rnd, ROCK);
    },
    deco_lighthouse(g, s, rnd) {
      Env.rock(g, 0, 6 * s, 64 * s, 22 * s, rnd, ROCK);
      // tapered tower, red / white bands
      const yb = -14 * s, yt = -112 * s, wb = 18 * s, wt = 11 * s;
      const at = y => wb + (wt - wb) * ((y - yb) / (yt - yb));
      g.save();
      g.beginPath(); g.moveTo(-wb, yb); g.lineTo(-wt, yt); g.lineTo(wt, yt); g.lineTo(wb, yb); g.closePath(); g.clip();
      for (let i = 0; i < 5; i++) { const y0 = yb + (yt - yb) * i / 5, y1 = yb + (yt - yb) * (i + 1) / 5; g.fillStyle = i % 2 ? 'rgb(206,92,84)' : 'rgb(226,222,212)'; g.fillRect(-wb, y1, wb * 2, y0 - y1); }
      const sh = g.createLinearGradient(-wb, 0, wb, 0); sh.addColorStop(0, 'rgba(236,226,196,0.18)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(2,12,18,0.38)');
      g.fillStyle = sh; g.fillRect(-wb, yt, wb * 2, yb - yt);
      g.fillStyle = 'rgba(28,40,46,0.7)'; g.beginPath(); g.roundRect(-3 * s, -64 * s, 6 * s, 10 * s, [3 * s, 3 * s, 0, 0]); g.fill();
      g.restore();
      // gallery + lantern room frame + roof
      g.fillStyle = 'rgb(60,62,66)'; g.fillRect(-16 * s, yt - 3 * s, 32 * s, 4 * s);
      g.strokeStyle = 'rgb(60,62,66)'; g.lineWidth = 1.4 * s; g.beginPath(); g.moveTo(-16 * s, yt - 3 * s); g.lineTo(-16 * s, yt - 9 * s); g.lineTo(16 * s, yt - 9 * s); g.lineTo(16 * s, yt - 3 * s); g.stroke();
      g.fillStyle = 'rgba(60,62,66,0.9)'; g.fillRect(-10 * s, yt - 22 * s, 2 * s, 19 * s); g.fillRect(8 * s, yt - 22 * s, 2 * s, 19 * s);
      g.fillStyle = 'rgb(180,72,66)'; g.beginPath(); g.moveTo(-13 * s, yt - 22 * s); g.lineTo(0, yt - 34 * s); g.lineTo(13 * s, yt - 22 * s); g.closePath(); g.fill();
      g.fillStyle = 'rgb(60,62,66)'; g.beginPath(); g.arc(0, yt - 35 * s, 2 * s, 0, T); g.fill();
      // a few barnacles and algae at the foot
      g.fillStyle = 'rgba(96,146,96,0.45)';
      for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse((rnd() - 0.5) * 34 * s, yb - rnd() * 16 * s, (1.5 + rnd() * 3) * s, (1 + rnd() * 1.5) * s, 0, 0, T); g.fill(); }
    },
    deco_turtle(g, s, rnd) {
      Env.rock(g, 0, 5 * s, 66 * s, 12 * s, rnd, ROCK);
      // a glazed celadon sea turtle figurine
      const jade = (x, y, rx, ry, rot) => { const gr = g.createRadialGradient(x - rx * 0.3, y - ry * 0.6, 1, x, y, Math.max(rx, ry) * 1.2); gr.addColorStop(0, 'rgb(170,214,180)'); gr.addColorStop(1, 'rgb(72,126,100)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, T); g.fill(); };
      jade(-24 * s, -8 * s, 11 * s, 4 * s, -0.5); jade(24 * s, -8 * s, 11 * s, 4 * s, 0.5);    // front flippers
      jade(-17 * s, -4 * s, 7 * s, 3 * s, 0.4); jade(17 * s, -4 * s, 7 * s, 3 * s, -0.4);       // back flippers
      jade(30 * s, -16 * s, 8 * s, 6.5 * s, 0);                                                  // head
      g.fillStyle = 'rgb(30,52,44)'; g.beginPath(); g.arc(33 * s, -18 * s, 1.4 * s, 0, T); g.fill();
      // shell dome with plates
      const sg = g.createRadialGradient(-6 * s, -26 * s, 1, 0, -12 * s, 28 * s);
      sg.addColorStop(0, 'rgb(156,204,168)'); sg.addColorStop(0.6, 'rgb(94,150,118)'); sg.addColorStop(1, 'rgb(54,96,76)');
      g.fillStyle = sg; g.beginPath(); g.ellipse(0, -8 * s, 24 * s, 17 * s, 0, Math.PI, T); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(34,70,54,0.55)'; g.lineWidth = 1.2 * s;
      g.beginPath(); g.moveTo(-8 * s, -24 * s); g.lineTo(8 * s, -24 * s); g.lineTo(12 * s, -14 * s); g.lineTo(0, -9 * s); g.lineTo(-12 * s, -14 * s); g.closePath(); g.stroke();
      for (const [a, b, c2, d] of [[-8, -24, -18, -18], [8, -24, 18, -18], [-12, -14, -22, -9], [12, -14, 22, -9], [0, -9, 0, -8]]) { g.beginPath(); g.moveTo(a * s, b * s); g.lineTo(c2 * s, d * s); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(-8 * s, -20 * s, 6 * s, 2.5 * s, -0.3, 0, T); g.fill();
      g.fillStyle = 'rgb(46,84,66)'; g.fillRect(-24 * s, -9 * s, 48 * s, 2 * s);
    },
    deco_treasure(g, s, rnd) {
      // spilled coins on the sand
      for (let i = 0; i < 16; i++) { const x = (rnd() - 0.5) * 80 * s, y = (rnd() - 0.2) * 5 * s; g.fillStyle = i % 3 ? 'rgb(214,170,72)' : 'rgb(240,206,110)'; g.beginPath(); g.ellipse(x, y, 3.6 * s, 1.6 * s, 0, 0, T); g.fill(); }
      // chest body
      g.fillStyle = wood(g, 0, -34 * s, 0, 0, [130, 84, 48], [66, 40, 26]); g.beginPath(); g.roundRect(-34 * s, -32 * s, 68 * s, 32 * s, 3 * s); g.fill();
      g.fillStyle = 'rgb(178,136,64)'; g.fillRect(-34 * s, -32 * s, 5 * s, 32 * s); g.fillRect(29 * s, -32 * s, 5 * s, 32 * s); g.fillRect(-34 * s, -14 * s, 68 * s, 3 * s);
      // open lid leaning back
      g.save(); g.translate(0, -32 * s); g.rotate(-0.08);
      g.fillStyle = wood(g, 0, -30 * s, 0, 0, [110, 72, 42], [70, 44, 28]); g.beginPath(); g.moveTo(-35 * s, 0); g.lineTo(-33 * s, -26 * s); g.quadraticCurveTo(0, -34 * s, 33 * s, -26 * s); g.lineTo(35 * s, 0); g.closePath(); g.fill();
      g.fillStyle = 'rgb(40,24,16)'; g.beginPath(); g.moveTo(-30 * s, -2 * s); g.lineTo(-29 * s, -22 * s); g.quadraticCurveTo(0, -28 * s, 29 * s, -22 * s); g.lineTo(30 * s, -2 * s); g.closePath(); g.fill();
      g.restore();
      // the heap of gold, gems and a pearl string
      const heap = g.createRadialGradient(-6 * s, -44 * s, 1, 0, -34 * s, 34 * s); heap.addColorStop(0, 'rgb(255,226,128)'); heap.addColorStop(1, 'rgb(176,124,40)');
      g.fillStyle = heap; g.beginPath(); g.ellipse(0, -32 * s, 32 * s, 12 * s, 0, Math.PI, T); g.fill();
      for (let i = 0; i < 22; i++) { g.strokeStyle = 'rgba(140,96,30,0.5)'; g.lineWidth = 0.8 * s; g.beginPath(); g.ellipse((rnd() - 0.5) * 52 * s, -34 * s - rnd() * 9 * s, 3 * s, 1.3 * s, 0, 0, T); g.stroke(); }
      for (const [x, y, c] of [[-12, -38, [210, 70, 90]], [8, -41, [70, 150, 210]], [18, -35, [90, 190, 120]]]) { g.fillStyle = C(c); g.beginPath(); g.moveTo(x * s, (y - 3) * s); g.lineTo((x + 3) * s, y * s); g.lineTo(x * s, (y + 3) * s); g.lineTo((x - 3) * s, y * s); g.closePath(); g.fill(); }
      g.fillStyle = 'rgb(236,232,226)';
      for (let i = 0; i < 12; i++) { const u = i / 11; g.beginPath(); g.arc((-30 + u * 26) * s, (-30 + Math.sin(u * Math.PI) * 14) * s, 1.8 * s, 0, T); g.fill(); }
    },
    deco_glowfish(g, s, rnd) {
      Env.rock(g, 0, 6 * s, 120 * s, 26 * s, rnd, { top: [96, 104, 118], bot: [40, 44, 56], light: [200, 220, 240] });
      // dark stone stand
      g.fillStyle = wood(g, 0, -40 * s, 0, 0, [70, 78, 92], [36, 40, 52]); g.beginPath(); g.moveTo(-6 * s, -14 * s); g.lineTo(-3 * s, -52 * s); g.lineTo(3 * s, -52 * s); g.lineTo(6 * s, -14 * s); g.closePath(); g.fill();
    },
  });
  Object.assign(Decor.anim, {
    deco_wreck(ctx, s, t, light) {
      const a = 0.25 + light * 0.6;
      ctx.save(); ctx.rotate(-0.1);
      [[22, -40], [46, -44], [70, -52]].forEach(([x, y], i) => {
        const k = 0.6 + 0.4 * Math.sin(t * 1.2 + i * 1.7);
        ctx.fillStyle = `rgba(255,214,140,${a * k})`; ctx.beginPath(); ctx.arc(x * s, y * s, 4.6 * s, 0, T); ctx.fill();
        if (light > 0.2) drawGlow(ctx, x * s, y * s, 16 * s, 'rgb(255,200,120)', 0.4 * light * k);
      });
      // bubbles escape the breach
      for (let i = 0; i < 4; i++) { const p = (t * 0.32 + i / 4) % 1; Env.drawBubble(ctx, (-20 + Math.sin(p * 7 + i) * 6) * s, (-40 - p * 90) * s, (1.4 + p * 2) * s, (1 - p) * 0.75); }
      ctx.globalAlpha = 1;
      // the torn sail flutters
      ctx.fillStyle = 'rgba(214,206,178,0.3)'; ctx.beginPath();
      const f = Math.sin(t * 1.4) * 4 * s;
      ctx.moveTo(-22 * s, -96 * s); ctx.quadraticCurveTo(-16 * s + f, -88 * s, -20 * s + f, -78 * s); ctx.lineTo(-28 * s, -88 * s); ctx.closePath(); ctx.fill();
      ctx.restore();
    },
    deco_seafan(ctx, s, t) {
      // a violet gorgonian fan: radiating stems + net, swaying as one
      ctx.save(); ctx.translate(0, -4 * s);
      const sw = Math.sin(t * 0.8) * 0.06;
      ctx.transform(1, 0, sw, 1, 0, 0);
      const N = 9, stems = [];
      for (let i = 0; i < N; i++) {
        const a = -Math.PI / 2 + (i / (N - 1) - 0.5) * 1.7, L = (70 + (i % 3) * 8 - Math.abs(i - 4) * 4) * s;
        const pts = []; for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push([Math.cos(a) * L * u + Math.sin(u * 5 + i) * 2 * s, Math.sin(a) * L * u * (0.9 + 0.1 * u)]); }
        stems.push(pts);
      }
      ctx.strokeStyle = 'rgba(176,106,184,0.55)'; ctx.lineWidth = 0.9 * s; ctx.beginPath();
      for (let k = 1; k <= 6; k++) for (let i = 0; i < N - 1; i++) { ctx.moveTo(stems[i][k][0], stems[i][k][1]); ctx.lineTo(stems[i + 1][k][0], stems[i + 1][k][1]); }
      ctx.stroke();
      ctx.strokeStyle = 'rgb(150,80,160)'; ctx.lineCap = 'round';
      stems.forEach((pts, i) => { ctx.lineWidth = (2.6 - Math.abs(i - 4) * 0.2) * s; ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); });
      ctx.restore();
    },
    deco_buoy(ctx, s, t) {
      // tethered to a chain, nodding in the current
      const rot = -0.35 + Math.sin(t * 0.9) * 0.08;
      ctx.strokeStyle = 'rgb(70,70,70)'; ctx.lineWidth = 1.6 * s;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse((6 + i * 4) * s, (-2 - i * 1.5) * s, 2.4 * s, 1.4 * s, 0.5, 0, T); ctx.stroke(); }
      ctx.save(); ctx.translate(-2 * s, -6 * s); ctx.rotate(rot);
      ctx.beginPath(); ctx.ellipse(0, -24 * s, 14 * s, 24 * s, 0, 0, T); ctx.save(); ctx.clip();
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? 'rgb(222,218,208)' : 'rgb(196,76,70)'; ctx.fillRect(-15 * s, -48 * s + i * 12 * s, 30 * s, 12 * s); }
      const sh = ctx.createLinearGradient(-14 * s, 0, 14 * s, 0); sh.addColorStop(0, 'rgba(236,226,196,0.22)'); sh.addColorStop(1, 'rgba(2,12,18,0.4)');
      ctx.fillStyle = sh; ctx.fillRect(-15 * s, -50 * s, 30 * s, 52 * s);
      ctx.restore();
      ctx.fillStyle = 'rgb(66,66,70)'; ctx.fillRect(-2 * s, -56 * s, 4 * s, 8 * s); ctx.beginPath(); ctx.arc(0, -58 * s, 3 * s, 0, T); ctx.fill();
      ctx.restore();
    },
    deco_lighthouse(ctx, s, t, light) {
      const yt = -112 * s, cy = yt - 13 * s, k = 0.75 + 0.25 * Math.sin(t * 2.2);
      // lamp
      ctx.fillStyle = `rgba(255,232,160,${0.55 + 0.35 * light})`; ctx.fillRect(-8 * s, yt - 21 * s, 16 * s, 17 * s);
      drawGlow(ctx, 0, cy, (26 + light * 30) * s, 'rgb(255,220,140)', (0.45 + light * 0.45) * k);
      // a slow sweeping beam
      const ang = Math.sin(t * 0.5) * 1.2, L = (90 + light * 80) * s, wv = 0.16;
      ctx.save(); ctx.translate(0, cy); ctx.rotate(ang);
      const gr = ctx.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, `rgba(255,236,170,${0.28 + light * 0.3})`); gr.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, -3 * s); ctx.lineTo(L, -L * wv); ctx.lineTo(L, L * wv); ctx.lineTo(0, 3 * s); ctx.closePath(); ctx.fill();
      ctx.scale(-1, 1); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
      ctx.restore();
    },
    deco_turtle(ctx, s, t) {
      // a glint travels over the glaze
      const p = (t * 0.25) % 1; if (p > 0.3) return;
      const x = (-18 + p / 0.3 * 30) * s;
      ctx.fillStyle = `rgba(255,255,255,${0.5 * Math.sin(p / 0.3 * Math.PI)})`; ctx.beginPath(); ctx.ellipse(x, -18 * s, 1.6 * s, 3.4 * s, 0.6, 0, T); ctx.fill();
    },
    deco_treasure(ctx, s, t, light) {
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.6 + i * 0.27) % 1; if (p > 0.25) continue;
        const x = [-14, 6, 20, -24][i] * s, y = [-42, -44, -36, -34][i] * s, a = Math.sin(p / 0.25 * Math.PI);
        ctx.strokeStyle = `rgba(255,250,220,${a})`; ctx.lineWidth = 1.2 * s;
        ctx.beginPath(); ctx.moveTo(x - 4 * s * a, y); ctx.lineTo(x + 4 * s * a, y); ctx.moveTo(x, y - 4 * s * a); ctx.lineTo(x, y + 4 * s * a); ctx.stroke();
      }
      drawGlow(ctx, 0, -38 * s, 34 * s, 'rgb(255,210,110)', 0.18 + light * 0.25);
    },
    deco_glowfish(ctx, s, t, light) {
      // the glowing big fish: a silver ribbon with a red crest, looping round its stand
      const N = 34, pts = [];
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), a = u * 4.4 + t * 0.35;
        pts.push([Math.cos(a) * (58 - u * 18) * s + Math.sin(t * 1.4 - u * 7) * 4 * s, -64 * s + Math.sin(a) * (22 - u * 6) * s - u * 18 * s + Math.cos(t * 1.1 - u * 6) * 4 * s]);
      }
      drawGlow(ctx, 0, -66 * s, (70 + light * 30) * s, 'rgb(150,220,255)', 0.3 + light * 0.4);
      ctx.lineCap = 'round';
      for (let i = N - 2; i >= 0; i--) {
        const u = i / (N - 1), w = (6.5 - u * 4.5) * s, [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        ctx.strokeStyle = `rgba(${226 - u * 30},${234 - u * 20},${246},${0.95 - u * 0.3})`; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        const nx = x1 - x0, ny = y1 - y0, nl = Math.hypot(nx, ny) || 1;
        ctx.strokeStyle = `rgba(224,40,58,${0.8 - u * 0.4})`; ctx.lineWidth = Math.max(0.8, w * 0.28);
        ctx.beginPath(); ctx.moveTo(x0 - ny / nl * w * 0.5, y0 + nx / nl * w * 0.5); ctx.lineTo(x0 - ny / nl * w * 1.1, y0 + nx / nl * w * 1.1); ctx.stroke();
      }
      const [hx, hy] = pts[0];
      ctx.fillStyle = 'rgb(236,242,250)'; ctx.beginPath(); ctx.arc(hx, hy, 5 * s, 0, T); ctx.fill();
      ctx.fillStyle = 'rgb(26,36,54)'; ctx.beginPath(); ctx.arc(hx + 1.5 * s, hy - 1 * s, 1.3 * s, 0, T); ctx.fill();
      ctx.strokeStyle = 'rgb(224,40,58)'; ctx.lineWidth = 1.6 * s;
      for (let k = 0; k < 4; k++) { const a = -1.9 + k * 0.25 + Math.sin(t * 3 + k) * 0.1; ctx.beginPath(); ctx.moveTo(hx, hy - 3 * s); ctx.lineTo(hx + Math.cos(a) * (12 + k * 2) * s, hy + Math.sin(a) * (12 + k * 2) * s); ctx.stroke(); }
      // lantern-fish sparks drifting up
      for (let i = 0; i < 5; i++) { const p = (t * 0.2 + i / 5) % 1; ctx.fillStyle = `rgba(160,230,255,${(1 - p) * (0.5 + light * 0.4)})`; ctx.beginPath(); ctx.arc((Math.sin(i * 2.3) * 40 + Math.sin(t + i) * 4) * s, (-30 - p * 80) * s, 1.6 * s, 0, T); ctx.fill(); }
    },
  });
})();
