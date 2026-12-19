'use strict';
// AquaWorld — 内容：水域、商店、探索等级、悬赏、繁育结果
/* ============================================
   FISHING ZONES  (捕鱼区域)
   ============================================ */
const FISHING_ZONES = [
  { id:'river',    name:'河川',     sub:'淡水鱼的家园',           icon:'🌿', unlockScore:0,    locked:false, spawnFactor:0.8,  bgTop:'#0e2818', bgMid:'#1a5c30', fishPool:[1,13,14,15,25,31,32,33,34,35,38] },
  { id:'coastal',  name:'浅海滩涂', sub:'浅礁与珊瑚的乐园',       icon:'🏖️', unlockScore:200,  locked:false, spawnFactor:1.0,  bgTop:'#0b2e44', bgMid:'#1a6a8a', fishPool:[2,3,25,26,4,33,39,46,47,48,49,56,66,67] }, // V4-C: + 叶海龙 马鲛
  { id:'mangrove', name:'红树林',   sub:'热带丛林的秘境',         icon:'🌴', unlockScore:600,  locked:false, spawnFactor:1.1,  bgTop:'#0a1808', bgMid:'#1a4a20', fishPool:[13,15,16,17,28,7,32,34,36,37] },
  { id:'ocean',    name:'开放海洋', sub:'大洋深处的猎场',         icon:'🌊', unlockScore:800,  locked:false, spawnFactor:1.45, bgTop:'#060e20', bgMid:'#0a3060', fishPool:[3,29,5,11,21,30,49,50,51,52,53,54,55,56,58,67] }, // V4-C: + 马鲛
  { id:'tropical', name:'热带海域', sub:'珊瑚礁中的七彩宝藏',     icon:'🐠', unlockScore:1200, locked:false, spawnFactor:1.3,  bgTop:'#051520', bgMid:'#0a5040', fishPool:[2,6,4,18,8,24,22,39,40,41,42,43,44,45,46,51,54,61,62,63] }, // V4-C: + 镰鱼 箱鲀 蓝点魟
  { id:'polar',    name:'极地冰川', sub:'冰封之下的冷水精灵',     icon:'🧊', unlockScore:700,  locked:false, spawnFactor:1.6,  bgTop:'#051525', bgMid:'#1a4060', fishPool:[25,26,29,9,19,35,50,53,21,11,75,76] }, // V4-C: + 北极红点鲑 圆鳍鱼 — // V3-I: unlock 1800→700 — cod-heavy cold water pays ~3.4 coins/stamina, between 红树林 (~2.9) and 开放海洋 (~4.8), so it now opens between them (tools/sim_economy.js --bench); + 金枪鱼 / 鲨鱼, whose codex pages already list 极地冰川
  { id:'deep',     name:'深海',     sub:'黑暗深渊，顶级猎场',     icon:'🔦', unlockScore:2500, locked:false, spawnFactor:2.0,  bgTop:'#010206', bgMid:'#020818', fishPool:[10,23,27,30,22,55,57,58,59,69,70] }, // V4-C: + 银斧鱼 蝰鱼
  // V3-E: 远洋渔场 — trolling only (js/trolling.js). V7-G: opens once 开放海洋 is unlocked and 小鲸号 is repaired (unlockScore unused).
  { id:'offshore', name:'远洋渔场', sub:'开船拖钓，追逐远洋巨物', icon:'🚤', unlockScore:1000, locked:false, spawnFactor:1.5,  bgTop:'#04142c', bgMid:'#0b4a86', fishPool:[56,50,29,51,21,52,11,54,30,55,53] },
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
  offshore: {x:68, y:70, w:22, h:20}, // V3-E
};

/* ============================================
   SHOP ITEMS  (商场)
   ============================================ */
// V6-N: the first big purchases take a few days of saving — 碳素鱼竿 800 → 1200, 豪华鱼缸 800 → 1200, 精英鱼竿 1500 → 2200,
// 合金鱼竿 3000 → 4000, 大师鱼竿 12000 → 14000 (the sim's player bought the carbon rod on day 5, the elite rod on day 7).
const SHOP_ITEMS = [
  { id:'brine_shrimp',name:'丰年虾',   icon:'🦐', desc:'繁育室鱼苗饲料：每喂5次鱼苗长成幼鱼',           price:20, maxOwn:99 },
  { id:'fish_food',   name:'基础鱼粮', icon:'🍖', desc:'鱼缸里的鱼饿了就喂一把：吃饱了心情好、长得快、访客也多', price:15, maxOwn:99 },
  { id:'tank_light',  name:'鱼缸灯',   icon:'💡', desc:'鱼缸容量+2（上限3个，共+6）',         price:200, maxOwn:3 },
  { id:'lucky_bait',  name:'幸运鱼饵', icon:'🪱', desc:'捕捞场鱼出现更频繁（上限3个）',       price:120, maxOwn:3 },
  { id:'rare_rod',    name:'精英鱼竿', icon:'🎣', desc:'稀有鱼出现概率+20%',                   price:2200, maxOwn:1 },
  { id:'carbon_rod',  name:'碳素鱼竿', icon:'🎣', desc:'抛得更远，张力红区更晚到来',                     price:1200,  maxOwn:1 },
  { id:'alloy_rod',   name:'合金鱼竿', icon:'🎣', desc:'抛距+14%，更耐拉扯，收线更快',                  price:4000,  maxOwn:1 },
  { id:'master_rod',  name:'大师鱼竿', icon:'🎣', desc:'抛距+20%，张力容错大幅提升',                    price:14000, maxOwn:1 },
  { id:'legend_rod',  name:'传说鱼竿', icon:'🎣', desc:'最强鱼竿：抛距+25%，断线前多撑0.15秒',          price:30000, maxOwn:1 },
  { id:'smooth_reel', name:'顺滑渔轮', icon:'🌀', desc:'收线速度+15%',                                  price:600,   maxOwn:1 },
  { id:'pro_reel',    name:'专业渔轮', icon:'🌀', desc:'收线速度+28%',                                  price:2500,  maxOwn:1 },
  { id:'braided_line',name:'编织鱼线', icon:'🧵', desc:'进入红区后多撑0.2秒才断',                       price:450,   maxOwn:1 },
  { id:'titan_line',  name:'钛合金线', icon:'🧵', desc:'进入红区后多撑0.35秒才断',                      price:2200,  maxOwn:1 },
  { id:'glow_bait',   name:'夜光鱼饵', icon:'✨', desc:'咬钩更快，提竿窗口更宽',                        price:900,   maxOwn:1 },
  { id:'hook_sharp',  name:'锋利鱼钩', icon:'🪝', desc:'提竿判定窗口+15%',                              price:350,   maxOwn:1 },
  { id:'deluxe_tank', name:'豪华鱼缸', icon:'🏠', desc:'鱼缸额外容量+8（只购一次）',           price:1200, maxOwn:1 },
  { id:'deco_plant',  name:'翠绿水草', icon:'🌿', desc:'鱼缸被动收益+8%（最多3株）',           price:160, maxOwn:3 },
  { id:'deco_stone',  name:'奇幻礁石', icon:'🪨', desc:'鱼缸被动收益+12%（最多2块）',          price:300, maxOwn:2 },
  { id:'deco_coral',  name:'珊瑚丛',   icon:'🪸', desc:'鱼缸被动收益+18%（最多2株）',          price:480, maxOwn:2 },
  { id:'energy_bar',  name:'能量棒',   icon:'🍫', desc:'出海时吃一根：体力 +30',               price:60,  maxOwn:99 },
];
// Phase 7: tank decorations (布置模式). beauty / set mirror DECOR_DEFS in js/render/decor.js.
// Themes: 3+ pieces of one set placed → beauty bonus (珊瑚礁 / 雨林溪流 / 沉船遗迹).
SHOP_ITEMS.push(
  { id:'deco_moss',      name:'苔藓球',   icon:'🟢', category:'tank', beauty:4,  set:'stream', desc:'毛茸茸的绿球，美观 4 ·「雨林溪流」', price:120,  maxOwn:4 },
  { id:'deco_fern',      name:'铁皇冠',   icon:'🌿', category:'tank', beauty:8,  set:'stream', desc:'深绿的蕨叶轻轻摇，美观 8 ·「雨林溪流」', price:220,  maxOwn:3 },
  { id:'deco_driftwood', name:'沉木',     icon:'🪵', category:'tank', beauty:12, set:'stream', desc:'泡软了的老树根，美观 12 ·「雨林溪流」', price:260,  maxOwn:2 },
  { id:'deco_diver',     name:'小潜水员', icon:'🤿', category:'tank', beauty:10, set:'wreck',  desc:'铜头盔里会冒泡泡，美观 10 ·「沉船遗迹」', price:380,  maxOwn:1 },
  { id:'deco_anemone',   name:'海葵',     icon:'🌺', category:'tank', beauty:14, set:'reef',   desc:'触手随水流摇摆，美观 14 ·「珊瑚礁」', price:520,  maxOwn:2 },
  { id:'deco_lantern',   name:'海底灯笼', icon:'🏮', category:'tank', beauty:14, set:'wreck',  desc:'旧船灯，夜里会发出暖光，美观 14 ·「沉船遗迹」', price:650,  maxOwn:2 },
  { id:'deco_arch',      name:'石拱门',   icon:'🪨', category:'tank', beauty:18, set:'reef',   desc:'鱼最爱穿来穿去，美观 18 ·「珊瑚礁」', price:700,  maxOwn:1 },
  { id:'deco_chest',     name:'宝箱',     icon:'🧰', category:'tank', beauty:22, set:'wreck',  desc:'时不时打开，冒出一串气泡，美观 22 ·「沉船遗迹」', price:900,  maxOwn:1 },
  { id:'deco_clam',      name:'大砗磲',   icon:'🦪', category:'tank', beauty:30, set:'reef',   desc:'彩色外套膜的巨型贝壳，美观 30 ·「珊瑚礁」', price:1600, maxOwn:1 },
  { id:'deco_castle',    name:'城堡废墟', icon:'🏰', category:'tank', beauty:45, set:'wreck',  desc:'长满青苔的海底古堡，美观 45 ·「沉船遗迹」', price:2500, maxOwn:1 },
);

const SHOP_ITEMS_PEARL = [
  { id:'breed_boost',  name:'繁育催化剂', icon:'⚗️',  desc:'下一次产卵间隔减半（单次有效，产卵时消耗1个）',         price:3,  maxOwn:5 },
  { id:'lucky_gene',   name:'幸运基因液', icon:'🧬',  desc:'下一窝卵突变概率×2（单次有效，产卵时消耗1个）',       price:5,  maxOwn:3 },
  { id:'golden_tank',  name:'黄金鱼缸',   icon:'🏆',  desc:'鱼缸容量永久+10',                       price:25, maxOwn:1 },
  { id:'skin_slot',    name:'珍珠礼服',   icon:'🎨',  desc:'衣柜限定：缀满小珍珠的白色礼服，买下放进家里的衣柜', price:15, maxOwn:1 }, // V5-O: was a 「敬请期待」 placeholder; js/revival.js grants the wardrobe piece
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
// V5-O: bounties, the flash bounty and the market stock run on the save's game clock (js/core/clock.js),
// not the real date: a game day is ~20 real minutes and only ends when you sleep.
const BOUNTY_REFRESH_DAYS = 2;                 // the bounty board posts new orders every 2nd morning (06:00)
const BOUNTY_REFRESH_MS = BOUNTY_REFRESH_DAYS * 20 * 3600 * 1000; // ≈ one board's life in game ms (tools/sim_economy.js reads it)
const FLASH_BOUNTY_HOURS = 6;                  // a flash bounty lasts 6 game hours (06–12, 12–18, 18–24, 24–02)
function _gameNowMs() { return typeof _getGameMs === 'function' ? _getGameMs() : Date.now(); }
function _gameDay(gs) { return (gs && gs.clock && gs.clock.day) || (typeof Clock !== 'undefined' ? Clock.state().day : 1) || 1; }
/** Game ms of 06:00 on a game day. */
function _gameMorningMs(day) { return ((day - 1) * 1440 + (typeof CLOCK_DAY_START === 'number' ? CLOCK_DAY_START : 360)) * 60000; }

function _getBounties(gs) {
  const now=_gameNowMs();
  // V5-O: boards saved by older versions carry a real-time refreshAt — re-post them once on the game clock
  if(!gs.bounties||!gs.bounties.v5o||!gs.bounties.refreshAt||now>=gs.bounties.refreshAt){
    _refreshBounties(gs,now);
  }
  // migrate old status 'active' → 'available'
  for(const o of gs.bounties.orders) if(o.status==='active') o.status='available';
  return gs.bounties.orders;
}
function _refreshBounties(gs, now) {
  // Claimed orders are dropped so fresh bounties replace them; accepted/complete ones carry over.
  const kept=(gs.bounties?.orders||[]).filter(o=>o.status==='accepted'||o.status==='complete');
  const day=_gameDay(gs), nextRefresh=_gameMorningMs(day+BOUNTY_REFRESH_DAYS); // V5-O: every 2nd game morning
  const rng=_seededRand((day*7919+(now/60000|0))&0x7fffffff);
  // no legendaries (near-impossible orders) and only fish that can bite this season
  const season=typeof fishSpawnContext==='function'?fishSpawnContext().season:null;
  const inSeason=f=>{const s=typeof FISH_INFO!=='undefined'&&FISH_INFO[f.id]?.seasons;return !s||!season||s.includes(season);};
  const pool=Object.values(FISH_TYPES).filter(f=>f.catchable&&f.rarity!=='legendary'&&inSeason(f)&&v4cReachable(f.id,gs)); // V4-C: route-only fish wait for their route
  const usedIds=new Set(kept.map(o=>o.fishTypeId));
  const newOrders=[...kept];
  const need=3-newOrders.length;
  const evHint=typeof GameEvents!=='undefined'&&Game.state===gs?GameEvents.bountyHint():null; // V3-G: today's fish run / 黄鱼汛 species gets an order first
  for(let i=0;i<need;i++){
    const hinted=i===0&&evHint&&!usedIds.has(evHint)?pool.find(f=>f.id===evHint):null; // V3-G
    const eligible=hinted?[hinted]:pool.filter(f=>!usedIds.has(f.id));
    if(!eligible.length)break;
    const fish=eligible[Math.floor(rng()*eligible.length)];
    usedIds.add(fish.id);
    const count=fish.rarity==='common'?3+Math.floor(rng()*3):fish.rarity==='uncommon'?2+Math.floor(rng()*2):1;
    newOrders.push({fishTypeId:fish.id,count,reward:Math.ceil(fish.basePrice*count*(1.5+rng()*0.5)),progress:0,status:'available'});
  }
  gs.bounties={refreshAt:nextRefresh,orders:newOrders,v5o:1};
}

function _getFlashBounty(gs) {
  // V5-O: periods of FLASH_BOUNTY_HOURS game hours (old saves stored a real-time period → a new one is posted)
  const len = FLASH_BOUNTY_HOURS*3600*1000, now = _gameNowMs();
  const period = Math.floor(now / len);
  if(gs.flashBounty?.v5o && gs.flashBounty.period === period && gs.flashBounty.status !== 'expired') return gs.flashBounty;
  const rng = _seededRand((period * 137 + 53) & 0x7fffffff);
  const pool = Object.values(FISH_TYPES).filter(f => f.catchable && (f.rarity==='uncommon'||f.rarity==='rare') && v4cReachable(f.id, gs)); // V4-C
  const fish = pool[Math.floor(rng() * pool.length)];
  const count = fish.rarity==='uncommon' ? 2+Math.floor(rng()*2) : 1;
  gs.flashBounty = {
    period, fishTypeId:fish.id, count,
    reward: Math.ceil(fish.basePrice * count * 5),
    pearls: fish.rarity==='rare' ? 2 : 1,
    progress: 0, status:'available', v5o: 1,
    expiresAt: (period+1) * len, // game ms
  };
  return gs.flashBounty;
}

function _getDailyAquaStock(gs) {
  const today='D'+_gameDay(gs); // V5-O: one stock per game day
  if(gs.aquaStock?.date===today) return gs.aquaStock.items;
  const rng=_seededRand(_strHash('aqua-stock|'+today)); // V5-O: hashed (consecutive day keys differ by one char)
  const buyable=Object.values(FISH_TYPES).filter(f=>f.catchable&&f.rarity!=='legendary'&&!(f.id>60&&FISH_INFO[f.id]&&FISH_INFO[f.id].routes)); // V4-C: the voyage-route species are never sold at the market
  const items=buyable.map(def=>{
    const pool=Object.entries(_CV_WEIGHTS).map(([k,v])=>({k,w:v[def.rarity]||0}));
    const total=pool.reduce((s,x)=>s+x.w,0);
    let r=rng()*total, variant='normal';
    for(const {k,w} of pool){ r-=w; if(r<=0){variant=k;break;} }
    return {fishTypeId:def.id, colorVariant:variant};
  });
  // bought: fishTypeIds already purchased today (each stock entry sells once per day)
  // keep today's pearl stock (and its sold-out state) when the coin stock regenerates
  const prev=gs.aquaStock||{};
  gs.aquaStock={date:today, items, bought:[], pearlDate:prev.pearlDate||null, pearlItems:prev.pearlItems||[]};
  return items;
}

// Phase 9C balance: aqua-market (龟婆婆) buy prices by rarity (× colour-variant multiplier). Kept above what
// the same fish sells for fresh on the best market day, so buy-and-flip never pays; growing one up still can.
const AQUA_BUY_PRICES = { common: 40, uncommon: 180, rare: 600 };
const PEARL_LEGEND_PRICE = 100; // a legendary from the pearl stall: a late-game treat (was 40)
// Legendary offspring (BREED_CHART legend routes and the 25% rare-pair roll) need a parent of this generation:
// wild-caught rares alone cannot breed a legend in a week (plan §5: first legendary around day 30).
const LEGEND_MIN_GEN = 3;
/** Why a legend route cannot hatch a legend yet (null = it can). Legends also wait for chapter 6 (grandpa's pages). */
function legendBreedLock(parentGen) {
  if (parentGen < LEGEND_MIN_GEN) return `亲鱼要养到第${LEGEND_MIN_GEN}代`;
  const st = typeof Game !== 'undefined' && Game.state && Game.state.story;
  if (st && typeof st === 'object' && (!st.ch6 || st.ch6.stage === 'invited')) return '传说的秘密还没有揭开';
  return null;
}
/** The 25% "a rare pair sometimes hatches a 幻彩鱼" surprise only opens after chapter 6 (the recipe comes first). */
function legendSurpriseOpen() {
  const st = typeof Game !== 'undefined' && Game.state && Game.state.story;
  return !(st && typeof st === 'object') || ['grown', 'done'].includes(st.ch6?.stage);
}
/** Aqua-market price of a stall fish: rarity price × its real gene value (never below the old variant table). */
function aquaBuyPrice(gs, typeId, variant) {
  const def = FISH_TYPES[typeId]; if (!def) return 99;
  let vm = COLOR_VARIANT_PRICE_MULT[variant] || 1;
  try { vm = Math.max(vm, Genetics2.valueMultiplier(genomeForVariant(typeId, variant, _aquaSeed(gs, typeId, false)))); } catch (e) { /* legacy */ }
  return Math.ceil((AQUA_BUY_PRICES[def.rarity] || 99) * vm);
}

function _getDailyPearlStock(gs) {
  const today='D'+_gameDay(gs); // V5-O: one stock per game day
  if(gs.aquaStock?.pearlDate===today) return gs.aquaStock.pearlItems||[];
  const rng=_seededRand(_strHash('aqua-pearl|'+today)); // V5-O
  // 1 legendary fish + 1 rare fish with guaranteed fancy variant
  // V6-T: every species is tankable now; the pearl stall keeps to home-tank species (no tuna / whale shark in a bag)
  const legendaries=Object.values(FISH_TYPES).filter(f=>f.rarity==='legendary'&&fishHabitat(f)==='home');
  const rares=Object.values(FISH_TYPES).filter(f=>f.rarity==='rare'&&fishHabitat(f)==='home');
  const fancyVariants=['sparkle','iridescent','gradient','skeleton'];
  const lIdx=Math.floor(rng()*legendaries.length);
  const rIdx=Math.floor(rng()*rares.length);
  const vIdx=Math.floor(rng()*fancyVariants.length);
  const items=[
    {fishTypeId:legendaries[lIdx]?.id||12, colorVariant:'iridescent', pricePearl:PEARL_LEGEND_PRICE},
    {fishTypeId:rares[rIdx]?.id||8,         colorVariant:fancyVariants[vIdx], pricePearl:12},
  ].filter(x=>FISH_TYPES[x.fishTypeId]);
  if(!gs.aquaStock) gs.aquaStock={date:null,items:[],bought:[]}; // date:null so the coin stock still generates
  gs.aquaStock.pearlDate=today; gs.aquaStock.pearlItems=items;
  return items;
}

// Genome seed of a market fish: the bag preview and the fish you take home are the same individual.
function _aquaSeed(gs, typeId, pearl){
  const aq=gs&&gs.aquaStock||{};
  return _strHash(`${pearl?aq.pearlDate:aq.date}|${pearl?'P':''}${typeId}`);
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

function getBreedResult(a, b, mutMult=1, parentGen=LEGEND_MIN_GEN) {
  const key = `${Math.min(a,b)}-${Math.max(a,b)}`;
  const young = !!legendBreedLock(parentGen); // phase 9C: legends need an old line (and chapter 6)
  const res = BREED_CHART[key];
  if (res && !(young && FISH_TYPES[res]?.rarity === 'legendary')) return res;
  if (res) return Math.random() < 0.5 ? a : b; // a legend route with too young a line: like one parent
  const r = Math.random();
  if (r < Math.min(0.10 * mutMult, 0.80)) {
    // 突变：随机可繁育物种，稀有度越高概率越低
    const pool = Object.values(FISH_TYPES).filter(f => fishHabitat(f) === 'home' && !(young && f.rarity === 'legendary')); // V6-T: was f.tankable — a mutation never hatches a big-tank giant
    const wt = { common:8, uncommon:5, rare:2, legendary:1 };
    const total = pool.reduce((s,f)=>s+(wt[f.rarity]||1),0);
    let roll = Math.random()*total;
    for(const f of pool){ roll-=wt[f.rarity]||1; if(roll<=0)return f.id; }
    return pool[pool.length-1].id;
  }
  // 传说触发保留
  const ro = { common:0, uncommon:1, rare:2, legendary:3 };
  const max = Math.max(ro[FISH_TYPES[a].rarity], ro[FISH_TYPES[b].rarity]);
  if (max >= 2 && !young && legendSurpriseOpen() && Math.random() < 0.25) return 12;
  // 随父或随母
  return r < 0.55 ? a : b;
}

/* ============================================
   PHASE 6 — TOWN: NPCs, dialogue, dream-fish quests, shop tabs, sea chart
   ============================================ */
// Lines: {name} = the cat's name. Pools are picked by context in js/npc.js (NPC.line).
//   first · tod.{morning,noon,evening,night} · wx.{rainy,storm,fog,cloudy,sunny} · season.{spring…}
//   ch1 (tutorial running) · ch2 (dream-fish chapter running) · friend[level 0..5] · chat
//   gift.{love,like,ok,done} · catReply (the cat answers sometimes) · levelUp
const NPCS = {
  octopus: {
    id: 'octopus', name: '章鱼店长', role: '商场老板 · 话痨', scene: 'shop', place: '商场',
    loves: [2, 23], likes: [6, 3, 26], // 小丑鱼 海参 | 蝴蝶鱼 鲳鱼 比目鱼
    lines: {
      first: ['哎呀呀！新面孔！你就是老海的外孙{name}吧？八只手都欢迎你！', '欢迎光临！鱼竿鱼饵鱼粮能量棒，八只手同时给你拿！'],
      tod: {
        morning: ['早上好！刚进的货还带着露水呢～', '一大早就来啦？早起的猫咪有鱼吃！'],
        noon: ['中午好！我刚用三只手吃完饭，还有五只手可以招呼你。', '午安～要不要来根能量棒，下午钓鱼更有劲！'],
        evening: ['傍晚啦，打烊前最后一波优惠……开玩笑的，价格不变！', '晚霞真好看，像我刚喝完的橘子汁。'],
        night: ['这么晚还没睡？小心船长又要背你回家哦。', '夜猫子！不过你本来就是猫……'],
      },
      wx: {
        rainy: ['下雨天鱼儿爱咬钩，要不要多带点鱼饵？', '雨天生意冷清，陪我聊会儿嘛～'],
        storm: ['外面打雷了！我把八只手都缩起来了……', '暴风雨天还出海？买根钛合金线吧，安心！'],
        fog: ['起雾了，我连自己的第八只手都看不见。', '雾天适合宅在店里清点库存……一、二、三、八！'],
        sunny: ['大晴天！最适合把墨汁晒干了——不是，最适合钓鱼！'],
        cloudy: ['阴天也不错，太阳太大我会脱水的。'],
      },
      season: {
        spring: ['春天到了，水草都在发芽，鱼缸也要换新装！'], summer: ['夏天好热，我在店里放了一大盆海水，偶尔泡一下。'],
        autumn: ['秋天鱼儿长得肥，鱼竿要结实一点哦。'], winter: ['冬天冷，我织了八只手套，你要不要一只？'],
      },
      ch1: ['先去码头找铁钩船长吧，他教钓鱼可凶了，但人不坏。'],
      ch2: ['听说海獭博士找你？那家伙整天对着显微镜傻笑。'],
      friend: [
        ['看看嘛看看嘛，不买也可以看！'],
        ['你又来啦！我就知道你会回来的～'],
        ['今天进了新货，第一个告诉你！'],
        ['你是我最喜欢的顾客！别告诉其他顾客哦。'],
        ['我们算是老朋友了吧？用八只手里的四只跟你击掌！'],
        ['{name}，有你在，这个小镇热闹多了。真心的，八只手发誓！'],
      ],
      chat: ['你知道吗？我能同时给八位客人找零！虽然店里从来没有八位客人。', '好鱼竿抛得更远，远处水深，大鱼也多。', '渔轮越顺滑，收线越快，鱼还没反应过来就上岸啦！', '鱼缸里的鱼也要吃饭，鱼粮别忘了囤。', '龟婆婆的市场今天进了什么好鱼？我也想去看看。'],
      gift: {
        love: ['哇——这是给我的？！我要把它挂在店门口炫耀三天！', '和我一样爱笑的鱼！谢谢你，{name}！'],
        like: ['谢谢！我用八只手一起收下啦～', '好漂亮的鱼，我会好好照顾它的。'],
        ok: ['谢谢你想着我，心意收到啦！'],
        done: ['今天已经收过你的礼物啦，再收我会不好意思的～'],
      },
      catReply: ['（八只手……好厉害）', '店长今天也好有精神喵。', '下次一定买！', '能量棒是什么口味的？'],
      levelUp: '这是我的私房珍珠，送给你！',
    },
  },
  turtle: {
    id: 'turtle', name: '龟婆婆', role: '水族市场 · 懂行情', scene: 'aqua', place: '水族市场',
    loves: [7, 15], likes: [1, 13, 24], // 锦鲤 草金鱼 | 金鱼 孔雀鱼 草海马
    lines: {
      first: ['哦哟，是老海家的小猫吧？长得跟你外公说的一模一样。慢慢看，不着急。', '孩子，来市场看鱼啊？婆婆在这儿摆摊五十年了。'],
      tod: {
        morning: ['早啊孩子，吃过早饭了吗？', '清早的鱼最精神，挑鱼要趁早。'],
        noon: ['日头正好，坐下歇歇脚吧。', '中午了，婆婆打个盹……哦，你来啦。'],
        evening: ['天快黑了，买完早点回家，别让鱼在袋子里闷着。', '傍晚的行情最稳，婆婆不骗人。'],
        night: ['这么晚了还出来？婆婆给你留了盏灯。', '夜里风凉，多穿点。'],
      },
      wx: {
        rainy: ['下雨了，鱼价要涨咯。', '雨天适合在家看鱼，听雨声。'],
        storm: ['打雷天别出海，婆婆会担心的。'],
        fog: ['雾这么大，你外公以前也最爱在雾天出海……'],
        sunny: ['好天气，鱼缸也要晒晒太阳……隔着窗户就行。'],
        cloudy: ['阴天不冷不热，最适合鱼儿换水。'],
      },
      season: {
        spring: ['春天是繁殖的季节，鱼儿最容易产卵。'], summer: ['夏天水温高，鱼缸别放太多鱼。'],
        autumn: ['秋天的锦鲤最好看，红得像枫叶。'], winter: ['冬天鱼儿懒，产卵也慢，不要着急。'],
      },
      ch1: ['先把第一条鱼养进缸里，水族馆就算开张啦。'],
      ch2: ['海獭那孩子找你帮忙？他是个好孩子，就是话说得太快。'],
      friend: [
        ['看中哪条就跟婆婆说。'],
        ['又来看婆婆啦，好孩子。'],
        ['婆婆给你挑的都是精神的鱼。'],
        ['你跟你外公一样，看鱼的眼神特别温柔。'],
        ['你外公年轻时也常坐在这儿，听婆婆唠叨。'],
        ['{name}，你就像婆婆的亲孙子一样。常来坐坐。'],
      ],
      chat: ['行情箭头往上，说明这类鱼最近好卖。', '白化、荧光这些稀罕性状，市场上价钱翻倍。', '鱼和人一样，要慢慢养，急不得。', '鱼苗要喂丰年虾，吃饱五顿就长大了。', '世代越多的鱼，血统越纯，越值钱。'],
      gift: {
        love: ['哎呀，这条鱼……跟你外公当年送我的一模一样。谢谢你，孩子。', '好孩子，婆婆最喜欢这种鱼了。'],
        like: ['真是懂事的孩子，婆婆收下了。'],
        ok: ['谢谢你惦记婆婆。'],
        done: ['今天已经收过啦，你自己留着吧。'],
      },
      catReply: ['婆婆的眼镜好圆喵。', '谢谢婆婆！', '我会好好照顾它们的。', '婆婆要注意身体哦。'],
      levelUp: '这颗珍珠婆婆藏了好多年，给你吧。',
    },
  },
  captain: {
    id: 'captain', name: '铁钩船长', role: '码头 · 钓鱼导师', scene: 'bounty', place: '赏金猎人',
    loves: [21, 30], likes: [29, 11, 22], // 金枪鱼 旗鱼 | 鲑鱼 鲨鱼 蝠鲼
    lines: {
      first: ['哟，小猫！老海那家伙终于舍得让你来了。悬赏令都在板子上，挑一张！', '新来的？看板子上的悬赏，完成了有赏金拿！'],
      tod: {
        morning: ['早！潮水正好，今天是出海的好日子！', '太阳刚出来就来看悬赏？有出息！'],
        noon: ['中午了，鱼都在打瞌睡，你可别也睡着。', '吃饱了才有力气收线！'],
        evening: ['傍晚出海更累，体力省着点用。', '晚霞红，明天晴。老水手的经验。'],
        night: ['大半夜还在外面晃？两点前给我回家睡觉！', '夜里的海可不好惹，小猫。'],
      },
      wx: {
        rainy: ['下雨好啊！雨天稀有的鱼更爱冒头。', '一点小雨，算不上天气。'],
        storm: ['暴风雨！稀有鱼多，但浪也大，自己掂量。', '这种天气出海……我年轻时也干过，哈哈哈！'],
        fog: ['大雾天稀有鱼最多，可是看不清浮漂，眼睛放亮点。'],
        sunny: ['大晴天，适合钓些普通的鱼练手。'],
        cloudy: ['阴天，不好不坏。'],
      },
      season: {
        spring: ['开春了，河川的鱼都醒了。'], summer: ['夏天的海最热闹，热带海域鱼多。'],
        autumn: ['秋天的鱼最肥！'], winter: ['冬天去极地冰川？带够能量棒。'],
      },
      ch1: ['浮漂一沉就提竿！收线时盯着张力条，别进红区！'],
      ch2: ['海獭博士？那小子晕船，所以只能在岸上研究鱼。哈哈哈！'],
      friend: [
        ['哼，悬赏令自己看。'],
        ['还算有点样子了，小猫。'],
        ['你钓鱼的架势，越来越像你外公了。'],
        ['我这条铁钩，是年轻时跟一条大鲨鱼搏斗留下的。只跟你说哦。'],
        ['有你在码头，老头子我也放心了。'],
        ['{name}，你是我见过最好的钓手。……别告诉你外公我这么说。'],
      ],
      chat: ['悬赏完成后记得回来领钱，别傻站着。', '紧急委托时间有限，有空就去做。', '探索分越高，能去的海域越远。', '体力不够就小憩一下，每次出海一次。', '晚上出海体力消耗是平时的好几倍，别逞强。'],
      gift: {
        love: ['好家伙！这么大的鱼！今晚酒馆我请客！', '哈哈哈！你这只小猫，真有本事！'],
        like: ['不错的鱼！我收下了。'],
        ok: ['……谢了。'],
        done: ['今天的已经收过了，留着卖钱吧。'],
      },
      catReply: ['船长的钩子好亮喵……', '是，船长！', '我下次会钓更大的！', '船长其实很温柔喵。'],
      levelUp: '拿着，这是老水手的幸运珍珠。',
    },
  },
  otter: {
    id: 'otter', name: '海獭博士', role: '海洋研究所 · 基因导师', scene: 'lab', place: '海洋研究所',
    loves: [12, 20, 24], likes: [23, 26, 9], // 幻彩鱼 翻车鱼 草海马 | 海参 比目鱼 斗鱼
    lines: {
      first: ['啊！你来啦！我是海獭博士，研究鱼类遗传学的！你外公是我最好的合作伙伴！', '欢迎来到海洋研究所！小心别踩到我的贝壳收藏。'],
      tod: {
        morning: ['早安！昨晚的实验数据……啊，我又熬夜了。', '早上好！显微镜和咖啡都准备好了！'],
        noon: ['午安！我刚发现孔雀鱼的尾巴有六种形状……啊不对，是五种。', '中午了吗？我还以为是早上。'],
        evening: ['傍晚了，实验室的灯快要亮起来啦。', '黄昏时的鱼颜色最好看，适合观察。'],
        night: ['夜深了还在研究所……你和我一样是科学家体质！', '晚上的海面会发光，那是荧光浮游生物哦。'],
      },
      wx: {
        rainy: ['雨天最适合在室内做实验！', '下雨了，我的贝壳收藏要收进来……'],
        storm: ['打雷！我的显微镜要拔掉插头！', '暴风雨天，深海里的生物会浮上来，很有研究价值。'],
        fog: ['雾天，听说幽灵性状的鱼更常见……只是传说。'],
        sunny: ['晴天！适合观察金属性状的鳞片反光！'],
        cloudy: ['阴天光线柔和，正好给鱼拍照。'],
      },
      season: {
        spring: ['春天繁殖最快，是做育种实验的好季节！'], summer: ['夏天鱼卵孵化得快，要勤看繁育室。'],
        autumn: ['秋天产卵少一些，适合整理基因笔记。'], winter: ['冬天鱼儿几乎不产卵，耐心点哦。'],
      },
      ch1: ['等你的水族馆开张了，再来找我吧！'],
      ch2: ['第一个委托很简单：繁育出一条第2代的鱼就行！把一公一母放进繁育室吧。', '每条鱼都有两份基因，一份来自爸爸，一份来自妈妈！'],
      friend: [
        ['基因是很有趣的东西哦。'],
        ['你又来了！要不要看看我新画的基因图谱？'],
        ['你的鱼缸简直就是一座小型基因库！'],
        ['你外公当年也在这里做过实验……他一直在找一条鱼。'],
        ['你是我最得力的研究助手！'],
        ['{name}，也许有一天，我们能一起培育出传说中的幻彩鱼。'],
      ],
      chat: ['隐性性状要两份才会显现，比如白化、飘纱、迷你。', '两条都带着隐藏白化基因的鱼，生出白化宝宝的概率是 1/4！', '虎纹和霓纹各有一份时……会变成格纹！', '世代越高，说明这条血统被培育得越久。', '同一窝鱼苗也会长得不一样，因为有微小的多基因差异。', '每周我都会发布新的梦想鱼委托，记得常来看看！'],
      gift: {
        love: ['这、这是……！我可以拿它做研究吗？！太感谢了！', '天哪！这是极其珍贵的样本！'],
        like: ['好样本！我会好好观察记录的。', '谢谢你！我要给它建一份档案。'],
        ok: ['谢谢！每一条鱼都有研究价值。'],
        done: ['今天的样本已经够多啦，明天再来吧！'],
      },
      catReply: ['博士的眼镜在反光喵。', '基因……听起来好难喵。', '我会努力的！', '1/4 是多少条鱼喵？'],
      levelUp: '这是研究经费……啊不，是谢礼！收下吧！',
    },
  },
};
const NPC_HEART_PTS = [0, 3, 8, 15, 25, 40];   // friendship points needed for 0..5 hearts
const NPC_GIFT_PTS = { love: 5, like: 3, ok: 1 };

/* Dream-fish commissions (海洋研究所). Traits are GENE_TRAIT_LABELS keys (genes.js genomeTraits).
   tier 1 = dominant / common in the wild · 2 = recessive or uncommon · 3 = rare special or combo */
const DREAM_TRAITS = {
  vbars: 1, hstripe: 1, spots: 1, gradient: 1, lyre: 1, fan: 1, metallic: 1,
  reticulate: 2, marble: 2, calico: 2, veil: 2, giant: 2, mini: 2, white: 2, melanistic: 2, albino: 2,
  swallow: 3, glow: 3, ghost: 3, grid: 3, stargrad: 3, brocade: 3,
};
const DREAM_TRAIT_GROUP = { // at most one trait per group in a commission (never an impossible pair)
  vbars: 'pt', hstripe: 'pt', spots: 'pt', gradient: 'pt', reticulate: 'pt', marble: 'pt', calico: 'pt', grid: 'pt', stargrad: 'pt', brocade: 'pt',
  lyre: 'fn', fan: 'fn', veil: 'fn', swallow: 'fn', giant: 'sz', mini: 'sz',
  metallic: 'sp', albino: 'sp', glow: 'sp', ghost: 'sp', white: 'bc', melanistic: 'bc',
};
// Main-colour requirement ("主色为深蓝"): Genetics2.COLORS allele keys
const DREAM_COLORS = ['r', 'o', 'y', 'g', 'b', 'p', 'k', 't'];
const DREAM_WEEK_DAYS = 7;
const DREAM_RARE_ITEMS = ['breed_boost', 'lucky_gene']; // pearl-shop items the doctor sometimes adds
// Gene encyclopedia text (lab). key → { kind, how }
const GENE_TRAIT_INFO = {
  albino: { kind: '特殊', how: '隐性：两份白化基因 A/A 才会显现，身体变成粉白色。' },
  glow: { kind: '特殊', how: '隐性：F/F 时在黑暗中发出荧光。深海和热带更常见。' },
  ghost: { kind: '特殊', how: '隐性：H/H 时身体半透明，像幽灵一样。' },
  dragon: { kind: '特殊', how: '传说中的隐性性状 D/D：鳞片闪着金光，像龙一样。' },
  metallic: { kind: '特殊', how: '显性：只要有一份 M 就有金属光泽，两份更亮。' },
  melanistic: { kind: '主色', how: '隐性：两份墨黑 m/m，全身变成深墨色。' },
  white: { kind: '主色', how: '隐性：两份纯白 w/w，全身雪白。' },
  veil: { kind: '鳍型', how: '隐性：两份飘纱 v/v，尾鳍长长地飘起来。' },
  lyre: { kind: '鳍型', how: '显性：有一份长鳍 l 就能看到。' },
  fan: { kind: '鳍型', how: '显性：扇形的大尾巴。' },
  swallow: { kind: '鳍型', how: '组合：扇尾 f + 长鳍 l 各一份，变成燕尾！' },
  giant: { kind: '体格', how: '两份巨型 G/G：个头大一大圈。' },
  mini: { kind: '体格', how: '隐性：两份迷你 s/s，小小的一只。' },
  vbars: { kind: '花纹', how: '最强势的花纹：竖条虎纹。' },
  hstripe: { kind: '花纹', how: '强势：横向的霓虹条纹。' },
  spots: { kind: '花纹', how: '强势：豹斑点点。' },
  reticulate: { kind: '花纹', how: '中等：网状的鳞纹。' },
  marble: { kind: '花纹', how: '中等：大理石般的云纹。' },
  gradient: { kind: '花纹', how: '弱势：霞光般的渐变。' },
  calico: { kind: '花纹', how: '共显性：C/C 是三色花斑，只有一份时是淡斑。' },
  grid: { kind: '组合', how: '虎纹 V + 霓纹 H 各一份 → 格纹。' },
  stargrad: { kind: '组合', how: '霞染 G + 豹斑 S 各一份 → 星霞。' },
  brocade: { kind: '组合', how: '三色 C + 云石 R 各一份 → 锦云。' },
};

/* Shop tabs (商场). Rods / reels / lines are tiers: only the best owned one is active (fishing.js getFishingGear). */
const SHOP_TABS = [
  { id: 'feed', name: '饲料', icon: 'food', items: ['fish_food', 'brine_shrimp', 'energy_bar'] },
  { id: 'gear', name: '钓具', icon: 'fishing', items: ['carbon_rod', 'rare_rod', 'alloy_rod', 'master_rod', 'legend_rod', 'smooth_reel', 'pro_reel', 'braided_line', 'titan_line', 'lucky_bait', 'glow_bait', 'hook_sharp'] },
  { id: 'tank', name: '鱼缸', icon: 'tank', items: ['tank_light', 'deluxe_tank', 'deco_plant', 'deco_stone', 'deco_coral'] },
  { id: 'pearl', name: '珍珠', icon: 'pearl', pearl: true },
];
const SHOP_TIERS = { // slot → ids from low to high tier (same order as fishing.js _FISHING_GEAR_ITEMS)
  rod: { name: '鱼竿', ids: ['carbon_rod', 'rare_rod', 'alloy_rod', 'master_rod', 'legend_rod'] },
  reel: { name: '渔轮', ids: ['smooth_reel', 'pro_reel'] },
  line: { name: '鱼线', ids: ['braided_line', 'titan_line'] },
};

/* Sea chart (#zone-view): zone centres in chart units; landscape chart 1000×620, portrait 600×900.
   Every dotted route starts at the harbour (port). ZONE_MAP_POS above is kept for old callers. */
const ZONE_CHART = {
  land: { w: 1000, h: 620, port: { x: 120, y: 500 },
    pos: { river: { x: 255, y: 250 }, coastal: { x: 400, y: 485 }, mangrove: { x: 470, y: 170 }, ocean: { x: 640, y: 385 },
      tropical: { x: 800, y: 520 }, polar: { x: 830, y: 135 }, deep: { x: 905, y: 330 }, offshore: { x: 655, y: 200 } } },
  port: { w: 600, h: 900, port: { x: 95, y: 820 },
    pos: { river: { x: 140, y: 600 }, coastal: { x: 400, y: 730 }, mangrove: { x: 160, y: 385 }, ocean: { x: 430, y: 500 },
      tropical: { x: 450, y: 290 }, polar: { x: 150, y: 165 }, deep: { x: 440, y: 105 }, offshore: { x: 300, y: 250 } } },
};

/* ============================================
   PHASE 8 — DIVING (潜水)
   Gear lives in the shop category 'dive' (shop tab 潜水). Suits are tiers (SHOP_TIERS.suit):
   only the best owned one counts. Depth is world px / 40 = metres (js/scenes/dive.js).
   ============================================ */
SHOP_ITEMS.push(
  { id:'dive_basic', name:'潜水装备',   icon:'🤿', category:'dive', desc:'面镜、气瓶和脚蹼：可以去潜水了（氧气 60 秒，深 37 米）', price:300,  maxOwn:1 },
  { id:'dive_suit1', name:'轻便潜水服', icon:'🤿', category:'dive', desc:'氧气 +20 秒，可下潜到 50 米',              price:600,  maxOwn:1 },
  { id:'dive_suit2', name:'专业潜水服', icon:'🤿', category:'dive', desc:'氧气 +40 秒，可下潜到 62 米',              price:2800, maxOwn:1 },
  { id:'dive_suit3', name:'深渊潜水服', icon:'🤿', category:'dive', desc:'氧气 +70 秒，再深的海沟也去得了',          price:9000, maxOwn:1 },
  { id:'big_net',    name:'大号渔网',   icon:'🥅', category:'dive', desc:'潜水网兜能装 5 条鱼（原来 3 条）',         price:1500, maxOwn:1 },
  { id:'dive_lamp',  name:'潜水灯',     icon:'🔦', category:'dive', desc:'照亮深海和夜潜：没有它，深处几乎一片漆黑', price:1200, maxOwn:1 },
);
SHOP_TABS.splice(SHOP_TABS.findIndex(t => t.id === 'pearl'), 0, { id: 'dive', name: '潜水', icon: 'mask', category: 'dive' });
SHOP_TIERS.suit = { name: '潜水服', ids: ['dive_suit1', 'dive_suit2', 'dive_suit3'] };

/** Suit tiers: oxygen seconds and the deepest world y reachable (px; /40 = m). Index 0 = the basic set. */
const DIVE_SUITS = [
  { id: 'dive_basic', o2: 60,  depth: 1500 },
  { id: 'dive_suit1', o2: 80,  depth: 2000 },
  { id: 'dive_suit2', o2: 100, depth: 2500 },
  { id: 'dive_suit3', o2: 130, depth: 99999 },
];
const DIVE_COST = { stamina: 15, minutes: 45, blackoutStamina: 10 };
// Phase 9C: treasure chests refill after chestDays (clams after clamDays); coins = coinMin–coinMax × (1 + depth/chestDepth) × (1 + zone index × chestZone)
// V6-N: chest coins 25–70 → 12–30 and at most dayCoinCap treasure coins a day (chests + clams; the diary tins don't count):
// diving paid ~89 coins / stamina from chests alone (trolling ~35); a capped chest stays shut until tomorrow.
const DIVE_LOOT = { chestDays: 4, clamDays: 2, chestDepth: 2000, chestZone: 0.15, coinMin: 12, coinMax: 30, dayCoinCap: 120 };

/* Per-zone dive sites. w / floor: world size in px (floor = deepest point). net: species the net can catch
   (common / uncommon, small or medium). photo: large or rare creatures (camera only). jelly / eel: hazard
   counts. predator: a huge shadow passes now and then. currents: drift regions. school: [body, fin] colours. */
const DIVE_ZONES = {
  river:    { w: 3800, floor: 1250, net: [1, 13, 15, 14, 31, 32], photo: [19, 7, 38],         jelly: 0, eel: 1, predator: false, currents: 3, schools: 1, plant: 'reed',  school: ['#c9d6a0', '#7a8a5a'] },
  coastal:  { w: 4400, floor: 1500, net: [2, 3, 4, 26, 25, 39, 47, 56], photo: [22, 24, 46, 49],        jelly: 4, eel: 1, predator: false, currents: 2, schools: 2, plant: 'grass', school: ['#d9eef5', '#6aa0b8'] },
  mangrove: { w: 4000, floor: 1300, net: [13, 15, 16, 17, 28, 36, 37], photo: [19, 7, 34],         jelly: 2, eel: 2, predator: false, currents: 2, schools: 2, plant: 'root',  school: ['#e6e0a8', '#7f8a4a'] },
  tropical: { w: 4800, floor: 1750, net: [2, 4, 6, 5, 16, 44, 41], photo: [22, 8, 24, 18, 40, 42, 43, 45, 60],   jelly: 4, eel: 2, predator: false, currents: 2, schools: 3, plant: 'coral', school: ['#ffd45a', '#3f7fd8'] },
  ocean:    { w: 5200, floor: 2300, net: [3, 29, 5, 26, 56, 50], photo: [11, 21, 30, 22, 51, 52, 53, 54, 55, 60],  jelly: 6, eel: 2, predator: true,  currents: 3, schools: 2, plant: 'kelp',  school: ['#cfe2f2', '#5a7f9f'] },
  polar:    { w: 4600, floor: 2100, net: [25, 26, 29, 35],      photo: [9, 21, 11, 53],       jelly: 4, eel: 1, predator: true,  currents: 2, schools: 2, plant: 'kelp',  school: ['#e8f6ff', '#7fa8c8'] },
  deep:     { w: 5400, floor: 2900, net: [23, 28, 26, 57],      photo: [22, 30, 27, 10, 20, 58, 59], jelly: 8, eel: 3, predator: true, currents: 2, schools: 1, plant: 'tube',  school: ['#8fe8ff', '#2f6f8f'] },
};

/* 外公的日记 (grandpa's diary) fragments, hidden in old tin boxes at the dive sites.
   fx: x as a fraction of the site width; y: world depth (px, /40 = m). js/scenes/dive.js adds them to the diary tab. */
const DIVE_DIARY = [
  { id: 'd1', zone: 'river', fx: 0.30, y: 760, title: '第一次潜水',
    body: '今天第一次戴上面镜钻进河里。阳光一条一条地落下来，水草里有一道七彩的光一闪就不见了。老船长笑我眼花——可我知道我看见了。镇上的老人管它叫「幻彩鱼」。' },
  { id: 'd2', zone: 'coastal', fx: 0.55, y: 1180, title: '渔民的传说',
    body: '浅滩的老渔民说，幻彩鱼的鳞片会跟着心情变颜色：开心是金色，害怕是灰蓝。他说它从来不咬钩，「要找它，得先学会等」。' },
  { id: 'd3', zone: 'mangrove', fx: 0.62, y: 980, title: '根须间的鱼苗',
    body: '红树林的根须底下藏满了小鱼苗。原来小鱼要有地方躲，才敢慢慢长大。回家把鱼缸里的水草种密一点吧——心情好的鱼，才肯产卵。' },
  { id: 'd4', zone: 'tropical', fx: 0.24, y: 900, title: '颜色的秘密',
    body: '两条普普通通的红鱼，竟然生出了一条粉白的小鱼！海獭说，颜色会藏在看不见的地方，要两份才露出来。也许幻彩鱼也不是「钓」来的，而是一代一代「养」出来的？' },
  { id: 'd5', zone: 'tropical', fx: 0.78, y: 1520, title: '花纹的脾气',
    body: '和海獭对着显微镜看了一整夜：竖条纹总是比斑点更「霸道」，斑点又比渐变更霸道。弱的花纹不会消失，只是在等一个和它一样的伴。' },
  { id: 'd6', zone: 'ocean', fx: 0.40, y: 1380, title: '风暴那一夜',
    body: '那年的大风暴，船翻了。是铁钩一把把我拽上了他的船，他的手也是那晚伤的。他从来不提这件事。替我谢谢他，好吗？——还有，别告诉他我写了这个。' },
  { id: 'd7', zone: 'ocean', fx: 0.82, y: 2100, title: '另一个寻找者',
    body: '隔壁城那家连锁水族馆的老板也在找幻彩鱼。他想把它关进最大的展缸，卖最贵的门票。可鱼不是奖杯啊。等他来比水族馆的那天，要让他看看，一个好的水族馆是什么样子。' },
  { id: 'd8', zone: 'polar', fx: 0.50, y: 1900, title: '冰下的光',
    body: '冰层底下，有鱼在黑暗里自己发光。荧光、幽灵那样的性状都很害羞，要爸爸妈妈各给一份才会显现。我把它们的样子画在了下一页。' },
  { id: 'd9', zone: 'deep', fx: 0.36, y: 2200, title: '深渊的血脉',
    body: '深海的鱼身上带着别处没有的基因。把深渊里的鱼和浅海的鱼配成一对，小鱼就会继承那片黑暗里的光。七片海，七种颜色……我好像摸到线索了。' },
  { id: 'd10', zone: 'deep', fx: 0.74, y: 2750, title: '最后一页（未完）',
    body: '我想我终于明白了：幻彩鱼不是被钓上来的，是被「等」出来的。集齐七片海的颜色，让它们在同一个家里慢慢相遇——等你读到这里，就去问问海獭博士吧。后面的字，被海水晕开了……' },
];

/* ============================================
   PHASE 9B — STORY: chapters 3 (远洋), 5 (评比之夜), 6 (传说之鱼)
   Data only; the logic lives in js/chapters.js, js/contest.js and js/questlog.js.
   ============================================ */
// Chapter 3: grandpa's boat 「小鲸号」. Three parts, each tracked on the quest card.
const CH3_REPAIR = {
  coins: 800,             // 修船费 (paid in any number of instalments)
  scrap: 5,               // driftwood / scrap hooked while fishing
  scrapChance: 0.18,      // per landed catch at 河川 or 浅海滩涂, while the repair runs (V6: was 0.06 — players got stuck here)
  scrapPity: 6,           // …and at the latest on the 6th catch without one (V6: was 14)
  diveChance: 0.5,        // V6: a dive in those waters can turn one up too (chest or net), so divers aren't locked out
  scrapZones: ['river', 'coastal'],
  unlockZones: ['coastal', 'mangrove'],
  triggerDays: 3,         // game days after chapter 2 …
  triggerScore: 200,      // … or the first time the exploration score reaches this
  reward: { pearls: 3 },
};
// What turns up on the hook (each counts as one repair part). tone: colour of the little drawing.
const CH3_SCRAP_ITEMS = [
  { id: 'driftwood', name: '漂流木', note: '被海浪磨得光溜溜的，很结实', tone: '#b48a5a', kind: 'wood' },
  { id: 'plank', name: '老船板', note: '上面还有半个褪色的鲸鱼图案', tone: '#9c7650', kind: 'wood' },
  { id: 'rope', name: '旧缆绳', note: '缠着水草，晒干还能用', tone: '#c9b083', kind: 'rope' },
  { id: 'nails', name: '铜钉盒', note: '生了锈，但一颗都没少', tone: '#c08a4a', kind: 'box' },
  { id: 'wheel', name: '舵轮碎片', note: '船长说这可是好东西', tone: '#a0703e', kind: 'wheel' },
];

// Chapter 5: the town aquarium contest against 鲨老板.
const CH5_CONTEST = {
  stars: 3,               // aquarium stars needed to be challenged
  days: 7,                // contest night is 7 game days after the challenge (rematch: 7 more)
  minute: 1140,           // 19:00
  // 鲨老板's fixed score per category, +rivalStep for every rematch (he trains too)
  rival: { beauty: 55, rarity: 50, care: 55 }, rivalStep: 3,
  reward: { pearls: 10 },
  // category scores (0–100): 100·(1−e^(−x/k))
  kBeauty: 110,           // x = Aquarium.beauty().total
  kRarity: 260,           // x = Σ basePrice × valueMultiplier over the 8 most valuable tank fish
  codexFull: 30,          // care = 60% average mood + 40% codex (species caught / 30)
  repVisitors: 1.2,       // a champion aquarium draws 20% more visitors
  repPts: 3,              // …and every town friend likes you a bit more
};
// Judges: one per category (town animals). Portrait ids from js/render/portraits.js.
const CH5_JUDGES = [
  // says: before the scores · hi: the cat wins the category · lo: 鲨老板 wins it
  { id: 'mayor', name: '兔子镇长', cat: 'beauty', label: '布景之美', icon: 'coral', says: '咳咳，布景这一项，由本镇长来看。',
    hi: '嗯——这一缸的摆法，很有想法！', lo: '鲨老板那边的布景……确实气派。' },
  { id: 'turtle', name: '龟婆婆', cat: 'rarity', label: '珍稀鱼种', icon: 'sparkle', says: '好鱼坏鱼，婆婆一眼就认得。',
    hi: '哦哟，这几条可都是稀罕物。', lo: '孩子的鱼很精神，就是还少几条稀罕的。' },
  { id: 'otter', name: '海獭博士', cat: 'care', label: '用心照料', icon: 'heart', says: '我发誓绝对公正！心情和图鉴都算分！',
    hi: '鱼的心情指数好高！鳞片反光都不一样！科学！', lo: '唔……鱼儿们好像有点没精神，多喂喂它们吧。' },
];

// Chapter 6: grandpa's diary pages about the legend (shape: { id, step, title, body }).
// In this worktree the otter finds them in grandpa's old lab chest when chapter 6 starts.
// TODO(merge with the dive mode / chapter 4): if diving defines diary fragments found in underwater
// chests, map those fragments onto these ids in Chapter6.pagesFound() instead of handing all three over.
const CH6_DIARY_PAGES = [
  { id: 'legend1', step: 'metal', title: '会发光的鳞', body: '它的鳞不是染出来的颜色，是光。我试过几十种鱼，只有带着「金属光泽」的那些，鳞片里才藏着那种光。' },
  { id: 'legend2', step: 'gen', title: '老血统', body: '野生的鱼性子太急，光一闪就散了。要一代一代慢慢养，至少养到第三代，那道光才稳得住。' },
  { id: 'legend3', step: 'pair', title: '两条鱼的约定', body: '七彩神仙给它颜色，斗鱼给它骨气。让它们相遇吧——一条有光，一条有年头。剩下的，交给时间。' },
];
const CH6_SPECIES = { legend: 12, parents: [8, 9], minGen: 3 }; // BREED_CHART '8-9' → 12 幻彩鱼
const CH6_REWARD = { pearls: 20, coins: 2000 };

// 鲨老板 — rival chain-aquarium owner (smug but fair). Same line pools as the other town NPCs.
NPCS.shark = {
  id: 'shark', name: '鲨老板', role: '鲨鲨海洋世界 · 连锁老板', scene: null, place: '鲨鲨海洋世界',
  loves: [11, 19], likes: [30, 21, 18], // 鲨鱼 红龙鱼 | 旗鱼 金枪鱼 花罗汉
  lines: {
    first: ['鲨老板。名片拿好，镀金的。', '哟，老海家的小猫？久仰久仰——好吧，其实刚听说。'],
    tod: {
      morning: ['早起的鲨鱼有鱼吃。我已经开了三个会了。'], noon: ['午饭？我吃的是商务午餐，顺便谈完一个合同。'],
      evening: ['傍晚是水族馆的黄金时间，灯一开，客人就来了。'], night: ['这么晚还在忙？嗯，有前途。'],
    },
    wx: { rainy: ['下雨天客人都往室内跑，我的店今天又爆满了。'], storm: ['打雷天？我的西装是防水的。'], fog: ['雾天看不清招牌……我得换个更亮的。'], sunny: ['好天气，适合擦亮我的金名片。'], cloudy: ['阴天也挡不住我的光芒。'] },
    season: { spring: ['春季新品上架，我连夜换了五十缸水草。'], summer: ['夏天冷气开足，客人排到街角。'], autumn: ['秋天的鱼最肥，生意也是。'], winter: ['冬天搞个灯光节，你学着点。'] },
    ch5: ['七天后晚上七点，别迟到。', '评委看布景、看珍稀、看鱼开不开心。我可都准备好了。', '你的鱼看起来……挺有精神。哼，还行吧。'],
    friend: [['哼。'], ['还不错嘛，小猫。'], ['你家的鱼，我偷偷去看过两次。'], ['说实话，你外公是我入行的偶像。别说出去。'], ['下一家分店的设计，我想听听你的意见。'], ['{name}，你是我唯一服气的对手。']],
    chat: ['做生意要讲排面，养鱼要讲耐心。两样我都有。', '连锁店的秘诀？标准化！……不过你那种手作感，客人好像也很吃。', '我的西装是定做的，背鳍要单独开个洞。'],
    gift: { love: ['……这条鱼。你懂行。我收下了，谢谢。'], like: ['品味不错。'], ok: ['心意收到。'], done: ['今天收过了，我不收第二份。规矩。'] },
    catReply: ['（金名片好闪……）', '鲨老板的牙齿好白喵。', '我不会输的！'],
    levelUp: '一颗珍珠。礼尚往来。',
  },
};

// Chapter lines for the town NPCs (NPC.line picks L['ch' + n] while chapter n runs).
Object.assign(NPCS.captain.lines, {
  ch3: ['漂流木在河川和浅滩最常见，钓鱼时眼睛放亮点。', '小鲸号是你外公亲手刷的漆，那个蓝色，全镇独一份。', '修船的钱可以一点一点交，老头子不催你。'],
  ch5: ['那条大鲨鱼？哼，西装再亮，也比不上一缸开心的鱼。', '评比之前多喂喂鱼。鱼开心，评委也开心。'],
  ch6: ['幻彩鱼？你外公为它出过好多次海……这回，轮到你了。'],
});
Object.assign(NPCS.octopus.lines, {
  ch3: ['修船？我这儿有船漆！……开玩笑的，没有。但我有鱼饵！', '多钓鱼就能多捞漂流木，多钓鱼就要多买鱼饵，你看这逻辑多完美！'],
  ch5: ['评比？要不要买点装饰？美观度可是三项里的一项哦！', '鲨老板昨天也来了，一口气买走二十盆水草！我八只手都不够找零！'],
  ch6: ['传说之鱼？我听说它会发光，跟我的招牌一样亮！'],
});
Object.assign(NPCS.turtle.lines, {
  ch3: ['小鲸号啊……你外公当年开着它，带回来过一条会唱歌的鱼。婆婆没骗你。'],
  ch5: ['评比不是比谁的鱼贵，是比谁的鱼过得好。婆婆心里有数。', '那个鲨家的孩子，小时候也常蹲在婆婆摊前看鱼呢。'],
  ch6: ['幻彩鱼……你外公找了一辈子。孩子，慢慢来，别累着。'],
});
Object.assign(NPCS.otter.lines, {
  ch3: ['浅海和红树林有好多新物种！修好船记得带样本回来！拜托拜托！'],
  ch5: ['评分公式我已经推导出来了：布景、珍稀度、心情加图鉴！——呃，我是评委，我什么都没说。'],
  ch6: ['金属基因 M 是显性的，一份就能看到光泽！', '第3代以上的血统更稳定——至少你外公是这么写的！', '七彩神仙配斗鱼！配对表上写得清清楚楚！我激动得睡不着了！'],
});

/* ============================================
   V7-W dialogue — many more lines for the town residents, so a daily chat stays fresh.
   Same pool shapes as NPCS above (NPC.line in js/npc.js picks them by context). v7wLines appends in place
   and never replaces an array: js/npc_arcs.js / js/chapters910.js Object.assign their own chapter pools
   later, and js/harbor.js shares the harbor neighbours' arrays with NPCS.
   New pool: fest.{sakura, matsuri, croaker, icefest} — festival-day lines (GameEvents.festivalOn()).
   Every gameplay tip was checked against the code it describes (see the V7-W report).
   ============================================ */
/** V7-W: append lines to a dialogue table: arrays are extended, tier lists ([[…], […]]) index by index,
 *  objects recurse, missing keys are created. Returns L. */
function v7wLines(L, add) {
  if (!L || !add) return L;
  for (const k of Object.keys(add)) {
    const v = add[k];
    if (Array.isArray(v)) {
      if (!Array.isArray(L[k])) L[k] = [];
      if (v.length && Array.isArray(v[0])) v.forEach((a, i) => { if (!Array.isArray(L[k][i])) L[k][i] = []; L[k][i].push(...a); });
      else L[k].push(...v);
    } else if (v && typeof v === 'object') v7wLines(L[k] && typeof L[k] === 'object' ? L[k] : (L[k] = {}), v);
  }
  return L;
}
// V7-W dialogue: 章鱼店长
v7wLines(NPCS.octopus.lines, {
  first: ['新客人！先别急着买，让我用八只手给你介绍一圈！', '你身上有老海的味道……海风加鱼饵味！欢迎欢迎！'],
  tod: {
    morning: ['早！货架我擦了三遍，一只手负责一排！', '早起开店的章鱼有钱赚！今天第一单就交给你了？', '晨光照进店里，鱼粮袋子闪闪发亮，好像在说「买我」。', '早上出海前揣根能量棒，中午饿了就不用跑回家啦。'],
    noon: ['午休？章鱼不午休，章鱼只换一只手接着干活。', '中午太阳大，我把墨汁藏阴凉处了。……那不是商品！', '刚才鲨老板的店员来偷看价签，被我三只手挡出去了。', '午饭后最容易犯困，盯浮漂的时候别跟鱼一起打瞌睡。'],
    evening: ['傍晚了，我在数今天的进账……一、二、三……八。嗯，八枚！', '晚霞把招牌照得金灿灿的，真想天天开到这个点。', '收摊前囤点鱼粮吧？鱼缸里的鱼，夜里也会饿。', '明天一早，海边又会冒出闪闪的拾取点，捡东西不花体力！'],
    night: ['这么晚还来？我正准备八只手同时刷牙呢。', '夜里的码头好安静，只听得见我数硬币的声音。', '要打烊啦……不过熟客敲门，我永远留一只手开门。', '夜里出海特别费体力，两点前一定要回家睡觉！'],
  },
  wx: {
    rainy: ['雨天河川和红树林的淡水鱼最欢，咬口又多又快！', '雨打屋檐叮叮响，像收银台在响。……可惜不是。'],
    storm: ['打雷天我一紧张就喷墨，今天已经擦了三回地板。', '暴风雨天稀有鱼是多，可浪也大，钓线买结实点！'],
    fog: ['雾天稀有的鱼最多！老水手都这么说，我也这么卖！', '大雾里有客人进门，我还以为是一团会走路的棉花。'],
    sunny: ['晴天稀罕的鱼都躲着太阳，买点普通鱼饵就够啦！', '太阳这么好，我把八只手套全拿出来晒了。', '晴天生意好，门铃一直响，我快被叮叮叮淹没了。'],
    cloudy: ['阴天不晒不闷，最适合逛商场！……我是认真的。', '云厚厚的像一块大海绵，掉下来我就拿去擦货架。', '阴天的稀有鱼比晴天多一点，想出海就别犹豫。'],
  },
  season: {
    spring: ['春天鱼宝宝一窝接一窝，丰年虾要多囤点！', '樱花一开，我就把门口的灯笼换成粉色的。', '春天鱼儿都醒了，鱼竿也该上点油啦。', '春季第八天开始樱花钓鱼赛，鱼饵要提前备好哦！', '春风一吹，八只手都痒痒的，想去码头甩两竿。'],
    summer: ['夏天店里最好卖的是冰块，其次是我的笑容。', '夏日祭捞金鱼，纸网会破，手要轻，别在水里乱晃！', '夏天的台风天远洋会封海，船长都不出船。', '天太热，我泡在水桶里看店，客人来了喊一声！', '夏夜的码头最热闹，大家都在比谁的鱼大。'],
    autumn: ['秋天的大黄鱼汛一来，浅海滩涂全是金灿灿的！', '秋风把落叶吹进店里，我一天扫八遍，一只手一遍。', '秋天鱼产卵少了，想繁殖得趁早，或者多点耐心。', '秋季第二十天有评展会，报名费两百，我帮你记着！', '秋天傍晚钓带鱼的人多，码头上一排全是鱼竿。'],
    winter: ['冬天繁殖慢得像我找零钱，耐心等等吧。', '冰钓节在冰上凿洞，蓄力越满，鱼钩沉得越深！', '冬天我把八只手塞进一只大手套，结果打不开收银台。', '冬天雾多，雾天稀有鱼多，裹厚点出海吧！', '下雪天店里有热可可，进来暖暖手！第二杯收钱。'],
  },
  friend: [
    ['随便看！这些东西八只手都摸过，品质有保证！', '第一次来？鱼粮在左边，钓具在右边，我在中间！', '想要什么就说，没有的我也能从仓库翻出来……大概。', '幸运鱼饵最灵，就是有点贵，嘿嘿。', '鱼篮满了就抛不了竿，出海前记得回家整理哦。'],
    ['又见面啦！我记得你，上次在货架前站了好久。', '你外公以前也这样，站门口先看半天才进来。', '有你常来，我说话都更有劲了！……虽然本来就很有劲。', '今天的你看起来很会钓鱼。真的，我看人很准！', '要不要试试新到的钓线？摸摸不要钱！'],
    ['你知道吗，我一天说的话比八只手加起来还多。', '跟你聊天比数货还开心。嘘，别让货听见。', '新到了一批鱼饵，我第一个想到的就是你！', '你钓上来的那条大鱼，我在码头远远看见了！', '要是我说太多了，拍拍我第五只手，我就安静。'],
    ['你外公每次来都跟我砍价，砍完又多买两样。', '店里没人的时候，我就对着货架练习怎么招呼你。', '我只在紧张的时候喷墨。跟你聊天，从来不喷。', '鲨老板想挖我去他店里，我说：我的熟客在这儿！', '你外公说过，开店最要紧的不是货，是等人回来。'],
    ['{name}来了！八只手抢着跟你打招呼，打成结了。', '店里最好的位置，我想留给你钓的鱼。', '我早不把你当顾客了，你是家人！……价格照旧。', '你出海那天，我会多看几眼码头，看到船回来才放心。', '其实我最怕一个人看店。现在不怕了。'],
    ['{name}，谢谢你让这家店重新热闹起来。', '八把钥匙，我分你一把。店门随时为你开。', '全镇我最想见的，就是你推门的那一下。', '要是你外公看到现在的你，一定得意得直摇尾巴。', '八只手抱你一下！……别躲，就一下！'],
  ],
  chat: ['鱼缸的鱼吃饱了就不理鱼粮，剩下的会沉底变脏，少撒点！', '基础鱼粮一袋四撮，点哪儿撒哪儿，别全倒一个角落。', '丰年虾是喂鱼苗的，鱼缸里的大鱼不吃，别买错！',
    '看见水里游过的鱼没？往它附近抛竿，它多半会来咬！', '有时水里会游过一条闪闪的鱼，往它身边抛，准没错！', '你知道我为什么开商场吗？八只手，什么都想摸一摸！',
    '龟婆婆嫌我说话快，我嫌她说话慢，我俩加起来正好。', '海獭博士上周买了三十瓶贝壳胶，说是科研用的。我不信。', '船长买同一种钓线买了二十年，从来不换牌子。',
    '我最爱数东西：货、钱、客人、星星。今天的星星还没数。', '鲨老板昨天来买水草，走的时候顺走了我一支笔。'],
  gift: {
    love: ['我的最爱！你是不是偷看了我的日记？', '我要给它单独一个缸，就摆在收银台旁边！', '八只手都在发抖……太开心了，谢谢你！'],
    like: ['好鲜的海货！八只手一起给你点赞！', '这条品相好，要是摆在店里，起码这个数。（比了五只手）', '海里来的好东西！今天的好运气被你送来了！'],
    ok: ['收到！心意比鱼重，我掂量过了！', '送我的？那我回你一个笑容，八倍的！'],
    done: ['今天的礼物已经供在货架最上面啦，明天再来吧！', '再收下去我得开个「礼物专柜」了，明天吧～'],
  },
  catReply: ['店长的手好像又多了一只喵？', '（数了数）……真的是八只喵。', '我只是看看……真的只是看看喵。', '店长说话好快，耳朵转不过来了喵。'],
  ch1: ['船长凶归凶，教钓鱼可是全镇第一。快去吧！'],
  ch2: ['博士要你繁殖鱼？丰年虾我这儿有，鱼苗专用！'],
  ch3: ['漂流木只在河川和浅海滩涂钓得到，别跑错地方！'],
  ch5: ['评比那天别紧张，鱼看得出来你紧不紧张。我就看得出来。'],
  ch6: ['幻彩鱼要是真养出来了，第一个让我看！八只手发誓保密！'],
  fest: {
    sakura: ['樱花钓鱼赛比的是鱼的长短，鳜鱼和真鲷最吃香！', '樱花瓣飘进店里了，我决定不扫，让它们当装饰！'],
    matsuri: ['夏日祭！捞金鱼时别搅水，纸网一泡软就破啦！', '祭典上有人卖章鱼烧……等等，章鱼烧？！我抗议！'],
    croaker: ['黄鱼汛来啦！浅海滩涂的大黄鱼咬口好得不得了！', '黄鱼汛这几天鱼饵最好卖，八只手都在打包！'],
    icefest: ['冰钓节这几天，船长免费送大家去极地冰川！', '冰上钓鱼要戴手套，我借你一只……我有八只。'],
  },
});
// V7-W dialogue: 龟婆婆
v7wLines(NPCS.turtle.lines, {
  first: ['慢慢来，孩子，婆婆这摊子不会跑。', '你就是老海说的那只小猫啊……来，让婆婆好好看看。'],
  tod: {
    morning: ['露水还没干，鱼也刚醒，这会儿挑鱼正好。', '早上来的孩子有福气，婆婆给你挑条精神的。', '婆婆起得早，五十年都是这个点摆摊。', '早饭要吃饱，钓鱼才有力气。婆婆这儿有茶叶蛋。'],
    noon: ['晌午了，鱼也犯困，你看它们都不爱动。', '中午太阳好，婆婆把老花镜擦了三遍才看清价签。', '歇一歇吧，孩子。慢一点，日子才过得长。', '鱼价一天一个样，早上定了就不变，不用跑那么急。'],
    evening: ['天快黑了，婆婆要收摊啦，明天早点来。', '傍晚的风有鱼腥味，婆婆闻了五十年，闻不腻。', '夕阳照在鱼缸上，鱼都成了金色的，好看吧。', '傍晚出海的话，钓完早点回家，别贪黑。'],
    night: ['夜深了，婆婆眼神不好，看鱼全靠摸鳞片。', '这么晚还不睡，你外公年轻时也这样，被婆婆说了好多回。', '夜里海边那盏灯，是船长在看着码头。', '夜里鱼也要睡觉，别去敲鱼缸的玻璃哦。'],
  },
  wx: {
    rainy: ['下雨天，河里的鱼最活泛，婆婆年轻时常去河边。', '雨声好听，婆婆泡了壶茶，坐下听一会儿吧。'],
    storm: ['雷声大，婆婆把头缩进壳里了……你别笑。', '暴风雨天，你外公总说鱼多。婆婆只担心人。', '这么大的雨，婆婆的鱼都躲到水草后面去了。'],
    fog: ['雾天出海的人，要认得回来的路，看灯塔就好。', '雾天稀罕的鱼多，可你看不清，眼睛要尖一点。', '雾这么大，婆婆刚才跟一根柱子说了半天话。'],
    sunny: ['太阳好，婆婆晒晒壳，暖和。', '晴天鱼胆小，稀罕的不好钓，就钓点寻常的吧。', '天好的时候，记得把鱼缸玻璃擦一擦，鱼也想看清你。'],
    cloudy: ['阴天不晒，婆婆最喜欢这种天。', '阴天的鱼不躲不闹，挑鱼最准。', '云遮着太阳，像给天盖了床被子。'],
  },
  season: {
    spring: ['春天鱼下蛋最勤，一窝好几颗，繁育室要收拾好。', '樱花开的时候，河里的鳜鱼正肥。', '春天第一窝小鱼最可爱，婆婆每年都去看。', '开春了，婆婆的老腰也松快些了。', '鱼苗喂两顿就显出颜色，喂四顿就看得出花纹了。'],
    summer: ['夏天日头长，婆婆的摊子也开得晚一点。', '夏天的祭典，婆婆年轻时捞金鱼可厉害了。', '夏天出海要带帽子，你外公总是忘带。', '夏天河豚鼓起来像个球，可别拿它当球玩。', '夏天鱼下蛋比春天少一点，不过也不慢。'],
    autumn: ['秋风一起，婆婆就想起你外公出海的背影。', '秋天是大黄鱼的季节，浅滩上金黄金黄的。', '秋天有评展会，带自己养大的鱼去，婆婆给你助威。', '秋天下蛋少了，想配鱼要趁春天。', '秋天下过雨，河里会有大家伙出没……婆婆只见过一回。'],
    winter: ['冬天的繁育室冷清清的，婆婆陪你等春天。', '冬天雾多，婆婆的眼镜老是起雾。', '下雪了，婆婆给摊子挂了棉帘子，鱼也怕冷。', '冬天冰钓，鳕鱼和虹鳟最爱冷水。', '冬天夜长，婆婆早早收摊回家喝汤。'],
  },
  friend: [
    ['慢慢看，婆婆不催你。', '这条有点害羞，那条胆子大，你喜欢哪条？', '买鱼不急，先看它游得精不精神。', '卖鱼前先来看看行情，哪类鱼贵，婆婆这儿一目了然。', '第一次来市场吧？别怕，婆婆不咬人。'],
    ['你又来啦，婆婆认得你的脚步声。', '你挑鱼的样子，有点像你外公年轻时。', '今天带了什么鱼？给婆婆瞧瞧。', '你上次说的那条鱼，婆婆还记着呢。', '来，坐这个小板凳，你外公以前也坐这儿。'],
    ['婆婆给你留了条好鱼，谁问都没卖。', '你最近瘦了，是不是只顾钓鱼忘了吃饭？', '跟你聊天，婆婆的茶都多喝了一杯。', '婆婆记性不好，可你的名字记得牢牢的。', '鱼要慢慢养，朋友也是。'],
    ['你外公年轻时可调皮了，偷偷往婆婆茶里放小虾。', '婆婆壳上这道裂纹，是年轻时被浪打的，早不疼了。', '你外公说：「看鱼要蹲下来，跟它一样高。」', '摆摊五十年，见过好多猫，你是最用心的一个。', '纯血的鱼一代代配下去，到第五代会觉醒。婆婆见过，美得很。'],
    ['{name}，婆婆常想，是不是你外公派你来陪婆婆的。', '你来了，婆婆的茶就不凉了。', '婆婆这辈子最得意的，是认识了你们祖孙俩。', '以后婆婆走不动了，这摊子的鱼就托你照顾。', '你出海的日子，婆婆每天都往码头那边望一眼。'],
    ['好孩子，婆婆什么都不缺，就缺你常来坐坐。', '你外公要是看见你现在，准会笑出一脸褶子。', '{name}，你是婆婆的骄傲。', '婆婆给你织了条围巾……还差一点，再等婆婆几年。', '慢慢来，孩子。你已经做得很好很好了。'],
  ],
  chat: ['鱼白天吃饱了，夜里还会饿，睡前记得喂一把。', '鱼吃饱了会游开，那时就别撒了，剩下的会弄脏水。', '同一种鱼、同一种花纹配下去才算纯血，花纹一变就从头数。',
    '觉醒的鱼能卖两倍价钱，可婆婆劝你留一条在身边。', '鱼常被你摸摸，就不怕你了，你点它，它还会游过来蹭蹭。', '明天的行情，婆婆每晚都托人写在你的日结算上。',
    '章鱼那孩子话多，心眼好，你外公最爱跟他砍价。', '船长嘴硬心软，跟壳一样，敲一敲就知道。', '海獭博士买鱼从不砍价，只问一句「它几岁了」。', '鱼缸里的鱼心情好，来看的客人也多。'],
  gift: {
    love: ['池塘里又有伴了，婆婆替它们谢谢你。', '这颜色，这尾巴……婆婆年轻时池塘里就有这样的。', '好孩子，婆婆今晚要多看它几眼再睡。'],
    like: ['小小一条，精神得很，婆婆喜欢。', '这么漂亮的小家伙，婆婆给它找个好缸。', '看着它游，婆婆心里就亮堂。'],
    ok: ['你有这份心，婆婆就高兴。', '婆婆收下了，回头给你泡茶喝。'],
    done: ['一天一份就够了，孩子，留着自己用。', '今天收过啦，再收婆婆的摊子要放不下了。'],
  },
  catReply: ['婆婆的茶好香喵。', '我会慢慢来的，婆婆。', '（悄悄帮婆婆把小板凳摆正）', '婆婆讲故事最好听了喵。'],
  ch1: ['别急着卖第一条鱼，留着它，以后看着就想起今天。'],
  ch2: ['繁殖的事问海獭准没错。鱼苗记得喂丰年虾。'],
  ch3: ['小鲸号要修啦？那船的蓝色，婆婆一眼就认得。'],
  ch5: ['评比那天，婆婆坐在最前排给你看着。'],
  ch6: ['你外公追了一辈子的鱼……养它的时候别着急，孩子。'],
  fest: {
    sakura: ['樱花钓鱼赛啊，婆婆年轻时也去过，钓了条好长的鳜鱼。', '比赛比的是长短，挑大的钓，别心急。'],
    matsuri: ['夏日祭捞回来的金鱼，要好好养，它们也是一条命。', '婆婆的摊子今天挂了金鱼灯，好看吧。'],
    croaker: ['黄鱼汛的夜里，浅滩底下咕咕叫，那是大黄鱼在唱。', '黄鱼汛这几天大黄鱼好钓，价钱嘛，婆婆就不说了。'],
    icefest: ['冰钓节冷，多穿两件。婆婆的壳都冻得发白了。', '冰洞里鳕鱼多，你外公最爱烤鳕鱼。'],
  },
});
// V7-W dialogue: 铁钩船长
v7wLines(NPCS.captain.lines, {
  first: ['老海的外孙？手伸出来我看看——嗯，是握竿的手。', '哼，又一只想当渔夫的小猫。先从悬赏板上最简单的做起！'],
  tod: {
    morning: ['早潮退得快，抓紧时间下竿。', '太阳没晒屁股就起来了？好，有老海的样子。', '早上的海最老实，适合新手。你就是新手。', '昨晚的新悬赏已经钉上板子了，自己挑。'],
    noon: ['晌午鱼懒，人也懒。你别懒。', '没吃饭就去章鱼那儿买根能量棒，别饿着肚子收线。', '中午太阳毒，别在甲板上睡着，会烤成鱼干。', '蓄满了再松手，抛得越远水越深，大家伙都在深处。'],
    evening: ['天要黑了，收线回港，别让我去捞你。', '傍晚风一转，海上的老猫都知道该回家了。', '天一黑，鲶鱼、鳗鲡、带鱼这些夜猫子就出来了。', '入夜以后出海，每一竿都更费体力，掂量着点。'],
    night: ['夜里鱼咬得快，可你也累得快。', '码头的灯我替你留着，回来记得报个到。', '过了半夜再睡，第二天只能缓过来七成多，早点回去。', '睡不着？我也是。年纪大了，得听着浪声才睡得着。'],
  },
  wx: {
    rainy: ['下雨天去河川！淡水鱼淋了雨，比平时馋得多。', '雨衣穿好，浮漂盯紧，雨点打水面最容易看花眼。'],
    storm: ['打雷别把竿子举那么高，你想当避雷针？', '夏秋的暴风雨多半是台风，远洋一封海，谁也别想出船。'],
    fog: ['雾里看不清浮漂，就竖起耳朵听，咬钩是有动静的。', '雾天稀有鱼多，可普通鱼也少，空竿多了别泄气。', '雾天就跟着灯塔的光走，老水手都是这么回来的。'],
    sunny: ['太阳好，海面一片亮，抛竿时眯着点眼。', '晴天的鱼精得很，稀有的都躲深处，往远了抛。', '大太阳底下，老头子的铁钩都烫手。'],
    cloudy: ['云压得低，中午前后可能变天，带件雨衣。', '阴天不冷不热，老膝盖舒坦。', '阴天出海不晒，我年轻时最爱这种天。'],
  },
  season: {
    spring: ['开春河川的鳜鱼醒了，早晚和夜里最爱咬钩。', '春天风向乱，出海前看看天。', '春季第八到第十天是樱花钓鱼赛，比个头。老头子年年去看。', '春天的海还凉，下水别逞能。', '开春了，码头的缆绳都要换新的，跟你外公那年一样。'],
    summer: ['夏天热带海域热闹，鬼头刀白天最爱追饵。', '夏天傍晚，开放海洋的秋刀鱼开始成群了。', '夏天出海，水壶比鱼饵要紧。', '夏天的旗鱼跳起来比桅杆还高，别被吓着。', '夏日祭那几天码头清静，我正好补补船。'],
    autumn: ['秋天带鱼上来了，傍晚和夜里去浅海滩涂碰碰运气。', '秋天的大黄鱼汛，浅海滩涂一天能钓一桶。', '秋风一起，蓝鳍金枪鱼就来了，远洋见。', '台风天就在家补网，封海的日子，海也要歇一歇。', '你外公最爱秋天出海，说秋天的海最老实。'],
    winter: ['冬天的极地冰川要凿洞钓，力气蓄得越满，钩沉得越深。', '冬天夜长，晚上出海时间也长，可别忘了两点前回家。', '冬夜深海里有活化石腔棘鱼，得赶上起雾或暴风雨。', '冬天码头结冰，走路别跑，老头子摔过一回。', '冬天的海冷得骨头疼，你外公那件旧毛衣，我还记得。'],
  },
  friend: [
    ['看什么看？悬赏令在板子上。', '钓鱼要稳。你还不稳。', '浮漂点两下别提竿，那是鱼在试探。', '鱼跑了不丢人，竿断了才丢人。', '你外公？哼，那家伙钓鱼还不如我。……大概。'],
    ['昨天那条鱼，收线收得还行。', '收线时盯着张力条，快进红区就松一松。', '有点进步。我说的是，有点。', '你外公第一次出海吐了一路。你比他强。', '离码头越远水越深，大家伙都在那儿等着。'],
    ['你钓鱼的样子，越来越像个钓手了。', '这根老竿子跟了我三十年，比我那只铁钩还听话。', '悬赏完成了记得来领钱，我不会帮你记着。……我会。', '钓到大鱼先别光顾着乐，看看悬赏板上要不要。', '今天有空，给你讲讲浮漂的门道。……算了，你自己会看。'],
    ['老头子年轻时也是只小猫，比你还矮。', '晕船？老水手从来不晕船。……别看我抽屉。', '你外公那条蓝船，我每天路过都要看一眼。', '这只铁钩冬天冷夏天烫，可我从来不后悔。', '我教过很多小猫钓鱼，坚持下来的，就你一个。'],
    ['{name}，有空陪老头子在码头坐坐。', '码头上的老家伙们都说，老海家的小猫有出息。', '你出海的时候，我会多看两眼天。', '你的绳结比你外公的好看。他打的跟面条似的。', '哪天我收不动线了，这码头就交给你看着。'],
    ['{name}，你外公要是还在，咱们仨能聊到天亮。', '我这辈子最得意的徒弟，就是你。不许骄傲。', '风再大，看见你的船回来，我就放心了。', '老海啊老海，你这外孙，比你强。', '以后谁欺负你，报我的名字。整个码头都认得这只铁钩。'],
  ],
  chat: ['往水里看得见的鱼旁边抛竿，它会转头来咬你的钩。', '水里游过闪闪的鱼？稀罕货！赶紧往它身边抛！', '稀有鱼爱待在深处，抛得越远，水越深。',
    '起雾是稀有鱼的天，晴天反而少。老天爷自有安排。', '鱼汛那天，那种鱼咬口能翻好几倍。睡前看看明天有没有。', '台风天远洋封海，不出船也不能潜水，就在近海混混。',
    '远航时看鸟山，海鸟扎堆的地方，底下准有金枪鱼。', '海上漂着木头或海藻，底下常躲着鬼头刀，把假饵拖过去。', '酒馆老板说我欠他三杯酒。胡说，是两杯半。', '海獭那小子每次来，都要问我鱼几点吃饭。'],
  gift: {
    love: ['远洋的大家伙！这一条够全码头吃三天！', '哈！这劲头，你是拖着它回来的吧？好样的！', '老头子年轻时最想钓的就是这种。谢了，小猫。'],
    like: ['海里的好货，挂小屋门口让大伙儿瞧瞧。', '不赖。今晚的下酒菜有着落了。', '有分量。你的手越来越稳了。'],
    ok: ['……嗯。心意我收了。', '放那儿吧。……谢了。'],
    done: ['一天一份，多了不收。码头规矩。', '你这小猫，今天送过了，回去钓你的鱼。'],
  },
  catReply: ['船长的嗓门好大喵……', '下次我钓个比船长还大的！', '（偷偷看了一眼铁钩）', '船长，我会准时回家的喵！'],
  ch1: ['提竿要快，收线要稳，剩下的交给鱼。'],
  ch2: ['海獭又在研究鱼宝宝？那小子见了鱼苗比见了亲戚还亲。'],
  ch3: ['漂流木没钩着？在河川和浅滩多钓几条，迟早挂上来。', '潜水时也留意，河川和浅滩的宝箱里偶尔有漂流木。'],
  ch5: ['评比那天，我把船擦亮了给你壮胆。'],
  ch6: ['那条鱼得养上好几代，急不来。老海也是这么等的。'],
  fest: {
    sakura: ['樱花钓鱼赛按鱼的长短算分，钓大的，别贪多。', '鳜鱼在河川，真鲷在浅海滩涂，赛前想好去哪儿。'],
    matsuri: ['夏日祭？我不去。……好吧，我去看看捞金鱼。', '捞金鱼也算钓鱼？哼，那小纸网比我的线还娇气。'],
    croaker: ['黄鱼汛悬赏：五条大黄鱼。浅海滩涂，去吧！', '黄鱼汛这几天，浅海滩涂的鱼咬得特别快。'],
    icefest: ['冰钓节这几天，我免费送你们去极地冰川。别迟到。', '冰洞里钓够五条就算过关，手冻僵了就回来烤火。'],
  },
});
// V7-W dialogue: 海獭博士
v7wLines(NPCS.otter.lines, {
  first: ['你好你好！你对基因感兴趣吗？不感兴趣也没关系，我会让你感兴趣的！', '哇，老海的外孙！让我看看你的胡须——嗯，遗传得很好！'],
  tod: {
    morning: ['早！我观察了一整晚鱼卵，它们动了三下！三下！', '早上的光最适合看鳞片反光，快来！', '早餐？我吃过了吧……我吃的是咖啡豆吗？', '早上好！今天的实验计划有十二项，完成一项就算成功！'],
    noon: ['中午了？我的显微镜说现在是「再看五分钟」点。', '午饭泡在烧杯里了……放心，是干净的烧杯。', '下午来了个学生，问我鱼会不会做梦。好问题！', '正午的阳光下，带金属光泽的鳞片会一闪一闪！'],
    evening: ['傍晚的实验室最安静，适合写论文……和发呆。', '天黑了，夜行的鱼要醒了，从科学上讲它们是上夜班。', '黄昏我会给每条鱼写一句日记，今天写到第四十二条了。', '晚上钓鱼会遇到好多夜行性的鱼，鲶鱼和鳗鲡都是！'],
    night: ['还没睡？我也没睡。我们是同一个物种：夜猫科学家。', '夜里深海的灯笼鱼会发光，咬口也比白天好！', '夜里的研究所只剩我和水泵的声音。咕噜，咕噜。', '熬夜对身体不好，这是科学结论。……我明天开始遵守。'],
  },
  wx: {
    rainy: ['下雨时淡水鱼更活跃！河川和红树林的咬口明显变多！', '雨滴打水面的频率和鱼的心跳差不多……我正在验证。'],
    storm: ['暴风雨天稀有鱼的出现率更高，有数据支持！但请注意安全！', '皇带鱼据说爱风雨交加的冬春之夜……从科学上讲太浪漫了！'],
    fog: ['雾天稀有鱼的出现率是晴天的两倍多！我统计过！', '雾天的深海里，秋冬的夜里可能遇到活化石腔棘鱼！', '起雾了，我的眼镜也起雾了。双重起雾，学名：看不清。'],
    sunny: ['晴天光线最好，适合给鱼拍档案照！', '晴天普通鱼多稀有鱼少，正好收集常见种的数据。', '晒太阳能让贝壳更亮！……我在骗自己，其实是想出去玩。'],
    cloudy: ['阴天光线均匀，看花纹最准，适合挑亲鱼。', '阴天的稀有鱼介于晴天和雨天之间，数据很平均！', '多云的天气，很适合在研究所喝第三杯咖啡。'],
  },
  season: {
    spring: ['春天产卵间隔最短，一窝最多四颗卵！数据很漂亮！', '春天是做杂交实验的黄金季节，配对表准备好了吗？', '春天鱼苗特别多，丰年虾要备足哦！', '樱花的颜色和锦鲤的红白基因……啊，我又想到一个课题。', '春天夜里河川的鳗鲡开始活动了，是很好的观察对象！'],
    summer: ['夏天产卵也不慢，一窝最多三颗。', '夏天的热带海域来了鬼头刀和锤头鲨！样本！样本！', '春夏的暖水里有鲸鲨……只能潜水拍照，不能钓！', '夏日祭的金鱼也是遗传学的好材料！……开玩笑，请好好养它们。', '夏夜的海面会发光，那是夜光藻！不是鱼，但也很美！'],
    autumn: ['秋天一窝最多两颗卵，产得慢，适合整理配对表。', '秋天雨雾天，河川可能出现中华鲟！传说级的！', '秋季第二十天是评展会，只有自己繁育的鱼才能参赛哦！', '落叶飘进鱼缸会怎样？……我决定不做这个实验。', '论文题目：《论{name}为什么这么会钓鱼》。秋天适合写论文。'],
    winter: ['冬天产卵间隔是春天的三倍多，一窝最多一颗，耐心！', '冬天的冰海里有血是透明的鱼！南极冰鱼！', '冬天我只出一趟门：去章鱼店买咖啡豆。', '冬天适合整理基因笔记，我的笔记已经三十本了。', '冬天鱼缸里的鱼也要多去看看，心情很重要！'],
  },
  friend: [
    ['你好！你愿意参与一项问卷吗？题目是「你喜欢鱼吗」。', '这是我的名片……啊，是一片鱼鳞。名片在另一个口袋。', '请别碰那个烧杯，里面是……我也忘了是什么。', '你知道吗？金鱼的记忆不止七秒，那是谣言！', '小心脚下，那是我的贝壳收藏第三区。'],
    ['你又来了！你是本周第二位访客！第一位是送咖啡的。', '我给你的鱼建了档案，编号001！', '你带来的样本质量很高，从科学上讲，你有天赋！', '隐性基因像害羞的孩子，要凑齐两份才敢出来见人。', '要不要看我画的鱼尾巴演化图？只有四十页。'],
    ['你是我的研究伙伴了！我给你做了件实验服！……尺码可能不对。', '跟你讨论基因，比跟显微镜讨论有意思多了。', '鱼苗喂两次显颜色，四次显花纹，第五次长大揭晓！', '你外公的笔记字好难认，可每一页都很有意思。', '我把你钓的鱼画进论文插图了，署名写了你的名字！'],
    ['你外公以前每周都来，跟我争鱼会不会笑。我说不会，他说会。', '其实我很怕水……可看你下海，我也想试试。', '你外公教过我一句话：「研究鱼，先要喜欢鱼。」', '纯血繁育到第五代会觉醒，那一刻的光，我想再看一次。', '你是我认识的人里最会照顾鱼的。仅次于你外公……不，并列。'],
    ['{name}，我研究报告的「致谢」栏，写满了你的名字。', '有你在，研究所不再是一个人的地方了。', '我给一种新花纹取名叫「{name}纹」……可以吗？', '要是哪天我真敢下海了，第一个告诉你。', '你带来的每条鱼，我都偷偷跟它们说过谢谢。'],
    ['{name}，从科学上讲，你是我最好的朋友。不科学地讲，也是。', '你外公一定会说，你比他更会养鱼。我也这么觉得。', '我们一起做的研究，比我一个人十年做的还多。', '研究所的钥匙给你一把，半夜想看鱼随时来。', '谢谢你，{name}。你让我相信，有些答案要用心找。'],
  ],
  chat: ['纯血要同一种鱼、同一种花纹一代代配，花纹一变就重新算！', '觉醒的鱼卖价翻倍，在评展会上还能加分！', '鱼苗吃丰年虾，鱼缸的大鱼吃基础鱼粮，别搞混啦！',
    '「鱼汛」是某片海的某种鱼特别多。睡前就能看到明天的预报！', '夜里带鱼和灯笼鱼的咬口能翻一倍还多！数据不会骗人！', '听说开放海洋深处住着一位老座头鲸，会吹泡泡网！',
    '冰钓时鳕鱼和虹鳟最爱冷水，冬天的咬口特别好。', '幻彩鱼的传说我研究了十年，结论是：需要更多咖啡。', '贝壳收藏有三百零七枚了！第三百零八枚……在你脚下。',
    '鱼心情好就会游到玻璃边看你，这叫「社会性好奇」！'],
  gift: {
    love: ['样本编号：珍贵-001！我要给它一个独立的展缸！', '我的手在发抖……从科学上讲，这是肾上腺素！', '这种鱼我只在书上见过！谢谢你，{name}！'],
    like: ['很好的观察对象！我今晚就开始记录！', '谢谢！它很适合做对照组，我给它写档案！', '好样本！研究所的冰箱……不，鱼缸，已经给它腾好位置了。'],
    ok: ['谢谢！任何一条鱼都值得被记录。', '收到！给它编个号吧……就叫「今天」。'],
    done: ['今天的样本已经入库啦！明天的实验，我等你。', '再多一条，我的记录本就写不下了……明天见！'],
  },
  catReply: ['博士又熬夜了吧喵？', '从科学上讲……我听不懂喵。', '博士的咖啡好像凉了喵。', '我帮博士捡贝壳！'],
  ch1: ['研究所的门随时开着！不过今天的你，先去钓第一条鱼吧！'],
  ch2: ['鱼苗要喂丰年虾，喂满五次才会长大哦！'],
  ch3: ['修好船就能去红树林了？那里有地图鱼！拜托帮我带一条！'],
  ch5: ['我是评委，必须公正……但我偷偷希望你赢。这句请删除。'],
  ch6: ['金属光泽、第3代、七彩神仙配斗鱼！我每天念三遍！'],
  fest: {
    sakura: ['樱花钓鱼赛按长度计分！我带了卷尺，精确到毫米！', '鳜鱼和真鲷这几天咬口翻倍，统计学上是好机会！'],
    matsuri: ['捞金鱼也是观察实验：黑龙睛游得最快，分数也最高！', '夏日祭的灯笼好漂亮……我在研究它为什么让人开心。'],
    croaker: ['大黄鱼会用鱼鳔「咕咕」叫，黄鱼汛的夜里听得见！', '黄鱼汛期间，浅海滩涂大黄鱼的咬口是平时的五倍！'],
    icefest: ['冰钓节！冷水鱼最爱冰洞，鳕鱼和虹鳟特别多！', '我不去冰钓……太冷了。帮我带条北极红点鲑回来？'],
  },
});
// V7-W dialogue: 鲨老板 (talkable from chapter 5 on, through the story sheet)
v7wLines(NPCS.shark.lines, {
  first: ['你就是那个要跟我比水族馆的小猫？……有点意思。', '欢迎光临——哦，这不是我店里。那就：欢迎见到我。'],
  tod: {
    morning: ['早上七点，我已经巡完三家分店了。你呢？', '早起的鲨鱼……这句我说过了。总之，早。', '早餐是一杯黑咖啡和一份报表。很健康。', '晨光里的鱼缸最上镜，我的宣传照都是早上拍的。', '早啊，小猫。今天也努力输给我吧。……开玩笑的。'],
    noon: ['中午了，我请你吃饭？……下次吧，今天预约满了。', '午间客流是一天的高峰，我得盯着收银台。', '你那边中午没客人？我分你两个。……开玩笑。', '太阳太大，我的西装会反光，晃到客人就不好了。', '午饭吃的是鱼……不是鲨鱼。别那样看我。'],
    evening: ['傍晚灯一亮，我的展缸就像一块会动的宝石。', '晚霞是免费的，可惜不能卖门票。', '打烊前我会跟每条鱼说晚安。……你什么都没听见。', '傍晚是谈生意的好时候，你有什么想谈的？', '这个点还没回家？哼，跟我年轻时一样拼。'],
    night: ['夜里我会一个人逛自己的水族馆。很安静，很贵。', '还在外面？早点睡，明天才能好好跟我竞争。', '夜里的海让我想起小时候，那时我连一条鱼都买不起。', '深夜的报表最诚实。……今天比昨天少赚一点。', '晚安，小猫。别告诉别人我说了晚安。'],
  },
  wx: {
    rainy: ['雨天客人都往室内跑，这是我最赚钱的天气。', '下雨了，我的伞是定做的，鳍那边开了口。', '雨天也该开门营业。鱼心情好，客人自然会来。'],
    storm: ['暴风雨天我也营业。客人不来，我就自己看。', '雷声再大，也没有评委念分数那一刻吓人。', '这种天别出海。……我才不是担心你。'],
    fog: ['雾天要把招牌灯开亮，客人找不到门就是我的损失。', '雾里有人说看见了我的分店，其实那是灯塔。', '雾天出海稀有鱼多？帮我带两条回来，按市价收。'],
    sunny: ['阳光正好，我让员工把玻璃都擦了三遍。', '晴天适合拍宣传照，我的侧脸最上镜。', '晴天客人都去海边了，水族馆反而清闲。不科学。'],
    cloudy: ['阴天客人刚刚好，不挤也不冷清，最适合聊天。', '阴天让我的西装颜色看起来更高级。', '多云的天气适合思考人生……和下季度预算。'],
  },
  season: {
    spring: ['春天是开分店的季节，我看上了港口那块地。', '春天鱼产卵多，我的繁育部门忙得团团转。', '樱花钓鱼赛我也报名了，赞助商那一栏。', '春天水草长得快，修剪费比租金还贵。', '春天的客人喜欢粉色，我的展缸全换成了樱花主题。'],
    summer: ['夏天冷气费是我最大的开销，第二大是冰淇淋。', '夏日祭的金鱼摊是我赞助的。捞不到别怪我。', '夏天大家都出海，来水族馆的就少了。得想个办法。', '夏天我请员工去海边团建，自己留下看店。', '夏天的鱼精神好，正好办一场夜光水母展。'],
    autumn: ['秋天的评展会我每年都去。今年你也来，我想输得心服口服。', '秋天的黄鱼汛，我的餐厅部门……不，我没有餐厅部门。', '秋天给鱼缸换个暖色布景，客人会多待一会儿。', '秋风吹得我鳍都凉了，得定一件新西装。', '秋天的账本最厚，一年的辛苦都在里面。'],
    winter: ['冬天的灯光节是我的老传统，你那边要不要也挂几盏？', '冰钓节我去了，钓上来一只靴子。这件事不许传出去。', '冬天客人少，我就去别人的水族馆学习。比如你的。', '下雪天，我在展缸里放了个雪人模型，鱼不太理它。', '冬天是做计划的季节。我的计划里有你。……作为对手。'],
  },
  friend: [
    ['有事？我的时间按分钟计费。', '你的名片呢？没有？我先给你一张，镀金的。', '你家水族馆几颗星了？……随口问问。', '哼，别以为我会手下留情。', '小猫，做生意第一课：别跟鲨鱼讨价还价。'],
    ['你的鱼缸布置，我拍照回去研究了。……学术交流。', '你家的门票是不是太便宜了？我替你着急。', '今天心情不错，跟你多聊三分钟。', '你那条鱼的花纹，在哪儿配出来的？……随口问问。', '我的员工都在说你的水族馆，我让他们闭嘴了。'],
    ['客人说你的水族馆「像家一样」。我的客人说「像商场」。', '我开始学着让鱼缸空一点了。别笑。', '有时候我会想，你外公看到我现在的店，会说什么。', '一起吃个饭？我请。……不是商务午餐那种。', '我小时候的梦想不是开连锁店，是养一缸开心的鱼。'],
    ['你外公当年说我鱼缸太挤，我气了三年。现在觉得他对。', '我的第一条鱼，是在龟婆婆的摊子上买的。三个金币。', '别看我笑得灿烂，牙齿是定期美白的。', '你的鱼缸让我睡不着觉。不是嫉妒，是……好吧，是嫉妒。', '对手是让你变好的人。这话是你外公说的。'],
    ['{name}，下次分店开业，剪彩时站我旁边。', '我把你的照片挂在总店休息室了，叫大家学着点。', '我们俩合开一家店怎么样？名字我都想好了。……下次说。', '你是我唯一会主动打招呼的同行。', '哪天我累了，你的水族馆能借我坐一会儿吗？'],
    ['{name}，谢谢你。我现在开店，是因为喜欢鱼了。', '我收回所有狠话。……除了「镀金名片很帅」那句。', '你外公说得对，鱼不是奖杯。是你让我明白的。', '以后不管开多少家店，你那家永远是我最想去的。', '「朋友」这个词我不常说。今天说一次：朋友。'],
  ],
  chat: ['门票不是越贵越好，客人觉得值，才会再来。', '鱼的心情、干净程度、布景好不好看，客人全看得出来。', '玻璃上的青苔要常擦，脏兮兮的鱼缸，谁愿意买票？',
    '觉醒的鱼是活招牌，摆进展区，客人都围着它转。', '小田螺和清道夫是最便宜的清洁工，还不要工资。', '我的员工手册第一条：先喂鱼，再开门。',
    '为什么穿西装？鲨鱼穿T恤，鳍会把它撑破。', '我的分店一家比一家小，客人却一家比一家多。奇怪吧。', '龟婆婆说我小时候总蹲在她摊前。我不记得了。……好吧，我记得。',
    '那只章鱼又抢走我的客人了。我决定原谅他。'],
  gift: {
    love: ['有排面！这种鱼就该放在最大的……不，最合适的缸里。', '你挑鱼的眼光，跟我一样贵。', '我会给它最好的灯光。……谢谢你，小猫。'],
    like: ['不错，配得上我的展缸。', '好货。我让员工给它做块铭牌，写上你的名字。'],
    ok: ['收下了。礼尚往来，我记账。', '……挺好。真的。'],
    done: ['一天一份，多了就是贿赂了。', '你再送，我就得回礼了，我的回礼很贵的。'],
  },
  catReply: ['鲨老板的西装真的开了个鳍洞喵！', '我也想要名片喵！', '下次比赛我还是会赢喵！', '鲨老板其实人不坏喵。'],
  ch5: ['我的鱼缸今天又多了三盆水草。你那边呢？', '评比前一天我会早早睡觉。你也是。'],
  ch6: ['幻彩鱼？你外公讲了一整个夏天的那条？养出来了第一个告诉我。'],
  ch7: ['远航？我也有船，比你的大。……可我的船不认得路。'],
  ch8: ['会发光的大鱼……要是真有，你可别卖给我。我不想把它关起来。'],
  fest: {
    sakura: ['樱花钓鱼赛的奖品，有一半是我赞助的。别客气。', '比长短？我的鳍比谁都长。……这不算吗？'],
    matsuri: ['夏日祭的金鱼灯，我订了两百盏挂在店门口。', '捞金鱼我从来捞不到，纸网一碰我的鳍就破。'],
    croaker: ['黄鱼汛这几天，鱼市的价格我都盯着呢。', '大黄鱼？我更喜欢看它们在浅滩上金灿灿的样子。'],
    icefest: ['冰钓节？我穿了三层西装，还是冷。', '冰灯挺好看，我准备在店里也摆一排。'],
  },
});

/* ============================================
   V4-A 远航航线 (voyage routes) — data only; the logic lives in js/voyage.js, js/trolling.js, js/boat.js.
   Each route is a trolling trip of 小鲸号 out of 远洋渔场 (the scene's zone stays 'offshore').
   pool: { [typeId]: { w: base weight, sp: liked speeds (0 慢 · 1 中 · 2 快), lure: { feather, jig, plug } affinity,
           sign?: 'birds' | 'debris' (what gathers it), night?: extra weight at night with 夜航灯组,
           relax?: ['weather' | 'season' | 'time'] (FISH_INFO conditions this route ignores) } }
   pool: null = the classic 远洋 table (TROLL_FISH in js/trolling.js). Later workers add species by
   adding entries here (VOYAGE_ROUTES.find(r => r.id === 'atoll').pool[61] = {...}).
   req: what opens it — boat upgrade levels (js/boat.js) + progress: runs (远洋拖钓 trips), codex (species).
   ============================================ */
const VOYAGE_ROUTES = [ // V4-A
  { id: 'offshore', name: '远洋渔场', sub: '家门口的深蓝 · 鬼头刀和金枪鱼', theme: 'offshore', icon: 'wave',
    fuel: 30, stamina: 6, minutes: 15, fuelSec: 70, pay: 1, nm: 18,
    flavor: '晴天鸟山多，涌浪温和', req: {}, pool: null },
  { id: 'atoll', name: '珊瑚环礁', sub: '碧绿泻湖外的礁盘 · 礁鱼和鬼头刀', theme: 'atoll', icon: 'coral',
    fuel: 240, stamina: 8, minutes: 30, fuelSec: 80, pay: 1.35, nm: 60, // V4-I: pay 1.25 → 1.35
    flavor: '热带的太阳，偶尔一阵过云雨', req: { tank: 1, runs: 3 },
    pool: {
      45: { w: 9, sp: [0, 1], lure: { feather: 1.2, jig: 1, plug: 0.4 }, sign: 'birds' },   // 炮弹鱼
      4:  { w: 8, sp: [0, 1], lure: { feather: 1.3, jig: 0.8, plug: 0.3 }, sign: 'birds' }, // 蓝唐鱼
      41: { w: 8, sp: [0, 1], lure: { feather: 1.2, jig: 0.9, plug: 0.3 } },                // 鹦嘴鱼
      44: { w: 6, sp: [0, 1], lure: { feather: 1.3, jig: 0.6, plug: 0.3 } },                // 黄金吊
      46: { w: 7, sp: [0], lure: { jig: 1.4, feather: 0.6, plug: 0.5 }, sign: 'debris' },   // 石斑鱼
      43: { w: 2.6, sp: [0, 1], lure: { jig: 1.1, feather: 1, plug: 0.5 } },                // 皇帝神仙
      42: { w: 2, sp: [1], lure: { jig: 1.3, plug: 0.9, feather: 0.4 } },                   // 苏眉
      40: { w: 1.4, sp: [0], lure: { jig: 1.2, feather: 0.9, plug: 0.3 }, night: 2.4 },     // 狮子鱼
      51: { w: 3, sp: [1, 2], lure: { feather: 1.3, plug: 1.1, jig: 0.4 }, sign: 'debris' },// 鬼头刀
      22: { w: 1.4, sp: [0, 1], lure: { plug: 1.2, jig: 0.8, feather: 0.4 } },              // 蝠鲼
      54: { w: 1.2, sp: [1, 2], lure: { jig: 1.3, plug: 0.8, feather: 0.2 } },              // 锤头鲨
      60: null, // 鲸鲨: dive-only (catchable: false) — kept out on purpose
    } },
  { id: 'trench', name: '火山海沟', sub: '海底热泉翻滚 · 深海猎手出没', theme: 'trench', icon: 'storm',
    fuel: 700, stamina: 10, minutes: 45, fuelSec: 90, pay: 1.6, nm: 140, // V4-I: pay 1.45 → 1.6
    flavor: '火山灰飘在海面上，热泉把海水烧得发暖', req: { tank: 2, sonar: 1, codex: 25 },
    pool: {
      57: { w: 10, sp: [0, 1], lure: { jig: 1.3, feather: 0.8, plug: 0.3 }, night: 1.6 },   // 灯笼鱼
      26: { w: 6, sp: [0], lure: { jig: 1.4, feather: 0.5, plug: 0.3 } },                    // 比目鱼
      28: { w: 6, sp: [0, 1], lure: { feather: 1.2, jig: 0.8, plug: 0.6 }, sign: 'birds' },  // 弓箭鱼
      10: { w: 3.4, sp: [0], lure: { jig: 1.4, plug: 0.5, feather: 0.3 }, sign: 'debris' },  // 海鳗
      27: { w: 3, sp: [0], lure: { jig: 1.5, feather: 0.4, plug: 0.2 }, night: 1.6 },       // 深海鮟鱇
      55: { w: 2.2, sp: [1, 2], lure: { plug: 1.3, jig: 0.8, feather: 0.2 }, night: 1.8 },   // 剑鱼
      30: { w: 1.6, sp: [2], lure: { plug: 1.5, feather: 0.5, jig: 0.2 }, sign: 'birds' },   // 旗鱼
      11: { w: 1.6, sp: [0, 1], lure: { jig: 1.1, plug: 0.8, feather: 0.3 }, sign: 'debris' },// 鲨鱼
      59: { w: 0.6, sp: [0], lure: { jig: 1.4, plug: 0.4, feather: 0.1 }, relax: ['weather', 'season'], night: 2 }, // 腔棘鱼 (night only)
    } },
  { id: 'aurora', name: '极光海域', sub: '冰山之间的冷海 · 极光下的巨物', theme: 'aurora', icon: 'winter',
    fuel: 1200, stamina: 12, minutes: 60, fuelSec: 100, pay: 2.1, nm: 260, // V4-I: pay 1.9 → 2.1 (and fewer 3-coin cod in the pool)
    flavor: '雪花和浮冰，入夜后头顶是绿色的极光', req: { tank: 3, cold: 2, light: 1, codex: 35 },
    pool: {
      25: { w: 6, sp: [0, 1], lure: { jig: 1.3, feather: 1, plug: 0.3 }, sign: 'birds' },    // 鳕鱼 (V4-I 10 → 6)
      29: { w: 8, sp: [0, 1], lure: { jig: 1.2, feather: 0.9, plug: 0.5 }, sign: 'birds' },  // 鲑鱼
      35: { w: 5, sp: [0, 1], lure: { feather: 1.2, jig: 0.9, plug: 0.4 }, relax: ['season'] }, // 虹鳟
      26: { w: 5, sp: [0], lure: { jig: 1.4, feather: 0.4, plug: 0.2 } },                    // 比目鱼
      50: { w: 3, sp: [0, 1], lure: { feather: 1.2, jig: 0.8, plug: 0.2 }, sign: 'birds', relax: ['season'] }, // 秋刀鱼 (V4-I 5 → 3)
      21: { w: 3.4, sp: [0, 1], lure: { jig: 1.3, feather: 0.8, plug: 0.6 }, sign: 'birds' },// 金枪鱼
      11: { w: 2, sp: [0, 1], lure: { jig: 1.1, plug: 0.8, feather: 0.3 }, sign: 'debris' }, // 鲨鱼
      53: { w: 0.12, sp: [0, 1], lure: { plug: 1.4, jig: 0.6, feather: 0.1 }, sign: 'birds', relax: ['season'] }, // 蓝鳍金枪鱼 (V4-I: 0.9 → 0.12, always a 巨物)
      58: { w: 0.3, sp: [0, 1], lure: { jig: 1.2, plug: 0.8, feather: 0.2 }, relax: ['weather', 'season'], night: 2 }, // 皇带鱼 (night only)
    } },
];
for (const r of VOYAGE_ROUTES) if (r.pool) for (const k of Object.keys(r.pool)) if (!r.pool[k]) delete r.pool[k];

/* ============================================
   V4-C 新鱼种 61–80「传说中的海域」 — data only. Looks: js/render/species3.js (V4-C block); codex text,
   conditions and voyage routes: js/core/fishinfo.js (FISH_INFO[id].routes). Most live on the V4-A voyage
   routes (signature species per route); a few also bite at the docks. 80 鲸歌鱼 is the chapter-10 legend
   (js/chapters910.js adds it to the 极光海域 pool once chapter 10 is done).
   ============================================ */
Object.assign(FISH_TYPES, { // V4-C
  // ── 珊瑚环礁 ──
  61: { id:61, name:'镰鱼', rarity:'uncommon', desc:'黑白黄三色，背鳍拖着一根白色长丝', catchRate:0.05, size:{w:70,h:82}, tankable:true, habitat:'home', tankType:'reef', basePrice:38, body:'#f4ecd0', fin:'#16161a', eye:'#202020', glow:'rgba(244,236,208,0.5)', speed:1.1, shape:'butterfly', catchable:true },
  62: { id:62, name:'粒突箱鲀', rarity:'uncommon', desc:'方方正正的黄盒子，满身黑点点', catchRate:0.05, size:{w:62,h:46}, tankable:true, habitat:'home', tankType:'reef', basePrice:36, body:'#f4c81e', fin:'#e8b818', eye:'#1a2a40', glow:'rgba(244,200,30,0.5)', speed:0.7, shape:'round', catchable:true },
  63: { id:63, name:'蓝点魟', rarity:'uncommon', desc:'沙色圆盘上撒满宝蓝色圆点', catchRate:0.045, size:{w:96,h:44}, tankable:true, habitat:'home', tankType:'reef', dwell:'bottom', basePrice:40, body:'#c9a46a', fin:'#2f8cff', eye:'#e8c060', glow:'rgba(47,140,255,0.5)', speed:0.8, shape:'ray', catchable:true },
  64: { id:64, name:'珍鲹', rarity:'rare', desc:'浪人鲹！礁盘外最凶的银色猎手', catchRate:0.018, size:{w:135,h:70}, tankable:true, habitat:'big', tankType:'ocean', basePrice:105, body:'#9aa6ae', fin:'#3a4048', eye:'#e8e0c8', glow:'rgba(154,166,174,0.62)', speed:1.9, shape:'torpedo', catchable:true },
  65: { id:65, name:'大魣', rarity:'uncommon', desc:'大梭鱼，下颌前突、满口尖牙', catchRate:0.05, size:{w:140,h:30}, tankable:true, habitat:'big', tankType:'ocean', basePrice:38, body:'#a2aeb6', fin:'#5a6870', eye:'#e8e4d0', glow:'rgba(162,174,182,0.5)', speed:2.0, shape:'torpedo', catchable:true },
  68: { id:68, name:'蓝枪鱼', rarity:'rare', desc:'巨物！长枪一样的吻，兴奋时亮出钴蓝竖纹', catchRate:0.008, size:{w:205,h:60}, tankable:true, habitat:'big', tankType:'ocean', basePrice:150, body:'#163a78', fin:'#1a3f84', eye:'#a0c8e8', glow:'rgba(22,58,120,0.65)', speed:2.4, shape:'arowana', catchable:true },
  // ── 近岸 ──
  66: { id:66, name:'叶海龙', rarity:'rare', desc:'浑身挂着叶子的小海龙，像一片漂浮的海藻', catchRate:0.04, size:{w:92,h:54}, tankable:true, habitat:'home', tankType:'coast', basePrice:110, body:'#e0a83a', fin:'#9ac850', eye:'#c83a20', glow:'rgba(224,168,58,0.6)', speed:0.35, shape:'seahorse', catchable:true },
  67: { id:67, name:'蓝点马鲛', rarity:'common', desc:'鲅鱼！银身上缀着几排蓝黑小点', catchRate:0.3, size:{w:112,h:28}, tankable:true, habitat:'home', tankType:'coast', dwell:'patrol', basePrice:9, body:'#3a6f9a', fin:'#7a96a8', eye:'#d0d8e0', glow:'rgba(58,111,154,0.4)', speed:2.0, shape:'torpedo', catchable:true },
  // ── 火山海沟 ──
  69: { id:69, name:'银斧鱼', rarity:'common', desc:'像一把小银斧，肚子底下亮着一排灯', catchRate:0.3, size:{w:42,h:40}, tankable:true, habitat:'home', tankType:'deep', basePrice:8, body:'#c8d4e4', fin:'#a8b8cc', eye:'#d8e8ff', glow:'rgba(200,212,228,0.4)', speed:1.2, shape:'disc', catchable:true },
  70: { id:70, name:'蝰鱼', rarity:'uncommon', desc:'尖牙长到闭不上嘴的深海小怪兽', catchRate:0.06, size:{w:92,h:22}, tankable:true, habitat:'home', tankType:'deep', basePrice:34, body:'#1c2a3a', fin:'#2a3a50', eye:'#bfe8ff', glow:'rgba(40,120,180,0.5)', speed:1.3, shape:'eel', catchable:true },
  71: { id:71, name:'桶眼鱼', rarity:'rare', desc:'透明的头盔里，一对绿眼睛朝天看', catchRate:0.014, size:{w:66,h:34}, tankable:true, habitat:'home', tankType:'deep', basePrice:108, body:'#3a2e2a', fin:'#5a4a44', eye:'#6aff9a', glow:'rgba(106,255,154,0.6)', speed:0.6, shape:'oval', catchable:true },
  72: { id:72, name:'宽咽鱼', rarity:'rare', desc:'鹈鹕鳗：一张口袋似的大嘴，尾巴尖亮着粉光', catchRate:0.014, size:{w:124,h:40}, tankable:true, habitat:'home', tankType:'deep', basePrice:104, body:'#141018', fin:'#241c28', eye:'#a0a8c0', glow:'rgba(255,90,170,0.6)', speed:0.8, shape:'eel', catchable:true },
  73: { id:73, name:'热泉绵鳚', rarity:'uncommon', desc:'住在热泉管虫丛里的粉白色小鳚', catchRate:0.05, size:{w:84,h:20}, tankable:true, habitat:'home', tankType:'deep', basePrice:36, body:'#e6cfc8', fin:'#e0c0b8', eye:'#3a2a30', glow:'rgba(230,207,200,0.5)', speed:0.9, shape:'eel', catchable:true },
  74: { id:74, name:'皱鳃鲨', rarity:'rare', desc:'六对褶边鳃裂的活化石鲨鱼，像一条海蛇', catchRate:0.012, size:{w:165,h:30}, tankable:true, habitat:'big', tankType:'deep', basePrice:135, body:'#5c4c46', fin:'#4c3e3a', eye:'#c8d8a0', glow:'rgba(92,76,70,0.62)', speed:1.0, shape:'eel', catchable:true },
  // ── 极光海域 ──
  75: { id:75, name:'北极红点鲑', rarity:'uncommon', desc:'最北的鲑鱼，肚子像燃着的火', catchRate:0.06, size:{w:102,h:36}, tankable:true, habitat:'home', tankType:'coast', dwell:'patrol', basePrice:40, body:'#4e6a64', fin:'#e0602a', eye:'#e0d8b0', glow:'rgba(224,96,42,0.5)', speed:1.5, shape:'torpedo', catchable:true },
  76: { id:76, name:'圆鳍鱼', rarity:'uncommon', desc:'圆滚滚的疙瘩球，肚子上有个吸盘', catchRate:0.05, size:{w:62,h:54}, tankable:true, habitat:'home', tankType:'coast', basePrice:40, body:'#6e8c52', fin:'#86a060', eye:'#2a3a20', glow:'rgba(110,140,82,0.5)', speed:0.5, shape:'round', catchable:true },
  77: { id:77, name:'大西洋狼鱼', rarity:'rare', desc:'满嘴獠牙的冰海啃壳专家', catchRate:0.014, size:{w:132,h:34}, tankable:true, habitat:'home', tankType:'coast', basePrice:118, body:'#6a737c', fin:'#5a626a', eye:'#c8b880', glow:'rgba(106,115,124,0.62)', speed:0.8, shape:'eel', catchable:true },
  78: { id:78, name:'南极冰鱼', rarity:'rare', desc:'血是透明的！身体像一块冰', catchRate:0.014, size:{w:112,h:28}, tankable:true, habitat:'home', tankType:'deep', basePrice:120, body:'#d4dce4', fin:'#2a2e36', eye:'#202830', glow:'rgba(212,220,228,0.62)', speed:0.8, shape:'arowana', catchable:true },
  // ── 传说 ──
  79: { id:79, name:'格陵兰睡鲨', rarity:'legendary', desc:'能活四百年的冰海老寿星', catchRate:0.01, size:{w:235,h:64}, tankable:true, habitat:'big', tankType:'giant', basePrice:620, body:'#4a5058', fin:'#40464e', eye:'#5a7a7a', glow:'rgba(74,80,88,0.75)', speed:0.5, shape:'torpedo', catchable:true },
  80: { id:80, name:'鲸歌鱼', rarity:'legendary', desc:'传说中会唱歌的巨鱼，鳍上流着极光', catchRate:0.01, size:{w:250,h:92}, tankable:true, habitat:'big', tankType:'giant', basePrice:900, body:'#24366e', fin:'#5fe0b0', eye:'#e8f4ff', glow:'rgba(95,224,176,0.8)', speed:0.6, shape:'torpedo', catchable:true },
});
if (typeof MARKET_CATS !== 'undefined') for (const id of [69, 70, 71, 72, 73, 74, 79]) MARKET_CATS.deep.ids.add(id); // V4-C

/** V4-C: can this species turn up for the player yet? Route-only species (FISH_INFO zones = the voyage
 *  waters only) wait until one of their routes is open — bounties / flash orders never ask for them sooner. */
function v4cReachable(id, gs) {
  const I = typeof FISH_INFO !== 'undefined' ? FISH_INFO[id] : null;
  if (!I || !I.routes || (I.zones || []).some(z => z !== 'offshore')) return true;
  try { return typeof Voyage !== 'undefined' && I.routes.some(r => Voyage.isUnlocked(r, gs)); } catch (e) { return false; }
}

/* V4-C: each voyage route gets its signature species (same pool format as V4-A above). */
(() => {
  const P = id => VOYAGE_ROUTES.find(r => r.id === id).pool;
  Object.assign(P('atoll'), {
    61: { w: 6, sp: [0, 1], lure: { feather: 1.3, jig: 0.7, plug: 0.3 } },                       // 镰鱼
    62: { w: 5, sp: [0], lure: { feather: 1.2, jig: 1, plug: 0.2 } },                            // 粒突箱鲀
    63: { w: 4, sp: [0], lure: { jig: 1.4, feather: 0.6, plug: 0.2 }, sign: 'debris' },          // 蓝点魟
    65: { w: 5, sp: [1, 2], lure: { plug: 1.3, feather: 0.9, jig: 0.5 }, sign: 'birds' },        // 大魣
    64: { w: 2.4, sp: [1, 2], lure: { plug: 1.4, jig: 0.9, feather: 0.3 }, sign: 'birds' },      // 珍鲹
    68: { w: 1, sp: [2], lure: { plug: 1.5, feather: 0.6, jig: 0.2 }, sign: 'birds', relax: ['time'] }, // 蓝枪鱼
  });
  Object.assign(P('trench'), {
    69: { w: 9, sp: [0, 1], lure: { jig: 1.3, feather: 0.9, plug: 0.3 }, night: 1.6 },           // 银斧鱼
    70: { w: 5, sp: [0, 1], lure: { jig: 1.3, plug: 0.7, feather: 0.4 }, night: 2 },             // 蝰鱼
    73: { w: 4, sp: [0], lure: { jig: 1.4, feather: 0.5, plug: 0.2 }, sign: 'debris' },          // 热泉绵鳚
    71: { w: 2, sp: [0], lure: { jig: 1.2, feather: 0.9, plug: 0.1 }, night: 1.8 },              // 桶眼鱼
    72: { w: 2, sp: [0, 1], lure: { jig: 1.3, plug: 0.6, feather: 0.3 }, night: 1.8 },           // 宽咽鱼
    74: { w: 1.3, sp: [0], lure: { jig: 1.4, plug: 0.5, feather: 0.1 }, night: 2, relax: ['time'] }, // 皱鳃鲨
  });
  Object.assign(P('aurora'), {
    75: { w: 6, sp: [0, 1], lure: { feather: 1.2, jig: 1, plug: 0.5 }, sign: 'birds' },          // 北极红点鲑
    76: { w: 4, sp: [0], lure: { jig: 1.3, feather: 0.8, plug: 0.1 }, relax: ['season'] },       // 圆鳍鱼
    77: { w: 2.8, sp: [0], lure: { jig: 1.5, plug: 0.4, feather: 0.2 }, sign: 'debris' },        // 大西洋狼鱼
    78: { w: 2.8, sp: [0, 1], lure: { jig: 1.3, feather: 0.8, plug: 0.2 } },                     // 南极冰鱼
    79: { w: 1.3, sp: [0], lure: { jig: 1.4, plug: 0.4, feather: 0.1 }, relax: ['season'], night: 2.5 }, // 格陵兰睡鲨 (evening / night)
  });
})();

/* V4-Q: the new species whose home waters have a dive site turn up while diving too (net: common / uncommon and
   small enough; camera: rare). Route-only species (FISH_INFO zones = the voyage waters only) stay on their routes.
   js/scenes/dive.js keeps them to their seasons / hours (FISH_INFO), like the rod does. */
(() => {
  const add = (z, kind, ids) => { const L = DIVE_ZONES[z][kind]; for (const id of ids) if (!L.includes(id)) L.push(id); };
  add('tropical', 'net', [61, 62, 63]);   // 镰鱼 粒突箱鲀 蓝点魟 — reef
  add('coastal', 'net', [67]);            // 蓝点马鲛 — shallow
  add('coastal', 'photo', [66]);          // 叶海龙 (rare: camera)
  add('ocean', 'net', [67]);              // 蓝点马鲛
  add('deep', 'net', [69, 70]);           // 银斧鱼 蝰鱼
  add('polar', 'net', [75, 76]);          // 北极红点鲑 圆鳍鱼
})();
