'use strict';
// AquaWorld — 居民支线（好感度剧情 1/2/3）+ 神秘渔夫（V3-H）
/* ==========================================================================
   RESIDENT STORIES (居民支线)
   Each town resident has a 3-part story (NPC_ARCS). A part unlocks at a friendship level
   (NPC_ARC_HEARTS: 1 / 2 / 4 hearts of the phase-6 heart meter) and then asks for one thing:
     talk  — just come and listen
     time  — come at a time of day (morning / evening / night): a visit
     fish  — bring one fish of the listed species (basket or stack): a fish request
   When it is ready, a 「心事」 button shows on the NPC card; the part plays as a StoryTalk scene and
   hands out its rewards (V3H.reward: bait, decor, keepsakes, dive outfits…).
   State: gs.story.town.npcs[id].arc = parts finished (0..3) — saved with gs.story (phase 5).
   UI:   NPC card → the 3 story pips under the hearts (tap: the story sheet) + the 「心事」 button;
         the quest log lists every resident (NpcArcs.overviewHTML).
   Also here: 神秘渔夫 / 鸬鹚老墨 (chapters 7–8) — NPCS.stranger + its portrait (wraps Portraits.svg).
   ========================================================================== */
const NPC_ARC_HEARTS = [1, 2, 4];
const NPC_ARC_TOD = { morning: '早上', noon: '中午', evening: '傍晚', night: '夜里' };

const NPC_ARCS = {
  octopus: {
    title: '第九只手', place: '商场',
    stages: [
      { title: '空荡荡的店', req: { kind: 'talk' }, reward: [{ item: 'lucky_bait', n: 2 }],
        lines: [
          { who: 'octopus', text: '{name}，偷偷告诉你一件事……你别笑哦。', mood: 'neutral' },
          { who: 'octopus', text: '我每天开店前都要数一遍货架：一、二、三……八。数到八就停，因为我只有八只手。' },
          { who: 'cat', text: '可是店里明明有九排货架呀？', mood: 'neutral' },
          { who: 'octopus', text: '第九排是你外公帮我钉的！他说：「总有一天，会有一只手不够用的时候。」', mood: 'happy' },
          { who: 'octopus', text: '以前店里冷清，我一只手招呼客人，七只手发呆。现在你天天来，八只手都忙不过来啦！', mood: 'happy' },
          { who: 'cat', text: '那我来当店长的第九只手！', mood: 'happy' },
          { who: 'octopus', text: '成交！这是第九只手的工钱——幸运鱼饵。嘘，别告诉别的客人。', mood: 'happy' },
        ] },
      { title: '店里的吉祥物', req: { kind: 'fish', types: [2] }, reward: [{ item: 'deco_coralbush' }],
        lines: [
          { who: 'octopus', text: '哇哇哇！小丑鱼！跟我一样橘橘的、爱笑的小丑鱼！', mood: 'happy' },
          { who: 'octopus', text: '我想在收银台旁边摆个小鱼缸，让它当店里的吉祥物。客人一进门就开心！' },
          { who: 'cat', text: '它需要一丛珊瑚躲起来哦，小丑鱼很害羞的。', mood: 'neutral' },
          { who: 'octopus', text: '珊瑚！我仓库里正好有一丛彩色的……啊不对，那是我准备送你的！', mood: 'happy' },
          { who: 'octopus', text: '你的鱼缸也该添点颜色。拿去，八只手一起推荐！', mood: 'happy' },
        ] },
      { title: '打烊之后', req: { kind: 'time', tod: ['evening', 'night'] }, reward: [{ keep: 'octo_sign' }, { outfit: 'sakura' }],
        lines: [
          { who: 'octopus', text: '嘘——今天提早打烊。我想给你看样东西。', mood: 'neutral' },
          { who: 'octopus', text: '这块旧招牌，是我开店第一天你外公画的。字歪歪扭扭，章鱼画得像个馒头。' },
          { who: 'cat', text: '噗……真的好像馒头！', mood: 'happy' },
          { who: 'octopus', text: '我一直舍不得换。可它晒得褪色了，我就重新画了一块新的。' },
          { who: 'octopus', text: '旧的这块我改小了，送你挂在家里。就当……馒头章鱼替我看着你。', mood: 'happy' },
          { who: 'octopus', text: '还有这套樱花色潜水服，八只手一起缝的！潜水的时候，也要漂漂亮亮！', mood: 'happy' },
        ] },
    ],
  },
  turtle: {
    title: '五十年的摊位', place: '水族市场',
    stages: [
      { title: '清早的茶', req: { kind: 'time', tod: ['morning'] }, reward: [{ item: 'brine_shrimp', n: 6 }],
        lines: [
          { who: 'turtle', text: '这么早就来啦。坐，婆婆刚泡好茶。', mood: 'happy' },
          { who: 'turtle', text: '你外公年轻时也爱一大早来，说早上的鱼最精神。' },
          { who: 'turtle', text: '他买的第一条鱼，是一条掉了半边鳍的小金鱼。别人都不要，他偏要。' },
          { who: 'cat', text: '为什么呀？', mood: 'neutral' },
          { who: 'turtle', text: '他说：「它游得歪歪扭扭的，可它一直在游。」', mood: 'neutral' },
          { who: 'turtle', text: '你呀，跟他一模一样。这包丰年虾拿去，给鱼宝宝们加餐。', mood: 'happy' },
        ] },
      { title: '池塘里的老朋友', req: { kind: 'fish', types: [7, 15] }, reward: [{ item: 'deco_turtle' }],
        lines: [
          { who: 'turtle', text: '锦鲤……好孩子，你怎么知道婆婆想要这个？', mood: 'happy' },
          { who: 'turtle', text: '摊子后面有个小池塘，以前住着一条老锦鲤。去年冬天，它游走了。' },
          { who: 'cat', text: '婆婆……', mood: 'neutral' },
          { who: 'turtle', text: '不难过。鱼和人一样，来过，就好。这条新来的，婆婆会好好照顾。' },
          { who: 'turtle', text: '婆婆年轻时刻过一只小海龟，一直摆在摊上。送给你的鱼缸吧，替婆婆看着它们。', mood: 'happy' },
        ] },
      { title: '第二壶茶', req: { kind: 'talk' }, reward: [{ keep: 'tea_set' }, { outfit: 'sea' }, { pearls: 2 }],
        lines: [
          { who: 'turtle', text: '{name}，婆婆有件事，一直没告诉你。', mood: 'neutral' },
          { who: 'turtle', text: '你外公每次出海前，都来婆婆这儿喝一壶茶。最后一次，他说：「等我回来，再喝第二壶。」' },
          { who: 'turtle', text: '那第二壶，婆婆等了好多年。' },
          { who: 'cat', text: '……我陪婆婆喝。', mood: 'neutral' },
          { who: 'turtle', text: '好，好。这只茶壶你带回家。以后出海前也喝一杯——婆婆泡的，每一壶都是第一壶。', mood: 'happy' },
          { who: 'turtle', text: '还有这件海蓝色潜水服，是照着你外公的旧衣服改的。穿上它，海就认得你。', mood: 'happy' },
        ] },
    ],
  },
  captain: {
    title: '铁钩的来历', place: '赏金猎人小屋',
    stages: [
      { title: '码头的夜', req: { kind: 'time', tod: ['night'] }, reward: [{ item: 'energy_bar', n: 4 }],
        lines: [
          { who: 'captain', text: '这么晚还不睡？……哼，坐吧。', mood: 'neutral' },
          { who: 'captain', text: '夜里的码头最安静。我年轻时，常跟你外公在这儿比谁的绳结打得快。' },
          { who: 'captain', text: '看好了，这叫「渔人结」。鱼越拉，结越紧。' },
          { who: 'cat', text: '鱼越拉……结越紧？', mood: 'neutral' },
          { who: 'captain', text: '跟朋友一样。拿着，几根能量棒，明早出海用。', mood: 'happy' },
        ] },
      { title: '超过我', req: { kind: 'fish', types: [21, 30, 52, 53, 55] }, reward: [{ item: 'deco_anchor' }, { coins: 400 }],
        lines: [
          { who: 'captain', text: '……这条鱼，是你自己钓的？', mood: 'neutral' },
          { who: 'captain', text: '我钓到第一条旗鱼那天，拉了三个钟头，差点被拖下海。' },
          { who: 'cat', text: '我也差点被拖下去！', mood: 'happy' },
          { who: 'captain', text: '哈哈哈！好！从今天起，码头上的人得叫你一声「钓手」了。', mood: 'happy' },
          { who: 'captain', text: '这只老船锚跟了我三十年。挂在你鱼缸里，比挂在我墙上有出息。' },
        ] },
      { title: '那场风暴', req: { kind: 'talk' }, reward: [{ keep: 'ship_model' }, { outfit: 'orca' }],
        lines: [
          { who: 'captain', text: '你外公的日记……是不是写了那场风暴？', mood: 'neutral' },
          { who: 'cat', text: '嗯。他说，是你把他拽上船的。', mood: 'neutral' },
          { who: 'captain', text: '……多嘴的老家伙。' },
          { who: 'captain', text: '那晚浪有三层楼高。我一只手抓住他，一只手抓着桅杆。后来，抓桅杆的那只手就没了。', mood: 'neutral' },
          { who: 'captain', text: '我从来不后悔。没有那一晚，就没有你外公的水族馆，也就没有你。' },
          { who: 'captain', text: '这个小鲸号模型，我削了一个冬天。还有这件虎鲸潜水服——黑白分明，跟老头子的脾气一样。', mood: 'happy' },
        ] },
    ],
  },
  otter: {
    title: '晕船的科学家', place: '海洋研究所',
    stages: [
      { title: '博士的秘密', req: { kind: 'talk' }, reward: [{ item: 'breed_boost', n: 2 }],
        lines: [
          { who: 'otter', text: '{name}！你、你能帮我保守一个秘密吗？', mood: 'neutral' },
          { who: 'otter', text: '我……我晕船。特别晕。看见浪就想吐。' },
          { who: 'cat', text: '所以博士从来不出海？', mood: 'neutral' },
          { who: 'otter', text: '对！只能研究你们带回来的鱼。从科学上讲，这非常、非常遗憾。' },
          { who: 'otter', text: '谢谢你一直带样本回来！这瓶繁育催化剂是我自己配的，效果有保障！', mood: 'happy' },
        ] },
      { title: '海马爸爸', req: { kind: 'fish', types: [24, 20] }, reward: [{ item: 'lucky_gene', n: 1 }, { pearls: 3 }],
        lines: [
          { who: 'otter', text: '草海马！你知道吗？海马是爸爸生宝宝的！爸爸！', mood: 'happy' },
          { who: 'otter', text: '我研究了它们三年，却从来没见过活的。只在你外公的笔记里见过。' },
          { who: 'cat', text: '那博士要好好照顾它哦。', mood: 'happy' },
          { who: 'otter', text: '我要给它建一份最详细的档案！还有，这瓶幸运基因液送你！', mood: 'happy' },
        ] },
      { title: '一起下海', req: { kind: 'talk' }, reward: [{ keep: 'dna_model' }, { outfit: 'brass' }],
        lines: [
          { who: 'otter', text: '{name}，我做了一个决定。', mood: 'neutral' },
          { who: 'otter', text: '我要学潜水！晕船的话……我就直接从码头跳下去，不坐船！', mood: 'happy' },
          { who: 'cat', text: '博士好勇敢！', mood: 'happy' },
          { who: 'otter', text: '你外公说过：「研究鱼，最后总要去鱼住的地方看看。」' },
          { who: 'otter', text: '贝壳串的双螺旋送你。还有这顶铜盔——你外公留在研究所的，他说要等一个勇敢的人。', mood: 'happy' },
        ] },
    ],
  },
  shark: {
    title: '镀金名片', place: '鲨鲨海洋世界', needs: () => !!Game.state?.story?.ch5,
    stages: [
      { title: '第一家店', req: { kind: 'talk' }, reward: [{ coins: 600 }],
        lines: [
          { who: 'shark', text: '你来了。坐，椅子是进口的。', mood: 'neutral' },
          { who: 'shark', text: '知道我为什么开水族馆吗？小时候，我在龟婆婆的摊子前看鱼，看了一整个夏天。' },
          { who: 'shark', text: '有个老头天天给我讲一种会发光的鱼，讲得眉飞色舞。' },
          { who: 'cat', text: '……是外公？', mood: 'neutral' },
          { who: 'shark', text: '嗯。我开第一家店，就想让他来看看。他来了，只说了一句：「鱼缸太挤了。」', mood: 'neutral' },
          { who: 'shark', text: '……哼。这是这个月的分红，拿着，算我请客。' },
        ] },
      { title: '最大的展缸', req: { kind: 'fish', types: [11, 19, 54] }, reward: [{ item: 'deco_treasure' }],
        lines: [
          { who: 'shark', text: '这条鱼……品相一流。', mood: 'neutral' },
          { who: 'shark', text: '以前我会想：把它放进最大的展缸，卖最贵的门票。' },
          { who: 'shark', text: '评比那晚之后，我把三家分店的鱼缸都改小了。鱼反而更精神了。' },
          { who: 'cat', text: '鲨老板好像变了。', mood: 'happy' },
          { who: 'shark', text: '别乱说，我只是在做更好的生意。这箱「海盗宝藏」是旗舰店的道具，送你。', mood: 'happy' },
        ] },
      { title: '真正的名片', req: { kind: 'time', tod: ['evening', 'night'] }, reward: [{ keep: 'shark_card' }, { pearls: 5 }],
        lines: [
          { who: 'shark', text: '傍晚开灯的时候，是水族馆最好看的时候。陪我看一会儿。', mood: 'neutral' },
          { who: 'shark', text: '镀金名片我印了一万张。这一张不一样——是真金的。' },
          { who: 'shark', text: '背面我写了字。回家再看。', mood: 'neutral' },
          { who: 'cat', text: '（背面写着：给唯一的对手，也是朋友。）', mood: 'happy' },
          { who: 'shark', text: '……别念出来！', mood: 'happy' },
        ] },
    ],
  },
};

/* ---------- 神秘渔夫 / 鸬鹚老墨 (chapters 7–8) ---------- */
if (typeof NPCS !== 'undefined' && !NPCS.stranger) {
  NPCS.stranger = {
    id: 'stranger', role: '远洋 · 独来独往的渔夫', scene: null, place: '远洋',
    get name() { return Game.state?.story?.ch7?.named ? '鸬鹚老墨' : '神秘渔夫'; },
    loves: [58, 59], likes: [51, 53, 55],
    lines: {
      first: ['……'], tod: { morning: ['……'], noon: ['……'], evening: ['……'], night: ['夜里的海，才说真话。'] },
      wx: {}, season: {}, friend: [['……'], ['……'], ['……'], ['……'], ['……'], ['……']], chat: ['……'],
      gift: { love: ['……谢了。'], like: ['嗯。'], ok: ['嗯。'], done: ['够了。'] }, catReply: ['……'], levelUp: '……',
    },
  };
}
(() => {
  if (typeof Portraits === 'undefined') return;
  Portraits.BG.stranger = '#e2e6ee';
  let uid = 0;
  /** 鸬鹚老墨: a cormorant fisherman in a bamboo hat (斗笠) and straw raincoat (蓑衣). Same recipe as js/render/portraits.js. */
  function stranger(p, mood) {
    const L = '#2c3442', happy = mood === 'happy', talk = mood === 'talk';
    const eye = happy ? `<path d="M48 61.5 Q53 56 58 61.5" fill="none" stroke="#14303a" stroke-width="2.3" stroke-linecap="round"/>`
      : `<g class="pt-blink" style="transform-origin:53px 61px"><ellipse cx="53" cy="61" rx="5.6" ry="6.4" fill="url(#${p}ir)"/><ellipse cx="54.6" cy="62.4" rx="3.4" ry="4.5" fill="#10222a"/><path d="M47.4 59.4 A5.6 6.4 0 0 1 58.6 59.4" fill="none" stroke="${L}" stroke-width="1.7"/><circle cx="51.3" cy="58.4" r="2.1" fill="#fff"/><circle cx="55.8" cy="64.6" r=".9" fill="#fff" opacity=".85"/></g>`;
    const brow = happy ? '' : `<path d="M47 52.5 Q53 50.5 59.5 53.5" fill="none" stroke="#c8d0dc" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>`;
    const lower = talk ? 'M66 73 Q84 82 99 80 Q95 84 83 84 Q71 83 64 77 Z' : 'M66 73 Q84 76 99 75 Q95 79 83 79 Q71 79 64 76 Z';
    let fringe = '';
    for (let i = 0; i < 26; i++) { const x = 16 + i * 3.4, y0 = 98 + Math.abs(13 - i) * 0.4; fringe += `M${x} ${y0} l${(i % 3) - 1} ${11 + (i % 4) * 2}`; }
    // bamboo weave rings, kept inside the cone (apex 60,6 · brim y 44, half-width 54)
    let weave = '';
    for (let i = 1; i < 6; i++) { const y = 6 + i * 6.6, hw = (y - 6) / 38 * 52; weave += `M${(60 - hw).toFixed(1)} ${y.toFixed(1)} Q60 ${(y + 2.4).toFixed(1)} ${(60 + hw).toFixed(1)} ${y.toFixed(1)}`; }
    for (const dx of [-30, -15, 15, 30]) weave += `M60 8 L${60 + dx * 1.6} 45`;
    return `<defs>
        <radialGradient id="${p}h" cx="38%" cy="30%" r="78%"><stop offset="0" stop-color="#7d8aa0"/><stop offset=".55" stop-color="#46526a"/><stop offset="1" stop-color="#2a3244"/></radialGradient>
        <linearGradient id="${p}coat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9bd7c"/><stop offset="1" stop-color="#9a7640"/></linearGradient>
        <linearGradient id="${p}hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dea4"/><stop offset="1" stop-color="#b8924e"/></linearGradient>
        <linearGradient id="${p}ir" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d6a62"/><stop offset="1" stop-color="#6fe0c4"/></linearGradient>
        <linearGradient id="${p}bk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8a04a"/><stop offset="1" stop-color="#9a6a3a"/></linearGradient>
      </defs>
      <ellipse cx="60" cy="117" rx="42" ry="5" fill="rgba(10,20,40,.16)"/>
      <path d="M100 118 L110 30" stroke="#7a5a2e" stroke-width="2.6" stroke-linecap="round"/><path d="M110 30 Q116 60 112 96" fill="none" stroke="rgba(60,60,70,.5)" stroke-width=".9"/>
      <path d="M20 120 C20 102 30 90 44 86 L76 86 C90 90 100 102 100 120 Z" fill="url(#${p}coat)" stroke="#7a5a2e" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="${fringe}" stroke="#8a6a36" stroke-width="1.3" stroke-linecap="round" opacity=".75"/>
      <path d="M30 96 Q60 106 90 96 M26 107 Q60 117 94 107" fill="none" stroke="#7a5a2e" stroke-width="1.2" opacity=".55"/>
      <path d="M48 86 Q60 99 72 86" fill="#3a4458" stroke="${L}" stroke-width="1.6"/>
      <path d="M38 70 C34 50 44 38 60 38 C76 38 84 50 82 68 C80 84 72 94 58 94 C46 94 40 86 38 70 Z" fill="url(#${p}h)" stroke="${L}" stroke-width="1.9"/>
      <ellipse cx="67" cy="80" rx="7" ry="5" fill="#f0b448" stroke="#b07a2a" stroke-width="1"/>
      <path d="M64 68 Q84 66 99 70 Q104 72 101 76 Q99 78 97 76 Q84 74 64 74 Z" fill="url(#${p}bk)" stroke="#7a4e22" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="${lower}" fill="#d38a3e" stroke="#7a4e22" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M68 70.5 Q80 69 92 71" fill="none" stroke="rgba(255,240,200,.45)" stroke-width="1.2" stroke-linecap="round"/>
      ${eye}${brow}
      <ellipse cx="45" cy="73" rx="5" ry="3" fill="rgba(255,150,170,.3)"/>
      <path d="M39 58 q-7 -1 -10 3 M40 54 q-6 -4 -11 -1" fill="none" stroke="#c8d0dc" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
      <path d="M36 50 Q33 70 42 84" fill="none" stroke="#6b5030" stroke-width="1.2" opacity=".7"/>
      <path d="M6 46 Q36 24 60 6 Q84 24 114 46 Q60 54 6 46 Z" fill="url(#${p}hat)" stroke="#7a5a2e" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="${weave}" fill="none" stroke="#a07c3e" stroke-width="1" opacity=".55"/>
      <path d="M8 46.5 Q60 55 112 46.5" fill="none" stroke="rgba(20,28,40,.22)" stroke-width="2.4"/>
      <circle cx="60" cy="7" r="2.4" fill="#8a6a36"/>`;
  }
  const orig = Portraits.svg;
  Portraits.svg = function (id, opts = {}) {
    if (id !== 'stranger') return orig.call(this, id, opts);
    const p = `ptv3h${++uid}_`, size = opts.size || 120;
    return `<svg class="portrait pt-stranger${opts.cls ? ' ' + opts.cls : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><g class="pt-body">${stranger(p, opts.mood || 'neutral')}</g></svg>`;
  };
})();

/* ---------- chapter 7–8 lines for the town (NPC.line picks L['ch' + n] while chapter n runs) ---------- */
if (typeof NPCS !== 'undefined') {
  const add = (id, o) => { if (NPCS[id]) Object.assign(NPCS[id].lines, o); };
  add('captain', { ch7: ['远航前把能量棒备足。海上可没有章鱼的店。', '那个戴斗笠的家伙？哼，我年轻时好像见过……想不起来了。', '小鲸号的船舱，你外公刻了你的名字。去看过了吗？'],
    ch8: ['夜里下海，头灯别离身。', '老墨那家伙……居然还活着。替我骂他两句。'] });
  add('octopus', { ch7: ['远航？我这儿能量棒管够！八只手一起打包！', '听说远洋有个怪渔夫，钓鱼不说话，买东西也不说话！'],
    ch8: ['会发光的大鱼？要是真有，我要给它做一块招牌！'] });
  add('turtle', { ch7: ['会发光的大鱼……你外公提过好多次。孩子，夜里出海要小心。'],
    ch8: ['海再深，也有回家的路。婆婆等你回来喝茶。'] });
  add('otter', { ch7: ['航海日志能借我看看吗？就看一眼！一小眼！'],
    ch8: ['深海的鱼会自己发光，这叫生物荧光！从科学上讲，美极了！', '皇带鱼平时待在几百米深的地方，只有特别的夜里才会上浮！'] });
  // V7-W dialogue: a few more chapter 7–8 lines (appended after the pools above)
  if (typeof v7wLines === 'function') {
    v7wLines(NPCS.captain.lines, { ch7: ['夜钓要过了七点，那会儿鱼才出来。'], ch8: ['老墨那家伙话少，可他说出口的每个字都算数。'] });
    v7wLines(NPCS.octopus.lines, { ch7: ['远航物资里的能量棒我这儿就有！三根起卖……开玩笑，一根也卖。'], ch8: ['听说那个戴斗笠的叫老墨？他从来不来我店里，哼。'] });
    v7wLines(NPCS.turtle.lines, { ch7: ['会发光的鱼，你外公说它不爱太阳。夜里去吧，带上灯。'], ch8: ['老墨那孩子，年轻时也常来婆婆摊前，就是从来不说话。'] });
    v7wLines(NPCS.otter.lines, { ch7: ['数据显示，七点以后的夜里，咬口会快一点点！'], ch8: ['老墨先生的夜光浮漂……能借我做个光谱分析吗？拜托拜托！'] });
  }
}

/* ---------- logic ---------- */
const NpcArcs = {
  ids() { return Object.keys(NPC_ARCS).filter(id => NPCS[id]); },
  rec(id) { return NPC.rec(id); },
  done(id) { return Math.max(0, Math.min(3, Math.floor(Number(this.rec(id).arc) || 0))); },
  complete(id) { return this.done(id) >= 3; },
  available(id) { const A = NPC_ARCS[id]; return !!A && (!A.needs || A.needs()); },
  /** The next part: { n (1..3), def, hearts, unlocked, ready, why } or null when the story is complete. */
  next(id) {
    const A = NPC_ARCS[id]; if (!A) return null;
    const n = this.done(id); if (n >= 3) return null;
    const def = A.stages[n], need = NPC_ARC_HEARTS[n], lv = NPC.hearts(id).lv;
    const unlocked = this.available(id) && lv >= need;
    const r = def.req;
    let ready = unlocked, why = '';
    if (r.kind === 'time') { const tod = getCurrentTimeOfDay(); ready = unlocked && r.tod.includes(tod); why = `${r.tod.map(t => NPC_ARC_TOD[t]).join('或')}来找${NPCS[id].name}`; }
    else if (r.kind === 'fish') { ready = unlocked && !!this.fishKey(r.types); why = `带一条${r.types.map(t => FISH_TYPES[t]?.name).filter(Boolean).join('、')}给${NPCS[id].name}`; }
    else why = `去${A.place}听${NPCS[id].name}说说心事`;
    return { n: n + 1, def, hearts: need, unlocked, ready, why };
  },
  /** A basket / stack key holding one of these species (smallest-value first: never takes a nicknamed fish if avoidable). */
  fishKey(types, gs = Game.state) {
    if (!gs) return null;
    const b = (gs.basket || []).filter(f => types.includes(f.type)).sort((a, b2) => (a.nick ? 1 : 0) - (b2.nick ? 1 : 0));
    if (b.length) return `b${b[0].id}`;
    // V6-T: (stack fish removed)
    return null;
  },
  _take(key, gs = Game.state) {
    if (key[0] === 'b') { const i = gs.basket.findIndex(f => String(f.id) === key.slice(1)); if (i < 0) return false; gs.basket.splice(i, 1); return true; }
    const t = key.slice(1); if (!(gs.stacks?.[t] > 0)) return false; gs.stacks[t]--; return true;
  },
  readyAny() { return this.ids().some(id => this.next(id)?.ready); },
  completedCount() { return this.ids().filter(id => this.complete(id)).length; },
  /** Play the next part (if ready). */
  play(id) {
    const nx = this.next(id); if (!nx || !nx.ready || typeof StoryTalk === 'undefined') return false;
    const A = NPC_ARCS[id], def = nx.def;
    UIManager.p5CloseModal?.(true);
    StoryTalk.play(def.lines, {
      kicker: `居民支线 · ${NPCS[id].name}「${A.title}」${nx.n}/3`, left: id, ok: `${icon('heart', 18)}${nx.n === 3 ? '收下这份心意' : '收下'}`,
      onDone: () => this._finish(id, nx),
    });
    return true;
  },
  _finish(id, nx) {
    const gs = Game.state, r = this.rec(id), def = nx.def;
    if (this.done(id) !== nx.n - 1) return;
    if (def.req.kind === 'fish') { const k = this.fishKey(def.req.types); if (!k || !this._take(k)) { Game.notify('鱼不见了……下次再带来吧', 'warning'); return; } }
    r.arc = nx.n;
    const rw = V3H.reward(def.reward);
    NPC._cur[id] = nx.n === 3 ? NPC._fmt(`谢谢你听我说完这些，{name}。`) : NPC._fmt('下次再来听我说说吧。');
    NPC._mood[id] = 'happy';
    Game.notify(`${NPCS[id].name}「${def.title}」${nx.n === 3 ? '支线完成！' : ''}获得：${rw.text}`, 'achievement');
    AudioManager.sfxAchievement?.();
    this.refresh(id);
    Game._requestAutosave?.();
    GameBus.emit('npc:arc', id, nx.n);
    if (typeof V3HAch !== 'undefined') setTimeout(() => V3HAch.check(), 600);
  },
  refresh(id) {
    const card = document.querySelector(`.npc-card[data-npc="${id}"]`);
    if (card && card.offsetParent) NPC._say(id, NPC._mood[id] || 'neutral');
    if (UIManager.active === 'quest') UIManager.refresh('quest');
  },

  /* ---------- markup ---------- */
  pipsHTML(id) {
    const n = this.done(id), nx = this.next(id);
    let s = '';
    for (let i = 0; i < 3; i++) s += `<i class="v3a-pip${i < n ? ' on' : ''}${nx && i === n && nx.ready ? ' ready' : ''}">${icon('heart', 11)}</i>`;
    return s;
  },
  /** The small story row under the hearts on an NPC card. */
  rowHTML(id) {
    if (!NPC_ARCS[id] || !this.available(id)) return '';
    const nx = this.next(id), ready = nx && nx.ready;
    const tip = nx ? (nx.unlocked ? nx.why : `好感 ${nx.hearts} 心后解锁第 ${nx.n} 段`) : '支线已完成';
    return `<button class="v3a-row${ready ? ' ready' : ''}" onclick="NpcArcs.sheet('${id}')" title="${_esc(tip)}" aria-label="${_esc(NPCS[id].name)}的支线：${_esc(tip)}"><span class="v3a-lbl">心事</span>${this.pipsHTML(id)}</button>`;
  },
  /** The story sheet (modal): the three parts, what each one needs, rewards; the action for the current one. */
  sheet(id) {
    const A = NPC_ARCS[id]; if (!A || !Game.state) return;
    const n = this.done(id), nx = this.next(id), h = NPC.hearts(id);
    const rwText = list => list.map(r => r.coins ? `${r.coins} 金币` : r.pearls ? `${r.pearls} 珍珠` : r.item ? `${V3H.itemName(r.item)}${r.n > 1 ? ' ×' + r.n : ''}` : r.keep ? V3H_KEEPSAKES[r.keep]?.name : r.outfit ? `潜水装扮「${V3H.outfitName(r.outfit) || r.outfit}」` : '').filter(Boolean).join(' · ');
    const rows = A.stages.map((s, i) => {
      const st = i < n ? 'done' : nx && i === n ? (nx.ready ? 'ready' : nx.unlocked ? 'open' : 'locked') : 'locked';
      const need = i < n ? '已经听过了' : st === 'locked' ? `好感达到 ${NPC_ARC_HEARTS[i]} 心解锁${!this.available(id) ? '（还没见过面）' : ''}` : nx.why;
      return `<div class="v3a-stage v3a-${st}"><span class="v3a-num">${st === 'done' ? icon('check', 14) : st === 'locked' ? icon('lock', 14) : i + 1}</span>
        <div class="v3a-sb"><b>${st === 'locked' ? '？？？' : _esc(s.title)}</b><small>${_esc(need)}</small><small class="v3a-rw">${icon('gift', 12)}${_esc(rwText(s.reward))}</small></div></div>`;
    }).join('');
    const act = nx && nx.ready ? `<button class="btn btn-primary v3a-go">${icon('heart', 18)}${nx.def.req.kind === 'fish' ? '把鱼交给' + _esc(NPCS[id].name) : '听' + _esc(NPCS[id].name) + '说'}</button>` : '';
    const noScene = !NPCS[id].scene && this.available(id); // 鲨老板 has no shop: chat and gifts happen here
    const extra = noScene ? `<button class="btn v3a-talk">${icon('info', 16)}聊天</button><button class="btn v3a-gift" ${NPC.rec(id).giftDay === NPC.today() ? 'disabled' : ''}>${icon('gift', 16)}送礼</button>` : '';
    const card = UIManager.p5Modal(`
      <div class="v3a-head"><div class="v3a-av" style="background:${Portraits.BG[id] || '#eef'}">${Portraits.svg(id, { size: 64, mood: 'happy' })}</div>
        <div><small class="v3a-kick">居民支线 · ${_esc(A.place)}</small><h3 class="p5c-title v3a-title">${_esc(NPCS[id].name)}「${_esc(A.title)}」</h3>${NPC.heartsHTML(id)}<small class="v3a-hint">好感 ${h.pts}${h.next ? ' / ' + h.next : '（满）'} · 每天聊天 +1，送礼最多 +5</small></div></div>
      <div class="v3a-stages">${rows}</div>
      <div class="p5c-actions v3a-acts">${extra}${act}<button class="btn v3a-close">${act ? '等一下' : '好'}</button></div>`, 'v3a-sheet', { dismissable: true });
    if (!card) return;
    card.querySelector('.v3a-close').onclick = () => UIManager.p5CloseModal();
    card.querySelector('.v3a-go')?.addEventListener('click', () => this.play(id));
    card.querySelector('.v3a-talk')?.addEventListener('click', () => { UIManager.p5CloseModal(true); NPC.talk(id); Game.notify(`${NPCS[id].name}：${NPC._cur[id]}`, 'info'); setTimeout(() => this.sheet(id), 300); });
    card.querySelector('.v3a-gift')?.addEventListener('click', () => { UIManager.p5CloseModal(true); NPC.openGift(id); });
  },
  /** Quest-log section: every resident with hearts and story pips. */
  overviewHTML() {
    if (!Game.state) return '';
    const ids = this.ids().filter(id => this.available(id));
    const rows = ids.map(id => {
      const nx = this.next(id), A = NPC_ARCS[id];
      const st = !nx ? '支线完成' : nx.ready ? '有新的心事！' : nx.unlocked ? nx.why : `${nx.hearts} 心解锁下一段`;
      return `<button class="v3a-res${nx && nx.ready ? ' ready' : ''}${!nx ? ' done' : ''}" onclick="NpcArcs.sheet('${id}')" aria-label="${_esc(NPCS[id].name)}的支线">
        <span class="v3a-rface" style="background:${Portraits.BG[id] || '#eef'}">${Portraits.svg(id, { size: 40, mood: 'happy' })}</span>
        <span class="v3a-rbody"><b>${_esc(NPCS[id].name)}<small>「${_esc(A.title)}」</small></b>${NPC.heartsHTML(id)}<small class="v3a-rst">${_esc(st)}</small></span>
        <span class="v3a-rpips">${this.pipsHTML(id)}</span></button>`;
    }).join('');
    return `<div class="section-head">${icon('people', 16)}居民支线 <span class="ql-prog">${this.completedCount()}/${this.ids().length}</span></div><div class="v3a-list">${rows}</div>`;
  },
};

/* ---------- hooks: the card row + 心事 button, heart-up hints ---------- */
(() => {
  const origCard = NPC.cardHTML;
  NPC.cardHTML = function (id) {
    let h = origCard.call(this, id);
    try {
      if (!NPC_ARCS[id] || !NpcArcs.available(id)) return h;
      const row = NpcArcs.rowHTML(id), nx = NpcArcs.next(id);
      h = h.replace(/<\/div>(\s*<div class="npc-bubble")/, (m, b) => row + '</div>' + b);
      if (nx && nx.ready) h = h.replace('<div class="npc-actions">', `<div class="npc-actions"><button class="btn btn-sm btn-primary npc-arc-go" onclick="NpcArcs.play('${id}')" title="${_esc(nx.why)}">${icon('heart', 16)}心事</button>`);
    } catch (e) { console.warn('npc arc card', e); }
    return h;
  };
  const origAdd = NPC._addPts;
  NPC._addPts = function (id, n) {
    const before = NpcArcs.next(id)?.unlocked;
    const up = origAdd.call(this, id, n);
    try {
      const nx = NpcArcs.next(id);
      if (nx && nx.unlocked && !before) setTimeout(() => Game.notify(`${NPCS[id].name}好像有心事想跟你说……（${nx.why}）`, 'info'), 1600);
    } catch (e) { /* hint only */ }
    return up;
  };
})();
