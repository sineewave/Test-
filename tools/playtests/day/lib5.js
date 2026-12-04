const path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..');
const OUT = require('path').resolve(__dirname, '../../../.smoke/playtests/day') + '/';
require('fs').mkdirSync(OUT, { recursive: true });

async function open(kind = 'desktop', { fresh = true } = {}) {
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join('\n')));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(400);
  if (fresh) await page.evaluate(() => localStorage.clear());
  return { browser, page, errors, kind, shot: name => page.screenshot({ path: path.join(OUT, `${kind}_${name}.png`) }) };
}
const st = page => page.evaluate(() => Game.fishing.state);
async function waitFor(page, fn, arg, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (await page.evaluate(fn, arg)) return true; await page.waitForTimeout(30); }
  return false;
}
async function waitState(page, states, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const s = await st(page); if (states.includes(s)) return s; await page.waitForTimeout(15); }
  return null;
}
async function canvasPoint(page) {
  return page.evaluate(() => { const r = Game.canvas.getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.75 }; });
}
async function cast(page, power = 0.7) {
  const p = await canvasPoint(page);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) { const pw = await page.evaluate(() => Game.fishing.power); if (pw >= power - 0.03) break; await page.waitForTimeout(8); }
  await page.mouse.up();
  return waitState(page, ['wait']);
}
async function hook(page) {
  const s = await waitState(page, ['bite'], 40000); if (!s) return null;
  await page.waitForTimeout(60); await page.mouse.down();
  return waitState(page, ['fight', 'wait'], 3000);
}
async function fight(page, thr = 0.7, onFrame) {
  let down = true; const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    const s = await page.evaluate(() => ({ st: Game.fishing.state, T: Game.fishing.fight ? Game.fishing.fight.T : 0 }));
    if (s.st !== 'fight') { if (down) await page.mouse.up(); return s.st; }
    if (onFrame && await onFrame(s)) { if (down) await page.mouse.up(); return 'stopped'; }
    const want = s.T < thr;
    if (want && !down) { await page.mouse.down(); down = true; } else if (!want && down) { await page.mouse.up(); down = false; }
    await page.waitForTimeout(10);
  }
  if (down) await page.mouse.up(); return 'timeout';
}
/** click the centre of a canvas-space rect */
async function clickCanvasRect(page, rect) {
  const p = await page.evaluate(r => { const c = Game.canvas.getBoundingClientRect(); return { x: c.left + r.x + r.w / 2, y: c.top + r.y + r.h / 2 }; }, rect);
  await page.mouse.click(p.x, p.y);
}
module.exports = { open, st, waitFor, waitState, cast, hook, fight, clickCanvasRect, OUT, ROOT };
