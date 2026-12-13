'use strict';
// AquaWorld — 任务日志（阶段 9b）：当前章节的目标与进度、已完成章节与日期
/* ==========================================================================
   QUEST LOG (#panel-quest, bottom menu 「任务」)
   QuestLog.info(n) → { n, kicker, title, status: 'active'|'waiting'|'locked'|'done', objective,
                        steps:[{ icon, label, cur, max, done, note, action:{label, fn, disabled} }],
                        tip, who (NPC portrait), doneDay, pages, results, countdown }
   Chapters 1–2 are read from Story / Chapter2, 3 and 6 from js/chapters.js, 5 from js/contest.js.
   Chapter 4 「深蓝」 is drawn from a global `Chapter4` when it exists (after the dive-mode merge):
     Chapter4.questInfo() (same shape as above) — or, failing that, Chapter4.active() / done().
   ========================================================================== */
// Quest icon: a scroll with a check (same grid / stroke rules as js/ui/icons.js).
if (typeof _ICON_BODIES !== 'undefined' && !_ICON_BODIES.quest) {
  _ICON_BODIES.quest = '<path d="M6.5 4.5h10a2 2 0 0 1 2 2v12.5a2 2 0 0 1-2 2h-10" fill="currentColor" fill-opacity=".2"/><path d="M6.5 4.5h10a2 2 0 0 1 2 2v12.5a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z"/><path d="M8.5 9.5h6M8.5 13h3.5"/><path d="M11.5 16.8l1.6 1.6 3.2-3.4"/>';
}

const QL_CH1_STEPS = {
  letter: '读外公的信', door: '出门去镇上看看', dock: '去码头，选「河川」出海', cast: '钓上第一条鱼', catch: '钓上第一条鱼',
  tank: '把鱼放进鱼缸', watch: '去鱼缸看看它游泳',
};

const QuestLog = {
  meta(n) { return (typeof STORY_CHAPTERS !== 'undefined' && STORY_CHAPTERS.find(c => c.n === n)) || { n, title: '' }; },
  kicker(n) { return `${this.meta(n).num || '第' + n + '章'} · ${this.meta(n).title}`; },
  info(n) {
    const gs = Game.state, st = gs?.story || {};
    const base = { n, kicker: this.kicker(n), title: this.meta(n).title };
    if (n === 1) {
      if (st.done) return { ...base, status: 'done', doneDay: st.doneDay, title: '水族馆开张', objective: st.skipped ? '跳过了新手引导。' : '钓到第一条鱼，水族馆正式开张。' };
      return { ...base, status: 'active', who: 'captain', title: '水族馆开张', objective: QL_CH1_STEPS[st.step] || '跟着气泡提示走', tip: '跟着屏幕上的气泡提示走就好。' };
    }
    if (n === 2) {
      const c = st.ch2;
      if (c && c.stage === 'done') return { ...base, status: 'done', doneDay: c.doneDay, title: '第一窝鱼宝宝', objective: '培育出了第一条第 2 代的鱼。' };
      if (c && c.stage === 'invited') return { ...base, status: 'active', who: 'otter', title: '第一窝鱼宝宝', objective: '去海洋研究所找海獭博士。' };
      if (c && c.stage === 'visited') return { ...base, status: 'active', who: 'otter', title: '第一窝鱼宝宝', objective: '繁育出一条第 2 代的鱼，交给海獭博士。',
        steps: [{ icon: 'breed', label: '一公一母放进繁育室', done: !!(gs.breedRoom?.fishA && gs.breedRoom?.fishB) || (gs.stats?.bred || 0) > 0 },
          { icon: 'egg', label: '等它们产卵、孵化', done: (gs.breedRoom?.fry || []).length > 0 || (gs.stats?.bred || 0) > 0 },
          { icon: 'fry', label: '喂大鱼苗（丰年虾 ×5）', done: (gs.stats?.bred || 0) > 0 },
          { icon: 'flask', label: '在研究所提交委托', done: false }], tip: '繁育室里的鱼苗要用丰年虾喂。' };
      return { ...base, status: st.done ? 'waiting' : 'locked', title: '生命的奥秘', objective: st.done ? '明天早上会收到一封信……' : '完成第一章之后开启。' };
    }
    if (n === 3) return Chapter3.info();
    if (n === 4) return this.ch4();
    if (n === 5) return Chapter5.info();
    if (n === 6) return Chapter6.info();
    if (n === 7 && typeof Chapter7 !== 'undefined') return Chapter7.info(); // V3-H (js/chapters78.js)
    if (n === 8 && typeof Chapter8 !== 'undefined') return Chapter8.info();
    return { ...base, status: 'locked' };
  },
  /** Chapter 4 「深蓝」 lives in the dive mode (merged separately). */
  ch4() {
    const base = { n: 4, kicker: this.kicker(4), title: '深蓝', who: 'captain' };
    if (typeof Chapter4 !== 'undefined') {
      try {
        if (typeof Chapter4.questInfo === 'function') { const i = Chapter4.questInfo(); if (i) return { ...base, ...i, n: 4 }; }
        if (typeof Chapter4.done === 'function' && Chapter4.done()) return { ...base, status: 'done', doneDay: Chapter4.s?.doneDay, objective: '潜入了深蓝。' };
        if (typeof Chapter4.active === 'function' && Chapter4.active()) return { ...base, status: 'active', objective: '跟着船长学潜水，寻找外公的日记。' };
      } catch (e) { console.warn('quest log ch4', e); }
      if (typeof Chapter4.ready === 'function' && Chapter4.ready()) return { ...base, status: 'waiting', objective: '小鲸号修好啦！船长说要教你潜水——去码头的海图看看，或者等明天早上他来找你。' };
      return { ...base, status: 'locked', objective: '修好小鲸号之后，船长会教你潜水。' };
    }
    return { ...base, status: 'locked', objective: '修好小鲸号之后，船长会教你潜水。' }; // V5-O: was a 「即将开放」 placeholder
  },
  all() { return (typeof STORY_CHAPTERS !== 'undefined' ? STORY_CHAPTERS.map(c => c.n) : [1, 2, 3, 4, 5, 6]).map(n => this.info(n)); },
  /** After the last chapter: the long goals (full codex — 80 species since V4-C, prints, resident stories). */
  post() {
    const gs = Game.state, st = gs?.story;
    if (!st || !st.post || typeof V3HAch === 'undefined') return null;
    const T = V3HAch.total(), sp = V3HAch.species(gs), pr = V3HAch.prints(gs);
    const arcs = typeof NpcArcs !== 'undefined' ? [NpcArcs.completedCount(), NpcArcs.ids().length] : [0, 0];
    const steps = [
      { icon: 'codex', label: `图鉴 ${T} 种全收集`, cur: sp, max: T, done: sp >= T, note: sp >= T ? '' : '缺的鱼在图鉴里有线索剪影' },
      { icon: 'sparkle', label: '鱼拓收藏', cur: Math.min(pr, 20), max: 20, done: pr >= 20 },
      { icon: 'heart', label: '居民支线', cur: arcs[0], max: arcs[1], done: arcs[1] > 0 && arcs[0] >= arcs[1] },
    ];
    return { n: 9, kicker: '自由探索 · 终章之后', title: sp >= T ? '博物馆馆长' : '把外公的图鉴写满', status: 'post', who: 'otter', steps,
      objective: sp >= T ? `${T} 种鱼全部收集！外公的图鉴，终于写满了。` : `「剩下的海，交给你了。」还差 ${T - sp} 种鱼。`, tip: '缺的鱼在图鉴里都有线索。夜里、节日、远洋、深海……去找找看！' };
  },
  /** The chapter to show on top: the first active one, else the first waiting one. */
  current(list = this.all()) {
    // "all done" only when literally every chapter is done; otherwise surface the next unfinished one
    return list.find(i => i.status === 'active') || list.find(i => i.status === 'waiting') || list.find(i => i.status !== 'done') || null;
  },

  /* ---------- markup ---------- */
  stepsHTML(steps) {
    if (!steps || !steps.length) return '';
    return `<div class="ql-steps">${steps.map(s => {
      const pct = s.max ? Math.round(Math.min(1, (s.cur || 0) / s.max) * 100) : 0;
      const act = s.action && !s.done ? `<button class="btn btn-sm btn-primary ql-act" onclick="${s.action.fn}" ${s.action.disabled ? 'disabled' : ''}>${_esc(s.action.label)}</button>` : '';
      return `<div class="ql-step${s.done ? ' done' : ''}">
        <span class="ql-sic">${s.done ? icon('check', 16) : icon(s.icon || 'star', 16)}</span>
        <div class="ql-sbody"><div class="ql-slbl">${_esc(s.label)}${s.max ? `<span class="ql-snum">${s.cur || 0}/${s.max}</span>` : ''}</div>
          ${s.max ? `<div class="ql-sbar"><i style="width:${pct}%"></i></div>` : ''}
          ${s.note ? `<div class="ql-snote">${_esc(s.note)}</div>` : ''}</div>${act}</div>`;
    }).join('')}</div>`;
  },
  html() {
    const gs = Game.state, list = this.all(), cur = this.current(list);
    const actives = list.filter(i => i.status === 'active');
    const curCard = i => {
      const who = i.who && Portraits.BG[i.who] ? i.who : null;
      const pages = i.pages && i.pages.length ? `<details class="ql-pages"><summary>${icon('codex', 16)}外公的日记残页 ×${i.pages.length}</summary>${i.pages.map(p => `<p><b>「${_esc(p.title)}」</b>${_esc(p.body)}</p>`).join('')}</details>` : '';
      const res = i.results && i.results.length ? `<div class="ql-results">${i.results.map(r => `<span class="${r.win ? 'win' : ''}">${Clock.dateLabel(r.day)} · ${r.win ? '胜' : '负'} ${r.you.total}:${r.rival.total}</span>`).join('')}</div>` : '';
      return `<div class="ql-cur ql-${i.status}">
        <div class="ql-kick">${icon('star', 14)}${_esc(i.kicker)}${i.status === 'waiting' ? '<span class="ql-tag">即将开始</span>' : ''}</div>
        <div class="ql-title">${_esc(i.title)}</div>
        ${i.countdown ? `<div class="ql-count">${icon('time', 16)}${_esc(i.countdown)}</div>` : ''}
        <div class="ql-obj"><span class="ql-next">下一步</span>${_esc(i.objective || '')}</div>
        ${this.stepsHTML(i.steps)}${res}${pages}
        ${i.tip && who ? `<div class="ql-tip"><span class="ql-tface" style="background:${Portraits.BG[who]}">${Portraits.svg(who, { size: 40, mood: 'happy' })}</span><span>${_esc(i.tip)}</span></div>` : ''}
      </div>`;
    };
    const post = this.post();
    const top = actives.length ? actives.slice().reverse().map(curCard).join('') : cur ? curCard(cur) : post ? curCard(post) : `<div class="ql-cur ql-free"><div class="ql-title">自由探索</div><div class="ql-obj">所有章节都完成了！去研究所接「传说委托」，或者把水族馆升到五星吧。</div></div>`;
    const rows = list.map(i => {
      const st = i.status, date = st === 'done' && i.doneDay ? Clock.dateLabel(i.doneDay) : '';
      const mark = st === 'done' ? icon('check', 16) : st === 'active' ? icon('star', 16) : st === 'waiting' ? icon('time', 16) : icon('lock', 16);
      return `<div class="ql-row ql-${st}"><span class="ql-rmark">${mark}</span><span class="ql-rname"><small>${_esc(this.meta(i.n).num || '')}</small>${_esc(this.meta(i.n).title)}</span>
        <span class="ql-rstate">${st === 'done' ? `完成 · ${date}` : st === 'active' ? '进行中' : st === 'waiting' ? '即将开始' : '未开启'}</span></div>`;
    }).join('');
    const doneN = list.filter(i => i.status === 'done').length;
    return `<div class="ql-wrap">${top}
      <div class="section-head">${icon('codex', 16)}章节 <span class="ql-prog">${doneN}/${list.length}</span></div>
      <div class="ql-list">${rows}</div>
      ${typeof NpcArcs !== 'undefined' ? NpcArcs.overviewHTML() : ''}
      ${typeof V3HAch !== 'undefined' ? `<div class="v3h-ql-links"><button class="btn btn-sm" onclick="UIManager.openPanel('ach')">${icon('trophy', 16)}成就 ${V3HAch.counts().got}/${V3HAch.counts().all}</button></div>` : ''}
      <div class="ql-foot">${icon('time', 14)}今天是 ${Clock.longDateLabel()}</div></div>`;
  },
};

/* ---------- the panel (UIManager.refresh('quest') → _questLog) ---------- */
Object.assign(UIManager, {
  _questLog(gs) {
    const el = this._c('quest'); if (!el || !gs) return;
    el.innerHTML = QuestLog.html();
    this._injectIcons?.(el);
  },
});
// keep the open log fresh while numbers change (coins paid, scores, days)
setInterval(() => {
  if (UIManager.active !== 'quest' || !Game.state) return;
  const el = UIManager._c('quest'); if (!el) return;
  const h = QuestLog.html(); if (h === el._qlLast) return;
  el._qlLast = h;
  const top = el.scrollTop, open = !!el.querySelector('.ql-pages')?.open;
  el.innerHTML = h; el.scrollTop = top;
  if (open) { const d = el.querySelector('.ql-pages'); if (d) d.open = true; }
}, 1000);
