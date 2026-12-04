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
      tropical: { x: 800, y: 520 }, polar: { x: 830, y: 135 }, deep: { x: 905, y: 330 } } },
  port: { w: 600, h: 900, port: { x: 95, y: 820 },
    pos: { river: { x: 140, y: 600 }, coastal: { x: 400, y: 730 }, mangrove: { x: 160, y: 385 }, ocean: { x: 430, y: 500 },
      tropical: { x: 450, y: 290 }, polar: { x: 150, y: 165 }, deep: { x: 440, y: 105 } } },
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

/* Per-zone dive sites. w / floor: world size in px (floor = deepest point). net: species the net can catch
   (common / uncommon, small or medium). photo: large or rare creatures (camera only). jelly / eel: hazard
   counts. predator: a huge shadow passes now and then. currents: drift regions. school: [body, fin] colours. */
const DIVE_ZONES = {
  river:    { w: 3800, floor: 1250, net: [1, 13, 15, 14],       photo: [19, 7],           jelly: 0, eel: 1, predator: false, currents: 3, schools: 1, plant: 'reed',  school: ['#c9d6a0', '#7a8a5a'] },
  coastal:  { w: 4400, floor: 1500, net: [2, 3, 4, 26, 25],     photo: [22, 24],          jelly: 4, eel: 1, predator: false, currents: 2, schools: 2, plant: 'grass', school: ['#d9eef5', '#6aa0b8'] },
  mangrove: { w: 4000, floor: 1300, net: [13, 15, 16, 17, 28],  photo: [19, 7],           jelly: 2, eel: 2, predator: false, currents: 2, schools: 2, plant: 'root',  school: ['#e6e0a8', '#7f8a4a'] },
  tropical: { w: 4800, floor: 1750, net: [2, 4, 6, 5, 16],      photo: [22, 8, 24, 18],   jelly: 4, eel: 2, predator: false, currents: 2, schools: 3, plant: 'coral', school: ['#ffd45a', '#3f7fd8'] },
  ocean:    { w: 5200, floor: 2300, net: [3, 29, 5, 26],        photo: [11, 21, 30, 22],  jelly: 6, eel: 2, predator: true,  currents: 3, schools: 2, plant: 'kelp',  school: ['#cfe2f2', '#5a7f9f'] },
  polar:    { w: 4600, floor: 2100, net: [25, 26, 29],          photo: [9, 21, 11],       jelly: 4, eel: 1, predator: true,  currents: 2, schools: 2, plant: 'kelp',  school: ['#e8f6ff', '#7fa8c8'] },
  deep:     { w: 5400, floor: 2900, net: [23, 28, 26],          photo: [22, 30, 27, 10, 20], jelly: 8, eel: 3, predator: true, currents: 2, schools: 1, plant: 'tube',  school: ['#8fe8ff', '#2f6f8f'] },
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
