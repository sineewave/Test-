'use strict';
// AquaWorld — V6-S 海盗：远航遇到「横行号」、逃跑 / 交过路费 / 迎战（开炮小游戏）、藏宝图和海底挖宝
/* ==========================================================================
   PIRATES (docs/PLAN_V6.md §1 S) — numbers in V6S_PIRATE / V6S_TREASURE (js/v6s_core.js)
   Spawn     a trolling trip (any voyage route) rolls V6S_PIRATE.chance once 小鲸号 has V6S_PIRATE.minBoat upgrade
             levels; never on the trip right after a pirate trip; at most V6S_PIRATE.dailyCap a game day.
             When the fuel drops into V6S_PIRATE.at and nothing is biting, 「横行号」 (a cute crab captain and his
             cat deckhand) sails in: the trip waits (Trolling#_v6sHold) and the clock holds.
   Choices   逃跑     p = base + tank·大油箱Lv + fuel·fuel left + boat·upgrades (≤ max); costs fuel either way;
                      a failed escape leaves toll or fight
             交过路费 coins (pct of your coins, clamped) — or the most valuable unnamed fish on board
             迎战     the cannon game: a marker sweeps a bar, tap 开炮！ while it is inside the target zone. 3 hits sink
                      their sails before they land 3 on you. Win → 藏宝图 + booty; lose → the toll + lost fuel
   Maps      gs.pirates.maps[] = { id, zone (DIVE_ZONES id you have unlocked), fx (0..1 along the site), day }
   Dig       in that dive site a red X marks the spot (fx; moved to the nearest seabed the suit reaches). Hold near it
             under water for V6S_TREASURE.dig seconds → the chest: 海神鳞片 (main source), coins, and a chance of
             古代鱼化石 / 基因提取液 / rare decor / 神秘气息.
   ========================================================================== */
const V6SPirates = {
  force: false, // tests: the next eligible trip always meets the pirates
  enc: null,    // the current encounter { T, stage, ship:{t, x, leave} }
  busy() { return !!this.enc; },
  s(gs) { return V6S.pr(gs); },
  boatOk(gs = V6S.gs()) { return typeof Boat !== 'undefined' && Boat.total(gs) >= V6S_PIRATE.minBoat; },
  /** Can this trip (the trolling run counter `trip`) meet pirates? */
  eligible(trip, gs = V6S.gs()) {
    const p = this.s(gs); if (!p || !this.boatOk(gs)) return false;
    if (p.lastTrip === trip - 1) return false;                       // never two trips in a row
    if (p.day === V6S.day() && p.dayN >= V6S_PIRATE.dailyCap) return false;
    return true;
  },
  roll(trip, gs = V6S.gs()) { return this.eligible(trip, gs) && (this.force || Math.random() < V6S_PIRATE.chance); },

  /* ---------- encounter ---------- */
  start(T) {
    const gs = T.gs, p = this.s(gs);
    p.met++; p.lastTrip = (T.data().runs || 0); if (p.day !== V6S.day()) { p.day = V6S.day(); p.dayN = 0; } p.dayN++;
    T._v6sHold = true; Clock.hold('v6s-pirate');
    this.enc = { T, stage: 'arrive', ship: { t: 0, leave: 0 }, fled: false };
    AudioManager.sfxBiteAlarm?.();
    try { T.sc._floater('海盗船！「横行号」挡住了航线！', T.geo().W * 0.5, T.geo().waterY - 90, '#ffb4a8', 20, 2.4, 'pop'); } catch (e) { /* */ }
    V6S.refresh();
    GameBus.emit('pirate:meet');
    setTimeout(() => { if (this.enc && this.enc.T === T) this.choices(); }, 1300);
  },
  escapeP(gs = V6S.gs(), T = this.enc && this.enc.T) {
    const E = V6S_PIRATE.escape, fuel = T ? T.fuel : 0.5;
    return Math.min(E.max, E.base + E.tank * (typeof Boat !== 'undefined' ? Boat.lv('tank', gs) : 0) + E.fuel * fuel + E.boat * (typeof Boat !== 'undefined' ? Boat.total(gs) : 0));
  },
  tollCoins(gs = V6S.gs()) { const C = V6S_PIRATE.toll; return Math.round(Math.max(C.min, Math.min(C.max, (gs.coins || 0) * C.pct))); },
  /** The fish they'd take instead of coins: the most valuable unnamed fish in the basket or the hold. */
  tollFish(gs = V6S.gs(), T = this.enc && this.enc.T) {
    const list = V6S.fishOnHand(gs, () => true).filter(x => x.where === 'basket').map(x => ({ f: x.f, where: 'basket' }));
    if (T && T.hold) for (const f of T.hold) if (f && f.def) list.push({ f, where: 'hold' });
    const val = f => { try { return f.def.stackable ? f.def.basePrice : getSellPrice(f); } catch (e) { return 0; } };
    list.sort((a, b) => val(b.f) - val(a.f));
    return list[0] || null;
  },
  choices() {
    const e = this.enc; if (!e) return;
    e.stage = 'choose';
    const gs = V6S.gs(), p = Math.round(this.escapeP(gs) * 100), coins = this.tollCoins(gs), fish = this.tollFish(gs);
    const canCoins = (gs.coins || 0) >= coins;
    const lines = ['此路是我开！留下过路费，或者……嘿嘿，比划比划？', '小猫咪，船上的好东西分我们一点？', '呦！这不是那艘小鲸号嘛！'];
    const card = UIManager.p5Modal(`<div class="v6s-pir">
        <div class="v6s-pir-face" style="background:${Portraits.BG.pirate}">${Portraits.svg('pirate', { size: 96, mood: 'talk' })}</div>
        <div class="v6s-pir-t"><div class="v6s-kick">${icon('skullcrab', 15)}海盗船「横行号」</div><h3 class="p5c-title">红钳船长拦住了去路</h3><p class="p5c-body">「${lines[Math.floor(Math.random() * lines.length)]}」</p></div></div>
      <div class="v6s-pir-opts">
        ${e.fled ? '' : `<button class="v6s-opt" data-a="flee">${icon('boat', 22)}<b>逃跑</b><small>成功率 ${p}% · 耗掉 ${Math.round(V6S_PIRATE.escape.fuelCost * 100)}% 油</small></button>`}
        <button class="v6s-opt" data-a="toll" ${canCoins || fish ? '' : 'data-free="1"'}>${icon('coin', 22)}<b>交过路费</b><small>${canCoins ? `${coins.toLocaleString()} 金币` : fish ? `一条 ${V6S.esc(fish.f.def.name)}` : '你什么都没有……'}</small></button>
        <button class="v6s-opt v6s-opt-fight" data-a="fight">${icon('skullcrab', 22)}<b>迎战</b><small>开炮小游戏 · 赢了有藏宝图</small></button>
      </div>`, 'v6s-modal v6s-pir-card', { dismissable: false });
    if (!card) return;
    card.querySelectorAll('.v6s-opt').forEach(b => b.addEventListener('click', () => this.pick(b.dataset.a)));
  },
  pick(a) {
    const e = this.enc; if (!e || e.stage !== 'choose') return false;
    if (a === 'flee') return this.flee();
    if (a === 'toll') return this.tollPrompt();
    if (a === 'fight') { UIManager.p5CloseModal(true); e.stage = 'fight'; PirateGame.open(); return true; }
    return false;
  },
  flee(roll = Math.random()) {
    const e = this.enc; if (!e) return false;
    const gs = V6S.gs(), p = this.escapeP(gs), T = e.T, P = this.s(gs);
    T.fuel = Math.max(0.02, T.fuel - V6S_PIRATE.escape.fuelCost);
    UIManager.p5CloseModal(true);
    if (roll < p) {
      P.fled++;
      Game.notify(`甩掉了「横行号」！（成功率 ${Math.round(p * 100)}%，用掉一些油）`, 'success');
      this.end('fled');
      return 'ok';
    }
    e.fled = true;
    Game.notify('没跑掉……海盗船追上来了！只能交钱或者打一场', 'warning');
    setTimeout(() => this.choices(), 600);
    return 'caught';
  },
  tollPrompt() {
    const gs = V6S.gs(), coins = this.tollCoins(gs), fish = this.tollFish(gs);
    const canCoins = (gs.coins || 0) >= coins;
    if (!canCoins && !fish) { UIManager.p5CloseModal(true); Game.notify('红钳船长翻了翻你的船舱：「……穷得叮当响。走吧走吧！」', 'info'); this.end('free'); return true; }
    const what = canCoins ? `<b>${coins.toLocaleString()} 金币</b>（你有 ${Math.floor(gs.coins).toLocaleString()}）` : `<b>${V6S.esc(fishDisplayName(fish.f))}</b>（${fish.where === 'hold' ? '冷藏舱' : '鱼篮'}里最值钱的一条）`;
    V6S.confirm({ title: '交过路费', icon: 'coin', ok: '交给他们', cancel: '再想想', body: `海盗要拿走：${what}<br><small>交了就要不回来了。</small>` }, () => this.payToll());
    return true;
  },
  payToll() {
    const e = this.enc; if (!e) return false;
    const gs = V6S.gs(), coins = this.tollCoins(gs), P = this.s(gs);
    let what;
    if ((gs.coins || 0) >= coins) { gs.coins -= coins; what = `${coins} 金币`; }
    else {
      const x = this.tollFish(gs, e.T); if (!x) { this.end('free'); return true; }
      if (x.where === 'hold') e.T.hold.splice(e.T.hold.indexOf(x.f), 1); else V6S.removeFish(x.f, gs);
      what = x.f.def.name;
    }
    P.paid++;
    UIManager.p5CloseModal(true);
    Game.notify(`交了过路费：${what}。「横行号」让开了航线`, 'info');
    AudioManager.sfxCoin?.();
    this.end('paid');
    return true;
  },
  /** The cannon game is over. */
  fightResult(win) {
    const e = this.enc; if (!e) return;
    const gs = V6S.gs(), P = this.s(gs);
    if (win) {
      P.won++;
      const booty = Math.round(V6S.rand(...V6S_PIRATE.booty)); gs.coins += booty;
      const map = this.grantMap(gs);
      this.end('won');
      this.showMap(map, booty);
    } else {
      P.lost++;
      const coins = Math.min(gs.coins || 0, this.tollCoins(gs)); gs.coins -= coins;
      e.T.fuel = Math.max(0.02, e.T.fuel - V6S_PIRATE.loseFuel);
      Game.notify(`打输了……海盗抢走 ${coins} 金币，还打漏了油箱`, 'warning');
      this.end('lost');
    }
    V6S.refresh();
  },
  end(how) {
    const e = this.enc; if (!e) return;
    e.ship.leave = 0.001; e.stage = 'leave';
    Clock.release('v6s-pirate');
    if (e.T) e.T._v6sHold = false;
    GameBus.emit('pirate:end', how);
    const T = e.T;
    setTimeout(() => { if (this.enc === e) this.enc = null; }, 2600);
    if (T) T._v6sPirate = null;
    V6S.refresh();
  },

  /* ---------- treasure maps ---------- */
  zones(gs = V6S.gs()) { return Object.keys(DIVE_ZONES).filter(z => (gs.unlockedZones || []).includes(z)); },
  grantMap(gs = V6S.gs()) {
    const p = this.s(gs), zs = this.zones(gs), zone = zs.length ? zs[Math.floor(Math.random() * zs.length)] : 'river';
    const map = { id: `m${V6S.day()}_${Math.floor(Math.random() * 1e6)}`, zone, fx: Math.round(V6S.rand(0.18, 0.86) * 1000) / 1000, day: V6S.day() };
    p.maps.push(map);
    while (p.maps.length > V6S_PIRATE.maxMaps) p.maps.shift();
    GameBus.emit('pirate:map', map);
    return map;
  },
  zoneName(z) { const Z = typeof FISHING_ZONES !== 'undefined' && FISHING_ZONES.find(q => q.id === z); return Z ? Z.name : z; },
  showMap(map, booty) {
    const card = UIManager.p5Modal(`<div class="v6s-mapcard"><div class="v6s-kick">${icon('tmap', 15)}战利品</div><h3 class="p5c-title">打赢了！得到一张藏宝图</h3>
        <div class="v6s-map">${V6SArt.mapSvg({ zoneName: this.zoneName(map.zone), fx: map.fx, seed: map.fx * 1000 })}</div>
        <p class="p5c-body">红钳船长气呼呼地扔下一卷羊皮纸：「哼，反正那箱子我也挖不动！」<br>去<b>${V6S.esc(this.zoneName(map.zone))}</b>潜水，找到红色的 ✕，贴着它挖。${booty ? `<br>还捡到 ${icon('coin', 14)}${booty} 金币。` : ''}</p></div>
      <div class="p5c-actions"><button class="btn btn-primary v6s-ok">${icon('check', 18)}收好</button></div>`, 'v6s-modal', { dismissable: true });
    if (card) card.querySelector('.v6s-ok').onclick = () => UIManager.p5CloseModal();
    AudioManager.sfxAchievement?.();
  },
  mapFor(zone, gs = V6S.gs()) { const p = this.s(gs); return p ? p.maps.find(m => m.zone === zone) || null : null; },
  /** Open the chest of `map`: loot goes straight into the inventory. Returns the loot list. */
  dig(map, gs = V6S.gs()) {
    const p = this.s(gs), i = p.maps.indexOf(map); if (i < 0) return null;
    p.maps.splice(i, 1); p.dug++;
    const L = V6S_TREASURE, loot = [];
    const coins = Math.round(V6S.rand(...L.coins)); gs.coins += coins; loot.push({ coins });
    const sc = L.scales.base + (Math.random() < L.scales.extra ? 1 : 0); V6S.add('god_scale', sc, gs); loot.push({ item: 'god_scale', n: sc });
    if (Math.random() < L.fossil) { V6S.add('fossil', 1, gs); loot.push({ item: 'fossil', n: 1 }); }
    if (Math.random() < L.vial) { V6S.add('gene_vial', 1, gs); loot.push({ item: 'gene_vial', n: 1 }); }
    if (Math.random() < L.decor) { const d = L.decors.filter(id => !V6S.n(id, gs)); if (d.length) { const id = d[Math.floor(Math.random() * d.length)]; V6S.add(id, 1, gs); loot.push({ item: id, n: 1 }); } }
    if (Math.random() < L.aura) { V6S.add('mystic_aura', 1, gs); loot.push({ item: 'mystic_aura', n: 1 }); }
    V6S.refresh(); try { Game._autosave?.(); } catch (e) { /* */ }
    GameBus.emit('pirate:dig', loot);
    return loot;
  },
  lootHTML(loot) { return `<div class="v6s-chips">${loot.map(l => l.coins ? `<span class="v6s-chip">${icon('coin', 15)}${l.coins} 金币</span>` : V6S.chip(l.item, l.n)).join('')}</div>`; },

  questHTML(gs = V6S.gs()) {
    const p = this.s(gs); if (!p || (!p.met && !p.maps.length)) return '';
    const maps = p.maps.length ? p.maps.map(m => `<li>${icon('tmap', 14)}<b>${V6S.esc(this.zoneName(m.zone))}</b>的海底 · 第 ${m.day} 天得到</li>`).join('') : '<li class="v6s-dim">没有藏宝图。远航时打赢海盗就能拿到。</li>';
    return `<div class="section-head">${icon('skullcrab', 16)}海盗与藏宝图 <span class="ql-prog">${p.maps.length} 张</span></div>
      <div class="v6s-ql"><ul class="v6s-maps">${maps}</ul><small class="v6s-dim">遇到 ${p.met} 次 · 打赢 ${p.won} · 逃掉 ${p.fled} · 交钱 ${p.paid} · 挖到宝箱 ${p.dug}</small></div>`;
  },
};

/* ==========================================================================
   CANNON GAME — inside the p5 modal: a marker sweeps a bar; 开炮！ while it is in the gold zone
   ========================================================================== */
const PirateGame = {
  g: null, _raf: 0,
  open() {
    const gs = V6S.gs(), F = V6S_PIRATE.fight;
    this.g = { hp: F.hp, me: F.me, round: 0, u: 0, ph: 0, dir: 1, phase: 'aim', t: 0, shot: null, msg: '等它晃进金色区域再开炮！', hitT: 0, ourHitT: 0, over: false, win: null, last: 0 };
    this._newRound();
    const card = UIManager.p5Modal(`<div class="v6s-pg"><div class="v6s-kick">${icon('skullcrab', 15)}迎战「横行号」</div>
        <canvas class="v6s-pg-c" aria-label="开炮小游戏" role="img"></canvas>
        <div class="v6s-pg-hud"><span class="v6s-pg-me" aria-label="小鲸号"></span><span class="v6s-pg-msg" aria-live="polite"></span><span class="v6s-pg-them" aria-label="海盗船"></span></div>
        <button class="btn btn-primary v6s-pg-fire">${icon('skullcrab', 20)}开炮！<kbd>Space</kbd></button></div>`, 'v6s-modal v6s-pg-card', { dismissable: false });
    if (!card) return;
    const fire = e => { if (e) { e.preventDefault(); e.stopPropagation(); } if (this.g && this.g.over) this.close(); else this.fire(); };
    card.querySelector('.v6s-pg-fire').addEventListener('click', fire);
    card.querySelector('.v6s-pg-c').addEventListener('pointerdown', fire);
    this._key = e => { if (e.code === 'Space' && this.g) { e.preventDefault(); fire(); } };
    window.addEventListener('keydown', this._key);
    this._hud();
    this.g.last = performance.now();
    cancelAnimationFrame(this._raf);
    const loop = now => {
      if (!this.g || !card.isConnected) { this._raf = 0; return; }
      const dt = Math.min(0.05, (now - this.g.last) / 1000); this.g.last = now;
      this.step(dt); this.draw(card.querySelector('.v6s-pg-c'));
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  },
  zoneW() { const F = V6S_PIRATE.fight, gs = V6S.gs(); return Math.max(0.08, F.zone + F.zoneUp * (typeof Boat !== 'undefined' ? Boat.lv('light', gs) + Boat.lv('sonar', gs) : 0) - F.shrink * this.g.round); },
  _newRound() {
    const g = this.g, F = V6S_PIRATE.fight;
    g.round++; g.phase = 'aim'; g.zc = 0.25 + Math.random() * 0.5; g.zw = this.zoneW();
    g.speed = F.speed[0] + (F.speed[1] - F.speed[0]) * Math.min(1, (g.round - 1) / 4);
  },
  step(dt) {
    const g = this.g; if (!g) return;
    g.t += dt; g.hitT = Math.max(0, g.hitT - dt); g.ourHitT = Math.max(0, g.ourHitT - dt);
    if (g.phase === 'aim') { g.ph += dt * g.speed * Math.PI; g.u = 0.5 - 0.5 * Math.cos(g.ph); }
    else if (g.phase === 'shot' || g.phase === 'back') {
      g.shot.t += dt / 0.75;
      if (g.shot.t >= 1) this._land();
    }
  },
  /** Fire at the current marker (tests can pass an explicit u). */
  fire(u) {
    const g = this.g; if (!g || g.phase !== 'aim' || g.over) return null;
    if (u != null) g.u = u;
    const hit = Math.abs(g.u - g.zc) <= g.zw / 2;
    g.phase = 'shot'; g.shot = { t: 0, hit, from: 'me' };
    try { if (typeof DiveSfx !== 'undefined') DiveSfx._t(110, 'square', 0.08, 0.005, 0.04, 0.25); } catch (e) { /* */ }
    return hit;
  },
  _land() {
    const g = this.g, s = g.shot;
    if (s.from === 'me') {
      if (s.hit) { g.hp--; g.hitT = 0.6; g.msg = ['正中船帆！', '打中了！螃蟹船长在跳脚！', '又中一炮！'][Math.min(2, 3 - g.hp - 1)] || '打中了！'; AudioManager.sfxCoin?.(); }
      else { g.msg = '偏了！海盗要还击了——'; }
      if (g.hp <= 0) return this._over(true);
      if (s.hit) { g.phase = 'pause'; setTimeout(() => { if (this.g === g && !g.over) { this._newRound(); this._hud(); } }, 650); }
      else { g.phase = 'back'; g.shot = { t: 0, hit: true, from: 'them' }; }
    } else {
      g.me--; g.ourHitT = 0.6; g.msg = '被打中了！稳住！';
      if (g.me <= 0) return this._over(false);
      g.phase = 'pause'; setTimeout(() => { if (this.g === g && !g.over) { this._newRound(); this._hud(); } }, 650);
    }
    this._hud();
  },
  _over(win) {
    const g = this.g; g.over = true; g.win = win; g.phase = 'over';
    g.msg = win ? '横行号的帆塌下来了——我们赢了！' : '小鲸号被打得团团转……';
    this._hud();
    const b = document.querySelector('#p5-modal .v6s-pg-fire'); if (b) b.innerHTML = `${icon(win ? 'tmap' : 'check', 20)}${win ? '收下战利品' : '唉……'}`;
    if (win) AudioManager.sfxAchievement?.();
  },
  close() {
    const g = this.g; if (!g || !g.over) return false;
    this.g = null; cancelAnimationFrame(this._raf); this._raf = 0;
    window.removeEventListener('keydown', this._key);
    UIManager.p5CloseModal(true);
    V6SPirates.fightResult(g.win);
    return true;
  },
  _hud() {
    const g = this.g; if (!g) return;
    const hearts = (n, max) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    const q = s => document.querySelector('#p5-modal ' + s);
    if (q('.v6s-pg-me')) q('.v6s-pg-me').innerHTML = `${icon('boat', 14)}${hearts(g.me, V6S_PIRATE.fight.me)}`;
    if (q('.v6s-pg-them')) q('.v6s-pg-them').innerHTML = `${hearts(g.hp, V6S_PIRATE.fight.hp)}${icon('skullcrab', 14)}`;
    if (q('.v6s-pg-msg')) q('.v6s-pg-msg').textContent = g.msg;
  },
  draw(cv) {
    const g = this.g; if (!g || !cv) return;
    const W = cv.clientWidth || 320, H = Math.round(W * 0.56), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px'; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#ffd9a8'); sky.addColorStop(0.5, '#ffb88a'); sky.addColorStop(0.52, '#3a8fb8'); sky.addColorStop(1, '#1d5a80');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const wy = H * 0.55, s = W / 520, t = g.t;
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = 0; i < 8; i++) { const x = ((i * 90 + t * 20) % (W + 60)) - 30; ctx.fillRect(x, wy + 10 + (i % 3) * 18, 26, 2); }
    V6SArt.ourBoat(ctx, W * 0.2, wy + 6, s * 1.1, t, { hit: g.ourHitT });
    V6SArt.pirateShip(ctx, W * 0.78, wy + 8, s * 1.0, t, { hit: g.hitT, smoke: g.phase === 'back' && g.shot.t < 0.3 ? 0.8 : 0 });
    // cannonball
    if (g.shot && (g.phase === 'shot' || g.phase === 'back')) {
      const me = g.shot.from === 'me', u = g.shot.t;
      const x0 = me ? W * 0.2 + 60 * s : W * 0.78 - 74 * s, x1 = me ? (g.shot.hit ? W * 0.78 : W * 0.64) : W * 0.22, y0 = wy - 26 * s, y1 = me ? (g.shot.hit ? wy - 70 * s : wy + 4) : wy - 30 * s;
      const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * H * 0.28;
      ctx.fillStyle = '#26323b'; ctx.beginPath(); ctx.arc(x, y, 6 * s + 2, 0, Math.PI * 2); ctx.fill();
    }
    if (g.hitT > 0) { ctx.fillStyle = `rgba(255,220,120,${g.hitT})`; ctx.beginPath(); ctx.arc(W * 0.78, wy - 70 * s, 30 * s * (1.6 - g.hitT), 0, Math.PI * 2); ctx.fill(); }
    // the aim bar
    const bx = W * 0.08, bw = W * 0.84, by = H - 30, bh = 16;
    ctx.fillStyle = 'rgba(10,30,46,0.75)'; ctx.beginPath(); ctx.roundRect(bx - 4, by - 4, bw + 8, bh + 8, 10); ctx.fill();
    ctx.fillStyle = '#e8f2f4'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.fill();
    ctx.fillStyle = '#ffcf5a'; ctx.fillRect(bx + bw * (g.zc - g.zw / 2), by, bw * g.zw, bh);
    ctx.strokeStyle = '#b8862e'; ctx.lineWidth = 2; ctx.strokeRect(bx + bw * (g.zc - g.zw / 2), by, bw * g.zw, bh);
    const mx = bx + bw * g.u;
    ctx.fillStyle = '#c0303a'; ctx.strokeStyle = '#26323b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(mx, by - 2); ctx.lineTo(mx - 8, by - 14); ctx.lineTo(mx + 8, by - 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillRect(mx - 2, by, 4, bh);
    if (g.over) { ctx.fillStyle = 'rgba(10,20,30,0.45)'; ctx.fillRect(0, 0, W, H); ctx.font = `800 ${Math.round(W / 14)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = g.win ? '#ffe08a' : '#ffd0c8'; ctx.strokeStyle = '#26323b'; ctx.lineWidth = 4; ctx.strokeText(g.win ? '胜利！' : '败北……', W / 2, H * 0.32); ctx.fillText(g.win ? '胜利！' : '败北……', W / 2, H * 0.32); }
  },
};

/* ==========================================================================
   TROLLING HOOKS — roll at the start of a trip, sail in mid-trip, draw the ship on the water
   ========================================================================== */
(() => {
  if (typeof Trolling === 'undefined') return;
  const P = Trolling.prototype, oStart = P.startRun, oUpdate = P.update, oAbort = P.abort;
  P.startRun = function () {
    const ok = oStart.apply(this, arguments);
    if (!ok) return ok;
    this._v6sPirate = V6SPirates.roll(this.data().runs || 0, this.gs) ? { at: V6S.rand(...V6S_PIRATE.at) } : null;
    return ok;
  };
  P.update = function (dt) {
    const r = oUpdate.apply(this, arguments);
    const Pi = this._v6sPirate;
    if (Pi && this.running && !this._v6sHold && !V6SPirates.enc && this.fuel <= Pi.at && this.sc.state === 'idle' && !this.active
      && !this.rods.some(x => ['chase', 'strike', 'hooked', 'fight'].includes(x.st)) && !(typeof AltarUI !== 'undefined' && AltarUI.isOpen())
      && !(typeof StoryTalk !== 'undefined' && StoryTalk.open())) {
      this._v6sPirate = null;
      V6SPirates.start(this);
    }
    const e = V6SPirates.enc; if (e && e.T === this) { e.ship.t += dt; if (e.ship.leave) e.ship.leave += dt; }
    return r;
  };
  P.abort = function () {
    const e = V6SPirates.enc;
    if (e && e.T === this && e.stage !== 'leave') { Clock.release('v6s-pirate'); V6SPirates.enc = null; if (PirateGame.g) { PirateGame.g = null; cancelAnimationFrame(PirateGame._raf); } }
    return oAbort.apply(this, arguments);
  };
  if (typeof TrollEnv !== 'undefined') {
    const oSurf = TrollEnv.prototype.drawSurface;
    TrollEnv.prototype.drawSurface = function (ctx, t) {
      const r = oSurf.apply(this, arguments);
      try {
        const e = V6SPirates.enc, T = e && e.T;
        if (T && T.env === this) {
          const L = this.L || TrollEnv.layout(T.sc.W, T.sc.H), inK = Math.min(1, e.ship.t / 1.2), out = e.ship.leave ? Math.min(1, e.ship.leave / 2.2) : 0;
          const s = Math.max(0.7, Math.min(1.5, L.W / 760)), x = L.W * (1.15 - 0.4 * (1 - Math.pow(1 - inK, 2)) + 0.5 * out * out);
          V6SArt.pirateShip(ctx, x, L.waterY + 2, s, t, {});
        }
      } catch (er) { /* */ }
      return r;
    };
  }
})();

/* ==========================================================================
   DIVE: the red X and the dig
   ========================================================================== */
(() => {
  if (typeof DiveScene === 'undefined') return;
  const P = DiveScene.prototype, oEnter = P._enter, oUpdate = P.update, oChests = P._drawChests, oOver = P._drawOverlays;
  P._v6sSetupDig = function () {
    this._v6sDig = null;
    const map = V6SPirates.mapFor(this.world.zone, this.gs); if (!map) return;
    const w = this.world, lim = (this.gear && this.gear.depth ? this.gear.depth : 1500) - 90;
    let x = Math.max(200, Math.min(w.W - 200, map.fx * w.W));
    for (let dx = 0; dx < w.W; dx += 30) { if (w.floorAt(x - dx) < lim && x - dx > 150) { x -= dx; break; } if (w.floorAt(x + dx) < lim && x + dx < w.W - 150) { x += dx; break; } }
    map.x = Math.round(x);
    this._v6sDig = { map, x, y: w.floorAt(x) - 2, prog: 0, open: 0, done: false };
    setTimeout(() => { try { if (this._v6sDig && this._isLive()) this._floater('藏宝图上的地方就在这片海底！', this.cat.x, this.cat.y - 60, '#ffe3a3', 16, 2.4, true); } catch (e) { /* */ } }, 1500);
  };
  P._enter = function () { const r = oEnter.apply(this, arguments); try { this._v6sSetupDig(); } catch (e) { console.warn('V6-S dig', e); } return r; };
  P.update = function (dt) {
    const r = oUpdate.apply(this, arguments);
    const D = this._v6sDig; if (!D || !this.cat) return r;
    if (D.done) { D.open = Math.min(1, D.open + dt * 1.6); return r; }
    const near = Math.hypot(this.cat.x - D.x, this.cat.y - (D.y - 24)) < 80 * (Cat.GAME_K || 1);
    if (near && this.charged && !this.black) {
      D.prog += dt / V6S_TREASURE.dig;
      if (!D._said) { D._said = true; this._floater('挖呀挖……', D.x, D.y - 60, '#ffe3a3', 15, 1.4, true); }
      if (Math.random() < dt * 8) this._sandPuff?.(D.x + (Math.random() - 0.5) * 30, D.y, 1);
      if (D.prog >= 1) this._v6sOpenDig();
    } else { D.prog = Math.max(0, D.prog - dt * 0.6); D._said = false; }
    return r;
  };
  P._v6sOpenDig = function () {
    const D = this._v6sDig; if (!D || D.done) return null;
    D.done = true; D.prog = 1;
    const loot = V6SPirates.dig(D.map, this.gs) || [];
    this.cat.act = { k: 'hug', t: 0, dur: 1.9, item: 'chest' }; this.cat.expr = { k: 'happy', t: 2 };
    let y = D.y - 60;
    for (const l of loot) { this._floater(l.coins ? `+${l.coins} 金币` : `得到 ${V6S.itemName(l.item)}${l.n > 1 ? ' ×' + l.n : ''}！`, D.x, y, l.item === 'god_scale' ? '#bff4e4' : '#ffe3a3', 17, 2.6, true); y -= 24; }
    this._sparkle?.(D.x, D.y - 16, 30, '#ffd27a');
    try { DiveSfx.chestOpen(); setTimeout(() => DiveSfx.sparkle(), 220); } catch (e) { /* */ }
    Game.notify(`挖出了海盗的宝箱！${loot.map(l => l.coins ? `${l.coins} 金币` : `${V6S.itemName(l.item)}×${l.n}`).join('、')}`, 'achievement');
    UIManager.updateHUD();
    return loot;
  };
  P._drawChests = function (ctx, x0, x1) {
    const r = oChests.apply(this, arguments);
    const D = this._v6sDig; if (D && D.x > x0 - 100 && D.x < x1 + 100) V6SArt.digSpot(ctx, D.x, D.y, this.t, D.done ? 0 : D.prog, D.done ? Math.max(0.01, D.open) : 0);
    return r;
  };
  P._drawOverlays = function (ctx) {
    const r = oOver.apply(this, arguments);
    const D = this._v6sDig; if (!D || D.done || !this.cat) return r;
    const dx = D.x - this.cat.x, m = Math.round(Math.abs(dx) / 40), W = this.W;
    if (m < 3 && Math.abs(D.y - this.cat.y) < 200) {
      if (D.prog > 0) { ctx.save(); const w = Math.min(220, W * 0.5), x = W / 2 - w / 2, y = 64; ctx.fillStyle = 'rgba(8,30,44,0.7)'; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, 18, 9); ctx.fill(); ctx.fillStyle = '#ffcf5a'; ctx.fillRect(x, y, w * Math.min(1, D.prog), 10); ctx.restore(); }
      return r;
    }
    ctx.save(); ctx.font = `800 ${W < 640 ? 13 : 15}px system-ui,sans-serif`; ctx.textAlign = 'center';
    const txt = `藏宝图 ✕ ${dx > 0 ? '→' : '←'} ${m} 米${D.y - this.cat.y > 200 ? ' · 往下' : ''}`, x = dx > 0 ? W - 90 : 90, y = 66;
    ctx.fillStyle = 'rgba(8,30,44,0.7)'; ctx.beginPath(); ctx.roundRect(x - 80, y - 16, 160, 26, 13); ctx.fill();
    ctx.fillStyle = '#ffe3a3'; ctx.fillText(txt, x, y + 2); ctx.restore();
    return r;
  };
})();
