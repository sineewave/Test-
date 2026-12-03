'use strict';
// AquaWorld — UIManager
/* ============================================
   UI MANAGER
   ============================================ */
const UIManager = {
  active: null,
  init() {
    document.querySelectorAll('.menu-btn').forEach(btn=>btn.addEventListener('click',()=>this.toggle(btn.dataset.panel)));
    document.getElementById('panel-backdrop').addEventListener('click',()=>this.closePanel());
    document.querySelectorAll('.scene-tab').forEach(tab=>tab.addEventListener('click',()=>{
      document.querySelectorAll('.scene-tab').forEach(t=>t.classList.remove('active'));
      tab.classList.add('active'); Game.switchScene(tab.dataset.scene);
    }));
    // Track finger movement so scroll gestures don't trigger onclick
    document.addEventListener('touchstart', ()=>{ this._touchMoved=false; }, {passive:true});
    document.addEventListener('touchmove',  ()=>{ this._touchMoved=true;  }, {passive:true});
    // Close feed menu / env popover on outside click
    document.addEventListener('click', e=>{
      const fab=document.getElementById('feed-fab');
      if(fab && !fab.contains(e.target)) document.getElementById('feed-menu')?.classList.add('hidden');
      const strip=document.getElementById('env-strip'), pop=document.getElementById('env-pop');
      if(strip && pop && !strip.contains(e.target) && !pop.contains(e.target)) this.toggleEnvPop(false);
    });
    document.getElementById('env-strip')?.addEventListener('click',()=>this.toggleEnvPop());
    document.addEventListener('keydown', e=>{
      if(e.key!=='Escape') return;
      if(this.active) this.closePanel();
      this.toggleEnvPop(false);
    });
    // Scroll cues (fade edge) on scrollable scene areas and panel bodies
    ['shop-shelves','aqua-floor','bounty-board'].forEach(id=>this._watchScroll(document.getElementById(id)));
    document.querySelectorAll('.panel-content').forEach(el=>this._watchScroll(el));
    this._wrapGame();
  },

  // ── Game integration (game.js is not edited; we wrap at runtime) ──────
  // Every state-changing Game action re-renders whichever panel/scene is open,
  // so index-based buttons can never act on a stale list.
  _wrapGame(){
    if(typeof Game==='undefined' || Game._uiWrapped) return;
    Game._uiWrapped=true;
    Game.notify=(msg,type)=>this.toast(msg,type);
    const ACTIONS=['toTank','sellFish','release','fromTank','sellAllBasket','releaseAllBasket','sellStack','convertStack',
      'feedFry','returnFromBreedRoom','buyFish','buyShopItem','buyShopItemPearl','buyPearlFish',
      'claimBounty','acceptBounty','cancelBounty','claimFlashBounty','save','saveNamed','delSave'];
    for(const name of ACTIONS){
      const orig=Game[name]; if(typeof orig!=='function') continue;
      Game[name]=function(...args){
        const r=orig.apply(this,args);
        UIManager._afterAction();
        return r;
      };
    }
  },
  _afterAction(){
    if(!Game.state) return;
    this.refreshActive();
    if(Game.scene==='shop') this._renderShop(Game.state);
    else if(Game.scene==='bounty') this._renderBounty(Game.state);
  },
  /** Re-render whichever panel is open (codex keeps its own navigation state). */
  refreshActive(){ if(this.active && this.active!=='codex') this.refresh(this.active); },
  /** Run a Game action, then re-render the open panel. */
  act(fn){ try{ return fn(); } finally { this.refreshActive(); } },

  // ── Confirm-by-second-tap ─────────────────────────────────
  _needsConfirm(f){ return !!f && (f.def?.rarity==='rare' || f.def?.rarity==='legendary' || (f.generation||1)>1); },
  /** Returns true if the button was already armed (proceed); otherwise arms it and returns false. */
  _armed(btn, label='再点一次确认'){
    if(!btn) return true;
    if(btn.classList.contains('confirming')){ this._disarm(btn); return true; }
    document.querySelectorAll('button.confirming').forEach(b=>this._disarm(b));
    btn._label=btn.innerHTML; btn.classList.add('confirming'); btn.textContent=label;
    btn._t=setTimeout(()=>this._disarm(btn),3000);
    return false;
  },
  _disarm(btn){ clearTimeout(btn._t); if(btn.classList.contains('confirming')){ btn.classList.remove('confirming'); if(btn._label!=null) btn.innerHTML=btn._label; } },
  /** Fish actions from basket/library. Fish are addressed by id, not by (possibly stale) index. */
  fishAct(action, fishId, btn){
    if(this._touchMoved) return;
    const gs=Game.state; if(!gs) return;
    const list=action==='fromTank'?gs.tankFish:gs.basket;
    const idx=list.findIndex(f=>f.id===fishId);
    if(idx<0){ this.toast('这条鱼已经不在这里了','warning'); this.refreshActive(); return; }
    if((action==='sell'||action==='release') && this._needsConfirm(list[idx]) && !this._armed(btn)) return;
    const m={sell:'sellFish',release:'release',toTank:'toTank',fromTank:'fromTank'}[action];
    this.act(()=>Game[m](idx));
  },
  bulkAct(action, btn){
    const gs=Game.state; if(!gs) return;
    if(gs.basket.some(f=>this._needsConfirm(f)) && !this._armed(btn,'含稀有/繁育鱼，再点确认')) return;
    this.act(()=>action==='sell'?Game.sellAllBasket():Game.releaseAllBasket());
  },

  // ── Toasts ────────────────────────────────────────────────
  // Max 3 visible; identical consecutive messages collapse into one with a ×N counter.
  _TOAST_MAX:3,
  toast(msg, type='info'){
    const area=document.getElementById('notification-area'); if(!area) return;
    const live=[...area.children].filter(c=>!c.classList.contains('leaving'));
    const last=live[live.length-1];
    const life=type==='achievement'?3400:2600;
    if(last && last._msg===msg && last._type===type){
      last._n=(last._n||1)+1;
      const c=last.querySelector('.toast-count'); c.textContent=`×${last._n}`; c.hidden=false;
      last.classList.remove('bump'); void last.offsetWidth; last.classList.add('bump');
      clearTimeout(last._t); last._t=setTimeout(()=>this._dismissToast(last),life);
      return;
    }
    const el=document.createElement('div');
    el.className=`notification notification-${type}`;
    el.setAttribute('role', type==='error'||type==='warning'?'alert':'status');
    el.innerHTML='<span class="toast-dot" aria-hidden="true"></span><span class="toast-msg"></span><span class="toast-count" hidden></span>';
    el.querySelector('.toast-msg').textContent=msg;
    el._msg=msg; el._type=type;
    area.appendChild(el);
    requestAnimationFrame(()=>el.classList.add('show'));
    el._t=setTimeout(()=>this._dismissToast(el),life);
    live.push(el);
    while(live.length>this._TOAST_MAX) this._dismissToast(live.shift());
  },
  _dismissToast(el){
    if(!el || el.classList.contains('leaving')) return;
    clearTimeout(el._t); el.classList.add('leaving'); el.classList.remove('show');
    setTimeout(()=>el.remove(),320);
  },

  // ── Env popover (phone: the compact time chip expands on tap) ──
  toggleEnvPop(force){
    const pop=document.getElementById('env-pop'), strip=document.getElementById('env-strip'); if(!pop||!strip) return;
    const open=force===undefined?pop.classList.contains('hidden'):force;
    pop.classList.toggle('hidden',!open); strip.setAttribute('aria-expanded',String(open));
    if(open) this._updateEnvStrip();
  },

  // ── Scroll cue: .can-scroll-down / .can-scroll-up drive a CSS fade edge ──
  _watchScroll(el){
    if(!el || el._scrollWatched) return; el._scrollWatched=true;
    const upd=()=>this._updScrollCue(el);
    el.addEventListener('scroll',upd,{passive:true});
    if(window.ResizeObserver) new ResizeObserver(upd).observe(el);
  },
  _updScrollCue(el){
    if(!el) return;
    const more=el.scrollHeight-el.clientHeight-el.scrollTop>4;
    el.classList.toggle('can-scroll-down',more);
    el.classList.toggle('can-scroll-up',el.scrollTop>4);
  },

  toggle(id){ this.active===id?this.closePanel():this.openPanel(id); },
  openPanel(id){
    this.closePanel(); const el=document.getElementById(`panel-${id}`); if(!el)return;
    AudioManager.sfxButton();
    this.active=id; document.getElementById('panel-backdrop').classList.remove('hidden');
    document.getElementById('game-shell')?.classList.add('has-panel');
    document.getElementById('feed-menu')?.classList.add('hidden');
    this.toggleEnvPop(false);
    el.classList.remove('hidden'); requestAnimationFrame(()=>el.classList.add('panel-open'));
    document.querySelector(`[data-panel="${id}"]`)?.classList.add('active');
    const pc=el.querySelector('.panel-content'); if(pc) pc.scrollTop=0;
    this.refresh(id, true);
  },
  closePanel(){
    if(!this.active)return;
    const el=document.getElementById(`panel-${this.active}`);
    el?.classList.remove('panel-open'); el?.classList.add('hidden');
    document.getElementById('panel-backdrop').classList.add('hidden');
    document.getElementById('game-shell')?.classList.remove('has-panel');
    document.querySelectorAll('.menu-btn').forEach(b=>b.classList.remove('active')); this.active=null;
    this._breedSig=null;
  },
  refresh(id, force){
    const gs=Game.state; if(!gs)return;
    const pc=this._c(id), top=pc?pc.scrollTop:0;
    const r=({basket:()=>this._basket(gs),breed:()=>this._breed(gs,force),codex:()=>this._codex(gs),save:()=>this._save(gs),settings:()=>this._settings(gs),library:()=>this._library(gs)})[id]?.();
    if(pc && !force && pc.scrollTop!==top) pc.scrollTop=top;
    if(pc) this._updScrollCue(pc);
    return r;
  },
  _c(id){ return document.querySelector(`#panel-${id} .panel-content`); },
  _fishThumb(typeId, colorVariant='normal'){
    const def=FISH_TYPES[typeId], src=ASSETS.fish[`fish_${typeId}`];
    if(imgReady(src)) return `<img src="${src}" style="width:40px;height:32px;object-fit:contain;">`;
    if(!UIManager._thumbCache) UIManager._thumbCache={};
    const cacheKey=`${typeId}_${colorVariant}`;
    if(!UIManager._thumbCache[cacheKey]){
      const TW=64, TH=52;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.60/fw, TH*0.60/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25, genes:null, colorVariant};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, fw, fh, mockFish);
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      UIManager._thumbCache[cacheKey]=oc.toDataURL();
    }
    return `<img src="${UIManager._thumbCache[cacheKey]}" style="width:40px;height:32px;object-fit:contain;">`;
  },
  _fishPortrait(typeId, colorVariant='normal'){
    // Larger canvas for bounty poster portrait (no inline size — lets container CSS control)
    const def=FISH_TYPES[typeId], src=ASSETS.fish[`fish_${typeId}`];
    if(imgReady(src)) return `<img src="${src}" style="object-fit:contain;width:100%;height:100%;">`;
    if(!UIManager._portraitCache) UIManager._portraitCache={};
    const cacheKey=`${typeId}_${colorVariant}`;
    if(!UIManager._portraitCache[cacheKey]){
      const TW=96, TH=76;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.64/fw, TH*0.64/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.5, genes:null, colorVariant};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, fw, fh, mockFish);
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      UIManager._portraitCache[cacheKey]=oc.toDataURL();
    }
    return `<img src="${UIManager._portraitCache[cacheKey]}" style="object-fit:contain;width:100%;height:100%;">`;
  },
  _fishSilhouette(typeId){
    if(!UIManager._silhouetteCache) UIManager._silhouetteCache={};
    if(!UIManager._silhouetteCache[typeId]){
      const def=FISH_TYPES[typeId];
      const TW=44, TH=34;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.60/fw, TH*0.60/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const silDef={...def, body:'#6a7888', fin:'#505c68', eye:'#7a8898', glow:'rgba(100,130,160,0.3)'};
      const mockFish={def:silDef, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25, genes:null, colorVariant:'normal'};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, silDef, fw, fh, mockFish);
      ctx.restore();
      UIManager._silhouetteCache[typeId]=oc.toDataURL();
    }
    return `<img src="${UIManager._silhouetteCache[typeId]}" style="width:36px;height:28px;object-fit:contain;filter:blur(0.5px) brightness(0.65);opacity:0.7;">`;
  },
  _basket(gs){
    const el=this._c('basket');
    const stacks=gs.stacks||{};
    const stackEntries=Object.entries(stacks).filter(([,c])=>c>0);
    const hasStackedFish=stackEntries.length>0;
    const hasIndivFish=gs.basket.length>0;
    if(!hasStackedFish&&!hasIndivFish){el.innerHTML=`<div class="empty-state">鱼篮是空的<br><small>去捕捞场景捕鱼吧</small></div>`;return;}
    let html='';
    // 堆叠功能鱼区
    if(hasStackedFish){
      html+=`<div class="stacks-section"><div class="stacks-header">功能鱼仓库</div>`;
      for(const [typeId,cnt] of stackEntries){
        const def=FISH_TYPES[typeId]; if(!def) continue;
        const totalCoins=cnt*def.basePrice;
        const convertBatches=def.scoreConvert?Math.floor(cnt/10):0;
        const convertBtn=def.scoreConvert&&convertBatches>0
          ?`<button class="btn-small btn-score" onclick="Game.convertStack(${typeId})">换积分 (${convertBatches*5}分)</button>`:'';
        html+=`<div class="stack-card">
          <div class="stack-thumb">${this._fishThumb(typeId)}<span class="stack-count">×${cnt}</span></div>
          <div class="stack-info">
            <div class="stack-name">${def.name} <span class="stack-tag">${def.scoreConvert?'积分鱼':'金钱鱼'}</span></div>
            <div class="stack-hint">${def.scoreConvert?`每10条→5积分  |  单条${def.basePrice}🪙`:`单条${def.basePrice}🪙`}</div>
          </div>
          <div class="stack-actions">
            <button class="btn-sell" onclick="Game.sellStack(${typeId})">全部卖 ${totalCoins}🪙</button>
            ${convertBtn}
          </div>
        </div>`;
      }
      html+='</div>';
    }
    // 个体鱼区
    if(hasIndivFish){
      html+=gs.basket.map((f,i)=>{
        const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
        const tankBtn=f.def.tankable
          ?`<button class="btn-small" onclick="UIManager.fishAct('toTank',${f.id},this)">放入鱼缸</button>`
          :`<span class="income-hint">仅可出售</span>`;
        const vl=f.colorVariant&&f.colorVariant!=='normal'
          ?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
        return `<div class="basket-fish">
          <div class="fish-icon" style="box-shadow:0 0 10px ${f.def.glow}">${this._fishThumb(f.type,f.colorVariant||'normal')}</div>
          <div class="fish-body">
            <div class="fish-info">
              <div class="fish-name">${f.def.name}${vl}<span class="gender-badge gender-${f.gender||'M'}">${f.gender==='F'?'♀':'♂'}</span><span class="fish-age-badge ${stage.badgeClass}">${stage.label}</span>${f.level>1?`<span class="level-badge">Lv.${f.level}</span>`:''}</div>
              <div class="fish-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div>
              <div class="fish-sell-price">售价 ${price}🪙</div>
            </div>
            <div class="fish-actions">
              ${tankBtn}
              <button class="btn-sell" onclick="UIManager.fishAct('sell',${f.id},this)">卖出 ${price}🪙</button>
              <button class="btn-small btn-secondary" onclick="UIManager.fishAct('release',${f.id},this)">放生</button>
              <button class="btn-small btn-detail" onclick="Game.showFishDetail('basket',${i})">详情</button>
            </div>
          </div>
        </div>`;
      }).join('');
    }
    el.innerHTML=html;
  },
  toggleObsMode(){
    if(this.active) this.closePanel();
    this.toggleEnvPop(false);
    const isObs = document.body.classList.toggle('obs-mode');
    document.getElementById('obs-exit-btn')?.classList.toggle('hidden', !isObs);
    // Resize canvas to fill new viewport
    setTimeout(()=>{ if(Game.tank) Game.tank._resizeCanvas?.(); }, 50);
  },

  toggleFeedMenu(){
    const m=document.getElementById('feed-menu'); if(!m) return;
    const isHidden=m.classList.toggle('hidden');
    if(!isHidden){
      // Update disable state based on inventory
      const inv=Game.state?.inventory||{};
      const optFood=document.getElementById('feed-opt-food');
      const optShrimp=document.getElementById('feed-opt-shrimp');
      if(optFood)   optFood.disabled   = !(inv.fish_food>0);
      if(optShrimp){ const hasFry=(Game.state?.breedRoom?.fry||[]).length>0; optShrimp.disabled=!(inv.brine_shrimp>0)||!hasFry; }
    }
  },
  doFeed(type){
    document.getElementById('feed-menu')?.classList.add('hidden');
    if(type==='food'){ Game.feedFish(); }
    else if(type==='shrimp'){
      // Feed all fry in breed room one brine shrimp each (one call per fry)
      const fry=Game.state?.breedRoom?.fry||[];
      if(!fry.length){ Game.notify('繁育室没有鱼苗','info'); return; }
      // Feed from last index to first so splices don't shift indices
      for(let i=fry.length-1;i>=0;i--) Game.feedFry(i);
    }
  },

  _selectedBreed:{a:null,b:null},
  _touchMoved: false,
  selectBreed(col,idx){
    if(this._touchMoved) return; // Finger moved = scroll, not a tap
    const other=col==='a'?'b':'a';
    if(this._selectedBreed[other]===idx){ Game.notify('左右两侧不能选同一条鱼','warning'); return; }
    if(this._selectedBreed[col]===idx){this._selectedBreed[col]=null;}
    else{this._selectedBreed[col]=idx;}
    document.querySelectorAll(`[data-bcol="${col}"]`).forEach(e=>e.classList.remove('selected'));
    if(this._selectedBreed[col]!==null)
      document.querySelector(`[data-bcol="${col}"][data-bidx="${this._selectedBreed[col]}"]`)?.classList.add('selected');
    this.refresh('breed', true);
  },
  // Cheap signature of everything the breed panel's markup depends on (except countdown text).
  _breedSignature(gs){
    const br=gs.breedRoom||{};
    if(br.fishA||br.fishB){
      const fd=d=>d?`${d.type}.${d.gender}.${d.generation||1}.${d.colorVariant||''}`:'-';
      return ['room',fd(br.fishA),fd(br.fishB),
        (br.eggs||[]).map(e=>`${e.hatched?1:0}@${e.hatchAt}`).join(','),
        (br.fry||[]).map(f=>`${f.type}:${f.fedCount||0}`).join(','),
        gs.inventory?.brine_shrimp||0].join('|');
    }
    const M=GROWTH_STAGES[1].minAge;
    const tankable=gs.tankFish.filter(f=>f.def.tankable);
    return ['sel',tankable.map(f=>`${f.id}${(f.age||0)<M?'i':''}${f.colorVariant||''}`).join(','),
      this._selectedBreed.a,this._selectedBreed.b].join('|');
  },
  // Update countdown texts in place (no DOM rebuild → taps/hover are never lost).
  _breedTick(el){
    const now=Date.now();
    el.querySelectorAll('[data-since]').forEach(s=>{ s.textContent=`${Math.floor((now-Number(s.dataset.since))/60000)}分钟`; });
    el.querySelectorAll('[data-hatch]').forEach(s=>{
      const rem=Math.max(0,Math.ceil((Number(s.dataset.hatch)-now)/60000));
      s.textContent=rem>0?`约${rem}分钟后孵化`:'即将孵化！';
    });
    el.querySelectorAll('[data-wait-from]').forEach(s=>{
      const w=Math.max(0,10-Math.floor((now-Number(s.dataset.waitFrom))/60000));
      s.textContent=w>0?`预计${w}分钟后可能出现`:'';
    });
  },
  _breed(gs, force){
    const el=this._c('breed'); let html='';
    const sig=this._breedSignature(gs);
    if(!force && sig===this._breedSig && el.childElementCount){ this._breedTick(el); return; }
    this._breedSig=sig;
    const br=gs.breedRoom||{};
    if(br.fishA||br.fishB){
      // Show breeding room status
      html+=`<div class="breed-room-status">
        <div class="brs-header">🌿 繁育室进行中 <span class="brs-time" data-since="${br.since||Date.now()}"></span></div>
        <div class="brs-fish">`;
      const fishCard=(data,which)=>{
        if(!data) return `<div class="brs-fish-slot empty">空置</div>`;
        const def=FISH_TYPES[data.type];
        return `<div class="brs-fish-card">
          <div style="display:flex;align-items:center;gap:6px">
            <div style="width:36px;height:28px;flex-shrink:0;overflow:hidden;display:flex;align-items:center;justify-content:center">${this._fishThumb(data.type,data.colorVariant||'normal')}</div>
            <div class="brs-fish-name">${def?.name||'?'}<span class="gender-badge gender-${data.gender||'M'}">${data.gender==='F'?'♀':'♂'}</span></div>
          </div>
          <button class="btn-small btn-secondary" onclick="Game.returnFromBreedRoom('${which}')">取回</button>
        </div>`;
      };
      html+=fishCard(br.fishA,'a')+fishCard(br.fishB,'b');
      html+=`</div>`;
      if(br.eggs&&br.eggs.length){
        html+=`<div class="brs-eggs">🥚 ${br.eggs.length} 枚鱼卵正在孵化中`;
        br.eggs.forEach((e,i)=>{
          html+=`<div class="brs-egg-row">卵 ${i+1}：<span data-hatch="${e.hatchAt}"></span></div>`;
        });
        html+='</div>';
      } else if(!(br.fry&&br.fry.length)){
        html+=`<div class="brs-hint">水草上还没有鱼卵...<span data-wait-from="${br.lastEggTime||br.since||Date.now()}"></span></div>`;
      }
      // Fry section
      if(br.fry&&br.fry.length){
        const hasBrine=(gs.inventory?.brine_shrimp||0)>0;
        html+=`<div class="brs-fry-section"><div class="brs-fry-header">🐟 鱼苗 ×${br.fry.length}　<small style="color:var(--text-dim)">丰年虾×${gs.inventory?.brine_shrimp||0}</small></div>`;
        br.fry.forEach((fry,i)=>{
          const def=FISH_TYPES[fry.type];
          const pct=Math.min((fry.fedCount||0)/5*100,100);
          const pctLabel=`${fry.fedCount||0}/5`;
          html+=`<div class="brs-fry-row">
            <span class="brs-fry-icon">🐟</span>
            <span class="brs-fry-name">${def?.name||'?'}</span>
            <div class="brs-fry-bar"><div class="progress-bar" style="width:52px"><div class="progress-fill" style="width:${pct}%"></div></div><span class="brs-fry-cnt">${pctLabel}</span></div>
            <button class="btn-tiny${hasBrine?'':' disabled'}" ${hasBrine?`onclick="Game.feedFry(${i})"`:'disabled'}>🦐喂</button>
          </div>`;
        });
        if(!hasBrine) html+=`<div style="font-size:10px;color:#f5a623;margin-top:2px">⚠ 丰年虾不足，请在商店购买</div>`;
        html+='</div>';
      }
      html+=`<button class="btn-breed" onclick="Game.switchScene('breed')">进入繁育室 🔍</button>`;
      html+='</div>';
    } else {
      // Fish selector
      const tankable=gs.tankFish.filter(f=>f.def.tankable);
      if(tankable.length<2){html+=`<div class="empty-state">鱼缸中需要至少 2 条鱼<br><small>只有可放缸的鱼才能繁育</small></div>`;}
      else{
        html+='<div class="breed-header">选择两条鱼送入繁育室</div><div class="breed-select">';
        ['a','b'].forEach(col=>{
          html+=`<div class="breed-col" data-col="${col}"><div class="breed-col-title">鱼 ${col.toUpperCase()}</div>`;
          html+=tankable.map((f,i)=>{
            const vbadge=f.colorVariant&&f.colorVariant!=='normal'?`<span class="variant-badge variant-${f.colorVariant}" style="font-size:8px;padding:1px 4px">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
            const gicon=`<span class="gender-badge gender-${f.gender||'M'}">${f.gender==='F'?'♀':'♂'}</span>`;
            const isImmature=(f.age||0)<GROWTH_STAGES[1].minAge;
            const immatureBadge=isImmature?`<span style="font-size:9px;color:#f5a623;background:rgba(245,166,35,0.18);border-radius:4px;padding:1px 4px;border:1px solid rgba(245,166,35,0.4)">幼鱼</span>`:'';
            const clickAttr=isImmature?'title="幼鱼无法繁育" style="opacity:0.45;pointer-events:none"':`onclick="UIManager.selectBreed('${col}',${i})"`;
            const bfThumb=`<div style="width:36px;height:28px;flex-shrink:0;display:flex;align-items:center;justify-content:center;overflow:hidden">${this._fishThumb(f.type,f.colorVariant||'normal')}</div>`;
            return `<div class="breed-fish-option" data-bcol="${col}" data-bidx="${i}" ${clickAttr}><div style="display:flex;align-items:center;gap:5px">${bfThumb}<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:center"><span class="bf-name">${f.def.name}${gicon}${immatureBadge}</span><span style="display:flex;align-items:center;gap:3px">${vbadge}<span style="color:${RARITY_COLORS[f.def.rarity]}">●</span></span></div>${_geneBarHTML(f.genes,true)}</div></div></div>`;
          }).join('');
          html+='</div>'; if(col==='a')html+='<div class="breed-divider">×</div>';
        });
        html+='</div>';
        const selA=this._selectedBreed.a, selB=this._selectedBreed.b;
        if(selA!==null&&selB!==null&&tankable[selA]&&tankable[selB]){
          const gA=tankable[selA].genes||assignGenes(tankable[selA].def.rarity);
          const gB=tankable[selB].genes||assignGenes(tankable[selB].def.rarity);
          const compat=getSpeciesCompatibility(tankable[selA].type,tankable[selB].type);
          const season=getCurrentSeason(); const sc=SEASON_CONFIG[season];
          const approxMin=Math.round(10*sc.intervalMult*compat.intervalMult);
          html+=`<div class="breed-compat-row" style="border-color:${compat.color}">
            <span class="bce">${compat.emoji}</span>
            <span class="bcl" style="color:${compat.color}">${compat.label}</span>
            <span class="bcm">${sc.icon}${sc.name}季 · 约${approxMin}分钟/次</span>
          </div>`;
          html+=_breedLocusHTML(gA,gB);
          html+=_breedVariantPreviewHTML(gA,gB);
          html+=`<button class="btn-breed" onclick="Game.moveToBreedRoom(${selA},${selB})">送入繁育室 🌿</button>`;
        } else {
          html+='<button class="btn-breed" disabled style="opacity:0.4">请选择左右各一条鱼</button>';
        }
      }
    }
    // Save breed-col scroll positions before overwriting innerHTML
    const prevScrollA = el.querySelector('.breed-col[data-col="a"]')?.scrollTop ?? 0;
    const prevScrollB = el.querySelector('.breed-col[data-col="b"]')?.scrollTop ?? 0;
    el.innerHTML=html;
    this._breedTick(el);
    // Restore scroll positions so a rebuild doesn't snap user back to top
    const colEls = el.querySelectorAll('.breed-col');
    if(colEls[0]) colEls[0].scrollTop = prevScrollA;
    if(colEls[1]) colEls[1].scrollTop = prevScrollB;
    ['a','b'].forEach(col=>{
      if(this._selectedBreed[col]!==null)
        document.querySelector(`[data-bcol="${col}"][data-bidx="${this._selectedBreed[col]}"]`)?.classList.add('selected');
    });
  },
  _codex(gs){
    const el=this._c('codex');
    const total=Object.keys(FISH_TYPES).length;
    const found=Object.keys(gs.collection).length;
    const completed=Object.keys(gs.completedSpecies||{}).length;
    const cv=gs.collectionVariants||{};
    const cs=gs.completedSpecies||{};
    let html=`<div class="codex-book-header">
      <div class="codex-book-title">📖 收集册</div>
      <div class="codex-book-stats">
        <span class="cbs-item">已发现 <b>${found}</b>/<b>${total}</b> 种</span>
        <span class="cbs-sep">·</span>
        <span class="cbs-item">全收集 <b>${completed}</b> 种</span>
        <span class="cbs-sep">·</span>
        <span class="cbs-pearl">🐚 ${gs.pearls||0}</span>
      </div>
    </div><div class="codex-book-grid">`;
    for(const [id,def] of Object.entries(FISH_TYPES)){
      const got=!!gs.collection[id];
      const isComplete=!!cs[id];
      const available=getVariantsForRarity(def.rarity);
      const variantCount=available.filter(v=>cv[`${id}_${v}`]).length;
      const dotsHTML=Object.keys(VARIANT_DOT_COLORS).map(v=>{
        const lit=!!cv[`${id}_${v}`];
        const avail=available.includes(v);
        const col=VARIANT_DOT_COLORS[v];
        if(!avail) return `<span class="vdot vdot-na" title="${COLOR_VARIANT_LABELS[v]||v}"></span>`;
        return `<span class="vdot ${lit?'vdot-lit':'vdot-dim'}" style="${lit?`background:${col};box-shadow:0 0 5px ${col}`:''}" title="${COLOR_VARIANT_LABELS[v]||v}"></span>`;
      }).join('');
      html+=`<div class="codex-species-card ${got?'':'card-locked'} ${isComplete?'card-complete':''}" ${got?`onclick="UIManager._codexDetail(${id})"`:''}>
        ${isComplete?'<div class="species-complete-badge">✦ 全收集</div>':''}
        <div class="codex-species-thumb">${got?this._fishThumb(id):this._fishSilhouette(id)}</div>
        <div class="codex-species-name" style="${got?`color:${RARITY_COLORS[def.rarity]}`:'color:var(--text-locked)'}">${got?def.name:'???'}</div>
        <div class="vdots-row">${dotsHTML}</div>
        ${got?`<div class="variant-prog">${variantCount}/${available.length}</div>`:''}
      </div>`;
    }
    el.innerHTML=html+'</div>';
  },
  _codexDetail(typeId){
    const gs=Game.state; if(!gs)return;
    const def=FISH_TYPES[typeId]; if(!def)return;
    const el=this._c('codex');
    const cv=gs.collectionVariants||{};
    const cs=gs.completedSpecies||{};
    const isComplete=!!cs[typeId];
    const available=getVariantsForRarity(def.rarity);

    const variantPanels=Object.keys(_CV_WEIGHTS).map(v=>{
      const lit=!!cv[`${typeId}_${v}`];
      const avail=available.includes(v);
      const col=VARIANT_DOT_COLORS[v]||'#888';
      const label=COLOR_VARIANT_LABELS[v]||v;
      if(!avail) return `<div class="variant-panel variant-na"><div class="vp-dot" style="background:transparent;border:1px dashed var(--text-locked)"></div><div class="vp-label" style="color:var(--text-locked)">${label}</div><div class="vp-na-note">不适用</div></div>`;
      return `<div class="variant-panel ${lit?'variant-found':'variant-missing'}">
        <div class="vp-preview ${lit?'':'vp-silhouette'}" style="${lit?`box-shadow:0 0 8px ${col}`:''}">
          <canvas id="cdx-fish-${typeId}-${v}" width="60" height="48"></canvas>
          ${!lit?'<div class="vp-fog"></div>':''}
        </div>
        <div class="vp-dot" style="background:${lit?col:'transparent'};border:1px solid ${lit?col:'var(--text-locked)'};${lit?`box-shadow:0 0 4px ${col}`:''}"></div>
        <div class="vp-label" style="color:${lit?col:'var(--text-locked)'}">${label}</div>
        ${lit?'':`<div class="vp-unknown">?</div>`}
      </div>`;
    }).join('');

    el.innerHTML=`<div class="codex-detail">
      <button class="codex-back-btn" onclick="UIManager.refresh('codex')">← 返回</button>
      <div class="codex-detail-header">
        <div class="codex-detail-thumb">${this._fishPortrait(typeId)}</div>
        <div class="codex-detail-info">
          <div class="codex-detail-name" style="color:${RARITY_COLORS[def.rarity]}">${def.name}</div>
          <div class="codex-detail-rarity">● ${def.rarity}</div>
          <div class="codex-detail-desc">${def.desc}</div>
          ${isComplete?'<div class="codex-detail-badge">✦ 全收集完成</div>':''}
        </div>
      </div>
      <div class="codex-detail-subtitle">花纹收集 <span style="color:var(--accent-cyan)">${available.filter(v=>cv[`${typeId}_${v}`]).length}/${available.length}</span></div>
      <div class="codex-variant-grid">${variantPanels}</div>
    </div>`;

    // Render fish into canvases for found variants
    requestAnimationFrame(()=>{
      for(const v of Object.keys(_CV_WEIGHTS)){
        if(!cv[`${typeId}_${v}`]) continue;
        const c=document.getElementById(`cdx-fish-${typeId}-${v}`); if(!c)continue;
        const ctx=c.getContext('2d'), W=c.width, H=c.height;
        ctx.clearRect(0,0,W,H);
        const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.6);
        bg.addColorStop(0,'rgba(12,30,60,0.92)'); bg.addColorStop(1,'rgba(4,8,24,0.98)');
        ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
        const f=new Fish(typeId); f.colorVariant=v; f.birthScale=1; f.age=99999;
        f.x=W/2; f.y=H/2; f.baseY=H/2; f.wobble=0; f.wobblePhase=0; f.glowPulse=Math.PI;
        f.facing=1; drawFish(ctx,f,0);
      }
    });
  },
  _save(gs){
    const el=this._c('save'), saves=SaveSystem.getAll(); let html='';
    for(let i=1;i<=3;i++){
      const s=saves[i];
      if(s) html+=`<div class="save-slot filled"><div class="save-info"><div class="save-name">${s.name}</div><div class="save-date">${s.date}</div><div class="save-stats">🐟${s.data.tankFish.length} · 图鉴${Object.keys(s.data.collection).length}/${Object.keys(FISH_TYPES).length} · 🪙${s.data.coins||0}</div></div><div class="save-actions"><button class="btn-small" onclick="Game.loadSave(${i})">读取</button><button class="btn-small btn-danger" onclick="Game.delSave(${i})">删除</button></div></div>`;
      else html+=`<div class="save-slot empty"><div class="save-empty-label">— 空档位 ${i} —</div><button class="btn-small" onclick="Game.save(${i})">存入此档</button></div>`;
    }
    html+=`<div class="save-manual"><input type="text" id="save-name-input" placeholder="自定义存档名称…" maxlength="20" class="save-input"><div class="save-slot-buttons">${[1,2,3].map(i=>`<button class="btn-small" onclick="Game.saveNamed(${i})">存档${i}</button>`).join('')}</div></div>`;
    el.innerHTML=html;
  },
  _settings(gs){
    const el=this._c('settings');
    const sOn=AudioManager.enabled, mOn=AudioManager.musicEnabled;
    el.innerHTML=`
    <div class="settings-section"><div class="settings-title">声音设置</div>
      <div class="settings-row"><span>全部声音</span><button class="audio-toggle ${sOn?'on':'off'}" onclick="UIManager.toggleAudio('sound')">${sOn?'🔊 开':'🔇 关'}</button></div>
      <div class="settings-row"><span>背景音乐</span><button class="audio-toggle ${mOn&&sOn?'on':'off'}" onclick="UIManager.toggleAudio('music')">${mOn?'🎵 开':'🎵 关'}</button></div>
    </div>
    <div class="settings-section"><div class="settings-title">画面</div>
      <div class="settings-row"><span>观赏模式<small class="settings-hint">隐藏界面，只看鱼缸</small></span><button class="audio-toggle off" onclick="UIManager.toggleObsMode()">👁 进入</button></div>
    </div>
    <div class="settings-section"><div class="settings-title">主题包</div><div class="theme-list">
      <div class="theme-item active"><div class="theme-preview default-theme"></div><div class="theme-name">默认深海</div></div>
      <div class="theme-item locked"><div class="theme-preview retro-theme">🔒</div><div class="theme-name">怀旧复古</div><div class="theme-badge">即将推出</div></div>
      <div class="theme-item locked"><div class="theme-preview oil-theme">🔒</div><div class="theme-name">油画风格</div><div class="theme-badge">即将推出</div></div>
    </div></div>
    <div class="settings-section"><div class="settings-title">成就</div><div class="achievements-list">
      ${Object.values(gs.achievements).map(a=>`<div class="achievement-item">🏆 ${a.name}<small> ${a.date}</small></div>`).join('')||'<div class="empty-state" style="padding:8px">暂无成就</div>'}
    </div></div>
    <div class="settings-section"><div class="settings-title">统计</div><div class="stats-list">
      <div>金币：${gs.coins}🪙 · 珍珠：${gs.pearls||0}🐚</div>
      <div>捕捞：${gs.stats.caught}次</div><div>繁育：${gs.stats.bred}次</div><div>放生：${gs.stats.released}次</div>
      <div>今日被动收益：${gs.dailyIncome}/${PASSIVE_DAILY_CAP}🪙</div>
    </div></div>`;
  },
  toggleAudio(type){
    if(type==='sound') AudioManager.toggle(); else AudioManager.toggleMusic();
    this.updateSoundBtn();
    if(this.active==='settings') this.refresh('settings');
  },
  updateSoundBtn(){
    const btn=document.getElementById('hud-sound-btn');
    if(btn) btn.textContent=AudioManager.enabled?(AudioManager.musicEnabled?'🔊':'🔔'):'🔇';
  },
  _libraryTab: 'all',
  setLibTab(tab){ this._libraryTab=tab; this.refresh('library'); },
  _library(gs){
    const el=this._c('library');
    const allFish=[
      ...gs.tankFish.map((f,i)=>({f,loc:'tank',idx:i})),
      ...gs.basket.map((f,i)=>({f,loc:'basket',idx:i})),
    ];
    const shown=this._libraryTab==='all'?allFish:allFish.filter(x=>x.loc===this._libraryTab);
    const counts={all:allFish.length,tank:gs.tankFish.length,basket:gs.basket.length};
    const tabLabels={all:'全部',tank:'鱼缸',basket:'鱼篮'};
    const tabsHTML=['all','tank','basket'].map(t=>`<button class="lib-tab${t===this._libraryTab?' active':''}" onclick="UIManager.setLibTab('${t}')">${tabLabels[t]}<span class="lib-count"> ${counts[t]}</span></button>`).join('');
    let html=`<div class="lib-tabs">${tabsHTML}</div>`;
    if(!shown.length){html+=`<div class="empty-state">这里没有鱼</div>`;}
    else {
      html+=`<div class="lib-list">`;
      html+=shown.map(({f,loc,idx})=>{
        const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
        const bs=f.birthScale||0.6, gs2=bs+(1-bs)*Math.min((f.age||0)/7200,1), pct=Math.round(gs2*100);
        const vl=f.colorVariant&&f.colorVariant!=='normal'?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
        const ll=loc==='tank'?`<span class="loc-badge loc-tank">鱼缸</span>`:`<span class="loc-badge loc-basket">鱼篮</span>`;
        let acts='';
        if(loc==='tank'){
          acts+=`<button class="btn-small btn-secondary" onclick="UIManager.fishAct('fromTank',${f.id},this)">移出</button>`;
        } else {
          if(f.def.tankable) acts+=`<button class="btn-small" onclick="UIManager.fishAct('toTank',${f.id},this)">入缸</button>`;
          acts+=`<button class="btn-sell" onclick="UIManager.fishAct('sell',${f.id},this)">卖 ${price}🪙</button>`;
          acts+=`<button class="btn-small btn-secondary" onclick="UIManager.fishAct('release',${f.id},this)">放生</button>`;
        }
        const lvXp=f.level<5?`<div class="fish-xp-bar"><div class="fish-xp-fill" style="width:${Math.round((f.xp||0)/FISH_XP_THRESHOLDS[f.level-1]*100)}%"></div></div>`:f.level>=5?`<div class="fish-xp-bar fish-xp-maxed"><div class="fish-xp-fill" style="width:100%"></div></div>`:'';
        const tame=f.tameness||0;
        const tameLabel=tame>=80?'亲密':tame>=60?'亲昵':tame>=30?'熟悉':'生疏';
        const tameBar=loc==='tank'?`<div class="fish-tame-bar" title="亲昵度 ${tame}%"><div class="fish-tame-fill" style="width:${tame}%"></div><span class="fish-tame-label">${tameLabel}</span></div>`:'';
        const detailBtn=`<button class="btn-small btn-detail" onclick="Game.showFishDetail('${loc}',${idx})">详情</button>`;
        const lvBadge=f.level>=5?`<span class="level-badge level-badge-max">MAX</span>`:f.level>1||loc==='tank'?`<span class="level-badge">Lv.${f.level}</span>`:'';
        return `<div class="lib-fish-row"><div class="fish-icon" style="box-shadow:0 0 8px ${f.def.glow}">${this._fishThumb(f.type,f.colorVariant||'normal')}</div><div class="fish-info"><div class="fish-name">${f.def.name}${vl}<span class="fish-age-badge ${stage.badgeClass}">${stage.label}</span>${ll}${lvBadge}</div><div class="fish-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div><div class="fish-sell-price">体型 ${pct}% · 售价 ${price}🪙</div>${loc==='tank'?lvXp:''}${tameBar}</div><div class="fish-actions">${acts}${detailBtn}</div></div>`;
      }).join('');
      html+=`</div>`;
      if(gs.basket.length>0){
        html+=`<div class="lib-bulk"><button class="btn-small" onclick="UIManager.bulkAct('sell',this)">鱼篮全卖</button><button class="btn-small btn-secondary" onclick="UIManager.bulkAct('release',this)">鱼篮全放</button></div>`;
      }
    }
    el.innerHTML=html;
  },
  _updateStaminaBar(gs){
    const bar=document.getElementById('stamina-fill');
    const txt=document.getElementById('stamina-txt');
    if(!bar||!txt) return;
    const pct=Math.round(gs.stamina??100);
    bar.style.width=pct+'%';
    bar.style.background=pct>60?'linear-gradient(90deg,#43c9a0,#7de87d)':pct>25?'linear-gradient(90deg,#f5a623,#f7c948)':'linear-gradient(90deg,#e05555,#f08060)';
    const tod=getCurrentTimeOfDay(); const tc=TIME_CONFIG[tod];
    const drainLabel = tc.staminaDrain>1 ? ` ${tc.icon}×${tc.staminaDrain}` : '';
    txt.textContent=pct+'%'+drainLabel;
    // Sleep button glows at night or low stamina
    const sleepBtn=document.getElementById('sleep-btn');
    if(sleepBtn){ sleepBtn.classList.toggle('sleep-btn-glow', tod==='night'||pct<=25); }
  },
  updateHUD(){
    const gs=Game.state; if(!gs)return;
    document.getElementById('hud-fish-count').textContent=gs.tankFish.length;
    const stackTotal=Object.values(gs.stacks||{}).reduce((s,c)=>s+c,0);
    document.getElementById('hud-basket-count').textContent=gs.basket.length+(stackTotal?`+${stackTotal}`:'');
    document.getElementById('hud-collection').textContent=`${Object.keys(gs.collection).length}/${Object.keys(FISH_TYPES).length}`;
    document.getElementById('hud-coins').textContent=gs.coins;
    const pearlEl=document.getElementById('hud-pearls');
    if(pearlEl) pearlEl.textContent=gs.pearls||0;
    // Update feed FAB counts
    const fcFood=document.getElementById('feed-count-food');
    const fcShrimp=document.getElementById('feed-count-shrimp');
    if(fcFood)   fcFood.textContent  = `×${gs.inventory?.fish_food||0}`;
    if(fcShrimp) fcShrimp.textContent= `×${gs.inventory?.brine_shrimp||0}`;
    this._updateStaminaBar(gs);
    this._updateEnvStrip();
  },

  _updateEnvStrip(){
    const season=getCurrentSeason(), sc=SEASON_CONFIG[season];
    const weather=getCurrentWeather(), wt=WEATHER_TYPES[weather];
    const tod=getCurrentTimeOfDay(), tc=TIME_CONFIG[tod];
    const hh=String(getGameHour()).padStart(2,'0'), mm=String(getGameMinute()).padStart(2,'0');
    const se=document.getElementById('env-season');
    const we=document.getElementById('env-weather');
    const te=document.getElementById('env-time');
    const ce=document.getElementById('env-clock');
    // Icon + label split so .env-label can be hidden on narrow screens
    if(se) se.innerHTML=`${sc.icon}<span class="env-label"> ${sc.name}</span>`;
    if(we) we.innerHTML=`${wt.icon}<span class="env-label"> ${wt.name}</span>`;
    if(te){ te.innerHTML=`${tc.icon}<span class="env-label"> ${tc.name}</span>`; te.style.color=tod==='night'?'#b0aaff':tod==='evening'?'#ffb07a':'#c8e8ff'; }
    if(ce) ce.textContent=`${hh}:${mm}`;
    const pop=document.getElementById('env-pop');
    if(pop && !pop.classList.contains('hidden')){
      pop.innerHTML=`<div class="env-pop-row"><span class="env-pop-ic">${sc.icon}</span><span class="env-pop-k">季节</span><span class="env-pop-v">${sc.name}季</span></div>
        <div class="env-pop-row"><span class="env-pop-ic">${wt.icon}</span><span class="env-pop-k">天气</span><span class="env-pop-v">${wt.name}</span></div>
        <div class="env-pop-row"><span class="env-pop-ic">${tc.icon}</span><span class="env-pop-k">时段</span><span class="env-pop-v">${tc.name} · ${hh}:${mm}</span></div>
        ${tc.staminaDrain>1?`<div class="env-pop-note">此时段捕捞体力消耗 ×${tc.staminaDrain}</div>`:''}`;
    }
  },

  // ── City map ──────────────────────────────────────────────
  updateCityUI(){
    const gs=Game.state; if(!gs)return;
    const lv=getExplorationLevel(gs.score);
    const next=getNextLevel(gs.score);
    const scoreEl=document.getElementById('city-score');
    const levelEl=document.getElementById('city-level');
    const xpFill=document.getElementById('city-xp-fill');
    const nextEl=document.getElementById('city-next-level');
    if(scoreEl) scoreEl.textContent=gs.score;
    if(levelEl) levelEl.textContent=lv.name;
    if(xpFill){
      const pct=next?Math.round((gs.score-lv.minScore)/(next.minScore-lv.minScore)*100):100;
      xpFill.style.width=pct+'%';
    }
    if(nextEl) nextEl.textContent=next?`下一等级：${next.name} (${next.minScore})`:lv.name==='?'?'满级':'已满级';
  },

  _refreshZoneView(gs){
    const map=document.getElementById('zone-water-map'); if(!map)return;
    const ZONE_THEMES={
      river:   {bg:'linear-gradient(150deg,#1e7a34 0%,#0e3a18 60%,#061408 100%)',border:'#3de87a',glow:'rgba(61,232,122,0.5)',icon:'🌿', br:'44% 56% 52% 48% / 50% 44% 56% 50%'},
      coastal: {bg:'linear-gradient(150deg,#1e6e8a 0%,#0d3e60 60%,#041828 100%)',border:'#4ac8f0',glow:'rgba(74,200,240,0.5)',icon:'🏖️', br:'48% 52% 46% 54% / 42% 58% 42% 58%'},
      ocean:   {bg:'linear-gradient(150deg,#0e2460 0%,#040e30 60%,#010510 100%)',border:'#3a9ce0',glow:'rgba(58,156,224,0.6)',icon:'🌊', br:'40% 60% 55% 45% / 52% 48% 52% 48%'},
      polar:   {bg:'linear-gradient(150deg,#1e3e68 0%,#0e2040 60%,#060c1e 100%)',border:'#a0d8f8',glow:'rgba(160,216,248,0.45)',icon:'🧊', br:'52% 48% 50% 50% / 46% 54% 46% 54%'},
      mangrove:{bg:'linear-gradient(150deg,#0e3018 0%,#061808 60%,#020804 100%)',border:'#38d068',glow:'rgba(56,208,104,0.35)',icon:'🌴', br:'46% 54% 48% 52% / 54% 46% 54% 46%'},
      tropical:{bg:'linear-gradient(150deg,#0e3840 0%,#041e28 60%,#021018 100%)',border:'#22d4b0',glow:'rgba(34,212,176,0.5)',icon:'🐠', br:'50% 50% 54% 46% / 48% 52% 48% 52%'},
      deep:    {bg:'linear-gradient(150deg,#180a38 0%,#0a0420 60%,#04020e 100%)',border:'#b060e8',glow:'rgba(176,96,232,0.45)',icon:'🔦', br:'48% 52% 46% 54% / 50% 50% 52% 48%'},
    };
    const bgSrc=ASSETS.backgrounds.zone_map_bg;
    map.style.backgroundImage=imgReady(bgSrc)?`url(${bgSrc})`:'none';
    map.style.backgroundSize='cover';
    map.style.backgroundPosition='center';
    let html=FISHING_ZONES.map(z=>{
      const pos=ZONE_MAP_POS[z.id]; const th=ZONE_THEMES[z.id]; if(!pos||!th)return'';
      const comingSoon=z.locked;
      const unlocked=!comingSoon&&gs.unlockedZones.includes(z.id);
      const isCurrent=unlocked&&z.id===gs.currentZone;
      const onclick=unlocked?`onclick="Game.goToZone('${z.id}')"`
        :!comingSoon?`onclick="Game.notify('需要 ${z.unlockScore} 探索分解锁','warning')"`:'' ;
      const borderCol=(comingSoon||!unlocked)?'rgba(70,70,70,0.2)':th.border;
      const glowVal=unlocked&&!comingSoon?`0 0 12px ${th.glow},0 0 24px ${th.glow}`:'none';
      const fishTags=unlocked&&z.fishPool.length
        ?z.fishPool.slice(0,4).map(id=>FISH_TYPES[id]).filter(Boolean)
          .map(d=>`<span class="zbfish" style="color:${RARITY_COLORS[d.rarity]}" title="${d.name}">●</span>`).join(''):'';
      return `<div class="zone-blob${isCurrent?' zone-blob-current':''}${!unlocked?' zone-blob-locked':''}" style="left:${pos.x}%;top:${pos.y}%;width:${pos.w}%;height:${pos.h}%;background:${th.bg};border-color:${borderCol};box-shadow:${glowVal};border-radius:${th.br}" ${onclick}>
        <div class="zone-blob-icon">${th.icon}</div>
        <div class="zone-blob-name">${z.name}</div>
        <div class="zone-blob-sub">${comingSoon?'即将开放':!unlocked?`🔒 ${z.unlockScore}`:z.sub}</div>
        ${fishTags?`<div class="zone-blob-fish">${fishTags}</div>`:''}
      </div>`;
    }).join('');
    // Global sailing boat positioned at current zone
    const curPos=ZONE_MAP_POS[gs.currentZone];
    // Anchor stays at the zone centre (Game.goToZone animates centre→centre); margin-left (a % of the
    // map width) shifts the icon to the zone's right edge so it never covers the zone name.
    if(curPos) html+=`<div id="zone-boat-global" style="left:${curPos.x+curPos.w/2}%;top:${curPos.y+curPos.h/2}%;margin-left:${curPos.w/2}%">⛵</div>`;
    map.innerHTML=html;
  },

  // ── Shop scene ────────────────────────────────────────────
  _renderShop(gs){
    const shelves=document.getElementById('shop-shelves'); if(!shelves)return;
    const row1=SHOP_ITEMS.slice(0,3), row2=SHOP_ITEMS.slice(3);
    const itemHTML=item=>{
      const owned=gs.inventory[item.id]||0, full=owned>=item.maxOwn;
      const canAfford=gs.coins>=item.price;
      return `<div class="shelf-item${full?' shelf-full':''}">
        <div class="shelf-item-icon">${item.icon}</div>
        <div class="shelf-item-name">${item.name}${owned?`<span class="owned-tag">×${owned}</span>`:''}</div>
        <div class="shelf-item-price">${item.price}🪙</div>
        <div class="shelf-item-desc">${item.desc}</div>
        <button class="btn-small${full||!canAfford?' disabled':''}" ${full||!canAfford?'disabled':''}
          onclick="Game.buyShopItem('${item.id}')">${full?'已满':canAfford?'购买':'不足'}</button>
      </div>`;
    };
    const pearlItemHTML=item=>{
      const owned=gs.inventory[item.id]||0, full=item.maxOwn===0||(item.maxOwn>0&&owned>=item.maxOwn);
      const canAfford=(gs.pearls||0)>=item.price;
      const comingSoon=item.maxOwn===0;
      return `<div class="shelf-item shelf-item-pearl${full?' shelf-full':''}${comingSoon?' shelf-coming':''}">
        <div class="shelf-item-icon">${item.icon}</div>
        <div class="shelf-item-name">${item.name}${owned&&!comingSoon?`<span class="owned-tag">×${owned}</span>`:''}</div>
        <div class="shelf-item-price" style="color:#ffd43b">${item.price}🐚</div>
        <div class="shelf-item-desc">${item.desc}</div>
        <button class="btn-small${full||!canAfford||comingSoon?' disabled':''}" ${full||!canAfford||comingSoon?'disabled':''}
          onclick="Game.buyShopItemPearl('${item.id}')">${comingSoon?'敬请期待':full?'已购':canAfford?'购买':'不足'}</button>
      </div>`;
    };
    const top=shelves.scrollTop;
    shelves.innerHTML=`
      <div class="shelf-row">${row1.map(itemHTML).join('')}<div class="shelf-plank"></div></div>
      <div class="shelf-row">${row2.map(itemHTML).join('')}<div class="shelf-plank"></div></div>
      <div class="pearl-shelf-divider"><span>🐚 珍珠商品</span></div>
      <div class="shelf-row shelf-row-pearl">${SHOP_ITEMS_PEARL.map(pearlItemHTML).join('')}<div class="shelf-plank shelf-plank-pearl"></div></div>`;
    shelves.scrollTop=top;
    requestAnimationFrame(()=>this._updScrollCue(shelves));
    const speech=document.getElementById('shopkeeper-speech');
    if(speech){
      const owned=Object.values(gs.inventory).reduce((a,b)=>a+b,0);
      speech.textContent=owned===0?'欢迎！今天有什么需要？':owned<3?'老顾客了！还有什么要买？':'什么都买了，真是大客户！';
    }
    this._updateTimers();
  },

  // ── Aqua market scene ────────────────────────────────────
  _aquaRaf:null, _aquaFishes:{},

  _renderAqua(gs){
    const floor=document.getElementById('aqua-floor'); if(!floor)return;
    const marketBoard=document.getElementById('aqua-market-board');
    if(marketBoard){
      marketBoard.innerHTML=Object.entries(MARKET_CATS).map(([key,cat])=>{
        const f=getMarketCatFactor(key);
        const arrow=f>1.2?'🔺':f<0.85?'🔻':'➡️';
        const col=f>1.2?'#ff8787':f<0.85?'#74c0fc':'#adb5bd';
        return `<div class="market-row"><span>${cat.icon} ${cat.name}</span><span style="color:${col};font-weight:700">${arrow} ×${f.toFixed(2)}</span></div>`;
      }).join('');
    }
    const stock=_getDailyAquaStock(gs);
    const PRICES={common:15,uncommon:45,rare:150};
    floor.innerHTML=stock.map(item=>{
      const def=FISH_TYPES[item.fishTypeId]; if(!def)return'';
      const bp=PRICES[def.rarity]||99, vm=COLOR_VARIANT_PRICE_MULT[item.colorVariant]||1;
      const price=Math.ceil(bp*vm);
      const vlab=COLOR_VARIANT_LABELS[item.colorVariant]||'普通';
      const isNormal=item.colorVariant==='normal';
      const canAfford=gs.coins>=price;
      return `<div class="fish-bag-card">
        <div class="fish-bag">
          <div class="fish-bag-tie"></div>
          <canvas id="aqua-fish-${def.id}" class="fish-bag-canvas" width="108" height="82"></canvas>
          ${!isNormal?`<div class="bag-variant variant-${item.colorVariant}">${vlab}</div>`:''}
        </div>
        <div class="fish-bag-info">
          <div class="fish-bag-name">${def.name}</div>
          <div class="fish-bag-rarity" style="color:${RARITY_COLORS[def.rarity]}">● ${def.rarity}</div>
          <div class="fish-bag-price">${price}🪙</div>
          <button class="btn-small${canAfford?'':' disabled'}" ${canAfford?'':'disabled'}
            onclick="Game.buyFish(${def.id})">${canAfford?'购买':'不足'}</button>
        </div>
      </div>`;
    }).join('');
    const pearlStock=_getDailyPearlStock(gs);
    const pearlSection=pearlStock.map(item=>{
      const def=FISH_TYPES[item.fishTypeId]; if(!def)return'';
      const vlab=COLOR_VARIANT_LABELS[item.colorVariant]||item.colorVariant;
      const canAfford=(gs.pearls||0)>=item.pricePearl;
      return `<div class="fish-bag-card fish-bag-pearl-card">
        <div class="fish-bag" style="border-color:rgba(255,212,59,0.5);background:rgba(30,20,5,0.8)">
          <div class="fish-bag-tie" style="background:#ffd43b"></div>
          <canvas id="aqua-fish-p${def.id}" class="fish-bag-canvas" width="108" height="82"></canvas>
          <div class="bag-variant variant-${item.colorVariant}">${vlab}</div>
        </div>
        <div class="fish-bag-info">
          <div class="fish-bag-name">${def.name}</div>
          <div class="fish-bag-rarity" style="color:${RARITY_COLORS[def.rarity]}">● ${def.rarity}</div>
          <div class="fish-bag-price" style="color:#ffd43b">${item.pricePearl}🐚</div>
          <button class="btn-small${canAfford?'':' disabled'}" ${canAfford?'':'disabled'}
            onclick="Game.buyPearlFish(${def.id},'${item.colorVariant}')">${canAfford?'购买':'不足'}</button>
        </div>
      </div>`;
    }).join('');
    if(pearlSection) floor.innerHTML+=`<div class="aqua-pearl-divider"><span>🐚 珍珠专属</span></div>${pearlSection}`;
    this._startAquaPreview(gs);
    this._updateTimers();
    requestAnimationFrame(()=>this._updScrollCue(floor));
  },

  _startAquaPreview(gs){
    this._stopAquaPreview();
    const stock=_getDailyAquaStock(gs);
    const pearlStock=_getDailyPearlStock(gs);
    this._aquaFishes={};
    for(const item of [...stock, ...pearlStock.map(i=>({...i, isPearl:true}))]){
      const key=item.isPearl?`p${item.fishTypeId}`:String(item.fishTypeId);
      const f=new Fish(item.fishTypeId); f.colorVariant=item.colorVariant;
      f.birthScale=1; f.age=99999; f.phase=Math.random()*Math.PI*2;
      f.wobblePhase=Math.random()*Math.PI*2; f.glowPulse=Math.random()*Math.PI*2;
      const def=f.def; const cW=108, cH=82;
      f.x=cW/2; f.y=cH/2; f.baseY=cH/2;
      f.vx=def.speed*0.4; f.facing=1; f.targetFacing=1; f.flipT=1;
      this._aquaFishes[key]=f;
    }
    let last=performance.now();
    const loop=()=>{
      this._aquaRaf=requestAnimationFrame(loop);
      const now=performance.now(), dt=Math.min((now-last)/1000,0.05); last=now;
      for(const [tid,f] of Object.entries(this._aquaFishes)){
        const canvas=document.getElementById(`aqua-fish-${tid}`); if(!canvas)continue;
        const ctx=canvas.getContext('2d'), W=canvas.width, H=canvas.height;
        ctx.clearRect(0,0,W,H);
        const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.6);
        bg.addColorStop(0,'rgba(12,30,60,0.94)'); bg.addColorStop(1,'rgba(4,8,24,0.98)');
        ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
        // bubble drift
        f.glowPulse+=dt*1.8; f.wobblePhase+=dt*3.5; f.wobble=Math.sin(f.wobblePhase)*0.07;
        f.phase+=dt;
        // swimming
        f.x+=f.vx*dt*60; f.y=f.baseY+Math.sin(f.phase*0.8)*9;
        const def=f.def;
        if(f.x>W-def.size.w*0.32){f.vx=-Math.abs(f.vx);f.targetFacing=-1;f.flipT=0;}
        if(f.x<def.size.w*0.32) {f.vx= Math.abs(f.vx);f.targetFacing= 1;f.flipT=0;}
        if(f.facing!==f.targetFacing){f.flipT+=dt*5;if(f.flipT>=1){f.flipT=1;f.facing=f.targetFacing;}}
        ctx.save(); ctx.translate(f.x,f.y);
        const maxD=Math.max(def.size.w,def.size.h);
        const sc=Math.min(W,H)*0.48/maxD;
        const sq=f.facing!==f.targetFacing?Math.sin(f.flipT*Math.PI):0;
        ctx.scale(f.facing*(1-sq*0.55)*sc,(1+sq*0.22)*sc);
        const src=ASSETS.fish[`fish_${tid}`];
        if(imgReady(src)){
          ctx.shadowColor=def.glow; ctx.shadowBlur=8;
          ctx.translate(0,f.wobble*def.size.h*0.35);
          ctx.drawImage(_imgs[src],-def.size.w/2,-def.size.h/2,def.size.w,def.size.h);
          ctx.shadowBlur=0;
        } else {
          const fn=FISH_SHAPES[def.shape]||_shapeOval;
          fn(ctx,def,def.size.w,def.size.h,f);
        }
        drawColorVariantOverlay(ctx,f,def.size.w,def.size.h);
        ctx.restore();
      }
    };
    loop();
  },

  _stopAquaPreview(){
    if(this._aquaRaf){cancelAnimationFrame(this._aquaRaf);this._aquaRaf=null;}
    this._aquaFishes={};
  },

  // ── Bounty scene ─────────────────────────────────────────
  _renderBounty(gs){
    const board=document.getElementById('bounty-board'); if(!board)return;
    const orders=_getBounties(gs);
    const speech=document.getElementById('npc-speech');
    if(speech){
      const complete=orders.filter(o=>o.status==='complete').length;
      const claimed=orders.filter(o=>o.status==='claimed').length;
      speech.textContent=claimed===3?'今天的赏金都领完了，明天再来！':
        complete?`已有${complete}个任务完成，快来领奖！`:'今日悬赏已贴出，手脚快点！';
    }
    // Refresh countdown
    const timerEl=document.getElementById('bounty-refresh-timer');
    if(timerEl&&gs.bounties?.refreshAt){
      const rem=Math.max(0,gs.bounties.refreshAt-Date.now());
      const h=Math.floor(rem/3600000),m=Math.floor((rem%3600000)/60000),s=Math.floor((rem%60000)/1000);
      timerEl.textContent=`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    }
    const fb=_getFlashBounty(gs);
    const fbHtml=(()=>{
      if(!fb||fb.status==='claimed') return '';
      const def=FISH_TYPES[fb.fishTypeId]; if(!def) return '';
      const now=Date.now(), rem=Math.max(0,fb.expiresAt-now);
      const hh=Math.floor(rem/3600000), mm=Math.floor((rem%3600000)/60000);
      const prog=fb.progress||0, pct=Math.min(100,Math.round(prog/fb.count*100));
      const isDone=fb.status==='complete';
      const flashAction=isDone
        ?`<button class="btn-small poster-claim-btn" onclick="Game.claimFlashBounty()">领取奖励</button>`
        :`<div class="poster-accepted-tag">进行中</div>`;
      return `<div class="flash-bounty-card${isDone?' flash-done':''}"><div class="flash-header"><span>⚡ 紧急委托</span><span class="flash-timer">${hh}h${String(mm).padStart(2,'0')}m 后刷新</span></div><div class="flash-body"><div class="flash-fish">${this._fishThumb(def.id)}</div><div class="flash-info"><div class="flash-name">${def.name} ×${fb.count}</div><div class="flash-reward">+${fb.reward}🪙 +${fb.pearls}🐚</div><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div><div style="font-size:10px;color:var(--text-dim)">${prog}/${fb.count}</div></div><div class="flash-action">${flashAction}</div></div></div>`;
    })();
    const postersHtml=orders.map((order,i)=>{
      const def=FISH_TYPES[order.fishTypeId];
      const prog=order.progress||0,total=order.count;
      const pct=Math.min(100,Math.round(prog/total*100));
      const isClaimed=order.status==='claimed', isComplete=order.status==='complete';
      const isAccepted=order.status==='accepted';
      const isHard=def.rarity==='rare'||def.rarity==='legendary';
      let actionHTML;
      if(isClaimed) actionHTML='<div class="poster-claimed-stamp">已领取</div>';
      else if(isComplete) actionHTML=`<button class="btn-small poster-claim-btn" onclick="Game.claimBounty(${i})">领取赏金</button>`;
      else if(isAccepted) actionHTML=`<div class="poster-accepted-tag">执行中</div><button class="btn-tiny poster-cancel-btn" onclick="Game.cancelBounty(${i})">取消</button>`;
      else actionHTML=`<button class="btn-small poster-accept-btn" onclick="Game.acceptBounty(${i})">接取任务</button>`;
      return `<div class="wanted-poster${isClaimed?' poster-claimed':isComplete?' poster-complete':isAccepted?' poster-accepted':''}">
        <div class="poster-stamp-area">
          <div class="poster-title">悬 赏 令</div>
          <div class="poster-wanted">WANTED</div>
        </div>
        <div class="poster-portrait">${this._fishPortrait(def.id)}</div>
        <div class="poster-fish-name">${def.name}</div>
        <div class="poster-qty">×${total} 条</div>
        <div class="poster-reward">赏金 ${order.reward}🪙${isHard?' +1🐚':''}</div>
        <div class="poster-prog">
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="poster-prog-txt">${prog}/${total}</span>
        </div>
        ${actionHTML}
      </div>`;
    }).join('');
    board.innerHTML=fbHtml+`<div class="bounty-posters-row">${postersHtml}</div>`;
    requestAnimationFrame(()=>this._updScrollCue(board));
  },

  // ── Shared timer update ───────────────────────────────────
  _updateTimers(){
    const now=new Date(), midnight=new Date(now);
    midnight.setHours(24,0,0,0);
    const rem=Math.max(0,midnight-now);
    const h=Math.floor(rem/3600000), m=Math.floor((rem%3600000)/60000), s=Math.floor((rem%60000)/1000);
    const str=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    ['shop-timer','aqua-timer'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=str;});
    const bt=document.getElementById('bounty-refresh-timer');
    if(bt&&Game.state?.bounties?.refreshAt){
      const rem2=Math.max(0,Game.state.bounties.refreshAt-Date.now());
      const bh=Math.floor(rem2/3600000),bm=Math.floor((rem2%3600000)/60000),bs=Math.floor((rem2%60000)/1000);
      bt.textContent=`${bh}:${String(bm).padStart(2,'0')}:${String(bs).padStart(2,'0')}`;
    }
  },
};
