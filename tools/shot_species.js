// AquaWorld — screenshot proto/species_v3.html (species showcase).
// Usage: node tools/shot_species.js out.png [query] [width=1200]
//   e.g. node tools/shot_species.js /tmp/all.png "ids=1-60&cols=6&t=1.3"
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.SHOT_ROOT || path.resolve(__dirname, '..');
(async () => {
  const [out = 'species.png', query = 'ids=1-60&cols=6&t=1.3', width = '1200'] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: Number(width), height: 600 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.join(ROOT, 'proto/species_v3.html') + '?' + query);
  await page.waitForFunction(() => (window.__frames || 0) > 0, null, { timeout: 15000 });
  await page.waitForTimeout(query.includes('t=') ? 100 : 600);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
  else console.log('ok', out);
})();
