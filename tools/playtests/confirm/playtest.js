// V6 big-decision confirms: 全部放生 / 全部卖出 / precious fish / delete save / overwrite save all ask first,
// and nothing happens until the confirm button is tapped (cancel, backdrop and Esc leave everything as it was).
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/531227886065/scratchpad/v6c';
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../../../index.html')); await p.waitForTimeout(2000);
  const shot = n => p.screenshot({ path: `${OUT}/${n}.png` }).catch(() => {});
  require('fs').mkdirSync(OUT, { recursive: true });
  await p.evaluate(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false;
    for (const t of [1, 2, 4, 6]) { const f = new Fish(t, 'basket'); f.age = 99999; Game.state.basket.push(f); }
    Game.state.basket[0].nick = '小橘'; UIManager.openPanel('basket'); });
  await p.waitForTimeout(600);
  const n0 = await p.evaluate(() => Game.state.basket.length);
  // 全部放生: dialog, cancel keeps fish
  await p.evaluate(() => UIManager.bulkAct('release'));
  await p.waitForSelector('#aqw-confirm'); await shot('release_all_phone');
  ok(/全部放生/.test(await p.textContent('#aqw-confirm')) && /小橘/.test(await p.textContent('#aqw-confirm')), 'release-all asks first and names the precious fish');
  await p.click('#aqw-confirm .aqw-confirm-no');
  ok(await p.evaluate(() => Game.state.basket.length) === n0 && !(await p.$('#aqw-confirm')), 'cancel keeps every fish');
  // Esc and backdrop also cancel
  await p.evaluate(() => UIManager.bulkAct('release')); await p.keyboard.press('Escape');
  await p.evaluate(() => UIManager.bulkAct('release')); await p.mouse.click(8, 8);
  ok(await p.evaluate(() => Game.state.basket.length) === n0, 'Esc and backdrop tap cancel too');
  // single precious fish release asks; ordinary fish (not precious) does not
  const nickId = await p.evaluate(() => Game.state.basket[0].id);
  await p.evaluate(id => UIManager.fishAct('release', id), nickId);
  ok(!!(await p.$('#aqw-confirm')) && /小橘/.test(await p.textContent('#aqw-confirm')), 'releasing a named fish asks first'); await shot('release_named_phone');
  await p.click('#aqw-confirm .aqw-confirm-yes');
  ok(await p.evaluate(id => !Game.state.basket.some(f => f.id === id), nickId), 'confirming releases it');
  // sell all with confirm
  const c0 = await p.evaluate(() => Game.state.coins);
  await p.evaluate(() => UIManager.bulkAct('sell')); await shot('sell_all_phone');
  await p.click('#aqw-confirm .aqw-confirm-yes');
  ok(await p.evaluate(() => Game.state.basket.length) === 0 && await p.evaluate(() => Game.state.coins) > c0, 'sell-all sells only after confirming');
  // save panel: overwrite and delete ask
  await p.evaluate(() => { Game.save(2); Game.save(1); UIManager.closePanel(); UIManager.openPanel('save'); }); // playing slot 1, slot 2 holds an older save await p.waitForTimeout(400);
  await p.evaluate(() => UIManager.saveSlotAct('save', 2));
  ok(/覆盖档位 2/.test(await p.textContent('#aqw-confirm')), 'saving over another filled slot asks first');
  await p.click('#aqw-confirm .aqw-confirm-no');
  await p.evaluate(() => UIManager.saveSlotAct('del', 2)); await shot('delete_save_phone');
  ok(/删除档位 2/.test(await p.textContent('#aqw-confirm')), 'deleting a save asks first');
  await p.click('#aqw-confirm .aqw-confirm-no');
  ok(await p.evaluate(() => !!SaveSystem.load(2)), 'cancelled delete keeps the slot');
  await p.evaluate(() => UIManager.saveSlotAct('del', 2)); await p.click('#aqw-confirm .aqw-confirm-yes');
  ok(await p.evaluate(() => !SaveSystem.load(2)), 'confirmed delete removes the slot');
  ok(errs.length === 0, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL CONFIRM CHECKS PASSED'); process.exit(fails ? 1 : 0);
})();
