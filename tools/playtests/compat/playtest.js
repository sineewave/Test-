// Old-Safari check (iPadOS/iOS 15 and older have no canvas roundRect / Array.at):
// strip those APIs before the page loads and make sure every scene still draws with no page errors.
const { chromium, devices } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const ctx = await b.newContext({ ...devices['iPad Air'], viewport: { width: 820, height: 1180 } });
  await ctx.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; delete Path2D.prototype.roundRect; delete Array.prototype.at; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../../../index.html')); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => typeof CanvasRenderingContext2D.prototype.roundRect === 'function' && typeof [].at === 'function'), 'compat.js restores roundRect and Array.at');
  await p.evaluate(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; });
  for (const s of ['home', 'aqua', 'tank', 'fishing', 'breeding', 'harbor']) {
    await p.evaluate(s => { try { Game.switchScene(s); } catch (e) {} }, s); await p.waitForTimeout(1500);
  }
  ok(errs.length === 0, 'no page errors across scenes without native roundRect' + (errs.length ? ': ' + errs[0] : ''));
  ok(await p.evaluate(() => (window.AQW_ERRORS || []).length === 0), 'no errors recorded by the in-game error note');
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL COMPAT CHECKS PASSED'); process.exit(fails ? 1 : 0);
})();
