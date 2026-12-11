// V3-H playtest: chapter 7 「外公的航海日志」 → chapter 8 「深海之光」 → post-game goal,
// resident stories (好感度 1/2/3), new decor + keepsakes, achievements, old-save upgrades.
// usage: node playtest.js [desktop|phone|both] [outDir]     (default: both — the phone pass is shorter)
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const MODE = process.argv[2] || 'both';
const OUT = process.argv[3] || path.resolve(ROOT, '.smoke/playtests/chapters78') + '/';
fs.mkdirSync(OUT, { recursive: true });
const checks = [], errs = [];
const ok = (cond, msg) => { checks.push((cond ? 'PASS ' : 'FAIL ') + msg); };

async function boot(b, vp) {
  const CTX = vp === 'phone' ? { ...devices['iPhone 13'], deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const ctx = await b.newContext(CTX);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`[${vp}] pageerror: ${e.message}`));
  p.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push(`[${vp}] console: ${m.text()}`);
    if (m.type() === 'warning' && /ch7|ch8|v3h|arc|achiev/i.test(m.text())) errs.push(`[${vp}] warn: ${m.text()}`);
  });
  const W = ms => p.waitForTimeout(ms);
  const E = (fn, a) => p.evaluate(fn, a);
  const shot = async name => { await p.screenshot({ path: path.join(OUT, `${vp}_${name}.png`) }); };
  const click = async (sel, opt = {}) => { await p.click(sel, { timeout: 5000, ...opt }); };
  const tab = async s => { await click(`.scene-tab[data-scene="${s}"]`); await W(900); };
  const talkThrough = async (stopAt, onStop) => {
    await p.waitForSelector('#p9-talk.show', { timeout: 6000 });
    for (let i = 0; i < 60; i++) {
      if (await p.isVisible('#p9-talk .tk-ok')) break;
      if (stopAt && onStop) {
        const t = await p.textContent('#p9-talk .tk-text');
        if (t && t.includes(stopAt)) { await W(600); await onStop(); stopAt = null; }
      }
      await click('#p9-talk .tk-box', { position: { x: 30, y: 30 } }); await W(240);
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
    const t = await p.textContent('#panel-quest .ql-wrap');
    await E(() => UIManager.closePanel()); await W(400);
    return (t || '').replace(/\s+/g, ' ');
  };
  const closeBanner = async () => { if (await p.isVisible('#story-banner .sb-ok')) { await click('#story-banner .sb-ok'); await W(600); } };
  const saveLoad = async () => { await E(() => { Game._autosave(); Game.loadSave(1); }); await W(2600); };
  /** Tap test: every visible button inside `root` is hit by a tap at its centre. */
  const tapAudit = async (root, label) => E(([root, label]) => {
    const out = [];
    for (const el of document.querySelectorAll(`${root} button, ${root} [onclick], ${root} [role="button"]`)) {
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || el.disabled || el.closest('.hidden')) continue;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      let clipped = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a); if (!/(auto|scroll|hidden)/.test(o.overflow + o.overflowY + o.overflowX)) continue;
        const ar = a.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < ar.left || x > ar.right || y < ar.top || y > ar.bottom) { clipped = true; break; }
      }
      if (clipped) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit && !el.contains(hit) && !hit.contains(el)) out.push(`${label}: "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 16)}" covered by ${hit.tagName}.${hit.className}`);
      if (r.right > innerWidth + 1 || r.left < -1) out.push(`${label}: "${(el.textContent || '').trim().slice(0, 16)}" off screen`);
    }
    return out;
  }, [root, label]);
  await p.goto('file://' + ROOT + '/index.html'); await W(700);
  return { p, W, E, shot, click, tab, talkThrough, sleepDay, questText, closeBanner, saveLoad, tapAudit };
}

/** Story state right after chapter 6 (a finished v2.0 save). */
const AFTER_CH6 = () => {
  const gs = Game.state, st = gs.story, d = Clock.state().day;
  st.ch2 = { stage: 'done', day: 1, doneDay: 1 };
  st.ch3 = { stage: 'done', day: 1, doneDay: 1, paid: 800, scrap: 5, items: [], gift: true };
  st.ch4 = { stage: 'done', day: 1, doneDay: 1 };
  st.ch5 = { stage: 'done', day: 1, doneDay: 1, round: 1, results: [], rep: true };
  st.ch6 = { stage: 'done', day: 1, doneDay: d, pages: ['p1', 'p2', 'p3'], steps: { metal: true, gen: true, pair: true, hatch: true, raise: true }, cine: true, letter: true, credits: true };
  for (const z of ['coastal', 'mangrove', 'tropical']) if (!gs.unlockedZones.includes(z)) gs.unlockedZones.push(z);
  gs.inventory.dive_basic = 1;
};

async function desktop(b) {
  const vp = 'desktop';
  const { p, W, E, shot, click, tab, talkThrough, sleepDay, questText, closeBanner, saveLoad, tapAudit } = await boot(b, vp);
  await E(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); });
  await W(1800);
  await E(AFTER_CH6);

  /* ---------------- CHAPTER 7 ---------------- */
  ok(await E(() => Chapter7.stage() === 'none' && QuestLog.info(7).status === 'waiting'), 'ch7 waits for the morning after ch6');
  await sleepDay(); await W(1400);
  ok(await E(() => Game.state.story.ch7?.stage === 'invited'), 'ch7 starts the morning after ch6');
  let q = await questText(); ok(q.includes('小鲸号的船舱') || q.includes('码头'), 'quest log (ch7 invited): ' + q.slice(0, 50));
  await tab('city');
  await click('.town-loc[data-loc="bounty"]'); await W(1500);
  ok(await p.isVisible('#p9-talk'), 'captain shows grandpa\'s logbook at the dock');
  await talkThrough('外公的航海日志', () => shot('01_ch7_logbook'));
  ok(await E(() => { const c = Game.state.story.ch7; return c.stage === 'quest' && c.prog.log; }), 'ch7 quest: logbook read');
  // the turtle's clue (market)
  await E(() => Game.switchScene('city')); await W(900);
  await click('.town-loc[data-loc="aqua"]'); await W(1500);
  ok(await p.isVisible('#p9-talk'), 'turtle talk at the market');
  await talkThrough();
  ok(await E(() => Game.state.story.ch7.prog.turtle), 'clue from 龟婆婆');
  // night fishing ×3 (through the real _commitCatch → GameBus 'catch')
  await E(() => { Game._onTrip = false; Game.state.clock.minute = 1200; Game.state.currentZone = 'river'; Game.switchScene('fishing'); }); await W(1400);
  for (let i = 0; i < 3; i++) { await E(() => Game.fishing._commitCatch(new Fish(1, 'basket'))); await W(200); }
  ok(await E(() => Game.state.story.ch7.prog.night && Game.state.story.ch7.n.night === 3), 'three night catches');
  // supplies via the quest card button at home
  await E(() => { Game._onTrip = false; Game.state.clock.minute = 600; Game.state.coins = 2000; Game.state.inventory.energy_bar = 3; Game.switchScene('home'); }); await W(1200);
  ok(await p.isVisible('#p9-quest-card[data-where="home"]'), 'quest card at home (ch7)');
  await shot('02_quest_card_ch7');
  await click('#p9-quest-card .qc-act'); await W(600);
  const vz = await E(() => V3HStory.voyageZone());
  ok(await E(vz => { const gs = Game.state; return gs.story.ch7.prog.supply && gs.coins === 800 && gs.inventory.energy_bar === 0 && gs.unlockedZones.includes(vz); }, vz), `supplies bought, voyage zone "${vz}" unlocked`);
  await saveLoad();
  ok(await E(() => { const c = Game.state.story.ch7; return c.stage === 'quest' && c.prog.supply && c.n.night === 3; }), 'save/load keeps ch7 progress');
  // the voyage: the mysterious fisherman
  await E(vz => { Game.state.currentZone = vz; Game.switchScene('fishing'); }, vz); await W(1600);
  ok(await p.isVisible('#p9-talk'), 'the mysterious fisherman appears on the voyage');
  await talkThrough('比比看', () => shot('03_ch7_stranger'));
  ok(await E(() => Game.state.story.ch7.prog.met), 'met the mysterious fisherman');
  for (const t of [56, 56, 21]) { await E(t => Game.fishing._commitCatch(new Fish(t, 'basket')), t); await W(300); }
  ok(await E(() => { const c = Game.state.story.ch7; return c.prog.voyage && c.prog.rival; }), 'voyage catches + won the race with a rare fish');
  await talkThrough();
  ok(await E(() => Game.state.story.ch7.stage === 'ready'), 'ch7 ready to report');
  await E(() => { Game._onTrip = false; Game.switchScene('city'); }); await W(900);
  await click('.town-loc[data-loc="bounty"]'); await W(1500);
  await talkThrough('鸬鹚老墨', () => shot('04_ch7_reveal'));
  await W(500); await shot('05_ch7_banner');
  ok(await E(() => { const gs = Game.state, c = gs.story.ch7; return c.stage === 'done' && c.named && gs.inventory.deco_lighthouse === 1 && V3H.hasKeep('logbook') && NPCS.stranger.name === '鸬鹚老墨'; }), 'ch7 done: 小灯塔 + logbook keepsake, the stranger is named');
  await closeBanner();

  /* ---------------- CHAPTER 8 ---------------- */
  await sleepDay(); await W(1400);
  ok(await E(() => Game.state.story.ch8?.stage === 'invited'), 'ch8 starts the morning after ch7');
  await tab('city');
  await click('.town-loc[data-loc="lab"]'); await W(1500);
  await talkThrough('深海！', () => shot('06_ch8_otter'));
  ok(await E(() => Game.state.story.ch8.stage === 'quest' && Game.state.unlockedZones.includes('deep')), 'ch8 quest, deep route unlocked');
  // night dive in the deep + a photo there
  await E(() => { Game._onTrip = false; Game.state.clock.minute = 1210; Game.state.stamina = 100; Game.state.currentZone = 'deep'; Game.switchScene('dive'); }); await W(2200);
  ok(await E(() => Game.state.story.ch8.prog.nightdive), 'night dive latched');
  await shot('07_ch8_night_dive');
  await E(() => GameBus.emit('dive:photo', 57, false)); await W(300);
  ok(await E(() => Game.state.story.ch8.prog.deepphoto), 'deep photo latched');
  await E(() => { const gs = Game.state; gs.story.dive = gs.story.dive || {}; gs.story.dive.frags = ['d1', 'd2', 'd3']; GameBus.emit('dive:fragment', 'd3'); }); await W(700);
  ok(await E(() => Game.state.story.ch8.prog.pages), 'diary pages latched');
  // a photo of the legend before meeting 老墨 does not end the chapter
  await E(() => GameBus.emit('dive:photo', 58, true)); await W(300);
  ok(await E(() => Game.state.story.ch8.stage === 'quest' && !Game.state.story.ch8.prog.legend), 'legend before 老墨: only a hint');
  // 老墨 at the dock at night
  await E(() => { Game._onTrip = false; Game.switchScene('zones'); }); await W(1600);
  ok(await p.isVisible('#p9-talk'), '老墨 waits at the dock at night');
  await talkThrough('浮漂', () => shot('08_ch8_mo'));
  ok(await E(() => Game.state.story.ch8.prog.mo && V3H.hasKeep('glowfloat')), '老墨\'s glowing float');
  // fishing in the deep at night: the glowing fish leans in (pity), then lands
  ok(await E(() => { const c = Game.state.story.ch8; c.tries = 5; return Chapter8.legendBite('deep')?.id === 58 && Chapter8.legendBite('river') === null; }), 'deep night bites lean toward 皇带鱼 (pity)');
  await E(() => { Game.state.currentZone = 'deep'; Game.switchScene('fishing'); }); await W(1400);
  await E(() => Game.fishing._commitCatch(new Fish(58, 'basket')));
  await p.waitForSelector('#v3h-finale.show', { timeout: 12000 }); await W(6800);
  await shot('09_ch8_finale');
  await click('#v3h-finale .fn-ok'); await W(800);
  await talkThrough();
  await p.waitForSelector('.v3h-last-page', { timeout: 6000 }); await W(800);
  await shot('10_ch8_last_page');
  await click('.v3h-letter-card .lt-close'); await W(1500);
  await shot('11_ch8_banner');
  ok(await E(() => { const gs = Game.state; return gs.story.ch8.stage === 'done' && gs.story.post?.codex && gs.inventory.deco_glowfish === 1 && V3H.hasKeep('oarfish'); }), 'ch8 done: post-game unlocked, rewards');
  await closeBanner();
  await E(() => { Game._onTrip = false; Game.switchScene('home'); }); await W(1000);
  q = await questText();
  ok(q.includes('终章之后') && q.includes('/' + await E(() => V3HAch.total())) && (q.match(/完成 ·/g) || []).length >= 8, 'quest log: 8 chapters done + post-game codex goal'); // V4-C: 80 species, chapter 9 next
  ok(q.includes('居民支线'), 'quest log lists the resident stories');
  await click('.menu-btn[data-panel="quest"]'); await W(800); await shot('12_quest_log_post'); await E(() => UIManager.closePanel()); await W(300);

  /* ---------------- RESIDENT STORIES ---------------- */
  await E(() => { NPC.rec('octopus').pts = 26; Game.state.clock.minute = 600; Game.switchScene('shop'); }); await W(1300);
  ok(await p.isVisible('.npc-card[data-npc="octopus"] .v3a-row.ready'), 'NPC card shows the ready story pips');
  ok(await p.isVisible('.npc-card[data-npc="octopus"] .npc-arc-go'), 'NPC card shows the 心事 button');
  await shot('13_npc_card_arc');
  await click('.npc-card[data-npc="octopus"] .v3a-row'); await W(700);
  ok(await p.isVisible('.v3a-sheet'), 'story sheet opens from the pips');
  await shot('14_npc_sheet');
  await click('.v3a-sheet .v3a-go'); await W(600);
  await talkThrough();
  ok(await E(() => NPC.rec('octopus').arc === 1 && Game.state.inventory.lucky_bait >= 2), 'octopus story 1/3: lucky bait');
  ok(!(await p.isVisible('.npc-card[data-npc="octopus"] .npc-arc-go')), 'part 2 waits for a 小丑鱼');
  await E(() => { const f = new Fish(2, 'basket'); Game.state.basket.push(f); Game.switchScene('city'); }); await W(600);
  await E(() => Game.switchScene('shop')); await W(1200);
  await click('.npc-card[data-npc="octopus"] .npc-arc-go'); await W(500);
  await talkThrough();
  ok(await E(() => NPC.rec('octopus').arc === 2 && Game.state.inventory.deco_coralbush === 1 && !Game.state.basket.some(f => f.type === 2)), 'octopus story 2/3: clownfish delivered, 彩珊瑚丛');
  await E(() => { Game.state.clock.minute = 1100; NPC._say('octopus', 'neutral'); }); await W(500);
  await click('.npc-card[data-npc="octopus"] .npc-arc-go'); await W(500);
  await talkThrough();
  ok(await E(() => NPC.rec('octopus').arc === 3 && V3H.hasKeep('octo_sign') && Game.state.inventory.outfit_sakura === 1), 'octopus story 3/3 (evening visit): sign keepsake + 樱花潜水服');
  ok(await E(() => diveOutfitOwned(Game.state, diveOutfit('sakura'))), 'the dive outfit is wearable');
  // 鲨老板 has no shop: his story runs from the quest log list
  await E(() => { NPC.rec('shark').pts = 4; Game.switchScene('home'); }); await W(800);
  await click('.menu-btn[data-panel="quest"]'); await W(800);
  await click('#panel-quest .v3a-res[aria-label^="鲨老板"]'); await W(700);
  ok(await p.isVisible('.v3a-sheet .v3a-talk'), 'shark sheet offers chat / gifts');
  await click('.v3a-sheet .v3a-go'); await W(500);
  await talkThrough();
  ok(await E(() => NPC.rec('shark').arc === 1), 'shark story 1/3 from the quest log');
  await saveLoad();
  ok(await E(() => NPC.rec('octopus').arc === 3 && NPC.rec('shark').arc === 1 && V3H.hasKeep('octo_sign')), 'save/load keeps resident stories + keepsakes');

  /* ---------------- ACHIEVEMENTS ---------------- */
  await W(4500);
  ok(await E(() => ['v3_ch7', 'v3_ch8', 'v3_arc_1', 'v3_oarfish'].every(id => Game.state.achievements[id])), 'achievements: 远航者, 深海之光, 倾听者, 海龙王');
  ok(await E(() => { const gs = Game.state; gs.bosses = { bluefin: { won: 1 } }; return V3HAch.bosses(gs) === 1 && V3HAch.festivals(gs) === 0; }), 'soft checks: gs.bosses shape counts, no festival module → 0');
  await E(() => GameBus.emit('festival:join', 'spring')); await W(5000);
  ok(await E(() => !!Game.state.achievements.v3_boss_1 && !!Game.state.achievements.v3_fest_1), '巨物猎人 + 赶集的猫 via soft hooks');
  await click('.menu-btn[data-panel="settings"]'); await W(800);
  await click('#panel-settings .v3h-ach-open'); await W(900);
  ok(await p.isVisible('#panel-ach .v3h-ach.got'), 'achievements panel opens from settings');
  await shot('15_achievements');
  await click('#panel-ach .v3h-achf:nth-child(2)'); await W(400);
  ok(await E(() => document.querySelectorAll('#panel-ach .v3h-ach.got').length === 0 && document.querySelectorAll('#panel-ach .v3h-ach').length > 0), 'filter 未完成');
  const tapA = await tapAudit('#panel-ach', 'ach'); ok(!tapA.length, 'achievements panel taps ' + tapA.join('; '));
  await E(() => UIManager.closePanel()); await W(300);

  /* ---------------- DECOR + HOME ---------------- */
  await E(() => {
    const gs = Game.state, ids = ['deco_wreck', 'deco_lighthouse', 'deco_anchor', 'deco_turtle', 'deco_buoy', 'deco_glowfish', 'deco_coralbush', 'deco_seafan', 'deco_treasure'];
    for (const id of ids) gs.inventory[id] = Math.max(1, gs.inventory[id] || 0);
    gs.tank.decor = [];
    const X = [0.14, 0.3, 0.42, 0.55, 0.68, 0.5, 0.8, 0.9, 0.22];
    ids.forEach((id, i) => gs.tank.decor.push({ id, x: X[i], y: [0.1, 0.35, 0.65, 0.8, 0.5, 0.2, 0.45, 0.25, 0.85][i], flip: false, scale: 1 }));
    Game.state.clock.minute = 1150; Game.switchScene('tank');
  });
  await W(1800);
  const be = await E(() => Aquarium.beauty());
  ok(be.total > 200 && be.themes.some(t => t.id === 'harbor'), `beauty counts the new 海港灯塔 theme (${be.total})`);
  await shot('16_tank_decor');
  await E(() => { const gs = Game.state; gs.codexRecords = gs.codexRecords || {}; let ts = Date.now(); for (const [id, cm] of [[1, 31], [21, 140], [51, 120]]) gs.codexRecords[id] = { n: 1, best: { cm, kg: 2, day: 3, ts: ts++, zone: 'ocean', g: '', v: 'normal' }, prints: [] }; V3H.reward([{ keep: 'gyowall' }, { keep: 'ship_model' }, { keep: 'tea_set' }]); Game.switchScene('home'); });
  await W(1500); await shot('17_home_keepsakes');
  // shop: new decor on the 鱼缸 shelf
  await E(() => Game.switchScene('shop')); await W(1000);
  await E(() => UIManager.setShopTab('tank')); await W(500);
  ok(await E(() => ['deco_wreck', 'deco_anchor', 'deco_coralbush'].every(id => document.querySelector(`#shop-shelves [onclick*="${id}"]`))), 'new decor on sale in the 鱼缸 tab');
  const tapS = await tapAudit('#game-shell', 'shop'); ok(!tapS.length, 'shop taps ' + tapS.join('; '));

  /* ---------------- OLD SAVES ---------------- */
  // a v2.0 save that finished chapter 6 (no V3-H fields at all) → chapter 7 starts on load
  await E(() => {
    const all = JSON.parse(localStorage.getItem(SaveSystem.KEY)); const d = all[1].data, st = d.story;
    delete st.ch7; delete st.ch8; delete st.v3h; delete st.post; st.ch6.doneDay = 1;
    for (const k of Object.keys(st.town?.npcs || {})) delete st.town.npcs[k].arc;
    for (const k of Object.keys(d.achievements)) if (k.startsWith('v3_')) delete d.achievements[k];
    all[2] = { name: 'old v2', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(2);
  });
  await W(3200);
  ok(await E(() => Game.state.story.ch7?.stage === 'invited' && Chapter8.stage() === 'none'), 'old finished save: ch7 starts on load');
  // a mid-story save (chapter 5 running) → nothing new starts, quest log fine
  await E(() => {
    const all = JSON.parse(localStorage.getItem(SaveSystem.KEY)); const d = all[2].data, st = d.story;
    delete st.ch6; delete st.ch7; st.ch5 = { stage: 'challenged', day: 1, contestDay: 9, round: 1, results: [] };
    all[3] = { name: 'mid', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(3);
  });
  await W(3200);
  ok(await E(() => Chapter7.stage() === 'none' && QuestLog.info(7).status === 'locked' && QuestLog.info(8).status === 'locked' && Chapter5.stage() === 'challenged'), 'mid-story save: ch5 continues, ch7/8 locked');
  q = await questText(); ok(q.includes('评比之夜'), 'quest log still shows chapter 5');
  return p;
}

async function phone(b) {
  const vp = 'phone';
  const { p, W, E, shot, click, talkThrough, closeBanner, tapAudit } = await boot(b, vp);
  await E(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); });
  await W(1800);
  await E(AFTER_CH6);
  await E(() => { const st = Game.state.story; st.ch6.doneDay = 0; StoryChapters.check(); Game.switchScene('bounty'); });
  await W(1600);
  await talkThrough('外公的航海日志', () => shot('01_ch7_logbook'));
  await E(() => { const c = Game.state.story.ch7; Object.assign(c.prog, { turtle: true, night: true, supply: true }); V3HStory.unlock([V3HStory.voyageZone()]); Game.state.currentZone = V3HStory.voyageZone(); Game.switchScene('fishing'); });
  await W(1800);
  await talkThrough('比比看', () => shot('03_ch7_stranger'));
  // NPC card + story sheet
  await E(() => { Game._onTrip = false; NPC.rec('turtle').pts = 9; Game.state.clock.minute = 420; Game.switchScene('aqua'); }); await W(1400);
  ok(await p.isVisible('.npc-card[data-npc="turtle"] .npc-arc-go'), 'phone: 心事 on the turtle card (morning visit)');
  await shot('13_npc_card_arc');
  const tapN = await tapAudit('.npc-card', 'npc'); ok(!tapN.length, 'phone: NPC card taps ' + tapN.join('; '));
  await click('.npc-card[data-npc="turtle"] .v3a-row'); await W(700);
  await shot('14_npc_sheet');
  const tapSh = await tapAudit('.v3a-sheet', 'sheet'); ok(!tapSh.length, 'phone: sheet taps ' + tapSh.join('; '));
  await E(() => UIManager.p5CloseModal(true)); await W(300);
  // finale
  await E(() => { const st = Game.state.story; st.ch7.stage = 'done'; st.ch7.named = true; st.ch8 = { stage: 'quest', day: 1, prog: { brief: true, nightdive: true, deepphoto: true, pages: true, mo: true }, tries: 0 }; Chapter8.onLegend(58, 'catch'); });
  await p.waitForSelector('#v3h-finale.show', { timeout: 12000 }); await W(6800);
  await shot('09_ch8_finale');
  ok(await p.isVisible('#v3h-finale .fn-ok'), 'phone: finale button visible');
  await click('#v3h-finale .fn-ok'); await W(700);
  await talkThrough();
  await p.waitForSelector('.v3h-last-page', { timeout: 6000 }); await W(600);
  await shot('10_ch8_last_page');
  await click('.v3h-letter-card .lt-close'); await W(1400);
  await closeBanner();
  // achievements
  await E(() => UIManager.openPanel('ach')); await W(900);
  await shot('15_achievements');
  const tapA = await tapAudit('#panel-ach', 'ach'); ok(!tapA.length, 'phone: achievements taps ' + tapA.join('; '));
  await E(() => UIManager.openPanel('quest')); await W(900);
  await E(() => { const el = document.querySelector('#panel-quest .v3a-list'); el && el.scrollIntoView(); }); await W(400);
  await shot('12_quest_log_post');
  const tapQ = await tapAudit('#panel-quest', 'quest'); ok(!tapQ.length, 'phone: quest log taps ' + tapQ.join('; '));
  await E(() => UIManager.closePanel());
  // decor in the tank + keepsakes at home
  await E(() => {
    const gs = Game.state, ids = ['deco_wreck', 'deco_lighthouse', 'deco_anchor', 'deco_turtle', 'deco_coralbush', 'deco_glowfish'];
    for (const id of ids) gs.inventory[id] = 1;
    gs.tank.decor = ids.map((id, i) => ({ id, x: 0.12 + i * 0.15, y: [0.2, 0.5, 0.8, 0.6, 0.3, 0.1][i], flip: false, scale: 1 }));
    Game.switchScene('tank');
  });
  await W(1600); await shot('16_tank_decor');
  await E(() => Game.switchScene('home')); await W(1400); await shot('17_home_keepsakes');
  return p;
}

(async () => {
  const b = await chromium.launch();
  if (MODE === 'desktop' || MODE === 'both') await desktop(b);
  if (MODE === 'phone' || MODE === 'both') await phone(b);
  checks.forEach(c => console.log('  ' + c));
  const fails = checks.filter(c => c.startsWith('FAIL')).length;
  console.log(`  ${checks.length - fails}/${checks.length} checks passed; errors: ${errs.length}`); errs.forEach(e => console.log('   ' + e));
  await b.close();
  process.exit(fails || errs.length ? 1 : 0);
})().catch(e => { checks.forEach(c => console.log("  " + c)); errs.forEach(x => console.log("   " + x)); console.error(e); process.exit(2); });
