'use strict';
// AquaWorld — 一天的界面（阶段 5）：日结算卡、睡觉确认、淡入淡出、坐船过场、外公的信、HUD 补充
/* ==========================================================================
   PHASE 5 UI — added to UIManager (Object.assign) plus a few runtime wraps of
   existing UIManager methods (env strip, stamina bar, settings). Loaded after ui.js.
   Markup lives in index.html: #p5-modal, #p5-travel, #sleep-overlay, #energy-btn, #home-btn.
   ========================================================================== */
const P5_GRANDPA_LETTER = name => `
  <p class="lt-salute">亲爱的${_esc(name)}：</p>
  <p>见字如面。</p>
  <p>等你读到这封信的时候，外公大概已经坐上去远方的船了。别难过——我只是去找一条找了大半辈子、还没找到的鱼。</p>
  <p>这间小屋，还有隔壁的水族馆，从今天起就交给你啦。缸里那两条老伙计认得人，记得常去看看它们。</p>
  <p>码头的<b>铁钩船长</b>是我的老朋友，嗓门大、心肠软。去找他吧，他会教你钓鱼。钓到的第一条鱼，就放进咱们的鱼缸里——水族馆就算正式开张了。</p>
  <p>大海很大，慢慢来。累了就回家睡一觉，明天的潮水还会再来。</p>
  <p class="lt-sign">爱你的外公</p>
  <p class="lt-ps">P.S. 床头柜里有我的日记。等你准备好了，再一页一页地读。</p>`;
const P5_DIARY = [
  { title: '关于钓鱼', need: gs => gs.story && gs.story.letterRead,
    body: '浮漂轻轻点两下，那是鱼在试探；猛地一沉，才是真的咬钩。别急，钓鱼的人，最要紧的是耐心。' },
  { title: '关于鱼缸', need: gs => gs.story && gs.story.done,
    body: '每条鱼都有自己的脾气。多喂它们几次，它们就会游到玻璃边来看你。水族馆不是关鱼的地方，是给它们一个家。' },
  // V7-W dialogue: more of grandpa's pages (same need(gs) unlocks; the dive / bloodline pages splice in before 「关于那条鱼」)
  { title: '关于天气', need: gs => ((gs.clock && gs.clock.day) || 1) >= 3, lock: '在海边住满 3 天',
    body: '雾天最好，稀罕的鱼都趁着雾出来；暴风雨也不错，就是浪大。大晴天鱼胆子小，只配钓些寻常鱼练手。下雨天别窝在家里——河川和红树林的淡水鱼最爱雨，咬口又多又快。' },
  { title: '关于下竿', need: gs => ((gs.stats && gs.stats.caught) || 0) >= 10, lock: '累计钓到 10 条鱼',
    body: '水里游过的鱼，不全是摆设。往它旁边抛一竿，它多半会转过头来咬——越常见的鱼，越容易上当。想钓稀罕的，就把力气蓄满往远处抛：远处水深，大家伙都在下面。' },
  { title: '关于夜里', need: gs => ((gs.clock && gs.clock.day) || 1) >= 7, lock: '在海边住满 7 天',
    body: '七点一过，鲶鱼、鳗鲡、带鱼这些夜猫子就醒了，咬口比白天好。可夜里出海特别费力气，过了半夜才睡，第二天也缓不过来。凌晨两点前一定回家——铁钩背我回去过两回，到现在还在笑我。' },
  { title: '关于喂鱼', need: gs => !!(gs.story && gs.story.done) && ((gs.clock && gs.clock.day) || 1) >= 5, lock: '在海边住满 5 天',
    body: '鱼吃饱了就会游开，那时候再撒，鱼粮只会沉到沙上发馊，把水弄脏。少撒，多看。常摸摸它们，胆小的鱼也会慢慢不怕你，到后来，它会跟着你的手指游。' },
  { title: '关于鱼汛', need: gs => ((gs.clock && gs.clock.day) || 1) >= 10, lock: '在海边住满 10 天',
    body: '有些日子，某片海的某一种鱼会成群地来，咬口能翻好几倍，渔民管这叫鱼汛。睡前看一眼明天的天气，顺便看看明天有没有鱼汛，第二天就知道该往哪儿去。只有大黄鱼汛那几天，别的鱼汛都得让路。' },
  { title: '关于那条鱼', need: () => false, lock: '第六章解锁', body: '' },
  // V7-W dialogue: pages that open with the story
  { title: '关于小鲸号', need: gs => !!(gs.story && gs.story.ch3 && gs.story.ch3.stage === 'done'), lock: '修好小鲸号后解锁',
    body: '小鲸号的蓝，是我照着清早的海调的。远航的时候，看见海鸟扎堆，底下准是追小鱼的金枪鱼；海上漂着木头和海藻，底下常躲着鬼头刀。把假饵拖过去，别犹豫。' },
  { title: '关于港湾', need: gs => !!(gs.harbor && gs.harbor.intro), lock: '去过猫邻港湾后解锁',
    body: '港湾的老浪又在吹牛了吧？他说的鱼，要除以三才算数。不过他的玉米哨是真的，我也有一只。每到周六港湾有集市，小帆那孩子收鱼给的价钱比平时好——别告诉老浪是我说的。' },
  { title: '关于节日', need: gs => !!(gs.events && Array.isArray(gs.events.joined) && gs.events.joined.length), lock: '参加一次节日后解锁',
    body: '一年四个节日，我一个都没落下过：春天第八到十天樱花钓鱼赛，比鱼的长短；夏天第十四到十六天夏日祭，捞金鱼的纸网别乱晃；秋天第六到九天大黄鱼汛；冬天第十到十三天冰钓节，船长会送大家去冰川。' },
  { title: '关于老座头鲸', need: gs => !!(gs.skills && gs.skills.bubble && gs.skills.bubble.unlocked), lock: '学会泡泡网后解锁',
    body: '开放海洋里住着一位戴眼镜的老座头鲸。第一次见她是个雾天，她绕着小鲸号唱了好久。我也给她唱了一首，她好像不太喜欢。泡泡要贴着海底吹，这是她教我的。' },
  { title: '关于老对手', need: gs => !!(gs.story && gs.story.ch7 && gs.story.ch7.named), lock: '第七章解锁',
    body: '老墨又在我右舷下竿了。三十年了，他还是不肯说一句「早」。可每次起风，他的船总比我晚走一步——我知道，他是在等我先回港。' },
];

Object.assign(UIManager, {
  /* ---------- generic modal ---------- */
  p5Modal(html, cls = '', opts = {}) {
    const m = document.getElementById('p5-modal'); if (!m) return null;
    const card = m.querySelector('.p5-card');
    card.className = 'p5-card ' + cls;
    card.innerHTML = html;
    this._injectIcons(card);
    m.classList.remove('hidden'); m.classList.remove('closing');
    m.onclick = e => { if (e.target === m && opts.dismissable) this.p5CloseModal(); };
    this._p5OnClose = opts.onClose || null;
    requestAnimationFrame(() => m.classList.add('show'));
    return card;
  },
  p5CloseModal(silent) {
    const m = document.getElementById('p5-modal'); if (!m || m.classList.contains('hidden')) return;
    m.classList.remove('show'); m.classList.add('hidden');
    const cb = this._p5OnClose; this._p5OnClose = null;
    if (!silent && cb) cb();
  },
  p5Confirm({ title, body, ok = '确定', cancel = '取消', icon: ic = 'info', onOk }) {
    const card = this.p5Modal(`
      <div class="p5c-ic">${icon(ic, 28)}</div>
      <h3 class="p5c-title">${title}</h3>
      <div class="p5c-body">${body}</div>
      <div class="p5c-actions"><button class="btn" data-a="no">${cancel}</button><button class="btn btn-primary" data-a="ok">${ok}</button></div>`, 'p5-confirm', { dismissable: true });
    if (!card) return;
    card.querySelector('[data-a=no]').onclick = () => this.p5CloseModal();
    card.querySelector('[data-a=ok]').onclick = () => { this.p5CloseModal(true); onOk && onOk(); };
    setTimeout(() => card.querySelector('[data-a=ok]')?.focus(), 50);
  },

  /* ---------- fade to night / morning ---------- */
  p5Fade(on, { text = '', sub = '', ms = 900, hold = 0 } = {}, cb) {
    const ov = document.getElementById('sleep-overlay'); if (!ov) { cb && cb(); return; }
    const t = ov.querySelector('.sleep-text'), s = ov.querySelector('.sleep-sub');
    if (on) {
      if (t) t.innerHTML = text ? `${icon('sleep', 30)}<span>${_esc(text)}</span>` : '';
      if (s) s.textContent = sub || '';
      ov.classList.remove('hidden'); ov.style.transition = 'none'; ov.style.opacity = '0';
      void ov.offsetWidth;
      ov.style.transition = `opacity ${ms}ms ease`; ov.style.opacity = '1';
      setTimeout(() => cb && cb(), ms + hold);
    } else {
      if (t) t.innerHTML = ''; if (s) s.textContent = '';
      ov.style.transition = `opacity ${ms}ms ease`; ov.style.opacity = '0';
      setTimeout(() => { ov.classList.add('hidden'); cb && cb(); }, ms);
    }
  },

  /* ---------- boat travel ---------- */
  p5Travel(show, text = '', minutes = 30, light) {
    const el = document.getElementById('p5-travel'); if (!el) return;
    clearInterval(this._p5TravelT);
    if (!show) { el.classList.remove('show'); setTimeout(() => { if (!el.classList.contains('show')) el.classList.add('hidden'); }, 400); return; }
    el.classList.toggle('light', !!light);
    el.innerHTML = `<div class="p5t-sea"><div class="p5t-boat">${icon('boat', light ? 22 : 40)}</div><div class="p5t-waves"></div></div>
      <div class="p5t-txt"><b>${_esc(text)}</b><span class="p5t-clock">${icon('time', 14)}<span id="p5t-time">${Clock.hhmm()}</span> · +${minutes} 分钟</span></div>`;
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    this._p5TravelT = setInterval(() => { const tt = document.getElementById('p5t-time'); if (tt) tt.textContent = Clock.hhmm(); }, 100);
  },

  /* ---------- grandpa's letters & diary ---------- */
  openLetters(opts = {}) {
    const gs = Game.state; if (!gs) return;
    const name = gs.player?.name || '团子';
    if (opts.naming) {
      const card = this.p5Modal(`
        <div class="lt-paper lt-naming">
          <canvas class="lt-cat" width="160" height="160"></canvas>
          <h3 class="lt-q">这只小猫，叫什么名字呢？</h3>
          <div class="lt-coats" role="radiogroup" aria-label="选一个毛色">${(typeof Cat !== 'undefined' ? Cat.COAT_IDS : []).map(id => `<button type="button" class="lt-coat" role="radio" data-coat="${id}" aria-checked="false"><canvas width="56" height="56"></canvas><span>${Cat.COATS[id].name}</span></button>`).join('')}</div>
          <input class="lt-name" type="text" maxlength="8" value="${_esc(name)}" aria-label="猫咪的名字">
          <button class="btn btn-primary lt-go">就叫这个名字</button>
        </div>`, 'p5-letter');
      const cv = card.querySelector('.lt-cat'), cx = cv.getContext('2d');
      // V4-R: pick 团子's coat (纯白 default) — stored in gs.player.coat, changeable later in the wardrobe
      if (!gs.player.coat || !Cat.COATS[gs.player.coat]) gs.player.coat = 'white';
      const coats = [...card.querySelectorAll('.lt-coat')];
      const paintCoats = () => coats.forEach(b => {
        const on = b.dataset.coat === gs.player.coat; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
        const c = b.querySelector('canvas'), x = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
        if (c.width !== 56 * dpr) { c.width = c.height = 56 * dpr; } x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, 56, 56);
        Cat.portrait(x, 28, 30, 42, { t: 1.3, coat: b.dataset.coat, mood: on ? 'happy' : 'neutral', lantern: false });
      });
      coats.forEach(b => b.onclick = () => { gs.player.coat = b.dataset.coat; AudioManager.sfxButton?.(); paintCoats(); GameBus.emit('cat:coat', gs.player.coat); });
      paintCoats();
      const draw = () => { if (!cv.isConnected) return; const dpr = devicePixelRatio || 1; if (cv.width !== 160 * dpr) { cv.width = 160 * dpr; cv.height = 160 * dpr; } cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, 160, 160); Cat.draw(cx, 80, 150, { pose: 'idle', scale: 2.05, t: performance.now() / 1000, facing: 1, coat: gs.player.coat, lantern: false }); requestAnimationFrame(draw); };
      draw();
      const inp = card.querySelector('.lt-name'), go = () => {
        const v = inp.value.trim().slice(0, 8); gs.player.name = v || '团子';
        GameBus.emit('player:named', gs.player.name);
        this.openLetters({ ...opts, naming: false });
      };
      card.querySelector('.lt-go').onclick = go;
      inp.onkeydown = e => { if (e.key === 'Enter') go(); };
      setTimeout(() => { inp.focus(); inp.select(); }, 80);
      return;
    }
    const tab = opts.tab || 'letter';
    const diary = P5_DIARY.map((d, i) => d.need(gs)
      ? `<article class="lt-entry"><h4>日记 · 第${i + 1}页　${d.title}</h4><p>${d.body}</p></article>`
      : `<article class="lt-entry locked">${icon('lock', 16)}<span>日记 · 第${i + 1}页　${d.lock || '继续冒险来解锁'}</span></article>`).join('');
    const card = this.p5Modal(`
      <div class="lt-tabs"><button class="lt-tab ${tab === 'letter' ? 'on' : ''}" data-t="letter">外公的信</button><button class="lt-tab ${tab === 'diary' ? 'on' : ''}" data-t="diary">外公的日记</button></div>
      <div class="lt-paper">${tab === 'letter' ? P5_GRANDPA_LETTER(name) : `<div class="lt-diary">${diary}</div>`}</div>
      <div class="p5c-actions"><button class="btn btn-primary lt-close">${tab === 'letter' && opts.first ? '收好信，出发！' : '收起来'}</button></div>`,
      'p5-letter', { dismissable: !opts.first, onClose: opts.onClose });
    card.querySelectorAll('.lt-tab').forEach(b => b.onclick = () => this.openLetters({ ...opts, tab: b.dataset.t }));
    card.querySelector('.lt-close').onclick = () => this.p5CloseModal();
    if (tab === 'letter' && gs.story && !gs.story.letterRead) { gs.story.letterRead = true; }
  },

  /* ---------- 日结算 ---------- */
  showDaySummary(sum, onDone) {
    const sc = SEASON_CONFIG[Clock.seasonOf(sum.day)];
    const byType = {};
    for (const c of sum.catches) (byType[c.type] = byType[c.type] || { n: 0, rarity: c.rarity }).n++;
    const chips = Object.entries(byType).sort((a, b) => b[1].n - a[1].n).slice(0, 8)
      .map(([t, v]) => `<span class="ds-fish r-${v.rarity}">${_esc(FISH_TYPES[t]?.name || '?')}${v.n > 1 ? ` ×${v.n}` : ''}</span>`).join('');
    const codex = sum.newCodex.map(t => `<span class="ds-fish r-${FISH_TYPES[t]?.rarity || 'common'}">${_esc(FISH_TYPES[t]?.name || '?')}</span>`).join('');
    const wk = sum.tomorrowWeather, wt = WEATHER_TYPES[wk] || WEATHER_TYPES.sunny;
    const tSeason = SEASON_CONFIG[Clock.seasonOf(sum.tomorrowDay)];
    const row = (ic, k, v, extra = '') => `<div class="ds-row"><span class="ds-ic">${icon(ic, 18)}</span><span class="ds-k">${k}</span><span class="ds-v">${v}</span>${extra}</div>`;
    const card = this.p5Modal(`
      <div class="ds-sky" aria-hidden="true"><canvas class="ds-cat" width="220" height="110"></canvas></div>
      <div class="ds-head">
        <div class="ds-kicker" style="color:${sc.color}">${Clock.longDateLabel(sum.day)}</div>
        <h3 class="ds-title">${sum.kind === 'passout' ? '漫长的一天' : '日结算'}</h3>
      </div>
      <div class="ds-body">
        ${row('fishing', '今日渔获', sum.catches.length ? `${sum.catches.length} 条` : '一条也没有', chips ? `<div class="ds-chips">${chips}</div>` : '')}
        ${row('coin', '金币', `<span class="ds-plus">+${sum.coinsEarned}</span> <span class="ds-minus">−${sum.coinsSpent}</span>`)}
        ${sum.coinLoss ? row('warning', '船长的船费', `<span class="ds-minus">−${sum.coinLoss}</span>`) : ''}
        ${row('codex', '新图鉴', sum.newCodex.length ? `${sum.newCodex.length} 种` : '—', codex ? `<div class="ds-chips">${codex}</div>` : '')}
        ${this._p7AquaRows(sum, row)}
        ${row('egg', '繁育室', `产卵 ${sum.eggsLaid} · 孵化 ${sum.eggsHatched}`, (sum.nightEggs || sum.nightHatched) ? `<div class="ds-note">夜里：${sum.nightEggs ? `新卵 ${sum.nightEggs} 枚` : ''}${sum.nightEggs && sum.nightHatched ? ' · ' : ''}${sum.nightHatched ? `${sum.nightHatched} 条鱼苗孵化` : ''}</div>` : '')}
        ${sum.exercised ? row('stamina', '锻炼', '完成 ✓') : ''}
      </div>
      <div class="ds-tomorrow">
        <div class="ds-tm-l"><small>明天</small><b>${tSeason.name} ${Clock.dayOfSeason(sum.tomorrowDay)}日 · 周${Clock.weekdayOf(sum.tomorrowDay)}</b></div>
        <div class="ds-tm-w">${iconFor(wk, 22)}<span>${wt.name}</span></div>
        <div class="ds-tm-s">${icon('stamina', 16)}${sum.wakeStamina}/${sum.maxStamina}</div>
      </div>
      <div class="ds-quote"><canvas class="ds-face" width="44" height="44"></canvas><p>${_esc(this._p5CatLine(sum))}</p></div>
      <div class="p5c-actions"><button class="btn btn-primary ds-go">${icon('sunrise', 18)}迎接新的一天</button></div>`, 'p5-summary', { onClose: onDone });
    if (!card) { onDone && onDone(); return; }
    // little sleeping cat on the night sky + a face for the quote
    const dpr = devicePixelRatio || 1;
    const cv = card.querySelector('.ds-cat'), fc = card.querySelector('.ds-face');
    cv.width = 220 * dpr; cv.height = 110 * dpr; fc.width = 44 * dpr; fc.height = 44 * dpr;
    const loop = () => {
      if (!cv.isConnected) return;
      const t = performance.now() / 1000, c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, 220, 110);
      c.fillStyle = 'rgba(255,240,210,0.16)'; c.beginPath(); c.ellipse(110, 100, 70, 9, 0, 0, Math.PI * 2); c.fill();
      Cat.draw(c, 104, 100, { pose: 'sleep', t, scale: 1.55, light: 0.8, tint: 'rgba(60,50,120,0.12)' });
      const f = fc.getContext('2d'); f.setTransform(dpr, 0, 0, dpr, 0, 0); f.clearRect(0, 0, 44, 44);
      Cat.portrait(f, 22, 24, 34, { t, mood: sum.kind === 'passout' ? 'sad' : sum.catches.length ? 'happy' : 'neutral' });
      requestAnimationFrame(loop);
    };
    loop();
    card.querySelector('.ds-go').onclick = () => this.p5CloseModal();
  },
  /** Phase 7: 门票收入 (visitors, tickets, comments) and a star level-up line. */
  _p7AquaRows(sum, row) {
    const a = sum.aqua; if (!a) return '';
    const stars = n => `<span class="ds-stars" aria-label="${n} 星">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
    const quotes = (a.comments || []).map(c => `<div class="ds-quote-v"><p>“${_esc(c.text)}”</p><small>— ${_esc(c.who)}</small></div>`).join('');
    let h = row('tank', '门票收入', a.visitors ? `${a.visitors} 位访客 · <span class="ds-plus">+${a.tickets}</span>` : '<span class="ds-dim">今天没有开门营业</span>', quotes ? `<div class="ds-quotes">${quotes}</div>` : '');
    if (a.stars > a.starsBefore) h += row('star', '水族馆星级', `${stars(a.stars)} 升级！`, `<div class="ds-note ds-up">鱼缸容量 +${a.capUp}（现在最多 ${a.cap} 条）· 门票涨到 ${AQ.TICKET[a.stars - 1]} 金币</div>`);
    else if (a.stars < a.starsBefore) h += row('star', '水族馆星级', `${stars(a.stars)} <span class="ds-minus">降了一星</span>`, '<div class="ds-note">多喂喂鱼、擦擦玻璃，口碑会回来的</div>');
    else h += row('star', '水族馆星级', `${stars(a.stars)}`, a.next ? `<div class="ds-note">口碑 ${a.avg} / 升星需要 ${a.next}</div>` : '');
    return h;
  },
  _p5CatLine(s) {
    const n = s.catches.length, rare = s.catches.some(c => c.rarity === 'rare' || c.rarity === 'legendary');
    if (s.kind === 'passout') return '呜…下次一定早点回家。船长的背好宽好暖和…';
    if (s.aqua && s.aqua.stars > s.aqua.starsBefore) return `水族馆升到 ${s.aqua.stars} 星啦！外公的店，终于又热闹起来了。`;
    if (rare) return '今天钓到了不得了的家伙！外公要是看到，一定会摸摸我的头。';
    if (s.newCodex.length) return `图鉴上又多了 ${s.newCodex.length} 种新朋友，明天也要去见见新的鱼！`;
    if (n >= 6) return '今天收获满满，胡子都翘起来啦！睡个好觉～';
    if (n > 0) return '小小的收获也是收获。听着海浪声，眼皮好重…';
    if (s.exercised) return '虽然没钓鱼，但跑了步，身体暖暖的。晚安～';
    if (s.aqua && s.aqua.visitors > 0) return `今天水族馆来了 ${s.aqua.visitors} 位客人，大家都在看我们的鱼呢。`;
    return '今天什么也没钓到也没关系，海风很舒服呀。明天再加油！';
  },
});

/* ---------- wraps of existing UIManager methods ---------- */
(() => {
  // Env strip: add the date chip and a forecast line in the popover.
  const origEnv = UIManager._updateEnvStrip;
  UIManager._updateEnvStrip = function (...a) {
    const r = origEnv.apply(this, a);
    if (!Game.state || !Game.state.clock) return r;
    const de = document.getElementById('env-day'), lbl = Clock.dateLabel();
    if (de && de._k !== lbl) { de._k = lbl; de.innerHTML = `${icon('time', 16)}<span class="env-label env-day-txt">${lbl}</span>`; }
    const pop = document.getElementById('env-pop');
    if (pop && !pop.classList.contains('hidden') && !pop.querySelector('.env-pop-day')) {
      const wx = Clock.state().wx || {};
      pop.insertAdjacentHTML('afterbegin', `<div class="env-pop-row env-pop-day"><span class="env-pop-ic">${icon('time', 18)}</span><span class="env-pop-k">日期</span><span class="env-pop-v">${Clock.longDateLabel()}</span></div>`);
      pop.insertAdjacentHTML('beforeend', `<div class="env-pop-note">${iconFor(wx.tomorrow || 'sunny', 14)}今天${Clock.todayForecastText()} · 明天${WEATHER_TYPES[wx.tomorrow]?.name || '晴天'}</div>`);
    }
    return r;
  };
  // Stamina: percentages of maxStamina; energy-bar button only when you own one.
  UIManager._updateStaminaBar = function (gs) {
    if (!gs) return;
    const mx = gs.maxStamina || 100, st = Math.round(gs.stamina ?? mx), pct = Math.round(st / mx * 100);
    const bar = document.getElementById('stamina-fill'), txt = document.getElementById('stamina-txt');
    if (bar) { bar.style.width = pct + '%'; bar.style.background = pct > 60 ? 'linear-gradient(90deg,var(--kelp-500),var(--kelp-300))' : pct > 25 ? 'linear-gradient(90deg,var(--apricot-300),var(--sun-200))' : 'linear-gradient(90deg,var(--coral-400),var(--apricot-300))'; }
    if (txt) txt.textContent = `${st}/${mx}`;
    const eb = document.getElementById('energy-btn'), n = gs.inventory?.energy_bar || 0;
    if (eb) { eb.classList.toggle('hidden', n <= 0); const c = eb.querySelector('.eb-n'); if (c) c.textContent = `×${n}`; }
    const nap = document.getElementById('nap-btn'); if (nap) nap.classList.toggle('used', !!gs.napUsedThisTrip);
    const hb = document.getElementById('home-btn'); if (hb) hb.classList.toggle('sleep-btn-glow', getCurrentTimeOfDay() === 'night' || pct <= 25);
    const hs = document.getElementById('hud-stamina');
    if (hs) { hs.querySelector('.hs-fill').style.width = pct + '%'; hs.querySelector('.hs-txt').textContent = st; hs.title = `体力 ${st}/${mx}`; hs.classList.toggle('low', pct <= 25); }
  };
  // Settings: 跳过新手引导
  const origSettings = UIManager._settings;
  UIManager._settings = function (gs) {
    const r = origSettings.call(this, gs);
    const el = this._c('settings'); if (!el || !gs) return r;
    const st = gs.story || {}, active = !st.done;
    el.insertAdjacentHTML('afterbegin', `<div class="settings-section"><div class="section-head">${icon('star', 16)}剧情</div><div class="settings-card">
      <div class="settings-row"><span class="settings-row-label">${icon('codex', 20)}<span>外公的信<small class="settings-hint">随时重读外公的信和日记</small></span></span><button class="btn btn-sm" onclick="UIManager.closePanel();UIManager.openLetters()">打开</button></div>
      <div class="settings-row"><span class="settings-row-label">${icon('flat', 20)}<span>跳过新手引导<small class="settings-hint">${active ? '直接自由游玩（不会获得第一章奖励）' : '新手引导已完成'}</small></span></span><button class="btn btn-sm" ${active ? '' : 'disabled'} onclick="Story.skip();UIManager.refresh('settings')">${active ? '跳过' : '已完成'}</button></div>
    </div></div>`);
    return r;
  };
})();
