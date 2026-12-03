'use strict';
// AquaWorld — 存档系统
/* ============================================
   SAVE SYSTEM
   ============================================ */
const SaveSystem = {
  KEY: 'aquaworld_saves',
  getAll() { try { return JSON.parse(localStorage.getItem(this.KEY))||{}; } catch { return {}; } },
  save(slotId, name, gs) {
    const saves = this.getAll();
    saves[slotId] = {
      name: name||`存档${slotId}`, date: new Date().toLocaleString('zh-CN'), ts: Date.now(),
      data: {
        tankFish:     gs.tankFish.map(f=>({ type:f.type, age:f.age||0, birthScale:f.birthScale, colorVariant:f.colorVariant, gender:f.gender, level:f.level||1, xp:f.xp||0, genes:f.genes||null, parentA:f.parentA||null, parentB:f.parentB||null, generation:f.generation||1, tameness:f.tameness||0 })),
        basket:       gs.basket.map(f=>({ type:f.type, age:f.age||0, birthScale:f.birthScale, colorVariant:f.colorVariant, gender:f.gender, level:f.level||1, xp:f.xp||0, genes:f.genes||null, parentA:f.parentA||null, parentB:f.parentB||null, generation:f.generation||1, tameness:f.tameness||0 })),
        collection:   gs.collection, achievements: gs.achievements,
        stats:        gs.stats, coins: gs.coins,
        dailyIncome:  gs.dailyIncome, dailyDate: gs.dailyDate,
        breedRoom: { fishA: gs.breedRoom?.fishA||null, fishB: gs.breedRoom?.fishB||null, eggs: gs.breedRoom?.eggs||[], fry: gs.breedRoom?.fry||[], lastEggTime: gs.breedRoom?.lastEggTime||0, since: gs.breedRoom?.since||0 },
        score:        gs.score, currentZone: gs.currentZone,
        inventory:    gs.inventory, bounties: gs.bounties, aquaStock: gs.aquaStock,
        unlockedZones:gs.unlockedZones,
        pearls:           gs.pearls||0,
        collectionVariants: gs.collectionVariants||{},
        completedSpecies:   gs.completedSpecies||{},
        lastLoginDate:      gs.lastLoginDate||null,
        loginStreak:        gs.loginStreak||0,
        flashBounty:        gs.flashBounty||null,
        stacks:             gs.stacks||{},
        stamina:            gs.stamina??100,
      },
    };
    localStorage.setItem(this.KEY, JSON.stringify(saves));
  },
  load(slotId)   { return this.getAll()[slotId]||null; },
  delete(slotId) { const s=this.getAll(); delete s[slotId]; localStorage.setItem(this.KEY,JSON.stringify(s)); },
};
