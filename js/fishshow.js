'use strict';
// AquaWorld — V4-B 年度评展会：报名繁育的鱼、三位评委（花色基因 / 体型风采 / 健康活力）、对手、奖杯和奖品、评审演出
/* ==========================================================================
   THE ANNUAL BREEDING SHOW ( 年度评展会 )
   Every autumn day 20 (FISHSHOW.season / day) the town holds a show for bred fish. Registration opens on
   autumn day FISHSHOW.regFrom; up to FISHSHOW.maxEntries bred fish (generation ≥ 2, in the tank or the
   basket), FISHSHOW.fee coins each. On the day the judging starts from the 评展会 tab (10:00 on), or
   by itself at 18:30 when nothing else is going on; a show day slept through is judged quietly and the
   result lands on the day summary.
   Each fish (Expo-independent, FishShow.judge):
     花色基因 0–40  海獭博士: 40·(1 − e^(−(valueMultiplier − 1)/1.4)) + rare colour bonus
     体型风采 0–30  兔子镇长: 22·growth + giant / mini bonus + species presence
     健康活力 0–30  龟婆婆  : mood, hunger, level
     + generation bonus (≤ 4). The player's best fish is their representative.
   Rivals (FISHSHOW_RIVALS) bring a fish whose score grows by FISHSHOW.rivalStep each year.
   Prizes: 金 / 银 / 铜 奖杯 (decorations), coins, pearls and 口碑 for the public aquarium.
   State: gs.expo.show = { years:{ [year]: { entries:[fishId], paid, judged, result } }, trophies:{gold,silver,bronze}, remind:{} }
   The show is not in EVG_FESTIVALS (the V3-G calendar keeps its four festivals); it adds its own row to
   the calendar modal, the morning banner and the env popover.
   ========================================================================== */
const FISHSHOW = {
  season: 'autumn', day: 20, regFrom: 6, fee: 200, maxEntries: 3,
  openMin: 600, autoMin: 1110, // 10:00 manual start · 18:30 automatic
  rivalStep: 5,
  prizes: [
    // V4-I: the year's big event falls on game day ~76, when a day brings in ~13 k — the old 3000 / 1500 / 800 were
    // a fifth of a day; now gold ≈ half a day's takings (plus the trophy, pearls and 口碑)
    { key: 'gold',   label: '金奖', coins: 8000, pearls: 5, decor: 'deco_show_gold',   rep: 12 },
    { key: 'silver', label: '银奖', coins: 4500, pearls: 2, decor: 'deco_show_silver', rep: 7 },
    { key: 'bronze', label: '铜奖', coins: 2500, pearls: 1, decor: 'deco_show_bronze', rep: 4 },
  ],
  consolation: { coins: 600, rep: 1 },
};
const FISHSHOW_RIVALS = [
  { id: 'octopus', name: '章鱼店长', club: '章鱼商场', base: 60, types: [5, 6, 44], sp: 'M' },
  { id: 'captain', name: '铁钩船长', club: '码头渔友会', base: 68, types: [7, 19, 46], sp: 'M' },
  { id: 'heron',   name: '白鹭先生', club: '远道而来的育种家', base: 73, types: [8, 9, 43], sp: 'F' },
  { id: 'shark',   name: '鲨老板',   club: '鲨鲨海洋世界', base: 79, types: [11, 42, 18], sp: 'H' },
];
const FISHSHOW_JUDGES = [
  { id: 'otter',  cat: 'genes',  label: '花色基因', max: 40, name: '海獭博士', hi: '这组基因，罕见又漂亮！', lo: '花色还可以更特别一些。' },
  { id: 'mayor',  cat: 'size',   label: '体型风采', max: 30, name: '兔子镇长', hi: '好气派的个头！', lo: '再养大一点会更有风采。' },
  { id: 'turtle', cat: 'health', label: '健康活力', max: 30, name: '龟婆婆',   hi: '眼睛亮、鳍舒展，养得真好。', lo: '有点没精神呢，要多照顾。' },
];

/* ---------- trophy decorations ---------- */
Object.assign(DECOR_DEFS, {
  deco_show_gold:   { name: '评展会金奖杯', beauty: 55, set: null, plant: 0, w: 60, h: 96, limited: 'fishshow' },
  deco_show_silver: { name: '评展会银奖杯', beauty: 38, set: null, plant: 0, w: 56, h: 90, limited: 'fishshow' },
  deco_show_bronze: { name: '评展会铜奖杯', beauty: 26, set: null, plant: 0, w: 54, h: 86, limited: 'fishshow' },
});
(() => {
  const TAU = Math.PI * 2;
  const metal = { gold: [[196, 140, 40], [255, 226, 128], [170, 116, 34]], silver: [[150, 160, 172], [240, 246, 252], [120, 130, 142]], bronze: [[160, 96, 52], [236, 170, 110], [130, 74, 40]] };
  const ribbon = { gold: '#d8434f', silver: '#3f7fd0', bronze: '#3c9a6a' };
  const body = kind => function (g, s) {
    const [a, b, c] = metal[kind], col = x => `rgb(${x[0]},${x[1]},${x[2]})`;
    // plinth
    g.fillStyle = 'rgb(82,60,44)'; g.beginPath(); g.roundRect(-22 * s, -16 * s, 44 * s, 16 * s, 3 * s); g.fill();
    // ribbon tails behind
    g.fillStyle = ribbon[kind];
    g.beginPath(); g.moveTo(-6 * s, -48 * s); g.lineTo(-16 * s, -18 * s); g.lineTo(-10 * s, -22 * s); g.lineTo(-6 * s, -16 * s); g.lineTo(0, -46 * s); g.fill();
    g.beginPath(); g.moveTo(6 * s, -48 * s); g.lineTo(16 * s, -18 * s); g.lineTo(10 * s, -22 * s); g.lineTo(6 * s, -16 * s); g.lineTo(0, -46 * s); g.fill();
    // cup
    const gr = g.createLinearGradient(-20 * s, 0, 20 * s, 0); gr.addColorStop(0, col(a)); gr.addColorStop(0.4, col(b)); gr.addColorStop(1, col(c));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(-8 * s, -16 * s); g.lineTo(8 * s, -16 * s); g.lineTo(3 * s, -30 * s); g.lineTo(-3 * s, -30 * s); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-18 * s, -82 * s); g.lineTo(18 * s, -82 * s); g.quadraticCurveTo(18 * s, -48 * s, 0, -44 * s); g.quadraticCurveTo(-18 * s, -48 * s, -18 * s, -82 * s); g.fill();
    g.strokeStyle = gr; g.lineWidth = 3 * s; g.lineCap = 'round';
    g.beginPath(); g.arc(-18 * s, -68 * s, 8 * s, Math.PI * 0.5, Math.PI * 1.5); g.stroke();
    g.beginPath(); g.arc(18 * s, -68 * s, 8 * s, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
    // rosette on the cup
    g.fillStyle = ribbon[kind];
    for (let i = 0; i < 10; i++) { const q = i / 10 * TAU; g.beginPath(); g.arc(Math.cos(q) * 7 * s, -60 * s + Math.sin(q) * 7 * s, 3 * s, 0, TAU); g.fill(); }
    g.fillStyle = col(b); g.beginPath(); g.arc(0, -60 * s, 5.5 * s, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(-9 * s, -72 * s, 2.2 * s, 7 * s, 0.15, 0, TAU); g.fill();
  };
  Decor.body.deco_show_gold = body('gold'); Decor.body.deco_show_silver = body('silver'); Decor.body.deco_show_bronze = body('bronze');
  Decor.anim.deco_show_gold = function (ctx, s, t) {
    const k = 0.5 + 0.5 * Math.sin(t * 2.6); ctx.save(); ctx.globalAlpha = 0.4 + 0.6 * k; ctx.fillStyle = '#fffbe0';
    const x = 12 * s, y = -80 * s; ctx.beginPath(); ctx.moveTo(x, y - 5 * s); ctx.lineTo(x + 1.3 * s, y); ctx.lineTo(x, y + 5 * s); ctx.lineTo(x - 1.3 * s, y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 5 * s, y); ctx.lineTo(x, y + 1.3 * s); ctx.lineTo(x + 5 * s, y); ctx.lineTo(x, y - 1.3 * s); ctx.closePath(); ctx.fill(); ctx.restore();
  };
  if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, { deco_show_gold: 'trophy', deco_show_silver: 'trophy', deco_show_bronze: 'trophy' });
})();

const FishShow = {
  running: false,
  gs() { return (typeof Game !== 'undefined' && Game.state) || null; },
  ensure(gs = this.gs()) {
    const e = gs && Expo.ensure(gs); if (!e) return null;
    let s = e.show;
    if (!s || typeof s !== 'object' || Array.isArray(s)) s = e.show = {};
    if (!s.years || typeof s.years !== 'object') s.years = {};
    if (!s.trophies || typeof s.trophies !== 'object') s.trophies = {};
    for (const k of ['gold', 'silver', 'bronze']) s.trophies[k] = Math.max(0, Math.round(Number(s.trophies[k]) || 0));
    if (!s.remind || typeof s.remind !== 'object') s.remind = {};
    return s;
  },
  /* ---------- calendar ---------- */
  dayOf(year) { return (year - 1) * CLOCK_SEASON_DAYS * 4 + CLOCK_SEASONS.indexOf(FISHSHOW.season) * CLOCK_SEASON_DAYS + FISHSHOW.day; },
  regDayOf(year) { return this.dayOf(year) - (FISHSHOW.day - FISHSHOW.regFrom); },
  /** The show that matters now: this year's if it is not over, else next year's. */
  current(day = Clock.state().day) {
    let year = Clock.yearOf(day);
    const s = this.ensure();
    if (day > this.dayOf(year) || (day === this.dayOf(year) && s?.years[year]?.judged)) year++;
    const showDay = this.dayOf(year), reg = this.regDayOf(year);
    const entry = s ? (s.years[year] || null) : null;
    return { year, day: showDay, reg, inDays: showDay - day, regOpen: day >= reg && day <= showDay && !(entry && entry.judged), today: day === showDay, entry, nth: year };
  },
  isShowDay(day = Clock.state().day) { return day === this.dayOf(Clock.yearOf(day)); },
  dateText(year) { return `${Clock.dateLabel(this.dayOf(year))}（第${year}年）`; },
  entry(year, create) {
    const s = this.ensure(); if (!s) return null;
    if (!s.years[year] && create) s.years[year] = { entries: [], paid: 0, judged: false, result: null };
    const en = s.years[year];
    if (en && !Array.isArray(en.entries)) en.entries = [];
    return en || null;
  },

  /* ---------- fish ---------- */
  allFish(gs = this.gs()) { return [...(gs?.tankFish || []), ...(gs?.basket || [])]; },
  findFish(id, gs = this.gs()) { return this.allFish(gs).find(f => f.id === id) || null; },
  eligible(gs = this.gs()) { return this.allFish(gs).filter(f => (f.generation || 1) >= 2 && f.def); },
  judge(f) {
    let vm = 1; try { vm = Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { /* */ }
    const g = genomeOf(f), tr = (typeof genomeTraits === 'function' ? genomeTraits(g) : []);
    let genes = 40 * (1 - Math.exp(-(vm - 1) / 1.4));
    if (g && g.BC && ['t', 'w', 'm'].includes(g.BC[0]) && g.BC[0] === g.BC[1]) genes += 3; // 青 / 纯白 / 墨黑 homozygous
    genes = Math.min(40, genes);
    const bs = f.birthScale || 0.6, grown = Math.min(1, (f.age || 0) / 7200);
    let e = null; try { e = Genetics2.express(g); } catch (err) { /* */ }
    const mul = e && e.size ? e.size.mul : 1;
    let size = 20 * grown + 4 * Math.min(1, (bs - 0.4) / 0.35) + (mul >= 1.4 ? 7 : mul <= 0.7 ? 5 : mul >= 1.15 ? 3 : 0) + Math.min(2, ((f.def?.size?.w || 80) - 60) / 40);
    size = Math.max(0, Math.min(30, size));
    const mood = f.mood ?? 65, hunger = f.hunger ?? 20;
    let health = 30 * (0.15 + 0.85 * mood / 100) * (hunger > 60 ? 0.75 : 1) + Math.min(3, (f.level || 1) / 3);
    health = Math.max(0, Math.min(30, health));
    const gen = Math.min(4, Math.max(0, (f.generation || 1) - 1));
    const total = Math.min(100, Math.round(genes + size + health + gen));
    return { genes: Math.round(genes), size: Math.round(size), health: Math.round(health), gen, total, traits: tr.map(t => GENE_TRAIT_LABELS[t]).filter(Boolean) };
  },
  rivals(year) {
    const rnd = Genetics2.rng(year * 7919 + 17);
    return FISHSHOW_RIVALS.map((r, i) => {
      const type = r.types[Math.floor(rnd() * r.types.length)];
      const total = Math.max(30, Math.min(98, Math.round(r.base + FISHSHOW.rivalStep * (year - 1) + (rnd() - 0.5) * 8)));
      const genes = Math.min(40, Math.round(total * (0.36 + rnd() * 0.08))), size = Math.min(30, Math.round((total - genes) * (0.45 + rnd() * 0.1)));
      const health = Math.min(30, total - genes - size), gen = Math.max(0, total - genes - size - health);
      let g = null;
      try {
        g = wildGenome(type, { seed: year * 131 + i * 17 });
        g.SP = [r.sp === 'M' ? 'M' : r.sp, r.sp === 'M' ? '0' : r.sp];
        if (rnd() < 0.6) g.FN = ['v', 'v'];
        if (rnd() < 0.5) g.PT = [['R', 'X', 'G', 'C'][Math.floor(rnd() * 4)], 'N'];
        g = Genetics2.sanitize(g);
      } catch (e) { g = null; }
      const like = { id: 900000 + year * 10 + i, type, def: FISH_TYPES[type], genes: g, colorVariant: 'normal', age: 99999, birthScale: 1, generation: 3 + year };
      return { rival: r, like, genes, size, health, gen, total };
    });
  },

  /* ---------- registration ---------- */
  canEnter(gs = this.gs()) { const c = this.current(); return c.regOpen; },
  enter(fishId, gs = this.gs()) {
    const c = this.current(); if (!c.regOpen) { Game.notify('现在还不能报名（秋 ' + FISHSHOW.regFrom + ' 日开始）', 'info'); return false; }
    const f = this.findFish(fishId, gs); if (!f || (f.generation || 1) < 2) { Game.notify('只有自己繁育的鱼（第 2 代以上）才能参赛', 'warning'); return false; }
    const en = this.entry(c.year, true);
    if (en.entries.includes(fishId)) return true;
    if (en.entries.length >= FISHSHOW.maxEntries) { Game.notify(`每人最多报名 ${FISHSHOW.maxEntries} 条鱼`, 'warning'); return false; }
    // the fee is paid once per entry slot: swapping a fish later is free
    if (en.entries.length >= en.paid) {
      if ((gs.coins || 0) < FISHSHOW.fee) { Game.notify(`报名费 ${FISHSHOW.fee} 金币，金币不够`, 'warning'); return false; }
      gs.coins -= FISHSHOW.fee; en.paid++;
    }
    en.entries.push(fishId);
    AudioManager.sfxCoin?.();
    Game.notify(`${fishDisplayName(f)} 报名年度评展会！`, 'success');
    GameBus.emit('show:enter', { year: c.year, fishId });
    Game._requestAutosave?.(); UIManager.updateHUD?.();
    return true;
  },
  withdraw(fishId) {
    const c = this.current(), en = this.entry(c.year); if (!en || en.judged) return false;
    en.entries = en.entries.filter(id => id !== fishId);
    Game._requestAutosave?.();
    return true;
  },

  /* ---------- judging ---------- */
  compute(year, gs = this.gs()) {
    const en = this.entry(year, true);
    const mine = en.entries.map(id => this.findFish(id, gs)).filter(Boolean).map(f => ({ f, s: this.judge(f) })).sort((a, b) => b.s.total - a.s.total);
    const rivals = this.rivals(year);
    const board = rivals.map(r => ({ who: r.rival.name, club: r.rival.club, id: r.rival.id, total: r.total, type: r.like.type }));
    const rep = mine[0] || null;
    if (rep) board.push({ who: (gs.player?.name || '团子'), club: Expo.displayName(gs), me: true, total: rep.s.total, type: rep.f.type });
    board.sort((a, b) => b.total - a.total || (a.me ? -1 : b.me ? 1 : 0)); // ties go to the home player
    const rank = rep ? board.findIndex(b => b.me) + 1 : 0;
    return { year, mine, rivals, board, rank, prize: rank >= 1 && rank <= 3 ? FISHSHOW.prizes[rank - 1] : null };
  },
  /** Award the result (once) and remember it. */
  settle(res, gs = this.gs()) {
    const en = this.entry(res.year, true), s = this.ensure(gs), e = Expo.ensure(gs);
    if (en.judged) return en.result;
    en.judged = true;
    const p = res.prize || (res.rank ? FISHSHOW.consolation : null);
    const chips = [];
    if (p) {
      gs.coins += p.coins; chips.push(`<span>${icon('coin', 16)}+${p.coins}</span>`);
      if (p.pearls) { gs.pearls = (gs.pearls || 0) + p.pearls; chips.push(`<span>${icon('pearl', 16)}+${p.pearls}</span>`); }
      if (p.decor) { gs.inventory[p.decor] = (gs.inventory[p.decor] || 0) + 1; chips.push(`<span>${icon('trophy', 16)}${DECOR_DEFS[p.decor].name}</span>`); }
      if (p.key) s.trophies[p.key]++;
      e.rep = Math.min(100, (e.rep || 0) + (p.rep || 0));
      if (p.rep) chips.push(`<span>${icon('heart', 16)}口碑 +${p.rep}</span>`);
    }
    en.result = { rank: res.rank, total: res.mine[0]?.s.total || 0, best: res.mine[0] ? { id: res.mine[0].f.id, type: res.mine[0].f.type, name: fishDisplayName(res.mine[0].f) } : null,
      board: res.board.map(b => ({ who: b.who, total: b.total, me: !!b.me })), prize: res.prize ? res.prize.key : null, chips: chips.join('') };
    UIManager.updateHUD?.(); Game._requestAutosave?.();
    GameBus.emit('show:result', en.result);
    try { V3HAch.check?.(); } catch (err) { /* */ }
    return en.result;
  },
  /** Start the judging (the animated show). */
  run(opts = {}) {
    const gs = this.gs(), c = this.current(); if (!gs || this.running) return false;
    if (!c.today) { Game.notify(`评展会在 ${this.dateText(c.year)}`, 'info'); return false; }
    const en = this.entry(c.year);
    if (!en || !en.entries.length) { Game.notify('还没有报名参赛的鱼', 'warning'); return false; }
    if (!opts.force && Clock.state().minute < FISHSHOW.openMin) { Game.notify('评审 10:00 开始，再等等吧', 'info'); return false; }
    const res = this.compute(c.year, gs);
    if (!res.mine.length) { Game.notify('报名的鱼都不在身边了…', 'warning'); return false; }
    this.running = true;
    UIManager.p5CloseModal?.(true); UIManager.closePanel?.(true);
    Clock.hold('fishshow');
    this._stage(res, opts);
    return true;
  },
  /** 1 s tick: 18:30 on show day, start by itself when the player is free. */
  tick() {
    const gs = this.gs(); if (!gs || this.running) return;
    const c = this.current(); if (!c.today || !c.entry || !c.entry.entries.length || c.entry.judged) return;
    if (Clock.state().minute < FISHSHOW.autoMin) return;
    if (Game._sleeping || Game._p5Busy || (typeof StoryChapters !== 'undefined' && StoryChapters.busy?.())) return;
    if (typeof Contest !== 'undefined' && Contest.running) return;
    if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return;
    if (Game.scene === 'fishing' || Game.scene === 'dive') return;
    this.run({ force: true });
  },
  /** Day end on show day without judging: judged quietly, result on the summary card. */
  onDayEnd(sum) {
    const gs = this.gs(); if (!gs || !sum) return;
    const year = Clock.yearOf(sum.day);
    if (sum.day !== this.dayOf(year)) return;
    const en = this.entry(year); if (!en || en.judged || !en.entries.length) return;
    const res = this.compute(year, gs); if (!res.mine.length) return;
    sum.fishshow = this.settle(res, gs);
  },

  /* ---------- the show (overlay) ---------- */
  _stage(res, opts) {
    let el = document.getElementById('v4b-show');
    if (!el) { el = document.createElement('div'); el.id = 'v4b-show'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '年度评展会'); document.getElementById('game-shell').appendChild(el); }
    const gs = this.gs(), me = res.mine[0], name = gs.player?.name || '团子';
    const order = [...res.rivals.map(r => ({ who: r.rival.name, club: r.rival.club, like: r.like, s: r, me: false })).sort((a, b) => a.s.total - b.s.total),
      { who: name, club: Expo.displayName(gs), like: me.f, s: me.s, me: true }];
    el.className = '';
    el.innerHTML = `<div class="fs-card">
      <div class="fs-head"><small>第 ${res.year} 届 · ${_esc(Clock.dateLabel(this.dayOf(res.year)))}</small><b>年度评展会</b></div>
      <div class="fs-judges">${FISHSHOW_JUDGES.map(j => `<div class="fs-j" data-cat="${j.cat}"><span class="fs-jf" style="background:${Portraits.BG[j.id]}">${Portraits.svg(j.id, { size: 44, mood: 'neutral' })}</span><span><b>${j.label}</b><small>${j.name}</small></span></div>`).join('')}</div>
      <div class="fs-stage">
        <canvas class="fs-cv"></canvas>
        <div class="fs-who"><b></b><small></small></div>
        <div class="fs-scores">${FISHSHOW_JUDGES.map(j => `<div class="fs-sc" data-cat="${j.cat}"><span>${j.label}</span><span class="fs-tr"><i></i></span><b>–</b></div>`).join('')}<div class="fs-sc fs-tot"><span>总分</span><span></span><b>–</b></div></div>
        <div class="fs-say"></div>
      </div>
      <div class="fs-board hidden"></div>
      <div class="fs-result hidden"></div>
      <div class="fs-actions"><button class="btn btn-sm fs-skip">跳过</button><button class="btn btn-primary fs-ok hidden"></button></div>
      <canvas class="fs-confetti"></canvas>
    </div>`;
    void el.offsetWidth; el.classList.add('show');
    const cv = el.querySelector('.fs-cv'), g = cv.getContext('2d');
    let cur = null, t0 = performance.now(), live = true;
    const loop = now => {
      if (!live || !cv.isConnected) return;
      requestAnimationFrame(loop);
      const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      // spotlight + podium
      const sp = g.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, Math.max(W, H) * 0.6);
      sp.addColorStop(0, 'rgba(255,240,200,0.35)'); sp.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = sp; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(120,200,230,0.18)'; g.beginPath(); g.roundRect(W * 0.18, H * 0.12, W * 0.64, H * 0.72, 14); g.fill();
      g.strokeStyle = 'rgba(200,236,248,0.45)'; g.lineWidth = 2; g.stroke();
      if (cur && typeof Codex !== 'undefined') {
        try {
          const t = (now - t0) / 1000;
          Codex.drawFitted(g, cur.like, W * 0.22, H * 0.16, W * 0.56, H * 0.66, { dpr, phase: t * 3.2, time: t, swim: 0.55, dx: Math.sin(t * 0.7) * W * 0.04, dy: Math.sin(t * 1.3) * 3, fw: 0.9, fh: 0.86, halo: true });
        } catch (e) { /* */ }
      }
    };
    requestAnimationFrame(loop);
    const card = el.querySelector('.fs-card');
    const T = [], at = (ms, fn) => T.push(setTimeout(() => { if (card.isConnected) fn(); }, opts.fast ? ms / 25 : ms));
    const who = el.querySelector('.fs-who'), say = el.querySelector('.fs-say');
    const roll = (b, v, ms) => { const s0 = performance.now(), d = opts.fast ? ms / 25 : ms; const st = () => { if (!b.isConnected) return; const u = (performance.now() - s0) / d; if (u >= 1) { b.textContent = v; return; } b.textContent = Math.floor(Math.random() * 40); requestAnimationFrame(st); }; st(); };
    const show = (o, i) => {
      cur = o; t0 = performance.now();
      who.querySelector('b').textContent = `${o.who}${o.me ? '（你）' : ''}`;
      who.querySelector('small').textContent = `${o.club} · ${o.me ? fishDisplayName(o.like) : (typeof fishStrainName === 'function' ? fishStrainName(o.like) : o.like.def.name)}`;
      el.classList.toggle('fs-me', !!o.me);
      say.textContent = '';
      el.querySelectorAll('.fs-sc').forEach(r => { r.classList.remove('on'); r.querySelector('b').textContent = '–'; const i2 = r.querySelector('i'); if (i2) i2.style.width = '0'; });
      el.querySelectorAll('.fs-j').forEach(j => j.classList.remove('talk'));
      FISHSHOW_JUDGES.forEach((j, k) => at(350 + k * (o.me ? 800 : 480), () => {
        const r = el.querySelector(`.fs-sc[data-cat="${j.cat}"]`), v = o.s[j.cat];
        r.classList.add('on'); roll(r.querySelector('b'), v, o.me ? 600 : 350);
        r.querySelector('i').style.width = (v / j.max * 100) + '%';
        el.querySelectorAll('.fs-j').forEach(x => x.classList.toggle('talk', x.dataset.cat === j.cat));
        if (o.me) { say.textContent = `${j.name}：「${v >= j.max * 0.7 ? j.hi : j.lo}」`; AudioManager.sfxPop?.(); }
      }));
      at((o.me ? 350 + 3 * 800 : 350 + 3 * 480) + 250, () => { const r = el.querySelector('.fs-tot'); r.classList.add('on'); roll(r.querySelector('b'), o.s.total, 500); AudioManager.sfxReelClick?.(0.6); });
      void i;
    };
    let tm = 300;
    order.forEach((o, i) => { at(tm, () => show(o, i)); tm += o.me ? 4200 : 2300; });
    const finish = () => {
      T.forEach(clearTimeout); T.length = 0;
      const result = this.settle(res, gs);
      cur = order[order.length - 1];
      el.querySelector('.fs-stage').classList.add('done');
      const board = el.querySelector('.fs-board');
      const medal = i => ['gold', 'silver', 'bronze'][i] || '';
      board.innerHTML = res.board.map((b, i) => `<div class="fs-row ${b.me ? 'me' : ''} ${medal(i)}"><span class="fs-rk">${i + 1}</span><span class="fs-rn"><b>${_esc(b.who)}</b><small>${_esc(b.club)} · ${_esc(FISH_TYPES[b.type]?.name || '')}</small></span><b class="fs-rt">${b.total}</b></div>`).join('');
      board.classList.remove('hidden');
      const out = el.querySelector('.fs-result');
      const P = res.prize;
      const others = res.mine.slice(1).map(x => `${fishDisplayName(x.f)} ${x.s.total} 分`).join('、');
      out.innerHTML = P
        ? `<span class="fs-trophy ${P.key}">${icon('trophy', 36)}</span><b>${P.label}！第 ${res.rank} 名</b><small>${_esc(fishDisplayName(me.f))} ${me.s.total} 分${others ? ` · 另外参赛：${_esc(others)}` : ''}</small><span class="fs-chips">${result.chips}</span>`
        : `<span class="fs-trophy none">${icon('heart', 30)}</span><b>第 ${res.rank} 名</b><small>差一点就上台了！明年秋天再来。${others ? ` 另外参赛：${_esc(others)}` : ''}</small><span class="fs-chips">${result.chips}</span>`;
      out.classList.remove('hidden');
      el.querySelector('.fs-skip').classList.add('hidden');
      const ok = el.querySelector('.fs-ok');
      ok.innerHTML = P ? `${icon('trophy', 18)}收下奖杯` : `${icon('heart', 18)}明年再来`;
      ok.classList.remove('hidden'); setTimeout(() => ok.focus?.(), 30);
      if (P && res.rank === 1) { AudioManager.stingChapter?.(); if (typeof Contest !== 'undefined') Contest._confetti(el.querySelector('.fs-confetti')); }
      else if (P) AudioManager.sfxAchievement?.(); else AudioManager.stingSnap?.();
    };
    at(tm + 300, finish);
    el.querySelector('.fs-skip').onclick = finish;
    el.querySelector('.fs-ok').onclick = () => {
      T.forEach(clearTimeout); live = false;
      el.classList.remove('show'); el.classList.add('hidden');
      Clock.release('fishshow'); this.running = false;
      if (res.prize) Game.notify(`评展会${res.prize.label}！${DECOR_DEFS[res.prize.decor].name}放进仓库了，可以摆在鱼缸或展区里`, 'achievement');
      if (Game.scene === 'expo') ExpoView.renderPanel();
    };
    GameBus.emit('show:start', res);
  },

  /* ---------- the 评展会 tab in the expo view ---------- */
  renderTab(body) {
    const gs = this.gs(), c = this.current(), s = this.ensure(gs), en = c.entry || { entries: [], paid: 0 };
    const last = s.years[c.year - 1] && s.years[c.year - 1].result;
    const tr = s.trophies;
    const when = c.today ? '<b class="fs-now">就是今天！</b>' : c.inDays === 1 ? '明天' : `还有 ${c.inDays} 天`;
    const reg = c.regOpen ? `报名中（每条 ${FISHSHOW.fee} 金币，最多 ${FISHSHOW.maxEntries} 条）` : `秋 ${FISHSHOW.regFrom} 日开始报名`;
    const entries = en.entries.map(id => this.findFish(id, gs)).filter(Boolean);
    const elig = this.eligible(gs).map(f => ({ f, s: this.judge(f) })).sort((a, b) => b.s.total - a.s.total);
    const rivals = this.rivals(c.year);
    const fishBtn = ({ f, s: sc }) => {
      const on = en.entries.includes(f.id); // V5-G: the line below also shows the level / awakening bonus (sc.blood)
      return `<button class="fs-ef ${on ? 'on' : ''}" data-fish="${f.id}" ${c.regOpen && !en.judged ? '' : 'disabled'}>${UIManager._fishThumbOf(f, 72, 58, 'width:40px;height:32px;object-fit:contain;')}<span><b>${_esc(fishDisplayName(f))}</b><small>第 ${f.generation || 1} 代 · 基因 ${sc.genes} · 体型 ${sc.size} · 健康 ${sc.health}${sc.blood ? ` · ${sc.awBonus ? '觉醒' : '等级'} +${sc.blood}` : ''}</small></span><i class="fs-pts">${sc.total}</i></button>`;
    };
    let action = '';
    if (en.judged && en.result) action = `<div class="fs-done">${icon('trophy', 16)}今年的评审结束了：第 ${en.result.rank} 名（${en.result.total} 分）</div>`;
    else if (c.today && entries.length) action = `<button class="btn btn-primary fs-go" data-fs="run" ${Clock.state().minute >= FISHSHOW.openMin ? '' : 'disabled'}>${icon('trophy', 16)}${Clock.state().minute >= FISHSHOW.openMin ? '开始评审！' : '10:00 开始评审'}</button>`;
    body.innerHTML = `<div class="fs-tab">
      <div class="fs-hero">${icon('trophy', 28)}<div><b>第 ${c.year} 届年度评展会 · ${_esc(Clock.dateLabel(c.day))}</b><small>${when} · ${reg}</small></div></div>
      <div class="fs-trophies"><span class="gold">${icon('trophy', 14)}金 ${tr.gold}</span><span class="silver">${icon('trophy', 14)}银 ${tr.silver}</span><span class="bronze">${icon('trophy', 14)}铜 ${tr.bronze}</span>${last ? `<span class="dim">去年第 ${last.rank} 名</span>` : ''}</div>
      <div class="vx-note">用你自己<b>繁育</b>的鱼参赛：海獭博士看花色基因（荧光、幽灵、白化、飘纱、稀有花纹……），兔子镇长看体型（养大、巨型/迷你），龟婆婆看健康（喂饱、开心）。金奖 ${FISHSHOW.prizes[0].coins} 金币 + 珍珠 ×${FISHSHOW.prizes[0].pearls} + 金奖杯。</div>
      ${action}
      <div class="vx-ed-sec">对手 <small>今年的成绩大约这么高</small></div>
      <div class="fs-rivals">${rivals.map(r => `<span class="fs-rv"><b>${_esc(r.rival.name)}</b><small>${_esc(FISH_TYPES[r.like.type]?.name || '')}</small><i>${r.total - 3}–${r.total + 3}</i></span>`).join('')}</div>
      <div class="vx-ed-sec">${c.regOpen ? `报名 ${entries.length}/${FISHSHOW.maxEntries}` : '你的繁育鱼'} <small>评审预估分（点击报名 / 取消）</small></div>
      <div class="fs-list">${elig.length ? elig.slice(0, 24).map(fishBtn).join('') : '<div class="vx-note">还没有自己繁育的鱼。去繁育室配一对吧！</div>'}</div>
    </div>`;
    UIManager._injectIcons?.(body);
    body.querySelectorAll('[data-fish]').forEach(b => {
      b.onclick = () => { const id = Number(b.dataset.fish); if (en.entries.includes(id)) this.withdraw(id); else this.enter(id); ExpoView.renderPanel(); };
    });
    const go = body.querySelector('[data-fs="run"]'); if (go) go.onclick = () => this.run();
  },

  /* ---------- reminders ---------- */
  morning() {
    const gs = this.gs(); if (!gs || !gs.story?.done) return;
    const c = this.current(), s = this.ensure(gs), key = `${c.year}:${c.inDays}`;
    if (s.remind[key] || ![14, 7, 3, 1, 0].includes(c.inDays)) return;
    if (!this.eligible(gs).length && !Expo.isOpen(gs)) return; // nothing to show yet
    s.remind[key] = 1;
    const n = c.entry ? c.entry.entries.length : 0;
    const msg = c.inDays === 0 ? (n ? `今天是年度评展会！10:00 起在「展馆 → 评展会」开始评审（${n} 条参赛）` : '今天是年度评展会！还能临时报名，快去「展馆 → 评展会」')
      : c.inDays === 14 ? `年度评展会还有 14 天（${Clock.dateLabel(c.day)}），${FISHSHOW.regFrom === Clock.dayOfSeason(Clock.state().day) ? '今天开始报名！' : '开始准备参赛的鱼吧'}`
      : `年度评展会还有 ${c.inDays} 天${n ? `（已报名 ${n} 条）` : '，记得报名！'} 喂饱参赛的鱼，它们会更有精神`;
    setTimeout(() => Game.notify(`${c.inDays === 0 ? '🏆' : '📅'} ${msg}`, c.inDays <= 1 ? 'achievement' : 'info'), 2600);
  },
  bannerItem() {
    const c = this.current(); if (!c.today) return null;
    const n = c.entry ? c.entry.entries.length : 0;
    return { kind: 'festival', icon: 'trophy', color: '#ffd35a', title: '年度评展会 · 今天！', sub: c.entry?.judged ? '今年的评审已经结束啦。' : n ? `${n} 条鱼参赛 · 10:00 起可以开始评审` : '用自己繁育的鱼参赛，还能临时报名！',
      act: c.entry?.judged ? null : { label: '去评展会', fn: "ExpoView.open('show')" } };
  },
};

/* ---------- wiring ---------- */
(() => {
  // gs.expo.show defaults ride on Expo.ensure
  const origEnsure = Expo.ensure;
  Expo.ensure = function (gs) { const e = origEnsure.apply(this, arguments); if (e && !this._inShow) { this._inShow = true; try { FishShow.ensure(gs || Game.state); } finally { this._inShow = false; } } return e; };
  // a new game / load while the show was on stage: take it down
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const el = document.getElementById('v4b-show');
    if (el && !el.classList.contains('hidden')) { el.classList.remove('show'); el.classList.add('hidden'); el.innerHTML = ''; }
    if (FishShow.running) { FishShow.running = false; Clock.release('fishshow'); }
    return origInit ? origInit.apply(this, arguments) : undefined;
  };
  GameBus.on('day:start', () => { try { FishShow.morning(); } catch (e) { console.warn('fishshow morning', e); } });
  GameBus.on('day:end', sum => { try { FishShow.onDayEnd(sum); } catch (e) { console.warn('fishshow dayend', e); } });
  let tickN = 0;
  GameBus.on('clock:minute', () => { if (++tickN % 5) return; try { FishShow.tick(); } catch (e) { console.warn('fishshow tick', e); } });

  // the summary card: a quietly judged show
  const origSum = UIManager.showDaySummary;
  UIManager.showDaySummary = function (sum) {
    const r = origSum.apply(this, arguments);
    try {
      const body = document.querySelector('#p5-modal .p5-summary .ds-body');
      if (body && sum && sum.fishshow) {
        const x = sum.fishshow;
        body.insertAdjacentHTML('beforeend', `<div class="ds-row v4b-ds-row"><span class="ds-ic">${icon('trophy', 18)}</span><span class="ds-k">年度评展会</span><span class="ds-v">第 ${x.rank} 名</span><div class="ds-note">评委在你睡着时打完了分：${_esc(x.best?.name || '')} ${x.total} 分 <span class="evg-ds-chips">${x.chips}</span></div></div>`);
      }
      const tm = document.querySelector('#p5-modal .p5-summary .ds-tomorrow');
      if (tm && sum && FishShow.isShowDay(sum.day + 1)) tm.insertAdjacentHTML('afterend', `<div class="evg-ds-next"><span style="--evc:#ffd35a">${icon('trophy', 16)}明天：年度评展会！</span></div>`);
    } catch (e) { console.warn('fishshow summary', e); }
    return r;
  };

  if (typeof GameEvents !== 'undefined') {
    // morning banner + env popover: the show is a festival-like day
    const origItems = GameEvents.bannerItems;
    GameEvents.bannerItems = function (t) { const out = origItems.apply(this, arguments); try { const b = FishShow.bannerItem(); if (b) out.unshift(b); } catch (e) { /* */ } return out; };
    // the calendar modal: an extra row under the four festivals
    const origCal = GameEvents.openCalendar;
    GameEvents.openCalendar = function () {
      const r = origCal.apply(this, arguments);
      try {
        const list = document.querySelector('#p5-modal .evg-cal-list'); if (!list) return r;
        const c = FishShow.current(), st = c.today ? '就是今天！' : c.inDays === 1 ? '明天' : `还有 ${c.inDays} 天`;
        const tr = FishShow.ensure().trophies;
        list.insertAdjacentHTML('afterend', `<div class="evg-cal-sec">水族馆</div><div class="v4b-cal-row ${c.today ? 'now' : ''}" style="--evc:#ffd35a">
          <span class="evg-cal-ic">${icon('trophy', 22)}</span>
          <span class="evg-cal-main"><b>年度评展会</b><small>秋季 ${FISHSHOW.day} 日 · ${st}（秋 ${FISHSHOW.regFrom} 日起报名）</small><small class="evg-cal-desc">用自己繁育的鱼参赛：花色基因、体型、健康三项评审，和镇上的育种高手比一比。</small><small class="evg-cal-rew">${icon('gift', 12)}金奖 ${FISHSHOW.prizes[0].coins} 金币 + 珍珠 ×${FISHSHOW.prizes[0].pearls} + 奖杯 · 银 / 铜奖也有奖杯</small></span>
          <span class="evg-cal-decor ${tr.gold ? 'own' : ''}">${icon('trophy', 14)}金 ${tr.gold} · 银 ${tr.silver} · 铜 ${tr.bronze}</span></div>`);
      } catch (e) { console.warn('fishshow calendar', e); }
      return r;
    };
  }
  // debug hooks (tests / console)
  FishShow.debug = {
    /** Jump to show day (this year) at `minute`. */
    showDay(minute = 640) { const y = Clock.yearOf(Clock.state().day), d = FishShow.dayOf(y); const gs = Game.state; gs.clock.day = d; gs.clock.minute = minute; if (gs.today) gs.today.day = d; if (typeof GameEvents !== 'undefined') { GameEvents._memo = null; GameEvents._rev++; } UIManager._updateEnvStrip?.(); return FishShow.current(); },
    regDay(minute = 640) { const y = Clock.yearOf(Clock.state().day), d = FishShow.regDayOf(y); const gs = Game.state; gs.clock.day = d; gs.clock.minute = minute; if (gs.today) gs.today.day = d; if (typeof GameEvents !== 'undefined') { GameEvents._memo = null; GameEvents._rev++; } return FishShow.current(); },
  };
})();
