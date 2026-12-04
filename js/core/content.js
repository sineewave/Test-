'use strict';
// AquaWorld — 内容：水域、商店、探索等级、悬赏、繁育结果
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
  { id:'carbon_rod',  name:'碳素鱼竿', icon:'🎣', desc:'抛得更远，张力红区更晚到来',                     price:800,   maxOwn:1 },
  { id:'alloy_rod',   name:'合金鱼竿', icon:'🎣', desc:'抛距+14%，更耐拉扯，收线更快',                  price:3000,  maxOwn:1 },
  { id:'master_rod',  name:'大师鱼竿', icon:'🎣', desc:'抛距+20%，张力容错大幅提升',                    price:12000, maxOwn:1 },
  { id:'legend_rod',  name:'传说鱼竿', icon:'🎣', desc:'最强鱼竿：抛距+25%，断线前多撑0.15秒',          price:40000, maxOwn:1 },
  { id:'smooth_reel', name:'顺滑渔轮', icon:'🌀', desc:'收线速度+15%',                                  price:600,   maxOwn:1 },
  { id:'pro_reel',    name:'专业渔轮', icon:'🌀', desc:'收线速度+28%',                                  price:2500,  maxOwn:1 },
  { id:'braided_line',name:'编织鱼线', icon:'🧵', desc:'进入红区后多撑0.2秒才断',                       price:450,   maxOwn:1 },
  { id:'titan_line',  name:'钛合金线', icon:'🧵', desc:'进入红区后多撑0.35秒才断',                      price:2200,  maxOwn:1 },
  { id:'glow_bait',   name:'夜光鱼饵', icon:'✨', desc:'咬钩更快，提竿窗口更宽',                        price:900,   maxOwn:1 },
  { id:'hook_sharp',  name:'锋利鱼钩', icon:'🪝', desc:'提竿判定窗口+15%',                              price:350,   maxOwn:1 },
  { id:'deluxe_tank', name:'豪华鱼缸', icon:'🏠', desc:'鱼缸额外容量+8（只购一次）',           price:800, maxOwn:1 },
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
  // Claimed orders are dropped so fresh bounties replace them; accepted/complete ones carry over.
  const kept=(gs.bounties?.orders||[]).filter(o=>o.status==='accepted'||o.status==='complete');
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
  // bought: fishTypeIds already purchased today (each stock entry sells once per day)
  // keep today's pearl stock (and its sold-out state) when the coin stock regenerates
  const prev=gs.aquaStock||{};
  gs.aquaStock={date:today, items, bought:[], pearlDate:prev.pearlDate||null, pearlItems:prev.pearlItems||[]};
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
