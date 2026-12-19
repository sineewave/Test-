'use strict';
// AquaWorld — V7-G：剧情关卡（海域要「剧情 + 探索分」才开，拖钓要先修好小鲸号）· 探索分重新配平 · 金币/珍珠/探索分一览
/* ==========================================================================
   V7-G STORY GATES
   Player report: photographing every new species on dives raised 探索分 so fast that every sea zone but
   the deep (and 远洋拖钓) opened by score alone while chapter 3 (repair 小鲸号) was still running.
   1. Zone gates (V7G_GATES): a zone beyond 河川 needs the story step that introduces it AND its score:
        浅海滩涂 · 红树林      第三章 修好小鲸号 (chapter 3's own reward; no score route any more)
        开放海洋 · 热带 · 极地  第三章 done + FISHING_ZONES.unlockScore
        深海                   第四章 done + unlockScore (第八章 opens it on its own, as before)
        远洋渔场 (trolling)    第三章 done + 开放海洋 open — never score alone
      Chapter beats that push a zone directly (ch3 → coastal/mangrove, ch7 supplies → ocean/offshore,
      ch8 → deep) keep working. Game._addScore's zone loop asks V7G.ready() (// V7-G hook in js/game.js);
      V7G.sweep() opens score-ready zones when the story step lands later (GameBus 'story:chapter', chart).
      Existing saves keep every zone they already have: nothing here ever removes from unlockedZones.
   2. 探索分 rebalance (V7G.SCORE): first-ever dive photo 25 → 8, repeat photo per dive 5 → 2, a first-catch
      bonus (+10 per species, gs.v7g.caught) so a first catch beats a first photo, and a species caught before
      pays half its rarity score (common 5 → 3) — catching volume alone no longer races past the score gates.
   3. Wallet: tap the coin (or pearl) chip in the top bar → 金币 · 珍珠 · 探索分 · 图鉴 popover; the same
      stat row tops the 更多 panel. 探索分 opens the 解锁指南.
   Lock wording for the chart, the guide rows and the next-goal chip comes from V7G.lockShort / lockText.
   ========================================================================== */
const V7G_SCORE = { photoFirst: 8, photoRepeat: 2, catchFirst: 10, repeatCatch: 0.5 };
const V7G_STORY = {
  ch3: { label: '修好小鲸号（第三章）', short: '修好小鲸号', ok: () => typeof Chapter3 !== 'undefined' && Chapter3.done() },
  ch4: { label: '完成第四章「深蓝」', short: '完成第四章', ok: () => typeof Chapter4 === 'undefined' || Chapter4.done() },
};
const V7G_GATES = {
  coastal: { story: 'ch3' },
  mangrove: { story: 'ch3' },
  ocean: { story: 'ch3', score: true },
  tropical: { story: 'ch3', score: true },
  polar: { story: 'ch3', score: true },
  deep: { story: 'ch4', score: true },
  offshore: { story: 'ch3', zone: 'ocean' },
};

const V7G = {
  SCORE: V7G_SCORE,
  GATES: V7G_GATES,
  zone(id) { return (typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(z => z.id === id)) || null; },
  zname(id) { return this.zone(id)?.name || id; },
  /** The parts a zone still needs: [{ k: 'story'|'score'|'zone', label, short, ok, cur?, need? }]. */
  parts(id, gs = Game.state) {
    const z = this.zone(id), g = V7G_GATES[id], out = [];
    if (!z || !gs) return out;
    const score = Math.floor(gs.score || 0);
    if (!g) { if (z.unlockScore > 0) out.push({ k: 'score', label: `探索分 ${z.unlockScore}`, short: `探索分 ${z.unlockScore}`, ok: score >= z.unlockScore, cur: score, need: z.unlockScore }); return out; }
    if (g.story) { const S = V7G_STORY[g.story]; let ok = false; try { ok = !!S.ok(gs); } catch (e) { ok = false; } out.push({ k: 'story', label: S.label, short: S.short, ok }); }
    if (g.zone) out.push({ k: 'zone', label: `解锁「${this.zname(g.zone)}」`, short: this.zname(g.zone), ok: (gs.unlockedZones || []).includes(g.zone) });
    if (g.score && z.unlockScore > 0) out.push({ k: 'score', label: `探索分 ${z.unlockScore}`, short: `探索分 ${z.unlockScore}`, ok: score >= z.unlockScore, cur: score, need: z.unlockScore });
    return out;
  },
  /** Every condition met (the zone may open now). */
  ready(id, gs = Game.state) { return this.parts(id, gs).every(p => p.ok); },
  storyOk(id, gs = Game.state) { return this.parts(id, gs).filter(p => p.k === 'story').every(p => p.ok); },
  /** Sea-chart ribbon: what is still missing, short. */
  lockShort(id, gs = Game.state) {
    const miss = this.parts(id, gs).filter(p => !p.ok);
    if (!miss.length) return '即将开放';
    if (miss.length === 1 && miss[0].k === 'score') return `探索分 ${miss[0].need} 解锁`;
    return `需要：${miss.map(p => p.short).join('+')}`;
  },
  /** Tap on a locked zone / guide line: every condition, ✓ on the ones already met, the score so far. */
  lockText(id, gs = Game.state) {
    const P = this.parts(id, gs), sc = P.find(p => p.k === 'score' && !p.ok);
    const hint = P.some(p => p.k === 'story' && !p.ok && V7G_GATES[id]?.story === 'ch3') ? this.ch3Hint() : '';
    return `需要：${P.map(p => p.ok ? `${p.label} ✓` : p.label).join(' + ').replace(/） \+ /g, '）+ ')}${sc ? `（现在 ${sc.cur}）` : ''}${hint ? ` · ${hint}` : ''}`;
  },
  lockedTap(id) { const gs = Game.state; if (gs) Game.notify(`${this.zname(id)} ${this.lockText(id, gs)}`, 'warning'); },
  /** Where chapter 3 stands, in a few words. */
  ch3Hint() {
    if (typeof Chapter3 === 'undefined') return '';
    const g = Chapter3.stage();
    if (g === 'invited') return '船长在码头等你';
    if (g === 'repair') return `修船材料 ${Chapter3.partsDone()}/3`;
    if (g === 'ready') return '回码头找船长下水';
    if (g === 'none') { const dl = Chapter3.daysLeft(); return dl == null ? '先完成前面的剧情，船长会来找你' : dl > 0 ? `船长 ${dl} 天后来找你` : '船长明天来找你'; }
    return '';
  },
  /** The next sea zone to aim for (not offshore): story-ready ones first, then by score. */
  nextZone(gs = Game.state) {
    if (!gs || typeof FISHING_ZONES === 'undefined') return null;
    const L = FISHING_ZONES.filter(z => z.id !== 'offshore' && !z.locked && !(gs.unlockedZones || []).includes(z.id));
    L.sort((a, b) => (this.storyOk(b.id, gs) - this.storyOk(a.id, gs)) || a.unlockScore - b.unlockScore);
    return L[0] || null;
  },
  /** Open every zone whose story step and score are both in (only ever adds). */
  sweep(gs = Game.state, quiet) {
    if (!gs || !Array.isArray(gs.unlockedZones) || typeof FISHING_ZONES === 'undefined') return [];
    const fresh = [];
    for (const z of FISHING_ZONES) {
      if (z.locked || z.id === 'offshore' || gs.unlockedZones.includes(z.id) || !V7G_GATES[z.id] || !this.ready(z.id, gs)) continue;
      gs.unlockedZones.push(z.id); fresh.push(z.name);
      if (!quiet) Game.notify(`🌊 解锁新区域：${z.name}！`, 'achievement');
    }
    try { if (typeof Trolling !== 'undefined' && Trolling.checkUnlock(gs, quiet)) fresh.push(this.zname('offshore')); } catch (e) { /* trolling optional */ }
    if (fresh.length && !quiet) { try { AudioManager.sfxAchievement?.(); UIManager.updateCityUI?.(); } catch (e) { /* */ } }
    return fresh;
  },

  /* ---------- 探索分 rebalance ---------- */
  st(gs = Game.state) {
    if (!gs) return { caught: {} };
    const v = gs.v7g && typeof gs.v7g === 'object' ? gs.v7g : (gs.v7g = {});
    if (!v.caught || typeof v.caught !== 'object') v.caught = {};
    return v;
  },
  /** Photo score for one shot: first photo ever of a species, else once per species per dive. */
  photoScore(firstEver) { return firstEver ? V7G_SCORE.photoFirst : V7G_SCORE.photoRepeat; },
  onCatch(fish) {
    const gs = Game.state; if (!gs || !fish || fish.type == null) return 0;
    const v = this.st(gs), k = String(fish.type);
    if (v.caught[k]) return 0;
    v.caught[k] = 1;
    if (V7G_SCORE.catchFirst > 0) Game._addScore(V7G_SCORE.catchFirst);
    return V7G_SCORE.catchFirst;
  },

  /* ---------- wallet: coins · pearls · 探索分 · codex ---------- */
  stats(gs = Game.state) {
    const score = Math.floor(gs.score || 0), lv = getExplorationLevel(score), nx = getNextLevel(score);
    const codex = Object.keys(gs.collection || {}).filter(k => FISH_TYPES[k]).length, all = Object.keys(FISH_TYPES).length;
    return { coins: Math.floor(gs.coins || 0), pearls: gs.pearls || 0, score, lv, nx, codex, all };
  },
  statRowHTML(gs = Game.state) {
    const s = this.stats(gs);
    const cell = (ic, k, v, sub, fn) => `<${fn ? `button type="button" onclick="${fn}"` : 'div'} class="v7g-stat${fn ? ' v7g-stat-btn' : ''}"><span class="v7g-stat-ic">${icon(ic, 18)}</span><span class="v7g-stat-t"><small>${k}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</span></${fn ? 'button' : 'div'}>`;
    return `<div class="v7g-stats" data-v7g="stats">
      ${cell('coin', '金币', s.coins, '')}
      ${cell('pearl', '珍珠', s.pearls, '')}
      ${cell('star', '探索分', s.score, `Lv${s.lv.level} ${_esc(s.lv.name)}`, "V7G.openGuide()")}
      ${cell('codex', '图鉴', `${s.codex}/${s.all}`, '')}</div>`;
  },
  walletHTML(gs = Game.state) {
    const s = this.stats(gs), z = this.nextZone(gs);
    const lvLine = s.nx ? `再拿 ${s.nx.minScore - s.score} 分升到 Lv${s.nx.level}「${_esc(s.nx.name)}」（升级送珍珠）` : '探索等级已满';
    const zLine = z ? `<p class="v7g-w-zone">${icon('lock', 14)}<span><b>${_esc(z.name)}</b> ${_esc(this.lockText(z.id, gs))}</span></p>` : `<p class="v7g-w-zone">${icon('check', 14)}<span>所有海域都开放了</span></p>`;
    return `${this.statRowHTML(gs)}
      <p class="v7g-w-note">${icon('star', 14)}<span>${lvLine}。钓到新鱼、完成悬赏、拍新照片都会涨探索分。</span></p>
      ${zLine}
      <button type="button" class="btn btn-sm v7g-w-go" onclick="V7G.openGuide()">${icon('lock', 16)}看解锁指南</button>`;
  },
  _repeat: false,
  toggleWallet(open) {
    let el = document.getElementById('v7g-wallet');
    const show = open == null ? !el || el.classList.contains('hidden') : !!open;
    if (!show) { if (el) el.classList.add('hidden'); this._chips(false); return false; }
    if (!Game.state) return false;
    if (!el) {
      el = document.createElement('div'); el.id = 'v7g-wallet'; el.className = 'hidden';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '金币 · 珍珠 · 探索分');
      (document.getElementById('app') || document.body).appendChild(el);
    }
    try { UIManager.toggleEnvPop?.(false); } catch (e) { /* */ }
    el.innerHTML = this.walletHTML(Game.state);
    el.classList.remove('hidden'); this._chips(true);
    return true;
  },
  _chips(on) { document.querySelectorAll('#hud-resources .hud-coins, #hud-resources .hud-pearl').forEach(c => c.setAttribute('aria-expanded', on ? 'true' : 'false')); },
  openGuide() {
    this.toggleWallet(false);
    try { if (typeof QuestLog !== 'undefined') QuestLog.tab = 'guide'; UIManager.openPanel('quest'); if (typeof QuestLog !== 'undefined' && QuestLog.tab !== 'guide') QuestLog.setTab('guide'); } catch (e) { console.warn('V7-G guide', e); }
  },
};

/* ==========================================================================
   WIRING
   ========================================================================== */
(() => {
  if (typeof Game === 'undefined' || typeof GameBus === 'undefined') return;

  // first catch of a species → bonus 探索分 (every committed catch passes js/day.js's 'catch' event)
  GameBus.on('catch', fish => { try { V7G.onCatch(fish); } catch (e) { console.warn('V7-G catch', e); } });
  // a species caught before → half its rarity score (Game._earnScore runs inside the catch bookkeeping)
  if (typeof FishingScene !== 'undefined') {
    const P = FishingScene.prototype, oc = P._commitCatch;
    P._commitCatch = function (fish) {
      const prev = V7G._repeat;
      try { V7G._repeat = !!(fish && Game.state && V7G.st(Game.state).caught[String(fish.type)]); } catch (e) { V7G._repeat = false; }
      try { return oc.apply(this, arguments); } finally { V7G._repeat = prev; }
    };
  }
  const oe = Game._earnScore;
  Game._earnScore = function (rarity) {
    if (!V7G._repeat) return oe.apply(this, arguments);
    return this._addScore(Math.ceil((SCORE_RARITY[rarity] || 0) * V7G_SCORE.repeatCatch));
  };
  // a story step landed → zones whose score was already there open now
  GameBus.on('story:chapter', () => { setTimeout(() => { try { if (Game.state) V7G.sweep(Game.state); } catch (e) { console.warn('V7-G sweep', e); } }, 2600); });
  GameBus.on('day:start', () => { try { if (Game.state) V7G.sweep(Game.state); } catch (e) { /* */ } });

  /* ---------- save / load gs.v7g (js/day.js pattern) ---------- */
  if (typeof SaveSystem !== 'undefined') {
    const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
    SaveSystem.save = function (slotId, name, gs) {
      const ok = origSave.call(this, slotId, name, gs);
      if (!ok || !gs || !gs.v7g) return ok;
      try {
        const all = this.getAll(), d = all[slotId] && all[slotId].data;
        if (d) { d.v7g = JSON.parse(JSON.stringify(gs.v7g)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
      } catch (e) { console.warn('V7-G save failed', e); return false; }
      return ok;
    };
    SaveSystem.migrate = function (data) {
      const v = data && data.v7g && typeof data.v7g === 'object' && !Array.isArray(data.v7g) ? JSON.parse(JSON.stringify(data.v7g)) : null;
      const d = origMigrate.call(this, data);
      Game._v7gPending = v; Game._v7gOld = !v;
      return d;
    };
  }
  const origInit = Game._p5InitState;
  if (origInit) {
    Game._p5InitState = function () {
      const r = origInit.apply(this, arguments);
      const gs = this.state, pend = this._v7gPending, old = this._v7gOld; this._v7gPending = null; this._v7gOld = false;
      if (gs) {
        gs.v7g = pend || {};
        const v = V7G.st(gs);
        // a save from before V7-G: species already in the codex already paid their score
        if (!pend && old) for (const k of Object.keys(gs.collection || {})) v.caught[k] = 1;
      }
      return r;
    };
  }

  /* ---------- the sea chart: open what is ready, then draw ---------- */
  if (typeof UIManager !== 'undefined' && UIManager._refreshZoneView) {
    const oz = UIManager._refreshZoneView;
    UIManager._refreshZoneView = function (gs, ...a) {
      try { if (gs) V7G.sweep(gs); } catch (e) { console.warn('V7-G sweep', e); }
      return oz.call(this, gs, ...a);
    };
  }

  /* ---------- wallet: the coin / pearl chips open it ---------- */
  const wire = () => {
    for (const c of document.querySelectorAll('#hud-resources .hud-coins, #hud-resources .hud-pearl')) {
      if (c.dataset.v7g) continue;
      c.dataset.v7g = '1'; c.classList.add('v7g-chip');
      c.setAttribute('role', 'button'); c.setAttribute('tabindex', '0'); c.setAttribute('aria-expanded', 'false');
      c.setAttribute('aria-label', c.classList.contains('hud-pearl') ? '珍珠：点开看金币、珍珠和探索分' : '金币：点开看金币、珍珠和探索分');
      c.title = '点开：金币 · 珍珠 · 探索分 · 图鉴';
      c.addEventListener('click', e => { e.stopPropagation(); V7G.toggleWallet(); });
      c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); V7G.toggleWallet(); } });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  document.addEventListener('click', e => {
    const el = document.getElementById('v7g-wallet');
    if (el && !el.classList.contains('hidden') && !el.contains(e.target)) V7G.toggleWallet(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') V7G.toggleWallet(false); });
  GameBus.on('scene', () => V7G.toggleWallet(false));

  // 更多: the same stat row on top
  if (typeof V6U1 !== 'undefined' && V6U1.moreHTML) {
    const om = V6U1.moreHTML;
    V6U1.moreHTML = function () {
      const h = om.apply(this, arguments);
      try { return Game.state ? V7G.statRowHTML(Game.state) + h : h; } catch (e) { return h; }
    };
  }
})();
