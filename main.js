'use strict';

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
  { name:'小鱼', label:'小', minAge:300,  mult:1.6,  badgeClass:'badge-juvenile' },
  { name:'成鱼', label:'成', minAge:1800, mult:2.8,  badgeClass:'badge-adult'    },
  { name:'精品', label:'精', minAge:7200, mult:4.5,  badgeClass:'badge-premium'  },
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
  return Math.round((0.6 + r*1.4)*100)/100;
}
function getMarketFactor(typeId) {
  for(const [k,c] of Object.entries(MARKET_CATS)) { if(c.ids.has(typeId)) return getMarketCatFactor(k); }
  return getMarketCatFactor('marine');
}
const FISH_XP_THRESHOLDS = [10, 30, 70, 150]; // XP to reach Lv2/3/4/5
const FISH_LEVEL_MULT = [1.0, 1.3, 1.7, 2.2, 3.0]; // sell price multiplier per level
function getSellPrice(fish) {
  const stage = getGrowthStage(fish.age || 0);
  const bs = fish.birthScale || 0.6;
  const gs = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);
  const vm = COLOR_VARIANT_PRICE_MULT[fish.colorVariant] || 1.0;
  const lm = FISH_LEVEL_MULT[(fish.level||1)-1] || 1.0;
  const mf = getMarketFactor(fish.type);
  return Math.ceil((fish.def.basePrice || 5) * stage.mult * gs * vm * lm * mf);
}

/* ============================================
   FISH TYPE DEFINITIONS  (20种)
   tankable: false = 只能卖，不能放鱼缸（普通鱼）
   shape: 对应下方外形库的 key
   ============================================ */
const FISH_TYPES = {
  // ── 普通 (common) ── 观赏型：可入缸展示；功能型(stackable)：叠放在篓里批量卖/换积分
  1:  { id:1,  name:'金鱼',     rarity:'common',    desc:'圆润可爱，最常见的观赏金鱼',           catchRate:0.45, size:{w:80, h:70},  tankable:true,  basePrice:5,   body:'#f4a261', fin:'#e76f51', eye:'#333',    glow:'rgba(244,162,97,0.5)',   speed:1.2, shape:'round',     catchable:true  },
  2:  { id:2,  name:'小丑鱼',   rarity:'common',    desc:'橙白相间，活泼好动',                   catchRate:0.28, size:{w:68, h:55},  tankable:true,  basePrice:5,   body:'#e76f51', fin:'#fff',    eye:'#222',    glow:'rgba(231,111,81,0.5)',   speed:1.5, shape:'oval',      catchable:true  },
  3:  { id:3,  name:'鲳鱼',     rarity:'common',    desc:'银色扁平，鲜美可口',                   catchRate:0.32, size:{w:88, h:52},  tankable:true,  basePrice:4,   body:'#b8d8f0', fin:'#6ab0d8', eye:'#224',    glow:'rgba(150,200,240,0.45)', speed:1.3, shape:'flat',      catchable:true  },
  13: { id:13, name:'孔雀鱼',   rarity:'common',    desc:'野生孔雀鱼，色泽平淡但尾鳍灵动',       catchRate:1.40, size:{w:60, h:48},  tankable:true,  basePrice:3,   body:'#7bc8c8', fin:'#ff9acc', eye:'#333',    glow:'rgba(120,200,200,0.4)', speed:1.8, shape:'betta',     catchable:true  },
  14: { id:14, name:'鲤鱼',     rarity:'common',    desc:'功能鱼·金钱鱼。叠放篓中，批量卖金币', catchRate:1.80, size:{w:95, h:48},  tankable:false, stackable:true, basePrice:2,  body:'#8b7d6b', fin:'#6b5a4b', eye:'#444',    glow:'rgba(140,120,100,0.35)',speed:1.1, shape:'koi',       catchable:true  },
  15: { id:15, name:'草金鱼',   rarity:'common',    desc:'普通彗星金鱼，橙黄色，随处可见',       catchRate:0.90, size:{w:76, h:60},  tankable:true,  basePrice:4,   body:'#d4893a', fin:'#c07830', eye:'#333',    glow:'rgba(210,140,60,0.4)',  speed:1.3, shape:'oval',      catchable:true  },
  // ── 稀有 (uncommon) ── 观赏鱼，可放缸
  4:  { id:4,  name:'蓝唐鱼',   rarity:'uncommon',  desc:'深邃蓝色，优雅游弋',                   catchRate:0.18, size:{w:82, h:64},  tankable:true,  basePrice:18,  body:'#457b9d', fin:'#1d3557', eye:'#a8dadc', glow:'rgba(69,123,157,0.55)', speed:1.8, shape:'oval',      catchable:true  },
  5:  { id:5,  name:'神仙鱼',   rarity:'uncommon',  desc:'修长飘逸，如仙子般灵动',               catchRate:0.14, size:{w:62, h:95},  tankable:true,  basePrice:22,  body:'#a8d8f8', fin:'#2060b0', eye:'#0a2050', glow:'rgba(140,210,255,0.60)', speed:1.0, shape:'tall',      catchable:true  },
  6:  { id:6,  name:'蝴蝶鱼',   rarity:'uncommon',  desc:'黑白花纹，热带珍品',                   catchRate:0.12, size:{w:70, h:82},  tankable:true,  basePrice:20,  body:'#f5e642', fin:'#1a1a1a', eye:'#111',    glow:'rgba(245,230,66,0.5)',  speed:1.1, shape:'butterfly', catchable:true  },
  7:  { id:7,  name:'锦鲤',     rarity:'uncommon',  desc:'锦绣花纹，吉祥如意',                   catchRate:0.10, size:{w:100,h:55},  tankable:true,  basePrice:25,  body:'#f77f00', fin:'#fff',    eye:'#333',    glow:'rgba(247,127,0,0.5)',   speed:1.0, shape:'koi',       catchable:true  },
  16: { id:16, name:'虎皮鱼',   rarity:'uncommon',  desc:'橙黑虎纹，活泼好斗',                   catchRate:0.16, size:{w:60, h:50},  tankable:true,  basePrice:20,  body:'#f4a237', fin:'#1a1a1a', eye:'#111',    glow:'rgba(244,162,55,0.5)',  speed:1.7, shape:'oval',      catchable:true  },
  17: { id:17, name:'血鹦鹉',   rarity:'uncommon',  desc:'橙红胖圆，憨态可掬',                   catchRate:0.12, size:{w:82, h:80},  tankable:true,  basePrice:28,  body:'#e85c28', fin:'#c04018', eye:'#222',    glow:'rgba(232,92,40,0.55)',  speed:0.9, shape:'parrot',    catchable:true  },
  // ── 稀少 (rare) ── 珍稀，可放缸
  8:  { id:8,  name:'七彩神仙', rarity:'rare',      desc:'色彩斑斓，如油画般绚丽',               catchRate:0.06, size:{w:88, h:85},  tankable:true,  basePrice:65,  body:'#e63946', fin:'#2a9d8f', eye:'#264653', glow:'rgba(230,57,70,0.65)',  speed:0.8, shape:'disc',      catchable:true  },
  9:  { id:9,  name:'斗鱼',     rarity:'rare',      desc:'华丽如珊瑚，孤傲神秘',                 catchRate:0.04, size:{w:78, h:65},  tankable:true,  basePrice:70,  body:'#9d4edd', fin:'#c77dff', eye:'#10002b', glow:'rgba(157,78,221,0.65)', speed:0.9, shape:'betta',     catchable:true  },
  10: { id:10, name:'海鳗',     rarity:'rare',      desc:'修长神秘，深海猎手',                   catchRate:0.03, size:{w:155,h:36},  tankable:true,  basePrice:80,  body:'#28a06a', fin:'#10603a', eye:'#80ff60', glow:'rgba(40,160,106,0.65)', speed:1.4, shape:'eel',       catchable:true  },
  11: { id:11, name:'鲨鱼',     rarity:'rare',      desc:'威严流线，深海霸主',                   catchRate:0.02, size:{w:110,h:52},  tankable:true,  basePrice:90,  body:'#3a7aaa', fin:'#1a4a7a', eye:'#a0d0f0',  glow:'rgba(60,140,200,0.60)', speed:1.6, shape:'torpedo',   catchable:true  },
  18: { id:18, name:'花罗汉',   rarity:'rare',      desc:'蓝橙双色，额头饱满',                   catchRate:0.04, size:{w:105,h:72},  tankable:true,  basePrice:85,  body:'#2b7fd4', fin:'#ff6b35', eye:'#333',    glow:'rgba(43,127,212,0.6)',  speed:1.1, shape:'torpedo',   catchable:true  },
  19: { id:19, name:'红龙鱼',   rarity:'rare',      desc:'赤红鳞甲，贵气逼人',                   catchRate:0.03, size:{w:130,h:44},  tankable:true,  basePrice:120, body:'#c0392b', fin:'#922b21', eye:'#ffd700', glow:'rgba(192,57,43,0.65)',  speed:1.3, shape:'arowana',   catchable:true  },
  // ── 传说 (legendary) ── 繁育专属
  12: { id:12, name:'幻彩鱼',   rarity:'legendary', desc:'传说品种，只能通过繁育获得',           catchRate:0,    size:{w:95, h:92},  tankable:true,  basePrice:200, body:'#06d6a0', fin:'#118ab2', eye:'#ffd166', glow:'rgba(6,214,160,0.75)',  speed:1.2, shape:'disc',      catchable:false },
  20: { id:20, name:'翻车鱼',   rarity:'legendary', desc:'神秘巨圆，只能通过繁育获得',           catchRate:0,    size:{w:110,h:110}, tankable:true,  basePrice:500, body:'#4a9ad4', fin:'#c8e8ff', eye:'#0a2040', glow:'rgba(74,154,212,0.80)', speed:0.6, shape:'mola',      catchable:false },
  // ── 新增鱼种 ──
  21: { id:21, name:'金枪鱼',   rarity:'rare',      desc:'大洋高速掠食者，肉质鲜美',             catchRate:0.025, size:{w:130,h:50}, tankable:false, basePrice:110, body:'#2c4a7a', fin:'#c8d8e8', eye:'#aac8e8', glow:'rgba(44,74,122,0.65)',  speed:2.2, shape:'torpedo',  catchable:true  },
  22: { id:22, name:'蝠鲼',     rarity:'rare',      desc:'海洋中的巨型滑翔机，温柔的庞然大物',   catchRate:0.02,  size:{w:160,h:70}, tankable:false, basePrice:130, body:'#1e2e3e', fin:'#e0e0e0', eye:'#888',    glow:'rgba(30,46,62,0.7)',    speed:0.7, shape:'ray',      catchable:true  },
  23: { id:23, name:'海参',     rarity:'uncommon',  desc:'深海清道夫，药用价值极高',             catchRate:0.08,  size:{w:75,h:28},  tankable:false, basePrice:28,  body:'#6a4020', fin:'#9a6a3a', eye:'#3a2010', glow:'rgba(106,64,32,0.4)',   speed:0.3, shape:'slug',     catchable:true  },
  24: { id:24, name:'草海马',   rarity:'rare',      desc:'世界上唯一雄性生育的鱼，如海草伪装',   catchRate:0.03,  size:{w:38,h:88},  tankable:true,  basePrice:95,  body:'#5a8a2a', fin:'#8aca40', eye:'#1a1a1a', glow:'rgba(90,138,42,0.6)',   speed:0.4, shape:'seahorse', catchable:true  },
  25: { id:25, name:'鳕鱼',     rarity:'common',    desc:'功能鱼·积分鱼。叠放篓中，每10条可换5积分', catchRate:1.2, size:{w:95,h:46}, tankable:false, stackable:true, scoreConvert:true, basePrice:1, body:'#8a7a5a', fin:'#6a5a3a', eye:'#333', glow:'rgba(138,122,90,0.35)', speed:1.1, shape:'koi', catchable:true },
  26: { id:26, name:'比目鱼',   rarity:'uncommon',  desc:'两眼长在同侧，底栖伏击高手',           catchRate:0.15,  size:{w:100,h:58}, tankable:false, basePrice:22,  body:'#9a8a62', fin:'#7a6a42', eye:'#5a4a28', glow:'rgba(154,138,98,0.4)',  speed:0.8, shape:'flat',     catchable:true  },
  27: { id:27, name:'深海鮟鱇', rarity:'rare',      desc:'用生物光诱惑猎物，深渊中的渔翁',       catchRate:0.025, size:{w:88,h:82},  tankable:true,  basePrice:98,  body:'#140810', fin:'#2e1020', eye:'#00ff80', glow:'rgba(0,255,128,0.7)',   speed:0.5, shape:'disc',     catchable:true  },
  28: { id:28, name:'弓箭鱼',   rarity:'uncommon',  desc:'能用水柱射击猎物，红树林的神射手',     catchRate:0.18,  size:{w:76,h:40},  tankable:true,  basePrice:24,  body:'#c8c060', fin:'#1a1a10', eye:'#333',    glow:'rgba(200,192,96,0.45)', speed:1.5, shape:'oval',     catchable:true  },
  29: { id:29, name:'鲑鱼',     rarity:'uncommon',  desc:'洄游勇士，逆流而上完成使命',           catchRate:0.12,  size:{w:112,h:46}, tankable:false, basePrice:20,  body:'#c87858', fin:'#7a4030', eye:'#333',    glow:'rgba(200,120,88,0.45)', speed:1.4, shape:'torpedo',  catchable:true  },
  30: { id:30, name:'旗鱼',     rarity:'rare',      desc:'海中最快的鱼，背鳍如帆般高耸',         catchRate:0.022, size:{w:155,h:58}, tankable:false, basePrice:115, body:'#1a3a6a', fin:'#3a80c0', eye:'#a0c8e8', glow:'rgba(26,58,106,0.65)',  speed:2.5, shape:'arowana',  catchable:true  },
};

/* ============================================
   GENE SYSTEM  (4 loci, diploid)
   ============================================ */
const GENE_DEFS = {
  color: {
    label:'体色', short:'色',
    alleles: {
      r: { label:'赤红', hex:'#e74c3c', dom:6 },
      o: { label:'暖橙', hex:'#e67e22', dom:5 },
      y: { label:'明黄', hex:'#f1c40f', dom:4 },
      g: { label:'碧绿', hex:'#27ae60', dom:4 },
      b: { label:'深蓝', hex:'#2980b9', dom:5 },
      p: { label:'神紫', hex:'#8e44ad', dom:5 },
      s: { label:'银灰', hex:'#95a5a6', dom:2 },
      w: { label:'纯白', hex:'#ecf0f1', dom:1, recessive:true },
    }
  },
  pattern: {
    label:'花纹', short:'纹',
    alleles: {
      N: { label:'素', hex:'#636e72', dom:2 },
      K: { label:'条', hex:'#e17055', dom:5 },
      T: { label:'斑', hex:'#fdcb6e', dom:3 },
      I: { label:'虹', hex:'#a29bfe', dom:7 },
      G: { label:'渐', hex:'#74b9ff', dom:4 },
      M: { label:'黑', hex:'#2d3436', dom:1, recessive:true },
    }
  },
  fin: {
    label:'鳍型', short:'鳍',
    alleles: {
      n: { label:'标准', hex:'#81ecec', dom:3 },
      l: { label:'长鳍', hex:'#a29bfe', dom:5 },
      f: { label:'扇鳍', hex:'#fd79a8', dom:4 },
      s: { label:'短鳍', hex:'#55efc4', dom:1 },
      x: { label:'叉尾', hex:'#fdcb6e', dom:6 },
    }
  },
  glow: {
    label:'发光', short:'光',
    alleles: {
      '0': { label:'无光', hex:'#636e72', dom:2 },
      G:   { label:'生光', hex:'#00cec9', dom:1, recessive:true },
    }
  },
};

// ── 游戏时钟 ─────────────────────────────────────────────────
// 1 real second = 12 game seconds → 1 game day ≈ 2 real hours
const GAME_SPEED = 12;
function _getGameMs() { return Date.now() * GAME_SPEED; }
function getGameHour()   { return Math.floor(_getGameMs() / 3600000) % 24; }
function getGameMinute() { return Math.floor(_getGameMs() / 60000) % 60; }

function getCurrentSeason() {
  const d = Math.floor(_getGameMs() / 86400000) % 365;
  if(d < 91)  return 'spring';
  if(d < 182) return 'summer';
  if(d < 273) return 'autumn';
  return 'winter';
}
const SEASON_CONFIG = {
  spring: { name:'春', icon:'🌸', color:'#ffb7c5', intervalMult:0.60, eggMax:4, eggMin:1 },
  summer: { name:'夏', icon:'☀️',  color:'#7de8ff', intervalMult:0.85, eggMax:3, eggMin:0 },
  autumn: { name:'秋', icon:'🍂', color:'#ffb347', intervalMult:1.10, eggMax:2, eggMin:0 },
  winter: { name:'冬', icon:'❄️', color:'#c8e6ff', intervalMult:2.00, eggMax:1, eggMin:0 },
};

// ── 时段系统 ─────────────────────────────────────────────────
function getCurrentTimeOfDay() {
  const h = getGameHour();
  if(h>=5  && h<11)  return 'morning';
  if(h>=11 && h<17)  return 'noon';
  if(h>=17 && h<21)  return 'evening';
  return 'night';
}
const TIME_CONFIG = {
  morning: { name:'清晨', icon:'🌅', overlay:'rgba(255,200,80,0.07)',  starsAlpha:0,    staminaDrain:1.0, ambientTop:'rgba(255,180,60,0.12)' },
  noon:    { name:'午间', icon:'☀️',  overlay:'rgba(255,255,200,0.04)', starsAlpha:0,    staminaDrain:1.0, ambientTop:'rgba(200,230,255,0.05)' },
  evening: { name:'傍晚', icon:'🌇', overlay:'rgba(255,100,30,0.13)',  starsAlpha:0,    staminaDrain:1.4, ambientTop:'rgba(255,90,20,0.18)' },
  night:   { name:'深夜', icon:'🌙', overlay:'rgba(10,20,60,0.30)',    starsAlpha:0.55, staminaDrain:2.5, ambientTop:'rgba(20,30,80,0.35)' },
};

let _lastTimeNotified = '';
function _checkTimeTransition() {
  const tod = getCurrentTimeOfDay();
  if(tod !== _lastTimeNotified) {
    _lastTimeNotified = tod;
    const tc = TIME_CONFIG[tod];
    if(tod==='evening') setTimeout(()=>Game.notify(`${tc.icon} 傍晚了，体力消耗加快，早点收工吧`, 'info'), 50);
    if(tod==='night')   setTimeout(()=>Game.notify(`${tc.icon} 夜深了！体力恢复极慢，考虑回去睡觉 🛌`, 'warning'), 50);
    if(tod==='morning') setTimeout(()=>Game.notify(`${tc.icon} 新的一天开始了！精力充沛`, 'info'), 50);
  }
}

function _drawTimeOverlay(ctx, W, H, t) {
  const tod = getCurrentTimeOfDay();
  const tc = TIME_CONFIG[tod];
  // Ambient tint
  ctx.globalAlpha = 1;
  ctx.fillStyle = tc.overlay;
  ctx.fillRect(0, 0, W, H);
  // Top gradient (sky colour bleeds down)
  const tg = ctx.createLinearGradient(0,0,0,H*0.55);
  tg.addColorStop(0, tc.ambientTop);
  tg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle = tg; ctx.fillRect(0,0,W,H*0.55);
  // Stars at night
  if(tc.starsAlpha > 0) {
    ctx.globalAlpha = tc.starsAlpha;
    for(let i=0;i<28;i++){
      const sx=((i*137+41)%W), sy=((i*97+13)%(H*0.42));
      const r=0.6+Math.sin(t*0.7+i*1.3)*0.4;
      ctx.beginPath(); ctx.arc(sx,sy,r,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,240,0.9)'; ctx.fill();
    }
    // Moon
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(W*0.82, H*0.12, 14, 0, Math.PI*2);
    ctx.fillStyle='rgba(230,240,255,0.9)'; ctx.fill();
    ctx.beginPath(); ctx.arc(W*0.82+6, H*0.12-3, 11, 0, Math.PI*2);
    ctx.fillStyle=tc.overlay.replace(/[\d.]+\)$/,'0.32)'); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function _drawTimeBadge(ctx, W) {
  const tod = getCurrentTimeOfDay();
  const tc = TIME_CONFIG[tod];
  const label = `${tc.icon} ${tc.name}`;
  ctx.save();
  ctx.font = '11px sans-serif';
  const tw = ctx.measureText(label).width + 16;
  const x = W - tw - 8, y = 8;
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(x, y, tw, 20, 10); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#e8e8ff'; ctx.textBaseline='middle';
  ctx.fillText(label, x+8, y+10);
  ctx.restore();
}

function _resolveAllele(locus, a1, a2) {
  const defs=GENE_DEFS[locus]?.alleles; if(!defs) return a1;
  const d1=defs[a1], d2=defs[a2]; if(!d1||!d2) return a1;
  if(d1.recessive&&d2.recessive&&a1===a2) return a1; // homozygous recessive expresses
  if(d1.recessive) return a2;
  if(d2.recessive) return a1;
  return d1.dom>=d2.dom ? a1 : a2;
}

function expressGenes(genes) {
  if(!genes) return {color:'o',pattern:'N',fin:'n',glow:'0'};
  return {
    color:   _resolveAllele('color',   genes.color[0],   genes.color[1]),
    pattern: _resolveAllele('pattern', genes.pattern[0], genes.pattern[1]),
    fin:     _resolveAllele('fin',     genes.fin[0],     genes.fin[1]),
    glow:    _resolveAllele('glow',    genes.glow[0],    genes.glow[1]),
  };
}

function genesToVariant(genes) {
  if(!genes) return 'normal';
  const {color,pattern,fin,glow}=expressGenes(genes);
  if(genes.color[0]==='w'&&genes.color[1]==='w') return 'albino';
  if(genes.pattern[0]==='M'&&genes.pattern[1]==='M') return 'melanistic';
  if(genes.glow[0]==='G'&&genes.glow[1]==='G') return 'sparkle';
  if(pattern==='I') return 'iridescent';
  if(pattern==='G') return 'gradient';
  if(pattern==='K') return 'stripe';
  if(pattern==='T') return 'spot';
  if((color==='s'||color==='w')&&fin==='x') return 'skeleton';
  return 'normal';
}

function assignGenes(rarity) {
  const pools={
    color:{
      common:   'rrooyyssgg',
      uncommon: 'rroobbyygp',
      rare:     'rrbpbpwwyy',
      legendary:'ppbbrrwwwp',
    },
    pattern:{
      common:   'NNNNNKKTNN',
      uncommon: 'NNKKTGGKNT',
      rare:     'KKIIGGTMKI',
      legendary:'IIIIGMMMKI',
    },
    fin:{
      common:   'nnnnssnnnn',
      uncommon: 'nnllfnnlnn',
      rare:     'llfxxlflnx',
      legendary:'xxxllfxfxx',
    },
    glow:{
      common:   '000000000G',
      uncommon: '00000G000G',
      rare:     '00GGG0GG00',
      legendary:'GGGGGG00GG',
    },
  };
  const r=rarity||'common';
  const pick=(pool)=>{ const s=pools[pool][r]; return s[Math.floor(Math.random()*s.length)]; };
  return {
    color:   [pick('color'),   pick('color')],
    pattern: [pick('pattern'), pick('pattern')],
    fin:     [pick('fin'),     pick('fin')],
    glow:    [pick('glow'),    pick('glow')],
  };
}

function breedGenes(genesA, genesB) {
  const pick=(pair)=>pair[Math.floor(Math.random()*2)];
  return {
    color:   [pick(genesA.color),   pick(genesB.color)],
    pattern: [pick(genesA.pattern), pick(genesB.pattern)],
    fin:     [pick(genesA.fin),     pick(genesB.fin)],
    glow:    [pick(genesA.glow),    pick(genesB.glow)],
  };
}

// ── Gene chromosome canvas helpers ──────────────────────────────────────────
function _hexToRgb(hex){
  const n=parseInt((hex||'#888').replace('#',''),16);
  return [(n>>16)&0xff,(n>>8)&0xff,n&0xff];
}
function _chromRRect(ctx,x,y,w,h,r){
  if(typeof r==='number') r=[r,r,r,r];
  const[tl,tr,br,bl]=r;
  ctx.beginPath();
  ctx.moveTo(x+tl,y); ctx.lineTo(x+w-tr,y); ctx.quadraticCurveTo(x+w,y,x+w,y+tr);
  ctx.lineTo(x+w,y+h-br); ctx.quadraticCurveTo(x+w,y+h,x+w-br,y+h);
  ctx.lineTo(x+bl,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-bl);
  ctx.lineTo(x,y+tl); ctx.quadraticCurveTo(x,y,x+tl,y);
  ctx.closePath();
}

function _drawChromBand(ctx,x,y,w,h,allele,ld,isDominant,caps){
  const ad=ld.alleles[allele]||{hex:'#556677',label:allele};
  const[r,g,b]=_hexToRgb(ad.hex||'#556677');
  ctx.save();
  // clip to band shape (rounded only at chromosome caps)
  _chromRRect(ctx,x,y,w,h,caps); ctx.clip();
  if(isDominant){
    ctx.shadowColor=ad.hex; ctx.shadowBlur=10;
    ctx.fillStyle=`rgba(${r},${g},${b},0.92)`; ctx.fillRect(x,y,w,h);
    ctx.shadowBlur=0;
    const lg=ctx.createLinearGradient(x,y,x+w,y);
    lg.addColorStop(0,'rgba(255,255,255,0.28)'); lg.addColorStop(1,'rgba(0,0,0,0.06)');
    ctx.fillStyle=lg; ctx.fillRect(x,y,w,h);
  } else {
    ctx.fillStyle=`rgba(${r},${g},${b},0.13)`; ctx.fillRect(x,y,w,h);
    // diagonal hatch pattern
    ctx.strokeStyle=`rgba(${r},${g},${b},0.22)`; ctx.lineWidth=0.8;
    ctx.beginPath();
    for(let d=0;d<w+h;d+=5){
      ctx.moveTo(x+Math.max(0,d-h), y+Math.min(h,d));
      ctx.lineTo(x+Math.min(w,d),   y+Math.max(0,d-w));
    }
    ctx.stroke();
  }
  ctx.shadowBlur=0;
  ctx.fillStyle=isDominant?'rgba(255,255,255,0.92)':'rgba(255,255,255,0.20)';
  ctx.font=isDominant?'bold 10px monospace':'9px monospace';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(allele.slice(0,2),x+w/2,y+h/2);
  ctx.restore();
  // border (outside clip)
  if(!isDominant){
    ctx.save();
    ctx.strokeStyle=`rgba(${r},${g},${b},0.28)`; ctx.lineWidth=1;
    _chromRRect(ctx,x+0.5,y+0.5,w-1,h-1,caps); ctx.stroke();
    ctx.restore();
  }
}

function _renderGeneChromCanvas(canvas,genes){
  if(!canvas) return;
  const ctx=canvas.getContext('2d'), W=canvas.width, H=canvas.height;
  ctx.clearRect(0,0,W,H);
  // dark background
  ctx.fillStyle='rgba(6,12,28,0.92)'; _chromRRect(ctx,0,0,W,H,10); ctx.fill();
  if(!genes){
    ctx.fillStyle='rgba(140,180,220,0.45)'; ctx.font='11px sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('基因信息未知',W/2,H/2); return;
  }
  const LOCI=Object.entries(GENE_DEFS), n=LOCI.length;
  const CW=32, GAP=28;
  const CH=Math.round(H*0.76), CY=Math.round(H*0.10);
  const cx=Math.round(W/2);
  const xA=cx-GAP/2-CW, xB=cx+GAP/2;
  const bandH=Math.round(CH/n);
  const centY=CY+Math.round(CH/2); // centromere pinch

  for(let i=0;i<n;i++){
    const[locus,ld]=LOCI[i];
    const pair=genes[locus]||['?','?'];
    const expressed=_resolveAllele(locus,pair[0],pair[1]);
    const y=CY+i*bandH;
    const caps=[i===0?13:0, i===0?13:0, i===n-1?13:0, i===n-1?13:0];
    _drawChromBand(ctx,xA,y,CW,bandH,pair[0],ld,pair[0]===expressed,caps);
    _drawChromBand(ctx,xB,y,CW,bandH,pair[1],ld,pair[1]===expressed,caps);
    // dashed connection
    const midY=y+bandH/2;
    ctx.save();
    ctx.strokeStyle='rgba(120,180,240,0.08)'; ctx.lineWidth=1; ctx.setLineDash([2,5]);
    ctx.beginPath(); ctx.moveTo(xA+CW,midY); ctx.lineTo(xB,midY); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
    // locus short label between chromosomes
    ctx.save();
    ctx.fillStyle='rgba(160,210,255,0.55)'; ctx.font='7px monospace';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(ld.short,cx,midY); ctx.restore();
  }
  // centromere notch
  [xA,xB].forEach(x=>{
    ctx.save();
    ctx.fillStyle='rgba(6,12,28,1)';
    _chromRRect(ctx,x+5,centY-4,CW-10,8,4); ctx.fill();
    ctx.fillStyle='rgba(140,200,255,0.30)';
    ctx.beginPath(); ctx.arc(x+CW/2,centY,3,0,Math.PI*2); ctx.fill();
    ctx.restore();
  });
  // centromere bridge
  ctx.save();
  ctx.strokeStyle='rgba(140,200,255,0.20)'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.moveTo(xA+CW/2,centY); ctx.lineTo(xB+CW/2,centY); ctx.stroke();
  ctx.restore();
  // chromosome labels
  ctx.save();
  ctx.fillStyle='rgba(120,170,220,0.40)'; ctx.font='7px monospace';
  ctx.textAlign='center'; ctx.textBaseline='top';
  ctx.fillText('A',xA+CW/2,CY+CH+3); ctx.fillText('B',xB+CW/2,CY+CH+3);
  ctx.restore();
}

function _geneBarHTML(genes, compact=false) {
  if(!genes) return '';
  let html=`<div class="gene-bar${compact?' gene-bar-compact':''}">`;
  for(const [locus,pair] of Object.entries(genes)){
    const ld=GENE_DEFS[locus]; if(!ld) continue;
    const expr=_resolveAllele(locus,pair[0],pair[1]);
    // Carrier = heterozygous with at least one recessive allele
    const hasCarrier=pair.some(a=>ld.alleles[a]?.recessive) && !(pair[0]===pair[1]&&ld.alleles[pair[0]]?.recessive);
    html+=`<div class="gene-locus${hasCarrier?' gene-locus-carrier':''}" title="${ld.label}${hasCarrier?' · 携带者':''}">`;
    if(!compact) html+=`<div class="gene-locus-label">${ld.short}${hasCarrier?'<span class="carrier-mark">携</span>':''}</div>`;
    html+=`<div class="gene-chips">`;
    for(const a of pair){
      const ad=ld.alleles[a]||{label:a,hex:'#666'};
      const isExpr=(a===expr);
      const isCarrierAllele=ad.recessive&&!isExpr;
      html+=`<div class="gene-chip${isExpr?' gene-chip-active':isCarrierAllele?' gene-chip-carrier':''}" style="background:${ad.hex}" title="${ad.label}">${a}</div>`;
    }
    html+=`</div></div>`;
  }
  html+=`</div>`;
  return html;
}

function _breedLocusHTML(genesA, genesB) {
  if(!genesA||!genesB) return '';
  let html='<div class="breed-locus-grid">';
  for(const [locus,ld] of Object.entries(GENE_DEFS)){
    const [a1,a2]=genesA[locus]||['?','?'], [b1,b2]=genesB[locus]||['?','?'];
    const combos=[[a1,b1],[a1,b2],[a2,b1],[a2,b2]];
    const exprCounts={};
    for(const [ca,cb] of combos){ const e=_resolveAllele(locus,ca,cb); exprCounts[e]=(exprCounts[e]||0)+25; }
    const chip=(a,mini=false)=>{ const ad=ld.alleles[a]||{hex:'#666',label:a}; return `<span class="blg-chip${mini?' blg-chip-mini':''}" style="background:${ad.hex}" title="${ad.label}">${a}</span>`; };
    html+=`<div class="blg-row">`;
    html+=`<span class="blg-locus">${ld.short}</span>`;
    html+=`<span class="blg-parent">${chip(a1)}${chip(a2)}</span>`;
    html+=`<span class="blg-x">×</span>`;
    html+=`<span class="blg-parent">${chip(b1)}${chip(b2)}</span>`;
    html+=`<span class="blg-arrow">→</span>`;
    html+=`<span class="blg-outcomes">`;
    for(const [e,pct] of Object.entries(exprCounts)){
      const ad=ld.alleles[e]||{hex:'#666',label:e};
      html+=`<span class="blg-out" style="background:${ad.hex}" title="${ad.label}">${e}<sub>${pct}%</sub></span>`;
    }
    html+=`</span></div>`;
  }
  html+='</div>';
  return html;
}

function _breedVariantPreviewHTML(genesA, genesB) {
  if(!genesA||!genesB) return '';
  const counts={};
  for(let i=0;i<240;i++){
    const v=genesToVariant(breedGenes(genesA,genesB));
    counts[v]=(counts[v]||0)+1;
  }
  const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  let html='<div class="breed-variant-preview"><div class="bvp-title">后代花色概率</div>';
  for(const [v,cnt] of sorted){
    const pct=Math.round(cnt/240*100);
    const label=COLOR_VARIANT_LABELS[v]||v;
    html+=`<div class="bvp-row">
      <span class="variant-badge variant-${v}" style="min-width:44px;text-align:center">${label}</span>
      <div class="bvp-bar"><div class="bvp-fill" style="width:${pct}%"></div></div>
      <span class="bvp-pct">${pct}%</span>
    </div>`;
  }
  html+='</div>';
  return html;
}

function _fishAncestryHTML(fish){
  if(!fish||(!fish.parentA&&!fish.parentB)) return '';
  const gen=fish.generation||1;
  let html=`<div class="ancestry-block"><span class="ancestry-gen">第${gen}代</span>`;
  const pHTML=(p,label)=>{
    if(!p) return '';
    const def=FISH_TYPES[p.type]||{name:'?',glow:'rgba(100,100,100,0.3)'};
    const gIcon=p.gender==='F'?'♀':'♂';
    const cls=`gender-badge gender-${p.gender||'M'}`;
    return `<span class="ancestry-parent"><span class="ancestry-role">${label}</span><span class="ancestry-name">${def.name}<span class="${cls}">${gIcon}</span></span>${p.genes?_geneBarHTML(p.genes,true):''}</span>`;
  };
  html+=pHTML(fish.parentA,'父');
  html+=pHTML(fish.parentB,'母');
  html+='</div>';
  return html;
}

const WEATHER_TYPES = {
  sunny:  { name:'晴天',   icon:'☀️',  rareMult:0.6, commonMult:1.0 },
  cloudy: { name:'多云',   icon:'⛅',  rareMult:0.8, commonMult:1.0 },
  rainy:  { name:'阵雨',   icon:'🌧️', rareMult:1.0, commonMult:0.85 },
  storm:  { name:'暴风雨', icon:'⛈️', rareMult:1.3, commonMult:0.55 },
  night:  { name:'深夜',   icon:'🌙',  rareMult:1.1, commonMult:0.7 },
  fog:    { name:'浓雾',   icon:'🌫️', rareMult:1.5, commonMult:0.45 },
};
const WEATHER_SEQ = ['sunny','sunny','sunny','cloudy','cloudy','rainy','rainy','storm','night','night','fog'];
function getCurrentWeather() {
  const h=Math.floor(_getGameMs()/7200000); // changes every 2 game hours
  return WEATHER_SEQ[h%WEATHER_SEQ.length];
}

const RARITY_COLORS = { common:'#95d5b2', uncommon:'#74c0fc', rare:'#da77f2', legendary:'#ffd43b' };

const BREED_CHART = {
  // 普通鱼间
  '1-2':1, '1-3':3, '2-3':2, '13-14':15, '13-15':1, '14-15':13,
  // 稀有观赏鱼
  '4-5':5, '4-6':6, '4-7':7, '5-6':8, '5-7':7, '6-7':8,
  '13-16':17, '16-17':8, '4-16':16, '5-17':17,
  // 传说鱼路径
  '8-9':12, '8-10':12, '8-11':12, '9-10':12, '9-11':12, '10-11':12,
  '17-18':20, '18-19':20, '11-19':20, '8-19':20,
};

/* ============================================
   FISHING ZONES  (捕鱼区域)
   ============================================ */
const FISHING_ZONES = [
  { id:'river',    name:'河川',     sub:'淡水鱼的家园',           icon:'🌿', unlockScore:0,    locked:false, spawnFactor:0.8,  bgTop:'#0e2818', bgMid:'#1a5c30', fishPool:[1,13,14,15,25] },
  { id:'coastal',  name:'浅海滩涂', sub:'浅礁与珊瑚的乐园',       icon:'🏖️', unlockScore:200,  locked:false, spawnFactor:1.0,  bgTop:'#0b2e44', bgMid:'#1a6a8a', fishPool:[2,3,25,26,4] },
  { id:'mangrove', name:'红树林',   sub:'热带丛林的秘境',         icon:'🌴', unlockScore:600,  locked:false, spawnFactor:1.1,  bgTop:'#0a1808', bgMid:'#1a4a20', fishPool:[13,15,16,17,28,7] },
  { id:'ocean',    name:'开放海洋', sub:'大洋深处的猎场',         icon:'🌊', unlockScore:800,  locked:false, spawnFactor:1.45, bgTop:'#060e20', bgMid:'#0a3060', fishPool:[3,29,5,11,21,30] },
  { id:'tropical', name:'热带海域', sub:'珊瑚礁中的七彩宝藏',     icon:'🐠', unlockScore:1200, locked:false, spawnFactor:1.3,  bgTop:'#051520', bgMid:'#0a5040', fishPool:[2,6,4,18,8,24,22] },
  { id:'polar',    name:'极地冰川', sub:'冰封之下的冷水精灵',     icon:'🧊', unlockScore:1800, locked:false, spawnFactor:1.6,  bgTop:'#051525', bgMid:'#1a4060', fishPool:[25,26,29,9,19] },
  { id:'deep',     name:'深海',     sub:'黑暗深渊，顶级猎场',     icon:'🔦', unlockScore:2500, locked:false, spawnFactor:2.0,  bgTop:'#010206', bgMid:'#020818', fishPool:[10,23,27,30,22] },
];

/* Zone positions on the water map (% of 700×420 container) — non-overlapping */
const ZONE_MAP_POS = {
  river:    {x:4,  y:20, w:20, h:28},
  coastal:  {x:66, y:10, w:24, h:22},
  ocean:    {x:40, y:56, w:26, h:30},
  polar:    {x:72, y:44, w:18, h:22},
  mangrove: {x:2,  y:60, w:16, h:26},
  tropical: {x:38, y:4,  w:18, h:18},
  deep:     {x:30, y:34, w:14, h:16},
};

/* ============================================
   SHOP ITEMS  (商场)
   ============================================ */
const SHOP_ITEMS = [
  { id:'brine_shrimp',name:'丰年虾',   icon:'🦐', desc:'繁育室鱼苗饲料：每喂5次鱼苗长成幼鱼',           price:20, maxOwn:99 },
  { id:'fish_food',   name:'基础鱼粮', icon:'🍖', desc:'消耗品：投喂鱼只增加亲昵度，亲昵满的鱼不再逃跑', price:15, maxOwn:99 },
  { id:'tank_light',  name:'鱼缸灯',   icon:'💡', desc:'鱼缸容量+2（上限3个，共+6）',         price:200, maxOwn:3 },
  { id:'lucky_bait',  name:'幸运鱼饵', icon:'🪱', desc:'捕捞场鱼出现更频繁（上限3个）',       price:120, maxOwn:3 },
  { id:'rare_rod',    name:'精英鱼竿', icon:'🎣', desc:'稀有鱼出现概率+20%',                   price:500, maxOwn:1 },
  { id:'deluxe_tank', name:'豪华鱼缸', icon:'🏠', desc:'鱼缸额外容量+8（只购一次）',           price:800, maxOwn:1 },
  { id:'deco_plant',  name:'翠绿水草', icon:'🌿', desc:'鱼缸被动收益+8%（最多3株）',           price:160, maxOwn:3 },
  { id:'deco_stone',  name:'奇幻礁石', icon:'🪨', desc:'鱼缸被动收益+12%（最多2块）',          price:300, maxOwn:2 },
  { id:'deco_coral',  name:'珊瑚丛',   icon:'🪸', desc:'鱼缸被动收益+18%（最多2株）',          price:480, maxOwn:2 },
];

const SHOP_ITEMS_PEARL = [
  { id:'breed_boost',  name:'繁育催化剂', icon:'⚗️',  desc:'下次繁育时间减半（单次有效）',         price:3,  maxOwn:5 },
  { id:'lucky_gene',   name:'幸运基因液', icon:'🧬',  desc:'下次繁育突变概率×3（单次有效）',       price:5,  maxOwn:3 },
  { id:'golden_tank',  name:'黄金鱼缸',   icon:'🏆',  desc:'鱼缸容量永久+10',                       price:25, maxOwn:1 },
  { id:'skin_slot',    name:'外观皮肤',   icon:'🎨',  desc:'敬请期待',                              price:15, maxOwn:0 },
];

/* ============================================
   EXPLORATION SYSTEM  (探索等级 & 分数)
   ============================================ */
const LOGIN_REWARDS = [
  {day:1, coins:80,  pearls:0, item:null,          label:'金币 ×80'},
  {day:2, coins:0,   pearls:2, item:null,          label:'珍珠 ×2'},
  {day:3, coins:150, pearls:0, item:'lucky_bait',  label:'金币×150 + 幸运鱼饵×1'},
  {day:4, coins:0,   pearls:3, item:null,          label:'珍珠 ×3'},
  {day:5, coins:300, pearls:0, item:null,          label:'金币 ×300'},
  {day:6, coins:0,   pearls:5, item:null,          label:'珍珠 ×5'},
  {day:7, coins:500, pearls:10,item:'breed_boost', label:'金币×500 + 珍珠×10 + 催化剂 🎊'},
];

const SCORE_RARITY = { common:5, uncommon:15, rare:30, legendary:100 };
const EXPLORATION_LEVELS = [
  { level:1, name:'海岸漫步者', minScore:0    },
  { level:2, name:'业余钓手',   minScore:100  },
  { level:3, name:'海洋探索者', minScore:300  },
  { level:4, name:'深海勇者',   minScore:700  },
  { level:5, name:'传说渔夫',   minScore:1500 },
  { level:6, name:'海洋主宰',   minScore:3000 },
];
function getExplorationLevel(score) {
  let lv=EXPLORATION_LEVELS[0];
  for(const l of EXPLORATION_LEVELS){ if(score>=l.minScore) lv=l; }
  return lv;
}
function getNextLevel(score) {
  return EXPLORATION_LEVELS.find(l=>l.minScore>score)||null;
}

/* ============================================
   DAILY BOUNTY GENERATOR  (每日悬赏)
   ============================================ */
function _seededRand(seed) {
  let s=seed|0;
  return ()=>{ s=(Math.imul(s,1664525)+1013904223)|0; return (s>>>0)/4294967296; };
}
const BOUNTY_REFRESH_MS = 2.5 * 3600 * 1000;

function _getBounties(gs) {
  const now=Date.now();
  if(!gs.bounties||!gs.bounties.refreshAt||now>=gs.bounties.refreshAt){
    _refreshBounties(gs,now);
  }
  // migrate old status 'active' → 'available'
  for(const o of gs.bounties.orders) if(o.status==='active') o.status='available';
  return gs.bounties.orders;
}
function _refreshBounties(gs, now) {
  const kept=(gs.bounties?.orders||[]).filter(o=>o.status==='accepted'||o.status==='complete'||o.status==='claimed');
  const nextRefresh=now+(2+Math.random())*3600*1000;
  const rng=_seededRand(now&0x7fffffff);
  const pool=Object.values(FISH_TYPES).filter(f=>f.catchable);
  const usedIds=new Set(kept.map(o=>o.fishTypeId));
  const newOrders=[...kept];
  const need=3-newOrders.length;
  for(let i=0;i<need;i++){
    const eligible=pool.filter(f=>!usedIds.has(f.id));
    if(!eligible.length)break;
    const fish=eligible[Math.floor(rng()*eligible.length)];
    usedIds.add(fish.id);
    const count=fish.rarity==='common'?3+Math.floor(rng()*3):fish.rarity==='uncommon'?2+Math.floor(rng()*2):1;
    newOrders.push({fishTypeId:fish.id,count,reward:Math.ceil(fish.basePrice*count*(1.5+rng()*0.5)),progress:0,status:'available'});
  }
  gs.bounties={refreshAt:nextRefresh,orders:newOrders};
}

function _getFlashBounty(gs) {
  const now = Date.now();
  const period = Math.floor(now / (4*3600*1000));
  if(gs.flashBounty?.period === period && gs.flashBounty.status !== 'expired') return gs.flashBounty;
  const rng = _seededRand((period * 137 + 53) & 0x7fffffff);
  const pool = Object.values(FISH_TYPES).filter(f => f.catchable && (f.rarity==='uncommon'||f.rarity==='rare'));
  const fish = pool[Math.floor(rng() * pool.length)];
  const count = fish.rarity==='uncommon' ? 2+Math.floor(rng()*2) : 1;
  gs.flashBounty = {
    period, fishTypeId:fish.id, count,
    reward: Math.ceil(fish.basePrice * count * 5),
    pearls: fish.rarity==='rare' ? 2 : 1,
    progress: 0, status:'available',
    expiresAt: (period+1) * 4*3600*1000,
  };
  return gs.flashBounty;
}

function _getDailyAquaStock(gs) {
  const today=new Date().toDateString();
  if(gs.aquaStock?.date===today) return gs.aquaStock.items;
  const rng=_seededRand(today.split('').reduce((a,c)=>a*31+c.charCodeAt(0),17));
  const buyable=Object.values(FISH_TYPES).filter(f=>f.catchable&&f.rarity!=='legendary');
  const items=buyable.map(def=>{
    const pool=Object.entries(_CV_WEIGHTS).map(([k,v])=>({k,w:v[def.rarity]||0}));
    const total=pool.reduce((s,x)=>s+x.w,0);
    let r=rng()*total, variant='normal';
    for(const {k,w} of pool){ r-=w; if(r<=0){variant=k;break;} }
    return {fishTypeId:def.id, colorVariant:variant};
  });
  gs.aquaStock={date:today, items};
  return items;
}

function _getDailyPearlStock(gs) {
  const today=new Date().toDateString();
  if(gs.aquaStock?.pearlDate===today) return gs.aquaStock.pearlItems||[];
  const rng=_seededRand((today+'P').split('').reduce((a,c)=>a*31+c.charCodeAt(0),37));
  // 1 legendary fish + 1 rare fish with guaranteed fancy variant
  const legendaries=Object.values(FISH_TYPES).filter(f=>f.rarity==='legendary'&&f.tankable);
  const rares=Object.values(FISH_TYPES).filter(f=>f.rarity==='rare'&&f.tankable);
  const fancyVariants=['sparkle','iridescent','gradient','skeleton'];
  const lIdx=Math.floor(rng()*legendaries.length);
  const rIdx=Math.floor(rng()*rares.length);
  const vIdx=Math.floor(rng()*fancyVariants.length);
  const items=[
    {fishTypeId:legendaries[lIdx]?.id||12, colorVariant:'iridescent', pricePearl:40},
    {fishTypeId:rares[rIdx]?.id||8,         colorVariant:fancyVariants[vIdx], pricePearl:12},
  ].filter(x=>FISH_TYPES[x.fishTypeId]);
  if(!gs.aquaStock) gs.aquaStock={date:today,items:[]};
  gs.aquaStock.pearlDate=today; gs.aquaStock.pearlItems=items;
  return items;
}

const RARITY_RANK = { common:0, uncommon:1, rare:2, legendary:3 };

// Returns { label, intervalMult, mutMult, color, emoji } for two fish types
function getSpeciesCompatibility(typeA, typeB) {
  const defA=FISH_TYPES[typeA], defB=FISH_TYPES[typeB];
  if(!defA||!defB) return { label:'未知', intervalMult:1, mutMult:1, color:'#aaa', emoji:'❓' };
  const sameSpecies = typeA===typeB;
  const rarityDiff = Math.abs((RARITY_RANK[defA.rarity]||0)-(RARITY_RANK[defB.rarity]||0));
  if(sameSpecies)          return { label:'同种交配 ★★★', intervalMult:0.75, mutMult:0.8,  color:'#7de87d', emoji:'💚' };
  if(rarityDiff===0)       return { label:'同级亲和 ★★☆', intervalMult:0.90, mutMult:1.0,  color:'#7de8ff', emoji:'💙' };
  if(rarityDiff===1)       return { label:'跨级配对 ★☆☆', intervalMult:1.20, mutMult:1.5,  color:'#ffb347', emoji:'🟡' };
  return                          { label:'远缘杂交 ☆☆☆', intervalMult:1.60, mutMult:2.5,  color:'#f06a6a', emoji:'❤️' };
}

function getBreedResult(a, b, mutMult=1) {
  const key = `${Math.min(a,b)}-${Math.max(a,b)}`;
  if (BREED_CHART[key]) return BREED_CHART[key];
  const r = Math.random();
  if (r < Math.min(0.10 * mutMult, 0.80)) {
    // 突变：随机可繁育物种，稀有度越高概率越低
    const pool = Object.values(FISH_TYPES).filter(f => f.tankable);
    const wt = { common:8, uncommon:5, rare:2, legendary:1 };
    const total = pool.reduce((s,f)=>s+(wt[f.rarity]||1),0);
    let roll = Math.random()*total;
    for(const f of pool){ roll-=wt[f.rarity]||1; if(roll<=0)return f.id; }
    return pool[pool.length-1].id;
  }
  // 传说触发保留
  const ro = { common:0, uncommon:1, rare:2, legendary:3 };
  const max = Math.max(ro[FISH_TYPES[a].rarity], ro[FISH_TYPES[b].rarity]);
  if (max >= 2 && Math.random() < 0.25) return 12;
  // 随父或随母
  return r < 0.55 ? a : b;
}

/* ============================================
   FISH SHAPE LIBRARY
   10种截然不同的体型，程序绘制占位
   替换为真实图片后自动切换（见 drawFish）
   ============================================ */

// Color helpers — HSL-based to preserve saturation
function _hexToHsl(hex) {
  const n=parseInt((hex||'#888888').replace(/[^0-9a-f]/gi,'').padStart(6,'8').slice(0,6),16);
  const r=(n>>16)/255, g=((n>>8)&0xff)/255, b=(n&0xff)/255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
  let h=0, s=0, l=(max+min)/2;
  if(d>0){
    s=l>0.5?d/(2-max-min):d/(max+min);
    switch(max){case r:h=((g-b)/d+(g<b?6:0))/6;break;case g:h=((b-r)/d+2)/6;break;default:h=((r-g)/d+4)/6;}
  }
  return [h*360, s*100, l*100];
}
function _hslToRgbStr(h,s,l) {
  h/=360; s/=100; l/=100;
  if(s===0){const v=Math.round(l*255);return `rgb(${v},${v},${v})`;}
  const q=l<0.5?l*(1+s):l+s-l*s, p=2*l-q;
  const hf=(t)=>{if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p;};
  return `rgb(${Math.round(hf(h+1/3)*255)},${Math.round(hf(h)*255)},${Math.round(hf(h-1/3)*255)})`;
}
function _hexLighten(hex, amt) {
  const [h,s,l]=_hexToHsl(hex);
  return _hslToRgbStr(h, Math.min(100,s+10), Math.min(96,l+amt*0.55));
}
function _hexDarken(hex, amt) {
  const [h,s,l]=_hexToHsl(hex);
  return _hslToRgbStr(h, Math.min(100,s+5), Math.max(4,l-amt*0.55));
}
// Gentle radial gradient: subtle highlight → base color → mild shadow
function _bodyGrad(ctx, hex, cx, cy, rx, ry) {
  const [h,s,l]=_hexToHsl(hex);
  const gr=ctx.createRadialGradient(cx-rx*0.22, cy-ry*0.26, ry*0.08, cx, cy, Math.max(rx,ry)*1.05);
  gr.addColorStop(0,    _hslToRgbStr(h, Math.min(100,s+6),  Math.min(88,l+16)));
  gr.addColorStop(0.55, hex);
  gr.addColorStop(1,    _hslToRgbStr(h, Math.min(100,s+8),  Math.max(10,l-10)));
  return gr;
}

// 共用小工具
function _glow(ctx, def, t) { /* no shadow on fish body — halo drawn separately outside fish */ }
function _noglow(ctx) { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
function _eye(ctx, ex, ey, r, col) {
  ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI*2);
  ctx.fillStyle='#fff'; ctx.shadowBlur=0; ctx.fill();
  ctx.beginPath(); ctx.arc(ex+r*0.18, ey+r*0.12, r*0.6, 0, Math.PI*2);
  ctx.fillStyle=col; ctx.fill();
  ctx.beginPath(); ctx.arc(ex+r*0.38, ey-r*0.22, r*0.22, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.88)'; ctx.fill();
}

/* 1. round — 金鱼：圆润身体 + 三叶飘尾 */
function _shapeRound(ctx, def, w, h, fish) {
  const wy = fish.wobble*3.5, bw=w*0.52, bh=h*0.6;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(bw*0.04, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,bw*0.04,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, wy-bh*0.1, bw*0.15, bh*0.1, -0.4, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  // 三叶飘尾
  const tw=fish.wobble*9; ctx.fillStyle=def.fin;
  [[bh*0.5,bh*0.65],[0,0],[-bh*0.5,-bh*0.65]].forEach(([ya,yb])=>{
    ctx.globalAlpha=0.78; ctx.beginPath();
    ctx.moveTo(-bw/2+4, wy+ya*0.18);
    ctx.bezierCurveTo(-bw*0.8, tw+ya*0.5, -bw*1.12, tw+ya*0.75, -bw*1.06, tw+ya*0.5);
    ctx.bezierCurveTo(-bw*0.92, tw+ya*0.25, -bw*0.72, tw+ya*0.1, -bw/2+4, wy-ya*0.12);
    ctx.fill();
  }); ctx.globalAlpha=1;
  // 背鳍
  ctx.beginPath(); ctx.moveTo(-bw*0.12, wy-bh/2);
  ctx.bezierCurveTo(bw*0.08, wy-bh*0.95, bw*0.32, wy-bh*0.9, bw*0.3, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.3, wy-bh*0.06, h*0.09, def.eye);
}

/* 2. oval — 标准椭圆（小丑鱼、蓝唐鱼） */
function _shapeOval(ctx, def, w, h, fish) {
  const wy=fish.wobble*4, bw=w*0.62, bh=h*0.52;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-bw*0.06, wy-bh*0.1, bw*0.16, bh*0.11, -0.4, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  const tw=fish.wobble*6; ctx.fillStyle=def.fin; ctx.globalAlpha=0.85;
  ctx.beginPath(); ctx.moveTo(-bw/2, wy);
  ctx.bezierCurveTo(-bw*0.72, tw-bh*0.5, -bw*1.04, tw-bh*0.5, -bw*0.97, tw);
  ctx.bezierCurveTo(-bw*1.04, tw+bh*0.5, -bw*0.72, tw+bh*0.5, -bw/2, wy);
  ctx.fill(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.06, wy-bh/2);
  ctx.bezierCurveTo(bw*0.12, wy-bh*0.9, bw*0.32, wy-bh*0.88, bw*0.32, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.26, wy-bh*0.07, h*0.09, def.eye);
}

/* 3. flat — 鲳鱼：宽扁如圆盘，银色光泽 */
function _shapeFlat(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, bw=w*0.70, bh=h*0.38;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=def.body; ctx.fill();
  // 银色渐变光泽
  const sg=ctx.createLinearGradient(-bw/2, wy-bh/2, bw/2, wy+bh/2);
  sg.addColorStop(0,'rgba(255,255,255,0.52)'); sg.addColorStop(0.5,'rgba(255,255,255,0.08)'); sg.addColorStop(1,'rgba(255,255,255,0.28)');
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2); ctx.fillStyle=sg; ctx.fill();
  const tw=fish.wobble*4; ctx.fillStyle=def.fin; ctx.globalAlpha=0.78;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw/2, wy+s*bh*0.08);
    ctx.bezierCurveTo(-bw*0.76, tw+s*bh*0.52, -bw*0.92, tw+s*bh*0.58, -bw*0.9, tw+s*bh*0.1);
    ctx.bezierCurveTo(-bw*0.76, tw, -bw*0.62, tw, -bw/2, wy-s*bh*0.04);
    ctx.fill();
  }); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(0, wy-bh/2);
  ctx.bezierCurveTo(bw*0.12, wy-bh*0.65, bw*0.2, wy-bh*0.62, bw*0.15, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.6; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.28, wy, h*0.09, def.eye);
}

/* 4. tall — 神仙鱼：高挑菱形 + 超长拖尾丝 */
function _shapeTall(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, bw=w*0.42, bh=h*0.80;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath();
  ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh*0.42, bw*0.05, wy-bh/2, -bw*0.08, wy-bh/2);
  ctx.bezierCurveTo(-bw/2, wy-bh/2, -bw/2, wy, -bw/2, wy);
  ctx.bezierCurveTo(-bw/2, wy, -bw/2, wy+bh/2, -bw*0.08, wy+bh/2);
  ctx.bezierCurveTo(bw*0.05, wy+bh/2, bw/2, wy+bh*0.42, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(bw*0.06, wy-bh*0.14, bw*0.12, bh*0.17, 0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  // 尾巴
  const tw=fish.wobble*5; ctx.fillStyle=def.fin; ctx.globalAlpha=0.8;
  ctx.beginPath(); ctx.moveTo(-bw/2, wy);
  ctx.bezierCurveTo(-bw*0.82, tw-bh*0.22, -bw*0.97, tw-bh*0.22, -bw*0.92, tw);
  ctx.bezierCurveTo(-bw*0.97, tw+bh*0.22, -bw*0.82, tw+bh*0.22, -bw/2, wy);
  ctx.fill(); ctx.globalAlpha=1;
  // 长拖丝
  const sv=fish.wobble*10; ctx.lineWidth=2;
  [[-bw*0.04, bh/2, -bw*0.5, h*0.62],[ bw*0.1, bh/2, -bw*0.44, h*0.64]].forEach(([ox,oy,ex,ey])=>{
    ctx.beginPath(); ctx.moveTo(ox, wy+oy);
    ctx.bezierCurveTo(-bw*0.2, wy+oy+sv*2, -bw*0.38, wy+oy+sv*3, ex, wy+ey+sv*4);
    ctx.strokeStyle=def.fin; ctx.globalAlpha=0.65; ctx.stroke();
  }); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.04, wy-bh/2);
  ctx.bezierCurveTo(bw*0.06, wy-bh*0.9, bw*0.26, wy-bh*0.88, bw*0.26, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.3, wy-bh*0.14, h*0.075, def.eye);
}

/* 5. disc — 七彩神仙：近正圆 + 同心圆纹 + 大背腹鳍 */
function _shapeDisc(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, r=Math.min(w,h)*0.42;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.arc(0, wy, r, 0, Math.PI*2); ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,r,r); ctx.fill();
  // 同心圆波纹（七彩神仙特征）
  for (let i=1; i<=5; i++) {
    ctx.beginPath(); ctx.arc(0, wy, r*(0.22+i*0.14), 0, Math.PI*2);
    ctx.strokeStyle=def.fin; ctx.lineWidth=2; ctx.globalAlpha=0.22; ctx.stroke();
  } ctx.globalAlpha=1;
  ctx.beginPath(); ctx.arc(-r*0.2, wy-r*0.25, r*0.22, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  // 尾
  const tw=fish.wobble*4; ctx.fillStyle=def.fin; ctx.globalAlpha=0.8;
  ctx.beginPath(); ctx.moveTo(-r*0.86, wy-r*0.24);
  ctx.bezierCurveTo(-r*1.22, tw-r*0.42, -r*1.32, tw, -r*1.26, tw);
  ctx.bezierCurveTo(-r*1.32, tw, -r*1.22, tw+r*0.42, -r*0.86, wy+r*0.24);
  ctx.fill(); ctx.globalAlpha=1;
  // 大背鳍 & 腹鳍
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-r*0.55, wy+s*r*0.8);
    ctx.bezierCurveTo(-r*0.18, wy+s*r*1.38, r*0.42, wy+s*r*1.32, r*0.6, wy+s*r*0.8);
    ctx.lineTo(r*0.68, wy+s*r*0.74);
    ctx.arc(0, wy, r, s>0?Math.PI*0.62:-Math.PI*0.62, s>0?Math.PI*0.28:-Math.PI*0.28, s>0);
    ctx.fillStyle=def.fin; ctx.globalAlpha=0.62; ctx.fill(); ctx.globalAlpha=1;
  });
  _noglow(ctx); _eye(ctx, r*0.52, wy-r*0.18, h*0.095, def.eye);
}

/* 6. betta — 斗鱼：椭圆体 + 彩带长尾射线 */
function _shapeBetta(ctx, def, w, h, fish) {
  const wy=fish.wobble*3, bw=w*0.48, bh=h*0.46;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(bw*0.04, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, wy-bh*0.1, bw*0.14, bh*0.1, -0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  // 长尾彩带射线
  for (let ray=-3; ray<=3; ray++) {
    const spread=ray*bh*0.24, tw=fish.wobble*11;
    ctx.beginPath(); ctx.moveTo(-bw/2, wy);
    ctx.bezierCurveTo(-bw*1.0, tw+spread*0.38, -bw*1.6, tw+spread*0.7, -bw*2.1, tw+spread);
    ctx.strokeStyle=def.fin; ctx.lineWidth=1.6; ctx.globalAlpha=0.5+Math.abs(ray)*0.04; ctx.stroke();
  } ctx.globalAlpha=1;
  // 腹鳍彩带
  ctx.beginPath(); ctx.moveTo(bw*0.1, wy+bh/2);
  ctx.bezierCurveTo(-bw*0.18, wy+bh*0.82, -bw*0.68, wy+bh*0.95+fish.wobble*9, -bw*1.2, wy+bh*0.65+fish.wobble*7);
  ctx.strokeStyle=def.fin; ctx.lineWidth=5.5; ctx.globalAlpha=0.38; ctx.stroke(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.04, wy-bh/2);
  ctx.bezierCurveTo(bw*0.1, wy-bh*0.94, bw*0.3, wy-bh*0.9, bw*0.28, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.75; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.28, wy-bh*0.06, h*0.09, def.eye);
}

/* 7. butterfly — 蝴蝶鱼：圆体 + 竖条纹眼带 */
function _shapeButterfly(ctx, def, w, h, fish) {
  const wy=fish.wobble*2.5, bw=w*0.56, bh=h*0.70;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2); ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 黑色眼带（特征性竖纹）
  ctx.beginPath(); ctx.ellipse(bw*0.22, wy, bw*0.095, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  // 尾部细纹
  ctx.beginPath(); ctx.ellipse(-bw*0.22, wy, bw*0.055, bh*0.44, 0, 0, Math.PI*2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.38; ctx.fill(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.ellipse(-bw*0.06, wy-bh*0.12, bw*0.14, bh*0.1, -0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.12)'; ctx.fill();
  const tw=fish.wobble*5; ctx.fillStyle=def.fin; ctx.globalAlpha=0.78;
  ctx.beginPath(); ctx.moveTo(-bw/2, wy-bh*0.1);
  ctx.bezierCurveTo(-bw*0.82, tw-bh*0.42, -bw*1.02, tw, -bw*0.97, tw);
  ctx.bezierCurveTo(-bw*1.02, tw, -bw*0.82, tw+bh*0.42, -bw/2, wy+bh*0.1);
  ctx.fill(); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.14, wy-bh/2);
  ctx.bezierCurveTo(bw*0.06, wy-bh*0.94, bw*0.28, wy-bh*0.92, bw*0.28, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.24, wy-bh*0.08, h*0.085, def.eye);
}

/* 8. koi — 锦鲤：修长鲤鱼体 + 花斑纹 + 胡须 */
function _shapeKoi(ctx, def, w, h, fish) {
  const wy=fish.wobble*4, bw=w*0.74, bh=h*0.44;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh/2, bw*0.1, wy-bh/2, -bw*0.52, wy-bh*0.38);
  ctx.bezierCurveTo(-bw*0.74, wy-bh*0.26, -bw*0.8, wy, -bw*0.8, wy);
  ctx.bezierCurveTo(-bw*0.8, wy, -bw*0.74, wy+bh*0.26, -bw*0.52, wy+bh*0.38);
  ctx.bezierCurveTo(bw*0.1, wy+bh/2, bw/2, wy+bh/2, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 花斑纹
  [[-bw*0.08, wy-bh*0.14, bw*0.22, bh*0.22, 0.5],
   [bw*0.22, wy+bh*0.1, bw*0.15, bh*0.18, -0.3]].forEach(([ex,ey,ew,eh,ang])=>{
    ctx.beginPath(); ctx.ellipse(ex, ey, ew, eh, ang, 0, Math.PI*2);
    ctx.fillStyle=def.fin; ctx.globalAlpha=0.48; ctx.fill(); ctx.globalAlpha=1;
  });
  ctx.beginPath(); ctx.ellipse(bw*0.1, wy-bh*0.12, bw*0.2, bh*0.13, -0.2, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.08)'; ctx.fill();
  // 尾（分叉）
  const tw=fish.wobble*8; ctx.fillStyle=def.fin; ctx.globalAlpha=0.8;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw*0.8, wy);
    ctx.bezierCurveTo(-bw*0.96, tw+s*bh*0.46, -bw*1.16, tw+s*bh*0.46, -bw*1.1, tw+s*bh*0.06);
    ctx.bezierCurveTo(-bw*0.96, tw+s*bh*0.1, -bw*0.86, tw, -bw*0.8, wy); ctx.fill();
  }); ctx.globalAlpha=1;
  // 胡须（点状）
  ctx.fillStyle='rgba(200,180,150,0.85)';
  [[bw*0.44,bh*0.2],[bw*0.47,-bh*0.2]].forEach(([ox,oy])=>{
    ctx.beginPath(); ctx.arc(ox, wy+oy, 1.8, 0, Math.PI*2); ctx.fill();
  });
  ctx.beginPath(); ctx.moveTo(-bw*0.14, wy-bh/2);
  ctx.bezierCurveTo(bw*0.06, wy-bh*0.84, bw*0.36, wy-bh*0.82, bw*0.35, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.35, wy-bh*0.08, h*0.09, def.eye);
}

/* 9. eel — 海鳗：S形蛇行长体（背脊和花纹贴合切线垂线） */
function _shapeEel(ctx, def, w, h, fish) {
  _glow(ctx, def, fish.glowPulse);
  const thick=h*0.42, N=10, pts=[];
  for(let i=0;i<=N;i++){
    const t=i/N, phase=t*Math.PI*1.6+fish.wobblePhase;
    pts.push({ x:w/2-t*w, y:Math.sin(phase)*(h*0.32+t*h*0.32) });
  }
  // 每个点的切线 + 垂线方向（向"背侧"偏移用）
  const tang=pts.map((_,i)=>{
    const p=pts[Math.max(0,i-1)], n=pts[Math.min(pts.length-1,i+1)];
    const tx=n.x-p.x, ty=n.y-p.y, len=Math.sqrt(tx*tx+ty*ty)||1;
    return { px:-ty/len, py:tx/len }; // 法线，指向曲线"上方"
  });
  // 背脊偏移点
  const offset=(off)=>pts.map((p,i)=>({ x:p.x+tang[i].px*off, y:p.y+tang[i].py*off }));
  const drawCurve=(pts2)=>{
    ctx.beginPath(); ctx.moveTo(pts2[0].x,pts2[0].y);
    for(let i=1;i<pts2.length;i++){
      const mx=(pts2[i-1].x+pts2[i].x)/2, my=(pts2[i-1].y+pts2[i].y)/2;
      ctx.quadraticCurveTo(pts2[i-1].x,pts2[i-1].y,mx,my);
    }
  };
  // 身体
  drawCurve(pts);
  ctx.strokeStyle=def.body; ctx.lineWidth=thick; ctx.lineCap='round'; ctx.stroke();
  // 背脊纹（法线偏移，贴合 S 形）
  drawCurve(offset(thick*0.28));
  ctx.strokeStyle=def.fin; ctx.lineWidth=thick*0.30; ctx.globalAlpha=0.68; ctx.stroke(); ctx.globalAlpha=1;
  // 腹侧浅色纹（法线反向偏移）
  drawCurve(offset(-thick*0.22));
  ctx.strokeStyle='rgba(255,255,255,0.10)'; ctx.lineWidth=thick*0.26; ctx.stroke();
  // 光泽高光（法线偏移，较小）
  drawCurve(offset(thick*0.10));
  ctx.strokeStyle='rgba(255,255,255,0.16)'; ctx.lineWidth=thick*0.22; ctx.stroke();
  // 鳞片纹：沿脊椎每隔一段，画一个随切线角度旋转的椭圆
  ctx.save();
  for(let i=1;i<pts.length-1;i+=2){
    const p=pts[i], tg=tang[i];
    const angle=Math.atan2(tg.py, tg.px)+Math.PI/2; // 切线方向角
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(angle);
    ctx.globalAlpha=0.13; ctx.fillStyle=def.fin;
    ctx.beginPath(); ctx.ellipse(0,0,thick*0.20,thick*0.38,0,0,Math.PI*2);
    ctx.fill(); ctx.globalAlpha=1;
    ctx.restore();
  }
  ctx.restore();
  _noglow(ctx);
  _eye(ctx, pts[0].x-thick*0.12, pts[0].y-thick*0.1, thick*0.28, def.eye);
  ctx.beginPath(); ctx.arc(pts[0].x+thick*0.18, pts[0].y, thick*0.18, Math.PI*0.18, Math.PI*0.82);
  ctx.strokeStyle=def.eye; ctx.lineWidth=1.6; ctx.stroke();
}

/* 10. torpedo — 鲨鱼：流线型 + 新月尾 + 三角背鳍 */
function _shapeTorpedo(ctx, def, w, h, fish) {
  const wy=fish.wobble*3, bw=w*0.74, bh=h*0.42;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh/2, 0, wy-bh/2, -bw*0.52, wy-bh*0.28);
  ctx.bezierCurveTo(-bw*0.76, wy-bh*0.16, -bw*0.82, wy, -bw*0.82, wy);
  ctx.bezierCurveTo(-bw*0.82, wy, -bw*0.76, wy+bh*0.16, -bw*0.52, wy+bh*0.28);
  ctx.bezierCurveTo(0, wy+bh/2, bw/2, wy+bh/2, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 腹部浅色
  ctx.beginPath(); ctx.moveTo(bw*0.3, wy+bh*0.06);
  ctx.bezierCurveTo(0, wy+bh*0.5, -bw*0.4, wy+bh*0.42, -bw*0.66, wy+bh*0.2);
  ctx.bezierCurveTo(-bw*0.55, wy+bh*0.1, 0, wy+bh*0.08, bw*0.3, wy+bh*0.06);
  ctx.fillStyle='rgba(255,255,255,0.3)'; ctx.fill();
  // 新月形尾
  const tw=fish.wobble*7; ctx.fillStyle=def.fin; ctx.globalAlpha=0.86;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw*0.82, wy+s*bh*0.04);
    ctx.bezierCurveTo(-bw*0.96, tw+s*bh*0.62, -bw*1.2, tw+s*bh*0.54, -bw*1.12, tw);
    ctx.bezierCurveTo(-bw*1.06, tw-s*bh*0.1, -bw*0.9, tw, -bw*0.82, wy-s*bh*0.04);
    ctx.fill();
  }); ctx.globalAlpha=1;
  // 三角背鳍
  ctx.beginPath(); ctx.moveTo(0, wy-bh/2);
  ctx.lineTo(-bw*0.18, wy-bh*0.92); ctx.lineTo(-bw*0.36, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.86; ctx.fill(); ctx.globalAlpha=1;
  // 胸鳍
  ctx.beginPath(); ctx.moveTo(bw*0.1, wy);
  ctx.bezierCurveTo(0, wy+bh*0.36, -bw*0.2, wy+bh*0.56, -bw*0.3, wy+bh*0.46);
  ctx.bezierCurveTo(-bw*0.2, wy+bh*0.3, 0, wy+bh*0.2, bw*0.1, wy);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.33, wy-bh*0.1, h*0.09, def.eye);
}

/* 11. parrot — 血鹦鹉：圆滚身体 + 前突喙 */
function _shapeParrot(ctx, def, w, h, fish) {
  const wy=fish.wobble*2, bw=w*0.58, bh=h*0.65;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(bw*0.02, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,bw*0.02,wy,bw/2,bh/2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-bw*0.06, wy-bh*0.12, bw*0.16, bh*0.12, -0.3, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  // 小嘴（血鹦鹉特征）
  ctx.beginPath();
  ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw*0.62, wy-bh*0.05, bw*0.68, wy-bh*0.01, bw*0.66, wy+bh*0.04);
  ctx.bezierCurveTo(bw*0.62, wy+bh*0.08, bw/2, wy+bh*0.04, bw/2, wy);
  ctx.fillStyle=def.eye; ctx.globalAlpha=0.65; ctx.fill(); ctx.globalAlpha=1;
  // 圆扇形尾
  const tw=fish.wobble*5; ctx.fillStyle=def.fin; ctx.globalAlpha=0.82;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw/2, wy+s*bh*0.1);
    ctx.bezierCurveTo(-bw*0.72, tw+s*bh*0.42, -bw*0.9, tw+s*bh*0.38, -bw*0.86, tw);
    ctx.bezierCurveTo(-bw*0.9, tw-s*bh*0.1, -bw*0.72, tw, -bw/2, wy-s*bh*0.06);
    ctx.fill();
  }); ctx.globalAlpha=1;
  ctx.beginPath(); ctx.moveTo(-bw*0.08, wy-bh/2);
  ctx.bezierCurveTo(bw*0.08, wy-bh*0.9, bw*0.28, wy-bh*0.87, bw*0.26, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.26, wy-bh*0.08, h*0.09, def.eye);
}

/* 12. arowana — 红龙鱼：修长刀形体 + 大鳞片纹 */
function _shapeArowana(ctx, def, w, h, fish) {
  const wy=fish.wobble*5, bw=w*0.82, bh=h*0.28;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath();
  ctx.moveTo(bw/2, wy);
  ctx.bezierCurveTo(bw/2, wy-bh/2, bw*0.3, wy-bh/2, -bw*0.6, wy-bh*0.36);
  ctx.bezierCurveTo(-bw*0.82, wy-bh*0.2, -bw*0.88, wy, -bw*0.88, wy);
  ctx.bezierCurveTo(-bw*0.88, wy, -bw*0.82, wy+bh*0.2, -bw*0.6, wy+bh*0.36);
  ctx.bezierCurveTo(bw*0.3, wy+bh/2, bw/2, wy+bh/2, bw/2, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 大鳞片竖纹
  ctx.strokeStyle='rgba(255,200,150,0.22)'; ctx.lineWidth=1.2;
  for (let i=0; i<7; i++) {
    const sx=bw*0.34-i*(bw*0.17);
    ctx.beginPath(); ctx.moveTo(sx, wy-bh*0.38); ctx.lineTo(sx, wy+bh*0.38);
    ctx.globalAlpha=0.35; ctx.stroke();
  } ctx.globalAlpha=1;
  // 长背鳍
  ctx.beginPath(); ctx.moveTo(-bw*0.28, wy-bh/2);
  ctx.bezierCurveTo(-bw*0.08, wy-bh*0.96, bw*0.28, wy-bh*0.9, bw*0.38, wy-bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.72; ctx.fill(); ctx.globalAlpha=1;
  // 长臀鳍
  ctx.beginPath(); ctx.moveTo(-bw*0.28, wy+bh/2);
  ctx.bezierCurveTo(-bw*0.08, wy+bh*0.94, bw*0.18, wy+bh*0.88, bw*0.28, wy+bh/2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.65; ctx.fill(); ctx.globalAlpha=1;
  // 扇形尾
  const tw=fish.wobble*9; ctx.fillStyle=def.fin; ctx.globalAlpha=0.84;
  [[-1],[1]].forEach(([s])=>{
    ctx.beginPath(); ctx.moveTo(-bw*0.88, wy);
    ctx.bezierCurveTo(-bw*1.02, tw+s*bh*0.5, -bw*1.18, tw+s*bh*0.46, -bw*1.12, tw);
    ctx.bezierCurveTo(-bw*1.06, tw-s*bh*0.1, -bw*0.94, tw, -bw*0.88, wy);
    ctx.fill();
  }); ctx.globalAlpha=1;
  // 须 (龙鱼特征)
  ctx.strokeStyle='rgba(255,220,100,0.7)'; ctx.lineWidth=1.4;
  [[bh*0.12],[-bh*0.08]].forEach(([oy])=>{
    ctx.beginPath(); ctx.moveTo(bw/2, wy+oy);
    ctx.lineTo(bw*0.66, wy+oy+bh*0.06);
    ctx.globalAlpha=0.7; ctx.stroke();
  }); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.4, wy-bh*0.08, h*0.11, def.eye);
}

/* 13. mola — 翻车鱼：正圆体 + 退化小尾 + 高窄背腹鳍 */
function _shapeMola(ctx, def, w, h, fish) {
  const wy=fish.wobble*1.2, r=Math.min(w,h)*0.44;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.arc(0, wy, r, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,r,r); ctx.fill();
  // 光泽
  ctx.beginPath(); ctx.arc(-r*0.22, wy-r*0.28, r*0.25, 0, Math.PI*2);
  ctx.fillStyle='rgba(255,255,255,0.10)'; ctx.fill();
  // 皮肤纹理（弧线）
  for (let i=1; i<=4; i++) {
    ctx.beginPath();
    ctx.arc(r*0.08, wy, r*(0.28+i*0.16), -Math.PI*0.46, Math.PI*0.46);
    ctx.strokeStyle='rgba(255,255,255,0.07)'; ctx.lineWidth=2; ctx.stroke();
  }
  // 退化小尾（clavus）
  const tw=fish.wobble*3; ctx.fillStyle=def.fin; ctx.globalAlpha=0.72;
  ctx.beginPath(); ctx.moveTo(-r*0.86, wy-r*0.18);
  ctx.bezierCurveTo(-r*1.0, tw-r*0.22, -r*1.08, tw, -r*1.04, tw);
  ctx.bezierCurveTo(-r*1.08, tw, -r*1.0, tw+r*0.22, -r*0.86, wy+r*0.18);
  ctx.fill(); ctx.globalAlpha=1;
  // 高窄背鳍
  ctx.beginPath();
  ctx.moveTo(-r*0.06, wy-r*0.9);
  ctx.bezierCurveTo(-r*0.14, wy-r*1.3, r*0.14, wy-r*1.32, r*0.16, wy-r*0.9);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.78; ctx.fill(); ctx.globalAlpha=1;
  // 高窄腹鳍
  ctx.beginPath();
  ctx.moveTo(-r*0.06, wy+r*0.9);
  ctx.bezierCurveTo(-r*0.14, wy+r*1.3, r*0.14, wy+r*1.32, r*0.16, wy+r*0.9);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.75; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, r*0.5, wy-r*0.16, h*0.085, def.eye);
}

/* 13. ray — 蝠鲼：宽扁菱形双翼，细长尾 */
function _shapeRay(ctx, def, w, h, fish) {
  const wy=fish.wobble*3, bw=w*0.52, bh=h*0.5;
  _glow(ctx, def, fish.glowPulse);
  // 翼身
  ctx.beginPath();
  ctx.moveTo(bw*0.9, wy);
  ctx.bezierCurveTo(bw*0.5, wy-bh, -bw*0.7, wy-bh*0.6, -bw*0.7, wy);
  ctx.bezierCurveTo(-bw*0.7, wy+bh*0.6, bw*0.5, wy+bh, bw*0.9, wy);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 腹部浅色
  ctx.beginPath(); ctx.ellipse(0, wy, bw*0.35, bh*0.35, 0, 0, Math.PI*2);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.35; ctx.fill(); ctx.globalAlpha=1;
  // 尾
  ctx.beginPath();
  ctx.moveTo(-bw*0.7, wy-h*0.06); ctx.lineTo(-bw*1.08, wy); ctx.lineTo(-bw*0.7, wy+h*0.06);
  ctx.fillStyle=def.body; ctx.fill();
  _noglow(ctx); _eye(ctx, bw*0.55, wy-bh*0.18, h*0.07, def.eye);
}

/* 14. slug — 海参：厚实圆柱体，两端圆钝 */
function _shapeSlug(ctx, def, w, h, fish) {
  const wy=fish.wobble*1.5, bw=w*0.52, bh=h*0.55;
  _glow(ctx, def, fish.glowPulse);
  ctx.beginPath(); ctx.ellipse(0, wy, bw/2, bh/2, 0, 0, Math.PI*2);
  ctx.fillStyle=_bodyGrad(ctx,def.body,0,wy,bw/2,bh/2); ctx.fill();
  // 背部疣突
  for(let i=0;i<5;i++){
    const px=-bw*0.35+i*bw*0.17, py=wy-bh*0.42;
    ctx.beginPath(); ctx.ellipse(px, py, bw*0.05, bh*0.1, 0, 0, Math.PI*2);
    ctx.fillStyle=def.fin; ctx.globalAlpha=0.65; ctx.fill();
  }
  ctx.globalAlpha=1; _noglow(ctx);
}

/* 15. seahorse — 草海马：S形身体，垂直姿态，管状吻 */
function _shapeSeahorse(ctx, def, w, h, fish) {
  const wy=0, bw=w*0.55, bh=h*0.5, wob=fish.wobble*4;
  _glow(ctx, def, fish.glowPulse);
  // 头部
  ctx.beginPath(); ctx.ellipse(bw*0.15, -bh*0.7+wy, bw*0.38, bh*0.28, -0.3, 0, Math.PI*2);
  ctx.fillStyle=def.body; ctx.fill();
  // 吻管
  ctx.beginPath();
  ctx.moveTo(bw*0.28, -bh*0.82+wy); ctx.lineTo(bw*0.72, -bh*0.9+wy);
  ctx.lineTo(bw*0.72, -bh*0.76+wy); ctx.lineTo(bw*0.28, -bh*0.72+wy);
  ctx.fillStyle=def.body; ctx.fill();
  // 躯干
  ctx.beginPath();
  ctx.moveTo(-bw*0.28, -bh*0.3+wy);
  ctx.bezierCurveTo(-bw*0.55, bh*0.1+wy+wob, bw*0.55, bh*0.15+wy+wob, bw*0.28, bh*0.4+wy);
  ctx.bezierCurveTo(bw*0.5, bh*0.48+wy, bw*0.42, bh*0.58+wy, 0, bh*0.52+wy);
  ctx.bezierCurveTo(-bw*0.48, bh*0.46+wy, -bw*0.5, bh*0.18+wy, -bw*0.28, -bh*0.3+wy);
  ctx.fillStyle=def.body; ctx.fill();
  // 背鳍
  ctx.beginPath();
  ctx.moveTo(-bw*0.12, -bh*0.1+wy);
  ctx.bezierCurveTo(-bw*0.42, -bh*0.28+wy, -bw*0.5, -bh*0.18+wy, -bw*0.32, -bh*0.05+wy);
  ctx.fillStyle=def.fin; ctx.globalAlpha=0.7; ctx.fill(); ctx.globalAlpha=1;
  _noglow(ctx); _eye(ctx, bw*0.18, -bh*0.76+wy, h*0.055, def.eye);
}

const FISH_SHAPES = {
  round: _shapeRound, oval: _shapeOval, flat: _shapeFlat,
  tall: _shapeTall, disc: _shapeDisc, betta: _shapeBetta,
  butterfly: _shapeButterfly, koi: _shapeKoi, eel: _shapeEel, torpedo: _shapeTorpedo,
  parrot: _shapeParrot, arowana: _shapeArowana, mola: _shapeMola,
  ray: _shapeRay, slug: _shapeSlug, seahorse: _shapeSeahorse,
};

/* ============================================
   COLOR VARIANT SYSTEM  (花纹变异系统)
   ============================================ */
// 各变异在不同稀有度下的权重
const _CV_WEIGHTS = {
  normal:     { common:68, uncommon:48, rare:28, legendary:8  },
  stripe:     { common:12, uncommon:14, rare:10, legendary:8  },
  spot:       { common:10, uncommon:12, rare:10, legendary:8  },
  albino:     { common:4,  uncommon:8,  rare:10, legendary:9  },
  melanistic: { common:4,  uncommon:8,  rare:10, legendary:9  },
  gradient:   { common:1,  uncommon:5,  rare:9,  legendary:10 },
  sparkle:    { common:1,  uncommon:3,  rare:9,  legendary:12 },
  iridescent: { common:0,  uncommon:2,  rare:8,  legendary:17 },
  skeleton:   { common:0,  uncommon:0,  rare:6,  legendary:19 },
};

const COLOR_VARIANT_LABELS = {
  normal:'普通', stripe:'条纹', spot:'斑点', albino:'白化', melanistic:'黑化',
  gradient:'渐变', sparkle:'闪光', iridescent:'虹彩', skeleton:'透骨',
};

const VARIANT_DOT_COLORS = {
  normal:'#aaaaaa', stripe:'#5bc0de', spot:'#f4a261', albino:'#f0f0f0', melanistic:'#6b6b6b',
  gradient:'#c084fc', sparkle:'#ffd700', iridescent:'#06d6a0', skeleton:'#b0d8f0',
};

function getVariantsForRarity(rarity) {
  return Object.entries(_CV_WEIGHTS).filter(([,v])=>v[rarity]>0).map(([k])=>k);
}

const COLOR_VARIANT_PRICE_MULT = {
  normal:1.0, stripe:1.2, spot:1.2, albino:1.5, melanistic:1.5,
  gradient:1.7, sparkle:2.0, iridescent:2.6, skeleton:3.8,
};

function assignColorVariant(rarity) {
  const pool = Object.entries(_CV_WEIGHTS).map(([k,v])=>({k, w:v[rarity]||0}));
  const total = pool.reduce((s,x)=>s+x.w, 0);
  let r = Math.random()*total;
  for (const {k,w} of pool) { r-=w; if(r<=0) return k; }
  return 'normal';
}

// 繁育花色遗传：60%继承其中一个亲本，25%继承另一个，15%突变
function breedColorVariant(fishA, fishB, resultTypeId) {
  const vA=fishA.colorVariant||'normal', vB=fishB.colorVariant||'normal';
  const r=Math.random();
  if(r<0.45) return vA;           // inherit dominant parent
  if(r<0.70) return vB;           // inherit other parent
  if(r<0.85){                     // blend: pick rarer of the two
    const order=['normal','stripe','spot','albino','melanistic','gradient','sparkle','iridescent','skeleton'];
    return order.indexOf(vA)>order.indexOf(vB)?vA:vB;
  }
  // mutation: completely random for result fish's rarity
  const def=FISH_TYPES[resultTypeId];
  return def?assignColorVariant(def.rarity):'normal';
}

function drawColorVariantOverlay(ctx, fish, w, h) {
  const v = fish.colorVariant;
  if (!v || v==='normal') return;
  // Per-shape body ellipse [rx, ry, x-center-offset]
  const sh = fish.def.shape;
  const S = {
    round:    [w*0.26, h*0.30,  w*0.02],
    oval:     [w*0.31, h*0.26,  0     ],
    flat:     [w*0.35, h*0.19,  0     ],
    tall:     [w*0.21, h*0.40,  0     ],
    disc:     [Math.min(w,h)*0.41, Math.min(w,h)*0.41, 0],
    betta:    [w*0.24, h*0.23,  w*0.02],
    butterfly:[w*0.28, h*0.35,  0     ],
    koi:      [w*0.30, h*0.22, -w*0.08],
    eel:      [w*0.44, h*0.18,  0     ],
    torpedo:  [w*0.37, h*0.21,  0     ],
    parrot:   [w*0.29, h*0.32,  w*0.01],
    arowana:  [w*0.38, h*0.14, -w*0.10],
    mola:     [Math.min(w,h)*0.44, Math.min(w,h)*0.44, 0],
  };
  const [rx, ry, cx] = S[sh] || [w*0.29, h*0.26, 0];
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, 0, rx, ry, 0, 0, Math.PI*2); ctx.clip();
  switch(v) {
    case 'stripe':
      ctx.strokeStyle='rgba(0,0,0,0.22)'; ctx.lineWidth=ry*0.24;
      for(let x=cx-rx; x<cx+rx; x+=ry*0.44){
        ctx.beginPath(); ctx.moveTo(x,-ry); ctx.lineTo(x,ry); ctx.stroke();
      }
      break;
    case 'spot':
      [[cx,-ry*0.46,ry*0.3],[cx-rx*0.36,ry*0.28,ry*0.22],[cx+rx*0.28,ry*0.32,ry*0.18]].forEach(([sx,sy,sr])=>{
        ctx.beginPath(); ctx.arc(sx,sy,sr,0,Math.PI*2); ctx.fillStyle='rgba(0,0,0,0.2)'; ctx.fill();
      });
      break;
    case 'albino':
      ctx.fillStyle='rgba(255,230,230,0.36)';
      ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    case 'melanistic':
      ctx.fillStyle='rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    case 'gradient': {
      const gr=ctx.createLinearGradient(cx-rx,0,cx+rx,0);
      gr.addColorStop(0,'rgba(255,80,80,0.28)'); gr.addColorStop(0.5,'rgba(80,255,80,0.2)'); gr.addColorStop(1,'rgba(80,80,255,0.28)');
      ctx.fillStyle=gr; ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    }
    case 'sparkle':
      for(let i=0;i<10;i++){
        const a=(i/10)*Math.PI*2, sr=(0.3+Math.random()*0.4)*rx;
        ctx.beginPath(); ctx.arc(cx+Math.cos(a)*sr, Math.sin(a)*sr*(ry/rx), 1.4+Math.random(), 0, Math.PI*2);
        ctx.fillStyle=`rgba(255,255,180,${0.5+Math.random()*0.4})`; ctx.fill();
      }
      break;
    case 'iridescent': {
      const ir=ctx.createLinearGradient(cx-rx,-ry,cx+rx,ry);
      ir.addColorStop(0,'rgba(255,140,200,0.26)'); ir.addColorStop(0.33,'rgba(140,255,200,0.26)');
      ir.addColorStop(0.66,'rgba(140,180,255,0.26)'); ir.addColorStop(1,'rgba(255,210,140,0.26)');
      ctx.fillStyle=ir; ctx.beginPath(); ctx.ellipse(cx,0,rx,ry,0,0,Math.PI*2); ctx.fill();
      break;
    }
    case 'skeleton':
      ctx.strokeStyle='rgba(255,255,255,0.48)'; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(cx-rx*0.88,0); ctx.lineTo(cx+rx*0.88,0); ctx.stroke();
      for(let x=cx-rx*0.72; x<=cx+rx*0.72; x+=rx*0.36){
        ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,-ry*0.7); ctx.moveTo(x,0); ctx.lineTo(x,ry*0.7); ctx.stroke();
      }
      break;
  }
  ctx.restore();
}

/* ============================================
   SAVE SYSTEM
   ============================================ */
const SaveSystem = {
  KEY: 'aquaworld_saves',
  getAll() { try { return JSON.parse(localStorage.getItem(this.KEY))||{}; } catch { return {}; } },
  save(slotId, name, gs) {
    const saves = this.getAll();
    saves[slotId] = {
      name: name||`存档${slotId}`, date: new Date().toLocaleString('zh-CN'), ts: Date.now(),
      data: {
        tankFish:     gs.tankFish.map(f=>({ type:f.type, age:f.age||0, birthScale:f.birthScale, colorVariant:f.colorVariant, gender:f.gender, level:f.level||1, xp:f.xp||0, genes:f.genes||null, parentA:f.parentA||null, parentB:f.parentB||null, generation:f.generation||1, tameness:f.tameness||0 })),
        basket:       gs.basket.map(f=>({ type:f.type, age:f.age||0, birthScale:f.birthScale, colorVariant:f.colorVariant, gender:f.gender, level:f.level||1, xp:f.xp||0, genes:f.genes||null, parentA:f.parentA||null, parentB:f.parentB||null, generation:f.generation||1, tameness:f.tameness||0 })),
        collection:   gs.collection, achievements: gs.achievements,
        stats:        gs.stats, coins: gs.coins,
        dailyIncome:  gs.dailyIncome, dailyDate: gs.dailyDate,
        breedRoom: { fishA: gs.breedRoom?.fishA||null, fishB: gs.breedRoom?.fishB||null, eggs: gs.breedRoom?.eggs||[], fry: gs.breedRoom?.fry||[], lastEggTime: gs.breedRoom?.lastEggTime||0, since: gs.breedRoom?.since||0 },
        score:        gs.score, currentZone: gs.currentZone,
        inventory:    gs.inventory, bounties: gs.bounties, aquaStock: gs.aquaStock,
        unlockedZones:gs.unlockedZones,
        pearls:           gs.pearls||0,
        collectionVariants: gs.collectionVariants||{},
        completedSpecies:   gs.completedSpecies||{},
        lastLoginDate:      gs.lastLoginDate||null,
        loginStreak:        gs.loginStreak||0,
        flashBounty:        gs.flashBounty||null,
        stacks:             gs.stacks||{},
        stamina:            gs.stamina??100,
      },
    };
    localStorage.setItem(this.KEY, JSON.stringify(saves));
  },
  load(slotId)   { return this.getAll()[slotId]||null; },
  delete(slotId) { const s=this.getAll(); delete s[slotId]; localStorage.setItem(this.KEY,JSON.stringify(s)); },
};

/* ============================================
   FISH ENTITY
   ============================================ */
let _fishId = 0;
class Fish {
  constructor(type, scene='tank') {
    this.id    = ++_fishId;
    this.type  = type;
    this.def   = FISH_TYPES[type];
    this.scene = scene;
    this.age   = 0; // 在鱼缸里的秒数，影响卖价

    this.x = 200 + Math.random()*400;
    this.y = 120 + Math.random()*200;
    this.baseY = this.y;
    this.vx = (Math.random()>0.5?1:-1) * this.def.speed * 0.4; // tank speed scaled down

    this.facing      = this.vx>0?1:-1;
    this.targetFacing= this.facing;
    this.flipT       = 1;

    this.phase       = Math.random()*Math.PI*2;
    this.wobblePhase = Math.random()*Math.PI*2;
    this.wobble      = 0;
    this.glowPulse   = Math.random()*Math.PI*2;
    this.captured    = false;

    // 成长比例（视觉大小，随时间在鱼缸中增长）
    this.birthScale  = 0.45 + Math.random()*0.25; // 0.45~0.70

    // 颜色花纹变异
    this.genes = assignGenes(this.def.rarity);
    this.colorVariant = genesToVariant(this.genes);

    // 性别 (M=雄 F=雌)
    this.gender = Math.random() < 0.5 ? 'M' : 'F';
    this.level = 1;
    this.xp    = 0;
    this.parentA = null; // { type, name, gender, colorVariant, genes } — father
    this.parentB = null; // mother
    this.generation = 1; // wild=1, first bred=2, etc.
    this.tameness = 0;   // 0-100: 0=wild/flees, 100=tame/swims toward food

    // 被动收益时间戳
    const rate = INCOME_RATES[this.def.rarity];
    this.nextIncome = Date.now() + rate.interval*1000;
  }
  gainXp(amount) {
    if(this.level >= 5) return false;
    this.xp = (this.xp||0) + amount;
    if(this.xp >= FISH_XP_THRESHOLDS[this.level-1]) { this.level++; this.xp=0; return true; }
    return false;
  }
}

/* ============================================
   IMAGE LOADER
   ============================================ */
const _imgs = {};
function loadImg(src) {
  if (_imgs[src]) return _imgs[src];
  const img = new Image(); img.src = src; _imgs[src] = img; return img;
}
function preloadAll() {
  Object.values(ASSETS.fish).forEach(loadImg);
  Object.values(ASSETS.backgrounds).forEach(loadImg);
  Object.values(ASSETS.npc).forEach(loadImg);

}
function imgReady(src) { const i=_imgs[src]; return i&&i.complete&&i.naturalWidth>0; }

function _drawFishSparkles(ctx, fish, t) {
  const rv=fish.def.rarity;
  if(rv!=='rare'&&rv!=='legendary') return;
  const count=rv==='legendary'?7:rv==='rare'?5:4;
  const rad=Math.max(fish.def.size.w,fish.def.size.h)*0.62;
  const col=rv==='legendary'?'#ffd43b':rv==='rare'?'#da77f2':'#74c0fc';
  ctx.save();
  ctx.translate(fish.x, fish.y);
  for(let i=0;i<count;i++){
    const ang=t*0.5+i*Math.PI*2/count;
    const dist=rad*(0.75+0.2*Math.sin(t*1.7+i));
    const px=Math.cos(ang)*dist, py=Math.sin(ang)*dist*0.45;
    const sz=2.5+1.8*Math.abs(Math.sin(t*2.4+i*1.1));
    ctx.globalAlpha=(0.35+0.55*Math.abs(Math.sin(t*1.9+i*0.8)));
    ctx.fillStyle=col;
    ctx.beginPath();
    ctx.moveTo(px, py-sz); ctx.lineTo(px+sz*0.45, py);
    ctx.lineTo(px, py+sz); ctx.lineTo(px-sz*0.45, py);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha=1; ctx.restore();
}

/* ============================================
   DRAW FISH  (图片优先，无图则走形状库)
   ============================================ */
function _blendHex(h1, h2, t) {
  const p=s=>parseInt((s||'#888888').replace(/[^0-9a-f]/gi,'').padStart(6,'0').slice(0,6),16);
  const n1=p(h1), n2=p(h2);
  const r=Math.round(((n1>>16)*(1-t)+(n2>>16)*t));
  const g=Math.round((((n1>>8)&0xff)*(1-t)+((n2>>8)&0xff)*t));
  const b=Math.round(((n1&0xff)*(1-t)+(n2&0xff)*t));
  return `#${[r,g,b].map(c=>c.toString(16).padStart(2,'0')).join('')}`;
}
function _drawFinOverlay(ctx, def, w, h, fish, finGene) {
  const wy=fish.wobble*4, tw=fish.wobble*14;
  ctx.save();
  if(finGene==='l'){
    ctx.lineCap='round';
    [-1,1].forEach((s,i)=>{
      ctx.globalAlpha=0.38-i*0.06; ctx.strokeStyle=def.fin; ctx.lineWidth=2.4-i*0.4;
      ctx.beginPath();
      ctx.moveTo(-w*0.38, wy+s*h*0.12);
      ctx.bezierCurveTo(-w*0.58, wy+s*h*0.28+tw*0.5, -w*0.80, wy+s*h*0.42+tw*0.85, -w*0.78, wy+s*h*0.34+tw*1.05);
      ctx.stroke();
    });
  } else if(finGene==='x'){
    ctx.fillStyle=def.fin;
    [-1,1].forEach(s=>{
      ctx.globalAlpha=0.48;
      ctx.beginPath();
      ctx.moveTo(-w*0.38, wy);
      ctx.bezierCurveTo(-w*0.55, wy+s*h*0.18+tw*0.4, -w*0.72, wy+s*h*0.30+tw*0.6, -w*0.70, wy+s*h*0.26+tw*0.5);
      ctx.bezierCurveTo(-w*0.65, wy+s*h*0.14, -w*0.52, wy+s*h*0.06, -w*0.38, wy);
      ctx.fill();
    });
  } else if(finGene==='f'){
    ctx.lineCap='round'; ctx.strokeStyle=def.fin;
    for(let i=-2;i<=2;i++){
      ctx.globalAlpha=0.28-Math.abs(i)*0.04; ctx.lineWidth=2.6-Math.abs(i)*0.45;
      const spread=i*h*0.2;
      ctx.beginPath();
      ctx.moveTo(-w*0.4, wy);
      ctx.bezierCurveTo(-w*0.58, wy+spread*0.5+tw*0.3, -w*0.72, wy+spread+tw*0.55, -w*0.70, wy+spread*0.9+tw*0.5);
      ctx.stroke();
    }
  }
  ctx.globalAlpha=1; ctx.restore();
}
// Outer halo drawn BEFORE the fish — only for fish with glow gene expressed.
// The gradient starts at the fish body edge and fades outward, never overlapping the fish.
function _drawGlowHalo(ctx, fish, t) {
  const genes = fish.genes;
  if(!genes) return;
  const ph = expressGenes(genes);
  if(!ph || ph.glow === '0') return; // only glow-gene fish
  const def = fish.def;
  const bs = fish.birthScale || 0.6;
  const gs = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);
  const innerR = Math.max(def.size.w, def.size.h) * 0.48 * gs;
  const outerR = innerR * 2.0;
  const pulse = 0.55 + Math.sin(t * 1.4 + fish.id * 1.1) * 0.45;
  // Cyan-teal glow matching the gene color
  const gr = ctx.createRadialGradient(fish.x, fish.y, innerR, fish.x, fish.y, outerR);
  gr.addColorStop(0,    `rgba(0,220,200,0)`);
  gr.addColorStop(0.3,  `rgba(0,220,200,${0.22 * pulse})`);
  gr.addColorStop(1,    `rgba(0,220,200,0)`);
  ctx.save();
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(fish.x, fish.y, outerR, 0, Math.PI*2); ctx.fill();
  ctx.restore();
}
function _getGeneDef(fish) {
  const genes=fish.genes; if(!genes) return fish.def;
  const ph=expressGenes(genes);
  const ca=GENE_DEFS.color?.alleles?.[ph.color];
  if(!ca||ph.color==='o') return fish.def;
  const body=_blendHex(fish.def.body, ca.hex, 0.3);
  const fin=_blendHex(fish.def.fin, ca.hex, 0.2);
  const gr=parseInt(ca.hex.slice(1,3),16),gg=parseInt(ca.hex.slice(3,5),16),gb=parseInt(ca.hex.slice(5,7),16);
  return {...fish.def, body, fin, glow:`rgba(${gr},${gg},${gb},0.6)`};
}
function drawFish(ctx, fish, dt) {
  const def = fish.def;
  const { w, h } = def.size;

  fish.glowPulse   += dt * 1.8;
  fish.wobblePhase += dt * 3.5;
  fish.wobble       = Math.sin(fish.wobblePhase) * 0.07;

  // 转向挤压动画（避免纸片感）
  if (fish.facing !== fish.targetFacing) {
    fish.flipT += dt * 6;
    if (fish.flipT >= 1) { fish.flipT = 1; fish.facing = fish.targetFacing; }
  }

  // 成长比例
  const bs = fish.birthScale || 0.6;
  const growthScale = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);

  ctx.save();
  ctx.translate(fish.x, fish.y);

  let sx = fish.facing, sy = 1;
  if (fish.facing !== fish.targetFacing) {
    const sq = Math.sin(fish.flipT * Math.PI);
    sx = fish.facing * (1 - sq * 0.55); sy = 1 + sq * 0.22;
  }
  ctx.scale(sx * growthScale, sy * growthScale);

  const src = ASSETS.fish[`fish_${fish.type}`];
  if (imgReady(src)) {
    ctx.shadowColor = def.glow;
    ctx.translate(0, fish.wobble*h*0.35);
    ctx.drawImage(_imgs[src], -w/2, -h/2, w, h);
  } else {
    const drawFn = FISH_SHAPES[def.shape] || _shapeOval;
    const gd = _getGeneDef(fish);
    drawFn(ctx, gd, w, h, fish);
    const finG = fish.genes ? expressGenes(fish.genes).fin : 'n';
    if(finG!=='n'&&finG!=='s') _drawFinOverlay(ctx, gd, w, h, fish, finG);
  }
  drawColorVariantOverlay(ctx, fish, w, h);

  ctx.restore();
}

/* ============================================
   BREEDING SCENE  (繁育室场景)
   ============================================ */
class BreedingScene {
  constructor(canvas, gs) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.gs = gs;
    this.active = false;
    this.t = 0;
    this._fishA = null;
    this._fishB = null;
    this._eggAnim = [];
    this._fryAnims = []; // {x,y,vx,vy,facing,wobble,phase} per fry
    this._particles = [];
    this._heartTimer = 0;
  }

  _syncFish() {
    const br = this.gs.breedRoom;
    if(br.fishA && (!this._fishA || this._fishA.type !== br.fishA.type)) {
      this._fishA = this._makeFish(br.fishA, 0.28);
    }
    if(br.fishB && (!this._fishB || this._fishB.type !== br.fishB.type)) {
      this._fishB = this._makeFish(br.fishB, 0.72);
    }
    if(!br.fishA) this._fishA = null;
    if(!br.fishB) this._fishB = null;
    // Sync egg visuals
    const W = this.canvas.width, H = this.canvas.height;
    const eggs = br.eggs || [];
    while(this._eggAnim.length < eggs.length) {
      // place eggs on plant areas (left and right thirds)
      const side = this._eggAnim.length % 2 === 0 ? 0.18 : 0.82;
      this._eggAnim.push({
        x: W*(side + (Math.random()-0.5)*0.08),
        y: H*(0.55 + Math.random()*0.18),
        pulse: Math.random()*Math.PI*2,
      });
    }
    while(this._eggAnim.length > eggs.length) this._eggAnim.pop();
    // Sync fry animation state
    const fry = br.fry || [];
    while(this._fryAnims.length < fry.length) {
      this._fryAnims.push({
        x: W*(0.3 + Math.random()*0.4),
        y: H*(0.7 + Math.random()*0.15),
        vx: (Math.random()>0.5?1:-1)*(0.3+Math.random()*0.4),
        vy: (Math.random()-0.5)*0.2,
        facing: 1,
        wobble: 0,
        phase: Math.random()*Math.PI*2,
      });
    }
    while(this._fryAnims.length > fry.length) this._fryAnims.pop();
  }

  _makeFish(data, xFrac) {
    const W = this.canvas.width, H = this.canvas.height;
    const def = FISH_TYPES[data.type];
    return {
      id: 0, type: data.type, def, genes: data.genes||null,
      colorVariant: data.colorVariant||'normal', gender: data.gender||'M',
      birthScale: data.birthScale||0.7, age: Math.max(data.age||0, 3600),
      level: data.level||1, xp: data.xp||0,
      x: W*xFrac, y: H*0.45, baseY: H*0.45,
      vx: xFrac < 0.5 ? 0.7 : -0.7,
      facing: xFrac < 0.5 ? 1 : -1, targetFacing: xFrac < 0.5 ? 1 : -1,
      flipT: 1, phase: Math.random()*Math.PI*2, wobblePhase: Math.random()*Math.PI*2,
      wobble: 0, glowPulse: Math.random()*Math.PI*2,
    };
  }

  render(dt) {
    if(!this.active) return;
    this.t += dt;
    this._syncFish();
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const br = this.gs.breedRoom;

    // Update fish positions
    [this._fishA, this._fishB].forEach(f => {
      if(!f) return;
      f.x += f.vx * 40 * dt;
      f.y = f.baseY + Math.sin(f.phase + this.t*0.8) * 16;
      const mg = 52;
      if(f.x < mg) { f.x=mg; f.vx=Math.abs(f.vx); f.targetFacing=1; }
      if(f.x > W-mg) { f.x=W-mg; f.vx=-Math.abs(f.vx); f.targetFacing=-1; }
      // Gently attract toward center when both fish present
      if(br.fishA && br.fishB) {
        const pull = (W/2 - f.x) * 0.25 * dt;
        f.vx = Math.max(-1.2, Math.min(1.2, f.vx + pull));
        if(Math.abs(f.vx) > 0.06) f.targetFacing = f.vx > 0 ? 1 : -1;
      }
    });

    // Update fry positions — slow drift that pulls toward centre-bottom
    const fry = br.fry || [];
    const gatherX = W*0.5, gatherY = H*0.78;
    this._fryAnims.forEach((fa, i) => {
      const pullX = (gatherX + Math.sin(this.t*0.3+i*1.1)*W*0.14 - fa.x) * 0.4 * dt;
      const pullY = (gatherY + Math.cos(this.t*0.25+i*0.9)*H*0.05 - fa.y) * 0.6 * dt;
      fa.vx = Math.max(-0.9, Math.min(0.9, fa.vx + pullX + (Math.random()-0.5)*0.04));
      fa.vy = Math.max(-0.5, Math.min(0.5, fa.vy + pullY + (Math.random()-0.5)*0.02));
      fa.x += fa.vx * 40 * dt;
      fa.y += fa.vy * 40 * dt;
      fa.x = Math.max(W*0.08, Math.min(W*0.92, fa.x));
      fa.y = Math.max(H*0.55, Math.min(H*0.92, fa.y));
      if(Math.abs(fa.vx) > 0.05) fa.facing = fa.vx > 0 ? 1 : -1;
      fa.phase = (fa.phase||0) + dt*2.5;
      fa.wobble = Math.sin(fa.phase) * 0.3;
    });

    // Update particles
    this._particles.forEach(p => { p.x+=p.vx*dt; p.y+=p.vy*dt; p.life-=dt; });
    this._particles = this._particles.filter(p => p.life > 0);
    // Spawn floating hearts between breeding pair
    if(this._fishA && this._fishB){
      this._heartTimer = (this._heartTimer||0) + dt;
      if(this._heartTimer > 1.4){
        this._heartTimer = 0;
        const mx=(this._fishA.x+this._fishB.x)/2+(Math.random()-0.5)*28;
        const my=(this._fishA.y+this._fishB.y)/2+(Math.random()-0.5)*14;
        this._particles.push({x:mx,y:my,vx:(Math.random()-0.5)*14,vy:-(24+Math.random()*18),c:'♥',isHeart:true,r:0,life:1.4,maxLife:1.4});
      }
    }

    // Draw everything
    this._drawBg(ctx, W, H);
    this._drawPlants(ctx, W, H);
    this._drawEggs(ctx, W, H, br.eggs||[]);
    this._drawFry(ctx, W, H, br.fry||[]);
    if(this._fishA) drawFish(ctx, this._fishA, dt);
    if(this._fishB) drawFish(ctx, this._fishB, dt);
    this._drawParticles(ctx);
    this._drawOverlay(ctx, W, H, br);
  }

  _drawBg(ctx, W, H) {
    const bg = ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0, '#061a30');
    bg.addColorStop(0.38, '#1a5270');
    bg.addColorStop(0.78, '#104a68');
    bg.addColorStop(1, '#061420');
    ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);
    // Cool shimmer bands
    ctx.save(); ctx.globalAlpha = 0.042;
    for(let i=0;i<4;i++){
      const sy = ((this.t*0.18 + i*0.25) % 1)*H;
      const sg = ctx.createLinearGradient(0,sy-18,0,sy+18);
      sg.addColorStop(0,'transparent'); sg.addColorStop(0.5,'rgba(100,200,255,1)'); sg.addColorStop(1,'transparent');
      ctx.fillStyle=sg; ctx.fillRect(0,sy-18,W,36);
    }
    ctx.restore();
    // Light rays from top
    ctx.save();
    for(let i=0;i<3;i++){
      const rx=W*(0.22+i*0.28)+Math.sin(this.t*0.22+i)*10;
      const rw=i===1?38:16; const ra=i===1?0.07:0.038;
      const rg=ctx.createLinearGradient(rx,0,rx+rw*0.5,H);
      rg.addColorStop(0,`rgba(200,235,255,${ra})`); rg.addColorStop(1,'rgba(160,220,255,0)');
      ctx.fillStyle=rg;
      ctx.beginPath(); ctx.moveTo(rx-rw/2,0); ctx.lineTo(rx+rw/2,0);
      ctx.lineTo(rx+rw*1.5,H); ctx.lineTo(rx-rw*0.5,H); ctx.fill();
    }
    ctx.restore();
    // Floating bubbles
    for(let i=0;i<5;i++){
      const bx=W*(0.12+i*0.19), by=H-(((this.t*14*(1+i*0.2)+i*60))%H);
      ctx.save(); ctx.globalAlpha=0.15;
      ctx.beginPath(); ctx.arc(bx,by,1.5+i%2,0,Math.PI*2);
      ctx.strokeStyle='rgba(140,210,255,0.9)'; ctx.lineWidth=1; ctx.stroke();
      ctx.restore();
    }
    // White sandy floor
    const fg=ctx.createLinearGradient(0,H-35,0,H);
    fg.addColorStop(0,'rgba(225,218,188,0.9)'); fg.addColorStop(1,'rgba(198,188,155,1)');
    ctx.fillStyle=fg; ctx.fillRect(0,H-35,W,35);
    // Pebbles (light blue-gray)
    [[W*0.12,5],[W*0.28,3.5],[W*0.48,4],[W*0.65,3],[W*0.78,5.5],[W*0.88,4]].forEach(([px,pr])=>{
      const pg=ctx.createRadialGradient(px-pr*0.3,H-24,pr*0.1,px,H-25,pr*1.4);
      pg.addColorStop(0,'rgba(218,212,182,0.9)'); pg.addColorStop(1,'rgba(168,158,122,0.9)');
      ctx.beginPath(); ctx.ellipse(px,H-24,pr*1.5,pr,0,0,Math.PI*2);
      ctx.fillStyle=pg; ctx.fill();
    });
  }

  _drawPlants(ctx, W, H) {
    const t = this.t;
    const drawPlant = (cx, col, leaves) => {
      ctx.save();
      for(let s=0;s<leaves;s++){
        const bx = cx + (s-Math.floor(leaves/2))*13;
        const sway = Math.sin(t*0.7 + s*1.2 + cx*0.01)*8;
        const h2 = 55 + s*8;
        ctx.beginPath();
        ctx.moveTo(bx, H-35);
        ctx.bezierCurveTo(bx+sway*0.3, H-35-h2*0.4, bx+sway*0.7, H-35-h2*0.7, bx+sway, H-35-h2);
        ctx.strokeStyle = col; ctx.lineWidth = 3-s*0.3; ctx.lineCap='round'; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(bx+sway, H-35-h2, 5+s, 3, 0.4, 0, Math.PI*2);
        ctx.fillStyle=col; ctx.fill();
      }
      ctx.restore();
    };
    // Left cluster — bright aquatic green
    drawPlant(W*0.10, 'rgba(55,180,65,0.88)', 3);
    drawPlant(W*0.18, 'rgba(65,200,70,0.78)', 2);
    // Right cluster — teal-green + blue-teal
    drawPlant(W*0.82, 'rgba(48,165,100,0.88)', 3);
    drawPlant(W*0.90, 'rgba(55,140,180,0.75)', 2);
    // Coral pieces
    [[W*0.14,'rgba(210,75,55,0.65)'],[W*0.86,'rgba(180,55,140,0.65)']].forEach(([cx,col])=>{
      ctx.save(); ctx.strokeStyle=col; ctx.lineWidth=2.5; ctx.lineCap='round';
      for(let i=0;i<2;i++){
        const bx=cx+(i-0.5)*10;
        ctx.beginPath(); ctx.moveTo(bx,H-35);
        ctx.bezierCurveTo(bx-3,H-52,bx+3,H-60,bx+(i?5:-5),H-68-(i*3)); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx+(i?5:-5),H-68-(i*3),3,0,Math.PI*2); ctx.fillStyle=col; ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawEggs(ctx, W, H, eggs) {
    eggs.forEach((egg, i) => {
      const ea = this._eggAnim[i];
      if(!ea) return;
      ea.pulse += 0.04;
      const pulsScale = 1 + Math.sin(ea.pulse)*0.08;
      const progress = Math.min((Date.now()-egg.laidAt)/(egg.hatchAt-egg.laidAt), 1);
      // Egg color shifts from cream → warm as it gets close to hatching
      const r = Math.floor(200 + progress*40);
      const g = Math.floor(190 - progress*30);
      const b = Math.floor(140 - progress*60);
      ctx.save();
      ctx.translate(ea.x, ea.y);
      ctx.scale(pulsScale, pulsScale);
      // Egg shape
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI*2);
      ctx.fillStyle = `rgba(${r},${g},${b},0.92)`;
      ctx.shadowColor = `rgba(${r},${g},${b*0.5},0.6)`;
      ctx.shadowBlur = 6;
      ctx.fill();
      ctx.shadowBlur = 0;
      // Sheen
      ctx.beginPath(); ctx.ellipse(-2,-3,2.5,1.5,0.5,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,255,0.35)'; ctx.fill();
      // Progress crack lines when >80%
      if(progress > 0.8) {
        ctx.strokeStyle=`rgba(80,40,10,${(progress-0.8)*3})`;
        ctx.lineWidth=0.8;
        ctx.beginPath(); ctx.moveTo(-2,2); ctx.lineTo(1,-3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(2,0); ctx.lineTo(-1,3); ctx.stroke();
      }
      ctx.restore();
      // Hatch countdown text
      const remMs = Math.max(0, egg.hatchAt - Date.now());
      const remMin = Math.ceil(remMs/60000);
      ctx.save(); ctx.globalAlpha=0.55;
      ctx.fillStyle='#7dd8ff'; ctx.font='8px sans-serif'; ctx.textAlign='center';
      ctx.fillText(remMin>0?`${remMin}m`:'即将孵化', ea.x, ea.y+16);
      ctx.restore();
    });
  }

  _drawFry(ctx, W, H, fry) {
    if(!fry.length) return;
    fry.forEach((f, i) => {
      const fa = this._fryAnims[i]; if(!fa) return;
      const progress = Math.min((f.fedCount||0) / 5, 1);
      const sz = 4 + progress * 8;
      const gray = Math.floor(118 + progress * 62);
      const bodyCol = `rgb(${gray},${Math.min(255,gray+18)},${gray+8})`;
      const finCol  = `rgba(${gray-35},${gray-25},${gray-25},0.75)`;
      const dir = fa.facing;  // 1=right, -1=left
      const wob = fa.wobble;
      ctx.save();
      ctx.translate(fa.x, fa.y);
      ctx.scale(dir, 1);
      ctx.globalAlpha = 0.9;
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-sz, wob*sz*0.4);
      ctx.bezierCurveTo(-sz*1.7, wob*sz*0.4-sz*0.5, -sz*1.9, wob*sz*0.4, -sz*1.7, wob*sz*0.4+sz*0.5);
      ctx.fillStyle = finCol; ctx.fill();
      // Body
      ctx.beginPath(); ctx.ellipse(0, 0, sz, sz*0.5, wob*0.18, 0, Math.PI*2);
      ctx.fillStyle = bodyCol; ctx.fill();
      // Dorsal nub
      ctx.beginPath(); ctx.ellipse(sz*0.1, -sz*0.5, sz*0.25, sz*0.18, -0.3, 0, Math.PI*2);
      ctx.fillStyle = finCol; ctx.fill();
      // Eye
      if(sz > 5){
        ctx.beginPath(); ctx.arc(sz*0.55, -sz*0.06, Math.max(1, sz*0.18), 0, Math.PI*2);
        ctx.fillStyle = '#111'; ctx.fill();
        ctx.beginPath(); ctx.arc(sz*0.58, -sz*0.10, Math.max(0.4, sz*0.07), 0, Math.PI*2);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      }
      ctx.restore();
      // Growth progress dots above fry (unscaled)
      ctx.save(); ctx.globalAlpha = 0.75;
      for(let j=0; j<5; j++){
        ctx.beginPath(); ctx.arc(fa.x+(j-2)*4, fa.y-sz-7, 1.6, 0, Math.PI*2);
        ctx.fillStyle = j < (f.fedCount||0) ? '#ffd43b' : 'rgba(255,255,255,0.15)';
        ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawParticles(ctx) {
    this._particles.forEach(p => {
      const t=p.life/p.maxLife;
      ctx.save(); ctx.globalAlpha=t*0.9;
      if(p.isHeart){
        ctx.font=`bold ${10+t*4}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillStyle='#ff6b9d'; ctx.shadowColor='rgba(255,80,140,0.6)'; ctx.shadowBlur=6;
        ctx.fillText('♥', p.x, p.y);
      } else {
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawOverlay(ctx, W, H, br) {
    const season = getCurrentSeason();
    const sc = SEASON_CONFIG[season];
    // Top info bar
    if(br.fishA || br.fishB) {
      ctx.save();
      ctx.fillStyle='rgba(0,0,0,0.50)'; ctx.fillRect(0,0,W,28);
      ctx.fillStyle='#a0e4ff'; ctx.font='bold 11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      const label = br.fishA && br.fishB
        ? `${FISH_TYPES[br.fishA.type]?.name||'?'} ♥ ${FISH_TYPES[br.fishB.type]?.name||'?'}`
        : (br.fishA?`${FISH_TYPES[br.fishA.type]?.name||'?'} 在等待伴侣...`:'繁育室空置');
      ctx.fillText(label, W/2, 14);
      ctx.restore();
    }
    // Season badge (top-right)
    {
      ctx.save();
      const bw=70, bh=18, bx=W-bw-6, by=6;
      ctx.fillStyle='rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.roundRect(bx,by,bw,bh,6); ctx.fill();
      ctx.fillStyle=sc.color; ctx.font='10px sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      const rateTxt=(1/sc.intervalMult)>1?`×${(1/sc.intervalMult).toFixed(1)}`:`×${(1/sc.intervalMult).toFixed(1)}`;
      ctx.fillText(`${sc.icon} ${sc.name}  ${rateTxt}`, bx+bw/2, by+bh/2);
      ctx.restore();
    }
    // Egg count badge
    if(br.eggs && br.eggs.length > 0) {
      ctx.save();
      ctx.fillStyle='rgba(0,0,0,0.50)';
      ctx.beginPath(); ctx.roundRect(W/2-44,H-28,88,22,8); ctx.fill();
      ctx.fillStyle='#7dd8ff'; ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(`🥚 ${br.eggs.length} 枚鱼卵`, W/2, H-17);
      ctx.restore();
    }
    // Empty hint
    if(!br.fishA && !br.fishB) {
      ctx.save(); ctx.globalAlpha=0.35;
      ctx.fillStyle='#88d8ff'; ctx.font='12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('繁育室空置', W/2, H/2-10);
      ctx.fillStyle='#60b8e0'; ctx.font='10px sans-serif';
      ctx.fillText('点击菜单 🧬 送入鱼', W/2, H/2+12);
      ctx.restore();
    }
  }

  spawnHatchParticles(x, y) {
    for(let i=0;i<12;i++){
      const a=(i/12)*Math.PI*2;
      this._particles.push({x,y,vx:Math.cos(a)*(40+Math.random()*60),vy:Math.sin(a)*(40+Math.random()*60)-50,c:['#80d8ff','#4fc3f7','#b3e5fc','#a0e4ff'][i%4],r:2+Math.random()*2,life:0.8,maxLife:0.8});
    }
  }
}

/* ============================================
   TANK SCENE  (含被动收益计算)
   ============================================ */
function _drawTankDecorations(ctx, inv, W, H, t) {
  const plants=inv.deco_plant||0, stones=inv.deco_stone||0, corals=inv.deco_coral||0;
  if(!plants&&!stones&&!corals) return;
  ctx.save();
  for(let p=0;p<plants;p++){
    const bx=W*(0.12+p*0.28), by=H-12;
    const sway=Math.sin(t*0.9+p*1.4)*8;
    for(let s=0;s<3;s++){
      const sw=Math.sin(t*0.7+p+s)*6+sway;
      ctx.beginPath();
      ctx.moveTo(bx+s*8-8,by);
      ctx.bezierCurveTo(bx+s*8-8+sw*0.3,by-22,bx+s*8-4+sw*0.7,by-38,bx+s*8+sw,by-52-s*8);
      ctx.strokeStyle=`rgba(${60+s*20},${160+s*15},${60+s*10},0.75)`;
      ctx.lineWidth=3-s*0.5; ctx.lineCap='round'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bx+s*8+sw,by-52-s*8,5,3,Math.PI*0.3,0,Math.PI*2);
      ctx.fillStyle=`rgba(80,${170+s*12},70,0.65)`; ctx.fill();
    }
  }
  for(let s=0;s<stones;s++){
    const bx=W*(0.55+s*0.22), by=H-18;
    const g=ctx.createRadialGradient(bx-8,by-10,2,bx,by,30);
    g.addColorStop(0,'rgba(160,160,170,0.9)'); g.addColorStop(1,'rgba(70,75,85,0.8)');
    ctx.beginPath();
    ctx.moveTo(bx-22,by); ctx.bezierCurveTo(bx-26,by-14,bx-12,by-28,bx,by-26);
    ctx.bezierCurveTo(bx+14,by-24,bx+22,by-10,bx+20,by);
    ctx.closePath(); ctx.fillStyle=g; ctx.fill();
    ctx.strokeStyle='rgba(50,55,65,0.4)'; ctx.lineWidth=1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx-8,by-16,6,4,0.5,0,Math.PI*2);
    ctx.fillStyle='rgba(220,220,230,0.3)'; ctx.fill();
  }
  for(let c=0;c<corals;c++){
    const bx=W*(0.78+c*0.12), by=H-10;
    const drawBranch=(x,y,len,angle,depth)=>{
      if(depth<0||len<4) return;
      const sw=Math.sin(t*0.8+c+depth)*3;
      const ex=x+Math.sin(angle+sw*0.04)*len, ey=y-Math.cos(angle)*len;
      const hue=angle>0?16:340;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ex,ey);
      ctx.strokeStyle=`hsla(${hue},75%,${50+depth*8}%,0.82)`;
      ctx.lineWidth=depth+1; ctx.lineCap='round'; ctx.stroke();
      if(depth===0){
        ctx.beginPath(); ctx.arc(ex,ey,3+Math.sin(t*1.5+c)*0.8,0,Math.PI*2);
        ctx.fillStyle=`hsla(${hue},85%,75%,0.9)`; ctx.fill();
      }
      drawBranch(ex,ey,len*0.7,angle-0.45,depth-1);
      drawBranch(ex,ey,len*0.65,angle+0.5,depth-1);
    };
    drawBranch(bx,by,22,0,3);
    drawBranch(bx-6,by,18,-0.3,2);
    drawBranch(bx+6,by,18,0.3,2);
  }
  ctx.restore();
}

class TankScene {
  constructor(canvas, gs) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.gs=gs; this.t=0;
    this.bubbles=[]; this.clickBubbles=[]; this.lastBubble=0;
    this._foodParticles=[]; this._coinParticles=[]; this._levelParticles=[];
    this._bindTankClick();
    this.rays = [
      {x:canvas.width*0.44, w:58, phase:0.5, alpha:0.15},  // main beam
      ...Array.from({length:5},(_,i)=>({
        x:(i+0.5)/5*canvas.width+(Math.random()-0.5)*38,
        w:12+Math.random()*20, phase:Math.random()*Math.PI*2, alpha:0.065+Math.random()*0.04,
      }))
    ];
  }

  _spawnBubble() {
    this.bubbles.push({ x:50+Math.random()*(this.canvas.width-100), y:this.canvas.height-10,
      r:2+Math.random()*4, vy:0.6+Math.random()*0.5, drift:0.6+Math.random()*1.2, alpha:0 });
  }

  _bindTankClick(){
    const c=this.canvas;
    const getPos=e=>{
      const r=c.getBoundingClientRect();
      const cx=e.touches?e.touches[0].clientX:e.clientX;
      const cy=e.touches?e.touches[0].clientY:e.clientY;
      return {x:(cx-r.left)*(c.width/r.width), y:(cy-r.top)*(c.height/r.height)};
    };
    const onTap=e=>{
      if(e.touches) e.preventDefault();
      const {x,y}=getPos(e);
      let hit=false;
      for(const f of this.gs.tankFish){
        const dx=f.x-x, dy=f.y-y;
        if(Math.sqrt(dx*dx+dy*dy)<55){
          if((f.tameness||0)>=60){
            // tame fish: wag/surface curious bubbles, gain tiny tameness
            f.tameness=Math.min(100,f.tameness+2);
            for(let i=0;i<3;i++) this.clickBubbles.push({
              x:f.x+(Math.random()-0.5)*16, y:f.y-8+(Math.random()-0.5)*8,
              r:1+Math.random()*1.8, vy:0.6+Math.random()*0.5,
              drift:(Math.random()-0.5)*1.2, alpha:0.7, life:1,
            });
            this._levelParticles.push({x:f.x+(Math.random()-0.5)*14, y:f.y-10, label:'♥', vy:-38-Math.random()*18, life:1.2, maxLife:1.2, isLabel:true, color:'#ff6b9d'});
          } else {
            // flee
            f.vx=(dx>0?1:-1)*f.def.speed*3.5; f.fleeTimer=1.6;
            f.targetFacing=f.vx>0?1:-1; f.flipT=0;
            // burst bubbles
            for(let i=0;i<5;i++) this.clickBubbles.push({
              x:f.x+(Math.random()-0.5)*20, y:f.y+(Math.random()-0.5)*10,
              r:1.5+Math.random()*2.5, vy:0.9+Math.random()*0.8,
              drift:(Math.random()-0.5)*2, alpha:0.9, life:1,
            });
          }
          hit=true; break;
        }
      }
    };
    c.addEventListener('click', onTap);
    c.addEventListener('touchstart', onTap, {passive:false});
  }

  update(dt) {
    this.t += dt;
    if (this.t - this.lastBubble > 0.8+Math.random()*1.4) { this.lastBubble=this.t; this._spawnBubble(); }
    this.bubbles = this.bubbles.filter(b=>b.y>-20);
    for (const b of this.bubbles) { b.y-=b.vy*dt*60; b.x+=Math.sin(this.t*b.drift)*0.35; b.alpha=Math.min(1,b.alpha+dt*1.5); }

    const W=this.canvas.width, H=this.canvas.height;
    const now=Date.now(), today=new Date().toDateString();
    if (this.gs.dailyDate!==today) { this.gs.dailyDate=today; this.gs.dailyIncome=0; }
    // Stamina recovery while in tank (1 point per 3 seconds real time)
    if((this.gs.stamina??100)<100){
      this.gs.stamina=Math.min(100,(this.gs.stamina??0)+dt*(1/3));
      UIManager._updateStaminaBar(this.gs);
    }

    for (const f of this.gs.tankFish) {
      // 成长
      f.age += dt;
      // 被动收益
      if (now >= f.nextIncome && this.gs.dailyIncome < PASSIVE_DAILY_CAP) {
        const rate=INCOME_RATES[f.def.rarity];
        const _inv=this.gs.inventory;
        const decoMult=1+(_inv.deco_plant||0)*0.08+(_inv.deco_stone||0)*0.12+(_inv.deco_coral||0)*0.18;
        const earn=Math.min(Math.ceil(rate.amount*decoMult), PASSIVE_DAILY_CAP-this.gs.dailyIncome);
        this.gs.coins += earn; this.gs.dailyIncome += earn;
        f.nextIncome = now + rate.interval*1000;
        AudioManager.sfxCoin();
        Game.notify(`+${earn}🪙 来自 ${f.def.name}`, 'info');
        this._coinParticles.push({x:f.x, y:f.y-30, label:`+${earn}🪙`, life:1.8, maxLife:1.8, vy:-28});
        UIManager.updateHUD();
      }
      // 逃跑计时
      if(f.fleeTimer>0){ f.fleeTimer-=dt; if(f.fleeTimer<=0){f.fleeTimer=0; f.vx=(Math.random()>0.5?1:-1)*f.def.speed*0.4;} }
      // 游动 — 平缓速度，小幅垂直飘动
      f.phase+=dt*0.5; f.y=f.baseY+Math.sin(f.phase*0.85+f.id*0.7)*12; f.x+=f.vx*dt*24;
      // Legendary fish sparkle trail
      if(f.def.rarity==='legendary'&&Math.random()<dt*8){
        const trailColors=['#ffd43b','#ffe8a0','#ffec70','#fff0b0'];
        const tc=trailColors[Math.floor(Math.random()*trailColors.length)];
        this._levelParticles.push({x:f.x+(Math.random()-0.5)*f.def.size.w*0.4, y:f.y+(Math.random()-0.5)*f.def.size.h*0.3, label:'✦', vy:-(6+Math.random()*10), life:0.65, maxLife:0.65, isLabel:true, color:tc});
      }
      const m=75;
      if (f.x<m&&f.vx<0) { f.vx=Math.abs(f.vx); f.targetFacing=1;  f.flipT=0; }
      if (f.x>W-m&&f.vx>0) { f.vx=-Math.abs(f.vx); f.targetFacing=-1; f.flipT=0; }
      if (!f.fleeTimer&&Math.random()<dt*0.25) { f.baseY+=(Math.random()-0.5)*28; f.baseY=Math.max(65,Math.min(H-85,f.baseY)); }
    }
    // click bubble update
    this.clickBubbles=this.clickBubbles.filter(b=>b.life>0);
    for(const b of this.clickBubbles){ b.y-=b.vy*dt*60; b.x+=b.drift; b.life-=dt*1.2; b.alpha=b.life*0.9; }
    // food particle update
    this._foodParticles=this._foodParticles.filter(p=>!p.eaten&&p.alpha>0);
    for(const p of this._foodParticles){
      p.y+=p.vy*dt*60; p.x+=Math.sin(p.sway+this.t*1.4)*0.4;
      if(p.y>H-55){ p.vy=Math.max(0,p.vy-0.02); }
      // fish attraction: closest hungry fish swims toward food
      for(const f of this.gs.tankFish){
        const dx=p.x-f.x, dy=p.y-f.y, dist=Math.sqrt(dx*dx+dy*dy);
        if(dist<30&&!p.eaten){
          // eat it
          p.eaten=true;
          f.tameness=Math.min(100,(f.tameness||0)+18);
          for(let i=0;i<4;i++) this.clickBubbles.push({
            x:p.x+(Math.random()-0.5)*14, y:p.y+(Math.random()-0.5)*8,
            r:1+Math.random()*2, vy:0.8+Math.random()*0.6,
            drift:(Math.random()-0.5)*1.5, alpha:0.8, life:1,
          });
        } else if(dist<140&&!p.eaten){
          // steer toward food
          const spd=f.def.speed*2.2;
          f.vx+=(dx/dist)*spd*dt*3; f.vy=(dy/dist)*spd*dt*3;
          f.targetFacing=dx>0?1:-1; f.fleeTimer=0;
        }
      }
    }
  }

  _spawnLevelUpBurst(x, y, level){
    const colors=['#ffe066','#80ffb0','#60d0ff','#ff80c0','#c0aaff'];
    for(let i=0;i<14;i++){
      const a=(i/14)*Math.PI*2;
      const spd=50+Math.random()*70;
      this._levelParticles.push({x,y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd-40,c:colors[i%colors.length],r:2+Math.random()*2.5,life:1.1,maxLife:1.1});
    }
    this._levelParticles.push({x,y,label:`Lv.${level}!`,vy:-52,life:1.6,maxLife:1.6,isLabel:true});
  }

  render(dt) {
    const ctx=this.ctx, W=this.canvas.width, H=this.canvas.height;
    this.update(dt);
    const bgSrc=ASSETS.backgrounds.tank_bg_1;
    if (imgReady(bgSrc)) { ctx.drawImage(_imgs[bgSrc],0,0,W,H); }
    else {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#062040'); g.addColorStop(0.3,'#1a6aa0'); g.addColorStop(0.72,'#1062a0'); g.addColorStop(1,'#082840');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // caustic ripples
      ctx.globalAlpha=0.028;
      for (let i=0;i<7;i++) for (let j=0;j<4;j++) {
        ctx.beginPath(); ctx.arc((i+0.5)*W/7+Math.sin(this.t*0.6+i+j)*18,(j+0.5)*H/4+Math.cos(this.t*0.4+i)*14,22+Math.sin(this.t+i*j)*8,0,Math.PI*2);
        ctx.strokeStyle='rgba(160,230,255,0.9)'; ctx.lineWidth=1; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // white sandy floor
      const sf=ctx.createLinearGradient(0,H-48,0,H);
      sf.addColorStop(0,'rgba(228,218,182,0.88)'); sf.addColorStop(0.5,'rgba(210,198,158,1)'); sf.addColorStop(1,'rgba(188,174,132,1)');
      ctx.fillStyle=sf; ctx.fillRect(0,H-48,W,48);
      ctx.save(); ctx.globalAlpha=0.18;
      for(let i=0;i<9;i++){const sx=W*(0.04+i*0.115),sy=H-32+Math.sin(i*1.9)*5; ctx.beginPath(); ctx.ellipse(sx,sy,19+i%3*7,2.2,0,0,Math.PI*2); ctx.strokeStyle='rgba(150,133,88,0.7)'; ctx.lineWidth=1; ctx.stroke();}
      ctx.restore();
    }
    for (const ray of this.rays) {
      const rx=ray.x+Math.sin(this.t*0.28+ray.phase)*18;
      const rg=ctx.createLinearGradient(rx,0,rx+ray.w*0.4,H);
      rg.addColorStop(0,`rgba(205,238,255,${ray.alpha+Math.sin(this.t*0.5+ray.phase)*0.018})`);
      rg.addColorStop(1,'rgba(160,220,255,0)');
      ctx.fillStyle=rg; ctx.beginPath(); ctx.moveTo(rx-ray.w/2,0); ctx.lineTo(rx+ray.w/2,0);
      ctx.lineTo(rx+ray.w*1.6,H); ctx.lineTo(rx-ray.w*0.4,H); ctx.fill();
    }
    _drawTankDecorations(ctx, this.gs.inventory, W, H, this.t);
    // Animated water surface shimmer
    ctx.save(); ctx.globalAlpha=0.18;
    for(let i=0;i<3;i++){
      const wy=10+i*7+Math.sin(this.t*0.7+i*1.1)*3;
      ctx.beginPath(); ctx.moveTo(0,wy);
      for(let x=0;x<=W;x+=12) ctx.lineTo(x, wy+Math.sin(x*0.055+this.t*1.2+i)*3.5);
      ctx.strokeStyle=`rgba(200,240,255,${0.45-i*0.12})`; ctx.lineWidth=1.2+i*0.4; ctx.stroke();
    }
    ctx.restore();
    // Gene-based outer halo (only fish with glow gene, ~5% chance)
    for(const f of this.gs.tankFish){ _drawGlowHalo(ctx, f, this.t); }
    for (const f of this.gs.tankFish) { drawFish(ctx,f,dt); }
    for (const b of this.bubbles) {
      ctx.globalAlpha=b.alpha*0.65;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.strokeStyle='rgba(180,230,255,0.8)'; ctx.lineWidth=0.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x-b.r*0.3,b.y-b.r*0.3,b.r*0.22,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.fill();
      ctx.globalAlpha=1;
    }
    for(const b of this.clickBubbles){
      ctx.globalAlpha=b.alpha*0.75;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.strokeStyle='rgba(180,240,255,0.9)'; ctx.lineWidth=0.7; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x-b.r*0.3,b.y-b.r*0.35,b.r*0.2,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.6)'; ctx.fill();
      ctx.globalAlpha=1;
    }
    // Draw food pellets
    for(const p of this._foodParticles){
      if(p.eaten) continue;
      ctx.save(); ctx.globalAlpha=p.alpha*0.92;
      ctx.beginPath(); ctx.ellipse(p.x,p.y,3.5,2.2,0,0,Math.PI*2);
      ctx.fillStyle='#c8860a'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x-0.8,p.y-0.7,1.1,0.7,0,0,Math.PI*2);
      ctx.fillStyle='rgba(255,220,120,0.7)'; ctx.fill();
      ctx.restore();
    }
    // Floating coin income particles
    this._coinParticles=this._coinParticles.filter(p=>p.life>0);
    for(const p of this._coinParticles){
      p.y+=p.vy*dt; p.vy*=0.92; p.life-=dt;
      const alpha=Math.min(1, p.life/p.maxLife * 2);
      ctx.save(); ctx.globalAlpha=alpha*0.88;
      ctx.font='bold 12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillStyle='#ffd43b'; ctx.shadowColor='rgba(255,210,50,0.6)'; ctx.shadowBlur=6;
      ctx.fillText(p.label, p.x, p.y);
      ctx.restore();
    }
    // Level-up burst particles
    this._levelParticles=this._levelParticles.filter(p=>p.life>0);
    for(const p of this._levelParticles){
      p.y+=p.vy*dt; p.life-=dt;
      const t=p.life/p.maxLife;
      if(p.isLabel){
        ctx.save(); ctx.globalAlpha=Math.min(1,t*3)*0.95;
        const lc=p.color||'#ffe066';
        ctx.font='bold 13px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillStyle=lc; ctx.shadowColor=lc; ctx.shadowBlur=8;
        ctx.fillText(p.label, p.x, p.y);
        ctx.restore();
      } else {
        p.x+=p.vx*dt; p.vx*=0.94; p.vy+=60*dt;
        ctx.save(); ctx.globalAlpha=t*0.9;
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r*(0.5+t*0.5),0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.shadowColor=p.c; ctx.shadowBlur=5; ctx.fill();
        ctx.restore();
      }
    }
    if (imgReady(ASSETS.backgrounds.tank_overlay_1)) ctx.drawImage(_imgs[ASSETS.backgrounds.tank_overlay_1],0,0,W,H);
    const gr=ctx.createLinearGradient(0,0,W,0);
    gr.addColorStop(0,'rgba(255,255,255,0.05)'); gr.addColorStop(0.08,'rgba(255,255,255,0)');
    gr.addColorStop(0.92,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(255,255,255,0.05)');
    ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
    // Seasonal ambient particles (winter snow / autumn leaves at glass surface)
    const season=getCurrentSeason();
    if(season==='winter'){
      ctx.save(); ctx.globalAlpha=0.22;
      for(let i=0;i<18;i++){
        const sx=((i*113+this.t*18*(1+i%3*0.3))%W);
        const sy=((i*71+this.t*22*(1+i%2*0.2))%(H*0.92));
        ctx.beginPath(); ctx.arc(sx,sy,0.9+Math.sin(this.t*1.2+i)*0.5,0,Math.PI*2);
        ctx.fillStyle='rgba(220,240,255,0.9)'; ctx.fill();
      }
      ctx.restore();
    } else if(season==='autumn'){
      ctx.save(); ctx.globalAlpha=0.18;
      const leafCols=['rgba(210,80,30,0.85)','rgba(230,140,20,0.85)','rgba(190,60,20,0.85)','rgba(220,120,30,0.85)'];
      for(let i=0;i<8;i++){
        const lx=((i*137+this.t*14*(0.8+i%3*0.2))%W);
        const ly=((i*83+this.t*16*(0.9+i%2*0.3))%(H*0.88));
        const rot=this.t*1.4+i*0.9;
        ctx.save(); ctx.translate(lx,ly); ctx.rotate(rot);
        ctx.beginPath(); ctx.ellipse(0,0,5,3,0,0,Math.PI*2);
        ctx.fillStyle=leafCols[i%leafCols.length]; ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // Time-of-day ambient lighting
    _drawTimeOverlay(ctx, W, H, this.t);
    _checkTimeTransition();
  }
}

/* ============================================
   FISHING SCENE
   ============================================ */
class FishingScene {
  constructor(canvas, gs) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.gs=gs; this.t=0; this.active=false;
    this.charging=false; this.chargeStart=0; this.chargeX=canvas.width/2;
    this.bubbles=[]; this.wildFish=[]; this.lastSpawn=0; this.particles=[];
    this.seabed=Array.from({length:22},()=>({
      x:Math.random()*canvas.width, y:canvas.height-18-Math.random()*28,
      r:1.5+Math.random()*4, c:['#a8dadc','#457b9d','#e76f51','#95d5b2','#c77dff'][Math.floor(Math.random()*5)],
    }));
    this._bindInput();
  }

  _bindInput() {
    const c=this.canvas;
    const getX=e=>{ const r=c.getBoundingClientRect(),cx=e.touches?e.touches[0].clientX:e.clientX; return (cx-r.left)*(c.width/r.width); };
    c.addEventListener('mousedown', e=>{ if(!this.active)return; const conf=this.bubbles.find(b=>b.needsConfirm); if(conf){this._confirmCatch(conf);return;} this.charging=true; this.chargeStart=Date.now(); this.chargeX=getX(e); });
    c.addEventListener('mousemove', e=>{ if(this.charging&&this.active) this.chargeX=getX(e); });
    c.addEventListener('mouseup',   e=>{ if(this.active&&this.charging) this._launch(); });
    c.addEventListener('mouseleave',e=>{ if(this.active&&this.charging) this._launch(); });
    c.addEventListener('touchstart',e=>{ if(!this.active)return; e.preventDefault(); const conf=this.bubbles.find(b=>b.needsConfirm); if(conf){this._confirmCatch(conf);return;} this.charging=true; this.chargeStart=Date.now(); this.chargeX=getX(e); },{passive:false});
    c.addEventListener('touchmove', e=>{ if(this.charging&&this.active){e.preventDefault(); this.chargeX=getX(e);} },{passive:false});
    c.addEventListener('touchend',  e=>{ if(this.active&&this.charging){e.preventDefault(); this._launch();} },{passive:false});
  }

  _launch() {
    if((this.gs.stamina??100)<=0){
      Game.notify('体力耗尽！回鱼缸休息一下再来 😴','warning');
      this.charging=false; return;
    }
    const s=Math.min((Date.now()-this.chargeStart)/1000,3);
    const drainMult = TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain;
    const cost = Math.round(8 * drainMult);
    this.gs.stamina=Math.max(0,(this.gs.stamina??100)-cost);
    this.bubbles.push({ x:this.chargeX, y:this.canvas.height-48, r:18+s*22, vy:-(210+(1-s/3)*90), life:0, maxLife:3.5, caught:null });
    AudioManager.sfxLaunch(s/3);
    this.charging=false;
    UIManager._updateStaminaBar(this.gs);
    if((this.gs.stamina??100)<=20 && (this.gs.stamina??100)>0){
      Game.notify(`体力不足了，快回去休息 🥱 (当前时段 ${drainMult>1?'消耗×'+drainMult.toFixed(1):''})`, 'info');
    }
  }

  _spawnWild() {
    const zone=FISHING_ZONES.find(z=>z.id===(this.gs.currentZone||'river'))||FISHING_ZONES[0];
    const eligible=zone.fishPool.length
      ? zone.fishPool.map(id=>FISH_TYPES[id]).filter(f=>f&&f.catchable)
      : Object.values(FISH_TYPES).filter(f=>f.catchable);
    // Rare rod boosts rare fish catchRate
    const rareBoost=1+(this.gs.inventory?.rare_rod||0)*0.2;
    const wt=WEATHER_TYPES[getCurrentWeather()]||WEATHER_TYPES.sunny;
    const ro={common:0,uncommon:1,rare:2,legendary:3};
    const pool=eligible.map(f=>({...f, catchRate:f.catchRate*(f.rarity==='rare'||f.rarity==='legendary'?rareBoost:1)}));
    const total=pool.reduce((s,f)=>s+(f.catchRate*(ro[f.rarity]>=2?wt.rareMult:wt.commonMult)),0);
    let r=Math.random()*total, def=pool[0];
    for(const f of pool){ r-=f.catchRate*(ro[f.rarity]>=2?wt.rareMult:wt.commonMult); if(r<=0){def=f;break;} }
    // Rare fish pass through only ~25% of the time to keep them genuinely rare in the scene
    if((def.rarity==='rare'||def.rarity==='legendary') && Math.random()>0.25){
      const commons=pool.filter(f=>f.rarity==='common');
      if(commons.length) def=commons[Math.floor(Math.random()*commons.length)];
    }
    const fromRight=Math.random()>0.5, f=new Fish(def.id,'wild');
    f.x=fromRight?this.canvas.width+60:-60; f.y=70+Math.random()*(this.canvas.height-180);
    f.baseY=f.y; f.vx=(fromRight?-1:1)*def.speed*1.3; f.facing=fromRight?-1:1; f.targetFacing=f.facing;
    f.birthScale=Math.random()<0.03?0.8+Math.random()*0.2:0.35+Math.random()*0.30;
    f.age=0;
    this.wildFish.push(f);
  }

  _confirmCatch(b) {
    if(!b||!b.needsConfirm) return;
    b.needsConfirm=false; b.vy=-170;
    this._catchParticles(b.x, b.y, b.caught.def.body);
  }

  _catchParticles(x,y,color) {
    for(let i=0;i<14;i++){const a=(i/14)*Math.PI*2; this.particles.push({x,y,vx:Math.cos(a)*(55+Math.random()*90),vy:Math.sin(a)*(55+Math.random()*90)-70,c:color,r:2+Math.random()*2.5,life:0.5+Math.random()*0.4,maxLife:1,alpha:1});}
  }

  _onCatch(bubble) {
    const fish=bubble.caught;
    this.wildFish=this.wildFish.filter(f=>f!==fish);
    if(fish.def.stackable){
      if(!this.gs.stacks) this.gs.stacks={};
      this.gs.stacks[fish.type]=(this.gs.stacks[fish.type]||0)+1;
      this.gs.stats.caught++;
      Game._earnScore(fish.def.rarity);
      Game._checkBountyProgress(fish);
      AudioManager.sfxCatch();
      const cnt=this.gs.stacks[fish.type];
      Game.notify(`捕获了 ${fish.def.name} ×${cnt}`,'success');
    } else if(this.gs.basket.length<8){
      fish.scene='basket'; fish.age=0;
      this.gs.basket.push(fish);
      const isNewSpecies=!this.gs.collection[fish.type];
      const pearlReward=this.gs.addCollection(fish.type, fish.colorVariant||'normal');
      if(pearlReward>0){ this.gs.pearls=(this.gs.pearls||0)+pearlReward; Game.notify(`✨ 图鉴完成！+${pearlReward}🐚`,'achievement'); }
      this.gs.stats.caught++;
      const unlocked=this.gs.checkAchievements();
      AudioManager.sfxCatch();
      Game._earnScore(fish.def.rarity);
      Game._checkBountyProgress(fish);
      const isRare=fish.def.rarity==='rare'||fish.def.rarity==='legendary';
      const isSpecialVariant=fish.colorVariant&&fish.colorVariant!=='normal'&&fish.colorVariant!=='stripe'&&fish.colorVariant!=='spot';
      const variantLabels={albino:'⬜ 白化个体！',melanistic:'⬛ 黑化个体！',gradient:'🌈 渐变花纹！',sparkle:'✨ 闪光花纹！',iridescent:'💎 虹彩花纹！',skeleton:'💀 透骨花纹！'};
      const variantLabel=isSpecialVariant?variantLabels[fish.colorVariant]||'🎉 特殊花纹！':null;
      if(isRare||isSpecialVariant) setTimeout(()=>Game.showRareCatch(fish, variantLabel&&!isRare?variantLabel:null),150);
      else if(isNewSpecies) setTimeout(()=>Game.showRareCatch(fish,'🔍 首次发现！'),120);
      else Game.notify(`捕获了 ${fish.def.name}！`,'success');
      unlocked.forEach((a,i)=>setTimeout(()=>Game.notify(`🏆 成就：${a}`,'achievement'),600+i*400));
    } else { Game.notify('鱼篮已满！','warning'); }
    UIManager.updateHUD();
  }

  update(dt) {
    this.t+=dt;
    const _z=FISHING_ZONES.find(z=>z.id===(this.gs.currentZone||'river'))||FISHING_ZONES[0];
    const _bait=1-Math.min(this.gs.inventory?.lucky_bait||0,3)*0.15;
    if(this.t-this.lastSpawn>(2.2+Math.random()*2.8)/_z.spawnFactor*_bait&&this.wildFish.length<6){this.lastSpawn=this.t; this._spawnWild();}
    this.wildFish=this.wildFish.filter(f=>f.captured||(f.x>-160&&f.x<this.canvas.width+160));
    for(const f of this.wildFish){if(f.captured)continue; f.phase+=dt; f.y=f.baseY+Math.sin(f.phase*1.1+f.id)*14; f.x+=f.vx*dt*60;}
    const done=[];
    for(const b of this.bubbles){
      b.life+=dt;
      if(b.caught){
        if(b.needsConfirm){
          b.escapeTimer-=dt; b.vy=Math.max(b.vy*0.88,-18);
          b.y+=b.vy*dt;
          if(b.escapeTimer<=0){
            const ef=b.caught;
            ef.captured=false; ef.vx=(Math.random()>0.5?1:-1)*ef.def.speed*2.8; ef.fleeTimer=1.8;
            // escape splash burst
            this._catchParticles(b.x, b.y, ef.def.body);
            for(let i=0;i<6;i++) this.particles.push({x:b.x+(Math.random()-0.5)*b.r,y:b.y+(Math.random()-0.5)*b.r,vx:(Math.random()-0.5)*80,vy:-60-Math.random()*60,c:'rgba(180,240,255,0.9)',r:1.5+Math.random()*2,life:0.5,maxLife:0.5,alpha:1});
            b.caught=null; b.needsConfirm=false;
            Game.notify('鱼挣脱了！','warning'); AudioManager.sfxPop(); done.push(b);
          }
        } else { b.y+=b.vy*dt; b.vy=Math.max(b.vy-15*dt,-160); if(b.y<-b.r*2){this._onCatch(b);done.push(b);} }
      } else {
        b.y+=b.vy*dt; b.vy=Math.min(b.vy+25*dt,0);
        for(const f of this.wildFish){
          if(f.captured)continue;
          const dx=f.x-b.x,dy=f.y-b.y;
          if(Math.sqrt(dx*dx+dy*dy)<b.r+f.def.size.w*0.28){
            f.captured=true; b.caught=f; b.vy=-130; this._catchParticles(f.x,f.y,f.def.body);
            const rr=f.def.rarity;
            if(rr==='rare')     { b.needsConfirm=true; b.escapeTimer=1.1; }
            else if(rr==='uncommon') { b.needsConfirm=true; b.escapeTimer=1.8; }
            break;
          }
        }
        if(b.y<-b.r*2||b.life>b.maxLife){AudioManager.sfxPop(); done.push(b);}
      }
    }
    this.bubbles=this.bubbles.filter(b=>!done.includes(b));
    this.particles=this.particles.filter(p=>p.life>0);
    for(const p of this.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=95*dt;p.life-=dt;p.alpha=p.life/p.maxLife;}
  }

  _drawBubble(ctx,b) {
    ctx.save(); ctx.translate(b.x,b.y);
    if(b.caught){
      const f=b.caught, gd=_getGeneDef(f);
      const scale=Math.min(b.r*1.4/f.def.size.w,b.r*1.4/f.def.size.h);
      ctx.save(); ctx.scale(scale*f.facing,scale);
      (FISH_SHAPES[f.def.shape]||_shapeOval)(ctx,gd,f.def.size.w,f.def.size.h,f);
      drawColorVariantOverlay(ctx,f,f.def.size.w,f.def.size.h);
      ctx.restore();
    }
    const bg=ctx.createRadialGradient(-b.r*0.3,-b.r*0.3,b.r*0.1,0,0,b.r);
    bg.addColorStop(0,'rgba(210,240,255,0.22)'); bg.addColorStop(0.5,'rgba(140,210,255,0.08)'); bg.addColorStop(1,'rgba(90,170,255,0.04)');
    ctx.fillStyle=bg; ctx.beginPath(); ctx.arc(0,0,b.r,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='rgba(170,225,255,0.65)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(0,0,b.r,0,Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-b.r*0.36,-b.r*0.36,b.r*0.18,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.35)'; ctx.fill();
    if(b.needsConfirm&&b.escapeTimer!=null){
      const maxT=b.caught?.def.rarity==='rare'?1.1:1.8;
      const frac=Math.max(0,b.escapeTimer/maxT);
      const col=frac>0.45?'#ffd43b':'#ff4d4d';
      ctx.beginPath(); ctx.arc(0,0,b.r+5,-Math.PI/2,-Math.PI/2+Math.PI*2*frac); ctx.strokeStyle=col; ctx.lineWidth=3.5; ctx.stroke();
      ctx.font=`bold ${b.r*0.38}px sans-serif`; ctx.textAlign='center'; ctx.fillStyle=col;
      ctx.shadowColor=col; ctx.shadowBlur=8;
      ctx.fillText('点击!',0,b.r+18); ctx.shadowBlur=0;
    }
    ctx.restore();
  }

  _drawZoneBg(ctx, zone, W, H) {
    const t=this.t;
    if(zone.id==='river') {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#081408'); g.addColorStop(0.45,'#0e3018'); g.addColorStop(1,'#051008');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // Dappled light rays
      ctx.globalAlpha=0.045;
      for(let i=0;i<7;i++){
        const x=W*(0.08+i*0.14)+Math.sin(t*0.28+i)*22;
        ctx.beginPath(); ctx.moveTo(x-8,0); ctx.lineTo(x+20,H*0.72); ctx.lineTo(x-4,H*0.72); ctx.closePath();
        ctx.fillStyle='#90dd70'; ctx.fill();
      }
      ctx.globalAlpha=1;
      // Reeds on both sides
      for(let i=0;i<6;i++){
        const side=i<3;
        const rx=(side?i*36+12:W-(i-3)*38-18)+Math.sin(t*0.4+i)*2;
        const ry=H-22;
        ctx.strokeStyle='#4a7a2a'; ctx.lineWidth=3.5; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(rx,H); ctx.bezierCurveTo(rx+Math.sin(t*0.5+i)*8,H-40,rx+Math.sin(t*0.5+i)*6,H-70,rx+Math.sin(t*0.5+i)*4,ry-88); ctx.stroke();
        ctx.fillStyle='#7a4a22';
        ctx.beginPath(); ctx.ellipse(rx+Math.sin(t*0.5+i)*4,ry-100,5,20,0.1,0,Math.PI*2); ctx.fill();
      }
      // Lily pads
      for(let i=0;i<3;i++){
        const lx=80+i*220+Math.sin(t*0.2+i)*10, ly=H-55+Math.sin(t*0.3+i*1.4)*4;
        ctx.globalAlpha=0.6; ctx.fillStyle='#2d7a1a';
        ctx.beginPath(); ctx.arc(lx,ly,18+i*4,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx,ly); ctx.arc(lx,ly,18+i*4,0,-0.8,true); ctx.fillStyle='#1a5010'; ctx.fill();
      }
      ctx.globalAlpha=1;
      // Muddy seabed
      const fg=ctx.createLinearGradient(0,H-52,0,H);
      fg.addColorStop(0,'#1e3c0a'); fg.addColorStop(1,'#0a1806');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.moveTo(0,H-42);
      for(let x=0;x<=W;x+=22) ctx.lineTo(x,H-42+Math.sin(x*0.065+t*0.15)*8);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
    }
    else if(zone.id==='coastal') {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#061828'); g.addColorStop(0.5,'#0d3d58'); g.addColorStop(1,'#185858');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // Caustic light blobs
      ctx.globalAlpha=0.07;
      for(let i=0;i<12;i++){
        const cx=((i*113+t*15)%W), cy=25+((i*67+t*11)%(H*0.55));
        const r=16+Math.sin(t*1.2+i)*7;
        const lg=ctx.createRadialGradient(cx,cy,0,cx,cy,r);
        lg.addColorStop(0,'rgba(120,230,255,1)'); lg.addColorStop(1,'rgba(80,180,255,0)');
        ctx.fillStyle=lg; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha=1;
      // Sandy seabed with ripples
      const sfg=ctx.createLinearGradient(0,H-52,0,H);
      sfg.addColorStop(0,'#c8a855'); sfg.addColorStop(0.5,'#a8882a'); sfg.addColorStop(1,'#886628');
      ctx.fillStyle=sfg; ctx.beginPath(); ctx.moveTo(0,H-44);
      for(let x=0;x<=W;x+=20) ctx.lineTo(x,H-44+Math.sin(x*0.044+t*0.18)*9);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
      // Sand ripple lines
      ctx.globalAlpha=0.18;
      for(let i=0;i<4;i++){
        const sy=H-36+i*5; ctx.beginPath();
        for(let x=0;x<=W;x+=8) ctx.lineTo(x,sy+Math.sin(x*0.08+t*0.1+i)*2);
        ctx.strokeStyle='#f0d870'; ctx.lineWidth=1; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // Coral formations
      const corals=[{x:65,h:40,col:'#e76f51'},{x:155,h:32,col:'#f4a261'},{x:W-75,h:38,col:'#e63946'},{x:W-175,h:28,col:'#da77f2'},{x:W/2+40,h:35,col:'#ff6b9d'}];
      for(const {x,h,col} of corals){
        ctx.strokeStyle=col; ctx.lineWidth=3.5; ctx.lineCap='round';
        for(let b=0;b<5;b++){
          const ang=-Math.PI/2+(b-2)*(Math.PI/8)+Math.sin(t*0.6)*0.04;
          const len=h-b*3+Math.sin(t*0.8+b)*2;
          ctx.globalAlpha=0.8;
          ctx.beginPath(); ctx.moveTo(x,H-44); ctx.lineTo(x+Math.cos(ang)*len,H-44-len); ctx.stroke();
          ctx.fillStyle=col; ctx.globalAlpha=0.9;
          ctx.beginPath(); ctx.arc(x+Math.cos(ang)*len,H-44-len,3.5,0,Math.PI*2); ctx.fill();
        }
      }
      ctx.globalAlpha=1; ctx.lineCap='butt';
    }
    else if(zone.id==='ocean') {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#020610'); g.addColorStop(0.5,'#030c28'); g.addColorStop(1,'#020610');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // Bioluminescent drifting particles
      for(let i=0;i<30;i++){
        const px=((i*139+t*7)%W), py=((i*73+t*4.5)%(H*0.88))+H*0.06;
        const brightness=0.4+Math.sin(t*1.8+i*0.9)*0.4;
        const sz=0.7+Math.sin(t*2.2+i)*0.5;
        ctx.shadowColor='#00ddc0'; ctx.shadowBlur=8;
        ctx.globalAlpha=brightness*0.7;
        ctx.fillStyle='rgba(0,220,190,1)';
        ctx.beginPath(); ctx.arc(px,py,sz,0,Math.PI*2); ctx.fill();
      }
      ctx.shadowBlur=0; ctx.globalAlpha=1;
      // Faint shimmer lines
      ctx.globalAlpha=0.035;
      for(let i=0;i<10;i++){
        const y=((i*48+t*10)%(H+20))-10;
        ctx.beginPath(); ctx.moveTo(0,y); ctx.bezierCurveTo(W*0.3,y-7,W*0.7,y+7,W,y);
        ctx.strokeStyle='#3366ff'; ctx.lineWidth=1.2; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // Dark rocky seabed
      const fg=ctx.createLinearGradient(0,H-55,0,H);
      fg.addColorStop(0,'#060a18'); fg.addColorStop(1,'#010306');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.moveTo(0,H-42);
      for(let x=0;x<=W;x+=28) ctx.lineTo(x,H-42+Math.sin(x*0.038+t*0.05)*14);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
      for(const s of this.seabed){ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle=s.c;ctx.globalAlpha=0.35;ctx.fill();}
      ctx.globalAlpha=1;
    }
    else {
      // Generic fallback for locked/other zones
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,zone.bgTop); g.addColorStop(0.55,zone.bgMid); g.addColorStop(1,zone.bgTop);
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      ctx.globalAlpha=0.055;
      for(let i=0;i<14;i++){const y=((i*32+t*14)%(H+20))-10,xo=Math.sin(t*0.5+i)*28; ctx.beginPath(); ctx.moveTo(0,y+xo); ctx.bezierCurveTo(W*0.3,y+xo-8,W*0.7,y+xo+8,W,y+xo); ctx.strokeStyle='#a8dadc'; ctx.lineWidth=1.4; ctx.stroke();}
      ctx.globalAlpha=1;
      const fg=ctx.createLinearGradient(0,H-58,0,H); fg.addColorStop(0,'#152d45'); fg.addColorStop(1,'#08141f');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.moveTo(0,H-48);
      for(let x=0;x<=W;x+=28)ctx.lineTo(x,H-48+Math.sin(x*0.045)*10);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
      for(const s of this.seabed){ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle=s.c;ctx.globalAlpha=0.65;ctx.fill();ctx.globalAlpha=1;}
    }
  }

  render(dt) {
    const ctx=this.ctx, W=this.canvas.width, H=this.canvas.height;
    this.update(dt);
    const _rz=FISHING_ZONES.find(z=>z.id===(this.gs.currentZone||'river'))||FISHING_ZONES[0];
    const bgSrc=ASSETS.backgrounds[`fishing_bg_${_rz.id}`];
    const fgSrc=ASSETS.backgrounds[`fishing_fg_${_rz.id}`];
    if(imgReady(bgSrc)){ctx.drawImage(_imgs[bgSrc],0,0,W,H);}
    else { this._drawZoneBg(ctx,_rz,W,H); }
    // weather visual overlay
    this._drawWeatherFx(ctx, W, H);
    for(const f of this.wildFish){if(!f.captured){ _drawGlowHalo(ctx,f,this.t); drawFish(ctx,f,dt); _drawFishSparkles(ctx,f,this.t); }}
    for(const b of this.bubbles)this._drawBubble(ctx,b);
    if(imgReady(fgSrc)){ctx.globalAlpha=0.82;ctx.drawImage(_imgs[fgSrc],0,0,W,H);ctx.globalAlpha=1;}
    // Fishing rod arm + cast line
    const rodBase={x:W*0.5, y:H};
    const rodTip={x:W*0.5+W*0.18, y:H-70};
    if(this.charging||this.bubbles.length>0){
      ctx.save();
      ctx.strokeStyle='#8a6a3a'; ctx.lineWidth=4; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(rodBase.x, rodBase.y); ctx.lineTo(rodTip.x, rodTip.y); ctx.stroke();
      ctx.strokeStyle='#c09050'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(rodBase.x, rodBase.y); ctx.lineTo(rodTip.x, rodTip.y); ctx.stroke();
      // Line from rod tip to first bubble or charge point
      const lineTarget=this.bubbles.length>0?this.bubbles[0]:{x:this.chargeX,y:H-46};
      ctx.strokeStyle='rgba(220,235,255,0.55)'; ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(rodTip.x, rodTip.y);
      ctx.quadraticCurveTo((rodTip.x+lineTarget.x)/2, (rodTip.y+lineTarget.y)/2-20, lineTarget.x, lineTarget.y);
      ctx.stroke();
      ctx.restore();
    }
    if(this.charging){
      const s=Math.min((Date.now()-this.chargeStart)/1000,3),r=12+s*22,cx=this.chargeX,cy=H-46;
      ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.strokeStyle=`rgba(170,225,255,${0.4+s*0.2})`; ctx.lineWidth=2; ctx.stroke();
      ctx.fillStyle=`rgba(140,210,255,${0.08+s*0.08})`; ctx.fill();
      ctx.beginPath(); ctx.arc(cx,cy,r+9,-Math.PI/2,-Math.PI/2+Math.PI*2*(s/3)); ctx.strokeStyle='rgba(100,200,255,0.55)'; ctx.lineWidth=2.5; ctx.stroke();
    }
    for(const p of this.particles){ctx.globalAlpha=p.alpha;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=p.c;ctx.fill();ctx.globalAlpha=1;}
    // Time-of-day ambient lighting
    _drawTimeOverlay(ctx, W, H, this.t);
    // Weather detail badge (fishing-scene only, has rare-fish multiplier info)
    this._drawWeatherBadge(ctx, W);
    _checkTimeTransition();
  }

  _drawWeatherFx(ctx, W, H) {
    const wk=getCurrentWeather(), t=this.t;
    if(wk==='rainy'||wk==='storm'){
      const intensity=wk==='storm'?1.6:1.0;
      const surfaceY=H*0.22; // water surface zone
      ctx.save();
      // Splash ripples: each drop has a fixed x position (hash) and an age driven by time
      const dropCount=Math.round(10*intensity);
      for(let i=0;i<dropCount;i++){
        const dx=((i*137+i*i*31)%W); // deterministic x per drop
        const period=0.7+((i*73)%100)/100*0.6; // 0.7–1.3 s per cycle
        const phase=(t+(i*0.41))%period/period; // 0→1 each cycle
        // drop: brief flash at top, then expanding ripple ring
        const dropY=surfaceY*(0.3+((i*53)%100)/100*0.7);
        if(phase<0.12){
          // impact flash — small bright dot
          const fp=phase/0.12;
          ctx.globalAlpha=(1-fp)*0.55*intensity;
          ctx.fillStyle='rgba(200,235,255,0.9)';
          ctx.beginPath(); ctx.arc(dx, dropY, 2.5*(1-fp*0.5), 0, Math.PI*2); ctx.fill();
        }
        // ripple ring expands outward after impact
        if(phase>0.05){
          const rp=(phase-0.05)/0.95; // 0→1 during expansion
          const rippleR=rp*28*intensity;
          const rippleAlpha=(1-rp)*0.32*intensity;
          ctx.globalAlpha=rippleAlpha;
          ctx.strokeStyle='rgba(180,220,255,0.9)';
          ctx.lineWidth=1.2*(1-rp*0.5);
          ctx.beginPath(); ctx.ellipse(dx, dropY, rippleR, rippleR*0.35, 0, 0, Math.PI*2); ctx.stroke();
        }
      }
      ctx.globalAlpha=1; ctx.restore();
    }
    if(wk==='night'){
      ctx.save(); ctx.globalAlpha=0.22; ctx.fillStyle='#0a0a2e'; ctx.fillRect(0,0,W,H); ctx.restore();
      ctx.save();
      for(let i=0;i<22;i++){
        const sx=(i*137+23)%W, sy=(i*73+11)%(H*0.6);
        const twinkle=0.4+Math.sin(t*2.1+i*1.4)*0.4;
        ctx.globalAlpha=twinkle*0.7; ctx.fillStyle='#fff';
        ctx.beginPath(); ctx.arc(sx,sy,0.9+Math.sin(t+i)*0.4,0,Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }
    if(wk==='fog'){
      ctx.save();
      for(let i=0;i<5;i++){
        const fx=((i*211+t*12)%( W+200))-100, fy=H*0.15+i*H*0.14;
        const fg=ctx.createRadialGradient(fx,fy,0,fx,fy,120+i*30);
        fg.addColorStop(0,'rgba(200,220,230,0.13)'); fg.addColorStop(1,'rgba(200,220,230,0)');
        ctx.fillStyle=fg; ctx.fillRect(0,0,W,H);
      }
      ctx.restore();
    }
    if(wk==='cloudy'){
      ctx.save(); ctx.globalAlpha=0.06; ctx.fillStyle='#8090a0'; ctx.fillRect(0,0,W,H); ctx.restore();
    }
  }

  _drawWeatherBadge(ctx, W) {
    const wk=getCurrentWeather(), wt=WEATHER_TYPES[wk];
    // Time until next weather change (2 game hours = 10 real minutes)
    const realMsLeft=(7200000-(_getGameMs()%7200000))/GAME_SPEED;
    const mLeft=Math.floor(realMsLeft/60000), sLeft=Math.floor((realMsLeft%60000)/1000);
    const timeStr=`${String(mLeft).padStart(2,'0')}:${String(sLeft).padStart(2,'0')}`;
    // Rare mult hint
    const rm=wt.rareMult, line2=rm>1?`稀有鱼 ×${rm.toFixed(1)} ↑`:rm<1?`稀有鱼 ×${rm.toFixed(1)} ↓`:'';
    const badgeW=108, badgeH=line2?46:28, badgeX=W-badgeW-8, badgeY=8;
    ctx.save();
    ctx.fillStyle='rgba(0,0,0,0.45)';
    if(ctx.roundRect) ctx.roundRect(badgeX,badgeY,badgeW,badgeH,8); else ctx.rect(badgeX,badgeY,badgeW,badgeH);
    ctx.fill();
    ctx.font='bold 13px sans-serif'; ctx.textAlign='left'; ctx.fillStyle='rgba(255,255,255,0.95)';
    ctx.fillText(`${wt.icon} ${wt.name}`, badgeX+8, badgeY+18);
    ctx.font='10px sans-serif'; ctx.fillStyle='rgba(180,200,220,0.75)';
    ctx.fillText(`⏱ ${timeStr}`, badgeX+badgeW-44, badgeY+18);
    if(line2){
      const col=rm>1?'#74c0fc':rm<1?'#ff8787':'#aaa';
      ctx.font='bold 10px sans-serif'; ctx.fillStyle=col;
      ctx.fillText(line2, badgeX+8, badgeY+36);
    }
    ctx.restore();
  }
}


/* ============================================
   GAME STATE
   ============================================ */
class GameState {
  constructor() {
    this.tankFish=[]; this.basket=[]; this.collection={}; this.achievements={};
    this.stats={ caught:0, bred:0, released:0 };
    this.coins=0; this.pearls=0; this.dailyIncome=0; this.dailyDate=new Date().toDateString();
    this.breedRoom={ fishA:null, fishB:null, eggs:[], fry:[], lastEggTime:0, since:0 };
    // fishA/fishB: serialized fish data { type, genes, colorVariant, gender, generation, birthScale, age, level, xp, parentA, parentB }
    // eggs: [{ genes, offType, laidAt, hatchAt, gen }]
    // fry: [{ type, genes, colorVariant, gender, gen, fedCount, isMutation, parentA, parentB }]
    this.score=0; this.currentZone='river';
    this.inventory={};
    this.bounties=null; this.aquaStock=null;
    this.unlockedZones=['river'];
    this.collectionVariants={}; // key: "typeId_variant"
    this.completedSpecies={};   // key: typeId → true
    this.lastLoginDate=null;
    this.loginStreak=0;
    this.flashBounty = null;
    this.stacks={};  // typeId → count, for stackable fish
    this.stamina=100; this.maxStamina=100;
  }
  addCollection(typeId, variant='normal'){
    this.collection[typeId]=(this.collection[typeId]||0)+1;
    const key=`${typeId}_${variant}`;
    this.collectionVariants[key]=true;
    const def=FISH_TYPES[typeId]; if(!def||this.completedSpecies[typeId]) return 0;
    const required=getVariantsForRarity(def.rarity);
    if(required.every(v=>this.collectionVariants[`${typeId}_${v}`])){
      this.completedSpecies[typeId]=true; return 3;
    }
    return 0;
  }
  checkAchievements(){
    const defs=[
      {id:'first_catch',   name:'初次捕获',   pearls:0, ok:()=>this.stats.caught>=1},
      {id:'catch_10',      name:'捕捞达人',   pearls:1, ok:()=>this.stats.caught>=10},
      {id:'collector_5',   name:'小小收藏家', pearls:1, ok:()=>Object.keys(this.collection).length>=5},
      {id:'collector_all', name:'图鉴完成者', pearls:5, ok:()=>Object.keys(this.collection).length>=Object.keys(FISH_TYPES).length},
      {id:'first_breed',   name:'繁育初体验', pearls:1, ok:()=>this.stats.bred>=1},
      {id:'tank_full',     name:'满缸欢腾',   pearls:1, ok:()=>this.tankFish.length>=8},
      {id:'rich',          name:'小富即安',   pearls:0, ok:()=>this.coins>=100},
      {id:'legend',        name:'传说之主',   pearls:3, ok:()=>!!this.collection[12]},
    ];
    const unlocked=[];
    for(const d of defs) if(!this.achievements[d.id]&&d.ok()){
      this.achievements[d.id]={name:d.name,date:new Date().toLocaleString('zh-CN')};
      if(d.pearls){this.pearls=(this.pearls||0)+d.pearls;}
      unlocked.push(d.name+(d.pearls?` (+${d.pearls}🐚)`:''));
    }
    return unlocked;
  }
}

/* ============================================
   UI MANAGER
   ============================================ */
const UIManager = {
  active: null,
  init() {
    document.querySelectorAll('.menu-btn').forEach(btn=>btn.addEventListener('click',()=>this.toggle(btn.dataset.panel)));
    document.getElementById('panel-backdrop').addEventListener('click',()=>this.closePanel());
    document.querySelectorAll('.scene-tab').forEach(tab=>tab.addEventListener('click',()=>{
      document.querySelectorAll('.scene-tab').forEach(t=>t.classList.remove('active'));
      tab.classList.add('active'); Game.switchScene(tab.dataset.scene);
    }));
    // Track finger movement so scroll gestures don't trigger onclick
    document.addEventListener('touchstart', ()=>{ this._touchMoved=false; }, {passive:true});
    document.addEventListener('touchmove',  ()=>{ this._touchMoved=true;  }, {passive:true});
    // Close feed menu on outside click
    document.addEventListener('click', e=>{
      const fab=document.getElementById('feed-fab');
      if(fab && !fab.contains(e.target)) document.getElementById('feed-menu')?.classList.add('hidden');
    });
  },
  toggle(id){ this.active===id?this.closePanel():this.openPanel(id); },
  openPanel(id){
    this.closePanel(); const el=document.getElementById(`panel-${id}`); if(!el)return;
    AudioManager.sfxButton();
    this.active=id; document.getElementById('panel-backdrop').classList.remove('hidden');
    el.classList.remove('hidden'); requestAnimationFrame(()=>el.classList.add('panel-open'));
    document.querySelector(`[data-panel="${id}"]`)?.classList.add('active'); this.refresh(id);
  },
  closePanel(){
    if(!this.active)return;
    const el=document.getElementById(`panel-${this.active}`);
    el?.classList.remove('panel-open'); el?.classList.add('hidden');
    document.getElementById('panel-backdrop').classList.add('hidden');
    document.querySelectorAll('.menu-btn').forEach(b=>b.classList.remove('active')); this.active=null;
  },
  refresh(id){
    const gs=Game.state; if(!gs)return;
    ({basket:()=>this._basket(gs),breed:()=>this._breed(gs),codex:()=>this._codex(gs),save:()=>this._save(gs),settings:()=>this._settings(gs),library:()=>this._library(gs)})[id]?.();
  },
  _c(id){ return document.querySelector(`#panel-${id} .panel-content`); },
  _fishThumb(typeId, colorVariant='normal'){
    const def=FISH_TYPES[typeId], src=ASSETS.fish[`fish_${typeId}`];
    if(imgReady(src)) return `<img src="${src}" style="width:40px;height:32px;object-fit:contain;">`;
    if(!UIManager._thumbCache) UIManager._thumbCache={};
    const cacheKey=`${typeId}_${colorVariant}`;
    if(!UIManager._thumbCache[cacheKey]){
      const TW=64, TH=52;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.60/fw, TH*0.60/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25, genes:null, colorVariant};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, fw, fh, mockFish);
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      UIManager._thumbCache[cacheKey]=oc.toDataURL();
    }
    return `<img src="${UIManager._thumbCache[cacheKey]}" style="width:40px;height:32px;object-fit:contain;">`;
  },
  _fishPortrait(typeId, colorVariant='normal'){
    // Larger canvas for bounty poster portrait (no inline size — lets container CSS control)
    const def=FISH_TYPES[typeId], src=ASSETS.fish[`fish_${typeId}`];
    if(imgReady(src)) return `<img src="${src}" style="object-fit:contain;width:100%;height:100%;">`;
    if(!UIManager._portraitCache) UIManager._portraitCache={};
    const cacheKey=`${typeId}_${colorVariant}`;
    if(!UIManager._portraitCache[cacheKey]){
      const TW=96, TH=76;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.64/fw, TH*0.64/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.5, genes:null, colorVariant};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, fw, fh, mockFish);
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      UIManager._portraitCache[cacheKey]=oc.toDataURL();
    }
    return `<img src="${UIManager._portraitCache[cacheKey]}" style="object-fit:contain;width:100%;height:100%;">`;
  },
  _fishSilhouette(typeId){
    if(!UIManager._silhouetteCache) UIManager._silhouetteCache={};
    if(!UIManager._silhouetteCache[typeId]){
      const def=FISH_TYPES[typeId];
      const TW=44, TH=34;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.60/fw, TH*0.60/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const silDef={...def, body:'#6a7888', fin:'#505c68', eye:'#7a8898', glow:'rgba(100,130,160,0.3)'};
      const mockFish={def:silDef, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25, genes:null, colorVariant:'normal'};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, silDef, fw, fh, mockFish);
      ctx.restore();
      UIManager._silhouetteCache[typeId]=oc.toDataURL();
    }
    return `<img src="${UIManager._silhouetteCache[typeId]}" style="width:36px;height:28px;object-fit:contain;filter:blur(0.5px) brightness(0.65);opacity:0.7;">`;
  },
  _basket(gs){
    const el=this._c('basket');
    const stacks=gs.stacks||{};
    const stackEntries=Object.entries(stacks).filter(([,c])=>c>0);
    const hasStackedFish=stackEntries.length>0;
    const hasIndivFish=gs.basket.length>0;
    if(!hasStackedFish&&!hasIndivFish){el.innerHTML=`<div class="empty-state">鱼篮是空的<br><small>去捕捞场景捕鱼吧</small></div>`;return;}
    let html='';
    // 堆叠功能鱼区
    if(hasStackedFish){
      html+=`<div class="stacks-section"><div class="stacks-header">功能鱼仓库</div>`;
      for(const [typeId,cnt] of stackEntries){
        const def=FISH_TYPES[typeId]; if(!def) continue;
        const totalCoins=cnt*def.basePrice;
        const convertBatches=def.scoreConvert?Math.floor(cnt/10):0;
        const convertBtn=def.scoreConvert&&convertBatches>0
          ?`<button class="btn-small btn-score" onclick="Game.convertStack(${typeId})">换积分 (${convertBatches*5}分)</button>`:'';
        html+=`<div class="stack-card">
          <div class="stack-thumb">${this._fishThumb(typeId)}<span class="stack-count">×${cnt}</span></div>
          <div class="stack-info">
            <div class="stack-name">${def.name} <span class="stack-tag">${def.scoreConvert?'积分鱼':'金钱鱼'}</span></div>
            <div class="stack-hint">${def.scoreConvert?`每10条→5积分  |  单条${def.basePrice}🪙`:`单条${def.basePrice}🪙`}</div>
          </div>
          <div class="stack-actions">
            <button class="btn-sell" onclick="Game.sellStack(${typeId})">全部卖 ${totalCoins}🪙</button>
            ${convertBtn}
          </div>
        </div>`;
      }
      html+='</div>';
    }
    // 个体鱼区
    if(hasIndivFish){
      html+=gs.basket.map((f,i)=>{
        const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
        const tankBtn=f.def.tankable
          ?`<button class="btn-small" onclick="Game.toTank(${i})">放入鱼缸</button>`
          :`<span class="income-hint">仅可出售</span>`;
        const vl=f.colorVariant&&f.colorVariant!=='normal'
          ?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
        return `<div class="basket-fish">
          <div class="fish-icon" style="box-shadow:0 0 10px ${f.def.glow}">${this._fishThumb(f.type,f.colorVariant||'normal')}</div>
          <div class="fish-body">
            <div class="fish-info">
              <div class="fish-name">${f.def.name}${vl}<span class="gender-badge gender-${f.gender||'M'}">${f.gender==='F'?'♀':'♂'}</span><span class="fish-age-badge ${stage.badgeClass}">${stage.label}</span>${f.level>1?`<span class="level-badge">Lv.${f.level}</span>`:''}</div>
              <div class="fish-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div>
              <div class="fish-sell-price">售价 ${price}🪙</div>
            </div>
            <div class="fish-actions">
              ${tankBtn}
              <button class="btn-sell" onclick="Game.sellFish(${i})">卖出 ${price}🪙</button>
              <button class="btn-small btn-secondary" onclick="Game.release(${i})">放生</button>
              <button class="btn-small btn-detail" onclick="Game.showFishDetail('basket',${i})">详情</button>
            </div>
          </div>
        </div>`;
      }).join('');
    }
    el.innerHTML=html;
  },
  toggleObsMode(){
    const isObs = document.body.classList.toggle('obs-mode');
    document.getElementById('obs-exit-btn')?.classList.toggle('hidden', !isObs);
    // Resize canvas to fill new viewport
    setTimeout(()=>{ if(Game.tank) Game.tank._resizeCanvas?.(); }, 50);
  },

  toggleFeedMenu(){
    const m=document.getElementById('feed-menu'); if(!m) return;
    const isHidden=m.classList.toggle('hidden');
    if(!isHidden){
      // Update disable state based on inventory
      const inv=Game.state?.inventory||{};
      const optFood=document.getElementById('feed-opt-food');
      const optShrimp=document.getElementById('feed-opt-shrimp');
      if(optFood)   optFood.disabled   = !(inv.fish_food>0);
      if(optShrimp){ const hasFry=(Game.state?.breedRoom?.fry||[]).length>0; optShrimp.disabled=!(inv.brine_shrimp>0)||!hasFry; }
    }
  },
  doFeed(type){
    document.getElementById('feed-menu')?.classList.add('hidden');
    if(type==='food'){ Game.feedFish(); }
    else if(type==='shrimp'){
      // Feed all fry in breed room one brine shrimp each (one call per fry)
      const fry=Game.state?.breedRoom?.fry||[];
      if(!fry.length){ Game.notify('繁育室没有鱼苗','info'); return; }
      // Feed from last index to first so splices don't shift indices
      for(let i=fry.length-1;i>=0;i--) Game.feedFry(i);
    }
  },

  _selectedBreed:{a:null,b:null},
  _touchMoved: false,
  selectBreed(col,idx){
    if(this._touchMoved) return; // Finger moved = scroll, not a tap
    const other=col==='a'?'b':'a';
    if(this._selectedBreed[other]===idx){ Game.notify('左右两侧不能选同一条鱼','warning'); return; }
    if(this._selectedBreed[col]===idx){this._selectedBreed[col]=null;}
    else{this._selectedBreed[col]=idx;}
    document.querySelectorAll(`[data-bcol="${col}"]`).forEach(e=>e.classList.remove('selected'));
    if(this._selectedBreed[col]!==null)
      document.querySelector(`[data-bcol="${col}"][data-bidx="${this._selectedBreed[col]}"]`)?.classList.add('selected');
    this.refresh('breed');
  },
  _breed(gs){
    const el=this._c('breed'); let html='';
    const br=gs.breedRoom||{};
    if(br.fishA||br.fishB){
      // Show breeding room status
      const since=br.since?Math.floor((Date.now()-br.since)/60000):0;
      html+=`<div class="breed-room-status">
        <div class="brs-header">🌿 繁育室进行中 <span class="brs-time">${since}分钟</span></div>
        <div class="brs-fish">`;
      const fishCard=(data,which)=>{
        if(!data) return `<div class="brs-fish-slot empty">空置</div>`;
        const def=FISH_TYPES[data.type];
        return `<div class="brs-fish-card">
          <div style="display:flex;align-items:center;gap:6px">
            <div style="width:36px;height:28px;flex-shrink:0;overflow:hidden;display:flex;align-items:center;justify-content:center">${this._fishThumb(data.type,data.colorVariant||'normal')}</div>
            <div class="brs-fish-name">${def?.name||'?'}<span class="gender-badge gender-${data.gender||'M'}">${data.gender==='F'?'♀':'♂'}</span></div>
          </div>
          <button class="btn-small btn-secondary" onclick="Game.returnFromBreedRoom('${which}')">取回</button>
        </div>`;
      };
      html+=fishCard(br.fishA,'a')+fishCard(br.fishB,'b');
      html+=`</div>`;
      if(br.eggs&&br.eggs.length){
        html+=`<div class="brs-eggs">🥚 ${br.eggs.length} 枚鱼卵正在孵化中`;
        br.eggs.forEach((e,i)=>{
          const rem=Math.max(0,Math.ceil((e.hatchAt-Date.now())/60000));
          html+=`<div class="brs-egg-row">卵 ${i+1}：${rem>0?`约${rem}分钟后孵化`:'即将孵化！'}</div>`;
        });
        html+='</div>';
      } else if(!(br.fry&&br.fry.length)){
        const waitMin=Math.max(0,10-Math.floor((Date.now()-(br.lastEggTime||br.since||Date.now()))/60000));
        html+=`<div class="brs-hint">水草上还没有鱼卵...${waitMin>0?`预计${waitMin}分钟后可能出现`:''}</div>`;
      }
      // Fry section
      if(br.fry&&br.fry.length){
        const hasBrine=(gs.inventory?.brine_shrimp||0)>0;
        html+=`<div class="brs-fry-section"><div class="brs-fry-header">🐟 鱼苗 ×${br.fry.length}　<small style="color:var(--text-dim)">丰年虾×${gs.inventory?.brine_shrimp||0}</small></div>`;
        br.fry.forEach((fry,i)=>{
          const def=FISH_TYPES[fry.type];
          const pct=Math.min((fry.fedCount||0)/5*100,100);
          const pctLabel=`${fry.fedCount||0}/5`;
          html+=`<div class="brs-fry-row">
            <span class="brs-fry-icon">🐟</span>
            <span class="brs-fry-name">${def?.name||'?'}</span>
            <div class="brs-fry-bar"><div class="progress-bar" style="width:52px"><div class="progress-fill" style="width:${pct}%"></div></div><span class="brs-fry-cnt">${pctLabel}</span></div>
            <button class="btn-tiny${hasBrine?'':' disabled'}" ${hasBrine?`onclick="Game.feedFry(${i})"`:'disabled'}>🦐喂</button>
          </div>`;
        });
        if(!hasBrine) html+=`<div style="font-size:10px;color:#f5a623;margin-top:2px">⚠ 丰年虾不足，请在商店购买</div>`;
        html+='</div>';
      }
      html+=`<button class="btn-breed" onclick="Game.switchScene('breed')">进入繁育室 🔍</button>`;
      html+='</div>';
    } else {
      // Fish selector
      const tankable=gs.tankFish.filter(f=>f.def.tankable);
      if(tankable.length<2){html+=`<div class="empty-state">鱼缸中需要至少 2 条鱼<br><small>只有可放缸的鱼才能繁育</small></div>`;}
      else{
        html+='<div class="breed-header">选择两条鱼送入繁育室</div><div class="breed-select">';
        ['a','b'].forEach(col=>{
          html+=`<div class="breed-col" data-col="${col}"><div class="breed-col-title">鱼 ${col.toUpperCase()}</div>`;
          html+=tankable.map((f,i)=>{
            const vbadge=f.colorVariant&&f.colorVariant!=='normal'?`<span class="variant-badge variant-${f.colorVariant}" style="font-size:8px;padding:1px 4px">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
            const gicon=`<span class="gender-badge gender-${f.gender||'M'}">${f.gender==='F'?'♀':'♂'}</span>`;
            const isImmature=(f.age||0)<GROWTH_STAGES[1].minAge;
            const immatureBadge=isImmature?`<span style="font-size:9px;color:#f5a623;background:rgba(245,166,35,0.18);border-radius:4px;padding:1px 4px;border:1px solid rgba(245,166,35,0.4)">幼鱼</span>`:'';
            const clickAttr=isImmature?'title="幼鱼无法繁育" style="opacity:0.45;pointer-events:none"':`onclick="UIManager.selectBreed('${col}',${i})"`;
            const bfThumb=`<div style="width:36px;height:28px;flex-shrink:0;display:flex;align-items:center;justify-content:center;overflow:hidden">${this._fishThumb(f.type,f.colorVariant||'normal')}</div>`;
            return `<div class="breed-fish-option" data-bcol="${col}" data-bidx="${i}" ${clickAttr}><div style="display:flex;align-items:center;gap:5px">${bfThumb}<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:center"><span class="bf-name">${f.def.name}${gicon}${immatureBadge}</span><span style="display:flex;align-items:center;gap:3px">${vbadge}<span style="color:${RARITY_COLORS[f.def.rarity]}">●</span></span></div>${_geneBarHTML(f.genes,true)}</div></div></div>`;
          }).join('');
          html+='</div>'; if(col==='a')html+='<div class="breed-divider">×</div>';
        });
        html+='</div>';
        const selA=this._selectedBreed.a, selB=this._selectedBreed.b;
        if(selA!==null&&selB!==null&&tankable[selA]&&tankable[selB]){
          const gA=tankable[selA].genes||assignGenes(tankable[selA].def.rarity);
          const gB=tankable[selB].genes||assignGenes(tankable[selB].def.rarity);
          const compat=getSpeciesCompatibility(tankable[selA].type,tankable[selB].type);
          const season=getCurrentSeason(); const sc=SEASON_CONFIG[season];
          const approxMin=Math.round(10*sc.intervalMult*compat.intervalMult);
          html+=`<div class="breed-compat-row" style="border-color:${compat.color}">
            <span class="bce">${compat.emoji}</span>
            <span class="bcl" style="color:${compat.color}">${compat.label}</span>
            <span class="bcm">${sc.icon}${sc.name}季 · 约${approxMin}分钟/次</span>
          </div>`;
          html+=_breedLocusHTML(gA,gB);
          html+=_breedVariantPreviewHTML(gA,gB);
          html+=`<button class="btn-breed" onclick="Game.moveToBreedRoom(${selA},${selB})">送入繁育室 🌿</button>`;
        } else {
          html+='<button class="btn-breed" disabled style="opacity:0.4">请选择左右各一条鱼</button>';
        }
      }
    }
    // Save breed-col scroll positions before overwriting innerHTML
    const prevScrollA = el.querySelector('.breed-col[data-col="a"]')?.scrollTop ?? 0;
    const prevScrollB = el.querySelector('.breed-col[data-col="b"]')?.scrollTop ?? 0;
    el.innerHTML=html;
    // Restore scroll positions so periodic refresh doesn't snap user back to top
    const colEls = el.querySelectorAll('.breed-col');
    if(colEls[0]) colEls[0].scrollTop = prevScrollA;
    if(colEls[1]) colEls[1].scrollTop = prevScrollB;
    ['a','b'].forEach(col=>{
      if(this._selectedBreed[col]!==null)
        document.querySelector(`[data-bcol="${col}"][data-bidx="${this._selectedBreed[col]}"]`)?.classList.add('selected');
    });
  },
  _codex(gs){
    const el=this._c('codex');
    const total=Object.keys(FISH_TYPES).length;
    const found=Object.keys(gs.collection).length;
    const completed=Object.keys(gs.completedSpecies||{}).length;
    const cv=gs.collectionVariants||{};
    const cs=gs.completedSpecies||{};
    let html=`<div class="codex-book-header">
      <div class="codex-book-title">📖 收集册</div>
      <div class="codex-book-stats">
        <span class="cbs-item">已发现 <b>${found}</b>/<b>${total}</b> 种</span>
        <span class="cbs-sep">·</span>
        <span class="cbs-item">全收集 <b>${completed}</b> 种</span>
        <span class="cbs-sep">·</span>
        <span class="cbs-pearl">🐚 ${gs.pearls||0}</span>
      </div>
    </div><div class="codex-book-grid">`;
    for(const [id,def] of Object.entries(FISH_TYPES)){
      const got=!!gs.collection[id];
      const isComplete=!!cs[id];
      const available=getVariantsForRarity(def.rarity);
      const variantCount=available.filter(v=>cv[`${id}_${v}`]).length;
      const dotsHTML=Object.keys(VARIANT_DOT_COLORS).map(v=>{
        const lit=!!cv[`${id}_${v}`];
        const avail=available.includes(v);
        const col=VARIANT_DOT_COLORS[v];
        if(!avail) return `<span class="vdot vdot-na" title="${COLOR_VARIANT_LABELS[v]||v}"></span>`;
        return `<span class="vdot ${lit?'vdot-lit':'vdot-dim'}" style="${lit?`background:${col};box-shadow:0 0 5px ${col}`:''}" title="${COLOR_VARIANT_LABELS[v]||v}"></span>`;
      }).join('');
      html+=`<div class="codex-species-card ${got?'':'card-locked'} ${isComplete?'card-complete':''}" ${got?`onclick="UIManager._codexDetail(${id})"`:''}>
        ${isComplete?'<div class="species-complete-badge">✦ 全收集</div>':''}
        <div class="codex-species-thumb">${got?this._fishThumb(id):this._fishSilhouette(id)}</div>
        <div class="codex-species-name" style="${got?`color:${RARITY_COLORS[def.rarity]}`:'color:#444'}">${got?def.name:'???'}</div>
        <div class="vdots-row">${dotsHTML}</div>
        ${got?`<div class="variant-prog">${variantCount}/${available.length}</div>`:''}
      </div>`;
    }
    el.innerHTML=html+'</div>';
  },
  _codexDetail(typeId){
    const gs=Game.state; if(!gs)return;
    const def=FISH_TYPES[typeId]; if(!def)return;
    const el=this._c('codex');
    const cv=gs.collectionVariants||{};
    const cs=gs.completedSpecies||{};
    const isComplete=!!cs[typeId];
    const available=getVariantsForRarity(def.rarity);

    const variantPanels=Object.keys(_CV_WEIGHTS).map(v=>{
      const lit=!!cv[`${typeId}_${v}`];
      const avail=available.includes(v);
      const col=VARIANT_DOT_COLORS[v]||'#888';
      const label=COLOR_VARIANT_LABELS[v]||v;
      if(!avail) return `<div class="variant-panel variant-na"><div class="vp-dot" style="background:#222;border:1px dashed #333"></div><div class="vp-label" style="color:#333">${label}</div></div>`;
      return `<div class="variant-panel ${lit?'variant-found':'variant-missing'}">
        <div class="vp-preview ${lit?'':'vp-silhouette'}" style="${lit?`box-shadow:0 0 8px ${col}`:''}">
          <canvas id="cdx-fish-${typeId}-${v}" width="60" height="48"></canvas>
          ${!lit?'<div class="vp-fog"></div>':''}
        </div>
        <div class="vp-dot" style="background:${lit?col:'#1a1a1a'};border:1px solid ${lit?col:'#333'};${lit?`box-shadow:0 0 4px ${col}`:''}"></div>
        <div class="vp-label" style="color:${lit?col:'#444'}">${label}</div>
        ${lit?'':`<div class="vp-unknown">?</div>`}
      </div>`;
    }).join('');

    el.innerHTML=`<div class="codex-detail">
      <button class="codex-back-btn" onclick="UIManager.refresh('codex')">← 返回</button>
      <div class="codex-detail-header">
        <div class="codex-detail-thumb">${this._fishPortrait(typeId)}</div>
        <div class="codex-detail-info">
          <div class="codex-detail-name" style="color:${RARITY_COLORS[def.rarity]}">${def.name}</div>
          <div class="codex-detail-rarity">● ${def.rarity}</div>
          <div class="codex-detail-desc">${def.desc}</div>
          ${isComplete?'<div class="codex-detail-badge">✦ 全收集完成</div>':''}
        </div>
      </div>
      <div class="codex-detail-subtitle">花纹收集 <span style="color:var(--accent-cyan)">${available.filter(v=>cv[`${typeId}_${v}`]).length}/${available.length}</span></div>
      <div class="codex-variant-grid">${variantPanels}</div>
    </div>`;

    // Render fish into canvases for found variants
    requestAnimationFrame(()=>{
      for(const v of Object.keys(_CV_WEIGHTS)){
        if(!cv[`${typeId}_${v}`]) continue;
        const c=document.getElementById(`cdx-fish-${typeId}-${v}`); if(!c)continue;
        const ctx=c.getContext('2d'), W=c.width, H=c.height;
        ctx.clearRect(0,0,W,H);
        const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.6);
        bg.addColorStop(0,'rgba(12,30,60,0.92)'); bg.addColorStop(1,'rgba(4,8,24,0.98)');
        ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
        const f=new Fish(typeId); f.colorVariant=v; f.birthScale=1; f.age=99999;
        f.x=W/2; f.y=H/2; f.baseY=H/2; f.wobble=0; f.wobblePhase=0; f.glowPulse=Math.PI;
        f.facing=1; drawFish(ctx,f,0);
      }
    });
  },
  _save(gs){
    const el=this._c('save'), saves=SaveSystem.getAll(); let html='';
    for(let i=1;i<=3;i++){
      const s=saves[i];
      if(s) html+=`<div class="save-slot filled"><div class="save-info"><div class="save-name">${s.name}</div><div class="save-date">${s.date}</div><div class="save-stats">🐟${s.data.tankFish.length} · 图鉴${Object.keys(s.data.collection).length}/${Object.keys(FISH_TYPES).length} · 🪙${s.data.coins||0}</div></div><div class="save-actions"><button class="btn-small" onclick="Game.loadSave(${i})">读取</button><button class="btn-small btn-danger" onclick="Game.delSave(${i})">删除</button></div></div>`;
      else html+=`<div class="save-slot empty"><div class="save-empty-label">— 空档位 ${i} —</div><button class="btn-small" onclick="Game.save(${i})">存入此档</button></div>`;
    }
    html+=`<div class="save-manual"><input type="text" id="save-name-input" placeholder="自定义存档名称…" maxlength="20" class="save-input"><div class="save-slot-buttons">${[1,2,3].map(i=>`<button class="btn-small" onclick="Game.saveNamed(${i})">存档${i}</button>`).join('')}</div></div>`;
    el.innerHTML=html;
  },
  _settings(gs){
    const el=this._c('settings');
    const sOn=AudioManager.enabled, mOn=AudioManager.musicEnabled;
    el.innerHTML=`
    <div class="settings-section"><div class="settings-title">声音设置</div>
      <div class="settings-row"><span>全部声音</span><button class="audio-toggle ${sOn?'on':'off'}" onclick="UIManager.toggleAudio('sound')">${sOn?'🔊 开':'🔇 关'}</button></div>
      <div class="settings-row"><span>背景音乐</span><button class="audio-toggle ${mOn&&sOn?'on':'off'}" onclick="UIManager.toggleAudio('music')">${mOn?'🎵 开':'🎵 关'}</button></div>
    </div>
    <div class="settings-section"><div class="settings-title">主题包</div><div class="theme-list">
      <div class="theme-item active"><div class="theme-preview default-theme"></div><div class="theme-name">默认深海</div></div>
      <div class="theme-item locked"><div class="theme-preview retro-theme">🔒</div><div class="theme-name">怀旧复古</div><div class="theme-badge">即将推出</div></div>
      <div class="theme-item locked"><div class="theme-preview oil-theme">🔒</div><div class="theme-name">油画风格</div><div class="theme-badge">即将推出</div></div>
    </div></div>
    <div class="settings-section"><div class="settings-title">成就</div><div class="achievements-list">
      ${Object.values(gs.achievements).map(a=>`<div class="achievement-item">🏆 ${a.name}<small> ${a.date}</small></div>`).join('')||'<div class="empty-state" style="padding:8px">暂无成就</div>'}
    </div></div>
    <div class="settings-section"><div class="settings-title">统计</div><div class="stats-list">
      <div>捕捞：${gs.stats.caught}次</div><div>繁育：${gs.stats.bred}次</div><div>放生：${gs.stats.released}次</div>
      <div>今日被动收益：${gs.dailyIncome}/${PASSIVE_DAILY_CAP}🪙</div>
    </div></div>`;
  },
  toggleAudio(type){
    if(type==='sound') AudioManager.toggle(); else AudioManager.toggleMusic();
    this.updateSoundBtn();
    if(this.active==='settings') this.refresh('settings');
  },
  updateSoundBtn(){
    const btn=document.getElementById('hud-sound-btn');
    if(btn) btn.textContent=AudioManager.enabled?(AudioManager.musicEnabled?'🔊':'🔔'):'🔇';
  },
  _libraryTab: 'all',
  setLibTab(tab){ this._libraryTab=tab; this.refresh('library'); },
  _library(gs){
    const el=this._c('library');
    const allFish=[
      ...gs.tankFish.map((f,i)=>({f,loc:'tank',idx:i})),
      ...gs.basket.map((f,i)=>({f,loc:'basket',idx:i})),
    ];
    const shown=this._libraryTab==='all'?allFish:allFish.filter(x=>x.loc===this._libraryTab);
    const counts={all:allFish.length,tank:gs.tankFish.length,basket:gs.basket.length};
    const tabLabels={all:'全部',tank:'鱼缸',basket:'鱼篮'};
    const tabsHTML=['all','tank','basket'].map(t=>`<button class="lib-tab${t===this._libraryTab?' active':''}" onclick="UIManager.setLibTab('${t}')">${tabLabels[t]}<span class="lib-count"> ${counts[t]}</span></button>`).join('');
    let html=`<div class="lib-tabs">${tabsHTML}</div>`;
    if(!shown.length){html+=`<div class="empty-state">这里没有鱼</div>`;}
    else {
      html+=`<div class="lib-list">`;
      html+=shown.map(({f,loc,idx})=>{
        const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
        const bs=f.birthScale||0.6, gs2=bs+(1-bs)*Math.min((f.age||0)/7200,1), pct=Math.round(gs2*100);
        const vl=f.colorVariant&&f.colorVariant!=='normal'?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
        const ll=loc==='tank'?`<span class="loc-badge loc-tank">鱼缸</span>`:`<span class="loc-badge loc-basket">鱼篮</span>`;
        let acts='';
        if(loc==='tank'){
          acts+=`<button class="btn-small btn-secondary" onclick="Game.fromTank(${idx})">移出</button>`;
        } else {
          if(f.def.tankable) acts+=`<button class="btn-small" onclick="Game.toTank(${idx})">入缸</button>`;
          acts+=`<button class="btn-sell" onclick="Game.sellFish(${idx})">卖 ${price}🪙</button>`;
          acts+=`<button class="btn-small btn-secondary" onclick="Game.release(${idx})">放生</button>`;
        }
        const lvXp=f.level<5?`<div class="fish-xp-bar"><div class="fish-xp-fill" style="width:${Math.round((f.xp||0)/FISH_XP_THRESHOLDS[f.level-1]*100)}%"></div></div>`:f.level>=5?`<div class="fish-xp-bar fish-xp-maxed"><div class="fish-xp-fill" style="width:100%"></div></div>`:'';
        const tame=f.tameness||0;
        const tameLabel=tame>=80?'亲密':tame>=60?'亲昵':tame>=30?'熟悉':'生疏';
        const tameBar=loc==='tank'?`<div class="fish-tame-bar" title="亲昵度 ${tame}%"><div class="fish-tame-fill" style="width:${tame}%"></div><span class="fish-tame-label">${tameLabel}</span></div>`:'';
        const detailBtn=`<button class="btn-small btn-detail" onclick="Game.showFishDetail('${loc}',${idx})">详情</button>`;
        const lvBadge=f.level>=5?`<span class="level-badge level-badge-max">MAX</span>`:f.level>1||loc==='tank'?`<span class="level-badge">Lv.${f.level}</span>`:'';
        return `<div class="lib-fish-row"><div class="fish-icon" style="box-shadow:0 0 8px ${f.def.glow}">${this._fishThumb(f.type,f.colorVariant||'normal')}</div><div class="fish-info"><div class="fish-name">${f.def.name}${vl}<span class="fish-age-badge ${stage.badgeClass}">${stage.label}</span>${ll}${lvBadge}</div><div class="fish-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div><div class="fish-sell-price">体型 ${pct}% · 售价 ${price}🪙</div>${loc==='tank'?lvXp:''}${tameBar}</div><div class="fish-actions">${acts}${detailBtn}</div></div>`;
      }).join('');
      html+=`</div>`;
      if(gs.basket.length>0){
        html+=`<div class="lib-bulk"><button class="btn-small" onclick="Game.sellAllBasket()">鱼篮全卖</button><button class="btn-small btn-secondary" onclick="Game.releaseAllBasket()">鱼篮全放</button></div>`;
      }
    }
    el.innerHTML=html;
  },
  _updateStaminaBar(gs){
    const bar=document.getElementById('stamina-fill');
    const txt=document.getElementById('stamina-txt');
    if(!bar||!txt) return;
    const pct=Math.round(gs.stamina??100);
    bar.style.width=pct+'%';
    bar.style.background=pct>60?'linear-gradient(90deg,#43c9a0,#7de87d)':pct>25?'linear-gradient(90deg,#f5a623,#f7c948)':'linear-gradient(90deg,#e05555,#f08060)';
    const tod=getCurrentTimeOfDay(); const tc=TIME_CONFIG[tod];
    const drainLabel = tc.staminaDrain>1 ? ` ${tc.icon}×${tc.staminaDrain}` : '';
    txt.textContent=pct+'%'+drainLabel;
    // Sleep button glows at night or low stamina
    const sleepBtn=document.getElementById('sleep-btn');
    if(sleepBtn){ sleepBtn.classList.toggle('sleep-btn-glow', tod==='night'||pct<=25); }
  },
  updateHUD(){
    const gs=Game.state; if(!gs)return;
    document.getElementById('hud-fish-count').textContent=gs.tankFish.length;
    const stackTotal=Object.values(gs.stacks||{}).reduce((s,c)=>s+c,0);
    document.getElementById('hud-basket-count').textContent=gs.basket.length+(stackTotal?`+${stackTotal}`:'');
    document.getElementById('hud-collection').textContent=`${Object.keys(gs.collection).length}/${Object.keys(FISH_TYPES).length}`;
    document.getElementById('hud-coins').textContent=gs.coins;
    const pearlEl=document.getElementById('hud-pearls');
    if(pearlEl) pearlEl.textContent=gs.pearls||0;
    // Update feed FAB counts
    const fcFood=document.getElementById('feed-count-food');
    const fcShrimp=document.getElementById('feed-count-shrimp');
    if(fcFood)   fcFood.textContent  = `×${gs.inventory?.fish_food||0}`;
    if(fcShrimp) fcShrimp.textContent= `×${gs.inventory?.brine_shrimp||0}`;
    this._updateStaminaBar(gs);
    this._updateEnvStrip();
  },

  _updateEnvStrip(){
    const season=getCurrentSeason(), sc=SEASON_CONFIG[season];
    const weather=getCurrentWeather(), wt=WEATHER_TYPES[weather];
    const tod=getCurrentTimeOfDay(), tc=TIME_CONFIG[tod];
    const hh=String(getGameHour()).padStart(2,'0'), mm=String(getGameMinute()).padStart(2,'0');
    const se=document.getElementById('env-season');
    const we=document.getElementById('env-weather');
    const te=document.getElementById('env-time');
    const ce=document.getElementById('env-clock');
    // Icon + label split so .env-label can be hidden on narrow screens
    if(se) se.innerHTML=`${sc.icon}<span class="env-label"> ${sc.name}</span>`;
    if(we) we.innerHTML=`${wt.icon}<span class="env-label"> ${wt.name}</span>`;
    if(te){ te.innerHTML=`${tc.icon}<span class="env-label"> ${tc.name}</span>`; te.style.color=tod==='night'?'#b0aaff':tod==='evening'?'#ffb07a':'#c8e8ff'; }
    if(ce) ce.textContent=`${hh}:${mm}`;
  },

  // ── City map ──────────────────────────────────────────────
  updateCityUI(){
    const gs=Game.state; if(!gs)return;
    const lv=getExplorationLevel(gs.score);
    const next=getNextLevel(gs.score);
    const scoreEl=document.getElementById('city-score');
    const levelEl=document.getElementById('city-level');
    const xpFill=document.getElementById('city-xp-fill');
    const nextEl=document.getElementById('city-next-level');
    if(scoreEl) scoreEl.textContent=gs.score;
    if(levelEl) levelEl.textContent=lv.name;
    if(xpFill){
      const pct=next?Math.round((gs.score-lv.minScore)/(next.minScore-lv.minScore)*100):100;
      xpFill.style.width=pct+'%';
    }
    if(nextEl) nextEl.textContent=next?`下一等级：${next.name} (${next.minScore})`:lv.name==='?'?'满级':'已满级';
  },

  _refreshZoneView(gs){
    const map=document.getElementById('zone-water-map'); if(!map)return;
    const ZONE_THEMES={
      river:   {bg:'linear-gradient(150deg,#1e7a34 0%,#0e3a18 60%,#061408 100%)',border:'#3de87a',glow:'rgba(61,232,122,0.5)',icon:'🌿', br:'44% 56% 52% 48% / 50% 44% 56% 50%'},
      coastal: {bg:'linear-gradient(150deg,#1e6e8a 0%,#0d3e60 60%,#041828 100%)',border:'#4ac8f0',glow:'rgba(74,200,240,0.5)',icon:'🏖️', br:'48% 52% 46% 54% / 42% 58% 42% 58%'},
      ocean:   {bg:'linear-gradient(150deg,#0e2460 0%,#040e30 60%,#010510 100%)',border:'#3a9ce0',glow:'rgba(58,156,224,0.6)',icon:'🌊', br:'40% 60% 55% 45% / 52% 48% 52% 48%'},
      polar:   {bg:'linear-gradient(150deg,#1e3e68 0%,#0e2040 60%,#060c1e 100%)',border:'#a0d8f8',glow:'rgba(160,216,248,0.45)',icon:'🧊', br:'52% 48% 50% 50% / 46% 54% 46% 54%'},
      mangrove:{bg:'linear-gradient(150deg,#0e3018 0%,#061808 60%,#020804 100%)',border:'#38d068',glow:'rgba(56,208,104,0.35)',icon:'🌴', br:'46% 54% 48% 52% / 54% 46% 54% 46%'},
      tropical:{bg:'linear-gradient(150deg,#0e3840 0%,#041e28 60%,#021018 100%)',border:'#22d4b0',glow:'rgba(34,212,176,0.5)',icon:'🐠', br:'50% 50% 54% 46% / 48% 52% 48% 52%'},
      deep:    {bg:'linear-gradient(150deg,#180a38 0%,#0a0420 60%,#04020e 100%)',border:'#b060e8',glow:'rgba(176,96,232,0.45)',icon:'🔦', br:'48% 52% 46% 54% / 50% 50% 52% 48%'},
    };
    const bgSrc=ASSETS.backgrounds.zone_map_bg;
    map.style.backgroundImage=imgReady(bgSrc)?`url(${bgSrc})`:'none';
    map.style.backgroundSize='cover';
    map.style.backgroundPosition='center';
    let html=FISHING_ZONES.map(z=>{
      const pos=ZONE_MAP_POS[z.id]; const th=ZONE_THEMES[z.id]; if(!pos||!th)return'';
      const comingSoon=z.locked;
      const unlocked=!comingSoon&&gs.unlockedZones.includes(z.id);
      const isCurrent=unlocked&&z.id===gs.currentZone;
      const onclick=unlocked?`onclick="Game.goToZone('${z.id}')"`
        :!comingSoon?`onclick="Game.notify('需要 ${z.unlockScore} 探索分解锁','warning')"`:'' ;
      const borderCol=(comingSoon||!unlocked)?'rgba(70,70,70,0.2)':th.border;
      const glowVal=unlocked&&!comingSoon?`0 0 12px ${th.glow},0 0 24px ${th.glow}`:'none';
      const fishTags=unlocked&&z.fishPool.length
        ?z.fishPool.slice(0,4).map(id=>FISH_TYPES[id]).filter(Boolean)
          .map(d=>`<span class="zbfish" style="color:${RARITY_COLORS[d.rarity]}" title="${d.name}">●</span>`).join(''):'';
      return `<div class="zone-blob${isCurrent?' zone-blob-current':''}${!unlocked?' zone-blob-locked':''}" style="left:${pos.x}%;top:${pos.y}%;width:${pos.w}%;height:${pos.h}%;background:${th.bg};border-color:${borderCol};box-shadow:${glowVal};border-radius:${th.br}" ${onclick}>
        <div class="zone-blob-icon">${th.icon}</div>
        <div class="zone-blob-name">${z.name}</div>
        <div class="zone-blob-sub">${comingSoon?'即将开放':!unlocked?`🔒 ${z.unlockScore}`:z.sub}</div>
        ${fishTags?`<div class="zone-blob-fish">${fishTags}</div>`:''}
      </div>`;
    }).join('');
    // Global sailing boat positioned at current zone
    const curPos=ZONE_MAP_POS[gs.currentZone];
    if(curPos) html+=`<div id="zone-boat-global" style="left:${curPos.x+curPos.w/2}%;top:${curPos.y+curPos.h/2}%">⛵</div>`;
    map.innerHTML=html;
  },

  // ── Shop scene ────────────────────────────────────────────
  _renderShop(gs){
    const shelves=document.getElementById('shop-shelves'); if(!shelves)return;
    const row1=SHOP_ITEMS.slice(0,3), row2=SHOP_ITEMS.slice(3);
    const itemHTML=item=>{
      const owned=gs.inventory[item.id]||0, full=owned>=item.maxOwn;
      const canAfford=gs.coins>=item.price;
      return `<div class="shelf-item${full?' shelf-full':''}">
        <div class="shelf-item-icon">${item.icon}</div>
        <div class="shelf-item-name">${item.name}${owned?`<span class="owned-tag">×${owned}</span>`:''}</div>
        <div class="shelf-item-price">${item.price}🪙</div>
        <div class="shelf-item-desc">${item.desc}</div>
        <button class="btn-small${full||!canAfford?' disabled':''}" ${full||!canAfford?'disabled':''}
          onclick="Game.buyShopItem('${item.id}')">${full?'已满':canAfford?'购买':'不足'}</button>
      </div>`;
    };
    const pearlItemHTML=item=>{
      const owned=gs.inventory[item.id]||0, full=item.maxOwn===0||(item.maxOwn>0&&owned>=item.maxOwn);
      const canAfford=(gs.pearls||0)>=item.price;
      const comingSoon=item.maxOwn===0;
      return `<div class="shelf-item shelf-item-pearl${full?' shelf-full':''}${comingSoon?' shelf-coming':''}">
        <div class="shelf-item-icon">${item.icon}</div>
        <div class="shelf-item-name">${item.name}${owned&&!comingSoon?`<span class="owned-tag">×${owned}</span>`:''}</div>
        <div class="shelf-item-price" style="color:#ffd43b">${item.price}🐚</div>
        <div class="shelf-item-desc">${item.desc}</div>
        <button class="btn-small${full||!canAfford||comingSoon?' disabled':''}" ${full||!canAfford||comingSoon?'disabled':''}
          onclick="Game.buyShopItemPearl('${item.id}')">${comingSoon?'敬请期待':full?'已购':canAfford?'购买':'不足'}</button>
      </div>`;
    };
    shelves.innerHTML=`
      <div class="shelf-row">${row1.map(itemHTML).join('')}<div class="shelf-plank"></div></div>
      <div class="shelf-row">${row2.map(itemHTML).join('')}<div class="shelf-plank"></div></div>
      <div class="pearl-shelf-divider"><span>🐚 珍珠商品</span></div>
      <div class="shelf-row shelf-row-pearl">${SHOP_ITEMS_PEARL.map(pearlItemHTML).join('')}<div class="shelf-plank shelf-plank-pearl"></div></div>`;
    const speech=document.getElementById('shopkeeper-speech');
    if(speech){
      const owned=Object.values(gs.inventory).reduce((a,b)=>a+b,0);
      speech.textContent=owned===0?'欢迎！今天有什么需要？':owned<3?'老顾客了！还有什么要买？':'什么都买了，真是大客户！';
    }
    this._updateTimers();
  },

  // ── Aqua market scene ────────────────────────────────────
  _aquaRaf:null, _aquaFishes:{},

  _renderAqua(gs){
    const floor=document.getElementById('aqua-floor'); if(!floor)return;
    const marketBoard=document.getElementById('aqua-market-board');
    if(marketBoard){
      marketBoard.innerHTML=Object.entries(MARKET_CATS).map(([key,cat])=>{
        const f=getMarketCatFactor(key);
        const arrow=f>1.2?'🔺':f<0.85?'🔻':'➡️';
        const col=f>1.2?'#ff8787':f<0.85?'#74c0fc':'#adb5bd';
        return `<div class="market-row"><span>${cat.icon} ${cat.name}</span><span style="color:${col};font-weight:700">${arrow} ×${f.toFixed(2)}</span></div>`;
      }).join('');
    }
    const stock=_getDailyAquaStock(gs);
    const PRICES={common:15,uncommon:45,rare:150};
    floor.innerHTML=stock.map(item=>{
      const def=FISH_TYPES[item.fishTypeId]; if(!def)return'';
      const bp=PRICES[def.rarity]||99, vm=COLOR_VARIANT_PRICE_MULT[item.colorVariant]||1;
      const price=Math.ceil(bp*vm);
      const vlab=COLOR_VARIANT_LABELS[item.colorVariant]||'普通';
      const isNormal=item.colorVariant==='normal';
      const canAfford=gs.coins>=price;
      return `<div class="fish-bag-card">
        <div class="fish-bag">
          <div class="fish-bag-tie"></div>
          <canvas id="aqua-fish-${def.id}" class="fish-bag-canvas" width="108" height="82"></canvas>
          ${!isNormal?`<div class="bag-variant variant-${item.colorVariant}">${vlab}</div>`:''}
        </div>
        <div class="fish-bag-info">
          <div class="fish-bag-name">${def.name}</div>
          <div class="fish-bag-rarity" style="color:${RARITY_COLORS[def.rarity]}">● ${def.rarity}</div>
          <div class="fish-bag-price">${price}🪙</div>
          <button class="btn-small${canAfford?'':' disabled'}" ${canAfford?'':'disabled'}
            onclick="Game.buyFish(${def.id})">${canAfford?'购买':'不足'}</button>
        </div>
      </div>`;
    }).join('');
    const pearlStock=_getDailyPearlStock(gs);
    const pearlSection=pearlStock.map(item=>{
      const def=FISH_TYPES[item.fishTypeId]; if(!def)return'';
      const vlab=COLOR_VARIANT_LABELS[item.colorVariant]||item.colorVariant;
      const canAfford=(gs.pearls||0)>=item.pricePearl;
      return `<div class="fish-bag-card fish-bag-pearl-card">
        <div class="fish-bag" style="border-color:rgba(255,212,59,0.5);background:rgba(30,20,5,0.8)">
          <div class="fish-bag-tie" style="background:#ffd43b"></div>
          <canvas id="aqua-fish-p${def.id}" class="fish-bag-canvas" width="108" height="82"></canvas>
          <div class="bag-variant variant-${item.colorVariant}">${vlab}</div>
        </div>
        <div class="fish-bag-info">
          <div class="fish-bag-name">${def.name}</div>
          <div class="fish-bag-rarity" style="color:${RARITY_COLORS[def.rarity]}">● ${def.rarity}</div>
          <div class="fish-bag-price" style="color:#ffd43b">${item.pricePearl}🐚</div>
          <button class="btn-small${canAfford?'':' disabled'}" ${canAfford?'':'disabled'}
            onclick="Game.buyPearlFish(${def.id},'${item.colorVariant}')">${canAfford?'购买':'不足'}</button>
        </div>
      </div>`;
    }).join('');
    if(pearlSection) floor.innerHTML+=`<div class="aqua-pearl-divider"><span>🐚 珍珠专属</span></div>${pearlSection}`;
    this._startAquaPreview(gs);
    this._updateTimers();
  },

  _startAquaPreview(gs){
    this._stopAquaPreview();
    const stock=_getDailyAquaStock(gs);
    const pearlStock=_getDailyPearlStock(gs);
    this._aquaFishes={};
    for(const item of [...stock, ...pearlStock.map(i=>({...i, isPearl:true}))]){
      const key=item.isPearl?`p${item.fishTypeId}`:String(item.fishTypeId);
      const f=new Fish(item.fishTypeId); f.colorVariant=item.colorVariant;
      f.birthScale=1; f.age=99999; f.phase=Math.random()*Math.PI*2;
      f.wobblePhase=Math.random()*Math.PI*2; f.glowPulse=Math.random()*Math.PI*2;
      const def=f.def; const cW=108, cH=82;
      f.x=cW/2; f.y=cH/2; f.baseY=cH/2;
      f.vx=def.speed*0.4; f.facing=1; f.targetFacing=1; f.flipT=1;
      this._aquaFishes[key]=f;
    }
    let last=performance.now();
    const loop=()=>{
      this._aquaRaf=requestAnimationFrame(loop);
      const now=performance.now(), dt=Math.min((now-last)/1000,0.05); last=now;
      for(const [tid,f] of Object.entries(this._aquaFishes)){
        const canvas=document.getElementById(`aqua-fish-${tid}`); if(!canvas)continue;
        const ctx=canvas.getContext('2d'), W=canvas.width, H=canvas.height;
        ctx.clearRect(0,0,W,H);
        const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.6);
        bg.addColorStop(0,'rgba(12,30,60,0.94)'); bg.addColorStop(1,'rgba(4,8,24,0.98)');
        ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
        // bubble drift
        f.glowPulse+=dt*1.8; f.wobblePhase+=dt*3.5; f.wobble=Math.sin(f.wobblePhase)*0.07;
        f.phase+=dt;
        // swimming
        f.x+=f.vx*dt*60; f.y=f.baseY+Math.sin(f.phase*0.8)*9;
        const def=f.def;
        if(f.x>W-def.size.w*0.32){f.vx=-Math.abs(f.vx);f.targetFacing=-1;f.flipT=0;}
        if(f.x<def.size.w*0.32) {f.vx= Math.abs(f.vx);f.targetFacing= 1;f.flipT=0;}
        if(f.facing!==f.targetFacing){f.flipT+=dt*5;if(f.flipT>=1){f.flipT=1;f.facing=f.targetFacing;}}
        ctx.save(); ctx.translate(f.x,f.y);
        const maxD=Math.max(def.size.w,def.size.h);
        const sc=Math.min(W,H)*0.48/maxD;
        const sq=f.facing!==f.targetFacing?Math.sin(f.flipT*Math.PI):0;
        ctx.scale(f.facing*(1-sq*0.55)*sc,(1+sq*0.22)*sc);
        const src=ASSETS.fish[`fish_${tid}`];
        if(imgReady(src)){
          ctx.shadowColor=def.glow; ctx.shadowBlur=8;
          ctx.translate(0,f.wobble*def.size.h*0.35);
          ctx.drawImage(_imgs[src],-def.size.w/2,-def.size.h/2,def.size.w,def.size.h);
          ctx.shadowBlur=0;
        } else {
          const fn=FISH_SHAPES[def.shape]||_shapeOval;
          fn(ctx,def,def.size.w,def.size.h,f);
        }
        drawColorVariantOverlay(ctx,f,def.size.w,def.size.h);
        ctx.restore();
      }
    };
    loop();
  },

  _stopAquaPreview(){
    if(this._aquaRaf){cancelAnimationFrame(this._aquaRaf);this._aquaRaf=null;}
    this._aquaFishes={};
  },

  // ── Bounty scene ─────────────────────────────────────────
  _renderBounty(gs){
    const board=document.getElementById('bounty-board'); if(!board)return;
    const orders=_getBounties(gs);
    const speech=document.getElementById('npc-speech');
    if(speech){
      const complete=orders.filter(o=>o.status==='complete').length;
      const claimed=orders.filter(o=>o.status==='claimed').length;
      speech.textContent=claimed===3?'今天的赏金都领完了，明天再来！':
        complete?`已有${complete}个任务完成，快来领奖！`:'今日悬赏已贴出，手脚快点！';
    }
    // Refresh countdown
    const timerEl=document.getElementById('bounty-refresh-timer');
    if(timerEl&&gs.bounties?.refreshAt){
      const rem=Math.max(0,gs.bounties.refreshAt-Date.now());
      const h=Math.floor(rem/3600000),m=Math.floor((rem%3600000)/60000),s=Math.floor((rem%60000)/1000);
      timerEl.textContent=`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    }
    const fb=_getFlashBounty(gs);
    const fbHtml=(()=>{
      if(!fb||fb.status==='claimed') return '';
      const def=FISH_TYPES[fb.fishTypeId]; if(!def) return '';
      const now=Date.now(), rem=Math.max(0,fb.expiresAt-now);
      const hh=Math.floor(rem/3600000), mm=Math.floor((rem%3600000)/60000);
      const prog=fb.progress||0, pct=Math.min(100,Math.round(prog/fb.count*100));
      const isDone=fb.status==='complete';
      const flashAction=isDone
        ?`<button class="btn-small poster-claim-btn" onclick="Game.claimFlashBounty()">领取奖励</button>`
        :`<div class="poster-accepted-tag">进行中</div>`;
      return `<div class="flash-bounty-card${isDone?' flash-done':''}"><div class="flash-header"><span>⚡ 紧急委托</span><span class="flash-timer">${hh}h${String(mm).padStart(2,'0')}m 后刷新</span></div><div class="flash-body"><div class="flash-fish">${this._fishThumb(def.id)}</div><div class="flash-info"><div class="flash-name">${def.name} ×${fb.count}</div><div class="flash-reward">+${fb.reward}🪙 +${fb.pearls}🐚</div><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div><div style="font-size:10px;color:var(--text-dim)">${prog}/${fb.count}</div></div><div class="flash-action">${flashAction}</div></div></div>`;
    })();
    const postersHtml=orders.map((order,i)=>{
      const def=FISH_TYPES[order.fishTypeId];
      const prog=order.progress||0,total=order.count;
      const pct=Math.min(100,Math.round(prog/total*100));
      const isClaimed=order.status==='claimed', isComplete=order.status==='complete';
      const isAccepted=order.status==='accepted';
      const isHard=def.rarity==='rare'||def.rarity==='legendary';
      let actionHTML;
      if(isClaimed) actionHTML='<div class="poster-claimed-stamp">已领取</div>';
      else if(isComplete) actionHTML=`<button class="btn-small poster-claim-btn" onclick="Game.claimBounty(${i})">领取赏金</button>`;
      else if(isAccepted) actionHTML=`<div class="poster-accepted-tag">执行中</div><button class="btn-tiny poster-cancel-btn" onclick="Game.cancelBounty(${i})">取消</button>`;
      else actionHTML=`<button class="btn-small poster-accept-btn" onclick="Game.acceptBounty(${i})">接取任务</button>`;
      return `<div class="wanted-poster${isClaimed?' poster-claimed':isComplete?' poster-complete':isAccepted?' poster-accepted':''}">
        <div class="poster-stamp-area">
          <div class="poster-title">悬 赏 令</div>
          <div class="poster-wanted">WANTED</div>
        </div>
        <div class="poster-portrait">${this._fishPortrait(def.id)}</div>
        <div class="poster-fish-name">${def.name}</div>
        <div class="poster-qty">×${total} 条</div>
        <div class="poster-reward">赏金 ${order.reward}🪙${isHard?' +1🐚':''}</div>
        <div class="poster-prog">
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="poster-prog-txt">${prog}/${total}</span>
        </div>
        ${actionHTML}
      </div>`;
    }).join('');
    board.innerHTML=fbHtml+`<div class="bounty-posters-row">${postersHtml}</div>`;
  },

  // ── Shared timer update ───────────────────────────────────
  _updateTimers(){
    const now=new Date(), midnight=new Date(now);
    midnight.setHours(24,0,0,0);
    const rem=Math.max(0,midnight-now);
    const h=Math.floor(rem/3600000), m=Math.floor((rem%3600000)/60000), s=Math.floor((rem%60000)/1000);
    const str=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    ['shop-timer','aqua-timer'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=str;});
    const bt=document.getElementById('bounty-refresh-timer');
    if(bt&&Game.state?.bounties?.refreshAt){
      const rem2=Math.max(0,Game.state.bounties.refreshAt-Date.now());
      const bh=Math.floor(rem2/3600000),bm=Math.floor((rem2%3600000)/60000),bs=Math.floor((rem2%60000)/1000);
      bt.textContent=`${bh}:${String(bm).padStart(2,'0')}:${String(bs).padStart(2,'0')}`;
    }
  },
};

/* ============================================
   AUDIO MANAGER
   Web Audio API — 程序生成音效 + 背景音乐
   无需任何音频文件，开箱即用
   ============================================ */
const AudioManager = {
  _ctx: null, _master: null, _sfx: null, _music: null,
  enabled: true, musicEnabled: true,
  _scene: 'tank', _musicTimer: null,

  // C大调五声 tank ambient (sparse long notes)
  _TANK: [65.4,98.0,130.8,146.8,164.8,196.0,220.0,261.6,293.7,329.6,392.0,440.0],
  // C小调五声 fishing rhythm (shorter staccato)
  _FISH: [65.4,77.8,87.3,98.0,116.5,130.8,155.6,174.6,196.0,233.1,261.6,311.1],

  init() {
    try {
      const s=JSON.parse(localStorage.getItem('aquaworld_audio')||'{}');
      this.enabled=s.enabled!==false; this.musicEnabled=s.musicEnabled!==false;
    } catch {}
  },

  _gc() {
    if (this._ctx) { if(this._ctx.state==='suspended')this._ctx.resume(); return this._ctx; }
    if (!this.enabled) return null;
    try {
      this._ctx=new(window.AudioContext||window.webkitAudioContext)();
      this._master=this._ctx.createGain(); this._master.gain.value=0.72; this._master.connect(this._ctx.destination);
      this._sfx=this._ctx.createGain();   this._sfx.gain.value=0.82;    this._sfx.connect(this._master);
      this._music=this._ctx.createGain(); this._music.gain.value=0.28;  this._music.connect(this._master);
      return this._ctx;
    } catch { return null; }
  },

  // 单音调发生器（通用）
  _tone(freq, type, vol, atk, hold, rel, dst, delay=0) {
    const c=this._gc(); if(!c) return;
    const o=c.createOscillator(), g=c.createGain();
    o.type=type; o.frequency.value=freq;
    const t=c.currentTime+delay;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(vol,t+atk);
    g.gain.setValueAtTime(vol,t+atk+hold);
    g.gain.exponentialRampToValueAtTime(0.0001,t+atk+hold+rel);
    o.connect(g); g.connect(dst||this._sfx); o.start(t); o.stop(t+atk+hold+rel+0.05);
  },

  // ── 音效 ──
  sfxLaunch(ratio=0.5) {
    const c=this._gc(); if(!c) return;
    const o=c.createOscillator(), g=c.createGain(); o.type='sine';
    const t=c.currentTime;
    o.frequency.setValueAtTime(350+ratio*120,t); o.frequency.exponentialRampToValueAtTime(160,t+0.2);
    g.gain.setValueAtTime(0.26,t); g.gain.exponentialRampToValueAtTime(0.0001,t+0.22);
    o.connect(g); g.connect(this._sfx); o.start(t); o.stop(t+0.25);
  },
  sfxPop()  { this._tone(820,'sine',0.14,0.004,0.01,0.1); },
  sfxCatch() { [523.25,659.25,783.99].forEach((f,i)=>this._tone(f,'sine',0.28,0.04,0.12,0.3,null,i*0.09)); },
  sfxCoin()  { [1046.5,1318.5].forEach((f,i)=>this._tone(f,'triangle',0.2,0.01,0.05,0.3,null,i*0.07)); },
  sfxBreed() { [392,493.9,587.3,783.99,1046.5].forEach((f,i)=>this._tone(f,'triangle',0.17,0.04,0.14,0.4,null,i*0.1)); },
  sfxAchievement() {
    [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>this._tone(f,'square',0.09,0.02,0.1,0.35,null,i*0.08));
    setTimeout(()=>[1568,1976,2637].forEach((f,i)=>this._tone(f,'sine',0.13,0.01,0.06,0.28,null,i*0.07)),460);
  },
  sfxToTank() {
    const c=this._gc(); if(!c) return;
    const len=Math.floor(c.sampleRate*0.12), buf=c.createBuffer(1,len,c.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.8);
    const src=c.createBufferSource(), filt=c.createBiquadFilter(), g=c.createGain();
    src.buffer=buf; filt.type='bandpass'; filt.frequency.value=560; filt.Q.value=1.2;
    g.gain.value=0.3; src.connect(filt); filt.connect(g); g.connect(this._sfx); src.start();
    this._tone(200,'sine',0.18,0.01,0.04,0.22);
  },
  sfxSell()   { [880,1108.7,1396.9].forEach((f,i)=>this._tone(f,'triangle',0.15,0.01,0.06,0.24,null,i*0.055)); },
  sfxButton() { this._tone(880,'sine',0.1,0.005,0.01,0.08); },

  // ── 背景音乐 ──
  _nextNote() {
    if(!this.musicEnabled||!this.enabled) return;
    const c=this._gc(); if(!c) return;
    const tank=this._scene==='tank', scale=tank?this._TANK:this._FISH;
    const rnd=a=>a[Math.floor(Math.random()*a.length)];
    if(tank) {
      this._tone(rnd(scale),'sine',0.11,1.0,1.5,2.5,this._music);
      if(Math.random()<0.45) this._tone(rnd(scale),'sine',0.07,0.8,1.2,2.0,this._music,0.4);
      this._musicTimer=setTimeout(()=>this._nextNote(), 2800+Math.random()*4200);
    } else {
      const bass=scale[Math.floor(Math.random()*4)], mel=scale[4+Math.floor(Math.random()*(scale.length-4))];
      this._tone(bass,'triangle',0.17,0.04,0.2,0.35,this._music);
      this._tone(mel, 'sine',    0.11,0.04,0.15,0.3, this._music,0.22);
      if(Math.random()<0.55) this._tone(scale[4+Math.floor(Math.random()*(scale.length-4))],'sine',0.09,0.04,0.12,0.28,this._music,0.55);
      this._musicTimer=setTimeout(()=>this._nextNote(), 750+Math.random()*1050);
    }
  },

  switchScene(scene) {
    this._scene=scene;
    if(this._musicTimer){clearTimeout(this._musicTimer);this._musicTimer=null;}
    if(!this.enabled||!this.musicEnabled) return;
    setTimeout(()=>this._nextNote(), 700);
  },

  toggle() {
    this.enabled=!this.enabled;
    if(!this.enabled){if(this._musicTimer)clearTimeout(this._musicTimer);if(this._ctx)this._ctx.suspend();}
    else{if(this._ctx)this._ctx.resume(); this.switchScene(this._scene);}
    this._save(); return this.enabled;
  },

  toggleMusic() {
    this.musicEnabled=!this.musicEnabled;
    if(!this.musicEnabled){if(this._musicTimer)clearTimeout(this._musicTimer);}
    else this.switchScene(this._scene);
    this._save(); return this.musicEnabled;
  },

  _save() { localStorage.setItem('aquaworld_audio',JSON.stringify({enabled:this.enabled,musicEnabled:this.musicEnabled})); },
};

/* ============================================
   MAIN GAME CONTROLLER
   ============================================ */
const Game = {
  canvas:null, ctx:null, state:null,
  tank:null, fishing:null, scene:'tank', raf:null, last:0,

  init(){
    this.canvas=document.getElementById('game-canvas');
    this.canvas.width=700; this.canvas.height=420;
    this.ctx=this.canvas.getContext('2d');
    document.getElementById('viewport').appendChild(this.canvas);
    preloadAll(); UIManager.init(); this._showTitle();
  },

  _showTitle(){
    document.getElementById('title-screen').classList.remove('hidden');
    document.getElementById('game-shell').classList.add('hidden');
    _initTitleSlots(); _runTitleAnim(this.canvas, this.ctx);
  },

  newGame(){
    _stopTitleAnim(); this.state=new GameState();
    // 给两条初始稀有鱼（可放入鱼缸）
    this._addTankQuiet(4); this._addTankQuiet(6);
    this._startGame();
  },

  loadSave(slotId){
    const sv=SaveSystem.load(slotId); if(!sv){this.notify('存档不存在','error');return;}
    _stopTitleAnim(); _fishId=0; this.state=new GameState();
    const d=sv.data;
    this.state.tankFish    = d.tankFish.map(f=>{ const fi=new Fish(f.type); fi.age=f.age||0; if(f.birthScale)fi.birthScale=f.birthScale; if(f.colorVariant)fi.colorVariant=f.colorVariant; if(f.gender)fi.gender=f.gender; fi.level=f.level||1; fi.xp=f.xp||0; fi.genes=f.genes||assignGenes(fi.def.rarity); fi.parentA=f.parentA||null; fi.parentB=f.parentB||null; fi.generation=f.generation||1; fi.tameness=f.tameness||0; return fi; });
    this.state.basket      = d.basket.map(f=>{ const fi=new Fish(f.type,'basket'); fi.age=f.age||0; if(f.birthScale)fi.birthScale=f.birthScale; if(f.colorVariant)fi.colorVariant=f.colorVariant; if(f.gender)fi.gender=f.gender; fi.level=f.level||1; fi.xp=f.xp||0; fi.genes=f.genes||assignGenes(fi.def.rarity); fi.parentA=f.parentA||null; fi.parentB=f.parentB||null; fi.generation=f.generation||1; fi.tameness=f.tameness||0; return fi; });
    this.state.collection  = d.collection||{};
    this.state.achievements= d.achievements||{};
    this.state.stats       = d.stats||{caught:0,bred:0,released:0};
    this.state.coins       = d.coins||0;
    this.state.dailyIncome = d.dailyIncome||0;
    this.state.dailyDate   = d.dailyDate||new Date().toDateString();
    if(d.breedRoom) {
      this.state.breedRoom = d.breedRoom;
      if(!this.state.breedRoom.fry) this.state.breedRoom.fry = [];
    } else if(d.breedQueue && d.breedQueue.length) {
      // Migrate old saves: convert first breedQueue entry to breedRoom
      const b = d.breedQueue[0];
      this.state.breedRoom = { fishA:{type:b.typeA,genes:b.genesA,gender:b.genderA||'M',colorVariant:'normal',generation:1,rarity:'uncommon'}, fishB:{type:b.typeB,genes:b.genesB,gender:b.genderB||'F',colorVariant:'normal',generation:1,rarity:'uncommon'}, eggs:[], lastEggTime:0, since:Date.now() };
    }
    this.state.score              = d.score||0;
    this.state.currentZone        = d.currentZone||'river';
    this.state.inventory          = d.inventory||{};
    this.state.bounties           = d.bounties||null;
    this.state.aquaStock          = d.aquaStock||null;
    this.state.unlockedZones      = d.unlockedZones||['river'];
    this.state.pearls             = d.pearls||0;
    this.state.collectionVariants = d.collectionVariants||{};
    this.state.completedSpecies   = d.completedSpecies||{};
    this.state.lastLoginDate      = d.lastLoginDate||null;
    this.state.loginStreak        = d.loginStreak||0;
    this.state.flashBounty        = d.flashBounty||null;
    this.state.stacks             = d.stacks||{};
    this.state.stamina            = d.stamina??100;
    this._startGame(); UIManager.closePanel(); this.notify(`已读取存档：${sv.name}`,'success');
  },

  save(slotId){ SaveSystem.save(slotId,`存档${slotId}`,this.state); UIManager.refresh('save'); this.notify(`已存入档位 ${slotId}`,'success'); },
  saveNamed(slotId){ const n=document.getElementById('save-name-input')?.value.trim()||`存档${slotId}`; SaveSystem.save(slotId,n,this.state); UIManager.refresh('save'); this.notify(`已存档：${n}`,'success'); },
  delSave(slotId){ SaveSystem.delete(slotId); UIManager.refresh('save'); this.notify(`档位 ${slotId} 已删除`,'info'); },

  _startGame(){
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('game-shell').classList.remove('hidden');
    this.tank     = new TankScene(this.canvas, this.state);
    this.fishing  = new FishingScene(this.canvas, this.state);
    this.breeding = new BreedingScene(this.canvas, this.state);
    this.scene='tank'; this.tank.active=true; this.fishing.active=false; this.breeding.active=false;
    this.canvas.style.display='';
    ['city-view','zone-view','scene-shop','scene-aqua','scene-bounty'].forEach(id=>{
      const el=document.getElementById(id); if(el) el.style.display='none';
    });
    document.getElementById('game-shell').dataset.scene='tank';
    document.querySelectorAll('.scene-tab').forEach(t=>t.classList.toggle('active',t.dataset.scene==='tank'));
    const feedFab=document.getElementById('feed-fab');
    if(feedFab){ feedFab.classList.remove('hidden'); }
    const staminaOverlay=document.getElementById('stamina-overlay');
    if(staminaOverlay){ staminaOverlay.classList.add('hidden'); }
    // Env strip: update immediately and refresh every 30s
    UIManager._updateEnvStrip();
    if(this._envStripTimer) clearInterval(this._envStripTimer);
    this._envStripTimer = setInterval(()=>UIManager._updateEnvStrip(), 30000);
    // 7-day login streak
    const _today=new Date().toDateString();
    if(this.state.lastLoginDate!==_today){
      this.state.lastLoginDate=_today;
      const streak=((this.state.loginStreak||0)%7)+1;
      this.state.loginStreak=streak;
      const rw=LOGIN_REWARDS[streak-1];
      if(rw){
        if(rw.coins) this.state.coins+=rw.coins;
        if(rw.pearls) this.state.pearls=(this.state.pearls||0)+rw.pearls;
        if(rw.item) this.state.inventory[rw.item]=(this.state.inventory[rw.item]||0)+1;
        setTimeout(()=>{
          this.notify(`🎁 第${streak}天签到：${rw.label}`,'achievement');
          UIManager.updateHUD();
        }, 900);
      }
    }
    UIManager.updateHUD(); UIManager.updateCityUI();
    AudioManager.switchScene('tank');
    setInterval(()=>{
      this._checkBreedRoom(); UIManager.updateHUD();
      if(UIManager.active==='breed') UIManager.refresh('breed');
      UIManager._updateTimers();
      for(const f of this.state.tankFish){
        if(f.gainXp(0.025)){
          this.notify(`${f.def.name} 升到 Lv.${f.level}！ 💪`,'achievement');
          setTimeout(()=>AudioManager.sfxAchievement(),100);
          this.tank._spawnLevelUpBurst(f.x, f.y, f.level);
        }
      }
    }, 1000);
    this.last=performance.now(); this._loop();
  },

  _loop(){
    this.raf=requestAnimationFrame(()=>this._loop());
    const now=performance.now(), dt=Math.min((now-this.last)/1000,0.05); this.last=now;
    if(this.scene==='tank'||this.scene==='fishing'||this.scene==='breed'){
      this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
      if(this.scene==='tank')       this.tank.render(dt);
      else if(this.scene==='breed') this.breeding.render(dt);
      else                          this.fishing.render(dt);
    }
  },

  switchScene(s){
    if(s!=='aqua') UIManager._stopAquaPreview();
    this.scene=s; this.tank.active=s==='tank'; this.fishing.active=s==='fishing';
    if(this.breeding) this.breeding.active=s==='breed';
    document.getElementById('game-shell').dataset.scene=s;
    // Canvas visibility
    this.canvas.style.display=(s==='tank'||s==='fishing'||s==='breed')?'':'none';
    // HTML scenes
    const htmlScenes={city:'city-view',zones:'zone-view',shop:'scene-shop',aqua:'scene-aqua',bounty:'scene-bounty'};
    for(const [k,id] of Object.entries(htmlScenes)){
      const el=document.getElementById(id); if(el) el.style.display=(s===k)?'':'none';
    }
    UIManager.closePanel();
    // Active tab: 城市 tab covers city/zones/shop/aqua/bounty
    document.querySelectorAll('.scene-tab').forEach(t=>{
      const ts=t.dataset.scene;
      t.classList.toggle('active', ts===s||(ts==='city'&&['city','zones','shop','aqua','bounty'].includes(s)));
    });
    // Feed FAB: visible in tank and breed scenes
    const feedFab=document.getElementById('feed-fab');
    if(feedFab){ feedFab.classList.toggle('hidden',s!=='tank'&&s!=='breed'); }
    // Close feed menu when switching scenes
    document.getElementById('feed-menu')?.classList.add('hidden');
    const staminaOverlay=document.getElementById('stamina-overlay');
    if(staminaOverlay){ staminaOverlay.classList.toggle('hidden',s!=='fishing'); }
    AudioManager.switchScene(s==='fishing'?'fishing':'tank');
    if(s==='fishing'){
      const h=document.getElementById('fishing-hint');
      h.classList.remove('hidden'); setTimeout(()=>h.classList.add('hidden'),4200);
    }
    if(s==='city') UIManager.updateCityUI();
    if(s==='zones') UIManager._refreshZoneView(this.state);
    if(s==='shop')  UIManager._renderShop(this.state);
    if(s==='aqua')  UIManager._renderAqua(this.state);
    if(s==='bounty')UIManager._renderBounty(this.state);
  },

  _addTankQuiet(typeId){
    const f=new Fish(typeId); f.x=120+Math.random()*480; f.baseY=100+Math.random()*220; f.y=f.baseY;
    this.state.tankFish.push(f); this.state.addCollection(typeId, f.colorVariant||'normal');
  },

  sellStack(typeId){
    const stacks=this.state.stacks||{}; const cnt=stacks[typeId]||0; if(!cnt)return;
    const def=FISH_TYPES[typeId]; const total=cnt*(def?.basePrice||1);
    this.state.coins+=total; stacks[typeId]=0;
    AudioManager.sfxSell();
    this.notify(`卖出 ${def?.name} ×${cnt}，+${total}🪙`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },
  convertStack(typeId){
    const stacks=this.state.stacks||{}; const cnt=stacks[typeId]||0; if(cnt<10)return;
    const batches=Math.floor(cnt/10); const scoreGain=batches*5;
    stacks[typeId]=cnt-batches*10;
    this.state.score+=scoreGain;
    this.notify(`${FISH_TYPES[typeId]?.name} ×${batches*10} 换得 ${scoreGain} 积分！`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },
  toTank(idx){
    const f=this.state.basket[idx]; if(!f)return;
    const cap=12+(this.state.inventory?.tank_light||0)*2+(this.state.inventory?.deluxe_tank||0)*8+(this.state.inventory?.golden_tank||0)*10;
    if(this.state.tankFish.length>=cap){this.notify('鱼缸已满！','warning');return;}
    const fish=new Fish(f.type); fish.age=f.age||0;
    fish.x=120+Math.random()*480; fish.baseY=100+Math.random()*220; fish.y=fish.baseY;
    this.state.tankFish.push(fish); this.state.basket.splice(idx,1);
    AudioManager.sfxToTank();
    this.notify(`${f.def.name} 放入鱼缸！`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  sellFish(idx){
    const f=this.state.basket[idx]; if(!f)return;
    const price=getSellPrice(f);
    this.state.coins+=price; this.state.basket.splice(idx,1);
    const unlocked=this.state.checkAchievements();
    AudioManager.sfxSell();
    this.notify(`卖出 ${f.def.name} +${price}🪙`,'success');
    unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),400+i*400));
    if(unlocked.length) setTimeout(()=>AudioManager.sfxAchievement(),400);
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  release(idx){
    const f=this.state.basket[idx]; if(!f)return;
    this.state.basket.splice(idx,1); this.state.stats.released++;
    this.notify(`${f.def.name} 被放生了`,'info');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  fromTank(idx){
    const f=this.state.tankFish[idx]; if(!f)return;
    if(this.state.basket.length>=8){this.notify('鱼篮已满！','warning');return;}
    const fish=new Fish(f.type,'basket');
    fish.age=f.age||0; fish.birthScale=f.birthScale; fish.colorVariant=f.colorVariant;
    this.state.basket.push(fish); this.state.tankFish.splice(idx,1);
    this.notify(`${f.def.name} 移至鱼篮`,'info');
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  sellAllBasket(){
    if(!this.state.basket.length){this.notify('鱼篮是空的','warning');return;}
    let total=0; for(const f of this.state.basket) total+=getSellPrice(f);
    this.state.coins+=total; this.state.basket=[];
    const unlocked=this.state.checkAchievements();
    AudioManager.sfxSell();
    this.notify(`全部出售 +${total}🪙`,'success');
    unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),400+i*400));
    if(unlocked.length) setTimeout(()=>AudioManager.sfxAchievement(),400);
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  releaseAllBasket(){
    if(!this.state.basket.length){this.notify('鱼篮是空的','warning');return;}
    const n=this.state.basket.length; this.state.stats.released+=n; this.state.basket=[];
    this.notify(`放生了 ${n} 条鱼`,'info');
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  showFishDetail(source, idx){
    const gs=this.state; if(!gs) return;
    let f=null;
    if(source==='basket') f=gs.basket[idx];
    else if(source==='tank') f=gs.tankFish[idx];
    if(!f) return;
    const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
    const vl=f.colorVariant&&f.colorVariant!=='normal'
      ?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
    const gIcon=f.gender==='F'?'♀':'♂';
    const ancestry=_fishAncestryHTML(f);
    // Gene legend rows
    const geneLegend = f.genes ? Object.entries(GENE_DEFS).map(([locus,ld])=>{
      const pair=f.genes[locus]||['?','?'];
      const expressed=_resolveAllele(locus,pair[0],pair[1]);
      const chips=pair.map(a=>{
        const ad=ld.alleles[a]||{hex:'#888',label:a};
        const isExpr=a===expressed;
        return `<span class="fds-gc${isExpr?' fds-gc-dom':' fds-gc-rec'}" style="--gc:${ad.hex}" title="${ad.label}">${a}</span>`;
      }).join('');
      const exprAd=ld.alleles[expressed]||{label:expressed};
      return `<div class="fds-gl-row">
        <span class="fds-gl-locus" title="${ld.label}">${ld.short}</span>
        <div class="fds-gl-chips">${chips}</div>
        <span class="fds-gl-label">${exprAd.label}</span>
      </div>`;
    }).join('') : '<span style="color:var(--text-dim);font-size:11px">基因未知</span>';
    const html=`
      <div class="fds-header">
        <div class="fds-thumb" style="box-shadow:0 0 18px ${f.def.glow}">${UIManager._fishPortrait(f.type,f.colorVariant||'normal')}</div>
        <div class="fds-title-block">
          <div class="fds-name">${f.def.name}${vl}<span class="gender-badge gender-${f.gender||'M'}">${gIcon}</span></div>
          <div class="fds-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div>
          <div class="fds-meta">${stage.label} · 售价 ${price}🪙</div>
          ${source==='tank'?`<div class="fds-tame-wrap"><div class="fds-tame-bar"><div class="fds-tame-fill" style="width:${f.tameness||0}%"></div></div><span class="fds-tame-txt">亲昵度 ${f.tameness||0}%${(f.tameness||0)>=60?' 🐠不逃跑':''}</span></div>`:''}
        </div>
      </div>
      <div class="fds-divider"></div>
      <div class="fds-section-title">基因染色体</div>
      <canvas id="gene-chrom-canvas" width="280" height="180" style="width:100%;display:block;border-radius:8px;margin-bottom:8px"></canvas>
      <div class="fds-gene-legend">${geneLegend}</div>
      ${ancestry?`<div class="fds-divider"></div><div class="fds-section-title">血统</div>${ancestry}`:''}
    `;
    document.getElementById('fish-detail-content').innerHTML=html;
    document.getElementById('fish-detail-overlay').classList.remove('hidden');
    requestAnimationFrame(()=>_renderGeneChromCanvas(document.getElementById('gene-chrom-canvas'),f.genes));
  },

  closeFishDetail(){
    document.getElementById('fish-detail-overlay')?.classList.add('hidden');
  },

  _earnScore(rarity){
    const pts=SCORE_RARITY[rarity]||0; if(!pts)return;
    const prevLv=getExplorationLevel(this.state.score);
    this.state.score+=pts;
    const newLv=getExplorationLevel(this.state.score);
    if(newLv.level>prevLv.level){
      const pearl=newLv.level>=5?3:newLv.level>=3?2:1;
      this.state.pearls=(this.state.pearls||0)+pearl;
      this.notify(`⬆️ 升级！${newLv.name} +${pearl}🐚`,'achievement');
      setTimeout(()=>AudioManager.sfxAchievement(),200);
      const scoreEl=document.getElementById('city-score');
      if(scoreEl){ scoreEl.classList.remove('score-levelup-flash'); void scoreEl.offsetWidth; scoreEl.classList.add('score-levelup-flash'); setTimeout(()=>scoreEl.classList.remove('score-levelup-flash'),900); }
    }
    for(const z of FISHING_ZONES){
      if(!z.locked&&!this.state.unlockedZones.includes(z.id)&&this.state.score>=z.unlockScore){
        this.state.unlockedZones.push(z.id);
        this.notify(`🌊 解锁新区域：${z.name}！`,'achievement');
        setTimeout(()=>AudioManager.sfxAchievement(),100);
      }
    }
    UIManager.updateCityUI();
  },

  _checkBountyProgress(fish){
    const orders=_getBounties(this.state);
    for(const order of orders){
      if((order.status==='available'||order.status==='accepted')&&order.fishTypeId===fish.type){
        order.progress=(order.progress||0)+1;
        if(order.progress>=order.count){order.status='complete'; this.notify('📋 悬赏完成！去赏金猎人领奖吧','achievement');}
      }
    }
    const fb=_getFlashBounty(this.state);
    if(fb&&fb.status==='available'&&fb.fishTypeId===fish.type){
      fb.progress=(fb.progress||0)+1;
      if(fb.progress>=fb.count){fb.status='complete'; this.notify('⚡ 紧急委托完成！快去领奖！','achievement');}
    }
  },

  goToZone(zoneId){
    if(!this.state.unlockedZones.includes(zoneId)){this.notify('该区域尚未解锁','warning');return;}
    const targetPos=ZONE_MAP_POS[zoneId];
    const curPos=ZONE_MAP_POS[this.state.currentZone];
    const boat=document.getElementById('zone-boat-global');
    this.state.currentZone=zoneId;
    AudioManager.sfxButton();
    if(!boat||!targetPos||!curPos){this.switchScene('fishing');return;}
    // JS cubic-bezier animation that arcs through open-water hub (56%,38%)
    // avoids zone blobs which cluster left/right/bottom
    boat.style.transition='none';
    const x0=curPos.x+curPos.w/2,   y0=curPos.y+curPos.h/2;
    const x3=targetPos.x+targetPos.w/2, y3=targetPos.y+targetPos.h/2;
    const hubX=56, hubY=38; // open water between all zones
    const cp1x=x0*0.45+hubX*0.55, cp1y=y0*0.45+hubY*0.55;
    const cp2x=x3*0.45+hubX*0.55, cp2y=y3*0.45+hubY*0.55;
    const DURATION=2400;
    const t0=performance.now();
    const tick=()=>{
      const raw=Math.min((performance.now()-t0)/DURATION,1);
      const t=raw<0.5?2*raw*raw:(4-2*raw)*raw-1; // ease-in-out
      const u=1-t;
      const x=u*u*u*x0+3*u*u*t*cp1x+3*u*t*t*cp2x+t*t*t*x3;
      const y=u*u*u*y0+3*u*u*t*cp1y+3*u*t*t*cp2y+t*t*t*y3;
      boat.style.left=`${x}%`; boat.style.top=`${y}%`;
      if(raw<1){requestAnimationFrame(tick);}
      else{setTimeout(()=>this.switchScene('fishing'),80);}
    };
    requestAnimationFrame(tick);
  },

  buyFish(typeId){
    const def=FISH_TYPES[typeId]; if(!def||def.rarity==='legendary'){this.notify('无法购买','error');return;}
    const stock=_getDailyAquaStock(this.state);
    const stockItem=stock.find(x=>x.fishTypeId===typeId);
    const variant=stockItem?.colorVariant||'normal';
    const vm=COLOR_VARIANT_PRICE_MULT[variant]||1;
    const basePrice={common:15,uncommon:45,rare:150}[def.rarity]||99;
    const price=Math.ceil(basePrice*vm);
    if(this.state.coins<price){this.notify(`金币不足（需要 ${price}🪙）`,'warning');return;}
    if(this.state.basket.length>=8){this.notify('鱼篮已满！','warning');return;}
    this.state.coins-=price;
    const fish=new Fish(typeId,'basket'); fish.age=0; fish.colorVariant=variant;
    this.state.basket.push(fish);
    const pearlRewB=this.state.addCollection(typeId, variant);
    if(pearlRewB>0){ this.state.pearls=(this.state.pearls||0)+pearlRewB; this.notify(`✨ 图鉴完成！+${pearlRewB}🐚`,'achievement'); }
    AudioManager.sfxCoin();
    this.notify(`购买了 ${def.name}！`,'success');
    UIManager.updateHUD();
    if(this.scene==='aqua') UIManager._renderAqua(this.state);
  },

  buyShopItem(itemId){
    const item=SHOP_ITEMS.find(x=>x.id===itemId); if(!item)return;
    const owned=(this.state.inventory[itemId]||0);
    if(owned>=item.maxOwn){this.notify('已达购买上限','warning');return;}
    if(this.state.coins<item.price){this.notify(`金币不足（需要 ${item.price}🪙）`,'warning');return;}
    this.state.coins-=item.price; this.state.inventory[itemId]=(owned+1);
    AudioManager.sfxCoin();
    this.notify(`购买了 ${item.name}！`,'success');
    UIManager.updateHUD();
    if(UIManager.activeCityPanel==='shop') UIManager._cityShop(this.state);
  },

  restStamina(){
    const st=this.state.stamina??100;
    if(st>=100){ this.notify('体力充沛，不需要休息 💪','info'); return; }
    this.state.stamina=Math.min(100,st+40);
    UIManager._updateStaminaBar(this.state);
    this.notify('小憩片刻，恢复了一些体力 💤','success');
    UIManager.updateHUD();
  },

  goSleep(){
    const st=this.state.stamina??100;
    if(st>=95){ this.notify('精力充沛，还不困呢 💪','info'); return; }
    // Full-screen fade to black, then restore stamina
    const overlay=document.getElementById('sleep-overlay');
    if(!overlay) return;
    overlay.classList.remove('hidden');
    overlay.style.opacity='0';
    overlay.style.transition='opacity 0.8s';
    requestAnimationFrame(()=>{
      requestAnimationFrame(()=>{ overlay.style.opacity='1'; });
    });
    setTimeout(()=>{
      this.state.stamina=100;
      UIManager._updateStaminaBar(this.state);
      overlay.style.transition='opacity 1.2s';
      overlay.style.opacity='0';
      setTimeout(()=>{ overlay.classList.add('hidden'); }, 1300);
      const tod=getCurrentTimeOfDay();
      const greeting = (tod==='night'||tod==='evening') ? '☀️ 早安！睡了一觉精力满满' : '💤 小睡片刻，体力全满！';
      this.notify(greeting, 'achievement');
      UIManager.updateHUD();
    }, 1800);
  },

  feedFish(){
    const inv=this.state.inventory;
    if(!(inv.fish_food>0)){ this.notify('没有鱼粮！去城市商店购买 🍖','warning'); return; }
    inv.fish_food-=1;
    // Spawn food particles in TankScene
    if(this.tank){
      const W=this.tank.canvas.width;
      for(let i=0;i<4;i++){
        const fx=W*0.2+Math.random()*W*0.6;
        this.tank._foodParticles.push({ x:fx, y:0, vy:0.8+Math.random()*0.5, sway:Math.random()*Math.PI*2, eaten:false, alpha:1 });
      }
    }
    // Eating while fishing restores a little stamina
    if(this.scene==='fishing'){
      this.state.stamina=Math.min(100,(this.state.stamina??0)+12);
      UIManager._updateStaminaBar(this.state);
    }
    UIManager.updateHUD();
    this.notify('投食！🍖 鱼们游来啦', 'success');
  },

  buyShopItemPearl(itemId){
    const item=SHOP_ITEMS_PEARL.find(x=>x.id===itemId); if(!item||item.maxOwn===0)return;
    const owned=this.state.inventory[itemId]||0;
    if(owned>=item.maxOwn){this.notify('已达购买上限','warning');return;}
    if((this.state.pearls||0)<item.price){this.notify(`珍珠不足（需要 ${item.price}🐚）`,'warning');return;}
    this.state.pearls-=item.price; this.state.inventory[itemId]=(owned+1);
    // 黄金鱼缸立即生效
    if(itemId==='golden_tank') this.notify('黄金鱼缸已激活！鱼缸容量+10 🏆','achievement');
    else this.notify(`购买了 ${item.name}！`,'success');
    AudioManager.sfxCoin();
    UIManager.updateHUD();
    UIManager._renderShop(this.state);
  },

  buyPearlFish(typeId, colorVariant){
    const stock=_getDailyPearlStock(this.state);
    const item=stock.find(x=>x.fishTypeId===typeId&&x.colorVariant===colorVariant);
    if(!item){this.notify('该鱼今日已售出','warning');return;}
    if((this.state.pearls||0)<item.pricePearl){this.notify(`珍珠不足（需要 ${item.pricePearl}🐚）`,'warning');return;}
    this.state.pearls-=item.pricePearl;
    const fish=new Fish(typeId,'basket'); fish.age=0; fish.colorVariant=colorVariant;
    fish.gender=Math.random()<0.5?'M':'F';
    this.state.basket.push(fish);
    this.state.addCollection(typeId, colorVariant);
    // remove from today's pearl stock so can't buy twice
    this.state.aquaStock.pearlItems=this.state.aquaStock.pearlItems.filter(x=>!(x.fishTypeId===typeId&&x.colorVariant===colorVariant));
    AudioManager.sfxCoin();
    this.notify(`购入了 ${FISH_TYPES[typeId]?.name}（${COLOR_VARIANT_LABELS[colorVariant]||colorVariant}）！`,'achievement');
    UIManager.updateHUD();
    UIManager._renderAqua(this.state);
  },

  claimBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='complete')return;
    this.state.coins+=order.reward; order.status='claimed';
    this.state.score+=Math.ceil(order.reward/10); UIManager.updateCityUI();
    // Hard bounties (rare/legendary fish) award 1 pearl
    const def=FISH_TYPES[order.fishTypeId];
    const pearlBonus=(def&&(def.rarity==='rare'||def.rarity==='legendary'))?1:0;
    if(pearlBonus){this.state.pearls=(this.state.pearls||0)+pearlBonus;}
    AudioManager.sfxSell();
    this.notify(`赏金领取！+${order.reward}🪙${pearlBonus?` +${pearlBonus}🐚`:''}  `, 'success');
    UIManager.updateHUD();
    if(UIManager.activeCityPanel==='bounty') UIManager._cityBounty(this.state);
  },

  acceptBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='available')return;
    order.status='accepted';
    AudioManager.sfxButton();
    this.notify('已接取任务，不会在刷新时被替换','success');
    UIManager.updateHUD();
    UIManager._renderBounty(this.state);
  },

  cancelBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='accepted')return;
    order.status='available'; order.progress=0;
    AudioManager.sfxButton();
    this.notify('已取消任务','info');
    UIManager._renderBounty(this.state);
  },

  claimFlashBounty(){
    const fb=_getFlashBounty(this.state);
    if(!fb||fb.status!=='complete') return;
    this.state.coins+=fb.reward;
    this.state.pearls=(this.state.pearls||0)+fb.pearls;
    fb.status='claimed';
    AudioManager.sfxSell();
    this.notify(`⚡ 紧急委托奖励！+${fb.reward}🪙 +${fb.pearls}🐚`,'success');
    UIManager.updateHUD();
    UIManager._renderBounty(this.state);
  },

  moveToBreedRoom(colA_idx, colB_idx){
    const tankable = this.state.tankFish.filter(f=>f.def.tankable);
    const fA = tankable[colA_idx], fB = tankable[colB_idx];
    if(!fA||!fB){ this.notify('请选择两条鱼','warning'); return; }
    if(fA===fB){ this.notify('不能选同一条鱼','warning'); return; }
    if((fA.gender||'M')===(fB.gender||'M')){ this.notify('需要一雄(♂)一雌(♀)','warning'); return; }
    const MATURE_AGE = GROWTH_STAGES[1].minAge; // 300s = 小鱼阶段
    if((fA.age||0)<MATURE_AGE||(fB.age||0)<MATURE_AGE){
      const immature=[fA,fB].filter(f=>(f.age||0)<MATURE_AGE).map(f=>f.def.name).join('、');
      this.notify(`${immature} 还是幼鱼，需要成长到"小鱼"阶段才能繁育 🐟`, 'warning'); return;
    }
    const br = this.state.breedRoom;
    if(br.fishA||br.fishB){ this.notify('繁育室已有鱼，请先取回','warning'); return; }
    // Serialize and remove from tank
    const serialize = f => ({ type:f.type, genes:f.genes, colorVariant:f.colorVariant, gender:f.gender,
      generation:f.generation||1, birthScale:f.birthScale, age:f.age, level:f.level, xp:f.xp,
      tameness:f.tameness||0, parentA:f.parentA||null, parentB:f.parentB||null, rarity:f.def.rarity });
    br.fishA = serialize(fA);
    br.fishB = serialize(fB);
    br.since = Date.now();
    br.lastEggTime = 0;
    // Don't clear existing eggs — they keep hatching
    this.state.tankFish = this.state.tankFish.filter(f=>f!==fA&&f!==fB);
    UIManager._selectedBreed={a:null,b:null};
    this.notify(`${fA.def.name} 和 ${fB.def.name} 已送入繁育室 🌿`, 'success');
    UIManager.closePanel();
    this.switchScene('breed');
  },

  returnFromBreedRoom(which){
    const br = this.state.breedRoom;
    const data = which==='a' ? br.fishA : br.fishB;
    if(!data){ this.notify('繁育室没有这条鱼','warning'); return; }
    const f = new Fish(data.type);
    f.genes=data.genes; f.colorVariant=data.colorVariant; f.gender=data.gender;
    f.generation=data.generation||1; f.birthScale=data.birthScale||0.6;
    f.age=data.age||0; f.level=data.level||1; f.xp=data.xp||0;
    f.tameness=data.tameness||0;
    f.parentA=data.parentA||null; f.parentB=data.parentB||null;
    f.x=120+Math.random()*480; f.baseY=100+Math.random()*220; f.y=f.baseY;
    this.state.tankFish.push(f);
    if(which==='a') br.fishA=null; else br.fishB=null;
    this.notify(`${FISH_TYPES[data.type]?.name} 已放回鱼缸`, 'info');
    UIManager.updateHUD();
    if(this.scene==='breed') UIManager.refresh('breed');
  },

  feedFry(idx){
    const br = this.state.breedRoom;
    if(!br || !br.fry) return;
    const fry = br.fry[idx];
    if(!fry){ this.notify('找不到这条鱼苗','warning'); return; }
    const inv = this.state.inventory;
    if(!(inv.brine_shrimp > 0)){ this.notify('🦐 没有丰年虾！在商店购买（20金币/份）', 'warning'); return; }
    inv.brine_shrimp--;
    fry.fedCount = (fry.fedCount||0) + 1;
    if(fry.fedCount >= 5){
      if(this.state.basket.length >= 8){
        fry.fedCount = 4; // revert last feed, basket full
        this.notify('🧺 鱼篮已满！请先腾出空间', 'warning');
        UIManager.refresh('breed'); return;
      }
      const baby = new Fish(fry.type, 'basket'); baby.age = 0;
      baby.genes = fry.genes; baby.colorVariant = fry.colorVariant;
      baby.gender = fry.gender; baby.generation = fry.gen;
      baby.parentA = fry.parentA||null; baby.parentB = fry.parentB||null;
      this.state.basket.push(baby);
      br.fry.splice(idx, 1);
      this.state.addCollection(fry.type, baby.colorVariant);
      this.state.stats.bred++;
      const unlocked = this.state.checkAchievements();
      AudioManager.sfxBreed && AudioManager.sfxBreed();
      const def = FISH_TYPES[fry.type];
      if(fry.isMutation) setTimeout(()=>this.showRareCatch(baby,'🧬 基因突变！'),200);
      else this.notify(`✨ ${def?.name} 长大成幼鱼了！已移入鱼篮`, 'achievement');
      unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),500+i*400));
    } else {
      this.notify(`🦐 喂食了！还需 ${5-fry.fedCount} 次`, 'info');
    }
    UIManager.refresh('breed');
    UIManager.updateHUD();
  },

  _checkBreedRoom(){
    const br = this.state.breedRoom;
    if(!br) return;
    const now = Date.now();

    // Egg laying — only when both fish are present and under the 10-egg cap
    if(br.fishA && br.fishB){
      const season = getCurrentSeason();
      const sc = SEASON_CONFIG[season];
      const compat = getSpeciesCompatibility(br.fishA.type, br.fishB.type);
      const elapsed = now - (br.lastEggTime || br.since || now - 1);
      const interval = (10 + Math.random()*5)*60*1000 * sc.intervalMult * compat.intervalMult;
      if(elapsed >= interval){
        br.lastEggTime = now;
        const pending = (br.eggs||[]).filter(e=>!e.hatched).length;
        if(pending >= 10){
          this.notify('🥚 繁育室已有10枚卵，请等待孵化', 'info');
        } else {
          const count = Math.min(sc.eggMin + Math.floor(Math.random()*(sc.eggMax - sc.eggMin + 1)), 10 - pending);
          if(count === 0){
            this.notify(`${sc.icon} ${sc.name}季繁育不活跃，这次没有产卵`, 'info');
          } else {
            const genesA = br.fishA.genes || assignGenes(br.fishA.rarity||'uncommon');
            const genesB = br.fishB.genes || assignGenes(br.fishB.rarity||'uncommon');
            for(let i=0;i<count;i++){
              const offType = getBreedResult(br.fishA.type, br.fishB.type, compat.mutMult);
              const genes = breedGenes(genesA, genesB);
              const isMutation = offType!==br.fishA.type && offType!==br.fishB.type;
              br.eggs.push({
                genes, offType, isMutation,
                laidAt: now + i*3000,
                hatchAt: now + (5 + Math.random()*8)*60*1000 + i*3000,
                gen: Math.max(br.fishA.generation||1, br.fishB.generation||1) + 1,
              });
            }
            AudioManager.sfxBreed && AudioManager.sfxBreed();
            this.notify(`${sc.icon} 繁育室发现了 ${count} 枚鱼卵！`, 'achievement');
          }
        }
      }
    }

    // Hatch check — runs regardless of whether fish are still present
    const hatched = br.eggs.filter(e => !e.hatched && now >= e.hatchAt);
    for(const egg of hatched){
      egg.hatched = true;
      // Eggs hatch into fry, not directly into the basket
      if(!br.fry) br.fry = [];
      const fry = {
        type: egg.offType,
        genes: egg.genes,
        colorVariant: genesToVariant(egg.genes),
        gender: Math.random()<0.5?'M':'F',
        gen: egg.gen,
        fedCount: 0,
        isMutation: egg.isMutation,
        parentA: br.fishA ? { type:br.fishA.type, name:FISH_TYPES[br.fishA.type]?.name||'?', gender:br.fishA.gender, colorVariant:br.fishA.colorVariant, genes:br.fishA.genes } : null,
        parentB: br.fishB ? { type:br.fishB.type, name:FISH_TYPES[br.fishB.type]?.name||'?', gender:br.fishB.gender, colorVariant:br.fishB.colorVariant, genes:br.fishB.genes } : null,
      };
      br.fry.push(fry);
      AudioManager.sfxBreed && AudioManager.sfxBreed();
      const hatchMsg = egg.isMutation
        ? `🌟 基因突变！孵出了 ${FISH_TYPES[egg.offType]?.name} 鱼苗！喂丰年虾帮它长大`
        : `🐣 ${FISH_TYPES[egg.offType]?.name} 孵化为鱼苗！在繁育室用丰年虾喂养`;
      this.notify(hatchMsg, 'achievement');
      // Spawn hatch particles in breeding scene
      if(this.scene==='breed' && this.breeding) {
        const ea = this.breeding._eggAnim[br.eggs.indexOf(egg)];
        if(ea) this.breeding.spawnHatchParticles(ea.x, ea.y);
      }
    }
    br.eggs = br.eggs.filter(e => !e.hatched);
  },

  notify(msg, type='info'){
    const area=document.getElementById('notification-area');
    const el=document.createElement('div'); el.className=`notification notification-${type}`; el.textContent=msg;
    area.appendChild(el); requestAnimationFrame(()=>el.classList.add('show'));
    setTimeout(()=>{ el.classList.remove('show'); setTimeout(()=>el.remove(),400); },2600);
  },

  showRareCatch(fish, overrideLabel){
    const ov=document.getElementById('rare-catch-overlay'); if(!ov)return;
    const def=fish.def;
    const glowCol=def.glow||'rgba(218,119,242,0.7)';
    const rarityLabel={common:'普通',uncommon:'罕见',rare:'稀有',legendary:'传说'}[def.rarity]||def.rarity;
    const rarityColor=RARITY_COLORS[def.rarity]||'#fff';
    const defaultLabel=def.rarity==='legendary'?'✨ 传说渔获！':def.rarity==='rare'?'🌟 稀有渔获！':'🎉 渔获！';
    document.getElementById('rco-label').textContent=overrideLabel||defaultLabel;
    document.getElementById('rco-name').textContent=def.name;
    const rcorarity=document.getElementById('rco-rarity');
    rcorarity.textContent=`● ${rarityLabel}`;
    rcorarity.style.color=rarityColor;
    ov.style.setProperty('--rco-glow', glowCol);
    // Render fish to canvas
    const c=document.getElementById('rco-canvas');
    if(c){
      const ctx=c.getContext('2d'), W=c.width, H=c.height;
      ctx.clearRect(0,0,W,H);
      const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.7);
      bg.addColorStop(0,'rgba(12,28,56,0.95)'); bg.addColorStop(1,'rgba(2,4,16,0.98)');
      ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(W*0.62/fw, H*0.62/fh);
      ctx.save(); ctx.translate(W/2, H/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.5, genes:fish.genes||null, colorVariant:fish.colorVariant||'normal'};
      const drawDef=fish.genes?_getGeneDef(mockFish):def;
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, drawDef, fw, fh, {...mockFish, def:drawDef});
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      c.classList.remove('rco-anim');
      setTimeout(()=>c.classList.add('rco-anim'),50);
    }
    ov.classList.remove('hidden');
    setTimeout(()=>{ ov.classList.add('hidden'); }, def.rarity==='legendary'?3200:2200);
  },
};

/* ============================================
   TITLE SCREEN ANIMATION
   ============================================ */
let _titleRaf=null;

function _initTitleSlots(){
  const saves=SaveSystem.getAll(), el=document.getElementById('title-save-slots'); let html='';
  for(let i=1;i<=3;i++){
    const s=saves[i];
    if(s) html+=`<div class="title-slot filled" onclick="Game.loadSave(${i})"><div class="ts-slot-num">SLOT ${i}</div><div class="ts-name">${s.name}</div><div class="ts-date">${s.date}</div><div class="ts-stats">🐟${s.data.tankFish.length} · 🪙${s.data.coins||0} · 图鉴${Object.keys(s.data.collection).length}/${Object.keys(FISH_TYPES).length}</div></div>`;
    else html+=`<div class="title-slot empty" onclick="Game.newGame()"><div class="ts-slot-num">SLOT ${i}</div><div class="ts-new">— 新游戏 —</div></div>`;
  }
  el.innerHTML=html;
}

function _runTitleAnim(canvas, ctx){
  // Mix of common + rare + legendary for visual variety
  const TITLE_POOL=[1,2,3,4,5,6,7,8,9,10,11,12,18,19,20,21,24];
  const fish=Array.from({length:9},(_,i)=>{
    const typeId=TITLE_POOL[Math.floor(Math.random()*TITLE_POOL.length)];
    const f=new Fish(typeId);
    f.x=Math.random()*canvas.width; f.y=50+Math.random()*(canvas.height-100);
    f.baseY=f.y; f.vx*=(0.55+Math.random()*0.3)*(Math.random()<0.5?1:-1);
    f.birthScale=0.7+Math.random()*0.4; f.age=9999;
    return f;
  });
  // Light rays
  const rays=Array.from({length:5},(_,i)=>({
    x:canvas.width*(0.12+i*0.19), w:14+Math.random()*30, phase:Math.random()*Math.PI*2, alpha:0.04+Math.random()*0.05
  }));
  let t=0, last=performance.now();
  function frame(){
    const now=performance.now(), dt=Math.min((now-last)/1000,0.05); last=now; t+=dt;
    const W=canvas.width, H=canvas.height;
    // Deep sea gradient
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'#020a1a'); g.addColorStop(0.4,'#061528'); g.addColorStop(1,'#020810');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    // Shimmer bands
    ctx.save(); ctx.globalAlpha=0.035;
    for(let i=0;i<6;i++){
      const sy=((t*0.14+i*0.17)%1)*H;
      const sg=ctx.createLinearGradient(0,sy-16,0,sy+16);
      sg.addColorStop(0,'transparent'); sg.addColorStop(0.5,'rgba(80,190,255,1)'); sg.addColorStop(1,'transparent');
      ctx.fillStyle=sg; ctx.fillRect(0,sy-16,W,32);
    }
    ctx.restore();
    // Light rays from top
    ctx.save();
    for(const r of rays){
      const rx=r.x+Math.sin(t*0.22+r.phase)*20;
      const rg=ctx.createLinearGradient(rx,0,rx+r.w*0.4,H*0.8);
      rg.addColorStop(0,`rgba(180,230,255,${r.alpha+Math.sin(t*0.4+r.phase)*0.015})`);
      rg.addColorStop(1,'rgba(120,200,255,0)');
      ctx.fillStyle=rg; ctx.beginPath();
      ctx.moveTo(rx-r.w/2,0); ctx.lineTo(rx+r.w/2,0);
      ctx.lineTo(rx+r.w*1.8,H*0.8); ctx.lineTo(rx-r.w*0.6,H*0.8); ctx.fill();
    }
    ctx.restore();
    // Floating plankton dots
    ctx.save(); ctx.globalAlpha=0.18;
    for(let i=0;i<32;i++){
      const px=(i*79+t*5)%W, py=(i*43+Math.sin(t*0.28+i)*22)%(H*0.9)+H*0.05;
      const sz=0.6+Math.sin(t*1.6+i)*0.4;
      ctx.beginPath(); ctx.arc(px,py,sz,0,Math.PI*2); ctx.fillStyle='#4fc3c7'; ctx.fill();
    }
    ctx.restore();
    // Fish with sparkles
    for(const f of fish){
      f.phase+=dt; f.y=f.baseY+Math.sin(f.phase*0.8+f.id)*20; f.x+=f.vx*dt*60;
      if(f.x<-120)f.x=W+120; if(f.x>W+120)f.x=-120;
      drawFish(ctx,f,dt); _drawFishSparkles(ctx,f,t);
    }
    _titleRaf=requestAnimationFrame(frame);
  }
  frame();
}
function _stopTitleAnim(){ if(_titleRaf){cancelAnimationFrame(_titleRaf);_titleRaf=null;} }

/* ============================================
   BOOT
   ============================================ */
document.addEventListener('DOMContentLoaded', ()=>{ AudioManager.init(); Game.init(); });
