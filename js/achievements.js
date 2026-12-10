'use strict';
// AquaWorld — 成就 2.0（V3-H）：图鉴全收集（V4-C 起 80 种）、鱼拓收藏、巨物猎人、节日、远航、好感……以及成就面板
/* ==========================================================================
   ACHIEVEMENTS
   The phase-1 achievements live in GameState.checkAchievements (js/core/state.js) and are stored in
   gs.achievements[id] = { name, date }. V3-H adds more (V3H_ACH) the same way: the check is wrapped,
   so every existing call site (catch, sell, breed…) also unlocks the new ones, and a slow tick catches
   the rest (stories, decor, other modules). Every def has prog(gs) → [cur, max] for the panel.
   Soft checks for modules built in parallel:
     巨物猎人  gs.bosses (any shape: array / counts / per-boss records) + GameBus 'boss:*' events
     节日      gs.events / gs.festivals (+ GameBus 'festival*' events), counted once per game day
   Counters V3-H keeps itself live in gs.stats (already saved and merged by save.js):
     gs.stats.v3night (night catches) · v3sea (offshore / ocean catches) · v3boss · v3fest · v3festDay
   Panel: #panel-ach (built at load, opened from 设置 → 成就 and from the quest log).
   ========================================================================== */
const V3H_ACH_GROUPS = [
  { id: 'codex', name: '图鉴与鱼拓', icon: 'codex' },
  { id: 'sea', name: '大海冒险', icon: 'boat' },
  { id: 'town', name: '小镇朋友', icon: 'heart' },
  { id: 'aqua', name: '水族馆', icon: 'tank' },
  { id: 'base', name: '起步', icon: 'star' },
];
const V3HAch = {
  /* ---------- soft counters ---------- */
  species(gs) { return Object.keys(gs.collection || {}).filter(k => FISH_TYPES[k]).length; },
  total() { return Object.keys(FISH_TYPES).length; },
  prints(gs) { const r = gs.codexRecords; if (!r || typeof r !== 'object') return 0; return Object.values(r).filter(x => x && x.best).length; },
  bosses(gs) {
    let n = 0; const b = gs.bosses;
    if (Array.isArray(b)) n = b.length;
    else if (b && typeof b === 'object') {
      for (const k of ['won', 'wins', 'beaten', 'caught', 'total']) if (Number.isFinite(b[k])) { n = Math.max(n, b[k]); }
      if (b.defeated && typeof b.defeated === 'object') n = Math.max(n, Object.keys(b.defeated).length);
      let m = 0;
      for (const [k, v] of Object.entries(b)) {
        if (['won', 'wins', 'beaten', 'caught', 'total', 'defeated', 'active', 'current', 'seen'].includes(k)) continue;
        if (v && typeof v === 'object' && Number.isFinite(v.n)) m += Math.max(0, v.n); // V3-F shape {n, best, ...}
        else if (v === true || (typeof v === 'number' && v > 0)) m++;
        else if (v && typeof v === 'object' && (v.won || v.wins || v.caught || v.beaten || v.landed || v.count || v.best)) m++;
      }
      n = Math.max(n, m);
    }
    return Math.max(n, gs.stats?.v3boss || 0);
  },
  festivals(gs) {
    let n = gs.stats?.v3fest || 0;
    for (const src of [gs.festivals, gs.events && gs.events.festivals, gs.events && gs.events.joined, gs.events && gs.events.history]) {
      if (Array.isArray(src)) n = Math.max(n, src.length);
      else if (src && typeof src === 'object') n = Math.max(n, Object.keys(src).length);
      else if (Number.isFinite(src)) n = Math.max(n, src);
    }
    return n;
  },
  maxHearts() { try { return Math.max(0, ...Object.keys(NPCS).filter(id => id !== 'stranger').map(id => NPC.hearts(id).lv)); } catch (e) { return 0; } },
  decorKinds(gs) { return Object.keys(DECOR_DEFS).filter(id => (gs.inventory?.[id] || 0) > 0).length; },
  setPlaced(gs, set) { return (gs.tank?.decor || []).filter(d => DECOR_DEFS[d.id]?.set === set).length; },
  ch(n) { const st = Game.state?.story; return !!(st && st['ch' + n] && st['ch' + n].stage === 'done'); },

  /** All achievements shown in the panel. `old: true` = phase-1 defs (state.js awards them). */
  defs() {
    const T = this.total(), c = (cur, max) => [Math.min(cur, max), max];
    return [
      { id: 'first_catch', old: true, group: 'base', name: '初次捕获', desc: '钓到第一条鱼', pearls: 0, prog: gs => c(gs.stats.caught, 1) },
      { id: 'catch_10', old: true, group: 'base', name: '捕捞达人', desc: '累计钓到 10 条鱼', pearls: 1, prog: gs => c(gs.stats.caught, 10) },
      { id: 'first_breed', old: true, group: 'base', name: '繁育初体验', desc: '繁育出第一条鱼', pearls: 1, prog: gs => c(gs.stats.bred, 1) },
      { id: 'rich', old: true, group: 'base', name: '小富即安', desc: '手上有 100 金币', pearls: 0, prog: gs => c(gs.coins, 100) },
      { id: 'tank_full', old: true, group: 'aqua', name: '满缸欢腾', desc: '鱼缸里养着 8 条鱼', pearls: 1, prog: gs => c(gs.tankFish.length, 8) },
      { id: 'collector_5', old: true, group: 'codex', name: '小小收藏家', desc: '图鉴收录 5 种鱼', pearls: 1, prog: gs => c(this.species(gs), 5) },
      { id: 'v3_codex_15', group: 'codex', name: '图鉴新手', desc: '图鉴收录 15 种鱼', pearls: 1, prog: gs => c(this.species(gs), 15) },
      { id: 'v3_codex_30', group: 'codex', name: '半本画册', desc: '图鉴收录 30 种鱼', pearls: 2, prog: gs => c(this.species(gs), 30) },
      { id: 'v3_codex_45', group: 'codex', name: '博物学家', desc: '图鉴收录 45 种鱼', pearls: 3, prog: gs => c(this.species(gs), 45) },
      { id: 'collector_all', old: true, group: 'codex', name: '图鉴完成者', desc: `图鉴收录全部 ${T} 种鱼`, pearls: 5, prog: gs => c(this.species(gs), T) },
      { id: 'v3_codex_all', group: 'codex', name: '博物馆馆长', desc: `${T} 种鱼全收集——外公的图鉴，终于写满了`, pearls: 10, coins: 5000, prog: gs => c(this.species(gs), T) },
      { id: 'v3_print_5', group: 'codex', name: '鱼拓学徒', desc: '拓下 5 种鱼的鱼拓（奖励：家里的鱼拓墙）', pearls: 1, keep: 'gyowall', prog: gs => c(this.prints(gs), 5) },
      { id: 'v3_print_20', group: 'codex', name: '鱼拓收藏家', desc: '拓下 20 种鱼的鱼拓', pearls: 4, prog: gs => c(this.prints(gs), 20) },
      { id: 'legend', old: true, group: 'codex', name: '传说之主', desc: '拥有幻彩鱼', pearls: 3, prog: gs => c(gs.collection[12] ? 1 : 0, 1) },
      { id: 'v3_oarfish', group: 'codex', name: '海龙王', desc: '钓到或拍到皇带鱼', pearls: 3, prog: gs => c(gs.collection[58] ? 1 : 0, 1) },
      { id: 'v3_coelacanth', group: 'codex', name: '活化石', desc: '钓到或拍到腔棘鱼', pearls: 3, prog: gs => c(gs.collection[59] ? 1 : 0, 1) },
      { id: 'v3_whaleshark', group: 'codex', name: '温柔的巨人', desc: '潜水时拍到鲸鲨', pearls: 3, prog: gs => c(gs.collection[60] ? 1 : 0, 1) },
      { id: 'v3_night_10', group: 'sea', name: '夜猫子', desc: '19:00 以后钓到 10 条鱼', pearls: 1, prog: gs => c(gs.stats.v3night || 0, 10) },
      { id: 'v3_sea_10', group: 'sea', name: '远洋水手', desc: '在远洋钓到 10 条鱼', pearls: 2, prog: gs => c(gs.stats.v3sea || 0, 10) },
      { id: 'v3_boss_1', group: 'sea', name: '巨物猎人', desc: '赢下一场巨物战', pearls: 2, prog: gs => c(this.bosses(gs), 1) },
      { id: 'v3_boss_5', group: 'sea', name: '巨物传说', desc: '赢下 5 场巨物战', pearls: 5, prog: gs => c(this.bosses(gs), 5) },
      { id: 'v3_fest_1', group: 'sea', name: '赶集的猫', desc: '参加一次节日活动', pearls: 1, prog: gs => c(this.festivals(gs), 1) },
      { id: 'v3_fest_4', group: 'sea', name: '四季节日达人', desc: '参加 4 次节日活动', pearls: 4, prog: gs => c(this.festivals(gs), 4) },
      { id: 'v3_ch7', group: 'sea', name: '远航者', desc: '完成第七章「外公的航海日志」', pearls: 2, prog: () => c(this.ch(7) ? 1 : 0, 1) },
      { id: 'v3_ch8', group: 'sea', name: '深海之光', desc: '完成第八章，替外公看见那条会发光的大鱼', pearls: 5, prog: () => c(this.ch(8) ? 1 : 0, 1) },
      { id: 'v3_heart5', group: 'town', name: '知心朋友', desc: '和一位居民的好感达到 5 心', pearls: 2, prog: () => c(this.maxHearts(), 5) },
      { id: 'v3_arc_1', group: 'town', name: '倾听者', desc: '听完一位居民的全部心事', pearls: 1, prog: () => c(typeof NpcArcs !== 'undefined' ? NpcArcs.completedCount() : 0, 1) },
      { id: 'v3_arc_all', group: 'town', name: '小镇的家人', desc: '听完每一位居民的心事', pearls: 6, prog: () => c(typeof NpcArcs !== 'undefined' ? NpcArcs.completedCount() : 0, typeof NpcArcs !== 'undefined' ? NpcArcs.ids().length : 5) },
      { id: 'v3_decor_10', group: 'aqua', name: '布置达人', desc: '拥有 10 种不同的装饰', pearls: 2, prog: gs => c(this.decorKinds(gs), 10) },
      { id: 'v3_harbor', group: 'aqua', name: '海港之夜', desc: '在鱼缸里摆满 3 件「海港灯塔」装饰', pearls: 2, prog: gs => c(this.setPlaced(gs, 'harbor'), 3) },
      { id: 'v3_stars5', group: 'aqua', name: '五星水族馆', desc: '水族馆评到 5 星', pearls: 5, prog: gs => c(gs.tank?.stars || 1, 5) },
    ];
  },
  /** Unlock the V3-H achievements whose goal is met; returns the notification labels (like checkAchievements). */
  unlock(gs) {
    const out = [];
    if (!gs || !gs.achievements) return out;
    for (const d of this.defs()) {
      if (d.old || gs.achievements[d.id]) continue;
      let ok = false; try { const [cur, max] = d.prog(gs); ok = cur >= max; } catch (e) { ok = false; }
      if (!ok) continue;
      gs.achievements[d.id] = { name: d.name, date: new Date().toLocaleString('zh-CN'), day: Clock.state?.().day };
      const extra = [];
      if (d.pearls) { gs.pearls = (gs.pearls || 0) + d.pearls; extra.push(`+${d.pearls}🐚`); }
      if (d.coins) { gs.coins += d.coins; extra.push(`+${d.coins}🪙`); }
      if (d.keep && typeof V3H !== 'undefined' && V3H.giveKeep(d.keep, gs)) extra.push(V3H_KEEPSAKES[d.keep].name);
      out.push(d.name + (extra.length ? ` (${extra.join(' ')})` : ''));
      GameBus.emit('achievement', d.id);
    }
    return out;
  },
  /** Slow tick / after story beats: unlock + notify. */
  check() {
    const gs = Game.state; if (!gs || !gs.stats) return;
    const got = this.unlock(gs);
    got.forEach((a, i) => setTimeout(() => Game.notify(`🏆 成就：${a}`, 'achievement'), 300 + i * 450));
    if (got.length) { AudioManager.sfxAchievement?.(); UIManager.updateHUD(); Game._requestAutosave?.(); if (UIManager.active === 'ach') UIManager.refresh('ach'); }
  },
  counts(gs = Game.state) { const D = this.defs(); return { got: D.filter(d => gs?.achievements?.[d.id]).length, all: D.length }; },

  /* ---------- panel ---------- */
  ensurePanel() {
    if (document.getElementById('panel-ach')) return;
    const ref = document.getElementById('panel-quest'); if (!ref) return;
    const el = document.createElement('div');
    el.id = 'panel-ach'; el.className = 'panel hidden';
    el.innerHTML = `<div class="panel-header"><h2 class="panel-title">${icon('trophy', 20)}成就</h2>
      <button class="panel-close" onclick="UIManager.closePanel()" aria-label="关闭">${icon('close', 20)}</button></div><div class="panel-content"></div>`;
    ref.parentElement.insertBefore(el, ref.nextSibling);
  },
  _filter: 'all',
  setFilter(f) { this._filter = f; UIManager.refresh('ach'); },
  html(gs) {
    const D = this.defs(), { got, all } = this.counts(gs);
    const pearls = D.filter(d => gs.achievements[d.id]).reduce((s, d) => s + (d.pearls || 0), 0);
    const f = this._filter;
    const chip = (id, label) => `<button class="v3h-achf${f === id ? ' on' : ''}" onclick="V3HAch.setFilter('${id}')" aria-pressed="${f === id}">${label}</button>`;
    const card = d => {
      const a = gs.achievements[d.id]; let cur = 0, max = 1;
      try { [cur, max] = d.prog(gs); } catch (e) { /* module missing */ }
      const pct = Math.round(Math.min(1, cur / (max || 1)) * 100);
      return `<div class="v3h-ach${a ? ' got' : ''}">
        <span class="v3h-ach-ic">${icon(a ? 'medal' : 'lock', 22)}</span>
        <div class="v3h-ach-b"><b>${_esc(d.name)}</b><small>${_esc(d.desc)}</small>
          ${a ? `<span class="v3h-ach-date">${icon('check', 12)}${_esc(a.date || '')}</span>` : `<span class="v3h-ach-bar"><i style="width:${pct}%"></i></span><span class="v3h-ach-num">${Math.floor(cur)}/${max}</span>`}</div>
        ${d.pearls ? `<span class="v3h-ach-rw">${icon('pearl', 13)}${d.pearls}</span>` : ''}</div>`;
    };
    const list = D.filter(d => f === 'all' || (f === 'got' ? gs.achievements[d.id] : !gs.achievements[d.id]));
    const groups = V3H_ACH_GROUPS.map(g => {
      const items = list.filter(d => d.group === g.id); if (!items.length) return '';
      const gGot = D.filter(d => d.group === g.id && gs.achievements[d.id]).length, gAll = D.filter(d => d.group === g.id).length;
      return `<div class="section-head">${icon(g.icon, 16)}${g.name}<span class="ql-prog">${gGot}/${gAll}</span></div><div class="v3h-ach-grid">${items.map(card).join('')}</div>`;
    }).join('');
    return `<div class="v3h-ach-top"><div class="v3h-ach-big"><b>${got}</b><small>/ ${all} 个成就</small></div>
        <div class="v3h-ach-meter"><i style="width:${Math.round(got / all * 100)}%"></i></div>
        <div class="v3h-ach-sum">${icon('pearl', 14)}成就奖励 ${pearls} 珍珠 · ${icon('codex', 14)}图鉴 ${this.species(gs)}/${this.total()} · ${icon('sparkle', 14)}鱼拓 ${this.prints(gs)}</div>
        <div class="v3h-achfs" role="group" aria-label="筛选">${chip('all', '全部')}${chip('todo', '未完成')}${chip('got', '已获得')}</div></div>
      ${groups || `<div class="ql-foot">这里还空着。</div>`}`;
  },
};

/* ---------- hooks ---------- */
(() => {
  // every existing call site of checkAchievements also unlocks the V3-H ones
  const origCheck = GameState.prototype.checkAchievements;
  GameState.prototype.checkAchievements = function (...a) {
    const out = origCheck.apply(this, a);
    try { out.push(...V3HAch.unlock(this)); } catch (e) { console.warn('v3h achievements', e); }
    return out;
  };
  // counters
  GameBus.on('catch', (fish, info) => {
    const gs = Game.state; if (!gs || !gs.stats || !fish) return;
    try {
      if (typeof V3HStory !== 'undefined' ? V3HStory.night() : (Clock.state().minute >= 1140)) gs.stats.v3night = (gs.stats.v3night || 0) + 1;
      const z = (info && info.zone) || gs.currentZone;
      if (z === 'offshore' || z === 'ocean') gs.stats.v3sea = (gs.stats.v3sea || 0) + 1;
    } catch (e) { /* counters only */ }
  });
  // wins are counted from gs.bosses (V3-F); the event only triggers a re-check
  const boss = () => { setTimeout(() => V3HAch.check(), 800); };
  for (const ev of ['boss:win', 'boss:won', 'boss:caught', 'boss:landed', 'boss:victory']) GameBus.on(ev, boss);
  const fest = () => {
    const gs = Game.state; if (!gs?.stats) return;
    const d = Clock.state().day; if (gs.stats.v3festDay === d) return;
    gs.stats.v3festDay = d; gs.stats.v3fest = (gs.stats.v3fest || 0) + 1; setTimeout(() => V3HAch.check(), 800);
  };
  for (const ev of ['festival', 'festival:join', 'festival:joined', 'festival:done', 'festival:complete', 'event:festival', 'events:festival']) GameBus.on(ev, fest);
  // the panel: built once, rendered through UIManager.refresh('ach')
  V3HAch.ensurePanel();
  const origRefresh = UIManager.refresh;
  UIManager.refresh = function (id, force) {
    if (id !== 'ach') return origRefresh.call(this, id, force);
    const gs = Game.state, pc = this._c('ach'); if (!gs || !pc) return;
    const top = pc.scrollTop;
    pc.innerHTML = V3HAch.html(gs);
    if (!force) pc.scrollTop = top;
    this._updScrollCue?.(pc);
  };
  // 设置 → 成就: a button to the full panel
  const origSettings = UIManager._settings;
  UIManager._settings = function (gs) {
    const r = origSettings.call(this, gs);
    try {
      const head = this._c('settings')?.querySelector('.achievements-list')?.previousElementSibling;
      if (head && !head.querySelector('.v3h-ach-open')) {
        const { got, all } = V3HAch.counts(gs);
        head.insertAdjacentHTML('beforeend', `<button class="btn btn-sm v3h-ach-open" onclick="UIManager.openPanel('ach')">${icon('trophy', 14)}全部成就 ${got}/${all}</button>`);
      }
    } catch (e) { /* settings still work */ }
    return r;
  };
  setInterval(() => { try { if (Game.state && !Game._sleeping) V3HAch.check(); } catch (e) { console.warn('v3h ach tick', e); } }, 4000);
})();
