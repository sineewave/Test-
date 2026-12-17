'use strict';
// AquaWorld — V6-S 海神任务线：祭坛、三次试炼、海神的祝福（鲸语 / 潮汐感知 / 海神之网）、过场与任务日志
/* ==========================================================================
   SEA GOD QUESTLINE (docs/PLAN_V6.md §1 S) — numbers in V6S_CFG (js/v6s_core.js)
   Discovery  Chapter 8 done + the 火山海沟 route open (V6S_CFG.gate). On a 火山海沟 trolling trip, once the fuel
              drops to V6S_CFG.altar.rise, ruins rise over the horizon; 「抛锚 · 海神祭坛」 pauses the trip and opens
              the altar. The first visit wakes it (潮音's voice) and opens trial 1. Later visits: the same anchor on any
              火山海沟 trip, or 「远航去祭坛」 on the voyage chart (the route's fuel + stamina + time).
   Trials     1 · offer 3 rare fish of different species + pearls → 「潮音的歌」: repeat the god's shell melody → 鲸语
              2 · offer an awakened fish (V5-G bloodline) + a coin tribute → win a night trip (N catches, ≥1 rare) → 潮汐感知
              3 · offer a legendary fish + 海神鳞片 → the sea-god cutscene → 「龙王之影」, a 巨物战 (BossFight.force) → 海神之网
   Blessings  bless[k] = 0..3; Lv2 / Lv3 cost 海神鳞片 (V6S_CFG.bless.up).
              鲸语     trolling: a compass names the nearest 巨物 (and how far) and the best spot (鸟山 / 漂流物);
                       Lv2 a 巨物 shadow can come without 彩色声呐 + extra chance; Lv3 more, and more signs
              潮汐感知 the evening card shows tomorrow's 鱼汛 and every market's exact factor (Lv2: two days ahead;
                       Lv3: the 鱼汛 species bites ×1.25 more)
              海神之网 dive net reach ×1.4 / 1.55 / 1.7 and 1 / 2 / 3 free 泡泡 a dive (js/scenes/dive.js `// V6-S`)
   After trial 1 the altar also takes one rare fish every V6S_CFG.auraOffer.every days for 1 神秘气息.
   ========================================================================== */

const SeaGod = {
  BLESS: {
    whale: { name: '鲸语', icon: 'wave', trial: 1, lines: ['远航时，声呐指出最近巨物的方向和最佳钓点', '没有彩色声呐也能遇到巨物影子，巨物更常来', '巨物最常来，鸟山和漂流物也更多'] },
    tide: { name: '潮汐感知', icon: 'sunrise', trial: 2, lines: ['晚间日报写出明天的鱼汛和每种鱼的准确行情', '能预知后天的鱼汛', '鱼汛那种鱼咬口再 ×1.25'] },
    net: { name: '海神之网', icon: 'net', trial: 3, lines: ['潜水网兜半径 +40%，每次潜水 1 个免费泡泡', '网兜半径 +55%，每次潜水 2 个免费泡泡', '网兜半径 +70%，每次潜水 3 个免费泡泡'] },
  },
  TRIALS: { 1: { name: '鲸歌之试', bless: 'whale' }, 2: { name: '夜潮之试', bless: 'tide' }, 3: { name: '龙王之试', bless: 'net' } },
  s(gs) { return V6S.sg(gs); },
  lv(k, gs = V6S.gs()) { const s = this.s(gs); return s ? s.bless[k] || 0 : 0; },
  stage(n, gs = V6S.gs()) { const s = this.s(gs); return s ? s.trials[n].stage : 'locked'; },
  gateOk(gs = V6S.gs()) {
    if (!gs) return false;
    const ch = gs.story && gs.story['ch' + V6S_CFG.gate.chapter];
    const open = typeof Voyage !== 'undefined' && Voyage.isUnlocked(V6S_CFG.gate.route, gs);
    return !!(ch && ch.stage === 'done' && open);
  },
  found(gs = V6S.gs()) { const s = this.s(gs); return !!(s && s.found); },
  doneCount(gs = V6S.gs()) { return [1, 2, 3].filter(n => this.stage(n, gs) === 'done').length; },

  /* ---------- offerings ---------- */
  /** { ok, checks:[{label, ok}], pick:[fish] } for trial n's offering. */
  offerCheck(n, gs = V6S.gs()) {
    const C = V6S_CFG.trials[n], checks = [], pick = [];
    if (n === 1) {
      const per = new Map();
      for (const x of V6S.fishOnHand(gs, f => f.def.rarity === 'rare')) if (!per.has(x.f.type)) per.set(x.f.type, x.f);
      const got = [...per.values()].slice(0, C.rareSpecies); pick.push(...got);
      checks.push({ label: `${C.rareSpecies} 条不同种的稀有鱼（${got.length}/${C.rareSpecies}）`, ok: got.length >= C.rareSpecies, icon: 'fish' });
      checks.push({ label: `珍珠 ×${C.pearls}（有 ${gs.pearls || 0}）`, ok: (gs.pearls || 0) >= C.pearls, icon: 'pearl' });
    } else if (n === 2) {
      const aw = V6S.fishOnHand(gs, f => typeof Bloodline !== 'undefined' && Bloodline.awakened(f))[0];
      if (aw) pick.push(aw.f);
      checks.push({ label: `一条血脉觉醒的鱼${aw ? `（${fishDisplayName(aw.f)}）` : '（纯血繁育到第 5 代）'}`, ok: !!aw, icon: 'sparkle' });
      checks.push({ label: `供奉金币 ${C.coins.toLocaleString()}（有 ${Math.floor(gs.coins || 0).toLocaleString()}）`, ok: (gs.coins || 0) >= C.coins, icon: 'coin' });
    } else {
      const lg = V6S.fishOnHand(gs, f => f.def.rarity === 'legendary')[0];
      if (lg) pick.push(lg.f);
      checks.push({ label: `一条传说鱼${lg ? `（${lg.f.def.name}）` : ''}`, ok: !!lg, icon: 'star' });
      checks.push({ label: `海神鳞片 ×${C.scales}（有 ${V6S.n('god_scale', gs)}）`, ok: V6S.n('god_scale', gs) >= C.scales, icon: 'godscale' });
    }
    return { ok: checks.every(c => c.ok), checks, pick };
  },
  /** Hand the offering over (no UI). Returns true when it was taken. */
  offer(n, gs = V6S.gs()) {
    const s = this.s(gs); if (!s || s.trials[n].stage !== 'open') return false;
    const chk = this.offerCheck(n, gs); if (!chk.ok) return false;
    const C = V6S_CFG.trials[n];
    for (const f of chk.pick) V6S.removeFish(f, gs);
    if (n === 1) gs.pearls -= C.pearls;
    if (n === 2) gs.coins -= C.coins;
    if (n === 3) V6S.take('god_scale', C.scales, gs);
    s.trials[n].stage = n === 3 ? 'ordeal' : 'challenge';
    s.trials[n].offered = V6S.day(); s.trials[n].gave = chk.pick.map(f => f.def.name);
    AudioManager.sfxBuy?.();
    V6S.refresh();
    GameBus.emit('seagod:offer', n);
    return true;
  },
  /** Trial n is won: blessing Lv1 + rewards. */
  complete(n, gs = V6S.gs(), quiet) {
    const s = this.s(gs); if (!s || s.trials[n].stage === 'done') return false;
    const R = V6S_CFG.trials[n].reward;
    s.trials[n].stage = 'done'; s.trials[n].day = V6S.day();
    s.bless[R.bless] = Math.max(1, s.bless[R.bless] || 0);
    if (R.scales) V6S.add('god_scale', R.scales, gs);
    if (R.aura) V6S.add('mystic_aura', R.aura, gs);
    if (R.pearls) gs.pearls = (gs.pearls || 0) + R.pearls;
    this.s(gs); // opens the next trial
    V6S.refresh(); try { Game._autosave?.(); } catch (e) { /* */ }
    GameBus.emit('seagod:trial', n);
    if (!quiet) this._celebrate(n);
    return true;
  },
  _celebrate(n) {
    const B = this.BLESS[this.TRIALS[n].bless], R = V6S_CFG.trials[n].reward;
    const lines = n === 1 ? [
      { who: 'seagod', text: '你听见了。鲸在远处唱歌，你把它们的歌原样还给了我。', mood: 'happy' },
      { who: 'seagod', text: '收下「鲸语」吧。出海的时候，声呐会替你听巨物在哪儿翻身，鱼群在哪儿聚。', mood: 'talk' },
      { who: 'cat', text: '谢谢潮音大人！我会好好听的。', mood: 'happy' },
    ] : n === 2 ? [
      { who: 'seagod', text: '夜里的潮水最诚实。你在它最暗的时候，也没有空手而归。', mood: 'talk' },
      { who: 'seagod', text: '「潮汐感知」给你。睡前想一想明天的海，你就会知道鱼往哪里去，鱼价往哪里走。', mood: 'happy' },
    ] : [
      { who: 'seagod', text: '龙王之影回到了深处。它不是你的敌人——它只是想看看，你的手稳不稳。', mood: 'talk' },
      { who: 'seagod', text: '拿着「海神之网」。网会张得更开，泡泡也是我送你的。', mood: 'happy' },
      { who: 'seagod', text: '三次试炼都完成了。以后来祭坛，就像回家。带上鳞片，我会把祝福再加深一些。', mood: 'happy' },
      { who: 'cat', text: '我会常回来看您的！', mood: 'happy' },
    ];
    const done = () => {
      const chips = `<div class="v6s-chips">${R.scales ? V6S.chip('god_scale', R.scales) : ''}${R.aura ? V6S.chip('mystic_aura', R.aura) : ''}${R.pearls ? `<span class="v6s-chip">${icon('pearl', 15)}珍珠 ×${R.pearls}</span>` : ''}</div>`;
      const card = UIManager.p5Modal(`<div class="v6s-bless-card"><div class="v6s-bless-ic">${icon(B.icon, 40)}</div>
          <div class="v6s-kick">${icon('trident', 15)}海神的祝福 · 试炼 ${n}/3 完成</div><h3 class="p5c-title">获得「${B.name}」Lv1</h3>
          <p class="p5c-body">${B.lines[0]}</p>${chips}</div>
        <div class="p5c-actions"><button class="btn btn-primary v6s-ok">${icon('check', 18)}收下祝福</button></div>`, 'v6s-modal', { dismissable: true });
      if (card) card.querySelector('.v6s-ok').onclick = () => UIManager.p5CloseModal();
      AudioManager.sfxAchievement?.();
    };
    if (typeof StoryTalk !== 'undefined') StoryTalk.play(lines, { kicker: `海神祭坛 · ${this.TRIALS[n].name}`, left: 'seagod', ok: `${icon('trident', 18)}接受祝福`, onDone: done });
    else done();
  },
  /** Spend 海神鳞片 on a blessing. */
  upCost(k, gs = V6S.gs()) { const lv = this.lv(k, gs); return lv >= 1 && lv < V6S_CFG.bless.max ? V6S_CFG.bless.up[lv + 1] : null; },
  upgrade(k, gs = V6S.gs()) {
    const s = this.s(gs), c = this.upCost(k, gs); if (!s || c == null) return false;
    if (!V6S.take('god_scale', c, gs)) { Game.notify(`海神鳞片不够：需要 ${c} 片`, 'warning'); return false; }
    s.bless[k]++;
    AudioManager.sfxAchievement?.();
    Game.notify(`「${this.BLESS[k].name}」升到 Lv${s.bless[k]}：${this.BLESS[k].lines[s.bless[k] - 1]}`, 'achievement');
    V6S.refresh(); GameBus.emit('seagod:bless', k, s.bless[k]);
    return true;
  },
  /** One rare fish for one 神秘气息, every few days. */
  auraWait(gs = V6S.gs()) { const s = this.s(gs); if (!s) return 99; return Math.max(0, (s.auraDay ? s.auraDay + V6S_CFG.auraOffer.every : 0) - V6S.day()); },
  auraOffer(gs = V6S.gs()) {
    const s = this.s(gs); if (!s || this.stage(1, gs) !== 'done') return false;
    if (this.auraWait(gs) > 0) { Game.notify(`潮音说：再过 ${this.auraWait(gs)} 天再来吧`, 'info'); return false; }
    const x = V6S.fishOnHand(gs, f => V6S.rareOrBetter(f))[0];
    if (!x) { Game.notify('需要一条稀有鱼（鱼篮或鱼缸里，没起名字的）', 'warning'); return false; }
    V6S.removeFish(x.f, gs); s.auraDay = V6S.day(); V6S.add('mystic_aura', 1, gs);
    Game.notify(`献上了 ${x.f.def.name}。潮音回赠一缕「神秘气息」`, 'achievement');
    AudioManager.sfxCoin?.(); V6S.refresh();
    return true;
  },

  /* ---------- discovery / visiting ---------- */
  discover(gs = V6S.gs()) {
    const s = this.s(gs); if (!s || s.found) return false;
    s.found = true; s.foundDay = V6S.day(); this.s(gs);
    V6S.refresh(); try { Game._autosave?.(); } catch (e) { /* */ }
    GameBus.emit('seagod:found');
    return true;
  },
  /** From the voyage chart: pay the 火山海沟 trip and drop anchor at the altar. */
  visitCost(gs = V6S.gs()) { const r = typeof Voyage !== 'undefined' && Voyage.get(V6S_CFG.gate.route); return { coins: r ? r.fuel : 700, stamina: V6S_CFG.visit.stamina, minutes: V6S_CFG.visit.minutes }; },
  visit(gs = V6S.gs()) {
    if (!this.found(gs)) return false;
    const c = this.visitCost(gs);
    if ((gs.coins || 0) < c.coins) { Game.notify(`油费不够：需要 ${c.coins} 金币`, 'warning'); return false; }
    if ((gs.stamina ?? 100) < c.stamina) { Game.notify('体力不够远航了，先休息一下吧', 'warning'); return false; }
    gs.coins -= c.coins; gs.stamina = Math.max(0, (gs.stamina ?? 100) - c.stamina);
    try { Clock.advance(c.minutes); } catch (e) { /* */ }
    V6S.refresh();
    AltarUI.open('chart');
    return true;
  },

  /* ---------- trial 2: the night trip ---------- */
  nightArmed(gs = V6S.gs()) { return this.stage(2, gs) === 'challenge'; },
  /** A trolling trip ended (js wrap below): did it win the night trial? */
  judgeNight(R, gs = V6S.gs()) {
    const s = this.s(gs); if (!s || !R || !R.v6sNight || !this.nightArmed(gs)) return null;
    const C = V6S_CFG.trials[2].night, types = R.catches || [];
    const rare = types.filter(t => FISH_TYPES[t] && ['rare', 'legendary'].includes(FISH_TYPES[t].rarity)).length;
    s.night.tries = (s.night.tries || 0) + 1;
    const win = types.length >= C.catches && rare >= C.rare;
    if (win) setTimeout(() => this.complete(2), 900);
    else setTimeout(() => Game.notify(`夜潮之试：这一趟 ${types.length}/${C.catches} 条，稀有 ${rare}/${C.rare}。潮音还在等——下一个夜里再来`, 'info'), 900);
    return { win, n: types.length, rare };
  },

  /* ---------- trial 3: the ordeal ---------- */
  _bossBackup: undefined,
  ordealOn() { return !!this._ordeal; },
  ordeal() {
    const gs = V6S.gs(), s = this.s(gs); if (!s || s.trials[3].stage !== 'ordeal') return false;
    const C = V6S_CFG.trials[3];
    if (typeof BossFight === 'undefined' || typeof BOSS_LIST === 'undefined') { this.complete(3); return true; }
    if (this._bossBackup === undefined) this._bossBackup = BOSS_LIST[C.boss] ? Object.assign({}, BOSS_LIST[C.boss]) : null;
    BOSS_LIST[C.boss] = Object.assign({}, C.bossDef);
    s.ordeal.tries = (s.ordeal.tries || 0) + 1;
    this._ordeal = { prev: gs.currentZone, t: Date.now() };
    if (gs.currentZone !== 'ocean') gs.currentZone = 'ocean';
    Game._onTrip = true; gs.napUsedThisTrip = false;
    document.getElementById('viewport')?.classList.add('v6s-ordeal');
    const go = () => {
      if (!this._ordeal) return false;
      const ok = BossFight.force(C.boss, { frac: 0.95 });
      if (!ok) { this._endOrdeal(); Game.notify('海面太乱了，试炼没能开始——在祭坛再试一次', 'warning'); }
      GameBus.emit('story:cinematic', 'seagod-ordeal');
      return ok;
    };
    if (Game.scene === 'fishing') setTimeout(go, 400);
    else { Game.switchScene('fishing'); setTimeout(() => { if (Game.scene === 'fishing') go(); }, 700); }
    return true;
  },
  _endOrdeal() {
    const C = V6S_CFG.trials[3];
    if (this._bossBackup !== undefined && typeof BOSS_LIST !== 'undefined') { if (this._bossBackup) BOSS_LIST[C.boss] = this._bossBackup; else delete BOSS_LIST[C.boss]; }
    this._bossBackup = undefined; this._ordeal = null;
    document.getElementById('viewport')?.classList.remove('v6s-ordeal');
  },
  onOrdealCatch(fish) {
    if (!this._ordeal || !fish || fish.type !== V6S_CFG.trials[3].boss) return;
    this._endOrdeal();
    const tryDone = (k = 40) => setTimeout(() => {
      const sc = Game.fishing, busy = Game.scene === 'fishing' && sc && (['fight', 'bossshow', 'reveal', 'land'].includes(sc.state) || sc._bossShowPending);
      if (busy && k > 0) return tryDone(k - 1);
      SeaGodCine.play('bless', () => this.complete(3));
    }, 900);
    tryDone();
  },
  onOrdealLost() {
    if (!this._ordeal) return;
    const s = this.s(); if (s) s.ordeal.lost = (s.ordeal.lost || 0) + 1;
    this._endOrdeal();
    setTimeout(() => Game.notify('龙王之影沉回了深处……潮音说：随时回祭坛，再来一次（不用再献祭）', 'info'), 4200);
  },

  /* ---------- trial 1: 潮音的歌 (shell melody) ---------- */
  simon: null,
  startSimon() {
    const gs = V6S.gs(), s = this.s(gs); if (!s || s.trials[1].stage !== 'challenge') return false;
    const C = V6S_CFG.trials[1].simon;
    const seq = Array.from({ length: C.len }, () => Math.floor(Math.random() * C.notes));
    this.simon = { seq, i: 0, playing: true, fails: 0 };
    s.simon.tries = (s.simon.tries || 0) + 1;
    const NAMES = ['海螺', '扇贝', '法螺'];
    const card = UIManager.p5Modal(`<div class="v6s-simon">
        <div class="v6s-kick">${icon('trident', 15)}试炼一 · 潮音的歌</div>
        <h3 class="p5c-title">跟着潮音敲一遍</h3>
        <p class="p5c-body v6s-simon-msg">听——贝壳会按顺序亮起来。</p>
        <div class="v6s-shells">${NAMES.map((nm, i) => `<button class="v6s-shell v6s-shell${i}" data-i="${i}" aria-label="${nm}">${this._shellSvg(i)}<span>${nm}</span></button>`).join('')}</div>
        <div class="v6s-simon-dots">${seq.map(() => '<i></i>').join('')}</div>
      </div>
      <div class="p5c-actions"><button class="btn v6s-simon-again">${icon('music', 16)}再听一遍</button><button class="btn v6s-simon-x">稍后再来</button></div>`, 'v6s-modal v6s-simon-card', { dismissable: false });
    if (!card) return false;
    card.querySelectorAll('.v6s-shell').forEach(b => b.addEventListener('click', () => this.simonTap(Number(b.dataset.i))));
    card.querySelector('.v6s-simon-again').onclick = () => this._simonPlay();
    card.querySelector('.v6s-simon-x').onclick = () => { this.simon = null; UIManager.p5CloseModal(); };
    setTimeout(() => this._simonPlay(), 500);
    return true;
  },
  _shellSvg(i) {
    const col = ['#ffb4c4', '#ffe08a', '#a8e8ff'][i];
    const path = ['M24 6 C38 10 42 28 34 40 C28 46 18 44 14 36 C8 26 12 10 24 6 Z M22 12 C30 16 32 28 26 34', 'M8 30 C8 14 40 14 40 30 L30 42 H18 Z M24 18 V40 M16 22 L20 40 M32 22 L28 40', 'M10 36 C6 20 20 6 34 10 C44 14 42 30 32 34 C24 37 20 28 26 24']
    [i];
    return `<svg viewBox="0 0 48 48" width="64" height="64" aria-hidden="true"><path d="${path}" fill="${col}" stroke="#3b2c22" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  },
  _tone(i) { const f = [523.25, 659.25, 783.99][i]; try { if (typeof DiveSfx !== 'undefined') { DiveSfx._t(f, 'sine', 0.08, 0.01, 0.12, 0.5); DiveSfx._t(f * 2, 'triangle', 0.02, 0.01, 0.05, 0.4, 0.02); } } catch (e) { /* audio optional */ } },
  _light(i, ms = 420) {
    const b = document.querySelector(`#p5-modal .v6s-shell${i}`); if (!b) return;
    b.classList.add('lit'); this._tone(i); setTimeout(() => b.classList.remove('lit'), ms);
  },
  _simonPlay() {
    const S = this.simon; if (!S) return;
    S.playing = true; S.i = 0;
    const msg = document.querySelector('#p5-modal .v6s-simon-msg'); if (msg) msg.textContent = '听——贝壳会按顺序亮起来。';
    document.querySelectorAll('#p5-modal .v6s-simon-dots i').forEach(d => d.className = '');
    S.seq.forEach((n, k) => setTimeout(() => { if (this.simon === S) this._light(n); }, k * 650));
    setTimeout(() => { if (this.simon !== S) return; S.playing = false; if (msg) msg.textContent = '轮到你了：按同样的顺序点贝壳。'; }, S.seq.length * 650 + 200);
  },
  simonTap(i) {
    const S = this.simon; if (!S || S.playing) return false;
    this._light(i, 260);
    const dots = document.querySelectorAll('#p5-modal .v6s-simon-dots i');
    if (S.seq[S.i] === i) {
      if (dots[S.i]) dots[S.i].className = 'ok';
      S.i++;
      if (S.i >= S.seq.length) {
        this.simon = null;
        setTimeout(() => { UIManager.p5CloseModal(true); this.complete(1); }, 500);
        return 'win';
      }
      return true;
    }
    S.fails++;
    if (dots[S.i]) dots[S.i].className = 'no';
    const msg = document.querySelector('#p5-modal .v6s-simon-msg'); if (msg) msg.textContent = '音错了……没关系，再听一遍。';
    setTimeout(() => this._simonPlay(), 900);
    return false;
  },

  /* ---------- 潮汐感知: forecast without touching today's state ---------- */
  runOn(day) {
    if (typeof GameEvents === 'undefined') return null;
    const e = GameEvents.ensure(); if (!e) return null;
    const keep = { rolled: e.rolled, run: e.run ? Object.assign({}, e.run) : null };
    let out = null;
    try { GameEvents._rollDay(day, true); out = e.run && e.run.day === day ? Object.assign({}, e.run) : null; }
    finally { e.rolled = keep.rolled; e.run = keep.run; GameEvents._memo = null; }
    return out;
  },
  tideHTML(day) {
    const lv = this.lv('tide'); if (!lv) return '';
    const days = V6S_CFG.tide.days[lv], rows = [];
    for (let k = 0; k < days; k++) {
      const d = day + k, r = this.runOn(d), z = r && typeof FISHING_ZONES !== 'undefined' ? FISHING_ZONES.find(q => q.id === r.zone) : null;
      rows.push(`<li>${icon('fish', 14)}<b>${k === 0 ? '明天' : '后天'}</b>${r ? `鱼汛：${V6S.esc(z ? z.name : r.zone)}的<b>${V6S.esc(FISH_TYPES[r.type].name)}</b>（咬口 ×4${lv >= 3 ? '，再 ×1.25' : ''}）` : '没有鱼汛'}</li>`);
    }
    let market = '';
    if (typeof MARKET_CATS !== 'undefined' && typeof getMarketCatFactor === 'function') {
      market = Object.entries(MARKET_CATS).map(([k, c]) => { const f = getMarketCatFactor(k, day), p = getMarketCatFactor(k, Math.max(1, day - 1)); return `<span class="v6s-mk ${f > p + 0.03 ? 'up' : f < p - 0.03 ? 'down' : ''}">${V6S.esc(c.name)} ×${f.toFixed(2)}</span>`; }).join('');
    }
    return `<div class="v6s-tide"><div class="v6s-tide-h">${icon('sunrise', 16)}潮汐感知 · Lv${lv}<small>海神的祝福</small></div><ul>${rows.join('')}</ul>${market ? `<div class="v6s-mks"><small>明天的行情</small>${market}</div>` : ''}</div>`;
  },

  /* ---------- quest log ---------- */
  questHTML(gs = V6S.gs()) {
    if (!gs) return '';
    const s = this.s(gs), gate = this.gateOk(gs);
    const ch8 = gs.story && gs.story.ch8 && gs.story.ch8.stage === 'done';
    if (!ch8 && !s.found) return ''; // nothing to tease before chapter 8
    const face = `<span class="v6s-qface" style="background:${Portraits.BG.seagod}">${Portraits.svg('seagod', { size: 44, mood: s.found ? 'happy' : 'neutral' })}</span>`;
    let body;
    if (!s.found) {
      body = QuestLog.stepsHTML([
        { icon: 'check', label: '完成第八章「深海之光」', done: ch8 },
        { icon: 'dock', label: '开放「火山海沟」航线', done: typeof Voyage !== 'undefined' && Voyage.isUnlocked('trench', gs), note: '船坞：大油箱 Lv2 + 声呐 Lv1 + 图鉴 25 种' },
        { icon: 'trident', label: '远航火山海沟，在海平线上找到古老的废墟', done: false, note: gate ? '油量过了四分之一左右，留意右边的海平线' : '' },
      ]);
    } else {
      const steps = [1, 2, 3].map(n => {
        const st = s.trials[n].stage, T = this.TRIALS[n], B = this.BLESS[T.bless];
        const note = st === 'done' ? `已获得「${B.name}」Lv${s.bless[T.bless]}` : st === 'challenge' ? (n === 1 ? '在祭坛跟着潮音敲贝壳' : `夜里远航一趟：${V6S_CFG.trials[2].night.catches} 条鱼（至少 ${V6S_CFG.trials[2].night.rare} 条稀有）`) : st === 'ordeal' ? '在祭坛接受「龙王之影」的考验' : st === 'open' ? this.offerCheck(n, gs).checks.map(c => `${c.ok ? '✓' : '·'} ${c.label}`).join('　') : '完成上一次试炼后开启';
        return { icon: st === 'done' ? 'check' : 'trident', label: `试炼${['一', '二', '三'][n - 1]} · ${T.name}`, done: st === 'done', note };
      });
      body = QuestLog.stepsHTML(steps) + `<div class="v6s-ql-row"><button class="btn btn-sm v6s-ql-go" onclick="SeaGod.visitPrompt()">${icon('dock', 15)}远航去祭坛</button><span>${V6S.chip('god_scale', V6S.n('god_scale', gs))}</span></div>`;
    }
    return `<div class="section-head">${icon('trident', 16)}海神任务线 <span class="ql-prog">${this.doneCount(gs)}/3</span></div>
      <div class="v6s-ql"><div class="v6s-ql-head">${face}<div><b>海神·潮音的三次试炼</b><small>${s.found ? '火山海沟的海神祭坛' : '传说火山海沟的海底，睡着一座祭坛……'}</small></div></div>${body}</div>`;
  },
  visitPrompt() {
    const gs = V6S.gs(), c = this.visitCost(gs);
    UIManager.closePanel?.(true);
    V6S.confirm({ title: '远航去海神祭坛', icon: 'trident', ok: `出航（${c.coins} 金币）`, danger: false,
      body: `开小鲸号去火山海沟的祭坛抛锚：油费 <b>${c.coins}</b> 金币 · 体力 <b>${c.stamina}</b> · 航程 ${c.minutes} 分钟。<br><small>跑火山海沟拖钓时，也能顺路在祭坛抛锚（不另收钱）。</small>` }, () => this.visit(gs));
  },
};

/* ==========================================================================
   ALTAR UI — #v6s-altar (overlay sheet)
   ========================================================================== */
const AltarUI = {
  el: null, from: null,
  isOpen() { return !!(this.el && !this.el.classList.contains('hidden')); },
  build() {
    if (this.el) return this.el;
    const host = document.getElementById('game-shell') || document.body;
    const el = this.el = document.createElement('div');
    el.id = 'v6s-altar'; el.className = 'v6s-ov hidden';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '海神祭坛');
    el.innerHTML = `<div class="v6s-sheet"><header class="v6s-head"><b>${icon('trident', 20)}海神祭坛</b><span class="v6s-head-sub"></span><button class="btn-icon v6s-x" aria-label="关闭">${icon('close', 20)}</button></header><div class="v6s-body"></div></div>`;
    host.appendChild(el);
    el.querySelector('.v6s-x').addEventListener('click', () => this.close());
    window.addEventListener('keydown', e => { if (this.isOpen() && e.key === 'Escape' && document.getElementById('p5-modal')?.classList.contains('hidden') && !(typeof StoryTalk !== 'undefined' && StoryTalk.open())) { e.preventDefault(); this.close(); } }, true);
    return el;
  },
  open(from) {
    const gs = V6S.gs(); if (!gs) return false;
    this.build(); this.from = from || null;
    const T = Game.fishing && Game.fishing._troll; if (T) T._v6sHold = true;
    Clock.hold('v6s-altar');
    this.el.classList.remove('hidden'); requestAnimationFrame(() => this.el && this.el.classList.add('show'));
    const first = !SeaGod.found(gs);
    if (first) SeaGod.discover(gs);
    this.render();
    AudioManager.sfxButton?.();
    if (first) setTimeout(() => this.firstTalk(), 500);
    GameBus.emit('seagod:altar', from);
    return true;
  },
  close() {
    if (!this.el || this.el.classList.contains('hidden')) return;
    this.el.classList.remove('show'); this.el.classList.add('hidden');
    Clock.release('v6s-altar');
    const T = Game.fishing && Game.fishing._troll; if (T) T._v6sHold = false;
    if (T && T._v6sAltar) T._v6sAltar.anchored = true; // the trip goes on; the anchor stays hidden for this trip
    V6SAnchor.sync();
  },
  firstTalk() {
    if (typeof StoryTalk === 'undefined') return;
    StoryTalk.play([
      { who: 'cat', text: '这里……是一座祭坛？柱子上刻着一只好大的猫，耳朵像鱼鳍。', mood: 'neutral' },
      { who: 'seagod', text: '……好久，没有人在这里抛锚了。', mood: 'neutral' },
      { who: 'seagod', text: '我是潮音。潮水涨落的时候，我就醒一会儿。', mood: 'talk' },
      { who: 'seagod', text: '你想要海的祝福吗？那就带着诚意来：稀有的鱼、珍珠、你亲手养大的鱼……三次试炼，一次比一次难。', mood: 'talk' },
      { who: 'cat', text: '我会努力的！', mood: 'happy' },
    ], { kicker: '火山海沟 · 海神祭坛', left: 'seagod', ok: `${icon('trident', 18)}看看试炼` });
  },
  render() {
    if (!this.el) return;
    const gs = V6S.gs(), s = SeaGod.s(gs);
    this.el.querySelector('.v6s-head-sub').innerHTML = `${V6S.chip('god_scale', V6S.n('god_scale', gs))}<span class="v6s-chip">${icon('pearl', 15)}${gs.pearls || 0}</span><span class="v6s-chip">${icon('coin', 15)}${Math.floor(gs.coins || 0).toLocaleString()}</span>`;
    const done = [1, 2, 3].map(n => s.trials[n].stage === 'done');
    const trials = [1, 2, 3].map(n => this._trialCard(n, gs, s)).join('');
    const bless = Object.keys(SeaGod.BLESS).map(k => this._blessCard(k, gs, s)).join('');
    const aura = SeaGod.stage(1, gs) === 'done' ? `<div class="v6s-aura-row">${icon('aura', 20)}<div><b>日常供奉</b><small>献上一条稀有鱼，换一缕「神秘气息」（每 ${V6S_CFG.auraOffer.every} 天一次${SeaGod.auraWait(gs) ? ` · 还要 ${SeaGod.auraWait(gs)} 天` : ''}）</small></div><button class="btn btn-sm v6s-aura" ${SeaGod.auraWait(gs) ? 'disabled' : ''}>${icon('gift', 15)}供奉</button></div>` : '';
    const body = this.el.querySelector('.v6s-body'), top = body.scrollTop;
    body.innerHTML = `<div class="v6s-art">${V6SArt.altar({ done, awake: SeaGod.doneCount(gs) > 0 || !!s.found })}</div>
      <div class="v6s-sec">${icon('trident', 16)}三次试炼 <small>每次都要真心的献礼</small></div><div class="v6s-trials">${trials}</div>
      <div class="v6s-sec">${icon('sparkle', 16)}海神的祝福 <small>用海神鳞片升级（藏宝图挖宝是主要来源）</small></div><div class="v6s-blesses">${bless}</div>${aura}`;
    body.scrollTop = top;
    body.querySelectorAll('[data-offer]').forEach(b => b.addEventListener('click', () => this.confirmOffer(Number(b.dataset.offer))));
    body.querySelectorAll('[data-simon]').forEach(b => b.addEventListener('click', () => SeaGod.startSimon()));
    body.querySelectorAll('[data-ordeal]').forEach(b => b.addEventListener('click', () => { this.close(); SeaGodCine.play('rise', () => SeaGod.ordeal()); }));
    body.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.up, c = SeaGod.upCost(k, gs); if (c == null) return;
      if (V6S.n('god_scale', gs) < c) { Game.notify(`海神鳞片不够：需要 ${c} 片`, 'warning'); return; }
      V6S.confirm({ title: `升级「${SeaGod.BLESS[k].name}」`, icon: 'trident', ok: '升级', body: `花掉 <b>海神鳞片 ×${c}</b>（有 ${V6S.n('god_scale', gs)}）<br>Lv${SeaGod.lv(k, gs) + 1}：${SeaGod.BLESS[k].lines[SeaGod.lv(k, gs)]}` }, () => { if (SeaGod.upgrade(k)) this.render(); });
    }));
    body.querySelector('.v6s-aura')?.addEventListener('click', () => {
      const x = V6S.fishOnHand(gs, f => V6S.rareOrBetter(f))[0];
      if (!x) { SeaGod.auraOffer(); return; }
      V6S.confirm({ title: '日常供奉', icon: 'gift', ok: '献上', body: `<div class="v6s-ofishes"><span class="v6s-ofish">${UIManager._fishThumbOf(x.f, 72, 56, 'width:40px;height:31px;object-fit:contain;')}${V6S.esc(fishDisplayName(x.f))}</span></div><p>换 1 缕「神秘气息」。鱼会回到大海里。</p>` }, () => { if (SeaGod.auraOffer()) this.render(); });
    });
  },
  _trialCard(n, gs, s) {
    const st = s.trials[n].stage, T = SeaGod.TRIALS[n], B = SeaGod.BLESS[T.bless];
    let inner = '', act = '';
    if (st === 'locked') { inner = `<p class="v6s-dim">${icon('lock', 13)}完成上一次试炼后开启</p>`; }
    else if (st === 'open') {
      const chk = SeaGod.offerCheck(n, gs);
      inner = `<ul class="v6s-req">${chk.checks.map(c => `<li class="${c.ok ? 'ok' : ''}">${icon(c.ok ? 'check' : c.icon, 14)}${V6S.esc(c.label)}</li>`).join('')}</ul>
        <p class="v6s-dim">${n === 1 ? '献礼之后：跟着潮音敲贝壳' : n === 2 ? `献礼之后：夜里远航一趟，钓到 ${V6S_CFG.trials[2].night.catches} 条鱼（至少 ${V6S_CFG.trials[2].night.rare} 条稀有）` : '献礼之后：海神现身，迎接「龙王之影」的巨物战'}</p>`;
      act = `<button class="btn ${chk.ok ? 'btn-primary' : ''}" data-offer="${n}" ${chk.ok ? '' : 'aria-disabled="true"'}>${icon('gift', 16)}献上</button>`;
    } else if (st === 'challenge') {
      inner = n === 1 ? `<p>献礼收下了。潮音哼起一段歌——用贝壳把它敲出来。</p>` : `<p>献礼收下了。<b>夜里</b>（19 点以后）远航一趟：钓到 ${V6S_CFG.trials[2].night.catches} 条鱼，其中至少 ${V6S_CFG.trials[2].night.rare} 条稀有。<br><small>已经试了 ${s.night.tries || 0} 次。哪条航线都行。</small></p>`;
      act = n === 1 ? `<button class="btn btn-primary" data-simon="1">${icon('music', 16)}听潮音的歌</button>` : '';
    } else if (st === 'ordeal') {
      inner = `<p>献礼收下了。潮音会亲自现身，召来「龙王之影」——一场巨物战。<small>${s.ordeal.tries ? `（挑战过 ${s.ordeal.tries} 次，可以随时再来，不用再献祭）` : ''}</small></p>`;
      act = `<button class="btn btn-primary" data-ordeal="1">${icon('trident', 16)}接受试炼</button>`;
    } else inner = `<p class="v6s-done">${icon('check', 14)}完成 · 获得「${B.name}」</p>`;
    return `<div class="v6s-trial st-${st}"><div class="v6s-trial-h"><span class="v6s-tn">${['一', '二', '三'][n - 1]}</span><div><b>${T.name}</b><small>奖励：${B.name}</small></div>${act}</div>${inner}</div>`;
  },
  _blessCard(k, gs, s) {
    const B = SeaGod.BLESS[k], lv = s.bless[k] || 0, c = SeaGod.upCost(k, gs), have = V6S.n('god_scale', gs);
    const pips = [1, 2, 3].map(i => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('');
    return `<div class="v6s-bless${lv ? '' : ' lk'}"><div class="v6s-bless-h">${icon(B.icon, 22)}<b>${B.name}</b><span class="v6s-pips">${pips}</span></div>
      <p>${lv ? B.lines[lv - 1] : `试炼${['一', '二', '三'][B.trial - 1]}的奖励`}</p>
      ${lv && c != null ? `<button class="btn btn-sm ${have >= c ? 'btn-primary' : ''}" data-up="${k}" ${have >= c ? '' : 'aria-disabled="true"'}>${icon('up', 14)}升到 Lv${lv + 1} · ${icon('godscale', 14)}${c}</button><small class="v6s-next">Lv${lv + 1}：${B.lines[lv]}</small>` : lv >= 3 ? `<small class="v6s-done">${icon('check', 13)}满级</small>` : ''}</div>`;
  },
  confirmOffer(n) {
    const gs = V6S.gs(), chk = SeaGod.offerCheck(n, gs), C = V6S_CFG.trials[n];
    if (!chk.ok) { Game.notify('献礼还不齐：' + chk.checks.filter(c => !c.ok).map(c => c.label).join('、'), 'warning'); return; }
    const fish = chk.pick.map(f => `<span class="v6s-ofish">${UIManager._fishThumbOf(f, 72, 56, 'width:40px;height:31px;object-fit:contain;')}${V6S.esc(fishDisplayName(f))}</span>`).join('');
    const extra = n === 1 ? `珍珠 ×${C.pearls}` : n === 2 ? `金币 ${C.coins.toLocaleString()}` : `海神鳞片 ×${C.scales}`;
    V6S.confirm({ title: `献给潮音 · ${SeaGod.TRIALS[n].name}`, icon: 'gift', ok: '献上', cancel: '再想想',
      body: `<div class="v6s-ofishes">${fish}</div><p>还有：<b>${extra}</b></p><small>鱼会回到大海里，不能反悔。</small>` }, () => {
        if (!SeaGod.offer(n, gs)) return;
        this.render();
        if (n === 1) setTimeout(() => SeaGod.startSimon(), 300);
        else if (n === 2) { if (typeof StoryTalk !== 'undefined') StoryTalk.play([{ who: 'seagod', text: '金币沉进了海里，觉醒的鱼游回了家。现在，去夜里的海上——让我看看，你能不能在最暗的时候满载而归。', mood: 'talk' }], { kicker: '试炼二 · 夜潮之试', left: 'seagod', ok: '一定！' }); }
        else { this.close(); SeaGodCine.play('rise', () => SeaGod.ordeal()); }
      });
  },
};

/* ==========================================================================
   CUTSCENE — #v6s-cine: 'rise' (trial 3, the god appears) · 'bless' (after the ordeal)
   ========================================================================== */
const SeaGodCine = {
  el: null, _cb: null, _t: [],
  open() { return !!(this.el && !this.el.classList.contains('hidden')); },
  play(kind, cb) {
    const host = document.getElementById('game-shell') || document.body;
    if (!this.el) { this.el = document.createElement('div'); this.el.id = 'v6s-cine'; this.el.className = 'hidden'; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', '海神现身'); host.appendChild(this.el); }
    this._t.forEach(clearTimeout); this._t = [];
    this._cb = cb || null;
    const rise = kind !== 'bless';
    const cap = rise ? ['海面忽然安静了。', '祭坛的三枚贝壳一起亮起来——', '潮水站了起来。'] : ['龙王之影沉回了深处。', '潮音把手里的珍珠举高——', '整片海都亮了一下。'];
    this.el.innerHTML = `<div class="v6s-cine-stage k-${kind}">${V6SArt.godFull({ mood: rise ? 'neutral' : 'happy' })}<div class="v6s-cine-cap" aria-live="polite"></div>
      <button class="btn btn-primary v6s-cine-ok hidden">${icon('trident', 18)}${rise ? '聆听潮音' : '继续'}</button><button class="v6s-cine-skip" aria-label="跳过">跳过 ›</button></div>`;
    this.el.classList.remove('hidden'); void this.el.offsetWidth; this.el.classList.add('show', 'p1');
    Clock.hold('v6s-cine');
    const capEl = this.el.querySelector('.v6s-cine-cap');
    cap.forEach((c, i) => this._t.push(setTimeout(() => { if (capEl) capEl.textContent = c; this.el.classList.add('p' + (i + 2)); }, 300 + i * 1500)));
    this._t.push(setTimeout(() => this.el.querySelector('.v6s-cine-ok')?.classList.remove('hidden'), 300 + cap.length * 1500));
    this.el.querySelector('.v6s-cine-ok').onclick = () => this.finish(kind);
    this.el.querySelector('.v6s-cine-skip').onclick = () => this.finish(kind);
    try { AudioManager.sfxAchievement?.(); } catch (e) { /* */ }
    GameBus.emit('seagod:cine', kind);
  },
  finish(kind) {
    if (!this.open()) return;
    this._t.forEach(clearTimeout); this._t = [];
    this.el.classList.remove('show'); this.el.classList.add('hidden');
    Clock.release('v6s-cine');
    const cb = this._cb; this._cb = null;
    if (kind === 'rise' && typeof StoryTalk !== 'undefined') {
      StoryTalk.play([
        { who: 'seagod', text: '你带来了传说中的鱼，和我散落在海里的鳞片。谢谢你，把它们还给我。', mood: 'talk' },
        { who: 'seagod', text: '最后一次试炼，在开放的海上。我会唤来「龙王之影」——它比你见过的任何巨物都倔。', mood: 'neutral' },
        { who: 'seagod', text: '它冲的时候放线，喘的时候收线。别怕。海一直在你这边。', mood: 'happy' },
        { who: 'cat', text: '……嗯！我准备好了。', mood: 'happy' },
      ], { kicker: '试炼三 · 龙王之试', left: 'seagod', ok: `${icon('fishing', 18)}迎战龙王之影`, onDone: cb });
    } else if (cb) cb();
  },
};

/* ==========================================================================
   TROLLING HOOKS: the altar on the horizon, the anchor button, the night trial, 鲸语
   ========================================================================== */
const V6SAnchor = {
  el: null,
  build() {
    if (this.el) return this.el;
    const vp = document.getElementById('viewport'); if (!vp) return null;
    const b = this.el = document.createElement('button');
    b.id = 'v6s-anchor'; b.className = 'btn btn-primary v6s-anchor hidden'; b.type = 'button';
    b.innerHTML = `${icon('trident', 18)}<span>抛锚 · 海神祭坛</span>`;
    b.setAttribute('aria-label', '抛锚，去海神祭坛');
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); this.go(); });
    b.addEventListener('pointerdown', e => e.stopPropagation());
    vp.appendChild(b);
    return b;
  },
  /** Show while a 火山海沟 trip has the ruins in sight and nothing is biting. */
  want() {
    const sc = Game.fishing, T = sc && sc._troll, A = T && T._v6sAltar;
    if (!A || !A.up || A.anchored || !T.running || Game.scene !== 'fishing' || !sc._trollMode || !sc._trollMode()) return false;
    if (sc.state !== 'idle' || T.rods.some(r => ['chase', 'strike', 'hooked', 'fight'].includes(r.st))) return false;
    return !AltarUI.isOpen() && !(typeof V6SPirates !== 'undefined' && V6SPirates.busy());
  },
  sync() { const b = this.build(); if (!b) return; const w = this.want(); if (b.classList.contains('hidden') === w) b.classList.toggle('hidden', !w); },
  go() { if (!this.want()) return false; this.el.classList.add('hidden'); return AltarUI.open('run'); },
};

(() => {
  if (typeof Trolling === 'undefined') return;
  const P = Trolling.prototype;
  const oStart = P.startRun, oEnd = P.endRun, oUpdate = P.update, oRender = P.render, oEff = P.eff;
  P.startRun = function () {
    const ok = oStart.apply(this, arguments);
    if (!ok) return ok;
    this._v6sAltar = null; this._v6sHold = false;
    const gs = this.gs;
    if (this.runRoute === V6S_CFG.gate.route && SeaGod.gateOk(gs)) this._v6sAltar = { at: V6S_CFG.altar.rise, up: false, t: 0, anchored: false };
    // 鲸语 Lv2+: a 巨物 can come even without 彩色声呐, and more often
    const wl = SeaGod.lv('whale', gs);
    if (wl >= 2 && this.nextShadow === Infinity && Math.random() < V6S_CFG.whale.shadowExtra[wl]) this.nextShadow = 14 + Math.random() * Math.max(10, this._fuelSec * 0.6);
    // 夜潮之试
    if (SeaGod.nightArmed(gs) && this.isNight() && this.run) {
      this.run.v6sNight = true;
      const C = V6S_CFG.trials[2].night;
      setTimeout(() => { try { this.sc._floater(`夜潮之试：${C.catches} 条鱼（至少 ${C.rare} 条稀有）`, this.geo().W * 0.5, this.geo().waterY - 100, '#bff4e4', 18, 3, 'pop'); } catch (e) { /* */ } }, 1400);
    }
    return ok;
  };
  P.endRun = function () {
    const R = this.run;
    const r = oEnd.apply(this, arguments);
    try { if (R && R.v6sNight) SeaGod.judgeNight(R); } catch (e) { console.warn('V6-S night', e); }
    if (this._v6sAltar) this._v6sAltar = null;
    V6SAnchor.sync();
    return r;
  };
  P.update = function (dt) {
    if (this._v6sHold || SeaGodCine.open()) { this.v = 0; this.px = 0; this.env._scrollV = 0; return; } // anchored at the altar / pirates: the trip waits
    const r = oUpdate.apply(this, arguments);
    const A = this._v6sAltar;
    if (A && this.running) { if (!A.up && this.fuel <= A.at) { A.up = true; A.t = 0; this.sc._floater('海平线上……有一座古老的废墟！', this.geo().W * 0.62, this.geo().horizonY + 30, '#bff4e4', 17, 2.6, 'pop'); AudioManager.sfxBiteAlarm?.(); } if (A.up) A.t += dt; }
    return r;
  };
  P.eff = function () {
    const e = oEff.apply(this, arguments), wl = SeaGod.lv('whale', this.gs);
    if (wl < 2) return e;
    return Object.assign({}, e, { shadow: true, signs: (e.signs || 1) * V6S_CFG.whale.signs[wl] });
  };
  P.render = function (dt) {
    const r = oRender.apply(this, arguments);
    try { V6SWhale.draw(this); } catch (e) { /* overlay is optional */ }
    V6SAnchor.sync();
    return r;
  };
  // the ruins sit on the horizon, behind the sea
  if (typeof TrollEnv !== 'undefined') {
    const oSky = TrollEnv.prototype.drawSky;
    TrollEnv.prototype.drawSky = function (ctx, t, dt) {
      const r = oSky.apply(this, arguments);
      try {
        const T = Game.fishing && Game.fishing._troll, A = T && T.env === this && T._v6sAltar;
        if (A && A.up) {
          const L = this.L || TrollEnv.layout(Game.fishing.W, Game.fishing.H), k = Math.min(1, A.t / 3);
          const x = L.W * (0.86 - 0.18 * Math.min(1, A.t / 25)), s = Math.max(0.6, Math.min(1.25, L.W / 900)) * (0.6 + 0.4 * k);
          ctx.save(); ctx.globalAlpha = k; V6SArt.horizonAltar(ctx, x, L.horizonY + 2, s, t, SeaGod.found(T.gs) ? 1 : 0.5); ctx.restore();
        }
      } catch (e) { /* */ }
      return r;
    };
  }
})();

/** 鲸语: the sonar compass while trolling. */
const V6SWhale = {
  info(T) {
    const G = T.geo(), out = {};
    const s = T.shadow;
    if (s && s.def) out.giant = { name: s.def.name, m: Math.round((s.x - G.W * 0.5) / Math.max(1, G.W) * 400), here: Math.abs(s.x - G.W * 0.5) < G.W * 0.35 };
    else if (T.nextShadow !== Infinity && T.running) out.giant = { soon: Math.max(1, Math.round(T.nextShadow)) };
    const sg = T.signs.filter(x => x.x > -G.W * 2).sort((a, b) => Math.abs(a.x - G.W * 0.6) - Math.abs(b.x - G.W * 0.6))[0];
    if (sg) out.spot = { kind: sg.kind === 'birds' ? '鸟山' : '漂流物', m: Math.round((sg.x - G.W * 0.6) / Math.max(1, G.W) * 400) };
    return out;
  },
  draw(T) {
    const lv = SeaGod.lv('whale', T.gs); if (!lv || !T.running || T.sc.state !== 'idle') return;
    const sc = T.sc, ctx = sc.ctx, G = T.geo(), I = this.info(T);
    const dir = m => m < -10 ? '← 后方' : m > 10 ? '前方 →' : '就在这里';
    const a = I.giant ? (I.giant.soon ? `巨物：约 ${I.giant.soon} 秒后经过` : `巨物 ${I.giant.name}：${I.giant.here ? '就在下面！' : `${dir(I.giant.m)} ${Math.abs(I.giant.m)} 米`}`) : '巨物：附近没有';
    const b = I.spot ? `最佳钓点 ${I.spot.kind}：${dir(I.spot.m)}${Math.abs(I.spot.m) > 10 ? ` ${Math.abs(I.spot.m)} 米` : ''}` : '最佳钓点：还没出现';
    const fs = G.W < 640 ? 12 : 13, w = Math.min(G.W - 24, G.W < 640 ? 210 : 250), x = G.W - w - 10, y = G.waterY + 8;
    ctx.save();
    ctx.fillStyle = 'rgba(8,30,44,0.62)'; ctx.strokeStyle = 'rgba(191,244,228,0.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(x, y, w, fs * 3.4, 9); ctx.fill(); ctx.stroke();
    sc._text(ctx, `鲸语 Lv${lv}`, x + 10, y + fs * 1.05, fs - 1, '#bff4e4', 'left', true, '800');
    sc._text(ctx, a, x + 10, y + fs * 2.1, fs, I.giant && !I.giant.soon ? '#ffb4a8' : '#eaf6f7', 'left', true, '700');
    sc._text(ctx, b, x + 10, y + fs * 3.05, fs, '#ffe3a3', 'left', true, '700');
    ctx.restore();
  },
};

/* ---------- 潮汐感知: the evening card; Lv3 run bonus ---------- */
(() => {
  if (typeof UIManager !== 'undefined' && UIManager.showDaySummary) {
    const oSum = UIManager.showDaySummary;
    UIManager.showDaySummary = function (sum) {
      const r = oSum.apply(this, arguments);
      try {
        const card = document.querySelector('#p5-modal .p5-summary'), html = SeaGod.tideHTML((sum && (sum.tomorrowDay || sum.day + 1)) || V6S.day() + 1);
        if (card && html && !card.querySelector('.v6s-tide')) {
          const after = card.querySelector('.v5o-ds-market') || card.querySelector('.evg-ds-next') || card.querySelector('.ds-tomorrow');
          if (after) after.insertAdjacentHTML('afterend', html); else card.insertAdjacentHTML('beforeend', html);
        }
      } catch (e) { console.warn('V6-S tide', e); }
      return r;
    };
  }
  if (typeof GameEvents !== 'undefined' && GameEvents.biteBonus) {
    const oB = GameEvents.biteBonus;
    GameEvents.biteBonus = function (zoneId, typeId) {
      const m = oB.apply(this, arguments);
      try { const lv = SeaGod.lv('tide'); if (lv >= 3 && m >= 4) { const t = this.today(); if (t.run && t.run.type === typeId) return m * V6S_CFG.tide.runBoost[lv]; } } catch (e) { /* */ }
      return m;
    };
  }
})();

/* ---------- 海神之网: free bubbles (the net reach is read in js/scenes/dive.js) ---------- */
SeaGod.netReach = function (gs = V6S.gs()) { return V6S_CFG.net.reach[this.lv('net', gs)] || 1; };
(() => {
  if (typeof DiveScene === 'undefined') return;
  const P = DiveScene.prototype;
  if (!P.bubbleRelease || !P._bubCost) return;
  const oCost = P._bubCost, oRel = P.bubbleRelease;
  P._v6sFreeLeft = function () {
    const n = V6S_CFG.net.free[SeaGod.lv('net', this.gs)] || 0; if (!n) return 0;
    const F = this._v6sFree && this._v6sFree.dive === this.stats.dives ? this._v6sFree : (this._v6sFree = { dive: this.stats.dives, used: 0 });
    return Math.max(0, n - F.used);
  };
  P._bubCost = function (k) { return this._v6sFreeNow ? 0 : oCost.apply(this, arguments); };
  P.bubbleRelease = function () {
    const B = this.bub, spiral = B && B.spiralReady;
    const free = !spiral && this._v6sFreeLeft() > 0;
    this._v6sFreeNow = free;
    let r;
    try { r = oRel.apply(this, arguments); } finally { this._v6sFreeNow = false; }
    if (r && free) { this._v6sFree.used++; try { this._floater(`海神的泡泡！（还剩 ${this._v6sFreeLeft()} 个免费）`, this.cat.x, this.cat.y - 70, '#bff4e4', 15, 1.6, true); } catch (e) { /* */ } }
    return r;
  };
})();

/* ---------- the ordeal: catch / lost / leaving ---------- */
(() => {
  if (typeof GameBus !== 'undefined') {
    GameBus.on('catch', f => { try { SeaGod.onOrdealCatch(f); } catch (e) { console.warn('V6-S ordeal', e); } });
    GameBus.on('scene', s => { if (SeaGod._ordeal && s !== 'fishing') SeaGod._endOrdeal(); });
  }
  if (typeof BossFight !== 'undefined' && BossFight.onLost) {
    const oLost = BossFight.onLost;
    BossFight.onLost = function (sc, fight, res, f) { const r = oLost.apply(this, arguments); try { if (f && f.type === V6S_CFG.trials[3].boss) SeaGod.onOrdealLost(); } catch (e) { /* */ } return r; };
  }
})();

/* ---------- voyage chart: 「远航去祭坛」 on the 火山海沟 card ---------- */
(() => {
  if (typeof VoyageUI === 'undefined') return;
  const oInfo = VoyageUI._routeInfo, oWire = VoyageUI._wireChart;
  VoyageUI._routeInfo = function (r, gs) {
    const h = oInfo.apply(this, arguments);
    if (!r || r.id !== V6S_CFG.gate.route || !SeaGod.found(gs)) return h;
    const c = SeaGod.visitCost(gs);
    const btn = `<div class="v6s-chart-altar">${icon('trident', 16)}<span>海神祭坛 · ${SeaGod.doneCount(gs)}/3</span><button class="btn btn-sm v6s-chart-go">${icon('dock', 15)}远航去祭坛 · ${icon('coin', 13)}${c.coins}</button></div>`;
    const i = h.lastIndexOf('</div>');
    return h.slice(0, i) + btn + h.slice(i);
  };
  VoyageUI._wireChart = function () {
    const r = oWire.apply(this, arguments);
    this.el?.querySelector('.v6s-chart-go')?.addEventListener('click', () => { this.close(); SeaGod.visitPrompt(); });
    return r;
  };
})();

/* ---------- quest log + achievements ---------- */
(() => {
  if (typeof QuestLog !== 'undefined') {
    const oh = QuestLog.html;
    QuestLog.html = function () {
      const h = oh.apply(this, arguments);
      try { const q = SeaGod.questHTML() + (typeof V6SPirates !== 'undefined' ? V6SPirates.questHTML() : ''); if (!q) return h; const i = h.lastIndexOf('<div class="ql-foot">'); return i < 0 ? h + q : h.slice(0, i) + q + h.slice(i); } catch (e) { console.warn('V6-S quest', e); return h; }
    };
  }
  if (typeof V3HAch !== 'undefined') {
    const od = V3HAch.defs, c = (cur, max) => [Math.min(cur, max), max];
    V3HAch.defs = function () {
      return od.apply(this, arguments).concat([
        { id: 'v6s_altar', group: 'sea', name: '潮音', desc: '在火山海沟找到海神祭坛', pearls: 2, prog: gs => c(gs.seagod && gs.seagod.found ? 1 : 0, 1) },
        { id: 'v6s_trials', group: 'sea', name: '海神的眷顾', desc: '完成海神的三次试炼', pearls: 5, prog: gs => c(SeaGod.doneCount(gs), 3) },
        { id: 'v6s_pirate', group: 'sea', name: '横行霸道？不存在的', desc: '打赢一次海盗', pearls: 2, prog: gs => c(gs.pirates ? gs.pirates.won : 0, 1) },
        { id: 'v6s_fossil', group: 'sea', name: '远古的海', desc: '在实验室复原全部远古鱼种', pearls: 4, prog: gs => c(Object.keys((gs.rare && gs.rare.restored) || {}).length, typeof V6S_FOSSILS !== 'undefined' ? V6S_FOSSILS.length : 3) },
      ]);
    };
  }
})();
