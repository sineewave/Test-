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

const TANK_FOOD_RADIUS = 140;   // fish notice pellets within this distance
const TANK_EAT_RADIUS  = 30;
const TANK_CHASE_MULT  = 1.5;   // max chase speed = 1.5 × cruise
const PELLET_REST_S    = 5;     // seconds a pellet lies on the sand…
const PELLET_FADE_S    = 3;     // …then fades out (gone ≤ 8s after landing)
const TANK_SAND_H      = 48;

class TankScene {
  constructor(canvas, gs) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.gs=gs; this.t=0;
    this.bubbles=[]; this.clickBubbles=[]; this.lastBubble=0;
    this._foodParticles=[]; this._coinParticles=[]; this._levelParticles=[];
    this._lastStaminaShown=null;
    // Light rays stored as fractions of W so they survive resizes.
    this.rays = [
      {xf:0.44, w:58, phase:0.5, alpha:0.15},  // main beam
      ...Array.from({length:5},(_,i)=>({
        xf:(i+0.5)/5+(Math.random()-0.5)*0.054,
        w:12+Math.random()*20, phase:Math.random()*Math.PI*2, alpha:0.065+Math.random()*0.04,
      }))
    ];
    this._bindTankClick();
    this._onResize=()=>this._clampToBounds();
    canvas.addEventListener('viewportresize', this._onResize);
    this._clampToBounds();
  }

  get W(){ return viewSize(this.canvas).W; }
  get H(){ return viewSize(this.canvas).H; }

  /** Kept for UIManager.toggleObsMode (it calls Game.tank._resizeCanvas?.()). */
  _resizeCanvas(){ Viewport.fit(this.canvas); this._clampToBounds(); }

  destroy(){
    const c=this.canvas;
    c.removeEventListener('click', this._onTap);
    c.removeEventListener('touchstart', this._onTap, {passive:false});
    c.removeEventListener('viewportresize', this._onResize);
    this.active=false; this._destroyed=true;
  }

  _fishBounds(){
    const W=this.W, H=this.H;
    const m=Math.min(75, W*0.16);
    const minY=Math.min(65, H*0.15);
    return { m, minX:m*0.5, maxX:W-m*0.5, minY, maxY:Math.max(minY+1, H-85) };
  }

  /** Fish are constructed with coordinates for the old fixed 700×420 tank; map each
   *  newly seen fish proportionally into the current tank once. */
  _placeNewFish(){
    if(!this._placed) this._placed=new WeakSet();
    if(!this.canvas.vpMeasured) return; // not laid out yet — wait for a real size
    const W=this.W, H=this.H;
    for(const f of this.gs.tankFish||[]){
      if(this._placed.has(f)) continue;
      this._placed.add(f);
      if(isFinite(f.x)&&f.x>=0&&f.x<=700) f.x=f.x/700*W;
      if(isFinite(f.baseY)&&f.baseY>=0&&f.baseY<=420){ const k=H/420; f.baseY*=k; f.y*=k; }
    }
  }

  /** Pull fish, bubbles and pellets back inside the (possibly resized) tank. */
  _clampToBounds(){
    this._placeNewFish();
    const W=this.W, H=this.H, b=this._fishBounds();
    for(const f of this.gs.tankFish||[]){
      if(!(f.x>=b.minX&&f.x<=b.maxX)) f.x=Math.max(b.m, Math.min(W-b.m, isFinite(f.x)?f.x:W/2));
      if(!(f.baseY>=b.minY&&f.baseY<=H-30)) f.baseY=Math.max(b.minY, Math.min(b.maxY, isFinite(f.baseY)?f.baseY:H/2));
      f.y=Math.max(10, Math.min(H-20, f.y));
    }
    for(const arr of [this.bubbles,this.clickBubbles]) for(const bb of arr){ bb.x=Math.max(4,Math.min(W-4,bb.x)); if(bb.y>H) bb.y=H-10; }
    for(const p of this._foodParticles){
      p.x=Math.max(8,Math.min(W-8,p.x));
      if(p.restT!=null) p.y=this._pelletRestY(p); else p.y=Math.min(p.y,this._pelletRestY(p));
    }
  }

  _pelletRestY(p){ return this.H-TANK_SAND_H*0.72+(p.restJitter||0); }

  _spawnBubble() {
    const W=this.W, H=this.H, pad=Math.min(50,W*0.1);
    this.bubbles.push({ x:pad+Math.random()*(W-pad*2), y:H-10,
      r:2+Math.random()*4, vy:0.6+Math.random()*0.5, drift:0.6+Math.random()*1.2, alpha:0 });
  }

  _bindTankClick(){
    const c=this.canvas;
    this._onTap=e=>{
      // B3: the canvas is shared by every scene — only react while the tank is showing.
      if(this._destroyed||typeof Game==='undefined'||Game.scene!=='tank'||Game.tank!==this) return;
      if(e.touches) e.preventDefault();
      const pt=eventPoint(e), {x,y}=Viewport.toLogical(c, pt.clientX, pt.clientY);
      const f=this._pickFish(x,y);
      if(!f) return;
      const dx=f.x-x;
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
        this._setFacing(f, f.vx>0?1:-1);
        // burst bubbles
        for(let i=0;i<5;i++) this.clickBubbles.push({
          x:f.x+(Math.random()-0.5)*20, y:f.y+(Math.random()-0.5)*10,
          r:1.5+Math.random()*2.5, vy:0.9+Math.random()*0.8,
          drift:(Math.random()-0.5)*2, alpha:0.9, life:1,
        });
      }
    };
    c.addEventListener('click', this._onTap);
    c.addEventListener('touchstart', this._onTap, {passive:false});
  }

  /** Nearest fish whose drawn body (scaled by growth) is within reach of the tap. */
  _pickFish(x, y){
    let best=null, bestD=Infinity;
    for(const f of this.gs.tankFish){
      const bs=f.birthScale||0.6, gsc=bs+(1-bs)*Math.min((f.age||0)/7200,1);
      const radius=Math.max(24, Math.max(f.def.size.w, f.def.size.h)*0.5*gsc+10);
      const d=Math.hypot(f.x-x, f.y-y);
      if(d<=radius && d<bestD){ best=f; bestD=d; }
    }
    return best;
  }

  /** Turn with the squash-flip animation (never snap). */
  _setFacing(f, dir){
    if(f.targetFacing!==dir){ f.targetFacing=dir; f.flipT=0; }
  }

  update(dt) {
    this.t += dt;
    const W=this.W, H=this.H;
    if (this.t - this.lastBubble > 0.8+Math.random()*1.4) { this.lastBubble=this.t; this._spawnBubble(); }
    this.bubbles = this.bubbles.filter(b=>b.y>-20);
    for (const b of this.bubbles) { b.y-=b.vy*dt*60; b.x+=Math.sin(this.t*b.drift)*0.35; b.alpha=Math.min(1,b.alpha+dt*1.5); }

    const now=Date.now(), today=new Date().toDateString();
    if (this.gs.dailyDate!==today) { this.gs.dailyDate=today; this.gs.dailyIncome=0; }
    // Stamina recovery while in tank (1 point per 3 seconds real time)
    if((this.gs.stamina??100)<100){
      this.gs.stamina=Math.min(100,(this.gs.stamina??0)+dt*(1/3));
    }
    // B8: only touch the DOM when the displayed (rounded) value changes.
    const stamShown=Math.round(this.gs.stamina??100);
    if(stamShown!==this._lastStaminaShown){ this._lastStaminaShown=stamShown; UIManager._updateStaminaBar(this.gs); }

    // Pellets pushed by Game.feedFish carry x computed from canvas.width (the DPR-scaled
    // backing store), so re-place new ones across the logical width.
    for(const p of this._foodParticles){
      if(p._tank) continue;
      p._tank=true; p.x=W*(0.2+Math.random()*0.6); p.y=Math.min(p.y||0, 0);
      p.age=0; p.restT=null; p.restJitter=(Math.random()-0.5)*8; p.alpha=p.alpha??1;
    }
    this._foodParticles=this._foodParticles.filter(p=>!p.eaten&&p.alpha>0);

    this._placeNewFish();
    const bnd=this._fishBounds();
    let payout=0;
    for (const f of this.gs.tankFish) {
      // 成长
      f.age += dt;
      // 被动收益 — summed; one toast per tick (B8)
      if (now >= f.nextIncome && this.gs.dailyIncome < PASSIVE_DAILY_CAP) {
        const rate=INCOME_RATES[f.def.rarity];
        const _inv=this.gs.inventory;
        const decoMult=1+(_inv.deco_plant||0)*0.08+(_inv.deco_stone||0)*0.12+(_inv.deco_coral||0)*0.18;
        const earn=Math.min(Math.ceil(rate.amount*decoMult), PASSIVE_DAILY_CAP-this.gs.dailyIncome);
        this.gs.coins += earn; this.gs.dailyIncome += earn; payout += earn;
        f.nextIncome = now + rate.interval*1000;
        this._coinParticles.push({x:f.x, y:f.y-30, label:`+${earn}🪙`, life:1.8, maxLife:1.8, vy:-28});
      }
      const cruise=f.def.speed*0.4;
      // 逃跑计时
      if(f.fleeTimer>0){ f.fleeTimer-=dt; if(f.fleeTimer<=0){f.fleeTimer=0; f.vx=(Math.random()>0.5?1:-1)*cruise; this._setFacing(f, f.vx>0?1:-1);} }

      // B1: chase the nearest pellet — capped speed, steer depth (baseY) as well as x.
      let target=null, td=Infinity;
      if(!f.fleeTimer){
        for(const p of this._foodParticles){
          if(p.eaten) continue;
          const d=Math.hypot(p.x-f.x, p.y-f.y);
          if(d<TANK_FOOD_RADIUS && d<td){ target=p; td=d; }
        }
      }
      if(target){
        const dx=target.x-f.x, maxV=cruise*TANK_CHASE_MULT;
        const dir=Math.abs(dx)>6 ? (dx>0?1:-1) : (f.vx>=0?1:-1);
        f.vx+=dir*cruise*dt*4;
        f.vx=Math.max(-maxV, Math.min(maxV, f.vx));
        if(Math.abs(dx)>6) this._setFacing(f, dir);
        const ty=Math.max(bnd.minY*0.6, Math.min(H-TANK_SAND_H+4, target.y));
        f.baseY+=(ty-f.baseY)*Math.min(1, dt*2.5);
        f._chasing=true;
      } else if(!f.fleeTimer){
        // ease back to cruise speed, keeping direction
        const sp=Math.abs(f.vx), dir=f.vx!==0?Math.sign(f.vx):(f.targetFacing||1);
        const ns=sp+(cruise-sp)*Math.min(1, dt*1.5);
        f.vx=dir*(Math.abs(ns-cruise)<0.002?cruise:ns);
        if(f._chasing){ // drift back into the normal swim band
          if(f.baseY>bnd.maxY) f.baseY+=(bnd.maxY-f.baseY)*Math.min(1,dt*0.8);
          else if(f.baseY<bnd.minY) f.baseY+=(bnd.minY-f.baseY)*Math.min(1,dt*0.8);
          if(f.baseY>=bnd.minY-1&&f.baseY<=bnd.maxY+1) f._chasing=false;
        }
      }

      // 游动 — 平缓速度，小幅垂直飘动
      f.phase+=dt*0.5; f.y=f.baseY+Math.sin(f.phase*0.85+f.id*0.7)*12; f.x+=f.vx*dt*24;
      // Legendary fish sparkle trail
      if(f.def.rarity==='legendary'&&Math.random()<dt*8){
        const trailColors=['#ffd43b','#ffe8a0','#ffec70','#fff0b0'];
        const tc=trailColors[Math.floor(Math.random()*trailColors.length)];
        this._levelParticles.push({x:f.x+(Math.random()-0.5)*f.def.size.w*0.4, y:f.y+(Math.random()-0.5)*f.def.size.h*0.3, label:'✦', vy:-(6+Math.random()*10), life:0.65, maxLife:0.65, isLabel:true, color:tc});
      }
      const m=bnd.m;
      if (f.x<m&&f.vx<0) { f.vx=Math.abs(f.vx); this._setFacing(f,1); }
      if (f.x>W-m&&f.vx>0) { f.vx=-Math.abs(f.vx); this._setFacing(f,-1); }
      // fish created elsewhere at 700px-era coordinates, or after a shrink
      if (f.x<bnd.minX-20||f.x>bnd.maxX+20) f.x=Math.max(m, Math.min(W-m, f.x));
      if (!f.fleeTimer&&!target&&!f._chasing&&Math.random()<dt*0.25) { f.baseY+=(Math.random()-0.5)*28; f.baseY=Math.max(bnd.minY,Math.min(bnd.maxY,f.baseY)); }
    }
    if(payout>0){
      AudioManager.sfxCoin();
      Game.notify(`🐟 鱼缸收益 +${payout}🪙`, 'info');
      UIManager.updateHUD();
    }
    // click bubble update
    this.clickBubbles=this.clickBubbles.filter(b=>b.life>0);
    for(const b of this.clickBubbles){ b.y-=b.vy*dt*60; b.x+=b.drift; b.life-=dt*1.2; b.alpha=b.life*0.9; }
    // food pellets: sink → rest on the sand → fade out
    for(const p of this._foodParticles){
      p.age=(p.age||0)+dt;
      const restY=this._pelletRestY(p);
      if(p.restT==null){
        p.y+=p.vy*dt*60; p.x+=Math.sin(p.sway+this.t*1.4)*0.4;
        if(p.y>H-TANK_SAND_H-20) p.vy=Math.max(0.35,p.vy-0.02);
        if(p.y>=restY){ p.y=restY; p.vy=0; p.restT=0; }
      } else {
        p.restT+=dt;
        if(p.restT>PELLET_REST_S) p.alpha=Math.max(0, 1-(p.restT-PELLET_REST_S)/PELLET_FADE_S);
      }
      if(p.age>40) p.alpha=Math.max(0,p.alpha-dt); // safety net
      p.x=Math.max(8,Math.min(W-8,p.x));
      if(p.eaten) continue;
      for(const f of this.gs.tankFish){
        if(Math.hypot(p.x-f.x, p.y-f.y)<TANK_EAT_RADIUS){
          // eat it
          p.eaten=true;
          f.tameness=Math.min(100,(f.tameness||0)+18);
          for(let i=0;i<4;i++) this.clickBubbles.push({
            x:p.x+(Math.random()-0.5)*14, y:p.y+(Math.random()-0.5)*8,
            r:1+Math.random()*2, vy:0.8+Math.random()*0.6,
            drift:(Math.random()-0.5)*1.5, alpha:0.8, life:1,
          });
          break;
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
    const ctx=this.ctx, W=this.W, H=this.H;
    this.update(dt);
    const bgSrc=ASSETS.backgrounds.tank_bg_1;
    if (imgReady(bgSrc)) { drawImageCover(ctx,_imgs[bgSrc],W,H); }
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
      const rx=ray.xf*W+Math.sin(this.t*0.28+ray.phase)*18;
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
      drawGlow(ctx, p.x, p.y, 16, 'rgba(255,210,50,1)', 0.35);
      ctx.fillStyle='#ffd43b';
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
        drawGlow(ctx, p.x, p.y, 14, lc, 0.45);
        ctx.fillStyle=lc;
        ctx.fillText(p.label, p.x, p.y);
        ctx.restore();
      } else {
        p.x+=p.vx*dt; p.vx*=0.94; p.vy+=60*dt;
        ctx.save(); ctx.globalAlpha=t*0.9;
        const pr=p.r*(0.5+t*0.5);
        drawGlow(ctx, p.x, p.y, pr+6, p.c, 0.6);
        ctx.beginPath(); ctx.arc(p.x,p.y,pr,0,Math.PI*2);
        ctx.fillStyle=p.c; ctx.fill();
        ctx.restore();
      }
    }
    if (imgReady(ASSETS.backgrounds.tank_overlay_1)) drawImageCover(ctx,_imgs[ASSETS.backgrounds.tank_overlay_1],W,H);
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
