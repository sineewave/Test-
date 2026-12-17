'use strict';
// AquaWorld — 海洋研究所：梦想鱼委托与基因图鉴（阶段 6）
/* ============================================
   LAB  (海獭博士's dream-fish commissions)
   State: gs.story.town.lab = { week, quests:[…], salt, done }   (persisted with gs.story)
   A commission (quest):
     { id, tier, species|null, traits:[GENE_TRAIT_LABELS keys], color|null (BC allele), minGen|null,
       reward:{ coins, pearls, pts, item|null }, done:false, tut? }
   - 3 commissions per week (Clock day: week = floor((day-1)/7)); regenerated when the week changes.
   - Difficulty from progress: codex size, highest generation owned, traits discovered.
   - Until chapter 2 is done, slot 0 is the tutorial: any fish of generation ≥ 2.
   - Lab.check(fish, q) → { ok, checks:[{label, ok}] }  ·  Lab.submit(qid, fishId) hands a fish in.
   ============================================ */
const Lab = {
  state(gs = Game.state) {
    const t = NPC.town(gs); if (!t) return null;
    if (!t.lab || typeof t.lab !== 'object') t.lab = { week: -1, quests: [], salt: Math.floor(Math.random() * 1e6), done: 0 };
    return t.lab;
  },
  week(day = Clock.state().day) { return Math.floor((day - 1) / DREAM_WEEK_DAYS); },
  daysLeft(day = Clock.state().day) { return DREAM_WEEK_DAYS - ((day - 1) % DREAM_WEEK_DAYS); },

  /** Player progress → difficulty 1..3 */
  progress(gs = Game.state) {
    const codex = Object.keys(gs.collection || {}).length;
    const all = [...(gs.tankFish || []), ...(gs.basket || [])];
    const maxGen = Math.max(1, ...all.map(f => f.generation || 1));
    const traits = this.discovered(gs).size;
    const score = codex + maxGen * 3 + traits;
    return { codex, maxGen, traits, score, level: score < 14 ? 1 : score < 26 ? 2 : 3 };
  },
  /** Trait keys seen on any species (codex traits, "typeId_trait_key"). */
  discovered(gs = Game.state) {
    const out = new Map();
    for (const k of Object.keys(gs.collectionVariants || {})) {
      const m = /^(\d+)_trait_(\w+)$/.exec(k); if (!m) continue;
      if (!out.has(m[2])) out.set(m[2], []);
      out.get(m[2]).push(Number(m[1]));
    }
    return out;
  },

  /** Make sure this week's commissions exist (and the tutorial while chapter 2 runs). */
  ensure(gs = Game.state) {
    const L = this.state(gs); if (!L) return [];
    const wk = this.week();
    if (L.week !== wk || !Array.isArray(L.quests) || !L.quests.length) {
      L.week = wk;
      const lv = this.progress(gs).level;
      const tiers = [Math.max(1, lv - 1), lv, Math.min(3, lv + 1)];
      const rnd = _seededRand((wk * 7919 + L.salt) | 0);
      const used = new Set();
      L.quests = tiers.map((t, i) => this.generate(t, rnd, gs, used, `w${wk}q${i}`));
    }
    const tutNeeded = typeof Chapter2 !== 'undefined' && !Chapter2.done();
    if (tutNeeded && !L.quests.some(q => q.tut)) L.quests[0] = this.tutorial();
    if (!tutNeeded) L.quests = L.quests.filter(q => !q.tut || q.done);
    return L.quests;
  },
  tutorial() {
    return { id: 'tut', tut: true, tier: 1, species: null, traits: [], color: null, minGen: 2,
      reward: { coins: 150, pearls: 1, pts: 4, item: null }, done: false };
  },
  /** One commission of a tier. `used` keeps the three of a week on different species. */
  generate(tier, rnd, gs, used = new Set(), id) {
    const pick = a => a[Math.floor(rnd() * a.length)];
    const tankable = Object.values(FISH_TYPES).filter(d => fishHabitat(d) === 'home' && d.rarity !== 'legendary'); // V6-T: was d.tankable (now every species)
    const owned = tankable.filter(d => gs.collection && gs.collection[d.id]);
    let pool = (rnd() < 0.8 && owned.length ? owned : tankable).filter(d => !used.has(d.id));
    if (tier === 1) { const easy = pool.filter(d => d.rarity === 'common' || d.rarity === 'uncommon'); if (easy.length) pool = easy; }
    if (!pool.length) pool = tankable;
    const sp = pick(pool); used.add(sp.id);
    const groups = new Set(), traits = [];
    const traitPool = maxTier => Object.keys(DREAM_TRAITS).filter(k => DREAM_TRAITS[k] <= maxTier && !groups.has(DREAM_TRAIT_GROUP[k]) && !traits.includes(k));
    const addTrait = (maxTier, minTier = 1) => {
      let p = traitPool(maxTier).filter(k => DREAM_TRAITS[k] >= minTier);
      if (!p.length) p = traitPool(maxTier); if (!p.length) return;
      const k = pick(p); traits.push(k); groups.add(DREAM_TRAIT_GROUP[k]);
    };
    let color = null, minGen = null;
    const addColor = () => { if (groups.has('bc') || traits.includes('albino')) return; color = pick(DREAM_COLORS); groups.add('bc'); };
    if (tier === 1) { if (rnd() < 0.35) addColor(); else addTrait(1); }
    else if (tier === 2) { addTrait(2, 2); if (rnd() < 0.5) addColor(); else addTrait(1); if (rnd() < 0.5) minGen = 2; }
    else { addTrait(3, 2); addTrait(2); if (rnd() < 0.5) addColor(); minGen = 3; }
    const n = traits.length + (color ? 1 : 0);
    const reward = {
      coins: 100 * tier + 60 * n + (minGen ? 40 * minGen : 0) + Math.round((sp.basePrice || 10) * 2),
      pearls: tier, pts: 2 + tier,
      item: rnd() < 0.12 + tier * 0.12 ? pick(DREAM_RARE_ITEMS) : null,
    };
    return { id: id || `q${Math.floor(rnd() * 1e9)}`, tier, species: sp.id, traits, color, minGen, reward, done: false };
  },

  /* ---------- describing & matching ---------- */
  colorLabel(c) { return Genetics2.COLORS[c]?.label || c; },
  title(q) {
    if (q.tut) return '培育一条属于你的鱼宝宝';
    const sp = q.species ? FISH_TYPES[q.species]?.name : '鱼';
    const tr = q.traits.map(t => GENE_TRAIT_LABELS[t]).join('·');
    const col = q.color ? `主色为${this.colorLabel(q.color)}` : '';
    const head = [tr, col].filter(Boolean).join('、');
    return (head ? `一条 ${head} 的${sp}` : `一条${sp}`) + (q.minGen ? `（第${q.minGen}代以上）` : '');
  },
  reqs(q) {
    const r = [];
    r.push({ k: 'species', label: q.species ? FISH_TYPES[q.species]?.name : '任意品种' });
    for (const t of q.traits) r.push({ k: 't:' + t, label: GENE_TRAIT_LABELS[t] || t, trait: t });
    if (q.color) r.push({ k: 'color', label: `主色${this.colorLabel(q.color)}`, color: q.color });
    if (q.minGen) r.push({ k: 'gen', label: `第${q.minGen}代以上` });
    return r;
  },
  check(fish, q) {
    const g = genomeOf(fish), tr = genomeTraits(g), e = Genetics2.express(g);
    const checks = this.reqs(q).map(r => {
      let ok = true;
      if (r.k === 'species') ok = !q.species || fish.type === q.species;
      else if (r.trait) ok = tr.includes(r.trait);
      else if (r.k === 'color') ok = e.base.label === Genetics2.COLORS[q.color].label;
      else if (r.k === 'gen') ok = (fish.generation || 1) >= q.minGen;
      return { ...r, ok };
    });
    return { ok: checks.every(c => c.ok), checks, score: checks.filter(c => c.ok).length };
  },
  /** Fish you own (tank + basket), best match first. */
  candidates(q, gs = Game.state) {
    const all = [...gs.tankFish.map(f => ({ f, where: 'tank' })), ...gs.basket.map(f => ({ f, where: 'basket' }))];
    return all.map(x => ({ ...x, ...this.check(x.f, q) })).sort((a, b) => b.ok - a.ok || b.score - a.score);
  },
  submit(qid, fishId) {
    const gs = Game.state, L = this.state(gs), q = L.quests.find(x => x.id === qid);
    if (!q || q.done) return { ok: false, why: 'gone' };
    let where = 'tank', i = gs.tankFish.findIndex(f => f.id === fishId);
    if (i < 0) { where = 'basket'; i = gs.basket.findIndex(f => f.id === fishId); }
    if (i < 0) return { ok: false, why: 'nofish' };
    const fish = (where === 'tank' ? gs.tankFish : gs.basket)[i];
    if (!this.check(fish, q).ok) return { ok: false, why: 'mismatch' };
    (where === 'tank' ? gs.tankFish : gs.basket).splice(i, 1);
    q.done = true; L.done = (L.done || 0) + 1;
    const R = q.reward;
    gs.coins += R.coins; gs.pearls = (gs.pearls || 0) + R.pearls;
    let item = null;
    if (R.item) {
      const def = SHOP_ITEMS_PEARL.find(x => x.id === R.item), inv = gs.inventory || (gs.inventory = {});
      if (def && (inv[R.item] || 0) < def.maxOwn) { inv[R.item] = (inv[R.item] || 0) + 1; item = def; }
    }
    NPC._addPts('otter', R.pts);
    NPC._cur.otter = q.tut ? '太棒了！这就是你亲手培育的第一条鱼！你外公看到一定会很骄傲的。' :
      NPC._pick(['完美的样本！数据和我预测的一模一样！', '这条鱼的基因太漂亮了……我要写进论文里！', '谢谢你！这周的研究经费就靠它啦！']);
    NPC._mood.otter = 'happy';
    AudioManager.sfxAchievement?.();
    Game.notify(`委托完成！金币 +${R.coins}，珍珠 +${R.pearls}${item ? `，获得 ${item.name}` : ''}`, 'achievement');
    if (q.tut && typeof Chapter2 !== 'undefined') setTimeout(() => Chapter2.complete(), 700);
    UIManager.updateHUD(); Game._requestAutosave?.();
    GameBus.emit('lab:submit', q, fish);
    return { ok: true, item };
  },
};
