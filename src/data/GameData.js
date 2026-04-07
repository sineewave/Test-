// ============================================================
//  GameData — 静态数据：修仙/技能/怪物/NPC/灵宠/物品
// ============================================================
const GameData = (() => {

  // ── 修仙境界 ────────────────────────────────────────────
  const CULTIVATION_STAGES = [
    { name:'炼气期', tier:1, expReq:100,  hpBonus:20,  mpBonus:10, atkBonus:3,  defBonus:2,  skill:'御气术',  color:0x88ccff },
    { name:'筑基期', tier:2, expReq:300,  hpBonus:50,  mpBonus:25, atkBonus:8,  defBonus:5,  skill:'飞剑术',  color:0x55bbff },
    { name:'金丹期', tier:3, expReq:700,  hpBonus:100, mpBonus:60, atkBonus:18, defBonus:12, skill:'金丹爆裂', color:0xffdd55 },
    { name:'元婴期', tier:4, expReq:1500, hpBonus:200, mpBonus:120,atkBonus:35, defBonus:25, skill:'元婴出窍', color:0xff9900 },
    { name:'化神期', tier:5, expReq:3000, hpBonus:400, mpBonus:250,atkBonus:70, defBonus:50, skill:'化神域',   color:0xff5500 },
    { name:'合体期', tier:6, expReq:6000, hpBonus:800, mpBonus:500,atkBonus:140,defBonus:100,skill:'天地合一', color:0xaa00ff },
    { name:'渡劫期', tier:7, expReq:99999,hpBonus:1600,mpBonus:1000,atkBonus:280,defBonus:200,skill:'雷劫九转',color:0xffffff },
  ];

  // ── 技能数据 ──────────────────────────────────────────────
  const SKILLS = {
    '基础剑气': { name:'基础剑气', mpCost:5,  dmgMult:1.2, type:'physical', desc:'凝聚剑气斩敌，造成120%攻击伤害' },
    '御气术':   { name:'御气术',   mpCost:8,  dmgMult:1.5, type:'magic',    desc:'以气驭剑，造成150%法术伤害' },
    '飞剑术':   { name:'飞剑术',   mpCost:12, dmgMult:2.0, type:'magic',    desc:'御剑飞行斩击，造成200%伤害' },
    '金丹爆裂': { name:'金丹爆裂', mpCost:25, dmgMult:3.5, type:'magic',    desc:'金丹爆发，对所有敌人造成350%伤害', aoe:true },
    '元婴出窍': { name:'元婴出窍', mpCost:40, dmgMult:4.0, type:'magic',    desc:'元婴出窍摄魂，必定昏迷敌人', debuff:'stun' },
    '化神域':   { name:'化神域',   mpCost:60, dmgMult:5.0, type:'divine',   desc:'展开神域，大幅提升自身全属性', buff:'allUp' },
    '天地合一': { name:'天地合一', mpCost:80, dmgMult:8.0, type:'divine',   desc:'天地共鸣，造成800%终极伤害', aoe:true },
    '雷劫九转': { name:'雷劫九转', mpCost:0,  dmgMult:12, type:'divine',   desc:'引天劫为己用，无法被免疫', pierce:true },
    // consumable/passive
    '回气丹':   { name:'回气丹',   mpCost:0,  healHp:50,   type:'item',     desc:'恢复50点气血' },
    '灵石':     { name:'灵石',     mpCost:0,  gainExp:20,  type:'item',     desc:'吸收灵气，获得20点修仙经验' },
    '捕灵符':   { name:'捕灵符',   mpCost:0,  capture:true,type:'item',     desc:'尝试捕捉灵宠' },
  };

  // ── 怪物数据 ──────────────────────────────────────────────
  const MONSTERS = [
    // Forest
    { id:'slime',   name:'青苔魔兽', hp:30,  atk:8,  def:3,  spd:4,  exp:15, gold:5,  drop:['灵石'],          sprite:'monster_slime',  color:0x44bb44, desc:'最弱的妖兽，平日在山林间游荡' },
    { id:'ghost',   name:'幽灵',     hp:25,  atk:12, def:1,  spd:8,  exp:18, gold:8,  drop:['灵石','鬼火草'], sprite:'monster_ghost',  color:0xaaccff, desc:'死亡者的怨灵，飘荡在古战场' },
    { id:'wolf',    name:'妖狼',     hp:55,  atk:18, def:8,  spd:12, exp:30, gold:15, drop:['妖狼皮'],        sprite:'monster_wolf',   color:0x886655, desc:'深山中的凶悍妖兽' },
    // Castle
    { id:'knight',  name:'傀儡武士', hp:80,  atk:25, def:15, spd:7,  exp:50, gold:25, drop:['破甲碎片'],      sprite:'monster_knight', color:0x778899, desc:'被邪术操控的武士' },
    { id:'warlock', name:'妖道',     hp:60,  atk:35, def:8,  spd:10, exp:65, gold:40, drop:['道家秘典'],      sprite:'monster_warlock',color:0x993399, desc:'走火入魔的修炼者' },
    // Boss
    { id:'boss_fox',name:'九尾天狐',hp:300, atk:50, def:30, spd:18, exp:300,gold:200,drop:['九尾灵石','狐皮'],sprite:'boss_fox',       color:0xff9933, desc:'上古灵狐，九条尾巴蕴含无尽妖力', isBoss:true },
    { id:'boss_dragon',name:'邪龙',  hp:500, atk:80, def:50, spd:20, exp:500,gold:400,drop:['龙鳞','龙晶'],   sprite:'boss_dragon',    color:0xff2222, desc:'堕落的上古神龙，怒气冲天', isBoss:true },
  ];

  // ── NPC数据 ────────────────────────────────────────────────
  const NPCS = [
    {
      id:'elder_li', name:'李长老', portrait:'npc_elder',
      tileX:14, tileY:9, sprite:'npc_elder',
      role:'quest',
      dialogue:'intro',
      color:0xbbaa88,
      desc:'仙门长老，见识广博，是你修仙之路上的引路人。',
    },
    {
      id:'hua_yue', name:'花月仙子', portrait:'npc_huayue',
      tileX:16, tileY:12, sprite:'npc_female1',
      role:'romance',
      dialogue:'huayue_intro',
      affectionRequired:0,
      color:0xff99cc,
      desc:'花月仙子，容颜倾城，擅长花道与医术，性情温柔。',
      giftHints:['百花灵露','金铃花'],
    },
    {
      id:'jian_ling', name:'剑灵女', portrait:'npc_jianling',
      tileX:8, tileY:14, sprite:'npc_female2',
      role:'romance',
      dialogue:'jianling_intro',
      affectionRequired:0,
      color:0xaaddff,
      desc:'守护古剑冢的剑灵，冷峻而神秘，内心深处渴望自由。',
      giftHints:['灵剑石','碧玉簪'],
    },
    {
      id:'yao_hou', name:'妖后', portrait:'npc_yaohou',
      tileX:22, tileY:8, sprite:'npc_female3',
      role:'romance',
      dialogue:'yaohou_intro',
      affectionRequired:30,
      color:0xcc66ff,
      desc:'妖族女王，霸气侧漏，藏着不为人知的柔情。',
      giftHints:['妖族丹药','夜明珠'],
    },
    {
      id:'merchant', name:'云游商人', portrait:'npc_merchant',
      tileX:11, tileY:13, sprite:'npc_merchant',
      role:'shop',
      dialogue:'merchant',
      color:0xddbb55,
      desc:'走南闯北的商人，手中货物稀奇古怪，价格公道。',
    },
  ];

  // ── 灵宠数据 ──────────────────────────────────────────────
  const PETS = [
    { id:'fox_cub',   name:'小狐狸', hp:40, maxHp:40, atk:12, def:5,  spd:15, expReq:50,  rarity:'普通', skill:'狐火',    evoId:'silver_fox',  color:0xffcc88, desc:'呆萌的小狐狸，喜欢偷食物。' },
    { id:'spirit_cat',name:'灵猫',   hp:35, maxHp:35, atk:8,  def:8,  spd:18, expReq:50,  rarity:'普通', skill:'灵爪',    evoId:'phantom_cat', color:0xaaaaff, desc:'神秘的灵猫，双眼如星。' },
    { id:'jade_turtle',name:'玉龟',  hp:80, maxHp:80, atk:6,  def:20, spd:3,  expReq:80,  rarity:'稀有', skill:'玄甲护盾',evoId:null,          color:0x55ddaa, desc:'千年玉龟，防御无双。' },
    { id:'silver_fox', name:'银狐',  hp:90, maxHp:90, atk:30, def:12, spd:22, expReq:200, rarity:'稀有', skill:'幻狐术',  evoId:'nine_fox',    color:0xddddff, desc:'银白色的狐狸，身上浮现神秘纹路。' },
    { id:'fire_bird',  name:'火鸟',  hp:60, maxHp:60, atk:40, def:8,  spd:25, expReq:200, rarity:'稀有', skill:'炎羽',    evoId:'phoenix',     color:0xff6600, desc:'浑身燃烧的神鸟，怒吼如雷。' },
    { id:'nine_fox',   name:'九尾狐',hp:200,maxHp:200,atk:70, def:35, spd:30, expReq:999, rarity:'传说', skill:'九尾魅术',evoId:null,          color:0xff9933, desc:'传说中的神兽，集九种元素于一身。' },
    { id:'phoenix',    name:'凤凰',  hp:180,maxHp:180,atk:80, def:40, spd:35, expReq:999, rarity:'传说', skill:'涅槃重生',evoId:null,          color:0xff3300, desc:'上古神鸟，涅槃不死，火焰永恒。' },
  ];

  // ── 物品数据 ──────────────────────────────────────────────
  const ITEMS = {
    '回气丹':   { name:'回气丹',   price:30,  type:'consumable', effect:'healHp',  value:50,  desc:'恢复50点气血' },
    '灵石':     { name:'灵石',     price:10,  type:'consumable', effect:'gainExp', value:20,  desc:'吸收灵气，获得20点修仙经验' },
    '捕灵符':   { name:'捕灵符',   price:80,  type:'consumable', effect:'capture', value:1,   desc:'捕捉灵宠用' },
    '百花灵露': { name:'百花灵露', price:100, type:'gift',       giftFor:'hua_yue',           desc:'花月仙子喜爱的灵露' },
    '金铃花':   { name:'金铃花',   price:60,  type:'gift',       giftFor:'hua_yue',           desc:'花月仙子最爱的花卉' },
    '灵剑石':   { name:'灵剑石',   price:150, type:'gift',       giftFor:'jian_ling',         desc:'剑灵女喜爱的宝石' },
    '碧玉簪':   { name:'碧玉簪',   price:200, type:'gift',       giftFor:'jian_ling',         desc:'精致的碧玉发簪' },
    '妖族丹药': { name:'妖族丹药', price:300, type:'gift',       giftFor:'yao_hou',           desc:'妖族特有的珍贵丹药' },
    '夜明珠':   { name:'夜明珠',   price:500, type:'gift',       giftFor:'yao_hou',           desc:'夜间自发光彩的宝珠' },
    '鬼火草':   { name:'鬼火草',   price:50,  type:'material',                                desc:'炼丹材料，价值不菲' },
    '妖狼皮':   { name:'妖狼皮',   price:40,  type:'material',                                desc:'妖狼的皮毛，可制甲' },
    '破甲碎片': { name:'破甲碎片', price:35,  type:'material',                                desc:'傀儡武士的铠甲碎片' },
    '道家秘典': { name:'道家秘典', price:300, type:'book',       effect:'gainExp', value:100, desc:'记载道法的古籍，阅读获得大量修仙经验' },
    '九尾灵石': { name:'九尾灵石', price:800, type:'material',                                desc:'九尾天狐凝聚的灵石，蕴含巨大能量' },
    '龙鳞':     { name:'龙鳞',     price:600, type:'material',                                desc:'邪龙的鳞片，坚不可摧' },
    '龙晶':     { name:'龙晶',     price:1200,type:'material',                                desc:'龙族内丹，炼制神器的绝佳材料' },
  };

  // ── 商店库存 ───────────────────────────────────────────────
  const SHOP_ITEMS = ['回气丹','灵石','捕灵符','百花灵露','金铃花','灵剑石','碧玉簪','妖族丹药'];

  // ── 大地图 (40×26 tiles) ─────────────────────────────────
  //  0=grass 1=path 2=water 3=tree 4=rock 5=flowers 6=ruin 7=house 8=castle
  const WORLD_MAP = [
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,4,4,4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,4,4,3,3,3,3,3,3,4,4,4,4,4,3,3,3,3,3,3,3,3,8,8,8,8,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,4,3,3,3,3,3,3,3,3,4,4,4,3,3,3,3,3,3,3,3,3,8,6,6,8,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,5,5,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,8,6,6,8,3,3,3,3,4,4,3,3,3,3,3,3,3],
    [3,3,3,3,3,5,5,5,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,1,1,1,1,3,3,3,3,4,4,4,3,3,3,3,3,3],
    [3,3,3,3,3,3,5,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,4,3,3,3,3,3,3,3],
    [2,2,2,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [2,2,2,3,3,3,3,3,7,7,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [2,2,3,3,3,3,3,3,7,7,3,3,3,3,1,1,1,1,1,1,1,1,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [2,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,7,7,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,5,5,3,3,3,3,3,3,3,3,1,3,7,7,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,5,5,5,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,5,3,3,3,3,3,3,3,3,3,1,1,1,1,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,4,4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
    [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
  ];

  // monster spawn zones (tile coords where they can roam)
  const MONSTER_SPAWNS = [
    { zone:'forest', monsterId:'slime',   minX:1, maxX:6, minY:1, maxY:6,   count:3 },
    { zone:'forest', monsterId:'ghost',   minX:1, maxX:6, minY:8, maxY:15,  count:2 },
    { zone:'path',   monsterId:'wolf',    minX:14,maxX:22,minY:5, maxY:16,  count:3 },
    { zone:'castle', monsterId:'knight',  minX:22,maxX:27,minY:2, maxY:7,   count:2 },
    { zone:'castle', monsterId:'warlock', minX:20,maxX:28,minY:2, maxY:8,   count:2 },
  ];

  return {
    CULTIVATION_STAGES,
    SKILLS,
    MONSTERS,
    NPCS,
    PETS,
    ITEMS,
    SHOP_ITEMS,
    WORLD_MAP,
    MONSTER_SPAWNS,
    TILE_SIZE: 48,
    MAP_COLS: 40,
    MAP_ROWS: 26,
  };
})();
