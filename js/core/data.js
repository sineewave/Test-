'use strict';
// AquaWorld — 数据：资源路径、经济常量、鱼种定义

/* ============================================
   ASSET PATHS — 替换图片只需改这里
   ============================================ */
const ASSETS = {
  fish: {
    fish_1:  'assets/images/fish/fish_1.png',   // 金鱼
    fish_2:  'assets/images/fish/fish_2.png',   // 小丑鱼
    fish_3:  'assets/images/fish/fish_3.png',   // 鲳鱼
    fish_4:  'assets/images/fish/fish_4.png',   // 蓝唐鱼
    fish_5:  'assets/images/fish/fish_5.png',   // 神仙鱼
    fish_6:  'assets/images/fish/fish_6.png',   // 蝴蝶鱼
    fish_7:  'assets/images/fish/fish_7.png',   // 锦鲤
    fish_8:  'assets/images/fish/fish_8.png',   // 七彩神仙
    fish_9:  'assets/images/fish/fish_9.png',   // 斗鱼
    fish_10: 'assets/images/fish/fish_10.png',  // 海鳗
    fish_11: 'assets/images/fish/fish_11.png',  // 鲨鱼
    fish_12: 'assets/images/fish/fish_12.png',  // 幻彩鱼（传说）
    fish_13: 'assets/images/fish/fish_13.png',  // 孔雀鱼
    fish_14: 'assets/images/fish/fish_14.png',  // 鲤鱼
    fish_15: 'assets/images/fish/fish_15.png',  // 草金鱼
    fish_16: 'assets/images/fish/fish_16.png',  // 虎皮鱼
    fish_17: 'assets/images/fish/fish_17.png',  // 血鹦鹉
    fish_18: 'assets/images/fish/fish_18.png',  // 花罗汉
    fish_19: 'assets/images/fish/fish_19.png',  // 红龙鱼
    fish_20: 'assets/images/fish/fish_20.png',  // 翻车鱼（传说）
    fish_21: 'assets/images/fish/fish_21.png',  // 金枪鱼
    fish_22: 'assets/images/fish/fish_22.png',  // 蝠鲼
    fish_23: 'assets/images/fish/fish_23.png',  // 海参
    fish_24: 'assets/images/fish/fish_24.png',  // 草海马
    fish_25: 'assets/images/fish/fish_25.png',  // 鳕鱼
    fish_26: 'assets/images/fish/fish_26.png',  // 比目鱼
    fish_27: 'assets/images/fish/fish_27.png',  // 深海鮟鱇
    fish_28: 'assets/images/fish/fish_28.png',  // 弓箭鱼
    fish_29: 'assets/images/fish/fish_29.png',  // 鲑鱼
    fish_30: 'assets/images/fish/fish_30.png',  // 旗鱼
  },
  backgrounds: {
    tank_bg_1:      'tankbg01.png',
    tank_overlay_1: 'assets/images/backgrounds/tank_overlay_1.png',
    zone_map_bg:    'assets/images/backgrounds/zone_map_bg.png',
    city_map:       'assets/images/city_map.png',
    // per-zone fishing backgrounds (drawn behind fish)
    fishing_bg_river:    'assets/images/fishing/bg_river.png',
    fishing_bg_coastal:  'assets/images/fishing/bg_coastal.png',
    fishing_bg_ocean:    'assets/images/fishing/bg_ocean.png',
    fishing_bg_polar:    'assets/images/fishing/bg_polar.png',
    fishing_bg_mangrove: 'assets/images/fishing/bg_mangrove.png',
    fishing_bg_deep:     'assets/images/fishing/bg_deep.png',
    fishing_bg_tropical: 'assets/images/fishing/bg_tropical.png',
    // per-zone fishing foregrounds (drawn on top of fish, semi-transparent)
    fishing_fg_river:    'assets/images/fishing/fg_river.png',
    fishing_fg_coastal:  'assets/images/fishing/fg_coastal.png',
    fishing_fg_ocean:    'assets/images/fishing/fg_ocean.png',
    fishing_fg_polar:    'assets/images/fishing/fg_polar.png',
    fishing_fg_mangrove: 'assets/images/fishing/fg_mangrove.png',
    fishing_fg_deep:     'assets/images/fishing/fg_deep.png',
    fishing_fg_tropical: 'assets/images/fishing/fg_tropical.png',
  },
  npc: {
    captain:    'assets/images/npc/npc_captain.png',
    shopkeeper: 'assets/images/npc/npc_shopkeeper.png',
  },
};

/* ============================================
   ECONOMY
   ============================================ */
// 成长阶段（鱼在鱼缸里待的秒数）
const GROWTH_STAGES = [
  { name:'幼鱼', label:'幼', minAge:0,    mult:1.0,  badgeClass:'badge-baby'     },
  { name:'小鱼', label:'小', minAge:300,  mult:1.5,  badgeClass:'badge-juvenile' },
  { name:'成鱼', label:'成', minAge:1800, mult:2.4,  badgeClass:'badge-adult'    },
  { name:'精品', label:'精', minAge:7200, mult:3.5,  badgeClass:'badge-premium'  },
];

// V5-O: the old real-time passive income (INCOME_RATES / PASSIVE_DAILY_CAP) is gone; tank fish drop coins
// on the game clock instead (js/scenes/tank_p7.js), each credited to the fish that dropped it.

function getGrowthStage(ageSec) {
  let stage = GROWTH_STAGES[0];
  for (const s of GROWTH_STAGES) { if (ageSec >= s.minAge) stage = s; }
  return stage;
}

const MARKET_CATS = {
  freshwater: { name:'淡水鱼', icon:'🌿', ids:new Set([1,7,8,9,13,14,15,16,17,19,28,29,31,32,33,34,35,36,37,38]) },
  marine:     { name:'海水鱼', icon:'🐡', ids:new Set([2,3,4,5,6,10,11,18,21,22,24,25,26,30,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,60]) },
  deep:       { name:'深海鱼', icon:'🔦', ids:new Set([23,27,57,58,59]) },
};
// V5-O: the fish market runs on in-game days (js/core/clock.js), not the real date. Each category drifts
// smoothly: a mean-reverting random walk with a knot every MARKET_KNOT_DAYS game days, eased in between,
// plus a little daily jitter — so a rising market keeps rising for a few days and the trend can be read.
// Range 0.6–1.8 (phase 9C had 0.75–1.45 on the real date). Skewed so the average stays ≈ 1.13.
const MARKET_FACTOR_MIN = 0.6, MARKET_FACTOR_SPAN = 1.2, MARKET_KNOT_DAYS = 4;
function _marketHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const _marketKnots = {};
function _marketKnot(catKey, k) {
  const a = _marketKnots[catKey] || (_marketKnots[catKey] = [_marketHash(catKey + '|0') * 0.6 + 0.2]);
  while (a.length <= k) { const p = a[a.length - 1], r = _marketHash(catKey + '|' + a.length); a.push(Math.max(0, Math.min(1, p * 0.35 + r * 0.65))); }
  return a[k];
}
function _marketDay() { return typeof Clock !== 'undefined' && Clock.state ? (Clock.state().day || 1) : 1; }
function getMarketCatFactor(catKey, day = _marketDay()) {
  day = Math.max(1, Math.floor(Number(day) || 1));
  const k = Math.floor((day - 1) / MARKET_KNOT_DAYS), u = ((day - 1) % MARKET_KNOT_DAYS) / MARKET_KNOT_DAYS;
  const s = (1 - Math.cos(u * Math.PI)) / 2, a = _marketKnot(catKey, k), b = _marketKnot(catKey, k + 1);
  const v = Math.max(0, Math.min(1, a + (b - a) * s + (_marketHash(catKey + '#' + day) - 0.5) * 0.06));
  return Math.round((MARKET_FACTOR_MIN + Math.pow(v, 1.25) * MARKET_FACTOR_SPAN) * 100) / 100;
}
/** Today's factor vs yesterday's: { f, prev, diff, dir: 'up' | 'down' | 'flat' }. */
function getMarketTrend(catKey, day = _marketDay()) {
  const f = getMarketCatFactor(catKey, day), prev = day > 1 ? getMarketCatFactor(catKey, day - 1) : f, diff = Math.round((f - prev) * 100) / 100;
  return { f, prev, diff, dir: diff >= 0.04 ? 'up' : diff <= -0.04 ? 'down' : 'flat' };
}
function getMarketFactor(typeId, day) {
  for(const [k,c] of Object.entries(MARKET_CATS)) { if(c.ids.has(typeId)) return getMarketCatFactor(k, day); }
  return getMarketCatFactor('marine', day);
}
// Phase 9C balance: every sale (getSellPrice, stack sales) pays basePrice × this. basePrice itself also
// feeds aquarium appeal, the contest, lab and bounty rewards, so those keep their own scale.
let SELL_PRICE_MULT = 2; // V6-N: `let` — the 难度 preset scales every sale through it (js/v6n_economy.js V6N_DIFF)
// V5-I: XP to reach Lv2/3/4/5 (was 10/30/70/150). V5-G added feeding / petting / happy-day / exhibit XP on top of the
// old per-second trickle, and a cared-for fish hit Lv5 in about a week; now a favourite (fed, petted 8×, happy, on
// show) takes ~3 weeks, an ordinary tank fish 4–7 weeks. The trickle is FISH_XP_PER_SEC (js/game.js; was 0.025).
const FISH_XP_THRESHOLDS = [40, 120, 280, 600];
const FISH_XP_PER_SEC = 0.008;
// V6-N: Lv2–5 sell for ×1.2 / 1.45 / 1.75 / 2.2 (was 1.3 / 1.7 / 2.2 / 3.0): levels were the biggest single sale extra
// (~260k coins over 100 days, more than all dive income), and every bred / awakened / grown fish carried it.
const FISH_LEVEL_MULT = [1.0, 1.2, 1.45, 1.75, 2.2]; // sell price multiplier per level
function getSellPrice(fish) {
  const stage = getGrowthStage(fish.age || 0);
  const bs = fish.birthScale || 0.6;
  const gs = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);
  // Genetics 2.0 phenotype value replaces the old colour-variant multiplier (traits are not double-counted).
  const vm = typeof genomeOf==='function' ? Genetics2.valueMultiplier(genomeOf(fish)) : (COLOR_VARIANT_PRICE_MULT[fish.colorVariant] || 1.0);
  const lm = FISH_LEVEL_MULT[(fish.level||1)-1] || 1.0;
  const mf = getMarketFactor(fish.type);
  return Math.ceil((fish.def.basePrice || 5) * SELL_PRICE_MULT * stage.mult * gs * vm * lm * mf);
}

/* ============================================
   FISH TYPE DEFINITIONS  (80种：1–30 v2，31–60 V3；61–80 V4-C 在 js/core/content.js 末尾)
   V6-T: every species can be kept. tankable is always true (kept for older code); habitat says where it lives:
     'home' = 家用鱼缸 · 'big' = 水族馆的大型展缸 (js/keepall.js; before it is built: 暂养池 or sell).
   tankType: 'fresh' | 'reef' | 'coast' | 'ocean' | 'deep' | 'giant' (FISH_TANK_TYPES) — which tank it belongs in.
   dwell: 'bottom' rests on the sand (比目鱼 / 海参 / 蓝点魟) · 'patrol' swims steady laps. Missing habitat → fishHabitat().
   shape: 对应下方外形库的 key
   ============================================ */
const FISH_TYPES = {
  // ── 普通 (common) ── V6-T: no more stack (功能) fish — 鲤鱼 / 鳕鱼 are normal fish now
  1:  { id:1,  name:'金鱼',     rarity:'common',    desc:'圆润可爱，最常见的观赏金鱼',           catchRate:0.45, size:{w:80, h:70},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:10,   body:'#f4a261', fin:'#e76f51', eye:'#333',    glow:'rgba(244,162,97,0.5)',   speed:1.2, shape:'round',     catchable:true  },
  2:  { id:2,  name:'小丑鱼',   rarity:'common',    desc:'橙白相间，活泼好动',                   catchRate:0.28, size:{w:68, h:55},  tankable:true, habitat:'home', tankType:'reef',  basePrice:10,   body:'#e76f51', fin:'#fff',    eye:'#222',    glow:'rgba(231,111,81,0.5)',   speed:1.5, shape:'oval',      catchable:true  },
  3:  { id:3,  name:'鲳鱼',     rarity:'common',    desc:'银色扁平，鲜美可口',                   catchRate:0.32, size:{w:88, h:52},  tankable:true, habitat:'home', tankType:'coast',  basePrice:9,   body:'#b8d8f0', fin:'#6ab0d8', eye:'#224',    glow:'rgba(150,200,240,0.45)', speed:1.3, shape:'flat',      catchable:true  },
  13: { id:13, name:'孔雀鱼',   rarity:'common',    desc:'野生孔雀鱼，色泽平淡但尾鳍灵动',       catchRate:1.40, size:{w:60, h:48},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:7,   body:'#7bc8c8', fin:'#ff9acc', eye:'#333',    glow:'rgba(120,200,200,0.4)', speed:1.8, shape:'betta',     catchable:true  },
  14: { id:14, name:'鲤鱼',     rarity:'common',    desc:'最常见的河鲤，皮实好养，一窝能生一大群', catchRate:1.80, size:{w:95, h:48},  tankable:true, habitat:'home', tankType:'fresh', basePrice:7 /* V6-T: was 5 (stack fish); fresh sale ≈ the old stack price 10 */, body:'#8b7d6b', fin:'#6b5a4b', eye:'#444',    glow:'rgba(140,120,100,0.35)',speed:1.1, shape:'koi',       catchable:true  },
  15: { id:15, name:'草金鱼',   rarity:'common',    desc:'普通彗星金鱼，橙黄色，随处可见',       catchRate:0.90, size:{w:76, h:60},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:8,   body:'#d4893a', fin:'#c07830', eye:'#333',    glow:'rgba(210,140,60,0.4)',  speed:1.3, shape:'oval',      catchable:true  },
  // ── 稀有 (uncommon) ── 观赏鱼，可放缸
  4:  { id:4,  name:'蓝唐鱼',   rarity:'uncommon',  desc:'深邃蓝色，优雅游弋',                   catchRate:0.18, size:{w:82, h:64},  tankable:true, habitat:'home', tankType:'reef',  basePrice:28,  body:'#457b9d', fin:'#1d3557', eye:'#a8dadc', glow:'rgba(69,123,157,0.55)', speed:1.8, shape:'oval',      catchable:true  },
  5:  { id:5,  name:'神仙鱼',   rarity:'uncommon',  desc:'修长飘逸，如仙子般灵动',               catchRate:0.14, size:{w:62, h:95},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:34,  body:'#a8d8f8', fin:'#2060b0', eye:'#0a2050', glow:'rgba(140,210,255,0.60)', speed:1.0, shape:'tall',      catchable:true  },
  6:  { id:6,  name:'蝴蝶鱼',   rarity:'uncommon',  desc:'黑白花纹，热带珍品',                   catchRate:0.12, size:{w:70, h:82},  tankable:true, habitat:'home', tankType:'reef',  basePrice:30,  body:'#f5e642', fin:'#1a1a1a', eye:'#111',    glow:'rgba(245,230,66,0.5)',  speed:1.1, shape:'butterfly', catchable:true  },
  7:  { id:7,  name:'锦鲤',     rarity:'uncommon',  desc:'锦绣花纹，吉祥如意',                   catchRate:0.10, size:{w:100,h:55},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:38,  body:'#f77f00', fin:'#fff',    eye:'#333',    glow:'rgba(247,127,0,0.5)',   speed:1.0, shape:'koi',       catchable:true  },
  16: { id:16, name:'虎皮鱼',   rarity:'uncommon',  desc:'橙黑虎纹，活泼好斗',                   catchRate:0.16, size:{w:60, h:50},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:30,  body:'#f4a237', fin:'#1a1a1a', eye:'#111',    glow:'rgba(244,162,55,0.5)',  speed:1.7, shape:'oval',      catchable:true  },
  17: { id:17, name:'血鹦鹉',   rarity:'uncommon',  desc:'橙红胖圆，憨态可掬',                   catchRate:0.12, size:{w:82, h:80},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:42,  body:'#e85c28', fin:'#c04018', eye:'#222',    glow:'rgba(232,92,40,0.55)',  speed:0.9, shape:'parrot',    catchable:true  },
  // ── 稀少 (rare) ── 珍稀，可放缸
  8:  { id:8,  name:'七彩神仙', rarity:'rare',      desc:'色彩斑斓，如油画般绚丽',               catchRate:0.06, size:{w:88, h:85},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:65,  body:'#e63946', fin:'#2a9d8f', eye:'#264653', glow:'rgba(230,57,70,0.65)',  speed:0.8, shape:'disc',      catchable:true  },
  9:  { id:9,  name:'斗鱼',     rarity:'rare',      desc:'华丽如珊瑚，孤傲神秘',                 catchRate:0.04, size:{w:78, h:65},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:70,  body:'#9d4edd', fin:'#c77dff', eye:'#10002b', glow:'rgba(157,78,221,0.65)', speed:0.9, shape:'betta',     catchable:true  },
  10: { id:10, name:'海鳗',     rarity:'rare',      desc:'修长神秘，深海猎手',                   catchRate:0.03, size:{w:155,h:36},  tankable:true, habitat:'home', tankType:'reef',  basePrice:80,  body:'#28a06a', fin:'#10603a', eye:'#80ff60', glow:'rgba(40,160,106,0.65)', speed:1.4, shape:'eel',       catchable:true  },
  11: { id:11, name:'鲨鱼',     rarity:'rare',      desc:'威严流线，深海霸主',                   catchRate:0.02, size:{w:110,h:52},  tankable:true, habitat:'home', tankType:'ocean',  basePrice:90,  body:'#3a7aaa', fin:'#1a4a7a', eye:'#a0d0f0',  glow:'rgba(60,140,200,0.60)', speed:1.6, shape:'torpedo',   catchable:true  },
  18: { id:18, name:'花罗汉',   rarity:'rare',      desc:'蓝橙双色，额头饱满',                   catchRate:0.04, size:{w:105,h:72},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:85,  body:'#2b7fd4', fin:'#ff6b35', eye:'#333',    glow:'rgba(43,127,212,0.6)',  speed:1.1, shape:'torpedo',   catchable:true  },
  19: { id:19, name:'红龙鱼',   rarity:'rare',      desc:'赤红鳞甲，贵气逼人',                   catchRate:0.03, size:{w:130,h:44},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:120, body:'#c0392b', fin:'#922b21', eye:'#ffd700', glow:'rgba(192,57,43,0.65)',  speed:1.3, shape:'arowana',   catchable:true  },
  // ── 传说 (legendary) ── 繁育专属
  12: { id:12, name:'幻彩鱼',   rarity:'legendary', desc:'传说品种，只能通过繁育获得',           catchRate:0,    size:{w:95, h:92},  tankable:true, habitat:'home', tankType:'fresh',  basePrice:300, body:'#06d6a0', fin:'#118ab2', eye:'#ffd166', glow:'rgba(6,214,160,0.75)',  speed:1.2, shape:'disc',      catchable:false },
  20: { id:20, name:'翻车鱼',   rarity:'legendary', desc:'神秘巨圆，只能通过繁育获得',           catchRate:0,    size:{w:110,h:110}, tankable:true, habitat:'home', tankType:'ocean',  basePrice:500, body:'#4a9ad4', fin:'#c8e8ff', eye:'#0a2040', glow:'rgba(74,154,212,0.80)', speed:0.6, shape:'mola',      catchable:false },
  // ── 新增鱼种 ──
  21: { id:21, name:'金枪鱼',   rarity:'rare',      desc:'大洋高速掠食者，肉质鲜美',             catchRate:0.025, size:{w:130,h:50}, tankable:true, habitat:'big', tankType:'ocean', basePrice:110, body:'#2c4a7a', fin:'#c8d8e8', eye:'#aac8e8', glow:'rgba(44,74,122,0.65)',  speed:2.2, shape:'torpedo',  catchable:true  },
  22: { id:22, name:'蝠鲼',     rarity:'rare',      desc:'海洋中的巨型滑翔机，温柔的庞然大物',   catchRate:0.02,  size:{w:160,h:70}, tankable:true, habitat:'big', tankType:'giant', basePrice:130, body:'#1e2e3e', fin:'#e0e0e0', eye:'#888',    glow:'rgba(30,46,62,0.7)',    speed:0.7, shape:'ray',      catchable:true  },
  23: { id:23, name:'海参',     rarity:'uncommon',  desc:'深海清道夫，药用价值极高',             catchRate:0.08,  size:{w:75,h:28},  tankable:true, habitat:'home', tankType:'deep', dwell:'bottom', basePrice:40,  body:'#6a4020', fin:'#9a6a3a', eye:'#3a2010', glow:'rgba(106,64,32,0.4)',   speed:0.3, shape:'slug',     catchable:true  },
  24: { id:24, name:'草海马',   rarity:'rare',      desc:'世界上唯一雄性生育的鱼，如海草伪装',   catchRate:0.03,  size:{w:38,h:88},  tankable:true, habitat:'home', tankType:'coast',  basePrice:95,  body:'#5a8a2a', fin:'#8aca40', eye:'#1a1a1a', glow:'rgba(90,138,42,0.6)',   speed:0.4, shape:'seahorse', catchable:true  },
  25: { id:25, name:'鳕鱼',     rarity:'common',    desc:'冷水里的大眼睛，成群洄游，憨厚好养', catchRate:0.8, size:{w:95,h:46}, tankable:true, habitat:'home', tankType:'coast', basePrice:5 /* V6-T: was 3 (stack fish); fresh sale ≈ the old stack price 6 */, body:'#8a7a5a', fin:'#6a5a3a', eye:'#333', glow:'rgba(138,122,90,0.35)', speed:1.1, shape:'koi', catchable:true }, // V3-I: 1.2→0.8 — cod was ~80 % of polar (and ~45 % of coastal) bites, burying the zones' own fish
  26: { id:26, name:'比目鱼',   rarity:'uncommon',  desc:'两眼长在同侧，底栖伏击高手',           catchRate:0.15,  size:{w:100,h:58}, tankable:true, habitat:'home', tankType:'coast', dwell:'bottom', basePrice:32,  body:'#9a8a62', fin:'#7a6a42', eye:'#5a4a28', glow:'rgba(154,138,98,0.4)',  speed:0.8, shape:'flat',     catchable:true  },
  27: { id:27, name:'深海鮟鱇', rarity:'rare',      desc:'用生物光诱惑猎物，深渊中的渔翁',       catchRate:0.025, size:{w:88,h:82},  tankable:true, habitat:'home', tankType:'deep',  basePrice:98,  body:'#140810', fin:'#2e1020', eye:'#00ff80', glow:'rgba(0,255,128,0.7)',   speed:0.5, shape:'disc',     catchable:true  },
  28: { id:28, name:'弓箭鱼',   rarity:'uncommon',  desc:'能用水柱射击猎物，红树林的神射手',     catchRate:0.18,  size:{w:76,h:40},  tankable:true, habitat:'home', tankType:'coast',  basePrice:36,  body:'#c8c060', fin:'#1a1a10', eye:'#333',    glow:'rgba(200,192,96,0.45)', speed:1.5, shape:'oval',     catchable:true  },
  29: { id:29, name:'鲑鱼',     rarity:'uncommon',  desc:'洄游勇士，逆流而上完成使命',           catchRate:0.12,  size:{w:112,h:46}, tankable:true, habitat:'home', tankType:'ocean', dwell:'patrol', basePrice:30,  body:'#c87858', fin:'#7a4030', eye:'#333',    glow:'rgba(200,120,88,0.45)', speed:1.4, shape:'torpedo',  catchable:true  },
  30: { id:30, name:'旗鱼',     rarity:'rare',      desc:'海中最快的鱼，背鳍如帆般高耸',         catchRate:0.022, size:{w:155,h:58}, tankable:true, habitat:'big', tankType:'ocean', basePrice:115, body:'#1a3a6a', fin:'#3a80c0', eye:'#a0c8e8', glow:'rgba(26,58,106,0.65)',  speed:2.5, shape:'arowana',  catchable:true  },
  // ── V3 新鱼种 31–60（外形见 js/render/species3.js，栖息条件见 js/core/fishinfo.js） ──
  31: { id:31, name:'鳜鱼', rarity:'uncommon', desc:'桂花鱼，大嘴埋伏的淡水猎手', catchRate:0.08, size:{w:92,h:46}, tankable:true, habitat:'home', tankType:'fresh', basePrice:34, body:'#b9a25e', fin:'#ab925a', eye:'#d8b040', glow:'rgba(185,162,94,0.5)', speed:1.2, shape:'oval', catchable:true }, // V3-I: catchRate 0.03→0.08, was ~10 in-season days of targeted river fishing per bite (樱花赛 target) → ~4
  32: { id:32, name:'鲶鱼', rarity:'common', desc:'长须大嘴，夜里在河底巡游', catchRate:0.35, size:{w:105,h:44}, tankable:true, habitat:'home', tankType:'fresh', basePrice:6, body:'#4a4a3a', fin:'#4a4636', eye:'#b0a060', glow:'rgba(74,74,58,0.4)', speed:1.0, shape:'koi', catchable:true },
  33: { id:33, name:'鲈鱼', rarity:'common', desc:'银身黑点，河口和近海的常客', catchRate:0.4, size:{w:96,h:40}, tankable:true, habitat:'home', tankType:'fresh', dwell:'patrol', basePrice:6, body:'#7d8c8a', fin:'#8a9898', eye:'#e0d8b0', glow:'rgba(125,140,138,0.4)', speed:1.4, shape:'torpedo', catchable:true },
  34: { id:34, name:'鳗鲡', rarity:'uncommon', desc:'夜行的河鳗，能远渡重洋去产卵', catchRate:0.12, size:{w:130,h:26}, tankable:true, habitat:'home', tankType:'fresh', basePrice:40, body:'#4d5a2e', fin:'#5a6030', eye:'#c8c080', glow:'rgba(77,90,46,0.5)', speed:1.2, shape:'eel', catchable:true }, // V3-I: catchRate 0.05→0.12, night-only: ~8 in-season days per bite → ~3.5
  35: { id:35, name:'虹鳟', rarity:'uncommon', desc:'冷水里的彩虹，体侧一道粉色光带', catchRate:0.06, size:{w:100,h:40}, tankable:true, habitat:'home', tankType:'fresh', dwell:'patrol', basePrice:32, body:'#6e8a5a', fin:'#8a8a6a', eye:'#d8d0a0', glow:'rgba(110,138,90,0.5)', speed:1.5, shape:'torpedo', catchable:true },
  36: { id:36, name:'霓虹灯鱼', rarity:'common', desc:'小小的身体亮着一条蓝色霓虹', catchRate:0.5, size:{w:44,h:24}, tankable:true, habitat:'home', tankType:'fresh', basePrice:6, body:'#8a96a8', fin:'#20c8ff', eye:'#4ae0ff', glow:'rgba(138,150,168,0.4)', speed:1.8, shape:'oval', catchable:true },
  37: { id:37, name:'地图鱼', rarity:'uncommon', desc:'黑底橙纹像一张地图，认得主人', catchRate:0.07, size:{w:88,h:66}, tankable:true, habitat:'home', tankType:'fresh', basePrice:36, body:'#2e2c24', fin:'#e8642a', eye:'#e85020', glow:'rgba(46,44,36,0.5)', speed:1.0, shape:'oval', catchable:true },
  38: { id:38, name:'中华鲟', rarity:'legendary', desc:'长江的活化石，秋天才会洄游归来', catchRate:0.06, size:{w:160,h:40}, tankable:true, habitat:'big', tankType:'giant', basePrice:520, body:'#5a6878', fin:'#5a6878', eye:'#2a3a40', glow:'rgba(90,104,120,0.75)', speed:0.9, shape:'arowana', catchable:true }, // V3-I: catchRate 0.03→0.06, autumn mornings/evenings in rain or fog only: ~20 of the 28 autumn days per bite → ~10 (still a boss fight)
  39: { id:39, name:'河豚', rarity:'uncommon', desc:'受惊会鼓成一个刺球', catchRate:0.04, size:{w:72,h:56}, tankable:true, habitat:'home', tankType:'coast', basePrice:38, body:'#6c6a40', fin:'#d8c070', eye:'#d8e060', glow:'rgba(108,106,64,0.5)', speed:0.8, shape:'round', catchable:true },
  40: { id:40, name:'狮子鱼', rarity:'rare', desc:'华丽的毒棘像舞狮的鬃毛', catchRate:0.015, size:{w:86,h:70}, tankable:true, habitat:'home', tankType:'reef', basePrice:88, body:'#f3e4da', fin:'#8c2416', eye:'#c83020', glow:'rgba(243,228,218,0.62)', speed:0.7, shape:'tall', catchable:true },
  41: { id:41, name:'鹦嘴鱼', rarity:'uncommon', desc:'用鸟喙般的牙啃珊瑚，排出白沙', catchRate:0.05, size:{w:92,h:52}, tankable:true, habitat:'home', tankType:'reef', basePrice:36, body:'#2bb39b', fin:'#e8689c', eye:'#f0d040', glow:'rgba(43,179,155,0.5)', speed:1.2, shape:'parrot', catchable:true },
  42: { id:42, name:'苏眉', rarity:'rare', desc:'额头高高隆起的珊瑚礁巨人', catchRate:0.01, size:{w:130,h:70}, tankable:true, habitat:'home', tankType:'reef', basePrice:112, body:'#2f8f8a', fin:'#2a7e7a', eye:'#e8c040', glow:'rgba(47,143,138,0.62)', speed:0.9, shape:'parrot', catchable:true },
  43: { id:43, name:'皇帝神仙', rarity:'rare', desc:'蓝底金纹，礁石里的贵族', catchRate:0.012, size:{w:80,h:76}, tankable:true, habitat:'home', tankType:'reef', basePrice:95, body:'#1c3fa0', fin:'#f6d43a', eye:'#202838', glow:'rgba(28,63,160,0.62)', speed:1.0, shape:'disc', catchable:true },
  44: { id:44, name:'黄金吊', rarity:'uncommon', desc:'一身柠檬黄，尾柄藏着白色小刀', catchRate:0.05, size:{w:70,h:64}, tankable:true, habitat:'home', tankType:'reef', basePrice:34, body:'#ffd21a', fin:'#ffd21a', eye:'#202020', glow:'rgba(255,210,26,0.5)', speed:1.6, shape:'disc', catchable:true },
  45: { id:45, name:'炮弹鱼', rarity:'uncommon', desc:'背鳍能像扳机一样锁住', catchRate:0.04, size:{w:80,h:62}, tankable:true, habitat:'home', tankType:'reef', basePrice:40, body:'#16181e', fin:'#e8b830', eye:'#f0b820', glow:'rgba(22,24,30,0.5)', speed:1.0, shape:'disc', catchable:true },
  46: { id:46, name:'石斑鱼', rarity:'uncommon', desc:'礁洞里的大嘴伏击者', catchRate:0.04, size:{w:105,h:52}, tankable:true, habitat:'home', tankType:'reef', basePrice:42, body:'#8a6a40', fin:'#7a5a34', eye:'#c8a040', glow:'rgba(138,106,64,0.5)', speed:0.9, shape:'oval', catchable:true },
  47: { id:47, name:'真鲷', rarity:'uncommon', desc:'粉红身体缀着天蓝小点，喜庆的鱼', catchRate:0.05, size:{w:92,h:56}, tankable:true, habitat:'home', tankType:'coast', basePrice:34, body:'#e86878', fin:'#f08090', eye:'#e8c080', glow:'rgba(232,104,120,0.5)', speed:1.3, shape:'oval', catchable:true },
  48: { id:48, name:'大黄鱼', rarity:'uncommon', desc:'金黄的肚皮，会咕咕叫的鱼', catchRate:0.05, size:{w:96,h:40}, tankable:true, habitat:'home', tankType:'coast', basePrice:36, body:'#b8963c', fin:'#e8b830', eye:'#e8d090', glow:'rgba(184,150,60,0.5)', speed:1.1, shape:'torpedo', catchable:true },
  49: { id:49, name:'带鱼', rarity:'common', desc:'银光闪闪的长带子，夜里浮上来', catchRate:0.2, size:{w:150,h:22}, tankable:true, habitat:'home', tankType:'coast', basePrice:8, body:'#cdd6e2', fin:'#dfe6f0', eye:'#f0d050', glow:'rgba(205,214,226,0.4)', speed:1.3, shape:'eel', catchable:true },
  50: { id:50, name:'秋刀鱼', rarity:'common', desc:'秋天的味道，细长如刀', catchRate:0.25, size:{w:86,h:22}, tankable:true, habitat:'home', tankType:'ocean', dwell:'patrol', basePrice:6, body:'#25467e', fin:'#2a4a7a', eye:'#202838', glow:'rgba(37,70,126,0.4)', speed:1.9, shape:'torpedo', catchable:true },
  51: { id:51, name:'鬼头刀', rarity:'rare', desc:'金绿蓝渐变的远洋战士，方额头', catchRate:0.02, size:{w:140,h:58}, tankable:true, habitat:'home', tankType:'ocean', basePrice:108, body:'#e2c22e', fin:'#1a5ec8', eye:'#202020', glow:'rgba(226,194,46,0.62)', speed:2.0, shape:'torpedo', catchable:true },
  52: { id:52, name:'黄鳍金枪鱼', rarity:'rare', desc:'金色长鳍划开海面的速度之王', catchRate:0.015, size:{w:150,h:58}, tankable:true, habitat:'big', tankType:'ocean', basePrice:122, body:'#1b2f5e', fin:'#f2c21a', eye:'#c8d8e8', glow:'rgba(27,47,94,0.62)', speed:2.3, shape:'torpedo', catchable:true },
  53: { id:53, name:'蓝鳍金枪鱼', rarity:'rare', desc:'巨物！大洋里最强壮的金枪鱼', catchRate:0.006, size:{w:210,h:84}, tankable:true, habitat:'big', tankType:'ocean', basePrice:160, body:'#101c36', fin:'#f0c428', eye:'#d0d8e4', glow:'rgba(16,28,54,0.62)', speed:2.0, shape:'torpedo', catchable:true },
  54: { id:54, name:'锤头鲨', rarity:'rare', desc:'锤子一样的头，眼睛长在两端', catchRate:0.012, size:{w:180,h:60}, tankable:true, habitat:'big', tankType:'ocean', basePrice:125, body:'#7d8a90', fin:'#7d8a90', eye:'#d8c880', glow:'rgba(125,138,144,0.62)', speed:1.6, shape:'torpedo', catchable:true },
  55: { id:55, name:'剑鱼', rarity:'rare', desc:'一柄长剑劈开深蓝', catchRate:0.012, size:{w:190,h:52}, tankable:true, habitat:'big', tankType:'ocean', basePrice:128, body:'#3c3448', fin:'#3c3448', eye:'#4a7ad8', glow:'rgba(60,52,72,0.62)', speed:2.4, shape:'arowana', catchable:true },
  56: { id:56, name:'鲭鱼', rarity:'common', desc:'青背波纹，成群结队的小快艇', catchRate:0.25, size:{w:82,h:28}, tankable:true, habitat:'home', tankType:'coast', dwell:'patrol', basePrice:7, body:'#2c7a78', fin:'#5a8a88', eye:'#d0d8e0', glow:'rgba(44,122,120,0.4)', speed:1.8, shape:'torpedo', catchable:true },
  57: { id:57, name:'灯笼鱼', rarity:'uncommon', desc:'身上一排排小灯，夜里会上浮', catchRate:0.03, size:{w:50,h:24}, tankable:true, habitat:'home', tankType:'deep', basePrice:30, body:'#26344e', fin:'#3a4a68', eye:'#c8d8f0', glow:'rgba(38,52,78,0.5)', speed:1.4, shape:'oval', catchable:true },
  58: { id:58, name:'皇带鱼', rarity:'legendary', desc:'银色长带配红冠，传说中的海龙王', catchRate:0.023 /* V4-I 0.02: 腔棘鱼 0.022 shares the deep's legend slot */, size:{w:280,h:36}, tankable:true, habitat:'big', tankType:'giant', basePrice:600, body:'#d6dce6', fin:'#e0283a', eye:'#d8e0f0', glow:'rgba(214,220,230,0.75)', speed:0.7, shape:'eel', catchable:true }, // V3-I: 0.01→0.02 — the deep now re-rolls rare bites to its uncommons; keeps a targeted winter/spring storm-night hunt at ~2 weeks
  59: { id:59, name:'腔棘鱼', rarity:'legendary', desc:'四亿年前的活化石，鳍像小手', catchRate:0.022 /* V4-I 0.02 */, size:{w:120,h:52}, tankable:true, habitat:'big', tankType:'deep', basePrice:560, body:'#2a3c5c', fin:'#2c3e60', eye:'#7ae0c8', glow:'rgba(42,60,92,0.75)', speed:0.6, shape:'arowana', catchable:true }, // V3-I: catchRate 0.004→0.02, autumn/winter foggy or stormy nights in the deep: ~39 in-season days of targeted fishing per bite → ~2 weeks (also photographable diving)
  60: { id:60, name:'鲸鲨', rarity:'legendary', desc:'世界上最大的鱼，只能潜水时遇见', catchRate:0, size:{w:260,h:72}, tankable:true, habitat:'big', tankType:'giant', basePrice:800, body:'#3e5f7e', fin:'#3e5f7e', eye:'#2a3038', glow:'rgba(62,95,126,0.75)', speed:0.6, shape:'torpedo', catchable:false },
};
// V6-T: where a species lives — 'home' (家用鱼缸) or 'big' (水族馆远洋大缸). Data first (def.habitat); species added
// without one (later content) fall back to their size: long or legendary giants go to the big tank.
const KEEP_BIG_MIN_W = 150;      // V6-T: body length (size.w) from which an unlabelled species counts as 'big'
// V6-T (S.E.A.-Aquarium style): the kind of tank a species belongs in. Home fish use it for exhibit halls / the codex;
// big fish (habitat 'big') need the public aquarium's tank of that type (js/keepall.js KEEP_TANKS: ocean / deep / giant).
// Future: per-tank shapes and free arrangement can hang off these keys.
const FISH_TANK_TYPES = {
  fresh: { name: '水草缸',     kind: '淡水鱼' },
  reef:  { name: '珊瑚礁缸',   kind: '珊瑚礁鱼' },
  coast: { name: '近海缸',     kind: '近海鱼' },
  ocean: { name: '开放海域缸', kind: '远洋鱼' },
  deep:  { name: '深海缸',     kind: '深海鱼' },
  giant: { name: '超大巨型缸', kind: '巨型鱼' },
};
const _TANK_OF_GROUP = { freshwater: 'fresh', reef: 'reef', coastal: 'coast', pelagic: 'ocean', deep: 'deep' };
function fishTankType(def) {
  if (typeof def === 'number' || typeof def === 'string') def = FISH_TYPES[def];
  if (!def) return 'fresh';
  if (FISH_TANK_TYPES[def.tankType]) return def.tankType;
  const w = (def.size && def.size.w) || 80;
  if (fishHabitat(def) === 'big') return w >= 220 ? 'giant' : 'ocean';
  const I = typeof FISH_INFO !== 'undefined' ? FISH_INFO[def.id] : null;
  return (I && _TANK_OF_GROUP[I.group]) || 'fresh';
}
function fishHabitat(def) {
  if (typeof def === 'number' || typeof def === 'string') def = FISH_TYPES[def];
  if (!def) return 'home';
  if (def.habitat === 'home' || def.habitat === 'big') return def.habitat;
  const w = (def.size && def.size.w) || 80;
  return w >= KEEP_BIG_MIN_W || (def.rarity === 'legendary' && w >= 120) ? 'big' : 'home';
}
