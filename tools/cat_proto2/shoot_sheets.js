// Screenshots for the round-2 B-group sheet (directions 4/5/6). Usage: node tools/cat_proto2/shoot_sheets.js [outDir]
const { chromium } = require('playwright');
const path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, 'b.html');
const OUT = (process.argv[2] || path.resolve(__dirname, '../../.smoke/cat_proto2')) + '/';
require('fs').mkdirSync(OUT, { recursive: true });
async function settle(p) {
  await p.waitForTimeout(800);
  const H = await p.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < H; y += 600) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(150); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(1200);
  const errs = await p.evaluate(() => window.__sheetErrors ? __sheetErrors() : []);
  if (errs.length) console.log('DRAW ERRORS', errs);
}
(async () => {
  const b = await chromium.launch();
  // one sheet per direction at phone width
  for (const d of [4, 5, 6]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(PAGE + `?only=${d}&t=1.3`, { waitUntil: 'domcontentloaded' }); await settle(p);
    await p.screenshot({ path: OUT + `b${d}_sheet_phone.png`, fullPage: true }); console.log('sheet', d);
    await ctx.close();
  }
  // desktop overview
  {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(PAGE + '?t=1.3', { waitUntil: 'domcontentloaded' }); await settle(p);
    await p.screenshot({ path: OUT + 'b4_b5_b6_desktop_overview.png', fullPage: true }); console.log('overview');
    await ctx.close();
  }
  // full-screen in-game composites (real game screenshot, original cat hidden, our cat at the game's position/size)
  for (const d of [4, 5, 6]) for (const dev of ['phone', 'desk']) for (const sc of ['home', 'fishing', 'dive']) {
    const vp = dev === 'phone' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(PAGE + `?comp=${d}&bg=${dev}_${sc}&t=${sc === 'home' ? 1.3 : 2.1}`, { waitUntil: 'load' }); await p.waitForTimeout(700);
    await p.screenshot({ path: OUT + `b${d}_ingame_${dev}_${sc}.png` });
    await ctx.close();
  }
  console.log('composites done');
  await b.close();
})();
