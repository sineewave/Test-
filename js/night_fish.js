'use strict';
// AquaWorld — V3-G 夜钓：提灯、发光浮漂、萤火虫、星光和月影
/* ==========================================================================
   NIGHT FISHING (V3-G)
   When the fishing scene is dark (env.tod === 'night'):
     - 小雪's lantern on the dock (or on the ice): a warm pool of light on the planks + its wobbling
       reflection on the water; the cat is lit by it (less night tint);
     - the bobber glows (a soft halo + a green light stick on its antenna);
     - fireflies over the shore (river / mangrove / coastal / tropical, dry nights), twinkling stars,
       the moon's reflection shimmering on the water;
     - the night-only fish bonus lives in GameEvents.biteBonus (鳗鲡, 鲶鱼, 带鱼, 灯笼鱼 …);
     - a first-time tip (GameEvents.tip).
   All drawing is cached sprites + a few batched paths (cheap at 画质 中 on phones).
   ========================================================================== */
const NightFish = {
  on(scene) { return !!(scene && scene.env && scene.env.tod === 'night'); },
  _sprite(key, col, a0) {
    const c = this['_s_' + key]; if (c) return c;
    const n = document.createElement('canvas'); n.width = n.height = 64;
    const x = n.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, _envCss(col, a0)); g.addColorStop(0.35, _envCss(col, a0 * 0.45)); g.addColorStop(1, _envCss(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (this['_s_' + key] = n);
  },
  _lamp(G) {
    const sc = Math.max(0.62, Math.min(1.15, G.dockW / 150));
    return { x: Math.max(12 * sc, G.catSpot.x - 40 * sc), y: G.deckY - (G.boat ? 10 : 6), s: sc };
  },

  /** Lantern + light pool (after the dock / ice sheet). */
  drawLantern(ctx, scene, G) {
    const L = this._lamp(G), t = scene.t, s = L.s;
    const flick = 0.9 + 0.06 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 17.1);
    const warm = this._sprite('warm', '#ffc878', 0.75);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const R = 150 * s * flick;
    ctx.globalAlpha = 0.7; ctx.drawImage(warm, L.x - R, L.y - 16 * s - R * 0.75, R * 2, R * 1.5);
    ctx.globalAlpha = 0.6; const r2 = 38 * s; ctx.drawImage(warm, L.x - r2, L.y - 16 * s - r2, r2 * 2, r2 * 2);
    ctx.restore();
    // the lantern itself: base, glass with flame, cap and handle
    ctx.save(); ctx.translate(L.x, L.y); ctx.scale(s, s);
    ctx.fillStyle = '#3a2a20'; ctx.fillRect(-7, -4, 14, 4);
    const gl = ctx.createLinearGradient(0, -17, 0, -4); gl.addColorStop(0, '#ffe7a8'); gl.addColorStop(1, '#ffb45a');
    ctx.fillStyle = gl; ctx.fillRect(-5.5, -17, 11, 13);
    ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.ellipse(0, -10, 2.2, 3.8 * flick, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 1.4; ctx.strokeRect(-5.5, -17, 11, 13);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(0, -4); ctx.stroke();
    ctx.fillStyle = '#3a2a20'; ctx.beginPath(); ctx.moveTo(-7.5, -17); ctx.lineTo(0, -22); ctx.lineTo(7.5, -17); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -24, 4, Math.PI, 0); ctx.stroke();
    ctx.restore();
  },

  /** Reflections on the water (moon column, lantern streak) — drawn with the ripples. */
  drawWater(ctx, scene, G) {
    const env = scene.env, t = scene.t, W = G.W;
    ctx.save(); ctx.lineCap = 'round';
    const clear = env.weather === 'night' || env.weather === 'sunny' || env.weather === 'cloudy';
    if (clear && !env.ice) {
      const mx = W * 0.8;
      ctx.strokeStyle = 'rgba(232,240,255,0.5)'; ctx.lineWidth = 1.6; ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const y = env.waveY(mx, t) + 3 + i * 6, w = (22 - i * 2.4) * (0.75 + 0.25 * Math.sin(t * 1.9 + i * 1.7)), ox = Math.sin(t * 1.3 + i * 0.9) * 4;
        ctx.moveTo(mx + ox - w / 2, y); ctx.lineTo(mx + ox + w / 2, y);
      }
      ctx.stroke();
    }
    if (!env.ice) {
      const L = this._lamp(G);
      ctx.strokeStyle = 'rgba(255,200,120,0.42)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const y = env.waveY(L.x, t) + 4 + i * 6, w = (16 - i * 2) * (0.7 + 0.3 * Math.sin(t * 2.3 + i)), ox = Math.sin(t * 1.7 + i * 1.3) * 3;
        ctx.moveTo(L.x + ox - w / 2, y); ctx.lineTo(L.x + ox + w / 2, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },

  /** Halo behind the bobber, then (after it) a glowing light stick on the antenna. */
  drawBobberGlow(ctx, scene, b, s) {
    const g = this._sprite('bob', '#c8ff8a', 0.9), r = 22 * s * (0.9 + 0.1 * Math.sin(scene.t * 3));
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75;
    ctx.drawImage(g, b.x - r, b.y - 10 * s - r, r * 2, r * 2); ctx.restore();
  },
  drawBobberStick(ctx, scene, b, s) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(scene.state === 'fight' ? -0.5 : 0); ctx.scale(s, s);
    ctx.strokeStyle = '#d8ff9a'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -17); ctx.stroke();
    ctx.restore();
  },

  /** Fireflies and twinkling stars (front, before the floaters). */
  drawAir(ctx, scene, G) {
    const env = scene.env, t = scene.t, W = G.W;
    const key = `${W}|${G.H}|${env.zone}|${env.weather}`;
    let st = scene._evgNight;
    if (!st || st.key !== key) {
      const dry = env.weather === 'night' || env.weather === 'sunny' || env.weather === 'cloudy';
      const shore = ['river', 'mangrove', 'coastal', 'tropical'].includes(env.zone) && !env.ice;
      const nf = dry && shore ? (typeof Quality !== 'undefined' ? Quality.n(12, 5) : 10) : 0;
      const ns = dry ? 9 : 0;
      st = scene._evgNight = { key, flies: [], stars: [] };
      for (let i = 0; i < nf; i++) st.flies.push({ x: W * (0.35 + Math.random() * 0.62), y: G.waterY * (0.45 + Math.random() * 0.45), ax: 18 + Math.random() * 30, ay: 8 + Math.random() * 14, sp: 0.3 + Math.random() * 0.5, ph: Math.random() * 6.3, bl: 0.8 + Math.random() * 1.4 });
      for (let i = 0; i < ns; i++) st.stars.push({ x: W * (0.05 + Math.random() * 0.9), y: G.waterY * (0.06 + Math.random() * 0.45), ph: Math.random() * 6.3, sp: 1.2 + Math.random() * 1.8, r: 2 + Math.random() * 2 });
    }
    if (!st.flies.length && !st.stars.length) return;
    ctx.save();
    if (st.stars.length) {
      ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = 1;
      for (const s of st.stars) {
        const a = Math.max(0, Math.sin(t * s.sp + s.ph)); if (a < 0.15) continue;
        ctx.globalAlpha = a * 0.9; const r = s.r * a;
        ctx.beginPath(); ctx.moveTo(s.x - r, s.y); ctx.lineTo(s.x + r, s.y); ctx.moveTo(s.x, s.y - r); ctx.lineTo(s.x, s.y + r); ctx.stroke();
      }
    }
    if (st.flies.length) {
      const g = this._sprite('fly', '#e8ff8a', 1);
      ctx.globalCompositeOperation = 'lighter';
      for (const f of st.flies) {
        const a = Math.pow(Math.max(0, Math.sin(t * f.bl + f.ph)), 2); if (a < 0.05) continue;
        const x = f.x + Math.sin(t * f.sp + f.ph) * f.ax, y = f.y + Math.sin(t * f.sp * 1.7 + f.ph * 2) * f.ay;
        ctx.globalAlpha = a; ctx.drawImage(g, x - 9, y - 9, 18, 18);
      }
    }
    ctx.restore();
  },
};

/* ---------- wiring ---------- */
(() => {
  if (typeof FishingScene === 'undefined') return;
  const P = FishingScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; if (typeof o === 'function') P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  wrap('_drawDock', function (o, ctx, G) { const r = o.call(this, ctx, G); if (NightFish.on(this)) NightFish.drawLantern(ctx, this, G); return r; });
  wrap('_drawRipples', function (o, ctx) { if (NightFish.on(this)) NightFish.drawWater(ctx, this, this._geo()); return o.call(this, ctx); });
  wrap('_drawCat', function (o, ctx, G) {
    if (!NightFish.on(this)) return o.call(this, ctx, G);
    const l = this.env.light; this.env.light = Math.max(l, 0.72); // lit by the lantern
    try { return o.call(this, ctx, G); } finally { this.env.light = l; }
  });
  wrap('_drawBobber', function (o, ctx, b, s = 1) {
    const night = NightFish.on(this);
    if (night) NightFish.drawBobberGlow(ctx, this, b, s);
    const r = o.call(this, ctx, b, s);
    if (night) NightFish.drawBobberStick(ctx, this, b, s);
    return r;
  });
  wrap('_drawFloaters', function (o, ctx) {
    if (NightFish.on(this)) {
      NightFish.drawAir(ctx, this, this._geo());
      if (getCurrentTimeOfDay() === 'night' && typeof GameEvents !== 'undefined' && !(GameEvents.ensure() || {}).tips?.night)
        GameEvents.tip('night', '夜钓小贴士', ['提灯照亮了码头，浮漂也会发光，夜里也看得清咬口。', '鲶鱼、鳗鲡、带鱼、灯笼鱼这些夜行鱼，晚上更爱咬钩！', '深夜体力消耗更大，记得 02:00 前回家睡觉。']);
    }
    return o.call(this, ctx);
  });
  // fishing HUD: today's event chip (festival progress / fish run / night / ice / rain)
  wrap('_drawHUD', function (o, ctx, G) { const r = o.call(this, ctx, G); try { if (typeof GameEvents !== 'undefined') GameEvents.drawFishingChip(ctx, this, G); } catch (e) { /* */ } return r; });
})();
