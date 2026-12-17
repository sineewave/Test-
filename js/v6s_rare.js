'use strict';
// AquaWorld — V6-S 稀有道具：基因提取液、神秘气息、古代鱼化石（复原 3 种远古鱼）、海神鳞片；实验室「珍藏」页和商场珍品柜
/* ==========================================================================
   RARE ITEMS (docs/PLAN_V6.md §1 S) — numbers in V6S_RARE (js/v6s_core.js)
   基因提取液  craft at the lab (coins + pearls + one rare fish) or find in pirate chests. Extracting takes ONE allele
              of one locus from a fish (it is unharmed but rests V6S_RARE.extractCd days) into a filled vial; dropping
              it on a fry in the breeding room overwrites one allele slot of that locus.
   神秘气息    festival rewards (once per festival a year) and sea-god offerings. The next clutch laid while you hold
              one consumes it: every egg's pattern / special alleles are strongly pulled toward rare ones.
   古代鱼化石  pirate chests. Restoring one at the lab (coins + pearls) brings back an extinct species the next
              morning (into the basket): 81 邓氏鱼 · 82 旋齿鲨 · 83 菊石 — each new one first, then at random.
   海神鳞片    pirate chests (main source) + trials; spent on the sea-god blessings (js/v6s_seagod.js).
   ========================================================================== */

/* ---------- the restored species ---------- */
const V6S_FOSSILS = [81, 82, 83];
Object.assign(FISH_TYPES, {
  81: { id: 81, name: '邓氏鱼', rarity: 'legendary', desc: '泥盆纪的海洋霸主，头上顶着骨板盔甲，嘴里是会自己磨利的骨刃', catchRate: 0, size: { w: 160, h: 64 }, tankable: true, basePrice: 900, body: '#6f7d84', fin: '#4a565c', eye: '#e8d890', glow: 'rgba(111,125,132,0.7)', speed: 0.8, shape: 'torpedo', catchable: false, fossil: true },
  82: { id: 82, name: '旋齿鲨', rarity: 'legendary', desc: '下巴上长着一圈螺旋形的牙齿，像一把卷起来的锯子', catchRate: 0, size: { w: 150, h: 44 }, tankable: true, basePrice: 780, body: '#7a8794', fin: '#3a4450', eye: '#d8e0e4', glow: 'rgba(122,135,148,0.7)', speed: 1.1, shape: 'torpedo', catchable: false, fossil: true },
  83: { id: 83, name: '菊石', rarity: 'rare', desc: '背着螺旋壳的远古头足类，壳上的花纹像菊花', catchRate: 0, size: { w: 64, h: 60 }, tankable: true, basePrice: 360, body: '#d8a466', fin: '#8a5228', eye: '#1a1410', glow: 'rgba(216,164,102,0.6)', speed: 0.45, shape: 'round', catchable: false, fossil: true },
});
if (typeof FISH_INFO !== 'undefined') Object.assign(FISH_INFO, {
  81: { group: 'ancient', zones: [], seasons: null, times: null, weather: null, bait: '化石复原', fight: 'steady', fightLabel: '—', cm: [400, 880], kg: [900, 4000], fossil: true,
    fact: '邓氏鱼生活在大约三亿七千万年前的泥盆纪，是盾皮鱼的一种。它没有真正的牙齿，颌骨边缘的骨板相互摩擦，越咬越锋利。', note: '咬合力大得吓人，可在鱼缸里，它只想慢慢地巡逻。', hint: '石头里睡着一个穿盔甲的大家伙……在实验室把化石复原吧。' },
  82: { group: 'ancient', zones: [], seasons: null, times: null, weather: null, bait: '化石复原', fight: 'steady', fightLabel: '—', cm: [300, 750], kg: [200, 1200], fossil: true,
    fact: '旋齿鲨生活在约二亿九千万年前。它的化石常常只剩下一个螺旋形的「齿轮」——新牙不断长出来，旧牙卷进螺旋的中心。', note: '科学家为了它的牙到底长在哪儿，争论了一百年。', hint: '一个卷成螺旋的牙齿化石……它的主人是谁？' },
  83: { group: 'ancient', zones: [], seasons: null, times: null, weather: null, bait: '化石复原', fight: 'gentle', fightLabel: '—', cm: [10, 60], kg: [0.5, 30], fossil: true,
    fact: '菊石是和鹦鹉螺亲缘很近的头足类，在恐龙灭绝时一同消失。壳内一格一格的气室帮它在水里升降，缝合线弯弯曲曲，像菊花的花瓣。', note: '壳上的纹路，比任何一位画家画得都细。', hint: '一块螺旋的石头，纹路像一朵菊花……' },
});
if (typeof CODEX_GROUPS !== 'undefined' && !CODEX_GROUPS.some(g => g.id === 'ancient')) CODEX_GROUPS.push({ id: 'ancient', name: '远古', no: '附章', sub: '化石 · 复原 · 灭绝的海', wash: ['#e9dcc0', '#c9b088', '#8a6a44'] });
if (typeof SPECIES2 !== 'undefined') {
  const D = (s0, s1, h, x = {}) => Object.assign({ side: -1, s0, s1, h, peak: 0.4, end: 0.25, sw: [0.5, 0.7] }, x);
  const A = (s0, s1, h, x = {}) => Object.assign({ side: 1, s0, s1, h, peak: 0.4, end: 0.2, sw: [0.5, 0.7] }, x);
  Object.assign(SPECIES2, {
    81: { // 邓氏鱼 — slate armoured giant; the head shield + jaw blades are drawn on top (V6SArt.fossilOverlay 'dunk')
      body: { a: 'torpedo', b: 'deep', t: 0.45 }, depth: 0.34, base: '#6f7d84', second: '#2c363c', belly: '#cfc8b4', counter: 0.8, fin: '#4a565c', finAlpha: 0.95, lockBody: true,
      pattern: { type: 'mottle', count: 20, scale: 1.1, intensity: 0.4, light: '#8a989e' },
      tail: { type: 'shark', len: 0.3, spread: 1.5 },
      fins: [D(0.46, 0.6, 0.45, { col: 'body' }), A(0.66, 0.74, 0.22, { col: 'body' })],
      pec: { s: 0.34, y: 0.6, len: 0.5, w: 0.4, droop: 0.7, col: 'body' }, mouth: { type: 'under', size: 1.2 }, eye: { color: '#e8d890', r: 0.06, s: 0.12, y: 0.32 },
      scales: 0, lateral: 0.1, gill: 0, geneWeight: 0.4, swim: { freq: 2.2, amp: 0.045, envP: 2.2 }, v6s: 'dunk',
    },
    82: { // 旋齿鲨 — a sleek grey shark with the tooth whorl under the jaw ('heli')
      body: { a: 'torpedo', b: 'slender', t: 0.3 }, depth: 0.22, base: '#7a8794', second: '#3a4450', belly: '#e4e8ea', counter: 0.9, counterSharp: true, fin: '#56626e', finAlpha: 0.97, lockBody: true,
      marks: [{ type: 'gillslits' }],
      tail: { type: 'shark', len: 0.32, spread: 1.6 },
      fins: [D(0.38, 0.5, 0.55, { col: 'body' }), D(0.7, 0.76, 0.22, { col: 'body' }), A(0.66, 0.72, 0.2, { col: 'body' })],
      pec: { s: 0.28, y: 0.7, len: 0.7, w: 0.35, droop: 0.7, col: 'body' }, mouth: { type: 'under', size: 0.9 }, eye: { color: '#d8e0e4', r: 0.05, s: 0.1, y: 0.3 },
      scales: 0, lateral: 0, gill: 0, geneWeight: 0.45, swim: { freq: 2.8, amp: 0.05, envP: 2.2 }, v6s: 'heli',
    },
    83: { // 菊石 — drawn whole by V6SArt.ammonite (coiled shell + tentacles); this template only feeds it colours
      body: 'round', depth: 0.9, base: '#d8a466', second: '#8a5228', belly: '#f2dcb4', fin: '#c08850', lockBody: true,
      pattern: { type: 'none' }, tail: { type: 'round', len: 0.1, spread: 1 }, fins: [], eye: { color: '#1a1410' }, swim: { freq: 1.5, amp: 0.01 }, v6s: 'ammonite',
    },
  });
}
// Fish 2.0: the fossils' extra strokes (and the ammonite's whole body)
(() => {
  if (typeof Fish2 === 'undefined') return;
  const oDraw = Fish2.draw;
  Fish2.draw = function (ctx, m, x, y, opts = {}) {
    const k = m && m.ph && m.ph.v6s;
    if (!k) return oDraw.apply(this, arguments);
    if (k === 'ammonite') return V6SArt.ammonite(ctx, m, x, y, Object.assign({ facing: 1, scale: 1 }, opts));
    const r = oDraw.apply(this, arguments);
    try { ctx.save(); ctx.translate(x, y); ctx.scale((opts.facing ?? 1) * (opts.scale ?? 1), opts.scale ?? 1); ctx.translate(m.ox, 0); V6SArt.fossilOverlay(ctx, m, k, opts); } catch (e) { /* */ } finally { ctx.restore(); }
    return r;
  };
})();

/* ---------- logic ---------- */
const RareLab = {
  _auraOn: false, _auraHits: 0,
  r(gs) { return V6S.rare(gs); },
  resting(f, gs = V6S.gs()) { const r = this.r(gs); return f && r && r.cd[f.id] > V6S.day() ? r.cd[f.id] - V6S.day() : 0; },
  alleleLabel(locus, a) { const L = Genetics2.LOCI[locus], A = L && L.alleles[a]; return A ? `${L.label}·${A.label || A.name || a}` : `${locus}:${a}`; },
  /* 基因提取液 */
  craftCheck(gs = V6S.gs()) {
    const C = V6S_RARE.vial, fish = V6S.fishOnHand(gs, f => f.def.rarity === 'rare')[0] || null;
    return { ok: (gs.coins || 0) >= C.coins && (gs.pearls || 0) >= C.pearls && !!fish, fish,
      checks: [{ label: `金币 ${C.coins.toLocaleString()}`, ok: (gs.coins || 0) >= C.coins }, { label: `珍珠 ×${C.pearls}`, ok: (gs.pearls || 0) >= C.pearls }, { label: `稀有鱼 ×${C.rare}${fish ? `（${fish.f.def.name}）` : ''}`, ok: !!fish }] };
  },
  craftVial(gs = V6S.gs()) {
    const c = this.craftCheck(gs); if (!c.ok) return false;
    gs.coins -= V6S_RARE.vial.coins; gs.pearls -= V6S_RARE.vial.pearls; V6S.removeFish(c.fish.f, gs);
    V6S.add('gene_vial', 1, gs); AudioManager.sfxBuy?.();
    Game.notify('合成了一瓶「基因提取液」', 'achievement'); V6S.refresh();
    return true;
  },
  /** Take allele `slot` (0/1) of `locus` from fish `f` into a filled vial. */
  extract(f, locus, slot, gs = V6S.gs()) {
    const r = this.r(gs);
    if (!f || !Genetics2.LOCI[locus] || (slot !== 0 && slot !== 1)) return false;
    if (this.resting(f, gs)) { Game.notify(`${fishDisplayName(f)} 还在休息（${this.resting(f, gs)} 天）`, 'warning'); return false; }
    if (r.vials.length >= V6S_RARE.maxFilled) { Game.notify(`最多存 ${V6S_RARE.maxFilled} 瓶装好的基因，先用掉一瓶`, 'warning'); return false; }
    if (!V6S.take('gene_vial', 1, gs)) { Game.notify('没有空的基因提取液', 'warning'); return false; }
    const g = genomeOf(f), allele = g[locus][slot];
    r.vials.push({ locus, allele, from: fishDisplayName(f), type: f.type, day: V6S.day() });
    r.cd[f.id] = V6S.day() + V6S_RARE.extractCd;
    Game.notify(`提取了「${this.alleleLabel(locus, allele)}」，${fishDisplayName(f)} 要休息 ${V6S_RARE.extractCd} 天`, 'success');
    AudioManager.sfxCoin?.(); V6S.refresh(); GameBus.emit('rare:extract', locus, allele);
    return true;
  },
  /** Drop filled vial #vi on fry #fi (breeding room), replacing allele slot `slot`. */
  apply(vi, fi, slot, gs = V6S.gs()) {
    const r = this.r(gs), v = r.vials[vi], br = gs.breedRoom, fry = br && br.fry && br.fry[fi];
    if (!v || !fry || (slot !== 0 && slot !== 1)) return false;
    const g = migrateGenes(fry.genes, fry.colorVariant, fry.type);
    g[v.locus][slot] = v.allele; Genetics2.sanitize(g);
    fry.genes = g; fry.colorVariant = genomeVariant(g);
    (fry.mutations || (fry.mutations = [])).push({ locus: v.locus, from: '?', to: v.allele, vial: 1 });
    r.vials.splice(vi, 1);
    Game.notify(`把「${this.alleleLabel(v.locus, v.allele)}」滴给了鱼苗：${fishStrainName({ type: fry.type, genes: g })}`, 'achievement');
    AudioManager.sfxBreed?.(); V6S.refresh(); GameBus.emit('rare:apply', v.locus, v.allele);
    return true;
  },
  /* 神秘气息: bias a child genome (called from the Genetics2.breed wrap while a clutch is laid) */
  bias(child, rnd = Math.random) {
    const A = V6S_RARE.aura;
    for (let i = 0; i < 2; i++) {
      if (rnd() < A.pt) child.PT[i] = A.pts[Math.floor(rnd() * A.pts.length)];
      if (rnd() < A.sp) child.SP[i] = rnd() < A.dragon ? 'D' : A.sps[Math.floor(rnd() * A.sps.length)];
    }
    return child;
  },
  /* 古代鱼化石 */
  nextFossil(gs = V6S.gs()) { const r = this.r(gs), fresh = V6S_FOSSILS.filter(t => !r.restored[t]); return fresh.length ? fresh[0] : V6S_FOSSILS[Math.floor(Math.random() * V6S_FOSSILS.length)]; },
  restoreCheck(gs = V6S.gs()) {
    const C = V6S_RARE.fossil, r = this.r(gs);
    return { ok: !r.restoring && V6S.n('fossil', gs) >= 1 && (gs.coins || 0) >= C.coins && (gs.pearls || 0) >= C.pearls, busy: !!r.restoring,
      checks: [{ label: '古代鱼化石 ×1', ok: V6S.n('fossil', gs) >= 1 }, { label: `金币 ${C.coins.toLocaleString()}`, ok: (gs.coins || 0) >= C.coins }, { label: `珍珠 ×${C.pearls}`, ok: (gs.pearls || 0) >= C.pearls }] };
  },
  restore(gs = V6S.gs()) {
    const c = this.restoreCheck(gs), r = this.r(gs); if (!c.ok) return false;
    V6S.take('fossil', 1, gs); gs.coins -= V6S_RARE.fossil.coins; gs.pearls -= V6S_RARE.fossil.pearls;
    r.restoring = { type: this.nextFossil(gs), ready: V6S.day() + V6S_RARE.fossil.days, start: V6S.day() };
    Game.notify('化石放进了复原槽。海獭博士：明天早上来看看吧！', 'success');
    AudioManager.sfxBuy?.(); V6S.refresh();
    return true;
  },
  /** Morning (or lab visit): a finished restoration swims into the basket. */
  hatch(gs = V6S.gs()) {
    const r = this.r(gs); if (!r || !r.restoring || V6S.day() < r.restoring.ready) return null;
    const cap = typeof _FISHING_BASKET_CAP !== 'undefined' ? _FISHING_BASKET_CAP : 8;
    if (gs.basket.length >= cap) { Game.notify('远古鱼复原好了，可鱼篮满了——先腾出位置再去实验室', 'warning'); return null; }
    const type = r.restoring.type, f = new Fish(type, 'basket');
    f.age = 3600; f.birthScale = 0.62; f.generation = 1;
    gs.basket.push(f);
    r.restored[type] = (r.restored[type] || 0) + 1; r.restoring = null;
    const isNew = !gs.collection[type];
    try { gs.addCollection(type, f.colorVariant || 'normal'); gs.noteTraits?.(f); } catch (e) { /* */ }
    V6S.refresh();
    setTimeout(() => {
      const card = UIManager.p5Modal(`<div class="v6s-fossil-card"><div class="v6s-kick">${icon('fossil', 15)}海洋研究所 · 化石复原</div>
          <h3 class="p5c-title">${isNew ? '新物种！' : ''}${V6S.esc(f.def.name)}复活了！</h3>
          <div class="v6s-fossil-fish">${UIManager._fishThumbOf(f, 220, 150, 'width:200px;height:136px;object-fit:contain;')}</div>
          <p class="p5c-body">${V6S.esc(f.def.desc)}<br><small>放进了鱼篮。可以养进鱼缸，也会写进图鉴「远古」一章。</small></p></div>
        <div class="p5c-actions"><button class="btn v6s-codex">${icon('codex', 16)}看图鉴</button><button class="btn btn-primary v6s-ok">${icon('check', 18)}太好了</button></div>`, 'v6s-modal', { dismissable: true });
      if (!card) return;
      card.querySelector('.v6s-ok').onclick = () => UIManager.p5CloseModal();
      card.querySelector('.v6s-codex').onclick = () => { UIManager.p5CloseModal(); try { UIManager.openPanel('codex'); setTimeout(() => UIManager._codexDetail?.(type), 300); } catch (e) { /* */ } };
      AudioManager.sfxAchievement?.();
    }, 300);
    GameBus.emit('rare:restored', type);
    return f;
  },
};

/* ---------- 神秘气息 on the next clutch ---------- */
(() => {
  if (typeof Genetics2 !== 'undefined') {
    const oBreed = Genetics2.breed;
    Genetics2.breed = function (a, b, opts) {
      const child = oBreed.apply(this, arguments);
      if (RareLab._auraOn) { RareLab.bias(child); RareLab._auraHits++; }
      return child;
    };
  }
  if (typeof Game !== 'undefined' && Game._checkBreedRoom) {
    const oCheck = Game._checkBreedRoom;
    Game._checkBreedRoom = function () {
      const gs = this.state, br = gs && gs.breedRoom;
      const armed = !!(br && br.fishA && br.fishB && V6S.n('mystic_aura', gs) > 0);
      RareLab._auraOn = armed; RareLab._auraHits = 0;
      try { return oCheck.apply(this, arguments); }
      finally {
        RareLab._auraOn = false;
        if (armed && RareLab._auraHits > 0) {
          V6S.take('mystic_aura', 1, gs);
          const r = V6S.rare(gs); r.aura.laid = (r.aura.laid || 0) + 1;
          const now = br.lastEggTime; for (const e of br.eggs || []) if (e.laidAt === now) e.v6sAura = 1;
          if (!this._quietBreed) this.notify('✨ 神秘气息飘进了繁育室：这一窝卵带着稀有的花色……', 'achievement');
          V6S.refresh();
        }
        RareLab._auraHits = 0;
      }
    };
  }
  if (typeof GameBus !== 'undefined') {
    GameBus.on('festival:done', ev => {
      try { const r = V6S.rare(); if (!r || !ev) return; const key = ev.key || `${ev.id}`; if (r.festivals[key]) return; r.festivals[key] = 1; V6S.add('mystic_aura', V6S_RARE.festivalAura); setTimeout(() => Game.notify('节日的奖品里还有一缕「神秘气息」！下一窝卵更容易出稀有花色', 'achievement'), 1600); V6S.refresh(); } catch (e) { console.warn('V6-S festival aura', e); }
    });
    GameBus.on('day:start', () => setTimeout(() => { try { if (Game.state && !Game._sleeping) RareLab.hatch(); } catch (e) { console.warn('V6-S hatch', e); } }, 2200));
  }
})();

/* ==========================================================================
   LAB TAB 「珍藏」 — inventory of rare items, gene extraction, fossil restoration
   ========================================================================== */
const RareUI = {
  sel: { fish: null, locus: null, vial: null, fry: null },
  html(gs) {
    const r = RareLab.r(gs), sel = this.sel;
    const inv = Object.keys(V6S_ITEMS).map(id => `<div class="v6s-inv${V6S.n(id, gs) ? '' : ' none'}">${icon(V6S_ITEMS[id].icon, 26)}<b>${V6S_ITEMS[id].name}</b><span class="v6s-inv-n">×${V6S.n(id, gs)}</span><small>${V6S_ITEMS[id].src}</small></div>`).join('');
    const maps = (gs.pirates && gs.pirates.maps) || [];
    // gene extraction
    const cc = RareLab.craftCheck(gs);
    const pool = V6S.fishOnHand(gs).slice().reverse();
    const fsel = pool.find(x => x.f.id === sel.fish) || null;
    const fishList = pool.length ? pool.slice(0, 18).map(x => { const rest = RareLab.resting(x.f, gs); return `<button class="v6s-pick${fsel && fsel.f === x.f ? ' on' : ''}${rest ? ' rest' : ''}" data-fish="${x.f.id}" ${rest ? 'aria-disabled="true"' : ''}>${UIManager._fishThumbOf(x.f, 72, 56, 'width:40px;height:31px;object-fit:contain;')}<span>${V6S.esc(fishDisplayName(x.f))}${rest ? `<small>休息 ${rest} 天</small>` : ''}</span></button>`; }).join('') : '<p class="v6s-dim">鱼篮和鱼缸里没有可以提取的鱼（起了名字的鱼不会被打扰）。</p>';
    let alleles = '';
    if (fsel) {
      const g = genomeOf(fsel.f);
      alleles = `<div class="v6s-alleles">${Genetics2.LOCUS_KEYS.map(k => [0, 1].map(i => `<button class="v6s-al${sel.locus === k + i ? ' on' : ''}" data-locus="${k}" data-slot="${i}">${V6S.esc(RareLab.alleleLabel(k, g[k][i]))}</button>`).join('')).join('')}</div>
        <button class="btn btn-primary v6s-do-extract" ${sel.locus && V6S.n('gene_vial', gs) && r.vials.length < V6S_RARE.maxFilled ? '' : 'aria-disabled="true"'}>${icon('vial', 16)}提取这个基因（用掉 1 瓶）</button>`;
    }
    const br = gs.breedRoom || {}, fry = br.fry || [];
    const vials = r.vials.length ? r.vials.map((v, i) => `<button class="v6s-pick${sel.vial === i ? ' on' : ''}" data-vial="${i}">${icon('vial', 22)}<span>${V6S.esc(RareLab.alleleLabel(v.locus, v.allele))}<small>来自 ${V6S.esc(v.from)}</small></span></button>`).join('') : '<p class="v6s-dim">还没有装好的基因。</p>';
    const fryList = fry.length ? fry.map((f, i) => `<button class="v6s-pick${sel.fry === i ? ' on' : ''}" data-fry="${i}">${UIManager._fishThumbOf({ type: f.type, def: FISH_TYPES[f.type], genes: f.genes, colorVariant: f.colorVariant }, 72, 56, 'width:40px;height:31px;object-fit:contain;')}<span>${V6S.esc(fishStrainName({ type: f.type, genes: f.genes }))}<small>鱼苗 · 第 ${f.gen || 2} 代</small></span></button>`).join('') : '<p class="v6s-dim">繁育室里没有鱼苗。</p>';
    const canApply = sel.vial != null && r.vials[sel.vial] && sel.fry != null && fry[sel.fry];
    let applyRow = '';
    if (canApply) { const v = r.vials[sel.vial], g = migrateGenes(fry[sel.fry].genes, fry[sel.fry].colorVariant, fry[sel.fry].type); applyRow = `<div class="v6s-apply">${[0, 1].map(i => `<button class="btn btn-sm btn-primary" data-apply="${i}">${icon('dna', 14)}换掉第 ${i + 1} 份「${V6S.esc(RareLab.alleleLabel(v.locus, g[v.locus][i]))}」</button>`).join('')}</div>`; }
    // fossils
    const rc = RareLab.restoreCheck(gs), rs = r.restoring;
    const restored = V6S_FOSSILS.map(t => `<span class="v6s-fos${r.restored[t] ? ' on' : ''}">${r.restored[t] ? UIManager._fishThumb(t) : icon('fossil', 30)}<b>${r.restored[t] ? FISH_TYPES[t].name : '？？？'}</b></span>`).join('');
    return `<div class="v6s-lab">
      <div class="v6s-sec">${icon('gift', 16)}珍藏柜 <small>都很贵，或者只能从海盗、海神、节日那里得到</small></div>
      <div class="v6s-invs">${inv}</div>
      ${maps.length ? `<p class="v6s-dim">${icon('tmap', 14)}藏宝图 ${maps.length} 张：${maps.map(m => V6S.esc(V6SPirates.zoneName(m.zone))).join('、')}（去那里潜水挖宝）</p>` : ''}
      <div class="v6s-sec">${icon('vial', 16)}基因提取 <small>鱼不会受伤，但要休息 ${V6S_RARE.extractCd} 天</small></div>
      <div class="v6s-craft">${icon('flask', 20)}<div><b>合成基因提取液</b><small>${cc.checks.map(c => `<i class="${c.ok ? 'ok' : ''}">${c.ok ? '✓' : '·'} ${V6S.esc(c.label)}</i>`).join(' ')}</small></div><button class="btn btn-sm ${cc.ok ? 'btn-primary' : ''} v6s-do-craft" ${cc.ok ? '' : 'aria-disabled="true"'}>合成</button></div>
      <div class="v6s-step"><b>① 选一条鱼</b>（有空瓶 ${V6S.n('gene_vial', gs)} 个 · 装好的 ${r.vials.length}/${V6S_RARE.maxFilled}）</div>
      <div class="v6s-picks">${fishList}</div>${alleles}
      <div class="v6s-step"><b>② 把装好的基因滴给鱼苗</b></div>
      <div class="v6s-two"><div class="v6s-picks">${vials}</div><div class="v6s-picks">${fryList}</div></div>${applyRow}
      <div class="v6s-sec">${icon('aura', 16)}神秘气息 <small>×${V6S.n('mystic_aura', gs)}</small></div>
      <p class="v6s-dim">只要身上带着神秘气息，繁育室下一次产卵就会自动用掉一缕：这一窝的花纹和特殊性状会强烈偏向稀有。${r.aura.laid ? `已经用过 ${r.aura.laid} 次。` : ''}</p>
      <div class="v6s-sec">${icon('fossil', 16)}化石复原 <small>复原后第二天早上放进鱼篮</small></div>
      <div class="v6s-fossils">${restored}</div>
      ${rs ? `<p class="v6s-restoring">${icon('time', 15)}正在复原……${V6S.day() >= rs.ready ? '好了！' : '明天早上就好'}</p>` : `<div class="v6s-craft">${icon('fossil', 20)}<div><b>复原一块化石</b><small>${rc.checks.map(c => `<i class="${c.ok ? 'ok' : ''}">${c.ok ? '✓' : '·'} ${V6S.esc(c.label)}</i>`).join(' ')}</small></div><button class="btn btn-sm ${rc.ok ? 'btn-primary' : ''} v6s-do-restore" ${rc.ok ? '' : 'aria-disabled="true"'}>复原</button></div>`}
    </div>`;
  },
  wire(body, gs) {
    const re = () => UIManager._renderLab(gs);
    body.querySelectorAll('[data-fish]').forEach(b => b.addEventListener('click', () => { const id = Number(b.dataset.fish); this.sel.fish = this.sel.fish === id ? null : id; this.sel.locus = null; re(); }));
    body.querySelectorAll('[data-locus]').forEach(b => b.addEventListener('click', () => { this.sel.locus = b.dataset.locus + b.dataset.slot; re(); }));
    body.querySelectorAll('[data-vial]').forEach(b => b.addEventListener('click', () => { const i = Number(b.dataset.vial); this.sel.vial = this.sel.vial === i ? null : i; re(); }));
    body.querySelectorAll('[data-fry]').forEach(b => b.addEventListener('click', () => { const i = Number(b.dataset.fry); this.sel.fry = this.sel.fry === i ? null : i; re(); }));
    body.querySelector('.v6s-do-craft')?.addEventListener('click', () => {
      const c = RareLab.craftCheck(gs); if (!c.ok) { Game.notify('材料不够：' + c.checks.filter(x => !x.ok).map(x => x.label).join('、'), 'warning'); return; }
      V6S.confirm({ title: '合成基因提取液', icon: 'flask', ok: '合成', body: `要用掉：<b>${V6S_RARE.vial.coins.toLocaleString()} 金币</b> · <b>珍珠 ×${V6S_RARE.vial.pearls}</b> · <b>${V6S.esc(fishDisplayName(c.fish.f))}</b>（稀有鱼，会被用掉）` }, () => { if (RareLab.craftVial(gs)) re(); });
    });
    body.querySelector('.v6s-do-extract')?.addEventListener('click', () => {
      const x = V6S.fishOnHand(gs).find(y => y.f.id === this.sel.fish), L = this.sel.locus; if (!x || !L) return;
      const locus = L.slice(0, 2), slot = Number(L.slice(2)), g = genomeOf(x.f);
      if (!V6S.n('gene_vial', gs)) { Game.notify('没有空的基因提取液', 'warning'); return; }
      V6S.confirm({ title: '提取基因', icon: 'vial', ok: '提取', body: `用掉 <b>基因提取液 ×1</b>，从 <b>${V6S.esc(fishDisplayName(x.f))}</b> 身上提取「${V6S.esc(RareLab.alleleLabel(locus, g[locus][slot]))}」。<br><small>它不会受伤，但要休息 ${V6S_RARE.extractCd} 天。</small>` }, () => { if (RareLab.extract(x.f, locus, slot, gs)) { this.sel.locus = null; re(); } });
    });
    body.querySelectorAll('[data-apply]').forEach(b => b.addEventListener('click', () => {
      const vi = this.sel.vial, fi = this.sel.fry, slot = Number(b.dataset.apply), v = RareLab.r(gs).vials[vi]; if (!v) return;
      V6S.confirm({ title: '滴给鱼苗', icon: 'dna', ok: '滴下去', body: `用掉装好的「${V6S.esc(RareLab.alleleLabel(v.locus, v.allele))}」，换掉这条鱼苗的第 ${slot + 1} 份基因。<br><small>换掉的基因就没有了。</small>` }, () => { if (RareLab.apply(vi, fi, slot, gs)) { this.sel.vial = null; re(); } });
    }));
    body.querySelector('.v6s-do-restore')?.addEventListener('click', () => {
      const c = RareLab.restoreCheck(gs); if (!c.ok) { Game.notify(c.busy ? '复原槽里已经有一块化石了' : '材料不够：' + c.checks.filter(x => !x.ok).map(x => x.label).join('、'), 'warning'); return; }
      V6S.confirm({ title: '复原化石', icon: 'fossil', ok: '开始复原', body: `要用掉：<b>古代鱼化石 ×1</b> · <b>${V6S_RARE.fossil.coins.toLocaleString()} 金币</b> · <b>珍珠 ×${V6S_RARE.fossil.pearls}</b><br><small>明天早上复原好。</small>` }, () => { if (RareLab.restore(gs)) re(); });
    });
  },
};
(() => {
  if (typeof UIManager === 'undefined' || !UIManager._renderLab) return;
  const oLab = UIManager._renderLab;
  UIManager._renderLab = function (gs) {
    const r = oLab.apply(this, arguments);
    try {
      gs = gs || Game.state;
      if (this._labTab === 'v6s') { try { RareLab.hatch(gs); } catch (e) { /* */ } }
      const tabs = document.getElementById('lab-tabs');
      if (tabs && !tabs.querySelector('[data-v6s]')) {
        if (this._labTab === 'v6s') tabs.querySelectorAll('.shop-tab').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); });
        tabs.insertAdjacentHTML('beforeend', `<button class="shop-tab${this._labTab === 'v6s' ? ' on' : ''}" data-v6s="1" role="tab" aria-selected="${this._labTab === 'v6s'}" onclick="UIManager.setLabTab('v6s')">${icon('vial', 18)}<span>珍藏</span></button>`);
      }
      if (this._labTab === 'v6s') {
        const body = document.getElementById('lab-body'); const top = body.scrollTop;
        body.innerHTML = RareUI.html(gs); body.scrollTop = top; RareUI.wire(body, gs);
      }
    } catch (e) { console.warn('V6-S lab', e); }
    return r;
  };
})();

/* ---------- 商场 · 珍珠页: a 珍品柜 showcase (not for sale — where to get them) ---------- */
(() => {
  if (typeof UIManager === 'undefined' || !UIManager._renderShop) return;
  const oShop = UIManager._renderShop;
  UIManager._renderShop = function (gs) {
    const r = oShop.apply(this, arguments);
    try {
      const tab = (typeof SHOP_TABS !== 'undefined' && SHOP_TABS.find(t => t.id === this._shopTab)) || null;
      const shelves = document.getElementById('shop-shelves');
      if (tab && tab.pearl && shelves && !shelves.querySelector('.v6s-showcase')) {
        shelves.insertAdjacentHTML('beforeend', `<div class="v6s-showcase"><div class="v6s-sec">${icon('sparkle', 16)}珍品柜 <small>章鱼店长：「这些可不是钱能买到的！」</small></div><div class="shelf-grid">${Object.keys(V6S_ITEMS).map(id => `<div class="shelf-item shelf-item-pearl shelf-coming v6s-show">
          <div class="shelf-item-icon">${icon(V6S_ITEMS[id].icon, 34)}</div><div class="shelf-item-name">${V6S_ITEMS[id].name}${V6S.n(id, gs) ? `<span class="owned-tag">×${V6S.n(id, gs)}</span>` : ''}</div>
          <div class="shelf-item-desc">${V6S_ITEMS[id].desc}</div><div class="shelf-item-desc v6s-src">${icon('info', 12)}${V6S_ITEMS[id].src}</div>
          <button class="btn btn-sm disabled" disabled>非卖品</button></div>`).join('')}</div></div>`);
      }
    } catch (e) { console.warn('V6-S shop', e); }
    return r;
  };
})();
