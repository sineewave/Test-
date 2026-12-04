'use strict';
// AquaWorld — 经营与守护（阶段 7）：鱼的饥饿与心情、清洁度、布置与美观度、水族馆营业与星级
/* ==========================================================================
   PHASE 7 — AQUARIUM MANAGEMENT
   State (saved): gs.tank = {
     clean 0–100, decor:[{id, x 0..1, y 0..1 (depth on the sand), flip, scale}],
     stars 1–5, history:[last 3 day scores], fear (temporary mood penalty from invaders),
     today:{ day, visitors, tickets, credited, vAcc, scoreSum, scoreN, invader, drops, dropCoins, cleaned, fed } }
   Every tank fish carries hunger (0–100) and mood (0–100); both are saved with the fish.
   Everything runs on the save-based game clock ('clock:minute' events), so it advances while
   you fish or travel and stops while the clock is paused. Fish never die: starving only makes
   them sad and stops their growth.
   ========================================================================== */
const AQ = {
  HUNGER_PER_MIN: 0.028,   // ≈ 34 per 20-hour game day
  HUNGER_NIGHT: 4,         // a little more over night
  DIRT_PER_MIN: 20 / 1200, // ≈ 20 per day with 4 fish; more fish → faster
  FEED_PELLET: 22,         // hunger removed per pellet eaten
  OPEN: 540, CLOSE: 1080,  // 09:00 – 18:00
  TICKET: [2, 4, 5, 7, 9],                 // ticket price by star level (phase 9C: was 3/4/6/8/14)
  STAR_AT: [0, 50, 200, 450, 650],         // 3-day average score needed for each star (phase 9C: was 45/90/220/450)
  VISIT_K: 10, VISIT_EXP: 0.265, // (phase 9C: K was 18 — tickets outearned everything else)           // visitors/day = K × (fishAppeal × (beauty+30))^EXP × mood × clean
  BASE_BEAUTY: 10,                         // grandpa's built-in scenery
  CLEAN_COST: 3,                           // stamina per cleaning session
  DROP_CAP: 60,                            // coins from fish drops per day (a bonus, not income)
  GROW_PER_MIN: 1,                         // phase 9C: fish age (s) per game minute × growthMult — they grow while you are out
};
const AQ_VISITOR_NAMES = ['水獭先生', '兔子小姐', '三花猫奶奶', '小浣熊', '狸猫大叔', '兔兔一家', '水獭小妹', '黑猫学长', '橘猫店长', '海獭博士的学生'];

const Aquarium = {
  /* ---------- state ---------- */
  ensure(gs) {
    if (!gs) return null;
    let t = gs.tank;
    const fresh = !t || typeof t !== 'object';
    if (fresh) t = gs.tank = {};
    t.clean = Number.isFinite(t.clean) ? Math.max(0, Math.min(100, t.clean)) : 85;
    if (!Array.isArray(t.decor)) t.decor = this._migrateDecor(gs.inventory || {});
    t.decor = t.decor.filter(d => d && DECOR_DEFS[d.id]).map(d => ({
      id: d.id, x: Math.max(0.03, Math.min(0.97, Number(d.x) || 0.5)), y: Math.max(0, Math.min(1, Number.isFinite(d.y) ? d.y : 0.5)),
      flip: !!d.flip, scale: Math.max(0.7, Math.min(1.4, Number(d.scale) || 1)) }));
    // never place more than owned
    const seen = {};
    t.decor = t.decor.filter(d => (seen[d.id] = (seen[d.id] || 0) + 1) <= (gs.inventory?.[d.id] || 0));
    t.stars = Math.max(1, Math.min(5, Math.round(Number(t.stars) || 1)));
    if (!Array.isArray(t.history)) t.history = [];
    t.fear = Math.max(0, Number(t.fear) || 0);
    if (!t.today || typeof t.today !== 'object') t.today = this._freshToday(gs);
    if (fresh && gs.inventory && !(gs.inventory.fish_food > 0)) gs.inventory.fish_food = 5; // a starter bag of food
    for (const f of gs.tankFish || []) this.ensureFish(f);
    return t;
  },
  ensureFish(f) {
    if (!f) return f;
    if (!Number.isFinite(f.hunger)) f.hunger = 20;
    if (!Number.isFinite(f.mood)) f.mood = 65;
    f.hunger = Math.max(0, Math.min(100, f.hunger)); f.mood = Math.max(0, Math.min(100, f.mood));
    return f;
  },
  _freshToday(gs) {
    return { day: gs.clock?.day || 1, visitors: 0, tickets: 0, credited: 0, vAcc: 0, scoreSum: 0, scoreN: 0,
      invader: null, invaderKind: null, drops: 0, dropCoins: 0, cleaned: false, fed: 0 };
  },
  today(gs = Game.state) {
    const t = gs.tank || this.ensure(gs);
    if (!t.today || t.today.day !== gs.clock?.day) t.today = this._freshToday(gs);
    return t.today;
  },
  /** Old count-based decorations (deco_plant / stone / coral) → positioned items at their old spots. */
  _migrateDecor(inv) {
    const out = [], X = { deco_plant: [0.36, 0.585, 0.455], deco_stone: [0.415, 0.63], deco_coral: [0.505, 0.335] };
    for (const id of Object.keys(X)) for (let i = 0; i < (inv[id] || 0); i++) out.push({ id, x: X[id][i % X[id].length] + (i >= X[id].length ? 0.04 : 0), y: 0.55, flip: false, scale: 1 });
    return out;
  },
  owned(id, gs = Game.state) { return gs?.inventory?.[id] || 0; },
  placed(id, gs = Game.state) { return (gs?.tank?.decor || []).filter(d => d.id === id).length; },
  free(id, gs = Game.state) { return Math.max(0, this.owned(id, gs) - this.placed(id, gs)); },

  capacity(gs = Game.state) {
    const inv = gs?.inventory || {}, st = gs?.tank?.stars || 1;
    return 10 + 2 * st + (inv.tank_light || 0) * 2 + (inv.deluxe_tank || 0) * 8 + (inv.golden_tank || 0) * 10;
  },

  /* ---------- scores ---------- */
  /** Beauty = Σ decor beauty × theme bonus × plant coverage (+ the built-in scenery). */
  beauty(gs = Game.state) {
    const decor = gs?.tank?.decor || [], sets = { reef: 0, stream: 0, wreck: 0 }, kinds = { reef: new Set(), stream: new Set(), wreck: new Set() };
    let sum = 0, plants = 0;
    for (const d of decor) {
      const df = DECOR_DEFS[d.id]; if (!df) continue;
      sum += df.beauty * (0.85 + 0.15 * (d.scale || 1));
      plants += df.plant || 0;
      if (df.set) { sets[df.set]++; kinds[df.set].add(d.id); }
    }
    let theme = 1; const themes = [];
    for (const k in sets) if (sets[k] >= 3) { const full = kinds[k].size >= 4; theme += full ? 0.35 : 0.25; themes.push({ id: k, name: DECOR_SETS[k].name, full }); }
    const plant = 0.85 + 0.05 * Math.min(6, plants);
    return { total: Math.round(AQ.BASE_BEAUTY + sum * theme * plant), sum: Math.round(sum), theme, plant, themes, sets, count: decor.length };
  },
  /** Fish appeal: Σ (base price × gene value × size)^0.7 — rarity and pretty genes both count. */
  fishAppeal(gs = Game.state) {
    let a = 0;
    for (const f of gs?.tankFish || []) {
      const bs = f.birthScale || 0.6, size = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
      let vm = 1; try { vm = Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { /* legacy */ }
      a += Math.pow((f.def?.basePrice || 5) * vm * size, 0.7);
    }
    return a;
  },
  avgMood(gs = Game.state) { const F = gs?.tankFish || []; return F.length ? F.reduce((s, f) => s + (f.mood ?? 65), 0) / F.length : 50; },
  avgHunger(gs = Game.state) { const F = gs?.tankFish || []; return F.length ? F.reduce((s, f) => s + (f.hunger ?? 20), 0) / F.length : 0; },
  moodMult(m) { return 0.5 + m / 100; },
  cleanMult(c) { return 0.6 + 0.4 * c / 100; },
  /** Expected visitors over a full open day, for the tank as it is right now. */
  visitorsPerDay(gs = Game.state) {
    if (!gs?.tankFish?.length) return 0;
    const b = this.beauty(gs).total, F = this.fishAppeal(gs);
    return AQ.VISIT_K * Math.pow(F * (b + 30), AQ.VISIT_EXP) * this.moodMult(this.avgMood(gs)) * this.cleanMult(gs.tank?.clean ?? 80);
  },
  /** The rating score sampled each open hour (3-day rolling average → stars). */
  score(gs = Game.state) {
    if (!gs?.tankFish?.length) return 0;
    const b = this.beauty(gs).total, F = this.fishAppeal(gs);
    return Math.sqrt(F * (b + 30)) * this.moodMult(this.avgMood(gs)) * this.cleanMult(gs.tank?.clean ?? 80);
  },
  ticket(gs = Game.state) { return AQ.TICKET[(gs?.tank?.stars || 1) - 1]; },
  starsFor(avg) { let s = 1; AQ.STAR_AT.forEach((v, i) => { if (avg >= v) s = i + 1; }); return s; },
  isOpen(minute = Clock.state().minute) { return minute >= AQ.OPEN && minute < AQ.CLOSE; },

  /* ---------- mood ---------- */
  moodTarget(gs, f, beautyTotal) {
    const h = f.hunger ?? 20, c = gs.tank?.clean ?? 80, n = gs.tankFish.length, cap = this.capacity(gs);
    const hungerT = h <= 30 ? 12 : h <= 60 ? 12 * (60 - h) / 30 : -(h - 60) * 0.9;
    const cleanT = (c - 60) * 0.3;
    const beautyT = 14 * (1 - Math.exp(-beautyTotal / 120));
    const crowdT = n > cap * 0.8 ? -(n - cap * 0.8) * 4 : 0;
    return Math.max(0, Math.min(100, 50 + hungerT + cleanT + beautyT + crowdT - (gs.tank?.fear || 0)));
  },
  /** Growth speed from mood; starving fish stop growing. */
  growthMult(f) { return (f.hunger ?? 0) >= 90 ? 0 : 0.6 + 0.8 * (f.mood ?? 65) / 100; },
  /** Breeding-room pair: eggs per clutch × this (their mood when they moved in, kept up by the cozy room). */
  breedMult(br) {
    const m = [br?.fishA, br?.fishB].filter(Boolean).map(f => f.mood ?? 65);
    const avg = m.length ? m.reduce((a, b) => a + b, 0) / m.length : 65;
    return 0.7 + 0.6 * avg / 100;
  },

  /* ---------- clock ---------- */
  /** `moved` game minutes just passed (ending at c.minute). */
  tick(moved, c) {
    const gs = Game.state; if (!gs || !gs.tank || !moved) return;
    const t = gs.tank, F = gs.tankFish || [];
    for (const f of F) {
      this.ensureFish(f); f.hunger = Math.min(100, f.hunger + AQ.HUNGER_PER_MIN * moved);
      f.age = (f.age || 0) + AQ.GROW_PER_MIN * moved * this.growthMult(f); // grows on game time (plan §3), not while watched
    }
    t.clean = Math.max(0, t.clean - AQ.DIRT_PER_MIN * (0.7 + 0.075 * F.length) * moved);
    if (t.fear > 0) t.fear = Math.max(0, t.fear - 0.12 * moved);
    const bt = this.beauty(gs).total, k = 1 - Math.exp(-moved / 90);
    for (const f of F) f.mood += (this.moodTarget(gs, f, bt) - f.mood) * k;
    // visitors during opening hours
    const end = c.minute, start = end - moved, open = Math.max(0, Math.min(end, AQ.CLOSE) - Math.max(start, AQ.OPEN));
    const td = this.today(gs);
    if (open > 0 && F.length) {
      if (!this._rateAt || this._rateAt.m !== Math.floor(end / 30) || this._rateAt.d !== c.day) this._rateAt = { m: Math.floor(end / 30), d: c.day, v: this.visitorsPerDay(gs) };
      td.vAcc += this._rateAt.v / (AQ.CLOSE - AQ.OPEN) * open;
      const whole = Math.floor(td.vAcc);
      if (whole > 0) { td.vAcc -= whole; td.visitors += whole; td.tickets += whole * this.ticket(gs); }
    }
    // hourly: sample the score, pay out tickets
    const hourCrossed = Math.floor(end / 60) !== Math.floor(start / 60);
    if (hourCrossed && end > AQ.OPEN && start < AQ.CLOSE + 1) {
      if (F.length) { td.scoreSum += this.score(gs); td.scoreN++; }
      this.payTickets(gs);
      if (start < AQ.CLOSE && end >= AQ.CLOSE && td.visitors > 0 && Game.scene === 'tank') Game.notify(`水族馆打烊啦：今天 ${td.visitors} 位访客，门票 +${td.tickets}`, 'success');
    }
    if (start < AQ.OPEN && end >= AQ.OPEN && F.length && Game.scene === 'tank') Game.notify('09:00 水族馆开门营业啦！', 'info');
    GameBus.emit('aqua:tick', gs);
  },
  payTickets(gs = Game.state) {
    const td = this.today(gs), due = td.tickets - td.credited;
    if (due <= 0) return 0;
    td.credited = td.tickets; gs.coins += due;
    UIManager.updateHUD?.();
    return due;
  },
  feedAll(amount, gs = Game.state) {
    for (const f of gs?.tankFish || []) { this.ensureFish(f); f.hunger = Math.max(0, f.hunger - amount); }
  },
  /** One fish ate a pellet. */
  ate(f) { this.ensureFish(f); f.hunger = Math.max(0, f.hunger - AQ.FEED_PELLET); },
  scare(amount, gs = Game.state) {
    const t = gs?.tank; if (!t) return;
    t.fear = Math.min(30, (t.fear || 0) + amount);
    for (const f of gs.tankFish || []) { this.ensureFish(f); f.mood = Math.max(0, f.mood - amount); }
  },

  /* ---------- day end ---------- */
  /** Close the books for today (before the clock rolls over): stars, comments, summary data. */
  endDay(gs = Game.state) {
    const t = gs.tank || this.ensure(gs), td = this.today(gs);
    this.payTickets(gs);
    const sc = td.scoreN ? td.scoreSum / td.scoreN : this.score(gs);
    t.history = [...(t.history || []), Math.round(sc * 10) / 10].slice(-3);
    const avg = t.history.reduce((a, b) => a + b, 0) / t.history.length;
    const before = t.stars, want = this.starsFor(avg);
    const capBefore = this.capacity(gs);
    t.stars = Math.max(1, Math.min(5, before + Math.sign(want - before))); // one step per day
    const res = {
      visitors: td.visitors, tickets: td.tickets, comments: td.visitors > 0 ? this.comments(gs, td) : [],
      starsBefore: before, stars: t.stars, cap: this.capacity(gs), capUp: this.capacity(gs) - capBefore,
      score: Math.round(sc), avg: Math.round(avg), next: AQ.STAR_AT[t.stars] ?? null,
      drops: td.dropCoins, clean: Math.round(t.clean), mood: Math.round(this.avgMood(gs)),
    };
    return res;
  },
  /** Overnight (after Clock.nextDay): a bit hungrier, a bit dirtier, fear forgotten. */
  overnight(gs = Game.state) {
    const t = gs.tank || this.ensure(gs);
    for (const f of gs.tankFish || []) { this.ensureFish(f); f.hunger = Math.min(100, f.hunger + AQ.HUNGER_NIGHT); }
    t.clean = Math.max(0, t.clean - 2);
    t.fear = 0;
    t.today = this._freshToday(gs);
    this._rateAt = null;
  },
  /** 1–2 visitor comments generated from the tank state. */
  comments(gs, td) {
    const pool = [], F = gs.tankFish || [], t = gs.tank, b = this.beauty(gs), push = (w, text) => pool.push({ w, text });
    let best = null, bestV = 0;
    for (const f of F) {
      let vm = 1; try { vm = Genetics2.valueMultiplier(genomeOf(f)); } catch (e) { /* */ }
      const v = (f.def?.basePrice || 5) * vm; if (v > bestV) { bestV = v; best = { f, vm }; }
    }
    if (best) {
      const nm = (best.f.nick || '').trim() || (typeof fishStrainName === 'function' ? fishStrainName(best.f) : best.f.def.name);
      if (best.vm >= 1.5) push(5, `那条${nm}太美了！`);
      else if (best.f.def.rarity === 'rare' || best.f.def.rarity === 'legendary') push(4, `居然有${nm}！第一次见到真的。`);
      else push(2, `${nm}游来游去的样子好可爱～`);
    }
    for (const th of b.themes) push(4, `${th.name}的布景好有氛围～`);
    if (t.clean < 45) push(6, '水有点浑…玻璃上好多青苔。');
    else if (t.clean > 90) push(2, '玻璃擦得亮晶晶的！');
    const h = this.avgHunger(gs), m = this.avgMood(gs);
    if (h > 65) push(5, '鱼看起来饿坏了…');
    if (m > 80) push(3, '鱼们游得好开心呀，看着就治愈。');
    else if (m < 40) push(4, '鱼好像没什么精神…');
    if (F.length < 3) push(3, '鱼有点少呢，下次再来看看。');
    if (b.count >= 8) push(3, '布置得像童话一样！');
    if (td.invader === 'driven') push(5, `刚才店主赶走了一只${td.invaderKind || '入侵者'}，好帅！`);
    if (td.invader === 'scared') push(5, `有只${td.invaderKind || '怪东西'}闯进来，鱼都吓坏了…`);
    if (td.dropCoins > 0) push(2, '看到鱼吐出金币了！这家店好神奇。');
    push(1, '好治愈的水族馆～下次带朋友一起来！');
    const out = [], names = AQ_VISITOR_NAMES.slice();
    for (let n = 0; n < 2 && pool.length; n++) {
      const tot = pool.reduce((s, p) => s + p.w, 0); let r = Math.random() * tot, i = 0;
      for (; i < pool.length - 1; i++) { r -= pool[i].w; if (r <= 0) break; }
      const who = names.splice(Math.floor(Math.random() * names.length), 1)[0];
      out.push({ who, text: pool.splice(i, 1)[0].text });
    }
    return out;
  },
};

// The three original decorations now feed beauty instead of passive income (shop text follows).
for (const it of SHOP_ITEMS) {
  const d = DECOR_DEFS[it.id]; if (!d) continue;
  if (!it.category) it.category = 'tank';
  it.beauty = d.beauty; it.set = d.set;
  if (it.id === 'deco_plant') it.desc = `摇曳的水草，美观 ${d.beauty} ·「雨林溪流」`;
  if (it.id === 'deco_stone') it.desc = `长着青苔的礁石，美观 ${d.beauty}`;
  if (it.id === 'deco_coral') it.desc = `一小丛珊瑚，美观 ${d.beauty} ·「珊瑚礁」`;
}

/* ---------- Game hooks ---------- */
Object.assign(Game, {
  /** Tank capacity: 10 + 2 per aquarium star + tank upgrades. */
  tankCapacity() { return Aquarium.capacity(this.state); },
});

GameBus.on('clock:minute', (c, moved) => { try { Aquarium.tick(moved, c); } catch (e) { console.warn('aquarium tick', e); } });

(() => {
  // init after phase-5 state (new game, load)
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._p7Pending; this._p7Pending = null;
    if (gs) { if (pend && typeof pend === 'object') gs.tank = pend; Aquarium.ensure(gs); }
    return r;
  };
  // fish: hunger / mood travel with the fish
  const origSer = SaveSystem.serializeFish;
  SaveSystem.serializeFish = function (f) {
    const o = origSer.call(this, f);
    if (Number.isFinite(f.hunger)) o.hunger = Math.round(f.hunger * 10) / 10;
    if (Number.isFinite(f.mood)) o.mood = Math.round(f.mood * 10) / 10;
    return o;
  };
  const origRevive = Game._reviveFish;
  Game._reviveFish = function (f, scene) {
    const fi = origRevive.call(this, f, scene);
    if (Number.isFinite(f.hunger)) fi.hunger = f.hunger;
    if (Number.isFinite(f.mood)) fi.mood = f.mood;
    return fi;
  };
  // save / load gs.tank
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.tank) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.tank = JSON.parse(JSON.stringify(gs.tank)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('phase-7 save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const tank = data && data.tank && typeof data.tank === 'object' ? data.tank : null;
    const d = origMigrate.call(this, data);
    Game._p7Pending = tank;
    return d;
  };
  // fish placed into the tank start with defaults
  const origToTank = Game.toTank;
  Game.toTank = function (idx) { const f = this.state?.basket?.[idx]; Aquarium.ensureFish(f); return origToTank.call(this, idx); };
})();
