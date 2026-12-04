// Shared helpers for the phase-7 Playwright checks.
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..');
const OUT = require('path').resolve(__dirname, '../../../.smoke/playtests/aquarium') + '/';
require('fs').mkdirSync(OUT, { recursive: true });

async function open(kind = 'desk', opts = {}) {
  const browser = await chromium.launch();
  const ctxOpts = kind === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + e.stack));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errors.push('console: ' + m.text()); if (opts.log && m.type() === 'log') console.log('[page]', m.text()); });
  await page.goto('file://' + ROOT + '/index.html');
  await page.waitForTimeout(500);
  return { browser, page, errors };
}
/** New game, tutorial skipped, modals closed, in the tank. */
async function start(page, scene = 'tank') {
  await page.evaluate(scene => {
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true);
    document.querySelectorAll('.notification').forEach(n => n.remove());
    Game.switchScene(scene);
  }, scene);
  await page.waitForTimeout(400);
}
/** Advance the game clock by n minutes (fires all clock events). */
async function advance(page, n) {
  await page.evaluate(n => { for (let i = 0; i < n; i++) Clock.advance(1); }, n);
}
async function shot(page, name) { await page.screenshot({ path: `${OUT}/${name}.png` }); }
async function clearToasts(page) { await page.evaluate(() => document.querySelectorAll('.notification').forEach(n => n.remove())); }
module.exports = { open, start, advance, shot, clearToasts, OUT, ROOT };
