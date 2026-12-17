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

// Delete behind a real confirm dialog (V6): shows the slot's name and progress, nothing happens until 「删除存档」.
function _titleDelSlot(slotId, btn){
  const s=SaveSystem.load(slotId), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const go=()=>{ Game.delSave(slotId); _initTitleSlots(); };
  if(typeof UIManager!=='undefined' && UIManager.confirmBig){
    UIManager.confirmBig({ title:`确定删除档位 ${slotId} 吗？`, body:`<p>「${esc(s?.name||'')}」</p><p>删除后无法恢复。</p>`, ok:'删除存档' }, go);
  } else if(confirm(`确定删除档位 ${slotId} 吗？删除后无法恢复。`)) go();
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
    f.x=Math.random()*W; f.y=H*0.26+Math.random()*H*0.66; // V5-V: below the surface band
    f.baseY=f.y; f.vx*=(0.55+Math.random()*0.3)*(Math.random()<0.5?1:-1);
    f.birthScale=0.7+Math.random()*0.4; f.age=9999;
    return f;
  });
  // Light rays
  const rays=Array.from({length:5},(_,i)=>({
    x:W*(0.12+i*0.19), w:14+Math.random()*30, phase:Math.random()*Math.PI*2, alpha:0.04+Math.random()*0.05
  }));
  // V5-V: the title is a little seascape now — a time-of-day sky (the player's real clock), parallax swells on the
  // surface, and the deep below. Static gradients are cached offscreen per palette step / size (they were rebuilt
  // every frame); waves are three batched paths.
  const realMinute=()=>{ if(window.V5_TITLE_MINUTE!=null) return window.V5_TITLE_MINUTE; const d=new Date(), h=d.getHours()+d.getMinutes()/60; return h<2?1440+h*60:h<5?300:h*60; };
  let cache={key:''};
  const surf=()=>Math.round(H*(H>W?0.15:0.2));
  const build=P=>{
    const sy=surf(), dpr=Math.min(window.devicePixelRatio||1,2);
    const mk=(w,h)=>{ const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w*dpr)); c.height=Math.max(1,Math.round(h*dpr)); const x=c.getContext('2d'); x.scale(dpr,dpr); return [c,x]; };
    const [sky,sx]=mk(W,sy+4), css=Atmos.css;
    const g=sx.createLinearGradient(0,0,0,sy); g.addColorStop(0,css(P.sky.top)); g.addColorStop(0.6,css(P.sky.mid)); g.addColorStop(1,css(P.sky.hor));
    sx.fillStyle=g; sx.fillRect(0,0,W,sy+4);
    if(P.moon){ let sd=11; const r=()=>(sd=(sd*16807)%2147483647)/2147483647; sx.fillStyle='#fffbe8'; for(let i=0;i<60;i++){ sx.globalAlpha=0.25+r()*0.6; sx.beginPath(); sx.arc(r()*W,r()*sy*0.85,0.4+r()*1.1,0,Math.PI*2); sx.fill(); } sx.globalAlpha=1; }
    // far island + lighthouse silhouette on the horizon
    const far=css(Atmos.mix(P.sky.hor,P.night>0.5?'#050a18':'#1d3a3a',0.5));
    sx.fillStyle=far; sx.beginPath(); sx.moveTo(W*0.62,sy+2); sx.quadraticCurveTo(W*0.7,sy-16,W*0.8,sy-10); sx.quadraticCurveTo(W*0.86,sy-14,W*0.92,sy+2); sx.fill();
    sx.fillRect(W*0.86-2,sy-30,4,18); sx.beginPath(); sx.moveTo(W*0.86-4,sy-30); sx.lineTo(W*0.86,sy-35); sx.lineTo(W*0.86+4,sy-30); sx.fill();
    const [deep,dx]=mk(W,H-sy), dg=dx.createLinearGradient(0,0,0,H-sy);
    dg.addColorStop(0,css(Atmos.mix('#2a6f8f',P.sky.hor,0.18*P.light))); dg.addColorStop(0.18,css(Atmos.mix('#12344f','#1d5a78',P.light*0.6))); dg.addColorStop(0.55,'#0b2236'); dg.addColorStop(1,'#071624');
    dx.fillStyle=dg; dx.fillRect(0,0,W,H-sy);
    const band=dx.createLinearGradient(0,0,0,32); band.addColorStop(0,'rgba(80,190,255,0)'); band.addColorStop(0.5,'rgba(80,190,255,1)'); band.addColorStop(1,'rgba(80,190,255,0)');
    const [bandC,bx]=mk(8,32); bx.fillStyle=band; bx.fillRect(0,0,8,32);
    const rc=P.moon?'180,210,255':Atmos.mix([180,230,255],P.rim,P.warm*0.6).map(Math.round).join(',');
    const rayG=ctx.createLinearGradient(0,sy,0,H*0.8); rayG.addColorStop(0,`rgba(${rc},0.16)`); rayG.addColorStop(1,`rgba(${rc},0)`);
    cache={key:P.key+'|'+W+'|'+H,sky,deep,bandC,rayG,sy,P,
      wave:[Atmos.css(Atmos.mix(P.sea,P.sky.hor,0.45)),Atmos.css(Atmos.mix(P.sea,'#1d5a78',0.3)),Atmos.css(Atmos.mix('#2a6f8f',P.sea,0.4))]};
  };
  const pal=()=>typeof Atmos!=='undefined'?Atmos.palette(realMinute(),'sunny'):null;
  let t=0, last=performance.now();
  function frame(){
    const now=performance.now(), dt=Math.min((now-last)/1000,0.05); last=now; t+=dt;
    const P=pal();
    if(P){
      if(cache.key!==P.key+'|'+W+'|'+H) build(P);
      const C=cache, sy=C.sy;
      ctx.drawImage(C.sky,0,0,W,sy+4);
      // sun / moon + its glow, and its path on the swell
      const sx=W*(P.moon?0.22:0.18+0.1*P.warm), syy=sy*(P.moon?0.35:0.3+0.45*P.warm), R=P.moon?9:12+P.warm*6;
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=P.moon?0.35:0.6; const spr=Atmos.glow(P.moon?'220,230,255':'255,226,170'); ctx.drawImage(spr,sx-R*5,syy-R*5,R*10,R*10); ctx.restore();
      ctx.fillStyle=P.moon?'#f4f2e4':Atmos.css(Atmos.mix('#fff6dc',P.rim,P.warm*0.5)); ctx.beginPath(); ctx.arc(sx,syy,R,0,Math.PI*2); ctx.fill();
      if(P.moon){ ctx.fillStyle=Atmos.css(P.sky.mid); ctx.beginPath(); ctx.arc(sx+R*0.45,syy-R*0.25,R*0.85,0,Math.PI*2); ctx.fill(); }
      // slow clouds
      ctx.fillStyle=Atmos.css(P.moon?Atmos.mix(P.sky.mid,'#ffffff',0.12):Atmos.mix('#ffffff',P.rim,P.warm*0.5),P.moon?0.5:0.75); ctx.beginPath();
      for(let i=0;i<3;i++){ const cw=60+i*26, px=((t*(5+i*2)+i*W*0.41)%(W+cw*2))-cw, py=sy*(0.22+i*0.18); ctx.moveTo(px+cw*0.5,py); ctx.ellipse(px,py,cw*0.5,7+i,0,0,Math.PI*2); ctx.ellipse(px-cw*0.15,py-6,cw*0.24,8,0,0,Math.PI*2); ctx.ellipse(px+cw*0.14,py-8,cw*0.26,10,0,0,Math.PI*2); }
      ctx.fill();
      // the deep
      ctx.drawImage(C.deep,0,sy,W,H-sy);
      // parallax swells: far (slow, thin) → near (fast, taller); the near one is the real waterline
      const wl=(k,amp,len,sp,y0)=>{ ctx.beginPath(); ctx.moveTo(-10,H); ctx.lineTo(-10,y0); for(let x=-10;x<=W+12;x+=12) ctx.lineTo(x,y0+Math.sin(x/len+t*sp)*amp+Math.sin(x/(len*0.43)-t*sp*1.3)*amp*0.4); ctx.lineTo(W+12,H); ctx.closePath(); };
      ctx.fillStyle=C.wave[0]; wl(0,1.6,38,0.6,sy-4); ctx.save(); ctx.clip(); ctx.drawImage(C.deep,0,sy,W,H-sy); ctx.globalAlpha=0.55; ctx.fillRect(0,sy-10,W,16); ctx.restore();
      ctx.fillStyle=C.wave[1]; ctx.globalAlpha=0.7; wl(1,2.6,60,0.9,sy+3); ctx.fill(); ctx.globalAlpha=1;
      // glitter / rim on the swell under the sun or moon
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.strokeStyle=P.moon?'rgba(210,225,255,0.55)':Atmos.css(Atmos.mix('#fff6dc',P.rim,P.warm),0.75); ctx.lineWidth=1.3; ctx.lineCap='round'; ctx.beginPath();
      for(let i=0;i<14;i++){ const sp=(i/14-0.5)*2, gx=sx+sp*Math.abs(sp)*W*0.25+Math.sin(t*0.9+i*2.3)*6, on=Math.sin(t*2.1+i*1.7); if(on<0.15) continue; const gy=sy-2+(i%4)*3, gw=(3+(1-Math.abs(sp))*8)*on; ctx.moveTo(gx-gw,gy); ctx.lineTo(gx+gw,gy); }
      ctx.stroke(); ctx.restore();
      // near swell: a bright crest line where the camera dips under
      ctx.strokeStyle='rgba(225,245,255,0.55)'; ctx.lineWidth=1.6; ctx.beginPath();
      for(let x=-10;x<=W+12;x+=12){ const y=sy+10+Math.sin(x/90+t*1.2)*3.4+Math.sin(x/34-t*1.6)*1.3; x===-10?ctx.moveTo(x,y):ctx.lineTo(x,y); }
      ctx.stroke();
      // shimmer bands (cached gradient strip)
      ctx.save(); ctx.globalAlpha=0.035;
      for(let i=0;i<6;i++){ const yy=sy+((t*0.14+i*0.17)%1)*(H-sy); ctx.drawImage(C.bandC,0,yy-16,W,32); }
      ctx.restore();
      // light rays from the surface (tinted by the hour)
      ctx.save();
      for(const r of rays){
        const rx=r.x+Math.sin(t*0.22+r.phase)*20, a=(r.alpha+Math.sin(t*0.4+r.phase)*0.015)*(0.4+0.6*P.light);
        ctx.globalAlpha=Math.max(0,Math.min(1,a*6)); ctx.fillStyle=C.rayG; ctx.beginPath(); ctx.moveTo(rx-r.w/2,sy+6); ctx.lineTo(rx+r.w/2,sy+6); ctx.lineTo(rx+r.w*1.8,H*0.8); ctx.lineTo(rx-r.w*0.6,H*0.8); ctx.fill();
      }
      ctx.restore();
    } else {
      const g=ctx.createLinearGradient(0,0,0,H);
      g.addColorStop(0,'#12344f'); g.addColorStop(0.45,'#0b2236'); g.addColorStop(1,'#071624');
      ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    }
    // Floating plankton dots
    ctx.save(); ctx.globalAlpha=0.18; ctx.fillStyle='#a8e0e3'; ctx.beginPath();
    for(let i=0;i<32;i++){
      const px=(i*79+t*5)%W, py=(i*43+Math.sin(t*0.28+i)*22)%(H*0.75)+H*0.22;
      const sz=0.6+Math.sin(t*1.6+i)*0.4;
      ctx.moveTo(px+sz,py); ctx.arc(px,py,sz,0,Math.PI*2);
    }
    ctx.fill(); ctx.restore();
    // Fish with sparkles
    for(const f of fish){
      f.phase+=dt; f.y=f.baseY+Math.sin(f.phase*0.8+f.id)*20; f.x+=f.vx*dt*60;
      if(f.x<-120)f.x=W+120; if(f.x>W+120)f.x=-120;
      drawFish(ctx,f,dt); _drawFishSparkles(ctx,f,t);
    }
    // V4-R: 团子 drifts across the deep with the storm lantern lit (one pass every ~22 s, just above the title)
    if(typeof Cat!=='undefined'){
      const u=(t/22+0.12)%1, cx=-90+(W+180)*u, cy=Math.round(H*(H>W?0.15:0.2))+Math.max(34,H*0.06)+Math.sin(t*0.9)*8, // V5-V: just under the swell
            k=Math.max(0.9,Math.min(1.5,W/420));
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
