// Screenshots of the A-group sheet.  Usage: node tools/cat_proto2/shots.js <outDir> [a1,a2,a3] [--desktop] [--t 1.3]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const OUT = path.resolve(args[0] || '.');
const dirs = (args[1] && !args[1].startsWith('--') ? args[1] : 'a1,a2,a3').split(',');
const T = args.includes('--t') ? args[args.indexOf('--t') + 1] : '1.35';
const desk = args.includes('--desktop');
const phoneOnly = !args.includes('--no-phone');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.join(__dirname, 'a.html');
(async () => {
  const b = await chromium.launch();
  if (phoneOnly) for (const d of dirs) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('pageerror', d, e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', d, m.text()); });
    await p.goto(`${URL}?only=${d}&t=${T}`); await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
    await p.screenshot({ path: path.join(OUT, `${d}_sheet_phone.png`), fullPage: true });
    await ctx.close(); console.log('phone', d);
  }
  if (desk) {
    const ctx = await b.newContext({ viewport: { width: 1680, height: 1000 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('pageerror', e.message));
    await p.goto(`${URL}?t=${T}`); await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
    await p.screenshot({ path: path.join(OUT, `a1_a2_a3_desktop_overview.png`), fullPage: true });
    await ctx.close(); console.log('desktop');
  }
  await b.close();
})();
