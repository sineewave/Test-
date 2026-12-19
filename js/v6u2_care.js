'use strict';
// AquaWorld — V6-U2 鱼缸照料与潜水气瓶：点哪儿撒哪儿的喂食模式、聪明的鱼、剩饵变脏、照料帮手（小田螺 / 清道夫 / 海参 /
// 清洁虾「海洋医生」）、自动喂食器、过滤升级；潜水 HUD 的体力条，每天 3 瓶免费的气、海上流动商人、用潜水材料升级气瓶。
/* ==========================================================================
   V6-U2 — loaded last (index.html). Everything is runtime wraps + mixins; shared files only carry
   small hooks marked `// V6-U2`:
     js/scenes/tank.js   _u2Wants(f) / _u2ChaseV(f,cruise) / _u2Eat(f,p) / _u2Rot(p) / p.restS
     js/scenes/dive.js   _tryCharge(true) for a real swim-down (scripted callers pass nothing)
   State (saved through SaveSystem.save / migrate wraps, like js/bubble_skill.js):
     gs.tankCare = { pinch (pinches left in the open food bag), feeder:{day,done:[min],last}, doctor:{id,since}|null,
                     healed, wasted, tipFeed }
     gs.air      = { day, freeUsed (free fills used today), extra (merchant fills), mats:{copper,nodule}, merchant:{day,n,price}|null, used }
   Air-tank upgrades are inventory items air_up1..3 (shop 潜水 tab). Old saves: both objects are created on load.
   ========================================================================== */

/* ---------- numbers (all tunables live here; listed in the V6-U2 report) ---------- */
const U2 = {
  // feed mode
  PINCHES_PER_BAG: 4,     // one 基础鱼粮 bag (15 coins) = 4 pinches
  FLAKES_PER_PINCH: 3,    // flakes dropped per tap
  FLAKE_HUNGER: 8,        // hunger removed per flake → a pinch ≈ 24, a bag ≈ 96 (the old 4-pellet bag was 88)
  SATED: 15,              // hunger ≤ this: 「饱了」 — ignores food and swims away from it
  HUNGRY: 55,             // hunger ≥ this: red ring in feed mode
  EAT_CD: 2.0,            // s a fish waits after a flake (fast fish can't hoover a whole pinch)
  SHY_R: 70,              // px: a sated fish turns away from food this close
  FULL_HINT_CD: 4,        // s between 「饱了」 bubbles per fish
  CHASE_MIN: 1.1,         // chase speed floor (vx units, ×24 px/s): slow fish still reach the food
  CHASE_MAX: 2.2,         // chase speed cap: fast fish don't zoom across and take everything
  FLAKE_REST_S: 8,        // s a flake lies on the sand before it starts to fade
  ROT_DIRT: 1.5,          // clean points lost per flake that rots uneaten (an old 22-hunger pellet: ×2.75, capped 3)
  // helpers: clean points per game day (1200 min) — base dirt is ≈20/day with 4 fish, ≈29 with 10
  SNAIL_CLEAN: 2, SNAIL_MAX: 3,
  PLECO_CLEAN: 5, PLECO_MAX: 2,
  CUKE_CLEAN: 4, CUKE_MAX: 2, CUKE_TYPE: 23, // 海参 kept in the home tank (V6-T makes it keepable)
  FILTER_CLEAN: 10, FILTER_FLOOR: 70, FILTER_FLOOR_RATE: 40, // 过滤升级: +10/day, and +40/day while below 70%
  // 清洁虾「海洋医生」
  SHRIMP_MAX: 2,
  DOCTOR_BELOW: 55,       // treats the unhappiest fish with mood below this
  DOCTOR_MOOD_PER_MIN: 0.25, // mood per game minute per shrimp (≈ +15 an hour with one shrimp)
  DOCTOR_VISIT_MIN: 120,  // game minutes per patient before switching
  // 自动喂食器
  FEEDER_AT: [480, 1020], // 08:00 and 17:00
  FEEDER_MIN_HUNGER: 35,  // only fish hungrier than this get a pinch
  FEEDER_HUNGER: 24,      // hunger removed per fish (= one pinch from stock)
};
const U2_AIR = {
  FREE_PER_DAY: 3,        // the first 3 dives each game day get a free fill (town / dock refills never cost coins)
  EXTRA_MAX: 4,           // extra fills you can carry (only from the 海上流动商人)
  MERCHANT_CHANCE: 0.2,   // chance per trolling / voyage trip to meet the wandering sea merchant
  MERCHANT_MIN: 1, MERCHANT_MAX: 2, // fills he has for sale
  MERCHANT_PRICE: 60,     // coins per extra fill (fair: about one chest's worth)
  COPPER_CHEST: 0.18,     // 沉船铜片 chance per treasure chest (any zone)
  NODULE_CHEST: 0.07,     // 深海锰结核 chance per chest in the open / deep sea (NODULE_ZONES) or below NODULE_Y
  NODULE_ZONES: ['ocean', 'deep', 'offshore', 'polar'], NODULE_Y: 1600,
};
const U2_MATS = { copper: { name: '沉船铜片', col: '#e0904a' }, nodule: { name: '深海锰结核', col: '#5a5470' } };
/** Air-tank capacity upgrades (tiers): oxygen seconds added on top of the suit, coins + dive materials. */
const U2_AIR_UPS = [
  { id: 'air_up1', name: '大容量气瓶', o2: 15, price: 800,  mats: { copper: 2 } },
  { id: 'air_up2', name: '双联气瓶',   o2: 30, price: 2500, mats: { copper: 4, nodule: 1 } },
  { id: 'air_up3', name: '深潜混气瓶', o2: 50, price: 6000, mats: { copper: 3, nodule: 3 } },
];
const U2_SHOP = [
  { id: 'snail',          name: '小田螺',       icon: '🐌', category: 'tank', price: 80,   maxOwn: U2.SNAIL_MAX,
    desc: `慢慢啃掉沙上和玻璃上的青苔：清洁度每天 +${U2.SNAIL_CLEAN}（不占鱼缸位置）` },
  { id: 'pleco',          name: '清道夫',       icon: '🐟', category: 'tank', price: 280,  maxOwn: U2.PLECO_MAX,
    desc: `吸盘嘴的老实鱼，整天打扫沙底：清洁度每天 +${U2.PLECO_CLEAN}（不占鱼缸位置）` },
  { id: 'cleaner_shrimp', name: '清洁虾「海洋医生」', icon: '🦐', category: 'tank', price: 450, maxOwn: U2.SHRIMP_MAX,
    desc: '给心情不好的鱼做「清洁护理」，慢慢把它治开心' },
  { id: 'auto_feeder',    name: '自动喂食器',   icon: '⏲', category: 'tank', price: 1200, maxOwn: 1,
    desc: `每天 08:00 和 17:00 给饿了的鱼各撒一撮鱼粮（用你的鱼粮存货）` },
  { id: 'auto_cleaner',   name: '过滤升级·自动清洁器', icon: '🫧', category: 'tank', price: 2400, maxOwn: 1,
    desc: `清洁度每天 +${U2.FILTER_CLEAN}，而且不会低于 ${U2.FILTER_FLOOR}%` },
  ...U2_AIR_UPS.map((u, i) => ({ id: u.id, name: u.name, icon: '🫙', category: 'dive', price: u.price, maxOwn: 1,
    desc: `气瓶升级 ${i + 1}/${U2_AIR_UPS.length}：每次下潜氧气 +${u.o2} 秒（在潜水服之上）· 另需 ${Object.entries(u.mats).map(([k, n]) => `${U2_MATS[k].name}×${n}`).join('、')}` })),
];
const _u2Ch = (gs, n) => !!(gs && gs.story && gs.story['ch' + n] && gs.story['ch' + n].stage === 'done');
const _u2Stars = gs => (gs && gs.tank && gs.tank.stars) || 1;
/** Shop unlock gates (mid-game): a story chapter, or the aquarium's star level, whichever comes first. */
const U2_GATES = {
  snail:          { ok: gs => _u2Ch(gs, 2) || _u2Stars(gs) >= 2, why: '第二章「生命的奥秘」完成，或水族馆 ★2' },
  pleco:          { ok: gs => _u2Ch(gs, 2) || _u2Stars(gs) >= 2, why: '第二章「生命的奥秘」完成，或水族馆 ★2' },
  cleaner_shrimp: { ok: gs => _u2Ch(gs, 3) || _u2Stars(gs) >= 3, why: '第三章「远洋」完成，或水族馆 ★3' },
  auto_feeder:    { ok: gs => _u2Ch(gs, 4) || _u2Stars(gs) >= 3, why: '第四章「深蓝」完成，或水族馆 ★3' },
  auto_cleaner:   { ok: gs => _u2Ch(gs, 5) || _u2Stars(gs) >= 4, why: '第五章「评比之夜」完成，或水族馆 ★4' },
};

/* ---------- shop data, icons, wording ---------- */
(() => {
  for (const it of U2_SHOP) if (!SHOP_ITEMS.some(x => x.id === it.id)) SHOP_ITEMS.push(it);
  const tankTab = SHOP_TABS.find(t => t.id === 'tank');
  if (tankTab && tankTab.items) for (const id of ['snail', 'pleco', 'cleaner_shrimp', 'auto_feeder', 'auto_cleaner']) if (!tankTab.items.includes(id)) tankTab.items.push(id);
  // 丰年虾 is breeding-room fry food; the tank only eats 基础鱼粮 — make the shop say so
  const food = SHOP_ITEMS.find(x => x.id === 'fish_food'), brine = SHOP_ITEMS.find(x => x.id === 'brine_shrimp');
  if (food) food.desc = `鱼缸的口粮：在鱼缸点「喂食」，点哪儿撒哪儿（一袋 ${U2.PINCHES_PER_BAG} 撮）`;
  if (brine) brine.desc = '繁育室鱼苗专用（鱼缸的鱼不吃）：每喂 5 次鱼苗长成幼鱼';
  if (typeof _ICON_BODIES !== 'undefined') {
    const D = ' fill="currentColor" fill-opacity=".2"', S = ' fill="currentColor" stroke="none"';
    Object.assign(_ICON_BODIES, {
      snail: `<path${D} d="M13.5 6.5a5.5 5.5 0 1 1 0 11h-2a5.5 5.5 0 0 1 2-11z"/><path d="M13.6 9.6a2.5 2.5 0 1 1-2.4 3.1"/><path d="M3 18.5h15.5c1.2 0 2-.8 2.5-2M5.5 18.5c-1.6-1-2.5-2.6-2.5-4.5M3 14l-1-3M4.6 13.2l.3-3.2"/>`,
      feeder: `<path${D} d="M5 4.5h14v6.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M9.5 13v2.2l2.5 2.3 2.5-2.3V13M8 8h4"/><circle cx="16" cy="8" r="1"${S}/><path d="M11 20.5h.01M13.5 21.5h.01M12.2 19.6h.01"/>`,
      filter: `<path${D} d="M14 3.5h5.5v11a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2z"/><path d="M16.7 16.5v4M14 7.5H9.5a3 3 0 0 0-3 3v1M16 7h1.5M16 10h1.5M16 13h1.5"/><circle cx="5.5" cy="15.5" r="1.3"/><circle cx="7.5" cy="19.5" r="1"/>`,
    });
  }
  if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, { snail: 'snail', pleco: 'fish', cleaner_shrimp: 'shrimp', auto_feeder: 'feeder', auto_cleaner: 'filter', air_up1: 'oxygen', air_up2: 'oxygen', air_up3: 'oxygen' });
  if (typeof SHOP_TIERS !== 'undefined') SHOP_TIERS.airtank = { name: '气瓶', ids: U2_AIR_UPS.map(u => u.id) };
})();

/* ==========================================================================
   CARE STATE + GAME-CLOCK LOGIC (runs while you are away from the tank too)
   ========================================================================== */
const U2Care = {
  ensure(gs = Game.state) {
    if (!gs) return null;
    let c = gs.tankCare;
    if (!c || typeof c !== 'object') c = gs.tankCare = {};
    c.pinch = Math.max(0, Math.min(U2.PINCHES_PER_BAG - 1, Math.round(Number(c.pinch) || 0)));
    if (!c.feeder || typeof c.feeder !== 'object' || !Array.isArray(c.feeder.done)) c.feeder = { day: 0, done: [], last: null };
    if (c.doctor && (typeof c.doctor !== 'object' || c.doctor.id == null)) c.doctor = null;
    if (c.doctor === undefined) c.doctor = null;
    c.healed = Math.max(0, Number(c.healed) || 0); c.wasted = Math.max(0, Number(c.wasted) || 0);
    return c;
  },
  /** Pinches the player can still drop (open bag + unopened bags). */
  pinches(gs = Game.state) { const c = this.ensure(gs); return c.pinch + ((gs.inventory && gs.inventory.fish_food) || 0) * U2.PINCHES_PER_BAG; },
  /** Use one pinch of the normal fish-food stock (opens a new bag when the open one is empty). */
  takePinch(gs = Game.state) {
    const c = this.ensure(gs), inv = gs.inventory || (gs.inventory = {});
    if (c.pinch > 0) { c.pinch--; return true; }
    if ((inv.fish_food || 0) > 0) { inv.fish_food--; c.pinch = U2.PINCHES_PER_BAG - 1; return true; }
    return false;
  },
  counts(gs = Game.state) {
    const inv = (gs && gs.inventory) || {};
    return {
      snail: Math.min(U2.SNAIL_MAX, inv.snail || 0), pleco: Math.min(U2.PLECO_MAX, inv.pleco || 0),
      cuke: Math.min(U2.CUKE_MAX, ((gs && gs.tankFish) || []).filter(f => f && (f.type === U2.CUKE_TYPE || (f.def && f.def.id === U2.CUKE_TYPE))).length),
      shrimp: Math.min(U2.SHRIMP_MAX, inv.cleaner_shrimp || 0), feeder: (inv.auto_feeder || 0) > 0, filter: (inv.auto_cleaner || 0) > 0,
    };
  },
  /** Clean points per game day the helpers add (not counting the filter's floor boost). */
  cleanPerDay(gs = Game.state) {
    const k = this.counts(gs);
    return k.snail * U2.SNAIL_CLEAN + k.pleco * U2.PLECO_CLEAN + k.cuke * U2.CUKE_CLEAN + (k.filter ? U2.FILTER_CLEAN : 0);
  },
  patient(gs = Game.state) { const c = this.ensure(gs); return c.doctor ? (gs.tankFish || []).find(f => f.id === c.doctor.id) || null : null; },
  /** `moved` game minutes passed (after Aquarium.tick, same 'clock:minute' event). */
  tick(moved, c) {
    const gs = Game.state; if (!gs || !gs.tank || !moved || moved < 0) return;
    const care = this.ensure(gs), t = gs.tank, F = gs.tankFish || [], k = this.counts(gs);
    // cleaners
    let gain = this.cleanPerDay(gs) / 1200 * moved;
    if (k.filter && t.clean < U2.FILTER_FLOOR) gain += U2.FILTER_FLOOR_RATE / 1200 * moved;
    if (gain > 0) t.clean = Math.min(100, t.clean + gain);
    // 海洋医生
    if (k.shrimp && F.length) {
      const now = (c.day || 0) * 1440 + (c.minute || 0);
      let pat = this.patient(gs);
      const healed = pat && (pat.mood ?? 65) >= U2.DOCTOR_BELOW + 10;
      if (!pat || healed || now - (care.doctor.since || 0) > U2.DOCTOR_VISIT_MIN) {
        if (healed) care.healed++;
        const cand = F.filter(f => (f.mood ?? 65) < U2.DOCTOR_BELOW).sort((a, b) => (a.mood ?? 65) - (b.mood ?? 65));
        const next = cand.find(f => f !== pat) || (pat && !healed && (pat.mood ?? 65) < U2.DOCTOR_BELOW + 10 ? pat : null);
        care.doctor = next ? { id: next.id, since: now } : null;
        if (next && next !== pat) GameBus.emit('u2:doctor', next);
        pat = next;
      }
      if (pat) pat.mood = Math.min(100, (pat.mood ?? 65) + Math.min(20, U2.DOCTOR_MOOD_PER_MIN * k.shrimp * moved));
    } else if (care.doctor) care.doctor = null;
    // 自动喂食器
    if (k.feeder) {
      const end = c.minute, start = end - moved;
      for (const at of U2.FEEDER_AT) if (start < at && end >= at) this.autoFeed(gs, at, c.day);
    }
  },
  autoFeed(gs, at, day) {
    const care = this.ensure(gs);
    if (care.feeder.day !== day) care.feeder = { day, done: [], last: care.feeder.last || null };
    if (care.feeder.done.includes(at)) return null;
    care.feeder.done.push(at);
    const hungry = (gs.tankFish || []).filter(f => (f.hunger ?? 20) > U2.FEEDER_MIN_HUNGER).sort((a, b) => b.hunger - a.hunger);
    let fed = 0, out = false;
    for (const f of hungry) {
      if (!this.takePinch(gs)) { out = true; break; }
      f.hunger = Math.max(0, f.hunger - U2.FEEDER_HUNGER); fed++;
    }
    const res = care.feeder.last = { day, at, fed, out };
    GameBus.emit('u2:feeder', res);
    const hh = `${String(Math.floor(at / 60)).padStart(2, '0')}:00`;
    if (out) Game.notify(`自动喂食器（${hh}）：鱼粮用完了${fed ? `，只喂到 ${fed} 条` : ''}。去商场补点鱼粮吧`, 'warning');
    else if (Game.scene === 'tank') Game.notify(fed ? `自动喂食器（${hh}）：给 ${fed} 条饿了的鱼各撒了一撮鱼粮` : `自动喂食器（${hh}）：大家都不饿，没有撒粮`, 'info');
    return res;
  },
};
GameBus.on('clock:minute', (c, moved) => { try { U2Care.tick(moved, c); } catch (e) { console.warn('u2 care tick', e); } });

/* ==========================================================================
   TANK SCENE: feed mode, smart fish, rot → dirt, hunger rings, critters + devices
   ========================================================================== */
const U2_COL = { full: '#8ef0b4', mid: '#ffd36b', hungry: '#ff8a6b' };
const _u2Clamp = (v, a, b) => Math.max(a, Math.min(b, v));

Object.assign(TankScene.prototype, {
  /** Tank hooks (js/scenes/tank.js). */
  _u2Wants(f) { return (f.hunger ?? 20) > U2.SATED && !(f._u2cd > 0); },
  _u2ChaseV(f, cruise) {
    const hk = _u2Clamp(((f.hunger ?? 20) - U2.SATED) / (100 - U2.SATED), 0, 1);
    return _u2Clamp(cruise * TANK_CHASE_MULT, U2.CHASE_MIN, U2.CHASE_MAX) * (0.85 + 0.35 * hk);
  },
  _u2Eat(f, p) {
    Aquarium.ensureFish(f);
    f.hunger = Math.max(0, f.hunger - (p.val != null ? p.val : AQ.FEED_PELLET));
    f._u2cd = U2.EAT_CD;
    if (f.hunger <= U2.SATED) this._u2Full(f);
    GameBus.emit('u2:ate', f);
  },
  _u2Full(f) {
    if ((f._u2fullT || 0) > this.t) return;
    f._u2fullT = this.t + U2.FULL_HINT_CD;
    f._u2fullShown = (f._u2fullShown || 0) + 1;
    this._p7Label(f.x, f.y - 28, '饱了', U2_COL.full);
  },
  _u2Rot(p) {
    const gs = this.gs, t = gs.tank; if (!t) return;
    const d = Math.min(3, U2.ROT_DIRT * (p.val != null ? p.val : AQ.FEED_PELLET) / U2.FLAKE_HUNGER);
    t.clean = Math.max(0, t.clean - d);
    const care = U2Care.ensure(gs); care.wasted++;
    const td = Aquarium.today(gs); td.wasted = (td.wasted || 0) + 1;
    this._u2RotSum = (this._u2RotSum || 0) + d;
    if (this._p7) this._p7.fx.push({ label: '变质', x: p.x, y: p.y - 12, vy: -16, life: 1.1, max: 1.1, color: '#c9b27a' });
    if (!this._u2RotNoteT || this.t - this._u2RotNoteT > 8) {
      this._u2RotNoteT = this.t;
      setTimeout(() => { const s = Math.round((this._u2RotSum || 0) * 10) / 10; this._u2RotSum = 0; if (s > 0 && Game.scene === 'tank') Game.notify(`没吃完的鱼粮沉底变质了，水变脏了一点（清洁度 −${s}）`, 'warning'); }, 1200);
    }
    UIManager.p7Hud?.();
  },

  /** Feed mode: drop a pinch at (x, y). Returns false when there is no food. */
  u2Drop(x, y) {
    const gs = this.gs;
    if (!U2Care.takePinch(gs)) {
      Game.notify('鱼粮用完了！去商场「饲料」货架买（15 金币一袋，一袋 4 撮）', 'warning');
      UIManager._u2FeedHint?.(true);
      return false;
    }
    const W = this.W, top = _u2Clamp(y, 10, this._floorTop() - 24), cx = _u2Clamp(x, 14, W - 14);
    for (let i = 0; i < U2.FLAKES_PER_PINCH; i++) {
      this._foodParticles.push({ x: cx + (Math.random() - 0.5) * 22, y: top + (Math.random() - 0.5) * 10, vy: 0.6 + Math.random() * 0.3, sway: Math.random() * Math.PI * 2,
        eaten: false, alpha: 1, _tank: true, age: 0, restT: null, restJitter: (Math.random() - 0.5) * 8, val: U2.FLAKE_HUNGER, restS: U2.FLAKE_REST_S, u2: true });
    }
    if (this._p7) { P7_RING(this._p7.fx, cx, top, 'rgba(255,224,150,0.9)'); this._p7Burst(cx, top, ['#e0a040', '#c8860a', '#ffe08a'], 6); }
    this._p7Snd?.([[880, 'sine', 0.06, 0.003, 0.02, 0.08], [1320, 'sine', 0.04, 0.003, 0.02, 0.1, null, 0.03]]);
    const td = Aquarium.today(gs); td.fed++; td.pinches = (td.pinches || 0) + 1;
    this._u2Drops = (this._u2Drops || 0) + 1;
    UIManager._u2FeedHint?.(true);
    UIManager.updateHUD?.();
    Game._requestAutosave?.();
    return true;
  },

  /** Per frame (after _p7Update): cooldowns, sated fish shy away, critters. */
  _u2Update(dt) {
    const F = this.gs.tankFish || [], food = this._foodParticles.filter(p => !p.eaten && p.alpha > 0.2);
    for (const f of F) {
      if (f._u2cd > 0) f._u2cd -= dt;
      if ((f.hunger ?? 20) > U2.SATED || f.fleeTimer || !food.length) continue;
      let near = null, nd = U2.SHY_R;
      for (const p of food) { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < nd) { nd = d; near = p; } }
      if (!near) continue;
      const dir = f.x >= near.x ? 1 : -1;
      f.vx = dir * Math.max(0.5, f.def.speed * 0.4 * 2.2); f.fleeTimer = 0.8; this._setFacing(f, dir);
      f.baseY += (f.baseY < near.y ? -1 : 1) * 10;
      this._u2Full(f);
    }
    this._u2Critters(dt);
  },

  /* ---------- critters (snails, plecos, the doctor shrimp) and devices ---------- */
  _u2S() { return 1.35 * _u2Clamp(this.W / 1000, 0.7, 1.15); }, // critter art scale (U2Art is drawn ~0.75× fish size)
  _u2Critters(dt) {
    const k = U2Care.counts(this.gs), C = this._u2c || (this._u2c = { snail: [], pleco: [], shrimp: [], feedFx: 0, healT: 0 });
    const W = this.W, S = this._u2S();
    const sync = (arr, n, make) => { while (arr.length < n) arr.push(make(arr.length)); arr.length = n; };
    sync(C.snail, k.snail, i => ({ x: W * (0.15 + 0.3 * i + Math.random() * 0.1), dir: Math.random() < 0.5 ? -1 : 1, ph: Math.random() * 6, sp: 3 + Math.random() * 2, f: 0.25 + 0.4 * Math.random() }));
    sync(C.pleco, k.pleco, i => ({ x: W * (0.3 + 0.4 * i), dir: i % 2 ? -1 : 1, ph: Math.random() * 6, rest: 2 + Math.random() * 3, sp: 0, f: 0.35 + 0.3 * i }));
    sync(C.shrimp, k.shrimp, i => ({ x: W * (0.55 + 0.2 * i), y: 0, dir: -1, ph: Math.random() * 6, hop: 0, tx: null, ty: null }));
    for (const s of C.snail) {
      s.x += s.dir * s.sp * S * dt; s.ph += dt;
      if (s.x < 20 || s.x > W - 20) s.dir *= -1;
      if (Math.random() < dt / 25) s.dir *= -1;
    }
    for (const p of C.pleco) {
      p.ph += dt;
      if (p.rest > 0) { p.rest -= dt; p.sp *= Math.pow(0.1, dt); if (p.rest <= 0) { p.sp = (10 + Math.random() * 10) * S; if (Math.random() < 0.4) p.dir *= -1; } }
      else { p.x += p.dir * p.sp * dt; if (Math.random() < dt / 4) p.rest = 1.5 + Math.random() * 4; }
      if (p.x < 40 * S) { p.x = 40 * S; p.dir = 1; } if (p.x > W - 40 * S) { p.x = W - 40 * S; p.dir = -1; }
      if (Math.random() < dt / 6) this._p7?.fx.push({ x: p.x + p.dir * 24 * S, y: this._p7Sand(p.x, p.f) - 3, vx: (Math.random() - 0.5) * 10, vy: -14, c: '#d8ecd0', r: 1, life: 0.9, max: 0.9, spark: true });
    }
    const pat = U2Care.patient(this.gs);
    C.shrimp.forEach((s, i) => {
      s.ph += dt;
      const ground = this._p7Sand(s.x, 0.5) - 6 * S;
      if (!s.y) s.y = ground;
      if (i === 0 && pat && pat.x != null) {
        // swim over to the patient and clean it (the patient slows down for the "cleaning station")
        const face = pat.targetFacing || pat.facing || 1, tx = pat.x + face * (pat.def.size.w * 0.32 * this._fishScale() + 6), ty = pat.y + 4;
        const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy);
        const sp = Math.min(d, (d > 150 ? 260 : 110) * S * dt); // darts over, then settles in gently
        if (d > 0.5) { s.x += dx / d * sp; s.y += dy / d * sp; }
        s.dir = d > 4 ? (dx > 0 ? 1 : -1) : -face;
        if (d < 26) {
          pat.vx *= Math.pow(0.25, dt); if (Math.abs(pat.vx) < 0.05) pat.vx = 0.05 * (pat.vx >= 0 ? 1 : -1);
          C.healT += dt;
          if (Math.random() < dt * 3) this._p7?.fx.push({ label: '✚', x: pat.x + (Math.random() - 0.5) * 30, y: pat.y - 10 - Math.random() * 10, vy: -22, life: 0.9, max: 0.9, color: '#ffb3c8' });
          if (!s.said || s.said !== pat.id) { s.said = pat.id; this._p7Label(pat.x, pat.y - 34, '海洋医生来啦', '#ffd0dc'); }
        }
        s.working = d < 26;
      } else {
        s.working = false;
        if (s.y < ground - 1) s.y = Math.min(ground, s.y + 40 * S * dt);
        else { s.y = ground; s.hop -= dt; if (s.hop <= 0) { s.hop = 2 + Math.random() * 4; s.dir = Math.random() < 0.5 ? -1 : 1; s.tx = _u2Clamp(s.x + s.dir * (20 + Math.random() * 50) * S, 30, W - 30); }
          if (s.tx != null) { const dx = s.tx - s.x; s.x += Math.sign(dx) * Math.min(Math.abs(dx), 30 * S * dt); } }
      }
    });
    if (C.feedFx > 0) C.feedFx -= dt;
  },
  _u2DrawCritters(ctx) {
    const C = this._u2c; if (!C) return;
    const S = this._u2S(), t = this.t, k = U2Care.counts(this.gs);
    for (const s of C.snail) { const y = this._p7Sand(s.x, s.f); U2Art.snail(ctx, s.x, y, S, s.dir, t + s.ph); }
    for (const p of C.pleco) { const y = this._p7Sand(p.x, p.f); U2Art.pleco(ctx, p.x, y, S, p.dir, t + p.ph, Math.min(1, p.sp / (12 * S))); }
    for (const s of C.shrimp) U2Art.shrimp(ctx, s.x, s.y, S, s.dir, t + s.ph, s.working);
    if (k.feeder) U2Art.feeder(ctx, this.W * 0.42, 2, S, t, C.feedFx > 0 ? C.feedFx : 0);
    if (k.filter) U2Art.filter(ctx, this.W - 26 * S, 2, S, t, this.H);
  },
  /** Feed-mode overlay: a colour ring around each fish + a fullness bubble above it. */
  _u2DrawHunger(ctx) {
    const fs = this._fishScale();
    ctx.save();
    for (const f of this.gs.tankFish || []) {
      const h = f.hunger ?? 20, st = h <= U2.SATED ? 'full' : h >= U2.HUNGRY ? 'hungry' : 'mid', col = U2_COL[st];
      const bs = f.birthScale || 0.6, gsc = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
      const rx = Math.max(16, f.def.size.w * 0.5 * gsc * fs + 6), ry = Math.max(12, f.def.size.h * 0.5 * gsc * fs + 5);
      const pulse = st === 'hungry' ? 0.6 + 0.4 * Math.sin(this.t * 5 + f.id) : 0.85;
      ctx.globalAlpha = 0.85 * pulse; ctx.strokeStyle = col; ctx.lineWidth = st === 'hungry' ? 3 : 2;
      ctx.setLineDash(st === 'full' ? [5, 5] : []);
      ctx.beginPath(); ctx.ellipse(f.x, f.y, rx, ry, 0, 0, Env.TAU); ctx.stroke();
      ctx.setLineDash([]);
      // bubble: fullness pie + glyph
      const bx = f.x, by = f.y - ry - 13, r = 10;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = 'rgba(7,22,36,0.78)'; ctx.beginPath(); ctx.arc(bx, by, r + 2, 0, Env.TAU); ctx.fill();
      ctx.fillStyle = col; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(bx, by); ctx.arc(bx, by, r, -Math.PI / 2, -Math.PI / 2 + Env.TAU * (1 - h / 100)); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, r, 0, Env.TAU); ctx.stroke();
      if (st === 'full') { ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(bx - 4.5, by); ctx.lineTo(bx - 1, by + 3.5); ctx.lineTo(bx + 5, by - 3.5); ctx.stroke(); }
      else { ctx.fillStyle = st === 'hungry' ? '#ffd8a8' : '#ffe9b0'; for (const [dx, dy] of [[-3.5, 1.5], [3, 2.5], [0, -3]]) { ctx.beginPath(); ctx.ellipse(bx + dx, by + dy, 2.4, 1.6, 0, 0, Env.TAU); ctx.fill(); } }
      ctx.beginPath(); ctx.moveTo(bx - 3, by + r + 1); ctx.lineTo(bx, by + r + 5); ctx.lineTo(bx + 3, by + r + 1); ctx.fillStyle = 'rgba(7,22,36,0.78)'; ctx.fill();
    }
    ctx.restore();
  },
});
// wraps on the phase-7 mixin
(() => {
  const P = TankScene.prototype;
  const oUpd = P._p7Update, oWater = P._p7Water, oGlass = P._p7Glass, oDown = P._p7PointerDown, oSet = P.p7SetTool, oDestroy = P.destroy;
  P._p7Update = function (dt) { const r = oUpd.call(this, dt); try { this._u2Update(dt); } catch (e) { console.warn('u2 tank update', e); } return r; };
  P._p7Water = function (ctx) { try { this._u2DrawCritters(ctx); } catch (e) { console.warn('u2 critters', e); } return oWater.call(this, ctx); };
  P._p7Glass = function (ctx) { const r = oGlass.call(this, ctx); if (this._p7 && this._p7.tool === 'feed') this._u2DrawHunger(ctx); return r; };
  P.p7SetTool = function (tool) { const r = oSet.call(this, tool); this.canvas.classList.toggle('u2-feed', tool === 'feed'); return r; };
  P._p7PointerDown = function (e) {
    const S = this._p7;
    if (S && S.tool === 'feed' && this._p7Live() && !(e.button != null && e.button > 0)) {
      // coins / the invader still take a tap first; anywhere else drops a pinch right there
      const c0 = S.consumed; S.tool = 'none';
      try { oDown.call(this, e); } finally { S.tool = 'feed'; }
      if (S.consumed !== c0) return;
      const { x, y } = this._p7Pt(e);
      this.u2Drop(x, y); S.consumed = performance.now();
      return;
    }
    return oDown.call(this, e);
  };
  // leaving the tank with food still in the water: it rots all the same
  P.destroy = function () {
    try { for (const p of this._foodParticles || []) if (p.u2 && !p.eaten && !p._rot) { p._rot = true; this._u2Rot(p); } } catch (e) { /* */ }
    return oDestroy.apply(this, arguments);
  };
  GameBus.on('u2:feeder', () => { const tk = Game.tank; if (tk && tk._u2c && Game.scene === 'tank') { tk._u2c.feedFx = 1.4; const S = tk._u2S(); for (let i = 0; i < 10; i++) tk._p7?.fx.push({ x: tk.W * 0.42 + (Math.random() - 0.5) * 10 * S, y: 30 * S, vx: (Math.random() - 0.5) * 30, vy: 30 + Math.random() * 40, g: 60, c: '#d09040', r: 1.6, life: 1.6, max: 1.6, spark: true }); } });
})();

/* ---------- procedural art (matches the tank's soft, rounded style) ---------- */
const U2Art = {
  pleco(ctx, x, y, s, dir, t, swim) {
    ctx.save(); ctx.translate(x, y - 7 * s); ctx.scale(dir * s, s);
    const tail = Math.sin(t * (2 + swim * 6)) * (0.12 + swim * 0.25);
    // tail fin
    ctx.save(); ctx.translate(-28, -1); ctx.rotate(tail);
    ctx.fillStyle = '#4a3c2c'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-13, -9); ctx.quadraticCurveTo(-9, 0, -13, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
    // body
    const g = ctx.createLinearGradient(0, -10, 0, 7); g.addColorStop(0, '#6b5940'); g.addColorStop(0.6, '#54442f'); g.addColorStop(1, '#c4ad86');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(24, 4); ctx.quadraticCurveTo(26, -7, 12, -9); ctx.quadraticCurveTo(-10, -9, -29, -2); ctx.lineTo(-29, 2); ctx.quadraticCurveTo(-6, 7, 24, 4); ctx.fill();
    // sail fin
    ctx.fillStyle = 'rgba(72,58,40,0.85)'; ctx.beginPath(); ctx.moveTo(10, -8); ctx.quadraticCurveTo(2, -26 - Math.sin(t * 1.3) * 2, -12, -19); ctx.lineTo(-10, -8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,170,120,0.45)'; ctx.lineWidth = 0.8;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(8 - i * 5, -8); ctx.lineTo(4 - i * 5, -22 + i * 1.5); ctx.stroke(); }
    // spots + armour lines
    ctx.fillStyle = 'rgba(236,214,170,0.55)';
    for (const [sx, sy] of [[14, -4], [6, -6], [-2, -4], [-10, -5], [-18, -2], [2, -1], [-14, 0]]) { ctx.beginPath(); ctx.arc(sx, sy, 1.2, 0, Env.TAU); ctx.fill(); }
    ctx.strokeStyle = 'rgba(40,30,20,0.35)'; ctx.lineWidth = 0.9;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(4 - i * 7, -8); ctx.quadraticCurveTo(2 - i * 7, -2, 4 - i * 7, 4); ctx.stroke(); }
    // pectoral fin
    ctx.fillStyle = 'rgba(90,72,50,0.9)'; ctx.beginPath(); ctx.moveTo(12, 3); ctx.quadraticCurveTo(4, 9 + Math.sin(t * 3) * 1.5, -2, 6); ctx.closePath(); ctx.fill();
    // sucker mouth + eye
    ctx.fillStyle = '#d9bf92'; ctx.beginPath(); ctx.ellipse(23, 4, 3.4, 2.2, 0, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#2a2016'; ctx.beginPath(); ctx.ellipse(23, 4, 1.6, 0.9, 0, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#1b140d'; ctx.beginPath(); ctx.arc(15, -5, 2.2, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(15.7, -5.8, 0.8, 0, Env.TAU); ctx.fill();
    ctx.restore();
  },
  snail(ctx, x, y, s, dir, t) {
    ctx.save(); ctx.translate(x, y - 2 * s); ctx.scale(dir * s, s);
    const stretch = 1 + Math.sin(t * 1.6) * 0.06;
    ctx.fillStyle = '#e6cfaa'; ctx.beginPath(); ctx.ellipse(2, 0, 11 * stretch, 3.2, 0, 0, Env.TAU); ctx.fill();
    ctx.strokeStyle = '#e6cfaa'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(10 * stretch, -1); ctx.lineTo(14 * stretch, -7); ctx.moveTo(9 * stretch, -1); ctx.lineTo(11 * stretch, -6); ctx.stroke();
    ctx.fillStyle = '#2a2016'; ctx.beginPath(); ctx.arc(14 * stretch, -7, 1, 0, Env.TAU); ctx.fill();
    const g = ctx.createRadialGradient(-3, -9, 1, -1, -6, 9); g.addColorStop(0, '#f0b868'); g.addColorStop(0.7, '#b9762e'); g.addColorStop(1, '#7a4a1c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(-1, -6, 7.5, 0, Env.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,18,0.8)'; ctx.lineWidth = 1.1; ctx.beginPath();
    for (let a = 0; a < Env.TAU * 2.2; a += 0.2) { const r = 6.5 - a * 0.42, px = -1 + Math.cos(a) * r, py = -6 + Math.sin(a) * r; if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.beginPath(); ctx.ellipse(-3, -10, 2.4, 1.3, -0.5, 0, Env.TAU); ctx.fill();
    ctx.restore();
  },
  shrimp(ctx, x, y, s, dir, t, working) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * s, s);
    const bob = Math.sin(t * (working ? 9 : 3)) * (working ? 1.5 : 0.8);
    ctx.translate(0, bob);
    if (working) drawGlow(ctx, 6, 0, 22, 'rgb(255,190,210)', 0.35 + 0.15 * Math.sin(t * 6));
    // antennae (long white whips — the cleaner shrimp's sign)
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const w = Math.sin(t * 2.2 + i) * 4; ctx.beginPath(); ctx.moveTo(10, -3); ctx.bezierCurveTo(18, -12 - i * 3, 24 + w, -18 - i * 4, 30 + w, -10 - i * 6); ctx.stroke(); }
    // legs
    ctx.strokeStyle = '#f2b0a0'; ctx.lineWidth = 0.9;
    for (let i = 0; i < 5; i++) { const lx = 6 - i * 3.2, k = Math.sin(t * 8 + i) * 1.4; ctx.beginPath(); ctx.moveTo(lx, 2); ctx.lineTo(lx + 1 + k, 7); ctx.stroke(); }
    // body segments (curved)
    for (let i = 0; i < 6; i++) {
      const sx = 8 - i * 4, sy = -1 + i * i * 0.18, r = 4.4 - i * 0.45;
      ctx.fillStyle = '#e34a3a'; ctx.beginPath(); ctx.ellipse(sx, sy, r + 0.8, r, 0.12 * i, 0, Env.TAU); ctx.fill();
    }
    // white stripe along the back + red side bands
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(11, -4.2); ctx.quadraticCurveTo(0, -5.5, -12, -0.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,24,20,0.6)'; ctx.lineWidth = 0.8;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(8 - i * 4, -3.5 + i * 0.4); ctx.lineTo(8 - i * 4 - 1, 2.5 + i * 0.5); ctx.stroke(); }
    // tail fan
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-14, 1.2); ctx.lineTo(-20, -2.5); ctx.lineTo(-19, 4.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e34a3a'; ctx.beginPath(); ctx.moveTo(-14, 1.4); ctx.lineTo(-18, 0); ctx.lineTo(-18, 3); ctx.closePath(); ctx.fill();
    // head + eye
    ctx.fillStyle = '#ef5a48'; ctx.beginPath(); ctx.ellipse(11, -1, 4, 3.4, -0.2, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(12.5, -3, 1.3, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(12.9, -3.4, 0.45, 0, Env.TAU); ctx.fill();
    ctx.restore();
  },
  feeder(ctx, x, y, s, t, fx) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,10,20,0.25)'; ctx.beginPath(); ctx.ellipse(0, 30, 20, 3, 0, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#9aa6ae'; ctx.fillRect(-22, 0, 6, 10); // clamp on the rim
    const g = ctx.createLinearGradient(0, 2, 0, 26); g.addColorStop(0, '#f4efe4'); g.addColorStop(1, '#cfc6b4');
    ctx.fillStyle = g; ctx.strokeStyle = '#6b5f4f'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-18, 2, 36, 22, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(200,134,10,0.6)'; ctx.beginPath(); ctx.roundRect(-12, 6, 14, 12, 3); ctx.fill(); // food window
    ctx.fillStyle = 'rgba(255,224,150,0.8)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-9 + (i % 3) * 4, 9 + Math.floor(i / 3) * 5, 1.2, 0, Env.TAU); ctx.fill(); }
    ctx.fillStyle = fx > 0 ? '#7cf0a8' : (Math.sin(t * 2) > 0 ? '#5fd08a' : '#3f8a5c'); ctx.beginPath(); ctx.arc(10, 9, 2.2, 0, Env.TAU); ctx.fill();
    ctx.fillStyle = '#6b5f4f'; ctx.beginPath(); ctx.moveTo(-5, 24); ctx.lineTo(5, 24); ctx.lineTo(2, 30); ctx.lineTo(-2, 30); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
  filter(ctx, x, y, s, t, H) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    // intake tube
    ctx.strokeStyle = 'rgba(210,235,240,0.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-6, 36); ctx.lineTo(-6, H * 0.42 / s); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-7.5, 36); ctx.lineTo(-7.5, H * 0.42 / s); ctx.stroke();
    const g = ctx.createLinearGradient(-16, 0, 16, 0); g.addColorStop(0, '#3e5664'); g.addColorStop(1, '#5d7a88');
    ctx.fillStyle = g; ctx.strokeStyle = '#25343c'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-16, 0, 30, 38, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(168,224,227,0.7)'; ctx.fillRect(-11, 8, 20, 2); ctx.fillRect(-11, 14, 20, 2); ctx.fillRect(-11, 20, 20, 2);
    // outflow lip + water curtain
    ctx.fillStyle = '#25343c'; ctx.fillRect(-26, 6, 12, 4);
    ctx.strokeStyle = 'rgba(220,245,255,0.55)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) { const k = (t * 1.5 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.moveTo(-24 + i * 3, 10); ctx.quadraticCurveTo(-28 + i * 3, 10 + k * 26, -36 + i * 3, 14 + k * 40); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 6; i++) { const k = (t * 0.7 + i / 6) % 1; ctx.beginPath(); ctx.arc(-30 - k * 20 + Math.sin(t * 3 + i) * 2, 16 + k * 60, 1.2 + (i % 2), 0, Env.TAU); ctx.fill(); }
    ctx.restore();
  },
};

/* ==========================================================================
   TANK UI: 喂食 = feed mode, the feed hint bar, care rows in the star badge
   ========================================================================== */
(() => {
  const oTool = UIManager.tankTool, oSet = UIManager._p7SetTool, oHud = UIManager.p7Hud;
  UIManager.tankTool = function (name) {
    if (name === 'feed') {
      document.getElementById('feed-menu')?.classList.add('hidden');
      const on = this._p7Tool !== 'feed' && Game.scene === 'tank';
      this._p7SetTool(on ? 'feed' : 'none');
      const care = Game.state && U2Care.ensure(Game.state);
      if (on && care && !care.tipFeed) { care.tipFeed = true; Game.notify('喂食模式：点水面就在那儿撒一小撮鱼粮。鱼缸只吃鱼粮——丰年虾留给繁育室的鱼苗', 'info'); }
      return;
    }
    return oTool.call(this, name);
  };
  UIManager._p7SetTool = function (name) { const r = oSet.call(this, name); this._u2FeedHint(name === 'feed'); return r; };
  Object.assign(UIManager, {
    _u2FeedHint(show) {
      let el = document.getElementById('u2-feed-hint');
      if (!show) { el?.classList.add('hidden'); return; }
      const vp = document.getElementById('viewport'); if (!vp || !Game.state) return;
      if (!el) { el = document.createElement('div'); el.id = 'u2-feed-hint'; el.className = 'p7-hint u2-feed-hint'; el.setAttribute('role', 'status'); vp.appendChild(el); }
      const gs = Game.state, n = U2Care.pinches(gs), F = gs.tankFish || [];
      const hungry = F.filter(f => (f.hunger ?? 20) >= U2.HUNGRY).length, full = F.filter(f => (f.hunger ?? 20) <= U2.SATED).length;
      el.innerHTML = `${icon('food', 18)}<span class="u2-fh-main"><b>${n ? '点水面撒一小撮鱼粮' : '鱼粮用完了'}</b>
        <small>${n ? `还能撒 <b class="u2-pinches">${n}</b> 撮 · 一撮 ¼ 袋` : '去商场「饲料」货架买'}${F.length ? ` · ${hungry} 条饿 · ${full} 条饱` : ''}</small>
        <small class="u2-fh-note">鱼缸只吃鱼粮 · 丰年虾是繁育室鱼苗的口粮 · 吃不完的会沉底变脏</small></span>
        <span class="u2-legend" aria-hidden="true"><i style="--c:${U2_COL.hungry}"></i>饿<i style="--c:${U2_COL.mid}"></i>还行<i style="--c:${U2_COL.full}"></i>饱</span>
        <button class="btn btn-sm btn-primary" onclick="UIManager.tankTool('none')">完成</button>`;
      el.classList.toggle('empty', !n);
      el.classList.remove('hidden');
    },
    /** Care summary rows for the star badge (and tests). */
    _u2CareRows(gs = Game.state) {
      const k = U2Care.counts(gs), care = U2Care.ensure(gs), rows = [];
      const cl = U2Care.cleanPerDay(gs);
      const who = [k.snail && `小田螺×${k.snail}`, k.pleco && `清道夫×${k.pleco}`, k.cuke && `海参×${k.cuke}`].filter(Boolean).join(' ');
      if (who) rows.push({ ic: 'snail', k: '清洁帮手', v: `${who} · 每天 +${cl - (k.filter ? U2.FILTER_CLEAN : 0)}` });
      if (k.filter) rows.push({ ic: 'filter', k: '过滤升级', v: `每天 +${U2.FILTER_CLEAN} · 不低于 ${U2.FILTER_FLOOR}%` });
      if (k.shrimp) { const p = U2Care.patient(gs); rows.push({ ic: 'shrimp', k: '海洋医生', v: p ? `正在照顾 ${(p.nick || '').trim() || p.def.name}` : `大家心情都不错${care.healed ? ` · 治好 ${care.healed} 次` : ''}` }); }
      if (k.feeder) {
        const m = Clock.state().minute, next = U2.FEEDER_AT.find(a => a > m) ?? U2.FEEDER_AT[0], n = U2Care.pinches(gs);
        rows.push({ ic: 'feeder', k: '自动喂食器', v: `下次 ${String(Math.floor(next / 60)).padStart(2, '0')}:00 · 鱼粮 ${n} 撮${n ? '' : '（空了！）'}` });
      }
      return rows;
    },
    p7Hud() {
      const r = oHud.apply(this, arguments);
      try {
        const el = document.getElementById('p7-hud'), gs = Game.state; if (!el || !gs) return r;
        const rows = this._u2CareRows(gs), k = U2Care.counts(gs);
        const sig = JSON.stringify(rows);
        let box = el.querySelector('.u2-care'), chips = el.querySelector('.u2-chips');
        if (box && box._sig === sig && (!rows.length || chips)) return r;
        if (!rows.length) { box?.remove(); chips?.remove(); return r; }
        const more = el.querySelector('.p7-hud-more'); if (!more) return r;
        if (!box) { box = document.createElement('div'); box.className = 'u2-care'; more.insertBefore(box, more.querySelector('.p7-hud-note')); }
        box._sig = sig;
        box.innerHTML = `<div class="u2-care-h">照料</div>` + rows.map(x => `<div class="u2-care-row">${icon(x.ic, 14)}<span>${x.k}</span><b>${_esc(x.v)}</b></div>`).join('');
        if (!chips) { chips = document.createElement('span'); chips.className = 'u2-chips'; el.querySelector('.p7-hud-st')?.after(chips); }
        chips.innerHTML = [(k.snail || k.pleco || k.cuke) && icon('snail', 13), k.shrimp && icon('shrimp', 13), k.feeder && icon('feeder', 13), k.filter && icon('filter', 13)].filter(Boolean).join('');
        chips.title = rows.map(x => `${x.k}：${x.v}`).join('\n');
      } catch (e) { console.warn('u2 hud', e); }
      return r;
    },
  });
  GameBus.on('aqua:tick', () => { if (Game.scene === 'tank') { UIManager.p7Hud?.(); if (UIManager._p7Tool === 'feed') UIManager._u2FeedHint(true); } });
  GameBus.on('u2:ate', () => { if (UIManager._p7Tool === 'feed') { clearTimeout(UIManager._u2HintT); UIManager._u2HintT = setTimeout(() => UIManager._p7Tool === 'feed' && UIManager._u2FeedHint(true), 250); } });
  // the breeding-room feed menu: say plainly who eats what
  const fo = document.querySelector('#feed-opt-food .feed-opt-name small'), so = document.querySelector('#feed-opt-shrimp .feed-opt-name small');
  if (fo) fo.textContent = '鱼缸的鱼吃'; if (so) so.textContent = '只喂繁育室的鱼苗';
})();

/* ---------- shop: unlock gates, air-tank upgrades take dive materials ---------- */
// Air-tank upgrades: the previous tier first, then the materials (checked live, so the card says what is missing).
U2_AIR_UPS.forEach((u, i) => {
  U2_GATES[u.id] = {
    ok: gs => (i === 0 || ((gs.inventory || {})[U2_AIR_UPS[i - 1].id] || 0) > 0) && AirTanks.hasMats(gs, u.mats),
    why: gs => i > 0 && !((gs.inventory || {})[U2_AIR_UPS[i - 1].id] > 0) ? `先买「${U2_AIR_UPS[i - 1].name}」`
      : '还差 ' + Object.entries(u.mats).filter(([k, n]) => AirTanks.mats(gs)[k] < n).map(([k, n]) => `${U2_MATS[k].name} ${AirTanks.mats(gs)[k]}/${n}`).join('、') + '（潜水开宝箱能找到）',
    label: '材料不足',
  };
});
const _u2Why = (id, gs) => { const g = U2_GATES[id]; return typeof g.why === 'function' ? g.why(gs) : g.why; };
(() => {
  const locked = (id, gs = Game.state) => !!(U2_GATES[id] && !U2_GATES[id].ok(gs));
  const oBuy = Game.buyShopItem;
  Game.buyShopItem = function (id) {
    if (locked(id, this.state)) { this.notify(`还不能买：${_u2Why(id, this.state)}`, 'warning'); return; }
    const before = (this.state.inventory && this.state.inventory[id]) || 0;
    const r = oBuy.apply(this, arguments);
    const after = (this.state.inventory && this.state.inventory[id]) || 0;
    if (after > before) {
      const up = U2_AIR_UPS.find(u => u.id === id);
      if (up) { const m = AirTanks.mats(this.state); for (const [k, n] of Object.entries(up.mats)) m[k] = Math.max(0, m[k] - n); this.notify(`气瓶升级！每次下潜的氧气现在是 ${diveGear(this.state).o2} 秒`, 'achievement'); UIManager._renderShop?.(this.state); }
      if (['snail', 'pleco', 'cleaner_shrimp', 'auto_feeder', 'auto_cleaner'].includes(id)) { UIManager.p7Hud?.(); this.notify(`${SHOP_ITEMS.find(x => x.id === id).name}已经装进你的鱼缸啦`, 'success'); }
    }
    return r;
  };
  const oRender = UIManager._renderShop;
  UIManager._renderShop = function (gs) {
    const r = oRender.apply(this, arguments);
    try {
      document.querySelectorAll('#shop-shelves .shelf-item').forEach(card => {
        const b = card.querySelector('button[onclick*="buyShopItem("]'); if (!b) return;
        const id = (b.getAttribute('onclick').match(/buyShopItem\('([^']+)'\)/) || [])[1];
        card.dataset.item = id || '';
        if (!id || !locked(id, gs) || (gs.inventory && gs.inventory[id] >= 1 && SHOP_ITEMS.find(x => x.id === id)?.maxOwn === 1)) return;
        card.classList.add('u2-locked');
        b.disabled = true; b.classList.add('disabled'); b.classList.remove('btn-primary');
        b.innerHTML = `${icon('lock', 14)}${U2_GATES[id].label || '未解锁'}`;
        const note = document.createElement('div'); note.className = 'u2-lock-note'; note.textContent = _u2Why(id, gs);
        b.before(note);
      });
    } catch (e) { console.warn('u2 shop', e); }
    return r;
  };
})();

/* ==========================================================================
   DIVING: stamina bar, clearer oxygen, air fills (气瓶)
   - Each dive (swimming down from the surface) uses one fill of air.
   - The first U2_AIR.FREE_PER_DAY dives each game day use free fills (the captain fills them at the dock).
   - Beyond that, extra fills come only from the rare 海上流动商人 (met on trolling / voyage trips).
   - Upgrades (U2_AIR_UPS) make each fill last longer: coins + 沉船铜片 / 深海锰结核 from dive chests.
   ========================================================================== */
const AirTanks = {
  ensure(gs = Game.state) {
    if (!gs) return null;
    let a = gs.air;
    if (!a || typeof a !== 'object') a = gs.air = {};
    a.day = Number.isFinite(a.day) ? a.day : 0;
    a.freeUsed = Math.max(0, Math.round(Number(a.freeUsed) || 0));
    a.extra = Math.max(0, Math.min(U2_AIR.EXTRA_MAX, Math.round(Number(a.extra) || 0)));
    if (!a.mats || typeof a.mats !== 'object') a.mats = {};
    for (const k of Object.keys(U2_MATS)) a.mats[k] = Math.max(0, Math.round(Number(a.mats[k]) || 0));
    a.used = Math.max(0, Number(a.used) || 0);
    if (a.merchant && (typeof a.merchant !== 'object' || !(a.merchant.n > 0))) a.merchant = null;
    const today = gs.clock ? gs.clock.day : 0;
    if (a.day !== today) { a.day = today; a.freeUsed = 0; } // a new day: the free fills are back
    if (a.merchant && a.merchant.day !== today) a.merchant = null;
    return a;
  },
  mats(gs = Game.state) { return this.ensure(gs).mats; },
  hasMats(gs, need) { const m = this.mats(gs); return Object.entries(need).every(([k, n]) => (m[k] || 0) >= n); },
  freeLeft(gs = Game.state) { return Math.max(0, U2_AIR.FREE_PER_DAY - this.ensure(gs).freeUsed); },
  fills(gs = Game.state) { return this.freeLeft(gs) + this.ensure(gs).extra; },
  /** Oxygen seconds the air-tank upgrades add (on top of the suit). */
  bonus(gs = Game.state) { const inv = (gs && gs.inventory) || {}; let b = 0; for (const u of U2_AIR_UPS) if (inv[u.id] > 0) b = Math.max(b, u.o2); return b; },
  /** Use one fill for a dive: free fills first, then extras. */
  use(gs = Game.state) {
    const a = this.ensure(gs);
    if (this.freeLeft(gs) > 0) { a.freeUsed++; a.used++; return 'free'; }
    if (a.extra > 0) { a.extra--; a.used++; return 'extra'; }
    return null;
  },
  inTown() { return !Game._onTrip && !['fishing', 'dive', 'trolling'].includes(Game.scene); },
  /** After a trolling / voyage trip: maybe the wandering merchant is around (offer valid today). */
  rollMerchant(gs = Game.state, force) {
    const a = this.ensure(gs); if (!gs) return null;
    if (!force && (a.merchant || Math.random() >= U2_AIR.MERCHANT_CHANCE)) return null;
    const n = U2_AIR.MERCHANT_MIN + Math.floor(Math.random() * (U2_AIR.MERCHANT_MAX - U2_AIR.MERCHANT_MIN + 1));
    a.merchant = { day: gs.clock ? gs.clock.day : 0, n, price: U2_AIR.MERCHANT_PRICE };
    Game.notify(`远航途中遇到了「海上流动商人」！他有 ${n} 瓶额外的气，打开「气瓶」看看（只在今天）`, 'achievement');
    this._refresh();
    return a.merchant;
  },
  buyMerchant(gs = Game.state) {
    const a = this.ensure(gs), m = a.merchant;
    if (!m || m.n <= 0) { Game.notify('流动商人已经走了', 'info'); return false; }
    if (a.extra >= U2_AIR.EXTRA_MAX) { Game.notify(`额外的气最多带 ${U2_AIR.EXTRA_MAX} 瓶`, 'warning'); return false; }
    if ((gs.coins || 0) < m.price) { Game.notify(`金币不够（需要 ${m.price}）`, 'warning'); return false; }
    gs.coins -= m.price; a.extra++; m.n--; if (m.n <= 0) a.merchant = null;
    AudioManager.sfxBuy?.();
    Game.notify(`买到 1 瓶额外的气（−${m.price} 金币）`, 'success');
    UIManager.updateHUD?.(); Game._requestAutosave?.();
    this._refresh();
    return true;
  },
  addMat(gs, k, n = 1) { const m = this.mats(gs); m[k] = (m[k] || 0) + n; Game._requestAutosave?.(); },
  _refresh() {
    if (Game.dive) { Game.dive._airAsked = false; Game.dive._u2HudCache = null; }
    UIManager._u2AirChip?.();
    if (document.querySelector('#p5-modal:not(.hidden) .u2-air')) this.openDialog();
  },
  pipsHTML(gs = Game.state) {
    const a = this.ensure(gs), fl = this.freeLeft(gs);
    return Array.from({ length: U2_AIR.FREE_PER_DAY }, (_, i) => `<i class="${i < fl ? 'on' : ''}"></i>`).join('') +
      Array.from({ length: a.extra }, () => '<i class="on x" title="额外的气"></i>').join('');
  },
  openDialog() {
    const gs = Game.state; if (!gs) return null;
    const a = this.ensure(gs), fl = this.freeLeft(gs), town = this.inTown(), m = a.merchant;
    const o2 = diveGear(gs).o2, inv = gs.inventory || {};
    const nextUp = U2_AIR_UPS.find(u => !(inv[u.id] > 0));
    const status = fl > 0
      ? `<p class="u2-air-who">${icon(town ? 'dock' : 'boat', 16)}今天还有 <b>${fl}</b> 瓶免费的气${a.extra ? `，另有 <b>${a.extra}</b> 瓶额外的气` : ''}。${town ? '在小镇码头充气永远免费。' : ''}</p>`
      : `<p class="u2-air-who u2-air-out">${icon('warning', 16)}今天的免费气瓶用完了${a.extra ? `——还有 ${a.extra} 瓶额外的气可以用` : '。明天一早船长会再帮你充好 ' + U2_AIR.FREE_PER_DAY + ' 瓶'}。</p>`;
    const merchant = m ? `<div class="u2-merchant">${icon('boat', 18)}<span><b>海上流动商人</b><small>「风浪里捞来的好气瓶，公道价！」还剩 ${m.n} 瓶</small></span>
        <button class="btn btn-primary btn-sm" data-a="merchant" ${gs.coins >= m.price && a.extra < U2_AIR.EXTRA_MAX ? '' : 'disabled'}>买 1 瓶 · ${_coin(m.price, 14)}</button></div>`
      : `<p class="u2-air-note">额外的气只有「海上流动商人」卖——远洋拖钓或远航时偶尔能遇到他。</p>`;
    const mats = Object.entries(U2_MATS).map(([k, d]) => `<span class="u2-mat"><i style="background:${d.col}"></i>${d.name} ×${a.mats[k]}</span>`).join('');
    const up = nextUp ? `<p class="u2-air-shop">${icon('shop', 14)}想潜得更久？商场「潜水」货架的「${nextUp.name}」：氧气 +${nextUp.o2} 秒，${nextUp.price} 金币 + ${Object.entries(nextUp.mats).map(([k, n]) => `${U2_MATS[k].name}×${n}`).join('、')}。</p>`
      : `<p class="u2-air-shop">${icon('star', 14)}气瓶已经升到顶级啦。</p>`;
    const card = UIManager.p5Modal(`
      <div class="u2-air">
        <h3 class="p5c-title">${icon('oxygen', 22)}气瓶 <span class="u2-air-pips" aria-label="能用的气 ${this.fills(gs)} 瓶">${this.pipsHTML(gs)}</span></h3>
        <p class="u2-air-rule">每次下潜用 <b>1</b> 瓶气，外加 <b>${DIVE_COST.stamina}</b> 体力。一瓶气够你在水下待 <b>${o2}</b> 秒（潜水服${this.bonus(gs) ? ` + 气瓶升级 ${this.bonus(gs)} 秒` : ''}），浮上水面这次下潜就结束了。每天前 <b>${U2_AIR.FREE_PER_DAY}</b> 次下潜的气是免费的。</p>
        ${status}${merchant}
        <div class="u2-mats">${mats}</div>
        ${up}
        <div class="p5c-actions"><button class="btn" data-a="close">关闭</button></div>
      </div>`, 'p5-confirm u2-air-card', { dismissable: true });
    if (!card) return null;
    const on = (k, fn) => { const b = card.querySelector(`[data-a="${k}"]`); if (b) b.onclick = fn; };
    on('close', () => UIManager.p5CloseModal());
    on('merchant', () => this.buyMerchant(gs));
    return card;
  },
};
GameBus.on('troll:end', () => { try { const gs = Game.state; if (gs) setTimeout(() => AirTanks.rollMerchant(gs), 1800); } catch (e) { console.warn('u2 merchant', e); } });

// oxygen per fill = suit + air-tank upgrade (diveGear is a global function declaration: reassignable)
(() => {
  const oGear = diveGear;
  diveGear = function (gs) { const g = oGear.apply(this, arguments); g.o2 += AirTanks.bonus(gs || Game.state); g.airUp = AirTanks.bonus(gs || Game.state); return g; }; // eslint-disable-line no-global-assign
})();

(() => {
  const D = DiveScene.prototype;
  const oCharge = D._tryCharge, oBuild = D._buildHud, oUpd = D._updateHud, oChest = D._openChest;
  /** real = the cat swam down (needs a fill of air). Scripted starts (tests, cut-scenes) pass nothing:
   *  they use a fill when there is one, but are never blocked. */
  D._tryCharge = function (real) {
    const gs = this.gs;
    if (real && AirTanks.fills(gs) <= 0) {
      if (this.t - (this._airNag || -9) > 3) {
        this._airNag = this.t;
        Game.notify(`今天的免费气瓶用完了（每天 ${U2_AIR.FREE_PER_DAY} 瓶）。明天再来，或者找海上流动商人买额外的气`, 'warning');
        if (!this._airAsked) { this._airAsked = true; setTimeout(() => { if (this._isLive() && !this._paused()) AirTanks.openDialog(); }, 350); }
      }
      return false;
    }
    if ((gs.stamina ?? 0) < DIVE_COST.stamina) return oCharge.call(this, real);
    const ok = oCharge.call(this, real);
    if (ok) {
      const kind = AirTanks.use(gs);
      if (kind) this._floater(kind === 'free' ? `-1 瓶气（今天免费还剩 ${AirTanks.freeLeft(gs)}）` : `-1 瓶额外的气（剩 ${AirTanks.ensure(gs).extra}）`, this.cat.x, this.cat.y - 72, '#a8e0e3', 14, 1.8);
      this._u2HudCache = null;
    }
    return ok;
  };
  // treasure chests sometimes hold upgrade materials (low rates; 锰结核 only out in the open / deep sea)
  D._openChest = function (c) {
    const r = oChest.apply(this, arguments);
    if (r === false) return r; // V6 fix: a capped chest stays shut — no materials either
    try {
      if (c.kind !== 'tin' && c.kind !== 'clam') {
        const gs = this.gs, deep = U2_AIR.NODULE_ZONES.includes(this.world.zone) || c.y > U2_AIR.NODULE_Y;
        const got = [];
        const roll = () => { if (Math.random() < U2_AIR.COPPER_CHEST) got.push('copper'); if (deep && Math.random() < U2_AIR.NODULE_CHEST) got.push('nodule'); };
        // V6 fix: seeded like the chest's coins, so reloading can't re-roll materials
        if (typeof V6N !== 'undefined' && V6N.withSeed) V6N.withSeed(`chestmat|${Clock.state().day}|${c.key}`, roll, gs); else roll();
        got.forEach((k, i) => { AirTanks.addMat(gs, k); this._floater(`得到 ${U2_MATS[k].name}！`, c.x, c.y - 110 - i * 24, '#ffd9a8', 16, 2.4, true); Game.notify(`宝箱里有：${U2_MATS[k].name}（气瓶升级材料）`, 'achievement'); });
      }
    } catch (e) { console.warn('u2 chest', e); }
    return r;
  };
  D._buildHud = function () {
    const r = oBuild.apply(this, arguments);
    const el = this.hudEl; if (!el) return r;
    const o2 = el.querySelector('.dv-o2');
    if (o2 && !o2.querySelector('.dv-o2-k')) { o2.querySelector('.dv-ic')?.after(Object.assign(document.createElement('small'), { className: 'dv-o2-k', textContent: '氧气' })); o2.title = '氧气：这一次下潜还能在水下待多久（潜水服 + 气瓶升级决定上限）'; }
    if (!el.querySelector('.dv-stam')) {
      const wrap = document.createElement('div'); wrap.className = 'dv-u2';
      wrap.innerHTML = `<div class="dv-stam" role="meter" aria-label="体力" aria-valuemin="0" title="体力：每次下潜 ${DIVE_COST.stamina}"><span class="dv-ic">${icon('stamina', 18)}</span><small class="dv-o2-k">体力</small><div class="dv-stam-track"><div class="dv-stam-fill"></div></div><span class="dv-stam-t">0</span></div>
        <button type="button" class="dv-chip dv-air" data-a2="air" title="气瓶：每次下潜用 1 瓶，点开看看" aria-label="气瓶">${icon('oxygen', 16)}<span class="dv-air-pips u2-air-pips"></span></button>`;
      el.querySelector('.dv-top')?.appendChild(wrap);
    }
    el.querySelectorAll('[data-a2="air"]').forEach(b => {
      b.addEventListener('pointerdown', e => { e.stopPropagation(); });
      b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
      b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (this._isLive()) AirTanks.openDialog(); });
    });
    this._u2HudCache = null;
    return r;
  };
  D._updateHud = function () {
    const r = oUpd.apply(this, arguments);
    const el = this.hudEl, gs = this.gs; if (!el || !gs) return r;
    const C = this._u2HudCache || (this._u2HudCache = {});
    const st = Math.round(gs.stamina ?? 0), mx = gs.maxStamina || 100, fills = AirTanks.fills(gs), fl = AirTanks.freeLeft(gs);
    const dives = Math.floor(st / DIVE_COST.stamina), surf = this.cat && this.cat.y < DIVE_SURFACE_Y && !this.black;
    const key = [st, mx, fills, fl, surf, this.gear && this.gear.o2].join('|');
    if (C.key === key) return r;
    C.key = key;
    const sm = el.querySelector('.dv-stam');
    if (sm) {
      sm.querySelector('.dv-stam-fill').style.width = Math.max(0, Math.min(100, st / mx * 100)) + '%';
      sm.querySelector('.dv-stam-t').innerHTML = `${st}<small> · 可潜 ${dives} 次</small>`;
      sm.setAttribute('aria-valuenow', st); sm.setAttribute('aria-valuemax', mx);
      sm.classList.toggle('low', dives < 1);
    }
    const pips = el.querySelector('.dv-air .dv-air-pips'); if (pips) pips.innerHTML = AirTanks.pipsHTML(gs);
    el.querySelector('.dv-air')?.classList.toggle('empty', fills <= 0);
    const txt = el.querySelector('.dv-surface-txt');
    if (txt) txt.innerHTML = fills > 0
      ? `往下游就是下潜：用 <b>1</b> 瓶气 + <b>${DIVE_COST.stamina}</b> 体力（${DIVE_COST.minutes} 分钟）· 一瓶气能待 <b>${this.gear ? this.gear.o2 : 60}</b> 秒`
      : `<span class="dv-air-out">今天的免费气瓶用完了</span> 明天再来潜，或者找海上流动商人买额外的气`;
    return r;
  };
})();

/* ---------- sea chart: air chip in the dock header ---------- */
(() => {
  Object.assign(UIManager, {
    _u2AirChip() {
      const head = document.querySelector('#zone-view .zone-water-header'); if (!head || !Game.state) return;
      let b = document.getElementById('u2-air-chip');
      if (!b) {
        b = document.createElement('button'); b.id = 'u2-air-chip'; b.type = 'button'; b.className = 'btn btn-sm u2-air-chip';
        b.onclick = () => AirTanks.openDialog();
        head.appendChild(b);
      }
      const gs = Game.state, n = AirTanks.fills(gs);
      b.innerHTML = `${icon('oxygen', 16)}<span>气瓶</span><span class="u2-air-pips">${AirTanks.pipsHTML(gs)}</span>`;
      b.setAttribute('aria-label', `气瓶：今天还能潜 ${n} 次，点开看看`);
    },
  });
  GameBus.on('scene', s => { if (s === 'zones') setTimeout(() => UIManager._u2AirChip(), 0); });
})();

/* ---------- save / load gs.tankCare + gs.air (same pattern as js/bubble_skill.js) ---------- */
(() => {
  const KEYS = ['tankCare', 'air'];
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { for (const k of KEYS) if (gs[k]) d[k] = JSON.parse(JSON.stringify(gs[k])); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V6-U2 save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const pend = {};
    for (const k of KEYS) pend[k] = data && data[k] && typeof data[k] === 'object' ? data[k] : null;
    const d = origMigrate.call(this, data);
    Game._u2Pending = pend;
    return d;
  };
  const origNewU2 = Game.newGame; // V6 fix: a new game never inherits parked save data
  Game.newGame = function () { this._u2Pending = null; return origNewU2.apply(this, arguments); };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._u2Pending || {}; this._u2Pending = null;
    if (gs) {
      for (const k of KEYS) gs[k] = pend[k] ? JSON.parse(JSON.stringify(pend[k])) : null;
      U2Care.ensure(gs); AirTanks.ensure(gs);
    }
    return r;
  };
})();
