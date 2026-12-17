// AquaWorld — first-session playthrough (phase 9C): a brand-new player on iPhone 13, real taps only.
// title → name the cat → letter → tutorial (door → town → dock → river → cast → catch → tank) → town → shop → sleep.
// Each step follows the on-screen guide ring (#story-ring) like a new player would; screenshots + timings.
// V3-I: --desktop plays the same session on a 1440×900 desktop (mouse clicks); after the first night it also
// looks at the v3 surfaces a new player meets on day 2 (morning banners, sea chart, codex book, achievements).
// Usage: node tools/first_session.js [outDir] [--desktop]
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const DESKTOP = process.argv.includes('--desktop');
const OUT = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(ROOT, '.smoke', DESKTOP ? 'first_session_desktop' : 'first_session');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(DESKTOP ? { viewport: { width: 1440, height: 900 } } : { ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* */ } });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  const t0 = Date.now();
  let n = 0;
  const log = [];
  const W = ms => page.waitForTimeout(ms);
  const state = () => page.evaluate(() => ({
    step: Game.state?.story?.step, scene: Game.scene, min: Game.state?.clock?.minute, coins: Game.state?.coins,
    bubble: document.querySelector('#story-bubble:not(.hidden) .stb-text')?.textContent || '',
    fish: Game.fishing?.state, toast: [...document.querySelectorAll('.notification')].map(e => e.textContent).join(' | '),
  }));
  const shot = async (name) => {
    const s = await state();
    const file = path.join(OUT, `${String(++n).padStart(2, '0')}_${name}.png`);
    await page.screenshot({ path: file });
    const sec = ((Date.now() - t0) / 1000).toFixed(0);
    log.push({ n, name, sec, ...s });
    console.log(`${String(n).padStart(2)} ${name.padEnd(16)} t=${sec}s  clock=${s.min != null ? Math.floor(s.min / 60) + ':' + String(s.min % 60).padStart(2, '0') : '-'}  step=${s.step}  scene=${s.scene}  bubble="${s.bubble}"`);
  };
  const tapAt = (x, y) => (DESKTOP ? page.mouse.click(x, y) : page.touchscreen.tap(x, y));
  const tapSel = async sel => { const el = page.locator(sel).first(); await el.waitFor({ state: 'visible', timeout: 15000 }); if (DESKTOP) await el.click(); else await el.tap(); };
  /** Tap the centre of the guide ring (what a new player is told to tap). */
  const tapRing = async (timeout = 15000) => {
    const t = Date.now();
    while (Date.now() - t < timeout) {
      const r = await page.evaluate(() => { const e = document.getElementById('story-ring'); if (!e || e.classList.contains('hidden')) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; });
      if (r) { await tapAt(r.x, r.y); return true; }
      await W(150);
    }
    return false;
  };
  const canvasPt = (fx, fy) => page.evaluate(([fx, fy]) => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * fx, y: r.top + r.height * fy }; }, [fx, fy]);
  const misses = [];
  /** Tap the ring until `cond` holds (a new player taps again when nothing happens); records missed taps. */
  const follow = async (cond, label, tries = 4) => {
    for (let i = 0; i < tries; i++) {
      await tapRing();
      if (await until(cond, 6000)) return true;
      misses.push(label);
    }
    return false;
  };
  const until = async (fn, timeout = 20000) => { const t = Date.now(); while (Date.now() - t < timeout) { if (await page.evaluate(fn)) return true; await W(100); } return false; };

  // 1. title
  await W(1200); await shot('title');
  await tapSel('.ts-main');
  // 2. naming
  await W(1400); await shot('naming');
  await page.locator('.lt-name').fill('小雪');
  await tapSel('.lt-go');
  // 3. letter
  await W(900); await shot('letter');
  await tapSel('.lt-close');
  await W(1200); await shot('home_guide');
  // 4. door → town → dock → river (follow the ring)
  await follow(() => Game.scene === 'city', 'door'); await W(1200); await shot('town');
  await follow(() => Game.scene === 'zones', 'dock pin'); await W(1200); await shot('sea_chart');
  await follow(() => Game.scene === 'fishing', 'river'); await until(() => !Game._p5Busy, 15000); await W(800); await shot('fishing_start');
  // 5. first catch: hold to charge, release, tap on the bite, reel by tension
  let caught = false;
  for (let attempt = 0; attempt < 6 && !caught; attempt++) {
    const p = await canvasPt(0.6, 0.72);
    await page.mouse.move(p.x, p.y); await page.mouse.down();
    await until(() => Game.fishing.power >= 0.75, 3000); await page.mouse.up();
    if (attempt === 0) { await W(400); await shot('cast'); }
    const bit = await until(() => ['bite', 'idle', 'lost'].includes(Game.fishing.state), 30000);
    if (!bit || await page.evaluate(() => Game.fishing.state !== 'bite')) continue;
    if (attempt === 0) await shot('bite');
    await page.mouse.down(); // tap to hook = start holding
    let down = true; const tf = Date.now(); let shotFight = false;
    while (Date.now() - tf < 40000) {
      const s = await page.evaluate(() => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0 }));
      if (s.st !== 'fight') break;
      if (!shotFight && Date.now() - tf > 1500) { shotFight = true; await shot('fight'); }
      const want = s.T < 0.66;
      if (want && !down) { await page.mouse.down(); down = true; } else if (!want && down) { await page.mouse.up(); down = false; }
      await W(30);
    }
    if (down) await page.mouse.up();
    caught = await until(() => Game.fishing.state === 'reveal', 5000);
  }
  await W(600); await shot('first_catch');
  const firstCatch = { sec: ((Date.now() - t0) / 1000).toFixed(0), min: (await state()).min };
  await follow(() => Game.fishing.state === 'idle', 'keep'); await W(800); await shot('kept');
  // 6. home → basket → tank → watch
  await follow(() => Game.scene === 'home' && !Game._p5Busy, 'go home'); await W(1200); await shot('home_with_fish');
  await follow(() => UIManager.active === 'basket', 'basket'); await W(700); await shot('basket');
  await follow(() => Game.state.tankFish.length >= 3, 'to tank'); await W(700); await shot('after_totank');
  await follow(() => Game.scene === 'tank', 'go tank'); await W(1500); await shot('tank');
  await until(() => Game.state.story.done, 20000); await W(1500); await shot('chapter1_done');
  await page.evaluate(() => document.querySelector('#story-banner .sb-ok')?.click());
  await until(() => !!document.querySelector('#story-bubble:not(.hidden)'), 10000); await W(500); await shot('next_step_hint');
  // 7. town → shop: look at the shelves, buy the cheapest useful thing
  await W(600);
  await tapSel('.scene-tab[data-scene="city"]'); await W(1500); await shot('town_after');
  await tapSel('.town-label[data-for="shop"]'); await W(1500); await shot('shop');
  const buy = page.locator('#scene-shop button:not([disabled])', { hasText: '购买' }).first();
  if (await buy.count()) { if (DESKTOP) await buy.click(); else await buy.tap(); await W(700); await shot('shop_bought'); }
  // 8. home → bed → sleep → day summary
  await tapSel('.scene-tab[data-scene="home"]'); await W(1500); await shot('home_evening');
  const bed = await page.evaluate(() => { const r = Game.home.targetRect('bed'), c = Game.canvas.getBoundingClientRect(); return r ? { x: c.left + r.x + r.w / 2, y: c.top + r.y + r.h / 2 } : null; });
  await page.evaluate(() => Game.home.focus('bed')); await W(900); // pan to the bed like a player swiping (V6-E: cam 0 is the dressing nook now)
  const bed2 = await page.evaluate(() => { const r = Game.home.targetRect('bed'), c = Game.canvas.getBoundingClientRect(); return r ? { x: c.left + r.x + r.w / 2, y: c.top + r.y + r.h / 2 } : null; });
  if (bed2) { await tapAt(bed2.x, bed2.y); await until(() => !document.getElementById('p5-modal')?.classList.contains('hidden'), 8000); await W(500); await shot('sleep_ask'); }
  const ok = page.locator('#p5-modal button', { hasText: '睡觉' }).first();
  if (await ok.count()) { if (DESKTOP) await ok.click(); else await ok.tap(); await until(() => !!document.querySelector('.p5-summary'), 10000); await W(1200); await shot('day_summary'); }
  // 9. (v3) day 2: close the summary, the morning (event banners / tips), the sea chart, the codex book, achievements
  const closeBtn = page.locator('#p5-modal:not(.hidden) .p5c-actions button').last();
  if (await closeBtn.count()) { if (DESKTOP) await closeBtn.click(); else await closeBtn.tap(); }
  await until(() => !Game._sleeping && document.getElementById('p5-modal')?.classList.contains('hidden'), 15000); await W(2500); await shot('day2_morning');
  // the morning letter (if any) first — a new player reads it and taps its button
  for (let i = 0; i < 3; i++) {
    const lb = page.locator('#p5-modal.show .p5c-actions button').last();
    if (!(await lb.count())) break;
    await page.evaluate(() => UIManager.p5CloseModal?.()); await W(1200);
  }
  await shot('day2_after_letter');
  const banner = page.locator('.evg-banner:visible button, #story-banner:not(.hidden) .sb-ok').first();
  if (await banner.count()) { await banner.click({ timeout: 5000 }).catch(() => {}); await W(800); }
  await page.evaluate(() => { Game.switchScene('city'); }); await W(1200);
  await page.evaluate(() => { Game.switchScene('zones'); }); await W(1500); await shot('day2_sea_chart');
  await page.evaluate(() => { Game.switchScene('home'); UIManager.openPanel('codex'); }); await W(1500); await shot('codex_home');
  await page.evaluate(() => { const id = Object.keys(Game.state.collection)[0]; if (id) UIManager._codexDetail(Number(id)); }); await W(1500); await shot('codex_species');
  await page.evaluate(() => { UIManager.closePanel?.(); if (typeof V3HAch !== 'undefined') UIManager.openPanel('ach'); }); await W(1200); await shot('achievements');
  await page.evaluate(() => UIManager.closePanel?.()); await W(400);
  console.log('\nfirst catch at', firstCatch.sec, 's real,', firstCatch.min - 360, 'game minutes after 06:00');
  console.log('missed guide taps (tapped the ring, nothing happened):', misses.join(', ') || 'none');
  console.log('page errors:', errors.length ? errors.join('\n') : 'none');
  fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify({ log, firstCatch, misses, errors }, null, 1));
  await browser.close();
})();
