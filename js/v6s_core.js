'use strict';
// AquaWorld — V6-S 海神与海盗：数值常量、存档、稀有道具清单、共用工具
/* ==========================================================================
   V6-S CORE  (docs/PLAN_V6.md §1 S)
   Every tunable number of the sea-god questline, the pirates and the rare items lives in the four
   constants below, so the economy pass (V6-N) can retune them without reading the logic.
   State (saved through SaveSystem.save / migrate wraps, pattern of js/day.js; old saves load with defaults):
     gs.seagod  = { v, found, foundDay, trials:{1:{stage,day},2:{…},3:{…}}, bless:{whale,tide,net}, auraDay,
                    night:{tries}, ordeal:{tries,lost}, simon:{tries}, seen:{…} }
     gs.pirates = { v, met, won, lost, fled, paid, lastTrip, day, dayN, maps:[{id,zone,fx,day,x?}], dug }
     gs.rare    = { v, vials:[{locus,allele,from,type,day}], cd:{[fishId]:day}, restoring:{type,ready}|null,
                    restored:{[type]:n}, festivals:{[key]:1}, aura:{laid} }
   Rare items are ordinary inventory counts (gs.inventory[id]): god_scale 海神鳞片 · gene_vial 基因提取液（空瓶）·
   mystic_aura 神秘气息 · fossil 古代鱼化石.  Filled vials live in gs.rare.vials (they hold one allele each).
   ========================================================================== */

/** 海神任务线 (js/v6s_seagod.js) */
const V6S_CFG = {
  gate: { chapter: 8, route: 'trench' },          // chapter 8 done + 火山海沟 open → the altar can be found on that route
  altar: { rise: 0.74, anchorFrom: 0.74 },        // fuel left (1 → 0) when the ruins rise over the horizon / the anchor button shows
  visit: { stamina: 10, minutes: 45 },            // sailing to the altar from the chart: the 火山海沟 fuel coins + this
  trials: {
    1: { rareSpecies: 3, pearls: 15, simon: { len: 4, notes: 3 }, reward: { bless: 'whale', scales: 1, aura: 1 } },
    2: { coins: 8000, night: { catches: 4, rare: 1 }, reward: { bless: 'tide', scales: 1, aura: 1 } },
    3: { scales: 3, boss: 58, bossDef: { title: '海神的试炼 · 龙王之影', hp: 60, power: 1.03, script: ['roll', 'dive', 'run', 'leap', 'tug', 'roll', 'dive', 'leap'] }, reward: { bless: 'net', aura: 1, pearls: 20 } },
  },
  bless: { max: 3, up: [0, 0, 2, 4] },            // 海神鳞片 to reach Lv2 / Lv3
  whale: { shadowExtra: [0, 0, 0.12, 0.22], signs: [1, 1, 1, 1.2] }, // 鲸语: extra 巨物-shadow chance a trip, sign spawn rate
  tide: { days: [0, 1, 2, 2], runBoost: [1, 1, 1, 1.25] },           // 潮汐感知: days of 鱼汛 forecast, Lv3 bite bonus on run fish
  net: { reach: [1, 1.4, 1.55, 1.7], free: [0, 1, 2, 3] },           // 海神之网: net radius ×, free 泡泡 a dive
  auraOffer: { every: 5 },                         // after trial 1: one rare fish → 1 神秘气息, once per N days
};
/** 海盗 (js/v6s_pirates.js) */
const V6S_PIRATE = {
  minBoat: 5,                 // 小鲸号 upgrade levels (Boat.total, max 13) before pirates sail these waters
  chance: 1 / 6, dailyCap: 1, // a voyage's roll; never two trips in a row
  at: [0.48, 0.7],            // fuel left when the sails show (random in this range)
  escape: { base: 0.25, tank: 0.12, fuel: 0.3, boat: 0.02, max: 0.9, fuelCost: 0.2 }, // p = base + tank·lv + fuel·left + boat·total
  toll: { pct: 0.12, min: 150, max: 2500 },                                          // coins, or the most valuable fish on board
  fight: { hp: 3, me: 3, zone: 0.2, zoneUp: 0.012, shrink: 0.015, speed: [0.75, 1.55], light: 0.02 }, // cannon game
  booty: [150, 350], loseFuel: 0.3, maxMaps: 3,
};
/** 藏宝图 → dive dig (js/v6s_pirates.js) */
const V6S_TREASURE = {
  dig: 2.2,                   // seconds of digging (hold near the X while under water)
  coins: [300, 700],
  scales: { base: 1, extra: 0.4 },   // 海神鳞片: 1, +1 with this chance
  fossil: 0.45, vial: 0.25, decor: 0.35, aura: 0.12,
  decors: ['deco_v6s_ship', 'deco_v6s_statue'],
};
/** 稀有道具 (js/v6s_rare.js) */
const V6S_RARE = {
  vial: { coins: 2400, pearls: 10, rare: 1 },  // craft one 基因提取液 at the lab: + one rare fish (consumed)
  extractCd: 3, maxFilled: 3,                  // days a fish rests after an extraction; filled vials you can keep
  aura: { pt: 0.7, sp: 0.25, dragon: 0.04, pts: 'CRXGS', sps: 'FMHA' }, // 神秘气息 bias per allele of the next clutch
  fossil: { coins: 2500, pearls: 5, days: 1 },   // restoring a species (ready the next morning)
  festivalAura: 1,                                // 神秘气息 for finishing a festival (once per festival a year)
};

const V6S_ITEMS = {
  god_scale:   { name: '海神鳞片',   icon: 'godscale', desc: '海神祭坛的鳞片，泛着潮水的光。用来升级海神的祝福。', src: '海盗藏宝箱（主要来源）· 海神试炼奖励' },
  gene_vial:   { name: '基因提取液', icon: 'vial',     desc: '从一条鱼身上提取一个基因（鱼不受伤，休息 3 天），滴给一条鱼苗。', src: '实验室合成 · 海盗藏宝箱' },
  mystic_aura: { name: '神秘气息',   icon: 'aura',     desc: '下一窝卵会强烈偏向稀有花色和特殊性状。产卵时自动消耗。', src: '节日奖励 · 海神供奉' },
  fossil:      { name: '古代鱼化石', icon: 'fossil',   desc: '石头里睡着一条远古的鱼。在实验室可以复原灭绝的鱼种。', src: '海盗藏宝箱' },
};

const V6S = {
  gs() { return typeof Game !== 'undefined' ? Game.state : null; },
  day() { try { return Clock.state().day; } catch (e) { return 1; } },
  /* ---------- state ---------- */
  sg(gs = this.gs()) {
    if (!gs) return null;
    const s = gs.seagod && typeof gs.seagod === 'object' && !Array.isArray(gs.seagod) ? gs.seagod : (gs.seagod = {});
    s.v = 1; s.found = !!s.found;
    if (!s.trials || typeof s.trials !== 'object') s.trials = {};
    for (const n of [1, 2, 3]) { const t = s.trials[n] && typeof s.trials[n] === 'object' ? s.trials[n] : (s.trials[n] = {}); if (!['locked', 'open', 'challenge', 'ordeal', 'done'].includes(t.stage)) t.stage = 'locked'; }
    if (s.found && s.trials[1].stage === 'locked') s.trials[1].stage = 'open';
    if (s.trials[1].stage === 'done' && s.trials[2].stage === 'locked') s.trials[2].stage = 'open';
    if (s.trials[2].stage === 'done' && s.trials[3].stage === 'locked') s.trials[3].stage = 'open';
    if (!s.bless || typeof s.bless !== 'object') s.bless = {};
    for (const k of ['whale', 'tide', 'net']) s.bless[k] = Math.max(0, Math.min(V6S_CFG.bless.max, Math.floor(Number(s.bless[k]) || 0)));
    for (const k of ['night', 'ordeal', 'simon', 'seen']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    s.auraDay = Number(s.auraDay) || 0;
    return s;
  },
  pr(gs = this.gs()) {
    if (!gs) return null;
    const p = gs.pirates && typeof gs.pirates === 'object' && !Array.isArray(gs.pirates) ? gs.pirates : (gs.pirates = {});
    p.v = 1;
    for (const k of ['met', 'won', 'lost', 'fled', 'paid', 'dug', 'dayN']) p[k] = Math.max(0, Math.floor(Number(p[k]) || 0));
    p.lastTrip = Number.isFinite(p.lastTrip) ? p.lastTrip : -99; p.day = Number(p.day) || 0;
    if (!Array.isArray(p.maps)) p.maps = [];
    p.maps = p.maps.filter(m => m && typeof m === 'object' && typeof m.zone === 'string' && typeof DIVE_ZONES !== 'undefined' && DIVE_ZONES[m.zone]);
    return p;
  },
  rare(gs = this.gs()) {
    if (!gs) return null;
    const r = gs.rare && typeof gs.rare === 'object' && !Array.isArray(gs.rare) ? gs.rare : (gs.rare = {});
    r.v = 1;
    if (!Array.isArray(r.vials)) r.vials = [];
    r.vials = r.vials.filter(v => v && typeof v.locus === 'string' && Genetics2.LOCI[v.locus] && Genetics2.LOCI[v.locus].alleles[v.allele]);
    for (const k of ['cd', 'restored', 'festivals', 'aura']) if (!r[k] || typeof r[k] !== 'object') r[k] = {};
    if (r.restoring && !(r.restoring.type && FISH_TYPES[r.restoring.type])) r.restoring = null;
    return r;
  },
  ensureAll(gs = this.gs()) { this.sg(gs); this.pr(gs); this.rare(gs); },

  /* ---------- inventory ---------- */
  n(id, gs = this.gs()) { return Math.max(0, Math.floor(((gs && gs.inventory) || {})[id] || 0)); },
  add(id, k = 1, gs = this.gs()) { if (!gs) return 0; const inv = gs.inventory || (gs.inventory = {}); inv[id] = Math.max(0, (inv[id] || 0) + k); return inv[id]; },
  take(id, k = 1, gs = this.gs()) { if (this.n(id, gs) < k) return false; gs.inventory[id] -= k; return true; },
  itemName(id) { return (V6S_ITEMS[id] && V6S_ITEMS[id].name) || (typeof DECOR_DEFS !== 'undefined' && DECOR_DEFS[id] && DECOR_DEFS[id].name) || id; },
  chip(id, k) { const I = V6S_ITEMS[id]; return `<span class="v6s-chip">${icon(I ? I.icon : 'gift', 15)}${_esc(this.itemName(id))}${k != null ? ` ×${k}` : ''}</span>`; },

  /* ---------- fish on hand (basket + tank; never named fish or the breeding pair) ---------- */
  fishOnHand(gs = this.gs(), filter = () => true) {
    if (!gs) return [];
    const out = [];
    (gs.basket || []).forEach(f => { if (f && f.def && !f.nick && filter(f)) out.push({ f, where: 'basket' }); });
    (gs.tankFish || []).forEach(f => { if (f && f.def && !f.nick && filter(f)) out.push({ f, where: 'tank' }); });
    const val = f => { try { return getSellPrice(f); } catch (e) { return f.def.basePrice || 0; } };
    out.sort((a, b) => val(a.f) - val(b.f)); // cheapest first: offerings never take your best fish by accident
    return out;
  },
  removeFish(f, gs = this.gs()) {
    if (!gs || !f) return false;
    let i = gs.basket.indexOf(f); if (i >= 0) { gs.basket.splice(i, 1); return true; }
    i = gs.tankFish.indexOf(f); if (i >= 0) { gs.tankFish.splice(i, 1); try { if (Game.tank && Game.tank.fish) Game.tank.fish = Game.tank.fish.filter(x => x !== f); } catch (e) { /* tank scene keeps its own list */ } return true; }
    return false;
  },
  /** 「确定吗？」 before anything costly and irreversible: the lead's UIManager.confirmBig when the build has it, else p5Confirm. */
  confirm({ title, body, ok = '确定', cancel = '再想想', danger = true, icon: ic = 'warning' }, onOk) {
    try { if (typeof UIManager.confirmBig === 'function') return UIManager.confirmBig({ title, body, ok, cancel, danger }, onOk); } catch (e) { console.warn('confirmBig', e); }
    if (UIManager.p5Confirm) return UIManager.p5Confirm({ title, body, ok, cancel, icon: ic, onOk });
    onOk && onOk();
  },
  rareOrBetter(f) { return !!(f && f.def && (f.def.rarity === 'rare' || f.def.rarity === 'legendary')); },
  refresh() { try { UIManager.updateHUD(); } catch (e) { /* */ } try { Game._requestAutosave?.(); } catch (e) { /* */ } },
  esc(s) { return typeof _esc === 'function' ? _esc(s) : String(s ?? ''); },
  rand(a, b) { return a + Math.random() * (b - a); },
};

/* ---------- save / load gs.seagod, gs.pirates, gs.rare (pattern of js/day.js) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const KEYS = ['seagod', 'pirates', 'rare'];
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !KEYS.some(k => gs[k])) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { for (const k of KEYS) if (gs[k]) d[k] = JSON.parse(JSON.stringify(gs[k])); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V6-S save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const pend = {};
    for (const k of KEYS) pend[k] = data && data[k] && typeof data[k] === 'object' && !Array.isArray(data[k]) ? data[k] : null;
    const d = origMigrate.call(this, data);
    Game._v6sPending = pend;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v6sPending || {}; this._v6sPending = null;
    if (gs) { for (const k of KEYS) gs[k] = pend[k] ? JSON.parse(JSON.stringify(pend[k])) : {}; V6S.ensureAll(gs); }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v6sPending = null; return origNew.apply(this, arguments); };
})();

/* ---------- 解锁指南 (V6-E's UnlockGuide, when it is there) ---------- */
document.addEventListener('DOMContentLoaded', () => {
  if (typeof UnlockGuide === 'undefined' || !UnlockGuide || typeof UnlockGuide.add !== 'function') return;
  try {
    UnlockGuide.add({ id: 'seagod', name: '海神祭坛', icon: 'trident', group: 'sea',
      how: '完成第八章、开放「火山海沟」航线后，远航火山海沟时留意海平线上的古老废墟。',
      done: gs => !!(gs && gs.seagod && gs.seagod.found),
      progress: gs => { const ch8 = gs && gs.story && gs.story.ch8 && gs.story.ch8.stage === 'done'; const tr = typeof Voyage !== 'undefined' && Voyage.isUnlocked('trench', gs); return `${ch8 ? '✓' : '·'} 第八章 · ${tr ? '✓' : '·'} 火山海沟`; } });
    UnlockGuide.add({ id: 'pirates', name: '海盗与藏宝图', icon: 'skullcrab', group: 'sea',
      how: `小鲸号升级总共达到 ${V6S_PIRATE.minBoat} 级后，远航时可能遇到海盗船。打赢能拿到藏宝图，去指定的潜水点挖宝。`,
      done: gs => !!(gs && gs.pirates && gs.pirates.met > 0),
      progress: gs => `船坞升级 ${typeof Boat !== 'undefined' ? Boat.total(gs) : 0}/${V6S_PIRATE.minBoat}` });
    UnlockGuide.add({ id: 'rare_lab', name: '稀有道具（实验室）', icon: 'vial', group: 'lab',
      how: '海獭博士的实验室里有「珍藏」一页：合成基因提取液、复原古代鱼化石、查看神秘气息。',
      done: gs => !!(gs && gs.rare && (Object.keys(gs.rare.restored || {}).length || (gs.rare.vials || []).length)),
      progress: () => '' });
  } catch (e) { console.warn('V6-S UnlockGuide', e); }
});
