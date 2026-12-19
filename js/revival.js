'use strict';
// AquaWorld — V5-O 1.0 精华回归：钓鱼时的闪光稀有鱼、鱼缸掉落记名「来自 小橘」、鱼市行情预报、章鱼店长认得老顾客、珍珠礼服
/* ==========================================================================
   V5-O — WHAT 1.0 HAD THAT v4 LOST (docs/PLAN_V5.md §1)
   The bubble struggle (补吹一口) lives in js/bubble_skill.js; the game-day market / bounty clock in
   js/core/data.js + js/core/content.js. This file adds, through prototype / method wraps only:
   - Shiny fish (FishingScene): now and then a sparkling rare fish from the zone's pool (season / time /
     weather gated by fishAvailable) swims across the water. 「发现一条闪闪的！」 + a soft chime. A cast that
     lands near it lures it to the bait (SHINY.lure chance to hook that species). About one per 10–15 casts
     of fishing time (fights and the catch card don't count).
   - Per-fish credit (TankScene): a tank drop floats 「+N 来自 小橘」 over the fish that dropped it.
   - Market forecast: tomorrow's notable market (龟婆婆) on the day summary card, the weather popover and a
     morning toast for today.
   - 章鱼店长 reacts to how much you've bought (1.0's shopkeeper did): milestone lines after a purchase and
     tiered greeting / chat lines.
   - 珍珠礼服: the pearl shop's old 「外观皮肤 · 敬请期待」 slot now sells a wardrobe-only garment.
   State: gs.revival = { v, shopBuys, shopSpent, shinySeen, shinyHooked, shinyCaught } — saved through the
   SaveSystem hook pattern of js/day.js (old saves load with zeros).
   ========================================================================== */
const SHINY = {
  first: [55, 85],      // s of fishing time before the first one can appear
  every: [80, 130],     // s of fishing time between sightings (a cast is ~7–9 s of that time)
  lure: 0.8,            // chance a cast that lands near it hooks that species
  speed: 16,            // it crosses the screen in about this many seconds
};
const SHOP_MILESTONES = { 1: '第一单生意！我要把这枚金币裱起来挂在墙上！', 5: '第五次光临啦！我八只手里有一只专门记着你的口味～', 10: '十次了！从今天起你就是本店的「常客」，八只手一起鼓掌！', 25: '二十五次！老顾客，下次进新货先给你留着！', 50: '五十次……我得给你做一块「贵宾」牌子，挂在第九排货架上！', 100: '一百次！整个商场都要改名叫「{name}的商场」了！' };
const SHOP_TIERS_LINES = {
  window: ['你常来看看却一次也没买过……没关系！看看也是一种支持！', '今天也只是看看吗？那我给你介绍一下，介绍不要钱～',
    '只看不买也没关系，看多了总会心动的嘛～', '你今天已经摸了三样东西了，下一步就是买啦！'], // V7-W dialogue
  new: ['又来照顾生意啦？上次买的东西好用吗？', '新顾客变熟客，只差几次光临哦！',
    '你第一次买东西的样子我还记得，可紧张了！', '用得好就再来，用得不好……也再来，我给你换！'], // V7-W dialogue
  regular: ['老样子？我已经伸手去拿了！', '常客来了！给你的那份我早就备好啦。', '你买的东西我都记着呢，八只手，八本账！',
    '常客专属笑容！八只手同时比心！', '你一进门我就知道你要什么，信不信？'], // V7-W dialogue
  vip: ['贵宾驾到！八只手同时为你服务！', '你是全镇买得最多的猫，鲨老板都没你买得多！', '老顾客，今天要不要看看新上的货？先给你看！',
    '我给你记了一本专门的账，封面上画着你的脸！', '贵宾通道已开启！……就是我让开一条路。'], // V7-W dialogue
  legend: ['{name}！我开店这么多年，没见过这么爱逛商场的猫！', '你买过的东西能堆满我半个仓库了，谢谢你一直照顾我的生意～',
    '我在店门口立块牌子吧：「{name}常来的店」！', '你是本店的传说！八只手鼓掌：啪啪啪啪啪啪啪啪！'], // V7-W dialogue
};

const Revival = {
  st(gs = typeof Game !== 'undefined' ? Game.state : null) {
    if (!gs) return null;
    const r = gs.revival && typeof gs.revival === 'object' && !Array.isArray(gs.revival) ? gs.revival : (gs.revival = {});
    r.v = 1;
    for (const k of ['shopBuys', 'shopSpent', 'shinySeen', 'shinyHooked', 'shinyCaught']) r[k] = Math.max(0, Math.floor(Number(r[k]) || 0));
    return r;
  },

  /* ---------- market forecast (game days) ---------- */
  /** The notable market news for a game day, from 龟婆婆: { text, cat, f, kind: 'hot' | 'rise' | 'cold' | 'flat' }. */
  marketNews(day, when = '明天') {
    if (typeof MARKET_CATS === 'undefined' || typeof getMarketCatFactor !== 'function') return null;
    const rows = Object.entries(MARKET_CATS).map(([k, c]) => ({ k, name: c.name, f: getMarketCatFactor(k, day), prev: getMarketCatFactor(k, Math.max(1, day - 1)) }));
    const best = rows.slice().sort((a, b) => b.f - a.f)[0], rise = rows.slice().sort((a, b) => (b.f - b.prev) - (a.f - a.prev))[0];
    if (best.f >= 1.35) return { kind: 'hot', cat: best.k, f: best.f, text: `龟婆婆：${when}${best.name}能卖好价（×${best.f.toFixed(2)}）` };
    if (rise.f - rise.prev >= 0.15) return { kind: 'rise', cat: rise.k, f: rise.f, text: `龟婆婆：${rise.name}的行情${when === '今天' ? '' : when}在往上走（×${rise.f.toFixed(2)}）` };
    if (rows.every(r => r.f <= 0.9)) return { kind: 'cold', cat: best.k, f: best.f, text: `龟婆婆：${when}鱼价都不高，鱼先养在缸里吧` };
    return { kind: 'flat', cat: best.k, f: best.f, text: `龟婆婆：${when}行情平平，${best.name}稍好一点（×${best.f.toFixed(2)}）` };
  },

  /* ---------- 章鱼店长 knows his regulars ---------- */
  shopTier(gs) {
    const r = this.st(gs), n = r ? r.shopBuys : 0;
    if (!n) return (typeof NPC !== 'undefined' && (NPC.rec('octopus', gs).visits || 0) >= 4) ? 'window' : null;
    return n >= 50 ? 'legend' : n >= 20 ? 'vip' : n >= 5 ? 'regular' : 'new';
  },
  _fmt(s) { return String(s || '').replace(/\{name\}/g, Game.state?.player?.name || '团子'); },
  /** A purchase went through: count it, and the shopkeeper says something (always on a milestone). */
  onShopBuy(price, what) {
    const r = this.st(); if (!r) return;
    r.shopBuys++; r.shopSpent += Math.max(0, Math.round(Number(price) || 0));
    const ms = SHOP_MILESTONES[r.shopBuys];
    const pool = SHOP_TIERS_LINES[this.shopTier()] || [];
    const line = ms || (Math.random() < 0.4 && pool.length ? pool[Math.floor(Math.random() * pool.length)] : null);
    Game._requestAutosave?.();
    if (!line || typeof NPC === 'undefined') return;
    NPC._cur.octopus = this._fmt(line);
    try { if (document.querySelector('.npc-card[data-npc="octopus"]')) NPC._say('octopus', ms ? 'happy' : 'talk'); } catch (e) { /* card not mounted */ }
    if (ms && r.shopBuys >= 10) NPC._floatHeart?.('octopus', `第 ${r.shopBuys} 单`);
    GameBus.emit('shop:milestone', r.shopBuys, what);
  },
};

/* ---------- save / load gs.revival (pattern of js/day.js) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.revival) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.revival = JSON.parse(JSON.stringify(gs.revival)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('V5-O save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const rv = data && data.revival && typeof data.revival === 'object' && !Array.isArray(data.revival) ? data.revival : null;
    const d = origMigrate.call(this, data);
    Game._v5oPending = rv;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._v5oPending; this._v5oPending = null;
    if (gs) { gs.revival = pend ? JSON.parse(JSON.stringify(pend)) : {}; Revival.st(gs); }
    return r;
  };
  const origNew = Game.newGame;
  Game.newGame = function () { this._v5oPending = null; return origNew.apply(this, arguments); };
})();

/* ==========================================================================
   Shiny rare fish in rod fishing
   ========================================================================== */
if (typeof FishingScene !== 'undefined') {
  const P = FishingScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, a); }; };
  const rr = ([a, b]) => a + Math.random() * (b - a);
  const COUNTS = new Set(['idle', 'charge', 'cast', 'wait', 'reel', 'lost']); // fishing time (not fights / the catch card)

  Object.assign(P, {
    /** The species a sighting can be: rares of this zone that can bite now (uncommons if the zone has none). */
    _shinyPool() {
      const zone = this.zone, ctx = typeof fishSpawnContext === 'function' ? fishSpawnContext(zone.id) : null;
      const ok = id => { const d = FISH_TYPES[id]; return d && d.catchable && (!ctx || typeof fishAvailable !== 'function' || fishAvailable(id, ctx)); };
      const ids = zone.fishPool.filter(ok);
      let pool = ids.filter(id => FISH_TYPES[id].rarity === 'rare');
      if (!pool.length) pool = ids.filter(id => FISH_TYPES[id].rarity === 'uncommon');
      return pool;
    },
    _shinyOff() { return !!(this._boss || (typeof IceFish !== 'undefined' && IceFish.on && IceFish.on(this))); },
    /** Send a shiny across now (tests can pass a type). Returns the fish or null. */
    spawnShiny(typeId) {
      const G = this._geo(), pool = typeId ? [typeId] : this._shinyPool(); if (!pool.length) return null;
      const def = FISH_TYPES[pool[Math.floor(Math.random() * pool.length)]]; if (!def) return null;
      const f = this._makeFish(def, 0.8);
      f._shiny = true; f.birthScale = Math.max(0.7, f.birthScale);
      const fromRight = Math.random() < 0.5, dir = fromRight ? -1 : 1;
      f.x = fromRight ? G.W + 70 : -70;
      f.baseY = G.waterY + (G.floorY - G.waterY) * (0.32 + Math.random() * 0.36); f.y = f.baseY;
      f.vx = dir * Math.max(30, (G.W + 140) / SHINY.speed);
      f.facing = f.targetFacing = dir; f.flipT = 1;
      this.ambient.push(f);
      this._shinyFish = f;
      this.stats.shiny = (this.stats.shiny || 0) + 1;
      const r = Revival.st(this.gs); if (r) r.shinySeen++;
      this._floater('发现一条闪闪的！', Math.max(90, Math.min(G.W - 90, G.W * (fromRight ? 0.72 : 0.28))), f.baseY - 44, '#ffe08a', G.W < 640 ? 18 : 21, 2.2, 'pop');
      try { AudioManager._seq?.([[0, 'bell', 88, 0.6, 0.05], [0.12, 'bell', 93, 0.6, 0.045], [0.24, 'bell', 97, 0.9, 0.04]]); } catch (e) { /* audio is optional */ }
      GameBus.emit('fishing:shiny', def.id);
      return f;
    },
    /** The shiny swimming right now (null once it has left or taken the bait). */
    shinyNow() { const f = this._shinyFish; return f && this.ambient.includes(f) ? f : null; },
  });

  wrap('update', function (o, a) {
    const r = o.apply(this, a), dt = a[0] || 0;
    if (!this._shinyT) this._shinyT = { clock: 0, next: rr(SHINY.first) };
    const S = this._shinyT;
    if (this._shinyFish && !this.ambient.includes(this._shinyFish)) this._shinyFish = null;
    if (COUNTS.has(this.state) && !this._shinyOff()) S.clock += dt;
    if (S.clock >= S.next && !this._shinyFish && this.state !== 'reveal' && this.state !== 'fight') {
      S.clock = 0; S.next = rr(SHINY.every);
      if (!this._shinyOff()) this.spawnShiny();
    }
    return r;
  });
  // a cast that lands near it: it turns toward the bait
  wrap('_landBobber', function (o, a) {
    const r = o.apply(this, a);
    const f = this.shinyNow(), b = this.bobber; this._shinyLure = null;
    if (f && b && !this.debugSpecies) {
      const G = this._geo(), R = Math.max(110, G.W * 0.12), dx = b.x - f.x, toward = Math.sign(dx) === Math.sign(f.vx);
      if (Math.abs(dx) <= R || (toward && Math.abs(dx) <= R + Math.abs(f.vx) * 2.5)) {
        this._shinyLure = f;
        this._noticeAt = Math.min(this._noticeAt, this.t + 0.7 + Math.random() * 0.6);
        this._floater('闪闪的鱼注意到鱼饵了！', b.x, b.y - 56, '#ffe08a', 15, 1.6);
      }
    }
    return r;
  });
  // …and (most of the time) it is the one that bites
  wrap('_notice', function (o, a) {
    const f = this._shinyLure; this._shinyLure = null;
    const boss = typeof BossFight !== 'undefined' && BossFight.retryDef(this);
    if (!f || !this.ambient.includes(f) || this.debugSpecies || boss || Math.random() >= SHINY.lure) return o.apply(this, a);
    this.debugSpecies = f.type;
    let r; try { r = o.apply(this, a); } finally { this.debugSpecies = null; }
    const bt = this.biter;
    if (bt && bt.type === f.type) {
      bt.x = f.x; bt.y = bt.baseY = f.y; bt.birthScale = f.birthScale; bt._shiny = true;
      bt.facing = bt.targetFacing = f.facing; bt.flipT = 1; bt._spd = Math.max(140, bt._spd);
      this.ambient.splice(this.ambient.indexOf(f), 1); this._shinyFish = null;
      this.stats.shinyHooked = (this.stats.shinyHooked || 0) + 1;
      const rv = Revival.st(this.gs); if (rv) rv.shinyHooked++;
    }
    return r;
  });
  wrap('_commitCatch', function (o, a) {
    const fish = a[0], r = o.apply(this, a);
    if (fish && fish._shiny) { const rv = Revival.st(this.gs); if (rv) rv.shinyCaught++; this.stats.shinyCaught = (this.stats.shinyCaught || 0) + 1; }
    return r;
  });
  // sparkle orbit + a warm glow (drawn with the fish, in the water)
  wrap('_drawFishAt', function (o, a) {
    const [ctx, f, , G] = a;
    if (!f || !f._shiny || !G) return o.apply(this, a);
    const t = this.t, s = G.vs * (a[5] || 1), R = (f.def.size.w * 0.5 * (f.birthScale || 0.7) + 14) * s;
    ctx.save();
    const g = ctx.createRadialGradient(f.x, f.y, R * 0.2, f.x, f.y, R * 1.5);
    g.addColorStop(0, 'rgba(255,236,160,0.32)'); g.addColorStop(1, 'rgba(255,236,160,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, R * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    const r = o.apply(this, a);
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const ang = t * 1.6 + i * Math.PI / 3, rx = R * 1.05, ry = R * 0.62;
      const x = f.x + Math.cos(ang) * rx, y = f.y + Math.sin(ang) * ry, k = 0.5 + 0.5 * Math.sin(t * 5 + i * 1.7), sz = (2 + 2.6 * k) * Math.max(0.9, s);
      ctx.globalAlpha = 0.45 + 0.55 * k; ctx.fillStyle = i % 2 ? '#fff6c8' : '#ffe08a';
      ctx.beginPath(); ctx.moveTo(x, y - sz * 2); ctx.lineTo(x + sz * 0.45, y - sz * 0.45); ctx.lineTo(x + sz * 2, y); ctx.lineTo(x + sz * 0.45, y + sz * 0.45);
      ctx.lineTo(x, y + sz * 2); ctx.lineTo(x - sz * 0.45, y + sz * 0.45); ctx.lineTo(x - sz * 2, y); ctx.lineTo(x - sz * 0.45, y - sz * 0.45); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return r;
  });
}

/* ==========================================================================
   Per-fish credit in the tank: 「+N 来自 小橘」 over the fish that dropped it
   ========================================================================== */
if (typeof TankScene !== 'undefined') {
  const P = TankScene.prototype;
  P._v5oCredit = function (f, kind, n) {
    const L = this._v5oCr || (this._v5oCr = []);
    const name = typeof fishDisplayName === 'function' ? fishDisplayName(f) : (f.def && f.def.name) || '';
    L.push({ f, kind, n, name, t: 0, life: 2.4 });
    if (L.length > 6) L.shift();
    this.v5oLastCredit = { id: f.id, kind, n, name, text: `+${n} ${kind === 'pearl' ? '珍珠 ' : ''}来自 ${name}` };
  };
  const origGlass = P._p7Glass;
  P._p7Glass = function (ctx) {
    const r = origGlass.apply(this, arguments);
    const L = this._v5oCr; if (!L || !L.length) return r;
    const dt = 1 / 60;
    ctx.save();
    ctx.textBaseline = 'middle';
    for (const c of L) {
      c.t += dt;
      const u = c.t / c.life, f = c.f, alive = this.gs.tankFish.includes(f);
      if (alive) { c.x = f.x; c.y = f.y - (f.def.size.h * 0.5 * Math.max(0.6, f.birthScale || 0.6)) - 16; }
      if (c.x == null) continue;
      const x = c.x, y = c.y - u * 26, a = u < 0.12 ? u / 0.12 : u > 0.75 ? Math.max(0, (1 - u) / 0.25) : 1;
      ctx.globalAlpha = a;
      ctx.font = 'bold 14px "PingFang SC","Microsoft YaHei",sans-serif';
      const num = `+${c.n}`, tail = ` 来自 ${c.name}`, wNum = ctx.measureText(num).width, wTail = ctx.measureText(tail).width;
      const icoR = 6.5, w = icoR * 2 + 4 + wNum + wTail, x0 = Math.max(6, Math.min(this.W - w - 6, x - w / 2));
      // backing pill so it reads over any water colour
      ctx.fillStyle = 'rgba(7,22,36,0.55)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0 - 7, y - 12, w + 14, 24, 12); else ctx.rect(x0 - 7, y - 12, w + 14, 24); ctx.fill();
      // the coin (or pearl), drawn
      const cx = x0 + icoR, cy = y;
      if (c.kind === 'pearl') {
        const g = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, icoR); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#f2c8e4');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, icoR, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#e0a62a'; ctx.beginPath(); ctx.arc(cx, cy, icoR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(cx, cy, icoR - 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(160,100,10,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx, cy - 3); ctx.lineTo(cx, cy + 3); ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = c.kind === 'pearl' ? '#ffd6f0' : '#ffd43b'; ctx.fillText(num, x0 + icoR * 2 + 4, y);
      ctx.fillStyle = '#eaf6f7'; ctx.fillText(tail, x0 + icoR * 2 + 4 + wNum, y);
    }
    ctx.restore();
    this._v5oCr = L.filter(c => c.t < c.life);
    return r;
  };
}

/* ==========================================================================
   Market news: day summary (tomorrow), weather popover (tomorrow), morning toast (today)
   ========================================================================== */
(() => {
  if (typeof UIManager === 'undefined') return;
  const origSum = UIManager.showDaySummary;
  UIManager.showDaySummary = function (sum) {
    const r = origSum.apply(this, arguments);
    try {
      const card = document.querySelector('#p5-modal .p5-summary'), n = sum && Revival.marketNews(sum.tomorrowDay || sum.day + 1, '明天');
      if (card && n && !card.querySelector('.v5o-ds-market')) {
        const after = card.querySelector('.evg-ds-next') || card.querySelector('.ds-tomorrow');
        const html = `<div class="v5o-ds-market v5o-${n.kind}">${typeof Portraits !== 'undefined' ? `<span class="v5o-face" style="background:${Portraits.BG.turtle || '#e7f1df'}">${Portraits.svg('turtle', { size: 30, mood: n.kind === 'hot' ? 'happy' : 'neutral' })}</span>` : ''}<span>${_esc(n.text)}</span>${n.kind === 'hot' || n.kind === 'rise' ? icon('up', 16) : n.kind === 'cold' ? icon('down', 16) : ''}</div>`;
        if (after) after.insertAdjacentHTML('afterend', html);
      }
    } catch (e) { console.warn('V5-O summary', e); }
    return r;
  };
  const origEnv = UIManager._updateEnvStrip;
  UIManager._updateEnvStrip = function (...a) {
    const r = origEnv.apply(this, a);
    try {
      const pop = document.getElementById('env-pop');
      if (Game.state && Game.state.clock && pop && !pop.classList.contains('hidden') && !pop.querySelector('.v5o-env-market')) {
        const n = Revival.marketNews(Game.state.clock.day + 1, '明天');
        if (n) pop.insertAdjacentHTML('beforeend', `<div class="env-pop-note v5o-env-market">${icon(n.kind === 'cold' ? 'down' : n.kind === 'flat' ? 'flat' : 'up', 14)}${_esc(n.text)}</div>`);
      }
    } catch (e) { /* popover is optional */ }
    return r;
  };
  if (typeof GameBus !== 'undefined') GameBus.on('day:start', c => {
    setTimeout(() => {
      try {
        if (!Game.state || Game._sleeping) return;
        const n = Revival.marketNews(Game.state.clock.day, '今天');
        if (n && (n.kind === 'hot' || n.kind === 'rise')) Game.notify(n.text, 'info');
      } catch (e) { /* */ }
    }, 3200);
  });
})();

/* ==========================================================================
   章鱼店长 remembers how much you buy (1.0's shopkeeper changed lines with your purchases)
   ========================================================================== */
(() => {
  if (typeof Game === 'undefined') return;
  const track = (name, priceOf, coinKey) => {
    const o = Game[name]; if (typeof o !== 'function') return;
    Game[name] = function (id, ...rest) {
      const gs = this.state, before = gs ? (coinKey === 'pearls' ? gs.pearls || 0 : gs.coins) : 0;
      const r = o.call(this, id, ...rest);
      const after = gs ? (coinKey === 'pearls' ? gs.pearls || 0 : gs.coins) : 0;
      if (gs && after < before) { try { Revival.onShopBuy(coinKey === 'pearls' ? 0 : before - after, id); } catch (e) { console.warn('V5-O shop', e); } }
      return r;
    };
  };
  track('buyShopItem', null, 'coins');
  track('buyShopItemPearl', null, 'pearls');
  if (typeof Wardrobe !== 'undefined' && Wardrobe.buy) {
    const ob = Wardrobe.buy;
    Wardrobe.buy = function (id) { const gs = this.gs(), before = gs ? gs.coins : 0, r = ob.apply(this, arguments); if (r && gs) Revival.onShopBuy(before - gs.coins, id); return r; };
  }
  if (typeof NPC !== 'undefined') {
    const ol = NPC.line;
    NPC.line = function (id, kind = 'talk') {
      if (id === 'octopus' && kind !== 'first') {
        const tier = Revival.shopTier(), pool = tier && SHOP_TIERS_LINES[tier];
        if (pool && Math.random() < (kind === 'greet' ? 0.45 : 0.35)) return Revival._fmt(this._pick(pool, this._cur[id]));
      }
      return ol.apply(this, arguments);
    };
  }
})();

/* ==========================================================================
   珍珠礼服 — the pearl shop's old 「外观皮肤」 placeholder, now a wardrobe-only garment
   ========================================================================== */
(() => {
  if (typeof WARDROBE_ITEMS === 'undefined' || typeof Wardrobe === 'undefined') return;
  if (!WARDROBE_BY_ID.pearlgown) {
    const it = { id: 'pearlgown', slot: 'body', name: '珍珠礼服', desc: '缀满小珍珠的白色礼服，配淡紫腰带和珍珠项链。', unlock: { pearlShop: 15 }, look: { main: '#f8f4fb', dark: '#d8cde6', trim: '#b99ae0', pat: 'pearl' } };
    WARDROBE_ITEMS.push(it); WARDROBE_BY_ID[it.id] = it;
  }
  const oh = Wardrobe.hint;
  Wardrobe.hint = function (it) { return it && it.unlock && it.unlock.pearlShop ? `商场「珍珠」${it.unlock.pearlShop} 珍珠` : oh.apply(this, arguments); };
  if (typeof CatWear !== 'undefined' && CatWear.garment && !CatWear.garment.pearlgown) {
    CatWear.garment.pearlgown = function (g, A) {
      const K = Cat.kit, W = A.G, dy = A.dy, LW = A.LW, s = A.seam, P = A.tp;
      K.fill(g, P, W.main);
      g.save(); K.trace(g, P); g.clip();
      g.fillStyle = K.rgba(W.dark, 0.75); g.beginPath(); g.ellipse(22 + A.yaw * 2, -34 + dy, 11, 32, 0.12, 0, Math.PI * 2); g.fill();
      K.fill(g, [[-32, -31 + dy], [32, -31 + dy], [32, -26 + dy], [-32, -26 + dy]], W.trim); // sash
      for (const [x, y] of [[-12, -47], [7, -41], [-5, -20], [13, -16], [-17, -14], [11, -52], [-2, -36]]) K.fill(g, K.oval(x + A.yaw * 2, y + dy, 1.3, 1.3, 0, 10), '#ffffff');
      g.restore();
      A.I(g, P, LW, { closed: true, seed: 97 });
      if (A.view !== 'side') for (let i = 0; i < 7; i++) { const u = i / 6, b = K.oval(s - 10 + 20 * u, -58 + dy + Math.sin(u * Math.PI) * 6, 1.8, 1.8, 0, 10); K.fill(g, b, '#fdfbff'); A.I(g, b, LW * 0.3, { closed: true, jit: 0 }); }
    };
  }
  // buying the slot puts the gown in the wardrobe
  const ob = Game.buyShopItemPearl;
  Game.buyShopItemPearl = function (id) {
    const before = this.state?.inventory?.[id] || 0, r = ob.apply(this, arguments);
    if (id === 'skin_slot' && (this.state?.inventory?.[id] || 0) > before) Wardrobe.grant('pearlgown', '去家里的衣柜换上吧');
    return r;
  };
  if (typeof GameBus !== 'undefined') GameBus.on('life:ready', () => { try { const gs = Game.state; if (gs && gs.inventory && gs.inventory.skin_slot > 0) Wardrobe.grant('pearlgown', '', true); } catch (e) { /* */ } });
})();
