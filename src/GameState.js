// ============================================================
//  GameState — 全局游戏状态与存档
// ============================================================
const GameState = (() => {

  const DEFAULTS = () => ({
    player: {
      name: '无名修士',
      cultivationStage: 0,   // 0=炼气 … 6=渡劫
      cultivationExp: 0,
      hp: 100, maxHp: 100,
      mp: 50,  maxMp: 50,
      atk: 15, def: 8, spd: 10,
      gold: 200,
      spiritStones: 0,
      skills: ['基础剑气'],
      items: { '回气丹': 3, '灵石': 5 },
      mapX: 12, mapY: 10,   // tile coords in world map
      portrait: 'player',
    },
    harem: [],          // [{id, name, affection, children:[]}]
    pets: [],           // [{id, name, level, hp, maxHp, atk, def}]
    flags: {},          // story/quest flags
    playtime: 0,
    saveTime: null,
  });

  let state = DEFAULTS();

  const api = {
    get player()  { return state.player; },
    get harem()   { return state.harem; },
    get pets()    { return state.pets; },
    get flags()   { return state.flags; },

    // -- save / load --------------------------------------------------
    save(slot = 0) {
      state.saveTime = new Date().toLocaleString('zh-CN');
      localStorage.setItem(`xianxia_v1_slot${slot}`, JSON.stringify(state));
      return true;
    },
    load(slot = 0) {
      const raw = localStorage.getItem(`xianxia_v1_slot${slot}`);
      if (!raw) return false;
      try {
        const parsed = JSON.parse(raw);
        state = Object.assign(DEFAULTS(), parsed);
        return true;
      } catch { return false; }
    },
    hasSave(slot = 0) {
      return !!localStorage.getItem(`xianxia_v1_slot${slot}`);
    },
    reset() { state = DEFAULTS(); },
    getSavePreview(slot = 0) {
      const raw = localStorage.getItem(`xianxia_v1_slot${slot}`);
      if (!raw) return null;
      try {
        const d = JSON.parse(raw);
        return {
          name: d.player.name,
          stage: GameData.CULTIVATION_STAGES[d.player.cultivationStage]?.name || '未知',
          saveTime: d.saveTime,
          harem: d.harem.length,
        };
      } catch { return null; }
    },

    // -- player helpers -----------------------------------------------
    addGold(n)         { state.player.gold = Math.max(0, state.player.gold + n); },
    addSpiritStones(n) { state.player.spiritStones = Math.max(0, state.player.spiritStones + n); },
    addItem(key, n = 1) {
      state.player.items[key] = (state.player.items[key] || 0) + n;
    },
    removeItem(key, n = 1) {
      state.player.items[key] = Math.max(0, (state.player.items[key] || 0) - n);
    },
    hasItem(key) { return (state.player.items[key] || 0) > 0; },

    healPlayer(hp = 9999) {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + hp);
    },
    recoverMp(mp = 9999) {
      state.player.mp = Math.min(state.player.maxMp, state.player.mp + mp);
    },
    damagePlayer(dmg) {
      state.player.hp = Math.max(0, state.player.hp - dmg);
    },
    isPlayerDead() { return state.player.hp <= 0; },

    addCultivationExp(exp) {
      state.player.cultivationExp += exp;
      const stage = GameData.CULTIVATION_STAGES[state.player.cultivationStage];
      if (stage && state.player.cultivationExp >= stage.expReq) {
        return api.tryBreakthrough();
      }
      return null;
    },
    tryBreakthrough() {
      const next = state.player.cultivationStage + 1;
      if (next >= GameData.CULTIVATION_STAGES.length) return null;
      const nextStage = GameData.CULTIVATION_STAGES[next];
      state.player.cultivationStage = next;
      state.player.cultivationExp = 0;
      state.player.maxHp   += nextStage.hpBonus;
      state.player.maxMp   += nextStage.mpBonus;
      state.player.hp       = state.player.maxHp;
      state.player.mp       = state.player.maxMp;
      state.player.atk     += nextStage.atkBonus;
      state.player.def     += nextStage.defBonus;
      // unlock skill
      if (nextStage.skill && !state.player.skills.includes(nextStage.skill)) {
        state.player.skills.push(nextStage.skill);
      }
      return nextStage;
    },

    // -- harem --------------------------------------------------------
    addHaremMember(npcId) {
      if (state.harem.find(h => h.id === npcId)) return false;
      const npc = GameData.NPCS.find(n => n.id === npcId);
      if (!npc) return false;
      state.harem.push({ id: npcId, name: npc.name, affection: 0, children: [] });
      return true;
    },
    getHaremMember(npcId) {
      return state.harem.find(h => h.id === npcId) || null;
    },
    addAffection(npcId, val) {
      const h = api.getHaremMember(npcId);
      if (h) h.affection = Math.min(100, h.affection + val);
    },
    canHaveChild(npcId) {
      const h = api.getHaremMember(npcId);
      return h && h.affection >= 80 && h.children.length < 3;
    },
    addChild(npcId, childName, gender) {
      const h = api.getHaremMember(npcId);
      if (h) h.children.push({ name: childName, gender, age: 0, born: Date.now() });
    },

    // -- pets ---------------------------------------------------------
    addPet(petData) {
      if (state.pets.length >= 6) return false;
      state.pets.push({ ...petData, level: 1 });
      return true;
    },
    petCount() { return state.pets.length; },

    // -- flags --------------------------------------------------------
    setFlag(key, val = true) { state.flags[key] = val; },
    getFlag(key) { return state.flags[key]; },
  };

  return api;
})();
