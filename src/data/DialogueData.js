// ============================================================
//  DialogueData — 对话树 / 剧情文本
//  格式: { lines:[{speaker,text,portrait?,choices?}] }
// ============================================================
const DialogueData = (() => {

  const DB = {

    // ── 主线：李长老引导 ──────────────────────────────────
    intro: {
      lines: [
        { speaker:'李长老', portrait:'npc_elder', text:'小友，你终于来了。老夫已在此等候多时。' },
        { speaker:'李长老', portrait:'npc_elder', text:'这片大陆近日妖气冲天，古城遗迹中封印的邪龙有破封之兆。' },
        { speaker:'李长老', portrait:'npc_elder', text:'你虽仅是炼气期，但天资不凡，老夫相信你能担此重任。' },
        { speaker:'', text:'你感受到一股沉重的责任压在肩头……', noPortrait:true },
        { speaker:'李长老', portrait:'npc_elder', text:'先从修炼基础开始吧。击败妖兽可获得修仙经验，境界越高，能力越强。',
          choices:[
            { text:'向长老请教修仙之道', nextId:'intro_cultivation' },
            { text:'询问大陆局势',        nextId:'intro_world' },
            { text:'告辞',               nextId:'intro_bye' },
          ]
        },
      ]
    },
    intro_cultivation: {
      lines: [
        { speaker:'李长老', portrait:'npc_elder', text:'修仙分七个大境界：炼气、筑基、金丹、元婴、化神、合体、渡劫。' },
        { speaker:'李长老', portrait:'npc_elder', text:'每突破一个境界，力量便会大幅提升，还可习得新技能。' },
        { speaker:'李长老', portrait:'npc_elder', text:'击败妖兽、服用灵石、完成秘境挑战，皆可积累修仙经验。' },
        { speaker:'李长老', portrait:'npc_elder', text:'记住，修仙不仅是力量的修炼，也是心境的磨砺。', autoClose:true },
      ]
    },
    intro_world: {
      lines: [
        { speaker:'李长老', portrait:'npc_elder', text:'此地名为仙灵大陆，分为东洲、南海、西荒、北冥四大区域。' },
        { speaker:'李长老', portrait:'npc_elder', text:'你目前所在的是东洲的灵云村。向东穿过森林可抵达古城遗迹。' },
        { speaker:'李长老', portrait:'npc_elder', text:'北方山脉有妖族盘踞，南方有神秘的修仙宗门。', autoClose:true },
      ]
    },
    intro_bye: {
      lines: [
        { speaker:'李长老', portrait:'npc_elder', text:'好，去吧。有什么不懂的，随时可以来找老夫。', autoClose:true },
      ]
    },

    // ── 花月仙子 ──────────────────────────────────────────
    huayue_intro: {
      lines: [
        { speaker:'花月仙子', portrait:'npc_huayue', text:'咦？这里怎么来了一位陌生的修士？', emotion:'curious' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'我叫花月，平日在此照料这片花园。你……是来探险的吗？' },
        { speaker:'', text:'她的声音轻柔如风，眼神中带着淡淡的好奇。', noPortrait:true },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'这一带妖兽横行，你要小心哦。',
          choices:[
            { text:'赠送百花灵露',  nextId:'huayue_gift_flower', requireItem:'百花灵露' },
            { text:'赠送金铃花',    nextId:'huayue_gift_bell',   requireItem:'金铃花' },
            { text:'聊聊她的故事',  nextId:'huayue_story' },
            { text:'道别',          nextId:'huayue_bye' },
          ]
        },
      ]
    },
    huayue_gift_flower: {
      lines: [
        { speaker:'花月仙子', portrait:'npc_huayue', text:'这……这是百花灵露！你哪来的？', emotion:'surprised' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'这是世间最稀有的花卉精华，我找了好多年都没找到……', emotion:'touched' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'谢谢你……心里暖暖的。', emotion:'happy' },
        { speaker:'', text:'【花月仙子好感度+15】', noPortrait:true, effect:'affection', npcId:'hua_yue', val:15 },
      ]
    },
    huayue_gift_bell: {
      lines: [
        { speaker:'花月仙子', portrait:'npc_huayue', text:'金铃花！我最喜欢的花！', emotion:'happy' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'它开花时发出铃铛般的声音，我每次听到都会很开心。', emotion:'happy' },
        { speaker:'', text:'【花月仙子好感度+10】', noPortrait:true, effect:'affection', npcId:'hua_yue', val:10 },
      ]
    },
    huayue_story: {
      lines: [
        { speaker:'花月仙子', portrait:'npc_huayue', text:'我？我的故事……' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'我本是天界花神之女，因违反天规下凡历劫，在这里已经三百年了。' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'其实我很孤独……每天只有这些花陪着我。', emotion:'sad' },
        { speaker:'', text:'她的眼神里闪过一丝落寞。', noPortrait:true },
      ]
    },
    huayue_harem: {
      lines: [
        { speaker:'花月仙子', portrait:'npc_huayue', text:'你……你是认真的吗？', emotion:'surprised' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'三百年来，从来没有人这样对我说过……', emotion:'touched' },
        { speaker:'花月仙子', portrait:'npc_huayue', text:'好……我愿意。我愿意陪伴在你身边。', emotion:'happy' },
        { speaker:'', text:'【花月仙子加入后宫！】', noPortrait:true, effect:'addHarem', npcId:'hua_yue' },
      ]
    },
    huayue_bye: {
      lines: [
        { speaker:'花月仙子', portrait:'npc_huayue', text:'路上小心哦，有空再来找我。', autoClose:true },
      ]
    },

    // ── 剑灵女 ────────────────────────────────────────────
    jianling_intro: {
      lines: [
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……止步。此地乃剑冢禁地，无关者不得入内。', emotion:'cold' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'你若是来寻宝的，最好现在离开。' },
        { speaker:'', text:'她手持长剑，冷眼盯着你，没有丝毫情绪波动。', noPortrait:true },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……还没走？',
          choices:[
            { text:'赠送灵剑石', nextId:'jianling_gift_sword', requireItem:'灵剑石' },
            { text:'赠送碧玉簪', nextId:'jianling_gift_jade',  requireItem:'碧玉簪' },
            { text:'询问她的守护',nextId:'jianling_story' },
            { text:'离开',        nextId:'jianling_bye' },
          ]
        },
      ]
    },
    jianling_gift_sword: {
      lines: [
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……灵剑石。', emotion:'neutral' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'你…怎么知道我需要这个？', emotion:'surprised' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……谢谢。', emotion:'slightly_soft' },
        { speaker:'', text:'【剑灵女好感度+15】', noPortrait:true, effect:'affection', npcId:'jian_ling', val:15 },
      ]
    },
    jianling_gift_jade: {
      lines: [
        { speaker:'剑灵女', portrait:'npc_jianling', text:'碧玉簪？送给我的？', emotion:'surprised' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……我很少戴这种东西，但……谢谢。', emotion:'slightly_soft' },
        { speaker:'', text:'【剑灵女好感度+10】', noPortrait:true, effect:'affection', npcId:'jian_ling', val:10 },
      ]
    },
    jianling_story: {
      lines: [
        { speaker:'剑灵女', portrait:'npc_jianling', text:'守护？……这把剑已经在这里沉睡了五千年。' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'我也随之诞生，职责便是守护它，直到有缘人来取。' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……五千年了。也许那个有缘人，永远不会来了。', emotion:'sad' },
      ]
    },
    jianling_harem: {
      lines: [
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……', emotion:'silent' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'我一个剑灵，有什么资格……', emotion:'doubt' },
        { speaker:'剑灵女', portrait:'npc_jianling', text:'……但你是第一个让我想放下长剑的人。好。', emotion:'resolved' },
        { speaker:'', text:'【剑灵女加入后宫！】', noPortrait:true, effect:'addHarem', npcId:'jian_ling' },
      ]
    },
    jianling_bye: {
      lines: [
        { speaker:'剑灵女', portrait:'npc_jianling', text:'离开吧。下次来……我不会再拦你。', autoClose:true },
      ]
    },

    // ── 妖后 ──────────────────────────────────────────────
    yaohou_intro: {
      lines: [
        { speaker:'妖后', portrait:'npc_yaohou', text:'哦？一个小小的人族修士，竟然敢闯入本后的领地？', emotion:'arrogant' },
        { speaker:'妖后', portrait:'npc_yaohou', text:'不自量力……还是说，你有什么特别的过人之处？' },
        { speaker:'', text:'她端坐在高台之上，散漫地打量着你，紫色的眼眸中闪烁着危险的光。', noPortrait:true },
        { speaker:'妖后', portrait:'npc_yaohou', text:'说吧，你来这里有何目的？',
          choices:[
            { text:'赠送妖族丹药', nextId:'yaohou_gift_pill',  requireItem:'妖族丹药' },
            { text:'赠送夜明珠',   nextId:'yaohou_gift_pearl', requireItem:'夜明珠' },
            { text:'挑战她',       nextId:'yaohou_challenge' },
            { text:'离开',         nextId:'yaohou_bye' },
          ]
        },
      ]
    },
    yaohou_gift_pill: {
      lines: [
        { speaker:'妖后', portrait:'npc_yaohou', text:'妖族丹药……本后三百年未曾见过了。', emotion:'surprised' },
        { speaker:'妖后', portrait:'npc_yaohou', text:'你一个人族，从哪里得来？……罢了，本后收下了。', emotion:'pleased' },
        { speaker:'', text:'【妖后好感度+20】', noPortrait:true, effect:'affection', npcId:'yao_hou', val:20 },
      ]
    },
    yaohou_gift_pearl: {
      lines: [
        { speaker:'妖后', portrait:'npc_yaohou', text:'夜明珠……竟比本后以前见过的都要大。', emotion:'interested' },
        { speaker:'妖后', portrait:'npc_yaohou', text:'……有品味。本后记住你了。', emotion:'pleased' },
        { speaker:'', text:'【妖后好感度+15】', noPortrait:true, effect:'affection', npcId:'yao_hou', val:15 },
      ]
    },
    yaohou_challenge: {
      lines: [
        { speaker:'妖后', portrait:'npc_yaohou', text:'哈！竟然要挑战本后？有趣。', emotion:'amused' },
        { speaker:'妖后', portrait:'npc_yaohou', text:'本后倒要看看，你有几斤几两。', emotion:'battle_ready' },
        { speaker:'', text:'【战斗开始！】', noPortrait:true, effect:'battle', monsterId:'boss_fox' },
      ]
    },
    yaohou_harem: {
      lines: [
        { speaker:'妖后', portrait:'npc_yaohou', text:'……你在说什么？', emotion:'surprised' },
        { speaker:'妖后', portrait:'npc_yaohou', text:'本后乃妖族之主，岂能……', emotion:'conflicted' },
        { speaker:'妖后', portrait:'npc_yaohou', text:'……算了。本后偏偏就看上你这种不知天高地厚的家伙了。', emotion:'tsundere' },
        { speaker:'', text:'【妖后加入后宫！】', noPortrait:true, effect:'addHarem', npcId:'yao_hou' },
      ]
    },
    yaohou_bye: {
      lines: [
        { speaker:'妖后', portrait:'npc_yaohou', text:'识时务。下次再来，本后不一定会放你离开。', autoClose:true },
      ]
    },

    // ── 商人 ──────────────────────────────────────────────
    merchant: {
      lines: [
        { speaker:'云游商人', portrait:'npc_merchant', text:'哎，客官请留步！老夫这里有天下奇珍，价格公道！' },
        { speaker:'云游商人', portrait:'npc_merchant', text:'回气丹、灵石、捕灵符，样样齐全，需要什么尽管说！',
          choices:[
            { text:'查看商品',  nextId:'_shop' },
            { text:'道别',      nextId:'merchant_bye' },
          ]
        },
      ]
    },
    merchant_bye: {
      lines: [
        { speaker:'云游商人', portrait:'npc_merchant', text:'客官慢走，欢迎下次光临！', autoClose:true },
      ]
    },

    // ── 战斗相关 ──────────────────────────────────────────
    battle_win: {
      lines: [
        { speaker:'', text:'战斗胜利！', noPortrait:true, autoClose:true },
      ]
    },
    battle_lose: {
      lines: [
        { speaker:'', text:'你精疲力竭，昏倒了……', noPortrait:true },
        { speaker:'', text:'幸而被村民发现，带回了村庄救治。', noPortrait:true, autoClose:true },
      ]
    },
    breakthrough: {
      lines: [
        { speaker:'', text:'丹田震动，灵气涌动——', noPortrait:true },
        { speaker:'', text:'【突破成功！】', noPortrait:true, autoClose:true },
      ]
    },
    capture_success: {
      lines: [
        { speaker:'', text:'捕灵符发出金光，将灵宠封印其中！', noPortrait:true },
        { speaker:'', text:'【灵宠捕捉成功！】', noPortrait:true, autoClose:true },
      ]
    },
    capture_fail: {
      lines: [
        { speaker:'', text:'灵宠挣脱了捕灵符的封印……', noPortrait:true, autoClose:true },
      ]
    },
    child_born: {
      lines: [
        { speaker:'', text:'十月怀胎，瓜熟蒂落——', noPortrait:true },
        { speaker:'', text:'【孩子平安降生！】', noPortrait:true, autoClose:true },
      ]
    },
  };

  return { DB };
})();
