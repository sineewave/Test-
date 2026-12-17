'use strict';
// AquaWorld — 第一章「初到小镇」剧情与新手引导（阶段 5）
/* ============================================
   STORY / ONBOARDING
   gs.story = { step, letterRead, done, skipped, tips:{} }
   Steps: letter → door → dock → cast → catch → tank → watch → done
     ① read grandpa's letter          ② out the door to town
     ③ 码头, then pick 河川             ④ first cast (Captain: hold/release · bite tap · reel tension)
     ⑤ catch a fish, put it in the basket
     ⑥ put it into the tank           ⑦ watch it swim → chapter complete
   Steps advance from game events (GameBus + wrapped Game / FishingScene methods). The guide is a
   speech bubble plus a soft pulsing ring over the target element or canvas region; it never takes
   pointer events away from the game and never blocks programmatic scene switches.
   ============================================ */
const STORY_STEPS = ['letter', 'door', 'dock', 'cast', 'catch', 'tank', 'watch', 'done'];
const STORY_REWARD = { coins: 200, item: 'lucky_bait', itemName: '幸运鱼饵' };
const STORY_TUTORIAL_FISH = 1; // 金鱼: gentle fighter, tankable, lives in 河川

const Story = {
  _raf: null, _lastKey: '', _watchT: 0, _focused: {},

  ensure(gs) {
    if (!gs.story || typeof gs.story !== 'object') gs.story = { step: 'letter', letterRead: false, done: false, tips: {} };
    const s = gs.story;
    if (!STORY_STEPS.includes(s.step)) s.step = s.done ? 'done' : 'letter';
    if (s.done) s.step = 'done';
    if (!s.tips) s.tips = {};
    return s;
  },
  get s() { return Game.state && Game.state.story; },
  active() { const s = this.s; return !!(s && !s.done && s.step !== 'done'); },
  step() { return this.s ? this.s.step : 'done'; },
  go(step) {
    const s = this.s; if (!s || s.done) return;
    if (STORY_STEPS.indexOf(step) <= STORY_STEPS.indexOf(s.step) && step !== 'cast') return; // only forward (cast may be re-entered)
    s.step = step; this._lastKey = ''; this._watchT = 0;
    GameBus.emit('story:step', step);
    Game._requestAutosave?.();
  },
  skip() {
    const s = this.s; if (!s) return;
    s.done = true; s.skipped = true; s.step = 'done'; s.letterRead = true; s.doneDay = Clock.state().day;
    this._hide();
    Game.notify('已跳过新手引导，自由探索吧！', 'info');
    Game._requestAutosave?.();
  },

  /* ---------- start / chapter complete ---------- */
  onStart() {
    this._hide();
    if (!this.active()) return;
    if (this.step() === 'letter') setTimeout(() => this._openLetter(), 700);
  },
  _openLetter() {
    if (!this.active() || this.step() !== 'letter' || !Game.state) return;
    const st = this.s;
    UIManager.openLetters({ naming: !st.named, first: true, onClose: () => { st.letterRead = true; this.go('door'); } });
  },
  complete() {
    const gs = Game.state, s = this.s; if (!s || s.done) return;
    s.done = true; s.step = 'done'; s.doneDay = Clock.state().day; // chapter 2's letter comes the next morning
    gs.coins += STORY_REWARD.coins;
    const inv = gs.inventory || (gs.inventory = {});
    const max = (SHOP_ITEMS.find(i => i.id === STORY_REWARD.item) || {}).maxOwn || 3;
    const gotItem = (inv[STORY_REWARD.item] || 0) < max;
    if (gotItem) inv[STORY_REWARD.item] = (inv[STORY_REWARD.item] || 0) + 1;
    this._hide();
    this._banner(gotItem);
    AudioManager.stingChapter?.();
    UIManager.updateHUD();
    Game._autosave?.();
    // phase 9C: the tutorial used to end with no next step at all
    setTimeout(() => { if (['tank', 'home'].includes(Game.scene)) this.say({ who: 'cat', text: '今天还早！再去码头钓几条鱼，卖鱼换金币、逛逛商场吧。天黑前回家睡觉，明天也许会有新的信哦。', ms: 9000 }); }, 7600);
    GameBus.emit('story:chapter', 1);
  },
  _banner(gotItem, o = {}) {
    let el = document.getElementById('story-banner');
    if (!el) { el = document.createElement('div'); el.id = 'story-banner'; document.getElementById('game-shell').appendChild(el); }
    el.innerHTML = `<div class="sb-inner">
      <div class="sb-kicker">${o.kicker || '第一章 · 初到小镇'}</div>
      <div class="sb-title">${o.title || '第一章 完成'}</div>
      <div class="sb-sub">${o.sub || '水族馆正式开张啦！外公一定会为你骄傲的。'}</div>
      <div class="sb-rewards">${o.rewards || `<span>${icon('coin', 18)}+${STORY_REWARD.coins}</span>${gotItem ? `<span>${icon('bait', 18)}${STORY_REWARD.itemName} ×1</span>` : ''}`}</div>
      <button class="btn btn-primary sb-ok">太好了！</button></div>`;
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    const close = () => { el.classList.remove('show'); setTimeout(() => el.classList.add('hidden'), 400); };
    el.querySelector('.sb-ok').onclick = close;
    clearTimeout(this._bannerT); this._bannerT = setTimeout(close, 7000);
  },

  /* ---------- per-frame: advance + guide ---------- */
  _tick() {
    this._raf = requestAnimationFrame(() => this._tick());
    if (!Game.state) { this._hide(); return; }
    const title = document.getElementById('title-screen');
    if (title && !title.classList.contains('hidden')) { this._hide(); return; }
    let g = null;
    if (this.active()) { this._advance(); g = this.active() ? this._guide() : null; }
    else if (typeof Chapter2 !== 'undefined' && Chapter2.active()) g = Chapter2.guide();       // phase 6
    else if (typeof Chapter4 !== 'undefined' && Chapter4.active()) g = Chapter4.guide();       // phase 8
    if (!g && this._sayG && performance.now() < this._sayG.until && Game.scene === this._sayG.scene) g = this._sayG;
    this._render(g);
  },
  /** Phase 6: a short-lived line in the same bubble (NPC chat, the cat's replies). Story guidance wins. */
  say({ who = 'cat', text, el = null, ms = 3000, mood = 'neutral' }) {
    this._sayG = { who, text, el, key: 'say' + performance.now(), until: performance.now() + ms, scene: Game.scene, bottom: !el, mood };
  },
  _advance() {
    if (this.step() !== 'watch' || Game.scene !== 'tank') this._watchLast = 0;
    const st = this.step(), sc = Game.scene, F = Game.fishing;
    if (st === 'door' && sc !== 'home' && sc !== 'tank' && sc !== 'breed') this.go('dock');
    else if (st === 'dock' && sc === 'fishing') this.go('cast');
    else if (st === 'cast' && sc === 'fishing' && F && (F.state === 'land' || F.state === 'reveal')) this.go('catch');
    else if (st === 'watch' && sc === 'tank' && !UIManager.active) {
      const now = performance.now(); this._watchT += Math.min(0.1, (now - (this._watchLast || now)) / 1000); this._watchLast = now;
      if (this._watchT > 5) this.complete();
    }
  },
  _el(sel) { const e = document.querySelector(sel); return e && e.offsetParent !== null ? e : null; },
  _tab(s) { return this._el(`.scene-tab[data-scene="${s}"]`); },
  /** What to point at now: { who, text, el | rect(canvas) }. */
  _guide() {
    const st = this.step(), sc = Game.scene, gs = Game.state, F = Game.fishing, H = Game.home;
    const n = gs.player?.name || '团子';
    if (UIManager.active && !(st === 'tank' && UIManager.active === 'basket')) return null; // panels: stay out of the way
    if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return null;
    switch (st) {
      case 'letter': return null;
      case 'door':
        if (sc === 'home') { this._focusOnce('door'); return { who: 'cat', text: '外公说铁钩船长在码头等我。先出门去镇上看看吧！', rect: H && H.targetRect('door'), key: 'door' }; }
        return { who: 'cat', text: '去镇上看看吧！', el: this._tab('city'), key: 'door-tab' };
      case 'dock':
        if (sc === 'city') return { who: 'cat', text: '码头在海边，就是那个船锚的标记！', el: this._el('.map-pin[onclick*="zones"]'), key: 'dock-pin' };
        if (sc === 'zones') return { who: 'captain', text: '哟，你就是老伙计的小猫？上船！咱们先去「河川」练练手。', el: this._el('.zone-blob[onclick*="river"]'), key: 'river' };
        if (sc === 'home') return { who: 'cat', text: '码头在镇上，先出门吧！', rect: H && H.targetRect('door'), key: 'dock-door' };
        return { who: 'cat', text: '码头在镇上，先去「城市」吧。', el: this._tab('city'), key: 'dock-tab' };
      case 'cast': case 'catch': {
        if (sc !== 'fishing') return { who: 'captain', text: '鱼可不会自己跳上岸！回码头出海吧。', el: this._tab('fishing'), key: 'back-fish' };
        const fs = F.state, G = F._geo();
        if (fs === 'reveal' && F.reveal && F.reveal.buttons[0]) { const b = F.reveal.buttons[0]; return { who: 'captain', text: '漂亮！点「放入鱼篮」，把它带回家。', rect: { x: b.x, y: b.y, w: b.w, h: b.h }, key: 'keep', top: true }; }
        if (fs === 'fight') { this._tip('fight'); return { who: 'captain', text: '按住收线，松开放线！看着张力条，别让它冲进红区。', key: 'fight', bottom: true }; }
        if (fs === 'bite') { this._tip('bite'); return { who: 'captain', text: '沉下去了！快——点一下提竿！', rect: F.bobber ? { x: F.bobber.x - 30, y: F.bobber.y - 30, w: 60, h: 60 } : null, key: 'bite' }; }
        if (fs === 'wait' || fs === 'cast') return { who: 'captain', text: '盯着浮漂……轻轻点两下是在试探，别急，等它沉下去！', rect: F.bobber ? { x: F.bobber.x - 26, y: F.bobber.y - 26, w: 52, h: 52 } : null, key: 'wait' };
        if (fs === 'lost') return { who: 'captain', text: '跑了？没事，钓鱼的人谁没丢过鱼。再来一竿！', key: 'lost', bottom: true };
        return { who: 'captain', text: '按住屏幕蓄力，松开就抛竿。蓄得越满抛得越远，远处水深，大鱼也多！', rect: { x: G.castMin, y: G.waterY - 20, w: G.castMax - G.castMin, h: (G.floorY - G.waterY) * 0.6 }, key: 'hold', bottom: true };
      }
      case 'tank': {
        const has = gs.basket.some(f => f.def && f.def.tankable);
        if (!has) { this.s.step = 'cast'; return null; }
        if (sc === 'fishing') return { who: 'cat', text: '钓到啦！我们坐船回家，把它放进鱼缸吧～', el: this._el('#home-btn'), key: 'gohome', above: true };
        if (UIManager.active === 'basket') {
          const b = [...document.querySelectorAll('#panel-basket button')].find(x => /toTank/.test(x.getAttribute('onclick') || ''));
          return { who: 'cat', text: '点「入缸」，让它住进新家！', el: b && b.offsetParent ? b : null, key: 'totank' };
        }
        if (sc === 'home' || sc === 'tank' || sc === 'breed') return { who: 'cat', text: `打开鱼篮，把${this._fishName()}放进鱼缸吧。`, el: this._el('.menu-btn[data-panel="basket"]'), key: 'basket', above: true };
        return { who: 'cat', text: '回家把它放进鱼缸吧！', el: this._tab('home'), key: 'tab-home' };
      }
      case 'watch':
        if (sc === 'tank') return { who: 'cat', text: `看，它在新家游得好开心……${n}的水族馆，正式开张啦。`, key: 'watching', bottom: true };
        if (sc === 'home') { this._focusOnce('arch'); return { who: 'cat', text: '去鱼缸看看它吧！', rect: H && H.targetRect('arch'), key: 'arch' }; }
        return { who: 'cat', text: '去鱼缸看看它吧！', el: this._tab('tank'), key: 'tab-tank' };
    }
    return null;
  },
  _fishName() { const f = Game.state.basket.find(x => x.def && x.def.tankable); return f ? f.def.name : '它'; },
  _tip(k) { const s = this.s; if (s && !s.tips[k]) { s.tips[k] = true; } },
  _focusOnce(name) {
    if (!Game.home) return;
    // phase 9C: also re-pan when the target has drifted off screen (the ring pointed at nothing on phones)
    const r = Game.home.targetRect(name), W = Game.canvas?.logicalW || 0;
    const off = r && W && (r.x + r.w * 0.5 < 0 || r.x + r.w * 0.5 > W);
    if (!this._focused[name] || (off && !(Game.home.cam.manualT > 0))) { this._focused[name] = true; Game.home.focus(name); }
  },

  /* ---------- DOM: ring + bubble ---------- */
  _ensureDom() {
    if (this._ring) return;
    const shell = document.getElementById('game-shell');
    this._ring = document.createElement('div'); this._ring.id = 'story-ring'; this._ring.className = 'hidden';
    this._bub = document.createElement('div'); this._bub.id = 'story-bubble'; this._bub.className = 'hidden';
    this._bub.innerHTML = `<div class="stb-av"></div><div class="stb-main"><div class="stb-name"></div><div class="stb-text"></div></div>`;
    shell.appendChild(this._ring); shell.appendChild(this._bub);
    this._catCv = document.createElement('canvas');
  },
  /** Bubble avatar for a speaker: the cat (canvas) or a town NPC portrait (phase 6). */
  _avatar(av, who) {
    if (who === 'cat') { av.appendChild(this._catCv); av.style.background = ''; return; }
    av.innerHTML = typeof Portraits !== 'undefined' ? Portraits.svg(who, { size: 56, mood: 'talk', cls: 'stb-npc' }) : icon('dock', 28);
    av.style.background = (typeof Portraits !== 'undefined' && Portraits.BG[who]) || '';
  },
  _hide() { if (this._ring) { this._ring.classList.add('hidden'); this._bub.classList.add('hidden'); } this._lastKey = ''; },
  _render(g) {
    this._ensureDom();
    if (!g) { this._hide(); return; }
    const shell = document.getElementById('game-shell').getBoundingClientRect();
    // target rect in client coords
    let r = null;
    if (g.el) { const b = g.el.getBoundingClientRect(); if (b.width) r = { x: b.left, y: b.top, w: b.width, h: b.height }; }
    else if (g.rect) { const c = Game.canvas.getBoundingClientRect(); r = { x: c.left + g.rect.x, y: c.top + g.rect.y, w: g.rect.w, h: g.rect.h }; }
    const ring = this._ring, bub = this._bub;
    if (r) {
      const pad = 6;
      ring.style.left = (r.x - shell.left - pad) + 'px'; ring.style.top = (r.y - shell.top - pad) + 'px';
      ring.style.width = (r.w + pad * 2) + 'px'; ring.style.height = (r.h + pad * 2) + 'px';
      ring.style.borderRadius = Math.min(28, Math.min(r.w, r.h) / 2 + pad) + 'px';
      ring.classList.remove('hidden');
    } else ring.classList.add('hidden');
    // bubble content (rebuilt only when the step text changes)
    const key = g.key + g.text;
    if (key !== this._lastKey) {
      this._lastKey = key;
      const av = bub.querySelector('.stb-av');
      av.innerHTML = ''; av.className = 'stb-av ' + g.who;
      this._avatar(av, g.who);
      bub.querySelector('.stb-name').textContent = g.who === 'cat' ? (Game.state.player?.name || '团子') : ((typeof NPCS !== 'undefined' && NPCS[g.who]?.name) || '铁钩船长');
      bub.querySelector('.stb-text').textContent = g.text;
      bub.classList.remove('hidden'); bub.classList.remove('pop'); void bub.offsetWidth; bub.classList.add('pop');
    }
    // cat avatar animation
    if (g.who === 'cat') {
      const cv = this._catCv, dpr = devicePixelRatio || 1;
      if (cv.width !== 52 * dpr) { cv.width = 52 * dpr; cv.height = 52 * dpr; cv.style.width = cv.style.height = '52px'; }
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, 52, 52);
      Cat.portrait(c, 26, 28, 40, { t: performance.now() / 1000, mood: g.key === 'watching' ? 'happy' : (g.mood || 'neutral') });
    }
    // position: near the target, else above the bottom bar
    const bw = Math.min(380, shell.width - 24), bh = bub.offsetHeight || 80;
    let bx, by;
    if (g.top) {
      // pinned under the top bar so it never covers the card's stats
      bx = shell.width / 2 - bw / 2; by = 64;
    } else if (r && !g.bottom) {
      bx = r.x + r.w / 2 - shell.left - bw / 2;
      const below = r.y + r.h - shell.top + 16, above = r.y - shell.top - bh - 16;
      by = (g.above || below + bh > shell.height - 80) && above > 64 ? above : below;
      if (by + bh > shell.height - 76) by = Math.max(64, above);
    } else if (Game.scene === 'dive' && document.getElementById('dive-hud')) {
      // V4-Q: a dive keeps its action buttons and joystick at the bottom: dialogue goes up top, under the HUD's top row
      bx = shell.width / 2 - bw / 2; by = 64;
      for (const e of document.querySelectorAll('#dive-hud .dv-top, #dive-hud .dv-surface, #dive-hud .dv-warn, #dive-hud .dv-photo')) {
        if (e.classList.contains('hidden') || !e.offsetParent) continue;
        const b = e.getBoundingClientRect(); if (b.height && b.top - shell.top < shell.height * 0.4) by = Math.max(by, b.bottom - shell.top + 8);
      }
    } else {
      bx = shell.width / 2 - bw / 2;
      by = shell.height - (document.getElementById('menu-bar')?.offsetHeight || 64) - bh - 84;
    }
    // V4-Q: never over a scene's header bar (sub-scene headers, the aquarium hall's): drop below it
    if (!g.top) for (const h of document.querySelectorAll('.sub-scene-header, #v4b-expo .vx-head, .hb-head')) { // V5-Q: + the harbor header
      if (!h.offsetParent) continue;
      const hb = h.getBoundingClientRect(); if (!hb.height) continue;
      const top = hb.top - shell.top, bot = hb.bottom - shell.top, y = Math.max(64, by);
      if (y < bot && y + bh > top) by = bot + 8;
    }
    bx = Math.max(12, Math.min(shell.width - bw - 12, bx));
    bub.style.width = bw + 'px'; bub.style.left = bx + 'px'; bub.style.top = Math.max(64, by) + 'px';
  },
};

/* ---------- hooks ---------- */
(() => {
  // Story state is filled in Game._p5InitState (→ Story.ensure); start the guide after each _startGame.
  const origStart = Game._startGame;
  Game._startGame = function (...a) { const r = origStart.apply(this, a); Story._focused = {}; Story.onStart(); return r; };
  // ⑥ into the tank
  const origToTank = Game.toTank;
  Game.toTank = function (idx) {
    const n = this.state.tankFish.length;
    const r = origToTank.call(this, idx);
    if (this.state.tankFish.length > n && Story.step() === 'tank') {
      Story.go('watch');
      // phase 9C: the now-empty basket said "go fishing"; close it so the guide can point at the tank
      setTimeout(() => { if (UIManager.active === 'basket') UIManager.closePanel(); }, 700);
    }
    return r;
  };
  // ⑤ kept in the basket (or released → try again)
  const FP = FishingScene.prototype;
  const origResolve = FP._resolveReveal;
  FP._resolveReveal = function (keep) {
    const f = this.hooked, before = this.gs.basket.length;
    const r = origResolve.call(this, keep);
    if (Story.active() && (Story.step() === 'catch' || Story.step() === 'cast') && f) {
      if (this.gs.basket.length > before && f.def.tankable) Story.go('tank');
      else Story.s.step = 'cast';
    }
    return r;
  };
  // The tutorial's first bite is a friendly 金鱼 from 河川.
  const origPick = FP._pickSpecies;
  FP._pickSpecies = function (df) {
    if (Story.active() && (Story.step() === 'cast' || Story.step() === 'catch') && !this.debugSpecies && FISH_TYPES[STORY_TUTORIAL_FISH] && this.zone.fishPool.includes(STORY_TUTORIAL_FISH)) return FISH_TYPES[STORY_TUTORIAL_FISH];
    return origPick.call(this, df);
  };
  GameBus.on('player:named', () => { if (Story.s) Story.s.named = true; });
  // A programmatic scene switch (tests, tools) while the first letter is open tucks it away;
  // it comes back the next time you are at home.
  GameBus.on('scene', sc => {
    if (!Story.active() || Story.step() !== 'letter') return;
    if (sc !== 'home') { if (document.querySelector('#p5-modal:not(.hidden) .lt-paper')) UIManager.p5CloseModal(true); }
    else setTimeout(() => { if (Game.scene === 'home' && document.getElementById('p5-modal')?.classList.contains('hidden')) Story._openLetter(); }, 700);
  });
  document.addEventListener('DOMContentLoaded', () => Story._tick());
})();

/* ============================================
   CHAPTER 2 「生命的奥秘」 hook (phase 6)
   gs.story.ch2 = { stage, day }   stage: 'invited' → 'visited' → 'done'
   - The morning after chapter 1 is done (or skipped), a letter from 海獭博士 arrives.
   - The guide bubble leads to 海洋研究所 (home door → town → the lab building).
   - In the lab the first dream-fish commission is the easy tutorial one (Lab: any fish of generation ≥ 2),
     and the doctor explains breeding; in the breeding room he gives a tip while no pair is set up.
   - Submitting it completes the chapter (banner + reward).
   ============================================ */
const CH2_REWARD = { coins: 300, pearls: 3 };
const P6_OTTER_LETTER = name => `
  <p class="lt-salute">${_esc(name)}，你好！</p>
  <p>我是海洋研究所的海獭博士，你外公最好的研究伙伴。听说你的水族馆开张了，真是太好了！</p>
  <p>你外公一直相信：每一条鱼身上，都藏着一本还没读完的书——<b>基因</b>。两条鱼相遇，就会写出一页全新的故事。</p>
  <p>我准备了一份很简单的<b>梦想鱼委托</b>给你练手。有空的时候，来镇子东边、海边的<b>海洋研究所</b>找我吧！</p>
  <p class="lt-sign">海獭博士</p>
  <p class="lt-ps">P.S. 请带上好奇心。显微镜我这儿有。</p>`;

const Chapter2 = {
  get s() { const st = Game.state && Game.state.story; return st ? (st.ch2 || null) : null; },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { const g = this.stage(); return g === 'invited' || g === 'visited'; },
  done() { return this.stage() === 'done'; },
  /** Morning check: chapter 1 finished on an earlier day → the doctor's letter. */
  maybeInvite() {
    const gs = Game.state, st = gs && gs.story;
    if (!st || !st.done || st.ch2) return false;
    if (st.doneDay && st.doneDay >= Clock.state().day) return false; // the next morning, not the same day
    st.ch2 = { stage: 'invited', day: Clock.state().day };
    setTimeout(() => this.openLetter(), 900);
    Game._requestAutosave?.();
    return true;
  },
  openLetter() {
    if (!Game.state) return;
    const card = UIManager.p5Modal(`
      <div class="lt-paper p6-otter-letter"><div class="p6-letter-stamp" style="background:${Portraits.BG.otter}">${Portraits.svg('otter', { size: 72, mood: 'happy' })}</div>${P6_OTTER_LETTER(Game.state.player?.name || '团子')}</div>
      <div class="p5c-actions"><button class="btn btn-primary lt-close">${icon('flask', 18)}去研究所看看</button></div>`, 'p5-letter', { dismissable: true });
    if (!card) return;
    card.querySelector('.lt-close').onclick = () => UIManager.p5CloseModal();
    GameBus.emit('story:letter', 'otter');
  },
  visit() {
    const c = this.s; if (!c || c.stage !== 'invited') return;
    c.stage = 'visited';
    if (typeof NPC !== 'undefined') NPC._cur.otter = '你来啦！先试试第一个委托：繁育出任意一条「第2代」的鱼。把一公一母放进繁育室，等它们产卵、孵化，再喂大鱼苗就行！';
    Game._requestAutosave?.();
  },
  complete() {
    const gs = Game.state, c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = Clock.state().day;
    gs.coins += CH2_REWARD.coins; gs.pearls = (gs.pearls || 0) + CH2_REWARD.pearls;
    Story._banner(false, { kicker: '第二章 · 生命的奥秘', title: '第二章 完成', sub: '你培育出了第一条属于自己的鱼。海獭博士的梦想鱼委托，从此每周更新！',
      rewards: `<span>${icon('coin', 18)}+${CH2_REWARD.coins}</span><span>${icon('pearl', 18)}+${CH2_REWARD.pearls}</span>` });
    AudioManager.stingChapter?.();
    UIManager.updateHUD(); Game._autosave?.();
    GameBus.emit('story:chapter', 2);
  },
  /** Guide bubble (same ring + bubble as chapter 1). */
  guide() {
    const sc = Game.scene, H = Game.home, gs = Game.state;
    if (UIManager.active) return null;
    if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return null;
    if (this.stage() === 'invited') {
      if (sc === 'lab') { this.visit(); return null; }
      if (sc === 'home') return { who: 'cat', text: '海獭博士邀请我去海洋研究所！出门去镇上吧。', rect: H && H.targetRect('door'), key: 'c2-door' };
      if (sc === 'city') return { who: 'cat', text: '研究所在海边，屋顶有个大圆顶的那栋！', el: Story._el('.town-loc[data-loc="lab"]'), key: 'c2-lab' };
      if (sc === 'fishing') return null;
      return { who: 'cat', text: '去镇上的海洋研究所找海獭博士吧。', el: Story._tab('city'), key: 'c2-tab' };
    }
    // visited: tips only where they help
    const br = gs.breedRoom || {};
    if (sc === 'lab') {
      const q = document.querySelector('.dq-card.dq-tut .dq-go, .dq-card.dq-tut');
      return q && q.offsetParent ? { who: 'otter', text: '这就是第一个委托！繁育出一条第2代的鱼，就能带来交给我。', el: q, key: 'c2-quest' } : null;
    }
    if (sc === 'breed' && !(br.fishA && br.fishB) && !(br.eggs || []).length && !(br.fry || []).length)
      return { who: 'otter', text: '打开下面的「配对」面板，选一条雄鱼和一条雌鱼放进来。它们会产卵，鱼苗吃饱丰年虾就长大啦！', el: Story._el('.menu-btn[data-panel="breed"]'), key: 'c2-breed', above: true }; // V6-U1: 繁育 → 配对
    return null;
  },
};
(() => {
  GameBus.on('day:start', () => Chapter2.maybeInvite());
  // An old save that already finished chapter 1 on an earlier day gets the letter on load, too.
  const origStart = Game._startGame;
  Game._startGame = function (...a) {
    const r = origStart.apply(this, a);
    setTimeout(() => { if (Game.state && !Story.active()) Chapter2.maybeInvite(); }, 1500);
    return r;
  };
})();

/* ============================================
   CHAPTER 4 「深蓝」 (phase 8: diving)
   gs.story.ch4 = { stage, day }   stage: 'invited' → 'done'
   - Unlocks once 3 sea areas are unlocked, or after chapter 2 (checked on load, each morning and
     whenever the sea chart opens). 铁钩船长 hands over grandpa's old dive set with a short intro.
   - The guide bubble points at a 潜水 pill on the sea chart.
   - Finding the first diary fragment (外公的日记, js/scenes/dive.js) completes the chapter.
   ============================================ */
const CH4_REWARD = { coins: 500, pearls: 3 };
const Chapter4 = {
  get s() { const st = Game.state && Game.state.story; return st ? (st.ch4 || null) : null; },
  stage() { return this.s ? this.s.stage : 'none'; },
  active() { return this.stage() === 'invited'; },
  done() { return this.stage() === 'done'; },
  ready() {
    const gs = Game.state, st = gs && gs.story;
    if (!st || !st.done || st.ch4) return false;
    // Story order: 小鲸号 must be repaired (chapter 3) before the captain teaches diving in the open sea.
    if (typeof Chapter3 !== 'undefined' && typeof Chapter3.done === 'function') return Chapter3.done();
    return (gs.unlockedZones || []).length >= 3 || (typeof Chapter2 !== 'undefined' && Chapter2.done());
  },
  maybeStart() {
    if (!this.ready() || Story.active()) return false;
    const gs = Game.state, inv = gs.inventory || (gs.inventory = {});
    gs.story.ch4 = { stage: 'invited', day: Clock.state().day };
    const gift = !(inv.dive_basic > 0);
    if (gift) inv.dive_basic = 1;
    Game._requestAutosave?.();
    setTimeout(() => this.intro(gift), 700);
    // found a page before the chapter even started? finish right after the intro
    if ((gs.story.dive?.frags || []).length) setTimeout(() => this.complete(), 1600);
    return true;
  },
  intro(gift) {
    if (!Game.state) return;
    const n = Game.state.player?.name || '团子';
    const card = UIManager.p5Modal(`
      <div class="lt-paper ch4-intro"><div class="p6-letter-stamp" style="background:${Portraits.BG.captain}">${Portraits.svg('captain', { size: 72, mood: 'happy' })}</div>
        <div class="dv-frag-kicker">第四章 · 深蓝</div>
        <p>「${_esc(n)}，你的水族馆越来越像样了！今天给你看样东西。」</p>
        <p>铁钩船长从船舱里拖出一只旧木箱：一副面镜、一只黄色的小气瓶，还有一双磨旧了的脚蹼。</p>
        <p>「这是你外公的潜水装备。他年轻时天天往海里钻，说海底藏着他的<b>日记</b>——写着那条幻彩鱼的线索。一页一页，装在铁皮盒子里，丢在了七片海的深处。」</p>
        <p>「海图上点<b>潜水</b>就能下水。盯紧氧气，别逞强。去把老伙计的日记找回来吧！」</p></div>
      <div class="p5c-actions"><button class="btn btn-primary lt-close">${icon('mask', 18)}${gift ? '收下装备' : '好，出发！'}</button></div>`, 'p5-letter', { dismissable: true });
    if (!card) return;
    card.querySelector('.lt-close').onclick = () => UIManager.p5CloseModal();
    GameBus.emit('story:letter', 'captain');
  },
  onFragment() {
    const st = Game.state && Game.state.story; if (!st || this.done()) return;
    if (!st.ch4) st.ch4 = { stage: 'invited', day: Clock.state().day };
    this.complete();
  },
  complete() {
    const gs = Game.state, c = this.s; if (!c || c.stage === 'done') return;
    c.stage = 'done'; c.doneDay = Clock.state().day;
    gs.coins += CH4_REWARD.coins; gs.pearls = (gs.pearls || 0) + CH4_REWARD.pearls;
    const show = () => {
      Story._banner(false, { kicker: '第四章 · 深蓝', title: '第四章 完成', sub: '你找回了外公日记的第一页。剩下的，还沉在更深、更远的海里……',
        rewards: `<span>${icon('coin', 18)}+${CH4_REWARD.coins}</span><span>${icon('pearl', 18)}+${CH4_REWARD.pearls}</span>` });
      AudioManager.sfxAchievement?.();
      UIManager.updateHUD();
    };
    // the banner waits until the fragment card is put away
    const wait = () => { const m = document.getElementById('p5-modal'); if (m && !m.classList.contains('hidden')) setTimeout(wait, 400); else show(); };
    setTimeout(wait, 300);
    Game._autosave?.();
    GameBus.emit('story:chapter', 4);
  },
  guide() {
    const sc = Game.scene, H = Game.home;
    if (UIManager.active) return null;
    if (!document.getElementById('p5-modal')?.classList.contains('hidden')) return null;
    if (sc === 'zones') return { who: 'captain', text: '点「潜水」下水！外公的铁皮盒子就藏在海底。', el: Story._el('.zc-dive-btn[data-zone="river"]') || Story._el('.zc-dive-btn'), key: 'c4-dive' };
    if (sc === 'city') return { who: 'captain', text: '来码头！带你去潜水。', el: Story._el('.map-pin[onclick*="zones"]'), key: 'c4-dock' };
    if (sc === 'home') return { who: 'cat', text: '船长说要带我去潜水！出门去码头吧。', rect: H && H.targetRect('door'), key: 'c4-door' };
    if (sc === 'dive' || sc === 'fishing') return null;
    return { who: 'cat', text: '去码头，潜水找外公的日记！', el: Story._tab('city'), key: 'c4-tab' };
  },
};
(() => {
  GameBus.on('day:start', () => setTimeout(() => Chapter4.maybeStart(), 2500));
  GameBus.on('scene', sc => { if (sc === 'zones') setTimeout(() => { if (Game.scene === 'zones') Chapter4.maybeStart(); }, 400); });
  GameBus.on('dive:fragment', () => Chapter4.onFragment());
  const origStart = Game._startGame;
  Game._startGame = function (...a) {
    const r = origStart.apply(this, a);
    setTimeout(() => { if (Game.state && !Story.active()) Chapter4.maybeStart(); }, 2600);
    return r;
  };
})();

/* ============================================
   PHASE 9B — CHAPTERS 3 「远洋」 · 5 「评比之夜」 · 6 「传说之鱼」
   The chapter table below is shared by the quest log (js/questlog.js) and the chapter banners.
   The chapters themselves live in their own files, loaded after this one:
     js/chapters.js  StoryTalk (dialogue), StoryChapters (hub: triggers, guide bubble, NPC context),
                     Chapter3 (小鲸号 repair), Chapter6 (幻彩鱼 quest, cinematic, final letter, credits), QuestCard
     js/contest.js   Chapter5 (鲨老板's challenge) + Contest (contest night result card) + the trophy decoration
     js/questlog.js  QuestLog (#panel-quest)
   They hook in at runtime: the guide bubble wraps Story._render, so the tutorial and chapter 2 keep priority.
   Chapter 4 「深蓝」 (dive mode) is built separately; Chapter5.prereq() and QuestLog.ch4() pick up a global
   `Chapter4` with done() / active() / questInfo() automatically after the merge.
   ============================================ */
const STORY_CHAPTERS = [
  { n: 1, num: '第一章', title: '初到小镇' },
  { n: 2, num: '第二章', title: '生命的奥秘' },
  { n: 3, num: '第三章', title: '远洋' },
  { n: 4, num: '第四章', title: '深蓝' },
  { n: 5, num: '第五章', title: '评比之夜' },
  { n: 6, num: '第六章', title: '传说之鱼' },
  // V3-H (js/chapters78.js)
  { n: 7, num: '第七章', title: '外公的航海日志' },
  { n: 8, num: '第八章', title: '深海之光' },
];
