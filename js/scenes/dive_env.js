'use strict';
// AquaWorld — 潜水场景的世界：地形、植物、岩石、宝箱位置、洋流（阶段 8）
/* ============================================
   DIVE WORLD
   A side-view dive site, generated deterministically per zone from FISH_ZONE_ENV[zone].seed so chests,
   tin boxes (grandpa's diary) and eel lairs are always in the same place.
   World units are px at zoom 1: x 0..W, y 0 (surface) .. floor (DIVE_ZONES[zone].floor). 40 px = 1 m.
   Drawing helpers here are the slow-changing layers: water body, far ridges, light shafts, terrain,
   rocks and plants. Creatures, the cat, treasure and the HUD live in dive.js.
   ============================================ */
const DIVE_M = 40;                       // px per metre
const DIVE_ABYSS = '#02060d';
const _dvClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _dvSmooth = (a, b, x) => { const u = _dvClamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

class DiveWorld {
  constructor(zoneId) {
    this.zone = DIVE_ZONES[zoneId] ? zoneId : 'river';
    this.Z = DIVE_ZONES[this.zone];
    this.env = FISH_ZONE_ENV[this.zone];
    this.W = this.Z.w; this.D = this.Z.floor;
    this.boatX = 300;
    const rnd = this.rnd = _envRng(this.env.seed * 131 + 7);
    this._terrain(rnd);
    this._rocks(rnd);
    this._plants(rnd);
    this._treasure(rnd);
    this._currents(rnd);
    this._far(rnd);
  }

  /* ---------- generation ---------- */
  _terrain(rnd) {
    const { W, D } = this, step = this.step = 16, n = Math.ceil(W / step) + 2;
    const f = this.floor = new Float32Array(n);
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    const ridges = [...Array(2 + Math.floor(rnd() * 2))].map(() => ({ x: W * (0.3 + rnd() * 0.6), w: 160 + rnd() * 260, h: D * (0.12 + rnd() * 0.16) }));
    const deep = this.zone === 'deep';
    for (let i = 0; i < n; i++) {
      const x = i * step;
      // a sloping shelf by the boat, then open water; a reef wall closes the far end
      let y = D * (0.3 + 0.7 * _dvSmooth(W * 0.03, W * 0.42, x));
      y -= D * 0.06 * (0.5 + 0.5 * Math.sin(x * 0.0021 + ph[0]) * Math.sin(x * 0.0057 + ph[1]));
      y += Math.sin(x * 0.019 + ph[2]) * 7 + Math.sin(x * 0.047) * 3;
      for (const r of ridges) y -= r.h * Math.exp(-Math.pow((x - r.x) / r.w, 2));
      if (deep) y += D * 0.12 * Math.exp(-Math.pow((x - W * 0.72) / (W * 0.08), 2)); // the trench
      y -= D * 0.55 * _dvSmooth(W * 0.95, W, x);
      f[i] = _dvClamp(y, 340, D);
    }
    // diary tin boxes sit on a ledge at their listed depth
    this.frags = DIVE_DIARY.filter(d => d.zone === this.zone);
    for (const d of this.frags) {
      const cx = d.fx * W;
      for (let i = 0; i < n; i++) {
        const k = Math.exp(-Math.pow((i * step - cx) / 170, 2));
        f[i] = f[i] * (1 - k) + (d.y + 14) * k;
      }
    }
  }
  floorAt(x) {
    const s = _dvClamp(x / this.step, 0, this.floor.length - 1.001), i = Math.floor(s), u = s - i;
    return this.floor[i] * (1 - u) + this.floor[i + 1] * u;
  }

  _rocks(rnd) {
    const { W } = this;
    this.rocks = [];
    const n = Math.round(W / 260);
    for (let i = 0; i < n; i++) {
      const x = 380 + (i + rnd() * 0.8) * (W - 500) / n, r = 26 + rnd() * 58 * (rnd() < 0.3 ? 1.5 : 1);
      this.rocks.push({ x, y: this.floorAt(x) + r * 0.22, r, sq: 0.55 + rnd() * 0.3, tilt: (rnd() - 0.5) * 0.3, tone: rnd(), seed: rnd() * 100, moss: rnd() });
    }
    // eel lairs: the biggest rocks get a dark crevice
    this.lairs = [];
    const big = this.rocks.filter(r => r.r > 46 && r.x > 700).sort((a, b) => b.r - a.r);
    const want = this.Z.eel;
    for (let i = 0; i < big.length && this.lairs.length < want; i++) {
      const r = big[Math.floor(i * big.length / Math.max(1, want)) % big.length];
      if (this.lairs.some(l => Math.abs(l.x - r.x) < 600)) continue;
      const dir = r.x > this.W / 2 ? -1 : 1;
      this.lairs.push({ x: r.x + dir * r.r * 0.62, y: r.y - r.r * r.sq * 0.62, dir, rock: r });
    }
  }

  _plants(rnd) {
    const { W, Z } = this, kind = Z.plant;
    this.plants = []; this.hides = [];
    const cluster = (x, k) => {
      const base = this.floorAt(x), depth = base;
      const tall = k === 'kelp' ? depth * (0.35 + rnd() * 0.3) : k === 'reed' ? 120 + rnd() * 200 : k === 'tube' ? 40 + rnd() * 40 : 50 + rnd() * 90;
      const n = k === 'kelp' ? 4 + Math.floor(rnd() * 4) : k === 'tube' ? 5 + Math.floor(rnd() * 5) : 6 + Math.floor(rnd() * 8);
      const spread = k === 'kelp' ? 120 + rnd() * 90 : k === 'tube' ? 50 : 70 + rnd() * 80;
      const stalks = [];
      for (let i = 0; i < n; i++) stalks.push({ dx: (rnd() - 0.5) * spread, h: tall * (0.55 + rnd() * 0.45), ph: rnd() * 6.28, w: k === 'kelp' ? 5 + rnd() * 4 : k === 'tube' ? 4 + rnd() * 3 : 2 + rnd() * 2.4, l: rnd() });
      const c = { x, base, kind: k, stalks, spread, tall };
      this.plants.push(c);
      if (k !== 'tube' && tall > 70) this.hides.push({ x0: x - spread * 0.55, x1: x + spread * 0.55, y0: base - tall * 0.92, y1: base + 10, plant: c });
      return c;
    };
    const step = kind === 'kelp' ? 300 : kind === 'tube' ? 380 : 230;
    for (let x = 420; x < W - 120; x += step * (0.6 + rnd() * 0.9)) {
      let k = kind;
      if (kind === 'coral') k = rnd() < 0.55 ? 'grass' : 'coralhead';
      if (kind === 'root') k = 'grass';
      if (k === 'coralhead') { this._coral(x, rnd); continue; }
      cluster(x, k);
    }
    // mangrove prop roots hang from the surface (and are great hiding spots)
    this.roots = [];
    if (kind === 'root') {
      for (let x = 600; x < W - 300; x += 520 + rnd() * 420) {
        const n = 5 + Math.floor(rnd() * 4), legs = [];
        const reach = Math.min(this.floorAt(x) + 10, 520 + rnd() * 380);
        for (let i = 0; i < n; i++) legs.push({ dx: (i - (n - 1) / 2) * (26 + rnd() * 18), sp: (rnd() - 0.5) * 120, end: reach * (0.7 + rnd() * 0.3), w: 5 + rnd() * 5 });
        this.roots.push({ x, legs, reach });
        this.hides.push({ x0: x - n * 22, x1: x + n * 22, y0: 0, y1: reach * 0.85, root: true });
      }
    }
    // deep: rock spires with glowing tube-worm gardens + a hydrothermal vent
    this.vents = [];
    if (kind === 'tube') this.vents.push({ x: W * 0.55, y: this.floorAt(W * 0.55) });
    // big rocks double as hiding places
    for (const r of this.rocks) if (r.r > 52) this.hides.push({ x0: r.x - r.r * 1.1, x1: r.x + r.r * 1.1, y0: r.y - r.r * r.sq * 1.6, y1: r.y + 10, rock: r });
  }
  _coral(x, rnd) {
    const cols = this.zone === 'tropical' ? ['#ff8a6b', '#ffb86b', '#d78bff', '#ff9ab0', '#7fd0c0', '#ffd45a'] : ['#ff8a6b', '#e8a080', '#f0c0a0'];
    (this.corals || (this.corals = [])).push({ x, y: this.floorAt(x) + 5, h: 26 + rnd() * 54, col: cols[Math.floor(rnd() * cols.length)], kind: Math.floor(rnd() * 5), seed: rnd() * 100 });
  }

  _treasure(rnd) {
    const { W } = this;
    this.chests = [];
    const nChest = 4 + Math.round(W / 1500), nClam = 6;
    const spots = (n, x0) => [...Array(n)].map((_, i) => x0 + (i + 0.15 + rnd() * 0.7) * (W - x0 - 200) / n);
    spots(nChest, 700).forEach((x, i) => this.chests.push({ key: `${this.zone}:c${i}`, kind: 'chest', x, y: this.floorAt(x) - 2, tilt: (rnd() - 0.5) * 0.2 }));
    spots(nClam, 500).forEach((x, i) => this.chests.push({ key: `${this.zone}:s${i}`, kind: 'clam', x, y: this.floorAt(x) - 1, tilt: (rnd() - 0.5) * 0.3 }));
    for (const d of this.frags) { const x = d.fx * W; this.chests.push({ key: `${this.zone}:${d.id}`, kind: 'tin', frag: d.id, x, y: this.floorAt(x) - 2, tilt: 0.05 }); }
    if (!this.corals) this.corals = [];
    // a proper reef: coral heads, fans, sponges and anemones packed along the floor
    const reef = this.zone === 'tropical' ? 120 : this.zone === 'coastal' ? 330 : 0;
    if (reef) for (let x = 520; x < W - 160; x += reef * (0.5 + rnd())) this._coral(x, rnd);
    // sand decor: starfish, shells, urchins
    this.decor = [];
    const kinds = this.zone === 'river' || this.zone === 'mangrove' ? ['pebble', 'shell'] : this.zone === 'deep' ? ['urchin', 'pebble'] : this.zone === 'polar' ? ['urchin', 'shell', 'pebble'] : ['star', 'shell', 'urchin'];
    for (let x = 300; x < W - 100; x += 70 + rnd() * 160) {
      const k = kinds[Math.floor(rnd() * kinds.length)];
      this.decor.push({ x, y: this.floorAt(x) + 3, k, rot: rnd() * 6.28, s: 0.7 + rnd() * 0.6, col: ['#ff8a6b', '#ffb86b', '#e86a8a', '#d78bff', '#f0e0c0'][Math.floor(rnd() * 5)] });
    }
  }

  _currents(rnd) {
    const { W, D } = this;
    this.currents = [];
    for (let i = 0; i < this.Z.currents; i++) {
      const x = 900 + (i + rnd() * 0.5) * (W - 1400) / this.Z.currents;
      const y = 260 + rnd() * Math.max(100, Math.min(this.floorAt(x), D) - 700);
      const sp = (70 + rnd() * 60) * (rnd() < 0.5 ? -1 : 1);
      this.currents.push({ x, y, w: 520 + rnd() * 320, h: 200 + rnd() * 140, vx: sp, vy: (rnd() - 0.5) * 30, ph: rnd() * 10 });
    }
  }
  currentAt(x, y) {
    let vx = 0, vy = 0;
    for (const c of this.currents) {
      const u = (x - c.x) / (c.w / 2), v = (y - c.y) / (c.h / 2);
      if (u * u + v * v >= 1) continue;
      const k = 1 - Math.pow(Math.sqrt(u * u + v * v), 3);
      vx += c.vx * k; vy += c.vy * k;
    }
    return { vx, vy };
  }
  /** Bottom of the ice above x (polar), or -Infinity: you cannot surface under a floe. */
  iceAt(x) {
    for (const ic of this.ice || []) {
      if (x < ic.x || x > ic.x + ic.w) continue;
      const P = ic.pts; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const u = (x - P[i - 1][0]) / ((P[i][0] - P[i - 1][0]) || 1); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u; }
    }
    return -Infinity;
  }
  hiddenAt(x, y) {
    for (const h of this.hides) if (x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1) return h;
    return null;
  }

  _far(rnd) {
    // a far ridge line (parallax 0.55) and mid spires (0.75)
    const n = 120, f = this.farRidge = new Float32Array(n), ph = rnd() * 9;
    for (let i = 0; i < n; i++) f[i] = 0.62 + 0.18 * Math.sin(i * 0.31 + ph) * Math.sin(i * 0.11 + ph * 2) + 0.06 * Math.sin(i * 1.3);
    this.farKelp = [...Array(22)].map(() => ({ x: rnd(), h: 0.25 + rnd() * 0.35, w: 3 + rnd() * 4, ph: rnd() * 6 }));
    this.motes = [...Array(70)].map(() => ({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 1.6, ph: rnd() * 6.28, sp: 4 + rnd() * 10, k: 0.7 + rnd() * 0.5 }));
    // polar: ice floes hanging under the surface (jagged undersides)
    this.ice = [];
    if (this.zone === 'polar') for (let x = 600; x < this.W - 200; x += 380 + rnd() * 520) {
      const w = 260 + rnd() * 420, pts = [];
      for (let u = 0; u <= 1.0001; u += 0.08) pts.push([x + u * w, (u === 0 || u > 1) ? 0 : 30 + rnd() * 110 * Math.sin(Math.PI * u)]);
      this.ice.push({ x, w, pts });
    }
    this.rays = [...Array(Math.ceil(this.W / 300))].map((_, i) => ({ x: i * 300 + rnd() * 200, w: 30 + rnd() * 60, ph: rnd() * 6, sp: 0.05 + rnd() * 0.06 }));
  }

  /* ---------- palette ---------- */
  /** Water colour at world depth y (already lit by the time of day). */
  waterAt(y, todLight) {
    // Kept fairly bright on purpose: the darkness mask in dive.js does the real darkening, so the
    // lamp and glowing creatures reveal actual colour instead of black.
    const z = this.env, u = Math.max(0, y) / 2000, lk = 0.62 + 0.38 * todLight;
    let c;
    if (u < 0.3) c = _envMix(z.water[0], z.water[1], u / 0.3);
    else if (u < 1) c = _envMix(z.water[1], z.water[2], (u - 0.3) / 0.7);
    else c = _envMix(z.water[2], DIVE_ABYSS, Math.min(0.5, (u - 1) / 0.6));
    c = _envMix(c, '#1d4e6e', this.zone === 'deep' ? 0.32 : 0.12 * Math.min(1, u));
    return _envMul(c, lk);
  }
  /** 0..1 ambient light reaching depth y (time of day, zone and depth). */
  lightAt(y, todLight) {
    const base = todLight * (this.zone === 'deep' ? 0.42 : 1);
    return _dvClamp(base * Math.exp(-Math.max(0, y) / 1500), 0, 1);
  }

  /* ---------- drawing (ctx already in WORLD space unless noted) ---------- */
  /** Screen-space water body gradient for the visible depth range. */
  drawWater(ctx, cam, W, H, todLight) {
    const y0 = cam.y - H / 2 / cam.z, y1 = cam.y + H / 2 / cam.z;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    for (let i = 0; i <= 4; i++) { const y = y0 + (y1 - y0) * i / 4; g.addColorStop(i / 4, _envCss(this.waterAt(y, todLight))); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  /** Far ridge + kelp silhouettes, parallax, hazy and blue-shifted. Screen space. */
  drawFar(ctx, cam, W, H, todLight, t) {
    const pz = 0.55, z = cam.z;
    const sx = x => (x - cam.x * pz) * z + W / 2, sy = y => (y - cam.y * pz) * z + H / 2;
    const ridgeY = i => this.D * (this.farRidge[i] * 0.9) * pz + 120;
    const span = this.W * pz + 1200, n = this.farRidge.length;
    const col = _envCss(_envMix(this.waterAt(cam.y + 300, todLight), DIVE_ABYSS, 0.25), 0.55);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(sx(-600), H + 10);
    for (let i = 0; i < n; i++) { const x = -600 + span * i / (n - 1); ctx.lineTo(sx(x), sy(ridgeY(i))); }
    ctx.lineTo(sx(-600 + span), H + 10); ctx.closePath(); ctx.fill();
    if (this.Z.plant === 'kelp' || this.Z.plant === 'grass') {
      ctx.strokeStyle = col; ctx.lineCap = 'round';
      for (const k of this.farKelp) {
        const x = -400 + k.x * span, i = Math.round((x + 600) / span * (n - 1)), by = ridgeY(_dvClamp(i, 0, n - 1)) + 20, h = this.D * k.h * pz;
        const sw = Math.sin(t * 0.5 + k.ph) * 10;
        ctx.lineWidth = k.w * z; ctx.beginPath(); ctx.moveTo(sx(x), sy(by));
        ctx.bezierCurveTo(sx(x + 10), sy(by - h * 0.4), sx(x - 10 + sw), sy(by - h * 0.7), sx(x + sw), sy(by - h)); ctx.stroke();
      }
    }
  }
  /** Sun shafts from the surface, fading with depth. World space. */
  drawRays(ctx, cam, H, todLight, t, x0, x1) {
    const a0 = 0.13 * todLight * (this.zone === 'deep' ? 0.25 : 1);
    if (a0 < 0.01 || cam.y > 1700) return;
    const len = 1100;
    if (!this._rayG || this._rayCol !== this.env.ray) {
      this._rayCol = this.env.ray;
      this._rayG = ctx.createLinearGradient(0, 0, 0, len);
      this._rayG.addColorStop(0, _envCss(this.env.ray, 1)); this._rayG.addColorStop(1, _envCss(this.env.ray, 0));
    }
    ctx.save(); ctx.fillStyle = this._rayG; ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rays) {
      if (r.x < x0 - 500 || r.x > x1 + 200) continue;
      const sx = r.x + Math.sin(t * r.sp + r.ph) * 40, lean = len * 0.4;
      ctx.globalAlpha = a0 * (0.55 + 0.45 * Math.sin(t * 0.21 + r.ph));
      ctx.beginPath(); ctx.moveTo(sx - r.w * 0.5, 0); ctx.lineTo(sx + r.w * 0.5, 0);
      ctx.lineTo(sx + lean + r.w * 1.7, len); ctx.lineTo(sx + lean - r.w * 0.5, len); ctx.fill();
    }
    ctx.restore();
  }
  /** Sky, far shore and the boat above the surface; the bright underside of the surface. World space. */
  drawSurface(ctx, cam, t, tod, x0, x1) {
    const s = FISH_SKY_TOD[this.zone === 'deep' ? 'night' : tod] || FISH_SKY_TOD.noon;
    const top = -900;
    if (cam.y - 2000 < 0) {
      const g = ctx.createLinearGradient(0, top, 0, 0);
      g.addColorStop(0, s.top); g.addColorStop(0.6, s.mid); g.addColorStop(1, s.hor);
      ctx.fillStyle = g; ctx.fillRect(x0 - 20, top - 400, x1 - x0 + 40, 400 - top);
      // far shore silhouettes
      ctx.fillStyle = _envCss(_envMix(s.hor, '#1d3a3a', 0.45));
      ctx.beginPath(); ctx.moveTo(x0 - 20, 0);
      for (let x = Math.floor((x0 - 20) / 40) * 40; x <= x1 + 40; x += 40) ctx.lineTo(x, -18 - 26 * (0.5 + 0.5 * Math.sin(x * 0.0023 + 1) * Math.sin(x * 0.0061)));
      ctx.lineTo(x1 + 40, 0); ctx.fill();
      // the boat
      const bx = this.boatX, by = this._wave(bx, t) - 2, tilt = Math.sin(t * 0.9) * 0.03;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(tilt);
      ctx.fillStyle = '#7a4a30'; ctx.strokeStyle = '#3e2618'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-86, -22); ctx.quadraticCurveTo(-80, 14, -40, 18); ctx.lineTo(48, 18); ctx.quadraticCurveTo(84, 14, 92, -24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8806a'; ctx.fillRect(-82, -18, 172, 7);
      ctx.fillStyle = '#fff4dc'; ctx.strokeStyle = '#3e2618'; ctx.lineWidth = 1.5; ctx.fillRect(-30, -52, 40, 30); ctx.strokeRect(-30, -52, 40, 30);
      ctx.fillStyle = '#5ea7b2'; ctx.fillRect(-24, -46, 12, 10);
      ctx.strokeStyle = '#3e2618'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(30, -22); ctx.lineTo(30, -110); ctx.stroke();
      ctx.fillStyle = '#ff8a6b'; ctx.beginPath(); ctx.moveTo(32, -108); ctx.lineTo(58, -100); ctx.lineTo(32, -92); ctx.fill();
      // anchor rope down into the water
      ctx.strokeStyle = 'rgba(200,170,120,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(70, 10);
      ctx.quadraticCurveTo(80 + Math.sin(t) * 6, 160, 64, 320); ctx.stroke();
      ctx.restore();
    }
    for (const ic of this.ice || []) {
      if (ic.x + ic.w < x0 || ic.x > x1) continue;
      const g = ctx.createLinearGradient(0, -6, 0, 140);
      g.addColorStop(0, 'rgba(240,252,255,0.95)'); g.addColorStop(1, 'rgba(160,215,235,0.75)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ic.x, -8);
      for (const [px, py] of ic.pts) ctx.lineTo(px, py);
      ctx.lineTo(ic.x + ic.w, -8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(120,190,220,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath();
      for (let i = 1; i < ic.pts.length - 1; i += 2) { const [px, py] = ic.pts[i]; ctx.moveTo(px, 4); ctx.lineTo(px + 6, py * 0.6); } ctx.stroke();
    }
    // water surface line + bright underside
    ctx.save();
    ctx.beginPath();
    for (let x = Math.floor((x0 - 20) / 16) * 16; x <= x1 + 20; x += 16) { const y = this._wave(x, t); x === Math.floor((x0 - 20) / 16) * 16 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.strokeStyle = 'rgba(235,250,255,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    const ug = ctx.createLinearGradient(0, 0, 0, 70);
    ug.addColorStop(0, `rgba(230,250,255,${0.28 * s.light})`); ug.addColorStop(1, 'rgba(230,250,255,0)');
    ctx.fillStyle = ug; ctx.fillRect(x0 - 20, 0, x1 - x0 + 40, 70);
    ctx.restore();
  }
  _wave(x, t) { return Math.sin(x * 0.018 + t * 1.3) * 3 + Math.sin(x * 0.043 - t * 0.9) * 1.6; }
  waveY(x, t) { return this._wave(x, t); }

  /** Terrain body + pebbles. World space, visible range only. */
  drawTerrain(ctx, light, x0, x1) {
    const z = this.env, k = 0.62 + 0.38 * light;
    const top = _envMix(_envMul(z.floor[0], k), z.water[1], 0.22), bot = _envMix(_envMul(z.floor[1], k * 0.85), z.water[2], 0.3);
    const i0 = Math.max(0, Math.floor(x0 / this.step) - 1), i1 = Math.min(this.floor.length - 1, Math.ceil(x1 / this.step) + 1);
    let minY = 1e9; for (let i = i0; i <= i1; i++) minY = Math.min(minY, this.floor[i]);
    const g = ctx.createLinearGradient(0, minY - 10, 0, minY + 420);
    g.addColorStop(0, _envCss(top)); g.addColorStop(1, _envCss(bot));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(i0 * this.step, this.D + 2000);
    for (let i = i0; i <= i1; i++) ctx.lineTo(i * this.step, this.floor[i]);
    ctx.lineTo(i1 * this.step, this.D + 2000); ctx.closePath(); ctx.fill();
    // lit rim along the top of the sand
    ctx.strokeStyle = _envCss(_envMix(top, '#ffffff', 0.25), 0.55); ctx.lineWidth = 3; ctx.beginPath();
    for (let i = i0; i <= i1; i++) i === i0 ? ctx.moveTo(i * this.step, this.floor[i] + 1.5) : ctx.lineTo(i * this.step, this.floor[i] + 1.5);
    ctx.stroke();
    // sediment bands following the floor line
    for (const [off, a] of [[34, 0.12], [90, 0.1], [170, 0.08]]) {
      ctx.strokeStyle = _envCss(_envMul(top, 0.7), a); ctx.lineWidth = 6; ctx.beginPath();
      for (let i = i0; i <= i1; i++) { const y = this.floor[i] + off + Math.sin(i * 0.37 + off) * 4; i === i0 ? ctx.moveTo(i * this.step, y) : ctx.lineTo(i * this.step, y); }
      ctx.stroke();
    }
    // pebbles / ripples (deterministic per column)
    for (let i = i0; i <= i1; i++) {
      const h = (i * 2654435761) >>> 0, x = i * this.step + (h % 13), y = this.floor[i] + 8 + ((h >>> 8) % 40);
      if ((h >>> 16) % 3) continue;
      ctx.fillStyle = _envCss(_envMix(top, (h >>> 4) % 2 ? '#ffffff' : '#000000', 0.16), 0.6);
      ctx.beginPath(); ctx.ellipse(x, y, 2 + (h % 4), 1.4 + (h % 3) * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawRocks(ctx, light, x0, x1) {
    const base = this.zone === 'polar' ? '#8a9aa8' : this.zone === 'tropical' || this.zone === 'coastal' ? '#9a8a70' : this.zone === 'deep' ? '#3a3f4a' : '#5a5a52';
    const k = 0.55 + 0.45 * light;
    for (const r of this.rocks) {
      if (r.x + r.r * 1.4 < x0 || r.x - r.r * 1.4 > x1) continue;
      const c = _envMul(_envMix(base, '#2a3a44', r.tone * 0.35), k), ry = r.r * r.sq;
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.tilt);
      const g = ctx.createLinearGradient(0, -ry, 0, ry * 0.4);
      g.addColorStop(0, _envCss(_envMix(c, '#ffffff', 0.18))); g.addColorStop(1, _envCss(_envMul(c, 0.55)));
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(-r.r * 1.25, ry * 0.3);
      ctx.bezierCurveTo(-r.r * 1.3, -ry * 0.6, -r.r * 0.5, -ry * 1.15, r.r * 0.1, -ry);
      ctx.bezierCurveTo(r.r * 0.8, -ry * 0.95, r.r * 1.3, -ry * 0.3, r.r * 1.2, ry * 0.3);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = _envCss(_envMul(c, 0.45), 0.6); ctx.lineWidth = 1.5; ctx.stroke();
      // soft top light + a couple of cracks
      const hg = ctx.createRadialGradient(-r.r * 0.35, -ry * 0.8, 2, -r.r * 0.35, -ry * 0.8, r.r);
      hg.addColorStop(0, _envCss(_envMix(c, '#ffffff', 0.35), 0.45)); hg.addColorStop(1, _envCss(c, 0));
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = _envCss(_envMul(c, 0.5), 0.55); ctx.lineWidth = 1.4;
      const sd = r.seed;
      ctx.beginPath(); ctx.moveTo(-r.r * 0.2 + Math.sin(sd) * r.r * 0.3, -ry * 0.95); ctx.lineTo(-r.r * 0.05 + Math.sin(sd * 2) * 8, -ry * 0.45); ctx.lineTo(r.r * 0.15, -ry * 0.1);
      ctx.moveTo(r.r * 0.5, -ry * 0.7); ctx.lineTo(r.r * 0.62 + Math.cos(sd) * 6, -ry * 0.3); ctx.stroke();
      if (r.moss > 0.45 && this.zone !== 'polar') { // moss / algae cap
        ctx.fillStyle = _envCss(_envMul(this.env.plant[0], k), 0.55);
        ctx.beginPath(); ctx.ellipse(-r.r * 0.15, -ry * 0.92, r.r * 0.65, ry * 0.2, -0.1, Math.PI, 0); ctx.fill();
      }
      if (this.zone === 'polar') { ctx.fillStyle = `rgba(240,250,255,${0.5 * k})`; ctx.beginPath(); ctx.ellipse(0, -ry * 0.95, r.r * 0.7, ry * 0.16, 0, Math.PI, 0); ctx.fill(); }
      ctx.restore();
    }
  }
  drawVents(ctx, x0, x1) {
    for (const v of this.vents) {
      if (v.x < x0 - 100 || v.x > x1 + 100) continue;
      const g = ctx.createLinearGradient(v.x - 30, 0, v.x + 30, 0);
      g.addColorStop(0, '#1e1a1c'); g.addColorStop(0.45, '#4a3a36'); g.addColorStop(1, '#151214');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(v.x - 46, v.y + 10); ctx.lineTo(v.x - 16, v.y - 90); ctx.lineTo(v.x - 10, v.y - 120); ctx.lineTo(v.x + 12, v.y - 118); ctx.lineTo(v.x + 18, v.y - 86); ctx.lineTo(v.x + 50, v.y + 10); ctx.fill();
      ctx.fillStyle = 'rgba(255,140,80,0.85)'; ctx.beginPath(); ctx.ellipse(v.x + 1, v.y - 119, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawLairs(ctx, x0, x1) {
    for (const l of this.lairs) {
      if (l.x < x0 - 100 || l.x > x1 + 100) continue;
      ctx.fillStyle = 'rgba(4,8,14,0.85)'; ctx.beginPath(); ctx.ellipse(l.x, l.y, 15, 11, l.dir * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawCorals(ctx, light, t, x0, x1) {
    for (const c of this.corals) {
      if (c.x < x0 - 90 || c.x > x1 + 90) continue;
      const base = _envMix(_envMul(c.col, 0.55 + 0.45 * light), this.waterAt(c.y, 1), 0.22);
      const col = _envCss(base), lite = _envCss(_envMix(base, '#ffffff', 0.25)), dark = _envCss(_envMul(base, 0.7));
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const h = c.h, sw = Math.sin(t * 0.6 + c.seed);
      if (c.kind === 0) { // brain coral
        const g = ctx.createRadialGradient(c.x - h * 0.3, c.y - h * 0.5, 2, c.x, c.y - h * 0.2, h);
        g.addColorStop(0, lite); g.addColorStop(1, dark);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(c.x, c.y, h * 0.85, h * 0.6, 0, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = _envCss(_envMul(base, 0.6), 0.6); ctx.lineWidth = 1.6;
        for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.ellipse(c.x, c.y, h * 0.85 * i / 4, h * 0.6 * i / 4, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
      } else if (c.kind === 1) { // branching
        ctx.lineWidth = Math.max(3, h * 0.11);
        const br = (x, y, a, len, d) => {
          const ex = x + Math.cos(a) * len + sw * d * 0.8, ey = y + Math.sin(a) * len;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
          if (d < 2) { br(ex, ey, a - 0.45, len * 0.68, d + 1); br(ex, ey, a + 0.4, len * 0.62, d + 1); }
          else { ctx.fillStyle = lite; ctx.beginPath(); ctx.arc(ex, ey, ctx.lineWidth * 0.55, 0, Math.PI * 2); ctx.fill(); }
        };
        br(c.x, c.y, -Math.PI / 2 - 0.25, h * 0.42, 0); br(c.x + 4, c.y, -Math.PI / 2 + 0.3, h * 0.36, 0);
      } else if (c.kind === 2) { // sea fan
        ctx.globalAlpha = 0.85; ctx.lineWidth = 1.5; const s2 = sw * 0.05;
        ctx.beginPath();
        for (let b = 0; b < 11; b++) { const a = -Math.PI / 2 + (b - 5) * 0.15 + s2; ctx.moveTo(c.x, c.y); ctx.quadraticCurveTo(c.x + Math.cos(a) * h * 0.6, c.y + Math.sin(a) * h * 0.7, c.x + Math.cos(a) * h * 1.15, c.y + Math.sin(a) * h * 1.15); }
        for (let r = 0.45; r < 1.15; r += 0.22) { ctx.moveTo(c.x + Math.cos(-Math.PI / 2 - 0.75 + s2) * h * r, c.y + Math.sin(-Math.PI / 2 - 0.75 + s2) * h * r); ctx.arc(c.x, c.y, h * r, -Math.PI / 2 - 0.75 + s2, -Math.PI / 2 + 0.75 + s2); }
        ctx.stroke(); ctx.globalAlpha = 1;
      } else if (c.kind === 3) { // tube sponges
        for (let i = 0; i < 3; i++) {
          const tx = c.x + (i - 1) * h * 0.22, th = h * (0.5 + ((i * 37 + c.seed) % 10) / 20), tw = h * 0.1;
          const g = ctx.createLinearGradient(tx - tw, 0, tx + tw, 0); g.addColorStop(0, dark); g.addColorStop(0.4, lite); g.addColorStop(1, dark);
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(tx - tw, c.y); ctx.lineTo(tx - tw * 1.2, c.y - th); ctx.lineTo(tx + tw * 1.2, c.y - th); ctx.lineTo(tx + tw, c.y); ctx.fill();
          ctx.fillStyle = _envCss(_envMul(base, 0.45)); ctx.beginPath(); ctx.ellipse(tx, c.y - th, tw * 1.2, tw * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else { // anemone: waving tentacles
        ctx.lineWidth = Math.max(2.4, h * 0.06);
        for (let i = 0; i < 12; i++) {
          const a = -Math.PI / 2 + (i - 5.5) * 0.17, L = h * 0.55, wv = Math.sin(t * 1.4 + i * 0.6 + c.seed) * 6;
          ctx.strokeStyle = i % 2 ? col : lite;
          ctx.beginPath(); ctx.moveTo(c.x + (i - 5.5) * 1.6, c.y - 4); ctx.quadraticCurveTo(c.x + Math.cos(a) * L * 0.6 + wv * 0.5, c.y + Math.sin(a) * L * 0.6, c.x + Math.cos(a) * L + wv, c.y + Math.sin(a) * L); ctx.stroke();
        }
        ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(c.x, c.y - 2, h * 0.2, h * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // sand decor
    for (const d of this.decor || []) {
      if (d.x < x0 - 30 || d.x > x1 + 30) continue;
      const k = 0.55 + 0.45 * light;
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.k === 'star' ? d.rot : 0); ctx.scale(d.s, d.s);
      if (d.k === 'star') {
        ctx.fillStyle = _envCss(_envMul(d.col, k)); ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.2 : 9; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.55); }
        ctx.closePath(); ctx.fill();
      } else if (d.k === 'shell') {
        ctx.fillStyle = _envCss(_envMul('#f2e2c8', k)); ctx.strokeStyle = _envCss(_envMul('#b89a78', k)); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.quadraticCurveTo(0, -11, 7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(0, 0); ctx.lineTo(i * 2.6, -6 + Math.abs(i)); } ctx.stroke();
      } else if (d.k === 'urchin') {
        ctx.strokeStyle = _envCss(_envMul('#3a2a4a', k)); ctx.lineWidth = 1.2;
        ctx.beginPath(); for (let i = 0; i < 14; i++) { const a = Math.PI + i * Math.PI / 13; ctx.moveTo(0, -3); ctx.lineTo(Math.cos(a) * 11, -3 + Math.sin(a) * 11); } ctx.stroke();
        ctx.fillStyle = _envCss(_envMul('#4a3460', k)); ctx.beginPath(); ctx.ellipse(0, -2, 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = _envCss(_envMul('#8a8478', k)); ctx.beginPath(); ctx.ellipse(0, -1, 6, 3.5, 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = _envCss(_envMul('#a09a8c', k)); ctx.beginPath(); ctx.ellipse(8, 0, 4, 2.5, -0.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
  /** Plants. `hl` (0..1) makes hide spots shimmer while the predator is near. */
  drawPlants(ctx, light, t, x0, x1, hl = 0) {
    const z = this.env, k = 0.4 + 0.6 * light;
    const A = _envMul(z.plant[0], k), B = _envMul(z.plant[1], k);
    ctx.save(); ctx.lineCap = 'round';
    for (const p of this.plants) {
      if (p.x + p.spread < x0 - 60 || p.x - p.spread > x1 + 60) continue;
      for (const s of p.stalks) {
        const bx = p.x + s.dx, by = p.base + 6, h = s.h;
        const sway = Math.sin(t * (2 * Math.PI / 5.5) + s.ph) * h * (p.kind === 'kelp' ? 0.1 : 0.14);
        if (p.kind === 'tube') {
          ctx.strokeStyle = '#3a2530'; ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + sway * 0.1, by - h * 0.5, bx + sway * 0.2, by - h); ctx.stroke();
          ctx.fillStyle = `rgba(255,${110 + s.l * 60},${140 + s.l * 40},0.85)`; ctx.beginPath(); ctx.arc(bx + sway * 0.2, by - h - 2, s.w * 0.9, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        ctx.strokeStyle = _envCss(_envMix(A, B, s.l * 0.8)); ctx.lineWidth = s.w;
        ctx.beginPath(); ctx.moveTo(bx, by);
        if (p.kind === 'kelp') ctx.bezierCurveTo(bx + sway * 0.2 + 12, by - h * 0.35, bx + sway * 0.6 - 12, by - h * 0.7, bx + sway, by - h);
        else ctx.quadraticCurveTo(bx + sway * 0.3, by - h * 0.5, bx + sway, by - h);
        ctx.stroke();
        if (p.kind === 'kelp') { // leaves + float bladders
          ctx.fillStyle = _envCss(B, 0.6);
          for (let j = 1; j < 6; j++) { const f = j / 6, lx = bx + sway * f * f + Math.sin(f * 6 + s.ph) * 4, ly = by - h * f, side = j % 2 ? 1 : -1;
            ctx.beginPath(); ctx.ellipse(lx + side * 9, ly, 11, 3.6, side * -0.5, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = _envCss(_envMix(B, '#d8c070', 0.4), 0.8); ctx.beginPath(); ctx.arc(bx + sway, by - h, 4, 0, Math.PI * 2); ctx.fill();
        }
        if (p.kind === 'reed' && s.l > 0.6) { ctx.fillStyle = _envCss(_envMix(B, '#7a5230', 0.5), 0.8); ctx.beginPath(); ctx.ellipse(bx + sway, by - h, 3, 8, 0, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // mangrove roots from the surface
    for (const r of this.roots || []) {
      if (r.x + 200 < x0 || r.x - 200 > x1) continue;
      ctx.strokeStyle = _envCss(_envMul('#4a3626', k));
      for (const l of r.legs) { ctx.lineWidth = l.w; ctx.beginPath(); ctx.moveTo(r.x + l.dx * 0.3, -4); ctx.bezierCurveTo(r.x + l.dx, l.end * 0.25, r.x + l.dx + l.sp, l.end * 0.6, r.x + l.dx + l.sp * 1.2, l.end); ctx.stroke(); }
    }
    ctx.restore();
    if (hl > 0.01) { // gentle shimmer outlining where you can hide
      ctx.save(); ctx.strokeStyle = `rgba(168,224,227,${0.35 * hl})`; ctx.setLineDash([6, 10]); ctx.lineWidth = 2;
      for (const h of this.hides) { if (h.x1 < x0 || h.x0 > x1) continue; const r = 18; ctx.beginPath();
        ctx.moveTo(h.x0 + r, h.y0); ctx.arcTo(h.x1, h.y0, h.x1, h.y1, r); ctx.arcTo(h.x1, h.y1, h.x0, h.y1, r); ctx.arcTo(h.x0, h.y1, h.x0, h.y0, r); ctx.arcTo(h.x0, h.y0, h.x1, h.y0, r); ctx.stroke(); }
      ctx.restore();
    }
  }
  /** Drift regions: streaks and chevrons flowing along the current. */
  drawCurrents(ctx, t, x0, x1) {
    ctx.save(); ctx.lineCap = 'round';
    for (const c of this.currents) {
      if (c.x + c.w / 2 < x0 || c.x - c.w / 2 > x1) continue;
      const dir = Math.sign(c.vx) || 1, ang = Math.atan2(c.vy, c.vx);
      for (let i = 0; i < 14; i++) {
        const lane = ((i * 0.618) % 1) - 0.5, u = ((t * Math.abs(c.vx) / c.w * 0.9 + i * 0.37 + c.ph) % 1);
        const x = c.x + (u - 0.5) * c.w * dir, y = c.y + lane * c.h * 0.85 + Math.sin(u * 6 + i) * 6;
        const e = 1 - Math.pow(Math.abs(u - 0.5) * 2, 2);
        ctx.strokeStyle = `rgba(220,245,255,${0.28 * e})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(ang) * 38, y - Math.sin(ang) * 38); ctx.stroke();
      }
      // chevrons
      for (let j = 0; j < 3; j++) {
        const u = ((t * 0.35 + j / 3 + c.ph) % 1), x = c.x + (u - 0.5) * c.w * 0.7 * dir, y = c.y + Math.sin(t + j) * 8;
        const a = Math.sin(u * Math.PI) * 0.5;
        ctx.strokeStyle = `rgba(230,250,255,${a})`; ctx.lineWidth = 3;
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(4, 0); ctx.lineTo(-8, 11); ctx.moveTo(6, -11); ctx.lineTo(18, 0); ctx.lineTo(6, 11); ctx.stroke(); ctx.restore();
      }
    }
    ctx.restore();
  }
}
