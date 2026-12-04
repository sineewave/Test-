'use strict';
// AquaWorld — V3-G 冰钓：冬季的极地冰川，钓鱼切换成冰洞模式
/* ==========================================================================
   ICE FISHING (V3-G)
   Winter + the 极地冰川 zone → the fishing scene keeps its whole cast / bite / fight loop
   (js/scenes/fishing.js is not forked) but:
     - geometry (_geo wrap): no dock — 小雪 sits on a snowy ice sheet beside a drilled hole; a short
       ice rod points down at the hole; castMin = castMax = the hole, so the power meter sets DEPTH;
     - the first press of the day drills the hole (auger animation + ice chips), then casting works;
     - the line drops straight through the hole, the bobber stays in it, a tip-up flag springs up on a bite;
     - hat + scarf on the cat, falling snow, a soft light cone under the hole, quieter ambience;
     - rules: cold-water species bonus (GameEvents.biteBonus → IceFish.coldBonus), a slightly wider
       hook window (fish nibble gently under the ice).
   Hooks are runtime wraps of FishingScene.prototype methods (like js/day.js does) plus three
   one-line `// V3-G` edits in fishing.js (_rodTip angle, _press drill, pick/bite bonus) and fishing_env.js (waveY).
   ========================================================================== */
const ICE_COLD_BONUS = { 25: 2.4, 35: 2.4, 29: 1.8, 26: 1.5, 53: 1.3 }; // 鳕鱼 虹鳟 鲑鱼 比目鱼 蓝鳍金枪鱼
const ICE_DRILL_SECS = 1.5;

const IceFish = {
  force: false, // debug: ice mode at the polar zone in any season

  isIce(zoneId) {
    if (zoneId !== 'polar') return false;
    if (this.force) return true;
    try { return getCurrentSeason() === 'winter'; } catch (e) { return false; }
  },
  on(scene) { return !!scene && this.isIce(scene.gs && scene.gs.currentZone); },
  coldBonus(typeId) { return ICE_COLD_BONUS[typeId] || 1; },

  /** Ice-mode geometry on top of the normal one. */
  geo(scene, G) {
    const W = G.W, waterY = G.waterY, cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const deckY = waterY - 5, rodA = -0.42, rodLen = cl(W * 0.12, 72, 128);
    const holeX = Math.round(cl(W * 0.36, 150, W * 0.5));
    const butt = { x: holeX - Math.cos(rodA) * rodLen, y: deckY - 12 };
    const catX = butt.x - Math.max(16, G.dockW * 0.16);
    const dockW = G.dockW + (catX - G.catSpot.x);
    return { ...G, ice: true, boat: false, deckY, butt, rodLen, rodA, dockW, holeX, castMin: holeX - 0.5, castMax: holeX + 0.5, catSpot: { x: catX, y: deckY } };
  },

  /** Per-day hole state on the scene. */
  hole(scene) {
    const day = (typeof Clock !== 'undefined' && Clock.state().day) || 1;
    let h = scene._evgIce;
    if (!h || h.day !== day) h = scene._evgIce = { day, drilled: false, drillT: -1, open: 0, flag: 0 };
    return h;
  },
  /** First press of the day drills the hole. Returns true when the press was used up here. */
  onPress(scene) {
    if (!this.on(scene)) return false;
    const h = this.hole(scene);
    if (h.drilled) return false;
    if (h.drillT < 0) { h.drillT = 0; AudioManager.sfxReelClick?.(0.6); }
    return true;
  },
  postUpdate(scene, dt) {
    if (!this.on(scene)) return;
    const h = this.hole(scene), G = scene._geo();
    if (!h.drilled && h.drillT >= 0) {
      h.drillT += dt;
      const u = h.drillT / ICE_DRILL_SECS;
      h.open = Math.max(0, Math.min(1, (u - 0.45) / 0.55));
      h._chip = (h._chip || 0) - dt;
      if (h._chip <= 0) { h._chip = 0.09; scene._splash(G.holeX + (Math.random() - 0.5) * 10, G.deckY - 2, 3, 0.55); }
      if (Math.floor(h.drillT * 6) !== Math.floor((h.drillT - dt) * 6)) AudioManager.sfxReelClick?.(0.35);
      if (u >= 1) {
        h.drilled = true; h.open = 1;
        scene._splash(G.holeX, G.waterY, 8, 0.8); scene._ripple(G.holeX, G.waterY, 14);
        AudioManager.sfxPlop?.();
        scene._floater('冰洞凿好了！', G.holeX, G.deckY - 46, '#cdeeff', 17, 1.3, 'pop');
      }
    } else if (h.drilled) h.open = 1;
    // the line goes straight down the hole: keep the bobber in it
    const b = scene.bobber;
    if (b) {
      if (scene.state === 'cast' && b.arc > 10) b.arc = 10;
      if (b.landed && scene.state !== 'reel' && scene.state !== 'lost') b.x = Math.max(G.holeX - 5, Math.min(G.holeX + 5, b.x));
    }
    // tip-up flag springs up on a bite and stays up through the fight
    const up = scene.state === 'bite' || scene.state === 'fight' ? 1 : 0;
    h.flag += (up - h.flag) * Math.min(1, dt * (up ? 14 : 4));
  },

  /* ---------- drawing ---------- */
  _sheet(scene, G) {
    const env = scene.env, dpr = env.dpr || 1, lk = Math.max(0.42, env.light);
    const key = `${G.W}|${G.H}|${dpr}|${G.holeX}|${lk.toFixed(2)}`;
    if (this._cache && this._cache.key === key) return this._cache;
    const W = G.W, top = G.deckY - 12, bot = G.waterY + 20, h = bot - top;
    const c = document.createElement('canvas'); c.width = Math.ceil(W * dpr); c.height = Math.ceil(h * dpr);
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
    const col = (hex, a = 1) => _envCss(_envMul(hex, 0.45 + 0.55 * lk), a);
    const rnd = _envRng(9157);
    // slab body: translucent ice, darker toward the water
    const g = x.createLinearGradient(0, G.deckY, 0, G.waterY + 16);
    g.addColorStop(0, col('#e6f5fc')); g.addColorStop(0.45, col('#bfe0ee')); g.addColorStop(0.75, col('#8ec2da', 0.92)); g.addColorStop(1, col('#6aa6c4', 0.7));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, G.deckY);
    x.lineTo(W, G.deckY); x.lineTo(W, G.waterY + 12);
    for (let px = W; px >= 0; px -= 14) x.lineTo(px, G.waterY + 12 + Math.sin(px * 0.13) * 2.5 + (rnd() < 0.18 ? 6 : 0));
    x.closePath(); x.fill();
    // cracks + air bubbles frozen in the ice
    x.strokeStyle = col('#ffffff', 0.55); x.lineWidth = 1;
    for (let i = 0; i < W / 120; i++) { let px = rnd() * W, py = G.deckY + 3; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 3; k++) { px += (rnd() - 0.5) * 20; py += 3 + rnd() * 4; x.lineTo(px, py); } x.stroke(); }
    x.fillStyle = col('#ffffff', 0.45);
    for (let i = 0; i < W / 30; i++) { x.beginPath(); x.arc(rnd() * W, G.deckY + 6 + rnd() * 14, 0.8 + rnd() * 1.4, 0, Math.PI * 2); x.fill(); }
    // snow cover: soft bumps along the top
    x.fillStyle = col('#fbfdff');
    x.beginPath(); x.moveTo(0, G.deckY + 2);
    for (let px = 0; px <= W + 20; px += 20) x.quadraticCurveTo(px + 10, G.deckY - 4 - rnd() * 4, px + 20, G.deckY + 1);
    x.lineTo(W + 20, G.deckY + 3); x.lineTo(0, G.deckY + 3); x.closePath(); x.fill();
    x.fillStyle = col('#dcecf6', 0.9); x.fillRect(0, G.deckY + 2, W, 1.5);
    // snow drifts
    for (let i = 0; i < 4; i++) { const dx = rnd() * W; if (Math.abs(dx - G.holeX) < 60) continue; x.fillStyle = col('#ffffff'); x.beginPath(); x.ellipse(dx, G.deckY, 18 + rnd() * 26, 6 + rnd() * 4, 0, Math.PI, 0); x.fill(); }
    // a wooden fish bucket right of the hole
    const bx = G.holeX + 58;
    if (bx < W - 20) {
      x.fillStyle = col('#a8743f'); x.beginPath(); x.moveTo(bx - 10, G.deckY - 17); x.lineTo(bx + 10, G.deckY - 17); x.lineTo(bx + 8, G.deckY); x.lineTo(bx - 8, G.deckY); x.closePath(); x.fill();
      x.strokeStyle = col('#5b3b22'); x.lineWidth = 1.5; x.beginPath(); x.moveTo(bx - 9.4, G.deckY - 12); x.lineTo(bx + 9.4, G.deckY - 12); x.moveTo(bx - 8.6, G.deckY - 5); x.lineTo(bx + 8.6, G.deckY - 5); x.stroke();
      x.beginPath(); x.arc(bx, G.deckY - 17, 9, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
      x.fillStyle = col('#ffffff'); x.beginPath(); x.ellipse(bx, G.deckY - 17, 10, 2.4, 0, 0, Math.PI * 2); x.fill();
    }
    this._cache = { key, c, top, h };
    return this._cache;
  },

  drawIce(ctx, scene, G) {
    const S = this._sheet(scene, G), h = this.hole(scene), d = scene.env.dpr || 1, lk = Math.max(0.42, scene.env.light);
    const col = (hex, a = 1) => _envCss(_envMul(hex, 0.45 + 0.55 * lk), a);
    ctx.drawImage(S.c, 0, S.top, S.c.width / d, S.c.height / d);
    const hw = 30 * h.open, hx = G.holeX;
    if (hw > 0.5) {
      // the slot through the ice: back wall above the water, water in the hole
      const x0 = hx - hw / 2;
      const wall = ctx.createLinearGradient(0, G.deckY, 0, G.waterY);
      wall.addColorStop(0, col('#7fb4cc')); wall.addColorStop(1, col('#4f86a6'));
      ctx.fillStyle = wall; ctx.fillRect(x0, G.deckY - 1, hw, G.waterY - G.deckY + 1);
      ctx.fillStyle = _envCss(scene.env.wTop, 0.85); ctx.fillRect(x0, G.waterY, hw, 14);
      ctx.strokeStyle = 'rgba(235,250,255,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, scene.env.waveY(hx, scene.t)); ctx.lineTo(x0 + hw, scene.env.waveY(hx, scene.t)); ctx.stroke();
      // rim of snow + darker hole edges
      ctx.fillStyle = col('#ffffff'); ctx.beginPath(); ctx.ellipse(x0 - 4, G.deckY - 1, 7, 3.4, 0, Math.PI, 0); ctx.ellipse(x0 + hw + 4, G.deckY - 1, 7, 3.4, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = col('#3f6f8c', 0.6); ctx.fillRect(x0 - 1, G.deckY, 1.6, G.waterY + 12 - G.deckY); ctx.fillRect(x0 + hw - 0.6, G.deckY, 1.6, G.waterY + 12 - G.deckY);
    } else if (!h.drilled) {
      // where to drill: a dotted ring in the snow
      ctx.save(); ctx.strokeStyle = 'rgba(90,140,170,0.75)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(hx, G.deckY, 16, 4, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    // the auger: spinning while drilling, then stuck in the snow beside the hole
    if (!h.drilled && h.drillT >= 0) this._auger(ctx, hx, G.deckY - 2 + 10 * Math.min(1, h.drillT / ICE_DRILL_SECS), h.drillT * 16, lk);
    else if (h.drilled) this._auger(ctx, hx + 92, G.deckY + 4, 0, lk, 0.24);
    // tip-up flag (pops up on a bite)
    if (h.drilled) {
      const fx = hx + 24, fy = G.deckY - 1, a = -Math.PI / 2 * (0.1 + 0.9 * h.flag);
      ctx.save(); ctx.translate(fx, fy);
      ctx.strokeStyle = col('#6b4f3a'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.rotate(a); ctx.strokeStyle = col('#3a2a20'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(24, 0); ctx.stroke();
      ctx.fillStyle = h.flag > 0.5 ? '#ff6b4a' : col('#ff8a6b'); ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(16, -9); ctx.lineTo(13, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  },
  _auger(ctx, x, y, spin, lk, tilt = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    const metal = _envCss(_envMul('#b8c4cc', 0.5 + 0.5 * lk)), dark = _envCss(_envMul('#5a6670', 0.5 + 0.5 * lk));
    ctx.strokeStyle = metal; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -44); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { const p = ((spin * 0.25 + i / 4) % 1); ctx.beginPath(); ctx.moveTo(-5, -4 - i * 7 - p * 7); ctx.lineTo(5, -1 - i * 7 - p * 7); ctx.stroke(); }
    // crank handle
    const ca = Math.cos(spin) * 12;
    ctx.strokeStyle = _envCss(_envMul('#c0563f', 0.5 + 0.5 * lk)); ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-ca, -44); ctx.lineTo(ca, -44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ca, -44); ctx.lineTo(ca, -50); ctx.stroke();
    ctx.restore();
  },

  /** Knit hat + scarf on the cat (drawn over Cat.draw, same local space). */
  drawWarmClothes(ctx, scene, G) {
    const st = scene.state; if (st === 'reveal') return;
    const t = scene.t, cs = G.catSpot, sc = Math.max(0.62, Math.min(1.15, G.dockW / 150));
    const y = G.deckY - 6, lk = Math.max(0.45, scene.env.light);
    const tired = (scene.gs.stamina ?? 100) < (scene.gs.maxStamina || 100) * 0.3;
    const hop = st === 'land' || (scene._catHappyUntil > t && st !== 'fight' && !(scene._catSadUntil > t));
    let lean = 0, lift = 0;
    if (hop) { const u = (t % 0.62) / 0.62; lift = (u < 0.72 ? Math.sin(u / 0.72 * Math.PI) : 0) * 15; }
    else if (!(st === 'idle' && tired)) { const T = st === 'fight' && scene.fight ? Math.min(1, scene.fight.T) : st === 'bite' ? 0.2 : st === 'charge' ? 0.15 : 0; lean = -T * 0.14 - ((st === 'fight' || st === 'bite') ? 0.03 : 0); }
    const red = _envCss(_envMul('#e0483c', 0.45 + 0.55 * lk)), redD = _envCss(_envMul('#a8302a', 0.45 + 0.55 * lk)), cream = _envCss(_envMul('#fff4e0', 0.45 + 0.55 * lk));
    ctx.save(); ctx.translate(cs.x, y - lift * sc); ctx.scale(sc, sc); ctx.rotate(lean);
    // scarf: a wrap round the neck + a tail fluttering in the wind
    ctx.fillStyle = red; ctx.strokeStyle = redD; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(3, -26.5, 14.5, 4.6, 0.04, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const fl = Math.sin(t * 3.1) * 2;
    ctx.beginPath(); ctx.moveTo(-6, -27); ctx.quadraticCurveTo(-14, -20 + fl, -15 + fl, -11); ctx.lineTo(-9 + fl, -10); ctx.quadraticCurveTo(-8, -18, -1, -24); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = cream; ctx.lineWidth = 1.6;
    ctx.beginPath(); for (const sx of [-6, 0, 6, 12]) { ctx.moveTo(sx, -30); ctx.lineTo(sx + 1, -23); } ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12 + fl * 0.6, -16); ctx.lineTo(-7 + fl * 0.4, -16.5); ctx.stroke();
    // beanie: dome over the head, ears poke out, cream brim, pompom
    const hy = -39 - Math.sin(t * 2.1) * 0.3, hx = 2;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(lean * 0.6);
    ctx.fillStyle = red; ctx.strokeStyle = redD; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-15.5, -8); ctx.bezierCurveTo(-15, -22, 17, -22, 17.5, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = redD; ctx.lineWidth = 0.9; ctx.beginPath(); for (const rx of [-8, -1, 6, 12]) { ctx.moveTo(rx, -9); ctx.quadraticCurveTo(rx + 1, -15, rx + 0.5, -19); } ctx.stroke();
    ctx.fillStyle = cream; ctx.strokeStyle = 'rgba(150,120,100,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-17, -10.5, 36, 6, 3); else ctx.rect(-17, -10.5, 36, 6); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(1, -21.5, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
    // frosty breath every few seconds
    const bp = (t % 3.2) / 3.2;
    if (bp < 0.35 && st !== 'land') {
      const k = bp / 0.35;
      ctx.save(); ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = '#f4fbff';
      ctx.beginPath(); ctx.arc(cs.x + (24 + k * 14) * sc, y - (36 + k * 6) * sc - lift * sc, (2.5 + k * 5) * sc, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  },

  /** A soft cone of light under the hole (drawn behind the line). */
  drawCone(ctx, scene, G) {
    const h = this.hole(scene); if (h.open < 0.1) return;
    const len = (G.floorY - G.waterY) * 0.75;
    if (!this._coneG || this._coneLen !== len || this._coneY !== G.waterY) {
      this._coneLen = len; this._coneY = G.waterY;
      this._coneG = ctx.createLinearGradient(0, G.waterY, 0, G.waterY + len);
      this._coneG.addColorStop(0, 'rgba(220,245,255,0.20)'); this._coneG.addColorStop(1, 'rgba(220,245,255,0)');
    }
    const x = G.holeX, w = 14 * h.open;
    ctx.save(); ctx.globalAlpha = (0.7 + 0.3 * Math.sin(scene.t * 0.6)) * Math.max(0.3, scene.env.light); ctx.fillStyle = this._coneG;
    ctx.beginPath(); ctx.moveTo(x - w, G.waterY + 10); ctx.lineTo(x + w, G.waterY + 10); ctx.lineTo(x + w * 4.5, G.waterY + len); ctx.lineTo(x - w * 4.5, G.waterY + len); ctx.closePath(); ctx.fill();
    ctx.restore();
  },

  /** Falling snow (one batched path). */
  drawSnow(ctx, scene, G, dt) {
    const W = G.W, n = typeof Quality !== 'undefined' ? Quality.n(46, 12) : 30;
    let s = scene._evgSnow;
    if (!s || s.W !== W || s.n !== n) {
      s = scene._evgSnow = { W, n, f: [] };
      for (let i = 0; i < n; i++) s.f.push({ x: Math.random() * W, y: Math.random() * G.waterY, r: 0.8 + Math.random() * 1.8, v: 14 + Math.random() * 22, ph: Math.random() * 6.3 });
    }
    ctx.save(); ctx.fillStyle = 'rgba(250,253,255,0.85)'; ctx.beginPath();
    for (const p of s.f) {
      p.y += p.v * dt; p.x += Math.sin(scene.t * 0.8 + p.ph) * 10 * dt - 4 * dt;
      if (p.y > G.deckY + 2) { p.y = -6; p.x = Math.random() * (W + 40); }
      if (p.x < -6) p.x = W + 4;
      ctx.moveTo(p.x + p.r, p.y); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    }
    ctx.fill(); ctx.restore();
  },
};

/* ---------- wiring (runtime wraps; ice mode only, normal fishing untouched) ---------- */
(() => {
  if (typeof FishingScene === 'undefined') return;
  const P = FishingScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; if (typeof o === 'function') P[name] = function (...a) { return fn.call(this, o, ...a); }; };
  wrap('_geo', function (o) { const G = o.call(this); return IceFish.on(this) ? IceFish.geo(this, G) : G; });
  wrap('_drawDock', function (o, ctx, G) { if (IceFish.on(this)) return IceFish.drawIce(ctx, this, G); return o.call(this, ctx, G); });
  wrap('_drawCat', function (o, ctx, G) { const r = o.call(this, ctx, G); if (IceFish.on(this)) IceFish.drawWarmClothes(ctx, this, G); return r; });
  wrap('_drawUnderLine', function (o, ctx, G) { if (IceFish.on(this)) IceFish.drawCone(ctx, this, G); return o.call(this, ctx, G); });
  wrap('_drawFloaters', function (o, ctx) {
    if (IceFish.on(this)) {
      const G = this._geo(); IceFish.drawSnow(ctx, this, G, this._evgDt || 0.016);
      if (IceFish.hole(this).drilled || this.state !== 'idle') GameEvents.tip('ice', '冰钓小贴士', ['冰洞里的鱼咬口很轻，提竿的时间更宽裕一点。', '蓄力越久，鱼线沉得越深，深处的大鱼更多。', '鳕鱼、虹鳟、鲑鱼这些冷水鱼在冰下最活跃。']);
    }
    return o.call(this, ctx);
  });
  wrap('update', function (o, dt) { this._evgDt = dt; const r = o.call(this, dt); IceFish.postUpdate(this, dt); return r; });
  wrap('_bite', function (o) { const r = o.call(this); if (IceFish.on(this) && this._window) this._window *= 1.15; return r; });
  wrap('_hintText', function (o) {
    if (IceFish.on(this) && this.state === 'idle') {
      const h = IceFish.hole(this);
      if (!h.drilled) return h.drillT >= 0 ? '咔嚓咔嚓…正在凿冰洞' : '按一下，先凿一个冰洞';
    }
    if (IceFish.on(this) && this.state === 'charge') return '松开下竿！蓄力越久，沉得越深';
    return o.call(this);
  });
  // the env knows about ice: flatter water in the hole, no drifting floes on top of the sheet
  if (typeof FishingEnv !== 'undefined') {
    const oe = FishingEnv.prototype.ensure;
    FishingEnv.prototype.ensure = function (zoneId) { const r = oe.apply(this, arguments); this.ice = IceFish.isIce(zoneId); if (this.ice && this.floes.length) this.floes = []; return r; };
  }
  // quieter ambience on the ice: wind and lapping water turned down
  if (typeof AudioManager !== 'undefined' && AudioManager._AMB_DEF && AudioManager._AMB_DEF.fishing) {
    const oa = AudioManager._AMB_DEF.fishing;
    AudioManager._AMB_DEF.fishing = function (e) {
      const lv = oa.call(this, e);
      if (e && IceFish.isIce(e.zone)) { lv.lap = 0.25; lv.wind = 0.35; lv.gulls = 0; lv.crickets = 0; }
      return lv;
    };
  }
})();
