'use strict';
// AquaWorld — 基因桥（Genetics 2.0 ↔ 游戏）、游戏时间/季节、天气、繁育表
/* ============================================
   LEGACY v1 GENE TABLE (4 loci) — only read by migration and v1 fallback drawing.
   Live genomes are Genetics 2.0 (js/core/genetics2.js); see "GENES 2.0 BRIDGE" below.
   ============================================ */
const GENE_DEFS = {
  color: {
    label:'体色', short:'色',
    alleles: {
      r: { label:'赤红', hex:'#e74c3c', dom:6 },
      o: { label:'暖橙', hex:'#e67e22', dom:5 },
      y: { label:'明黄', hex:'#f1c40f', dom:4 },
      g: { label:'碧绿', hex:'#27ae60', dom:4 },
      b: { label:'深蓝', hex:'#2980b9', dom:5 },
      p: { label:'神紫', hex:'#8e44ad', dom:5 },
      s: { label:'银灰', hex:'#95a5a6', dom:2 },
      w: { label:'纯白', hex:'#ecf0f1', dom:1, recessive:true },
    }
  },
  pattern: {
    label:'花纹', short:'纹',
    alleles: {
      N: { label:'素', hex:'#636e72', dom:2 },
      K: { label:'条', hex:'#e17055', dom:5 },
      T: { label:'斑', hex:'#fdcb6e', dom:3 },
      I: { label:'虹', hex:'#a29bfe', dom:7 },
      G: { label:'渐', hex:'#74b9ff', dom:4 },
      M: { label:'黑', hex:'#2d3436', dom:1, recessive:true },
    }
  },
  fin: {
    label:'鳍型', short:'鳍',
    alleles: {
      n: { label:'标准', hex:'#81ecec', dom:3 },
      l: { label:'长鳍', hex:'#a29bfe', dom:5 },
      f: { label:'扇鳍', hex:'#fd79a8', dom:4 },
      s: { label:'短鳍', hex:'#55efc4', dom:1 },
      x: { label:'叉尾', hex:'#fdcb6e', dom:6 },
    }
  },
  glow: {
    label:'发光', short:'光',
    alleles: {
      '0': { label:'无光', hex:'#636e72', dom:2 },
      G:   { label:'生光', hex:'#00cec9', dom:1, recessive:true },
    }
  },
};

// ── 游戏时钟 ─────────────────────────────────────────────────
// 1 real second = 12 game seconds → 1 game day ≈ 2 real hours
const GAME_SPEED = 12;
function _getGameMs() { return Date.now() * GAME_SPEED; }
function getGameHour()   { return Math.floor(_getGameMs() / 3600000) % 24; }
function getGameMinute() { return Math.floor(_getGameMs() / 60000) % 60; }

function getCurrentSeason() {
  const d = Math.floor(_getGameMs() / 86400000) % 365;
  if(d < 91)  return 'spring';
  if(d < 182) return 'summer';
  if(d < 273) return 'autumn';
  return 'winter';
}
const SEASON_CONFIG = {
  spring: { name:'春', icon:'🌸', color:'#ffb7c5', intervalMult:0.60, eggMax:4, eggMin:1 },
  summer: { name:'夏', icon:'☀️',  color:'#7de8ff', intervalMult:0.85, eggMax:3, eggMin:0 },
  autumn: { name:'秋', icon:'🍂', color:'#ffb347', intervalMult:1.10, eggMax:2, eggMin:0 },
  winter: { name:'冬', icon:'❄️', color:'#c8e6ff', intervalMult:2.00, eggMax:1, eggMin:0 },
};

// ── 时段系统 ─────────────────────────────────────────────────
function getCurrentTimeOfDay() {
  const h = getGameHour();
  if(h>=5  && h<11)  return 'morning';
  if(h>=11 && h<17)  return 'noon';
  if(h>=17 && h<21)  return 'evening';
  return 'night';
}
const TIME_CONFIG = {
  morning: { name:'清晨', icon:'🌅', overlay:'rgba(255,200,80,0.07)',  starsAlpha:0,    staminaDrain:1.0, ambientTop:'rgba(255,180,60,0.12)' },
  noon:    { name:'午间', icon:'☀️',  overlay:'rgba(255,255,200,0.04)', starsAlpha:0,    staminaDrain:1.0, ambientTop:'rgba(200,230,255,0.05)' },
  evening: { name:'傍晚', icon:'🌇', overlay:'rgba(255,100,30,0.13)',  starsAlpha:0,    staminaDrain:1.4, ambientTop:'rgba(255,90,20,0.18)' },
  night:   { name:'深夜', icon:'🌙', overlay:'rgba(10,20,60,0.30)',    starsAlpha:0.55, staminaDrain:2.5, ambientTop:'rgba(20,30,80,0.35)' },
};

let _lastTimeNotified = '';
function _checkTimeTransition() {
  const tod = getCurrentTimeOfDay();
  if(tod !== _lastTimeNotified) {
    _lastTimeNotified = tod;
    const tc = TIME_CONFIG[tod];
    if(tod==='evening') setTimeout(()=>Game.notify(`${tc.icon} 傍晚了，体力消耗加快，早点收工吧`, 'info'), 50);
    if(tod==='night')   setTimeout(()=>Game.notify(`${tc.icon} 夜深了！体力恢复极慢，考虑回去睡觉 🛌`, 'warning'), 50);
    if(tod==='morning') setTimeout(()=>Game.notify(`${tc.icon} 新的一天开始了！精力充沛`, 'info'), 50);
  }
}

function _drawTimeOverlay(ctx, W, H, t) {
  const tod = getCurrentTimeOfDay();
  const tc = TIME_CONFIG[tod];
  // Ambient tint
  ctx.globalAlpha = 1;
  ctx.fillStyle = tc.overlay;
  ctx.fillRect(0, 0, W, H);
  // Top gradient (sky colour bleeds down)
  const tg = ctx.createLinearGradient(0,0,0,H*0.55);
  tg.addColorStop(0, tc.ambientTop);
  tg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle = tg; ctx.fillRect(0,0,W,H*0.55);
  // Stars at night
  if(tc.starsAlpha > 0) {
    ctx.globalAlpha = tc.starsAlpha;
    for(let i=0;i<28;i++){
      const sx=((i*137+41)%W), sy=((i*97+13)%(H*0.42));
      const r=0.6+Math.sin(t*0.7+i*1.3)*0.4;
      ctx.beginPath(); ctx.arc(sx,sy,r,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,240,0.9)'; ctx.fill();
    }
    // Moon
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(W*0.82, H*0.12, 14, 0, Math.PI*2);
    ctx.fillStyle='rgba(230,240,255,0.9)'; ctx.fill();
    ctx.beginPath(); ctx.arc(W*0.82+6, H*0.12-3, 11, 0, Math.PI*2);
    ctx.fillStyle=tc.overlay.replace(/[\d.]+\)$/,'0.32)'); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function _drawTimeBadge(ctx, W) {
  const tod = getCurrentTimeOfDay();
  const tc = TIME_CONFIG[tod];
  const label = `${tc.icon} ${tc.name}`;
  ctx.save();
  ctx.font = '11px sans-serif';
  const tw = ctx.measureText(label).width + 16;
  const x = W - tw - 8, y = 8;
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(x, y, tw, 20, 10); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#e8e8ff'; ctx.textBaseline='middle';
  ctx.fillText(label, x+8, y+10);
  ctx.restore();
}

/* ============================================
   GENES 2.0 BRIDGE
   Every fish carries a Genetics2 genome (fish.genes, v:2). This section connects it to the game:
   species wild types, catching zones, colour-variant labels, migration, strain names, lineage snapshots.
   GENE_DEFS / _resolveAllele / expressGenes / genesToVariant above-below are the v1 view, kept for
   old code paths (v1 shapes, image assets); they accept v2 genomes too.
   ============================================ */
function _resolveAllele(locus, a1, a2) {
  const defs=GENE_DEFS[locus]?.alleles; if(!defs) return a1;
  const d1=defs[a1], d2=defs[a2]; if(!d1||!d2) return a1;
  if(d1.recessive&&d2.recessive&&a1===a2) return a1; // homozygous recessive expresses
  if(d1.recessive) return a2;
  if(d2.recessive) return a1;
  return d1.dom>=d2.dom ? a1 : a2;
}
const isGenome2 = g => !!g && g.v===2 && Array.isArray(g.BC);

// v1 view of a v2 genome (only for legacy tint code: _computeGeneDef, v1 shapes).
function _v1ViewOf(g){
  const e=Genetics2.express(g);
  const dom=g.BC[0]===g.BC[1]?g.BC[0]:(Genetics2.COLORS[g.BC[0]].rec?g.BC[1]:g.BC[0]);
  const color={k:'s',t:'b',m:'s'}[dom]||dom;
  const pt=e.pattern.type;
  const pattern=g.BC[0]==='m'&&g.BC[1]==='m'?'M':e.special.metallic?'I':pt==='gradient'?'G':(pt==='vbars'||pt==='hstripe')?'K':pt==='spots'?'T':'N';
  const fin={veil:'l',lyre:'l',fan:'f',fork:'x'}[e.fin.tail]||'n';
  return { color, pattern, fin, glow:e.special.glow?'G':'0' };
}
function expressGenes(genes) {
  if(!genes) return {color:'o',pattern:'N',fin:'n',glow:'0'};
  if(isGenome2(genes)) return _v1ViewOf(genes);
  return {
    color:   _resolveAllele('color',   genes.color?.[0],   genes.color?.[1]),
    pattern: _resolveAllele('pattern', genes.pattern?.[0], genes.pattern?.[1]),
    fin:     _resolveAllele('fin',     genes.fin?.[0],     genes.fin?.[1]),
    glow:    _resolveAllele('glow',    genes.glow?.[0],    genes.glow?.[1]),
  };
}
// The colour-variant label (codex dots, chips, aqua market) derived from genes.
function genesToVariant(genes) {
  if(!genes) return 'normal';
  if(isGenome2(genes)) return genomeVariant(genes);
  if(!genes.color||!genes.pattern||!genes.fin||!genes.glow) return 'normal';
  const {color,pattern,fin}=expressGenes(genes);
  if(genes.color[0]==='w'&&genes.color[1]==='w') return 'albino';
  if(genes.pattern[0]==='M'&&genes.pattern[1]==='M') return 'melanistic';
  if(genes.glow[0]==='G'&&genes.glow[1]==='G') return 'sparkle';
  if(pattern==='I') return 'iridescent';
  if(pattern==='G') return 'gradient';
  if(pattern==='K') return 'stripe';
  if(pattern==='T') return 'spot';
  if((color==='s'||color==='w')&&fin==='x') return 'skeleton';
  return 'normal';
}

/** The ONE function that turns a genome into the back-compat colorVariant label. */
function genomeVariant(g) {
  if(!isGenome2(g)) return genesToVariant(g);
  const e=Genetics2.express(g), sp=e.special;
  if(sp.albino) return 'albino';
  if(g.BC[0]==='m'&&g.BC[1]==='m') return 'melanistic';
  if(sp.glow) return 'sparkle';
  if(sp.ghost) return 'skeleton';
  if(sp.dragon||sp.metallic) return 'iridescent';
  const pt=e.pattern.type;
  if(pt==='gradient') return 'gradient';
  if(pt==='vbars'||pt==='hstripe') return 'stripe';
  if(pt==='spots') return 'spot';
  return 'normal';
}

// Catching zones (FISHING_ZONES ids) → Genetics2.ZONE_POOLS keys.
const GENE_ZONE_MAP = { river:'river', coastal:'beach', mangrove:'mangrove', ocean:'ocean', tropical:'tropical', polar:'polar', deep:'deep' };
function geneZoneFor(zoneId){ return GENE_ZONE_MAP[zoneId]||null; }

// Body plans where genes only touch colour / pattern / size (no body or fin reshaping).
const GENE_LOCK_PLANS = new Set(['eel','ray','seahorse','slug','mola']);
const _BS_OF_BODY = { slender:'s', torpedo:'s', arowana:'s', eel:'s', standard:'n', arched:'n', pointy:'n', flat:'n', angler:'r',
  deep:'d', disc:'d', diamond:'d', round:'r', mola:'r', slug:'n', seahorse:'n' };
const _FN_OF_TAIL = { fork:'x', lunate:'x', emarg:'x', shark:'x', fan:'f', lyre:'l' };
function _hexHsl(hex){
  const n=parseInt(String(hex||'#888888').replace(/[^0-9a-f]/gi,'').padStart(6,'8').slice(0,6),16);
  const r=(n>>16)/255, g=((n>>8)&255)/255, b=(n&255)/255, mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn, l=(mx+mn)/2;
  let h=0, s=0;
  if(d>0){ s=l>0.5?d/(2-mx-mn):d/(mx+mn); h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?((b-r)/d+2):((r-g)/d+4); h*=60; }
  return { h, s:s*100, l:l*100 };
}
/** Nearest non-recessive colour allele to a hex colour (greys → 银 k). */
function nearestColorAllele(hex){
  const c=_hexHsl(hex);
  if(c.s<24||c.l<8) return 'k';
  let best='o', bd=1e9;
  for(const k of ['r','o','y','g','t','b','p']){
    const a=Genetics2.COLORS[k], dh=Math.abs(((a.h-c.h+540)%360)-180);
    if(dh<bd){ bd=dh; best=k; }
  }
  return best;
}
const _hintCache={};
/** The species' wild-type alleles, read off its Fish 2.0 template: wild clownfish look like clownfish. */
function speciesGeneHint(typeId){
  if(_hintCache[typeId]) return _hintCache[typeId];
  const def=FISH_TYPES[typeId]||{}, T=(typeof SPECIES2!=='undefined'&&SPECIES2[typeId])||{};
  const bodyName=typeof T.body==='string'?T.body:(T.body&&T.body.a)||'standard';
  const hint={
    BC: nearestColorAllele(T.base||def.body),
    SC: nearestColorAllele(T.second||def.fin),
    PT: 'N', // 'N' = the species' own default marking (bands, saddles, mottle…)
    BS: _BS_OF_BODY[bodyName]||'n',
    FN: _FN_OF_TAIL[T.tail&&T.tail.type]||'n',
  };
  return (_hintCache[typeId]=hint);
}
const _strHash = s => { let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; };

/** A wild genome for a species. opts: { zone (FISHING_ZONES id), seed } */
function wildGenome(typeId, opts={}){
  const def=FISH_TYPES[typeId]||{};
  return Genetics2.wild({ zone:geneZoneFor(opts.zone), rarity:def.rarity||'common', speciesHint:speciesGeneHint(typeId), seed:opts.seed });
}

// Force the alleles that make `variant` show (used for bought fish, codex samples, legacy saves).
function _applyVariant(g, variant, hint){
  const clearSP=()=>{ g.SP=['0','0']; };
  const unMelan=()=>{ if(g.BC[0]==='m'&&g.BC[1]==='m') g.BC=[hint.BC||'o', 'm']; };
  const plainPT=()=>{ const t=Genetics2.express(g).pattern.type; if(['gradient','vbars','hstripe','spots'].includes(t)) g.PT=['N','N']; };
  switch(variant){
    case 'albino':     g.SP=['A','A']; break;
    case 'melanistic': clearSP(); g.BC=['m','m']; break;
    case 'sparkle':    unMelan(); g.SP=['F','F']; break;
    case 'skeleton':   unMelan(); g.SP=['H','H']; break;
    case 'iridescent': unMelan(); g.SP=['M', g.SP.includes('M')?'M':'0']; break;
    case 'gradient':   unMelan(); clearSP(); g.PT=['G','G']; break;
    case 'stripe':     unMelan(); clearSP(); g.PT=['V','V']; break;
    case 'spot':       unMelan(); clearSP(); g.PT=['S','S']; break;
    default:           unMelan(); clearSP(); plainPT(); break;
  }
  return g;
}
/** A genome that shows `variant` (deterministic for a seed). */
function genomeForVariant(typeId, variant='normal', seed){
  const hint=speciesGeneHint(typeId);
  const s=seed ?? _strHash(`${typeId}|${variant}`);
  for(let i=0;i<40;i++){ // search seeds first: keeps natural-looking allele combos
    const g=wildGenome(typeId,{seed:s+i*7919});
    if(genomeVariant(g)===variant) return g;
  }
  return Genetics2.sanitize(_applyVariant(wildGenome(typeId,{seed:s}), variant, hint));
}

/** Convert any stored genes (v1 4-locus, v2, or none + variant) to a v2 genome. */
function migrateGenes(old, variant, typeId, seed){
  if(isGenome2(old)) return Genetics2.sanitize(old);
  const hint=speciesGeneHint(typeId);
  const v1=old&&Array.isArray(old.color)?old:null;
  if(!v1) return genomeForVariant(typeId, variant||'normal', seed);
  const g=Genetics2.fromV1(v1, variant, hint, seed);
  // v1 'o' (暖橙) was the neutral allele: it left the species palette untouched → map it to the wild type.
  g.BC=g.BC.map((a,i)=>v1.color[i]==='o'?hint.BC:a);
  if(variant && genomeVariant(g)!==variant) _applyVariant(g, variant, hint);
  return Genetics2.sanitize(g);
}

const _g2OfV1=new WeakMap(), _g2OfVariant=new Map();
/** The v2 genome of anything fish-like ({type|def, genes, colorVariant, id}). Never null. */
function genomeOf(fish){
  const g=fish&&fish.genes, type=fish?(fish.type??fish.def?.id):1;
  if(typeof g==='string') return Genetics2.unpack(g);
  if(isGenome2(g)) return g;
  if(g&&typeof g==='object'){
    let m=_g2OfV1.get(g);
    if(!m){ m=migrateGenes(g, fish.colorVariant, type, _strHash(`${fish.id||0}|${type}`)); _g2OfV1.set(g,m); }
    return m;
  }
  const key=`${type}|${fish&&fish.colorVariant||'normal'}`;
  let m=_g2OfVariant.get(key);
  if(!m){ m=genomeForVariant(type, fish&&fish.colorVariant||'normal'); _g2OfVariant.set(key,m); }
  return m;
}

/** Auto strain name, e.g. "荧光·金·虎纹·飘纱 斗鱼". */
function fishStrainName(fish){
  const type=fish.type??fish.def?.id, def=FISH_TYPES[type]||fish.def||{};
  return Genetics2.strainName(genomeOf(fish), def.name||'鱼', speciesGeneHint(type));
}
/** What to call a fish anywhere in the UI: the player's nickname, else its strain name. */
function fishDisplayName(fish){
  if(!fish) return '';
  const nick=typeof fish.nick==='string'?fish.nick.trim():'';
  return nick||fishStrainName(fish);
}

// Visible traits for the codex ("albino seen, veil seen…"). key → label
const GENE_TRAIT_LABELS = {
  albino:'白化', glow:'荧光', ghost:'幽灵', dragon:'龙鳞', metallic:'金属', melanistic:'墨黑', white:'纯白',
  veil:'飘纱', lyre:'长鳍', fan:'扇尾', swallow:'燕尾', giant:'巨型', mini:'迷你',
  vbars:'虎纹', hstripe:'霓纹', spots:'豹斑', reticulate:'网纹', marble:'云石', gradient:'霞染', calico:'三色',
  grid:'格纹', stargrad:'星霞', brocade:'锦云',
};
function genomeTraits(g){
  if(!isGenome2(g)) return [];
  const e=Genetics2.express(g), out=[], sp=e.special;
  if(sp.albino) out.push('albino'); if(sp.glow) out.push('glow'); if(sp.ghost) out.push('ghost');
  if(sp.dragon) out.push('dragon'); else if(sp.metallic) out.push('metallic');
  if(g.BC[0]==='m'&&g.BC[1]==='m') out.push('melanistic');
  if(g.BC[0]==='w'&&g.BC[1]==='w') out.push('white');
  const combo={'格纹':'grid','星霞':'stargrad','锦云':'brocade'}[e.pattern.name];
  if(combo) out.push(combo); else if(GENE_TRAIT_LABELS[e.pattern.type]) out.push(e.pattern.type);
  if(e.fin.name==='燕尾') out.push('swallow'); else if(e.fin.tail==='veil') out.push('veil'); else if(e.fin.tail==='lyre') out.push('lyre'); else if(e.fin.tail==='fan') out.push('fan');
  if(e.size.mul>=1.4) out.push('giant'); if(e.size.mul<=0.7) out.push('mini');
  return out;
}

// Recessive specials that hide in carriers until an offspring shows them.
const HIDDEN_SPECIALS = ['A','F','H','D'];
/** Hidden alleles of this fish the player already knows about (an offspring or a parent showed them). */
function knownHiddenAlleles(fish){
  const known=new Set(Object.keys(fish&&fish.revealed||{}));
  const g=genomeOf(fish);
  for(const p of [fish&&fish.parentA, fish&&fish.parentB]){
    if(!p) continue;
    const pg=snapGenome(p);
    // a parent that SHOWED a recessive passed it on for sure → this fish is a proven carrier
    for(const a of HIDDEN_SPECIALS) if(pg&&pg.SP[0]===a&&pg.SP[1]===a&&g.SP.includes(a)) known.add(a);
  }
  return known;
}
/** Copy of a genome with not-yet-known hidden recessives replaced by '0' (breeding preview keeps its surprises). */
function maskedGenome(fish){
  const g=genomeOf(fish), known=knownHiddenAlleles(fish);
  const sp=g.SP.slice(), homo=sp[0]===sp[1];
  const m=Object.assign({}, g, { SP: sp.map(a=>HIDDEN_SPECIALS.includes(a)&&!homo&&!known.has(a)?'0':a) });
  return m;
}

/* ── Lineage snapshots: compact ancestors stored on eggs / fry / fish ──
   { type, name, gender, gen, genes:'<Genetics2.pack>', colorVariant, parentA, parentB } —
   parents of a snapshot are one level deep (no further nesting), so a fish stores ≤ 6 ancestors. */
function snapGenome(s){
  if(!s) return null;
  if(typeof s.genes==='string') return s.genes?Genetics2.unpack(s.genes):genomeOf({type:s.type,colorVariant:s.colorVariant});
  return genomeOf({ type:s.type, genes:s.genes, colorVariant:s.colorVariant, id:s.id });
}
function ancestorSnap(f, withParents=true){
  if(!f) return null;
  const type=f.type??f.def?.id, g=genomeOf(f);
  const s={ type, name:fishDisplayName({ ...f, type, genes:g }), gender:f.gender||'M', gen:f.generation||f.gen||g.gen||1,
    genes:Genetics2.pack(g), colorVariant:genomeVariant(g) };
  if(Number.isInteger(f.id)&&f.id>0) s.id=f.id;
  if(withParents){
    if(f.parentA) s.parentA=ancestorSnap(f.parentA,false);
    if(f.parentB) s.parentB=ancestorSnap(f.parentB,false);
  }
  return s;
}
/** Normalise an old-style parent snapshot ({type,name,gender,colorVariant,genes:v1|v2}) in place. */
function migrateSnap(s, depth=1){
  if(!s||typeof s!=='object'||!FISH_TYPES[s.type]) return null;
  const out=ancestorSnap({ ...s, genes:snapGenome(s), parentA:null, parentB:null }, false);
  if(depth>0){ if(s.parentA) out.parentA=migrateSnap(s.parentA,0); if(s.parentB) out.parentB=migrateSnap(s.parentB,0); }
  return out;
}

/** Readable allele label for a locus, e.g. ('SP','A') → '白化', ('BC','b') → '深蓝'. */
function alleleLabel(locus, a){
  const d=Genetics2.LOCI[locus]?.alleles?.[a]; if(!d) return a;
  return locus==='SP'&&a==='0' ? '无' : (d.label||a);
}
/** "特殊：无→白化" for a {locus, from, to} mutation record. */
function describeMutation(m){
  if(!m) return '';
  return `${Genetics2.LOCI[m.locus]?.label||m.locus}：${alleleLabel(m.locus,m.from)}→${alleleLabel(m.locus,m.to)}`;
}

/** Wild-type colour of a genome as CSS (egg tint, chips). */
function genomeBaseCss(g, alpha=1){
  const c=Genetics2.express(g).base;
  return `hsla(${Math.round(c.h)},${Math.round(c.s)}%,${Math.round(c.l)}%,${alpha})`;
}

const WEATHER_TYPES = {
  sunny:  { name:'晴天',   icon:'☀️',  rareMult:0.6, commonMult:1.0 },
  cloudy: { name:'多云',   icon:'⛅',  rareMult:0.8, commonMult:1.0 },
  rainy:  { name:'阵雨',   icon:'🌧️', rareMult:1.0, commonMult:0.85 },
  storm:  { name:'暴风雨', icon:'⛈️', rareMult:1.3, commonMult:0.55 },
  night:  { name:'深夜',   icon:'🌙',  rareMult:1.1, commonMult:0.7 },
  fog:    { name:'浓雾',   icon:'🌫️', rareMult:1.5, commonMult:0.45 },
};
const WEATHER_SEQ = ['sunny','sunny','sunny','cloudy','cloudy','rainy','rainy','storm','night','night','fog'];
function getCurrentWeather() {
  const h=Math.floor(_getGameMs()/7200000); // changes every 2 game hours
  return WEATHER_SEQ[h%WEATHER_SEQ.length];
}

const RARITY_COLORS = { common:'#95d5b2', uncommon:'#74c0fc', rare:'#da77f2', legendary:'#ffd43b' };

const BREED_CHART = {
  // 普通鱼间
  '1-2':1, '1-3':3, '2-3':2, '13-14':15, '13-15':1, '14-15':13,
  // 稀有观赏鱼
  '4-5':5, '4-6':6, '4-7':7, '5-6':8, '5-7':7, '6-7':8,
  '13-16':17, '16-17':8, '4-16':16, '5-17':17,
  // 传说鱼路径
  '8-9':12, '8-10':12, '8-11':12, '9-10':12, '9-11':12, '10-11':12,
  '17-18':20, '18-19':20, '11-19':20, '8-19':20,
};
