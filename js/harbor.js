'use strict';
// AquaWorld — V5-H 猫邻港湾：逻辑（存档、好感、作息、对话、送礼、心事、集市、下厨、花圃、委托、陪钓、剧情引子）
/* ==========================================================================
   HARBOR (data: js/harbor_data.js · scene: js/scenes/harbor_scene.js · art: js/render/harbor_cats.js)
   State: gs.harbor (saved through the SaveSystem wrap below, like js/wardrobe.js does gs.life; old v4
   saves load with an empty harbor and see the intro the next time they walk into town):
     { v, intro, introDay, cats: { id: { pts, talkDay, giftDay, ev (heart events done 0..3), met, gifts } },
       tips: [ids], recipes: [ids], companion: { id, day } | null, garden: { day } | null,
       market: { day, sold: { key: n } }, meals: { day, n, pot }, seen: { … } }
   Reuses: StoryTalk (dialogue; a small wrap adds answer buttons), UIManager.p5Modal (gift / cook / market /
   journal sheets), V3H.reward (items, decor, coins, pearls), Wardrobe.grant (clothes), the 委托板
   (one neighbor request a day goes onto the shared Dailies list), NPCS / Portraits.svg (names + faces so
   the shared markup works), GameBus (scene, catch, day:start, day:end, travel:home).
   Fishing: the companion's bonus and the tips wrap FishingScene methods here; js/scenes/fishing.js only
   carries the one-line draw hook for the neighbor sitting on the dock (HarborCompanion.draw).
   ========================================================================== */

/* ---------- names / faces in the shared NPC table (dialogue, 委托板 cards, gift sheets) ---------- */
if (typeof NPCS !== 'undefined') for (const id of HARBOR_IDS) {
  const C = HARBOR_CATS[id];
  if (!NPCS[id]) NPCS[id] = { id, name: C.name, role: C.role, scene: 'harbor', place: C.place, loves: C.loves.filter(x => typeof x === 'number'), likes: C.likes.filter(x => typeof x === 'number'), harbor: true,
    lines: { first: C.lines.first, tod: C.lines.tod, wx: C.lines.wx, season: C.lines.season, friend: [C.lines.hearts[0], C.lines.hearts[0], C.lines.hearts[1], C.lines.hearts[1], C.lines.hearts[2], C.lines.hearts[3]], chat: C.lines.chat,
      gift: { love: C.lines.gift.love, like: C.lines.gift.like, ok: C.lines.gift.ok, done: C.lines.gift.done }, catReply: ['喵～'], levelUp: '' } };
}
/* ---------- harbor-only items: names, caps, icons ---------- */
if (typeof V3H_REWARD_DECOR !== 'undefined') Object.assign(V3H_REWARD_DECOR, {
  deco_bottleship: { name: '瓶中船', maxOwn: 1 }, deco_easel: { name: '颜颜的画架', maxOwn: 1 }, deco_starshell: { name: '星图海螺', maxOwn: 1 },
  deco_driftbottle: { name: '漂流瓶', maxOwn: 1 }, deco_paintfloat: { name: '彩绘浮球', maxOwn: 3 }, deco_seaglow: { name: '海灯花', maxOwn: 4 },
  harbor_bait: { name: HARBOR_ITEMS.harbor_bait.name, maxOwn: HARBOR_ITEMS.harbor_bait.cap }, hb_seed: { name: HARBOR_ITEMS.hb_seed.name, maxOwn: HARBOR_ITEMS.hb_seed.cap }, hb_flower: { name: HARBOR_ITEMS.hb_flower.name, maxOwn: HARBOR_ITEMS.hb_flower.cap },
});
if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, { deco_bottleship: 'boat', deco_easel: 'palette', deco_starshell: 'star', deco_driftbottle: 'wave', deco_paintfloat: 'palette', deco_seaglow: 'sparkle', harbor_bait: 'bait', hb_seed: 'plant', hb_flower: 'sparkle', harbor: 'anchor' });

const Harbor = {
  gs() { return typeof Game !== 'undefined' ? Game.state : null; },
  today() { try { return Clock.state().day || 1; } catch (e) { return 1; } },
  name(id) { return HARBOR_CATS[id]?.name || ''; },
  _fmt(s) { return String(s || '').replace(/\{name\}/g, this.gs()?.player?.name || '团子'); },
  _pick(a, avoid) { const b = (a || []).filter(Boolean); if (!b.length) return ''; const c = b.length > 1 ? b.filter(x => x !== avoid) : b; return c[Math.floor(Math.random() * c.length)]; },

  /* ---------- state ---------- */
  ensure(gs = this.gs()) {
    if (!gs) return null;
    const h = gs.harbor && typeof gs.harbor === 'object' && !Array.isArray(gs.harbor) ? gs.harbor : (gs.harbor = {});
    h.v = 1; h.intro = !!h.intro;
    if (!h.cats || typeof h.cats !== 'object') h.cats = {};
    for (const id of HARBOR_IDS) {
      const c = h.cats[id] && typeof h.cats[id] === 'object' ? h.cats[id] : (h.cats[id] = {});
      c.pts = Math.max(0, Math.min(HARBOR_HEART_PTS[10] + 40, Math.floor(Number(c.pts) || 0)));
      c.ev = Math.max(0, Math.min(3, Math.floor(Number(c.ev) || 0)));
      for (const k of ['talkDay', 'giftDay']) c[k] = Math.floor(Number(c[k]) || 0);
      c.met = !!c.met; c.gifts = Math.max(0, Math.floor(Number(c.gifts) || 0));
    }
    for (const k of Object.keys(h.cats)) if (!HARBOR_CATS[k]) delete h.cats[k];
    h.tips = Array.isArray(h.tips) ? [...new Set(h.tips.filter(t => HARBOR_TIPS[t]))] : [];
    h.recipes = Array.isArray(h.recipes) ? [...new Set(h.recipes.filter(r => HARBOR_RECIPES[r]))] : [];
    if (!h.companion || typeof h.companion !== 'object' || !HARBOR_CATS[h.companion.id]) h.companion = null;
    if (!h.garden || typeof h.garden !== 'object' || !Number.isFinite(h.garden.day)) h.garden = null;
    if (!h.market || typeof h.market !== 'object') h.market = { day: 0, sold: {} };
    if (!h.market.sold || typeof h.market.sold !== 'object') h.market.sold = {};
    if (!h.meals || typeof h.meals !== 'object') h.meals = { day: 0, n: 0, pot: false };
    if (!h.seen || typeof h.seen !== 'object') h.seen = {};
    return h;
  },
  c(id, gs) { const h = this.ensure(gs); return h ? h.cats[id] : null; },
  /** The harbor is on the map once chapter 1 is done and the intro has played. */
  unlocked(gs = this.gs()) { const h = gs && gs.harbor; return !!(gs && gs.story && gs.story.done && ((h && h.intro) || this.introDue(gs))); },
  /** Intro is due: chapter 1 done on an earlier day (never on the tutorial's own day), or a pre-story save. */
  introDue(gs = this.gs()) {
    if (!gs || !gs.story || !gs.story.done) return false;
    const h = this.ensure(gs); if (h.intro) return false;
    return !!(gs.story.migrated || this.today() > (gs.story.doneDay || 0));
  },

  /* ---------- hearts ---------- */
  hearts(id) {
    const p = this.c(id)?.pts || 0; let lv = 0;
    for (let i = 0; i < HARBOR_HEART_PTS.length; i++) if (p >= HARBOR_HEART_PTS[i]) lv = i;
    const lo = HARBOR_HEART_PTS[lv], hi = HARBOR_HEART_PTS[lv + 1];
    return { lv, pts: p, next: hi ?? null, frac: hi ? (p - lo) / (hi - lo) : 1 };
  },
  addPts(id, n, quiet) {
    const c = this.c(id); if (!c || !n) return false;
    const before = this.hearts(id).lv;
    c.pts = Math.max(0, Math.min(HARBOR_HEART_PTS[10] + 40, c.pts + n));
    const after = this.hearts(id).lv;
    if (after > before && !quiet) {
      setTimeout(() => {
        let extra = '';
        if (after >= HARBOR_COMPANION_HEARTS && before < HARBOR_COMPANION_HEARTS) extra = ' 现在可以邀请TA一起去钓鱼了！';
        else if (HARBOR_EVENT_HEARTS.includes(after)) extra = ' TA好像有心事想跟你说……';
        Game.notify?.(`${this.name(id)}的好感升到 ${after} 心！${extra}`, 'achievement');
        AudioManager.sfxAchievement?.();
      }, 450);
    }
    GameBus.emit('harbor:hearts', id, after, before);
    Game._requestAutosave?.();
    return after > before;
  },

  /* ---------- daily routine ---------- */
  isMarketDay(day = this.today()) { return ((day - 1) % 7) === HARBOR_MARKET_WEEKDAY; },
  marketOpen(minute = Clock.state().minute, day = this.today()) { const h = minute / 60; return this.isMarketDay(day) && h >= HARBOR_MARKET.open && h < HARBOR_MARKET.close; },
  /** Where a neighbor is at a clock minute: { spot, act, pose, asleep, away, market, label }. */
  where(id, minute = Clock.state().minute, day = this.today(), wx) {
    const C = HARBOR_CATS[id]; if (!C) return null;
    const h = this.gs() ? this.ensure() : null;
    if (h && h.companion && h.companion.id === id && h.companion.day === day) return { spot: null, act: 'away', away: true, label: '跟你出海钓鱼去了' };
    const hour = minute / 60;
    if (this.marketOpen(minute, day)) return { spot: 'stall_' + id, act: 'market', pose: 'stand', market: true, label: C.actName.market };
    let e = C.routine[0];
    for (const r of C.routine) if (hour >= r[0]) e = r;
    if (hour < C.routine[0][0]) e = C.routine[C.routine.length - 1];
    let [, spot, act] = e;
    const w = wx || (typeof Clock !== 'undefined' ? Clock.baseWeather(minute) : 'sunny');
    if (act !== 'sleep' && (w === 'rainy' || w === 'storm')) { spot = C.rainy; act = spot === C.home ? 'porch' : act; }
    if (act === 'sleep') return { spot: C.home, act, asleep: true, label: C.actName.sleep };
    const pose = (C.act && C.act[act]) || 'stand';
    return { spot, act, pose, label: C.actName[act] || (act === 'porch' ? '在家门口' : '') };
  },
  /** Neighbors you can talk to right now (awake, at the harbor). */
  present(id) { const w = this.where(id); return !!(w && !w.asleep && !w.away); },

  /* ---------- dialogue ---------- */
  _cur: {}, _mood: {},
  tier(id) { const lv = this.hearts(id).lv; return lv >= 9 ? 3 : lv >= 6 ? 2 : lv >= 3 ? 1 : 0; },
  line(id, kind = 'talk') {
    const C = HARBOR_CATS[id], L = C?.lines; if (!L) return '';
    const prev = this._cur[id];
    if (kind === 'first') return this._fmt(this._pick(L.first));
    const w = this.where(id);
    if (w && w.asleep) return L.sleep;
    if (w && w.market && Math.random() < 0.6) return this._fmt(this._pick(L.market, prev));
    const tod = getCurrentTimeOfDay(), wx = Clock.baseWeather(), season = getCurrentSeason();
    const pools = [[L.chat, 2.2], [L.hearts[this.tier(id)], 3], [L.season[season], 1], [L.tod[tod], kind === 'greet' ? 3 : 1],
      [L.wx[wx], wx === 'sunny' || wx === 'cloudy' ? 0.6 : 2.2]].filter(([a]) => a && a.length);
    let r = Math.random() * pools.reduce((s, [, x]) => s + x, 0), pool = pools[0][0];
    for (const [a, x] of pools) { r -= x; if (r <= 0) { pool = a; break; } }
    return this._fmt(this._pick(pool, prev));
  },
  /** First meeting / daily hello (sets the card line). */
  greet(id) {
    const c = this.c(id); if (!c) return '';
    if (!c.met) { c.met = true; this._cur[id] = this.line(id, 'first'); this._mood[id] = 'happy'; Game._requestAutosave?.(); }
    else if (!this._cur[id]) this._cur[id] = this.line(id, 'greet');
    return this._cur[id];
  },
  talk(id) {
    const c = this.c(id), d = this.today(); if (!c) return null;
    if (!this.present(id)) { this._cur[id] = this.where(id)?.asleep ? HARBOR_CATS[id].lines.sleep : this._fmt(HARBOR_CATS[id].lines.busy); return { line: this._cur[id], gained: false }; }
    let gained = false;
    if (c.talkDay !== d) { c.talkDay = d; this.addPts(id, HARBOR_TALK_PTS); gained = true; }
    this._cur[id] = this.line(id, 'talk'); this._mood[id] = 'talk';
    AudioManager.sfxButton?.(); Game._requestAutosave?.();
    GameBus.emit('harbor:talk', id);
    return { line: this._cur[id], gained };
  },

  /* ---------- gifts ---------- */
  giftKind(id, key) {
    const C = HARBOR_CATS[id]; if (!C) return 'ok';
    if (C.loves.includes(key)) return 'love';
    if (C.likes.includes(key)) return 'like';
    if (C.dislikes.includes(key)) return 'dislike';
    return 'ok';
  },
  /** What the player can give: basket fish, fish stacks and a few items. */
  giftOptions(gs = this.gs()) {
    const out = [];
    for (const f of gs.basket || []) out.push({ key: `b${f.id}`, val: f.type, name: fishDisplayName(f), sub: UI_RARITY_LABEL[f.def.rarity] || '', fish: f });
    for (const [t, n] of Object.entries(gs.stacks || {})) if (n > 0 && FISH_TYPES[t]) out.push({ key: `s${t}`, val: Number(t), name: FISH_TYPES[t].name, sub: `鱼篓 ×${n}` });
    for (const it of ['hb_flower', 'energy_bar']) if ((gs.inventory?.[it] || 0) > 0) out.push({ key: `i${it}`, val: it, name: V3H.itemName(it), sub: `×${gs.inventory[it]}`, item: it });
    return out;
  },
  give(id, key) {
    const gs = this.gs(), c = this.c(id), d = this.today(); if (!gs || !c || c.giftDay === d) return null;
    let val = null;
    if (key[0] === 'b') { const i = gs.basket.findIndex(f => String(f.id) === key.slice(1)); if (i < 0) return null; val = gs.basket[i].type; gs.basket.splice(i, 1); }
    else if (key[0] === 's') { const t = key.slice(1); if (!(gs.stacks?.[t] > 0)) return null; gs.stacks[t]--; val = Number(t); }
    else if (key[0] === 'i') { const it = key.slice(1); if (!(gs.inventory?.[it] > 0)) return null; gs.inventory[it]--; val = it; }
    else return null;
    const kind = this.giftKind(id, val);
    c.giftDay = d; c.gifts++;
    this.addPts(id, HARBOR_GIFT_PTS[kind]);
    this._cur[id] = this._fmt(this._pick(HARBOR_CATS[id].lines.gift[kind]));
    this._mood[id] = kind === 'dislike' ? 'sad' : kind === 'ok' ? 'talk' : 'happy';
    AudioManager[kind === 'dislike' ? 'sfxButton' : 'sfxCoin']?.();
    UIManager.refresh?.('basket'); UIManager.updateHUD?.(); Game._requestAutosave?.();
    GameBus.emit('harbor:gift', id, kind, val);
    return { kind, pts: HARBOR_GIFT_PTS[kind], line: this._cur[id] };
  },

  /* ---------- heart events ---------- */
  nextEvent(id) {
    const C = HARBOR_CATS[id], c = this.c(id); if (!C || !c || c.ev >= 3) return null;
    const ev = C.events[c.ev]; if (!ev) return null;
    return this.hearts(id).lv >= ev.hearts ? ev : null;
  },
  eventReady(id) { return !!this.nextEvent(id) && this.present(id); },
  playEvent(id, onEnd) {
    const ev = this.nextEvent(id), c = this.c(id); if (!ev || !c || typeof StoryTalk === 'undefined') return false;
    const idx = c.ev, kicker = `${ev.kicker} ·「${ev.title}」`;
    GameBus.emit('harbor:event-start', id, idx + 1);
    StoryTalk.play(ev.lines, {
      kicker, left: id, choices: ev.choice.map(o => o.label),
      onChoice: i => {
        const o = ev.choice[i] || ev.choice[0];
        StoryTalk.play([...o.reply, ...ev.after], { kicker, left: id, ok: '收下', onDone: () => {
          c.ev = Math.max(c.ev, idx + 1);
          this.addPts(id, o.pts || 0, true);
          const rw = this.grant(ev.reward, `${this.name(id)} · ${ev.title}`);
          this._mood[id] = 'happy'; this._cur[id] = this._fmt(this._pick(HARBOR_CATS[id].lines.hearts[this.tier(id)]));
          try { StoryChapters.banner(ev.kicker, `「${ev.title}」`, `和${this.name(id)}的心事 ${idx + 1}/3`, rw.html); } catch (e) { Game.notify?.(`获得：${rw.text}`, 'achievement'); }
          Game._requestAutosave?.();
          GameBus.emit('harbor:event-done', id, idx + 1, i);
          onEnd && onEnd(true);
        } });
      },
    });
    return true;
  },
  /** Hand out a reward list (tips, recipes, clothes, decor, items, coins, pearls). */
  grant(list, why) {
    const gs = this.gs(), h = this.ensure(gs), chips = [], words = [], v3 = [];
    const add = (ic, label) => { chips.push(`<span>${icon(ic, 18)}${_esc(label)}</span>`); words.push(label); };
    for (const r of list || []) {
      if (r.tip && HARBOR_TIPS[r.tip] && !h.tips.includes(r.tip)) { h.tips.push(r.tip); add('fishing', `钓鱼窍门「${HARBOR_TIPS[r.tip].name}」`); }
      else if (r.recipe && HARBOR_RECIPES[r.recipe] && !h.recipes.includes(r.recipe)) { h.recipes.push(r.recipe); add('food', `食谱「${HARBOR_RECIPES[r.recipe].name}」`); }
      else if (r.wear) { if (typeof Wardrobe !== 'undefined' && Wardrobe.grant(r.wear, why, true)) add('hanger', `衣柜「${Wardrobe.item(r.wear)?.name || r.wear}」`); }
      else if (r.decor) v3.push({ item: r.decor });
      else v3.push(r);
    }
    if (v3.length && typeof V3H !== 'undefined') { const res = V3H.reward(v3, gs); if (res.html) chips.push(res.html); if (res.text) words.push(res.text); }
    UIManager.updateHUD?.(); Game._requestAutosave?.();
    return { html: chips.join(''), text: words.join('、') };
  },

  /* ---------- fishing together ---------- */
  companion(gs = this.gs()) { const h = gs && gs.harbor; const c = h && h.companion; return c && c.day === this.today() && HARBOR_CATS[c.id] ? c.id : null; },
  canInvite(id) {
    if (this.hearts(id).lv < HARBOR_COMPANION_HEARTS) return { ok: false, why: `${HARBOR_COMPANION_HEARTS} 心以后可以邀请` };
    const cur = this.companion(); if (cur === id) return { ok: false, why: '已经约好啦' };
    if (cur) return { ok: false, why: `今天已经约了${this.name(cur)}` };
    const w = this.where(id); if (!w || w.asleep) return { ok: false, why: 'TA在睡觉' };
    return { ok: true };
  },
  invite(id) {
    const r = this.canInvite(id); if (!r.ok) { Game.notify?.(r.why, 'info'); return false; }
    this.ensure().companion = { id, day: this.today() };
    Game.notify?.(`${this.name(id)}答应陪你钓鱼！今天出海时，TA会坐在码头上陪你（${HARBOR_COMPANION[id].name}）。`, 'achievement');
    AudioManager.sfxAchievement?.(); Game._requestAutosave?.();
    GameBus.emit('harbor:invite', id);
    return true;
  },

  /* ---------- 酥饼's kitchen ---------- */
  mealsLeft() { const h = this.ensure(), d = this.today(); if (h.meals.day !== d) h.meals = { day: d, n: 0, pot: false }; return HARBOR_MEALS_PER_DAY - h.meals.n; },
  /** Fish that would go into a recipe (cheapest first, never nicknamed fish). */
  ingredients(rid, gs = this.gs()) {
    const R = HARBOR_RECIPES[rid]; if (!R) return null;
    const pool = [];
    for (const f of gs.basket || []) if (!f.nick) pool.push({ key: `b${f.id}`, type: f.type, rarity: f.def.rarity, price: f.def.basePrice || 5 });
    for (const [t, n] of Object.entries(gs.stacks || {})) for (let i = 0; i < Math.min(n, 4); i++) if (FISH_TYPES[t]) pool.push({ key: `s${t}`, type: Number(t), rarity: FISH_TYPES[t].rarity, price: FISH_TYPES[t].basePrice || 5 });
    pool.sort((a, b) => a.price - b.price);
    if (R.need.distinct) { const out = [], seen = new Set(); for (const p of pool) if (!seen.has(p.type)) { seen.add(p.type); out.push(p); if (out.length >= R.need.distinct) break; } return out.length >= R.need.distinct ? out : null; }
    const ok = pool.filter(p => R.need.rarity.includes(p.rarity)).slice(0, R.need.n);
    return ok.length >= R.need.n ? ok : null;
  },
  cook(rid) {
    const gs = this.gs(), h = this.ensure(gs), R = HARBOR_RECIPES[rid];
    if (!R || !h.recipes.includes(rid)) return { ok: false, why: '还没学会这道菜' };
    if (this.mealsLeft() <= 0) return { ok: false, why: `今天已经吃了 ${HARBOR_MEALS_PER_DAY} 顿，再吃要撑坏啦` };
    const ing = this.ingredients(rid, gs); if (!ing) return { ok: false, why: `食材不够：${R.desc.split('→')[0].trim()}` };
    for (const p of ing) {
      if (p.key[0] === 'b') { const i = gs.basket.findIndex(f => String(f.id) === p.key.slice(1)); if (i >= 0) gs.basket.splice(i, 1); }
      else if (gs.stacks[p.key.slice(1)] > 0) gs.stacks[p.key.slice(1)]--;
    }
    h.meals.n++;
    let up = 0;
    if (R.maxUp && !h.meals.pot) { h.meals.pot = true; const mx = gs.maxStamina || 100; gs.maxStamina = Math.min(typeof P5_MAX_STAMINA_CAP !== 'undefined' ? P5_MAX_STAMINA_CAP : 250, mx + R.maxUp); up = gs.maxStamina - mx; }
    gs.stamina = Math.min(gs.maxStamina || 100, (gs.stamina ?? 0) + R.stamina);
    AudioManager.sfxCoin?.(); UIManager.updateHUD?.(); UIManager.refresh?.('basket'); Game._requestAutosave?.();
    GameBus.emit('harbor:cook', rid);
    return { ok: true, text: `${R.name}做好啦！体力 +${R.stamina}${up ? `，体力上限 +${up}` : ''}` };
  },

  /* ---------- 港湾集市日 ---------- */
  _mk() { const h = this.ensure(), d = this.today(); if (h.market.day !== d) h.market = { day: d, sold: {} }; return h.market; },
  stockLeft(nid, i) { const S = HARBOR_MARKET.stalls[nid]?.sells?.[i]; if (!S) return 0; return Math.max(0, S.stock - (this._mk().sold[`${nid}:${i}`] || 0)); },
  buy(nid, i) {
    const gs = this.gs(), S = HARBOR_MARKET.stalls[nid]?.sells?.[i];
    if (!gs || !S) return { ok: false, why: '没有这个商品' };
    if (!this.marketOpen()) return { ok: false, why: '集市还没开张（每周六 08:00–16:00）' };
    if (this.stockLeft(nid, i) <= 0) return { ok: false, why: '卖完啦' };
    if (gs.coins < S.price) return { ok: false, why: '金币不足' };
    if (S.item) {
      const cap = HARBOR_ITEMS[S.item]?.cap ?? V3H.itemCap(S.item).cap, have = gs.inventory?.[S.item] || 0;
      if (have + S.n > cap) return { ok: false, why: `${V3H.itemName(S.item)}最多 ${cap} 个` };
      gs.inventory[S.item] = have + S.n;
    } else if (S.meal) {
      if (this.mealsLeft() <= 0) return { ok: false, why: `今天已经吃了 ${HARBOR_MEALS_PER_DAY} 顿啦` };
      this.ensure().meals.n++;
      gs.stamina = Math.min(gs.maxStamina || 100, (gs.stamina ?? 0) + S.stamina);
    }
    gs.coins -= S.price;
    this._mk().sold[`${nid}:${i}`] = (this._mk().sold[`${nid}:${i}`] || 0) + 1;
    if (Math.random() < 0.5) this.addPts(nid, 1, true);
    AudioManager.sfxCoin?.(); UIManager.updateHUD?.(); Game._requestAutosave?.();
    GameBus.emit('harbor:buy', nid, S);
    return { ok: true, text: S.item ? `买到了${V3H.itemName(S.item)}${S.n > 1 ? ' ×' + S.n : ''}` : `${S.name}真好吃！体力 +${S.stamina}` };
  },
  /** 小帆's stall: today's three wanted species (seeded by the day). */
  wanted(day = this.today()) {
    const gs = this.gs(); const zones = (gs?.unlockedZones || ['river']);
    const pool = [...new Set(zones.flatMap(z => (FISHING_ZONES.find(Z => Z.id === z)?.fishPool) || []))].filter(t => FISH_TYPES[t] && FISH_TYPES[t].catchable);
    let s = (day * 2654435761) >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    const out = []; const p = pool.slice(); while (out.length < 3 && p.length) out.push(p.splice(Math.floor(rnd() * p.length), 1)[0]);
    return out;
  },
  fishPrice(key, gs = this.gs()) {
    let base = 0, type = null;
    if (key[0] === 'b') { const f = gs.basket.find(x => String(x.id) === key.slice(1)); if (!f) return null; base = getSellPrice(f); type = f.type; }
    else { type = Number(key.slice(1)); if (!(gs.stacks?.[type] > 0)) return null; base = (FISH_TYPES[type]?.basePrice || 1) * SELL_PRICE_MULT; }
    const want = this.wanted().includes(type), mult = want ? HARBOR_MARKET.wantedMult : HARBOR_MARKET.buyMult;
    // V5-I: the stall's premium multiplies the day's market price, but market × stall never passes HARBOR_MARKET.cap
    // (a ×1.8 market day × 1.6 wanted was ×2.9). Stacks never carry the market factor, so they get the full premium.
    const mf = key[0] === 'b' && typeof getMarketFactor === 'function' ? getMarketFactor(type) : 1;
    const k = Math.max(1, Math.min(mult, (HARBOR_MARKET.cap || 99) / mf));
    return { price: Math.ceil(base * k), base: Math.ceil(base), type, wanted: want };
  },
  sellFish(key) {
    const gs = this.gs(); if (!this.marketOpen()) return { ok: false, why: '集市还没开张' };
    const p = this.fishPrice(key, gs); if (!p) return { ok: false, why: '找不到这条鱼' };
    if (key[0] === 'b') { const i = gs.basket.findIndex(x => String(x.id) === key.slice(1)); if (i < 0) return { ok: false }; if (gs.basket[i].nick) return { ok: false, why: '有名字的鱼舍不得卖' }; const f = gs.basket.splice(i, 1)[0]; try { Bloodline.noteSale?.(f); } catch (e) { /* V5-I */ } }
    else gs.stacks[p.type]--;
    gs.coins += p.price;
    AudioManager.sfxSell?.(); UIManager.updateHUD?.(); UIManager.refresh?.('basket'); Game._requestAutosave?.();
    GameBus.emit('harbor:sell', p.type, p.price);
    return { ok: true, text: `小帆收下了${FISH_TYPES[p.type].name}：+${p.price} 金币${p.wanted ? '（今天特别想要！）' : ''}` };
  },

  /* ---------- the little garden plot ---------- */
  gardenStage() { const g = this.ensure().garden; if (!g) return -1; return Math.min(3, Math.max(0, this.today() - g.day)); },
  plant() {
    const gs = this.gs(), h = this.ensure(gs);
    if (h.garden) return { ok: false, why: '花圃里已经种着海灯花了' };
    if (!(gs.inventory?.hb_seed > 0)) return { ok: false, why: '没有海灯花种子。集市日去页先生的摊子买吧' };
    gs.inventory.hb_seed--; h.garden = { day: this.today() };
    AudioManager.sfxButton?.(); Game._requestAutosave?.();
    GameBus.emit('harbor:plant');
    return { ok: true, text: `种下了海灯花！${HARBOR_GARDEN_DAYS} 天后开花。` };
  },
  harvest() {
    const gs = this.gs(), h = this.ensure(gs);
    if (!h.garden) return { ok: false, why: '花圃是空的' };
    if (this.gardenStage() < HARBOR_GARDEN_DAYS) return { ok: false, why: `还要 ${HARBOR_GARDEN_DAYS - this.gardenStage()} 天才开花` };
    h.garden = null;
    const list = [{ item: 'hb_flower', n: 2 }];
    if ((gs.inventory?.deco_seaglow || 0) < 4) list.push({ item: 'deco_seaglow', n: 1 });
    if (Math.random() < 0.35) list.push({ item: 'hb_seed', n: 1 });
    const rw = V3H.reward(list, gs);
    AudioManager.sfxAchievement?.(); Game._requestAutosave?.();
    GameBus.emit('harbor:harvest');
    return { ok: true, text: `海灯花开了！收获：${rw.text}` };
  },

  /* ---------- the story beat: 小帆 runs into you in town ---------- */
  playIntro() {
    const gs = this.gs(); if (!gs || typeof StoryTalk === 'undefined') return false;
    const h = this.ensure(gs);
    StoryTalk.play([
      { who: 'hb_fan', text: '站住——！你就是老海爷爷的外孙{name}吧？我找你一上午了！', mood: 'surprise' },
      { who: 'hb_fan', text: '我叫小帆，港湾第一水手！浪伯让我来叫你！', mood: 'smug' },
      { who: 'cat', text: '原来镇上还有这样的港湾喵！', mood: 'surprise' },
      { who: 'hb_lang', text: '哈！当然有！灯塔脚下，栈桥尽头——猫邻港湾！你外公年轻时天天在那儿跟我比钓鱼！', mood: 'proud' },
      { who: 'hb_lang', text: '当然，每次都是我赢。……大概吧。', mood: 'talk' },
      { who: 'hb_fan', text: '港湾住着我们五只猫！酥饼哥做饭超好吃，颜颜姐会画画，页先生守灯塔！', mood: 'happy' },
      { who: 'hb_lang', text: '有空就来坐坐。每周六还有集市，热闹着呢！', mood: 'happy' },
    ], { kicker: '新地点 · 猫邻港湾', left: 'hb_fan', ok: '去看看！', onDone: () => {
      h.intro = true; h.introDay = this.today();
      HarborMap.sync();
      Game._requestAutosave?.();
      GameBus.emit('harbor:unlock');
    } });
    return true;
  },
  /** A chapter is waiting for the player (its invitation is out): the harbor beat waits for a quieter visit. */
  _chapterCalling() {
    const inv = c => { try { return !!(c && c.stage && c.stage() === 'invited' && this.today() - ((c.s && c.s.day) || this.today()) < 2); } catch (e) { return false; } }; // a long-ignored invitation stops holding it back
    return [typeof Chapter2 !== 'undefined' ? Chapter2 : null, typeof Chapter3 !== 'undefined' ? Chapter3 : null, typeof Chapter5 !== 'undefined' ? Chapter5 : null,
      typeof Chapter6 !== 'undefined' ? Chapter6 : null, typeof Chapter7 !== 'undefined' ? Chapter7 : null, typeof Chapter8 !== 'undefined' ? Chapter8 : null].some(inv);
  },
  maybeIntro() {
    if (!this.introDue() || this._introT || this._chapterCalling()) return;
    this._introT = setTimeout(() => {
      this._introT = null;
      if (Game.scene !== 'city' || !this.introDue() || Game._sleeping || UIManager.active) return;
      if (typeof StoryChapters !== 'undefined' && StoryChapters.busy()) return;
      if (!document.getElementById('p5-modal')?.classList.contains('hidden') || this._chapterCalling()) return;
      this.playIntro();
    }, 1400);
  },

  /* ---------- the 委托板: one neighbor request a day ---------- */
  dailyRequest(gs, day) {
    const rng = (() => { let s = ((day * 40503) ^ 0x5bd1e995) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
    const id = HARBOR_IDS[Math.floor(rng() * HARBOR_IDS.length)], C = HARBOR_CATS[id];
    const zones = Dailies._zones(gs), sp = Dailies._species(gs, zones), zN = zones.length, base = 60 + zN * 26;
    const nm = gs.player?.name || '团子';
    const r = { id: `${day}-hb`, npc: id, cur: 0, goal: 1, done: false, pts: 4, harbor: true };
    const fav = C.loves.concat(C.likes).filter(t => typeof t === 'number' && sp.includes(t));
    const commons = sp.filter(t => FISH_TYPES[t].rarity === 'common');
    const pickSp = list => list[Math.floor(rng() * list.length)];
    const FL = {
      hb_lang: { catch: '浪伯想跟你比一比：今天谁钓的{fish}多！', zone: '浪伯说{zone}的鱼最近长得特别大，去看看是不是吹牛。', deliver: '浪伯想要一条{fish}，说是「看看你外公的外孙眼光怎么样」。', photo: '浪伯想要一张照片，证明他没吹牛。' },
      hb_yan: { catch: '颜颜想画{fish}，可以帮她钓几条来看看吗？', zone: '颜颜想知道{zone}的水是什么颜色的。', deliver: '颜颜想近距离画一条{fish}……可以借给她吗？', photo: '颜颜想要一张照片当作画的参考。' },
      hb_su: { catch: '酥饼的新菜要用{fish}！越多越好！', zone: '酥饼听说{zone}的鱼特别鲜。', deliver: '酥饼的小馆缺一条{fish}做今天的招牌菜！', photo: '酥饼想把你的照片贴在菜单上！' },
      hb_ye: { catch: '页先生要记录{fish}的体长，需要几个样本。', zone: '页先生想要{zone}的鱼情记录。', deliver: '页先生想观察一条{fish}，记进灯塔日志。', photo: '页先生想要一张照片，夹在灯塔日志里。' },
      hb_fan: { catch: '小帆要和你比赛：谁先钓到{fish}！', zone: '小帆想听{zone}的冒险故事！先去钓几条鱼吧！', deliver: '小帆想要一条{fish}给海鸥阿白看看！', photo: '小帆想要一张很酷的照片！' },
    }[id];
    let kind = ['catch', 'deliver', 'zone', 'photo'][Math.floor(rng() * 4)];
    if (kind === 'catch' && !sp.length) kind = 'zone';
    if (kind === 'deliver' && !(fav.length || commons.length)) kind = 'zone';
    r.kind = kind;
    if (kind === 'catch') { const t = pickSp(fav.length ? fav : sp); r.type = t; r.goal = FISH_TYPES[t].rarity === 'common' ? 2 : 1; r.text = `帮${C.name}钓 ${r.goal} 条${FISH_TYPES[t].name}`; r.coins = base + r.goal * 16 + (FISH_TYPES[t].basePrice || 10); }
    else if (kind === 'deliver') { const t = pickSp(fav.length ? fav : commons); r.type = t; r.text = `送一条${FISH_TYPES[t].name}给${C.name}`; r.coins = base + 40 + (FISH_TYPES[t].basePrice || 10) * 2; }
    else if (kind === 'zone') { r.zone = zones[Math.floor(rng() * zones.length)] || 'river'; r.goal = 3 + Math.floor(rng() * 2); r.text = `在${FISHING_ZONES.find(z => z.id === r.zone)?.name || '河川'}钓 ${r.goal} 条鱼`; r.coins = base + r.goal * 14; }
    else { const P = DAILY_PHOTOS.filter(p => !p.need || p.need(gs)); const p = P[Math.floor(rng() * P.length)]; r.photo = p.id; r.text = p.text; r.note = p.note; r.coins = base + 16; }
    r.flavor = (FL[kind] || '').replace('{fish}', r.type ? FISH_TYPES[r.type].name : '鱼').replace('{zone}', r.zone ? FISHING_ZONES.find(z => z.id === r.zone)?.name || '' : '').replace('{name}', nm);
    r.coins = Math.round(r.coins / 10) * 10;
    if (rng() < 0.35) r.item = { item: 'harbor_bait', n: 1 };
    return r;
  },
};

/* ---------- StoryTalk: answer buttons on the last line (heart events) ---------- */
(() => {
  if (typeof StoryTalk === 'undefined') return;
  const orig = StoryTalk._afterLine;
  StoryTalk._afterLine = function () {
    const q = this._q;
    if (!q || !q.o || !q.o.choices || q.i < q.lines.length - 1) return orig.apply(this, arguments);
    const foot = this._el.querySelector('.tk-foot'); if (!foot) return orig.apply(this, arguments);
    this._el.querySelector('.tk-more')?.classList.add('hidden');
    this._el.querySelector('.tk-ok')?.classList.add('hidden');
    if (this._el.querySelector('.hb-choices')) return;
    const box = document.createElement('div'); box.className = 'hb-choices'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '你的回答');
    box.innerHTML = q.o.choices.map((c, i) => `<button class="btn hb-choice" data-i="${i}">${_esc(c)}</button>`).join('');
    this._el.querySelector('.tk-box').appendChild(box);
    this._el.querySelector('.tk-box').classList.add('has-choices');
    box.querySelectorAll('.hb-choice').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const o = q.o, i = Number(b.dataset.i);
      this.close(false);
      AudioManager.sfxButton?.();
      setTimeout(() => o.onChoice && o.onChoice(i), 60);
    });
    setTimeout(() => box.querySelector('.hb-choice')?.focus?.(), 40);
  };
  const origPlay = StoryTalk.play;
  StoryTalk.play = function () { const r = origPlay.apply(this, arguments); this._el?.querySelector('.tk-box')?.classList.remove('has-choices'); return r; };
})();

/* ---------- friendship from shared systems (委托板 rewards) goes to the harbor meter ---------- */
(() => {
  if (typeof NPC === 'undefined') return;
  const orig = NPC._addPts;
  NPC._addPts = function (id, n) { if (HARBOR_CATS[id]) return Harbor.addPts(id, n); return orig.apply(this, arguments); };
  // shared code reading a resident's 0–5 hearts (achievements) sees the neighbors' 0–10 meter halved
  const oh = NPC.hearts;
  NPC.hearts = function (id) { if (!HARBOR_CATS[id]) return oh.apply(this, arguments); const h = Harbor.hearts(id); return { lv: Math.floor(h.lv / 2), pts: h.pts, next: h.next, frac: h.frac }; };
})();

/* ---------- one neighbor request a day on the shared 委托板 ---------- */
(() => {
  if (typeof Dailies === 'undefined') return;
  const orig = Dailies.generate;
  Dailies.generate = function (gs, day) {
    const out = orig.apply(this, arguments);
    try { if (Harbor.unlocked(gs) && gs.harbor && gs.harbor.intro) out.push(Harbor.dailyRequest(gs, day)); /* only once you have met the neighbors */ } catch (e) { console.warn('harbor daily', e); }
    return out;
  };
})();

/* ---------- fishing: tips + the companion's bonus ---------- */
const _HB_RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
(() => {
  if (typeof FishingScene === 'undefined') return;
  const P = FishingScene.prototype;
  const tipOn = t => { const h = Game.state && Game.state.harbor; return !!(h && Array.isArray(h.tips) && h.tips.includes(t)); };
  const pick = P._pickSpecies;
  P._pickSpecies = function (df) {
    let def = pick.call(this, df);
    try {
      const gs = this.gs, comp = Harbor.companion(gs), wx = Clock.baseWeather(), tod = getCurrentTimeOfDay();
      let ch = 0;
      if (comp === 'hb_fan') ch += 0.2;
      if (tipOn('tide') && (wx === 'rainy' || wx === 'fog' || wx === 'storm' || tod === 'night')) ch += 0.12;
      if (tipOn('color') && (wx === 'sunny' || wx === 'cloudy') && tod !== 'night') ch += 0.08;
      if (this._v5hBite && (gs.inventory?.harbor_bait || 0) > 0) { gs.inventory.harbor_bait--; ch += 0.4; this._v5hBaitUsed = true; }
      if (ch > 0 && Math.random() < ch) {
        const d2 = pick.call(this, df);
        if ((_HB_RANK[d2.rarity] || 0) > (_HB_RANK[def.rarity] || 0)) { def = d2; if (this._v5hBite) this._v5hSpotted = true; }
      }
    } catch (e) { /* bonus only */ }
    return def;
  };
  const notice = P._notice;
  P._notice = function () { this._v5hBite = true; this._v5hSpotted = false; try { return notice.apply(this, arguments); } finally { this._v5hBite = false; if (this._v5hSpotted) HarborCompanion.say(this, 'rare'); } };
  const land = P._landBobber;
  P._landBobber = function () {
    const r = land.apply(this, arguments);
    try {
      let k = 1; const hr = getGameHour(), comp = Harbor.companion(this.gs);
      if (tipOn('birds') && hr < 11) k *= 0.85;
      if (tipOn('gulls') && hr >= 6 && hr < 18) k *= 0.9;
      if (comp === 'hb_ye') k *= 0.8;
      if (k < 1 && Number.isFinite(this._noticeAt) && Number.isFinite(this._waitStart)) this._noticeAt = this._waitStart + (this._noticeAt - this._waitStart) * k;
    } catch (e) { /* */ }
    return r;
  };
  const bite = P._bite;
  P._bite = function () { const r = bite.apply(this, arguments); try { if (Harbor.companion(this.gs) === 'hb_yan' && this._window) this._window *= 1.25; } catch (e) { /* */ } return r; };
  const mk = P._makeFish;
  P._makeFish = function (def, df) { const f = mk.apply(this, arguments); try { if (Harbor.companion(this.gs) === 'hb_lang' && f.birthScale) f.birthScale = Math.min(1, f.birthScale * 1.1); } catch (e) { /* */ } return f; };
  const cast = P._cast;
  P._cast = function () {
    const before = this.state;
    const r = cast.apply(this, arguments);
    try {
      if (before !== 'cast' && this.state === 'cast' && Harbor.companion(this.gs) === 'hb_su') {
        const T = this._v5hTrip || (this._v5hTrip = { casts: 0, snacks: 0 });
        T.casts++;
        if (T.casts % 3 === 0 && T.snacks < 5) {
          T.snacks++;
          const gs = this.gs; gs.stamina = Math.min(gs.maxStamina || 100, (gs.stamina ?? 0) + 6);
          UIManager._updateStaminaBar?.(gs);
          const p = HarborCompanion.pos(this); if (p) this._floater('饭团 体力+6', p.x + 36, p.y - 6, '#ffd27a', 14, 1.4, 'rise');
          HarborCompanion.say(this, 'snack');
        }
      }
    } catch (e) { /* */ }
    return r;
  };
})();

/** The neighbor sitting on the dock while you fish (js/scenes/fishing.js calls draw()). */
const HarborCompanion = {
  _say: null,
  pos(scene) {
    const G = scene._geo ? scene._geo() : null; if (!G) return null;
    const ck = (typeof Cat !== 'undefined' && Cat.GAME_K) || 1;
    const sc = Math.max(0.62, Math.min(1.15, G.dockW / 150)) * ck * 0.78;
    // a roomy dock: sit behind 团子 at the land end; a narrow phone dock: sit on the end, feet over the water
    const x = G.dockW >= 120 ? Math.max(18, G.dockW * 0.13) : G.dockW - Math.max(6, G.dockW * 0.06);
    return { x, y: G.deckY - 4 - (G.boat ? 4 : 0), sc };
  },
  say(scene, kind) {
    const id = Harbor.companion(scene?.gs); if (!id) return;
    const L = HARBOR_CATS[id].lines.fish || {};
    const text = kind === 'snack' ? '吃个饭团吧！' : Harbor._pick(L[kind] || L.idle);
    if (text) this._say = { text: Harbor._fmt(text), t: scene.t || 0, until: (scene.t || 0) + 3.2 };
  },
  draw(ctx, scene, G) {
    try {
      const id = Harbor.companion(scene.gs); if (!id || typeof HarborCats === 'undefined') return;
      if (scene.state === 'reveal') return;
      const p = this.pos(scene), t = scene.t || 0, bob = G.boat ? Math.sin(t * 1.4) * 2 : 0;
      if (!this._said || this._said.scene !== scene) { this._said = { scene, next: t + 2 }; this.say(scene, 'start'); }
      if (t > this._said.next && (!this._say || t > this._say.until)) { this._said.next = t + 18 + Math.random() * 14; if (Math.random() < 0.7) this.say(scene, 'idle'); }
      const light = Math.max(0.45, scene.env?.light ?? 1);
      const mood = this._say && t < this._say.until ? (this._sayKind === 'rare' ? 'surprise' : 'talk') : (scene.state === 'land' ? 'happy' : 'neutral');
      const opts = { id, pose: 'sit', t, scale: p.sc, facing: 1, mood, prop: HARBOR_COMPANION[id].prop === 'rod' || HARBOR_COMPANION[id].prop === 'sketch' ? HARBOR_COMPANION[id].prop : null };
      // V5-Q: dim the neighbor itself at dawn / dusk / night (it used to get a dark disc painted over it)
      if (light < 0.9) this._drawDim(ctx, p, bob, opts, (1 - light) * 0.5);
      else HarborCats.draw(ctx, p.x, p.y + bob, opts);
      if (this._say && t < this._say.until) this._bubble(ctx, scene, G, p, bob, Math.min(1, (this._say.until - t) * 3));
      this.lastPos = p;
    } catch (e) { /* decoration only */ }
  },
  /** V5-Q: draw the neighbor on a small offscreen canvas, tint only its own pixels, then composite. */
  _drawDim(ctx, p, bob, opts, a) {
    const k = ctx.getTransform ? Math.hypot(ctx.getTransform().a, ctx.getTransform().b) : 1;
    const bw = 120 * p.sc, bh = 140 * p.sc, W = Math.ceil(bw * k), H = Math.ceil(bh * k);
    const c = this._dimCv || (this._dimCv = document.createElement('canvas'));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    g.setTransform(k, 0, 0, k, 0, 0);
    HarborCats.draw(g, bw / 2, bh - 14 * p.sc, opts);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(11,24,48,${Math.min(0.5, a).toFixed(3)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    ctx.drawImage(c, p.x - bw / 2, p.y + bob - bh + 14 * p.sc, bw, bh);
  },
  /** V5-Q: the speech bubble keeps clear of 团子's rod and line (and the HUD under the top bar): above the neighbor
   *  when that is clear, else a narrower box tucked left of the rod, else to the right above the rod tip. */
  _bubble(ctx, scene, G, p, bob, alpha) {
    const text = this._say.text, size = 12, y = p.y - 78 * p.sc + bob;
    const tip = scene._rodTip ? scene._rodTip(G, scene.rodBend || 0, scene.rodSwing || 0) : null;
    const segs = [];
    if (tip) { segs.push([G.butt.x, G.butt.y, tip.x, tip.y]); segs.push([tip.x, tip.y, tip.x, tip.y + 30]); const b = scene.bobber; if (b && b.x != null) segs.push([tip.x, tip.y, b.x, b.y]); }
    const cross = (r, [x1, y1, x2, y2]) => { // segment vs box (sampled: cheap and plenty for a few strokes)
      for (let i = 0; i <= 16; i++) { const u = i / 16, x = x1 + (x2 - x1) * u, yy = y1 + (y2 - y1) * u; if (x > r.x - 3 && x < r.x + r.w + 3 && yy > r.y - 3 && yy < r.y + r.h + 3) return true; }
      return false;
    };
    // the canvas HUD (stamina / zone pills, then the hint pill on phones) is drawn over the scene afterwards
    const W = scene.W || G.W || 400, phone = W < 640, pad = phone ? 10 : 14, topMin = pad + (phone ? 30 : 34) + 4;
    const hud = scene._hintBottom ? [{ x: W / 2 - (phone ? 115 : 150), y: 0, w: phone ? 230 : 300, h: scene._hintBottom + 4 }] : [];
    const overHud = r => hud.some(b => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y);
    const tries = [];
    for (const [maxCh, tx, prefer] of [[11, p.x + 8, 0], [7, p.x - 6, -1], [6, p.x - 6, -1], [9, tip ? tip.x - 4 : p.x, 1]]) {
      const m = HarborScene.measure(ctx, text, size, maxCh);
      let bx = prefer < 0 ? tx + 14 - m.w : prefer > 0 ? tx - 14 : tx - m.w / 2;
      bx = Math.max(tx - m.w + 14, Math.min(tx - 14, bx));
      bx = Math.max(4, Math.min(W - m.w - 4, bx));
      let by = y - m.h - 9, ty = y;
      if (prefer > 0 && tip) { by = Math.min(by, tip.y - m.h - 12); ty = by + m.h + 9; }
      const r = { x: bx, y: by, w: m.w, h: m.h };
      const hits = segs.some(sg => cross(r, sg)) || by < topMin || overHud(r);
      tries.push({ r, maxCh, tx, ty, hits });
      if (!hits) break;
    }
    const pick = tries.find(t => !t.hits) || tries[1] || tries[0];
    this.lastBubble = { ...pick.r, maxCh: pick.maxCh, clear: !pick.hits };
    HarborScene.bubble(ctx, pick.tx, pick.ty, text, alpha, size, pick.r.x + pick.r.w / 2, pick.maxCh);
  },
};

/* ---------- the town map pin (added to the storybook map once the harbor is unlocked) ---------- */
const HarborMap = {
  SVG: `<g transform="translate(1092 742)" class="hb-map"><g class="map-pin town-loc" data-loc="harbor" data-lx="1100" data-ly="770" onclick="Game.switchScene('harbor')" role="button" tabindex="0" aria-label="猫邻港湾"><g class="bld">
    <ellipse cx="0" cy="6" rx="78" ry="12" fill="rgba(90,70,50,.2)"/>
    <path d="M-30 4 L60 4 L66 30 L-24 30 Z" fill="#d8ad7e" stroke="#7b6157" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-20 4 V36 M10 4 V36 M40 4 V36" stroke="#8a6340" stroke-width="4"/>
    <path d="M-28 14 H62 M-26 22 H64" stroke="#b98a5e" stroke-width="1.4"/>
    <path d="M-66 2 V-30 L-50 -46 L-34 -30 V2 Z" fill="#7fb3d0" stroke="#7b6157" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-70 -28 L-50 -50 L-30 -28" fill="none" stroke="#c05a48" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect class="win" x="-56" y="-24" width="11" height="10" rx="2" fill="#bfe1e8" stroke="#7b6157" stroke-width="1.6"/>
    <path d="M-32 2 V-22 L-18 -36 L-4 -22 V2 Z" fill="#f2c6d8" stroke="#7b6157" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-36 -20 L-18 -40 L0 -20" fill="none" stroke="#7b3a63" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect class="win" x="-24" y="-18" width="12" height="11" rx="2" fill="#fff1c2" stroke="#7b6157" stroke-width="1.6"/>
    <path d="M-2 2 V-18 H24 V2 Z" fill="#ffd9a8" stroke="#7b6157" stroke-width="2"/><path d="M-6 -16 L11 -30 L28 -16 Z" fill="#e0483c" stroke="#7b6157" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-2 -10 h26" stroke="#e0483c" stroke-width="3" stroke-dasharray="4 3"/>
    <g class="cm-boat bob2"><path d="M20 42 Q40 52 62 42 L58 36 H24 Z" fill="#5b8fd8" stroke="#7b6157" stroke-width="1.8" stroke-linejoin="round"/><path d="M40 36 V6" stroke="#7b6157" stroke-width="1.8"/><path d="M42 8 L58 32 H42 Z" fill="#fffaf2" stroke="#7b6157" stroke-width="1.4"/></g>
    <circle cx="58" cy="-2" r="3" fill="#ffd98a"/><path d="M58 1 V4" stroke="#7b6157" stroke-width="1.4"/>
  </g></g></g>`,
  sync() {
    const svg = document.getElementById('city-map-svg'); if (!svg) return;
    const on = Harbor.unlocked();
    let g = svg.querySelector('.hb-map');
    if (on && !g) {
      const ref = svg.querySelector('.cm-cloudshadow');
      const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); tmp.innerHTML = this.SVG; g = tmp.firstElementChild;
      if (ref) svg.insertBefore(g, ref); else svg.appendChild(g);
      const loc = g.querySelector('.town-loc');
      loc.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); Game.switchScene('harbor'); } });
      loc.addEventListener('mouseenter', () => document.querySelector('.town-label[data-for="harbor"]')?.classList.add('hot'));
      loc.addEventListener('mouseleave', () => document.querySelector('.town-label[data-for="harbor"]')?.classList.remove('hot'));
    } else if (!on && g) g.remove();
    if (Game.scene === 'city') { UIManager._buildCityLabels?.(); requestAnimationFrame(() => UIManager._layoutCity?.()); }
  },
};

/* ---------- save / load (same wrap pattern as js/wardrobe.js; save.js untouched) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.harbor) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.harbor = JSON.parse(JSON.stringify(gs.harbor)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V5-H harbor save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const hb = data && data.harbor && typeof data.harbor === 'object' && !Array.isArray(data.harbor) ? data.harbor : null;
    const d = origMigrate.call(this, data);
    Game._v5hPending = hb;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit ? origInit.apply(this, arguments) : undefined;
    const gs = this.state, pend = this._v5hPending; this._v5hPending = null;
    if (gs) { if (pend) gs.harbor = pend; Harbor.ensure(gs); }
    Harbor._cur = {}; Harbor._mood = {};
    try { HarborMap.sync(); } catch (e) { /* map not ready */ }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v5hPending = null; return origNew.apply(this, arguments); };
})();

/* ---------- town map: label sub-title + avatar; the scene switch ---------- */
(() => {
  if (typeof UIManager === 'undefined' || typeof Game === 'undefined') return;
  if (UIManager._CITY_SUB) UIManager._CITY_SUB.harbor = '猫邻居们';
  if (UIManager._CITY_NPC) UIManager._CITY_NPC.harbor = 'hb_fan';
  const origCity = UIManager.updateCityUI;
  UIManager.updateCityUI = function () {
    try { HarborMap.sync(); } catch (e) { /* */ }
    const r = origCity.apply(this, arguments);
    try { const l = document.querySelector('.town-label[data-for="harbor"]'); if (l && !Game.state.harbor?.intro && !l.querySelector('.tl-new')) l.insertAdjacentHTML('beforeend', '<span class="tl-new"></span>'); } catch (e) { /* */ }
    return r;
  };
  const origSwitch = Game.switchScene;
  Game.switchScene = function (s) {
    if (s === 'harbor' && !Harbor.unlocked()) { Game.notify?.('港湾还没有开放', 'info'); s = 'city'; }
    const r = origSwitch.call(this, s);
    const el = document.getElementById('scene-harbor');
    if (el) el.style.display = s === 'harbor' ? '' : 'none';
    if (s === 'harbor') {
      document.querySelectorAll('.scene-tab').forEach(t => t.classList.toggle('active', t.dataset.scene === 'city'));
      HarborScene.enter();
    } else HarborScene.leave();
    return r;
  };
  const origTear = Game._teardown;
  Game._teardown = function () {
    try { HarborScene.leave(); const el = document.getElementById('scene-harbor'); if (el) el.style.display = 'none'; } catch (e) { /* */ }
    return origTear.apply(this, arguments);
  };
})();

/* ---------- GameBus wiring ---------- */
(() => {
  if (typeof GameBus === 'undefined') return;
  GameBus.on('travel:home', () => { const h = Game.state?.harbor; if (h && h.companion) { const n = Harbor.name(h.companion.id); h.companion = null; if (Game.fishing) Game.fishing._v5hTrip = null; Game.notify?.(`${n}：「今天钓得真开心！下次再一起去吧！」`, 'info'); Game._requestAutosave?.(); } });
  GameBus.on('day:end', () => { const h = Game.state?.harbor; if (h) h.companion = null; });
  GameBus.on('day:start', () => {
    if (!Harbor.unlocked()) return;
    Harbor._cur = {};
    if (Harbor.isMarketDay()) setTimeout(() => Game.notify?.('今天是港湾集市日！08:00–16:00，猫邻居们在广场摆摊。', 'achievement'), 4800);
    if (Harbor.gardenStage() >= HARBOR_GARDEN_DAYS) setTimeout(() => Game.notify?.('港湾小花圃里的海灯花开了！', 'info'), 6200);
  });
  GameBus.on('catch', fish => {
    try { const s = Game.fishing; if (!s || !Harbor.companion(s.gs)) return; const r = _HB_RANK[fish?.def?.rarity] || 0; HarborCompanion._sayKind = r >= 2 ? 'rare' : 'catch'; HarborCompanion.say(s, r >= 2 ? 'rare' : 'catch'); } catch (e) { /* */ }
  });
})();

/* ---------- quest log: a 猫邻港湾 section ---------- */
(() => {
  if (typeof QuestLog === 'undefined') return;
  const oh = QuestLog.html;
  QuestLog.html = function () {
    const h = oh.apply(this, arguments);
    try {
      if (!Harbor.unlocked()) return h;
      const rows = HARBOR_IDS.map(id => {
        const hh = Harbor.hearts(id), ev = Harbor.c(id).ev, nx = HARBOR_CATS[id].events[ev];
        const note = nx ? (hh.lv >= nx.hearts ? `心事「${nx.title}」等你去听` : `${nx.hearts} 心：心事 ${ev + 1}`) : '三段心事都听完了';
        return `<div class="hb-ql-row"><span class="v4b-face" style="background:${Portraits.BG[id]}">${Dailies._face ? Dailies._face(id, 34, 'neutral') : ''}</span><span class="hb-ql-n">${_esc(Harbor.name(id))}<small>${hh.lv} 心 · ${_esc(note)}</small></span></div>`;
      }).join('');
      const sec = `<div class="section-head">${icon('anchor', 16)}猫邻港湾</div><div class="hb-ql">${rows}<button class="btn btn-sm" onclick="UIManager.closePanel();Game.switchScene('harbor')">${icon('anchor', 14)}去港湾</button></div>`;
      const i = h.lastIndexOf('<div class="ql-foot">'); return i < 0 ? h + sec : h.slice(0, i) + sec + h.slice(i);
    } catch (e) { return h; }
  };
})();

/* ---------- debug hooks (tests / console) ---------- */
Harbor.debug = {
  unlock() { const gs = Game.state; Story.ensure(gs); gs.story.done = true; gs.story.step = 'done'; Harbor.ensure(gs).intro = true; HarborMap.sync(); return true; },
  setHearts(id, lv) { const c = Harbor.c(id); c.pts = HARBOR_HEART_PTS[Math.max(0, Math.min(10, lv))]; return Harbor.hearts(id); },
  time(minute, day) { const c = Game.state.clock; if (Number.isFinite(day)) c.day = day; c.minute = minute; GameBus.emit('clock:minute', c, 0); return Clock.hhmm(); },
  weather(w) { const c = Game.state.clock; c.wx = { today: w, changeAt: null, changeTo: null, tomorrow: w }; return w; },
};
