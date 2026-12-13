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
const DV_FAR_PZ = 0.3, DV_FORE_PZ = 1.35, DV_TILE = 256, DV_TILE_CAP = 56, DV_TILE_BUDGET = 420000; // device px of new tiles per frame // V3-C parallax + terrain tile cache
const _dvClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _dvSmooth = (a, b, x) => { const u = _dvClamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

class DiveWorld {
  constructor(zoneId) {
    this.zone = DIVE_ZONES[zoneId] ? zoneId : 'river';
    this.Z = DIVE_ZONES[this.zone];
    this.env = FISH_ZONE_ENV[this.zone];
    this.W = this.Z.w; this.D = this.Z.floor;
    this.boatX = 300;
    this.B = biomeOf(this.zone); // V3-C: per-zone look (js/render/biomes.js)
    this.wreck = this.B.wreck ? { x: Math.round(this.W * this.B.wreck.fx), L: 560 } : null;
    const rnd = this.rnd = _envRng(this.env.seed * 131 + 7);
    this._terrain(rnd);
    this._rocks(rnd);
    this._plants(rnd);
    this._treasure(rnd);
    this._currents(rnd);
    this._far(rnd);
    // V3-C: scenery, critters and schools come from their own random stream, so chest / lair / plant
    // placement above stays exactly as before.
    this._decorate(_envRng(this.env.seed * 977 + 3));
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
      if (this.wreck) { const k = Math.exp(-Math.pow((x - this.wreck.x) / 620, 2)); y = y * (1 - k) + 1380 * k; } // V3-C: shipwreck mound (≈34 m, basic suit)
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
    if (this.wreck) this.rocks = this.rocks.filter(r => Math.abs(r.x - this.wreck.x) > this.wreck.L * 0.5 + r.r); // V3-C: keep the wreck clear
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

  /* ============================================
     V3-C: SCENERY GENERATION (own random stream — gameplay placement above is untouched)
     ============================================ */
  _decorate(rnd) {
    const { W, D, B } = this, wr = this.wreck, cr = B.critters || {};
    if (wr) { // keep the wreck clear; the nearest chest moves into its broken stern (a photo spot)
      const clear = x => Math.abs(x - wr.x) > wr.L * 0.58;
      this.plants = this.plants.filter(p => clear(p.x));
      this.hides = this.hides.filter(h => !h.plant || this.plants.includes(h.plant));
      this.decor = this.decor.filter(d => clear(d.x));
      wr.y = this.floorAt(wr.x);
      const ch = this.chests.filter(c => c.kind === 'chest').sort((a, b) => Math.abs(a.x - wr.x) - Math.abs(b.x - wr.x))[0];
      if (ch) { ch.x = wr.x - wr.L * 0.34; ch.y = this.floorAt(ch.x) - 2; ch.tilt = -0.05; }
      this.hides.push({ x0: wr.x - wr.L * 0.42, x1: wr.x + wr.L * 0.38, y0: wr.y - 150, y1: wr.y + 10, wreck: true });
    }
    this._allPlants = this.plants;
    // extra sand-dwellers (baked into the terrain tiles)
    const addDecor = (k, n, cols) => {
      for (let i = 0; i < n; i++) {
        const x = 420 + rnd() * (W - 640); if (wr && Math.abs(x - wr.x) < wr.L * 0.58) continue;
        this.decor.push({ x, y: this.floorAt(x) + 3, k, rot: rnd() * 6.28, s: 0.8 + rnd() * 0.6, col: cols[Math.floor(rnd() * cols.length)] });
      }
    };
    addDecor('star', cr.star || 0, ['#ff8a6b', '#ffb86b', '#e86a8a', '#d78bff', '#ff6a4a']);
    addDecor('urchin', cr.urchin || 0, ['#4a3460', '#2a3a6a', '#5a2a3a']);
    addDecor('snail', cr.snail || 0, ['#9a7a50', '#6a5a3a', '#7a6a58']);
    // reefs: more coral heads (static kinds are baked), anemones with clownfish
    const reefCols = this.zone === 'tropical' ? ['#ff8a6b', '#ffb86b', '#d78bff', '#ff9ab0', '#7fd0c0', '#ffd45a', '#6fb2ff'] : ['#ff8a6b', '#e8a080', '#f0c0a0', '#c9a0d0'];
    const extra = this.zone === 'tropical' ? 46 : this.zone === 'coastal' ? 10 : 0;
    for (let i = 0; i < extra; i++) {
      const x = 480 + rnd() * (W - 640);
      this.corals.push({ x, y: this.floorAt(x) + 6, h: 30 + rnd() * 60, col: reefCols[Math.floor(rnd() * reefCols.length)], kind: [0, 3, 5, 6, 5, 1, 2][Math.floor(rnd() * 7)], seed: rnd() * 100 });
    }
    for (let i = 0; i < (cr.anemone || 0); i++) {
      const x = 520 + (i + rnd() * 0.8) * (W - 760) / cr.anemone;
      this.corals.push({ x, y: this.floorAt(x) + 5, h: 44 + rnd() * 26, col: ['#ff9ab0', '#d78bff', '#7fd0c0', '#ffd45a'][i % 4], kind: 4, seed: rnd() * 100, clown: 1 });
    }
    if (this.zone === 'tropical') for (const c of this.corals) if (c.kind === 4) c.clown = 1;
    this.corals.sort((a, b) => b.h - a.h); // tall behind, small in front
    this.coralsLive = this.corals.filter(c => c.kind === 1 || c.kind === 2 || c.kind === 4);
    this.coralsStatic = this.corals.filter(c => !(c.kind === 1 || c.kind === 2 || c.kind === 4));
    // seagrass meadow (coastal): batched blades, swaying
    this.meadow = [];
    if (B.meadow) for (let x = 380; x < W - 120; x += 120 + rnd() * 260) {
      const n = 14 + Math.floor(rnd() * 16), w = 80 + rnd() * 120, bl = [];
      for (let i = 0; i < n; i++) bl.push({ dx: (rnd() - 0.5) * w, h: 26 + rnd() * 52, ph: rnd() * 6.28, c: rnd() < 0.5 ? 0 : 1 });
      this.meadow.push({ x, w, bl });
    }
    // polar: cracks in the floes let thin blades of light through; the gaps get the big shafts
    for (const ic of this.ice) ic.cracks = [...Array(1 + Math.floor(rnd() * 3))].map(() => ({ x: ic.x + ic.w * (0.15 + rnd() * 0.7), a: (rnd() - 0.5) * 0.5 }));
    this.lightRays = [];
    if (this.zone === 'polar') {
      let prev = 0;
      for (const ic of this.ice) {
        if (ic.x - prev > 60) this.lightRays.push({ x: (prev + ic.x) / 2, w: Math.min(220, (ic.x - prev) * 0.7), ph: rnd() * 6, sp: 0.05, k: 1 });
        for (const c of ic.cracks) this.lightRays.push({ x: c.x, w: 18 + rnd() * 16, ph: rnd() * 6, sp: 0.03, k: 0.8, crack: true });
        prev = ic.x + ic.w;
      }
      this.lightRays.push({ x: prev + 300, w: 220, ph: 1, sp: 0.05, k: 1 });
    } else for (const r of this.rays) this.lightRays.push({ x: r.x, w: r.w * 1.7, ph: r.ph, sp: r.sp, k: 1 });
    // static silhouette bounds (tiles that must be painted even far from the floor)
    this._stat = [];
    for (const r of this.roots) this._stat.push([r.x - 340, r.x + 340, -20, r.reach + 40]);
    for (const ic of this.ice) this._stat.push([ic.x - 10, ic.x + ic.w + 10, -20, 170]);
    for (const v of this.vents) this._stat.push([v.x - 90, v.x + 90, v.y - 190, v.y + 30]);
    if (wr) this._stat.push([wr.x - wr.L * 0.8, wr.x + wr.L * 0.8, wr.y - 400, wr.y + 60]);
    // far parallax silhouettes (far space: x' = x·DV_FAR_PZ)
    const span = W * DV_FAR_PZ + 1600, fk = B.far.kind, far = this.farItems = [];
    const fx = () => -700 + rnd() * span, nOf = k => Math.round(span / k);
    if (fk === 'bank') { for (let i = 0; i < nOf(90); i++) far.push({ k: 'tuft', x: fx(), h: 30 + rnd() * 50 }); for (let i = 0; i < nOf(500); i++) far.push({ k: 'log', x: fx(), len: 60 + rnd() * 90, a: (rnd() - 0.5) * 0.6 }); }
    if (fk === 'dunes') { for (let i = 0; i < nOf(70); i++) far.push({ k: 'tuft', x: fx(), h: 14 + rnd() * 26 }); for (let i = 0; i < nOf(900); i++) far.push({ k: 'arch', x: fx(), s: 0.7 + rnd() * 0.5 }); }
    if (fk === 'roots') for (let i = 0; i < nOf(120); i++) far.push({ k: 'root', x: fx(), sp: (rnd() - 0.5) * 120, n: 3 + Math.floor(rnd() * 3), w: 3 + rnd() * 4 });
    if (fk === 'reefwall') { for (let i = 0; i < nOf(55); i++) far.push({ k: 'bommie', x: fx(), r: 14 + rnd() * 30 }); for (let i = 0; i < nOf(160); i++) far.push({ k: 'fan', x: fx(), h: 24 + rnd() * 40 }); for (let i = 0; i < nOf(1100); i++) far.push({ k: 'arch', x: fx(), s: 0.6 + rnd() * 0.4 }); }
    if (fk === 'void') { far.push({ k: 'seamount', x: span * 0.35, w: 520, h: 300 }); far.push({ k: 'arch', x: span * 0.35 + 140, s: 1.3, hi: 1 }); far.push({ k: 'seamount', x: span * 0.8, w: 380, h: 200 }); }
    if (fk === 'icebergs') for (let i = 0; i < nOf(420); i++) far.push({ k: 'berg', x: fx(), w: 70 + rnd() * 140, h: 120 + rnd() * 260, sd: rnd() * 10 });
    if (fk === 'spires') { for (let i = 0; i < nOf(140); i++) far.push({ k: 'spire', x: fx(), w: 16 + rnd() * 30, h: 60 + rnd() * 220 }); for (let i = 0; i < nOf(700); i++) far.push({ k: 'smoker', x: fx(), h: 50 + rnd() * 60 }); }
    // far creatures (live, parallax 0.42) and distant drifting jellies
    this.farLife = [];
    const life = (k, n, s) => { for (let i = 0; i < (n || 0); i++) this.farLife.push({ k, x: rnd() * W * 0.42 + 200, y: 0.22 + rnd() * 0.45, s: s * (0.8 + rnd() * 0.4), dir: rnd() < 0.5 ? -1 : 1, sp: k === 'whale' ? 9 : k === 'manta' ? 16 : 12, ph: rnd() * 6 }); };
    life('whale', cr.whale, 0.9); life('manta', cr.manta, 0.9); life('turtle', cr.turtle, 1); life('seal', cr.seal, 1); life('manta', cr.ray, 0.5);
    this.farJelly = [...Array(cr.jellyFar || 0)].map(() => ({ x: rnd() * W * 0.6, y: 200 + rnd() * D * 0.5, r: 6 + rnd() * 8, ph: rnd() * 6 }));
    // schools (boids)
    const bo = B.boids;
    this.boids = new UWBoids({
      schools: bo.schools, n: Underwater.n(bo.n, 8), cols: [bo.col, ...(bo.alt || [])], size: bo.size, x0: 560, x1: W - 200, rnd, range: 650, speed: 56,
      top: x => Math.max(90, this.iceAt(x) + 50), bottom: x => this.floorAt(x) - 46,
    });
    // crawlers, drifters, glowing things
    const crabCol = { river: '#8a5a3a', coastal: '#e0884a', mangrove: '#d8442a', tropical: '#ff6a4a', ocean: '#b8663a', polar: '#c87060', deep: '#e8e0d8' }[this.zone];
    this.crabs = [...Array(cr.crab || 0)].map(() => ({ x: 480 + rnd() * (W - 700), dir: rnd() < 0.5 ? -1 : 1, sp: 14 + rnd() * 16, t: rnd() * 4, walk: true, s: 0.85 + rnd() * 0.45, legs: rnd() * 6, col: crabCol, big: this.zone === 'mangrove' }));
    this.leaves = [...Array(cr.leafDrift || 0)].map(() => ({ x: 0, y: -1, s: 0.8 + rnd() * 0.5, ph: rnd() * 6, col: ['#b8742a', '#8a4a20', '#c8a040', '#7a6a28'][Math.floor(rnd() * 4)] }));
    this.sargassum = [];
    if (B.sargassum) for (let x = 700; x < W - 200; x += 520 + rnd() * 600) {
      const blobs = [...Array(10 + Math.floor(rnd() * 10))].map(() => [(rnd() - 0.5) * 90, rnd() * 34, 5 + rnd() * 9]);
      this.sargassum.push({ x, y: 14 + rnd() * 20, blobs, ph: rnd() * 6 });
    }
    this.glowers = [];
    const GLOW_HUES = [['#7fe8ff', 190], ['#7fffd0', 160], ['#c890ff', 280], ['#ff90c8', 320]];
    const gl = (k, n) => { for (let i = 0; i < (n || 0); i++) { const x = 600 + rnd() * (W - 800), hu = GLOW_HUES[Math.floor(rnd() * 4)]; this.glowers.push({ k, x, y: 700 + rnd() * Math.max(100, this.floorAt(x) - 800), r: k === 'lantern' ? 3 : 10 + rnd() * 12, ph: rnd() * 6, vx: (rnd() - 0.5) * 16, col: hu[0], hue: hu[1], n: 3 + Math.floor(rnd() * 4) }); } };
    gl('jelly', cr.glowJelly); gl('comb', cr.comb); gl('lantern', cr.lantern);
    // marine snow & foreground
    this.snow = [...Array(140)].map(() => ({ x: rnd(), y: rnd(), k: 0.75 + rnd() * 0.5, s: 0.7 + rnd() * 1.2, ph: rnd() * 6 }));
    this.fore = [];
    if (B.fore.kind !== 'none') for (let x = 520 + rnd() * 300; x < W; x += (560 + rnd() * 620) / B.fore.n) this.fore.push({ x, v: Math.floor(rnd() * 3), s: 0.8 + rnd() * 0.45, flip: rnd() < 0.5 ? -1 : 1, ph: rnd() * 6 });
    this.bokeh = [...Array(7)].map(() => ({ x: rnd(), y: rnd(), r: 14 + rnd() * 26, sp: 8 + rnd() * 10, ph: rnd() * 6 }));
    this._tiles = new Map(); this._tkey = '';
    if (B.caustic) for (let i = 0; i < Underwater.CAUSTIC_FRAMES; i++) Underwater.causticFrame(B.causticCol, i); // ≈1–2 ms each, once
  }

  /* ---------- palette ---------- */
  /** Water colour at world depth y (already lit by the time of day). Biome grade (js/render/biomes.js). */
  waterAt(y, todLight) {
    // Kept fairly bright on purpose: the darkness mask in dive.js does the real darkening, so the
    // lamp and glowing creatures reveal actual colour instead of black.
    return _envMul(Underwater.gradeAt(this.B, Math.max(0, y)), 0.6 + 0.4 * todLight);
  }
  /** 0..1 ambient light reaching depth y (time of day, zone clarity and depth). */
  lightAt(y, todLight) {
    const base = todLight * (this.zone === 'deep' ? 0.42 : 1);
    return _dvClamp(base * Math.exp(-Math.max(0, y) / (1500 * (this.B.clarity || 1))), 0, 1);
  }
  _farFloor(fx) {
    const span = this.W * DV_FAR_PZ + 1600, n = this.farRidge.length, s = _dvClamp((fx + 700) / span * (n - 1), 0, n - 1.001), i = Math.floor(s), u = s - i;
    return this.D * DV_FAR_PZ * (0.72 + 0.32 * (this.farRidge[i] * (1 - u) + this.farRidge[i + 1] * u)) + 90;
  }

  /* ============================================
     DRAWING (ctx in WORLD space unless noted)
     ============================================ */
  /** Screen space: water body graded by depth + far silhouettes. Cached at half resolution (it is hazy
   *  and soft-focus anyway) and re-rendered only when the parallax view drifts past the margin. */
  drawWater(ctx, cam, W, H, todLight) {
    this._todL = todLight;
    const dpr = ctx.getTransform().a || 1, z = cam.z, pz = DV_FAR_PZ, M = 150;
    const rs = dpr; // 1:1 with the screen: an unscaled, opaque blit is the cheapest full-screen layer
    const key = `${W}|${H}|${z.toFixed(3)}|${rs}|${todLight.toFixed(2)}`;
    const ox = -cam.x * pz * z, oy = -cam.y * pz * z;
    let c = this._bg;
    if (!c || c.key !== key || Math.abs(ox - c.ox) > M * 0.9 || Math.abs(oy - c.oy) > M * 0.9 || Math.abs(cam.y - c.cy) > 240) c = this._bg = this._renderBg(c, key, cam, W, H, M, rs, todLight, ox, oy);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(c.cv, Math.round((ox - c.ox - M) * rs), Math.round((oy - c.oy - M) * rs));
    ctx.restore();
  }
  _renderBg(c, key, cam, W, H, M, rs, todLight, ox, oy) {
    if (!c) { const cv = document.createElement('canvas'); c = { cv, x: cv.getContext('2d', { alpha: false }) }; }
    const cw = Math.round((W + 2 * M) * rs), ch = Math.round((H + 2 * M) * rs);
    if (c.cv.width !== cw || c.cv.height !== ch) { c.cv.width = cw; c.cv.height = ch; }
    Object.assign(c, { key, ox, oy, cy: cam.y });
    const x = c.x, z = cam.z, pz = DV_FAR_PZ, B = this.B;
    x.setTransform(rs, 0, 0, rs, M * rs, M * rs);
    const wy = sy => cam.y + (sy - H / 2) / z;
    const g = x.createLinearGradient(0, -M, 0, H + M);
    for (let i = 0; i <= 6; i++) { const sy = -M + (H + 2 * M) * i / 6; g.addColorStop(i / 6, _envCss(this.waterAt(wy(sy), todLight))); }
    x.fillStyle = g; x.fillRect(-M, -M, W + 2 * M, H + 2 * M);
    // far silhouettes
    const X = fx => (fx - cam.x * pz) * z + W / 2, Y = fy => (fy - cam.y * pz) * z + H / 2;
    const fxa = cam.x * pz + (-M - W / 2) / z - 200, fxb = cam.x * pz + (W + M - W / 2) / z + 200;
    const wc = this.waterAt(cam.y + 200, todLight), farA = _envMix(wc, B.far.col, 0.32), farB = _envMix(wc, B.far.col, 0.55);
    for (const [col, off, amp] of [[farA, -40, 1.25], [farB, 30, 1]]) {
      if (B.far.kind === 'void' && off < 0) continue;
      x.fillStyle = _envCss(col); x.beginPath(); x.moveTo(X(fxa), H + M);
      for (let fx = fxa; fx <= fxb + 30; fx += 30) x.lineTo(X(fx), Y(this._farFloor(fx) + off + (B.far.kind === 'void' ? 260 : 0) - Math.sin(fx * 0.013 + off) * 14 * amp));
      x.lineTo(X(fxb + 30), H + M); x.closePath(); x.fill();
    }
    x.fillStyle = _envCss(farB); x.strokeStyle = _envCss(farB); x.lineCap = 'round';
    for (const it of this.farItems) {
      if (it.x < fxa - 300 || it.x > fxb + 300) continue;
      const bx = X(it.x), by = Y(this._farFloor(it.x) + 30);
      switch (it.k) {
        case 'tuft': x.lineWidth = 2.2 * z; x.beginPath(); for (let i = -2; i <= 2; i++) { x.moveTo(bx + i * 3 * z, by + 4); x.quadraticCurveTo(bx + i * 4 * z, by - it.h * 0.5 * z, bx + i * 7 * z, by - it.h * z * (1 - Math.abs(i) * 0.15)); } x.stroke(); break;
        case 'log': x.save(); x.translate(bx, by - 8 * z); x.rotate(it.a); x.lineWidth = 9 * z; x.beginPath(); x.moveTo(-it.len * z / 2, 0); x.lineTo(it.len * z / 2, 0); x.moveTo(it.len * z * 0.2, 0); x.lineTo(it.len * z * 0.35, -22 * z); x.stroke(); x.restore(); break;
        case 'bommie': x.beginPath(); x.ellipse(bx, by - it.r * 0.3 * z, it.r * 1.3 * z, it.r * z, 0, Math.PI, 0); x.fill(); break;
        case 'fan': x.lineWidth = 1.4 * z; x.beginPath(); for (let b = 0; b < 7; b++) { const a = -Math.PI / 2 + (b - 3) * 0.2; x.moveTo(bx, by); x.lineTo(bx + Math.cos(a) * it.h * z, by + Math.sin(a) * it.h * z); } x.stroke(); break;
        case 'arch': { const s = it.s * z, h = 230 * s, w = 260 * s, ay = it.hi ? Y(this._farFloor(it.x) + 230) : by;
          x.fillStyle = _envCss(it.hi ? farA : farB);
          x.beginPath(); x.moveTo(bx - w * 0.6, ay); x.bezierCurveTo(bx - w * 0.62, ay - h * 0.8, bx - w * 0.3, ay - h * 1.05, bx, ay - h); x.bezierCurveTo(bx + w * 0.35, ay - h * 1.02, bx + w * 0.62, ay - h * 0.7, bx + w * 0.6, ay);
          x.lineTo(bx + w * 0.32, ay); x.bezierCurveTo(bx + w * 0.3, ay - h * 0.55, bx - w * 0.28, ay - h * 0.6, bx - w * 0.3, ay); x.closePath(); x.fill(); x.fillStyle = _envCss(farB); break; }
        case 'seamount': { const yb = Y(this._farFloor(it.x) + 260); x.fillStyle = _envCss(farA); x.beginPath(); x.moveTo(bx - it.w * z, yb + 40); x.bezierCurveTo(bx - it.w * 0.5 * z, yb - it.h * 0.9 * z, bx + it.w * 0.2 * z, yb - it.h * 1.1 * z, bx + it.w * z, yb + 40); x.fill(); x.fillStyle = _envCss(farB); break; }
        case 'spire': x.beginPath(); x.moveTo(bx - it.w * z, by + 10); x.lineTo(bx - it.w * 0.25 * z, by - it.h * z); x.lineTo(bx + it.w * 0.15 * z, by - it.h * 0.9 * z); x.lineTo(bx + it.w * z, by + 10); x.fill(); break;
        case 'smoker': { x.beginPath(); x.moveTo(bx - 10 * z, by + 6); x.lineTo(bx - 4 * z, by - it.h * z); x.lineTo(bx + 5 * z, by - it.h * z); x.lineTo(bx + 11 * z, by + 6); x.fill();
          const gg = x.createRadialGradient(bx, by - it.h * z, 0, bx, by - it.h * z, 30 * z); gg.addColorStop(0, 'rgba(255,140,80,0.35)'); gg.addColorStop(1, 'rgba(255,140,80,0)'); x.fillStyle = gg; x.fillRect(bx - 30 * z, by - it.h * z - 30 * z, 60 * z, 60 * z); x.fillStyle = _envCss(farB); break; }
      }
    }
    return c;
  }
  /** Screen space: live far layer — kelp shadows, whales / mantas / turtles, distant jellies. */
  drawFar(ctx, cam, W, H, todLight, t) {
    const dt = this._t != null ? _dvClamp(t - this._t, 0, 0.1) : 0; this._t = t;
    const z = cam.z, B = this.B, wc = this.waterAt(cam.y + 250, todLight);
    const pz = 0.55, sx = x => (x - cam.x * pz) * z + W / 2, sy = y => (y - cam.y * pz) * z + H / 2;
    const span = this.W * pz + 1200, n = this.farRidge.length;
    const ridgeY = i => this.D * (this.farRidge[i] * 0.9) * pz + 120;
    const f2 = B.far2;
    if (f2 === 'kelp' || f2 === 'grass' || f2 === 'reeds' || f2 === 'coral') {
      ctx.strokeStyle = _envCss(_envMix(wc, B.far.col, 0.62), 0.6); ctx.lineCap = 'round';
      for (const k of this.farKelp) {
        const x = -400 + k.x * span, X = sx(x); if (X < -80 || X > W + 80) continue;
        const i = Math.round((x + 600) / span * (n - 1)), by = ridgeY(_dvClamp(i, 0, n - 1)) + 40, h = this.D * k.h * pz * (f2 === 'kelp' ? 1 : 0.35);
        const sw = Math.sin(t * 0.5 + k.ph) * 10;
        ctx.lineWidth = k.w * z; ctx.beginPath(); ctx.moveTo(X, sy(by));
        ctx.bezierCurveTo(sx(x + 10), sy(by - h * 0.4), sx(x - 10 + sw), sy(by - h * 0.7), sx(x + sw), sy(by - h)); ctx.stroke();
      }
    }
    // things hanging from the surface far away (icebergs, mangrove roots): anchored to the real surface line
    if (B.far.kind === 'icebergs' || B.far.kind === 'roots') {
      const fz = DV_FAR_PZ, X = fx => (fx - cam.x * fz) * z + W / 2, top = (0 - cam.y) * z + H / 2 - 6;
      const fxa = cam.x * fz - W / 2 / z - 300, fxb = cam.x * fz + W / 2 / z + 300;
      if (top < H + 20) {
        if (B.far.kind === 'icebergs') { ctx.fillStyle = _envCss(_envMix(wc, '#e6f6ff', 0.4), 0.75); ctx.beginPath(); }
        else { ctx.strokeStyle = _envCss(_envMix(wc, B.far.col, 0.55), 0.85); ctx.lineCap = 'round'; }
        for (const it of this.farItems) {
          if (it.x < fxa || it.x > fxb) continue;
          const bx = X(it.x);
          if (it.k === 'berg') { const w = it.w * z, h = it.h * z;
            ctx.moveTo(bx - w, top); ctx.lineTo(bx - w * 0.8, top + h * 0.45); ctx.lineTo(bx - w * 0.35, top + h * (0.8 + 0.1 * Math.sin(it.sd))); ctx.lineTo(bx + w * 0.1, top + h); ctx.lineTo(bx + w * 0.55, top + h * 0.6); ctx.lineTo(bx + w * 0.9, top + h * 0.3); ctx.lineTo(bx + w, top); ctx.closePath(); }
          else if (it.k === 'root') { const by = (this._farFloor(it.x) + 30 - cam.y * fz) * z + H / 2; ctx.lineWidth = it.w * z; ctx.beginPath();
            for (let i = 0; i < it.n; i++) { const sp = it.sp * (0.4 + i * 0.35); ctx.moveTo(bx, top); ctx.bezierCurveTo(bx + sp * 0.2 * z, top + (by - top) * 0.3, bx + sp * 0.8 * z, top + (by - top) * 0.6, bx + sp * z, by + 6); } ctx.stroke(); }
        }
        if (B.far.kind === 'icebergs') ctx.fill();
      }
    }
    // big creatures far away (parallax 0.42), very slow
    const lz = 0.42, lspan = this.W * lz + 600;
    const lifeCol = _envCss(_envMix(wc, '#06121e', 0.3), 0.5);
    for (const c of this.farLife) {
      c.x += c.dir * c.sp * dt; c.ph += dt;
      if (c.x > lspan) c.x = -300; else if (c.x < -300) c.x = lspan;
      const X = (c.x - cam.x * lz) * z + W / 2, Y = (this.D * c.y - cam.y) * lz * z + H / 2 + Math.sin(c.ph * 0.3) * 8;
      if (X < -400 || X > W + 400 || Y < -200 || Y > H + 200) continue;
      const fl = Math.sin(c.ph * (c.k === 'turtle' ? 1.1 : c.k === 'seal' ? 2 : 0.7));
      Underwater[c.k](ctx, X, Y, c.s * z * 0.8, c.dir, fl, lifeCol);
    }
    // distant drifting jellies (decoration; the stinging ones live in dive.js)
    if (this.farJelly.length) {
      const jz = 0.6, jc = _envCss(_envMix(wc, '#e8d0ff', 0.35));
      for (const j of this.farJelly) {
        j.ph += dt; j.y -= Math.max(0, Math.sin(j.ph * 1.5)) * 6 * dt - 2 * dt;
        const X = (j.x - cam.x * jz) * z + W / 2, Y = (j.y - cam.y * jz) * z + H / 2;
        if (X < -40 || X > W + 40 || Y < -60 || Y > H + 60) continue;
        Underwater.jelly(ctx, X, Y, j.r * z, j.ph, jc, 0.35);
      }
    }
  }
  /** God rays from the surface (or through polar cracks), fading with depth. World space. */
  drawRays(ctx, cam, H, todLight, t, x0, x1) {
    const B = this.B, a0 = 0.2 * B.rays * todLight * _dvClamp(1 - (cam.y - 250) / 1900, 0, 1);
    if (a0 < 0.035) return; // invisible: skip the (large, additive) beams entirely
    const len = this.zone === 'ocean' ? 1900 : this.zone === 'deep' ? 900 : 1300;
    if (!this._rayTint) { // tint the white beam once into a cached sprite
      const spr = Underwater.ray(), c = document.createElement('canvas'); c.width = spr.width; c.height = spr.height;
      const x = c.getContext('2d'); x.drawImage(spr, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = B.rayCol; x.fillRect(0, 0, c.width, c.height);
      this._rayTint = c;
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lean = 0.3;
    for (const r of this.lightRays) {
      const sx = r.x + Math.sin(t * r.sp + r.ph) * (r.crack ? 6 : 40);
      if (sx + len * lean + r.w < x0 || sx - r.w > x1) continue;
      ctx.globalAlpha = a0 * r.k * (0.55 + 0.45 * Math.sin(t * 0.21 + r.ph));
      const top = r.crack ? this.iceAt(r.x) - 6 : -4;
      ctx.save(); ctx.translate(sx, top); ctx.transform(1, 0, lean, 1, 0, 0);
      ctx.drawImage(this._rayTint, -r.w / 2, 0, r.w, r.crack ? len * 0.55 : len);
      ctx.restore();
    }
    ctx.restore();
  }
  /** Sky, far shore and the boat above the surface; the bright underside of the surface. World space. */
  drawSurface(ctx, cam, t, tod, x0, x1) {
    const s = FISH_SKY_TOD[this.zone === 'deep' ? 'night' : tod] || FISH_SKY_TOD.noon;
    const top = -900;
    if (cam.y - 2000 < 0) {
      // V5-V: the sky above the dive boat follows the shared time-of-day palette (cached per palette step)
      const A = this.zone !== 'deep' && typeof Atmos !== 'undefined' ? Atmos.palette() : null, sk = A ? A.sky : null;
      const gk = A ? A.key : 'tod:' + tod;
      if (this._skyGK !== gk) {
        this._skyGK = gk; const g = this._skyG = ctx.createLinearGradient(0, top, 0, 0);
        g.addColorStop(0, sk ? _envCss(sk.top) : s.top); g.addColorStop(0.6, sk ? _envCss(sk.mid) : s.mid); g.addColorStop(1, sk ? _envCss(sk.hor) : s.hor);
        this._shoreC = _envCss(_envMix(sk ? sk.hor : s.hor, A && A.night > 0.5 ? '#050a18' : '#1d3a3a', 0.45));
      }
      ctx.fillStyle = this._skyG; ctx.fillRect(x0 - 20, top - 400, x1 - x0 + 40, 400 - top);
      ctx.fillStyle = this._shoreC;
      ctx.beginPath(); ctx.moveTo(x0 - 20, 0);
      for (let x = Math.floor((x0 - 20) / 40) * 40; x <= x1 + 40; x += 40) ctx.lineTo(x, -18 - 26 * (0.5 + 0.5 * Math.sin(x * 0.0023 + 1) * Math.sin(x * 0.0061)));
      ctx.lineTo(x1 + 40, 0); ctx.fill();
      const bx = this.boatX, by = this._wave(bx, t) - 2, tilt = Math.sin(t * 0.9) * 0.03;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(tilt);
      ctx.fillStyle = '#7a4a30'; ctx.strokeStyle = '#3e2618'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-86, -22); ctx.quadraticCurveTo(-80, 14, -40, 18); ctx.lineTo(48, 18); ctx.quadraticCurveTo(84, 14, 92, -24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8806a'; ctx.fillRect(-82, -18, 172, 7);
      ctx.fillStyle = '#fff4dc'; ctx.strokeStyle = '#3e2618'; ctx.lineWidth = 1.5; ctx.fillRect(-30, -52, 40, 30); ctx.strokeRect(-30, -52, 40, 30);
      ctx.fillStyle = '#5ea7b2'; ctx.fillRect(-24, -46, 12, 10);
      ctx.strokeStyle = '#3e2618'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(30, -22); ctx.lineTo(30, -110); ctx.stroke();
      ctx.fillStyle = '#ff8a6b'; ctx.beginPath(); ctx.moveTo(32, -108); ctx.lineTo(58, -100); ctx.lineTo(32, -92); ctx.fill();
      ctx.strokeStyle = 'rgba(200,170,120,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(70, 10);
      ctx.quadraticCurveTo(80 + Math.sin(t) * 6, 160, 64, 320); ctx.stroke();
      ctx.restore();
    }
    // water surface line + bright underside (ice floes are baked into the terrain tiles)
    ctx.save();
    ctx.beginPath();
    for (let x = Math.floor((x0 - 20) / 16) * 16; x <= x1 + 20; x += 16) { const y = this._wave(x, t); x === Math.floor((x0 - 20) / 16) * 16 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.strokeStyle = 'rgba(235,250,255,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    if (this._ugK !== s.light) { this._ugK = s.light; this._ug = ctx.createLinearGradient(0, 0, 0, 90); this._ug.addColorStop(0, `rgba(230,250,255,${0.3 * s.light})`); this._ug.addColorStop(1, 'rgba(230,250,255,0)'); }
    if (cam.y < 900) { ctx.fillStyle = this._ug; ctx.fillRect(x0 - 20, 0, x1 - x0 + 40, 90); }
    ctx.restore();
  }
  _wave(x, t) { return Math.sin(x * 0.018 + t * 1.3) * 3 + Math.sin(x * 0.043 - t * 0.9) * 1.6; }
  waveY(x, t) { return this._wave(x, t); }

  /* ---------- static layer: cached terrain tiles ---------- */
  /** Rocks are baked into the terrain tiles (drawTerrain). Kept for the draw-order API. */
  drawRocks() {}
  /** Terrain, rocks, sand life, static corals, roots, ice, the wreck: cached tiles drawn 1:1 in device
   *  pixels (snapped, so no resampling); then live caustics on the seabed and rock tops. */
  drawTerrain(ctx, light, x0, x1) {
    const m = ctx.getTransform(), sc = m.a, cv = ctx.canvas;
    const todL = this._todL != null ? this._todL : 1;
    const key = `${sc.toFixed(4)}|${Math.round(todL * 20)}`;
    if (key !== this._tkey) { this._tkey = key; this._tiles = new Map(); this._tLight = todL; }
    const T = DV_TILE;
    const wx0 = -m.e / sc, wx1 = (cv.width - m.e) / sc, wy0 = -m.f / sc, wy1 = (cv.height - m.f) / sc;
    const tx0 = Math.floor(wx0 / T), tx1 = Math.floor(wx1 / T), ty0 = Math.floor(wy0 / T), ty1 = Math.floor(wy1 / T);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dX = wx => Math.round(wx * sc + m.e), dY = wy => Math.round(wy * sc + m.f);
    const perFrame = Math.max(1, Math.floor(DV_TILE_BUDGET / Math.pow(T * sc, 2))); // tiles we may paint this frame (by pixel area)
    let solidG = null, budget = this._tiles.size ? perFrame : 99; // the very first frame paints everything
    const solid = () => { if (!solidG) { solidG = ctx.createLinearGradient(0, dY(0), 0, dY(this.D + 900)); this._bodyStops(solidG); } return solidG; };
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (tx * T > this.W + 200 || (tx + 1) * T < -200) continue;
      const kind = this._tileKind(tx, ty);
      if (kind === 0) continue;
      const X0 = dX(tx * T), Y0 = dY(ty * T), X1 = dX((tx + 1) * T) + 1, Y1 = dY((ty + 1) * T) + 1;
      if (kind === 2) { ctx.fillStyle = solid(); ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0); continue; }
      const k = tx + ',' + ty; let tile = this._tiles.get(k);
      if (tile) { this._tiles.delete(k); this._tiles.set(k, tile); }
      else if (budget-- > 0) tile = this._addTile(k, tx, ty, sc);
      if (tile) { ctx.drawImage(tile, X0, Y0); continue; } // unscaled (1px overlap with the neighbour hides the rounding seam)
      // over this frame's paint budget (e.g. after a teleport): plain ground for a frame or two
      ctx.save(); ctx.beginPath(); ctx.rect(X0, Y0, X1 - X0, Y1 - Y0); ctx.clip(); ctx.beginPath();
      for (let x = tx * T - this.step; x <= (tx + 1) * T + this.step; x += this.step) ctx.lineTo(dX(x), dY(this.floorAt(x)));
      ctx.lineTo(X1 + 2, Y1 + 2); ctx.lineTo(X0 - 2, Y1 + 2); ctx.closePath(); ctx.fillStyle = solid(); ctx.fill(); ctx.restore();
    }
    // prefetch: at most one tile of the ring just outside the view per frame
    budget = budget === perFrame ? 1 : 0; // only when no visible tile needed painting
    for (let ty = ty0 - 1; ty <= ty1 + 1 && budget > 0; ty++) for (let tx = tx0 - 1; tx <= tx1 + 1 && budget > 0; tx++) {
      if (ty >= ty0 && ty <= ty1 && tx >= tx0 && tx <= tx1) continue;
      const k = tx + ',' + ty; if (this._tiles.has(k) || tx * T > this.W + 200 || (tx + 1) * T < -200 || this._tileKind(tx, ty) !== 1) continue;
      this._addTile(k, tx, ty, sc); budget--;
    }
    ctx.restore();
    this._drawCaustics(ctx, wx0, wx1, wy0, wy1);
  }
  _addTile(k, tx, ty, sc) {
    const tile = this._renderTile(tx, ty, sc); this._tiles.set(k, tile);
    if (this._tiles.size > DV_TILE_CAP) this._tiles.delete(this._tiles.keys().next().value);
    return tile;
  }
  /** 0 empty water, 1 painted tile, 2 solid ground (flat gradient fill). */
  _tileKind(tx, ty) {
    const T = DV_TILE, X0 = tx * T, X1 = X0 + T, Y0 = ty * T, Y1 = Y0 + T;
    let minF = 1e9, maxF = -1e9;
    for (let x = Math.max(0, X0 - 140); x <= X1 + 140; x += this.step) { const f = this.floorAt(x); if (f < minF) minF = f; if (f > maxF) maxF = f; }
    for (const s of this._stat) if (s[0] < X1 && s[1] > X0 && s[2] < Y1 && s[3] > Y0) return 1;
    if (Y1 < minF - 230) return 0;
    if (Y0 > maxF + 150) return 2;
    return 1;
  }
  _bodyCol(y, lk) {
    const B = this.B, u = _dvClamp(y / 1700, 0, 1);
    return _envMul(_envMix(_envMix(B.bed.tone[0], B.bed.tone[1], 0.45 + 0.4 * _dvClamp((y - 300) / 2500, 0, 1)), Underwater.gradeAt(B, y), B.floorTint * u * 0.85), lk * (1 - 0.25 * u));
  }
  _bodyStops(g) {
    const lk = 0.62 + 0.38 * (this._tLight ?? 1), D = this.D + 900;
    for (let i = 0; i <= 8; i++) { const y = D * i / 8; g.addColorStop(i / 8, _envCss(_envMul(this._bodyCol(y + 120, lk), 0.9))); }
  }
  _renderTile(tx, ty, sc) {
    const T = DV_TILE, px = Math.max(8, Math.ceil(T * sc) + 1);
    const c = document.createElement('canvas'); c.width = c.height = px;
    const x = c.getContext('2d');
    x.setTransform(sc, 0, 0, sc, -tx * T * sc, -ty * T * sc);
    this._paintStatic(x, tx * T - 2, (tx + 1) * T + 4, ty * T - 2, (ty + 1) * T + 4);
    return c;
  }
  /** Paints every static thing intersecting the world rect into x (world coordinates). */
  _paintStatic(x, X0, X1, Y0, Y1) {
    const B = this.B, lk = 0.62 + 0.38 * (this._tLight ?? 1), zone = this.zone;
    const tint = (col, y, k = 1) => _envMix(_envMul(col, lk), Underwater.gradeAt(B, y), Math.min(0.75, B.floorTint * k * _dvClamp(y / 1500, 0.1, 1)));
    const hit = (a, b, c, d) => a < X1 && b > X0 && c < Y1 && d > Y0;
    x.lineCap = 'round'; x.lineJoin = 'round';
    // mangrove prop roots go into the mud: draw before the ground
    for (const r of this.roots) if (hit(r.x - 340, r.x + 340, -20, r.reach + 40)) this._paintRoot(x, r, tint);
    // rocks (half sunk into the ground)
    for (const r of this.rocks) {
      if (!hit(r.x - r.r * 1.4, r.x + r.r * 1.4, r.y - r.r * 1.2, r.y + r.r)) continue;
      const base = _envMix(B.rock, '#2a3a44', r.tone * 0.3), col = tint(base, r.y, 0.8);
      const cap = zone === 'polar' ? `rgba(235,248,255,${0.75 * lk})` : zone === 'deep' ? null : r.moss > 0.45 ? _envCss(tint(zone === 'tropical' || zone === 'coastal' ? '#7a9a5a' : this.env.plant[0], r.y), 0.75) : null;
      Underwater.rock(x, r, col, { cap, barnacles: zone === 'ocean' || zone === 'coastal' || zone === 'mangrove' ? _envCss(tint('#d8d0c0', r.y), 0.7) : null });
    }
    // the wreck's hull is buried: paint it before the ground (its sand drift goes on top afterwards)
    const wrHit = this.wreck && hit(this.wreck.x - this.wreck.L * 0.8, this.wreck.x + this.wreck.L * 0.8, this.wreck.y - 400, this.wreck.y + 60);
    if (wrHit) this._paintWreck(x, this.wreck, tint);
    // the ground body
    const i0 = Math.max(0, Math.floor((X0 - 40) / this.step)), i1 = Math.min(this.floor.length - 1, Math.ceil((X1 + 40) / this.step));
    const path = new Path2D(); path.moveTo(i0 * this.step, this.floor[i0]);
    for (let i = i0 + 1; i <= i1; i++) path.lineTo(i * this.step, this.floor[i]);
    let minF = 1e9; for (let i = i0; i <= i1; i++) minF = Math.min(minF, this.floor[i]);
    if (Y1 > minF - 30) {
      const body = new Path2D(path); body.lineTo(i1 * this.step, Y1 + 400); body.lineTo(i0 * this.step, Y1 + 400); body.closePath();
      const g = x.createLinearGradient(0, 0, 0, this.D + 900); this._bodyStops(g);
      x.fillStyle = g; x.fill(body);
      // topsoil: lighter layers following the floor line (strokes are seamless across tiles)
      const tg = x.createLinearGradient(0, 0, 0, this.D + 900);
      for (let i = 0; i <= 8; i++) { const y = (this.D + 900) * i / 8; tg.addColorStop(i / 8, _envCss(tint(B.bed.tone[0], y, 0.9))); }
      x.save(); x.clip(body);
      x.strokeStyle = tg;
      for (const [a, w] of [[0.22, 110], [0.28, 70], [0.35, 40], [0.5, 18]]) { x.globalAlpha = a; x.lineWidth = w; x.stroke(path); }
      x.globalAlpha = 1; x.restore();
      x.strokeStyle = zone === 'polar' ? `rgba(240,250,255,${0.6 * lk})` : _envCss(_envMix(tint(B.bed.tone[0], minF), '#ffffff', 0.3), 0.6); x.lineWidth = 3;
      x.save(); x.translate(0, 1.5); x.stroke(path); x.restore();
      this._paintBed(x, i0, i1, Y0, Y1, tint, lk);
    }
    // sand life and static coral
    for (const d of this.decor) if (hit(d.x - 20, d.x + 20, d.y - 24, d.y + 10)) this._paintDecor(x, d, tint, lk);
    for (const c of this.coralsStatic) if (hit(c.x - c.h * 1.2, c.x + c.h * 1.2, c.y - c.h * 1.3, c.y + 10)) this._paintCoral(x, c);
    for (const v of this.vents) if (hit(v.x - 90, v.x + 90, v.y - 190, v.y + 30)) this._paintVent(x, v);
    if (wrHit) this._paintWreckSand(x, this.wreck, tint);
    for (const ic of this.ice) if (hit(ic.x - 10, ic.x + ic.w + 10, -20, 170)) this._paintIce(x, ic);
  }
  _paintBed(x, i0, i1, Y0, Y1, tint, lk) {
    const B = this.B, bed = B.bed, st = this.step;
    const H = i => (Math.imul(i + 7919, 2654435761) >>> 0);
    const ripL = new Path2D(), ripD = new Path2D();
    for (let i = i0; i <= i1; i++) {
      const h = H(i), fx = i * st, fy = this.floor[i];
      if (fy < Y0 - 70 || fy > Y1 + 70) continue;
      if (bed.ripples && (h >>> 3) % 3 === 0) { // sand ripples
        for (let r = 0; r < 3; r++) { const yy = fy + 9 + r * 13 + (h >>> (9 + r)) % 5, xx = fx + ((h >>> (5 + r)) % 12);
          ripD.moveTo(xx - 11, yy + 1.5); ripD.quadraticCurveTo(xx, yy - 3, xx + 11, yy + 1.5); ripL.moveTo(xx - 10, yy - 0.5); ripL.quadraticCurveTo(xx, yy - 5, xx + 10, yy - 0.5); }
      }
      if (bed.gravel && (h >>> 11) % 3 < 2 * bed.gravel) {
        x.fillStyle = _envCss(tint(((h >>> 4) & 1) ? '#d8cfc0' : '#3a362e', fy), 0.5);
        for (let g = 0; g < 3; g++) { x.beginPath(); x.arc(fx + ((h >>> (g * 4)) % st), fy + 6 + ((h >>> (g * 3 + 7)) % 46), 0.9 + ((h >>> g) % 3) * 0.5, 0, Math.PI * 2); x.fill(); }
      }
      if (bed.pebbles && (h % 9) < 3 * bed.pebbles) { // rounded pebbles sitting on top
        const pc = ['#9a9488', '#b8a07a', '#6f7a80', '#d8ccb0', '#8a6a50'][(h >>> 13) % 5], r = 3 + (h >>> 17) % 5, px = fx + (h >>> 6) % st, py = fy + 2 + (h >>> 20) % 6;
        const c = tint(pc, fy, 0.8);
        x.fillStyle = _envCss(_envMul(c, 0.45), 0.6); x.beginPath(); x.ellipse(px + 1, py + r * 0.45, r * 1.25, r * 0.45, 0, 0, Math.PI * 2); x.fill();
        x.fillStyle = _envCss(c); x.beginPath(); x.ellipse(px, py, r * 1.2, r * 0.75, ((h >>> 3) % 7 - 3) * 0.06, 0, Math.PI * 2); x.fill();
        x.fillStyle = _envCss(_envMix(c, '#ffffff', 0.35), 0.7); x.beginPath(); x.ellipse(px - r * 0.3, py - r * 0.35, r * 0.6, r * 0.25, 0, 0, Math.PI * 2); x.fill();
      }
      if (bed.leaves && (h >>> 5) % 10 < 2.2 * bed.leaves) {
        const lc = ['#b8742a', '#8a4a20', '#c8a040', '#6a5a20', '#a05a28'][(h >>> 15) % 5];
        Underwater.leaf(x, fx + (h >>> 9) % st, fy + 2 + (h >>> 22) % 5, ((h >>> 2) % 13 - 6) * 0.08, 0.8 + ((h >>> 12) % 5) * 0.12, _envCss(tint(lc, fy, 0.7)));
      }
      if (bed.mud && (h >>> 7) % 5 === 0) {
        x.fillStyle = _envCss(tint('#1e160c', fy), 0.35); x.beginPath(); x.ellipse(fx + (h >>> 4) % st, fy + 14 + (h >>> 14) % 30, 10 + (h >>> 3) % 14, 3 + (h >>> 9) % 3, 0, 0, Math.PI * 2); x.fill();
        if ((h >>> 19) % 3 === 0) { x.fillStyle = _envCss(tint('#0e0a06', fy), 0.75); x.beginPath(); x.ellipse(fx + 6, fy + 3, 3.2, 1.6, 0, 0, Math.PI * 2); x.fill(); } // burrow
      }
      if (bed.frost && (h >>> 6) % 3 === 0) { x.fillStyle = `rgba(240,250,255,${0.55 * lk})`; x.beginPath(); x.ellipse(fx + (h >>> 8) % st, fy + 2, 8 + (h >>> 12) % 16, 2.4, 0, 0, Math.PI * 2); x.fill(); }
      if (bed.rubble && (h >>> 10) % 6 === 0) { x.strokeStyle = _envCss(tint('#f0e4d0', fy, 0.6), 0.8); x.lineWidth = 2.2; x.beginPath(); const rx = fx + (h >>> 4) % st, ry = fy + 4; x.moveTo(rx - 5, ry); x.lineTo(rx + 4, ry - 2); x.moveTo(rx, ry - 1); x.lineTo(rx + 2, ry - 5); x.stroke(); }
      if (bed.shells && (h >>> 14) % 14 === 0) Underwater.shell(x, { x: fx + (h >>> 3) % st, y: fy + 3, rot: (h % 7) - 3, s: 0.6 + ((h >>> 5) % 4) * 0.12 }, lk);
    }
    if (bed.ripples) {
      x.lineWidth = 1.6; x.strokeStyle = _envCss(_envMul(tint(bed.tone[1], 900), 0.7), 0.45); x.stroke(ripD);
      x.strokeStyle = _envCss(_envMix(tint(bed.tone[0], 600), '#ffffff', 0.3), 0.4); x.stroke(ripL);
    }
  }
  _paintDecor(x, d, tint, lk) {
    if (d.k === 'star') Underwater.star(x, d, _envCss(tint(d.col, d.y, 0.5)));
    else if (d.k === 'shell') Underwater.shell(x, d, lk);
    else if (d.k === 'urchin') Underwater.urchin(x, d, lk, ['#4a3460', '#2a3a6a', '#5a2a3a'].includes(d.col) ? d.col : '#4a3460');
    else if (d.k === 'snail') {
      x.save(); x.translate(d.x, d.y - 1); x.scale(d.s * 0.8, d.s * 0.8);
      x.fillStyle = _envCss(tint('#c8b890', d.y)); x.beginPath(); x.ellipse(2, 0, 9, 2.4, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = _envCss(tint(d.col, d.y)); x.beginPath(); x.arc(0, -5, 6, 0, Math.PI * 2); x.fill();
      x.strokeStyle = _envCss(_envMul(tint(d.col, d.y), 0.6)); x.lineWidth = 1.2; x.beginPath(); x.arc(0, -5, 3.4, 0.5, 5.5); x.stroke();
      x.restore();
    } else {
      x.fillStyle = _envCss(tint('#8a8478', d.y)); x.beginPath(); x.ellipse(d.x, d.y - 1, 6, 3.5, 0.2, 0, Math.PI * 2); x.fill();
      x.fillStyle = _envCss(tint('#a09a8c', d.y)); x.beginPath(); x.ellipse(d.x + 8, d.y, 4, 2.5, -0.2, 0, Math.PI * 2); x.fill();
    }
  }
  _coralCols(c, light) {
    const vivid = this.zone === 'tropical' ? 0.12 : 0.24;
    const base = _envMix(_envMul(c.col, 0.6 + 0.4 * light), Underwater.gradeAt(this.B, c.y), vivid * _dvClamp(c.y / 900, 0.3, 1.4));
    return { base, col: _envCss(base), lite: _envCss(_envMix(base, '#ffffff', 0.28)), dark: _envCss(_envMul(base, 0.66)) };
  }
  _paintCoral(x, c) {
    const { base, col, lite, dark } = this._coralCols(c, this._tLight ?? 1), h = c.h;
    x.fillStyle = col;
    if (c.kind === 0) { // brain coral
      const g = x.createRadialGradient(c.x - h * 0.3, c.y - h * 0.5, 2, c.x, c.y - h * 0.2, h);
      g.addColorStop(0, lite); g.addColorStop(1, dark);
      x.fillStyle = g; x.beginPath(); x.ellipse(c.x, c.y, h * 0.85, h * 0.6, 0, Math.PI, 0); x.fill();
      x.strokeStyle = _envCss(_envMul(base, 0.6), 0.6); x.lineWidth = 1.6;
      for (let i = 1; i < 4; i++) { x.beginPath(); x.ellipse(c.x, c.y, h * 0.85 * i / 4, h * 0.6 * i / 4, 0, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); }
    } else if (c.kind === 3) { // tube sponges
      for (let i = 0; i < 3; i++) {
        const tx = c.x + (i - 1) * h * 0.22, th = h * (0.5 + ((i * 37 + c.seed) % 10) / 20), tw = h * 0.1;
        const g = x.createLinearGradient(tx - tw, 0, tx + tw, 0); g.addColorStop(0, dark); g.addColorStop(0.4, lite); g.addColorStop(1, dark);
        x.fillStyle = g; x.beginPath(); x.moveTo(tx - tw, c.y); x.lineTo(tx - tw * 1.2, c.y - th); x.lineTo(tx + tw * 1.2, c.y - th); x.lineTo(tx + tw, c.y); x.fill();
        x.fillStyle = _envCss(_envMul(base, 0.42)); x.beginPath(); x.ellipse(tx, c.y - th, tw * 1.2, tw * 0.45, 0, 0, Math.PI * 2); x.fill();
      }
    } else if (c.kind === 5) { // table coral on a short stalk
      x.fillStyle = dark; x.fillRect(c.x - h * 0.07, c.y - h * 0.55, h * 0.14, h * 0.55);
      const g = x.createLinearGradient(0, c.y - h * 0.75, 0, c.y - h * 0.5); g.addColorStop(0, lite); g.addColorStop(1, dark);
      x.fillStyle = g; x.beginPath(); x.ellipse(c.x, c.y - h * 0.6, h * 0.95, h * 0.14, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = _envCss(_envMix(base, '#ffffff', 0.4), 0.6); for (let i = -3; i <= 3; i++) { x.beginPath(); x.arc(c.x + i * h * 0.24, c.y - h * 0.68, 1.6, 0, Math.PI * 2); x.fill(); }
    } else { // finger / pillar coral
      for (let i = 0; i < 5; i++) {
        const fx = c.x + (i - 2) * h * 0.16, fh = h * (0.45 + ((i * 53 + c.seed) % 10) / 18), fw = h * 0.075;
        x.fillStyle = i % 2 ? col : lite; x.beginPath(); x.moveTo(fx - fw, c.y); x.lineTo(fx - fw, c.y - fh); x.arc(fx, c.y - fh, fw, Math.PI, 0); x.lineTo(fx + fw, c.y); x.fill();
      }
    }
  }
  _paintRoot(x, r, tint) {
    const col = tint('#4a3626', 300, 0.5), lite = _envMix(col, '#c8b090', 0.25);
    for (const l of r.legs) {
      const p = new Path2D(); p.moveTo(r.x + l.dx * 0.3, -6); p.bezierCurveTo(r.x + l.dx, l.end * 0.25, r.x + l.dx + l.sp, l.end * 0.6, r.x + l.dx + l.sp * 1.2, l.end + 12);
      x.strokeStyle = _envCss(_envMul(col, 0.7)); x.lineWidth = l.w + 2.5; x.stroke(p);
      x.strokeStyle = _envCss(col); x.lineWidth = l.w; x.stroke(p);
      x.strokeStyle = _envCss(lite, 0.6); x.lineWidth = Math.max(1, l.w * 0.3); x.save(); x.translate(-l.w * 0.25, 0); x.stroke(p); x.restore();
    }
    // oysters & algae fringe just under the surface
    x.fillStyle = _envCss(tint('#c8c0ac', 80), 0.6);
    for (let i = 0; i < r.legs.length; i += 2) { const l = r.legs[i], bx = r.x + l.dx * 0.5 + l.sp * 0.03; for (let k = 0; k < 2; k++) { x.beginPath(); x.ellipse(bx + (k ? 2 : -2), 34 + k * 14 + i * 5, 3.4, 2, 0.4, 0, Math.PI * 2); x.fill(); } }
    x.strokeStyle = _envCss(tint('#5a7a3a', 120), 0.7); x.lineWidth = 1.2; x.beginPath();
    for (let i = 0; i < r.legs.length; i++) { const l = r.legs[i], bx = r.x + l.dx * 0.6; for (let k = 0; k < 6; k++) { const yy = 20 + k * 9; x.moveTo(bx + k - 3, yy); x.quadraticCurveTo(bx + k + 2, yy + 10, bx + k - 1, yy + 22); } }
    x.stroke();
  }
  _paintVent(x, v) {
    const g = x.createLinearGradient(v.x - 40, 0, v.x + 40, 0);
    g.addColorStop(0, '#16121a'); g.addColorStop(0.45, '#4a3a36'); g.addColorStop(1, '#100d10');
    x.fillStyle = g; x.beginPath(); x.moveTo(v.x - 56, v.y + 12); x.lineTo(v.x - 22, v.y - 80); x.lineTo(v.x - 12, v.y - 122); x.lineTo(v.x + 12, v.y - 120); x.lineTo(v.x + 20, v.y - 84); x.lineTo(v.x + 30, v.y - 70); x.lineTo(v.x + 34, v.y - 92); x.lineTo(v.x + 44, v.y - 90); x.lineTo(v.x + 60, v.y + 12); x.fill();
    x.strokeStyle = 'rgba(120,90,70,0.5)'; x.lineWidth = 2; x.beginPath();
    for (let i = 0; i < 6; i++) { const yy = v.y - 10 - i * 18, w = 40 - i * 5; x.moveTo(v.x - w, yy); x.quadraticCurveTo(v.x, yy - 5, v.x + w * 0.9, yy); } x.stroke();
    x.fillStyle = 'rgba(230,220,170,0.55)'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(v.x - 50 + i * 12, v.y + 6 - (i % 3) * 3, 8, 3, 0, 0, Math.PI * 2); x.fill(); } // bacterial mats
    x.fillStyle = 'rgba(255,140,80,0.85)'; x.beginPath(); x.ellipse(v.x + 1, v.y - 121, 10, 3.5, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(v.x + 39, v.y - 91, 5, 2, 0, 0, Math.PI * 2); x.fill();
  }
  _paintIce(x, ic) {
    const P = ic.pts, path = new Path2D(); path.moveTo(ic.x, -10);
    for (const [px, py] of P) path.lineTo(px, py); path.lineTo(ic.x + ic.w, -10); path.closePath();
    const g = x.createLinearGradient(0, -8, 0, 150);
    g.addColorStop(0, 'rgba(236,250,255,0.97)'); g.addColorStop(0.45, 'rgba(170,222,240,0.92)'); g.addColorStop(1, 'rgba(90,160,200,0.85)');
    x.fillStyle = g; x.fill(path);
    x.save(); x.clip(path);
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 6; // layered ice bands
    for (let k = 0; k < 4; k++) { x.beginPath(); for (let u = 0; u <= 1.0001; u += 0.1) { const px = ic.x + ic.w * u, py = 14 + k * 26 + Math.sin(u * 9 + k) * 6; u ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 10; k++) { x.beginPath(); x.arc(ic.x + ((k * 97) % ic.w), 20 + ((k * 53) % 70), 1.5 + (k % 3), 0, Math.PI * 2); x.fill(); }
    for (const c of ic.cracks || []) { // cracks glowing with sunlight
      x.beginPath(); x.moveTo(c.x, -10);
      let cx = c.x, cy = -10; while (cy < 150) { cx += Math.sin(cy * 0.13 + c.x) * 6 + c.a * 10; cy += 14; x.lineTo(cx, cy); }
      x.strokeStyle = 'rgba(255,255,230,0.3)'; x.lineWidth = 9; x.stroke();
      x.strokeStyle = 'rgba(255,255,240,0.95)'; x.lineWidth = 2.4; x.stroke();
    }
    x.restore();
    x.beginPath(); P.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py));
    x.strokeStyle = 'rgba(120,190,220,0.7)'; x.lineWidth = 1.6; x.stroke();
  }
  /** The sunken ship (ocean): a broken wooden hull half buried in a sand mound. */
  _paintWreck(x, wr, tint) {
    const L = wr.L, y = wr.y, wood = tint('#6a4a34', y, 0.7), woodD = _envMul(wood, 0.55), woodL = _envMix(wood, '#d8c0a0', 0.22);
    const moss = _envCss(tint('#4f7a5a', y, 0.6), 0.85), barn = _envCss(tint('#d8d4c8', y, 0.6), 0.8);
    x.save(); x.translate(wr.x, y + 34); x.rotate(-0.09);
    // broken mast and rigging behind the hull
    x.strokeStyle = _envCss(woodD); x.lineWidth = 14; x.beginPath(); x.moveTo(40, -150); x.lineTo(250, -330); x.stroke();
    x.lineWidth = 6; x.beginPath(); x.moveTo(140, -235); x.lineTo(210, -180); x.moveTo(190, -280); x.lineTo(110, -300); x.stroke();
    x.strokeStyle = _envCss(tint('#c8b088', y), 0.5); x.lineWidth = 1.5; x.beginPath(); x.moveTo(250, -330); x.quadraticCurveTo(300, -200, 290, -30); x.moveTo(230, -310); x.quadraticCurveTo(150, -200, 120, -150); x.stroke();
    // hull
    const hull = new Path2D();
    hull.moveTo(-L * 0.5, -120);
    hull.lineTo(-L * 0.38, -128); hull.lineTo(-L * 0.3, -150); hull.quadraticCurveTo(L * 0.1, -152, L * 0.38, -175); hull.lineTo(L * 0.5, -200);
    hull.quadraticCurveTo(L * 0.5, -60, L * 0.3, 0); hull.lineTo(-L * 0.36, 0);
    hull.lineTo(-L * 0.42, -30); hull.lineTo(-L * 0.47, -50); hull.lineTo(-L * 0.44, -76); hull.lineTo(-L * 0.52, -96); hull.closePath();
    const g = x.createLinearGradient(0, -200, 0, 0); g.addColorStop(0, _envCss(woodL)); g.addColorStop(1, _envCss(woodD));
    x.fillStyle = g; x.fill(hull);
    x.save(); x.clip(hull);
    x.strokeStyle = _envCss(_envMul(wood, 0.5), 0.7); x.lineWidth = 1.6; // planks
    for (let k = 0; k < 9; k++) { x.beginPath(); x.moveTo(-L * 0.55, -140 + k * 18); x.quadraticCurveTo(L * 0.1, -136 + k * 18 - k * 2, L * 0.55, -170 + k * 20); x.stroke(); }
    // the broken stern: dark interior with ribs
    x.fillStyle = 'rgba(6,12,20,0.82)'; x.beginPath(); x.moveTo(-L * 0.5, -110); x.quadraticCurveTo(-L * 0.3, -90, -L * 0.18, -40); x.quadraticCurveTo(-L * 0.24, -4, -L * 0.4, 0); x.closePath(); x.fill();
    x.strokeStyle = _envCss(wood); x.lineWidth = 7; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(-L * 0.46 + k * 26, -112 + k * 6); x.quadraticCurveTo(-L * 0.36 + k * 22, -40, -L * 0.42 + k * 26, 6); x.stroke(); }
    x.restore();
    x.strokeStyle = _envCss(_envMul(wood, 0.4)); x.lineWidth = 2.5; x.stroke(hull);
    for (let k = 0; k < 4; k++) { const px = -L * 0.06 + k * 52, py = -112 - k * 5; x.fillStyle = 'rgba(8,16,24,0.9)'; x.beginPath(); x.arc(px, py, 9, 0, Math.PI * 2); x.fill(); x.strokeStyle = _envCss(tint('#b08a50', y)); x.lineWidth = 3; x.stroke(); } // portholes
    x.strokeStyle = _envCss(woodD); x.lineWidth = 3; x.beginPath(); // railing
    for (let k = 0; k < 12; k++) { const u = k / 11, px = -L * 0.28 + u * L * 0.74, py = -152 - u * u * 40; x.moveTo(px, py); x.lineTo(px, py - 16); } x.moveTo(-L * 0.28, -168); x.quadraticCurveTo(L * 0.1, -170, L * 0.46, -212); x.stroke();
    x.fillStyle = moss; for (let k = 0; k < 18; k++) { const u = k / 17, px = -L * 0.3 + u * L * 0.78, py = -150 - u * u * 44; x.beginPath(); x.ellipse(px, py, 9, 4, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = barn; for (let k = 0; k < 26; k++) { x.beginPath(); x.arc(-L * 0.2 + ((k * 67) % (L * 0.6)), -20 - ((k * 37) % 90), 2 + (k % 3), 0, Math.PI * 2); x.fill(); }
    x.fillStyle = _envCss(tint('#b08a50', y)); x.fillRect(L * 0.3, -150, 34, 12); // name plaque
    x.restore();
  }
  _paintWreckSand(x, wr, tint) { // sand drift over the keel, anchor and chain, a barrel, scattered planks
    const L = wr.L, y = wr.y;
    x.fillStyle = _envCss(tint(this.B.bed.tone[0], y, 0.9)); x.beginPath(); x.moveTo(wr.x - L * 0.66, this.floorAt(wr.x - L * 0.66) + 4);
    for (let u = -0.66; u <= 0.66; u += 0.04) { const px = wr.x + u * L, bump = Math.pow(Math.cos(u / 0.66 * Math.PI / 2), 1.5) * (26 + 8 * Math.sin(u * 17)); x.lineTo(px, this.floorAt(px) - bump); }
    for (let u = 0.66; u >= -0.66; u -= 0.11) { const px = wr.x + u * L; x.lineTo(px, this.floorAt(px) + 14); }
    x.closePath(); x.fill();
    const ax = wr.x + L * 0.62, ay = this.floorAt(ax);
    x.strokeStyle = _envCss(tint('#3a4048', ay)); x.lineWidth = 5; x.beginPath(); x.moveTo(ax, ay - 70); x.lineTo(ax, ay - 6); x.moveTo(ax - 26, ay - 20); x.quadraticCurveTo(ax, ay + 6, ax + 26, ay - 20); x.moveTo(ax - 14, ay - 58); x.lineTo(ax + 14, ay - 58); x.stroke();
    x.lineWidth = 2.5; x.setLineDash([5, 3]); x.beginPath(); x.moveTo(ax, ay - 72); x.quadraticCurveTo(ax - 60, ay - 10, wr.x + L * 0.42, y - 110); x.stroke(); x.setLineDash([]);
    const bx = wr.x - L * 0.62, by = this.floorAt(bx);
    x.fillStyle = _envCss(tint('#7a5236', by)); x.beginPath(); x.ellipse(bx, by - 14, 16, 20, 1.3, 0, Math.PI * 2); x.fill();
    x.strokeStyle = _envCss(tint('#3a3a3a', by)); x.lineWidth = 2; x.beginPath(); x.ellipse(bx - 8, by - 14, 4, 18, 1.3, 0, Math.PI * 2); x.stroke();
    x.fillStyle = _envCss(tint('#5a3e2a', y)); x.save(); x.translate(wr.x + L * 0.74, this.floorAt(wr.x + L * 0.74) - 3); x.rotate(0.15); x.fillRect(-40, -5, 80, 8); x.restore();
  }
  _drawCaustics(ctx, wx0, wx1, wy0, wy1) {
    const B = this.B; if (!B.caustic) return;
    const i0 = Math.max(0, Math.floor(wx0 / this.step) - 1), i1 = Math.min(this.floor.length - 1, Math.ceil(wx1 / this.step) + 1);
    let sum = 0, cnt = 0; for (let i = i0; i <= i1; i++) { sum += this.floor[i]; cnt++; }
    const avg = sum / Math.max(1, cnt);
    if (avg - 120 > wy1 || avg + 120 < wy0) return;
    const A = 0.55 * B.caustic * (this._tLight ?? 1) * Math.exp(-avg / (850 * (B.clarity || 1)));
    if (A < 0.03) return;
    const pats = Underwater.caustics(ctx, B.causticCol, this._t || 0, 4);
    const band = new Path2D();
    band.moveTo(i0 * this.step, this.floor[i0] - 2);
    for (let i = i0 + 1; i <= i1; i++) band.lineTo(i * this.step, this.floor[i] - 2);
    for (let i = i1; i >= i0; i--) band.lineTo(i * this.step, this.floor[i] + 34);
    band.closePath();
    const rocks = new Path2D(); // rock tops catch the light too
    for (const r of this.rocks) {
      if (r.x + r.r * 1.3 < wx0 || r.x - r.r * 1.3 > wx1) continue;
      const ry = r.r * r.sq, c = Math.cos(r.tilt), s = Math.sin(r.tilt), P = (px, py) => [r.x + px * c - py * s, r.y + px * s + py * c];
      let p = P(-r.r * 1.1, -ry * 0.2); rocks.moveTo(p[0], p[1]);
      p = P(-r.r * 0.5, -ry * 1.1); let q = P(r.r * 0.1, -ry); rocks.quadraticCurveTo(p[0], p[1], q[0], q[1]);
      p = P(r.r * 0.9, -ry * 0.95); q = P(r.r * 1.1, -ry * 0.1); rocks.quadraticCurveTo(p[0], p[1], q[0], q[1]); rocks.closePath();
    }
    const M = this._causM || (this._causM = new DOMMatrix([1.7, 0, 0, 1.25, 0, 0]));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of pats) {
      p.pat.setTransform(M); ctx.fillStyle = p.pat;
      ctx.globalAlpha = A * p.a; ctx.fill(band); ctx.fill(rocks);
    }
    ctx.restore();
  }
  drawVents(ctx, x0, x1) {
    const t = this._t || 0;
    for (const v of this.vents) { // black-smoker plume: dark puffs rising and spreading (the chimney is baked)
      if (v.x < x0 - 200 || v.x > x1 + 200) continue;
      ctx.fillStyle = 'rgb(20,16,20)';
      for (let i = 0; i < 9; i++) { const u = ((t * 0.18 + i / 9) % 1), r = 8 + u * 42, py = v.y - 124 - u * 300, px = v.x + Math.sin(u * 6 + i) * 10 * u + u * 30; ctx.globalAlpha = 0.38 * (1 - u); ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  }
  drawLairs(ctx, x0, x1) {
    for (const l of this.lairs) {
      if (l.x < x0 - 100 || l.x > x1 + 100) continue;
      ctx.fillStyle = 'rgba(4,8,14,0.85)'; ctx.beginPath(); ctx.ellipse(l.x, l.y, 15, 11, l.dir * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
  /** Animated reef: branching corals, sea fans and anemones (with their clownfish). */
  drawCorals(ctx, light, t, x0, x1) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const c of this.coralsLive) {
      if (c.x < x0 - 90 || c.x > x1 + 90) continue;
      const { base, col, lite } = this._coralCols(c, Math.max(light, 0.75));
      ctx.fillStyle = col; ctx.strokeStyle = col;
      const h = c.h, sw = Math.sin(t * 0.6 + c.seed);
      if (c.kind === 1) { // branching
        ctx.lineWidth = Math.max(3, h * 0.11);
        const br = (x, y, a, len, d) => {
          const ex = x + Math.cos(a) * len + sw * d * 0.8, ey = y + Math.sin(a) * len;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
          if (d < 2) { br(ex, ey, a - 0.45, len * 0.68, d + 1); br(ex, ey, a + 0.4, len * 0.62, d + 1); }
          else { ctx.fillStyle = lite; ctx.beginPath(); ctx.arc(ex, ey, ctx.lineWidth * 0.55, 0, Math.PI * 2); ctx.fill(); }
        };
        br(c.x, c.y, -Math.PI / 2 - 0.25, h * 0.42, 0); br(c.x + 4, c.y, -Math.PI / 2 + 0.3, h * 0.36, 0);
      } else if (c.kind === 2) { // sea fan
        ctx.globalAlpha = 0.88; ctx.lineWidth = 1.5; const s2 = sw * 0.05;
        ctx.beginPath();
        for (let b = 0; b < 11; b++) { const a = -Math.PI / 2 + (b - 5) * 0.15 + s2; ctx.moveTo(c.x, c.y); ctx.quadraticCurveTo(c.x + Math.cos(a) * h * 0.6, c.y + Math.sin(a) * h * 0.7, c.x + Math.cos(a) * h * 1.15, c.y + Math.sin(a) * h * 1.15); }
        for (let r = 0.45; r < 1.15; r += 0.22) { ctx.moveTo(c.x + Math.cos(-Math.PI / 2 - 0.75 + s2) * h * r, c.y + Math.sin(-Math.PI / 2 - 0.75 + s2) * h * r); ctx.arc(c.x, c.y, h * r, -Math.PI / 2 - 0.75 + s2, -Math.PI / 2 + 0.75 + s2); }
        ctx.stroke(); ctx.globalAlpha = 1;
      } else { // anemone: waving tentacles (+ clownfish darting in and out)
        ctx.lineWidth = Math.max(2.6, h * 0.07);
        for (let i = 0; i < 14; i++) {
          const a = -Math.PI / 2 + (i - 6.5) * 0.15, L = h * 0.6, wv = Math.sin(t * 1.4 + i * 0.6 + c.seed) * 7;
          ctx.strokeStyle = i % 2 ? col : lite;
          ctx.beginPath(); ctx.moveTo(c.x + (i - 6.5) * 1.6, c.y - 4); ctx.quadraticCurveTo(c.x + Math.cos(a) * L * 0.6 + wv * 0.5, c.y + Math.sin(a) * L * 0.6, c.x + Math.cos(a) * L + wv, c.y + Math.sin(a) * L); ctx.stroke();
        }
        ctx.fillStyle = _envCss(_envMul(base, 0.6)); ctx.beginPath(); ctx.ellipse(c.x, c.y - 2, h * 0.24, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
        if (c.clown) for (let k = 0; k < 2; k++) {
          const ph = t * (0.7 + k * 0.25) + c.seed + k * 2.4, px = c.x + Math.sin(ph) * h * 0.45, py = c.y - h * 0.55 + Math.cos(ph * 1.6) * h * 0.14;
          Underwater.clown(ctx, px, py, Math.cos(ph) >= 0 ? 1 : -1, 1.1, Math.sin(t * 14 + k) * 1.5);
        }
      }
    }
  }
  /** Plants. `hl` (0..1) makes hide spots shimmer while the predator is near. */
  drawPlants(ctx, light, t, x0, x1, hl = 0) {
    const z = this.env, k = 0.45 + 0.55 * light;
    const A = _envMul(z.plant[0], k), Bc = _envMul(z.plant[1], k);
    ctx.save(); ctx.lineCap = 'round';
    if (this.plants === this._allPlants && this.meadow.length) { // seagrass meadow: two batched strokes
      const pa = new Path2D(), pb = new Path2D(), stp = Underwater._lvl() === '低' ? 2 : 1;
      for (const m of this.meadow) {
        if (m.x + m.w < x0 - 40 || m.x - m.w > x1 + 40) continue;
        for (let i = 0; i < m.bl.length; i += stp) {
          const b = m.bl[i], bx = m.x + b.dx, by = this.floorAt(bx) + 4, sw = Math.sin(t * 1.15 + b.ph + bx * 0.004) * b.h * 0.28, p = b.c ? pb : pa;
          p.moveTo(bx, by); p.quadraticCurveTo(bx + sw * 0.2, by - b.h * 0.55, bx + sw, by - b.h);
        }
      }
      ctx.lineWidth = 3.2; ctx.strokeStyle = _envCss(_envMix(A, '#2a6a4a', 0.2)); ctx.stroke(pa);
      ctx.lineWidth = 2.6; ctx.strokeStyle = _envCss(_envMix(Bc, '#9ad08a', 0.1)); ctx.stroke(pb);
    }
    for (const p of this.plants) {
      if (p.x + p.spread < x0 - 60 || p.x - p.spread > x1 + 60) continue;
      for (const s of p.stalks) {
        const bx = p.x + s.dx, by = p.base + 6, h = s.h;
        const sway = Math.sin(t * (2 * Math.PI / 5.5) + s.ph + bx * 0.002) * h * (p.kind === 'kelp' ? 0.1 : 0.14);
        if (p.kind === 'tube') {
          ctx.strokeStyle = '#3a2530'; ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + sway * 0.1, by - h * 0.5, bx + sway * 0.2, by - h); ctx.stroke();
          ctx.strokeStyle = '#d8d4d0'; ctx.lineWidth = s.w * 0.45; ctx.beginPath(); ctx.moveTo(bx + sway * 0.12, by - h * 0.6); ctx.lineTo(bx + sway * 0.2, by - h + 2); ctx.stroke();
          ctx.fillStyle = `rgba(255,${80 + s.l * 60},${110 + s.l * 40},0.92)`; ctx.beginPath(); ctx.arc(bx + sway * 0.2, by - h - 3, s.w * 1.05, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        ctx.strokeStyle = _envCss(_envMix(A, Bc, s.l * 0.8)); ctx.lineWidth = s.w;
        ctx.beginPath(); ctx.moveTo(bx, by);
        if (p.kind === 'kelp') ctx.bezierCurveTo(bx + sway * 0.2 + 12, by - h * 0.35, bx + sway * 0.6 - 12, by - h * 0.7, bx + sway, by - h);
        else ctx.quadraticCurveTo(bx + sway * 0.3, by - h * 0.5, bx + sway, by - h);
        ctx.stroke();
        if (p.kind === 'kelp') { // blades + float bladders
          ctx.fillStyle = _envCss(_envMix(Bc, '#c8b060', 0.15), 0.7);
          for (let j = 1; j < 7; j++) { const f = j / 7, lx = bx + sway * f * f + Math.sin(f * 6 + s.ph) * 4, ly = by - h * f, side = j % 2 ? 1 : -1, fl = Math.sin(t * 1.1 + j + s.ph) * 0.2;
            ctx.beginPath(); ctx.ellipse(lx + side * 11, ly, 14, 4, side * (-0.5 + fl), 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = _envCss(_envMix(Bc, '#d8c070', 0.4), 0.85); ctx.beginPath(); ctx.arc(bx + sway, by - h, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        if (p.kind === 'reed' && s.l > 0.6) { ctx.fillStyle = _envCss(_envMix(Bc, '#7a5230', 0.5), 0.85); ctx.beginPath(); ctx.ellipse(bx + sway, by - h, 3, 8, 0, 0, Math.PI * 2); ctx.fill(); }
      }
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

  /* ---------- V3-C: life, foreground and light (called from DiveScene.render) ---------- */
  /** Ambient schools and critters (decoration only). World space. */
  drawLife(ctx, sc, dt, x0, x1) {
    const t = sc.t, cat = sc.cat, cam = sc.cam;
    const vy0 = cam.y - sc.H / 2 / cam.z - 60, vy1 = cam.y + sc.H / 2 / cam.z + 60;
    const lightK = Math.max(0.6, Math.min(1, 0.45 + this.lightAt(cam.y, this._todL ?? 1) * 0.9));
    // threats: the diver (more when rushing), the predator's head, lunging eels, the net swing
    const csp = Math.hypot(cat.vx, cat.vy), th = this._threats || (this._threats = []), photo = sc.photo && sc.photo.on;
    th.length = 0;
    if (!cat.hidden && cat.y > 40) th.push({ x: cat.x, y: cat.y, r: (photo ? 90 : 130) + csp * 0.55, k: photo ? 0.5 : 1 });
    const p = sc.pred; if (p && p.st === 'pass') th.push({ x: p.x + p.dir * 300, y: p.y, r: 520, k: 1.6 });
    for (const e of sc.eels || []) if (e.st === 'lunge' || e.st === 'out') { const h = sc._eelHead(e); th.push({ x: h.x, y: h.y, r: 140, k: 1.2 }); }
    if (sc.netT >= 0) th.push({ x: cat.x + cat.facing * 60, y: cat.y, r: 150, k: 1.5 });
    this.boids.update(dt, t, th, { x0, x1 });
    this.boids.draw(ctx, x0, x1, lightK);
    // crabs scuttling sideways along the floor (they hurry off when you come close)
    for (const c of this.crabs) {
      c.t -= dt;
      if (c.t <= 0) { c.walk = !c.walk; c.t = c.walk ? 1.5 + Math.random() * 3 : 1 + Math.random() * 3; if (c.walk && Math.random() < 0.4) c.dir = -c.dir; }
      const dx = c.x - cat.x, dy = this.floorAt(c.x) - cat.y, near = dx * dx + dy * dy < 120 * 120 && !cat.hidden;
      if (near) { c.walk = true; c.dir = dx > 0 ? 1 : -1; c.t = Math.max(c.t, 1); }
      if (c.walk) { const sp = c.sp * (near ? 3 : 1); c.x += c.dir * sp * dt; c.legs += dt * sp * 0.6; if (c.x < 420 || c.x > this.W - 200) c.dir = -c.dir; }
      if (c.x < x0 - 30 || c.x > x1 + 30) continue;
      Underwater.crab(ctx, c.x, this.floorAt(c.x) + 2, c.s, c.dir, c.walk ? c.legs : 0, _envMul(c.col, lightK), c.big);
    }
    // sargassum mats drifting at the surface (ocean)
    for (const s of this.sargassum) {
      s.x += 6 * dt; if (s.x > this.W - 150) s.x = 600;
      if (s.x < x0 - 120 || s.x > x1 + 120 || vy0 > 160) continue;
      const by = s.y + Math.sin(t * 0.8 + s.ph) * 3;
      ctx.fillStyle = '#9a7a2a'; ctx.beginPath();
      for (const [ox, oy, r] of s.blobs) { ctx.moveTo(s.x + ox + r, by + oy); ctx.ellipse(s.x + ox, by + oy, r, r * 0.55, ox * 0.01, 0, Math.PI * 2); }
      ctx.fill();
      ctx.fillStyle = '#d0a848'; ctx.beginPath();
      for (const [ox, oy, r] of s.blobs) { ctx.moveTo(s.x + ox + r * 0.3 + 2, by + oy + r * 0.4); ctx.arc(s.x + ox + r * 0.3, by + oy + r * 0.4, 2, 0, Math.PI * 2); }
      ctx.fill();
      ctx.strokeStyle = '#8a6a24'; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = 0; i < 6; i++) { const ox = (i - 2.5) * 14; ctx.moveTo(s.x + ox, by + 26); ctx.quadraticCurveTo(s.x + ox + Math.sin(t + i) * 6, by + 44, s.x + ox + 3, by + 58 + (i % 3) * 8); }
      ctx.stroke();
    }
    // leaves sinking through the water (river / mangrove)
    for (const l of this.leaves) {
      if (l.y < 0 || l.y > Math.min(this.floorAt(l.x), vy1) || l.x < x0 - 60 || l.x > x1 + 60) { l.x = x0 + Math.random() * (x1 - x0); l.y = Math.max(8, vy0 - Math.random() * 120); }
      l.ph += dt; l.y += 14 * dt; l.x += Math.sin(l.ph * 0.9) * 22 * dt;
      Underwater.leaf(ctx, l.x, l.y, Math.sin(l.ph * 0.9) * 0.9, l.s, _envCss(_envMul(l.col, lightK)));
    }
    // deep-sea drifters: dim bodies here, their light in drawLight
    for (const g of this.glowers) {
      g.ph += dt; g.x += g.vx * dt; if (g.x < 500 || g.x > this.W - 200) g.vx = -g.vx;
      if (g.k === 'lantern' || g.x < x0 - 60 || g.x > x1 + 60 || g.y < vy0 || g.y > vy1) continue;
      const yy = g.y + Math.sin(g.ph * 0.5) * 20;
      if (g.k === 'jelly') Underwater.jelly(ctx, g.x, yy, g.r, g.ph, g.col, 0.45);
      else { // comb jelly: clear body with shimmering rainbow comb rows
        ctx.fillStyle = 'rgba(200,230,255,0.18)'; ctx.beginPath(); ctx.ellipse(g.x, yy, g.r * 0.6, g.r, 0, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 1.6;
        for (let r = 0; r < 4; r++) { ctx.strokeStyle = `hsla(${(t * 120 + r * 70 + g.hue) % 360},90%,65%,0.9)`; ctx.beginPath(); ctx.ellipse(g.x, yy, g.r * (0.15 + r * 0.14), g.r * 0.95, 0, -1.2, 1.2); ctx.stroke(); }
      }
    }
  }
  /** Screen space: blurred dark fronds + out-of-focus bubbles passing in front of the cat. */
  drawFore(ctx, sc) {
    const B = this.B, cam = sc.cam, z = cam.z, W = sc.W, H = sc.H, t = sc.t, dpr = sc.canvas.dpr || 1, pz = DV_FORE_PZ;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const surfY = (0 - cam.y) * z + H / 2;
    if (B.fore.kind !== 'none') {
      const col = _envCss(_envMix(B.fore.col, _envMul(this.waterAt(cam.y, this._todL ?? 1), 0.45), 0.25)), root = B.fore.kind === 'root';
      for (const f of this.fore) {
        const X = (f.x - cam.x) * pz * z + W / 2; if (X < -260 || X > W + 260) continue;
        const spr = Underwater.foreSprite(B.fore.kind, col, f.v), s = f.s * z * 0.95;
        const baseY = root ? (-30 - cam.y) * pz * z + H / 2 : (this.floorAt(f.x) + 110 - cam.y) * pz * z + H / 2;
        const top = root ? baseY : baseY - spr.h * s, bot = root ? baseY + spr.h * s : baseY;
        if (bot < 0 || top > H) continue;
        ctx.save(); ctx.translate(X, baseY); if (f.flip < 0) ctx.scale(-1, 1);
        const sh = Math.sin(t * 0.55 + f.ph) * (root ? 0.04 : 0.14);
        ctx.transform(1, 0, root ? -sh : sh, 1, 0, 0);
        ctx.globalAlpha = 0.82;
        ctx.drawImage(spr.c, -spr.w * s / 2, root ? 0 : -spr.h * s, spr.w * s, spr.h * s);
        ctx.restore();
      }
    }
    // a few big soft bubbles drifting up close to the lens
    const nb = Underwater.n(this.bokeh.length, 2), bs = Underwater.bokeh(), WW = W + 200, HH = H + 200;
    for (let i = 0; i < nb; i++) {
      const b = this.bokeh[i], X = ((b.x * WW - cam.x * z * 1.3 + Math.sin(t * 0.4 + b.ph) * 20) % WW + WW) % WW - 100;
      const Y = ((b.y * HH - cam.y * z * 1.3 - t * b.sp) % HH + HH) % HH - 100;
      if (Y < surfY + 30) continue;
      ctx.globalAlpha = 0.4; ctx.drawImage(bs, X - b.r, Y - b.r, b.r * 2, b.r * 2);
    }
    ctx.restore();
  }
  /** Screen space, after the darkness mask: marine snow (lit by the lamp) and bioluminescence. */
  drawLight(ctx, sc) {
    const B = this.B, cam = sc.cam, z = cam.z, W = sc.W, H = sc.H, t = sc.t, cat = sc.cat;
    const dark = sc._darkA || 0, deep = this.zone === 'deep';
    const S = (wx, wy) => [(wx - cam.x) * z + W / 2, (wy - cam.y) * z + H / 2];
    ctx.save();
    // marine snow: fades in with depth; brighter inside the lamp cone
    const depthK = Math.max(deep ? 0.7 : 0, _dvClamp((cam.y - 350) / 800, 0, 1)) * B.snow;
    const n = Underwater.n(Math.round(this.snow.length * Math.min(1, B.snow + 0.2)), 0);
    if (depthK > 0.03 && n) {
      const [cx, cy] = S(cat.x, cat.y), lamp = sc.gear && sc.gear.lamp, ang = cat.facing > 0 ? cat.pitch : Math.PI - cat.pitch, R = 520 * z, R2 = R * R;
      const surfY = (0 - cam.y) * z + H / 2;
      const dim = new Path2D(), lit = new Path2D();
      for (let i = 0; i < n; i++) {
        const m = this.snow[i];
        const px = ((m.x * 1700 - cam.x * z * m.k + Math.sin(t * 0.3 + m.ph) * 6) % W + W) % W, py = ((m.y * 1500 - cam.y * z * m.k + t * 9 * m.k) % H + H) % H;
        if (py < surfY + 20) continue;
        const s = m.s * Math.max(0.9, z);
        let inCone = false;
        if (lamp) { const dx = px - cx, dy = py - cy, d2 = dx * dx + dy * dy; if (d2 < R2) { let da = Math.atan2(dy, dx) - ang; da = Math.atan2(Math.sin(da), Math.cos(da)); inCone = Math.abs(da) < 0.55 || d2 < 3600; } }
        const q = s * (inCone ? 1.6 : 1.2); (inCone ? lit : dim).rect(px, py, q, q);
      }
      ctx.fillStyle = B.snowCol;
      ctx.globalAlpha = depthK * 0.5 * (1 - dark * 0.45); ctx.fill(dim);
      ctx.globalAlpha = Math.min(1, depthK * 0.6 + 0.35); ctx.fill(lit);
      ctx.globalAlpha = 1;
    }
    // bioluminescence (only reads once it is dark)
    if (dark > 0.2 || deep) {
      ctx.globalCompositeOperation = 'lighter';
      const k = Math.max(0.35, dark);
      for (const g of this.glowers) {
        const yy = g.y + Math.sin(g.ph * 0.5) * 20, [sx, sy] = S(g.x, yy);
        if (sx < -80 || sx > W + 80 || sy < -80 || sy > H + 80) continue;
        if (g.k === 'lantern') { // a little group of lanternfish photophores
          const spr = Underwater.glow('#7fe8ff');
          for (let i = 0; i < g.n; i++) { const ox = Math.sin(g.ph * 0.7 + i * 1.7) * 26 * z, oy = Math.cos(g.ph * 0.5 + i * 2.3) * 14 * z, a = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.3 + g.ph); if (a < 0.15) continue;
            ctx.globalAlpha = a * k; ctx.drawImage(spr, sx + ox - 6 * z, sy + oy - 6 * z, 12 * z, 12 * z); }
        } else {
          ctx.globalAlpha = k * (0.45 + 0.25 * Math.sin(g.ph * 1.5)); const r = g.r * 4.5 * z;
          ctx.drawImage(Underwater.glow(g.k === 'comb' ? '#a8f0ff' : g.col), sx - r, sy - r, r * 2, r * 2);
        }
      }
      if (B.boids.glow) { // deep schools sparkle faintly
        const spr = Underwater.glow('#8fe8ff');
        ctx.globalAlpha = 0.35 * k;
        for (const s of this.boids.schools) for (const f of s.f) { const [sx, sy] = S(f.x, f.y); if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue; ctx.drawImage(spr, sx - 5 * z, sy - 5 * z, 10 * z, 10 * z); }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
}
