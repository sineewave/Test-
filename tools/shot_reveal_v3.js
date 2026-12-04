// Screenshot the fishing reveal card (and a mid-fight frame) for V3 species on a phone.
// Usage: node tools/shot_reveal_v3.js outDir [species=51] [zone=ocean]
'use strict';
const L = require('./playtests/fishing/lib');
(async () => {
  const [out = '.smoke', sp = '51', zone = 'ocean'] = process.argv.slice(2);
  const { browser, page, errors } = await L.open('phone');
  await L.setup(page, { zone, tod: 'noon', weather: 'sunny', species: Number(sp) });
  await page.evaluate(s => { Game.fishing.debugSpecies = s; Game.state.stamina = 100; }, Number(sp));
  if (!(await L.cast(page, 0.9))) throw new Error('cast failed');
  const h = await L.hookAt(page, 0.1);
  if (h !== 'fight') throw new Error('hook: ' + h);
  let shot = false;
  const res = await L.fight(page, 0.7, async () => {
    if (!shot) {
      const t = await page.evaluate(() => Game.fishing.fight && Game.fishing.fight.t);
      if (t > 1.6) { shot = true; await page.screenshot({ path: `${out}/fight_${sp}_phone.png` }); }
    }
  });
  await L.waitState(page, ['reveal'], 6000);
  await page.waitForTimeout(900);
  const info = await page.evaluate(() => { const f = Game.fishing.hooked; return { name: f.def.name, cm: f.lengthCm, kg: f.weightKg }; });
  await page.screenshot({ path: `${out}/reveal_${sp}_phone.png` });
  console.log('fight result', res, info, errors.length ? 'ERRORS ' + errors.join(' | ') : 'no errors');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
