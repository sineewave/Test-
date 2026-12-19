'use strict';
// AquaWorld — 小镇居民：对话、好感度、送礼（阶段 6）
/* ============================================
   NPC SYSTEM
   Data: NPCS (js/core/content.js). Portraits: Portraits.svg (js/render/portraits.js).
   State lives in the save through gs.story (already persisted by phase 5):
     gs.story.town.npcs[id] = { pts, visits, seenDay, talkDay, giftDay }
   - Visiting a scene greets you (first visit / time of day / weather) — once per day per NPC.
   - 聊天: a line picked by context (weather, season, chapter, friendship); +1 好感 once a day.
     Sometimes the cat answers, through the phase-5 story bubble (Story.say).
   - 送礼: give a fish from the basket (once a day): loved +5, liked +3, any +1. Each new heart: +1 pearl.
   The card markup (.npc-card) is shared by the shop, market, bounty and lab scenes.
   ============================================ */
const NPC = {
  _cur: {},       // id → line on screen (kept across re-renders)
  _mood: {},      // id → portrait mood while talking

  town(gs = Game.state) {
    if (!gs) return null;
    if (!gs.story && typeof Story !== 'undefined') Story.ensure(gs);
    const st = gs.story || (gs.story = {});
    if (!st.town || typeof st.town !== 'object') st.town = {};
    if (!st.town.npcs || typeof st.town.npcs !== 'object') st.town.npcs = {};
    return st.town;
  },
  rec(id, gs = Game.state) {
    const t = this.town(gs); if (!t) return { pts: 0, visits: 0 };
    return t.npcs[id] || (t.npcs[id] = { pts: 0, visits: 0, seenDay: 0, talkDay: 0, giftDay: 0 });
  },
  today() { return Clock.state().day; },
  /** 0..5 hearts and the progress toward the next one. */
  hearts(id) {
    const p = this.rec(id).pts || 0;
    let lv = 0; for (let i = 0; i < NPC_HEART_PTS.length; i++) if (p >= NPC_HEART_PTS[i]) lv = i;
    const lo = NPC_HEART_PTS[lv], hi = NPC_HEART_PTS[lv + 1];
    return { lv, pts: p, next: hi ?? null, frac: hi ? (p - lo) / (hi - lo) : 1 };
  },
  _fmt(s) { return String(s || '').replace(/\{name\}/g, Game.state?.player?.name || '团子'); },
  _pick(arr, avoid) {
    const a = (arr || []).filter(Boolean); if (!a.length) return '';
    const b = a.length > 1 ? a.filter(x => x !== avoid) : a;
    return b[Math.floor(Math.random() * b.length)];
  },
  _ch() { // story context: 1 = tutorial running, 2 = dream-fish chapter running, 3/5/6 = phase-9b chapters, 0 = none
    const st = Game.state?.story;
    if (st && !st.done) return 1;
    if (typeof Chapter2 !== 'undefined' && Chapter2.active()) return 2;
    if (typeof StoryChapters !== 'undefined') return StoryChapters.npcContext() || 0; // phase 9b (js/chapters.js)
    return 0;
  },
  /** A line from a context pool: 'greet' (on arrival) or 'talk' (chat button). */
  line(id, kind = 'talk') {
    const L = NPCS[id]?.lines; if (!L) return '';
    const prev = this._cur[id];
    const tod = getCurrentTimeOfDay(), wx = Clock.baseWeather(), season = getCurrentSeason();
    const fest = L.fest && typeof GameEvents !== 'undefined' ? L.fest[GameEvents.festivalOn()?.id] : null; // V7-W: festival-day lines
    if (kind === 'first') return this._fmt(this._pick(L.first));
    if (kind === 'greet') {
      const ch = this._ch();
      if (ch && L['ch' + ch] && Math.random() < 0.5) return this._fmt(this._pick(L['ch' + ch]));
      if (fest && fest.length && Math.random() < 0.5) return this._fmt(this._pick(fest, prev)); // V7-W
      if ((wx === 'rainy' || wx === 'storm' || wx === 'fog') && L.wx[wx] && Math.random() < 0.5) return this._fmt(this._pick(L.wx[wx]));
      return this._fmt(this._pick(L.tod[tod], prev));
    }
    const lv = this.hearts(id).lv, ch = this._ch();
    const pools = [
      [L.chat, 3], [L.friend[lv], 2], [L.season[season], 1], [L.tod[tod], 0.6],
      [L.wx[wx], wx === 'sunny' || wx === 'cloudy' ? 0.6 : 2],
      [ch ? L['ch' + ch] : null, ch === 2 ? 3 : 2],
      [fest, 2.5], // V7-W
    ].filter(([a]) => a && a.length);
    let r = Math.random() * pools.reduce((s, [, w]) => s + w, 0), pool = pools[0][0];
    for (const [a, w] of pools) { r -= w; if (r <= 0) { pool = a; break; } }
    return this._fmt(this._pick(pool, prev));
  },
  /** Arrival: greet once per game day (first ever visit gets the introduction). Returns the line. */
  greet(id) {
    const r = this.rec(id), d = this.today();
    if (r.seenDay !== d) {
      r.visits = (r.visits || 0) + 1; r.seenDay = d;
      this._cur[id] = this.line(id, r.visits === 1 ? 'first' : 'greet');
      this._mood[id] = r.visits === 1 ? 'happy' : 'neutral';
      Game._requestAutosave?.();
    } else if (!this._cur[id]) this._cur[id] = this.line(id, 'greet');
    return this._cur[id];
  },
  _addPts(id, n) {
    const before = this.hearts(id).lv, r = this.rec(id);
    r.pts = (r.pts || 0) + n;
    const after = this.hearts(id).lv;
    if (after > before) {
      Game.state.pearls = (Game.state.pearls || 0) + 1;
      setTimeout(() => {
        Game.notify(`${NPCS[id].name}的好感升到 ${after} 心！${NPCS[id].lines.levelUp} 珍珠 +1`, 'achievement');
        AudioManager.sfxAchievement?.();
      }, 500);
      UIManager.updateHUD();
    }
    return after > before;
  },

  /* ---------- actions ---------- */
  talk(id) {
    const r = this.rec(id), d = this.today();
    let gained = false;
    if (r.talkDay !== d) { r.talkDay = d; this._addPts(id, 1); gained = true; }
    this._cur[id] = this.line(id, 'talk');
    this._say(id, 'talk');
    if (gained) this._floatHeart(id, '+1');
    // the cat sometimes answers (shared phase-5 story bubble)
    if (Math.random() < 0.45) setTimeout(() => this.catReply(id), 1400);
    AudioManager.sfxButton?.();
    Game._requestAutosave?.();
  },
  catReply(id, text) {
    const t = text || this._pick(NPCS[id]?.lines.catReply);
    const el = document.querySelector(`.npc-card[data-npc="${id}"] .npc-bubble`);
    if (t && typeof Story !== 'undefined' && Story.say) Story.say({ who: 'cat', text: t, el: el && el.offsetParent ? el : null, ms: 3200, mood: 'happy' });
  },
  /** Gift picker (phase-5 modal): fish in the basket and stacks; loved / liked species are marked. */
  openGift(id) {
    const gs = Game.state, N = NPCS[id], r = this.rec(id);
    if (r.giftDay === this.today()) { this._cur[id] = this._fmt(this._pick(N.lines.gift.done)); this._say(id, 'neutral'); return; }
    const tag = t => N.loves.includes(t) ? 'love' : N.likes.includes(t) ? 'like' : 'ok';
    const rows = [];
    gs.basket.forEach(f => rows.push({ key: `b${f.id}`, type: f.type, name: fishDisplayName(f), thumb: UIManager._fishThumbOf(f, 96, 78, 'width:48px;height:38px;object-fit:contain;'), sub: UI_RARITY_LABEL[f.def.rarity] }));
    // V6-T: (stack fish removed — every fish is in the basket)
    rows.sort((a, b) => ({ love: 0, like: 1, ok: 2 }[tag(a.type)] - { love: 0, like: 1, ok: 2 }[tag(b.type)]));
    const TAG = { love: `<span class="gift-tag love">${icon('heart', 12)}最爱</span>`, like: `<span class="gift-tag like">喜欢</span>`, ok: '' };
    const favs = [...N.loves, ...N.likes].map(t => FISH_TYPES[t]?.name).filter(Boolean).join('、');
    const card = UIManager.p5Modal(`
      <div class="gift-head"><div class="gift-av" style="background:${Portraits.BG[id]}">${Portraits.svg(id, { size: 64, mood: 'happy' })}</div>
        <div><h3 class="p5c-title" style="text-align:left;margin:0">送礼给${N.name}</h3><div class="gift-favs">喜欢：${favs}</div></div></div>
      <div class="gift-list">${rows.length ? rows.map(x => `<button class="gift-row" data-k="${x.key}"><span class="gift-th">${x.thumb}</span><span class="gift-nm">${_esc(x.name)}<small>${x.sub || ''}</small></span>${TAG[tag(x.type)]}</button>`).join('')
        : `<div class="empty-state"><div class="empty-ic">${icon('basket', 28)}</div><div>鱼篮是空的，先去钓几条鱼吧！</div></div>`}</div>
      <div class="p5c-actions"><button class="btn gift-cancel">算了</button></div>`, 'p6-gift', { dismissable: true });
    if (!card) return;
    card.querySelector('.gift-cancel').onclick = () => UIManager.p5CloseModal();
    card.querySelectorAll('.gift-row').forEach(b => b.onclick = () => { UIManager.p5CloseModal(true); this.give(id, b.dataset.k); });
  },
  /** Give one fish ('b<fishId>' from the basket, 's<typeId>' from a stack). */
  give(id, key) {
    const gs = Game.state, N = NPCS[id], r = this.rec(id), d = this.today();
    if (r.giftDay === d) return false;
    let type = null;
    if (key[0] === 'b') { const i = gs.basket.findIndex(f => String(f.id) === key.slice(1)); if (i < 0) return false; type = gs.basket[i].type; gs.basket.splice(i, 1); }
    else { const t = key.slice(1); if (!(gs.stacks?.[t] > 0)) return false; gs.stacks[t]--; type = Number(t); }
    const kind = N.loves.includes(type) ? 'love' : N.likes.includes(type) ? 'like' : 'ok';
    r.giftDay = d;
    this._addPts(id, NPC_GIFT_PTS[kind]);
    this._cur[id] = this._fmt(this._pick(N.lines.gift[kind]));
    this._say(id, kind === 'ok' ? 'talk' : 'happy');
    this._floatHeart(id, `+${NPC_GIFT_PTS[kind]}`);
    AudioManager.sfxCoin?.();
    if (kind !== 'ok' && Math.random() < 0.6) setTimeout(() => this.catReply(id, kind === 'love' ? '它好像特别喜欢喵！' : '送对礼物了喵～'), 1500);
    UIManager.updateHUD(); Game._requestAutosave?.();
    return true;
  },

  /* ---------- markup ---------- */
  heartsHTML(id) {
    const h = this.hearts(id);
    let s = '';
    for (let i = 0; i < 5; i++) s += `<span class="npc-h${i < h.lv ? ' on' : i === h.lv ? ' part' : ''}"${i === h.lv ? ` style="--p:${Math.round(h.frac * 100)}%"` : ''}>${icon('heart', 14)}</span>`;
    return `<span class="npc-hearts" title="好感 ${h.pts}${h.next ? ' / ' + h.next : '（满）'}">${s}</span>`;
  },
  cardHTML(id) {
    const N = NPCS[id], r = this.rec(id), d = this.today();
    const talked = r.talkDay === d, gifted = r.giftDay === d;
    return `<div class="npc-card" data-npc="${id}">
      <div class="npc-portrait" style="--npc-bg:${Portraits.BG[id]}">${Portraits.svg(id, { mood: this._mood[id] || 'neutral' })}</div>
      <div class="npc-meta"><div class="npc-name">${N.name}</div><div class="npc-role">${N.role}</div>${this.heartsHTML(id)}</div>
      <div class="npc-bubble" aria-live="polite">${_esc(this._cur[id] || '')}</div>
      <div class="npc-actions">
        <button class="btn btn-sm npc-talk${talked ? '' : ' fresh'}" onclick="NPC.talk('${id}')" title="${talked ? '今天已经聊过了' : '每天第一次聊天：好感 +1'}">${icon('info', 16)}聊天</button>
        <button class="btn btn-sm npc-gift" ${gifted ? 'disabled' : ''} onclick="NPC.openGift('${id}')" title="每天可以送一次礼物">${icon('gift', 16)}${gifted ? '已送礼' : '送礼'}</button>
      </div>
    </div>`;
  },
  /** Render the NPC card into a container (greets on arrival). */
  mount(id, el) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (!el || !Game.state) return;
    this.greet(id);
    el.innerHTML = this.cardHTML(id);
  },
  /** Refresh just the bubble / portrait / hearts of a mounted card. */
  _say(id, mood) {
    const card = document.querySelector(`.npc-card[data-npc="${id}"]`); if (!card) return;
    this._mood[id] = mood === 'talk' ? 'talk' : mood;
    card.outerHTML = this.cardHTML(id);
    const nc = document.querySelector(`.npc-card[data-npc="${id}"]`);
    nc?.querySelector('.npc-bubble')?.classList.add('pop');
    nc?.querySelector('.npc-portrait')?.classList.add('bounce');
    clearTimeout(this._moodT); this._moodT = setTimeout(() => {
      this._mood[id] = 'neutral';
      const p = document.querySelector(`.npc-card[data-npc="${id}"] .npc-portrait`);
      if (p) p.innerHTML = Portraits.svg(id, { mood: 'neutral' });
    }, mood === 'happy' ? 2600 : 1400);
  },
  _floatHeart(id, txt) {
    const p = document.querySelector(`.npc-card[data-npc="${id}"] .npc-portrait`); if (!p) return;
    const f = document.createElement('span'); f.className = 'npc-float'; f.innerHTML = `${icon('heart', 16)}${txt}`;
    p.appendChild(f); setTimeout(() => f.remove(), 1300);
  },
};
