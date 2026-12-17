'use strict';
// AquaWorld — 第三章「远洋」· 第六章「传说之鱼」· 剧情对话 · 任务卡（阶段 9b）
/* ==========================================================================
   PHASE 9B — STORY CHAPTERS 3 & 6 (chapter 5 lives in js/contest.js, the quest log in js/questlog.js)
   All state lives in gs.story (persisted by phase 5):
     gs.story.ch3 = { stage, day, paid, scrap, items:[ids], gift, dry, doneDay }
         stage: 'invited' (the captain sent word) → 'repair' (3 parts) → 'ready' (all parts in) → 'done'
     gs.story.ch6 = { stage, day, pages:[ids], steps:{ metal, gen, pair, hatch, raise }, cine, letter, credits, doneDay }
         stage: 'invited' (the otter found grandpa's pages) → 'quest' → 'hatched' (the legend egg hatched,
                cinematic pending in the breeding room) → 'grown' (letter + credits) → 'done'
   Pieces:
     StoryTalk      — a short "visual novel" dialogue: two portraits, one bubble line per tap.
     StoryChapters  — shared hub: triggers, guide bubble, NPC line context, quest info for the log/card.
     Chapter3       — 小鲸号 repair: coins (any instalments), 5 scrap from fishing (hooked on _commitCatch), a gift.
     Chapter6       — the 幻彩鱼 breeding quest (hooks _checkBreedRoom / feedFry), the cinematic, grandpa's
                      final letter and the credits.
     QuestCard      — the small quest card on the home screen and the dock (sea chart) header.
   Hooks are runtime wraps from this file; story.js only carries the chapter table (STORY_CHAPTERS).
   ========================================================================== */

const _p9n = () => Game.state?.player?.name || '团子';
const _p9fmt = s => String(s || '').replace(/\{name\}/g, _p9n());

/* ==========================================================================
   STORY TALK — dialogue overlay
   StoryTalk.play(lines, { kicker, ok, onDone, left })  lines: [{ who, text, mood }]
     who: an NPC portrait id ('captain', 'shark', …) or 'cat'. The NPC stands on the left, the cat on
     the right; the speaker is lit, the listener dims. Tap the box to finish a line / go on. The last line
     shows the `ok` button (default 继续). The game clock is held while it is open.
   ========================================================================== */
const StoryTalk = {
  _el: null, _q: null,
  open() { return !!(this._el && !this._el.classList.contains('hidden')); },
  play(lines, o = {}) {
    if (!Game.state) return;
    const shell = document.getElementById('game-shell');
    if (!this._el) {
      this._el = document.createElement('div'); this._el.id = 'p9-talk'; this._el.className = 'hidden';
      this._el.setAttribute('role', 'dialog'); this._el.setAttribute('aria-label', '剧情对话');
      shell.appendChild(this._el);
    }
    UIManager.closePanel?.(true);
    const left = o.left || (lines.find(l => l.who !== 'cat') || {}).who || 'captain';
    this._q = { lines: lines.map(l => ({ ...l, text: _p9fmt(l.text) })), i: -1, o, left, typing: null };
    const el = this._el;
    el.innerHTML = `<div class="tk-scrim"></div>
      <div class="tk-stage">
        <div class="tk-actor tk-npc" style="--tk-bg:${Portraits.BG[left] || '#eef'}"><div class="tk-frame"></div><div class="tk-tag">${_esc(NPCS[left]?.name || '')}</div></div>
        <div class="tk-actor tk-cat" style="--tk-bg:${Portraits.BG.cat}"><div class="tk-frame"><canvas class="tk-catcv"></canvas></div><div class="tk-tag">${_esc(_p9n())}</div></div>
      </div>
      <div class="tk-box" role="button" tabindex="0" aria-label="继续">
        ${o.kicker ? `<div class="tk-kicker">${_esc(o.kicker)}</div>` : ''}
        <div class="tk-name"></div><div class="tk-text" aria-live="polite"></div>
        <div class="tk-foot"><span class="tk-dots"></span><span class="tk-more">点击继续 ▾</span><button class="btn btn-primary tk-ok hidden"></button></div>
      </div>`;
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    Clock.hold('p9talk');
    const box = el.querySelector('.tk-box');
    box.onclick = e => { if (e.target.closest('.tk-ok')) return; this.next(); };
    box.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.next(); } };
    el.querySelector('.tk-ok').onclick = e => { e.stopPropagation(); this.close(true); };
    this._loop();
    this.next();
    AudioManager.sfxPop?.();
  },
  /** Finish the typing line, or show the next one. */
  next() {
    const q = this._q; if (!q) return;
    if (q.typing) { clearInterval(q.typing); q.typing = null; this._el.querySelector('.tk-text').textContent = q.lines[q.i].text; this._afterLine(); return; }
    if (q.i >= q.lines.length - 1) return; // the last line waits for the button
    q.i++;
    const L = q.lines[q.i], el = this._el, npc = L.who !== 'cat';
    el.querySelector('.tk-name').textContent = npc ? (NPCS[L.who]?.name || '') : _p9n();
    el.querySelector('.tk-box').classList.toggle('cat-speaks', !npc);
    el.querySelector('.tk-npc').classList.toggle('speaking', npc);
    el.querySelector('.tk-cat').classList.toggle('speaking', !npc);
    if (npc) {
      const who = L.who === q.left ? q.left : L.who;
      el.querySelector('.tk-npc .tk-frame').innerHTML = Portraits.svg(who, { size: 132, mood: L.mood || 'talk' });
      el.querySelector('.tk-npc').style.setProperty('--tk-bg', Portraits.BG[who] || '#eef');
      el.querySelector('.tk-npc .tk-tag').textContent = NPCS[who]?.name || '';
    }
    q.catMood = !npc ? (L.mood || 'happy') : (q.catMood || 'neutral');
    el.querySelector('.tk-dots').textContent = `${q.i + 1}/${q.lines.length}`;
    el.querySelector('.tk-more').classList.remove('hidden');
    el.querySelector('.tk-ok').classList.add('hidden');
    const t = el.querySelector('.tk-text'); t.textContent = '';
    let k = 0; const txt = L.text;
    q.typing = setInterval(() => {
      k += 2; t.textContent = txt.slice(0, k);
      if (k >= txt.length) { clearInterval(q.typing); q.typing = null; this._afterLine(); }
    }, 28);
    if (npc) AudioManager.sfxNibble?.();
  },
  _afterLine() {
    const q = this._q; if (!q || q.i < q.lines.length - 1) return;
    const ok = this._el.querySelector('.tk-ok');
    ok.innerHTML = q.o.ok || '继续';
    ok.classList.remove('hidden');
    this._el.querySelector('.tk-more').classList.add('hidden');
    setTimeout(() => ok.focus?.(), 30);
  },
  /** Skip to the end of the conversation (tests, impatient readers). */
  skip() { const q = this._q; if (!q) return; if (q.typing) { clearInterval(q.typing); q.typing = null; } q.i = q.lines.length - 2; this.next(); },
  close(fire) {
    const q = this._q, el = this._el; if (!el) return;
    if (q && q.typing) clearInterval(q.typing);
    this._q = null;
    el.classList.remove('show'); el.classList.add('hidden');
    Clock.release('p9talk');
    if (fire && q && q.o.onDone) q.o.onDone();
  },
  _loop() {
    const cv = this._el?.querySelector('.tk-catcv'); if (!cv) return;
    const draw = () => {
      if (!cv.isConnected || !this._q) return;
      const size = cv.parentElement.clientWidth || 120;
      Portraits.cat(cv, size, this._q.catMood || 'neutral');
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  },
};

/* ==========================================================================
   STORY CHAPTERS — shared hub
   ========================================================================== */
const StoryChapters = {
  st() { return Game.state && Game.state.story; },
  day() { return Clock.state().day; },
  /** True while a phase-9b overlay is up (dialogue, contest night, cinematic, credits). */
  busy() {
    if (StoryTalk.open()) return true;
    for (const id of ['p9-contest', 'p9-cine', 'p9-credits', 'v3h-finale']) { const el = document.getElementById(id); if (el && !el.classList.contains('hidden')) return true; } // per frame: no selector parsing
    return false;
  },
  modalOpen() {
    return this.busy() || !document.getElementById('p5-modal')?.classList.contains('hidden') || !!UIManager.active || Game._sleeping;
  },
  /** Chapter-specific NPC line pool (NPC._ch): the newest running chapter. */
  npcContext() {
    if (typeof Chapter8 !== 'undefined' && Chapter8.active()) return 8; // V3-H (js/chapters78.js)
    if (typeof Chapter7 !== 'undefined' && Chapter7.active()) return 7;
    if (typeof Chapter6 !== 'undefined' && Chapter6.active()) return 6;
    if (typeof Chapter5 !== 'undefined' && Chapter5.active()) return 5;
    if (Chapter3.active()) return 3;
    return 0;
  },
  /** Start chapters whose conditions are met (morning, load, score change, star change). */
  check() {
    const gs = Game.state; if (!gs || !gs.story || Game._sleeping) return;
    Chapter3.maybeStart();
    if (typeof Chapter5 !== 'undefined') Chapter5.maybeStart();
    Chapter6.maybeStart();
    if (typeof Chapter7 !== 'undefined') Chapter7.maybeStart();
    if (typeof Chapter8 !== 'undefined') Chapter8.maybeStart();
  },
  /** Arriving somewhere: play the chapter scenes that happen there. */
  onScene(sc) {
    if (!Game.state || this.busy()) return;
    setTimeout(() => {
      if (Game.scene !== sc || this.busy() || Game._sleeping) return;
      if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return;
      Chapter3.onScene(sc);
      if (typeof Chapter5 !== 'undefined') Chapter5.onScene(sc);
      Chapter6.onScene(sc);
      if (typeof Chapter7 !== 'undefined' && !this.busy()) Chapter7.onScene(sc);
      if (typeof Chapter8 !== 'undefined' && !this.busy()) Chapter8.onScene(sc);
    }, 650);
  },
  /** Guide bubble for the running chapters (same ring + bubble as chapters 1–2). */
  guide() {
    if (this.modalOpen() || !Game.state) return null;
    return (typeof Chapter8 !== 'undefined' && Chapter8.guide()) || (typeof Chapter7 !== 'undefined' && Chapter7.guide()) || Chapter6.guide() || (typeof Chapter5 !== 'undefined' && Chapter5.guide()) || Chapter3.guide() || null;
  },
  /** Things to finish after a reload (ch6 letter / credits). */
  resume() { Chapter6.resume(); if (typeof Chapter8 !== 'undefined') Chapter8.resume(); },
  /** 1 s tick: quest card, step latches, contest clock. */
  tick() {
    if (!Game.state || !Game.state.story) { QuestCard.update(); return; }
    Chapter6.evalSteps();
    if (typeof Chapter8 !== 'undefined') Chapter8.evalSteps();
    if (typeof Chapter5 !== 'undefined') Chapter5.tick?.();
    QuestCard.update();
    // "!" on the 任务 button while something new waits for you
    const dot = document.getElementById('hud-quest-dot');
    if (dot) {
      const news = ['invited', 'ready', 'hatched'].includes(Chapter3.stage()) || ['invited', 'hatched'].includes(Chapter6.stage()) || (typeof Chapter5 !== 'undefined' && Chapter5.stage() === 'invited')
        || (typeof Chapter7 !== 'undefined' && ['invited', 'ready'].includes(Chapter7.stage())) || (typeof Chapter8 !== 'undefined' && Chapter8.stage() === 'invited')
        || (typeof NpcArcs !== 'undefined' && NpcArcs.readyAny());
      const t = news && !Story.active() ? '!' : ''; if (dot.textContent !== t) dot.textContent = t;
    }
  },
  /** Locked zone tap on the sea chart (story route or score route). */
  lockedZone(id) {
    const z = FISHING_ZONES.find(x => x.id === id), gs = Game.state; if (!z || !gs) return;
    if (CH3_REPAIR.unlockZones.includes(id) && !Chapter3.done()) {
      const how = Chapter3.active() ? '修好小鲸号就能出发' : '修好外公的小鲸号就能出发（船长会来找你）';
      Game.notify(`${z.name}：${how}，或探索分达到 ${z.unlockScore}（现在 ${gs.score}）`, 'warning');
    } else Game.notify(`${z.name}：探索分达到 ${z.unlockScore} 解锁（现在 ${gs.score}）`, 'warning');
  },
  /** Chapter banner (phase-5 #story-banner) + fanfare. */
  banner(kicker, title, sub, rewards) {
    Story._banner(false, { kicker, title, sub, rewards });
    AudioManager.stingChapter?.();
  },
};

/* ==========================================================================
   CHAPTER 3 「远洋」 — repair grandpa's boat 小鲸号
   Trigger: chapter 2 done + 3 game days, or the exploration score first reaches 200 (after chapter 1).
   The captain sends word → talk at the dock / bounty board → 3 parts → back at the dock: launch,
   banner, 浅海滩涂 + 红树林 unlock (the exploration-score route keeps working on its own).
   ========================================================================== */
const Chapter3 = {
  get s() { return StoryChapters.st()?.ch3 || null; },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'repair' || g === 'ready'; },
  done() { return this.stage() === 'done'; },
  /** Days left before the time trigger (null when chapter 2 is not done yet). */
  daysLeft() {
    const c2 = StoryChapters.st()?.ch2;
    if (!c2 || c2.stage !== 'done' || !c2.doneDay) return null;
    return Math.max(0, c2.doneDay + CH3_REPAIR.triggerDays - StoryChapters.day());
  },
  maybeStart() {
    const gs = Game.state, st = gs.story;
    if (!st || !st.done || st.ch3) return false;
    const dl = this.daysLeft();
    const byDays = dl === 0, byScore = (gs.score || 0) >= CH3_REPAIR.triggerScore;
    if (!byDays && !byScore) return false;
    st.ch3 = { stage: 'invited', day: StoryChapters.day(), paid: 0, scrap: 0, items: [], gift: false, dry: 0, by: byScore ? 'score' : 'days' };
    setTimeout(() => Game.notify('一只海鸥叼来一张字条：「小猫，来码头一趟。——铁钩」', 'achievement'), 600);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 3);
    return true;
  },
  parts() {
    const c = this.s || {};
    return {
      coins: Math.min(CH3_REPAIR.coins, c.paid || 0), scrap: Math.min(CH3_REPAIR.scrap, c.scrap || 0), gift: c.gift ? 1 : 0,
      coinsOk: (c.paid || 0) >= CH3_REPAIR.coins, scrapOk: (c.scrap || 0) >= CH3_REPAIR.scrap, giftOk: !!c.gift,
    };
  },
  partsDone() { const p = this.parts(); return (p.coinsOk ? 1 : 0) + (p.scrapOk ? 1 : 0) + (p.giftOk ? 1 : 0); },

  /* ---------- the talks ---------- */
  onScene(sc) {
    const g = this.stage();
    if (g === 'invited' && (sc === 'bounty' || sc === 'zones')) this.request();
    else if (g === 'ready' && (sc === 'bounty' || sc === 'zones')) this.launch();
  },
  request() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    const coastalOpen = Game.state.unlockedZones.includes('coastal');
    StoryTalk.play([
      { who: 'captain', text: '来得正好，小猫。坐。', mood: 'neutral' },
      { who: 'captain', text: coastalOpen ? '浅滩那点水，你划个舢板还凑合。可想去红树林，得有条正经船。' : '河川那点水，你已经钓明白了。可再往外走，风浪就不讲情面了。' },
      { who: 'captain', text: '你外公的「小鲸号」，还拴在码头最里头。' },
      { who: 'captain', text: '船底漏水，桅杆开裂……跟我的老膝盖一个样。' },
      { who: 'cat', text: '外公的船……还能修好吗？', mood: 'neutral' },
      { who: 'captain', text: '能！就是得凑齐三样东西。', mood: 'happy' },
      { who: 'captain', text: `一，修船费 ${CH3_REPAIR.coins} 金币。可以分几次交，老头子不催。` },
      { who: 'captain', text: `二，${CH3_REPAIR.scrap} 块结实的漂流木。在河川和浅滩钓鱼时，偶尔会挂上钩。` },
      { who: 'captain', text: '三……咳。修船是力气活，总得有人给老头子带点下酒菜。', mood: 'neutral' },
      { who: 'cat', text: '噗。那就送船长一条鱼！包在我身上！', mood: 'happy' },
      { who: 'captain', text: '哈！这才像老海家的猫。去吧！', mood: 'happy' },
    ], {
      kicker: '第三章 · 远洋', ok: `${icon('boat', 18)}接下修船任务`,
      onDone: () => {
        c.stage = 'repair';
        NPC._cur.captain = '修船的三样东西：金币、漂流木，还有……下酒菜。不急，慢慢凑。';
        Game.notify('任务开始：修好小鲸号（任务卡在家里和码头都能看到）', 'achievement');
        AudioManager.sfxAchievement?.();
        QuestCard.update(true); Game._requestAutosave?.();
        if (Game.scene === 'bounty') UIManager._renderBounty(Game.state);
      },
    });
  },
  /** Put coins toward the repair (any amount the player has, up to what is still owed). */
  pay() {
    const gs = Game.state, c = this.s; if (!c || c.stage !== 'repair') return 0;
    const owe = CH3_REPAIR.coins - (c.paid || 0);
    const n = Math.min(owe, Math.floor(gs.coins));
    if (owe <= 0) return 0;
    if (n <= 0) { Game.notify('口袋空空……先去卖几条鱼吧', 'warning'); return 0; }
    gs.coins -= n; c.paid = (c.paid || 0) + n;
    AudioManager.sfxBuy?.();
    Game.notify(c.paid >= CH3_REPAIR.coins ? '修船费交齐了！船长把钱塞进了他的铁皮罐。' : `交了 ${n} 金币修船费（${c.paid}/${CH3_REPAIR.coins}）`, 'success');
    UIManager.updateHUD(); this.checkReady(); QuestCard.update(true); UIManager.refreshActive?.();
    Game._requestAutosave?.();
    return n;
  },
  /** A catch was landed: maybe something useful is tangled on the hook. */
  onCatch(scene, fish) {
    const c = this.s; if (!c || c.stage !== 'repair' || (c.scrap || 0) >= CH3_REPAIR.scrap) return null;
    const zone = scene.zone?.id || Game.state.currentZone;
    if (!CH3_REPAIR.scrapZones.includes(zone)) return null;
    c.dry = (c.dry || 0) + 1;
    if (Math.random() >= CH3_REPAIR.scrapChance && c.dry < CH3_REPAIR.scrapPity) return null;
    return this.addScrap(scene);
  },
  addScrap(scene) {
    const c = this.s; if (!c || (c.scrap || 0) >= CH3_REPAIR.scrap) return null;
    const item = CH3_SCRAP_ITEMS[(c.scrap || 0) % CH3_SCRAP_ITEMS.length];
    c.scrap = (c.scrap || 0) + 1; c.dry = 0; (c.items || (c.items = [])).push(item.id);
    if (scene && scene._floater) { const G = scene._geo?.(); scene._floater(`还钩上来一块${item.name}！`, (G?.dockW || 200) + 120, (G?.waterY || 300) - 70, '#ffd98a', 18, 1.8, 'pop'); }
    JunkPop.show(item, c.scrap);
    AudioManager.sfxCoin?.();
    this.checkReady(); QuestCard.update(true); Game._requestAutosave?.();
    return item;
  },
  /** Gift to the captain (any fish counts). */
  onGift(id) {
    const c = this.s; if (id !== 'captain' || !c || c.stage !== 'repair' || c.gift) return;
    c.gift = true;
    NPC._cur.captain = '……给我的？咳，今晚的下酒菜有着落了。修船的事，包在我身上！';
    NPC._mood.captain = 'happy';
    setTimeout(() => NPC._say?.('captain', 'happy'), 60);
    this.checkReady(); QuestCard.update(true);
  },
  checkReady() {
    const c = this.s; if (!c || c.stage !== 'repair' || this.partsDone() < 3) return false;
    c.stage = 'ready';
    setTimeout(() => Game.notify('修船的材料都凑齐了！回码头找船长吧', 'achievement'), 900);
    AudioManager.sfxAchievement?.();
    Game._requestAutosave?.();
    if (['bounty', 'zones'].includes(Game.scene) && !StoryChapters.busy()) setTimeout(() => this.onScene(Game.scene), 1400);
    return true;
  },
  launch() {
    const c = this.s; if (!c || c.stage !== 'ready') return;
    StoryTalk.play([
      { who: 'captain', text: '瞧瞧！小鲸号，跟新的一样！', mood: 'happy' },
      { who: 'captain', text: '船底补了三层，舵轮用的是你钓上来的那块。蓝漆嘛……照着你外公的颜色调的。' },
      { who: 'cat', text: '外公的船……又能出海了！', mood: 'happy' },
      { who: 'captain', text: '浅海滩涂和红树林，海图上我都给你标好了。' },
      { who: 'captain', text: '去吧，小猫。替老海看看外面的海。', mood: 'happy' },
    ], { kicker: '第三章 · 远洋', ok: `${icon('boat', 18)}起航！`, onDone: () => this.complete() });
  },
  complete() {
    const gs = Game.state, c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day();
    const fresh = [];
    for (const id of CH3_REPAIR.unlockZones) if (!gs.unlockedZones.includes(id)) { gs.unlockedZones.push(id); fresh.push(FISHING_ZONES.find(z => z.id === id)?.name || id); }
    gs.pearls = (gs.pearls || 0) + CH3_REPAIR.reward.pearls;
    StoryChapters.banner('第三章 · 远洋', '小鲸号，起航！', `浅海滩涂和红树林已经解锁。外公的船，又回到海上了。`,
      `<span>${icon('boat', 18)}小鲸号</span>${fresh.length ? `<span>${icon('wave', 18)}${fresh.join('、')}</span>` : ''}<span>${icon('pearl', 18)}+${CH3_REPAIR.reward.pearls}</span>`);
    UIManager.updateHUD(); UIManager.updateCityUI?.();
    if (Game.scene === 'zones') UIManager._refreshZoneView(gs);
    NPC._cur.captain = '小鲸号就交给你了。记住：天黑前回港！';
    QuestCard.update(true);
    Game._autosave?.();
    GameBus.emit('story:chapter', 3);
  },
  guide() {
    const g = this.stage(), sc = Game.scene, H = Game.home;
    if (g === 'invited') {
      if (sc === 'home') return { who: 'cat', text: '船长捎来字条：「来码头一趟。」出门去镇上吧！', rect: H && H.targetRect('door'), key: 'c3-door' };
      if (sc === 'city') return { who: 'cat', text: '船长一般在赏金猎人小屋，就是挂着悬赏板的那间！', el: Story._el('.town-loc[data-loc="bounty"]'), key: 'c3-bounty' };
      if (sc === 'fishing' || sc === 'bounty' || sc === 'zones') return null;
      return { who: 'cat', text: '船长在码头那边等我，先去「城市」。', el: Story._tab('city'), key: 'c3-tab' };
    }
    if (g === 'ready') {
      if (sc === 'home') return { who: 'cat', text: '修船的材料凑齐啦！快去码头找船长！', rect: H && H.targetRect('door'), key: 'c3r-door' };
      if (sc === 'city') return { who: 'cat', text: '去码头看看小鲸号！', el: Story._el('.town-loc[data-loc="zones"]'), key: 'c3r-dock' };
      if (sc === 'fishing') return null;
      if (sc !== 'zones' && sc !== 'bounty') return { who: 'cat', text: '材料齐了，回码头找船长！', el: Story._tab('city'), key: 'c3r-tab' };
    }
    return null;
  },
  /** Quest info for the quest log and card. */
  info() {
    const g = this.stage(), gs = Game.state, P = this.parts();
    const base = { n: 3, kicker: '第三章 · 远洋', title: '修好外公的小鲸号', who: 'captain' };
    if (g === 'done') return { ...base, status: 'done', doneDay: this.s.doneDay, objective: '小鲸号修好了，浅海滩涂和红树林已解锁。' };
    if (g === 'none') {
      const dl = this.daysLeft(), st = gs.story;
      const parts = [];
      if (dl != null) parts.push(dl > 0 ? `${dl} 天后` : '明天');
      parts.push(`探索分达到 ${CH3_REPAIR.triggerScore}（现在 ${gs.score}）`);
      return { ...base, status: st && st.done ? 'waiting' : 'locked', title: '远洋', objective: `${parts.join('，或')}，船长会来找你。` };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '船长捎来字条，去码头（赏金猎人小屋）找他。', tip: '城市地图上挂着悬赏板的小屋就是。' };
    const steps = [
      { id: 'coins', icon: 'coin', label: '修船费', cur: P.coins, max: CH3_REPAIR.coins, done: P.coinsOk, action: P.coinsOk ? null : { label: '交钱', fn: 'Chapter3.pay()', disabled: gs.coins <= 0 } },
      { id: 'scrap', icon: 'stone', label: '漂流木', cur: P.scrap, max: CH3_REPAIR.scrap, done: P.scrapOk, note: P.scrapOk ? '' : '在河川或浅海滩涂钓鱼时偶尔钩到' },
      { id: 'gift', icon: 'gift', label: '给船长的下酒菜', cur: P.gift, max: 1, done: P.giftOk, note: P.giftOk ? '' : '去赏金猎人小屋，送船长一条鱼' },
    ];
    if (g === 'ready') return { ...base, status: 'active', steps, objective: '材料凑齐了！回码头找船长。', tip: '船长正在码头擦船呢。' };
    return { ...base, status: 'active', steps, objective: `凑齐修船的三样东西（${this.partsDone()}/3）`, tip: NPC._pick(NPCS.captain.lines.ch3) };
  },
};

/* ---------- the little "found something" card (fishing) ---------- */
const JunkPop = {
  art(item, size = 56) {
    const t = item.tone || '#b48a5a', L = '#6b4a2e';
    const body = {
      wood: `<path d="M8 34 C10 26 20 22 34 22 L52 20 C56 20 58 24 56 28 L54 34 C52 40 46 42 38 42 L16 44 C10 44 7 40 8 34 Z" fill="${t}" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M14 33 Q28 29 50 27 M16 38 Q30 35 46 33" fill="none" stroke="${L}" stroke-width="1.2" opacity=".55" stroke-linecap="round"/><ellipse cx="44" cy="31" rx="3" ry="2" fill="none" stroke="${L}" stroke-width="1.1" opacity=".6"/>
        <path d="M30 22 q-4 -8 2 -12 M34 22 q2 -7 8 -8" fill="none" stroke="#6fa86a" stroke-width="2" stroke-linecap="round"/>`,
      rope: `<ellipse cx="32" cy="34" rx="20" ry="11" fill="none" stroke="${L}" stroke-width="7.5"/><ellipse cx="32" cy="34" rx="20" ry="11" fill="none" stroke="${t}" stroke-width="5"/>
        <ellipse cx="32" cy="34" rx="12" ry="6" fill="none" stroke="${L}" stroke-width="6.5"/><ellipse cx="32" cy="34" rx="12" ry="6" fill="none" stroke="${t}" stroke-width="4"/>
        <path d="M50 38 q6 4 8 12" fill="none" stroke="${t}" stroke-width="4" stroke-linecap="round"/><path d="M22 26 q-4 -6 0 -12" fill="none" stroke="#6fa86a" stroke-width="2" stroke-linecap="round"/>`,
      box: `<rect x="12" y="24" width="40" height="22" rx="3" fill="${t}" stroke="${L}" stroke-width="2"/><path d="M12 31 H52" stroke="${L}" stroke-width="1.6"/>
        <circle cx="20" cy="38" r="2" fill="#7d5532"/><circle cx="32" cy="38" r="2" fill="#7d5532"/><circle cx="44" cy="38" r="2" fill="#7d5532"/>
        <path d="M18 22 l2 -8 M26 22 l0 -9 M34 22 l3 -8" stroke="#a7a19a" stroke-width="2.4" stroke-linecap="round"/><path d="M15 20 h8 M23 13 h6 M33 14 h7" stroke="#a7a19a" stroke-width="2.4" stroke-linecap="round"/>`,
      wheel: `<circle cx="32" cy="32" r="16" fill="none" stroke="${L}" stroke-width="7"/><circle cx="32" cy="32" r="16" fill="none" stroke="${t}" stroke-width="4.5" stroke-dasharray="70 40"/>
        <circle cx="32" cy="32" r="5" fill="${t}" stroke="${L}" stroke-width="2"/><path d="M32 32 L32 8 M32 32 L52 22 M32 32 L48 50" stroke="${L}" stroke-width="3.4" stroke-linecap="round"/><path d="M32 32 L32 8 M32 32 L52 22 M32 32 L48 50" stroke="${t}" stroke-width="1.6" stroke-linecap="round"/>`,
    }[item.kind] || '';
    return `<svg viewBox="0 0 64 56" width="${size}" height="${size * 0.875}" aria-hidden="true" focusable="false"><ellipse cx="32" cy="50" rx="22" ry="3.4" fill="rgba(10,20,40,.16)"/>${body}</svg>`;
  },
  show(item, n) {
    let el = document.getElementById('p9-junk');
    if (!el) { el = document.createElement('div'); el.id = 'p9-junk'; el.setAttribute('aria-live', 'polite'); document.getElementById('game-shell').appendChild(el); }
    el.innerHTML = `<div class="jk-art">${this.art(item, 62)}</div><div class="jk-txt"><small>钩子上还挂着……</small><b>${_esc(item.name)}</b><span>${_esc(item.note)}</span></div>
      <div class="jk-count">${icon('boat', 14)}${n}/${CH3_REPAIR.scrap}</div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._t); this._t = setTimeout(() => el.classList.remove('show'), 3800);
  },
};

/* ==========================================================================
   CHAPTER 6 「传说之鱼」 — grandpa's legend
   Trigger: the morning after chapter 5 is won. The otter found three diary pages (CH6_DIARY_PAGES):
     ① metal — own a 七彩神仙 or 斗鱼 carrying the metallic allele M
     ② gen   — own a 七彩神仙 or 斗鱼 of generation ≥ 3
     ③ pair  — pair 七彩神仙 × 斗鱼 in the breeding room with ① and ② among the parents (BREED_CHART 8-9 → 12);
               the first 幻彩鱼 egg of that clutch is grandpa's fish (dragon scales D/D)
     ④ hatch — the egg hatches → cinematic in the breeding room
     ⑤ raise — feed the fry until it grows → grandpa's last letter → credits → chapter done
   ========================================================================== */
const Chapter6 = {
  get s() { return StoryChapters.st()?.ch6 || null; },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'quest' || g === 'hatched' || g === 'grown'; },
  done() { return this.stage() === 'done'; },
  maybeStart() {
    const st = StoryChapters.st(); if (!st || st.ch6) return false;
    const c5 = st.ch5;
    if (!c5 || c5.stage !== 'done' || !(c5.doneDay < StoryChapters.day())) return false;
    st.ch6 = { stage: 'invited', day: StoryChapters.day(), pages: [], steps: {}, cine: false, letter: false, credits: false };
    setTimeout(() => Game.notify('海獭博士发来急电：「快来研究所！！！我找到了不得了的东西！！」', 'achievement'), 700);
    Game._requestAutosave?.();
    GameBus.emit('story:chapter-start', 6);
    return true;
  },
  /** Diary pages the player holds. TODO(merge): with diving, return the fragments found in chests. */
  pagesFound() { return (this.s?.pages || []).map(id => CH6_DIARY_PAGES.find(p => p.id === id)).filter(Boolean); },
  onScene(sc) {
    const g = this.stage();
    if (g === 'invited' && sc === 'lab') this.intro();
    if (g === 'hatched' && sc === 'breed' && !this.s.cine) this.cinematic();
  },
  intro() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    StoryTalk.play([
      { who: 'otter', text: '{name}！！你、你快看这个！', mood: 'happy' },
      { who: 'otter', text: '我在整理你外公的旧实验箱，结果夹层里掉出来三页日记！' },
      { who: 'otter', text: '写的全是幻彩鱼！他追了一辈子的那条传说之鱼！' },
      { who: 'cat', text: '是外公的字……真的是外公的字。', mood: 'neutral' },
      { who: 'otter', text: '第一页：「会发光的鳞」。我推测是金属基因 M！显性的，一份就够！' },
      { who: 'otter', text: '第二页：「老血统」——至少养到第 3 代。' },
      { who: 'otter', text: '第三页画着两条鱼：七彩神仙和斗鱼。配对表上，它们正好能生出幻彩鱼！' },
      { who: 'otter', text: '从科学上讲，这非常、非常、非常令人兴奋！我们一起试试吧！', mood: 'happy' },
      { who: 'cat', text: '嗯！这次，换我来替外公找到它。', mood: 'happy' },
    ], {
      kicker: '第六章 · 传说之鱼', left: 'otter', ok: `${icon('dna', 18)}开始寻找传说之鱼`,
      onDone: () => {
        c.stage = 'quest'; c.pages = CH6_DIARY_PAGES.map(p => p.id);
        NPC._cur.otter = '日记我抄了一份放在任务里！先找一条带金属光泽的七彩神仙或斗鱼吧！';
        Game.notify('获得外公的日记残页 ×3（在「任务」和外公的日记里可以重读）', 'achievement');
        AudioManager.sfxAchievement?.();
        this.evalSteps(); QuestCard.update(true); Game._requestAutosave?.();
      },
    });
  },

  /* ---------- the recipe ---------- */
  _owned(gs = Game.state) {
    const br = gs.breedRoom || {};
    return [...(gs.tankFish || []), ...(gs.basket || []), br.fishA, br.fishB].filter(Boolean);
  },
  isParent(f) { return f && CH6_SPECIES.parents.includes(f.type); },
  hasMetal(f) { try { return genomeOf(f).SP.includes('M'); } catch (e) { return false; } },
  genOf(f) { return Math.max(f.generation || 1, f.gen || 1, f.genes?.gen || 1); },
  /** Does the breeding-room pair follow grandpa's recipe? */
  recipe(br = Game.state?.breedRoom) {
    const a = br?.fishA, b = br?.fishB;
    if (!a || !b) return { pair: false, metal: false, gen: false, ok: false };
    const types = [a.type, b.type].sort((x, y) => x - y).join('-');
    const pair = types === CH6_SPECIES.parents.slice().sort((x, y) => x - y).join('-');
    const metal = this.hasMetal(a) || this.hasMetal(b), gen = this.genOf(a) >= CH6_SPECIES.minGen || this.genOf(b) >= CH6_SPECIES.minGen;
    return { pair, metal, gen, ok: pair && metal && gen };
  },
  /** Latch the collected steps (moving fish around never un-checks them). */
  evalSteps() {
    const c = this.s; if (!c || c.stage !== 'quest') return;
    const S = c.steps || (c.steps = {}), own = this._owned().filter(f => this.isParent(f));
    let changed = false;
    if (!S.metal && own.some(f => this.hasMetal(f))) { S.metal = true; changed = true; Game.notify('外公的日记 ①「会发光的鳞」：找到带金属光泽的亲鱼了！', 'achievement'); }
    if (!S.gen && own.some(f => this.genOf(f) >= CH6_SPECIES.minGen)) { S.gen = true; changed = true; Game.notify('外公的日记 ②「老血统」：有了第 3 代的亲鱼！', 'achievement'); }
    if (changed) { AudioManager.sfxAchievement?.(); QuestCard.update(true); Game._requestAutosave?.(); }
  },
  /** Breeding room: new eggs of the recipe pair → grandpa's egg; it hatching → the cinematic. */
  _wrapBreed() {
    const orig = Game._checkBreedRoom;
    Game._checkBreedRoom = function (...a) {
      const br = this.state?.breedRoom, c = Chapter6.s;
      if (!br || !c || (c.stage !== 'quest' && c.stage !== 'hatched')) return orig.apply(this, a);
      const before = new Set(br.eggs || []), rec = Chapter6.recipe(br);
      const legendEggs = (br.eggs || []).filter(e => e.legend);
      const r = orig.apply(this, a);
      if (c.stage === 'quest' && rec.ok && !c.steps.pair) {
        const egg = (br.eggs || []).find(e => !before.has(e) && e.offType === CH6_SPECIES.legend);
        if (egg) {
          egg.legend = true;
          if (egg.genes && Array.isArray(egg.genes.SP)) egg.genes.SP = ['D', 'D']; // grandpa's fish: dragon scales
          c.steps.pair = true;
          if (!this._quietBreed) setTimeout(() => Game.notify('繁育室里有一枚卵在微微发光……外公说的，就是它吗？', 'achievement'), 400);
          QuestCard.update(true); this._requestAutosave?.();
        }
      }
      for (const e of legendEggs) if (e.hatched) {
        const fry = (br.fry || []).find(f => f.type === CH6_SPECIES.legend && f.parentA === e.parentA && f.parentB === e.parentB && !f.legend);
        if (fry) fry.legend = true;
        c.steps.hatch = true; c.stage = 'hatched';
        if (!this._quietBreed) setTimeout(() => Game.notify('繁育室里传来一阵光……快去看看！', 'achievement'), 300);
        this._requestAutosave?.();
        if (this.scene === 'breed') setTimeout(() => Chapter6.onScene('breed'), 900);
      }
      return r;
    };
    const origFeed = Game.feedFry;
    Game.feedFry = function (idx, ...a) {
      const br = this.state?.breedRoom, fry = br?.fry?.[idx], legend = !!(fry && fry.legend);
      const r = origFeed.call(this, idx, ...a);
      if (legend && !br.fry.includes(fry)) Chapter6.grown();
      return r;
    };
  },

  /* ---------- the cinematic (breeding room) ---------- */
  cinematic() {
    const c = this.s; if (!c || c.cine || StoryChapters.busy()) return;
    const br = Game.state.breedRoom || {}, fry = (br.fry || []).find(f => f.legend) || (br.fry || []).find(f => f.type === CH6_SPECIES.legend);
    let el = document.getElementById('p9-cine');
    if (!el) { el = document.createElement('div'); el.id = 'p9-cine'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '幻彩鱼诞生'); document.getElementById('game-shell').appendChild(el); }
    const thumb = fry ? UIManager._fishThumbOf({ type: CH6_SPECIES.legend, genes: fry.genes, colorVariant: fry.colorVariant, def: FISH_TYPES[CH6_SPECIES.legend], age: 9999, birthScale: 1 }, 360, 300, '') : UIManager._fishThumb(CH6_SPECIES.legend);
    el.className = '';
    el.innerHTML = `<canvas class="cn-burst"></canvas>
      <div class="cn-fish">${thumb}</div>
      <canvas class="cn-cat"></canvas>
      <div class="cn-lines"><p class="cn-l1">……！</p><p class="cn-l2">七种颜色……不，比七种还多。</p><p class="cn-l3">外公，我找到它了。</p></div>
      <div class="cn-title"><small>第六章 · 传说之鱼</small><b>幻彩鱼 诞生</b></div>
      <button class="btn btn-primary cn-ok">${icon('sparkle', 18)}好好把它养大</button>`;
    void el.offsetWidth; el.classList.add('show');
    Clock.hold('p9cine');
    AudioManager.stingRare?.(true);
    setTimeout(() => AudioManager.stingNewSpecies?.(), 2600);
    const burst = el.querySelector('.cn-burst'), cat = el.querySelector('.cn-cat'), t0 = performance.now();
    const motes = Array.from({ length: 70 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), v: 0.4 + Math.random() * 0.9, s: 1 + Math.random() * 2.6, h: Math.floor(Math.random() * 360) }));
    const draw = () => {
      if (!burst.isConnected || el.classList.contains('hidden')) return;
      const dpr = Math.min(2, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight, t = (performance.now() - t0) / 1000;
      if (burst.width !== Math.round(W * dpr)) { burst.width = Math.round(W * dpr); burst.height = Math.round(H * dpr); }
      const g = burst.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.4, grow = Math.min(1, t / 1.4), R = Math.hypot(W, H) * 0.75 * grow;
      // rays
      g.save(); g.translate(cx, cy); g.rotate(t * 0.12);
      for (let i = 0; i < 18; i++) {
        g.rotate(Math.PI * 2 / 18);
        const hue = (i * 20 + t * 40) % 360, w = 0.07 + 0.03 * Math.sin(t * 2 + i);
        const gr = g.createLinearGradient(0, 0, R, 0);
        gr.addColorStop(0, `hsla(${hue},90%,80%,${0.55 * grow})`); gr.addColorStop(1, `hsla(${hue},90%,70%,0)`);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(R, -R * w); g.lineTo(R, R * w); g.closePath(); g.fill();
      }
      g.restore();
      // core glow + flash
      const core = g.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.42);
      core.addColorStop(0, `rgba(255,255,240,${0.95 * grow})`); core.addColorStop(0.35, `rgba(255,236,200,${0.45 * grow})`); core.addColorStop(1, 'rgba(255,220,200,0)');
      g.fillStyle = core; g.fillRect(0, 0, W, H);
      if (t < 0.6) { g.fillStyle = `rgba(255,255,255,${0.9 * (1 - t / 0.6)})`; g.fillRect(0, 0, W, H); }
      // rising sparkles
      for (const m of motes) {
        const d = ((m.r + t * m.v * 0.18) % 1), rr = d * Math.min(W, H) * 0.7, x = cx + Math.cos(m.a + t * 0.2) * rr, y = cy + Math.sin(m.a + t * 0.2) * rr * 0.8 - d * 40;
        g.fillStyle = `hsla(${(m.h + t * 60) % 360},95%,82%,${(1 - d) * grow})`;
        g.beginPath(); g.arc(x, y, m.s * (1 - d * 0.5), 0, Math.PI * 2); g.fill();
      }
      // the amazed cat (bottom left)
      const cs = Math.min(1.9, Math.max(1.2, H / 420)), cw = 150 * cs;
      if (cat.width !== Math.round(cw * dpr)) { cat.width = cat.height = Math.round(cw * dpr); cat.style.width = cat.style.height = cw + 'px'; }
      const k = cat.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, cw, cw);
      Cat.draw(k, cw * 0.5, cw * 0.92, { pose: t < 3.2 ? 'sit' : 'hop', t, scale: cs * (t < 3.2 ? 1 : 0.98), facing: 1, mood: t < 3.2 ? 'tense' : 'happy' });
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    el.querySelector('.cn-ok').onclick = () => {
      el.classList.remove('show'); el.classList.add('hidden'); Clock.release('p9cine');
      c.cine = true;
      NPC._cur.otter = '幻彩鱼！！是真的幻彩鱼！！快、快喂它丰年虾，看它长大！';
      Game.notify('喂丰年虾，把小幻彩鱼养大吧', 'info');
      QuestCard.update(true); Game._requestAutosave?.();
    };
    GameBus.emit('story:cinematic', 'legend');
  },

  /* ---------- grown: letter → credits → done ---------- */
  grown() {
    const gs = Game.state, c = this.s; if (!c || c.stage === 'done' || c.stage === 'grown') return;
    c.steps.raise = true; c.cine = true;
    c.stage = 'grown';
    gs.pearls = (gs.pearls || 0) + CH6_REWARD.pearls; gs.coins += CH6_REWARD.coins;
    UIManager.updateHUD(); Game._autosave?.();
    setTimeout(() => this.resume(), 1400);
  },
  resume() {
    const c = this.s; if (!c || c.stage !== 'grown' || StoryChapters.busy()) return;
    if (!c.letter) return this.letter();
    if (!c.credits) return Credits.show(() => { c.credits = true; this.finish(); });
    this.finish();
  },
  letter() {
    const c = this.s, n = _p9n(), gs = Game.state;
    const legend = [...gs.basket, ...gs.tankFish].filter(f => f.type === CH6_SPECIES.legend).pop();
    const art = legend ? UIManager._fishThumbOf(legend, 240, 200, '') : UIManager._fishThumb(CH6_SPECIES.legend);
    const card = UIManager.p5Modal(`
      <div class="lt-paper p9-final-letter">
        <div class="p9fl-fish">${art}</div>
        <p class="lt-salute">亲爱的${_esc(n)}：</p>
        <p>如果你读到这封信，说明幻彩鱼已经在你的鱼缸里发光了吧。</p>
        <p>（这封信我托海獭博士保管。他答应我，不到那一天，绝不拆开——那孩子一定偷看过信封好几次。）</p>
        <p>其实，我找了一辈子也没找到它。后来才明白，我缺的不是鳞片，也不是血统，是一个愿意慢慢等、慢慢养的人。</p>
        <p>你做到了。</p>
        <p>船长说你钓鱼的样子像我，龟婆婆说你看鱼的眼神像我。可我想告诉你：你比我做得更好。</p>
        <p><b>外公为你骄傲。一直都是。</b></p>
        <p>大海很大，故事还长。累了就回家睡一觉，明天的潮水还会再来。</p>
        <p class="lt-sign">爱你的外公</p>
        <p class="lt-ps">P.S. 小鲸号的船舱里，我刻了你的名字。去看看吧。</p>
      </div>
      <div class="p5c-actions"><button class="btn btn-primary lt-close">${icon('heart', 18)}把信收好</button></div>`, 'p5-letter p9-letter-card', {
      onClose: () => { c.letter = true; Game._requestAutosave?.(); setTimeout(() => this.resume(), 500); },
    });
    if (!card) return;
    card.querySelector('.lt-close').onclick = () => UIManager.p5CloseModal();
    AudioManager.stingDaySummary?.();
    GameBus.emit('story:letter', 'grandpa-final');
  },
  finish() {
    const c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = StoryChapters.day();
    StoryChapters.banner('第六章 · 传说之鱼', '全章完成', '外公的水族馆，现在是你的水族馆了。海獭博士开始发布「传说委托」，继续你的故事吧！',
      `<span>${icon('pearl', 18)}+${CH6_REWARD.pearls}</span><span>${icon('coin', 18)}+${CH6_REWARD.coins}</span><span>${icon('star', 18)}传说委托</span>`);
    NPC._cur.otter = '研究所开放「传说委托」啦！★★★★ 的梦想鱼，敢不敢挑战？';
    QuestCard.update(true); Game._autosave?.();
    GameBus.emit('story:chapter', 6);
  },

  guide() {
    const g = this.stage(), sc = Game.scene, H = Game.home;
    if (g === 'invited') {
      if (sc === 'home') return { who: 'cat', text: '海獭博士好像找到了什么！出门去研究所吧。', rect: H && H.targetRect('door'), key: 'c6-door' };
      if (sc === 'city') return { who: 'cat', text: '去海洋研究所找海獭博士！', el: Story._el('.town-loc[data-loc="lab"]'), key: 'c6-lab' };
      if (sc === 'fishing' || sc === 'lab') return null;
      return { who: 'cat', text: '海獭博士在研究所等我。', el: Story._tab('city'), key: 'c6-tab' };
    }
    if (g === 'hatched' && !this.s.cine && sc !== 'breed' && sc !== 'fishing') return { who: 'cat', text: '繁育室里好像在发光……快去看看！', el: Story._tab('breed'), key: 'c6-glow' };
    if (g === 'hatched' && this.s.cine && sc === 'breed') return { who: 'otter', text: '打开下面的「配对」面板，用丰年虾喂它，喂饱五次就长大啦！', el: Story._el('.menu-btn[data-panel="breed"]'), key: 'c6-feed', above: true }; // V6-U1: 繁育 → 配对
    return null;
  },
  info() {
    const g = this.stage(), S = this.s?.steps || {}, base = { n: 6, kicker: '第六章 · 传说之鱼', title: '外公的幻彩鱼', who: 'otter' };
    if (g === 'done') return { ...base, status: 'done', doneDay: this.s.doneDay, objective: '幻彩鱼诞生了。外公为你骄傲。', pages: this.pagesFound() };
    if (g === 'none') {
      const c5 = StoryChapters.st()?.ch5;
      return { ...base, status: 'locked', title: '传说之鱼', objective: c5 && c5.stage === 'done' ? '明天早上，海獭博士会有大发现……' : '赢下评比之夜之后开启。' };
    }
    if (g === 'invited') return { ...base, status: 'active', objective: '海獭博士找到了外公的日记残页！去海洋研究所。' };
    const rec = this.recipe();
    const steps = [
      { id: 'metal', icon: 'sparkle', label: '带金属光泽的七彩神仙或斗鱼', done: !!S.metal, note: S.metal ? '' : '金属基因 M（显性）。钓或繁育都行' },
      { id: 'gen', icon: 'dna', label: '第 3 代以上的七彩神仙或斗鱼', done: !!S.gen, note: S.gen ? '' : '同种连续繁育两次就是第 3 代' },
      { id: 'pair', icon: 'breed', label: '七彩神仙 × 斗鱼 放进繁育室', done: !!S.pair, note: S.pair ? '' : rec.ok ? '配方正确！等它们产卵（明早）' : rec.pair ? `还差：${[!rec.metal && '金属光泽', !rec.gen && '第3代血统'].filter(Boolean).join('、')}` : '亲鱼里要有金属光泽和第 3 代' },
      { id: 'hatch', icon: 'egg', label: '等待发光的卵孵化', done: !!S.hatch },
      { id: 'raise', icon: 'fry', label: '把小幻彩鱼养大', done: !!S.raise, note: S.hatch && !S.raise ? '在繁育室喂丰年虾' : '' },
    ];
    const next = steps.find(s => !s.done);
    return { ...base, status: 'active', steps, pages: this.pagesFound(), objective: next ? next.label : '……', tip: NPC._pick(NPCS.otter.lines.ch6) };
  },
};

/* ---------- credits ---------- */
const Credits = {
  CAST: [
    { id: 'cat', name: '{name}', role: '水族馆馆长 · 你' },
    { id: 'captain', name: '铁钩船长', role: '钓鱼导师 · 小鲸号的修理工' },
    { id: 'octopus', name: '章鱼店长', role: '商场老板 · 八只手找零' },
    { id: 'turtle', name: '龟婆婆', role: '水族市场 · 摆摊五十年' },
    { id: 'otter', name: '海獭博士', role: '基因导师 · 偷看过信封' },
    { id: 'shark', name: '鲨老板', role: '鲨鲨海洋世界 · 最好的对手' },
    { id: 'mayor', name: '兔子镇长', role: '评比之夜 · 首席评委' },
  ],
  show(onDone) {
    let el = document.getElementById('p9-credits');
    if (!el) { el = document.createElement('div'); el.id = 'p9-credits'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '制作名单'); document.getElementById('game-shell').appendChild(el); }
    const cast = this.CAST.map(c => `<div class="cr-row">
        <div class="cr-face" style="background:${Portraits.BG[c.id] || '#eef'}">${c.id === 'cat' ? '<canvas class="cr-cat"></canvas>' : Portraits.svg(c.id, { size: 72, mood: 'happy' })}</div>
        <div class="cr-who"><b>${_esc(_p9fmt(c.name))}</b><small>${_esc(c.role)}</small></div></div>`).join('');
    const pages = CH6_DIARY_PAGES.map(p => `<p class="cr-quote">“${_esc(p.body)}”</p>`).join('');
    el.className = '';
    el.innerHTML = `<div class="cr-card">
      <div class="cr-scroll"><div class="cr-roll">
        <div class="cr-logo"><span>${icon('fish', 34)}</span><b>深海水族馆</b><small>AQUAWORLD</small></div>
        <div class="cr-h">登场角色</div>${cast}
        <div class="cr-h">还有</div>
        <div class="cr-row cr-grandpa"><div class="cr-face cr-gp">${icon('boat', 34)}</div><div class="cr-who"><b>外公</b><small>在远方的船上，为你骄傲</small></div></div>
        <div class="cr-h">外公的日记</div>${pages}
        <div class="cr-end"><b>感谢游玩</b><small>故事告一段落，水族馆的日子还在继续。</small></div>
      </div></div>
      <div class="cr-next">
        <div class="cr-tip">${icon('star', 16)}<span><b>接下来</b>海洋研究所开放了「传说委托」（★★★★），用你的幻彩鱼血统挑战更难的梦想鱼；继续钓鱼、繁育、经营，把水族馆升到五星吧！</span></div>
        <button class="btn btn-primary cr-go">${icon('fish', 18)}继续游玩</button>
      </div></div>`;
    void el.offsetWidth; el.classList.add('show');
    Clock.hold('p9credits');
    AudioManager.stingChapter?.();
    const cv = el.querySelector('.cr-cat');
    const loop = () => { if (!cv || !cv.isConnected || el.classList.contains('hidden')) return; Portraits.cat(cv, 72, 'happy'); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    el.querySelector('.cr-go').onclick = () => { el.classList.remove('show'); el.classList.add('hidden'); Clock.release('p9credits'); onDone && onDone(); };
  },
};

/* ==========================================================================
   QUEST CARD — the current chapter's objective on the home screen and in the dock header
   ========================================================================== */
const QuestCard = {
  _el: null, _sig: '',
  current() {
    if (typeof Story !== 'undefined' && Story.active()) return null; // the tutorial has its own guide
    const list = [typeof Chapter8 !== 'undefined' ? Chapter8.info() : null, typeof Chapter7 !== 'undefined' ? Chapter7.info() : null, Chapter6.info(), typeof Chapter5 !== 'undefined' ? Chapter5.info() : null, Chapter3.info()].filter(i => i && i.status === 'active');
    return list[0] || null;
  },
  update(force) {
    const sc = Game.state ? Game.scene : null;
    const where = sc === 'home' ? 'home' : sc === 'zones' ? 'zones' : null;
    const info = where && !Game._sleeping ? this.current() : null;
    if (!info) { if (this._el) this._el.classList.add('hidden'); this._sig = ''; return; }
    if (!this._el) {
      this._el = document.createElement('div'); this._el.id = 'p9-quest-card'; this._el.className = 'hidden';
      this._el.setAttribute('role', 'button'); this._el.setAttribute('tabindex', '0'); this._el.setAttribute('aria-label', '任务');
      this._el.setAttribute('onclick', "UIManager.openPanel('quest')");
    }
    const host = where === 'zones' ? document.querySelector('#zone-view .zone-water-header') : document.getElementById('viewport');
    if (host && this._el.parentElement !== host) host.appendChild(this._el);
    this._el.dataset.where = where;
    const done = (info.steps || []).filter(s => s.done).length, total = (info.steps || []).length;
    const sig = JSON.stringify([where, info.kicker, info.objective, (info.steps || []).map(s => [s.cur, s.done, !!s.action?.disabled]), info.countdown, info.vs]);
    if (sig !== this._sig || force) {
      this._sig = sig;
      const rows = (info.steps || []).map(s => {
        const pct = s.max ? Math.round(Math.min(1, (s.cur || 0) / s.max) * 100) : (s.done ? 100 : 0);
        const num = s.max ? `${s.cur || 0}/${s.max}` : s.done ? '' : '';
        const act = s.action && !s.done ? `<button class="btn btn-sm qc-act" onclick="event.stopPropagation();${s.action.fn}" ${s.action.disabled ? 'disabled' : ''}>${_esc(s.action.label)}</button>` : '';
        return `<div class="qc-row${s.done ? ' done' : ''}"><span class="qc-ic">${s.done ? icon('check', 14) : icon(s.icon, 14)}</span><span class="qc-lbl">${_esc(s.label)}</span>${s.max ? `<span class="qc-bar"><i style="width:${pct}%"></i></span><span class="qc-num">${num}</span>` : ''}${act}</div>`;
      }).join('');
      const extra = info.vs ? `<div class="qc-vs">${info.vs.map(v => `<span class="qc-vsr${v.you >= v.rival ? ' ahead' : ''}"><small>${v.label}</small><b>${v.you}</b><i>/ ${v.rival}</i></span>`).join('')}</div>` : '';
      this._el.innerHTML = `<div class="qc-head"><span class="qc-kick">${icon('star', 13)}${_esc(info.kicker)}</span><span class="qc-open">任务 ›</span></div>
        <div class="qc-title">${_esc(info.title)}</div>
        <div class="qc-obj">${_esc(info.countdown || info.objective)}</div>
        ${rows ? `<div class="qc-rows">${rows}</div>` : ''}${extra}
        <div class="qc-mini">${icon('star', 14)}<b>${_esc(info.title)}</b>${total ? `<span>${done}/${total}</span>` : ''}</div>`;
    }
    this._el.classList.remove('hidden');
  },
};

/* ==========================================================================
   HOOKS
   ========================================================================== */
(() => {
  // grandpa's diary page 3 opens with chapter 6
  const pg = typeof P5_DIARY !== 'undefined' ? P5_DIARY.find(d => d.title === '关于那条鱼') : null;
  if (pg) {
    pg.need = gs => !!(gs.story?.ch6 && (gs.story.ch6.pages || []).length);
    pg.body = CH6_DIARY_PAGES.map(p => `「${p.title}」${p.body}`).join('<br><br>');
  }
  // the guide bubble: chapters 3/5/6 speak when the tutorial is not running; overlays silence it
  const origRender = Story._render;
  Story._render = function (g) {
    if (StoryChapters.busy()) g = null;
    else if (!g && Game.state && !Story.active()) g = StoryChapters.guide();
    return origRender.call(this, g);
  };
  // junk on the hook (river / beach) while the boat repair runs
  const FP = FishingScene.prototype, origCommit = FP._commitCatch;
  FP._commitCatch = function (fish) {
    const info = origCommit.call(this, fish);
    try { const j = Chapter3.onCatch(this, fish); if (j && info) info.junk = j; } catch (e) { console.warn('ch3 junk', e); }
    return info;
  };
  // a gift to the captain counts toward the repair
  const origGive = NPC.give;
  NPC.give = function (id, key) { const r = origGive.call(this, id, key); if (r) Chapter3.onGift(id); return r; };
  // the score route can start chapter 3
  const origScore = Game._addScore;
  Game._addScore = function (...a) { const r = origScore.apply(this, a); try { StoryChapters.check(); } catch (e) { console.warn(e); } return r; };
  // sea chart: story route on the locked 浅海滩涂 / 红树林 labels
  const origZones = UIManager._refreshZoneView;
  UIManager._refreshZoneView = function (gs, ...a) {
    const r = origZones.call(this, gs, ...a);
    try {
      if (gs && !Chapter3.done()) for (const id of CH3_REPAIR.unlockZones) {
        const g = document.querySelector(`#zone-view .chart-zone[data-zone="${id}"]`);
        if (!g || !g.classList.contains('zone-blob-locked')) continue;
        g.setAttribute('onclick', `StoryChapters.lockedZone('${id}')`);
        const sub = g.querySelector('.zc-sub'), z = FISHING_ZONES.find(x => x.id === id);
        if (sub && z) sub.textContent = `修好小鲸号 · 或探索分 ${z.unlockScore}`;
      }
    } catch (e) { console.warn('ch3 chart', e); }
    QuestCard.update(true);
    return r;
  };
  Chapter6._wrapBreed();
  // lab: after the finale, a weekly ★★★★ 传说委托 (a 幻彩鱼 with a rare trait, 3rd generation+)
  if (typeof Lab !== 'undefined') {
    const origEnsure = Lab.ensure;
    Lab.ensure = function (gs = Game.state) {
      const quests = origEnsure.call(this, gs), L = this.state(gs);
      if (!L || !Chapter6.done() || quests.some(q => q.legend)) return quests;
      const rnd = _seededRand((L.week * 104729 + (L.salt || 1)) | 0), T3 = Object.keys(DREAM_TRAITS).filter(k => DREAM_TRAITS[k] === 3);
      const tr = T3[Math.floor(rnd() * T3.length)];
      quests.push({ id: `w${L.week}legend`, legend: true, tier: 4, species: CH6_SPECIES.legend, traits: [tr], color: null, minGen: 3,
        reward: { coins: 2400, pearls: 8, pts: 8, item: 'lucky_gene' }, done: false });
      return quests;
    };
  }
  // start / scene / day events
  const origStart = Game._startGame;
  Game._startGame = function (...a) {
    const r = origStart.apply(this, a);
    StoryTalk.close(false);
    for (const id of ['p9-contest', 'p9-cine', 'p9-credits']) document.getElementById(id)?.classList.add('hidden');
    for (const h of ['p9talk', 'p9cine', 'p9credits', 'contest']) Clock.release(h);
    setTimeout(() => { if (!Game.state) return; StoryChapters.check(); StoryChapters.resume(); StoryChapters.onScene(Game.scene); QuestCard.update(true); }, 1600);
    return r;
  };
  GameBus.on('day:start', () => setTimeout(() => { StoryChapters.check(); StoryChapters.resume(); }, 1200));
  GameBus.on('scene', sc => { StoryChapters.onScene(sc); QuestCard.update(true); });
  GameBus.on('story:chapter', () => setTimeout(() => StoryChapters.check(), 400));
  setInterval(() => { try { StoryChapters.tick(); } catch (e) { console.warn('p9 tick', e); } }, 1000);
})();
