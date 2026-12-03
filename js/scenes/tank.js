'use strict';
// AquaWorld — 鱼缸场景
/* ============================================
   TANK SCENE  (含被动收益计算)
   ============================================ */
function _drawTankDecorations(ctx, inv, W, H, t) {
  const plants=inv.deco_plant||0, stones=inv.deco_stone||0, corals=inv.deco_coral||0;
  if(!plants&&!stones&&!corals) return;
  ctx.save();
  for(let p=0;p<plants;p++){
    const bx=W*(0.12+p*0.28), by=H-12;
    const sway=Math.sin(t*0.9+p*1.4)*8;
    for(let s=0;s<3;s++){
      const sw=Math.sin(t*0.7+p+s)*6+sway;
      ctx.beginPath();
      ctx.moveTo(bx+s*8-8,by);
      ctx.bezierCurveTo(bx+s*8-8+sw*0.3,by-22,bx+s*8-4+sw*0.7,by-38,bx+s*8+sw,by-52-s*8);
      ctx.strokeStyle=`rgba(${60+s*20},${160+s*15},${60+s*10},0.75)`;
      ctx.lineWidth=3-s*0.5; ctx.lineCap='round'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bx+s*8+sw,by-52-s*8,5,3,Math.PI*0.3,0,Math.PI*2);
      ctx.fillStyle=`rgba(80,${170+s*12},70,0.65)`; ctx.fill();
    }
  }
  for(let s=0;s<stones;s++){
    const bx=W*(0.55+s*0.22), by=H-18;
    const g=ctx.createRadialGradient(bx-8,by-10,2,bx,by,30);
    g.addColorStop(0,'rgba(160,160,170,0.9)'); g.addColorStop(1,'rgba(70,75,85,0.8)');
    ctx.beginPath();
    ctx.moveTo(bx-22,by); ctx.bezierCurveTo(bx-26,by-14,bx-12,by-28,bx,by-26);
    ctx.bezierCurveTo(bx+14,by-24,bx+22,by-10,bx+20,by);
    ctx.closePath(); ctx.fillStyle=g; ctx.fill();
    ctx.strokeStyle='rgba(50,55,65,0.4)'; ctx.lineWidth=1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx-8,by-16,6,4,0.5,0,Math.PI*2);
    ctx.fillStyle='rgba(220,220,230,0.3)'; ctx.fill();
  }
  for(let c=0;c<corals;c++){
    const bx=W*(0.78+c*0.12), by=H-10;
    const drawBranch=(x,y,len,angle,depth)=>{
      if(depth<0||len<4) return;
      const sw=Math.sin(t*0.8+c+depth)*3;
      const ex=x+Math.sin(angle+sw*0.04)*len, ey=y-Math.cos(angle)*len;
      const hue=angle>0?16:340;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ex,ey);
      ctx.strokeStyle=`hsla(${hue},75%,${50+depth*8}%,0.82)`;
      ctx.lineWidth=depth+1; ctx.lineCap='round'; ctx.stroke();
      if(depth===0){
        ctx.beginPath(); ctx.arc(ex,ey,3+Math.sin(t*1.5+c)*0.8,0,Math.PI*2);
        ctx.fillStyle=`hsla(${hue},85%,75%,0.9)`; ctx.fill();
      }
      drawBranch(ex,ey,len*0.7,angle-0.45,depth-1);
      drawBranch(ex,ey,len*0.65,angle+0.5,depth-1);
    };
    drawBranch(bx,by,22,0,3);
    drawBranch(bx-6,by,18,-0.3,2);
    drawBranch(bx+6,by,18,0.3,2);
  }
  ctx.restore();
}

/* ============================================
   PROCEDURAL TANK ENVIRONMENT (default theme)
   Layers, back → front:
     bg (static): water gradient, sun glow, blurred distant rocks/plants, depth haze, sand
     caustics on the sand (animated) → back plants (animated) → mid (static): driftwood,
     rocks, air stone, decoration stones/corals → front plants & decoration plants
     → multiply tint + vignette (time of day) → night glow → god-rays, surface shimmer
     … fish & gameplay drawn by TankScene …
     front: near marine snow, blurred foreground fronds, time-of-day overlay
   The middle band (where fish swim) only gets the smooth water gradient and very
   soft rays, so fish stay the most contrasted thing on screen.
   ============================================ */
const TANK_LIGHT = {
  //          multiply tint      vignette  god-ray colour     ray α  caustic colour     caus α  night glow  surface  snow colour
  morning: { tint:[255,234,208], edge:0.74, ray:[255,214,150], rayA:0.9,  caus:[255,226,170], causA:0.8,  glow:0,    surf:0.8,  snow:[235,225,205] },
  noon:    { tint:[255,255,252], edge:0.78, ray:[225,248,255], rayA:1.0,  caus:[255,246,215], causA:1.0,  glow:0,    surf:1.0,  snow:[215,238,236] },
  evening: { tint:[248,196,150], edge:0.68, ray:[255,176,92],  rayA:0.85, caus:[255,190,120], causA:0.6,  glow:0.25, surf:0.7,  snow:[240,200,160] },
  night:   { tint:[78,104,160],  edge:0.6,  ray:[150,186,255], rayA:0.45, caus:[140,180,255], causA:0.28, glow:1,    surf:0.4,  snow:[150,180,230] },
};
const TANK_PAL = {
  waterTop:[52,132,150], waterMid:[26,92,112], waterLow:[22,74,90], haze:[64,126,132],
  farSil:[34,92,104], nearSil:[24,72,82],
  sandHi:[226,208,168], sandMid:[201,180,138], sandLo:[146,128,98],
  kelpDark:[24,66,52], kelp:[60,132,92], kelpHi:[132,188,120],
  rockTop:[128,130,118], rockBot:[62,66,66], rockLight:[236,226,196], moss:[96,150,84],
  woodTop:[122,92,64], woodBot:[56,40,30], woodLight:[230,200,160],
};
const TANK_RAYS = [
  { xf:0.10, wf:0.06, a:0.20, period:23, ph:0.0, drift:0.020 },
  { xf:0.22, wf:0.11, a:0.20, period:31, ph:2.1, drift:0.030 },
  { xf:0.36, wf:0.05, a:0.15, period:19, ph:4.0, drift:0.020 },
  { xf:0.47, wf:0.13, a:0.12, period:37, ph:1.2, drift:0.035 },
  { xf:0.63, wf:0.05, a:0.10, period:27, ph:3.3, drift:0.020 },
  { xf:0.78, wf:0.08, a:0.08, period:41, ph:5.0, drift:0.025 },
];

class TankEnv {
  constructor() {
    this.key = ''; this.caus = new EnvCaustics(); this.snow = new EnvSnow(17); this.rays = new EnvRays(TANK_RAYS);
    this.light = null; this.glowPts = [];
  }

  /** Top of the sand at x (gentle dune: higher at the sides, a soft dip in the middle). */
  sandTopAt(x) {
    const u = Math.max(0, Math.min(1, x / this.W));
    const d = 0.62 * Math.pow(Math.abs(u - 0.47) * 2, 1.7) + 0.38 * (0.5 + 0.5 * Math.sin(u * 7.3 + 1.1));
    return this.floor - this.amp * d;
  }
  /** A y on the sand plane: f=0 at the sand's back edge, 1 at the canvas bottom. */
  sandY(x, f) { const top = this.sandTopAt(x); return top + (this.H - top) * f; }

  ensure(W, H, dpr, sandH, inv) {
    const deco = `${inv.deco_plant || 0}|${inv.deco_stone || 0}|${inv.deco_coral || 0}`;
    const key = `${Math.round(W)}|${Math.round(H)}|${dpr}|${sandH}|${deco}`;
    if (key === this.key) return;
    this.key = key;
    this.build(W, H, dpr, sandH, inv);
  }

  build(W, H, dpr, sandH, inv) {
    this.W = W; this.H = H; this.dpr = dpr; this.sandH = sandH;
    this.floor = H - sandH; this.amp = sandH * 0.34;
    const S = this.S = Env.clamp(Math.sqrt(W * H) / 1000, 0.5, 1.25);
    const P = TANK_PAL, rnd = Env.rng(9071);
    const sandPath = g => {
      g.beginPath(); g.moveTo(0, H + 1);
      for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, this.sandTopAt(x));
      g.lineTo(W, H + 1); g.closePath();
    };

    // ── static background ───────────────────────────────
    const bg = this.bg = Env.layer(W, H, dpr), g = bg.g;
    const wg = g.createLinearGradient(0, 0, 0, H);
    wg.addColorStop(0, Env.css(P.waterTop)); wg.addColorStop(0.32, Env.css(P.waterMid));
    wg.addColorStop(0.7, Env.css(P.waterLow)); wg.addColorStop(1, Env.css(P.waterLow));
    g.fillStyle = wg; g.fillRect(0, 0, W, H);
    // sunlight entering from the top-left
    const sg = g.createRadialGradient(W * 0.12, -H * 0.15, 0, W * 0.12, -H * 0.15, Math.max(W, H) * 0.85);
    sg.addColorStop(0, 'rgba(190,236,222,0.30)'); sg.addColorStop(0.5, 'rgba(150,214,210,0.10)'); sg.addColorStop(1, 'rgba(150,214,210,0)');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
    // the water surface seen from below: a bright soft band
    const surf = g.createLinearGradient(0, 0, 0, H * 0.08);
    surf.addColorStop(0, 'rgba(200,238,236,0.30)'); surf.addColorStop(1, 'rgba(200,238,236,0)');
    g.fillStyle = surf; g.fillRect(0, 0, W, H * 0.08);
    // distant scenery, two depths, rendered small (= blurred) and low contrast
    const scape = (ly, col, hMul, seed) => {
      const r = Env.rng(seed), sg2 = ly.g;
      sg2.fillStyle = Env.css(col); sg2.strokeStyle = Env.css(col); sg2.lineCap = 'round';
      for (let x = -60 * S; x < W + 60 * S;) {
        const u = x / W, side = 0.35 + Math.min(1, Math.abs(u - 0.5) * 2.2);
        const w = (70 + r() * 130) * S, h = (18 + r() * 46) * S * side * hMul;
        const base = this.floor + sandH * 0.12;
        const pts = [];
        for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; pts.push([x + Math.cos(a) * w * 0.5, base + Math.sin(a) * h * (0.75 + r() * 0.4)]); }
        pts.push([x + w * 0.5, base + 30], [x - w * 0.5, base + 30]);
        Env.smoothPath(sg2, pts); sg2.fill();
        x += w * (0.45 + r() * 0.5);
      }
      // plant silhouettes: mostly at the sides, low in the middle
      for (let i = 0; i < 26; i++) {
        const u = r(), x = u * W, side = Math.pow(Math.min(1, Math.abs(u - 0.5) * 2.3), 1.4);
        const h = H * (0.06 + side * (0.22 + r() * 0.28)) * hMul, base = this.floor + sandH * 0.1;
        const blades = 2 + (r() * 4 | 0);
        for (let b = 0; b < blades; b++) {
          const lean = (r() - 0.5) * 0.5, bh = h * (0.6 + r() * 0.4), bx = x + (r() - 0.5) * 20 * S;
          sg2.lineWidth = (3 + r() * 5) * S;
          sg2.beginPath(); sg2.moveTo(bx, base);
          sg2.quadraticCurveTo(bx + lean * bh * 0.3, base - bh * 0.6, bx + lean * bh, base - bh); sg2.stroke();
        }
      }
    };
    const far = Env.layer(W, H, dpr, 0.22); scape(far, P.farSil, 1.25, 31);
    g.drawImage(far.c, 0, 0, W, H);
    // haze between the far and near silhouettes
    const hz1 = g.createLinearGradient(0, this.floor - H * 0.4, 0, this.floor);
    hz1.addColorStop(0, Env.css(P.haze, 0)); hz1.addColorStop(1, Env.css(P.haze, 0.35));
    g.fillStyle = hz1; g.fillRect(0, this.floor - H * 0.4, W, H * 0.4 + sandH);
    const nearS = Env.layer(W, H, dpr, 0.45); scape(nearS, P.nearSil, 0.8, 57);
    g.globalAlpha = 0.85; g.drawImage(nearS.c, 0, 0, W, H); g.globalAlpha = 1;
    const hz2 = g.createLinearGradient(0, this.floor - H * 0.2, 0, this.floor + 4);
    hz2.addColorStop(0, Env.css(P.haze, 0)); hz2.addColorStop(1, Env.css(P.haze, 0.42));
    g.fillStyle = hz2; g.fillRect(0, this.floor - H * 0.2, W, H * 0.2 + sandH);

    // sand floor
    const topMin = this.floor - this.amp;
    const sd = g.createLinearGradient(0, topMin, 0, H);
    sd.addColorStop(0, Env.css(Env.mix(P.sandHi, P.haze, 0.62)));
    sd.addColorStop(0.16, Env.css(Env.mix(P.sandHi, P.haze, 0.3)));
    sd.addColorStop(0.5, Env.css(Env.mix(P.sandMid, P.haze, 0.1)));
    sd.addColorStop(1, Env.css(P.sandLo));
    sandPath(g); g.fillStyle = sd; g.fill();
    g.save(); sandPath(g); g.clip();
    // ripples — soft paired light/dark arcs
    for (let i = 0; i < 46; i++) {
      const x = rnd() * W, f = 0.12 + rnd() * 0.85, y = this.sandY(x, f), len = (40 + rnd() * 90) * S * (0.6 + f);
      g.beginPath(); g.moveTo(x - len / 2, y); g.quadraticCurveTo(x, y - 3 * S * (0.5 + f), x + len / 2, y);
      g.strokeStyle = 'rgba(96,78,52,0.10)'; g.lineWidth = 1.4 * (0.6 + f); g.stroke();
      g.beginPath(); g.moveTo(x - len / 2, y + 1.6); g.quadraticCurveTo(x, y - 3 * S * (0.5 + f) + 1.6, x + len / 2, y + 1.6);
      g.strokeStyle = 'rgba(255,244,214,0.09)'; g.stroke();
    }
    Env.grain(g, 0, topMin, W, H - topMin, rnd, W * (H - topMin) * 0.18, [
      [[110, 92, 64], 0.22, 1], [[250, 238, 206], 0.2, 1], [[168, 140, 100], 0.2, 1.5], [[90, 104, 104], 0.14, 1.2],
    ]);
    // pebbles
    for (let i = 0; i < 46; i++) {
      const x = rnd() * W, f = 0.2 + rnd() * 0.8, y = this.sandY(x, f), r = (1.4 + rnd() * 3.4) * S * (0.6 + f * 0.6);
      const c = Env.mix([[150, 140, 122], [120, 112, 100], [170, 150, 120], [110, 118, 112]][i % 4], P.haze, 0.25 * (1 - f));
      Env.shadow(g, x + r * 0.2, y + r * 0.35, r * 1.4, r * 0.5, 0.25);
      g.fillStyle = Env.css(c); g.beginPath(); g.ellipse(x, y, r, r * 0.66, rnd(), 0, Env.TAU); g.fill();
      g.fillStyle = 'rgba(255,248,226,0.16)'; g.beginPath(); g.ellipse(x - r * 0.2, y - r * 0.25, r * 0.55, r * 0.3, 0, 0, Env.TAU); g.fill();
    }
    // darker front edge (closer to the glass, out of the light)
    const fe = g.createLinearGradient(0, H - sandH * 0.4, 0, H);
    fe.addColorStop(0, 'rgba(30,24,18,0)'); fe.addColorStop(1, 'rgba(30,24,18,0.22)');
    g.fillStyle = fe; g.fillRect(0, H - sandH * 0.4, W, sandH * 0.4);
    g.restore();

    // caustic mask: sand, brightest in the lit middle depth
    this.caus.build(W, H, topMin - 2, mg => {
      const cg = mg.createLinearGradient(0, topMin, 0, H);
      cg.addColorStop(0, 'rgba(0,0,0,0.35)'); cg.addColorStop(0.3, 'rgba(0,0,0,1)'); cg.addColorStop(1, 'rgba(0,0,0,0.55)');
      sandPath(mg); mg.fillStyle = cg; mg.fill();
    }, dpr);

    // ── plants (animated) ───────────────────────────────
    const fillOf = (b, depth, bright = 0) => {
      const hz = depth * 0.42;
      const base = Env.mix(P.kelpDark, P.haze, hz), body = Env.mix(Env.mix(P.kelp, P.kelpHi, bright * 0.4), P.haze, hz * 0.9);
      const tip = Env.mix(Env.mix(P.kelpHi, P.kelp, 0.3 - bright * 0.3), P.haze, hz * 0.8);
      return Env.bladeFill(g, b, base, body, tip);
    };
    const blade = (x, y, h, w, o = {}) => ({
      x, y, h, w, profile: o.profile || 'ribbon', segs: o.segs || (h > 160 ? 14 : 9),
      amp: o.amp ?? (0.035 + rnd() * 0.05), period: 4 + rnd() * 3, ph: rnd() * Env.TAU,
      k: 1.8 + rnd() * 1.4, lean: o.lean ?? (rnd() - 0.5) * 0.12, twist: o.twist || 0,
    });
    const kq = Env.clamp(W / 1200, 0.45, 1.2); // fewer blades on narrow screens
    this.back = [];
    // left: vallisneria — tall twisting ribbons, tallest at the edge
    for (let i = 0, n = Math.round(12 * kq); i < n; i++) {
      const u = Math.pow(rnd(), 1.3) * 0.25, x = u * W, depth = 0.35 + rnd() * 0.65;
      const h = H * (0.32 + rnd() * 0.3) * (1 - u * 1.3), b = blade(x, this.sandY(x, 0.02 + rnd() * 0.1), h, (4 + rnd() * 4) * S, { twist: 2 + rnd() * 3, lean: 0.02 + rnd() * 0.1 });
      b.fill = fillOf(b, depth); b.depth = depth; this.back.push(b);
    }
    // right: broad kelp ribbons with a midrib
    for (let i = 0, n = Math.round(9 * kq); i < n; i++) {
      const u = 1 - Math.pow(rnd(), 1.4) * 0.22, x = u * W, depth = 0.3 + rnd() * 0.7;
      const h = H * (0.36 + rnd() * 0.3) * (1 - (1 - u) * 1.2), b = blade(x, this.sandY(x, 0.02 + rnd() * 0.08), h, (11 + rnd() * 8) * S, { lean: -0.02 - rnd() * 0.1, amp: 0.03 + rnd() * 0.035 });
      b.fill = fillOf(b, depth); b.rib = Env.css(Env.mix(P.kelpHi, P.haze, depth * 0.4), 0.22); b.depth = depth; this.back.push(b);
    }
    // centre: a low lawn of short grass so the swim band stays open
    for (let i = 0, n = Math.round(24 * kq); i < n; i++) {
      const x = W * (0.26 + rnd() * 0.5), depth = 0.2 + rnd() * 0.6;
      const b = blade(x, this.sandY(x, 0.04 + rnd() * 0.16), H * (0.035 + rnd() * 0.06), (2.6 + rnd() * 2.2) * S, { amp: 0.08 + rnd() * 0.08 });
      b.fill = fillOf(b, depth, 0.4); this.back.push(b);
    }
    this.back.sort((a, b) => a.y - b.y);

    const stem = (x, y, h, o = {}) => ({ x, y, h, w: 0, amp: 0.03 + rnd() * 0.04, period: 4.5 + rnd() * 2.5, ph: rnd() * Env.TAU, k: 1.6 + rnd(), lean: (rnd() - 0.5) * 0.25, sz: o.sz || 1 });
    const ludwigia = (cx, f, n, hMin, hMax, spread) => ({
      kind: 'ludwigia', gap: 14 * S, leaf: 21 * S, bands: [0.34, 0.66], stemW: 1.5,
      stemCol: 'rgba(110,78,58,0.85)', cols: ['rgba(104,130,78,0.96)', 'rgba(164,104,76,0.96)', 'rgba(182,88,70,0.96)'],
      stems: Array.from({ length: n }, () => { const x = cx + (rnd() - 0.5) * spread; return stem(x, this.sandY(x, f + rnd() * 0.05), H * (hMin + rnd() * (hMax - hMin))); }),
    });
    const round = (cx, f, n, hMin, hMax, spread) => ({
      kind: 'round', gap: 13 * S, leaf: 16 * S, bands: [0.5, 2], stemW: 1.2,
      stemCol: 'rgba(70,112,64,0.9)', cols: ['rgba(58,118,70,0.97)', 'rgba(70,136,78,0.97)', ''], hi: 'rgba(132,190,112,0.8)',
      stems: Array.from({ length: n }, () => { const x = cx + (rnd() - 0.5) * spread; return stem(x, this.sandY(x, f + rnd() * 0.05), H * (hMin + rnd() * (hMax - hMin))); }),
    });
    this.stems = [
      ludwigia(W * 0.74, 0.05, Math.max(4, Math.round(6 * kq)), 0.16, 0.32, 70 * S),
      round(W * 0.27, 0.1, Math.max(3, Math.round(5 * kq)), 0.12, 0.22, 40 * S),
    ];

    // ── static mid-ground: driftwood, rocks, air stone, decorations ──
    const mid = this.mid = Env.layer(W, H, dpr), m = mid.g;
    const rockPal = { top: Env.mix(P.rockTop, P.haze, 0.15), bot: P.rockBot, light: P.rockLight, moss: P.moss };
    const wx = x => x * W;
    const dw = {
      main: [[wx(0.0) - 10, this.sandY(wx(0.02), 0.6)], [wx(0.12), this.sandY(wx(0.12), 0.1)], [wx(0.15), this.floor - H * 0.16], [wx(0.245), this.floor - H * 0.25]],
      limbs: [
        [[wx(0.105), this.floor - H * 0.01], [wx(0.11), this.floor - H * 0.13], [wx(0.06), this.floor - H * 0.17], [wx(0.045), this.floor - H * 0.28]],
        [[wx(0.19), this.floor - H * 0.2], [wx(0.215), this.floor - H * 0.25], [wx(0.25), this.floor - H * 0.29], [wx(0.29), this.floor - H * 0.3]],
      ],
    };
    Env.shadow(m, wx(0.12), this.sandY(wx(0.12), 0.45), W * 0.14, sandH * 0.18, 0.4);
    Env.driftwood(m, dw, 50 * S, rnd, { top: P.woodTop, bot: P.woodBot, light: P.woodLight });
    this.midTop = Math.max(0, this.floor - H * 0.34);
    Env.rock(m, wx(0.16), this.sandY(wx(0.16), 0.62), 150 * S, 88 * S, rnd, rockPal);
    Env.rock(m, wx(0.255), this.sandY(wx(0.255), 0.72), 60 * S, 34 * S, rnd, rockPal);
    Env.rock(m, wx(0.85), this.sandY(wx(0.85), 0.5), 210 * S, 122 * S, rnd, rockPal);
    Env.rock(m, wx(0.955), this.sandY(wx(0.955), 0.72), 110 * S, 64 * S, rnd, rockPal);
    Env.rock(m, wx(0.745), this.sandY(wx(0.745), 0.8), 48 * S, 26 * S, rnd, rockPal);
    Env.rock(m, wx(0.53), this.sandY(wx(0.53), 0.85), 30 * S, 15 * S, rnd, rockPal);
    // air stone: a small cylinder half buried in the sand
    const as = this.airStone = { x: wx(0.665), y: this.sandY(wx(0.665), 0.42) };
    Env.shadow(m, as.x + 2, as.y + 3 * S, 18 * S, 5 * S, 0.4);
    const asg = m.createLinearGradient(0, as.y - 8 * S, 0, as.y + 3 * S);
    asg.addColorStop(0, 'rgba(150,146,136,1)'); asg.addColorStop(1, 'rgba(84,82,80,1)');
    m.fillStyle = asg; m.beginPath(); m.roundRect(as.x - 13 * S, as.y - 8 * S, 26 * S, 11 * S, 4 * S); m.fill();
    m.fillStyle = 'rgba(40,40,40,0.25)';
    for (let i = 0; i < 18; i++) m.fillRect(as.x - 12 * S + rnd() * 24 * S, as.y - 7 * S + rnd() * 9 * S, 1, 1);
    m.strokeStyle = 'rgba(60,70,70,0.5)'; m.lineWidth = 1.5; m.beginPath();
    m.moveTo(as.x + 13 * S, as.y - 3 * S); m.bezierCurveTo(as.x + 40 * S, as.y - 2 * S, as.x + 50 * S, as.y + 10 * S, as.x + 70 * S, as.y + 14 * S); m.stroke();
    as.y -= 8 * S;

    // decorations bought in the shop (same counts as before; new look)
    const DECO_PLANT_X = [0.36, 0.585, 0.455], DECO_STONE_X = [0.415, 0.63], DECO_CORAL_X = [0.505, 0.335];
    for (let s = 0; s < (inv.deco_stone || 0); s++) {
      const x = wx(DECO_STONE_X[s % 2] + (s >= 2 ? 0.04 : 0));
      Env.rock(m, x, this.sandY(x, 0.6), 78 * S, 46 * S, rnd, { top: [138, 132, 120], bot: [70, 68, 66], light: P.rockLight, moss: [104, 160, 92] });
      Env.rock(m, x + 36 * S, this.sandY(x + 36 * S, 0.75), 34 * S, 18 * S, rnd, rockPal);
    }
    for (let c = 0; c < (inv.deco_coral || 0); c++) this._coral(m, wx(DECO_CORAL_X[c % 2]), this.sandY(wx(DECO_CORAL_X[c % 2]), 0.5), S, rnd, c);
    this.deco = [];
    for (let p = 0; p < (inv.deco_plant || 0); p++) {
      const cx = wx(DECO_PLANT_X[p % 3]), kind = p % 3;
      if (kind === 0) {
        for (let i = 0; i < 7; i++) {
          const x = cx + (rnd() - 0.5) * 34 * S, b = blade(x, this.sandY(x, 0.55 + rnd() * 0.1), H * (0.1 + rnd() * 0.12), (5 + rnd() * 3) * S, { twist: 2 + rnd() * 2 });
          b.fill = fillOf(b, 0, 0.8); this.deco.push({ blade: b });
        }
      } else if (kind === 1) this.deco.push({ stem: ludwigia(cx, 0.55, 4, 0.1, 0.17, 26 * S) });
      else this.deco.push({ stem: round(cx, 0.55, 4, 0.08, 0.14, 30 * S) });
    }
    // short tufts in front of the rocks
    this.front = [];
    for (const [u, f, n] of [[0.09, 0.82, 6], [0.215, 0.88, 5], [0.79, 0.86, 6], [0.905, 0.9, 5], [0.6, 0.9, 4]]) {
      for (let i = 0; i < n; i++) {
        const x = wx(u) + (rnd() - 0.5) * 40 * S, b = blade(x, this.sandY(x, f + rnd() * 0.06), H * (0.03 + rnd() * 0.05), (3 + rnd() * 2.5) * S, { amp: 0.1 + rnd() * 0.08 });
        b.fill = fillOf(b, 0, 1); this.front.push(b);
      }
    }

    // ── foreground fronds (blurred, dark, framing the edges) ──
    const fw = this.fw = Env.clamp(W * 0.14, 60, 210), fh = this.fh = Env.clamp(Math.min(H * 0.5, W * 0.55), 150, 440);
    const leaves = [
      { x: -0.2 * fw, y: 0, ang: -1.38, len: fh * 0.95, wid: fw * 0.2, curl: 0.2 },
      { x: 0.0, y: 0, ang: -1.0, len: fh * 0.7, wid: fw * 0.24, curl: 0.3 },
      { x: -0.1 * fw, y: 0, ang: -0.55, len: fw * 1.2, wid: fw * 0.22, curl: 0.3 },
      { x: 0.1 * fw, y: 0, ang: -1.6, len: fh * 0.52, wid: fw * 0.16, curl: -0.2 },
    ];
    const ffill = ['rgba(6,22,22,0.9)', 'rgba(18,52,44,0.82)'];
    this.frond = new EnvFrond(fw * 1.5, fh, dpr, leaves, ffill, 'rgba(60,110,84,0.35)', false);
    const leaves2 = [
      { x: -0.15 * fw, y: 0, ang: -1.42, len: fh * 0.82, wid: fw * 0.19, curl: 0.22 },
      { x: 0.0, y: 0, ang: -0.95, len: fh * 0.6, wid: fw * 0.23, curl: 0.3 },
      { x: -0.08 * fw, y: 0, ang: -0.5, len: fw * 0.95, wid: fw * 0.2, curl: 0.28 },
    ];
    this.frond2 = new EnvFrond(fw * 1.5, fh, dpr, leaves2.map(L => Object.assign(L, { x: L.x + fw * 0.15 })), ffill, 'rgba(60,110,84,0.35)', true);
    this.rays.build(W, H);

    this.snow.resize(W, H);
  }

  /** Muted branching coral on a small base rock (static). */
  _coral(g, x, y, S, rnd, idx) {
    Env.shadow(g, x, y + 2, 34 * S, 7 * S, 0.35);
    const hue = idx % 2 ? [214, 128, 112] : [220, 150, 108];
    const branch = (bx, by, len, ang, depth, w) => {
      if (depth < 0 || len < 3) return;
      const ex = bx + Math.sin(ang) * len, ey = by - Math.cos(ang) * len;
      g.strokeStyle = Env.css(Env.mix([120, 64, 58], hue, 0.55 + (3 - depth) * 0.12)); g.lineWidth = w;
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.sin(ang) * len * 0.3 + 2, by - len * 0.6, ex, ey); g.stroke();
      if (depth === 0) {
        g.fillStyle = Env.css(Env.mix(hue, [255, 220, 190], 0.25), 0.9);
        g.beginPath(); g.arc(ex, ey, w * 0.62, 0, Env.TAU); g.fill();
      }
      branch(ex, ey, len * (0.68 + rnd() * 0.1), ang - 0.35 - rnd() * 0.2, depth - 1, w * 0.74);
      branch(ex, ey, len * (0.64 + rnd() * 0.1), ang + 0.35 + rnd() * 0.2, depth - 1, w * 0.74);
    };
    g.lineCap = 'round';
    branch(x, y, 24 * S, 0, 3, 7 * S);
    branch(x - 8 * S, y, 18 * S, -0.45, 2, 5.5 * S);
    branch(x + 8 * S, y, 19 * S, 0.45, 2, 5.5 * S);
    Env.rock(g, x, y + 4 * S, 40 * S, 14 * S, rnd, { top: [124, 120, 110], bot: [66, 64, 62], light: [236, 226, 196] });
  }

  updateLight(dt) {
    const tod = getCurrentTimeOfDay(), T = TANK_LIGHT[tod] || TANK_LIGHT.noon;
    if (!this.light) { this.light = JSON.parse(JSON.stringify(T)); return; }
    const k = Math.min(1, dt * 0.6), L = this.light;
    for (const key in T) {
      if (Array.isArray(T[key])) for (let i = 0; i < 3; i++) L[key][i] += (T[key][i] - L[key][i]) * k;
      else L[key] += (T[key] - L[key]) * k;
    }
  }

  /** Everything behind the fish. */
  drawBack(ctx, t, dt) {
    const W = this.W, H = this.H, L = this.light;
    this.snow.update(dt, t);
    Env.blit(ctx, this.bg);
    this.caus.draw(ctx, t, L.caus, 0.2 * L.causA);
    for (const b of this.back) Env.drawBlade(ctx, b, t);
    for (const p of this.stems) Env.drawStemPlant(ctx, p, t, null);
    const d = this.dpr, my = Math.floor(this.midTop * d), mh = this.mid.c.height - my;
    ctx.drawImage(this.mid.c, 0, my, this.mid.c.width, mh, 0, my / d, this.mid.c.width / d, mh / d);
    const glow = this.glowPts; glow.length = 0;
    for (const dc of this.deco) {
      if (dc.blade) Env.drawBlade(ctx, dc.blade, t); else Env.drawStemPlant(ctx, dc.stem, t, glow);
    }
    for (const b of this.front) Env.drawBlade(ctx, b, t);
    // time of day: multiply tint with a soft vignette (keeps hue, darkens corners)
    const cx = W * 0.45, cy = H * 0.42, R = Math.hypot(W, H) * 0.62;
    const tg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    tg.addColorStop(0, Env.css(L.tint)); tg.addColorStop(0.45, Env.css(L.tint));
    tg.addColorStop(1, Env.css(Env.mix([0, 0, 0], L.tint, L.edge)));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    if (L.glow > 0.02) {
      // the stem plants' glow points too (collected only when glowing)
      for (const p of this.stems) if (p.kind === 'round') this._collectRound(p, t, glow);
      Env.drawGlows(ctx, glow, [110, 255, 205], 0.22 * L.glow, t);
    }
    this.rays.draw(ctx, t, L.ray, L.rayA);
    // surface shimmer
    ctx.save(); ctx.globalAlpha = 0.16 * L.surf; ctx.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      const wy = 6 + i * 6 + Math.sin(t * 0.5 + i * 1.1) * 2;
      ctx.beginPath(); ctx.moveTo(0, wy);
      for (let x = 0; x <= W; x += 16) ctx.lineTo(x, wy + Math.sin(x * 0.03 + t * 0.8 + i * 2) * 2.5);
      ctx.strokeStyle = `rgba(215,245,245,${0.5 - i * 0.13})`; ctx.stroke();
    }
    ctx.restore();
    this.snow.draw(ctx, false, L.snow, 0.8);
  }

  _collectRound(p, t, out) {
    // cheap approximation: glow at the top of each stem
    const C = [];
    for (const st of p.stems) { Env.bladeCenter(st, t, 4, C); out.push(C[8], C[9], p.leaf * 0.9, C[4], C[5], p.leaf * 0.7); }
  }

  /** Everything in front of the fish. */
  drawFront(ctx, t) {
    const W = this.W, H = this.H, L = this.light;
    this.snow.draw(ctx, true, L.snow, 0.85);
    const fw = this.fw, fh = this.fh, d = this.dpr;
    const dark = Env.clamp(0.55 + (L.tint[0] + L.tint[1] + L.tint[2]) / 765 * 0.45, 0.5, 1);
    ctx.save();
    this.frond.draw(ctx, -fw * 0.18, H + fh * 0.03, Math.sin(t * Env.TAU / 6.3), dark, d);
    this.frond2.draw(ctx, W - this.frond2.w + fw * 0.22, H + fh * 0.12, -Math.sin(t * Env.TAU / 5.4 + 1.7), dark, d);
    ctx.restore();
    // existing time-of-day tint (TIME_CONFIG), softened: the multiply pass did most of the work
    // (only where it matters: evening / night also tint the fish a little)
    const tod = getCurrentTimeOfDay(), tc = TIME_CONFIG[tod];
    if (tc && (tod === 'evening' || tod === 'night')) { ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = tc.overlay; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
}

const TANK_FOOD_RADIUS = 140;   // fish notice pellets within this distance
const TANK_EAT_RADIUS  = 30;
const TANK_CHASE_MULT  = 1.5;   // max chase speed = 1.5 × cruise
const PELLET_REST_S    = 5;     // seconds a pellet lies on the sand…
const PELLET_FADE_S    = 3;     // …then fades out (gone ≤ 8s after landing)
const TANK_SAND_H      = 48;    // sand height of the classic PNG theme

class TankScene {
  constructor(canvas, gs) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.gs=gs; this.t=0;
    this.bubbles=[]; this.clickBubbles=[]; this.lastBubble=0;
    this._foodParticles=[]; this._coinParticles=[]; this._levelParticles=[];
    this._lastStaminaShown=null;
    // Light rays stored as fractions of W so they survive resizes.
    this.rays = [
      {xf:0.44, w:58, phase:0.5, alpha:0.15},  // main beam
      ...Array.from({length:5},(_,i)=>({
        xf:(i+0.5)/5+(Math.random()-0.5)*0.054,
        w:12+Math.random()*20, phase:Math.random()*Math.PI*2, alpha:0.065+Math.random()*0.04,
      }))
    ];
    this.env = new TankEnv();
    this._bindTankClick();
    this._onResize=()=>this._clampToBounds();
    canvas.addEventListener('viewportresize', this._onResize);
    this._clampToBounds();
  }

  get W(){ return viewSize(this.canvas).W; }
  get H(){ return viewSize(this.canvas).H; }

  /** Kept for UIManager.toggleObsMode (it calls Game.tank._resizeCanvas?.()). */
  _resizeCanvas(){ Viewport.fit(this.canvas); this._clampToBounds(); }

  destroy(){
    const c=this.canvas;
    c.removeEventListener('click', this._onTap);
    c.removeEventListener('touchstart', this._onTap, {passive:false});
    c.removeEventListener('viewportresize', this._onResize);
    this.active=false; this._destroyed=true;
  }

  /** 'png' = the old painted background (Game.state.tankTheme==='coral_png'); default is procedural. */
  _theme(){ return this.gs.tankTheme==='coral_png' ? 'png' : 'proc'; }

  /** Sand depth in logical px. Fish, pellets and the environment all derive the floor from this. */
  _sandH(){
    if(this._theme()==='png') return TANK_SAND_H;
    return Math.round(Math.max(56, Math.min(110, this.H*0.13)));
  }
  /** Nominal sand top (the dune's lowest point); fish stay above it. */
  _floorTop(){ return this.H-this._sandH(); }

  _ensureEnv(){
    this.env.ensure(this.W, this.H, this.canvas.dpr||1, this._sandH(), this.gs.inventory||{});
    return this.env;
  }

  /** Fish art is authored for a ~1000px-wide tank; shrink it on small (phone) tanks. */
  _fishScale(){
    const k=Math.min(this.W/1000, this.H/640);
    return k>=1 ? 1 : Math.max(0.55, k);
  }

  _fishBounds(){
    const W=this.W, H=this.H;
    const m=Math.min(75, W*0.16);
    const minY=Math.min(65, H*0.15);
    return { m, minX:m*0.5, maxX:W-m*0.5, minY, maxY:Math.max(minY+1, this._floorTop()-37) };
  }

  /** Fish are constructed with coordinates for the old fixed 700×420 tank; map each
   *  newly seen fish proportionally into the current tank once. */
  _placeNewFish(){
    if(!this._placed) this._placed=new WeakSet();
    if(!this.canvas.vpMeasured) return; // not laid out yet — wait for a real size
    const W=this.W, H=this.H;
    for(const f of this.gs.tankFish||[]){
      if(this._placed.has(f)) continue;
      this._placed.add(f);
      const b=this._fishBounds();
      f.x=b.minX+b.m*0.5+Math.random()*Math.max(1,b.maxX-b.minX-b.m);
      f.baseY=b.minY+Math.random()*Math.max(1,b.maxY-b.minY); f.y=f.baseY;
    }
  }

  /** Pull fish, bubbles and pellets back inside the (possibly resized) tank. */
  _clampToBounds(){
    this._placeNewFish();
    const W=this.W, H=this.H, b=this._fishBounds();
    for(const f of this.gs.tankFish||[]){
      if(!(f.x>=b.minX&&f.x<=b.maxX)) f.x=Math.max(b.m, Math.min(W-b.m, isFinite(f.x)?f.x:W/2));
      if(!(f.baseY>=b.minY&&f.baseY<=H-30)) f.baseY=Math.max(b.minY, Math.min(b.maxY, isFinite(f.baseY)?f.baseY:H/2));
      f.y=Math.max(10, Math.min(H-20, f.y));
    }
    for(const arr of [this.bubbles,this.clickBubbles]) for(const bb of arr){ bb.x=Math.max(4,Math.min(W-4,bb.x)); if(bb.y>H) bb.y=H-10; }
    for(const p of this._foodParticles){
      p.x=Math.max(8,Math.min(W-8,p.x));
      if(p.restT!=null) p.y=this._pelletRestY(p); else p.y=Math.min(p.y,this._pelletRestY(p));
    }
  }

  /** Pellets come to rest on the sand plane, a little in front of the dune's crest. */
  _pelletRestY(p){
    if(this._theme()==='png') return this.H-TANK_SAND_H*0.72+(p.restJitter||0);
    return this._ensureEnv().sandY(p.x, 0.3)+(p.restJitter||0);
  }

  _spawnBubble() {
    const W=this.W, H=this.H, pad=Math.min(50,W*0.1);
    if(this._theme()==='png'){
      this.bubbles.push({ x:pad+Math.random()*(W-pad*2), y:H-10,
        r:2+Math.random()*4, vy:0.6+Math.random()*0.5, drift:0.6+Math.random()*1.2, alpha:0 });
      return;
    }
    // a slow stream from the air stone, plus the odd bubble escaping the sand
    const env=this._ensureEnv(), st=env.airStone;
    if(Math.random()<0.85) this.bubbles.push({ x:st.x+(Math.random()-0.5)*14*env.S, y:st.y,
      r:(1.5+Math.random()*2.6)*Math.max(0.8,env.S), vy:0.55+Math.random()*0.35, drift:0.8+Math.random()*1.2, ph:Math.random()*6.28, alpha:0 });
    else { const x=pad+Math.random()*(W-pad*2);
      this.bubbles.push({ x, y:env.sandY(x,0.2), r:0.9+Math.random()*1.4, vy:0.4+Math.random()*0.3, drift:0.6+Math.random(), ph:Math.random()*6.28, alpha:0 }); }
  }

  _bindTankClick(){
    const c=this.canvas;
    this._onTap=e=>{
      // B3: the canvas is shared by every scene — only react while the tank is showing.
      if(this._destroyed||typeof Game==='undefined'||Game.scene!=='tank'||Game.tank!==this) return;
      if(e.touches) e.preventDefault();
      const pt=eventPoint(e), {x,y}=Viewport.toLogical(c, pt.clientX, pt.clientY);
      const f=this._pickFish(x,y);
      if(!f) return;
      const dx=f.x-x;
      if((f.tameness||0)>=60){
        // tame fish: wag/surface curious bubbles, gain tiny tameness
        f.tameness=Math.min(100,f.tameness+2);
        for(let i=0;i<3;i++) this.clickBubbles.push({
          x:f.x+(Math.random()-0.5)*16, y:f.y-8+(Math.random()-0.5)*8,
          r:1+Math.random()*1.8, vy:0.6+Math.random()*0.5,
          drift:(Math.random()-0.5)*1.2, alpha:0.7, life:1,
        });
        this._levelParticles.push({x:f.x+(Math.random()-0.5)*14, y:f.y-10, label:'♥', vy:-38-Math.random()*18, life:1.2, maxLife:1.2, isLabel:true, color:'#ff6b9d'});
      } else {
        // flee
        f.vx=(dx>0?1:-1)*f.def.speed*3.5; f.fleeTimer=1.6;
        this._setFacing(f, f.vx>0?1:-1);
        // burst bubbles
        for(let i=0;i<5;i++) this.clickBubbles.push({
          x:f.x+(Math.random()-0.5)*20, y:f.y+(Math.random()-0.5)*10,
          r:1.5+Math.random()*2.5, vy:0.9+Math.random()*0.8,
          drift:(Math.random()-0.5)*2, alpha:0.9, life:1,
        });
      }
    };
    c.addEventListener('click', this._onTap);
    c.addEventListener('touchstart', this._onTap, {passive:false});
  }

  /** Nearest fish whose drawn body (scaled by growth) is within reach of the tap. */
  _pickFish(x, y){
    let best=null, bestD=Infinity;
    for(const f of this.gs.tankFish){
      const bs=f.birthScale||0.6, gsc=bs+(1-bs)*Math.min((f.age||0)/7200,1);
      const radius=Math.max(24, Math.max(f.def.size.w, f.def.size.h)*0.5*gsc*this._fishScale()+10);
      const d=Math.hypot(f.x-x, f.y-y);
      if(d<=radius && d<bestD){ best=f; bestD=d; }
    }
    return best;
  }

  /** Turn with the squash-flip animation (never snap). */
  _setFacing(f, dir){
    if(f.targetFacing!==dir){ f.targetFacing=dir; f.flipT=0; }
  }

  update(dt) {
    this.t += dt;
    const W=this.W, H=this.H;
    const proc=this._theme()==='proc';
    if (this.t - this.lastBubble > (proc ? 0.22+Math.random()*0.35 : 0.8+Math.random()*1.4)) { this.lastBubble=this.t; this._spawnBubble(); }
    this.bubbles = this.bubbles.filter(b=>b.y>(proc?4:-20));
    for (const b of this.bubbles) {
      b.y-=b.vy*dt*60; b.alpha=Math.min(1,b.alpha+dt*1.5);
      // wobble grows as the bubble rises
      b.x+=Math.sin(this.t*b.drift*2.2+(b.ph||0))*(proc?0.22*Math.min(1,(H-b.y)/(H*0.3)):0.35);
    }

    const now=Date.now(), today=new Date().toDateString();
    if (this.gs.dailyDate!==today) { this.gs.dailyDate=today; this.gs.dailyIncome=0; }
    // Stamina recovery while in tank (1 point per 3 seconds real time)
    if((this.gs.stamina??100)<100){
      this.gs.stamina=Math.min(100,(this.gs.stamina??0)+dt*(1/3));
    }
    // B8: only touch the DOM when the displayed (rounded) value changes.
    const stamShown=Math.round(this.gs.stamina??100);
    if(stamShown!==this._lastStaminaShown){ this._lastStaminaShown=stamShown; UIManager._updateStaminaBar(this.gs); }

    // Pellets pushed by Game.feedFish carry x computed from canvas.width (the DPR-scaled
    // backing store), so re-place new ones across the logical width.
    for(const p of this._foodParticles){
      if(p._tank) continue;
      p._tank=true; p.x=W*(0.2+Math.random()*0.6); p.y=Math.min(p.y||0, 0);
      p.age=0; p.restT=null; p.restJitter=(Math.random()-0.5)*8; p.alpha=p.alpha??1;
    }
    this._foodParticles=this._foodParticles.filter(p=>!p.eaten&&p.alpha>0);

    this._placeNewFish();
    const bnd=this._fishBounds();
    let payout=0;
    for (const f of this.gs.tankFish) {
      // 成长
      f.age += dt;
      // 被动收益 — summed; one toast per tick (B8)
      if (now >= f.nextIncome && this.gs.dailyIncome < PASSIVE_DAILY_CAP) {
        const rate=INCOME_RATES[f.def.rarity];
        const _inv=this.gs.inventory;
        const decoMult=1+(_inv.deco_plant||0)*0.08+(_inv.deco_stone||0)*0.12+(_inv.deco_coral||0)*0.18;
        const earn=Math.min(Math.ceil(rate.amount*decoMult), PASSIVE_DAILY_CAP-this.gs.dailyIncome);
        this.gs.coins += earn; this.gs.dailyIncome += earn; payout += earn;
        f.nextIncome = now + rate.interval*1000;
        this._coinParticles.push({x:f.x, y:f.y-30, label:`+${earn}🪙`, life:1.8, maxLife:1.8, vy:-28});
      }
      const cruise=f.def.speed*0.4;
      // 逃跑计时
      if(f.fleeTimer>0){ f.fleeTimer-=dt; if(f.fleeTimer<=0){f.fleeTimer=0; f.vx=(Math.random()>0.5?1:-1)*cruise; this._setFacing(f, f.vx>0?1:-1);} }

      // B1: chase the nearest pellet — capped speed, steer depth (baseY) as well as x.
      let target=null, td=Infinity;
      if(!f.fleeTimer){
        for(const p of this._foodParticles){
          if(p.eaten) continue;
          const d=Math.hypot(p.x-f.x, p.y-f.y);
          if(d<TANK_FOOD_RADIUS && d<td){ target=p; td=d; }
        }
      }
      if(target){
        const dx=target.x-f.x, maxV=cruise*TANK_CHASE_MULT;
        const dir=Math.abs(dx)>6 ? (dx>0?1:-1) : (f.vx>=0?1:-1);
        f.vx+=dir*cruise*dt*4;
        f.vx=Math.max(-maxV, Math.min(maxV, f.vx));
        if(Math.abs(dx)>6) this._setFacing(f, dir);
        const ty=Math.max(bnd.minY*0.6, Math.min(this._floorTop()+this._sandH()*0.3, target.y));
        f.baseY+=(ty-f.baseY)*Math.min(1, dt*2.5);
        f._chasing=true;
      } else if(!f.fleeTimer){
        // ease back to cruise speed, keeping direction
        const sp=Math.abs(f.vx), dir=f.vx!==0?Math.sign(f.vx):(f.targetFacing||1);
        const ns=sp+(cruise-sp)*Math.min(1, dt*1.5);
        f.vx=dir*(Math.abs(ns-cruise)<0.002?cruise:ns);
        if(f._chasing){ // drift back into the normal swim band
          if(f.baseY>bnd.maxY) f.baseY+=(bnd.maxY-f.baseY)*Math.min(1,dt*0.8);
          else if(f.baseY<bnd.minY) f.baseY+=(bnd.minY-f.baseY)*Math.min(1,dt*0.8);
          if(f.baseY>=bnd.minY-1&&f.baseY<=bnd.maxY+1) f._chasing=false;
        }
      }

      // 游动 — 平缓速度，小幅垂直飘动
      f.phase+=dt*0.5; f.y=f.baseY+Math.sin(f.phase*0.85+f.id*0.7)*12; f.x+=f.vx*dt*24;
      // Legendary fish sparkle trail
      if(f.def.rarity==='legendary'&&Math.random()<dt*8){
        const trailColors=['#ffd43b','#ffe8a0','#ffec70','#fff0b0'];
        const tc=trailColors[Math.floor(Math.random()*trailColors.length)];
        this._levelParticles.push({x:f.x+(Math.random()-0.5)*f.def.size.w*0.4, y:f.y+(Math.random()-0.5)*f.def.size.h*0.3, label:'✦', vy:-(6+Math.random()*10), life:0.65, maxLife:0.65, isLabel:true, color:tc});
      }
      const m=bnd.m;
      if (f.x<m&&f.vx<0) { f.vx=Math.abs(f.vx); this._setFacing(f,1); }
      if (f.x>W-m&&f.vx>0) { f.vx=-Math.abs(f.vx); this._setFacing(f,-1); }
      // fish created elsewhere at 700px-era coordinates, or after a shrink
      if (f.x<bnd.minX-20||f.x>bnd.maxX+20) f.x=Math.max(m, Math.min(W-m, f.x));
      if (!f.fleeTimer&&!target&&!f._chasing&&Math.random()<dt*0.25) { f.baseY+=(Math.random()-0.5)*28; f.baseY=Math.max(bnd.minY,Math.min(bnd.maxY,f.baseY)); }
    }
    if(payout>0){
      AudioManager.sfxCoin();
      Game.notify(`🐟 鱼缸收益 +${payout}🪙`, 'info');
      UIManager.updateHUD();
    }
    // click bubble update
    this.clickBubbles=this.clickBubbles.filter(b=>b.life>0);
    for(const b of this.clickBubbles){ b.y-=b.vy*dt*60; b.x+=b.drift; b.life-=dt*1.2; b.alpha=b.life*0.9; }
    // food pellets: sink → rest on the sand → fade out
    for(const p of this._foodParticles){
      p.age=(p.age||0)+dt;
      const restY=this._pelletRestY(p);
      if(p.restT==null){
        p.y+=p.vy*dt*60; p.x+=Math.sin(p.sway+this.t*1.4)*0.4;
        if(p.y>this._floorTop()-20) p.vy=Math.max(0.35,p.vy-0.02);
        if(p.y>=restY){ p.y=restY; p.vy=0; p.restT=0; }
      } else {
        p.restT+=dt;
        if(p.restT>PELLET_REST_S) p.alpha=Math.max(0, 1-(p.restT-PELLET_REST_S)/PELLET_FADE_S);
      }
      if(p.age>40) p.alpha=Math.max(0,p.alpha-dt); // safety net
      p.x=Math.max(8,Math.min(W-8,p.x));
      if(p.eaten) continue;
      for(const f of this.gs.tankFish){
        if(Math.hypot(p.x-f.x, p.y-f.y)<TANK_EAT_RADIUS){
          // eat it
          p.eaten=true;
          f.tameness=Math.min(100,(f.tameness||0)+18);
          for(let i=0;i<4;i++) this.clickBubbles.push({
            x:p.x+(Math.random()-0.5)*14, y:p.y+(Math.random()-0.5)*8,
            r:1+Math.random()*2, vy:0.8+Math.random()*0.6,
            drift:(Math.random()-0.5)*1.5, alpha:0.8, life:1,
          });
          break;
        }
      }
    }
  }

  _spawnLevelUpBurst(x, y, level){
    const colors=['#ffe066','#80ffb0','#60d0ff','#ff80c0','#c0aaff'];
    for(let i=0;i<14;i++){
      const a=(i/14)*Math.PI*2;
      const spd=50+Math.random()*70;
      this._levelParticles.push({x,y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd-40,c:colors[i%colors.length],r:2+Math.random()*2.5,life:1.1,maxLife:1.1});
    }
    this._levelParticles.push({x,y,label:`Lv.${level}!`,vy:-52,life:1.6,maxLife:1.6,isLabel:true});
  }

  render(dt) {
    const ctx=this.ctx, W=this.W, H=this.H;
    this.update(dt);
    const proc=this._theme()==='proc';
    let env=null;
    if(proc){
      env=this._ensureEnv(); env.updateLight(dt);
      env.drawBack(ctx, this.t, dt);
    } else this._renderClassicBg(ctx, W, H);
    // Gene-based outer halo (only fish with glow gene, ~5% chance)
    for(const f of this.gs.tankFish){ _drawGlowHalo(ctx, f, this.t); }
    const fs=this._fishScale();
    for (const f of this.gs.tankFish) {
      if(fs===1){ drawFish(ctx,f,dt); continue; }
      ctx.save(); ctx.translate(f.x,f.y); ctx.scale(fs,fs); ctx.translate(-f.x,-f.y); drawFish(ctx,f,dt); ctx.restore();
    }
    if(proc){
      ctx.save();
      for (const b of this.bubbles) Env.drawBubble(ctx, b.x, b.y, b.r, b.alpha*0.8);
      for (const b of this.clickBubbles) Env.drawBubble(ctx, b.x, b.y, b.r*1.15, b.alpha*0.9);
      ctx.restore();
    } else this._renderClassicBubbles(ctx);
    // Draw food pellets
    for(const p of this._foodParticles){
      if(p.eaten) continue;
      ctx.save(); ctx.globalAlpha=p.alpha*0.92;
      ctx.beginPath(); ctx.ellipse(p.x,p.y,3.5,2.2,0,0,Math.PI*2);
      ctx.fillStyle='#c8860a'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x-0.8,p.y-0.7,1.1,0.7,0,0,Math.PI*2);
      ctx.fillStyle='rgba(255,220,120,0.7)'; ctx.fill();
      ctx.restore();
    }
    if(proc) env.drawFront(ctx, this.t);
    this._renderFx(ctx, W, H, dt, proc);
  }

  /** Old painted-PNG theme (Game.state.tankTheme==='coral_png'). */
  _renderClassicBg(ctx, W, H) {
    const bgSrc=ASSETS.backgrounds.tank_bg_1;
    if (imgReady(bgSrc)) { drawImageCover(ctx,_imgs[bgSrc],W,H); }
    else {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#062040'); g.addColorStop(0.3,'#1a6aa0'); g.addColorStop(0.72,'#1062a0'); g.addColorStop(1,'#082840');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // caustic ripples
      ctx.globalAlpha=0.028;
      for (let i=0;i<7;i++) for (let j=0;j<4;j++) {
        ctx.beginPath(); ctx.arc((i+0.5)*W/7+Math.sin(this.t*0.6+i+j)*18,(j+0.5)*H/4+Math.cos(this.t*0.4+i)*14,22+Math.sin(this.t+i*j)*8,0,Math.PI*2);
        ctx.strokeStyle='rgba(160,230,255,0.9)'; ctx.lineWidth=1; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // white sandy floor
      const sf=ctx.createLinearGradient(0,H-48,0,H);
      sf.addColorStop(0,'rgba(228,218,182,0.88)'); sf.addColorStop(0.5,'rgba(210,198,158,1)'); sf.addColorStop(1,'rgba(188,174,132,1)');
      ctx.fillStyle=sf; ctx.fillRect(0,H-48,W,48);
      ctx.save(); ctx.globalAlpha=0.18;
      for(let i=0;i<9;i++){const sx=W*(0.04+i*0.115),sy=H-32+Math.sin(i*1.9)*5; ctx.beginPath(); ctx.ellipse(sx,sy,19+i%3*7,2.2,0,0,Math.PI*2); ctx.strokeStyle='rgba(150,133,88,0.7)'; ctx.lineWidth=1; ctx.stroke();}
      ctx.restore();
    }
    for (const ray of this.rays) {
      const rx=ray.xf*W+Math.sin(this.t*0.28+ray.phase)*18;
      const rg=ctx.createLinearGradient(rx,0,rx+ray.w*0.4,H);
      rg.addColorStop(0,`rgba(205,238,255,${ray.alpha+Math.sin(this.t*0.5+ray.phase)*0.018})`);
      rg.addColorStop(1,'rgba(160,220,255,0)');
      ctx.fillStyle=rg; ctx.beginPath(); ctx.moveTo(rx-ray.w/2,0); ctx.lineTo(rx+ray.w/2,0);
      ctx.lineTo(rx+ray.w*1.6,H); ctx.lineTo(rx-ray.w*0.4,H); ctx.fill();
    }
    _drawTankDecorations(ctx, this.gs.inventory, W, H, this.t);
    // Animated water surface shimmer
    ctx.save(); ctx.globalAlpha=0.18;
    for(let i=0;i<3;i++){
      const wy=10+i*7+Math.sin(this.t*0.7+i*1.1)*3;
      ctx.beginPath(); ctx.moveTo(0,wy);
      for(let x=0;x<=W;x+=12) ctx.lineTo(x, wy+Math.sin(x*0.055+this.t*1.2+i)*3.5);
      ctx.strokeStyle=`rgba(200,240,255,${0.45-i*0.12})`; ctx.lineWidth=1.2+i*0.4; ctx.stroke();
    }
    ctx.restore();
  }

  _renderClassicBubbles(ctx) {
    for (const b of this.bubbles) {
      ctx.globalAlpha=b.alpha*0.65;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.strokeStyle='rgba(180,230,255,0.8)'; ctx.lineWidth=0.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x-b.r*0.3,b.y-b.r*0.3,b.r*0.22,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.fill();
      ctx.globalAlpha=1;
    }
    for(const b of this.clickBubbles){
      ctx.globalAlpha=b.alpha*0.75;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.strokeStyle='rgba(180,240,255,0.9)'; ctx.lineWidth=0.7; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x-b.r*0.3,b.y-b.r*0.35,b.r*0.2,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.6)'; ctx.fill();
      ctx.globalAlpha=1;
    }
  }

  /** Coins, level-up bursts, seasonal particles and the classic overlays. */
  _renderFx(ctx, W, H, dt, proc) {
    // Floating coin income particles
    this._coinParticles=this._coinParticles.filter(p=>p.life>0);
    for(const p of this._coinParticles){
      p.y+=p.vy*dt; p.vy*=0.92; p.life-=dt;
      const alpha=Math.min(1, p.life/p.maxLife * 2);
      ctx.save(); ctx.globalAlpha=alpha*0.88;
      ctx.font='bold 12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      drawGlow(ctx, p.x, p.y, 16, 'rgba(255,210,50,1)', 0.35);
      ctx.fillStyle='#ffd43b';
      ctx.fillText(p.label, p.x, p.y);
      ctx.restore();
    }
    // Level-up burst particles
    this._levelParticles=this._levelParticles.filter(p=>p.life>0);
    for(const p of this._levelParticles){
      p.y+=p.vy*dt; p.life-=dt;
      const t=p.life/p.maxLife;
      if(p.isLabel){
        ctx.save(); ctx.globalAlpha=Math.min(1,t*3)*0.95;
        const lc=p.color||'#ffe066';
        ctx.font='bold 13px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        drawGlow(ctx, p.x, p.y, 14, lc, 0.45);
        ctx.fillStyle=lc;
        ctx.fillText(p.label, p.x, p.y);
        ctx.restore();
      } else {
        p.x+=p.vx*dt; p.vx*=0.94; p.vy+=60*dt;
        ctx.save(); ctx.globalAlpha=t*0.9;
        const pr=p.r*(0.5+t*0.5);
        drawGlow(ctx, p.x, p.y, pr+6, p.c, 0.6);
        ctx.beginPath(); ctx.arc(p.x,p.y,pr,0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.fill();
        ctx.restore();
      }
    }
    if(!proc){
      if (imgReady(ASSETS.backgrounds.tank_overlay_1)) drawImageCover(ctx,_imgs[ASSETS.backgrounds.tank_overlay_1],W,H);
      const gr=ctx.createLinearGradient(0,0,W,0);
      gr.addColorStop(0,'rgba(255,255,255,0.05)'); gr.addColorStop(0.08,'rgba(255,255,255,0)');
      gr.addColorStop(0.92,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(255,255,255,0.05)');
      ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
    }
    // Seasonal ambient particles (winter snow / autumn leaves at glass surface)
    const season=getCurrentSeason();
    if(season==='winter'){
      ctx.save(); ctx.globalAlpha=0.22;
      for(let i=0;i<18;i++){
        const sx=((i*113+this.t*18*(1+i%3*0.3))%W);
        const sy=((i*71+this.t*22*(1+i%2*0.2))%(H*0.92));
        ctx.beginPath(); ctx.arc(sx,sy,0.9+Math.sin(this.t*1.2+i)*0.5,0,Math.PI*2);
        ctx.fillStyle='rgba(220,240,255,0.9)'; ctx.fill();
      }
      ctx.restore();
    } else if(season==='autumn'){
      ctx.save(); ctx.globalAlpha=0.18;
      const leafCols=['rgba(210,80,30,0.85)','rgba(230,140,20,0.85)','rgba(190,60,20,0.85)','rgba(220,120,30,0.85)'];
      for(let i=0;i<8;i++){
        const lx=((i*137+this.t*14*(0.8+i%3*0.2))%W);
        const ly=((i*83+this.t*16*(0.9+i%2*0.3))%(H*0.88));
        const rot=this.t*1.4+i*0.9;
        ctx.save(); ctx.translate(lx,ly); ctx.rotate(rot);
        ctx.beginPath(); ctx.ellipse(0,0,5,3,0,0,Math.PI*2);
        ctx.fillStyle=leafCols[i%leafCols.length]; ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // Time-of-day ambient lighting (the procedural tank lights itself in TankEnv)
    if(!proc) _drawTimeOverlay(ctx, W, H, this.t);
    _checkTimeTransition();
  }
}
