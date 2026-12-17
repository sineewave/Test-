'use strict';
// AquaWorld · 角色画风统一原型 — phone cards: every card is exactly one phone screen (390 × 844 CSS px).
// URL: index.html?card=<id>&d=A|B&shot=1&t=1.3     (?card=list shows the index)
(() => {
  const Q = new URLSearchParams(location.search);
  const { mix, rgba } = CK;
  const items = []; let paused = !!Q.get('t'); const T0 = (+Q.get('t') || 0);
  const imgs = {};
  function img(src) { if (!imgs[src]) { const im = new Image(); im.src = src; imgs[src] = im; } return imgs[src]; }
  const BEF = k => img('bg/before/' + k + '.png');

  /* ---------------------------------------------------------- DOM helpers */
  function el(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; }
  function cv(parent, w, h, draw, cap) {
    const f = document.createElement('figure'); parent.appendChild(f);
    const c = document.createElement('canvas'); c.style.width = w + 'px'; c.style.height = h + 'px'; f.appendChild(c);
    if (cap) { const fc = document.createElement('figcaption'); fc.innerHTML = cap; f.appendChild(fc); }
    items.push({ c, w, h, draw }); return f;
  }
  function frame(now) {
    const t = paused ? T0 : now / 1000, dpr = Math.min(devicePixelRatio || 1, 2);
    for (const it of items) {
      if (paused && it.done) continue;
      if (it.dpr !== dpr) { it.c.width = Math.round(it.w * dpr); it.c.height = Math.round(it.h * dpr); it.dpr = dpr; }
      const ctx = it.c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, it.w, it.h);
      try { const r = it.draw(ctx, it.w, it.h, t, dpr); it.done = r !== false; } catch (e) { console.error(e); it.err = e; it.done = true; }
    }
    requestAnimationFrame(frame);
  }
  function header(card, tag, title, small) { el('div', 'hd', `<span class="tag">${tag}</span><h1>${title}<small>${small || ''}</small></h1>`, card); }
  const grid = (card, cols, gap) => { const g = el('div', 'grid', null, card); g.style.gridTemplateColumns = cols; if (gap != null) g.style.gap = gap + 'px'; return g; };
  const DNAME = { A: 'A · 严格团子风', B: 'B · 柔和圆润 + 粉彩' };

  /* ---------------------------------------------------------- drawing helpers */
  function panel(ctx, w, h, col, o = {}) {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, mix(col, '#ffffff', 0.35)); g.addColorStop(1, col); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const r = ctx.createRadialGradient(w * 0.3, h * 0.25, 0, w * 0.3, h * 0.25, Math.max(w, h) * 0.8); r.addColorStop(0, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
    if (o.floor !== false) { ctx.fillStyle = rgba(mix(col, '#5a4a3a', 0.5), 0.18); ctx.beginPath(); ctx.ellipse(w / 2, h * (o.fy || 0.92), w * 0.62, h * 0.07, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = K.grain(ctx); ctx.fillRect(0, 0, w, h); ctx.restore();
  }
  /** Character on the ground at (x, y) with a target height in CSS px. */
  function ch(ctx, id, x, y, hpx, o = {}) {
    if (id === 'tuanzi') { Cat.draw(ctx, x, y, Object.assign({ pose: 'idle', t: o.t || 1.3, scale: hpx / 62, lantern: false }, o.cat || {}, o.pose === 'walk' ? { pose: 'walk' } : {})); return; }
    const S = CAST[id]; if (!S) return;
    if (S.whale) { Rig.draw(ctx, x, y, S, Object.assign({ scale: hpx / 62 }, o)); return; }
    Rig.draw(ctx, x, y, S, Object.assign({ scale: hpx / 62 }, o));
  }
  /** Height in px a character would have at a common 'adult' scale (kids smaller). */
  const hFor = (id, adult) => adult; // ch() takes the adult height; kids are drawn smaller by the rig (spec.size)
  function drawImgFit(ctx, im, x, y, w, h, o = {}) {
    if (!im || !im.complete || !im.naturalWidth) return false;
    const k = Math.min(w / im.naturalWidth, h / im.naturalHeight) * (o.k || 1), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    ctx.drawImage(im, x + (w - dw) / 2, o.bottom ? y + h - dh : y + (h - dh) / 2, dw, dh); return true;
  }
  /** Bust of a character in a rounded frame. */
  function bustIn(ctx, id, cx, cy, size, o = {}) {
    const S = CAST[id];
    if (S.whale) { const s = size / 64; ctx.save(); if (!o.noClip) { ctx.beginPath(); ctx.roundRect(cx - size / 2, cy - size / 2, size, size, size * 0.16); ctx.clip(); } Rig.draw(ctx, cx - 18 * s, cy + 62 * s, S, Object.assign({ scale: s / Rig.U }, o)); ctx.restore(); return; }
    Rig.bust(ctx, cx, cy, size, S, o);
  }
  const ok = () => Object.values(imgs).every(i => i.complete);
  const label = (ctx, x, y, txt, o = {}) => { ctx.save(); ctx.font = `${o.b ? 700 : 500} ${o.s || 13}px "PingFang SC","Noto Sans SC","WenQuanYi Zen Hei",sans-serif`; ctx.textAlign = o.al || 'center'; ctx.lineWidth = 3.4; ctx.strokeStyle = o.stroke || 'rgba(7,22,36,0.8)'; ctx.strokeText(txt, x, y); ctx.fillStyle = o.col || '#eef7f7'; ctx.fillText(txt, x, y); ctx.restore(); };

  const HARBOR = ['hb_lang', 'hb_yan', 'hb_su', 'hb_ye', 'hb_fan'];
  const TOWN = ['octopus', 'turtle', 'otter', 'shark', 'captain', 'cormorant', 'whalegran'];
  const VIS = ['vis_kitten', 'vis_seal', 'vis_penguin', 'vis_fox_a', 'vis_fox_b', 'vis_bunny', 'vis_hedgehog', 'vis_redpanda', 'vis_hamster', 'vis_duck'];
  const BEFORE_KEY = { hb_lang: 'hb_lang_full', hb_yan: 'hb_yan_full', hb_su: 'hb_su_full', hb_ye: 'hb_ye_full', hb_fan: 'hb_fan_full', octopus: 'pt_octopus', turtle: 'pt_turtle', otter: 'pt_otter', shark: 'pt_shark', captain: 'pt_captain', cormorant: 'pt_stranger', whalegran: 'pt_whalegran' };

  /* ================================================================ cards */
  const BUILD = {};

  /* ---------- 01 · A vs B overview ---------- */
  BUILD.compare = card => {
    card.className = 'card dX';
    header(card, '01', '两个方向：A 还是 B？', '同一套骨架和眼睛 · 只差线条和配色');
    el('div', 'sub', '<b>A</b> 和团子一模一样的黑墨线；<b>B</b> 线更细更圆、墨色偏暖、衣服用粉彩。团子本人两版都不动。', card);
    el('div', 'colh', '<span></span><span>现在</span><span>A 严格</span><span>B 柔和</span>', card);
    const rows = [['hb_lang', '浪伯', '港湾猫', 'full'], ['hb_ye', '页先生', '港湾猫', 'full'], ['octopus', '章鱼店长', '小镇头像', 'bust'], ['shark', '鲨老板', '小镇头像', 'bust'], ['vis_bunny', '观众', '新设计', 'vis']];
    for (const [id, nm, sm, kind] of rows) {
      const r = el('div', 'row3', null, card); el('div', 'rl', `${nm}<small>${sm}</small>`, r);
      const W = 99, H = 122;
      cv(r, W, H, (ctx, w, h, t) => { panel(ctx, w, h, '#d8cfc0'); if (kind === 'vis') { drawImgFit(ctx, BEF('vx_rabbit'), 6, 8, w - 12, h - 14, { bottom: true }); label(ctx, w / 2, h - 5, '旧·兔子', { s: 12 }); } else drawImgFit(ctx, BEF(BEFORE_KEY[id]), 4, 4, w - 8, h - 8, { bottom: kind === 'full' }); return ok(); });
      for (const d of ['A', 'B']) cv(r, W, H, (ctx, w, h, t) => { panel(ctx, w, h, CAST[id].bg); if (kind === 'bust') bustIn(ctx, id, w / 2, h * 0.5, w, { t, dir: d, noClip: true }); else ch(ctx, id, w / 2 + 4, h - 9, (h - 18) * 0.9, { t, dir: d, keepSize: true }); });
    }
    el('div', 'note', '眼睛、头身比（1 : 1.2）、梨形身子、带肉垫的手、软阴影——<b>两版完全相同</b>；只有线宽、墨色和衣服饱和度不同。', card);
  };

  /* ---------- 02–04 · before / A / B sheets ---------- */
  function cmpRows(card, ids, kind, H) {
    el('div', 'colh', '<span></span><span>现在</span><span>A 严格</span><span>B 柔和</span>', card);
    for (const id of ids) {
      const S = CAST[id], r = el('div', 'row3', null, card); el('div', 'rl', `${S.name.replace(/·.*/, '')}<small>${(S.role || '').split(' · ')[0].slice(0, 4)}</small>`, r);
      const W = 99;
      cv(r, W, H, (ctx, w, h, t) => { panel(ctx, w, h, '#d8cfc0'); drawImgFit(ctx, BEF(BEFORE_KEY[id]), 3, 3, w - 6, h - 6, { bottom: kind === 'full' }); if (id === 'cormorant') label(ctx, w / 2, h - 6, '旧·立绘', { s: 11 }); return ok(); });
      for (const d of ['A', 'B']) cv(r, W, H, (ctx, w, h, t) => {
        panel(ctx, w, h, S.bg);
        if (kind === 'bust') bustIn(ctx, id, w / 2, h * 0.5, w, { t, dir: d, noClip: true });
        else ch(ctx, id, w / 2 + 4, h - 8, (h - 16) * 0.92 / Math.max(0.8, S.size || 1), { t, dir: d, keepSize: true });
      });
    }
  }
  BUILD.cmp_harbor = card => {
    card.className = 'card dX'; header(card, '02', '港湾猫：现在 · A · B', '同一只猫的三个版本');
    cmpRows(card, HARBOR, 'full', 132);
    el('div', 'note', '现在的港湾猫眼睛更小、头更方、线条更细碎；A/B 换成<b>团子同款的眼睛和头型</b>，靠身材、耳朵和衣服区分。', card);
  };
  BUILD.cmp_town1 = card => {
    card.className = 'card dX'; header(card, '03', '小镇 NPC：现在 · A · B（上）', '头像对头像 · 现在只有 SVG 头像');
    cmpRows(card, ['octopus', 'turtle', 'otter', 'shark'], 'bust', 152);
    el('div', 'note', '现在：渐变填色 + 同色细线 + 小黑豆眼；A/B：<b>墨线 + 平涂 + 团子的眼睛</b>。', card);
  };
  BUILD.cmp_town2 = card => {
    card.className = 'card dX'; header(card, '03', '小镇 NPC：现在 · A · B（下）', '船长 · 老墨 · 鲸婆婆');
    cmpRows(card, ['captain', 'cormorant', 'whalegran'], 'bust', 152);
    const g = grid(card, '1fr'); cv(g, 362, 150, (ctx, w, h, t) => { panel(ctx, w, h, '#8fc0d4', { floor: false }); drawImgFit(ctx, BEF('whale_full'), 0, 8, w * 0.34, h - 16); label(ctx, w * 0.17, 18, '现在', { b: true }); for (const [d, x] of [['A', 0.5], ['B', 0.84]]) { ch(ctx, 'whalegran', w * x + 4, h * 0.94, 62, { t, dir: d, pose: 'swim' }); label(ctx, w * x, 18, d, { b: true }); } return ok(); }, '鲸婆婆在海里（潜水场景）');
  };
  BUILD.cmp_vis = card => {
    card.className = 'card dX'; header(card, '04', '观众：现在 · A · B', '旧的是无描边色块小人 → 新的 10 种观众');
    el('div', 'lab', '现在 <em>展馆里的 8 种 + 鱼缸前的剪影</em>', card);
    cv(card, 362, 168, (ctx, w, h) => { panel(ctx, w, h, '#a5876c'); ['rabbit', 'cat', 'calico', 'penguin', 'fox', 'panda', 'hamster', 'otter'].forEach((k, i) => drawImgFit(ctx, BEF('vx_' + k), 4 + i * 44, 22, 44, 74, { bottom: true })); ['cat', 'rabbit', 'otter'].forEach((k, i) => { ctx.fillStyle = '#1c5a68'; ctx.fillRect(0, 100, w, 68); drawImgFit(ctx, BEF('tankvx_' + k), 40 + i * 110, 102, 100, 66, { bottom: true }); }); ctx.fillStyle = '#1c5a68'; ctx.fillRect(0, 100, w, 68); ['cat', 'rabbit', 'otter'].forEach((k, i) => drawImgFit(ctx, BEF('tankvx_' + k), 40 + i * 110, 102, 100, 66, { bottom: true })); return ok(); });
    for (const d of ['A', 'B']) {
      el('div', 'lab', `${DNAME[d]} <em>实际手机大小约 50 px</em>`, card);
      cv(card, 362, 272, (ctx, w, h, t) => {
        panel(ctx, w, h, d === 'A' ? '#cfe2e4' : '#ead9e6', { floor: false });
        VIS.forEach((id, i) => { const col = i % 5, row = Math.floor(i / 5), x = 38 + col * 72, y = 118 + row * 132; ctx.fillStyle = 'rgba(40,30,20,0.12)'; ctx.beginPath(); ctx.ellipse(x, y, 30, 5, 0, 0, Math.PI * 2); ctx.fill(); ch(ctx, id, x + 3, y, hFor(id, 96), { t: t + i * 0.37, dir: d, keepSize: true, pose: ['stand', 'wave', 'heart', 'stand', 'stand', 'photo', 'stand', 'stand', 'wow', 'point'][i] }); label(ctx, x, y + 17, CAST[id].name.replace(/·.*/, '').replace('狐狸情侣', '狐狸'), { s: 12, b: true }); });
      });
    }
  };

  /* ---------- 10–12 · group sheets per direction ---------- */
  function bigFigure(parent, id, W, H, d, o = {}) {
    const S = CAST[id];
    return cv(parent, W, H, (ctx, w, h, t) => {
      panel(ctx, w, h, id === 'tuanzi' ? '#dfe9e6' : S.bg);
      if (S && S.whale) { ch(ctx, id, w * 0.52, h * 0.95, h * 0.5, { t, dir: d, pose: 'swim', expr: o.expr }); return; }
      ch(ctx, id, w / 2 + 6, h - 12, (h - 30) * (o.k || 0.92) / Math.max(0.78, id === 'tuanzi' ? 1 : (S.size || 1)), { t: t + (o.dt || 0), dir: d, keepSize: true, pose: o.pose || 'stand', expr: o.expr });
    }, id === 'tuanzi' ? '团子 <em>参照 · 不改</em>' : `${S.name.replace('狐狸情侣·', '')} <em>${(S.role || '').split(' · ')[0]}</em>`);
  }
  function realStrip(card, ids, d, txt, hAdult = 60, bgCol = '#c9b796') {
    el('div', 'lab', `实际手机大小 <em>${txt}</em>`, card);
    cv(card, 362, Math.round(hAdult * 1.75), (ctx, w, h, t) => {
      panel(ctx, w, h, bgCol, { floor: false }); ctx.fillStyle = rgba('#000000', 0.08); ctx.fillRect(0, h * 0.82, w, h);
      const n = ids.length; ids.forEach((id, i) => ch(ctx, id, (i + 0.5) * w / n + 4, h * 0.88, hFor(id, hAdult), { t: t + i * 0.3, dir: d, keepSize: true, pose: i % 2 && id !== 'tuanzi' ? 'walk' : 'stand' }));
    });
  }
  BUILD.harbor = (card, d) => {
    header(card, d === 'A' ? '10A' : '10B', `港湾 5 只猫 · ${DNAME[d]}`, '站姿全身 · 和团子同一套画法');
    const g1 = grid(card, '1fr 1fr 1fr', 6); for (const id of ['hb_lang', 'hb_yan', 'hb_su']) bigFigure(g1, id, 116, 232, d);
    const g2 = grid(card, '1fr 1fr 1fr', 6); g2.style.marginTop = '4px'; for (const id of ['hb_ye', 'hb_fan', 'tuanzi']) bigFigure(g2, id, 116, 232, d);
    realStrip(card, ['hb_lang', 'hb_yan', 'tuanzi', 'hb_su', 'hb_ye', 'hb_fan'], d, '和港湾场景里一样高（约 60 px）');
    el('div', 'note', '剪影一眼分开：<b>浪伯</b>最高驼背 · <b>颜颜</b>最瘦折耳 · <b>酥饼</b>最圆 · <b>页先生</b>尖耳长围巾 · <b>小帆</b>最小大头。', card);
  };
  BUILD.town1 = (card, d) => {
    header(card, d === 'A' ? '11A' : '11B', `小镇 NPC（上）· ${DNAME[d]}`, '保留物种 · 同一套构造');
    const g = grid(card, '1fr 1fr', 6); for (const id of ['octopus', 'turtle', 'otter', 'shark']) bigFigure(g, id, 175, 300, d);
    el('div', 'note', '章鱼：外套膜当“大头”，触手当腿 · 龟婆婆：龟壳像背包 · 海獭：大胡须垫 · 鲨老板：头顶背鳍 + 小尖牙。', card);
  };
  BUILD.town2 = (card, d) => {
    header(card, d === 'A' ? '11A' : '11B', `小镇 NPC（下）· ${DNAME[d]}`, '船长 · 老墨 · 鲸婆婆');
    const g = grid(card, '1fr 1fr', 6); for (const id of ['captain', 'cormorant']) bigFigure(g, id, 175, 300, d);
    const g2 = grid(card, '1fr', 6); g2.style.marginTop = '4px'; bigFigure(g2, 'whalegran', 362, 236, d);
    realStrip(card, ['octopus', 'turtle', 'otter', 'shark', 'captain', 'cormorant'], d, '小镇地图 / 展馆里约 48 px', 48, '#c9d6a8');
  };
  BUILD.vis1 = (card, d) => {
    header(card, d === 'A' ? '12A' : '12B', `观众（上）· ${DNAME[d]}`, '原创 10 种 · 小尺寸也认得出');
    const g = grid(card, '1fr 1fr 1fr', 6); for (const id of VIS.slice(0, 3)) bigFigure(g, id, 116, 236, d);
    const g2 = grid(card, '1fr 1fr', 6); g2.style.marginTop = '4px'; for (const id of VIS.slice(3, 5)) bigFigure(g2, id, 175, 236, d);
    el('div', 'note', VIS.slice(0, 5).filter(id => id !== 'vis_fox_b').map(id => `<b>${CAST[id].name.replace('·阿橙', '')}</b>：${CAST[id].note.split('。')[0].split('，').slice(0, 2).join('，')}`).join('<br>'), card);
  };
  BUILD.vis2 = (card, d) => {
    header(card, d === 'A' ? '12A' : '12B', `观众（下）· ${DNAME[d]}`, '每种都有一个“远看就认得”的形状');
    const g = grid(card, '1fr 1fr 1fr', 6); for (const id of VIS.slice(5, 8)) bigFigure(g, id, 116, 236, d);
    const g2 = grid(card, '1fr 1fr', 6); g2.style.marginTop = '4px'; for (const id of VIS.slice(8, 10)) bigFigure(g2, id, 175, 236, d);
    el('div', 'note', VIS.slice(5).map(id => `<b>${CAST[id].name}</b>：${CAST[id].note.split('。')[0].split('，').slice(0, 2).join('，')}`).join('<br>'), card);
  };

  /* ---------- 13 · walk cycles / 14 · reactions (real scale) ---------- */
  BUILD.walk = (card, d) => {
    header(card, d === 'A' ? '13A' : '13B', `观众走路循环 · ${DNAME[d]}`, '8 帧中取 6 帧 · 实际手机大小');
    const frames = [0, 1, 2, 4, 5, 6];
    for (const id of VIS) {
      const r = el('div', 'row3', null, card); r.style.gridTemplateColumns = '64px 1fr'; r.style.marginBottom = '2px';
      el('div', 'rl', CAST[id].name.replace('狐狸情侣·', '狐·').replace('摄影师', '').replace('背包客', '').replace('爷爷', '爷爷'), r);
      cv(r, 292, 66, (ctx, w, h) => { panel(ctx, w, h, d === 'A' ? '#cfe2e4' : '#ead9e6', { floor: false }); ctx.fillStyle = 'rgba(40,30,20,0.1)'; ctx.fillRect(0, h - 9, w, 9); frames.forEach((f, i) => ch(ctx, id, 24 + i * 49, h - 7, hFor(id, 52), { t: f / 8 / 1.5 + 0.001, dir: d, keepSize: true, pose: 'walk' })); });
    }
    el('div', 'note', '走路：脚一抬一落 + 身体上下 2 单位 + 尾巴摆；<b>和团子的走路是同一套代码</b>。', card);
  };
  BUILD.react = (card, d) => {
    header(card, d === 'A' ? '14A' : '14B', `观众反应 · ${DNAME[d]}`, '待机 · 哇！· 喜欢 · 拍照 · 指给你看');
    el('div', 'colh', '<span></span><span style="color:#eef7f7">待机</span><span style="color:#ffd34d">哇！</span><span style="color:#ff8fab">喜欢</span>', card).style.display = 'none';
    const hd = el('div', 'row3', null, card); hd.style.gridTemplateColumns = '64px repeat(5, 1fr)'; hd.innerHTML = '<span></span>' + ['待机', '哇！', '喜欢', '拍照', '指'].map(s => `<span style="text-align:center;font-weight:700;font-size:14px">${s}</span>`).join('');
    const poses = ['stand', 'wow', 'heart', 'photo', 'point'];
    for (const id of VIS) {
      const r = el('div', 'row3', null, card); r.style.gridTemplateColumns = '64px 1fr'; r.style.marginBottom = '2px';
      el('div', 'rl', CAST[id].name.replace('狐狸情侣·', '狐·').replace('摄影师', '').replace('背包客', ''), r);
      cv(r, 292, 66, (ctx, w, h, t) => { panel(ctx, w, h, d === 'A' ? '#cfe2e4' : '#ead9e6', { floor: false }); poses.forEach((p, i) => ch(ctx, id, 30 + i * 58, h - 6, hFor(id, 50), { t: t + i * 0.21 + (p === 'photo' ? 0.4 : 0), dir: d, keepSize: true, pose: p })); });
    }
  };

  /* ---------- 20 · expressions (2 characters per card) ---------- */
  const EXPR_PAIRS = [['hb_lang', 'hb_yan'], ['hb_su', 'hb_ye'], ['hb_fan', 'tuanzi'], ['octopus', 'turtle'], ['otter', 'shark'], ['captain', 'cormorant'], ['whalegran', 'vis_kitten'], ['vis_seal', 'vis_penguin'], ['vis_fox_a', 'vis_fox_b'], ['vis_bunny', 'vis_hedgehog'], ['vis_redpanda', 'vis_hamster'], ['vis_duck']];
  const CAT_EXPR = ['drowsy', 'happy', 'surprise', 'serious', 'sad', 'smug'];
  BUILD.expr = (card, d) => {
    const n = +(Q.get('n') || 1), pair = EXPR_PAIRS[n - 1] || EXPR_PAIRS[0];
    header(card, `2${String(n).padStart(2, '0')}${d}`, `表情 · ${pair.map(id => id === 'tuanzi' ? '团子' : CAST[id].name.replace('狐狸情侣·', '')).join(' & ')}`, `${DNAME[d]} · 半身像`);
    for (const id of pair) {
      const S = CAST[id] || null, exprs = S ? S.exprs : CAT_EXPR;
      el('div', 'who', `<b>${S ? S.name : '团子'}</b><span>${S ? S.role : '主角 · 参照（两版都不改）'}</span><i>${S ? S.group === 'harbor' ? '港湾' : S.group === 'town' ? '小镇' : '观众' : '主角'}</i>`, card);
      const g = grid(card, '1fr 1fr 1fr', 6);
      exprs.forEach((e, i) => cv(g, 116, 112, (ctx, w, h, t) => {
        panel(ctx, w, h, S ? S.bg : '#dfe9e6', { floor: false });
        if (!S) { Cat.portrait(ctx, w / 2, h * 0.56, w * 0.66, { expr: e, t: 1.3 + i, noBlink: true }); return; }
        const pose = S.group === 'visitor' && ['photo', 'point', 'wow', 'love'].includes(e) ? { photo: 'photo', point: 'point', wow: 'wow', love: 'heart' }[e] : 'stand';
        bustIn(ctx, id, w / 2, h / 2, Math.min(w, h) + 4, { t: 1.3 + i * 0.4, dir: d, expr: e, noBlink: true, pose, noClip: true });
      }, CK.EXPR_NAME[e] || e));
    }
  };

  /* ---------- 30–34 · in-scene (real phone scale, cropped from 390-wide screenshots) ---------- */
  function sceneRow(card, labTxt, H, draw) {
    el('div', 'lab', labTxt, card);
    return cv(card, 362, H, (ctx, w, h, t) => { const r = draw(ctx, w, h, t); return r !== false && ok(); });
  }
  /** Crop of a 780×1688 screenshot (2×) at CSS coords [sx, sy] → canvas at 1:1 CSS scale. */
  function crop(ctx, im, sx, sy, w, h) { if (!im.complete || !im.naturalWidth) return false; ctx.drawImage(im, sx * 2, sy * 2, w * 2, h * 2, 0, 0, w, h); return true; }
  function sceneCard(card, tag, title, small, src, cropY, H, place, note) {
    card.className = 'card dX'; header(card, tag, title, small);
    sceneRow(card, '现在 <em>游戏截图原样</em>', H, (ctx, w, h) => crop(ctx, img('bg/before_' + src + '.jpg'), 14, cropY, w, h));
    for (const d of ['A', 'B']) sceneRow(card, `${DNAME[d]} <em>同一背景 · 同样大小</em>`, H, (ctx, w, h, t) => { if (!crop(ctx, img('bg/bg_' + src + '.jpg'), 14, cropY, w, h)) return false; place(ctx, w, h, t, d); });
    if (note) el('div', 'note', note, card);
  }
  BUILD.scene_harbor = card => sceneCard(card, '30', '场景 · 猫邻港湾', '真实手机比例 · 背景是游戏截图', 'harbor', 402, 222, (ctx, w, h, t, d) => {
    const y = 548 - 402, H = 92;
    [['hb_yan', 16, 1], ['hb_lang', 92, 1], ['tuanzi', 160, 1], ['hb_su', 222, -1], ['hb_ye', 290, -1], ['hb_fan', 340, -1]].forEach(([id, x, f], i) => ch(ctx, id, x, y + (i % 2) * 6, hFor(id, H), { t: t + i * 0.4, dir: d, facing: f, keepSize: true, pose: id === 'hb_su' ? 'act' : id === 'hb_lang' ? 'act' : 'stand', cat: { pose: 'idle', facing: 1 } }));
  }, '团子站在五只猫中间——<b>线条、眼睛、身高比例都对得上</b>，不再像两个游戏的角色。');
  BUILD.scene_town = card => sceneCard(card, '31', '场景 · 小镇地图', 'NPC 站在各自的店门口（约 40 px）', 'town', 388, 222, (ctx, w, h, t, d) => {
    const oy = 388, H = 40;
    [['octopus', 250, 434], ['otter', 350, 470], ['turtle', 112, 504], ['shark', 296, 548], ['captain', 70, 588], ['cormorant', 226, 600]].forEach(([id, x, y], i) => ch(ctx, id, x - 14, y - oy, hFor(id, H), { t: t + i * 0.5, dir: d, keepSize: true, pose: i % 3 === 1 ? 'wave' : 'stand', facing: x > 200 ? -1 : 1 }));
  }, '现在地图上只有建筑和名牌；新画法的 NPC 在 40 px 也能认出是谁（帽子 + 物种轮廓）。');
  BUILD.scene_shop = card => {
    card.className = 'card dX'; header(card, '31b', '场景 · 商店头像', '对话框里的头像（64 px）');
    sceneRow(card, '现在 <em>游戏截图原样</em>', 176, (ctx, w, h) => crop(ctx, img('bg/before_shop.jpg'), 14, 118, w, h));
    for (const d of ['A', 'B']) sceneRow(card, DNAME[d], 176, (ctx, w, h, t) => { if (!crop(ctx, img('bg/before_shop.jpg'), 14, 118, w, h)) return false; ctx.save(); ctx.beginPath(); ctx.arc(55 - 14 + 0.5, 164 - 118, 32.5, 0, Math.PI * 2); ctx.fillStyle = '#fff4ee'; ctx.fill(); ctx.clip(); bustIn(ctx, 'octopus', 41.5, 48, 72, { t, dir: d, expr: 'talk', noClip: true }); ctx.restore(); });
    el('div', 'lab', '同一个对话框换人 <em>A / B 各 4 个</em>', card);
    cv(card, 362, 130, (ctx, w, h, t) => { panel(ctx, w, h, '#3b2c22', { floor: false }); ['turtle', 'otter', 'captain', 'shark'].forEach((id, i) => { for (const [d, row] of [['A', 0], ['B', 1]]) { const cx = 46 + i * 90, cy = 33 + row * 64; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.fillStyle = mix(CAST[id].bg, '#ffffff', 0.3); ctx.fill(); ctx.clip(); bustIn(ctx, id, cx, cy + 2, 62, { t: t + i, dir: d, noClip: true }); ctx.restore(); label(ctx, cx + 36, cy + 5, d, { b: true, s: 12 }); } }); });
  };
  BUILD.scene_tank = card => sceneCard(card, '32', '场景 · 鱼缸前的观众', '09:00 开门后，观众贴着玻璃看鱼', 'tank', 470, 222, (ctx, w, h, t, d) => {
    const base = h + 30; // they stand below the glass edge: only the upper body shows
    const tint = 'rgba(40,110,140,0.22)';
    [['vis_kitten', 30, 'wow', 1], ['vis_bunny', 108, 'photo', 1], ['vis_seal', 196, 'heart', -1], ['vis_penguin', 270, 'point', -1], ['vis_fox_b', 334, 'heart', -1]].forEach(([id, x, p, f], i) => ch(ctx, id, x, base, hFor(id, 132), { t: t + i * 0.6, dir: d, keepSize: true, pose: p, facing: f, tint }));
  }, '从鱼缸里往外看：观众<b>正脸贴着玻璃</b>，带一点水色；哇 / 喜欢 / 拍照 / 指，四种反应轮流出现。现在的工具栏会挡住下半身，所以只露上半身。');
  BUILD.scene_expo = card => sceneCard(card, '33', '场景 · 水族馆展馆', '走廊里逛展的观众（约 50 px）', 'expo', 236, 190, (ctx, w, h, t, d) => {
    const oy = 236;
    [['vis_duck', 30, 352, 'stand', 1], ['vis_penguin', 76, 366, 'walk', 1], ['vis_penguin', 100, 372, 'walk', 1], ['vis_fox_a', 160, 350, 'heart', 1], ['vis_fox_b', 186, 352, 'heart', -1], ['vis_hedgehog', 238, 378, 'point', 1], ['vis_bunny', 290, 356, 'photo', 1], ['vis_redpanda', 340, 384, 'walk', -1]].forEach(([id, x, y, p, f], i) => ch(ctx, id, x, y - oy, hFor(id, 54), { t: t + i * 0.45, dir: d, keepSize: true, pose: p, facing: f }));
  }, '每个观众远看就认得：鸭子的墨镜、企鹅的小黄帽、狐狸的大尾巴、兔子的相机。');
  BUILD.scene_dive = card => {
    card.className = 'card dX'; header(card, '34', '场景 · 开放海洋的鲸婆婆', '潜水时遇见她 · 团子游在旁边');
    const bg = img('../cat_proto2/bg/bg_dive.jpg');
    sceneRow(card, '现在 <em>游戏里的鲸 + 团子</em>', 222, (ctx, w, h, t) => { if (!crop(ctx, bg, 14, 300, w, h)) return false; drawImgFit(ctx, BEF('whale_full'), 70, 10, 290, 170); Cat.draw(ctx, 70, 150, { pose: 'swim', t: 1.3, scale: 0.62, phase: 3, lantern: false }); });
    for (const d of ['A', 'B']) sceneRow(card, DNAME[d], 222, (ctx, w, h, t) => { if (!crop(ctx, bg, 14, 300, w, h)) return false; ch(ctx, 'whalegran', 210, 182, 92, { t, dir: d, pose: 'swim', expr: 'happy' }); Cat.draw(ctx, 64, 150, { pose: 'swim', t: 1.3, scale: 0.62, phase: 3, lantern: false }); });
    el('div', 'note', '鲸婆婆和团子用<b>同一种眼睛</b>，所以在海里对话时是“一个世界的”。', card);
  };

  /* ---------- 05 · construction rules ---------- */
  BUILD.rules = card => {
    card.className = 'card dX'; header(card, '05', '统一画法：所有角色共用的 5 条', '从团子 4B 抄来的构造');
    const rules = [['① 头身比 1 : 1.2', '头中心 −80，身子 −61 到 −12；小孩头 ×1.15、身子 ×0.8'], ['② 团子的眼睛', '大椭圆眼 + 渐变虹膜 + 半眯眼皮线 + 眼角小勾 + 两个高光'], ['③ 梨形身子 + 肉垫手', '同一条身体轮廓；手是团子的“小馒头”爪，脚有两道趾缝'], ['④ 墨线', 'A：#14191f 粗细变化墨线；B：#3d2f3e 更细更顺'], ['⑤ 平涂 + 软阴影', '右下一块深色、左上一点亮光，加纸纹']];
    const g = grid(card, '1fr 1fr', 6);
    for (const d of ['A', 'B']) cv(g, 178, 210, (ctx, w, h, t) => { panel(ctx, w, h, d === 'A' ? '#dfe9e6' : '#efe4ee'); bustIn(ctx, 'hb_lang', w / 2, h / 2 - 6, 196, { t, dir: d, noClip: true, noBlink: true }); label(ctx, 18, 24, d, { b: true, s: 18, al: 'left' }); }, d === 'A' ? 'A：粗墨线' : 'B：细暖线 + 粉彩');
    el('div', 'note', rules.map(([a, b]) => `<b>${a}</b>　${b}`).join('<br>'), card);
    const g2 = grid(card, '1fr', 6); g2.style.marginTop = '6px';
    cv(g2, 362, 150, (ctx, w, h, t) => { panel(ctx, w, h, '#e9e2d4'); ch(ctx, 'tuanzi', 40, h - 12, 120, { t }); ['hb_su', 'octopus', 'turtle', 'vis_penguin', 'vis_hedgehog'].forEach((id, i) => ch(ctx, id, 102 + i * 54, h - 12, hFor(id, 120) * 0.98, { t: t + i, dir: 'A', keepSize: true })); }, '同一个比例尺：团子 · 酥饼 · 章鱼 · 龟婆婆 · 企鹅 · 刺猬');
  };

  /* ---------- index ---------- */
  const CARD_LIST = [
    ['compare', null, '01 A vs B'], ['rules', null, '05 画法'], ['cmp_harbor', null, '02 港湾对比'], ['cmp_town1', null, '03 NPC对比上'], ['cmp_town2', null, '03 NPC对比下'], ['cmp_vis', null, '04 观众对比'],
    ['harbor', 'A', '10A'], ['harbor', 'B', '10B'], ['town1', 'A', '11A上'], ['town2', 'A', '11A下'], ['town1', 'B', '11B上'], ['town2', 'B', '11B下'],
    ['vis1', 'A', '12A上'], ['vis2', 'A', '12A下'], ['vis1', 'B', '12B上'], ['vis2', 'B', '12B下'], ['walk', 'A', '13A走'], ['walk', 'B', '13B走'], ['react', 'A', '14A反应'], ['react', 'B', '14B反应'],
    ['expr', 'A', '表情A'], ['expr', 'B', '表情B'],
    ['scene_harbor', null, '30港湾'], ['scene_town', null, '31小镇'], ['scene_shop', null, '31b商店'], ['scene_tank', null, '32鱼缸'], ['scene_expo', null, '33展馆'], ['scene_dive', null, '34鲸'],
  ];
  const cardId = Q.get('card') || 'compare', d = Q.get('d') || 'A';
  if (Q.get('shot')) document.body.classList.add('shot');
  const cbar = document.getElementById('cbar'), dbar = document.getElementById('dbar');
  const go = (c, dd, n) => { const q = new URLSearchParams(location.search); q.set('card', c); if (dd) q.set('d', dd); if (n) q.set('n', n); location.search = q.toString(); };
  for (const [c, dd, lab] of CARD_LIST) { const b = el('button', c === cardId && (!dd || dd === d) ? 'on' : '', lab, cbar); b.onclick = () => go(c, dd); }
  if (cardId === 'expr') EXPR_PAIRS.forEach((p, i) => { const b = el('button', +(Q.get('n') || 1) === i + 1 ? 'on' : '', p.map(id => id === 'tuanzi' ? '团子' : CAST[id].name.replace('狐狸情侣·', '')).join('&'), dbar); b.onclick = () => go('expr', d, i + 1); });
  const root = document.getElementById('root');
  const card = el('section', 'card d' + d, null, root);
  (BUILD[cardId] || BUILD.compare)(card, d);
  requestAnimationFrame(frame);
  window.__ready = () => items.every(it => it.done) && ok();
  window.__errors = () => items.filter(it => it.err).map(it => String(it.err.stack || it.err)).concat(window.__drawErr || []);
  window.__exprPairs = EXPR_PAIRS.length;
})();
