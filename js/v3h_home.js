'use strict';
// AquaWorld — V3-H：新装饰上架、海港主题、家里的纪念品架与鱼拓墙、奖励发放
/* ==========================================================================
   V3-H — DECOR IN THE SHOP, KEEPSAKES AT HOME, REWARDS
   State (persisted inside gs.story, which phase 5 already saves whole):
     gs.story.v3h = { keep: [keepsake ids], seen: { … one-off flags } }
   Pieces:
     - New tank decorations (bodies in js/render/decor.js) go on sale in the shop's 鱼缸 tab; the
       reward-only ones (灯塔 / 海龟摆件 / 海盗宝藏 / 发光的大鱼) come from chapters 7–8 and the
       residents' stories (js/npc_arcs.js).
     - Aquarium.beauty() learns about any DECOR_SETS key (the phase-7 version only knew three sets).
     - HOME: a keepsake shelf (right of the window) and a 鱼拓墙 (two more record prints under the
       codex frame) drawn by wrapping HomeScene.prototype._drawWallDecor (same hook as js/ui/codex.js).
     - V3H.reward(list) hands out coins / pearls / items / decor / keepsakes / dive outfits and returns
       the banner chips. Items over their shop cap turn into coins.
   ========================================================================== */

/* ---------- icons used by the V3-H UI (same grid / stroke rules as js/ui/icons.js) ---------- */
if (typeof _ICON_BODIES !== 'undefined') {
  const D = ' fill="currentColor" fill-opacity=".2"';
  if (!_ICON_BODIES.anchor) _ICON_BODIES.anchor = `<circle cx="12" cy="5" r="2"/><path d="M12 7v13.5"/><path d="M8.5 10.5h7"/><path${D} d="M4.5 13.5c0 4 3.4 7 7.5 7s7.5-3 7.5-7"/><path d="M4.5 13.5c0 4 3.4 7 7.5 7s7.5-3 7.5-7M3 15l1.5-1.5L6 15M18 15l1.5-1.5L21 15"/>`;
  if (!_ICON_BODIES.lighthouse) _ICON_BODIES.lighthouse = `<path${D} d="M9.5 9h5l1.5 11.5h-8z"/><path d="M9.5 9h5l1.5 11.5h-8zM8 9h8M10 6.5h4V9h-4zM12 3.5v3M9 13.5h6M8.6 17h6.8M5 21h14"/><path d="M15.5 5.5l4-1.5M15.5 7.5l4 1.5" opacity=".8"/>`;
  if (!_ICON_BODIES.medal) _ICON_BODIES.medal = `<path d="M8 3.5l2.5 5M16 3.5l-2.5 5"/><circle${D} cx="12" cy="14.5" r="6"/><circle cx="12" cy="14.5" r="6"/><path d="M12 11.5l.95 1.95 2.15.3-1.55 1.5.37 2.13L12 16.4l-1.92 1 .37-2.13-1.55-1.5 2.15-.3z"/>`;
  if (!_ICON_BODIES.people) _ICON_BODIES.people = `<circle${D} cx="9" cy="8.5" r="3"/><circle cx="9" cy="8.5" r="3"/><path d="M3.5 19.5c.6-3.3 2.7-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M15.5 14.6c2.6-.3 4.4 1.2 5 4.4"/>`;
}
if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, {
  deco_wreck: 'boat', deco_coralbush: 'coral', deco_seafan: 'coral', deco_lighthouse: 'lighthouse', deco_anchor: 'anchor',
  deco_buoy: 'wave', deco_treasure: 'gift', deco_turtle: 'heart', deco_glowfish: 'sparkle',
  // phase-7 pieces that never had their own mapping in the shop grid
  deco_moss: 'plant', deco_fern: 'plant', deco_driftwood: 'plant', deco_diver: 'sparkle', deco_anemone: 'coral',
  deco_lantern: 'lantern', deco_arch: 'stone', deco_chest: 'gift', deco_clam: 'pearl', deco_castle: 'home',
  offshore: 'boat',
});

/* ---------- shop: new decorations (beauty / set mirror DECOR_DEFS) ---------- */
const V3H_SHOP_DECOR = [
  { id: 'deco_seafan',    name: '海扇',     icon: '🪸', category: 'tank', beauty: 12, set: 'reef',   desc: '紫色的网状珊瑚，随水流轻轻扇动，美观 12 ·「珊瑚礁」', price: 420,  maxOwn: 2 },
  { id: 'deco_coralbush', name: '彩珊瑚丛', icon: '🪸', category: 'tank', beauty: 20, set: 'reef',   desc: '鹿角珊瑚、脑珊瑚挤成一丛，美观 20 ·「珊瑚礁」', price: 760,  maxOwn: 2 },
  { id: 'deco_buoy',      name: '红白浮标', icon: '🛟', category: 'tank', beauty: 8,  set: 'harbor', desc: '沉到缸底的旧浮标，还在一摇一晃，美观 8 ·「海港灯塔」', price: 300,  maxOwn: 2 },
  { id: 'deco_anchor',    name: '老船锚',   icon: '⚓', category: 'tank', beauty: 16, set: 'harbor', desc: '锈迹斑斑的铁锚，缠着一圈旧缆绳，美观 16 ·「海港灯塔」', price: 560,  maxOwn: 1 },
  { id: 'deco_wreck',     name: '沉船',     icon: '🚢', category: 'tank', beauty: 50, set: 'wreck',  desc: '半截船身斜插在沙里，舷窗里透出微光，美观 50 ·「沉船遗迹」', price: 3600, maxOwn: 1 },
];
// reward-only pieces (never on sale; caps used when a reward would exceed them)
const V3H_REWARD_DECOR = {
  deco_lighthouse: { name: '小灯塔', maxOwn: 1 }, deco_turtle: { name: '海龟摆件', maxOwn: 1 },
  deco_treasure: { name: '海盗宝藏', maxOwn: 1 }, deco_glowfish: { name: '发光的大鱼', maxOwn: 1 },
};
if (typeof SHOP_ITEMS !== 'undefined') for (const it of V3H_SHOP_DECOR) if (!SHOP_ITEMS.some(x => x.id === it.id)) SHOP_ITEMS.push(it);
// the 鱼缸 tab lists every tank decoration (phase-7 pieces used to spill into 钓具)
if (typeof SHOP_TABS !== 'undefined') {
  const tab = SHOP_TABS.find(t => t.id === 'tank');
  if (tab && tab.items) for (const it of SHOP_ITEMS) if (it.category === 'tank' && !tab.items.includes(it.id)) tab.items.push(it.id);
}

/* ---------- keepsakes (home shelf) ---------- */
const V3H_KEEPSAKES = {
  logbook:    { name: '外公的航海日志', from: '第七章', desc: '牛皮封面，扉页刻着你的名字。' },
  glowfloat:  { name: '老墨的夜光浮漂', from: '第八章', desc: '夜里会发出淡淡的蓝光。' },
  oarfish:    { name: '「深海之光」合影', from: '第八章', desc: '你、老墨，还有那条会发光的大鱼。' },
  ship_model: { name: '小鲸号模型', from: '铁钩船长', desc: '船长用一个冬天削出来的。' },
  octo_sign:  { name: '迷你招牌', from: '章鱼店长', desc: '店长把旧招牌改成了你的门牌。' },
  tea_set:    { name: '婆婆的茶壶', from: '龟婆婆', desc: '外公和婆婆喝了五十年茶的那只。' },
  dna_model:  { name: '双螺旋贝壳', from: '海獭博士', desc: '博士用贝壳串成的基因模型。' },
  shark_card: { name: '镀金名片（真的）', from: '鲨老板', desc: '背面写着：给唯一的对手。' },
  gyowall:    { name: '鱼拓墙', from: '成就', desc: '把你最大的几张鱼拓挂满墙。' },
};

const V3H = {
  st(gs = Game.state) {
    if (!gs) return null;
    if (!gs.story && typeof Story !== 'undefined' && Story.ensure) Story.ensure(gs);
    const st = gs.story || (gs.story = {});
    if (!st.v3h || typeof st.v3h !== 'object') st.v3h = {};
    const v = st.v3h;
    if (!Array.isArray(v.keep)) v.keep = [];
    v.keep = v.keep.filter(k => V3H_KEEPSAKES[k]);
    if (!v.seen || typeof v.seen !== 'object') v.seen = {};
    return v;
  },
  hasKeep(id, gs = Game.state) { const v = gs && gs.story && gs.story.v3h; return !!(v && Array.isArray(v.keep) && v.keep.includes(id)); },
  giveKeep(id, gs = Game.state) { const v = this.st(gs); if (!v || !V3H_KEEPSAKES[id] || v.keep.includes(id)) return false; v.keep.push(id); return true; },
  itemName(id) {
    return (typeof SHOP_ITEMS !== 'undefined' && SHOP_ITEMS.find(x => x.id === id)?.name) || (typeof SHOP_ITEMS_PEARL !== 'undefined' && SHOP_ITEMS_PEARL.find(x => x.id === id)?.name)
      || V3H_REWARD_DECOR[id]?.name || (typeof DECOR_DEFS !== 'undefined' && DECOR_DEFS[id]?.name) || id;
  },
  itemCap(id) {
    const s = (typeof SHOP_ITEMS !== 'undefined' && SHOP_ITEMS.find(x => x.id === id)) || (typeof SHOP_ITEMS_PEARL !== 'undefined' && SHOP_ITEMS_PEARL.find(x => x.id === id));
    if (s) return { cap: s.maxOwn || 99, price: s.price || 100 };
    if (V3H_REWARD_DECOR[id]) return { cap: V3H_REWARD_DECOR[id].maxOwn, price: 800 };
    return { cap: 99, price: 100 };
  },
  /** Dive look unlock through the inventory key dive_pals.js already honours (outfit_<id>). Soft: no outfit table → coins. */
  outfitName(id) { return (typeof DIVE_OUTFITS !== 'undefined' && DIVE_OUTFITS.find(o => o.id === id)?.name) || null; },
  /**
   * Hand out a list of rewards: [{coins}, {pearls}, {item, n}, {keep}, {outfit}].
   * Returns { html (banner chips), text (one line for a notification) }.
   */
  reward(list, gs = Game.state) {
    if (!gs) return { html: '', text: '' };
    const inv = gs.inventory || (gs.inventory = {}), chips = [], words = [];
    const add = (ic, label) => { chips.push(`<span>${icon(ic, 18)}${_esc(label)}</span>`); words.push(label); };
    for (const r of list || []) {
      if (r.coins) { gs.coins += r.coins; add('coin', `+${r.coins}`); }
      if (r.pearls) { gs.pearls = (gs.pearls || 0) + r.pearls; add('pearl', `+${r.pearls}`); }
      if (r.item) {
        const n = r.n || 1, { cap, price } = this.itemCap(r.item), have = inv[r.item] || 0, give = Math.max(0, Math.min(n, cap - have));
        if (give > 0) { inv[r.item] = have + give; add(/^deco_/.test(r.item) ? (ICON_FOR?.[r.item] || 'coral') : (ICON_FOR?.[r.item] || 'gift'), `${this.itemName(r.item)}${give > 1 ? ' ×' + give : ''}`); }
        const extra = n - give;
        if (extra > 0) { const c = Math.round(price * 0.5 * extra); gs.coins += c; add('coin', `+${c}（${this.itemName(r.item)}已满）`); }
      }
      if (r.keep && this.giveKeep(r.keep, gs)) add('home', V3H_KEEPSAKES[r.keep].name);
      if (r.outfit) {
        const nm = this.outfitName(r.outfit);
        if (nm && !(inv['outfit_' + r.outfit] > 0)) { inv['outfit_' + r.outfit] = 1; add('palette', `潜水装扮「${nm}」`); }
        else if (!nm) { gs.coins += 300; add('coin', '+300'); }
      }
    }
    try { UIManager.updateHUD(); } catch (e) { /* HUD not ready */ }
    return { html: chips.join(''), text: words.join('、') };
  },
};

/* ---------- Aquarium.beauty for any number of sets ---------- */
(() => {
  if (typeof Aquarium === 'undefined') return;
  const origBeauty = Aquarium.beauty;
  Aquarium.beauty = function (gs = Game.state) {
    const decor = gs?.tank?.decor || [];
    // nothing outside the phase-7 sets placed → the original (keeps its numbers exactly)
    if (!decor.some(d => { const s = DECOR_DEFS[d.id]?.set; return s && !['reef', 'stream', 'wreck'].includes(s); })) return origBeauty.call(this, gs);
    const sets = {}, kinds = {};
    for (const k of Object.keys(DECOR_SETS)) { sets[k] = 0; kinds[k] = new Set(); }
    let sum = 0, plants = 0;
    for (const d of decor) {
      const df = DECOR_DEFS[d.id]; if (!df) continue;
      sum += df.beauty * (0.85 + 0.15 * (d.scale || 1));
      plants += df.plant || 0;
      if (df.set && sets[df.set] !== undefined) { sets[df.set]++; kinds[df.set].add(d.id); }
    }
    let theme = 1; const themes = [];
    for (const k in sets) if (sets[k] >= 3) { const full = kinds[k].size >= 4; theme += full ? 0.35 : 0.25; themes.push({ id: k, name: DECOR_SETS[k].name, full }); }
    const plant = 0.85 + 0.05 * Math.min(6, plants);
    return { total: Math.round(AQ.BASE_BEAUTY + sum * theme * plant), sum: Math.round(sum), theme, plant, themes, sets, count: decor.length };
  };
})();

/* ---------- home: keepsake shelf + 鱼拓墙 ---------- */
const V3HHome = {
  /** Shelf slots (room units): two planks right of the window. */
  SLOTS: [[757, -262], [786, -262], [815, -262], [844, -262], [757, -330], [786, -330], [815, -330], [844, -330]],
  ORDER: ['logbook', 'ship_model', 'tea_set', 'octo_sign', 'dna_model', 'shark_card', 'glowfloat'],
  draw(ctx, gs, t, night) {
    const v = gs && gs.story && gs.story.v3h; if (!v || !v.keep || !v.keep.length) return;
    const items = this.ORDER.filter(k => v.keep.includes(k));
    const rows = items.length > 4 ? 2 : items.length ? 1 : 0;
    for (let r = 0; r < rows; r++) this._plank(ctx, -262 - r * 68);
    items.forEach((k, i) => { const [x, y] = this.SLOTS[i]; try { this.k[k].call(this, ctx, x, y, t, night); } catch (e) { /* decoration only */ } });
    if (v.keep.includes('oarfish')) this._photo(ctx, t);
    if (v.keep.includes('gyowall')) this._gyoWall(ctx, gs);
  },
  _rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); },
  _plank(ctx, y) {
    ctx.fillStyle = 'rgba(80,50,30,0.22)'; ctx.fillRect(744, y + 3, 116, 6);
    ctx.fillStyle = '#8a5a3c'; this._rr(ctx, 740, y - 1, 120, 7, 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,190,0.25)'; ctx.fillRect(742, y - 1, 116, 1.5);
    ctx.fillStyle = '#6e4630'; ctx.fillRect(752, y + 6, 4, 9); ctx.fillRect(844, y + 6, 4, 9);
  },
  k: {
    logbook(ctx, x, y) {
      ctx.fillStyle = '#5a3a26'; this._rr(ctx, x - 12, y - 9, 24, 9, 2); ctx.fill();
      ctx.fillStyle = '#efe3c6'; ctx.fillRect(x - 11, y - 8, 22, 2.5);
      ctx.fillStyle = '#8a5a3c'; this._rr(ctx, x - 12, y - 17, 24, 8, 2); ctx.fill();
      ctx.strokeStyle = '#d9b25a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 3, y - 17); ctx.lineTo(x - 3, y - 9); ctx.stroke();
      // tiny compass on top
      ctx.fillStyle = '#c99a5e'; ctx.beginPath(); ctx.arc(x + 4, y - 21, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fbf3e4'; ctx.beginPath(); ctx.arc(x + 4, y - 21, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8806a'; ctx.beginPath(); ctx.moveTo(x + 4, y - 23.6); ctx.lineTo(x + 5, y - 21); ctx.lineTo(x + 3, y - 21); ctx.fill();
    },
    ship_model(ctx, x, y, t) {
      ctx.fillStyle = '#6e4630'; ctx.fillRect(x - 9, y - 3, 18, 3);
      ctx.fillStyle = '#4f8fc0'; ctx.beginPath(); ctx.moveTo(x - 13, y - 10); ctx.quadraticCurveTo(x, y - 1, x + 13, y - 10); ctx.lineTo(x + 10, y - 5); ctx.lineTo(x - 10, y - 5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 30); ctx.stroke();
      ctx.fillStyle = '#fffaf2'; ctx.beginPath(); ctx.moveTo(x + 1, y - 29); ctx.lineTo(x + 11, y - 11); ctx.lineTo(x + 1, y - 11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe3a3'; ctx.beginPath(); ctx.moveTo(x - 1, y - 25); ctx.lineTo(x - 9, y - 11); ctx.lineTo(x - 1, y - 11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8806a'; ctx.beginPath(); ctx.moveTo(x, y - 30); ctx.lineTo(x + 6 + Math.sin(t * 2) * 1.2, y - 28); ctx.lineTo(x, y - 26); ctx.fill();
    },
    tea_set(ctx, x, y) {
      ctx.fillStyle = '#5f9a74'; ctx.beginPath(); ctx.ellipse(x - 3, y - 8, 9, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4b7f5e'; ctx.fillRect(x - 8, y - 2, 10, 2);
      ctx.strokeStyle = '#5f9a74'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x + 5, y - 9); ctx.quadraticCurveTo(x + 10, y - 12, x + 11, y - 15); ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 12, y - 8, 3.4, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
      ctx.fillStyle = '#d9b25a'; ctx.beginPath(); ctx.arc(x - 3, y - 16, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(x - 6, y - 11, 2.5, 1.6, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2ead8'; this._rr(ctx, x + 7, y - 6, 6, 6, [0, 0, 2, 2]); ctx.fill();
    },
    octo_sign(ctx, x, y) {
      ctx.fillStyle = '#6e4630'; ctx.fillRect(x - 1, y - 12, 2, 12);
      ctx.fillStyle = '#c99a5e'; this._rr(ctx, x - 12, y - 26, 24, 15, 3); ctx.fill();
      ctx.strokeStyle = '#8a5a3c'; ctx.lineWidth = 1; this._rr(ctx, x - 12, y - 26, 24, 15, 3); ctx.stroke();
      ctx.fillStyle = '#ff9a7c'; ctx.beginPath(); ctx.arc(x, y - 20.5, 4, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 4, y - 20.5, 8, 2);
      ctx.strokeStyle = '#ff9a7c'; ctx.lineWidth = 1.3; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 3, y - 18.5); ctx.quadraticCurveTo(x + i * 5, y - 15, x + i * 6, y - 14); ctx.stroke(); }
      ctx.fillStyle = '#3a2a20'; ctx.fillRect(x - 2, y - 22, 1, 1.2); ctx.fillRect(x + 1, y - 22, 1, 1.2);
    },
    dna_model(ctx, x, y, t) {
      ctx.fillStyle = '#8a5a3c'; this._rr(ctx, x - 8, y - 4, 16, 4, 1.5); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const yy = y - 6 - i * 3, ph = i * 0.75 + t * 0.6, a = Math.sin(ph) * 6;
        ctx.strokeStyle = 'rgba(120,96,80,0.5)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x - a, yy); ctx.lineTo(x + a, yy); ctx.stroke();
        ctx.fillStyle = '#f5b8c8'; ctx.beginPath(); ctx.arc(x - a, yy, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a8e0e3'; ctx.beginPath(); ctx.arc(x + a, yy, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    },
    shark_card(ctx, x, y, t) {
      ctx.strokeStyle = '#6e4630'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 2, y - 16); ctx.moveTo(x + 6, y); ctx.lineTo(x + 2, y - 16); ctx.stroke();
      const g = ctx.createLinearGradient(x - 11, 0, x + 11, 0);
      g.addColorStop(0, '#c48c28'); g.addColorStop(0.5, '#ffe28a'); g.addColorStop(1, '#c48c28');
      ctx.save(); ctx.translate(x, y - 14); ctx.rotate(-0.08);
      ctx.fillStyle = g; this._rr(ctx, -11, -8, 22, 13, 2); ctx.fill();
      ctx.fillStyle = 'rgba(120,80,20,0.7)'; ctx.fillRect(-8, -4, 9, 1.4); ctx.fillRect(-8, -1, 13, 1.2);
      ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.35 * Math.max(0, Math.sin(t * 1.3))})`; ctx.beginPath(); ctx.moveTo(4, -8); ctx.lineTo(8, -8); ctx.lineTo(1, 5); ctx.lineTo(-3, 5); ctx.fill();
      ctx.restore();
    },
    glowfloat(ctx, x, y, t, night) {
      const k = 0.6 + 0.4 * Math.sin(t * 1.4);
      const gr = ctx.createRadialGradient(x, y - 14, 0, x, y - 14, 22);
      gr.addColorStop(0, `rgba(140,230,255,${(night ? 0.55 : 0.22) * k})`); gr.addColorStop(1, 'rgba(140,230,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(x - 24, y - 38, 48, 40);
      ctx.fillStyle = '#6e4630'; ctx.fillRect(x - 6, y - 3, 12, 3);
      ctx.fillStyle = '#e8806a'; ctx.beginPath(); ctx.ellipse(x, y - 10, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgb(${190 + 40 * k},245,255)`; ctx.beginPath(); ctx.ellipse(x, y - 13, 4.5, 3.4, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 17); ctx.lineTo(x, y - 26); ctx.stroke();
    },
  },
  /** The finale photo: a deep-blue snapshot with a silver ribbon fish, hung above the shelf. */
  _photo(ctx, t) {
    const x = 752, y = -416, w = 96, h = 60;
    ctx.fillStyle = 'rgba(80,50,30,0.22)'; ctx.fillRect(x + 3, y + 4, w, h);
    ctx.fillStyle = '#3a2a20'; ctx.fillRect(x, y, w, h);
    const g = ctx.createLinearGradient(0, y + 5, 0, y + h - 5); g.addColorStop(0, '#1d4f7a'); g.addColorStop(1, '#06142a');
    ctx.fillStyle = g; ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 5, y + 5, w - 10, h - 10); ctx.clip();
    const glow = ctx.createRadialGradient(x + 50, y + 30, 0, x + 50, y + 30, 40); glow.addColorStop(0, 'rgba(170,230,255,0.45)'); glow.addColorStop(1, 'rgba(170,230,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#dfe8f2'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i <= 20; i++) { const u = i / 20, px = x + 12 + u * 72, py = y + 34 - u * 10 + Math.sin(u * 9 + t * 1.2) * 4; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke();
    ctx.strokeStyle = '#e0283a'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i <= 20; i++) { const u = i / 20, px = x + 12 + u * 72, py = y + 31 - u * 10 + Math.sin(u * 9 + t * 1.2) * 4; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke();
    ctx.fillStyle = '#e0283a'; ctx.beginPath(); ctx.ellipse(x + 86, y + 20, 5, 2, -0.9, 0, Math.PI * 2); ctx.fill();
    // two silhouettes in a boat at the top edge (you and 老墨)
    ctx.fillStyle = 'rgba(10,20,36,0.85)'; ctx.beginPath(); ctx.moveTo(x + 20, y + 10); ctx.quadraticCurveTo(x + 32, y + 15, x + 44, y + 10); ctx.lineTo(x + 42, y + 7); ctx.lineTo(x + 22, y + 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 27, y + 5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2e3a'; ctx.beginPath(); ctx.arc(x + 37, y + 4.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a86a'; ctx.beginPath(); ctx.moveTo(x + 33, y + 3); ctx.lineTo(x + 37, y); ctx.lineTo(x + 41, y + 3); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffe3a3'; ctx.font = `700 8px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'sans-serif'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('深海之光', x + w / 2, y + h - 2.5);
  },
  _gyoCache: new Map(),
  /** 鱼拓墙: the 2nd and 3rd biggest record prints, under the codex frame. */
  _gyoWall(ctx, gs) {
    if (typeof Codex === 'undefined' || !Codex.printCanvas) return;
    const recs = Object.entries(gs.codexRecords || {}).filter(([, r]) => r && r.best).sort((a, b) => (b[1].best.ts || 0) - (a[1].best.ts || 0));
    const latest = recs[0], rest = recs.slice(1, 3);
    const spots = [[150, -318], [300, -318]];
    spots.forEach(([x, y], i) => {
      ctx.fillStyle = 'rgba(80,50,30,0.2)'; ctx.fillRect(x + 3, y + 4, 80, 50);
      ctx.fillStyle = '#6e4a32'; ctx.fillRect(x, y, 80, 50);
      ctx.fillStyle = '#f4ead4'; ctx.fillRect(x + 4, y + 4, 72, 42);
      const e = rest[i];
      if (e) {
        const key = `${e[0]}|${e[1].best.ts}`; let c = this._gyoCache.get(key);
        if (!c) { c = Codex.printCanvas(Number(e[0]), e[1].best); this._gyoCache.set(key, c); if (this._gyoCache.size > 8) this._gyoCache.delete(this._gyoCache.keys().next().value); }
        ctx.drawImage(c, x + 6, y + 6, 68, 38);
      } else {
        ctx.strokeStyle = 'rgba(110,74,50,0.35)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.strokeRect(x + 10, y + 10, 60, 30); ctx.setLineDash([]);
      }
    });
    // a little brass plaque between the frames
    ctx.fillStyle = '#c99a5e'; this._rr(ctx, 236, -302, 58, 13, 3); ctx.fill();
    ctx.fillStyle = '#5a3a26'; ctx.font = `700 8px ${typeof _FISH_UI_FONT !== 'undefined' ? _FISH_UI_FONT : 'sans-serif'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('我的鱼拓墙', 265, -295.5);
  },
};
(() => {
  if (typeof HomeScene === 'undefined' || !HomeScene.prototype._drawWallDecor) return;
  const orig = HomeScene.prototype._drawWallDecor;
  HomeScene.prototype._drawWallDecor = function (ctx, m) {
    orig.call(this, ctx, m);
    try { V3HHome.draw(ctx, this.gs || Game.state, this.t || 0, (this._L && this._L.lamp > 0.5)); } catch (e) { /* decoration only */ }
  };
})();
