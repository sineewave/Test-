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
