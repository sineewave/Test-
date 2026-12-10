'use strict';
/* =====================================================================
   团子 · 角色原型表 (character prototype sheet) — tools/cat_proto
   Five style directions for the player cat, all procedural canvas.
   PROTOTYPE ONLY: nothing here is loaded by the game.

   Structure
     geometry  superPts / tubePts / earPts / chaikin  → closed point lists
     style     S.paint(ctx, pts, mat, o)  turns a point list into ink
               S.face(ctx, H, E, coat)    draws the face in head space
               S.rig                      proportions (1 unit ≈ 1 px at scale 1, ~95 units tall)
     rig       drawCat(ctx, S, P, opt)    one bipedal rig shared by all styles
     poses     poseIdle / poseWalk / poseCast / poseSwim → P
     panels    scene + cat per canvas, animated by one rAF loop
   ===================================================================== */
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => u * u * (3 - 2 * u);
  const easeOut = u => 1 - (1 - u) * (1 - u);
  const QS = new URLSearchParams(location.search);
  const FREEZE = QS.has('freeze');
  const ONLY = QS.get('only');

  /* ---------------- colour ---------------- */
  function rgbOf(c) {
    if (c.startsWith('rgb')) return c.match(/[\d.]+/g).slice(0, 3).map(Number);
    c = c.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const n = parseInt(c, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  const css = (a, al) => al == null ? `rgb(${a.map(v => Math.round(clamp(v, 0, 255))).join(',')})` : `rgba(${a.map(v => Math.round(clamp(v, 0, 255))).join(',')},${al})`;
  const mix = (c1, c2, u) => { const a = rgbOf(c1), b = rgbOf(c2); return css(a.map((v, i) => lerp(v, b[i], u))); };
  const alpha = (c, a) => css(rgbOf(c), a);
  const dark = (c, k) => mix(c, '#1d1622', k);
  const light = (c, k) => mix(c, '#ffffff', k);

  /* ---------------- geometry ---------------- */
  function superPts(cx, cy, a, b, p = 2, o = {}) {
    const n = o.n || 60, out = [];
    for (let i = 0; i < n; i++) {
      const th = i / n * TAU, c = Math.cos(th), s = Math.sin(th);
      let x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / p);
      const y = b * Math.sign(s) * Math.pow(Math.abs(s), 2 / p);
      const v = y / b;
      if (o.pear) x *= 1 + o.pear * v;
      if (o.cheek) x *= 1 + o.cheek * Math.exp(-((v - 0.3) ** 2) / 0.06);
      out.push([cx + x, cy + y]);
    }
    return o.rot ? rotPts(out, cx, cy, o.rot) : out;
  }
  function rotPts(pts, cx, cy, r) {
    const c = Math.cos(r), s = Math.sin(r);
    return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
  }
  const ellPts = (cx, cy, rx, ry, rot = 0, n = 40) => superPts(cx, cy, rx, ry, 2, { n, rot });
  const movePts = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
  function bezPts(p0, p1, p2, p3, n = 16) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = 1 - u;
      out.push([v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
        v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]]);
    }
    return out;
  }
  /** Tapered tube with round caps around a centre line. */
  function tubePts(cl, w0, w1, capN = 7) {
    const n = cl.length, L = [], R = [], ang = [];
    for (let i = 0; i < n; i++) {
      const a = cl[Math.max(0, i - 1)], b = cl[Math.min(n - 1, i + 1)];
      const ta = Math.atan2(b[1] - a[1], b[0] - a[0]); ang.push(ta);
      const w = lerp(w0, w1, i / (n - 1)) / 2, nx = -Math.sin(ta), ny = Math.cos(ta);
      L.push([cl[i][0] + nx * w, cl[i][1] + ny * w]); R.push([cl[i][0] - nx * w, cl[i][1] - ny * w]);
    }
    const out = L.slice(), e = cl[n - 1], s = cl[0];
    for (let k = 1; k < capN; k++) { const a = ang[n - 1] + Math.PI / 2 - k / capN * Math.PI; out.push([e[0] + Math.cos(a) * w1 / 2, e[1] + Math.sin(a) * w1 / 2]); }
    for (let i = n - 1; i >= 0; i--) out.push(R[i]);
    for (let k = 1; k < capN; k++) { const a = ang[0] - Math.PI / 2 - k / capN * Math.PI; out.push([s[0] + Math.cos(a) * w0 / 2, s[1] + Math.sin(a) * w0 / 2]); }
    return out;
  }
  function chaikin(pts, it) {
    for (let k = 0; k < it; k++) {
      const out = [], n = pts.length;
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n];
        out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
      }
      pts = out;
    }
    return pts;
  }
  function earPts(w, h, bend, it) {
    return chaikin([[-w / 2, 0], [-w * 0.3 + bend * 0.3, -h * 0.55], [bend, -h], [w * 0.28 + bend * 0.4, -h * 0.5], [w / 2, 0], [0, h * 0.35]], it);
  }
  function bbox(pts) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function spath(ctx, pts) {
    const n = pts.length, a = pts[n - 1], b = pts[0];
    ctx.beginPath(); ctx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    ctx.closePath();
  }
  /** Hand-drawn wobble: offset each point along its normal by a smooth pseudo-noise. */
  function wob(pts, amp, seed) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const d = amp * (0.62 * Math.sin(i * 0.85 + seed * 1.37) + 0.38 * Math.sin(i * 2.3 + seed * 2.11));
      out.push([pts[i][0] + nx * d, pts[i][1] + ny * d]);
    }
    return out;
  }

  /* painter state (time, boil frame for the ink style, per-draw shape counter, css-space matrix) */
  const G = { t: 0, boil: 0, k: 0, base: null, dpr: 1 };
  const curM = ctx => G.base.multiply(ctx.getTransform());
  const mapP = (M, x, y) => { const p = M.transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; };

  function stroke(ctx, col, lw) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
  function dot(ctx, x, y, r, col) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = col; ctx.fill(); }
  function sparkle(ctx, x, y, r, col) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU - Math.PI / 2, rr = i % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }

  /* ---------------- style factory ---------------- */
  function mkStyle(d) {
    const S = Object.assign({ lw: 1.5, line: '#555', dive: 'helmet', ink: '#2b2a35', bgLine: 0 }, d);
    S.furMat = coat => coat.white ? { c: S.white[0], s: S.white[1], h: '#ffffff', line: S.white[2] || S.line } : S.mat(coat.fur);
    if (!S.outline) S.outline = function (ctx, pts, m) { if (!this.lw) return; spath(ctx, pts); stroke(ctx, m.line || this.line, this.lw); };
    if (!S.ring) S.ring = function (ctx, x, y, r, w, m) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); stroke(ctx, m.c, w);
      if (this.lw) { for (const rr of [r - w / 2, r + w / 2]) { ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); stroke(ctx, m.line || this.line, this.lw * 0.8); } }
    };
    return S;
  }

  /* ---------------- coats ---------------- */
  const COATS = [
    { id: 'white', name: '团子', sub: '白猫 · 默认', white: true, fur: '#ffffff', earIn: '#ffb2c1', eye: ['#9fe0f7', '#2f6fae'] },
    { id: 'ginger', name: '橘子', sub: '橘猫 · 虎斑', fur: '#f3a55a', stripe: '#d8742c', earIn: '#ffb39b', eye: ['#e1ec7a', '#4f9a3c'], patch: '#fff3e2' },
    { id: 'grey', name: '芝麻', sub: '灰白 · 奶牛脸', fur: '#8c93a6', earIn: '#f6a9b8', eye: ['#ffd98a', '#c07a1c'], patch: '#ffffff' },
  ];

  /* =====================================================================
     STYLE 1 · 森林小镇风  — matte pastel, soft radial volume, thin warm outline
     ===================================================================== */
  const forest = mkStyle({
    key: 'forest', no: '01', name: '森林小镇风', en: 'Cozy Village',
    desc: '圆头圆脑、豆豆眼加腮红，低饱和奶油色，细细的暖棕描边——像住在海边小镇里的邻居。',
    pros: ['剪影圆润、色块大，60–80px 依旧清楚', '和现有水彩/暖色场景最搭，帽子背心穿上很自然', '技术路线与现有 cat.js 相同（椭圆+渐变+描边），可原地改造'],
    cons: ['豆豆眼表情幅度小，惊讶/紧张要靠耳朵、汗滴等符号', '温和但不够“抓眼”，商店截图里冲击力一般'],
    rate: [4, 4, 5, 5],
    swatch: ['#fffaf2', '#e6dacb', '#806a5d', '#f2968a', '#b9d39b', '#a8dcd6'],
    line: '#806a5d', lw: 1.5,
    white: ['#fffaf2', '#e8dccd', '#806a5d'],
    rig: { legH: 8, legW: 10.5, footR: 6, stride: 5.5, look: 0.11,
      body: { w: 44, h: 38, p: 2.4, pear: 0.1 }, head: { w: 62, h: 50, p: 2.5, cheek: 0.05 }, overlap: 10,
      ear: { w: 19, h: 16, x: 0.31, y: 0.3, tilt: 0.36, it: 3, bend: 0 }, arm: { len: 14, w: 10 },
      tail: { len: 28, w0: 10, w1: 8.5, shape: 'up' } },
    mat(c) { const tc = mix(c, '#d6c8ae', 0.18); return { c: tc, s: mix(tc, '#8b7686', 0.24), h: mix(tc, '#fff', 0.5), line: this.line }; },
    paint(ctx, pts, m, o = {}) {
      const b = bbox(pts), R = Math.max(b.w, b.h);
      spath(ctx, pts);
      if (o.plain) ctx.fillStyle = m.c;
      else {
        const g = ctx.createRadialGradient(b.x + b.w * 0.36, b.y + b.h * 0.28, R * 0.04, b.x + b.w * 0.46, b.y + b.h * 0.42, R * 0.78);
        g.addColorStop(0, m.h); g.addColorStop(0.38, m.c); g.addColorStop(1, m.s); ctx.fillStyle = g;
      }
      ctx.fill();
      if (!o.noLine) stroke(ctx, m.line || this.line, this.lw * (o.lw || 1));
    },
    face(ctx, H, E) {
      const fx = H.fx, ex = H.w * 0.175, ey = H.h * 0.05, sc = H.w / 62;
      ctx.fillStyle = 'rgba(242,146,132,0.45)';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * (ex + 5.5 * sc) + 1, ey + 7 * sc, 5.6 * sc, 3.3 * sc, 0, 0, TAU); ctx.fill(); }
      const ink = '#3e2d29';
      for (const s of [-1, 1]) {
        const x = fx + s * ex + (s > 0 ? 1 : 0), y = ey;
        if (E.happy) { ctx.beginPath(); ctx.moveTo(x - 3 * sc, y + 1); ctx.quadraticCurveTo(x, y - 3.4 * sc, x + 3 * sc, y + 1); stroke(ctx, ink, 1.7 * sc); }
        else if (E.open < 0.25) { ctx.beginPath(); ctx.moveTo(x - 2.8 * sc, y); ctx.quadraticCurveTo(x, y + 1.6 * sc, x + 2.8 * sc, y); stroke(ctx, ink, 1.6 * sc); }
        else {
          const k = E.wide ? 1.3 : 1;
          ctx.beginPath(); ctx.ellipse(x, y, 2.6 * sc * k, 3.7 * sc * k * E.open, 0, 0, TAU); ctx.fillStyle = ink; ctx.fill();
          dot(ctx, x - 0.8 * sc, y - 1.4 * sc * E.open, 0.95 * sc, '#fff');
        }
      }
      // nose + ω mouth
      ctx.beginPath(); ctx.moveTo(fx - 1.9 * sc, ey + 4.6 * sc); ctx.quadraticCurveTo(fx + 1, ey + 4 * sc, fx + 3.9 * sc, ey + 4.6 * sc); ctx.quadraticCurveTo(fx + 1, ey + 7.6 * sc, fx - 1.9 * sc, ey + 4.6 * sc);
      ctx.fillStyle = '#d08378'; ctx.fill();
      ctx.beginPath();
      if (E.mouth === 'o') { ctx.ellipse(fx + 1, ey + 9.6 * sc, 2 * sc, 2.4 * sc, 0, 0, TAU); ctx.fillStyle = '#8e4a48'; ctx.fill(); }
      else { ctx.moveTo(fx + 1, ey + 6.6 * sc); ctx.quadraticCurveTo(fx - 0.2, ey + 9.4 * sc, fx - 2.6 * sc, ey + 8 * sc); ctx.moveTo(fx + 1, ey + 6.6 * sc); ctx.quadraticCurveTo(fx + 2.2, ey + 9.4 * sc, fx + 4.6 * sc, ey + 8 * sc); stroke(ctx, '#6e5249', 1.15 * sc); }
    },
    pal: { sky: '#eef0da', sky2: '#f8f2e0', ground: '#bcd59d', ground2: '#a5c486', wood: '#c9a07a', water0: '#a9dcd5', water1: '#79b9c1',
      deep0: '#a3d8d3', deep1: '#5a9fae', sand: '#eadcb6', weed: '#86b47e', shadow: 'rgba(96,84,60,0.16)', glass: '#cfeee9' },
    deco(ctx, kind, W, H, gy, t, scroll) {
      if (kind === 'back') { // soft distant hills
        ctx.fillStyle = '#dbe7c4'; ctx.beginPath(); ctx.ellipse(W * 0.22, gy + 6, W * 0.42, H * 0.2, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = '#d2e1b8'; ctx.beginPath(); ctx.ellipse(W * 0.85, gy + 6, W * 0.4, H * 0.15, 0, Math.PI, TAU); ctx.fill();
        return;
      }
      if (kind !== 'land') return;
      const sp = 46;
      for (let i = -1; i < W / sp + 2; i++) {
        const x = ((i * sp - scroll) % (W + sp) + W + sp) % (W + sp) - sp / 2, y = gy + 10 + ((i * 7) % 3) * 6;
        if (y > H - 4) continue;
        ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.quadraticCurveTo(x - 3, y - 4, x - 5, y - 6); ctx.moveTo(x, y); ctx.lineTo(x, y - 7); ctx.moveTo(x + 3, y); ctx.quadraticCurveTo(x + 3, y - 4, x + 5, y - 6);
        stroke(ctx, '#8fb373', 1.4);
        if (i % 3 === 0) { for (let k = 0; k < 5; k++) dot(ctx, x + 11 + Math.cos(k / 5 * TAU) * 2.2, y - 4 + Math.sin(k / 5 * TAU) * 2.2, 1.7, '#fff8ee'); dot(ctx, x + 11, y - 4, 1.3, '#f4c86a'); }
      }
    },
  });

  /* =====================================================================
     STYLE 2 · 萌系 Q 版  — 2-head chibi, candy palette, anime eyes, squash & stretch
     ===================================================================== */
  const chibi = mkStyle({
    key: 'chibi', no: '02', name: '萌系 Q 版', en: 'Chibi Sparkle',
    desc: '两头身、大眼睛里闪着星星高光，身体小小一团，走路和待机都带弹跳挤压——最“萌”的方向。',
    pros: ['表情最丰富：上钩、惊喜、失落都能演得很足', '大头在 60px 下脸部仍然清楚，面镜正好框住大眼睛', '弹跳动画天然“有手感”，点击反馈很可爱'],
    cons: ['身体太小，背心/衣服几乎被大头挡住，换装主要靠帽子', '短手短脚，挥竿和划水要夸张处理，道具比例需重做', '饱和糖果色和现在偏冷的水下场景要额外协调'],
    rate: [5, 4, 3, 3],
    swatch: ['#ffffff', '#e6defa', '#9a82cf', '#2f6fae', '#ffd3e4', '#a6e9ff'],
    line: '#9a82cf', lw: 2, bouncy: true, dive: 'mask',
    white: ['#ffffff', '#e4dcf9', '#9a82cf'],
    rig: { legH: 5, legW: 9.5, footR: 5.6, stride: 4.5, look: 0.08,
      body: { w: 33, h: 29, p: 2.2, pear: 0.14 }, head: { w: 78, h: 64, p: 2.3, cheek: 0.07 }, overlap: 9,
      ear: { w: 25, h: 25, x: 0.3, y: 0.3, tilt: 0.3, it: 2, bend: 1 }, arm: { len: 10.5, w: 8.2 },
      tail: { len: 22, w0: 8.5, w1: 7.5, shape: 'up' } },
    mat(c) { const tc = mix(c, '#fff', 0.06); return { c: tc, s: mix(tc, '#8a63d2', 0.2), h: mix(tc, '#fff', 0.55), line: mix(dark(tc, 0.42), '#7e5bc8', 0.35) }; },
    paint(ctx, pts, m, o = {}) {
      const b = bbox(pts);
      spath(ctx, pts);
      if (o.plain) { ctx.fillStyle = m.c; ctx.fill(); }
      else {
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); g.addColorStop(0, m.h); g.addColorStop(0.45, m.c); g.addColorStop(1, m.c);
        ctx.fillStyle = g; ctx.fill();
        ctx.save(); ctx.clip(); ctx.fillStyle = alpha(m.s, 0.75); ctx.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
        ctx.translate(-b.w * 0.09, -b.h * 0.12); spath(ctx, pts); ctx.fillStyle = g; ctx.fill(); ctx.restore();
        if (o.gloss && b.w > 14) { ctx.beginPath(); ctx.ellipse(b.x + b.w * 0.42, b.y + b.h * 0.45, b.w * 0.33, b.h * 0.34, 0, Math.PI * 1.12, Math.PI * 1.42); stroke(ctx, 'rgba(255,255,255,0.95)', 2.2); }
      }
      if (!o.noLine) { spath(ctx, pts); stroke(ctx, m.line || this.line, this.lw * (o.lw || 1)); }
    },
    face(ctx, H, E, coat) {
      const fx = H.fx, ex = H.w * 0.205, ey = H.h * 0.1, sc = H.w / 78, ink = '#3a2850';
      // blush with anime hatch
      for (const s of [-1, 1]) {
        const bx = fx + s * (ex + 7 * sc) + 1, by = ey + 9 * sc;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, 7.5 * sc); g.addColorStop(0, 'rgba(255,120,160,0.55)'); g.addColorStop(1, 'rgba(255,120,160,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(bx, by, 8 * sc, 5 * sc, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); for (let k = -1; k <= 1; k++) { ctx.moveTo(bx + k * 2.6 * sc - 0.8, by + 1.6 * sc); ctx.lineTo(bx + k * 2.6 * sc + 0.9, by - 1.6 * sc); }
        stroke(ctx, 'rgba(236,98,140,0.7)', 0.9 * sc);
      }
      for (const s of [-1, 1]) {
        const k = s > 0 ? 1.05 : 0.95, x = fx + s * ex + (s > 0 ? 1.5 : 0), y = ey;
        if (E.happy) { ctx.beginPath(); ctx.moveTo(x - 5 * sc, y + 2); ctx.quadraticCurveTo(x, y - 5.5 * sc, x + 5 * sc, y + 2); stroke(ctx, ink, 2.6 * sc); continue; }
        if (E.open < 0.2) {
          ctx.beginPath(); ctx.moveTo(x - 5.5 * sc, y); ctx.quadraticCurveTo(x, y + 3.6 * sc, x + 5.5 * sc, y); stroke(ctx, ink, 2.4 * sc);
          ctx.beginPath(); ctx.moveTo(x + s * 5.5 * sc, y); ctx.lineTo(x + s * 7.2 * sc, y - 1.5 * sc); stroke(ctx, ink, 1.6 * sc); continue;
        }
        const w = E.wide ? 1.12 : 1, rx = 7.2 * sc * k * w, ry = 8.8 * sc * k * w * E.open;
        ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.clip();
        const g = ctx.createLinearGradient(0, y - ry, 0, y + ry); g.addColorStop(0, dark(coat.eye[1], 0.45)); g.addColorStop(0.55, coat.eye[1]); g.addColorStop(1, coat.eye[0]);
        ctx.fillStyle = g; ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
        ctx.beginPath(); ctx.ellipse(x + 0.6, y + 0.8, rx * 0.5, ry * 0.58, 0, 0, TAU); ctx.fillStyle = '#1d1430'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y + ry * 0.75, rx * 0.8, ry * 0.32, 0, 0, TAU); ctx.fillStyle = alpha(light(coat.eye[0], 0.4), 0.55); ctx.fill();
        ctx.restore();
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI * 1.02, Math.PI * 1.98); stroke(ctx, ink, 2.4 * sc);
        ctx.beginPath(); ctx.moveTo(x + s * rx * 0.92, y - ry * 0.35); ctx.lineTo(x + s * (rx + 2.6 * sc), y - ry * 0.62); stroke(ctx, ink, 1.8 * sc);
        dot(ctx, x - 2.3 * sc, y - 3.2 * sc * E.open, 2.7 * sc, '#fff');
        dot(ctx, x + 2.6 * sc, y + 3 * sc * E.open, 1.25 * sc, '#fff');
        const tw = 0.6 + 0.4 * Math.sin(G.t * 4 + s);
        sparkle(ctx, x + 3.4 * sc, y - 4.4 * sc * E.open, 2.4 * sc * tw, 'rgba(255,255,255,0.95)');
      }
      dot(ctx, fx + 1, ey + 8.2 * sc, 1.5 * sc, '#ff8fa8');
      ctx.beginPath();
      if (E.mouth === 'o') { ctx.ellipse(fx + 1, ey + 12.5 * sc, 2.6 * sc, 3 * sc, 0, 0, TAU); ctx.fillStyle = '#b8445f'; ctx.fill(); dot(ctx, fx + 1, ey + 13.8 * sc, 1.4 * sc, '#ff8aa0'); }
      else { ctx.moveTo(fx + 1, ey + 9.6 * sc); ctx.quadraticCurveTo(fx - 0.3, ey + 12.4 * sc, fx - 2.6 * sc, ey + 11 * sc); ctx.moveTo(fx + 1, ey + 9.6 * sc); ctx.quadraticCurveTo(fx + 2.3, ey + 12.4 * sc, fx + 4.6 * sc, ey + 11 * sc); stroke(ctx, '#6b3a5c', 1.4 * sc); }
    },
    pal: { sky: '#ffe9f2', sky2: '#fff7fb', ground: '#ffd5e6', ground2: '#ffc2da', wood: '#f4b893', water0: '#aeeaff', water1: '#76c9f3',
      deep0: '#a7e4ff', deep1: '#6a9ff0', sand: '#ffe6c6', weed: '#8fe0b8', shadow: 'rgba(190,90,150,0.2)', glass: '#d8f4ff' },
    deco(ctx, kind, W, H, gy, t, scroll) {
      if (kind === 'back' || kind === 'water') {
        for (let i = 0; i < 7; i++) {
          const x = (i * 97.3 + 20 - (kind === 'back' ? scroll * 0.2 : 0)) % W, y = (i * 53.7) % (gy * 0.8) + 10, tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.9);
          if (i % 3 === 0) { // heart
            ctx.save(); ctx.translate(x, y); ctx.scale(0.5 + tw * 0.25, 0.5 + tw * 0.25); ctx.beginPath(); ctx.moveTo(0, 4); ctx.bezierCurveTo(-8, -2, -4, -8, 0, -3); ctx.bezierCurveTo(4, -8, 8, -2, 0, 4); ctx.fillStyle = kind === 'back' ? 'rgba(255,150,190,0.55)' : 'rgba(255,255,255,0.5)'; ctx.fill(); ctx.restore();
          } else sparkle(ctx, x, y, 2 + tw * 3, kind === 'back' ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)');
        }
        return;
      }
      if (kind !== 'land') return;
      for (let i = 0; i < 14; i++) {
        const x = ((i * 31 - scroll) % (W + 20) + W + 20) % (W + 20) - 10, y = gy + 8 + (i * 13) % Math.max(4, H - gy - 12);
        dot(ctx, x, y, 1.8, i % 2 ? 'rgba(255,255,255,0.8)' : 'rgba(255,160,200,0.6)');
      }
    },
  });

  /* =====================================================================
     STYLE 3 · 软糖方块猫 — rounded-cube vinyl toy, 3D gradient + rim light, no outline
     ===================================================================== */
  const clay = mkStyle({
    key: 'clay', no: '03', name: '软糖方块猫', en: 'Soft Vinyl Toy',
    desc: '圆角方块的头和身体，像搪胶/黏土小手办；柔和体积光 + 背光轮廓，脸部极简，帽子像配件一样“插”在头上。',
    pros: ['质感最高级，换装像给手办换配件，收集欲强', '方块剪影独一无二，一眼认出是“团子”', '无描边，放在深色水下也很干净'],
    cons: ['渐变+边光在 60px 下会糊，需要单独做一套低清画法', '方块身体做挥竿、划水等大动作略僵硬', '白猫没有描边，在亮背景上容易“融”进去'],
    rate: [3, 3, 4, 3],
    swatch: ['#fbf8f4', '#d6cdc4', '#f29aa6', '#f3e7da', '#e4cdb7', '#7fc6dd'],
    line: null, lw: 0,
    white: ['#fbf8f4', '#cfc5bc'],
    rig: { legH: 6, legW: 13, footR: 7, stride: 4.5, look: 0.07,
      body: { w: 46, h: 34, p: 4.6, pear: 0.04 }, head: { w: 64, h: 47, p: 4.6, cheek: 0 }, overlap: 6, headDX: 1,
      ear: { w: 17, h: 14, x: 0.33, y: 0.36, tilt: 0.12, it: 2, bend: 0 }, arm: { len: 12, w: 11 },
      tail: { len: 22, w0: 11, w1: 10, shape: 'up' } },
    mat(c) { return { c, s: mix(dark(c, 0.22), '#7b6a9a', 0.14), h: light(c, 0.6) }; },
    paint(ctx, pts, m, o = {}) {
      const b = bbox(pts), R = Math.max(b.w, b.h);
      spath(ctx, pts);
      if (o.plain) { ctx.fillStyle = m.c; ctx.fill(); return; }
      const g = ctx.createRadialGradient(b.x + b.w * 0.32, b.y + b.h * 0.24, R * 0.02, b.x + b.w * 0.42, b.y + b.h * 0.4, R * 0.78);
      g.addColorStop(0, m.h); g.addColorStop(0.42, m.c); g.addColorStop(0.86, m.s); g.addColorStop(1, dark(m.s, 0.12));
      ctx.fillStyle = g; ctx.fill();
      ctx.save(); ctx.clip();
      const rg = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h * 0.8);
      rg.addColorStop(0, 'rgba(255,250,240,0)'); rg.addColorStop(0.62, 'rgba(255,250,240,0)'); rg.addColorStop(1, 'rgba(255,250,240,0.95)');
      spath(ctx, pts); stroke(ctx, rg, Math.max(2, Math.min(b.w, b.h) * 0.14));
      if (o.gloss && b.w > 30) { // top plane of the rounded cube
        const tg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h * 0.3); tg.addColorStop(0, 'rgba(255,255,255,0.55)'); tg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = tg; ctx.beginPath(); ctx.ellipse(b.cx, b.y + b.h * 0.1, b.w * 0.42, b.h * 0.2, 0, 0, TAU); ctx.fill();
      }
      if (o.spec !== false && b.w > 9) { ctx.beginPath(); ctx.ellipse(b.x + b.w * 0.3, b.y + b.h * 0.2, b.w * 0.14, b.h * 0.07, -0.45, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill(); }
      ctx.restore();
      spath(ctx, pts); stroke(ctx, alpha(dark(m.s, 0.35), 0.28), 0.9);
    },
    outline(ctx, pts, m) { spath(ctx, pts); stroke(ctx, alpha(dark(m.s, 0.35), 0.28), 0.9); },
    ring(ctx, x, y, r, w, m) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); stroke(ctx, m.s, w);
      ctx.beginPath(); ctx.arc(x, y, r - w * 0.15, Math.PI * 1.05, Math.PI * 1.6); stroke(ctx, m.h, w * 0.35);
    },
    face(ctx, H, E) {
      const fx = H.fx, ex = H.w * 0.21, ey = H.h * 0.12, sc = H.w / 64, ink = '#2b2330';
      for (const s of [-1, 1]) {
        const bx = fx + s * (ex + 3 * sc), by = ey + 7.5 * sc, g = ctx.createRadialGradient(bx, by, 0, bx, by, 7.5 * sc);
        g.addColorStop(0, 'rgba(255,140,150,0.5)'); g.addColorStop(1, 'rgba(255,140,150,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, 7.5 * sc, 0, TAU); ctx.fill();
      }
      for (const s of [-1, 1]) {
        const x = fx + s * ex, y = ey;
        if (E.happy) { ctx.beginPath(); ctx.moveTo(x - 3.2 * sc, y + 1.2); ctx.quadraticCurveTo(x, y - 3.4 * sc, x + 3.2 * sc, y + 1.2); stroke(ctx, ink, 2 * sc); }
        else if (E.open < 0.25) { ctx.beginPath(); ctx.moveTo(x - 3.2 * sc, y); ctx.lineTo(x + 3.2 * sc, y); stroke(ctx, ink, 1.8 * sc); }
        else {
          const k = E.wide ? 1.25 : 1;
          ctx.beginPath(); ctx.ellipse(x, y, 3.3 * sc * k, 4 * sc * k * E.open, 0, 0, TAU); ctx.fillStyle = ink; ctx.fill();
          dot(ctx, x - 1.1 * sc, y - 1.5 * sc * E.open, 1.25 * sc, 'rgba(255,255,255,0.95)');
        }
      }
      ctx.beginPath(); ctx.moveTo(fx - 2.4 * sc, ey + 3.4 * sc); ctx.lineTo(fx + 2.4 * sc, ey + 3.4 * sc); ctx.lineTo(fx, ey + 5.8 * sc); ctx.closePath();
      ctx.fillStyle = '#ef8c9b'; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 1.2 * sc; ctx.strokeStyle = '#ef8c9b'; ctx.stroke();
      ctx.beginPath();
      if (E.mouth === 'o') { ctx.ellipse(fx, ey + 8.6 * sc, 1.8 * sc, 2.2 * sc, 0, 0, TAU); ctx.fillStyle = '#7a3c48'; ctx.fill(); }
      else { ctx.moveTo(fx, ey + 5.8 * sc); ctx.quadraticCurveTo(fx - 1, ey + 8 * sc, fx - 3 * sc, ey + 7.2 * sc); ctx.moveTo(fx, ey + 5.8 * sc); ctx.quadraticCurveTo(fx + 1, ey + 8 * sc, fx + 3 * sc, ey + 7.2 * sc); stroke(ctx, '#5a4650', 1.2 * sc); }
    },
    pal: { sky: '#f5eadf', sky2: '#e8d4c2', ground: '#e6cfba', ground2: '#d8bca3', wood: '#dcab7b', water0: '#a3dbea', water1: '#62b2d0',
      deep0: '#86cbe0', deep1: '#3e86ac', sand: '#eed6b4', weed: '#7fc79c', shadow: 'rgba(110,70,40,0.26)', glass: '#d6f1f7' },
    deco(ctx, kind, W, H, gy, t, scroll) {
      if (kind !== 'land') return;
      // two little clay props on the studio floor
      const items = [[0.1, '#9fd3b1', 'mush'], [0.9, '#f3b6a4', 'peb']];
      for (const [fx, col, kd] of items) {
        const x = ((fx * W - scroll) % (W + 40) + W + 40) % (W + 40) - 20, y = gy + 4;
        if (kd === 'mush') { this.paint(ctx, superPts(x, y - 4, 3, 5, 4), this.mat('#f6efe6')); this.paint(ctx, superPts(x, y - 10, 9, 5.5, 3), this.mat(col)); }
        else this.paint(ctx, superPts(x, y - 3, 7, 4.5, 3.2), this.mat(col));
      }
    },
  });

  /* =====================================================================
     STYLE 4 · 手绘绘本风 — wobbly boiling ink line, flat fills, pencil hatching, paper grain
     ===================================================================== */
  const story = mkStyle({
    key: 'story', no: '04', name: '手绘绘本风', en: 'Storybook Ink',
    desc: '粗粗的、会轻轻“呼吸”的墨线，平涂加彩铅排线，困困的半眯眼——像睡前绘本里走出来的猫。',
    pros: ['个性和温度最强，线条抖动让静止画面也是活的', '粗黑描边让白猫在任何背景（含水下、夜晚）都清楚', '和美术方向里“水彩纸质感城市地图”同一语言'],
    cons: ['想协调就要把鱼、场景也往绘本风靠，牵一发动全身', '抖线需要固定随机种子+限帧，否则会闪', '粗线在 40px 以下会“糊黑”，要按尺寸调线宽'],
    rate: [4, 4, 4, 2],
    swatch: ['#fffdf6', '#c9c2d8', '#2b2420', '#f2a093', '#cfdcae', '#bfe0e6'],
    line: '#2b2420', lw: 2.5, bgLine: 1,
    white: ['#fffdf6', '#bdb6d2', '#2b2420'],
    rig: { legH: 13, legW: 8.5, footR: 5.6, stride: 6.5, look: 0.13,
      body: { w: 38, h: 43, p: 2.1, pear: 0.24 }, head: { w: 54, h: 44, p: 2.2, cheek: 0.08 }, overlap: 8,
      ear: { w: 16, h: 22, x: 0.3, y: 0.28, tilt: 0.22, it: 1, bend: 3 }, arm: { len: 16, w: 8 },
      tail: { len: 44, w0: 7.5, w1: 6, shape: 'curl' } },
    mat(c) { const tc = mix(c, '#f1e4c8', 0.14); return { c: tc, s: mix(dark(tc, 0.28), '#6a5a8f', 0.22), h: light(tc, 0.4), line: this.line }; },
    paint(ctx, pts, m, o = {}) {
      const seed = (G.k++) * 3.7 + G.boil * 1.9, amp = (o.amp ?? 1) * (o.bg ? 1.4 : 0.95);
      const W1 = wob(pts, amp, seed);
      ctx.save(); ctx.translate(o.bg ? 0 : 1.1, o.bg ? 0 : 0.9); spath(ctx, wob(pts, amp * 1.3, seed + 5)); ctx.fillStyle = m.c; ctx.fill(); ctx.restore();
      if (!o.plain) {
        const b = bbox(pts);
        ctx.save(); spath(ctx, W1); ctx.clip();
        ctx.beginPath(); ctx.rect(b.x - 50, b.y - 50, b.w + 100, b.h + 100);
        const sh = movePts(pts, -b.w * 0.16, -b.h * 0.15); ctx.moveTo(sh[0][0], sh[0][1]); for (const p of sh) ctx.lineTo(p[0], p[1]); ctx.closePath();
        ctx.clip('evenodd');
        ctx.beginPath(); for (let x = b.x - b.h; x < b.x + b.w + 4; x += 2.6) { ctx.moveTo(x, b.y + b.h + 2); ctx.lineTo(x + b.h + 4, b.y - 2); }
        stroke(ctx, alpha(m.s, 0.75), 0.9);
        ctx.restore();
      }
      if (!o.noLine) { spath(ctx, W1); stroke(ctx, m.line || this.line, this.lw * (o.lw || 1)); }
    },
    outline(ctx, pts, m) { spath(ctx, wob(pts, 0.95, (G.k++) * 3.7 + G.boil * 1.9)); stroke(ctx, this.line, this.lw); },
    ring(ctx, x, y, r, w, m) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); stroke(ctx, m.c, w);
      for (const rr of [r - w / 2, r + w / 2]) { spath(ctx, wob(ellPts(x, y, rr, rr, 0, 36), 0.6, G.boil + rr)); stroke(ctx, this.line, 1.8); }
    },
    face(ctx, H, E) {
      const fx = H.fx, ex = H.w * 0.19, ey = H.h * 0.07, sc = H.w / 54, ink = '#241e1b';
      for (const s of [-1, 1]) {
        const bx = fx + s * (ex + 4.5 * sc) + 1, by = ey + 7 * sc, g = ctx.createRadialGradient(bx, by, 0, bx, by, 6.5 * sc);
        g.addColorStop(0, 'rgba(238,120,108,0.5)'); g.addColorStop(0.7, 'rgba(238,120,108,0.22)'); g.addColorStop(1, 'rgba(238,120,108,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, 6.5 * sc, 0, TAU); ctx.fill();
      }
      for (const s of [-1, 1]) {
        const x = fx + s * ex + (s > 0 ? 1 : 0), y = ey;
        if (E.happy || E.open < 0.25) { ctx.beginPath(); ctx.moveTo(x - 4 * sc, y - (E.happy ? 0 : 0.5)); ctx.quadraticCurveTo(x, y + (E.happy ? -3.5 : 2.6) * sc, x + 4 * sc, y); stroke(ctx, ink, 2 * sc); continue; }
        if (E.wide) { dot(ctx, x, y, 3.6 * sc, ink); dot(ctx, x - 1.1 * sc, y - 1.2 * sc, 1.1 * sc, '#fff'); continue; }
        const o = 4.6 * sc * E.open;
        ctx.beginPath(); ctx.moveTo(x - 3.8 * sc, y); ctx.quadraticCurveTo(x, y + o * 1.25, x + 3.8 * sc, y); ctx.closePath(); ctx.fillStyle = ink; ctx.fill();
        dot(ctx, x - 1.2 * sc, y + o * 0.35, 0.9 * sc, '#fff');
        ctx.beginPath(); ctx.moveTo(x - 4.8 * sc, y + 0.4); ctx.quadraticCurveTo(x, y - 1.6 * sc, x + 4.8 * sc, y + 0.2); stroke(ctx, ink, 2.1 * sc);
      }
      ctx.beginPath(); ctx.moveTo(fx - 1.4 * sc, ey + 4.4 * sc); ctx.lineTo(fx + 3.4 * sc, ey + 4.4 * sc); ctx.lineTo(fx + 1, ey + 6.6 * sc); ctx.closePath(); ctx.fillStyle = ink; ctx.fill();
      ctx.beginPath();
      if (E.mouth === 'o') { ctx.ellipse(fx + 1, ey + 9.8 * sc, 2 * sc, 2.6 * sc, 0, 0, TAU); ctx.fillStyle = ink; ctx.fill(); }
      else { ctx.moveTo(fx + 1, ey + 6.4 * sc); ctx.quadraticCurveTo(fx, ey + 9.4 * sc, fx - 2.8 * sc, ey + 8.2 * sc); ctx.moveTo(fx + 1, ey + 6.4 * sc); ctx.quadraticCurveTo(fx + 2, ey + 9.6 * sc, fx + 4.8 * sc, ey + 8 * sc); stroke(ctx, ink, 1.5 * sc); }
      // long inky whiskers that cross the outline
      ctx.beginPath();
      for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) {
        const x0 = fx + s * (ex + 5 * sc) + (s > 0 ? 1 : 0), y0 = ey + 6 * sc + k * 2.4 * sc;
        ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + s * 8 * sc, y0 + k * 1.6 * sc - 1, x0 + s * 16 * sc, y0 + k * 3.6 * sc + 0.5);
      }
      stroke(ctx, ink, 0.9 * sc);
    },
    pal: { sky: '#f8f1e2', sky2: '#f8f1e2', ground: '#d0dcae', ground2: '#bccd95', wood: '#d8ab7a', water0: '#c0e0e5', water1: '#93c4d1',
      deep0: '#acd3db', deep1: '#6ea7b9', sand: '#efdcb2', weed: '#93b886', shadow: 'rgba(60,50,40,0.16)', glass: '#e3f1ef' },
    deco(ctx, kind, W, H, gy, t, scroll) {
      if (kind === 'back') { // watercolour washes
        for (const [x, y, r, c] of [[0.2, 0.25, 0.5, 'rgba(244,196,160,0.28)'], [0.8, 0.18, 0.4, 'rgba(170,205,220,0.3)']]) {
          const g = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, gy);
        }
        return;
      }
      if (kind !== 'land') return;
      const sp = 38;
      ctx.beginPath();
      for (let i = -1; i < W / sp + 2; i++) {
        const x = ((i * sp - scroll) % (W + sp) + W + sp) % (W + sp) - sp / 2, y = gy + 9 + ((i * 5) % 3) * 6;
        if (y > H - 3) continue;
        ctx.moveTo(x - 4, y); ctx.lineTo(x - 2, y - 5); ctx.moveTo(x, y); ctx.lineTo(x + 1, y - 7); ctx.moveTo(x + 3, y); ctx.lineTo(x + 5, y - 4);
      }
      stroke(ctx, '#3b3a2a', 1.1);
      for (let i = 0; i < W / 70 + 1; i++) {
        const x = ((i * 70 + 30 - scroll) % (W + 70) + W + 70) % (W + 70) - 35, y = gy + 14;
        if (y > H - 6) continue;
        this.paint(ctx, ellPts(x, y - 6, 3.2, 3.2, 0, 14), this.mat(i % 2 ? '#f6c0a8' : '#f6e08a'), { plain: true, lw: 0.5, bg: true });
        dot(ctx, x, y - 6, 1, '#2b2420');
      }
    },
  });

  /* =====================================================================
     STYLE 5 · 扁平探险家 — bold flat vector, hard cel shade, navy outline, white-rimmed eyes
     ===================================================================== */
  const flat = mkStyle({
    key: 'flat', no: '05', name: '扁平探险家', en: 'Flat Explorer',
    desc: '大胆的扁平矢量：强剪影、硬边阴影、白边黑豆大眼和 ω 嘴，戴上渔夫帽挂上相机，随时出发冒险。',
    pros: ['小尺寸可读性最强：硬色块+深色描边，60px 也像图标一样清楚', '绘制最便宜（无渐变），性能最好，也最好做 UI 头像/徽章', '冒险感强，潜水、拍照、远航这些玩法很贴'],
    cons: ['偏“硬”，和现在柔和水彩的水族馆场景反差较大', '细腻情绪（困、害羞、委屈）表达较少', '场景需要整体提高饱和度才搭'],
    rate: [5, 4, 4, 4],
    swatch: ['#ffffff', '#d5def0', '#252a3c', '#ff8a6b', '#ffd36e', '#2fb8b2'],
    line: '#252a3c', lw: 2.3, dive: 'mask',
    white: ['#ffffff', '#d3dcef', '#252a3c'],
    rig: { legH: 10, legW: 11, footR: 6.5, stride: 6, look: 0.1,
      body: { w: 42, h: 34, p: 2.6, pear: 0.1 }, head: { w: 66, h: 46, p: 2.8, cheek: 0.04 }, overlap: 8,
      ear: { w: 21, h: 21, x: 0.31, y: 0.3, tilt: 0.25, it: 1, bend: 0 }, arm: { len: 15, w: 9.5 },
      tail: { len: 32, w0: 10, w1: 9, shape: 'up' } },
    mat(c) { return { c, s: mix(dark(c, 0.2), '#3b3f9a', 0.14), h: c, line: this.line }; },
    paint(ctx, pts, m, o = {}) {
      const b = bbox(pts);
      spath(ctx, pts); ctx.fillStyle = m.c; ctx.fill();
      if (!o.plain) {
        ctx.save(); ctx.clip(); ctx.fillStyle = m.s; ctx.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
        ctx.translate(-b.w * 0.13, -b.h * 0.13); spath(ctx, pts); ctx.fillStyle = m.c; ctx.fill(); ctx.restore();
      }
      if (!o.noLine) { spath(ctx, pts); stroke(ctx, m.line || this.line, this.lw * (o.lw || 1)); }
    },
    face(ctx, H, E) {
      const fx = H.fx, ex = H.w * 0.19, ey = H.h * 0.07, sc = H.w / 66, ink = '#1f2233';
      ctx.fillStyle = '#ff9aa8';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * (ex + 7.5 * sc) + 1, ey + 8 * sc, 4.6 * sc, 2.7 * sc, 0, 0, TAU); ctx.fill(); }
      for (const s of [-1, 1]) {
        const x = fx + s * ex + (s > 0 ? 1 : 0), y = ey, r = 5.6 * sc * (E.wide ? 1.15 : 1);
        if (E.happy) { ctx.beginPath(); ctx.moveTo(x - 4.5 * sc, y + 1.5); ctx.lineTo(x, y - 3 * sc); ctx.lineTo(x + 4.5 * sc, y + 1.5); stroke(ctx, ink, 2.6 * sc); continue; }
        ctx.beginPath(); ctx.ellipse(x, y, r + 2.1 * sc, (r + 2.1 * sc) * Math.max(0.3, E.open), 0, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); stroke(ctx, this.line, 1.3 * sc);
        if (E.open < 0.25) { ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); stroke(ctx, ink, 2.4 * sc); continue; }
        ctx.beginPath(); ctx.ellipse(x + 0.4, y + 0.3, r, r * E.open, 0, 0, TAU); ctx.fillStyle = ink; ctx.fill();
        dot(ctx, x - 1.7 * sc, y - 1.9 * sc * E.open, 1.7 * sc, '#fff'); dot(ctx, x + 1.9 * sc, y + 1.8 * sc * E.open, 0.8 * sc, '#fff');
      }
      ctx.beginPath(); ctx.moveTo(fx - 2 * sc, ey + 5 * sc); ctx.lineTo(fx + 4 * sc, ey + 5 * sc); ctx.lineTo(fx + 1, ey + 7.6 * sc); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 1.2 * sc; ctx.strokeStyle = ink; ctx.stroke();
      ctx.beginPath();
      if (E.mouth === 'o') { ctx.ellipse(fx + 1, ey + 11 * sc, 2.6 * sc, 3 * sc, 0, 0, TAU); ctx.fillStyle = ink; ctx.fill(); }
      else { ctx.moveTo(fx + 1, ey + 7.4 * sc); ctx.quadraticCurveTo(fx - 0.4, ey + 11 * sc, fx - 3.6 * sc, ey + 9.4 * sc); ctx.moveTo(fx + 1, ey + 7.4 * sc); ctx.quadraticCurveTo(fx + 2.4, ey + 11 * sc, fx + 5.6 * sc, ey + 9.4 * sc); stroke(ctx, ink, 1.9 * sc); }
      ctx.beginPath();
      for (const s of [-1, 1]) for (const k of [-1, 1]) { const x0 = fx + s * H.w * 0.42, y0 = ey + 6 * sc + k * 2.2 * sc; ctx.moveTo(x0, y0); ctx.lineTo(x0 + s * 8 * sc, y0 + k * 1.8 * sc); }
      stroke(ctx, ink, 1.5 * sc);
    },
    pal: { sky: '#9fe2de', sky2: '#d9f5ef', ground: '#ffd36e', ground2: '#f2b544', wood: '#c97a4a', water0: '#33bdb6', water1: '#1a93a0',
      deep0: '#23a8b3', deep1: '#0e5f80', sand: '#ffd98a', weed: '#4fc46c', shadow: 'rgba(20,40,60,0.22)', glass: '#c8f2f4' },
    deco(ctx, kind, W, H, gy, t, scroll) {
      if (kind === 'back') {
        dot(ctx, W * 0.84, gy * 0.32, Math.min(W, H) * 0.11, '#fff1a8');
        ctx.fillStyle = '#7fcfc6'; ctx.beginPath(); ctx.moveTo(-5, gy); ctx.lineTo(W * 0.18, gy - H * 0.2); ctx.lineTo(W * 0.4, gy); ctx.fill();
        ctx.fillStyle = '#6cc2b9'; ctx.beginPath(); ctx.moveTo(W * 0.28, gy); ctx.lineTo(W * 0.5, gy - H * 0.13); ctx.lineTo(W * 0.72, gy); ctx.fill();
        return;
      }
      if (kind !== 'land') return;
      for (let i = 0; i < W / 60 + 2; i++) {
        const x = ((i * 60 + 10 - scroll) % (W + 60) + W + 60) % (W + 60) - 30, y = gy + 9 + (i % 2) * 8;
        if (y > H - 4) continue;
        ctx.fillStyle = i % 2 ? '#e39b3a' : '#fff3c4'; ctx.beginPath(); ctx.ellipse(x, y, 5, 2.4, 0, 0, TAU); ctx.fill();
      }
    },
  });

  const STYLES = [forest, chibi, clay, story, flat];
  for (const S of STYLES) {
    const R = S.rig;
    R.height = R.legH + R.body.h * 0.9 + R.head.h - R.overlap + R.ear.h * 0.62;
  }

  /* =====================================================================
     RIG — shared bipedal cat. Local space: origin = ground under the cat, facing right.
     ===================================================================== */
  const farMat = m => ({ c: mix(m.c, m.s, 0.42), s: dark(m.s, 0.06), h: m.c, line: m.line });

  function drawCat(ctx, S, P, opt = {}) {
    const R = S.rig, coat = opt.coat || COATS[0], A = {};
    const F = S.furMat(coat), FF = farMat(F);
    const look = (P.look ?? R.look) * R.head.w;
    const bw = R.body.w, bh = R.body.h;
    const hipY = -R.legH - (P.bob || 0);
    const bodyCy = hipY - bh * 0.4, bodyTop = bodyCy - bh / 2;
    const hw = R.head.w, hh = R.head.h;
    const hx = (R.headDX ?? 2) + (P.headDX || 0), hy = bodyTop + R.overlap - hh / 2 + (P.headDY || 0);
    const outfit = opt.outfit || {};
    ctx.save();
    ctx.translate(P.x || 0, P.y || 0);
    if (P.rot) { ctx.translate(0, bodyCy); ctx.rotate(P.rot); ctx.translate(0, -bodyCy); }
    if (P.sx || P.sy) ctx.scale(P.sx || 1, P.sy || 1);
    const lean = () => { ctx.translate(0, hipY); ctx.rotate(P.lean || 0); ctx.translate(0, -hipY); };
    const shoulders = [[-bw * 0.02, bodyTop + bh * 0.2], [bw * 0.24, bodyTop + bh * 0.2]];
    const arms = P.arms || [0.55, 0.75];
    const drawArm = (i, mat) => {
      const sh = shoulders[i]; let p;
      if (opt.rod) { const hd = rodHand(); p = i ? [hd[0] + 1.5, hd[1] - 1] : [hd[0] - 1.5, hd[1] + 1.5]; }
      else p = [sh[0] + Math.sin(arms[i]) * R.arm.len, sh[1] + Math.cos(arms[i]) * R.arm.len];
      const st = [lerp(sh[0], p[0], 0.12), lerp(sh[1], p[1], 0.12)];
      S.paint(ctx, tubePts([st, p], R.arm.w, R.arm.w * 0.92), mat);
      S.paint(ctx, ellPts(p[0] + 0.6, p[1] + 0.4, R.arm.w * 0.62, R.arm.w * 0.56, 0, 24), mat, { spec: false });
    };
    const rodHand = () => [bw * opt.rod.hx, bodyCy + bh * opt.rod.hy];

    /* tail */
    ctx.save(); lean(); drawTail(ctx, S, R, F, coat, bodyCy, P); ctx.restore();
    /* far leg */
    drawLeg(ctx, S, R, FF, 0, P, hipY);
    /* far arm (behind) + body */
    ctx.save(); lean();
    if (!opt.rod) drawArm(0, FF);
    const bodyPts = superPts(0, bodyCy, bw / 2, bh / 2, R.body.p, { pear: R.body.pear });
    S.paint(ctx, bodyPts, F, { gloss: true });
    if (coat.patch || coat.stripe) {
      ctx.save(); spath(ctx, bodyPts); ctx.clip();
      if (coat.patch) { spath(ctx, ellPts(bw * 0.17, bodyCy + bh * 0.06, bw * 0.21, bh * 0.36)); ctx.fillStyle = S.mat(coat.patch).c; ctx.fill(); }
      if (coat.stripe) { ctx.beginPath(); for (let k = 0; k < 3; k++) { const y = bodyCy - bh * 0.28 + k * bh * 0.2; ctx.moveTo(-bw * 0.52, y + 3); ctx.quadraticCurveTo(-bw * 0.36, y - 1, -bw * 0.2, y + 1); } stroke(ctx, S.mat(coat.stripe).c, 3.2); }
      ctx.restore(); S.outline(ctx, bodyPts, F);
    }
    if (outfit.body === 'vest') drawVest(ctx, S, R, bodyPts, bodyCy, F);
    ctx.restore();
    /* near leg */
    drawLeg(ctx, S, R, F, 1, P, hipY);
    /* front layer */
    ctx.save(); lean();
    const neckY = bodyTop + R.overlap;
    if (!outfit.scarf && !opt.dive) drawCollar(ctx, S, bw, neckY, look);
    if (outfit.camera) drawCamera(ctx, S, R, bodyCy, shoulders);
    if (opt.rod) {
      drawArm(0, FF);
      const hd = rodHand(), th = opt.rod.th, L = opt.rod.len || 62;
      const tip = [hd[0] + Math.sin(th) * L, hd[1] - Math.cos(th) * L], butt = [hd[0] - Math.sin(th) * 9, hd[1] + Math.cos(th) * 9];
      const pole = []; for (let i = 0; i <= 8; i++) pole.push([lerp(hd[0], tip[0], i / 8), lerp(hd[1], tip[1], i / 8)]);
      S.paint(ctx, tubePts(pole, 3.4, 1.4, 4), S.mat('#9a6a3e'), { spec: false });
      S.paint(ctx, tubePts([butt, [lerp(hd[0], tip[0], 0.06), lerp(hd[1], tip[1], 0.06)]], 5, 4.6, 4), S.mat('#d9b27c'), { spec: false });
      const rx = hd[0] - Math.cos(th) * 4 + Math.sin(th) * 3, ry = hd[1] - Math.sin(th) * 4 - Math.cos(th) * 3;
      S.paint(ctx, ellPts(rx, ry, 3.4, 3.4, 0, 20), S.mat('#8a9ab2'), { spec: false });
      A.rodTip = mapP(curM(ctx), tip[0], tip[1]);
    }
    // head
    ctx.save(); ctx.translate(hx, hy + hh * 0.35); ctx.rotate(P.headTilt || 0); ctx.translate(0, -hh * 0.35);
    drawHead(ctx, S, R, P, opt, F, coat, look, A);
    ctx.restore();
    if (outfit.scarf) drawScarf(ctx, S, bw, neckY);
    drawArm(1, F);
    ctx.restore();
    ctx.restore();
    return A;
  }

  function drawLeg(ctx, S, R, mat, i, P, hipY) {
    const bw = R.body.w, l = (P.legs || [{ dx: -1, lift: 0 }, { dx: 2, lift: 0 }])[i];
    const hip = [i ? bw * 0.15 : -bw * 0.15, hipY - 3];
    const fx = hip[0] + l.dx, fy = -l.lift - R.footR * 0.85;
    S.paint(ctx, tubePts([hip, [fx, fy]], R.legW, R.legW * 0.95), mat);
    S.paint(ctx, ellPts(fx + R.footR * 0.35, fy, R.footR * 1.28, R.footR * 0.86, 0, 24), mat, { spec: false });
  }

  function drawTail(ctx, S, R, F, coat, bodyCy, P) {
    const T = R.tail, L = T.len, bw = R.body.w, bh = R.body.h, sw = P.tail || 0;
    const b = [-bw * 0.36, bodyCy + bh * 0.26];
    let cl;
    if (P.tailMode === 'trail') cl = bezPts(b, [b[0] - L * 0.15, b[1] + L * 0.4], [b[0] + sw * L * 0.35, b[1] + L * 0.7], [b[0] - L * 0.1 + sw * L * 0.55, b[1] + L * 1.0], 18);
    else {
      cl = bezPts(b, [b[0] - L * 0.55, b[1] + L * 0.04], [b[0] - L * 0.82 + sw * L * 0.12, b[1] - L * 0.42], [b[0] - L * 0.52 + sw * L * 0.38, b[1] - L * 0.9], 18);
      if (T.shape === 'curl') { const e = cl[cl.length - 1]; cl = cl.concat(bezPts(e, [e[0] + L * 0.04, e[1] - L * 0.2], [e[0] + L * 0.3, e[1] - L * 0.2], [e[0] + L * 0.24, e[1] - L * 0.02], 8).slice(1)); }
    }
    const pts = tubePts(cl, T.w0, T.w1, 8);
    S.paint(ctx, pts, F);
    if (coat.stripe) {
      ctx.save(); spath(ctx, pts); ctx.clip(); ctx.beginPath();
      for (const i of [6, 10, 14]) { const p = cl[i], q = cl[i + 1]; const a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; ctx.moveTo(p[0] - Math.cos(a) * 8, p[1] - Math.sin(a) * 8); ctx.lineTo(p[0] + Math.cos(a) * 8, p[1] + Math.sin(a) * 8); }
      stroke(ctx, S.mat(coat.stripe).c, 3); ctx.restore(); S.outline(ctx, pts, F);
    }
  }

  function drawEars(ctx, S, R, F, coat, H, P) {
    const E = R.ear, inner = S.mat(coat.earIn);
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * E.x * H.w + H.fx * 0.35, -E.y * H.h);
      ctx.rotate(s * E.tilt + ((s < 0 ? P.earL : P.earR) || 0) * s);
      const bend = s * (E.bend || 0) * (s < 0 ? 0.5 : 1);
      S.paint(ctx, earPts(E.w, E.h, bend, E.it), s < 0 ? farMat(F) : F, { spec: false });
      S.paint(ctx, movePts(earPts(E.w * 0.52, E.h * 0.62, bend * 0.7, E.it), 0, -E.h * 0.08), inner, { noLine: S.key !== 'flat', lw: 0.6, plain: S.key === 'flat', spec: false });
      ctx.restore();
    }
  }

  function headExtras(ctx, S, coat, H, headPts) {
    if (!coat.patch && !coat.stripe) return;
    ctx.save(); spath(ctx, headPts); ctx.clip();
    if (coat.patch) { spath(ctx, superPts(H.fx + 1, H.h * 0.28, H.w * 0.21, H.h * 0.2, 2.2, { pear: -0.2 })); ctx.fillStyle = S.mat(coat.patch).c; ctx.fill(); }
    if (coat.stripe) {
      const c = S.mat(coat.stripe).c; ctx.beginPath();
      for (let k = -1; k <= 1; k++) { ctx.moveTo(H.fx * 0.5 + k * 5.5, -H.h / 2 - 2); ctx.lineTo(H.fx * 0.5 + k * 4.4, -H.h / 2 + 9 - Math.abs(k) * 2.5); }
      for (const s of [-1, 1]) for (const k of [0, 1]) { const x = s * H.w / 2; ctx.moveTo(x, H.h * 0.05 + k * 5); ctx.lineTo(x - s * 7, H.h * 0.03 + k * 5.5); }
      stroke(ctx, c, 3);
    }
    ctx.restore();
  }

  function drawHead(ctx, S, R, P, opt, F, coat, look, A) {
    const H = { w: R.head.w, h: R.head.h, fx: look }, E = P.eye || { open: 1 };
    const headPts = superPts(0, 0, H.w / 2, H.h / 2, R.head.p, { cheek: R.head.cheek });
    const hat = (opt.outfit || {}).hat;
    const faceBlock = () => { S.paint(ctx, headPts, F, { gloss: true }); headExtras(ctx, S, coat, H, headPts); if (coat.patch || coat.stripe) S.outline(ctx, headPts, F); S.face(ctx, H, E, coat, P); };
    if (opt.dive === 'helmet') { drawHelmet(ctx, S, H, faceBlock, A); return; }
    if (opt.dive === 'mask') drawSnorkel(ctx, S, H, A);
    if (!hat) drawEars(ctx, S, R, F, coat, H, P);
    faceBlock();
    if (hat === 'straw') drawStraw(ctx, S, H, () => drawEars(ctx, S, R, F, coat, H, P));
    if (hat === 'knit') drawKnit(ctx, S, H, () => drawEars(ctx, S, R, F, coat, H, P));
    if (hat === 'bucket') drawBucket(ctx, S, H, () => drawEars(ctx, S, R, F, coat, H, P));
    if (opt.dive === 'mask') drawMask(ctx, S, H, headPts, faceBlock);
  }

  /* ---------------- gear & outfits ---------------- */
  function drawCollar(ctx, S, bw, y0, look) {
    const ox = look * 0.25;
    const cl = bezPts([-bw * 0.3 + ox, y0 - 0.5], [-bw * 0.08 + ox, y0 + 3.2], [bw * 0.18 + ox, y0 + 3.6], [bw * 0.35 + ox, y0 - 0.5], 12);
    S.paint(ctx, tubePts(cl, 4.6, 4.6, 4), S.mat('#e0483c'), { spec: false });
    const bx = bw * 0.12 + ox, by = y0 + 7;
    S.paint(ctx, ellPts(bx, by, 4.3, 4.1, 0, 24), S.mat('#f6c443'), { gloss: true });
    ctx.beginPath(); ctx.moveTo(bx - 2.6, by + 0.9); ctx.lineTo(bx + 2.6, by + 0.9); stroke(ctx, '#7a5a1c', 1);
    dot(ctx, bx, by + 2.3, 0.9, '#7a5a1c');
  }
  function drawScarf(ctx, S, bw, y0) {
    const m = S.mat('#4fb3a2'), st = S.mat('#f7f1e3').c;
    const tail = tubePts(bezPts([bw * 0.2, y0 + 2], [bw * 0.28, y0 + 8], [bw * 0.2, y0 + 14], [bw * 0.3, y0 + 21], 10), 8, 7, 4);
    S.paint(ctx, tail, m);
    ctx.save(); spath(ctx, tail); ctx.clip(); ctx.beginPath(); for (const y of [y0 + 9, y0 + 15]) { ctx.moveTo(bw * 0.05, y); ctx.lineTo(bw * 0.5, y + 1); } stroke(ctx, st, 2.6); ctx.restore();
    ctx.beginPath(); for (let k = -1; k <= 1; k++) { ctx.moveTo(bw * 0.3 + k * 2.2, y0 + 24); ctx.lineTo(bw * 0.3 + k * 2.6, y0 + 28); } stroke(ctx, m.c, 1.6);
    const band = tubePts(bezPts([-bw * 0.38, y0 - 1], [-bw * 0.1, y0 + 5], [bw * 0.2, y0 + 5], [bw * 0.42, y0], 14), 9.5, 9.5, 5);
    S.paint(ctx, band, m);
    ctx.save(); spath(ctx, band); ctx.clip(); ctx.beginPath(); for (const x of [-bw * 0.2, 0, bw * 0.2]) { ctx.moveTo(x, y0 - 8); ctx.lineTo(x + 2, y0 + 10); } stroke(ctx, st, 2.8); ctx.restore();
    S.outline(ctx, band, m);
  }
  function drawVest(ctx, S, R, bodyPts, bodyCy, F) {
    const bw = R.body.w, bh = R.body.h, top = bodyCy - bh / 2, hem = bodyCy + bh * 0.3, ox = bw * 0.15;
    const gap = y => lerp(6, 0.9, clamp((y - top) / (hem - top), 0, 1));
    const m = S.mat('#c9a86a');
    const far = bodyPts.map(([x, y]) => { y = Math.min(y, hem); return [Math.min(x, ox - gap(y)), y]; });
    const near = bodyPts.map(([x, y]) => { y = Math.min(y, hem); return [Math.max(x, ox + gap(y)), y]; });
    S.paint(ctx, far, farMat(m)); S.paint(ctx, near, m);
    const pk = S.mat('#a8874c');
    for (const [x, y, w] of [[ox + bw * 0.16, bodyCy + bh * 0.08, 4.8], [ox - bw * 0.25, bodyCy + bh * 0.1, 3.8]]) {
      S.paint(ctx, superPts(x, y, w, 3.8, 4, { n: 28 }), pk, { lw: 0.7, spec: false });
      ctx.beginPath(); ctx.moveTo(x - w, y - 1.2); ctx.lineTo(x + w, y - 1.2); stroke(ctx, alpha(dark(pk.c, 0.4), 0.8), 0.9);
    }
  }
  function drawCamera(ctx, S, R, bodyCy, sh) {
    const bw = R.body.w;
    ctx.beginPath(); ctx.moveTo(sh[1][0] - 2, sh[1][1] - 6); ctx.quadraticCurveTo(-bw * 0.05, bodyCy - 4, -bw * 0.16, bodyCy + 2); stroke(ctx, '#3a3f55', 1.8);
    const cx = -bw * 0.1, cy = bodyCy + 6;
    S.paint(ctx, superPts(cx, cy, 8.5, 5.8, 4, { n: 32 }), S.mat('#3f465e'), { lw: 0.8 });
    S.paint(ctx, superPts(cx - 4.5, cy - 6.4, 2.6, 1.4, 4, { n: 20 }), S.mat('#3f465e'), { lw: 0.6, spec: false });
    S.paint(ctx, ellPts(cx + 1, cy + 0.5, 4, 4, 0, 24), S.mat('#9fb6d4'), { lw: 0.8 });
    dot(ctx, cx + 1, cy + 0.5, 2, '#24314a'); dot(ctx, cx, cy - 0.6, 0.8, '#fff'); dot(ctx, cx + 6, cy - 3.2, 1, '#ff6b5a');
  }
  function drawStraw(ctx, S, H, ears) {
    const m = S.mat('#efcb7c'), band = S.mat('#d9534f'), cx = H.fx * 0.35, by = -H.h * 0.3;
    const brim = superPts(cx, by, H.w * 0.66, H.h * 0.13, 2.2);
    S.paint(ctx, brim, m, { spec: false });
    ctx.save(); spath(ctx, brim); ctx.clip(); ctx.beginPath();
    for (let k = 1; k <= 3; k++) ctx.ellipse(cx, by, H.w * 0.66 * k / 4, H.h * 0.13 * k / 4, 0, 0, TAU);
    stroke(ctx, alpha(m.s, 0.6), 0.9); ctx.restore();
    ears();
    const cw = H.w * 0.29, ch = H.h * 0.3, crown = [];
    for (let i = 0; i <= 24; i++) { const a = Math.PI + i / 24 * Math.PI, c = Math.cos(a), s = Math.sin(a); crown.push([cx + cw * Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.7), by - 1 + ch * Math.sign(s) * Math.pow(Math.abs(s), 2 / 2.7)]); }
    for (let i = 1; i < 8; i++) crown.push([cx + cw - i / 8 * cw * 2, by - 1 + Math.sin(i / 8 * Math.PI) * 2.5]);
    S.paint(ctx, crown, m);
    S.paint(ctx, tubePts(bezPts([cx - cw + 0.6, by - 4], [cx - cw * 0.3, by - 1.8], [cx + cw * 0.3, by - 1.8], [cx + cw - 0.6, by - 4], 10), 4.6, 4.6, 3), band, { spec: false });
  }
  function drawKnit(ctx, S, H, ears) {
    const m = S.mat('#6e9bd6'), w = S.mat('#f7f2e8'), cx = H.fx * 0.25, bandY = -H.h * 0.2;
    const pts = [];
    for (let i = 0; i <= 30; i++) { const a = Math.PI + i / 30 * Math.PI; pts.push([cx + Math.cos(a) * H.w * 0.5, bandY + Math.sin(a) * H.h * 0.44]); }
    S.paint(ctx, pts, m);
    ctx.save(); spath(ctx, pts); ctx.clip(); ctx.beginPath();
    for (let k = -2; k <= 2; k++) { const x = cx + k * H.w * 0.17, y = bandY - H.h * 0.19 - Math.abs(k) * 1.5; ctx.moveTo(x - 2.4, y - 2.4); ctx.lineTo(x + 2.4, y + 2.4); ctx.moveTo(x + 2.4, y - 2.4); ctx.lineTo(x - 2.4, y + 2.4); }
    stroke(ctx, w.c, 1.5); ctx.restore();
    ears();
    const band = tubePts(bezPts([cx - H.w * 0.5, bandY], [cx - H.w * 0.2, bandY + 3], [cx + H.w * 0.2, bandY + 3], [cx + H.w * 0.5, bandY], 14), 9, 9, 4);
    S.paint(ctx, band, w);
    ctx.save(); spath(ctx, band); ctx.clip(); ctx.beginPath(); for (let x = -H.w * 0.5; x < H.w * 0.5; x += 4) { ctx.moveTo(cx + x, bandY - 6); ctx.lineTo(cx + x, bandY + 8); } stroke(ctx, alpha(w.s, 0.7), 1); ctx.restore();
    const px = cx + 3, py = bandY - H.h * 0.44 - 3, pom = [];
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 7 + (i % 2 ? 1.3 : 0); pom.push([px + Math.cos(a) * r, py + Math.sin(a) * r]); }
    S.paint(ctx, chaikin(pom, 1), w);
  }
  function drawBucket(ctx, S, H, ears) {
    const m = S.mat('#86a05a'), cx = H.fx * 0.3, by = -H.h * 0.26;
    const brim = [[cx - H.w * 0.56, by + 3], [cx - H.w * 0.36, by - 5], [cx + H.w * 0.38, by - 5], [cx + H.w * 0.6, by + 3], [cx, by + 7]];
    S.paint(ctx, chaikin(brim, 2), m);
    ears();
    const crown = [];
    for (let i = 0; i <= 24; i++) { const a = Math.PI + i / 24 * Math.PI, c = Math.cos(a), s = Math.sin(a); crown.push([cx + H.w * 0.34 * Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.4), by - 3 + H.h * 0.3 * Math.sign(s) * Math.pow(Math.abs(s), 2 / 3.4)]); }
    crown.push([cx - H.w * 0.2, by - 1], [cx + H.w * 0.2, by - 1]);
    S.paint(ctx, crown, m);
    S.paint(ctx, tubePts([[cx - H.w * 0.33, by - 5], [cx + H.w * 0.33, by - 5]], 4.2, 4.2, 3), S.mat('#5e7440'), { spec: false });
  }
  function drawHelmet(ctx, S, H, faceBlock, A) {
    const r = Math.max(H.w * 0.5, H.h * 0.62), cx = H.fx * 0.2, cy = 0;
    const brass = S.mat('#dca64a'), deep = S.mat('#b07c30');
    S.paint(ctx, superPts(cx, cy + r * 0.86, r * 0.98, r * 0.3, 2.4), deep);
    S.paint(ctx, ellPts(cx, cy, r, r, 0, 56), brass, { gloss: true });
    S.paint(ctx, superPts(cx + r * 0.18, cy - r * 0.98, 4.5, 3.5, 3, { n: 24 }), deep, { spec: false });
    A.bubble = mapP(curM(ctx), cx + r * 0.18, cy - r * 1.05);
    const wx = cx + H.fx * 0.55 + r * 0.05, wy = cy + 4, wr = r * 0.64;
    ctx.save(); ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.clip();
    ctx.fillStyle = S.pal.glass; ctx.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
    faceBlock();
    ctx.fillStyle = 'rgba(150,215,235,0.2)'; ctx.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
    ctx.beginPath(); ctx.arc(wx, wy, wr * 0.78, Math.PI * 1.08, Math.PI * 1.42); stroke(ctx, 'rgba(255,255,255,0.85)', 2.4);
    ctx.restore();
    S.ring(ctx, wx, wy, wr + 2, 4.6, deep);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; S.paint(ctx, ellPts(wx + Math.cos(a) * (wr + 2), wy + Math.sin(a) * (wr + 2), 1.5, 1.5, 0, 12), brass, { plain: true, lw: 0.5 }); }
  }
  function drawSnorkel(ctx, S, H, A) {
    const x0 = -H.w * 0.4, y0 = H.h * 0.12;
    const cl = bezPts([x0, y0], [x0 - 5, y0 - H.h * 0.3], [x0 - 4, -H.h * 0.6], [x0 - 2, -H.h * 0.86], 12);
    S.paint(ctx, tubePts(cl, 5, 5, 4), S.mat('#53b8ea'), { spec: false });
    S.paint(ctx, tubePts([[x0 - 2.5, -H.h * 0.8], [x0 - 2, -H.h * 0.9]], 7, 7, 4), S.mat('#ff8a3d'), { spec: false });
    A.bubble = mapP(curM(ctx), x0 - 2, -H.h * 0.95);
  }
  function drawMask(ctx, S, H, headPts, faceBlock) {
    const sc = S.key === 'chibi' ? 1.12 : 1, ey = H.h * (S.key === 'chibi' ? 0.1 : 0.07);
    S.paint(ctx, tubePts(bezPts([-H.w * 0.5, ey - 2], [-H.w * 0.2, ey - 7], [H.w * 0.2, ey - 7], [H.w * 0.5, ey - 2], 12), 4.4, 4.4, 3), S.mat('#3b4a63'), { spec: false });
    const fx = H.fx, a = H.w * 0.31 * sc, b = H.h * 0.2 * sc;
    const outer = superPts(fx + 1, ey, a + 3.4, b + 3.2, 3.4), inner = superPts(fx + 1, ey, a, b, 3.4);
    S.paint(ctx, outer, S.mat('#ffc23d'));
    ctx.save(); spath(ctx, inner); ctx.clip();
    faceBlock();
    ctx.fillStyle = 'rgba(150,220,255,0.28)'; ctx.fillRect(fx - a - 4, ey - b - 4, a * 2 + 8, b * 2 + 8);
    ctx.beginPath(); ctx.moveTo(fx - a * 0.7, ey + b); ctx.lineTo(fx - a * 0.2, ey - b); ctx.lineTo(fx + a * 0.05, ey - b); ctx.lineTo(fx - a * 0.45, ey + b); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    ctx.restore();
    S.outline(ctx, inner, S.mat('#ffc23d'));
  }

  /* ---------------- poses ---------------- */
  function blinkOpen(t, per = 3.4, off = 0) { const u = (t + off) % per; return u < 0.16 ? 1 - Math.sin(u / 0.16 * Math.PI) : 1; }
  function twitch(t, per, off) { const u = (t + off) % per; return u < 0.3 ? Math.sin(u / 0.3 * TAU * 2) * 0.2 * (1 - u / 0.3) : 0; }

  function poseIdle(t, S, o = {}) {
    const b = Math.sin(t * 2.1);
    const P = { bob: 0, sy: 1 + b * 0.014, sx: 1 - b * 0.009, headTilt: Math.sin(t * 0.8) * 0.04, tail: Math.sin(t * 1.6),
      legs: [{ dx: -1, lift: 0 }, { dx: 2, lift: 0 }], arms: [0.55 + b * 0.03, 0.75 + b * 0.03], eye: { open: blinkOpen(t, 3.4, o.off || 0) }, earL: twitch(t, 4.3, 1.2), earR: twitch(t, 5.1, 3) };
    if (o.happy && (t % 5) > 3.4 && (t % 5) < 4.6) { P.eye = { open: 1, happy: true }; P.headTilt += 0.08; }
    if (S.bouncy) { // little hop every 2.6s
      const u = (t % 2.6) / 2.6;
      if (u < 0.12) { const v = Math.sin(u / 0.12 * Math.PI); P.sy = 1 - 0.1 * v; P.sx = 1 + 0.08 * v; }
      else if (u < 0.36) { const v = (u - 0.12) / 0.24; P.y = -Math.sin(v * Math.PI) * 11; P.sy = 1 + 0.07 * (1 - v); P.sx = 1 - 0.05 * (1 - v); P.legs = [{ dx: -2, lift: 1.5 }, { dx: 3, lift: 2 }]; P.arms = [0.9, 0.8]; P.eye = { open: 1, happy: true }; }
      else if (u < 0.46) { const v = Math.sin((u - 0.36) / 0.1 * Math.PI); P.sy = 1 - 0.12 * v; P.sx = 1 + 0.1 * v; }
    }
    return P;
  }
  function poseWalk(t, S) {
    const per = S.bouncy ? 0.62 : 0.8, ph = t / per * TAU, s = Math.sin(ph), c = Math.cos(ph), st = S.rig.stride;
    const P = { legs: [{ dx: -s * st, lift: Math.max(0, -c) * 4.5 }, { dx: s * st, lift: Math.max(0, c) * 4.5 }], bob: Math.abs(c) * 1.8,
      arms: [0.3 + s * 0.55, 0.3 - s * 0.55], lean: 0.05, headTilt: s * 0.04, tail: Math.sin(ph * 0.5) * 0.8, eye: { open: blinkOpen(t, 3.1) }, earL: 0, earR: 0 };
    if (S.bouncy) { const k = Math.abs(s); P.sy = 1 + (0.5 - k) * 0.07; P.sx = 1 - (0.5 - k) * 0.05; P.bob = Math.abs(c) * 3.2; }
    return P;
  }
  const CAST_T = 4.6;
  function poseCast(t, S) {
    const u = (t % CAST_T) / CAST_T;
    let th, lean;
    if (u < 0.16) { const v = ease(u / 0.16); th = lerp(0.75, -0.9, v); lean = lerp(0, -0.12, v); }
    else if (u < 0.235) { const v = easeOut((u - 0.16) / 0.075); th = lerp(-0.9, 1.2, v); lean = lerp(-0.12, 0.13, v); }
    else if (u < 0.5) { const v = ease((u - 0.235) / 0.265); th = lerp(1.2, 0.82, v); lean = lerp(0.13, 0.02, v); }
    else { th = 0.82 + Math.sin(t * 1.6) * 0.02; lean = 0.02; }
    const nib = u > 0.72 && u < 0.86;
    const eye = { open: u > 0.5 && !nib ? blinkOpen(t, 2.7) : 1 };
    if (nib) { eye.wide = true; eye.mouth = 'o'; th += Math.sin((u - 0.72) / 0.14 * TAU * 2) * 0.05; }
    if (u > 0.9) eye.happy = true;
    if (u < 0.235) eye.open = 1;
    const P = { lean, headTilt: -lean * 0.4 + (nib ? -0.06 : 0), tail: Math.sin(t * 2), legs: [{ dx: -3.5, lift: 0 }, { dx: 3.5, lift: 0 }], eye,
      earL: nib ? 0.18 : 0, earR: nib ? 0.18 : 0, sy: S.bouncy && u > 0.16 && u < 0.26 ? 1.05 : 1, sx: 1 };
    return { P, th, u, nib, hx: 0.36 + Math.sin(th) * 0.04, hy: -0.08 + Math.min(0, th) * 0.12 };
  }
  function poseSwim(t, S) {
    const ph = t / 1.15 * TAU, s = Math.sin(ph);
    return { rot: 1.38 + Math.sin(ph * 0.5) * 0.05, headTilt: -1.22, headDY: -S.rig.head.h * 0.22, headDX: -2, arms: [1.75 - s * 0.95, 1.75 + s * 0.95],
      legs: [{ dx: Math.sin(ph + 1) * 5, lift: 0 }, { dx: -Math.sin(ph + 1) * 5, lift: 0 }], tail: Math.sin(ph * 0.8), tailMode: 'trail',
      eye: { open: blinkOpen(t, 3.8) }, earL: -0.12, earR: -0.12 };
  }

  /* ---------------- scenes ---------------- */
  function sky(ctx, S, W, H, gy) {
    const g = ctx.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, S.pal.sky); g.addColorStop(1, S.pal.sky2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function sceneLand(ctx, S, W, H, gy, t, scroll = 0) {
    sky(ctx, S, W, H, gy);
    S.deco.call(S, ctx, 'back', W, H, gy, t, scroll);
    const pts = [];
    for (let x = -20; x <= W + 20; x += 8) pts.push([x, gy + Math.sin((x + scroll) * 0.045) * 1.6]);
    pts.push([W + 20, H + 20], [-20, H + 20]);
    if (S.key === 'clay') { const g = ctx.createLinearGradient(0, gy - 10, 0, H); g.addColorStop(0, S.pal.ground); g.addColorStop(1, S.pal.ground2); spath(ctx, pts); ctx.fillStyle = g; ctx.fill(); }
    else S.paint(ctx, pts, S.mat(S.pal.ground), { plain: true, noLine: !S.bgLine, lw: 0.6, bg: true });
    S.deco.call(S, ctx, 'land', W, H, gy, t, scroll);
  }
  function shadow(ctx, S, x, y, w) { ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.2, 0, 0, TAU); ctx.fillStyle = S.pal.shadow; ctx.fill(); }
  function waves(ctx, S, x0, x1, y, t, amp = 1.6) {
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 4) { const yy = y + Math.sin(x * 0.08 + t * 1.6) * amp; x === x0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
    return ctx;
  }
  function sceneDock(ctx, S, W, H, gy, wy, dockX, t) {
    sky(ctx, S, W, H, wy);
    S.deco.call(S, ctx, 'back', W, H, wy, t, 0);
    const g = ctx.createLinearGradient(0, wy, 0, H); g.addColorStop(0, S.pal.water0); g.addColorStop(1, S.pal.water1);
    waves(ctx, S, -4, W + 4, wy, t); ctx.lineTo(W + 4, H + 4); ctx.lineTo(-4, H + 4); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    if (S.key === 'story') { waves(ctx, S, -4, W + 4, wy, t); stroke(ctx, S.line, 1.4); }
    const wl = S.key === 'flat' ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.6)';
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const x = (i * 71 + t * 9) % (W + 40) - 20, y = wy + 10 + (i % 3) * 9; ctx.moveTo(x, y); ctx.lineTo(x + 12 + (i % 2) * 6, y); }
    stroke(ctx, S.key === 'story' ? alpha(S.line, 0.55) : wl, S.key === 'flat' ? 2.4 : 1.4);
    // dock
    const wood = S.mat(S.pal.wood);
    for (const px of [dockX * 0.25, dockX * 0.8]) S.paint(ctx, [[px - 4, gy], [px + 4, gy], [px + 4, H + 4], [px - 4, H + 4]], farMat(wood), { lw: 0.7, bg: true, noLine: !S.lw });
    S.paint(ctx, [[-10, gy], [dockX, gy], [dockX, gy + 9], [-10, gy + 9]], wood, { lw: 0.8, bg: true, noLine: !S.lw });
    ctx.beginPath(); for (let x = 18; x < dockX; x += 22) { ctx.moveTo(x, gy + 1); ctx.lineTo(x, gy + 8); } stroke(ctx, alpha(dark(wood.c, 0.4), 0.5), 1);
  }
  function sceneWater(ctx, S, W, H, t) {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, S.pal.deep0); g.addColorStop(1, S.pal.deep1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = S.key === 'flat' ? 0.16 : 0.12; ctx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) { const x = W * (0.1 + i * 0.27) + Math.sin(t * 0.3 + i) * 10; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 26, 0); ctx.lineTo(x + 70, H); ctx.lineTo(x + 30, H); ctx.fill(); }
    ctx.restore();
    S.deco.call(S, ctx, 'water', W, H, H, t, 0);
    // sand
    const sy = H * 0.86, pts = [];
    for (let x = -20; x <= W + 20; x += 10) pts.push([x, sy + Math.sin(x * 0.03) * 4]);
    pts.push([W + 20, H + 20], [-20, H + 20]);
    S.paint(ctx, pts, S.mat(S.pal.sand), { plain: true, noLine: !S.bgLine, lw: 0.6, bg: true });
    // seaweed
    const wm = S.mat(S.pal.weed);
    for (const [fx, h, ph] of [[0.07, 0.42, 0], [0.13, 0.3, 1.3], [0.9, 0.5, 2.1], [0.95, 0.34, 0.6]]) {
      const x = W * fx, y = sy + 3, L = H * h, sw = Math.sin(t * 1.1 + ph) * L * 0.18;
      S.paint(ctx, tubePts(bezPts([x, y], [x + sw * 0.3, y - L * 0.35], [x - sw * 0.4, y - L * 0.7], [x + sw, y - L], 14), 7, 3, 4), wm, { lw: 0.7, bg: true, noLine: !S.lw });
    }
    // a little fish
    const fx = ((t * 22) % (W + 80)) - 40, fy = H * 0.22 + Math.sin(t * 1.4) * 4;
    const fm = S.mat(S.key === 'flat' ? '#ff8a5b' : '#ffa86b');
    S.paint(ctx, [[fx - 10, fy], [fx - 17, fy - 5], [fx - 16, fy + 5]], fm, { lw: 0.7 });
    S.paint(ctx, ellPts(fx, fy, 10, 5.4, 0, 24), fm, { lw: 0.7 });
    dot(ctx, fx + 5, fy - 1, 1.3, '#1f2233');
  }
  function bubbles(ctx, S, pt, t, n = 5, spread = 70) {
    if (!pt) return;
    for (let k = 0; k < n; k++) {
      const age = ((t * 0.55 + k / n) % 1), x = pt[0] + Math.sin(age * 7 + k * 2) * 4 + age * 6, y = pt[1] - age * spread, r = 1.6 + age * 3 + (k % 2);
      ctx.globalAlpha = 1 - age * 0.6;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      if (S.key === 'flat') { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(); }
      else if (S.key === 'story') { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fill(); stroke(ctx, S.line, 1.1); }
      else { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill(); stroke(ctx, 'rgba(255,255,255,0.9)', 1.1); dot(ctx, x - r * 0.35, y - r * 0.35, r * 0.28, '#fff'); }
      ctx.globalAlpha = 1;
    }
  }
  function grain(ctx, W, H) {
    if (!G.grain) {
      const c = document.createElement('canvas'); c.width = c.height = 140; const g = c.getContext('2d'), id = g.createImageData(140, 140);
      for (let i = 0; i < id.data.length; i += 4) { const v = 200 + Math.random() * 55; id.data[i] = v; id.data[i + 1] = v * 0.97; id.data[i + 2] = v * 0.9; id.data[i + 3] = Math.random() < 0.5 ? 60 : 0; }
      g.putImageData(id, 0, 0); G.grain = ctx.createPattern(c, 'repeat');
    }
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.5; ctx.fillStyle = G.grain; ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  /* ---------------- panels ---------------- */
  function catAt(ctx, S, x, y, sc, P, opt) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); G.k = 0;
    const A = drawCat(ctx, S, P, opt); ctx.restore(); return A;
  }
  const scaleFor = (S, px) => px / S.rig.height;

  function castCat(ctx, S, x, gy, wy, landX, sc, t, coat) {
    const C = poseCast(t, S);
    shadow(ctx, S, x + 2 * sc, gy, 20 * sc);
    const A = catAt(ctx, S, x, gy, sc, C.P, { coat, rod: { th: C.th, hx: C.hx, hy: C.hy, len: 64 } });
    const tip = A.rodTip, u = C.u;
    let bob, sag = 0, landed = false;
    if (u < 0.21) bob = [tip[0] + Math.sin(t * 3) * 1.5 - 1, tip[1] + 14 * sc];
    else if (u < 0.42) { const v = (u - 0.21) / 0.21; bob = [lerp(tip[0], landX, easeOut(v)), lerp(tip[1], wy, v * v) - Math.sin(v * Math.PI) * 36 * sc]; sag = 4; }
    else { landed = true; bob = [landX, wy + 1 + Math.sin(t * 2.6) * 0.8 + (C.nib ? Math.max(0, Math.sin((u - 0.72) / 0.14 * TAU * 2)) * 3.5 : 0)]; sag = 18 * sc; }
    ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo((tip[0] + bob[0]) / 2, Math.max(tip[1], bob[1]) + sag, bob[0], bob[1] - 2.5);
    stroke(ctx, S.key === 'story' ? 'rgba(43,36,32,0.8)' : 'rgba(60,60,80,0.55)', S.key === 'story' ? 1.1 : 0.9);
    if (landed) {
      for (let k = 0; k < 2; k++) {
        const a = ((t * (C.nib ? 1.4 : 0.6) + k * 0.5) % 1);
        ctx.beginPath(); ctx.ellipse(landX, wy + 1.5, 4 + a * 18 * sc, (4 + a * 18 * sc) * 0.25, 0, 0, TAU);
        stroke(ctx, S.key === 'story' ? alpha(S.line, 0.6 * (1 - a)) : `rgba(255,255,255,${0.85 * (1 - a)})`, 1.2);
      }
    }
    const r = 3.6 * Math.max(0.8, sc);
    ctx.save();
    if (landed) { ctx.beginPath(); ctx.rect(bob[0] - 20, bob[1] - 30, 40, 30 + 0.6); ctx.clip(); }
    S.paint(ctx, ellPts(bob[0], bob[1] - r * 0.4, r, r * 1.1, 0, 20), S.mat('#ffffff'), { lw: 0.6, spec: false });
    ctx.save(); spath(ctx, ellPts(bob[0], bob[1] - r * 0.4, r, r * 1.1, 0, 20)); ctx.clip(); ctx.fillStyle = S.mat('#ef4a3c').c; ctx.fillRect(bob[0] - r, bob[1] - r * 2, r * 2, r * 1.5); ctx.restore();
    ctx.restore();
    if (C.nib && S.key !== 'clay') { // "!" bubble
      const hx = x + 18 * sc, hy = gy - S.rig.height * sc - 6;
      ctx.font = `bold ${Math.round(16 * Math.max(0.7, sc))}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = S.key === 'flat' ? '#ff5a3c' : S.key === 'chibi' ? '#ff5f9e' : '#d9534f';
      ctx.fillText('!', hx, hy);
    } else if (C.nib) { const hx = x + 18 * sc, hy = gy - S.rig.height * sc - 10; S.paint(ctx, superPts(hx, hy, 3, 6, 4, { n: 24 }), S.mat('#ff6b5a')); S.paint(ctx, ellPts(hx, hy + 10, 2.6, 2.6, 0, 16), S.mat('#ff6b5a')); }
  }

  const PANELS = {
    idle: { ar: 1, cap: '待机 · 眨眼 / 甩尾', ft: 1.5, draw(ctx, S, W, H, t) {
      const gy = H * 0.8, sc = scaleFor(S, H * 0.56); sceneLand(ctx, S, W, H, gy, t);
      shadow(ctx, S, W * 0.5, gy, 22 * sc); catAt(ctx, S, W * 0.5, gy, sc, poseIdle(t, S), {}); } },
    walk: { ar: 1, cap: '走路', ft: 0.2, draw(ctx, S, W, H, t) {
      const gy = H * 0.8, sc = scaleFor(S, H * 0.56), st = S.rig.stride, per = S.bouncy ? 0.62 : 0.8;
      sceneLand(ctx, S, W, H, gy, t, t * (4 * st / per) * sc);
      shadow(ctx, S, W * 0.48, gy, 22 * sc); catAt(ctx, S, W * 0.48, gy, sc, poseWalk(t, S), {}); } },
    cast: { ar: 2, cap: '抛竿钓鱼 · 蓄力 → 甩出 → 等待 → 咬钩!', ft: 2.0, draw(ctx, S, W, H, t) {
      const gy = H * 0.66, wy = gy + 14, dockX = W * 0.36, sc = scaleFor(S, H * 0.5);
      sceneDock(ctx, S, W, H, gy, wy, dockX, t);
      castCat(ctx, S, W * 0.17, gy, wy, W * 0.83, sc, t); } },
    swim: { ar: 2, cap: S => `水下游泳 · ${S.dive === 'helmet' ? '黄铜潜水头盔' : '潜水面镜 + 呼吸管'}`, ft: 0.5, draw(ctx, S, W, H, t) {
      sceneWater(ctx, S, W, H, t);
      const sc = scaleFor(S, H * 0.52), R = S.rig, bodyCy = -R.legH - R.body.h * 0.4;
      const cx = W * 0.46 + Math.sin(t * 0.5) * 8, cy = H * 0.5 + Math.sin(t * 1.1) * 4;
      const A = catAt(ctx, S, cx, cy - bodyCy * sc, sc, poseSwim(t, S), { dive: S.dive });
      bubbles(ctx, S, A.bubble, t, 5, H * 0.45); } },
    outfitA: { ar: 1, cap: S => S.key === 'flat' ? '换装 A · 渔夫帽 + 背心 + 相机' : '换装 A · 草帽 + 钓鱼背心', ft: 1.2, draw(ctx, S, W, H, t) {
      const gy = H * 0.8, sc = scaleFor(S, H * 0.52); sceneLand(ctx, S, W, H, gy, t);
      shadow(ctx, S, W * 0.5, gy, 22 * sc);
      catAt(ctx, S, W * 0.5, gy, sc, poseIdle(t, S, { happy: true, off: 1 }), { outfit: S.key === 'flat' ? { hat: 'bucket', body: 'vest', camera: true } : { hat: 'straw', body: 'vest' } }); } },
    outfitB: { ar: 1, cap: '换装 B · 毛线帽 + 条纹围巾', ft: 1.6, draw(ctx, S, W, H, t) {
      const gy = H * 0.8, sc = scaleFor(S, H * 0.52); sceneLand(ctx, S, W, H, gy, t);
      shadow(ctx, S, W * 0.5, gy, 22 * sc);
      catAt(ctx, S, W * 0.5, gy, sc, poseIdle(t + 2.5, S, { happy: true, off: 2 }), { outfit: { hat: 'knit', scarf: true } }); } },
    coats: { ar: 2.5, cap: '毛色变体', ft: 0.9, draw(ctx, S, W, H, t) {
      const gy = H * 0.84, sc = scaleFor(S, H * 0.7); sceneLand(ctx, S, W, H, gy, t);
      COATS.forEach((c, i) => { const x = W * (0.18 + i * 0.32); shadow(ctx, S, x, gy, 20 * sc); catAt(ctx, S, x, gy, sc, poseIdle(t + i * 1.3, S, { off: i }), { coat: c }); }); } },
    mini: { ar: 2.9, cap: '游戏内实际尺寸（1:1 像素）', ft: 2.2, draw(ctx, S, W, H, t) {
      const gy = H * 0.62, wy = gy + 10, dockX = W * 0.5;
      sceneDock(ctx, S, W, H, gy, wy, dockX, t);
      const s72 = scaleFor(S, 72), s64 = scaleFor(S, 60), s40 = scaleFor(S, 40);
      shadow(ctx, S, W * 0.14, gy, 18 * s72); catAt(ctx, S, W * 0.14, gy, s72, poseIdle(t, S), {});
      castCat(ctx, S, W * 0.31, gy, wy, W * 0.68, s64, t + 1.1);
      const R = S.rig, bodyCy = -R.legH - R.body.h * 0.4;
      const A = catAt(ctx, S, W * 0.88, H * 0.7 - bodyCy * s40, s40, poseSwim(t, S), { dive: S.dive });
      bubbles(ctx, S, A.bubble, t, 3, 18);
      ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      for (const [lb, x] of [['72px', W * 0.14], ['60px', W * 0.31], ['40px', W * 0.88]]) {
        ctx.beginPath(); ctx.roundRect(x - 15, H - 17, 30, 13, 6.5); ctx.fillStyle = 'rgba(255,250,240,0.85)'; ctx.fill();
        ctx.fillStyle = 'rgba(60,45,40,0.8)'; ctx.fillText(lb, x, H - 7);
      } } },
  };

  /* ---------------- page ---------------- */
  const LABELS = ['小尺寸可读性', '潜水 / 游泳', '换装适配', '接入省力度'];
  const stars = n => '<i class="on">●</i>'.repeat(n) + '<i>●</i>'.repeat(5 - n);
  const panels = [];
  function build() {
    const root = document.getElementById('cards');
    for (const S of STYLES) {
      if (ONLY && ONLY !== S.key) continue;
      const card = document.createElement('section');
      card.className = 'card s-' + S.key; card.id = S.key;
      const fig = (k, cls) => `<figure class="${cls}"><canvas data-k="${k}"></canvas><figcaption>${typeof PANELS[k].cap === 'function' ? PANELS[k].cap(S) : PANELS[k].cap}</figcaption></figure>`;
      card.innerHTML = `
        <header><span class="no">${S.no}</span><div><h2>${S.name}</h2><div class="en">${S.en}</div></div></header>
        <p class="desc">${S.desc}</p>
        <div class="sw">${S.swatch.map(c => `<span style="background:${c}"></span>`).join('')}</div>
        <div class="grid">${fig('idle', 'half')}${fig('walk', 'half')}${fig('cast', 'full')}${fig('swim', 'full')}${fig('outfitA', 'half')}${fig('outfitB', 'half')}</div>
        <h3>毛色变体</h3>
        <div class="grid">${fig('coats', 'full nocap')}</div>
        <div class="names">${COATS.map(c => `<span><b>${c.name}</b>${c.sub}</span>`).join('')}</div>
        <h3>实际尺寸预览</h3>
        <div class="grid">${fig('mini', 'full')}</div>
        <div class="eval">
          <div class="rates">${S.rate.map((n, i) => `<div><span>${LABELS[i]}</span><span class="st">${stars(n)}</span></div>`).join('')}</div>
          <div class="pc"><h4 class="pro">适合这个游戏的地方</h4><ul>${S.pros.map(x => `<li>${x}</li>`).join('')}</ul>
          <h4 class="con">要注意的地方</h4><ul>${S.cons.map(x => `<li>${x}</li>`).join('')}</ul></div>
        </div>`;
      root.appendChild(card);
      card.querySelectorAll('canvas').forEach(cv => panels.push({ cv, S, def: PANELS[cv.dataset.k], vis: true }));
    }
  }
  function layout() {
    const dpr = G.dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const p of panels) {
      const w = p.cv.clientWidth, h = Math.round(w / p.def.ar);
      p.cv.style.height = h + 'px'; p.W = w; p.H = h;
      p.cv.width = Math.round(w * dpr); p.cv.height = Math.round(h * dpr);
      p.ctx = p.cv.getContext('2d');
    }
  }
  function drawPanel(p, t) {
    const ctx = p.ctx;
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    G.base = ctx.getTransform().inverse();
    G.t = t; G.boil = Math.floor(t * 5);
    ctx.clearRect(0, 0, p.W, p.H);
    p.def.draw(ctx, p.S, p.W, p.H, t);
    if (p.S.key === 'story') grain(ctx, p.W, p.H);
  }
  let paused = false, lastMs = -1e9;
  function loop(ms) {
    if (!paused && ms - lastMs > 30) { lastMs = ms; const t = ms / 1000; for (const p of panels) if (p.vis) drawPanel(p, t); } // ~30 fps cap
    requestAnimationFrame(loop);
  }
  function start() {
    build(); layout();
    if (FREEZE) { for (const p of panels) drawPanel(p, p.def.ft + Number(QS.get('freeze') || 0)); window.__ready = true; return; }
    const io = new IntersectionObserver(es => { for (const e of es) { const p = panels.find(q => q.cv === e.target); if (p) p.vis = e.isIntersecting; } }, { rootMargin: '80px' });
    panels.forEach(p => io.observe(p.cv));
    window.addEventListener('resize', () => { layout(); });
    const btn = document.getElementById('pause');
    if (btn) btn.onclick = () => { paused = !paused; btn.textContent = paused ? '▶ 播放动画' : '❚❚ 暂停动画'; };
    requestAnimationFrame(loop);
    window.__ready = true;
  }
  window.CatProto = { STYLES, COATS, drawCat, poseIdle };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
