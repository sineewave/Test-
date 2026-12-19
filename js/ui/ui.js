'use strict';
// AquaWorld — UIManager
/* ============================================
   UI MANAGER
   Icons come from js/ui/icons.js (icon(), iconFor()). Static HTML declares
   data-icon="name" [data-icon-size="20"]; _injectIcons() fills them at init.
   ============================================ */

// Rarity labels per ART_DIRECTION §2. Colours come from CSS tokens (.r-<rarity>), not RARITY_COLORS.
const UI_RARITY_LABEL = { common:'普通', uncommon:'少见', rare:'稀有', legendary:'传说', mutant:'变异' };
const UI_RARITY_VAR = { common:'var(--rarity-common)', uncommon:'var(--rarity-uncommon)', rare:'var(--rarity-rare)', legendary:'var(--rarity-legendary)', mutant:'var(--rarity-mutant)' };
const _rarityChip = r => `<span class="rarity-chip r-${r}">${UI_RARITY_LABEL[r]||r}</span>`;
const _esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const _coin  = (n, size=14) => `<span class="price">${icon('coin',size)}${n}</span>`;
const _pearl = (n, size=14) => `<span class="price pearl">${icon('pearl',size)}${n}</span>`;
const _empty = (ic, line, extra='') => `<div class="empty-state${extra}"><div class="empty-ic">${icon(ic,28)}</div><div>${line}</div></div>`;
/* ── Breeding 2.0: genome rows (breed panel + fish detail) ──────────────────────
   Each locus shows the fish's two alleles as chips: bright = shows on the fish, dim = hidden
   (can still pass to babies), "?" = a hidden rare special (白化/荧光/幽灵/龙鳞) nobody has seen yet. */
const _G2_CHIP_TXT = {
  PT:{N:'原',V:'虎',H:'霓',S:'斑',X:'网',R:'云',G:'霞',C:'三'}, PS:{f:'细',m:'中',c:'粗'}, BS:{s:'修',n:'标',d:'高',r:'圆'},
  FN:{n:'标',l:'长',f:'扇',x:'叉',v:'纱'}, SZ:{s:'迷',N:'标',G:'巨'}, SP:{'0':'–',F:'荧',A:'白',M:'金',H:'幽',D:'龙'},
};
const _G2_CHIP_COL = { PT:'#e8a25c', PS:'#6fb4bf', BS:'#6fa868', FN:'#4f9fb6', SZ:'#c9a24a',
  SP:{ '0':'#56707b', F:'#2fd3b5', A:'#f2b8c8', M:'#e0b33c', H:'#a9cfe3', D:'#ff8a4a' } };
const _G2_LOCUS_HINT = { BC:'身体的主色。两种不同颜色会混合', SC:'花纹和鳍的颜色', PT:'身上的花纹，强势的花纹会盖住弱的',
  PS:'花纹的粗细', BS:'身材：修长 / 标准 / 高身 / 圆胖', FN:'鳍和尾巴。飘纱要两份才会出现', SZ:'个头。迷你要两份才会出现',
  SP:'特殊外观：荧光、白化、金属、幽灵、龙鳞（多为隐性）' };
/** Which of a locus' two alleles show on the fish → [bool, bool]. Mirrors Genetics2's dominance rules. */
function _alleleShown(g, k){
  const [a,b]=g[k], L=Genetics2.LOCI[k].alleles;
  if(a===b) return [true,true];
  switch(k){
    case 'BC': case 'SC': { const ra=!!L[a].rec, rb=!!L[b].rec; return ra===rb?[true,true]:[!ra,!rb]; }
    case 'PS': case 'BS': return [true,true]; // blended
    case 'PT': {
      if(['HV','GS','CR'].includes([a,b].sort().join(''))) return [true,true];
      if((L[a].codom&&b==='N')||(L[b].codom&&a==='N')) return [true,true];
      return L[a].dom>=L[b].dom?[true,false]:[false,true];
    }
    case 'FN': {
      if([a,b].sort().join('')==='fl') return [true,true];
      if(L[a].rec) return [false,true]; if(L[b].rec) return [true,false];
      return L[a].dom>=L[b].dom?[true,false]:[false,true];
    }
    case 'SZ': return a==='s'?[false,true]:b==='s'?[true,false]:[true,true];
    case 'SP': { const m=g[k].includes('M'); return g[k].map(x=>x==='M'||(x==='0'&&!m)); }
  }
  return [true,true];
}
function _geneRowData(f){
  const g=genomeOf(f), e=Genetics2.express(g), known=knownHiddenAlleles(f);
  const val={ BC:e.base.label, SC:e.second.label, PT:e.pattern.type==='none'?'原种花纹':e.pattern.label,
    PS:e.pattern.scale<0.8?'细纹':e.pattern.scale<1.3?'中纹':'粗纹', BS:e.body.label, FN:e.fin.label, SZ:e.size.label,
    SP:e.special.names.join('·')||'无' };
  return Genetics2.LOCUS_KEYS.map(k=>{
    const shown=_alleleShown(g,k);
    const chips=g[k].map((a,i)=>{
      const isCol=k==='BC'||k==='SC', C=isCol?Genetics2.COLORS[a]:null;
      const hidden=k==='SP'&&!shown[i]&&HIDDEN_SPECIALS.includes(a);
      return { a, on:shown[i], q:hidden&&!known.has(a), known:hidden&&known.has(a),
        txt:isCol?C.name:(_G2_CHIP_TXT[k]?.[a]??a),
        col:isCol?`hsl(${C.h},${Math.max(C.s,10)}%,${Math.min(C.l,80)}%)`:(k==='SP'?_G2_CHIP_COL.SP[a]:_G2_CHIP_COL[k]),
        dark:isCol&&C.l>75, title:alleleLabel(k,a) };
    });
    return { k, label:Genetics2.LOCI[k].label, hint:_G2_LOCUS_HINT[k], chips, value:val[k],
      carrier:chips.some(c=>c.q), proven:chips.some(c=>c.known) };
  });
}
function _geneCellHTML(row){
  const chips=row.chips.map(c=>c.q
    ? `<i class="g2-chip g2-q" title="也许藏着稀有的隐性基因">?</i>`
    : `<i class="g2-chip ${c.on?'g2-on':'g2-off'}${c.dark?' g2-dark':''}" style="--c:${c.col}" title="${_esc(c.title)}${c.on?'':'（隐藏）'}">${_esc(c.txt)}</i>`).join('');
  const tag=row.carrier?'<span class="g2-carrier">携带者?</span>':row.proven?'<span class="g2-carrier g2-proven">携带</span>':'';
  return `<span class="g2-cell">${chips}<span class="g2-val">${_esc(row.value)}</span>${tag}</span>`;
}
/** Single-fish gene table (fish detail). */
function _geneTableHTML(f){
  let h='<div class="g2-grid g2-grid-1">';
  for(const r of _geneRowData(f)) h+=`<span class="g2-locus" title="${r.hint}">${r.label}</span>${_geneCellHTML(r)}`;
  return h+'</div>';
}
/* ── Lineage: the fish, its parents, its grandparents (compact snapshots) ── */
function _lineageNode(s, role, self){
  if(!s) return `<div class="lin-node lin-unknown"><div class="lin-thumb">?</div><div class="lin-name">野生</div><div class="lin-role">${role}</div></div>`;
  const like={ type:s.type, genes:self?genomeOf(s):snapGenome(s), id:0 };
  const name=self?fishDisplayName(s):(s.name||fishStrainName(like));
  const gi=s.gender==='F'?'♀':'♂';
  return `<div class="lin-node${self?' lin-self':''} r-${FISH_TYPES[s.type]?.rarity||'common'}" title="${_esc(name)}">
    <div class="lin-thumb">${UIManager._fishThumbOf(like,96,78,'width:46px;height:37px;object-fit:contain;')}</div>
    <div class="lin-name">${_esc(name)}</div><div class="lin-role">${role} <span class="gender-${s.gender||'M'}">${gi}</span></div></div>`;
}
function _lineageTreeHTML(f){
  const A=f.parentA, B=f.parentB, gen=f.generation||1;
  if(!A&&!B) return `<div class="lin-tree"><div class="lin-row">${_lineageNode(f,'本鱼',true)}</div>
    <div class="lin-note">野生的第 1 代，还没有家谱。让它当爸爸妈妈，孩子会记住它！</div></div>`;
  const hasGP=[A,B].some(p=>p&&(p.parentA||p.parentB));
  let h='<div class="lin-tree">';
  if(hasGP) h+=`<div class="lin-row lin-gp">${[A,B].map(p=>`<div class="lin-pair">${_lineageNode(p?.parentA,'祖辈')}${_lineageNode(p?.parentB,'祖辈')}</div>`).join('')}</div>`;
  h+=`<div class="lin-row lin-p"><div class="lin-pair">${_lineageNode(A,'亲本')}${_lineageNode(B,'亲本')}</div></div>`;
  h+=`<div class="lin-row">${_lineageNode(f,`第${gen}代`,true)}</div></div>`;
  return h;
}

/** Relative "last played" text from a timestamp. */
function _ago(ts){
  if(!ts) return '';
  const s=Math.max(0,(Date.now()-ts)/1000);
  if(s<60) return '刚刚';
  if(s<3600) return `${Math.floor(s/60)} 分钟前`;
  if(s<86400) return `${Math.floor(s/3600)} 小时前`;
  if(s<86400*30) return `${Math.floor(s/86400)} 天前`;
  return new Date(ts).toLocaleDateString('zh-CN');
}

const UIManager = {
  active: null,
  init() {
    this._injectIcons();
    document.querySelectorAll('.menu-btn').forEach(btn=>btn.addEventListener('click',()=>this.toggle(btn.dataset.panel)));
    document.getElementById('panel-backdrop').addEventListener('click',()=>this.closePanel());
    // Phase 5: tabs go through Game.navTab (捕捞 → dock map; leaving the water = boat ride home)
    document.querySelectorAll('.scene-tab').forEach(tab=>tab.addEventListener('click',()=>{
      if(Game.navTab) Game.navTab(tab.dataset.scene); else Game.switchScene(tab.dataset.scene);
    }));
    this._initTabIndicator();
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
    ['shop-shelves','aqua-floor','bounty-board','lab-body'].forEach(id=>this._watchScroll(document.getElementById(id)));
    document.querySelectorAll('.panel-content').forEach(el=>this._watchScroll(el));
    this.updateSoundBtn();
    this._wrapGame();
  },

  // ── Icons for static HTML: <el data-icon="coin" data-icon-size="18"> ──
  _injectIcons(root=document){
    root.querySelectorAll('[data-icon]:not([data-icon-done])').forEach(el=>{
      el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon, Number(el.dataset.iconSize)||20));
      el.setAttribute('data-icon-done','');
    });
  },

  // ── Scene tabs: sliding indicator under the active segment ──
  _initTabIndicator(){
    const nav=document.getElementById('scene-tabs'); if(!nav) return;
    const sync=()=>this._syncTabIndicator();
    // game.js toggles .active on tabs directly, so observe class changes.
    // (Observe the tab buttons only — the indicator's own class changes must not re-trigger this.)
    if(window.MutationObserver){
      const mo=new MutationObserver(sync);
      nav.querySelectorAll('.scene-tab').forEach(t=>mo.observe(t,{attributes:true,attributeFilter:['class']}));
    }
    if(window.ResizeObserver) new ResizeObserver(()=>this._syncTabIndicator(true)).observe(nav);
    window.addEventListener('resize',()=>this._syncTabIndicator(true));
    sync();
  },
  _syncTabIndicator(instant){
    const nav=document.getElementById('scene-tabs'), ind=nav?.querySelector('.tab-indicator'); if(!ind) return;
    const tab=nav.querySelector('.scene-tab.active');
    if(!tab || !tab.offsetWidth){ ind.classList.remove('ready'); return; }
    const x=tab.offsetLeft, w=tab.offsetWidth;
    if(ind._x===x && ind._w===w && ind.classList.contains('ready')) return;
    const first=!ind.classList.contains('ready');
    if(instant||first) ind.classList.add('no-anim');
    ind.style.setProperty('--ind-x',x+'px'); ind.style.setProperty('--ind-w',w+'px');
    ind._x=x; ind._w=w; ind.classList.add('ready');
    if(instant||first){ void ind.offsetWidth; ind.classList.remove('no-anim'); }
  },

  // ── Game integration (game.js is not edited; we wrap at runtime) ──────
  // Every state-changing Game action re-renders whichever panel/scene is open,
  // so index-based buttons can never act on a stale list.
  _wrapGame(){
    if(typeof Game==='undefined' || Game._uiWrapped) return;
    Game._uiWrapped=true;
    Game.notify=(msg,type)=>this.toast(msg,type);
    const ACTIONS=['toTank','sellFish','release','fromTank','sellAllBasket','releaseAllBasket','sellCommonBasket', // V6-T: was sellStack / convertStack
     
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
    // Fish detail (markup from game.js): token rarity chip + coin icon instead of raw text/emoji.
    const origDetail=Game.showFishDetail;
    if(typeof origDetail==='function') Game.showFishDetail=function(...args){
      const r=origDetail.apply(this,args);
      UIManager._polishFishDetail();
      return r;
    };
    const origRare=Game.showRareCatch;
    if(typeof origRare==='function') Game.showRareCatch=function(fish,...rest){
      const r=origRare.call(this,fish,...rest);
      const el=document.getElementById('rco-rarity'), rar=fish?.def?.rarity;
      if(el && rar){ el.textContent=UI_RARITY_LABEL[rar]||rar; el.style.color=UI_RARITY_VAR[rar]||''; }
      return r;
    };
  },
  _polishFishDetail(){
    const root=document.getElementById('fish-detail-content'); if(!root) return;
    const rEl=root.querySelector('.fds-rarity');
    if(rEl){
      const rar=(rEl.textContent||'').replace('●','').trim();
      if(UI_RARITY_LABEL[rar]){ rEl.removeAttribute('style'); rEl.innerHTML=_rarityChip(rar); }
    }
    const meta=root.querySelector('.fds-meta');
    if(meta) meta.innerHTML=meta.innerHTML.replace(/(\d+)🪙/g,(m,n)=>_coin(n,13));
    const tame=root.querySelector('.fds-tame-txt');
    if(tame) tame.textContent=tame.textContent.replace(/\s*🐠/,' · ');
  },
  _afterAction(){
    if(!Game.state) return;
    this.refreshActive();
    if(Game.scene==='shop') this._renderShop(Game.state);
    else if(Game.scene==='bounty') this._renderBounty(Game.state);
    else if(Game.scene==='lab') this._renderLab(Game.state);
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
  // ── Big-decision confirm dialog (V6) ──────────────────────
  /** A real 「确定吗？」 dialog for choices that lose something you can't get back (release all, delete a save…).
   *  opts: { title, body (html), ok, cancel, danger } — onOk runs only after the player taps the confirm button. */
  confirmBig(opts, onOk){
    { const prev = document.getElementById('aqw-confirm'); if (prev) { if (prev._close) prev._close(); else prev.remove(); } } // V6 fix: also drop its Esc listener
    const o=Object.assign({ title:'确定吗？', body:'', ok:'确定', cancel:'再想想', danger:true }, opts||{});
    const el=document.createElement('div'); el.id='aqw-confirm'; el.className='aqw-confirm';
    el.innerHTML=`<div class="aqw-confirm-box" role="alertdialog" aria-modal="true" aria-labelledby="aqw-confirm-t">
      <div class="aqw-confirm-ic">${icon(o.danger?'warning':'info',26)}</div>
      <h3 id="aqw-confirm-t">${_esc(o.title)}</h3><div class="aqw-confirm-body">${o.body}</div>
      <div class="aqw-confirm-btns"><button type="button" class="btn aqw-confirm-no">${_esc(o.cancel)}</button>
      <button type="button" class="btn ${o.danger?'btn-danger':'btn-primary'} aqw-confirm-yes">${_esc(o.ok)}</button></div></div>`;
    const close=()=>{ el.remove(); document.removeEventListener('keydown',key,true); }; el._close=close;
    const key=e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(); } };
    el.addEventListener('click',e=>{ if(e.target===el) close(); });
    el.querySelector('.aqw-confirm-no').onclick=close;
    el.querySelector('.aqw-confirm-yes').onclick=()=>{ close(); try{ onOk&&onOk(); }catch(err){ console.error(err); } };
    document.addEventListener('keydown',key,true);
    document.body.appendChild(el);
    el.querySelector('.aqw-confirm-no').focus();
  },
  /** Fish worth a dialog before selling/releasing: rare+, bred, named, levelled or awakened. */
  _precious(f){
    if(!f) return false;
    return this._needsConfirm(f) || !!f.nick || (f.level||1)>=3 || (typeof Bloodline!=='undefined' && Bloodline.awakened?.(f));
  },
  _fishLabel(f){ return _esc((f.nick?f.nick+'·':'')+f.def.name); },
  /** Fish actions from basket/library. Fish are addressed by id, not by (possibly stale) index. */
  fishAct(action, fishId, btn){
    if(this._touchMoved) return;
    const gs=Game.state; if(!gs) return;
    const list=action==='fromTank'?gs.tankFish:gs.basket;
    const idx=list.findIndex(f=>f.id===fishId);
    if(idx<0){ this.toast('这条鱼已经不在这里了','warning'); this.refreshActive(); return; }
    const m={sell:'sellFish',release:'release',toTank:'toTank',fromTank:'fromTank'}[action];
    const f=list[idx];
    if((action==='sell'||action==='release') && this._precious(f)){ // V6: a real dialog instead of a second tap
      const verb=action==='sell'?'卖掉':'放生';
      const why=[f.def.rarity==='legendary'?'传说鱼':f.def.rarity==='rare'?'稀有鱼':'', (f.generation||1)>1?`第 ${f.generation} 代繁育鱼`:'', f.nick?'你起过名字':'', (f.level||1)>=3?`Lv${f.level}`:'',
        (typeof Bloodline!=='undefined'&&Bloodline.awakened?.(f))?'觉醒血脉':''].filter(Boolean).join(' · ');
      this.confirmBig({ title:`确定要${verb}「${this._fishLabel(f)}」吗？`, body:`<p>${why}</p><p>${verb}之后就找不回来了。</p>`, ok:`确定${verb}` },
        ()=>{ const i=(action==='fromTank'?gs.tankFish:gs.basket).findIndex(x=>x.id===fishId); if(i>=0) this.act(()=>Game[m](i)); });
      return;
    }
    this.act(()=>Game[m](idx));
  },
  bulkAct(action, btn){
    const gs=Game.state; if(!gs) return;
    if(!gs.basket.length){ this.act(()=>action==='sell'?Game.sellAllBasket():Game.releaseAllBasket()); return; }
    // V6: always ask before 全部卖出 / 全部放生 — show how many, what it's worth, and which precious fish are in there.
    const n=gs.basket.length, total=gs.basket.reduce((s,f)=>s+(typeof getSellPrice==='function'?getSellPrice(f):0),0);
    const prec=gs.basket.filter(f=>this._precious(f));
    const verb=action==='sell'?'卖出':'放生';
    const list=prec.length?`<p class="aqw-confirm-warn">其中有 ${prec.length} 条珍贵的鱼：${prec.slice(0,4).map(f=>this._fishLabel(f)).join('、')}${prec.length>4?' 等':''}</p>`:'';
    const body=action==='sell'?`<p>鱼篮里 ${n} 条鱼，一共能卖 ${_coin(total,14)}。</p>${list}`:`<p>鱼篮里的 ${n} 条鱼都会游走，不会得到金币${total?`（卖掉能得 ${_coin(total,14)}）`:''}。</p>${list}<p>放生之后就找不回来了。</p>`;
    this.confirmBig({ title:`确定要全部${verb}吗？`, body, ok:`全部${verb}`, danger:action!=='sell'||prec.length>0 },
      ()=>this.act(()=>action==='sell'?Game.sellAllBasket():Game.releaseAllBasket()));
  },
  /** Save panel: overwriting or deleting a slot asks first. */
  saveSlotAct(kind, slotId){
    const s=SaveSystem.load(slotId);
    const name=s?_esc(s.name):'';
    if(kind==='del'){
      if(!s){ Game.delSave(slotId); return; }
      return this.confirmBig({ title:`确定删除档位 ${slotId} 吗？`, body:`<p>「${name}」${s.data?' · '+this._saveStats(s.data):''}</p><p>删除后无法恢复。想留个底，可以先用「备份存档」导出。</p>`, ok:'删除存档' }, ()=>Game.delSave(slotId));
    }
    const run=()=>kind==='named'?Game.saveNamed(slotId):Game.save(slotId);
    if(s && Number(slotId)!==Game.slotId) return this.confirmBig({ title:`覆盖档位 ${slotId}？`, body:`<p>档位 ${slotId} 里已经有「${name}」，存进去会把它替换掉。</p>`, ok:'覆盖' }, run);
    run();
  },

  // ── Toasts ────────────────────────────────────────────────
  // Max 3 visible; identical consecutive messages collapse into one with a ×N counter.
  _TOAST_MAX:3,
  _TOAST_ICON:{ info:'info', success:'check', warning:'warning', error:'warning', achievement:'trophy' },
  toast(msg, type='info'){
    const area=document.getElementById('notification-area'); if(!area) return;
    // The toast carries its own type icon, so drop a leading emoji from game messages.
    msg=String(msg).replace(/^(?:\p{Extended_Pictographic}|️|‍|\s)+/u,'')||String(msg);
    const live=[...area.children].filter(c=>!c.classList.contains('leaving'));
    const last=live[live.length-1];
    const life=type==='achievement'?3400:2600;
    const q=this._toastQ||(this._toastQ=[]); // V4-Q: toasts past the cap wait their turn
    const lastQ=q[q.length-1];
    if(lastQ && lastQ.msg===msg && lastQ.type===type){ lastQ.n++; return; }
    if(!q.length && last && last._msg===msg && last._type===type){
      last._n=(last._n||1)+1;
      const c=last.querySelector('.toast-count'); c.textContent=`×${last._n}`; c.hidden=false;
      last.classList.remove('bump'); void last.offsetWidth; last.classList.add('bump');
      clearTimeout(last._t); last._t=setTimeout(()=>this._dismissToast(last),life);
      return;
    }
    // V4-Q: never more than the lane holds; the rest queue, and the oldest toast hurries along.
    if(live.length>=this._toastCap()){
      q.push({msg,type,n:1});
      this._hurryToast(live[0]);
      return;
    }
    this._showToast(area, msg, type, 1, q.length?1800:life);
  },
  _showToast(area, msg, type, n, life){
    const el=document.createElement('div');
    el.className=`notification notification-${type}`;
    el.setAttribute('role', type==='error'||type==='warning'?'alert':'status');
    el.innerHTML=`<span class="toast-ic" aria-hidden="true">${icon(this._TOAST_ICON[type]||'info',18)}</span><span class="toast-msg"></span><span class="toast-count" hidden></span>`;
    el.querySelector('.toast-msg').textContent=msg;
    el._msg=msg; el._type=type; el._n=n;
    if(n>1){ const c=el.querySelector('.toast-count'); c.textContent=`×${n}`; c.hidden=false; }
    area.appendChild(el);
    this.placeToasts(); // V5-Q: keep the lane off headers, NPC cards and sheets
    requestAnimationFrame(()=>el.classList.add('show'));
    el._t=setTimeout(()=>this._dismissToast(el),life);
    return el;
  },
  /* ── V5-Q: floating UI (toasts, the event banner) never sits on a scene header, an NPC card, the market board,
     the harbor card, the story guide bubble or an open sheet. Each floater keeps its CSS spot while that is clear;
     otherwise it moves to the first clear spot: just under the obstacle (when that is still near the top), docked
     above the bottom bar, or the clear gap that overlaps least. Re-checked while toasts are live. ── */
  _V5Q_AVOID:'.sub-scene-header, .hb-head, #v4b-expo .vx-head, .npc-card, .aqua-market-board, #shop-tabs, .hb-card, #story-bubble, #evg-banner, #p9-talk, .panel.panel-open, .map-hud, #p7-hud',
  v5qAvoidRects(self){
    const out=[];
    for(const e of document.querySelectorAll(this._V5Q_AVOID)){
      if(e===self || (self && (self.contains(e)||e.contains(self)))) continue;
      if(e.classList.contains('hidden') || e.closest('.hidden') || !e.getClientRects().length) continue;
      if(e.id==='evg-banner' && !e.classList.contains('show')) continue;
      const cs=getComputedStyle(e); if(cs.visibility==='hidden' || cs.display==='none' || parseFloat(cs.opacity)<0.05) continue;
      const r=e.getBoundingClientRect(); if(r.width<8 || r.height<8 || r.bottom<0 || r.top>innerHeight) continue;
      out.push({ left:r.left, right:r.right, top:r.top, bottom:r.bottom, el:e });
    }
    return out;
  },
  /** Free vertical band for floaters: under the top bar, above the bottom menu bar (client px). */
  _v5qBand(){
    const top=document.getElementById('console-top'), menu=document.getElementById('menu-bar');
    const t=top && top.getClientRects().length && getComputedStyle(top).display!=='none' ? top.getBoundingClientRect().bottom : 0;
    const m=menu && menu.getClientRects().length && getComputedStyle(menu).display!=='none' ? menu.getBoundingClientRect().top : innerHeight;
    return { top:t+6, bottom:Math.min(innerHeight, m)-8 };
  },
  /** Place a floater (absolutely positioned in #game-shell). Returns the chosen client top (or null = CSS spot kept). */
  v5qPlace(el, o={}){
    if(!el || !el.isConnected) return null;
    const shell=document.getElementById('game-shell'); if(!shell) return null;
    const prev=el._v5qTop;
    el.style.top=''; el.style.bottom=''; el.style.marginTop='';
    const r=el.getBoundingClientRect(); if(!r.width) { el._v5qTop=null; return null; }
    const h=Math.max(r.height, o.minH||44), L=r.left-4, R=r.right+4;
    const avoid=this.v5qAvoidRects(el).filter(a=>a.left<R && a.right>L);
    const band=this._v5qBand();
    const over=top=>{ let s=0; for(const a of avoid){ const y=Math.min(top+h,a.bottom)-Math.max(top,a.top); if(y>0) s+=y; } return s; };
    if(!over(r.top) && r.top>=band.top-8 && r.top+h<=band.bottom+8) { el._v5qTop=null; return null; }
    // the spot we used last frame is still clear: stay put (no hopping while the lane grows)
    const sh=shell.getBoundingClientRect();
    const set=top=>{ el.style.top=Math.round(top-sh.top)+'px'; el.style.bottom='auto'; el.style.marginTop='0px'; el._v5qTop=top; return top; };
    if(prev!=null && prev>=band.top && prev+h<=band.bottom && !over(prev)) return set(prev);
    const near=band.top+(band.bottom-band.top)*0.3;
    const below=avoid.map(a=>a.bottom+8).filter(y=>y>=band.top && y+h<=band.bottom && !over(y)).sort((a,b)=>a-b);
    const dock=band.bottom-h;
    const cands=[...below.filter(y=>y<=near), ...(o.noDock?[]:[dock]), ...below.filter(y=>y>near), band.top];
    for(const y of cands) if(y>=band.top-1 && y+h<=band.bottom+1 && !over(y)) return set(y);
    // nothing fully clear: the candidate that overlaps least
    let best=cands[0], bo=1e9; for(const y of cands){ const v=over(y); if(v<bo){ bo=v; best=y; } }
    return set(Math.max(band.top, Math.min(band.bottom-h, best)));
  },
  placeToasts(){
    const area=document.getElementById('notification-area'); if(!area) return;
    const live=[...area.children].filter(c=>!c.classList.contains('leaving'));
    if(!live.length){ area.style.top=''; area.style.bottom=''; area.style.marginTop=''; area._v5qTop=null; clearInterval(this._v5qPT); this._v5qPT=0; return; }
    // the bottom sheet's top lane (V4-Q) on phones stays where it is: _toastCap() already fits it above the sheet
    const shell=document.getElementById('game-shell');
    if(window.innerWidth<=740 && shell && shell.classList.contains('has-panel')){ area.style.top=''; area.style.bottom=''; area.style.marginTop=''; area._v5qTop=null; }
    else this.v5qPlace(area, { minH: live.length*52 });
    if(!this._v5qPT) this._v5qPT=setInterval(()=>this.placeToasts(), 400);
  },
  /** V4-Q: how many toasts fit in the current lane. Phone with a bottom sheet open: toasts sit in the
   *  top lane (style.css) and only as many as fit above the sheet show; the rest queue. */
  _toastCap(){
    const shell=document.getElementById('game-shell');
    if(window.innerWidth<=740 && shell && shell.classList.contains('has-panel')){
      const pan=this.active && document.getElementById(`panel-${this.active}`);
      const area=document.getElementById('notification-area');
      if(pan && area){
        const top=area.getBoundingClientRect().top, pr=pan.getBoundingClientRect();
        // the sheet may still be sliding in: use its resting top (bottom − height)
        const rest=Math.min(pr.top, window.innerHeight-(parseFloat(getComputedStyle(pan).bottom)||0)-pr.height);
        return Math.max(1, Math.min(this._TOAST_MAX, Math.floor((rest-top+8)/54)));
      }
      return 1;
    }
    return this._TOAST_MAX;
  },
  _hurryToast(el){
    if(!el || el._hurried || el.classList.contains('leaving')) return;
    el._hurried=true; clearTimeout(el._t); el._t=setTimeout(()=>this._dismissToast(el),900);
  },
  /** V4-Q: a sheet opened under live toasts: trim them to what the lane holds now. */
  _fitToasts(){
    const area=document.getElementById('notification-area'); if(!area) return;
    const live=[...area.children].filter(c=>!c.classList.contains('leaving'));
    const cap=this._toastCap();
    while(live.length>cap){ const el=live.shift(); this._toastQ=this._toastQ||[]; this._toastQ.unshift({msg:el._msg,type:el._type,n:el._n||1}); clearTimeout(el._t); el.remove(); }
  },
  _dismissToast(el){
    if(!el || el.classList.contains('leaving')) return;
    clearTimeout(el._t); el.classList.add('leaving'); el.classList.remove('show');
    setTimeout(()=>{ el.remove(); this._nextToast(); this.placeToasts(); },320); // V5-Q
  },
  _nextToast(){
    const q=this._toastQ; if(!q||!q.length) return;
    const area=document.getElementById('notification-area'); if(!area) return;
    const live=[...area.children].filter(c=>!c.classList.contains('leaving'));
    while(q.length && live.length<this._toastCap()){
      const t=q.shift();
      live.push(this._showToast(area, t.msg, t.type, t.n, q.length?1800:(t.type==='achievement'?3000:2400)));
    }
    if(q.length) this._hurryToast(live[0]);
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

  // ── Panels: open slides in (280ms); close slides out, then hides ──
  _PANEL_MS:280,
  toggle(id){ this.active===id?this.closePanel():this.openPanel(id); },
  openPanel(id){
    const el=document.getElementById(`panel-${id}`); if(!el)return;
    const switching=!!this.active && this.active!==id;
    this.closePanel(switching);            // switching panels: hide the old one at once
    AudioManager.sfxButton();
    this.active=id;
    const bd=document.getElementById('panel-backdrop');
    clearTimeout(bd._hideT); bd.classList.remove('hidden'); requestAnimationFrame(()=>bd.classList.add('show'));
    document.getElementById('game-shell')?.classList.add('has-panel');
    setTimeout(()=>this._fitToasts(), this._PANEL_MS+20); // V4-Q
    document.getElementById('feed-menu')?.classList.add('hidden');
    this.toggleEnvPop(false);
    clearTimeout(el._hideT);
    el.classList.remove('hidden');
    if(switching){ el.classList.add('panel-open'); }
    else { void el.offsetWidth; requestAnimationFrame(()=>el.classList.add('panel-open')); }
    document.querySelector(`.menu-btn[data-panel="${id}"]`)?.classList.add('active');
    const pc=el.querySelector('.panel-content'); if(pc) pc.scrollTop=0;
    this.refresh(id, true);
  },
  closePanel(instant){
    if(!this.active)return;
    const el=document.getElementById(`panel-${this.active}`);
    if(el){
      el.classList.remove('panel-open');
      clearTimeout(el._hideT);
      if(instant===true) el.classList.add('hidden');
      else el._hideT=setTimeout(()=>el.classList.add('hidden'),this._PANEL_MS);
    }
    const bd=document.getElementById('panel-backdrop');
    if(instant!==true){
      bd.classList.remove('show'); clearTimeout(bd._hideT);
      bd._hideT=setTimeout(()=>bd.classList.add('hidden'),this._PANEL_MS);
      document.getElementById('game-shell')?.classList.remove('has-panel');
    }
    document.querySelectorAll('.menu-btn').forEach(b=>b.classList.remove('active')); this.active=null;
    this._breedSig=null;
  },
  refresh(id, force){
    const gs=Game.state; if(!gs)return;
    const pc=this._c(id), top=pc?pc.scrollTop:0;
    const r=({basket:()=>this._basket(gs),breed:()=>this._breed(gs,force),codex:()=>this._codex(gs),save:()=>this._save(gs),settings:()=>this._settings(gs),library:()=>this._library(gs),quest:()=>this._questLog?.(gs)})[id]?.(); // quest: phase 9b (js/questlog.js)
    if(pc && !force && pc.scrollTop!==top) pc.scrollTop=top;
    if(pc) this._updScrollCue(pc);
    return r;
  },
  _c(id){ return document.querySelector(`#panel-${id} .panel-content`); },

  // ── Fish thumbnails (canvas-rendered, cached as data URLs) ──
  _fishThumb(typeId, colorVariant='normal'){
    const def=FISH_TYPES[typeId], src=ASSETS.fish[`fish_${typeId}`];
    if(imgReady(src)) return `<img src="${src}" alt="" style="width:40px;height:32px;object-fit:contain;">`;
    if(!UIManager._thumbCache) UIManager._thumbCache={};
    const cacheKey=`${typeId}_${colorVariant}`;
    if(!UIManager._thumbCache[cacheKey]){
      const TW=96, TH=78;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.8/fw, TH*0.8/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const mockFish={def, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25, genes:null, colorVariant};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, fw, fh, mockFish);
      drawColorVariantOverlay(ctx, mockFish, fw, fh);
      ctx.restore();
      UIManager._thumbCache[cacheKey]=oc.toDataURL();
    }
    return `<img src="${UIManager._thumbCache[cacheKey]}" alt="" style="width:40px;height:32px;object-fit:contain;">`;
  },
  /** Thumbnail of THIS fish's genome (strain colours, fins, size) — cached by phenotype signature. */
  _fishThumbOf(f, W=96, H=78, style='width:40px;height:32px;object-fit:contain;'){
    const type=f.type??f.def?.id, def=FISH_TYPES[type]; if(!def) return '';
    const like={ id:f.id||0, type, def, genes:genomeOf(f), colorVariant:f.colorVariant||'normal', level:f.level||1, aw:typeof Bloodline!=='undefined'?Bloodline.awStyle(f):'' }; // V5-G
    const key=`${Fish2Genes.signature(like)}|${W}x${H}`;
    const C=this._thumbOfCache||(this._thumbOfCache=new Map());
    let url=C.get(key);
    if(!url){
      const oc=document.createElement('canvas'); oc.width=W; oc.height=H;
      const ctx=oc.getContext('2d'), fw=def.size.w, fh=def.size.h, sc=Math.min(W*0.8/fw, H*0.8/fh);
      ctx.save(); ctx.translate(W/2,H/2); ctx.scale(sc,sc);
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, fw, fh, { ...like, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25 });
      ctx.restore();
      url=oc.toDataURL(); C.set(key,url);
      if(C.size>400) C.delete(C.keys().next().value);
    }
    return `<img src="${url}" alt="" style="${style}">`;
  },
  /** Fish name markup: nickname (with strain underneath) or the strain name. */
  _fishNameHTML(f){
    const nick=(f.nick||'').trim(), strain=fishStrainName(f);
    return nick?`<span class="fish-name">${_esc(nick)}</span><span class="g2-strain-sub">${_esc(strain)}</span>`:`<span class="fish-name">${_esc(strain)}</span>`;
  },
  /** Generation + mutation chips for rows. */
  _lineageChips(f){
    const g=f.generation||f.gen||1;
    return (g>1?`<span class="g2-gen-chip" title="第${g}代">G${g}</span>`:'')+((f.mutations||[]).length?`<span class="g2-mut-chip" title="${_esc(f.mutations.map(describeMutation).join('；'))}">突变</span>`:'');
  },
  _fishPortrait(typeId, colorVariant='normal'){
    // Larger canvas for bounty poster portrait (no inline size — lets container CSS control)
    const def=FISH_TYPES[typeId], src=ASSETS.fish[`fish_${typeId}`];
    if(imgReady(src)) return `<img src="${src}" alt="" style="object-fit:contain;width:100%;height:100%;">`;
    if(!UIManager._portraitCache) UIManager._portraitCache={};
    const cacheKey=`${typeId}_${colorVariant}`;
    if(!UIManager._portraitCache[cacheKey]){
      const TW=176, TH=140;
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
    return `<img src="${UIManager._portraitCache[cacheKey]}" alt="" style="object-fit:contain;width:100%;height:100%;">`;
  },
  _fishSilhouette(typeId){
    if(!UIManager._silhouetteCache) UIManager._silhouetteCache={};
    if(!UIManager._silhouetteCache[typeId]){
      const def=FISH_TYPES[typeId];
      const TW=96, TH=78;
      const oc=document.createElement('canvas'); oc.width=TW; oc.height=TH;
      const ctx=oc.getContext('2d');
      const fw=def.size.w, fh=def.size.h;
      const scale=Math.min(TW*0.8/fw, TH*0.8/fh);
      ctx.save(); ctx.translate(TW/2, TH/2); ctx.scale(scale, scale);
      const silDef={...def, body:'#6a8592', fin:'#55707d', eye:'#6a8592', glow:'rgba(0,0,0,0)'};
      const mockFish={def:silDef, wobble:0, wobblePhase:Math.PI*0.5, glowPulse:Math.PI*0.25, genes:null, colorVariant:'normal'};
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, silDef, fw, fh, mockFish);
      ctx.restore();
      // Flatten to a single-tone silhouette
      ctx.globalCompositeOperation='source-in'; ctx.fillStyle='#5a7682'; ctx.fillRect(0,0,TW,TH);
      UIManager._silhouetteCache[typeId]=oc.toDataURL();
    }
    return `<img src="${UIManager._silhouetteCache[typeId]}" alt="" style="width:40px;height:32px;object-fit:contain;">`;
  },
  _variantBadge(f){
    return f.colorVariant&&f.colorVariant!=='normal'
      ?`<span class="variant-badge variant-${f.colorVariant}">${COLOR_VARIANT_LABELS[f.colorVariant]||f.colorVariant}</span>`:'';
  },
  _genderBadge(g){ return `<span class="gender-badge gender-${g||'M'}" title="${g==='F'?'雌':'雄'}">${g==='F'?'♀':'♂'}</span>`; },

  // ── Basket ────────────────────────────────────────────────
  _basket(gs){
    const el=this._c('basket');
    // V6-T: the stack (功能鱼) warehouse is gone — every fish is a real fish in the basket. Quick sell + holding pool:
    const pool=typeof Keep!=='undefined'?Keep.pool(gs):[];
    if(!gs.basket.length&&!pool.length){
      el.innerHTML=_empty('basket','鱼篮是空的，去「捕捞」场景钓几条鱼吧');
      return;
    }
    let html='';
    if(pool.length) html+=`<button class="v6t-poolbar" onclick="Keep.openView('pool')">${icon('wave',16)}<span><b>暂养池 ${pool.length}/${Keep.poolCap(gs)}</b><small>大鱼在这里等水族馆的大展缸（开放海域缸 · 深海巨缸 · 超大巨型缸）</small></span>${icon('arrow-right',16)}</button>`;
    if(gs.basket.length){
      html+=`<div class="section-head">${icon('basket',16)}鱼篮<span class="count">${gs.basket.length} 条</span></div><div class="fish-list">`;
      html+=gs.basket.map((f,i)=>{
        const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
        const tankBtn=typeof Keep!=='undefined'?Keep.keepBtnHTML(gs,f) // V6-T: 放入鱼缸 / 送去远洋大缸 / 送去暂养池
          :`<button class="btn btn-sm btn-primary" onclick="UIManager.fishAct('toTank',${f.id},this)">${icon('tank',16)}放入鱼缸</button>`;
        return `<div class="fish-row r-${f.def.rarity}">
          <div class="fish-thumb">${this._fishThumbOf(f)}</div>
          <div class="fish-main">
            <div class="fish-title">${this._fishNameHTML(f)}${this._genderBadge(f.gender)}${_rarityChip(f.def.rarity)}${this._lineageChips(f)}</div>
            <div class="fish-meta"><span class="m">${stage.label}</span>${f.level>1?`<span class="m">Lv.${f.level}</span>`:''}<span class="m price">${icon('coin',14)}${price}</span></div>
          </div>
          <div class="fish-actions">
            ${tankBtn}
            <button class="btn btn-sm btn-gold" onclick="UIManager.fishAct('sell',${f.id},this)">卖出</button>
            <button class="btn btn-sm" onclick="UIManager.fishAct('release',${f.id},this)">放生</button>
            <span class="spacer"></span>
            <button class="btn btn-sm btn-ghost btn-icon" onclick="Game.showFishDetail('basket',${i})" aria-label="详情" title="详情">${icon('info',20)}</button>
          </div>
        </div>`;
      }).join('');
      html+='</div>';
      const qs=typeof Keep!=='undefined'?Keep.quickSellInfo(gs):{n:0,coins:0}; // V6-T: 一键卖出普通鱼
      html+=`<div class="lib-bulk">${qs.n?`<button class="btn btn-sm btn-gold v6t-qsell" onclick="UIManager.act(()=>Game.sellCommonBasket())" title="卖掉鱼篮里没起名、没特殊花色的普通鱼">${icon('coin',16)}一键卖出普通鱼 ×${qs.n} · ${qs.coins}</button>`:''}<button class="btn btn-sm${qs.n?'':' btn-gold'}" onclick="UIManager.bulkAct('sell',this)">${icon('coin',16)}全部卖出</button><button class="btn btn-sm" onclick="UIManager.bulkAct('release',this)">${icon('wave',16)}全部放生</button></div>`;
    }
    el.innerHTML=html;
  },
  toggleObsMode(){
    if(this.active) this.closePanel(true);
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

  // ── Breed ─────────────────────────────────────────────────
  _selectedBreed:{a:null,b:null},
  _touchMoved: false,
  _breedReroll: 0,
  selectBreed(col,idx){
    if(this._touchMoved) return; // Finger moved = scroll, not a tap
    const other=col==='a'?'b':'a';
    if(this._selectedBreed[other]===idx){ Game.notify('左右两侧不能选同一条鱼','warning'); return; }
    if(this._selectedBreed[col]===idx){this._selectedBreed[col]=null;}
    else{this._selectedBreed[col]=idx;}
    document.querySelectorAll(`[data-bcol="${col}"]`).forEach(e=>e.classList.remove('selected'));
    if(this._selectedBreed[col]!==null)
      document.querySelector(`[data-bcol="${col}"][data-bidx="${this._selectedBreed[col]}"]`)?.classList.add('selected');
    this._breedReroll=0;
    this.refresh('breed', true);
  },
  /** 🎲 new sample offspring for the selected pair (deterministic per reroll count). */
  rerollOffspring(){ this._breedReroll++; this.refresh('breed', true); },
  // Cheap signature of everything the breed panel's markup depends on (except countdown text).
  _breedSignature(gs){
    const br=gs.breedRoom||{};
    const gh=f=>f?Fish2Genes.genomeHash(genomeOf(f)):'-';
    if(br.fishA||br.fishB){
      const fd=d=>d?`${d.type}.${d.gender}.${d.generation||1}.${gh(d)}.${d.nick||''}.${Object.keys(d.revealed||{}).join('')}`:'-';
      return ['room',fd(br.fishA),fd(br.fishB),
        (br.eggs||[]).map(e=>`${e.hatched?1:0}@${e.hatchAt}`).join(','),
        (br.fry||[]).map(f=>`${f.type}:${f.fedCount||0}`).join(','),
        gs.inventory?.brine_shrimp||0].join('|');
    }
    const M=GROWTH_STAGES[1].minAge;
    const tankable=typeof Keep!=='undefined'?Keep.breedList(gs):gs.tankFish.filter(f=>f.def.tankable); // V6-T
    return ['sel',tankable.map(f=>`${f.id}${(f.age||0)<M?'i':''}${gh(f)}${f.nick||''}`).join(','),
      this._selectedBreed.a,this._selectedBreed.b].join('|');
  },
  // Update countdown texts in place (no DOM rebuild → taps/hover are never lost).
  // Phase 7: breeding runs on game days (game-clock ms; see Game.breedEta).
  _breedTick(el){
    const now=Game._breedNow?Game._breedNow():Date.now();
    el.querySelectorAll('[data-since]').forEach(s=>{ const d=Game._breedDay?Game._breedDay(now)-Game._breedDay(Number(s.dataset.since)):0; s.textContent=d>0?`已 ${d} 天`:'今天配对'; });
    el.querySelectorAll('[data-hatch]').forEach(s=>{
      const eta=Game.breedEta?Game.breedEta(Number(s.dataset.hatch)):'';
      s.textContent=eta==='即将'?'即将孵化！':`${eta}孵化`;
    });
    const next=typeof Game.nextEggAt==='function'?Game.nextEggAt():null;
    el.querySelectorAll('[data-next-egg]').forEach(s=>{
      if(!next){ s.textContent=''; return; }
      const court=Game.breeding?Game.breeding._secsToLay()<=60:false, eta=Game.breedEta?Game.breedEta(next):'';
      s.textContent=court?'💞 正在求偶，明早就会有鱼卵！':`下一窝鱼卵：${eta}`;
      s.classList.toggle('g2-courting', court);
    });
  },
  _compatColor(c){
    return c.mutMult<=0.8?'var(--kelp-300)':c.mutMult<=1?'var(--water-300)':c.mutMult<=1.5?'var(--apricot-300)':'var(--coral-400)';
  },
  _breed(gs, force){
    const el=this._c('breed'); let html='';
    const sig=this._breedSignature(gs);
    if(!force && sig===this._breedSig && el.childElementCount){ this._breedTick(el); return; }
    this._breedSig=sig;
    const br=gs.breedRoom||{};
    let samples=null; // [{type, genes}] drawn into canvases after the markup is in place
    if(br.fishA||br.fishB){
      html+=`<div class="breed-room-status">
        <div class="brs-header">${icon('plant',20)}繁育室进行中<span class="brs-time" data-since="${br.since||(Game._breedNow?Game._breedNow():Date.now())}"></span></div>
        <div class="brs-fish">`;
      const fishCard=(data,which)=>{
        if(!data) return `<div class="brs-fish-slot empty">空置</div>`;
        const def=FISH_TYPES[data.type];
        return `<div class="brs-fish-card r-${def?.rarity||'common'}">
          <div class="brs-fish-row"><div class="bf-thumb">${this._fishThumbOf(data)}</div>
            <div class="brs-fish-name"><span class="g2-ellipsis">${_esc(fishDisplayName(data))}</span>${this._genderBadge(data.gender)}</div></div>
          <button class="btn btn-sm" onclick="Game.returnFromBreedRoom('${which}')">${icon('back',14)}取回</button>
        </div>`;
      };
      html+=fishCard(br.fishA,'a')+fishCard(br.fishB,'b');
      html+=`</div>`;
      if(br.fishA&&br.fishB) html+=`<div class="g2-next-egg" data-next-egg="1"></div>`;
      if(br.eggs&&br.eggs.length){
        html+=`<div class="brs-box"><div class="brs-box-head">${icon('egg',18)}${br.eggs.length} 枚鱼卵正在孵化</div>`;
        const gchip=o=>{ try{ return typeof Bloodline!=='undefined'&&Bloodline.genChip?Bloodline.genChip(o):''; }catch(err){ return ''; } }; // V5-Q: 纯N / 将觉醒
        br.eggs.forEach((e,i)=>{ html+=`<div class="brs-egg-row"><span class="g2-egg-dot" style="background:${genomeBaseCss(migrateGenes(e.genes,null,e.offType),0.9)}" title="卵色暗示宝宝的主色"></span>卵 ${i+1}${gchip(e)}<span data-hatch="${e.hatchAt}"></span></div>`; });
        html+='</div>';
      } else if(!(br.fry&&br.fry.length)){
        html+=`<div class="brs-hint">水草上还没有鱼卵…</div>`;
      }
      if(br.fry&&br.fry.length){
        const nBrine=gs.inventory?.brine_shrimp||0, hasBrine=nBrine>0;
        html+=`<div class="brs-box"><div class="brs-box-head">${icon('fry',18)}鱼苗 ×${br.fry.length}<span class="aside">${icon('shrimp',14)}丰年虾 ×${nBrine}</span></div>`;
        br.fry.forEach((fry,i)=>{
          const pct=Math.min((fry.fedCount||0)/5*100,100);
          const muts=fry.mutations||[];
          html+=`<div class="brs-fry-row">
            <span class="brs-fry-icon">${this._fishThumbOf(fry,72,58,'width:30px;height:24px;object-fit:contain;')}</span>
            <span class="brs-fry-name"><span class="g2-ellipsis">${_esc(fishStrainName(fry))}</span>${(()=>{ try{ return typeof Bloodline!=='undefined'&&Bloodline.genChip?Bloodline.genChip(fry):''; }catch(err){ return ''; } })()/* V5-Q */}${muts.length?`<span class="g2-mut-chip" title="${_esc(muts.map(describeMutation).join('；'))}">突变！${_esc(describeMutation(muts[0]))}</span>`:''}</span>
            <div class="brs-fry-bar"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div><span class="brs-fry-cnt">${fry.fedCount||0}/5</span></div>
            <button class="btn btn-sm${hasBrine?'':' disabled'}" ${hasBrine?`onclick="Game.feedFry(${i})"`:'disabled'}>${icon('shrimp',14)}喂</button>
          </div>`;
        });
        if(!hasBrine) html+=`<div class="note-warn">${icon('warning',14)}丰年虾不足，请在商场购买</div>`;
        html+='</div>';
      }
      html+=`<button class="btn btn-primary btn-lg btn-block" onclick="Game.switchScene('breed')">进入繁育室${icon('arrow-right',18)}</button>`;
      html+='</div>';
    } else {
      const tankable=typeof Keep!=='undefined'?Keep.breedList(gs):gs.tankFish.filter(f=>f.def.tankable); // V6-T: home tank + big tank
      if(tankable.length<2){ html+=_empty('breed','鱼缸里至少要有 2 条可繁育的鱼'); }
      else{
        html+=`<div class="breed-header">${typeof Keep!=='undefined'&&Keep.bigBuilt(gs)?'从鱼缸和水族馆大展缸里选两条鱼送入繁育室':'从鱼缸里选两条鱼送入繁育室'}</div><div class="breed-select">`; // V6-T
        ['a','b'].forEach(col=>{
          html+=`<div class="breed-col" data-col="${col}"><div class="breed-col-title">鱼 ${col.toUpperCase()}</div>`;
          html+=tankable.map((f,i)=>{
            const isImmature=(f.age||0)<GROWTH_STAGES[1].minAge;
            const clickAttr=isImmature?'title="幼鱼无法繁育"':`onclick="UIManager.selectBreed('${col}',${i})"`;
            return `<div class="breed-fish-option r-${f.def.rarity}${isImmature?' is-immature':''}" data-bcol="${col}" data-bidx="${i}" ${clickAttr}>
              <div class="bf-thumb">${this._fishThumbOf(f)}</div>
              <div class="bf-main">
                <div class="bf-top"><span class="bf-name">${_esc(f.nick||f.def.name)}${this._genderBadge(f.gender)}${typeof Keep!=='undefined'&&Keep.isBigFish(gs,f)?`<span class="tag v6t-bigtag">${Keep.tankName(Keep.tankOf(f))}</span>`:''}</span><span class="bf-tags">${isImmature?'<span class="tag tag-immature">幼鱼</span>':this._lineageChips(f)}<span class="rarity-dot" title="${UI_RARITY_LABEL[f.def.rarity]}"></span></span></div>
                <div class="g2-opt-strain">${_esc(fishStrainName(f))}</div>
              </div></div>`;
          }).join('');
          html+='</div>'; if(col==='a')html+=`<div class="breed-divider">${icon('heart',20)}</div>`;
        });
        html+='</div>';
        const selA=this._selectedBreed.a, selB=this._selectedBreed.b;
        if(selA!==null&&selB!==null&&tankable[selA]&&tankable[selB]){
          const fA=tankable[selA], fB=tankable[selB];
          const compat=getSpeciesCompatibility(fA.type,fB.type);
          const season=getCurrentSeason(); const sc=SEASON_CONFIG[season];
          const approxMin=Math.round(12.5*sc.intervalMult*compat.intervalMult);
          html+=`<div class="breed-compat-row" style="--compat:${this._compatColor(compat)}">
            <span class="bce">${icon('heart',18)}</span>
            <span class="bcl">${compat.label}</span>
            <span class="bcm">${icon(season,14)}${sc.name}季 · 约 ${approxMin} 分钟/窝</span>
          </div>`;
          const v6tWhy=typeof Keep!=='undefined'?Keep.pairBlock(fA,fB,gs):null; // V6-T: home × big-tank pairs, slow legends
          if(v6tWhy) html+=`<div class="note-warn">${icon('warning',14)}${_esc(v6tWhy)}</div>`;
          else if(typeof Keep!=='undefined'){ const n=Keep.pairNote(fA,fB); if(n) html+=`<div class="v6t-breednote">${icon('info',14)}${_esc(n)}</div>`; }
          html+=this._genePairHTML(fA,fB);
          html+=this._oddsHTML(fA,fB);
          const st=this._offspringSamples(fA,fB);
          samples=st.samples; html+=st.html;
          html+=`<button class="btn btn-primary btn-lg btn-block" onclick="Game.moveToBreedRoom(${selA},${selB})">${icon('plant',18)}送入繁育室</button>`;
        } else {
          html+='<button class="btn btn-lg btn-block" disabled>请左右各选一条鱼</button>';
        }
      }
    }
    // Save breed-col scroll positions before overwriting innerHTML
    const prevScrollA = el.querySelector('.breed-col[data-col="a"]')?.scrollTop ?? 0;
    const prevScrollB = el.querySelector('.breed-col[data-col="b"]')?.scrollTop ?? 0;
    el.innerHTML=html;
    this._breedTick(el);
    if(samples) this._drawOffspringSamples(el, samples);
    // Restore scroll positions so a rebuild doesn't snap user back to top
    const colEls = el.querySelectorAll('.breed-col');
    if(colEls[0]) colEls[0].scrollTop = prevScrollA;
    if(colEls[1]) colEls[1].scrollTop = prevScrollB;
    ['a','b'].forEach(col=>{
      if(this._selectedBreed[col]!==null)
        document.querySelector(`[data-bcol="${col}"][data-bidx="${this._selectedBreed[col]}"]`)?.classList.add('selected');
    });
  },

  // ── Breeding 2.0: genome rows, Punnett odds, sample offspring ──
  /** Both parents' genomes side by side: 8 loci, two allele chips each (bright = shown, dim = hidden, ? = maybe a rare recessive). */
  _genePairHTML(fA, fB){
    const head=f=>`<div class="g2-ph">${this._fishThumbOf(f)}<div class="g2-ph-txt"><b>${_esc(fishDisplayName(f))}</b>${this._genderBadge(f.gender)}</div></div>`;
    let h=`<div class="g2-card"><div class="g2-card-head"><span>${icon('dna',16)}基因对照</span><span class="g2-legend"><i class="g2-chip g2-on" style="--c:hsl(26,88%,55%)">橙</i>显现 <i class="g2-chip g2-off" style="--c:hsl(212,70%,46%)">蓝</i>隐藏 <i class="g2-chip g2-q">?</i>神秘</span></div>`;
    h+=`<div class="g2-grid"><span></span>${head(fA)}${head(fB)}`;
    const rA=_geneRowData(fA), rB=_geneRowData(fB);
    for(let i=0;i<rA.length;i++){
      h+=`<span class="g2-locus" title="${rA[i].hint}">${rA[i].label}</span>${_geneCellHTML(rA[i])}${_geneCellHTML(rB[i])}`;
    }
    h+='</div></div>';
    return h;
  },
  /** Offspring odds per trait (Genetics2.odds on what the player knows) as segmented percentage bars. */
  _oddsHTML(fA, fB){
    const mA=maskedGenome(fA), mB=maskedGenome(fB), t=Genetics2.odds(mA,mB);
    const hidden=[fA,fB].some(f=>{ const g=genomeOf(f), k=knownHiddenAlleles(f); return g.SP[0]!==g.SP[1]&&g.SP.some(a=>HIDDEN_SPECIALS.includes(a)&&!k.has(a)); });
    const colCss={}; // colour segments show the real (blended) colour; other traits a calm palette
    for(const x of mA.BC) for(const y of mB.BC){
      const c=Genetics2.express({ ...mA, BC:[x,y] }).base;
      colCss[c.label]=`hsl(${Math.round(c.h)},${Math.round(Math.max(30,c.s))}%,${Math.round(Math.min(62,Math.max(36,c.l)))}%)`;
    }
    const colorOf=label=>colCss[label]||null;
    const PAL=['#5fb3c4','#ffb86b','#86c07a','#d78bff','#ff8a6b','#a8e0e3'];
    let h=`<div class="g2-card"><div class="g2-card-head"><span>${icon('sparkle',16)}宝宝可能长这样</span><span class="g2-sub">每个性状的概率</span></div><div class="g2-odds">`;
    // label inside the segment only when it fits; otherwise it goes in the line below the bar
    const fits=r=>r.pct>=Math.max(20,(r.label.length+4)*5.5);
    for(const [trait,rows0] of Object.entries(t)){
      const rows=rows0.map(r=>trait==='花纹'&&r.label==='素色'?{...r,label:'原种花纹'}:r);
      h+=`<div class="g2-odds-row"><span class="g2-odds-k">${trait}</span><div class="g2-bar">`;
      rows.forEach((r,i)=>{
        const bg=(trait==='主色'&&colorOf(r.label))||(trait==='特殊'&&r.label==='无'?'rgba(159,186,194,0.35)':PAL[i%PAL.length]);
        h+=`<span class="g2-seg" style="flex:${r.pct};background:${bg}" title="${_esc(r.label)} ${r.pct}%">${fits(r)?`${_esc(r.label)} ${r.pct}%`:''}</span>`;
      });
      h+='</div></div>';
      const small=rows.filter(r=>!fits(r));
      if(small.length) h+=`<div class="g2-odds-more">${small.map(r=>`${_esc(r.label)} ${r.pct}%`).join(' · ')}</div>`;
    }
    if(hidden) h+=`<div class="g2-surprise">🎁 有一方身上藏着看不见的隐性基因… 孵出来才知道是什么！</div>`;
    h+='</div></div>';
    return h;
  },
  /** 4 deterministic sample babies (Genetics2.breed with fixed seeds), drawn with Fish 2.0. */
  _offspringSamples(fA, fB){
    const mA=maskedGenome(fA), mB=maskedGenome(fB);
    let key=`${BREED_CHART[`${Math.min(fA.type,fB.type)}-${Math.max(fA.type,fB.type)}`]||''}`;
    const lock=key&&FISH_TYPES[key]?.rarity==='legendary'?legendBreedLock(Math.max(fA.generation||1,fB.generation||1)):null;
    if(lock) key='';
    const base=_strHash(`${fA.id}|${fB.id}`)+this._breedReroll*1013;
    const samples=[];
    for(let i=0;i<4;i++){
      const type=key?Number(key):(i%2?fB.type:fA.type);
      const genes=Genetics2.breed(mA,mB,{ seed:base+i*7919, mutationRate:0 }); delete genes.mutations;
      samples.push({ type, genes, id:0 });
    }
    let h=`<div class="g2-card"><div class="g2-card-head"><span>${icon('egg',16)}可能的后代</span><button class="btn btn-sm btn-ghost g2-reroll" onclick="UIManager.rerollOffspring()" aria-label="再看看">🎲 再看看</button></div><div class="g2-samples">`;
    samples.forEach((s,i)=>{ h+=`<div class="g2-sample"><canvas data-sample="${i}" width="168" height="120"></canvas><div class="g2-sample-name">${_esc(fishStrainName(s))}</div></div>`; });
    h+=`</div>${key?`<div class="g2-sub g2-chart-note">✨ 这一对有机会孵出 ${_esc(FISH_TYPES[key]?.name||'')}！</div>`:lock?`<div class="g2-sub g2-chart-note">✨ 传说中的组合……不过${_esc(lock)}。</div>`:''}</div>`;
    return { html:h, samples };
  },
  _drawOffspringSamples(el, samples){
    el.querySelectorAll('canvas[data-sample]').forEach(c=>{
      const s=samples[Number(c.dataset.sample)]; if(!s) return;
      const def=FISH_TYPES[s.type], ctx=c.getContext('2d'), W=c.width, H=c.height;
      const bg=ctx.createRadialGradient(W/2,H*0.45,0,W/2,H/2,W*0.62);
      bg.addColorStop(0,'#16405e'); bg.addColorStop(1,'#08192a');
      ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
      const sc=Math.min(W*0.78/def.size.w, H*0.74/def.size.h);
      ctx.save(); ctx.translate(W/2,H/2); ctx.scale(sc,sc);
      (FISH_SHAPES[def.shape]||_shapeOval)(ctx, def, def.size.w, def.size.h, { ...s, def, colorVariant:genomeVariant(s.genes), wobble:0, wobblePhase:1.2+Number(c.dataset.sample)*0.7, glowPulse:1 });
      ctx.restore();
    });
  },

  // ── Codex ─────────────────────────────────────────────────
  _codex(gs){
    const el=this._c('codex');
    const total=Object.keys(FISH_TYPES).length;
    const found=Object.keys(gs.collection).length;
    const completed=Object.keys(gs.completedSpecies||{}).length;
    const cv=gs.collectionVariants||{};
    const cs=gs.completedSpecies||{};
    const pct=Math.round(found/Math.max(1,total)*100);
    let html=`<div class="codex-book-header">
      <div class="codex-ring-wrap"><div class="codex-ring" style="--p:${pct}"></div><div class="codex-ring-num">${pct}%</div></div>
      <div class="codex-book-info">
        <div class="codex-book-title">收集册</div>
        <div class="codex-book-stats">
          <span class="cbs-item">已发现 <b>${found}</b>/${total}</span>
          <span class="cbs-item">全收集 <b>${completed}</b></span>
          <span class="cbs-pearl">${icon('pearl',14)}${gs.pearls||0}</span>
        </div>
      </div>
    </div><div class="codex-book-grid">`;
    for(const [id,def] of Object.entries(FISH_TYPES)){
      const got=!!gs.collection[id];
      const isComplete=!!cs[id];
      const available=getVariantsForRarity(def.rarity);
      const variantCount=available.filter(v=>cv[`${id}_${v}`]).length;
      const dotsHTML=got?Object.keys(VARIANT_DOT_COLORS).map(v=>{
        const lit=!!cv[`${id}_${v}`];
        const avail=available.includes(v);
        const col=VARIANT_DOT_COLORS[v];
        if(!avail) return `<span class="vdot vdot-na" title="${COLOR_VARIANT_LABELS[v]||v}"></span>`;
        return `<span class="vdot ${lit?'vdot-lit':'vdot-dim'}" style="${lit?`background:${col}`:''}" title="${COLOR_VARIANT_LABELS[v]||v}"></span>`;
      }).join(''):'';
      html+=`<div class="codex-species-card r-${def.rarity} ${got?'':'card-locked'} ${isComplete?'card-complete':''}" ${got?`onclick="UIManager._codexDetail(${id})" role="button" tabindex="0"`:'aria-label="未发现"'}>
        ${isComplete?`<div class="species-complete-badge" title="全收集">${icon('star',14)}</div>`:''}
        <div class="codex-species-thumb">${got?this._fishThumb(id):this._fishSilhouette(id)}${got?'':`<span class="lock-badge">${icon('lock',14)}</span>`}</div>
        <div class="codex-species-name">${got?def.name:'???'}</div>
        ${got?`<div class="codex-card-rarity">${UI_RARITY_LABEL[def.rarity]} · ${variantCount}/${available.length}${(()=>{const n=Object.keys(GENE_TRAIT_LABELS).filter(k=>cv[`${id}_trait_${k}`]).length;return n?` · 🧬${n}`:"";})()}</div><div class="vdots-row">${dotsHTML}</div>`:'<div class="codex-card-rarity">&nbsp;</div>'}
      </div>`;
    }
    el.innerHTML=html+'</div>';
  },
  /** Gene traits seen on this species (collectionVariants "typeId_trait_*"): lit chips, the rest as "?". */
  _codexTraitsHTML(typeId){
    const cv=Game.state?.collectionVariants||{}, keys=Object.keys(GENE_TRAIT_LABELS);
    const seen=keys.filter(k=>cv[`${typeId}_trait_${k}`]);
    const chips=keys.map(k=>cv[`${typeId}_trait_${k}`]?`<span class="g2-trait g2-trait-on">${GENE_TRAIT_LABELS[k]}</span>`:`<span class="g2-trait">?</span>`).join('');
    return `<div class="codex-detail-subtitle"><span>基因性状</span><b>${seen.length}/${keys.length}</b></div>
      <div class="g2-traits">${chips}</div>
      <div class="g2-sub">在这个物种身上见过的性状。繁育能让隐藏的性状现身！</div>`;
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
      if(!avail) return `<div class="variant-panel variant-na"><div class="vp-dot" style="border:1px dashed var(--ink-600)"></div><div class="vp-label">${label}</div><div class="vp-na-note">不适用</div></div>`;
      return `<div class="variant-panel ${lit?'variant-found':'variant-missing'}">
        <div class="vp-preview ${lit?'':'vp-silhouette'}" style="${lit?`box-shadow:0 0 8px ${col}`:''}">
          <canvas id="cdx-fish-${typeId}-${v}" width="60" height="48"></canvas>
          ${!lit?`<div class="vp-fog">${icon('lock',16)}</div>`:''}
        </div>
        <div class="vp-dot" style="background:${lit?col:'transparent'};border:1px solid ${lit?col:'var(--ink-600)'}"></div>
        <div class="vp-label" style="${lit?'color:var(--text-100)':''}">${label}</div>
      </div>`;
    }).join('');

    el.innerHTML=`<div class="codex-detail r-${def.rarity}">
      <button class="btn btn-sm codex-back-btn" onclick="UIManager.refresh('codex')">${icon('back',16)}返回</button>
      <div class="codex-detail-header">
        <div class="codex-detail-thumb">${this._fishPortrait(typeId)}</div>
        <div class="codex-detail-info">
          <div class="codex-detail-name">${def.name}</div>
          ${_rarityChip(def.rarity)}
          <div class="codex-detail-desc">${def.desc}</div>
          ${isComplete?`<div class="codex-detail-badge">${icon('star',14)}全收集完成</div>`:''}
        </div>
      </div>
      <div class="codex-detail-subtitle"><span>花纹收集</span><b>${available.filter(v=>cv[`${typeId}_${v}`]).length}/${available.length}</b></div>
      <div class="codex-variant-grid">${variantPanels}</div>
      ${this._codexTraitsHTML(typeId)}
    </div>`;

    // Render fish into canvases for found variants
    requestAnimationFrame(()=>{
      for(const v of Object.keys(_CV_WEIGHTS)){
        if(!cv[`${typeId}_${v}`]) continue;
        const c=document.getElementById(`cdx-fish-${typeId}-${v}`); if(!c)continue;
        const ctx=c.getContext('2d'), W=c.width, H=c.height;
        ctx.clearRect(0,0,W,H);
        const bg=ctx.createRadialGradient(W/2,H*0.4,0,W/2,H/2,W*0.6);
        bg.addColorStop(0,'#12344f'); bg.addColorStop(1,'#071624');
        ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
        const f=new Fish(typeId); f.genes=genomeForVariant(typeId,v); f.colorVariant=v; f.birthScale=1; f.age=99999;
        f.x=W/2; f.y=H/2; f.baseY=H/2; f.wobble=0; f.wobblePhase=0; f.glowPulse=Math.PI;
        f.facing=1; drawFish(ctx,f,0);
      }
    });
  },

  // ── Save ──────────────────────────────────────────────────
  _saveStats(d){
    return `<span class="m">${icon('fish',14)}${d.tankFish.length}</span><span class="m">${icon('codex',14)}${Object.keys(d.collection).length}/${Object.keys(FISH_TYPES).length}</span><span class="m coin">${icon('coin',14)}${d.coins||0}</span>`;
  },
  _save(gs){
    const el=this._c('save'), saves=SaveSystem.getAll(); let html=`<div class="section-head">${icon('save',16)}存档位</div>`;
    for(let i=1;i<=3;i++){
      const s=saves[i];
      if(s) html+=`<div class="save-slot filled"><div class="save-slot-num">${i}</div><div class="save-info"><div class="save-name">${_esc(s.name)}</div><div class="save-stats">${this._saveStats(s.data)}</div><div class="save-date">${s.ts?_ago(s.ts)+' · ':''}${_esc(s.date)}</div></div><div class="save-actions"><button class="btn btn-sm btn-primary" onclick="Game.loadSave(${i})">读取</button><button class="btn btn-sm btn-danger btn-icon" onclick="UIManager.saveSlotAct('del',${i})" aria-label="删除档位 ${i}" title="删除">${icon('trash',16)}</button></div></div>`;
      else html+=`<div class="save-slot empty"><div class="save-slot-num">${i}</div><div class="save-empty-label">空档位</div><button class="btn btn-sm" onclick="UIManager.saveSlotAct('save',${i})">${icon('plus',14)}存入</button></div>`;
    }
    html+=`<div class="section-head">${icon('star',16)}命名存档</div><div class="save-manual"><input type="text" id="save-name-input" placeholder="自定义存档名称…" maxlength="20" class="save-input"><div class="save-slot-buttons">${[1,2,3].map(i=>`<button class="btn btn-sm" onclick="UIManager.saveSlotAct('named',${i})">存到 ${i}</button>`).join('')}</div></div>`;
    el.innerHTML=html;
  },

  // ── Settings ──────────────────────────────────────────────
  _settings(gs){
    const el=this._c('settings');
    const AM=AudioManager, muted=!!AM.muted;
    const sw=(on,fn,label)=>`<button class="switch ${on?'on':''}" role="switch" aria-checked="${on}" aria-label="${label}" onclick="${fn}"></button>`;
    const amRow=([k,ic,lab])=>{ const v=AM.vol?.[k]??0; return `<div class="settings-row am-row"><label class="settings-row-label am-label" for="am-vol-${k}">${icon(ic,20)}<span>${lab}</span></label><input type="range" class="am-slider" id="am-vol-${k}" data-k="${k}" min="0" max="100" step="1" value="${v}" style="--v:${v}%" aria-valuetext="${v}%"><output class="am-val" for="am-vol-${k}">${v}</output></div>`; };
    const ach=Object.values(gs.achievements);
    el.innerHTML=`
    <div class="settings-section"><div class="section-head">${icon('sound-on',16)}声音</div><div class="settings-card am-card${muted?' am-muted':''}">
      <div class="settings-row"><span class="settings-row-label">${icon(muted?'sound-off':'sound-on',20)}<span>静音<small class="settings-hint">关闭全部声音、环境音与音乐</small></span></span>${sw(muted,"UIManager.toggleAudio('sound')",'静音')}</div>
      ${[['master','sound-on','主音量'],['music','music','音乐'],['amb','wave','环境音'],['sfx','sparkle','音效']].map(amRow).join('')}
    </div></div>
    <div class="settings-section"><div class="section-head">${icon('observe',16)}画面</div><div class="settings-card">
      <div class="settings-row p9c-quality-row"><span class="settings-row-label">${icon('sparkle',20)}<span>画质<small class="settings-hint">${Quality.p.hint}</small></span></span><div class="p9c-seg" role="radiogroup" aria-label="画质">${Object.keys(Quality.LEVELS).map(q=>`<button class="p9c-seg-btn${Quality.level===q?' on':''}" role="radio" aria-checked="${Quality.level===q}" onclick="UIManager.setQuality('${q}')">${q}</button>`).join('')}</div></div>
      <div class="settings-row"><span class="settings-row-label">${icon('observe',20)}<span>观赏模式<small class="settings-hint">隐藏界面，只看鱼缸</small></span></span><button class="btn btn-sm" onclick="UIManager.toggleObsMode()">进入</button></div>
    </div></div>
    ${'' /* V5-O: the 主题包 section (one theme + two 「即将推出」 placeholders) is removed */}
    <div class="settings-section"><div class="section-head">${icon('trophy',16)}成就<span class="count">${ach.length}</span></div><div class="achievements-list">
      ${ach.map(a=>`<div class="achievement-item">${icon('trophy',18)}${a.name}<small>${a.date}</small></div>`).join('')||_empty('trophy','还没有成就，多钓鱼、多繁育就会解锁',' compact')}
    </div></div>
    <div class="settings-section"><div class="section-head">${icon('star',16)}统计</div><div class="stats-grid">
      <div class="stat-tile coin"><div class="k">${icon('coin',14)}金币</div><div class="v">${gs.coins}</div></div>
      <div class="stat-tile pearl"><div class="k">${icon('pearl',14)}珍珠</div><div class="v">${gs.pearls||0}</div></div>
      <div class="stat-tile"><div class="k">${icon('fishing',14)}捕捞</div><div class="v">${gs.stats.caught}<small> 次</small></div></div>
      <div class="stat-tile"><div class="k">${icon('breed',14)}繁育</div><div class="v">${gs.stats.bred}<small> 次</small></div></div>
      <div class="stat-tile"><div class="k">${icon('wave',14)}放生</div><div class="v">${gs.stats.released}<small> 次</small></div></div>
      ${(()=>{ const td=typeof Aquarium!=='undefined'?Aquarium.today(gs):{drops:0,dropCoins:0}; return `<div class="stat-tile coin v5o-drops"><div class="k">${icon('coin',14)}今日鱼缸掉落</div><div class="v">${td.drops||0}<small> 次 · 拾到 ${td.dropCoins||0} 金币</small></div></div>`; })()}
    </div></div>`;
    el.querySelectorAll('.am-slider').forEach(inp=>{
      const out=inp.parentElement.querySelector('.am-val');
      inp.oninput=()=>{ const v=+inp.value; AM.setVolume?.(inp.dataset.k,v); out.textContent=v; inp.style.setProperty('--v',v+'%'); inp.setAttribute('aria-valuetext',v+'%'); };
      inp.onchange=()=>{ AM._save?.(); if(inp.dataset.k==='sfx'||inp.dataset.k==='master') AM.sfxButton?.(); };
    });
  },
  /** 画质 高 / 中 / 低 (Quality in js/render/viewport.js). */
  setQuality(q){
    Quality.set(q);
    AudioManager.sfxButton?.();
    if(this.active==='settings') this.refresh('settings');
  },
  toggleAudio(type){
    if(type==='sound') AudioManager.toggle(); else AudioManager.toggleMusic();
    this.updateSoundBtn();
    if(this.active==='settings') this.refresh('settings');
  },
  updateSoundBtn(){
    const btn=document.getElementById('hud-sound-btn'); if(!btn) return;
    const name=AudioManager.enabled?(AudioManager.musicEnabled?'sound-on':'sound-low'):'sound-off';
    btn.innerHTML=icon(name,20);
    btn.setAttribute('aria-pressed',String(!!AudioManager.enabled));
  },

  // ── Library ───────────────────────────────────────────────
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
    const tabsHTML=['all','tank','basket'].map(t=>`<button class="lib-tab${t===this._libraryTab?' active':''}" onclick="UIManager.setLibTab('${t}')">${tabLabels[t]}<span class="lib-count">${counts[t]}</span></button>`).join('');
    let html=`<div class="lib-tabs" role="tablist">${tabsHTML}</div>`;
    if(!shown.length){
      html+=this._libraryTab==='tank'?_empty('tank','鱼缸空空的，从鱼篮放几条鱼进来吧')
        :this._libraryTab==='basket'?_empty('basket','鱼篮是空的，去「捕捞」场景钓几条鱼吧')
        :_empty('library','还没有鱼，去「捕捞」场景钓第一条吧');
    } else {
      html+=`<div class="fish-list">`;
      html+=shown.map(({f,loc,idx})=>{
        const stage=getGrowthStage(f.age||0), price=getSellPrice(f);
        const bs=f.birthScale||0.6, gs2=bs+(1-bs)*Math.min((f.age||0)/7200,1), pct=Math.round(gs2*100);
        const ll=loc==='tank'?`<span class="loc-badge loc-tank">鱼缸</span>`:`<span class="loc-badge loc-basket">鱼篮</span>`;
        let acts='';
        if(loc==='tank'){
          acts+=`<button class="btn btn-sm" onclick="UIManager.fishAct('fromTank',${f.id},this)">${icon('basket',16)}移到鱼篮</button>`;
        } else {
          acts+=typeof Keep!=='undefined'?Keep.keepBtnHTML(gs,f,true):`<button class="btn btn-sm btn-primary" onclick="UIManager.fishAct('toTank',${f.id},this)">${icon('tank',16)}入缸</button>`; // V6-T
          acts+=`<button class="btn btn-sm btn-gold" onclick="UIManager.fishAct('sell',${f.id},this)">卖出</button>`;
          acts+=`<button class="btn btn-sm" onclick="UIManager.fishAct('release',${f.id},this)">放生</button>`;
        }
        let bars='';
        if(loc==='tank'){
          const xpPct=f.level>=5?100:Math.round((f.xp||0)/FISH_XP_THRESHOLDS[f.level-1]*100);
          const tame=f.tameness||0;
          const tameLabel=tame>=80?'亲密':tame>=60?'亲昵':tame>=30?'熟悉':'生疏';
          bars=`<div class="mini-bars">
            <div class="mini-bar"><span class="lbl">${f.level>=5?'MAX':`Lv.${f.level}`}</span><div class="fish-xp-bar${f.level>=5?' fish-xp-maxed':''}"><div class="fish-xp-fill" style="width:${xpPct}%"></div></div><span class="val">${xpPct}%</span></div>
            <div class="mini-bar" title="亲昵度 ${tame}%"><span class="lbl">${tameLabel}</span><div class="fish-tame-bar"><div class="fish-tame-fill" style="width:${tame}%"></div></div><span class="val">${tame}%</span></div>
          </div>`;
        }
        return `<div class="fish-row r-${f.def.rarity}">
          <div class="fish-thumb">${this._fishThumbOf(f)}</div>
          <div class="fish-main">
            <div class="fish-title">${this._fishNameHTML(f)}${this._genderBadge(f.gender)}${_rarityChip(f.def.rarity)}${this._lineageChips(f)}${ll}</div>
            <div class="fish-meta"><span class="m">${stage.label}</span><span class="m">体型 ${pct}%</span><span class="m price">${icon('coin',14)}${price}</span></div>
            ${bars}
          </div>
          <div class="fish-actions">${acts}<span class="spacer"></span><button class="btn btn-sm btn-ghost btn-icon" onclick="Game.showFishDetail('${loc}',${idx})" aria-label="详情" title="详情">${icon('info',20)}</button></div>
        </div>`;
      }).join('');
      html+=`</div>`;
      if(gs.basket.length>0){
        html+=`<div class="lib-bulk"><button class="btn btn-sm btn-gold" onclick="UIManager.bulkAct('sell',this)">${icon('coin',16)}鱼篮全卖</button><button class="btn btn-sm" onclick="UIManager.bulkAct('release',this)">${icon('wave',16)}鱼篮全放</button></div>`;
      }
    }
    el.innerHTML=html;
  },

  // ── HUD ───────────────────────────────────────────────────
  _updateStaminaBar(gs){
    const bar=document.getElementById('stamina-fill');
    const txt=document.getElementById('stamina-txt');
    if(!bar||!txt) return;
    const pct=Math.round(gs.stamina??100);
    bar.style.width=pct+'%';
    bar.style.background=pct>60?'linear-gradient(90deg,var(--kelp-500),var(--kelp-300))':pct>25?'linear-gradient(90deg,var(--apricot-300),var(--sun-200))':'linear-gradient(90deg,var(--coral-400),var(--apricot-300))';
    const tod=getCurrentTimeOfDay(); const tc=TIME_CONFIG[tod];
    txt.textContent=pct+'%'+(tc.staminaDrain>1?` ×${tc.staminaDrain}`:'');
    txt.title=tc.staminaDrain>1?`${tc.name}：体力消耗 ×${tc.staminaDrain}`:'';
    // Sleep button glows at night or low stamina
    const sleepBtn=document.getElementById('sleep-btn');
    if(sleepBtn){ sleepBtn.classList.toggle('sleep-btn-glow', tod==='night'||pct<=25); }
  },
  updateHUD(){
    const gs=Game.state; if(!gs)return;
    const set=(id,v)=>{ const e=document.getElementById(id); if(e && e.textContent!==String(v)) e.textContent=v; };
    set('hud-fish-count',gs.tankFish.length);
    const basketN=gs.basket.length; // V6-T: no stacks any more
    set('hud-basket-count',basketN>0?(basketN>99?'99+':basketN):'');
    set('hud-collection',`${Object.keys(gs.collection).length}/${Object.keys(FISH_TYPES).length}`);
    set('hud-coins',gs.coins>=100000?(Math.floor(gs.coins/1000)/10)+'万':gs.coins); // phase 9C: 5 digits max on phones
    set('hud-pearls',gs.pearls||0);
    set('feed-count-food',`×${gs.inventory?.fish_food||0}`);
    set('feed-count-shrimp',`×${gs.inventory?.brine_shrimp||0}`);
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
    // Icon + label split so .env-label can be hidden on narrow screens. Only rewrite on change.
    const put=(el,key,html)=>{ if(el && el._k!==key){ el._k=key; el.innerHTML=html; } };
    put(se,season,`${iconFor(season,16)}<span class="env-label">${sc.name}季</span>`);
    put(we,weather,`${iconFor(weather,16)}<span class="env-label">${wt.name}</span>`);
    put(te,tod,`${iconFor(tod,16)}<span class="env-label">${tc.name}</span>`);
    if(te) te.dataset.tod=tod;
    if(ce && ce.textContent!==`${hh}:${mm}`) ce.textContent=`${hh}:${mm}`;
    const pop=document.getElementById('env-pop');
    if(pop && !pop.classList.contains('hidden')){
      pop.innerHTML=`<div class="env-pop-row"><span class="env-pop-ic">${iconFor(season,18)}</span><span class="env-pop-k">季节</span><span class="env-pop-v">${sc.name}季</span></div>
        <div class="env-pop-row"><span class="env-pop-ic">${iconFor(weather,18)}</span><span class="env-pop-k">天气</span><span class="env-pop-v">${wt.name}</span></div>
        <div class="env-pop-row"><span class="env-pop-ic">${iconFor(tod,18)}</span><span class="env-pop-k">时段</span><span class="env-pop-v">${tc.name} · ${hh}:${mm}</span></div>
        ${tc.staminaDrain>1?`<div class="env-pop-note">${icon('stamina',14)}此时段捕捞体力消耗 ×${tc.staminaDrain}</div>`:''}`;
    }
  },

  // ── Sea chart (#zone-view) ─────────────────────────────────
  // Parchment nautical chart drawn as one SVG in chart units (ZONE_CHART.land 1000×620 or .port 600×900,
  // picked by the screen's shape). Zones are illustrated islands/areas (g.zone-blob[onclick*=zoneId]).
  // #zone-boat-global sits on top in % of the chart; Game.goToZone sails it along the dotted route.
  _chartMode(){
    const wrap=document.getElementById('zone-water-map'); if(!wrap) return 'land';
    const r=wrap.getBoundingClientRect(); return r.width && r.width/r.height<0.95 ? 'port' : 'land';
  },
  /** Route (port → zone) as a quadratic curve in chart units; same curve the chart draws and the boat sails. */
  _zoneRoute(zoneId, mode){
    const C=ZONE_CHART[mode||this._chartMode()], a=C.port, b=C.pos[zoneId]; if(!b) return null;
    const mx=(a.x+b.x)/2, my=(a.y+b.y)/2, dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy)||1;
    const k=(FISHING_ZONES.findIndex(z=>z.id===zoneId)%2?1:-1)*0.16*len;
    const c={x:mx-dy/len*k, y:my+dx/len*k};
    return { a, b:{x:b.x,y:b.y}, c, W:C.w, H:C.h,
      at(t){ const u=1-t; return { x:u*u*a.x+2*u*t*c.x+t*t*b.x, y:u*u*a.y+2*u*t*c.y+t*t*b.y }; },
      d:`M${a.x} ${a.y} Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${b.x} ${b.y}` };
  },
  _ZONE_ART:{
    river:`<path d="M-50 10 C-56 -20 -30 -42 0 -40 C30 -44 54 -22 50 6 C48 34 20 44 -6 42 C-34 44 -46 32 -50 10 Z" fill="#b9d59a" stroke="#6b4f3a" stroke-width="2"/>
      <path d="M-20 -38 C-10 -20 -24 -6 -6 6 C8 16 -4 30 6 42" fill="none" stroke="#7cc6cf" stroke-width="7" stroke-linecap="round"/>
      <path d="M-20 -38 C-10 -20 -24 -6 -6 6 C8 16 -4 30 6 42" fill="none" stroke="#6b4f3a" stroke-width="1" stroke-dasharray="3 4" opacity=".5"/>
      <g fill="#7fae6a" stroke="#6b4f3a" stroke-width="1.6"><circle cx="24" cy="-14" r="11"/><circle cx="32" cy="2" r="8"/><circle cx="-32" cy="10" r="9"/></g>
      <path d="M14 22 v-12 M18 24 v-14 M22 22 v-10 M-30 -14 v-10 M-26 -12 v-12" stroke="#5f7d52" stroke-width="2" stroke-linecap="round"/>`,
    coastal:`<path d="M-54 14 C-50 -14 -24 -30 6 -28 C34 -28 56 -10 52 12 C48 32 22 36 -4 34 C-30 36 -56 32 -54 14 Z" fill="#efd9a6" stroke="#6b4f3a" stroke-width="2"/>
      <ellipse cx="-16" cy="4" rx="16" ry="8" fill="#9fdcd9" stroke="#6b4f3a" stroke-width="1.4"/><ellipse cx="22" cy="14" rx="11" ry="6" fill="#9fdcd9" stroke="#6b4f3a" stroke-width="1.4"/>
      <path d="M20 -12 l3 6 l7 1 l-5 4 l2 7 l-7 -4 l-6 4 l2 -7 l-5 -4 l7 -1 z" fill="#ff8a6b" stroke="#6b4f3a" stroke-width="1.2"/>
      <path d="M-34 -10 q5 -8 10 0 z M-40 20 q4 -6 8 0 z" fill="#fff4e6" stroke="#6b4f3a" stroke-width="1.2"/>`,
    mangrove:`<path d="M-52 12 C-54 -18 -26 -38 4 -36 C34 -36 56 -16 52 10 C48 34 22 42 -6 40 C-34 42 -50 34 -52 12 Z" fill="#8fae6a" stroke="#6b4f3a" stroke-width="2"/>
      <g stroke="#6b4f3a" stroke-width="1.6"><path d="M-24 18 l-6 12 M-20 18 v12 M-16 18 l6 12 M14 12 l-6 14 M18 12 v14 M22 12 l6 14" fill="none" stroke="#8a6340" stroke-width="2.2"/>
      <ellipse cx="-20" cy="6" rx="18" ry="14" fill="#5f8d55"/><ellipse cx="18" cy="-2" rx="20" ry="15" fill="#6a9a5e"/><ellipse cx="-2" cy="-20" rx="16" ry="11" fill="#77a868"/></g>`,
    ocean:`<path d="M-56 18 q14 -16 28 0 q14 16 28 0 q14 -16 28 0 q14 16 28 0" fill="none" stroke="#2f7f9a" stroke-width="3" stroke-linecap="round"/>
      <path d="M-46 34 q12 -12 24 0 q12 12 24 0 q12 -12 24 0" fill="none" stroke="#5fb3c4" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M-10 6 C-12 -10 -4 -22 4 -28 C2 -20 6 -14 12 -12 C18 -16 26 -20 34 -18 C26 -12 18 -6 14 0 C10 6 0 10 -10 6 Z" fill="#4f7d99" stroke="#6b4f3a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M-30 -18 q2 -10 0 -16 M-26 -20 q4 -8 8 -10 M-34 -20 q-4 -8 -8 -10" fill="none" stroke="#7cc6cf" stroke-width="2" stroke-linecap="round"/>`,
    tropical:`<ellipse cx="0" cy="6" rx="52" ry="34" fill="#efd9a6" stroke="#6b4f3a" stroke-width="2"/><ellipse cx="2" cy="8" rx="34" ry="20" fill="#6fd0cc" stroke="#6b4f3a" stroke-width="1.4"/>
      <g fill="#ff8aa0" stroke="#6b4f3a" stroke-width="1.2"><path d="M-10 14 q-2 -10 4 -12 q2 6 6 2 q4 6 -2 10 z"/><path d="M14 10 q0 -8 6 -8 q0 6 4 4 q2 6 -4 6 z"/></g>
      <path d="M-34 -6 q4 -26 2 -36" fill="none" stroke="#8a6340" stroke-width="3" stroke-linecap="round"/>
      <g fill="#6aa85e" stroke="#6b4f3a" stroke-width="1.4"><path d="M-32 -42 q-18 -2 -24 10 q12 -6 24 -10 z"/><path d="M-32 -42 q16 -6 24 4 q-12 -4 -24 -4 z"/><path d="M-32 -42 q-4 -12 4 -18 q0 10 -4 18 z"/></g>`,
    polar:`<path d="M-48 22 L-36 -8 L-20 -14 L-10 -40 L8 -30 L22 -44 L34 -12 L50 22 Z" fill="#f4fbff" stroke="#6b4f3a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M-10 -40 L-4 4 L8 -30 M22 -44 L18 2" fill="none" stroke="#a8d3e6" stroke-width="2"/>
      <path d="M-48 22 L50 22 L42 32 L-40 32 Z" fill="#cde8f2" stroke="#6b4f3a" stroke-width="1.6"/>
      <g transform="translate(30 8)"><ellipse rx="6" ry="9" fill="#3c4a5a" stroke="#6b4f3a" stroke-width="1"/><ellipse cx="1" cy="2" rx="3.6" ry="6" fill="#fff"/><circle cx="1" cy="-5" r="1" fill="#fff"/><path d="M3 -4 l4 1 l-4 1 z" fill="#ffb86b"/></g>`,
    deep:`<circle r="46" fill="#24466a" stroke="#6b4f3a" stroke-width="2"/>
      <path d="M0 0 m-4 0 a4 4 0 1 1 8 0 a10 10 0 1 1 -18 2 a18 18 0 1 1 30 -6 a26 26 0 1 1 -40 14" fill="none" stroke="#5fb3c4" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
      <path d="M12 -24 q8 -10 14 -2" fill="none" stroke="#a8e0e3" stroke-width="1.6"/><circle cx="27" cy="-25" r="4" fill="#d6ff8a" class="zc-lure"/>`,
  },
  _refreshZoneView(gs){
    const map=document.getElementById('zone-water-map'); if(!map)return;
    const mode=this._chartMode(), C=ZONE_CHART[mode], W=C.w, H=C.h;
    const fs=mode==='port'?21:17, ink='#6b4f3a';
    // fit the chart (fixed aspect) inside the area: contain, centred
    const r=map.getBoundingClientRect(), pad=r.width<500?8:22;
    const s=Math.min((r.width-pad*2)/W,(r.height-pad*2)/H)||1;
    let chart=map.querySelector('.zone-chart');
    if(!chart){ chart=document.createElement('div'); chart.className='zone-chart'; map.appendChild(chart); }
    chart.style.width=`${W*s}px`; chart.style.height=`${H*s}px`;
    chart.dataset.mode=mode;
    const rnd=_seededRand(mode==='port'?77:41);
    // depth washes: shallow near the port, darkest toward the deep zone
    const dp=C.pos.deep, oc=C.pos.ocean;
    const soundings=[...Array(22)].map(()=>{ const x=40+rnd()*(W-80), y=40+rnd()*(H-80);
      const d=Math.round(4+Math.hypot(x-C.port.x,y-C.port.y)/W*120); return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}">${d}</text>`; }).join('');
    const grid=[...Array(9)].map((_,i)=>`<path d="M${(i+1)*W/10} 0 V${H}"/>`).join('')+[...Array(Math.floor(H/W*10))].map((_,i)=>`<path d="M0 ${(i+1)*W/10} H${W}"/>`).join('');
    const ribbon=(x,y,text,sub,locked)=>{
      const w=text.length*fs+28, sw=sub?Math.max(w-8,sub.length*fs*0.62+18):0;
      return `<g transform="translate(${x} ${y})">
        <path d="M${-w/2-10} ${-fs*0.45} L${-w/2} ${-fs*0.95} H${w/2} L${w/2+10} ${-fs*0.45} L${w/2} ${fs*0.05} H${-w/2} Z" fill="${locked?'#e6d8b9':'#fff4dc'}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
        <text class="zc-name" y="${-fs*0.27}" font-size="${fs}">${_esc(text)}</text>
        ${sub?`<text class="zc-sub${locked?' lk':''}" y="${fs*0.95}" font-size="${(fs*0.66).toFixed(1)}">${_esc(sub)}</text>`:''}
      </g>`;
    };
    const routes=[], zones=[], acts=[];
    for(const z of FISHING_ZONES){
      const p=C.pos[z.id]; if(!p) continue;
      const unlocked=!z.locked&&gs.unlockedZones.includes(z.id), cur=unlocked&&z.id===gs.currentZone;
      const rt=this._zoneRoute(z.id,mode);
      routes.push(`<path class="zc-route${unlocked?'':' lk'}" d="${rt.d}"/>`);
      const onclick=unlocked?`Game.goToZone('${z.id}')`:`V7G.lockedTap('${z.id}')`; // V7-G: story step + score
      const sub=unlocked?z.sub:(typeof V7G!=='undefined'?V7G.lockShort(z.id,gs):`探索分 ${z.unlockScore} 解锁`);
      const sc=mode==='port'?1.05:0.95;
      zones.push(`<g class="zone-blob chart-zone${unlocked?'':' zone-blob-locked'}${cur?' zone-blob-current':''}" data-zone="${z.id}" onclick="${onclick}" role="button" tabindex="0" aria-label="${_esc(z.name)}${unlocked?'':'（未解锁）'}" transform="translate(${p.x} ${p.y})">
        <g class="zc-hit"><circle r="62" fill="transparent"/></g>
        ${cur?'<circle class="zc-cur" r="60"/>':''}
        <g class="zc-art" transform="scale(${sc})">${this._ZONE_ART[z.id]||''}</g>
        ${unlocked?'':`<g class="zc-lock" transform="translate(0 -6)"><circle r="17" fill="#fff4dc" stroke="${ink}" stroke-width="1.8"/><path d="M-6 -1 V-6 a6 6 0 0 1 12 0 V-1" fill="none" stroke="${ink}" stroke-width="2.2"/><rect x="-8.5" y="-2" width="17" height="13" rx="3" fill="#c9a24a" stroke="${ink}" stroke-width="1.8"/></g>`}
        ${ribbon(0,62,z.name,unlocked?'':sub,!unlocked)}
      </g>`);
      // Phase 8: 钓鱼 / 潜水 pills (outside the zone group so a pill click never also sails to fishing;
      // no CSS transforms on these groups — a transform would replace their translate())
      if(unlocked){
        const ph=fs*1.45, pw=fs*3.7, gap=fs*0.4, hit=Math.max(ph,fs*2);
        let py=p.y+62+fs*0.9+ph/2, px=p.x; if(py+ph/2>H-24){ py=p.y; px=p.x-62-pw-gap; } // no room below: to the left of the art
        const pill=(cls,x,label,on,aria,ic)=>`<g class="zc-act ${cls}" data-zone="${z.id}" onclick="${on}" role="button" tabindex="0" aria-label="${aria}" transform="translate(${(x).toFixed(1)} ${py.toFixed(1)})">
          <rect class="zc-act-hit" x="${-pw/2-2}" y="${-hit/2}" width="${pw+4}" height="${hit}" fill="transparent"/>
          <rect class="zc-act-bg" x="${-pw/2}" y="${-ph/2}" width="${pw}" height="${ph}" rx="${ph/2}"/>
          <g transform="translate(${(-pw/2+ph*0.6).toFixed(1)} 0) scale(${(fs*0.042).toFixed(3)})">${ic}</g>
          <text class="zc-act-t" x="${(ph*0.38).toFixed(1)}" y="${(fs*0.29).toFixed(1)}" font-size="${(fs*0.74).toFixed(1)}" text-anchor="middle">${label}</text></g>`;
        const fishIc=`<path d="M-9 4 C-4 -6 6 -6 10 0 C6 6 -4 6 -9 -4 Z" fill="currentColor" opacity=".9"/><circle cx="5" cy="-1" r="1.3" fill="#fff4dc"/>`;
        const diveIc=`<path d="M-11 -3 a4 4 0 0 1 4-4h13a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4h-4l-2.5-2.5-2.5 2.5h-4a4 4 0 0 1-4-4z" fill="currentColor" opacity=".9"/><path d="M12 -5 v9 a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="2"/>`;
        acts.push(pill('zc-act-fish',px-pw/2-gap/2,'钓鱼',`Game.goToZone('${z.id}')`,`在${_esc(z.name)}钓鱼`,fishIc));
        acts.push(pill('zc-act-dive zc-dive-btn',px+pw/2+gap/2,'潜水',`Game.goDive('${z.id}')`,`在${_esc(z.name)}潜水`,diveIc));
      }
    }
    const P=C.port, cx=mode==='port'?W-70:W-80, cy=mode==='port'?H-150:H-90;
    chart.innerHTML=`<svg class="zone-chart-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="zc-paper" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#f7ecd2"/><stop offset=".7" stop-color="#eedcb4"/><stop offset="1" stop-color="#dcc391"/></radialGradient>
        <filter id="zc-wash" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28"/></filter>
        <filter id="zc-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 .45 0 0 0 0 .34 0 0 0 0 .2 0 0 0 -1.4 .95"/></filter>
      </defs>
      <rect width="${W}" height="${H}" rx="14" fill="url(#zc-paper)"/>
      <g filter="url(#zc-wash)" opacity=".85">
        <ellipse cx="${W*0.55}" cy="${H*0.5}" rx="${W*0.5}" ry="${H*0.45}" fill="#9fd0d0"/>
        <ellipse cx="${(oc.x+dp.x)/2}" cy="${(oc.y+dp.y)/2}" rx="${W*0.28}" ry="${H*0.3}" fill="#5f9fb8"/>
        <ellipse cx="${dp.x}" cy="${dp.y}" rx="${W*0.14}" ry="${H*0.16}" fill="#2f5f86"/>
        <ellipse cx="${P.x}" cy="${P.y}" rx="${W*0.22}" ry="${H*0.18}" fill="#c9e6d6"/>
      </g>
      <g class="zc-grid">${grid}</g>
      <g class="zc-sound">${soundings}</g>
      <!-- home coast in the port corner -->
      <path d="M0 ${P.y-90} C${P.x-40} ${P.y-110} ${P.x+10} ${P.y-40} ${P.x-10} ${P.y+10} C${P.x-30} ${P.y+50} ${P.x+60} ${P.y+70} ${P.x+80} ${H} L0 ${H} Z" fill="#d9cf9a" stroke="${ink}" stroke-width="2"/>
      <path d="M8 ${P.y-70} C${P.x-50} ${P.y-86} ${P.x-8} ${P.y-36} ${P.x-26} ${P.y+6}" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="2 5" opacity=".6"/>
      <g class="zc-routes">${routes.join('')}</g>
      <!-- harbour -->
      <g transform="translate(${P.x} ${P.y})" class="zc-port">
        <rect x="-26" y="-22" width="22" height="18" fill="#fff4dc" stroke="${ink}" stroke-width="1.6"/><path d="M-30 -22 L-15 -34 L0 -22 Z" fill="#e8806a" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="2" y="-16" width="16" height="12" fill="#fff4dc" stroke="${ink}" stroke-width="1.6"/><path d="M-1 -16 L10 -25 L21 -16 Z" fill="#5ea7b2" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="0" cy="12" r="11" fill="#fff4dc" stroke="${ink}" stroke-width="1.6"/><path d="M0 5 V19 M-5 9 H5 M-6 15 Q0 21 6 15" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>
        <text class="zc-name" y="44" font-size="${fs*0.85}">港口</text>
      </g>
      <!-- whale doodle + sea serpent of old charts -->
      <g transform="translate(${mode==='port'?300:560} ${mode==='port'?620:560}) scale(.8)" class="zc-doodle"><path d="M-30 0 q10 -16 34 -12 q18 4 22 14 q-28 8 -56 -2 z" fill="none" stroke="${ink}" stroke-width="1.6"/><path d="M26 2 l10 -8 l-2 10 l8 4 l-12 0" fill="none" stroke="${ink}" stroke-width="1.6"/><path d="M-6 -14 q-2 -8 -6 -10 M-6 -14 q2 -8 6 -10" fill="none" stroke="${ink}" stroke-width="1.3"/><circle cx="-20" cy="-3" r="1.4" fill="${ink}"/></g>
      ${zones.join('')}
      <g class="zc-acts">${acts.join('')}</g>
      <!-- compass rose -->
      <g transform="translate(${cx} ${cy})" class="zc-compass">
        <circle r="46" fill="none" stroke="${ink}" stroke-width="1.2" opacity=".6"/><circle r="38" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="2 4" opacity=".6"/>
        <g fill="#fff4dc" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round">
          <path d="M0 -44 L7 -7 L0 0 Z" fill="#e8806a"/><path d="M0 -44 L-7 -7 L0 0 Z"/><path d="M0 44 L7 7 L0 0 Z"/><path d="M0 44 L-7 7 L0 0 Z" fill="#c9b38a"/>
          <path d="M44 0 L7 7 L0 0 Z" fill="#c9b38a"/><path d="M44 0 L7 -7 L0 0 Z"/><path d="M-44 0 L-7 -7 L0 0 Z" fill="#c9b38a"/><path d="M-44 0 L-7 7 L0 0 Z"/>
          <path d="M22 -22 L4 -4 L6 2 Z M-22 22 L-4 4 L-6 -2 Z M22 22 L4 4 L-2 6 Z M-22 -22 L-4 -4 L2 -6 Z" fill="#a8c6c9" opacity=".9"/>
        </g>
        <circle r="4" fill="${ink}"/><text class="zc-name" y="-52" font-size="15">N</text>
      </g>
      <text class="zc-title" x="${mode==='port'?W/2:150}" y="${mode==='port'?42:52}" font-size="${mode==='port'?26:24}">团子湾 · 海图</text>
      <rect x="8" y="8" width="${W-16}" height="${H-16}" rx="10" fill="none" stroke="${ink}" stroke-width="2.4"/>
      <rect x="16" y="16" width="${W-32}" height="${H-32}" rx="6" fill="none" stroke="${ink}" stroke-width="1" opacity=".7"/>
      <rect width="${W}" height="${H}" rx="14" filter="url(#zc-grain)" opacity=".45" style="mix-blend-mode:multiply;pointer-events:none"/>
    </svg>
    <div id="zone-boat-global" class="zc-boat" aria-hidden="true"><svg viewBox="-24 -30 48 40" width="44" height="37"><path d="M-20 0 Q0 9 20 0 L16 -6 H-16 Z" fill="#e8806a" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/><path d="M0 -6 V-28" stroke="${ink}" stroke-width="1.8"/><path d="M2 -27 L17 -8 H2 Z" fill="#fffaf2" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/><path d="M-2 -22 L-13 -8 H-2 Z" fill="#ffe3a3" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="-8" cy="-11" r="0" /></svg></div>`;
    // the chart title carries the player's name
    const tt=chart.querySelector('.zc-title'); if(tt) tt.textContent=`${gs.player?.name||'团子'}湾 · 海图`;
    // boat waits at the harbour
    const boat=chart.querySelector('#zone-boat-global');
    boat.style.left=`${P.x/W*100}%`; boat.style.top=`${P.y/H*100}%`;
    chart.querySelectorAll('.chart-zone,.zc-act').forEach(g=>g.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); g.dispatchEvent(new MouseEvent('click',{bubbles:true})); } }));
    if(!this._zoneResizeHooked){ this._zoneResizeHooked=true;
      window.addEventListener('resize',()=>{ if(Game.scene==='zones'&&Game.state&&!Game._p5Busy) this._refreshZoneView(Game.state); }); }
  },

  // ── Shop scene (章鱼店长): tabs 饲料 / 钓具 / 鱼缸 / 珍珠 ─────
  _shopTab: 'feed',
  setShopTab(t){ this._shopTab=t; const sh=document.getElementById('shop-shelves'); if(sh) sh.scrollTop=0; this._renderShop(Game.state); },
  _shopIcon(item){ return iconFor(item.id,26) || `<span aria-hidden="true">${item.icon}</span>`; },
  /** Tier info of an item: { slot, active (best owned in this slot), owned } or null. */
  _shopTier(id, inv){
    for(const [slot,T] of Object.entries(SHOP_TIERS)){
      if(!T.ids.includes(id)) continue;
      const owned=T.ids.filter(x=>(inv[x]||0)>0);
      return { slot, name:T.name, active:owned[owned.length-1]||null, rank:T.ids.indexOf(id)+1, of:T.ids.length };
    }
    return null;
  },
  _renderShop(gs){
    const shelves=document.getElementById('shop-shelves'); if(!shelves)return;
    NPC.mount('octopus','npc-slot-shop');
    const tabs=document.getElementById('shop-tabs');
    if(tabs) tabs.innerHTML=SHOP_TABS.map(t=>`<button class="shop-tab${this._shopTab===t.id?' on':''}" role="tab" aria-selected="${this._shopTab===t.id}" onclick="UIManager.setShopTab('${t.id}')">${icon(t.icon,18)}<span>${t.name}</span></button>`).join('');
    const tab=SHOP_TABS.find(t=>t.id===this._shopTab)||SHOP_TABS[0];
    const inv=gs.inventory||{};
    const itemHTML=item=>{
      const owned=inv[item.id]||0, tier=this._shopTier(item.id,inv);
      const single=item.maxOwn===1, full=owned>=item.maxOwn;
      const canAfford=gs.coins>=item.price;
      const isActive=tier&&tier.active===item.id;
      const label=full?(single?'已拥有':'已满'):canAfford?'购买':'金币不足';
      return `<div class="shelf-item${full?' shelf-full':''}${isActive?' shelf-active':''}${single&&full?' shelf-owned':''}">
        ${isActive?`<span class="shelf-badge">${icon('check',12)}使用中</span>`:tier&&owned?`<span class="shelf-badge dim">已拥有</span>`:''}
        <div class="shelf-item-icon">${this._shopIcon(item)}</div>
        <div class="shelf-item-name">${item.name}${owned&&!single?`<span class="owned-tag">×${owned}</span>`:''}</div>
        ${tier?`<div class="shelf-tier">${tier.name} · ${'★'.repeat(tier.rank)}<span>${'★'.repeat(tier.of-tier.rank)}</span></div>`:''}
        <div class="shelf-item-price">${_coin(item.price,16)}</div>
        <div class="shelf-item-desc">${item.desc}</div>
        <button class="btn btn-sm ${full||!canAfford?'disabled':'btn-primary'}" ${full||!canAfford?'disabled':''}
          onclick="Game.buyShopItem('${item.id}')">${label}</button>
      </div>`;
    };
    const pearlItemHTML=item=>{
      const owned=inv[item.id]||0, full=item.maxOwn===0||(item.maxOwn>0&&owned>=item.maxOwn);
      const canAfford=(gs.pearls||0)>=item.price;
      const comingSoon=item.maxOwn===0;
      const off=full||!canAfford||comingSoon;
      return `<div class="shelf-item shelf-item-pearl${full?' shelf-full':''}${comingSoon?' shelf-coming':''}">
        <div class="shelf-item-icon">${this._shopIcon(item)}</div>
        <div class="shelf-item-name">${item.name}${owned&&!comingSoon?`<span class="owned-tag">×${owned}</span>`:''}</div>
        <div class="shelf-item-price">${_pearl(item.price,16)}</div>
        <div class="shelf-item-desc">${item.desc}</div>
        <button class="btn btn-sm ${off?'disabled':'btn-primary'}" ${off?'disabled':''}
          onclick="Game.buyShopItemPearl('${item.id}')">${comingSoon?'暂不出售':full?(item.maxOwn===1?'已拥有':'已满'):canAfford?'购买':'珍珠不足'}</button>
      </div>`;
    };
    const top=shelves.scrollTop;
    if(tab.pearl) shelves.innerHTML=`<div class="shelf-grid">${SHOP_ITEMS_PEARL.map(pearlItemHTML).join('')}</div>`;
    else {
      // a tab lists its items, or (phase 8) takes a whole category, e.g. { id:'dive', category:'dive' }
      const items=tab.category?SHOP_ITEMS.filter(x=>x.category===tab.category):tab.items.map(id=>SHOP_ITEMS.find(x=>x.id===id)).filter(Boolean);
      // anything in SHOP_ITEMS not listed in a tab (future items) lands in 钓具
      if(tab.id==='gear') for(const it of SHOP_ITEMS) if(!SHOP_TABS.some(t=>(t.items&&t.items.includes(it.id))||(t.category&&t.category===it.category))) items.push(it);
      shelves.innerHTML=`<div class="shelf-grid">${items.map(itemHTML).join('')}</div>`;
    }
    shelves.scrollTop=top;
    requestAnimationFrame(()=>this._updScrollCue(shelves));
    this._updateTimers();
  },

  // ── Lab scene (海獭博士): dream-fish commissions + gene encyclopedia ──
  _labTab: 'quests',
  setLabTab(t){ this._labTab=t; this._renderLab(Game.state); },
  _reqChip(c, state){ // state: undefined (plain) | true | false
    const cls=state===true?' ok':state===false?' no':'';
    return `<span class="dq-req${cls}${c.trait?' t':''}">${state===true?icon('check',12):''}${_esc(c.label)}</span>`;
  },
  _renderLab(gs){
    const body=document.getElementById('lab-body'); if(!body) return;
    const quests=Lab.ensure(gs);
    NPC.mount('otter','npc-slot-lab');
    const tm=document.getElementById('lab-timer'); if(tm) tm.textContent=`${Lab.daysLeft()} 天后`;
    const disc=Lab.discovered(gs);
    const tabs=document.getElementById('lab-tabs');
    if(tabs) tabs.innerHTML=[['quests','fish','梦想鱼委托'],['codex','dna',`基因图鉴 ${disc.size}/${Object.keys(GENE_TRAIT_LABELS).length}`]]
      .map(([id,ic,n])=>`<button class="shop-tab${this._labTab===id?' on':''}" role="tab" aria-selected="${this._labTab===id}" onclick="UIManager.setLabTab('${id}')">${icon(ic,18)}<span>${n}</span></button>`).join('');
    if(this._labTab==='codex'){ body.innerHTML=this._labCodexHTML(gs,disc); return; }
    const pr=Lab.progress(gs);
    const STARS=['','初级','中级','高级'];
    body.innerHTML=`<div class="lab-progress">${icon('star',14)}研究等级 <b>${STARS[pr.level]}</b><span>图鉴 ${pr.codex} · 最高世代 ${pr.maxGen} · 已发现性状 ${pr.traits}</span></div>
      <div class="dq-list">${quests.map(q=>{
        const best=Lab.candidates(q,gs)[0];
        const reqs=Lab.reqs(q).map(c=>{ const st=best?best.checks.find(x=>x.k===c.k)?.ok:undefined; return this._reqChip(c, q.done?true:st); }).join('');
        const ready=!q.done&&best&&best.ok;
        const sp=q.species?FISH_TYPES[q.species]:null;
        const R=q.reward;
        return `<div class="dq-card tier${q.tier}${q.done?' done':''}${q.tut?' dq-tut':''}${ready?' ready':''}">
          <div class="dq-fish">${sp?this._fishThumb(sp.id):`<span class="dq-egg">${icon('egg',34)}</span>`}${q.tut?'<span class="dq-flag">新手</span>':`<span class="dq-tier">${'★'.repeat(q.tier)}</span>`}</div>
          <div class="dq-info">
            <div class="dq-kick">${q.tut?'第二章 · 第一个委托':'梦想鱼委托'}</div>
            <div class="dq-title">${_esc(Lab.title(q))}</div>
            <div class="dq-reqs">${reqs}</div>
            <div class="dq-reward">${_coin('+'+R.coins,14)}${_pearl('+'+R.pearls,14)}<span class="dq-pts">${icon('heart',13)}+${R.pts}</span>${R.item?`<span class="dq-item">${iconFor(R.item,14)}${_esc(SHOP_ITEMS_PEARL.find(x=>x.id===R.item)?.name||'')}</span>`:''}</div>
          </div>
          <div class="dq-act">${q.done?`<span class="dq-stamp">已完成</span>`
            :`<button class="btn btn-sm ${ready?'btn-primary':''} dq-go" onclick="UIManager.openDreamSubmit('${q.id}')">${ready?icon('gift',16)+'提交':'查看'}</button>`}
            ${q.tut&&!q.done?`<button class="btn btn-sm" onclick="Game.switchScene('breed')">${icon('breed',16)}去繁育室</button>`:''}</div>
        </div>`;
      }).join('')}</div>`;
  },
  _labCodexHTML(gs, disc){
    const cats={};
    for(const k of Object.keys(GENE_TRAIT_LABELS)){ const info=GENE_TRAIT_INFO[k]||{kind:'其他',how:''}; (cats[info.kind]=cats[info.kind]||[]).push(k); }
    return `<div class="gc-intro">${icon('dna',16)}在鱼身上看到过的性状会记录在这里。繁育能让隐藏的性状现身！</div>`+Object.entries(cats).map(([kind,keys])=>`
      <div class="gc-sec"><div class="divider-label">${kind}</div><div class="gc-grid">${keys.map(k=>{
        const seen=disc.get(k);
        if(!seen) return `<div class="gc-card lk"><div class="gc-ic">${icon('lock',18)}</div><div class="gc-name">？？？</div><div class="gc-how">${kind}性状 · 尚未发现</div></div>`;
        const names=[...new Set(seen)].slice(0,4).map(t=>FISH_TYPES[t]?.name).filter(Boolean).join('、');
        return `<div class="gc-card"><div class="gc-ic">${icon('dna',18)}</div><div class="gc-name">${GENE_TRAIT_LABELS[k]}</div><div class="gc-how">${_esc(GENE_TRAIT_INFO[k]?.how||'')}</div><div class="gc-seen">见于：${_esc(names)}</div></div>`;
      }).join('')}</div></div>`).join('');
  },
  openDreamSubmit(qid){
    const gs=Game.state, q=Lab.state(gs).quests.find(x=>x.id===qid); if(!q) return;
    const cands=Lab.candidates(q,gs);
    const rows=cands.slice(0,24).map(c=>`<button class="gift-row dq-row${c.ok?'':' no'}" ${c.ok?'':'disabled'} data-id="${c.f.id}">
      <span class="gift-th">${this._fishThumbOf(c.f,96,78,'width:48px;height:38px;object-fit:contain;')}</span>
      <span class="gift-nm">${_esc(fishDisplayName(c.f))}<small>${c.where==='tank'?'鱼缸':'鱼篮'} · 第${c.f.generation||1}代</small></span>
      <span class="dq-mini">${c.checks.map(x=>`<i class="${x.ok?'ok':'no'}" title="${_esc(x.label)}">${x.ok?icon('check',11):'×'}</i>`).join('')}</span></button>`).join('');
    const okN=cands.filter(c=>c.ok).length;
    const card=this.p5Modal(`
      <div class="gift-head"><div class="gift-av" style="background:${Portraits.BG.otter}">${Portraits.svg('otter',{size:64,mood:okN?'happy':'neutral'})}</div>
        <div><h3 class="p5c-title" style="text-align:left;margin:0">${_esc(Lab.title(q))}</h3><div class="dq-reqs">${Lab.reqs(q).map(c=>this._reqChip(c)).join('')}</div></div></div>
      <div class="gift-favs" style="margin:10px 0 6px">${okN?`有 ${okN} 条鱼符合要求，选一条交给博士吧（它会搬去研究所生活）。`:`还没有符合要求的鱼。${q.tut?'把一公一母放进繁育室，培育出第2代吧！':'试试用带着这些性状的鱼繁育！'}`}</div>
      <div class="gift-list">${rows||`<div class="empty-state"><div class="empty-ic">${icon('fish',28)}</div><div>鱼缸和鱼篮里还没有鱼</div></div>`}</div>
      <div class="p5c-actions"><button class="btn dq-cancel">关闭</button></div>`,'p6-gift',{dismissable:true});
    if(!card) return;
    card.querySelector('.dq-cancel').onclick=()=>this.p5CloseModal();
    card.querySelectorAll('.dq-row:not(.no)').forEach(b=>b.onclick=()=>{
      this.p5CloseModal(true);
      const r=Lab.submit(qid, Number(b.dataset.id));
      if(!r.ok) Game.notify('这条鱼不符合委托要求','warning');
      this._renderLab(Game.state);
      if(r.ok) setTimeout(()=>NPC.catReply('otter', q.tut?'我的第一条鱼宝宝……要好好长大喵！':'博士好开心喵！'),1200);
    });
  },

  // ── City map ──────────────────────────────────────────────
  // The town art lives in index.html (#city-map-svg). The viewBox is fitted so the whole town box is always
  // on screen without stretching (more sky / sea / hills show on wide or tall screens); HTML labels follow.
  _CITY_BOX:{ x:430, y:20, w:840, h:880 },
  _CITY_SUB:{ home:'管理鱼缸', zones:'出海捕鱼', shop:'鱼具 · 饲料', aqua:'买卖鱼', bounty:'悬赏任务', lab:'梦想鱼委托' },
  _CITY_NPC:{ shop:'octopus', aqua:'turtle', bounty:'captain', lab:'otter' },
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
    if(nextEl) nextEl.textContent=next?`下一等级：${next.name}（${next.minScore}）`:'已满级';
    this._cityAmbient();
    this._buildCityLabels();
    requestAnimationFrame(()=>this._layoutCity());
    if(!this._cityHooked){
      this._cityHooked=true;
      window.addEventListener('resize',()=>{ if(Game.scene==='city') this._layoutCity(); });
      setInterval(()=>{ if(Game.scene==='city'&&Game.state) this._cityAmbient(); },1000);
      const svg=document.getElementById('city-map-svg');
      if(svg){
        svg.querySelectorAll('.town-loc').forEach(g=>{
          g.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); g.dispatchEvent(new MouseEvent('click',{bubbles:true})); } });
          g.addEventListener('mouseenter',()=>document.querySelector(`.town-label[data-for="${g.dataset.loc}"]`)?.classList.add('hot'));
          g.addEventListener('mouseleave',()=>document.querySelector(`.town-label[data-for="${g.dataset.loc}"]`)?.classList.remove('hot'));
        });
        if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches&&svg.pauseAnimations) svg.pauseAnimations();
      }
    }
  },
  /** Clock → data-tod / data-wx / data-season on #city-view (CSS swaps tint, lights, rain, fog, trees). */
  _cityAmbient(){
    const v=document.getElementById('city-view'); if(!v) return;
    const tod=getCurrentTimeOfDay(), wx=Clock.baseWeather(), season=getCurrentSeason();
    if(v.dataset.tod!==tod) v.dataset.tod=tod;
    if(v.dataset.wx!==wx) v.dataset.wx=wx;
    if(v.dataset.season!==season) v.dataset.season=season;
  },
  _buildCityLabels(){
    const host=document.getElementById('town-labels'), svg=document.getElementById('city-map-svg'); if(!host||!svg) return;
    const gs=Game.state, ch2=typeof Chapter2!=='undefined'&&Chapter2.stage()==='invited';
    host.innerHTML=[...svg.querySelectorAll('.town-loc')].map(g=>{
      const id=g.dataset.loc, npc=this._CITY_NPC[id], name=g.getAttribute('aria-label');
      const av=npc?`<span class="tl-av" style="background:${Portraits.BG[npc]}">${Portraits.svg(npc,{size:30})}</span>`:`<span class="tl-ic">${icon(id==='home'?'home':'dock',16)}</span>`;
      const fresh=id==='lab'&&ch2;
      return `<div class="town-label" data-for="${id}" onclick="Game.switchScene('${g.getAttribute('onclick').match(/'(\w+)'/)[1]}')">${av}<span>${name}<small> · ${this._CITY_SUB[id]||''}</small></span>${fresh?'<span class="tl-new"></span>':''}</div>`;
    }).join('');
  },
  _layoutCity(){
    const v=document.getElementById('city-view'), svg=document.getElementById('city-map-svg'); if(!v||!svg||v.style.display==='none') return;
    const r=v.getBoundingClientRect(); if(!r.width||!r.height) return;
    const B=this._CITY_BOX, a=r.width/r.height;
    let w,h; if(a>B.w/B.h){ h=B.h; w=h*a; } else { w=B.w; h=w/a; }
    // phones: a little extra headroom so the HUD card does not sit on the shop
    const cx=B.x+B.w/2, cy=B.y+B.h/2-(a<0.8?h*0.03:0);
    svg.setAttribute('viewBox',`${(cx-w/2).toFixed(1)} ${(cy-h/2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    const s=r.width/w, x0=cx-w/2, y0=cy-h/2;
    document.querySelectorAll('#town-labels .town-label').forEach(el=>{
      const g=svg.querySelector(`.town-loc[data-loc="${el.dataset.for}"]`); if(!g) return;
      el.style.left=`${(Number(g.dataset.lx)-x0)*s}px`; el.style.top=`${(Number(g.dataset.ly)-y0)*s}px`;
    });
  },

  // ── Aqua market scene ────────────────────────────────────
  _aquaRaf:null, _aquaFishes:{},

  _renderAqua(gs){
    const floor=document.getElementById('aqua-floor'); if(!floor)return;
    NPC.mount('turtle','npc-slot-aqua');
    const marketBoard=document.getElementById('aqua-market-board');
    if(marketBoard){
      // V5-O: today's factor on the game day + the trend since yesterday (arrow, change) and a hot/cold mark
      marketBoard.innerHTML=Object.entries(MARKET_CATS).map(([key,cat])=>{
        const T=getMarketTrend(key), f=T.f, tr=T.dir;
        const lvl=f>=1.35?'hot':f<=0.85?'cold':'';
        const delta=T.diff?`${T.diff>0?'+':'−'}${Math.abs(T.diff).toFixed(2)}`:'±0';
        return `<div class="market-row v5o-mrow${lvl?' v5o-'+lvl:''}" data-cat="${key}" title="昨天 ×${T.prev.toFixed(2)}"><span class="cat-ic">${iconFor(key,18)}</span><span class="v5o-mname">${cat.name}${lvl==='hot'?'<b class="v5o-tag">好价</b>':lvl==='cold'?'<b class="v5o-tag">低迷</b>':''}</span><span class="trend trend-${tr}">${icon(tr,14)}×${f.toFixed(2)}<small class="v5o-delta">${delta}</small></span></div>`;
      }).join('');
    }
    const stock=_getDailyAquaStock(gs);
    floor.innerHTML=stock.map(item=>{
      const def=FISH_TYPES[item.fishTypeId]; if(!def)return'';
      const price=aquaBuyPrice(gs, def.id, item.colorVariant);
      const vlab=COLOR_VARIANT_LABELS[item.colorVariant]||'普通';
      const isNormal=item.colorVariant==='normal';
      const canAfford=gs.coins>=price;
      return `<div class="fish-bag-card r-${def.rarity}">
        <div class="fish-bag">
          <div class="fish-bag-tie"></div>
          <canvas id="aqua-fish-${def.id}" class="fish-bag-canvas" width="108" height="82"></canvas>
          ${!isNormal?`<div class="bag-variant variant-badge variant-${item.colorVariant}">${vlab}</div>`:''}
        </div>
        <div class="fish-bag-info">
          <div class="fish-bag-name">${def.name}</div>
          ${_rarityChip(def.rarity)}
          ${_coin(price,16)}
          <button class="btn btn-sm ${canAfford?'btn-primary':'disabled'}" ${canAfford?'':'disabled'}
            onclick="Game.buyFish(${def.id})">${canAfford?'购买':'金币不足'}</button>
        </div>
      </div>`;
    }).join('');
    const pearlStock=_getDailyPearlStock(gs);
    const pearlSection=pearlStock.map(item=>{
      const def=FISH_TYPES[item.fishTypeId]; if(!def)return'';
      const vlab=COLOR_VARIANT_LABELS[item.colorVariant]||item.colorVariant;
      const canAfford=(gs.pearls||0)>=item.pricePearl;
      return `<div class="fish-bag-card fish-bag-pearl-card r-${def.rarity}">
        <div class="fish-bag">
          <div class="fish-bag-tie"></div>
          <canvas id="aqua-fish-p${def.id}" class="fish-bag-canvas" width="108" height="82"></canvas>
          <div class="bag-variant variant-badge variant-${item.colorVariant}">${vlab}</div>
        </div>
        <div class="fish-bag-info">
          <div class="fish-bag-name">${def.name}</div>
          ${_rarityChip(def.rarity)}
          ${_pearl(item.pricePearl,16)}
          <button class="btn btn-sm ${canAfford?'btn-primary':'disabled'}" ${canAfford?'':'disabled'}
            onclick="Game.buyPearlFish(${def.id},'${item.colorVariant}')">${canAfford?'购买':'珍珠不足'}</button>
        </div>
      </div>`;
    }).join('');
    if(pearlSection) floor.innerHTML+=`<div class="divider-label" style="grid-column:1/-1">${icon('pearl',14)}珍珠专属</div>${pearlSection}`;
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
      const f=new Fish(item.fishTypeId); f.genes=genomeForVariant(item.fishTypeId,item.colorVariant,_aquaSeed(gs,item.fishTypeId,item.isPearl)); f.colorVariant=item.colorVariant;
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
        bg.addColorStop(0,'rgba(18,52,79,0.9)'); bg.addColorStop(1,'rgba(7,22,36,0.95)');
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
    NPC.mount('captain','npc-slot-bounty');
    const complete=orders.filter(o=>o.status==='complete').length;
    if(complete && !this._bountyHinted){ this._bountyHinted=true; NPC._cur.captain=`有${complete}张悬赏已经完成了，快来领赏金！`; NPC.mount('captain','npc-slot-bounty'); }
    if(!complete) this._bountyHinted=false;
    this._updateTimers();
    const fb=_getFlashBounty(gs);
    const fbHtml=(()=>{
      if(!fb||fb.status==='claimed') return '';
      const def=FISH_TYPES[fb.fishTypeId]; if(!def) return '';
      const now=_gameNowMs(), rem=Math.max(0,fb.expiresAt-now); // V5-O: game hours
      const hh=Math.floor(rem/3600000), mm=Math.floor((rem%3600000)/60000);
      const prog=fb.progress||0, pct=Math.min(100,Math.round(prog/fb.count*100));
      const isDone=fb.status==='complete';
      const flashAction=isDone
        ?`<button class="btn btn-sm btn-primary" onclick="Game.claimFlashBounty()">${icon('gift',16)}领取奖励</button>`
        :`<span class="tag">进行中</span>`;
      return `<div class="flash-bounty-card${isDone?' flash-done':''}">
        <div class="flash-header"><span>${icon('stamina',18)}紧急委托</span><span class="flash-timer">还剩 ${hh} 小时${mm?` ${mm} 分`:''}</span></div>
        <div class="flash-body"><div class="flash-fish">${this._fishThumb(def.id)}</div>
          <div class="flash-info"><div class="flash-name">${def.name} ×${fb.count}</div>
            <div class="flash-reward">${_coin('+'+fb.reward,14)}${_pearl('+'+fb.pearls,14)}</div>
            <div class="flash-prog"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>${prog}/${fb.count}</div></div>
          <div class="flash-action">${flashAction}</div></div></div>`;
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
      else if(isComplete) actionHTML=`<button class="btn btn-sm btn-primary" onclick="Game.claimBounty(${i})">${icon('gift',16)}领取赏金</button>`;
      else if(isAccepted) actionHTML=`<span class="poster-accepted-tag">${icon('check',14)}执行中</span><button class="btn btn-sm btn-danger" onclick="Game.cancelBounty(${i})">取消</button>`;
      else actionHTML=`<button class="btn btn-sm btn-primary" onclick="Game.acceptBounty(${i})">接取任务</button>`;
      return `<div class="wanted-poster${isClaimed?' poster-claimed':isComplete?' poster-complete':isAccepted?' poster-accepted':''}">
        <div class="poster-stamp-area">
          <div class="poster-title">悬赏令</div>
          <div class="poster-wanted">WANTED</div>
        </div>
        <div class="poster-portrait">${this._fishPortrait(def.id)}</div>
        <div class="poster-fish-name">${def.name}</div>
        <div class="poster-qty">需要 ${total} 条 · ${UI_RARITY_LABEL[def.rarity]||''}</div>
        <div class="poster-reward">${icon('coin',16)}${order.reward}${isHard?`<span class="pearl-i">${icon('pearl',16)}</span>1`:''}</div>
        <div class="poster-prog">
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="poster-prog-txt">${prog}/${total}</span>
        </div>
        <div class="poster-actions">${actionHTML}</div>
      </div>`;
    }).join('');
    board.innerHTML=fbHtml+`<div class="bounty-posters-row">${postersHtml}</div>`;
    requestAnimationFrame(()=>this._updScrollCue(board));
  },

  // ── Shared timer update ───────────────────────────────────
  _updateTimers(){
    // V5-O: everything restocks on the game clock — the market each morning, bounties every 2nd morning
    const gs=Game.state; if(!gs||!gs.clock) return;
    const st=document.getElementById('shop-timer'); if(st&&st.parentElement) st.parentElement.classList.add('hidden'); // the shop has no rotating stock
    const at=document.getElementById('aqua-timer'); if(at) at.textContent='06:00';
    const bt=document.getElementById('bounty-refresh-timer');
    if(bt&&gs.bounties?.refreshAt){
      const days=Math.max(1,Math.round((gs.bounties.refreshAt-_gameMorningMs(gs.clock.day))/86400000));
      bt.textContent=days<=1?'明早':days===2?'后天':`${days} 天后`;
    }
  },
};
