'use strict';
// AquaWorld — 繁育室场景
/* ============================================
   BREEDING SCENE  (繁育室场景)
   ============================================ */
class BreedingScene {
  constructor(canvas, gs) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.gs = gs;
    this.active = false;
    this.t = 0;
    this._fishA = null;
    this._fishB = null;
    this._eggAnim = [];
    this._fryAnims = []; // {x,y,vx,vy,facing,wobble,phase} per fry
    this._particles = [];
    this._heartTimer = 0;
  }

  _syncFish() {
    const br = this.gs.breedRoom;
    if(br.fishA && (!this._fishA || this._fishA.type !== br.fishA.type)) {
      this._fishA = this._makeFish(br.fishA, 0.28);
    }
    if(br.fishB && (!this._fishB || this._fishB.type !== br.fishB.type)) {
      this._fishB = this._makeFish(br.fishB, 0.72);
    }
    if(!br.fishA) this._fishA = null;
    if(!br.fishB) this._fishB = null;
    // Sync egg visuals
    const W = this.canvas.width, H = this.canvas.height;
    const eggs = br.eggs || [];
    while(this._eggAnim.length < eggs.length) {
      // place eggs on plant areas (left and right thirds)
      const side = this._eggAnim.length % 2 === 0 ? 0.18 : 0.82;
      this._eggAnim.push({
        x: W*(side + (Math.random()-0.5)*0.08),
        y: H*(0.55 + Math.random()*0.18),
        pulse: Math.random()*Math.PI*2,
      });
    }
    while(this._eggAnim.length > eggs.length) this._eggAnim.pop();
    // Sync fry animation state
    const fry = br.fry || [];
    while(this._fryAnims.length < fry.length) {
      this._fryAnims.push({
        x: W*(0.3 + Math.random()*0.4),
        y: H*(0.7 + Math.random()*0.15),
        vx: (Math.random()>0.5?1:-1)*(0.3+Math.random()*0.4),
        vy: (Math.random()-0.5)*0.2,
        facing: 1,
        wobble: 0,
        phase: Math.random()*Math.PI*2,
      });
    }
    while(this._fryAnims.length > fry.length) this._fryAnims.pop();
  }

  _makeFish(data, xFrac) {
    const W = this.canvas.width, H = this.canvas.height;
    const def = FISH_TYPES[data.type];
    return {
      id: 0, type: data.type, def, genes: data.genes||null,
      colorVariant: data.colorVariant||'normal', gender: data.gender||'M',
      birthScale: data.birthScale||0.7, age: Math.max(data.age||0, 3600),
      level: data.level||1, xp: data.xp||0,
      x: W*xFrac, y: H*0.45, baseY: H*0.45,
      vx: xFrac < 0.5 ? 0.7 : -0.7,
      facing: xFrac < 0.5 ? 1 : -1, targetFacing: xFrac < 0.5 ? 1 : -1,
      flipT: 1, phase: Math.random()*Math.PI*2, wobblePhase: Math.random()*Math.PI*2,
      wobble: 0, glowPulse: Math.random()*Math.PI*2,
    };
  }

  render(dt) {
    if(!this.active) return;
    this.t += dt;
    this._syncFish();
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const br = this.gs.breedRoom;

    // Update fish positions
    [this._fishA, this._fishB].forEach(f => {
      if(!f) return;
      f.x += f.vx * 40 * dt;
      f.y = f.baseY + Math.sin(f.phase + this.t*0.8) * 16;
      const mg = 52;
      if(f.x < mg) { f.x=mg; f.vx=Math.abs(f.vx); f.targetFacing=1; }
      if(f.x > W-mg) { f.x=W-mg; f.vx=-Math.abs(f.vx); f.targetFacing=-1; }
      // Gently attract toward center when both fish present
      if(br.fishA && br.fishB) {
        const pull = (W/2 - f.x) * 0.25 * dt;
        f.vx = Math.max(-1.2, Math.min(1.2, f.vx + pull));
        if(Math.abs(f.vx) > 0.06) f.targetFacing = f.vx > 0 ? 1 : -1;
      }
    });

    // Update fry positions — slow drift that pulls toward centre-bottom
    const fry = br.fry || [];
    const gatherX = W*0.5, gatherY = H*0.78;
    this._fryAnims.forEach((fa, i) => {
      const pullX = (gatherX + Math.sin(this.t*0.3+i*1.1)*W*0.14 - fa.x) * 0.4 * dt;
      const pullY = (gatherY + Math.cos(this.t*0.25+i*0.9)*H*0.05 - fa.y) * 0.6 * dt;
      fa.vx = Math.max(-0.9, Math.min(0.9, fa.vx + pullX + (Math.random()-0.5)*0.04));
      fa.vy = Math.max(-0.5, Math.min(0.5, fa.vy + pullY + (Math.random()-0.5)*0.02));
      fa.x += fa.vx * 40 * dt;
      fa.y += fa.vy * 40 * dt;
      fa.x = Math.max(W*0.08, Math.min(W*0.92, fa.x));
      fa.y = Math.max(H*0.55, Math.min(H*0.92, fa.y));
      if(Math.abs(fa.vx) > 0.05) fa.facing = fa.vx > 0 ? 1 : -1;
      fa.phase = (fa.phase||0) + dt*2.5;
      fa.wobble = Math.sin(fa.phase) * 0.3;
    });

    // Update particles
    this._particles.forEach(p => { p.x+=p.vx*dt; p.y+=p.vy*dt; p.life-=dt; });
    this._particles = this._particles.filter(p => p.life > 0);
    // Spawn floating hearts between breeding pair
    if(this._fishA && this._fishB){
      this._heartTimer = (this._heartTimer||0) + dt;
      if(this._heartTimer > 1.4){
        this._heartTimer = 0;
        const mx=(this._fishA.x+this._fishB.x)/2+(Math.random()-0.5)*28;
        const my=(this._fishA.y+this._fishB.y)/2+(Math.random()-0.5)*14;
        this._particles.push({x:mx,y:my,vx:(Math.random()-0.5)*14,vy:-(24+Math.random()*18),c:'♥',isHeart:true,r:0,life:1.4,maxLife:1.4});
      }
    }

    // Draw everything
    this._drawBg(ctx, W, H);
    this._drawPlants(ctx, W, H);
    this._drawEggs(ctx, W, H, br.eggs||[]);
    this._drawFry(ctx, W, H, br.fry||[]);
    if(this._fishA) drawFish(ctx, this._fishA, dt);
    if(this._fishB) drawFish(ctx, this._fishB, dt);
    this._drawParticles(ctx);
    this._drawOverlay(ctx, W, H, br);
  }

  _drawBg(ctx, W, H) {
    const bg = ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0, '#061a30');
    bg.addColorStop(0.38, '#1a5270');
    bg.addColorStop(0.78, '#104a68');
    bg.addColorStop(1, '#061420');
    ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);
    // Cool shimmer bands
    ctx.save(); ctx.globalAlpha = 0.042;
    for(let i=0;i<4;i++){
      const sy = ((this.t*0.18 + i*0.25) % 1)*H;
      const sg = ctx.createLinearGradient(0,sy-18,0,sy+18);
      sg.addColorStop(0,'transparent'); sg.addColorStop(0.5,'rgba(100,200,255,1)'); sg.addColorStop(1,'transparent');
      ctx.fillStyle=sg; ctx.fillRect(0,sy-18,W,36);
    }
    ctx.restore();
    // Light rays from top
    ctx.save();
    for(let i=0;i<3;i++){
      const rx=W*(0.22+i*0.28)+Math.sin(this.t*0.22+i)*10;
      const rw=i===1?38:16; const ra=i===1?0.07:0.038;
      const rg=ctx.createLinearGradient(rx,0,rx+rw*0.5,H);
      rg.addColorStop(0,`rgba(200,235,255,${ra})`); rg.addColorStop(1,'rgba(160,220,255,0)');
      ctx.fillStyle=rg;
      ctx.beginPath(); ctx.moveTo(rx-rw/2,0); ctx.lineTo(rx+rw/2,0);
      ctx.lineTo(rx+rw*1.5,H); ctx.lineTo(rx-rw*0.5,H); ctx.fill();
    }
    ctx.restore();
    // Floating bubbles
    for(let i=0;i<5;i++){
      const bx=W*(0.12+i*0.19), by=H-(((this.t*14*(1+i*0.2)+i*60))%H);
      ctx.save(); ctx.globalAlpha=0.15;
      ctx.beginPath(); ctx.arc(bx,by,1.5+i%2,0,Math.PI*2);
      ctx.strokeStyle='rgba(140,210,255,0.9)'; ctx.lineWidth=1; ctx.stroke();
      ctx.restore();
    }
    // White sandy floor
    const fg=ctx.createLinearGradient(0,H-35,0,H);
    fg.addColorStop(0,'rgba(225,218,188,0.9)'); fg.addColorStop(1,'rgba(198,188,155,1)');
    ctx.fillStyle=fg; ctx.fillRect(0,H-35,W,35);
    // Pebbles (light blue-gray)
    [[W*0.12,5],[W*0.28,3.5],[W*0.48,4],[W*0.65,3],[W*0.78,5.5],[W*0.88,4]].forEach(([px,pr])=>{
      const pg=ctx.createRadialGradient(px-pr*0.3,H-24,pr*0.1,px,H-25,pr*1.4);
      pg.addColorStop(0,'rgba(218,212,182,0.9)'); pg.addColorStop(1,'rgba(168,158,122,0.9)');
      ctx.beginPath(); ctx.ellipse(px,H-24,pr*1.5,pr,0,0,Math.PI*2);
      ctx.fillStyle=pg; ctx.fill();
    });
  }

  _drawPlants(ctx, W, H) {
    const t = this.t;
    const drawPlant = (cx, col, leaves) => {
      ctx.save();
      for(let s=0;s<leaves;s++){
        const bx = cx + (s-Math.floor(leaves/2))*13;
        const sway = Math.sin(t*0.7 + s*1.2 + cx*0.01)*8;
        const h2 = 55 + s*8;
        ctx.beginPath();
        ctx.moveTo(bx, H-35);
        ctx.bezierCurveTo(bx+sway*0.3, H-35-h2*0.4, bx+sway*0.7, H-35-h2*0.7, bx+sway, H-35-h2);
        ctx.strokeStyle = col; ctx.lineWidth = 3-s*0.3; ctx.lineCap='round'; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(bx+sway, H-35-h2, 5+s, 3, 0.4, 0, Math.PI*2);
        ctx.fillStyle=col; ctx.fill();
      }
      ctx.restore();
    };
    // Left cluster — bright aquatic green
    drawPlant(W*0.10, 'rgba(55,180,65,0.88)', 3);
    drawPlant(W*0.18, 'rgba(65,200,70,0.78)', 2);
    // Right cluster — teal-green + blue-teal
    drawPlant(W*0.82, 'rgba(48,165,100,0.88)', 3);
    drawPlant(W*0.90, 'rgba(55,140,180,0.75)', 2);
    // Coral pieces
    [[W*0.14,'rgba(210,75,55,0.65)'],[W*0.86,'rgba(180,55,140,0.65)']].forEach(([cx,col])=>{
      ctx.save(); ctx.strokeStyle=col; ctx.lineWidth=2.5; ctx.lineCap='round';
      for(let i=0;i<2;i++){
        const bx=cx+(i-0.5)*10;
        ctx.beginPath(); ctx.moveTo(bx,H-35);
        ctx.bezierCurveTo(bx-3,H-52,bx+3,H-60,bx+(i?5:-5),H-68-(i*3)); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx+(i?5:-5),H-68-(i*3),3,0,Math.PI*2); ctx.fillStyle=col; ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawEggs(ctx, W, H, eggs) {
    eggs.forEach((egg, i) => {
      const ea = this._eggAnim[i];
      if(!ea) return;
      ea.pulse += 0.04;
      const pulsScale = 1 + Math.sin(ea.pulse)*0.08;
      const progress = Math.min((Date.now()-egg.laidAt)/(egg.hatchAt-egg.laidAt), 1);
      // Egg color shifts from cream → warm as it gets close to hatching
      const r = Math.floor(200 + progress*40);
      const g = Math.floor(190 - progress*30);
      const b = Math.floor(140 - progress*60);
      ctx.save();
      ctx.translate(ea.x, ea.y);
      ctx.scale(pulsScale, pulsScale);
      // Egg shape
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI*2);
      ctx.fillStyle = `rgba(${r},${g},${b},0.92)`;
      ctx.shadowColor = `rgba(${r},${g},${b*0.5},0.6)`;
      ctx.shadowBlur = 6;
      ctx.fill();
      ctx.shadowBlur = 0;
      // Sheen
      ctx.beginPath(); ctx.ellipse(-2,-3,2.5,1.5,0.5,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,255,0.35)'; ctx.fill();
      // Progress crack lines when >80%
      if(progress > 0.8) {
        ctx.strokeStyle=`rgba(80,40,10,${(progress-0.8)*3})`;
        ctx.lineWidth=0.8;
        ctx.beginPath(); ctx.moveTo(-2,2); ctx.lineTo(1,-3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(2,0); ctx.lineTo(-1,3); ctx.stroke();
      }
      ctx.restore();
      // Hatch countdown text
      const remMs = Math.max(0, egg.hatchAt - Date.now());
      const remMin = Math.ceil(remMs/60000);
      ctx.save(); ctx.globalAlpha=0.55;
      ctx.fillStyle='#7dd8ff'; ctx.font='8px sans-serif'; ctx.textAlign='center';
      ctx.fillText(remMin>0?`${remMin}m`:'即将孵化', ea.x, ea.y+16);
      ctx.restore();
    });
  }

  _drawFry(ctx, W, H, fry) {
    if(!fry.length) return;
    fry.forEach((f, i) => {
      const fa = this._fryAnims[i]; if(!fa) return;
      const progress = Math.min((f.fedCount||0) / 5, 1);
      const sz = 4 + progress * 8;
      const gray = Math.floor(118 + progress * 62);
      const bodyCol = `rgb(${gray},${Math.min(255,gray+18)},${gray+8})`;
      const finCol  = `rgba(${gray-35},${gray-25},${gray-25},0.75)`;
      const dir = fa.facing;  // 1=right, -1=left
      const wob = fa.wobble;
      ctx.save();
      ctx.translate(fa.x, fa.y);
      ctx.scale(dir, 1);
      ctx.globalAlpha = 0.9;
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(-sz, wob*sz*0.4);
      ctx.bezierCurveTo(-sz*1.7, wob*sz*0.4-sz*0.5, -sz*1.9, wob*sz*0.4, -sz*1.7, wob*sz*0.4+sz*0.5);
      ctx.fillStyle = finCol; ctx.fill();
      // Body
      ctx.beginPath(); ctx.ellipse(0, 0, sz, sz*0.5, wob*0.18, 0, Math.PI*2);
      ctx.fillStyle = bodyCol; ctx.fill();
      // Dorsal nub
      ctx.beginPath(); ctx.ellipse(sz*0.1, -sz*0.5, sz*0.25, sz*0.18, -0.3, 0, Math.PI*2);
      ctx.fillStyle = finCol; ctx.fill();
      // Eye
      if(sz > 5){
        ctx.beginPath(); ctx.arc(sz*0.55, -sz*0.06, Math.max(1, sz*0.18), 0, Math.PI*2);
        ctx.fillStyle = '#111'; ctx.fill();
        ctx.beginPath(); ctx.arc(sz*0.58, -sz*0.10, Math.max(0.4, sz*0.07), 0, Math.PI*2);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      }
      ctx.restore();
      // Growth progress dots above fry (unscaled)
      ctx.save(); ctx.globalAlpha = 0.75;
      for(let j=0; j<5; j++){
        ctx.beginPath(); ctx.arc(fa.x+(j-2)*4, fa.y-sz-7, 1.6, 0, Math.PI*2);
        ctx.fillStyle = j < (f.fedCount||0) ? '#ffd43b' : 'rgba(255,255,255,0.15)';
        ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawParticles(ctx) {
    this._particles.forEach(p => {
      const t=p.life/p.maxLife;
      ctx.save(); ctx.globalAlpha=t*0.9;
      if(p.isHeart){
        ctx.font=`bold ${10+t*4}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillStyle='#ff6b9d'; ctx.shadowColor='rgba(255,80,140,0.6)'; ctx.shadowBlur=6;
        ctx.fillText('♥', p.x, p.y);
      } else {
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawOverlay(ctx, W, H, br) {
    const season = getCurrentSeason();
    const sc = SEASON_CONFIG[season];
    // Top info bar
    if(br.fishA || br.fishB) {
      ctx.save();
      ctx.fillStyle='rgba(0,0,0,0.50)'; ctx.fillRect(0,0,W,28);
      ctx.fillStyle='#a0e4ff'; ctx.font='bold 11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      const label = br.fishA && br.fishB
        ? `${FISH_TYPES[br.fishA.type]?.name||'?'} ♥ ${FISH_TYPES[br.fishB.type]?.name||'?'}`
        : (br.fishA?`${FISH_TYPES[br.fishA.type]?.name||'?'} 在等待伴侣...`:'繁育室空置');
      ctx.fillText(label, W/2, 14);
      ctx.restore();
    }
    // Season badge (top-right)
    {
      ctx.save();
      const bw=70, bh=18, bx=W-bw-6, by=6;
      ctx.fillStyle='rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.roundRect(bx,by,bw,bh,6); ctx.fill();
      ctx.fillStyle=sc.color; ctx.font='10px sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      const rateTxt=(1/sc.intervalMult)>1?`×${(1/sc.intervalMult).toFixed(1)}`:`×${(1/sc.intervalMult).toFixed(1)}`;
      ctx.fillText(`${sc.icon} ${sc.name}  ${rateTxt}`, bx+bw/2, by+bh/2);
      ctx.restore();
    }
    // Egg count badge
    if(br.eggs && br.eggs.length > 0) {
      ctx.save();
      ctx.fillStyle='rgba(0,0,0,0.50)';
      ctx.beginPath(); ctx.roundRect(W/2-44,H-28,88,22,8); ctx.fill();
      ctx.fillStyle='#7dd8ff'; ctx.font='11px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(`🥚 ${br.eggs.length} 枚鱼卵`, W/2, H-17);
      ctx.restore();
    }
    // Empty hint
    if(!br.fishA && !br.fishB) {
      ctx.save(); ctx.globalAlpha=0.35;
      ctx.fillStyle='#88d8ff'; ctx.font='12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('繁育室空置', W/2, H/2-10);
      ctx.fillStyle='#60b8e0'; ctx.font='10px sans-serif';
      ctx.fillText('点击菜单 🧬 送入鱼', W/2, H/2+12);
      ctx.restore();
    }
  }

  spawnHatchParticles(x, y) {
    for(let i=0;i<12;i++){
      const a=(i/12)*Math.PI*2;
      this._particles.push({x,y,vx:Math.cos(a)*(40+Math.random()*60),vy:Math.sin(a)*(40+Math.random()*60)-50,c:['#80d8ff','#4fc3f7','#b3e5fc','#a0e4ff'][i%4],r:2+Math.random()*2,life:0.8,maxLife:0.8});
    }
  }
}
