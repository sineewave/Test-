'use strict';
// AquaWorld — 钓鱼场景
/* ============================================
   FISHING SCENE
   ============================================ */
const _FISHING_BASKET_CAP = 8;

class FishingScene {
  constructor(canvas, gs) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.gs=gs; this.t=0; this._active=false;
    this.charging=false; this.chargeStart=0; this.chargeX=this.W/2;
    this.bubbles=[]; this.wildFish=[]; this.lastSpawn=0; this.particles=[];
    // seabed pebbles: x as a fraction of W, y as px above the floor
    this.seabed=Array.from({length:22},()=>({
      xf:Math.random(), dy:18+Math.random()*28,
      r:1.5+Math.random()*4, c:['#a8dadc','#457b9d','#e76f51','#95d5b2','#c77dff'][Math.floor(Math.random()*5)],
    }));
    this._bindInput();
    this._onResize=()=>this._clampToBounds();
    canvas.addEventListener('viewportresize', this._onResize);
  }

  get W(){ return viewSize(this.canvas).W; }
  get H(){ return viewSize(this.canvas).H; }

  // Leaving the scene (Game.switchScene sets active=false) cancels any charge in progress.
  get active(){ return this._active; }
  set active(v){ this._active=!!v; if(!v) this.charging=false; }

  _isLive(){ return this._active && !this._destroyed && typeof Game!=='undefined' && Game.scene==='fishing' && Game.fishing===this; }

  destroy(){
    const c=this.canvas;
    for(const [type,fn,opt] of this._listeners||[]) c.removeEventListener(type, fn, opt);
    this._listeners=[];
    c.removeEventListener('viewportresize', this._onResize);
    this.charging=false; this._active=false; this._destroyed=true;
  }

  _clampToBounds(){
    const W=this.W, H=this.H;
    this.chargeX=Math.max(0, Math.min(W, this.chargeX));
    const top=Math.max(50, H*0.12), bot=Math.max(top+10, H-110);
    for(const f of this.wildFish){ f.baseY=Math.max(top, Math.min(bot, f.baseY)); }
    for(const b of this.bubbles){ b.x=Math.max(b.r, Math.min(W-b.r, b.x)); b.y=Math.min(b.y, H-20); }
  }

  /** Space left in the basket after the casts already in flight land. */
  _basketSpaceLeft(){
    const pending=this.bubbles.filter(b=>!b.caught||!b.caught.def.stackable).length;
    return _FISHING_BASKET_CAP-this.gs.basket.length-pending;
  }

  /** Can a new cast start? Shows the reason when it can't. */
  _canCast(){
    if((this.gs.stamina??100)<=0){
      Game.notify('体力耗尽！回鱼缸休息一下再来 😴','warning'); return false;
    }
    if(this._basketSpaceLeft()<=0){
      Game.notify('鱼篮已满，先去整理鱼篮','warning'); return false;
    }
    return true;
  }

  _bindInput() {
    const c=this.canvas;
    const getX=e=>{ const p=eventPoint(e); return Viewport.toLogical(c, p.clientX, p.clientY).x; };
    const press=e=>{
      const conf=this.bubbles.find(b=>b.needsConfirm); if(conf){this._confirmCatch(conf);return;}
      if(!this._canCast()) { this.charging=false; return; }
      this.charging=true; this.chargeStart=Date.now(); this.chargeX=getX(e);
    };
    const onMouseDown=e=>{ if(!this._isLive())return; press(e); };
    const onMouseMove=e=>{ if(this.charging&&this._isLive()) this.chargeX=getX(e); };
    const onMouseUp  =e=>{ if(this.charging&&this._isLive()) this._launch(); else this.charging=false; };
    const onTouchStart=e=>{ if(!this._isLive())return; e.preventDefault(); press(e); };
    const onTouchMove =e=>{ if(this.charging&&this._isLive()){e.preventDefault(); this.chargeX=getX(e);} };
    const onTouchEnd  =e=>{ if(this.charging&&this._isLive()){e.preventDefault(); this._launch();} else this.charging=false; };
    // An interrupted touch (system gesture, alert, etc.) cancels the charge without casting.
    const onTouchCancel=()=>{ this.charging=false; };
    const np={passive:false};
    this._listeners=[
      ['mousedown',onMouseDown,undefined], ['mousemove',onMouseMove,undefined],
      ['mouseup',onMouseUp,undefined], ['mouseleave',onMouseUp,undefined],
      ['touchstart',onTouchStart,np], ['touchmove',onTouchMove,np],
      ['touchend',onTouchEnd,np], ['touchcancel',onTouchCancel,undefined],
    ];
    for(const [type,fn,opt] of this._listeners) c.addEventListener(type, fn, opt);
  }

  _launch() {
    this.charging=false;
    if(!this._canCast()) return; // stamina / basket re-checked at release: no cost if refused
    const s=Math.min((Date.now()-this.chargeStart)/1000,3);
    const drainMult = TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain;
    const cost = Math.round(8 * drainMult);
    this.gs.stamina=Math.max(0,(this.gs.stamina??100)-cost);
    this.bubbles.push({ x:this.chargeX, y:this.H-48, r:18+s*22, vy:-(210+(1-s/3)*90), life:0, maxLife:3.5, caught:null });
    AudioManager.sfxLaunch(s/3);
    UIManager._updateStaminaBar(this.gs);
    if((this.gs.stamina??100)<=20 && (this.gs.stamina??100)>0){
      Game.notify(`体力不足了，快回去休息 🥱 (当前时段 ${drainMult>1?'消耗×'+drainMult.toFixed(1):''})`, 'info');
    }
  }

  _spawnWild() {
    const zone=FISHING_ZONES.find(z=>z.id===(this.gs.currentZone||'river'))||FISHING_ZONES[0];
    const eligible=zone.fishPool.length
      ? zone.fishPool.map(id=>FISH_TYPES[id]).filter(f=>f&&f.catchable)
      : Object.values(FISH_TYPES).filter(f=>f.catchable);
    // Rare rod boosts rare fish catchRate
    const rareBoost=1+(this.gs.inventory?.rare_rod||0)*0.2;
    const wt=WEATHER_TYPES[getCurrentWeather()]||WEATHER_TYPES.sunny;
    const ro={common:0,uncommon:1,rare:2,legendary:3};
    const pool=eligible.map(f=>({...f, catchRate:f.catchRate*(f.rarity==='rare'||f.rarity==='legendary'?rareBoost:1)}));
    const total=pool.reduce((s,f)=>s+(f.catchRate*(ro[f.rarity]>=2?wt.rareMult:wt.commonMult)),0);
    let r=Math.random()*total, def=pool[0];
    for(const f of pool){ r-=f.catchRate*(ro[f.rarity]>=2?wt.rareMult:wt.commonMult); if(r<=0){def=f;break;} }
    // Rare fish pass through only ~25% of the time to keep them genuinely rare in the scene
    if((def.rarity==='rare'||def.rarity==='legendary') && Math.random()>0.25){
      const commons=pool.filter(f=>f.rarity==='common');
      if(commons.length) def=commons[Math.floor(Math.random()*commons.length)];
    }
    const fromRight=Math.random()>0.5, f=new Fish(def.id,'wild');
    const W=this.W, H=this.H, top=Math.max(50, H*0.12), bot=Math.max(top+10, H-110);
    f.x=fromRight?W+60:-60; f.y=top+Math.random()*(bot-top);
    f.baseY=f.y; f.vx=(fromRight?-1:1)*def.speed*1.3; f.facing=fromRight?-1:1; f.targetFacing=f.facing;
    f.birthScale=Math.random()<0.03?0.8+Math.random()*0.2:0.35+Math.random()*0.30;
    f.age=0;
    this.wildFish.push(f);
  }

  _confirmCatch(b) {
    if(!b||!b.needsConfirm) return;
    b.needsConfirm=false; b.vy=-170;
    this._catchParticles(b.x, b.y, b.caught.def.body);
  }

  _catchParticles(x,y,color) {
    for(let i=0;i<14;i++){const a=(i/14)*Math.PI*2; this.particles.push({x,y,vx:Math.cos(a)*(55+Math.random()*90),vy:Math.sin(a)*(55+Math.random()*90)-70,c:color,r:2+Math.random()*2.5,life:0.5+Math.random()*0.4,maxLife:1,alpha:1});}
  }

  _onCatch(bubble) {
    const fish=bubble.caught;
    this.wildFish=this.wildFish.filter(f=>f!==fish);
    if(fish.def.stackable){
      if(!this.gs.stacks) this.gs.stacks={};
      this.gs.stacks[fish.type]=(this.gs.stacks[fish.type]||0)+1;
      this.gs.stats.caught++;
      this.gs.addCollection(fish.type, fish.colorVariant||'normal');
      Game._earnScore(fish.def.rarity);
      Game._checkBountyProgress(fish);
      AudioManager.sfxCatch();
      const cnt=this.gs.stacks[fish.type];
      Game.notify(`捕获了 ${fish.def.name} ×${cnt}`,'success');
    } else if(this.gs.basket.length<8){
      fish.scene='basket'; fish.age=0;
      this.gs.basket.push(fish);
      const isNewSpecies=!this.gs.collection[fish.type];
      const pearlReward=this.gs.addCollection(fish.type, fish.colorVariant||'normal');
      if(pearlReward>0){ this.gs.pearls=(this.gs.pearls||0)+pearlReward; Game.notify(`✨ 图鉴完成！+${pearlReward}🐚`,'achievement'); }
      this.gs.stats.caught++;
      const unlocked=this.gs.checkAchievements();
      AudioManager.sfxCatch();
      Game._earnScore(fish.def.rarity);
      Game._checkBountyProgress(fish);
      const isRare=fish.def.rarity==='rare'||fish.def.rarity==='legendary';
      const isSpecialVariant=fish.colorVariant&&fish.colorVariant!=='normal'&&fish.colorVariant!=='stripe'&&fish.colorVariant!=='spot';
      const variantLabels={albino:'⬜ 白化个体！',melanistic:'⬛ 黑化个体！',gradient:'🌈 渐变花纹！',sparkle:'✨ 闪光花纹！',iridescent:'💎 虹彩花纹！',skeleton:'💀 透骨花纹！'};
      const variantLabel=isSpecialVariant?variantLabels[fish.colorVariant]||'🎉 特殊花纹！':null;
      if(isRare||isSpecialVariant) setTimeout(()=>Game.showRareCatch(fish, variantLabel&&!isRare?variantLabel:null),150);
      else if(isNewSpecies) setTimeout(()=>Game.showRareCatch(fish,'🔍 首次发现！'),120);
      else Game.notify(`捕获了 ${fish.def.name}！`,'success');
      unlocked.forEach((a,i)=>setTimeout(()=>Game.notify(`🏆 成就：${a}`,'achievement'),600+i*400));
    } else { Game.notify('鱼篮已满！','warning'); }
    UIManager.updateHUD();
  }

  update(dt) {
    this.t+=dt;
    const _z=FISHING_ZONES.find(z=>z.id===(this.gs.currentZone||'river'))||FISHING_ZONES[0];
    const _bait=1-Math.min(this.gs.inventory?.lucky_bait||0,3)*0.15;
    if(this.t-this.lastSpawn>(2.2+Math.random()*2.8)/_z.spawnFactor*_bait&&this.wildFish.length<6){this.lastSpawn=this.t; this._spawnWild();}
    const W=this.W;
    this.wildFish=this.wildFish.filter(f=>f.captured||(f.x>-160&&f.x<W+160));
    for(const f of this.wildFish){if(f.captured)continue; f.phase+=dt; f.y=f.baseY+Math.sin(f.phase*1.1+f.id)*14; f.x+=f.vx*dt*60;}
    const done=[];
    for(const b of this.bubbles){
      b.life+=dt;
      if(b.caught){
        if(b.needsConfirm){
          b.escapeTimer-=dt; b.vy=Math.max(b.vy*0.88,-18);
          b.y+=b.vy*dt;
          if(b.escapeTimer<=0){
            const ef=b.caught;
            ef.captured=false; ef.vx=(Math.random()>0.5?1:-1)*ef.def.speed*2.8; ef.fleeTimer=1.8;
            // B7: face the escape direction (squash-turn, never swim backwards) from the bubble's spot
            const dir=ef.vx>0?1:-1;
            if(ef.targetFacing!==dir){ ef.targetFacing=dir; ef.flipT=0; }
            ef.x=b.x; ef.baseY=b.y; ef.y=b.y;
            // escape splash burst
            this._catchParticles(b.x, b.y, ef.def.body);
            for(let i=0;i<6;i++) this.particles.push({x:b.x+(Math.random()-0.5)*b.r,y:b.y+(Math.random()-0.5)*b.r,vx:(Math.random()-0.5)*80,vy:-60-Math.random()*60,c:'rgba(180,240,255,0.9)',r:1.5+Math.random()*2,life:0.5,maxLife:0.5,alpha:1});
            b.caught=null; b.needsConfirm=false;
            Game.notify('鱼挣脱了！','warning'); AudioManager.sfxPop(); done.push(b);
          }
        } else { b.y+=b.vy*dt; b.vy=Math.max(b.vy-15*dt,-160); if(b.y<-b.r*2){this._onCatch(b);done.push(b);} }
      } else {
        b.y+=b.vy*dt; b.vy=Math.min(b.vy+25*dt,0);
        for(const f of this.wildFish){
          if(f.captured)continue;
          const dx=f.x-b.x,dy=f.y-b.y;
          if(Math.sqrt(dx*dx+dy*dy)<b.r+f.def.size.w*0.28){
            f.captured=true; b.caught=f; b.vy=-130; this._catchParticles(f.x,f.y,f.def.body);
            const rr=f.def.rarity;
            if(rr==='rare')     { b.needsConfirm=true; b.escapeTimer=1.1; }
            else if(rr==='uncommon') { b.needsConfirm=true; b.escapeTimer=1.8; }
            break;
          }
        }
        if(b.y<-b.r*2||b.life>b.maxLife){AudioManager.sfxPop(); done.push(b);}
      }
    }
    this.bubbles=this.bubbles.filter(b=>!done.includes(b));
    this.particles=this.particles.filter(p=>p.life>0);
    for(const p of this.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=95*dt;p.life-=dt;p.alpha=p.life/p.maxLife;}
  }

  _drawBubble(ctx,b) {
    ctx.save(); ctx.translate(b.x,b.y);
    if(b.caught){
      const f=b.caught, gd=_getGeneDef(f);
      const scale=Math.min(b.r*1.4/f.def.size.w,b.r*1.4/f.def.size.h);
      ctx.save(); ctx.scale(scale*f.facing,scale);
      (FISH_SHAPES[f.def.shape]||_shapeOval)(ctx,gd,f.def.size.w,f.def.size.h,f);
      drawColorVariantOverlay(ctx,f,f.def.size.w,f.def.size.h);
      ctx.restore();
    }
    const bg=ctx.createRadialGradient(-b.r*0.3,-b.r*0.3,b.r*0.1,0,0,b.r);
    bg.addColorStop(0,'rgba(210,240,255,0.22)'); bg.addColorStop(0.5,'rgba(140,210,255,0.08)'); bg.addColorStop(1,'rgba(90,170,255,0.04)');
    ctx.fillStyle=bg; ctx.beginPath(); ctx.arc(0,0,b.r,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='rgba(170,225,255,0.65)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(0,0,b.r,0,Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-b.r*0.36,-b.r*0.36,b.r*0.18,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.35)'; ctx.fill();
    if(b.needsConfirm&&b.escapeTimer!=null){
      const maxT=b.caught?.def.rarity==='rare'?1.1:1.8;
      const frac=Math.max(0,b.escapeTimer/maxT);
      const col=frac>0.45?'#ffd43b':'#ff4d4d';
      ctx.beginPath(); ctx.arc(0,0,b.r+5,-Math.PI/2,-Math.PI/2+Math.PI*2*frac); ctx.strokeStyle=col; ctx.lineWidth=3.5; ctx.stroke();
      ctx.font=`bold ${b.r*0.38}px sans-serif`; ctx.textAlign='center'; ctx.fillStyle=col;
      drawGlow(ctx, 0, b.r+18-b.r*0.13, b.r*0.6, col, 0.35);
      ctx.fillText('点击!',0,b.r+18);
    }
    ctx.restore();
  }

  _drawZoneBg(ctx, zone, W, H) {
    const t=this.t;
    if(zone.id==='river') {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#081408'); g.addColorStop(0.45,'#0e3018'); g.addColorStop(1,'#051008');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // Dappled light rays
      ctx.globalAlpha=0.045;
      for(let i=0;i<7;i++){
        const x=W*(0.08+i*0.14)+Math.sin(t*0.28+i)*22;
        ctx.beginPath(); ctx.moveTo(x-8,0); ctx.lineTo(x+20,H*0.72); ctx.lineTo(x-4,H*0.72); ctx.closePath();
        ctx.fillStyle='#90dd70'; ctx.fill();
      }
      ctx.globalAlpha=1;
      // Reeds on both sides
      for(let i=0;i<6;i++){
        const side=i<3;
        const rx=(side?i*36+12:W-(i-3)*38-18)+Math.sin(t*0.4+i)*2;
        const ry=H-22;
        ctx.strokeStyle='#4a7a2a'; ctx.lineWidth=3.5; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(rx,H); ctx.bezierCurveTo(rx+Math.sin(t*0.5+i)*8,H-40,rx+Math.sin(t*0.5+i)*6,H-70,rx+Math.sin(t*0.5+i)*4,ry-88); ctx.stroke();
        ctx.fillStyle='#7a4a22';
        ctx.beginPath(); ctx.ellipse(rx+Math.sin(t*0.5+i)*4,ry-100,5,20,0.1,0,Math.PI*2); ctx.fill();
      }
      // Lily pads
      for(let i=0;i<3;i++){
        const lx=W*(0.11+i*0.31)+Math.sin(t*0.2+i)*10, ly=H-55+Math.sin(t*0.3+i*1.4)*4;
        ctx.globalAlpha=0.6; ctx.fillStyle='#2d7a1a';
        ctx.beginPath(); ctx.arc(lx,ly,18+i*4,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx,ly); ctx.arc(lx,ly,18+i*4,0,-0.8,true); ctx.fillStyle='#1a5010'; ctx.fill();
      }
      ctx.globalAlpha=1;
      // Muddy seabed
      const fg=ctx.createLinearGradient(0,H-52,0,H);
      fg.addColorStop(0,'#1e3c0a'); fg.addColorStop(1,'#0a1806');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.moveTo(0,H-42);
      for(let x=0;x<=W;x+=22) ctx.lineTo(x,H-42+Math.sin(x*0.065+t*0.15)*8);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
    }
    else if(zone.id==='coastal') {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#061828'); g.addColorStop(0.5,'#0d3d58'); g.addColorStop(1,'#185858');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // Caustic light blobs
      ctx.globalAlpha=0.07;
      for(let i=0;i<12;i++){
        const cx=((i*113+t*15)%W), cy=25+((i*67+t*11)%(H*0.55));
        const r=16+Math.sin(t*1.2+i)*7;
        const lg=ctx.createRadialGradient(cx,cy,0,cx,cy,r);
        lg.addColorStop(0,'rgba(120,230,255,1)'); lg.addColorStop(1,'rgba(80,180,255,0)');
        ctx.fillStyle=lg; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha=1;
      // Sandy seabed with ripples
      const sfg=ctx.createLinearGradient(0,H-52,0,H);
      sfg.addColorStop(0,'#c8a855'); sfg.addColorStop(0.5,'#a8882a'); sfg.addColorStop(1,'#886628');
      ctx.fillStyle=sfg; ctx.beginPath(); ctx.moveTo(0,H-44);
      for(let x=0;x<=W;x+=20) ctx.lineTo(x,H-44+Math.sin(x*0.044+t*0.18)*9);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
      // Sand ripple lines
      ctx.globalAlpha=0.18;
      for(let i=0;i<4;i++){
        const sy=H-36+i*5; ctx.beginPath();
        for(let x=0;x<=W;x+=8) ctx.lineTo(x,sy+Math.sin(x*0.08+t*0.1+i)*2);
        ctx.strokeStyle='#f0d870'; ctx.lineWidth=1; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // Coral formations
      const corals=[{x:W*0.09,h:40,col:'#e76f51'},{x:W*0.22,h:32,col:'#f4a261'},{x:W*0.89,h:38,col:'#e63946'},{x:W*0.75,h:28,col:'#da77f2'},{x:W*0.56,h:35,col:'#ff6b9d'}];
      for(const {x,h,col} of corals){
        ctx.strokeStyle=col; ctx.lineWidth=3.5; ctx.lineCap='round';
        for(let b=0;b<5;b++){
          const ang=-Math.PI/2+(b-2)*(Math.PI/8)+Math.sin(t*0.6)*0.04;
          const len=h-b*3+Math.sin(t*0.8+b)*2;
          ctx.globalAlpha=0.8;
          ctx.beginPath(); ctx.moveTo(x,H-44); ctx.lineTo(x+Math.cos(ang)*len,H-44-len); ctx.stroke();
          ctx.fillStyle=col; ctx.globalAlpha=0.9;
          ctx.beginPath(); ctx.arc(x+Math.cos(ang)*len,H-44-len,3.5,0,Math.PI*2); ctx.fill();
        }
      }
      ctx.globalAlpha=1; ctx.lineCap='butt';
    }
    else if(zone.id==='ocean') {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#020610'); g.addColorStop(0.5,'#030c28'); g.addColorStop(1,'#020610');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      // Bioluminescent drifting particles
      for(let i=0;i<30;i++){
        const px=((i*139+t*7)%W), py=((i*73+t*4.5)%(H*0.88))+H*0.06;
        const brightness=0.4+Math.sin(t*1.8+i*0.9)*0.4;
        const sz=0.7+Math.sin(t*2.2+i)*0.5;
        ctx.globalAlpha=Math.max(0,brightness)*0.7;
        drawGlow(ctx, px, py, sz+7, '#00ddc0', 0.8);
        ctx.fillStyle='rgba(0,220,190,1)';
        ctx.beginPath(); ctx.arc(px,py,Math.max(0.1,sz),0,Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha=1;
      // Faint shimmer lines
      ctx.globalAlpha=0.035;
      for(let i=0;i<10;i++){
        const y=((i*48+t*10)%(H+20))-10;
        ctx.beginPath(); ctx.moveTo(0,y); ctx.bezierCurveTo(W*0.3,y-7,W*0.7,y+7,W,y);
        ctx.strokeStyle='#3366ff'; ctx.lineWidth=1.2; ctx.stroke();
      }
      ctx.globalAlpha=1;
      // Dark rocky seabed
      const fg=ctx.createLinearGradient(0,H-55,0,H);
      fg.addColorStop(0,'#060a18'); fg.addColorStop(1,'#010306');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.moveTo(0,H-42);
      for(let x=0;x<=W;x+=28) ctx.lineTo(x,H-42+Math.sin(x*0.038+t*0.05)*14);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
      for(const s of this.seabed){ctx.beginPath();ctx.arc(s.xf*W,H-s.dy,s.r,0,Math.PI*2);ctx.fillStyle=s.c;ctx.globalAlpha=0.35;ctx.fill();}
      ctx.globalAlpha=1;
    }
    else {
      // Generic fallback for locked/other zones
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,zone.bgTop); g.addColorStop(0.55,zone.bgMid); g.addColorStop(1,zone.bgTop);
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
      ctx.globalAlpha=0.055;
      for(let i=0;i<14;i++){const y=((i*32+t*14)%(H+20))-10,xo=Math.sin(t*0.5+i)*28; ctx.beginPath(); ctx.moveTo(0,y+xo); ctx.bezierCurveTo(W*0.3,y+xo-8,W*0.7,y+xo+8,W,y+xo); ctx.strokeStyle='#a8dadc'; ctx.lineWidth=1.4; ctx.stroke();}
      ctx.globalAlpha=1;
      const fg=ctx.createLinearGradient(0,H-58,0,H); fg.addColorStop(0,'#152d45'); fg.addColorStop(1,'#08141f');
      ctx.fillStyle=fg; ctx.beginPath(); ctx.moveTo(0,H-48);
      for(let x=0;x<=W;x+=28)ctx.lineTo(x,H-48+Math.sin(x*0.045)*10);
      ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.fill();
      for(const s of this.seabed){ctx.beginPath();ctx.arc(s.xf*W,H-s.dy,s.r,0,Math.PI*2);ctx.fillStyle=s.c;ctx.globalAlpha=0.65;ctx.fill();ctx.globalAlpha=1;}
    }
  }

  render(dt) {
    const ctx=this.ctx, W=this.W, H=this.H;
    this.update(dt);
    const _rz=FISHING_ZONES.find(z=>z.id===(this.gs.currentZone||'river'))||FISHING_ZONES[0];
    const bgSrc=ASSETS.backgrounds[`fishing_bg_${_rz.id}`];
    const fgSrc=ASSETS.backgrounds[`fishing_fg_${_rz.id}`];
    if(imgReady(bgSrc)){drawImageCover(ctx,_imgs[bgSrc],W,H);}
    else { this._drawZoneBg(ctx,_rz,W,H); }
    // weather visual overlay
    this._drawWeatherFx(ctx, W, H);
    for(const f of this.wildFish){if(!f.captured){ _drawGlowHalo(ctx,f,this.t); drawFish(ctx,f,dt); _drawFishSparkles(ctx,f,this.t); }}
    for(const b of this.bubbles)this._drawBubble(ctx,b);
    if(imgReady(fgSrc)){ctx.globalAlpha=0.82;drawImageCover(ctx,_imgs[fgSrc],W,H);ctx.globalAlpha=1;}
    // Fishing rod arm + cast line
    const rodBase={x:W*0.5, y:H};
    const rodTip={x:W*0.5+W*0.18, y:H-70};
    if(this.charging||this.bubbles.length>0){
      ctx.save();
      ctx.strokeStyle='#8a6a3a'; ctx.lineWidth=4; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(rodBase.x, rodBase.y); ctx.lineTo(rodTip.x, rodTip.y); ctx.stroke();
      ctx.strokeStyle='#c09050'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(rodBase.x, rodBase.y); ctx.lineTo(rodTip.x, rodTip.y); ctx.stroke();
      // Line from rod tip to first bubble or charge point
      const lineTarget=this.bubbles.length>0?this.bubbles[0]:{x:this.chargeX,y:H-46};
      ctx.strokeStyle='rgba(220,235,255,0.55)'; ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(rodTip.x, rodTip.y);
      ctx.quadraticCurveTo((rodTip.x+lineTarget.x)/2, (rodTip.y+lineTarget.y)/2-20, lineTarget.x, lineTarget.y);
      ctx.stroke();
      ctx.restore();
    }
    if(this.charging){
      const s=Math.min((Date.now()-this.chargeStart)/1000,3),r=12+s*22,cx=this.chargeX,cy=H-46;
      ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.strokeStyle=`rgba(170,225,255,${0.4+s*0.2})`; ctx.lineWidth=2; ctx.stroke();
      ctx.fillStyle=`rgba(140,210,255,${0.08+s*0.08})`; ctx.fill();
      ctx.beginPath(); ctx.arc(cx,cy,r+9,-Math.PI/2,-Math.PI/2+Math.PI*2*(s/3)); ctx.strokeStyle='rgba(100,200,255,0.55)'; ctx.lineWidth=2.5; ctx.stroke();
    }
    for(const p of this.particles){ctx.globalAlpha=p.alpha;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=p.c;ctx.fill();ctx.globalAlpha=1;}
    // Time-of-day ambient lighting
    _drawTimeOverlay(ctx, W, H, this.t);
    // Weather detail badge (fishing-scene only, has rare-fish multiplier info)
    this._drawWeatherBadge(ctx, W);
    _checkTimeTransition();
  }

  _drawWeatherFx(ctx, W, H) {
    const wk=getCurrentWeather(), t=this.t;
    if(wk==='rainy'||wk==='storm'){
      const intensity=wk==='storm'?1.6:1.0;
      const surfaceY=H*0.22; // water surface zone
      ctx.save();
      // Splash ripples: each drop has a fixed x position (hash) and an age driven by time
      const dropCount=Math.round(10*intensity);
      for(let i=0;i<dropCount;i++){
        const dx=((i*137+i*i*31)%W); // deterministic x per drop
        const period=0.7+((i*73)%100)/100*0.6; // 0.7–1.3 s per cycle
        const phase=(t+(i*0.41))%period/period; // 0→1 each cycle
        // drop: brief flash at top, then expanding ripple ring
        const dropY=surfaceY*(0.3+((i*53)%100)/100*0.7);
        if(phase<0.12){
          // impact flash — small bright dot
          const fp=phase/0.12;
          ctx.globalAlpha=(1-fp)*0.55*intensity;
          ctx.fillStyle='rgba(200,235,255,0.9)';
          ctx.beginPath(); ctx.arc(dx, dropY, 2.5*(1-fp*0.5), 0, Math.PI*2); ctx.fill();
        }
        // ripple ring expands outward after impact
        if(phase>0.05){
          const rp=(phase-0.05)/0.95; // 0→1 during expansion
          const rippleR=rp*28*intensity;
          const rippleAlpha=(1-rp)*0.32*intensity;
          ctx.globalAlpha=rippleAlpha;
          ctx.strokeStyle='rgba(180,220,255,0.9)';
          ctx.lineWidth=1.2*(1-rp*0.5);
          ctx.beginPath(); ctx.ellipse(dx, dropY, rippleR, rippleR*0.35, 0, 0, Math.PI*2); ctx.stroke();
        }
      }
      ctx.globalAlpha=1; ctx.restore();
    }
    if(wk==='night'){
      ctx.save(); ctx.globalAlpha=0.22; ctx.fillStyle='#0a0a2e'; ctx.fillRect(0,0,W,H); ctx.restore();
      ctx.save();
      for(let i=0;i<22;i++){
        const sx=(i*137+23)%W, sy=(i*73+11)%(H*0.6);
        const twinkle=0.4+Math.sin(t*2.1+i*1.4)*0.4;
        ctx.globalAlpha=twinkle*0.7; ctx.fillStyle='#fff';
        ctx.beginPath(); ctx.arc(sx,sy,0.9+Math.sin(t+i)*0.4,0,Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }
    if(wk==='fog'){
      ctx.save();
      for(let i=0;i<5;i++){
        const fx=((i*211+t*12)%( W+200))-100, fy=H*0.15+i*H*0.14;
        const fg=ctx.createRadialGradient(fx,fy,0,fx,fy,120+i*30);
        fg.addColorStop(0,'rgba(200,220,230,0.13)'); fg.addColorStop(1,'rgba(200,220,230,0)');
        ctx.fillStyle=fg; ctx.fillRect(0,0,W,H);
      }
      ctx.restore();
    }
    if(wk==='cloudy'){
      ctx.save(); ctx.globalAlpha=0.06; ctx.fillStyle='#8090a0'; ctx.fillRect(0,0,W,H); ctx.restore();
    }
  }

  _drawWeatherBadge(ctx, W) {
    const wk=getCurrentWeather(), wt=WEATHER_TYPES[wk];
    // Time until next weather change (2 game hours = 10 real minutes)
    const realMsLeft=(7200000-(_getGameMs()%7200000))/GAME_SPEED;
    const mLeft=Math.floor(realMsLeft/60000), sLeft=Math.floor((realMsLeft%60000)/1000);
    const timeStr=`${String(mLeft).padStart(2,'0')}:${String(sLeft).padStart(2,'0')}`;
    // Rare mult hint
    const rm=wt.rareMult, line2=rm>1?`稀有鱼 ×${rm.toFixed(1)} ↑`:rm<1?`稀有鱼 ×${rm.toFixed(1)} ↓`:'';
    const badgeW=108, badgeH=line2?46:28, badgeX=W-badgeW-8, badgeY=8;
    ctx.save();
    ctx.fillStyle='rgba(0,0,0,0.45)';
    if(ctx.roundRect) ctx.roundRect(badgeX,badgeY,badgeW,badgeH,8); else ctx.rect(badgeX,badgeY,badgeW,badgeH);
    ctx.fill();
    ctx.font='bold 13px sans-serif'; ctx.textAlign='left'; ctx.fillStyle='rgba(255,255,255,0.95)';
    ctx.fillText(`${wt.icon} ${wt.name}`, badgeX+8, badgeY+18);
    ctx.font='10px sans-serif'; ctx.fillStyle='rgba(180,200,220,0.75)';
    ctx.fillText(`⏱ ${timeStr}`, badgeX+badgeW-44, badgeY+18);
    if(line2){
      const col=rm>1?'#74c0fc':rm<1?'#ff8787':'#aaa';
      ctx.font='bold 10px sans-serif'; ctx.fillStyle=col;
      ctx.fillText(line2, badgeX+8, badgeY+36);
    }
    ctx.restore();
  }
}
