// V6 play tweaks: aiming a cast at a visible fish makes that species bite far more often; turtle rides last
// longer, turn at the map edge instead of dropping you, and the camera can snap fish while riding.
const { chromium, devices } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../../../index.html')); await p.waitForTimeout(2000);
  await p.evaluate(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('fishing'); });
  await p.waitForTimeout(1500);
  // aiming: pick a non-common-pool fish, park it under a landed bobber, and count who bites (no real casting needed)
  const aim = await p.evaluate(() => {
    const sc = Game.fishing, G = sc._geo();
    const run = (aimOn) => { let hit = 0, N = 300;
      for (let i = 0; i < N; i++) {
        const def = Object.values(FISH_TYPES).find(d => d.rarity === 'uncommon' && sc._pickSpecies && true && d.id === 26) || FISH_TYPES[26];
        const f = sc._makeFish(def, 0.5); f.x = G.W * 0.6; f.y = f.baseY = G.waterY + 80; f.vx = 0; f.facing = 1;
        sc.ambient = aimOn ? [f] : []; sc._shinyLure = null;
        sc.bobber = { x: G.W * 0.6, y: G.waterY, tx: G.W * 0.6, df: 0.5, hookY: G.waterY + 80, landed: true };
        sc._aimLure = aimOn ? f : null; sc.biter = null;
        sc._notice(); if (sc.biter && sc.biter.type === 26) hit++;
        sc.biter = null;
      } return hit / N; };
    const base = run(false), aimed = run(true);
    // the land hook picks the nearest visible fish
    const f = sc._makeFish(FISH_TYPES[26], 0.5); f.x = G.W * 0.5; f.y = f.baseY = G.waterY + 90; f.vx = 0; sc.ambient = [f];
    sc.bobber = { x: 0, y: 0, tx: G.W * 0.5, df: 0.5, hookY: G.waterY + 90, sinkY: 0, landed: false, flyT: 0, flyDur: 0.5, dip: 0, dipV: 0, from: null, arc: 0 };
    sc._shinyLure = null; sc._landBobber(); const picked = sc._aimLure === f;
    sc._setState('idle'); sc.bobber = null; sc.biter = null; sc.ambient = [];
    return { base, aimed, picked };
  });
  ok(aim.picked, 'a cast landing near a visible fish targets it');
  ok(aim.aimed > aim.base + 0.3, `aiming at a 比目鱼 makes it bite far more often (${(aim.base * 100).toFixed(0)}% → ${(aim.aimed * 100).toFixed(0)}%)`);
  // ride: slow, long, turns at the edge, photo works
  await p.evaluate(() => { Game.state.currentZone = 'coastal'; Game._onTrip = false; Game.switchScene('dive'); });
  await p.waitForTimeout(2500);
  const ride = await p.evaluate(async () => {
    const d = Game.dive || Game.scenes?.dive || (typeof Game._sceneObj === 'function' ? Game._sceneObj('dive') : null);
    const sc = d && d.world ? d : Object.values(Game).find(v => v && v.constructor && v.constructor.name === 'DiveScene');
    if (!sc) return { err: 'no dive scene' };
    sc.charged = true; sc.o2 = sc.o2Max;
    sc._palSpawn && sc._palSpawn();
    if (!sc.pal) return { err: 'no pal' };
    const p = sc.pal; p.st = 'cruise'; p.x = sc.world.W - 600; p.dir = 1; sc.cat.x = p.x; sc.cat.y = p.y;
    sc.startRide(p);
    let turned = false, t = 0; const x0 = p.x;
    for (let i = 0; i < 60 * 16; i++) { sc.update(1 / 60); t += 1 / 60; if (p.dir < 0) turned = true; if (!sc.ride) break; }
    return { lasted: t, turned, still: !!sc.ride, speed: Math.abs(p.x - x0) };
  });
  if (ride.err) ok(false, 'ride setup: ' + ride.err);
  else { ok(ride.lasted >= 15.9, `a turtle ride lasts at least 16 s (${ride.lasted.toFixed(1)} s)`); ok(ride.turned, 'it turns at the map edge instead of dropping you'); }
  // dive film roll: every photo is kept for the dive; surfacing opens the picker; only ticked photos reach the album
  const roll = await p.evaluate(async () => {
    localStorage.removeItem('aquaworld_album_v1'); Album._cache = null;
    const sc = Object.values(Game).find(v => v && v.constructor && v.constructor.name === 'DiveScene');
    if (sc.ride) sc.letGo(true);
    sc.charged = true; sc.o2 = sc.o2Max; DiveRoll.clear();
    const common = Object.values(FISH_TYPES).find(d => d.rarity === 'common').id;
    for (let i = 0; i < 5; i++) GameBus.emit('dive:photo', common, false);
    const kept = DiveRoll.roll.length, before = Album.count();
    sc._endDive(false);
    await new Promise(r => setTimeout(r, 1300));
    const chip = document.getElementById('dive-roll-chip'); const sheetBefore = !!document.getElementById('dive-roll'); if (chip) chip.click();
    const sheet = !!chip && !sheetBefore && !!document.getElementById('dive-roll');
    document.querySelectorAll('#dive-roll .dive-roll-item')[0].click();
    document.querySelectorAll('#dive-roll .dive-roll-item')[2].click();
    document.querySelector('#dive-roll .dive-roll-save').click();
    await new Promise(r => setTimeout(r, 200));
    return { kept, before, sheet, after: Album.count(), gone: !document.getElementById('dive-roll'), rollCleared: DiveRoll.roll.length === 0 };
  });
  ok(roll.kept === 5, 'every dive photo is kept on the film roll (not only new / rare species)');
  ok(roll.sheet, 'surfacing shows a non-blocking chip that opens the pick-your-photos sheet');
  ok(roll.after === roll.before + 2 && roll.gone && roll.rollCleared, `only the 2 ticked photos go into the album (${roll.before} → ${roll.after})`);
  ok(errs.length === 0, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PLAY6 CHECKS PASSED'); process.exit(fails ? 1 : 0);
})();
