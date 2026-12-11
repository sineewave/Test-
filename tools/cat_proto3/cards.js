'use strict';
// Round-3 cards: every card is exactly one phone screen (390 × 844 CSS px).
// URL: index.html?v=4A|4B|4C|cmp&card=hero|expr|act|wear|game&shot=1&t=1.3
(() => {
  const { TAU, clamp, lerp, rng, brush, line, ink, fill, oval, cr, mix, rgba } = K;
  const Q = new URLSearchParams(location.search);
  const VAR = Cat3.VARIANTS;

  const INFO = {
    '4A': { title: '经典红斗篷', en: 'CLASSIC · RED CLOAK', line: '原版打磨：<b>半眯眼 + 暖色高光</b>，斗篷褶子和提灯光更讲究。', sw: ['#ad4738', '#7c2d27', '#f2dfbb', '#fbf6ec', '#22171d', '#ffe08a'] },
    '4B': { title: '雨夜蓝斗篷·小渔夫', en: 'OILSKIN · LITTLE ANGLER', line: '油布斗篷 + <b>雨帽帽檐</b> + 小鱼挂坠，一看就是钓鱼的猫。', sw: ['#1f5768', '#133846', '#e7b84a', '#fbf6ec', '#14191f', '#ffe39a'] },
    '4C': { title: '圆润软萌版', en: 'SOFT · ROUND & CUDDLY', line: '<b>大头圆脸</b>、暖棕细线、更多腮红，和水彩鱼最搭。', sw: ['#d8665a', '#b14d48', '#fff0d8', '#fbf6ec', '#5a3a2f', '#ffe7a0'] },
  };
  const CARDS = [['hero', '主视觉'], ['expr', '表情'], ['act', '动作'], ['wear', '换装'], ['game', '游戏内']];

  /* ---------------------------------------------------------- panel backgrounds */
  const bgCache = new Map();
  function cached(key, w, h, dpr, paint) {
    const k = key + w + 'x' + h + '@' + dpr; let c = bgCache.get(k);
    if (!c) { c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); paint(g, w, h); bgCache.set(k, c); }
    return c;
  }
  function wash(g, w, h, cols, n, seed, a = 0.18) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, rad = (0.15 + r() * 0.35) * Math.max(w, h);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); const c = cols[i % cols.length];
      gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.7, rgba(c, a * 0.4)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  }
  function grainOver(g, w, h, a) { g.save(); g.globalAlpha = a; g.fillStyle = K.grain(g); g.fillRect(0, 0, w, h); g.restore(); }
  function vgrad(g, w, h, stops) { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([u, c]) => gr.addColorStop(u, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }

  const PAL = {
    '4A': { sky: [[0, '#172d47'], [0.6, '#29475f'], [1, '#3b5b69']], blobs: ['#5fb3c4', '#ffb86b', '#2a4f6b'], water: '#2d5a6c', glint: 'rgba(168,224,227,0.25)', wood: '#5b4232', ground: '#3f5d68', inkBg: '#0f1d2b', under: [[0, '#2b6c72'], [1, '#10364a']], bust: [[0, '#1f3a55'], [1, '#33536a']], stars: 'rgba(255,240,200,0.8)' },
    '4B': { sky: [[0, '#0d2230'], [0.6, '#173a48'], [1, '#22505c']], blobs: ['#3f8f9f', '#f0c04e', '#123544'], water: '#1d4a57', glint: 'rgba(160,220,230,0.28)', wood: '#4a3a30', ground: '#2c4d55', inkBg: '#08141b', under: [[0, '#1f5f6c'], [1, '#0b2a38']], bust: [[0, '#143241'], [1, '#22505c']], rain: true },
    '4C': { sky: [[0, '#7f86b8'], [0.55, '#d9a6b6'], [1, '#f2cfb6']], blobs: ['#ffd9c0', '#b9b2e0', '#ffe6a8', '#f5b5c0'], water: '#8fb5cc', glint: 'rgba(255,255,255,0.45)', wood: '#a7785c', ground: '#b9c79c', inkBg: '#6b4a3c', under: [[0, '#8fd0c8'], [1, '#3f8f95']], bust: [[0, '#f4d7c9'], [1, '#e6b9b9']], soft: true },
  };

  function paint(g, w, h, vid, kind) {
    const p = PAL[vid], ground = h * 0.86;
    if (kind === 'under') {
      vgrad(g, w, h, p.under); wash(g, w, h, ['#5fb3c4', '#1d4e6e', '#86c07a', '#c9f0e4'], 7, 14, p.soft ? 0.28 : 0.2);
      g.globalAlpha = p.soft ? 0.18 : 0.12; g.fillStyle = '#e8f6f6'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(w * (0.1 + i * 0.25), 0); g.lineTo(w * (0.18 + i * 0.25), 0); g.lineTo(w * (0.05 + i * 0.25), h); g.lineTo(w * (-0.04 + i * 0.25), h); g.fill(); } g.globalAlpha = 1;
      for (let i = 0; i < 6; i++) { const x = w * (0.06 + i * 0.18), b = h; brush(g, x, b, x + 8, b - h * 0.2, x - 3, b - h * (0.28 + (i % 2) * 0.12), 6, rgba(p.soft ? '#2f6f6a' : '#0d2a30', 0.55)); }
      g.fillStyle = rgba(p.soft ? '#e8d8b5' : '#1a3a40', 0.7); g.beginPath(); g.ellipse(w * 0.5, h + 8, w * 0.8, 24, 0, 0, TAU); g.fill();
      grainOver(g, w, h, p.soft ? 0.12 : 0.25); return;
    }
    if (kind === 'bust') {
      vgrad(g, w, h, p.bust); wash(g, w, h, p.blobs, 4, 9, p.soft ? 0.3 : 0.16);
      grainOver(g, w, h, p.soft ? 0.12 : 0.3); return;
    }
    vgrad(g, w, h, p.sky); wash(g, w, h, p.blobs, 6, 4, p.soft ? 0.32 : 0.15);
    if (!p.soft) { const r = rng(3); g.fillStyle = p.stars || 'rgba(220,240,255,0.35)'; for (let i = 0; i < (p.rain ? 8 : 34); i++) { const x = r() * w, y = r() * h * 0.5, s = r() * 1.2 + 0.4; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); } }
    else { const r = rng(5); for (let i = 0; i < 10; i++) { const x = r() * w, y = r() * h * 0.6, s = 6 + r() * 14; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(255,250,235,0.5)'); gr.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); } }
    if (kind === 'hero') {
      if (vid === '4A') { g.fillStyle = '#f6e7c3'; g.beginPath(); g.arc(w * 0.8, h * 0.14, w * 0.075, 0, TAU); g.fill(); g.fillStyle = '#1b3350'; g.beginPath(); g.arc(w * 0.8 + w * 0.032, h * 0.133, w * 0.07, 0, TAU); g.fill(); }
      if (vid === '4B') { // distant lighthouse in the rain
        const lx = w * 0.84, ly = h * 0.6; g.fillStyle = '#0b1d26'; g.beginPath(); g.moveTo(lx - 9, ly); g.lineTo(lx - 5, ly - 64); g.lineTo(lx + 5, ly - 64); g.lineTo(lx + 9, ly); g.fill();
        g.fillStyle = '#0b1d26'; g.fillRect(lx - 7, ly - 72, 14, 9); const gr = g.createRadialGradient(lx, ly - 68, 0, lx, ly - 68, 60); gr.addColorStop(0, 'rgba(255,220,140,0.75)'); gr.addColorStop(0.15, 'rgba(255,220,140,0.25)'); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.beginPath(); g.arc(lx, ly - 68, 60, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,224,150,0.12)'; g.beginPath(); g.moveTo(lx, ly - 68); g.lineTo(lx - w * 0.9, ly - 120); g.lineTo(lx - w * 0.9, ly - 60); g.fill();
        g.fillStyle = '#10262f'; g.beginPath(); g.moveTo(w * 0.62, ly); g.quadraticCurveTo(w * 0.8, ly - 14, w, ly - 8); g.lineTo(w, ly + 4); g.lineTo(w * 0.62, ly + 4); g.fill();
      }
      if (vid === '4C') { g.fillStyle = 'rgba(255,246,228,0.85)'; g.beginPath(); g.arc(w * 0.78, h * 0.15, w * 0.07, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,0.5)'; for (const [cx, cy, s] of [[0.2, 0.18, 1], [0.6, 0.28, 0.7]]) { g.beginPath(); g.ellipse(w * cx, h * cy, 34 * s, 10 * s, 0, 0, TAU); g.ellipse(w * cx + 18 * s, h * cy - 7 * s, 18 * s, 10 * s, 0, 0, TAU); g.fill(); } }
    }
    if (kind === 'dock' || kind === 'hero') {
      const wy = kind === 'hero' ? ground - 6 : h * 0.66;
      const wg = g.createLinearGradient(0, wy, 0, h); wg.addColorStop(0, p.water); wg.addColorStop(1, mix(p.water, '#000000', p.soft ? 0.15 : 0.35)); g.fillStyle = wg; g.fillRect(0, wy, w, h - wy);
      g.fillStyle = p.glint; for (let i = 0; i < 12; i++) { const x = (i * 97) % w, y = wy + 6 + (i * 13) % (h - wy - 6); g.fillRect(x, y, 18 + (i % 3) * 8, 1.5); }
      brush(g, 0, wy, w * 0.5, wy - 1, w, wy, 2, rgba(p.inkBg, 0.7), { taper: 0.2 });
      const dw = kind === 'hero' ? w * 0.66 : w * 0.46, dy = kind === 'hero' ? ground - 2 : h * 0.6, dh = kind === 'hero' ? 8 : h * 0.05;
      g.fillStyle = p.wood; g.fillRect(0, dy, dw, dh);
      for (let x = 0; x < dw; x += 26) line(g, [[x, dy], [x, dy + dh]], 1, 'rgba(20,10,10,0.35)');
      g.fillStyle = mix(p.wood, '#000000', 0.2); g.fillRect(dw * 0.12, dy + dh, 7, h); g.fillRect(dw * 0.82, dy + dh, 7, h);
      ink(g, [[0, dy], [dw, dy]], 2.4, { col: p.inkBg, light: false, taper: 0.3 });
    } else {
      g.fillStyle = p.ground; g.beginPath(); g.moveTo(0, ground); for (let x = 0; x <= w; x += 20) g.lineTo(x, ground + Math.sin(x * 0.05) * 1.5); g.lineTo(w, h); g.lineTo(0, h); g.fill();
      brush(g, w * 0.04, ground, w * 0.5, ground - 2, w * 0.96, ground, 2.2, rgba(p.inkBg, p.soft ? 0.35 : 0.8), { taper: 0.5 });
      for (let i = 0; i < 5; i++) { const x = w * (0.08 + i * 0.2); brush(g, x, ground, x - 2, ground - 6, x - 4, ground - 10, 1.4, rgba(p.inkBg, p.soft ? 0.35 : 0.7)); brush(g, x + 3, ground, x + 4, ground - 5, x + 7, ground - 8, 1.2, rgba(p.inkBg, p.soft ? 0.35 : 0.7)); }
    }
    if (p.rain) { g.save(); g.strokeStyle = 'rgba(190,225,235,0.22)'; g.lineWidth = 1; const r = rng(77); for (let i = 0; i < 70; i++) { const x = r() * w * 1.2, y = r() * h, l = 8 + r() * 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.25, y + l); g.stroke(); } g.restore(); }
    grainOver(g, w, h, p.soft ? 0.12 : 0.32);
  }
  function panel(ctx, w, h, vid, kind, dpr) { ctx.drawImage(cached(vid + kind, w, h, dpr, (g, W, H) => paint(g, W, H, vid, kind)), 0, 0, w, h); }
  function rainFx(ctx, w, h, t, a = 1) { ctx.save(); ctx.strokeStyle = `rgba(200,235,245,${0.32 * a})`; ctx.lineWidth = 1.1; const r = rng(9); for (let i = 0; i < 40; i++) { const x0 = r() * w * 1.2, sp = 380 + r() * 200, y = ((r() * h + t * sp) % (h + 40)) - 20, x = x0 - y * 0.25, l = 10 + r() * 10; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.25, y + l); ctx.stroke(); } ctx.restore(); }
  function fireflies(ctx, w, h, t, n = 7, col = '255,226,140') { for (let i = 0; i < n; i++) { const a = t * 0.6 + i * 1.7, x = w * (0.08 + (i * 0.137) % 0.86) + Math.sin(a) * 10, y = h * (0.2 + (i * 0.11) % 0.45) + Math.cos(a * 1.3) * 8; const g = ctx.createRadialGradient(x, y, 0, x, y, 8); g.addColorStop(0, `rgba(${col},${0.5 + 0.3 * Math.sin(t * 3 + i)})`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill(); } }
  function petals(ctx, w, h, t) { for (let i = 0; i < 9; i++) { const u = ((t * 0.07 + i * 0.137) % 1), x = w * ((i * 0.23) % 1) + Math.sin(t + i) * 14 - u * 40, y = u * h * 0.85; ctx.save(); ctx.translate(x, y); ctx.rotate(t + i); ctx.fillStyle = i % 2 ? 'rgba(255,190,200,0.8)' : 'rgba(255,226,214,0.85)'; ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); } }
  function ambient(ctx, w, h, t, vid) { if (vid === '4B') rainFx(ctx, w, h, t); else if (vid === '4C') petals(ctx, w, h, t); else fireflies(ctx, w, h, t); }

  /* ---------------------------------------------------------- canvases + loop */
  const items = []; let paused = !!Q.get('t'); const T0 = (+Q.get('t') || 0);
  function cv(parent, w, h, draw, cap) {
    const f = document.createElement('figure'); parent.appendChild(f);
    const c = document.createElement('canvas'); c.style.width = w + 'px'; c.style.height = h + 'px'; f.appendChild(c);
    if (cap) { const fc = document.createElement('figcaption'); fc.innerHTML = cap; f.appendChild(fc); }
    items.push({ c, w, h, draw }); return c;
  }
  function el(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; }
  function frame(now) {
    const t = paused ? T0 : now / 1000, dpr = Math.min(devicePixelRatio || 1, 2);
    for (const it of items) {
      if (paused && it.done) continue;
      if (it.dpr !== dpr) { it.c.width = Math.round(it.w * dpr); it.c.height = Math.round(it.h * dpr); it.dpr = dpr; }
      const ctx = it.c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, it.w, it.h);
      try { it.done = it.draw(ctx, it.w, it.h, t, dpr) !== false; } catch (e) { console.error(e); it.err = e; it.done = true; }
    }
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------- helpers */
  const D = (ctx, x, y, o) => Cat3.draw(ctx, x, y, o);
  /** Size such that the head radius on screen = r px. */
  const sizeForHead = (vid, r) => r / (22 * VAR[vid].headK) * VAR[vid].refH;
  function bust(ctx, w, h, t, dpr, vid, expr, opts = {}) {
    panel(ctx, w, h, vid, 'bust', dpr);
    const V = VAR[vid], size = sizeForHead(vid, w * (opts.k || 0.36)), s = size / V.refH;
    D(ctx, w * 0.47, h * (opts.cy || 0.5) - V.headY * s, Object.assign({ v: vid, size, pose: 'idle', expr, t, noBlink: true, glow: false }, opts.o || {}));
  }
  const imgs = {};
  function img(key) { if (!imgs[key]) { const im = new Image(); im.src = '../cat_proto2/bg/' + key + '.jpg'; imgs[key] = im; } return imgs[key]; }

  /** One phone-scale crop of a real game screen (original cat hidden) with our cat at the game's spot. */
  function gameCrop(vid, scene, cw, ch, k, label) {
    return (ctx, w, h, t) => {
      const key = 'phone_' + scene, M = BG_META[key], im = img(key);
      const cx = scene === 'fishing' ? M.sx + 26 : M.sx, cy = scene === 'home' ? M.sy - 80 : scene === 'fishing' ? M.sy - 40 : M.sy;
      const x0 = clamp(Math.round(cx - cw / 2), 0, M.w - cw), y0 = clamp(Math.round(cy - ch / 2), 0, M.h - ch);
      if (!(im.complete && im.naturalWidth)) { ctx.fillStyle = '#12344f'; ctx.fillRect(0, 0, w, h); return false; }
      const q = im.naturalWidth / M.w; ctx.drawImage(im, x0 * q, y0 * q, cw * q, ch * q, 0, 0, w, h);
      const H = 64 * M.px * 1.0 * k; // game scale 1 = 64 px sitting cat
      ctx.save(); ctx.translate(-x0, -y0);
      if (scene === 'dive') D(ctx, M.sx, M.sy, { v: vid, size: H * 1.1, pose: 'swim', t });
      else if (scene === 'fishing') { const s = H / VAR[vid].refH; D(ctx, M.gx - 13 * s, M.sy, { v: vid, size: H, pose: 'hold', grip: { x: M.gx, y: M.gy }, t }); }
      else D(ctx, M.sx, M.sy, { v: vid, size: H, pose: 'idle', t, facing: -1 });
      ctx.restore();
      ctx.save(); ctx.fillStyle = 'rgba(5,15,25,0.72)'; ctx.beginPath(); ctx.roundRect(6, h - 28, w - 12, 22, 8); ctx.fill(); ctx.fillStyle = '#eef7f7'; ctx.font = '600 13px "WenQuanYi Zen Hei", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label + ' · ' + Math.round(H) + 'px', w / 2, h - 12.5); ctx.restore();
      return true;
    };
  }

  /* ---------------------------------------------------------- cards */
  function header(card, vid, sub) {
    const I = INFO[vid];
    el('div', 'hd', `<span class="tag">${vid}</span><h1>${I.title}<small>${sub || I.en}</small></h1>`, card);
  }
  const BUILD = {
    hero(card, vid) {
      const I = INFO[vid];
      header(card, vid);
      el('p', 'sub', I.line, card);
      cv(card, 358, 660, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, vid, 'hero', dpr); ambient(ctx, w, h, t, vid);
        const gy = h * 0.86 - 4;
        // logbook on the dock
        ctx.save(); ctx.translate(w * 0.8, gy - 2); ctx.rotate(-0.05); const s = 0.9; ctx.scale(s, s);
        const pc = vid === '4C' ? '#5a3a2f' : '#22171d';
        for (const pg of [[[-46, 0], [-2, 4], [-2, -26], [-44, -30]], [[2, 4], [46, 0], [44, -30], [2, -26]]]) { fill(ctx, pg, '#f3e6c8'); ink(ctx, pg, 2.2, { closed: true, col: pc }); }
        fill(ctx, [[-48, 2], [48, 2], [48, 6], [-48, 6]], '#2c4064');
        for (let i = 0; i < 4; i++) line(ctx, [[-38, -22 + i * 6], [-10, -20 + i * 6]], 1.2, 'rgba(36,26,34,0.45)');
        ctx.save(); ctx.translate(24, -14); ctx.rotate(-0.2); fill(ctx, oval(0, 0, 12, 7, 0, 20), 'rgba(200,70,60,0.85)'); fill(ctx, [[10, 0], [18, -6], [18, 6]], 'rgba(200,70,60,0.85)'); fill(ctx, oval(-5, -1.5, 1.6, 1.6, 0, 8), '#f3e6c8'); ctx.restore();
        ctx.restore();
        // lantern reflection in the water
        ctx.save(); ctx.globalAlpha = 0.5; for (let i = 0; i < 5; i++) { const y = gy + 16 + i * 7, wv = Math.sin(t * 2 + i) * 4; ctx.fillStyle = 'rgba(255,210,120,0.6)'; ctx.fillRect(w * 0.2 + wv - (10 - i), y, 2 * (10 - i) + 4, 2); } ctx.restore();
        D(ctx, w * 0.51, gy + 2, { v: vid, size: h * (vid === '4C' ? 0.66 : 0.74), pose: 'idle', t, yaw: 0.22 });
        if (vid === '4B') rainFx(ctx, w, h, t + 3, 0.6);
      });
      el('div', 'sw', I.sw.map(c => `<span style="background:${c}"></span>`).join('') + '<i>主色</i>', card);
    },
    expr(card, vid) {
      header(card, vid, '表情 · 6 种');
      const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = '1fr 1fr'; g.style.marginTop = '8px'; g.style.rowGap = '4px';
      for (const [k, lab] of [['happy', '开心'], ['surprise', '惊讶 <em>咬钩了！</em>'], ['serious', '认真 <em>拉鱼</em>'], ['sleepy', '困'], ['sad', '委屈'], ['smug', '得意']])
        cv(g, 175, 218, (ctx, w, h, t, dpr) => bust(ctx, w, h, t, dpr, vid, k, { k: 0.33, cy: 0.5 }), lab);
    },
    act(card, vid) {
      header(card, vid, '动作 · 抛竿 / 拉鱼 / 潜水 / 庆祝');
      const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = '1fr 1fr'; g.style.marginTop = '10px'; g.style.rowGap = '6px';
      const W = 175, H = 330, V = VAR[vid];
      cv(g, W, H, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, vid, 'dock', dpr); if (vid === '4B') rainFx(ctx, w, h, t, 0.5);
        const size = 160, s = size / V.refH, cx = w * 0.36, cy = h * 0.62;
        // swoosh of the rod swinging forward
        ctx.save(); ctx.strokeStyle = 'rgba(255,250,235,0.55)'; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) { ctx.lineWidth = 2.2 - i * 0.5; ctx.beginPath(); ctx.arc(cx + 14 * s, cy - 40 * s, (60 + i * 9) * s, -1.75 + i * 0.06, -0.75 + i * 0.04); ctx.stroke(); }
        ctx.restore();
        D(ctx, cx, cy, { v: vid, size, pose: 'cast', castU: 0.47, rodLen: 54, castX: (w * 0.97 - cx) / s, t, expr: 'focus', yaw: 0.2 });
      }, '抛竿');
      cv(g, W, H, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, vid, 'dock', dpr); if (vid === '4B') rainFx(ctx, w, h, t, 0.5);
        const ex = w * 0.86, ey = h * 0.8;
        // splash + fish shadow where the line enters
        ctx.save(); ctx.fillStyle = 'rgba(10,20,30,0.35)'; ctx.beginPath(); ctx.ellipse(ex - 6, ey + 14, 22, 7, -0.3, 0, TAU); ctx.fill(); ctx.restore();
        for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.36 + Math.sin(t * 9 + i) * 0.06, l = 12 + (i % 3) * 5; brush(ctx, ex + Math.cos(a) * 4, ey + Math.sin(a) * 2, ex + Math.cos(a) * l * 0.6, ey + Math.sin(a) * l * 0.7, ex + Math.cos(a) * l, ey + Math.sin(a) * l, 2.4, 'rgba(235,250,255,0.9)'); }
        ctx.strokeStyle = 'rgba(235,250,255,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(ex, ey + 2, 16, 4, 0, 0, TAU); ctx.stroke();
        D(ctx, w * 0.42, h * 0.6, { v: vid, size: 160, pose: 'reel', t, lineEnd: { x: ex, y: ey }, yaw: 0.2 });
      }, '拉鱼搏斗');
      cv(g, W, H, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, vid, 'under', dpr);
        for (let i = 0; i < 3; i++) { const x = w * (0.3 + i * 0.25), y = h * (0.2 + i * 0.22); ctx.fillStyle = 'rgba(10,40,50,0.25)'; ctx.beginPath(); ctx.ellipse(x, y, 9, 3.5, 0, 0, TAU); ctx.fill(); }
        D(ctx, w * 0.42, h * 0.5, { v: vid, size: 190, pose: 'swim', t, expr: 'drowsy' });
      }, '潜水 <em>提灯装在头盔上</em>');
      cv(g, W, H, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, vid, 'stand', dpr); ambient(ctx, w, h, t, vid);
        D(ctx, w * 0.52, h * 0.9, { v: vid, size: 168, pose: 'celebrate', hopU: 0.5, t, yaw: 0.15 });
      }, '举鱼庆祝');
    },
    wear(card, vid) {
      header(card, vid, '换装 2 套 · 毛色 3 种');
      const V = VAR[vid];
      el('div', 'lab', '换装 <em>帽子槽 + 斗篷配色</em>', card);
      const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = '1fr 1fr';
      for (const i of [1, 2]) cv(g, 175, 318, (ctx, w, h, t, dpr) => { panel(ctx, w, h, vid, 'stand', dpr); D(ctx, w * 0.52, h * 0.9, { v: vid, size: h * (vid === '4C' ? 0.74 : 0.8), pose: 'idle', outfit: i, t: t + i, yaw: 0.2 }); }, `${V.outfits[i].name}<br><em>${V.outfits[i].note}</em>`);
      el('div', 'lab', '毛色', card);
      const g2 = el('div', 'grid', null, card); g2.style.gridTemplateColumns = '1fr 1fr 1fr';
      Cat3.COATS.slice(0, 3).forEach((c, i) => cv(g2, 114, 262, (ctx, w, h, t, dpr) => { panel(ctx, w, h, vid, 'bust', dpr); D(ctx, w * 0.56, h * 0.93, { v: vid, size: h * 0.86, pose: 'idle', coat: i, t: t + i * 1.3, yaw: 0.2 }); }, `${c.name} <em>${c.note}</em>`));
    },
    game(card, vid) {
      header(card, vid, '放进游戏 · 手机真实大小');
      const rows = [[1, '现在的大小 <em>1:1，和游戏里一样</em>'], [1.4, '放大 1.4 倍 <em>推荐</em>']];
      for (const [k, lab] of rows) {
        el('div', 'lab', lab, card);
        const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = '1fr 1fr 1fr'; g.style.gap = '6px';
        for (const [sc, n] of [['home', '家'], ['fishing', '码头'], ['dive', '潜水']]) cv(g, 115, 312, gameCrop(vid, sc, 115, 312, k, n));
      }
    },
  };

  function buildCompare(card) {
    el('div', 'hd', `<span class="tag">对比</span><h1>4A · 4B · 4C<small>同一只团子，三种画法</small></h1>`, card);
    const vids = ['4A', '4B', '4C'];
    const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = '1fr 1fr 1fr'; g.style.gap = '6px'; g.style.marginTop = '10px';
    vids.forEach(v => cv(g, 115, 336, (ctx, w, h, t, dpr) => { panel(ctx, w, h, v, 'hero', dpr); D(ctx, w * (v === '4C' ? 0.52 : 0.58), h * 0.86 - 2, { v, size: h * (v === '4C' ? 0.56 : 0.68), pose: 'idle', t, yaw: 0.2 }); }, `${v} <em>${INFO[v].title.split('·')[0]}</em>`));
    el('div', 'lab', '脸', card);
    const g2 = el('div', 'grid', null, card); g2.style.gridTemplateColumns = '1fr 1fr 1fr'; g2.style.gap = '6px';
    vids.forEach(v => cv(g2, 115, 160, (ctx, w, h, t, dpr) => bust(ctx, w, h, t, dpr, v, 'drowsy', { k: 0.37, cy: 0.52 })));
    el('div', 'lab', '游戏里 <em>放大 1.4 倍后 ≈ 60px</em>', card);
    cv(card, 358, 150, (ctx, w, h, t) => {
      const key = 'phone_home', M = BG_META[key], im = img(key);
      if (!(im.complete && im.naturalWidth)) return false;
      const q = im.naturalWidth / M.w; ctx.drawImage(im, 16 * q, 566 * q, 358 * q, 150 * q, 0, 0, w, h);
      vids.forEach((v, i) => { const x = 66 + i * 113; D(ctx, x, 114, { v, size: 64 * M.px * 1.4, pose: 'idle', t: t + i, facing: 1 }); ctx.fillStyle = 'rgba(5,15,25,0.72)'; ctx.beginPath(); ctx.roundRect(x - 18, 120, 36, 20, 7); ctx.fill(); ctx.fillStyle = '#eef7f7'; ctx.font = '700 13px "WenQuanYi Zen Hei", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(v, x, 135); });
      return true;
    });
  }

  /* ---------------------------------------------------------- 4B body (bare cat under the cloak) */
  const BODY_CARDS = [['turn', '转身'], ['layers', '穿衣顺序'], ['poses', '动作'], ['coats', '毛色'], ['outfits', '换装']];
  const DB = (ctx, x, y, o) => Cat3.drawBare(ctx, x, y, Object.assign({ v: '4B' }, o));
  const V4B = VAR['4B'];
  function bodyHeader(card, sub) { el('div', 'hd', `<span class="tag">4B</span><h1>不穿斗篷的团子<small>${sub}</small></h1>`, card); }
  function grid(card, cols, gap = 8, mt = 10) { const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = cols; g.style.gap = gap + 'px'; g.style.rowGap = '4px'; g.style.marginTop = mt + 'px'; return g; }
  function tag(ctx, x, y, text, ax = 'left') { ctx.save(); ctx.font = '700 13px "WenQuanYi Zen Hei", sans-serif'; const w = ctx.measureText(text).width + 14; const x0 = ax === 'left' ? x : x - w; ctx.fillStyle = 'rgba(5,15,25,0.78)'; ctx.beginPath(); ctx.roundRect(x0, y - 11, w, 22, 8); ctx.fill(); ctx.fillStyle = '#f0c04e'; ctx.fillText(text, x0 + 7, y + 5); ctx.restore(); }
  function pointer(ctx, x0, y0, x1, y1) { ctx.save(); ctx.strokeStyle = 'rgba(240,192,78,0.9)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#f0c04e'; ctx.beginPath(); ctx.arc(x1, y1, 2.6, 0, TAU); ctx.fill(); ctx.restore(); }
  const BODY = {
    turn(card) {
      bodyHeader(card, '四面转身 · 头 : 身 ≈ 1 : 1.2');
      const g = grid(card, '1fr 1fr');
      const W = 175, H = 334, size = 250, s = size / V4B.refH;
      const views = [['front', '正面', 'wave'], ['34', '3/4', 'idle'], ['side', '侧面', 'idle'], ['back', '背面', 'idle']];
      for (const [view, lab, pose] of views) cv(g, W, H, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, '4B', 'bust', dpr);
        const gx = w * (view === 'side' ? 0.5 : 0.52), gy = h * 0.93;
        DB(ctx, gx, gy, { size, view, pose, t, expr: view === 'front' ? 'happy' : 'drowsy' });
        if (view === 'front') {
          const top = gy - V4B.refH * s, chin = gy + (V4B.headY + 18) * s;
          ctx.save(); ctx.strokeStyle = 'rgba(240,192,78,0.85)'; ctx.lineWidth = 1.5;
          for (const yy of [top, chin, gy]) { ctx.beginPath(); ctx.moveTo(8, yy); ctx.lineTo(20, yy); ctx.stroke(); }
          ctx.beginPath(); ctx.moveTo(14, top); ctx.lineTo(14, gy); ctx.stroke(); ctx.restore();
          ctx.save(); ctx.font = '700 14px "WenQuanYi Zen Hei", sans-serif'; ctx.fillStyle = '#f0c04e'; ctx.fillText('头', 18, (top + chin) / 2 + 5); ctx.fillText('身', 18, (chin + gy) / 2 + 5); ctx.restore();
          pointer(ctx, w - 58, h * 0.12, w * 0.5 + 27 * s, gy - 66 * s); tag(ctx, w - 6, h * 0.1, '肉球', 'right');
        }
        if (view === '34') { pointer(ctx, w - 66, h * 0.49, w * 0.52 + 6 * s, gy - 40 * s); tag(ctx, w - 6, h * 0.47, '白肚兜', 'right'); pointer(ctx, 62, h * 0.35, w * 0.52 + 2 * s, gy - 55 * s); tag(ctx, 6, h * 0.33, '项圈小鱼'); }
        if (view === 'side') { pointer(ctx, 60, h * 0.42, w * 0.5 - 38 * s, gy - 46 * s); tag(ctx, 6, h * 0.4, '尾尖卷钩'); }
      }, lab);
    },
    layers(card) {
      bodyHeader(card, '一层层穿上 → 4B 默认造型');
      const g = grid(card, '1fr 1fr');
      const W = 175, H = 334, size = 236;
      const steps = [['① 光身子', o => DB(o.ctx, o.x, o.y, { size, pose: 'idle', t: o.t })],
        ['② + 挎包', o => DB(o.ctx, o.x, o.y, { size, pose: 'idle', t: o.t, satchel: true })],
        ['③ + 斗篷 · 雨帽', o => D(o.ctx, o.x, o.y, { v: '4B', size, pose: 'idle', t: o.t, noLantern: true })],
        ['④ + 提灯 = 4B', o => D(o.ctx, o.x, o.y, { v: '4B', size, pose: 'idle', t: o.t })]];
      steps.forEach(([lab, fn], i) => cv(g, W, H, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', i === 3 ? 'stand' : 'bust', dpr); if (i === 3) rainFx(ctx, w, h, t, 0.5); fn({ ctx, x: w * 0.55, y: h * 0.92, t }); }, lab));
    },
    poses(card) {
      bodyHeader(card, '动作 · 看身体怎么动');
      const g = grid(card, '1fr 1fr');
      const W = 175, H = 334, s = 200 / V4B.refH;
      cv(g, W, H, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', 'stand', dpr); DB(ctx, w * 0.52, h * 0.88, { size: 210, pose: 'sit', t, view: 'front', expr: 'drowsy' }); }, '坐着待机');
      cv(g, W, H, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', 'stand', dpr); DB(ctx, w * 0.5, h * 0.88, { size: 200, pose: 'walk', t: t + 0.17, view: 'side', expr: 'drowsy' }); }, '走路');
      cv(g, W, H, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', 'dock', dpr); const cx = w * 0.36, cy = h * 0.62, ss = 160 / V4B.refH; DB(ctx, cx, cy, { size: 160, pose: 'cast', castU: 0.47, rodLen: 54, castX: (w * 0.97 - cx) / ss, t, expr: 'focus' }); }, '抛竿');
      cv(g, W, H, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', 'under', dpr); DB(ctx, w * 0.4, h * 0.52, { size: 200, pose: 'swim', t }); }, '游泳 <em>潜水镜</em>');
      void s;
    },
    coats(card) {
      bodyHeader(card, '底色毛色 · 4 选 1');
      const g = grid(card, '1fr 1fr');
      [[0, '纯白', '团子 · 默认'], [3, '橘色虎斑', '橘子'], [2, '奶牛', '墨点 · 黑白'], [1, '三花', '花卷']].forEach(([c, lab, note], i) =>
        cv(g, 175, 334, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', 'bust', dpr); DB(ctx, w * 0.52, h * 0.93, { size: 250, pose: 'idle', coat: c, t: t + i * 0.9, view: '34' }); }, `${lab} <em>${note}</em>`));
    },
    outfits(card) {
      bodyHeader(card, '不穿斗篷，换别的衣服');
      const g = grid(card, '1fr 1fr');
      for (const k of ['rain', 'knit']) cv(g, 175, 318, (ctx, w, h, t, dpr) => { panel(ctx, w, h, '4B', 'stand', dpr); if (k === 'rain') rainFx(ctx, w, h, t, 0.6); DB(ctx, w * 0.52, h * 0.92, { size: 236, pose: 'idle', wear: k, t, view: '34' }); }, `${Cat3.WEAR[k].name}`);
      el('div', 'lab', '衣柜三个槽位 <em>帽子 · 衣服 · 配饰</em>', card);
      cv(card, 358, 300, (ctx, w, h, t, dpr) => {
        panel(ctx, w, h, '4B', 'stand', dpr); fireflies(ctx, w, h, t, 4);
        DB(ctx, w * 0.33, h * 0.93, { size: 236, pose: 'idle', wear: 'vest', t, view: '34' });
        ctx.save(); ctx.font = '700 17px "WenQuanYi Zen Hei", sans-serif'; ctx.fillStyle = '#eef7f7'; ctx.fillText('夏日背心 + 草帽', w * 0.6, h * 0.2);
        ctx.font = '15px "WenQuanYi Zen Hei", sans-serif';
        [['帽子', '草帽'], ['衣服', '钓鱼背心'], ['配饰', '项圈小鱼牌']].forEach(([a, b], i) => { const y = h * 0.36 + i * 40; ctx.fillStyle = 'rgba(5,15,25,0.7)'; ctx.beginPath(); ctx.roundRect(w * 0.6, y - 16, 132, 30, 9); ctx.fill(); ctx.fillStyle = '#f0c04e'; ctx.fillText(a, w * 0.6 + 10, y + 4); ctx.fillStyle = '#eef7f7'; ctx.fillText(b, w * 0.6 + 52, y + 4); });
        ctx.restore();
      });
    },
  };

  /* ---------------------------------------------------------- nav + boot */
  const vid = Q.get('v') || '4A', cardId = Q.get('card') || 'hero';
  if (Q.get('shot')) document.body.classList.add('shot');
  const go = (v, c) => { const q = new URLSearchParams(location.search); q.set('v', v); if (c) q.set('card', c); location.search = q.toString(); };
  const vbar = document.getElementById('vbar'), cbar = document.getElementById('cbar');
  for (const v of ['4A', '4B', '4C', 'cmp', 'body']) { const b = el('button', v === vid ? 'on' : '', { '4A': '4A 红斗篷', '4B': '4B 雨夜蓝', '4C': '4C 软萌', cmp: '三选一对比', body: '4B 身体' }[v], vbar); b.onclick = () => go(v, v === 'body' ? 'turn' : (vid === 'body' ? 'hero' : cardId)); }
  if (vid !== 'cmp') for (const [c, lab] of (vid === 'body' ? BODY_CARDS : CARDS)) { const b = el('button', c === cardId ? 'on' : '', lab, cbar); b.onclick = () => go(vid, c); }
  const root = document.getElementById('root');
  const card = el('section', 'card v' + (vid === 'body' ? '4B' : vid), null, root);
  document.body.className += ' v' + (vid === 'body' ? '4B' : vid);
  if (vid === 'cmp') buildCompare(card); else if (vid === 'body') (BODY[cardId] || BODY.turn)(card); else BUILD[cardId](card, vid);
  requestAnimationFrame(frame);
  window.__ready = () => items.every(it => it.done) && Object.values(imgs).every(i => i.complete);
  window.__errors = () => items.filter(it => it.err).map(it => String(it.err.stack || it.err));
})();
