'use strict';
// AquaWorld — V6-R 鱼苗性状慢慢揭晓 (hooks only; edits elsewhere are marked // V6-R)
/* ==========================================================================
   V6-R — FRY TRAITS REVEAL STEP BY STEP
   The genome is still fixed when the egg is laid (Genetics2.breed under V6-N's seeded rolls); only what the
   player may SEE changes as the fry eats 丰年虾. Stages (Game.feedFry grows a fry on the 5th feed):
     0 hatched      fedCount 0–1  species + sex. A pale translucent silhouette; everything else 「？」.
     1 colours      fedCount 2–3  主色 / 副色: the fry takes its real base colours, no pattern yet.
     2 pattern      fedCount 4    花纹 / 纹路, 体型 / 鳍型 and the strain name: drawn with its full pattern.
     3 grown        5th feed      special genes, mutations, rare variants, line generation / awakening (纯N /
                                  将觉醒), 体格 and birth size — a sparkle + 「长大了！是稀有的『XX』花色！」.
   Eggs show only their species (a pearly egg: no colour hint any more).
   Nothing hidden leaks before its stage: fry / egg cards (name, thumbnail, chips, 珍贵, tooltips), the breeding
   room tags (V5-Q 纯N / 将觉醒), hatch toasts, the release confirms, the 「放生」 toast, parents' proven-carrier
   marks (moved from hatching to growing up). Codex / achievements already fire when the fry grows.
   Old saves: fry that were already hatched keep showing everything (fry.v6rAll), set on load when the save
   has no V6-R marker. Story fry (Chapter 6 legend) are always fully shown.
   Save: d.v6r = 1 marks a V6-R save (SaveSystem hooks, js/day.js pattern); a fry's stage is its fedCount.
   ========================================================================== */
const V6R = {
  COLOR_AT: 2, PATTERN_AT: 4, GROWN_AT: 5,
  STAGE_NAMES: ['刚孵化', '显色', '显花纹', '长大'],

  /* ---------- what is visible ---------- */
  isEgg(o) { return !!o && !('fedCount' in o) && o.offType != null && o.type == null; },
  /** 0 hatched · 1 colours · 2 pattern · 3 everything (grown / old save / story fry). Eggs: -1. */
  stage(o, egg) {
    if (!o) return 0;
    if (o.v6rAll || o.legend) return 3;
    if (egg === true || (egg === undefined && this.isEgg(o))) return -1;
    const n = o.fedCount || 0;
    return n >= this.GROWN_AT ? 3 : n >= this.PATTERN_AT ? 2 : n >= this.COLOR_AT ? 1 : 0;
  },
  /** knows(o, what): species · sex · color · pattern (pattern, scale, body, fins, strain) · all (specials, mutations, rare, gen, size). */
  knows(o, what, egg) {
    const s = this.stage(o, egg);
    if (what === 'species') return true;
    if (what === 'sex') return s >= 0;
    if (what === 'color') return s >= 1;
    if (what === 'pattern') return s >= 2;
    return s >= 3;
  },
  revealed(o, egg) { return this.stage(o, egg) >= 3; },
  /** Feeds left until the next reveal (and what it shows). */
  next(o) {
    const n = o.fedCount || 0, s = this.stage(o);
    if (s >= 3) return null;
    if (s === 0) return { left: this.COLOR_AT - n, what: '颜色' };
    if (s === 1) return { left: this.PATTERN_AT - n, what: '花纹' };
    return { left: this.GROWN_AT - n, what: '长大' };
  },
  stageText(o) {
    const nx = this.next(o); if (!nx) return '性状已全部揭晓';
    return nx.what === '长大' ? `再喂 ${nx.left} 次长大，揭晓稀有基因` : `再喂 ${nx.left} 次看${nx.what}`;
  },

  _real(o, egg) {
    try { return egg ? migrateGenes(o.genes, null, o.offType) : genomeOf(o); } catch (e) { return null; }
  },
  _type(o) { return o.type != null ? o.type : o.offType; },
  /** The genome the player is allowed to see: hidden loci are the species' wild type. */
  viewGenome(o, egg) {
    const type = this._type(o), real = this._real(o, egg), s = this.stage(o, egg);
    if (real && s >= 3) return real;
    const h = speciesGeneHint(type), two = a => [a, a];
    const g = { v: 2, gen: 1, BC: two(h.BC || 'o'), SC: two(h.SC || 'k'), PT: two('N'), PS: two('m'), BS: two(h.BS || 'n'), FN: two(h.FN || 'n'), SZ: two('N'), SP: two('0'), q: { hue: 0, sat: 0, lum: 0, phase: 0.5 } };
    if (!real) return Genetics2.sanitize(g);
    if (s >= 1) { g.BC = real.BC.slice(); g.SC = real.SC.slice(); const q = real.q || {}; g.q = { hue: q.hue || 0, sat: q.sat || 0, lum: q.lum || 0, phase: 0.5 }; }
    if (s >= 2) { g.PT = real.PT.slice(); g.PS = real.PS.slice(); g.BS = real.BS.slice(); g.FN = real.FN.slice(); g.q.phase = (real.q || {}).phase ?? 0.5; }
    return Genetics2.sanitize(g);
  },
  /** A fish-like object built only from visible info (no parents → no line / awakening, no mutations). */
  view(o, egg) {
    if (this.revealed(o, egg)) return o;
    const type = this._type(o), g = this.viewGenome(o, egg);
    return { type, def: FISH_TYPES[type], genes: g, colorVariant: genomeVariant(g), gender: o.gender, gen: 1, mutations: [], parentA: null, parentB: null };
  },
  speciesName(o) { return FISH_TYPES[this._type(o)]?.name || '鱼'; },
  /** Card / toast name. */
  name(o, egg) {
    if (egg === true || (egg === undefined && this.isEgg(o))) return `${this.speciesName(o)}的卵`;
    const s = this.stage(o);
    if (s >= 3) return fishStrainName(o);
    if (s === 0) return `${this.speciesName(o)}鱼苗`;
    return fishStrainName(this.view(o));
  },
  /** Thumbnail: a pale silhouette before the colours show. */
  thumb(o, W, H, style) {
    const s = this.stage(o), img = UIManager._fishThumbOf(this.view(o), W, H, style);
    return s === 0 ? `<span class="v6r-sil" title="还看不出颜色">${img}</span>` : img;
  },
  /** V5-Q line tag (纯N / 将觉醒) only once the fry has grown. */
  genLabel(o, egg) {
    if (!this.revealed(o, egg)) return '';
    try { return typeof Bloodline !== 'undefined' && Bloodline.genLabel ? Bloodline.genLabel(o) : ''; } catch (e) { return ''; }
  },
  genChip(o, egg) {
    if (!this.revealed(o, egg)) return '';
    try { return typeof Bloodline !== 'undefined' && Bloodline.genChip ? Bloodline.genChip(o) : ''; } catch (e) { return ''; }
  },
  mutChip(o, egg) { return this.revealed(o, egg) && (o.mutations || []).length ? '<span class="g2-mut-chip">突变！</span>' : ''; },
  stageChip(o) {
    const s = this.stage(o); if (s >= 3) return '';
    return `<span class="v6r-stage s${s}">${icon('shrimp', 11)}${_esc(this.stageText(o))}</span>`;
  },
  EGG_CSS: 'hsla(40,30%,88%,0.95)',

  /* ---------- trait card (V6-U1 「已知性状 / 待揭晓」) ---------- */
  traitCard(o, egg) {
    const known = [], later = [], q = x => `${x}：？`;
    const type = this._type(o), def = FISH_TYPES[type] || {};
    known.push('鱼种：' + (def.name || '?'));
    if (egg) {
      later.push('性别（孵化时揭晓）', q('颜色') + `（喂 ${this.COLOR_AT} 次）`, q('花纹 · 体型 · 鳍型') + `（喂 ${this.PATTERN_AT} 次）`, q('特殊基因 · 突变 · 血统 · 体格') + '（长大时）');
    } else {
      const s = this.stage(o), g = this._real(o), e = g ? Genetics2.express(g) : null;
      known.push(`性别：${o.gender === 'F' ? '雌 ♀' : '雄 ♂'}`);
      if (s >= 1 && e) known.push(`主色：${e.base.label}`, `副色：${e.second.label}`); else later.push(q('主色 / 副色') + `（再喂 ${this.COLOR_AT - (o.fedCount || 0)} 次）`);
      if (s >= 2 && e) {
        const ps = Genetics2.LOCI.PS.alleles, sc = g.PS[0] === g.PS[1] ? ps[g.PS[0]].label : ps[g.PS[0]].label + '/' + ps[g.PS[1]].label;
        known.push(`花纹：${e.pattern.label}`, `纹路：${sc}`, `体型：${e.body.label}`, `鳍型：${e.fin.label}`, `品系：${this.name(o)}`);
      } else later.push(q('花纹 · 纹路 · 体型 · 鳍型') + `（喂满 ${this.PATTERN_AT} 次）`, q('品系'));
      if (s >= 3 && e) {
        const tr = genomeTraits(g).filter(t => V6U1.RARE_TRAITS.includes(t));
        known.push('特殊基因：' + (e.special.names.length ? e.special.names.join('、') : '无'));
        if (tr.length) known.push('稀有花色：' + tr.map(t => GENE_TRAIT_LABELS[t] || t).join('、'));
        if ((o.mutations || []).length) known.push('突变：' + describeMutation(o.mutations[0]));
        const gl = this.genLabel(o); if (gl) known.push('血统：' + gl);
        known.push('体格：' + e.size.label);
        later.push(`出生体型（喂满 ${this.GROWN_AT} 次长成幼鱼时决定）`, '隐性基因（要等它长大繁育才显露）');
      } else later.push(q('特殊基因 · 稀有花色') + '（长大时）', q('突变'), q('血统 · 觉醒'), q('体格 · 出生体型'));
    }
    const head = egg || this.stage(o) < 3 ? '' : `<div class="v6r-next">${icon('sparkle', 13)}${_esc(this.stageText(o))}</div>`; // the stage chip sits on the card itself
    return `${head}<div class="v6u1-traits"><div class="v6t-col known"><b>${icon('check', 12)}已知性状</b>${known.map(x => `<span>${_esc(x)}</span>`).join('')}</div>
      <div class="v6t-col later"><b>${icon('info', 12)}待揭晓</b>${later.map(x => `<span>${_esc(x)}</span>`).join('')}</div></div>
      ${egg ? '' : `<div class="v6t-note">性状在产卵时就定了，喂丰年虾会一点点显出来：喂 ${this.COLOR_AT} 次看颜色，${this.PATTERN_AT} 次看花纹，${this.GROWN_AT} 次长大揭晓稀有基因。</div>`}`;
  },

  /* ---------- precious / release (only revealed info) ---------- */
  precious(o, egg, orig) {
    if (this.revealed(o, egg)) return orig(o, egg);
    const why = [], def = FISH_TYPES[this._type(o)];
    if (o.isMutation) why.push('意外的新鱼种');
    if (def && (def.rarity === 'rare' || def.rarity === 'legendary')) why.push(def.rarity === 'legendary' ? '传说鱼种' : '稀有鱼种');
    return why;
  },
  UNKNOWN_TXT: '还没长大，看不出是不是稀有花色',

  /* ---------- hatch / feed / grow moments ---------- */
  hatchMsg(egg, fry) {
    const sp = this.speciesName(fry), sex = fry.gender === 'F' ? '♀' : '♂';
    return egg.isMutation ? `🌟 孵出了意想不到的${sp}鱼苗（${sex}）！喂大了看看它是什么花色`
      : `🐣 ${sp}鱼苗孵化了（${sex}）！喂 ${this.COLOR_AT} 次丰年虾就能看到颜色`;
  },
  /** After a feed that did not grow the fry: stage-up toast + sparkle, else the countdown. */
  fed(fry) {
    const n = fry.fedCount || 0, g = this._real(fry), e = g ? Genetics2.express(g) : null;
    if (!fry.v6rAll && !fry.legend && e && n === this.COLOR_AT) {
      Game.notify(`🎨 颜色出来了！${this.speciesName(fry)}鱼苗是「${e.base.label}${e.second.label !== e.base.label ? ' / ' + e.second.label : ''}」`, 'success');
      this.sparkle(fry, 'color');
    } else if (!fry.v6rAll && !fry.legend && e && n === this.PATTERN_AT) {
      Game.notify(`✨ 花纹出来了！是「${this.name(fry)}」——再喂 1 次就长大了`, 'success');
      this.sparkle(fry, 'pattern');
    } else {
      const nx = this.next(fry);
      Game.notify(nx ? `🦐 喂食了！${this.stageText(fry)}` : `🦐 喂食了！还需 ${this.GROWN_AT - n} 次`, 'info');
    }
  },
  /** What makes a grown fry special (for the reveal toast). */
  rareOf(baby) {
    const g = genomeOf(baby), tr = genomeTraits(g).filter(t => V6U1.RARE_TRAITS.includes(t));
    const gl = (() => { try { return typeof Bloodline !== 'undefined' && Bloodline.genLabel ? Bloodline.genLabel(baby) : ''; } catch (e) { return ''; } })();
    return { traits: tr.map(t => GENE_TRAIT_LABELS[t] || t), muts: baby.mutations || [], gl, size: Genetics2.express(g).size };
  },
  /** The 5th feed: the fry is a young fish in the basket now — reveal everything with a moment. */
  grown(baby, fry) {
    // a recessive special showing in the baby proves both parents carry it (was at hatch before V6-R)
    try {
      const g = genomeOf(baby);
      for (const a of HIDDEN_SPECIALS) if (g.SP[0] === a && g.SP[1] === a) { Game._revealCarriers(fry.parentA, a); Game._revealCarriers(fry.parentB, a); }
    } catch (e) { /* */ }
    const r = this.rareOf(baby), name = fishDisplayName(baby);
    const rare = r.traits.length || r.muts.length || r.gl === '将觉醒' || fry.isMutation;
    let msg;
    if (r.traits.length) msg = `🌟 长大了！是稀有的『${r.traits[0]}』花色！${name}`;
    else if (r.muts.length) msg = `🧬 长大了！带着突变：${describeMutation(r.muts[0])}——${name}`;
    else if (r.gl === '将觉醒') msg = `🌟 长大了！${name} 是第 ${Bloodline.pendingDepth(baby)} 代纯血，血脉觉醒！`;
    else msg = `✨ 长大了！是『${name}』，已移入鱼篮`;
    const extra = [];
    if (r.gl && r.gl !== '将觉醒') extra.push(`${r.gl}血统`);
    if (r.size.name) extra.push(`${r.size.label}体格`);
    if (extra.length) msg += `（${extra.join(' · ')}）`;
    this.last = { msg, rare: !!rare, name, traits: r.traits, muts: r.muts.length, gl: r.gl };
    Game.notify(msg, rare ? 'v6rare' : 'achievement');
    this.sparkle(fry, rare ? 'rare' : 'grown');
    if (rare && !(r.gl === '将觉醒')) {
      const lbl = r.traits.length ? `🌟 长大了！稀有的『${r.traits[0]}』花色` : r.muts.length ? `🧬 突变！${describeMutation(r.muts[0])}` : '🌟 意想不到的新鱼种！';
      setTimeout(() => { try { Game.showRareCatch(baby, lbl); } catch (e) { /* */ } }, 350);
    }
  },
  /** A burst over the fry in the breeding room (canvas particles of BreedingScene). */
  sparkle(fry, kind) {
    const sc = Game.breeding; if (!sc || Game.scene !== 'breed' || !sc._fryAnimMap) return;
    const fa = sc._fryAnimMap.get(fry); if (!fa) return;
    const n = kind === 'rare' ? 26 : kind === 'grown' ? 18 : 10;
    const cols = kind === 'rare' ? ['#ffe08a', '#fff4c2', '#ffd43b', '#ffb3e6'] : kind === 'grown' ? ['#fff4c2', '#b3e5fc', '#ffe08a'] : ['#ffffff', '#b3e5fc', '#ffe08a'];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, v = (kind === 'rare' ? 50 : 30) + Math.random() * 50;
      sc._particles.push({ x: fa.x, y: fa.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, c: cols[i % cols.length], r: 1.6 + Math.random() * (kind === 'rare' ? 2.4 : 1.4), life: 1.1, maxLife: 1.1, sparkle: true });
    }
    if (kind === 'rare' || kind === 'grown') this._burst = { x: fa.x, y: fa.y, t0: performance.now(), rare: kind === 'rare' };
  },

  /* ---------- breeding room drawing ---------- */
  /** Draws the fry body for stages 0–2 (and full fish at 3); returns true when drawn. */
  drawFryBody(ctx, f, fa, sz) {
    const s = this.stage(f);
    const key = `${s}|${f.fedCount || 0}`;
    if (fa.v6rKey !== key) { fa.v6rKey = key; fa.v6rLook = null; }
    if (!fa.v6rLook) {
      const g = this.viewGenome(f), e = Genetics2.express(g);
      fa.v6rLook = { base: e.base, second: e.second, g };
    }
    const L = fa.v6rLook, dir = fa.facing, wob = fa.wobble;
    if (s >= 2) { // the real species shape with its full pattern (specials still hidden at stage 2)
      const type = this._type(f), def = FISH_TYPES[type];
      const shape = def && (FISH_SHAPES[def.shape] || (typeof _shapeOval !== 'undefined' ? _shapeOval : null));
      if (shape) {
        drawGlow(ctx, fa.x, fa.y, sz * 2.8 + 4, 'rgb(255,236,190)', 0.22);
        const fw = def.size.w, fh = def.size.h, k = (sz * 2.5) / fw;
        const like = { id: 0, type, def, genes: L.g, colorVariant: genomeVariant(L.g), level: 1, aw: '', wobble: wob, wobblePhase: (fa.phase || 0) + performance.now() / 300, glowPulse: Math.PI * 0.25 };
        ctx.save(); ctx.translate(fa.x, fa.y); ctx.scale(dir * k, k);
        try { shape(ctx, def, fw, fh, like); } catch (e) { /* fall back below */ ctx.restore(); return false; }
        ctx.restore();
        return true;
      }
    }
    let bodyCol, finCol;
    if (s <= 0) { bodyCol = 'rgba(220,240,252,0.55)'; finCol = 'rgba(220,240,252,0.36)'; }
    else {
      const b = L.base, c2 = L.second, bl = Math.max(30, Math.min(72, b.l));
      bodyCol = `hsl(${b.h | 0},${Math.min(90, b.s) | 0}%,${bl | 0}%)`;
      finCol = `hsla(${c2.h | 0},${Math.min(90, c2.s) | 0}%,${Math.max(26, Math.min(70, c2.l)) | 0}%,0.85)`;
    }
    drawGlow(ctx, fa.x, fa.y, sz * 2.8 + 4, s <= 0 ? 'rgb(200,230,255)' : 'rgb(255,236,190)', s <= 0 ? 0.2 : 0.26);
    ctx.save(); ctx.translate(fa.x, fa.y); ctx.scale(dir, 1); ctx.globalAlpha = s <= 0 ? 1 : 0.92;
    ctx.beginPath();
    ctx.moveTo(-sz, wob * sz * 0.4);
    ctx.bezierCurveTo(-sz * 1.7, wob * sz * 0.4 - sz * 0.5, -sz * 1.9, wob * sz * 0.4, -sz * 1.7, wob * sz * 0.4 + sz * 0.5);
    ctx.fillStyle = finCol; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, sz, sz * 0.5, wob * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = bodyCol; ctx.fill();
    if (s <= 0) { ctx.strokeStyle = 'rgba(235,248,255,0.55)'; ctx.lineWidth = 0.7; ctx.stroke(); } // glassy outline
    ctx.beginPath(); ctx.ellipse(sz * 0.1, -sz * 0.5, sz * 0.25, sz * 0.18, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = finCol; ctx.fill();
    if (sz > 5) {
      ctx.beginPath(); ctx.arc(sz * 0.55, -sz * 0.06, Math.max(1, sz * 0.18), 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
      ctx.beginPath(); ctx.arc(sz * 0.58, -sz * 0.10, Math.max(0.4, sz * 0.07), 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
    }
    ctx.restore();
    return true;
  },
  /** A soft ring after a grow-up (drawn over the scene for ~1 s). */
  drawBurst(ctx) {
    const b = this._burst; if (!b) return;
    const t = (performance.now() - b.t0) / 1000; if (t > 1.2) { this._burst = null; return; }
    ctx.save(); ctx.globalAlpha = (1 - t / 1.2) * 0.8;
    ctx.strokeStyle = b.rare ? '#ffd43b' : '#b3e5fc'; ctx.lineWidth = b.rare ? 2.5 : 1.5;
    ctx.beginPath(); ctx.arc(b.x, b.y, 6 + t * (b.rare ? 70 : 45), 0, Math.PI * 2); ctx.stroke();
    if (b.rare) { drawGlow(ctx, b.x, b.y, 30 + t * 40, 'rgb(255,220,120)', 0.5 * (1 - t / 1.2)); }
    ctx.restore();
  },

  /* ---------- old saves ---------- */
  markAll(br) { for (const f of (br && br.fry) || []) if (f && typeof f === 'object') f.v6rAll = true; },
};

/* ==========================================================================
   WIRING
   ========================================================================== */
(() => {
  if (typeof Game === 'undefined' || typeof UIManager === 'undefined' || typeof SaveSystem === 'undefined') return;
  if (UIManager._TOAST_ICON && !UIManager._TOAST_ICON.v6rare) UIManager._TOAST_ICON.v6rare = 'sparkle';

  /* ---------- save / load: d.v6r marks a V6-R save; older saves' fry stay fully shown ---------- */
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.v6r = 1; localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V6-R save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const old = !(data && data.v6r);
    const d = origMigrate.call(this, data);
    try { if (old) V6R.markAll(d.breedRoom); d.v6r = 1; } catch (e) { console.warn('V6-R migrate', e); }
    return d;
  };

  /* ---------- V6-U1 breed sheet: trait card, precious, release confirms, names ---------- */
  if (typeof V6U1 !== 'undefined') {
    V6U1.traitCard = function (o, egg) { return V6R.traitCard(o, !!egg); };
    const oPrec = V6U1.precious.bind(V6U1);
    V6U1.precious = function (o, egg) { return V6R.precious(o, !!egg, oPrec); };
    V6U1._nameOf = function (o, kind) { return V6R.name(o, kind === 'egg'); };
    V6U1.release = function (kind, i) {
      const o = this._list(kind)[i]; if (!o || this.locked(o)) return;
      const egg = kind === 'egg', name = this._nameOf(o, kind), pr = this.precious(o, egg), hid = !V6R.revealed(o, egg);
      const go = () => { this._drop([o]); Game.notify(`${name}回到了大海`, 'info'); };
      if (!pr.length && !hid) return go();
      const body = `<p><b>${_esc(name)}</b>${pr.length ? ' 很珍贵：' : ''}</p>${pr.length ? `<p class="aqw-confirm-warn">${_esc(pr.join('、'))}</p>` : ''}${hid ? `<p class="v6r-unknown">${egg ? '还没孵化，' : ''}${V6R.UNKNOWN_TXT}。</p>` : ''}<p>放生后就找不回来了。</p>`;
      UIManager.confirmBig({ title: `放生${egg ? '这枚卵' : '这条鱼苗'}？`, body, ok: '放生' }, go);
    };
    V6U1.releaseUnselected = function () {
      const br = Game.state?.breedRoom; if (!br) return;
      const items = [...(br.fry || []), ...(br.eggs || []).filter(e => !e.hatched)].filter(o => !o.v6keep && !this.locked(o));
      if (!items.length) return;
      const isEgg = o => !('fedCount' in o);
      const prec = items.filter(o => this.precious(o, isEgg(o)).length), hid = items.filter(o => !V6R.revealed(o, isEgg(o)));
      const nF = items.filter(o => !isEgg(o)).length, nE = items.length - nF;
      const what = [nF ? `${nF} 条鱼苗` : '', nE ? `${nE} 枚鱼卵` : ''].filter(Boolean).join('、');
      UIManager.confirmBig({ title: `放生 ${what}？`, body: `<p>没有勾选「留下」的都会回到大海，找不回来。</p>${prec.length ? `<p class="aqw-confirm-warn">其中 ${prec.length} 个很珍贵：${_esc(prec.slice(0, 4).map(o => this._nameOf(o, isEgg(o) ? 'egg' : 'fry')).join('、'))}${prec.length > 4 ? '…' : ''}</p>` : ''}${hid.length ? `<p class="v6r-unknown">${hid.length} 个${V6R.UNKNOWN_TXT}。</p>` : ''}`, ok: `放生 ${items.length} 个` },
        () => { this._drop(items); Game.notify(`${what}回到了大海`, 'info'); });
    };
  }

  /* ---------- breeding room: pearly eggs (no colour hint), the grow-up ring ---------- */
  if (typeof BreedingScene !== 'undefined') {
    BreedingScene.prototype._eggColour = function () { return { h: 40, s: 30, l: 86 }; };
    const oDraw = BreedingScene.prototype._drawFry;
    BreedingScene.prototype._drawFry = function (ctx) {
      const r = oDraw.apply(this, arguments);
      try { V6R.drawBurst(ctx); } catch (e) { /* */ }
      return r;
    };
  }
})();
