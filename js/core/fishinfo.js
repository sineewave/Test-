'use strict';
// AquaWorld — 鱼种博物志（V3）：栖息地、出没条件、饵料、搏斗风格、尺寸、科普、外公批注、未发现时的线索
//
// FISH_INFO[id] = {
//   group:   'freshwater' | 'coastal' | 'reef' | 'pelagic' | 'deep'   (图鉴分章)
//   zones:   FISHING_ZONES / DIVE_ZONES ids where it lives (fishing pools ⊆ zones; dive net / photo lists too)
//   seasons: null | ['spring','summer','autumn','winter']            (Clock.seasonOf keys)
//   times:   null | ['morning','noon','evening','night']             (getCurrentTimeOfDay keys)
//   weather: null | ['sunny','cloudy','rainy','storm','fog','night']  (WEATHER_TYPES keys; 'night' = clear night)
//   bait, fight (FISH_FIGHT_KINDS key), fightLabel, cm:[min,max], kg:[min,max], fact, note, hint
// }
// null = any. Conditions only gate wild spawning (fishAvailable); the codex just shows them.
// Loaded right after data.js / genes.js / clock.js; pure data + two helpers, no DOM.

/** Fight kinds. `base` is the FishFight mechanic in fishing.js (gentle / dash / steady / thrash). */
const FISH_FIGHT_KINDS = {
  gentle: { base: 'gentle', label: '温和' },
  dash:   { base: 'dash',   label: '急冲' },
  steady: { base: 'steady', label: '持续' },
  thrash: { base: 'thrash', label: '甩头' },
  leap:   { base: 'dash',   label: '狂野跳跃' }, // 冲刺时跃出水面（鬼头刀、旗鱼、剑鱼、虹鳟）
  dive:   { base: 'steady', label: '深潜拉锯' }, // 头朝下往深处拽（金枪鱼）
  puff:   { base: 'gentle', label: '鼓气耍赖' }, // 河豚：鼓成球不肯动
  roll:   { base: 'thrash', label: '翻滚绞线' }, // 带鱼、鳗鲡、皇带鱼：扭成一团
  lurk:   { base: 'steady', label: '钻洞死守' }, // 石斑、鲶鱼：往礁洞和泥里钻
};

const FISH_INFO = {
  // ───────────── v2 原有 30 种 ─────────────
  1: { group: 'freshwater', zones: ['river'], seasons: null, times: null, weather: null, bait: '面饵', fight: 'gentle', fightLabel: '温和', cm: [8, 25], kg: [0.02, 0.4],
    fact: '金鱼由野生鲫鱼在中国经过一千多年人工选育而来，宋代就已有人在池中养金鲫。', note: '你奶奶最喜欢的就是这种圆滚滚的小家伙。', hint: '池塘边，一抹会游的橘红色……' },
  2: { group: 'reef', zones: ['coastal', 'tropical'], seasons: null, times: null, weather: null, bait: '虾仁', fight: 'dash', fightLabel: '急冲', cm: [5, 11], kg: [0.005, 0.03],
    fact: '小丑鱼和海葵共生，身上的黏液让它不怕海葵的刺细胞；群体里最大的个体会由雄性变为雌性。', note: '它住在海葵里，像住在会跳舞的花丛中。', hint: '浅礁的花丛里，有橙白相间的小守卫……' },
  3: { group: 'coastal', zones: ['coastal', 'ocean'], seasons: null, times: null, weather: null, bait: '小虾', fight: 'gentle', fightLabel: '温和', cm: [15, 35], kg: [0.2, 1.2],
    fact: '鲳鱼身体侧扁、口很小，主要吃水母和小型浮游动物，成群在近海中层游动。', note: '清蒸最好，一点点姜丝就够了。', hint: '近海的银盘，一闪而过……' },
  4: { group: 'reef', zones: ['coastal', 'tropical'], seasons: null, times: null, weather: null, bait: '藻饼', fight: 'dash', fightLabel: '急冲', cm: [12, 30], kg: [0.1, 0.6],
    fact: '蓝唐王鱼尾柄两侧各有一枚锋利的骨刺，受到威胁时会用它来自卫。', note: '别看它好看，尾巴边上藏着小刀呢。', hint: '珊瑚之间，一片深海般的蓝……' },
  5: { group: 'freshwater', zones: ['ocean', 'tropical'], seasons: null, times: null, weather: null, bait: '红虫', fight: 'gentle', fightLabel: '温和', cm: [8, 15], kg: [0.02, 0.08],
    fact: '神仙鱼原产亚马孙河流域，身体高而侧扁，能轻巧地在水草茎秆之间穿行。', note: '像个穿白纱裙的小姑娘，总是慢慢地游。', hint: '修长的影子，在水草间轻轻摇曳……' },
  6: { group: 'reef', zones: ['tropical'], seasons: null, times: null, weather: null, bait: '小虾', fight: 'gentle', fightLabel: '温和', cm: [10, 20], kg: [0.05, 0.3],
    fact: '许多蝴蝶鱼尾部有假眼斑、真眼睛却藏在黑带里，让捕食者搞错它逃跑的方向。', note: '它尾巴上那只"眼睛"是假的，骗过了多少大鱼。', hint: '一只黄色的蝴蝶，在珊瑚上飞……' },
  7: { group: 'freshwater', zones: ['river', 'mangrove'], seasons: null, times: null, weather: null, bait: '玉米粒', fight: 'thrash', fightLabel: '甩头', cm: [30, 90], kg: [1, 12],
    fact: '锦鲤是鲤鱼的观赏品种，经过精心养护可以活到五六十岁甚至更久。', note: '我年轻时养的那条红白锦鲤，比你爸爸年纪还大。', hint: '一幅会游的锦缎，在水面下慢慢展开……' },
  8: { group: 'freshwater', zones: ['tropical'], seasons: null, times: null, weather: null, bait: '红虫', fight: 'steady', fightLabel: '持续', cm: [12, 20], kg: [0.1, 0.3],
    fact: '七彩神仙鱼的父母会从体表分泌"鱼奶"，刚孵化的小鱼就贴在父母身上吃。', note: '它们一家子贴在一起的样子，最让人心软。', hint: '一块被打翻的调色盘，在暖水里漂……' },
  9: { group: 'freshwater', zones: ['polar'], seasons: null, times: null, weather: null, bait: '红虫', fight: 'dash', fightLabel: '急冲', cm: [5, 8], kg: [0.003, 0.01],
    fact: '斗鱼有特殊的"迷鳃"器官，能直接呼吸水面上的空气，所以能活在缺氧的小水坑里。', note: '两条公的千万别放一起，脾气倔得很。', hint: '冷冷的水里，有一团燃烧的绸缎……' },
  10: { group: 'reef', zones: ['deep'], seasons: null, times: null, weather: null, bait: '鱿鱼块', fight: 'thrash', fightLabel: '甩头', cm: [60, 180], kg: [2, 25],
    fact: '海鳗嘴里还有第二副"咽颌"，能像异形一样伸出来把猎物拖进喉咙。', note: '它张着嘴不是要咬你，是在呼吸。', hint: '岩缝里，一双发亮的眼睛一直盯着你……' },
  11: { group: 'pelagic', zones: ['ocean', 'polar', 'offshore'], seasons: null, times: null, weather: null, bait: '整条鱼', fight: 'steady', fightLabel: '持续', cm: [100, 250], kg: [10, 100],
    fact: '鲨鱼的骨骼全是软骨，牙齿会一排排不断更换，一生能换掉上万颗。', note: '大海少不了它，别怕它，也别小看它。', hint: '远处一片背鳍划开水面……' },
  12: { group: 'freshwater', zones: [], seasons: null, times: null, weather: null, bait: '只能繁育', fight: 'steady', fightLabel: '持续', cm: [20, 40], kg: [0.5, 2],
    fact: '幻彩鱼是只存在于传说中的品种，据说由七彩神仙和斗鱼的血脉一代代繁育而来。', note: '我找了它一辈子。答案也许不在海里，在鱼缸里。', hint: '外公日记里最后一页画着它……' },
  13: { group: 'freshwater', zones: ['river', 'mangrove'], seasons: null, times: null, weather: null, bait: '面饵', fight: 'dash', fightLabel: '急冲', cm: [2.5, 6], kg: [0.001, 0.005],
    fact: '孔雀鱼是卵胎生鱼，小鱼在妈妈肚子里孵化后直接生出来，一出生就会游泳。', note: '小小一条，尾巴倒比身子还神气。', hint: '小溪里，一把撑开的小扇子……' },
  14: { group: 'freshwater', zones: ['river'], seasons: null, times: null, weather: null, bait: '玉米粒', fight: 'gentle', fightLabel: '温和', cm: [30, 100], kg: [1, 20],
    fact: '鲤鱼嘴边有两对触须，能在浑水里靠触觉和味觉找到泥里的食物。', note: '过年总要有条鲤鱼，图个年年有余。', hint: '浑浑的河底，有谁在拱泥巴……' },
  15: { group: 'freshwater', zones: ['river', 'mangrove'], seasons: null, times: null, weather: null, bait: '面饵', fight: 'gentle', fightLabel: '温和', cm: [10, 30], kg: [0.05, 0.6],
    fact: '草金鱼保留了接近祖先鲫鱼的修长体形，耐寒好养，可以在室外池塘过冬。', note: '最皮实的金鱼，适合刚开始养鱼的你。', hint: '池塘里一道橘色的小闪电……' },
  16: { group: 'freshwater', zones: ['mangrove', 'tropical'], seasons: null, times: null, weather: null, bait: '红虫', fight: 'dash', fightLabel: '急冲', cm: [4, 7], kg: [0.003, 0.01],
    fact: '虎皮鱼喜欢成群活动，还爱咬其他鱼的长鳍，所以别和斗鱼、神仙鱼养在一起。', note: '一群虎皮鱼，热闹得像赶集。', hint: '四道黑纹，在水草间窜来窜去……' },
  17: { group: 'freshwater', zones: ['mangrove'], seasons: null, times: null, weather: null, bait: '颗粒饲料', fight: 'gentle', fightLabel: '温和', cm: [12, 22], kg: [0.1, 0.5],
    fact: '血鹦鹉是人工杂交出来的鱼，嘴巴天生合不拢，所以总像在微笑。', note: '它嘴合不上，看起来一直在笑。', hint: '一个红彤彤的笑脸，在树根间……' },
  18: { group: 'freshwater', zones: ['tropical'], seasons: null, times: null, weather: null, bait: '颗粒饲料', fight: 'steady', fightLabel: '持续', cm: [20, 35], kg: [0.4, 1.5],
    fact: '花罗汉是多种慈鲷杂交培育的观赏鱼，额头的大头包是脂肪组织，成年雄鱼尤其明显。', note: '额头越大越神气，它自己也知道。', hint: '一个顶着大头包的家伙……' },
  19: { group: 'freshwater', zones: ['polar', 'river', 'mangrove'], seasons: null, times: null, weather: null, bait: '小鱼', fight: 'thrash', fightLabel: '甩头', cm: [40, 90], kg: [1, 6],
    fact: '亚洲龙鱼是古老的骨舌鱼，雄鱼会把鱼卵含在嘴里孵化，期间一个多月不吃东西。', note: '它一身红鳞，像披着铠甲的将军。', hint: '一身红鳞的将军，在静水中巡视……' },
  20: { group: 'pelagic', zones: ['deep'], seasons: null, times: null, weather: null, bait: '只能繁育', fight: 'steady', fightLabel: '持续', cm: [100, 330], kg: [250, 2300],
    fact: '翻车鱼是世界上最重的硬骨鱼之一，一次能产下约三亿颗卵，常侧躺在海面晒太阳。', note: '它躺在海面晒太阳的样子，懒得可爱。', hint: '海面漂着一个巨大的圆盘……' },
  21: { group: 'pelagic', zones: ['ocean', 'polar', 'offshore'], seasons: null, times: null, weather: null, bait: '活饵', fight: 'dive', fightLabel: '深潜拉锯', cm: [60, 140], kg: [5, 60],
    fact: '金枪鱼不停游动才能让海水流过鳃，一旦停下来就会缺氧，所以它一辈子都在游。', note: '它一辈子都没停下来过，比我还勤快。', hint: '大洋里一枚银蓝色的鱼雷……' },
  22: { group: 'pelagic', zones: ['coastal', 'tropical', 'ocean', 'deep'], seasons: null, times: null, weather: null, bait: '浮游饵', fight: 'steady', fightLabel: '持续', cm: [300, 700], kg: [500, 2000],
    fact: '蝠鲼是脑容量最大的鱼类之一，会定期去"清洁站"让小鱼帮它清理皮肤。', note: '它从头顶飞过时，像天上的云投下的影子。', hint: '一片影子从头顶慢慢飞过……' },
  23: { group: 'deep', zones: ['deep'], seasons: null, times: null, weather: null, bait: '海泥', fight: 'gentle', fightLabel: '温和', cm: [10, 40], kg: [0.1, 1],
    fact: '海参受到威胁时会把内脏喷出来吓退敌人，过一段时间还能重新长出来。', note: '慢吞吞的老实鱼……啊不，它根本不是鱼。', hint: '海底的泥沙里，有什么在慢慢爬……' },
  24: { group: 'coastal', zones: ['coastal', 'tropical'], seasons: null, times: null, weather: null, bait: '丰年虾', fight: 'gentle', fightLabel: '温和', cm: [20, 45], kg: [0.02, 0.1],
    fact: '海马和海龙由雄性负责育儿：雌性把卵产在雄性身上，由爸爸孵化。', note: '这一家是爸爸生孩子，你说有趣不有趣。', hint: '海草里，有一片会动的叶子……' },
  25: { group: 'coastal', zones: ['river', 'coastal', 'polar'], seasons: null, times: null, weather: null, bait: '鱿鱼块', fight: 'gentle', fightLabel: '温和', cm: [40, 120], kg: [1, 30],
    fact: '鳕鱼生活在寒冷海域，下巴有一根触须，鳕鱼肝油曾是许多孩子童年的营养品。', note: '小时候被逼着喝鳕鱼肝油，现在倒有点想念。', hint: '冷水里，一个长胡子的老实人……' },
  26: { group: 'coastal', zones: ['coastal', 'polar', 'ocean', 'deep'], seasons: null, times: null, weather: null, bait: '沙蚕', fight: 'steady', fightLabel: '持续', cm: [25, 70], kg: [0.5, 6],
    fact: '比目鱼小时候两只眼睛长在两侧，长大过程中一只眼睛会慢慢"搬家"到另一侧。', note: '它趴在沙里一动不动，比我午睡还安稳。', hint: '沙地上，有一双眼睛长在同一边……' },
  27: { group: 'deep', zones: ['deep'], seasons: null, times: null, weather: null, bait: '发光饵', fight: 'steady', fightLabel: '持续', cm: [10, 60], kg: [0.1, 5],
    fact: '深海鮟鱇头上的"钓竿"末端住着发光细菌；有些种类的雄鱼很小，会永久附着在雌鱼身上。', note: '深海里自己带灯钓鱼，和我们是同行。', hint: '漆黑的深渊里，亮着一盏小灯……' },
  28: { group: 'coastal', zones: ['mangrove', 'deep'], seasons: null, times: null, weather: null, bait: '昆虫', fight: 'dash', fightLabel: '急冲', cm: [12, 30], kg: [0.05, 0.4],
    fact: '射水鱼能从嘴里喷出水柱，把一米多外树叶上的昆虫打落水中，还会修正光的折射。', note: '它比我投饵还准，我服气。', hint: '红树林下，一道水箭射向树叶……' },
  29: { group: 'pelagic', zones: ['ocean', 'polar', 'offshore'], seasons: null, times: null, weather: null, bait: '鲑鱼卵', fight: 'gentle', fightLabel: '温和', cm: [50, 100], kg: [2, 15],
    fact: '鲑鱼在海里长大，成熟后凭嗅觉找回出生的那条河，逆流而上产卵。', note: '不管游多远，它都记得回家的路。', hint: '溯流而上的身影，不肯回头……' },
  30: { group: 'pelagic', zones: ['ocean', 'deep', 'offshore'], seasons: null, times: null, weather: null, bait: '活饵', fight: 'leap', fightLabel: '狂野跳跃', cm: [150, 340], kg: [20, 100],
    fact: '旗鱼是速度最快的鱼之一，捕猎时会竖起巨大的背鳍把小鱼群赶成一团。', note: '它跳出水面那一刻，整片海都亮了。', hint: '海面上竖起一面蓝色的帆……' },

  // ───────────── V3 新增 30 种 ─────────────
  31: { group: 'freshwater', zones: ['river'], seasons: ['spring', 'summer', 'autumn'], times: ['morning', 'evening', 'night'], weather: null, bait: '活虾', fight: 'dash', fightLabel: '猛扑急冲', cm: [20, 60], kg: [0.3, 3],
    fact: '鳜鱼是只吃活鱼虾的伏击型猎手，"桃花流水鳜鱼肥"说的就是它春天最肥美。', note: '桃花开的时候来河边，它就在石头后面等你。', hint: '桃花落进河里的时候，石缝里有张大嘴……' },
  32: { group: 'freshwater', zones: ['river', 'mangrove'], seasons: null, times: ['evening', 'night'], weather: null, bait: '鸡肝', fight: 'lurk', fightLabel: '钻泥死守', cm: [30, 100], kg: [0.5, 8],
    fact: '鲶鱼没有鳞片，全身布满味蕾，连胡须上都有，在黑暗的浑水里靠"尝味道"找食物。', note: '夜里下一竿鸡肝，它的胡子会先找到。', hint: '天黑以后，河底有长长的胡须在摸索……' },
  33: { group: 'freshwater', zones: ['river', 'coastal'], seasons: null, times: null, weather: null, bait: '活虾', fight: 'dash', fightLabel: '急冲', cm: [30, 100], kg: [0.5, 10],
    fact: '花鲈能在淡水和海水间自由往来，常在河口咸淡水交汇处追捕小鱼小虾。', note: '"江上往来人，但爱鲈鱼美"，古人就馋它。', hint: '河水和海水相遇的地方，银光一闪……' },
  34: { group: 'freshwater', zones: ['river', 'mangrove'], seasons: ['spring', 'summer', 'autumn'], times: ['night'], weather: null, bait: '蚯蚓', fight: 'roll', fightLabel: '翻滚绞线', cm: [40, 100], kg: [0.2, 2],
    fact: '日本鳗鲡在河里生活多年，成熟后游到几千公里外的马里亚纳海域产卵，至今无法完全人工繁殖。', note: '它要回到出生的大洋深处去，路比我们想的都远。', hint: '夏天的雨夜，河边的石缝里……' },
  35: { group: 'freshwater', zones: ['river', 'polar'], seasons: ['autumn', 'winter', 'spring'], times: null, weather: null, bait: '飞蝇', fight: 'leap', fightLabel: '跃水挣扎', cm: [30, 75], kg: [0.5, 6],
    fact: '虹鳟原产北美太平洋沿岸，喜欢清澈冰冷、溶氧丰富的水，水温超过二十度就难以生存。', note: '水越冷，它身上那道彩虹越亮。', hint: '冰凉的溪水里，一道彩虹在逆流……' },
  36: { group: 'freshwater', zones: ['mangrove'], seasons: null, times: null, weather: null, bait: '丰年虾', fight: 'gentle', fightLabel: '温和', cm: [2.5, 4], kg: [0.001, 0.003],
    fact: '霓虹灯鱼来自南美的黑水河，那条蓝线靠鳞片里的反光晶体发亮，晚上休息时颜色会变淡。', note: '一小群在一起，像谁把星星撒进了水里。', hint: '幽暗的黑水里，一串小小的蓝灯……' },
  37: { group: 'freshwater', zones: ['mangrove'], seasons: null, times: null, weather: null, bait: '小鱼', fight: 'thrash', fightLabel: '甩头', cm: [20, 40], kg: [0.4, 1.6],
    fact: '地图鱼（猪鱼）聪明又亲人，能认出喂它的人；尾柄上的假眼斑可以迷惑来咬尾巴的敌人。', note: '养久了它会认得你，一走近就游过来讨吃的。', hint: '一张会游的旧地图，尾巴上画着一只眼……' },
  38: { group: 'freshwater', zones: ['river'], seasons: ['autumn'], times: ['morning', 'evening'], weather: ['rainy', 'fog'], bait: '螺肉', fight: 'dive', fightLabel: '巨力沉底', cm: [150, 400], kg: [100, 500],
    fact: '中华鲟是国家一级保护动物，已在地球上生存了约一亿四千万年；它们在长江与大海之间洄游，秋天上溯产卵。', note: '见到它，就好好看一眼，然后放它回长江去。', hint: '秋雨蒙蒙的清晨，江心有一道披着骨甲的长影……' },
  39: { group: 'coastal', zones: ['coastal', 'tropical'], seasons: ['spring', 'summer'], times: null, weather: null, bait: '虾仁', fight: 'puff', fightLabel: '鼓气耍赖', cm: [15, 40], kg: [0.2, 1.5],
    fact: '河豚受惊时会迅速吞水把身体胀成球；许多种类体内含有剧毒的河豚毒素，必须由专业厨师处理。', note: '它气鼓鼓的样子可爱，可千万别自己下锅。', hint: '春天的河口，有个一碰就生气的小家伙……' },
  40: { group: 'reef', zones: ['tropical'], seasons: null, times: ['evening', 'night'], weather: null, bait: '小鱼', fight: 'steady', fightLabel: '毒棘威慑', cm: [20, 38], kg: [0.3, 1.3],
    fact: '狮子鱼的背鳍棘带有毒腺，被刺会剧痛；它在大西洋是入侵物种，没有天敌，数量暴增。', note: '美得很，也扎得很。远远看着就好。', hint: '黄昏的珊瑚礁，一头张开鬃毛的小狮子……' },
  41: { group: 'reef', zones: ['tropical'], seasons: null, times: ['morning', 'noon'], weather: null, bait: '海藻', fight: 'dash', fightLabel: '急冲', cm: [30, 60], kg: [1, 4],
    fact: '鹦嘴鱼用鸟喙般的牙齿啃食珊瑚上的藻类，消化后排出细沙；很多白沙滩的沙子都出自它们。', note: '你脚下的白沙滩，说不定就是它一口口"造"出来的。', hint: '咔嚓咔嚓，有谁在啃珊瑚……' },
  42: { group: 'reef', zones: ['tropical'], seasons: null, times: ['morning', 'noon'], weather: null, bait: '螃蟹', fight: 'steady', fightLabel: '持续', cm: [60, 200], kg: [10, 190],
    fact: '苏眉（波纹唇鱼）是珊瑚礁上最大的隆头鱼，敢吃有毒的海胆和棘冠海星，已被列为濒危物种。', note: '这位大个子是珊瑚的保镖，钓到了要轻轻放回去。', hint: '礁石边，一个额头高高的大个子在巡逻……' },
  43: { group: 'reef', zones: ['tropical'], seasons: null, times: null, weather: null, bait: '海绵碎', fight: 'dash', fightLabel: '急冲', cm: [20, 40], kg: [0.3, 1.5],
    fact: '皇帝神仙鱼幼鱼是深蓝底白色同心圈，长大后会彻底变成黄蓝条纹，像换了一种鱼。', note: '小时候和长大后判若两鱼，就像你一样。', hint: '珊瑚洞里，有位穿金蓝礼服的贵族……' },
  44: { group: 'reef', zones: ['tropical'], seasons: null, times: ['morning', 'noon'], weather: null, bait: '藻饼', fight: 'dash', fightLabel: '急冲', cm: [12, 20], kg: [0.1, 0.3],
    fact: '黄金吊白天一身亮黄，夜里体色会变暗，并在体侧露出一条白色横带。', note: '阳光一照，就像水里开了一朵向日葵。', hint: '阳光下的礁顶，一片柠檬色在发亮……' },
  45: { group: 'reef', zones: ['tropical'], seasons: null, times: null, weather: null, bait: '螃蟹', fight: 'thrash', fightLabel: '甩头', cm: [25, 50], kg: [0.4, 2],
    fact: '炮弹鱼的第一背鳍棘竖起后能被第二棘"锁住"，躲进岩缝后就拔不出来，因此英文名叫扳机鱼。', note: '它的背刺一锁，谁也别想把它拽出洞。', hint: '黑底白斑的家伙，躲进岩缝就锁住了门……' },
  46: { group: 'reef', zones: ['coastal', 'tropical'], seasons: null, times: null, weather: null, bait: '活虾', fight: 'lurk', fightLabel: '钻洞死守', cm: [40, 120], kg: [2, 40],
    fact: '石斑鱼大多是先雌后雄：年轻时是雌鱼，长大后会转变为雄鱼。', note: '中了钩就往礁洞里钻，起竿要快。', hint: '礁洞深处，一张大嘴在等……' },
  47: { group: 'coastal', zones: ['coastal'], seasons: ['spring', 'summer', 'autumn'], times: null, weather: null, bait: '沙蚕', fight: 'steady', fightLabel: '持续', cm: [25, 100], kg: [0.5, 10],
    fact: '真鲷春季樱花时节洄游到近岸产卵，这时体色最红，在日本被称为"樱鲷"，是喜庆宴席上的鱼。', note: '谁家有喜事，我就送一条红彤彤的真鲷去。', hint: '樱花开时，近海泛起一片粉红……' },
  48: { group: 'coastal', zones: ['coastal'], seasons: ['spring', 'autumn'], times: null, weather: null, bait: '虾仁', fight: 'steady', fightLabel: '持续', cm: [30, 80], kg: [0.4, 4],
    fact: '大黄鱼用鳔和肌肉发出"咕咕"声，渔民过去靠听声音找鱼群；野生大黄鱼曾因过度捕捞几乎绝迹。', note: '鱼汛的时候，夜里能听见海底咕咕地叫。', hint: '春汛的夜里，海底传来咕咕的歌声……' },
  49: { group: 'coastal', zones: ['coastal', 'ocean'], seasons: ['autumn', 'winter'], times: ['evening', 'night'], weather: null, bait: '鱿鱼条', fight: 'roll', fightLabel: '翻滚绞线', cm: [60, 150], kg: [0.5, 5],
    fact: '带鱼常头朝上竖直悬停在水中；身上的银粉是鸟嘌呤结晶，没有真正的鳞片。', note: '它竖着站在水里睡觉，像一排银色的旗杆。', hint: '秋冬的夜海，一根根银带子竖在水里……' },
  50: { group: 'pelagic', zones: ['ocean', 'polar', 'offshore'], seasons: ['summer', 'autumn'], times: ['evening', 'night'], weather: null, bait: '灯光诱集', fight: 'dash', fightLabel: '急冲', cm: [25, 40], kg: [0.1, 0.2],
    fact: '秋刀鱼有趋光性，渔民夜里开灯就能把鱼群吸引过来；它的下颌比上颌长，尖端带一点黄色。', note: '烤秋刀鱼配一点萝卜泥，就是秋天的味道。', hint: '秋夜的船灯下，一群细长的银刀……' },
  51: { group: 'pelagic', zones: ['ocean', 'tropical', 'offshore'], seasons: ['summer', 'autumn'], times: ['morning', 'noon'], weather: null, bait: '飞鱼', fight: 'leap', fightLabel: '狂野跳跃', cm: [60, 200], kg: [3, 40],
    fact: '鬼头刀（鲯鳅）是长得最快的鱼之一，一年就能长到一米多；成年雄鱼额头高高隆起像一面墙，离水后身上的金绿蓝会迅速褪色。', note: '它出水那一瞬间是金子做的，一定要看清楚。', hint: '夏天的漂流木下，一道金绿色的闪电……' },
  52: { group: 'pelagic', zones: ['ocean', 'offshore'], seasons: ['spring', 'summer', 'autumn'], times: ['morning', 'noon', 'evening'], weather: null, bait: '活饵', fight: 'dive', fightLabel: '深潜拉锯', cm: [80, 230], kg: [10, 200],
    fact: '黄鳍金枪鱼成年后第二背鳍和臀鳍会长得又长又弯，像两把金色的镰刀，游速可超过每小时七十公里。', note: '它往下一扎，线轮会唱歌。手要稳。', hint: '深蓝里，两把金色的镰刀划过……' },
  53: { group: 'pelagic', zones: ['ocean', 'polar', 'offshore'], seasons: ['autumn', 'winter'], times: null, weather: null, bait: '整条鲭鱼', fight: 'dive', fightLabel: '巨物深潜', cm: [150, 300], kg: [80, 450],
    fact: '蓝鳍金枪鱼是温血鱼，能让体温高于海水，因此可以横渡寒冷的大洋；太平洋蓝鳍可以长到四百公斤以上。', note: '我这辈子只见过一次，它从船底游过去，像一辆蓝色的车。', hint: '冬天的大洋，一个比船还沉的蓝影子……' },
  54: { group: 'pelagic', zones: ['ocean', 'tropical', 'offshore'], seasons: ['summer', 'autumn'], times: null, weather: null, bait: '鱿鱼', fight: 'steady', fightLabel: '持续', cm: [150, 400], kg: [30, 150],
    fact: '锤头鲨的锤形头部让两眼相距很远，视野更宽，头部下方密布电感受器，能找到埋在沙里的鳐鱼。', note: '它的头像个锤子，可它是用来"找"东西的，不是用来砸的。', hint: '夏天的海峡，成群的影子长着奇怪的头……' },
  55: { group: 'pelagic', zones: ['ocean', 'deep', 'offshore'], seasons: null, times: ['evening', 'night'], weather: null, bait: '鱿鱼', fight: 'leap', fightLabel: '跃水挥剑', cm: [120, 450], kg: [30, 500],
    fact: '剑鱼成年后没有鳞片和牙齿，眼睛旁有专门的"加热器官"让眼睛和大脑保持温暖，白天潜到深海，夜里上浮捕食。', note: '它的剑不是为了打架，是为了把鱼群劈散。', hint: '夜里的深海边缘，一柄长剑在游……' },
  56: { group: 'coastal', zones: ['coastal', 'ocean', 'offshore'], seasons: ['autumn', 'winter', 'spring'], times: null, weather: null, bait: '亮片', fight: 'dash', fightLabel: '急冲', cm: [20, 50], kg: [0.2, 1],
    fact: '鲭鱼（青花鱼）是成群洄游的快速游泳者，肉里富含 Omega-3 脂肪；它的近亲大西洋鲭甚至没有鳔，必须不停地游。', note: '一来就是一大群，竿子都来不及换饵。', hint: '海面下波光粼粼的青色波纹，在成群赶路……' },
  57: { group: 'deep', zones: ['deep'], seasons: null, times: null, weather: null, bait: '发光饵', fight: 'gentle', fightLabel: '温和', cm: [3, 15], kg: [0.002, 0.03],
    fact: '灯笼鱼是海洋中数量最多的鱼类之一，每天夜里成群从深海游到表层觅食，天亮前再沉回去。', note: '天下最勤快的通勤者，每天上下几百米。', hint: '深渊里，一排排小灯笼整齐地亮着……' },
  58: { group: 'deep', zones: ['ocean', 'deep'], seasons: ['winter', 'spring'], times: ['night'], weather: ['storm', 'rainy'], bait: '磷虾', fight: 'roll', fightLabel: '龙王翻身', cm: [300, 800], kg: [50, 270],
    fact: '皇带鱼是世界上最长的硬骨鱼，可超过八米；它常在深海竖直漂游，偶尔被风暴卷到海面，被当作"海蛇"传说的来源。', note: '暴风雨的夜里，我好像真的见过它红色的冠……', hint: '冬夜的暴风雨里，海面浮起一条戴红冠的银龙……' },
  59: { group: 'deep', zones: ['deep'], seasons: ['autumn', 'winter'], times: ['night'], weather: ['fog', 'storm'], bait: '乌贼', fight: 'steady', fightLabel: '缓慢沉重', cm: [100, 200], kg: [30, 90],
    fact: '腔棘鱼曾被认为在六千多万年前就已灭绝，1938年在南非被重新发现；它的肉鳍里有骨骼，和四足动物的祖先关系很近。', note: '它的鳍像小手，好像随时要爬上岸来跟我们打招呼。', hint: '浓雾的夜，深海洞穴里，有谁摆着"小手"……' },
  60: { group: 'pelagic', zones: ['tropical', 'ocean'], seasons: ['spring', 'summer'], times: null, weather: null, bait: '钓不上来', fight: 'steady', fightLabel: '温柔巨人', cm: [400, 1200], kg: [2000, 20000],
    fact: '鲸鲨是现存最大的鱼类，却只吃浮游生物和小鱼；每条鲸鲨身上的白斑排列都独一无二，像指纹一样。', note: '它从你身边游过时，你会觉得自己变成了一条小鱼。', hint: '潜到温暖的深蓝里，会遇见满身星星的巨人……' },

  // ───────────── V4-C 新增 20 种（61–80）─────────────
  // routes: VOYAGE_ROUTES ids (js/core/content.js) where 小鲸号 can troll for it. zones 'offshore' = the voyage waters.
  61: { group: 'reef', zones: ['tropical', 'offshore'], routes: ['atoll'], seasons: null, times: ['morning', 'noon', 'evening'], weather: null, bait: '海绵碎', fight: 'gentle', fightLabel: '绕礁打转', cm: [12, 23], kg: [0.08, 0.4],
    fact: '镰鱼（角镰鱼）是镰鱼科唯一的一种鱼，背鳍的鳍条延长成一根白色长丝；它主要啃食海绵，嘴巴细长，正好伸进礁石缝里。', note: '它拖着一根白飘带巡礁，像在给珊瑚量尺寸。', hint: '珊瑚礁上，一面黑白黄的小旗拖着长长的飘带……' },
  62: { group: 'reef', zones: ['tropical', 'offshore'], routes: ['atoll'], seasons: null, times: null, weather: null, bait: '虾仁', fight: 'gentle', fightLabel: '慢吞吞', cm: [10, 45], kg: [0.05, 1.2],
    fact: '粒突箱鲀的身体包在一副由骨板拼成的硬「盒子」里，只有鳍和尾巴能动；受到惊扰时，它的皮肤会分泌一种能毒死周围小鱼的毒素。', note: '它游起来像一只上了发条的黄色小盒子，嗡嗡嗡。', hint: '礁石间，一只会游泳的黄色小盒子……' },
  63: { group: 'reef', zones: ['tropical', 'offshore'], routes: ['atoll'], seasons: null, times: null, weather: null, bait: '小蟹', fight: 'steady', fightLabel: '贴底拉扯', cm: [30, 70], kg: [0.5, 5],
    fact: '蓝点魟的尾巴上有一两根带毒的尾刺，只在遇到危险时才用；涨潮时它会游进浅浅的礁坪，翻开沙子找小虾和小蟹。', note: '在浅滩赤脚走路时要拖着脚走，把它们轻轻赶开。', hint: '涨潮的礁坪，沙地上撒着一把宝蓝色的星星……' },
  64: { group: 'reef', zones: ['offshore'], routes: ['atoll'], seasons: ['spring', 'summer', 'autumn'], times: null, weather: null, bait: '水面波扒', fight: 'dive', fightLabel: '冲礁蛮力', cm: [60, 170], kg: [5, 80],
    fact: '珍鲹（浪人鲹）是珊瑚礁的顶级掠食者，体长可达 1.7 米；在塞舌尔，人们拍到过它跃出水面，一口咬住低飞的燕鸥幼鸟。', note: '它中了钩就往礁石上冲，想把线磨断。手要硬，心要软。', hint: '环礁的礁盘外，一群银灰色的影子在追着鸟群……' },
  65: { group: 'reef', zones: ['offshore'], routes: ['atoll'], seasons: null, times: null, weather: null, bait: '亮片', fight: 'dash', fightLabel: '闪电冲刺', cm: [50, 165], kg: [2, 45],
    fact: '大魣（大梭鱼）靠爆发式的冲刺捕猎，下颌前突、满口尖牙；它的好奇心很强，常常跟在潜水员身后看个究竟。', note: '它不是坏脾气，只是好奇。看见亮闪闪的东西就忍不住。', hint: '礁外的蓝水里，一根银色的长枪一动不动地悬着……' },
  66: { group: 'coastal', zones: ['coastal'], seasons: null, times: ['morning', 'noon'], weather: null, bait: '糠虾', fight: 'gentle', fightLabel: '随波漂荡', cm: [20, 35], kg: [0.02, 0.1],
    fact: '叶海龙只生活在澳大利亚南部的海藻林里，全身长着叶子一样的皮瓣，靠伪装成一片漂浮的海藻躲避天敌；和海马一样，由爸爸负责把卵带在尾巴下孵化。', note: '我盯着一片海藻看了半天，它忽然眨了一下眼睛。', hint: '白天的海藻丛里，有一片「海藻」在逆着水流慢慢走……' },
  67: { group: 'coastal', zones: ['coastal', 'ocean'], seasons: ['spring', 'summer', 'autumn'], times: null, weather: null, bait: '亮片', fight: 'dash', fightLabel: '急冲', cm: [40, 100], kg: [0.5, 6],
    fact: '蓝点马鲛（鲅鱼）体侧有几排深色小圆点，游速极快、成群追捕小鱼；在中国北方，春天的鲅鱼饺子是一道时令美味。', note: '春天鲅鱼一来，码头上家家户户包饺子。', hint: '春天的近海，一群银蓝色的箭从船头射过……' },
  68: { group: 'pelagic', zones: ['offshore'], routes: ['atoll'], seasons: ['summer', 'autumn'], times: ['morning', 'noon'], weather: null, bait: '大号拖钓假饵', fight: 'leap', fightLabel: '跃水甩枪', cm: [180, 430], kg: [60, 800],
    fact: '蓝枪鱼是体型最大的旗鱼科鱼类之一，雌鱼可超过 800 公斤；它兴奋时体侧会亮出一道道钴蓝色的竖纹。海明威《老人与海》里的那条大鱼，就是一条马林鱼（枪鱼）。', note: '它跳出水面的时候，整片海都安静了。', hint: '环礁外的深蓝里，一柄长枪带着蓝色的闪电……' },
  69: { group: 'deep', zones: ['deep', 'offshore'], routes: ['trench'], seasons: null, times: null, weather: null, bait: '磷虾', fight: 'gentle', fightLabel: '温和', cm: [3, 12], kg: [0.002, 0.02],
    fact: '银斧鱼的身体侧扁得像一把斧头，腹部有一排朝下的发光器，发出的微光正好抵消从上方投下的影子——这种伪装叫「反照明」。', note: '它们把自己的影子藏起来了。真聪明。', hint: '深渊里，一把把银色的小斧子亮着肚皮……' },
  70: { group: 'deep', zones: ['deep', 'offshore'], routes: ['trench'], seasons: null, times: null, weather: null, bait: '发光饵', fight: 'thrash', fightLabel: '甩头', cm: [15, 35], kg: [0.01, 0.1],
    fact: '蝰鱼的尖牙长到闭不上嘴，背鳍第一根鳍条又细又长、末端带着发光器，像一根小钓竿；夜里它会从深海上浮到较浅的水层觅食。', note: '别看它凶，其实还没我的巴掌长。', hint: '黑暗里，一排闭不上的尖牙闪着冷光……' },
  71: { group: 'deep', zones: ['offshore'], routes: ['trench'], seasons: null, times: ['evening', 'night'], weather: null, bait: '水母碎', fight: 'gentle', fightLabel: '慢慢悠悠', cm: [10, 15], kg: [0.01, 0.05],
    fact: '桶眼鱼（大鳍后肛鱼）的头顶罩着一个透明的「头盔」，一对绿色的管状眼睛藏在里面，能朝上望，也能转向前方——直到 2009 年，科学家才第一次拍到活体，弄清它的眼睛会转。', note: '它的眼睛长在头盔里，脸上那两个「鼻孔」才是它的鼻子。', hint: '海沟的夜里，一顶透明的小头盔里亮着两盏绿灯……' },
  72: { group: 'deep', zones: ['offshore'], routes: ['trench'], seasons: null, times: ['evening', 'night'], weather: null, bait: '鱿鱼条', fight: 'roll', fightLabel: '甩尾翻滚', cm: [60, 100], kg: [0.1, 0.6],
    fact: '宽咽鱼（鹈鹕鳗）的嘴大得像一只口袋，下颌能张得比身体还宽；细长的尾巴末端有发光器，在黑暗中一闪一闪，可能是用来引诱猎物的。', note: '它的嘴比肚子还大，我真担心它会把自己吞下去。', hint: '黑暗的海沟里，一张大口袋后面拖着一盏粉红色的小灯……' },
  73: { group: 'deep', zones: ['offshore'], routes: ['trench'], seasons: null, times: null, weather: null, bait: '小虾', fight: 'thrash', fightLabel: '扭身甩头', cm: [30, 60], kg: [0.1, 0.8],
    fact: '热泉绵鳚生活在两三千米深的海底热液喷口旁：喷口的水有三百多度，它却只待在管虫丛之间温和的水里，吃那里的小虾和帽贝。', note: '离热泉那么近还睡得那么香，它一定很怕冷。', hint: '火山海沟的热泉边，管虫丛里探出一张粉白的小脸……' },
  74: { group: 'deep', zones: ['offshore'], routes: ['trench'], seasons: null, times: ['night'], weather: null, bait: '乌贼', fight: 'roll', fightLabel: '蛇形翻滚', cm: [100, 200], kg: [4, 20],
    fact: '皱鳃鲨有六对带褶边的鳃裂和三百多颗三叉形的小牙，样子几千万年都没怎么变，被称为「活化石鲨鱼」；它的怀孕期可能长达三年半，是已知最长的脊椎动物孕期。', note: '它像一条从古书里游出来的海蛇。', hint: '无月的夜里，海沟深处游上来一条围着褶边领子的「海蛇」……' },
  75: { group: 'coastal', zones: ['polar', 'offshore'], routes: ['aurora'], seasons: ['autumn', 'winter', 'spring'], times: null, weather: null, bait: '小鱼', fight: 'leap', fightLabel: '狂野跳跃', cm: [30, 90], kg: [0.5, 12],
    fact: '北极红点鲑是分布最靠北的淡水鱼之一，在北极圈的湖泊里能活到四十多岁；到了产卵季，雄鱼的肚子会变成火焰一样的橙红色。', note: '冰天雪地里的一团火。钓上来别急着拍照，先看看它的肚子。', hint: '冰海的入海口，一条肚子烧得通红的鱼……' },
  76: { group: 'coastal', zones: ['polar', 'offshore'], routes: ['aurora'], seasons: ['winter', 'spring'], times: null, weather: null, bait: '磷虾', fight: 'lurk', fightLabel: '吸住不放', cm: [20, 55], kg: [0.3, 5],
    fact: '圆鳍鱼的一对腹鳍长成了一个吸盘，能把自己牢牢吸在岩石上；它游得很笨拙，却被养殖场请去帮三文鱼吃掉身上的海虱。', note: '它吸在石头上，怎么拽都拽不下来，跟你小时候抱着我的腿一样。', hint: '冰冷的礁石上，吸着一颗长满疙瘩的绿球……' },
  77: { group: 'coastal', zones: ['offshore'], routes: ['aurora'], seasons: null, times: null, weather: null, bait: '海胆', fight: 'thrash', fightLabel: '咬线甩头', cm: [60, 150], kg: [3, 20],
    fact: '大西洋狼鱼满嘴粗壮的犬齿和臼齿，专门咬碎螃蟹、海胆和贝壳；它的血液里有抗冻蛋白，能在接近零度的海底生活。', note: '样子凶，脾气其实很温和。它只是牙口特别好。', hint: '冰海的石头缝里，一张龇着獠牙的老脸……' },
  78: { group: 'deep', zones: ['offshore'], routes: ['aurora'], seasons: null, times: null, weather: null, bait: '磷虾', fight: 'steady', fightLabel: '冰海沉稳', cm: [30, 75], kg: [0.3, 3.5],
    fact: '南极冰鱼是已知唯一成年后血液里没有血红蛋白的脊椎动物，血几乎是透明的；冰冷的海水溶氧多，它靠一颗大大的心脏和粗粗的血管，把氧气送遍全身。', note: '极光不只在北边才有。南边的冰海上，也挂着一样的绿光。', hint: '冰山脚下，一条透明得像冰的鱼……' },
  79: { group: 'deep', zones: ['offshore'], routes: ['aurora'], seasons: ['autumn', 'winter'], times: ['evening', 'night'], weather: null, bait: '整条鳕鱼', fight: 'dive', fightLabel: '冰海沉坠', cm: [250, 600], kg: [200, 1000],
    fact: '格陵兰睡鲨是已知寿命最长的脊椎动物：科学家用眼睛晶状体做碳定年，估计它能活将近四百岁，甚至更久；它每年只长大约一厘米。', note: '它在冰海里慢慢游的时候，我外公的外公还没出生呢。', hint: '极光下的冰海深处，一个比船还老的影子缓缓游过……' },
  80: { group: 'pelagic', zones: ['offshore'], routes: ['aurora'], story: 10, seasons: null, times: ['night'], weather: null, bait: '外公的歌', fight: 'roll', fightLabel: '鲸歌回旋', cm: [600, 1100], kg: [3000, 9000],
    fact: '传说中的鱼：老渔民说，它的歌声能顺着海水传出几百公里。真实的海洋里也有这样的「传声筒」——深海声道能让座头鲸的低频歌声传到极远的地方。', note: '它唱歌的时候，整片海都在听。我听了一辈子，终于等到有人替我回应它。', hint: '极光的尽头，传说中的海域里，有一首唱了很多年的歌……' },
};

/**
 * Can species `id` turn up in the wild right now?  ctx = { zone, season, timeOfDay, weather } (any may be missing).
 * Only gates spawning; it never removes a species already in a pool when its info is missing.
 */
function fishAvailable(id, ctx = {}) {
  const def = typeof FISH_TYPES !== 'undefined' ? FISH_TYPES[id] : null;
  if (def && def.catchable === false) return false;
  const I = FISH_INFO[id]; if (!I) return true;
  if (ctx.zone && I.zones && !I.zones.includes(ctx.zone)) return false;
  if (ctx.season && I.seasons && !I.seasons.includes(ctx.season)) return false;
  if (ctx.timeOfDay && I.times && !I.times.includes(ctx.timeOfDay)) return false;
  if (ctx.weather && I.weather) {
    const w = ctx.weather;
    if (!I.weather.includes(w) && !(w === 'night' && I.weather.includes('sunny'))) return false; // 'night' = a clear night
  }
  return true;
}

/** The context fishAvailable wants, read off the game clock (safe on the title screen / in tests). */
function fishSpawnContext(zoneId) {
  const g = n => (typeof window !== 'undefined' ? window[n] : globalThis[n]);
  const call = n => { try { const f = g(n); return typeof f === 'function' ? f() : null; } catch (e) { return null; } };
  return { zone: zoneId || null, season: call('getCurrentSeason'), timeOfDay: call('getCurrentTimeOfDay'), weather: call('getCurrentWeather') };
}

/** Length (cm) and weight (kg) of a caught fish from its size fraction 0..1 (birthScale-derived) — real-world ranges. */
function fishInfoMeasure(id, frac, rnd = Math.random) {
  const I = FISH_INFO[id]; if (!I) return null;
  const f = Math.max(0, Math.min(1, frac)), [c0, c1] = I.cm, [k0, k1] = I.kg;
  const cm = Math.round((c0 + (c1 - c0) * f) * (0.95 + rnd() * 0.1) * 10) / 10;
  const u = Math.max(0, Math.min(1, (cm - c0) / ((c1 - c0) || 1)));
  const kg = (k0 + (k1 - k0) * Math.pow(u, 2.6)) * (0.92 + rnd() * 0.16);
  return { cm, kg: kg >= 1 ? Math.round(kg * 100) / 100 : Math.round(kg * 1000) / 1000 };
}

if (typeof module !== 'undefined') module.exports = { FISH_INFO, FISH_FIGHT_KINDS, fishAvailable, fishSpawnContext, fishInfoMeasure };
