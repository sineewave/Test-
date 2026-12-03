'use strict';
// AquaWorld — 基因系统、游戏时间/季节、天气、繁育表
/* ============================================
   GENE SYSTEM  (4 loci, diploid)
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

function _resolveAllele(locus, a1, a2) {
  const defs=GENE_DEFS[locus]?.alleles; if(!defs) return a1;
  const d1=defs[a1], d2=defs[a2]; if(!d1||!d2) return a1;
  if(d1.recessive&&d2.recessive&&a1===a2) return a1; // homozygous recessive expresses
  if(d1.recessive) return a2;
  if(d2.recessive) return a1;
  return d1.dom>=d2.dom ? a1 : a2;
}

function expressGenes(genes) {
  if(!genes) return {color:'o',pattern:'N',fin:'n',glow:'0'};
  return {
    color:   _resolveAllele('color',   genes.color[0],   genes.color[1]),
    pattern: _resolveAllele('pattern', genes.pattern[0], genes.pattern[1]),
    fin:     _resolveAllele('fin',     genes.fin[0],     genes.fin[1]),
    glow:    _resolveAllele('glow',    genes.glow[0],    genes.glow[1]),
  };
}

function genesToVariant(genes) {
  if(!genes) return 'normal';
  const {color,pattern,fin,glow}=expressGenes(genes);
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

function assignGenes(rarity) {
  const pools={
    color:{
      common:   'rrooyyssgg',
      uncommon: 'rroobbyygp',
      rare:     'rrbpbpwwyy',
      legendary:'ppbbrrwwwp',
    },
    pattern:{
      common:   'NNNNNKKTNN',
      uncommon: 'NNKKTGGKNT',
      rare:     'KKIIGGTMKI',
      legendary:'IIIIGMMMKI',
    },
    fin:{
      common:   'nnnnssnnnn',
      uncommon: 'nnllfnnlnn',
      rare:     'llfxxlflnx',
      legendary:'xxxllfxfxx',
    },
    glow:{
      common:   '000000000G',
      uncommon: '00000G000G',
      rare:     '00GGG0GG00',
      legendary:'GGGGGG00GG',
    },
  };
  const r=rarity||'common';
  const pick=(pool)=>{ const s=pools[pool][r]; return s[Math.floor(Math.random()*s.length)]; };
  return {
    color:   [pick('color'),   pick('color')],
    pattern: [pick('pattern'), pick('pattern')],
    fin:     [pick('fin'),     pick('fin')],
    glow:    [pick('glow'),    pick('glow')],
  };
}

// Returns genes whose genesToVariant() === variant. First tries the rarity's
// natural allele pools (bounded retry), then constructs the genotype directly
// from GENE_DEFS. Returns null only if the variant is not gene-expressible;
// callers then keep colorVariant as a non-heritable trait.
function genesForVariant(variant, rarity) {
  variant = variant || 'normal';
  for(let i=0;i<300;i++){
    const g=assignGenes(rarity);
    if(genesToVariant(g)===variant) return g;
  }
  const g=assignGenes(rarity);
  const nonW=['r','o','y','g','b','p','s'];
  const pickNonW=()=>nonW[Math.floor(Math.random()*nonW.length)];
  // neutral defaults: no albino, no melanism, no glow, plain pattern, non-forked fin
  if(g.color[0]==='w'&&g.color[1]==='w') g.color=[pickNonW(), g.color[1]];
  g.pattern=['N','N']; g.glow=['0','0'];
  if(g.fin[0]==='x'||g.fin[1]==='x') g.fin=['n','n'];
  switch(variant){
    case 'albino':     g.color=['w','w']; break;
    case 'melanistic': g.pattern=['M','M']; break;
    case 'sparkle':    g.glow=['G','G']; break;
    case 'iridescent': g.pattern=['I','N']; break;
    case 'gradient':   g.pattern=['G','N']; break;
    case 'stripe':     g.pattern=['K','N']; break;
    case 'spot':       g.pattern=['T','N']; break;
    case 'skeleton':   g.color=['s','s']; g.fin=['x','n']; break;
    default: break;
  }
  return genesToVariant(g)===variant ? g : null;
}

function breedGenes(genesA, genesB) {
  const pick=(pair)=>pair[Math.floor(Math.random()*2)];
  return {
    color:   [pick(genesA.color),   pick(genesB.color)],
    pattern: [pick(genesA.pattern), pick(genesB.pattern)],
    fin:     [pick(genesA.fin),     pick(genesB.fin)],
    glow:    [pick(genesA.glow),    pick(genesB.glow)],
  };
}

// ── Gene chromosome canvas helpers ──────────────────────────────────────────
function _hexToRgb(hex){
  const n=parseInt((hex||'#888').replace('#',''),16);
  return [(n>>16)&0xff,(n>>8)&0xff,n&0xff];
}
function _chromRRect(ctx,x,y,w,h,r){
  if(typeof r==='number') r=[r,r,r,r];
  const[tl,tr,br,bl]=r;
  ctx.beginPath();
  ctx.moveTo(x+tl,y); ctx.lineTo(x+w-tr,y); ctx.quadraticCurveTo(x+w,y,x+w,y+tr);
  ctx.lineTo(x+w,y+h-br); ctx.quadraticCurveTo(x+w,y+h,x+w-br,y+h);
  ctx.lineTo(x+bl,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-bl);
  ctx.lineTo(x,y+tl); ctx.quadraticCurveTo(x,y,x+tl,y);
  ctx.closePath();
}

function _drawChromBand(ctx,x,y,w,h,allele,ld,isDominant,caps){
  const ad=ld.alleles[allele]||{hex:'#556677',label:allele};
  const[r,g,b]=_hexToRgb(ad.hex||'#556677');
  ctx.save();
  // clip to band shape (rounded only at chromosome caps)
  _chromRRect(ctx,x,y,w,h,caps); ctx.clip();
  if(isDominant){
    ctx.shadowColor=ad.hex; ctx.shadowBlur=10;
    ctx.fillStyle=`rgba(${r},${g},${b},0.92)`; ctx.fillRect(x,y,w,h);
    ctx.shadowBlur=0;
    const lg=ctx.createLinearGradient(x,y,x+w,y);
    lg.addColorStop(0,'rgba(255,255,255,0.28)'); lg.addColorStop(1,'rgba(0,0,0,0.06)');
    ctx.fillStyle=lg; ctx.fillRect(x,y,w,h);
  } else {
    ctx.fillStyle=`rgba(${r},${g},${b},0.13)`; ctx.fillRect(x,y,w,h);
    // diagonal hatch pattern
    ctx.strokeStyle=`rgba(${r},${g},${b},0.22)`; ctx.lineWidth=0.8;
    ctx.beginPath();
    for(let d=0;d<w+h;d+=5){
      ctx.moveTo(x+Math.max(0,d-h), y+Math.min(h,d));
      ctx.lineTo(x+Math.min(w,d),   y+Math.max(0,d-w));
    }
    ctx.stroke();
  }
  ctx.shadowBlur=0;
  ctx.fillStyle=isDominant?'rgba(255,255,255,0.92)':'rgba(255,255,255,0.20)';
  ctx.font=isDominant?'bold 10px monospace':'9px monospace';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(allele.slice(0,2),x+w/2,y+h/2);
  ctx.restore();
  // border (outside clip)
  if(!isDominant){
    ctx.save();
    ctx.strokeStyle=`rgba(${r},${g},${b},0.28)`; ctx.lineWidth=1;
    _chromRRect(ctx,x+0.5,y+0.5,w-1,h-1,caps); ctx.stroke();
    ctx.restore();
  }
}

function _renderGeneChromCanvas(canvas,genes){
  if(!canvas) return;
  const ctx=canvas.getContext('2d'), W=canvas.width, H=canvas.height;
  ctx.clearRect(0,0,W,H);
  // dark background
  ctx.fillStyle='rgba(6,12,28,0.92)'; _chromRRect(ctx,0,0,W,H,10); ctx.fill();
  if(!genes){
    ctx.fillStyle='rgba(140,180,220,0.45)'; ctx.font='11px sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('基因信息未知',W/2,H/2); return;
  }
  const LOCI=Object.entries(GENE_DEFS), n=LOCI.length;
  const CW=32, GAP=28;
  const CH=Math.round(H*0.76), CY=Math.round(H*0.10);
  const cx=Math.round(W/2);
  const xA=cx-GAP/2-CW, xB=cx+GAP/2;
  const bandH=Math.round(CH/n);
  const centY=CY+Math.round(CH/2); // centromere pinch

  for(let i=0;i<n;i++){
    const[locus,ld]=LOCI[i];
    const pair=genes[locus]||['?','?'];
    const expressed=_resolveAllele(locus,pair[0],pair[1]);
    const y=CY+i*bandH;
    const caps=[i===0?13:0, i===0?13:0, i===n-1?13:0, i===n-1?13:0];
    _drawChromBand(ctx,xA,y,CW,bandH,pair[0],ld,pair[0]===expressed,caps);
    _drawChromBand(ctx,xB,y,CW,bandH,pair[1],ld,pair[1]===expressed,caps);
    // dashed connection
    const midY=y+bandH/2;
    ctx.save();
    ctx.strokeStyle='rgba(120,180,240,0.08)'; ctx.lineWidth=1; ctx.setLineDash([2,5]);
    ctx.beginPath(); ctx.moveTo(xA+CW,midY); ctx.lineTo(xB,midY); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
    // locus short label between chromosomes
    ctx.save();
    ctx.fillStyle='rgba(160,210,255,0.55)'; ctx.font='7px monospace';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(ld.short,cx,midY); ctx.restore();
  }
  // centromere notch
  [xA,xB].forEach(x=>{
    ctx.save();
    ctx.fillStyle='rgba(6,12,28,1)';
    _chromRRect(ctx,x+5,centY-4,CW-10,8,4); ctx.fill();
    ctx.fillStyle='rgba(140,200,255,0.30)';
    ctx.beginPath(); ctx.arc(x+CW/2,centY,3,0,Math.PI*2); ctx.fill();
    ctx.restore();
  });
  // centromere bridge
  ctx.save();
  ctx.strokeStyle='rgba(140,200,255,0.20)'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.moveTo(xA+CW/2,centY); ctx.lineTo(xB+CW/2,centY); ctx.stroke();
  ctx.restore();
  // chromosome labels
  ctx.save();
  ctx.fillStyle='rgba(120,170,220,0.40)'; ctx.font='7px monospace';
  ctx.textAlign='center'; ctx.textBaseline='top';
  ctx.fillText('A',xA+CW/2,CY+CH+3); ctx.fillText('B',xB+CW/2,CY+CH+3);
  ctx.restore();
}

function _geneBarHTML(genes, compact=false) {
  if(!genes) return '';
  let html=`<div class="gene-bar${compact?' gene-bar-compact':''}">`;
  for(const [locus,pair] of Object.entries(genes)){
    const ld=GENE_DEFS[locus]; if(!ld) continue;
    const expr=_resolveAllele(locus,pair[0],pair[1]);
    // Carrier = heterozygous with at least one recessive allele
    const hasCarrier=pair.some(a=>ld.alleles[a]?.recessive) && !(pair[0]===pair[1]&&ld.alleles[pair[0]]?.recessive);
    html+=`<div class="gene-locus${hasCarrier?' gene-locus-carrier':''}" title="${ld.label}${hasCarrier?' · 携带者':''}">`;
    if(!compact) html+=`<div class="gene-locus-label">${ld.short}${hasCarrier?'<span class="carrier-mark">携</span>':''}</div>`;
    html+=`<div class="gene-chips">`;
    for(const a of pair){
      const ad=ld.alleles[a]||{label:a,hex:'#666'};
      const isExpr=(a===expr);
      const isCarrierAllele=ad.recessive&&!isExpr;
      html+=`<div class="gene-chip${isExpr?' gene-chip-active':isCarrierAllele?' gene-chip-carrier':''}" style="background:${ad.hex}" title="${ad.label}">${a}</div>`;
    }
    html+=`</div></div>`;
  }
  html+=`</div>`;
  return html;
}

function _breedLocusHTML(genesA, genesB) {
  if(!genesA||!genesB) return '';
  let html='<div class="breed-locus-grid">';
  for(const [locus,ld] of Object.entries(GENE_DEFS)){
    const [a1,a2]=genesA[locus]||['?','?'], [b1,b2]=genesB[locus]||['?','?'];
    const combos=[[a1,b1],[a1,b2],[a2,b1],[a2,b2]];
    const exprCounts={};
    for(const [ca,cb] of combos){ const e=_resolveAllele(locus,ca,cb); exprCounts[e]=(exprCounts[e]||0)+25; }
    const chip=(a,mini=false)=>{ const ad=ld.alleles[a]||{hex:'#666',label:a}; return `<span class="blg-chip${mini?' blg-chip-mini':''}" style="background:${ad.hex}" title="${ad.label}">${a}</span>`; };
    html+=`<div class="blg-row">`;
    html+=`<span class="blg-locus">${ld.short}</span>`;
    html+=`<span class="blg-parent">${chip(a1)}${chip(a2)}</span>`;
    html+=`<span class="blg-x">×</span>`;
    html+=`<span class="blg-parent">${chip(b1)}${chip(b2)}</span>`;
    html+=`<span class="blg-arrow">→</span>`;
    html+=`<span class="blg-outcomes">`;
    for(const [e,pct] of Object.entries(exprCounts)){
      const ad=ld.alleles[e]||{hex:'#666',label:e};
      html+=`<span class="blg-out" style="background:${ad.hex}" title="${ad.label}">${e}<sub>${pct}%</sub></span>`;
    }
    html+=`</span></div>`;
  }
  html+='</div>';
  return html;
}

function _breedVariantPreviewHTML(genesA, genesB) {
  if(!genesA||!genesB) return '';
  const counts={};
  for(let i=0;i<240;i++){
    const v=genesToVariant(breedGenes(genesA,genesB));
    counts[v]=(counts[v]||0)+1;
  }
  const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  let html='<div class="breed-variant-preview"><div class="bvp-title">后代花色概率</div>';
  for(const [v,cnt] of sorted){
    const pct=Math.round(cnt/240*100);
    const label=COLOR_VARIANT_LABELS[v]||v;
    html+=`<div class="bvp-row">
      <span class="variant-badge variant-${v}" style="min-width:44px;text-align:center">${label}</span>
      <div class="bvp-bar"><div class="bvp-fill" style="width:${pct}%"></div></div>
      <span class="bvp-pct">${pct}%</span>
    </div>`;
  }
  html+='</div>';
  return html;
}

function _fishAncestryHTML(fish){
  if(!fish||(!fish.parentA&&!fish.parentB)) return '';
  const gen=fish.generation||1;
  let html=`<div class="ancestry-block"><span class="ancestry-gen">第${gen}代</span>`;
  const pHTML=(p,label)=>{
    if(!p) return '';
    const def=FISH_TYPES[p.type]||{name:'?',glow:'rgba(100,100,100,0.3)'};
    const gIcon=p.gender==='F'?'♀':'♂';
    const cls=`gender-badge gender-${p.gender||'M'}`;
    return `<span class="ancestry-parent"><span class="ancestry-role">${label}</span><span class="ancestry-name">${def.name}<span class="${cls}">${gIcon}</span></span>${p.genes?_geneBarHTML(p.genes,true):''}</span>`;
  };
  html+=pHTML(fish.parentA,'父');
  html+=pHTML(fish.parentB,'母');
  html+='</div>';
  return html;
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
