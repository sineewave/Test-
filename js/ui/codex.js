'use strict';
// AquaWorld v3 — 图鉴 2.0：手绘博物画册 (V3-B)
/* ==========================================================================
   Replaces UIManager._codex / _codexDetail with a natural-history book:
     · home: chapters 淡水 / 近岸 / 珊瑚礁 / 远洋 / 深海, per-chapter progress, plates with the WHOLE fish
       (fitted by measuring the rendered Fish 2.0 bounds, so eels / sailfish never crop)
     · species page: animated hero, ruler with 小雪 for scale, habitat map, conditions, my records,
       science fact + grandpa's handwritten note, pattern and gene collections rendered with the real fish
     · 鱼拓 (gyotaku): an ink print on washi made whenever a catch sets a new personal size record
   Data: reads FISH_INFO[id] when present (another module), else falls back to FISH_TYPES / zones.
   State: gs.codexRecords = { [typeId]: { n, first:{day,ts,zone}, best:{cm,kg,day,ts,zone,g,v}, prints:[best…] } }
   Persisted by wrapping SaveSystem.save / migrate (same pattern as js/day.js); old saves load with {}.
   ========================================================================== */

const CODEX_GROUPS = [
  { id: 'freshwater', name: '淡水', no: '第一章', sub: '溪流 · 湖泊 · 红树林', wash: ['#cfe3c4', '#8fbf9a', '#4d8a6c'] },
  { id: 'coastal', name: '近岸', no: '第二章', sub: '滩涂 · 港湾 · 浅海', wash: ['#d9e8e6', '#9cc9cf', '#4f93a6'] },
  { id: 'reef', name: '珊瑚礁', no: '第三章', sub: '热带 · 珊瑚 · 海草床', wash: ['#d6efe8', '#8fd3c8', '#3aa0a6'] },
  { id: 'pelagic', name: '远洋', no: '第四章', sub: '蓝水 · 洋流 · 巨物', wash: ['#cfe0f0', '#86b2da', '#2f6aa6'] },
  { id: 'deep', name: '深海', no: '第五章', sub: '黑暗 · 热泉 · 生物光', wash: ['#24344a', '#14223a', '#070e1e'], dark: true },
];
const CODEX_RARITY_INK = { common: '#7d8c93', uncommon: '#2d9a6a', rare: '#3572c4', legendary: '#c18d1f', mutant: '#9552c4' };
const CODEX_HAND = '"Kaiti SC","STKaiti","KaiTi","楷体","BiauKai","AR PL UKai CN",serif';
const CODEX_CAT_CM = 30; // 小雪 sitting height

const Codex = (() => {
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const hasF2 = () => typeof Fish2 !== 'undefined' && typeof Fish2Genes !== 'undefined' && typeof _f2Model === 'function';
  const esc = s => (typeof _esc === 'function' ? _esc(s) : String(s ?? ''));
  const ids = () => Object.keys(FISH_TYPES).map(Number).filter(n => FISH_TYPES[n]).sort((a, b) => a - b);

  /* ---------------- species info (FISH_INFO with graceful fallback) ---------------- */
  const _infoCache = new Map();
  function info(id) {
    id = Number(id);
    const FI = typeof FISH_INFO !== 'undefined' && FISH_INFO ? FISH_INFO : null;
    const fi = (FI && (FI[id] || FI[String(id)])) || null;
    const key = id + '|' + (fi ? 1 : 0);
    if (_infoCache.has(key)) return _infoCache.get(key);
    const def = FISH_TYPES[id] || {};
    const zonesAll = typeof FISHING_ZONES !== 'undefined' ? FISHING_ZONES : [];
    const zones = fi && Array.isArray(fi.zones) ? fi.zones.slice() : zonesAll.filter(z => (z.fishPool || []).includes(id)).map(z => z.id);
    let group = fi && CODEX_GROUPS.some(g => g.id === fi.group) ? fi.group : null;
    if (!group) {
      const MC = typeof MARKET_CATS !== 'undefined' ? MARKET_CATS : {};
      const zs = new Set(zones);
      if (MC.deep && MC.deep.ids.has(id)) group = 'deep';
      else if (zones.length && [...zs].every(z => z === 'deep')) group = 'deep';
      else if (MC.freshwater && MC.freshwater.ids.has(id)) group = 'freshwater';
      else if (zs.has('river') || zs.has('mangrove')) group = 'freshwater';
      else if (zs.has('tropical') && !zs.has('coastal')) group = 'reef';
      else if ((zs.has('ocean') || zs.has('polar')) && !zs.has('coastal')) group = 'pelagic';
      else if (zs.has('coastal')) group = 'coastal';
      else group = def.shape === 'mola' || def.shape === 'torpedo' ? 'pelagic' : 'reef';
    }
    const w = (def.size && def.size.w) || 80, h = (def.size && def.size.h) || 50;
    const cmF = [Math.round(w * 0.28 * 0.9), Math.round(w * 0.28 * 1.45)];
    const kgOf = cm => Math.round(3.6e-5 * Math.pow(cm, 3) * (h / w) * 100) / 100;
    let style = null;
    try { style = typeof fishFightProfile === 'function' ? fishFightProfile(def).style : null; } catch (e) { /* ignore */ }
    const fightNames = typeof FISH_FIGHT_STYLE_NAMES !== 'undefined' ? FISH_FIGHT_STYLE_NAMES : {};
    const baitF = { freshwater: '蚯蚓 · 面饵', coastal: '沙蚕 · 虾仁', reef: '虾仁 · 小鱼', pelagic: '活饵 · 假饵', deep: '鱿鱼条' }[group];
    const zn = zones.map(z => (zonesAll.find(x => x.id === z) || {}).name).filter(Boolean);
    const hintF = zn.length ? `听说在「${zn[0]}」的水下，有什么在静静地等着……` : '只有耐心的繁育者，才能见到它的身影……';
    const arr = v => Array.isArray(v) && v.length ? v.slice() : null;
    const o = {
      id, group, zones,
      seasons: fi ? arr(fi.seasons) : null, times: fi ? arr(fi.times) : null, weather: fi ? arr(fi.weather) : null,
      bait: (fi && fi.bait) || baitF,
      fightLabel: (fi && fi.fightLabel) || fightNames[(fi && fi.fight) || style] || (def.catchable === false ? '—' : '温和'),
      cm: fi && Array.isArray(fi.cm) && fi.cm.length === 2 ? fi.cm.map(Number) : cmF,
      kg: fi && Array.isArray(fi.kg) && fi.kg.length === 2 ? fi.kg.map(Number) : [kgOf(cmF[0]), kgOf(cmF[1])],
      fact: (fi && fi.fact) || def.desc || '',
      note: (fi && fi.note) || null,
      hint: (fi && fi.hint) || hintF,
      bred: def.catchable === false,
      routes: fi && Array.isArray(fi.routes) ? fi.routes.slice() : [], // V4-C: 小鲸号 voyage routes (VOYAGE_ROUTES ids)
    };
    _infoCache.set(key, o);
    return o;
  }
  const grandpaNote = (id, o) => o.note || ({
    freshwater: '河里的鱼最懂季节。水温一变，它们就换地方——你得跟着水走，别跟着鱼走。',
    coastal: '涨潮前半个时辰最好。潮水带来吃的，也带来鱼。',
    reef: '珊瑚礁里的鱼胆子小，影子落到水面上它们就散了。站在背光的地方。',
    pelagic: '大鱼咬钩的时候别慌。让它跑，线放松一点，它总会累的。',
    deep: '深海里的东西，我也只见过几次。它们不怕黑，怕的是光。',
  }[o.group]);

  /* ---------------- book order ---------------- */
  function bookOrder() {
    const by = {}; CODEX_GROUPS.forEach(g => (by[g.id] = []));
    for (const id of ids()) by[info(id).group].push(id);
    return by;
  }
  const flatOrder = () => { const by = bookOrder(); return CODEX_GROUPS.flatMap(g => by[g.id]); };

  /* ---------------- Fish 2.0 rendering, fitted by measured bounds ---------------- */
  const like = (type, genes, cv) => ({ id: 0, type: Number(type), def: FISH_TYPES[type], genes: genes || null, colorVariant: cv || 'normal' });
  const _bbox = new Map();
  let _scratch = null;
  /** Union of the drawn bounds over a few swim phases, in model units around the draw origin. */
  function bounds(fl, swim = 0.55) {
    const key = Fish2Genes.signature(fl) + '|' + swim;
    let b = _bbox.get(key); if (b) return b;
    const m = _f2Model(fl, 1.2), L = Math.max(m.L || 80, m.Hd || 40);
    const k = Math.min(3, 180 / L), S = Math.ceil(L * k * 3.2);
    if (!_scratch) _scratch = document.createElement('canvas');
    const c = _scratch; c.width = S; c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, S, S);
    for (const ph of [0, 1.6, 3.2, 4.8]) Fish2.draw(g, m, S / 2, S / 2, { phase: ph, time: 0.7, facing: 1, scale: k, swim, halo: false });
    const d = g.getImageData(0, 0, S, S).data;
    let x0 = S, y0 = S, x1 = -1, y1 = -1;
    for (let y = 0; y < S; y += 1) {
      const row = y * S * 4;
      for (let x = 0; x < S; x += 1) if (d[row + x * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) b = { x0: -L / 2, x1: L / 2, y0: -L / 4, y1: L / 4 };
    else b = { x0: (x0 - S / 2) / k, x1: (x1 + 1 - S / 2) / k, y0: (y0 - S / 2) / k, y1: (y1 + 1 - S / 2) / k };
    b.w = b.x1 - b.x0; b.h = b.y1 - b.y0; b.cx = (b.x0 + b.x1) / 2; b.cy = (b.y0 + b.y1) / 2;
    _bbox.set(key, b);
    if (_bbox.size > 600) _bbox.delete(_bbox.keys().next().value);
    return b;
  }
  /** Fit: scale so the fish fills (fw × fh) of a box; returns {s, ox, oy} (draw origin offset from box centre). */
  function fit(fl, bw, bh, fw = 0.86, fh = 0.78, swim) {
    const b = bounds(fl, swim);
    const s = Math.min(bw * fw / b.w, bh * fh / b.h);
    return { s, ox: -b.cx * s, oy: -b.cy * s, b };
  }
  /** Draw fish `fl` fitted into the rect (x,y,w,h) of ctx (ctx in CSS px; dpr = backing scale). */
  function drawFitted(ctx, fl, x, y, w, h, opts = {}) {
    const f = fit(fl, w, h, opts.fw, opts.fh, opts.swim);
    const s = f.s * (opts.k || 1), dpr = opts.dpr || 1;
    const m = _f2Model(fl, s * dpr);
    const facing = opts.facing || 1;
    Fish2.draw(ctx, m, x + w / 2 + f.ox * (opts.k || 1) * facing + (opts.dx || 0), y + h / 2 + f.oy * (opts.k || 1) + (opts.dy || 0),
      { phase: opts.phase ?? 1.6, time: opts.time ?? 0.7, facing, scale: s, swim: opts.swim ?? 0.55, halo: !!opts.halo });
    return f;
  }
  const _img = new Map();
  /** Cached data URL of a fitted fish: mode 'color' | 'sil' (soft silhouette) | 'shadow' (undiscovered). */
  function fishURL(fl, W, H, mode = 'color', k = 1) {
    const key = Fish2Genes.signature(fl) + `|${W}x${H}|${mode}|${k}|${DPR()}`;
    let u = _img.get(key); if (u) return u;
    const dpr = DPR(), c = document.createElement('canvas');
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    drawFitted(g, fl, 0, 0, W, H, { dpr, k });
    if (mode !== 'color') {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in';
      g.fillStyle = mode === 'sil' ? 'rgba(96,112,122,0.34)' : 'rgba(58,72,84,0.5)'; g.fillRect(0, 0, c.width, c.height);
    }
    u = c.toDataURL(); _img.set(key, u);
    if (_img.size > 500) _img.delete(_img.keys().next().value);
    return u;
  }

  /* ---------------- variants & traits as genomes ---------------- */
  const TRAIT_LOCUS = {
    albino: ['SP', 'A', 'A'], glow: ['SP', 'F', 'F'], ghost: ['SP', 'H', 'H'], dragon: ['SP', 'D', 'D'], metallic: ['SP', 'M', 'M'],
    melanistic: ['BC', 'm', 'm'], white: ['BC', 'w', 'w'], veil: ['FN', 'v', 'v'], lyre: ['FN', 'l', 'l'], fan: ['FN', 'f', 'f'],
    swallow: ['FN', 'f', 'l'], giant: ['SZ', 'G', 'G'], mini: ['SZ', 's', 's'], vbars: ['PT', 'V', 'V'], hstripe: ['PT', 'H', 'H'],
    spots: ['PT', 'S', 'S'], reticulate: ['PT', 'X', 'X'], marble: ['PT', 'R', 'R'], gradient: ['PT', 'G', 'G'], calico: ['PT', 'C', 'C'],
    grid: ['PT', 'H', 'V'], stargrad: ['PT', 'G', 'S'], brocade: ['PT', 'C', 'R'],
  };
  const _tg = new Map();
  function traitGenome(type, t) {
    const key = type + '|' + t; if (_tg.has(key)) return _tg.get(key);
    let g = null;
    try {
      g = JSON.parse(JSON.stringify(genomeForVariant(type, 'normal')));
      const L = TRAIT_LOCUS[t];
      if (L) g[L[0]] = [L[1], L[2]];
      g = Genetics2.sanitize(g) || g;
    } catch (e) { g = null; }
    _tg.set(key, g); return g;
  }
  const traitScale = t => (t === 'mini' ? 0.72 : 1);

  /* ---------------- paper texture (CSS var) ---------------- */
  let _paperURL = null;
  function paperURL() {
    if (_paperURL) return _paperURL;
    const S = 160, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const n = r(); img.data[i * 4] = 120; img.data[i * 4 + 1] = 96; img.data[i * 4 + 2] = 60; img.data[i * 4 + 3] = n < 0.5 ? 0 : Math.round((n - 0.5) * 22); }
    g.putImageData(img, 0, 0);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = r() * S, y = r() * S, a = r() * Math.PI * 2, l = 6 + r() * 18;
      g.strokeStyle = `rgba(130,100,60,${0.05 + r() * 0.07})`; g.lineWidth = 0.5 + r() * 0.6;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    _paperURL = c.toDataURL();
    return _paperURL;
  }

  /* ---------------- records (GameBus 'catch') ---------------- */
  function recs(gs) { gs = gs || Game.state; if (!gs) return {}; if (!gs.codexRecords || typeof gs.codexRecords !== 'object') gs.codexRecords = {}; return gs.codexRecords; }
  function sanitize(R) {
    const out = {};
    if (!R || typeof R !== 'object' || Array.isArray(R)) return out;
    const num = v => (Number.isFinite(+v) ? +v : 0);
    const shot = b => (b && typeof b === 'object' && num(b.cm) > 0 ? { cm: num(b.cm), kg: num(b.kg), day: num(b.day) || 1, ts: num(b.ts), zone: typeof b.zone === 'string' ? b.zone : '', g: typeof b.g === 'string' ? b.g : '', v: typeof b.v === 'string' ? b.v : 'normal' } : null);
    for (const [k, r] of Object.entries(R)) {
      if (!r || typeof r !== 'object') continue;
      const o = { n: Math.max(0, Math.round(num(r.n))) };
      if (r.first && typeof r.first === 'object') o.first = { day: num(r.first.day) || 1, ts: num(r.first.ts), zone: typeof r.first.zone === 'string' ? r.first.zone : '' };
      const b = shot(r.best); if (b) o.best = b;
      o.prints = (Array.isArray(r.prints) ? r.prints : []).map(shot).filter(Boolean).slice(0, 4);
      out[k] = o;
    }
    return out;
  }
  function onCatch(fish) {
    const gs = Game.state; if (!gs || !fish) return;
    const id = fish.type ?? fish.def?.id; if (!FISH_TYPES[id]) return;
    const R = recs(gs), r = R[id] || (R[id] = { n: 0, prints: [] });
    r.n = (r.n || 0) + 1;
    const day = gs.clock?.day || 1, zone = gs.currentZone || '', ts = Date.now();
    if (!r.first) r.first = { day, ts, zone };
    const cm = +fish.lengthCm || 0, kg = +fish.weightKg || 0;
    if (!(cm > 0)) return;
    const prev = r.best;
    if (prev && cm <= prev.cm) return;
    let g = '';
    try { g = Genetics2.pack(genomeOf(fish)); } catch (e) { g = ''; }
    r.best = { cm, kg, day, ts, zone, g, v: fish.colorVariant || 'normal' };
    r.prints = [Object.assign({}, r.best), ...(r.prints || [])].slice(0, 4);
    if (prev) setTimeout(() => moment(id, r.best, prev), 1300); // after the landing splash
  }

  /* ---------------- 鱼拓 (gyotaku) ---------------- */
  const _prints = new Map();
  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function seasonDate(day) {
    try { return Clock.dateLabel(day); } catch (e) { return `第${day}天`; }
  }
  const zoneName = z => ((typeof FISHING_ZONES !== 'undefined' ? FISHING_ZONES : []).find(x => x.id === z) || {}).name || '';
  function vertText(g, s, x, y, size, gap = 1.06) { for (const ch of s) { g.fillText(ch, x, y); y += size * gap; } return y; }
  /** The print canvas (W×H CSS px at 2× backing). Cached per (species, record). */
  function printCanvas(id, best, W = 600, H = 380) {
    const key = `${id}|${best.ts}|${best.cm}|${W}x${H}`;
    let c = _prints.get(key); if (c) return c;
    const K = 2, def = FISH_TYPES[id] || { name: '鱼' };
    c = document.createElement('canvas'); c.width = W * K; c.height = H * K;
    const g = c.getContext('2d'); g.scale(K, K);
    const seed = (best.ts % 100000) + id * 31;
    // washi
    g.fillStyle = '#efe5cd'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      const x = hash(i, 1, seed) * W, y = hash(i, 2, seed) * H, r = 60 + hash(i, 3, seed) * 140;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${hash(i, 4, seed) < 0.5 ? '255,250,236' : '214,196,160'},0.35)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = hash(i, 5, seed) * W, y = hash(i, 6, seed) * H, a = hash(i, 7, seed) * 6.3, l = 4 + hash(i, 8, seed) * 22;
      g.strokeStyle = `rgba(150,122,80,${0.05 + hash(i, 9, seed) * 0.08})`; g.lineWidth = 0.4 + hash(i, 10, seed) * 0.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.7) * l * 0.5, y + Math.sin(a + 0.7) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(120,90,50,0.18)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // the fish, in ink
    const fl = like(id, best.g || null, best.v);
    const fx = 22, fy = 34, fw = W - 150, fh = H - 92;
    if (hasF2()) {
      const ink = document.createElement('canvas'); ink.width = W * K; ink.height = H * K;
      const ig = ink.getContext('2d', { willReadFrequently: true }); ig.scale(K, K);
      drawFitted(ig, fl, fx, fy, fw, fh, { dpr: K, facing: -1, swim: 0.3, phase: 1.2, fw: 0.92, fh: 0.86 });
      const im = ig.getImageData(0, 0, ink.width, ink.height), d = im.data, IW = ink.width, IH = ink.height;
      const A = new Uint8Array(IW * IH); for (let i = 0; i < IW * IH; i++) A[i] = d[i * 4 + 3];
      const R = 3;
      for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
        const i = y * IW + x, a = A[i]; if (!a) continue;
        const p = i * 4, lum = (0.3 * d[p] + 0.59 * d[p + 1] + 0.11 * d[p + 2]) / 255;
        const mn = Math.min(A[i - R] ?? 0, A[i + R] ?? 0, A[i - R * IW] ?? 0, A[i + R * IW] ?? 0);
        const edge = Math.max(0, a - mn) / 255;
        const n1 = vnoise(x / 9, y / 9, seed), n2 = vnoise(x / 2.2, y / 2.2, seed + 3);
        let dens = (a / 255) * (0.42 + 0.58 * Math.pow(1 - lum, 0.8)) * (0.78 + 0.36 * n1) + edge * 0.34;
        if (n2 > 0.86) dens *= 0.55;
        dens = Math.min(1, dens * 1.08);
        d[p] = 24; d[p + 1] = 28; d[p + 2] = 50; d[p + 3] = Math.round(dens * 238);
      }
      ig.putImageData(im, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(ink, 0, 0); g.restore();
    }
    // calligraphy: name (vertical), size, date & place
    g.fillStyle = 'rgba(26,28,44,0.9)'; g.textAlign = 'center'; g.textBaseline = 'top';
    const name = def.name || '鱼', ns = Math.min(40, (H - 150) / (name.length * 1.06));
    g.font = `700 ${ns}px ${CODEX_HAND}`;
    const ny = vertText(g, name, W - 50, 30, ns);
    // seal
    const ss = 58, sx = W - 50 - ss / 2, sy = Math.min(H - ss - 22, ny + 10);
    g.save(); g.translate(sx + ss / 2, sy + ss / 2); g.rotate(-0.04);
    g.fillStyle = '#c23b2a'; g.beginPath(); g.roundRect(-ss / 2, -ss / 2, ss, ss, 5); g.fill();
    g.strokeStyle = '#efe5cd'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(-ss / 2 + 4, -ss / 2 + 4, ss - 8, ss - 8, 3); g.stroke();
    g.fillStyle = '#f6ecd6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 14px ${CODEX_HAND}`; g.fillText("纪录", 0, -15);
    g.font = `800 12px ${CODEX_HAND}`; g.fillText(`${best.cm.toFixed(1)}cm`, 0, 1);
    const dt = new Date(best.ts || Date.now());
    g.font = `700 11px ${CODEX_HAND}`; g.fillText(`${dt.getMonth() + 1}·${String(dt.getDate()).padStart(2, "0")}`, 0, 15);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 70; i++) { g.globalAlpha = 0.5 + hash(i, 11, seed) * 0.5; g.beginPath(); g.arc((hash(i, 12, seed) - 0.5) * ss, (hash(i, 13, seed) - 0.5) * ss, 0.4 + hash(i, 14, seed) * 1.1, 0, 6.3); g.fill(); }
    g.restore();
    // footer caption
    const who = (Game.state && Game.state.player && Game.state.player.name) || '团子';
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(26,28,44,0.7)';
    g.font = `700 26px ${CODEX_HAND}`; g.fillStyle = 'rgba(26,28,44,0.86)';
    const sz = `${best.cm.toFixed(1)} 厘米`;
    g.fillText(sz, 26, H - 22);
    const kg = best.kg >= 1 ? `${best.kg.toFixed(2)} 公斤` : `${Math.round(best.kg * 1000)} 克`;
    const x2 = 26 + g.measureText(sz).width + 14;
    g.font = `500 14px ${CODEX_HAND}`; g.fillStyle = 'rgba(26,28,44,0.66)';
    g.fillText(`${kg} · ${seasonDate(best.day)} · ${zoneName(best.zone) || '水边'} · ${who} 钓`, x2, H - 25);
    _prints.set(key, c);
    if (_prints.size > 40) _prints.delete(_prints.keys().next().value);
    return c;
  }
  const _printURL = new Map();
  function printURL(id, best) {
    const key = `${id}|${best.ts}|${best.cm}`;
    let u = _printURL.get(key);
    if (!u) { u = printCanvas(id, best).toDataURL('image/jpeg', 0.86); _printURL.set(key, u); if (_printURL.size > 60) _printURL.delete(_printURL.keys().next().value); }
    return u;
  }
  /** Most recent record print across all species (home wall frame). */
  function latestPrint(gs) {
    let out = null;
    for (const [id, r] of Object.entries(recs(gs))) if (r.best && (!out || r.best.ts > out.best.ts)) out = { id: Number(id), best: r.best };
    return out;
  }

  /* ---------------- celebratory moment ---------------- */
  function moment(id, best, prev) {
    const shell = document.getElementById('game-shell'); if (!shell) return;
    document.getElementById('cx-moment')?.remove();
    const def = FISH_TYPES[id] || {};
    const el = document.createElement('div');
    el.id = 'cx-moment'; el.className = 'cx-moment'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="cx-moment-in">
      <span class="cx-moment-print"><img alt="" src="${printURL(id, best)}"><i class="cx-moment-seal">纪录</i></span>
      <span class="cx-moment-txt"><b>新纪录！${esc(def.name)}</b><span class="tnum">${best.cm.toFixed(1)} cm${prev ? ` · 比上次大 ${(best.cm - prev.cm).toFixed(1)} cm` : ''}</span><small>外公帮你拓了一张鱼拓，收进了图鉴</small></span>
    </div>`;
    shell.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    try { AudioManager.sfxCoin?.(); } catch (e) { /* ignore */ }
    clearTimeout(moment._t);
    moment._t = setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, 5200);
  }

  return { info, grandpaNote, bookOrder, flatOrder, like, bounds, fit, drawFitted, fishURL, traitGenome, traitScale, TRAIT_LOCUS,
    paperURL, recs, sanitize, onCatch, printCanvas, printURL, latestPrint, moment, zoneName, seasonDate, hasF2, DPR };
})();

/* ==========================================================================
   UI (assigned onto UIManager)
   ========================================================================== */
(() => {
  const esc = s => _esc(s);
  const ICO = {
    pin: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z" fill="currentColor" fill-opacity=".2"/><circle cx="12" cy="10" r="2.2"/></svg>',
    ruler: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="8" width="19" height="8" rx="1.5" fill="currentColor" fill-opacity=".2"/><path d="M6 8v3M9.5 8v4.5M13 8v3M16.5 8v4.5"/></svg>',
    fight: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18c4-1 7-4 8-9l1-5" /><path d="M13 4l-3 1M13 4l2 2.5"/><path d="M12 9c3 0 6 2 8 5" stroke-dasharray="2 2.5"/></svg>',
    left: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    brush: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4l6 6-8 8H6v-6z" fill="currentColor" fill-opacity=".2"/><path d="M6 18l-2 2"/></svg>',
  };
  const ic = (n, s) => (typeof icon === 'function' ? icon(n, s) : '');
  const RAR = r => (typeof UI_RARITY_LABEL !== 'undefined' && UI_RARITY_LABEL[r]) || r;
  const cxState = { tab: 'book', homeTop: 0, id: null, raf: 0, lastId: null };

  // CSS paper texture
  function ensurePaper() {
    if (ensurePaper.done) return; ensurePaper.done = true;
    try { document.documentElement.style.setProperty('--cx-paper-tex', `url(${Codex.paperURL()})`); } catch (e) { /* ignore */ }
  }

  /* ---------- lazy fish images: render a few per frame ---------- */
  const queue = [];
  let pumping = false;
  function pump() {
    if (pumping) return; pumping = true;
    const step = () => {
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < 10) {
        const job = queue.shift();
        if (!job.el.isConnected) continue;
        try { job.el.src = job.make(); job.el.classList.add('ready'); } catch (e) { console.warn('codex art', e); }
      }
      if (queue.length) requestAnimationFrame(step); else pumping = false;
    };
    requestAnimationFrame(step);
  }
  function hydrate(root) {
    queue.length = 0;
    const R = Codex.recs();
    root.querySelectorAll('img[data-print]').forEach(el => {
      const id = +el.dataset.print, r = R[id];
      if (r && r.best) queue.push({ el, make: () => Codex.printURL(id, r.best) });
    });
    if (!Codex.hasF2()) { pump(); return; }
    root.querySelectorAll('img[data-cx]').forEach(el => {
      const [type, mode, W, H, gk, gv, k] = el.dataset.cx.split('|');
      const genes = gk === 'v' ? genomeForVariant(+type, gv) : gk === 't' ? Codex.traitGenome(+type, gv) : null;
      const fl = Codex.like(+type, genes, gk === 'v' ? gv : 'normal');
      queue.push({ el, make: () => Codex.fishURL(fl, +W, +H, mode, +k || 1) });
    });
    pump();
  }
  const art = (type, mode, W, H, gk = 'n', gv = '', k = 1, cls = '') => `<img class="cx-art ${cls}" alt="" data-cx="${type}|${mode}|${W}|${H}|${gk}|${gv}|${k}" width="${W}" height="${H}">`;

  /* ---------- home ---------- */
  UIManager._codex = function (gs) {
    ensurePaper(); this._cxStop();
    const el = this._c('codex'); if (!el) return;
    const total = Object.keys(FISH_TYPES).length;
    const got = id => !!gs.collection[id];
    const found = Object.keys(gs.collection).filter(k => FISH_TYPES[k]).length;
    const completed = Object.keys(gs.completedSpecies || {}).length;
    const R = Codex.recs(gs), printsN = Object.values(R).filter(r => r.best).length;
    const pct = Math.round(found / Math.max(1, total) * 100);
    const by = Codex.bookOrder();
    const tabs = `<div class="cx-tabs" role="tablist">
      <button role="tab" aria-selected="${cxState.tab === 'book'}" class="${cxState.tab === 'book' ? 'on' : ''}" onclick="UIManager._cxTab('book')">${ic('codex', 16)}物种图鉴</button>
      <button role="tab" aria-selected="${cxState.tab === 'prints'}" class="${cxState.tab === 'prints' ? 'on' : ''}" onclick="UIManager._cxTab('prints')">${ICO.brush}鱼拓<b class="tnum">${printsN}</b></button>
    </div>`;
    const cover = `<header class="cx-cover">
      <div class="cx-cover-ring" style="--p:${pct}"><span class="tnum">${pct}<small>%</small></span></div>
      <div class="cx-cover-txt">
        <div class="cx-kicker">外公留下的</div>
        <h3>海洋博物画册</h3>
        <p><span>收录 <b class="tnum">${found}</b>/${total}</span><span>全收集 <b class="tnum">${completed}</b></span><span>鱼拓 <b class="tnum">${printsN}</b></span><span class="cx-pearl">${ic('pearl', 14)}<b class="tnum">${gs.pearls || 0}</b></span></p>
      </div>
    </header>`;
    let body = '';
    if (cxState.tab === 'prints') body = this._cxPrintsHTML(gs);
    else {
      const chips = CODEX_GROUPS.filter(g => by[g.id].length).map(g => {
        const n = by[g.id].filter(got).length;
        return `<button class="cx-chip g-${g.id}" onclick="UIManager._cxJump('${g.id}')"><i></i>${g.name}<span class="tnum">${n}/${by[g.id].length}</span></button>`;
      }).join('');
      body = `<nav class="cx-chapnav" aria-label="章节">${chips}</nav>`;
      for (const g of CODEX_GROUPS) {
        const list = by[g.id]; if (!list.length) continue;
        const n = list.filter(got).length;
        body += `<section class="cx-chap g-${g.id}" id="cx-chap-${g.id}">
          <div class="cx-chap-h">
            <div class="cx-chap-t"><span class="cx-chap-no">${g.no}</span><h4>${g.name}</h4><span class="cx-chap-sub">${g.sub}</span></div>
            <div class="cx-chap-p"><span class="tnum">${n}<small>/${list.length}</small></span><div class="cx-bar"><i style="width:${Math.round(n / list.length * 100)}%"></i></div></div>
          </div>
          <div class="cx-grid">${list.map(id => this._cxCard(gs, id)).join('')}</div>
        </section>`;
      }
    }
    el.innerHTML = `<div class="cx-book">${cover}${tabs}${body}</div>`;
    hydrate(el);
  };
  UIManager._cxCard = function (gs, id) {
    const def = FISH_TYPES[id], has = !!gs.collection[id], cs = gs.completedSpecies || {}, cv = gs.collectionVariants || {};
    const no = `No.${String(id).padStart(2, '0')}`;
    if (!has) {
      const inf = Codex.info(id);
      return `<button class="cx-card is-locked" onclick="UIManager._codexDetail(${id})" aria-label="未发现的物种 ${no}">
        <span class="cx-card-no tnum">${no}</span>
        <span class="cx-card-art">${art(id, 'shadow', 156, 88)}</span>
        <span class="cx-card-name">未发现</span>
        <span class="cx-card-hint">${esc(inf.hint)}</span>
      </button>`;
    }
    const av = getVariantsForRarity(def.rarity), vn = av.filter(v => cv[`${id}_${v}`]).length;
    const rec = Codex.recs(gs)[id];
    return `<button class="cx-card r-${def.rarity}${cs[id] ? ' is-complete' : ''}" onclick="UIManager._codexDetail(${id})" aria-label="${esc(def.name)}">
      <span class="cx-card-no tnum">${no}</span>${cs[id] ? `<span class="cx-card-star" title="全收集">${ic('star', 12)}</span>` : ''}
      <span class="cx-card-art">${art(id, 'color', 156, 88)}</span>
      <span class="cx-card-name">${esc(def.name)}</span>
      <span class="cx-card-meta"><i class="cx-gem"></i>${RAR(def.rarity)}<span class="cx-dot">·</span><span class="tnum">花纹 ${vn}/${av.length}</span>${rec && rec.best ? `<span class="cx-dot">·</span><span class="tnum">${rec.best.cm.toFixed(0)}cm</span>` : ''}</span>
    </button>`;
  };
  UIManager._cxTab = function (t) { cxState.tab = t; const pc = this._c('codex'); if (pc) pc.scrollTop = 0; this._codex(Game.state); };
  UIManager._cxJump = function (g) {
    const pc = this._c('codex'), s = document.getElementById(`cx-chap-${g}`); if (!pc || !s) return;
    pc.scrollTo({ top: s.offsetTop - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  /* ---------- prints tab ---------- */
  UIManager._cxPrintsHTML = function (gs) {
    const R = Codex.recs(gs);
    const list = Object.entries(R).filter(([id, r]) => r.best && FISH_TYPES[id]).sort((a, b) => b[1].best.ts - a[1].best.ts);
    if (!list.length) return `<div class="cx-empty"><div class="cx-empty-paper">${ICO.brush}<p>还没有鱼拓。</p><p class="cx-hand">钓到一条比以前都大的鱼时，外公会教你拓一张——墨、宣纸，还有一枚红印。</p></div></div>`;
    return `<p class="cx-sub-note">每个物种保留你最大的那一条。点开可以看大图。</p><div class="cx-prints">${list.map(([id, r]) => `
      <button class="cx-print-card" onclick="UIManager._cxLightbox(${id})" aria-label="${esc(FISH_TYPES[id].name)} 鱼拓">
        <span class="cx-print-img"><img alt="" data-print="${id}"></span>
        <span class="cx-print-cap"><b>${esc(FISH_TYPES[id].name)}</b><span class="tnum">${r.best.cm.toFixed(1)} cm</span><small>${esc(Codex.seasonDate(r.best.day))}</small></span>
      </button>`).join('')}</div>`;
  };

  /* ---------- species page ---------- */
  UIManager._codexDetail = function (typeId, dir) {
    const gs = Game.state; if (!gs) return;
    typeId = Number(typeId);
    const def = FISH_TYPES[typeId]; if (!def) return;
    ensurePaper();
    const el = this._c('codex'); if (!el) return;
    if (cxState.id == null && el.querySelector('.cx-book')) cxState.homeTop = el.scrollTop;
    this._cxStop();
    cxState.id = typeId; cxState.lastId = typeId;
    const inf = Codex.info(typeId), has = !!gs.collection[typeId];
    const grp = CODEX_GROUPS.find(g => g.id === inf.group) || CODEX_GROUPS[0];
    const order = Codex.flatOrder(), idx = order.indexOf(typeId);
    const prev = order[(idx - 1 + order.length) % order.length], next = order[(idx + 1) % order.length];
    const nm = id => (gs.collection[id] ? FISH_TYPES[id].name : '未发现');
    const nav = `<div class="cx-topnav">
      <button class="cx-back" onclick="UIManager._cxHome()">${ic('back', 16)}画册</button>
      <span class="cx-pos tnum">${grp.name} · ${idx + 1}/${order.length}</span>
      <div class="cx-arrows">
        <button class="cx-arrow" onclick="UIManager._codexDetail(${prev},-1)" aria-label="上一种：${esc(nm(prev))}">${ICO.left}</button>
        <button class="cx-arrow" onclick="UIManager._codexDetail(${next},1)" aria-label="下一种：${esc(nm(next))}">${ICO.right}</button>
      </div>
    </div>`;
    const hero = `<div class="cx-hero g-${grp.id}${has ? '' : ' is-locked'}">
      <canvas class="cx-hero-cv" aria-hidden="true"></canvas>
      <div class="cx-hero-cap">
        <span class="cx-hero-no tnum">No.${String(typeId).padStart(2, '0')}</span>
        <h3>${has ? esc(def.name) : '？？？'}</h3>
        ${has ? `<span class="cx-rar r-${def.rarity}"><i class="cx-gem"></i>${RAR(def.rarity)}</span>` : ''}
      </div>
      <div class="cx-swipe-hint" aria-hidden="true">${ICO.left}<span>滑动翻页</span>${ICO.right}</div>
    </div>`;
    let html;
    if (!has) {
      html = `${nav}${hero}<div class="cx-locked-body">
        <div class="cx-note cx-note-hint"><div class="cx-note-h">外公的线索</div><p class="cx-hand">${esc(inf.hint)}</p></div>
        <div class="cx-sec"><div class="cx-sec-h">栖息地</div>${this._cxMap(inf, false)}</div>
        <p class="cx-sub-note">这一页还空着。钓到、潜水拍到或繁育出它，画册就会把它画下来。</p>
      </div>`;
    } else {
      const rec = Codex.recs(gs)[typeId];
      const cnt = Math.max(rec?.n || 0, gs.collection[typeId] || 0);
      const avg = (inf.cm[0] + inf.cm[1]) / 2;
      const seasons = inf.seasons ? inf.seasons.map(s => `<span class="cx-mini">${ic(s, 14)}${(SEASON_CONFIG[s] || {}).name || s}</span>`).join('') : `<span class="cx-mini">四季</span>`;
      const tcfg = typeof TIME_CONFIG !== 'undefined' ? TIME_CONFIG : {};
      const tIcon = { morning: 'sunrise', noon: 'noon', evening: 'sunset', night: 'night' };
      const times = inf.times ? inf.times.map(t => `<span class="cx-mini">${ic(tIcon[t] || t, 14)}${(tcfg[t] || {}).name || t}</span>`).join('') : `<span class="cx-mini">全天</span>`;
      const weather = inf.weather ? inf.weather.map(w => `<span class="cx-mini">${ic(w, 14)}${(WEATHER_TYPES[w] || {}).name || w}</span>`).join('') : `<span class="cx-mini">不限</span>`;
      const price = Math.round((def.basePrice || 5) * (typeof SELL_PRICE_MULT !== 'undefined' ? SELL_PRICE_MULT : 1));
      const kgTxt = v => (v >= 1 ? `${v.toFixed(v >= 10 ? 0 : 1)} kg` : `${Math.round(v * 1000)} g`);
      const chips = `<div class="cx-chips">
        <div class="cx-c"><span class="cx-c-k">${ic('time', 14)}季节</span><span class="cx-c-v">${seasons}</span></div>
        <div class="cx-c"><span class="cx-c-k">${ic('sunrise', 14)}时段</span><span class="cx-c-v">${times}</span></div>
        <div class="cx-c"><span class="cx-c-k">${ic('cloudy', 14)}天气</span><span class="cx-c-v">${weather}</span></div>
        <div class="cx-c"><span class="cx-c-k">${ic('bait', 14)}喜欢的饵</span><span class="cx-c-v">${esc(inf.bred ? '—' : inf.bait)}</span></div>
        <div class="cx-c"><span class="cx-c-k">${ICO.fight}搏斗风格</span><span class="cx-c-v">${esc(inf.fightLabel)}</span></div>
        <div class="cx-c"><span class="cx-c-k">${ICO.ruler}体长 · 体重</span><span class="cx-c-v tnum"><span class="cx-mini">${inf.cm[0]}–${inf.cm[1]} cm</span><span class="cx-mini">${kgTxt(inf.kg[0])}–${kgTxt(inf.kg[1])}</span></span></div>
        <div class="cx-c"><span class="cx-c-k">${ic('star', 14)}稀有度</span><span class="cx-c-v"><span class="cx-rar r-${def.rarity}"><i class="cx-gem"></i>${RAR(def.rarity)}</span></span></div>
        <div class="cx-c"><span class="cx-c-k">${ic('coin', 14)}参考价</span><span class="cx-c-v tnum">${price} 金币起</span></div>
      </div>`;
      const first = rec && rec.first, best = rec && rec.best;
      const mine = `<div class="cx-sec cx-mine"><div class="cx-sec-h">我的记录</div>
        <div class="cx-stats">
          <div class="cx-stat"><span class="k">${inf.bred ? '获得' : '钓到'}</span><span class="v tnum">${cnt}<small> 条</small></span></div>
          <div class="cx-stat"><span class="k">最大一条</span><span class="v tnum">${best ? `${best.cm.toFixed(1)}<small> cm</small>` : '—'}</span>${best ? `<span class="s tnum">${kgTxt(best.kg)}</span>` : ''}</div>
          <div class="cx-stat"><span class="k">第一次</span><span class="v">${first ? esc(Codex.seasonDate(first.day)) : '—'}</span>${first ? `<span class="s">${esc(Codex.zoneName(first.zone) || '水边')}</span>` : '<span class="s">更早以前</span>'}</div>
        </div>
        ${best ? `<button class="cx-print-inline" onclick="UIManager._cxLightbox(${typeId})" aria-label="查看鱼拓"><img alt="" data-print="${typeId}"><span class="cx-print-tag">${ICO.brush}我的鱼拓 · ${best.cm.toFixed(1)} cm</span></button>`
          : `<p class="cx-sub-note">${inf.bred ? '繁育出的鱼不会量尺寸。' : '下次钓到时会量一量尺寸，破纪录还会拓一张鱼拓。'}</p>`}
      </div>`;
      const notes = `<div class="cx-notes">
        <div class="cx-note cx-note-fact"><div class="cx-note-h">${ic('info', 14)}科普小知识</div><p>${esc(inf.fact)}</p></div>
        <div class="cx-note cx-note-gp"><div class="cx-note-h">外公的批注</div><p class="cx-hand">${esc(Codex.grandpaNote(typeId, inf))}</p></div>
      </div>`;
      html = `${nav}${hero}
        <div class="cx-ruler"><canvas class="cx-ruler-cv" aria-label="平均体长 ${avg.toFixed(0)} 厘米，和小雪比一比"></canvas></div>
        <div class="cx-cols">
          <div class="cx-col">
            <div class="cx-sec"><div class="cx-sec-h">栖息地</div>${this._cxMap(inf, true)}</div>
            ${chips}
            ${mine}
          </div>
          <div class="cx-col">${notes}</div>
        </div>
        ${this._cxVariantsHTML(gs, typeId)}
        ${this._cxTraitsHTML(gs, typeId)}`;
    }
    el.innerHTML = `<div class="cx-page${dir ? (dir > 0 ? ' slide-l' : ' slide-r') : ''}" data-id="${typeId}">${html}</div>`;
    el.scrollTop = 0;
    hydrate(el);
    this._cxBindSwipe(el.querySelector('.cx-page'));
    requestAnimationFrame(() => { this._cxHeroStart(typeId, has); if (has) this._cxRuler(typeId); });
  };
  UIManager.codexOpen = function (id, print) {
    if (this.active !== 'codex') this.openPanel('codex');
    this._codexDetail(id);
    if (print) setTimeout(() => this._cxLightbox(id), 350);
  };
  UIManager._cxHome = function () {
    this._cxStop(); cxState.id = null;
    this._codex(Game.state);
    const pc = this._c('codex'); if (pc) pc.scrollTop = cxState.homeTop || 0;
  };
  UIManager._cxStop = function () { cancelAnimationFrame(cxState.raf); cxState.raf = 0; cxState.id = null; document.querySelector('#panel-codex .cx-lightbox')?.remove(); };

  /* ---------- habitat mini map ---------- */
  UIManager._cxMap = function (inf, named) {
    const Z = typeof FISHING_ZONES !== 'undefined' ? FISHING_ZONES : [], P = typeof ZONE_MAP_POS !== 'undefined' ? ZONE_MAP_POS : {};
    const on = new Set(inf.zones);
    const blobs = Z.filter(z => P[z.id]).map(z => {
      const p = P[z.id], cx = p.x + p.w / 2, cy = (p.y + p.h / 2) * 0.6, rx = p.w / 2, ry = p.h * 0.3;
      return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="${on.has(z.id) ? 'on' : ''}"/>`;
    }).join('');
    const pins = Z.filter(z => P[z.id] && on.has(z.id)).map(z => {
      const p = P[z.id], cx = p.x + p.w / 2, cy = (p.y + p.h / 2) * 0.6;
      return `<g class="pin" transform="translate(${cx} ${cy})"><path d="M0 0c-3-4-4.6-6-4.6-8.4a4.6 4.6 0 0 1 9.2 0C4.6-6 3-4 0 0z"/><circle cy="-8.4" r="1.7"/></g>`;
    }).join('');
    const VR = typeof VOYAGE_ROUTES !== 'undefined' ? VOYAGE_ROUTES : [], routes = (inf.routes || []).map(r => VR.find(x => x.id === r)).filter(Boolean); // V4-C
    const names = (inf.zones.filter(z => !(routes.length && z === 'offshore')).map(z => `<span class="cx-zone">${ICO.pin}${esc(Codex.zoneName(z) || z)}</span>`).join('')
      + routes.map(r => `<span class="cx-zone cx-route">${ICO.pin}远航 · ${esc(r.name)}</span>`).join('')) || `<span class="cx-zone is-none">${inf.bred ? '只能通过繁育获得' : '神秘水域'}</span>`;
    return `<div class="cx-map"><svg viewBox="0 0 100 60" role="img" aria-label="栖息地地图"><rect x="0.5" y="0.5" width="99" height="59" rx="6" class="sea"/>
      <path class="land" d="M0 6 C8 4 12 10 10 18 S2 26 0 30Z M100 0 L100 18 C92 20 88 12 90 6 S96 0 100 0Z M60 60 C62 54 70 52 76 56 S84 60 86 60Z"/>${blobs}${pins}</svg>
      ${named ? `<div class="cx-zones">${names}</div>` : ''}</div>`;
  };

  /* ---------- pattern & gene collections (real fish) ---------- */
  UIManager._cxVariantsHTML = function (gs, id) {
    const def = FISH_TYPES[id], cv = gs.collectionVariants || {}, av = getVariantsForRarity(def.rarity);
    const n = av.filter(v => cv[`${id}_${v}`]).length;
    const cells = av.map(v => {
      const lit = !!cv[`${id}_${v}`];
      return `<div class="cx-vcell${lit ? ' on' : ''}">
        ${art(id, lit ? 'color' : 'sil', 96, 56, 'v', v)}
        <span class="cx-vlab"><i style="background:${VARIANT_DOT_COLORS[v]}"></i>${COLOR_VARIANT_LABELS[v] || v}</span>
      </div>`;
    }).join('');
    return `<div class="cx-sec"><div class="cx-sec-h">花纹收集<b class="tnum">${n}/${av.length}</b></div><div class="cx-vgrid">${cells}</div></div>`;
  };
  UIManager._cxTraitsHTML = function (gs, id) {
    const cv = gs.collectionVariants || {}, keys = Object.keys(GENE_TRAIT_LABELS);
    const seen = keys.filter(k => cv[`${id}_trait_${k}`]);
    const cells = keys.map(k => {
      const lit = !!cv[`${id}_trait_${k}`], sc = Codex.traitScale(k);
      return `<div class="cx-tcell${lit ? ' on' : ''}">${art(id, lit ? 'color' : 'sil', 72, 44, 't', k, sc)}<span>${lit ? GENE_TRAIT_LABELS[k] : '？'}</span></div>`;
    }).join('');
    return `<div class="cx-sec"><div class="cx-sec-h">基因性状<b class="tnum">${seen.length}/${keys.length}</b></div>
      <div class="cx-tgrid">${cells}</div>
      <p class="cx-sub-note">剪影是这个性状在它身上的样子。繁育能让隐藏的性状现身！</p></div>`;
  };
  // keep the old helper name working for any other caller
  UIManager._codexTraitsHTML = function (typeId) { return this._cxTraitsHTML(Game.state || { collectionVariants: {} }, typeId); };

  /* ---------- lightbox ---------- */
  UIManager._cxLightbox = function (id) {
    const r = Codex.recs()[id]; if (!r || !r.best) return;
    const panel = document.getElementById('panel-codex'); if (!panel) return;
    panel.querySelector('.cx-lightbox')?.remove();
    const lb = document.createElement('div');
    lb.className = 'cx-lightbox';
    lb.innerHTML = `<div class="cx-lb-inner"><img alt="${esc(FISH_TYPES[id].name)} 鱼拓" src="${Codex.printURL(id, r.best)}">
      <div class="cx-lb-cap"><b>${esc(FISH_TYPES[id].name)}</b><span class="tnum">${r.best.cm.toFixed(1)} cm · ${esc(Codex.seasonDate(r.best.day))} · ${esc(Codex.zoneName(r.best.zone) || '水边')}</span></div>
      <button class="btn cx-lb-close" onclick="this.closest('.cx-lightbox').remove()">${ic('close', 16)}收起</button></div>`;
    lb.addEventListener('click', e => { if (e.target === lb) lb.remove(); });
    panel.appendChild(lb);
    requestAnimationFrame(() => lb.classList.add('show'));
  };

  /* ---------- swipe + keys ---------- */
  UIManager._cxBindSwipe = function (page) {
    if (!page) return;
    let sx = 0, sy = 0, on = false;
    page.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; on = true; sx = e.clientX; sy = e.clientY; }, { passive: true });
    page.addEventListener('pointerup', e => {
      if (!on) return; on = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 64 && Math.abs(dy) < Math.abs(dx) * 0.6) {
        const order = Codex.flatOrder(), i = order.indexOf(+page.dataset.id), d = dx < 0 ? 1 : -1;
        this._codexDetail(order[(i + d + order.length) % order.length], d);
      }
    });
    page.addEventListener('pointercancel', () => { on = false; });
  };
  document.addEventListener('keydown', e => {
    if (UIManager.active !== 'codex' || !document.querySelector('#panel-codex .cx-page')) return;
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const order = Codex.flatOrder(), id = +document.querySelector('#panel-codex .cx-page').dataset.id, d = e.key === 'ArrowRight' ? 1 : -1;
    UIManager._codexDetail(order[(order.indexOf(id) + d + order.length) % order.length], d);
    e.preventDefault();
  });

  /* ---------- hero (animated fish in place) ---------- */
  const _bg = new Map();
  function heroBg(group, W, H, dpr) {
    const key = `${group}|${W}|${H}|${dpr}`; let c = _bg.get(key); if (c) return c;
    const g0 = CODEX_GROUPS.find(g => g.id === group) || CODEX_GROUPS[0];
    c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    const lg = g.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, g0.wash[0]); lg.addColorStop(0.55, g0.wash[1]); lg.addColorStop(1, g0.wash[2]);
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    // watercolour blooms
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) {
      const x = r() * W, y = r() * H, rr = 40 + r() * Math.max(W, H) * 0.35;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      const col = g0.dark ? (r() < 0.5 ? '60,90,140' : '20,40,70') : (r() < 0.5 ? '255,252,240' : '40,90,110');
      gr.addColorStop(0, `rgba(${col},${g0.dark ? 0.16 : 0.13})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    // sand / floor wash
    if (!g0.dark) { const fg = g.createLinearGradient(0, H * 0.82, 0, H); fg.addColorStop(0, 'rgba(232,216,181,0)'); fg.addColorStop(1, 'rgba(232,216,181,0.45)'); g.fillStyle = fg; g.fillRect(0, H * 0.8, W, H * 0.2); }
    // paper grain
    const tex = new Image(); tex.src = Codex.paperURL();
    try { const pat = g.createPattern(tex, 'repeat'); if (pat) { g.globalAlpha = 0.5; g.fillStyle = pat; g.fillRect(0, 0, W, H); g.globalAlpha = 1; } } catch (e) { /* not decoded yet */ }
    _bg.set(key, c); if (_bg.size > 12) _bg.delete(_bg.keys().next().value);
    return c;
  }
  let _caus = null;
  function caustics() {
    if (_caus) return _caus;
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); g.filter = 'blur(1.5px)'; g.strokeStyle = 'rgba(255,250,220,0.9)'; g.lineWidth = 2.2; g.lineCap = 'round';
    let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 36; i++) {
      const x = r() * S, y = r() * S, rad = 10 + r() * 22;
      g.beginPath();
      for (let a = 0; a <= 6.3; a += 0.5) { const q = rad * (0.75 + 0.35 * Math.sin(a * 3 + i)); const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q * 0.7; a ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath(); g.stroke();
    }
    _caus = c; return c;
  }
  UIManager._cxHeroStart = function (id, has) {
    const cv = document.querySelector('#panel-codex .cx-hero-cv'); if (!cv || !Codex.hasF2()) return;
    const inf = Codex.info(id), grp = inf.group;
    const fl = Codex.like(id, null, 'normal');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, dpr = 1;
    // V3-I: the animated hero follows the 画质 DPR cap (中 1.75 / 低 1.25; 高 keeps 2)
    const size = () => { const r = cv.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); dpr = Math.min(Codex.DPR(), typeof Quality !== 'undefined' ? Quality.dprCap() : 2); cv.width = W * dpr; cv.height = H * dpr; };
    size();
    const t0 = performance.now();
    let silC = null;
    const frame = now => {
      if (!cv.isConnected || UIManager.active !== 'codex') { cxState.raf = 0; return; }
      const r = cv.getBoundingClientRect(); if (Math.round(r.width) !== W) size();
      const t = (now - t0) / 1000, g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(heroBg(grp, W, H, dpr), 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // caustics
      const dark = grp === 'deep';
      if (!dark) {
        const C = caustics(); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.16;
        const ox = (t * 6) % 256, oy = (t * 3) % 256;
        for (let x = -256; x < W + 256; x += 256) for (let y = -256; y < H * 0.75; y += 256) g.drawImage(C, x + ox, y + oy * 0.4, 256, 256);
        g.globalAlpha = 0.09; for (let x = -256; x < W + 256; x += 256) for (let y = -256; y < H * 0.75; y += 256) g.drawImage(C, x - ox * 0.7 + 90, y - oy * 0.3 + 60, 256, 256);
        g.restore();
      } else {
        g.fillStyle = 'rgba(190,230,255,0.5)';
        for (let i = 0; i < 26; i++) { const x = (i * 97.3 + t * 4 * (1 + i % 3)) % W, y = (i * 53.7 + t * 6 + i * i) % H; g.globalAlpha = 0.25 + 0.25 * Math.sin(t + i); g.fillRect(x, y, 1.6, 1.6); }
        g.globalAlpha = 1;
      }
      const bob = reduce ? 0 : Math.sin(t * 1.1) * 4, drift = reduce ? 0 : Math.sin(t * 0.37) * 6;
      const top = 26, boxH = H - top - 34;
      if (has) {
        Codex.drawFitted(g, fl, 18, top, W - 36, boxH, { dpr, phase: reduce ? 1.6 : t * 3.2, time: t, swim: 0.55, dx: drift, dy: bob, fw: 0.84, fh: 0.8, halo: dark });
      } else {
        if (!silC || silC.width !== W * dpr) {
          silC = document.createElement('canvas'); silC.width = W * dpr; silC.height = H * dpr;
          const sg = silC.getContext('2d'); sg.scale(dpr, dpr);
          Codex.drawFitted(sg, fl, 18, top, W - 36, boxH, { dpr, phase: 1.6, swim: 0.4, fw: 0.84, fh: 0.8 });
          sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = dark ? 'rgba(150,175,200,0.32)' : 'rgba(20,40,60,0.42)'; sg.fillRect(0, 0, silC.width, silC.height);
        }
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(silC, drift * dpr, bob * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // little bubbles
      if (!reduce) { g.strokeStyle = dark ? 'rgba(200,230,255,0.35)' : 'rgba(255,255,255,0.6)'; g.lineWidth = 1;
        for (let i = 0; i < 6; i++) { const ph = (t * 0.12 + i / 6) % 1, x = W * (0.12 + 0.15 * i) + Math.sin(t + i) * 4, y = H - ph * H; g.globalAlpha = Math.sin(ph * Math.PI) * 0.8; g.beginPath(); g.arc(x, y, 1.5 + (i % 3), 0, 6.3); g.stroke(); }
        g.globalAlpha = 1; }
      if (reduce) { cxState.raf = 0; return; }
      cxState.raf = requestAnimationFrame(frame);
    };
    cancelAnimationFrame(cxState.raf);
    cxState.raf = requestAnimationFrame(frame);
  };

  /* ---------- ruler: average length vs 小雪 ---------- */
  UIManager._cxRuler = function (id) {
    const cv = document.querySelector('#panel-codex .cx-ruler-cv'); if (!cv || !Codex.hasF2()) return;
    const r = cv.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height), dpr = Codex.DPR();
    if (W < 10) return;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const inf = Codex.info(id), avg = (inf.cm[0] + inf.cm[1]) / 2;
    const fl = Codex.like(id, null, 'normal'), b = Codex.bounds(fl, 0.35);
    const base = H - 30, room = base - 30, need = avg * 1.08 + CODEX_CAT_CM * 1.25 + 8;
    const fishHcm = avg * b.h / b.w;
    // fit horizontally (fish + 小雪 side by side) and vertically (the taller of the two); centre if height-bound
    const pxcm = Math.min((W - 28) / need, room / Math.max(CODEX_CAT_CM * 1.12, fishHcm));
    const used = Math.max(need * pxcm, Math.min(W - 28, 200)), L = Math.round((W - used) / 2), R = L + used;
    const span = (R - L) / pxcm;
    const ink = '#3b3640', soft = 'rgba(59,54,64,0.55)';
    // ruler body
    g.fillStyle = '#f7e9c7'; g.strokeStyle = 'rgba(120,90,50,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(L - 6, base, R - L + 12, 22, 4); g.fill(); g.stroke();
    const major = [5, 10, 20, 50, 100, 200].find(v => v * pxcm >= 30) || 500, step = major / ([5, 50, 500].includes(major) ? 5 : 10) * (major / 10 * pxcm < 3 ? 2 : 1);
    g.strokeStyle = soft; g.fillStyle = ink; g.font = `600 10px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'top';
    for (let c = 0; c <= span; c += step) {
      const x = L + c * pxcm, mj = c % major === 0;
      g.beginPath(); g.moveTo(x, base); g.lineTo(x, base + (mj ? 9 : (c * 2) % major === 0 ? 6 : 3.5)); g.stroke();
      if (mj && x < R - 22) g.fillText(String(c), x, base + 10);
    }
    g.textAlign = 'right'; g.fillText('cm', R + 2, base + 10);
    // fish at average length (head right, tail at 0), resting just above the ruler
    const fishPx = avg * pxcm, s = fishPx / b.w;
    const m = _f2Model(fl, s * dpr);
    Fish2.draw(g, m, L - b.x0 * s, base - 8 - b.y1 * s, { phase: 1.6, time: 0.7, facing: 1, scale: s, swim: 0.35 });
    // span bracket
    g.strokeStyle = '#c4553e'; g.fillStyle = '#c4553e'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(L, base - 3); g.lineTo(L + fishPx, base - 3); g.stroke();
    g.beginPath(); g.moveTo(L, base - 7); g.lineTo(L, base + 1); g.moveTo(L + fishPx, base - 7); g.lineTo(L + fishPx, base + 1); g.stroke();
    // 小雪 (sitting, ~30 cm tall) at the far end
    const cs = CODEX_CAT_CM * pxcm / 64, cx = R - 30 * cs - 6;
    if (typeof Cat !== 'undefined') {
      g.save(); g.globalAlpha = 0.95;
      try { Cat.draw(g, cx, base - 1, { pose: 'sit', t: 1.2, scale: cs, facing: -1, mood: 'neutral' }); } catch (e) { /* ignore */ }
      g.restore();
    }
    // labels
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = ink;
    g.font = `700 13px ${getComputedStyle(document.body).fontFamily}`;
    const lab = `平均 ${avg.toFixed(avg < 10 ? 1 : 0)} cm`;
    g.fillText(lab, L, 16);
    g.font = `500 11px ${getComputedStyle(document.body).fontFamily}`; g.fillStyle = soft;
    const ratio = avg / CODEX_CAT_CM;
    const cmp = ratio >= 1.15 ? `约是小雪坐高的 ${ratio.toFixed(1)} 倍` : ratio <= 0.87 ? `约小雪坐高的 ${Math.round(ratio * 100)}%` : '和小雪坐着差不多高';
    g.fillText(cmp, L + g.measureText(lab).width + 64, 16);
  };
})();

/* ==========================================================================
   Wiring: catch records, save / load, home wall frame
   ========================================================================== */
GameBus.on('catch', fish => { try { Codex.onCatch(fish); } catch (e) { console.warn('codex record', e); } });

(() => {
  // state: every new game / load gets gs.codexRecords (old saves: {})
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._v3bPending; this._v3bPending = null;
    if (gs) gs.codexRecords = Codex.sanitize(pend || gs.codexRecords);
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v3bPending = null; return origNew.apply(this, arguments); };
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.codexRecords) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.codexRecords = JSON.parse(JSON.stringify(gs.codexRecords)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('codex save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const rec = data && data.codexRecords && typeof data.codexRecords === 'object' ? data.codexRecords : null;
    const d = origMigrate.call(this, data);
    Game._v3bPending = rec;
    return d;
  };
})();

// Home wall: the latest record print hangs in a little frame between the photo and the clock.
(() => {
  if (typeof HomeScene === 'undefined' || !HomeScene.prototype._drawWallDecor) return;
  const orig = HomeScene.prototype._drawWallDecor;
  let cache = { key: '', c: null };
  HomeScene.prototype._drawWallDecor = function (ctx, m) {
    orig.call(this, ctx, m);
    try {
      const lp = Codex.latestPrint(this.gs || Game.state); if (!lp) return;
      const key = `${lp.id}|${lp.best.ts}`;
      if (cache.key !== key) cache = { key, c: Codex.printCanvas(lp.id, lp.best) };
      const x = 146, y = -378, w = 80, h = 54;
      ctx.save();
      ctx.fillStyle = 'rgba(80,50,30,0.2)'; ctx.fillRect(x + 3, y + 4, w, h);
      ctx.fillStyle = '#6e4a32'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#f4ead4'; ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      ctx.drawImage(cache.c, x + 6, y + 6, w - 12, h - 12);
      ctx.strokeStyle = 'rgba(255,240,210,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.restore();
    } catch (e) { /* decoration only */ }
  };
})();
