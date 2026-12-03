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
    s.done = true; s.skipped = true; s.step = 'done'; s.letterRead = true;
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
    s.done = true; s.step = 'done';
    gs.coins += STORY_REWARD.coins;
    const inv = gs.inventory || (gs.inventory = {});
    const max = (SHOP_ITEMS.find(i => i.id === STORY_REWARD.item) || {}).maxOwn || 3;
    const gotItem = (inv[STORY_REWARD.item] || 0) < max;
    if (gotItem) inv[STORY_REWARD.item] = (inv[STORY_REWARD.item] || 0) + 1;
    this._hide();
    this._banner(gotItem);
    AudioManager.sfxAchievement?.();
    UIManager.updateHUD();
    Game._autosave?.();
    GameBus.emit('story:chapter', 1);
  },
  _banner(gotItem) {
    let el = document.getElementById('story-banner');
    if (!el) { el = document.createElement('div'); el.id = 'story-banner'; document.getElementById('game-shell').appendChild(el); }
    el.innerHTML = `<div class="sb-inner">
      <div class="sb-kicker">第一章 · 初到小镇</div>
      <div class="sb-title">第一章 完成</div>
      <div class="sb-sub">水族馆正式开张啦！外公一定会为你骄傲的。</div>
      <div class="sb-rewards"><span>${icon('coin', 18)}+${STORY_REWARD.coins}</span>${gotItem ? `<span>${icon('bait', 18)}${STORY_REWARD.itemName} ×1</span>` : ''}</div>
      <button class="btn btn-primary sb-ok">太好了！</button></div>`;
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    const close = () => { el.classList.remove('show'); setTimeout(() => el.classList.add('hidden'), 400); };
    el.querySelector('.sb-ok').onclick = close;
    clearTimeout(this._bannerT); this._bannerT = setTimeout(close, 7000);
  },

  /* ---------- per-frame: advance + guide ---------- */
  _tick() {
    this._raf = requestAnimationFrame(() => this._tick());
    if (!Game.state || !this.active()) { this._hide(); return; }
    const title = document.getElementById('title-screen');
    if (title && !title.classList.contains('hidden')) { this._hide(); return; }
    this._advance();
    const g = this.active() ? this._guide() : null;
    this._render(g);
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
        if (fs === 'reveal' && F.reveal && F.reveal.buttons[0]) { const b = F.reveal.buttons[0]; return { who: 'captain', text: '漂亮！点「放入鱼篮」，把它带回家。', rect: { x: b.x, y: b.y, w: b.w, h: b.h }, key: 'keep', above: true }; }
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
  _focusOnce(name) { if (!this._focused[name] && Game.home) { this._focused[name] = true; Game.home.focus(name); } },

  /* ---------- DOM: ring + bubble ---------- */
  _ensureDom() {
    if (this._ring) return;
    const shell = document.getElementById('game-shell');
    this._ring = document.createElement('div'); this._ring.id = 'story-ring'; this._ring.className = 'hidden';
    this._bub = document.createElement('div'); this._bub.id = 'story-bubble'; this._bub.className = 'hidden';
    this._bub.innerHTML = `<div class="stb-av"></div><div class="stb-main"><div class="stb-name"></div><div class="stb-text"></div></div>`;
    shell.appendChild(this._ring); shell.appendChild(this._bub);
    this._catCv = document.createElement('canvas');
    const cap = document.getElementById('npc-captain-svg');
    this._capHTML = cap ? cap.outerHTML.replace(/ id="[^"]*"/, '').replace(/class="[^"]*"/, 'class="stb-captain"').replace(/viewBox="[^"]*"/, 'viewBox="10 12 68 76"') : icon('dock', 28);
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
      if (g.who === 'cat') av.appendChild(this._catCv); else av.innerHTML = this._capHTML;
      bub.querySelector('.stb-name').textContent = g.who === 'cat' ? (Game.state.player?.name || '团子') : '铁钩船长';
      bub.querySelector('.stb-text').textContent = g.text;
      bub.classList.remove('hidden'); bub.classList.remove('pop'); void bub.offsetWidth; bub.classList.add('pop');
    }
    // cat avatar animation
    if (g.who === 'cat') {
      const cv = this._catCv, dpr = devicePixelRatio || 1;
      if (cv.width !== 52 * dpr) { cv.width = 52 * dpr; cv.height = 52 * dpr; cv.style.width = cv.style.height = '52px'; }
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, 52, 52);
      Cat.portrait(c, 26, 28, 40, { t: performance.now() / 1000, mood: g.key === 'watching' ? 'happy' : 'neutral' });
    }
    // position: near the target, else above the bottom bar
    const bw = Math.min(380, shell.width - 24), bh = bub.offsetHeight || 80;
    let bx, by;
    if (r && !g.bottom) {
      bx = r.x + r.w / 2 - shell.left - bw / 2;
      const below = r.y + r.h - shell.top + 16, above = r.y - shell.top - bh - 16;
      by = (g.above || below + bh > shell.height - 80) && above > 64 ? above : below;
      if (by + bh > shell.height - 76) by = Math.max(64, above);
    } else {
      bx = shell.width / 2 - bw / 2;
      by = shell.height - (document.getElementById('menu-bar')?.offsetHeight || 64) - bh - 84;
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
    if (this.state.tankFish.length > n && Story.step() === 'tank') Story.go('watch');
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
