// Automated dive playtest with real input. Usage: node playtest.js
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..');
const OUT = require('path').resolve(__dirname, '../../../.smoke/playtests/dive') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForTimeout(400);
  await p.evaluate(() => {
    Game.newGame(1); Story.skip?.(); UIManager.p5CloseModal?.(true);
    const gs = Game.state; gs.story.ch4 = { stage: 'done' }; // chapter 4 is tested separately
  });
  await p.waitForTimeout(1200);
  await p.evaluate(() => UIManager.p5CloseModal?.(true));
}
async function realClickSel(p, sel, touch) {
  const box = await p.locator(sel).first().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await p.evaluate(({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
const S = p => p.evaluate(() => { const d = Game.dive, gs = Game.state; return { scene: Game.scene, y: d && d.cat.y, x: d && d.cat.x, o2: d && d.o2, bag: d && d.bag.length, basket: gs.basket.length, st: gs.stamina, clock: gs.clock.minute, charged: d && d.charged, photos: d && d.stats.photos, coins: gs.coins, frags: (gs.story.dive || {}).frags || [] }; });

async function desktop(b) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  // the basic set is free after chapter 1: no gear in the inventory yet
  await p.evaluate(() => { Game.state.unlockedZones = ['river', 'coastal', 'ocean']; Game.switchScene('zones'); });
  await p.waitForTimeout(800);
  const st0 = await p.evaluate(() => ({ st: Game.state.stamina, clock: Game.state.clock.minute }));
  const hit = await realClickSel(p, '.zc-dive-btn[data-zone="coastal"]');
  ok(hit, 'dive pill is the top element under the pointer');
  await p.waitForTimeout(3600);
  let s = await S(p);
  ok(s.scene === 'dive', `real click on 潜水 sails into the dive scene (scene=${s.scene})`);
  ok(await p.evaluate(() => Game.state.inventory.dive_basic === 1), 'captain gave the basic dive set');
  ok(await p.evaluate(() => Game._onTrip), 'diving counts as a boat trip');
  await p.screenshot({ path: OUT + 'd_01_entry.png' });
  // swim down with the keyboard
  await p.keyboard.down('ArrowDown'); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(1600); await p.keyboard.up('ArrowRight'); await p.waitForTimeout(600); await p.keyboard.up('ArrowDown');
  s = await S(p);
  ok(s.y > 120 && s.charged, `keyboard swim: dove to y=${Math.round(s.y)} (dive charged=${s.charged})`);
  ok(st0.st - s.st === 15, `stamina -15 for the dive (${st0.st} → ${s.st})`);
  ok(s.clock - st0.clock >= 30 + 45, `time: boat 30 + dive 45 min (${s.clock - st0.clock} min passed)`);
  // net 2 fish: place them in front, then a REAL click on the 网 button, twice
  for (let k = 0; k < 2; k++) {
    await p.evaluate(() => { const d = Game.dive; d.cat.facing = 1; d.cat.pitch = 0; d.cat.vx = 0; d.cat.vy = 0; const o = d.fish.find(o => !o.f.def.stackable) || d.fish[0]; o.x = d.cat.x + 50; o.y = d.cat.y; o.flee = 0; o.sp = 0; o.vx = 0.01; });
    const h = await realClickSel(p, '.dv-btn-net');
    ok(h, `net button is the top element under the pointer (#${k + 1})`);
    await p.waitForTimeout(650);
  }
  s = await S(p);
  ok(s.bag === 2, `netted 2 fish (bag=${s.bag})`);
  await p.screenshot({ path: OUT + 'd_02_net.png' });
  // photograph a big creature with the camera (K key)
  const ph0 = await p.evaluate(() => { const d = Game.dive, b = d.big[0]; b.x = d.cat.x + 240; b.y = d.cat.y; b.by = b.y; b.sp = 0; d.cat.facing = 1; return { type: b.f.type, had: !!Game.state.collection[b.f.type], score: Game.state.score }; });
  await p.keyboard.press('KeyK');
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(300); if (await p.evaluate(t => (Game.state.story.dive.photos[t] || 0) > 0, ph0.type)) break; }
  s = await S(p);
  const ph1 = await p.evaluate(t => ({ has: !!Game.state.collection[t], score: Game.state.score, photos: Game.state.story.dive.photos[t] || 0 }), ph0.type);
  ok(s.photos >= 1 && ph1.photos >= 1, `photo taken (${s.photos})`);
  ok(ph1.has, `codex sighting registered for species ${ph0.type} (before=${ph0.had})`);
  ok(ph1.score > ph0.score, `exploration score ${ph0.score} → ${ph1.score}`);
  await p.screenshot({ path: OUT + 'd_03_photo.png' });
  await p.keyboard.press('KeyK');
  // jellyfish sting
  const o2a = await p.evaluate(() => { const d = Game.dive, j = d.jellies[0]; j.x = d.cat.x; j.by = d.cat.y - 10; j.y = j.by; d.cat.inv = 0; return d.o2; });
  await p.waitForTimeout(300);
  const o2b = await p.evaluate(() => Game.dive.o2);
  ok(o2a - o2b >= 8, `jellyfish sting costs oxygen (${o2a.toFixed(1)} → ${o2b.toFixed(1)})`);
  // chest with grandpa's diary (tin box)
  const c0 = await S(p);
  await p.evaluate(() => { const d = Game.dive, c = d.world.chests.find(c => c.kind === 'tin'); d.cat.x = c.x; d.cat.y = c.y - 24; d.cat.vx = d.cat.vy = 0; });
  await p.waitForTimeout(1600);
  s = await S(p);
  ok(s.frags.includes('d2'), `diary fragment found (${s.frags})`);
  ok(s.coins > c0.coins, `chest gave coins (${c0.coins} → ${s.coins})`);
  const modal = await p.evaluate(() => !!document.querySelector('#p5-modal:not(.hidden) .dv-frag'));
  ok(modal, 'diary fragment card is shown');
  await p.screenshot({ path: OUT + 'd_04_fragment.png' });
  await realClickSel(p, '#p5-modal .lt-close');
  await p.waitForTimeout(400);
  // surface: swim up with the keyboard
  await p.evaluate(() => { const d = Game.dive; d.cat.y = 160; d.cat.x = Math.max(d.cat.x, 500); });
  const bk0 = await S(p);
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(1500); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(300);
  s = await S(p);
  ok(!s.charged && s.y < 40, `surfaced (y=${Math.round(s.y)})`);
  ok(s.basket === bk0.basket + 2 && s.bag === 0, `net emptied into the basket (${bk0.basket} → ${s.basket})`);
  const td = await p.evaluate(() => Game.state.today.catches.length);
  ok(td >= 2, `day stats recorded the catches (${td})`);
  await p.screenshot({ path: OUT + 'd_05_surface.png' });
  // blackout: dive again, run out of oxygen
  const b0 = await S(p);
  await p.evaluate(() => { const d = Game.dive; d.cat.y = 200; });
  await p.waitForTimeout(200);
  await p.evaluate(() => { const d = Game.dive; const o = d.fish[0]; o.x = d.cat.x + 40; o.y = d.cat.y; o.flee = 0; d.cat.facing = 1; d.cat.pitch = 0; d.useNet(); });
  await p.waitForTimeout(500);
  const coinsB = (await S(p)).coins, fragsB = (await S(p)).frags.length;
  await p.evaluate(() => { Game.dive.o2 = 0.3; });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + 'd_06_blackout.png' });
  for (let i = 0; i < 24; i++) { const bl = await p.evaluate(() => ({ black: Game.dive.black, y: Game.dive.cat.y })); if (!bl.black && bl.y < 40) break; await p.waitForTimeout(500); }
  await p.waitForTimeout(300);
  s = await S(p);
  ok(s.y < 40 && !s.charged && s.o2 > 50, `blackout: back at the surface with full oxygen (y=${Math.round(s.y)})`);
  ok(b0.st - s.st === 25, `blackout: dive 15 + 10 extra stamina (${b0.st} → ${s.st})`);
  ok(s.bag === 0 && s.basket === b0.basket, 'blackout: net catches lost, basket untouched');
  ok(s.coins === coinsB && s.frags.length === fragsB, 'blackout: coins and diary pages kept');
  // leave to the boat (real click)
  await realClickSel(p, '.dv-surface [data-a="boat"]');
  await p.waitForTimeout(600);
  ok(await p.evaluate(() => Game.scene === 'fishing' && Game._onTrip), 'back to the boat to fish, trip continues');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await ctx.close();
}

async function phone(b) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  await p.evaluate(() => { Game.state.inventory.dive_basic = 1; Game.state.unlockedZones = ['river', 'coastal', 'tropical']; Game.switchScene('zones'); });
  await p.waitForTimeout(800);
  const hit = await realClickSel(p, '.zc-dive-btn[data-zone="tropical"]', true);
  ok(hit, 'phone: dive pill under the finger');
  await p.waitForTimeout(3600);
  // chapter 4 intro may pop (3 zones): put it away
  await p.evaluate(() => UIManager.p5CloseModal?.());
  ok(await p.evaluate(() => Game.scene === 'dive'), 'phone: tap on 潜水 enters the dive');
  const vp = p.viewportSize(), cv = await p.locator('#game-canvas').boundingBox();
  const cdp = await ctx.newCDPSession(p);
  const y0 = (await S(p)).y;
  const ox = cv.x + 80, oy = cv.y + cv.height - 110;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ox, y: oy, id: 1 }] });
  for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ox + i * 5, y: oy + i * 9, id: 1 }] }); await p.waitForTimeout(30); }
  await p.waitForTimeout(1800);
  const joy = await p.evaluate(() => !!Game.dive.joy);
  await p.screenshot({ path: OUT + 'p_01_joystick.png' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(200);
  const s = await S(p);
  ok(joy, 'phone: joystick engaged by touch');
  ok(s.y > y0 + 100 && s.charged, `phone: joystick swims down (${Math.round(y0)} → ${Math.round(s.y)})`);
  ok(await p.evaluate(() => !Game.dive.joy), 'phone: joystick released on touchend');
  // net button by tap
  await p.evaluate(() => { const d = Game.dive; d.cat.facing = 1; d.cat.pitch = 0; d.cat.vx = d.cat.vy = 0; const o = d.fish[0]; o.x = d.cat.x + 50; o.y = d.cat.y; o.flee = 0; o.sp = 0; });
  const h = await realClickSel(p, '.dv-btn-net', true);
  await p.waitForTimeout(600);
  ok(h && (await S(p)).bag === 1, 'phone: tapping 网 nets a fish');
  // camera button by tap
  await realClickSel(p, '.dv-btn-cam', true);
  ok(await p.evaluate(() => Game.dive.photo.on), 'phone: tapping 拍照 opens the viewfinder');
  await p.screenshot({ path: OUT + 'p_02_camera.png' });
  ok(!errs.length, 'phone: no page errors ' + errs.join(' | '));
  await ctx.close();
}

async function chapter4(b) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForTimeout(400);
  await p.evaluate(() => { Game.newGame(1); Story.skip?.(); UIManager.p5CloseModal?.(true); });
  await p.waitForTimeout(1200);
  await p.evaluate(() => { UIManager.p5CloseModal?.(true); Game.state.unlockedZones = ['river', 'coastal', 'mangrove']; Game.state.story.ch3 = Object.assign(Game.state.story.ch3 || {}, { stage: 'done' }); Game.switchScene('zones'); });
  await p.waitForTimeout(1400);
  const intro = await p.evaluate(() => ({ stage: Chapter4.stage(), modal: !!document.querySelector('#p5-modal:not(.hidden) .ch4-intro'), gear: Game.state.inventory.dive_basic }));
  ok(intro.stage === 'invited' && intro.modal && intro.gear === 1, `chapter 4 starts once the boat is repaired (ch3): captain intro + gear (${JSON.stringify(intro)})`);
  await p.screenshot({ path: OUT + 'c4_01_intro.png' });
  await realClickSel(p, '#p5-modal .lt-close');
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + 'c4_02_guide.png' });
  ok(await p.evaluate(() => !document.getElementById('story-bubble').classList.contains('hidden')), 'chapter 4 guide bubble points at 潜水');
  await realClickSel(p, '.zc-dive-btn[data-zone="river"]');
  await p.waitForTimeout(3600);
  await p.evaluate(() => { const d = Game.dive, c = d.world.chests.find(c => c.kind === 'tin'); d.cat.y = 100; d._tryCharge(); d.cat.x = c.x; d.cat.y = c.y - 24; });
  await p.waitForTimeout(1800);
  await realClickSel(p, '#p5-modal .lt-close');
  await p.waitForTimeout(900);
  const done = await p.evaluate(() => ({ stage: Chapter4.stage(), banner: !!document.querySelector('#story-banner.show') }));
  ok(done.stage === 'done' && done.banner, `first diary page completes chapter 4 with a banner (${JSON.stringify(done)})`);
  await p.screenshot({ path: OUT + 'c4_03_banner.png' });
  await p.evaluate(() => { document.querySelector('#story-banner .sb-ok')?.click(); UIManager.openLetters({ tab: 'diary' }); });
  await p.waitForTimeout(600);
  const diary = await p.evaluate(() => document.querySelector('.lt-diary').innerText);
  ok(diary.includes('第一次潜水') && diary.includes('深处'), 'diary tab lists the found page and the hidden ones');
  await p.screenshot({ path: OUT + 'c4_04_diary.png' });
  ok(!errs.length, 'chapter 4: no page errors ' + errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await desktop(b);
  await phone(b);
  await chapter4(b);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
