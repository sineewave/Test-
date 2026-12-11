// One-phone-screen screenshots (390×844 @2x → 780×1688) of every round-3 card.
// Usage: node tools/cat_proto3/shoot.js [outDir] [only e.g. 4A_2]
const { chromium } = require('playwright');
const path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, 'index.html');
const OUT = (process.argv[2] || path.resolve(__dirname, '../../.smoke/cat_proto3')) + '/';
const ONLY = process.argv[3] || '';
require('fs').mkdirSync(OUT, { recursive: true });
const CARDS = [['hero', '1_hero'], ['expr', '2_expr'], ['act', '3_actions'], ['wear', '4_outfits'], ['game', '5_ingame']];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const jobs = [];
  for (const v of ['4A', '4B', '4C']) for (const [c, n] of CARDS) jobs.push([`?v=${v}&card=${c}`, `${v}_${n}.png`]);
  jobs.push(['?v=cmp', 'compare.png']);
  [['turn', '1_turnaround'], ['layers', '2_layers'], ['poses', '3_poses'], ['coats', '4_coats'], ['outfits', '5_outfits']].forEach(([c, n]) => jobs.push([`?v=body&card=${c}`, `4B_body_${n}.png`]));
  for (const [q, file] of jobs) {
    if (ONLY && !file.startsWith(ONLY)) continue;
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', file, e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', file, m.text()); });
    await p.goto(PAGE + q + '&shot=1&t=1.3', { waitUntil: 'load' });
    await p.waitForFunction(() => window.__ready && window.__ready(), null, { timeout: 15000 }).catch(() => console.log('timeout', file));
    await p.waitForTimeout(150);
    const errs = await p.evaluate(() => window.__errors());
    if (errs.length) console.log('DRAW ERR', file, errs[0]);
    const over = await p.evaluate(() => document.querySelector('.card').scrollHeight);
    if (over > 844) console.log('OVERFLOW', file, over);
    await p.screenshot({ path: OUT + file });
    await p.close();
  }
  await b.close();
  console.log('done');
})();
