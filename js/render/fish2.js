'use strict';
// AquaWorld — Fish 2.0 procedural renderer
// Spine-based fish: pattern is painted once into a body-space texture (u = head→tail, v = dorsal→ventral),
// then drawn every frame as thin slices laid along a spine carrying a travelling swim wave,
// so stripes/spots bend with the body. Fins are separate soft polygons with phase lag.

const Fish2 = (() => {
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const hsl = (c, dl = 0, a = 1, ds = 0) =>
    `hsla(${c.h.toFixed(1)},${clamp(c.s + ds, 0, 100).toFixed(1)}%,${clamp(c.l + dl, 0, 100).toFixed(1)}%,${a})`;

  // Deterministic RNG so a fish's pattern never changes between redraws.
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Smooth value noise (1D/2D) for organic pattern edges.
  function noise2(seed) {
    const r = rng(seed), P = Array.from({ length: 256 }, () => r());
    const h = (x, y) => P[(x * 73856093 ^ y * 19349663) & 255];
    const sm = t => t * t * (3 - 2 * t);
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      return lerp(lerp(h(xi, yi), h(xi + 1, yi), xf), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), xf), yf);
    };
  }

  // ── Body profiles: half-depth along s (0 = snout, 1 = tail root), [s, top, bottom] ──
  const PROFILES = {
    slender:  [[0, 0, 0], [0.06, 0.4, 0.38], [0.13, 0.72, 0.68], [0.25, 0.95, 0.9], [0.5, 1, 0.95], [0.75, 0.62, 0.6], [0.92, 0.3, 0.3], [1, 0.26, 0.26]],
    standard: [[0, 0, 0], [0.07, 0.5, 0.48], [0.14, 0.78, 0.76], [0.3, 1, 1], [0.55, 0.92, 0.95], [0.8, 0.5, 0.5], [0.93, 0.28, 0.28], [1, 0.25, 0.25]],
    deep:     [[0, 0, 0], [0.08, 0.55, 0.5], [0.16, 0.85, 0.78], [0.35, 1, 1], [0.6, 0.9, 0.92], [0.82, 0.45, 0.45], [0.94, 0.22, 0.22], [1, 0.2, 0.2]],
    round:    [[0, 0, 0], [0.07, 0.56, 0.55], [0.15, 0.86, 0.86], [0.32, 1, 1.05], [0.6, 0.95, 1], [0.84, 0.55, 0.55], [0.95, 0.3, 0.3], [1, 0.27, 0.27]],
  };
  function profileAt(prof, s) {
    for (let i = 1; i < prof.length; i++) {
      if (s <= prof[i][0]) {
        const a = prof[i - 1], b = prof[i], t = (s - a[0]) / (b[0] - a[0] || 1);
        const e = (1 - Math.cos(t * Math.PI)) / 2; // cosine ease → smooth outline
        let top = lerp(a[1], b[1], e), bot = lerp(a[2], b[2], e);
        if (s < 0.07) { const k = Math.pow(s / 0.07, 0.6); top = Math.max(top, prof[1][1] * k); bot = Math.max(bot, prof[1][2] * k); } // rounded snout
        return [top, bot];
      }
    }
    const l = prof[prof.length - 1]; return [l[1], l[2]];
  }
  function blendProfiles(a, b, t) { // continuous body-shape genetics
    const out = [];
    for (let i = 0; i <= 20; i++) {
      const s = i / 20, pa = profileAt(PROFILES[a], s), pb = profileAt(PROFILES[b], s);
      out.push([s, lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t)]);
    }
    return out;
  }

  /*
   * Phenotype (what genes will produce in phase 3):
   * { length, depth, body:'standard'|..|{a,b,t}, base:{h,s,l}, second:{h,s,l}, belly:{h,s,l}?,
   *   pattern:{type, scale, intensity, seed}, tail:'round'|'fan'|'fork'|'veil'|'lyre',
   *   finLen, dorsal, anal, special:{glow,albino,metallic,ghost}, eye:{h,s,l}, swim }
   */
  function normalize(p) {
    const q = Object.assign({ length: 110, depth: 0.42, body: 'standard', tail: 'fork', finLen: 1, dorsal: 1, anal: 1, swim: 1 }, p);
    q.base = Object.assign({ h: 30, s: 80, l: 55 }, p.base);
    q.second = Object.assign({ h: (q.base.h + 180) % 360, s: 70, l: 30 }, p.second);
    q.belly = Object.assign({ h: q.base.h, s: Math.max(0, q.base.s - 35), l: Math.min(92, q.base.l + 28) }, p.belly);
    q.pattern = Object.assign({ type: 'none', scale: 1, intensity: 1, seed: 1 }, p.pattern);
    q.special = Object.assign({}, p.special);
    q.eye = Object.assign({ h: 45, s: 60, l: 60 }, p.eye);
    if (q.special.albino) {
      q.base = { h: 350, s: 25, l: 86 }; q.second = { h: 20, s: 60, l: 74 }; q.belly = { h: 350, s: 10, l: 94 };
      q.eye = { h: 355, s: 85, l: 50 };
    }
    q.profile = typeof q.body === 'string' ? PROFILES[q.body] : blendProfiles(q.body.a, q.body.b, q.body.t);
    return q;
  }

  // ── Texture painting (body space) ──
  const TEX_K = 2.2; // texture px per model px (crisp on retina)

  function silhouette(g, ph, TW, TH) {
    const mid = TH / 2, hh = TH / 2 * 0.98, N = 48;
    g.beginPath();
    for (let i = 0; i <= N; i++) { const s = i / N, [top] = profileAt(ph.profile, s); g.lineTo((1 - s) * TW, mid - top * hh); }
    for (let i = N; i >= 0; i--) { const s = i / N, [, bot] = profileAt(ph.profile, s); g.lineTo((1 - s) * TW, mid + bot * hh); }
    g.closePath();
  }

  function paintPattern(g, ph, TW, TH) {
    const P = ph.pattern, r = rng(P.seed), n = noise2(P.seed * 7 + 3), sc = clamp(P.scale, 0.4, 2.2);
    const col = (dl = 0, a = 1) => hsl(ph.second, dl, a * clamp(P.intensity, 0.2, 1));
    g.save();
    switch (P.type) {
      case 'vbars': { // 竖条：沿身体的竖向色带，边缘有机抖动
        const count = Math.round(lerp(3, 8, 1 - (sc - 0.4) / 1.8));
        for (let i = 0; i < count; i++) {
          const cx = TW * (0.14 + 0.78 * (i + 0.5) / count), w = TW / count * 0.38 * (0.8 + r() * 0.4);
          g.beginPath();
          for (let y = 0; y <= TH; y += 3) g.lineTo(cx + (n(i * 3, y / 14) - 0.5) * w * 0.9 - w / 2, y);
          for (let y = TH; y >= 0; y -= 3) g.lineTo(cx + (n(i * 3 + 1, y / 14) - 0.5) * w * 0.9 + w / 2, y);
          g.fillStyle = col(0, 0.92); g.fill();
        }
        break;
      }
      case 'hstripe': { // 横纹：沿体长的水平条带
        const count = Math.round(lerp(2, 5, 1 - (sc - 0.4) / 1.8));
        for (let i = 0; i < count; i++) {
          const cy = TH * (0.25 + 0.5 * (i + 0.5) / count), w = TH * 0.07 * (sc * 0.8 + 0.4);
          g.beginPath();
          for (let x = 0; x <= TW; x += 3) g.lineTo(x, cy + (n(x / 22, i * 5) - 0.5) * w - w / 2);
          for (let x = TW; x >= 0; x -= 3) g.lineTo(x, cy + (n(x / 22, i * 5 + 2) - 0.5) * w + w / 2);
          g.fillStyle = col(0, 0.9); g.fill();
        }
        break;
      }
      case 'spots': { // 斑点
        const count = Math.round(lerp(70, 14, (sc - 0.4) / 1.8));
        for (let i = 0; i < count; i++) {
          const x = r() * TW, y = TH * (0.12 + r() * 0.76), rad = TH * 0.035 * sc * (0.6 + r() * 0.9);
          g.beginPath(); g.ellipse(x, y, rad * 1.15, rad, r() * 3, 0, TAU); g.fillStyle = col(r() * 10 - 5, 0.95); g.fill();
        }
        break;
      }
      case 'calico': { // 花斑：两色不规则大色块
        const blobs = Math.round(lerp(10, 4, (sc - 0.4) / 1.8));
        const colors = [col(0, 0.95), hsl({ h: 0, s: 0, l: 12 }, 0, 0.85 * P.intensity), hsl({ h: ph.base.h, s: 20, l: 94 }, 0, 0.9)];
        for (let i = 0; i < blobs; i++) {
          const cx = r() * TW, cy = TH * (0.1 + r() * 0.8), R = TH * (0.14 + r() * 0.2) * sc, k = 18;
          g.beginPath();
          for (let j = 0; j <= k; j++) { const a = j / k * TAU, rr = R * (0.6 + n(i * 9 + Math.cos(a) * 1.5, Math.sin(a) * 1.5) * 0.8); g.lineTo(cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a) * rr); }
          g.fillStyle = colors[i % 3]; g.fill();
        }
        break;
      }
      case 'marble': { // 大理石：流动的波纹
        const img = g.getImageData(0, 0, TW, TH), d = img.data, f = 0.055 / sc, c = hslToRgb(ph.second);
        for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
          const v = Math.sin(x * f + n(x / 30, y / 30) * 7 + y * f * 0.4);
          const a = clamp((v - 0.15) * 2.2, 0, 1) * P.intensity, i = (y * TW + x) * 4;
          if (d[i + 3] === 0) continue;
          d[i] = lerp(d[i], c[0], a); d[i + 1] = lerp(d[i + 1], c[1], a); d[i + 2] = lerp(d[i + 2], c[2], a);
        }
        g.putImageData(img, 0, 0);
        break;
      }
      case 'gradient': { // 渐变：头到尾换色（如嫩绿→蓝绿→天蓝）
        const gr = g.createLinearGradient(TW, 0, 0, 0);
        gr.addColorStop(0, hsl(ph.base, 0, 0)); gr.addColorStop(0.45, hsl(ph.second, 0, 0.55 * P.intensity)); gr.addColorStop(1, hsl(ph.second, 4, 0.95 * P.intensity));
        g.fillStyle = gr; g.fillRect(0, 0, TW, TH);
        break;
      }
      case 'reticulate': { // 网纹：鳞片网格
        const cell = TH * 0.11 * sc;
        g.strokeStyle = col(-6, 0.85); g.lineWidth = cell * 0.22;
        for (let y = -cell; y < TH + cell; y += cell * 0.75) {
          const off = (Math.round(y / (cell * 0.75)) % 2) * cell / 2;
          for (let x = -cell; x < TW + cell; x += cell) { g.beginPath(); g.arc(x + off, y, cell * 0.55, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
        }
        break;
      }
    }
    g.restore();
  }

  function hslToRgb(c) {
    const s = c.s / 100, l = c.l / 100, k = n => (n + c.h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }

  function build(phenotype) {
    const ph = normalize(phenotype);
    const L = ph.length, Hd = L * ph.depth; // model units: body length, max body depth
    const TW = Math.ceil(L * TEX_K), TH = Math.ceil(Hd * TEX_K);
    const tex = document.createElement('canvas'); tex.width = TW; tex.height = TH;
    const g = tex.getContext('2d', { willReadFrequently: ph.pattern.type === 'marble' });
    silhouette(g, ph, TW, TH); g.save(); g.clip();

    // 1. Countershading: darker back, pale belly (how real fish are coloured).
    const cs = g.createLinearGradient(0, 0, 0, TH);
    cs.addColorStop(0, hsl(ph.base, -16, 1, 6)); cs.addColorStop(0.42, hsl(ph.base)); cs.addColorStop(0.72, hsl(ph.base, 6)); cs.addColorStop(1, hsl(ph.belly));
    g.fillStyle = cs; g.fillRect(0, 0, TW, TH);
    // 2. Genetic pattern.
    paintPattern(g, ph, TW, TH);
    // 3. Fine scale texture (very subtle).
    g.globalAlpha = 0.07; g.strokeStyle = '#000'; g.lineWidth = 1;
    const sc = TH * 0.06;
    for (let row = 0, y = sc * 0.5; y < TH; y += sc * 0.8, row++) {
      for (let x = (row % 2) * sc / 2; x < TW * 0.82; x += sc) { g.beginPath(); g.arc(x, y, sc * 0.5, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke(); }
    }
    g.globalAlpha = 1;
    // 4. Lateral line.
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = Math.max(1, TH * 0.012);
    g.beginPath(); g.moveTo(TW * 0.8, TH * 0.4); g.quadraticCurveTo(TW * 0.45, TH * 0.36, TW * 0.08, TH * 0.5); g.stroke();
    // 5. Gill cover + darker head.
    const gx = TW * 0.79;
    g.strokeStyle = hsl(ph.base, -28, 0.45); g.lineWidth = Math.max(1.2, TH * 0.022);
    g.beginPath(); g.ellipse(gx + TW * 0.05, TH * 0.5, TW * 0.05, TH * 0.32, 0, -Math.PI / 2, Math.PI / 2, true); g.stroke();
    // 6. Soft volume: inner rim shadow + gentle top-front sheen (no harsh white centre).
    g.restore(); g.save(); silhouette(g, ph, TW, TH); g.clip();
    g.strokeStyle = 'rgba(0,10,25,0.28)'; g.lineWidth = TH * 0.16; g.filter = `blur(${(TH * 0.05).toFixed(1)}px)`;
    silhouette(g, ph, TW, TH); g.stroke(); g.filter = 'none';
    const sh = g.createRadialGradient(TW * 0.68, TH * 0.3, 0, TW * 0.68, TH * 0.3, TH * 0.6);
    sh.addColorStop(0, `rgba(255,255,255,${ph.special.metallic ? 0.42 : 0.14})`); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, 0, TW, TH);
    if (ph.special.metallic) { // metallic: bright longitudinal sheen band
      const mb = g.createLinearGradient(0, TH * 0.25, 0, TH * 0.6);
      mb.addColorStop(0, 'rgba(255,255,255,0)'); mb.addColorStop(0.5, 'rgba(255,250,235,0.32)'); mb.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = mb; g.fillRect(0, 0, TW, TH);
    }
    g.restore();
    // 7. Thin outline for legibility on busy backgrounds.
    g.strokeStyle = hsl(ph.base, -35, 0.5); g.lineWidth = 1.2; silhouette(g, ph, TW, TH); g.stroke();

    const fc = ph.second.l > 35 ? lerpColor(ph.base, ph.second, 0.65) : ph.base;
    const finC = { h: fc.h, s: Math.max(fc.s, 45), l: clamp(Math.max(fc.l, 58), 0, 82) };
    return { ph, L, Hd, tex, TW, TH, finColor: hsl(finC, 0, 0.58), finRay: hsl(finC, -22, 0.4) };
  }
  function lerpColor(a, b, t) { let dh = ((b.h - a.h + 540) % 360) - 180; return { h: (a.h + dh * t + 360) % 360, s: lerp(a.s, b.s, t), l: lerp(a.l, b.l, t) }; }

  // ── Spine & drawing ──
  const SLICES = 26;
  function spine(m, s, t, o) {
    const L = m.L, A = L * 0.055 * o.swim, k = 1.1, w = o.freq;
    const env = 0.06 + 0.94 * s * s;
    const y = A * env * Math.sin(TAU * (s * k) - w * t) + o.bend * s * s * L * 0.45;
    return [L * (0.5 - s), y];
  }
  function frameAt(m, s, t, o) { // point + tangent angle (tail→head direction)
    const e = 0.012, a = spine(m, clamp(s - e, 0, 1), t, o), b = spine(m, clamp(s + e, 0, 1), t, o), p = spine(m, s, t, o);
    return { x: p[0], y: p[1], ang: Math.atan2(a[1] - b[1], a[0] - b[0]) };
  }
  function edge(m, s, t, o, side) { // side -1 = dorsal, +1 = ventral, returns body outline point
    const f = frameAt(m, s, t, o), [top, bot] = profileAt(m.ph.profile, s), hh = m.Hd / 2 * 0.98 * (side < 0 ? top : bot);
    return [f.x - Math.sin(f.ang) * hh * side * -1, f.y + Math.cos(f.ang) * hh * side];
  }

  function finPoly(ctx, m, t, o, s0, s1, side, height, lagK, colA) {
    const N = 10, base = [], tip = [];
    for (let i = 0; i <= N; i++) {
      const s = lerp(s0, s1, i / N), e = edge(m, s, t, o, side), f = frameAt(m, s, t, o);
      const shape = Math.sin(Math.PI * Math.pow(i / N, 0.8)) * (0.5 + 0.5 * i / N);
      const flutter = Math.sin(o.freq * t * 1.1 - s * lagK) * 0.18;
      const nx = -Math.sin(f.ang) * side * -1, ny = Math.cos(f.ang) * side;
      const hgt = height * shape;
      base.push(e); tip.push([e[0] + nx * hgt + Math.cos(f.ang) * hgt * (0.35 + flutter) * -1, e[1] + ny * hgt + Math.sin(f.ang) * hgt * flutter]);
    }
    ctx.beginPath(); base.forEach(p => ctx.lineTo(p[0], p[1]));
    for (let i = tip.length - 1; i >= 0; i--) ctx.lineTo(tip[i][0], tip[i][1]);
    ctx.closePath(); ctx.fillStyle = colA; ctx.fill();
    ctx.strokeStyle = m.finRay; ctx.lineWidth = 0.7;
    for (let i = 1; i < N; i += 2) { ctx.beginPath(); ctx.moveTo(base[i][0], base[i][1]); ctx.lineTo(tip[i][0], tip[i][1]); ctx.stroke(); }
  }

  function drawTail(ctx, m, t, o) {
    const ph = m.ph, a = frameAt(m, 0.97, t, o), root = spine(m, 1, t, o);
    const len = m.L * 0.34 * ph.finLen, spread = m.Hd * 0.62 * (ph.tail === 'fan' ? 1.35 : 1);
    const sway = Math.sin(o.freq * t - 2.4) * 0.14 * o.swim;
    ctx.save(); ctx.translate(root[0], root[1]); ctx.rotate(a.ang * 0.6 + Math.PI + sway);
    ctx.fillStyle = m.finColor; ctx.strokeStyle = m.finRay; ctx.lineWidth = 0.7;
    const rays = [];
    ctx.beginPath(); ctx.moveTo(0, -m.Hd * 0.1);
    if (ph.tail === 'fork') {
      ctx.quadraticCurveTo(len * 0.5, -spread * 0.4, len, -spread * 0.62); ctx.quadraticCurveTo(len * 0.62, -spread * 0.12, len * 0.55, 0);
      ctx.quadraticCurveTo(len * 0.62, spread * 0.12, len, spread * 0.62); ctx.quadraticCurveTo(len * 0.5, spread * 0.4, 0, m.Hd * 0.1);
      rays.push([len, -spread * 0.6], [len * 0.6, -spread * 0.15], [len * 0.6, spread * 0.15], [len, spread * 0.6]);
    } else if (ph.tail === 'lyre') {
      ctx.quadraticCurveTo(len * 0.7, -spread * 0.5, len * 1.5, -spread * 0.75); ctx.quadraticCurveTo(len * 0.7, -spread * 0.1, len * 0.5, 0);
      ctx.quadraticCurveTo(len * 0.7, spread * 0.1, len * 1.5, spread * 0.75); ctx.quadraticCurveTo(len * 0.7, spread * 0.5, 0, m.Hd * 0.1);
      rays.push([len * 1.4, -spread * 0.7], [len * 1.4, spread * 0.7]);
    } else if (ph.tail === 'veil') { // 飘尾：多段滞后摆动，像裙摆
      const N = 8, top = [], bot = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, lag = Math.sin(o.freq * t * 0.9 - u * 3.2) * u * spread * 0.35;
        top.push([u * len * 1.7, -spread * (0.15 + u * 0.75) + lag]); bot.push([u * len * 1.7, spread * (0.15 + u * 0.9) + lag]);
      }
      top.forEach(p => ctx.lineTo(p[0], p[1]));
      for (let i = N; i >= 0; i--) { const p = bot[i], wob = i === N ? 0 : 0; ctx.lineTo(p[0] + wob, p[1]); }
      for (let i = 1; i < N; i++) rays.push([top[i][0] * 0.5 + bot[i][0] * 0.5, (top[i][1] + bot[i][1]) / 2 + (i % 2 ? -1 : 1) * spread * 0.3]);
      top.forEach((p, i) => i % 2 && rays.push(p)); bot.forEach((p, i) => i % 2 && rays.push(p));
    } else { // round / fan
      const R = ph.tail === 'fan' ? 1.1 : 0.9;
      ctx.bezierCurveTo(len * 0.5, -spread * 0.55 * R, len * 1.05, -spread * 0.6 * R, len * 1.02, 0);
      ctx.bezierCurveTo(len * 1.05, spread * 0.6 * R, len * 0.5, spread * 0.55 * R, 0, m.Hd * 0.1);
      for (let i = -2; i <= 2; i++) rays.push([len * 0.98, spread * 0.24 * i * R]);
    }
    ctx.closePath(); ctx.fill();
    rays.forEach(p => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p[0] * 0.92, p[1] * 0.92); ctx.stroke(); });
    ctx.restore();
  }

  function drawBody(ctx, m, t, o) {
    const segS = 1 / SLICES, kInv = 1 / TEX_K, sw = m.TW / SLICES;
    for (let i = 0; i < SLICES; i++) {
      const s0 = i * segS, s1 = s0 + segS, a = spine(m, s0, t, o), b = spine(m, s1, t, o);
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
      const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      ctx.drawImage(m.tex, (1 - s1) * m.TW, 0, sw, m.TH, -len / 2 - 0.6, -m.TH * kInv / 2, len + 1.2, m.TH * kInv);
      ctx.restore();
    }
  }

  function drawEye(ctx, m, t, o) {
    const f = frameAt(m, 0.11, t, o), [top] = profileAt(m.ph.profile, 0.11), r = Math.max(2.2, m.Hd * 0.085);
    const off = m.Hd / 2 * top * 0.32;
    const ex = f.x + Math.sin(f.ang) * off, ey = f.y - Math.cos(f.ang) * off;
    ctx.beginPath(); ctx.arc(ex, ey, r, 0, TAU); ctx.fillStyle = hsl(m.ph.eye); ctx.fill();
    ctx.beginPath(); ctx.arc(ex + r * 0.15, ey, r * 0.62, 0, TAU); ctx.fillStyle = m.ph.special.albino ? '#c0152a' : '#0b0d14'; ctx.fill();
    ctx.beginPath(); ctx.arc(ex + r * 0.38, ey - r * 0.32, r * 0.24, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
  }

  function drawPectoral(ctx, m, t, o) {
    const f = frameAt(m, 0.25, t, o), ln = m.Hd * 0.3 * Math.min(1.3, m.ph.finLen);
    ctx.save(); ctx.translate(f.x, f.y + m.Hd * 0.1); ctx.rotate(f.ang + Math.PI + 0.55 + Math.sin(o.freq * t * 1.7) * 0.3);
    ctx.globalAlpha *= 0.75;
    ctx.beginPath(); ctx.moveTo(0, -ln * 0.08);
    ctx.quadraticCurveTo(ln * 0.7, -ln * 0.32, ln, -ln * 0.05); ctx.quadraticCurveTo(ln * 0.75, ln * 0.2, 0, ln * 0.08);
    ctx.fillStyle = m.finColor; ctx.fill(); ctx.strokeStyle = m.finRay; ctx.lineWidth = 0.6;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ln * 0.92, -ln * 0.06 + i * ln * 0.1); ctx.stroke(); }
    ctx.restore();
  }

  /*
   * draw(ctx, model, x, y, opts) — opts: { t, facing:±1, scale, swim (0..1.5 intensity), freq, bend (-1..1 turning curvature) }
   */
  function draw(ctx, m, x, y, opts = {}) {
    const o = { t: 0, facing: 1, scale: 1, swim: m.ph.swim, freq: 5.5, bend: 0, ...opts };
    const t = o.t, ph = m.ph;
    ctx.save(); ctx.translate(x, y); ctx.scale(o.facing * o.scale, o.scale);
    if (ph.special.glow) {
      const pulse = 0.55 + 0.25 * Math.sin(t * 2.2), R = m.L * 0.75;
      const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      gl.addColorStop(0, hsl({ h: ph.special.glowHue ?? 185, s: 100, l: 60 }, 0, 0.45 * pulse)); gl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.6, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (ph.special.ghost) ctx.globalAlpha = 0.55;
    const fc = m.finColor;
    finPoly(ctx, m, t, o, 0.3, 0.68, -1, m.Hd * 0.42 * ph.dorsal * (ph.finLen > 1.3 ? 1.5 : 1), 4, fc); // 背鳍
    finPoly(ctx, m, t, o, 0.58, 0.82, 1, m.Hd * 0.32 * ph.anal * (ph.finLen > 1.3 ? 1.6 : 1), 4, fc);  // 臀鳍
    drawTail(ctx, m, t, o);
    drawBody(ctx, m, t, o);
    if (ph.special.ghost) { // visible skeleton
      ctx.globalAlpha = 0.5; ctx.strokeStyle = 'rgba(230,240,255,0.8)'; ctx.lineWidth = 1.1; ctx.beginPath();
      for (let i = 0; i <= 20; i++) { const p = spine(m, 0.12 + i / 20 * 0.86, t, o); ctx.lineTo(p[0], p[1]); } ctx.stroke();
      for (let i = 2; i < 18; i += 2) { const s = 0.15 + i / 20 * 0.8, a = edge(m, s, t, o, -1), b = edge(m, s, t, o, 1), p = spine(m, s, t, o); ctx.beginPath(); ctx.moveTo(lerp(p[0], a[0], 0.8), lerp(p[1], a[1], 0.8)); ctx.lineTo(p[0], p[1]); ctx.lineTo(lerp(p[0], b[0], 0.7), lerp(p[1], b[1], 0.7)); ctx.stroke(); }
      ctx.globalAlpha = 0.55;
    }
    drawPectoral(ctx, m, t, o);
    drawEye(ctx, m, t, o);
    ctx.restore();
  }

  return { build, draw, PROFILES, normalize };
})();
