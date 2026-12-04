#!/usr/bin/env node
/*
 * AquaWorld smoke test + screenshot tour.
 * Usage: node tools/smoke.js [outDir] [--phone-only|--desktop-only]
 *   - Loads index.html via file://, starts a new game, visits every scene and panel.
 *   - Fails (exit 1) on any page error or console error (missing optional assets/ images are ignored).
 *   - Writes screenshots to outDir (default: ./.smoke) as <viewport>_<step>.png
 * Requires Playwright (preinstalled in the dev container: require('playwright')).
 */
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const outDir = path.resolve(args.find(a => !a.startsWith('--')) || path.join(ROOT, '.smoke'));
const only = args.includes('--phone-only') ? 'phone' : args.includes('--desktop-only') ? 'desktop' : null;
fs.mkdirSync(outDir, { recursive: true });

const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { ...devices['iPhone 13'] },
};

const SCENES = ['tank', 'city', 'zones', 'shop', 'aqua', 'bounty', 'lab', 'breed', 'fishing', 'dive'];
const PANELS = ['basket', 'breed', 'codex', 'library', 'settings', 'save'];

async function tour(name) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(VIEWPORTS[name]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (t.includes('ERR_FILE_NOT_FOUND')) return; // optional image assets
    errors.push(`console: ${t}`);
  });
  const shot = async step => page.screenshot({ path: path.join(outDir, `${name}_${step}.png`) });

  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(800);
  await shot('00_title');
  await page.evaluate(() => Game.newGame());
  await page.waitForTimeout(1500);

  let i = 1;
  for (const s of SCENES) {
    await page.evaluate(s => Game.switchScene(s), s);
    await page.waitForTimeout(s === 'fishing' || s === 'dive' ? 2000 : 1000);
    await shot(`${String(i++).padStart(2, '0')}_scene_${s}`);
  }
  await page.evaluate(() => Game.switchScene('tank'));
  for (const p of PANELS) {
    await page.evaluate(p => UIManager.openPanel(p), p);
    await page.waitForTimeout(600);
    await shot(`${String(i++).padStart(2, '0')}_panel_${p}`);
    await page.evaluate(() => UIManager.closePanel());
  }
  // Save → load round trip must not throw.
  await page.evaluate(() => { SaveSystem.save(1, 'smoke', Game.state); Game.loadSave(1); });
  await page.waitForTimeout(1500);
  await shot(`${String(i++).padStart(2, '0')}_after_load`);

  await browser.close();
  return errors;
}

(async () => {
  let failed = false;
  for (const name of Object.keys(VIEWPORTS)) {
    if (only && only !== name) continue;
    const errs = await tour(name);
    const uniq = [...new Set(errs)];
    console.log(`[${name}] ${uniq.length ? uniq.length + ' error(s)' : 'OK'}`);
    uniq.forEach(e => console.log('   ' + e));
    if (uniq.length) failed = true;
  }
  console.log(`screenshots: ${outDir}`);
  process.exit(failed ? 1 : 0);
})();
