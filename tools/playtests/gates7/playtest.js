// V7-G playtest — story gates & 探索分 (js/v7g_gates.js):
//   1 score values: first photo 8 / repeat photo 2 per dive, first catch = rarity + 10, repeat catch = half ·
//   2 a photo-heavy diver (real DiveScene#_snap on every species) can't open any zone beyond 河川 before chapter 3;
//     chapter 3 opens 浅海滩涂 + 红树林, then the score-ready zones; 深海 waits for chapter 4 ·
//   3 远洋渔场 (trolling) needs 小鲸号 repaired — never score alone ·
//   4 locked UI text: sea-chart ribbons, the tap toast, the 解锁指南 rows, 「下一步」 and the next-goal chip ·
//   5 old saves keep every zone they had (and 小鲸号 counts as repaired when 远洋渔场 is open); gs.v7g round-trips ·
//   6 coins · pearls · 探索分 popover from the coin chip, and the 更多 stat row, at phone / iPad / desktop sizes (44 px).
// Usage: node tools/playtests/gates7/playtest.js   Screenshots: .smoke/playtests/gates7/ (GATES7_SHOTS=dir)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.GATES7_SHOTS || path.join(ROOT, '.smoke/playtests/gates7')) + '/';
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
async function fresh(p, scene = 'aqua') {
  await E(p, sc => {
    localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false;
    try { Game.state.v6u1.tips.nav = 1; V6ETour.skip?.(); } catch (e) { /* */ }
    window.__notes = []; if (!Game.__v7gN) { Game.__v7gN = 1; const o = Game.notify; Game.notify = function (m) { (window.__notes = window.__notes || []).push(String(m)); return o.apply(this, arguments); }; }
    Game.switchScene(sc);
  }, scene);
  await W(p, 700); await clean(p);
}
const clean = p => E(p, () => {
  UIManager.p5CloseModal(true); try { StoryTalk.close?.(true); } catch (e) { /* */ }
  try { V6ETour.run = null; } catch (e) { /* */ }
  document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = [];
  try { GameEvents.hideBanner?.(); } catch (e) { /* */ }
  if (Story._sayG) Story._sayG.until = 0; document.querySelectorAll('.story-say, #story-say').forEach(n => n.classList.add('hidden'));
  document.getElementById('aqw-confirm')?.remove();
  try { Goals7._q = []; Goals7._pend = []; } catch (e) { /* */ }
});
/** Into a real dive at `zone` (river by default), safe from hazards. */
async function dive(p, zone = 'river') {
  await E(p, z => { Story.say = () => {}; const gs = Game.state; gs.currentZone = z; gs.inventory.dive_basic = 1; gs.stamina = 100; Game._diveNext = true; Game.switchScene('fishing'); }, zone);
  await W(p, 900);
  await E(p, () => { UIManager.p5CloseModal?.(true); const d = Game.dive; d.o2Max = d.o2 = 300; d.pred.next = 1e9; for (const e of d.eels) e.cd = 1e9; for (const j of d.jellies) j.x = -9999; });
}
const snap = (p, type) => E(p, t => { const gs = Game.state, s0 = gs.score; Game.dive._snap({ f: new Fish(t, 'wild'), x: 300, y: 300, big: false }); return gs.score - s0; }, type);

/* ======================= 1. score values ======================= */
async function t1(p) {
  await fresh(p);
  ok(await E(p, () => V7G.SCORE.photoFirst === 8 && V7G.SCORE.photoRepeat === 2 && V7G.SCORE.catchFirst === 10), '1: V7G.SCORE = photo 8 / repeat 2 / first catch +10');
  await dive(p);
  const first = await snap(p, 7), again = await snap(p, 7);
  ok(first === 8, `1: first-ever photo of a species → 探索分 +8 (got ${first}; was 25)`);
  ok(again === 0, `1: the same species again in the same dive → +0 (got ${again})`);
  await E(p, () => { Game.dive.photosThisDive.clear(); }); // a new dive
  const rep = await snap(p, 7);
  ok(rep === 2, `1: photographed before, next dive → +2 (got ${rep}; was 5)`);
  const c = await E(p, () => {
    const gs = Game.state, sc = () => gs.score, out = {};
    const commit = t => { const s0 = sc(); FishingScene.prototype._commitCatch.call({ gs, _fightGrade: 'dive' }, new Fish(t, 'wild')); return sc() - s0; };
    out.first = commit(1); out.again = commit(1);
    out.firstUnc = commit(Object.values(FISH_TYPES).find(f => f.rarity === 'uncommon' && f.catchable).id);
    out.photoThenCatch = commit(7); // 7 was only photographed so far → still a first catch
    return out;
  });
  ok(c.first === 15, `1: first catch of a common species → 5 + 10 = ${c.first}`);
  ok(c.again === 3, `1: the same species again → half its rarity score (${c.again})`);
  ok(c.firstUnc === 25, `1: first uncommon catch → 15 + 10 = ${c.firstUnc}`);
  ok(c.first > first && c.photoThenCatch > first, `1: a first catch (${c.first}) beats a first photo (${first}); photographed-then-caught still pays the first-catch bonus (${c.photoThenCatch})`);
  await E(p, () => Game.switchScene('aqua')); await W(p, 300);
}

/* ======================= 2. photo-heavy diver before chapter 3 ======================= */
async function t2(p) {
  await fresh(p);
  await dive(p);
  const r = await E(p, () => {
    const gs = Game.state, ids = Object.keys(FISH_TYPES).map(Number);
    for (const t of ids) { Game.dive.photosThisDive.clear(); Game.dive._snap({ f: new Fish(t, 'wild'), x: 300, y: 300 }); }
    const afterPhotos = { score: gs.score, zones: gs.unlockedZones.slice(), n: ids.length };
    Game._addScore(5000); // …and plenty of catches on top
    return { afterPhotos, score: gs.score, zones: gs.unlockedZones.slice(), ch3: Chapter3.stage() };
  });
  ok(r.afterPhotos.score <= r.afterPhotos.n * 8 + 120, `2: photographing all ${r.afterPhotos.n} species gives ${r.afterPhotos.score} 探索分 (was ≈ ${r.afterPhotos.n * 25})`);
  ok(r.zones.length === 1 && r.zones[0] === 'river', `2: score ${r.score} before chapter 3 → still only 河川 (zones: ${r.zones.join(',')})`);
  await E(p, () => Game.switchScene('aqua')); await W(p, 300); await clean(p);
  // chapter 3 lands → 浅海滩涂 + 红树林 at once, the score-ready zones right after; 深海 waits for chapter 4
  const c3 = await E(p, async () => {
    const gs = Game.state; gs.story.ch3 = gs.story.ch3 || { stage: 'ready', paid: 800, scrap: 5, gift: true, items: [] }; gs.story.ch3.stage = 'ready';
    Chapter3.complete(); UIManager.p5CloseModal(true);
    const now = gs.unlockedZones.slice();
    await new Promise(r => setTimeout(r, 3000));
    return { now, later: gs.unlockedZones.slice() };
  });
  ok(['coastal', 'mangrove'].every(z => c3.now.includes(z)), `2: chapter 3 opens 浅海滩涂 + 红树林 (${c3.now.join(',')})`);
  ok(['ocean', 'tropical', 'polar', 'offshore'].every(z => c3.later.includes(z)) && !c3.later.includes('deep'), `2: with the score already there, 开放海洋 / 热带 / 极地 / 远洋 follow; 深海 waits (${c3.later.join(',')})`);
  const c4 = await E(p, async () => { const gs = Game.state; gs.story.ch4 = { stage: 'invited', day: 1 }; Chapter4.complete(); UIManager.p5CloseModal(true); await new Promise(r => setTimeout(r, 3000)); return gs.unlockedZones.includes('deep'); });
  ok(c4, '2: chapter 4 done + 探索分 2500 → 深海 opens');
  // score below the line after chapter 3 → the zone waits for the score
  const wait = await E(p, () => {
    localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true);
    const gs = Game.state; gs.story.ch3 = { stage: 'done', doneDay: 1 }; gs.unlockedZones.push('coastal', 'mangrove');
    Game._addScore(650); const a = gs.unlockedZones.includes('ocean') || gs.unlockedZones.includes('polar');
    Game._addScore(200); const b = gs.unlockedZones.includes('ocean') && gs.unlockedZones.includes('polar') && !gs.unlockedZones.includes('tropical');
    return { a, b, off: gs.unlockedZones.includes('offshore') };
  });
  ok(!wait.a && wait.b, `2: after chapter 3 the score still gates: 650 → no 开放海洋 / 极地; 850 → both, 热带 (1200) not yet`);
  await W(p, 300); await clean(p);
  ok(await E(p, () => { V7G.sweep(Game.state, true); return Game.state.unlockedZones.includes('offshore'); }), '2: …and 远洋渔场 opens with 开放海洋 once 小鲸号 is repaired');
}

/* ======================= 3. trolling needs the boat ======================= */
async function t3(p) {
  await fresh(p);
  const r = await E(p, () => {
    const gs = Game.state; gs.unlockedZones.push('ocean'); // e.g. 开放海洋 opened by chapter 7's supplies in some odd order
    Game._addScore(6000);
    const a = { off: gs.unlockedZones.includes('offshore'), troll: Trolling.checkUnlock(gs, true), boat: Boat.repaired(gs), ready: V7G.ready('offshore', gs) };
    gs.story.ch3 = { stage: 'done', doneDay: 1 }; V7G.sweep(gs, true);
    return { a, after: gs.unlockedZones.includes('offshore') };
  });
  ok(!r.a.off && !r.a.troll && !r.a.boat && !r.a.ready, `3: 探索分 6000 + 开放海洋 without 小鲸号 → 远洋渔场 stays shut (score route gone)`);
  ok(r.after, '3: 小鲸号 repaired → 远洋渔场 opens');
}

/* ======================= 4. locked UI text ======================= */
async function t4(p, K, shots) {
  await fresh(p, 'city');
  await E(p, () => { Game.state.score = 450; Game.switchScene('zones'); }); await W(p, 900); await clean(p);
  const rib = await E(p, () => { const t = id => document.querySelector(`#zone-view .chart-zone[data-zone="${id}"] .zc-sub`)?.textContent || ''; return { coastal: t('coastal'), ocean: t('ocean'), deep: t('deep'), offshore: t('offshore') }; });
  ok(rib.coastal === '需要：修好小鲸号' && rib.ocean === '需要：修好小鲸号+探索分 800' && rib.offshore === '需要：修好小鲸号+开放海洋' && /第四章/.test(rib.deep) && /修好小鲸号/.test(rib.offshore) && !/或/.test(Object.values(rib).join()), `${K} 4: chart ribbons say what's needed (${rib.coastal} | ${rib.ocean} | ${rib.deep} | ${rib.offshore})`);
  await E(p, () => { window.__notes = []; document.querySelector('#zone-view .chart-zone[data-zone="ocean"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await W(p, 250);
  const toast = await E(p, () => window.__notes.join(' | '));
  ok(/开放海洋 需要：修好小鲸号（第三章）\+ 探索分 800（现在 450）/.test(toast), `${K} 4: tap 开放海洋 → 「${toast}」`);
  if (shots) await shot(p, K, 'locked_zone');
  await E(p, () => { window.__notes = []; document.querySelector('#zone-view .chart-zone[data-zone="offshore"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await W(p, 200);
  const off = await E(p, () => window.__notes.join(' | '));
  ok(/修好小鲸号（第三章）/.test(off) && /开放海洋/.test(off) && !/探索分达到|或者/.test(off), `${K} 4: tap 远洋渔场 → 「${off}」`);
  await clean(p);
  // the 解锁指南 rows + 「下一步」 + the next-goal chip
  const g = await E(p, () => {
    const gs = Game.state, L = UnlockGuide.list(gs), row = id => L.find(x => x.id === id);
    return { zonesHow: row('zones').how, zonesNext: row('zones').next, boatHow: row('boat').how, bubNext: row('bubble').next, iceNext: row('icefish').next, pick: UnlockGuide.pick(gs)?.next || '', chip: NextGoal.guideText(row('zones'), gs) };
  });
  ok(/修好小鲸号（第三章）/.test(g.zonesHow) && /修好小鲸号（第三章）：浅海滩涂 · 红树林 · 极地冰川 700 · 开放海洋 800 · 热带海域 1200/.test(g.zonesHow) && /完成第四章「深蓝」：深海 2500/.test(g.zonesHow), `${K} 4: guide 钓鱼区域 lists each zone's story step + score`);
  ok(/浅海滩涂」需要：修好小鲸号（第三章）/.test(g.zonesNext), `${K} 4: guide 「下一步」 for zones → ${g.zonesNext}`);
  ok(!/探索分到 \d+ 也能直接解锁/.test(g.boatHow) && /只能靠小鲸号开放/.test(g.boatHow), `${K} 4: guide 小鲸号 row: no score route for 远洋渔场`);
  ok(/修好小鲸号（第三章）\+ 探索分 800/.test(g.bubNext) && /修好小鲸号（第三章）\+ 探索分 700/.test(g.iceNext), `${K} 4: 泡泡网 / 冰钓 rows name chapter 3 + score (${g.iceNext})`);
  ok(/修好小鲸号/.test(g.chip) && !/探索分 \d+\/\d+/.test(g.chip), `${K} 4: next-goal chip points at the story step (${g.chip})`);
  if (shots) {
    await E(p, () => { Game.switchScene('aqua'); QuestLog.tab = 'guide'; UIManager.openPanel('quest'); }); await W(p, 700);
    await E(p, () => { const el = document.querySelector('.ug-row[data-ug="zones"]'); el?.scrollIntoView({ block: 'center' }); }); await W(p, 300);
    await shot(p, K, 'guide');
    await E(p, () => UIManager.closePanel()); await W(p, 300);
  }
}

/* ======================= 5. old saves keep what they have ======================= */
async function t5(p) {
  await fresh(p);
  const r = await E(p, async () => {
    Game.save(1);
    const all = SaveSystem.getAll(), d = JSON.parse(JSON.stringify(all[1].data));
    delete d.v7g; d.unlockedZones = FISHING_ZONES.map(z => z.id); d.score = 900; d.collection = { 1: 1, 2: 1, 7: 1 };
    if (d.story) { delete d.story.ch3; delete d.story.ch4; }
    all[2] = { name: 'old', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(2); await new Promise(r => setTimeout(r, 1500)); UIManager.p5CloseModal(true);
    const gs = Game.state;
    Game._addScore(10); V7G.sweep(gs, true); Game.switchScene('zones'); await new Promise(r => setTimeout(r, 600));
    const locked = [...document.querySelectorAll('#zone-view .chart-zone.zone-blob-locked')].map(g => g.dataset.zone);
    return { zones: gs.unlockedZones.slice(), boat: Boat.repaired(gs), caught: Object.keys(V7G.st(gs).caught).sort().join(), locked, ch3: Chapter3.stage() };
  });
  ok(r.zones.length === 8 && r.ch3 !== 'done', `5: old save (all zones, chapter 3 not done) keeps all ${r.zones.length} zones after load + score + sweep`);
  ok(!r.locked.length, `5: …and the chart shows none of them locked (${r.locked.join(',') || 'none'})`);
  ok(r.boat, '5: an old save with 远洋渔场 open still counts 小鲸号 as repaired');
  ok(r.caught === '1,2,7', `5: species already in an old codex don't pay the first-catch bonus again (${r.caught})`);
  const rt = await E(p, async () => {
    const gs = Game.state; V7G.st(gs).caught[55] = 1; Game.save(3); Game.loadSave(3); await new Promise(r => setTimeout(r, 1200));
    return { saved: !!SaveSystem.load(3).data.v7g, kept: !!V7G.st(Game.state).caught[55] };
  });
  ok(rt.saved && rt.kept, '5: gs.v7g is saved (data.v7g) and loaded back');
  await clean(p);
}

/* ======================= 6. coins · pearls · 探索分 display ======================= */
async function t6(p, K, shots) {
  await fresh(p, 'aqua');
  await E(p, () => { const gs = Game.state; gs.coins = 1234; gs.pearls = 17; gs.score = 420; UIManager.updateHUD(); });
  await W(p, 300);
  const chip = await E(p, () => {
    const c = document.querySelector('#hud-resources .hud-coins'); const q = c.getBoundingClientRect(); const x = q.left + q.width / 2;
    const hits = [-21, -15, 0, 15, 21].map(dy => { const h = document.elementFromPoint(x, q.top + q.height / 2 + dy); return !!h && (h === c || c.contains(h)); });
    return { w: q.width, h: q.height, cy: q.top + q.height / 2, x, hit44: hits.every(Boolean), vis: q.width > 0, role: c.getAttribute('role') };
  });
  ok(chip.vis && chip.role === 'button' && chip.hit44, `${K} 6: the coin chip is a button with a 44 px tall tap target (${Math.round(chip.w)}×${Math.round(chip.h)} + hit area)`);
  await p.mouse.click(chip.x, chip.cy); await W(p, 300);
  const w = await E(p, () => {
    const el = document.getElementById('v7g-wallet'); if (!el || el.classList.contains('hidden')) return null;
    const q = el.getBoundingClientRect(), t = el.textContent, btn = el.querySelector('.v7g-w-go').getBoundingClientRect();
    const cells = [...el.querySelectorAll('.v7g-stat')].map(c => c.getBoundingClientRect().height);
    return { t, inView: q.left >= 0 && q.right <= innerWidth + 0.5 && q.bottom <= innerHeight, btnH: btn.height, minCell: Math.min(...cells) };
  });
  ok(!!w && /1234/.test(w.t) && /珍珠\s*17/.test(w.t) && /探索分\s*420/.test(w.t) && /图鉴/.test(w.t), `${K} 6: tap → popover shows 金币 1234 · 珍珠 17 · 探索分 420 · 图鉴`);
  ok(!!w && w.inView && w.btnH >= 44 && w.minCell >= 44, `${K} 6: popover fits the screen, buttons ≥ 44 px (guide ${w && Math.round(w.btnH)}, cells ${w && Math.round(w.minCell)})`);
  ok(!!w && /浅海滩涂/.test(w.t) && /修好小鲸号/.test(w.t), `${K} 6: popover names the next zone and what it needs`);
  if (shots) await shot(p, K, 'wallet');
  await p.mouse.click(5, Math.round((await E(p, () => innerHeight)) / 2)); await W(p, 250);
  ok(await E(p, () => document.getElementById('v7g-wallet').classList.contains('hidden')), `${K} 6: tapping elsewhere closes it`);
  // 更多: the stat row; 探索分 opens the 解锁指南
  await E(p, () => { V6U1.ensurePanel('more', '更多', 'more'); UIManager.openPanel('more'); }); await W(p, 600);
  const m = await E(p, () => {
    const row = document.querySelector('#panel-more .v7g-stats'); if (!row) return null;
    const hs = [...row.querySelectorAll('.v7g-stat')].map(c => c.getBoundingClientRect().height);
    return { t: row.textContent, minH: Math.min(...hs), n: hs.length };
  });
  ok(!!m && m.n === 4 && /17/.test(m.t) && /420/.test(m.t) && m.minH >= 44, `${K} 6: 更多 opens with a 金币 · 珍珠 · 探索分 · 图鉴 row (min ${m && Math.round(m.minH)} px)`);
  if (shots) await shot(p, K, 'more_stats');
  await E(p, () => document.querySelector('#panel-more .v7g-stat-btn').click()); await W(p, 600);
  ok(await E(p, () => UIManager.active === 'quest' && QuestLog.tab === 'guide' && !!document.querySelector('.ug-list')), `${K} 6: 探索分 → 解锁指南`);
  await E(p, () => UIManager.closePanel()); await W(p, 200);
}

(async () => {
  const b = await chromium.launch();
  const SHOT_DIR = process.env.GATES7_SHOTS;
  // logic once (desktop), display at every size
  let p = await boot(b, 'desktop');
  for (const t of [t1, t2, t3, t5]) { try { await t(p); } catch (e) { ok(false, `${t.name} crashed: ${e.message}`); } }
  try { await t4(p, 'desktop', false); await t6(p, 'desktop', !!SHOT_DIR); } catch (e) { ok(false, `desktop UI crashed: ${e.message}`); }
  ok(!p.errs.length, `desktop: no page errors${p.errs.length ? ': ' + p.errs.slice(0, 3).join(' / ') : ''}`);
  await p.context().close();
  for (const K of ['phone', 'ipad']) {
    p = await boot(b, K);
    try { await t4(p, K, true); await t6(p, K, true); } catch (e) { ok(false, `${K} crashed: ${e.message}`); }
    ok(!p.errs.length, `${K}: no page errors${p.errs.length ? ': ' + p.errs.slice(0, 3).join(' / ') : ''}`);
    await p.context().close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
