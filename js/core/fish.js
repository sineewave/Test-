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

    // 颜色花纹变异
    this.genes = assignGenes(this.def.rarity);
    this.colorVariant = genesToVariant(this.genes);

    // 性别 (M=雄 F=雌)
    this.gender = Math.random() < 0.5 ? 'M' : 'F';
    this.level = 1;
    this.xp    = 0;
    this.parentA = null; // { type, name, gender, colorVariant, genes } — father
    this.parentB = null; // mother
    this.generation = 1; // wild=1, first bred=2, etc.
    this.tameness = 0;   // 0-100: 0=wild/flees, 100=tame/swims toward food

    // 被动收益时间戳
    const rate = INCOME_RATES[this.def.rarity];
    this.nextIncome = Date.now() + rate.interval*1000;
  }
  gainXp(amount) {
    if(this.level >= 5) return false;
    this.xp = (this.xp||0) + amount;
    if(this.xp >= FISH_XP_THRESHOLDS[this.level-1]) { this.level++; this.xp=0; return true; }
    return false;
  }
}
