// V7-E playtest — goals & reward rhythm (js/v7e_goals.js):
//   1 the 「下一步」 chip: content (chest / claim / chapter / today / guide) and placement on home · town · tank · fishing,
//     merged with V6-U1's quest card (folded pill / footer row / hidden card) — covers no button, nothing covers it ·
//   2 daily goals: seeded per save + day (reload = same goals), only unlocked kinds, progress from real events, the chest ·
//   3 今日收获: rating stamp, streak, best catch, rarity row, goals row; the chest is never lost at bedtime ·
//   4 里程碑 track: values, claim by tapping a ready node, titles, wardrobe, claim-all ·
//   5 achievement rewards + the badge count · 6 queueing during a fight / a cutscene, one toast per event ·
//   7 设置 toggle · 8 save / load and an old save (from before V7-E).
// Usage: node tools/playtests/goals7/playtest.js [phone|ipad|desktop|all]   Screenshots: .smoke/playtests/goals7/ (GOALS7_SHOTS=dir)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.GOALS7_SHOTS || path.join(ROOT, '.smoke/playtests/goals7')) + '/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, arg) => p.evaluate(fn, arg);
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent },
  ipad: { ...devices['iPad Air'], viewport: { width: 820, height: 1180 } },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};
const shot = (p, K, name) => p.screenshot({ path: `${OUT}${K}_${name}.png` });

async function boot(b, kind) {
  const ctx = await b.newContext(SIZES[kind]);
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) p.errs.push('console: ' + m.text()); });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  return p;
}
/** The standard test boot, plus: no first-visit tips. */
async function fresh(p, scene = 'aqua') {
  await E(p, sc => {
    localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false;
    Game.state.v6u1.tips.nav = 1; try { V6ETour.skip?.(); } catch (e) { /* */ } Game.switchScene(sc);
  }, scene);
  await W(p, 900); await clean(p);
}
const clean = p => E(p, () => {
  UIManager.p5CloseModal(true); try { StoryTalk.close?.(true); } catch (e) { /* */ }
  try { V6ETour.run = null; } catch (e) { /* */ }
  document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = []; GameEvents.hideBanner?.();
  if (Story._sayG) Story._sayG.until = 0; document.querySelectorAll('.story-say, #story-say').forEach(n => n.classList.add('hidden'));
  document.getElementById('aqw-confirm')?.remove();
  Goals7._q = []; Goals7._pend = [];
});
/** Real tap at an element's centre (false if something else is on top). */
async function tap(p, sel) {
  const r = await E(p, sel => { const e = document.querySelector(sel); if (!e) return null; e.scrollIntoView?.({ block: 'nearest' }); const q = e.getBoundingClientRect(); if (!q.width) return null; const x = q.left + q.width / 2, y = q.top + q.height / 2, h = document.elementFromPoint(x, y); return { x, y, top: !!h && (e === h || e.contains(h)) }; }, sel);
  if (!r) return false;
  await p.mouse.click(r.x, r.y);
  return r.top;
}
const waitFor = async (p, fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(p, fn)) return true; await W(p, 150); } return false; };
/** Every visible button / tappable thing in the play area that overlaps `sel` (ux6 / click-audit rules). */
const overlaps = (p, sel) => E(p, sel => {
  const c = document.querySelector(sel); if (!c) return ['(missing)'];
  const cr = c.getBoundingClientRect();
  return [...document.querySelectorAll('#game-shell button, #game-shell [role="button"], #game-shell [onclick], #viewport .map-hud, #viewport .town-label, #p7-hud')]
    .filter(e => !c.contains(e) && e !== c && !e.contains(c) && e.getClientRects().length && !e.closest('.hidden, .panel, #p5-modal, svg') && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none')
    .map(e => ({ n: (e.getAttribute('aria-label') || e.textContent || e.id || '').trim().slice(0, 12), r: e.getBoundingClientRect() }))
    .filter(o => o.r.width > 2 && cr.left < o.r.right - 1 && cr.right > o.r.left + 1 && cr.top < o.r.bottom - 1 && cr.bottom > o.r.top + 1).map(o => o.n);
}, sel);
/** Canvas HUD rects the chip must also stay off (viewport px). */
const canvasHud = (p, sc) => E(p, sc => {
  const V = document.getElementById('viewport').getBoundingClientRect(), phone = V.width < 640;
  if (sc === 'home') { const pad = phone ? 10 : 16; return [{ n: 'day card', l: pad, t: pad, r: pad + (phone ? 172 : 214), b: pad + (phone ? 76 : 88) }]; }
  if (sc === 'fishing') {
    const pad = phone ? 10 : 14, h = phone ? 30 : 34, f = Game.fishing, out = [{ n: 'stamina pill', l: pad, t: pad, r: pad + (phone ? 126 : 156), b: pad + h }];
    if (f && f._hintBottom) out.push({ n: 'hint pill', l: V.width / 2 - 110, t: f._hintBottom - (phone ? 32 : 36), r: V.width / 2 + 110, b: f._hintBottom });
    return out;
  }
  return [];
}, sc);

/* ======================= 1. the 「下一步」 chip ======================= */
async function t1(p, K) {
  await fresh(p, 'home');
  // placement + content on the four scenes
  for (const sc of ['home', 'city', 'tank', 'fishing']) {
    if (sc === 'fishing') { await E(p, () => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); Game._onTrip = true; }); await W(p, 1600); }
    else { await E(p, sc => { Game._onTrip = false; Game.switchScene(sc); }, sc); await W(p, 1300); }
    await clean(p); await E(p, () => Goals7.tick()); await W(p, 200);
    const st = await E(p, () => { const c = document.getElementById('v7e-chip'), r = c.getBoundingClientRect(), V = document.getElementById('viewport').getBoundingClientRect(); return { vis: !c.classList.contains('hidden') && !c.classList.contains('v7e-off') && r.width > 40, txt: c.textContent, src: c.dataset.src, inVp: r.left >= V.left && r.right <= V.right + 0.5 && r.top >= V.top && r.bottom <= V.bottom, r: { l: r.left - V.left, t: r.top - V.top, r: r.right - V.left, b: r.bottom - V.top }, h: r.height }; });
    ok(st.vis && st.inVp, `${K} 1 ${sc}: the chip shows inside the play area (${Math.round(st.r.l)},${Math.round(st.r.t)} ${Math.round(st.r.r - st.r.l)}×${Math.round(st.h)}) 「${st.txt}」`);
    ok(st.src === 'today' && /今日目标 0\/3：/.test(st.txt), `${K} 1 ${sc}: with nothing else going on it shows today's goals (${st.src})`);
    const over = await overlaps(p, '#v7e-chip');
    const hud = (await canvasHud(p, sc)).filter(o => st.r.l < o.r - 1 && st.r.r > o.l + 1 && st.r.t < o.b - 1 && st.r.b > o.t + 1).map(o => o.n);
    ok(!over.length && !hud.length, `${K} 1 ${sc}: the chip covers no button / HUD pill ${[...over, ...hud].join(',')}`);
    ok(st.h >= (K === 'phone' ? 44 : 40), `${K} 1 ${sc}: touch-sized (${Math.round(st.h)} px)`);
    if (K !== 'desktop' && (sc === 'home' || sc === 'fishing')) await shot(p, K, `chip_${sc}`);
  }
  // tapping it opens the 委托板
  await E(p, () => { Game._onTrip = false; Game.switchScene('city'); }); await W(p, 1200); await clean(p); await E(p, () => Goals7.tick()); await W(p, 150);
  ok(await tap(p, '#v7e-chip'), `${K} 1: the chip is tappable (nothing on top)`);
  await W(p, 600);
  ok(await E(p, () => UIManager.active === 'dailies' && !!document.querySelector('#panel-dailies .v7e-goals')), `${K} 1: tapping today's goal opens the 委托板 with the goals on top`);
  await E(p, () => UIManager.closePanel()); await W(p, 400);

  // chapter 3 running: the quest card on home carries the goal
  await E(p, () => { Game.state.story.ch3 = { stage: 'repair', day: 1, paid: 800, scrap: 3, items: [], gift: false, dry: 0 }; Game.switchScene('home'); QuestCard.update(true); });
  await W(p, 1300); await clean(p); await E(p, () => { Goals7.tick(); QuestCard.update(true); }); await W(p, 200);
  const open = await E(p, () => { const c = document.getElementById('p9-quest-card'), row = c.querySelector('.v7e-qc-next'); return { mode: Game.state.v6u1.qc, row: row ? row.textContent : '', chipHidden: document.getElementById('v7e-chip').classList.contains('hidden') }; });
  ok(open.mode === 'open' && /今日目标/.test(open.row) && open.chipHidden, `${K} 1 card open: a 「下一步」 row inside the card (「${open.row.trim()}」), no second chip`);
  ok(!(await overlaps(p, '#p9-quest-card')).length, `${K} 1 card open: the card (with the row) covers no button`);
  if (K !== 'desktop') await shot(p, K, 'chip_card_open');
  ok(await tap(p, '#p9-quest-card .v7e-qc-next'), `${K} 1 card open: the row is tappable`);
  await W(p, 500);
  ok(await E(p, () => UIManager.active === 'dailies'), `${K} 1 card open: the row opens the goal (委托板), not the 任务 panel`);
  await E(p, () => { UIManager.closePanel(); V6U1.setQc('fold'); }); await W(p, 700); await clean(p);
  const fold = await E(p, () => { const c = document.getElementById('p9-quest-card'), pill = c.querySelector('.v6u1-qc-pill'), r = c.getBoundingClientRect(); return { pill: pill ? pill.textContent : '', h: r.height, merged: c.classList.contains('v7e-merged'), chipHidden: document.getElementById('v7e-chip').classList.contains('hidden') }; });
  ok(fold.merged && /第3章 · 1\/3/.test(fold.pill) && /还差 2 块漂流木/.test(fold.pill) && fold.chipHidden && fold.h <= 46, `${K} 1 card folded: the pill carries the goal 「${fold.pill.trim()}」`);
  ok(!(await overlaps(p, '#p9-quest-card')).length, `${K} 1 card folded: the pill covers no button`);
  if (K !== 'desktop') await shot(p, K, 'chip_card_folded');
  await E(p, () => V6U1.setQc('hide')); await W(p, 700); await clean(p); await E(p, () => Goals7.tick()); await W(p, 150);
  const hid = await E(p, () => { const c = document.getElementById('v7e-chip'); return { vis: !c.classList.contains('hidden'), txt: c.textContent, src: c.dataset.src, top: Math.round(c.getBoundingClientRect().top - document.getElementById('viewport').getBoundingClientRect().top) }; });
  ok(hid.vis && hid.src === 'chapter' && /修小鲸号：还差 2 块漂流木/.test(hid.txt), `${K} 1 card hidden: the chip takes its place with the chapter step 「${hid.txt}」 (top ${hid.top})`);
  ok(!(await overlaps(p, '#v7e-chip')).length, `${K} 1 card hidden: the chip covers no button`);
  // other scenes: the chapter is the most useful thing
  await E(p, () => Game.switchScene('tank')); await W(p, 1000); await clean(p); await E(p, () => Goals7.tick());
  ok(await E(p, () => document.getElementById('v7e-chip').dataset.src === 'chapter'), `${K} 1: on the tank screen the chapter step leads`);
  // a waiting chest beats everything; a claimable reward next
  await E(p, () => { Goals7.debug.set(['catch_n', 'sell', 'photo']); for (const x of Goals7.st().day.list) Goals7.progress(x, x.goal); Goals7.tick(); }); await W(p, 200);
  ok(await E(p, () => { const c = document.getElementById('v7e-chip'); return c.dataset.src === 'chest' && /宝箱/.test(c.textContent) && c.classList.contains('v7e-hot'); }), `${K} 1: a ready chest leads (highlighted)`);
  await E(p, () => { Goals7.openChest(true); Game.state.stats.caught = 12; Goals7.tick(); }); await W(p, 200);
  ok(await E(p, () => { const c = document.getElementById('v7e-chip'); return c.dataset.src === 'claim' && /里程碑奖励/.test(c.textContent); }), `${K} 1: then a milestone reward to claim`);
  // the folded pill says the same
  await E(p, () => { Game.switchScene('home'); V6U1.setQc('fold'); }); await W(p, 900); await clean(p);
  ok(await E(p, () => /里程碑奖励/.test(document.querySelector('#p9-quest-card .v6u1-qc-ttl').textContent)), `${K} 1: … also in the folded pill`);
  await E(p, () => { V6U1.setQc('open'); Game.state.story.ch3 = null; QuestCard.update(true); });
}

/* ======================= 2. daily goals + chest ======================= */
async function t2(p, K) {
  await fresh(p, 'home');
  // seeding: per save + day; a reload rolls the same three; tomorrow differs
  const sd = await E(p, () => {
    const g = Goals7.st(), a = Goals7.ensureDay().list.map(x => x.k + ':' + x.text);
    g.day = null; const b = Goals7.ensureDay().list.map(x => x.k + ':' + x.text);
    const days = []; const day0 = Game.state.clock.day;
    for (let d = day0 + 1; d <= day0 + 30; d++) { Game.state.clock.day = d; g.day = null; days.push(Goals7.ensureDay().list.map(x => x.k)); }
    Game.state.clock.day = day0; g.day = null; Goals7.ensureDay();
    const cats = days.map(L => L.map(k => Goals7.def(k).cat));
    return { a, b, n: Goals7.st().day.list.length, distinct: new Set(days.map(L => L.join())).size, threeCats: cats.filter(c => new Set(c).size === 3).length, kinds: [...new Set(days.flat())],
      harbor: days.flat().filter(k => k === 'harbor' || k === 'harbor_talk').length, bubble: days.flat().filter(k => k === 'bubble' || k === 'troll').length };
  });
  ok(sd.n === 3 && sd.a.join() === sd.b.join(), `${K} 2: 3 goals a day, the same three after a reload (${sd.a.join(' / ')})`);
  ok(sd.distinct >= 20 && sd.threeCats >= 28, `${K} 2: 30 days give ${sd.distinct} different sets, ${sd.threeCats}/30 with one 钓鱼 · 生活 · 出门 goal each`);
  ok(sd.harbor === 0 && sd.bubble === 0, `${K} 2: nothing locked is asked for (港湾 ${sd.harbor}, 泡泡网/拖钓 ${sd.bubble}); kinds seen: ${sd.kinds.join(',')}`);
  const unl = await E(p, () => {
    const g = Goals7.st(); Harbor.debug?.unlock(); const day0 = Game.state.clock.day; let harbor = 0;
    for (let d = day0 + 1; d <= day0 + 30; d++) { Game.state.clock.day = d; g.day = null; harbor += Goals7.ensureDay().list.filter(x => x.k === 'harbor' || x.k === 'harbor_talk').length; }
    Game.state.clock.day = day0; g.day = null; Goals7.ensureDay();
    return { harbor, intro: !!(Game.state.harbor && Game.state.harbor.intro) };
  });
  ok(!unl.intro || unl.harbor > 0, `${K} 2: once 猫邻港湾 is open, harbor goals join the pool (${unl.harbor} in 30 days)`);
  // progress from real game actions
  await E(p, () => Goals7.debug.set(['catch_type', 'sell', 'photo']));
  const ty = await E(p, () => Goals7.st().day.list[0].type);
  await E(p, ty => {
    Game.state.currentZone = 'river'; Game.switchScene('fishing'); Game._onTrip = true;
    for (const t of [ty === 1 ? 13 : 1, ty]) { const f = new Fish(t, 'wild'); f.lengthCm = 14; f.weightKg = 0.2; Game.fishing._commitCatch(f); }
  }, ty);
  await W(p, 300);
  const g1 = await E(p, () => Goals7.st().day.list.map(x => `${x.k}:${x.cur}/${x.goal}:${x.done}`));
  ok(/^catch_type:1\/1:true/.test(g1[0]), `${K} 2: catching the asked species completes 「钓 1 条…」 (${g1[0]}); the other species did not count`);
  await E(p, () => { Game.fishing._cancelAll?.(); Game._onTrip = false; Game.switchScene('city'); for (let i = 0; i < 3; i++) { const f = new Fish(1, 'wild'); f.age = 99999; Game.state.basket.push(f); } }); await W(p, 700); await clean(p);
  await E(p, () => { Game.sellFish(0); Game.sellFish(0); Game.sellFish(0); });
  const g2 = await E(p, () => Goals7.st().day.list[1]);
  ok(g2.done && g2.cur === g2.goal, `${K} 2: selling fish advances 「卖出 N 条鱼」 (${g2.cur}/${g2.goal})`);
  ok(await E(p, () => Goals7.st().day.chest === 'locked'), `${K} 2: the chest stays shut until all three are done`);
  // the board: goals on top of the residents' requests
  await E(p, () => DailiesUI.open()); await W(p, 700);
  const bd = await E(p, () => { const pc = UIManager._c('dailies'); const g = pc.querySelector('.v7e-goals'), req = pc.querySelector('.v4b-card'); return { goals: !!g, rows: pc.querySelectorAll('.v7e-g-row').length, above: !!(g && req && (g.compareDocumentPosition(req) & Node.DOCUMENT_POSITION_FOLLOWING)), head: !!pc.querySelector('.v7e-req-h'), btn: !!pc.querySelector('.v7e-chest-btn') }; });
  ok(bd.goals && bd.rows === 3 && bd.above && bd.head && !bd.btn, `${K} 2: 委托板 shows 今日小目标 (3 rows) above 居民委托, no chest button yet`);
  if (K !== 'desktop') await shot(p, K, 'daily_goals');
  // the last goal: a real photo event (PhotoMode) → the chest is ready, ONE toast
  await E(p, () => { UIManager.closePanel(); Game.switchScene('home'); }); await W(p, 700); await clean(p);
  const toasts0 = await E(p, () => { window._g7t = []; const o = Game.notify; Game.notify = function (m, t) { window._g7t.push(m); return o.apply(this, arguments); }; Game.notify._orig = o; return true; });
  void toasts0;
  await E(p, () => { PhotoMode.enter(); PhotoMode.shoot(); PhotoMode.exit(); }); await W(p, 1500);
  const g3 = await E(p, () => ({ d: Goals7.st().day, t: window._g7t.filter(m => /今日目标|宝箱/.test(m)) }));
  ok(g3.d.list[2].done && g3.d.chest === 'ready', `${K} 2: the photo finishes the third goal → the chest is ready`);
  ok(g3.t.length === 1 && /宝箱/.test(g3.t[0]), `${K} 2: one toast for it (「${g3.t.join(' | ')}」)`);
  ok(await E(p, () => document.getElementById('v4d-board-btn').classList.contains('v7e-chest-ready')), `${K} 2: the town board button glows`);
  await E(p, () => { Game.notify = Game.notify._orig || Game.notify; Game.switchScene('city'); }); await W(p, 700); await clean(p);
  await E(p, () => DailiesUI.open()); await W(p, 700);
  if (K !== 'desktop') await shot(p, K, 'chest_ready');
  const before = await E(p, () => ({ coins: Game.state.coins, bar: Game.state.inventory.energy_bar || 0, roll: Goals7.chestRoll() }));
  ok(await tap(p, '#panel-dailies .v7e-chest-btn'), `${K} 2: 打开宝箱 is tappable`);
  await W(p, 650);
  const after = await E(p, () => ({ coins: Game.state.coins, bar: Game.state.inventory.energy_bar || 0, d: Goals7.st().day, chests: Goals7.st().life.chests, anim: !!document.querySelector('#panel-dailies .v7e-c-opening'), chips: document.querySelectorAll('#panel-dailies .v7e-chest-rw .v7e-rw').length }));
  if (K !== 'desktop') await shot(p, K, 'chest_opening');
  const coinR = before.roll.find(r => r.coins).coins;
  ok(after.d.chest === 'open' && after.coins - before.coins === coinR && after.bar === before.bar + 1 && after.chests === 1, `${K} 2: the chest pays ${before.roll.map(r => JSON.stringify(r)).join(' ')} (+${after.coins - before.coins} coins, a snack)`);
  ok(after.anim && after.chips === before.roll.length, `${K} 2: the lid opens and ${after.chips} reward chips pop out (anim ${after.anim})`);
  await W(p, 2400);
  ok(await E(p, () => !!document.querySelector('#panel-dailies .v7e-c-open') && !document.querySelector('#panel-dailies .v7e-chest-btn')), `${K} 2: then it rests open (no second open)`);
  ok(await E(p, () => Goals7.openChest() === null), `${K} 2: opening again does nothing`);
  // the same day's chest rolls the same contents (anti save-scum)
  ok(await E(p, () => JSON.stringify(Goals7.chestRoll()) === JSON.stringify(Goals7.chestRoll())), `${K} 2: chest contents are seeded by the day`);
  // V6-N caps: the hard preset pays less, easy more
  const caps = await E(p, () => { const r = {}; for (const id of ['hard', 'std', 'easy']) { V6N.setDifficulty(id); r[id] = Goals7.chestRoll().find(x => x.coins).coins; } V6N.setDifficulty('std'); return r; });
  ok(caps.hard < caps.std && caps.std < caps.easy, `${K} 2: chest coins follow the V6-N difficulty caps (${caps.hard} / ${caps.std} / ${caps.easy})`);
  await E(p, () => UIManager.closePanel()); await W(p, 300);
  // the quest log lists them too
  await E(p, () => UIManager.openPanel('quest')); await W(p, 600);
  ok(await E(p, () => /今日小目标/.test(UIManager._c('quest').textContent) && /宝箱已开/.test(UIManager._c('quest').textContent)), `${K} 2: 任务 → 今日委托 lists the goals and the chest`);
  await E(p, () => UIManager.closePanel()); await W(p, 300);
}

/* ======================= 3. 今日收获 ======================= */
async function sleepDay(p) {
  await E(p, () => { UIManager.closePanel(true); Game.fishing?._cancelAll?.(); Game._onTrip = false; Game.switchScene('home'); });
  await W(p, 500); await clean(p);
  await E(p, () => { Game.state.clock.minute = 1290; Game.sleep(); });
  return waitFor(p, () => !!document.querySelector('#p5-modal:not(.hidden) .ds-go'), 10000);
}
async function wake(p) { await E(p, () => document.querySelector('#p5-modal .ds-go')?.click()); await waitFor(p, () => !Game._sleeping, 6000); await W(p, 400); await clean(p); }
async function t3(p, K) {
  await fresh(p, 'home');
  await E(p, () => { Goals7.debug.set(['catch_n', 'sell', 'photo']); const L = Goals7.st().day.list; Goals7.progress(L[1], 9); Goals7.progress(L[2], 9); });
  await E(p, () => {
    Game.state.currentZone = 'river'; Game.switchScene('fishing'); Game._onTrip = true;
    for (const [t, cm] of [[1, 11], [13, 4], [1, 13], [2, 9], [14, 30], [1, 12]]) { const f = new Fish(t, 'wild'); f.lengthCm = cm; f.weightKg = 0.3; Game.fishing._commitCatch(f); }
  });
  await W(p, 300);
  const pre = await E(p, () => ({ chest: Goals7.st().day.chest, best: Goals7.st().today.best, rar: Game.state.today.catches.map(c => c.rarity) }));
  ok(pre.chest === 'ready' && pre.best && pre.best.genes, `${K} 3: the day's best fish is remembered with its genome (type ${pre.best && pre.best.type}, ${pre.best && pre.best.cm} cm)`);
  ok(await sleepDay(p), `${K} 3: the evening card appears`);
  await W(p, 2300);
  const s = await E(p, () => { const c = document.querySelector('.p5-summary'); return { title: c.querySelector('.ds-title').textContent, stamp: c.querySelector('.v7e-stamp')?.textContent, op: getComputedStyle(c.querySelector('.v7e-stamp')).opacity, best: !!c.querySelector('.v7e-best img'), bestName: c.querySelector('.v7e-best b')?.textContent, rar: c.querySelector('.v7e-rar')?.textContent || '', goals: [...c.querySelectorAll('.v7e-ds-row')].map(r => r.textContent.replace(/\s+/g, ' ')).join(' | '), txt: c.innerText, H: Game.state.goals7.last, chest: Game.state.goals7.day && Game.state.goals7.day.chest }; });
  ok(s.title === '今日收获' && s.txt.includes('今日渔获') && s.txt.includes('明天') && s.txt.includes('繁育室'), `${K} 3: 今日收获 keeps the old rows (今日渔获 · 金币 · 繁育室 · 明天)`);
  ok(!!s.stamp && s.op === '1' && ['平静的一天', '充实的一天', '丰收日！', '大丰收！', '传奇的一天！'].includes(s.stamp), `${K} 3: the rating stamp lands: 「${s.stamp}」 (score ${s.H.score})`);
  ok(s.H.tier >= 2 && s.H.streak === 1, `${K} 3: 6 fish + 3 goals + a chest + new codex = 丰收日 or better (tier ${s.H.tier}), streak 1`);
  ok(s.best && /今日最佳/.test(s.txt) && s.bestName, `${K} 3: the best catch with its picture (${s.bestName})`);
  ok(/普通 \d+/.test(s.rar), `${K} 3: catches by rarity: ${s.rar.replace(/\s+/g, ' ')}`);
  ok(/今日目标\s*3\/3/.test(s.goals) && s.H.chest === 'open' && /睡前自动收下/.test(s.goals + s.txt), `${K} 3: goals row 3/3 — the unopened chest was opened at bedtime, not lost (${s.goals})`);
  ok(/\+\d+/.test(s.txt.split('金币')[1] || ''), `${K} 3: coins earned / spent are shown`);
  if (K !== 'desktop') await shot(p, K, 'summary');
  await E(p, () => { const c = document.querySelector('#p5-modal .p5-card'); c.scrollTop = c.scrollHeight; }); await W(p, 200);
  ok(await tap(p, '#p5-modal .ds-go'), `${K} 3: 迎接新的一天 is still tappable at the bottom`);
  await waitFor(p, () => !Game._sleeping, 6000); await W(p, 400); await clean(p);
  // day 2: goals seeded for the new day; another good day → streak 2
  const d2 = await E(p, () => ({ day: Game.state.clock.day, gday: Goals7.st().day.d, n: Goals7.st().day.list.length, chest: Goals7.st().day.chest }));
  ok(d2.gday === d2.day && d2.n === 3 && d2.chest === 'locked', `${K} 3: a new morning seeds new goals (day ${d2.day})`);
  await E(p, () => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); Game._onTrip = true; for (let i = 0; i < 8; i++) { const f = new Fish(i % 2 ? 1 : 13, 'wild'); f.lengthCm = 10; Game.fishing._commitCatch(f); } });
  await sleepDay(p); await W(p, 400);
  const s2 = await E(p, () => ({ ...Game.state.goals7.last, line: document.querySelector('.v7e-streak').textContent }));
  ok(s2.tier >= 1 && s2.streak === 2 && /好日子连续/.test(s2.line), `${K} 3: two good days in a row → 「好日子连续 2 天」 (tier ${s2.tier})`);
  await wake(p);
  // a quiet day (no fish in the tank either, so no visitors): 平静的一天, the streak resets
  await E(p, () => { Game.state.tankFish = []; });
  await sleepDay(p); await W(p, 2000);
  const s3 = await E(p, () => ({ H: Game.state.goals7.last, stamp: document.querySelector('.v7e-stamp').textContent, best: !!document.querySelector('.v7e-best') }));
  ok(s3.H.tier === 0 && s3.stamp === '平静的一天' && s3.H.streak === 0 && !s3.best, `${K} 3: a day of nothing → 「平静的一天」, streak back to 0, no best-catch card`);
  // Skills2 (V7-C) is read softly when it exists
  await wake(p);
  await E(p, () => { window.Skills2 = { _x: { fish: { name: '钓鱼', xp: 100, lv: 2 }, dive: { name: '潜水', xp: 40, lv: 1 } }, snapshot() { return JSON.parse(JSON.stringify(this._x)); } }; Goals7.newToday(); Skills2._x.fish.xp = 160; Skills2._x.fish.lv = 3; });
  await sleepDay(p); await W(p, 400);
  const sk = await E(p, () => ({ row: [...document.querySelectorAll('.v7e-ds-row')].map(r => r.textContent).join(' | '), H: Game.state.goals7.last.skills }));
  ok(sk.H && sk.H.length === 1 && sk.H[0].xp === 60 && sk.H[0].up && /技能经验/.test(sk.row) && /钓鱼 \+60 升级/.test(sk.row), `${K} 3: Skills2 present → 「技能经验 +60」 with the level-up (${sk.row.replace(/\s+/g, ' ')})`);
  await E(p, () => { delete window.Skills2; });
  await wake(p);
  ok(await E(p, () => Game.state.goals7.life.days === 4 && Game.state.goals7.life.coins >= 0), `${K} 3: lifetime days counted (${await E(p, () => Game.state.goals7.life.days)})`);
}

/* ======================= 4. milestones ======================= */
async function t4(p, K) {
  await fresh(p, 'home');
  await E(p, () => { Game.state.stats.caught = 130; Game.state.stats.bred = 6; diveData(Game.state).dives = 12; Goals7.tick(); });
  await W(p, 300);
  const ms = await E(p, () => ({ ready: Goals7.readyMs().map(m => m.id), toast: Goals7._q.concat(Goals7._pend).map(m => m.text) }));
  ok(ms.ready.join() === 'catch:10,catch:50,catch:100,dive:3,dive:10,fry:1,fry:5', `${K} 4: lifetime totals reach ${ms.ready.join(', ')}`);
  ok(await E(p, () => Object.keys(Goals7.st().seen).length === 7), `${K} 4: reaching them is noted once (no repeat toasts)`);
  // reachable from 任务 and 更多
  await clean(p);
  await E(p, () => UIManager.openPanel('quest')); await W(p, 600);
  ok(await tap(p, '#panel-quest .v7e-ql-ms'), `${K} 4: 任务 → 里程碑 button`);
  await W(p, 700);
  ok(await E(p, () => UIManager.active === 'ms' && document.querySelectorAll('#panel-ms .v7e-tr').length === 7), `${K} 4: the 里程碑 panel lists 7 tracks`);
  const tr = await E(p, () => { const t = document.querySelector('#panel-ms .v7e-tr[data-tr="catch"]'); return { nodes: [...t.querySelectorAll('.v7e-node')].map(n => n.className.replace('v7e-node ', '').split(' ')[0]), fill: t.querySelector('.v7e-line i').style.width }; });
  ok(tr.nodes.join() === 'ready,ready,ready,locked,locked,locked,locked' && parseFloat(tr.fill) > 33 && parseFloat(tr.fill) < 50, `${K} 4: 钓鱼 nodes ${tr.nodes.join('/')} · path filled ${tr.fill}`);
  if (K !== 'desktop') await shot(p, K, 'milestones');
  // tap a ready node: claim (coins + items), the node pops
  const c0 = await E(p, () => ({ coins: Game.state.coins, food: Game.state.inventory.fish_food || 0 }));
  ok(await tap(p, '#panel-ms .v7e-tr[data-tr="catch"] .v7e-node.ready'), `${K} 4: a ready node is tappable`);
  await W(p, 250);
  const c1 = await E(p, () => ({ coins: Game.state.coins, food: Game.state.inventory.fish_food || 0, st: Goals7.st().ms['catch:10'], just: !!document.querySelector('#panel-ms .v7e-node.just'), cls: document.querySelector('#panel-ms .v7e-tr[data-tr="catch"] .v7e-node').className }));
  ok(c1.st && c1.coins - c0.coins === 100 && c1.food - c0.food === 3 && /claimed/.test(c1.cls), `${K} 4: 「累计钓到 10 条」 claimed: +100 金币, 鱼粮 ×3`);
  ok(c1.just, `${K} 4: the claimed node plays its pop`);
  if (K !== 'desktop') await shot(p, K, 'milestone_claim');
  // wardrobe reward + title reward
  await tap(p, '#panel-ms .v7e-tr[data-tr="catch"] .v7e-node.ready'); await W(p, 200);
  ok(await E(p, () => Wardrobe.owned('bucket') && !!Goals7.st().ms['catch:50']), `${K} 4: 50 fish → the 渔夫帽 lands in the wardrobe`);
  await tap(p, '#panel-ms .v7e-tr[data-tr="catch"] .v7e-node.ready'); await W(p, 200);
  const ti = await E(p, () => ({ t: Goals7.st().title, top: document.querySelector('#panel-ms .v7e-ms-top').textContent }));
  ok(ti.t === 'hundred' && /百鱼猫/.test(ti.top), `${K} 4: 100 fish → title 「百鱼猫」, worn and shown on top`);
  // claim-all for the rest
  const left = await E(p, () => Goals7.readyMs().length);
  await E(p, () => { const pc = UIManager._c('ms'); pc.scrollTop = 0; }); await W(p, 100);
  ok(left === 4 && await tap(p, '#panel-ms .v7e-ms-top .v7e-claimall'), `${K} 4: 全部领取（${left}）`);
  await W(p, 300);
  ok(await E(p, () => Goals7.readyMs().length === 0 && Wardrobe.owned('shades')), `${K} 4: everything claimed (星星墨镜 from 10 dives)`);
  // a selected locked node explains what's missing
  await E(p, () => Goals7.pick('catch', 3)); await W(p, 100);
  ok(await E(p, () => /还差 120 条/.test(document.querySelector('#panel-ms .v7e-tr[data-tr="catch"] .v7e-tr-rw').textContent)), `${K} 4: a locked node shows 「还差 120 条」 and its reward`);
  // title switch
  await E(p, () => Goals7.setTitle(null)); ok(await E(p, () => Goals7.st().title === null), `${K} 4: 不戴 removes the title`);
  // 更多 tile (narrow screens)
  await E(p, () => UIManager.closePanel()); await W(p, 400);
  if (K !== 'desktop') {
    await E(p, () => UIManager.openPanel('more')); await W(p, 500);
    ok(await E(p, () => !!document.querySelector('#panel-more .v7e-tile')), `${K} 4: 更多 has 里程碑 / 成就 tiles`);
    await tap(p, '#panel-more .v7e-tile'); await W(p, 500);
    ok(await E(p, () => UIManager.active === 'ms'), `${K} 4: the 更多 tile opens 里程碑`);
    await E(p, () => UIManager.closePanel()); await W(p, 300);
  }
}

/* ======================= 5. achievements ======================= */
async function t5(p, K) {
  await fresh(p, 'home');
  await E(p, () => { Game.state.coins = 150; Game.state.stats.caught = 11; V3HAch.check(); Game.state.checkAchievements(); Goals7.tick(); });
  await W(p, 300); await clean(p);
  const r = await E(p, () => ({ ready: Goals7.readyAch().map(d => d.id), badge: document.querySelector('.menu-btn[data-panel="quest"] .v7e-mbadge')?.textContent, n: Goals7.readyCount() }));
  ok(r.ready.includes('first_catch') && r.ready.includes('catch_10') && r.ready.includes('rich'), `${K} 5: unlocked achievements wait with a reward (${r.ready.join(', ')})`);
  ok(r.badge === String(r.n) && r.n >= 3, `${K} 5: the 任务 button shows a badge (${r.badge})`);
  await E(p, () => Goals7.open('ach')); await W(p, 700);
  const card = await E(p, () => { const c = document.querySelector('#panel-ms .v7e-ach[data-ach="first_catch"]'); return { ok: !!c, bonus: c && c.querySelector('.v7e-ach-bonus')?.textContent, btn: !!(c && c.querySelector('.v7e-ach-claim')), locked: !!document.querySelector('#panel-ms .v7e-ach.v7e-a-locked .v7e-ach-bonus') }; });
  ok(card.ok && card.btn && /金币/.test(card.bonus) && card.locked, `${K} 5: each card shows its reward (${card.bonus && card.bonus.trim()}), unlocked ones a 领取 button`);
  if (K !== 'desktop') await shot(p, K, 'achievements');
  const c0 = await E(p, () => Game.state.coins);
  ok(await tap(p, '#panel-ms .v7e-ach[data-ach="first_catch"] .v7e-ach-claim'), `${K} 5: 领取 is tappable`);
  await W(p, 300);
  const c1 = await E(p, () => ({ coins: Game.state.coins, st: Goals7.st().ach.first_catch, food: Game.state.inventory.fish_food, done: !!document.querySelector('#panel-ms .v7e-ach[data-ach="first_catch"] .v7e-tag.done'), badge: document.querySelector('.menu-btn[data-panel="quest"] .v7e-mbadge')?.textContent }));
  ok(c1.st && c1.coins - c0 === 60 && c1.done, `${K} 5: first_catch (0 pearls) pays 60 金币 + 鱼粮 and shows 已领`);
  ok(c1.badge === String(r.n - 1), `${K} 5: the badge counts down (${c1.badge})`);
  // the old 成就 panel has the same buttons
  await E(p, () => UIManager.openPanel('ach')); await W(p, 500);
  ok(await E(p, () => !!document.querySelector('#panel-ach .v7e-ach[data-ach="catch_10"] .v7e-ach-claim') && !!document.querySelector('#panel-ach .v7e-ach[data-ach="first_catch"] .v7e-tag.done')), `${K} 5: 设置 → 成就 panel shows the same rewards / buttons`);
  await E(p, () => { V3HAch.setFilter('got'); }); await W(p, 200);
  ok(await E(p, () => [...document.querySelectorAll('#panel-ach .v7e-ach')].every(c => c.dataset.ach && Game.state.achievements[c.dataset.ach])), `${K} 5: filtered lists keep each card matched to its achievement`);
  await E(p, () => { V3HAch.setFilter('all'); UIManager.closePanel(); }); await W(p, 300);
  ok(await E(p, () => Goals7.claimAch('first_catch') === null), `${K} 5: a reward can't be claimed twice`);
}

/* ======================= 6. no nagging: queue during a fight / cutscene ======================= */
async function t6(p, K) {
  await fresh(p, 'home');
  await E(p, () => { Goals7.debug.set(['catch_n', 'sell', 'photo']); window._g7t = []; const o = Game.notify; Game.notify = function (m) { window._g7t.push(m); return o.apply(this, arguments); }; Game.notify._orig = o; });
  await E(p, () => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); Game._onTrip = true; }); await W(p, 900);
  // a fish on the line: the goal completes, no toast while the fight runs
  // a fish on the line (the scene's own frame is paused so the fake 'fight' state draws nothing)
  await E(p, () => { Game.fishing.render = function () {}; Game.fishing.state = 'fight'; Goals7.progress(Goals7.st().day.list[0], 99); });
  await W(p, 1300);
  const mid = await E(p, () => ({ t: window._g7t.filter(m => /今日目标/.test(m)), q: Goals7._q.length, chip: document.getElementById('v7e-chip').classList.contains('hidden') }));
  ok(mid.t.length === 0 && mid.q === 1, `${K} 6: during a fight the goal toast waits (${mid.q} queued)`);
  ok(mid.chip, `${K} 6: the chip steps aside during the fight`);
  await E(p, () => { delete Game.fishing.render; Game.fishing.state = 'idle'; }); await W(p, 1300);
  const aft = await E(p, () => window._g7t.filter(m => /今日目标/.test(m)));
  ok(aft.length === 1 && /钓 \d 条鱼（1\/3）/.test(aft[0]), `${K} 6: after the fight, exactly one toast: 「${aft.join(' | ')}」`);
  // a cutscene (a story overlay up): queued, then shown once it closes
  await E(p, () => { window._g7t = []; const c = document.getElementById('p9-cine') || (() => { const d = document.createElement('div'); d.id = 'p9-cine'; document.body.appendChild(d); return d; })(); c.classList.remove('hidden'); Goals7.progress(Goals7.st().day.list[1], 99); });
  await W(p, 1200);
  ok(await E(p, () => window._g7t.filter(m => /今日目标/.test(m)).length === 0), `${K} 6: nothing pops over a cutscene`);
  await E(p, () => document.getElementById('p9-cine').classList.add('hidden')); await W(p, 1200);
  ok(await E(p, () => window._g7t.filter(m => /今日目标/.test(m)).length === 1), `${K} 6: … it shows once the cutscene ends`);
  // a dive: several things queue up (at different moments); afterwards only the two most important show
  await E(p, () => { window._g7t = []; Goals7._busy0 = Goals7.busy; Goals7.busy = function () { return true; }; Goals7.say('委托进度：a（1/3）', { pri: 1, key: 'req' }); }); await W(p, 80);
  await E(p, () => Goals7.say('委托进度：a（2/3）', { pri: 1, key: 'req' })); await W(p, 80);
  await E(p, () => Goals7.progress(Goals7.st().day.list[2], 99)); await W(p, 80);
  await E(p, () => Goals7.say('里程碑达成：x', { pri: 3, key: 'ms' })); await W(p, 600);
  const q = await E(p, () => ({ t: window._g7t.length, q: Goals7._q.length }));
  ok(q.t === 0 && q.q === 4, `${K} 6: busy (a dive) → ${q.q} messages wait, none shown`);
  await E(p, () => { Goals7.busy = Goals7._busy0; }); await W(p, 2400);
  const out = await E(p, () => window._g7t.slice());
  ok(out.length === 2 && /宝箱/.test(out[0]) && /里程碑/.test(out[1]), `${K} 6: afterwards only the two that matter, progress lines dropped: ${out.join(' | ')}`);
  // one event, one toast: a catch that finishes a goal AND a 委托
  await E(p, () => { window._g7t = []; Goals7.debug.set(['catch_type', 'sell', 'photo']); const ty = Goals7.st().day.list[0].type; Dailies.debug.set([{ id: 'q-0', kind: 'catch', npc: 'octopus', type: ty, goal: 1, cur: 0, done: false, text: 'x', coins: 100, pts: 3 }]); Game.fishing.state = 'idle'; const f = new Fish(ty, 'wild'); f.lengthCm = 10; Game.fishing._commitCatch(f); });
  await W(p, 1200);
  const one = await E(p, () => window._g7t.filter(m => /委托|今日目标/.test(m)));
  ok(one.length === 1 && /委托完成/.test(one[0]) && /今日目标 1\/3/.test(one[0]), `${K} 6: a catch finishing a 委托 and a goal → one toast 「${one.join(' | ')}」`);
  await E(p, () => { Game.notify = Game.notify._orig || Game.notify; Game.fishing._cancelAll?.(); Game._onTrip = false; });
}

/* ======================= 7. 设置 toggle ======================= */
async function t7(p, K) {
  await fresh(p, 'home');
  await E(p, () => UIManager.openPanel('settings')); await W(p, 500);
  const seg = await E(p, () => [...document.querySelectorAll('#panel-settings .v7e-seg .p9c-seg-btn')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')));
  ok(seg.join('/') === '显示*/隐藏', `${K} 7: 设置 → 界面 has 「下一步」便签 ${seg.join(' / ')}`);
  await p.locator('#panel-settings .v7e-seg [data-chip="off"]').scrollIntoViewIfNeeded();
  ok(await tap(p, '#panel-settings .v7e-seg [data-chip="off"]'), `${K} 7: 隐藏 is tappable`);
  await W(p, 300); await E(p, () => UIManager.closePanel()); await W(p, 400);
  for (const sc of ['home', 'city', 'tank']) {
    await E(p, sc => Game.switchScene(sc), sc); await W(p, 800); await E(p, () => Goals7.tick());
    ok(await E(p, () => document.getElementById('v7e-chip').classList.contains('hidden') && Game.state.goals7.chip === false), `${K} 7: hidden on ${sc}`);
  }
  // with the chip off the folded quest pill is V6-U1's again
  await E(p, () => { Game.state.story.ch3 = { stage: 'repair', day: 1, paid: 0, scrap: 3, items: [], gift: false, dry: 0 }; Game.switchScene('home'); V6U1.setQc('fold'); QuestCard.update(true); }); await W(p, 800);
  ok(await E(p, () => /修好外公的小鲸号/.test(document.querySelector('#p9-quest-card .v6u1-qc-ttl').textContent) && !document.getElementById('p9-quest-card').classList.contains('v7e-merged')), `${K} 7: the folded pill shows the chapter title again`);
  await E(p, () => { NextGoal.setEnabled(true); QuestCard.update(true); }); await W(p, 400);
  ok(await E(p, () => /还差/.test(document.querySelector('#p9-quest-card .v6u1-qc-ttl').textContent)), `${K} 7: 显示 brings the goal back`);
  await E(p, () => { V6U1.setQc('open'); Game.state.story.ch3 = null; });
}

/* ======================= 8. save / load + old save ======================= */
async function t8(p, K) {
  await fresh(p, 'home');
  await E(p, () => { Goals7.debug.set(['catch_n', 'sell', 'photo']); const L = Goals7.st().day.list; Goals7.progress(L[0], 2); Game.state.stats.caught = 60; Goals7.tick(); Goals7.claimMs('catch:10'); Goals7.claimMs('catch:50'); Goals7.st().titles.hundred = 1; Goals7.st().title = 'hundred'; NextGoal.setEnabled(false); Game.save(1); });
  const before = await E(p, () => JSON.stringify({ day: Goals7.st().day, ms: Goals7.st().ms, title: Goals7.st().title, chip: Goals7.st().chip }));
  await E(p, () => Game.loadSave(1)); await W(p, 1800); await clean(p);
  const after = await E(p, () => JSON.stringify({ day: Goals7.st().day, ms: Goals7.st().ms, title: Goals7.st().title, chip: Goals7.st().chip }));
  ok(before === after, `${K} 8: save → load keeps goals, progress, claims, title and the chip setting`);
  ok(await E(p, () => !!SaveSystem.load(1).data.goals7 && !SaveSystem.load(1).data.goals7.old), `${K} 8: stored as data.goals7`);
  // anti save-scum: load a save from before the day's goals were rolled → the same goals
  const same = await E(p, () => { const d = Game.state.clock.day, g = Goals7.st(); const a = Goals7.generate(Game.state, d).map(x => x.text).join(); g.day = null; const b = Goals7.ensureDay().list.map(x => x.text).join(); return a === b; });
  ok(same, `${K} 8: re-rolling the same day gives the same goals`);
  // an old save (no goals7) with history
  await E(p, () => {
    const all = SaveSystem.getAll(), d = JSON.parse(JSON.stringify(all[1].data));
    delete d.goals7; d.stats.caught = 130; d.stats.bred = 6; d.coins = 4200; d.achievements = { first_catch: { name: '初次捕获', date: 'x' }, catch_10: { name: '捕捞达人', date: 'x' } };
    d.expo = d.expo || {}; d.expo.total = { visitors: 420, coins: 900, days: 3 };
    all[2] = { name: 'old', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); window._g7t = []; const o = Game.notify; Game.notify = function (m) { window._g7t.push(m); return o.apply(this, arguments); };
    Game.loadSave(2);
  });
  await W(p, 1800); await clean(p);
  const old = await E(p, () => { const g = Goals7.st(); return { old: !!g.old, life: g.life, ready: Goals7.readyMs().map(m => m.id), ach: Goals7.readyAch().map(d => d.id), seen: Object.keys(g.seen).length, day: !!(g.day && g.day.list.length === 3), chip: g.chip }; });
  ok(old.old && old.life.visitors === 420 && old.life.coins === 4120 + 900, `${K} 8: old save: lifetime totals rebuilt (visitors ${old.life.visitors}, coins earned ≈ ${old.life.coins})`);
  ok(old.ready.join() === 'catch:10,catch:50,catch:100,fry:1,fry:5,visit:50,visit:300,coins:1000,coins:5000', `${K} 8: passed milestones are claimable: ${old.ready.join(', ')}`);
  ok(old.ach.includes('first_catch') && old.ach.includes('catch_10'), `${K} 8: earlier achievements' rewards are claimable too`);
  ok(old.seen === old.ready.length && old.day && old.chip === true, `${K} 8: no per-milestone toast burst; today's goals rolled; chip on`);
  await W(p, 5200);
  const intro = await E(p, () => ({ t: window._g7t.filter(m => /里程碑/.test(m)), g: Goals7.st().intro }));
  ok(intro.t.length === 1 && /新功能「里程碑」/.test(intro.t[0]) && intro.g, `${K} 8: one intro toast points to the panel: 「${intro.t[0] || ''}」`);
  // and it stays an ordinary save afterwards
  await E(p, () => { Goals7.claimMs('catch:10'); Game.save(2); Game.loadSave(2); }); await W(p, 1800);
  ok(await E(p, () => !!Goals7.st().ms['catch:10'] && Goals7.readyMs().length === 8 && Goals7.st().old), `${K} 8: claims on the upgraded save survive the next load`);
}

(async () => {
  const which = process.argv[2] || 'all';
  const kinds = which === 'all' ? ['phone', 'ipad', 'desktop'] : [which];
  const b = await chromium.launch();
  for (const K of kinds) {
    const p = await boot(b, K);
    const full = K !== 'desktop' || which === 'desktop';
    const tests = full ? [t1, t2, t3, t4, t5, t6, t7, t8] : [t1, t7];
    for (const t of tests) {
      try { await t(p, K); } catch (e) { ok(false, `${K} ${t.name} threw: ${e.message.split('\n')[0]}`); }
    }
    ok(p.errs.length === 0, `${K}: no page errors${p.errs.length ? ': ' + p.errs.slice(0, 4).join(' | ') : ''}`);
    await p.context().close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAIL(s)` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
