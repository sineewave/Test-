'use strict';
// AquaWorld — 标题画面 + 启动
/* ============================================
   TITLE SCREEN ANIMATION
   ============================================ */
let _titleRaf=null;

function _initTitleSlots(){
  const saves=SaveSystem.getAll(), el=document.getElementById('title-save-slots'); let html='';
  for(let i=1;i<=3;i++){
    const s=saves[i];
    if(s) html+=`<div class="title-slot filled" onclick="Game.loadSave(${i})"><div class="ts-slot-num">SLOT ${i}</div><div class="ts-name">${s.name}</div><div class="ts-date">${s.date}</div><div class="ts-stats">🐟${s.data.tankFish.length} · 🪙${s.data.coins||0} · 图鉴${Object.keys(s.data.collection).length}/${Object.keys(FISH_TYPES).length}</div></div>`;
    else html+=`<div class="title-slot empty" onclick="Game.newGame()"><div class="ts-slot-num">SLOT ${i}</div><div class="ts-new">— 新游戏 —</div></div>`;
  }
  el.innerHTML=html;
}

function _runTitleAnim(canvas, ctx){
  // Mix of common + rare + legendary for visual variety
  const TITLE_POOL=[1,2,3,4,5,6,7,8,9,10,11,12,18,19,20,21,24];
  const fish=Array.from({length:9},(_,i)=>{
    const typeId=TITLE_POOL[Math.floor(Math.random()*TITLE_POOL.length)];
    const f=new Fish(typeId);
    f.x=Math.random()*canvas.width; f.y=50+Math.random()*(canvas.height-100);
    f.baseY=f.y; f.vx*=(0.55+Math.random()*0.3)*(Math.random()<0.5?1:-1);
    f.birthScale=0.7+Math.random()*0.4; f.age=9999;
    return f;
  });
  // Light rays
  const rays=Array.from({length:5},(_,i)=>({
    x:canvas.width*(0.12+i*0.19), w:14+Math.random()*30, phase:Math.random()*Math.PI*2, alpha:0.04+Math.random()*0.05
  }));
  let t=0, last=performance.now();
  function frame(){
    const now=performance.now(), dt=Math.min((now-last)/1000,0.05); last=now; t+=dt;
    const W=canvas.width, H=canvas.height;
    // Deep sea gradient
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'#020a1a'); g.addColorStop(0.4,'#061528'); g.addColorStop(1,'#020810');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    // Shimmer bands
    ctx.save(); ctx.globalAlpha=0.035;
    for(let i=0;i<6;i++){
      const sy=((t*0.14+i*0.17)%1)*H;
      const sg=ctx.createLinearGradient(0,sy-16,0,sy+16);
      sg.addColorStop(0,'transparent'); sg.addColorStop(0.5,'rgba(80,190,255,1)'); sg.addColorStop(1,'transparent');
      ctx.fillStyle=sg; ctx.fillRect(0,sy-16,W,32);
    }
    ctx.restore();
    // Light rays from top
    ctx.save();
    for(const r of rays){
      const rx=r.x+Math.sin(t*0.22+r.phase)*20;
      const rg=ctx.createLinearGradient(rx,0,rx+r.w*0.4,H*0.8);
      rg.addColorStop(0,`rgba(180,230,255,${r.alpha+Math.sin(t*0.4+r.phase)*0.015})`);
      rg.addColorStop(1,'rgba(120,200,255,0)');
      ctx.fillStyle=rg; ctx.beginPath();
      ctx.moveTo(rx-r.w/2,0); ctx.lineTo(rx+r.w/2,0);
      ctx.lineTo(rx+r.w*1.8,H*0.8); ctx.lineTo(rx-r.w*0.6,H*0.8); ctx.fill();
    }
    ctx.restore();
    // Floating plankton dots
    ctx.save(); ctx.globalAlpha=0.18;
    for(let i=0;i<32;i++){
      const px=(i*79+t*5)%W, py=(i*43+Math.sin(t*0.28+i)*22)%(H*0.9)+H*0.05;
      const sz=0.6+Math.sin(t*1.6+i)*0.4;
      ctx.beginPath(); ctx.arc(px,py,sz,0,Math.PI*2); ctx.fillStyle='#4fc3c7'; ctx.fill();
    }
    ctx.restore();
    // Fish with sparkles
    for(const f of fish){
      f.phase+=dt; f.y=f.baseY+Math.sin(f.phase*0.8+f.id)*20; f.x+=f.vx*dt*60;
      if(f.x<-120)f.x=W+120; if(f.x>W+120)f.x=-120;
      drawFish(ctx,f,dt); _drawFishSparkles(ctx,f,t);
    }
    _titleRaf=requestAnimationFrame(frame);
  }
  frame();
}
function _stopTitleAnim(){ if(_titleRaf){cancelAnimationFrame(_titleRaf);_titleRaf=null;} }

/* ============================================
   BOOT
   ============================================ */
document.addEventListener('DOMContentLoaded', ()=>{ AudioManager.init(); Game.init(); });
