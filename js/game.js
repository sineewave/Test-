'use strict';
// AquaWorld — Game 主控制器
/* ============================================
   MAIN GAME CONTROLLER
   ============================================ */
const Game = {
  canvas:null, ctx:null, state:null,
  tank:null, fishing:null, scene:'tank', raf:null, last:0,

  init(){
    this.canvas=document.getElementById('game-canvas');
    this.ctx=this.canvas.getContext('2d');
    document.getElementById('viewport').appendChild(this.canvas);
    Viewport.attach(this.canvas); // backing store = CSS box × DPR; scenes use canvas.logicalW/H
    preloadAll(); UIManager.init(); this._showTitle();
  },

  _showTitle(){
    document.getElementById('title-screen').classList.remove('hidden');
    document.getElementById('game-shell').classList.add('hidden');
    _initTitleSlots(); _runTitleAnim(this.canvas, this.ctx);
  },

  newGame(){
    _stopTitleAnim(); this.state=new GameState();
    // 给两条初始稀有鱼（可放入鱼缸）
    this._addTankQuiet(4); this._addTankQuiet(6);
    this._startGame();
  },

  loadSave(slotId){
    const sv=SaveSystem.load(slotId); if(!sv){this.notify('存档不存在','error');return;}
    _stopTitleAnim(); _fishId=0; this.state=new GameState();
    const d=sv.data;
    this.state.tankFish    = d.tankFish.map(f=>{ const fi=new Fish(f.type); fi.age=f.age||0; if(f.birthScale)fi.birthScale=f.birthScale; if(f.colorVariant)fi.colorVariant=f.colorVariant; if(f.gender)fi.gender=f.gender; fi.level=f.level||1; fi.xp=f.xp||0; fi.genes=f.genes||assignGenes(fi.def.rarity); fi.parentA=f.parentA||null; fi.parentB=f.parentB||null; fi.generation=f.generation||1; fi.tameness=f.tameness||0; return fi; });
    this.state.basket      = d.basket.map(f=>{ const fi=new Fish(f.type,'basket'); fi.age=f.age||0; if(f.birthScale)fi.birthScale=f.birthScale; if(f.colorVariant)fi.colorVariant=f.colorVariant; if(f.gender)fi.gender=f.gender; fi.level=f.level||1; fi.xp=f.xp||0; fi.genes=f.genes||assignGenes(fi.def.rarity); fi.parentA=f.parentA||null; fi.parentB=f.parentB||null; fi.generation=f.generation||1; fi.tameness=f.tameness||0; return fi; });
    this.state.collection  = d.collection||{};
    this.state.achievements= d.achievements||{};
    this.state.stats       = d.stats||{caught:0,bred:0,released:0};
    this.state.coins       = d.coins||0;
    this.state.dailyIncome = d.dailyIncome||0;
    this.state.dailyDate   = d.dailyDate||new Date().toDateString();
    if(d.breedRoom) {
      this.state.breedRoom = d.breedRoom;
      if(!this.state.breedRoom.fry) this.state.breedRoom.fry = [];
    } else if(d.breedQueue && d.breedQueue.length) {
      // Migrate old saves: convert first breedQueue entry to breedRoom
      const b = d.breedQueue[0];
      this.state.breedRoom = { fishA:{type:b.typeA,genes:b.genesA,gender:b.genderA||'M',colorVariant:'normal',generation:1,rarity:'uncommon'}, fishB:{type:b.typeB,genes:b.genesB,gender:b.genderB||'F',colorVariant:'normal',generation:1,rarity:'uncommon'}, eggs:[], lastEggTime:0, since:Date.now() };
    }
    this.state.score              = d.score||0;
    this.state.currentZone        = d.currentZone||'river';
    this.state.inventory          = d.inventory||{};
    this.state.bounties           = d.bounties||null;
    this.state.aquaStock          = d.aquaStock||null;
    this.state.unlockedZones      = d.unlockedZones||['river'];
    this.state.pearls             = d.pearls||0;
    this.state.collectionVariants = d.collectionVariants||{};
    this.state.completedSpecies   = d.completedSpecies||{};
    this.state.lastLoginDate      = d.lastLoginDate||null;
    this.state.loginStreak        = d.loginStreak||0;
    this.state.flashBounty        = d.flashBounty||null;
    this.state.stacks             = d.stacks||{};
    this.state.stamina            = d.stamina??100;
    this._startGame(); UIManager.closePanel(); this.notify(`已读取存档：${sv.name}`,'success');
  },

  save(slotId){ SaveSystem.save(slotId,`存档${slotId}`,this.state); UIManager.refresh('save'); this.notify(`已存入档位 ${slotId}`,'success'); },
  saveNamed(slotId){ const n=document.getElementById('save-name-input')?.value.trim()||`存档${slotId}`; SaveSystem.save(slotId,n,this.state); UIManager.refresh('save'); this.notify(`已存档：${n}`,'success'); },
  delSave(slotId){ SaveSystem.delete(slotId); UIManager.refresh('save'); this.notify(`档位 ${slotId} 已删除`,'info'); },

  _startGame(){
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('game-shell').classList.remove('hidden');
    this.tank     = new TankScene(this.canvas, this.state);
    this.fishing  = new FishingScene(this.canvas, this.state);
    this.breeding = new BreedingScene(this.canvas, this.state);
    this.scene='tank'; this.tank.active=true; this.fishing.active=false; this.breeding.active=false;
    this.canvas.style.display='';
    ['city-view','zone-view','scene-shop','scene-aqua','scene-bounty'].forEach(id=>{
      const el=document.getElementById(id); if(el) el.style.display='none';
    });
    document.getElementById('game-shell').dataset.scene='tank';
    document.querySelectorAll('.scene-tab').forEach(t=>t.classList.toggle('active',t.dataset.scene==='tank'));
    const feedFab=document.getElementById('feed-fab');
    if(feedFab){ feedFab.classList.remove('hidden'); }
    const staminaOverlay=document.getElementById('stamina-overlay');
    if(staminaOverlay){ staminaOverlay.classList.add('hidden'); }
    // Env strip: update immediately and refresh every 30s
    UIManager._updateEnvStrip();
    if(this._envStripTimer) clearInterval(this._envStripTimer);
    this._envStripTimer = setInterval(()=>UIManager._updateEnvStrip(), 30000);
    // 7-day login streak
    const _today=new Date().toDateString();
    if(this.state.lastLoginDate!==_today){
      this.state.lastLoginDate=_today;
      const streak=((this.state.loginStreak||0)%7)+1;
      this.state.loginStreak=streak;
      const rw=LOGIN_REWARDS[streak-1];
      if(rw){
        if(rw.coins) this.state.coins+=rw.coins;
        if(rw.pearls) this.state.pearls=(this.state.pearls||0)+rw.pearls;
        if(rw.item) this.state.inventory[rw.item]=(this.state.inventory[rw.item]||0)+1;
        setTimeout(()=>{
          this.notify(`🎁 第${streak}天签到：${rw.label}`,'achievement');
          UIManager.updateHUD();
        }, 900);
      }
    }
    UIManager.updateHUD(); UIManager.updateCityUI();
    AudioManager.switchScene('tank');
    setInterval(()=>{
      this._checkBreedRoom(); UIManager.updateHUD();
      if(UIManager.active==='breed') UIManager.refresh('breed');
      UIManager._updateTimers();
      for(const f of this.state.tankFish){
        if(f.gainXp(0.025)){
          this.notify(`${f.def.name} 升到 Lv.${f.level}！ 💪`,'achievement');
          setTimeout(()=>AudioManager.sfxAchievement(),100);
          this.tank._spawnLevelUpBurst(f.x, f.y, f.level);
        }
      }
    }, 1000);
    this.last=performance.now(); this._loop();
  },

  _loop(){
    // Safe to call repeatedly (e.g. on every load): only one frame chain ever runs.
    if(this.raf) cancelAnimationFrame(this.raf);
    this.last=performance.now();
    const frame=()=>{
      this.raf=requestAnimationFrame(frame);
      const now=performance.now(), dt=Math.min((now-this.last)/1000,0.05); this.last=now;
      if(this.scene==='tank'||this.scene==='fishing'||this.scene==='breed'){
        Viewport.fit(this.canvas); // cheap when unchanged; also re-applies the DPR transform
        const {W,H}=viewSize(this.canvas);
        this.ctx.clearRect(0,0,W,H);
        if(this.scene==='tank')       this.tank?.render(dt);
        else if(this.scene==='breed') this.breeding?.render(dt);
        else                          this.fishing?.render(dt);
      }
    };
    this.raf=requestAnimationFrame(frame);
  },

  switchScene(s){
    if(s!=='aqua') UIManager._stopAquaPreview();
    this.scene=s; this.tank.active=s==='tank'; this.fishing.active=s==='fishing';
    if(this.breeding) this.breeding.active=s==='breed';
    document.getElementById('game-shell').dataset.scene=s;
    // Canvas visibility
    this.canvas.style.display=(s==='tank'||s==='fishing'||s==='breed')?'':'none';
    // HTML scenes
    const htmlScenes={city:'city-view',zones:'zone-view',shop:'scene-shop',aqua:'scene-aqua',bounty:'scene-bounty'};
    for(const [k,id] of Object.entries(htmlScenes)){
      const el=document.getElementById(id); if(el) el.style.display=(s===k)?'':'none';
    }
    UIManager.closePanel();
    // Active tab: 城市 tab covers city/zones/shop/aqua/bounty
    document.querySelectorAll('.scene-tab').forEach(t=>{
      const ts=t.dataset.scene;
      t.classList.toggle('active', ts===s||(ts==='city'&&['city','zones','shop','aqua','bounty'].includes(s)));
    });
    // Feed FAB: visible in tank and breed scenes
    const feedFab=document.getElementById('feed-fab');
    if(feedFab){ feedFab.classList.toggle('hidden',s!=='tank'&&s!=='breed'); }
    // Close feed menu when switching scenes
    document.getElementById('feed-menu')?.classList.add('hidden');
    const staminaOverlay=document.getElementById('stamina-overlay');
    if(staminaOverlay){ staminaOverlay.classList.toggle('hidden',s!=='fishing'); }
    AudioManager.switchScene(s==='fishing'?'fishing':'tank');
    if(s==='fishing'){
      const h=document.getElementById('fishing-hint');
      h.classList.remove('hidden'); setTimeout(()=>h.classList.add('hidden'),4200);
    }
    if(s==='city') UIManager.updateCityUI();
    if(s==='zones') UIManager._refreshZoneView(this.state);
    if(s==='shop')  UIManager._renderShop(this.state);
    if(s==='aqua')  UIManager._renderAqua(this.state);
    if(s==='bounty')UIManager._renderBounty(this.state);
  },

  _addTankQuiet(typeId){
    const f=new Fish(typeId); f.x=120+Math.random()*480; f.baseY=100+Math.random()*220; f.y=f.baseY;
    this.state.tankFish.push(f); this.state.addCollection(typeId, f.colorVariant||'normal');
  },

  sellStack(typeId){
    const stacks=this.state.stacks||{}; const cnt=stacks[typeId]||0; if(!cnt)return;
    const def=FISH_TYPES[typeId]; const total=cnt*(def?.basePrice||1);
    this.state.coins+=total; stacks[typeId]=0;
    AudioManager.sfxSell();
    this.notify(`卖出 ${def?.name} ×${cnt}，+${total}🪙`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },
  convertStack(typeId){
    const stacks=this.state.stacks||{}; const cnt=stacks[typeId]||0; if(cnt<10)return;
    const batches=Math.floor(cnt/10); const scoreGain=batches*5;
    stacks[typeId]=cnt-batches*10;
    this.state.score+=scoreGain;
    this.notify(`${FISH_TYPES[typeId]?.name} ×${batches*10} 换得 ${scoreGain} 积分！`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },
  toTank(idx){
    const f=this.state.basket[idx]; if(!f)return;
    const cap=12+(this.state.inventory?.tank_light||0)*2+(this.state.inventory?.deluxe_tank||0)*8+(this.state.inventory?.golden_tank||0)*10;
    if(this.state.tankFish.length>=cap){this.notify('鱼缸已满！','warning');return;}
    const fish=new Fish(f.type); fish.age=f.age||0;
    fish.x=120+Math.random()*480; fish.baseY=100+Math.random()*220; fish.y=fish.baseY;
    this.state.tankFish.push(fish); this.state.basket.splice(idx,1);
    AudioManager.sfxToTank();
    this.notify(`${f.def.name} 放入鱼缸！`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  sellFish(idx){
    const f=this.state.basket[idx]; if(!f)return;
    const price=getSellPrice(f);
    this.state.coins+=price; this.state.basket.splice(idx,1);
    const unlocked=this.state.checkAchievements();
    AudioManager.sfxSell();
    this.notify(`卖出 ${f.def.name} +${price}🪙`,'success');
    unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),400+i*400));
    if(unlocked.length) setTimeout(()=>AudioManager.sfxAchievement(),400);
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  release(idx){
    const f=this.state.basket[idx]; if(!f)return;
    this.state.basket.splice(idx,1); this.state.stats.released++;
    this.notify(`${f.def.name} 被放生了`,'info');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  fromTank(idx){
    const f=this.state.tankFish[idx]; if(!f)return;
    if(this.state.basket.length>=8){this.notify('鱼篮已满！','warning');return;}
    const fish=new Fish(f.type,'basket');
    fish.age=f.age||0; fish.birthScale=f.birthScale; fish.colorVariant=f.colorVariant;
    this.state.basket.push(fish); this.state.tankFish.splice(idx,1);
    this.notify(`${f.def.name} 移至鱼篮`,'info');
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  sellAllBasket(){
    if(!this.state.basket.length){this.notify('鱼篮是空的','warning');return;}
    let total=0; for(const f of this.state.basket) total+=getSellPrice(f);
    this.state.coins+=total; this.state.basket=[];
    const unlocked=this.state.checkAchievements();
    AudioManager.sfxSell();
    this.notify(`全部出售 +${total}🪙`,'success');
    unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),400+i*400));
    if(unlocked.length) setTimeout(()=>AudioManager.sfxAchievement(),400);
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  releaseAllBasket(){
    if(!this.state.basket.length){this.notify('鱼篮是空的','warning');return;}
    const n=this.state.basket.length; this.state.stats.released+=n; this.state.basket=[];
    this.notify(`放生了 ${n} 条鱼`,'info');
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  showFishDetail(source, idx){
    const gs=this.state; if(!gs) return;
    let f=null;
    if(source==='basket') f=gs.basket[idx];
    else if(source==='tank') f=gs.tankFish[idx];
    if(!f) return;
    const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
    const vl=f.colorVariant&&f.colorVariant!=='normal'
      ?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
    const gIcon=f.gender==='F'?'♀':'♂';
    const ancestry=_fishAncestryHTML(f);
    // Gene legend rows
    const geneLegend = f.genes ? Object.entries(GENE_DEFS).map(([locus,ld])=>{
      const pair=f.genes[locus]||['?','?'];
      const expressed=_resolveAllele(locus,pair[0],pair[1]);
      const chips=pair.map(a=>{
        const ad=ld.alleles[a]||{hex:'#888',label:a};
        const isExpr=a===expressed;
        return `<span class="fds-gc${isExpr?' fds-gc-dom':' fds-gc-rec'}" style="--gc:${ad.hex}" title="${ad.label}">${a}</span>`;
      }).join('');
      const exprAd=ld.alleles[expressed]||{label:expressed};
      return `<div class="fds-gl-row">
        <span class="fds-gl-locus" title="${ld.label}">${ld.short}</span>
        <div class="fds-gl-chips">${chips}</div>
        <span class="fds-gl-label">${exprAd.label}</span>
      </div>`;
    }).join('') : '<span style="color:var(--text-dim);font-size:11px">基因未知</span>';
    const html=`
      <div class="fds-header">
        <div class="fds-thumb" style="box-shadow:0 0 18px ${f.def.glow}">${UIManager._fishPortrait(f.type,f.colorVariant||'normal')}</div>
        <div class="fds-title-block">
          <div class="fds-name">${f.def.name}${vl}<span class="gender-badge gender-${f.gender||'M'}">${gIcon}</span></div>
          <div class="fds-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div>
          <div class="fds-meta">${stage.label} · 售价 ${price}🪙</div>
          ${source==='tank'?`<div class="fds-tame-wrap"><div class="fds-tame-bar"><div class="fds-tame-fill" style="width:${f.tameness||0}%"></div></div><span class="fds-tame-txt">亲昵度 ${f.tameness||0}%${(f.tameness||0)>=60?' 🐠不逃跑':''}</span></div>`:''}
        </div>
      </div>
      <div class="fds-divider"></div>
      <div class="fds-section-title">基因染色体</div>
      <canvas id="gene-chrom-canvas" width="280" height="180" style="width:100%;display:block;border-radius:8px;margin-bottom:8px"></canvas>
      <div class="fds-gene-legend">${geneLegend}</div>
      ${ancestry?`<div class="fds-divider"></div><div class="fds-section-title">血统</div>${ancestry}`:''}
    `;
    document.getElementById('fish-detail-content').innerHTML=html;
    document.getElementById('fish-detail-overlay').classList.remove('hidden');
    requestAnimationFrame(()=>_renderGeneChromCanvas(document.getElementById('gene-chrom-canvas'),f.genes));
  },

  closeFishDetail(){
    document.getElementById('fish-detail-overlay')?.classList.add('hidden');
  },

  _earnScore(rarity){
    const pts=SCORE_RARITY[rarity]||0; if(!pts)return;
    const prevLv=getExplorationLevel(this.state.score);
    this.state.score+=pts;
    const newLv=getExplorationLevel(this.state.score);
    if(newLv.level>prevLv.level){
      const pearl=newLv.level>=5?3:newLv.level>=3?2:1;
      this.state.pearls=(this.state.pearls||0)+pearl;
      this.notify(`⬆️ 升级！${newLv.name} +${pearl}🐚`,'achievement');
      setTimeout(()=>AudioManager.sfxAchievement(),200);
      const scoreEl=document.getElementById('city-score');
      if(scoreEl){ scoreEl.classList.remove('score-levelup-flash'); void scoreEl.offsetWidth; scoreEl.classList.add('score-levelup-flash'); setTimeout(()=>scoreEl.classList.remove('score-levelup-flash'),900); }
    }
    for(const z of FISHING_ZONES){
      if(!z.locked&&!this.state.unlockedZones.includes(z.id)&&this.state.score>=z.unlockScore){
        this.state.unlockedZones.push(z.id);
        this.notify(`🌊 解锁新区域：${z.name}！`,'achievement');
        setTimeout(()=>AudioManager.sfxAchievement(),100);
      }
    }
    UIManager.updateCityUI();
  },

  _checkBountyProgress(fish){
    const orders=_getBounties(this.state);
    for(const order of orders){
      if((order.status==='available'||order.status==='accepted')&&order.fishTypeId===fish.type){
        order.progress=(order.progress||0)+1;
        if(order.progress>=order.count){order.status='complete'; this.notify('📋 悬赏完成！去赏金猎人领奖吧','achievement');}
      }
    }
    const fb=_getFlashBounty(this.state);
    if(fb&&fb.status==='available'&&fb.fishTypeId===fish.type){
      fb.progress=(fb.progress||0)+1;
      if(fb.progress>=fb.count){fb.status='complete'; this.notify('⚡ 紧急委托完成！快去领奖！','achievement');}
    }
  },

  goToZone(zoneId){
    if(!this.state.unlockedZones.includes(zoneId)){this.notify('该区域尚未解锁','warning');return;}
    const targetPos=ZONE_MAP_POS[zoneId];
    const curPos=ZONE_MAP_POS[this.state.currentZone];
    const boat=document.getElementById('zone-boat-global');
    this.state.currentZone=zoneId;
    AudioManager.sfxButton();
    if(!boat||!targetPos||!curPos){this.switchScene('fishing');return;}
    // JS cubic-bezier animation that arcs through open-water hub (56%,38%)
    // avoids zone blobs which cluster left/right/bottom
    boat.style.transition='none';
    const x0=curPos.x+curPos.w/2,   y0=curPos.y+curPos.h/2;
    const x3=targetPos.x+targetPos.w/2, y3=targetPos.y+targetPos.h/2;
    const hubX=56, hubY=38; // open water between all zones
    const cp1x=x0*0.45+hubX*0.55, cp1y=y0*0.45+hubY*0.55;
    const cp2x=x3*0.45+hubX*0.55, cp2y=y3*0.45+hubY*0.55;
    const DURATION=2400;
    const t0=performance.now();
    const tick=()=>{
      const raw=Math.min((performance.now()-t0)/DURATION,1);
      const t=raw<0.5?2*raw*raw:(4-2*raw)*raw-1; // ease-in-out
      const u=1-t;
      const x=u*u*u*x0+3*u*u*t*cp1x+3*u*t*t*cp2x+t*t*t*x3;
      const y=u*u*u*y0+3*u*u*t*cp1y+3*u*t*t*cp2y+t*t*t*y3;
      boat.style.left=`${x}%`; boat.style.top=`${y}%`;
      if(raw<1){requestAnimationFrame(tick);}
      else{setTimeout(()=>this.switchScene('fishing'),80);}
    };
    requestAnimationFrame(tick);
  },

  buyFish(typeId){
    const def=FISH_TYPES[typeId]; if(!def||def.rarity==='legendary'){this.notify('无法购买','error');return;}
    const stock=_getDailyAquaStock(this.state);
    const stockItem=stock.find(x=>x.fishTypeId===typeId);
    const variant=stockItem?.colorVariant||'normal';
    const vm=COLOR_VARIANT_PRICE_MULT[variant]||1;
    const basePrice={common:15,uncommon:45,rare:150}[def.rarity]||99;
    const price=Math.ceil(basePrice*vm);
    if(this.state.coins<price){this.notify(`金币不足（需要 ${price}🪙）`,'warning');return;}
    if(this.state.basket.length>=8){this.notify('鱼篮已满！','warning');return;}
    this.state.coins-=price;
    const fish=new Fish(typeId,'basket'); fish.age=0; fish.colorVariant=variant;
    this.state.basket.push(fish);
    const pearlRewB=this.state.addCollection(typeId, variant);
    if(pearlRewB>0){ this.state.pearls=(this.state.pearls||0)+pearlRewB; this.notify(`✨ 图鉴完成！+${pearlRewB}🐚`,'achievement'); }
    AudioManager.sfxCoin();
    this.notify(`购买了 ${def.name}！`,'success');
    UIManager.updateHUD();
    if(this.scene==='aqua') UIManager._renderAqua(this.state);
  },

  buyShopItem(itemId){
    const item=SHOP_ITEMS.find(x=>x.id===itemId); if(!item)return;
    const owned=(this.state.inventory[itemId]||0);
    if(owned>=item.maxOwn){this.notify('已达购买上限','warning');return;}
    if(this.state.coins<item.price){this.notify(`金币不足（需要 ${item.price}🪙）`,'warning');return;}
    this.state.coins-=item.price; this.state.inventory[itemId]=(owned+1);
    AudioManager.sfxCoin();
    this.notify(`购买了 ${item.name}！`,'success');
    UIManager.updateHUD();
    if(UIManager.activeCityPanel==='shop') UIManager._cityShop(this.state);
  },

  restStamina(){
    const st=this.state.stamina??100;
    if(st>=100){ this.notify('体力充沛，不需要休息 💪','info'); return; }
    this.state.stamina=Math.min(100,st+40);
    UIManager._updateStaminaBar(this.state);
    this.notify('小憩片刻，恢复了一些体力 💤','success');
    UIManager.updateHUD();
  },

  goSleep(){
    const st=this.state.stamina??100;
    if(st>=95){ this.notify('精力充沛，还不困呢 💪','info'); return; }
    // Full-screen fade to black, then restore stamina
    const overlay=document.getElementById('sleep-overlay');
    if(!overlay) return;
    overlay.classList.remove('hidden');
    overlay.style.opacity='0';
    overlay.style.transition='opacity 0.8s';
    requestAnimationFrame(()=>{
      requestAnimationFrame(()=>{ overlay.style.opacity='1'; });
    });
    setTimeout(()=>{
      this.state.stamina=100;
      UIManager._updateStaminaBar(this.state);
      overlay.style.transition='opacity 1.2s';
      overlay.style.opacity='0';
      setTimeout(()=>{ overlay.classList.add('hidden'); }, 1300);
      const tod=getCurrentTimeOfDay();
      const greeting = (tod==='night'||tod==='evening') ? '☀️ 早安！睡了一觉精力满满' : '💤 小睡片刻，体力全满！';
      this.notify(greeting, 'achievement');
      UIManager.updateHUD();
    }, 1800);
  },

  feedFish(){
    const inv=this.state.inventory;
    if(!(inv.fish_food>0)){ this.notify('没有鱼粮！去城市商店购买 🍖','warning'); return; }
    inv.fish_food-=1;
    // Spawn food particles in TankScene
    if(this.tank){
      const W=this.tank.canvas.width;
      for(let i=0;i<4;i++){
        const fx=W*0.2+Math.random()*W*0.6;
        this.tank._foodParticles.push({ x:fx, y:0, vy:0.8+Math.random()*0.5, sway:Math.random()*Math.PI*2, eaten:false, alpha:1 });
      }
    }
    // Eating while fishing restores a little stamina
    if(this.scene==='fishing'){
      this.state.stamina=Math.min(100,(this.state.stamina??0)+12);
      UIManager._updateStaminaBar(this.state);
    }
    UIManager.updateHUD();
    this.notify('投食！🍖 鱼们游来啦', 'success');
  },

  buyShopItemPearl(itemId){
    const item=SHOP_ITEMS_PEARL.find(x=>x.id===itemId); if(!item||item.maxOwn===0)return;
    const owned=this.state.inventory[itemId]||0;
    if(owned>=item.maxOwn){this.notify('已达购买上限','warning');return;}
    if((this.state.pearls||0)<item.price){this.notify(`珍珠不足（需要 ${item.price}🐚）`,'warning');return;}
    this.state.pearls-=item.price; this.state.inventory[itemId]=(owned+1);
    // 黄金鱼缸立即生效
    if(itemId==='golden_tank') this.notify('黄金鱼缸已激活！鱼缸容量+10 🏆','achievement');
    else this.notify(`购买了 ${item.name}！`,'success');
    AudioManager.sfxCoin();
    UIManager.updateHUD();
    UIManager._renderShop(this.state);
  },

  buyPearlFish(typeId, colorVariant){
    const stock=_getDailyPearlStock(this.state);
    const item=stock.find(x=>x.fishTypeId===typeId&&x.colorVariant===colorVariant);
    if(!item){this.notify('该鱼今日已售出','warning');return;}
    if((this.state.pearls||0)<item.pricePearl){this.notify(`珍珠不足（需要 ${item.pricePearl}🐚）`,'warning');return;}
    this.state.pearls-=item.pricePearl;
    const fish=new Fish(typeId,'basket'); fish.age=0; fish.colorVariant=colorVariant;
    fish.gender=Math.random()<0.5?'M':'F';
    this.state.basket.push(fish);
    this.state.addCollection(typeId, colorVariant);
    // remove from today's pearl stock so can't buy twice
    this.state.aquaStock.pearlItems=this.state.aquaStock.pearlItems.filter(x=>!(x.fishTypeId===typeId&&x.colorVariant===colorVariant));
    AudioManager.sfxCoin();
    this.notify(`购入了 ${FISH_TYPES[typeId]?.name}（${COLOR_VARIANT_LABELS[colorVariant]||colorVariant}）！`,'achievement');
    UIManager.updateHUD();
    UIManager._renderAqua(this.state);
  },

  claimBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='complete')return;
    this.state.coins+=order.reward; order.status='claimed';
    this.state.score+=Math.ceil(order.reward/10); UIManager.updateCityUI();
    // Hard bounties (rare/legendary fish) award 1 pearl
    const def=FISH_TYPES[order.fishTypeId];
    const pearlBonus=(def&&(def.rarity==='rare'||def.rarity==='legendary'))?1:0;
    if(pearlBonus){this.state.pearls=(this.state.pearls||0)+pearlBonus;}
    AudioManager.sfxSell();
    this.notify(`赏金领取！+${order.reward}🪙${pearlBonus?` +${pearlBonus}🐚`:''}  `, 'success');
    UIManager.updateHUD();
    if(UIManager.activeCityPanel==='bounty') UIManager._cityBounty(this.state);
  },

  acceptBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='available')return;
    order.status='accepted';
    AudioManager.sfxButton();
    this.notify('已接取任务，不会在刷新时被替换','success');
    UIManager.updateHUD();
    UIManager._renderBounty(this.state);
  },

  cancelBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='accepted')return;
    order.status='available'; order.progress=0;
    AudioManager.sfxButton();
    this.notify('已取消任务','info');
    UIManager._renderBounty(this.state);
  },

  claimFlashBounty(){
    const fb=_getFlashBounty(this.state);
    if(!fb||fb.status!=='complete') return;
    this.state.coins+=fb.reward;
    this.state.pearls=(this.state.pearls||0)+fb.pearls;
    fb.status='claimed';
    AudioManager.sfxSell();
    this.notify(`⚡ 紧急委托奖励！+${fb.reward}🪙 +${fb.pearls}🐚`,'success');
    UIManager.updateHUD();
    UIManager._renderBounty(this.state);
  },

  moveToBreedRoom(colA_idx, colB_idx){
    const tankable = this.state.tankFish.filter(f=>f.def.tankable);
    const fA = tankable[colA_idx], fB = tankable[colB_idx];
    if(!fA||!fB){ this.notify('请选择两条鱼','warning'); return; }
    if(fA===fB){ this.notify('不能选同一条鱼','warning'); return; }
    if((fA.gender||'M')===(fB.gender||'M')){ this.notify('需要一雄(♂)一雌(♀)','warning'); return; }
    const MATURE_AGE = GROWTH_STAGES[1].minAge; // 300s = 小鱼阶段
    if((fA.age||0)<MATURE_AGE||(fB.age||0)<MATURE_AGE){
      const immature=[fA,fB].filter(f=>(f.age||0)<MATURE_AGE).map(f=>f.def.name).join('、');
      this.notify(`${immature} 还是幼鱼，需要成长到"小鱼"阶段才能繁育 🐟`, 'warning'); return;
    }
    const br = this.state.breedRoom;
    if(br.fishA||br.fishB){ this.notify('繁育室已有鱼，请先取回','warning'); return; }
    // Serialize and remove from tank
    const serialize = f => ({ type:f.type, genes:f.genes, colorVariant:f.colorVariant, gender:f.gender,
      generation:f.generation||1, birthScale:f.birthScale, age:f.age, level:f.level, xp:f.xp,
      tameness:f.tameness||0, parentA:f.parentA||null, parentB:f.parentB||null, rarity:f.def.rarity });
    br.fishA = serialize(fA);
    br.fishB = serialize(fB);
    br.since = Date.now();
    br.lastEggTime = 0;
    // Don't clear existing eggs — they keep hatching
    this.state.tankFish = this.state.tankFish.filter(f=>f!==fA&&f!==fB);
    UIManager._selectedBreed={a:null,b:null};
    this.notify(`${fA.def.name} 和 ${fB.def.name} 已送入繁育室 🌿`, 'success');
    UIManager.closePanel();
    this.switchScene('breed');
  },

  returnFromBreedRoom(which){
    const br = this.state.breedRoom;
    const data = which==='a' ? br.fishA : br.fishB;
    if(!data){ this.notify('繁育室没有这条鱼','warning'); return; }
    const f = new Fish(data.type);
    f.genes=data.genes; f.colorVariant=data.colorVariant; f.gender=data.gender;
    f.generation=data.generation||1; f.birthScale=data.birthScale||0.6;
    f.age=data.age||0; f.level=data.level||1; f.xp=data.xp||0;
    f.tameness=data.tameness||0;
    f.parentA=data.parentA||null; f.parentB=data.parentB||null;
    f.x=120+Math.random()*480; f.baseY=100+Math.random()*220; f.y=f.baseY;
    this.state.tankFish.push(f);
    if(which==='a') br.fishA=null; else br.fishB=null;
    this.notify(`${FISH_TYPES[data.type]?.name} 已放回鱼缸`, 'info');
    UIManager.updateHUD();
    if(this.scene==='breed') UIManager.refresh('breed');
  },

  feedFry(idx){
    const br = this.state.breedRoom;
    if(!br || !br.fry) return;
    const fry = br.fry[idx];
    if(!fry){ this.notify('找不到这条鱼苗','warning'); return; }
    const inv = this.state.inventory;
    if(!(inv.brine_shrimp > 0)){ this.notify('🦐 没有丰年虾！在商店购买（20金币/份）', 'warning'); return; }
    inv.brine_shrimp--;
    fry.fedCount = (fry.fedCount||0) + 1;
    if(fry.fedCount >= 5){
      if(this.state.basket.length >= 8){
        fry.fedCount = 4; // revert last feed, basket full
        this.notify('🧺 鱼篮已满！请先腾出空间', 'warning');
        UIManager.refresh('breed'); return;
      }
      const baby = new Fish(fry.type, 'basket'); baby.age = 0;
      baby.genes = fry.genes; baby.colorVariant = fry.colorVariant;
      baby.gender = fry.gender; baby.generation = fry.gen;
      baby.parentA = fry.parentA||null; baby.parentB = fry.parentB||null;
      this.state.basket.push(baby);
      br.fry.splice(idx, 1);
      this.state.addCollection(fry.type, baby.colorVariant);
      this.state.stats.bred++;
      const unlocked = this.state.checkAchievements();
      AudioManager.sfxBreed && AudioManager.sfxBreed();
      const def = FISH_TYPES[fry.type];
      if(fry.isMutation) setTimeout(()=>this.showRareCatch(baby,'🧬 基因突变！'),200);
      else this.notify(`✨ ${def?.name} 长大成幼鱼了！已移入鱼篮`, 'achievement');
      unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),500+i*400));
    } else {
      this.notify(`🦐 喂食了！还需 ${5-fry.fedCount} 次`, 'info');
    }
    UIManager.refresh('breed');
    UIManager.updateHUD();
  },

  _checkBreedRoom(){
    const br = this.state.breedRoom;
    if(!br) return;
    const now = Date.now();

    // Egg laying — only when both fish are present and under the 10-egg cap
    if(br.fishA && br.fishB){
      const season = getCurrentSeason();
      const sc = SEASON_CONFIG[season];
      const compat = getSpeciesCompatibility(br.fishA.type, br.fishB.type);
      const elapsed = now - (br.lastEggTime || br.since || now - 1);
      const interval = (10 + Math.random()*5)*60*1000 * sc.intervalMult * compat.intervalMult;
      if(elapsed >= interval){
        br.lastEggTime = now;
        const pending = (br.eggs||[]).filter(e=>!e.hatched).length;
        if(pending >= 10){
          this.notify('🥚 繁育室已有10枚卵，请等待孵化', 'info');
        } else {
          const count = Math.min(sc.eggMin + Math.floor(Math.random()*(sc.eggMax - sc.eggMin + 1)), 10 - pending);
          if(count === 0){
            this.notify(`${sc.icon} ${sc.name}季繁育不活跃，这次没有产卵`, 'info');
          } else {
            const genesA = br.fishA.genes || assignGenes(br.fishA.rarity||'uncommon');
            const genesB = br.fishB.genes || assignGenes(br.fishB.rarity||'uncommon');
            for(let i=0;i<count;i++){
              const offType = getBreedResult(br.fishA.type, br.fishB.type, compat.mutMult);
              const genes = breedGenes(genesA, genesB);
              const isMutation = offType!==br.fishA.type && offType!==br.fishB.type;
              br.eggs.push({
                genes, offType, isMutation,
                laidAt: now + i*3000,
                hatchAt: now + (5 + Math.random()*8)*60*1000 + i*3000,
                gen: Math.max(br.fishA.generation||1, br.fishB.generation||1) + 1,
              });
            }
            AudioManager.sfxBreed && AudioManager.sfxBreed();
            this.notify(`${sc.icon} 繁育室发现了 ${count} 枚鱼卵！`, 'achievement');
          }
        }
      }
    }

    // Hatch check — runs regardless of whether fish are still present
    const hatched = br.eggs.filter(e => !e.hatched && now >= e.hatchAt);
    for(const egg of hatched){
      egg.hatched = true;
      // Eggs hatch into fry, not directly into the basket
      if(!br.fry) br.fry = [];
      const fry = {
        type: egg.offType,
        genes: egg.genes,
        colorVariant: genesToVariant(egg.genes),
        gender: Math.random()<0.5?'M':'F',
        gen: egg.gen,
        fedCount: 0,
        isMutation: egg.isMutation,
        parentA: br.fishA ? { type:br.fishA.type, name:FISH_TYPES[br.fishA.type]?.name||'?', gender:br.fishA.gender, colorVariant:br.fishA.colorVariant, genes:br.fishA.genes } : null,
        parentB: br.fishB ? { type:br.fishB.type, name:FISH_TYPES[br.fishB.type]?.name||'?', gender:br.fishB.gender, colorVariant:br.fishB.colorVariant, genes:br.fishB.genes } : null,
      };
      br.fry.push(fry);
      AudioManager.sfxBreed && AudioManager.sfxBreed();
      const hatchMsg = egg.isMutation
        ? `🌟 基因突变！孵出了 ${FISH_TYPES[egg.offType]?.name} 鱼苗！喂丰年虾帮它长大`
        : `🐣 ${FISH_TYPES[egg.offType]?.name} 孵化为鱼苗！在繁育室用丰年虾喂养`;
      this.notify(hatchMsg, 'achievement');
      // Spawn hatch particles in breeding scene
      if(this.scene==='breed' && this.breeding) {
        const ea = this.breeding._eggAnim[br.eggs.indexOf(egg)];
        if(ea) this.breeding.spawnHatchParticles(ea.x, ea.y);
      }
    }
    br.eggs = br.eggs.filter(e => !e.hatched);
  },

  notify(msg, type='info'){
    const area=document.getElementById('notification-area');
    const el=document.createElement('div'); el.className=`notification notification-${type}`; el.textContent=msg;
    area.appendChild(el); requestAnimationFrame(()=>el.classList.add('show'));
    setTimeout(()=>{ el.classList.remove('show'); setTimeout(()=>el.remove(),400); },2600);
  },

  showRareCatch(fish, overrideLabel){
    const ov=document.getElementById('rare-catch-overlay'); if(!ov)return;
    const def=fish.def;
    const glowCol=def.glow||'rgba(218,119,242,0.7)';
    const rarityLabel={common:'普通',uncommon:'罕见',rare:'稀有',legendary:'传说'}[def.rarity]||def.rarity;
    const rarityColor=RARITY_COLORS[def.rarity]||'#fff';
    const defaultLabel=def.rarity==='legendary'?'✨ 传说渔获！':def.rarity==='rare'?'🌟 稀有渔获！':'🎉 渔获！';
    document.getElementById('rco-label').textContent=overrideLabel||defaultLabel;
    document.getElementById('rco-name').textContent=def.name;
    const rcorarity=document.getElementById('rco-rarity');
    rcorarity.textContent=`● ${rarityLabel}`;
    rcorarity.style.color=rarityColor;
    ov.style.setProperty('--rco-glow', glowCol);
    // Render fish to canvas
    const c=document.getElementById('rco-canvas');
    if(c){
      const ctx=c.getContext('2d'), W=c.width, H=c.height;
      ctx.clearRect(0,0,W,H);
      const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.7);
      bg.addColorStop(0,'rgba(12,28,56,0.95)'); bg.addColorStop(1,'rgba(2,4,16,0.98)');
      ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(W*0.62/fw, H*0.62/fh);
      ctx.save(); ctx.translate(W/2, H/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.5, genes:fish.genes||null, colorVariant:fish.colorVariant||'normal'};
      const drawDef=fish.genes?_getGeneDef(mockFish):def;
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, drawDef, fw, fh, {...mockFish, def:drawDef});
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      c.classList.remove('rco-anim');
      setTimeout(()=>c.classList.add('rco-anim'),50);
    }
    ov.classList.remove('hidden');
    setTimeout(()=>{ ov.classList.add('hidden'); }, def.rarity==='legendary'?3200:2200);
  },
};
