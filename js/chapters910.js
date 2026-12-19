'use strict';
// AquaWorld — 第九章「极光之外」· 第十章「传说中的海域」（V4-C）
/* ==========================================================================
   CHAPTERS 9 & 10 — grandpa's second logbook, the song beyond the aurora, the final giant
   State (gs.story, persisted with the rest of the story by js/day.js):
     gs.story.ch9  = { stage, day, prog:{ log2, aurora, otter, song }, n:{ aurora }, doneDay }
         stage: 'invited' (老墨 brings grandpa's second logbook) → 'quest' → 'ready' → 'done'
     gs.story.ch10 = { stage, day, prog:{ brief, turtle, supply, legend }, tries, lost, prevZone, cine, talk, letter, end, doneDay }
         stage: 'invited' → 'quest' → 'finale' (鲸歌鱼 landed: outro → talk → grandpa's last entry → end card) → 'done'
   Trigger: chapter 9 the morning after chapter 8 once the 极光海域 route (V4-A) is open (old saves that already
   qualify start on load); chapter 10 the morning after chapter 9.
   The final fight is a V3-F 巨物战 (BossFight.force) at the icy dock under an aurora night sky (drawn here on top
   of FishingEnv's sky), wrapped in a voyage intro and a finale show (#c910-cine).
   After the finale 鲸歌鱼 joins the 极光海域 pool (rare, nights only) and the game carries on (80-species goal).
   Hooks are runtime wraps (StoryChapters / QuestCard / QuestLog / BossFight / FishingEnv / V3HAch), so the
   other story files stay untouched.
   ========================================================================== */
const CH9_CFG = {
  aurora: 3,                                                   // catches on the 极光海域 route
  reward: [{ coins: 4000 }, { pearls: 15 }, { keep: 'auroralog' }],
};
const CH10_CFG = {
  legend: 80, supplyCoins: 3000, supplyBars: 5,
  minute: 1260,                                                // the fight happens at night (the voyage takes the day)
  lateMinute: 1500,                                            // …but not past 01:00
  pool: { w: 0.25, sp: [0], lure: { jig: 1.2, plug: 0.8, feather: 0.4 }, relax: ['season', 'weather'], night: 3 }, // after the finale
  reward: [{ coins: 8000 }, { pearls: 40 }, { keep: 'whalesong' }],
};
const CH9_LOG_PAGES = [
  { title: '航海日志 · 第二册 · 十月', body: '过了极光海域，罗盘就不太听话了。老墨说是「歌声」在推着指针。我笑他迷信——那天夜里，我也听见了。' },
  { title: '航海日志 · 第二册 · 十一月', body: '它不是用耳朵听的。是船板在唱，是浮漂在唱，是骨头在唱。很低很低，像鲸，又不是鲸。' },
  { title: '航海日志 · 第二册 · 最后一次出海前', body: '如果我回不去那片海了，就把这本日志交给老墨。他知道该交给谁。' },
];
const CH10_LAST_ENTRY = { title: '航海日志 · 最后一篇', body: '今天，歌声有了回应。剩下的海，剩下的日子，都是你的了。' };
if (typeof V3H_KEEPSAKES !== 'undefined') Object.assign(V3H_KEEPSAKES, {
  auroralog: { name: '外公的航海日志 · 第二册', from: '第九章', desc: '封面画着一道极光，最后几页夹着一片干海藻。' },
  whalesong: { name: '「鲸歌」合影', from: '第十章', desc: '极光下，小鲸号、老墨的小船，和一条会唱歌的大鱼。' },
  peaceknot: { name: '龟婆婆的平安结', from: '第十章', desc: '红绳编的，挂在小鲸号的舵轮上。' },
});
if (typeof STORY_CHAPTERS !== 'undefined' && !STORY_CHAPTERS.some(c => c.n === 9)) STORY_CHAPTERS.push({ n: 9, num: '第九章', title: '极光之外' }, { n: 10, num: '第十章', title: '传说中的海域' });
// 巨物战 (js/boss.js): the legends always fight as bosses; marlin / GT only at trophy size
if (typeof BOSS_LIST !== 'undefined') Object.assign(BOSS_LIST, {
  80: { title: '传说中的海之歌者', hp: 54, power: 1.0, script: ['roll', 'dive', 'run', 'tug', 'leap', 'roll', 'dive'] },
  79: { title: '冰海里的四百岁', hp: 46, power: 0.96, script: ['dive', 'tug', 'dive', 'roll'] },
  68: { title: '大洋骑士', hp: 34, power: 0.98, trophy: true, script: ['leap', 'run', 'leap', 'dive'] },
  64: { title: '礁盘浪人', hp: 30, power: 0.97, trophy: true, script: ['run', 'dive', 'tug', 'run'] },
});
// town lines while chapter 9 / 10 runs (NPC.line picks L['ch' + n])
if (typeof NPCS !== 'undefined') {
  const add = (id, o) => { if (NPCS[id] && NPCS[id].lines) Object.assign(NPCS[id].lines, o); };
  add('captain', { ch9: ['极光海域的夜里冷得很，多带两件毛衣。', '你外公说过，过了极光，罗盘会唱歌。我一直当他喝多了。'],
    ch10: ['小鲸号的油箱我加满了。剩下的，就看你了。', '出海前，去和龟婆婆打声招呼。她会念叨的。'] });
  add('turtle', { ch9: ['会唱歌的鱼……你外公带回来过它的一片鳞，亮晶晶的，像结了冰的极光。'],
    ch10: ['孩子，平平安安地回来，比什么都要紧。'] });
  add('otter', { ch9: ['低频声波在海水里能传几百公里！从科学上讲，唱歌的大鱼完全说得通！'],
    ch10: ['水听器带上了吗？回来一定要给我听录音！拜托拜托！'] });
  add('octopus', { ch9: ['极光海域？我这儿有暖宝宝！八片一包！'], ch10: ['能量棒我给你多塞了两根，不收钱！……收一半。'] });
  add('shark', { ch9: ['极光海域的航线？哼，我的分店迟早开到那里。'], ch10: ['传说中的海域……带张照片回来。我的展馆需要一面新墙。'] });
  // V7-W dialogue: a few more chapter 9–10 lines (appended after the pools above)
  if (typeof v7wLines === 'function') {
    const more = (id, o) => { if (NPCS[id] && NPCS[id].lines) v7wLines(NPCS[id].lines, o); };
    more('captain', { ch9: ['极光海域冷，鳕鱼鲑鱼多，手可别冻僵了。'], ch10: ['老头子在码头等你。不管多晚。'] });
    more('turtle', { ch9: ['极光那么远，婆婆给你备了一壶暖身的姜茶。'], ch10: ['回来先来婆婆这儿喝一壶。是第一壶。'] });
    more('otter', { ch9: ['水听器录下的声音一定要带回来！拜托拜托拜托！'], ch10: ['如果它真的在唱歌，它在跟谁说话呢？……你去问问它吧。'] });
    more('octopus', { ch9: ['去极光海域？新到的毛线帽，章鱼款，八个耳朵洞！'], ch10: ['回来记得给我讲那首歌！店里最好的位置给你留着！'] });
    more('shark', { ch9: ['极光海域的鱼要是好养，我就办个「北方展」。你负责供货。'], ch10: ['你回来那天，我的水族馆免费开放一天。……只为庆祝，别多想。'] });
  }
}

/* ---------- small helpers ---------- */
const C910 = {
  auroraOpen(gs = Game.state) { try { return typeof Voyage !== 'undefined' && Voyage.isUnlocked('aurora', gs); } catch (e) { return false; } },
  /** The voyage route of the trip a catch came from (null at the docks). */
  route(info) {
    const gs = Game.state; if (!gs || gs.currentZone !== 'offshore') return null;
    const T = Game.fishing && Game.fishing._troll;
    return (T && T.run && T.run.route) || (T && T.runRoute) || (typeof Voyage !== 'undefined' ? Voyage.current(gs).id : 'offshore');
  },
  /** 鲸歌鱼 bites on the 极光海域 route only once the story is done. */
  syncPool() {
    const R = typeof VOYAGE_ROUTES !== 'undefined' && VOYAGE_ROUTES.find(r => r.id === 'aurora'); if (!R || !R.pool) return;
    const done = !!(Game.state && Game.state.story && Game.state.story.ch10 && Game.state.story.ch10.stage === 'done');
    if (done) R.pool[CH10_CFG.legend] = Object.assign({}, CH10_CFG.pool); else delete R.pool[CH10_CFG.legend];
  },
  modal() { return StoryChapters.modalOpen() || C910Show.open(); },
  /** The fishing scene is between bites (not fighting, not showing a catch). */
  calm() { const sc = Game.fishing; return !(Game.scene === 'fishing' && sc && ['fight', 'bossshow', 'reveal', 'land', 'bite'].includes(sc.state)); },
};

/* ==========================================================================
   CHAPTER 9 「极光之外」
   ========================================================================== */
const CH9_STEPS = [
  { id: 'log2', icon: 'codex', label: () => '读外公的第二本航海日志' },
  { id: 'aurora', icon: 'boat', label: () => '远航「极光海域」，钓到鱼', max: () => CH9_CFG.aurora, cur: c => c.n.aurora, note: () => '在船坞的远航海图里选「极光海域」' },
  { id: 'otter', icon: 'flask', label: () => '请海獭博士听一听「歌声」', note: () => '去海洋研究所' },
  { id: 'song', icon: 'night', label: () => '极光下的夜航：夜里在极光海域钓到鱼', note: c => c.prog.otter ? '19:00 以后出航，带上水听器' : '先去研究所找海獭博士' },
];
const Chapter9 = {
  get s() {
    const c = StoryChapters.st()?.ch9; if (!c) return null;
    if (!c.prog || typeof c.prog !== 'object') c.prog = {};
    if (!c.n || typeof c.n !== 'object') c.n = { aurora: 0 };
    return c;
  },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'quest' || g === 'ready'; },
  done() { return this.stage() === 'done'; },
  maybeStart() {
    const st = StoryChapters.st(); if (!st || st.ch9) return false;
    const c8 = st.ch8;
    if (!c8 || c8.stage !== 'done' || !(c8.doneDay < StoryChapters.day()) || !C910.auroraOpen()) return false;
    st.ch9 = { stage: 'invited', day: StoryChapters.day(), prog: {}, n: { aurora: 0 } };
    setTimeout(() => Game.notify('老墨托海鸥捎来口信：「你外公的日志，还有第二本。码头见。」', 'achievement'), 700);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 9);
    return true;
  },
  onScene(sc) {
    const c = this.s; if (!c) return;
    if (c.stage === 'invited' && (sc === 'bounty' || sc === 'zones')) return this.intro();
    if (c.stage === 'quest' && !c.prog.otter && sc === 'lab') return this.otter();
    if (c.stage === 'ready' && (sc === 'bounty' || sc === 'zones')) return this.report();
  },
  intro() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    StoryTalk.play([
      { who: 'stranger', text: '……你来了。坐吧，码头的风今天不大。', mood: 'neutral' },
      { who: 'stranger', text: '那年风暴之前，你外公交给我一本日志。他说：「等那个看见深海之光的人来了，再给他。」' },
      { who: 'cat', text: '外公的……第二本航海日志？', mood: 'happy' },
      { who: 'stranger', text: '封面画着一道极光。里面写的，是极光再往北的地方。', mood: 'talk' },
      { who: 'captain', text: '「过了极光，罗盘会唱歌」——那老家伙以前天天在酒馆里念叨这句。', mood: 'neutral' },
      { who: 'stranger', text: '不是罗盘在唱。是海在唱。我和你外公，都听见过。', mood: 'neutral' },
      { who: 'stranger', text: '小鲸号能跑极光海域了吧？先去那片海钓几条鱼，跟冷水打个招呼。', mood: 'talk' },
      { who: 'cat', text: '嗯！这一次，我替外公去听那首歌。', mood: 'happy' },
    ], {
      kicker: '第九章 · 极光之外', left: 'stranger', ok: `${icon('codex', 18)}翻开第二本日志`,
      onDone: () => {
        c.stage = 'quest'; c.prog.log2 = true;
        V3H.reward([{ keep: 'auroralog' }]);
        NPC._cur.captain = '极光海域在远航海图的最北边。油带足了再出发。';
        Game.notify('获得「外公的航海日志 · 第二册」（在「任务」里可以重读）。去远航「极光海域」吧！', 'achievement');
        AudioManager.sfxAchievement?.();
        this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  otter() {
    const c = this.s; if (!c || c.prog.otter || StoryChapters.busy()) return;
    StoryTalk.play([
      { who: 'otter', text: '{name}！老墨把第二本日志的事告诉我了！会唱歌的鱼！！', mood: 'happy' },
      { who: 'otter', text: '从科学上讲：海水里有一层「深海声道」，低沉的声音能在里面跑几百公里都不散。' },
      { who: 'otter', text: '座头鲸就是这样隔着半个大洋聊天的。你外公听见的歌，说不定也是这么传过来的！' },
      { who: 'cat', text: '那我要怎么才能听见它？', mood: 'neutral' },
      { who: 'otter', text: '用这个！我做的水听器——把它垂进海里，夜里海面安静，低频就清楚了。', mood: 'happy' },
      { who: 'otter', text: '极光海域，夜里。录下来给我听！拜托拜托拜托！', mood: 'happy' },
    ], {
      kicker: '第九章 · 极光之外', left: 'otter', ok: `${icon('sparkle', 18)}收下水听器`,
      onDone: () => {
        c.prog.otter = true;
        NPC._cur.otter = '水听器要轻拿轻放！它比我的眼镜还娇气！';
        Game.notify('获得海獭博士的水听器：19:00 以后在「极光海域」钓鱼，听听海里的歌声', 'achievement');
        AudioManager.sfxAchievement?.();
        this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  song() {
    const c = this.s; if (!c || c.prog.song) return;
    C910Show.play('song', () => {
      StoryTalk.play([
        { who: 'cat', text: '（水听器里，传来一声很低很低的歌。船板也跟着轻轻地颤。）', mood: 'neutral' },
        { who: 'cat', text: '它在唱歌……从很远很远的北边。', mood: 'happy' },
        { who: 'cat', text: '外公，你听见的就是这个吧。我把它记下来了。', mood: 'happy' },
      ], { kicker: '第九章 · 极光之外', left: 'stranger', ok: `${icon('heart', 18)}把歌声记下来`, onDone: () => this.latch('song', '你听见了「鲸歌」！回码头，把这件事告诉船长和老墨吧') });
    });
  },
  latch(id, msg) {
    const c = this.s; if (!c || c.stage !== 'quest' || c.prog[id]) return false;
    c.prog[id] = true;
    if (msg) Game.notify(msg, 'achievement');
    AudioManager.sfxAchievement?.();
    this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
    return true;
  },
  report() {
    const c = this.s; if (!c || c.stage !== 'ready') return;
    StoryTalk.play([
      { who: 'cat', text: '船长！老墨爷爷！我听见了——极光下面，有一首歌！', mood: 'happy' },
      { who: 'captain', text: '……真有啊。那老家伙没骗人。', mood: 'neutral' },
      { who: 'stranger', text: '歌是从更北边来的。日志最后一页，你外公画了一张海图：极光的尽头，还有一片海。', mood: 'talk' },
      { who: 'captain', text: '老渔民叫它「传说中的海域」。去过的人，回来都只说一句话：「它在等人回应。」' },
      { who: 'captain', text: '你知道你外公为什么给船起名叫「小鲸号」吗？就是因为那首歌。', mood: 'happy' },
      { who: 'stranger', text: '好好睡一觉。明天，我们一起去。', mood: 'happy' },
    ], { kicker: '第九章 · 极光之外', left: 'captain', ok: `${icon('star', 18)}第九章 完成`, onDone: () => this.complete() });
  },
  complete() {
    const c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day();
    const rw = V3H.reward(CH9_CFG.reward);
    StoryChapters.banner('第九章 · 极光之外', '第九章 完成', '你听见了外公日志里的「鲸歌」。极光的尽头，还有一片传说中的海域……', rw.html);
    NPC._cur.captain = '明天一早来码头。小鲸号要出远门了。';
    QuestCard.update(true); Game._autosave?.();
    GameBus.emit('story:chapter', 9);
    if (typeof V3HAch !== 'undefined') setTimeout(() => V3HAch.check(), 1500);
  },
  onCatch(fish, info) {
    const c = this.s; if (!c || c.stage !== 'quest' || !fish || !c.prog.log2) return;
    if (C910.route(info) !== 'aurora') return;
    let changed = false;
    if (!c.prog.aurora) {
      c.n.aurora = Math.min(CH9_CFG.aurora, (c.n.aurora || 0) + 1); changed = true;
      if (c.n.aurora >= CH9_CFG.aurora) { c.prog.aurora = true; Game.notify('极光海域的鱼，个个都结实！冷水打过招呼了。', 'achievement'); }
    }
    if (c.prog.otter && !c.prog.song && V3HStory.night()) {
      c._songPending = true;
      V3HStory.later(() => { if (Game.state && this.s && !this.s.prog.song) this.trySong(); }, 2400);
    }
    if (changed) { this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.(); }
  },
  /** The song moment waits until the catch card is closed. */
  trySong(tries = 30) {
    const c = this.s; if (!c || c.prog.song) return;
    if (C910.modal() || !C910.calm()) { if (tries > 0) setTimeout(() => this.trySong(tries - 1), 1000); return; }
    c._songPending = false; this.song();
  },
  evalSteps() {
    const c = this.s; if (!c || c.stage !== 'quest') return;
    if (CH9_STEPS.every(st => c.prog[st.id])) {
      c.stage = 'ready';
      setTimeout(() => Game.notify('回码头，把「鲸歌」的事告诉船长和老墨', 'achievement'), 900);
      if (['bounty', 'zones'].includes(Game.scene)) V3HStory.later(() => this.onScene(Game.scene), 1400);
    }
  },
  guide() {
    const c = this.s; if (!c) return null;
    const g = c.stage, sc = Game.scene, H = Game.home;
    if (g === 'invited' || g === 'ready') {
      if (sc === 'home') return { who: 'cat', text: g === 'invited' ? '老墨爷爷在码头等我！' : '回码头，告诉大家我听见歌声了！', rect: H && H.targetRect('door'), key: 'c9-door-' + g };
      if (sc === 'city') return { who: 'cat', text: '码头在赏金猎人小屋那边。', el: Story._el('.town-loc[data-loc="bounty"]'), key: 'c9-bounty-' + g };
      if (['fishing', 'bounty', 'zones', 'dive'].includes(sc)) return null;
      return { who: 'cat', text: '去码头。', el: Story._tab('city'), key: 'c9-tab-' + g };
    }
    if (g === 'quest' && !c.prog.otter && c.prog.aurora && sc === 'city') return { who: 'cat', text: '去海洋研究所，请海獭博士听听「歌声」！', el: Story._el('.town-loc[data-loc="lab"]'), key: 'c9-lab' };
    return null;
  },
  info() {
    const c = this.s, g = this.stage();
    const base = { n: 9, kicker: '第九章 · 极光之外', title: '极光之外', who: 'stranger' };
    if (g === 'done') return { ...base, status: 'done', doneDay: c.doneDay, objective: '你听见了外公日志里的「鲸歌」。', pages: CH9_LOG_PAGES };
    if (g === 'none') {
      const c8 = StoryChapters.st()?.ch8, d8 = c8 && c8.stage === 'done', open = C910.auroraOpen();
      return { ...base, status: d8 && open ? 'waiting' : 'locked', title: '外公的第二本日志',
        objective: !d8 ? '完成第八章之后开启。' : open ? '明天早上，老墨会捎来口信……' : '小鲸号开通「极光海域」航线之后开启（在船坞升级小鲸号、跑远航）。' };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '老墨带来了外公的第二本航海日志。去码头（赏金猎人小屋）。' };
    const steps = CH9_STEPS.map(st => {
      const max = st.max ? st.max() : 0, done = !!c.prog[st.id];
      const step = { id: st.id, icon: st.icon, label: st.label(c), done, note: done ? '' : (st.note ? st.note(c) : '') };
      if (max) { step.max = max; step.cur = done ? max : Math.min(max, st.cur(c) || 0); }
      return step;
    });
    if (g === 'ready') return { ...base, status: 'active', steps, pages: CH9_LOG_PAGES, objective: '回码头，把「鲸歌」的事告诉船长和老墨。', who: 'captain' };
    const next = steps.find(s => !s.done);
    return { ...base, status: 'active', steps, pages: CH9_LOG_PAGES, objective: next ? next.label : '……', tip: c.prog.otter ? '夜里的极光海域。把水听器垂进海里，听。' : NPC._pick(NPCS.captain.lines.ch9) };
  },
};

/* ==========================================================================
   CHAPTER 10 「传说中的海域」
   ========================================================================== */
const CH10_STEPS = [
  { id: 'brief', icon: 'boat', label: () => '在码头和船长、老墨商量航线' },
  { id: 'turtle', icon: 'market', label: () => '出发前，向龟婆婆道别', note: () => '去水族市场' },
  { id: 'supply', icon: 'energy', label: () => '备齐远航物资', note: () => `${CH10_CFG.supplyCoins} 金币 + 能量棒 ×${CH10_CFG.supplyBars}（商场有卖）` },
  { id: 'legend', icon: 'star', label: () => '起航：在传说中的海域钓起「鲸歌鱼」', note: c => c.prog.turtle && c.prog.supply ? (c.tries ? '它还在那片海里唱歌。再出航一次吧' : '点「起航」，前往极光的尽头') : '先道别、备好物资' },
];
const Chapter10 = {
  get s() {
    const c = StoryChapters.st()?.ch10; if (!c) return null;
    if (!c.prog || typeof c.prog !== 'object') c.prog = {};
    return c;
  },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'quest' || g === 'finale'; },
  done() { return this.stage() === 'done'; },
  maybeStart() {
    const st = StoryChapters.st(); if (!st || st.ch10) return false;
    const c9 = st.ch9;
    if (!c9 || c9.stage !== 'done' || !(c9.doneDay < StoryChapters.day())) return false;
    st.ch10 = { stage: 'invited', day: StoryChapters.day(), prog: {}, tries: 0, lost: 0 };
    setTimeout(() => Game.notify('船长托海鸥捎来口信：「小鲸号加满油了。来码头，我们去极光的尽头。」', 'achievement'), 700);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 10);
    return true;
  },
  onScene(sc) {
    const c = this.s; if (!c) return;
    if (c.stage === 'invited' && (sc === 'bounty' || sc === 'zones')) return this.intro();
    if (c.stage === 'quest' && !c.prog.turtle && sc === 'aqua') return this.turtle();
    if (c.stage === 'finale') this.resume();
  },
  intro() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    StoryTalk.play([
      { who: 'captain', text: '来了？小鲸号的油箱、冷藏舱、夜航灯，我都检查了三遍。', mood: 'neutral' },
      { who: 'stranger', text: '海图在这儿。你外公画的。过了极光海域，一直往北，看到海面自己发光的地方——就是了。', mood: 'talk' },
      { who: 'cat', text: '传说中的海域……', mood: 'neutral' },
      { who: 'captain', text: '我老了，晕船。这一趟，老墨的小船跟着你。' },
      { who: 'stranger', text: '……你外公说过，那条鱼唱了很多年，一直在等人回应。', mood: 'neutral' },
      { who: 'stranger', text: '我们年轻的时候只想着钓它。现在想想，它只是想有人听。', mood: 'neutral' },
      { who: 'cat', text: '那这一次，我们去回应它。', mood: 'happy' },
      { who: 'captain', text: '好孩子。出发前，去跟龟婆婆说一声；物资也备足了。我在码头等你。', mood: 'happy' },
    ], {
      kicker: '第十章 · 传说中的海域', left: 'captain', ok: `${icon('boat', 18)}准备远航`,
      onDone: () => {
        c.stage = 'quest'; c.prog.brief = true;
        NPC._cur.captain = '道别、备货，然后起航。别让老墨等太久，他会念叨。';
        Game.notify('第十章开始！向龟婆婆道别、备好物资，然后在「任务」里起航', 'achievement');
        AudioManager.sfxAchievement?.();
        QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  turtle() {
    const c = this.s; if (!c || c.prog.turtle || StoryChapters.busy()) return;
    StoryTalk.play([
      { who: 'turtle', text: '要去很远的地方了吧？婆婆看你的眼神就知道。', mood: 'neutral' },
      { who: 'turtle', text: '你外公每次出远海，都会来婆婆这儿喝一杯茶，什么也不说，喝完就走。' },
      { who: 'turtle', text: '这个平安结，是给他编的。他最后一次出海，忘了拿。', mood: 'neutral' },
      { who: 'cat', text: '婆婆……', mood: 'neutral' },
      { who: 'turtle', text: '拿着吧。挂在舵轮上。平平安安地回来，婆婆还等着听你讲那首歌呢。', mood: 'happy' },
    ], {
      kicker: '第十章 · 传说中的海域', left: 'turtle', ok: `${icon('heart', 18)}收下平安结`,
      onDone: () => {
        c.prog.turtle = true;
        V3H.reward([{ keep: 'peaceknot' }]);
        NPC._cur.turtle = '茶给你留着，回来喝。';
        Game.notify('获得「龟婆婆的平安结」', 'achievement');
        AudioManager.sfxAchievement?.();
        QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  supply() {
    const gs = Game.state, c = this.s; if (!c || c.stage !== 'quest' || c.prog.supply) return false;
    const inv = gs.inventory || (gs.inventory = {});
    const lackC = Math.max(0, CH10_CFG.supplyCoins - Math.floor(gs.coins)), lackB = Math.max(0, CH10_CFG.supplyBars - (inv.energy_bar || 0));
    if (lackC || lackB) { Game.notify(`远航物资还差：${[lackC && `${lackC} 金币`, lackB && `能量棒 ×${lackB}`].filter(Boolean).join('、')}`, 'warning'); return false; }
    gs.coins -= CH10_CFG.supplyCoins; inv.energy_bar -= CH10_CFG.supplyBars;
    c.prog.supply = true;
    AudioManager.sfxBuy?.();
    Game.notify('小鲸号装满了远航物资！准备好了就在「任务」里点「起航」', 'achievement');
    UIManager.updateHUD(); QuestCard.update(true); UIManager.refreshActive?.(); Game._requestAutosave?.();
    return true;
  },
  canSail() { const c = this.s; return !!(c && c.stage === 'quest' && c.prog.turtle && c.prog.supply && !c.prog.legend); },
  /** 起航: the voyage show, then the night fight at the icy edge of the legendary sea. */
  sail() {
    const c = this.s, gs = Game.state; if (!this.canSail() || StoryChapters.busy() || C910Show.open()) return false;
    const m = gs.clock ? gs.clock.minute : 0;
    if (m >= CH10_CFG.lateMinute) { Game.notify('太晚了，船长不让出海。睡一觉，明天傍晚再出发吧', 'warning'); return false; }
    UIManager.closePanel?.(true);
    c.tries = (c.tries || 0) + 1;
    Game._requestAutosave?.();
    C910Show.play('voyage', () => this.fight());
    return true;
  },
  fight() {
    const c = this.s, gs = Game.state; if (!c || !gs) return false;
    if (gs.clock && gs.clock.minute < CH10_CFG.minute) gs.clock.minute = CH10_CFG.minute; // the voyage took the day: night under the aurora
    if (gs.currentZone !== 'polar') c.prevZone = gs.currentZone;
    gs.currentZone = 'polar';
    Game._onTrip = true;
    gs.napUsedThisTrip = false;
    C910Aurora.on = true;
    const go = () => {
      if (!Game.state || !this.s || this.s.prog.legend) return false;
      C910Aurora.on = true;
      const ok = typeof BossFight !== 'undefined' && BossFight.force(CH10_CFG.legend, { frac: 0.9 });
      if (Game.fishing) Game.fishing._c910 = true;
      GameBus.emit('story:cinematic', 'legend-sea');
      return ok;
    };
    if (Game.scene === 'fishing') return go();
    Game.switchScene('fishing'); // the dock settles in first (geometry, ambient fish), then the giant bites
    setTimeout(() => { if (Game.scene === 'fishing') go(); }, 700);
    return true;
  },
  onLost() {
    const c = this.s; if (!c || c.stage !== 'quest') return;
    c.lost = (c.lost || 0) + 1; Game._requestAutosave?.();
    setTimeout(() => { if (this.s && !this.s.prog.legend) Game.notify('鲸歌鱼沉回了海里……歌声还在。它会再回来一次——再不行，就在「任务」里重新出航', 'info'); }, 4600);
  },
  onLegend(type) {
    const c = this.s; if (!c || c.stage !== 'quest' || type !== CH10_CFG.legend) return;
    c.prog.legend = true; c.stage = 'finale';
    Game._autosave?.();
    GameBus.emit('story:legend', type);
    this.resumeSoon();
  },
  resumeSoon(tries = 60) {
    setTimeout(() => { if (Game.state && this.s && this.s.stage === 'finale') { if (!this.resume() && tries > 0) this.resumeSoon(tries - 1); } }, 1200);
  },
  /** Finale sequence, resumable after a reload: show → talk → grandpa's last entry → end card → done. */
  resume() {
    const c = this.s; if (!c || c.stage !== 'finale') return false;
    if (StoryChapters.busy() || C910.modal() || !C910.calm()) return false;
    if (!c.cine) { C910Show.play('finale', () => { c.cine = true; Game._requestAutosave?.(); this.talk(); }); return true; }
    if (!c.talk) { this.talk(); return true; }
    if (!c.letter) { this.letter(); return true; }
    if (!c.end) { C910Show.play('end', () => { c.end = true; this.finish(); }); return true; }
    this.finish(); return true;
  },
  talk() {
    const c = this.s;
    StoryTalk.play([
      { who: 'stranger', text: '……它不走了。它在等。', mood: 'neutral' },
      { who: 'cat', text: '外公，你听见了吗？它在唱，我们在听。', mood: 'happy' },
      { who: 'stranger', text: '老海。三十年。我们俩谁都没钓到它——是你外孙，替我们回应了它。', mood: 'neutral' },
      { who: 'stranger', text: '你外公的日志，还剩最后一篇。他说，要在这片海上读。', mood: 'talk' },
    ], { kicker: '第十章 · 传说中的海域', left: 'stranger', ok: `${icon('codex', 18)}读外公的最后一篇日志`, onDone: () => { c.talk = true; Game._requestAutosave?.(); this.letter(); } });
  },
  letter() {
    const c = this.s, n = Game.state.player?.name || '团子';
    const card = UIManager.p5Modal(`
      <div class="lt-paper v3h-last-page c910-last">
        <div class="v3h-lp-kick">${icon('codex', 16)}外公的航海日志 · 最后一篇</div>
        <p class="lt-salute">亲爱的${_esc(n)}：</p>
        <p>如果你在传说中的海域读到这一篇，说明你已经听见它了。</p>
        <p>那条鱼唱了很多年。我年轻时想钓它，后来想见它，再后来，只想有人能回应它一声。</p>
        <p>大海从来不缺鱼，缺的是愿意慢慢听的人。你听见了，它就不孤单了——我也是。</p>
        <p>谢谢你替我把小鲸号开到了这里。替我拍拍老墨的肩膀，告诉船长，他的晕船药我一直放在第二个抽屉里。</p>
        <p><b>剩下的海，剩下的鱼，剩下的日子，都是你的了。</b></p>
        <p>回家记得把水族馆的灯打开。鱼儿们在等你。</p>
        <p class="lt-sign">—— 外公</p>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary lt-close">${icon('heart', 18)}合上日志</button></div>`, 'p5-letter v3h-letter-card c910-letter-card', {
      onClose: () => { c.letter = true; Game._requestAutosave?.(); setTimeout(() => this.resume(), 450); },
    });
    if (!card) return;
    card.querySelector('.lt-close').onclick = () => UIManager.p5CloseModal();
    AudioManager.stingDaySummary?.();
    GameBus.emit('story:letter', 'grandpa-last-entry');
  },
  finish() {
    const c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day();
    const gs = Game.state, st = StoryChapters.st();
    st.post = Object.assign(st.post || {}, { codex: true, since: st.post?.since || c.doneDay, legendSea: true });
    if (c.prevZone && gs.currentZone === 'polar' && gs.unlockedZones && !gs.unlockedZones.includes('polar')) gs.currentZone = c.prevZone;
    C910Aurora.on = false;
    const rw = V3H.reward(CH10_CFG.reward);
    C910.syncPool();
    const T = typeof V3HAch !== 'undefined' ? V3HAch.total() : Object.keys(FISH_TYPES).length;
    StoryChapters.banner('第十章 · 传说中的海域', '全部章节完成', `你回应了外公日志里的那首歌。故事告一段落，大海还在继续——把图鉴的 ${T} 种鱼收集齐吧！`,
      `${rw.html}<span>${icon('codex', 18)}新目标：${T} 种全收集</span>`);
    NPC._cur.captain = '你外公要是看见了，准得意得胡子都翘起来。';
    NPC._cur.stranger = '……以后夜里出海，叫上我。';
    NPC._cur.turtle = '回来啦。茶还热着。';
    NPC._cur.otter = '录音！录音！我要把鲸歌做成研究所的门铃！';
    QuestCard.update(true); Game._autosave?.();
    GameBus.emit('story:chapter', 10);
    if (typeof V3HAch !== 'undefined') setTimeout(() => V3HAch.check(), 1500);
  },
  guide() {
    const c = this.s; if (!c) return null;
    const g = c.stage, sc = Game.scene, H = Game.home;
    if (g === 'invited') {
      if (sc === 'home') return { who: 'cat', text: '船长和老墨在码头等我！', rect: H && H.targetRect('door'), key: 'c10-door' };
      if (sc === 'city') return { who: 'cat', text: '去码头（赏金猎人小屋）。', el: Story._el('.town-loc[data-loc="bounty"]'), key: 'c10-bounty' };
      if (['fishing', 'bounty', 'zones', 'dive'].includes(sc)) return null;
      return { who: 'cat', text: '去码头。', el: Story._tab('city'), key: 'c10-tab' };
    }
    if (g === 'quest' && !c.prog.turtle && sc === 'city') return { who: 'cat', text: '出发前，去水族市场和龟婆婆道别。', el: Story._el('.town-loc[data-loc="aqua"]'), key: 'c10-turtle' };
    return null;
  },
  info() {
    const c = this.s, g = this.stage();
    const base = { n: 10, kicker: '第十章 · 传说中的海域', title: '传说中的海域', who: 'captain' };
    if (g === 'done') return { ...base, status: 'done', doneDay: c.doneDay, objective: '你回应了那首歌。', pages: [...CH9_LOG_PAGES, CH10_LAST_ENTRY] };
    if (g === 'none') {
      const c9 = StoryChapters.st()?.ch9;
      return { ...base, status: c9 && c9.stage === 'done' ? 'waiting' : 'locked', objective: c9 && c9.stage === 'done' ? '明天早上，小鲸号就要出远门了……' : '完成第九章之后开启。' };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '船长和老墨在码头等你。去赏金猎人小屋。' };
    const gs = Game.state, inv = gs.inventory || {};
    const steps = CH10_STEPS.map(st => {
      const done = !!c.prog[st.id] || g === 'finale';
      const step = { id: st.id, icon: st.icon, label: st.label(c), done, note: done ? '' : (st.note ? st.note(c) : '') };
      if (st.id === 'supply' && !done) step.action = { label: '备货', fn: 'Chapter10.supply()', disabled: gs.coins < CH10_CFG.supplyCoins || (inv.energy_bar || 0) < CH10_CFG.supplyBars };
      if (st.id === 'legend' && !done) step.action = { label: c.tries ? '再次出航' : '起航', fn: 'Chapter10.sail()', disabled: !this.canSail() };
      return step;
    });
    if (g === 'finale') return { ...base, status: 'active', steps, pages: CH9_LOG_PAGES, objective: '它在船边唱歌……', who: 'stranger' };
    const next = steps.find(s => !s.done);
    return { ...base, status: 'active', steps, pages: CH9_LOG_PAGES, objective: next ? next.label : '……', who: this.canSail() ? 'stranger' : 'captain',
      tip: this.canSail() ? '它会翻滚、深潜、冲刺、跃出水面——别硬拉。它累了，自然会靠过来。' : NPC._pick(NPCS.captain.lines.ch10) };
  },
};

/* ==========================================================================
   AURORA over the icy dock while the chapter-10 fight runs (drawn right after FishingEnv's sky)
   ========================================================================== */
const C910Aurora = {
  on: false,
  draw(ctx, env, t) {
    const L = env.L; if (!L) return;
    const W = L.W, top = L.waterY * 0.78;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    const bands = [[160, 0.18, 1], [190, 0.3, 0.75], [275, 0.42, 0.6]];
    for (const [h, yf, w] of bands) {
      const y0 = top * yf;
      for (let x = -10; x <= W + 10; x += 9) {
        const y = y0 + Math.sin(x * 0.005 + t * 0.32 + yf * 9) * 22 + Math.sin(x * 0.013 - t * 0.5) * 8;
        const len = top * (0.32 + 0.2 * Math.sin(x * 0.011 + t * 0.7 + h)) * w;
        const a = (0.09 + 0.07 * Math.sin(x * 0.03 + t * 1.3 + h)) * w;
        const g = ctx.createLinearGradient(0, y, 0, y + len);
        g.addColorStop(0, `hsla(${h},90%,70%,0)`); g.addColorStop(0.25, `hsla(${h},90%,68%,${a.toFixed(3)})`); g.addColorStop(1, `hsla(${h},90%,62%,0)`);
        ctx.strokeStyle = g; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6, y + len); ctx.stroke();
      }
    }
    ctx.restore();
  },
};

/* ==========================================================================
   SHOWS — #c910-cine: 'song' (ch9), 'voyage' (ch10 intro), 'finale' (ch10 outro), 'end' (closing card)
   ========================================================================== */
const C910Show = {
  _el: null,
  open() { return !!(this._el && this._el.classList.contains('show')); },
  TEXT: {
    song: { kick: '第九章 · 极光之外', title: '鲸歌', ok: '继续听', lines: ['……你听。', '船板在唱，浮漂在唱，连心跳都跟着它。', '它在很远很远的北边。'] },
    voyage: { kick: '第十章 · 传说中的海域', title: '极光的尽头', ok: '放下外公的鱼钩', lines: ['过了极光，罗盘的指针轻轻转了半圈。', '海面亮了起来，像有人在水下点了一盏一盏的灯。', '外公，我们到了。'] },
    finale: { kick: '第十章 · 传说中的海域', title: '鲸歌鱼', ok: '一直听着它唱', lines: ['它没有游走。', '它绕着小鲸号，慢慢地唱完了那首歌。', '这一次，有人回应它了。'] },
  },
  play(mode, onDone) {
    let el = this._el || document.getElementById('c910-cine');
    if (!el) { el = document.createElement('div'); el.id = 'c910-cine'; el.setAttribute('role', 'dialog'); document.getElementById('game-shell').appendChild(el); }
    this._el = el;
    UIManager.closePanel?.(true);
    el.className = 'c910-' + mode;
    el.setAttribute('aria-label', mode === 'end' ? '终章' : this.TEXT[mode].title);
    if (mode === 'end') el.innerHTML = this.endHTML();
    else {
      const T = this.TEXT[mode];
      el.innerHTML = `<canvas class="cc-sea"></canvas>
        <div class="cc-lines">${T.lines.map((l, i) => `<p class="cc-l cc-l${i + 1}">${_esc(l)}</p>`).join('')}</div>
        <div class="cc-title"><small>${_esc(T.kick)}</small><b>${_esc(T.title)}</b></div>
        <button class="btn btn-primary cc-ok">${icon(mode === 'voyage' ? 'hook' : mode === 'song' ? 'heart' : 'sparkle', 18)}${_esc(T.ok)}</button>`;
    }
    void el.offsetWidth; el.classList.add('show');
    Clock.hold('c910');
    if (mode === 'end') { AudioManager.stingChapter?.(); this._loopEnd(); }
    else { AudioManager.stingRare?.(true); if (mode !== 'song') setTimeout(() => AudioManager.stingNewSpecies?.(), 2600); this._loop(mode); }
    const btn = el.querySelector('.cc-ok');
    btn.onclick = () => { el.classList.remove('show'); el.classList.add('hidden'); Clock.release('c910'); this._fish = null; onDone && onDone(); };
    GameBus.emit('story:cinematic', 'c910-' + mode);
  },
  close() { if (this._el) { this._el.classList.remove('show'); this._el.classList.add('hidden'); } Clock.release('c910'); },
  endHTML() {
    const cast = [['cat', '{name}', '水族馆馆长 · 回应了那首歌'], ['captain', '铁钩船长', '晕船药在第二个抽屉'], ['stranger', '鸬鹚老墨', '外公的老对手，也是老朋友'],
      ['turtle', '龟婆婆', '茶一直热着'], ['otter', '海獭博士', '鲸歌门铃发明人'], ['octopus', '章鱼店长', '能量棒半价'], ['shark', '鲨老板', '最好的对手']];
    const T = typeof V3HAch !== 'undefined' ? V3HAch.total() : Object.keys(FISH_TYPES).length, got = typeof V3HAch !== 'undefined' ? V3HAch.species(Game.state) : 0;
    return `<div class="cc-end-card">
      <div class="cc-end-scroll">
        <div class="cc-end-logo"><span>${icon('fish', 30)}</span><b>深海水族馆</b><small>传说中的海域 · 终章</small></div>
        <div class="cc-end-cast">${cast.map(([id, nm, role]) => `<div class="cc-end-row"><div class="cc-end-face" style="background:${Portraits.BG[id] || '#e9eef5'}">${id === 'cat' ? '<canvas class="cc-end-cat"></canvas>' : Portraits.svg(id, { size: 56, mood: 'happy' })}</div><div class="cc-end-who"><b>${_esc(_p9fmt(nm))}</b><small>${_esc(role)}</small></div></div>`).join('')}
          <div class="cc-end-row cc-end-gp"><div class="cc-end-face">${icon('boat', 28)}</div><div class="cc-end-who"><b>外公</b><small>他的歌，有人接着唱了</small></div></div></div>
        <p class="cc-end-quote">“${_esc(CH10_LAST_ENTRY.body)}”</p>
        <div class="cc-end-next">${icon('codex', 16)}<span>图鉴 ${got}/${T} 种。鲸歌鱼会在极光海域的夜里再来唱歌；格陵兰睡鲨、蓝枪鱼……还有很多鱼在等你。</span></div>
      </div>
      <button class="btn btn-primary cc-ok">${icon('fish', 18)}继续游玩</button></div>`;
  },
  _loopEnd() {
    const cv = this._el.querySelector('.cc-end-cat'); if (!cv) return;
    const loop = () => { if (!cv.isConnected || !this.open()) return; try { Portraits.cat(cv, 56, 'happy'); } catch (e) { return; } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  },
  /** The singing fish, drawn with the real Fish 2.0 model. */
  _model(ppu) {
    if (this._fish && Math.abs(this._fish.ppu - ppu) < 0.05) return this._fish.m;
    try {
      const id = CH10_CFG.legend, ph = fishToPhenotype({ id: 1, type: id, def: FISH_TYPES[id], genes: genomeForVariant(id, 'normal'), colorVariant: 'normal' });
      this._fish = { ppu, m: Fish2.build(ph, { ppu }) };
      return this._fish.m;
    } catch (e) { return null; }
  },
  _loop(mode) {
    const el = this._el, sea = el.querySelector('.cc-sea'), t0 = performance.now();
    const stars = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random() * 0.5, r: 0.5 + Math.random() * 1.4, p: Math.random() * 6 }));
    const glows = Array.from({ length: 40 }, () => ({ x: Math.random(), y: 0.62 + Math.random() * 0.38, p: Math.random() * 6, h: 150 + Math.random() * 90 }));
    const draw = () => {
      if (!sea.isConnected || !this.open()) return;
      const dpr = Math.min(2, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight, t = (performance.now() - t0) / 1000;
      if (sea.width !== Math.round(W * dpr) || sea.height !== Math.round(H * dpr)) { sea.width = Math.round(W * dpr); sea.height = Math.round(H * dpr); }
      const g = sea.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const hz = H * (mode === 'finale' ? 0.46 : 0.58);
      // sky
      const sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, '#040a1e'); sk.addColorStop(0.6, '#0c1f44'); sk.addColorStop(1, '#1d3a62');
      g.fillStyle = sk; g.fillRect(0, 0, W, hz);
      for (const s of stars) { g.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(t * 0.8 + s.p)); g.fillStyle = '#e8f4ff'; g.beginPath(); g.arc(s.x * W, s.y * hz, s.r, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      // aurora curtains
      g.save(); g.globalCompositeOperation = 'lighter';
      const amp = mode === 'song' ? 0.7 : 1;
      for (const [h, yf, w] of [[158, 0.12, 1], [185, 0.24, 0.8], [280, 0.34, 0.65]]) {
        for (let x = -10; x <= W + 10; x += 7) {
          const y = hz * yf + Math.sin(x * 0.004 + t * 0.3 + yf * 7) * hz * 0.08 + Math.sin(x * 0.012 - t * 0.45) * 8;
          const len = hz * (0.3 + 0.18 * Math.sin(x * 0.01 + t * 0.6 + h)) * w;
          const a = (0.06 + 0.06 * Math.sin(x * 0.025 + t * 1.2 + h)) * w * amp;
          const gr = g.createLinearGradient(0, y, 0, y + len);
          gr.addColorStop(0, `hsla(${h},90%,70%,0)`); gr.addColorStop(0.2, `hsla(${h},90%,68%,${a.toFixed(3)})`); gr.addColorStop(1, `hsla(${h},90%,60%,0)`);
          g.strokeStyle = gr; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + len); g.stroke();
        }
      }
      g.restore();
      // sea
      const sw = g.createLinearGradient(0, hz, 0, H); sw.addColorStop(0, '#16405e'); sw.addColorStop(0.35, '#0a2440'); sw.addColorStop(1, '#030c1c');
      g.fillStyle = sw; g.fillRect(0, hz, W, H - hz);
      // aurora reflected on the swell
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const y = hz + 4 + i * i * 0.9, x = (i * 97 + t * 14) % (W + 200) - 100;
        g.fillStyle = `hsla(${160 + (i % 3) * 40},80%,65%,${(0.1 - i * 0.003).toFixed(3)})`; g.fillRect(x, y, 60 + i * 5, 1.4);
      }
      // the sea lights up (voyage / finale): bioluminescent sparks under the surface
      if (mode !== 'song') for (const L of glows) {
        const a = (0.2 + 0.5 * Math.max(0, Math.sin(t * 1.4 + L.p))) * Math.min(1, t / 2.5), x = L.x * W, y = L.y * H, r = 7 + 5 * Math.sin(t + L.p);
        const gl = g.createRadialGradient(x, y, 0, x, y, r); gl.addColorStop(0, `hsla(${L.h},90%,72%,${a.toFixed(3)})`); gl.addColorStop(1, `hsla(${L.h},90%,60%,0)`);
        g.fillStyle = gl; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.restore();
      // song rings rising from the deep
      if (mode !== 'voyage') {
        g.save(); g.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          const u = ((t * 0.28 + i / 4) % 1), cx = W * (mode === 'song' ? 0.62 : 0.5), cy = mode === 'song' ? H * 0.95 : H * 0.72;
          g.strokeStyle = `rgba(160,240,220,${((1 - u) * 0.45).toFixed(3)})`; g.beginPath(); g.ellipse(cx, cy, 30 + u * W * 0.45, (30 + u * W * 0.45) * 0.22, 0, Math.PI, Math.PI * 2); g.stroke();
        }
        g.restore();
      }
      // the boat (小鲸号) on the horizon line, with 老墨's little boat behind
      const by = hz + 2 + Math.sin(t * 1.1) * 2.5, bx = mode === 'voyage' ? W * (0.12 + Math.min(0.4, t * 0.05)) : W * (mode === 'song' ? 0.3 : 0.22), bs = Math.max(0.8, Math.min(1.6, W / 700));
      this._boat(g, bx, by, bs, '#3a6fa8', true);
      this._boat(g, bx - 90 * bs, by - 3, bs * 0.62, '#6b4f3a', false);
      // the fish (finale: circling up beside the boat; voyage: a vast shadow passing under)
      if (mode !== 'song') {
        const ppu = Math.max(0.6, Math.min(2.2, W / 520)), m = this._model(ppu);
        if (m) {
          const rise = Math.min(1, t / 4.5);
          const fx = mode === 'finale' ? W * (0.18 + 0.5 * rise) + Math.sin(t * 0.4) * 20 : W * 1.1 - ((t * 38) % (W * 1.6)), fy = mode === 'finale' ? H * (0.92 - 0.2 * rise) : H * 0.83;
          g.save();
          if (mode === 'voyage') { g.globalAlpha = 0.35; g.filter = 'brightness(0.4)'; }
          else { // its own glow
            g.globalCompositeOperation = 'lighter';
            const R = W * 0.35, hl = g.createRadialGradient(fx, fy, 0, fx, fy, R); hl.addColorStop(0, `rgba(120,240,210,${(0.18 * rise).toFixed(3)})`); hl.addColorStop(1, 'rgba(120,240,210,0)');
            g.fillStyle = hl; g.fillRect(fx - R, fy - R, R * 2, R * 2); g.globalCompositeOperation = 'source-over';
          }
          try { Fish2.draw(g, m, fx, fy, { t, facing: mode === 'finale' ? 1 : -1, scale: ppu, swim: 0.6, halo: true }); } catch (e) { /* the fish is optional */ }
          g.restore();
        }
      }
      // music notes drifting up (song / finale)
      if (mode !== 'voyage') {
        g.save(); g.fillStyle = 'rgba(220,250,240,0.8)'; g.font = `600 ${Math.round(16 + W * 0.01)}px serif`;
        for (let i = 0; i < 6; i++) { const u = (t * 0.12 + i / 6) % 1; g.globalAlpha = Math.sin(u * Math.PI) * 0.8; g.fillText(i % 2 ? '♪' : '♫', W * (0.3 + 0.08 * i) + Math.sin(t + i) * 14, H * (0.9 - 0.55 * u)); }
        g.restore();
      }
      if (t < 1.2) { g.fillStyle = `rgba(0,0,0,${(1 - t / 1.2).toFixed(3)})`; g.fillRect(0, 0, W, H); }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  },
  _boat(g, x, y, s, col, lamp) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = '#0b1424'; g.beginPath(); g.moveTo(-40, -8); g.lineTo(42, -8); g.quadraticCurveTo(38, 6, 28, 8); g.lineTo(-32, 8); g.quadraticCurveTo(-40, 2, -40, -8); g.fill();
    g.fillStyle = col; g.fillRect(-36, -10, 74, 3);
    g.fillStyle = '#0b1424'; g.fillRect(-6, -30, 22, 22); g.fillRect(-2, -54, 2.4, 26);
    if (lamp) { g.globalCompositeOperation = 'lighter'; const gl = g.createRadialGradient(0, -54, 0, 0, -54, 22); gl.addColorStop(0, 'rgba(255,214,130,0.7)'); gl.addColorStop(1, 'rgba(255,214,130,0)'); g.fillStyle = gl; g.fillRect(-22, -76, 44, 44); }
    g.restore();
  },
};

/* ==========================================================================
   ACHIEVEMENTS (V3HAch) — 80 种全收集 is V3HAch's own 「博物馆馆长」 (total() counts FISH_TYPES)
   ========================================================================== */
const C910_ROUTE_FISH = () => Object.keys(FISH_INFO).map(Number).filter(id => id > 60 && id !== CH10_CFG.legend && FISH_INFO[id].routes && FISH_TYPES[id]);
if (typeof V3HAch !== 'undefined') {
  const origDefs = V3HAch.defs;
  V3HAch.defs = function () {
    const list = origDefs.call(this), c = (cur, max) => [Math.min(cur, max), max];
    const extra = [
      { id: 'v4c_codex_60', group: 'codex', name: '画册过半又过半', desc: '图鉴收录 60 种鱼', pearls: 4, prog: gs => c(this.species(gs), 60) },
      { id: 'v4c_routes', group: 'codex', name: '三条航线的客人', desc: '收集远航航线上的全部招牌鱼（珊瑚环礁 · 火山海沟 · 极光海域）', pearls: 6, prog: gs => { const L = C910_ROUTE_FISH(); return c(L.filter(id => gs.collection[id]).length, L.length); } },
      { id: 'v4c_sleeper', group: 'codex', name: '四百岁的邻居', desc: '钓到格陵兰睡鲨', pearls: 3, prog: gs => c(gs.collection[79] ? 1 : 0, 1) },
      { id: 'v4c_whalesong', group: 'codex', name: '海之歌者', desc: '钓到传说中的鲸歌鱼', pearls: 5, prog: gs => c(gs.collection[CH10_CFG.legend] ? 1 : 0, 1) },
      { id: 'v4c_ch9', group: 'sea', name: '极光之外', desc: '完成第九章，听见外公日志里的「鲸歌」', pearls: 3, prog: () => c(this.ch(9) ? 1 : 0, 1) },
      { id: 'v4c_ch10', group: 'sea', name: '回应', desc: '完成第十章「传说中的海域」', pearls: 8, prog: () => c(this.ch(10) ? 1 : 0, 1) },
    ];
    const at = list.findIndex(d => d.id === 'v3_codex_all');
    list.splice(at >= 0 ? at : list.length, 0, extra[0]);
    return list.concat(extra.slice(1));
  };
}

/* ==========================================================================
   HOOKS
   ========================================================================== */
(() => {
  const SC = StoryChapters;
  const busy0 = SC.busy;
  SC.busy = function () { return busy0.call(this) || C910Show.open(); };
  const ctx0 = SC.npcContext;
  SC.npcContext = function () { if (Chapter10.active()) return 10; if (Chapter9.active()) return 9; return ctx0.call(this); };
  const check0 = SC.check;
  SC.check = function () {
    const r = check0.apply(this, arguments);
    const gs = Game.state; if (!gs || !gs.story || Game._sleeping) return r;
    try { Chapter9.maybeStart(); Chapter10.maybeStart(); } catch (e) { console.warn('ch9/10 start', e); }
    return r;
  };
  const scene0 = SC.onScene;
  SC.onScene = function (sc) {
    const r = scene0.apply(this, arguments);
    if (!Game.state || this.busy()) return r;
    setTimeout(() => {
      if (Game.scene !== sc || this.busy() || Game._sleeping) return;
      if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return;
      try { Chapter9.onScene(sc); if (!this.busy()) Chapter10.onScene(sc); } catch (e) { console.warn('ch9/10 scene', e); }
    }, 900); // after the chapter 3–8 scenes (650 ms) had their turn
    return r;
  };
  const guide0 = SC.guide;
  SC.guide = function () {
    if (this.modalOpen() || !Game.state) return null;
    return Chapter10.guide() || Chapter9.guide() || guide0.apply(this, arguments);
  };
  const resume0 = SC.resume;
  SC.resume = function () { const r = resume0.apply(this, arguments); try { Chapter10.resume(); } catch (e) { /* later */ } return r; };
  const tick0 = SC.tick;
  SC.tick = function () {
    const r = tick0.apply(this, arguments);
    if (!Game.state || !Game.state.story) return r;
    if (Chapter10.stage() === 'finale' && !Chapter10._resumeT) { Chapter10._resumeT = true; setTimeout(() => { Chapter10._resumeT = false; Chapter10.resume(); }, 1500); }
    const dot = document.getElementById('hud-quest-dot');
    if (dot && !dot.textContent && !Story.active() && (['invited', 'ready'].includes(Chapter9.stage()) || Chapter10.stage() === 'invited')) dot.textContent = '!';
    return r;
  };
  // quest card + quest log
  const cur0 = QuestCard.current;
  QuestCard.current = function () {
    if (typeof Story !== 'undefined' && Story.active()) return null;
    for (const ch of [Chapter10, Chapter9]) { const i = ch.info(); if (i && i.status === 'active') return i; }
    return cur0.apply(this, arguments);
  };
  const info0 = QuestLog.info;
  QuestLog.info = function (n) { if (n === 9) return Chapter9.info(); if (n === 10) return Chapter10.info(); return info0.apply(this, arguments); };
  // after chapter 8, while chapter 9 still waits for the 极光海域 route, the post-game card stays on top
  // and carries the route as its first step
  const qcur0 = QuestLog.current;
  QuestLog.current = function (list = this.all()) {
    const st = Game.state?.story;
    if (st && st.post && !st.ch9) return list.find(i => i.status === 'active') || list.find(i => i.status === 'waiting') || null;
    return qcur0.call(this, list);
  };
  const post0 = QuestLog.post;
  QuestLog.post = function () {
    const p = post0.apply(this, arguments); if (!p) return p;
    const st = Game.state?.story;
    if (st && !st.ch9 && st.ch8?.stage === 'done' && !C910.auroraOpen()) {
      p.steps = [{ icon: 'boat', label: '第九章「极光之外」：开通「极光海域」航线', done: false, note: '在船坞升级小鲸号、跑远航，图鉴也要收录够多的鱼' }, ...(p.steps || [])];
    }
    return p;
  };

  // catches: chapter 9 aurora steps, the chapter-10 legend
  GameBus.on('catch', (fish, info) => {
    try {
      if (!fish || !Game.state) return;
      Chapter9.onCatch(fish, info);
      if (fish.type === CH10_CFG.legend) Chapter10.onLegend(fish.type);
    } catch (e) { console.warn('ch9/10 catch', e); }
  });
  GameBus.on('voyage:unlock', () => setTimeout(() => { try { SC.check(); } catch (e) { /* */ } }, 300));
  GameBus.on('scene', s => { if (s !== 'fishing') { C910Aurora.on = false; if (Game.fishing) Game.fishing._c910 = false; } });

  // 巨物战: a lost legend fight tells the story what happened
  if (typeof BossFight !== 'undefined') {
    const lost0 = BossFight.onLost;
    BossFight.onLost = function (sc, fight, res, f) {
      const r = lost0.apply(this, arguments);
      try { if (f && f.type === CH10_CFG.legend && Chapter10.s && Chapter10.s.stage === 'quest') Chapter10.onLost(); } catch (e) { /* */ }
      return r;
    };
  }
  // the aurora sky over the chapter-10 fight
  if (typeof FishingEnv !== 'undefined') {
    const back0 = FishingEnv.prototype.drawBack;
    FishingEnv.prototype.drawBack = function (ctx, t, dt) {
      const r = back0.apply(this, arguments);
      if (C910Aurora.on && Game.scene === 'fishing') { try { C910Aurora.draw(ctx, this, t); } catch (e) { C910Aurora.on = false; } }
      return r;
    };
  }
  // overlays + the legend pool follow the loaded save
  const start0 = Game._startGame;
  Game._startGame = function (...a) {
    const r = start0.apply(this, a);
    C910Show.close(); C910Aurora.on = false;
    C910.syncPool();
    return r;
  };
  const new0 = Game.newGame;
  if (new0) Game.newGame = function (...a) { const r = new0.apply(this, a); C910Show.close(); C910Aurora.on = false; C910.syncPool(); return r; };
})();
