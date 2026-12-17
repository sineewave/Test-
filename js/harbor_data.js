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
