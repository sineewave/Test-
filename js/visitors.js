'use strict';
// AquaWorld — V4-B 水族馆大厅：展窗、游客小人、点评气泡、展区管理面板、扩建
/* ==========================================================================
   EXPO VIEW — the 'expo' scene (Game.switchScene('expo'); no game.js edit needed: the main canvas
   is hidden for unknown scenes and this overlay lives in #viewport).
     top   : name, 口碑, today's visitors / income, back button
     stage : a canvas corridor — the 主厅 window (the home tank) + one window per exhibit hall, chibi
             visitors (tourists and town residents) who stop at windows and say what they think
     panel : tabs 展区 (hall cards, score breakdown, 管理 / 布景) · 扩建 (halls, gift shop, café, prices)
             · 评展会 (js/fishshow.js renders it)
   Entry points: the 展馆 button added to the tank tool bar, ExpoView.open().
   ========================================================================== */
const VX_KINDS = {
  rabbit:  { fur: '#f4efe8', dark: '#d9cfc4', ear: 'long', inner: '#f6c3cf' },
  cat:     { fur: '#f2b06a', dark: '#d98c44', ear: 'cat', inner: '#f7c6c6' },
  calico:  { fur: '#fbf6ee', dark: '#e0a060', ear: 'cat', inner: '#f7c6c6', patch: '#3a3330' },
  blackcat:{ fur: '#3b3a44', dark: '#2a2932', ear: 'cat', inner: '#c98a9a', eyes: '#ffd35a' },
  otter:   { fur: '#a9805c', dark: '#8a6446', ear: 'round', muzzle: '#e9d6bd' },
  raccoon: { fur: '#9a9aa2', dark: '#6c6c76', ear: 'round', mask: '#3c3c44', muzzle: '#eeeeee' },
  tanuki:  { fur: '#b8875a', dark: '#8a6040', ear: 'round', mask: '#4a3628', muzzle: '#f0e2cc' },
  panda:   { fur: '#f7f7f4', dark: '#dcdcd6', ear: 'roundDark', patchEye: '#2c2c30' },
  penguin: { fur: '#2e3a4c', dark: '#1e2836', ear: 'none', face: '#f6f6f2', beak: '#f2a63a' },
  shiba:   { fur: '#e59a52', dark: '#c27838', ear: 'cat', muzzle: '#fbf1e2', inner: '#f6c9a8' },
  hamster: { fur: '#f2d8a8', dark: '#d8b680', ear: 'tiny', muzzle: '#fff6e6', inner: '#f2b8b8' },
  fox:     { fur: '#ee8a3e', dark: '#c86a28', ear: 'fox', muzzle: '#fff4e6', inner: '#3a2a22' },
  // town residents (rarer; they have their own lines)
  octopus: { fur: '#ff9a8a', dark: '#e0705e', ear: 'none', resident: 'octopus', name: '章鱼店长' },
  turtle:  { fur: '#9cc47e', dark: '#6e9a52', ear: 'none', resident: 'turtle', name: '龟婆婆', shell: '#8a6a3e' },
  captain: { fur: '#9a6a44', dark: '#77502e', ear: 'round', resident: 'captain', name: '铁钩船长', muzzle: '#d9b48c', hat: true },
  doctor:  { fur: '#8f6c52', dark: '#6e503a', ear: 'round', resident: 'otter', name: '海獭博士', muzzle: '#e9d6bd', glasses: true, coat: true },
  shark:   { fur: '#7fa6c8', dark: '#5a82a6', ear: 'fin', resident: 'shark', name: '鲨老板', muzzle: '#eef4f8', suit: true },
  mayor:   { fur: '#f6f0ea', dark: '#ddd0c4', ear: 'long', resident: 'mayor', name: '兔子镇长', inner: '#f6c3cf', sash: true },
};
const VX_TOURIST_KINDS = ['rabbit', 'cat', 'calico', 'blackcat', 'otter', 'raccoon', 'tanuki', 'panda', 'penguin', 'shiba', 'hamster', 'fox'];
const VX_RESIDENT_KINDS = ['octopus', 'turtle', 'captain', 'doctor', 'shark', 'mayor'];
const VX_RESIDENT_LINES = {
  octopus: ['纪念品店要不要从我这儿进货？给你打九折！', '人好多呀，生意兴隆！'],
  turtle: ['鱼养得真精神，老海会高兴的。', '慢慢来，好的水族馆是一点点养出来的。'],
  captain: ['这条鱼……我年轻时在海上见过它的祖宗！', '哈哈，比我的船舱热闹多了！'],
  otter: ['这几个品系的基因组合很有意思！', '展区的分类做得很专业嘛。'],
  shark: ['哼，布置得还行。我的海洋世界也要升级了。', '下次评展会，我可不会输。'],
  mayor: ['本镇的骄傲！', '咳咳，评展会上见！'],
};
const VX_SHIRTS = ['#7fb7e8', '#f2a3b6', '#9fd59a', '#f6cf6a', '#c6a6ea', '#f3a26a', '#8fd3cf', '#e8e2d6'];

const ExpoView = {
  el: null, cv: null, ctx: null, raf: 0, W: 0, H: 0, dpr: 1, t: 0, last: 0,
  sel: -1, tab: 'halls', visitors: [], swim: new Map(), windows: [], cam: { x: 0, v: 0, drag: null, auto: null }, spawnT: 0,
  _rep: null, _repT: 0, _bg: new Map(),

  /* ---------- open / close ---------- */
  open(tab) {
    if (!Game.state || Game._sleeping || Game._p5Busy) return;
    if (Game.scene === 'fishing' || Game.scene === 'dive') { Game.notify('先回家再去水族馆吧', 'info'); return; }
    if (tab) this.tab = tab;
    Game.switchScene('expo');
  },
  close() { if (Game.scene === 'expo') Game.switchScene('tank'); },
  _onScene(s) {
    if (s === 'expo') this._show(); else this._hide();
  },
  _show() {
    this._build();
    this.el.classList.remove('hidden');
    // the 鱼缸 tab stays lit: the aquarium is part of the tank
    document.querySelectorAll('.scene-tab').forEach(t => t.classList.toggle('active', t.dataset.scene === 'tank'));
    try { UIManager._syncTabIndicator?.(); } catch (e) { /* */ }
    try { AudioManager.switchScene('tank'); } catch (e) { /* */ }
    this.visitors = []; this.spawnT = 0.4; this._rep = null;
    this._resize(); this._layout();
    this._focus(this.sel, true);
    this._prepopulate();
    this.renderPanel();
    this.renderHead();
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    const step = now => {
      if (Game.scene !== 'expo' || !this.el || this.el.classList.contains('hidden')) { this.raf = 0; return; }
      this.raf = requestAnimationFrame(step);
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(step);
  },
  _hide() {
    if (!this.el) return;
    this.el.classList.add('hidden');
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.visitors = [];
  },

  /* ---------- DOM ---------- */
  _build() {
    if (this.el && this.el.isConnected) return;
    const vp = document.getElementById('viewport'); if (!vp) return;
    const el = document.createElement('div');
    el.id = 'v4b-expo'; el.className = 'v4b-expo hidden'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '水族馆大厅');
    el.innerHTML = `
      <div class="vx-head">
        <button class="vx-back btn btn-sm" type="button" aria-label="返回鱼缸">${icon('back', 16)}<span>鱼缸</span></button>
        <div class="vx-title"><b></b><small></small></div>
        <div class="vx-stats"></div>
      </div>
      <div class="vx-stage"><canvas class="vx-cv" aria-label="水族馆大厅：展窗和游客"></canvas></div>
      <div class="vx-panel">
        <div class="vx-tabs" role="tablist">
          <button class="vx-tab" data-tab="halls" role="tab">${icon('tank', 16)}展区</button>
          <button class="vx-tab" data-tab="build" role="tab">${icon('plus', 16)}扩建</button>
          <button class="vx-tab" data-tab="show" role="tab">${icon('trophy', 16)}评展会</button>
        </div>
        <div class="vx-body"></div>
      </div>`;
    vp.appendChild(el);
    this.el = el; this.cv = el.querySelector('.vx-cv'); this.ctx = this.cv.getContext('2d');
    el.querySelector('.vx-back').onclick = () => this.close();
    el.querySelectorAll('.vx-tab').forEach(b => { b.onclick = () => { this.tab = b.dataset.tab; this.renderPanel(); }; });
    // canvas: drag to pan, tap a window to select it, tap a visitor to hear them again
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => {
      const p = this._pt(e); this.cam.drag = { x0: p.x, cam0: this.cam.x, moved: false, last: p.x, lt: performance.now() }; this.cam.v = 0; this.cam.auto = null;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    });
    cv.addEventListener('pointermove', e => {
      const d = this.cam.drag; if (!d) return;
      const p = this._pt(e), dx = p.x - d.x0;
      if (Math.abs(dx) > 6) d.moved = true;
      if (d.moved) {
        const now = performance.now(); this.cam.v = (d.last - p.x) / Math.max(0.016, (now - d.lt) / 1000); d.last = p.x; d.lt = now;
        this.cam.x = this._clampCam(d.cam0 - dx);
      }
    });
    const up = e => {
      const d = this.cam.drag; this.cam.drag = null; if (!d) return;
      if (!d.moved) this._tap(this._pt(e)); else if (Math.abs(this.cam.v) < 40) this.cam.v = 0;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { this.cam.drag = null; });
    window.addEventListener('resize', () => { if (Game.scene === 'expo') { this._resize(); this._layout(); } });
  },
  _pt(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; },
  _resize() {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(50, r.width); this.H = Math.max(50, r.height); this.dpr = dpr;
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this._bg.clear();
  },
  report() {
    const now = performance.now();
    if (!this._rep || now - this._repT > 1500) { this._rep = Expo.report(Game.state); this._repT = now; }
    return this._rep;
  },

  renderHead() {
    if (!this.el) return;
    const gs = Game.state, e = Expo.ensure(gs), td = Expo.today(gs), open = Expo.isOpen(gs);
    const st = !open ? (Expo.unlocked(gs) ? '可以开张啦！' : '还在筹备中…') : Expo.hallsOpenNow() ? `营业中 · ${Clock.hhmm(EXPO.OPEN)}–${Clock.hhmm(EXPO.CLOSE)}` : Clock.state().minute < EXPO.OPEN ? '09:00 开门' : '今天已打烊';
    const key = [Expo.displayName(gs), st, Math.round(e.rep), td.visitors, td.credited, open].join('|');
    if (this._headK === key) return; this._headK = key;
    this.el.querySelector('.vx-title b').textContent = Expo.displayName(gs);
    this.el.querySelector('.vx-title small').textContent = st;
    const rep = Math.round(e.rep);
    this.el.querySelector('.vx-stats').innerHTML = open ? `
      <span class="vx-stat vx-rep" title="口碑"><i class="vx-heart">${icon('heart', 15)}</i><b>${rep}</b><span class="vx-repbar"><i style="width:${rep}%"></i></span></span>
      <span class="vx-stat" title="今日游客">${icon('fish', 15)}<b>${td.visitors}</b></span>
      <span class="vx-stat" title="今日收入">${icon('coin', 15)}<b>+${td.credited}</b></span>` : '';
  },

  renderPanel() {
    if (!this.el) return;
    const gs = Game.state, body = this.el.querySelector('.vx-body');
    this.el.querySelectorAll('.vx-tab').forEach(b => { const on = b.dataset.tab === this.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    this.el.classList.toggle('vx-closed', !Expo.isOpen(gs));
    this._rep = null;
    const keepScroll = body.scrollTop;
    if (this.tab === 'show') { if (typeof FishShow !== 'undefined') FishShow.renderTab(body); else body.innerHTML = ''; }
    else if (!Expo.isOpen(gs)) body.innerHTML = this._openHTML(gs);
    else if (this.tab === 'build') body.innerHTML = this._buildHTML(gs);
    else body.innerHTML = this._hallsHTML(gs);
    UIManager._injectIcons?.(body);
    body.scrollTop = keepScroll;
    this._bindPanel(body);
  },
  _openHTML(gs) {
    const req = Expo.requirements(gs), ok = Expo.canOpen(gs);
    return `<div class="vx-open">
      <div class="vx-open-hero">${icon('tank', 30)}<div><b>水族馆开张计划</b><small>把外公的鱼缸变成全镇的公共水族馆：主厅 + 主题展区，游客买票参观、留下点评，口碑越好客人越多。每年秋天还有「年度评展会」。</small></div></div>
      <ul class="vx-req">${req.map(r => `<li class="${r.ok ? 'ok' : ''}">${icon(r.ok ? 'check' : 'lock', 15)}<span>${_esc(r.label)}</span><small>${_esc(r.cur)}</small></li>`).join('')}</ul>
      <button class="btn btn-primary vx-open-btn" data-act="open" ${ok ? '' : 'disabled'}>${icon('sparkle', 16)}开张大吉（${EXPO.OPEN_COST} 金币）</button>
      <div class="vx-note">开张后，小鱼缸的门票收入会并入水族馆。还没开张时，鱼缸每天的门票最多 ${typeof V6N !== 'undefined' ? `${V6N.homeTicketCap(gs)} 金币（星级越高上限越高）` : `${EXPO.PRIVATE_CAP} 金币`}。</div>
    </div>`; // V6-N: the home tank's cap goes by stars
  },
  _gradeChip(g, big) { return `<span class="vx-g g-${g}${big ? ' big' : ''}">${g}</span>`; },
  _hallsHTML(gs) {
    const r = this.report(), e = r.e;
    if (this.sel >= e.halls.length) this.sel = -1;
    const cards = [`<button class="vx-card ${this.sel === -1 ? 'sel' : ''}" data-sel="-1"><span class="vx-cic" style="--c:#f2c46a">${icon('home', 18)}</span><span class="vx-ct"><b>主厅</b><small>家里的鱼缸 · ${r.main} 分</small></span>${this._gradeChip(Expo.grade(r.main))}</button>`];
    r.halls.forEach((x, i) => {
      const T = EXPO_THEMES[x.h.theme];
      cards.push(`<button class="vx-card ${this.sel === i ? 'sel' : ''}" data-sel="${i}"><span class="vx-cic" style="--c:${T ? T.color : '#9aa'}">${icon(T ? T.icon : 'plus', 18)}</span><span class="vx-ct"><b>${T ? T.name : `展厅 ${i + 1}`}</b><small>${T ? `${x.s.n} 条鱼 · ${x.s.total} 分` : '空展厅 · 点「管理」布置'}</small></span>${T && x.s.n ? this._gradeChip(x.s.grade) : ''}</button>`);
    });
    const hc = Expo.nextHallCost(gs);
    if (hc != null) cards.push(`<button class="vx-card buy" data-act="hall"><span class="vx-cic" style="--c:#8fd3cf">${icon('plus', 18)}</span><span class="vx-ct"><b>新展厅</b><small>${icon('coin', 12)}${hc}</small></span></button>`);
    const P = EXPO.PRICES;
    const tools = `<div class="vx-tools">
      <div class="vx-seg" role="group" aria-label="票价">${Object.entries(P).map(([k, p]) => `<button class="${e.price === k ? 'on' : ''}" data-price="${k}">${p.name} ${p.ticket}</button>`).join('')}</div>
      <button class="btn btn-sm vx-auto" data-act="auto">${icon('sparkle', 14)}一键布展</button>
    </div>`;
    return `${tools}<div class="vx-cards">${cards.join('')}</div>${this._detailHTML(gs, r)}
      <div class="vx-forecast">${icon('fish', 14)}预计每天 <b>${r.visitors}</b> 位游客 · 人均消费 <b>${r.perHead}</b> 金币 · 口碑会慢慢靠近 <b>${r.target}</b></div>`;
  },
  _bar(label, v, max, cls = '') {
    const pct = Math.max(0, Math.min(100, v / max * 100));
    return `<div class="vx-bar ${cls}"><span>${label}</span><span class="vx-track"><i style="width:${pct}%"></i></span><b>${Math.round(v)}<small>/${max}</small></b></div>`;
  },
  _detailHTML(gs, r) {
    if (this.sel === -1) {
      const b = Aquarium.beauty(gs), m = Math.round(Aquarium.avgMood(gs)), c = Math.round(gs.tank?.clean ?? 80), st = gs.tank?.stars || 1;
      return `<div class="vx-detail">
        <div class="vx-dh">${this._gradeChip(Expo.grade(r.main), true)}<div><b>主厅 · ${'★'.repeat(st)}</b><small>主厅就是家里的鱼缸。布置、喂鱼、擦玻璃都会让它更好看；主厅分数按 1.5 倍算进客流。</small></div></div>
        ${this._bar('美观度', Math.min(300, b.total), 300)}${this._bar('平均心情', m, 100, m < 40 ? 'warn' : '')}${this._bar('清洁度', c, 100, c < 45 ? 'warn' : '')}
        <div class="vx-acts"><button class="btn btn-sm" data-act="tank">${icon('tank', 14)}去鱼缸照料</button></div>
      </div>`;
    }
    const x = r.halls[this.sel]; if (!x) return '';
    const h = x.h, s = x.s, T = EXPO_THEMES[h.theme];
    const fish = Expo.hallFish(h, gs);
    // V5-G: named fish show their name under the thumbnail
    const thumbs = fish.map(f => `<span class="vx-ft ${Expo.fit(h.theme, f) ? '' : 'bad'}${(f.nick || '').trim() ? ' bl-named' : ''}" title="${_esc(fishDisplayName(f))}">${UIManager._fishThumbOf(f, 72, 58, 'width:34px;height:27px;object-fit:contain;')}${(f.nick || '').trim() ? `<i class="bl-vx-nm">${_esc(f.nick.trim())}</i>` : ''}</span>`).join('')
      + Array.from({ length: Math.max(0, Expo.slots(h) - fish.length) }, () => '<span class="vx-ft empty"></span>').join('');
    const sc = Expo.setCost(h);
    const tip = !T ? '先选一个主题，再挑适合的鱼放进来。' : !s.n ? '展区还空着，点「管理」挑几条鱼吧。' : this._tip(s, T);
    return `<div class="vx-detail">
      <div class="vx-dh">${T && s.n ? this._gradeChip(s.grade, true) : `<span class="vx-g big g-none">?</span>`}<div><b>${T ? T.name : `展厅 ${this.sel + 1}`} <small class="vx-lv">布景 Lv${h.set}</small></b><small>${T ? _esc(T.desc) : '还没有主题'}</small></div></div>
      ${T ? `${this._bar('物种契合', s.fit, 30, s.fit < 18 ? 'warn' : '')}${this._bar('种类多样', s.variety, 20)}${this._bar('珍稀程度', s.rarity, 20)}${this._bar('布景搭配', s.decor, 15)}${this._bar('健康快乐', s.care, 15, s.care < 8 ? 'warn' : '')}` : ''}
      <div class="vx-fishrow">${thumbs}</div>
      <div class="vx-tip">${icon('info', 14)}${_esc(tip)}</div>
      <div class="vx-acts">
        <button class="btn btn-sm btn-primary" data-act="edit">${icon('palette', 14)}管理展区</button>
        ${sc != null ? `<button class="btn btn-sm" data-act="set">${icon('sparkle', 14)}布景 Lv${h.set + 1} · ${sc}</button>` : '<span class="vx-max">布景已满级</span>'}
      </div>
    </div>`;
  },
  _tip(s, T) {
    const gaps = [
      [30 - s.fit, s.misfits.length ? `${s.misfits[0].def.name}不太适合「${T.name}」，换成${T.desc.replace(/^.*?(，|或者)/, '')}更好` : '多放几条本主题的鱼'],
      [20 - s.variety, '再多几种不同的鱼，游客会觉得更丰富'],
      [20 - s.rarity, '稀有鱼和漂亮的基因（荧光、白化、飘纱……）最吸睛'],
      [15 - s.decor, '升级布景，或者摆上同主题的装饰'],
      [15 - s.care, '喂饱鱼、擦干净玻璃，鱼开心了分数就高'],
    ].sort((a, b) => b[0] - a[0]);
    return gaps[0][0] < 2 ? '这个展区已经非常出色了！' : gaps[0][1];
  },
  _buildHTML(gs) {
    const r = this.report(), e = r.e, td = Expo.today(gs);
    const lv = n => `<span class="vx-dots">${Array.from({ length: EXPO.UP_MAX || 3 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`; // V4-I: Lv1–5
    const row = (ic, name, level, desc, cost, act) => `<div class="vx-up">
      <span class="vx-cic" style="--c:#8fd3cf">${icon(ic, 18)}</span>
      <span class="vx-ut"><b>${name} ${level}</b><small>${desc}</small></span>
      ${cost != null ? `<button class="btn btn-sm btn-primary" data-act="${act}" ${gs.coins >= cost ? '' : 'disabled'}>${icon('coin', 13)}${cost}</button>` : '<span class="vx-max">已满级</span>'}
    </div>`;
    const hc = Expo.nextHallCost(gs);
    return `<div class="vx-today">
        <div><small>今日游客</small><b>${td.visitors}</b></div><div><small>门票</small><b>${Math.floor(td.tickets)}</b></div>
        <div><small>纪念品</small><b>${Math.floor(td.shop)}</b></div><div><small>咖啡</small><b>${Math.floor(td.cafe)}</b></div>
      </div>
      ${row('tank', '主题展厅', `${e.halls.length}/${EXPO.MAX_HALLS}`, '每个展厅一个主题，客流按展区分数累加', hc, 'hall')}
      ${row('shop', '纪念品店', lv(e.up.shop), `每位游客多花 ${EXPO.SHOP_SPEND[Math.min(EXPO.UP_MAX, e.up.shop + 1)]} 金币（现在 ${EXPO.SHOP_SPEND[e.up.shop]}）`, Expo.upCost('shop', gs), 'shop')}
      ${row('food', '海景咖啡馆', lv(e.up.cafe), `每位游客多花 ${EXPO.CAFE_SPEND[Math.min(EXPO.UP_MAX, e.up.cafe + 1)]} 金币（现在 ${EXPO.CAFE_SPEND[e.up.cafe]}）`, Expo.upCost('cafe', gs), 'cafe')}
      ${(() => { // V4-I 大厅装修
        const R = Expo.nextReno(gs), cur = Expo.reno(gs);
        if (!R) return row('palette', '大厅装修', `「${cur.name}」`, cur.desc, null, 'reno');
        return row('palette', '大厅装修', `→「${R.name}」`, R.ready ? `${R.desc}（口碑 +${R.rep}）` : `${R.desc} · 建满 ${EXPO.MAX_HALLS} 个展厅后可以装修`, R.ready ? R.cost : null, 'reno').replace('<span class="vx-max">已满级</span>', R.ready ? '' : `<span class="vx-max">${icon('coin', 12)}${R.cost}</span>`);
      })()}
      <div class="vx-note">每个展区的「布景」在「展区」页升级：多 2 个鱼位、1 个装饰位，布景分也更高。<br>票价：实惠口碑涨得快，高档每人多赚但口碑会被拉低。累计接待 ${e.total.visitors} 位游客，收入 ${e.total.coins} 金币。</div>`;
  },
  _bindPanel(body) {
    body.querySelectorAll('[data-sel]').forEach(b => { b.onclick = () => { this.sel = Number(b.dataset.sel); this._focus(this.sel); this.renderPanel(); }; });
    body.querySelectorAll('[data-price]').forEach(b => { b.onclick = () => { Expo.setPrice(b.dataset.price); this.renderPanel(); }; });
    body.querySelectorAll('[data-act]').forEach(b => {
      b.onclick = () => {
        const a = b.dataset.act, gs = Game.state;
        if (a === 'open') { if (Expo.openAquarium(gs)) { this._celebrate(); this.sel = 0; } }
        else if (a === 'hall') { if (Expo.buyHall(gs)) { this.sel = gs.expo.halls.length - 1; this._layout(); this._focus(this.sel); } }
        else if (a === 'shop' || a === 'cafe') Expo.buyUp(a, gs);
        else if (a === 'reno') { if (Expo.buyReno(gs)) this._celebrate(); } // V4-I
        else if (a === 'set') { Expo.buySet(this.sel, gs); this._bg.clear(); }
        else if (a === 'auto') { Expo.autoArrange(gs, { keepThemes: true }); this._bg.clear(); Game.notify('一键布展完成：按主题挑了最合适的鱼和装饰', 'success'); }
        else if (a === 'edit') { this.edit(this.sel); return; }
        else if (a === 'tank') { this.close(); return; }
        this._layout(); this.renderPanel(); this.renderHead();
      };
    });
  },
  _celebrate() {
    this._layout(); this._bg.clear();
    for (let i = 0; i < 5; i++) this._spawn(true);
    this._confetti = 3;
  },

  /* ---------- exhibit editor (modal) ---------- */
  edit(i) {
    const gs = Game.state, h = gs.expo.halls[i]; if (!h) return;
    const draw = () => {
      const card = document.querySelector('#p5-modal .p5-card.v4b-edit');
      const s = Expo.hallScore(h, gs), T = EXPO_THEMES[h.theme];
      const themes = Object.values(EXPO_THEMES).map(t => {
        const taken = gs.expo.halls.some((o, j) => j !== i && o.theme === t.id);
        return `<button class="vx-th ${h.theme === t.id ? 'on' : ''}" data-theme="${t.id}" ${taken ? 'disabled' : ''} style="--c:${t.color}">${icon(t.icon, 16)}<span>${t.name}</span>${taken ? '<small>已有</small>' : ''}</button>`;
      }).join('');
      const fish = (gs.tankFish || []).slice().sort((a, b) => (Expo.fit(h.theme, b) - Expo.fit(h.theme, a)) || (Expo.value(b) - Expo.value(a)));
      const fishHTML = fish.length ? fish.map(f => {
        const fit = Expo.fit(h.theme, f), inH = h.fish.includes(f.id), other = !inH && Expo.hallOf(f.id, gs);
        const mark = !h.theme ? '' : fit >= 1 ? '<i class="fit ok">✓</i>' : fit > 0 ? '<i class="fit half">～</i>' : '<i class="fit no">✕</i>';
        return `<button class="vx-ef ${inH ? 'on' : ''}" data-fish="${f.id}" aria-pressed="${inH}">${UIManager._fishThumbOf(f, 72, 58, 'width:40px;height:32px;object-fit:contain;')}${mark}<span>${_esc(fishDisplayName(f))}</span>${other ? `<small>在${EXPO_THEMES[other.theme]?.name || '别的展区'}</small>` : ''}</button>`;
      }).join('') : '<div class="vx-note">鱼缸里还没有鱼。</div>';
      const free = Expo.freeDecor(gs);
      const decIds = [...new Set([...h.decor, ...Object.keys(free)])].sort((a, b) => (Expo.decorMatch(h.theme, b) - Expo.decorMatch(h.theme, a)) || (DECOR_DEFS[b].beauty - DECOR_DEFS[a].beauty));
      const decHTML = decIds.length ? decIds.map(id => {
        const on = h.decor.includes(id), m = Expo.decorMatch(h.theme, id);
        return `<button class="vx-ed-dec ${on ? 'on' : ''} ${m ? 'match' : ''}" data-decor="${id}">${m ? icon('star', 12) : ''}${_esc(DECOR_DEFS[id].name)}${!on && free[id] > 1 ? `<small>×${free[id]}</small>` : ''}</button>`;
      }).join('') : '<div class="vx-note">没有空闲的装饰（鱼缸里摆着的不能同时放进展区）。去商店买些吧。</div>';
      const html = `
        <h3 class="p5c-title vx-ed-title">${icon('palette', 20)}展区 ${i + 1}${T ? ` · ${T.name}` : ''}</h3>
        <div class="vx-ed-score">${T && s.n ? this._gradeChip(s.grade) : '<span class="vx-g g-none">?</span>'}<b>${s.total}</b><small>分 · 契合 ${Math.round(s.fit)} · 多样 ${Math.round(s.variety)} · 珍稀 ${Math.round(s.rarity)} · 布景 ${Math.round(s.decor)} · 健康 ${Math.round(s.care)}</small></div>
        <div class="vx-ed-sec">主题</div><div class="vx-ed-themes">${themes}</div>
        <div class="vx-ed-sec">展出的鱼 <b>${h.fish.length}/${Expo.slots(h)}</b><small>✓ 适合 · ～ 勉强 · ✕ 不合主题</small></div>
        <div class="vx-ed-fish">${fishHTML}</div>
        <div class="vx-ed-sec">装饰 <b>${h.decor.length}/${Expo.decorSlots(h)}</b><small>${icon('star', 11)} = 和主题搭配</small></div>
        <div class="vx-ed-decs">${decHTML}</div>
        <div class="p5c-actions"><button class="btn btn-primary vx-ed-done">${icon('check', 16)}完成</button></div>`;
      let c = card;
      if (!c) c = UIManager.p5Modal(html, 'v4b-edit', { dismissable: true, onClose: () => { this._bg.clear(); this._layout(); this.renderPanel(); } });
      else { const sc = c.querySelector('.vx-ed-fish')?.scrollTop || 0, cs = c.scrollTop; c.innerHTML = html; UIManager._injectIcons?.(c); const f = c.querySelector('.vx-ed-fish'); if (f) f.scrollTop = sc; c.scrollTop = cs; }
      if (!c) return;
      c.querySelectorAll('[data-theme]').forEach(b => { b.onclick = () => { Expo.setTheme(i, b.dataset.theme, gs); draw(); }; });
      c.querySelectorAll('[data-fish]').forEach(b => { b.onclick = () => { if (!h.theme) { Game.notify('先选一个主题吧', 'info'); return; } Expo.toggleFish(i, Number(b.dataset.fish), gs); draw(); }; });
      c.querySelectorAll('[data-decor]').forEach(b => { b.onclick = () => { Expo.toggleDecor(i, b.dataset.decor, gs); draw(); }; });
      c.querySelector('.vx-ed-done').onclick = () => UIManager.p5CloseModal();
    };
    draw();
  },

  /* ---------- world layout ---------- */
  _layout() {
    const gs = Game.state; if (!gs || !this.W) return;
    const e = Expo.ensure(gs), H = this.H, W = this.W, phone = W < 560;
    // the name plaque hangs on the top edge of each window, so the floor below stays free for speech bubbles
    const floorY = H * 0.74, plaque = Math.max(22, Math.min(30, H * 0.085)), top = plaque * 0.5 + 12;
    const wh = floorY - top - Math.max(14, H * 0.05);
    const gap = Math.max(18, wh * 0.2);
    const list = [{ i: -1, w: wh * (phone ? 1.25 : 1.45) }];
    const n = e.open ? e.halls.length : 2;
    for (let i = 0; i < n; i++) list.push({ i, w: wh * (phone ? 1.0 : 1.12) });
    if (e.open && e.halls.length < EXPO.MAX_HALLS) list.push({ i: 'buy', w: wh * 0.62 });
    let x = gap;
    for (const it of list) { it.x = x; it.y = top; it.h = wh; x += it.w + gap; }
    this.windows = list; this.worldW = x; this.floorY = floorY; this.plaqueH = plaque;
    this.cam.x = this._clampCam(this.cam.x);
  },
  _clampCam(x) { const over = this.worldW - this.W; return over <= 0 ? over / 2 : Math.max(0, Math.min(over, x)); },
  _focus(sel, instant) {
    const w = this.windows.find(o => o.i === sel); if (!w) return;
    const target = this._clampCam(w.x + w.w / 2 - this.W / 2);
    if (instant) this.cam.x = target; else this.cam.auto = target;
  },
  _tap(p) {
    const wx = p.x + this.cam.x;
    // a visitor? → say it again
    for (const v of this.visitors.slice().reverse()) {
      if (Math.abs(wx - v.x) < v.s * 0.5 && p.y > v.y - v.s * 1.3 && p.y < v.y + 4) { this._say(v, true); return; }
    }
    const w = this.windows.find(o => wx >= o.x && wx <= o.x + o.w && p.y >= o.y && p.y <= this.floorY);
    if (!w) return;
    if (w.i === 'buy') { this.tab = 'build'; this.renderPanel(); return; }
    this.sel = w.i; this.tab = 'halls'; this._focus(w.i); this.renderPanel();
  },

  /* ---------- visitors ---------- */
  _spawnRate() {
    const r = this.report();
    if (!Expo.isOpen(Game.state) || !Expo.hallsOpenNow()) return 0;
    const perGameMin = r.visitors / (EXPO.CLOSE - EXPO.OPEN);
    return Math.max(1 / 6, Math.min(1 / 1.4, perGameMin * (Clock.SPEED || 1) * 1.6));
  },
  _maxVisitors() { return this.W < 560 ? 6 : 11; },
  _prepopulate() {
    if (!Expo.isOpen(Game.state) || !Expo.hallsOpenNow()) { if (!Expo.isOpen(Game.state)) this._spawn(true, 'peek'); return; }
    for (let i = 0; i < Math.min(4, this._maxVisitors() - 1); i++) this._spawn(true);
  },
  _spawn(mid, mode) {
    const gs = Game.state, resident = Math.random() < 0.12 || mode === 'peek';
    const kind = resident ? VX_RESIDENT_KINDS[Math.floor(Math.random() * VX_RESIDENT_KINDS.length)] : VX_TOURIST_KINDS[Math.floor(Math.random() * VX_TOURIST_KINDS.length)];
    const dir = Math.random() < 0.5 ? 1 : -1, H = this.H;
    const lane = 0.25 + Math.random() * 0.6, y = this.floorY + (H - this.floorY) * lane;
    const s = H * (0.13 + 0.05 * lane) * (kind === 'hamster' ? 0.82 : kind === 'panda' || kind === 'captain' ? 1.08 : 1);
    const viewL = this.cam.x, viewR = this.cam.x + this.W;
    let x = dir > 0 ? viewL - s : viewR + s;
    if (mid) x = viewL + this.W * (0.1 + Math.random() * 0.8);
    // windows to visit: the visible ones ahead, 1–2 of them
    const wins = this.windows.filter(w => w.i !== 'buy' && (dir > 0 ? w.x + w.w / 2 > x : w.x + w.w / 2 < x));
    const stops = [];
    for (const w of wins.sort(() => Math.random() - 0.5)) { if (stops.length >= (Math.random() < 0.4 ? 2 : 1)) break; stops.push(w); }
    stops.sort((a, b) => dir * ((a.x + a.w / 2) - (b.x + b.w / 2)));
    const v = { kind, K: VX_KINDS[kind], x, y, s, dir, speed: s * (0.42 + Math.random() * 0.2), stops: stops.map(w => ({ w, at: w.x + w.w * (0.25 + Math.random() * 0.5) })),
      state: 'walk', t: 0, ph: Math.random() * 6, shirt: VX_SHIRTS[Math.floor(Math.random() * VX_SHIRTS.length)], bubble: null, emote: null,
      treat: gs.expo?.up?.cafe > 0 && Math.random() < 0.18 * gs.expo.up.cafe ? (Math.random() < 0.5 ? 'cone' : 'cup') : gs.expo?.up?.shop > 0 && Math.random() < 0.15 * gs.expo.up.shop ? 'balloon' : null,
      balloon: ['#ff8a8a', '#8ad0ff', '#ffd35a', '#b9a2ff'][Math.floor(Math.random() * 4)], peek: mode === 'peek' };
    if (v.peek) { v.x = this.windows[1] ? this.windows[1].x + this.windows[1].w * 0.5 : this.W / 2; v.stops = this.windows[1] ? [{ w: this.windows[1], at: v.x }] : []; v.state = 'look'; v.t = -999; }
    this.visitors.push(v);
    return v;
  },
  _say(v, force) {
    const gs = Game.state; if (!gs) return;
    let text, mood = 1;
    if (v.peek) { text = Expo.unlocked(gs) ? '听说要开张了？好期待！' : '这里以后会变成水族馆吗？'; }
    else if (v.K.resident && (force || Math.random() < 0.5)) { const L = VX_RESIDENT_LINES[v.K.resident]; text = L[Math.floor(Math.random() * L.length)]; }
    else {
      const w = v.cur || v.stops[0]?.w; if (!w) return;
      const r = this.report(), x = w.i === -1 ? null : r.halls[w.i];
      const c = Expo.remark(gs, x); text = c.text; mood = c.mood;
    }
    const who = v.K.name || '';
    v.bubble = { text, who, t: 0, life: 3.2 + text.length * 0.05, mood };
    v.emote = { kind: mood > 0 ? 'heart' : mood < 0 ? 'cloud' : 'note', t: 0 };
  },
  _updateVisitors(dt) {
    const rate = this._spawnRate();
    if (rate > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnT = (1 / rate) * (0.6 + Math.random() * 0.8); if (this.visitors.length < this._maxVisitors()) this._spawn(false); }
    }
    for (const v of this.visitors) {
      v.ph += dt * (v.state === 'walk' ? 9 : 1.5);
      if (v.bubble) { v.bubble.t += dt; if (v.bubble.t > v.bubble.life) v.bubble = null; }
      if (v.emote) { v.emote.t += dt; if (v.emote.t > 1.6) v.emote = null; }
      if (v.state === 'walk') {
        v.x += v.dir * v.speed * dt;
        const st = v.stops[0];
        if (st && (v.dir > 0 ? v.x >= st.at : v.x <= st.at)) { v.state = 'look'; v.t = 2.6 + Math.random() * 2.2; v.cur = st.w; setTimeout(() => this._say(v), 300 + Math.random() * 700); }
      } else if (v.state === 'look') {
        if (v.peek) { if (!v.bubble && Math.random() < dt * 0.25) this._say(v); continue; }
        v.t -= dt;
        if (v.t <= 0) { v.stops.shift(); v.state = 'walk'; }
      }
    }
    const L = this.cam.x - 120, R = this.cam.x + this.W + 120;
    this.visitors = this.visitors.filter(v => v.peek ? Expo.isOpen(Game.state) === false : !(v.state === 'walk' && !v.stops.length && (v.x < L || v.x > R)));
  },

  /* ---------- frame ---------- */
  frame(dt) {
    const gs = Game.state; if (!gs || !this.ctx) return;
    this.t += dt;
    const r = this.cv.getBoundingClientRect();
    if (Math.abs(r.width - this.W) > 1 || Math.abs(r.height - this.H) > 1) { this._resize(); this._layout(); }
    // camera inertia / auto focus
    const c = this.cam;
    if (!c.drag) {
      if (c.auto != null) { c.x += (c.auto - c.x) * Math.min(1, dt * 6); if (Math.abs(c.auto - c.x) < 0.5) c.auto = null; }
      else if (Math.abs(c.v) > 1) { c.x = this._clampCam(c.x + c.v * dt); c.v *= Math.pow(0.04, dt); }
    }
    this._updateVisitors(dt);
    if ((this._hT = (this._hT || 0) + dt) > 0.5) { this._hT = 0; this.renderHead(); }
    const g = this.ctx, W = this.W, H = this.H;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._drawHall(g, W, H);
    g.save(); g.translate(-Math.round(c.x), 0);
    const rep = this.report();
    for (const w of this.windows) {
      if (w.x + w.w < c.x - 10 || w.x > c.x + W + 10) continue;
      if (w.i === 'buy') this._drawBuySlot(g, w);
      else this._drawWindow(g, w, rep, dt);
    }
    const vs = this.visitors.slice().sort((a, b) => a.y - b.y);
    for (const v of vs) this._drawVisitor(g, v);
    for (const v of vs) if (v.bubble) this._drawBubble(g, v);
    g.restore();
    const open = Expo.isOpen(gs), lit = open && Expo.hallsOpenNow();
    if (!lit) {
      g.fillStyle = open ? 'rgba(8,16,40,0.38)' : 'rgba(20,18,14,0.22)'; g.fillRect(0, 0, W, H);
      this._sign(g, W / 2, this.floorY * 0.55, open ? (Clock.state().minute < EXPO.OPEN ? '09:00 开门' : '已打烊 · 明早 09:00 见') : (Expo.unlocked(gs) ? '即将开张' : '装修筹备中'));
    }
    if (this._confetti > 0) { this._confetti -= dt; this._drawConfetti(g, W, H); }
  },
  _drawHall(g, W, H) {
    const fy = this.floorY, P = typeof EXPO_RENOS !== 'undefined' ? Expo.reno(Game.state) : null; // V4-I 大厅装修 palette
    const pal = P || { wall: ['#20364a', '#2d4c5e'], trim: '#183040', stripe: 'rgba(255,255,255,0.035)', floor: ['#8a6a4a', '#6a4c34'], seam: 'rgba(40,24,12,0.25)' };
    // V4-I: wall / floor gradients cached per size + palette (they were rebuilt every frame)
    const gk = `${W}|${H}|${fy}|${pal.id || ''}`;
    if (!this._hallG || this._hallG.k !== gk) {
      const wall = g.createLinearGradient(0, 0, 0, fy); wall.addColorStop(0, pal.wall[0]); wall.addColorStop(1, pal.wall[1]);
      const fl = g.createLinearGradient(0, fy, 0, H); fl.addColorStop(0, pal.floor[0]); fl.addColorStop(1, pal.floor[1]);
      this._hallG = { k: gk, wall, fl };
    }
    // wall: warm plaster with a soft wainscot
    g.fillStyle = this._hallG.wall; g.fillRect(0, 0, W, fy);
    g.fillStyle = pal.stripe;
    const off = -(this.cam.x * 0.5) % 46;
    for (let x = off; x < W; x += 46) g.fillRect(x, 0, 2, fy);
    if (P && P.id !== 'plain') this._drawReno(g, W, H, fy, P);
    g.fillStyle = pal.trim; g.fillRect(0, fy - 6, W, 6);
    // floor: wooden boards with perspective
    g.fillStyle = this._hallG.fl; g.fillRect(0, fy, W, H - fy);
    g.strokeStyle = pal.seam; g.lineWidth = 1;
    g.beginPath(); // V4-I: one path for all the seams
    for (let k = 1; k < 4; k++) { const y = fy + (H - fy) * (k / 4) ** 1.3; g.moveTo(0, y); g.lineTo(W, y); }
    const o2 = -(this.cam.x) % 70;
    for (let x = o2; x < W + 70; x += 70) { g.moveTo(x, fy); g.lineTo(x + (x - W / 2) * 0.35, H); }
    g.stroke();
    // window light pooling on the floor
    if (Expo.isOpen(Game.state)) for (const w of this.windows) {
      if (w.i === 'buy') continue;
      const cx = w.x + w.w / 2 - this.cam.x; if (cx < -w.w || cx > W + w.w) continue;
      const T = w.i >= 0 ? EXPO_THEMES[Game.state.expo.halls[w.i]?.theme] : null;
      const col = T ? T.color + '44' : 'rgba(255,220,150,0.25)', pk = `${col}|${w.w}|${fy}`; // V4-I: cached at x = 0, drawn translated
      let gr = (this._pool || (this._pool = new Map())).get(pk);
      if (!gr) { gr = g.createRadialGradient(0, fy + 6, 4, 0, fy + 6, w.w * 0.7); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); if (this._pool.size > 24) this._pool.clear(); this._pool.set(pk, gr); }
      g.save(); g.translate(cx, 0); g.fillStyle = gr; g.fillRect(-w.w, fy, w.w * 2, (H - fy) * 0.8); g.restore();
    }
  },
  /** V4-I 大厅装修: wainscot + wall lamps (暖木长廊), coral arches (珊瑚拱廊), a glass dome with fish going by (海底穹顶). */
  _drawReno(g, W, H, fy, P) {
    const cx = this.cam.x, t = this.t;
    if (P.dome) { // ribs of the glass dome, the sea beyond, a school drifting over
      g.fillStyle = 'rgba(120,200,255,0.07)';
      for (let i = 0; i < 3; i++) { const y = fy * (0.12 + i * 0.1); g.fillRect(0, y, W, 2); }
      g.strokeStyle = 'rgba(190,235,255,0.22)'; g.lineWidth = 3;
      const o = -(cx * 0.3) % 160;
      g.beginPath(); for (let x = o - 160; x < W + 160; x += 160) { g.moveTo(x, fy); g.quadraticCurveTo(x + 80, -fy * 0.2, x + 160, fy); } g.stroke();
      g.fillStyle = 'rgba(200,240,255,0.5)';
      for (let i = 0; i < 9; i++) {
        const x = ((i * 137 + t * (22 + (i % 3) * 6) - cx * 0.2) % (W + 200) + W + 200) % (W + 200) - 100, y = fy * (0.1 + (i % 4) * 0.05) + Math.sin(t * 1.3 + i) * 4;
        g.beginPath(); g.ellipse(x, y, 7, 2.6, 0, 0, Math.PI * 2); g.moveTo(x - 6, y); g.lineTo(x - 11, y - 3); g.lineTo(x - 11, y + 3); g.fill();
      }
    }
    if (P.arches) { // coral arches between the windows
      const o = -(cx * 0.5) % 120;
      g.strokeStyle = P.arches; g.globalAlpha = 0.28; g.lineWidth = 7;
      g.beginPath(); for (let x = o - 120; x < W + 120; x += 120) { g.moveTo(x, fy - 6); g.lineTo(x, fy * 0.42); g.arc(x + 60, fy * 0.42, 60, Math.PI, 0); } g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = P.arches;
      for (let x = o - 120; x < W + 120; x += 120) { g.beginPath(); g.arc(x, fy * 0.42 - 4, 5, 0, Math.PI * 2); g.fill(); }
    }
    if (P.wainscot) { g.fillStyle = P.wainscot; g.globalAlpha = 0.55; g.fillRect(0, fy * 0.78, W, fy * 0.22 - 6); g.globalAlpha = 1; g.fillStyle = 'rgba(255,230,190,0.18)'; g.fillRect(0, fy * 0.78, W, 2); }
    if (P.lamps) { // little wall lamps with a warm halo (no gradients: two translucent discs)
      const o = -(cx * 0.5) % 120 + 60;
      for (let x = o - 120; x < W + 120; x += 120) {
        g.fillStyle = P.lamps; g.globalAlpha = 0.12; g.beginPath(); g.arc(x, fy * 0.3, 22, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 0.9; g.beginPath(); g.arc(x, fy * 0.3, 4, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      }
    }
  },
  /** Static window interior (water, theme props, decor) → cached offscreen canvas. */
  _bgFor(w, theme, set, decor) {
    const key = `${w.i}|${theme}|${set}|${Math.round(w.w)}x${Math.round(w.h)}|${decor.join(',')}|${this.dpr}`;
    let c = this._bg.get(key); if (c) return c;
    c = document.createElement('canvas'); c.width = Math.ceil(w.w * this.dpr); c.height = Math.ceil(w.h * this.dpr);
    const g = c.getContext('2d'); g.scale(this.dpr, this.dpr);
    const W = w.w, H = w.h, T = EXPO_THEMES[theme];
    const water = T ? T.water : ['#3a8a8a', '#155060'];
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, water[0]); gr.addColorStop(1, water[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const sand = H * 0.86;
    const rnd = Genetics2.rng(String(w.i).length * 7 + (theme || 'main').length * 13 + set);
    if (theme === 'polar') {
      g.fillStyle = 'rgba(240,250,255,0.85)'; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= W; x += W / 10) g.lineTo(x, H * (0.06 + rnd() * 0.07)); g.lineTo(W, 0); g.fill();
      g.fillStyle = 'rgba(220,240,255,0.9)';
      for (let i = 0; i < 4; i++) { const x = rnd() * W, ww = W * (0.12 + rnd() * 0.16), hh = H * (0.12 + rnd() * 0.18); g.beginPath(); g.moveTo(x - ww / 2, sand + 4); g.lineTo(x - ww * 0.2, sand - hh); g.lineTo(x + ww * 0.25, sand - hh * 0.7); g.lineTo(x + ww / 2, sand + 4); g.fill(); }
      g.fillStyle = '#e8f4fb';
    } else if (theme === 'deep') {
      g.fillStyle = 'rgba(40,30,60,0.9)';
      for (let i = 0; i < 3; i++) { const x = rnd() * W; g.beginPath(); g.moveTo(x - W * 0.12, sand + 4); g.quadraticCurveTo(x, sand - H * (0.2 + rnd() * 0.2), x + W * 0.14, sand + 4); g.fill(); }
      g.fillStyle = '#2a2638';
    } else if (theme === 'reef') {
      const cols = ['#ff8f7a', '#ffb86b', '#d98aff', '#ff7fae', '#ffd76a'];
      for (let i = 0; i < 7; i++) {
        const x = rnd() * W, hh = H * (0.08 + rnd() * 0.16); g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.85;
        g.beginPath(); g.ellipse(x, sand, W * 0.05 + rnd() * W * 0.04, hh, 0, Math.PI, 0); g.fill();
        g.strokeStyle = cols[(i + 2) % cols.length]; g.lineWidth = 3; g.lineCap = 'round';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, sand); g.lineTo(x + (rnd() - 0.5) * W * 0.12, sand - hh * (1 + rnd() * 0.6)); g.stroke(); }
      }
      g.globalAlpha = 1; g.fillStyle = '#e8d6a8';
    } else if (theme === 'river') {
      g.strokeStyle = 'rgba(110,170,90,0.85)'; g.lineCap = 'round';
      for (let i = 0; i < 14; i++) { const x = rnd() * W, hh = H * (0.25 + rnd() * 0.4); g.lineWidth = 2 + rnd() * 2; g.beginPath(); g.moveTo(x, sand + 2); g.quadraticCurveTo(x + (rnd() - 0.5) * 20, sand - hh / 2, x + (rnd() - 0.5) * 16, sand - hh); g.stroke(); }
      g.fillStyle = '#b8a888';
    } else if (theme === 'ocean') {
      g.fillStyle = 'rgba(255,255,255,0.06)';
      for (let i = 0; i < 5; i++) { const x = rnd() * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + W * 0.1, 0); g.lineTo(x + W * 0.3, H); g.lineTo(x + W * 0.16, H); g.fill(); }
      g.fillStyle = '#c8b88e';
    } else {
      // 主厅: warm tank with sand and plants
      g.strokeStyle = 'rgba(90,160,90,0.8)'; g.lineCap = 'round';
      for (let i = 0; i < 10; i++) { const x = rnd() * W, hh = H * (0.2 + rnd() * 0.3); g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, sand + 2); g.quadraticCurveTo(x + (rnd() - 0.5) * 24, sand - hh / 2, x + (rnd() - 0.5) * 20, sand - hh); g.stroke(); }
      g.fillStyle = '#d8c49a';
    }
    // sand / bed
    g.beginPath(); g.moveTo(0, sand); for (let x = 0; x <= W; x += W / 8) g.lineTo(x, sand + (rnd() - 0.5) * 6); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    // decor (owned pieces lent to this hall)
    const ds = Math.min(0.42, H / 360);
    decor.forEach((id, k) => {
      const x = W * (0.18 + 0.64 * (decor.length > 1 ? k / (decor.length - 1) : 0.5));
      try { Decor.draw(g, { id, flip: k % 2 === 1, ph: k * 0.7 }, x, sand + H * 0.08, ds, 0, 0); } catch (e) { /* */ }
    });
    // 布景 level: spot lights at the top
    for (let k = 0; k < set; k++) {
      const x = W * (0.25 + 0.25 * k), lg = g.createLinearGradient(x, 0, x, H * 0.9);
      lg.addColorStop(0, 'rgba(255,250,220,0.28)'); lg.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = lg; g.beginPath(); g.moveTo(x - 6, 0); g.lineTo(x + 6, 0); g.lineTo(x + W * 0.14, H * 0.9); g.lineTo(x - W * 0.14, H * 0.9); g.fill();
    }
    this._bg.set(key, c);
    if (this._bg.size > 24) this._bg.delete(this._bg.keys().next().value);
    return c;
  },
  _drawWindow(g, w, rep, dt) {
    const gs = Game.state, open = Expo.isOpen(gs);
    const x = w.x, y = w.y, W = w.w, H = w.h;
    let theme = null, set = 0, fish = [], decor = [], label = '主厅', grade = Expo.grade(rep.main), score = rep.main, sel = this.sel === w.i;
    if (w.i === -1) {
      const inHall = new Set((gs.expo?.halls || []).flatMap(h => h.fish));
      fish = (gs.tankFish || []).filter(f => !inHall.has(f.id)).slice(0, 8);
    } else if (open) {
      const xh = rep.halls[w.i]; if (!xh) return;
      theme = xh.h.theme; set = xh.h.set; fish = Expo.hallFish(xh.h, gs); decor = Expo.hallDecor(xh.h, gs).filter(d => d.ok).map(d => d.id);
      label = theme ? EXPO_THEMES[theme].name : `展厅 ${w.i + 1}`; grade = theme && fish.length ? xh.s.grade : null; score = xh.s.total;
    }
    const R = Math.min(14, H * 0.06);
    // frame (by 布景 level)
    const frameCol = ['#5a6a74', '#8a6440', '#b8924a', '#e2bb5a'][set] || '#5a6a74';
    g.save();
    const hiQ = typeof Quality === 'undefined' || Quality.level === '高';
    if (sel && hiQ) { g.shadowColor = 'rgba(255,230,150,0.9)'; g.shadowBlur = 16; }
    else if (sel) { g.fillStyle = 'rgba(255,230,150,0.22)'; g.beginPath(); g.roundRect(x - 13, y - 13, W + 26, H + 26, R + 11); g.fill(); } // V4-I: no shadow blur at 中 / 低
    g.fillStyle = frameCol; g.beginPath(); g.roundRect(x - 7, y - 7, W + 14, H + 14, R + 5); g.fill();
    g.restore();
    g.save(); g.beginPath(); g.roundRect(x, y, W, H, R); g.clip();
    if (!open && w.i >= 0) {
      // boarded up (before opening)
      g.fillStyle = '#4a3e34'; g.fillRect(x, y, W, H);
      g.fillStyle = '#9c7650';
      for (let k = 0; k < 4; k++) { g.save(); g.translate(x + W / 2, y + H * (0.2 + k * 0.2)); g.rotate((k % 2 ? 1 : -1) * 0.12); g.fillRect(-W * 0.6, -H * 0.05, W * 1.2, H * 0.1); g.restore(); }
    } else {
      g.drawImage(this._bgFor(w, theme, set, decor), x, y, W, H);
      // animated bits
      const t = this.t;
      if (theme === 'deep') {
        for (let k = 0; k < 12; k++) { const px = x + ((k * 97 + t * 8 * (k % 3 + 1)) % W), py = y + H * (0.15 + ((k * 53) % 60) / 100); g.fillStyle = `rgba(140,220,255,${0.35 + 0.35 * Math.sin(t * 2 + k)})`; g.beginPath(); g.arc(px, py, 1.4 + (k % 3), 0, Math.PI * 2); g.fill(); }
      }
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let k = 0; k < 5; k++) { const bx = x + W * ((k * 0.21 + 0.1) % 1), by = y + H - ((t * 26 + k * 47) % H); g.beginPath(); g.arc(bx + Math.sin(t * 2 + k) * 3, by, 1.6 + (k % 2), 0, Math.PI * 2); g.fill(); }
      // fish
      this._drawFishIn(g, w, fish, dt);
      // glass shine
      const sk = `${x}|${y}|${W}|${H}`; // V4-I: one gradient per window, not per frame
      let sh = (this._shine || (this._shine = new Map())).get(sk);
      if (!sh) {
        sh = g.createLinearGradient(x, y, x + W, y + H);
        sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(0.35, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,0.05)');
        if (this._shine.size > 24) this._shine.clear();
        this._shine.set(sk, sh);
      }
      g.fillStyle = sh; g.fillRect(x, y, W, H);
      if (open && w.i >= 0 && !fish.length) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y, W, H); this._text(g, theme ? '还没有鱼' : '空展厅', x + W / 2, y + H / 2, 13, 'rgba(255,255,255,0.8)'); }
    }
    g.restore();
    // plaque (straddles the top of the frame)
    const ph = this.plaqueH - 4, py = y - 7 - ph / 2, pw = Math.min(W * 0.92, 40 + label.length * 15 + (grade ? 26 : 0));
    g.fillStyle = 'rgba(14,26,36,0.88)'; g.beginPath(); g.roundRect(x + W / 2 - pw / 2, py, pw, ph, ph / 2); g.fill();
    const T = theme ? EXPO_THEMES[theme] : null;
    g.fillStyle = T ? T.color : '#f2c46a'; g.beginPath(); g.arc(x + W / 2 - pw / 2 + ph / 2 + 2, py + ph / 2, ph * 0.2, 0, Math.PI * 2); g.fill();
    this._text(g, label, x + W / 2 - (grade ? 10 : 0) + 4, py + ph / 2, Math.min(13, ph * 0.5), '#f4efe2');
    if (grade && (open || w.i === -1)) {
      const gc = { S: '#ffd35a', A: '#8fe08a', B: '#7cc4ff', C: '#c8c8c8', D: '#ff9a8a' }[grade];
      const gx = x + W / 2 + pw / 2 - ph / 2 - 2;
      g.fillStyle = gc; g.beginPath(); g.arc(gx, py + ph / 2, ph * 0.36, 0, Math.PI * 2); g.fill();
      this._text(g, grade, gx, py + ph / 2 + 0.5, ph * 0.46, '#1a2430', '800');
      void score;
    }
  },
  _drawBuySlot(g, w) {
    const x = w.x, y = w.y, W = w.w, H = w.h;
    g.save(); g.setLineDash([6, 6]); g.strokeStyle = 'rgba(200,230,240,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x, y, W, H, 12); g.stroke(); g.restore();
    g.fillStyle = 'rgba(200,230,240,0.06)'; g.beginPath(); g.roundRect(x, y, W, H, 12); g.fill();
    this._text(g, '+', x + W / 2, y + H * 0.42, Math.min(40, W * 0.4), 'rgba(220,240,248,0.75)', '300');
    this._text(g, '扩建展厅', x + W / 2, y + H * 0.62, 12, 'rgba(220,240,248,0.75)');
  },
  _drawFishIn(g, w, fish, dt) {
    if (typeof Fish2 === 'undefined' || typeof _f2Model !== 'function') return;
    const x0 = w.x, y0 = w.y, W = w.w, H = w.h;
    for (const f of fish) {
      let s = this.swim.get(f.id);
      if (!s || s.w !== w.i) { s = { w: w.i, x: 0.15 + Math.random() * 0.7, y: 0.2 + Math.random() * 0.5, vx: (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.05), vy: 0, face: 1, turn: 1, ph: Math.random() * 6, t: Math.random() * 3 }; this.swim.set(f.id, s); }
      s.t -= dt;
      if (s.t <= 0) { s.t = 2 + Math.random() * 4; s.vy = (Math.random() - 0.5) * 0.05; if (Math.random() < 0.25) s.vx = -s.vx; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x < 0.1) { s.x = 0.1; s.vx = Math.abs(s.vx); } if (s.x > 0.9) { s.x = 0.9; s.vx = -Math.abs(s.vx); }
      if (s.y < 0.15) { s.y = 0.15; s.vy = Math.abs(s.vy); } if (s.y > 0.72) { s.y = 0.72; s.vy = -Math.abs(s.vy); }
      const want = s.vx >= 0 ? 1 : -1; s.face += (want - s.face) * Math.min(1, dt * 4);
      let face = s.face; if (Math.abs(face) < 0.25) face = face >= 0 ? 0.25 : -0.25;
      s.ph += dt * 4;
      const def = f.def || FISH_TYPES[f.type], bs = f.birthScale || 0.6, grow = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1);
      const len = H * 0.2 * Math.pow((def.size?.w || 80) / 90, 0.6) * grow;
      try {
        const m = _f2Model(f, len / (m0L(f)) * this.dpr);
        const sc = len / (m.L || 80);
        Fish2.draw(g, m, x0 + s.x * W, y0 + s.y * H, { phase: s.ph, time: this.t, facing: face, scale: sc, swim: 0.55, halo: true });
      } catch (e) { /* a fish that cannot be drawn is skipped */ }
    }
    function m0L(f) { return (f.def?.size?.w || 80); }
  },
  _drawVisitor(g, v) {
    const K = v.K, s = v.s, walk = v.state === 'walk';
    const bob = walk ? Math.abs(Math.sin(v.ph)) * s * 0.05 : Math.sin(v.ph) * s * 0.01;
    const face = v.state === 'look' ? 0 : v.dir; // looking at the window = back to us
    g.save(); g.translate(v.x, v.y);
    // shadow
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(0, 0, s * 0.3, s * 0.07, 0, 0, Math.PI * 2); g.fill();
    g.translate(0, -bob);
    const fur = K.fur, dark = K.dark;
    // legs
    if (K.resident === 'octopus') {
      g.fillStyle = dark;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.ellipse(k * s * 0.09, -s * 0.06 + Math.sin(v.ph + k) * s * 0.02, s * 0.05, s * 0.09, 0, 0, Math.PI * 2); g.fill(); }
    } else {
      g.fillStyle = dark;
      const sw = walk ? Math.sin(v.ph) * s * 0.06 : 0;
      g.beginPath(); g.roundRect(-s * 0.13 + sw, -s * 0.16, s * 0.1, s * 0.16, s * 0.04); g.fill();
      g.beginPath(); g.roundRect(s * 0.03 - sw, -s * 0.16, s * 0.1, s * 0.16, s * 0.04); g.fill();
    }
    // tail (cats / foxes / shiba) — behind the body
    if (['cat', 'calico', 'blackcat', 'shiba', 'fox', 'raccoon', 'tanuki'].includes(v.kind)) {
      g.strokeStyle = v.kind === 'fox' ? fur : dark; g.lineWidth = s * (v.kind === 'fox' || v.kind === 'tanuki' ? 0.11 : 0.06); g.lineCap = 'round';
      const tx = (face || 1) * -s * 0.2;
      g.beginPath(); g.moveTo(tx * 0.5, -s * 0.3); g.quadraticCurveTo(tx * 1.4, -s * 0.35, tx * 1.3 + Math.sin(this.t * 3 + v.ph) * s * 0.05, -s * 0.6); g.stroke();
    }
    // turtle shell
    if (K.shell) { g.fillStyle = K.shell; g.beginPath(); g.ellipse(-(face || 0.4) * s * 0.06, -s * 0.38, s * 0.3, s * 0.26, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(60,40,20,0.5)'; g.lineWidth = 1.5; g.stroke(); }
    // body: shirt / coat / suit
    const bodyCol = K.suit ? '#3a4660' : K.coat ? '#f4f6f8' : K.resident === 'octopus' ? fur : K.resident === 'turtle' ? '#c9a6d8' : K.hat ? '#2e4a78' : v.shirt;
    g.fillStyle = bodyCol; g.beginPath(); g.roundRect(-s * 0.2, -s * 0.52, s * 0.4, s * 0.4, s * 0.14); g.fill();
    if (K.sash) { g.strokeStyle = '#e04a5a'; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(-s * 0.18, -s * 0.48); g.lineTo(s * 0.17, -s * 0.16); g.stroke(); }
    if (K.suit) { g.fillStyle = '#f4f6f8'; g.beginPath(); g.moveTo(-s * 0.06, -s * 0.52); g.lineTo(s * 0.06, -s * 0.52); g.lineTo(0, -s * 0.36); g.fill(); g.fillStyle = '#e04a5a'; g.fillRect(-s * 0.015, -s * 0.48, s * 0.03, s * 0.1); }
    if (v.kind === 'penguin') { g.fillStyle = K.face; g.beginPath(); g.ellipse(0, -s * 0.32, s * 0.13, s * 0.17, 0, 0, Math.PI * 2); g.fill(); }
    // arms
    g.fillStyle = K.resident === 'octopus' ? dark : bodyCol === v.shirt ? fur : bodyCol;
    const aw = walk ? Math.sin(v.ph + Math.PI) * s * 0.04 : 0;
    g.beginPath(); g.ellipse(-s * 0.22, -s * 0.36 + aw, s * 0.06, s * 0.11, 0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(s * 0.22, -s * 0.36 - aw, s * 0.06, s * 0.11, -0.2, 0, Math.PI * 2); g.fill();
    // treat
    if (v.treat === 'balloon') {
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(s * 0.24, -s * 0.34); g.lineTo(s * 0.3, -s * 1.15); g.stroke();
      g.fillStyle = v.balloon; g.beginPath(); g.ellipse(s * 0.3 + Math.sin(this.t * 1.6 + v.ph) * s * 0.03, -s * 1.28, s * 0.13, s * 0.16, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(s * 0.26, -s * 1.33, s * 0.035, 0, Math.PI * 2); g.fill();
    } else if (v.treat === 'cone') {
      g.fillStyle = '#e0b070'; g.beginPath(); g.moveTo(s * 0.18, -s * 0.36); g.lineTo(s * 0.3, -s * 0.36); g.lineTo(s * 0.24, -s * 0.2); g.fill();
      g.fillStyle = '#ffc4d6'; g.beginPath(); g.arc(s * 0.24, -s * 0.4, s * 0.07, 0, Math.PI * 2); g.fill();
    } else if (v.treat === 'cup') {
      g.fillStyle = '#f4f0e8'; g.beginPath(); g.roundRect(s * 0.17, -s * 0.44, s * 0.12, s * 0.14, s * 0.02); g.fill();
      g.fillStyle = '#8a5a3a'; g.fillRect(s * 0.17, -s * 0.44, s * 0.12, s * 0.03);
    }
    // head
    const hy = -s * 0.74, hr = s * 0.27;
    const ear = K.ear;
    g.fillStyle = K.ear === 'roundDark' ? '#2c2c30' : fur;
    if (ear === 'long') { for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * hr * 0.42, hy - hr * 1.25, hr * 0.22, hr * 0.62, sx * 0.12, 0, Math.PI * 2); g.fill(); } g.fillStyle = K.inner; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * hr * 0.42, hy - hr * 1.2, hr * 0.1, hr * 0.42, sx * 0.12, 0, Math.PI * 2); g.fill(); } }
    else if (ear === 'cat' || ear === 'fox') { const k = ear === 'fox' ? 1.35 : 1; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * hr * 0.85, hy - hr * 0.35); g.lineTo(sx * hr * 0.62, hy - hr * 1.1 * k); g.lineTo(sx * hr * 0.15, hy - hr * 0.8); g.fill(); } if (K.inner) { g.fillStyle = K.inner; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * hr * 0.72, hy - hr * 0.45); g.lineTo(sx * hr * 0.6, hy - hr * 0.95 * k); g.lineTo(sx * hr * 0.32, hy - hr * 0.75); g.fill(); } } }
    else if (ear === 'round' || ear === 'roundDark') { for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * hr * 0.7, hy - hr * 0.75, hr * 0.28, 0, Math.PI * 2); g.fill(); } }
    else if (ear === 'tiny') { for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * hr * 0.62, hy - hr * 0.8, hr * 0.18, 0, Math.PI * 2); g.fill(); } }
    else if (ear === 'fin') { g.beginPath(); g.moveTo(-hr * 0.2, hy - hr * 0.8); g.lineTo(hr * 0.05, hy - hr * 1.55); g.lineTo(hr * 0.35, hy - hr * 0.75); g.fill(); }
    const hg = g.createRadialGradient(-hr * 0.3, hy - hr * 0.4, hr * 0.1, 0, hy, hr * 1.1);
    hg.addColorStop(0, fur); hg.addColorStop(1, dark);
    g.fillStyle = hg; g.beginPath(); g.ellipse(0, hy, hr, hr * 0.92, 0, 0, Math.PI * 2); g.fill();
    if (K.resident === 'octopus') { g.fillStyle = 'rgba(255,255,255,0.35)'; for (const [px, py] of [[-0.4, -0.5], [0.35, -0.55], [0.5, -0.1]]) { g.beginPath(); g.arc(px * hr, hy + py * hr, hr * 0.09, 0, Math.PI * 2); g.fill(); } }
    if (face !== 0) {
      // face (front / side) — chibi eyes, blush, muzzle
      const fx = face * hr * 0.12;
      if (K.patch) { g.fillStyle = K.patch; g.beginPath(); g.ellipse(-hr * 0.45, hy - hr * 0.35, hr * 0.32, hr * 0.26, 0.4, 0, Math.PI * 2); g.fill(); g.fillStyle = K.dark; g.beginPath(); g.ellipse(hr * 0.5, hy - hr * 0.4, hr * 0.28, hr * 0.22, -0.4, 0, Math.PI * 2); g.fill(); }
      if (v.kind === 'penguin') { g.fillStyle = K.face; g.beginPath(); g.ellipse(fx, hy + hr * 0.12, hr * 0.72, hr * 0.62, 0, 0, Math.PI * 2); g.fill(); }
      if (K.mask) { g.fillStyle = K.mask; g.beginPath(); g.ellipse(fx, hy - hr * 0.05, hr * 0.8, hr * 0.26, 0, 0, Math.PI * 2); g.fill(); }
      if (K.patchEye) { g.fillStyle = K.patchEye; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(fx + sx * hr * 0.36, hy, hr * 0.2, hr * 0.26, sx * -0.5, 0, Math.PI * 2); g.fill(); } }
      if (K.muzzle) { g.fillStyle = K.muzzle; g.beginPath(); g.ellipse(fx, hy + hr * 0.38, hr * 0.38, hr * 0.26, 0, 0, Math.PI * 2); g.fill(); }
      const ey = hy + hr * 0.02;
      for (const sx of [-1, 1]) {
        const ex = fx + sx * hr * 0.36;
        const happy = v.emote && v.emote.kind === 'heart';
        if (happy) { g.strokeStyle = '#1c1c28'; g.lineWidth = Math.max(1.2, hr * 0.09); g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey + hr * 0.06, hr * 0.12, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
        else { g.fillStyle = K.patchEye ? '#f4f4f4' : (K.eyes || '#1c1c28'); g.beginPath(); g.ellipse(ex, ey, hr * 0.11, hr * 0.14, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = K.eyes ? '#1c1c28' : '#fff'; g.beginPath(); g.arc(ex - hr * 0.03, ey - hr * 0.05, hr * 0.04, 0, Math.PI * 2); g.fill(); }
      }
      g.fillStyle = 'rgba(255,140,150,0.45)'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(fx + sx * hr * 0.58, hy + hr * 0.3, hr * 0.13, hr * 0.08, 0, 0, Math.PI * 2); g.fill(); }
      if (K.beak) { g.fillStyle = K.beak; g.beginPath(); g.moveTo(fx - hr * 0.1, hy + hr * 0.25); g.lineTo(fx + hr * 0.1, hy + hr * 0.25); g.lineTo(fx, hy + hr * 0.4); g.fill(); }
      else { g.fillStyle = '#3a2a2a'; g.beginPath(); g.arc(fx, hy + hr * 0.28, hr * 0.05, 0, Math.PI * 2); g.fill(); }
      if (K.glasses) { g.strokeStyle = '#2a2a34'; g.lineWidth = 1.4; for (const sx of [-1, 1]) { g.beginPath(); g.arc(fx + sx * hr * 0.36, ey, hr * 0.2, 0, Math.PI * 2); g.stroke(); } }
    }
    if (K.hat) {
      g.fillStyle = '#f4f4f0'; g.beginPath(); g.ellipse(0, hy - hr * 0.72, hr * 0.85, hr * 0.22, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a3a5a'; g.fillRect(-hr * 0.8, hy - hr * 0.78, hr * 1.6, hr * 0.14);
      g.fillStyle = '#f2c46a'; g.beginPath(); g.arc(0, hy - hr * 0.92, hr * 0.09, 0, Math.PI * 2); g.fill();
    }
    // emote over the head
    if (v.emote) {
      const k = Math.min(1, v.emote.t * 4), ey = hy - hr * 1.6 - v.emote.t * s * 0.18, a = 1 - Math.max(0, v.emote.t - 1.1) / 0.5;
      g.globalAlpha = Math.max(0, a);
      if (v.emote.kind === 'heart') { g.fillStyle = '#ff6f8a'; const r = s * 0.07 * k; g.beginPath(); g.arc(-r * 0.5, ey, r * 0.6, Math.PI, 0); g.arc(r * 0.5, ey, r * 0.6, Math.PI, 0); g.lineTo(0, ey + r * 1.1); g.closePath(); g.fill(); }
      else if (v.emote.kind === 'cloud') { g.fillStyle = '#9aa6b2'; const r = s * 0.06 * k; g.beginPath(); g.arc(-r, ey, r * 0.8, 0, Math.PI * 2); g.arc(0, ey - r * 0.4, r, 0, Math.PI * 2); g.arc(r, ey, r * 0.8, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    }
    g.restore();
  },
  _drawBubble(g, v) {
    const b = v.bubble, fs = this.W < 560 ? 11 : 12.5, maxW = this.W < 560 ? 118 : 170;
    const lines = this._wrap(g, b.text, maxW, fs);
    const lh = fs * 1.3, pad = 7, who = b.who;
    const w = Math.min(maxW, Math.max(...lines.map(l => g.measureText(l).width), who ? g.measureText(who).width * 0.9 : 0)) + pad * 2;
    const h = lines.length * lh + pad * 2 + (who ? fs * 1.05 : 0);
    const a = Math.min(1, b.t * 5, (b.life - b.t) * 3);
    let bx = v.x - w / 2, by = v.y - v.s * 1.22 - h - (v.treat === 'balloon' ? v.s * 0.3 : 0);
    const L = this.cam.x + 4, R = this.cam.x + this.W - 4;
    bx = Math.max(L, Math.min(R - w, bx)); by = Math.max(4, by);
    // keep bubbles from stacking right on top of each other
    for (const o of this._placed || []) if (bx < o.x + o.w && bx + w > o.x && by < o.y + o.h && by + h > o.y) by = Math.max(4, o.y - h - 4);
    (this._placed || (this._placed = [])).push({ x: bx, y: by, w, h });
    g.save(); g.globalAlpha = Math.max(0, a);
    g.fillStyle = b.mood < 0 ? 'rgba(236,240,246,0.97)' : 'rgba(255,253,246,0.97)';
    g.strokeStyle = b.mood > 0 ? 'rgba(255,150,170,0.8)' : b.mood < 0 ? 'rgba(120,140,160,0.7)' : 'rgba(180,170,150,0.7)'; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(bx, by, w, h, 9); g.fill(); g.stroke();
    const tx = Math.max(bx + 10, Math.min(bx + w - 10, v.x));
    g.beginPath(); g.moveTo(tx - 5, by + h - 0.5); g.lineTo(tx, by + h + 7); g.lineTo(tx + 5, by + h - 0.5); g.fill();
    let yy = by + pad + fs * 0.55;
    if (who) { g.font = `700 ${fs * 0.82}px system-ui, sans-serif`; g.fillStyle = '#b06a3a'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(who, bx + pad, yy); yy += fs * 1.05; }
    g.font = `600 ${fs}px system-ui, sans-serif`; g.fillStyle = '#2a3440'; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (const l of lines) { g.fillText(l, bx + pad, yy); yy += lh; }
    g.restore();
  },
  _wrap(g, text, maxW, fs) {
    g.font = `600 ${fs}px system-ui, sans-serif`;
    const out = []; let cur = '';
    for (const ch of text) { if (g.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch; }
    if (cur) out.push(cur);
    if (out.length > 3) { out.length = 3; out[2] = out[2].slice(0, -1) + '…'; }
    return out;
  },
  _text(g, t, x, y, fs, col, weight = '700') { g.font = `${weight} ${fs}px system-ui, sans-serif`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); },
  _sign(g, x, y, text) {
    g.font = '800 14px system-ui, sans-serif'; const w = g.measureText(text).width + 30, h = 30;
    g.strokeStyle = 'rgba(120,90,50,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - w * 0.3, 0); g.lineTo(x - w * 0.3, y - h / 2); g.moveTo(x + w * 0.3, 0); g.lineTo(x + w * 0.3, y - h / 2); g.stroke();
    g.fillStyle = '#f6e7c8'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 8); g.fill();
    g.strokeStyle = '#8a6440'; g.stroke();
    this._text(g, text, x, y + 1, 14, '#5a3a20', '800');
  },
  _drawConfetti(g, W, H) {
    if (!this._cf) this._cf = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: -Math.random() * H, v: 60 + Math.random() * 80, a: Math.random() * 6, h: Math.floor(Math.random() * 360) }));
    for (const p of this._cf) { p.y += p.v / 60; p.a += 0.1; g.save(); g.translate(p.x, p.y % (H + 20)); g.rotate(p.a); g.fillStyle = `hsl(${p.h},85%,65%)`; g.fillRect(-4, -2, 8, 4); g.restore(); }
    if (this._confetti <= 0) this._cf = null;
  },
};

/* ---------- wiring ---------- */
(() => {
  GameBus.on('scene', s => { try { ExpoView._onScene(s); } catch (e) { console.warn('expo view', e); } });
  // a new game / load starts at home without a scene switch: never leave the hall up over it
  const origInit = Game._p5InitState;
  Game._p5InitState = function () { try { ExpoView._hide(); ExpoView.sel = -1; } catch (e) { /* */ } return origInit ? origInit.apply(this, arguments) : undefined; };
  // the per-frame bubble placement list resets every frame
  const origFrame = ExpoView.frame;
  ExpoView.frame = function (dt) { this._placed = []; return origFrame.call(this, dt); };
  // refresh the panel when money / time changes something visible
  GameBus.on('expo:upgrade', () => { if (Game.scene === 'expo') { ExpoView._bg.clear(); ExpoView.renderPanel(); } });
  GameBus.on('day:start', () => { ExpoView._rep = null; });

  // 展馆 button in the tank tool bar (shown once the tank has 3★ or the aquarium can open / is open)
  const btnHTML = () => `<button class="tt-btn tt-expo" data-tool="expo" type="button" onclick="ExpoView.open()" title="水族馆展馆"><span class="tt-ic">${icon('trophy', 22)}</span><span class="tt-l">展馆</span></button>`;
  const sync = () => {
    const bar = document.getElementById('tank-tools'), gs = Game.state; if (!bar || !gs) return;
    let b = bar.querySelector('.tt-expo');
    if (!b) { bar.insertAdjacentHTML('beforeend', btnHTML()); b = bar.querySelector('.tt-expo'); }
    const show = Expo.isOpen(gs) || Expo.unlocked(gs) || (gs.tank?.stars || 1) >= 3;
    b.classList.toggle('hidden', !show);
    b.classList.toggle('vx-new', show && !Expo.isOpen(gs) && Expo.canOpen(gs));
  };
  const origHUD = UIManager.updateHUD;
  UIManager.updateHUD = function (...a) { const r = origHUD.apply(this, a); try { sync(); } catch (e) { /* */ } return r; };
})();
