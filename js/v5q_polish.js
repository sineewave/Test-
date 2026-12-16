'use strict';
// AquaWorld — V5-Q 第 1 轮遗留问题修整：7 天签到改按游戏日（存档钩子），其余修整写在各自文件里（标 // V5-Q）
/* ==========================================================================
   V5-Q — ROUND-1 POLISH (hooks only)
   Login streak on game days: one claim per game day (the first time a game day starts: a load / new game, or the
   morning after sleeping / passing out). The streak continues when the last claim was the game day before, and
   restarts at 1 after a gap (an old save loaded much later in its calendar). State: gs.loginGameDay (game day of the
   last claim) — saved through SaveSystem hooks (js/day.js pattern); gs.loginStreak keeps using save.js's field.
   Old saves (lastLoginDate = a real date string, no loginGameDay): the streak carries over; if that real date is
   today, today's reward was already paid, so this game day counts as claimed (no double reward on the upgrade).
   ========================================================================== */
const V5Q = {
  /** Claim today's login reward if this game day has not been claimed yet. Returns the reward row or null. */
  login(gs = (typeof Game !== 'undefined' && Game.state), quiet = false) {
    if (!gs || !gs.clock) return null;
    const day = Math.max(1, gs.clock.day | 0);
    if (gs.loginGameDay === day) return null;
    const last = Number.isFinite(gs.loginGameDay) ? gs.loginGameDay : null;
    const streak = last != null && day - last === 1 ? ((gs.loginStreak || 0) % 7) + 1 : 1;
    gs.loginGameDay = day; gs.loginStreak = streak;
    gs.lastLoginDate = 'G' + day; // older builds read this as "not today" → harmless
    const rw = LOGIN_REWARDS[streak - 1];
    if (!rw) return null;
    if (rw.coins) gs.coins += rw.coins;
    if (rw.pearls) gs.pearls = (gs.pearls || 0) + rw.pearls;
    if (rw.item) gs.inventory[rw.item] = (gs.inventory[rw.item] || 0) + 1;
    if (!quiet) setTimeout(() => { if (Game.state !== gs) return; Game.notify(`🎁 第${streak}天签到：${rw.label}`, 'achievement'); UIManager.updateHUD(); }, 900);
    return { streak, ...rw };
  },
  /** One-time upgrade of a real-date streak (v4 / early v5 saves). */
  _upgrade(gs) {
    if (!gs || Number.isFinite(gs.loginGameDay)) return;
    const lld = gs.lastLoginDate;
    if (!lld || /^G\d+$/.test(lld)) { if (lld) gs.loginGameDay = Number(lld.slice(1)); return; }
    const d = new Date(lld), day = Math.max(1, (gs.clock && gs.clock.day) | 0);
    if (isNaN(d)) return;
    // already claimed today (real time): this game day is paid; otherwise the streak continues today
    gs.loginGameDay = d.toDateString() === new Date().toDateString() ? day : day - 1;
  },
};

(() => {
  if (typeof Game === 'undefined' || typeof SaveSystem === 'undefined') return;
  Game.v5qLogin = function () { const gs = this.state; V5Q._upgrade(gs); return V5Q.login(gs); };
  // a new game day (after sleeping / passing out) is a new login day
  if (typeof GameBus !== 'undefined') GameBus.on('day:start', () => { try { V5Q.login(Game.state); } catch (e) { console.warn('V5-Q login', e); } });

  // save / load gs.loginGameDay (pattern of js/day.js)
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !Number.isFinite(gs.loginGameDay)) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.loginGameDay = gs.loginGameDay; localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V5-Q save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const ld = data && Number.isFinite(data.loginGameDay) ? data.loginGameDay : null;
    const d = origMigrate.call(this, data);
    Game._v5qPending = ld;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v5qPending; this._v5qPending = null;
    if (gs) { if (Number.isFinite(pend)) gs.loginGameDay = pend; else delete gs.loginGameDay; }
    return r;
  };
  // a fresh game never inherits the previous run's pending value
  const origNew = Game.newGame;
  Game.newGame = function () { this._v5qPending = null; return origNew.apply(this, arguments); };
})();
