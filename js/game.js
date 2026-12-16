'use strict';
// AquaWorld — Game 主控制器
/* ============================================
   MAIN GAME CONTROLLER
   ============================================ */
const Game = {
  canvas:null, ctx:null, state:null,
  tank:null, fishing:null, scene:'tank', raf:null, last:0,
  slotId:null, _tickTimer:null, _tickCount:0,
  _autosaveTimer:null, _lastAutosave:0, _autosaveHooked:false,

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

  // slotId: save slot this run autosaves into. Defaults to the first empty slot, else slot 1.
  newGame(slotId){
    _stopTitleAnim(); _fishId=0; this.state=new GameState();
    this.slotId=Number(slotId)||SaveSystem.firstEmptySlot()||1;
    // 给两条初始稀有鱼（可放入鱼缸）
    this._addTankQuiet(4); this._addTankQuiet(6);
    this._startGame();
    this._autosave();
  },

  _reviveFish(f, scene){
    const fi=new Fish(f.type, scene);
    fi.id=f.id;
    fi.age=f.age||0;
    if(f.birthScale) fi.birthScale=f.birthScale;
    if(f.gender) fi.gender=f.gender;
    fi.level=f.level||1; fi.xp=f.xp||0;
    // SaveSystem.migrate already turned any stored genes into a v2 genome; this covers hand-made data too.
    fi.genes=migrateGenes(f.genes, f.colorVariant, f.type, _strHash(`${f.id||0}|${f.type}`));
    fi.colorVariant=genomeVariant(fi.genes);
    fi.parentA=f.parentA||null; fi.parentB=f.parentB||null;
    fi.generation=f.generation||1; fi.tameness=f.tameness||0;
    fi.nick=typeof f.nick==='string'?f.nick:''; fi.mutations=Array.isArray(f.mutations)?f.mutations:[]; fi.revealed=f.revealed||null;
    return fi;
  },

  loadSave(slotId){
    const sv=SaveSystem.load(slotId); if(!sv){this.notify('存档不存在','error');return;}
    _stopTitleAnim();
    const d=SaveSystem.migrate(sv.data); // fills every missing field, unique fish ids
    const gs=new GameState();
    gs.tankFish   = d.tankFish.map(f=>this._reviveFish(f,'tank'));
    gs.basket     = d.basket.map(f=>this._reviveFish(f,'basket'));
    _fishId = Math.max(0, ...gs.tankFish.map(f=>f.id), ...gs.basket.map(f=>f.id));
    for(const k of ['collection','achievements','stats','coins','dailyIncome','dailyDate','breedRoom','score','currentZone',
      'inventory','bounties','aquaStock','unlockedZones','pearls','collectionVariants','completedSpecies',
      'lastLoginDate','loginStreak','flashBounty','stacks','stamina','tankTheme']) if(d[k]!==undefined) gs[k]=d[k];
    this.state=gs; this.slotId=Number(slotId);
    this._startGame(); UIManager.closePanel(); this.notify(`已读取存档：${sv.name}`,'success');
  },

  save(slotId){ if(SaveSystem.save(slotId,SaveSystem.load(slotId)?.name||`存档${slotId}`,this.state)) this.slotId=Number(slotId); UIManager.refresh('save'); this.notify(`已存入档位 ${slotId}`,'success'); },
  saveNamed(slotId){ const n=document.getElementById('save-name-input')?.value.trim()||`存档${slotId}`; if(SaveSystem.save(slotId,n,this.state)) this.slotId=Number(slotId); UIManager.refresh('save'); this.notify(`已存档：${n}`,'success'); },
  delSave(slotId){
    SaveSystem.delete(slotId);
    // Deleting the slot we autosave into stops autosave until the player saves manually.
    if(Number(slotId)===this.slotId){ this.slotId=null; clearTimeout(this._autosaveTimer); this._autosaveTimer=null; }
    try{ UIManager.refresh('save'); }catch(e){}
    if(!document.getElementById('title-screen')?.classList.contains('hidden') && typeof _initTitleSlots==='function') _initTitleSlots();
    this.notify(`档位 ${slotId} 已删除`,'info');
  },

  /* ---------- Autosave (quiet: no notifications) ---------- */
  _autosave(){
    clearTimeout(this._autosaveTimer); this._autosaveTimer=null;
    if(!this.state||!this.slotId) return false;
    this._lastAutosave=Date.now();
    return SaveSystem.save(this.slotId, SaveSystem.load(this.slotId)?.name||`存档${this.slotId}`, this.state);
  },
  // Debounced: at most one write per 3s; a request inside the window is deferred, not dropped.
  _requestAutosave(){
    if(!this.state||!this.slotId||this._autosaveTimer) return;
    const wait=Math.max(0, this._lastAutosave+3000-Date.now());
    this._autosaveTimer=setTimeout(()=>this._autosave(), wait);
  },
  _hookAutosave(){
    if(this._autosaveHooked) return; this._autosaveHooked=true;
    // Page going away / backgrounded (mobile may kill it): write immediately, no debounce.
    window.addEventListener('beforeunload', ()=>this._autosave());
    window.addEventListener('pagehide',     ()=>this._autosave());
    document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='hidden') this._autosave(); });
  },

  // Stop everything a previous _startGame created (timers, RAF, scene listeners).
  _teardown(){
    if(this._tickTimer){ clearInterval(this._tickTimer); this._tickTimer=null; }
    if(this.raf){ cancelAnimationFrame(this.raf); this.raf=null; }
    for(const sc of [this.tank,this.fishing,this.breeding,this.home]){
      if(!sc) continue;
      sc.active=false;
      try{ sc.destroy?.(); }catch(e){ console.warn('scene destroy failed',e); }
    }
    this.tank=null; this.fishing=null; this.breeding=null; this.home=null;
  },

  _startGame(){
    this._teardown();
    this._hookAutosave();
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('game-shell').classList.remove('hidden');
    this.tank     = new TankScene(this.canvas, this.state);
    this.fishing  = new FishingScene(this.canvas, this.state);
    this.breeding = new BreedingScene(this.canvas, this.state);
    this.home     = new HomeScene(this.canvas, this.state);   // phase 5: every run starts at home
    this._p5InitState?.();
    this.scene='home'; this.tank.active=false; this.fishing.active=false; this.breeding.active=false; this.home.active=true;
    this.canvas.style.display='';
    ['city-view','zone-view','scene-shop','scene-aqua','scene-bounty','scene-lab'].forEach(id=>{
      const el=document.getElementById(id); if(el) el.style.display='none';
    });
    document.getElementById('game-shell').dataset.scene='home';
    document.querySelectorAll('.scene-tab').forEach(t=>t.classList.toggle('active',t.dataset.scene==='home'));
    const feedFab=document.getElementById('feed-fab');
    if(feedFab){ feedFab.classList.add('hidden'); }
    const staminaOverlay=document.getElementById('stamina-overlay');
    if(staminaOverlay){ staminaOverlay.classList.add('hidden'); }
    // Env strip: update immediately and refresh every 30s
    UIManager._updateEnvStrip();
    if(this._envStripTimer) clearInterval(this._envStripTimer);
    this._envStripTimer = setInterval(()=>UIManager._updateEnvStrip(), 30000);
    // 7-day login streak
    const _today=new Date().toDateString();
    if(this.state.lastLoginDate!==_today){
      // Consecutive only if the last login was exactly yesterday; otherwise restart at day 1.
      const _last=this.state.lastLoginDate?new Date(this.state.lastLoginDate):null;
      const _gap=_last&&!isNaN(_last)?Math.round((new Date(_today)-_last)/86400000):Infinity;
      this.state.lastLoginDate=_today;
      const streak=_gap===1?((this.state.loginStreak||0)%7)+1:1;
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
    AudioManager.switchScene('home');
    this._tickCount=0;
    this._tickTimer=setInterval(()=>{
      if(++this._tickCount%60===0) this._requestAutosave(); // periodic autosave every 60s
      if(this._tickCount%5===1) this._noteAllTraits(); // codex traits of caught / bought / bred fish
      this._checkBreedRoom(); this._p5Tick?.(); UIManager.updateHUD();
      if(UIManager.active==='breed') UIManager.refresh('breed');
      UIManager._updateTimers();
      for(const f of this.state.tankFish){
        if(f.gainXp(typeof FISH_XP_PER_SEC==='number'?FISH_XP_PER_SEC:0.025)){ // V5-I: slower trickle (js/core/data.js)
          this.notify(`${f.def.name} 升到 Lv.${f.level}！ 💪`,'achievement');
          setTimeout(()=>AudioManager.sfxLevelUp?.(),100);
          this.tank._spawnLevelUpBurst(f.x, f.y, f.level);
        }
      }
    }, 1000);
    this.last=performance.now(); this._startLoop();
  },

  // Record every visible gene trait the player owns in the codex (cheap: each fish is checked once).
  _noteAllTraits(){
    const gs=this.state; if(!gs) return;
    for(const f of [...gs.tankFish, ...gs.basket]){
      if(f._traitsNoted===f.genes) continue;
      gs.noteTraits(f);
      if(Object.isExtensible(f)) Object.defineProperty(f,'_traitsNoted',{ value:f.genes, writable:true, configurable:true, enumerable:false });
    }
  },

  // Single-instance RAF loop: cancel any pending frame before (re)starting.
  _startLoop(){
    if(this.raf) cancelAnimationFrame(this.raf);
    this.raf=null; this._loop();
  },

  _loop(){
    // Safe to call repeatedly (e.g. on every load): only one frame chain ever runs.
    if(this.raf) cancelAnimationFrame(this.raf);
    this.last=performance.now();
    const frame=()=>{
      this.raf=requestAnimationFrame(frame);
      // V3-I perf: the codex book (its own animated hero canvas) covers the scene behind a blurred glass panel;
      // the scene under it repainted every frame was ~2/3 of the cost on phones (中: 12 → 39 fps without it).
      // 中/低 keep the last frame; 高 repaints it every other frame (blurred, so it still looks alive).
      if(UIManager.active==='codex'&&document.getElementById('panel-codex')?.classList.contains('panel-open')){
        this._coverN=(this._coverN||0)+1;
        if((typeof Quality!=='undefined'&&Quality.level!=='高')||this._coverN%2) return;
      }
      const now=performance.now(), dt=Math.min((now-this.last)/1000,0.05); this.last=now;
      if(this.scene==='tank'||this.scene==='fishing'||this.scene==='breed'||this.scene==='home'||this.scene==='dive'){
        Viewport.fit(this.canvas); // cheap when unchanged; also re-applies the DPR transform
        const {W,H}=viewSize(this.canvas);
        this.ctx.clearRect(0,0,W,H);
        if(this.scene==='tank')       this.tank?.render(dt);
        else if(this.scene==='breed') this.breeding?.render(dt);
        else if(this.scene==='home')  this.home?.render(dt);
        else if(this.scene==='dive')  this.dive?.render(dt); // phase 8 (js/scenes/dive.js)
        else                          this.fishing?.render(dt);
      }
    };
    this.raf=requestAnimationFrame(frame);
  },

  switchScene(s){
    if(s!=='aqua') UIManager._stopAquaPreview();
    // (phase 5: 小憩 resets per boat trip in Game.goToZone; a trip ends when you leave the water)
    if(s!=='fishing'&&s!=='dive') this._onTrip=false;
    this.scene=s; this.tank.active=s==='tank'; this.fishing.active=s==='fishing';
    if(s!=='fishing') document.body.classList.remove('fish-reveal'); // V3-I: the catch-card layout class never outlives the scene
    if(this.home) this.home.active=s==='home';
    if(this.breeding) this.breeding.active=s==='breed';
    if(this.dive) this.dive.active=s==='dive'; // phase 8: created on first use by js/scenes/dive.js
    document.getElementById('game-shell').dataset.scene=s;
    // Canvas visibility
    this.canvas.style.display=(s==='tank'||s==='fishing'||s==='breed'||s==='home'||s==='dive')?'':'none';
    // HTML scenes
    const htmlScenes={city:'city-view',zones:'zone-view',shop:'scene-shop',aqua:'scene-aqua',bounty:'scene-bounty',lab:'scene-lab'};
    for(const [k,id] of Object.entries(htmlScenes)){
      const el=document.getElementById(id); if(el) el.style.display=(s===k)?'':'none';
    }
    UIManager.closePanel();
    // Active tab: 城市 tab covers city/zones/shop/aqua/bounty
    document.querySelectorAll('.scene-tab').forEach(t=>{
      const ts=t.dataset.scene;
      t.classList.toggle('active', ts===s||(ts==='city'&&['city','zones','shop','aqua','bounty','lab'].includes(s)));
    });
    // Feed FAB: visible in tank and breed scenes
    const feedFab=document.getElementById('feed-fab');
    if(feedFab){ feedFab.classList.toggle('hidden',s!=='tank'&&s!=='breed'); }
    // Close feed menu when switching scenes
    document.getElementById('feed-menu')?.classList.add('hidden');
    const staminaOverlay=document.getElementById('stamina-overlay');
    if(staminaOverlay){ staminaOverlay.classList.toggle('hidden',s!=='fishing'); }
    AudioManager.switchScene(s);
    const h=document.getElementById('fishing-hint');
    clearTimeout(this._hintTimer);
    if(s==='fishing'){ h.classList.remove('hidden'); this._hintTimer=setTimeout(()=>h.classList.add('hidden'),4200); }
    else h.classList.add('hidden');
    if(s==='city') UIManager.updateCityUI();
    if(s==='zones') UIManager._refreshZoneView(this.state);
    if(s==='shop')  UIManager._renderShop(this.state);
    if(s==='aqua')  UIManager._renderAqua(this.state);
    if(s==='bounty')UIManager._renderBounty(this.state);
    if(s==='lab')   UIManager._renderLab(this.state);
  },

  _addTankQuiet(typeId){
    const f=new Fish(typeId); f.x=120+Math.random()*480; f.baseY=100+Math.random()*220; f.y=f.baseY;
    this.state.tankFish.push(f); this.state.addCollection(typeId, f.colorVariant||'normal');
  },

  sellStack(typeId){
    const stacks=this.state.stacks||{}; const cnt=stacks[typeId]||0; if(!cnt)return;
    const def=FISH_TYPES[typeId]; const total=cnt*(def?.basePrice||1)*SELL_PRICE_MULT;
    this.state.coins+=total; stacks[typeId]=0;
    this._requestAutosave();
    AudioManager.sfxSell();
    this.notify(`卖出 ${def?.name} ×${cnt}，+${total}🪙`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },
  convertStack(typeId){
    const stacks=this.state.stacks||{}; const cnt=stacks[typeId]||0; if(cnt<10)return;
    const batches=Math.floor(cnt/10); const scoreGain=batches*5;
    stacks[typeId]=cnt-batches*10;
    this.notify(`${FISH_TYPES[typeId]?.name} ×${batches*10} 换得 ${scoreGain} 积分！`,'success');
    this._addScore(scoreGain);
    UIManager.refresh('basket'); UIManager.updateHUD();
  },
  toTank(idx){
    const f=this.state.basket[idx]; if(!f)return;
    // phase 7: 10 + 2 per aquarium star + tank upgrades (Aquarium.capacity)
    const cap=this.tankCapacity?this.tankCapacity():12+(this.state.inventory?.tank_light||0)*2+(this.state.inventory?.deluxe_tank||0)*8+(this.state.inventory?.golden_tank||0)*10;
    if(this.state.tankFish.length>=cap){this.notify(`鱼缸已满！（${cap} 条）水族馆星级越高，能养的鱼越多`,'warning');return;}
    // Move the SAME fish object (keeps id, genes, gender, level, parents, tameness…)
    this.state.basket.splice(idx,1);
    f.moveTo('tank');
    this.state.tankFish.push(f);
    AudioManager.sfxToTank();
    this.notify(`${f.def.name} 放入鱼缸！`,'success');
    UIManager.refresh('basket'); UIManager.updateHUD();
  },

  sellFish(idx){
    const f=this.state.basket[idx]; if(!f)return;
    const price=getSellPrice(f);
    this.state.coins+=price; this.state.basket.splice(idx,1);
    this._requestAutosave();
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
    this.state.tankFish.splice(idx,1);
    f.moveTo('basket');
    this.state.basket.push(f);
    this.notify(`${f.def.name} 移至鱼篮`,'info');
    UIManager.refresh('library'); UIManager.updateHUD();
  },

  sellAllBasket(){
    if(!this.state.basket.length){this.notify('鱼篮是空的','warning');return;}
    let total=0; for(const f of this.state.basket) total+=getSellPrice(f);
    this.state.coins+=total; this.state.basket=[];
    this._requestAutosave();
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
    const gIcon=f.gender==='F'?'♀':'♂';
    const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const strain=fishStrainName(f), nick=(f.nick||'').trim(), gen=f.generation||1;
    const vm=Genetics2.valueMultiplier(genomeOf(f));
    const muts=(f.mutations||[]).map(m=>`<span class="g2-mut-chip">突变！${esc(describeMutation(m))}</span>`).join('');
    const html=`
      <div class="fds-header">
        <div class="fds-thumb" style="box-shadow:0 0 18px ${f.def.glow}">${UIManager._fishThumbOf(f,176,140,'width:100%;height:100%;object-fit:contain;')}</div>
        <div class="fds-title-block">
          <div class="fds-name">${esc(nick||strain)}<span class="gender-badge gender-${f.gender||'M'}">${gIcon}</span></div>
          ${nick?`<div class="g2-strain-sub">${esc(strain)}</div>`:''}
          <div class="fds-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div>
          <div class="fds-meta">${stage.label} · 第${gen}代 · 售价 ${price}🪙${vm>1.05?` <span class="g2-value" title="基因品相加成">品相×${vm.toFixed(2)}</span>`:''}</div>
          ${source==='tank'?_needsBarsHTML(f):''}
          ${source==='tank'?`<div class="fds-tame-wrap"><div class="fds-tame-bar"><div class="fds-tame-fill" style="width:${f.tameness||0}%"></div></div><span class="fds-tame-txt">亲昵度 ${f.tameness||0}%${(f.tameness||0)>=60?' 🐠不逃跑':''}</span></div>`:''}
        </div>
      </div>
      <form class="g2-rename" onsubmit="event.preventDefault();Game.renameFish('${source}',${idx},this.elements.nick.value)">
        <input name="nick" maxlength="12" placeholder="给它起个名字…" value="${esc(nick)}" aria-label="昵称">
        <button class="btn btn-sm btn-primary" type="submit">起名</button>
      </form>
      ${muts?`<div class="g2-muts">${muts}</div>`:''}
      <div class="fds-divider"></div>
      <div class="fds-section-title">基因 <span class="g2-sub">亮 = 显现 · 暗 = 隐藏（会遗传）· ? = 神秘隐性</span></div>
      ${_geneTableHTML(f)}
      <div class="fds-divider"></div>
      <div class="fds-section-title">家谱</div>
      ${_lineageTreeHTML(f)}
    `;
    document.getElementById('fish-detail-content').innerHTML=html;
    document.getElementById('fish-detail-overlay').classList.remove('hidden');
  },

  closeFishDetail(){
    document.getElementById('fish-detail-overlay')?.classList.add('hidden');
  },

  _earnScore(rarity){ this._addScore(SCORE_RARITY[rarity]||0); },

  // The single entry point for exploration score: handles level-up pearls and zone unlocks.
  _addScore(pts){
    pts=Number(pts)||0; if(pts<=0)return;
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
    this._requestAutosave(); // called once per successful catch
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
    const boat=document.getElementById('zone-boat-global');
    const route=UIManager._zoneRoute?UIManager._zoneRoute(zoneId):null;
    this.state.currentZone=zoneId;
    AudioManager.sfxButton();
    if(!boat||!route){this.switchScene('fishing');return;}
    // Phase 6: the boat leaves the harbour and sails the dotted route to the zone, leaving a wake.
    const chart=boat.parentElement; chart.classList.add('sailing');
    chart.querySelector(`.chart-zone[data-zone="${zoneId}"]`)?.classList.add('zc-target');
    const DURATION=2400, t0=performance.now();
    let lastWake=0;
    const tick=()=>{
      const raw=Math.min((performance.now()-t0)/DURATION,1);
      const t=raw<0.5?2*raw*raw:(4-2*raw)*raw-1; // ease-in-out
      const p=route.at(t), q=route.at(Math.min(1,t+0.02));
      boat.style.left=`${p.x/route.W*100}%`; boat.style.top=`${p.y/route.H*100}%`;
      boat.classList.toggle('flip', q.x<p.x-0.01);
      if(raw-lastWake>0.06 && raw<0.95){ lastWake=raw;
        const w=document.createElement('span'); w.className='zc-wake'; w.style.left=boat.style.left; w.style.top=boat.style.top;
        chart.appendChild(w); setTimeout(()=>w.remove(),1400); }
      if(raw<1){requestAnimationFrame(tick);}
      else{setTimeout(()=>{ chart.classList.remove('sailing'); this.switchScene('fishing'); },120);}
    };
    requestAnimationFrame(tick);
  },

  // Bought fish: a genome that really shows the advertised trait (seed search, else alleles set directly).
  _makeVariantFish(typeId, variant, seed){
    const fish=new Fish(typeId,'basket'); fish.age=0;
    fish.genes=genomeForVariant(typeId, variant, seed ?? ((Math.random()*2**32)>>>0));
    fish.colorVariant=genomeVariant(fish.genes);
    this.state?.noteTraits(fish);
    return fish;
  },

  /** Player nickname for a fish (detail view). Empty name → back to the strain name. */
  renameFish(source, idx, name){
    const list=source==='tank'?this.state.tankFish:this.state.basket, f=list?.[idx]; if(!f) return;
    f.nick=String(name||'').replace(/[<>"'&]/g,'').trim().slice(0,12);
    this._requestAutosave();
    this.notify(f.nick?`它现在叫「${f.nick}」了 💕`:`已恢复品系名：${fishStrainName(f)}`,'success');
    this.showFishDetail(source, idx);
    UIManager.refreshActive();
  },

  buyFish(typeId){
    const def=FISH_TYPES[typeId]; if(!def||def.rarity==='legendary'){this.notify('无法购买','error');return;}
    const stock=_getDailyAquaStock(this.state);
    const stockItem=stock.find(x=>x.fishTypeId===typeId);
    const variant=stockItem?.colorVariant||'normal';
    const aq=this.state.aquaStock; if(aq&&!Array.isArray(aq.bought)) aq.bought=[];
    if(stockItem&&aq.bought.includes(typeId)){this.notify('今日已售罄','warning');return;}
    const price=aquaBuyPrice(this.state, typeId, variant);
    if(this.state.coins<price){this.notify(`金币不足（需要 ${price}🪙）`,'warning');return;}
    if(this.state.basket.length>=8){this.notify('鱼篮已满！','warning');return;}
    this.state.coins-=price;
    const fish=this._makeVariantFish(typeId, variant, _aquaSeed(this.state, typeId, false));
    this.state.basket.push(fish);
    if(stockItem) aq.bought.push(typeId);
    this._requestAutosave();
    const pearlRewB=this.state.addCollection(typeId, variant);
    if(pearlRewB>0){ this.state.pearls=(this.state.pearls||0)+pearlRewB; this.notify(`✨ 图鉴完成！+${pearlRewB}🐚`,'achievement'); }
    AudioManager.sfxBuy?.();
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
    this._requestAutosave();
    AudioManager.sfxBuy?.();
    this.notify(`购买了 ${item.name}！`,'success');
    UIManager.updateHUD();
    if(UIManager.activeCityPanel==='shop') UIManager._cityShop(this.state);
  },

  // 小憩: +25, once per fishing trip (plan §4.1)
  restStamina(){
    const st=this.state.stamina??100, mx=this.state.maxStamina||100;
    if(this.state.napUsedThisTrip){ this.notify('这次出海已经小憩过了，下次出海再休息吧 💤','warning'); return; }
    if(st>=mx){ this.notify('体力充沛，不需要休息 💪','info'); return; }
    this.state.napUsedThisTrip=true;
    this.state.stamina=Math.min(mx,st+25);
    UIManager._updateStaminaBar(this.state);
    this.notify('小憩片刻，恢复了一些体力 💤','success');
    UIManager.updateHUD();
  },

  // Phase 5: sleeping happens only at home, in bed (Game.askSleep / Game.sleep below).
  // Kept as a compatibility entry point: at home it asks to sleep, elsewhere it explains.
  goSleep(){
    if(this.askSleep){ if(this.scene==='home') this.askSleep(); else this.notify('只能回家在床上睡觉哦 🛏️','info'); return; }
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
    if(typeof Aquarium!=='undefined' && this.state.tank) Aquarium.today(this.state).fed++;
    // Away from the tank (breed room FAB): the keeper feeds the tank directly.
    if(this.scene!=='tank' && typeof Aquarium!=='undefined'){ Aquarium.feedAll(AQ.FEED_PELLET*1.6); }
    // Spawn food particles in TankScene
    else if(this.tank){
      const W=this.tank.canvas.logicalW||this.tank.canvas.width;
      for(let i=0;i<4;i++){
        const fx=W*0.2+Math.random()*W*0.6;
        this.tank._foodParticles.push({ x:fx, y:0, vy:0.8+Math.random()*0.5, sway:Math.random()*Math.PI*2, eaten:false, alpha:1 });
      }
    }
    // Eating while fishing restores a little stamina
    if(this.scene==='fishing'){
      this.state.stamina=Math.min(this.state.maxStamina||100,(this.state.stamina??0)+12);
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
    this._requestAutosave();
    // 黄金鱼缸立即生效
    if(itemId==='golden_tank') this.notify('黄金鱼缸已激活！鱼缸容量+10 🏆','achievement');
    else this.notify(`购买了 ${item.name}！`,'success');
    AudioManager.sfxBuy?.();
    UIManager.updateHUD();
    UIManager._renderShop(this.state);
  },

  buyPearlFish(typeId, colorVariant){
    const stock=_getDailyPearlStock(this.state);
    const item=stock.find(x=>x.fishTypeId===typeId&&x.colorVariant===colorVariant);
    if(!item){this.notify('该鱼今日已售出','warning');return;}
    if((this.state.pearls||0)<item.pricePearl){this.notify(`珍珠不足（需要 ${item.pricePearl}🐚）`,'warning');return;}
    if(this.state.basket.length>=8){this.notify('鱼篮已满！','warning');return;}
    this.state.pearls-=item.pricePearl;
    const fish=this._makeVariantFish(typeId, colorVariant, _aquaSeed(this.state, typeId, true));
    this.state.basket.push(fish);
    const pearlRewP=this.state.addCollection(typeId, colorVariant);
    if(pearlRewP>0){ this.state.pearls=(this.state.pearls||0)+pearlRewP; this.notify(`✨ 图鉴完成！+${pearlRewP}🐚`,'achievement'); }
    // remove from today's pearl stock so can't buy twice
    this.state.aquaStock.pearlItems=this.state.aquaStock.pearlItems.filter(x=>!(x.fishTypeId===typeId&&x.colorVariant===colorVariant));
    this._requestAutosave();
    AudioManager.sfxBuy?.();
    this.notify(`购入了 ${FISH_TYPES[typeId]?.name}（${COLOR_VARIANT_LABELS[colorVariant]||colorVariant}）！`,'achievement');
    UIManager.updateHUD();
    UIManager._renderAqua(this.state);
  },

  claimBounty(idx){
    const orders=_getBounties(this.state);
    const order=orders[idx]; if(!order||order.status!=='complete')return;
    this.state.coins+=order.reward; order.status='claimed';
    this._addScore(Math.ceil(order.reward/10)); UIManager.updateCityUI();
    // Hard bounties (rare/legendary fish) award 1 pearl
    const def=FISH_TYPES[order.fishTypeId];
    const pearlBonus=(def&&(def.rarity==='rare'||def.rarity==='legendary'))?1:0;
    if(pearlBonus){this.state.pearls=(this.state.pearls||0)+pearlBonus;}
    this._requestAutosave();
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
    this._requestAutosave();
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
    const serialize = f => ({ id:f.id, type:f.type, genes:f.genes, colorVariant:f.colorVariant, gender:f.gender,
      generation:f.generation||1, birthScale:f.birthScale, age:f.age, level:f.level, xp:f.xp,
      tameness:f.tameness||0, parentA:f.parentA||null, parentB:f.parentB||null, rarity:f.def.rarity,
      nick:f.nick||'', mutations:f.mutations||[], revealed:f.revealed||null,
      hunger:f.hunger??20, mood:f.mood??65 });
    br.fishA = serialize(fA);
    br.fishB = serialize(fB);
    br.since = this._breedNow(); // game-clock ms: tonight's pair lays tomorrow morning
    br.lastEggTime = 0; br.eggRoll = 0;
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
    if(Number.isInteger(data.id)) f.id=data.id; // same fish identity as before it entered the breed room
    f.genes=data.genes; f.colorVariant=data.colorVariant; f.gender=data.gender;
    f.generation=data.generation||1; f.birthScale=data.birthScale||0.6;
    f.age=data.age||0; f.level=data.level||1; f.xp=data.xp||0;
    f.tameness=data.tameness||0;
    f.parentA=data.parentA||null; f.parentB=data.parentB||null;
    f.nick=data.nick||''; f.mutations=data.mutations||[]; f.revealed=data.revealed||null;
    if(Number.isFinite(data.hunger)) f.hunger=data.hunger;
    if(Number.isFinite(data.mood)) f.mood=Math.max(data.mood, 60); // the cozy breed room cheers them up
    f.colorVariant=genomeVariant(genomeOf(f));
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
      baby.genes = migrateGenes(fry.genes, fry.colorVariant, fry.type);
      baby.genes.gen = fry.gen || baby.genes.gen;
      baby.colorVariant = genomeVariant(baby.genes);
      baby.gender = fry.gender; baby.generation = fry.gen;
      baby.parentA = fry.parentA||null; baby.parentB = fry.parentB||null;
      baby.mutations = Array.isArray(fry.mutations) ? fry.mutations : [];
      this.state.basket.push(baby);
      br.fry.splice(idx, 1);
      this.state.addCollection(fry.type, baby.colorVariant);
      const newTraits = this.state.noteTraits(baby);
      this.state.stats.bred++;
      this._requestAutosave();
      const unlocked = this.state.checkAchievements();
      AudioManager.sfxBreed && AudioManager.sfxBreed();
      const name = fishDisplayName(baby);
      if(fry.isMutation || baby.mutations.length) setTimeout(()=>this.showRareCatch(baby, baby.mutations.length?`🧬 突变！${describeMutation(baby.mutations[0])}`:'🧬 基因突变！'),200);
      else this.notify(`✨ ${name} 长大成幼鱼了！已移入鱼篮`, 'achievement');
      if(newTraits.length) setTimeout(()=>this.notify(`📖 图鉴新性状：${newTraits.map(t=>GENE_TRAIT_LABELS[t]||t).join('、')}`,'achievement'),900);
      unlocked.forEach((a,i)=>setTimeout(()=>this.notify(`🏆 成就：${a}`,'achievement'),500+i*400));
    } else {
      this.notify(`🦐 喂食了！还需 ${5-fry.fedCount} 次`, 'info');
    }
    UIManager.refresh('breed');
    UIManager.updateHUD();
  },

  /* ---------- breeding on the game clock (phase 7) ----------
     Plan §5: pair tonight → eggs tomorrow morning → hatch the morning after. All breeding
     timestamps (br.since, br.lastEggTime, egg.laidAt, egg.hatchAt) are game-clock ms (_getGameMs);
     a game "day" for breeding turns over at 06:00, so pairing at 01:00 still lays the next morning. */
  _breedNow(){ return typeof _getGameMs==='function' ? _getGameMs() : Date.now(); },
  /** Breeding day of a game-clock ms (day boundary at 06:00). */
  _breedDay(ms){ return Math.floor((ms/60000 - CLOCK_DAY_START)/1440) + 1; },
  /** Game-clock ms of 06:00 on a day. */
  _morningMs(day){ return ((day-1)*1440 + CLOCK_DAY_START)*60000; },
  /** Short "when" label for a game-clock ms: 明早 / 后天早上 / N 天后 / 即将. */
  breedEta(ms){
    if(!ms) return '';
    const now=this._breedNow(); if(ms<=now) return '即将';
    const d=this._breedDay(ms)-this._breedDay(now);
    return d<=0?'今天':d===1?'明早':d===2?'后天早上':`${d} 天后`;
  },
  /** Old saves stored real-time ms (Date.now()); move them onto the game clock once. */
  _fixBreedClock(br){
    if(!br) return;
    const now=this._breedNow(), real=v=>Number(v)>1e11;
    if(real(br.since)||real(br.lastEggTime)){ br.since=now; br.lastEggTime=0; br.eggRoll=0; }
    if(br.eggRoll>4) br.eggRoll=0; // legacy 10–15 minute roll
    for(const e of br.eggs||[]) if(real(e.hatchAt)||real(e.laidAt)){ e.laidAt=now; e.hatchAt=this._morningMs(this._breedDay(now)+1); }
  },
  // When the current pair lays next (game-clock ms of a 06:00), or null when the room is not paired.
  // 1.4–2.0 days (rolled once per cycle in br.eggRoll) × season × compatibility (× 0.5 with 繁育催化剂),
  // rounded to whole mornings, at least the next one.
  nextEggAt(){
    const br=this.state?.breedRoom; if(!br||!br.fishA||!br.fishB) return null;
    this._fixBreedClock(br);
    if(!(br.eggRoll>0)) br.eggRoll = 1.4 + Math.random()*0.6;
    const sc=SEASON_CONFIG[getCurrentSeason()], compat=getSpeciesCompatibility(br.fishA.type, br.fishB.type);
    const boost=(this.state.inventory?.breed_boost||0) > 0; // 繁育催化剂: halves the next egg interval
    const days=Math.max(1, Math.min(5, Math.round(br.eggRoll * sc.intervalMult * compat.intervalMult * (boost?0.5:1))));
    return this._morningMs(this._breedDay(br.lastEggTime || br.since || this._breedNow()) + days);
  },

  // A hidden recessive showed up in an offspring → its parents are proven carriers (breed panel stops showing "?").
  _revealCarriers(snap, allele){
    if(!snap||!Number.isInteger(snap.id)) return;
    const br=this.state.breedRoom;
    for(const f of [br.fishA, br.fishB, ...this.state.tankFish, ...this.state.basket]){
      if(f && f.id===snap.id && genomeOf(f).SP.includes(allele)) f.revealed=Object.assign({}, f.revealed, { [allele]:true });
    }
  },

  _checkBreedRoom(){
    const br = this.state.breedRoom;
    if(!br) return;
    this._fixBreedClock(br);
    const now = this._breedNow(); // game-clock ms
    const say = (m,t) => { if(!this._quietBreed) this.notify(m,t); };

    // Egg laying — only when both fish are present and under the 10-egg cap
    if(br.fishA && br.fishB){
      const season = getCurrentSeason();
      const sc = SEASON_CONFIG[season];
      const compat = getSpeciesCompatibility(br.fishA.type, br.fishB.type);
      const inv = this.state.inventory||(this.state.inventory={});
      const boost = (inv.breed_boost||0) > 0;
      if(now >= this.nextEggAt()){
        br.lastEggTime = now; br.eggRoll = 0;
        const pending = (br.eggs||[]).filter(e=>!e.hatched).length;
        if(pending >= 10){
          say('🥚 繁育室已有10枚卵，请等待孵化', 'info');
        } else {
          // phase 7: a happy pair lays more (Aquarium.breedMult: 0.7–1.3 from the pair's mood)
          const moodMult = typeof Aquarium!=='undefined' ? Aquarium.breedMult(br) : 1;
          const count = Math.min(Math.round((sc.eggMin + Math.floor(Math.random()*(sc.eggMax - sc.eggMin + 1))) * moodMult), 10 - pending);
          if(count === 0){
            say(`${sc.icon} ${sc.name}季繁育不活跃，这次没有产卵`, 'info');
          } else {
            const genesA = genomeOf(br.fishA), genesB = genomeOf(br.fishB);
            const lucky = (inv.lucky_gene||0) > 0; // 幸运基因液: doubles mutation chance for this clutch
            if(boost){ inv.breed_boost--; say('⚗️ 繁育催化剂生效：产卵间隔减半','info'); }
            if(lucky){ inv.lucky_gene--;  say('🧬 幸运基因液生效：本窝突变概率×2','info'); }
            // compact lineage snapshots (parent + its parents) taken at laying time
            const parentA = ancestorSnap(br.fishA), parentB = ancestorSnap(br.fishB);
            const gen = Math.max(br.fishA.generation||1, br.fishB.generation||1) + 1;
            for(let i=0;i<count;i++){
              // species: chart / compatibility / mutation rules (unchanged); genome: Genetics 2.0 Mendelian cross
              const offType = getBreedResult(br.fishA.type, br.fishB.type, compat.mutMult*(lucky?2:1), gen-1);
              const genes = Genetics2.breed(genesA, genesB, { luckyGene: lucky, mutationRate: 0.006 });
              const mutations = genes.mutations||[]; delete genes.mutations; genes.gen = gen;
              const isMutation = offType!==br.fishA.type && offType!==br.fishB.type;
              br.eggs.push({
                genes, offType, isMutation, mutations,
                laidAt: now, layReal: Date.now() + i*600,         // layReal: real ms, only for the laying animation
                hatchAt: this._morningMs(this._breedDay(now) + 1), // hatches the next morning
                gen, parentA, parentB, // snapshot at laying time
              });
            }
            AudioManager.sfxBreed && AudioManager.sfxBreed();
            br.lastLayReal = Date.now();
            say(`${sc.icon} 繁育室发现了 ${count} 枚鱼卵！`, 'achievement');
          }
        }
      }
    }

    // Hatch check — runs regardless of whether fish are still present
    if(!Array.isArray(br.eggs)) br.eggs=[];
    if(!Array.isArray(br.fry))  br.fry=[];
    const hatched = br.eggs.filter(e => !e.hatched && now >= e.hatchAt);
    for(const egg of hatched){
      egg.hatched = true;
      // Eggs hatch into fry, not directly into the basket
      if(!br.fry) br.fry = [];
      const genes = migrateGenes(egg.genes, null, egg.offType);
      const fry = {
        type: egg.offType,
        genes,
        colorVariant: genomeVariant(genes),
        gender: Math.random()<0.5?'M':'F',
        gen: egg.gen,
        fedCount: 0,
        isMutation: egg.isMutation,
        mutations: egg.mutations||[],
        // parents snapshotted when the egg was laid; legacy eggs without a snapshot fall back to the current pair
        parentA: ('parentA' in egg) ? egg.parentA : ancestorSnap(br.fishA),
        parentB: ('parentB' in egg) ? egg.parentB : ancestorSnap(br.fishB),
      };
      br.fry.push(fry);
      // a recessive special showing in the baby proves both parents carry it
      for(const a of HIDDEN_SPECIALS) if(genes.SP[0]===a&&genes.SP[1]===a){ this._revealCarriers(fry.parentA,a); this._revealCarriers(fry.parentB,a); }
      AudioManager.sfxBreed && AudioManager.sfxBreed();
      const strain = fishStrainName({ type:egg.offType, genes });
      const hatchMsg = egg.isMutation
        ? `🌟 基因突变！孵出了 ${strain} 鱼苗！喂丰年虾帮它长大`
        : fry.mutations.length ? `🧬 突变！${describeMutation(fry.mutations[0])} —— ${strain} 鱼苗`
        : `🐣 ${strain} 孵化为鱼苗！在繁育室用丰年虾喂养`;
      say(hatchMsg, 'achievement');
      // Spawn hatch particles in breeding scene
      if(this.scene==='breed' && this.breeding) {
        const ea = this.breeding._eggAnim[br.eggs.indexOf(egg)];
        if(ea) this.breeding.spawnHatchParticles(ea.x, ea.y);
      }
    }
    br.eggs = br.eggs.filter(e => !e.hatched);
    if(hatched.length) this._requestAutosave();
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
    document.getElementById('rco-name').textContent=fishDisplayName(fish)||def.name;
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
      const mockFish={id:fish.id||0, type:def.id, def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.5, genes:fish.genes||null, colorVariant:fish.colorVariant||'normal'};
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
