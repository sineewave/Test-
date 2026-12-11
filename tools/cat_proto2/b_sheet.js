'use strict';
// Character-sheet page for directions 4 / 5 / 6. Builds the DOM, paints themed panels, runs one animation loop.
(() => {
  const { TAU, clamp, lerp, rng, cr, fill, ink, brush, line, oval, trace, mix, rgba, EXPR_LIST, POSES } = K;
  const Q = new URLSearchParams(location.search);
  const CATS = [typeof Cat4 !== 'undefined' && Cat4, typeof Cat5 !== 'undefined' && Cat5, typeof Cat6 !== 'undefined' && Cat6].filter(Boolean);

  /* ------------------------------------------------------------------ text */
  const INFO = {
    4: {
      cls: 'd4', title: '斗篷小旅人', en: 'STORYBOOK INK · THE LANTERN WANDERER',
      desc: '一只小小的、总是半睡半醒的猫，披着外公留下的旧羊毛斗篷，兜帽上剪了两个耳朵洞。斜挎包里装着外公的航海日志，尾巴勾着一盏小提灯——夜里钓鱼、下潜时，灯就是它的“招牌剪影”。粗细变化的墨线、平涂色块、淡淡纸纹。',
      lore: '外公的日志写到一半就停了。团子提着他的灯，把没去过的水域一页页补上——每钓到一种新鱼，就在日志里盖一枚小鱼印章。',
      sw: ['#a9483a', '#7e3129', '#f0dcb8', '#f8f2e7', '#241a22', '#8c5b3b', '#2c4064', '#ffcf5e'],
      pro: ['剪影独一无二：兜帽 + 耳洞 + 尾巴提灯，40px 也认得出', '半眯眼 + 粗短眉 = 天生的“态度”，表情反差大（困 ↔ 得意）', '提灯在深色水下 / 夜钓里自带光源，和游戏的海军蓝 UI 最搭', '日志 + 提灯可以直接接进剧情（外公的信、图鉴盖章）'],
      con: ['墨线风和现有柔和渐变鱼放一起会更“插画”，鱼需要加一圈细墨线来统一', '斗篷遮住身体，换装主要靠斗篷颜色 + 帽子，衣服槽位要改成“斗篷”', '纸纹 + 暖色描边光晕走离屏缓冲：原型里每帧约 8ms（整张画布大小），接入时要改成“只有猫那么大”的缓冲或预烘焙，低端机可走 lite（无纸纹）'],
    },
    5: {
      cls: 'd5', title: '水彩毛绒团子', en: 'PAINTERLY · WATERCOLOUR FLUFF',
      desc: '长毛白猫，耳尖、尾尖和脚尖晕着蓝灰色，一只眼睛海蓝、一只琥珀；围一条手织珊瑚色长围巾。毛用一层层短笔触叠出来，边缘蓬松，颜色像水彩一样微微晕开——和游戏里的水彩鱼是同一种笔触。',
      lore: '异色瞳是它的“名片”：蓝眼看海，琥珀眼看岸。围巾是镇上裁缝铺老板娘织的，每升一级会多一个小鱼刺绣。',
      sw: ['#fbf8f4', '#dfe6ee', '#8fa6bf', '#5d7896', '#e98572', '#f2b45a', '#6fb5e8', '#2f3e55'],
      pro: ['最接近游戏现有的“柔和水彩”方向，鱼和场景几乎不用改', '大尾巴 + 胸前毛领 + 长围巾，剪影优雅，动起来围巾和尾巴很有戏', '异色瞳在头像 / 对话框里非常抓眼', '蓝灰点色在暖色家里和绿色水里都跳得出来'],
      con: ['笔触多 + 水彩晕染模糊，原型里每帧约 11ms，三个方向里最贵；接入时需要把毛发笔触预烘焙成贴图，只让围巾 / 尾巴实时动', '40px 时毛边细节会糊成一团，需要小尺寸专用的简化画法', '“温柔优雅”多于“搞笑”，夸张表情要靠眉毛和汗滴撑'],
    },
    6: {
      cls: 'd6', title: '麻薯豆豆猫', en: 'MINIMAL MASCOT · MOCHI BEAN',
      desc: '整只猫就是一颗软糯的麻薯：没有脖子，头身一体，四只短短的小脚，额头上一颗红豆斑。豆豆眼不负责表演——表情全靠嘴巴和腮红，弹跳时会被压扁、拉长。描边粗、颜色平，40px 也是清清楚楚的一颗。',
      lore: '团子是外公在糯米团子店门口捡到的，额头那颗“红豆”就是名字的由来。高兴时会整只弹起来，委屈时会摊成一张饼。',
      sw: ['#fffaf2', '#f1e3d3', '#c0453f', '#203048', '#ff8fa0', '#ffb86b', '#5fb3c4', '#3f8a5f'],
      pro: ['可读性最强：粗描边 + 一整块剪影，40px 依然是“一颗团子”', '压扁拉伸动画天然可爱，点按反馈、钓到鱼的弹跳都很有手感', '服装就是“贴”在一颗麻薯上，换装最省事、读得最清楚', '画法最便宜（原型里每只每帧 < 0.1ms），也最适合做贴纸 / 图标 / 周边'],
      con: ['细腻感最低，和水彩鱼摆在一起需要统一描边粗细', '没有手指，拿鱼竿 / 举鱼要靠“小肉垫贴住”来表达', '豆豆眼表情幅度有限，靠嘴型和符号（汗滴、星星）补'],
    },
  };

  /* ------------------------------------------------------------------ panel backgrounds */
  const bgCache = new Map();
  function cached(key, w, h, dpr, paint) {
    const k = key + w + 'x' + h + '@' + dpr; let c = bgCache.get(k);
    if (!c) { c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); paint(g, w, h); bgCache.set(k, c); }
    return c;
  }
  function washBlobs(g, w, h, cols, n, seed, a = 0.18) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, rad = (0.15 + r() * 0.35) * Math.max(w, h);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); const c = cols[i % cols.length];
      gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.7, rgba(c, a * 0.4)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  }
  function grainOver(g, w, h, a) { g.save(); g.globalAlpha = a; g.fillStyle = K.grain(g); g.fillRect(0, 0, w, h); g.restore(); }

  function paint4(g, w, h, kind) {
    const ground = h * 0.84;
    if (kind === 'under') {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2c6e72'); gr.addColorStop(1, '#123a4a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      washBlobs(g, w, h, ['#5fb3c4', '#1d4e6e', '#86c07a'], 6, 14, 0.2);
      g.globalAlpha = 0.12; g.fillStyle = '#e8f6f6'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(w * (0.1 + i * 0.25), 0); g.lineTo(w * (0.18 + i * 0.25), 0); g.lineTo(w * (0.05 + i * 0.25), h); g.lineTo(w * (-0.04 + i * 0.25), h); g.fill(); } g.globalAlpha = 1;
      for (let i = 0; i < 5; i++) { const x = w * (0.08 + i * 0.22), b = h; brush(g, x, b, x + 8, b - h * 0.2, x - 3, b - h * (0.32 + (i % 2) * 0.12), 5, rgba('#0d2a30', 0.6)); }
      grainOver(g, w, h, 0.25); return;
    }
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#1c3550'); gr.addColorStop(0.6, '#2b4a63'); gr.addColorStop(1, '#3a5a68');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    washBlobs(g, w, h, ['#5fb3c4', '#ffb86b', '#2a4f6b'], 5, 4, 0.14);
    const r = rng(3); g.fillStyle = 'rgba(255,240,200,0.75)'; for (let i = 0; i < 28; i++) { const x = r() * w, y = r() * h * 0.5, s = r() * 1.2 + 0.3; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
    if (kind === 'hero') { g.fillStyle = '#f6e7c3'; g.beginPath(); g.arc(w * 0.8, h * 0.2, h * 0.07, 0, TAU); g.fill(); g.fillStyle = '#1c3550'; g.beginPath(); g.arc(w * 0.8 + h * 0.03, h * 0.19, h * 0.065, 0, TAU); g.fill(); }
    if (kind === 'dock' || kind === 'hero') {
      const wy = kind === 'hero' ? ground - 4 : h * 0.66;
      g.fillStyle = '#2f5c6e'; g.fillRect(0, wy, w, h - wy);
      g.fillStyle = 'rgba(168,224,227,0.25)'; for (let i = 0; i < 10; i++) { const x = (i * 97) % w, y = wy + 6 + (i * 13) % (h - wy - 6); g.fillRect(x, y, 18 + (i % 3) * 8, 1.5); }
      brush(g, 0, wy, w * 0.5, wy - 1, w, wy, 2.2, rgba('#0f1d2b', 0.8), { taper: 0.2 });
      if (kind === 'dock') {
        g.fillStyle = '#6b4a35'; g.fillRect(0, h * 0.6, w * 0.42, h * 0.06); g.fillRect(w * 0.06, h * 0.6, w * 0.035, h * 0.4); g.fillRect(w * 0.33, h * 0.6, w * 0.035, h * 0.4);
        ink(g, [[0, h * 0.6], [w * 0.42, h * 0.6], [w * 0.42, h * 0.66], [0, h * 0.66]], 2.2, { closed: true, col: '#1a1018' });
      } else {
        g.fillStyle = '#5b4232'; g.beginPath(); g.moveTo(0, ground - 2); g.lineTo(w * 0.62, ground - 2); g.lineTo(w * 0.62, ground + 6); g.lineTo(0, ground + 6); g.fill();
        for (let x = 0; x < w * 0.62; x += 26) line(g, [[x, ground - 2], [x, ground + 6]], 1, 'rgba(20,10,10,0.5)');
        g.fillStyle = '#5b4232'; g.fillRect(w * 0.08, ground + 6, 7, h); g.fillRect(w * 0.52, ground + 6, 7, h);
        ink(g, [[0, ground - 2], [w * 0.62, ground - 2]], 2.4, { col: '#140c12', light: false, taper: 0.3 });
      }
    } else if (kind !== 'bust') {
      g.fillStyle = '#41606a'; g.beginPath(); g.moveTo(0, ground); for (let x = 0; x <= w; x += 20) g.lineTo(x, ground + Math.sin(x * 0.05) * 1.5); g.lineTo(w, h); g.lineTo(0, h); g.fill();
      brush(g, w * 0.04, ground, w * 0.5, ground - 2, w * 0.96, ground, 2.4, rgba('#0f1d2b', 0.85), { taper: 0.5 });
      for (let i = 0; i < 6; i++) { const x = w * (0.1 + i * 0.16); brush(g, x, ground, x - 2, ground - 6, x - 4, ground - 10, 1.4, rgba('#0f1d2b', 0.7)); brush(g, x + 3, ground, x + 4, ground - 5, x + 7, ground - 8, 1.2, rgba('#0f1d2b', 0.7)); }
    }
    grainOver(g, w, h, 0.35);
  }
  function paint5(g, w, h, kind) {
    const ground = h * 0.84;
    if (kind === 'under') {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8fcfc9'); gr.addColorStop(1, '#3f8f8f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      washBlobs(g, w, h, ['#c9f0e4', '#2f7f9a', '#86c07a'], 8, 21, 0.22);
      for (let i = 0; i < 6; i++) { const x = w * (0.05 + i * 0.19); g.fillStyle = rgba('#3f8a5f', 0.35); g.beginPath(); g.ellipse(x, h, 10, h * (0.25 + (i % 3) * 0.08), 0.1 * (i % 2 ? 1 : -1), 0, TAU); g.fill(); }
      grainOver(g, w, h, 0.18); return;
    }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d9ecef'); gr.addColorStop(1, '#f4ecdc'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    washBlobs(g, w, h, ['#a8e0e3', '#ffe3a3', '#f6c8b8', '#bcd7ea'], 7, 8, 0.32);
    if (kind === 'dock' || kind === 'hero') {
      const wy = kind === 'hero' ? h * 0.7 : h * 0.66;
      const wg = g.createLinearGradient(0, wy, 0, h); wg.addColorStop(0, '#9fd3d6'); wg.addColorStop(1, '#5fa9b8'); g.fillStyle = wg; g.fillRect(0, wy, w, h - wy);
      washBlobs(g, w, h - wy, ['#e8fbff', '#3f8f9f'], 4, 31, 0.12);
      g.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 9; i++) g.fillRect((i * 83) % w, wy + 5 + (i * 17) % (h - wy - 5), 20, 1.4);
      if (kind === 'dock') { g.fillStyle = '#b48a64'; g.fillRect(0, h * 0.6, w * 0.42, h * 0.06); g.fillStyle = '#8f6a4c'; g.fillRect(w * 0.06, h * 0.66, w * 0.035, h); g.fillRect(w * 0.33, h * 0.66, w * 0.035, h); }
      else { g.fillStyle = '#c8b38e'; g.beginPath(); g.ellipse(w * 0.36, ground + 10, w * 0.46, 22, 0, 0, TAU); g.fill(); washBlobs(g, w, h, ['#ffffff'], 2, 3, 0.1); }
    } else if (kind !== 'bust') {
      g.fillStyle = rgba('#b9cfa0', 0.8); g.beginPath(); g.ellipse(w * 0.5, ground + 14, w * 0.62, 24, 0, 0, TAU); g.fill();
      g.fillStyle = rgba('#8fb07c', 0.5); g.beginPath(); g.ellipse(w * 0.45, ground + 18, w * 0.4, 14, 0, 0, TAU); g.fill();
    }
    grainOver(g, w, h, 0.16);
  }
  function paint6(g, w, h, kind) {
    const ground = h * 0.84;
    if (kind === 'under') {
      g.fillStyle = '#5fb3c4'; g.fillRect(0, 0, w, h); g.fillStyle = '#4ea3b6'; g.fillRect(0, h * 0.55, w, h);
      g.fillStyle = '#e8d8b5'; g.beginPath(); g.ellipse(w * 0.5, h + 10, w * 0.7, 30, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc((i * 71) % w, (i * 43) % (h * 0.8), 3 + (i % 3) * 2, 0, TAU); g.fill(); }
      for (let i = 0; i < 4; i++) { const x = w * (0.1 + i * 0.28); g.fillStyle = '#3f8a5f'; g.beginPath(); g.roundRect(x, h * 0.62 + (i % 2) * 10, 9, h * 0.5, 5); g.fill(); }
      return;
    }
    g.fillStyle = kind === 'bust' ? '#ffe9cf' : '#cdeef0'; g.fillRect(0, 0, w, h);
    g.fillStyle = kind === 'bust' ? '#ffdcb6' : '#b5e3e6'; g.beginPath(); g.arc(w * 0.82, h * 0.18, h * 0.32, 0, TAU); g.fill();
    if (kind === 'dock' || kind === 'hero') {
      const wy = kind === 'hero' ? h * 0.72 : h * 0.66;
      g.fillStyle = '#5fb3c4'; g.fillRect(0, wy, w, h); g.fillStyle = '#8fd0d8'; for (let i = 0; i < 6; i++) { g.beginPath(); g.roundRect((i * 91) % w, wy + 8 + (i * 19) % (h - wy - 10), 22, 4, 2); g.fill(); }
      if (kind === 'dock') { g.fillStyle = '#d99a62'; g.beginPath(); g.roundRect(-6, h * 0.6, w * 0.44, h * 0.065, 6); g.fill(); g.fillStyle = '#b97c4a'; g.fillRect(w * 0.06, h * 0.66, 8, h); g.fillRect(w * 0.33, h * 0.66, 8, h); }
      else { g.fillStyle = '#ffe1a8'; g.beginPath(); g.ellipse(w * 0.34, ground + 16, w * 0.45, 26, 0, 0, TAU); g.fill(); }
    } else if (kind !== 'bust') {
      g.fillStyle = '#9ed38f'; g.beginPath(); g.roundRect(-10, ground, w + 20, h, 18); g.fill();
      g.fillStyle = '#86c07a'; g.fillRect(0, ground + 10, w, h);
    }
  }
  const PAINT = { 4: paint4, 5: paint5, 6: paint6 };
  function panel(ctx, w, h, id, kind, dpr) {
    const c = cached('p' + id + kind, w, h, dpr, (g, W, H) => PAINT[id](g, W, H, kind));
    ctx.drawImage(c, 0, 0, w, h);
  }

  /* ------------------------------------------------------------------ hero extras */
  function glowDot(ctx, x, y, r, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,226,140,${a})`); g.addColorStop(1, 'rgba(255,200,100,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  const HERO = {
    4: (ctx, w, h, t, cat) => {
      const gy = h * 0.84 - 2;
      // 外公's logbook lying open on the dock, with a fish stamp
      ctx.save(); ctx.translate(w * 0.78, gy); ctx.rotate(-0.05); const s = h / 420;
      ctx.scale(s, s);
      const L = [[-46, 0], [-2, 4], [-2, -26], [-44, -30]], R = [[2, 4], [46, 0], [44, -30], [2, -26]];
      for (const pg of [L, R]) { fill(ctx, pg, '#f3e6c8'); ink(ctx, pg, 2.4, { closed: true, col: '#241a22' }); }
      fill(ctx, [[-48, 2], [48, 2], [48, 6], [-48, 6]], '#2c4064');
      for (let i = 0; i < 4; i++) { line(ctx, [[-38, -22 + i * 6], [-10, -20 + i * 6]], 1.2, 'rgba(36,26,34,0.45)'); }
      ctx.save(); ctx.translate(24, -14); ctx.rotate(-0.2); fill(ctx, oval(0, 0, 12, 7, 0, 20), 'rgba(200,70,60,0.85)'); fill(ctx, [[10, 0], [18, -6], [18, 6]], 'rgba(200,70,60,0.85)'); fill(ctx, oval(-5, -1.5, 1.6, 1.6, 0, 8), '#f3e6c8'); ctx.restore();
      ctx.restore();
      // lantern reflection + fireflies
      for (let i = 0; i < 7; i++) { const a = t * 0.6 + i * 1.7, x = w * (0.1 + (i * 0.13) % 0.85) + Math.sin(a) * 10, y = h * (0.25 + (i * 0.11) % 0.45) + Math.cos(a * 1.3) * 8; glowDot(ctx, x, y, 7, 0.55 + 0.35 * Math.sin(t * 3 + i)); ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill(); }
      ctx.save(); ctx.globalAlpha = 0.5; for (let i = 0; i < 5; i++) { const y = gy + 14 + i * 7, wv = Math.sin(t * 2 + i) * 4; ctx.fillStyle = 'rgba(255,210,120,0.55)'; ctx.fillRect(w * 0.33 + wv - (10 - i), y, 2 * (10 - i) + 4, 2); } ctx.restore();
      cat.draw(ctx, w * 0.47, h * 0.84, { size: h * 0.66, pose: 'idle', t });
    },
    5: (ctx, w, h, t, cat) => {
      for (let i = 0; i < 9; i++) { const u = ((t * 0.07 + i * 0.137) % 1), x = w * ((i * 0.23) % 1) + Math.sin(t + i) * 14 - u * 40, y = u * h * 0.8; ctx.save(); ctx.translate(x, y); ctx.rotate(t + i); ctx.fillStyle = i % 2 ? 'rgba(246,178,160,0.75)' : 'rgba(255,214,190,0.8)'; ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      cat.draw(ctx, w * 0.52, h * 0.86, { size: h * 0.7, pose: 'idle', t });
    },
    6: (ctx, w, h, t, cat) => {
      for (let i = 0; i < 6; i++) { const u = ((t * 0.12 + i * 0.19) % 1), x = w * (0.1 + (i * 0.17) % 0.8) + Math.sin(t * 2 + i) * 6, y = h * (0.9 - u * 0.8); ctx.globalAlpha = Math.sin(u * Math.PI); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, 4 + (i % 3) * 2.5, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
      cat.draw(ctx, w * 0.5, h * 0.86, { size: h * 0.66, pose: 'idle', expr: Math.floor(t / 3) % 2 ? 'happy' : 'neutral', t });
    },
  };

  /* ------------------------------------------------------------------ canvases */
  const items = []; let paused = false, T0 = performance.now();
  function makeCanvas(parent, { aspect, w: fixedW, h: fixedH, draw, cls }) {
    const cv = document.createElement('canvas'); if (cls) cv.className = cls;
    if (fixedW) { cv.style.width = fixedW + 'px'; cv.style.height = fixedH + 'px'; }
    parent.appendChild(cv);
    const it = { cv, aspect, fixedW, fixedH, draw, vis: true, w: 0, h: 0 }; items.push(it);
    return cv;
  }
  function fig(parent, cap, opts) { const f = document.createElement('figure'); parent.appendChild(f); const cv = makeCanvas(f, opts); if (cap) { const c = document.createElement('figcaption'); c.innerHTML = cap; f.appendChild(c); } return cv; }
  function el(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; }

  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { const it = items.find(i => i.cv === e.target); if (it) it.vis = e.isIntersecting; }), { rootMargin: '200px' }) : null;

  let rr = 0;
  function frame(now) {
    const t = paused ? (T0 / 1000) : now / 1000;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const start = performance.now(), n = items.length;
    for (let k = 0; k < n; k++) {
      const it = items[(rr + k) % n];
      if (k > 0 && performance.now() - start > 22) { rr = (rr + k) % n; break; }
      if (k === n - 1) rr = 0;
      if (!it.vis && it.drawn) continue;
      if (paused && it.drawn && it.drawnT === t) continue;
      it.drawnT = t;
      const w = it.fixedW || it.cv.clientWidth, h = it.fixedH || Math.round(w * it.aspect);
      if (!w) continue;
      if (it.w !== w || it.h !== h || it.dpr !== dpr) { it.cv.width = Math.round(w * dpr); it.cv.height = Math.round(h * dpr); if (!it.fixedW) it.cv.style.height = h + 'px'; it.w = w; it.h = h; it.dpr = dpr; }
      const ctx = it.cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      try { if (it.draw(ctx, w, h, t, dpr) === false) it.drawnT = null; } catch (e) { console.error(e); ctx.fillStyle = '#f66'; ctx.fillText(String(e.message).slice(0, 60), 6, 14); it.err = e; }
      it.drawn = true;
    }
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ scene recipes */
  const KIND = { idle: 'stand', walk: 'stand', cast: 'dock', reel: 'dock', swim: 'under', celebrate: 'stand' };
  function poseScene(cat, pose, extra = {}) {
    return (ctx, w, h, t, dpr) => {
      const kind = KIND[pose]; panel(ctx, w, h, cat.id, kind, dpr);
      const sz = h * 0.74;
      if (pose === 'swim') { cat.draw(ctx, w * 0.52, h * 0.5, Object.assign({ size: sz * 1.05, pose, t }, extra)); return; }
      if (kind === 'dock') { cat.draw(ctx, w * 0.2, h * 0.6, Object.assign({ size: sz * 0.78, pose, t }, extra)); return; }
      if (pose === 'walk') { const ph = t * 0.45; cat.draw(ctx, w * (0.5 + 0.26 * Math.sin(ph)), h * 0.88, Object.assign({ size: sz, pose, t, facing: Math.cos(ph) >= 0 ? 1 : -1 }, extra)); return; }
      cat.draw(ctx, w * 0.5, h * (pose === 'celebrate' ? 0.93 : 0.88), Object.assign({ size: sz * (pose === 'celebrate' ? 0.82 : 1), pose, t }, extra));
    };
  }

  // in-game composite: crop of a real game screenshot (cat hidden) with our cat at the game's cat position / size
  const imgs = {};
  function img(key) { if (!imgs[key]) { const im = new Image(); im.src = 'bg/' + key + '.jpg'; imgs[key] = im; } return imgs[key]; }
  function compCat(ctx, cat, key, t, ox, oy) {
    const M = window.BG_META && BG_META[key]; if (!M) return;
    const scene = key.split('_')[1], px = M.px;
    const H = 64 * px * cat.sizeScale; // game: scale 1 ≈ 64 px tall sitting cat
    if (scene === 'dive') { cat.draw(ctx, M.sx - ox, M.sy - oy, { size: H * 1.05, pose: 'swim', t }); return; }
    if (scene === 'fishing') {
      const hand = cat.hand || [17, -38], s = H / 108;
      cat.draw(ctx, M.gx - ox - hand[0] * s, M.sy - oy, { size: H, pose: 'hold', grip: { x: M.gx - ox, y: M.gy - oy }, t });
      return;
    }
    cat.draw(ctx, M.sx - ox, M.sy - oy, { size: H, pose: Math.floor(t / 4) % 2 ? 'walk' : 'idle', t, facing: -1 });
  }
  function cropFor(key, cw, ch) {
    const M = BG_META[key]; const scene = key.split('_')[1];
    const cx = scene === 'fishing' ? M.sx + 60 : M.sx, cy = scene === 'fishing' ? M.sy + 10 : scene === 'dive' ? M.sy : M.sy - 40;
    return { x: clamp(Math.round(cx - cw / 2), 0, M.w - cw), y: clamp(Math.round(cy - ch * 0.62), 0, M.h - ch) };
  }
  function compScene(cat, key, cw, ch) {
    return (ctx, w, h, t) => {
      const im = img(key), M = BG_META[key]; const c = cropFor(key, cw, ch);
      let ok = true;
      if (im.complete && im.naturalWidth) { const k = im.naturalWidth / M.w; ctx.drawImage(im, c.x * k, c.y * k, cw * k, ch * k, 0, 0, w, h); }
      else { ok = false; ctx.fillStyle = '#12344f'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#9fbac2'; ctx.fillText('载入截图…（需要 bg/*.jpg）', 10, 20); }
      ctx.save(); ctx.scale(w / cw, h / ch); compCat(ctx, cat, key, t, c.x, c.y); ctx.restore();
      return ok;
    };
  }

  /* ------------------------------------------------------------------ build */
  const cards = document.getElementById('cards');
  for (const cat of CATS) {
    const I = INFO[cat.id];
    const card = el('section', 'card ' + I.cls, null, cards); card.id = 'd' + cat.id;
    el('header', null, `<span class="no">0${cat.id}</span><div><h2>${I.title}</h2><div class="en">${I.en}</div></div>`, card);
    el('p', 'desc', I.desc, card);
    el('p', 'lore', '设定 · ' + I.lore, card);
    el('div', 'sw', I.sw.map(c => `<span style="background:${c}"></span>`).join(''), card);

    // hero
    fig(card, null, { aspect: 0.92, draw: (ctx, w, h, t, dpr) => { panel(ctx, w, h, cat.id, 'hero', dpr); HERO[cat.id](ctx, w, h, t, cat); } });

    el('h3', null, '四面转身 <em>正 · 3/4 · 侧 · 背</em>', card);
    fig(card, null, { aspect: 0.5, draw: (ctx, w, h, t, dpr) => { panel(ctx, w, h, cat.id, 'plain', dpr); ['front', '34', 'side', 'back'].forEach((v, i) => cat.draw(ctx, w * (0.13 + i * 0.245), h * 0.86, { size: h * 0.7 * (cat.turnK || 1), pose: 'idle', view: v, t: t + i * 0.7 })); ctx.fillStyle = cat.id === 4 ? 'rgba(234,246,247,.75)' : 'rgba(30,40,55,.6)'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ['正面', '3/4', '侧面', '背面'].forEach((s, i) => ctx.fillText(s, w * (0.13 + i * 0.245), h * 0.97)); } });

    el('h3', null, '表情 <em>半身特写</em>', card);
    const eg = el('div', 'g3', null, card);
    for (const [k, label] of EXPR_LIST) fig(eg, label, { aspect: 0.9, draw: (ctx, w, h, t, dpr) => { panel(ctx, w, h, cat.id, 'bust', dpr); const sz = h * 1.45 * (cat.bustK || 1); cat.draw(ctx, w * 0.47, h * 0.55 + cat.headY * sz / cat.refH, { size: sz, pose: 'idle', bust: true, expr: k, t, view: '34' }); } });

    el('h3', null, '动作 <em>循环动画</em>', card);
    const pg = el('div', 'g2', null, card);
    for (const [p, label] of POSES) fig(pg, label, { aspect: 0.72, draw: poseScene(cat, p) });

    el('h3', null, '换装 <em>默认 + 两套</em>', card);
    fig(card, cat.OUTFITS.map((o, i) => `<b>${o.name}</b>`).join(' · '), { aspect: 0.48, draw: (ctx, w, h, t, dpr) => { panel(ctx, w, h, cat.id, 'plain', dpr); [0, 1, 2].forEach(i => cat.draw(ctx, w * (0.18 + i * 0.32), h * 0.86, { size: h * 0.72, pose: 'idle', outfit: i, t: t + i })); } });
    el('h3', null, '毛色 <em>三种</em>', card);
    fig(card, cat.COATS.map(c => `<b>${c.name}</b> ${c.note}`).join(' · '), { aspect: 0.48, draw: (ctx, w, h, t, dpr) => { panel(ctx, w, h, cat.id, 'plain', dpr); [0, 1, 2].forEach(i => cat.draw(ctx, w * (0.18 + i * 0.32), h * 0.86, { size: h * 0.72, pose: 'idle', coat: i, t: t + i * 1.3 })); } });

    el('h3', null, '放进游戏 <em>真实截图（隐藏原猫）· 1:1 实际尺寸</em>', card);
    const cg = el('div', null, null, card);
    for (const [key, label] of [['phone_home', '手机 · 家'], ['phone_fishing', '手机 · 码头钓鱼'], ['phone_dive', '手机 · 潜水']]) {
      const M = BG_META[key]; fig(cg, `${label}（猫高约 ${Math.round(64 * M.px)}px）`, { w: 358, h: 200, cls: 'real', draw: compScene(cat, key, 358, 200) });
    }
    const dg = el('div', 'scroll', null, card);
    for (const [key, label] of [['desk_home', '桌面 · 家'], ['desk_fishing', '桌面 · 码头钓鱼'], ['desk_dive', '桌面 · 潜水']]) {
      const M = BG_META[key]; fig(dg, `${label}（猫高约 ${Math.round(64 * M.px)}px）`, { w: 520, h: 250, cls: 'real', draw: compScene(cat, key, 520, 250) });
    }

    el('h3', null, '可读性 <em>80 / 60 / 40px，三种底色，1:1</em>', card);
    fig(card, null, { w: 358, h: 318, cls: 'real', draw: (ctx, w, h, t) => {
      const rows = [['#0b2236', '#eaf6f7', '游戏 UI 深蓝'], ['#a7744e', '#fff4e4', '家 · 木地板'], ['#6fa98f', '#0b2236', '河川 · 水面']];
      rows.forEach(([bg, fg, lab], r) => {
        const y0 = r * 106; ctx.fillStyle = bg; ctx.fillRect(0, y0, w, 106);
        ctx.fillStyle = fg; ctx.globalAlpha = 0.7; ctx.font = '10px sans-serif'; ctx.fillText(lab, 6, y0 + 12); ctx.globalAlpha = 1;
        [[80, 70], [60, 160], [40, 230]].forEach(([s, x]) => { cat.draw(ctx, x, y0 + 98, { size: s, pose: 'idle', t }); ctx.fillStyle = fg; ctx.globalAlpha = 0.6; ctx.fillText(s + 'px', x + s * 0.42, y0 + 98); ctx.globalAlpha = 1; });
        cat.draw(ctx, 306, y0 + 60, { size: 40, pose: 'swim', t });
      });
    } });

    const ev = el('div', 'eval', null, card);
    el('h4', 'pro', '适合这个游戏的地方', ev); el('ul', null, I.pro.map(s => `<li>${s}</li>`).join(''), ev);
    el('h4', 'con', '要注意的地方', ev); el('ul', null, I.con.map(s => `<li>${s}</li>`).join(''), ev);
  }

  document.getElementById('rec').innerHTML = `<div class="box"><h2>美术建议（B 组）</h2>
    <p><b>首推 04 斗篷小旅人。</b>它是三只里唯一一只“一眼就有故事”的猫：兜帽耳洞 + 尾巴提灯是谁也没有的剪影，半眯眼 + 粗短眉给了团子“懒洋洋但有主意”的性格，而提灯在夜钓、深水、冰钓里天然是主角光源，和游戏的海军蓝 UI、外公日志的剧情都扣得上。</p>
    <p>05 水彩毛绒是“最不用动别的东西”的选择：和水彩鱼、柔和场景天然一体，异色瞳 + 长围巾也足够有辨识度，但小尺寸要另做简化画法。06 麻薯豆豆猫是可读性和性能的上限，适合做图标、贴纸、UI 小头像——可以作为 04 / 05 的“Q 版小图标”配套。</p>
    <p>落地路线：主角用 04 的设定（斗篷 / 提灯 / 日志），渲染上借 05 的柔和阴影把墨线收细一档，鱼加 0.8px 的同色深描边统一；40px 以下（地图、小头像）用 06 的简化剪影。</p></div>`;

  document.getElementById('pause').onclick = e => { paused = !paused; T0 = performance.now(); e.target.textContent = paused ? '▶ 播放动画' : '❚❚ 暂停动画'; };
  if (Q.get('only')) { document.body.classList.add('only'); for (const c of document.querySelectorAll('.card')) if (c.id !== 'd' + Q.get('only')) c.style.display = 'none'; }
  if (Q.get('t')) { paused = true; T0 = (+Q.get('t')) * 1000; }

  // full-screen composite mode: b.html?comp=4&bg=phone_home
  if (Q.get('comp')) {
    document.body.classList.add('comp');
    const cat = CATS.find(c => String(c.id) === Q.get('comp')), key = Q.get('bg'), M = BG_META[key];
    const cv = document.getElementById('compcv'); cv.style.width = M.w + 'px'; cv.style.height = M.h + 'px';
    items.length = 0; items.push({ cv, fixedW: M.w, fixedH: M.h, draw: (ctx, w, h, t) => { const im = img(key); const ok = im.complete && im.naturalWidth; if (ok) ctx.drawImage(im, 0, 0, w, h); compCat(ctx, cat, key, t, 0, 0); return !!ok; }, vis: true });
  } else if (io) items.forEach(it => io.observe(it.cv));
  requestAnimationFrame(frame);
  window.__sheetReady = () => items.every(it => it.drawn) && Object.values(imgs).every(i => i.complete);
  window.__sheetErrors = () => items.filter(it => it.err).map(it => String(it.err.stack || it.err));
})();
