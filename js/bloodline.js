'use strict';
// AquaWorld — V5-G 血脉觉醒和鱼的成长：纯血代数、觉醒外观、等级看得见、亲昵行为、给鱼起名
/* ==========================================================================
   V5-G — BLOODLINES, LEVELS, TAMENESS, NAMES
   Loaded last. Everything here wraps existing functions at runtime; the shared files only carry
   tiny hooks marked // V5-G (species2 signature / phenotype, two thumbnail "like" objects, the
   tank tap, the home archway fish, fish-show entry line, exhibit thumbnails).

   Bloodline ("纯血代数"): a line is one species wearing one pattern (key = type|pattern name).
     wild / unknown parents → 1;  both parents share the child's key → max(parent depths) + 1;
     anything else → 1 (the line starts over). Depth 5 = 觉醒 (awakened).
     Depth is DERIVED from the lineage snapshots every fish already saves (parentA / parentB);
     ancestorSnap() is wrapped so each snapshot also stores { bl, aw }, which keeps the count exact
     across any number of generations. v4 saves (snapshots without bl) count from what they have.
   Awakened look by family (Bloodline.style): dragon 龙鳞金辉 · veil 仙鳍流光 · star 星屑夜光 ·
     ink 水墨留痕 · prism 珊瑚霞彩 · frost 霜晶冰华 — a phenotype change (Fish 2.0 texture) plus a
     light aura drawn around drawFish (glow sprite + a few particles / a trail; cheap on phones).
   Bonuses: sell ×2, fish-show +8, aquarium appeal ×1.5 (home tank) / exhibit value ×2, codex 「觉醒」.

   Levels (1–5, FISH_XP_THRESHOLDS): bigger (+3.5 %/lv), glossier and more saturated (phenotype),
     Lv 5 wears a small crown sparkle. XP: feeding (+2, 5×/day), petting a tame fish (+1.5, 8×/day),
     a happy day in the tank (+10), a day on show in an exhibit (+6), plus the old slow trickle.
     Effects: aquarium appeal (+6 %/lv), exhibit value (+5 %/lv), show score (+1/lv), breeding (+4 % eggs/lv).
   Tameness tiers (1.0 DESIGN §6.1): <20 flees · 20–49 drifts away · 50–74 stays and wags ·
     75+ follows your finger / cursor and swims to a tap · 100 does a twirl trick. At home, tame fish
     crowd the glass of the archway tank when 团子 walks by.
   Names: detail card input (16 px, enterkeyhint, no autocorrect: iOS-friendly) + 「随机取名」.

   State (saved via SaveSystem.save / migrate wraps): gs.bloodline = {
     v, awakened:{ [type]: { day, name, genes, style, id, key } }, best:{ [type]: depth },
     diary:false, diaryDay, seen:[fishId…] }
   ========================================================================== */
const BL = { AWAKEN: 5, DIARY: 3, LV_MAX: 5, SIZE_PER_LV: 0.035,
  XP_FEED: 2, FEED_PER_DAY: 5, XP_PET: 1.5, PET_PER_DAY: 8, XP_HAPPY_DAY: 10, XP_EXHIBIT_DAY: 6,
  SELL_MULT: 2, SHOW_BONUS: 8, APPEAL_MULT: 1.5, EXPO_MULT: 2,
  // V5-I: collectors pay the 觉醒 premium for the first few of a line; each one of the same line sold in the last
  // SELL_WINDOW game days shrinks it (×2 → ×1.7 → ×1.49 → …). An awakened pair (or a 4th-gen × wild cross) breeds
  // awakened babies every clutch, and selling them all at ×2 had become a third of a player's income.
  SELL_DECAY: 0.7, SELL_WINDOW: 7 };

const BL_STYLES = {
  dragon: { name: '龙鳞金辉', color: '#ffd36a', glow: 'rgba(255,200,90,1)',  desc: '鳞片变成一枚枚金色的龙鳞，游动时金光一路闪过去。' },
  veil:   { name: '仙鳍流光', color: '#ffc8f2', glow: 'rgba(255,190,240,1)', desc: '鳍边亮起一圈柔光，身后拖着一条淡淡的光带。' },
  star:   { name: '星屑夜光', color: '#a9c8ff', glow: 'rgba(150,190,255,1)', desc: '身边绕着一圈细碎的星光，像把夜空披在身上。' },
  ink:    { name: '水墨留痕', color: '#c9d3e6', glow: 'rgba(60,80,120,1)',   desc: '身上晕开水墨纹，游过的地方留下一缕缕墨痕。' },
  prism:  { name: '珊瑚霞彩', color: '#ffb0a0', glow: 'rgba(255,170,150,1)', desc: '鳞片泛起七彩霞光，换个角度就换一种颜色。' },
  frost:  { name: '霜晶冰华', color: '#d4f2ff', glow: 'rgba(200,240,255,1)', desc: '通体像结了一层薄霜，身边飘着细小的冰晶。' },
};
const BL_DRAGON_IDS = new Set([7, 14, 18, 19, 31, 32, 38]);
const BL_NAMES = ['小橘', '团团', '糯米', '汤圆', '布丁', '豆包', '芝麻', '年糕', '麻薯', '奶茶', '可可', '泡芙', '果冻', '阿福',
  '招财', '元宝', '小满', '春卷', '花卷', '饺子', '栗子', '柚子', '桃桃', '莓莓', '樱桃', '西瓜', '波波', '泡泡', '咕噜', '球球',
  '闪闪', '星星', '月牙', '云朵', '小雨', '雪球', '蓝莓', '抹茶', '豆花', '酥酥', '甜甜', '小呆', '嘟嘟', '乐乐', '毛豆', '土豆',
  '地瓜', '南瓜', '海苔', '鱼丸', '虾饺', '锦锦', '小鳞', '丸子', '米粒', '橙橙', '小金', '花花', '圆圆', '胖丁', '小葵', '果果'];
const BL_GRAND_NAMES = { dragon: ['金鳞', '青龙', '小龙', '鎏金', '龙宝'], veil: ['霓裳', '流光', '仙仙', '羽衣', '飘飘'],
  star: ['星河', '银河', '小星', '夜光', '萤萤'], ink: ['墨韵', '小墨', '砚台', '墨墨', '烟雨'],
  prism: ['霞霞', '彩虹', '小霞', '琉璃', '虹虹'], frost: ['霜华', '冰糖', '雪雪', '小霜', '冰晶'] };
const BL_TAME_TIERS = [ // [min, label, what it does]
  [0, '怕生', '一点就逃'], [20, '好奇', '会慢慢游开'], [50, '安心', '摸摸会摆尾，不逃跑'],
  [75, '黏人', '跟着手指游，点哪儿游到哪儿'], [100, '最亲', '摸摸会表演转圈圈'],
];

const Bloodline = {
  /* ---------- state ---------- */
  st(gs = (typeof Game !== 'undefined' && Game.state)) {
    if (!gs) return null;
    let s = gs.bloodline;
    if (!s || typeof s !== 'object') s = gs.bloodline = {};
    s.v = 1;
    if (!s.awakened || typeof s.awakened !== 'object') s.awakened = {};
    if (!s.best || typeof s.best !== 'object') s.best = {};
    if (!Array.isArray(s.seen)) s.seen = [];
    s.diary = !!s.diary;
    return s;
  },

  /* ---------- lineage ---------- */
  _keyC: new Map(), _keyO: new WeakMap(), _depC: new WeakMap(),
  _src(f) { return (f && f._src) || f; },
  _type(s) { return s ? (s.type ?? s.def?.id) : null; },
  _genome(s) {
    if (!s) return null;
    try { return typeof s.genes === 'string' ? snapGenome(s) : genomeOf(s); } catch (e) { return null; }
  },
  /** Line key: species + expressed pattern. '' when it cannot be read. */
  key(f) {
    const s = this._src(f), type = this._type(s);
    if (!s || !FISH_TYPES[type]) return '';
    const gs = typeof s.genes === 'string' ? type + '#' + s.genes : null, go = !gs && s.genes && typeof s.genes === 'object' ? s.genes : null;
    if (gs) { const c = this._keyC.get(gs); if (c) return c; }
    else if (go) { const c = this._keyO.get(go); if (c && c.t === type) return c.k; }
    const g = this._genome(s); if (!g) return '';
    let pat = '素';
    try { const e = Genetics2.express(g); pat = e.pattern.name || (e.pattern.type !== 'none' ? e.pattern.type : '素'); } catch (e) { /* */ }
    const k = type + '|' + pat;
    if (gs) { if (this._keyC.size > 4000) this._keyC.clear(); this._keyC.set(gs, k); }
    else if (go) this._keyO.set(go, { t: type, k });
    return k;
  },
  /** Pure-line depth (第 N 代纯血). */
  depth(f, guard = 0) {
    const s = this._src(f); if (!s || typeof s !== 'object') return 0;
    if (typeof s.genes === 'string' && Number.isFinite(s.bl)) return Math.max(1, s.bl | 0); // a V5 snapshot
    const A = s.parentA, B = s.parentB;
    if (!A || !B || guard > 6) return Number.isFinite(s.bl) ? Math.max(1, s.bl | 0) : 1;
    const c = this._depC.get(s);
    if (c && c.a === A && c.b === B && c.g === s.genes && c.t === s.type) return c.v;
    const k = this.key(s);
    let v = 1;
    if (k && k === this.key(A) && k === this.key(B)) v = Math.max(this.depth(A, guard + 1), this.depth(B, guard + 1)) + 1;
    this._depC.set(s, { a: A, b: B, g: s.genes, t: s.type, v });
    return v;
  },
  awakened(f) { return !!this.awStyle(f); },
  /** V5-Q: line depth of a breed-room egg or fry (eggs carry offType instead of type). */
  pendingDepth(o) {
    if (!o) return 0;
    if (o.type != null) return this.depth(o);
    let sh = o._v5qShim;
    if (!sh || sh.genes !== o.genes) sh = this._np(o, '_v5qShim', { type: o.offType, genes: o.genes, parentA: o.parentA || null, parentB: o.parentB || null });
    return sh ? this.depth(sh) : 0;
  },
  /** V5-Q: 「纯N」 / 「将觉醒」 for an egg or fry ('' for a fresh line). */
  genLabel(o) { const d = this.pendingDepth(o); return d >= BL.AWAKEN ? '将觉醒' : d >= 2 ? '纯' + d : ''; },
  genChip(o) {
    const d = this.pendingDepth(o); if (d < 2) return '';
    const aw = d >= BL.AWAKEN, st = aw ? this.style(o.type ?? o.offType) : '';
    return aw ? `<span class="bl-aw-mini bl-st-${st} v5q-gen" title="第 ${d} 代纯血：长大后觉醒「${BL_STYLES[st]?.name || ''}」">将觉醒</span>`
      : `<span class="bl-pure-mini v5q-gen" title="第 ${d} 代纯血（${BL.AWAKEN} 代觉醒）">纯${d}</span>`;
  },
  /** Awakened family of a species. */
  style(type) {
    type = Number(type);
    if (BL_DRAGON_IDS.has(type)) return 'dragon';
    const def = FISH_TYPES[type] || {}, I = (typeof FISH_INFO !== 'undefined' && FISH_INFO[type]) || {}, z = I.zones || [];
    const plan = (typeof SPECIES2 !== 'undefined' && SPECIES2[type] && SPECIES2[type].plan) || 'fish';
    if (plan === 'eel' || plan === 'seahorse' || plan === 'ray' || plan === 'slug' || def.shape === 'eel') return 'ink';
    if (I.group === 'deep') return 'star';
    if (I.group === 'reef') return 'prism';
    if (I.group === 'freshwater') return 'veil';
    if (z.includes('tropical')) return 'prism';
    if (z.includes('deep')) return 'star';
    return 'frost'; // coastal / pelagic / polar
  },
  /** '' or the awakened style of a fish / data / snapshot / thumbnail stand-in. */
  awStyle(f) {
    if (!f) return '';
    if (typeof f.aw === 'string') return f.aw;
    const s = this._src(f);
    if (s !== f && typeof s.aw === 'string') return s.aw;
    if (typeof s.genes === 'string' && typeof s.aw === 'string') return s.aw;
    return this.depth(s) >= BL.AWAKEN ? this.style(this._type(s)) : '';
  },
  lineName(f) {
    const k = this.key(f); if (!k) return '';
    const [type, pat] = k.split('|');
    return `${FISH_TYPES[type]?.name || '鱼'}·${pat === '素' ? '素色' : pat}`;
  },
  lv(f) { return Math.max(1, Math.min(BL.LV_MAX, Math.round(Number(f && (f.level ?? f._src?.level)) || 1))); },

  /* ---------- V5-I: the 觉醒 sale premium saturates per line ---------- */
  _sold(gs = (typeof Game !== 'undefined' && Game.state)) {
    const s = this.st(gs); if (!s) return null;
    if (!s.sold || typeof s.sold !== 'object' || Array.isArray(s.sold)) s.sold = {};
    const d = this._day();
    for (const k of Object.keys(s.sold)) { const a = Array.isArray(s.sold[k]) ? s.sold[k].filter(x => Number.isFinite(x) && d - x < BL.SELL_WINDOW) : []; if (a.length) s.sold[k] = a; else delete s.sold[k]; }
    return s.sold;
  },
  _batch: null, // Map line key → awakened fish of that line already priced in this sale (sell-all)
  /** Sale multiplier of an awakened fish right now (1 for others). */
  saleMult(f) {
    if (!f || !this.awakened(f)) return 1;
    const k = this.key(f), sold = this._sold();
    const n = ((sold && sold[k]) || []).length + (this._batch ? this._batch.get(k) || 0 : 0);
    return 1 + (BL.SELL_MULT - 1) * Math.pow(BL.SELL_DECAY, n);
  },
  /** An awakened fish was sold: it counts against its line's premium for SELL_WINDOW days. */
  noteSale(f) {
    if (!f || !this.awakened(f)) return;
    const sold = this._sold(); if (!sold) return;
    const k = this.key(f); (sold[k] = sold[k] || []).push(this._day());
  },

  /* ---------- look: Fish 2.0 phenotype + cache signature (called from species2.js) ---------- */
  sig(f) {
    if (!f) return '';
    const lv = this.lv(f), aw = this.awStyle(f);
    return (lv > 1 ? '|L' + lv : '') + (aw ? '|A' + aw : '');
  },
  applyLook(p, f) {
    if (!p || !f) return p;
    const lv = this.lv(f), aw = this.awStyle(f);
    const cl = (x, a, b) => x < a ? a : x > b ? b : x;
    if (lv > 1) { // more saturated, glossier
      const k = lv - 1;
      for (const c of [p.base, p.second, p.fin, p.tailColor]) if (c && typeof c === 'object') c.s = cl(c.s + (c.s > 12 ? 5 * k : 0), 0, 100);
      p.metallic = Math.min(0.85, (p.metallic || 0) + 0.06 * k);
      if (lv >= 4) p.glints = Math.max(p.glints || 0, 2 * (lv - 3));
    }
    if (!aw) return p;
    const sp = p.special || (p.special = {});
    const H = c => ({ h: c.h, s: c.s, l: c.l });
    switch (aw) {
      case 'dragon':
        sp.iridescent = true; p.metallic = Math.max(p.metallic || 0, 0.75);
        p.pattern2 = { type: 'reticulate', scale: 1.05, intensity: 0.9, color: { h: 42, s: 85, l: 46 }, shine: '#ffe08a', seed: (p.pattern?.seed || 7) + 23 };
        p.finEdge = { h: 45, s: 95, l: 64 };
        break;
      case 'veil':
        p.finEdge = { h: (p.base.h + 330) % 360, s: 95, l: 84 }; p.finAlpha = Math.max(p.finAlpha || 0.62, 0.78);
        p.finLen = (p.finLen || 1) * 1.12; sp.sparkle = true;
        if (p.tail && p.tail.len) p.tail.len *= 1.1;
        break;
      case 'star':
        sp.glow = true; sp.sparkle = true; sp.glowHue = 215;
        p.second = { h: 230, s: 45, l: Math.min(p.second?.l ?? 30, 24) };
        p.finEdge = { h: 210, s: 90, l: 80 };
        break;
      case 'ink':
        p.base = { h: 40, s: 18, l: cl(p.base.l + 30, 70, 90) }; // rice-paper body…
        p.second = { h: 222, s: 16, l: 16 };
        if (p.belly) p.belly = { h: 40, s: 20, l: 94 };
        p.pattern2 = { type: 'marble', scale: 1.15, intensity: 0.8, color: { h: 222, s: 18, l: 12 }, seed: (p.pattern?.seed || 5) + 41 }; // …washed with ink
        if (p.pattern) p.pattern.intensity = (p.pattern.intensity ?? 1) * 0.6;
        p.finEdge = { h: 222, s: 20, l: 14 }; if (p.fin) p.fin = { h: 220, s: 8, l: 78 };
        if (p.tailColor) p.tailColor = { h: 220, s: 10, l: 70 };
        break;
      case 'prism':
        sp.iridescent = true; p.metallic = Math.max(p.metallic || 0, 0.45);
        p.finEdge = { h: (p.base.h + 140) % 360, s: 92, l: 70 };
        break;
      case 'frost':
        p.base = { h: p.base.h, s: p.base.s * 0.6, l: cl(p.base.l + 14, 40, 90) };
        if (p.belly) p.belly = { h: 200, s: 30, l: 95 };
        p.metallic = Math.max(p.metallic || 0, 0.55); sp.sparkle = true;
        p.finEdge = { h: 195, s: 85, l: 90 };
        break;
    }
    if (p.pattern2) for (const k of ['color', 'third']) if (p.pattern2[k] && typeof p.pattern2[k] === 'object') p.pattern2[k] = H(p.pattern2[k]);
    return p;
  },

  /* ---------- drawing around drawFish ---------- */
  /** V5-Q: screen px per world unit on a live (on-screen) canvas; 0 for offscreen bitmaps (thumbnails keep their look). */
  _px(ctx) {
    const c = ctx && ctx.canvas; if (!c || !c.clientWidth || !ctx.getTransform) return 0;
    const m = ctx.getTransform(); return Math.hypot(m.a, m.b) / (c.width / c.clientWidth);
  },
  /** V5-Q: how much to lift a small fish's effects so they read on a phone (0 at ≥ 44 screen px, 1 when tiny). */
  _small(ctx, R) { const px = this._px(ctx); return px ? Math.max(0, Math.min(1, (44 - R * px) / 26)) : 0; },
  _gs(f) { const bs = f.birthScale || 0.6; return bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1); },
  _lite() { return typeof Quality !== 'undefined' && Quality.level === '低'; },
  _np(f, k, v) { if (Object.isExtensible(f)) Object.defineProperty(f, k, { value: v, writable: true, configurable: true, enumerable: false }); return v; },
  _star4(ctx, x, y, r, a) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r * a, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r * a, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); },
  _diamond(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.6, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.6, y); ctx.closePath(); ctx.fill(); },
  _flake(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) { const a = rot + i * Math.PI / 3, c = Math.cos(a) * r, s = Math.sin(a) * r; ctx.moveTo(x - c, y - s); ctx.lineTo(x + c, y + s); }
    ctx.stroke();
  },
  /** Trail sample (world coords) for veil ribbons / ink blots; skipped for fish drawn at a translated origin. */
  _trail(f, R, dt, aw) {
    if (!(dt > 0) || (f.x === 0 && f.y === 0)) return null;
    const T = f._v5trail || this._np(f, '_v5trail', { pts: [], blots: [], acc: 0 });
    const tx = f.x - (f.facing || 1) * R * 0.85, ty = f.y;
    T.acc += dt;
    const last = T.pts[T.pts.length - 1];
    if (T.acc > 0.045) {
      T.acc = 0;
      if (!last || Math.hypot(last.x - tx, last.y - ty) > 0.6) T.pts.push({ x: tx, y: ty, a: 0 });
      if (aw === 'ink' && (!T.lastBlot || Math.hypot(T.lastBlot.x - tx, T.lastBlot.y - ty) > R * 0.35)) {
        const b = { x: tx + (Math.random() - 0.5) * R * 0.2, y: ty + (Math.random() - 0.5) * R * 0.25, a: 0, r: R * (0.18 + Math.random() * 0.14) };
        T.blots.push(b); T.lastBlot = b;
      }
    }
    for (const p of T.pts) p.a += dt;
    for (const b of T.blots) b.a += dt;
    while (T.pts.length && T.pts[0].a > 0.9) T.pts.shift();
    while (T.blots.length && T.blots[0].a > 2.2) T.blots.shift();
    if (T.pts.length > 30) T.pts.splice(0, T.pts.length - 30);
    return T;
  },
  fxBehind(ctx, f, R, aw, dt, t) {
    const S = BL_STYLES[aw]; if (!S) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + (f.id || 0));
    let col = S.glow;
    if (aw === 'prism') col = `hsl(${Math.round(((t * 40 + (f.id || 0) * 30) % 360) / 15) * 15},90%,70%)`;
    ctx.save();
    const sm = this._small(ctx, R), px = this._px(ctx); // V5-Q: phone-scale boost
    if (aw === 'ink') {
      const T = this._trail(f, R, dt, aw);
      // V5-Q: the ink trail read as nothing on dark water — each blot now sits on a pale wash with a light rim
      if (T) for (const b of T.blots) {
        const k = b.a / 2.2, r = b.r * (1 + 2.2 * k), fade = 1 - k;
        drawGlow(ctx, b.x, b.y, r * 1.35, 'rgb(196,210,234)', (0.2 + 0.1 * sm) * fade);
        drawGlow(ctx, b.x, b.y, r, 'rgb(22,30,48)', 0.42 * fade);
        ctx.strokeStyle = `rgba(214,226,246,${((0.3 + 0.15 * sm) * fade * fade).toFixed(3)})`; ctx.lineWidth = px ? Math.max(0.8, 1.1 / px) : 0.9;
        ctx.beginPath(); ctx.ellipse(b.x, b.y, r * 0.62, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      }
      drawGlow(ctx, f.x, f.y, R * 1.45, 'rgb(170,186,214)', 0.1 + 0.08 * sm);
      drawGlow(ctx, f.x, f.y, R * 1.3, 'rgb(40,56,90)', 0.18 + 0.08 * pulse);
    } else {
      ctx.globalCompositeOperation = 'lighter';
      // V5-Q: at phone scale the halo is wider (≥ 26 screen px) and a touch brighter, plus a thin rim in the style colour
      const rr = Math.max(R * (1.25 + 0.1 * pulse), px ? 26 / px : 0), boost = 1 + 0.55 * sm;
      drawGlow(ctx, f.x, f.y, rr, col, (aw === 'frost' ? 0.22 + 0.1 * pulse : 0.3 + 0.14 * pulse) * boost);
      if (sm > 0.05) { ctx.globalAlpha = 0.2 * sm * (0.7 + 0.3 * pulse); ctx.strokeStyle = S.color; ctx.lineWidth = 1.2 / px; ctx.beginPath(); ctx.ellipse(f.x, f.y, rr * 0.78, rr * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
      if (aw === 'veil') {
        const T = this._trail(f, R, dt, aw);
        if (T && T.pts.length > 2) {
          ctx.lineCap = 'round'; ctx.strokeStyle = S.color;
          for (let i = 1; i < T.pts.length; i++) {
            const a = T.pts[i - 1], b = T.pts[i], k = 1 - b.a / 0.9;
            ctx.globalAlpha = 0.5 * k * k; ctx.lineWidth = Math.max(0.6, R * 0.16 * k);
            ctx.beginPath(); ctx.moveTo(a.x, a.y + Math.sin(t * 5 + i) * 1.5); ctx.lineTo(b.x, b.y + Math.sin(t * 5 + i + 1) * 1.5); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.restore();
  },
  fxFront(ctx, f, R, aw, t) {
    const S = BL_STYLES[aw]; if (!S) return;
    const lite = this._lite(), face = f.facing || 1, id = f.id || 0;
    // V5-Q: tiny on-screen fish get bigger sparkles (min ~2.5 screen px) so the aura reads on a phone tank
    const px0 = f._v5q ? 0 : this._px(ctx); if (px0 && R * px0 < 44) { const up = Math.min(2, 1 + this._small(ctx, R) * 0.9); ctx.save(); ctx.translate(f.x, f.y); ctx.scale(up, up); ctx.translate(-f.x, -f.y); const r = this.fxFront(ctx, { x: f.x, y: f.y, facing: face, id, _v5q: 1 }, R / up * 1.02, aw, t); ctx.restore(); return r; }
    ctx.save();
    ctx.globalCompositeOperation = aw === 'ink' ? 'source-over' : 'lighter';
    switch (aw) {
      case 'dragon': { // a wave of golden scale glints running head → tail
        ctx.fillStyle = '#ffe9a6';
        const n = lite ? 4 : 7;
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1), w = Math.sin(Math.PI * (((t * 0.9 - u * 0.55) % 1 + 1) % 1));
          const a = Math.pow(Math.max(0, w), 6); if (a < 0.05) continue;
          const x = f.x + face * R * (0.55 - u * 1.05), y = f.y + Math.sin(u * 9 + id) * R * 0.14;
          ctx.globalAlpha = a; this._diamond(ctx, x, y, 1.6 + R * 0.07 * a);
        }
        break;
      }
      case 'veil': case 'prism': { // sparkles on the fin edges
        const n = lite ? 3 : 5;
        for (let i = 0; i < n; i++) {
          const ph = t * 1.3 + i * 1.9 + id, a = Math.pow(Math.max(0, Math.sin(ph)), 3); if (a < 0.08) continue;
          const ang = i / n * Math.PI * 2 + 0.6, x = f.x + Math.cos(ang) * R * 0.85 - face * R * 0.15, y = f.y + Math.sin(ang) * R * 0.55;
          ctx.fillStyle = aw === 'prism' ? `hsl(${(i * 72 + t * 60) % 360},95%,75%)` : '#fff2fb';
          ctx.globalAlpha = a; this._star4(ctx, x, y, 2 + R * 0.08 * a, 0.75);
        }
        break;
      }
      case 'star': { // star speckles orbiting in a flat ellipse
        const n = lite ? 4 : 8;
        ctx.fillStyle = '#eaf2ff';
        for (let i = 0; i < n; i++) {
          const ang = t * 0.55 + i / n * Math.PI * 2, x = f.x + Math.cos(ang) * R * 1.05, y = f.y + Math.sin(ang) * R * 0.5;
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.3 + i * 1.7));
          ctx.globalAlpha = tw * (Math.sin(ang) > -0.2 ? 1 : 0.55);
          if (i % 2) this._star4(ctx, x, y, 1.6 + 2.4 * tw, 0.7); else { ctx.beginPath(); ctx.arc(x, y, 0.9 + tw, 0, Math.PI * 2); ctx.fill(); }
        }
        break;
      }
      case 'frost': { // ice crystals drifting down around the fish
        const n = lite ? 3 : 6;
        ctx.strokeStyle = '#effaff'; ctx.lineWidth = 1; ctx.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const q = ((t * 0.12 + i / n) % 1), x = f.x + Math.sin(i * 2.4 + id) * R * 1.0 + Math.sin(t + i) * 3, y = f.y - R * 0.7 + q * R * 1.5;
          ctx.globalAlpha = Math.sin(Math.PI * q) * 0.9;
          this._flake(ctx, x, y, 2 + (i % 3), t * 0.6 + i);
        }
        break;
      }
      case 'ink': { // two brush flecks (V5-Q: with a pale edge so they show on dark water)
        ctx.fillStyle = 'rgba(18,24,38,0.55)'; ctx.strokeStyle = 'rgba(214,226,246,0.55)'; ctx.lineWidth = 0.8;
        for (let i = 0; i < 2; i++) { const q = ((t * 0.35 + i * 0.5) % 1); ctx.globalAlpha = Math.sin(Math.PI * q) * 0.7; ctx.beginPath(); ctx.ellipse(f.x - face * R * (0.9 + q * 0.6), f.y + (i ? 1 : -1) * R * 0.25 * q, 1.5 + q * 2.5, 1 + q, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        break;
      }
    }
    ctx.restore();
  },
  /** Lv max: a small crown sparkle above the head. */
  /** Half length / half depth of the drawn body (Fish 2.0 model when built, else the species footprint). */
  dims(f, k = 1) {
    const g = this._gs(f) * k, m = f._f2 && f._f2.m;
    if (m && m.L) { const hw = m.L * 0.5 * g, hh = m.L * (m.ph?.depth || 0.42) * 0.5 * g; return { hw, hh: Math.max(hh, hw * 0.18) }; }
    return { hw: f.def.size.w * 0.42 * g, hh: f.def.size.h * 0.4 * g };
  },
  crown(ctx, f, R, t, D) {
    const { hw, hh } = D || this.dims(f);
    // V5-Q: on a live canvas the crown never drops under ~7 screen px half-width, gets a dark ink outline and a soft
    // gold halo, so a Lv 5 fish reads on the phone tank without turning into a sticker
    const px = this._px(ctx), sMin = px ? 7 / px : 4.5;
    const face = f.facing || 1, s = Math.max(4.5, sMin, Math.min(8, hh * 0.4)), x = f.x + face * hw * 0.55, y = f.y - hh - Math.max(7, s * 1.1);
    const bob = Math.sin(t * 2 + (f.id || 0)) * 1.2;
    ctx.save();
    ctx.translate(x, y + bob);
    if (px) { const pg = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, 0, 0, s * 2.1, 'rgb(255,214,110)', 0.32); ctx.globalCompositeOperation = pg; }
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = '#ffd75e'; ctx.strokeStyle = px ? 'rgba(92,52,6,0.9)' : 'rgba(120,70,10,0.55)'; ctx.lineWidth = px ? Math.max(0.8, 1.3 / px) : 0.8; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.45); ctx.lineTo(-s, -s * 0.25); ctx.lineTo(-s * 0.5, s * 0.1); ctx.lineTo(0, -s * 0.55);
    ctx.lineTo(s * 0.5, s * 0.1); ctx.lineTo(s, -s * 0.25); ctx.lineTo(s, s * 0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
    const tw = Math.pow(Math.max(0, Math.sin(t * 2.6 + (f.id || 0))), 4);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#fffbe0'; ctx.globalAlpha = 0.4 + 0.6 * tw;
    this._star4(ctx, 0, -s * 0.75, 1.5 + 3 * tw, 0.6);
    ctx.restore();
  },

  /* ---------- XP & level ---------- */
  _day() { return (typeof Game !== 'undefined' && Game.state?.clock?.day) || 1; },
  _daily(f) {
    const d = this._day(); let c = f._v5d;
    if (!c || c.day !== d) c = this._np(f, '_v5d', { day: d, feed: 0, pet: 0 });
    return c;
  },
  /** Give XP to a live fish; handles the level-up toast + burst. Returns true on level up. */
  xp(f, n, why, quiet) {
    if (!f || typeof f.gainXp !== 'function' || !(n > 0)) return false;
    if ((f.level || 1) >= BL.LV_MAX) return false;
    const before = f.level || 1;
    f.gainXp(n);
    if ((f.level || 1) <= before) return false;
    if (!quiet && typeof Game !== 'undefined') {
      Game.notify(`${fishDisplayName(f)} 升到 Lv.${f.level}！${f.level >= BL.LV_MAX ? '戴上小皇冠啦 👑' : '变得更大更亮了'}`, 'achievement');
      AudioManager.sfxLevelUp?.();
      if (Game.scene === 'tank' && Game.tank && Game.state?.tankFish?.includes(f)) Game.tank._spawnLevelUpBurst(f.x, f.y, f.level);
    }
    return true;
  },
  onFeed(f) { const c = this._daily(f); if (c.feed >= BL.FEED_PER_DAY) return; c.feed++; this.xp(f, BL.XP_FEED, 'feed'); },
  onPet(f) { const c = this._daily(f); if (c.pet >= BL.PET_PER_DAY) return false; c.pet++; this.xp(f, BL.XP_PET, 'pet'); return true; },
  /** End of a day: happy tank fish and exhibited fish grow. */
  endDay(gs) {
    if (!gs) return [];
    const ups = [];
    const expoOpen = typeof Expo !== 'undefined' && Expo.isOpen?.(gs);
    for (const f of gs.tankFish || []) {
      let n = 0;
      if ((f.mood ?? 65) >= 60) n += BL.XP_HAPPY_DAY;
      if (expoOpen && Expo.hallOf?.(f.id, gs)) n += BL.XP_EXHIBIT_DAY;
      if (n && this.xp(f, n, 'day', true)) ups.push(f);
    }
    if (ups.length && typeof Game !== 'undefined') {
      const names = ups.slice(0, 3).map(f => `${fishDisplayName(f)} Lv.${f.level}`).join('、');
      setTimeout(() => Game.notify(`快乐的一天！${names}${ups.length > 3 ? ` 等 ${ups.length} 条` : ''} 升级了`, 'achievement'), 2600);
    }
    return ups;
  },
  tier(t) { let r = BL_TAME_TIERS[0]; for (const x of BL_TAME_TIERS) if ((t || 0) >= x[0]) r = x; return r; },

  /* ---------- tank: tap tiers, follow, trick, name tags ---------- */
  ptr: null,
  tankTap(scene, f, x, y) {
    if (!scene || !f) return false;
    const t = f.tameness || 0, dx = f.x - x;
    this._np(f, '_v5tag', 2.6);
    const bub = (n, spread, vy) => { for (let i = 0; i < n; i++) scene.clickBubbles.push({ x: f.x + (Math.random() - 0.5) * spread, y: f.y + (Math.random() - 0.5) * 10, r: 1 + Math.random() * 2, vy: vy + Math.random() * 0.6, drift: (Math.random() - 0.5) * 1.5, alpha: 0.8, life: 1 }); };
    const heart = (dy = -10, col = '#ff6b9d') => scene._levelParticles.push({ x: f.x + (Math.random() - 0.5) * 14, y: f.y + dy, label: '♥', vy: -38 - Math.random() * 18, life: 1.2, maxLife: 1.2, isLabel: true, color: col });
    if (t < 50) {
      const fast = t < 20;
      f.vx = (dx > 0 ? 1 : -1) * f.def.speed * (fast ? 3.5 : 1.5); f.fleeTimer = fast ? 1.6 : 1.0;
      scene._setFacing(f, f.vx > 0 ? 1 : -1);
      bub(fast ? 5 : 3, 20, 0.9);
      if (!fast) f.tameness = Math.min(100, t + 1); // it is getting used to you
      return true;
    }
    f.tameness = Math.min(100, t + 2);
    this.onPet(f);
    heart();
    bub(3, 16, 0.6);
    if (t >= 100) {
      this._np(f, '_v5tr', { t: 0, d: 1.15 });
      scene._levelParticles.push({ x: f.x, y: f.y - 22, label: '✨', vy: -30, life: 1.3, maxLife: 1.3, isLabel: true, color: '#ffe066' });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; scene._levelParticles.push({ x: f.x + Math.cos(a) * 18, y: f.y + Math.sin(a) * 12, label: '♥', vy: -24, life: 1.1, maxLife: 1.1, isLabel: true, color: i % 2 ? '#ff9ec4' : '#ffb3d1' }); }
    } else if (t >= 75) {
      this._np(f, '_v5goto', { x, y, t: Math.min(6, 2 + Math.hypot(f.x - x, f.y - y) / 140) });
      heart(-18, '#ff8ab4');
    } else {
      this._np(f, '_v5wag', 0.9);
      f.vx *= 0.35; // stays put
    }
    return true;
  },
  /** After TankScene#update: follow the pointer / tap target, tick tags, tricks and wags. */
  tankUpdate(scene, dt) {
    const gs = scene.gs; if (!gs) return;
    const P = this.ptr, now = performance.now();
    const live = P && P.scene === scene && now - P.t < 2500;
    let bnd = null;
    for (const f of gs.tankFish) {
      if (f._v5tag > 0) f._v5tag -= dt;
      if (f._v5wag > 0) f._v5wag -= dt;
      if (f._v5tr) { f._v5tr.t += dt; if (f._v5tr.t >= f._v5tr.d) f._v5tr = null; }
      if (f.fleeTimer > 0 || f._chasing) continue;
      let tgt = null;
      if (f._v5goto) { f._v5goto.t -= dt; tgt = f._v5goto; if (f._v5goto.t <= 0 || Math.hypot(tgt.x - f.x, tgt.y - f.y) < 14) f._v5goto = null; }
      // V6.1: tame fish no longer all chase the finger (they clumped into one ugly heap); only a fish you tapped comes over
      if (!tgt) continue;
      bnd = bnd || scene._fishBounds();
      const cruise = f.def.speed * 0.4, dx = tgt.x - f.x;
      if (Math.abs(dx) > 16) {
        const dir = dx > 0 ? 1 : -1;
        f.vx = dir * cruise * Math.min(5, 1.2 + Math.abs(dx) / 80);
        scene._setFacing(f, dir);
      } else f.vx *= 0.85;
      const ty = Math.max(bnd.minY, Math.min(bnd.maxY, tgt.y));
      f.baseY += (ty - f.baseY) * Math.min(1, dt * 1.6);
    }
  },
  drawTags(ctx, scene) {
    const gs = scene.gs; if (!gs) return;
    const fs = scene._fishScale ? scene._fishScale() : 1;
    for (const f of gs.tankFish) {
      if (!(f._v5tag > 0)) continue;
      const a = Math.min(1, f._v5tag / 0.4, (2.6 - f._v5tag) / 0.2 + 0.2);
      const D = this.dims(f, fs * (1 + BL.SIZE_PER_LV * (this.lv(f) - 1)));
      this.tag(ctx, f, f.x, f.y - D.hh - (this.lv(f) >= BL.LV_MAX ? 24 : 15), a);
    }
  },
  /** A name pill: 「小橘 Lv3」 (+ 觉醒 star). */
  tag(ctx, f, x, y, a = 1, small) {
    const name = fishDisplayName(f), lv = this.lv(f), aw = this.awStyle(f);
    const nm = name.length > 9 ? name.slice(0, 8) + '…' : name;
    const fz = small ? 10 : 12;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = `800 ${fz}px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'system-ui, sans-serif'}`;
    const lvTxt = small ? '' : ` Lv${lv}`;
    const w1 = ctx.measureText(nm).width; ctx.font = `700 ${fz - 1}px system-ui, sans-serif`;
    const w2 = lvTxt ? ctx.measureText(lvTxt).width : 0, star = aw ? fz + 2 : 0;
    const W = w1 + w2 + star + 14, H = fz + 9;
    const L = Math.max(4, Math.min((scene_w(ctx) || 9999) - W - 4, x - W / 2));
    ctx.fillStyle = aw ? 'rgba(60,40,8,0.82)' : 'rgba(8,26,40,0.78)';
    ctx.strokeStyle = aw ? (BL_STYLES[aw]?.color || '#ffd36a') : 'rgba(168,224,227,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(L, y - H / 2, W, H, H / 2) : ctx.rect(L, y - H / 2, W, H); ctx.fill(); ctx.stroke();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    let cx = L + 7;
    if (aw) { ctx.fillStyle = BL_STYLES[aw]?.color || '#ffd36a'; this._star4(ctx, cx + fz * 0.45, y, fz * 0.5, 0.7); cx += star; }
    ctx.font = `800 ${fz}px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'system-ui, sans-serif'}`;
    ctx.fillStyle = '#eaf6f7'; ctx.fillText(nm, cx, y + 0.5); cx += w1;
    if (lvTxt) { ctx.font = `700 ${fz - 1}px system-ui, sans-serif`; ctx.fillStyle = lv >= BL.LV_MAX ? '#ffd75e' : '#9fe3d0'; ctx.fillText(lvTxt, cx, y + 0.5); }
    ctx.restore();
    function scene_w(c) { const cv = c.canvas; return cv ? (cv.logicalW || cv.width) : 0; }
  },

  /* ---------- home: tame fish come to the glass when 团子 walks by ---------- */
  archFish(scene, ctx, f, i, fx, fy, dir, cx) {
    const near = scene.cat && Math.abs(scene.cat.x - cx) < 175;
    const tame = (f.tameness || 0) >= 50;
    const G = scene._v5glass || (scene._v5glass = {});
    const k0 = G[f.id] || 0, k = k0 + ((near && tame ? 1 : 0) - k0) * 0.05;
    G[f.id] = k;
    if (k < 0.01) return { fx, fy, dir, s: 1 };
    const side = scene.cat.x < cx ? -1 : 1;
    const gx = cx + side * 26 + (i - 2) * 7 + Math.sin(scene.t * 2 + i) * 3, gy = -118 + i * 9 + Math.sin(scene.t * 3 + i) * 2;
    const ox = fx + (gx - fx) * k, oy = fy + (gy - fy) * k, s = 1 + 0.4 * k;
    if (k > 0.85 && Math.sin(scene.t * 1.7 + i * 2.1) > 0.92) {
      ctx.save(); ctx.fillStyle = '#ff9ec4'; ctx.globalAlpha = 0.85; ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('♥', ox, oy - 10 - (scene.t * 8 % 6)); ctx.restore();
    }
    return { fx: ox, fy: oy, dir: k > 0.5 ? side : dir, s };
  },

  /* ---------- names ---------- */
  randomName(f) {
    const gs = typeof Game !== 'undefined' ? Game.state : null;
    const used = new Set([...(gs?.tankFish || []), ...(gs?.basket || [])].map(x => (x.nick || '').trim()).filter(Boolean));
    const aw = f ? this.awStyle(f) : '';
    let pool = aw && Math.random() < 0.7 ? BL_GRAND_NAMES[aw] || BL_NAMES : BL_NAMES;
    let free = pool.filter(n => !used.has(n) && n !== (f?.nick || ''));
    if (!free.length) free = BL_NAMES.filter(n => !used.has(n));
    if (!free.length) free = BL_NAMES;
    return free[Math.floor(Math.random() * free.length)];
  },
  _fishAt(source, idx) {
    const gs = Game.state; if (!gs) return null;
    return source === 'tank' ? gs.tankFish[idx] : source === 'basket' ? gs.basket[idx] : null;
  },
  rollName(source, idx) {
    const f = this._fishAt(source, idx), inp = document.querySelector('#fish-detail-content .bl-rename input[name=nick]');
    if (!f || !inp) return '';
    const n = this.randomName(f);
    inp.value = n;
    inp.classList.remove('bl-pop'); void inp.offsetWidth; inp.classList.add('bl-pop');
    AudioManager.sfxButton?.();
    return n;
  },

  /* ---------- awakening / diary detection ---------- */
  scan(gs = (typeof Game !== 'undefined' && Game.state)) {
    const s = this.st(gs); if (!s) return;
    const all = [...(gs.tankFish || []), ...(gs.basket || [])];
    let diary = false; const fresh = [];
    for (const f of all) {
      const d = this.depth(f), type = f.type;
      if (d > (s.best[type] || 0)) s.best[type] = d;
      if (d >= BL.DIARY) diary = true;
      if (d >= BL.AWAKEN && !s.seen.includes(f.id)) fresh.push(f);
    }
    for (const f of fresh) {
      s.seen.push(f.id);
      if (s.seen.length > 400) s.seen.splice(0, s.seen.length - 400);
      const first = !s.awakened[f.type];
      if (first) s.awakened[f.type] = { day: this._day(), name: fishDisplayName(f), genes: Genetics2.pack(genomeOf(f)), style: this.awStyle(f), id: f.id, key: this.key(f) };
      if (first) this._queue.push(f); else Game.notify(`又一条觉醒的${f.def.name}！「${BL_STYLES[this.awStyle(f)]?.name}」`, 'achievement');
      Game._requestAutosave?.();
    }
    if (diary && !s.diary && !this._queue.includes('diary')) this._queue.push('diary');
    this._flush();
  },
  _queue: [],
  _busy() {
    const m = document.getElementById('p5-modal');
    return (m && !m.classList.contains('hidden')) || Game._sleeping || Game._p5Busy || (typeof Story !== 'undefined' && Story.active?.());
  },
  _flush() {
    if (!this._queue.length || this._busy()) return;
    const it = this._queue.shift();
    if (it === 'diary') this.showDiary(); else this.celebrate(it);
  },
  celebrate(f) {
    const aw = this.awStyle(f), S = BL_STYLES[aw] || BL_STYLES.veil;
    const card = UIManager.p5Modal(`
      <div class="bl-cel bl-st-${aw}">
        <div class="bl-cel-k">血脉觉醒</div>
        <canvas class="bl-cel-cv" width="300" height="170" aria-hidden="true"></canvas>
        <h3 class="bl-cel-t">${_esc(fishDisplayName(f))}</h3>
        <div class="bl-cel-s">「${S.name}」 · ${_esc(this.lineName(f))} 第 ${this.depth(f)} 代纯血</div>
        <p class="bl-cel-d">${S.desc}</p>
        <ul class="bl-cel-perks"><li>${icon('coin', 14)}售价 ×2</li><li>${icon('trophy', 14)}评展 +${BL.SHOW_BONUS}</li><li>${icon('people', 14)}人气 ×${BL.APPEAL_MULT}</li><li>${icon('codex', 14)}图鉴「觉醒」</li></ul>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary bl-cel-ok">${icon('sparkle', 18)}太美了！</button></div>`, 'bl-cel-card', { dismissable: true, onClose: () => setTimeout(() => this._flush(), 400) });
    if (!card) return;
    card.querySelector('.bl-cel-ok').onclick = () => UIManager.p5CloseModal();
    this.liveCanvas(card.querySelector('.bl-cel-cv'), f);
    AudioManager.sfxAchievement?.();
    GameBus.emit?.('bloodline:awaken', f);
  },
  /** A small looping canvas with a live copy of a fish (celebration card). */
  liveCanvas(cv, f) {
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.width, H = cv.height;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = '100%'; cv.style.maxWidth = W + 'px'; cv.style.aspectRatio = `${W}/${H}`;
    const g = cv.getContext('2d');
    const twin = { id: f.id, type: f.type, def: f.def, genes: f.genes, colorVariant: f.colorVariant, level: f.level, aw: this.awStyle(f),
      age: 99999, birthScale: 1, x: W / 2, y: H / 2, facing: 1, targetFacing: 1, flipT: 1, vx: 0.4, phase: 0, wobblePhase: 0, glowPulse: 0 };
    const sc = Math.min(1.3, (W * 0.36) / Math.max(f.def.size.w, f.def.size.h, 40));
    let last = performance.now(), t0 = last;
    const step = now => {
      if (!cv.isConnected) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const tt = (now - t0) / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const bg = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.6); bg.addColorStop(0, '#16405e'); bg.addColorStop(1, '#071624');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      twin.x = W / 2 + Math.sin(tt * 0.7) * W * 0.18; twin.y = H / 2 + Math.sin(tt * 1.3) * 6;
      const want = Math.cos(tt * 0.7) >= 0 ? 1 : -1; if (want !== twin.targetFacing) { twin.targetFacing = want; twin.flipT = 0; }
      twin.vx = want * 0.5;
      g.save(); g.translate(twin.x, twin.y); g.scale(sc, sc); g.translate(-twin.x, -twin.y);
      try { drawFish(g, twin, dt); } catch (e) { /* */ }
      g.restore();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  showDiary() {
    const s = this.st(); if (!s) return;
    s.diary = true; s.diaryDay = this._day();
    Game._requestAutosave?.();
    const card = UIManager.p5Modal(`
      <div class="lt-paper bl-diary">
        <div class="bl-diary-date">外公的日记 · 夹在繁育手册里的一页</div>
        <p>今天又在鱼缸前坐了一下午。</p>
        <p>老渔夫们说，同一脉的鱼，一代一代挑着养下去，血里的东西会越来越浓。我原先只当是故事。</p>
        <p>可那条锦鲤的曾孙女，鳞片在灯下真的泛出金色了——只有一点点，像是在等什么。</p>
        <p><b>同一种鱼、同一种花纹，一代接一代地配下去。到了第五代，就会「觉醒」。</b></p>
        <div class="bl-diary-doodle" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i><span>五代</span></div>
        <p>花纹要是走了样，就得从头数起。急不得。</p>
        <p class="lt-sign">——外公</p>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary bl-diary-ok">${icon('diary', 18)}收进日记本</button></div>`, 'p5-letter bl-diary-card', { onClose: () => setTimeout(() => this._flush(), 400) });
    if (!card) return;
    card.querySelector('.bl-diary-ok').onclick = () => UIManager.p5CloseModal();
    AudioManager.stingDaySummary?.();
    Game.notify('外公的日记多了一页：「关于血脉」', 'achievement');
  },

  /* ---------- fish detail card ---------- */
  lineHTML(f) {
    const d = this.depth(f), aw = this.awStyle(f), ln = this.lineName(f), st = BL_STYLES[aw || this.style(f.type)];
    const pips = Array.from({ length: BL.AWAKEN }, (_, i) => `<i class="${i < d ? 'on' : ''}"></i>`).join('');
    const sub = aw ? `已觉醒「${st.name}」` : d <= 1 ? `用同种、同花纹的鱼繁育，开始一条纯血` : `再纯血繁育 ${BL.AWAKEN - d} 代就会觉醒「${st.name}」`;
    return `<div class="bl-line${aw ? ' is-aw bl-st-' + aw : ''}">
      <div class="bl-line-t"><b>${_esc(ln)} 血脉</b><span class="bl-gen">${d >= 2 ? `第 ${d} 代纯血` : '第 1 代'}</span></div>
      <div class="bl-pips" aria-label="纯血 ${d}/${BL.AWAKEN}">${pips}</div>
      <div class="bl-line-s">${sub}</div>
    </div>`;
  },
  _node(s, role, self) {
    if (!s) return `<div class="lin-node lin-unknown"><div class="lin-thumb">?</div><div class="lin-name">野生</div><div class="lin-role">${role}</div></div>`;
    const g = self ? genomeOf(s) : snapGenome(s);
    const aw = this.awStyle(s), d = this.depth(s);
    const like = { type: s.type, genes: g, id: 0, level: self ? s.level : 1, aw };
    const name = self ? fishDisplayName(s) : (s.name || fishStrainName(like));
    const gi = s.gender === 'F' ? '♀' : '♂';
    return `<div class="lin-node${self ? ' lin-self' : ''}${aw ? ' bl-aw-node bl-st-' + aw : ''} r-${FISH_TYPES[s.type]?.rarity || 'common'}" title="${_esc(name)}">
      ${d >= 2 ? `<span class="bl-pure-b">${aw ? '觉醒' : `纯${d}`}</span>` : ''}
      <div class="lin-thumb">${UIManager._fishThumbOf(like, 96, 78, 'width:46px;height:37px;object-fit:contain;')}</div>
      <div class="lin-name">${_esc(name)}</div><div class="lin-role">${role} <span class="gender-${s.gender || 'M'}">${gi}</span></div></div>`;
  },
  treeHTML(f) {
    const A = f.parentA, B = f.parentB, gen = f.generation || 1;
    let h = this.lineHTML(f) + '<div class="lin-tree bl-tree">';
    if (!A && !B) return h + `<div class="lin-row">${this._node(f, '本鱼', true)}</div><div class="lin-note">野生的第 1 代，还没有家谱。让它当爸爸妈妈，孩子会记住它！</div></div>`;
    h += `<div class="lin-row lin-gp">${[A, B].map(p => `<div class="lin-pair">${this._node(p?.parentA, '祖辈')}${this._node(p?.parentB, '祖辈')}</div>`).join('')}</div>`;
    h += `<div class="lin-row lin-p"><div class="lin-pair">${this._node(A, '亲本')}${this._node(B, '亲本')}</div></div>`;
    h += `<div class="lin-row">${this._node(f, `第${gen}代`, true)}</div></div>`;
    return h;
  },
  growHTML(f, source) {
    const lv = this.lv(f), max = lv >= BL.LV_MAX, need = max ? 1 : FISH_XP_THRESHOLDS[lv - 1], xp = max ? 1 : Math.min(need, f.xp || 0);
    const pct = Math.round(xp / need * 100);
    return `<div class="bl-grow">
      <div class="bl-grow-row"><span class="bl-lvbig${max ? ' is-max' : ''}">Lv.${lv}<small>/${BL.LV_MAX}</small></span>
        <div class="bl-xpbar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <span class="bl-xptxt tnum">${max ? 'MAX' : `${Math.floor(xp)}/${need}`}</span></div>
      <div class="bl-grow-hint">${max ? '满级啦：最大、最亮，还戴着小皇冠。' : '喂食、摸摸、在鱼缸里开心地过一天、去展区展出，都会长经验。'}${source === 'tank' ? '' : ' 放进鱼缸才会成长。'}</div>
    </div>`;
  },
  enhanceDetail(source, idx) {
    const f = this._fishAt(source, idx), root = document.getElementById('fish-detail-content');
    if (!f || !root) return;
    const aw = this.awStyle(f), d = this.depth(f), lv = this.lv(f);
    const nameEl = root.querySelector('.fds-name');
    if (nameEl && !nameEl.querySelector('.bl-lv')) {
      nameEl.insertAdjacentHTML('beforeend', `<span class="bl-lv${lv >= BL.LV_MAX ? ' is-max' : ''}">Lv.${lv}</span>${aw ? `<span class="bl-aw-chip bl-st-${aw}">觉醒</span>` : ''}`);
    }
    const meta = root.querySelector('.fds-meta');
    if (meta && d >= 2) meta.insertAdjacentHTML('beforeend', ` · <b class="bl-pure">第 ${d} 代纯血</b>`);
    const th = root.querySelector('.fds-thumb');
    if (th && aw) { th.classList.add('bl-aw-frame', 'bl-st-' + aw); th.style.boxShadow = ''; }
    const tame = root.querySelector('.fds-tame-txt');
    if (tame) { const T = this.tier(f.tameness); tame.textContent = `亲昵度 ${Math.round(f.tameness || 0)}% · ${T[1]}`; tame.title = T[2]; }
    const head = root.querySelector('.fds-header');
    if (head && !root.querySelector('.bl-grow')) head.insertAdjacentHTML('afterend', this.growHTML(f, source));
    const form = root.querySelector('form.g2-rename');
    if (form) {
      const cur = (f.nick || '').trim();
      form.outerHTML = `<form class="g2-rename bl-rename" autocomplete="off" onsubmit="event.preventDefault();this.elements.nick.blur();Game.renameFish('${source}',${idx},this.elements.nick.value)">
        <input name="nick" type="text" maxlength="12" placeholder="给它起个名字…" value="${_esc(cur)}" aria-label="昵称"
          enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
          onfocus="setTimeout(()=>{try{this.scrollIntoView({block:'center',behavior:'smooth'})}catch(e){}},320)">
        <button class="btn btn-sm bl-dice" type="button" onclick="Bloodline.rollName('${source}',${idx})" aria-label="随机取名" title="随机取名">${icon('sparkle', 16)}<span>随机取名</span></button>
        <button class="btn btn-sm btn-primary" type="submit">起名</button>
      </form>`;
    }
  },
};

/* ==========================================================================
   Runtime wraps
   ========================================================================== */
(() => {
  // lineage snapshots remember the pure-line depth (and awakening) of the fish they copy
  const origSnap = ancestorSnap;
  ancestorSnap = function (f, withParents = true) { // eslint-disable-line no-global-assign
    const s = origSnap(f, withParents);
    if (s && f) {
      try {
        const d = Bloodline.depth(f); if (d > 1) s.bl = d;
        const aw = Bloodline.awStyle(f); if (aw) s.aw = aw;
      } catch (e) { /* a snapshot without bloodline data is still valid */ }
    }
    return s;
  };

  // the family tree on the fish detail card: 3 generations + 「第 N 代纯血」
  _lineageTreeHTML = function (f) { return Bloodline.treeHTML(f); }; // eslint-disable-line no-global-assign

  // level + awakening around every drawFish (size, aura, crown, tricks)
  const origDraw = drawFish;
  drawFish = function (ctx, f, dt) { // eslint-disable-line no-global-assign
    if (!f || !f.def) return origDraw(ctx, f, dt);
    const lv = Bloodline.lv(f), aw = Bloodline.awStyle(f), tr = f._v5tr, wag = f._v5wag > 0 ? f._v5wag : 0;
    if (lv <= 1 && !aw && !tr && !wag) return origDraw(ctx, f, dt);
    const t = performance.now() / 1000;
    const k = 1 + BL.SIZE_PER_LV * (lv - 1);
    const D = Bloodline.dims(f, k), R = Math.max(D.hw * 1.1, D.hh * 1.5);
    if (aw) Bloodline.fxBehind(ctx, f, R, aw, dt || 0, t);
    ctx.save();
    ctx.translate(f.x, f.y);
    if (tr) { // twirl trick: a hop and two spins around the vertical axis
      const q = tr.t / tr.d, e = q * q * (3 - 2 * q);
      ctx.translate(0, -Math.sin(Math.PI * q) * 18);
      let sx = Math.cos(e * Math.PI * 4); if (Math.abs(sx) < 0.14) sx = sx < 0 ? -0.14 : 0.14;
      ctx.scale(sx, 1 + 0.08 * Math.sin(Math.PI * q));
    }
    if (wag) ctx.rotate(Math.sin(t * 16) * 0.1 * Math.min(1, wag));
    if (k !== 1) ctx.scale(k, k);
    ctx.translate(-f.x, -f.y);
    origDraw(ctx, f, dt);
    ctx.restore();
    if (aw) Bloodline.fxFront(ctx, f, R, aw, t);
    if (lv >= BL.LV_MAX && !tr) Bloodline.crown(ctx, f, R, t, D);
  };

  // awakened fish sell for ×2 (V5-I: less for each one of the same line sold this week — Bloodline.saleMult)
  const origPrice = getSellPrice;
  getSellPrice = function (fish) { // eslint-disable-line no-global-assign
    const p = origPrice(fish);
    try {
      if (!fish || !Bloodline.awakened(fish)) return p;
      const m = Bloodline.saleMult(fish);
      if (Bloodline._batch) { const k = Bloodline.key(fish); Bloodline._batch.set(k, (Bloodline._batch.get(k) || 0) + 1); }
      return Math.ceil(p * m);
    } catch (e) { return p; }
  };
  // V5-I: record awakened sales (single sale / sell-all; the harbor stall records its own in js/harbor.js)
  const origSell = Game.sellFish;
  Game.sellFish = function (idx) {
    const f = this.state && this.state.basket[idx], r = origSell.apply(this, arguments);
    try { if (f && !this.state.basket.includes(f)) Bloodline.noteSale(f); } catch (e) { /* */ }
    return r;
  };
  const origSellAll = Game.sellAllBasket;
  Game.sellAllBasket = function () {
    const fish = (this.state && this.state.basket.slice()) || [];
    Bloodline._batch = new Map(); // each awakened fish of a line is priced after the ones before it in this sale
    let r; try { r = origSellAll.apply(this, arguments); } finally { Bloodline._batch = null; }
    try { if (this.state && !this.state.basket.length) for (const f of fish) Bloodline.noteSale(f); } catch (e) { /* */ }
    return r;
  };

  // codex traits pass (every 5 s) → also look for new awakenings / the diary moment
  const origNote = Game._noteAllTraits;
  Game._noteAllTraits = function () { const r = origNote.apply(this, arguments); try { Bloodline.scan(this.state); } catch (e) { console.warn('bloodline scan', e); } return r; };
  const origFry = Game.feedFry;
  Game.feedFry = function () { const r = origFry.apply(this, arguments); try { Bloodline.scan(this.state); } catch (e) { /* */ } return r; };

  // fish detail card
  const origDetail = Game.showFishDetail;
  Game.showFishDetail = function (source, idx) { const r = origDetail.apply(this, arguments); try { Bloodline.enhanceDetail(source, idx); } catch (e) { console.warn('bloodline detail', e); } return r; };

  // row chips (basket / tank lists): 觉醒 · 纯N
  const origChips = UIManager._lineageChips;
  UIManager._lineageChips = function (f) {
    let h = origChips.call(this, f);
    try {
      const aw = Bloodline.awStyle(f), d = Bloodline.depth(f);
      if (aw) h += `<span class="bl-aw-mini bl-st-${aw}" title="${BL_STYLES[aw].name}">觉醒</span>`;
      else if (d >= 2) h += `<span class="bl-pure-mini" title="第 ${d} 代纯血">纯${d}</span>`;
    } catch (e) { /* */ }
    return h;
  };

  // XP: feeding
  const origAte = Aquarium.ate;
  Aquarium.ate = function (f) { const r = origAte.apply(this, arguments); try { Bloodline.onFeed(f); } catch (e) { /* */ } return r; };
  // level → aquarium appeal; awakened ×1.5
  const origAppeal = Aquarium.fishAppeal;
  Aquarium.fishAppeal = function (gs = Game.state) {
    let a = origAppeal.call(this, gs);
    for (const f of gs?.tankFish || []) {
      const m = (1 + 0.06 * (Bloodline.lv(f) - 1)) * (Bloodline.awakened(f) ? BL.APPEAL_MULT : 1);
      if (m === 1) continue;
      const bs = f.birthScale || 0.6, size = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
      let vm = 1; try { vm = Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { /* */ }
      a += Math.pow((f.def?.basePrice || 5) * vm * size, 0.7) * (m - 1);
    }
    return a;
  };
  // level → breeding (a few more eggs from a seasoned pair)
  const origBreed = Aquarium.breedMult;
  Aquarium.breedMult = function (br) {
    const m = origBreed.apply(this, arguments);
    const lv = ((br?.fishA ? Bloodline.lv(br.fishA) : 1) + (br?.fishB ? Bloodline.lv(br.fishB) : 1)) / 2;
    return m * (1 + 0.04 * (lv - 1));
  };
  // day end: happy-day / exhibit XP
  GameBus.on('day:end', () => { try { Bloodline.endDay(Game.state); } catch (e) { console.warn('bloodline day', e); } });

  // exhibits: level and awakening raise a fish's value in a hall
  if (typeof Expo !== 'undefined') {
    const origVal = Expo.value;
    Expo.value = function (f) { return origVal.call(this, f) * (1 + 0.05 * (Bloodline.lv(f) - 1)) * (Bloodline.awakened(f) ? BL.EXPO_MULT : 1); };
  }
  // fish show: level + awakening
  if (typeof FishShow !== 'undefined') {
    const origJudge = FishShow.judge;
    FishShow.judge = function (f) {
      const r = origJudge.apply(this, arguments);
      if (!f || (typeof f.id === 'number' && f.id >= 900000)) return r; // rivals
      const lvB = Math.min(4, Bloodline.lv(f) - 1), awB = Bloodline.awakened(f) ? BL.SHOW_BONUS : 0;
      r.blood = lvB + awB; r.lvBonus = lvB; r.awBonus = awB;
      r.total = Math.min(100, r.total + r.blood);
      return r;
    };
  }
  // exhibit windows: awakened sparkle + name tags of named fish
  if (typeof ExpoView !== 'undefined' && ExpoView._drawFishIn) {
    const origIn = ExpoView._drawFishIn;
    ExpoView._drawFishIn = function (g, w, fish, dt) {
      const r = origIn.apply(this, arguments);
      try {
        const t = performance.now() / 1000;
        for (const f of fish) {
          const s = this.swim.get(f.id); if (!s) continue;
          const x = w.x + s.x * w.w, y = w.y + s.y * w.h, aw = Bloodline.awStyle(f);
          const R = w.h * 0.1 * Math.pow((f.def?.size?.w || 80) / 90, 0.6);
          if (aw) Bloodline.fxFront(g, { x, y, facing: s.face >= 0 ? 1 : -1, id: f.id }, R, aw === 'ink' ? 'star' : aw, t);
          if ((f.nick || '').trim()) Bloodline.tag(g, f, x, y - R * 0.9 - 9, 0.92, true);
        }
      } catch (e) { /* */ }
      return r;
    };
  }

  // tank scene: follow / tags / tricks
  const TP = TankScene.prototype;
  const origUpd = TP.update;
  TP.update = function (dt) { const r = origUpd.apply(this, arguments); try { Bloodline.tankUpdate(this, dt); } catch (e) { /* */ } return r; };
  const origRender = TP.render;
  TP.render = function (dt) { const r = origRender.apply(this, arguments); try { Bloodline.drawTags(this.ctx, this); } catch (e) { /* */ } return r; };
  const onPtr = e => {
    if (typeof Game === 'undefined' || Game.scene !== 'tank' || !Game.tank) return;
    const c = Game.tank.canvas, r = c.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e; if (!p) return;
    if (p.clientX < r.left || p.clientX > r.right || p.clientY < r.top || p.clientY > r.bottom) return;
    if (e.target !== c) return; // over the HUD / a panel
    Bloodline.ptr = { scene: Game.tank, x: p.clientX - r.left, y: p.clientY - r.top, t: performance.now() };
    // V6.1: a tap on the water (not feeding) startles the fish nearby — they dart away and settle back on their own
    if (e.type === 'pointerdown' && !(typeof UIManager !== 'undefined' && UIManager._p7Tool === 'feed')) {
      try {
        const sc = Game.tank, x = Bloodline.ptr.x, y = Bloodline.ptr.y, gs = sc.gs; if (!gs) return;
        const hit = gs.tankFish.find(f => Math.hypot(f.x - x, f.y - y) < Math.max(26, (f.def.size.w || 60) * 0.45));
        if (hit) return; // tapping a fish is its own interaction (tankTap: pet / follow / trick)
        for (const f of gs.tankFish) {
          const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy); if (d > 150) continue;
          const k = 1 - d / 150, dir = dx >= 0 ? 1 : -1;
          f.vx = dir * f.def.speed * (1.6 + 2.2 * k); f.fleeTimer = 0.6 + 0.8 * k; f._v5goto = null;
          f.baseY = Math.max(sc._fishBounds().minY, Math.min(sc._fishBounds().maxY, f.baseY + (dy >= 0 ? 1 : -1) * 30 * k));
          sc._setFacing && sc._setFacing(f, dir);
        }
      } catch (err) { /* decoration only */ }
    }
  };
  window.addEventListener('pointermove', onPtr, { passive: true });
  window.addEventListener('pointerdown', onPtr, { passive: true });
  window.addEventListener('touchmove', onPtr, { passive: true });

  // codex: 「觉醒」 frame on the plate + an awakened section and my named fish on the species page
  const origCard = UIManager._cxCard;
  UIManager._cxCard = function (gs, id) {
    let h = origCard.call(this, gs, id);
    const rec = gs?.bloodline?.awakened?.[id];
    if (rec && gs.collection[id]) h = h.replace('class="cx-card ', `class="cx-card is-awakened bl-st-${rec.style} `).replace('<span class="cx-card-no', `<span class="bl-cx-badge">觉醒</span><span class="cx-card-no`);
    return h;
  };
  const origCxDetail = UIManager._codexDetail;
  UIManager._codexDetail = function (typeId, dir) {
    const r = origCxDetail.apply(this, arguments);
    try {
      const gs = Game.state, id = Number(typeId); if (!gs || !gs.collection[id]) return r;
      const el = this._c('codex'), mine = el && el.querySelector('.cx-mine'); if (!mine) return r;
      const rec = gs.bloodline?.awakened?.[id];
      const named = [...gs.tankFish, ...gs.basket].filter(f => f.type === id && ((f.nick || '').trim() || Bloodline.awakened(f)));
      let h = '';
      if (rec) {
        const S = BL_STYLES[rec.style] || BL_STYLES.veil;
        let g = null; try { g = Genetics2.unpack(rec.genes); } catch (e) { /* */ }
        const like = { type: id, genes: g, id: 0, level: 3, aw: rec.style };
        h += `<div class="cx-sec bl-cx-aw bl-st-${rec.style}"><div class="cx-sec-h">觉醒 · ${S.name}</div>
          <div class="bl-cx-row"><span class="bl-cx-art">${UIManager._fishThumbOf(like, 176, 120, 'width:100%;height:100%;object-fit:contain;')}</span>
          <span class="bl-cx-txt"><b>${_esc(rec.name)}</b><small>${_esc(Codex.seasonDate ? Codex.seasonDate(rec.day) : `第 ${rec.day} 天`)} 第一次觉醒</small><span>${S.desc}</span></span></div></div>`;
      } else if ((gs.bloodline?.best?.[id] || 0) >= 2) {
        h += `<div class="cx-sec bl-cx-aw is-locked"><div class="cx-sec-h">觉醒</div><p class="cx-sub-note">纯血已经传到第 ${gs.bloodline.best[id]} 代。到第 ${BL.AWAKEN} 代，它会觉醒「${BL_STYLES[Bloodline.style(id)].name}」。</p></div>`;
      }
      if (named.length) {
        h += `<div class="cx-sec bl-cx-mine"><div class="cx-sec-h">我的${_esc(FISH_TYPES[id].name)}</div><div class="bl-cx-names">${named.slice(0, 12).map(f =>
          `<span class="bl-cx-name${Bloodline.awakened(f) ? ' is-aw' : ''}">${UIManager._fishThumbOf(f, 72, 58, 'width:30px;height:24px;object-fit:contain;')}<b>${_esc(fishDisplayName(f))}</b><small>Lv${Bloodline.lv(f)}</small></span>`).join('')}</div></div>`;
      }
      if (h) mine.insertAdjacentHTML('afterend', h);
    } catch (e) { console.warn('bloodline codex', e); }
    return r;
  };

  // grandpa's diary keeps the page
  if (typeof P5_DIARY !== 'undefined') {
    const at = P5_DIARY.findIndex(d => d.title === '关于那条鱼');
    P5_DIARY.splice(at >= 0 ? at : P5_DIARY.length, 0, { title: '关于血脉', need: gs => !!gs.bloodline?.diary, lock: '纯血繁育到第 3 代',
      body: '同一种鱼、同一种花纹，一代接一代地配下去。到了第五代，鳞片里的东西就会醒过来。花纹走了样，就得从头数起。急不得。' });
  }

  // save / load gs.bloodline
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v5gPending; this._v5gPending = null;
    if (gs) { if (pend && typeof pend === 'object') gs.bloodline = pend; Bloodline.st(gs); Bloodline._queue = []; }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v5gPending = null; return origNew.apply(this, arguments); };
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.bloodline) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.bloodline = JSON.parse(JSON.stringify(gs.bloodline)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V5-G save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const b = data && data.bloodline && typeof data.bloodline === 'object' ? data.bloodline : null;
    const d = origMigrate.call(this, data);
    Game._v5gPending = b;
    return d;
  };
})();
