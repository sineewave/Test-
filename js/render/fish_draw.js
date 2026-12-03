'use strict';
// AquaWorld — 图片加载 + drawFish
/* ============================================
   IMAGE LOADER
   ============================================ */
const _imgs = {};
function loadImg(src) {
  if (_imgs[src]) return _imgs[src];
  const img = new Image(); img.src = src; _imgs[src] = img; return img;
}
function preloadAll() {
  Object.values(ASSETS.fish).forEach(loadImg);
  Object.values(ASSETS.backgrounds).forEach(loadImg);
  Object.values(ASSETS.npc).forEach(loadImg);

}
function imgReady(src) { const i=_imgs[src]; return i&&i.complete&&i.naturalWidth>0; }

function _drawFishSparkles(ctx, fish, t) {
  const rv=fish.def.rarity;
  if(rv!=='rare'&&rv!=='legendary') return;
  const count=rv==='legendary'?7:rv==='rare'?5:4;
  const rad=Math.max(fish.def.size.w,fish.def.size.h)*0.62;
  const col=rv==='legendary'?'#ffd43b':rv==='rare'?'#da77f2':'#74c0fc';
  ctx.save();
  ctx.translate(fish.x, fish.y);
  for(let i=0;i<count;i++){
    const ang=t*0.5+i*Math.PI*2/count;
    const dist=rad*(0.75+0.2*Math.sin(t*1.7+i));
    const px=Math.cos(ang)*dist, py=Math.sin(ang)*dist*0.45;
    const sz=2.5+1.8*Math.abs(Math.sin(t*2.4+i*1.1));
    ctx.globalAlpha=(0.35+0.55*Math.abs(Math.sin(t*1.9+i*0.8)));
    ctx.fillStyle=col;
    ctx.beginPath();
    ctx.moveTo(px, py-sz); ctx.lineTo(px+sz*0.45, py);
    ctx.lineTo(px, py+sz); ctx.lineTo(px-sz*0.45, py);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha=1; ctx.restore();
}

/* ============================================
   DRAW FISH  (图片优先，无图则走形状库)
   ============================================ */
function _blendHex(h1, h2, t) {
  const p=s=>parseInt((s||'#888888').replace(/[^0-9a-f]/gi,'').padStart(6,'0').slice(0,6),16);
  const n1=p(h1), n2=p(h2);
  const r=Math.round(((n1>>16)*(1-t)+(n2>>16)*t));
  const g=Math.round((((n1>>8)&0xff)*(1-t)+((n2>>8)&0xff)*t));
  const b=Math.round(((n1&0xff)*(1-t)+(n2&0xff)*t));
  return `#${[r,g,b].map(c=>c.toString(16).padStart(2,'0')).join('')}`;
}
function _drawFinOverlay(ctx, def, w, h, fish, finGene) {
  const wy=fish.wobble*4, tw=fish.wobble*14;
  ctx.save();
  if(finGene==='l'){
    ctx.lineCap='round';
    [-1,1].forEach((s,i)=>{
      ctx.globalAlpha=0.38-i*0.06; ctx.strokeStyle=def.fin; ctx.lineWidth=2.4-i*0.4;
      ctx.beginPath();
      ctx.moveTo(-w*0.38, wy+s*h*0.12);
      ctx.bezierCurveTo(-w*0.58, wy+s*h*0.28+tw*0.5, -w*0.80, wy+s*h*0.42+tw*0.85, -w*0.78, wy+s*h*0.34+tw*1.05);
      ctx.stroke();
    });
  } else if(finGene==='x'){
    ctx.fillStyle=def.fin;
    [-1,1].forEach(s=>{
      ctx.globalAlpha=0.48;
      ctx.beginPath();
      ctx.moveTo(-w*0.38, wy);
      ctx.bezierCurveTo(-w*0.55, wy+s*h*0.18+tw*0.4, -w*0.72, wy+s*h*0.30+tw*0.6, -w*0.70, wy+s*h*0.26+tw*0.5);
      ctx.bezierCurveTo(-w*0.65, wy+s*h*0.14, -w*0.52, wy+s*h*0.06, -w*0.38, wy);
      ctx.fill();
    });
  } else if(finGene==='f'){
    ctx.lineCap='round'; ctx.strokeStyle=def.fin;
    for(let i=-2;i<=2;i++){
      ctx.globalAlpha=0.28-Math.abs(i)*0.04; ctx.lineWidth=2.6-Math.abs(i)*0.45;
      const spread=i*h*0.2;
      ctx.beginPath();
      ctx.moveTo(-w*0.4, wy);
      ctx.bezierCurveTo(-w*0.58, wy+spread*0.5+tw*0.3, -w*0.72, wy+spread+tw*0.55, -w*0.70, wy+spread*0.9+tw*0.5);
      ctx.stroke();
    }
  }
  ctx.globalAlpha=1; ctx.restore();
}
/* ---------- per-fish gene cache ----------
   expressGenes / colour blending only change when genes, colorVariant or type change.
   Keyed by the fish object itself (WeakMap) so nothing leaks into save data. */
const _geneCache = new WeakMap();
function _geneKey(fish) {
  const g=fish.genes;
  const gk=g?`${g.color?.[0]}${g.color?.[1]}${g.pattern?.[0]}${g.pattern?.[1]}${g.fin?.[0]}${g.fin?.[1]}${g.glow?.[0]}${g.glow?.[1]}`:'-';
  return `${fish.type}|${fish.colorVariant||''}|${gk}`;
}
function _fishGeneInfo(fish) {
  let c=_geneCache.get(fish);
  const key=_geneKey(fish);
  if(c && c.key===key && c.baseDef===fish.def && c.genes===fish.genes) return c;
  const ph=expressGenes(fish.genes);
  c={ key, baseDef:fish.def, genes:fish.genes, ph, def:_computeGeneDef(fish, ph) };
  _geneCache.set(fish, c);
  return c;
}

// Outer halo drawn BEFORE the fish — only for fish with glow gene expressed.
// The gradient starts at the fish body edge and fades outward, never overlapping the fish.
function _drawGlowHalo(ctx, fish, t) {
  if(!fish.genes) return;
  const ph = _fishGeneInfo(fish).ph;
  if(!ph || ph.glow === '0') return; // only glow-gene fish
  const def = fish.def;
  const bs = fish.birthScale || 0.6;
  const gs = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);
  const innerR = Math.max(def.size.w, def.size.h) * 0.48 * gs;
  const outerR = innerR * 2.0;
  const pulse = 0.55 + Math.sin(t * 1.4 + fish.id * 1.1) * 0.45;
  // Cyan-teal glow matching the gene color
  const gr = ctx.createRadialGradient(fish.x, fish.y, innerR, fish.x, fish.y, outerR);
  gr.addColorStop(0,    `rgba(0,220,200,0)`);
  gr.addColorStop(0.3,  `rgba(0,220,200,${0.22 * pulse})`);
  gr.addColorStop(1,    `rgba(0,220,200,0)`);
  ctx.save();
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(fish.x, fish.y, outerR, 0, Math.PI*2); ctx.fill();
  ctx.restore();
}
function _computeGeneDef(fish, ph) {
  if(!fish.genes) return fish.def;
  const ca=GENE_DEFS.color?.alleles?.[ph.color];
  if(!ca||ph.color==='o') return fish.def;
  const body=_blendHex(fish.def.body, ca.hex, 0.3);
  const fin=_blendHex(fish.def.fin, ca.hex, 0.2);
  const gr=parseInt(ca.hex.slice(1,3),16),gg=parseInt(ca.hex.slice(3,5),16),gb=parseInt(ca.hex.slice(5,7),16);
  return {...fish.def, body, fin, glow:`rgba(${gr},${gg},${gb},0.6)`};
}
function _getGeneDef(fish) {
  if(!fish.genes) return fish.def;
  return _fishGeneInfo(fish).def;
}

/* ---------- glow sprites (replace per-frame shadowBlur) ----------
   One small pre-rendered radial sprite per colour, tinted via source-in. */
const _glowSprites = new Map();
function _glowSprite(color) {
  let s=_glowSprites.get(color);
  if(s) return s;
  const N=64; s=document.createElement('canvas'); s.width=s.height=N;
  const g=s.getContext('2d');
  const gr=g.createRadialGradient(N/2,N/2,0,N/2,N/2,N/2);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.35,'rgba(255,255,255,0.55)'); gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr; g.fillRect(0,0,N,N);
  g.globalCompositeOperation='source-in'; g.fillStyle=color; g.fillRect(0,0,N,N);
  if(_glowSprites.size>256) _glowSprites.clear();
  _glowSprites.set(color,s);
  return s;
}
/** Soft glow centred at (x,y) with radius r. Uses current globalAlpha × alpha. */
function drawGlow(ctx, x, y, r, color, alpha=1) {
  if(r<=0) return;
  const prev=ctx.globalAlpha;
  ctx.globalAlpha=prev*alpha;
  ctx.drawImage(_glowSprite(color), x-r, y-r, r*2, r*2);
  ctx.globalAlpha=prev;
}
function drawFish(ctx, fish, dt) {
  const def = fish.def;
  const { w, h } = def.size;

  fish.glowPulse   += dt * 1.8;
  fish.wobblePhase += dt * 3.5;
  fish.wobble       = Math.sin(fish.wobblePhase) * 0.07;

  // 转向挤压动画（避免纸片感）
  if (fish.facing !== fish.targetFacing) {
    fish.flipT += dt * 6;
    if (fish.flipT >= 1) { fish.flipT = 1; fish.facing = fish.targetFacing; }
  }

  // 成长比例
  const bs = fish.birthScale || 0.6;
  const growthScale = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);

  ctx.save();
  ctx.translate(fish.x, fish.y);

  let sx = fish.facing, sy = 1;
  if (fish.facing !== fish.targetFacing) {
    const sq = Math.sin(fish.flipT * Math.PI);
    sx = fish.facing * (1 - sq * 0.55); sy = 1 + sq * 0.22;
  }
  ctx.scale(sx * growthScale, sy * growthScale);

  const src = ASSETS.fish[`fish_${fish.type}`];
  if (imgReady(src)) {
    ctx.shadowColor = def.glow;
    ctx.translate(0, fish.wobble*h*0.35);
    ctx.drawImage(_imgs[src], -w/2, -h/2, w, h);
  } else {
    const drawFn = FISH_SHAPES[def.shape] || _shapeOval;
    const gd = _getGeneDef(fish);
    drawFn(ctx, gd, w, h, fish);
    const finG = fish.genes ? _fishGeneInfo(fish).ph.fin : 'n';
    if(finG!=='n'&&finG!=='s') _drawFinOverlay(ctx, gd, w, h, fish, finG);
  }
  drawColorVariantOverlay(ctx, fish, w, h);

  ctx.restore();
}
