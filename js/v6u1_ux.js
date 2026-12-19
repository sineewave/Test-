'use strict';
// AquaWorld — V6-U1 iPad / iPhone UX fixes (hooks only; edits elsewhere are marked // V6-U1)
/* ==========================================================================
   V6-U1 — UX PASS FROM THE PHONE / IPAD PLAYTEST
   1. Quest card (#p9-quest-card, js/chapters.js): folds to a pill 「第3章 · 2/4 ▾」, the chevron folds it again;
      sits under the home day card (left), never over the right-edge dock. 设置 / 任务: 固定显示 · 收起 · 隐藏.
   2. Navigation: the top bar is 「地点」 (labels under the icons on phone / iPad), the bottom bar is 「背包与功能」;
      the bottom 繁育 is now 「配对」, 存档 / 设置 live in 「更多」 on narrow screens; a one-time tip explains it.
   3. 相册 is a bottom-bar button (and a tile in 更多).
   4. Dive: the HUD camera is 「图鉴拍照」, the global camera is 「风景照」 under water.
   5. Calendar panel (this season's days: festivals, 集市 Saturdays, 评展会, 鱼汛, 季节限定 species leaving):
      the calendar on the home wall, the home day card, the top-bar date chip (env popover), 任务 and 更多.
   6. Breed sheet: release fry / eggs one by one or 「放生所有未选中」 (confirmBig for precious ones), plus
      「已知性状 / 待揭晓」 on every card. A 「鱼苗」 chip in the breeding room opens the sheet.
      What the code reveals when (read from js/game.js / js/scenes/breeding.js): the genome is fixed when the egg is
      laid. An egg only shows its colour hint (卵色) and line tag; hatching reveals sex, strain (colour · pattern ·
      fins), special genes and mutations. Feeding 丰年虾 only deepens the colour on screen; the one thing still unknown
      is the birth size, rolled when the 5th feed turns the fry into a young fish. Carried recessives stay hidden
      until it breeds.
      V6-R replaced this: traits now reveal as the fry eats (colours at 2 feeds, pattern at 4, rare genes when grown);
      see js/v6r_reveal.js.
   7. Fishing ⇄ dive: a 「潜水」 button on the fishing HUD (same zone; Game.goDive's unlock / stamina / typhoon checks)
      and 「回去钓鱼」 on the dive surface, both behind a short splash.
   State: gs.v6u1 = { qc: 'open'|'fold'|'hide', tips: { nav } } — saved through SaveSystem hooks (js/day.js pattern).
   ========================================================================== */
const V6U1_QC_MODES = { open: '固定显示', fold: '收起', hide: '隐藏' };

if (typeof _ICON_BODIES !== 'undefined') {
  const D = ' fill="currentColor" fill-opacity=".2"';
  if (!_ICON_BODIES.calendar) _ICON_BODIES.calendar = `<rect${D} x="3.5" y="5" width="17" height="15.5" rx="2.2"/><rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2"/>`;
  if (!_ICON_BODIES.more) _ICON_BODIES.more = `<circle${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><circle cx="7.6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="16.4" cy="12" r="1.2" fill="currentColor" stroke="none"/>`;
  if (!_ICON_BODIES['chevron-up']) _ICON_BODIES['chevron-up'] = '<path d="M6.5 14.5l5.5-5.5 5.5 5.5"/>';
  if (!_ICON_BODIES['chevron-down']) _ICON_BODIES['chevron-down'] = '<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/>';
}

const V6U1 = {
  /* ---------- state ---------- */
  st(gs = (typeof Game !== 'undefined' && Game.state)) {
    if (!gs) return null;
    let s = gs.v6u1;
    if (!s || typeof s !== 'object') s = gs.v6u1 = {};
    if (!V6U1_QC_MODES[s.qc]) s.qc = 'open';
    if (!s.tips || typeof s.tips !== 'object') s.tips = {};
    return s;
  },
  save() { Game._requestAutosave?.(); },

  /* ======================= 1. quest card ======================= */
  qcMode() { return (this.st() || {}).qc || 'open'; },
  setQc(mode) {
    const s = this.st(); if (!s || !V6U1_QC_MODES[mode]) return;
    s.qc = mode; this.save();
    QuestCard.update(true);
    if (UIManager.active === 'settings' || UIManager.active === 'quest') UIManager.refresh(UIManager.active);
  },
  /** Taps on the card: folded → unfold; chevron → fold; anywhere else → the 任务 panel. */
  qcTap(e) {
    const t = e && e.target;
    if (t && t.closest && t.closest('.qc-act')) return;
    const home = (document.getElementById('p9-quest-card') || {}).dataset?.where === 'home';
    if (home && t && t.closest && t.closest('.v6u1-qc-fold')) { e.stopPropagation(); this.setQc('fold'); return; }
    if (home && this.qcMode() === 'fold') { this.setQc('open'); return; }
    UIManager.openPanel('quest');
  },
  _qcDecorate(qc) {
    const el = qc._el; if (!el) return;
    if (el.getAttribute('onclick') !== 'V6U1.qcTap(event)') el.setAttribute('onclick', 'V6U1.qcTap(event)');
    const mode = this.qcMode(), home = el.dataset.where === 'home';
    if (mode === 'hide' && !el.classList.contains('hidden')) el.classList.add('hidden');
    el.classList.toggle('v6u1-folded', home && mode === 'fold');
    if (!home) return;
    const info = qc.current(); if (!info) return;
    const steps = info.steps || [], done = steps.filter(s => s.done).length;
    const chap = `第${info.n || '?'}章`, prog = steps.length ? `${done}/${steps.length}` : '进行中';
    // the chevron (fold) next to 「任务 ›」 — re-added whenever chapters.js rewrites the card
    const head = el.querySelector('.qc-head');
    if (head && !head.querySelector('.v6u1-qc-fold')) head.insertAdjacentHTML('beforeend', `<button type="button" class="v6u1-qc-fold" aria-label="收起任务卡">${icon('chevron-up', 18)}</button>`);
    let pill = el.querySelector('.v6u1-qc-pill');
    if (!pill) { el.insertAdjacentHTML('beforeend', '<span class="v6u1-qc-pill"></span>'); pill = el.querySelector('.v6u1-qc-pill'); }
    const txt = `${chap} · ${prog}`;
    if (pill.dataset.t !== txt + info.title) {
      pill.dataset.t = txt + info.title;
      pill.innerHTML = `${icon('star', 14)}<b>${_esc(txt)}</b><span class="v6u1-qc-ttl">${_esc(info.title || '')}</span>${icon('chevron-down', 16)}`;
    }
    el.setAttribute('aria-label', mode === 'fold' ? `任务：${chap} ${info.title || ''} ${prog}（点开展开）` : '任务');
    el.setAttribute('aria-expanded', String(mode !== 'fold'));
  },
  qcSegHTML(cls = '') {
    const m = this.qcMode();
    return `<div class="p9c-seg v6u1-qc-seg ${cls}" role="radiogroup" aria-label="任务卡">${Object.entries(V6U1_QC_MODES).map(([k, v]) => `<button type="button" class="p9c-seg-btn${m === k ? ' on' : ''}" role="radio" aria-checked="${m === k}" data-qc="${k}" onclick="V6U1.setQc('${k}')">${v}</button>`).join('')}</div>`;
  },

  /* ======================= 2. navigation tip ======================= */
  tipDue() {
    const s = this.st(); if (!s || s.tips.nav) return false;
    if (Game.scene !== 'home' || Game._sleeping || Game._p5Busy || UIManager.active) return false;
    if (typeof Story !== 'undefined' && Story.active && Story.active()) return false;
    if (document.querySelector('#p5-modal:not(.hidden), .aqw-confirm, #p9-talk:not(.hidden), #p9-cine:not(.hidden)')) return false;
    // V6 merge: let V6-E's furniture tour (相机 → 衣柜 → 相册) finish first, so the two first-visit tips never overlap
    if (typeof V6ETour !== 'undefined') { try { if (V6ETour.run || V6ETour.due()) return false; } catch (e) { /* tour optional */ } }
    return true;
  },
  _tipTick() {
    if (!Game.state) { this._tipAt = 0; return; }
    if (!this.tipDue()) { this._tipAt = 0; return; }
    const now = performance.now();
    if (!this._tipAt) { this._tipAt = now; return; }
    if (now - this._tipAt > 1500) { this._tipAt = 0; this.showNavTip(); }
  },
  /** Two speech bubbles (top: 去哪里 · bottom: 背包与功能). They never take a tap: any tap anywhere closes them. */
  showNavTip() {
    this.hideNavTip(true);
    const s = this.st(); if (s) { s.tips.nav = 1; this.save(); }
    const el = document.createElement('div'); el.id = 'v6u1-navtip'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="v6u1-tip v6u1-tip-top"><b>${icon('up', 16)}上面是「去哪里」</b><span>家 · 小镇 · 鱼缸 · 钓鱼 · 繁育室，点一下就走过去</span></div>
      <div class="v6u1-tip v6u1-tip-bot"><b>${icon('down', 16)}下面是「打开背包 / 功能」</b><span>鱼篮、配对、图鉴、鱼库、任务、相册${this.narrow() ? '；存档和设置在「更多」里' : ''}</span><small>点任意处关闭</small></div>`;
    (document.getElementById('game-shell') || document.body).appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    const close = () => this.hideNavTip();
    this._tipClose = close;
    setTimeout(() => { if (this._tipClose === close) document.addEventListener('pointerdown', close, { capture: true, once: true }); }, 250);
    clearTimeout(this._tipT); this._tipT = setTimeout(close, 12000);
  },
  hideNavTip(instant) {
    const el = document.getElementById('v6u1-navtip');
    if (this._tipClose) { document.removeEventListener('pointerdown', this._tipClose, { capture: true }); this._tipClose = null; }
    clearTimeout(this._tipT);
    if (!el) return;
    if (instant) { el.remove(); return; }
    el.classList.remove('show'); setTimeout(() => el.remove(), 260);
  },
  narrow() { return window.innerWidth < 1100; },

  /* ======================= 2/3. 更多 panel ======================= */
  ensurePanel(id, title, ic) {
    if (document.getElementById(`panel-${id}`)) return;
    const ref = document.getElementById('panel-quest'); if (!ref) return;
    const el = document.createElement('div');
    el.id = `panel-${id}`; el.className = 'panel hidden';
    el.innerHTML = `<div class="panel-header"><h2 class="panel-title">${icon(ic, 20)}${title}</h2>
      <button class="panel-close" onclick="UIManager.closePanel()" aria-label="关闭">${icon('close', 20)}</button></div><div class="panel-content"></div>`;
    ref.parentElement.insertBefore(el, ref.nextSibling);
    UIManager._watchScroll?.(el.querySelector('.panel-content'));
  },
  moreHTML() {
    const AM = AudioManager, muted = !!AM.muted;
    const tile = (ic, label, sub, fn, cls = '') => `<button type="button" class="v6u1-tile ${cls}" onclick="${fn}"><span class="v6u1-tile-ic">${icon(ic, 26)}</span><b>${label}</b><small>${sub}</small></button>`;
    const n = typeof Album !== 'undefined' ? Album.count() : 0;
    return `<div class="v6u1-more-sec">常用</div><div class="v6u1-tiles">
        ${tile('album', '相册', `${n}/${typeof ALBUM_MAX !== 'undefined' ? ALBUM_MAX : 24} 张照片`, 'AlbumUI.open()')}
        ${tile('calendar', '日历', '节日 · 集市 · 鱼汛', "V6U1.openCalendar()")}
        ${typeof WardrobeUI !== 'undefined' ? tile('hanger', '衣柜', '给小猫换装', 'UIManager.closePanel();WardrobeUI.open()') : ''}
        ${tile('save', '存档', '保存 · 读取 · 存档码', "UIManager.openPanel('save')")}
        ${tile('settings', '设置', '声音 · 画质 · 任务卡', "UIManager.openPanel('settings')")}
        ${tile(muted ? 'sound-off' : 'sound-on', muted ? '打开声音' : '静音', muted ? '现在是静音' : '关掉全部声音', "UIManager.toggleAudio('sound');UIManager.refresh('more')")}
        ${tile('observe', '观赏模式', '隐藏界面只看画面', 'UIManager.closePanel();UIManager.toggleObsMode()')}
      </div>
      <div class="v6u1-more-sec">怎么用</div>
      <div class="v6u1-howto">${icon('up', 16)}<span><b>上面一排是「地点」</b>：家、小镇、鱼缸、钓鱼、繁育室。</span></div>
      <div class="v6u1-howto">${icon('down', 16)}<span><b>下面一排是「背包与功能」</b>：鱼篮、配对、图鉴、鱼库、任务、相册和更多。</span></div>
      <button type="button" class="btn btn-sm v6u1-retip" onclick="UIManager.closePanel();Game.switchScene('home');setTimeout(()=>V6U1.showNavTip(),350)">${icon('info', 14)}再看一次导航提示</button>`;
  },

  /* ======================= 4. dive camera labels ======================= */
  _dockCamLabel() {
    const b = document.querySelector('#v4d-dock .v4d-cam'); if (!b) return;
    const dive = Game.scene === 'dive', sp = b.querySelector('span');
    const want = dive ? '风景照' : '相机';
    if (sp && sp.textContent !== want) sp.textContent = want;
    b.setAttribute('aria-label', dive ? '风景照：拍下整个画面，存进相册' : '拍照模式');
    b.classList.toggle('v6u1-scenic', dive);
  },

  /* ======================= 5. calendar ======================= */
  openCalendar(day) { this._calSel = day || null; this.ensurePanel('calendar', '日历', 'calendar'); UIManager.toggleEnvPop?.(false); UIManager.openPanel('calendar'); },
  /** Tomorrow's 鱼汛: V6-N's preview when it exists, else the same roll as GameEvents._rollDay, without saving it. */
  previewRun(day) {
    try {
      if (typeof DayPreview !== 'undefined' && DayPreview) {
        const pv = typeof DayPreview.forDay === 'function' ? DayPreview.forDay(day) : typeof DayPreview.tomorrow === 'function' && day === Clock.state().day + 1 ? DayPreview.tomorrow() : null;
        if (pv && 'run' in pv) return pv.run || null;
      }
    } catch (e) { /* fall back */ }
    if (typeof GameEvents === 'undefined') return null;
    if (typeof GameEvents.previewRun === 'function') return GameEvents.previewRun(day);
    const e = GameEvents.ensure(), gs = Game.state; if (!e || !gs) return null;
    if (day <= 1 || (GameEvents.festivalOn(day) || {}).id === 'croaker') return null;
    if (GameEvents._hash(day * 3.77 + e.seed * 0.013) > 0.4) return null;
    const season = Clock.seasonOf(day), opts = [];
    for (const zid of (gs.unlockedZones || ['river'])) {
      if (GameEvents.zoneClosed(zid, day)) continue;
      const z = FISHING_ZONES.find(q => q.id === zid); if (!z) continue;
      for (const id of z.fishPool) {
        const d = FISH_TYPES[id];
        if (!d || !d.catchable || d.rarity === 'legendary') continue;
        if (typeof fishAvailable === 'function' && !fishAvailable(id, { zone: zid, season })) continue;
        const I = typeof FISH_INFO !== 'undefined' && FISH_INFO[id];
        if (I && I.weather) continue;
        opts.push([zid, id]);
      }
    }
    if (!opts.length) return null;
    const [zone, type] = opts[Math.floor(GameEvents._hash(day * 9.13 + e.seed) * opts.length) % opts.length];
    return { day, zone, type, preview: true };
  },
  /** Everything special on one absolute day: [{ k, icon, color, title, sub }]. */
  dayItems(day) {
    const out = [], today = Clock.state().day;
    try {
      const f = GameEvents.festivalOn(day);
      if (f) out.push({ k: 'fest', icon: f.icon, color: f.color, title: f.name, sub: `第 ${f.dayIdx}/${f.days} 天 · ${f.desc}` });
    } catch (e) { /* */ }
    try {
      if (typeof FishShow !== 'undefined') {
        const y = Clock.yearOf(day), sd = FishShow.dayOf(y), rd = FishShow.regDayOf(y);
        if (day === sd) out.push({ k: 'show', icon: 'trophy', color: '#ffd35a', title: '年度评展会', sub: `10:00 开始评审 · 用自己繁育的鱼参赛（${SEASON_CONFIG[FISHSHOW.season].name} ${FISHSHOW.regFrom} 日起报名）` });
        else if (day === rd) out.push({ k: 'showreg', icon: 'trophy', color: '#ffd35a', title: '评展会开始报名', sub: `报名到 ${Clock.dateLabel(sd)}，报名费 ${FISHSHOW.fee} 金币` });
      }
    } catch (e) { /* */ }
    try {
      if (typeof Harbor !== 'undefined' && Harbor.isMarketDay(day)) {
        const open = Harbor.unlocked();
        out.push({ k: 'market', icon: 'market', color: '#86c07a', title: '港湾集市', sub: open ? `周六 ${HARBOR_MARKET.open}:00–${HARBOR_MARKET.close}:00 · 猫邻居们摆摊，鱼卖得更贵` : '每周六 · 港湾开放后才能去' });
      }
    } catch (e) { /* */ }
    try {
      if (day === today) {
        const r = GameEvents.run(day);
        if (r) out.push({ k: 'run', icon: 'wave', color: '#7fd3e6', title: `鱼汛：${FISH_TYPES[r.type]?.name || ''}`, sub: `今天在「${(FISHING_ZONES.find(z => z.id === r.zone) || {}).name || r.zone}」特别好钓` });
        if (GameEvents.typhoon(day)) out.push({ k: 'typhoon', icon: 'storm', color: '#9fb4c8', title: '台风', sub: '远洋封海，不能出船也不能潜水' });
      } else if (day === today + 1) {
        const r = this.previewRun(day);
        if (r) out.push({ k: 'run', icon: 'wave', color: '#7fd3e6', title: `鱼汛预报：${FISH_TYPES[r.type]?.name || ''}`, sub: `明天在「${(FISHING_ZONES.find(z => z.id === r.zone) || {}).name || r.zone}」（预报）` });
        if (GameEvents.typhoon(day)) out.push({ k: 'typhoon', icon: 'storm', color: '#9fb4c8', title: '台风预警', sub: '明天远洋封海' });
      }
    } catch (e) { /* */ }
    return out;
  },
  /** 季节限定 species of this season that are gone next season. */
  leaving(day = Clock.state().day) {
    const se = Clock.seasonOf(day), nx = CLOCK_SEASONS[(CLOCK_SEASONS.indexOf(se) + 1) % 4], gs = Game.state || {};
    if (typeof FISH_INFO === 'undefined') return [];
    return Object.keys(FISH_INFO).map(Number).filter(id => {
      const I = FISH_INFO[id], d = FISH_TYPES[id];
      return d && d.catchable !== false && Array.isArray(I.seasons) && I.seasons.includes(se) && !I.seasons.includes(nx);
    }).map(id => ({ id, name: FISH_TYPES[id].name, have: !!(gs.collection && gs.collection[id]), back: FISH_INFO[id].seasons.map(s => SEASON_CONFIG[s].name).join('/') }));
  },
  calendarHTML() {
    const c = Clock.state(), today = c.day, se = Clock.seasonOf(today), sc = SEASON_CONFIG[se];
    const ds = Clock.dayOfSeason(today), first = today - ds + 1, lastDs = CLOCK_SEASON_DAYS;
    const sel = this._calSel && this._calSel >= first && this._calSel < first + lastDs ? this._calSel : today;
    const lead = (first - 1) % 7; // weekday index of day 1 (0 = 周一)
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="v6c-cell v6c-pad" aria-hidden="true"></span>';
    for (let d = 0; d < lastDs; d++) {
      const day = first + d, it = this.dayItems(day);
      const fest = it.find(x => x.k === 'fest'), dots = it.filter(x => x.k !== 'fest').map(x => `<i style="--c:${x.color}" title="${_esc(x.title)}">${icon(x.icon, 10)}</i>`).join('');
      const cls = ['v6c-cell', day === today ? 'today' : '', day < today ? 'past' : '', day === sel ? 'sel' : '', fest ? 'fest' : ''].join(' ');
      cells += `<button type="button" class="${cls}" style="${fest ? `--fc:${fest.color}` : ''}" data-day="${day}" aria-label="${_esc(Clock.dateLabel(day))}${it.length ? '：' + _esc(it.map(x => x.title).join('、')) : ''}" onclick="V6U1._calPick(${day})"><b>${d + 1}</b><span class="v6c-dots">${dots}</span></button>`;
    }
    const selItems = this.dayItems(sel);
    const selHTML = selItems.length ? selItems.map(x => `<div class="v6c-item" style="--c:${x.color}"><span class="v6c-ic">${icon(x.icon, 18)}</span><span><b>${_esc(x.title)}</b><small>${_esc(x.sub)}</small></span></div>`).join('')
      : `<div class="v6c-item quiet"><span class="v6c-ic">${icon('sunny', 18)}</span><span><b>平常的一天</b><small>钓钓鱼、照顾鱼缸、去镇上逛逛</small></span></div>`;
    // what is coming this season
    const up = [];
    for (let day = today + 1; day < first + lastDs; day++) for (const x of this.dayItems(day)) if (x.k === 'fest' || x.k === 'show' || x.k === 'showreg') {
      const f = x.k === 'fest' ? GameEvents.festivalOn(day) : null;
      if (f && f.dayIdx > 1 && day > today + 1) continue; // one row per festival
      up.push(`<div class="v6c-up" style="--c:${x.color}">${icon(x.icon, 16)}<b>${_esc(x.title)}</b><span>${day - today === 1 ? '明天' : `${day - today} 天后`} · ${_esc(Clock.dateLabel(day))}</span></div>`);
    }
    try {
      const nx = GameEvents.upcoming(first + lastDs);
      if (nx) up.push(`<div class="v6c-up later" style="--c:${nx.fest.color}">${icon(nx.fest.icon, 16)}<b>${_esc(nx.fest.name)}</b><span>${nx.start - today} 天后 · 下个季节</span></div>`);
    } catch (e) { /* */ }
    let nextMarket = null;
    try { for (let d = today; d < today + 7; d++) if (Harbor.isMarketDay(d)) { nextMarket = d; break; } } catch (e) { /* */ }
    const left = lastDs - ds, leaving = this.leaving(today);
    const daysTxt = left === 0 ? '今天是本季最后一天' : `本季还剩 ${left} 天`;
    return `<div class="v6c-head" style="--sc:${sc.color}"><span class="v6c-season">${iconFor(se, 22)}<b>${sc.name}季</b></span><span class="v6c-date">${_esc(Clock.longDateLabel(today))}</span><small>${daysTxt}</small></div>
      <div class="v6c-grid" role="grid" aria-label="${sc.name}季日历">${CLOCK_WEEKDAYS.map((w, i) => `<span class="v6c-wd${i >= 5 ? ' we' : ''}">${w}</span>`).join('')}${cells}</div>
      <div class="v6c-legend"><span><i class="lg-fest"></i>节日</span><span style="--c:#86c07a">${icon('market', 12)}集市</span><span style="--c:#ffd35a">${icon('trophy', 12)}评展会</span><span style="--c:#7fd3e6">${icon('wave', 12)}鱼汛</span><span><i class="lg-today"></i>今天</span></div>
      <div class="v6c-sec">${sel === today ? '今天' : _esc(Clock.dateLabel(sel)) + (sel === today + 1 ? '（明天）' : '')}</div>${selHTML}
      <div class="v6c-sec">接下来</div>
      ${nextMarket != null ? `<div class="v6c-up" style="--c:#86c07a">${icon('market', 16)}<b>港湾集市</b><span>${nextMarket === today ? '今天' : nextMarket - today === 1 ? '明天' : `${nextMarket - today} 天后`} · 每周六${typeof Harbor !== 'undefined' && !Harbor.unlocked() ? '（港湾还没开放）' : ''}</span></div>` : ''}
      ${up.join('') || '<div class="v6c-up quiet">本季没有别的节日了</div>'}
      <div class="v6c-sec">季节限定 · 季末离开</div>
      ${leaving.length ? `<div class="v6c-leave">${leaving.map(f => `<span class="v6c-fish${f.have ? ' have' : ''}" title="出没季节：${_esc(f.back)}">${f.have ? icon('check', 12) : icon('fish', 12)}${_esc(f.name)}</span>`).join('')}</div><div class="v6c-note">${icon('time', 14)}${left === 0 ? '今天过后就要等明年了！' : `再过 ${left + 1} 天它们就离开了，下次要等到明年${sc.name}季。`}</div>` : '<div class="v6c-up quiet">这个季节没有要离开的鱼</div>'}
      <div class="v6c-actions"><button type="button" class="btn btn-sm" onclick="UIManager.closePanel();GameEvents.openCalendar()">${icon('gift', 14)}四季节日详情</button></div>`;
  },
  _calPick(day) { this._calSel = day; const pc = UIManager._c('calendar'), top = pc ? pc.scrollTop : 0; UIManager.refresh('calendar'); if (pc) pc.scrollTop = top; },

  /* ======================= 6. fry / eggs ======================= */
  RARE_TRAITS: ['albino', 'glow', 'ghost', 'dragon', 'metallic', 'grid', 'stargrad', 'brocade'],
  _traitsOf(o, egg) {
    try { const g = egg ? migrateGenes(o.genes, null, o.offType) : genomeOf(o); return genomeTraits(g); } catch (e) { return []; }
  },
  /** Why a fry / egg deserves a 「确定吗？」 (empty = not precious). */
  precious(o, egg) {
    const why = [];
    if ((o.gen || 1) >= 3) why.push(`第 ${o.gen} 代血统`);
    const tr = this._traitsOf(o, egg).filter(t => this.RARE_TRAITS.includes(t));
    if (tr.length && !egg) why.push('稀有花色：' + tr.map(t => GENE_TRAIT_LABELS[t] || t).join('、'));
    if (o.isMutation || (o.mutations || []).length) why.push('基因突变');
    const def = FISH_TYPES[egg ? o.offType : o.type];
    if (def && (def.rarity === 'rare' || def.rarity === 'legendary')) why.push(def.rarity === 'legendary' ? '传说鱼种' : '稀有鱼种');
    try { const gl = typeof Bloodline !== 'undefined' && Bloodline.genLabel ? Bloodline.genLabel(o) : ''; if (gl) why.push(gl === '将觉醒' ? '快要觉醒的血统' : `${gl}血统`); } catch (e) { /* */ }
    return why;
  },
  locked(o) { return !!o.legend; },
  /** 已知性状 / 待揭晓 for one fry (or egg). */
  traitCard(o, egg) {
    const known = [], later = [];
    if (egg) {
      known.push('鱼种：' + (FISH_TYPES[o.offType]?.name || '?'), '主色：看卵的颜色');
      later.push('性别', '花纹 · 鳍型 · 特殊基因（孵化时揭晓）', '出生体型（长大时决定）');
    } else {
      known.push(`性别：${o.gender === 'F' ? '雌 ♀' : '雄 ♂'}`, `品系：${fishStrainName(o)}`);
      const tr = this._traitsOf(o);
      if (tr.length) known.push('性状：' + tr.map(t => GENE_TRAIT_LABELS[t] || t).join('、'));
      if ((o.mutations || []).length) known.push('突变：' + describeMutation(o.mutations[0]));
      later.push(`出生体型（喂满 5 次长成幼鱼时决定，现在 ${o.fedCount || 0}/5）`, '隐性基因（要等它长大繁育才显露）');
    }
    return `<div class="v6u1-traits"><div class="v6t-col known"><b>${icon('check', 12)}已知性状</b>${known.map(x => `<span>${_esc(x)}</span>`).join('')}</div>
      <div class="v6t-col later"><b>${icon('info', 12)}待揭晓</b>${later.map(x => `<span>${_esc(x)}</span>`).join('')}</div></div>
      ${egg ? '' : '<div class="v6t-note">性状在产卵时就定了；喂丰年虾会让它们一点点显出来。</div>'}`; // V6-R: js/v6r_reveal.js replaces this card
  },
  fryBoxHTML(gs) {
    const br = gs.breedRoom || {}, fry = br.fry || [], eggs = (br.eggs || []).filter(e => !e.hatched);
    if (!fry.length && !eggs.length) return '';
    const nBrine = gs.inventory?.brine_shrimp || 0, hasBrine = nBrine > 0;
    const gchip = (o, egg) => { if (typeof V6R !== 'undefined') return V6R.genChip(o, !!egg); /* V6-R */ try { return typeof Bloodline !== 'undefined' && Bloodline.genChip ? Bloodline.genChip(o) : ''; } catch (e) { return ''; } };
    const R = typeof V6R !== 'undefined' ? V6R : null; // V6-R: show only what the fry has revealed
    const keepBtn = (o, kind, i) => this.locked(o) ? `<span class="v6f-lock">${icon('star', 12)}剧情鱼</span>`
      : `<button type="button" class="v6f-keep${o.v6keep ? ' on' : ''}" aria-pressed="${!!o.v6keep}" onclick="V6U1.toggleKeep('${kind}',${i})">${icon('check', 14)}${o.v6keep ? '留下' : '选中'}</button>`;
    const relBtn = (o, kind, i) => this.locked(o) ? '' : `<button type="button" class="btn btn-sm v6f-rel" onclick="V6U1.release('${kind}',${i})">${icon('wave', 14)}放生</button>`;
    const SHOW = 3, open = !!this._fryOpen; let n = 0; const more = () => (n++ >= SHOW ? ' v6f-more' : ''); // V6.1: long lists fold
    let h = `<div class="brs-box v6u1-fry-box${open ? ' open' : ''}" id="v6u1-fry-box"><div class="brs-box-head">${icon('fry', 18)}鱼苗 ×${fry.length}${eggs.length ? ` · 鱼卵 ×${eggs.length}` : ''}<span class="aside">${icon('shrimp', 14)}丰年虾 ×${nBrine}</span></div>
      <div class="v6f-help">${icon('info', 14)}<span>勾选想<b>留下</b>的，其余可以一键放生回大海。</span></div>`;
    fry.forEach((f, i) => {
      const pct = Math.min((f.fedCount || 0) / 5 * 100, 100), muts = f.mutations || [], pr = this.precious(f);
      h += `<div class="v6f-card${f.v6keep ? ' keep' : ''}${pr.length ? ' precious' : ''}${more()}" data-fry="${i}">
        <div class="v6f-row"><span class="brs-fry-icon">${R ? R.thumb(f, 72, 58, 'width:34px;height:27px;object-fit:contain;') : UIManager._fishThumbOf(f, 72, 58, 'width:34px;height:27px;object-fit:contain;')}</span>
          <span class="brs-fry-name"><span class="g2-ellipsis">${_esc(R ? R.name(f) : fishStrainName(f))}</span>${UIManager._genderBadge(f.gender)}${gchip(f)}${R ? R.mutChip(f) : muts.length ? `<span class="g2-mut-chip">突变！</span>` : ''}${pr.length ? `<span class="v6f-prec" title="${_esc(pr.join('；'))}">${icon('star', 11)}珍贵</span>` : ''}</span>
          ${keepBtn(f, 'fry', i)}</div>${R ? R.stageChip(f) : ''}
        <div class="v6f-row v6f-row2"><div class="brs-fry-bar"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div><span class="brs-fry-cnt">${f.fedCount || 0}/5</span></div>
          <button class="btn btn-sm${hasBrine ? '' : ' disabled'}" ${hasBrine ? `onclick="Game.feedFry(${i})"` : 'disabled'}>${icon('shrimp', 14)}喂</button>${relBtn(f, 'fry', i)}</div>
        <details class="v6f-det"><summary>已知性状 / 待揭晓</summary>${this.traitCard(f)}</details>
      </div>`;
    });
    eggs.forEach((e, i) => {
      const pr = this.precious(e, true), idx = (br.eggs || []).indexOf(e);
      let col = '#ccc'; try { col = typeof V6R !== 'undefined' ? V6R.EGG_CSS /* V6-R: no colour hint */ : genomeBaseCss(migrateGenes(e.genes, null, e.offType), 0.9); } catch (err) { /* */ }
      h += `<div class="v6f-card egg${e.v6keep ? ' keep' : ''}${pr.length ? ' precious' : ''}${more()}" data-egg="${idx}">
        <div class="v6f-row"><span class="g2-egg-dot" style="background:${col}" title="${R ? '孵化后再喂丰年虾，才看得出颜色' : '卵色暗示宝宝的主色'}"></span>
          <span class="brs-fry-name"><span class="g2-ellipsis">${_esc(FISH_TYPES[e.offType]?.name || '鱼')} 的卵</span>${gchip(e, true)}${pr.length ? `<span class="v6f-prec" title="${_esc(pr.join('；'))}">${icon('star', 11)}珍贵</span>` : ''}<span class="v6f-hatch" data-hatch="${e.hatchAt}"></span></span>
          ${keepBtn(e, 'egg', idx)}${relBtn(e, 'egg', idx)}</div>
        <details class="v6f-det"><summary>已知性状 / 待揭晓</summary>${this.traitCard(e, true)}</details>
      </div>`;
    });
    if (n > SHOW) h += `<button type="button" class="btn btn-sm btn-block v6f-toggle" onclick="V6U1._fryOpen=!V6U1._fryOpen;document.getElementById('v6u1-fry-box').classList.toggle('open',V6U1._fryOpen);this.textContent=V6U1._fryOpen?'收起':'展开全部（还有 ${n - SHOW} 个）'">${open ? '收起' : `展开全部（还有 ${n - SHOW} 个）`}</button>`;
    const unsel = [...fry, ...eggs].filter(o => !o.v6keep && !this.locked(o)).length;
    if (!hasBrine && fry.length) h += `<div class="note-warn">${icon('warning', 14)}丰年虾不足，请在商场购买</div>`;
    h += `<button type="button" class="btn btn-block v6f-relall" ${unsel ? '' : 'disabled'} onclick="V6U1.releaseUnselected()">${icon('wave', 16)}放生所有未选中（${unsel}）</button></div>`;
    return h;
  },
  _list(kind) { const br = Game.state?.breedRoom; return br ? (kind === 'egg' ? br.eggs : br.fry) || [] : []; },
  _rerender() {
    const pc = UIManager._c('breed'), top = pc ? pc.scrollTop : 0;
    UIManager._breedSig = null;
    if (UIManager.active === 'breed') UIManager.refresh('breed', true);
    if (pc) pc.scrollTop = top;
  },
  toggleKeep(kind, i) {
    const o = this._list(kind)[i]; if (!o) return;
    if (o.v6keep) delete o.v6keep; else o.v6keep = true;
    this._rerender(); this.save();
  },
  _nameOf(o, kind) { return kind === 'egg' ? `${FISH_TYPES[o.offType]?.name || '鱼'}的卵` : fishStrainName(o); },
  _drop(items) {
    const br = Game.state.breedRoom, gs = Game.state;
    const set = new Set(items);
    br.fry = (br.fry || []).filter(o => !set.has(o));
    br.eggs = (br.eggs || []).filter(o => !set.has(o));
    const nFry = items.filter(o => 'fedCount' in o).length;
    if (gs.stats) gs.stats.released = (gs.stats.released || 0) + nFry;
    Game._p5Breed = { eggs: br.eggs.filter(e => !e.hatched).length, fry: br.fry.length }; // the day summary counts hatchings by difference
    this.save(); UIManager.updateHUD?.(); this._rerender();
  },
  release(kind, i) {
    const o = this._list(kind)[i]; if (!o || this.locked(o)) return;
    const name = this._nameOf(o, kind), pr = this.precious(o, kind === 'egg');
    const go = () => { this._drop([o]); Game.notify(`${name}回到了大海`, 'info'); };
    if (pr.length) UIManager.confirmBig({ title: `放生${kind === 'egg' ? '这枚卵' : '这条鱼苗'}？`, body: `<p><b>${_esc(name)}</b> 很珍贵：</p><p class="aqw-confirm-warn">${_esc(pr.join('、'))}</p><p>放生后就找不回来了。</p>`, ok: '放生' }, go);
    else go();
  },
  releaseUnselected() {
    const br = Game.state?.breedRoom; if (!br) return;
    const items = [...(br.fry || []), ...(br.eggs || []).filter(e => !e.hatched)].filter(o => !o.v6keep && !this.locked(o));
    if (!items.length) return;
    const prec = items.filter(o => this.precious(o, !('fedCount' in o)).length);
    const nF = items.filter(o => 'fedCount' in o).length, nE = items.length - nF;
    const what = [nF ? `${nF} 条鱼苗` : '', nE ? `${nE} 枚鱼卵` : ''].filter(Boolean).join('、');
    UIManager.confirmBig({ title: `放生 ${what}？`, body: `<p>没有勾选「留下」的都会回到大海，找不回来。</p>${prec.length ? `<p class="aqw-confirm-warn">其中 ${prec.length} 个很珍贵：${_esc(prec.slice(0, 4).map(o => this._nameOf(o, 'fedCount' in o ? 'fry' : 'egg')).join('、'))}${prec.length > 4 ? '…' : ''}</p>` : ''}`, ok: `放生 ${items.length} 个` },
      () => { this._drop(items); Game.notify(`${what}回到了大海`, 'info'); });
  },
  /** Breeding room: a chip that opens the sheet at the fry. */
  _fryChip() {
    let c = document.getElementById('v6u1-fry-chip');
    const br = Game.state?.breedRoom, n = br ? (br.fry || []).length : 0, ne = br ? (br.eggs || []).filter(e => !e.hatched).length : 0;
    const show = Game.state && Game.scene === 'breed' && (n || ne);
    if (!show) { if (c) c.classList.add('hidden'); return; }
    if (!c) {
      c = document.createElement('button'); c.type = 'button'; c.id = 'v6u1-fry-chip'; c.className = 'v6u1-fry-chip';
      c.addEventListener('click', e => { e.stopPropagation(); this.openFry(); });
      for (const ev of ['pointerdown', 'mousedown', 'touchstart']) c.addEventListener(ev, e => e.stopPropagation(), { passive: true });
      (document.getElementById('viewport') || document.body).appendChild(c);
    }
    const txt = `${n ? `鱼苗 ×${n}` : ''}${n && ne ? ' · ' : ''}${ne ? `鱼卵 ×${ne}` : ''}`;
    if (c.dataset.t !== txt) { c.dataset.t = txt; c.innerHTML = `${icon('fry', 18)}<span>${txt}</span><b>挑选 / 放生</b>`; c.setAttribute('aria-label', `${txt}：挑选、查看性状或放生`); }
    c.classList.remove('hidden');
  },
  openFry() {
    UIManager.openPanel('breed');
    setTimeout(() => { const b = document.getElementById('v6u1-fry-box'), pc = UIManager._c('breed'); if (b && pc) pc.scrollTop = Math.max(0, b.offsetTop - 8); }, 60);
  },

  /* ======================= 7. fishing ⇄ dive ======================= */
  diveSpot(gs = Game.state) {
    if (!gs) return false;
    const z = gs.currentZone;
    if (typeof DIVE_ZONES === 'undefined' || !DIVE_ZONES[z]) return false;
    if (typeof TROLL_ZONE !== 'undefined' && z === TROLL_ZONE) return false;
    if (typeof IceFish !== 'undefined' && IceFish.isIce && IceFish.isIce(z)) return false;
    return true;
  },
  _diveBtn() {
    const ov = document.getElementById('stamina-overlay'); if (!ov) return;
    let b = document.getElementById('v6u1-dive-btn');
    if (!b) {
      b = document.createElement('button'); b.id = 'v6u1-dive-btn'; b.type = 'button';
      b.className = 'stamina-rest-btn btn btn-sm v6u1-dive-btn hidden';
      b.setAttribute('onclick', 'V6U1.diveHere()');
      b.innerHTML = `${icon('wave', 16)}<span>潜水</span>`;
      const home = document.getElementById('home-btn'); ov.insertBefore(b, home || null);
    }
    const ok = Game.state && Game.scene === 'fishing' && this.diveSpot();
    b.classList.toggle('hidden', !ok);
    if (ok) {
      const need = typeof DIVE_COST !== 'undefined' ? DIVE_COST.stamina : 15, gs = Game.state;
      const low = (gs.stamina ?? 0) < need;
      b.classList.toggle('v6u1-dim', low);
      b.title = low ? `体力不够潜水（需要 ${need}）` : `在这里下水潜水（每次潜下去 ${need} 体力）`;
      b.setAttribute('aria-label', b.title);
    }
  },
  /** 「潜水」 on the fishing HUD: same zone, Game.goDive's checks, a splash instead of the boat ride. */
  diveHere() {
    const gs = Game.state; if (!gs || Game.scene !== 'fishing' || Game._p5Busy || Game._sleeping) return;
    if (!this.diveSpot()) { Game.notify('这片水域不能潜水', 'info'); return; }
    const fs = Game.fishing;
    if (fs && !['idle', 'wait', 'charge'].includes(fs.state)) { Game.notify('先把这一竿收完再下水吧', 'info'); return; }
    const zone = gs.currentZone, oGo = Game.goToZone;
    let went = false;
    Game.goToZone = function () { went = true; this._diveNext = false; };
    try { Game.goDive(zone); } finally { Game.goToZone = oGo; }
    if (!went) return; // goDive refused (no gear, stamina, typhoon…) and said why
    if (fs && fs.state === 'charge') fs._setState?.('idle');
    this.splash('扑通！下水啦', () => { if (Game.state === gs && Game.scene === 'fishing') Game.switchScene('dive'); });
  },
  /** A short water splash over the viewport; `mid` runs when the screen is covered. */
  splash(text, mid) {
    let el = document.getElementById('v6u1-splash');
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'v6u1-splash'; el.setAttribute('aria-hidden', 'true');
    let bub = ''; for (let i = 0; i < 14; i++) bub += `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 5) * 60}ms;--s:${0.6 + (i % 4) * 0.25}"></i>`;
    el.innerHTML = `<div class="v6s-wave"></div><div class="v6s-bub">${bub}</div><b>${_esc(text || '')}</b>`;
    (document.getElementById('viewport') || document.body).appendChild(el);
    try { (typeof DiveSfx !== 'undefined' && DiveSfx.splash) ? DiveSfx.splash() : AudioManager.sfxButton?.(); } catch (e) { /* */ }
    requestAnimationFrame(() => el.classList.add('go'));
    setTimeout(() => { try { mid && mid(); } catch (e) { console.error(e); } el.classList.add('out'); }, 420);
    setTimeout(() => el.remove(), 1100);
  },

  /* ---------- the 1 s tick ---------- */
  tick() {
    if (!Game.state) return;
    this._diveBtn(); this._fryChip(); this._dockCamLabel(); this._tipTick();
    this._moreActive();
  },
  _moreActive() {
    const m = document.querySelector('.menu-btn[data-panel="more"]'); if (!m) return;
    const on = ['more', 'calendar'].includes(UIManager.active) || (this.narrow() && ['save', 'settings'].includes(UIManager.active));
    m.classList.toggle('active', on);
  },
};

/* ==========================================================================
   WIRING
   ========================================================================== */
(() => {
  if (typeof Game === 'undefined' || typeof UIManager === 'undefined' || typeof SaveSystem === 'undefined') return;

  /* ---------- save / load gs.v6u1 (js/day.js pattern) ---------- */
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.v6u1) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.v6u1 = JSON.parse(JSON.stringify(gs.v6u1)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V6-U1 save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const v = data && data.v6u1 && typeof data.v6u1 === 'object' ? data.v6u1 : null;
    const d = origMigrate.call(this, data);
    Game._v6u1Pending = v;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v6u1Pending; this._v6u1Pending = null;
    if (gs) { gs.v6u1 = pend ? JSON.parse(JSON.stringify(pend)) : {}; V6U1.st(gs); }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v6u1Pending = null; return origNew.apply(this, arguments); };

  /* ---------- 1. quest card ---------- */
  if (typeof QuestCard !== 'undefined') {
    const oUpd = QuestCard.update;
    QuestCard.update = function (force) {
      const r = oUpd.call(this, force);
      try { V6U1._qcDecorate(this); } catch (e) { console.warn('V6-U1 quest card', e); }
      return r;
    };
  }

  /* ---------- panels: 更多 · 日历 ---------- */
  V6U1.ensurePanel('more', '更多', 'more');
  V6U1.ensurePanel('calendar', '日历', 'calendar');
  const oRefresh = UIManager.refresh;
  UIManager.refresh = function (id, force) {
    if (id !== 'more' && id !== 'calendar') return oRefresh.call(this, id, force);
    if (!Game.state) return;
    const pc = this._c(id); if (!pc) return;
    pc.innerHTML = id === 'more' ? V6U1.moreHTML() : V6U1.calendarHTML();
    this._updScrollCue?.(pc);
  };
  const oOpen = UIManager.openPanel;
  UIManager.openPanel = function (id) { const r = oOpen.apply(this, arguments); V6U1._moreActive(); return r; };

  /* ---------- settings: 任务卡 + the nav tip ---------- */
  const oSet = UIManager._settings;
  UIManager._settings = function (gs) {
    const r = oSet.apply(this, arguments);
    try {
      const el = this._c('settings'); if (!el) return r;
      const html = `<div class="settings-section v6u1-set"><div class="section-head">${icon('quest', 16)}界面</div><div class="settings-card">
        <div class="settings-row"><span class="settings-row-label">${icon('star', 20)}<span>任务卡<small class="settings-hint">家里左上角的章节任务；隐藏后在下方「任务」里看</small></span></span>${V6U1.qcSegHTML()}</div>
        <div class="settings-row"><span class="settings-row-label">${icon('info', 20)}<span>导航提示<small class="settings-hint">上面是去哪里，下面是背包和功能</small></span></span><button class="btn btn-sm" onclick="UIManager.closePanel();Game.switchScene('home');setTimeout(()=>V6U1.showNavTip(),350)">再看一次</button></div>
      </div></div>`;
      const secs = el.querySelectorAll(':scope > .settings-section');
      if (secs[1]) secs[1].insertAdjacentHTML('afterend', html); else el.insertAdjacentHTML('afterbegin', html);
    } catch (e) { console.warn('V6-U1 settings', e); }
    return r;
  };

  /* ---------- 任务 panel: 日历 + 任务卡 ---------- */
  if (typeof QuestLog !== 'undefined' && QuestLog.html) { // the log rewrites itself every second from QuestLog.html()
    const oQL = QuestLog.html;
    QuestLog.html = function () {
      const h = oQL.apply(this, arguments);
      try { return `<div class="v6u1-ql-bar"><button type="button" class="btn btn-sm v6u1-ql-cal" onclick="V6U1.openCalendar()">${icon('calendar', 16)}日历</button><span class="v6u1-ql-qc"><small>首页任务卡</small>${V6U1.qcSegHTML('sm')}</span></div>` + h; } catch (e) { return h; }
    };
  }

  /* ---------- 5. calendar: env popover, home wall + day card ---------- */
  const oEnv = UIManager._updateEnvStrip;
  UIManager._updateEnvStrip = function () {
    const r = oEnv.apply(this, arguments);
    try {
      const pop = document.getElementById('env-pop');
      if (pop && !pop.classList.contains('hidden') && !pop.querySelector('.v6u1-pop-cal')) pop.insertAdjacentHTML('beforeend', `<button type="button" class="btn btn-sm btn-primary v6u1-pop-cal" onclick="V6U1.openCalendar()">${icon('calendar', 14)}本季日历</button>`);
    } catch (e) { /* */ }
    return r;
  };
  if (typeof HOME_TARGETS !== 'undefined' && !HOME_TARGETS.calendar) HOME_TARGETS.calendar = { x: 380, y: -290, w: 64, h: 40, label: '日历', icon: 'calendar', catX: 412, ly: -300 };
  if (typeof HomeScene !== 'undefined') {
    const HP = HomeScene.prototype;
    const oAct = HP.activate;
    HP.activate = function (k) { if (k === 'calendar') { V6U1.openCalendar(); return; } return oAct.apply(this, arguments); };
    const oHit = HP._hit;
    HP._hit = function (px, py) {
      // the day card (top-left HUD, js/scenes/home.js _drawHUD) opens the calendar too
      const G = this._geo(), phone = G.W < 640, pad = phone ? 10 : 16, w = phone ? 172 : 214, h = phone ? 76 : 88;
      if (px >= pad && px <= pad + w && py >= pad && py <= pad + h) return 'calendar';
      return oHit.apply(this, arguments);
    };
  }

  /* ---------- 4. dive: 图鉴拍照 / 风景照 · 7. 回去钓鱼 ---------- */
  if (typeof DiveScene !== 'undefined') {
    const DP = DiveScene.prototype;
    const oHud = DP._buildHud;
    DP._buildHud = function () {
      const r = oHud.apply(this, arguments);
      try {
        const el = this.hudEl; if (!el) return r;
        const cam = el.querySelector('[data-a="cam"]');
        if (cam) { const s = cam.querySelector('span'); if (s) s.textContent = '图鉴拍照'; cam.setAttribute('aria-label', '图鉴拍照（K）：对准一条鱼拍下来，记进图鉴'); cam.classList.add('v6u1-codexcam'); }
        const boat = el.querySelector('[data-a="boat"]');
        if (boat) { boat.innerHTML = `${icon('fishing', 16)}回去钓鱼`; boat.classList.add('btn-primary', 'v6u1-tofish'); boat.setAttribute('aria-label', '回去钓鱼（回到船上）'); }
        const txt = el.querySelector('.dv-surface-txt');
        if (txt && !txt.querySelector('.v6u1-camhint')) txt.insertAdjacentHTML('beforeend', `<span class="v6u1-camhint">「图鉴拍照」对准一条鱼记进图鉴 ·「风景照」拍下整个画面</span>`);
      } catch (e) { console.warn('V6-U1 dive hud', e); }
      return r;
    };
    const oBoat = DP.toBoat;
    DP.toBoat = function () {
      if (!this._isLive() || this.cat.y > DIVE_SURFACE_Y || Game._p5Busy) return oBoat.apply(this, arguments);
      if (this._v6u1Leaving) return;
      this._v6u1Leaving = true;
      V6U1.splash('回船上钓鱼', () => { this._v6u1Leaving = false; if (Game.scene === 'dive') oBoat.call(this); });
    };
  }
  if (typeof PhotoMode !== 'undefined') {
    const oEnter = PhotoMode.enter;
    PhotoMode.enter = function () {
      const r = oEnter.apply(this, arguments);
      try {
        const h = document.querySelector('#v4d-photo .v4p-hint');
        if (h && this.on) h.innerHTML = Game.scene === 'dive' ? `${icon('camera', 16)}风景照 · 拍下整个画面存进相册（拍鱼进图鉴用「图鉴拍照」）` : `${icon('camera', 16)}拍照模式 · 界面已隐藏，可以继续操作取景`;
      } catch (e) { /* */ }
      return r;
    };
  }

  /* ---------- 6. breed sheet ---------- */
  const oBreed = UIManager._breed;
  UIManager._breed = function (gs, force) {
    const r = oBreed.apply(this, arguments);
    try {
      const el = this._c('breed'); if (!el) return r;
      const br = gs.breedRoom || {};
      const sig = [(br.fry || []).map(f => `${f.type}:${f.fedCount || 0}:${f.v6keep ? 1 : 0}`).join(','), (br.eggs || []).filter(e => !e.hatched).map(e => `${e.hatchAt}:${e.v6keep ? 1 : 0}`).join(','), gs.inventory?.brine_shrimp || 0].join('|');
      const box0 = el.querySelector('#v6u1-fry-box');
      if (box0 && el.dataset.v6sig === sig) return r;
      const at0 = box0 ? box0.nextElementSibling : null;
      if (box0) box0.remove();
      el.querySelectorAll('.brs-box').forEach(b => { if (b.querySelector('.brs-fry-row, .brs-egg-row')) b.remove(); });
      const box = V6U1.fryBoxHTML(gs);
      if (box) el.insertAdjacentHTML('beforeend', box); // V6.1: the pair you're choosing stays on top; eggs and fry go below
      el.dataset.v6sig = sig;
      this._breedTick?.(el);
    } catch (e) { console.warn('V6-U1 breed sheet', e); }
    return r;
  };
  // hatch countdown on egg cards: the sheet's own ticker fills [data-hatch]

  /* ---------- 2. story guide text for the renamed button ---------- */
  GameBus.on('scene', () => { V6U1.hideNavTip(); V6U1._tipAt = 0; setTimeout(() => V6U1.tick(), 30); });
  setInterval(() => { try { V6U1.tick(); } catch (e) { console.warn('V6-U1 tick', e); } }, 1000);
  window.addEventListener('resize', () => V6U1._moreActive());
})();
