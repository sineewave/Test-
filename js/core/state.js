'use strict';
// AquaWorld — GameState
/* ============================================
   GAME STATE
   ============================================ */
class GameState {
  constructor() {
    this.tankFish=[]; this.basket=[]; this.collection={}; this.achievements={};
    this.stats={ caught:0, bred:0, released:0 };
    this.coins=0; this.pearls=0; this.dailyIncome=0; this.dailyDate=new Date().toDateString();
    this.breedRoom={ fishA:null, fishB:null, eggs:[], fry:[], lastEggTime:0, since:0, eggRoll:0 };
    // fishA/fishB: serialized fish data { type, genes, colorVariant, gender, generation, birthScale, age, level, xp, parentA, parentB }
    // eggs: [{ genes(v2), offType, laidAt, hatchAt, gen, mutations, parentA, parentB }]
    // fry: [{ type, genes(v2), colorVariant, gender, gen, fedCount, isMutation, mutations, parentA, parentB }]
    // eggRoll: this cycle's random 10–15 min base interval (Game.nextEggAt)
    this.score=0; this.currentZone='river';
    this.inventory={};
    this.bounties=null; this.aquaStock=null;
    this.unlockedZones=['river'];
    this.collectionVariants={}; // key: "typeId_variant"
    this.completedSpecies={};   // key: typeId → true
    this.lastLoginDate=null;
    this.loginStreak=0;
    this.flashBounty = null;
    this.stacks={};  // V6-T: always empty (the stack fish system is gone; old saves convert, js/keepall.js)
    this.stamina=100; this.maxStamina=100;
    this.napUsedThisTrip=false; // transient: 💤 小憩 once per fishing trip (not saved)
  }
  addCollection(typeId, variant='normal'){
    this.collection[typeId]=(this.collection[typeId]||0)+1;
    const key=`${typeId}_${variant}`;
    this.collectionVariants[key]=true;
    const def=FISH_TYPES[typeId]; if(!def||this.completedSpecies[typeId]) return 0;
    const required=getVariantsForRarity(def.rarity);
    if(required.every(v=>this.collectionVariants[`${typeId}_${v}`])){
      this.completedSpecies[typeId]=true; return 3;
    }
    return 0;
  }
  // Codex traits: remember every visible gene trait seen per species ("typeId_trait_albino" in collectionVariants).
  // Returns the newly discovered trait keys.
  noteTraits(fish){
    if(!fish||typeof genomeTraits!=='function') return [];
    const type=fish.type??fish.def?.id, fresh=[];
    for(const t of genomeTraits(genomeOf(fish))){
      const key=`${type}_trait_${t}`;
      if(!this.collectionVariants[key]){ this.collectionVariants[key]=true; fresh.push(t); }
    }
    return fresh;
  }
  checkAchievements(){
    const defs=[
      {id:'first_catch',   name:'初次捕获',   pearls:0, ok:()=>this.stats.caught>=1},
      {id:'catch_10',      name:'捕捞达人',   pearls:1, ok:()=>this.stats.caught>=10},
      {id:'collector_5',   name:'小小收藏家', pearls:1, ok:()=>Object.keys(this.collection).length>=5},
      {id:'collector_all', name:'图鉴完成者', pearls:5, ok:()=>Object.keys(this.collection).length>=Object.keys(FISH_TYPES).length},
      {id:'first_breed',   name:'繁育初体验', pearls:1, ok:()=>this.stats.bred>=1},
      {id:'tank_full',     name:'满缸欢腾',   pearls:1, ok:()=>this.tankFish.length>=8},
      {id:'rich',          name:'小富即安',   pearls:0, ok:()=>this.coins>=100},
      {id:'legend',        name:'传说之主',   pearls:3, ok:()=>!!this.collection[12]},
    ];
    const unlocked=[];
    for(const d of defs) if(!this.achievements[d.id]&&d.ok()){
      this.achievements[d.id]={name:d.name,date:new Date().toLocaleString('zh-CN')};
      if(d.pearls){this.pearls=(this.pearls||0)+d.pearls;}
      unlocked.push(d.name+(d.pearls?` (+${d.pearls}🐚)`:''));
    }
    return unlocked;
  }
}
