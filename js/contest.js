'use strict';
// AquaWorld — 第五章「评比之夜」：鲨老板的挑战、小镇水族馆评比、奖杯（阶段 9b）
/* ==========================================================================
   CHAPTER 5 「评比之夜」
   State: gs.story.ch5 = { stage, day, contestDay, round, results:[…], rep, doneDay }
     stage: 'invited' (鲨老板 is waiting at the aquarium) → 'challenged' (contest night pending) → 'done' (won)
   Trigger: the aquarium reaches 3★ and the previous chapter is done (Chapter5.prereq()).
   Contest night: day `contestDay` at 19:00, wherever you are. Three judges, three categories (CH5_JUDGES):
     布景之美  100·(1−e^(−beauty/110))                       beauty = Aquarium.beauty().total
     珍稀鱼种  100·(1−e^(−R/260))   R = Σ basePrice × Genetics2.valueMultiplier, 8 most valuable tank fish
     用心照料  60% × average mood + 40% × min(100, codex species / 30 × 100)
   鲨老板 has a fixed score per category (CH5_CONTEST.rival) that grows by rivalStep each rematch.
   Win: 评比奖杯 decoration (placed in the tank) + pearls + town reputation (visitors ×1.2, friends +3).
   Lose: kind words and a rematch 7 days later. Sleeping through the night postpones it to the next evening.
   ========================================================================== */

/* ---------- the trophy decoration ---------- */
DECOR_DEFS.deco_trophy = { name: '评比奖杯', beauty: 40, set: null, plant: 0, w: 58, h: 92 };
Decor.body.deco_trophy = function (g, s) {
  // wooden plinth
  const pg = g.createLinearGradient(0, -22 * s, 0, 0);
  pg.addColorStop(0, 'rgb(150,100,62)'); pg.addColorStop(1, 'rgb(88,56,34)');
  g.fillStyle = pg; g.beginPath(); g.roundRect(-24 * s, -20 * s, 48 * s, 20 * s, 3 * s); g.fill();
  g.fillStyle = 'rgb(214,176,96)'; g.beginPath(); g.roundRect(-14 * s, -15 * s, 28 * s, 9 * s, 1.6 * s); g.fill();
  g.strokeStyle = 'rgba(120,86,40,.7)'; g.lineWidth = 1 * s; g.beginPath(); g.moveTo(-9 * s, -10.5 * s); g.lineTo(9 * s, -10.5 * s); g.stroke();
  // stem + cup
  const gold = g.createLinearGradient(-22 * s, 0, 22 * s, 0);
  gold.addColorStop(0, 'rgb(196,140,40)'); gold.addColorStop(0.35, 'rgb(255,226,128)'); gold.addColorStop(0.6, 'rgb(240,190,72)'); gold.addColorStop(1, 'rgb(170,116,34)');
  g.fillStyle = gold;
  g.beginPath(); g.moveTo(-10 * s, -20 * s); g.lineTo(10 * s, -20 * s); g.lineTo(5 * s, -28 * s); g.lineTo(3 * s, -40 * s); g.lineTo(-3 * s, -40 * s); g.lineTo(-5 * s, -28 * s); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-20 * s, -78 * s); g.lineTo(20 * s, -78 * s); g.quadraticCurveTo(20 * s, -44 * s, 0, -40 * s); g.quadraticCurveTo(-20 * s, -44 * s, -20 * s, -78 * s); g.fill();
  // handles
  g.strokeStyle = gold; g.lineWidth = 3.4 * s; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-19 * s, -72 * s); g.bezierCurveTo(-32 * s, -72 * s, -30 * s, -54 * s, -14 * s, -52 * s); g.stroke();
  g.beginPath(); g.moveTo(19 * s, -72 * s); g.bezierCurveTo(32 * s, -72 * s, 30 * s, -54 * s, 14 * s, -52 * s); g.stroke();
  // rim + shine + a little fish emblem
  g.fillStyle = 'rgb(255,236,160)'; g.beginPath(); g.ellipse(0, -78 * s, 20 * s, 3.2 * s, 0, 0, Env.TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-9 * s, -64 * s, 2.6 * s, 9 * s, 0.15, 0, Env.TAU); g.fill();
  g.fillStyle = 'rgb(200,140,44)'; g.beginPath(); g.ellipse(2 * s, -60 * s, 6 * s, 3.6 * s, 0, 0, Env.TAU); g.fill();
  g.beginPath(); g.moveTo(-3 * s, -60 * s); g.lineTo(-8 * s, -64 * s); g.lineTo(-8 * s, -56 * s); g.closePath(); g.fill();
};
Decor.anim.deco_trophy = function (ctx, s, t, light) {
  // a slow sparkle travelling around the rim
  const a = (t * 0.9) % Env.TAU, x = Math.cos(a) * 17 * s, y = -78 * s + Math.sin(a) * 2.6 * s, k = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * k; ctx.fillStyle = '#fffbe0';
  ctx.beginPath(); ctx.moveTo(x, y - 5 * s); ctx.lineTo(x + 1.3 * s, y - 1.3 * s); ctx.lineTo(x + 5 * s, y); ctx.lineTo(x + 1.3 * s, y + 1.3 * s); ctx.lineTo(x, y + 5 * s); ctx.lineTo(x - 1.3 * s, y + 1.3 * s); ctx.lineTo(x - 5 * s, y); ctx.lineTo(x - 1.3 * s, y - 1.3 * s); ctx.closePath(); ctx.fill();
  ctx.restore();
};

const Chapter5 = {
  get s() { return StoryChapters.st()?.ch5 || null; },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'challenged'; },
  done() { return this.stage() === 'done'; },
  /** The chapter before this one is done.
   *  TODO(merge with chapter 4 「深蓝」): this gates on chapter 4 automatically when a global `Chapter4`
   *  with done() exists; until then it falls back to chapter 3. Remove the fallback after the merge. */
  prereq() {
    if (typeof Chapter4 !== 'undefined' && typeof Chapter4.done === 'function') return Chapter4.done();
    return Chapter3.done();
  },
  prereqLabel() { return typeof Chapter4 !== 'undefined' && typeof Chapter4.done === 'function' ? '第四章「深蓝」' : '第三章「远洋」'; },
  stars(gs = Game.state) { return gs?.tank?.stars || 1; },
  maybeStart() {
    const st = StoryChapters.st(); if (!st || st.ch5) return false;
    if (!this.prereq() || this.stars() < CH5_CONTEST.stars) return false;
    st.ch5 = { stage: 'invited', day: StoryChapters.day(), round: 1, results: [] };
    setTimeout(() => Game.notify('水族馆门口停了一辆亮闪闪的车……有位穿西装的客人在等你。', 'achievement'), 900);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 5);
    return true;
  },
  rival(round = this.s?.round || 1) {
    const R = CH5_CONTEST.rival, k = CH5_CONTEST.rivalStep * (round - 1);
    const r = { beauty: R.beauty + k, rarity: R.rarity + k, care: R.care + k };
    r.total = r.beauty + r.rarity + r.care;
    return r;
  },
  /** The player's three category scores right now. */
  scores(gs = Game.state) {
    const C = CH5_CONTEST, ex = (x, k) => Math.round(100 * (1 - Math.exp(-Math.max(0, x) / k)));
    const beautyRaw = Aquarium.beauty(gs).total;
    const vals = (gs.tankFish || []).map(f => { let vm = 1; try { vm = Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { /* legacy */ } return (f.def?.basePrice || FISH_TYPES[f.type]?.basePrice || 5) * vm; }).sort((a, b) => b - a);
    const R = vals.slice(0, 8).reduce((a, b) => a + b, 0);
    const mood = (gs.tankFish || []).length ? Aquarium.avgMood(gs) : 0, codex = Object.keys(gs.collection || {}).length;
    const s = {
      beauty: ex(beautyRaw, C.kBeauty), rarity: ex(R, C.kRarity),
      care: Math.round(0.6 * mood + 0.4 * Math.min(100, codex / C.codexFull * 100)),
      raw: { beauty: beautyRaw, rarity: Math.round(R), mood: Math.round(mood), codex },
    };
    s.total = s.beauty + s.rarity + s.care;
    return s;
  },

  /* ---------- the challenge ---------- */
  onScene(sc) {
    if (this.stage() === 'invited' && (sc === 'tank' || sc === 'aqua')) this.challenge();
  },
  challenge() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    const r = this.rival(1), me = this.scores();
    StoryTalk.play([
      { who: 'shark', text: '哟，这就是老海的水族馆？比我想象的……小一点。', mood: 'neutral' },
      { who: 'cat', text: '请问您是……？', mood: 'neutral' },
      { who: 'shark', text: '鲨老板。「鲨鲨海洋世界」，十二家连锁。名片拿好，镀金的。', mood: 'talk' },
      { who: 'shark', text: '最近镇上都在聊你家的鱼。三星？还不赖嘛，小猫。', mood: 'neutral' },
      { who: 'shark', text: `${CH5_CONTEST.days} 天后晚上七点，小镇水族馆评比。敢不敢跟我比一场？` },
      { who: 'shark', text: '三位评委，三样分数：布景美不美，鱼稀不稀罕，鱼儿开不开心——外加你的图鉴学问。' },
      { who: 'shark', text: `我的分数先亮给你：布景 ${r.beauty}，珍稀 ${r.rarity}，用心 ${r.care}。我做生意，讲公平。`, mood: 'neutral' },
      { who: 'cat', text: `（我现在大概是 ${me.beauty}、${me.rarity}、${me.care}……）`, mood: 'tense' },
      { who: 'cat', text: '……我接受挑战！', mood: 'happy' },
      { who: 'shark', text: '爽快！我赢了，你得来我店里参观学习。你赢了——我请你吃全镇最贵的海胆冰。', mood: 'happy' },
    ], {
      kicker: '第五章 · 评比之夜', left: 'shark', ok: `${icon('trophy', 18)}接受挑战`,
      onDone: () => {
        c.stage = 'challenged'; c.contestDay = StoryChapters.day() + CH5_CONTEST.days; c.round = 1;
        Game.notify(`评比之夜定在 ${Clock.dateLabel(c.contestDay)} 19:00！布景、珍稀、用心，三项都要准备哦`, 'achievement');
        AudioManager.sfxAchievement?.();
        QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  daysLeft() { const c = this.s; return c && c.contestDay ? c.contestDay - StoryChapters.day() : null; },
  countdownText() {
    const d = this.daysLeft(); if (d == null) return '';
    if (d > 1) return `评比之夜还有 ${d} 天（${Clock.dateLabel(this.s.contestDay)} 19:00）`;
    if (d === 1) return '评比之夜就在明晚 19:00！';
    return Clock.state().minute < CH5_CONTEST.minute ? '就是今晚！19:00 评比之夜开始' : '评比之夜进行中！';
  },
  /** 1 s tick: contest night starts at 19:00 on the day (when nothing else is going on). */
  tick() {
    const c = this.s; if (!c || c.stage !== 'challenged' || !c.contestDay) return;
    const cl = Clock.state();
    if (cl.day !== c.contestDay || cl.minute < CH5_CONTEST.minute) return;
    if (Contest.running || Game._sleeping || Game._p5Busy || StoryChapters.busy()) return;
    if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return;
    if (Game.scene === 'fishing' && Game.fishing && ['fight', 'bite', 'land', 'reveal'].includes(Game.fishing.state)) return;
    Contest.run();
  },
  /** Morning: contest-day reminder, or the night was slept through → tonight instead. */
  onDayStart() {
    const c = this.s; if (!c || c.stage !== 'challenged' || !c.contestDay) return;
    const d = StoryChapters.day();
    if (d > c.contestDay) {
      c.contestDay = d;
      setTimeout(() => Game.notify('鲨老板留了张纸条：「昨晚你没来？行，评比顺延到今晚七点。别再睡过头了。」', 'warning'), 900);
      Game._requestAutosave?.();
    } else if (d === c.contestDay) setTimeout(() => Game.notify('今晚 19:00 是评比之夜！出门前喂喂鱼、擦擦缸吧', 'achievement'), 900);
  },

  /* ---------- after the contest ---------- */
  win(res) {
    const gs = Game.state, c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day(); c.rep = true;
    const inv = gs.inventory || (gs.inventory = {});
    inv.deco_trophy = (inv.deco_trophy || 0) + 1;
    const t = Aquarium.ensure(gs);
    if (Aquarium.free('deco_trophy', gs) > 0) t.decor.push({ id: 'deco_trophy', x: 0.5, y: 0.28, flip: false, scale: 1 });
    gs.pearls = (gs.pearls || 0) + CH5_CONTEST.reward.pearls;
    for (const id of ['captain', 'octopus', 'turtle', 'otter', 'shark']) NPC._addPts(id, CH5_CONTEST.repPts);
    StoryTalk.play([
      { who: 'shark', text: '……哼。', mood: 'neutral' },
      { who: 'shark', text: '是我输了。输得心服口服。', mood: 'talk' },
      { who: 'shark', text: '你的鱼，是真的开心。这个，我的连锁店学不来。', mood: 'neutral' },
      { who: 'cat', text: '鲨老板的鱼也很漂亮呀！', mood: 'happy' },
      { who: 'shark', text: '少来。海胆冰我请，说话算话。下一届，我可不会让着你。', mood: 'happy' },
    ], {
      kicker: '第五章 · 评比之夜', left: 'shark', ok: `${icon('trophy', 18)}收下奖杯`,
      onDone: () => {
        StoryChapters.banner('第五章 · 评比之夜', '冠军水族馆！', '评比奖杯已经摆进鱼缸。全镇都知道了：老海的水族馆，又回来了！',
          `<span>${icon('trophy', 18)}评比奖杯</span><span>${icon('pearl', 18)}+${CH5_CONTEST.reward.pearls}</span><span>${icon('heart', 18)}小镇声望</span>`);
        NPC._cur.shark = '冠军，下周来我店里喝杯茶？谈谈……合作。';
        UIManager.updateHUD(); QuestCard.update(true); Game._autosave?.();
        GameBus.emit('story:chapter', 5);
      },
    });
  },
  lose(res) {
    const c = this.s; if (!c) return;
    c.round = (c.round || 1) + 1; c.contestDay = StoryChapters.day() + CH5_CONTEST.days;
    const weak = ['beauty', 'rarity', 'care'].sort((a, b) => (res.you[a] - res.rival[a]) - (res.you[b] - res.rival[b]))[0];
    const tip = { beauty: '多摆些装饰、凑齐一套主题布景，美观度会涨得很快。', rarity: '稀有的鱼、漂亮的基因（金属、荧光、白化……）都算珍稀分。', care: '按时喂鱼、擦缸，鱼开心了分数就高；图鉴多收集几种也加分。' }[weak];
    StoryTalk.play([
      { who: 'shark', text: '承让承让。', mood: 'happy' },
      { who: 'shark', text: '不过说真的——你的鱼看起来比我的开心。', mood: 'neutral' },
      { who: 'turtle', text: '孩子，别灰心。鱼和人一样，要慢慢养。', mood: 'happy' },
      { who: 'turtle', text: tip },
      { who: 'shark', text: `${CH5_CONTEST.days} 天后，同一时间，再比一场？我也会进步的。`, mood: 'talk' },
      { who: 'cat', text: '下次一定赢！', mood: 'happy' },
    ], {
      kicker: '第五章 · 评比之夜', left: 'shark', ok: `${icon('time', 18)}${CH5_CONTEST.days} 天后再战`,
      onDone: () => {
        Game.notify(`复赛定在 ${Clock.dateLabel(c.contestDay)} 19:00。加油！`, 'info');
        QuestCard.update(true); Game._autosave?.();
      },
    });
  },

  guide() {
    const g = this.stage(), sc = Game.scene, H = Game.home;
    if (g !== 'invited') return null;
    if (sc === 'home') { const r = H && H.targetRect('arch'); return { who: 'cat', text: '水族馆门口好像有位客人在等我……', rect: r, key: 'c5-arch' }; }
    if (sc === 'tank' || sc === 'aqua' || sc === 'fishing') return null;
    return { who: 'cat', text: '有位穿西装的客人在水族馆等我，回去看看吧。', el: Story._tab('tank'), key: 'c5-tab' };
  },
  info() {
    const g = this.stage(), base = { n: 5, kicker: '第五章 · 评比之夜', title: '赢下小镇水族馆评比', who: 'shark' };
    const c = this.s;
    if (g === 'done') return { ...base, status: 'done', doneDay: c.doneDay, objective: `第 ${c.round || 1} 回合击败鲨老板，捧回评比奖杯。`, results: c.results };
    if (g === 'none') {
      const pre = this.prereq();
      return { ...base, status: pre ? 'waiting' : 'locked', title: '评比之夜',
        objective: pre ? `水族馆升到 ${CH5_CONTEST.stars}★（现在 ${this.stars()}★），会有人来下战书。` : `完成${this.prereqLabel()}之后开启。` };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '有位穿西装的客人在水族馆等你。', tip: '去「鱼缸」看看吧。' };
    const me = this.scores(), rv = this.rival();
    const vs = CH5_JUDGES.map(j => ({ label: j.label.slice(0, 2), you: me[j.cat], rival: rv[j.cat] }));
    const steps = [
      { id: 'beauty', icon: 'coral', label: `布景之美 ${me.beauty} / 鲨 ${rv.beauty}`, done: me.beauty >= rv.beauty, note: `美观度 ${me.raw.beauty}：装饰越多、主题凑齐越高` },
      { id: 'rarity', icon: 'sparkle', label: `珍稀鱼种 ${me.rarity} / 鲨 ${rv.rarity}`, done: me.rarity >= rv.rarity, note: '缸里最值钱的 8 条鱼：稀有品种、漂亮基因都算' },
      { id: 'care', icon: 'heart', label: `用心照料 ${me.care} / 鲨 ${rv.care}`, done: me.care >= rv.care, note: `鱼的平均心情 ${me.raw.mood} · 图鉴 ${me.raw.codex} 种` },
    ];
    return { ...base, status: 'active', steps, vs, countdown: this.countdownText(),
      objective: `总分 ${me.total} : ${rv.total}${me.total >= rv.total ? '（领先！）' : `（还差 ${rv.total - me.total} 分）`}`,
      tip: c.round > 1 ? `第 ${c.round} 回合。鲨老板也在进步，每项 +${CH5_CONTEST.rivalStep}。` : NPC._pick(NPCS.shark.lines.ch5), results: c.results };
  },
};

/* ==========================================================================
   CONTEST NIGHT — the staged result card
   ========================================================================== */
const Contest = {
  running: false,
  run(opts = {}) {
    const c = Chapter5.s; if (!c || c.stage !== 'challenged' || this.running) return;
    this.running = true;
    UIManager.closePanel?.(true);
    const gs = Game.state, you = Chapter5.scores(gs), rival = Chapter5.rival(c.round);
    const win = you.total >= rival.total; // a tie goes to the home team
    const res = { day: StoryChapters.day(), round: c.round, you: { beauty: you.beauty, rarity: you.rarity, care: you.care, total: you.total }, rival, win };
    (c.results || (c.results = [])).push(res);
    Game._requestAutosave?.();
    this._stage(res, opts);
  },
  _stage(res, opts) {
    let el = document.getElementById('p9-contest');
    if (!el) { el = document.createElement('div'); el.id = 'p9-contest'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '评比之夜'); document.getElementById('game-shell').appendChild(el); }
    const n = _p9n();
    const lanterns = Array.from({ length: 9 }, (_, i) => `<span class="ct-lan" style="--i:${i};--h:${[350, 40, 200, 140, 20, 280, 50, 180, 330][i]}"></span>`).join('');
    const cats = CH5_JUDGES.map((j, i) => `<div class="ct-cat" data-i="${i}">
        <div class="ct-judge"><div class="ct-jface" style="background:${Portraits.BG[j.id]}">${Portraits.svg(j.id, { size: 58, mood: 'neutral' })}</div><div class="ct-jn"><b>${_esc(j.label)}</b><small>${_esc(j.name)}</small></div></div>
        <div class="ct-bars">
          <div class="ct-bar you"><i></i><span class="ct-v">?</span></div>
          <div class="ct-bar rival"><i></i><span class="ct-v">?</span></div>
        </div>
        <div class="ct-say">${_esc(j.says)}</div>
      </div>`).join('');
    el.className = '';
    el.innerHTML = `<div class="ct-card">
      <div class="ct-sky"><div class="ct-string">${lanterns}</div></div>
      <div class="ct-head"><small>小镇水族馆评比 · ${res.round > 1 ? `第 ${res.round} 回合` : '决赛之夜'}</small><b>评比之夜</b></div>
      <div class="ct-vs">
        <div class="ct-side you"><div class="ct-face" style="background:${Portraits.BG.cat}"><canvas class="ct-catcv"></canvas></div><div class="ct-sn"><b>${_esc(n)}的水族馆</b><small>老海水族馆</small></div><div class="ct-total">?</div></div>
        <div class="ct-x">VS</div>
        <div class="ct-side rival"><div class="ct-face" style="background:${Portraits.BG.shark}">${Portraits.svg('shark', { size: 64, mood: 'neutral' })}</div><div class="ct-sn"><b>鲨鲨海洋世界</b><small>鲨老板</small></div><div class="ct-total">?</div></div>
      </div>
      <div class="ct-legend"><span class="you">${_esc(n)}</span><span class="rival">鲨老板</span></div>
      <div class="ct-cats">${cats}</div>
      <div class="ct-drum hidden"><span>咚</span><span>咚</span><span>咚</span>……</div>
      <div class="ct-result hidden"></div>
      <div class="ct-actions"><button class="btn btn-sm ct-skip">跳过</button><button class="btn btn-primary ct-ok hidden"></button></div>
      <canvas class="ct-confetti"></canvas>
    </div>`;
    void el.offsetWidth; el.classList.add('show');
    Clock.hold('contest');
    const catCv = el.querySelector('.ct-catcv');
    const loop = () => { if (!catCv.isConnected || el.classList.contains('hidden')) return; Portraits.cat(catCv, 64, this._catMood || 'tense'); requestAnimationFrame(loop); };
    this._catMood = 'tense'; requestAnimationFrame(loop);

    const T = [], at = (ms, fn) => T.push(setTimeout(fn, opts.fast ? ms / 20 : ms));
    const keys = ['beauty', 'rarity', 'care'];
    const roll = (vEl, final, dur) => {
      const t0 = performance.now();
      const step = () => {
        if (!vEl.isConnected) return;
        const u = (performance.now() - t0) / (opts.fast ? dur / 20 : dur);
        if (u >= 1) { vEl.textContent = final; return; }
        vEl.textContent = Math.floor(Math.random() * 99) + 1;
        if (Math.random() < 0.3) AudioManager.sfxReelClick?.(0.5);
        requestAnimationFrame(step);
      };
      step();
    };
    const reveal = i => {
      const row = el.querySelector(`.ct-cat[data-i="${i}"]`), k = keys[i], y = res.you[k], r = res.rival[k];
      row.classList.add('live');
      row.querySelector('.ct-jface').innerHTML = Portraits.svg(CH5_JUDGES[i].id, { size: 58, mood: 'talk' });
      const vy = row.querySelector('.you .ct-v'), vr = row.querySelector('.rival .ct-v');
      roll(vy, y, 1400); roll(vr, r, 1400);
      at(1450, () => {
        row.querySelector('.you i').style.width = y + '%'; row.querySelector('.rival i').style.width = r + '%';
        row.classList.add(y >= r ? 'won' : 'lost');
        row.querySelector('.ct-say').textContent = y >= r ? CH5_JUDGES[i].hi : CH5_JUDGES[i].lo;
        row.querySelector('.ct-jface').innerHTML = Portraits.svg(CH5_JUDGES[i].id, { size: 58, mood: 'happy' });
        this._catMood = y >= r ? 'happy' : 'tense';
        AudioManager.sfxPop?.();
      });
    };
    const finish = () => {
      T.forEach(clearTimeout); T.length = 0;
      keys.forEach((k, i) => {
        const row = el.querySelector(`.ct-cat[data-i="${i}"]`);
        row.classList.add('live', res.you[k] >= res.rival[k] ? 'won' : 'lost');
        row.querySelector('.ct-say').textContent = res.you[k] >= res.rival[k] ? CH5_JUDGES[i].hi : CH5_JUDGES[i].lo;
        row.querySelector('.you .ct-v').textContent = res.you[k]; row.querySelector('.rival .ct-v').textContent = res.rival[k];
        row.querySelector('.you i').style.width = res.you[k] + '%'; row.querySelector('.rival i').style.width = res.rival[k] + '%';
      });
      el.querySelector('.ct-drum').classList.add('hidden');
      el.querySelector('.ct-side.you .ct-total').textContent = res.you.total;
      el.querySelector('.ct-side.rival .ct-total').textContent = res.rival.total;
      el.querySelector(`.ct-side.${res.win ? 'you' : 'rival'}`).classList.add('winner');
      const out = el.querySelector('.ct-result');
      out.innerHTML = res.win
        ? `<span class="ct-trophy">${icon('trophy', 40)}</span><b>冠军：${_esc(n)}的水族馆！</b><small>${res.you.total} : ${res.rival.total}　全场的掌声送给你！</small>`
        : `<span class="ct-trophy lose">${icon('heart', 34)}</span><b>惜败 ${res.you.total} : ${res.rival.total}</b><small>差一点点！${CH5_CONTEST.days} 天后还有复赛。</small>`;
      out.classList.remove('hidden'); out.classList.toggle('win', res.win);
      el.querySelector('.ct-skip').classList.add('hidden');
      const ok = el.querySelector('.ct-ok');
      ok.innerHTML = res.win ? `${icon('trophy', 18)}太好了！` : `${icon('heart', 18)}没关系，下次再来`;
      ok.classList.remove('hidden'); setTimeout(() => ok.focus?.(), 30);
      this._catMood = res.win ? 'happy' : 'sad';
      if (res.win) { AudioManager.stingChapter?.(); this._confetti(el.querySelector('.ct-confetti')); }
      else AudioManager.stingSnap?.();
    };
    at(900, () => reveal(0));
    at(3700, () => reveal(1));
    at(6500, () => reveal(2));
    at(9300, () => {
      const d = el.querySelector('.ct-drum'); d.classList.remove('hidden');
      roll(el.querySelector('.ct-side.you .ct-total'), res.you.total, 2200); roll(el.querySelector('.ct-side.rival .ct-total'), res.rival.total, 2200);
    });
    at(11700, finish);
    el.querySelector('.ct-skip').onclick = finish;
    el.querySelector('.ct-ok').onclick = () => {
      T.forEach(clearTimeout);
      el.classList.remove('show'); el.classList.add('hidden');
      Clock.release('contest'); this.running = false;
      if (res.win) Chapter5.win(res); else Chapter5.lose(res);
    };
    GameBus.emit('story:contest', res);
  },
  _confetti(cv) {
    if (!cv) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'), P = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: -Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 90, r: Math.random() * 6, a: Math.random() * 6, h: Math.floor(Math.random() * 360) }));
    let last = performance.now(); const t0 = last;
    const step = now => {
      if (!cv.isConnected || now - t0 > 5200) { g.clearRect(0, 0, cv.width, cv.height); return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      for (const p of P) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.a += dt * 6;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = `hsl(${p.h},85%,65%)`; g.fillRect(-3, -1.5 - p.r * 0.2, 6, 3 + p.r * 0.4); g.restore();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
};

/* ---------- hooks ---------- */
(() => {
  // a champion aquarium draws more visitors
  const origV = Aquarium.visitorsPerDay;
  Aquarium.visitorsPerDay = function (gs = Game.state, ...a) {
    const v = origV.call(this, gs, ...a);
    return gs?.story?.ch5?.rep ? v * CH5_CONTEST.repVisitors : v;
  };
  GameBus.on('day:start', () => Chapter5.onDayStart());
  // a new star can start the chapter right away (it changes over night → day:start covers it too)
  GameBus.on('day:end', sum => { if (sum?.aqua && sum.aqua.stars > sum.aqua.starsBefore) setTimeout(() => StoryChapters.check(), 2500); });
})();
