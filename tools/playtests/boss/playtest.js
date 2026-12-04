// V3-F 巨物战 playtest: boss detection, a full boss fight driven by mouse like a player (phase-aware),
// every phase type, the leap slow-mo, the result show (鱼拓 + gs.bosses + codex record), keep/release,
// losing (second chance, lost card, lingering retry), keyboard play, save / load, phone layout.
// Usage: node tools/playtests/boss/playtest.js [--shots DIR]   (--shots: deviceScaleFactor 2 screenshots)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const argv = process.argv.slice(2);
const SHOTS = argv.includes('--shots') ? path.resolve(argv[argv.indexOf('--shots') + 1]) : null;
const OUT = SHOTS || path.resolve(ROOT, '.smoke/playtests/boss');
fs.mkdirSync(OUT, { recursive: true });
let failures = 0;
const assert = (c, m) => { if (!c) { console.log('  FAIL:', m); failures++; } else console.log('  ok:', m); };

async function open(kind) {
  const browser = await chromium.launch();
  const phone = kind === 'phone';
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(() => Game.newGame());
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny';
    Game.state.unlockedZones = FISHING_ZONES.map(z => z.id); Game.state.currentZone = 'ocean';
    Game.switchScene('fishing'); Game.state.stamina = 100;
  });
  await page.waitForTimeout(400);
  return { browser, page, errors, phone };
}
// Screenshots take a while: freeze the fishing clock meanwhile so the scripted player doesn't lose its grip.
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.evaluate(() => {
    const sc = Game.fishing;
    if (!sc._frzWrapped) { const o = sc.update; sc.update = function (dt) { return o.call(this, window.__frz ? 0 : dt); }; sc._frzWrapped = true; }
    window.__frz = true;
  });
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  await page.evaluate(() => { window.__frz = false; });
};
const state = page => page.evaluate(() => {
  const sc = Game.fishing, f = sc.fight;
  return { st: sc.state, T: f ? f.T : 0, S: f ? f.S : 0, D: f ? f.D : 0, bp: f && f.bp, stage: f && f.stage, warn: f ? f.warn : 0, boss: !!(f && f.boss), t: f ? f.t : 0, h: sc.holding };
});
async function waitState(page, states, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const s = await page.evaluate(() => Game.fishing.state); if (states.includes(s)) return s; await page.waitForTimeout(20); }
  return null;
}
async function canvasPt(page) { return page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.7 }; }); }

/** Phase-aware player: give line on runs / leaps, feather the tension otherwise. `input` = 'mouse' | 'key' | 'touch'. */
async function fightBoss(page, { input = 'mouse', onFrame, shortcut = false, maxMs = 120000 } = {}) {
  const p = await canvasPt(page);
  if (input === 'mouse') await page.mouse.move(p.x, p.y);
  let down = false;
  const set = async want => {
    if (want === down) return;
    down = want;
    if (input === 'key') await (want ? page.keyboard.down('Space') : page.keyboard.up('Space'));
    else if (input === 'touch') await page.evaluate(([x, y, want]) => {
      const c = Game.canvas, t = new Touch({ identifier: 1, target: c, clientX: x, clientY: y });
      c.dispatchEvent(new TouchEvent(want ? 'touchstart' : 'touchend', { touches: want ? [t] : [], changedTouches: [t], bubbles: true, cancelable: true }));
    }, [p.x, p.y, want]);
    else await (want ? page.mouse.down() : page.mouse.up());
  };
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const s = await state(page);
    if (s.st !== 'fight') { await set(false); return s.st; }
    if (onFrame) await onFrame(s);
    if (shortcut && s.bp !== 'intro' && s.S > 0.07) await page.evaluate(() => { Game.fishing.fight.S = 0.05; });
    if (down && !s.h) { // the page lost our press (a screenshot can blur the window): press again
      if (input === 'mouse') await page.mouse.up();
      else if (input === 'key') await page.keyboard.up('Space');
      down = false;
    }
    let want;
    if ((s.bp === 'run' && s.stage === 'act') || (s.bp === 'leap' && s.stage === 'air')) want = s.T < 0.42;
    else if (s.warn > 0.6) want = s.T < 0.5;
    else want = s.T < 0.64;
    await set(want);
    await page.waitForTimeout(12);
  }
  await set(false);
  return 'timeout';
}

async function runDesktop() {
  const { browser, page, errors } = await open('desktop');
  console.log('== desktop ==');
  // 1) who is a boss
  const iso = await page.evaluate(() => ({
    tuna: BossFight.isBoss(FISH_TYPES[53], { birthScale: 0.5 }), stur: BossFight.isBoss(FISH_TYPES[38]),
    sailSmall: BossFight.isBoss(FISH_TYPES[30], { birthScale: 0.6 }), sailBig: BossFight.isBoss(FISH_TYPES[30], { birthScale: 0.9 }), sailFrac: BossFight.isBoss(FISH_TYPES[30], 0.9),
    gold: BossFight.isBoss(FISH_TYPES[1], { birthScale: 1 }),
    modelBoss: !!new FishFight(fishFightProfile(FISH_TYPES[58]), getFishingGear(Game.state), 'good').boss,
    modelPlain: !new FishFight(fishFightProfile(FISH_TYPES[30]), getFishingGear(Game.state), 'good', { birthScale: 0.5 }).boss,
    noBoss: !new FishFight(Object.assign(fishFightProfile(FISH_TYPES[53]), { noBoss: true }), getFishingGear(Game.state), 'good').boss,
    iface: (() => { const F = BossFight.create(fishFightProfile(FISH_TYPES[53]), getFishingGear(Game.state), 'good', FISH_TYPES[53]); return ['T', 'S', 'D', 'P', 'warn', 'phase', 'redStart', 'snapTime', 'redTime', 'p', 'g', 't'].every(k => k in F) && typeof F.update === 'function' && F.update(0.016, true) === null; })(),
  }));
  assert(iso.tuna && iso.stur && !iso.sailSmall && iso.sailBig && iso.sailFrac && !iso.gold, `isBoss: legendaries always, big game only at trophy size ${JSON.stringify(iso)}`);
  assert(iso.modelBoss && iso.modelPlain && iso.noBoss && iso.iface, 'FishFight constructor returns the boss model (same interface) only for 巨物');

  // 2) a full boss fight: 蓝鳍金枪鱼, honest, mouse; screenshots of intro and each phase type
  const s0 = await page.evaluate(() => ({ caught: Game.state.stats.caught, basket: Game.state.basket.length, coll: Game.state.collection[53] || 0 }));
  assert(await page.evaluate(() => window.__forceBoss(53)), '__forceBoss(53) starts a boss fight');
  await page.waitForTimeout(700);
  await shot(page, 'desktop_01_intro');
  const intro = await page.evaluate(() => ({ st: Game.fishing.state, intro: Game.fishing._boss.introT, hint: Game.fishing._hintText() }));
  assert(intro.st === 'fight' && intro.intro > 0, `intro banner running (${intro.hint})`);
  const shotPhase = {}; let slowSeen = false, phasesSeen = new Set();
  const res = await fightBoss(page, {
    onFrame: async s => {
      phasesSeen.add(s.bp);
      const key = s.bp === 'leap' ? `leap_${s.stage}` : s.stage === 'tele' ? `${s.bp}_tele` : s.bp;
      const want = { run: 0.4, dive: 0.4, tug: 0.3, rest: 0.4, boat: 0.25, leap_air: 0.35, leap_tele: 0.6, run_tele: 0.6 };
      if (want[key] != null && !shotPhase[key]) {
        const u = await page.evaluate(() => Game.fishing.fight.bpT / Game.fishing.fight.bpDur);
        if (u >= want[key] || key === 'boat') { shotPhase[key] = true; await shot(page, `desktop_phase_${key}`); }
      }
      if (s.bp === 'leap' && s.stage === 'air') slowSeen = slowSeen || await page.evaluate(() => Game.fishing.fight.timeScale < 0.5);
    },
  });
  console.log('  phases seen:', [...phasesSeen].join(' '), JSON.stringify(await page.evaluate(() => Game.fishing.stats.fights.slice(-1)[0])), await page.evaluate(() => Game.fishing._boss.lost && Game.fishing._boss.lost.why));
  assert(res === 'land' || res === 'bossshow', `boss landed by a phase-aware player (${res})`);
  assert(['run', 'dive', 'tug', 'leap', 'rest', 'boat'].every(p => phasesSeen.has(p)), 'fight went through 冲刺 / 深潜 / 拉锯 / 跃出水面 / 喘息 / 靠船');
  assert(slowSeen, 'slow-mo while it leaps');
  assert(await waitState(page, ['bossshow'], 5000) === 'bossshow', 'result show opens after landing');
  await page.waitForTimeout(500);
  await shot(page, 'desktop_02_result_show');
  await page.waitForTimeout(1300);
  await shot(page, 'desktop_03_result_gyotaku');
  const rec = await page.evaluate(() => ({ b: Game.state.bosses[53], cr: Game.state.codexRecords[53], caught: Game.state.stats.caught, coll: Game.state.collection[53] || 0, btn: Game.fishing.bossShow.btn, print: !!Codex.printCanvas(53, Game.fishing.bossShow.best) }));
  assert(rec.b && rec.b.n === 1 && rec.b.best && rec.b.best.cm > 0 && rec.b.firstDay >= 1 && rec.b.tries === 1, `gs.bosses[53] recorded ${JSON.stringify(rec.b)}`);
  assert(rec.cr && rec.cr.n >= 1 && rec.cr.best, 'codex record written');
  assert(rec.caught === s0.caught + 1 && rec.coll === s0.coll + 1, 'catch committed exactly once');
  assert(rec.print, '鱼拓 print generated');
  // early taps are ignored, then the button continues to the normal keep / release card
  const r = await page.evaluate(() => Game.canvas.getBoundingClientRect());
  await page.mouse.click(r.left + rec.btn.x + rec.btn.w / 2, r.top + rec.btn.y + rec.btn.h / 2);
  assert(await waitState(page, ['reveal'], 2000) === 'reveal', 'button continues to the keep / release card');
  await page.waitForTimeout(400);
  await shot(page, 'desktop_04_reveal');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const kept = await page.evaluate(() => ({ st: Game.fishing.state, basket: Game.state.basket.length }));
  assert(kept.st === 'idle' && kept.basket === s0.basket + 1, 'boss kept in the basket');

  // 3) roll phase (皇带鱼) — just look at it
  await page.evaluate(() => window.__forceBoss(58));
  const t0 = Date.now(); let rolled = false;
  while (Date.now() - t0 < 20000) {
    const s = await state(page);
    if (s.bp === 'roll' && s.stage === 'act') { await page.waitForTimeout(900); await shot(page, 'desktop_phase_roll'); rolled = true; break; }
    await page.mouse.move(700, 600);
    if (s.T < 0.6) await page.mouse.down(); else await page.mouse.up();
    await page.waitForTimeout(15);
  }
  await page.mouse.up();
  assert(rolled, '皇带鱼 opens with 翻滚');
  await page.evaluate(() => Game.fishing._cancelAll());

  // 4) losing: hold through everything → second chance → snap, lost card, the boss lingers for one retry
  await page.evaluate(() => { Game.state.stamina = 100; window.__forceBoss(30, { frac: 0.9 }); });
  await page.mouse.move(700, 600); await page.mouse.down();
  let saved = false; const tl = Date.now();
  while (Date.now() - tl < 30000) {
    const s = await page.evaluate(() => ({ st: Game.fishing.state, saves: Game.fishing.fight ? Game.fishing.fight.saves.snap : 1, red: Game.fishing.fight ? Game.fishing.fight.redTime : 0 }));
    if (s.saves === 0 && !saved) { saved = true; await shot(page, 'desktop_05_second_chance'); }
    if (s.st !== 'fight') break;
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  await page.waitForTimeout(400);
  await shot(page, 'desktop_06_lost');
  const lost = await page.evaluate(() => ({ st: Game.fishing.state, last: Game.fishing.stats.fights.slice(-1)[0], lost: Game.fishing._boss.lost, retry: !!BossFight.retryDef(Game.fishing), b: Game.state.bosses[30] }));
  assert(saved, 'one rescue (鱼线撑住了) before the line goes');
  assert(lost.last.res === 'snap' && lost.lost && lost.lost.tip && lost.lost.retry, `lost: snap + 再来 tip (${lost.lost && lost.lost.why})`);
  assert(lost.retry && lost.b.lost === 1, 'a lost boss lingers for one more try');
  // the retry: next bite in this zone is the same boss, same size
  await page.evaluate(() => { Game.fishing._cancelAll(); Game.fishing._boss.lost = null; Game.state.stamina = 100; });
  const p = await canvasPt(page);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  const tc = Date.now(); while (Date.now() - tc < 3000) { if (await page.evaluate(() => Game.fishing.power) > 0.8) break; await page.waitForTimeout(8); }
  await page.mouse.up();
  await waitState(page, ['bite'], 30000);
  await page.mouse.down();
  await waitState(page, ['fight'], 3000);
  const again = await page.evaluate(() => ({ type: Game.fishing.hooked && Game.fishing.hooked.type, boss: !!(Game.fishing.fight && Game.fishing.fight.boss), retry: !!BossFight.retryDef(Game.fishing) }));
  await page.mouse.up();
  assert(again.type === 30 && again.boss && !again.retry, `retry brings the same 巨物 back once (${JSON.stringify(again)})`);
  await page.evaluate(() => Game.fishing._cancelAll());

  // 5) keyboard: Space fights, Enter continues the show, Esc releases
  await page.evaluate(() => { Game.state.stamina = 100; window.__forceBoss(38); });
  const kres = await fightBoss(page, { input: 'key', shortcut: true });
  assert(kres === 'land' || kres === 'bossshow', `keyboard boss fight (${kres})`);
  await waitState(page, ['bossshow'], 4000);
  await page.keyboard.press('Enter'); // too early: ignored
  assert(await page.evaluate(() => Game.fishing.state) === 'bossshow', 'show ignores an instant key press');
  await page.waitForTimeout(1300);
  await page.keyboard.press('Enter');
  assert(await waitState(page, ['reveal'], 2000) === 'reveal', 'Enter continues the show');
  const rel0 = await page.evaluate(() => Game.state.stats.released || 0);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert(await page.evaluate(() => Game.state.stats.released || 0) === rel0 + 1, 'Esc releases the boss');

  // 6) leaving during the show keeps the fish
  await page.evaluate(() => { Game.state.stamina = 100; window.__forceBoss(59); });
  await fightBoss(page, { shortcut: true });
  await waitState(page, ['bossshow'], 4000);
  const b0 = await page.evaluate(() => Game.state.basket.length);
  await page.evaluate(() => Game.switchScene('tank'));
  const left = await page.evaluate(() => ({ st: Game.fishing.state, basket: Game.state.basket.length, show: !!Game.fishing.bossShow }));
  assert(left.st === 'idle' && left.basket === b0 + 1 && !left.show, 'leaving mid-show keeps the 巨物');
  await page.evaluate(() => Game.switchScene('fishing'));

  // 7) gyotaku in the codex
  await page.evaluate(() => { UIManager._cxLightbox && UIManager._cxLightbox(53); });
  await page.waitForTimeout(600);
  await shot(page, 'desktop_07_gyotaku_codex');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { document.getElementById('cx-lightbox')?.remove(); UIManager.closePanel && UIManager.closePanel(); });

  // 8) save / load keeps gs.bosses
  const before = await page.evaluate(() => { SaveSystem.save(3, 'boss', Game.state); return JSON.stringify(Game.state.bosses); });
  await page.evaluate(() => Game.loadSave(3));
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => JSON.stringify(Game.state.bosses));
  assert(before === after && JSON.parse(after)[53].n === 1, 'gs.bosses survives save / load');
  await page.evaluate(() => { Game.newGame(); });
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => JSON.stringify(Game.state.bosses)) === '{}', 'new game starts with no bosses');

  assert(errors.length === 0, 'no page errors (desktop) ' + errors.join('; '));
  await browser.close();
}

async function runPhone() {
  const { browser, page, errors } = await open('phone');
  console.log('== phone ==');
  await page.evaluate(() => window.__forceBoss(55, { frac: 0.95 }));
  await page.waitForTimeout(700);
  await shot(page, 'phone_01_intro');
  const shotPhase = {};
  // let it play honestly for a while (screenshots), then shortcut the stamina
  const t0 = Date.now();
  const res = await fightBoss(page, {
    input: 'touch',
    onFrame: async s => {
      const key = s.bp === 'leap' ? `leap_${s.stage}` : s.bp;
      const want = { run: 0.4, dive: 0.4, leap_air: 0.35, rest: 0.4, boat: 0 };
      if (want[key] != null && !shotPhase[key]) {
        const u = await page.evaluate(() => Game.fishing.fight.bpT / Game.fishing.fight.bpDur);
        if (u >= want[key]) { shotPhase[key] = true; await shot(page, `phone_phase_${key}`); }
      }
      if (Date.now() - t0 > 40000 && s.S > 0.07) await page.evaluate(() => { Game.fishing.fight.S = 0.05; });
    },
  });
  assert(res === 'land' || res === 'bossshow', `phone (touch) boss fight landed (${res})`);
  assert(await waitState(page, ['bossshow'], 5000) === 'bossshow', 'phone: result show');
  await page.waitForTimeout(2000);
  await shot(page, 'phone_02_result_show');
  // nothing covered: the show's parts stay on screen and don't overlap
  const lay = await page.evaluate(() => { const G = Game.fishing._geo(), L = BossFight.showLayout(G); return { L, W: G.W, H: G.H }; });
  const { L, W, H } = lay, inside = b => b.x >= 0 && b.y >= 0 && b.x + b.w <= W + 0.5 && b.y + b.h <= H + 0.5;
  assert(inside(L.stage) && inside(L.print) && inside(L.btn), 'phone: stage, print and button on screen');
  assert(L.stage.y + L.stage.h <= L.stats.y && L.stats.y + 60 <= L.print.y && L.print.y + L.print.h <= L.btn.y, `phone: show layout stacks without overlap ${JSON.stringify(L)}`);
  const btn = await page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(), b = Game.fishing.bossShow.btn; return { x: r.left + b.x + b.w / 2, y: r.top + b.y + b.h / 2 }; });
  assert(await page.evaluate(([x, y]) => document.elementFromPoint(x, y) === Game.canvas, [btn.x, btn.y]), 'phone: nothing covers 继续');
  await page.touchscreen.tap(btn.x, btn.y);
  assert(await waitState(page, ['reveal'], 2000) === 'reveal', 'phone: tap 继续 → keep / release card');
  await page.waitForTimeout(300);
  await shot(page, 'phone_03_reveal');
  // lost card on phone
  await page.evaluate(() => { Game.fishing._resolveReveal(true); Game.state.stamina = 100; window.__forceBoss(54, { frac: 0.9 }); });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const F = Game.fishing.fight; F.saves.snap = 0; F.T = 1; F.redTime = F.snapTime; });
  await page.waitForTimeout(500);
  await shot(page, 'phone_04_lost');
  assert(await page.evaluate(() => !!Game.fishing._boss.lost), 'phone: lost card');
  assert(errors.length === 0, 'no page errors (phone) ' + errors.join('; '));
  await browser.close();
}

(async () => {
  await runDesktop();
  await runPhone();
  console.log(failures ? `FAILURES: ${failures}` : 'ALL PASS');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
