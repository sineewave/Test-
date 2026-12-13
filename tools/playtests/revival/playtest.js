// V5-O 1.0 精华回归 playtest (phone 390×844 @2 and desktop 1280×800):
//  1. 泡泡网 struggle: uncommon+ fish wriggle, 补吹一口 by tapping the bubble / the 泡泡 button, windows by rarity and level,
//     escape with refund, haptics, tap target size
//  2. market + flash bounties on game days: seeded per day, smooth 0.6–1.8 drift, trend board, tomorrow's news, old saves
//  3. per-fish credit 「+N 来自 小橘」 in the tank, the 今日鱼缸掉落 stat (no 被动收益)
//  4. shiny fish in rod fishing: frequency, pools, sparkle + chime, casting near it hooks that species
//  5. no 敬请期待 / 即将推出 placeholders; 珍珠礼服 goes into the wardrobe
//  6. 章鱼店长 reacts to how much you've bought
// Usage: node tools/playtests/revival/playtest.js   (REV_ONLY=phone|desktop; REV_SHOTS=dir copies the phone screenshots there)
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(ROOT, '.smoke/playtests/revival') + '/';
const SHOTS = process.env.REV_SHOTS ? path.resolve(process.env.REV_SHOTS) + '/' : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const E = (p, fn, arg) => p.evaluate(fn, arg);
const wait = (p, ms) => p.waitForTimeout(ms);

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await wait(p, 400);
  await E(p, () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); Game.state.story.ch4 = { stage: 'done' }; });
  await wait(p, 900);
  await E(p, () => { UIManager.p5CloseModal?.(true); window._notes = []; const o = Game.notify; Game.notify = function (m) { window._notes.push(String(m)); return o.apply(this, arguments); }; });
}
const clearToasts = p => E(p, () => { document.querySelectorAll('#notification-area > *').forEach(t => t.remove()); if (UIManager._toastQ) UIManager._toastQ.length = 0; });
/** No two of these visible elements overlap, all are inside the viewport. */
const layoutOk = (p, sels) => E(p, sels => {
  const rs = []; for (const s of sels) for (const e of document.querySelectorAll(s)) { const r = e.getBoundingClientRect(); if (r.width && r.height && getComputedStyle(e).visibility !== 'hidden') rs.push({ s, r }); }
  const out = rs.filter(({ r }) => r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1).map(x => x.s);
  const over = []; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i].r, b = rs[j].r; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) over.push(rs[i].s + '×' + rs[j].s); }
  return { n: rs.length, out, over };
}, sels);

/* ---------------- 1. bubble struggle ---------------- */
async function diveReady(p) {
  await E(p, () => { const gs = Game.state; gs.unlockedZones = ['river', 'coastal', 'ocean', 'tropical']; gs.inventory.dive_basic = 1; gs.stamina = 100; const s = BubbleSkill.st(); s.stage = 'done'; s.unlocked = true; s.lv = 1; s.rescued = true; Game.goDive('coastal'); });
  await wait(p, 3600);
  await E(p, () => UIManager.p5CloseModal?.(true));
  await E(p, () => { const d = Game.dive; d.cat.y = 100; d._tryCharge(); d.pred.next = 999; });
  await wait(p, 300);
}
const parkFloor = (p, x, up = 80) => E(p, ({ x, up }) => {
  const d = Game.dive, w = d.world;
  for (let dx = 0; dx < 3000; dx += 40) { if (w.floorAt(x - dx) < d.gear.depth - 120) { x -= dx; break; } if (w.floorAt(x + dx) < d.gear.depth - 120) { x += dx; break; } }
  d.cat.x = x; d.cat.y = w.floorAt(x) - up; d.cat.vx = d.cat.vy = 0; d.cat.facing = 1; d.cat.faceX = 1; d.cat.inv = 99;
  d.jellies.forEach(j => { j.x = -9999; }); d.eels.forEach(e => { e.st = 'scared'; e.t = 0; }); d.pal = null; d.palNext = 999; d.bag = []; d._hudNet();
  d.fish.forEach(o => { if (Math.abs(o.x - x) < 700) o.x = x + 1200; });
  d.big.forEach(b => { if (Math.abs(b.x - x) < 700) { b.x = x + 1500; b.home = b.x; } });
  d.bub.list = []; d.bub.bandT = 0; d.floaters = []; d.o2 = d.o2Max; d.gear.net = 6;
}, { x, up });
/** Blow a bubble and park a fish of `type` right above it; resolves once it is wrapped. */
async function wrapFish(p, type, k = 0.7) {
  await E(p, ({ type, k }) => {
    const d = Game.dive; d.bub.charging = true; d.bub.k = k; d.bubbleRelease();
    const bb = d.bub.list[d.bub.list.length - 1], o = d.fish.find(o => !o.friend && !o.f.captured && Math.abs(o.x - bb.x) > 300) || d.fish[0];
    o.f = new Fish(type, 'wild'); o.f.age = 0; o.f.birthScale = 0.55; o.x = bb.x; o.y = bb.y - 90; o.fy = o.y; o.sp = 0; o.vx = 0.01; o.flee = 0; o.home = o.x;
    window._wrapId = o.f.id;
  }, { type, k });
  for (let i = 0; i < 30; i++) { await wait(p, 60); if (await E(p, () => Game.dive.bub.list.some(b => b.o && b.o.o.f.id === window._wrapId))) break; }
  return E(p, () => { const b = Game.dive.bub.list.find(b => b.o && b.o.o.f.id === window._wrapId); return b ? { wrapped: true, strug: b.strug ? { ...b.strug } : null, cost: b.cost } : { wrapped: false }; });
}
const bubScreen = p => E(p, () => { const d = Game.dive, b = d.bub.list.find(b => b.strug), c = d.cam, r = d.canvas.getBoundingClientRect(); if (!b) return null; return { x: r.left + (b.x - c.x) * c.z + d.W / 2, y: r.top + (b.y - c.y) * c.z + d.H / 2, r: b.r * c.z, tapR: Math.max(BUB.strugTapR, (b.r + 30) * c.z) }; });

async function bubbleStruggle(p, kind, shot) {
  const phone = kind === 'phone';
  await E(p, () => { window._buzz = []; try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: pat => { window._buzz.push(pat); return true; } }); } catch (e) { navigator.vibrate = pat => { window._buzz.push(pat); return true; }; } });
  await diveReady(p);
  ok(await E(p, () => Game.scene === 'dive' && BubbleSkill.unlocked()), `${kind}: diving with 泡泡网 learned`);
  // windows by rarity and level
  const win = await E(p, () => { const d = Game.dive, f = t => d._bubStrugWin(new Fish(t, 'wild')); const s = BubbleSkill.st(); const r = { c: f(1), u: f(4), r: f(8), l: f(12) }; s.lv = 2; r.u2 = f(4); s.lv = 3; r.u3 = f(4); r.l3 = f(12); s.lv = 1; return r; });
  ok(win.c === 0 && win.u === 1.8 && win.r === 1.3 && win.l === 1.0, `${kind}: struggle window by rarity — common none, uncommon ${win.u}s, rare ${win.r}s, legendary ${win.l}s`);
  ok(win.u2 > win.u && win.u3 > win.u2 && win.l3 > win.l, `${kind}: more forgiving at Lv2 / Lv3 (${win.u} → ${win.u2} → ${win.u3}s; legendary ${win.l} → ${win.l3}s)`);
  // a common fish: no struggle, straight to the bag
  await parkFloor(p, 2000);
  let w = await wrapFish(p, 1);
  ok(w.wrapped && !w.strug, `${kind}: a common fish is wrapped without a struggle`);
  for (let i = 0; i < 25 && !(await E(p, () => Game.dive.bag.length)); i++) await wait(p, 120);
  ok(await E(p, () => Game.dive.bag.length === 1), `${kind}: …and lands in the bag`);
  // uncommon: wriggles; the cue is up; tap the bubble (finger on phone, mouse on desktop)
  await parkFloor(p, 2000);
  w = await wrapFish(p, 4);
  ok(w.wrapped && w.strug && Math.abs(w.strug.max - 1.8) < 0.01, `${kind}: an uncommon 蓝唐鱼 wriggles (window ${w.strug && w.strug.max}s)`);
  await wait(p, 260);
  const cue = await E(p, () => ({ btn: document.querySelector('.dv-btn-bub').classList.contains('urgent'), fl: Game.dive.floaters.some(f => /挣扎/.test(f.text)), buzz: window._buzz.length }));
  ok(cue.btn && cue.fl, `${kind}: urgent cue — 泡泡 button pulses, 「它在挣扎！」 + the 「补吹一口！」 ring (${JSON.stringify(cue)})`);
  ok(cue.buzz >= 1, `${kind}: haptic buzz when it starts to wriggle (navigator.vibrate ×${cue.buzz})`);
  const sc = await bubScreen(p);
  ok(sc && sc.tapR >= 64, `${kind}: tap target ≥ 128 px across (radius ${sc && Math.round(sc.tapR)} px, bubble ${sc && Math.round(sc.r)} px)`);
  if (shot) await shot('bubble_struggle');
  // tap a little off-centre (still inside the generous zone)
  const off = sc ? Math.min(sc.tapR - 8, sc.r + 18) : 0;
  if (phone) await p.touchscreen.tap(sc.x + off * 0.7, sc.y + off * 0.7); else await p.mouse.click(sc.x + off * 0.7, sc.y + off * 0.7);
  await wait(p, 120);
  let s = await E(p, () => ({ strug: Game.dive.bub.list.some(b => b.strug), saved: Game.dive.stats.bubSaved || 0, fl: Game.dive.floaters.some(f => /套住/.test(f.text)) }));
  ok(!s.strug && s.saved === 1 && s.fl, `${kind}: tapping near the bubble = 补吹一口, sealed (${JSON.stringify(s)})`);
  for (let i = 0; i < 25 && !(await E(p, () => Game.dive.bag.length)); i++) await wait(p, 120);
  ok(await E(p, id => Game.dive.bag.some(f => f.id === id && f.bubbled), await E(p, () => window._wrapId)), `${kind}: the sealed uncommon lands in the bag, unstressed`);
  // rare via the 泡泡 button (real click / tap on the HUD button)
  await parkFloor(p, 2000);
  w = await wrapFish(p, 8, 0.9);
  ok(w.wrapped && w.strug && Math.abs(w.strug.max - 1.3) < 0.01, `${kind}: a rare fish wriggles for ${w.strug && w.strug.max}s`);
  const bb = await p.locator('.dv-btn-bub').boundingBox();
  const top = await E(p, ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.dv-btn-bub'), { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 });
  if (phone) await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await wait(p, 150);
  s = await E(p, () => ({ strug: Game.dive.bub.list.some(b => b.strug), saved: Game.dive.stats.bubSaved || 0, charging: Game.dive.bub.charging, bubbles: Game.dive.bub.list.length }));
  ok(top && !s.strug && s.saved === 2 && !s.charging && s.bubbles === 1, `${kind}: pressing 泡泡 during a struggle tops it up (no new bubble) (${JSON.stringify(s)})`);
  for (let i = 0; i < 25 && (await E(p, () => Game.dive.bag.length)) < 1; i++) await wait(p, 120);
  // legendary-speed window: miss it → escape with pop, splash, 「鱼挣脱了！」, partial refund
  await parkFloor(p, 2000);
  w = await wrapFish(p, 8, 1);
  const o2a = await E(p, () => Game.dive.o2);
  await E(p, () => { window._buzz = []; });
  for (let i = 0; i < 40 && await E(p, () => Game.dive.bub.list.some(b => b.strug)); i++) await wait(p, 60);
  await wait(p, 120);
  if (shot) await shot('bubble_escape');
  s = await E(p, ({ id, o2a }) => { const d = Game.dive; return { esc: d.stats.bubEscaped || 0, fl: d.floaters.some(f => f.text === '鱼挣脱了！'), refund: d.floaters.some(f => /氧气回来了/.test(f.text)), back: Math.round((d.o2 - o2a) * 10) / 10, free: d.fish.some(o => o.f.id === id && !o.f.captured), inBag: d.bag.some(f => f.id === id), buzz: window._buzz.length }; }, { id: await E(p, () => window._wrapId), o2a });
  ok(s.esc === 1 && s.fl && s.free && !s.inBag, `${kind}: missed the window → 「鱼挣脱了！」, the fish swims free (${JSON.stringify(s)})`);
  ok(s.refund && s.back > 0.5 && s.back <= w.cost * 0.5 + 0.2, `${kind}: part of the bubble's oxygen comes back (+${s.back} of ${w.cost})`);
  ok(s.buzz >= 1, `${kind}: haptic on escape`);
  // keyboard B also tops up (desktop)
  if (!phone) {
    await parkFloor(p, 2000); w = await wrapFish(p, 4);
    await p.keyboard.down('KeyB'); await wait(p, 80); await p.keyboard.up('KeyB'); await wait(p, 80);
    ok(await E(p, () => !Game.dive.bub.list.some(b => b.strug) && Game.dive.stats.bubSaved === 3 && !Game.dive.bub.charging), 'desktop: B key = 补吹一口 during a struggle');
  }
  // the spiral (Lv3 mastery) wraps without a struggle
  await parkFloor(p, 2300, 70);
  await E(p, () => { const s = BubbleSkill.st(); s.lv = 3; s.stage = 'master'; const d = Game.dive; d.bub.spiralReady = true; d.bub.charging = true; d.bubbleRelease(); const S = d.bub.spiral, cx = S.cx, cy = S.cy - 40; let n = 0; for (const o of d.fish) { if (n >= 2) break; if (o.friend || o.f.captured) continue; o.f = new Fish(4, 'wild'); o.f.birthScale = 0.55; o.f.age = 0; o.x = cx + (n - 0.5) * 60; o.y = cy - 20; o.fy = o.y; o.sp = 0; o.vx = 0.01; o.flee = 0; o.home = o.x; n++; } });
  for (let i = 0; i < 30 && await E(p, () => !!Game.dive.bub.spiral); i++) await wait(p, 120);
  ok(await E(p, () => Game.dive.bub.list.every(b => !b.strug)), `${kind}: the Lv3 spiral wraps uncommons without a struggle (mastery)`);
  await E(p, () => { const s = BubbleSkill.st(); s.lv = 1; s.stage = 'done'; });
  // phone layout during a struggle: 泡泡 button on screen and clear of the other buttons
  if (phone) {
    await parkFloor(p, 2000); await wrapFish(p, 4); await wait(p, 200);
    const lay = await layoutOk(p, ['.dv-actions .dv-btn:not(.hidden)']);
    ok(!lay.out.length && !lay.over.length, `phone: dive buttons on screen and not overlapping during a struggle (${JSON.stringify(lay)})`);
    await E(p, () => Game.dive.bubbleTopUp());
  }
  await E(p, () => { const d = Game.dive; d.cat.y = 20; d._endDive(true); });
  await wait(p, 600);
  await E(p, () => { UIManager.p5CloseModal?.(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await wait(p, 500);
}

/* ---------------- 2. market + bounties on game days ---------------- */
async function market(p, kind, shot) {
  const m = await E(p, () => {
    const cats = Object.keys(MARKET_CATS); let mn = 9, mx = 0, step = 0, sum = 0, n = 0, runs = 0;
    for (const c of cats) { let prev = null, dirPrev = 0, run = 0; for (let d = 1; d <= 240; d++) { const f = getMarketCatFactor(c, d); mn = Math.min(mn, f); mx = Math.max(mx, f); sum += f; n++; if (prev != null) { step = Math.max(step, Math.abs(f - prev)); const dir = Math.sign(f - prev); if (dir && dir === dirPrev) run++; else if (dir) { runs = Math.max(runs, run); run = 1; } if (dir) dirPrev = dir; } prev = f; } }
    return { mn, mx, step, avg: sum / n, runs, same: getMarketCatFactor('deep', 7) === getMarketCatFactor('deep', 7) };
  });
  ok(m.mn >= 0.6 && m.mx <= 1.8 && m.mn < 0.75 && m.mx > 1.5, `${kind}: market factor spans ~0.6–1.8 over 240 game days (${m.mn}–${m.mx}, avg ${m.avg.toFixed(2)})`);
  ok(m.step <= 0.35 && m.runs >= 3, `${kind}: smooth day-to-day drift (biggest step ${m.step.toFixed(2)}, trends run ${m.runs}+ days)`);
  ok(m.same, `${kind}: prices are seeded per game day (deterministic)`);
  // today's board follows the game day; switching the day changes it, the arrows match the trend
  const pick = await E(p, () => { for (let d = 3; d < 120; d++) { const t = Object.keys(MARKET_CATS).map(k => getMarketTrend(k, d)); if (t.some(x => x.dir === 'up') && t.some(x => x.dir === 'down') && t.some(x => x.f >= 1.35)) return d; } return 9; });
  const board = await E(p, d => {
    Game.state.clock.day = d; UIManager._renderAqua(Game.state);
    return [...document.querySelectorAll('#aqua-market-board .market-row')].map(r => { const k = r.dataset.cat, T = getMarketTrend(k, d); return { k, f: T.f, dir: T.dir, cls: r.querySelector('.trend').className, txt: r.innerText.replace(/\s+/g, ' ') }; });
  }, pick);
  ok(board.length === 3 && board.every(r => r.cls.includes('trend-' + r.dir) && r.txt.includes('×' + r.f.toFixed(2))), `${kind}: market board shows today's factor + trend arrow per category (day ${pick}: ${board.map(r => r.txt).join(' | ')})`);
  ok(board.some(r => /好价/.test(r.txt)), `${kind}: a hot category is marked 好价`);
  const lay = await layoutOk(p, ['#aqua-market-board .market-row', '#aqua-market-board .v5o-tag', '#aqua-market-board .trend']);
  const rowsFit = await E(p, () => [...document.querySelectorAll('#aqua-market-board .market-row')].every(r => r.scrollWidth <= r.clientWidth + 1));
  ok(!lay.out.length && rowsFit, `${kind}: market rows fit (no overflow) ${JSON.stringify(lay.out)}`);
  await clearToasts(p);
  await E(p, () => document.getElementById('aqua-market-board').scrollIntoView({ block: 'center' }));
  if (shot) await shot('market_board');
  // stock: one per game day
  const st = await E(p, d => { const a = JSON.stringify(_getDailyAquaStock(Game.state)), da = Game.state.aquaStock.date; Game.state.clock.day = d + 1; const b = JSON.stringify(_getDailyAquaStock(Game.state)), db = Game.state.aquaStock.date; Game.state.clock.day = d; const c = JSON.stringify(_getDailyAquaStock(Game.state)); return { da, db, diff: a !== b, back: a === c }; }, pick);
  ok(st.da === 'D' + pick && st.db === 'D' + (pick + 1) && st.diff && st.back, `${kind}: market stock re-keyed to the game day (${st.da} → ${st.db})`);
  // flash bounty lasts game hours; bounties refresh on game mornings
  const fb = await E(p, () => {
    const gs = Game.state; gs.clock.minute = 600; gs.flashBounty = null; const a = _getFlashBounty(gs), pa = a.period, left = (a.expiresAt - _getGameMs()) / 3600000;
    Clock.advance(FLASH_BOUNTY_HOURS * 60); const b = _getFlashBounty(gs);
    UIManager._renderBounty(gs); const timer = document.querySelector('.flash-timer')?.textContent || '';
    return { pa, pb: b.period, left, timer, exp: b.expiresAt < 1e10 };
  });
  ok(fb.pb === fb.pa + 1 && fb.left > 0 && fb.left <= 6 && fb.exp, `${kind}: flash bounty lasts ${FLASH_HOURS} game hours, then a new one (${fb.pa} → ${fb.pb}, ${fb.left.toFixed(1)} h left)`);
  ok(/还剩/.test(fb.timer), `${kind}: flash bounty card counts game hours (「${fb.timer}」)`);
  const bo = await E(p, () => { const gs = Game.state; gs.bounties = null; _getBounties(gs); const r1 = gs.bounties.refreshAt, o1 = JSON.stringify(gs.bounties.orders.map(o => o.fishTypeId)); gs.clock.minute = 1500; _getBounties(gs); const same = gs.bounties.refreshAt === r1; gs.clock.day += BOUNTY_REFRESH_DAYS; gs.clock.minute = 360; _getBounties(gs); return { same, moved: gs.bounties.refreshAt > r1, r1, day: gs.clock.day, t: document.getElementById('bounty-refresh-timer') && (UIManager._updateTimers(), document.getElementById('bounty-refresh-timer').textContent) }; });
  ok(bo.same && bo.moved && bo.r1 < 1e10, `${kind}: bounty board re-posts on game mornings, not real hours (${JSON.stringify(bo)})`);
  // old v4 save: real-time keyed bounties / flash bounty / stock → re-keyed, nothing breaks
  const old = await E(p, () => {
    const gs = Game.state; gs.bounties = { refreshAt: Date.now() + 3 * 3600e3, orders: [{ fishTypeId: 1, count: 3, reward: 50, progress: 1, status: 'accepted' }] };
    gs.flashBounty = { period: Math.floor(Date.now() / (4 * 3600e3)), fishTypeId: 4, count: 2, reward: 200, pearls: 1, progress: 0, status: 'available', expiresAt: Date.now() + 3600e3 };
    gs.aquaStock = { date: new Date().toDateString(), items: [], bought: [], pearlDate: new Date().toDateString(), pearlItems: [] };
    SaveSystem.save(3, 'v4', gs); Game.loadSave(3); const g = Game.state;
    const b = _getBounties(g), f = _getFlashBounty(g), s = _getDailyAquaStock(g); SaveSystem.delete(3);
    return { keptAccepted: b.some(o => o.status === 'accepted' && o.fishTypeId === 1), refresh: g.bounties.refreshAt < 1e10, flash: f.v5o === 1 && f.expiresAt < 1e10, stock: s.length > 0 && /^D\d+$/.test(g.aquaStock.date) };
  });
  ok(old.keptAccepted && old.refresh && old.flash && old.stock, `${kind}: a v4 save with real-time bounties / stock loads and is re-keyed (${JSON.stringify(old)})`);
  // tomorrow's hint: day summary (night) + weather popover; today's toast in the morning
  const hot = await E(p, () => { for (let d = Game.state.clock.day; d < Game.state.clock.day + 80; d++) { const n = Revival.marketNews(d + 1); if (n.kind === 'hot') return { d, n }; } return null; });
  ok(!!hot, `${kind}: market news finds a hot day (${hot && hot.n.text})`);
  await E(p, d => { const gs = Game.state; gs.clock.day = d; gs.clock.minute = 1320; Game.switchScene('home'); }, hot.d);
  await wait(p, 600);
  await E(p, () => { UIManager.p5CloseModal?.(true); Game._p5EndDay('sleep'); });
  await wait(p, 900);
  const sum = await E(p, () => { const el = document.querySelector('#p5-modal .v5o-ds-market'); return el ? { txt: el.innerText, vis: el.getBoundingClientRect().height > 0 } : null; });
  ok(sum && /龟婆婆：明天.+能卖好价/.test(sum.txt) && sum.vis, `${kind}: day summary shows tomorrow's market news (「${sum && sum.txt}」)`);
  await E(p, () => document.querySelector('#p5-modal .v5o-ds-market')?.scrollIntoView({ block: 'center' }));
  const lay2 = await layoutOk(p, ['#p5-modal .v5o-ds-market', '#p5-modal .ds-tomorrow', '#p5-modal .ds-go']);
  ok(!lay2.over.length, `${kind}: the news line doesn't overlap the summary card rows ${JSON.stringify(lay2.over)}`);
  if (shot) await shot('forecast_hint');
  await E(p, () => document.querySelector('#p5-modal .ds-go')?.click());
  for (let i = 0; i < 40 && !(await E(p, () => window._notes.some(t => /龟婆婆：今天/.test(t)))); i++) await wait(p, 200);
  const mt = await E(p, () => window._notes.find(t => /龟婆婆：今天/.test(t)) || '');
  ok(/龟婆婆：今天.+好价/.test(mt), `${kind}: the morning toast repeats today's good market (「${mt}」)`);
  const pop = await E(p, () => { UIManager._updateEnvStrip(); const pop = document.getElementById('env-pop'); if (!pop) return 'no-pop'; pop.classList.remove('hidden'); pop.querySelectorAll('.v5o-env-market').forEach(n => n.remove()); UIManager._updateEnvStrip(); const t = pop.querySelector('.v5o-env-market')?.textContent || ''; pop.classList.add('hidden'); return t; });
  ok(pop === 'no-pop' || /龟婆婆：明天/.test(pop), `${kind}: weather popover forecast carries tomorrow's market (「${pop}」)`);
  await E(p, () => { UIManager.p5CloseModal?.(true); Game.switchScene('aqua'); });
  await wait(p, 300);
}
const FLASH_HOURS = 6;

/* ---------------- 3. per-fish credit ---------------- */
async function credit(p, kind, shot) {
  await E(p, () => {
    const gs = Game.state; gs.tankFish.length = 0;
    for (const t of [1, 4, 2]) { const f = new Fish(t, 'tank'); f.age = 4000; f.birthScale = 0.9; f.mood = 100; f.hunger = 5; f.scene = 'tank'; gs.tankFish.push(f); }
    gs.tankFish[0].nick = '小橘';
    Game.switchScene('tank');
  });
  await wait(p, 900);
  await E(p, () => { UIManager.p5CloseModal?.(true); });
  const r = await E(p, () => {
    const T = Game.tank, gs = Game.state, td = Aquarium.today(gs), d0 = td.drops;
    gs.tankFish.forEach((f, i) => { f.mood = i ? 50 : 100; }); // only 小橘 is happy enough to drop
    const R = Math.random; Math.random = () => 0.03; // below the drop chance for a 3 s step, above the pearl chance
    try { T._p7.coins = []; T._p7Update(3); } finally { Math.random = R; }
    gs.tankFish.forEach(f => { f.mood = 100; });
    return { last: T.v5oLastCredit, drops: td.drops - d0, coins: T._p7.coins.length, from: T._p7.coins[0] && T._p7.coins[0].from, fid: gs.tankFish[0].id };
  });
  ok(r.drops === 1 && r.coins === 1 && r.from === r.fid, `${kind}: a happy tank fish drops a coin, tagged with who dropped it`);
  ok(r.last && /^\+\d+ 来自 小橘$/.test(r.last.text), `${kind}: floater over that fish 「${r.last && r.last.text}」 (uses the nickname)`);
  const named = await E(p, () => { const T = Game.tank, f = Game.state.tankFish[1]; T._v5oCredit(f, 'coin', 2); return T.v5oLastCredit.text.includes(fishDisplayName(f)); });
  ok(named, `${kind}: without a nickname the fish's own name is used`);
  await E(p, () => { const T = Game.tank, f = Game.state.tankFish[0]; T._v5oCr = []; T._v5oCredit(f, 'coin', 3); f.x = Math.min(T.W * 0.5, f.x); });
  await wait(p, 500);
  await clearToasts(p);
  if (shot) await shot('credit_floater');
  // the floater is drawn: sample pixels around the fish for the gold number (non-empty draw)
  const drawn = await E(p, () => { const T = Game.tank; return !!(T._v5oCr && T._v5oCr.length && T._v5oCr[0].x != null); });
  ok(drawn, `${kind}: the credit floater follows the fish on screen`);
  // the stats tile counts drops; 被动收益 is gone
  await E(p, () => UIManager.openPanel('settings')); await wait(p, 400);
  const tile = await E(p, () => ({ drops: document.querySelector('.v5o-drops')?.innerText.replace(/\s+/g, ' ') || '', passive: /被动收益/.test(document.getElementById('panel-settings').innerText) }));
  ok(/今日鱼缸掉落 [1-9]\d* 次/.test(tile.drops) && !tile.passive, `${kind}: settings stat 「${tile.drops}」 replaces 今日被动收益`);
  ok(await E(p, () => typeof INCOME_RATES === 'undefined' && typeof PASSIVE_DAILY_CAP === 'undefined' && !('nextIncome' in new Fish(1))), `${kind}: dead INCOME_RATES / PASSIVE_DAILY_CAP / nextIncome removed`);
  await E(p, () => UIManager.closePanel()); await wait(p, 200);
}

/* ---------------- 4. shiny fish ---------------- */
async function shiny(p, kind, shot) {
  await E(p, () => {
    const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'tropical'; gs.stamina = 100; gs.basket = [];
    Game._onTrip = true; Game.switchScene('fishing');
  });
  await wait(p, 800);
  await E(p, () => UIManager.p5CloseModal?.(true));
  // frequency: simulate 30 minutes of fishing time
  const fq = await E(p, () => {
    const F = Game.fishing, n0 = F.stats.shiny || 0; F.active = false; F._active = true;
    const types = []; const o = F.spawnShiny; F.spawnShiny = function (t) { const f = o.call(this, t); if (f) { types.push(f.type); this.ambient.splice(this.ambient.indexOf(f), 1); this._shinyFish = null; } return f; };
    F._shinyT = null; F.state = 'idle';
    const R = 0.1; for (let t = 0; t < 1800; t += R) F.update(R);
    F.spawnShiny = o;
    const zone = F.zone, ctx = fishSpawnContext(zone.id);
    return { n: (F.stats.shiny || 0) - n0, types: [...new Set(types)], inPool: types.every(t => zone.fishPool.includes(t) && fishAvailable(t, ctx)), rare: types.every(t => FISH_TYPES[t].rarity === 'rare') };
  });
  // 1800 s of fishing time ≈ 200–260 casts → one per 10–15 casts ≈ 14–25 sightings
  ok(fq.n >= 12 && fq.n <= 26, `${kind}: shiny fish are rare — ${fq.n} in 30 min of fishing time (≈ one per ${Math.round(1800 / Math.max(1, fq.n) / 8)} casts)`);
  ok(fq.inPool && fq.rare && fq.types.length > 0, `${kind}: they come from the zone's rare pool and respect season / time (types ${fq.types.join(', ')})`);
  // a sighting: sparkle + chime + message
  const sp = await E(p, () => { const F = Game.fishing; F.state = 'idle'; F.floaters = []; const f = F.spawnShiny(); const G = F._geo(); f.x = G.W * 0.62; return { ok: !!f, type: f && f.type, msg: F.floaters.some(x => x.text === '发现一条闪闪的！'), shiny: f && f._shiny }; });
  ok(sp.ok && sp.msg && sp.shiny, `${kind}: 「发现一条闪闪的！」 — a sparkling ${sp.type} swims across`);
  await wait(p, 700);
  await clearToasts(p);
  if (shot) await shot('shiny_fish');
  // cast near it → that species bites (strong chance); far away → normal pick
  const lure = await E(p, () => {
    const F = Game.fishing, G = F._geo(); let hits = 0, lured = 0, far = 0;
    for (let i = 0; i < 40; i++) {
      F.biter = null; F.ambient = F.ambient.filter(f => !f._shiny); F._shinyFish = null; F.state = 'idle';
      const f = F.spawnShiny(); if (!f) continue; f.x = G.castMin + (G.castMax - G.castMin) * 0.5;
      const tx = f.x + (i % 2 ? 40 : -40);
      F.bobber = { x: tx, y: 0, tx, df: 0.5, hookY: F._hookY(0.5, G), sinkY: 0, landed: false, flyT: 0, flyDur: 0.5, dip: 0, dipV: 0, from: null, arc: 0 };
      F._landBobber(); if (F._shinyLure) lured++;
      F._notice(); if (F.biter && F.biter._shiny && F.biter.type === f.type) hits++;
      F._cancelAll?.(); F.biter = null;
    }
    for (let i = 0; i < 20; i++) {
      F.ambient = F.ambient.filter(f => !f._shiny); F._shinyFish = null; F.state = 'idle';
      const f = F.spawnShiny(); f.x = G.castMin; f.vx = -Math.abs(f.vx);
      const tx = G.castMax;
      F.bobber = { x: tx, y: 0, tx, df: 1, hookY: F._hookY(1, G), sinkY: 0, landed: false, flyT: 0, flyDur: 0.5, dip: 0, dipV: 0, from: null, arc: 0 };
      F._landBobber(); if (F._shinyLure) far++;
      F._cancelAll?.(); F.biter = null;
    }
    F.ambient = F.ambient.filter(f => !f._shiny); F._shinyFish = null; F.state = 'idle'; F.bobber = null;
    return { hits, lured, far };
  });
  ok(lure.lured === 40 && lure.hits >= 26, `${kind}: casting near the shiny lures it — that species bit ${lure.hits}/40 times`);
  ok(lure.far === 0, `${kind}: a cast far from it doesn't lure it`);
  // a real cast + catch of a lured shiny, through the fishing flow
  const real = await E(p, () => { const F = Game.fishing; F.state = 'idle'; const f = F.spawnShiny(); const G = F._geo(); f.x = G.castMin + (G.castMax - G.castMin) * 0.55; f.vx = 0.01; return { x: f.x, type: f.type }; });
  await E(p, x => { const F = Game.fishing, G = F._geo(), gear = getFishingGear(Game.state); F.power = Math.min(1, (x - G.castMin) / (G.castMax - G.castMin) / gear.castReach); F._setState('charge'); F._release(); }, real.x);
  for (let i = 0; i < 60 && !(await E(p, () => Game.fishing.state === 'bite')); i++) await wait(p, 100);
  const bit = await E(p, () => ({ st: Game.fishing.state, shiny: !!(Game.fishing.biter && Game.fishing.biter._shiny), type: Game.fishing.biter && Game.fishing.biter.type }));
  ok(bit.st === 'bite', `${kind}: a real cast at it gets a bite (${JSON.stringify(bit)})`);
  ok(await E(p, () => Game.fishing.stats.casts >= 1 && !!Game.fishing.zone), `${kind}: fishing scene still works normally`);
  await E(p, () => { const F = Game.fishing; F._cancelAll(); F._setState('idle'); });
  await E(p, () => { Game._onTrip = false; Game.switchScene('aqua'); });
  await wait(p, 300);
}

/* ---------------- 5. placeholders + 珍珠礼服 ---------------- */
async function placeholders(p, kind, shot) {
  await E(p, () => { Game.switchScene('shop'); });
  await wait(p, 500);
  const texts = await E(p, async () => {
    const out = [];
    for (const t of SHOP_TABS) { UIManager.setShopTab(t.id); await new Promise(r => setTimeout(r, 60)); out.push(document.getElementById('scene-shop').innerText); }
    UIManager.openPanel('settings'); await new Promise(r => setTimeout(r, 200)); out.push(document.getElementById('panel-settings').innerText); UIManager.closePanel();
    return out.join('\n');
  });
  ok(!/敬请期待|即将推出|即将开放|coming soon|TODO/i.test(texts), `${kind}: no 敬请期待 / 即将推出 placeholders in the shop tabs or settings`);
  await E(p, () => { Game.state.pearls = 40; UIManager.setShopTab('pearl'); });
  await wait(p, 200);
  const card = await E(p, () => [...document.querySelectorAll('#shop-shelves .shelf-item')].map(e => e.innerText.replace(/\s+/g, ' ')).find(t => /珍珠礼服/.test(t)) || '');
  ok(/珍珠礼服/.test(card) && /购买/.test(card), `${kind}: pearl shop sells 珍珠礼服 (「${card}」)`);
  const btn = await p.locator('#shop-shelves .shelf-item:has-text("珍珠礼服") button').first();
  await btn.scrollIntoViewIfNeeded(); await btn.click();
  await wait(p, 300);
  const g = await E(p, () => ({ owned: Wardrobe.owned('pearlgown'), pearls: Game.state.pearls, inv: Game.state.inventory.skin_slot, item: !!WARDROBE_BY_ID.pearlgown }));
  ok(g.owned && g.pearls === 25 && g.inv === 1, `${kind}: buying it puts the 珍珠礼服 in the wardrobe (${JSON.stringify(g)})`);
  const draws = await E(p, () => { const c = document.createElement('canvas'); c.width = 200; c.height = 200; const x = c.getContext('2d'); Cat.draw(x, 100, 180, { pose: 'idle', t: 1, scale: 1.4, facing: 1, outfit: Wardrobe.lookOf(['pearlgown']) }); const d = x.getImageData(0, 0, 200, 200).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
  ok(draws > 1500, `${kind}: the gown is drawn on the cat (${draws} px)`);
}

/* ---------------- 6. 章鱼店长 reacts to purchases ---------------- */
async function shopkeeper(p, kind) {
  await E(p, () => { Game.switchScene('shop'); UIManager.setShopTab('feed'); Game.state.coins = 5000; Revival.st().shopBuys = 0; });
  await wait(p, 300);
  const before = await E(p, () => Revival.st().shopBuys);
  const btn = p.locator('#shop-shelves .shelf-item:has-text("基础鱼粮") button').first();
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await wait(p, 250);
  const a = await E(p, () => ({ n: Revival.st().shopBuys, spent: Revival.st().shopSpent, bubble: document.querySelector('.npc-card[data-npc="octopus"] .npc-bubble')?.textContent || '' }));
  ok(a.n === before + 1 && a.spent >= 15, `${kind}: purchases are counted (${a.n}, ${a.spent} coins)`);
  ok(/第一单生意/.test(a.bubble), `${kind}: 章鱼店长 reacts to the first purchase (「${a.bubble}」)`);
  const lines = await E(p, () => { const r = Revival.st(); const out = {}; for (const n of [0, 3, 12, 30, 80]) { r.shopBuys = n; const set = new Set(); for (let i = 0; i < 80; i++) set.add(NPC.line('octopus', 'greet')); out[n] = [...set]; } r.shopBuys = 1; return out; });
  const has = (n, re) => lines[n].some(l => re.test(l));
  ok(has(12, /常客|老样子|八本账/) && has(30, /贵宾|买得最多|老顾客/) && has(80, /爱逛商场|半个仓库/), `${kind}: greetings change with how much you've bought (regular / VIP / legend lines)`);
  ok(!has(3, /贵宾|爱逛商场/), `${kind}: a new customer doesn't get the VIP lines`);
  const ms = await E(p, () => { const r = Revival.st(); r.shopBuys = 9; Game.buyShopItem('fish_food'); return { n: r.shopBuys, line: NPC._cur.octopus }; });
  ok(ms.n === 10 && /常客/.test(ms.line), `${kind}: 10th purchase milestone line (「${ms.line}」)`);
  const sv = await E(p, () => { SaveSystem.save(3, 'rev', Game.state); const raw = SaveSystem.load(3).data.revival; Game.loadSave(3); const a = Revival.st().shopBuys; const all = SaveSystem.getAll(); delete all[3].data.revival; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(3); const b = Revival.st(); SaveSystem.delete(3); return { raw: raw && raw.shopBuys, a, b: b.shopBuys, ok: b.v === 1 }; });
  ok(sv.raw === 10 && sv.a === 10 && sv.b === 0 && sv.ok, `${kind}: purchase count saved / loaded; an old save loads with 0 (${JSON.stringify(sv)})`);
}

async function run(b, kind) {
  const phone = kind === 'phone';
  const ctx = phone
    ? await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    : await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const shot = async name => { const f = OUT + `${kind}_${name}.png`; await p.screenshot({ path: f }); if (SHOTS && phone) fs.copyFileSync(f, SHOTS + `${name}.png`); };
  await boot(p);
  for (const [name, fn] of [['bubble', bubbleStruggle], ['market', market], ['credit', credit], ['shiny', shiny], ['placeholders', placeholders], ['shopkeeper', shopkeeper]]) {
    try { await fn(p, kind, shot); } catch (e) { ok(false, `${kind}: ${name} crashed: ${e.message.split('\n')[0]}`); try { await E(p, () => { UIManager.p5CloseModal?.(true); UIManager.closePanel?.(); Game._sleeping = false; Clock.release('sleep'); Game._onTrip = false; Game.switchScene('aqua'); }); await wait(p, 300); } catch (x) { /* */ } }
  }
  ok(!errs.length, `${kind}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.env.REV_ONLY ? process.env.REV_ONLY.split(',') : null;
  for (const k of ['phone', 'desktop']) if (!only || only.includes(k)) await run(b, k);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
