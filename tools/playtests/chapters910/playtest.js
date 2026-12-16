// V4-C playtest: species 61–80 (codex pages, tank) + chapter 9 「极光之外」 → chapter 10 「传说中的海域」:
// force-started from a late save (chapter 8 done, 极光海域 open), every quest step, the song show, the voyage
// show, the final 巨物战 against 鲸歌鱼 (BossFight.force / __forceBoss, played with the mouse), the finale
// (show → talk → grandpa's last entry → end card), rewards, achievements, the post-game pool, save / load,
// old saves, no page errors — desktop and phone.
// usage: node tools/playtests/chapters910/playtest.js [desktop|phone|both] [outDir]
'use strict';
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const MODE = process.argv[2] || 'both';
const OUT = process.argv[3] || path.resolve(ROOT, '.smoke/playtests/chapters910') + '/';
fs.mkdirSync(OUT, { recursive: true });
const checks = [], errs = [];
const ok = (cond, msg) => { checks.push((cond ? 'PASS ' : 'FAIL ') + msg); console.log((cond ? 'ok   ' : 'FAIL ') + msg); };

async function boot(b, vp) {
  const CTX = vp === 'phone' ? { ...devices['iPhone 13'], deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
  const ctx = await b.newContext(CTX);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`[${vp}] pageerror: ${e.message}`));
  p.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push(`[${vp}] console: ${m.text()}`);
    if (m.type() === 'warning' && /ch9|ch10|c910|V4-C/i.test(m.text())) errs.push(`[${vp}] warn: ${m.text()}`);
  });
  const W = ms => p.waitForTimeout(ms);
  const E = (fn, a) => p.evaluate(fn, a);
  const shot = async name => { await p.screenshot({ path: path.join(OUT, `${vp}_${name}.png`) }); };
  const click = async (sel, opt = {}) => { await p.click(sel, { timeout: 6000, ...opt }); };
  const tab = async s => { await click(`.scene-tab[data-scene="${s}"]`); await W(900); };
  const talkThrough = async (stopAt, onStop) => {
    await p.waitForSelector('#p9-talk.show', { timeout: 8000 });
    for (let i = 0; i < 60; i++) {
      if (await p.isVisible('#p9-talk .tk-ok')) break;
      if (stopAt && onStop) {
        const t = await p.textContent('#p9-talk .tk-text');
        if (t && t.includes(stopAt)) { await W(600); await onStop(); stopAt = null; }
      }
      await click('#p9-talk .tk-box', { position: { x: 30, y: 30 } }); await W(220);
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
  const show = async (name, ms = 6400) => { // a #c910-cine show: wait for its lines, screenshot, continue
    await p.waitForSelector('#c910-cine.show', { timeout: 15000 }); await W(ms);
    if (name) await shot(name);
    await p.waitForSelector('#c910-cine .cc-ok', { state: 'visible', timeout: 8000 }); await p.$eval('#c910-cine .cc-ok', b => b.click()); // the button's handler builds the next scene synchronously, which can outlast click()'s post-action wait under load await W(900);
  };
  const tapAudit = async (root, label) => E(([root, label]) => {
    const out = [];
    for (const el of document.querySelectorAll(`${root} button, ${root} [onclick], ${root} [role="button"]`)) {
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || el.disabled || el.closest('.hidden')) continue;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit && !el.contains(hit) && !hit.contains(el)) out.push(`${label}: "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 16)}" covered by ${hit.tagName}.${hit.className}`);
      if (r.right > innerWidth + 1 || r.left < -1) out.push(`${label}: "${(el.textContent || '').trim().slice(0, 16)}" off screen`);
    }
    return out;
  }, [root, label]);
  /** The 巨物战 like a player: give line on runs / leaps, feather the tension otherwise (shortcut: the fish tires fast). */
  const fightBoss = async ({ shortcut = true, maxMs = 90000 } = {}) => {
    const pt = await E(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.7 }; });
    await p.mouse.move(pt.x, pt.y);
    let down = false;
    const set = async want => { if (want === down) return; down = want; await (want ? p.mouse.down() : p.mouse.up()); };
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const s = await E(() => { const sc = Game.fishing, f = sc.fight; return { st: sc.state, T: f ? f.T : 0, S: f ? f.S : 0, bp: f && f.bp, stage: f && f.stage, warn: f ? f.warn : 0, h: sc.holding }; });
      if (s.st !== 'fight') { await set(false); return s.st; }
      if (shortcut && s.bp !== 'intro' && s.S > 0.07) await E(() => { Game.fishing.fight.S = 0.05; });
      if (down && !s.h) { await p.mouse.up(); down = false; }
      let want;
      if ((s.bp === 'run' && s.stage === 'act') || (s.bp === 'leap' && s.stage === 'air')) want = s.T < 0.42;
      else if (s.warn > 0.6) want = s.T < 0.5;
      else want = s.T < 0.64;
      await set(want);
      await W(12);
    }
    await set(false);
    return 'timeout';
  };
  const freeze = async on => E(on => {
    const sc = Game.fishing;
    if (!sc._frzWrapped) { const o = sc.update; sc.update = function (dt) { return o.call(this, window.__frz ? 0 : dt); }; sc._frzWrapped = true; }
    window.__frz = on;
  }, on);
  await p.goto('file://' + ROOT + '/index.html'); await W(700);
  return { p, W, E, shot, click, tab, talkThrough, sleepDay, questText, closeBanner, saveLoad, show, tapAudit, fightBoss, freeze };
}

/** A late save: chapters 2–8 done today, 小鲸号 upgraded with the 极光海域 route open. */
const LATE_SAVE = () => {
  const gs = Game.state, st = gs.story, d = Clock.state().day;
  st.ch2 = { stage: 'done', day: 1, doneDay: 1 };
  st.ch3 = { stage: 'done', day: 1, doneDay: 1, paid: 800, scrap: 5, items: [], gift: true };
  st.ch4 = { stage: 'done', day: 1, doneDay: 1 };
  st.ch5 = { stage: 'done', day: 1, doneDay: 1, round: 1, results: [], rep: true };
  st.ch6 = { stage: 'done', day: 1, doneDay: 1, pages: ['p1', 'p2', 'p3'], steps: { metal: true, gen: true, pair: true, hatch: true, raise: true }, cine: true, letter: true, credits: true };
  st.ch7 = { stage: 'done', day: 1, doneDay: 1, prog: { log: true, turtle: true, night: true, supply: true, voyage: true, met: true, rival: true }, n: { night: 3, voyage: 3 }, named: true };
  st.ch8 = { stage: 'done', day: 1, doneDay: d, prog: {}, tries: 0, cine: true, talk: true, letter: true };
  st.post = { codex: true, since: d };
  for (const z of ['coastal', 'mangrove', 'tropical', 'ocean', 'offshore', 'deep', 'polar']) if (!gs.unlockedZones.includes(z)) gs.unlockedZones.push(z);
  const B = Boat.ensure(gs); B.lv.tank = 3; B.lv.cold = 2; B.lv.light = 1; B.lv.sonar = 1;
  for (const r of ['atoll', 'trench', 'aurora']) if (!B.unlocked.includes(r)) B.unlocked.push(r);
  gs.coins = 20000; gs.stamina = 100;
};

async function desktop(b) {
  const vp = 'desktop';
  const T = await boot(b, vp), { p, W, E, shot, click, tab, talkThrough, sleepDay, questText, closeBanner, saveLoad, show, fightBoss, freeze } = T;
  await E(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(1800);

  /* ---------------- species 61–80 ---------------- */
  const sp = await E(() => {
    const ids = Object.keys(FISH_TYPES).map(Number);
    const nw = ids.filter(i => i > 60);
    return { n: ids.length, nw: nw.length, info: nw.every(i => FISH_INFO[i] && SPECIES2[i]), aurora80: !!VOYAGE_ROUTES.find(r => r.id === 'aurora').pool[80], boss80: !!BOSS_LIST[80] && BossFight.isBoss(FISH_TYPES[80]), total: V3HAch.total() };
  });
  ok(sp.n === 80 && sp.nw === 20 && sp.info && sp.total === 80, `80 species (20 new, all with info + template) ${JSON.stringify(sp)}`);
  ok(!sp.aurora80 && sp.boss80, '鲸歌鱼: a boss, not in the 极光海域 pool before chapter 10');
  // every new species: codex page renders (collected + locked), tankable ones swim in the tank
  await E(() => { for (let id = 61; id <= 80; id++) if (id !== 70) Game.state.collection[id] = 1; });
  await click('.menu-btn[data-panel="codex"]'); await W(900);
  const pages = [];
  for (let id = 61; id <= 80; id++) {
    await E(id => UIManager._codexDetail(id), id); await W(id === 80 || id === 71 || id === 66 || id === 63 ? 900 : 260);
    const r = await E(id => { const pg = document.querySelector('#panel-codex .cx-page'); const cv = pg && pg.querySelector('.cx-hero-cv'); return { id, ok: !!pg && +pg.dataset.id === id, name: pg && pg.querySelector('.cx-hero-cap h3')?.textContent, route: [...(pg?.querySelectorAll('.cx-route') || [])].map(e => e.textContent).join(','), fact: !!pg?.querySelector('.cx-note-fact'), cv: !!(cv && cv.width > 0) }; }, id);
    pages.push(r);
    if ([61, 66, 71, 80].includes(id)) await shot(`codex_${id}`);
  }
  const bad = pages.filter(r => !r.ok || !r.cv || (r.id !== 70 && (!r.fact || r.name === '？？？')) || (r.id === 70 && r.name !== '？？？'));
  ok(!bad.length, `codex pages for 61–80 (19 collected + 1 locked) ${JSON.stringify(bad)}`);
  ok(pages.find(r => r.id === 64).route.includes('珊瑚环礁') && pages.find(r => r.id === 74).route.includes('火山海沟') && pages.find(r => r.id === 78).route.includes('极光海域'), 'codex shows the voyage route chips');
  await E(() => UIManager._cxHome()); await W(600); await shot('codex_home');
  await E(() => UIManager.closePanel()); await W(300);
  // the tank: the tankable new species swim
  await E(() => { const gs = Game.state; for (const id of [61, 62, 63, 66, 76]) { const f = new Fish(id, 'tank'); f.age = 9000; gs.tankFish.push(f); } Game._onTrip = false; Game.switchScene('tank'); });
  await W(2200); await shot('tank_new_species');
  ok(await E(() => Game.state.tankFish.filter(f => f.type > 60).length === 5), 'tankable new species live in the tank');
  await E(() => { const gs = Game.state; gs.tankFish = gs.tankFish.filter(f => f.type <= 60); for (let id = 61; id <= 80; id++) delete gs.collection[id]; Game.switchScene('home'); });
  await W(800);

  /* ---------------- CHAPTER 9 ---------------- */
  await E(LATE_SAVE);
  ok(await E(() => Chapter9.stage() === 'none' && QuestLog.info(9).status === 'waiting'), 'ch9 waits for the morning after ch8 (aurora open)');
  await sleepDay(); await W(1400);
  ok(await E(() => Game.state.story.ch9?.stage === 'invited'), 'ch9 starts the morning after ch8');
  let q = await questText(); ok(q.includes('第二本') || q.includes('码头'), 'quest log (ch9 invited): ' + q.slice(0, 60));
  await tab('city');
  await click('.town-loc[data-loc="bounty"]'); await W(1800);
  ok(await p.isVisible('#p9-talk'), '老墨 brings the second logbook at the dock');
  await talkThrough('第二本航海日志', () => shot('01_ch9_logbook'));
  ok(await E(() => { const c = Game.state.story.ch9; return c.stage === 'quest' && c.prog.log2 && V3H.hasKeep('auroralog'); }), 'ch9 quest: logbook 2 read (keepsake)');
  // three catches on the 极光海域 route (daytime: no song yet)
  await E(() => { const gs = Game.state; gs.clock.minute = 600; Voyage.select('aurora'); gs.currentZone = 'offshore'; Game._onTrip = true; Game.switchScene('fishing'); }); await W(1500);
  for (const t of [75, 76, 25]) { await E(t => Game.fishing._commitCatch(new Fish(t, 'basket')), t); await W(250); }
  ok(await E(() => { const c = Game.state.story.ch9; return c.prog.aurora && c.n.aurora === 3 && !c.prog.song; }), 'three catches on the 极光海域 route');
  await saveLoad();
  ok(await E(() => { const c = Game.state.story.ch9; return c.stage === 'quest' && c.prog.aurora && c.n.aurora === 3; }), 'save/load keeps ch9 progress');
  // the otter's hydrophone
  await E(() => { Game._onTrip = false; Game.switchScene('city'); }); await W(900);
  await click('.town-loc[data-loc="lab"]'); await W(1800);
  await talkThrough('水听器', () => shot('02_ch9_otter'));
  ok(await E(() => Game.state.story.ch9.prog.otter), 'hydrophone from 海獭博士');
  // a night catch on the aurora route → the song
  await E(() => { const gs = Game.state; gs.clock.minute = 1230; gs.currentZone = 'offshore'; Game._onTrip = true; Game.switchScene('fishing'); }); await W(1500);
  await E(() => Game.fishing._commitCatch(new Fish(29, 'basket')));
  await show('03_ch9_song_show', 6600);
  await talkThrough();
  ok(await E(() => Game.state.story.ch9.stage === 'ready'), 'heard the song → ch9 ready');
  await E(() => { Game._onTrip = false; Game.state.clock.minute = 600; Game.switchScene('city'); }); await W(900);
  await click('.town-loc[data-loc="bounty"]'); await W(1800);
  await talkThrough('小鲸号', () => shot('04_ch9_report'));
  await W(600); await shot('05_ch9_banner');
  ok(await E(() => Game.state.story.ch9.stage === 'done' && Game.state.coins >= 4000), 'ch9 done (rewards)');
  await closeBanner();

  /* ---------------- CHAPTER 10 ---------------- */
  await sleepDay(); await W(1400);
  ok(await E(() => Game.state.story.ch10?.stage === 'invited'), 'ch10 starts the morning after ch9');
  await tab('city');
  await click('.town-loc[data-loc="bounty"]'); await W(1800);
  await talkThrough('海图', () => shot('06_ch10_plan'));
  ok(await E(() => Game.state.story.ch10.stage === 'quest'), 'ch10 quest');
  ok(await E(() => !Chapter10.canSail() && QuestLog.info(10).steps.find(s => s.id === 'legend').action.disabled), 'cannot sail before the goodbye + supplies');
  await E(() => Game.switchScene('city')); await W(900);
  await click('.town-loc[data-loc="aqua"]'); await W(1800);
  await talkThrough('平安结', () => shot('07_ch10_turtle'));
  ok(await E(() => Game.state.story.ch10.prog.turtle && V3H.hasKeep('peaceknot')), '龟婆婆\'s peace knot');
  await E(() => { Game.state.inventory.energy_bar = 5; Game.state.coins = 20000; Game._onTrip = false; Game.switchScene('home'); }); await W(1200);
  ok(await p.isVisible('#p9-quest-card[data-where="home"]'), 'quest card at home (ch10)');
  await click('#p9-quest-card .qc-act'); await W(700);
  ok(await E(() => { const gs = Game.state; return gs.story.ch10.prog.supply && gs.coins === 17000 && gs.inventory.energy_bar === 0; }), 'supplies bought from the quest card');
  await shot('08_quest_card_sail');
  // first voyage: the fight is lost once (the story notes it), then a second voyage wins
  await click('#p9-quest-card .qc-act'); await W(500);
  await show('09_ch10_voyage_show', 6400);
  await W(1600);
  ok(await E(() => { const sc = Game.fishing; return Game.scene === 'fishing' && sc.state === 'fight' && sc.fight.boss && sc.hooked.type === 80 && Game.state.currentZone === 'polar' && Game.state.clock.minute >= 1260; }), 'the voyage ends in a night 巨物战 against 鲸歌鱼 at the icy edge');
  await W(900); await freeze(true); await shot('10_ch10_boss_intro'); await freeze(false);
  await E(() => { const sc = Game.fishing; sc.fight.result = 'snap'; BossFight.onLost(sc, sc.fight, 'snap', sc.hooked); sc._cancelAll(); sc._setState('idle'); });
  await W(600);
  ok(await E(() => { const c = Game.state.story.ch10; return c.lost === 1 && c.stage === 'quest' && !c.prog.legend; }), 'a lost legend fight keeps the chapter open');
  await E(() => { Game.state.clock.minute = 600; Game._onTrip = false; Game.switchScene('home'); }); await W(900);
  ok(await E(() => Chapter10.sail()), 'sail again (再次出航)');
  await show(null, 1200);
  await W(1500);
  await E(() => { window.__frzT = 0; }); await freeze(true); await shot('11_ch10_boss_fight'); await freeze(false);
  const res = await fightBoss();
  ok(['bossshow', 'reveal', 'land'].includes(res), `鲸歌鱼 landed after the fight (${res})`);
  await W(1800); await shot('12_ch10_boss_show');
  await E(() => { const sc = Game.fishing; if (sc.state === 'bossshow') BossFight.press(sc); }); await W(1200);
  ok(await E(() => Game.state.story.ch10.stage === 'finale' && Game.state.collection[80] > 0), 'catch registered → finale');
  await E(() => { const sc = Game.fishing; if (sc.state === 'reveal' || sc.state === 'land') sc._resolveReveal(true); });
  await show('13_ch10_finale_show', 7000);
  await talkThrough('最后一篇', () => shot('14_ch10_talk'));
  await p.waitForSelector('.c910-last', { timeout: 8000 }); await W(800);
  await shot('15_ch10_last_entry');
  await click('.c910-letter-card .lt-close'); await W(1600);
  await p.waitForSelector('#c910-cine.c910-end.show', { timeout: 8000 }); await W(2600);
  await shot('16_ch10_end_card');
  await p.waitForSelector('#c910-cine .cc-ok', { state: 'visible', timeout: 8000 }); await p.$eval('#c910-cine .cc-ok', b => b.click()); // the button's handler builds the next scene synchronously, which can outlast click()'s post-action wait under load await W(1200);
  await shot('17_ch10_banner');
  const fin = await E(() => { const gs = Game.state; V3HAch.check(); return { done: gs.story.ch10.stage === 'done', keep: V3H.hasKeep('whalesong'), pool: !!VOYAGE_ROUTES.find(r => r.id === 'aurora').pool[80], ach: ['v4c_ch9', 'v4c_ch10', 'v4c_whalesong'].filter(k => !gs.achievements[k]), boss: (gs.bosses[80] || {}).n || 0, clock: Clock.held ? Clock.held() : null }; });
  ok(fin.done && fin.keep && fin.pool && fin.boss >= 1, `ch10 done: keepsake, 鲸歌鱼 joins the 极光海域 pool, boss record ${JSON.stringify(fin)}`);
  await W(1800);
  ok(await E(() => ['v4c_ch9', 'v4c_ch10', 'v4c_whalesong'].every(k => Game.state.achievements[k])), 'achievements: 极光之外 · 回应 · 海之歌者');
  await closeBanner();
  await E(() => { Game._onTrip = false; Game.switchScene('home'); }); await W(1000);
  q = await questText();
  ok(q.includes('终章之后') && q.includes('/80') && (q.match(/完成 ·/g) || []).length >= 10, 'quest log: 10 chapters done + the 80-species goal');
  await click('.menu-btn[data-panel="quest"]'); await W(800); await shot('18_quest_log_after'); await E(() => UIManager.closePanel()); await W(300);
  await E(() => UIManager.openPanel('ach')); await W(800); await shot('19_achievements'); await E(() => UIManager.closePanel()); await W(300);
  // save / load: the story, the pool and the boss record survive; the game carries on
  await saveLoad();
  ok(await E(() => Game.state.story.ch10.stage === 'done' && !!VOYAGE_ROUTES.find(r => r.id === 'aurora').pool[80] && Chapter10.stage() === 'done' && !C910Show.open()), 'save/load after the finale');
  // an older save (no chapter 9 / 10, no boat) loads and the pool goes away
  await E(() => { const gs = Game.state; delete gs.story.ch9; delete gs.story.ch10; delete gs.boat; Game._autosave(); Game.loadSave(1); });
  await W(2600);
  ok(await E(() => Chapter9.stage() === 'none' && !VOYAGE_ROUTES.find(r => r.id === 'aurora').pool[80] && QuestLog.info(9).status === 'locked'), 'older save: no chapter 9 yet (aurora route closed), 鲸歌鱼 out of the pool');
  q = await questText();
  ok(q.includes('极光海域') && q.includes('终章之后'), 'post-game card names the 极光海域 route as the way to chapter 9');
  await p.context().close();
}

async function phone(b) {
  const vp = 'phone';
  const T = await boot(b, vp), { p, W, E, shot, click, talkThrough, show, fightBoss, freeze, tapAudit, closeBanner } = T;
  await E(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(1800);
  await E(LATE_SAVE);
  await E(() => { const st = Game.state.story, d = Clock.state().day;
    st.ch9 = { stage: 'done', day: d - 1, doneDay: d - 1, prog: { log2: true, aurora: true, otter: true, song: true }, n: { aurora: 3 } };
    st.ch10 = { stage: 'quest', day: d, prog: { brief: true, turtle: true, supply: true }, tries: 0, lost: 0 };
    Game.state.clock.minute = 700; Game._onTrip = false; Game.switchScene('home'); });
  await W(1400);
  ok(await p.isVisible('#p9-quest-card'), 'phone: quest card shows the 起航 step');
  await shot('01_quest_card');
  await click('#p9-quest-card .qc-act'); await W(500);
  await show('02_voyage_show', 6200); await W(500);
  await W(1200);
  ok(await E(() => Game.fishing.state === 'fight' && Game.fishing.fight.boss && Game.fishing.hooked.type === 80), 'phone: the legend fight starts');
  await freeze(true); await shot('03_boss_fight'); await freeze(false);
  const res = await fightBoss();
  ok(['bossshow', 'reveal', 'land'].includes(res), `phone: landed (${res})`);
  await W(1800); await shot('04_boss_show');
  await E(() => { const sc = Game.fishing; if (sc.state === 'bossshow') BossFight.press(sc); }); await W(1200);
  await E(() => { const sc = Game.fishing; if (sc.state === 'reveal' || sc.state === 'land') sc._resolveReveal(true); });
  await show('05_finale_show', 7000);
  await talkThrough();
  await p.waitForSelector('.c910-last', { timeout: 8000 }); await W(800);
  await shot('06_last_entry');
  await click('.c910-letter-card .lt-close'); await W(1600);
  await p.waitForSelector('#c910-cine.c910-end.show', { timeout: 8000 }); await W(2600);
  await shot('07_end_card');
  const cov = await tapAudit('#c910-cine', 'end card');
  ok(!cov.length, 'phone: end card buttons are tappable ' + cov.join(' | '));
  await p.waitForSelector('#c910-cine .cc-ok', { state: 'visible', timeout: 8000 }); await p.$eval('#c910-cine .cc-ok', b => b.click()); // the button's handler builds the next scene synchronously, which can outlast click()'s post-action wait under load await W(1200);
  ok(await E(() => Game.state.story.ch10.stage === 'done'), 'phone: ch10 done');
  await closeBanner();
  // codex pages on the phone
  await E(() => { for (const id of [71, 80, 63, 78]) Game.state.collection[id] = 1; UIManager.codexOpen(80); }); await W(1200);
  await shot('08_codex_80');
  ok(await E(() => { const pg = document.querySelector('#panel-codex .cx-page'); return pg && pg.scrollWidth <= innerWidth + 1 && !!pg.querySelector('.cx-route'); }), 'phone: 鲸歌鱼 codex page fits, shows its route');
  await E(() => UIManager._codexDetail(71)); await W(900); await shot('09_codex_71');
  await E(() => UIManager._codexDetail(63)); await W(900); await shot('10_codex_63');
  await p.context().close();
}

(async () => {
  const b = await chromium.launch();
  try {
    if (MODE === 'desktop' || MODE === 'both') await desktop(b);
    if (MODE === 'phone' || MODE === 'both') await phone(b);
  } catch (e) { errs.push('exception: ' + (e.stack || e.message)); }
  await b.close();
  ok(!errs.length, 'no page errors ' + errs.slice(0, 5).join(' | '));
  const fails = checks.filter(c => c.startsWith('FAIL'));
  console.log(`\n${checks.length - fails.length}/${checks.length} checks passed`);
  console.log(fails.length ? 'SOME CHAPTERS 9–10 CHECKS FAILED' : 'ALL CHAPTERS 9–10 CHECKS PASSED');
  process.exit(fails.length ? 1 : 0);
})();
