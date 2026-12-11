'use strict';
/* Character-sheet page for the A-group directions (a1/a2/a3). Everything is drawn live on canvas. */
(() => {
  const K = Cats2, TAU = Math.PI * 2;
  const Q = new URLSearchParams(location.search);
  const FREEZE = Q.has('t') ? parseFloat(Q.get('t')) : null;
  const ONLY = Q.get('only');
  if (ONLY) document.body.classList.add('only');
  const DPR = Math.min(3, window.devicePixelRatio || 1);
  const canvases = [];
  let paused = false;

  /* ---------- canvas registry ---------- */
  function mk(parent, aspect, draw, cls) {
    const c = document.createElement('canvas'); if (cls) c.className = cls;
    parent.appendChild(c);
    const rec = { c, aspect, draw, w: 0, h: 0, vis: true };
    canvases.push(rec);
    return rec;
  }
  function sizeAll() {
    for (const r of canvases) {
      const w = r.c.parentElement.clientWidth || 300, h = Math.round(w / r.aspect);
      if (w !== r.w || h !== r.h) { r.w = w; r.h = h; r.c.width = Math.round(w * DPR); r.c.height = Math.round(h * DPR); r.c.style.height = h + 'px'; }
    }
  }
  function frame(t) {
    for (const r of canvases) {
      if (!r.vis || !r.w) continue;
      const ctx = r.c.getContext('2d');
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, r.w, r.h);
      try { r.draw(ctx, r.w, r.h, t); } catch (e) { console.error(e); }
    }
  }
  const t0 = performance.now(); let tP = 0, last = t0;
  function loop(now) {
    if (!paused) tP += (now - last) / 1000; last = now;
    frame(FREEZE != null ? FREEZE : tP);
    if (FREEZE == null) requestAnimationFrame(loop);
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { for (const e of es) { const r = canvases.find(r => r.c === e.target); if (r) r.vis = e.isIntersecting || FREEZE != null; } }, { rootMargin: '200px' });
    setTimeout(() => canvases.forEach(r => io.observe(r.c)), 0);
  }

  /* ---------- backdrops (game palette: navy UI, soft watercolour scenes) ---------- */
  function grad(ctx, y0, y1, stops) { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(s[0], s[1])); return g; }
  function bgDock(ctx, w, h, t, horizon = 0.62, mood = 'day') {
    const H = h * horizon;
    const sky = mood === 'dusk' ? [[0, '#5b6f9c'], [0.6, '#a6a9c9'], [1, '#e8c3b0']] : mood === 'night' ? [[0, '#0f1f3d'], [1, '#2c4470']] : [[0, '#8fd1ef'], [0.7, '#d4eef6'], [1, '#f3f1e1']];
    ctx.fillStyle = grad(ctx, 0, H, sky.map(s => [s[0], s[1]])); ctx.fillRect(0, 0, w, H);
    // far hills (soft)
    ctx.fillStyle = mood === 'night' ? '#243a5e' : mood === 'dusk' ? '#7d86a8' : '#9cc5b8';
    ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= w; x += 8) ctx.lineTo(x, H - 10 - Math.sin(x * 0.02 + 1) * 6 - Math.sin(x * 0.05) * 3); ctx.lineTo(w, H); ctx.fill();
    ctx.fillStyle = grad(ctx, H, h, mood === 'night' ? [[0, '#1e3f63'], [1, '#0d2340']] : mood === 'dusk' ? [[0, '#6f8fae'], [1, '#33587a']] : [[0, '#5cb8c9'], [1, '#2b7d98']]);
    ctx.fillRect(0, H, w, h - H);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const y = H + 6 + i * (h - H) / 9, x = ((i * 97 + t * 12) % (w + 60)) - 30; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14 + i % 3 * 6, y); ctx.stroke(); }
  }
  function dock(ctx, x0, x1, y, s = 1) {
    // planks with posts, game-like brown with thin outline
    ctx.fillStyle = '#6b4a33'; for (const px of [x0 + 8 * s, x1 - 12 * s]) { ctx.fillRect(px, y, 6 * s, 40 * s); }
    const g = ctx.createLinearGradient(0, y - 2 * s, 0, y + 6 * s); g.addColorStop(0, '#c89464'); g.addColorStop(1, '#8a5c3c');
    ctx.fillStyle = g; ctx.strokeStyle = '#4e3322'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(x0, y, x1 - x0, 6 * s); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(78,51,34,0.5)'; for (let x = x0 + 18 * s; x < x1; x += 18 * s) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 6 * s); ctx.stroke(); }
  }
  function bgUnder(ctx, w, h, t, deep = false) {
    ctx.fillStyle = grad(ctx, 0, h, deep ? [[0, '#14506b'], [1, '#08213a']] : [[0, '#69d0dd'], [0.55, '#2f9fb8'], [1, '#1b6c8d']]); ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const x = w * (0.15 + i * 0.25) + Math.sin(t * 0.4 + i) * 10; const g = ctx.createLinearGradient(x, 0, x + 40, h); g.addColorStop(0, 'rgba(200,255,250,0.16)'); g.addColorStop(1, 'rgba(200,255,250,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 10, 0); ctx.lineTo(x + 18, 0); ctx.lineTo(x + 60, h); ctx.lineTo(x + 20, h); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = deep ? '#2a3d4a' : '#e6d3a3'; ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += 10) ctx.lineTo(x, h - 12 - Math.sin(x * 0.03) * 4); ctx.lineTo(w, h); ctx.fill();
    for (let i = 0; i < 3; i++) { const x = w * (0.08 + i * 0.42); ctx.strokeStyle = i % 2 ? '#3f9a6e' : '#5cb27e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(x + j * 5, h - 10); ctx.quadraticCurveTo(x + j * 5 + Math.sin(t * 1.2 + j + i) * 8, h - 40, x + j * 5 + Math.sin(t * 1.2 + j + i + 1) * 6, h - 60 - j * 8); ctx.stroke(); } }
  }
  function bgRoom(ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, h, [[0, '#f4d9bd'], [0.68, '#eac6a2'], [0.69, '#a86f48'], [1, '#8a573a']]); ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(160,110,80,0.18)'; ctx.lineWidth = 1; for (let x = 10; x < w; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h * 0.68); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(60,30,20,0.25)'; for (let y = h * 0.74; y < h; y += 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }
  function bgCream(ctx, w, h) {
    ctx.fillStyle = grad(ctx, 0, h, [[0, '#fbf3e4'], [1, '#f1e2c8']]); ctx.fillRect(0, 0, w, h);
  }
  function bgNavy(ctx, w, h) { ctx.fillStyle = grad(ctx, 0, h, [[0, '#1b3150'], [1, '#132540']]); ctx.fillRect(0, 0, w, h); }
  function label(ctx, txt, x, y, col = '#eaf2ff', size = 11, align = 'center') {
    ctx.save(); ctx.font = `600 ${size}px -apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.restore();
  }
  function rain(ctx, w, h, t, n = 60) {
    ctx.save(); ctx.strokeStyle = 'rgba(230,240,255,0.45)'; ctx.lineWidth = 1; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) { const sp = 0.7 + (i * 37 % 10) / 20, x = (i * 53.7 + t * 40) % (w + 40) - 20, y = ((i * 91.3) + t * 320 * sp) % (h + 40) - 20;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 10 * sp); ctx.stroke(); }
    ctx.restore();
  }
  function clayIsland(ctx, cx, cy, rx, ry, top = '#a8d48e', side = '#f0d9b5') {
    ctx.save();
    ctx.fillStyle = 'rgba(80,60,40,0.12)'; ctx.beginPath(); ctx.ellipse(cx + 6, cy + ry * 1.6, rx * 1.05, ry * 0.9, 0, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(0, cy, 0, cy + ry * 1.4); g.addColorStop(0, side); g.addColorStop(1, K.mix(side, '#b08860', 0.35));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.6, rx, ry, 0, 0, Math.PI); ctx.lineTo(cx - rx, cy); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true); ctx.fill();
    ctx.fillRect(cx - rx, cy, rx * 2, ry * 0.6);
    const g2 = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, 2, cx, cy, rx); g2.addColorStop(0, K.mix(top, '#ffffff', 0.35)); g2.addColorStop(1, top);
    ctx.fillStyle = g2; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = K.mix(top, '#2f6b3f', 0.35);
    for (let i = 0; i < 5; i++) { const x = cx - rx * 0.8 + i * rx * 0.4, y = cy + Math.sin(i * 2) * ry * 0.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 2, y - 8, x - 4, y - 10); ctx.quadraticCurveTo(x + 1, y - 6, x + 2, y); ctx.fill(); }
    ctx.restore();
  }

  /* ---------- per-direction config ---------- */
  const SHEETS = {
    a1: {
      color: '#ffd23f', name: '小黄雨衣渔夫猫', en: 'Yellow Slicker Angler',
      concept: '一只橘虎斑小猫，永远穿着亮黄油布雨衣、大檐渔夫帽和胶靴——「下雨天才是钓鱼天」。帽檐两端下垂超出脸颊，耳朵从帽顶两个洞钻出来：远看就是一颗会走路的黄色小雨滴。',
      tags: ['招牌剪影：宽檐雨帽 + A 字雨衣', '橘 / 奶油 / 白 三种毛色', '水汪汪大眼（3 层高光）', '舒适冒险家', '雨天钓鱼 = 主题'],
      swatches: ['#ffd23f', '#eaa21a', '#f5a65b', '#c0601f', '#2e5f7f', '#fff5e8', '#4a2c20'],
      outfits: ['rain', 'ice', 'night'], coats: ['orange', 'cream', 'white'],
      swimNote: '潜水：黄铜头盔带两个「猫耳圆顶」，雨衣照穿',
      notes: {
        good: ['剪影最强：帽檐 + 雨衣在 40px 仍是「黄色小雨滴」，深色 UI / 绿水 / 暖色室内都跳得出来', '「渔夫」身份不用解释，和钓鱼 / 拖钓 / 冰钓天然契合；雨天天气系统直接变成卖点', '技术路线仍是「椭圆 + 渐变 + 描边」，和现有 cat.js、游戏里鱼的画法同一套语言，替换成本最低'],
        risk: ['帽子占了衣柜「帽子」位：其它帽子要做「摘下雨帽」状态（已画毛线帽变体验证）', '黄色和金币/高亮 UI 色相近，HUD 里要避免黄底按钮紧贴角色', '大眼高光在 40px 以下会糊成一团，需要小尺寸 LOD（去掉小高光）'],
      },
      hero: (ctx, w, h, t) => {
        bgDock(ctx, w, h, t, 0.6, 'dusk');
        const s = h / 118, y = h * 0.6 + 2;
        dock(ctx, -10, w * 0.62, y, s * 0.9);
        // puddle reflection
        ctx.fillStyle = 'rgba(255,230,140,0.18)'; ctx.beginPath(); ctx.ellipse(w * 0.3, y + 5 * s, 26 * s, 3 * s, 0, 0, TAU); ctx.fill();
        K.draw('a1', ctx, w * 0.3, y, { pose: 'fish', t, scale: s, expr: 'happy', yaw: 0.42, grip: { x: 17, y: -22 } });
        // bucket with fish
        bucket(ctx, w * 0.12, y, s * 0.9, t);
        rain(ctx, w, h, t, 70);
        // splash rings on the water
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) { const p = (t * 0.8 + i * 0.37) % 1, x = w * (0.65 + (i * 0.07) % 0.3), yy = y + 14 + i * 9; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.ellipse(x, yy, 3 + p * 12, 1 + p * 3, 0, 0, TAU); ctx.stroke(); }
        ctx.globalAlpha = 1;
      },
    },
    a2: {
      color: '#ff8a5c', name: '鱼鱼连帽衫猫', en: 'Fish-Hoodie Cat · Creature Fusion',
      concept: '团子永远套着一件毛绒「鱼鱼连帽衫」：鱼嘴张开把猫脸框在中间，两只鱼眼睛长在帽子两侧，背鳍、胸鳍、软趴趴的大尾巴一应俱全，猫耳从帽顶钻出来。连帽衫本身就是换装：金鱼、鲨鱼、鮟鱇（夜潜自带灯）、河豚。',
      tags: ['招牌：鱼嘴框脸', '换装 = 换一条鱼', '粗墨线绘本风 + 赛璐璐阴影', '慵懒半眯眼', '水族馆游戏的身份证'],
      swatches: ['#ff7a3d', '#ffb36b', '#ffe3b8', '#fff2e0', '#7f9bb3', '#3e3a5c', '#2e2433'],
      outfits: ['goldfish', 'shark', 'angler', 'puffer'], coats: ['white', 'tux', 'grey'],
      swimNote: '潜水：连帽衫的大尾巴真的会摆，戴潜水面镜 + 呼吸管',
      notes: {
        good: ['和「水族馆」主题绑定最深：一眼就知道这是关于鱼的游戏，截图/图标/宣传图辨识度最高', '换装系统天然变成「收集鱼鱼连帽衫」——每种稀有鱼都能出一件，商店/成就奖励有无限内容', '鮟鱇款自带发光诱饵，正好给夜钓 / 深潜做光源玩法'],
        risk: ['帽子 + 衣服两个槽被连帽衫占用：衣柜要改成「连帽衫」一个大槽 + 配饰', '粗墨线比游戏现在的细描边重，需要把线宽调到 1.2–1.4 才和水彩背景融合', '游泳时「穿着鱼的猫」和真鱼同屏，需要靠猫耳 + 脸保持角色辨识'],
      },
      hero: (ctx, w, h, t) => {
        bgUnder(ctx, w, h, t, false);
        // aquarium glass frame + small fish
        for (let i = 0; i < 4; i++) { const x = ((t * (14 + i * 4) + i * 140) % (w + 80)) - 40; K.fish(ctx, x, h * (0.18 + i * 0.12), 14 + i * 3, 0, i % 2 ? 'koi' : 'blue', t + i, 0.6); }
        K.bubbles(ctx, w * 0.82, h * 0.85, t, 6, 1.6);
        const s = h / 104;
        K.groundShadow(ctx, w * 0.45, h * 0.9, 40 * s, 0.25);
        K.draw('a2', ctx, w * 0.45, h * 0.9, { pose: 'sit', t, scale: s, expr: 'smug', yaw: 0.3, noShadow: true });
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(w * 0.08, 0); ctx.lineTo(w * 0.02, h); ctx.stroke();
      },
    },
    a3: {
      color: '#9fd9c4', name: '方糖猫 v2', en: 'Sugar-Cube Vinyl Toy',
      concept: '团子是一颗会走路的方糖 / 搪胶公仔：圆角立方体身体，四条小短腿，尾巴竖成问号。半眯的「看透一切」眼神 + 粗眉毛 = 欠揍又可爱。头顶永远叠着帽子 + 小鱼 + 小配件，越叠越高就是收集进度。',
      tags: ['招牌：圆角方块 + 头顶叠叠乐', '黏土体积光：AO + 冷色边缘光 + 高光', '半眯眼 + 粗眉 = 态度', '三花 / 奶白 / 煤球', '无描边'],
      swatches: ['#fbf6ee', '#f39a4b', '#3b3536', '#7cc49a', '#2f4f7a', '#ffd6c9', '#b9e8ff'],
      outfits: ['beanie', 'ice', 'beach'], coats: ['calico', 'white', 'coal'],
      swimNote: '潜水：整颗方糖装进黄铜潜水箱，小短腿在下面划水',
      notes: {
        good: ['剪影独一无二：方块 + 叠叠帽在任何场景都不会和鱼、NPC 混淆', '态度最强：半眯眼 + 粗眉在 40px 仍读得出「得意 / 困 / 认真」', '叠叠乐换装 = 视觉化的收集进度，商店里的小配件可以无限叠'],
        risk: ['和游戏现有的细描边水彩风差异最大：无描边体积光在复杂背景前需要靠 AO 和边缘光撑轮廓', '方块身体做抛竿 / 游泳要靠夸张的整体倾斜，动作表现力不如软体', '要把渐变 / 高光预渲染到离屏缓存，不然 60fps 下多猫同屏开销偏高'],
      },
      hero: (ctx, w, h, t) => {
        bgCream(ctx, w, h);
        const s = h / 112;
        clayIsland(ctx, w * 0.48, h * 0.8, w * 0.34, h * 0.09, '#a9d68f', '#f2dcb8');
        K.draw('a3', ctx, w * 0.48, h * 0.8, { pose: 'sit', t, scale: s, expr: 'smug', yaw: 0.45 });
        // clay fish + pebble
        K.fish(ctx, w * 0.78, h * 0.76, 20, -0.2, 'koi', 0, 0);
        ctx.fillStyle = '#e4d6c3'; ctx.beginPath(); ctx.ellipse(w * 0.2, h * 0.8, 9, 5, 0, 0, TAU); ctx.fill();
      },
    },
  };
  function bucket(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    K.fish(ctx, 1, -15, 16, -1.2, 'carp', t, 0.5);
    const g = ctx.createLinearGradient(-9, 0, 9, 0); g.addColorStop(0, '#8fb7c9'); g.addColorStop(0.4, '#d6ecf4'); g.addColorStop(1, '#6a93a8');
    ctx.fillStyle = g; ctx.strokeStyle = '#3a3040'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-9, -14); ctx.lineTo(9, -14); ctx.lineTo(7, 0); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -14, 9, 2.2, 0, 0, TAU); ctx.fillStyle = '#466b80'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -14, 9, Math.PI, TAU); ctx.stroke();
    ctx.restore();
  }

  /* ---------- sheet builder ---------- */
  const POSE_CELLS = [
    { id: 'sit', label: '待机', sub: '眨眼 / 呼吸 / 甩尾', span: 1, bg: 'room' },
    { id: 'walk', label: '走路', sub: '弹跳步 + 摆臂', span: 1, bg: 'room', walk: true },
    { id: 'cast', label: '抛竿', sub: '蓄力 → 甩出 → 浮漂落水', span: 2, bg: 'dock' },
    { id: 'reel', label: '拉鱼 · 搏斗', sub: '后仰、摇轮、竿弯、冒汗', span: 2, bg: 'dock' },
    { id: 'swim', label: '潜水游泳', sub: '', span: 2, bg: 'under' },
    { id: 'hold', label: '庆祝 · 举鱼', sub: '蹦跳 + 得意', span: 1, bg: 'dock2' },
    { id: 'sleep', label: '睡觉', sub: '团成一团', span: 1, bg: 'room' },
  ];
  function el(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; }

  function buildSheet(id, S) {
    const sec = el('section', 'sheet'); sec.id = id;
    const head = el('div', 'sh-head', null, sec);
    el('div', 'badge', id.slice(1), head).style.background = S.color;
    el('div', '', `<h2>${S.name}</h2><div class="en">${S.en}</div>`, head);
    el('p', 'concept', S.concept, sec);
    el('div', 'tags', S.tags.map(t => `<span>${t}</span>`).join(''), sec);
    el('div', 'sw', S.swatches.map(c => `<i style="background:${c}"></i>`).join(''), sec);
    const skin = K.skins[id];
    if (!skin) { el('p', 'notes', '（绘制中）', sec); return sec; }

    // hero
    const hw = el('div', 'hero', null, sec);
    mk(hw, 4 / 3.1, S.hero);

    // turnaround
    el('h3', '', '转面图 <small>正 · 3/4 · 侧 · 背</small>', sec);
    const tw = el('div', 'cell', null, sec);
    mk(tw, 2.15, (ctx, w, h, t) => {
      bgNavy(ctx, w, h);
      const s = h / 100, views = [{ yaw: 0, l: '正面' }, { yaw: 0.5, l: '3/4' }, { yaw: 1, l: '侧面' }, { back: true, l: '背面' }];
      ctx.strokeStyle = 'rgba(160,200,255,0.12)'; ctx.lineWidth = 1;
      for (const yy of [h * 0.86, h * 0.86 - 64 * s]) { ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(8, yy); ctx.lineTo(w - 8, yy); ctx.stroke(); }
      ctx.setLineDash([]);
      views.forEach((v, i) => {
        const x = w * (0.13 + i * 0.245);
        K.draw(id, ctx, x, h * 0.86, { pose: 'sit', t: 0.5, scale: s, yaw: v.yaw, back: v.back, expr: 'neutral', seed: 9 });
        label(ctx, v.l, x, h - 3, '#9fb3cf', 10.5);
      });
    });

    // expressions
    el('h3', '', '表情 <small>眉眼会演戏</small>', sec);
    const eg = el('div', 'grid3', null, sec);
    for (const ex of ['happy', 'surprised', 'serious', 'sleepy', 'sad', 'smug']) {
      const c = el('div', 'cell', null, eg);
      mk(c, 1, (ctx, w, h, t) => {
        ctx.fillStyle = grad(ctx, 0, h, [[0, '#22406a'], [1, '#172d4c']]); ctx.fillRect(0, 0, w, h);
        K.bust(id, ctx, w / 2, h * 0.5, w * 0.62, { expr: ex, t, tilt: ex === 'sad' ? 0.1 : ex === 'smug' ? -0.08 : ex === 'surprised' ? Math.sin(t * 30) * 0.02 : 0 });
      });
      el('div', 'cap', `<b>${K.EXPR_LABEL[ex]}</b>`, c);
    }

    // poses
    el('h3', '', '动作 <small>实时动画，canvas 程序化</small>', sec);
    const pg = el('div', 'grid2', null, sec);
    for (const P of POSE_CELLS) {
      const c = el('div', 'cell', null, pg); if (P.span === 2) c.style.gridColumn = 'span 2';
      const asp = P.span === 2 ? 2.3 : 1.15;
      mk(c, asp, (ctx, w, h, t) => {
        if (P.bg === 'room') bgRoom(ctx, w, h);
        else if (P.bg === 'under') bgUnder(ctx, w, h, t);
        else bgDock(ctx, w, h, t, P.span === 2 ? 0.7 : 0.66);
        let s, x, y;
        if (P.span === 2) { s = h / 118; x = w * 0.2; y = h * 0.7; }
        else { s = h / 96; x = w * 0.5; y = h * 0.86; }
        if (P.bg === 'dock') { dock(ctx, -10, x + 30 * s, y, s); }
        if (P.bg === 'dock2') { dock(ctx, -10, w + 10, h * 0.86, s); }
        if (P.id === 'swim') { x = w * 0.5 + Math.sin(t * 0.6) * w * 0.05; y = h * 0.62; }
        if (P.id === 'walk') { x = w * 0.5; }
        if (P.id === 'sleep') { y = h * 0.82; }
        K.draw(id, ctx, x, y, { pose: P.id, t, scale: s, expr: P.id === 'swim' ? 'happy' : P.id === 'hold' ? 'happy' : undefined });
      });
      el('div', 'cap', `<b>${P.label}</b> · ${P.id === 'swim' ? S.swimNote : P.sub}`, c);
    }

    // outfits
    el('h3', '', '换装 <small>默认 + 变体</small>', sec);
    const og = el('div', S.outfits.length > 3 ? 'grid2' : 'grid3', null, sec);
    for (const of of S.outfits) {
      const c = el('div', 'cell', null, og);
      mk(c, S.outfits.length > 3 ? 1.1 : 0.82, (ctx, w, h, t) => {
        ctx.fillStyle = grad(ctx, 0, h, [[0, '#24426b'], [1, '#18304f']]); ctx.fillRect(0, 0, w, h);
        const s = h / 92;
        K.draw(id, ctx, w / 2, h * 0.88, { pose: 'sit', t, scale: s, outfit: of, yaw: 0.3, expr: of === 'angler' || of === 'night' ? 'smug' : 'neutral' });
      });
      el('div', 'cap', `<b>${skin.OUTFITS[of].name}</b>`, c);
    }
    el('h3', '', '毛色 <small>三种花色</small>', sec);
    const cw = el('div', 'cell', null, sec);
    mk(cw, 2.3, (ctx, w, h, t) => {
      ctx.fillStyle = grad(ctx, 0, h, [[0, '#2a4a73'], [1, '#1a3352']]); ctx.fillRect(0, 0, w, h);
      const s = h / 92;
      S.coats.forEach((co, i) => {
        const x = w * (0.18 + i * 0.32);
        K.draw(id, ctx, x, h * 0.8, { pose: 'sit', t: t + i * 0.7, scale: s, coat: co, yaw: 0.35, seed: i * 3, expr: ['neutral', 'smug', 'happy'][i] });
        label(ctx, skin.COATS[co].name, x, h - 6, '#cfe0f6', 11);
      });
    });

    // in-game composites
    el('h3', '', '游戏内合成 <small>真实截图（原猫已隐藏）+ 新猫按原位置/原尺寸</small>', sec);
    const ig = el('div', 'ingame', null, sec); ig.style.display = 'grid'; ig.style.gap = '8px';
    for (const sc of [{ k: 'home', l: '家', pose: 'sit', crop: [-150, 70] }, { k: 'fish', l: '钓鱼 · 河边码头', pose: 'fish', crop: [-110, 150] }, { k: 'dive', l: '水下潜水', pose: 'swim', crop: [-120, 120] }]) {
      const P = (window.CAT_PLACEMENTS || {})[sc.k];
      const c = el('div', 'cell', null, ig);
      const img = new Image(); img.src = `bg/bg_${sc.k}.jpg`;
      const H = sc.crop[1] - sc.crop[0];
      mk(c, 390 / H, (ctx, w, h, t) => {
        if (!P || !P.cat) { bgNavy(ctx, w, h); label(ctx, '缺少 bg/placements.js', w / 2, h / 2); return; }
        const k = w / 390, cy0 = P.cat.y + sc.crop[0];
        if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, cy0 * 2, 780, H * 2, 0, 0, w, h);
        const cat = P.cat;
        const o = { pose: sc.pose, t, scale: cat.s * k, facing: cat.facing || 1 };
        let cx = cat.x * k, cyy = (cat.y - cy0) * k;
        if (sc.pose === 'fish' && cat.grip) { o.grip = { x: (cat.grip.x - cat.x) / cat.s, y: (cat.grip.y - cat.y) / cat.s }; o.noRod = true; o.expr = 'neutral'; }
        if (sc.pose === 'swim') { cyy -= (skin.swimCY ?? -12) * cat.s * k; o.pitch = cat.pitch || 0; }
        if (sc.k === 'home') { o.yaw = 0.45; }
        K.draw(id, ctx, cx, cyy, o);
      });
      el('div', 'cap', `<b>${sc.l}</b> · 真实位置与缩放（${P && P.cat ? (P.cat.s * 64).toFixed(0) : '?'}px 高的原猫占位）`, c);
    }

    // readability strip
    el('h3', '', '小尺寸可读性 <small>80 / 60 / 40 px 高</small>', sec);
    const rw = el('div', 'cell', null, sec);
    mk(rw, 1.12, (ctx, w, h, t) => {
      const bands = [['#132540', '#1b3150', 'UI 深蓝'], ['#e9c8a5', '#f3dcc0', '室内暖色'], ['#2f8fa8', '#4fb3c6', '水面']];
      const bh = h / 3, tall = skin.tall || 66;
      bands.forEach((b, i) => {
        ctx.fillStyle = grad(ctx, i * bh, (i + 1) * bh, [[0, b[1]], [1, b[0]]]); ctx.fillRect(0, i * bh, w, bh + 1);
        let x = 10;
        [80, 60, 40].forEach((px, j) => {
          const s = px / tall * Math.min(1, bh / 100), y = (i + 1) * bh - 7;
          x += px * 0.42 * (s * tall / px);
          K.draw(id, ctx, x, y, { pose: 'sit', t, scale: s, yaw: 0.35, noFx: true, seed: i + j });
          K.draw(id, ctx, x + px * 0.72 * (s * tall / px), y, { pose: 'walk', t: t + j, scale: s, noFx: true });
          if (i === 0) label(ctx, px + 'px', x + px * 0.36 * (s * tall / px), 11, '#9fb3cf', 9.5);
          x += px * 1.22 * (s * tall / px);
        });
        label(ctx, b[2], w - 6, (i + 1) * bh - 5, i === 1 ? '#7a5a40' : '#cfe0f6', 9.5, 'right');
      });
    });

    // notes
    const n = el('div', 'notes', null, sec);
    n.innerHTML = `<div class="good">优点</div><ul>${S.notes.good.map(x => `<li>${x}</li>`).join('')}</ul><div class="risk">风险 / 要注意</div><ul>${S.notes.risk.map(x => `<li>${x}</li>`).join('')}</ul>`;
    return sec;
  }

  window.VERDICT_HTML = window.VERDICT_HTML || `<h4>美术建议：主推 02 鱼鱼连帽衫猫，用 01 的线宽和眼睛来画</h4>
  <p><b>为什么是 02：</b>它是三个里唯一「一眼就知道这是水族馆 / 钓鱼游戏」的主角——鱼嘴框脸 + 鱼眼 + 大尾巴，在 40px 的码头上也是一条会走路的小金鱼。换装系统直接变成「收集鱼鱼连帽衫」：鲨鱼、鮟鱇（夜潜自带灯）、河豚……每条稀有鱼都能出一件，商店和成就永远有新内容；而且连帽衫天然遮住了猫身体，动作只要做大尾巴和小手，制作量可控。</p>
  <p><b>要怎么改才能融进现有画面：</b>墨线从 1.45 降到 01 雨衣猫的 1.1–1.2、改用暖棕而不是紫黑；赛璐璐阴影保留但边缘软化一档；特写/结算/对话头像借用 01 的「三层高光大眼」，平时保持 02 的慵懒半眯眼——这样日常有态度，高光时刻有可爱。</p>
  <p><b>01 雨衣渔夫猫</b>是最稳的备选：和现在 cat.js、鱼、水彩背景同一套技法，剪影最强、改造成本最低，但「渔夫小猫」这个设定在同类游戏里更常见。<b>03 方糖猫</b>最有潮玩感和态度，但无描边体积光和游戏现在的细线水彩风差距最大，更适合做周边 / 宣传图 / 收集卡里的「另一种画风」。</p>`;
  const main = document.getElementById('main');
  for (const id of ['a1', 'a2', 'a3']) { if (ONLY && ONLY !== id) continue; main.appendChild(buildSheet(id, SHEETS[id])); }
  document.getElementById('verdict').innerHTML = window.VERDICT_HTML || '';
  document.getElementById('pause').onclick = e => { paused = !paused; e.target.textContent = paused ? '▶ 播放动画' : '❚❚ 暂停动画'; };
  sizeAll(); window.addEventListener('resize', () => { sizeAll(); if (FREEZE != null) frame(FREEZE); });
  // wait for background images before a frozen render
  Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; }))).then(() => {});
  requestAnimationFrame(loop);
  if (FREEZE != null) { setTimeout(() => frame(FREEZE), 300); setTimeout(() => { frame(FREEZE); document.body.dataset.ready = '1'; }, 900); }
  window.__frame = frame;
})();
