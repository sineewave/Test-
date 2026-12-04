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

// 被动收益（鱼在鱼缸里自动赚钱）
const INCOME_RATES = {
  common:    { interval: 21600, amount: 1 }, // 6小时赚1枚
  uncommon:  { interval: 14400, amount: 2 }, // 4小时赚2枚
  rare:      { interval:  7200, amount: 4 }, // 2小时赚4枚
  legendary: { interval:  3600, amount: 8 }, // 1小时赚8枚
};
const PASSIVE_DAILY_CAP = 50; // 每天被动上限

function getGrowthStage(ageSec) {
  let stage = GROWTH_STAGES[0];
  for (const s of GROWTH_STAGES) { if (ageSec >= s.minAge) stage = s; }
  return stage;
}

const MARKET_CATS = {
  freshwater: { name:'淡水鱼', icon:'🌿', ids:new Set([1,7,8,9,13,14,15,16,17,19,28,29]) },
  marine:     { name:'海水鱼', icon:'🐡', ids:new Set([2,3,4,5,6,10,11,18,21,22,24,25,26,30]) },
  deep:       { name:'深海鱼', icon:'🔦', ids:new Set([23,27]) },
};
function getMarketCatFactor(catKey) {
  const s = new Date().toDateString() + catKey;
  let h = 0;
  for(let i=0;i<s.length;i++) h = Math.imul(31,h)+s.charCodeAt(i)|0;
  const r = ((h>>>0)%1000)/1000;
  // phase 9C: 0.75–1.45 (was 0.6–2.0) — a good market day is worth waiting for, not a 3× swing
  return Math.round((MARKET_FACTOR_MIN + r*MARKET_FACTOR_SPAN)*100)/100;
}
function getMarketFactor(typeId) {
  for(const [k,c] of Object.entries(MARKET_CATS)) { if(c.ids.has(typeId)) return getMarketCatFactor(k); }
  return getMarketCatFactor('marine');
}
const MARKET_FACTOR_MIN = 0.75, MARKET_FACTOR_SPAN = 0.7;
// Phase 9C balance: every sale (getSellPrice, stack sales) pays basePrice × this. basePrice itself also
// feeds aquarium appeal, the contest, lab and bounty rewards, so those keep their own scale.
const SELL_PRICE_MULT = 2;
const FISH_XP_THRESHOLDS = [10, 30, 70, 150]; // XP to reach Lv2/3/4/5
const FISH_LEVEL_MULT = [1.0, 1.3, 1.7, 2.2, 3.0]; // sell price multiplier per level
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
   FISH TYPE DEFINITIONS  (20种)
   tankable: false = 只能卖，不能放鱼缸（普通鱼）
   shape: 对应下方外形库的 key
   ============================================ */
const FISH_TYPES = {
  // ── 普通 (common) ── 观赏型：可入缸展示；功能型(stackable)：叠放在篓里批量卖/换积分
  1:  { id:1,  name:'金鱼',     rarity:'common',    desc:'圆润可爱，最常见的观赏金鱼',           catchRate:0.45, size:{w:80, h:70},  tankable:true,  basePrice:10,   body:'#f4a261', fin:'#e76f51', eye:'#333',    glow:'rgba(244,162,97,0.5)',   speed:1.2, shape:'round',     catchable:true  },
  2:  { id:2,  name:'小丑鱼',   rarity:'common',    desc:'橙白相间，活泼好动',                   catchRate:0.28, size:{w:68, h:55},  tankable:true,  basePrice:10,   body:'#e76f51', fin:'#fff',    eye:'#222',    glow:'rgba(231,111,81,0.5)',   speed:1.5, shape:'oval',      catchable:true  },
  3:  { id:3,  name:'鲳鱼',     rarity:'common',    desc:'银色扁平，鲜美可口',                   catchRate:0.32, size:{w:88, h:52},  tankable:true,  basePrice:9,   body:'#b8d8f0', fin:'#6ab0d8', eye:'#224',    glow:'rgba(150,200,240,0.45)', speed:1.3, shape:'flat',      catchable:true  },
  13: { id:13, name:'孔雀鱼',   rarity:'common',    desc:'野生孔雀鱼，色泽平淡但尾鳍灵动',       catchRate:1.40, size:{w:60, h:48},  tankable:true,  basePrice:7,   body:'#7bc8c8', fin:'#ff9acc', eye:'#333',    glow:'rgba(120,200,200,0.4)', speed:1.8, shape:'betta',     catchable:true  },
  14: { id:14, name:'鲤鱼',     rarity:'common',    desc:'功能鱼·金钱鱼。叠放篓中，批量卖金币', catchRate:1.80, size:{w:95, h:48},  tankable:false, stackable:true, basePrice:5,  body:'#8b7d6b', fin:'#6b5a4b', eye:'#444',    glow:'rgba(140,120,100,0.35)',speed:1.1, shape:'koi',       catchable:true  },
  15: { id:15, name:'草金鱼',   rarity:'common',    desc:'普通彗星金鱼，橙黄色，随处可见',       catchRate:0.90, size:{w:76, h:60},  tankable:true,  basePrice:8,   body:'#d4893a', fin:'#c07830', eye:'#333',    glow:'rgba(210,140,60,0.4)',  speed:1.3, shape:'oval',      catchable:true  },
  // ── 稀有 (uncommon) ── 观赏鱼，可放缸
  4:  { id:4,  name:'蓝唐鱼',   rarity:'uncommon',  desc:'深邃蓝色，优雅游弋',                   catchRate:0.18, size:{w:82, h:64},  tankable:true,  basePrice:28,  body:'#457b9d', fin:'#1d3557', eye:'#a8dadc', glow:'rgba(69,123,157,0.55)', speed:1.8, shape:'oval',      catchable:true  },
  5:  { id:5,  name:'神仙鱼',   rarity:'uncommon',  desc:'修长飘逸，如仙子般灵动',               catchRate:0.14, size:{w:62, h:95},  tankable:true,  basePrice:34,  body:'#a8d8f8', fin:'#2060b0', eye:'#0a2050', glow:'rgba(140,210,255,0.60)', speed:1.0, shape:'tall',      catchable:true  },
  6:  { id:6,  name:'蝴蝶鱼',   rarity:'uncommon',  desc:'黑白花纹，热带珍品',                   catchRate:0.12, size:{w:70, h:82},  tankable:true,  basePrice:30,  body:'#f5e642', fin:'#1a1a1a', eye:'#111',    glow:'rgba(245,230,66,0.5)',  speed:1.1, shape:'butterfly', catchable:true  },
  7:  { id:7,  name:'锦鲤',     rarity:'uncommon',  desc:'锦绣花纹，吉祥如意',                   catchRate:0.10, size:{w:100,h:55},  tankable:true,  basePrice:38,  body:'#f77f00', fin:'#fff',    eye:'#333',    glow:'rgba(247,127,0,0.5)',   speed:1.0, shape:'koi',       catchable:true  },
  16: { id:16, name:'虎皮鱼',   rarity:'uncommon',  desc:'橙黑虎纹，活泼好斗',                   catchRate:0.16, size:{w:60, h:50},  tankable:true,  basePrice:30,  body:'#f4a237', fin:'#1a1a1a', eye:'#111',    glow:'rgba(244,162,55,0.5)',  speed:1.7, shape:'oval',      catchable:true  },
  17: { id:17, name:'血鹦鹉',   rarity:'uncommon',  desc:'橙红胖圆，憨态可掬',                   catchRate:0.12, size:{w:82, h:80},  tankable:true,  basePrice:42,  body:'#e85c28', fin:'#c04018', eye:'#222',    glow:'rgba(232,92,40,0.55)',  speed:0.9, shape:'parrot',    catchable:true  },
  // ── 稀少 (rare) ── 珍稀，可放缸
  8:  { id:8,  name:'七彩神仙', rarity:'rare',      desc:'色彩斑斓，如油画般绚丽',               catchRate:0.06, size:{w:88, h:85},  tankable:true,  basePrice:65,  body:'#e63946', fin:'#2a9d8f', eye:'#264653', glow:'rgba(230,57,70,0.65)',  speed:0.8, shape:'disc',      catchable:true  },
  9:  { id:9,  name:'斗鱼',     rarity:'rare',      desc:'华丽如珊瑚，孤傲神秘',                 catchRate:0.04, size:{w:78, h:65},  tankable:true,  basePrice:70,  body:'#9d4edd', fin:'#c77dff', eye:'#10002b', glow:'rgba(157,78,221,0.65)', speed:0.9, shape:'betta',     catchable:true  },
  10: { id:10, name:'海鳗',     rarity:'rare',      desc:'修长神秘，深海猎手',                   catchRate:0.03, size:{w:155,h:36},  tankable:true,  basePrice:80,  body:'#28a06a', fin:'#10603a', eye:'#80ff60', glow:'rgba(40,160,106,0.65)', speed:1.4, shape:'eel',       catchable:true  },
  11: { id:11, name:'鲨鱼',     rarity:'rare',      desc:'威严流线，深海霸主',                   catchRate:0.02, size:{w:110,h:52},  tankable:true,  basePrice:90,  body:'#3a7aaa', fin:'#1a4a7a', eye:'#a0d0f0',  glow:'rgba(60,140,200,0.60)', speed:1.6, shape:'torpedo',   catchable:true  },
  18: { id:18, name:'花罗汉',   rarity:'rare',      desc:'蓝橙双色，额头饱满',                   catchRate:0.04, size:{w:105,h:72},  tankable:true,  basePrice:85,  body:'#2b7fd4', fin:'#ff6b35', eye:'#333',    glow:'rgba(43,127,212,0.6)',  speed:1.1, shape:'torpedo',   catchable:true  },
  19: { id:19, name:'红龙鱼',   rarity:'rare',      desc:'赤红鳞甲，贵气逼人',                   catchRate:0.03, size:{w:130,h:44},  tankable:true,  basePrice:120, body:'#c0392b', fin:'#922b21', eye:'#ffd700', glow:'rgba(192,57,43,0.65)',  speed:1.3, shape:'arowana',   catchable:true  },
  // ── 传说 (legendary) ── 繁育专属
  12: { id:12, name:'幻彩鱼',   rarity:'legendary', desc:'传说品种，只能通过繁育获得',           catchRate:0,    size:{w:95, h:92},  tankable:true,  basePrice:300, body:'#06d6a0', fin:'#118ab2', eye:'#ffd166', glow:'rgba(6,214,160,0.75)',  speed:1.2, shape:'disc',      catchable:false },
  20: { id:20, name:'翻车鱼',   rarity:'legendary', desc:'神秘巨圆，只能通过繁育获得',           catchRate:0,    size:{w:110,h:110}, tankable:true,  basePrice:500, body:'#4a9ad4', fin:'#c8e8ff', eye:'#0a2040', glow:'rgba(74,154,212,0.80)', speed:0.6, shape:'mola',      catchable:false },
  // ── 新增鱼种 ──
  21: { id:21, name:'金枪鱼',   rarity:'rare',      desc:'大洋高速掠食者，肉质鲜美',             catchRate:0.025, size:{w:130,h:50}, tankable:false, basePrice:110, body:'#2c4a7a', fin:'#c8d8e8', eye:'#aac8e8', glow:'rgba(44,74,122,0.65)',  speed:2.2, shape:'torpedo',  catchable:true  },
  22: { id:22, name:'蝠鲼',     rarity:'rare',      desc:'海洋中的巨型滑翔机，温柔的庞然大物',   catchRate:0.02,  size:{w:160,h:70}, tankable:false, basePrice:130, body:'#1e2e3e', fin:'#e0e0e0', eye:'#888',    glow:'rgba(30,46,62,0.7)',    speed:0.7, shape:'ray',      catchable:true  },
  23: { id:23, name:'海参',     rarity:'uncommon',  desc:'深海清道夫，药用价值极高',             catchRate:0.08,  size:{w:75,h:28},  tankable:false, basePrice:40,  body:'#6a4020', fin:'#9a6a3a', eye:'#3a2010', glow:'rgba(106,64,32,0.4)',   speed:0.3, shape:'slug',     catchable:true  },
  24: { id:24, name:'草海马',   rarity:'rare',      desc:'世界上唯一雄性生育的鱼，如海草伪装',   catchRate:0.03,  size:{w:38,h:88},  tankable:true,  basePrice:95,  body:'#5a8a2a', fin:'#8aca40', eye:'#1a1a1a', glow:'rgba(90,138,42,0.6)',   speed:0.4, shape:'seahorse', catchable:true  },
  25: { id:25, name:'鳕鱼',     rarity:'common',    desc:'功能鱼·积分鱼。叠放篓中，每10条可换5积分', catchRate:1.2, size:{w:95,h:46}, tankable:false, stackable:true, scoreConvert:true, basePrice:3, body:'#8a7a5a', fin:'#6a5a3a', eye:'#333', glow:'rgba(138,122,90,0.35)', speed:1.1, shape:'koi', catchable:true },
  26: { id:26, name:'比目鱼',   rarity:'uncommon',  desc:'两眼长在同侧，底栖伏击高手',           catchRate:0.15,  size:{w:100,h:58}, tankable:false, basePrice:32,  body:'#9a8a62', fin:'#7a6a42', eye:'#5a4a28', glow:'rgba(154,138,98,0.4)',  speed:0.8, shape:'flat',     catchable:true  },
  27: { id:27, name:'深海鮟鱇', rarity:'rare',      desc:'用生物光诱惑猎物，深渊中的渔翁',       catchRate:0.025, size:{w:88,h:82},  tankable:true,  basePrice:98,  body:'#140810', fin:'#2e1020', eye:'#00ff80', glow:'rgba(0,255,128,0.7)',   speed:0.5, shape:'disc',     catchable:true  },
  28: { id:28, name:'弓箭鱼',   rarity:'uncommon',  desc:'能用水柱射击猎物，红树林的神射手',     catchRate:0.18,  size:{w:76,h:40},  tankable:true,  basePrice:36,  body:'#c8c060', fin:'#1a1a10', eye:'#333',    glow:'rgba(200,192,96,0.45)', speed:1.5, shape:'oval',     catchable:true  },
  29: { id:29, name:'鲑鱼',     rarity:'uncommon',  desc:'洄游勇士，逆流而上完成使命',           catchRate:0.12,  size:{w:112,h:46}, tankable:false, basePrice:30,  body:'#c87858', fin:'#7a4030', eye:'#333',    glow:'rgba(200,120,88,0.45)', speed:1.4, shape:'torpedo',  catchable:true  },
  30: { id:30, name:'旗鱼',     rarity:'rare',      desc:'海中最快的鱼，背鳍如帆般高耸',         catchRate:0.022, size:{w:155,h:58}, tankable:false, basePrice:115, body:'#1a3a6a', fin:'#3a80c0', eye:'#a0c8e8', glow:'rgba(26,58,106,0.65)',  speed:2.5, shape:'arowana',  catchable:true  },
};
