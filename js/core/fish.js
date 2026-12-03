'use strict';
// AquaWorld — 鱼实体
/* ============================================
   FISH ENTITY
   ============================================ */
let _fishId = 0;
class Fish {
  constructor(type, scene='tank') {
    this.id    = ++_fishId;
    this.type  = type;
    this.def   = FISH_TYPES[type];
    this.scene = scene;
    this.age   = 0; // 在鱼缸里的秒数，影响卖价

    this.x = 200 + Math.random()*400;
    this.y = 120 + Math.random()*200;
    this.baseY = this.y;
    this.vx = (Math.random()>0.5?1:-1) * this.def.speed * 0.4; // tank speed scaled down

    this.facing      = this.vx>0?1:-1;
    this.targetFacing= this.facing;
    this.flipT       = 1;

    this.phase       = Math.random()*Math.PI*2;
    this.wobblePhase = Math.random()*Math.PI*2;
    this.wobble      = 0;
    this.glowPulse   = Math.random()*Math.PI*2;
    this.captured    = false;

    // 成长比例（视觉大小，随时间在鱼缸中增长）
    this.birthScale  = 0.45 + Math.random()*0.25; // 0.45~0.70

    // Genetics 2.0 genome. Wild-caught fish draw alleles from the current fishing zone's pool.
    const zone = (scene==='wild'||scene==='fishing') && typeof Game!=='undefined' ? Game.state?.currentZone : null;
    this.genes = wildGenome(type, { zone });
    this.colorVariant = genomeVariant(this.genes); // derived label only (codex / chips / market)
    this.nick = '';        // player-given name (fishDisplayName falls back to the strain name)
    this.mutations = [];   // [{locus, from, to}] recorded at birth
    this.revealed = null;  // { A:true } hidden recessives proven by an offspring

    // 性别 (M=雄 F=雌)
    this.gender = Math.random() < 0.5 ? 'M' : 'F';
    this.level = 1;
    this.xp    = 0;
    this.parentA = null; // ancestorSnap(): { type, name, gender, gen, genes:'<packed>', parentA, parentB } — father
    this.parentB = null; // mother
    this.generation = 1; // wild=1, first bred=2, etc.
    this.tameness = 0;   // 0-100: 0=wild/flees, 100=tame/swims toward food

    // 被动收益时间戳
    const rate = INCOME_RATES[this.def.rarity];
    this.nextIncome = Date.now() + rate.interval*1000;
  }
  // Move this same fish (identity, genes, level… preserved) into a scene,
  // resetting only transient motion/scene state.
  moveTo(scene) {
    this.scene = scene;
    this.captured = false;
    this.x = 120 + Math.random()*480;
    this.baseY = 100 + Math.random()*220; this.y = this.baseY;
    this.vx = (Math.random()>0.5?1:-1) * this.def.speed * 0.4;
    this.vy = 0;
    this.facing = this.vx>0?1:-1; this.targetFacing = this.facing; this.flipT = 1;
    this.wobble = 0; this.fleeTimer = 0;
    if(scene==='tank'){
      const rate = INCOME_RATES[this.def.rarity];
      this.nextIncome = Date.now() + rate.interval*1000;
    }
    return this;
  }
  gainXp(amount) {
    if(this.level >= 5) return false;
    this.xp = (this.xp||0) + amount;
    if(this.xp >= FISH_XP_THRESHOLDS[this.level-1]) { this.level++; this.xp=0; return true; }
    return false;
  }
}
