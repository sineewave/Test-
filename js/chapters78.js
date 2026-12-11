'use strict';
// AquaWorld — 第七章「外公的航海日志」· 第八章「深海之光」（V3-H）
/* ==========================================================================
   CHAPTERS 7 & 8 — the glowing fish of grandpa's logbook
   State (gs.story, persisted by phase 5):
     gs.story.ch7 = { stage, day, prog:{…}, n:{ night, voyage }, named, doneDay }
         stage: 'invited' (the captain found grandpa's logbook in 小鲸号) → 'quest' → 'ready' → 'done'
     gs.story.ch8 = { stage, day, prog:{…}, tries, legend, cine, letter, doneDay }
         stage: 'invited' (the otter decoded the logbook) → 'quest' → 'finale' (the glowing fish was
                caught or photographed; cinematic → 老墨 → grandpa's last half page) → 'done'
   Objectives are data (CH7_STEPS / CH8_STEPS) checked softly against whatever exists:
     - the voyage zone is 'offshore' (远洋渔场, V3-E trolling) when it exists, else 'ocean';
     - night is GameEvents.isNight() when V3-G is merged, else the clock (19:00–02:00);
     - catches come from GameBus 'catch' (any fishing mode), photos from 'dive:photo';
     - diary pages from gs.story.dive.frags (dive mode), auto-done when the dive mode is missing.
   Rewards go through V3H.reward (js/v3h_home.js). The chapter hub (StoryChapters, js/chapters.js)
   calls Chapter7 / Chapter8 when they exist; the quest log reads their info().
   ========================================================================== */
const CH7_CFG = {
  supplyCoins: 1200, supplyBars: 3, night: 3, voyage: 3,
  reward: [{ coins: 1500 }, { pearls: 8 }, { item: 'deco_lighthouse' }, { keep: 'logbook' }],
};
const CH8_CFG = {
  pages: 3, legend: [58, 59], pity: 6,
  reward: [{ coins: 3000 }, { pearls: 20 }, { item: 'deco_glowfish' }, { keep: 'oarfish' }],
};
const CH7_LOG_PAGES = [
  { title: '航海日志 · 三月', body: '又在远洋的夜里看见了那道光。银白色，一条线似的从海底往上爬。老墨也看见了，他的船就在我右舷，我们谁都没出声。' },
  { title: '航海日志 · 七月', body: '没有太阳的时候，它才上来。它喜欢小灯——灯笼鱼一亮，它就跟着亮。我试过把船灯全关了，只留一只浮漂。差一点。' },
  { title: '航海日志 · 最后几页', body: '我老了，追不动了。等我那小外孙长大，替我去看看吧。日志的最后一页，我想写「深海之光」——等真看见了，再写完。' },
];
const CH8_HALF_PAGE = { title: '最后一页（续）', body: '深海里的光，不是用来抓的。它是在告诉我们：再黑的地方，也有东西在发光。' };

/* ---------- soft checks ---------- */
const V3HStory = {
  night() {
    if (typeof GameEvents !== 'undefined' && typeof GameEvents.isNight === 'function') { try { return !!GameEvents.isNight(); } catch (e) { /* fall back */ } }
    const m = Clock.state().minute; return m >= 1140 || m < CLOCK_DAY_START;
  },
  hasZone(id) { return typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.some(z => z.id === id); },
  voyageZone() { return this.hasZone('offshore') ? 'offshore' : 'ocean'; },
  zoneName(id) { return (typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(z => z.id === id)?.name) || ({ offshore: '远洋渔场', ocean: '开放海洋', deep: '深海' })[id] || id; },
  zoneOf(fish, info) { return (info && info.zone) || (fish && fish.zone) || Game.state?.currentZone || ''; },
  unlock(ids) {
    const gs = Game.state, fresh = [];
    for (const id of ids) if (this.hasZone(id) && !gs.unlockedZones.includes(id)) { gs.unlockedZones.push(id); fresh.push(this.zoneName(id)); }
    if (fresh.length && Game.scene === 'zones') try { UIManager._refreshZoneView(gs); } catch (e) { /* chart redraws later */ }
    return fresh;
  },
  rank(fish) { const r = fish?.def?.rarity || FISH_TYPES[fish?.type]?.rarity; return ({ common: 0, uncommon: 1, rare: 2, legendary: 3 })[r] || 0; },
  pages() { return ((Game.state?.story?.dive?.frags) || []).length; },
  /** Run a dialogue now, or as soon as nothing else is on screen (catch splash, modals). */
  later(fn, ms = 1800, tries = 12) {
    setTimeout(() => {
      if (!Game.state) return;
      if (StoryChapters.modalOpen() && tries > 0) return this.later(fn, 1200, tries - 1);
      fn();
    }, ms);
  },
};

/* ==========================================================================
   CHAPTER 7 「外公的航海日志」
   Trigger: the morning after chapter 6 is done (old saves that finished chapter 6 start on load).
   ========================================================================== */
const CH7_STEPS = [
  { id: 'log', icon: 'codex', label: () => '翻开外公的航海日志' },
  { id: 'turtle', icon: 'market', label: () => '向龟婆婆打听「会发光的大鱼」', note: () => '去水族市场找龟婆婆' },
  { id: 'night', icon: 'night', label: () => '夜钓：19:00 以后钓到鱼', max: () => CH7_CFG.night, cur: c => c.n.night, note: () => '日志：「没有太阳的时候，它才上来。」' },
  { id: 'supply', icon: 'boat', label: () => '为小鲸号备好远航物资', note: () => `${CH7_CFG.supplyCoins} 金币 + 能量棒 ×${CH7_CFG.supplyBars}（商场有卖）` },
  { id: 'voyage', icon: 'wave', label: () => `远航：在${V3HStory.zoneName(V3HStory.voyageZone())}钓到鱼`, max: () => CH7_CFG.voyage, cur: c => c.n.voyage, note: () => '备好物资后解锁航线' },
  { id: 'rival', icon: 'fishing', label: () => '抢在神秘渔夫之前钓到一条远洋大鱼', note: c => c.prog.met ? '稀有或传说的鱼都算' : '远航时会遇见他' },
];
const Chapter7 = {
  get s() {
    const c = StoryChapters.st()?.ch7; if (!c) return null;
    if (!c.prog || typeof c.prog !== 'object') c.prog = {};
    if (!c.n || typeof c.n !== 'object') c.n = { night: 0, voyage: 0 };
    return c;
  },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'quest' || g === 'ready'; },
  done() { return this.stage() === 'done'; },
  maybeStart() {
    const st = StoryChapters.st(); if (!st || st.ch7) return false;
    const c6 = st.ch6;
    if (!c6 || c6.stage !== 'done' || !(c6.doneDay < StoryChapters.day())) return false;
    st.ch7 = { stage: 'invited', day: StoryChapters.day(), prog: {}, n: { night: 0, voyage: 0 } };
    setTimeout(() => Game.notify('船长托海鸥捎来口信：「小鲸号的船舱里，有你外公留下的东西。来码头！」', 'achievement'), 700);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 7);
    return true;
  },
  onScene(sc) {
    const c = this.s; if (!c) return;
    const g = c.stage;
    if (g === 'invited' && (sc === 'bounty' || sc === 'zones')) return this.intro();
    if (g === 'quest' && !c.prog.turtle && sc === 'aqua') return this.turtle();
    if (g === 'quest' && c.prog.supply && !c.prog.met && this._onVoyage(sc)) return this.meet();
    if (g === 'ready' && (sc === 'bounty' || sc === 'zones')) return this.report();
  },
  _onVoyage(sc) { return sc !== 'zones' && sc !== 'home' && sc !== 'city' && /fish|troll|offshore/.test(sc) && Game.state.currentZone === V3HStory.voyageZone(); },

  /* ---------- scenes ---------- */
  intro() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    StoryTalk.play([
      { who: 'captain', text: '小猫，你来了。有样东西，我憋了好几天才决定给你。', mood: 'neutral' },
      { who: 'captain', text: '你外公在信里说，小鲸号的船舱里刻了你的名字。真刻了，就在舵轮底下。' },
      { who: 'captain', text: '名字旁边有块松动的木板。木板后面，藏着这个。' },
      { who: 'cat', text: '这是……外公的航海日志！', mood: 'happy' },
      { who: 'captain', text: '最后几页，写的全是同一件事——「会发光的大鱼」。' },
      { who: 'captain', text: '「没有太阳的时候，它从很深很深的地方上来，像一条银色的路。」' },
      { who: 'captain', text: '你外公追了它三十年。每次回港，都说「差一点」。', mood: 'neutral' },
      { who: 'cat', text: '外公没看到的鱼……我想替他去看看。', mood: 'neutral' },
      { who: 'captain', text: '哼，就知道你会这么说。远洋可不是浅滩。先去问问龟婆婆——你外公讲这条鱼，她听得比我多。', mood: 'happy' },
    ], {
      kicker: '第七章 · 外公的航海日志', left: 'captain', ok: `${icon('codex', 18)}翻开航海日志`,
      onDone: () => {
        c.stage = 'quest'; c.prog.log = true;
        NPC._cur.captain = '日志收好了？先去水族市场找龟婆婆，再备好远航的物资。';
        Game.notify('获得「外公的航海日志」（在「任务」里可以重读）', 'achievement');
        AudioManager.sfxAchievement?.();
        this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  turtle() {
    const c = this.s; if (!c || c.prog.turtle) return;
    StoryTalk.play([
      { who: 'turtle', text: '会发光的大鱼？……你外公的航海日志，到你手上了啊。', mood: 'neutral' },
      { who: 'turtle', text: '他每次说起它，眼睛都亮亮的。说它银白银白的，头顶一撮红冠，长得像一条丝带。' },
      { who: 'cat', text: '像丝带一样的鱼？', mood: 'neutral' },
      { who: 'turtle', text: '老渔民管它叫「海龙王」。说它只在没有太阳的时候出来，跟着海里的小灯走。' },
      { who: 'turtle', text: '还有件事……你外公出海，总会遇见一个戴斗笠的渔夫。两个人谁也不理谁，却总在同一片海。' },
      { who: 'turtle', text: '孩子，夜里的海和白天不一样。先在近处夜钓几回，摸摸它的脾气。', mood: 'happy' },
    ], {
      kicker: '第七章 · 外公的航海日志', left: 'turtle', ok: `${icon('night', 18)}记下线索`,
      onDone: () => {
        c.prog.turtle = true;
        NPC._cur.turtle = '夜里出海，记得多带件衣服。';
        Game.notify('线索：「它只在没有太阳的时候出来」——去夜钓吧（19:00 以后）', 'achievement');
        this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  /** 备货: coins + energy bars → the voyage route opens. */
  supply() {
    const gs = Game.state, c = this.s; if (!c || c.stage !== 'quest' || c.prog.supply) return false;
    const inv = gs.inventory || (gs.inventory = {});
    const lackC = Math.max(0, CH7_CFG.supplyCoins - Math.floor(gs.coins)), lackB = Math.max(0, CH7_CFG.supplyBars - (inv.energy_bar || 0));
    if (lackC || lackB) { Game.notify(`远航物资还差：${[lackC && `${lackC} 金币`, lackB && `能量棒 ×${lackB}`].filter(Boolean).join('、')}`, 'warning'); return false; }
    gs.coins -= CH7_CFG.supplyCoins; inv.energy_bar -= CH7_CFG.supplyBars;
    c.prog.supply = true;
    const vz = V3HStory.voyageZone(), fresh = V3HStory.unlock([vz, 'ocean']);
    AudioManager.sfxBuy?.();
    Game.notify(`小鲸号装满了物资！${fresh.length ? `航线「${fresh.join('、')}」已解锁。` : ''}去码头选「${V3HStory.zoneName(vz)}」出海吧`, 'achievement');
    UIManager.updateHUD(); this.evalSteps(); QuestCard.update(true); UIManager.refreshActive?.(); Game._requestAutosave?.();
    return true;
  },
  meet() {
    const c = this.s; if (!c || c.prog.met || StoryChapters.busy()) return;
    StoryTalk.play([
      { who: 'cat', text: '（隔壁那条小船上，坐着一个戴斗笠的渔夫。）', mood: 'neutral' },
      { who: 'stranger', text: '……小鲸号。好久没见这条船了。', mood: 'neutral' },
      { who: 'cat', text: '您认识外公的船？', mood: 'neutral' },
      { who: 'stranger', text: '认识船，不认识你。' },
      { who: 'stranger', text: '你也在找那条鱼吧。劝你别找了。三十年，我连它一片鳞都没摸到。', mood: 'talk' },
      { who: 'cat', text: '我不会放弃的！外公也从来没放弃过！', mood: 'happy' },
      { who: 'stranger', text: '……那就比比看。今天先比个小的：谁先钓上一条像样的大鱼。', mood: 'talk' },
    ], {
      kicker: '第七章 · 外公的航海日志', left: 'stranger', ok: `${icon('fishing', 18)}接受挑战`,
      onDone: () => { c.prog.met = true; Game.notify('和神秘渔夫比赛：先钓到一条稀有以上的远洋大鱼！', 'achievement'); QuestCard.update(true); Game._requestAutosave?.(); },
    });
  },
  rivalWon() {
    StoryTalk.play([
      { who: 'stranger', text: '……好手法。', mood: 'neutral' },
      { who: 'stranger', text: '收竿的时候，手腕往里扣半寸。跟他一个样。' },
      { who: 'cat', text: '跟谁一个样？', mood: 'neutral' },
      { who: 'stranger', text: '没什么。天黑前回港吧，小猫。', mood: 'neutral' },
      { who: 'cat', text: '（斗笠渔夫的船，悄悄驶进了雾里。）', mood: 'neutral' },
    ], { kicker: '第七章 · 外公的航海日志', left: 'stranger', ok: '目送他离开' });
  },
  report() {
    const c = this.s; if (!c || c.stage !== 'ready') return;
    StoryTalk.play([
      { who: 'cat', text: '船长！我在远洋遇见一个戴斗笠的渔夫，他认识小鲸号！', mood: 'happy' },
      { who: 'captain', text: '戴斗笠……钓鱼不出声……收竿时手腕往里扣？', mood: 'neutral' },
      { who: 'captain', text: '……老墨。鸬鹚老墨！那家伙居然还在海上！', mood: 'talk' },
      { who: 'captain', text: '他是你外公的老对手。两个人为了那条会发光的大鱼，较了一辈子劲。' },
      { who: 'captain', text: '那场大风暴之后，老墨就再没回过镇子。' },
      { who: 'cat', text: '那他为什么……还一个人在找？', mood: 'neutral' },
      { who: 'captain', text: '谁知道呢。也许他手里，有你外公没写完的东西。', mood: 'neutral' },
      { who: 'captain', text: '日志最后一页写着四个字：「深海之光」。去问问海獭那小子，他准能解出来。', mood: 'happy' },
    ], { kicker: '第七章 · 外公的航海日志', left: 'captain', ok: `${icon('star', 18)}第七章 完成`, onDone: () => this.complete() });
  },
  complete() {
    const c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day(); c.named = true;
    const rw = V3H.reward(CH7_CFG.reward);
    StoryChapters.banner('第七章 · 外公的航海日志', '第七章 完成', '神秘渔夫是外公的老对手「鸬鹚老墨」。日志的最后一页，写着「深海之光」……', rw.html);
    NPC._cur.captain = '老墨那家伙……下次见了，替我问声好。';
    QuestCard.update(true); Game._autosave?.();
    GameBus.emit('story:chapter', 7);
  },

  /* ---------- progress ---------- */
  onCatch(fish, info) {
    const c = this.s; if (!c || c.stage !== 'quest' || !fish) return;
    let changed = false;
    if (!c.prog.night && c.prog.log && V3HStory.night()) {
      c.n.night = Math.min(CH7_CFG.night, (c.n.night || 0) + 1); changed = true;
      if (c.n.night >= CH7_CFG.night) { c.prog.night = true; Game.notify('日志线索：夜里的海，鱼会往上浮。你摸到它的脾气了！', 'achievement'); }
    }
    const onVoyage = V3HStory.zoneOf(fish, info) === V3HStory.voyageZone() && c.prog.supply;
    if (onVoyage) {
      if (!c.prog.voyage) { c.n.voyage = Math.min(CH7_CFG.voyage, (c.n.voyage || 0) + 1); changed = true; if (c.n.voyage >= CH7_CFG.voyage) c.prog.voyage = true; }
      if (!c.prog.met) V3HStory.later(() => { if (Game.state && !this.s.prog.met) this.meet(); }, 2600);
      else if (!c.prog.rival && V3HStory.rank(fish) >= 2) {
        c.prog.rival = true; changed = true;
        Game.notify('你比神秘渔夫先钓到了大鱼！', 'achievement');
        V3HStory.later(() => this.rivalWon(), 2600);
      }
    }
    if (changed) { this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.(); }
  },
  evalSteps() {
    const c = this.s; if (!c || c.stage !== 'quest') return;
    if (CH7_STEPS.every(st => c.prog[st.id])) {
      c.stage = 'ready';
      setTimeout(() => Game.notify('远航归来！回码头，把见闻告诉船长吧', 'achievement'), 900);
      AudioManager.sfxAchievement?.();
      if (['bounty', 'zones'].includes(Game.scene)) V3HStory.later(() => this.onScene(Game.scene), 1400);
    }
  },
  guide() {
    const c = this.s; if (!c) return null;
    const g = c.stage, sc = Game.scene, H = Game.home;
    if (g === 'invited' || g === 'ready') {
      if (sc === 'home') return { who: 'cat', text: g === 'invited' ? '船长说小鲸号里有外公留下的东西！去码头吧。' : '远航回来了，去码头找船长！', rect: H && H.targetRect('door'), key: 'c7-door-' + g };
      if (sc === 'city') return { who: 'cat', text: '船长在赏金猎人小屋。', el: Story._el('.town-loc[data-loc="bounty"]'), key: 'c7-bounty-' + g };
      if (['fishing', 'bounty', 'zones', 'dive'].includes(sc)) return null;
      return { who: 'cat', text: '去码头找船长。', el: Story._tab('city'), key: 'c7-tab-' + g };
    }
    if (g === 'quest') {
      if (!c.prog.turtle && sc === 'city') return { who: 'cat', text: '去水族市场，问问龟婆婆「会发光的大鱼」！', el: Story._el('.town-loc[data-loc="aqua"]'), key: 'c7-turtle' };
      if (c.prog.supply && !c.prog.met && sc === 'zones') return { who: 'captain', text: `物资齐了！选「${V3HStory.zoneName(V3HStory.voyageZone())}」出海。`, el: Story._el(`.chart-zone[data-zone="${V3HStory.voyageZone()}"]`), key: 'c7-voyage' };
    }
    return null;
  },
  info() {
    const c = this.s, g = this.stage();
    const base = { n: 7, kicker: '第七章 · 外公的航海日志', title: '会发光的大鱼', who: 'captain' };
    if (g === 'done') return { ...base, status: 'done', doneDay: c.doneDay, objective: '神秘渔夫是外公的老对手「鸬鹚老墨」。', pages: CH7_LOG_PAGES };
    if (g === 'none') {
      const c6 = StoryChapters.st()?.ch6;
      return { ...base, status: c6 && c6.stage === 'done' ? 'waiting' : 'locked', title: '外公的航海日志', objective: c6 && c6.stage === 'done' ? '明天早上，船长会有消息……' : '完成第六章之后开启。' };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '船长在小鲸号的船舱里找到了外公的东西。去码头（赏金猎人小屋）。' };
    const gs = Game.state, inv = gs.inventory || {};
    const steps = CH7_STEPS.map(st => {
      const max = st.max ? st.max() : 0, done = !!c.prog[st.id];
      const step = { id: st.id, icon: st.icon, label: st.label(c), done, note: done ? '' : (st.note ? st.note(c) : '') };
      if (max) { step.max = max; step.cur = done ? max : Math.min(max, st.cur(c) || 0); }
      if (st.id === 'supply' && !done) step.action = { label: '备货', fn: 'Chapter7.supply()', disabled: gs.coins < CH7_CFG.supplyCoins || (inv.energy_bar || 0) < CH7_CFG.supplyBars };
      return step;
    });
    if (g === 'ready') return { ...base, status: 'active', steps, pages: CH7_LOG_PAGES, objective: '回码头，把见闻告诉船长。', tip: '船长好像想起了什么。' };
    const next = steps.find(s => !s.done);
    return { ...base, status: 'active', steps, pages: CH7_LOG_PAGES, objective: next ? next.label : '……', tip: NPC._pick(NPCS.captain.lines.ch7) };
  },
};

/* ==========================================================================
   CHAPTER 8 「深海之光」
   Trigger: the morning after chapter 7. The otter decodes 「深海之光」 and the deep route opens.
   ========================================================================== */
const CH8_STEPS = [
  { id: 'brief', icon: 'flask', label: () => '听海獭博士解读航海日志' },
  { id: 'nightdive', icon: 'night', label: () => '夜潜：19:00 以后下水一次', note: () => '在码头海图上点「潜水」' },
  { id: 'deepphoto', icon: 'sparkle', label: () => '在深海潜水时拍一张照片', note: () => '深海航线已标在海图上' },
  { id: 'pages', icon: 'codex', label: () => `找回外公的日记残页`, max: () => CH8_CFG.pages, cur: () => V3HStory.pages(), note: () => '潜水时打开海底的铁皮盒' },
  { id: 'mo', icon: 'lantern', label: () => '夜里去码头，赴老墨之约', note: c => c.prog.nightdive ? '19:00 以后去码头海图' : '先夜潜一次' },
  { id: 'legend', icon: 'star', label: () => '钓到或拍到「会发光的大鱼」', note: c => c.prog.mo ? '皇带鱼或腔棘鱼 · 夜里的深海' : '老墨会陪你去' },
];
const Chapter8 = {
  get s() {
    const c = StoryChapters.st()?.ch8; if (!c) return null;
    if (!c.prog || typeof c.prog !== 'object') c.prog = {};
    return c;
  },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'quest' || g === 'finale'; },
  done() { return this.stage() === 'done'; },
  maybeStart() {
    const st = StoryChapters.st(); if (!st || st.ch8) return false;
    const c7 = st.ch7;
    if (!c7 || c7.stage !== 'done' || !(c7.doneDay < StoryChapters.day())) return false;
    st.ch8 = { stage: 'invited', day: StoryChapters.day(), prog: {}, tries: 0 };
    setTimeout(() => Game.notify('海獭博士发来急电：「深海之光！我解出来了！！快来研究所！」', 'achievement'), 700);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 8);
    return true;
  },
  onScene(sc) {
    const c = this.s; if (!c) return;
    if (c.stage === 'invited' && sc === 'lab') return this.intro();
    if (c.stage === 'quest') {
      if (sc === 'dive' && !c.prog.nightdive && V3HStory.night()) this.latch('nightdive', '夜潜完成：头灯照亮的海，和白天完全不一样。');
      if (!c.prog.mo && c.prog.nightdive && (sc === 'zones' || sc === 'bounty') && V3HStory.night()) return this.meetMo();
    }
    if (c.stage === 'finale') this.resume();
  },
  intro() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    StoryTalk.play([
      { who: 'otter', text: '{name}！航海日志我、我看完了！三遍！', mood: 'happy' },
      { who: 'otter', text: '「深海之光」——你外公说的会发光的大鱼，八成是皇带鱼！也可能是腔棘鱼！' },
      { who: 'otter', text: '皇带鱼平时待在几百米深的地方，只在特别的夜里才浮上来。腔棘鱼更神秘，四亿年都没怎么变过！' },
      { who: 'cat', text: '那我要去哪里找它？', mood: 'neutral' },
      { who: 'otter', text: '深海！我和船长把深海航线标在你的海图上了。夜里去，带上头灯！', mood: 'happy' },
      { who: 'otter', text: '还有，外公的日记残页越多越好——他一定在海底给你留了路标。' },
      { who: 'otter', text: '从科学上讲，这非常、非常、非常危险。所以……一定要平安回来！', mood: 'happy' },
    ], {
      kicker: '第八章 · 深海之光', left: 'otter', ok: `${icon('lantern', 18)}出发去深海`,
      onDone: () => {
        c.stage = 'quest'; c.prog.brief = true;
        const fresh = V3HStory.unlock(['deep']);
        NPC._cur.otter = '夜潜、深海、日记残页！一样一样来！';
        Game.notify(`第八章开始！${fresh.length ? '深海航线已解锁。' : ''}先在夜里潜一次水吧`, 'achievement');
        AudioManager.sfxAchievement?.();
        this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },
  latch(id, msg) {
    const c = this.s; if (!c || c.stage !== 'quest' || c.prog[id]) return false;
    c.prog[id] = true;
    if (msg) Game.notify(msg, 'achievement');
    AudioManager.sfxAchievement?.();
    QuestCard.update(true); Game._requestAutosave?.();
    return true;
  },
  evalSteps() {
    const c = this.s; if (!c || c.stage !== 'quest') return;
    if (!c.prog.pages && (typeof DIVE_DIARY === 'undefined' || V3HStory.pages() >= Math.min(CH8_CFG.pages, DIVE_DIARY.length))) this.latch('pages', V3HStory.pages() ? '外公的日记残页凑够了！' : '');
  },
  meetMo() {
    const c = this.s; if (!c || c.prog.mo || StoryChapters.busy()) return;
    StoryTalk.play([
      { who: 'stranger', text: '……你来了。', mood: 'neutral' },
      { who: 'stranger', text: '铁钩那老家伙，把我的名字告诉你了吧。' },
      { who: 'cat', text: '老墨爷爷！你认识外公，对不对？', mood: 'neutral' },
      { who: 'stranger', text: '认识？我们比了三十年。比谁钓得多，比谁钓得大，比谁先找到那条鱼。', mood: 'talk' },
      { who: 'stranger', text: '那场风暴之后，他说：「老墨，那条鱼，我们一起去看吧。」我没答应。后来……就没有后来了。', mood: 'neutral' },
      { who: 'stranger', text: '这只浮漂，是他送我的。夜里会发光。那条鱼，喜欢跟着光走。' },
      { who: 'stranger', text: '拿去。深海，夜里。这一次，我陪你。', mood: 'happy' },
    ], {
      kicker: '第八章 · 深海之光', left: 'stranger', ok: `${icon('lantern', 18)}收下夜光浮漂`,
      onDone: () => {
        V3H.reward([{ keep: 'glowfloat' }]);
        this.latch('mo', '获得「老墨的夜光浮漂」：夜里去深海钓鱼或潜水，寻找会发光的大鱼！');
      },
    });
  },
  /** Fishing: during the last step, bites in the deep at night lean toward the glowing fish (pity after a few). */
  legendBite(zoneId) {
    const c = this.s; if (!c || c.stage !== 'quest' || !c.prog.mo || c.prog.legend) return null;
    if (zoneId !== 'deep' || !V3HStory.night()) return null;
    c.tries = (c.tries || 0) + 1;
    const p = c.tries >= CH8_CFG.pity ? 1 : 0.16 * c.tries;
    return Math.random() < p ? FISH_TYPES[58] : null;
  },
  onLegend(type, how) {
    const c = this.s; if (!c || c.stage !== 'quest' || !CH8_CFG.legend.includes(type)) return;
    if (!c.prog.mo) { Game.notify('一道银光一闪就不见了……先去码头赴老墨之约吧（夜里）', 'info'); return; }
    c.prog.legend = true; c.legend = type; c.how = how; c.stage = 'finale';
    Game._autosave?.();
    GameBus.emit('story:legend', type);
    V3HStory.later(() => this.resume(), how === 'photo' ? 2600 : 3200);
  },
  resume() {
    const c = this.s; if (!c || c.stage !== 'finale' || StoryChapters.busy()) return;
    if (StoryChapters.modalOpen()) return;
    if (!c.cine) return V3HFinale.show(c.legend || 58, () => { c.cine = true; Game._requestAutosave?.(); this.talk(); });
    if (!c.talk) return this.talk();
    if (!c.letter) return this.letter();
    this.finish();
  },
  talk() {
    const c = this.s;
    StoryTalk.play([
      { who: 'stranger', text: '……三十年。', mood: 'neutral' },
      { who: 'stranger', text: '老海，你看见了吗？是你外孙找到的。', mood: 'neutral' },
      { who: 'cat', text: '它好亮……像一条从海底通到天上的路。', mood: 'happy' },
      { who: 'stranger', text: '你外公的日记，最后一页只写了一半。另一半，他留在了我这儿。' },
      { who: 'stranger', text: '他说：「等那个找到它的人来了，你再交给他。」', mood: 'happy' },
    ], { kicker: '第八章 · 深海之光', left: 'stranger', ok: `${icon('codex', 18)}读外公的最后一页`, onDone: () => { c.talk = true; Game._requestAutosave?.(); this.letter(); } });
  },
  letter() {
    const c = this.s, n = Game.state.player?.name || '团子';
    const card = UIManager.p5Modal(`
      <div class="lt-paper v3h-last-page">
        <div class="v3h-lp-kick">${icon('codex', 16)}外公的航海日志 · 最后一页（续）</div>
        <p class="lt-salute">亲爱的${_esc(n)}：</p>
        <p>如果老墨把这半页交给了你，说明你已经看见它了——那条会发光的大鱼。</p>
        <p>我和老墨追了它三十年。年轻的时候，我们都想把它钓上来，挂在墙上，证明自己比对方厉害。</p>
        <p>后来我才明白：深海里的光，不是用来抓的。它是在告诉我们，再黑的地方，也有东西在发光。</p>
        <p><b>就像你一样。</b></p>
        <p>替我谢谢老墨。也替我跟他说一句：这一次，我们一起看到了。</p>
        <p>图鉴里还空着好多页，那是我没来得及认识的鱼。剩下的海，交给你了。</p>
        <p class="lt-sign">—— 外公</p>
        <p class="lt-ps">P.S. 别在深海待太久。回家记得把水族馆的灯打开。</p>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary lt-close">${icon('heart', 18)}把这一页收好</button></div>`, 'p5-letter v3h-letter-card', {
      onClose: () => { c.letter = true; Game._requestAutosave?.(); setTimeout(() => this.finish(), 450); },
    });
    if (!card) return;
    card.querySelector('.lt-close').onclick = () => UIManager.p5CloseModal();
    AudioManager.stingDaySummary?.();
    GameBus.emit('story:letter', 'grandpa-last-page');
  },
  finish() {
    const c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day();
    const st = StoryChapters.st(); st.post = Object.assign(st.post || {}, { codex: true, since: c.doneDay });
    const rw = V3H.reward(CH8_CFG.reward);
    StoryChapters.banner('第八章 · 深海之光', typeof Chapter9 !== 'undefined' ? '第八章 完成' : '全部章节完成', `你替外公看见了深海之光。新目标：把图鉴的 ${V3HAch.total()} 种鱼全部收集齐，成为真正的「博物馆馆长」！`, // V4-C: chapters 9–10 follow; species count from the data
      `${rw.html}<span>${icon('codex', 18)}新目标：全图鉴</span>`);
    NPC._cur.captain = '老墨那家伙回镇上了，天天跟我抢码头最好的位置。哼。';
    NPC._cur.otter = '皇带鱼的照片！我要把它印在研究所的封面上！';
    QuestCard.update(true); Game._autosave?.();
    GameBus.emit('story:chapter', 8);
    if (typeof V3HAch !== 'undefined') setTimeout(() => V3HAch.check(), 1500);
  },
  guide() {
    const c = this.s; if (!c) return null;
    const g = c.stage, sc = Game.scene, H = Game.home;
    if (g === 'invited') {
      if (sc === 'home') return { who: 'cat', text: '海獭博士解出「深海之光」了！去研究所！', rect: H && H.targetRect('door'), key: 'c8-door' };
      if (sc === 'city') return { who: 'cat', text: '去海洋研究所找海獭博士！', el: Story._el('.town-loc[data-loc="lab"]'), key: 'c8-lab' };
      if (['fishing', 'lab', 'dive'].includes(sc)) return null;
      return { who: 'cat', text: '海獭博士在研究所等我。', el: Story._tab('city'), key: 'c8-tab' };
    }
    if (g === 'quest' && sc === 'zones') {
      if (!c.prog.nightdive && V3HStory.night()) return { who: 'cat', text: '天黑了，正好夜潜！点「潜水」下水。', el: Story._el('.zc-dive-btn[data-zone="deep"]') || Story._el('.zc-dive-btn'), key: 'c8-night' };
      if (c.prog.mo && !c.prog.legend && V3HStory.night()) return { who: 'stranger', text: '深海。夜里。它会跟着光上来。', el: Story._el('.chart-zone[data-zone="deep"]'), key: 'c8-legend' };
    }
    return null;
  },
  info() {
    const c = this.s, g = this.stage();
    const base = { n: 8, kicker: '第八章 · 深海之光', title: '深海之光', who: 'otter' };
    if (g === 'done') return { ...base, status: 'done', doneDay: c.doneDay, objective: '你替外公看见了深海之光。', pages: [...CH7_LOG_PAGES, CH8_HALF_PAGE] };
    if (g === 'none') {
      const c7 = StoryChapters.st()?.ch7;
      return { ...base, status: c7 && c7.stage === 'done' ? 'waiting' : 'locked', objective: c7 && c7.stage === 'done' ? '明天早上，海獭博士会解开「深海之光」……' : '完成第七章之后开启。' };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '海獭博士解出了「深海之光」！去海洋研究所。' };
    const steps = CH8_STEPS.map(st => {
      const max = st.max ? st.max() : 0, done = !!c.prog[st.id] || (g === 'finale');
      const step = { id: st.id, icon: st.icon, label: st.label(c), done, note: done ? '' : (st.note ? st.note(c) : '') };
      if (max) { step.max = max; step.cur = done ? max : Math.min(max, st.cur(c) || 0); }
      return step;
    });
    if (g === 'finale') return { ...base, status: 'active', steps, pages: CH7_LOG_PAGES, objective: '深海之光……', who: 'stranger' };
    const next = steps.find(s => !s.done);
    return { ...base, status: 'active', steps, pages: CH7_LOG_PAGES, objective: next ? next.label : '……', who: c.prog.mo ? 'stranger' : 'otter', tip: c.prog.mo ? '夜里的深海。它会跟着光上来。' : NPC._pick(NPCS.otter.lines.ch8) };
  },
};

/* ==========================================================================
   FINALE — the glowing fish rises (overlay #v3h-finale, like the phase-9b legend cinematic)
   ========================================================================== */
const V3HFinale = {
  show(type, onDone) {
    let el = document.getElementById('v3h-finale');
    if (!el) { el = document.createElement('div'); el.id = 'v3h-finale'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '深海之光'); document.getElementById('game-shell').appendChild(el); }
    const def = FISH_TYPES[type] || FISH_TYPES[58], oar = type !== 59;
    el.className = '';
    el.innerHTML = `<canvas class="fn-sea"></canvas>
      ${oar ? '' : `<div class="fn-fish">${UIManager._fishThumb(type)}</div>`}
      <canvas class="fn-cat"></canvas>
      <div class="fn-lines"><p class="fn-l1">……光。</p><p class="fn-l2">从很深很深的地方，一条银色的路升了上来。</p><p class="fn-l3">外公，我看见它了。</p></div>
      <div class="fn-title"><small>第八章 · 深海之光</small><b>${_esc(def.name)}</b></div>
      <button class="btn btn-primary fn-ok">${icon('sparkle', 18)}一直看着它</button>`;
    void el.offsetWidth; el.classList.add('show');
    Clock.hold('v3hfinale');
    AudioManager.stingRare?.(true);
    setTimeout(() => AudioManager.stingNewSpecies?.(), 2800);
    const sea = el.querySelector('.fn-sea'), cat = el.querySelector('.fn-cat'), t0 = performance.now();
    const snow = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.8, v: 0.01 + Math.random() * 0.03 }));
    const lights = Array.from({ length: 26 }, () => ({ x: Math.random(), y: 0.45 + Math.random() * 0.5, p: Math.random() * 6, h: 170 + Math.random() * 60 }));
    const draw = () => {
      if (!sea.isConnected || el.classList.contains('hidden')) return;
      const dpr = Math.min(2, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight, t = (performance.now() - t0) / 1000;
      if (sea.width !== Math.round(W * dpr) || sea.height !== Math.round(H * dpr)) { sea.width = Math.round(W * dpr); sea.height = Math.round(H * dpr); }
      const g = sea.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0d2c4e'); bg.addColorStop(0.45, '#061a33'); bg.addColorStop(1, '#01060f');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // faint moonlight shafts from the surface
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const x = W * (0.2 + i * 0.22) + Math.sin(t * 0.3 + i) * 20;
        const sh = g.createLinearGradient(0, 0, 0, H * 0.7); sh.addColorStop(0, 'rgba(150,200,255,0.10)'); sh.addColorStop(1, 'rgba(150,200,255,0)');
        g.fillStyle = sh; g.beginPath(); g.moveTo(x - 20, 0); g.lineTo(x + 20, 0); g.lineTo(x + 90, H * 0.7); g.lineTo(x - 50, H * 0.7); g.closePath(); g.fill();
      }
      // little lanterns of the deep (they light up as the fish passes)
      const rise = Math.min(1, t / 5.5);
      for (const L of lights) {
        const a = (0.25 + 0.5 * Math.max(0, Math.sin(t * 1.3 + L.p))) * (0.4 + rise * 0.6);
        const x = L.x * W, y = L.y * H, r = 9 + rise * 6;
        const gl = g.createRadialGradient(x, y, 0, x, y, r); gl.addColorStop(0, `hsla(${L.h},90%,75%,${a})`); gl.addColorStop(1, `hsla(${L.h},90%,60%,0)`);
        g.fillStyle = gl; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.restore();
      // marine snow
      g.fillStyle = 'rgba(210,230,255,0.5)';
      for (const m of snow) { const y = ((m.y + t * m.v) % 1) * H, x = (m.x + Math.sin(t * 0.4 + m.y * 9) * 0.01) * W; g.beginPath(); g.arc(x, y, m.s, 0, Math.PI * 2); g.fill(); }
      // the oarfish: a long silver ribbon with a red crest, rising from the bottom left
      if (oar) {
        const head = { x: W * (0.12 + 0.62 * rise), y: H * (1.05 - 0.62 * rise) };
        const len = Math.min(W, H) * 1.25, N = 46, pts = [];
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1), ang = -0.62 + Math.sin(t * 1.1 - u * 5) * 0.25;
          const px = head.x - Math.cos(ang) * u * len + Math.sin(t * 2 - u * 9) * 10 * u, py = head.y - Math.sin(ang) * u * len +Math.cos(t * 1.7 - u * 8) * 14 * u;
          pts.push([px, py]);
        }
        g.save(); g.globalCompositeOperation = 'lighter';
        const halo = g.createRadialGradient(head.x, head.y, 0, head.x, head.y, Math.min(W, H) * 0.5);
        halo.addColorStop(0, `rgba(180,235,255,${0.35 * rise + 0.1})`); halo.addColorStop(1, 'rgba(180,235,255,0)');
        g.fillStyle = halo; g.fillRect(0, 0, W, H);
        g.restore();
        g.lineCap = 'round'; g.lineJoin = 'round';
        for (let i = N - 2; i >= 0; i--) {
          const u = i / (N - 1), w = (1 - u * 0.75) * Math.min(W, H) * 0.038;
          g.strokeStyle = `rgba(${220 - u * 40},${230 - u * 30},${245 - u * 10},${0.95 - u * 0.35})`; g.lineWidth = w;
          g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke();
          // red dorsal fin along the back
          const nx = pts[i + 1][0] - pts[i][0], ny = pts[i + 1][1] - pts[i][1], nl = Math.hypot(nx, ny) || 1;
          const ox = -ny / nl * w * 0.75, oy = nx / nl * w * 0.75, fin = (0.5 + 0.5 * Math.sin(t * 6 + i)) * w * 0.5;
          g.strokeStyle = `rgba(230,40,58,${0.85 - u * 0.4})`; g.lineWidth = Math.max(1, w * 0.22);
          g.beginPath(); g.moveTo(pts[i][0] + ox, pts[i][1] + oy); g.lineTo(pts[i][0] + ox * (1.4 + fin / w), pts[i][1] + oy * (1.4 + fin / w)); g.stroke();
          if (i % 6 === 0) { g.fillStyle = 'rgba(120,180,255,0.35)'; g.beginPath(); g.arc(pts[i][0] - ox * 0.2, pts[i][1] - oy * 0.2, w * 0.18, 0, Math.PI * 2); g.fill(); }
        }
        // head, eye and the crest plumes
        const hw = Math.min(W, H) * 0.036;
        g.fillStyle = '#eef3fa'; g.beginPath(); g.ellipse(head.x, head.y, hw * 1.3, hw * 0.9, -0.62, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#1a2436'; g.beginPath(); g.arc(head.x + hw * 0.35, head.y - hw * 0.15, hw * 0.24, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#e0283a'; g.lineWidth = Math.max(1.5, hw * 0.22);
        for (let k = 0; k < 5; k++) { const a = -2.1 + k * 0.22 + Math.sin(t * 3 + k) * 0.08, L = hw * (2.6 + k * 0.5); g.beginPath(); g.moveTo(head.x - hw * 0.3, head.y - hw * 0.6); g.quadraticCurveTo(head.x + Math.cos(a) * L * 0.5 - 6, head.y + Math.sin(a) * L * 0.5, head.x + Math.cos(a) * L, head.y + Math.sin(a) * L); g.stroke(); }
      }
      // fade in from black
      if (t < 1.2) { g.fillStyle = `rgba(0,0,0,${1 - t / 1.2})`; g.fillRect(0, 0, W, H); }
      // the cat watching (bottom right), in its dive look
      const cs = Math.min(1.8, Math.max(1.1, H / 460)), cw = 150 * cs;
      if (cat.width !== Math.round(cw * dpr)) { cat.width = cat.height = Math.round(cw * dpr); cat.style.width = cat.style.height = cw + 'px'; }
      const k = cat.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, cw, cw);
      try { Cat.draw(k, cw * 0.5, cw * 0.92, { pose: 'sit', t, scale: cs, facing: -1, mood: t < 4 ? 'tense' : 'happy' }); } catch (e) { /* the cat is optional */ }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    el.querySelector('.fn-ok').onclick = () => {
      el.classList.remove('show'); el.classList.add('hidden'); Clock.release('v3hfinale');
      onDone && onDone();
    };
    GameBus.emit('story:cinematic', 'deep-light');
  },
};

/* ==========================================================================
   HOOKS
   ========================================================================== */
(() => {
  GameBus.on('catch', (fish, info) => {
    try {
      if (!fish || !Game.state) return;
      Chapter7.onCatch(fish, info);
      if (Chapter8.s && CH8_CFG.legend.includes(fish.type)) Chapter8.onLegend(fish.type, 'catch');
    } catch (e) { console.warn('ch7/8 catch', e); }
  });
  GameBus.on('dive:photo', type => {
    try {
      const c = Chapter8.s; if (!c || c.stage !== 'quest') return;
      if (!c.prog.nightdive && V3HStory.night()) Chapter8.latch('nightdive', '夜潜完成！');
      if (!c.prog.deepphoto && Game.state.currentZone === 'deep') Chapter8.latch('deepphoto', '深海的照片！海獭博士一定会尖叫的。');
      if (CH8_CFG.legend.includes(type)) Chapter8.onLegend(type, 'photo');
    } catch (e) { console.warn('ch8 photo', e); }
  });
  GameBus.on('dive:fragment', () => setTimeout(() => { try { Chapter8.evalSteps(); } catch (e) { /* later */ } }, 300));
  // fishing: the glowing fish leans in on deep night bites during the last step
  if (typeof FishingScene !== 'undefined') {
    const FP = FishingScene.prototype, origNotice = FP._notice, origPick = FP._pickSpecies;
    if (origNotice && origPick) {
      FP._notice = function (...a) { this._v3hBite = true; try { return origNotice.apply(this, a); } finally { this._v3hBite = false; } };
      FP._pickSpecies = function (df) {
        const def = origPick.call(this, df);
        if (!this._v3hBite || this.debugSpecies) return def;
        try { const L = Chapter8.legendBite(this.zone?.id); if (L) return L; } catch (e) { /* keep the normal fish */ }
        return def;
      };
    }
  }
  // overlays reset on load
  const origStart = Game._startGame;
  Game._startGame = function (...a) {
    const r = origStart.apply(this, a);
    document.getElementById('v3h-finale')?.classList.add('hidden');
    Clock.release('v3hfinale');
    return r;
  };
})();
