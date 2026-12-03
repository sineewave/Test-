'use strict';
// AquaWorld — 存档系统
/* ============================================
   SAVE SYSTEM
   ============================================ */
const SAVE_VERSION = 2;
const SaveSystem = {
  KEY: 'aquaworld_saves',
  getAll() { try { return JSON.parse(localStorage.getItem(this.KEY))||{}; } catch { return {}; } },

  serializeFish(f) {
    return { id:f.id, type:f.type, age:f.age||0, birthScale:f.birthScale, colorVariant:f.colorVariant, gender:f.gender,
      level:f.level||1, xp:f.xp||0, genes:f.genes||null, parentA:f.parentA||null, parentB:f.parentB||null,
      generation:f.generation||1, tameness:f.tameness||0 };
  },

  save(slotId, name, gs) {
    const saves = this.getAll();
    const br = gs.breedRoom||{};
    saves[slotId] = {
      name: name||`存档${slotId}`, date: new Date().toLocaleString('zh-CN'), ts: Date.now(),
      data: {
        version:      SAVE_VERSION,
        tankFish:     gs.tankFish.map(f=>this.serializeFish(f)),
        basket:       gs.basket.map(f=>this.serializeFish(f)),
        collection:   gs.collection, achievements: gs.achievements,
        stats:        gs.stats, coins: gs.coins,
        dailyIncome:  gs.dailyIncome, dailyDate: gs.dailyDate,
        breedRoom: { fishA: br.fishA||null, fishB: br.fishB||null, eggs: br.eggs||[], fry: br.fry||[], lastEggTime: br.lastEggTime||0, since: br.since||0 },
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
        tankTheme:          gs.tankTheme||null,
      },
    };
    try { localStorage.setItem(this.KEY, JSON.stringify(saves)); return true; }
    catch(e) { console.warn('save failed', e); return false; }
  },

  // Upgrades any older save in place to SAVE_VERSION and fills every missing field
  // with GameState defaults, so loadSave never meets undefined.
  migrate(data) {
    const d = data || {};
    const def = new GameState();
    const obj = v => (v && typeof v==='object' && !Array.isArray(v)) ? v : null;
    const arr = v => Array.isArray(v) ? v : null;

    // v1 → v2: breedQueue (very old) → breedRoom
    if(!obj(d.breedRoom) && arr(d.breedQueue) && d.breedQueue.length){
      const b = d.breedQueue[0];
      d.breedRoom = { fishA:{type:b.typeA,genes:b.genesA,gender:b.genderA||'M',colorVariant:'normal',generation:1,rarity:'uncommon'},
                      fishB:{type:b.typeB,genes:b.genesB,gender:b.genderB||'F',colorVariant:'normal',generation:1,rarity:'uncommon'},
                      eggs:[], fry:[], lastEggTime:0, since:Date.now() };
    }
    delete d.breedQueue;
    d.breedRoom = Object.assign(new GameState().breedRoom, obj(d.breedRoom)||{});
    const br = d.breedRoom;
    if(!arr(br.eggs)) br.eggs = [];
    if(!arr(br.fry))  br.fry  = [];
    br.eggs = br.eggs.filter(e=>e && FISH_TYPES[e.offType]);
    br.fry  = br.fry.filter(f=>f && FISH_TYPES[f.type]);
    for(const k of ['fishA','fishB']) if(br[k] && !FISH_TYPES[br[k].type]) br[k]=null;

    d.tankFish = (arr(d.tankFish)||[]).filter(f=>f && FISH_TYPES[f.type]);
    d.basket   = (arr(d.basket)||[]).filter(f=>f && FISH_TYPES[f.type]);

    d.collection         = obj(d.collection)         || {};
    d.achievements       = obj(d.achievements)       || {};
    d.stats              = Object.assign({...def.stats}, obj(d.stats)||{});
    d.coins              = Number.isFinite(d.coins)  ? d.coins  : def.coins;
    d.pearls             = Number.isFinite(d.pearls) ? d.pearls : def.pearls;
    d.dailyIncome        = Number.isFinite(d.dailyIncome) ? d.dailyIncome : 0;
    d.dailyDate          = d.dailyDate || def.dailyDate;
    d.score              = Number.isFinite(d.score)  ? d.score  : 0;
    d.currentZone        = (typeof FISHING_ZONES!=='undefined' && FISHING_ZONES.some(z=>z.id===d.currentZone)) ? d.currentZone : 'river';
    d.inventory          = obj(d.inventory)          || {};
    d.bounties           = obj(d.bounties) && arr(d.bounties.orders) ? d.bounties : null;
    d.aquaStock          = obj(d.aquaStock)          || null;
    if(d.aquaStock && !arr(d.aquaStock.bought)) d.aquaStock.bought = [];
    d.unlockedZones      = arr(d.unlockedZones) && d.unlockedZones.length ? d.unlockedZones : ['river'];
    if(!d.unlockedZones.includes('river')) d.unlockedZones.unshift('river');
    d.collectionVariants = obj(d.collectionVariants) || {};
    d.completedSpecies   = obj(d.completedSpecies)   || {};
    d.lastLoginDate      = d.lastLoginDate || null;
    d.loginStreak        = Number.isFinite(d.loginStreak) ? d.loginStreak : 0;
    d.flashBounty        = obj(d.flashBounty)        || null;
    d.stacks             = obj(d.stacks)             || {};
    d.stamina            = Number.isFinite(d.stamina) ? Math.max(0,Math.min(100,d.stamina)) : 100;

    // Fish ids: keep saved ids when unique, otherwise assign fresh ones above the max.
    const all = [...d.tankFish, ...d.basket];
    let maxId = 0;
    for(const f of all) if(Number.isInteger(f.id) && f.id>maxId) maxId=f.id;
    const seen = new Set();
    for(const f of all){
      if(!Number.isInteger(f.id) || f.id<=0 || seen.has(f.id)) f.id = ++maxId;
      seen.add(f.id);
    }
    d.version = SAVE_VERSION;
    return d;
  },

  load(slotId)   { return this.getAll()[slotId]||null; },
  delete(slotId) { const s=this.getAll(); delete s[slotId]; localStorage.setItem(this.KEY,JSON.stringify(s)); },
  firstEmptySlot(n=3) { const s=this.getAll(); for(let i=1;i<=n;i++) if(!s[i]) return i; return null; },
};
