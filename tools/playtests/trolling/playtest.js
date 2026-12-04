// V3-E trolling (拖钓 · 远洋渔场) playtest with real input. Usage: node tools/playtests/trolling/playtest.js [desktop|phone|both]
// Screenshots: .smoke/playtests/trolling/ (or $TROLL_SHOTS). Exits 1 on any FAIL.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.TROLL_SHOTS || path.join(ROOT, '.smoke/playtests/trolling')) + '/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };

async function boot(kind) {
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    Game.newGame(1); Story.skip?.(); UIManager.p5CloseModal?.(true);
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny'; window.getCurrentSeason = () => 'summer';
    window.__catches = []; GameBus.on('catch', (f, info) => window.__catches.push({ type: f.type, troll: !!(info && info.troll), zone: Game.state.currentZone }));
    if (typeof GameEvents !== 'undefined') GameEvents.debug.typhoon(false); // deterministic: no typhoon closing the sea today
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => UIManager.p5CloseModal?.(true));
  return { browser, page, errors, kind, touch: kind === 'phone' };
}
const E = (page, fn, arg) => page.evaluate(fn, arg);
/** Click / tap the centre of a selector after checking it is the top element there. */
async function realClick(t, sel, { hold = false } = {}) {
  const { page } = t;
  const box = await page.locator(sel).first().boundingBox();
  if (!box) return false;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const top = await E(page, ({ x, y, sel }) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(sel)); }, { x, y, sel });
  if (hold) { await page.mouse.move(x, y); await page.mouse.down(); }
  else if (t.touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  return top;
}
const S = page => E(page, () => {
  const sc = Game.fishing, T = sc && sc._troll, gs = Game.state;
  return { scene: Game.scene, zone: gs.currentZone, st: sc && sc.state, running: T && T.running, fuel: T && T.fuel, speed: T && T.speed, rods: T ? T.rods.map(r => r.st) : [],
    coins: gs.coins, stamina: gs.stamina, minute: gs.clock.minute, basket: gs.basket.length, caught: gs.stats.caught, tr: JSON.parse(JSON.stringify(gs.trolling || null)),
    hud: !document.getElementById('troll-hud')?.classList.contains('hidden') };
});
async function waitFor(page, fn, ms = 10000, arg) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(page, fn, arg)) return true; await page.waitForTimeout(40); } return false; }
/** Bang-bang reeling with the mouse on the canvas until the fight ends. */
async function fight(t, thr = 0.68) {
  const { page } = t;
  const p = await E(page, () => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.7 }; });
  await page.mouse.move(p.x, p.y);
  let down = await E(page, () => Game.fishing.holding);
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    const s = await E(page, () => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0, held: Game.fishing.holding }));
    if (s.st !== 'fight') { if (down) await page.mouse.up(); return s.st; }
    const want = s.T < thr;
    if (want && !s.held) { if (down) await page.mouse.up(); await page.mouse.down(); down = true; }
    else if (!want && s.held) { if (!down) await page.mouse.down(); await page.mouse.up(); down = false; }
    await page.waitForTimeout(12);
  }
  if (down) await page.mouse.up();
  return 'timeout';
}
const tapCanvasReveal = async (t, i) => {
  const b = await E(t.page, i => { const r = Game.canvas.getBoundingClientRect(), b = Game.fishing.reveal.buttons[i]; return { x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2 }; }, i);
  if (t.touch) await t.page.touchscreen.tap(b.x, b.y); else await t.page.mouse.click(b.x, b.y);
};
/** The same check as tools/click_audit.js, for the visible trolling / chart targets. */
const audit = (page, label) => E(page, label => {
  const out = [];
  for (const el of document.querySelectorAll('#troll-hud [onclick], #troll-hud button, #zone-view [onclick], #zone-view [role="button"]')) {
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('.hidden') || el.closest('[aria-hidden="true"]')) continue;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el)) continue;
    if (hit.closest('#p5-modal, #panel-backdrop, .p5-modal, #fish-detail-overlay, .panel.panel-open')) continue;
    const hc = hit.closest('[onclick], button, [role="button"]');
    if (hc && el.getAttribute('onclick') && hc.getAttribute('onclick') === el.getAttribute('onclick')) continue;
    out.push(`${label}: "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20)}" covered by ${hit.tagName.toLowerCase()}#${hit.id}.${String(hit.className?.baseVal ?? hit.className).split(' ')[0]}`);
  }
  return out;
}, label);
const hideBubble = page => E(page, () => { if (Story._sayG) Story._sayG.until = 0; });

async function run(kind) {
  const t = await boot(kind), { page, errors } = t, K = kind === 'phone' ? 'phone' : 'desktop';
  console.log(`== ${K} ==`);
  // ── 1. unlock: locked on a new game; the boat route (开放海洋 + 小鲸号) opens it on the chart ──
  let s = await S(page);
  ok(!(await E(page, () => Game.state.unlockedZones.includes('offshore'))), 'offshore is locked on a new game');
  ok(await E(page, () => FISHING_ZONES.some(z => z.id === 'offshore' && z.unlockScore > FISHING_ZONES.find(o => o.id === 'ocean').unlockScore)), 'unlockScore comes after 开放海洋');
  await E(page, () => { Game.switchScene('zones'); });
  await page.waitForTimeout(700);
  ok(await E(page, () => !!document.querySelector('#zone-view .chart-zone.zone-blob-locked[data-zone="offshore"]')), 'sea chart shows a locked 远洋渔场');
  await E(page, () => { const gs = Game.state; gs.unlockedZones.push('ocean'); gs.story = gs.story || {}; gs.story.ch3 = { stage: 'done' }; gs.story.ch4 = { stage: 'done' }; gs.coins = 500; Game.switchScene('city'); });
  await E(page, () => Game.switchScene('zones')); await page.waitForTimeout(900);
  await E(page, () => UIManager.p5CloseModal?.(true));
  ok(await E(page, () => Game.state.unlockedZones.includes('offshore')), 'ocean + repaired 小鲸号 unlock the offshore zone');
  ok(await E(page, () => !document.querySelector('#zone-view .zc-act-dive[data-zone="offshore"]') && document.querySelector('#zone-view .zc-act-troll .zc-act-t')?.textContent === '拖钓'), 'offshore pill reads 拖钓 (no dive pill)');
  ok(await E(page, () => !!(Story._sayG && /远洋渔场/.test(Story._sayG.text))), 'first-time captain tip on the chart');
  await page.screenshot({ path: OUT + `${K}_1_zone_entry.png` });
  const ca = await audit(page, 'chart'); ok(!ca.length, `chart click audit (${ca.join(' | ') || 'clean'})`);
  await hideBubble(page);
  const st0 = await S(page);
  ok(await realClick(t, '#zone-view .zc-act-troll'), '拖钓 pill is the top element under the pointer');
  await waitFor(page, () => Game.scene === 'fishing', 6000);
  await page.waitForTimeout(1300);
  s = await S(page);
  ok(s.scene === 'fishing' && s.zone === 'offshore' && s.hud && !s.running, `sailed to 远洋渔场, trolling HUD up (scene=${s.scene} zone=${s.zone} hud=${s.hud})`);
  ok(s.minute - st0.minute >= 30, `boat ride costs time (${s.minute - st0.minute} min)`);
  ok(await E(page, () => /开始拖钓/.test(Story._sayG?.text || '')), 'first-time captain tip in the trolling scene');
  await page.screenshot({ path: OUT + `${K}_2_idle.png` });
  await hideBubble(page);
  let a = await audit(page, 'troll-idle'); ok(!a.length, `idle click audit (${a.join(' | ') || 'clean'})`);

  // ── 2. start a run: fuel coins, stamina and time ──
  const b0 = await S(page);
  ok(await realClick(t, '#troll-hud .tr-go'), '开始拖钓 is the top element');
  await page.waitForTimeout(300);
  s = await S(page);
  ok(s.running && s.fuel > 0.9, 'the run starts with a full tank');
  ok(b0.coins - s.coins === 30, `fuel costs 30 coins (${b0.coins} → ${s.coins})`);
  ok(b0.stamina - s.stamina >= 6, `stamina spent (${b0.stamina} → ${s.stamina})`);
  ok(s.minute - b0.minute >= 15, `setting the lines costs time (${s.minute - b0.minute} min)`);
  ok(s.tr && s.tr.runs === 1, 'gs.trolling.runs counts runs');
  await page.waitForTimeout(1700);
  s = await S(page);
  ok(s.rods.every(r => r === 'set'), `three lines out (${s.rods})`);
  await hideBubble(page);
  a = await audit(page, 'troll-run'); ok(!a.length, `running click audit (${a.join(' | ') || 'clean'})`);
  // speed: keyboard + button
  if (!t.touch) { await page.keyboard.press('ArrowUp'); ok((await S(page)).speed === 2, '↑ speeds up'); }
  ok(await realClick(t, '#troll-hud .tr-sp[data-a="sp0"]'), '慢 button is the top element');
  ok((await S(page)).speed === 0, 'speed button sets 慢');
  await page.waitForTimeout(1500);
  const v0 = await E(page, () => Game.fishing._troll.v);
  ok(v0 > 0.4 && v0 < 0.7, `the boat trolls at slow speed (v=${v0.toFixed(2)})`);
  ok(await E(page, () => Game.fishing._troll.fuel < 1), 'fuel burns while trolling');

  // ── 3. species model ──
  const dist = await E(page, () => {
    const T = Game.fishing._troll, G = T.geo(), out = {}, keep = T.speed, signs = T.signs; T.signs = [];
    for (const sp of [0, 2]) for (const ri of [1, 2]) { T.speed = sp; const c = {}; for (let i = 0; i < 3000; i++) { const d = T.pickSpecies(T.rods[ri], G); const k = d ? d.id : 0; c[k] = (c[k] || 0) + 1; } out[`${sp}/${ri}`] = c; }
    T.speed = keep; T.signs = signs;
    return { out, pool: FISHING_ZONES.find(z => z.id === 'offshore').fishPool, zonesOk: FISHING_ZONES.find(z => z.id === 'offshore').fishPool.every(id => FISH_INFO[id].zones.includes('offshore')) };
  });
  const ids = Object.values(dist.out).flatMap(c => Object.keys(c).map(Number)).filter(Boolean);
  ok(ids.every(id => dist.pool.includes(id)), 'every trolled species is in the offshore fishPool');
  ok(dist.zonesOk, 'FISH_INFO zones include offshore for the whole pool');
  ok((dist.out['2/2'][30] || 0) > (dist.out['0/2'][30] || 0) * 2, `fast + big plug favours 旗鱼 (${dist.out['2/2'][30] || 0} vs slow ${dist.out['0/2'][30] || 0})`);
  const ratio = k => ((dist.out[k][54] || 0) + 1) / ((dist.out[k][30] || 0) + (dist.out[k][55] || 0) + 1);
  ok(ratio('0/1') > ratio('2/1') * 2, `slow + jig: 锤头鲨 over 旗鱼/剑鱼 (${ratio('0/1').toFixed(2)} vs fast ${ratio('2/1').toFixed(2)})`);

  // ── 4. a double strike → 抢竿 by tapping the rod button → the normal fight → reveal ──
  await E(page, () => { const T = Game.fishing._troll, G = T.geo(); Game.fishing.debugSpecies = null; T._startChase(T.rods[0], FISH_TYPES[51], G); T._startChase(T.rods[1], FISH_TYPES[56], G, 0.2); T.rods[0].fish._refuse = T.rods[1].fish._refuse = false; });
  ok(await waitFor(page, () => Game.fishing._troll.rods.filter(r => r.st === 'strike').length === 2, 5000), 'double strike: two rods go off');
  await page.waitForTimeout(250);
  s = await S(page);
  ok(s.speed === 0 && (await E(page, () => Game.fishing._troll.v)) < 0.5, 'the boat throttles back on a strike');
  ok(await E(page, () => /抢竿|双响/.test(Game.fishing._hintText())), 'hint tells you to grab the rod');
  await hideBubble(page);
  await page.screenshot({ path: OUT + `${K}_3_strike.png` });
  a = await audit(page, 'troll-strike'); ok(!a.length, `strike click audit (${a.join(' | ') || 'clean'})`);
  const c0 = await S(page);
  ok(await realClick(t, '#troll-hud .tr-rod[data-a="rod0"]', { hold: !t.touch }), 'rod 1 button is the top element');
  await page.waitForTimeout(120);
  s = await S(page);
  ok(s.st === 'fight' && s.rods[0] === 'fight' && s.rods[1] === 'hooked', `抢竿 → normal fight, the other fish waits on the line (${s.st} ${s.rods})`);
  ok(!s.hud, 'trolling HUD hides during the fight');
  ok(await E(page, () => !!Game.fishing.fight && Game.fishing.hooked && Game.fishing.hooked.type === 51), 'FishFight runs on the hooked 鬼头刀');
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + `${K}_4_fight.png` });
  let res = await fight(t);
  if (res !== 'land' && res !== 'reveal') { // one retry with an easy fish so the rest of the test runs
    console.log('  (fight result ' + res + ', retrying)');
    await waitFor(page, () => Game.fishing.state === 'idle', 4000);
    await E(page, () => { const T = Game.fishing._troll, G = T.geo(); for (const r of T.rods) if (r.st === 'strike' || r.st === 'hooked') T._miss(r); T.rods[0].st = 'set'; T._startChase(T.rods[0], FISH_TYPES[51], G); T.rods[0].fish._refuse = false; });
    await waitFor(page, () => Game.fishing._troll.rods[0].st === 'strike', 5000);
    await E(page, () => Game.fishing._troll.grabIdx(0));
    res = await fight(t, 0.62);
  }
  ok(res === 'land' || res === 'reveal', `fight landed (${res})`);
  await waitFor(page, () => Game.fishing.state === 'reveal', 4000);
  await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + `${K}_5_reveal.png` });
  s = await S(page);
  ok(s.caught === c0.caught + 1, 'catch committed once (stats.caught +1)');
  ok(await E(page, () => window.__catches.length === 1 && window.__catches[0].troll && window.__catches[0].zone === 'offshore'), "GameBus 'catch' fired with the trolling flag, currentZone = offshore");
  ok(await E(page, () => !!Game.state.collection[51]), 'collection / codex knows 鬼头刀');
  ok(await E(page, () => !Game.state.codexRecords || !!Game.state.codexRecords[51]), 'codex record written');
  ok(s.tr.catches === 1 && s.tr.best[51] > 0, 'trolling log: catches + personal best');
  await tapCanvasReveal(t, 0);
  await page.waitForTimeout(400);
  s = await S(page);
  ok(s.basket === c0.basket + 1 && s.st === 'idle', `kept: basket +1 (${c0.basket} → ${s.basket})`);
  ok(s.rods[0] === 'reset', `the landed rod is re-set (${s.rods})`);
  // the fish that waited on rod 2 strikes again (unless it shook loose)
  const second = s.rods[1];
  if (second === 'strike') {
    ok(true, 'the waiting fish is back on: rod 2 strikes');
    if (!t.touch) {
      await page.keyboard.down('2'); await page.waitForTimeout(150);
      ok((await S(page)).st === 'fight', 'key 2 grabs rod 2');
      await page.keyboard.up('2');
    } else { await realClick(t, '#troll-hud .tr-rod[data-a="rod1"]'); }
    if ((await S(page)).st === 'fight') {
      res = await fight(t);
      if (res === 'land' || res === 'reveal') { await waitFor(page, () => Game.fishing.state === 'reveal', 4000); await page.waitForTimeout(400); if (t.touch) await tapCanvasReveal(t, 1); else await page.keyboard.press('Escape'); }
      await waitFor(page, () => Game.fishing.state === 'idle', 5000);
      ok(true, `second fish fought (${res})`);
    }
  } else ok(second === 'reset' || second === 'set', `the waiting fish came off meanwhile (${second})`);
  await waitFor(page, () => Game.fishing.state === 'idle', 4000);

  // ── 5. a missed strike: the fish gets away ──
  await E(page, () => { const T = Game.fishing._troll, G = T.geo(); const r = T.rods[2]; r.st = 'set'; T._startChase(r, FISH_TYPES[52], G); r.fish._refuse = false; });
  await waitFor(page, () => Game.fishing._troll.rods[2].st === 'strike', 5000);
  const missed0 = await E(page, () => Game.fishing._troll.run.missed);
  ok(await waitFor(page, () => Game.fishing._troll.rods[2].st === 'reset', 6000), 'too slow: the fish throws the lure, the rod resets');
  ok(await E(page, m => Game.fishing._troll.run.missed === m + 1, missed0), 'missed strike counted');

  // ── 5b. a 巨物 on the line: 蓝鳍金枪鱼 goes through the shared fight path as a boss (js/boss.js) ──
  if (await E(page, () => typeof BossFight !== 'undefined')) {
    await E(page, () => { const T = Game.fishing._troll, G = T.geo(), r = T.rods[2]; r.st = 'set'; T._startChase(r, FISH_TYPES[53], G); r.fish._refuse = false; });
    await waitFor(page, () => Game.fishing._troll.rods[2].st === 'strike', 5000);
    await E(page, () => Game.fishing._troll.grabIdx(2));
    ok(await E(page, () => Game.fishing.state === 'fight' && !!(Game.fishing.fight && Game.fishing.fight.boss)), 'a 蓝鳍金枪鱼 strike becomes a 巨物 boss fight');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: OUT + `${K}_4b_boss.png` });
    res = await fight(t, 0.6);
    let shown = false;
    for (let i = 0; i < 60; i++) {
      const st = await E(page, () => Game.fishing.state);
      if (st === 'idle') break;
      if (st === 'bossshow') { await page.waitForTimeout(1500); if (!shown) { shown = true; await page.screenshot({ path: OUT + `${K}_5b_boss_show.png` }); } await page.keyboard.press('Enter'); }
      else if (st === 'reveal') { await page.waitForTimeout(300); await page.keyboard.press('Escape'); }
      await page.waitForTimeout(250);
    }
    ok(await waitFor(page, () => Game.fishing.state === 'idle', 3000), `boss fight resolved back to trolling (${res}${shown ? ', result show' : ''})`);
    await E(page, () => { const T = Game.fishing._troll; for (const r of T.rods) if (['chase', 'strike', 'hooked'].includes(r.st)) T._miss(r); });
  }

  // ── 6. natural bites: birds pass over the lures ──
  await E(page, () => { TROLL_BITE.base = 0.25; const T = Game.fishing._troll; T.speed = 1; T._spawnSign(T.geo()); T.signs[T.signs.length - 1].x = T.geo().W * 0.5; T.fuel = 1; });
  ok(await waitFor(page, () => Game.fishing._troll.rods.some(r => r.st === 'chase' || r.st === 'strike'), 15000), 'a natural bite happens while trolling');
  await E(page, () => { TROLL_BITE.base = 0.0095; const T = Game.fishing._troll; for (const r of T.rods) if (['chase', 'strike', 'hooked'].includes(r.st)) T._miss(r); });

  // ── 7. out of fuel → the run ends, summary + start card ──
  await E(page, () => { Game.fishing._troll.fuel = 0.0005; });
  ok(await waitFor(page, () => !Game.fishing._troll.running, 5000), 'out of fuel: the run ends');
  await page.waitForTimeout(300);
  s = await S(page);
  ok(s.rods.every(r => r === 'stow') && s.hud, 'rods stowed, start card back');
  ok(await E(page, () => /上一趟：\d+ 条/.test(document.querySelector('#troll-hud .tr-last')?.textContent || '')), 'start card shows the last run');

  // ── 7b. V3-G events: a typhoon closes the sea; 鱼汛 bonuses steer the species pick ──
  if (await E(page, () => typeof GameEvents !== 'undefined')) {
    await E(page, () => { window.__n = []; const o = Game.notify; Game.notify = (m, k) => { window.__n.push(m); return o.call(Game, m, k); }; GameEvents.debug.typhoon(true); });
    await page.waitForTimeout(300);
    ok(await E(page, () => /台风/.test(document.querySelector('#troll-hud .tr-last')?.textContent || '') && document.querySelector('#troll-hud .tr-go').classList.contains('tr-closed')), 'typhoon: the start card shows why the sea is closed');
    await E(page, () => Game.fishing._troll.startRun());
    ok(await E(page, () => !Game.fishing._troll.running && window.__n.some(m => /台风/.test(m))), 'typhoon: a run cannot start (reason shown)');
    const pick = await E(page, () => {
      const o = GameEvents.biteBonus, T = Game.fishing._troll, G = T.geo(); T.speed = 1; T.signs = [];
      const count = () => { let n = 0; for (let i = 0; i < 400; i++) { const d = T.pickSpecies(T.rods[1], G); if (d && d.id === 54) n++; } return n; };
      GameEvents.biteBonus = () => 1; const base = count();
      GameEvents.biteBonus = (z, id) => (z === 'offshore' && id === 54 ? 60 : 1); const boosted = count();
      GameEvents.biteBonus = o; return { base, boosted };
    });
    ok(pick.boosted > 150 && pick.boosted > pick.base * 3, `GameEvents.biteBonus steers the trolling pick (锤头鲨 ${pick.base} → ${pick.boosted} of 400)`);
    await E(page, () => GameEvents.debug.typhoon(false));
  }

  // ── 8. save / load (and an old save without gs.trolling) ──
  const trBefore = (await S(page)).tr;
  await E(page, () => { Game.state.currentZone = 'offshore'; Game.save(1); });
  await page.waitForTimeout(200);
  await E(page, () => Game.loadSave(1)); await page.waitForTimeout(900);
  await E(page, () => UIManager.p5CloseModal?.(true));
  s = await S(page);
  ok(s.tr && JSON.stringify(s.tr) === JSON.stringify(trBefore) && s.tr.runs === 1 && s.tr.catches >= 1 && s.tr.tips.intro, `gs.trolling survives save/load (${JSON.stringify(s.tr)})`);
  ok(await E(page, () => Game.state.unlockedZones.includes('offshore') && Game.state.currentZone === 'offshore'), 'zone unlock + current zone survive');
  await E(page, () => { const all = SaveSystem.getAll(); delete all[1].data.trolling; all[1].data.unlockedZones = ['river']; all[1].data.currentZone = 'offshore'; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(1); });
  await page.waitForTimeout(900);
  s = await S(page);
  ok(s.tr && s.tr.runs === 0 && typeof s.tr.tips === 'object', 'an old save without trolling data loads with defaults');

  // ── 9. leaving mid-run reels everything in ──
  await E(page, () => { const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = 'offshore'; gs.coins = 500; gs.stamina = 100; Game.switchScene('fishing'); });
  await page.waitForTimeout(600);
  await E(page, () => Game.fishing._troll ? Game.fishing._troll.startRun() : (Game.fishing._ensureTroll(), Game.fishing._troll.startRun()));
  await page.waitForTimeout(500);
  ok((await S(page)).running, 'a second run starts');
  await E(page, () => Game.switchScene('home')); await page.waitForTimeout(300);
  s = await S(page);
  ok(!s.running && !s.hud && s.rods.every(r => r === 'stow'), 'leaving the scene ends the run and hides the HUD');
  // normal fishing elsewhere still works and renders without the trolling layer
  await E(page, () => { Game.state.currentZone = 'ocean'; Game.switchScene('fishing'); }); await page.waitForTimeout(600);
  ok(await E(page, () => Game.fishing.env.constructor.name === 'FishingEnv' && document.getElementById('troll-hud').classList.contains('hidden')), 'back at 开放海洋: normal fishing scene, no trolling HUD');

  ok(!errors.length, `no page errors (${errors.slice(0, 3).join(' | ')})`);
  await t.browser.close();
}

(async () => {
  const which = process.argv[2] || 'both';
  for (const k of which === 'both' ? ['desktop', 'phone'] : [which]) {
    try { await run(k); } catch (e) { ok(false, `${k} crashed: ${e.stack || e.message}`); }
  }
  console.log(fails ? `\n${fails} FAIL(s)` : '\nALL TROLLING CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
