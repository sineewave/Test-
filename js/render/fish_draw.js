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
  // Fish 2.0 draws its own soft glow for glowing phenotypes; the v1 ring halo only applies to image assets.
  if(typeof Fish2!=='undefined' && !imgReady(ASSETS.fish[`fish_${fish.type}`])) return;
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
/* ============================================
   FISH 2.0 MODEL CACHE
   A built model (texture + derived colours) is cached on the fish (non-enumerable, never saved)
   and in a shared LRU keyed by signature(species, genome hash, tint) + texture-size bucket.
   Rebuilt only when that signature changes.
   ============================================ */
const _F2_CACHE = new Map();
const _F2_MAX = 220;
const _F2_BUCKETS = [0.3, 0.42, 0.6, 0.8, 1.05, 1.4, 1.8, 2.4, 3.2];
function _f2Bucket(ppu) { for (const b of _F2_BUCKETS) if (ppu <= b) return b; return 3.2; }
function _f2Model(fish, ppu, tint) {
  const sig = Fish2Genes.signature(fish, tint) + '|' + _f2Bucket(ppu);
  const own = fish._f2;
  if (own && own.sig === sig) return own.m;
  let m = _F2_CACHE.get(sig);
  if (m) { _F2_CACHE.delete(sig); _F2_CACHE.set(sig, m); }
  else {
    m = Fish2.build(fishToPhenotype(fish, { tint }), { ppu: _f2Bucket(ppu) });
    _F2_CACHE.set(sig, m);
    if (_F2_CACHE.size > _F2_MAX) _F2_CACHE.delete(_F2_CACHE.keys().next().value);
  }
  if (Object.isExtensible(fish)) Object.defineProperty(fish, '_f2', { value: { sig, m }, writable: true, configurable: true, enumerable: false });
  return m;
}
const _f2Ready = () => typeof Fish2 !== 'undefined' && typeof Fish2Genes !== 'undefined';

/** Static Fish 2.0 draw into an already-scaled ctx at the origin (FISH_SHAPES wrapper: thumbs, portraits, bubbles). */
function _drawFish2Static(ctx, def, fish) {
  const type = def.id ?? fish.type, base = FISH_TYPES[type] || def;
  const like = { id: fish.id || 0, type, def: base, genes: fish.genes || null, colorVariant: fish.colorVariant || 'normal', _src: fish._src,
    level: fish.level, aw: typeof Bloodline !== 'undefined' ? Bloodline.awStyle(fish) : '' }; // V5-G
  const tint = (!fish.genes && base && def.body && def.body !== base.body) ? def.body : '';
  const T = ctx.getTransform(), ppu = Math.hypot(T.a, T.b) || 1;
  const m = _f2Model(like, ppu, tint);
  const live = typeof Fish !== 'undefined' && fish instanceof Fish;
  const now = performance.now() / 1000;
  const phase = live ? now * m.ph.swim.freq * 0.6 + (fish.id || 0) : (fish.wobblePhase ?? 1.2) + 0.4;
  // Giants (SZ ×1.4) still read bigger in a fixed thumbnail box, just without overflowing it.
  const sm = m.ph.sizeMul || 1, scale = sm > 1 ? Math.pow(sm, -0.6) : 1;
  Fish2.draw(ctx, m, 0, 0, { phase, time: live ? now : 0.7, facing: 1, scale, swim: live ? 0.6 : 0.45, halo: !tint });
}

function _drawFishV1Body(ctx, fish, w, h) {
  const drawFn = FISH_SHAPES_V1[fish.def.shape] || _shapeOval;
  const gd = _getGeneDef(fish);
  drawFn(ctx, gd, w, h, fish);
  const finG = fish.genes ? _fishGeneInfo(fish).ph.fin : 'n';
  if(finG!=='n'&&finG!=='s') _drawFinOverlay(ctx, gd, w, h, fish, finG);
  _drawColorVariantOverlayV1(ctx, fish, w, h);
}

function drawFish(ctx, fish, dt) {
  const def = fish.def;
  const { w, h } = def.size;
  dt = dt || 0;

  fish.glowPulse   = (fish.glowPulse||0) + dt * 1.8;
  fish.wobblePhase = (fish.wobblePhase||0) + dt * 3.5;
  fish.wobble       = Math.sin(fish.wobblePhase) * 0.07;

  // 转向：facing 插值 + C 形弯身（Fish 2.0），图片/旧版走挤压
  const turning = fish.targetFacing != null && fish.facing !== fish.targetFacing;
  if (turning) {
    fish.flipT += dt * 3.2;
    if (fish.flipT >= 1) { fish.flipT = 1; fish.facing = fish.targetFacing; }
  }
  const stillTurning = fish.targetFacing != null && fish.facing !== fish.targetFacing;

  // 成长比例
  const bs = fish.birthScale || 0.6;
  const growthScale = bs + (1-bs)*Math.min((fish.age||0)/7200, 1);

  const src = ASSETS.fish[`fish_${fish.type}`];
  if (imgReady(src) || !_f2Ready()) {
    ctx.save();
    ctx.translate(fish.x, fish.y);
    let sx = fish.facing, sy = 1;
    if (stillTurning) { const sq = Math.sin(fish.flipT * Math.PI); sx = fish.facing * (1 - sq * 0.55); sy = 1 + sq * 0.22; }
    ctx.scale(sx * growthScale, sy * growthScale);
    if (imgReady(src)) {
      ctx.translate(0, fish.wobble*h*0.35);
      ctx.drawImage(_imgs[src], -w/2, -h/2, w, h);
      _drawColorVariantOverlayV1(ctx, fish, w, h);
    } else _drawFishV1Body(ctx, fish, w, h);
    ctx.restore();
    return;
  }

  const T = ctx.getTransform(), cs = Math.hypot(T.a, T.b) || 1;
  const m = _f2Model(fish, cs * growthScale);
  // Swim intensity follows speed: idle fish hover gently, fast ones thrash.
  const cruise = Math.max(0.05, (def.speed || 1) * 0.4), r = Math.abs(fish.vx || 0) / cruise;
  const tk = stillTurning ? Math.sin(Math.PI * fish.flipT) : 0;
  const tgtSwim = 0.32 + 0.5 * Math.min(r, 1) + 0.32 * Math.min(Math.max(r - 1, 0) / 2.5, 1) + tk * 0.3;
  const tgtFreq = 0.45 + 0.55 * Math.min(r, 1) + 0.85 * Math.min(Math.max(r - 1, 0) / 3, 1) + tk * 0.5;
  if (fish._f2sw == null) { fish._f2sw = tgtSwim; fish._f2fk = tgtFreq; fish._f2ph = (fish.id || 0) * 1.7; fish._f2t = (fish.id || 0) * 0.37; }
  const k = Math.min(1, dt * 3);
  fish._f2sw += (tgtSwim - fish._f2sw) * k;
  fish._f2fk += (tgtFreq - fish._f2fk) * k;
  fish._f2ph += dt * m.ph.swim.freq * fish._f2fk;
  fish._f2t += dt;
  let face = fish.facing;
  if (stillTurning) { face = fish.facing * Math.cos(Math.PI * fish.flipT); if (Math.abs(face) < 0.22) face = (face >= 0 ? 1 : -1) * 0.22; }
  Fish2.draw(ctx, m, fish.x, fish.y, { phase: fish._f2ph, time: fish._f2t, facing: face, scale: growthScale, swim: fish._f2sw, bend: tk * 0.8 });
}
