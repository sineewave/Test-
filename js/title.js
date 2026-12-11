'use strict';
// AquaWorld — 标题画面 + 启动
/* ============================================
   TITLE SCREEN ANIMATION
   ============================================ */
let _titleRaf=null, _titleResize=null;

function _initTitleSlots(){
  const saves=SaveSystem.getAll(), el=document.getElementById('title-save-slots'); let html='';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  for(let i=1;i<=3;i++){
    const s=saves[i];
    if(s){
      const d=s.data, last=typeof _ago==='function'&&s.ts?_ago(s.ts):s.date;
      html+=`<div class="title-slot filled">
        <button type="button" class="ts-main" onclick="Game.loadSave(${i})" aria-label="读取档位 ${i}：${esc(s.name)}">
          <span class="ts-slot-num">档位 ${i}</span>
          <span class="ts-name">${esc(s.name)}</span>
          <span class="ts-stats">
            <span class="ts-stat" title="鱼缸中的鱼">${icon('fish',16)}${d.tankFish.length}</span>
            <span class="ts-stat" title="图鉴">${icon('codex',16)}${Object.keys(d.collection).length}/${Object.keys(FISH_TYPES).length}</span>
            <span class="ts-stat coin" title="金币">${icon('coin',16)}${d.coins||0}</span>
          </span>
          <span class="ts-date" title="${esc(s.date)}">${icon('time',14)}${esc(last)}</span>
        </button>
        <button type="button" class="ts-del" onclick="_titleDelSlot(${i},this)" aria-label="删除档位 ${i}" title="删除">${icon('trash',18)}</button>
      </div>`;
    }
    else html+=`<div class="title-slot empty">
        <button type="button" class="ts-main" onclick="Game.newGame(${i})" aria-label="在档位 ${i} 开始新游戏">
          <span class="ts-new">${icon('plus',20)}<span>新游戏<span class="ts-slot-num" style="display:block;margin-top:2px">档位 ${i}</span></span></span>
        </button>
      </div>`;
  }
  el.innerHTML=html;
}

// Delete behind a confirm: first tap arms the button, second tap (within 3s) deletes.
function _titleDelSlot(slotId, btn){
  if(!btn.classList.contains('confirming')){
    btn.classList.add('confirming'); btn.innerHTML=`${icon('trash',16)}确认删除`;
    clearTimeout(btn._t); btn._t=setTimeout(()=>{ btn.classList.remove('confirming'); btn.innerHTML=icon('trash',18); },3000);
    return;
  }
  clearTimeout(btn._t);
  Game.delSave(slotId);
  _initTitleSlots();
}

// The title screen draws on its own #title-canvas (the scene canvas lives in #viewport).
// Arguments are accepted for backward compatibility with Game._showTitle but ignored.
function _runTitleAnim(){
  _stopTitleAnim();
  const canvas=document.getElementById('title-canvas'); if(!canvas) return;
  const ctx=canvas.getContext('2d');
  let W=0, H=0;
  const resize=()=>{
    const dpr=Math.min(window.devicePixelRatio||1, 3);
    const r=canvas.getBoundingClientRect();
    W=Math.max(1, Math.round(r.width||window.innerWidth));
    H=Math.max(1, Math.round(r.height||window.innerHeight));
    canvas.width=Math.round(W*dpr); canvas.height=Math.round(H*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  };
  resize();
  _titleResize=()=>{ const oW=W, oH=H; resize(); for(const f of fish){ f.x*=W/oW; f.baseY*=H/oH; } for(const r of rays) r.x*=W/oW; };
  window.addEventListener('resize', _titleResize);

  // Mix of common + rare + legendary for visual variety; more fish on bigger screens
  const TITLE_POOL=[1,2,3,4,5,6,7,8,9,10,11,12,18,19,20,21,24];
  const count=Math.max(6, Math.min(16, Math.round(W*H/90000)));
  const fish=Array.from({length:count},()=>{
    const typeId=TITLE_POOL[Math.floor(Math.random()*TITLE_POOL.length)];
    const f=new Fish(typeId);
    f.x=Math.random()*W; f.y=H*0.12+Math.random()*H*0.76;
    f.baseY=f.y; f.vx*=(0.55+Math.random()*0.3)*(Math.random()<0.5?1:-1);
    f.birthScale=0.7+Math.random()*0.4; f.age=9999;
    return f;
  });
  // Light rays
  const rays=Array.from({length:5},(_,i)=>({
    x:W*(0.12+i*0.19), w:14+Math.random()*30, phase:Math.random()*Math.PI*2, alpha:0.04+Math.random()*0.05
  }));
  let t=0, last=performance.now();
  function frame(){
    const now=performance.now(), dt=Math.min((now-last)/1000,0.05); last=now; t+=dt;
    // Deep sea gradient
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'#12344f'); g.addColorStop(0.45,'#0b2236'); g.addColorStop(1,'#071624'); // --ink-700 → --ink-900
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
      ctx.beginPath(); ctx.arc(px,py,sz,0,Math.PI*2); ctx.fillStyle='#a8e0e3'; ctx.fill();
    }
    ctx.restore();
    // Fish with sparkles
    for(const f of fish){
      f.phase+=dt; f.y=f.baseY+Math.sin(f.phase*0.8+f.id)*20; f.x+=f.vx*dt*60;
      if(f.x<-120)f.x=W+120; if(f.x>W+120)f.x=-120;
      drawFish(ctx,f,dt); _drawFishSparkles(ctx,f,t);
    }
    // V4-R: 团子 drifts across the deep with the storm lantern lit (one pass every ~22 s, just above the title)
    if(typeof Cat!=='undefined'){
      const u=(t/22+0.12)%1, cx=-90+(W+180)*u, cy=H*0.16+Math.sin(t*0.9)*10, k=Math.max(0.9,Math.min(1.5,W/420));
      try{ Cat.draw(ctx,cx,cy,{pose:'swim',t,scale:k,facing:1,paddle:0.45,lantern:true,expr:u>0.4&&u<0.6?'happy':null,pitch:Math.sin(t*0.9)*0.08}); }catch(e){ /* the cat is decoration */ }
    }
    _titleRaf=requestAnimationFrame(frame);
  }
  frame();
}
function _stopTitleAnim(){
  if(_titleRaf){cancelAnimationFrame(_titleRaf);_titleRaf=null;}
  if(_titleResize){window.removeEventListener('resize',_titleResize);_titleResize=null;}
}

/* ============================================
   BOOT
   ============================================ */
document.addEventListener('DOMContentLoaded', ()=>{ AudioManager.init(); Game.init(); });
