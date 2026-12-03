'use strict';
// AquaWorld — 鱼缸场景
/* ============================================
   TANK SCENE  (含被动收益计算)
   ============================================ */
function _drawTankDecorations(ctx, inv, W, H, t) {
  const plants=inv.deco_plant||0, stones=inv.deco_stone||0, corals=inv.deco_coral||0;
  if(!plants&&!stones&&!corals) return;
  ctx.save();
  for(let p=0;p<plants;p++){
    const bx=W*(0.12+p*0.28), by=H-12;
    const sway=Math.sin(t*0.9+p*1.4)*8;
    for(let s=0;s<3;s++){
      const sw=Math.sin(t*0.7+p+s)*6+sway;
      ctx.beginPath();
      ctx.moveTo(bx+s*8-8,by);
      ctx.bezierCurveTo(bx+s*8-8+sw*0.3,by-22,bx+s*8-4+sw*0.7,by-38,bx+s*8+sw,by-52-s*8);
      ctx.strokeStyle=`rgba(${60+s*20},${160+s*15},${60+s*10},0.75)`;
      ctx.lineWidth=3-s*0.5; ctx.lineCap='round'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bx+s*8+sw,by-52-s*8,5,3,Math.PI*0.3,0,Math.PI*2);
      ctx.fillStyle=`rgba(80,${170+s*12},70,0.65)`; ctx.fill();
    }
  }
  for(let s=0;s<stones;s++){
    const bx=W*(0.55+s*0.22), by=H-18;
    const g=ctx.createRadialGradient(bx-8,by-10,2,bx,by,30);
    g.addColorStop(0,'rgba(160,160,170,0.9)'); g.addColorStop(1,'rgba(70,75,85,0.8)');
    ctx.beginPath();
    ctx.moveTo(bx-22,by); ctx.bezierCurveTo(bx-26,by-14,bx-12,by-28,bx,by-26);
    ctx.bezierCurveTo(bx+14,by-24,bx+22,by-10,bx+20,by);
    ctx.closePath(); ctx.fillStyle=g; ctx.fill();
    ctx.strokeStyle='rgba(50,55,65,0.4)'; ctx.lineWidth=1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx-8,by-16,6,4,0.5,0,Math.PI*2);
    ctx.fillStyle='rgba(220,220,230,0.3)'; ctx.fill();
  }
  for(let c=0;c<corals;c++){
    const bx=W*(0.78+c*0.12), by=H-10;
    const drawBranch=(x,y,len,angle,depth)=>{
      if(depth<0||len<4) return;
      const sw=Math.sin(t*0.8+c+depth)*3;
      const ex=x+Math.sin(angle+sw*0.04)*len, ey=y-Math.cos(angle)*len;
      const hue=angle>0?16:340;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(ex,ey);
      ctx.strokeStyle=`hsla(${hue},75%,${50+depth*8}%,0.82)`;
      ctx.lineWidth=depth+1; ctx.lineCap='round'; ctx.stroke();
      if(depth===0){
        ctx.beginPath(); ctx.arc(ex,ey,3+Math.sin(t*1.5+c)*0.8,0,Math.PI*2);
        ctx.fillStyle=`hsla(${hue},85%,75%,0.9)`; ctx.fill();
      }
      drawBranch(ex,ey,len*0.7,angle-0.45,depth-1);
      drawBranch(ex,ey,len*0.65,angle+0.5,depth-1);
    };
    drawBranch(bx,by,22,0,3);
    drawBranch(bx-6,by,18,-0.3,2);
    drawBranch(bx+6,by,18,0.3,2);
  }
  ctx.restore();
}

class TankScene {
  constructor(canvas, gs) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.gs=gs; this.t=0;
    this.bubbles=[]; this.clickBubbles=[]; this.lastBubble=0;
    this._foodParticles=[]; this._coinParticles=[]; this._levelParticles=[];
    this._bindTankClick();
    this.rays = [
      {x:canvas.width*0.44, w:58, phase:0.5, alpha:0.15},  // main beam
      ...Array.from({length:5},(_,i)=>({
        x:(i+0.5)/5*canvas.width+(Math.random()-0.5)*38,
        w:12+Math.random()*20, phase:Math.random()*Math.PI*2, alpha:0.065+Math.random()*0.04,
      }))
    ];
  }

  _spawnBubble() {
    this.bubbles.push({ x:50+Math.random()*(this.canvas.width-100), y:this.canvas.height-10,
      r:2+Math.random()*4, vy:0.6+Math.random()*0.5, drift:0.6+Math.random()*1.2, alpha:0 });
  }

  _bindTankClick(){
    const c=this.canvas;
    const getPos=e=>{
      const r=c.getBoundingClientRect();
      const cx=e.touches?e.touches[0].clientX:e.clientX;
      const cy=e.touches?e.touches[0].clientY:e.clientY;
      return {x:(cx-r.left)*(c.width/r.width), y:(cy-r.top)*(c.height/r.height)};
    };
    const onTap=e=>{
      if(e.touches) e.preventDefault();
      const {x,y}=getPos(e);
      let hit=false;
      for(const f of this.gs.tankFish){
        const dx=f.x-x, dy=f.y-y;
        if(Math.sqrt(dx*dx+dy*dy)<55){
          if((f.tameness||0)>=60){
            // tame fish: wag/surface curious bubbles, gain tiny tameness
            f.tameness=Math.min(100,f.tameness+2);
            for(let i=0;i<3;i++) this.clickBubbles.push({
              x:f.x+(Math.random()-0.5)*16, y:f.y-8+(Math.random()-0.5)*8,
              r:1+Math.random()*1.8, vy:0.6+Math.random()*0.5,
              drift:(Math.random()-0.5)*1.2, alpha:0.7, life:1,
            });
            this._levelParticles.push({x:f.x+(Math.random()-0.5)*14, y:f.y-10, label:'♥', vy:-38-Math.random()*18, life:1.2, maxLife:1.2, isLabel:true, color:'#ff6b9d'});
          } else {
            // flee
            f.vx=(dx>0?1:-1)*f.def.speed*3.5; f.fleeTimer=1.6;
            f.targetFacing=f.vx>0?1:-1; f.flipT=0;
            // burst bubbles
            for(let i=0;i<5;i++) this.clickBubbles.push({
              x:f.x+(Math.random()-0.5)*20, y:f.y+(Math.random()-0.5)*10,
              r:1.5+Math.random()*2.5, vy:0.9+Math.random()*0.8,
              drift:(Math.random()-0.5)*2, alpha:0.9, life:1,
            });
          }
          hit=true; break;
        }
      }
    };
    c.addEventListener('click', onTap);
    c.addEventListener('touchstart', onTap, {passive:false});
  }

  update(dt) {
    this.t += dt;
    if (this.t - this.lastBubble > 0.8+Math.random()*1.4) { this.lastBubble=this.t; this._spawnBubble(); }
    this.bubbles = this.bubbles.filter(b=>b.y>-20);
    for (const b of this.bubbles) { b.y-=b.vy*dt*60; b.x+=Math.sin(this.t*b.drift)*0.35; b.alpha=Math.min(1,b.alpha+dt*1.5); }

    const W=this.canvas.width, H=this.canvas.height;
    const now=Date.now(), today=new Date().toDateString();
    if (this.gs.dailyDate!==today) { this.gs.dailyDate=today; this.gs.dailyIncome=0; }
    // Stamina recovery while in tank (1 point per 3 seconds real time)
    if((this.gs.stamina??100)<100){
      this.gs.stamina=Math.min(100,(this.gs.stamina??0)+dt*(1/3));
      UIManager._updateStaminaBar(this.gs);
    }

    for (const f of this.gs.tankFish) {
      // 成长
      f.age += dt;
      // 被动收益
      if (now >= f.nextIncome && this.gs.dailyIncome < PASSIVE_DAILY_CAP) {
        const rate=INCOME_RATES[f.def.rarity];
        const _inv=this.gs.inventory;
        const decoMult=1+(_inv.deco_plant||0)*0.08+(_inv.deco_stone||0)*0.12+(_inv.deco_coral||0)*0.18;
        const earn=Math.min(Math.ceil(rate.amount*decoMult), PASSIVE_DAILY_CAP-this.gs.dailyIncome);
        this.gs.coins += earn; this.gs.dailyIncome += earn;
        f.nextIncome = now + rate.interval*1000;
        AudioManager.sfxCoin();
        Game.notify(`+${earn}🪙 来自 ${f.def.name}`, 'info');
        this._coinParticles.push({x:f.x, y:f.y-30, label:`+${earn}🪙`, life:1.8, maxLife:1.8, vy:-28});
        UIManager.updateHUD();
      }
      // 逃跑计时
      if(f.fleeTimer>0){ f.fleeTimer-=dt; if(f.fleeTimer<=0){f.fleeTimer=0; f.vx=(Math.random()>0.5?1:-1)*f.def.speed*0.4;} }
      // 游动 — 平缓速度，小幅垂直飘动
      f.phase+=dt*0.5; f.y=f.baseY+Math.sin(f.phase*0.85+f.id*0.7)*12; f.x+=f.vx*dt*24;
      // Legendary fish sparkle trail
      if(f.def.rarity==='legendary'&&Math.random()<dt*8){
        const trailColors=['#ffd43b','#ffe8a0','#ffec70','#fff0b0'];
        const tc=trailColors[Math.floor(Math.random()*trailColors.length)];
        this._levelParticles.push({x:f.x+(Math.random()-0.5)*f.def.size.w*0.4, y:f.y+(Math.random()-0.5)*f.def.size.h*0.3, label:'✦', vy:-(6+Math.random()*10), life:0.65, maxLife:0.65, isLabel:true, color:tc});
      }
      const m=75;
      if (f.x<m&&f.vx<0) { f.vx=Math.abs(f.vx); f.targetFacing=1;  f.flipT=0; }
      if (f.x>W-m&&f.vx>0) { f.vx=-Math.abs(f.vx); f.targetFacing=-1; f.flipT=0; }
      if (!f.fleeTimer&&Math.random()<dt*0.25) { f.baseY+=(Math.random()-0.5)*28; f.baseY=Math.max(65,Math.min(H-85,f.baseY)); }
    }
    // click bubble update
    this.clickBubbles=this.clickBubbles.filter(b=>b.life>0);
    for(const b of this.clickBubbles){ b.y-=b.vy*dt*60; b.x+=b.drift; b.life-=dt*1.2; b.alpha=b.life*0.9; }
    // food particle update
    this._foodParticles=this._foodParticles.filter(p=>!p.eaten&&p.alpha>0);
    for(const p of this._foodParticles){
      p.y+=p.vy*dt*60; p.x+=Math.sin(p.sway+this.t*1.4)*0.4;
      if(p.y>H-55){ p.vy=Math.max(0,p.vy-0.02); }
      // fish attraction: closest hungry fish swims toward food
      for(const f of this.gs.tankFish){
        const dx=p.x-f.x, dy=p.y-f.y, dist=Math.sqrt(dx*dx+dy*dy);
        if(dist<30&&!p.eaten){
          // eat it
          p.eaten=true;
          f.tameness=Math.min(100,(f.tameness||0)+18);
          for(let i=0;i<4;i++) this.clickBubbles.push({
            x:p.x+(Math.random()-0.5)*14, y:p.y+(Math.random()-0.5)*8,
            r:1+Math.random()*2, vy:0.8+Math.random()*0.6,
            drift:(Math.random()-0.5)*1.5, alpha:0.8, life:1,
          });
        } else if(dist<140&&!p.eaten){
          // steer toward food
          const spd=f.def.speed*2.2;
          f.vx+=(dx/dist)*spd*dt*3; f.vy=(dy/dist)*spd*dt*3;
          f.targetFacing=dx>0?1:-1; f.fleeTimer=0;
        }
      }
    }
  }

  _spawnLevelUpBurst(x, y, level){
    const colors=['#ffe066','#80ffb0','#60d0ff','#ff80c0','#c0aaff'];
    for(let i=0;i<14;i++){
      const a=(i/14)*Math.PI*2;
      const spd=50+Math.random()*70;
      this._levelParticles.push({x,y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd-40,c:colors[i%colors.length],r:2+Math.random()*2.5,life:1.1,maxLife:1.1});
    }
    this._levelParticles.push({x,y,label:`Lv.${level}!`,vy:-52,life:1.6,maxLife:1.6,isLabel:true});
  }

  render(dt) {
    const ctx=this.ctx, W=this.canvas.width, H=this.canvas.height;
    this.update(dt);
    const bgSrc=ASSETS.backgrounds.tank_bg_1;
    if (imgReady(bgSrc)) { ctx.drawImage(_imgs[bgSrc],0,0,W,H); }
    else {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#062040'); g.addColorStop(0.3,'#1a6aa0'); g.addColorStop(0.72,'#1062a0'); g.addColorStop(1,'#082840');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // caustic ripples
      ctx.globalAlpha=0.028;
      for (let i=0;i<7;i++) for (let j=0;j<4;j++) {
        ctx.beginPath(); ctx.arc((i+0.5)*W/7+Math.sin(this.t*0.6+i+j)*18,(j+0.5)*H/4+Math.cos(this.t*0.4+i)*14,22+Math.sin(this.t+i*j)*8,0,Math.PI*2);
        ctx.strokeStyle='rgba(160,230,255,0.9)'; ctx.lineWidth=1; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // white sandy floor
      const sf=ctx.createLinearGradient(0,H-48,0,H);
      sf.addColorStop(0,'rgba(228,218,182,0.88)'); sf.addColorStop(0.5,'rgba(210,198,158,1)'); sf.addColorStop(1,'rgba(188,174,132,1)');
      ctx.fillStyle=sf; ctx.fillRect(0,H-48,W,48);
      ctx.save(); ctx.globalAlpha=0.18;
      for(let i=0;i<9;i++){const sx=W*(0.04+i*0.115),sy=H-32+Math.sin(i*1.9)*5; ctx.beginPath(); ctx.ellipse(sx,sy,19+i%3*7,2.2,0,0,Math.PI*2); ctx.strokeStyle='rgba(150,133,88,0.7)'; ctx.lineWidth=1; ctx.stroke();}
      ctx.restore();
    }
    for (const ray of this.rays) {
      const rx=ray.x+Math.sin(this.t*0.28+ray.phase)*18;
      const rg=ctx.createLinearGradient(rx,0,rx+ray.w*0.4,H);
      rg.addColorStop(0,`rgba(205,238,255,${ray.alpha+Math.sin(this.t*0.5+ray.phase)*0.018})`);
      rg.addColorStop(1,'rgba(160,220,255,0)');
      ctx.fillStyle=rg; ctx.beginPath(); ctx.moveTo(rx-ray.w/2,0); ctx.lineTo(rx+ray.w/2,0);
      ctx.lineTo(rx+ray.w*1.6,H); ctx.lineTo(rx-ray.w*0.4,H); ctx.fill();
    }
    _drawTankDecorations(ctx, this.gs.inventory, W, H, this.t);
    // Animated water surface shimmer
    ctx.save(); ctx.globalAlpha=0.18;
    for(let i=0;i<3;i++){
      const wy=10+i*7+Math.sin(this.t*0.7+i*1.1)*3;
      ctx.beginPath(); ctx.moveTo(0,wy);
      for(let x=0;x<=W;x+=12) ctx.lineTo(x, wy+Math.sin(x*0.055+this.t*1.2+i)*3.5);
      ctx.strokeStyle=`rgba(200,240,255,${0.45-i*0.12})`; ctx.lineWidth=1.2+i*0.4; ctx.stroke();
    }
    ctx.restore();
    // Gene-based outer halo (only fish with glow gene, ~5% chance)
    for(const f of this.gs.tankFish){ _drawGlowHalo(ctx, f, this.t); }
    for (const f of this.gs.tankFish) { drawFish(ctx,f,dt); }
    for (const b of this.bubbles) {
      ctx.globalAlpha=b.alpha*0.65;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.strokeStyle='rgba(180,230,255,0.8)'; ctx.lineWidth=0.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x-b.r*0.3,b.y-b.r*0.3,b.r*0.22,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.fill();
      ctx.globalAlpha=1;
    }
    for(const b of this.clickBubbles){
      ctx.globalAlpha=b.alpha*0.75;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.strokeStyle='rgba(180,240,255,0.9)'; ctx.lineWidth=0.7; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x-b.r*0.3,b.y-b.r*0.35,b.r*0.2,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.6)'; ctx.fill();
      ctx.globalAlpha=1;
    }
    // Draw food pellets
    for(const p of this._foodParticles){
      if(p.eaten) continue;
      ctx.save(); ctx.globalAlpha=p.alpha*0.92;
      ctx.beginPath(); ctx.ellipse(p.x,p.y,3.5,2.2,0,0,Math.PI*2);
      ctx.fillStyle='#c8860a'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x-0.8,p.y-0.7,1.1,0.7,0,0,Math.PI*2);
      ctx.fillStyle='rgba(255,220,120,0.7)'; ctx.fill();
      ctx.restore();
    }
    // Floating coin income particles
    this._coinParticles=this._coinParticles.filter(p=>p.life>0);
    for(const p of this._coinParticles){
      p.y+=p.vy*dt; p.vy*=0.92; p.life-=dt;
      const alpha=Math.min(1, p.life/p.maxLife * 2);
      ctx.save(); ctx.globalAlpha=alpha*0.88;
      ctx.font='bold 12px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillStyle='#ffd43b'; ctx.shadowColor='rgba(255,210,50,0.6)'; ctx.shadowBlur=6;
      ctx.fillText(p.label, p.x, p.y);
      ctx.restore();
    }
    // Level-up burst particles
    this._levelParticles=this._levelParticles.filter(p=>p.life>0);
    for(const p of this._levelParticles){
      p.y+=p.vy*dt; p.life-=dt;
      const t=p.life/p.maxLife;
      if(p.isLabel){
        ctx.save(); ctx.globalAlpha=Math.min(1,t*3)*0.95;
        const lc=p.color||'#ffe066';
        ctx.font='bold 13px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillStyle=lc; ctx.shadowColor=lc; ctx.shadowBlur=8;
        ctx.fillText(p.label, p.x, p.y);
        ctx.restore();
      } else {
        p.x+=p.vx*dt; p.vx*=0.94; p.vy+=60*dt;
        ctx.save(); ctx.globalAlpha=t*0.9;
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r*(0.5+t*0.5),0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.shadowColor=p.c; ctx.shadowBlur=5; ctx.fill();
        ctx.restore();
      }
    }
    if (imgReady(ASSETS.backgrounds.tank_overlay_1)) ctx.drawImage(_imgs[ASSETS.backgrounds.tank_overlay_1],0,0,W,H);
    const gr=ctx.createLinearGradient(0,0,W,0);
    gr.addColorStop(0,'rgba(255,255,255,0.05)'); gr.addColorStop(0.08,'rgba(255,255,255,0)');
    gr.addColorStop(0.92,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(255,255,255,0.05)');
    ctx.fillStyle=gr; ctx.fillRect(0,0,W,H);
    // Seasonal ambient particles (winter snow / autumn leaves at glass surface)
    const season=getCurrentSeason();
    if(season==='winter'){
      ctx.save(); ctx.globalAlpha=0.22;
      for(let i=0;i<18;i++){
        const sx=((i*113+this.t*18*(1+i%3*0.3))%W);
        const sy=((i*71+this.t*22*(1+i%2*0.2))%(H*0.92));
        ctx.beginPath(); ctx.arc(sx,sy,0.9+Math.sin(this.t*1.2+i)*0.5,0,Math.PI*2);
        ctx.fillStyle='rgba(220,240,255,0.9)'; ctx.fill();
      }
      ctx.restore();
    } else if(season==='autumn'){
      ctx.save(); ctx.globalAlpha=0.18;
      const leafCols=['rgba(210,80,30,0.85)','rgba(230,140,20,0.85)','rgba(190,60,20,0.85)','rgba(220,120,30,0.85)'];
      for(let i=0;i<8;i++){
        const lx=((i*137+this.t*14*(0.8+i%3*0.2))%W);
        const ly=((i*83+this.t*16*(0.9+i%2*0.3))%(H*0.88));
        const rot=this.t*1.4+i*0.9;
        ctx.save(); ctx.translate(lx,ly); ctx.rotate(rot);
        ctx.beginPath(); ctx.ellipse(0,0,5,3,0,0,Math.PI*2);
        ctx.fillStyle=leafCols[i%leafCols.length]; ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // Time-of-day ambient lighting
    _drawTimeOverlay(ctx, W, H, this.t);
    _checkTimeTransition();
  }
}
