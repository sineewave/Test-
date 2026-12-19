'use strict';
// AquaWorld — V5-H 猫邻港湾：数据（五只猫邻居、作息、台词、礼物、心事、集市、食谱、钓鱼窍门）
/* ==========================================================================
   HARBOR DATA (logic: js/harbor.js · scene: js/scenes/harbor_scene.js · art: js/render/harbor_cats.js)
   Lines: {name} = the player's cat. Hearts 0..10 (HARBOR_HEART_PTS).
   Dialogue pools: first · tod.{morning,noon,evening,night} · wx.{rainy,storm,fog,sunny,cloudy}
     · season.{spring,summer,autumn,winter} · hearts[tier 0..3] (0–2 / 3–5 / 6–8 / 9–10 hearts) · chat
     · gift.{love,like,ok,dislike,done} · sleep · market · busy (out fishing with you)
   Routine: [fromHour, spot, activity] (hours 6..26; 24 = midnight, 26 = 02:00). 'sleep' = in bed.
   Heart events at 3 / 6 / 9 hearts: lines → a choice (each answer has its own reply and bonus points)
     → closing lines → rewards ({tip}, {recipe}, {wear}, {decor}, {item, n}, {coins}, {pearls}).
   ========================================================================== */
const HARBOR_IDS = ['hb_lang', 'hb_yan', 'hb_su', 'hb_ye', 'hb_fan'];
// points for 0..10 hearts. V5-I: flatter above 3♥ (was 36/50/66/84/104/126/150): a player who drops by most days,
// chats and gives a couple of small gifts heard the 2nd / 3rd heart events ~17 and ~22 days apart; now ~12 and ~15
const HARBOR_HEART_PTS = [0, 6, 14, 24, 34, 44, 56, 68, 82, 96, 112];
const HARBOR_GIFT_PTS = { love: 8, like: 5, ok: 2, dislike: -3 };
const HARBOR_TALK_PTS = 2;
const HARBOR_EVENT_HEARTS = [3, 6, 9];
const HARBOR_COMPANION_HEARTS = 5;
const HARBOR_MARKET_WEEKDAY = 5; // (day-1) % 7 === 5 → 周六
const HARBOR_MEALS_PER_DAY = 3;

/** Scene spots (world units: 1200 × 700, ground points). */
const HARBOR_SPOTS = {
  lang_home: { x: 118, y: 468, name: '浪伯家门口', zone: 'quay' },
  su_home: { x: 292, y: 470, name: '酥饼小馆', zone: 'quay' },
  yan_home: { x: 470, y: 468, name: '颜颜的画室', zone: 'quay' },
  ye_home: { x: 1046, y: 452, name: '灯塔小屋', zone: 'light' },
  fan_home: { x: 846, y: 592, name: '小帆的船', zone: 'boat' },
  plaza: { x: 362, y: 512, name: '港口广场', zone: 'quay' },
  bench: { x: 560, y: 508, name: '海边长椅', zone: 'quay' },
  easel: { x: 214, y: 516, name: '堤岸画架', zone: 'quay' },
  pier_mid: { x: 760, y: 556, name: '栈桥中段', zone: 'pier' },
  pier_end: { x: 938, y: 556, name: '栈桥尽头', zone: 'pier' },
  rocks: { x: 1000, y: 528, name: '灯塔下的礁石', zone: 'light' },
  garden: { x: 600, y: 470, name: '小花圃', zone: 'quay' },
  stall_hb_lang: { x: 150, y: 520, name: '集市 · 鱼饵摊', zone: 'quay' },
  stall_hb_yan: { x: 250, y: 522, name: '集市 · 画摊', zone: 'quay' },
  stall_hb_su: { x: 350, y: 524, name: '集市 · 小吃摊', zone: 'quay' },
  stall_hb_ye: { x: 450, y: 522, name: '集市 · 种子摊', zone: 'quay' },
  stall_hb_fan: { x: 550, y: 520, name: '集市 · 收鱼摊', zone: 'quay' },
};

const HARBOR_CATS = {
  /* ---------------- 浪伯 · the old fisherman who brags ---------------- */
  hb_lang: {
    id: 'hb_lang', name: '浪伯', role: '老渔夫 · 吹牛大王', place: '猫邻港湾', home: 'lang_home', homeName: '蓝色渔夫小屋',
    blurb: '灰色虎斑的老渔夫，你外公老海年轻时的「死对头」。嘴上的鱼一条比一条大。',
    loves: [46, 53, 48], likes: [33, 47, 49, 25, 'energy_bar'], dislikes: [13, 36],
    routine: [[6, 'pier_end', 'fish'], [10, 'plaza', 'brag'], [12, 'su_home', 'eat'], [14, 'pier_end', 'fish'], [17, 'bench', 'whistle'], [20, 'lang_home', 'porch'], [22, 'lang_home', 'sleep']],
    rainy: 'pier_end', act: { fish: 'act', brag: 'act', whistle: 'act', eat: 'stand', porch: 'sit' },
    actName: { fish: '在钓鱼', brag: '在吹牛', eat: '在酥饼小馆蹭饭', whistle: '在吹玉米哨', porch: '在门口歇脚', sleep: '睡着了', market: '在摆鱼饵摊' },
    lines: {
      first: ['哟！你就是老海的外孙{name}？哈！你外公当年钓不过我，天天气得吹胡子！', '新来的小猫？叫我浪伯！这片港湾的鱼，见了我都要绕道走！'],
      tod: {
        morning: ['早起的鱼有猫吃！我四点就下竿了，你看这桶——呃，刚才那条跑了。', '天一亮，鱼就开始排队咬我的钩，烦都烦死了！'],
        noon: ['中午了，酥饼那小子的鱼丸汤，我能喝三大碗！', '太阳正毒，鱼都躲到礁石底下乘凉，跟我一样。'],
        evening: ['晚霞红，明天鱼多。这话我说了五十年，一回没错过！大概。', '傍晚吹吹玉米哨，海风都绕着我走。'],
        night: ['这么晚还在港湾晃？当年我和你外公夜钓，钓上来一条会发光的——算了，你不会信的。'],
      },
      wx: {
        rainy: ['下雨好！雨点打水面，鱼以为是虫子，傻乎乎就咬钩了！', '雨天？我穿着这件毛衣，淋不透！'],
        storm: ['打雷了！想当年我在暴风里钓过一条雷鱼，尾巴一甩，电得我胡子都卷了！'],
        fog: ['起雾了。雾里看不见鱼，鱼也看不见我——公平！'],
        sunny: ['大晴天，海面亮得跟我的鱼钩一样！'],
        cloudy: ['阴天最好钓鱼，鱼不怕自己的影子。这可是独门秘诀，别外传！'],
      },
      season: {
        spring: ['春天鱼开口了，不过最大的那条还是我的——上个月就预定了！'], summer: ['夏天的金枪鱼，劲大得能把船拖着跑！我？我把金枪鱼拖着跑！'],
        autumn: ['秋天的鱼最肥，你外公最爱秋天。哼，我也爱，但我比他更爱。'], winter: ['冬天手冻得握不住竿，可我照钓不误！……今天就算了吧。'],
      },
      hearts: [
        ['钓鱼这事儿，讲究的是气势！你看我这气势！', '我年轻时一天钓过一百条鱼……好吧，九十九条，有一条是鞋。'],
        ['你这小猫有点意思，竿子握得比你外公当年还稳。', '我跟你说个秘密：鱼最怕的是吹哨子。所以我从来不在钓鱼时吹。'],
        ['你外公啊……其实钓得比我好。这话你别告诉别人。', '有你在港湾，我这把老骨头都觉得年轻了。'],
        ['{name}，你是港湾的好渔夫了。老海要是看见，准得意得吹哨。', '我这辈子吹过的牛，加起来能绕港湾三圈。可夸你这句，是真的。'],
      ],
      chat: ['知道为什么叫我浪伯吗？因为我钓鱼的浪花，比别人都大！', '这个玉米哨是你外公送的，我们俩一人一个，在海上用哨声报鱼讯。', '海鸥往哪儿飞，鱼就在哪儿。跟着鸟走，准没错！', '小帆那小子又往我桶里放螃蟹，下回我就把他钓上来！'],
      gift: {
        love: ['这……这是我梦里的鱼！{name}，你怎么知道的？！', '好鱼！比我钓过的——咳，跟我钓过的差不多大！谢了！'],
        like: ['不错不错，有你外公当年的眼光。', '好鱼，晚上让酥饼给我红烧了！'],
        ok: ['嗯？给我的？那我就收下啦，哈哈！'],
        dislike: ['这么小的鱼……塞牙缝都不够！拿回去养着吧。', '哼，这种鱼我都是钓上来就放回去的。'],
        done: ['今天收过你的东西啦，再收我这老脸往哪搁？'],
      },
      sleep: '（屋里传来震天的呼噜声……还有梦话：「这条……比船还大……」）',
      market: ['来来来！浪伯秘制港湾秘饵！咬钩的都是大家伙！', '这鱼饵，你外公当年求了我三年我都没给！今天便宜你！'],
      busy: '浪伯跟你出海去了，他说今天要让你见识见识什么叫真正的钓鱼！',
      fish: { start: ['看好了，小猫！今天让你见识什么叫老渔夫！'], catch: ['不错！不过我年轻时钓的都比这大！', '好竿！有老海的风范！'], rare: ['哇！这……这条我也只在梦里见过！'], idle: ['嘘——鱼在听我们说话呢。', '想当年……啊，鱼咬了吗？'] },
    },
    events: [
      { hearts: 3, title: '比船还大的鱼', kicker: '浪伯 · 心事 1',
        lines: [
          { who: 'hb_lang', text: '{name}，过来坐！今天给你讲个真事儿——绝对是真事儿！', mood: 'proud' },
          { who: 'hb_lang', text: '那年我跟你外公出海，钓上来一条鱼，比我们的船还大！尾巴一甩，浪打到灯塔顶上！', mood: 'talk' },
          { who: 'hb_lang', text: '我一个猫，硬是把它拖了三天三夜……', mood: 'proud' },
        ],
        choice: [
          { label: '哇！那后来呢？', reply: [{ who: 'hb_lang', text: '后、后来？后来它……嗯……', mood: 'surprise' }], pts: 2 },
          { label: '浪伯，你上次说是两天两夜。', reply: [{ who: 'hb_lang', text: '咳咳！三天！两天半！反正很久！', mood: 'surprise' }], pts: 3 },
          { label: '那时候外公在干嘛呀？', reply: [{ who: 'hb_lang', text: '你外公……你外公在……', mood: 'sad' }], pts: 4 },
        ],
        after: [
          { who: 'hb_lang', text: '……好吧。其实那条鱼，是你外公钓的。', mood: 'sad' },
          { who: 'hb_lang', text: '我掉进海里了，他一手拽着我，一手拽着鱼。最后他把鱼放了，把我捞了上来。', mood: 'talk' },
          { who: 'hb_lang', text: '回到港湾，他跟谁都说是我钓的。笨老海……他就是这么个猫。', mood: 'neutral' },
          { who: 'cat', text: '原来外公是这样的人喵……', mood: 'happy' },
          { who: 'hb_lang', text: '拿着，这是我压箱底的窍门——看鸟找鱼。早上海鸥扎堆的地方，鱼最多！还有这几包秘饵！', mood: 'happy' },
        ],
        reward: [{ tip: 'birds' }, { item: 'harbor_bait', n: 3 }] },
      { hearts: 6, title: '另一个玉米哨', kicker: '浪伯 · 心事 2',
        lines: [
          { who: 'hb_lang', text: '（傍晚，长椅上。浪伯握着他的玉米哨，好久没说话。）', mood: 'neutral' },
          { who: 'hb_lang', text: '这哨子，原本是一对。你外公一个，我一个。', mood: 'talk' },
          { who: 'hb_lang', text: '雾天在海上看不见，就吹哨。一长两短：这边有鱼。两长一短：回港吧，天要变了。', mood: 'neutral' },
          { who: 'hb_lang', text: '他走了以后，我吹了一长两短，海那边再没人回我。', mood: 'sad' },
        ],
        choice: [
          { label: '（陪他静静坐一会儿）', reply: [{ who: 'hb_lang', text: '……谢谢你，小猫。坐着就好。', mood: 'neutral' }], pts: 4 },
          { label: '以后我来回您的哨声！', reply: [{ who: 'hb_lang', text: '你？哈……好！说定了，一长两短！', mood: 'happy' }], pts: 4 },
          { label: '外公一定也听见了。', reply: [{ who: 'hb_lang', text: '……嗯。那个老家伙，耳朵好得很。', mood: 'sad' }], pts: 3 },
        ],
        after: [
          { who: 'hb_lang', text: '对了，这件毛衣——是你外公那年落在我船上的。我一直没还。', mood: 'talk' },
          { who: 'hb_lang', text: '现在还给他的外孙，正好。穿上它，海风就吹不透你啦！', mood: 'happy' },
        ],
        reward: [{ wear: 'hb_sweater' }] },
      { hearts: 9, title: '唯一的真事', kicker: '浪伯 · 心事 3',
        lines: [
          { who: 'hb_lang', text: '{name}，我吹了一辈子牛，今天给你讲一件真事。就一件。', mood: 'neutral' },
          { who: 'hb_lang', text: '我和老海七岁那年，用捡来的木板钉了一条船。船底漏水，我们一个划桨一个舀水，划到了灯塔那么远。', mood: 'talk' },
          { who: 'hb_lang', text: '那是我们这辈子钓到的第一条鱼。一条小鲈鱼，还没你的爪子大。', mood: 'happy' },
          { who: 'hb_lang', text: '后来我照着那条破船，做了个瓶中船。做了整整一个冬天。', mood: 'neutral' },
        ],
        choice: [
          { label: '这是我听过最好的故事。', reply: [{ who: 'hb_lang', text: '哈！因为它是真的嘛！', mood: 'proud' }], pts: 3 },
          { label: '那条小鲈鱼后来呢？', reply: [{ who: 'hb_lang', text: '放回海里啦。你外公说，等它长大了再来钓。……它大概在等你吧。', mood: 'happy' }], pts: 4 },
          { label: '浪伯，你也是外公最好的朋友。', reply: [{ who: 'hb_lang', text: '……臭小猫，别惹我这把老骨头掉眼泪。', mood: 'sad' }], pts: 4 },
        ],
        after: [
          { who: 'hb_lang', text: '这个瓶中船，送你了。放在你的鱼缸里吧，让它天天看着鱼。', mood: 'happy' },
          { who: 'hb_lang', text: '记住：钓鱼的乐趣，不在鱼多大，在跟谁一起钓。', mood: 'neutral' },
        ],
        reward: [{ decor: 'deco_bottleship' }, { pearls: 2 }] },
    ],
  },

  /* ---------------- 颜颜 · the shy painter ---------------- */
  hb_yan: {
    id: 'hb_yan', name: '颜颜', role: '画家 · 害羞', place: '猫邻港湾', home: 'yan_home', homeName: '紫色画室',
    blurb: '折耳的重点色小猫，戴着梅子色贝雷帽。画了很多港湾的画，却从来不敢给人看。',
    loves: [5, 6, 8, 'hb_flower'], likes: [7, 13, 36, 41, 43], dislikes: [32, 10],
    routine: [[6, 'yan_home', 'porch'], [8, 'easel', 'paint'], [12, 'bench', 'sketch'], [14, 'rocks', 'paint'], [17, 'easel', 'paint'], [19, 'yan_home', 'porch'], [22, 'yan_home', 'sleep']],
    rainy: 'yan_home', act: { paint: 'act', sketch: 'sit', porch: 'sit' },
    actName: { paint: '在画画', sketch: '在画速写', porch: '在门口发呆', sleep: '睡着了', market: '在摆画摊' },
    lines: {
      first: ['啊……你、你好……我叫颜颜。没、没什么事……', '（她把画板藏到身后，耳朵红了。）你……是新搬来的吗？'],
      tod: {
        morning: ['早上的光……是淡粉色的。我想把它画下来。', '早、早上好……'],
        noon: ['中午的海太亮了，颜料调不出来……', '……要、要看看吗？不，算了……'],
        evening: ['傍晚的颜色最难画……一眨眼就变了。', '你看，晚霞有十七种颜色。……我数过。'],
        night: ['夜里的海不是黑色的……是很深很深的蓝。', '灯塔的光扫过水面的时候……好像有星星落下来。'],
      },
      wx: {
        rainy: ['下雨了……颜料会晕开。不过，晕开也很好看。', '雨天适合在屋里画静物……比如我的茶杯。'],
        storm: ['打、打雷了……我们进屋吧……'],
        fog: ['雾天的港湾像一幅没画完的画。……我喜欢没画完的画。'],
        sunny: ['阳光下的海，有好多好多种蓝……'],
        cloudy: ['阴天的颜色很温柔，不会刺眼睛。'],
      },
      season: {
        spring: ['春天……樱花的粉，要加一点点黄才对。'], summer: ['夏天的影子是紫色的……你注意过吗？'],
        autumn: ['秋天，所有颜色都变暖了。连海都是。'], winter: ['雪是蓝色的。……真的，你仔细看。'],
      },
      hearts: [
        ['……', '（她低下头，假装在调颜料。）'],
        ['你来啦……我、我刚好在画海。', '你的斗篷是很好看的青色……可以借我看看颜色吗？'],
        ['跟你说话……好像没那么紧张了。', '我想画一幅你钓鱼的样子……可以吗？'],
        ['{name}，谢谢你。是你让我敢把画拿出来的。', '以后我的每一幅画里，都偷偷画一个你。……嘘。'],
      ],
      chat: ['好的画，是先看，再画。我每天都在看。', '浪伯的毛衣上有十二种灰色……我数过。', '酥饼的小馆，傍晚时窗子是蜂蜜色的。', '我的贝雷帽是奶奶留下的……她也画画。'],
      gift: {
        love: ['这、这个颜色……！谢谢你，我好喜欢……！', '（她捧着它看了很久很久。）……可以画它吗？'],
        like: ['好漂亮……谢谢。', '它的鳞片在光下会变色……谢谢你。'],
        ok: ['谢、谢谢……'],
        dislike: ['呜……它、它在看我……可以拿走吗……', '对不起……我有点怕这个……'],
        done: ['今天已经收到了……再收我会不好意思的……'],
      },
      sleep: '（窗帘拉着，门上挂着一块小牌子：「在睡觉，请勿打扰」，旁边画了一只打瞌睡的猫。）',
      market: ['彩、彩绘浮球……一个一个画的……要看看吗？', '（她躲在画摊后面，只露出贝雷帽。）'],
      busy: '颜颜跟你去钓鱼了，她带着速写本。',
      fish: { start: ['我……我在旁边画画，不会吵到鱼的。'], catch: ['（沙沙沙——她飞快地画了一笔。）', '好、好漂亮的鱼……'], rare: ['这个颜色……！我要记下来……！'], idle: ['（她在画你的背影。）', '水面的光……一直在动。'] },
    },
    events: [
      { hearts: 3, title: '被风吹走的速写本', kicker: '颜颜 · 心事 1',
        lines: [
          { who: 'cat', text: '（一阵海风，一本速写本啪地落在你脚边，翻开着。）', mood: 'neutral' },
          { who: 'hb_yan', text: '啊——！那、那是我的……！', mood: 'surprise' },
        ],
        choice: [
          { label: '（合上本子，还给她）', reply: [{ who: 'hb_yan', text: '你……没看吗？……谢谢你。', mood: 'shy' }, { who: 'hb_yan', text: '……其实，想看的话……可以看一点点。', mood: 'shy' }], pts: 4 },
          { label: '画得好好看！这是港湾吗？', reply: [{ who: 'hb_yan', text: '你、你看到了……！呜……', mood: 'shy' }, { who: 'hb_yan', text: '……真的，好看吗？', mood: 'surprise' }], pts: 3 },
          { label: '我可以看看吗？', reply: [{ who: 'hb_yan', text: '……嗯。你是第一个问我的。', mood: 'shy' }], pts: 4 },
        ],
        after: [
          { who: 'hb_yan', text: '我画了好多……港湾、灯塔、浪伯的鱼桶……但我从来不敢给别人看。', mood: 'sad' },
          { who: 'hb_yan', text: '怕别人说不好看。……也怕别人说好看，但是是骗我的。', mood: 'shy' },
          { who: 'cat', text: '我觉得画得很好喵！特别是这只海鸥！', mood: 'happy' },
          { who: 'hb_yan', text: '……那是浪伯。', mood: 'neutral' },
          { who: 'hb_yan', text: '噗……这个给你。我画的浮球，放在鱼缸里，会映出彩色的光。', mood: 'happy' },
        ],
        reward: [{ item: 'deco_paintfloat', n: 1 }, { coins: 200 }] },
      { hearts: 6, title: '找不到的蓝', kicker: '颜颜 · 心事 2',
        lines: [
          { who: 'hb_yan', text: '{name}……你出过很远的海，对吧？', mood: 'neutral' },
          { who: 'hb_yan', text: '我想画傍晚的深海。可是调了一百次，都不是那个蓝。', mood: 'sad' },
          { who: 'hb_yan', text: '能告诉我……深海是什么颜色吗？', mood: 'shy' },
        ],
        choice: [
          { label: '像夜光鱼饵，蓝里有一点绿。', reply: [{ who: 'hb_yan', text: '蓝里有一点绿……像这样？（她加了一点点翠绿。）', mood: 'surprise' }], pts: 3 },
          { label: '像鱼鳞反光，一闪一闪的。', reply: [{ who: 'hb_yan', text: '会动的颜色……所以要留白！我怎么没想到……', mood: 'surprise' }], pts: 4 },
          { label: '像我的斗篷，但再深一点。', reply: [{ who: 'hb_yan', text: '（她盯着你的斗篷看了好久。）……找到了。就是这个。', mood: 'happy' }], pts: 4 },
        ],
        after: [
          { who: 'hb_yan', text: '谢谢你……我好像，第一次画对了海。', mood: 'happy' },
          { who: 'hb_yan', text: '作为回礼，教你一个画家的小窍门：看水色辨鱼。晴天水清，看得见水下的颜色，稀奇的鱼总在颜色变化的地方。', mood: 'talk' },
        ],
        reward: [{ tip: 'color' }] },
      { hearts: 9, title: '堤岸上的画展', kicker: '颜颜 · 心事 3',
        lines: [
          { who: 'hb_yan', text: '（堤岸上摆着一排画架。港湾的猫们都来了。）', mood: 'neutral' },
          { who: 'hb_lang', text: '哟！这画里的大鱼——是我钓的那条吧！', mood: 'proud' },
          { who: 'hb_yan', text: '那、那是海鸥……', mood: 'shy' },
          { who: 'hb_yan', text: '{name}……最中间那幅，盖着布的，是给你的。', mood: 'shy' },
          { who: 'cat', text: '（布掀开：夕阳下的栈桥，一只穿青色斗篷的小猫在钓鱼，身后是整个港湾。）', mood: 'surprise' },
        ],
        choice: [
          { label: '这是……我？', reply: [{ who: 'hb_yan', text: '嗯。是我画过最喜欢的一幅。', mood: 'happy' }], pts: 4 },
          { label: '颜颜，你是真正的画家。', reply: [{ who: 'hb_yan', text: '……！（她的耳朵红透了，但这次没有躲。）谢谢。', mood: 'shy' }], pts: 4 },
          { label: '大家都在夸你的画呢！', reply: [{ who: 'hb_yan', text: '因为……你第一个说好看。我才敢拿出来的。', mood: 'happy' }], pts: 3 },
        ],
        after: [
          { who: 'hb_yan', text: '这幅画和小画架，一起送给你。放在鱼缸里……鱼也能看画展。', mood: 'happy' },
        ],
        reward: [{ decor: 'deco_easel' }, { pearls: 2 }] },
    ],
  },

  /* ---------------- 酥饼 · the greedy apprentice cook ---------------- */
  hb_su: {
    id: 'hb_su', name: '酥饼', role: '学徒厨师 · 贪吃', place: '猫邻港湾', home: 'su_home', homeName: '酥饼小馆',
    blurb: '圆滚滚的橘白猫，替出门远行的师傅看着小馆。做菜三分，试吃七分。',
    loves: [50, 56, 49, 48], likes: [3, 25, 29, 33, 14, 'energy_bar'], dislikes: [39, 23],
    routine: [[6, 'su_home', 'cook'], [10, 'plaza', 'deliver'], [11, 'su_home', 'cook'], [14, 'pier_mid', 'snack'], [16, 'su_home', 'cook'], [20, 'plaza', 'snack'], [23, 'su_home', 'sleep']],
    rainy: 'su_home', act: { cook: 'act', snack: 'act', deliver: 'walk' },
    actName: { cook: '在小馆忙活', deliver: '在送外卖', snack: '在偷吃点心', sleep: '睡着了', market: '在摆小吃摊' },
    lines: {
      first: ['欢迎光临酥饼小馆！吃了吗？没吃的话——我也没吃！一起吃吧！', '你好你好！我是酥饼，学徒厨师！师傅出门了，现在小馆归我管！……暂时。'],
      tod: {
        morning: ['早饭吃了吗？我吃了两碗，第三碗在锅里了！', '早上的鱼最新鲜，浪伯刚送来一桶……虽然一半是他吹的。'],
        noon: ['中午啦！午饭时间！我最喜欢的时间！……第二喜欢的是下午茶。', '午饭高峰，忙死了！不过我偷吃了一个鱼丸，又有力气了！'],
        evening: ['晚饭吃什么？我已经想了一下午了！', '傍晚的炊烟，是港湾最好闻的味道！'],
        night: ['夜宵时间！深夜的饭团特别香，你要不要来一个？', '……肚子又叫了。是我的，不是你的。'],
      },
      wx: {
        rainy: ['下雨天就要喝热汤！我这儿有一大锅！', '雨天客人少，可以多试吃几口……嘿嘿。'],
        storm: ['打雷了！我把锅盖扣紧了，汤不能洒！'],
        fog: ['雾天看不清路，但我闻得见：浪伯在烤鱼！'],
        sunny: ['大晴天适合晒鱼干！我晒了二十条，吃了十九条。'],
        cloudy: ['阴天也要吃饱饱！'],
      },
      season: {
        spring: ['春天有嫩海带！做凉拌超好吃！'], summer: ['夏天要吃冰镇西瓜鱼……不是，冰镇西瓜。'],
        autumn: ['秋天的秋刀鱼！一年里最好吃的鱼！我能吃十条！'], winter: ['冬天就要吃火锅！热乎乎的！'],
      },
      hearts: [
        ['吃了吗？吃了吗？吃了吗？', '我的梦想是做出全港湾最好吃的菜！然后自己全吃掉！'],
        ['你来啦！我给你留了一块鱼饼！……咦，不见了。', '师傅说做菜要用心。我觉得还要用胃。'],
        ['{name}，你是我最好的试吃员！比我自己还好！', '我新学了一道菜，第一个做给你吃！'],
        ['等师傅回来，我要告诉他：港湾有个超棒的朋友，叫{name}！', '有朋友一起吃饭，饭就会变得更香。这是真的，我试过！'],
      ],
      chat: ['鱼丸要摔一百下才有弹性！我摔了九十九下，最后一下是浪伯帮我摔的。', '颜颜画的菜单好漂亮，就是我看着会饿。', '页先生每天只吃一个饭团，我好担心他！', '小帆又来偷我的鱼干了！……好吧，是我给他的。'],
      gift: {
        love: ['哇——！！这是今晚的主菜！不对，是今晚的全部菜！', '我要用它做一道新菜，第一口给你吃！'],
        like: ['好新鲜！我闻到了美味的味道！', '谢谢！我会把它变成好吃的！'],
        ok: ['谢谢！这个……可以熬汤！什么都可以熬汤！'],
        dislike: ['呜哇，这个不敢做，师傅说会出事的！', '这个……我、我还没学会怎么做……'],
        done: ['今天已经收过啦！再收我会吃撑的！'],
      },
      sleep: '（小馆门口挂着「打烊」的牌子。里面传来吧唧嘴的声音：「……再来一碗……」）',
      market: ['酥饼家的鱼丸！刚出锅的！一口一个，体力满满！', '买鱼丸送笑容！笑容不要钱！'],
      busy: '酥饼跟你出海去了，他背了一大包点心。',
      fish: { start: ['我带了好多点心！饿了随时说！'], catch: ['这条可以红烧！', '这条做鱼丸！'], rare: ['这、这条太漂亮了，舍不得吃……好吧舍得。'], idle: ['（吧唧吧唧）你要一个饭团吗？', '钓鱼好饿呀……'] },
    },
    events: [
      { hearts: 3, title: '少了一页的菜谱', kicker: '酥饼 · 心事 1',
        lines: [
          { who: 'hb_su', text: '{name}！救命！师傅的菜谱少了一页，是鱼丸汤那页！', mood: 'surprise' },
          { who: 'hb_su', text: '我凭记忆做了一锅……你帮我尝尝？', mood: 'talk' },
          { who: 'cat', text: '（你喝了一口。咸得耳朵都竖起来了。）', mood: 'surprise' },
        ],
        choice: [
          { label: '老实说……太咸了。', reply: [{ who: 'hb_su', text: '呜……果然。谢谢你说真话！师傅说，敢说真话的才是好试吃员！', mood: 'sad' }], pts: 4 },
          { label: '好、好喝！', reply: [{ who: 'hb_su', text: '真的吗？！……（他自己喝了一口）……{name}，你人真好。', mood: 'sad' }], pts: 2 },
          { label: '加点海带，能把咸味压下去。', reply: [{ who: 'hb_su', text: '海带！对！师傅也说过！我怎么忘了！', mood: 'happy' }], pts: 4 },
        ],
        after: [
          { who: 'hb_su', text: '（第二锅。热气腾腾，鲜得连路过的海鸥都停了下来。）', mood: 'happy' },
          { who: 'hb_su', text: '成功了！这一页我重新写好了，抄一份给你！以后你也能自己做鱼丸汤啦！', mood: 'happy' },
          { who: 'hb_su', text: '用两条普通的鱼就能做，喝了浑身是劲！在我这儿「下厨」就行！', mood: 'talk' },
        ],
        reward: [{ recipe: 'soup' }] },
      { hearts: 6, title: '全港湾的晚饭', kicker: '酥饼 · 心事 2',
        lines: [
          { who: 'hb_su', text: '我想请全港湾的猫吃一顿晚饭！可是……', mood: 'neutral' },
          { who: 'hb_su', text: '浪伯要吃大鱼，颜颜不吃辣，页先生只吃一个饭团，小帆只吃甜的……', mood: 'sad' },
          { who: 'hb_su', text: '一道菜，怎么让所有猫都喜欢呢？', mood: 'think' },
        ],
        choice: [
          { label: '做一大条烤鱼，大家自己撒调料！', reply: [{ who: 'hb_su', text: '自己撒！浪伯撒胡椒，小帆撒糖！天才！', mood: 'happy' }], pts: 4 },
          { label: '每只猫做一道小菜？', reply: [{ who: 'hb_su', text: '五道菜……我会累扁的……但是好像很好玩！', mood: 'happy' }], pts: 3 },
          { label: '问问大家想吃什么吧。', reply: [{ who: 'hb_su', text: '对哦！我光顾着自己想了！', mood: 'surprise' }], pts: 3 },
        ],
        after: [
          { who: 'hb_su', text: '（那天晚上，港湾的长桌上摆满了海盐烤鱼。大家吃得眉开眼笑。）', mood: 'happy' },
          { who: 'hb_su', text: '这道海盐烤鱼，用一条少见的鱼就能做，吃了特别顶饱！菜谱送你！', mood: 'happy' },
        ],
        reward: [{ recipe: 'grill' }] },
      { hearts: 9, title: '师傅的信', kicker: '酥饼 · 心事 3',
        lines: [
          { who: 'hb_su', text: '{name}……师傅来信了。', mood: 'neutral' },
          { who: 'hb_su', text: '「酥饼：听港湾的海鸥说，你的鱼丸汤已经比我做得好了。你出师了。」', mood: 'talk' },
          { who: 'hb_su', text: '「小馆以后就是你的了。附上我的压箱底：七彩海鲜锅。第一锅，做给你最重要的朋友吃。」', mood: 'sad' },
        ],
        choice: [
          { label: '恭喜你出师，酥饼大厨！', reply: [{ who: 'hb_su', text: '大、大厨……！嘿嘿嘿……再叫一遍！', mood: 'happy' }], pts: 4 },
          { label: '你一定很想师傅吧。', reply: [{ who: 'hb_su', text: '嗯……想他做的饭，也想他敲我脑袋。', mood: 'sad' }], pts: 4 },
          { label: '第一锅……是给我的吗？', reply: [{ who: 'hb_su', text: '当然啦！除了你还能有谁！', mood: 'happy' }], pts: 3 },
        ],
        after: [
          { who: 'hb_su', text: '（一锅五颜六色的海鲜锅端上了桌。酥饼一口都没偷吃，全推到你面前。）', mood: 'happy' },
          { who: 'hb_su', text: '菜谱也送你！三条不一样的鱼，做一锅，吃完力气更大，连体力上限都会涨一点点！', mood: 'talk' },
        ],
        reward: [{ recipe: 'pot' }, { pearls: 2 }] },
    ],
  },

  /* ---------------- 页先生 · the bookish lighthouse keeper ---------------- */
  hb_ye: {
    id: 'hb_ye', name: '页先生', role: '灯塔看守 · 书虫', place: '猫邻港湾', home: 'ye_home', homeName: '灯塔小屋',
    blurb: '戴圆眼镜的黑猫，围着一条很长的芥末黄围巾。白天看书，夜里守灯。',
    loves: [59, 57, 27, 38], likes: [26, 37, 28, 69, 70], dislikes: [1],
    routine: [[6, 'ye_home', 'sleep'], [9, 'bench', 'read'], [11, 'rocks', 'shells'], [13, 'ye_home', 'read'], [16, 'pier_end', 'watch'], [19, 'ye_home', 'lamp'], [25, 'ye_home', 'sleep']],
    rainy: 'ye_home', act: { read: 'act', shells: 'stand', watch: 'stand', lamp: 'stand' },
    actName: { read: '在看书', shells: '在捡贝壳', watch: '在看海', lamp: '在守灯', sleep: '在补觉', market: '在摆种子摊' },
    lines: {
      first: ['你好。我是这座灯塔的看守，大家叫我页先生。……请不要踩到那本书。', '啊，新面孔。据我的记录，你是今年第一位来访的客人。'],
      tod: {
        morning: ['早上好。守了一夜灯，现在是我的晚安时间。', '晨光适合读诗。夜里适合读航海日志。'],
        noon: ['正午。潮水正在退，礁石缝里会有好东西。', '你知道吗？这座灯塔已经亮了一百二十年，从没灭过。'],
        evening: ['黄昏了，该上去点灯了。', '日落之后七分钟，第一颗星会出现。……来，一起数。'],
        night: ['夜里的海，只有灯塔醒着。还有你。', '今晚的星星很清楚，适合辨认航向。'],
      },
      wx: {
        rainy: ['雨天，灯塔的光会在雨幕里画出一道道光柱。很美。', '下雨是读书的好天气。……其实我觉得什么天气都是。'],
        storm: ['暴风雨夜，灯塔最重要。我得上去守着。'],
        fog: ['起雾了。雾天要拉雾笛，三长一短。……船只全靠它。'],
        sunny: ['晴天能见度十二海里。我测过。'],
        cloudy: ['阴天的光线最均匀，适合看小字。'],
      },
      season: {
        spring: ['春分前后，大潮最大。礁石上会露出平时看不见的东西。'], summer: ['夏夜的银河，正好从灯塔顶上流过。'],
        autumn: ['秋天，候鸟沿着海岸往南飞。灯塔是它们的路标。'], winter: ['冬天夜长，灯要多亮四个小时。……我也能多看四个小时书。'],
      },
      hearts: [
        ['……嗯。', '（他推了推眼镜，翻过一页。）'],
        ['据记载，猫是很好的倾听者。……你也是。', '这本书很有趣，讲的是海流。要借你看吗？'],
        ['{name}，我把你的名字记进灯塔日志了。「今日，友人来访。」', '有人陪着守灯的夜晚，好像短一些。'],
        ['一百二十年的灯塔日志里，你是第一个被写进「友人」栏的名字。', '如果有一天你在海上迷了路，看灯塔。我会一直亮着。'],
      ],
      chat: ['灯塔的光，每十五秒转一圈。认得这个节奏，就认得回家的路。', '浪伯讲的故事，我都记下来了。……真的不多。', '鱼会跟着潮水走。读懂潮汐，就读懂了鱼。', '小帆每晚都在船上看灯塔。我每晚都看见他在看。'],
      gift: {
        love: ['这……这是活着的历史！谢谢你，我要好好记录它。', '（他的眼镜都起雾了。）……太珍贵了。'],
        like: ['很好的标本。谢谢你。', '有意思。我查查书上怎么写的。'],
        ok: ['谢谢。我会记在日志里。'],
        dislike: ['……金鱼的记忆只有七秒是谣言。但我还是不太习惯它这样盯着我。', '呃……谢谢。我会……把它放在离书远一点的地方。'],
        done: ['今天的日志已经记过你的礼物了。明天再来吧。'],
      },
      sleep: '（灯塔小屋的门上贴着纸条：「守夜后补眠中。急事请敲三下。」）',
      market: ['海灯花的种子。夜里会发光，是上一任看守留下的。', '种下去，三天就开花。……书上是这么写的，我也种成功过。'],
      busy: '页先生跟你出海去了，他说要实地观测潮汐。',
      fish: { start: ['今天的潮水正好。我算过了。'], catch: ['记录：一条。很好。', '这个体长……我记一下。'], rare: ['这是……！我得翻翻书……不，我得先拍下来！'], idle: ['潮水快转向了，准备好。', '（他在本子上画潮汐曲线。）'] },
    },
    events: [
      { hearts: 3, title: '手写的潮汐表', kicker: '页先生 · 心事 1',
        lines: [
          { who: 'hb_ye', text: '{name}，你钓鱼的时候，有没有发现有时候鱼特别多，有时候一条都没有？', mood: 'neutral' },
          { who: 'hb_ye', text: '这是我手写的潮汐表。一百二十年来，每一任看守都在记。', mood: 'talk' },
          { who: 'hb_ye', text: '鱼会跟着潮水走。下雨、起雾、夜里，水温一变，深处的鱼就会浮上来。', mood: 'think' },
        ],
        choice: [
          { label: '（认真地听，还记了笔记）', reply: [{ who: 'hb_ye', text: '……你记笔记的样子，很像我小时候。', mood: 'happy' }], pts: 4 },
          { label: '（偷偷打了个哈欠）', reply: [{ who: 'hb_ye', text: '……抱歉，我讲得太久了吗？长话短说。', mood: 'sad' }], pts: 1 },
          { label: '为什么每一任都要记呢？', reply: [{ who: 'hb_ye', text: '因为海不会说话。总得有人替它记着。', mood: 'think' }], pts: 4 },
        ],
        after: [
          { who: 'hb_ye', text: '这份潮汐表的抄本，送给你。下雨、起雾和夜里出海，稀有的鱼会更常出现。', mood: 'talk' },
          { who: 'hb_ye', text: '……别弄丢了。我抄了三个晚上。', mood: 'shy' },
        ],
        reward: [{ tip: 'tide' }] },
      { hearts: 6, title: '星图海螺', kicker: '页先生 · 心事 2',
        lines: [
          { who: 'hb_ye', text: '（夜里，灯塔顶。海风很大，星星很亮。）', mood: 'neutral' },
          { who: 'hb_ye', text: '那是「渔夫座」，那是「回港星」。以前没有灯塔的时候，渔夫靠它们回家。', mood: 'talk' },
          { who: 'hb_ye', text: '上一任看守在这个海螺上刻了整片星图。他说，要留给一个「会抬头看星星」的猫。', mood: 'neutral' },
        ],
        choice: [
          { label: '那颗最亮的是什么星？', reply: [{ who: 'hb_ye', text: '那是回港星。只要它在，你就不会迷路。', mood: 'happy' }], pts: 4 },
          { label: '页先生也会抬头看星星呀。', reply: [{ who: 'hb_ye', text: '……我？我一直低头看书。也许，该多抬头看看。', mood: 'think' }], pts: 4 },
          { label: '（静静地看星星）', reply: [{ who: 'hb_ye', text: '……嗯。这样就很好。', mood: 'happy' }], pts: 3 },
        ],
        after: [
          { who: 'hb_ye', text: '海螺给你。我想，他说的那只猫，就是你。', mood: 'happy' },
        ],
        reward: [{ decor: 'deco_starshell' }] },
      { hearts: 9, title: '灯塔的回信', kicker: '页先生 · 心事 3',
        lines: [
          { who: 'hb_ye', text: '{name}，我有个秘密。每天夜里，我都用灯光给远方的船发一句话。', mood: 'neutral' },
          { who: 'hb_ye', text: '三长两短：「港湾平安，小帆很好。」', mood: 'talk' },
          { who: 'hb_ye', text: '小帆的爸爸妈妈在远洋货船上当水手。我答应过他们，每晚报个平安。', mood: 'neutral' },
          { who: 'hb_ye', text: '昨晚……海的尽头，第一次亮起了回信。', mood: 'surprise' },
        ],
        choice: [
          { label: '要告诉小帆吗？', reply: [{ who: 'hb_ye', text: '我想……让他自己看见。今晚，一起陪他看吧。', mood: 'think' }], pts: 4 },
          { label: '页先生，你一直在守护大家。', reply: [{ who: 'hb_ye', text: '灯塔就是做这个的。……我也是。', mood: 'happy' }], pts: 4 },
          { label: '回信说了什么？', reply: [{ who: 'hb_ye', text: '「谢谢你，守灯人。」……一百二十年来，第一次有船这么说。', mood: 'sad' }], pts: 3 },
        ],
        after: [
          { who: 'hb_ye', text: '这条围巾，是我织的第二条。守夜的时候，脖子会冷。', mood: 'shy' },
          { who: 'hb_ye', text: '戴上它。……以后你也是灯塔的看守之一了。', mood: 'happy' },
        ],
        reward: [{ wear: 'hb_scarf' }, { pearls: 2 }] },
    ],
  },

  /* ---------------- 小帆 · the mischievous little sailor ---------------- */
  hb_fan: {
    id: 'hb_fan', name: '小帆', role: '小水手 · 调皮鬼', place: '猫邻港湾', home: 'fan_home', homeName: '小帆的帆船',
    blurb: '住在小帆船上的虎斑小猫，鼻子上贴着创可贴。最大的梦想是开船去世界的尽头。',
    loves: [2, 39, 11], likes: [1, 4, 45, 24, 62], dislikes: [34, 23],
    routine: [[6, 'fan_home', 'sleep'], [7, 'fan_home', 'spy'], [9, 'plaza', 'play'], [12, 'su_home', 'beg'], [13, 'pier_mid', 'spy'], [16, 'rocks', 'play'], [18, 'fan_home', 'spy'], [21, 'fan_home', 'sleep']],
    rainy: 'fan_home', act: { spy: 'act', play: 'walk', beg: 'stand' },
    actName: { spy: '在用望远镜看海', play: '在到处乱跑', beg: '在小馆讨鱼干', sleep: '睡着了', market: '在摆收鱼摊' },
    lines: {
      first: ['嘿！你就是那个新来的？我是小帆，港湾第一水手！……也是唯一的小水手。', '站住！口令！……哈哈骗你的！我叫小帆，你叫什么？'],
      tod: {
        morning: ['早！我看见一条海豚！真的！……可能是浪伯的胡子。', '早上的海是金色的！我要开船去追太阳！'],
        noon: ['中午！去酥饼哥那里蹭饭啦！', '我在浪伯的鱼桶里放了一只螃蟹，嘘——'],
        evening: ['看！灯塔要亮了！我每天都数它转了几圈！', '傍晚的船都回来了。……爸爸妈妈的船还没有。'],
        night: ['我才不困呢！……（打哈欠）', '晚上能看见远处的船灯，一闪一闪的。'],
      },
      wx: {
        rainy: ['下雨啦！我在船上听雨点打甲板，咚咚咚，像打鼓！', '雨天不能出海……那就在码头踩水坑！'],
        storm: ['打雷了！我、我才不怕！……你能站近一点吗？'],
        fog: ['起雾了！我们来玩捉迷藏吧！你找不到我的！'],
        sunny: ['大晴天！最适合升帆！'],
        cloudy: ['阴天也能出海！真正的水手不怕阴天！'],
      },
      season: {
        spring: ['春天的风最适合放风筝！我的风筝是海鸥形状的！'], summer: ['夏天！跳水！比赛谁溅的水花大！'],
        autumn: ['秋天的风变大了，帆都鼓起来了！'], winter: ['冬天我在船上堆了个雪猫，它叫「小小帆」！'],
      },
      hearts: [
        ['嘿嘿，你猜我口袋里有什么？……是螃蟹！', '比赛跑步吗？从这里到栈桥尽头！预备——我先跑啦！'],
        ['你是我的大副了！大副要听船长的！', '我教你打水手结吧！这个叫「八字结」，这个叫「乱七八糟结」！'],
        ['{name}，你是我最好的朋友！排名第一！第二是海鸥阿白。', '等我长大，开船带你去世界尽头！'],
        ['{name}……谢谢你陪我等爸爸妈妈的船。', '你永远是我船上的大副！这是船长命令！'],
      ],
      chat: ['海鸥阿白是我养大的！它会帮我找鱼！', '页先生每晚都对着海打灯光，我觉得他在给外星人发信号！', '颜颜姐画了我！虽然画得像个土豆。', '浪伯说他钓过鲸鱼。我信！……一半。'],
      gift: {
        love: ['哇哦！！这个这个！我要给阿白看！', '太酷啦！你是全世界最好的大副！'],
        like: ['嘿嘿，谢谢！', '它在吐泡泡！好好玩！'],
        ok: ['给我的？谢谢！'],
        dislike: ['咦——滑溜溜的！拿开拿开！', '呜哇，这个好恶心！……不是说你恶心啦！'],
        done: ['今天已经拿过你的礼物啦！我要做个懂礼貌的水手！'],
      },
      sleep: '（小船随着波浪轻轻摇。舱里传来小小的呼噜，还有梦话：「……爸爸……妈妈……靠岸……」）',
      market: ['收鱼啦收鱼啦！今天特别想要的鱼，价钱翻倍……差不多翻倍！', '小帆收鱼摊！童叟无欺！'],
      busy: '小帆跟你出海去了，他的望远镜一刻也没放下。',
      fish: { start: ['大副！出发！'], catch: ['好耶！', '这条给阿白吃！……开玩笑的！'], rare: ['那边那边！我早就看见它啦！'], idle: ['（举着望远镜）报告：右舷有鱼影！', '我们是不是该升帆了？'] },
    },
    events: [
      { hearts: 3, title: '鞋子上钩', kicker: '小帆 · 心事 1',
        lines: [
          { who: 'hb_lang', text: '上钩了！大家伙！快来看——', mood: 'proud' },
          { who: 'hb_lang', text: '……这是什么？一只靴子？！', mood: 'surprise' },
          { who: 'hb_fan', text: '（栈桥底下传来憋不住的笑声。）噗——嘻嘻嘻……', mood: 'smug' },
        ],
        choice: [
          { label: '（忍不住一起笑出来）', reply: [{ who: 'hb_fan', text: '哈哈哈！你也觉得好笑对吧！我们是一伙的！', mood: 'happy' }], pts: 3 },
          { label: '小帆，去给浪伯道个歉吧。', reply: [{ who: 'hb_fan', text: '……好嘛。浪伯，对不起……下次我挂只螃蟹。', mood: 'sad' }], pts: 4 },
          { label: '下次叫上我一起！', reply: [{ who: 'hb_fan', text: '真的？！你是我的同伙了！', mood: 'smug' }], pts: 3 },
        ],
        after: [
          { who: 'hb_lang', text: '臭小子！……算了，这靴子挺结实，拿来当花盆。', mood: 'neutral' },
          { who: 'hb_fan', text: '嘿嘿。{name}，这个给你，入伙信物！浪伯以前送我的铜哨子，吹起来可响了！', mood: 'happy' },
        ],
        reward: [{ wear: 'hb_whistle' }, { coins: 150 }] },
      { hearts: 6, title: '海鸥阿白', kicker: '小帆 · 心事 2',
        lines: [
          { who: 'hb_fan', text: '{name}，给你介绍我最好的朋友！阿白——！', mood: 'happy' },
          { who: 'hb_fan', text: '（一只海鸥落在他的帆杆上，歪着头看你。）', mood: 'happy' },
          { who: 'hb_fan', text: '它小时候翅膀受伤，掉在我船上。我喂了它一整个冬天的鱼干！', mood: 'talk' },
          { who: 'hb_fan', text: '现在它每天帮我找鱼。海鸥盘旋的地方，下面准有鱼！', mood: 'proud' },
        ],
        choice: [
          { label: '阿白，你好呀！', reply: [{ who: 'hb_fan', text: '它点头了！它喜欢你！', mood: 'happy' }], pts: 4 },
          { label: '小帆真厉害，救了它。', reply: [{ who: 'hb_fan', text: '嘿嘿……其实是酥饼哥的鱼干救了它。', mood: 'smug' }], pts: 3 },
          { label: '能让阿白也帮我找鱼吗？', reply: [{ who: 'hb_fan', text: '可以！我教你认它的叫声！', mood: 'happy' }], pts: 4 },
        ],
        after: [
          { who: 'hb_fan', text: '记住哦：白天钓鱼的时候，看海鸥往哪儿飞，鱼就会更快咬钩！这是船长的独门秘诀！', mood: 'proud' },
        ],
        reward: [{ tip: 'gulls' }] },
      { hearts: 9, title: '远方的船灯', kicker: '小帆 · 心事 3',
        lines: [
          { who: 'hb_fan', text: '（夜里，小帆的船上。他抱着膝盖，看着海的尽头。）', mood: 'neutral' },
          { who: 'hb_fan', text: '爸爸妈妈的船，已经出海三百二十一天了。我每天都数。', mood: 'sad' },
          { who: 'hb_ye', text: '（灯塔亮起：三长两短。）', mood: 'neutral' },
          { who: 'hb_fan', text: '……咦？海那边……有灯在闪！三长……两短！', mood: 'surprise' },
          { who: 'hb_fan', text: '是爸爸妈妈的船！他们在回信！他们看见灯塔了！！', mood: 'happy' },
        ],
        choice: [
          { label: '（紧紧抱住他）', reply: [{ who: 'hb_fan', text: '呜……我才没哭……是海风……', mood: 'sad' }], pts: 4 },
          { label: '他们一定很快就回来了！', reply: [{ who: 'hb_fan', text: '嗯！到时候我要带他们吃酥饼哥的鱼丸，看颜颜姐的画！', mood: 'happy' }], pts: 4 },
          { label: '我们也给他们回个信吧！', reply: [{ who: 'hb_fan', text: '好！我用手电筒！……三长两短，「我很好」！', mood: 'happy' }], pts: 4 },
        ],
        after: [
          { who: 'hb_fan', text: '{name}，这个漂流瓶给你。本来是写给爸爸妈妈的……现在不用了！', mood: 'happy' },
          { who: 'hb_fan', text: '你也可以写给想念的猫。……写给你外公也行哦。', mood: 'neutral' },
        ],
        reward: [{ decor: 'deco_driftbottle' }, { pearls: 2 }] },
    ],
  },
};

/** Little exchanges when two neighbors meet (either can start). */
const HARBOR_CHATTER = [
  { a: 'hb_lang', b: 'hb_fan', lines: [['a', '想当年，我一竿子钓起一头鲸！'], ['b', '上次你说是两头！'], ['a', '……那一头是小的。']] },
  { a: 'hb_lang', b: 'hb_su', lines: [['a', '酥饼！今天的鱼给你红烧！'], ['b', '浪伯，这是一只拖鞋……']] },
  { a: 'hb_lang', b: 'hb_ye', lines: [['a', '老页，记下来：今天我钓了一条大的！'], ['b', '已记录：「浪伯自述，钓了一条大的。」']] },
  { a: 'hb_lang', b: 'hb_yan', lines: [['a', '颜颜，把我画得威风点！'], ['b', '……那、那我把鱼画小一点？'], ['a', '不行！鱼要画大！']] },
  { a: 'hb_su', b: 'hb_ye', lines: [['a', '页先生，书能吃吗？'], ['b', '据记载，有人吃过。不推荐。']] },
  { a: 'hb_su', b: 'hb_fan', lines: [['b', '酥饼哥！有鱼干吗？'], ['a', '最后一条……好吧，给你半条。']] },
  { a: 'hb_su', b: 'hb_yan', lines: [['a', '颜颜，这个蛋糕可以画进画里吗？'], ['b', '可以……但你得等我画完再吃。'], ['a', '……好难。']] },
  { a: 'hb_yan', b: 'hb_ye', lines: [['a', '页先生……这本书的封面，是什么颜色的蓝？'], ['b', '普鲁士蓝。一七零六年发明的。'], ['a', '……好、好厉害。']] },
  { a: 'hb_yan', b: 'hb_fan', lines: [['b', '颜颜姐！画我！画我！'], ['a', '你、你别动……'], ['b', '我没动！是风在动！']] },
  { a: 'hb_ye', b: 'hb_fan', lines: [['b', '页先生，你昨晚又跟外星人说话了！'], ['a', '……是跟船。不过，外星人也不错。']] },
  { a: 'hb_fan', b: 'hb_lang', lines: [['a', '浪伯！你的桶里有只螃蟹！'], ['b', '小——帆——！']] },
  { a: 'hb_ye', b: 'hb_su', lines: [['b', '页先生，今天多吃一个饭团吧！'], ['a', '……两个也可以。谢谢。']] },
];
/** Things neighbors say to themselves now and then (scene bubbles). */
const HARBOR_MUTTER = {
  hb_lang: ['哔——！', '这条起码三尺长！', '鱼啊鱼，快上钩……', '想当年……'],
  hb_yan: ['这里……再加一点蓝。', '光变了……', '（沙沙沙）', '……好看。'],
  hb_su: ['好饿……', '再加一勺盐？', '（吧唧吧唧）', '鱼丸摔一百下！'],
  hb_ye: ['嗯……有意思。', '潮水在涨。', '（翻页）', '第三十七页……'],
  hb_fan: ['报告船长！', '嘿嘿嘿……', '阿白！这边！', '升帆——！'],
};

/* ---------- fishing tips (permanent) and companion bonuses (while fishing together) ---------- */
const HARBOR_TIPS = {
  birds: { from: 'hb_lang', name: '看鸟找鱼', desc: '早上（11:00 前）钓鱼，鱼咬钩更快（等待 −15%）。' },
  color: { from: 'hb_yan', name: '水色辨鱼', desc: '晴天和多云时，更容易钓到少见以上的鱼。' },
  tide: { from: 'hb_ye', name: '潮汐表', desc: '下雨、起雾和夜里，稀有鱼出现得更多。' },
  gulls: { from: 'hb_fan', name: '海鸥指路', desc: '白天钓鱼，咬钩等待 −10%。' },
};
const HARBOR_COMPANION = {
  hb_lang: { name: '老手的经验', desc: '钓到的鱼个头更大（+10%）。', prop: 'rod' },
  hb_yan: { name: '安静作伴', desc: '咬钩后的判定时间 +25%，更不容易错过。', prop: 'sketch' },
  hb_su: { name: '点心补给', desc: '每抛竿 3 次送一个饭团：体力 +6（每次出海最多 5 个）。', prop: 'onigiri' },
  hb_ye: { name: '读懂潮汐', desc: '鱼咬钩等待 −20%。', prop: 'book' },
  hb_fan: { name: '眼尖', desc: '更容易发现稀有鱼（稀有鱼出现率提高）。', prop: 'spyglass' },
};

/* ---------- 酥饼's recipes: cooked and eaten on the spot (3 meals a day) ---------- */
const HARBOR_RECIPES = {
  soup: { name: '鱼丸汤', desc: '两条普通的鱼 → 体力 +35', need: { rarity: ['common'], n: 2 }, stamina: 35 },
  grill: { name: '海盐烤鱼', desc: '一条少见的鱼 → 体力 +50', need: { rarity: ['uncommon'], n: 1 }, stamina: 50 },
  pot: { name: '七彩海鲜锅', desc: '三条不同种类的鱼 → 体力 +80，体力上限 +1（每天一次）', need: { distinct: 3 }, stamina: 80, maxUp: 1 },
};

/* ---------- 港湾集市日 (every 周六, 08:00–16:00) ---------- */
const HARBOR_MARKET = {
  open: 8, close: 16,
  stalls: {
    hb_lang: { title: '浪伯的鱼饵摊', sells: [{ item: 'harbor_bait', n: 3, price: 180, stock: 2 }, { item: 'lucky_bait', n: 1, price: 96, stock: 1 }] },
    hb_yan: { title: '颜颜的画摊', sells: [{ item: 'deco_paintfloat', n: 1, price: 380, stock: 1 }] },
    hb_su: { title: '酥饼的小吃摊', sells: [{ meal: 'snack', name: '酥饼家的鱼丸', desc: '现吃：体力 +25', price: 40, stock: 2, stamina: 25 }] },
    hb_ye: { title: '页先生的种子摊', sells: [{ item: 'hb_seed', n: 1, price: 150, stock: 3 }] },
    hb_fan: { title: '小帆的收鱼摊', buys: true },
  },
  buyMult: 1.25, wantedMult: 1.6,
  cap: 2.0, // V5-I: market factor × stall premium never above ×2.0 (js/harbor.js fishPrice)
  stallCap: 10, // V6-N: 小帆 takes at most 10 fish (or stacks) per market day (js/v6n_economy.js)
};
/** Harbor-only items (names / caps / prices for V3H.reward and the UI). */
const HARBOR_ITEMS = {
  harbor_bait: { name: '港湾秘饵', desc: '浪伯秘制。每次咬钩用掉一个：更容易钓到稀有鱼。', cap: 30, price: 60, icon: 'bait' },
  hb_seed: { name: '海灯花种子', desc: '种在港湾的小花圃里，三天后开花。', cap: 9, price: 150, icon: 'plant' },
  hb_flower: { name: '海灯花', desc: '夜里会发出淡蓝的光。可以送给邻居。', cap: 20, price: 80, icon: 'sparkle' },
};
const HARBOR_GARDEN_DAYS = 3;

/* ==========================================================================
   V7-W dialogue — many more lines for the five neighbours (same pools as above; Harbor.line picks them).
   v7wLines (js/core/content.js) appends in place: js/harbor.js later points NPCS[id].lines at these same
   arrays. New pool: fest.{sakura, matsuri, croaker, icefest} — festival-day lines.
   ========================================================================== */
if (typeof v7wLines === 'function') {
  // V7-W dialogue: 浪伯
  v7wLines(HARBOR_CATS.hb_lang.lines, {
    first: ['小猫，来得正好！我刚钓上一条——呃，它刚游回去了。'],
    tod: {
      morning: ['天刚亮我就钓了三条！……其中两条是想象的。', '早上的海是我的，中午的海也是我的，晚上的……留给页先生。', '早！我的玉米哨还没吹，海鸥就都醒了，它们怕我。', '早潮好，下竿要趁现在。别学酥饼，他早上只会下锅。'],
      noon: ['晌午了，鱼都在打盹，我也该打个盹……就五分钟。', '中午的太阳把胡子晒得翘起来，你看，像不像鱼钩？', '我午饭吃了一条比我还大的鱼。……的一小块。', '下午想钓大的？往远处抛，远处水深，大鱼在下面等着。'],
      evening: ['傍晚的鱼最馋，我说的。……其实是我最馋。', '夕阳下的老渔夫，是港湾最好的风景。颜颜画过我！……画的是海鸥。', '这个点儿鲶鱼该醒了，河里的大胡子，跟我一样。', '收竿啦收竿啦，今天的牛已经吹够了。'],
      night: ['夜里钓鱼？好！鳗鲡只在夜里出来，跟小偷似的。', '夜里海上黑，看灯塔就不会迷路，页先生那小子靠得住。', '我年轻时夜钓一宿能钓满一船！现在……能满一桶就不错了。', '睡不着啊，一闭眼就是你外公在船头吹哨。', '夜里的带鱼亮晶晶的，像一条条银腰带。秋冬才有哦。'],
    },
    wx: {
      rainy: ['雨天去河里！河鱼一淋雨就疯了，咬口又快又多！', '下雨天别回家，回家就输给鱼了！'],
      storm: ['暴风雨里稀有鱼多，可你得有我这么好的身板才行。', '打雷了！快去酥饼那儿躲躲……我是说，去保护酥饼！', '雷声算什么，我打呼噜比雷还响，不信问页先生。'],
      fog: ['雾天稀奇的鱼最多！我在雾里钓过一条金鱼……金子做的。', '雾天我就吹玉米哨，海上的猫一听，就知道浪伯在这儿。', '雾这么大，鱼看不见我，我看不见鱼，就看谁先眨眼。'],
      sunny: ['大太阳！鱼胆子小，稀奇的都躲起来了，正好练练手。', '晴天适合晒鱼干，也适合晒晒我的光辉事迹。', '这么好的天，你外公一定会说：「老浪，出海！」'],
      cloudy: ['阴天出海不晒背，老骨头最舒服。', '阴天的海是灰的，跟我的胡子一个颜色。', '云这么厚，下午可能要下雨，下雨就去河边！'],
    },
    season: {
      spring: ['春天河里的鳜鱼最凶，早晚和夜里扑饵跟老虎似的！', '春天的海风软乎乎的，我的毛衣都不想穿了。', '春天大黄鱼也会回来，去浅海滩涂碰碰运气。', '开春第一竿，我都要先敬你外公一下。', '春天一来，我的老寒腿就好了一半，另一半等夏天。'],
      summer: ['夏天钓鱼要早起，不然鱼没上钩，我先晒熟了。', '夏天的旗鱼跳起来比我的船还高！……我的船不高。', '夏天傍晚，开放海洋的秋刀鱼成群了，别看它名字叫「秋」。', '夏夜躺在船上数星星，数着数着就……呼——', '夏天的海水暖，我能在船边泡一下午脚。'],
      autumn: ['秋天是大黄鱼的季节！黄鱼汛那几天浅滩金光闪闪！', '秋天傍晚，带鱼在浅滩出没，银光一闪一闪的。', '秋天钓的鱼晒成鱼干，酥饼能吃一整个冬天。', '秋风大，帽子要压紧，去年我的帽子飞到灯塔顶上了。', '秋天雨后，河里偶尔有条大鲟鱼，影子像条船！'],
      winter: ['冬天的蓝鳍金枪鱼最肥，一条能抵一个月饭钱！', '冬天雾多，雾里稀奇的鱼也多，可我的老寒腿不答应。', '冬夜太冷，我把玉米哨揣怀里，怕它冻哑了。', '冬天冰钓，鳕鱼最爱冷水，一钓一个准！', '冬天的海风刮脸，我的胡子都结冰碴了。'],
    },
    hearts: [
      ['钓鱼的诀窍？第一，气势；第二，还是气势；第三，饵。', '我这根竿子是祖传的！我爷爷的爷爷……买的。', '你外公？哼，那个老海，钓鱼全靠运气。', '看见这道疤没？被一条鱼咬的！后来它哭着求我放了它。'],
      ['你昨天钓的那条？还行吧。我像你这么大的时候……也就那样。', '今天风好，一起去栈桥尽头？我的老位置分你一半。', '其实我也有钓不上鱼的时候。很少！一年一两回。', '你这竿子握得不错，比我第一次握竿强多了。……就强一点。'],
      ['你外公年轻时比我还能吹。只是他吹的，后来都成真了。', '有时候我在栈桥坐一下午，啥也不钓，就看海。', '那只靴子的事你别提了！……好吧，那靴子还挺合脚。', '{name}，你钓鱼的样子，让我想起七岁那年的老海。'],
      ['这辈子吹过的牛，就你听得最认真。', '以后港湾的老渔夫就是你了。我嘛，退休当吹牛顾问。', '老海要是知道我把好位置让给你，一定笑掉大牙。', '{name}，谢谢你，让我这把老骨头又想出海了。'],
    ],
    chat: ['往你看得见的鱼旁边抛，它一转头就咬！我教你的，记住了！', '水里游过闪闪发光的鱼，就往它身边抛，那可是稀罕货！', '晚上七点以后，夜里出没的鱼就醒了，咬口特别好！',
      '远洋上漂着木头的地方，底下常躲着鬼头刀，拖着饵过去准有。', '鱼汛那天，那种鱼多得能踩着过河！睡前看看明天有没有。', '酥饼的鱼丸汤，一碗下去浑身是劲，比能量棒还管用！',
      '页先生说灯塔亮了一百二十年。我说那他比我还能吹。', '颜颜画我从来不画胡子，说胡子太难画。我看她是嫉妒。', '小帆那小子将来能当船长，就是太皮。跟老海小时候一样。'],
    gift: {
      love: ['这……这比我钓过最大的还大！……一点点。', '好家伙！今晚全港湾吃鱼，我请客，酥饼掌勺！'],
      like: ['嗯！有眼光！跟我当年一样有眼光！', '好东西，我收下了，明天出海就靠它了！'],
      ok: ['哈哈，你这小猫还挺懂事！', '行，收下了！回头给你讲个故事作回礼！'],
      dislike: ['这么小？我的鱼钩都比它大！'],
      done: ['够了够了，再收我就得请你吃饭了，钱包不答应。'],
    },
    market: ['港湾秘饵！咬钩的都是大家伙！不信？问我的胡子！', '买鱼饵送故事！故事比鱼饵还长！'],
    fish: { start: ['今天这片海，我说了算！'], catch: ['嘿！这条够红烧了！', '收得漂亮！我年轻时也这么收……差不多。'], rare: ['老天爷！你外公看见了得跳起来！'],
      idle: ['（呼——呼——）……我没睡！我在听鱼！', '再等等，大的都沉得住气。'] },
    fest: {
      sakura: ['樱花钓鱼赛？我年年第一！……我年年参加。', '比长短？我的鱼最长，故事更长！'],
      matsuri: ['夏日祭捞金鱼？那是小孩玩的！……再来一次，刚才不算！', '祭典的烤鱼摊，我一个人能吃垮它！'],
      croaker: ['黄鱼汛！浅滩上的大黄鱼多得能踩着过河！', '黄鱼汛那几天，我的鱼桶一天要倒三回！'],
      icefest: ['冰钓节！你外公凿的冰洞比我的圆。就这一件事他比我强。', '冰上坐久了，屁股都冻成冰块了，哈哈！'],
    },
  });
  // V7-W dialogue: 颜颜
  v7wLines(HARBOR_CATS.hb_yan.lines, {
    first: ['（她的画笔掉在地上，又赶紧捡起来。）……你、你好。'],
    tod: {
      morning: ['早上的海……有一点点粉，一点点金。', '我、我起得很早，因为光最好的时候只有一会儿。', '早上的露水里有好多小彩虹……你看见了吗？', '（她在画晨光里的灯塔，画了一半，又擦掉重来。）'],
      noon: ['中午的影子最短……不好画。', '午饭……我、我忘了吃。酥饼又要说我了。', '正午的海面亮得像一张白纸，我不敢下笔。', '中午我会去长椅那边画速写……人少。'],
      evening: ['傍晚的云……像打翻的颜料盘。', '夕阳落下去那一刻，海是紫色的，只有三秒。', '我、我想画晚霞里的你……可以站着别动吗？就一下。', '天黑之前，我要把今天的颜色都记下来。'],
      night: ['夜里的颜色很少……所以每一种都很珍贵。', '我在画星星，可星星一直眨眼，好难画……', '晚上港湾的窗子都是暖黄色的，像一颗颗糖。', '（她提着小灯，在画灯塔的光。）……嘘。'],
    },
    wx: {
      rainy: ['雨天的颜色都变深了，像被水洗过……就是被水洗过。', '雨点落在水面，一圈一圈的……我画了一下午。'],
      storm: ['闪电是白色的……不，有一点点紫。我、我还是好怕。', '暴、暴风雨天，我把画都收进来了……一张都没淋湿。', '浪好大……我们离岸边远一点，好吗？'],
      fog: ['雾天稀奇的鱼会多一点……浪伯说的。我、我信他一半。', '雾里的灯塔，像一颗毛茸茸的月亮。', '雾天什么都是灰的……只有你的斗篷是青色的。'],
      sunny: ['晴天的阴影是蓝色的，大家都以为是灰色。', '太阳好，我、我可以在外面画一整天。', '晴天水很清，能看见水下的颜色……好漂亮。'],
      cloudy: ['阴天没有刺眼的光，颜色都很诚实。', '多云的时候，云影在海面上走……像大鱼。', '阴天适合调灰色……灰色有一百种。'],
    },
    season: {
      spring: ['春天的花……我想全画下来，可是来不及。', '春天的绿嫩嫩的，加一点黄，再加一点点白。', '春雨过后，海边的颜色特别干净。', '春天……是新颜料盒的味道。', '春天的风会把画纸吹跑……我、我用石头压住了。'],
      summer: ['夏天的海最蓝……我用光了三管钴蓝。', '夏天的傍晚好长，我可以多画一会儿。', '夏、夏天太热了，颜料干得好快……', '夏天的西瓜……也是很好看的颜色。酥饼说也很好吃。', '夏天的雨……是透明的银色。'],
      autumn: ['秋天的大黄鱼……金色的，像会游泳的阳光。', '秋天的叶子我捡了一百片，每一片颜色都不一样。', '秋天的光是斜的……影子拉得好长好长。', '秋天的海有一点点橘色……你、你仔细看。', '秋天适合画浪伯……他的毛衣和秋天是一个颜色。'],
      winter: ['冬天的雪地里，灯塔的光是暖黄色的。', '冬、冬天手好冷，握不住笔……我戴了半指手套。', '下雪的时候港湾好安静……我喜欢安静的颜色。', '冬天的海是铅灰色的……可浪尖是白的，很亮。', '冬天……我想画一幅热乎乎的画，送给酥饼的小馆。'],
    },
    hearts: [
      ['……你、你在看我的画吗？还没画完……', '（她往后退了一小步。）……对、对不起，我不太会说话。', '那、那个……你的影子挡到光了。……不、不是让你走！', '我只是在画画……不、不用管我。'],
      ['你、你又来了……今天的光很好。', '我画了一张小小的港湾……给、给你看一眼。', '你说话的声音……是暖色调的。', '今天……我、我主动跟你打招呼了。'],
      ['现在，我、我可以一边跟你说话一边画画了。', '你钓上来的鱼，我都画在速写本最后几页了。', '{name}，你觉得……我的画，会有人喜欢吗？', '跟你在一起的时候，颜色好像变亮了。'],
      ['以前我只画海，现在我画港湾的大家，还有你。', '{name}，你是我画里出现最多的猫。', '我、我不再把画藏起来了。……谢谢你。', '等我开画展，第一张票给你。不、不要钱！'],
    ],
    chat: ['水里游过闪闪的鱼……往、往它身边抛竿，它会来咬的。', '浮漂在水面点两下……那是鱼在试探，别、别急着提竿。', '雾天稀奇的鱼多，晴天普通的鱼多……我、我画过一张对比图。',
      '鱼缸里的鱼开心了，会游到玻璃边看你……我画过它们看人的样子。', '小帆的创可贴，每天都换一种颜色。我、我数过。', '页先生的围巾是芥末黄……我、我也想要一条。',
      '酥饼的鱼丸是象牙白，最好看的白。', '奶奶说，画画就是把喜欢的东西留住。'],
    gift: {
      love: ['这么多颜色……我、我要画好几天才画得完。', '谢、谢谢你……这是今天最好看的颜色。'],
      like: ['它的鳞片……像一盒新颜料。谢谢。', '我、我会把它画进下一幅画里。'],
      ok: ['……谢谢。我、我会好好收着的。', '（她小声地说了句谢谢，耳朵红红的。）'],
      dislike: ['它、它的胡子……一直在动……'],
      done: ['今、今天已经收到了……明天、明天再……'],
    },
    market: ['这、这个浮球……画了三个晚上。', '买、买画的话……我可以帮你签个名。很小的。'],
    fish: { start: ['我、我坐在旁边就好……不吵你。'], catch: ['（她悄悄比了个大拇指。）', '鳞片在光下……好、好漂亮。'], rare: ['别、别动！让我先记住它的颜色！'],
      idle: ['（沙沙沙……她在画浮漂。）', '海面上的光……一闪一闪的。'] },
    fest: {
      sakura: ['樱花钓鱼赛……河边全是粉色，我、我要去写生。', '比赛的大家好认真……我、我在画他们认真的脸。'],
      matsuri: ['夏日祭的灯笼……红和橘挨在一起，好温暖。', '我、我捞到一条金鱼！……画下来了，又放回去了。'],
      croaker: ['黄鱼汛……浅滩金灿灿的，像打翻了一罐金粉。', '大黄鱼的金色……我调了一上午也调不出来。'],
      icefest: ['冰、冰钓节……冰面是淡蓝色的，有一点点绿。', '冰灯里的光……是我见过最暖的冷色。'],
    },
  });
  // V7-W dialogue: 酥饼
  v7wLines(HARBOR_CATS.hb_su.lines, {
    first: ['你闻到了吗？是我的鱼丸！……还没煮好，那是我的口水。'],
    tod: {
      morning: ['早饭最重要！我已经吃了一顿半了。', '早上的鱼最新鲜，我每天第一个去码头等浪伯！', '早！锅里的粥熬了一晚上，香吧？', '天一亮小馆就开张，饿了随时来！'],
      noon: ['午饭高峰！一只手端盘子，一只手……偷吃。', '中午吃饱了，下午钓鱼才有力气！这是厨师的建议！', '今天的午饭特别好吃，因为是我做的。', '中午太阳大，我在门口支了个凉棚，进来坐！'],
      evening: ['晚饭做什么好呢？红烧？清蒸？还是……都做！', '灯一亮，小馆就是港湾最暖和的地方！', '晚饭前偷吃一口不算偷吃，算试味道！', '傍晚收网的渔船回来了，我去挑最新鲜的！'],
      night: ['深夜食堂开张啦！只招待饿肚子的猫。', '夜里钓的带鱼，第二天煎着最香！', '我的肚子在唱歌，它说想吃夜宵。', '太晚啦，吃完这个饭团就回家睡觉，好吗？'],
    },
    wx: {
      rainy: ['下雨天，熬一锅鱼汤，听着雨声喝，最舒服！', '雨天河里的鱼最好钓，钓了拿来，我给你做！'],
      storm: ['打雷了！我的锅盖都在跳！', '暴风雨天，小馆的窗户要关好，汤不能凉。', '这种天别出门了，在我这儿吃饱了再说！'],
      fog: ['雾天我闻得见每家在做什么菜。页先生今天又只吃饭团。', '起雾了，我的眼镜……我没有眼镜。那就是锅里的蒸汽！', '雾天稀奇的鱼多？那稀奇的菜也该多！'],
      sunny: ['晴天！晒鱼干！晒被子！晒我自己！', '太阳好的时候，海带晒得脆脆的，咔嚓咔嚓！', '大晴天，适合去码头野餐！'],
      cloudy: ['阴天也要吃饱！这是小馆的店训！', '阴天最适合炖菜，慢慢炖，不着急。', '云像棉花糖……我饿了。'],
    },
    season: {
      spring: ['春天的嫩笋配鱼片，鲜得眉毛都掉了！', '春天的大黄鱼也来啦！不只秋天有哦！', '樱花季的便当，要摆成樱花的形状！', '春天还钓得到鲭鱼，赶紧趁季节！', '春天万物生长，我的肚子也是。'],
      summer: ['夏天要吃凉面！配冰镇鱼片！', '夏天的西瓜，我能吃半个！另一半给小帆。', '夏天太热，我的鱼丸都出汗了。', '夏天的海风咸咸的，跟我的汤一个味道。', '夏天傍晚，开放海洋的秋刀鱼开始成群啦！烤架准备好了！'],
      autumn: ['秋天！秋刀鱼！带鱼！大黄鱼！我的季节到了！', '黄鱼汛那几天，我每天都做黄鱼面！', '秋天的鱼都在长膘，我也是。', '秋天要贴秋膘！师傅说的！', '秋风一吹，就想喝一碗热乎乎的鱼丸汤。'],
      winter: ['冬天的带鱼和鲭鱼还在，火锅的料不愁！', '冰钓的鳕鱼做成鳕鱼汤，暖到尾巴尖！', '冬天的夜好长，夜宵要多做一份。', '下雪了，我在门口堆了个雪人，鼻子是鱼丸。', '冬天手冷，揉鱼丸都揉不圆了。'],
    },
    hearts: [
      ['你喜欢吃什么？不知道？那我先给你做一碗试试！', '我做的饭，第一口要给客人。……第二口是我的！', '新客人第一碗汤半价！……其实我没收过钱。', '你闻闻，香不香？这是我的独门秘方：盐。'],
      ['今天的鱼饼，我特地给你留了一块！……还剩半块。', '你钓的鱼好新鲜！我可以拿来当招牌菜吗？', '你吃饭的样子好香，看得我又饿了。', '师傅说，看一只猫爱吃什么，就知道它是什么样的猫。'],
      ['{name}，你的口味我都记住了：不放葱，多放鱼！', '你来了，小馆的灯都亮了一点。', '我在试新菜，你是第一个尝的！做好心理准备！', '做饭做累了，一想到你会来吃，就不累了。'],
      ['{name}，你是小馆的「荣誉食客」，永远免费！', '我做的每一道菜，都有一点点是为你做的。', '要是有一天我开了大饭店，第一桌留给你。', '和你一起吃饭，饭会变香。这是真的，我又试过了！'],
    ],
    chat: ['鱼丸汤只要两条普通的鱼，喝一碗浑身是劲！', '少见的鱼别急着卖，做成海盐烤鱼，体力一下就满一大截！', '我这儿一天最多做三顿，再多师傅会骂我的。',
      '出海饿了就吃东西，饿着肚子钓不上大鱼！……这是我的理论。', '浪伯每次吃完都说「还行」，然后再来一碗。', '小帆说长大要当船长，我说那你得先学会自己做饭。',
      '颜颜吃饭的时候也在画画，饭都凉了。', '页先生的饭团，我偷偷在里面多塞了一条小鱼。嘘！'],
    gift: {
      love: ['这个这个！今晚的菜单我已经想好了！', '太新鲜了！我要用它做一道「{name}特供」！'],
      like: ['好东西！我收进小馆的仓库里！', '谢谢！我会把它变成好吃的……大概。'],
      ok: ['什么都可以入菜！……这个也可以吧？', '谢谢！我先放着，等我想到怎么做！'],
      dislike: ['师、师傅说这个不能乱做……会出大事的！'],
      done: ['今天已经收啦！仓库塞满了！……其实是我的肚子塞满了。'],
    },
    market: ['刚出锅的鱼丸！排队排队！不许插队，浪伯！', '小吃摊限量供应，卖完就收摊回家吃饭！'],
    fish: { start: ['饭团、鱼干、点心，都带齐了！出发！'], catch: ['这条清蒸！', '晚上加菜啦！'], rare: ['这条……我要先拍照再决定怎么做！'],
      idle: ['要不要来块鱼干？我还有……一块。', '钓鱼钓久了，肚子会叫的。'] },
    fest: {
      sakura: ['樱花便当！饭团捏成花瓣的形状，一盒五瓣！', '比赛的大家都饿了吧？便当半价！……今天真的收钱！'],
      matsuri: ['夏日祭我摆鱼丸摊！一口一个，体力满满！', '祭典的苹果糖……我已经吃了三个，是试吃！'],
      croaker: ['黄鱼汛！今天的菜单：黄鱼面、黄鱼汤、黄鱼饼！', '大黄鱼送来就做，送两条做两道！'],
      icefest: ['冰钓节！钓到鳕鱼拿来，我给你炖一锅暖暖的！', '冰上冷，喝碗热汤再去！不收钱！'],
    },
  });
  // V7-W dialogue: 页先生
  v7wLines(HARBOR_CATS.hb_ye.lines, {
    first: ['……欢迎。请在访客簿上签个名。你是第三千零一位。'],
    tod: {
      morning: ['早上好。我刚记完昨夜的风向，现在去睡觉。', '晨雾散得快，九点以后能见度就好了。……我观察的。', '早上的潮水在退，礁石上会露出小螃蟹。', '日出比昨天早了一分钟。我记下了。'],
      noon: ['午饭？吃过了，一个饭团。酥饼又要叹气了。', '中午是灯塔最闲的时候，灯不用点，书可以看。', '正午读诗，傍晚读海图，夜里读航海日志。', '下午三点，海风转向。这是一百二十年的记录。'],
      evening: ['天快黑了，我该上去点灯了。……你要一起吗？', '晚霞红，明天晴。浪伯说的。我查过记录，准确率六成。', '傍晚以后，夜行的鱼会出来活动，比如灯笼鱼。', '日落后回港的船越来越多，灯塔得亮着。'],
      night: ['灯塔的光转一圈十五秒。我数了三十年。', '今晚月亮很亮，海面像铺了一层银箔。', '午夜之后，海上只剩我和鱼醒着。', '夜钓的话，注意凌晨两点。灯塔还亮着，你却会睡着。'],
    },
    wx: {
      rainy: ['雨天，河川和红树林的淡水鱼更活跃。记录显示如此。', '下雨了。雨声是读书最好的背景音。'],
      storm: ['暴风雨。灯塔的光要比平时更亮。我得上去了。', '据记载，夏秋的暴风雨多半会变成台风，远洋会封海。', '暴风雨的夜里，深海的皇带鱼会上浮……冬春才有。'],
      fog: ['雾天稀有鱼最多。数据：是晴天的两倍半。', '冬天的雾最多，其次是秋天。我有统计表。', '雾笛三长一短。听见了，就往灯塔这边走。'],
      sunny: ['晴天，能见度十二海里。……我刚又测了一次，还是十二。', '晴天的稀有鱼最少，适合钓普通的鱼，攒钱。', '晴天适合晒书。书也需要晒太阳。'],
      cloudy: ['多云。中午前后天气可能会变，带伞。', '阴天的光线最适合看小字，我能多看二十页。', '多云的天空……那朵云像一只打瞌睡的猫。'],
    },
    season: {
      spring: ['春天的天气最多变，晴、雨、雾轮着来。', '春季第八到第十天，樱花钓鱼赛。我在日历上画了一朵花。', '春分前后海鸟北飞。今年比去年多十二只。', '春天的书适合在窗边读。', '春天的潮水涨得快，礁石边的小水洼一会儿就满了。'],
      summer: ['夏天天气最晴，雾最少。……我的雾笛很寂寞。', '夏日祭在夏季第十四到十六天。灯塔那几天也挂灯笼。', '夏夜的银河从灯塔顶上流过。……我想起一首诗。', '夏天日落晚，点灯的时间也晚。', '夏天适合读航海日志，因为窗外的海也在航行。'],
      autumn: ['秋季第六到第九天是大黄鱼汛。我把日子圈在日历上了。', '秋天的雾开始多起来，稀有鱼也会多。', '秋天的夜里，深海的腔棘鱼……要雾天或暴风雨才行。', '候鸟南飞的季节。它们认得灯塔。', '秋天的书页翻起来是脆的。'],
      winter: ['冬天的雾一年里最多。雾笛要常拉。', '冬天夜长，灯要多亮四个小时……我说过了吗？记下来。', '冬季第十到十三天，冰钓节。极地冰川那几天谁都能去。', '格陵兰睡鲨能活四百年。我只想活到读完这些书。', '下雪的夜里，灯塔的光柱是白色的，像一条路。'],
    },
    hearts: [
      ['……请稍等。这一页还有三行。', '据记录，你今天是第二次路过这里。', '（他抬头看了你一眼，又低头翻书。）……嗯。', '灯塔不对外开放。……不过，你可以在门口站一会儿。'],
      ['这本书讲海流，第一百页有张图，我很喜欢。', '你的问题很好。我查到答案了，抄在纸上给你。', '我把你钓的鱼记在了灯塔日志的空白处。', '今天的潮水正好。……我只是想跟你说这一句。'],
      ['{name}，你是我这个月说话最多的对象。比书还多。', '有你来，我会多泡一杯茶。已经成习惯了。', '我在写一本《港湾观察记》。你在第三章。', '你外公以前也来过灯塔，在访客簿上画了一条鱼。'],
      ['{name}，以后的灯塔日志，你的名字我写在第一行。', '要是有一天我不守灯塔了，我想把它交给会抬头的猫。', '你让我知道，书外面的世界也很好读。', '一百二十年的看守里，我是最幸运的那一个。因为有你。'],
    ],
    chat: ['睡前看一眼明天的预报：天气、节日、鱼汛，都写着。', '日历上写着这个季节的节日、集市和鱼汛，我每天都看。', '季节限定的鱼快走的时候，睡前的预报会提醒你还剩几天。',
      '夜里出没的鱼：鲶鱼、鳗鲡、带鱼、灯笼鱼……我列了张表。', '抛得越远水越深，稀有的鱼越多。这是物理，也是经验。', '小帆以为我在跟外星人说话。我决定暂时不澄清。',
      '浪伯的故事我都编了号。今天讲的是第四百一十二号的变体。', '颜颜问我普鲁士蓝的来历，我讲了四十分钟。她很有礼貌地睡着了。'],
    gift: {
      love: ['我在书上读过它好多次……第一次亲眼看见。', '请稍等，我要把今天的日期写下来。这是重要的一天。'],
      like: ['有意思的鱼。我翻翻图鉴，看它住在哪一页。', '谢谢。今天的日志又多了一行。'],
      ok: ['谢谢。我记一笔：「友人赠礼。」', '收到了。……该怎么回礼呢？我查一下。'],
      dislike: ['……它的眼睛一直盯着我的书。我们需要谈谈。'],
      done: ['今天的赠礼栏已经写满了。明天那一页还空着。'],
    },
    market: ['海灯花的种子，种下三天开花。夜里会发光。', '种子摊……其实我更想摆个旧书摊。'],
    fish: { start: ['潮水正在涨。时间正好。'], catch: ['记录：又一条。', '不错的弧线。你的抛竿很稳。'], rare: ['这条……我要查三本书才能确认它的名字。'],
      idle: ['（翻书的声音）……它们在等潮水转向。', '据统计，第七竿最容易上鱼。……这是我编的。'] },
    fest: {
      sakura: ['樱花钓鱼赛按长度排名。我负责把成绩抄进日志。', '樱花花期很短，比赛也是。……要珍惜。'],
      matsuri: ['夏日祭。灯塔今晚也挂上灯笼，算是跟船打个招呼。', '捞金鱼的纸网，泡水越久越容易破。这是物理。'],
      croaker: ['黄鱼汛。浅海滩涂的大黄鱼，咬口是平时的五倍。我核对过。', '黄鱼汛的夜里，海底有咕咕声。我记在日志里了。'],
      icefest: ['冰钓节，极地冰川这几天对所有人开放。', '冰面下的水比空气暖。鱼在下面，比我们舒服。'],
    },
  });
  // V7-W dialogue: 小帆
  v7wLines(HARBOR_CATS.hb_fan.lines, {
    first: ['报告！发现新面孔一名！……我是说，你好！'],
    tod: {
      morning: ['早！阿白已经去巡逻了，我负责吃早饭！', '早上的船出港了，我一条一条地数。', '早上好！今天的任务是：找到浪伯的拖鞋。', '我用望远镜看见太阳出来了！它也在看我！'],
      noon: ['中午啦！去酥饼哥那儿蹭饭！你一起吗？', '我在栈桥上晒太阳，晒成一只小帆干。', '中午的海鸥最吵，阿白说它们在抢午饭。', '嘘——浪伯在打盹，我们去他鱼桶里放个惊喜！'],
      evening: ['傍晚的风最适合升帆！可惜我的帆有个洞。', '天黑前要回船上，这是我跟页先生的约定。', '灯塔亮了！一、二、三……它又转了一圈！', '晚霞好红，像酥饼哥煮的番茄汤。'],
      night: ['晚上我在船上看星星，有一颗一直跟着我。', '我一点都不困……（小声）你能再陪我一会儿吗？', '夜里的海浪声，像有人在讲故事。', '页先生的灯光一闪一闪，好像在说晚安。'],
    },
    wx: {
      rainy: ['下雨天！穿上雨靴去踩水坑，啪嗒啪嗒！', '雨天河里的鱼最好钓！浪伯说的！'],
      storm: ['打雷了……我、我在保护阿白，不是害怕！', '暴风雨的时候，爸爸说要把帆收起来。我收好了！', '（他抱着望远镜缩到你身后。）……船长命令：你别走。'],
      fog: ['雾天！我是雾里的海盗！你找得到我吗？', '雾里的灯塔好像一个大灯泡！', '浪伯说雾天稀奇的鱼多，我们去钓一条大的！'],
      sunny: ['大晴天！阿白飞得好高好高！', '太阳好，望远镜能看好远……还是看不到爸爸妈妈的船。', '晴天我要给小船刷漆！刷成你斗篷的颜色！'],
      cloudy: ['阴天的海是灰色的，像一只大猫在睡觉。', '云跑得好快，比我还快！', '阴天适合玩捉迷藏，影子都不见了！'],
    },
    season: {
      spring: ['春天海鸥宝宝出生了！阿白当叔叔了！', '春天放风筝，阿白以为风筝是它的朋友。', '春天的海风是甜的！……可能是酥饼哥在做糖。', '春天河豚又来啦！它一鼓气就变成球，好好笑！', '春天下过雨，栈桥下面会冒出好多小螃蟹！'],
      summer: ['夏天要跳水！水花比浪伯的还大！', '夏天的螃蟹最多，浪伯的鱼桶要遭殃啦！', '夏天的晚上，萤火虫会飞到船上来。', '夏天我想去热带海域，那里有鬼头刀！', '夏天的太阳把我的创可贴晒出了印子！'],
      autumn: ['秋天的风好大，我的帆鼓得像酥饼哥的肚子！', '秋天的落叶飘到海上，像一艘艘小船。', '秋天有黄鱼汛，浅滩上全是金色的鱼！', '秋天我在船上挂一串松果，阿白喜欢啄。', '秋天的晚上好凉，我盖了两床被子。'],
      winter: ['雪猫「小小帆」又堆好啦！眼睛是两颗鱼丸。', '冬天的海好冷，阿白缩成一个毛球。', '冬天我在船舱里写信，写给爸爸妈妈。', '下雪的时候，港湾像一块大蛋糕。', '冬天的灯塔光照在雪上，亮晶晶的！'],
    },
    hearts: [
      ['你会打水手结吗？不会？我也不太会！', '我的创可贴是勋章！每一个都是冒险的证明！', '阿白不喜欢陌生人，可它刚才看了你两眼。', '比赛吗？谁先跑到栈桥尽头……算了，你跑得太快。'],
      ['大副！今天的任务是：巡逻港湾！', '告诉你我的秘密基地：在灯塔后面的礁石洞里。', '你钓鱼的时候，阿白在天上帮你看着！', '我今天只往浪伯桶里放了一只螃蟹，进步了吧？'],
      ['{name}，你是我除了阿白以外最好的伙伴！', '我给你画了张海图……有点乱，但宝藏在这儿！', '我想爸爸妈妈的时候，就来找你玩。', '等我的船修好了，你就是第一个乘客！'],
      ['{name}，以后我当了真正的船长，你就是我的大副。永远的！', '我现在打雷都不怕了！……有你在旁边的时候。', '谢谢你陪我长大一点点。', '等爸爸妈妈回来，我要第一个介绍你！'],
    ],
    chat: ['看见闪闪发光的鱼没？快往它旁边抛！它会来咬！', '集市日我摆收鱼摊，每周六！价钱比平时好哦！', '收鱼摊上「特别想要的鱼」价钱更高！记得看牌子！',
      '远航的时候，海鸟扎堆的地方底下准有大鱼！阿白教我的！', '小丑鱼在浅海滩涂和热带海域都有，我最喜欢它！', '颜颜姐画画的时候不能吵她，不然她会脸红到耳朵。',
      '页先生的书好多，我想借一本有海盗的。他说没有。', '酥饼哥的鱼干放在左边第二个罐子里。嘘——', '每天早上码头边会漂来闪闪的东西，捡起来不花体力！'],
    gift: {
      love: ['酷！我要拿给阿白看！阿白，快来！', '这是我收到过最酷的礼物！你是最好的大副！'],
      like: ['好可爱！我给它取个名字……就叫「小大副」！', '谢谢！我会把它养在船上的水桶里！'],
      ok: ['给我的？嘿嘿，谢谢！', '我收下啦！船长谢谢大副！'],
      dislike: ['滑、滑溜溜的！它在扭！快拿走！'],
      done: ['今天收过啦！做水手要守规矩！……这句是页先生教的。'],
    },
    market: ['收鱼啦！好鱼好价钱，小帆不骗人！', '今天的特价鱼写在牌子上了！是我写的，字有点歪！'],
    fish: { start: ['起锚！大副，我们出发！'], catch: ['好大一条！阿白，你看见没？', '大副真厉害！'], rare: ['我就说吧！我的望远镜从来不骗人！'],
      idle: ['报告大副：海面平静，鱼在睡觉。', '（他把望远镜倒过来看你）你好小哦！'] },
    fest: {
      sakura: ['樱花钓鱼赛！我要钓最长的鱼！比我还长的那种！', '樱花瓣落在阿白头上，它以为自己戴了帽子！'],
      matsuri: ['夏日祭！我要捞十条金鱼！……三条也行。', '黑龙睛最难捞，可它分数最高！我盯上它了！'],
      croaker: ['黄鱼汛！收鱼摊今天只要大黄鱼……开玩笑的，都要！', '浅滩上全是金色的鱼，阿白都看呆了！'],
      icefest: ['冰钓节！在冰上挖洞钓鱼，好酷！', '我在冰上滑了一跤……不疼！一点都不疼！'],
    },
  });
  // V7-W dialogue: what they mutter to themselves, and little two-neighbour exchanges
  v7wLines(HARBOR_MUTTER, {
    hb_lang: ['哼，今天的风不错。', '鱼呢？鱼呢？', '老海啊……'],
    hb_yan: ['蓝里有一点绿……', '这个影子……', '再淡一点……'],
    hb_su: ['鱼丸要圆……', '盐少了？', '香！'],
    hb_ye: ['风向，东南。', '记下来。', '第一百二十年。'],
    hb_fan: ['阿白，下来！', '左满舵！', '嘿嘿，没被发现。'],
  });
  HARBOR_CHATTER.push(
    { a: 'hb_lang', b: 'hb_ye', lines: [['b', '浪伯，上周你说那条鱼有三尺长。'], ['a', '对！'], ['b', '今天你说的是五尺。'], ['a', '……它长大了！']] },
    { a: 'hb_su', b: 'hb_lang', lines: [['a', '浪伯，鱼丸汤还要吗？'], ['b', '要！……三碗！'], ['a', '您上回说只喝一碗的。']] },
    { a: 'hb_su', b: 'hb_yan', lines: [['a', '颜颜，你画的这条鱼看起来好好吃。'], ['b', '那、那是你的肖像……']] },
    { a: 'hb_fan', b: 'hb_ye', lines: [['a', '页先生！外星人回信了吗？'], ['b', '没有。……不过一只海鸥回了。'], ['a', '是阿白！']] },
    { a: 'hb_fan', b: 'hb_su', lines: [['a', '酥饼哥，我饿了！'], ['b', '你半小时前刚吃过！'], ['a', '那是半小时前的我！']] },
    { a: 'hb_ye', b: 'hb_yan', lines: [['a', '颜颜，你在画灯塔？'], ['b', '嗯……可以吗？'], ['a', '可以。请把它画得……认真一点。']] },
    { a: 'hb_yan', b: 'hb_lang', lines: [['a', '浪伯……您能别动吗？'], ['b', '我没动！是我的胡子在动！']] },
    { a: 'hb_ye', b: 'hb_su', lines: [['a', '酥饼，据我统计，你今天吃了七顿。'], ['b', '是六顿半！最后一顿只是试味道！']] },
  );
}
