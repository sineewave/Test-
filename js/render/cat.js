'use strict';
// AquaWorld — 团子 V4-R：「4B 雨夜蓝斗篷·小渔夫」（程序化绘制，取代阶段 5 的白猫）
/* ============================================
   CAT  (the protagonist, approved design 4B from tools/cat_proto3)
   Storybook ink lines, half-lidded warm eyes, a teal oilskin cloak with an upturned sou'wester hood
   (mustard underside), a satchel with a brass fish charm, a caged storm lantern hung on the hooked tail tip,
   a small teal collar with a brass fish tag. Under the cloak: a chibi upright cat (head : body ≈ 1 : 1.2).

   Cat.draw(ctx, x, y, opts)        — same public API as before (callers keep working)
     x,y     ground point under the cat (pose 'swim': the body centre)
     pose    'idle' | 'stand' | 'sit' | 'walk' | 'run' | 'sleep' | 'yawn' | 'hop' | 'celebrate' | 'fish'
             | 'cast' | 'reel' | 'swim'
             ('sit' = seated; 'idle' = standing; 'fish' = standing, paws on opts.grip, leaning by opts.tension;
              'hop' = cheering hop, with opts.fish = { col, fin } it lifts a fish over its head)
     t, scale (1 ≈ 62 px from the ground to the ear tips), facing (1 right / -1 left)
     mood    'neutral' | 'happy' | 'sad' | 'tense' | 'sleepy' | 'proud'   (→ the 6 expressions)
     expr    explicit expression: 'happy' 开心 | 'surprise' 惊讶 | 'serious' 认真 | 'sleepy' 困 | 'sad' 委屈
             | 'smug' 得意 | 'drowsy' (default, half-lidded) | 'focus'   (+ swim-only: curious/startled/puff/hurt/pet/proud)
     light   0..1 scene light (< 1 tints toward the night ambient);  tint  explicit rgba overlay
     lantern true / false / undefined (auto: GameEvents.isNight()) — the lantern glows and lights the scene
     outfit  Wardrobe.look(...) — { hat, body, bodyItem, acc, ice }; no clothes item = the cloak (default)
     coat    'white' | 'tabby' | 'cow' | 'calico'  (default: Game.state.player.coat, else 'white')
   Swim opts (dive) are unchanged: phase, paddle, dash, pitch, bank, tailLag, turn, flow, look, lookY, act, actK,
     item, poseKind, reachY, fluff, bubble, gear, lite, hurt, surface.
   Performance: the head and the body are rendered once per (pose frame, coat, outfit, expression, size bucket)
   into small offscreen bitmaps; per frame only the tail, lantern, arms, rod and marks are drawn live, composed in
   one cat-sized buffer (grain + night tint) and blitted.  Cat.lastLantern = lantern position (caller coords).
   ============================================ */
const Cat = (() => {
  /* ------------------------------------------------------------ drawing kit (from tools/cat_proto3/kit.js) */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => u * u * (3 - 2 * u);
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function noise1(x, seed = 0) { const i = Math.floor(x), f = x - i; const h = n => { const s = Math.sin((n + seed * 57.3) * 127.1) * 43758.5453; return s - Math.floor(s); }; return lerp(h(i), h(i + 1), ease(f)) * 2 - 1; }
  function cr(ctrl, closed = true, seg = 8) {
    const n = ctrl.length, out = [];
    const P = i => closed ? ctrl[(i + n) % n] : ctrl[clamp(i, 0, n - 1)];
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let k = 0; k < seg; k++) {
        const t = k / seg, t2 = t * t, t3 = t2 * t;
        out.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    if (!closed) out.push(ctrl[n - 1].slice());
    return out;
  }
  function oval(cx, cy, rx, ry, rot = 0, n = 40) { const out = [], c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i < n; i++) { const a = i / n * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; out.push([cx + x * c - y * s, cy + x * s + y * c]); } return out; }
  function trace(ctx, pts, closed = true) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); if (closed) ctx.closePath(); }
  function fill(ctx, pts, style) { trace(ctx, pts, true); ctx.fillStyle = style; ctx.fill(); }
  /** Variable-width ink line along a point list (thick on the shadow side, tapered ends). */
  function ink(ctx, pts, w, o = {}) {
    const n = pts.length; if (n < 2) return;
    const closed = !!o.closed, L = o.light || [-0.55, -0.83], jit = o.jit ?? 0.18, seed = o.seed || 1;
    const taper = o.taper ?? (closed ? 0 : 1), minW = o.minW ?? w * 0.25, pow = o.pow ?? 0.7;
    const left = [], right = []; let len = 0; const cum = [0];
    for (let i = 1; i < n; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(len); }
    let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sgn = area > 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const nx = -dy * sgn, ny = dx * sgn, u = len ? cum[i] / len : 0;
      let ww = w;
      if (!closed && taper) { const e = Math.min(u, 1 - u) * 2; ww *= lerp(1, Math.pow(clamp(e * (o.tlen ? 1 / o.tlen : 2.2), 0, 1), pow), taper); }
      if (o.light !== false) ww *= 0.72 + 0.55 * clamp(0.5 - 0.5 * (nx * L[0] + ny * L[1]), 0, 1);
      if (o.wfn) ww *= o.wfn(u, i);
      ww *= 1 + jit * noise1(cum[i] * 0.18, seed);
      ww = Math.max(minW, ww) * 0.5;
      left.push([pts[i][0] + nx * ww, pts[i][1] + ny * ww]); right.push([pts[i][0] - nx * ww, pts[i][1] - ny * ww]);
    }
    ctx.beginPath();
    if (closed) {
      ctx.moveTo(left[0][0], left[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]); ctx.closePath();
      ctx.moveTo(right[n - 1][0], right[n - 1][1]); for (let i = n - 2; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]); ctx.closePath();
      ctx.fillStyle = o.col || V.ink; ctx.fill('evenodd');
    } else {
      ctx.moveTo(left[0][0], left[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath(); ctx.fillStyle = o.col || V.ink; ctx.fill();
      if (o.cap !== false) { ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], Math.max(minW * 0.5, 0.01), 0, TAU); ctx.arc(pts[n - 1][0], pts[n - 1][1], Math.max(minW * 0.5, 0.01), 0, TAU); ctx.fill(); }
    }
  }
  function brush(ctx, x0, y0, cx, cy, x1, y1, w, col, o = {}) {
    const pts = [], N = o.n || 10;
    for (let i = 0; i <= N; i++) { const t = i / N, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; pts.push([a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1]); }
    ink(ctx, pts, w, { col, taper: o.taper ?? 1, light: false, jit: o.jit ?? 0.1, seed: o.seed || 3, minW: o.minW ?? w * 0.08, tlen: o.tlen, pow: o.pow, cap: o.cap });
  }
  function line(ctx, pts, w, col, cap = 'round') { trace(ctx, pts, false); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke(); }
  function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, u) { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], u)).toString(16).padStart(2, '0')).join(''); }
  function rgba(c, a) { const A = hex(c); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; }
  function qpt(x0, y0, cx, cy, x1, y1, t) { const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; return [a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1]; }
  function rodPts(gx, gy, ang, len, bend) {
    const tipS = [gx + Math.cos(ang) * len, gy + Math.sin(ang) * len], nx = -Math.sin(ang), ny = Math.cos(ang);
    const cx = gx + Math.cos(ang) * len * 0.55 + nx * bend * len * 0.18, cy = gy + Math.sin(ang) * len * 0.55 + ny * bend * len * 0.18;
    const tip = [tipS[0] + nx * bend * len * 0.42, tipS[1] + ny * bend * len * 0.42];
    const pts = []; for (let i = 0; i <= 16; i++) pts.push(qpt(gx, gy, cx, cy, tip[0], tip[1], i / 16));
    return { pts, tip };
  }
  const cyc = (t, p, off = 0) => ((t / p + off) % 1 + 1) % 1;
  function keys(u, ks, fn = ease) {
    if (u <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) if (u <= ks[i][0]) { const a = ks[i - 1], b = ks[i]; return lerp(a[1], b[1], fn((u - a[0]) / (b[0] - a[0] || 1))); }
    return ks[ks.length - 1][1];
  }
  let grainCv = null; const grainPats = new WeakMap();
  function grain(ctx) {
    if (!grainCv) {
      grainCv = document.createElement('canvas'); grainCv.width = grainCv.height = 160;
      const g = grainCv.getContext('2d'), r = rng(7), id = g.createImageData(160, 160);
      for (let i = 0; i < id.data.length; i += 4) { const v = r(), k = v < 0.5 ? 0 : 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = k; id.data[i + 3] = Math.abs(v - 0.5) * 70; }
      g.putImageData(id, 0, 0);
      g.globalAlpha = 0.16; g.strokeStyle = '#000'; g.lineWidth = 0.6;
      for (let i = 0; i < 70; i++) { const x = r() * 160, y = r() * 160, a = r() * TAU, l = 3 + r() * 10; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    }
    let p = grainPats.get(ctx); if (!p) { p = ctx.createPattern(grainCv, 'repeat'); grainPats.set(ctx, p); }
    return p;
  }

  /* ------------------------------------------------------------ style, coats, cloaks, expressions */
  const V = { ink: '#14191f', lwK: 0.92, minLW: 1.9, headY: -80, bodySX: 1.02, eyeK: 1.12, eyeY: 2.6, lid: 0.3, pupilW: 1.95, hlR: 1.75, flick: 0.32, blush: 0.34, whisk: 2, grain: 0.36,
    iris0: '#ffe39a', iris1: '#dd8a2c', irisRim: '#97521a' };
  const U = 0.55;            // px per body unit at scale 1 (113 units ground → ear tips ≈ 62 px)
  const GAME_K = 1.4;        // V4-R: in-game scenes draw the cat 1.4× bigger
  const COATS = {
    white: { id: 'white', name: '纯白', note: '团子', fur: '#fbf6ec', shade: '#e6dccd', deep: '#cdbfae', earIn: '#f6aaa2', nose: '#e8787d' },
    tabby: { id: 'tabby', name: '橘色虎斑', note: '橘子', fur: '#f5b36a', shade: '#e49a4e', deep: '#c97a36', earIn: '#f3a69c', nose: '#e07670', tabby: '#c86a2c', white: '#fffaf1' },
    cow: { id: 'cow', name: '奶牛', note: '墨点', fur: '#f9f4ea', shade: '#e0d6c6', deep: '#c8baa7', earIn: '#e0979a', nose: '#c95f69', patch: ['#33303a', '#33303a'], tail: '#33303a', tux: true, lidSide: -1 },
    calico: { id: 'calico', name: '三花', note: '花卷', fur: '#fcf6ea', shade: '#e8dac6', deep: '#d0bea6', earIn: '#f3a69c', nose: '#dc6d70', patch: ['#e8913f', '#3a3134'], tail: '#e8913f' },
  };
  const COAT_IDS = ['white', 'tabby', 'cow', 'calico'];
  const CLOAKS = {
    teal: { id: 'teal', cloak: '#236a7c', cloakD: '#154352', cloakL: '#4596a6', lining: '#e7b84a', trim: '#e7b84a', strap: '#3d2a1e' },
    ice: { id: 'ice', cloak: '#284a63', cloakD: '#183247', cloakL: '#41698a', lining: '#e7b84a', trim: '#e7b84a', strap: '#3d2a1e' },
  };
  const BEAN = '#f29aa3';
  const paleOf = C => C.white || (C.tabby ? '#fffaf1' : mix(C.fur, '#ffffff', 0.6));
  // eye: lid (half-lidded) | open | focus | wide | squint | closed | happy | teary | smug | xx (squeezed) | curious
  const EXPR = {
    drowsy: { eye: 'lid', mouth: 'w', brow: 0, browY: 0.6, ear: 0.08 },
    neutral: { eye: 'open', mouth: 'w', brow: 0, browY: 0, ear: 0 },
    happy: { eye: 'happy', mouth: 'open', brow: -0.15, browY: -1.4, blush: 1, ear: -0.12, mark: 'note' },
    surprise: { eye: 'wide', mouth: 'o', brow: -0.35, browY: -3.2, ear: -0.28, mark: 'bang' },
    serious: { eye: 'squint', mouth: 'grit', brow: 0.6, browY: 1.6, ear: 0.18, mark: 'sweat', look: 0.7 },
    sleepy: { eye: 'closed', mouth: 'yawn', brow: -0.15, browY: 0.8, ear: 0.5, mark: 'z' },
    sad: { eye: 'teary', mouth: 'wobble', brow: -0.62, browY: -0.6, ear: 0.62, tear: 1, blush: 0.6 },
    smug: { eye: 'smug', mouth: 'smirk', brow: 0.15, browY: 0, browSplit: 1, ear: -0.06, tilt: -0.1, mark: 'spark', look: 0.6, blush: 0.5 },
    focus: { eye: 'focus', mouth: 'flat', brow: 0.32, browY: 0.8, ear: 0, look: 0.8 },
    asleep: { eye: 'closed', mouth: 'w', brow: -0.1, browY: 0.6, ear: 0.35 },
    curious: { eye: 'open', mouth: 'o', brow: -0.3, browY: -2, ear: -0.15, look: 0.9 },
    hurt: { eye: 'xx', mouth: 'o', brow: 0.5, browY: 0.8, ear: 0.4 },
    puff: { eye: 'lid', mouth: 'puff', brow: 0.1, browY: 0.4, ear: 0.1, puff: 1 },
  };
  const MOOD_EXPR = { neutral: 'drowsy', happy: 'happy', sad: 'sad', tense: 'serious', sleepy: 'sleepy', proud: 'smug' };
  const EXPR_ALIAS = { startled: 'surprise', proud: 'smug', pet: 'happy', bite: 'surprise', escape: 'sad', reel: 'serious' };
  function exprOf(o) {
    const e = o.expr && (EXPR[o.expr] ? o.expr : EXPR_ALIAS[o.expr]);
    return e || MOOD_EXPR[o.mood] || 'drowsy';
  }

  /* ------------------------------------------------------------ look (coat + outfit) */
  function coatOf(o) {
    let id = o && o.coat;
    if (!id) { try { id = typeof Game !== 'undefined' && Game.state && Game.state.player && Game.state.player.coat; } catch (e) { id = null; } }
    return COATS[id] || COATS.white;
  }
  /** Resolve the worn look: cloak (default clothes) or a wardrobe garment, hat, accessory, ice extras. */
  function lookOf(o) {
    const L = o.outfit || null;
    const hat = L && L.hat ? L.hat.id : null, body = L && L.bodyItem ? L.bodyItem.id : null, acc = L && L.acc ? L.acc.id : null;
    const ice = !!(L && L.ice);
    const cloak = body ? null : (ice ? CLOAKS.ice : CLOAKS.teal);
    const garment = body && L.bodyItem ? Object.assign({ id: body }, L.bodyItem.look || L.body || {}) : null;
    const F = { hat, body, acc, ice, cloak, garment, hoodUp: !!cloak && !hat, scarf: ice ? '#e7b84a' : null };
    F.headSig = `${hat || '-'}/${cloak ? cloak.id : 'x'}/${F.hoodUp ? 'u' : 'd'}/${acc === 'glasses' || acc === 'shades' ? acc : '-'}`;
    F.bodySig = `${body || (cloak ? cloak.id : '-')}/${acc || '-'}/${F.scarf ? 's' : '-'}/${hat ? 'h' : '-'}`;
    return F;
  }

  /* ------------------------------------------------------------ face parts */
  let LWc = 1.8; // current line width while drawing (set per draw from the size bucket)
  const I = (ctx, pts, w, o = {}) => ink(ctx, pts, w, Object.assign({ col: V.ink }, o));
  const B = (ctx, x0, y0, cx, cy, x1, y1, w, col, o) => brush(ctx, x0, y0, cx, cy, x1, y1, w, col || V.ink, o);
  const sph = (theta, Y, R) => [Math.sin(theta + Y) * R, Math.cos(theta + Y)];

  function earShape(ctx, bx, by, rot, h, side, C, LW, fold, inner = true) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
    const tipX = side * 1.4 + (fold || 0) * side * 3;
    const out = cr([[-7.2, 3], [-6.4, -h * 0.42], [tipX - 1.4, -h + 0.4], [tipX + 1.4, -h + 0.6], [6.6, -h * 0.4], [7.2, 3]], false, 6);
    fill(ctx, out.concat([[0, 6]]), C.earFur || C.fur);
    if (inner) fill(ctx, cr([[-3.8, 2], [-3, -h * 0.38], [tipX * 0.7, -h * 0.74], [3.2, -h * 0.34], [3.9, 2]], false, 5), C.earIn);
    I(ctx, out, LW, { seed: 11 + side * 3, taper: 0.5, light: false, jit: 0.22 });
    ctx.restore();
  }

  function eye(ctx, x, y, sc, side, E, look, C, LW, blink) {
    const rx = 5.0 * V.eyeK * sc, ry = 5.9 * V.eyeK;
    const kind = E.eye, lx = (E.look ?? look ?? 0) * 1.3 * V.eyeK;
    if (kind === 'happy') { B(ctx, x - rx - 0.4, y + 1.8, x, y - 6.4 * V.eyeK, x + rx + 0.4, y + 1.8, LW * 1.25, null, { taper: 0.85 }); return; }
    if (kind === 'xx') { B(ctx, x - rx, y - 3.5, x, y, x - rx, y + 3.5, LW * 1.1, null, { taper: 0.5 }); B(ctx, x + rx, y - 3.5, x, y, x + rx, y + 3.5, LW * 1.1, null, { taper: 0.5 }); return; }
    if (kind === 'closed' || (blink && kind !== 'wide')) {
      B(ctx, x - rx - 0.5, y + 0.4, x, y + 4.6 * V.eyeK, x + rx + 0.5, y + 0.4, LW * 1.2, null, { taper: 0.75 });
      B(ctx, x + side * (rx + 0.2), y + 0.2, x + side * (rx + 1.8), y - 0.6, x + side * (rx + 3), y - 2, LW * 0.55);
      return;
    }
    const wide = kind === 'wide', R = wide ? 1.13 : 1, ex = rx * R, ey = ry * R;
    const shape = oval(x, y, ex, ey, 0, 36);
    const cover = { lid: V.lid, open: V.lid * 0.45, focus: V.lid * 0.85, squint: 0.5, smug: 0.5, teary: 0.04, wide: 0 }[kind] ?? V.lid;
    const tilt = { squint: 1.9, teary: -1.7, smug: 0.5, lid: -0.4, focus: 0.5 }[kind] || 0;
    const bulge = { squint: 0.5, smug: 0.8, teary: 1.2 }[kind] ?? 1.25;
    const ly = y - ey + 2 * ey * cover;
    const lidAt = xx => { const u = clamp((xx - x) / ex, -1.25, 1.25) * side; return ly + tilt * (-u) - bulge * (1 - u * u); };
    ctx.save(); trace(ctx, shape); ctx.clip();
    const g = ctx.createLinearGradient(x, y - ey, x, y + ey);
    g.addColorStop(0, V.iris1); g.addColorStop(0.55, V.iris0); g.addColorStop(1, '#fff3c2');
    if (wide) {
      ctx.fillStyle = '#fffbf2'; ctx.fillRect(x - 12, y - 12, 24, 24);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + lx * 0.4, y + 0.5, 3.4 * sc * V.eyeK, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = g; ctx.fillRect(x - 12, y - 12, 24, 24);
      ink(ctx, shape, 1.6 * V.eyeK, { closed: true, col: rgba(V.irisRim, 0.55), light: false, jit: 0 });
      ctx.fillStyle = 'rgba(255,246,205,0.65)'; ctx.beginPath(); ctx.ellipse(x + 0.4, y + ey * 0.72, ex * 0.62, 1.7 * V.eyeK, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = mix(V.ink, '#000000', 0.2); ctx.beginPath();
    if (wide) ctx.arc(x + lx * 0.4, y + 0.5, 1.25 * sc * V.eyeK, 0, TAU);
    else if (kind === 'teary') ctx.ellipse(x + lx, y + 0.8, 2.9 * sc * V.eyeK, 3.6 * V.eyeK, 0, 0, TAU);
    else ctx.ellipse(x + lx, y + 1.0, V.pupilW * sc, 3.9 * V.eyeK, 0, 0, TAU);
    ctx.fill();
    const hr = V.hlR * (kind === 'teary' ? 1.3 : 1), hx = x - 1.7 * sc * V.eyeK + lx * 0.3;
    let hy = wide ? y - 1.6 : lidAt(hx) + hr + 0.7; hy = Math.min(hy, y + ey * 0.3);
    ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.ellipse(hx, hy, hr, hr * 1.1, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 2.0 * sc * V.eyeK + lx * 0.3, y + ey * 0.42, 0.8 * V.eyeK, 0, TAU); ctx.fill();
    if (kind === 'teary') { ctx.fillStyle = 'rgba(150,210,245,0.6)'; ctx.fillRect(x - 12, y + ey - 2.6, 24, 4); ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.arc(x + 1.2, y + 2.6, 1.0 * V.eyeK, 0, TAU); ctx.fill(); }
    if (!wide) {
      const lf = C.lidSide === side ? C.patch[0] : (C.tabby && side > 0 ? C.fur : C.fur);
      const lidPath = () => { ctx.beginPath(); ctx.moveTo(x - ex - 3, y - ey - 4); ctx.lineTo(x + ex + 3, y - ey - 4); for (let i = 0; i <= 16; i++) { const xx = x + ex + 2 - i / 16 * (2 * ex + 4); ctx.lineTo(xx, lidAt(xx)); } ctx.closePath(); };
      ctx.restore(); ctx.save(); trace(ctx, oval(x, y, ex + 0.9, ey + 0.9, 0, 36)); ctx.clip(); ctx.fillStyle = lf; lidPath(); ctx.fill();
      if (kind === 'smug') { ctx.fillStyle = lf; ctx.beginPath(); ctx.ellipse(x, y + ey + 1.2, ex * 1.5, 3.4 * V.eyeK, 0, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
    if (!wide) {
      const lp = []; for (let i = 0; i <= 14; i++) { const xx = x - ex + i / 14 * ex * 2.04; lp.push([xx, lidAt(xx) + 0.2]); }
      if (side < 0) lp.reverse();
      I(ctx, lp, LW * 1.3, { light: false, taper: 0.45, tlen: 0.22, jit: 0.06 });
      const e = lp[lp.length - 1];
      B(ctx, e[0] - side * 0.4, e[1], e[0] + side * 1.3 * V.flick, e[1] - 0.3, e[0] + side * 2.4 * V.flick, e[1] - 1.7 * V.flick, LW * 0.55);
      const sm = kind === 'smug' ? 0.55 : 1.05;
      B(ctx, x - ex * 0.82, y + ey * 0.6, x, y + ey * sm, x + ex * 0.82, y + ey * 0.6, LW * 0.42, rgba(V.ink, 0.85), { taper: 1 });
    } else I(ctx, shape, LW * 0.85, { closed: true, jit: 0.15 });
  }

  function mouth(ctx, x, y, E, LW, sc) {
    const k = E.mouth, w = 3.3 * sc;
    if (k === 'w' || k === 'smirk' || k === 'puff') {
      const up = k === 'smirk' ? 1.5 : 0;
      B(ctx, x - w, y + 0.2 - up * 0.2, x - w * 0.5, y + 2.5, x, y + 0.5, LW * 0.62, null, { taper: 0.6 });
      B(ctx, x, y + 0.5, x + w * 0.5, y + 2.5 - up, x + w + up * 0.6, y - up * 0.9, LW * 0.62, null, { taper: 0.6 });
      return;
    }
    if (k === 'flat') { B(ctx, x - w * 0.8, y + 1.2, x, y + 1.6, x + w * 0.8, y + 1.0, LW * 0.6); return; }
    if (k === 'wobble') { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12; p.push([x - w * 1.1 + u * w * 2.2, y + 2.2 + Math.sin(u * TAU * 1.5) * 0.8 - Math.sin(u * Math.PI) * 0.9]); } I(ctx, p, LW * 0.6, { light: false, taper: 0.6 }); return; }
    let pts;
    if (k === 'open') pts = cr([[x - w * 1.2, y + 0.2], [x, y + 1.0], [x + w * 1.2, y + 0.2], [x + w * 0.75, y + 4.6], [x, y + 5.4], [x - w * 0.75, y + 4.6]], true, 6);
    else if (k === 'o') pts = oval(x, y + 2.4, 1.9, 2.4, 0, 20);
    else if (k === 'yawn') pts = oval(x, y + 3, 2.4, 3.5, 0, 20);
    else if (k === 'grit') pts = cr([[x - w * 1.2, y + 0.8], [x + w * 1.2, y + 0.1], [x + w * 1.0, y + 3.5], [x - w * 1.0, y + 3.7]], true, 4);
    if (!pts) return;
    fill(ctx, pts, k === 'grit' ? '#fffaf0' : '#7d2f39');
    if (k === 'open' || k === 'yawn') { ctx.save(); trace(ctx, pts); ctx.clip(); ctx.fillStyle = '#f07e88'; ctx.beginPath(); ctx.ellipse(x, y + (k === 'yawn' ? 6.2 : 5.4), w * 0.8, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    if (k === 'grit') { line(ctx, [[x - w, y + 1.9], [x + w, y + 1.7]], LW * 0.32, V.ink); line(ctx, [[x, y + 0.5], [x, y + 3.5]], LW * 0.28, V.ink); }
    I(ctx, pts, LW * 0.58, { closed: true, jit: 0.15 });
  }

  /** Expression marks (live, head-local). */
  function marks(ctx, E, extra, LW, t, k = 1) {
    const m = new Set(extra || []); if (E.mark) m.add(E.mark);
    const lw = LW * 0.75;
    if (m.has('sweat')) { const x = 25 * k, y = -14 * k + Math.sin(t * 6) * 0.8; const d = cr([[x, y - 5.5], [x + 2.9, y], [x, y + 2.6], [x - 2.9, y]], true, 6); fill(ctx, d, '#c4e9f7'); I(ctx, d, lw * 0.7, { closed: true }); fill(ctx, oval(x - 0.8, y - 0.4, 0.8, 1.2, 0, 8), '#ffffff'); }
    if (m.has('bang')) { const s = (1 + Math.abs(Math.sin(t * 8)) * 0.08) * k; ctx.save(); ctx.translate(27 * k, -30 * k); ctx.scale(s, s); ctx.rotate(0.15); const b = [[-2.4, -11], [2.8, -11], [1.3, 2], [-1.1, 2]]; fill(ctx, b, '#ffd34d'); I(ctx, b, lw * 0.75, { closed: true }); const dot = oval(0.1, 5.6, 1.9, 1.9, 0, 12); fill(ctx, dot, '#ffd34d'); I(ctx, dot, lw * 0.7, { closed: true }); ctx.restore(); }
    if (m.has('z')) { for (let i = 0; i < 2; i++) { const u = cyc(t, 2.4, i * 0.5), x = (22 + u * 8) * k, y = -(24 + u * 14) * k, s = (0.8 + i * 0.35) * k; ctx.globalAlpha = 0.4 + 0.6 * Math.sin(u * Math.PI); line(ctx, [[x - 2.5 * s, y - 2.5 * s], [x + 2.5 * s, y - 2.5 * s], [x - 2.5 * s, y + 2.5 * s], [x + 2.5 * s, y + 2.5 * s]], lw * 0.8, V.ink); ctx.globalAlpha = 1; } }
    if (m.has('note')) { const x = 26 * k, y = -26 * k + Math.sin(t * 4) * 1.5; I(ctx, [[x, y], [x, y - 8 * k], [x + 4.5 * k, y - 6.5 * k]], lw * 0.8, { light: false, taper: 0 }); fill(ctx, oval(x - 1.8 * k, y + 0.4, 2.3 * k, 1.7 * k, -0.4, 12), V.ink); }
    if (m.has('spark')) { for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1, x = Math.cos(a) * 32 * k, y = (-24 + Math.sin(a * 1.3) * 10) * k, s = (1.8 + Math.sin(t * 6 + i) * 0.6) * k; fill(ctx, [[x, y - 3 * s], [x + 0.8 * s, y - 0.8 * s], [x + 3 * s, y], [x + 0.8 * s, y + 0.8 * s], [x, y + 3 * s], [x - 0.8 * s, y + 0.8 * s], [x - 3 * s, y], [x - 0.8 * s, y - 0.8 * s]], '#ffe08a'); } }
    if (m.has('heart')) { for (let i = 0; i < 3; i++) { const q = (t * 0.8 + i / 3) % 1; ctx.globalAlpha = (1 - q) * 0.9; heart(ctx, (-14 + i * 13 + Math.sin(q * 6 + i) * 3) * k, (-30 - q * 20) * k, (2.6 + i * 0.4) * k); ctx.globalAlpha = 1; } }
  }
  function heart(ctx, x, y, s) {
    ctx.fillStyle = '#ff8fab'; ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.5);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); ctx.fill();
  }

  /** Eyes, brows, blush, nose, mouth, whiskers (head-local; R = head radius). */
  function face(ctx, E, C, LW, Y, look, blink, R = 22, opts = {}) {
    const eyes = [[-0.43, -1], [0.43, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R); return { ex, d, side }; });
    const ey = V.eyeY, bl = V.blush * (E.blush ? 1.6 : 1);
    for (const e of eyes) if (e.d > 0.3) {
      const bx = e.ex + e.side * 4.2 * e.d, by = ey + 7.4 * V.eyeK;
      const gr = ctx.createRadialGradient(bx, by, 0, bx, by, 5.5 * V.eyeK);
      gr.addColorStop(0, `rgba(244,120,128,${0.55 * bl})`); gr.addColorStop(1, 'rgba(244,120,128,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(bx, by, 5.5 * V.eyeK * e.d, 3.6 * V.eyeK, 0, 0, TAU); ctx.fill();
      if (E.blush) for (let k = 0; k < 3; k++) line(ctx, [[bx - 2.2 + k * 1.9, by + 1.1], [bx - 1.2 + k * 1.9, by - 1.1]], LW * 0.32, `rgba(214,86,96,${0.55 * Math.min(1, bl)})`);
    }
    if (E.puff) for (const e of eyes) { const cx = e.ex + e.side * 9, cy = ey + 9; const p = oval(cx, cy, 6.5, 5, 0, 18); fill(ctx, p, C.fur); I(ctx, p.slice(e.side > 0 ? 0 : 9, e.side > 0 ? 10 : 18), LW * 0.5, { light: false, taper: 1 }); }
    for (const e of eyes) if (e.d > 0.15) eye(ctx, e.ex, ey, clamp(e.d, 0.5, 1), e.side, E, look, C, LW, blink);
    for (const e of eyes) if (e.d > 0.2) {
      const side = e.side, bx = e.ex + side * 0.4, by = ey - 9.4 * V.eyeK + (E.browY || 0) + (E.browSplit && side < 0 ? -2.2 : 0);
      const a = (E.brow || 0) * side * 0.9 + (E.browSplit && side < 0 ? -0.35 : 0);
      const col = C.tux && side < 0 ? '#f3ecdf' : V.ink, L = 3.1 * clamp(e.d, 0.5, 1);
      B(ctx, bx - Math.cos(a) * L, by - Math.sin(a) * L, bx, by - 0.9, bx + Math.cos(a) * L, by + Math.sin(a) * L, LW * 1.05, col, { taper: 0.75 });
    }
    const fx = sph(0, Y, R)[0], nx = fx + Math.sin(Y) * 2.2, ny = ey + 4.6;
    const nose = cr([[nx - 2.3, ny - 0.3], [nx + 2.3, ny - 0.3], [nx, ny + 2.3]], true, 5);
    fill(ctx, nose, C.nose); I(ctx, nose, LW * 0.45, { closed: true, jit: 0 });
    fill(ctx, oval(nx - 0.7, ny + 0.2, 0.7, 0.45, 0, 8), 'rgba(255,255,255,0.7)');
    mouth(ctx, nx, ny + 2.3, E, LW, 1 - Math.abs(Y) * 0.3);
    if (E.tear) { const tx = eyes[0].ex + 1, ty = ey + 7; const d = cr([[tx, ty - 1], [tx + 1.6, ty + 2.6], [tx, ty + 4], [tx - 1.6, ty + 2.6]], true, 5); fill(ctx, d, 'rgba(170,220,250,0.9)'); }
    if (!opts.noWhisk) for (const side of [-1, 1]) {
      const [wx, d] = sph(side * 0.62, Y, R * 0.96); if (d < 0) continue;
      const L = 13 * (0.7 + 0.3 * d);
      for (let k = 0; k < V.whisk; k++) {
        const y0 = ny + 1.2 + k * 2.4, x0 = wx + side * 2;
        B(ctx, x0, y0, x0 + side * L * 0.55, y0 - 1.4 + k * 1.2, x0 + side * L, y0 - 0.6 + k * 3.0, LW * 0.38, C.tux ? '#f4eee4' : rgba(V.ink, 0.9), { taper: 1, tlen: 0.6 });
      }
    }
    return eyes.map(e => ({ x: e.ex, y: ey, d: e.d, side: e.side }));
  }

  function tabbyHead(ctx, C, fxOff) {
    fill(ctx, cr([[fxOff - 15, 6], [fxOff - 8, 1.5], [fxOff, 3.5], [fxOff + 8, 1.5], [fxOff + 15, 6], [fxOff + 13, 16], [fxOff, 21], [fxOff - 13, 16]], true, 6), C.white);
    for (const dx of [-5.5, 0, 5.5]) B(ctx, fxOff + dx, -19, fxOff + dx * 1.1, -14, fxOff + dx * 0.8, -9.5, 2.6, C.tabby, { taper: 0.9 });
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) { const x0 = sd * 27 + fxOff * 0.3, y0 = k * 4.5; B(ctx, x0, y0, x0 - sd * 4, y0 + 0.4, x0 - sd * 8, y0 + 1.8, 2.2, C.tabby, { taper: 0.9 }); }
  }

  /* ------------------------------------------------------------ head, 3/4 view (with hood / hat) */
  function headPts(yaw) {
    const raw = [[0, -20], [13, -18.5], [21.5, -10], [23.5 + yaw * 2, 0], [28 - yaw * 3, 4.5], [22.5, 6.8], [26 - yaw * 2, 10.5], [17, 14.8], [7, 17.6], [0, 18], [-7, 17.6], [-17, 14.8], [-26.5, 10.5], [-22.5, 6.8], [-28.5, 4], [-23.5, 0], [-21.5, -10], [-13, -18.5]];
    return cr(raw.map(([x, y]) => [x * (1 - yaw * 0.08) + (y > 0 && x > 0 ? yaw * 3 : 0), y]), true, 6);
  }
  const earC = (C, side) => (C.tux && side < 0) ? Object.assign({}, C, { fur: C.patch[0], earIn: '#b9767c' }) : (C.tabby ? Object.assign({}, C, { earFur: C.fur }) : C);

  /** Wear helper handed to js/render/cat_wear.js (hats / face accessories / garments). */
  function wearKit(extra) { return Object.assign({ TAU, clamp, lerp, cr, oval, trace, fill, ink, brush, line, mix, rgba, I, B, V, earShape, cyc }, extra); }

  function head(ctx, s) {
    // s = { E, C, F, LW, yaw, look, blink, t, goggles }
    const { E, C, F, LW, t } = s, Y = s.yaw, yaw = s.yaw, R = 22;
    const hoodUp = F.hoodUp, droop = E.ear || 0;
    const ears = [[-0.64, -1], [0.64, 1]].map(([th, side]) => { const [ex, d] = sph(th, Y, R * 0.95); return { ex, d, side }; });
    const earGeom = e => [e.ex * 0.98, -19 + (1 - e.d) * 3, e.side * (0.3 + droop * 0.6) + Y * 0.1, 15 * (0.75 + 0.25 * e.d)];
    const W = typeof CatWear !== 'undefined' ? CatWear : null;
    const hatFn = F.hat && W && W.hat[F.hat];
    const back = hatFn && W.hatBack && W.hatBack[F.hat];
    if (hoodUp) {
      let hb = cr([[-27, -6], [-25, -19], [-9, -29], [10, -28], [25, -17], [28, -4], [32, 8], [36.5, 17], [24, 21], [0, 23], [-24, 21], [-36.5, 17], [-32, 8], [-28, -4]], true, 7);
      hb = hb.map(([x, y]) => [x - yaw * 4 * (x < 0 ? 1.4 : 0.6), y]);
      fill(ctx, hb, F.cloak.cloakD);
      ctx.save(); trace(ctx, hb); ctx.clip(); for (const sd of [-1, 1]) fill(ctx, cr([[sd * 38, 18], [sd * 30, 21], [sd * 24, 19], [sd * 31, 13]], true, 5).map(([x, y]) => [x - yaw * 4, y]), F.cloak.lining); ctx.restore();
      I(ctx, hb, LW, { closed: true, seed: 21 });
    } else if (F.cloak) {
      const col = cr([[-27, 8], [-22, 21], [0, 27], [22, 21], [27, 8], [17, 14], [0, 17], [-17, 14]], true, 6);
      fill(ctx, col, F.cloak.cloakD); ctx.save(); trace(ctx, col); ctx.clip(); B(ctx, -14, 15, -10, 20, -6, 24, LW * 0.5, rgba(V.ink, 0.5)); B(ctx, 12, 15, 10, 20, 7, 24, LW * 0.5, rgba(V.ink, 0.5)); ctx.restore();
      I(ctx, col, LW, { closed: true, seed: 22 });
    }
    const A = wearKit({ LW, t, yaw, C, F, side: false, ears, earGeom, droop, earC: sd => earC(C, sd) });
    if (back) back(ctx, A);
    for (const e of ears) if (e.d > -0.5) { const [bx, by, rot, h] = earGeom(e); earShape(ctx, bx, by, rot, h, e.side, earC(C, e.side), LW, droop); }
    const hp = headPts(yaw);
    fill(ctx, hp, C.fur);
    ctx.save(); trace(ctx, hp); ctx.clip();
    const fxOff = Math.sin(Y) * 8;
    if (C.patch) {
      if (C.tux) { const lx = sph(-0.43, Y, R)[0]; fill(ctx, cr([[-34, -30], [lx + 6, -30], [lx + 9.5, -12], [lx + 9, V.eyeY + 4], [lx + 2, V.eyeY + 9.5], [lx - 8, V.eyeY + 8], [-34, 4]], true, 6), C.patch[0]); }
      else { fill(ctx, cr([[-30, -26], [-4, -24], [-6, -12], [-14, -3], [-30, -1]], true, 6), C.patch[1]); fill(ctx, cr([[6, -26], [30, -24], [30, 1], [17, -2], [10, -12]], true, 6), C.patch[0]); }
    }
    if (C.tabby) tabbyHead(ctx, C, fxOff);
    ctx.fillStyle = rgba(C.deep, 0.5); ctx.beginPath(); ctx.ellipse(7, 25, 30, 12, -0.12, 0, TAU); ctx.fill();
    ctx.restore();
    I(ctx, hp, LW, { closed: true, seed: 5, jit: 0.18 });
    const eyes = face(ctx, E, C, LW, Y, s.look, s.blink, R, { noWhisk: s.noWhisk });
    A.eyes = eyes;
    if (s.goggles) gearArt(ctx, A, s.goggles);
    if (F.acc && W && W.face && W.face[F.acc]) W.face[F.acc](ctx, A);
    if (hoodUp) {
      const rimC = Math.sin(Y) * 5;
      const rim = cr([[-25 - yaw * 2, 3], [-19.5 + rimC * 0.4, -10], [rimC, -14], [19.5 + rimC * 0.6, -10], [25 - yaw * 2, 3]], false, 8);
      const cap = rim.concat(cr([[27.5 - yaw * 3, 3], [26, -14.5], [10, -28], [-8 - yaw * 4, -29], [-25.5 - yaw * 6, -17.5], [-27.5 - yaw * 4, 3]], false, 8));
      const K = F.cloak;
      fill(ctx, cap, K.cloak);
      ctx.save(); trace(ctx, cap); ctx.clip();
      ctx.fillStyle = rgba(K.cloakD, 0.55); ctx.beginPath(); ctx.ellipse(18, -2, 16, 26, 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(K.cloakL, 0.55); ctx.beginPath(); ctx.ellipse(-9, -22, 11, 4.5, -0.25, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.5; B(ctx, -18, -18, -10, -25, 2, -26, 1.6, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1;
      ctx.setLineDash([1.6, 1.9]); line(ctx, cr([[-14, -21.5], [0, -26], [14, -21.5]], false, 6), LW * 0.32, rgba(K.lining, 0.85)); ctx.setLineDash([]);
      ctx.restore();
      I(ctx, cap, LW * 1.02, { closed: true, seed: 33, jit: 0.18 });
      souwesterBrim(ctx, K, LW, yaw, rimC, t);
      for (const e of ears) if (e.d > -0.5) {
        const [bx, by, rot, h] = earGeom(e);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
        const ho = oval(0, 2.4, 7.8, 2.7, 0, 18); fill(ctx, ho, mix(K.cloakD, '#000000', 0.25)); I(ctx, ho, LW * 0.6, { closed: true, jit: 0.1 });
        ctx.restore();
        earShape(ctx, bx, by - 0.5, rot, h * 0.84, e.side, earC(C, e.side), LW, droop);
      }
    } else if (hatFn) hatFn(ctx, A);
    return eyes;
  }

  function souwesterBrim(ctx, K, LW, yaw, rimC, t, drips = true) {
    const k = 1 - yaw * 0.15;
    const outer = cr([[-35 * k - yaw * 3, 6], [-28 * k + rimC * 0.3, -11], [rimC, -20.5], [28 * k + rimC * 0.6, -11], [35 * k - yaw * 3, 6]], false, 10);
    const inner = cr([[28.5 * k - yaw * 3, 4.5], [21 * k + rimC * 0.6, -8], [rimC, -13.4], [-21 * k + rimC * 0.3, -8], [-28.5 * k - yaw * 3, 4.5]], false, 10);
    const band = outer.concat(inner);
    fill(ctx, band, K.lining);
    ctx.save(); trace(ctx, band); ctx.clip();
    I(ctx, outer, 3.4, { col: K.cloak, light: false, taper: 0, jit: 0 });
    ctx.fillStyle = rgba(mix(K.lining, '#000000', 0.3), 0.35); ctx.beginPath(); ctx.ellipse(rimC, 0, 40, 9, 0, 0, TAU); ctx.fill();
    ctx.setLineDash([1.5, 1.8]); line(ctx, cr([[-31.5 * k, 4.5], [-24.5 * k + rimC * 0.3, -9.4], [rimC, -16.4], [24.5 * k + rimC * 0.6, -9.4], [31.5 * k, 4.5]], false, 8), LW * 0.32, rgba(mix(K.lining, '#000000', 0.5), 0.85)); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-14, -14, 6, 1.3, -0.45, 0, TAU); ctx.fill();
    ctx.restore();
    I(ctx, band, LW * 0.95, { closed: true, seed: 37, jit: 0.12 });
    if (drips) for (const [dx, dy] of [[-34, 9], [33, 10]]) { const d = cr([[dx, dy - 2.2], [dx + 1.6, dy + 0.9], [dx, dy + 2.4], [dx - 1.6, dy + 0.9]], true, 5); fill(ctx, d, 'rgba(210,240,250,0.95)'); I(ctx, d, LW * 0.32, { closed: true, col: rgba(V.ink, 0.6), jit: 0 }); }
  }

  /* ------------------------------------------------------------ head, true side profile (walk / run) */
  // Head-local, facing +x. Skull + forward muzzle (nose tip at x≈24), one almond eye, ears on the crown
  // (near ear in front of the far one, both upright and leaning back a little), cheek ruff at the back of the jaw.
  const SIDE_EYE = [11.5, -0.5];
  function headSidePts() {
    return cr([[0, -20.5], [11, -18], [18.5, -11], [20.5, -4], [23.2, 0.4], [25.2, 3.4], [24.4, 6.4], [21.2, 8.4], [20.4, 11.2], [16, 14.2], [7, 16.6], [-4, 17.2], [-13, 14.6], [-20.5, 11.5], [-18, 8.6], [-23, 6], [-21.6, -3], [-17.5, -13], [-9.5, -19]], true, 6);
  }
  function sideEarGeom(droop) {
    // [bx, by, rot, h, side]  far ear first (drawn behind), near ear second
    return [[4.5, -17.5, 0.12 + droop * 0.5, 13.5, 1], [-5.5, -18.5, -0.22 + droop * 0.5, 15, -1]];
  }
  function headSide(ctx, s) {
    const { E, C, F, LW } = s, droop = E.ear || 0;
    const W = typeof CatWear !== 'undefined' ? CatWear : null, hatFn = F.hat && W && W.hat[F.hat];
    const eg = sideEarGeom(droop);
    const ears = eg.map(([bx, by, rot, h, side]) => ({ bx, by, rot, h, side, d: 1 }));
    const earGeom = e => [e.bx, e.by, e.rot, e.h];
    const K = F.cloak;
    if (F.hoodUp) { // hood back: hangs down the nape and flares into the long sou'wester back brim
      const hb = cr([[8, -27], [-6, -29.5], [-20, -22], [-27, -8], [-31, 6], [-38, 19], [-27, 23], [-12, 22], [-2, 19], [4, 12]], true, 7);
      fill(ctx, hb, K.cloakD);
      ctx.save(); trace(ctx, hb); ctx.clip(); fill(ctx, cr([[-40, 19], [-31, 22.5], [-24, 20], [-32, 14]], true, 5), K.lining); ctx.restore();
      I(ctx, hb, LW, { closed: true, seed: 21 });
    } else if (K) {
      const col = cr([[-22, 6], [-17, 19], [2, 24], [12, 17], [6, 13], [-8, 13]], true, 6);
      fill(ctx, col, K.cloakD); I(ctx, col, LW, { closed: true, seed: 22 });
    }
    const A = wearKit({ LW, t: s.t, yaw: 1, C, F, side: true, ears, earGeom, droop, earC: sd => earC(C, sd) });
    const back = hatFn && W.hatBack && W.hatBack[F.hat];
    if (back) back(ctx, A);
    // far ear (darker, behind the skull)
    const farC = Object.assign({}, earC(C, 1), { fur: mix((earC(C, 1).earFur || earC(C, 1).fur), C.deep, 0.35), earIn: mix(C.earIn, C.deep, 0.3) });
    earShape(ctx, eg[0][0], eg[0][1], eg[0][2], eg[0][3], 1, farC, LW, droop, false);
    // near ear: seen from the side its opening faces forward, so only a sliver of pink shows at the front edge
    const nearEar = (bx, by, rot, h, sc = 1) => {
      ctx.save(); ctx.translate(bx, by); ctx.rotate(rot); ctx.scale(sc, sc);
      const out = cr([[-8, 3], [-6.4, -h * 0.45], [-2.2, -h + 0.6], [-0.4, -h + 0.2], [5.2, -h * 0.45], [7.6, 3]], false, 6);
      fill(ctx, out.concat([[0, 6]]), earC(C, -1).earFur || earC(C, -1).fur);
      fill(ctx, cr([[1.6, 1.5], [2.0, -h * 0.4], [-0.6, -h * 0.82], [4.6, -h * 0.42], [5.6, 1.5]], false, 5), C.earIn);
      ctx.fillStyle = rgba(C.deep, 0.35); ctx.beginPath(); ctx.ellipse(-3.5, -h * 0.35, 2, h * 0.32, 0.05, 0, TAU); ctx.fill();
      I(ctx, out, LW / sc, { seed: 13, taper: 0.5, light: false, jit: 0.22 });
      ctx.restore();
    };
    nearEar(eg[1][0], eg[1][1], eg[1][2], eg[1][3]);
    A.nearEar = nearEar;
    const hp = headSidePts();
    fill(ctx, hp, C.fur);
    ctx.save(); trace(ctx, hp); ctx.clip();
    if (C.tux) fill(ctx, cr([[-30, -30], [6, -30], [8, -14], [4, -4], [-4, 2], [-30, 6]], true, 6), C.patch[0]);
    else if (C.patch) { fill(ctx, cr([[-30, -28], [2, -28], [0, -14], [-12, -6], [-30, -4]], true, 6), C.patch[0]); fill(ctx, cr([[-30, 2], [-14, 4], [-10, 16], [-30, 18]], true, 6), C.patch[1]); }
    if (C.tabby) {
      fill(ctx, cr([[13, 2], [19, -1], [26, 3], [24, 9], [19, 15], [8, 17], [6, 10]], true, 6), C.white);
      for (const dx of [-6, 0, 6]) B(ctx, dx - 2, -20, dx, -14, dx + 1, -8, 2.6, C.tabby, { taper: 0.9 });
      for (let k = 0; k < 2; k++) B(ctx, -16, 1 + k * 4.5, -10, 1.6 + k * 4.5, -5, 3 + k * 4.5, 2.2, C.tabby, { taper: 0.9 });
    }
    ctx.fillStyle = rgba(C.deep, 0.5); ctx.beginPath(); ctx.ellipse(-2, 24, 28, 11, -0.1, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(16, 6, 6, 4, 0.2, 0, TAU); ctx.fill(); // muzzle light
    ctx.restore();
    I(ctx, hp, LW, { closed: true, seed: 5, jit: 0.18 });
    B(ctx, -17, 9.5, -14, 7.5, -11.5, 8.6, LW * 0.45, rgba(V.ink, 0.6), { taper: 1 }); // ruff tuft line
    sideFace(ctx, E, C, LW, s.look, s.blink);
    A.eyes = [{ x: SIDE_EYE[0], y: SIDE_EYE[1], d: 1, side: 1 }];
    if (F.acc && W && W.face && W.face[F.acc]) W.face[F.acc](ctx, A);
    if (F.hoodUp) {
      // crown of the hood over the skull + the upturned front brim seen edge-on (mustard underside facing us)
      const cap = cr([[-22, 2], [-23, -12], [-13, -25], [2, -28.5], [14, -25], [21, -15], [19, -9], [8, -14], [-6, -12], [-17, -4]], true, 7);
      fill(ctx, cap, K.cloak);
      ctx.save(); trace(ctx, cap); ctx.clip();
      ctx.fillStyle = rgba(K.cloakD, 0.5); ctx.beginPath(); ctx.ellipse(-16, -2, 12, 18, 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(K.cloakL, 0.55); ctx.beginPath(); ctx.ellipse(2, -23, 11, 3.8, -0.1, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.5; B(ctx, -12, -20, -4, -26, 8, -25.5, 1.5, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1;
      ctx.setLineDash([1.6, 1.9]); line(ctx, cr([[-19, -6], [-16, -18], [-4, -25], [10, -23]], false, 6), LW * 0.32, rgba(K.lining, 0.85)); ctx.setLineDash([]);
      ctx.restore();
      I(ctx, cap, LW * 1.02, { closed: true, seed: 33 });
      // front brim seen from the side: a crescent standing up round the forehead (mustard underside facing forward)
      const outer = cr([[-1, -31], [11, -30.5], [21.5, -24], [27.5, -13], [28, -3.5]], false, 8);
      const inner = cr([[23, -4.5], [21.5, -12], [16, -18.5], [8, -22.5], [-1, -23.5]], false, 8);
      const brim = outer.concat(inner);
      fill(ctx, brim, K.lining);
      ctx.save(); trace(ctx, brim); ctx.clip();
      I(ctx, outer, 3.4, { col: K.cloak, light: false, taper: 0, jit: 0 });
      ctx.fillStyle = rgba(mix(K.lining, '#000000', 0.3), 0.35); ctx.beginPath(); ctx.ellipse(18, -10, 6, 14, 0.5, 0, TAU); ctx.fill();
      ctx.setLineDash([1.4, 1.7]); line(ctx, cr([[1, -27.5], [12, -26.5], [20, -20.5], [24.8, -11], [25.4, -4]], false, 6), LW * 0.3, rgba(mix(K.lining, '#000000', 0.5), 0.85)); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(8, -27.5, 5, 1.2, 0.08, 0, TAU); ctx.fill();
      ctx.restore();
      I(ctx, brim, LW * 0.95, { closed: true, seed: 37, jit: 0.12 });
      // ears through the hood: far ear tip peeks behind, near ear through its slot
      ctx.save(); ctx.translate(eg[1][0], eg[1][1]); ctx.rotate(eg[1][2]); const ho = oval(0, 2.2, 8, 2.6, 0, 18); fill(ctx, ho, mix(K.cloakD, '#000000', 0.25)); I(ctx, ho, LW * 0.6, { closed: true, jit: 0.1 }); ctx.restore();
      earShape(ctx, eg[0][0] + 1, eg[0][1] - 1.5, eg[0][2], eg[0][3] * 0.8, 1, farC, LW, droop, false);
      nearEar(eg[1][0], eg[1][1] - 0.6, eg[1][2], eg[1][3] * 0.86);
      const d = cr([[28, -1], [29.6, 2.1], [28, 3.6], [26.4, 2.1]], true, 5); fill(ctx, d, 'rgba(210,240,250,0.95)'); I(ctx, d, LW * 0.32, { closed: true, col: rgba(V.ink, 0.6), jit: 0 });
    } else if (hatFn) hatFn(ctx, A);
    return A.eyes;
  }
  function sideFace(ctx, E, C, LW, look, blink) {
    const [x, y] = SIDE_EYE, kind = E.eye;
    // blush
    const gr = ctx.createRadialGradient(13, 8.5, 0, 13, 8.5, 5.5); gr.addColorStop(0, `rgba(244,120,128,${0.5 * V.blush * (E.blush ? 1.6 : 1)})`); gr.addColorStop(1, 'rgba(244,120,128,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(13, 8.5, 5.5, 3.4, 0, 0, TAU); ctx.fill();
    if (E.puff) { const p = oval(15, 9, 6, 5, 0, 18); fill(ctx, p, C.fur); I(ctx, p.slice(0, 10), LW * 0.5, { light: false, taper: 1 }); }
    // eye: an almond seen from the side (narrow, slanted forward)
    if (kind === 'happy') B(ctx, x - 3.6, y + 2, x - 0.5, y - 4.6, x + 3.4, y + 1.2, LW * 1.2, null, { taper: 0.85 });
    else if (kind === 'xx') { B(ctx, x - 3, y - 3, x, y, x + 3, y + 3, LW, null); B(ctx, x - 3, y + 3, x, y, x + 3, y - 3, LW, null); }
    else if (kind === 'closed' || (blink && kind !== 'wide')) B(ctx, x - 3.8, y + 0.6, x - 0.4, y + 4.2, x + 3.6, y + 0.2, LW * 1.15, null, { taper: 0.75 });
    else {
      const wide = kind === 'wide', rx = wide ? 4 : 3.3, ry = wide ? 6.4 : 5.8;
      const sh = cr([[x - rx, y + 0.5], [x - rx * 0.4, y - ry], [x + rx * 0.9, y - ry * 0.55], [x + rx, y + 1], [x + rx * 0.2, y + ry * 0.85], [x - rx * 0.7, y + ry * 0.6]], true, 6);
      ctx.save(); trace(ctx, sh); ctx.clip();
      const g = ctx.createLinearGradient(x, y - ry, x, y + ry); g.addColorStop(0, V.iris1); g.addColorStop(0.55, V.iris0); g.addColorStop(1, '#fff3c2');
      ctx.fillStyle = wide ? '#fffbf2' : g; ctx.fillRect(x - 8, y - 9, 16, 18);
      if (wide) { ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + 0.8, y + 0.5, 3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = mix(V.ink, '#000000', 0.2); ctx.beginPath(); ctx.ellipse(x + 1.2 + (look || 0) * 0.6, y + 1, wide ? 1.1 : 1.5, wide ? 1.3 : 3.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fffdf3'; ctx.beginPath(); ctx.ellipse(x - 0.8, y - 1.6, 1.5, 1.6, 0, 0, TAU); ctx.fill();
      const cover = { lid: 0.34, open: 0.14, focus: 0.28, squint: 0.5, smug: 0.5, teary: 0.04, wide: 0, curious: 0.05 }[kind] ?? 0.3;
      if (cover > 0) { ctx.fillStyle = C.tux ? C.patch[0] : C.fur; ctx.fillRect(x - 8, y - ry - 3, 16, ry * 2 * cover + 3); }
      if (kind === 'teary') { ctx.fillStyle = 'rgba(150,210,245,0.6)'; ctx.fillRect(x - 8, y + ry - 3.4, 16, 4); }
      ctx.restore();
      if (!wide) {
        const lyy = y - ry + ry * 2 * cover;
        I(ctx, [[x - rx * 0.95, lyy + 2], [x - rx * 0.2, lyy], [x + rx * 0.6, lyy + 0.6], [x + rx * 1.15, lyy + 2.4]], LW * 1.25, { light: false, taper: 0.45, jit: 0.05 });
        B(ctx, x + rx * 1.1, lyy + 2.2, x + rx * 1.5, lyy + 1.2, x + rx * 1.8, lyy - 0.4, LW * 0.55);
        B(ctx, x - rx * 0.6, y + ry * 0.6, x + rx * 0.2, y + ry * 0.95, x + rx * 0.9, y + ry * 0.45, LW * 0.42, rgba(V.ink, 0.85), { taper: 1 });
      } else I(ctx, sh, LW * 0.8, { closed: true, jit: 0.1 });
    }
    // brow
    const by = y - 9.6 + (E.browY || 0), a = -(E.brow || 0) * 0.8;
    B(ctx, x - 2.8, by + Math.sin(a) * 2, x + 0.2, by - 1, x + 3, by - Math.sin(a) * 2, LW * 1.05, C.tux ? '#f3ecdf' : V.ink, { taper: 0.75 });
    // nose (a little wedge at the front) + mouth under the muzzle
    const nose = cr([[23.6, 2.4], [25.6, 3.4], [24.6, 5.6], [22.8, 4.8]], true, 4);
    fill(ctx, nose, C.nose); I(ctx, nose, LW * 0.4, { closed: true, jit: 0 });
    const k = E.mouth;
    if (k === 'open' || k === 'yawn' || k === 'o' || k === 'grit') {
      const op = k === 'o' ? 2.2 : k === 'grit' ? 2.4 : 4;
      const mp = cr([[22.2, 8], [17.5, 8.8], [18.2, 8.8 + op], [21.2, 8 + op * 0.8]], true, 5);
      fill(ctx, mp, k === 'grit' ? '#fffaf0' : '#7d2f39'); I(ctx, mp, LW * 0.5, { closed: true, jit: 0.1 });
    } else if (k === 'wobble') I(ctx, [[22, 8.4], [20.5, 9.6], [19, 8.8], [17.5, 9.8]], LW * 0.55, { light: false, taper: 0.6 });
    else { B(ctx, 22.6, 7.6, 20.8, 10.2, 17.8, 9.2, LW * 0.6, null, { taper: 0.6 }); if (k === 'smirk') B(ctx, 17.8, 9.2, 16.8, 8.6, 16.2, 7.4, LW * 0.5); }
    // whiskers: forward from the muzzle
    for (let i = 0; i < 2; i++) { const y0 = 7.5 + i * 2.2; B(ctx, 18.5, y0, 26, y0 - 1.6 + i * 1.4, 33, y0 - 0.4 + i * 3, LW * 0.38, C.tux ? '#f4eee4' : rgba(V.ink, 0.9), { taper: 1, tlen: 0.6 }); }
    if (E.tear) { const d = cr([[12, 7], [13.6, 10.6], [12, 12], [10.4, 10.6]], true, 5); fill(ctx, d, 'rgba(170,220,250,0.9)'); }
  }

  /* ------------------------------------------------------------ lantern */
  function lanternArt(ctx, LW) {
    const brass = '#b98a3e', brassD = '#7d5524';
    ctx.strokeStyle = V.ink; ctx.lineWidth = LW * 0.5; ctx.beginPath(); ctx.arc(0, 1.8, 2.1, Math.PI * 1.05, Math.PI * 1.95 + TAU, false); ctx.stroke();
    const glass = cr([[-4.6, 6.6], [4.6, 6.6], [6.4, 12.4], [4.6, 18.2], [-4.6, 18.2], [-6.4, 12.4]], true, 5);
    fill(ctx, glass, '#ffd968');
    ctx.save(); trace(ctx, glass); ctx.clip();
    const g = ctx.createRadialGradient(0, 13.4, 0, 0, 12.4, 9.1); g.addColorStop(0, '#fffbe6'); g.addColorStop(0.32, '#ffe48a'); g.addColorStop(1, '#f0a83c');
    ctx.fillStyle = g; ctx.fillRect(-10, 2, 20, 20);
    fill(ctx, cr([[0, 8.8], [1.6, 12.8], [0, 14.6], [-1.6, 12.8]], true, 6), '#ffffff');
    ctx.restore();
    for (const gx of [-3.6, 0, 3.6]) line(ctx, cr([[gx * 0.85, 6.6], [gx * 1.35, 12.4], [gx * 0.85, 18.2]], false, 4), LW * 0.32, brassD);
    line(ctx, [[-6.2, 12.4], [6.2, 12.4]], LW * 0.32, brassD);
    I(ctx, glass, LW * 0.65, { closed: true, jit: 0.05 });
    const cap = cr([[-5.8, 7], [-3.4, 3.6], [3.4, 3.6], [5.8, 7]], false, 4).concat([[5.8, 7.4], [-5.8, 7.4]]); fill(ctx, cap, brass); I(ctx, cap, LW * 0.55, { closed: true, jit: 0 });
    const base = [[-5.6, 17.8], [5.6, 17.8], [4.8, 20.6], [-4.8, 20.6]]; fill(ctx, base, brass); I(ctx, base, LW * 0.55, { closed: true, jit: 0 });
  }
  /** Draw the (cached) lantern hanging from (hx,hy), swung by sw; returns the glass centre (same space). */
  function lanternAt(ctx, hx, hy, sw, sc, R) {
    const bm = R.bitmap(`L|${R.b}`, -9, -1, 18, 24, 1, g => lanternArt(g, R.LW));
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(sw); ctx.scale(sc, sc); blit(ctx, bm); ctx.restore();
    return { x: hx - Math.sin(sw) * 12.6 * sc, y: hy + Math.cos(sw) * 12.6 * sc };
  }

  /* ------------------------------------------------------------ body pieces */
  function tailPts(P, yaw, sit) {
    const a = P.tailA, bx = -12 + yaw * 2, by = sit ? -4 : -11, dir = -1;
    const tip = [bx + dir * (24 + Math.sin(a) * 4), by - 36 - Math.cos(a) * 2];
    return cr([[bx, by], [bx + dir * 14, by - 1 + a * 6], [bx + dir * 25, by - 12], [bx + dir * 28 + Math.sin(a) * 3, by - 27], tip, [tip[0] - dir * 5, tip[1] + 1], [tip[0] - dir * 6, tip[1] + 5.5]], false, 6);
  }
  function drawTail(ctx, pts, C, LW) {
    const tw = 7.2, wf = u => 1 - 0.4 * u;
    I(ctx, pts, tw + LW * 2, { light: false, taper: 0, wfn: wf, jit: 0.06 });
    ink(ctx, pts, tw, { col: C.fur, light: false, taper: 0, wfn: wf, jit: 0.04 });
    if (C.tail) ink(ctx, pts.slice(-20), tw, { col: C.tail, light: false, taper: 0, wfn: u => 0.72 - 0.3 * u, jit: 0.04 });
    if (C.tabby) for (const u of [0.34, 0.5, 0.64, 0.78]) { const i = Math.floor(u * (pts.length - 1)), a = pts[i], b = pts[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, r = tw * 0.5 * (1 - 0.4 * u); B(ctx, a[0] - Math.cos(ang) * r, a[1] - Math.sin(ang) * r, a[0], a[1] + 0.6, a[0] + Math.cos(ang) * r, a[1] + Math.sin(ang) * r, 2.2, C.tabby, { taper: 0.6 }); }
  }
  function foot(ctx, x, y, C, LW) {
    const p = cr([[x - 6.2, y], [x - 5.4, y - 4.8], [x, y - 5.8], [x + 5.6, y - 4.6], [x + 6.6, y]], true, 5);
    fill(ctx, p, paleOf(C)); I(ctx, p, LW * 0.9, { closed: true, seed: 61 });
    line(ctx, [[x - 1.2, y - 0.4], [x - 1.2, y - 2.4]], LW * 0.32, V.ink); line(ctx, [[x + 1.9, y - 0.4], [x + 1.9, y - 2.4]], LW * 0.32, V.ink);
  }
  function pawBeans(ctx, x, y, C, LW, r = 5.6, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const p = cr([[-r, 0.5], [-r * 0.8, -r * 0.8], [0, -r * 1.12], [r * 0.8, -r * 0.8], [r, 0.5], [r * 0.6, r * 0.95], [-r * 0.6, r * 0.95]], true, 6);
    fill(ctx, p, paleOf(C)); I(ctx, p, LW * 0.75, { closed: true, jit: 0.1 });
    fill(ctx, cr([[-r * 0.42, r * 0.35], [0, -r * 0.05], [r * 0.42, r * 0.35], [r * 0.25, r * 0.7], [-r * 0.25, r * 0.7]], true, 5), BEAN);
    for (const [bx, by] of [[-0.62, -0.32], [-0.22, -0.68], [0.22, -0.68], [0.62, -0.32]]) fill(ctx, oval(bx * r, by * r, r * 0.17, r * 0.2, 0, 10), BEAN);
    ctx.restore();
  }
  /** An arm: cloak sleeve (with mustard cuff), garment sleeve or bare fur; mitten paw at (px,py). */
  function arm(ctx, sx, sy, px, py, C, F, LW, far, mid, beans) {
    const mx = mid ? mid[0] : (sx + px) / 2 + (far ? -2 : 3), my = mid ? mid[1] : Math.max(sy, py) + 2;
    const K = F.cloak, Gm = F.garment && F.garment.pat !== 'vest' ? F.garment : null;
    const col = K ? (far ? K.cloakD : K.cloak) : Gm ? (far ? (Gm.dark || Gm.main) : Gm.main) : (far ? mix(C.fur, C.deep, 0.3) : C.fur);
    if (Math.hypot(px - sx, py - sy) > 6) {
      const pts = cr([[sx, sy], [mx, my], [px, py]], false, 6);
      const w = K ? 8.6 : 8.2;
      line(ctx, pts, w + LW * 2, V.ink); line(ctx, pts, w, col);
      if (K && !far) line(ctx, pts.slice(0, Math.floor(pts.length * 0.7)), 2.2, rgba(K.cloakL, 0.6));
      if (!K && !Gm && C.tabby) for (const u of [0.35, 0.6]) { const p = pts[Math.floor(u * (pts.length - 1))]; line(ctx, [[p[0] - 3.4, p[1] - 1], [p[0] + 3.4, p[1] + 1]], 2, C.tabby); }
      if (K || (Gm && Gm.trim)) {
        const n = pts.length, a = pts[n - 3], b = pts[n - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        ctx.save(); ctx.translate(b[0] - Math.cos(ang) * 3.2, b[1] - Math.sin(ang) * 3.2); ctx.rotate(ang);
        const cuff = [[-1.6, -4.6], [1.6, -4.6], [1.6, 4.6], [-1.6, 4.6]]; fill(ctx, cuff, K ? K.lining : Gm.trim); I(ctx, cuff, LW * 0.45, { closed: true, jit: 0, taper: 0 });
        ctx.restore();
      }
    }
    if (beans) { pawBeans(ctx, px, py, C, LW); return; }
    const pw = cr([[px - 4.6, py + 1], [px - 3, py - 3.4], [px + 1.5, py - 4], [px + 4.8, py - 1], [px + 4, py + 3.6], [px - 2, py + 4.2]], true, 5);
    fill(ctx, pw, paleOf(C)); I(ctx, pw, LW * 0.72, { closed: true, seed: 71 });
    line(ctx, [[px + 0.2, py + 1.2], [px + 0.6, py + 3.6]], LW * 0.28, V.ink); line(ctx, [[px + 2.6, py + 0.6], [px + 3, py + 3]], LW * 0.28, V.ink);
  }
  function satchel(ctx, x, y, LW) {
    const bk = [[x - 4.5, y - 6.5], [x + 3, y - 8.5], [x + 4.4, y + 1], [x - 3.6, y + 2]];
    fill(ctx, bk, '#2c4064'); line(ctx, [[x - 3.3, y - 5.8], [x + 2.4, y - 7.4]], LW * 0.42, '#e9c46a'); I(ctx, bk, LW * 0.55, { closed: true });
    line(ctx, [[x + 1.2, y - 7.6], [x + 2.4, y - 1]], LW * 0.45, '#d65a4a');
    const bag = cr([[x - 8, y - 2], [x + 8, y - 3], [x + 9, y + 7], [x + 7, y + 11], [x - 7, y + 11], [x - 9, y + 7]], true, 4);
    fill(ctx, bag, '#8c5b3b');
    ctx.save(); trace(ctx, bag); ctx.clip(); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x - 10, y + 7, 22, 6); ctx.restore();
    I(ctx, bag, LW * 0.8, { closed: true, seed: 81 });
    const flap = cr([[x - 8.4, y - 2.2], [x + 8.4, y - 3.2], [x + 7.4, y + 4], [x, y + 6.2], [x - 7.4, y + 4.6]], true, 4);
    fill(ctx, flap, '#6e4329'); I(ctx, flap, LW * 0.7, { closed: true });
    fill(ctx, [[x - 3, y + 1.4], [x + 1.4, y - 0.6], [x + 2.4, y + 1.4], [x + 1.4, y + 3.2]], 'rgba(233,196,106,0.85)');
    const cl = oval(x, y + 5.6, 1.7, 1.5, 0, 10); fill(ctx, cl, '#e9b65a'); I(ctx, cl, LW * 0.4, { closed: true, jit: 0 });
  }
  function charm(ctx, x, y, LW, sc = 1, sw = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); LW /= sc; ctx.rotate(sw);
    line(ctx, [[0, 0], [0, 4.5]], LW * 0.35, V.ink);
    ctx.translate(0, 8.5); ctx.rotate(Math.PI / 2 - 0.15);
    const body = cr([[-4.4, 0], [-1, -2.6], [3.4, -1.6], [4.6, 0], [3.4, 1.6], [-1, 2.6]], true, 5), tail = [[-3.8, 0], [-7, -2.6], [-6.2, 0], [-7, 2.6]];
    fill(ctx, tail, '#d9a443'); I(ctx, tail, LW * 0.45, { closed: true, jit: 0 });
    fill(ctx, body, '#f0c35c'); ctx.save(); trace(ctx, body); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-4, -2.6, 8, 1.2); ctx.restore(); I(ctx, body, LW * 0.5, { closed: true, jit: 0 });
    fill(ctx, oval(2.4, -0.4, 0.6, 0.6, 0, 8), V.ink);
    ctx.restore();
  }
  function fishProp(ctx, x, y, ang, LW, sc, col) {
    const c0 = col && col.body || '#f59d54', c1 = col && col.fin || '#e86b45';
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    const body = cr([[-16, 0], [-6, -7.5], [8, -6.5], [16, 0], [8, 6.5], [-6, 7]], true, 6), tail = cr([[-14, 0], [-23, -7.5], [-20.5, 0], [-23, 7.5]], true, 4);
    fill(ctx, tail, c1); I(ctx, tail, LW * 0.8, { closed: true });
    fill(ctx, body, c0);
    ctx.save(); trace(ctx, body); ctx.clip(); fill(ctx, [[-20, 2], [20, 1], [20, 10], [-20, 10]], 'rgba(255,240,215,0.75)'); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(2, -4.2, 6, 1.4, -0.05, 0, TAU); ctx.fill(); ctx.restore();
    I(ctx, body, LW * 0.9, { closed: true });
    fill(ctx, oval(9.5, -1.5, 1.7, 1.7, 0, 10), V.ink); fill(ctx, oval(9.1, -2, 0.6, 0.6, 0, 8), '#fff');
    B(ctx, -2, -6.5, 2, -11, 6, -6, LW * 0.7);
    ctx.restore();
  }

  /** Bell cloak with folds (body space). h = hem sway, L = lantern pos for the warm bounce light. */
  function cloak(ctx, K, h, LW, yaw, L, opt = {}) {
    const sit = !!opt.sit, dy = sit ? 13 : 0, wk = sit ? 1.1 : 1;
    const hemY = sit ? 4 : 0;
    const hemPts = [[28 * wk + h, -7.5 + hemY], [20 * wk + h, -10 + hemY], [12.5 * wk + h * 0.7, -6.5 + hemY], [4 + h * 0.5, -9.8 + hemY], [-4 + h * 0.4, -6.5 + hemY], [-12 * wk + h * 0.3, -9.6 + hemY], [-20 * wk + h * 0.6, -6.8 + hemY], [-28 * wk + h, -8.5 + hemY]];
    const pts = cr([[-11, -62 + dy], [11, -62 + dy], [18.5 * wk, -50 + dy], [22.5 * wk, -32 + dy * 0.6], [26.5 * wk + h, -14 + hemY]].concat(hemPts).concat([[-26.5 * wk + h, -14 + hemY], [-22.5 * wk, -32 + dy * 0.6], [-18.5 * wk, -50 + dy]]), true, 6);
    fill(ctx, pts, K.cloak);
    ctx.save(); trace(ctx, pts); ctx.clip();
    ctx.fillStyle = rgba(K.cloakD, 0.8); ctx.beginPath(); ctx.moveTo(7 + yaw * 4, -62 + dy); ctx.quadraticCurveTo(15, -36, 11 + h, -4); ctx.lineTo(40, -4); ctx.lineTo(40, -62 + dy); ctx.fill();
    ctx.fillStyle = rgba(K.cloakL, 0.45); ctx.beginPath(); ctx.ellipse(-12, -42 + dy * 0.6, 5.5, 17 - dy * 0.3, 0.18, 0, TAU); ctx.fill();
    for (const [vx, top] of [[20 * wk + h, -44], [4 + h * 0.5, -48], [-12 * wk + h * 0.3, -46]]) {
      const tp = top + dy * 0.7, g = ctx.createLinearGradient(0, tp, 0, -8); g.addColorStop(0, rgba(K.cloakD, 0)); g.addColorStop(1, rgba(K.cloakD, 0.75));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(vx * 0.45, tp); ctx.quadraticCurveTo(vx - 2.5, -24 + dy * 0.3, vx - 3.6, -6 + hemY); ctx.lineTo(vx + 3.6, -6 + hemY); ctx.quadraticCurveTo(vx + 2.5, -24 + dy * 0.3, vx * 0.45 + 1, tp); ctx.fill();
      B(ctx, vx * 0.5, tp + 8, vx - 0.6, -24 + dy * 0.3, vx, -9 + hemY, LW * 0.5, rgba(V.ink, 0.5), { taper: 1 });
    }
    for (const rx of [12.5 * wk + h * 0.7, -4 + h * 0.4, -20 * wk + h * 0.6]) B(ctx, rx * 0.5, -44 + dy * 0.7, rx - 0.5, -26 + dy * 0.3, rx, -9 + hemY, 1.6, rgba(K.cloakL, 0.55), { taper: 1 });
    ctx.globalAlpha = 0.55; for (const [sx, l] of [[-15, 16], [-8, 10], [9, 12]]) B(ctx, sx, -50 + dy, sx - 1.2, -50 + dy + l * 0.5, sx - 0.6, -50 + dy + l + 8, 1.3, '#ffffff', { taper: 1 }); ctx.globalAlpha = 1;
    if (L) { ctx.globalCompositeOperation = 'source-atop'; const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, 34); g.addColorStop(0, 'rgba(255,200,110,0.55)'); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.fillRect(-40, -70, 80, 76); ctx.globalCompositeOperation = 'source-over'; }
    fill(ctx, cr(hemPts.map(([x, y]) => [x * 1.05, y - 3.2]), false, 5).concat([[34, 6], [-34, 6]]), K.lining);
    const sx = 4 + yaw * 9;
    B(ctx, sx, -58 + dy, sx + 1.5, -34 + dy * 0.5, sx + 0.5 + h * 0.5, -11 + hemY, LW * 0.7, null, { taper: 0.6 });
    for (const ty of [-44, -30]) { const tg = oval(sx + 1.2, ty + dy * 0.7, 1.1, 2.6, 0.2, 12); fill(ctx, tg, '#e7d3a8'); I(ctx, tg, LW * 0.4, { closed: true, jit: 0 }); }
    ctx.restore();
    I(ctx, pts, LW * 1.02, { closed: true, seed: 91, jit: 0.18 });
    return pts;
  }

  /** Bare torso (what is under the cloak), 3/4 or profile. */
  function torsoPts(yaw, dy = 0) {
    if (yaw > 0.6) return cr([[-7, -61], [9, -61], [14.5, -52], [17, -38], [18.5, -26], [15, -16.5], [5, -12], [-9, -12], [-15, -17], [-16, -30], [-14, -46]].map(([x, y]) => [x, y + dy]), true, 6);
    const k = 1 - yaw * 0.14;
    return cr([[-12, -61], [12, -61], [17, -52], [19.5, -38], [19.5 + yaw * 3, -26], [16 + yaw * 2, -16.5], [7, -12], [-7, -12], [-15.5, -16.5], [-19, -26], [-19.5, -38], [-17, -52]].map(([x, y]) => [x * k + yaw * (y < -40 ? 2 : 4), y + dy]), true, 6);
  }
  function bodyMarks(ctx, C, yaw, LW, dy = 0) {
    const pale = paleOf(C), bx = yaw * 8, side = yaw > 0.6;
    ctx.save(); ctx.translate(0, dy);
    if (C.tux) fill(ctx, cr([[-26, -64], [-2 + bx, -64], [-6 + bx, -52], [-12 + bx, -40], [-26, -32]], true, 6), C.patch[0]);
    else if (C.patch) { fill(ctx, cr([[8 + bx, -64], [26, -62], [26, -44], [14 + bx, -46]], true, 6), C.patch[0]); fill(ctx, cr([[-26, -34], [-13, -32], [-12, -16], [-26, -12]], true, 6), C.patch[1]); }
    if (C.tabby) for (const sd of side ? [-1] : [-1, 1]) for (let i = 0; i < 3; i++) { const y = -50 + i * 11, x = side ? -12 + i * 2 : sd * 21 + yaw * 3; B(ctx, x, y, x - sd * 5, y + 1.5, x - sd * 8, y + 4.5, 2.8, C.tabby, { taper: 0.9 }); }
    if (side) { const bib = cr([[4, -60], [10, -59], [15, -44], [16.5, -28], [12, -15], [5, -14], [6, -30], [4, -46]], true, 6); fill(ctx, bib, pale); }
    else {
      const k = 1 - yaw * 0.35;
      const bib = cr([[-7 * k + bx, -59], [7 * k + bx, -59], [11.5 * k + bx, -42], [11 * k + bx, -26], [5 * k + bx, -15], [-5 * k + bx, -15], [-11 * k + bx, -26], [-11.5 * k + bx, -42]], true, 6);
      fill(ctx, bib, pale);
      if (!C.tabby) { I(ctx, bib.slice(7, 33), LW * 0.4, { col: rgba(C.deep, 0.85), light: false, taper: 1, jit: 0.35 }); I(ctx, bib.slice(39, 64), LW * 0.4, { col: rgba(C.deep, 0.85), light: false, taper: 1, jit: 0.35 }); }
    }
    ctx.fillStyle = rgba(C.deep, 0.42); ctx.beginPath(); ctx.ellipse(22 + yaw * 2, -32, 10, 30, 0.12, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(C.deep, 0.3); ctx.beginPath(); ctx.ellipse(2, -9, 22, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-12 + bx * 0.4, -46, 3.4, 9, 0.2, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function leg(ctx, hx, hy, fx, fy, C, LW, far) {
    line(ctx, [[hx, hy], [fx, fy - 3]], 10 + LW * 2, V.ink); line(ctx, [[hx, hy], [fx, fy - 3]], 10, far ? mix(C.fur, C.deep, 0.35) : C.fur);
    foot(ctx, fx, fy, C, LW);
  }
  function collar(ctx, x, y, LW, yaw) {
    const c = cr([[-11.5 + yaw * 3, -2.5], [yaw * 4, 0], [11.5 + yaw * 4, -2.5], [12 + yaw * 4, 1.8], [yaw * 4, 4.4], [-12 + yaw * 3, 1.8]].map(([a, b]) => [a + x, b + y]), true, 5);
    fill(ctx, c, '#2a6276'); I(ctx, c, LW * 0.7, { closed: true, jit: 0.05 });
    charm(ctx, x + 1 + yaw * 5, y + 3.2, LW, 1.05);
  }
  function scarf(ctx, col, yaw, LW, dy = 0) {
    ctx.save(); ctx.translate(0, dy);
    const sc = cr([[-15, -61], [0, -56], [15, -61], [16, -54], [0, -49], [-16, -54]], true, 5);
    fill(ctx, sc, col); I(ctx, sc, LW, { closed: true });
    const tl = cr([[7 + yaw * 4, -54], [11 + yaw * 4, -42], [8 + yaw * 4, -33], [2 + yaw * 4, -34], [2 + yaw * 4, -52]], true, 5);
    fill(ctx, tl, col); I(ctx, tl, LW * 0.9, { closed: true });
    for (let i = 0; i < 3; i++) line(ctx, [[3 + yaw * 4 + i * 2.2, -34], [3 + yaw * 4 + i * 2.2 + 0.3, -30.5]], LW * 0.6, col);
    ctx.setLineDash([1.4, 1.6]); line(ctx, cr([[-14, -57], [0, -52.5], [14, -57]], false, 5), LW * 0.3, 'rgba(255,255,255,0.6)'); ctx.setLineDash([]);
    ctx.restore();
  }
  /** Neck: clasp (cloak) or collar + tag (bare), then the wardrobe accessory. */
  function neck(ctx, F, C, LW, yaw, dy, t) {
    const W = typeof CatWear !== 'undefined' ? CatWear : null;
    const acc = F.acc && W && W.neck && W.neck[F.acc];
    if (F.cloak) {
      const cx = 3 + yaw * 8, cy = -59 + dy;
      const cl = oval(cx, cy, 2.6, 2.3, 0, 14); fill(ctx, cl, F.cloak.trim); I(ctx, cl, LW * 0.5, { closed: true, jit: 0 }); fill(ctx, oval(cx - 0.8, cy - 0.7, 0.8, 0.6, 0, 8), 'rgba(255,255,255,0.7)');
    } else if (!acc || !W.neckReplacesCollar || !W.neckReplacesCollar[F.acc]) collar(ctx, 0, -59 + dy, LW, yaw);
    if (F.scarf) scarf(ctx, F.scarf, yaw, LW, dy);
  }
  /** Wardrobe neck accessory (drawn after the head so the raised hood doesn't hide it). */
  function neckAcc(ctx, F, C, LW, yaw, dy, side) {
    const W = typeof CatWear !== 'undefined' ? CatWear : null, acc = F.acc && W && W.neck && W.neck[F.acc];
    if (!acc) return;
    acc(ctx, wearKit({ LW, t: 1.3, yaw, C, F, nx: side ? 8 : 1 + yaw * 4, ny: (F.hoodUp ? -55.5 : -58.5) + dy, cloak: !!F.cloak, side }));
  }
  function garment(ctx, F, C, LW, yaw, tp, view, dy) {
    const W = typeof CatWear !== 'undefined' ? CatWear : null, Gm = F.garment;
    if (!Gm || !W || !W.garment) return;
    const fn = W.garment[Gm.id] || W.garment._default;
    fn(ctx, wearKit({ LW, yaw, C, F, G: Gm, tp, view, dy, seam: 2 + yaw * 9 }));
  }

  /* ------------------------------------------------------------ pose solver (body space) */
  function solve(o, E) {
    const t = o.t || 0, P = { kind: 'stand', frame: 0, bob: 0, lean: 0, sy: 1, lift: [0, 0], fx: [0, 0], pawN: [17, -33], pawF: [-14, -34], midN: null, midF: null,
      tailA: Math.sin(t * 1.3) * 0.08, swing: Math.sin(t * 2.1) * 0.16, rod: null, jump: 0, hem: 0, fish: null, view: '34', yaw: 0.2, headDY: 0, tilt: 0, marks: [], look: 0 };
    const pose = o.pose;
    if (pose === 'walk' || pose === 'run') {
      const fast = pose === 'run', w = o.phase != null ? o.phase * (fast ? 0.45 : 0.7) : t * TAU * (fast ? 2.4 : 1.5);
      const fr = Math.floor(cyc(w, TAU) * 8) % 8, wq = fr / 8 * TAU;
      P.kind = 'walk'; P.frame = fr; P.view = 'side'; P.yaw = 0.72;
      P.fx = [Math.sin(wq) * 7, Math.sin(wq + Math.PI) * 7]; P.lift = [Math.max(0, Math.cos(wq)) * 4.5, Math.max(0, Math.cos(wq + Math.PI)) * 4.5];
      P.hem = Math.sin(wq) * 1.6;
      P.bob = -Math.abs(Math.cos(w)) * (fast ? 3 : 2); P.lean = fast ? 0.1 : 0.05; P.swing = Math.sin(w) * 0.35; P.tailA = Math.sin(w) * 0.12;
      const sw = Math.sin(w) * 8;
      P.pawN = [7 + sw, -32]; P.pawF = [1 - sw, -33]; P.midN = [5 + sw * 0.3, -43]; P.midF = [-1 - sw * 0.3, -44];
      P.shN = [4, -53]; P.shF = [-1, -54];
    } else if (pose === 'sit' || pose === 'yawn') {
      P.kind = 'sit'; P.headDY = 13; P.sy = 1 + Math.sin(t * 2.2) * 0.01;
      P.pawN = [8, -18]; P.pawF = [-6, -18]; P.midN = [15, -30]; P.midF = [-14, -30];
      P.shN = [12.6, -40]; P.shF = [-9.6, -40];
      P.look = Math.sin(t * 0.37) > 0.75 ? 0.5 : 0;
    } else if (pose === 'sleep') {
      P.kind = 'sleep'; P.sy = 1 + Math.sin(t * 1.4) * 0.025; P.bob = -Math.sin(t * 1.4) * 0.3;
    } else if (pose === 'hop' || pose === 'celebrate') {
      const u = cyc(t, 0.9), hop = Math.sin(u * Math.PI);
      P.kind = 'stand'; P.jump = -hop * 12; P.sy = 1 + (u < 0.12 || u > 0.9 ? -0.06 : 0.04 * hop);
      P.lift = [hop * 3, hop * 3]; P.hem = Math.sin(t * 9) * 1.5; P.tailA = Math.sin(t * 9) * 0.3; P.swing = Math.sin(t * 7) * 0.5;
      if (o.fish) { const py = -120 - hop * 2; P.pawN = [21, py]; P.pawF = [-18, py]; P.midN = [32, -70]; P.midF = [-28, -70]; P.fish = { x: 2, y: -136 - hop * 2, wig: Math.sin(t * 14) * 0.12 }; }
      else { const py = -96 - hop * 3; P.pawN = [26, py + Math.sin(t * 9) * 2]; P.pawF = [-24, py - Math.sin(t * 9) * 2]; P.midN = [30, -66]; P.midF = [-28, -66]; }
      P.marks.push('spark');
    } else if (pose === 'fish' || pose === 'hold') {
      const T = clamp(o.tension || 0, 0, 1), j = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
      P.kind = 'stand'; P.frame = T > 0.45 ? 1 : 0;
      P.lean = -T * 0.2 + (T > 0.45 ? Math.sin(t * 5.3) * 0.03 : 0); P.bob = T > 0.45 ? 0.6 + j * 0.4 * T : 0;
      P.fx = T > 0.45 ? [10, -6] : [5, -5]; P.tailA = -0.35 * T + Math.sin(t * 1.3) * 0.08; P.swing = T > 0.45 ? Math.sin(t * 9) * 0.45 : Math.sin(t * 2.1) * 0.16; P.hem = T > 0.45 ? 3 : 0;
      P.pawN = [18, -38]; P.pawF = [11, -33];
      P.grip = o._gripLocal || null;
    } else if (pose === 'cast') {
      const u = o.castU ?? cyc(t, 2.8), ang = keys(u, [[0, -0.75], [0.36, -2.3], [0.46, -0.42], [0.6, -0.58], [1, -0.62]], ease);
      P.kind = 'stand'; P.lean = keys(u, [[0, 0], [0.36, -0.12], [0.46, 0.13], [0.7, 0.03], [1, 0]]);
      P.rod = { ang, bend: keys(u, [[0, 0.05], [0.36, -0.25], [0.44, 0.5], [0.55, 0.12], [1, 0.08]]), fly: u > 0.42 ? clamp((u - 0.42) / 0.22, 0, 1) : 0, u };
      P.pawN = [17, -40]; P.pawF = [10, -37]; P.fx = [6, -6]; P.hem = -P.lean * 10; P.swing = Math.sin(t * 2.4) * 0.25 - P.lean * 2;
    } else if (pose === 'reel') {
      const j = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
      P.kind = 'stand'; P.frame = 1; P.lean = -0.2 + Math.sin(t * 5.3) * 0.04; P.bob = 0.6 + j * 0.4;
      P.rod = { ang: -0.92 + Math.sin(t * 4.1) * 0.1 + j * 0.02, bend: 1.0 + Math.sin(t * 6) * 0.12, taut: true, crank: t * 9 };
      P.pawN = [18, -38]; P.pawF = [11, -33]; P.fx = [10, -6]; P.tailA = -0.35 + j * 0.05; P.swing = Math.sin(t * 9) * 0.45; P.hem = 3;
    } else { // idle / stand
      P.sy = 1 + Math.sin(t * 2.2) * 0.012; P.look = Math.sin(t * 0.37) > 0.7 ? 0.5 : 0;
      P.pawN = [17, -33]; P.pawF = [-14, -34]; P.midN = [19, -44]; P.midF = [-17, -44];
    }
    if (!P.shN) { P.shN = [10 + P.yaw * 3, -54]; P.shF = [-6 + P.yaw * 6, -54]; }
    if (E.tilt) P.tilt += E.tilt;
    return P;
  }

  /* ------------------------------------------------------------ bitmap cache + composition */
  const cache = new Map(); let cacheHits = 0, cacheMiss = 0;
  const CACHE_MAX = 90;
  function blit(ctx, bm) { ctx.drawImage(bm.cv, bm.x0, bm.y0, bm.w, bm.h); }
  /** Renderer context for one draw: size bucket b, bitmap resolution kq (device px per unit), line width. */
  function makeR(k, dpr) {
    const b = Math.ceil(Math.log2(Math.max(0.05, k)) * 4 - 1e-6), kq = Math.pow(2, b / 4);
    const sCss = kq / Math.max(1, dpr);
    const LW = V.lwK * Math.max(V.minLW, 1.35 / sCss);
    const R = { b, kq, LW, bitmap(key, x0, y0, w, h, sc, fn) {
      let bm = cache.get(key);
      if (bm) { cache.delete(key); cache.set(key, bm); cacheHits++; return bm; }
      cacheMiss++;
      const kk = kq * sc, pad = 1;
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * kk) + pad * 2); cv.height = Math.max(1, Math.ceil(h * kk) + pad * 2);
      const g = cv.getContext('2d');
      g.setTransform(kk, 0, 0, kk, (-x0) * kk + pad, (-y0) * kk + pad);
      LWc = LW; fn(g);
      if (V.grain > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = V.grain; g.fillStyle = grain(g); g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      bm = { cv, x0: x0 - pad / kk, y0: y0 - pad / kk, w: cv.width / kk, h: cv.height / kk };
      cache.set(key, bm); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      return bm;
    } };
    return R;
  }
  let comp = null, compG = null;
  const BOX = { w: 150, h: 196, ox: 75, oy: 168 };        // body units
  const BOX_SWIM = { w: 210, h: 180, ox: 105, oy: 150 };  // swim units (1 unit = 1 px at scale 1)
  function autoLit() { try { return typeof GameEvents !== 'undefined' && GameEvents.isNight ? !!GameEvents.isNight() : false; } catch (e) { return false; } }
  const last = { pose: null, expr: null, coat: null, lit: false, look: null };

  function draw(ctx, x, y, opts = {}) {
    const o = Object.assign({ pose: 'sit', t: 0, scale: 1, facing: 1, mood: 'neutral', light: 1 }, opts);
    if (o.pose === 'idle' || o.pose === 'stand') o.pose = 'idle';
    const swim = o.pose === 'swim', unit = swim ? 1 : U, s = o.scale * unit, fc = o.facing < 0 ? -1 : 1;
    if (swim) y += SWIM_LIFT * s; // callers pass the body centre
    const C = coatOf(o), F = lookOf(o), lit = o.lantern != null ? !!o.lantern : autoLit();
    const exprId = exprOf(o), E = EXPR[exprId];
    const m = ctx.getTransform(), ks = Math.hypot(m.a, m.b) || 1, dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const k = ks * s;                                                        // device px per local unit
    const sq = swim && o.turn != null ? clamp(Math.abs(o.turn), 0.3, 1) : 1, sy = 1 + (1 - sq) * 0.1;
    const R = makeR(k, dpr);
    if (swim) o._sq = sq;
    if (o.grip && !swim) o._gripLocal = [(o.grip.x - x) / s * fc / V.bodySX, (o.grip.y - y) / s];
    const X = swim ? BOX_SWIM : BOX;
    const light = clamp(o.light, 0, 1), tinted = !!(o.tint || light < 0.985);
    const ox = fc > 0 ? X.ox * sq : (X.w - X.ox) * sq;
    // Direct mode (no tint, opaque): layers straight onto ctx. Tinted / translucent: through one cat-sized buffer.
    const direct = !tinted && (ctx.globalAlpha >= 0.999);
    let g, pw = 0, ph = 0;
    if (direct) { g = ctx; ctx.save(); ctx.translate(x, y); ctx.scale(fc * s * sq, s * sy); }
    else {
      pw = Math.min(2048, Math.ceil(X.w * k * sq)); ph = Math.min(2048, Math.ceil(X.h * k * sy));
      if (!comp) { comp = document.createElement('canvas'); compG = comp.getContext('2d'); }
      if (comp.width < pw || comp.height < ph) { comp.width = Math.max(comp.width, pw); comp.height = Math.max(comp.height, ph); }
      g = compG;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, pw + 2, ph + 2);
      g.setTransform(k * fc * sq, 0, 0, k * sy, ox * k, X.oy * k * sy);
    }
    LWc = R.LW;
    let L = null;
    try { L = swim ? drawSwim(g, o, C, F, R, exprId, lit) : drawLand(g, o, C, F, R, exprId, E, lit); }
    catch (e) { if (!draw._warned) { draw._warned = true; console.warn('Cat.draw', e); } }
    let toCaller;
    if (direct) { ctx.restore(); const inv = m.inverse(); toCaller = (px, py) => ({ x: inv.a * px + inv.c * py + inv.e, y: inv.b * px + inv.d * py + inv.f }); }
    else {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop';
      g.fillStyle = o.tint || `rgba(24,34,78,${((1 - light) * 0.5).toFixed(3)})`; g.fillRect(0, 0, pw, ph);
      g.globalCompositeOperation = 'source-over';
      ctx.drawImage(comp, 0, 0, pw, ph, x - ox * s, y - X.oy * sy * s, pw / ks, ph / ks);
      toCaller = (px, py) => ({ x: x - ox * s + px / ks, y: y - X.oy * sy * s + py / ks });
    }
    // lantern light: a cheap additive radial glow (+ a warm pool on the ground) after the night tint
    let LL = null;
    if (L) {
      const p = toCaller(L.px, L.py);
      LL = { x: p.x, y: p.y, r: (swim ? 58 : 44) * s * (L.k || 1), lit };
      if (lit && o.glow !== false) glowAt(ctx, LL, t0(o), swim ? 1 : (L.dim ? 0.45 : 1), L.groundY != null ? toCaller(L.px, L.groundY).y : null, s);
    }
    api.lastLantern = LL;
    last.pose = o.pose; last.expr = exprId; last.coat = C.id; last.lit = !!(lit && L); last.look = F.headSig + '|' + F.bodySig; last.scene = (typeof Game !== 'undefined' && Game.scene) || null;
    if (api.onDraw) { try { api.onDraw(o, last); } catch (e) { /* debug hook */ } }
    return LL;
  }
  const t0 = o => o.t || 0;
  function glowAt(ctx, L, t, a, groundY, s) {
    const fl = 0.86 + Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3) * 0.05;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const r = L.r, gr = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, r);
    gr.addColorStop(0, `rgba(255,222,140,${(0.5 * a * fl).toFixed(3)})`); gr.addColorStop(0.18, `rgba(255,196,100,${(0.3 * a * fl).toFixed(3)})`);
    gr.addColorStop(0.5, `rgba(255,160,70,${(0.1 * a * fl).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = gr; ctx.fillRect(L.x - r, L.y - r, r * 2, r * 2);
    if (groundY != null) {
      ctx.translate(L.x, groundY); ctx.scale(1, 0.22);
      const R = r * 0.85, gp = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      gp.addColorStop(0, `rgba(255,200,110,${(0.3 * a * fl).toFixed(3)})`); gp.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = gp; ctx.fillRect(-R, -R, R * 2, R * 2);
    }
    ctx.restore();
  }
  /** Comp-pixel position of a local point (for the glow / Cat.lastLantern). */
  function devPt(g, x, y) { const m = g.getTransform(); return { px: m.a * x + m.c * y + m.e, py: m.b * x + m.d * y + m.f }; }

  /* ------------------------------------------------------------ land poses */
  function headBitmap(R, C, F, view, exprId, E, blink, look, extra = {}) {
    const key = `H|${view}|${exprId}|${blink ? 1 : 0}|${look}|${C.id}|${F.headSig}|${extra.key || ''}|${R.b}`;
    return R.bitmap(key, -48, -56, 96, 90, extra.sc || 1, g => {
      const s = { E, C, F, LW: R.LW, yaw: extra.yaw ?? 0.2, look, blink, t: 1.3, goggles: extra.goggles, noWhisk: extra.noWhisk };
      if (view === 'side') headSide(g, s); else head(g, s);
    });
  }
  function drawLand(g, o, C, F, R, exprId, E, lit) {
    const t = o.t || 0, LW = R.LW, P = solve(o, E), yaw = P.yaw, side = P.view === 'side';
    const blink = !o.noBlink && cyc(t, 3.9, 0.3) < 0.035;
    if (P.kind === 'sleep') return drawSleep(g, o, C, F, R, lit, P);
    const sit = P.kind === 'sit', dy = sit ? 13 : 0;
    if (F.cloak && !P.grip && !P.rod && !P.fish && o.pose !== 'hop' && o.pose !== 'celebrate') {
      if (P.kind === 'stand') { P.pawN = [6.5, -42]; P.midN = null; P.pawF = null; }
      if (sit) { P.pawN = [9, -27]; P.midN = null; P.pawF = null; }
      if (P.kind === 'walk') { P.pawN = [9 + P.swing * 6, -40]; P.midN = null; P.pawF = null; }
    }
    // ground shadow
    g.fillStyle = 'rgba(20,16,30,0.22)'; g.beginPath(); g.ellipse(0, 0, (sit ? 30 : 27) * V.bodySX - Math.abs(P.jump) * 0.6, 4.4, 0, 0, TAU); g.fill();
    g.save();
    g.translate(0, P.jump); g.rotate(P.lean); g.scale(1, P.sy); g.translate(0, P.bob);
    if (P.grip) { // the paws on the rod handle: grip given in body space before the pose transforms → undo them
      let [gx, gy] = P.grip; gy -= P.jump; const c = Math.cos(-P.lean), sn = Math.sin(-P.lean); const rx = gx * c - gy * sn, ry = gx * sn + gy * c;
      gx = rx; gy = ry / P.sy - P.bob; P.pawN = [gx, gy]; P.pawF = [gx - 6, gy + 4]; P.midN = null; P.midF = null;
    }
    g.save(); g.scale(V.bodySX, 1);
    // tail (live) — behind everything
    const tp = tailPts(P, yaw, sit);
    drawTail(g, tp, C, LW);
    // far arm (behind the body)
    if (P.pawF) arm(g, P.shF[0], P.shF[1], P.pawF[0], P.pawF[1], C, F, LW, true, P.midF);
    // body bitmap
    const bkey = `B|${P.kind}|${P.frame}|${C.id}|${F.bodySig}|${lit ? 1 : 0}|${R.b}`;
    const bm = R.bitmap(bkey, -50, -76, 100, 86, 1, b => bodyArt(b, P, C, F, R.LW, yaw, side, sit, dy, lit));
    blit(g, bm);
    // lantern on the hooked tail tip (live: it swings)
    const hk = tp[tp.length - 1];
    let L = null;
    if (o.noLantern !== true) { const lp = lanternAt(g, hk[0], hk[1] + 1, P.swing, 1, R); L = devPt(g, lp.x, lp.y); L.groundY = devPt(g, lp.x, -P.bob).py; }
    g.restore();
    // head bitmap
    const hx = 1 + yaw * 2, hy = V.headY + P.headDY;
    const hb = headBitmap(R, C, F, side ? 'side' : '34', exprId, E, blink, P.look);
    g.save(); g.translate(hx, hy); if (P.tilt) g.rotate(P.tilt); blit(g, hb); g.restore();
    if (F.acc && typeof CatWear !== 'undefined' && CatWear.neck[F.acc]) {
      const nb = R.bitmap(`N|${F.acc}|${C.id}|${F.cloak ? 1 : 0}${F.hoodUp ? 1 : 0}|${side ? 's' : yaw}|${dy}|${R.b}`, -30, -72 + dy, 60, 46, 1, b => neckAcc(b, F, C, R.LW, yaw, dy, side));
      g.save(); g.scale(V.bodySX, 1); blit(g, nb); g.restore();
    }
    // rod (own-rod poses), fish prop, near arm
    g.save(); g.scale(V.bodySX, 1);
    if (P.rod) drawRod(g, o, P, LW, t);
    if (P.fish) fishProp(g, P.fish.x, P.fish.y, P.fish.wig, LW, 1.6, o.fish);
    arm(g, P.shN[0], P.shN[1], P.pawN[0], P.pawN[1], C, F, LW, false, P.midN);
    g.restore();
    // expression marks
    if (!o.lite) { g.save(); g.translate(hx, hy); marks(g, E, P.marks, LW, t); g.restore(); }
    g.restore();
    return L;
  }
  function bodyArt(b, P, C, F, LW, yaw, side, sit, dy, lit) {
    const fN = side ? [3 + P.fx[0] * 0.9, -P.lift[0]] : [8 + P.fx[0] * 0.6 + yaw * 4, -P.lift[0]];
    const fF = side ? [-3 + P.fx[1] * 0.9, -P.lift[1]] : [-9 + P.fx[1] * 0.6 + yaw * 3, -P.lift[1]];
    if (F.cloak) {
      if (sit) { foot(b, -8 + yaw * 4, 1, C, LW); foot(b, 9 + yaw * 5, 1.5, C, LW); }
      else { foot(b, fF[0], fF[1], C, LW); foot(b, fN[0], fN[1], C, LW); }
      cloak(b, F.cloak, P.hem, LW, yaw, lit ? { x: -36, y: -24 } : null, { sit });
    } else {
      if (sit) {
        const tp = torsoPts(yaw, dy); fill(b, tp, C.fur); b.save(); trace(b, tp); b.clip(); bodyMarks(b, C, yaw, LW, dy); b.restore(); I(b, tp, LW, { closed: true, seed: 91 });
        garmentOn(b, F, C, LW, yaw, tp, 'sit', dy);
        for (const sd of [-1, 1]) { const th = oval(sd * 12.5 + yaw * 4, -9, 10.5, 9, sd * 0.25, 22); fill(b, th, C.fur); b.save(); trace(b, th); b.clip(); b.fillStyle = rgba(C.deep, 0.35); b.beginPath(); b.ellipse(sd * 12 + 6, -2, 10, 6, 0, 0, TAU); b.fill(); b.restore(); I(b, th, LW * 0.9, { closed: true }); }
        for (const sd of [-1, 1]) foot(b, sd * 7.5 + yaw * 6, 1, C, LW);
      } else {
        leg(b, side ? -3 : -8 + yaw * 2, -16, fF[0], fF[1], C, LW, side);
        if (!side) leg(b, 8 + yaw * 4, -16, fN[0], fN[1], C, LW);
        const tp = torsoPts(yaw); fill(b, tp, C.fur); b.save(); trace(b, tp); b.clip(); bodyMarks(b, C, yaw, LW, 0); b.restore(); I(b, tp, LW, { closed: true, seed: 91 });
        for (const [a, c] of [[-5, -2], [-1, 2], [3, 6]]) B(b, yaw * 8 + a, -56, yaw * 8 + (a + c) / 2, -51.5, yaw * 8 + c, -55, LW * 0.45, rgba(V.ink, 0.6), { taper: 1 });
        garmentOn(b, F, C, LW, yaw, tp, side ? 'side' : 'stand', 0);
        if (side) leg(b, 4, -16, fN[0], fN[1], C, LW);
      }
    }
    // satchel on its strap
    const sx = side ? 9 : 12 + yaw * 4, sy = -27 + (sit ? 8 : 0);
    B(b, -11 + yaw * 4, -58 + dy, 0, -46 + dy, sx - 2, sy - 3, LW * 1.6, (F.cloak || CLOAKS.teal).strap, { taper: 0 });
    satchel(b, sx, sy, LW); charm(b, sx + 8.6, sy - 2.5, LW, 1.35);
    neck(b, F, C, LW, yaw, dy, 1.3);
  }
  function garmentOn(b, F, C, LW, yaw, tp, view, dy) { if (F.garment) garment(b, F, C, LW, yaw, tp, view, dy); }
  function drawRod(g, o, P, LW, t) {
    const gx = P.pawN[0] + 1, gy = P.pawN[1] + 1, rod = rodPts(gx - Math.cos(P.rod.ang) * 9, gy - Math.sin(P.rod.ang) * 9, P.rod.ang, o.rodLen || 76, P.rod.bend);
    line(g, rod.pts, LW * 1.9 + 1.4, V.ink); line(g, rod.pts, 1.6, '#c9a46a'); line(g, rod.pts.slice(0, 5), 2.8, '#6a4a2e');
    const tip = rod.tip; let end = null, ctrl;
    if (P.rod.taut) { end = [tip[0] + 40, tip[1] + 90]; ctrl = [tip[0] + 20, tip[1] + 35]; }
    else if (P.rod.fly !== undefined) {
      const f = P.rod.fly, CX = o.castX ?? 120; end = [lerp(tip[0], CX, f), lerp(tip[1] + 10, 2, f) - Math.sin(f * Math.PI) * 30]; ctrl = [lerp(tip[0], (tip[0] + CX) / 2, f), Math.min(tip[1], end[1]) - 20 * f + 18];
      if (P.rod.u < 0.42) { end = [tip[0] + 2, tip[1] + 14]; ctrl = [tip[0] + 1, tip[1] + 7]; }
    }
    if (end) {
      g.beginPath(); g.moveTo(tip[0], tip[1]); g.quadraticCurveTo(ctrl[0], ctrl[1], end[0], end[1]); g.strokeStyle = 'rgba(255,250,240,0.9)'; g.lineWidth = 0.9; g.stroke();
      if (!P.rod.taut) { const bb = oval(end[0], end[1], 2.7, 3.3, 0, 12); fill(g, bb, '#fff7ea'); g.save(); trace(g, bb); g.clip(); g.fillStyle = '#e0483c'; g.fillRect(end[0] - 4, end[1] - 4, 8, 4); g.restore(); I(g, bb, LW * 0.5, { closed: true }); }
    }
    if (P.rod.crank !== undefined) { const cx = P.pawN[0] - 3, cy = P.pawN[1] + 4; fill(g, oval(cx, cy, 3, 3, 0, 12), '#9aa3ad'); I(g, oval(cx, cy, 3, 3, 0, 12), LW * 0.5, { closed: true }); }
  }
  /** Sleep: a curled loaf with the head on the paws, the cloak as a blanket, the lantern set down beside. */
  function drawSleep(g, o, C, F, R, lit, P) {
    const t = o.t || 0, LW = R.LW, E = EXPR.asleep;
    g.fillStyle = 'rgba(20,16,30,0.22)'; g.beginPath(); g.ellipse(-4, 0, 38, 4.6, 0, 0, TAU); g.fill();
    // the lantern on the floor (live)
    let L = null;
    if (o.noLantern !== true) { const lp = lanternAt(g, -46, -21.5, 0, 1, R); L = devPt(g, lp.x, lp.y); L.groundY = devPt(g, lp.x, 0).py; L.dim = true; }
    g.save(); g.translate(0, P.bob); g.scale(1, P.sy);
    const bm = R.bitmap(`S|${C.id}|${F.bodySig}|${R.b}`, -44, -40, 76, 50, 1, b => {
      const loaf = cr([[-33, -1], [-35, -13], [-25, -26], [-7, -30.5], [9, -28], [20, -20], [24, -8], [23, -1]], true, 7);
      fill(b, loaf, C.fur);
      b.save(); trace(b, loaf); b.clip();
      if (C.tux) fill(b, cr([[-40, -40], [4, -40], [-4, -22], [-22, -14], [-40, -12]], true, 6), C.patch[0]);
      else if (C.patch) { fill(b, cr([[-8, -40], [14, -40], [10, -22], [-4, -20]], true, 6), C.patch[0]); fill(b, cr([[-40, -24], [-24, -24], [-22, -4], [-40, -2]], true, 6), C.patch[1]); }
      if (C.tabby) for (let i = 0; i < 4; i++) B(b, -24 + i * 9, -27 + Math.abs(i - 1.5) * 1.5, -22 + i * 9, -20, -25 + i * 9, -12, 2.8, C.tabby, { taper: 0.8 });
      b.fillStyle = rgba(C.deep, 0.35); b.fillRect(-40, -8, 70, 10);
      b.restore();
      I(b, loaf, LW, { closed: true, seed: 91 });
      const K = F.cloak, Gm = F.garment;
      if (K || Gm) { // blanket over the back
        const col = K ? K.cloak : Gm.main, colD = K ? K.cloakD : (Gm.dark || Gm.main), trim = K ? K.lining : (Gm.trim || '#ffffff');
        const bl = cr([[-36, -1.5], [-37.5, -14], [-27, -29], [-8, -33.5], [6, -31], [12, -24], [7, -15], [-4, -9], [-18, -4.5]], true, 7);
        fill(b, bl, col);
        b.save(); trace(b, bl); b.clip();
        b.fillStyle = rgba(colD, 0.75); b.beginPath(); b.ellipse(-16, -4, 26, 9, -0.1, 0, TAU); b.fill();
        b.globalAlpha = 0.5; B(b, -28, -22, -18, -30, -4, -31, 1.4, '#ffffff', { taper: 1 }); b.globalAlpha = 1;
        for (const fx of [-24, -12]) B(b, fx + 4, -26, fx, -15, fx - 3, -4, LW * 0.5, rgba(V.ink, 0.45), { taper: 1 });
        b.restore();
        line(b, cr([[-36, -3], [-18, -6], [-4, -10.5], [7, -16.5]], false, 6), LW * 1.6, trim);
        I(b, bl, LW, { closed: true, seed: 93 });
      }
      // tail wrapped round the front
      const tl = cr([[-30, -3], [-18, 3], [2, 3], [14, -1]], false, 6);
      I(b, tl, 7.4 + LW * 2, { light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.06 }); ink(b, tl, 7.4, { col: C.tail || C.fur, light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.04 });
      for (const [px, r] of [[13, 5], [21, 4.6]]) { const p = cr([[px - r, -1], [px - r * 0.7, -r * 0.9], [px + r * 0.6, -r], [px + r, -1]], true, 5); fill(b, p, paleOf(C)); I(b, p, LW * 0.8, { closed: true }); }
    });
    blit(g, bm);
    const F2 = Object.assign({}, F, { hoodUp: false, headSig: F.headSig + '/down' });
    if (F.cloak && !F.hat) F2.cloak = F.cloak;
    const hb = headBitmap(R, C, F2, '34', 'asleep', E, false, 0, { key: 'sl' });
    g.save(); g.translate(15, -22); g.rotate(0.2); g.scale(0.82, 0.82); blit(g, hb); g.restore();
    g.restore();
    if (!o.lite) { g.save(); g.translate(14, -30); marks(g, { mark: 'z' }, null, LW, t, 1.1); g.restore(); }
    return L;
  }

  /* ------------------------------------------------------------ swim (dive) — old swim frame, new art */
  const SWIM_LIFT = 40;
  const TANK = { a: '#ffd76a', b: '#f0a43a', c: '#b8741f', strap: '#2f6f86', strapD: '#1f4f63', rim: '#2b4256', glass: 'rgba(190,236,255,0.32)', hose: '#3b5568' };
  const SWIM_GEAR_DEFAULT = { eyes: 'goggles', rim: '#ff8fae', rimD: '#b9557a', lens: 'rgba(205,242,255,0.26)', strap: '#3d86a8', snorkel: { tube: '#ffb44d', tubeD: '#b8701c', tip: '#ff6f6f' } };
  const mix2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  const ACT_ROT = { pose: -0.24, hug: -0.26, startle: -0.4, feed: -0.06, reach: 0, grab: 0.1, ride: 0, hide: 0.08 };
  const HS = 0.8; // swim head scale (head radius 22 → ~18 swim units)
  function swimLimb(g, pts, w, col, LW) { const p = pts.length === 3 ? cr(pts, false, 6) : pts; line(g, p, w + LW * 1.6, V.ink); line(g, p, w, col); }
  function swimPaw(g, x, y, r, col, LW, rot = 0) { const p = oval(x, y, r * 1.2, r, rot, 16); fill(g, p, col); I(g, p, LW * 0.6, { closed: true, jit: 0.08 }); }
  function beansAt(g, x, y, r, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0); g.fillStyle = BEAN;
    g.beginPath(); g.ellipse(0, r * 0.28, r * 0.5, r * 0.38, 0, 0, TAU); g.fill();
    for (const [bx, by] of [[-r * 0.58, -r * 0.3], [0, -r * 0.55], [r * 0.58, -r * 0.3]]) { g.beginPath(); g.arc(bx, by, r * 0.21, 0, TAU); g.fill(); }
    g.restore();
  }
  function bodyBean() { return cr([[-24, 0], [-16, -11.5], [2, -13.5], [16, -9], [21, 0], [14, 10], [0, 12.5], [-16, 11], [-23, 7]], true, 6); }
  function swimExpr(o) {
    const e = (o.hurt || 0) > 0.2 ? 'hurt' : o.expr;
    if (e) { const m = { pet: 'happy', proud: 'smug', startled: 'surprise' }[e] || e; if (EXPR[m]) return m; }
    return MOOD_EXPR[o.mood] || 'drowsy';
  }
  function drawSwim(g, o, C, F, R, exprId0, lit) {
    const t = o.t || 0, LW = R.LW * 0.62, sp = clamp(o.paddle ?? 0.5, 0, 1), dash = clamp(o.dash || 0, 0, 1), lite = !!o.lite;
    const G = o.gear || SWIM_GEAR_DEFAULT, act = o.act || null, ak = clamp(o.actK ?? 0.5, 0, 1);
    const w = act ? ease(clamp(Math.min(ak / 0.16, (1 - ak) / 0.16), 0, 1)) : 0;
    const ph = o.phase ?? t * (2.2 + sp * 9);
    const still = act === 'ride' || act === 'hug' || act === 'hide' ? w : act === 'pose' ? w * 0.8 : 0;
    const amp = (0.26 + sp * 0.74) * (1 - dash * 0.88) * (1 - still * 0.85);
    const flow = clamp(o.flow ?? sp, 0, 1.4), bank = clamp(o.bank || 0, -1, 1);
    let exprId = swimExpr(o);
    const fluff = clamp(o.fluff ?? (exprId === 'surprise' || act === 'startle' ? 1 : 0), 0, 1);
    const suit = G.suit || null, K = suit ? null : (F.cloak || CLOAKS.teal);
    const limbN = suit ? suit.main : K.cloak, limbF = suit ? (suit.dark || suit.main) : K.cloakD;
    const legN = suit ? suit.main : C.fur, legF = suit ? (suit.dark || suit.main) : mix(C.fur, C.deep, 0.35);
    const helmet = G.eyes === 'helmet';
    g.save(); g.translate(0, -SWIM_LIFT);
    if (dash > 0.05 && !lite) {
      g.strokeStyle = `rgba(235,250,255,${(0.45 * dash).toFixed(3)})`; g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath();
      for (let i = 0; i < 4; i++) { const y = -12 + i * 7.5, x = -40 - ((t * 120 + i * 17) % 34); g.moveTo(x, y); g.lineTo(x - 14 - i * 2, y); }
      g.stroke();
    }
    const bob = Math.sin(ph * 2) * 1.1 * sp * (1 - dash) + Math.sin(t * 1.3) * 1.8 * (1 - sp);
    const rot = clamp(o.pitch || 0, -0.9, 0.9) * (1 - (act === 'pose' || act === 'hug' || act === 'startle' ? w * 0.7 : 0)) + (ACT_ROT[act] || 0) * w + Math.sin(ph) * 0.035 * sp * (1 - dash) + Math.sin(t * 1.1) * 0.04 * (1 - sp) + bank * 0.1;
    g.translate(0, bob); g.rotate(rot);
    g.scale(1 + dash * 0.1 - Math.abs(bank) * 0.07, 1 - dash * 0.09 + Math.abs(bank) * 0.06 + Math.sin(ph * 2) * 0.025 * sp);
    // limb targets (unchanged from the old swim so the dive interactions line up)
    const shN = [15, 6], shF = [12, 4];
    const pad = (sh, p) => [sh[0] + 9 + Math.cos(p) * 7 * amp, sh[1] + 6 + Math.sin(p) * 5.5 * amp];
    let nf = pad(shN, ph), ff = pad(shF, ph + Math.PI);
    nf = mix2(nf, [shN[0] + 1, shN[1] + 8.5], dash); ff = mix2(ff, [shF[0] - 1, shF[1] + 8.5], dash);
    let nfS = 1 + 0.1 * Math.sin(ph) * amp, nfBeans = false, sign = null;
    const ffS = 1 - 0.1 * Math.sin(ph) * amp;
    const strokeLift = p => (Math.sin(p) < 0 ? -2.4 * amp : 0.6);
    if (act && w > 0) {
      const wob = Math.sin(t * 15); let NT = null, FT = null;
      if (act === 'reach') { NT = [51 + wob * 1.4, 1 + (o.reachY || 0) + Math.cos(t * 15) * 1.2]; nfBeans = w > 0.5; nfS = 1.12; }
      else if (act === 'grab') { NT = [30, 15 + (o.reachY || 0) + wob]; FT = [24, 15 + (o.reachY || 0) - wob]; nfBeans = w > 0.5; }
      else if (act === 'feed') { NT = ak < 0.4 ? mix2([24, 12], [20, 17], ease(ak / 0.4)) : mix2([20, 17], [53, -1], ease(Math.min(1, (ak - 0.4) / 0.18))); nfBeans = ak > 0.5; }
      else if (act === 'hug') { NT = [41, 10 + wob * 0.4]; FT = [28, 9]; }
      else if (act === 'pose') { NT = [55, -5]; FT = [20, 11]; sign = o.poseKind || 'peace'; }
      else if (act === 'startle') { NT = [46 + Math.sin(t * 30) * 2.6, 9 + Math.cos(t * 30) * 2.4]; FT = [40 + Math.sin(t * 30 + 2) * 2.6, 11 + Math.cos(t * 30 + 2) * 2]; nfBeans = true; }
      else if (act === 'ride') { NT = [26, 13.5]; FT = [20, 13.5]; }
      else if (act === 'hide') { NT = [23, 10]; FT = [18, 9]; }
      if (NT) nf = mix2(nf, NT, w);
      if (FT) ff = mix2(ff, FT, w);
    }
    const elbow = (sh, p, lift) => [(sh[0] + p[0]) / 2 - 1, (sh[1] + p[1]) / 2 + 2.6 + lift];
    const hipN = [-14, 7], hipF = [-17, 5], amp2 = (0.3 + sp * 0.7) * (1 - still * 0.6);
    const kph = act === 'startle' && w > 0.3 ? t * 21 : ph + 1.2;
    const kick = (hip, p, a, far) => {
      const e = 0.5 + 0.5 * Math.sin(p);
      let ft = [hip[0] - 8 - 10 * e * a, hip[1] + 3 + 5.5 * Math.cos(p) * a], knee = [hip[0] - 4 - 3 * e * a, hip[1] + 7 - 2 * e];
      if (dash > 0) { const s = Math.sin(t * 17 + (far ? 0.7 : 0)); ft = mix2(ft, [hip[0] - 20, hip[1] + 1 + s * 3.2], dash); knee = mix2(knee, [hip[0] - 10, hip[1] + 2.5], dash); }
      if (act === 'ride' && w > 0) { ft = mix2(ft, [hip[0] - 21, hip[1] - 1 + Math.sin(t * 16 + (far ? 1 : 0)) * 2.2], w); knee = mix2(knee, [hip[0] - 10, hip[1] + 1], w); }
      if ((act === 'hug' || act === 'pose') && w > 0) { const s = Math.sin(t * 9 + (far ? 1.4 : 0)) * 1.6; ft = mix2(ft, [hip[0] - 5 + s, hip[1] + 9], w); knee = mix2(knee, [hip[0] - 2, hip[1] + 6], w); }
      return { foot: ft, knee, e: dash > 0.5 || (act === 'ride' && w > 0.5) ? 1 : e };
    };
    const nh = kick(hipN, kph, amp2, false), fh = kick(hipF, kph + Math.PI, amp2, true);
    const pale = paleOf(C);
    /* ---- tail (rudder) + its lantern (no helmet) ---- */
    const lag = clamp(o.tailLag || 0, -1.2, 1.2);
    let ta = Math.PI + 0.18, amp3, tph, curl;
    if (act === 'startle' && w > 0.3) { ta = Math.PI + 1.05; amp3 = 0.12; tph = t * 26; curl = 0.1; }
    else if (act === 'hide' && w > 0.3) { ta = Math.PI - 0.15; amp3 = 0.08; tph = t * 1.4; curl = -0.4; }
    else if (act === 'ride' && w > 0.3) { ta = Math.PI + 0.05; amp3 = 0.2; tph = t * 13; curl = 0.05; }
    else { amp3 = lerp(lerp(0.22, 0.2 + 0.12 * sp, sp), 0.42, dash); tph = lerp(lerp(t * 1.6, ph * 0.5, sp), t * 13, dash); curl = lerp(lerp(0.55, 0.32, sp), 0.02, dash); }
    const TP = [[-19, -2]], TL = [11, 10.5, 9.5];
    for (let i = 0; i < 3; i++) { ta += amp3 * Math.sin(tph - i * 1.05) * (0.6 + i * 0.35) + lag * (0.22 + i * 0.14) + (i === 2 ? curl : curl * 0.35); TP.push([TP[i][0] + Math.cos(ta) * TL[i], TP[i][1] + Math.sin(ta) * TL[i]]); }
    const last3 = TP[3], dir = [last3[0] - TP[2][0], last3[1] - TP[2][1]], dl = Math.hypot(dir[0], dir[1]) || 1;
    const hook = [last3[0] + (-dir[1] / dl) * 4 * (curl >= 0 ? 1 : -1), last3[1] + (dir[0] / dl) * 4 * (curl >= 0 ? 1 : -1)];
    const tailP = cr([TP[0], TP[1], TP[2], TP[3], hook], false, 6);
    const tw = 6.4 + fluff * 3.6;
    I(g, tailP, tw + LW * 2, { light: false, taper: 0, wfn: u => 1 - 0.4 * u, jit: 0.05 });
    ink(g, tailP, tw, { col: C.fur, light: false, taper: 0, wfn: u => 1 - 0.45 * u, jit: 0.05 });
    if (C.tail) ink(g, tailP.slice(-12), tw, { col: C.tail, light: false, taper: 0, wfn: u => 0.6 - 0.25 * u, jit: 0.04 });
    let L = null;
    if (!helmet && o.noLantern !== true) { const lp = lanternAt(g, hook[0], hook[1] + 0.5, Math.sin(t * 1.7) * 0.25 + rot * -0.5, 0.62, R); L = devPt(g, lp.x, lp.y); L.k = 0.8; }
    /* ---- cape streaming behind (cloak, no suit) ---- */
    if (K && !lite) {
      const k = t * 5.2, wv = i => Math.sin(k * 0.6 - i * 0.9) * (1.6 + i * 1.2) * (0.5 + sp * 0.5) + flow * i * 0.6;
      const capeTop = [[8, -11], [-8, -12 + wv(0) * 0.3], [-22, -11 + wv(1)], [-36, -9 + wv(2)], [-46, -8 + wv(3)]];
      const capeBot = [[-44, 0 + wv(3) * 1.1], [-34, 3 + wv(2)], [-22, 6 + wv(1)], [-8, 8], [8, 6]];
      const cape = cr(capeTop.concat(capeBot), true, 6);
      fill(g, cape, K.cloak);
      g.save(); trace(g, cape); g.clip();
      fill(g, cr(capeBot.map(([x, y]) => [x, y - 2.6]), false, 6).concat([[8, 14], [-50, 14]]), K.lining);
      for (let i = 1; i < 4; i++) B(g, -11 * i + 4, -9 + wv(i - 1) * 0.6, -11 * i - 2, -3 + wv(i), -11 * i - 4, 3 + wv(i), LW * 0.6, rgba(V.ink, 0.45), { taper: 1 });
      g.globalAlpha = 0.5; B(g, -6, -9, -20, -10 + wv(1), -34, -7 + wv(2), 1.2, '#ffffff', { taper: 1 }); g.globalAlpha = 1;
      g.restore(); I(g, cape, LW, { closed: true, seed: 7 });
    }
    /* ---- far limbs ---- */
    if (fluff > 0.02) {
      g.beginPath(); const n = 26, kk = 1 + 0.16 * fluff;
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, r = i % 2 ? 1 : kk + 0.08 * Math.sin(i * 1.7 + t * 20) * fluff; const x = -1 + Math.cos(a) * 24 * r, y = -1 + Math.sin(a) * 15 * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath(); g.fillStyle = C.shade; g.fill(); g.strokeStyle = V.ink; g.lineWidth = LW * 0.6; g.stroke();
    }
    swimLimb(g, [hipF, fh.knee, fh.foot], 6.2, legF, LW); swimPaw(g, fh.foot[0] - 1.5, fh.foot[1], 3.4, mix(pale, C.deep, 0.25), LW);
    swimLimb(g, [shF, elbow(shF, ff, act ? 0 : strokeLift(ph + Math.PI)), ff], 6.2, limbF, LW); swimPaw(g, ff[0] + 1, ff[1] + 0.5, 3.3 * ffS, mix(pale, C.deep, 0.25), LW);
    /* ---- body (cached bean) ---- */
    const bb = R.bitmap(`W|${C.id}|${suit ? JSON.stringify(suit) : K.id}|${G.tank ? 1 : 0}|${R.b}`, -30, -32, 60, 50, 1, b => {
      const bp = bodyBean(); const LWb = LW;
      fill(b, bp, suit ? suit.main : C.fur);
      b.save(); trace(b, bp); b.clip();
      if (suit) {
        b.fillStyle = suit.belly || 'rgba(255,255,255,0.16)'; b.beginPath(); b.ellipse(-1, 11, 19, 5, 0, 0, TAU); b.fill();
        b.fillStyle = suit.trim; b.beginPath(); b.moveTo(-25, 2); b.bezierCurveTo(-10, -1, 8, -1, 23, 3); b.lineTo(23, 6.2); b.bezierCurveTo(8, 2.4, -10, 2.4, -25, 5.4); b.closePath(); b.fill();
        b.fillStyle = 'rgba(255,255,255,0.22)'; b.beginPath(); b.ellipse(-5, -9.5, 14, 2.4, -0.05, 0, TAU); b.fill();
        if (suit.spot) { b.fillStyle = suit.spot; b.beginPath(); b.ellipse(6, -5, 7, 4, -0.2, 0, TAU); b.fill(); }
        b.fillStyle = 'rgba(0,0,0,0.16)'; b.fillRect(-30, 6, 60, 10);
      } else {
        if (C.tux) fill(b, cr([[-30, -14], [16, -14], [10, -4], [-8, -2], [-30, 0]], true, 5), C.patch[0]);
        else if (C.patch) { fill(b, cr([[2, -14], [20, -14], [18, -2], [6, -4]], true, 5), C.patch[0]); fill(b, cr([[-30, -14], [-14, -14], [-12, 2], [-30, 4]], true, 5), C.patch[1]); }
        if (C.tabby) for (let i = 0; i < 4; i++) B(b, -18 + i * 9, -13, -17 + i * 9, -6, -19 + i * 9, -1, 2.6, C.tabby, { taper: 0.8 });
        fill(b, cr([[-18, 6], [-4, 4.5], [12, 4], [14, 14], [-18, 14]], true, 5), pale);
        // the cloak's smock over the back (the cape streams from it)
        fill(b, cr([[-26, -2], [-18, -15], [2, -16], [14, -10], [12, -3], [-4, -1], [-20, 2]], true, 6), K.cloak);
        b.fillStyle = rgba(K.cloakD, 0.6); b.beginPath(); b.ellipse(-6, -2, 20, 4, 0, 0, TAU); b.fill();
        line(b, cr([[-24, 0], [-6, -1.5], [12, -3]], false, 6), LWb * 1.6, K.lining);
        b.fillStyle = rgba(C.deep, 0.3); b.fillRect(-30, 8, 60, 8);
      }
      b.restore();
      I(b, bp, LWb, { closed: true, seed: 3 });
      if (G.tank) swimTank(b, LWb);
      else if (!suit) { satchel(b, -8, 8, LWb * 0.9); }
      if (suit) { b.strokeStyle = suit.trim; b.lineWidth = 2.4; b.beginPath(); b.ellipse(17.5, -1, 3, 10, 0.1, -1.4, 1.4); b.stroke(); }
    });
    blit(g, bb);
    swimLimb(g, [hipN, nh.knee, nh.foot], 6.8, legN, LW);
    if (!lite && nh.e > 0.62) { pawBeans(g, nh.foot[0] - 2, nh.foot[1] + 0.6, C, LW, 4.2, -Math.PI / 2); } else swimPaw(g, nh.foot[0] - 1.5, nh.foot[1], 3.6, pale, LW);
    /* ---- head ---- */
    const hx = 27, hy = -7, lx = clamp(o.look ?? 3, -2, 6), ly = clamp(o.lookY || 0, -1, 1);
    if (act === 'pose' && w > 0.4) exprId = 'happy';
    if (act === 'hide' && w > 0.3) exprId = 'drowsy';
    if (!o.surface && exprId === 'happy' && !helmet) exprId = 'happy';
    const E = EXPR[exprId] || EXPR.drowsy;
    const tilt = 0.04 + Math.sin(ph * 0.5) * 0.03 * sp + ly * 0.14 + (exprId === 'curious' ? -0.17 : 0) + (exprId === 'smug' ? -0.12 : 0) + (act === 'pose' ? 0.12 * w : 0) + (act === 'hug' ? 0.1 * w : 0);
    const sq = clamp(o._sq ?? 1, 0.3, 1), hk = 1 / sq;
    const blink = cyc(t, 3.9, 0.7) < 0.035;
    const look = Math.round(clamp((lx - 3) * 0.3, -0.6, 0.9) * 4) / 4;
    g.save(); g.translate(hx, hy); if (sq < 0.999) g.scale(hk, 1); g.rotate(tilt);
    if (helmet) {
      const hbm = R.bitmap(`HM|${C.id}|${exprId}|${blink ? 1 : 0}|${JSON.stringify(G.brass || 0)}|${JSON.stringify(suit || 0)}|${R.b}`, -30, -34, 60, 62, 1, b => helmetArt(b, C, F, R.LW, exprId, blink, G));
      blit(g, hbm);
      if (o.noLantern !== true) { // the lantern on a bracket on top of the helmet
        line(g, [[-5, -19], [-5, -25], [1, -25]], LW * 1.2, V.ink);
        const lp = lanternAt(g, 1, -26.5, 0.05 + Math.sin(t * 1.7) * 0.08, 0.7, R); L = devPt(g, lp.x, lp.y); L.k = 1;
      }
    } else {
      const F2 = Object.assign({}, F, { cloak: null, hoodUp: false, acc: null });
      F2.headSig = `${F.hat || '-'}/x/d/-`;
      const gear = { eyes: G.eyes, snorkel: G.snorkel ? JSON.stringify(G.snorkel) : '', tank: !!G.tank && !o.surface, rim: G.rim, rimD: G.rimD, strap: G.strap, lens: G.lens };
      const hbm = headBitmap(R, C, F2, '34', exprId, E, blink, look, { yaw: 0.28, goggles: Object.assign({}, G, { surface: !!o.surface }), key: `g:${G.eyes}:${G.rim || ''}:${G.strap || ''}:${gear.snorkel}:${gear.tank ? 1 : 0}`, noWhisk: false });
      g.save(); g.scale(HS, HS); blit(g, hbm); g.restore();
    }
    if (!lite) marks(g, E, exprId === 'happy' ? ['heart'] : null, R.LW * 0.8, t, 0.8);
    g.restore();
    /* ---- near front paw ---- */
    swimLimb(g, [shN, elbow(shN, nf, act ? 0 : strokeLift(ph)), nf], 6.6, limbN, LW);
    if (act === 'hug' && w > 0) { g.save(); g.translate(34.5, 14); const hs = 1.45 * (0.6 + 0.4 * w); g.scale(hs, hs); hugItem(g, o.item || 'chest', 0, 0, t); g.restore(); if (w > 0.3) swimPaw(g, ff[0] + 1, ff[1] + 0.5, 3.3, pale, LW); }
    if (sign && w > 0.45) { g.save(); g.translate(nf[0] + 0.5, nf[1]); g.scale(1.35, 1.35); signPaw(g, 0, 0, sign, t, C, LW); g.restore(); }
    else { swimPaw(g, nf[0] + 1, nf[1] + 0.5, 3.6 * nfS, pale, LW); if (nfBeans && !lite) beansAt(g, nf[0] + 1.6, nf[1] + 0.3, 3.2, Math.PI / 2); }
    /* ---- thought bubble, sparkles ---- */
    const bub = o.bubble !== undefined ? o.bubble : o.expr === 'curious' ? '?' : o.expr === 'startled' || act === 'startle' ? '!' : o.expr === 'pet' ? 'heart' : o.expr === 'proud' ? '★' : null;
    if (bub) swimBubble(g, hx + 15, hy - 36, bub, o, t, LW);
    if ((o.expr === 'proud' || (act === 'pose' && w > 0.3)) && !lite) {
      g.fillStyle = '#ffe9a0';
      for (let i = 0; i < 4; i++) { const a = t * 1.6 + i * TAU / 4, r = 30 + Math.sin(t * 3 + i) * 3, s = 1.6 + Math.max(0, Math.sin(t * 6 + i * 2)) * 1.8, px = hx + Math.cos(a) * r, py = hy - 4 + Math.sin(a) * r * 0.75; g.beginPath(); g.moveTo(px, py - s * 2); g.lineTo(px + s * 0.5, py); g.lineTo(px, py + s * 2); g.lineTo(px - s * 0.5, py); g.closePath(); g.fill(); }
    }
    g.restore();
    return L;
  }
  /** Goggles / mask / snorkel / regulator, in head-local space (proto units, R = 22). */
  function gearArt(ctx, A, G) {
    const eyes = A.eyes || [], LW = A.LW, ey = V.eyeY;
    const ex0 = eyes[0] ? eyes[0].x : -9, ex1 = eyes[1] ? eyes[1].x : 9, cx = (ex0 + ex1) / 2;
    if (G.eyes === 'mask') {
      I(ctx, cr([[-27, ey - 3], [cx, ey - 5], [27, ey - 3]], false, 6), 3.6, { col: G.strap || TANK.strapD, light: false, taper: 0, jit: 0 });
      const L = ex0 - 8.8, Rr = ex1 + 8.8;
      const m = cr([[L, ey - 7.5], [cx, ey - 8.5], [Rr, ey - 7.5], [Rr + 1, ey + 4], [cx + 3, ey + 6.5], [cx, ey + 4.6], [cx - 3, ey + 6.5], [L - 1, ey + 4]], true, 6);
      fill(ctx, m, G.lens || TANK.glass);
      ctx.save(); trace(ctx, m); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.moveTo(L + 3, ey - 7); ctx.lineTo(L + 8, ey - 7); ctx.lineTo(L + 1, ey + 4); ctx.lineTo(L - 1, ey + 2); ctx.fill(); ctx.restore();
      I(ctx, m, 3.4, { closed: true, col: G.rimD || TANK.rim, light: false, jit: 0 });
      I(ctx, m.map(([x, y]) => [cx + (x - cx) * 1.1, ey + (y - ey) * 1.14]), LW * 0.6, { closed: true, jit: 0.05 });
    } else if (G.eyes !== 'none') {
      I(ctx, cr([[-27, ey - 2], [cx, ey - 4.5], [27, ey - 2]], false, 6), 3.4, { col: G.strap || '#2a6276', light: false, taper: 0, jit: 0 });
      for (const ex of [ex0, ex1]) {
        const r = 7.4, lens = oval(ex, ey + 0.5, r, r * 0.92, 0, 24);
        fill(ctx, lens, G.lens || 'rgba(205,242,255,0.3)');
        ctx.save(); trace(ctx, lens); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(ex - 2.6, ey - 2.6, 3.4, 1.3, -0.6, 0, TAU); ctx.fill(); ctx.restore();
        I(ctx, lens, 2.8, { closed: true, col: G.rim || '#e7b84a', light: false, jit: 0 });
        I(ctx, oval(ex, ey + 0.5, r + 1.6, r * 0.92 + 1.6, 0, 24), LW * 0.55, { closed: true, jit: 0.05 });
      }
      line(ctx, [[ex0 + 7.4, ey], [ex1 - 7.4, ey]], 2.2, G.rimD || '#b9557a');
    }
    if (G.snorkel) { // tube from the mouth, back past the cheek and up behind the far ear
      const S = G.snorkel, nx = Math.sin(0.28) * 22 + 0.6, my = V.eyeY + 9.5;
      const sn = cr([[nx + 1, my], [-6, my + 6], [-20, my + 1], [-24, -6], [-25, -24], [-22, -33]], false, 6);
      I(ctx, sn, 4.4 + LW * 1.4, { light: false, taper: 0, jit: 0, col: S.tubeD }); ink(ctx, sn, 3.2, { col: S.tube, light: false, taper: 0, jit: 0 });
      const tip = oval(-22, -34, 3.2, 2.3, -0.6, 14); fill(ctx, tip, S.tip); I(ctx, tip, LW * 0.5, { closed: true, jit: 0 });
      fill(ctx, oval(nx + 1, my, 3.2, 2.2, 0.1, 12), S.tubeD);
    }
    if (G.tank && !G.surface) {
      const nx = Math.sin(0.28) * 22 + 1, my = V.eyeY + 10;
      line(ctx, cr([[nx, my + 1], [-6, my + 10], [-22, my + 6], [-26, my - 4]], false, 6), 2.8, TANK.hose);
      const rg = oval(nx + 1.5, my, 3.6, 2.6, 0.2, 14); fill(ctx, rg, '#3f4f5e'); I(ctx, rg, LW * 0.5, { closed: true, jit: 0 });
      fill(ctx, oval(nx + 2.4, my - 0.3, 1, 1, 0, 8), '#ffd76a');
    }
  }
  /** The brass diving helmet with the cat's face in the porthole (4B 「潜水 · 提灯装在头盔上」). */
  function helmetArt(ctx, C, F, LW0, exprId, blink, G) {
    const LW = LW0 * 0.62, BR = G.brass || { a: '#ffe08a', b: '#d99a3a', c: '#7a4d18' };
    const R = 18.5;
    for (const sd of [-1, 1]) { // cat-ear domes
      const ex = sd * 9 - 1, ey = -R * 0.74;
      const e = cr([[ex - 6, ey + 4], [ex - 2.8, ey - 5.5], [ex + sd * 1.1, ey - 10], [ex + 3, ey - 5.5], [ex + 6, ey + 4]], false, 6);
      fill(ctx, e, sd < 0 ? BR.b : mix(BR.a, BR.b, 0.5)); ctx.save(); trace(ctx, e); ctx.clip(); fill(ctx, cr([[ex - 2.4, ey + 2], [ex + sd * 0.6, ey - 6], [ex + 2.4, ey + 2]], false, 4), 'rgba(246,170,162,0.55)'); ctx.restore(); I(ctx, e, LW * 0.85, { closed: true });
    }
    const hel = oval(0, 0, R, R * 0.97, 0, 44);
    fill(ctx, hel, mix(BR.a, BR.b, 0.55));
    ctx.save(); trace(ctx, hel); ctx.clip();
    ctx.fillStyle = rgba(BR.c, 0.38); ctx.beginPath(); ctx.ellipse(8, 8, 17, 13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,210,0.6)'; ctx.beginPath(); ctx.ellipse(-8, -9, 5.4, 2.5, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
    I(ctx, hel, LW, { closed: true, seed: 5 });
    const col = cr([[-15, 10], [-3, 17.5], [10, 16.5], [8, 21.5], [-6, 22.5], [-17, 14.5]], true, 4);
    fill(ctx, col, mix(BR.b, BR.c, 0.4)); I(ctx, col, LW * 0.8, { closed: true });
    for (let i = 0; i < 4; i++) fill(ctx, oval(-11.5 + i * 5.6, 18 + Math.sin(i) * 0.5, 1, 1, 0, 8), BR.a);
    const px = 3.5, py = 1.4, pr = 12;
    const ring = oval(px, py, pr + 2.4, pr + 2.4, 0, 30); fill(ctx, ring, mix(BR.b, BR.c, 0.55)); I(ctx, ring, LW * 0.8, { closed: true });
    const glass = oval(px, py, pr, pr, 0, 30);
    fill(ctx, glass, '#c8e8e4');
    ctx.save(); trace(ctx, glass); ctx.clip();
    const fk = 0.56; ctx.translate(px - 0.5, py - V.eyeY * fk * 0.6 + 0.5); ctx.scale(fk, fk);
    fill(ctx, oval(0, 4, 30, 26, 0, 30), C.fur);
    if (C.tux) fill(ctx, [[-30, -30], [30, -30], [30, 0], [4, 2], [0, -8], [-4, 2], [-30, 0]], C.patch[0]);
    else if (C.tabby) tabbyHead(ctx, C, 1.5);
    face(ctx, EXPR[exprId] || EXPR.drowsy, C, LW0 / fk * 0.62, 0.2, 0.4, blink, 22, { noWhisk: true });
    ctx.restore();
    ctx.save(); trace(ctx, glass); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(px - 4, py - 5.4, 4.5, 1.8, -0.6, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(120,200,210,0.15)'; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2); ctx.restore();
    I(ctx, glass, LW * 0.6, { closed: true });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; fill(ctx, oval(px + Math.cos(a) * (pr + 1.2), py + Math.sin(a) * (pr + 1.2), 0.9, 0.9, 0, 8), BR.a); }
    charm(ctx, -13.5, 11, LW0 * 0.62, 0.9);
  }
  function swimTank(ctx, LW) {
    const bp = bodyBean();
    ctx.save(); trace(ctx, bp); ctx.clip();
    ctx.fillStyle = TANK.strap; ctx.beginPath(); ctx.moveTo(2, -16); ctx.lineTo(7, -16); ctx.lineTo(4, 14); ctx.lineTo(-1, 14); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(-5, -17.5); ctx.rotate(-0.06);
    const tk = cr([[-15, -5.6], [10, -5.6], [15, 0], [10, 5.6], [-15, 5.6], [-19, 0]], true, 4);
    const tg = ctx.createLinearGradient(0, -6, 0, 6); tg.addColorStop(0, TANK.a); tg.addColorStop(0.55, TANK.b); tg.addColorStop(1, TANK.c);
    fill(ctx, tk, tg); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-3, -3, 10, 1.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TANK.strapD; ctx.fillRect(-9, -6.4, 3, 12.8); ctx.fillRect(4, -6.4, 3, 12.8);
    I(ctx, tk, LW, { closed: true, jit: 0.08 });
    const v = [[14.5, -2.6], [18.5, -2.6], [18.5, 2.6], [14.5, 2.6]]; fill(ctx, v, '#7f8d99'); I(ctx, v, LW * 0.6, { closed: true, jit: 0 });
    ctx.restore();
  }
  function signPaw(ctx, x, y, kind, t, C, LW) {
    const toes = kind === 'thumb' ? [[-0.1, 9]] : [[-0.42, 10], [0.3, 10.4]], wig = Math.sin(t * 9) * 0.06, pale = paleOf(C);
    for (const [a, L] of toes) { ctx.save(); ctx.translate(x, y - 1.5); ctx.rotate(a + wig); const p = oval(0, -L * 0.55, 2.3, L * 0.55, 0, 16); fill(ctx, p, pale); I(ctx, p, LW * 0.5, { closed: true, jit: 0 }); ctx.fillStyle = BEAN; ctx.beginPath(); ctx.arc(0, -L + 2, 1.2, 0, TAU); ctx.fill(); ctx.restore(); }
    const p = oval(x, y, 4.2, 3.6, 0, 16); fill(ctx, p, pale); I(ctx, p, LW * 0.6, { closed: true, jit: 0 });
  }
  function hugItem(ctx, kind, x, y, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.15 + Math.sin(t * 5) * 0.05);
    const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 13); gl.addColorStop(0, 'rgba(255,236,170,0.7)'); gl.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
    ctx.lineWidth = 1.1;
    if (kind === 'clam') {
      ctx.fillStyle = '#e6c4d4'; ctx.strokeStyle = V.ink;
      ctx.beginPath(); ctx.moveTo(-7, 2); ctx.quadraticCurveTo(-7, -7, 0, -7.5); ctx.quadraticCurveTo(7, -7, 7, 2); ctx.quadraticCurveTo(0, 4.5, -7, 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(122,84,104,0.5)'; ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(0, 2.5); ctx.lineTo(i * 2.8, -6 + Math.abs(i)); } ctx.stroke();
      ctx.fillStyle = '#fbf4ff'; ctx.beginPath(); ctx.arc(0, 3.2, 2.2, 0, TAU); ctx.fill();
    } else {
      const tin = kind === 'tin';
      ctx.fillStyle = tin ? '#8fa8b6' : '#9a6a3c'; ctx.strokeStyle = V.ink;
      ctx.beginPath(); ctx.rect(-7, -3, 14, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -3); ctx.quadraticCurveTo(0, -9, 7, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = tin ? '#d8c89a' : '#e8b850'; ctx.fillRect(-4.5, -5.5, 2, 10.5); ctx.fillRect(2.5, -5.5, 2, 10.5);
      if (tin) { ctx.fillStyle = '#f7ecd2'; ctx.beginPath(); ctx.moveTo(4, -4); ctx.quadraticCurveTo(9, -9, 10, -3); ctx.lineTo(6, -2); ctx.closePath(); ctx.fill(); }
      else { ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(0, -6.5, 1.4, 0, TAU); ctx.arc(-2.5, -6, 1.1, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }
  function swimBubble(ctx, x, y, kind, o, t, LW) {
    const pop = 1 + Math.max(0, Math.sin(t * 5)) * 0.06;
    ctx.save(); ctx.translate(x, y + Math.sin(t * 2.4) * 1.2); ctx.scale(pop, pop);
    if (o.facing < 0) ctx.scale(-1, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.strokeStyle = V.ink; ctx.lineWidth = Math.max(0.9, LW * 0.6);
    ctx.beginPath(); ctx.arc(0, 0, 8.6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-6.5, 10, 2.1, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-9.5, 13.6, 1.2, 0, TAU); ctx.fill(); ctx.stroke();
    if (kind === 'heart') heart(ctx, 0, 0.6, 4.2);
    else { ctx.fillStyle = kind === '!' ? '#e0584f' : kind === '★' ? '#e8a630' : '#3f6fb0'; ctx.font = `900 ${kind === '★' ? 12 : 13}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(kind, 0, 0.8); }
    ctx.restore();
  }
  /** Where exhaled bubbles leave (swim units, facing right, before pitch). */
  function swimBreath(gear) {
    const G = gear || SWIM_GEAR_DEFAULT;
    if (G.eyes === 'helmet') return { x: 28, y: -40 };
    if (G.tank) return { x: 33, y: 2 };
    if (G.snorkel) return { x: 9.5, y: -34 };
    return { x: 33, y: -1.5 };
  }

  /* ------------------------------------------------------------ public helpers */
  /** Head-and-shoulders portrait centred at (cx,cy); `size` ≈ the head's width. */
  function portrait(ctx, cx, cy, size, opts = {}) {
    const sc = size / 40 * 1.05;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, size * 0.62, 0, TAU); ctx.clip();
    draw(ctx, cx - 1 * sc * U, cy + 100 * sc * U, Object.assign({ pose: 'idle', scale: sc, noLantern: true, lantern: false }, opts, { noBlink: false }));
    ctx.restore();
  }
  /** Paw position (canvas coords) of the 'fish' pose by default — for callers placing a rod. */
  function defaultGrip(x, y, scale = 1, facing = 1) { return { x: x + 18 * U * scale * facing, y: y - 38 * U * scale }; }
  function prewarm() { /* bitmaps build lazily; kept for API symmetry */ }
  const api = {
    draw, portrait, defaultGrip, swimBreath, glow: (ctx, L, t, a = 1) => { if (L) glowAt(ctx, L, t || 0, a, null, L.r / 44); }, SWIM_GEAR_DEFAULT, prewarm,
    POSES: ['idle', 'stand', 'sit', 'walk', 'run', 'sleep', 'yawn', 'hop', 'celebrate', 'fish', 'cast', 'reel', 'swim'],
    EXPRS: ['happy', 'surprise', 'serious', 'sleepy', 'sad', 'smug', 'drowsy'],
    COATS, COAT_IDS, CLOAKS, GAME_K, U, COLORS: { ink: V.ink, fur: COATS.white.fur }, HOOKS: {}, // HOOKS: kept for old callers (outfits are drawn by js/render/cat_wear.js now)
    _ear: earShape, kit: { TAU, clamp, lerp, cr, oval, trace, fill, ink, brush, line, mix, rgba, I, B, V, earShape, charm, paleOf },
    last, lastLantern: null, onDraw: null,
    coatName: id => (COATS[id] || COATS.white).name,
    stats: () => ({ cache: cache.size, hits: cacheHits, miss: cacheMiss }),
    clearCache: () => cache.clear(),
    exprOf,
  };
  return api;
})();
