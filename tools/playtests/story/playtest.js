// Phase 9b story playtest: ch3 repair → ch5 contest (lose, rematch, win) → ch6 legend → credits.
// usage: node playtest.js [desktop|phone] [outDir]
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..');
const vp = process.argv[2] || 'desktop';
const OUT = process.argv[3] || require('path').resolve(__dirname, '../../../.smoke/playtests/story') + '/';
fs.mkdirSync(OUT, { recursive: true });
const CTX = vp === 'phone' ? { ...devices['iPhone 13'], deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext(CTX);
  const p = await ctx.newPage();
  const errs = [], checks = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); if (m.type() === 'warning' && /p9|ch3|ch6|quest/i.test(m.text())) errs.push('warn: ' + m.text()); });
  const W = ms => p.waitForTimeout(ms);
  const E = (fn, a) => p.evaluate(fn, a);
  const shot = async name => { await p.screenshot({ path: path.join(OUT, `${vp}_${name}.png`) }); };
  const ok = (cond, msg) => { checks.push((cond ? 'PASS ' : 'FAIL ') + msg); };
  const click = async (sel, opt = {}) => { await p.click(sel, { timeout: 5000, ...opt }); };
  const tab = async s => { await click(`.scene-tab[data-scene="${s}"]`); await W(900); };
  const talkThrough = async (stopAt, onStop) => {
    for (let i = 0; i < 60; i++) {
      if (await p.isVisible('#p9-talk .tk-ok')) break;
      if (stopAt && onStop) {
        const t = await p.textContent('#p9-talk .tk-text');
        if (t && t.includes(stopAt)) { await W(500); await onStop(); stopAt = null; }
      }
      await click('#p9-talk .tk-box', { position: { x: 30, y: 30 } }); await W(260);
    }
    await W(300);
    await click('#p9-talk .tk-ok');
    await W(700);
  };
  const sleepDay = async () => {
    await E(() => Game.sleep());
    await p.waitForSelector('.p5-summary .ds-go', { timeout: 15000 });
    await W(400);
    await click('.p5-summary .ds-go');
    await W(2600);
  };
  const questText = async () => {
    await click('.menu-btn[data-panel="quest"]'); await W(700);
    const t = await p.textContent('#panel-quest .ql-cur');
    await E(() => UIManager.closePanel()); await W(400);
    return (t || '').replace(/\s+/g, ' ');
  };
  const closeBanner = async () => { if (await p.isVisible('#story-banner .sb-ok')) { await click('#story-banner .sb-ok'); await W(600); } };
  const saveLoad = async () => { await E(() => { Game._autosave(); Game.loadSave(1); }); await W(2400); };

  await p.goto('file://' + ROOT + '/index.html'); await W(700);
  await E(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); });
  await W(1800);
  await E(() => { const st = Game.state.story; st.ch2 = { stage: 'done', day: 1, doneDay: 1 }; });

  /* ---------------- CHAPTER 3 ---------------- */
  // 3 game days after chapter 2 → the captain sends word
  for (let i = 0; i < 3; i++) await sleepDay();
  await W(1500);
  ok(await E(() => Game.state.story.ch3?.stage === 'invited'), 'ch3 triggers 3 days after ch2 (day ' + await E(() => Clock.state().day) + ')');
  let q = await questText(); ok(q.includes('码头'), 'quest log (ch3 invited): ' + q.slice(0, 60));
  await tab('city');
  await click('.town-loc[data-loc="bounty"]'); await W(1400);
  ok(await p.isVisible('#p9-talk'), 'captain talk opens at the bounty board');
  await talkThrough('三样东西', () => shot('01_captain_request'));
  ok(await E(() => Game.state.story.ch3.stage === 'repair'), 'ch3 stage repair after the talk');
  q = await questText(); ok(q.includes('凑齐修船'), 'quest log (repair): ' + q.slice(0, 60));
  // quest card at home; pay coins with a real click on the card button
  await E(() => { Game.state.coins = 950; UIManager.updateHUD(); });
  await tab('home'); await W(800);
  ok(await p.isVisible('#p9-quest-card[data-where="home"]'), 'quest card visible at home');
  await shot('02_quest_card');
  await click('#p9-quest-card .qc-act'); await W(500);
  ok(await E(() => Game.state.story.ch3.paid === 800 && Game.state.coins === 150), 'paid 800 via the quest card');
  // save / load mid-chapter
  await saveLoad();
  ok(await E(() => Game.state.story.ch3.stage === 'repair' && Game.state.story.ch3.paid === 800), 'save/load keeps ch3 progress');
  // junk on the hook: go fishing at the river and land catches through the real _commitCatch
  await E(() => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); }); await W(1500);
  for (let i = 0; i < 5; i++) {
    await E(() => { const c = Game.state.story.ch3; c.dry = 13; const f = new Fish(1, 'basket'); Game.fishing._commitCatch(f); });
    await W(i === 2 ? 900 : 300);
    if (i === 2) await shot('03_junk_catch');
  }
  ok(await E(() => Game.state.story.ch3.scrap === 5), 'five scrap parts from the catch hook');
  // a 6% roll without pity at the coastal zone does nothing when the repair is done with scrap
  // gift to the captain (real clicks)
  await E(() => { const f = new Fish(21, 'basket'); Game.state.basket.push(f); Game._onTrip = false; Game.switchScene('city'); }); await W(900);
  await click('.town-loc[data-loc="bounty"]'); await W(1200);
  await click('.npc-card[data-npc="captain"] .npc-gift'); await W(600);
  await click('.p6-gift .gift-row'); await W(700);
  ok(await E(() => Game.state.story.ch3.gift === true), 'gift to the captain counts');
  await W(2600);
  ok(await p.isVisible('#p9-talk'), 'launch talk at the dock when ready');
  await talkThrough();
  await W(800);
  await shot('04_ch3_banner');
  ok(await E(() => Game.state.story.ch3.stage === 'done' && ['coastal', 'mangrove'].every(z => Game.state.unlockedZones.includes(z))), 'ch3 done, 浅海滩涂 + 红树林 unlocked');
  await closeBanner();

  /* ---------------- CHAPTER 5 ---------------- */
  q = await questText(); ok(q.includes('潜水'), 'quest log after ch3 points to ch4 (diving): ' + q.slice(0, 60));
  await E(() => { Game.state.story.ch4 = { stage: 'done', day: Clock.state().day }; Game.state.tank.stars = 3; StoryChapters.check(); }); await W(600);
  ok(await E(() => Game.state.story.ch5?.stage === 'invited'), 'ch5 starts at 3★ after ch3');
  q = await questText(); ok(q.includes('西装'), 'quest log (ch5 invited): ' + q.slice(0, 60));
  await tab('tank'); await W(800);
  ok(await p.isVisible('#p9-talk'), 'shark challenge talk in the aquarium');
  await talkThrough('我的分数先亮给你', () => shot('05_shark_challenge'));
  const cd = await E(() => Game.state.story.ch5.contestDay - Clock.state().day);
  ok(await E(() => Game.state.story.ch5.stage === 'challenged') && cd === 7, 'contest set 7 days ahead');
  q = await questText(); ok(q.includes('评比之夜还有 7 天'), 'quest log (challenged): ' + q.slice(0, 70));
  await tab('home'); await W(600); await shot('06_quest_card_ch5');
  await click('.menu-btn[data-panel="quest"]'); await W(900); await shot('06b_quest_log_ch5'); await E(() => UIManager.closePanel()); await W(400);
  // LOSE: jump to contest night with the starter tank
  await E(() => { const c = Game.state.story.ch5; Game.state.clock.day = c.contestDay; Game.state.clock.minute = 1139; Game.switchScene('tank'); });
  await W(1500); await E(() => Clock.advance(1));
  await p.waitForSelector('#p9-contest.show', { timeout: 8000 });
  await W(5200); await shot('07_contest_reveal');
  await p.waitForSelector('#p9-contest .ct-ok:not(.hidden)', { timeout: 12000 }); await W(900);
  await shot('08_contest_lose');
  await click('#p9-contest .ct-ok'); await W(900);
  await talkThrough();
  ok(await E(() => { const c = Game.state.story.ch5; return c.stage === 'challenged' && c.round === 2 && c.contestDay === Clock.state().day + 7 && c.results.length === 1 && !c.results[0].win; }), 'lose → rematch round 2 in 7 days');
  await saveLoad();
  ok(await E(() => Game.state.story.ch5.round === 2 && Game.state.story.ch5.results.length === 1), 'save/load keeps ch5 round + results');
  // WIN: a lovely tank, then rematch night
  await E(() => {
    const gs = Game.state;
    for (const id of ['deco_castle', 'deco_clam', 'deco_arch', 'deco_anemone', 'deco_lantern', 'deco_chest', 'deco_coral', 'deco_fern', 'deco_driftwood']) {
      gs.inventory[id] = (gs.inventory[id] || 0) + 1; gs.tank.decor.push({ id, x: 0.08 + Math.random() * 0.84, y: Math.random(), flip: false, scale: 1 });
    }
    for (const t of [8, 9, 19, 18, 24, 10, 11, 27]) Game._addTankQuiet(t);
    for (const f of gs.tankFish) { f.mood = 96; f.hunger = 5; f.age = 9000; }
    for (let t = 1; t <= 30; t++) gs.collection[t] = gs.collection[t] || 1;
    const c = gs.story.ch5; gs.clock.day = c.contestDay; gs.clock.minute = 1139; Game.switchScene('tank');
  });
  await W(1200); await E(() => Clock.advance(1));
  await p.waitForSelector('#p9-contest.show', { timeout: 8000 });
  await W(2000);
  await click('#p9-contest .ct-skip'); await W(1600);
  await shot('09_contest_win');
  await click('#p9-contest .ct-ok'); await W(900);
  await talkThrough(); await W(800);
  await shot('10_ch5_banner');
  ok(await E(() => { const gs = Game.state; return gs.story.ch5.stage === 'done' && gs.inventory.deco_trophy === 1 && gs.tank.decor.some(d => d.id === 'deco_trophy') && gs.story.ch5.rep; }), 'win → trophy in the tank, reputation');
  await closeBanner();
  await W(600); await shot('11_tank_trophy');

  /* ---------------- CHAPTER 6 ---------------- */
  await sleepDay(); await W(1600);
  ok(await E(() => Game.state.story.ch6?.stage === 'invited'), 'ch6 starts the morning after ch5');
  await tab('city');
  await click('.town-loc[data-loc="lab"]'); await W(1400);
  ok(await p.isVisible('#p9-talk'), 'otter talk at the lab');
  await talkThrough();
  ok(await E(() => Game.state.story.ch6.stage === 'quest' && Game.state.story.ch6.pages.length === 3), 'ch6 quest with 3 diary pages');
  q = await questText(); ok(q.includes('金属光泽'), 'quest log (ch6 quest): ' + q.slice(0, 60));
  // parents: a metallic 七彩神仙 (gen 3, ♂) and a 斗鱼 (♀)
  await E(() => {
    const gs = Game.state;
    gs.tankFish = gs.tankFish.filter(f => f.type !== 8 && f.type !== 9);
    const a = new Fish(8); a.genes.SP = ['M', '0']; a.generation = 3; a.genes.gen = 3; a.gender = 'M'; a.age = 9000;
    const b = new Fish(9); b.gender = 'F'; b.age = 9000;
    gs.tankFish.push(a, b);
  });
  await W(1500);
  ok(await E(() => { const s = Game.state.story.ch6.steps; return s.metal && s.gen && !s.pair; }), 'steps ① metal ② gen latched');
  await saveLoad();
  ok(await E(() => { const s = Game.state.story.ch6.steps; return Game.state.story.ch6.stage === 'quest' && s.metal && s.gen; }), 'save/load keeps ch6 steps');
  await E(() => { const T = Game.state.tankFish.filter(f => f.def.tankable); Game.moveToBreedRoom(T.findIndex(f => f.type === 8), T.findIndex(f => f.type === 9)); });
  await W(1200);
  ok(await E(() => Chapter6.recipe().ok), 'recipe pair in the breeding room');
  await tab('home');
  for (let i = 0; i < 6 && !(await E(() => Game.state.story.ch6.stage === 'hatched')); i++) await sleepDay();
  ok(await E(() => Game.state.story.ch6.steps.pair && Game.state.story.ch6.stage === 'hatched' && Game.state.breedRoom.fry.some(f => f.legend)), 'grandpa\'s egg laid and hatched (day ' + await E(() => Clock.state().day) + ')');
  ok(await E(() => { const f = Game.state.breedRoom.fry.find(x => x.legend); return f && f.type === 12 && f.genes.SP.join('') === 'DD'; }), 'the legend fry is a 幻彩鱼 with dragon scales');
  await tab('breed'); await W(1200);
  ok(await p.isVisible('#p9-cine'), 'cinematic in the breeding room');
  await W(5600); await shot('12_legend_birth');
  await click('#p9-cine .cn-ok'); await W(800);
  await E(() => { Game.state.inventory.brine_shrimp = 10; });
  for (let i = 0; i < 5; i++) { await E(() => Game.feedFry(Game.state.breedRoom.fry.findIndex(f => f.legend))); await W(250); }
  await p.waitForSelector('.p9-final-letter', { timeout: 6000 }); await W(900);
  await shot('13_grandpa_letter');
  ok(await E(() => Game.state.story.ch6.stage === 'grown' && Game.state.basket.some(f => f.type === 12)), 'the 幻彩鱼 grew up');
  await click('.p9-letter-card .lt-close'); await W(1400);
  ok(await p.isVisible('#p9-credits'), 'credits roll');
  await W(9000); await shot('14_credits');
  await click('#p9-credits .cr-go'); await W(1000);
  ok(await E(() => Game.state.story.ch6.stage === 'done'), 'ch6 done');
  await closeBanner();
  await E(() => Game.switchScene('lab')); await W(1200);
  ok(await E(() => Lab.ensure().some(q => q.legend && q.tier === 4)), 'post-game ★★★★ legend commission');
  await shot('15_lab_legend');
  await E(() => Game.switchScene('home')); await W(600);
  await click('.menu-btn[data-panel="quest"]'); await W(900);
  await shot('16_quest_log');
  const fin = (await p.textContent('#panel-quest .ql-wrap')).replace(/\s+/g, ' ');
  // V3-H: chapters 7–8 follow (js/chapters78.js) — the log now points at chapter 7 the next morning
  ok((fin.match(/完成 ·/g) || []).length === 6 && fin.includes('外公的航海日志'), 'quest log at the end: all 6 chapters done, chapter 7 next');

  console.log(`[${vp}]`); checks.forEach(c => console.log('  ' + c));
  const fails = checks.filter(c => c.startsWith('FAIL')).length;
  console.log(`  ${checks.length - fails}/${checks.length} checks passed; errors: ${errs.length}`); errs.forEach(e => console.log('   ' + e));
  await b.close();
  process.exit(fails || errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
