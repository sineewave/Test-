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
  const diveCost = await p.evaluate(() => DIVE_COST.stamina); // V7-A: 15 → 5 (V7Day.cost('dive'))
  ok(st0.st - s.st === diveCost, `stamina -${diveCost} for the dive (${st0.st} → ${s.st})`);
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
  for (let i = 0; i < 24; i++) { await p.waitForTimeout(300); if (await p.evaluate(t => (Game.state.story.dive.photos[t] || 0) > 0, ph0.type)) break; if (i % 4 === 3) await p.evaluate(() => { const d = Game.dive, b = d.big[0]; b.x = d.cat.x + 240; b.y = b.by = d.cat.y; d.photo.last = {}; }); } // keep the subject in frame on slow machines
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
  let modal = false; for (let i = 0; i < 30 && !modal; i++) { modal = await p.evaluate(() => !!document.querySelector('#p5-modal:not(.hidden) .dv-frag')); if (!modal) await p.waitForTimeout(100); } // the card opens 650 ms after the chest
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
  const boCost = await p.evaluate(() => DIVE_COST.stamina + DIVE_COST.blackoutStamina); // V7-A: 5 + 5
  ok(b0.st - s.st === boCost, `blackout: the dive + extra stamina = ${boCost} (${b0.st} → ${s.st})`);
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
  const netDbg = await p.evaluate(() => { const d = Game.dive; return { bag: d.bag.length, near: d.fish.filter(o => Math.hypot(o.x - d.cat.x, o.y - d.cat.y) < 100).length, facing: d.cat.facing, scene: Game.scene }; });
  ok(h && netDbg.bag === 1, 'phone: tapping 网 nets a fish ' + JSON.stringify(netDbg));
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
  for (let i = 0; i < 40 && !(await p.evaluate(() => !!document.querySelector('#p5-modal:not(.hidden) .lt-close'))); i++) await p.waitForTimeout(100); // the card opens 650 ms after the chest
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

/* ---------- v3-D: 小雪在水下 — pet → follow, feed, ride start / stop, hide → predator ignores, photo pose, looks ---------- */
async function enterZone(p, zone) {
  await p.evaluate(z => { Story.say = () => {}; Game.switchScene('city'); }, zone);
  await p.waitForTimeout(300);
  await p.evaluate(z => { UIManager.p5CloseModal?.(true); const gs = Game.state; gs.unlockedZones = FISHING_ZONES.map(z => z.id); gs.currentZone = z; gs.inventory.dive_basic = 1; gs.stamina = 100; Game._diveNext = true; Game.switchScene('fishing'); }, zone);
  await p.waitForTimeout(900);
  await p.evaluate(() => { UIManager.p5CloseModal?.(true); const d = Game.dive; d.cat.y = 400; d._tryCharge(); d.o2Max = d.o2 = 300; d.pred.next = 1e9; for (const e of d.eels) e.cd = 1e9; for (const j of d.jellies) j.x = -9999; });
  await p.waitForTimeout(200);
}
const DIVE_SPEED_FAST = 280;
const toScreen = (p, wx, wy) => p.evaluate(([wx, wy]) => { const d = Game.dive, r = Game.canvas.getBoundingClientRect(); return { x: r.left + (wx - d.cam.x) * d.cam.z + d.W / 2, y: r.top + (wy - d.cam.y) * d.cam.z + d.H / 2 }; }, [wx, wy]);

async function interactions(b) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  ok(await p.evaluate(() => diveLook().outfit === 'snorkel' && diveLook().friends === 0), 'v3: default look is goggles + snorkel, no friends yet');
  // --- 摸摸鱼: a real click on a calm fish next to the cat → it becomes a friend and follows
  await enterZone(p, 'coastal');
  const fx = await p.evaluate(() => { const d = Game.dive, c = d.cat; c.x = 1500; c.y = 520; c.vx = c.vy = 0; d.cam.x = c.x; d.cam.y = c.y;
    const o = d.fish.find(o => !o.f.def.stackable) || d.fish[0]; o.x = c.x + 90; o.y = c.y; o.flee = 0; o.vx = 0.01; o.sp = 0; d._petId = o.f.id; return { x: o.x, y: o.y }; });
  await p.waitForTimeout(80);
  const fp = await p.evaluate(() => { const o = Game.dive.fish.find(o => o.f.id === Game.dive._petId); return { x: o.x, y: o.y }; });
  const sp = await toScreen(p, fp.x, fp.y);
  await p.mouse.click(sp.x, sp.y);
  await p.waitForTimeout(200);
  let r = await p.evaluate(() => { const d = Game.dive, o = d.fish.find(o => o.f.id === d._petId); return { friend: !!(o && o.friend), friends: diveLook().friends, act: d.cat.act && d.cat.act.k }; });
  ok(r.friend && r.friends === 1, `pet: a quick click on a calm fish makes a friend (${JSON.stringify(r)})`);
  ok(r.act === 'reach', `pet: the cat reaches out a paw (act=${r.act})`);
  await p.screenshot({ path: OUT + 'v3_01_pet.png' });
  await p.evaluate(() => { const o = Game.dive.fish.find(o => o.f.id === Game.dive._petId); o.sp = 40; });
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(1800); await p.keyboard.up('ArrowRight');
  // the friend may trail a moment behind a fast swim; give it up to ~3 s to catch up
  for (let i = 0; i < 6; i++) { await p.waitForTimeout(500); r = await p.evaluate(() => { const d = Game.dive, c = d.cat, o = d.fish.find(o => o.f.id === d._petId); return { moved: c.x - 1500, dist: Math.round(Math.hypot(o.x - c.x, o.y - c.y)) }; }); if (r.dist < 170) break; }
  ok(r.moved > 250 && r.dist < 170, `pet → follow: the friend keeps up while the cat swims ${Math.round(r.moved)} px (distance ${r.dist})`);
  await p.screenshot({ path: OUT + 'v3_02_follow.png' });
  const nb = await p.evaluate(() => { const d = Game.dive, c = d.cat, o = d.fish.find(o => o.f.id === d._petId); c.facing = 1; c.pitch = 0; o.x = c.x + 50; o.y = c.y; for (const f of d.fish) if (f !== o && Math.hypot(f.x - c.x, f.y - c.y) < 150) f.x += 600; d.useNet(); return d.bag.length; });
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => Game.dive.bag.length === 0 && Game.dive.fish.some(o => o.f.id === Game.dive._petId)), 'pet: friends are never netted');
  // --- 喂鱼: F scatters food; nearby fish gather at it; limited per dive
  r = await p.evaluate(() => { const d = Game.dive, c = d.cat; c.x = 2200; c.facing = 1; c.faceX = 1; c.vx = c.vy = 0; for (const o of d.fish) o.friend = null;
    const near = d.fish.slice(0, 6); near.forEach((o, i) => { o.x = c.x + 140 + i * 50; o.y = c.y + (i % 2 ? -110 : 110); o.flee = 0; }); d._near = near.map(o => o.f.id); return d.feedLeft; });
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(700);
  const g0 = await p.evaluate(() => { const d = Game.dive; return { left: d.feedLeft, pellets: d.pellets.length, feed: !!d.feed, fx: d.feed && d.feed.x, fy: d.feed && d.feed.y }; });
  ok(g0.left === r - 1 && g0.pellets > 0 && g0.feed, `feed: F scatters a pinch of food (${r} → ${g0.left}, ${g0.pellets} pellets)`);
  const dist = () => p.evaluate(() => { const d = Game.dive, fd = d.feed || { x: d.cat.x + 90, y: d.cat.y }; const fs = d.fish.filter(o => d._near.includes(o.f.id)); return fs.reduce((s, o) => s + Math.hypot(o.x - fd.x, o.y - fd.y), 0) / Math.max(1, fs.length); });
  const d0 = await dist(); let d1 = d0; for (let i = 0; i < 6 && d1 >= d0 * 0.75; i++) { await p.waitForTimeout(600); d1 = await dist(); }
  ok(d1 < d0 * 0.75, `feed: fish gather at the food (avg distance ${Math.round(d0)} → ${Math.round(d1)})`);
  await p.screenshot({ path: OUT + 'v3_03_feed.png' });
  await p.evaluate(() => { Game.dive.feedFish(); Game.dive.feedFish(); Game.dive.feedFish(); });
  ok(await p.evaluate(() => Game.dive.feedLeft === 0), 'feed: only 3 pinches per dive');
  // --- 骑乘: a turtle cruises by; the 互动 button grabs on; fast travel, slow oxygen; E lets go
  await p.evaluate(() => { const d = Game.dive; d._palSpawn(); const pl = d.pal; pl.x = d.cat.x + 60; pl.y = pl.by = d.cat.y + 10; pl.dir = 1; d.cat.vx = d.cat.vy = 0; });
  await p.waitForTimeout(250);
  const vis = await p.evaluate(() => { const b = document.querySelector('.dv-btn-act'); return !!b && !b.classList.contains('hidden') && b.dataset.kind; });
  ok(vis === 'ride', `ride: the 互动 button offers 骑上 next to the turtle (${vis})`);
  ok(await realClickSel(p, '.dv-btn-act'), 'ride: 互动 button is the top element under the pointer');
  await p.waitForTimeout(150);
  const r0 = await p.evaluate(() => ({ riding: !!Game.dive.ride, x: Game.dive.cat.x, o2: Game.dive.o2, t: Game.dive.t, rides: diveLook().rides }));
  await p.waitForTimeout(1500);
  const r1 = await p.evaluate(() => ({ riding: !!Game.dive.ride, x: Game.dive.cat.x, o2: Game.dive.o2, t: Game.dive.t }));
  const gt = Math.max(0.01, r1.t - r0.t); // game seconds (frames are capped at 50 ms, so slow machines run slower)
  ok(r0.riding && r0.rides === 1, `ride: grabbed on to the turtle (rides=${r0.rides})`);
  ok(r1.riding && Math.abs(r1.x - r0.x) / gt > DIVE_SPEED_FAST, `ride: fast travel (${Math.round(Math.abs(r1.x - r0.x) / gt)} px/s, swimming tops out at 270)`);
  ok((r0.o2 - r1.o2) / gt < 0.65, `ride: oxygen lasts longer while riding (${((r0.o2 - r1.o2) / gt).toFixed(2)} per second)`);
  await p.screenshot({ path: OUT + 'v3_04_ride.png' });
  await p.keyboard.press('KeyE');
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => !Game.dive.ride && Game.dive.cat.act == null), 'ride: E lets go');
  // --- 躲藏: in the kelp the predator loses interest (no spot, no oxygen lost)
  await enterZone(p, 'ocean');
  r = await p.evaluate(() => { const d = Game.dive, w = d.world, h = w.hides.find(h => h.plant && h.x0 > 900) || w.hides[0];
    const c = d.cat; c.x = (h.x0 + h.x1) / 2; c.y = Math.max(h.y0 + 60, h.y1 - 70); c.vx = c.vy = 0; d.cam.x = c.x; d.cam.y = c.y; c.inv = 0;
    const pr = d.pred; pr.st = 'pass'; pr.t = 0; pr.dir = 1; pr.x = c.x - 330 - 300; pr.y = c.y; pr.sp = 210; pr.spotted = false; pr.lost = false; return d.o2; });
  await p.waitForTimeout(2200);
  const hd = await p.evaluate(() => ({ hidden: !!Game.dive.cat.hidden, spotted: Game.dive.pred.spotted, lost: Game.dive.pred.lost, o2: Game.dive.o2 }));
  ok(hd.hidden && !hd.spotted && hd.lost, `hide: predator loses interest in the hidden cat (${JSON.stringify(hd)})`);
  ok(r - hd.o2 < 3, `hide: no oxygen lost while hidden (${r.toFixed(1)} → ${hd.o2.toFixed(1)})`);
  await p.screenshot({ path: OUT + 'v3_05_hide.png' });
  // --- 拍照姿势: the cat poses for the shot and the polaroid shows a selfie
  await p.evaluate(() => { const d = Game.dive, c = d.cat; d.pred.st = 'idle'; d.pred.next = 1e9; c.x = 2600; c.y = 600; const b = d.big[0]; b.x = c.x + 230; b.y = b.by = c.y; b.sp = 0; c.facing = c.faceX = 1; d.photo.last = {}; d.toggleCamera(true); });
  for (let i = 0; i < 30; i++) { await p.waitForTimeout(200); if (await p.evaluate(() => Game.dive.cat.act && Game.dive.cat.act.k === 'pose')) break; if (i % 5 === 4) await p.evaluate(() => { const d = Game.dive, b = d.big[0]; b.x = d.cat.x + 230; b.y = b.by = d.cat.y; }); } // keep the subject in frame on slow machines
  r = await p.evaluate(() => ({ act: Game.dive.cat.act && Game.dive.cat.act.k, card: document.querySelector('.dv-photo small').textContent }));
  ok(r.act === 'pose' && r.card.includes('合影'), `photo: the cat strikes a pose and the polaroid is a selfie (${JSON.stringify(r)})`);
  await p.evaluate(() => Game.dive.toggleCamera(false));
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + 'v3_06_photo.png' });
  // --- 换装: pick grandpa's mask at the surface; it persists through a save / load; an old save gets the default
  await p.evaluate(() => { const d = Game.dive; d.cat.x = d.world.boatX + 200; d.cat.y = 10; d.cat.vy = 0; d._endDive(true); });
  await p.waitForTimeout(300);
  ok(await realClickSel(p, '.dv-surface [data-a="look"]'), 'looks: 换装 is the top element under the pointer');
  await p.waitForTimeout(400);
  await realClickSel(p, '.dvl-card[data-id="classic"]');
  const lk = await p.evaluate(() => ({ outfit: diveLook().outfit, locked: document.querySelectorAll('.dvl-card.locked').length }));
  ok(lk.outfit === 'classic' && lk.locked >= 3, `looks: picked 外公的面镜; earned looks stay locked (${JSON.stringify(lk)})`);
  await p.screenshot({ path: OUT + 'v3_07_looks.png' });
  await realClickSel(p, '#p5-modal .dvl-close');
  const sv = await p.evaluate(() => {
    SaveSystem.save(3, 'v3d', Game.state); const raw = SaveSystem.load(3).data.diveLook;
    Game.loadSave(3); const a = diveLook().outfit, fr = diveLook().friends;
    const all = SaveSystem.getAll(); delete all[3].data.diveLook; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(3); const b = diveLook().outfit; SaveSystem.delete(3);
    return { saved: raw && raw.outfit, loaded: a, friends: fr, old: b };
  });
  ok(sv.saved === 'classic' && sv.loaded === 'classic' && sv.friends >= 1, `looks: saved and loaded with the game (${JSON.stringify(sv)})`);
  ok(sv.old === 'snorkel', 'looks: an old save without diveLook loads with the default look');
  ok(!errs.length, 'v3 interactions: no page errors ' + errs.join(' | '));
  await ctx.close();
}

async function phoneTapPet(b) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  await enterZone(p, 'tropical');
  await p.evaluate(() => { const d = Game.dive, c = d.cat; c.x = 1600; c.y = 560; c.vx = c.vy = 0; d.cam.x = c.x; d.cam.y = c.y;
    const o = d.fish.find(o => !o.f.def.stackable) || d.fish[0]; o.x = c.x + 90; o.y = c.y + 10; o.flee = 0; o.sp = 0; o.vx = 0.01; d._petId = o.f.id; }); // outside the 62 px shy radius
  await p.waitForTimeout(80);
  const fp = await p.evaluate(() => { const o = Game.dive.fish.find(o => o.f.id === Game.dive._petId); return { x: o.x, y: o.y }; });
  const sp = await toScreen(p, fp.x, fp.y);
  await p.evaluate(() => { const d = Game.dive, orig = d.tapAt; d.tapAt = function (x, y) { d._tapLog = { x, y, r: orig.call(this, x, y), cat: [d.cat.x, d.cat.y], cam: [d.cam.x, d.cam.y, d.cam.z, d.W, d.H] }; return d._tapLog.r; }; });
  await p.touchscreen.tap(sp.x, sp.y);
  await p.waitForTimeout(250);
  const tl = await p.evaluate(() => JSON.stringify(Game.dive._tapLog || null) + ' fish ' + JSON.stringify((({ x, y, flee }) => ({ x, y, flee }))(Game.dive.fish.find(o => o.f.id === Game.dive._petId))));
  ok(await p.evaluate(() => !!Game.dive.fish.find(o => o.f.id === Game.dive._petId).friend), 'phone: tapping a fish next to the cat pets it ' + tl);
  ok(await realClickSel(p, '.dv-btn-feed', true), 'phone: 喂鱼 button under the finger');
  await p.waitForTimeout(700);
  ok(await p.evaluate(() => Game.dive.feedLeft === 2 && Game.dive.pellets.length > 0), 'phone: tapping 喂鱼 scatters food');
  await p.screenshot({ path: OUT + 'v3_p_feed.png' });
  ok(!errs.length, 'phone v3: no page errors ' + errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.env.DIVE_ONLY ? process.env.DIVE_ONLY.split(',') : null; // debugging: DIVE_ONLY=phone,interactions
  for (const [k, fn] of Object.entries({ desktop, phone, chapter4, interactions, phoneTapPet })) if (!only || only.includes(k)) await fn(b);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
