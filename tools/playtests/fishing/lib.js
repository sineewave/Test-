const path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..');
const OUT = require('path').resolve(__dirname, '../../../.smoke/playtests/fishing') + '/';
require('fs').mkdirSync(OUT, { recursive: true });

async function open(kind = 'desktop', scale) {
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
  if (scale) opts.deviceScaleFactor = scale;
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(() => Game.newGame());
  await page.waitForTimeout(800);
  return { browser, page, errors, kind };
}
async function setup(page, { zone = 'river', tod = 'noon', weather = 'sunny', species = null } = {}) {
  await page.evaluate(({ zone, tod, weather, species }) => {
    window.getCurrentTimeOfDay = () => tod; window.getCurrentWeather = () => weather;
    Game.state.unlockedZones = FISHING_ZONES.map(z => z.id); Game.state.currentZone = zone;
    if (Game.scene !== 'fishing') Game.switchScene('fishing');
    Game.fishing.debugSpecies = species;
    if (window.V7Fish) { V7Fish.hotspotsOn = false; Game.fishing._v7hot = null; } // V7-B: no shoal doubles in these basket counts (fish7 tests them)
    Game.state.stamina = 100;
  }, { zone, tod, weather, species });
  await page.waitForTimeout(400);
}
const st = page => page.evaluate(() => Game.fishing.state);
async function canvasPoint(page) {
  return page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.75 }; });
}
async function waitState(page, states, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const s = await st(page); if (states.includes(s)) return s; await page.waitForTimeout(15); }
  return null;
}
async function cast(page, power = 0.8) {
  const p = await canvasPoint(page);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) { const pw = await page.evaluate(() => Game.fishing.power); if (pw >= power - 0.03) break; await page.waitForTimeout(8); }
  await page.mouse.up();
  return waitState(page, ['wait']);
}
/** Fight with the bang-bang controller: hold while tension < thr. Returns result state. */
async function fight(page, thr = 0.7, onFrame) {
  let down = true; // the hook press is still held
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    const s = await page.evaluate(() => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0 }));
    if (s.st !== 'fight') { if (down) await page.mouse.up(); return s.st; }
    if (onFrame) await onFrame(s);
    const want = s.T < thr;
    if (want && !down) { await page.mouse.down(); down = true; }
    else if (!want && down) { await page.mouse.up(); down = false; }
    await page.waitForTimeout(10);
  }
  if (down) await page.mouse.up();
  return 'timeout';
}
async function hookAt(page, frac = 0.1) {
  const s = await waitState(page, ['bite'], 40000);
  if (!s) return null;
  if (frac > 0) { const w = await page.evaluate(() => Game.fishing._window); await page.waitForTimeout(w * frac * 1000); }
  await page.mouse.down();
  return waitState(page, ['fight', 'wait'], 3000);
}
module.exports = { open, setup, st, cast, fight, hookAt, waitState, OUT, ROOT };
