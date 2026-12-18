// V6-U2 playtest: tank feed mode + smart feeding, care helpers + unlock gates, dive stamina bar, air fills,
// merchant, air-tank upgrades with dive materials, save / load + an old save.
// Usage: node tools/playtests/care6/playtest.js        (CARE6_ONLY=ipad|phone to run one device)
// Screenshots: .smoke/playtests/care6/ (and CARE6_SHOTS=<dir> if given).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(ROOT, '.smoke/playtests/care6') + '/';
const SHOTS = process.env.CARE6_SHOTS ? path.resolve(process.env.CARE6_SHOTS) + '/' : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const E = (p, fn, a) => p.evaluate(fn, a);
const W = (p, ms) => p.waitForTimeout(ms);
async function shot(p, dev, name) {
  await p.screenshot({ path: OUT + `${dev}_${name}.png` });
  if (SHOTS) fs.copyFileSync(OUT + `${dev}_${name}.png`, SHOTS + `${dev}_${name}.png`);
}
async function realClick(p, sel, touch) {
  const box = await p.locator(sel).first().boundingBox();
  if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await E(p, ({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(p, 900);
  await E(p, () => {
    UIManager.p5CloseModal(true);
    window._notes = []; const on = Game.notify.bind(Game); Game.notify = (m, t) => { window._notes.push(m); return on(m, t); };
    Clock.hold('care6'); Game.switchScene('tank');
  });
  await W(p, 900);
}
/** Calm tank: n fish, all placed, no invader, given hunger. */
const setupFish = (p, list) => E(p, list => {
  const gs = Game.state, tk = Game.tank;
  while (gs.tankFish.length < list.length) gs.tankFish.push(new Fish([1, 2, 13, 15][gs.tankFish.length % 4]));
  gs.tankFish.length = list.length;
  list.forEach((o, i) => { const f = gs.tankFish[i]; Aquarium.ensureFish(f); Object.assign(f, o); f.age = 8000; f.fleeTimer = 0; f._u2cd = 0; if (o.x != null) { f.baseY = o.y; f.vx = 0.01; } });
  tk._p7.invader = null; Aquarium.today(gs).invaderTried = true;
  tk._foodParticles.length = 0;
}, list);

async function run(b, dev) {
  const vp = dev === 'phone' ? { width: 390, height: 844 } : { width: 820, height: 1180 };
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  const T = `[${dev}] `;

  /* ---------------- 1. feed mode ---------------- */
  ok(await realClick(p, '.tt-btn[data-tool="feed"]', true), T + '喂食 button is the top element under the finger');
  await W(p, 300);
  let s = await E(p, () => ({ tool: UIManager._p7Tool, hint: !document.getElementById('u2-feed-hint')?.classList.contains('hidden'), menu: !document.getElementById('feed-menu').classList.contains('hidden'), on: document.querySelector('.tt-btn[data-tool="feed"]').classList.contains('on') }));
  ok(s.tool === 'feed' && s.hint && !s.menu && s.on, T + `one tap on 喂食 enters feed mode (no food window) ${JSON.stringify(s)}`);
  const hintTxt = await E(p, () => document.getElementById('u2-feed-hint').innerText);
  ok(/鱼粮/.test(hintTxt) && /撮/.test(hintTxt), T + 'feed hint says it uses fish food, counted in pinches');
  ok(await E(p, () => /丰年虾/.test(document.getElementById('u2-feed-hint').innerHTML) && /鱼苗/.test(document.getElementById('u2-feed-hint').innerHTML)), T + 'feed hint says 丰年虾 is breeding-room fry food');
  // tap-to-drop at the spot: all fish full and far away so nothing moves the flakes
  await setupFish(p, [{ hunger: 5, x: 40, y: 120 }, { hunger: 5, x: 60, y: 140 }]);
  await E(p, () => { Game.state.inventory.fish_food = 1; Game.state.tankCare.pinch = 0; });
  const cv = await p.locator('#game-canvas').boundingBox();
  const tap = { x: cv.x + cv.width * 0.62, y: cv.y + cv.height * 0.4 };
  const before = await E(p, () => ({ n: Game.tank._foodParticles.length, pin: U2Care.pinches() }));
  await p.touchscreen.tap(tap.x, tap.y); await W(p, 120);
  const drop = await E(p, ({ x, y }) => { const L = Viewport.toLogical(Game.canvas, x, y), fl = Game.tank._foodParticles.filter(q => q.u2); return { L, n: fl.length, xs: fl.map(q => q.x), ys: fl.map(q => q.y), pin: U2Care.pinches(), food: Game.state.inventory.fish_food, open: Game.state.tankCare.pinch }; }, tap);
  ok(drop.n === 3 && drop.xs.every(x => Math.abs(x - drop.L.x) < 16) && drop.ys.every(y => Math.abs(y - drop.L.y) < 30), T + `a tap drops a pinch (3 flakes) right where the finger was (tap ${Math.round(drop.L.x)},${Math.round(drop.L.y)} → ${drop.xs.map(Math.round)})`);
  ok(before.pin - drop.pin === 1 && drop.food === 0 && drop.open === 3, T + `one pinch = ¼ bag from the normal fish food stock (pinches ${before.pin} → ${drop.pin}, bags ${drop.food}, open bag ${drop.open})`);
  for (let i = 0; i < 3; i++) { await p.touchscreen.tap(tap.x - 60 + i * 40, tap.y); await W(p, 60); }
  const n4 = await E(p, () => ({ pin: U2Care.pinches(), n: Game.tank._foodParticles.filter(q => q.u2).length }));
  await p.touchscreen.tap(tap.x, tap.y + 40); await W(p, 150);
  const n5 = await E(p, () => ({ pin: U2Care.pinches(), n: Game.tank._foodParticles.filter(q => q.u2).length, note: window._notes.slice(-2).join('|') }));
  ok(n4.pin === 0 && n5.n === n4.n && /鱼粮用完了/.test(n5.note), T + `out of food: the 5th tap drops nothing and says so (${JSON.stringify(n5)})`);

  /* ---------------- 2. hungry vs sated, cooldown, hungriest eats, rot → dirt ---------------- */
  await E(p, () => { Game.state.inventory.fish_food = 10; });
  const mid = await E(p, () => ({ x: Game.tank.W * 0.5, y: Game.tank.H * 0.45 }));
  await setupFish(p, [{ hunger: 85, x: mid.x - 70, y: mid.y }, { hunger: 4, x: mid.x + 40, y: mid.y }]);
  await E(p, () => { Game.state.tankFish[1]._u2fullShown = 0; });
  await E(p, m => Game.tank.u2Drop(m.x, m.y - 30), mid);
  await W(p, 3200);
  s = await E(p, () => { const [a, b] = Game.state.tankFish; return { a: a.hunger, b: b.hunger, shown: b._u2fullShown || 0 }; });
  ok(s.a < 85, T + `the hungry fish swims to the food and eats (hunger 85 → ${Math.round(s.a)})`);
  ok(s.b <= 4 && s.shown > 0, T + `the full fish ignores the food and shows 「饱了」 (hunger ${s.b}, hints ${s.shown})`);
  await shot(p, dev, 'full_fish');
  const cd = await E(p, () => { const tk = Game.tank, f = Game.state.tankFish[0]; f.hunger = 80; f._u2cd = 0; tk._u2Eat(f, { val: U2.FLAKE_HUNGER }); return { want: tk._u2Wants(f), cd: f._u2cd, h: f.hunger }; });
  await W(p, (2.2 + 0.2) * 1000);
  const cd2 = await E(p, () => Game.tank._u2Wants(Game.state.tankFish[0]));
  ok(!cd.want && cd.cd > 1.5 && cd.h === 72 && cd2, T + `a fish that just ate waits ~${U2_CD()}s before the next flake (wants=${cd.want} → ${cd2})`);
  function U2_CD() { return 2; }
  // hungriest of the fish in reach gets the flake (not the first one in the list)
  const hog = await E(p, () => {
    const tk = Game.tank, gs = Game.state, [a, b] = gs.tankFish;
    tk._foodParticles.length = 0;
    const x = tk.W * 0.3, y = tk._pelletRestY({ x });
    tk._foodParticles.push({ x, y, vy: 0, sway: 0, eaten: false, alpha: 1, _tank: true, age: 0, restT: 0, restJitter: 0, val: 8, restS: 8, u2: true });
    Object.assign(a, { hunger: 40, x, y, baseY: y, _u2cd: 0, fleeTimer: 0 }); Object.assign(b, { hunger: 90, x: x + 3, y, baseY: y, _u2cd: 0, fleeTimer: 0 });
    tk.update(0.016);
    return { a: a.hunger, b: b.hunger };
  });
  ok(hog.a === 40 && hog.b === 82, T + `two fish at one flake: the hungrier one eats it (${JSON.stringify(hog)})`);
  ok(await E(p, () => { const tk = Game.tank; return tk._u2ChaseV({ hunger: 80 }, 0.12) >= U2.CHASE_MIN * 0.85 && tk._u2ChaseV({ hunger: 80 }, 0.9) <= U2.CHASE_MAX * 1.2; }), T + 'chase speed: slow fish get a floor, fast fish a cap');
  // uneaten food rots → dirt
  await setupFish(p, [{ hunger: 3, x: 30, y: 100 }, { hunger: 3, x: 50, y: 100 }]);
  const rot0 = await E(p, () => { const gs = Game.state; gs.tank.clean = 80; const w = gs.tankCare.wasted; Game.tank.u2Drop(Game.tank.W * 0.7, Game.tank.H * 0.5); for (const q of Game.tank._foodParticles) { q.y = Game.tank._pelletRestY(q); q.restT = 30; } return { w, c: gs.tank.clean }; });
  await W(p, 400);
  const rot1 = await E(p, () => ({ c: Game.state.tank.clean, w: Game.state.tankCare.wasted }));
  ok(rot1.w - rot0.w === 3 && Math.abs((rot0.c - rot1.c) - 3 * U2_ROT()) < 0.2, T + `3 uneaten flakes rot and make the tank dirtier (clean ${rot0.c} → ${rot1.c.toFixed(1)})`);
  function U2_ROT() { return 1.5; }
  await W(p, 1300);
  ok(await E(p, () => window._notes.some(m => /变质/.test(m))), T + 'rotting food is explained in a notification');

  /* ---------------- 3. hunger indicators ---------------- */
  await setupFish(p, [{ hunger: 90 }, { hunger: 40 }, { hunger: 5 }]);
  const ind = await E(p, () => {
    const tk = Game.tank; let n = 0; const o = tk._u2DrawHunger; tk._u2DrawHunger = function () { n++; return o.apply(this, arguments); };
    tk.render(0.016); const on = n;
    UIManager.tankTool('none'); tk.render(0.016); const off = n - on;
    UIManager.tankTool('feed'); tk._u2DrawHunger = o;
    return { on, off };
  });
  ok(ind.on === 1 && ind.off === 0, T + `hunger rings are drawn only in feed mode (${JSON.stringify(ind)})`);
  await W(p, 400);
  const hint2 = await E(p, () => document.getElementById('u2-feed-hint').innerText);
  ok(/1 条饿/.test(hint2) && /1 条饱/.test(hint2), T + 'feed hint counts hungry / full fish');
  await E(p, () => { const tk = Game.tank; Game.state.tankFish.forEach((f, i) => { f.x = tk.W * (0.25 + 0.25 * i); f.baseY = tk.H * (0.5 + 0.08 * (i % 2)); }); document.querySelectorAll('#notification-area > *').forEach(n => n.remove()); });
  await W(p, 300);
  await shot(p, dev, 'feed_rings');
  ok(await realClick(p, '#u2-feed-hint .btn', true), T + '完成 is the top element under the finger');
  await W(p, 200);
  ok(await E(p, () => UIManager._p7Tool === 'none' && document.getElementById('u2-feed-hint').classList.contains('hidden')), T + '完成 leaves feed mode');
  await realClick(p, '.tt-btn[data-tool="feed"]', true); await W(p, 150); await realClick(p, '.tt-btn[data-tool="feed"]', true); await W(p, 150);
  ok(await E(p, () => UIManager._p7Tool === 'none'), T + 'tapping 喂食 again also leaves feed mode');

  /* ---------------- 4. helpers: gates, cleaners, doctor, feeder, filter ---------------- */
  const g0 = await E(p, () => Object.fromEntries(Object.keys(U2_GATES).filter(k => !/air_up/.test(k)).map(k => [k, U2_GATES[k].ok(Game.state)])));
  ok(Object.values(g0).every(v => v === false), T + `new game: every care helper is still locked ${JSON.stringify(g0)}`);
  await E(p, () => { Game.state.coins = 99999; Game.buyShopItem('snail'); });
  ok(await E(p, () => !(Game.state.inventory.snail > 0) && window._notes.some(m => /第二章/.test(m))), T + 'buying a locked helper is refused with the unlock condition');
  await E(p, () => { Game.switchScene('shop'); UIManager.setShopTab('tank'); });
  await W(p, 400);
  const lk = await E(p, () => ({ snail: !!document.querySelector('.shelf-item[data-item="snail"].u2-locked'), feeder: document.querySelector('.shelf-item[data-item="auto_feeder"] .u2-lock-note')?.textContent || '' }));
  ok(lk.snail && /第四章/.test(lk.feeder), T + `shop shows locked helpers with their condition (${lk.feeder})`);
  const gates = await E(p, () => {
    const gs = Game.state, out = {};
    gs.story.ch2 = { stage: 'done' }; out.c2 = [U2_GATES.snail.ok(gs), U2_GATES.pleco.ok(gs), U2_GATES.cleaner_shrimp.ok(gs)];
    gs.story.ch3 = Object.assign(gs.story.ch3 || {}, { stage: 'done' }); out.c3 = [U2_GATES.cleaner_shrimp.ok(gs), U2_GATES.auto_feeder.ok(gs)];
    gs.story.ch4 = { stage: 'done' }; out.c4 = [U2_GATES.auto_feeder.ok(gs), U2_GATES.auto_cleaner.ok(gs)];
    delete gs.story.ch4; gs.tank.stars = 4; out.st4 = [U2_GATES.auto_feeder.ok(gs), U2_GATES.auto_cleaner.ok(gs)]; gs.tank.stars = 1;
    gs.story.ch4 = { stage: 'done' }; gs.story.ch5 = Object.assign(gs.story.ch5 || {}, { stage: 'done' }); out.c5 = U2_GATES.auto_cleaner.ok(gs);
    return out;
  });
  ok(gates.c2.join() === 'true,true,false' && gates.c3.join() === 'true,false' && gates.c4.join() === 'true,false' && gates.st4.join() === 'true,true' && gates.c5, T + `gates: snail/pleco ch2, shrimp ch3, feeder ch4 (or ★3), filter ch5 (or ★4) ${JSON.stringify(gates)}`);
  await E(p, () => { UIManager.setShopTab('tank'); for (const id of ['snail', 'snail', 'snail', 'pleco', 'pleco', 'cleaner_shrimp', 'auto_feeder', 'auto_cleaner']) Game.buyShopItem(id); UIManager._renderShop(Game.state); });
  const inv = await E(p, () => ['snail', 'pleco', 'cleaner_shrimp', 'auto_feeder', 'auto_cleaner'].map(k => Game.state.inventory[k] || 0).join(','));
  ok(inv === '3,2,1,1,1', T + `unlocked helpers can be bought (${inv})`);
  await E(p, () => { const el = document.querySelector('.shelf-item[data-item="auto_feeder"]'); el && el.scrollIntoView({ block: 'center' }); });
  await W(p, 200);
  await shot(p, dev, 'shop_feeder');
  await E(p, () => Game.switchScene('tank')); await W(p, 600);
  const cl = await E(p, () => {
    const gs = Game.state; gs.tank.clean = 75; U2Care.tick(600, { day: gs.clock.day, minute: 300 }); const a = gs.tank.clean;
    const cuke = U2Care.counts({ inventory: {}, tankFish: [{ type: 23 }, { type: 23 }, { type: 23 }, { type: 1 }] }).cuke;
    return { a, per: U2Care.cleanPerDay(gs), cuke };
  });
  ok(Math.abs(cl.a - (75 + (3 * 2 + 2 * 5 + 10) / 2)) < 0.01, T + `cleaners: 3 snails + 2 plecos + filter add ${cl.per}/day (clean 75 → ${cl.a} in 10 h)`);
  ok(cl.cuke === 2, T + '海参 kept in the tank count as cleaners (up to 2)');
  const fl = await E(p, () => { const gs = Game.state; gs.tank.clean = 30; U2Care.tick(120, { day: gs.clock.day, minute: 300 }); return gs.tank.clean; });
  ok(Math.abs(fl - (30 + (26 + 40) / 10)) < 0.01, T + `filter pulls a dirty tank back toward ${70}% faster (30 → ${fl.toFixed(1)})`);
  await setupFish(p, [{ hunger: 20, mood: 22 }, { hunger: 20, mood: 80 }]);
  const doc = await E(p, () => { const gs = Game.state, f = gs.tankFish[0]; gs.tankCare.doctor = null; U2Care.tick(1, { day: gs.clock.day, minute: 600 }); const m0 = f.mood; U2Care.tick(60, { day: gs.clock.day, minute: 660 }); return { id: gs.tankCare.doctor && gs.tankCare.doctor.id, fid: f.id, m0, m1: f.mood }; });
  ok(doc.id === doc.fid && doc.m1 - doc.m0 >= 14, T + `海洋医生 treats the unhappiest fish (mood ${doc.m0.toFixed(1)} → ${doc.m1.toFixed(1)} in an hour)`);
  await E(p, () => { const f = Game.state.tankFish[0]; f.mood = 22; f.x = Game.tank.W * 0.5; f.baseY = Game.tank.H * 0.5; });
  await W(p, 3500);
  ok(await E(p, () => !!(Game.tank._u2c && Game.tank._u2c.shrimp[0] && Game.tank._u2c.shrimp[0].working)), T + 'the doctor shrimp swims over and works on its patient');
  await shot(p, dev, 'shrimp_healing');
  const rows = await E(p, () => { UIManager.p7Hud(); const el = document.getElementById('p7-hud'); return { rows: UIManager._u2CareRows().map(r => r.k), box: !!el.querySelector('.u2-care'), chips: el.querySelectorAll('.u2-chips .ico').length, txt: el.querySelector('.u2-care')?.innerText || '' }; });
  ok(rows.rows.join() === '清洁帮手,过滤升级,海洋医生,自动喂食器' && rows.box && rows.chips === 4 && /正在照顾/.test(rows.txt), T + `tank badge shows the helpers and what they do ${JSON.stringify(rows.rows)}`);
  await E(p, () => { const el = document.getElementById('p7-hud'); el.classList.add('open'); UIManager.p7Hud(); });
  await W(p, 300);
  await shot(p, dev, 'cleaners');
  await E(p, () => { document.getElementById('p7-hud').classList.remove('open'); });
  const fd = await E(p, () => {
    const gs = Game.state, [a, b] = gs.tankFish, d = gs.clock.day; a.hunger = 80; b.hunger = 10; gs.inventory.fish_food = 2; gs.tankCare.pinch = 0;
    const p0 = U2Care.pinches(); U2Care.tick(20, { day: d, minute: 485 }); const r1 = { a: a.hunger, b: b.hunger, used: p0 - U2Care.pinches() };
    a.hunger = 80; U2Care.tick(5, { day: d, minute: 490 }); r1.again = a.hunger;
    gs.inventory.fish_food = 0; gs.tankCare.pinch = 0; a.hunger = 80; U2Care.tick(10, { day: d, minute: 1025 }); r1.out = gs.tankCare.feeder.last.out; r1.outH = a.hunger;
    return r1;
  });
  ok(fd.a === 56 && fd.b === 10 && fd.used === 1, T + `自动喂食器 at 08:00 feeds only the hungry fish, one pinch each from stock (${JSON.stringify(fd)})`);
  ok(fd.again === 80 && fd.out && fd.outH === 80, T + 'feeder runs once per slot and warns when the food runs out');

  /* ---------------- 5. dive: stamina bar, free fills, empty → blocked, merchant, materials, upgrades ---------------- */
  await E(p, () => { Clock.release('care6'); UIManager.p5CloseModal(true); const gs = Game.state; gs.inventory.fish_food = 5; gs.unlockedZones = ['river', 'coastal', 'ocean']; gs.currentZone = 'ocean'; gs.inventory.dive_basic = 1; gs.stamina = 100; Game.switchScene('zones'); });
  await W(p, 600);
  ok(await E(p, () => !!document.getElementById('u2-air-chip') && document.querySelectorAll('#u2-air-chip .u2-air-pips i.on').length === 3), T + 'sea chart shows the air chip: 3 free fills today');
  ok(await realClick(p, '#u2-air-chip', true), T + 'air chip is the top element under the finger');
  await W(p, 400);
  const town = await E(p, () => { const c = document.querySelector('#p5-modal:not(.hidden) .u2-air'); return c ? c.innerText : ''; });
  ok(/永远免费/.test(town) && /每天前 3 次/.test(town) && /流动商人/.test(town), T + 'town air dialog: refills are free, 3 free dives a day, extras only from the merchant');
  await shot(p, dev, 'air_town');
  await E(p, () => UIManager.p5CloseModal(true));
  await E(p, () => { Game.goDive('ocean'); });
  await W(p, 3800);
  await E(p, () => { UIManager.p5CloseModal(true); Story.say = () => {}; const d = Game.dive; d.pred.next = 1e9; for (const e of d.eels) e.cd = 1e9; for (const j of d.jellies) j.x = -9999; });
  ok(await E(p, () => Game.scene === 'dive'), T + 'dove in from the sea chart');
  const hud = await E(p, () => { const el = document.querySelector('#dive-hud .dv-stam'); Game.dive._u2HudCache = null; Game.dive._updateHud(); return el ? { t: el.querySelector('.dv-stam-t').innerText, w: el.querySelector('.dv-stam-fill').style.width, o2k: !!document.querySelector('.dv-o2 .dv-o2-k'), air: document.querySelectorAll('.dv-air .dv-air-pips i.on').length } : null; });
  ok(hud && /100/.test(hud.t) && /可潜 6 次/.test(hud.t) && hud.w === '100%', T + `dive HUD has a stamina bar next to O₂ (${hud && hud.t})`);
  ok(hud && hud.air === 3, T + 'dive HUD shows today\'s air fills');
  const sameRow = await E(p, () => { const a = document.querySelector('.dv-o2').getBoundingClientRect(), b = document.querySelector('.dv-stam').getBoundingClientRect(); return Math.abs(a.top - b.top) < 60 && b.width > 40; });
  ok(sameRow, T + 'stamina bar sits with the oxygen bar at the top');
  await shot(p, dev, 'dive_hud');
  // three natural dives (swim down), surfacing in between
  const dives = [];
  for (let i = 0; i < 4; i++) {
    await E(p, () => { const d = Game.dive; d.cat.x = d.world.boatX + 200; d.cat.y = 20; d.cat.vy = 0; d._endDive(true); d.o2 = d.o2Max; });
    await W(p, 250);
    await E(p, () => { const d = Game.dive; d.cat.y = 90; d.cat.vy = 200; });
    await W(p, 350);
    dives.push(await E(p, () => ({ charged: Game.dive.charged, free: AirTanks.freeLeft(), st: Game.state.stamina })));
  }
  ok(dives[0].charged && dives[1].charged && dives[2].charged && dives[2].free === 0, T + `the first 3 dives of the day use free fills (${dives.map(d => d.free).join(' → ')})`);
  ok(!dives[3].charged && dives[3].st === dives[2].st, T + 'the 4th dive is blocked: no fill left, no stamina taken');
  await W(p, 600);
  const blk = await E(p, () => ({ note: window._notes.some(m => /今天的免费气瓶用完了/.test(m)), dlg: (document.querySelector('#p5-modal:not(.hidden) .u2-air') || {}).innerText || '' }));
  ok(blk.note && /今天的免费气瓶用完了/.test(blk.dlg), T + 'blocked dive says 「今天的免费气瓶用完了」 and opens the air dialog');
  await E(p, () => UIManager.p5CloseModal(true));
  await E(p, () => { const d = Game.dive; d.cat.y = 10; d.cat.vy = 0; d._u2HudCache = null; });
  await W(p, 400);
  ok(await E(p, () => /今天的免费气瓶用完了/.test(document.querySelector('.dv-surface-txt').innerText)), T + 'surface panel explains why you can\'t dive');
  // the wandering sea merchant (after a trolling / voyage trip)
  const mer = await E(p, async () => {
    const gs = Game.state, r = Math.random; Math.random = () => 0.01; GameBus.emit('troll:end', {});
    await new Promise(res => setTimeout(res, 2000)); Math.random = r;
    return { m: gs.air.merchant, note: window._notes.some(x => /流动商人/.test(x)) };
  });
  ok(mer.m && mer.m.n >= 1 && mer.m.n <= 2 && mer.m.price === 60 && mer.note, T + `a trip can meet the 海上流动商人 selling 1–2 fills (${JSON.stringify(mer.m)})`);
  await E(p, () => { Game.state.coins = 500; AirTanks.openDialog(); });
  await W(p, 300);
  await shot(p, dev, 'air_sea');
  ok(await realClick(p, '#p5-modal [data-a="merchant"]', true), T + 'merchant buy button is under the finger');
  await W(p, 300);
  const bought = await E(p, () => ({ extra: Game.state.air.extra, coins: Game.state.coins }));
  ok(bought.extra === 1 && bought.coins === 440, T + `bought 1 extra fill for 60 coins (${JSON.stringify(bought)})`);
  await E(p, () => UIManager.p5CloseModal(true));
  await E(p, () => { const d = Game.dive; d.cat.y = 90; d.cat.vy = 200; });
  await W(p, 350);
  ok(await E(p, () => Game.dive.charged && Game.state.air.extra === 0), T + 'the extra fill lets you dive once more');
  ok(await E(p, () => { const gs = Game.state; gs.clock.day++; return AirTanks.freeLeft(gs) === 3; }), T + 'a new day brings 3 free fills back');
  // materials from chests + upgrade tiers
  const mats = await E(p, () => {
    const d = Game.dive, gs = Game.state, c = d.world.chests.find(c => c.kind !== 'tin' && c.kind !== 'clam');
    if (!c) return null;
    const r = Math.random, rg = typeof V6N !== 'undefined' ? V6N.rng : null; Math.random = () => 0.01; if (rg) V6N.rng = () => () => 0.01; d._openChest(c); Math.random = r; if (rg) V6N.rng = rg; // materials are seeded per chest + day (V6 fix)
    return { ...gs.air.mats };
  });
  ok(mats && mats.copper === 1 && mats.nodule === 1, T + `dive chests can hold 沉船铜片 / 深海锰结核 (${JSON.stringify(mats)})`);
  const up = await E(p, () => {
    const gs = Game.state, o0 = diveGear(gs).o2; gs.coins = 20000; gs.air.mats.copper = 1;
    Game.buyShopItem('air_up1'); const refused = !(gs.inventory.air_up1 > 0);
    Game.buyShopItem('air_up2'); const refused2 = !(gs.inventory.air_up2 > 0);
    gs.air.mats.copper = 2; Game.buyShopItem('air_up1');
    return { o0, refused, refused2, owned: gs.inventory.air_up1, o1: diveGear(gs).o2, copper: gs.air.mats.copper, coins: gs.coins };
  });
  ok(up.refused && up.refused2 && up.owned === 1 && up.o1 === up.o0 + 15 && up.copper === 0 && up.coins === 19200, T + `air-tank upgrade 1: coins + 沉船铜片×2 → oxygen ${up.o0} → ${up.o1}s (${JSON.stringify(up)})`);
  const up3 = await E(p, () => { const gs = Game.state; gs.air.mats.copper = 7; gs.air.mats.nodule = 4; Game.buyShopItem('air_up2'); Game.buyShopItem('air_up3'); return { o: diveGear(gs).o2, mats: { ...gs.air.mats }, tiers: ['air_up2', 'air_up3'].map(k => gs.inventory[k] || 0).join() }; });
  ok(up3.o === 60 + 50 && up3.tiers === '1,1' && up3.mats.copper === 0 && up3.mats.nodule === 0, T + `tiers 2 and 3 stack to +50 s (${JSON.stringify(up3)})`);
  ok(await E(p, () => { Game.dive.gear = diveGear(Game.state); return Game.dive.gear.o2 === 110; }), T + 'the dive scene reads the upgraded oxygen');

  /* ---------------- 6. save / load + old save ---------------- */
  const sv = await E(p, () => {
    const gs = Game.state; gs.tankCare.pinch = 2; gs.tankCare.healed = 3; gs.air.extra = 2; gs.air.freeUsed = 1; gs.air.mats.copper = 3;
    SaveSystem.save(3, 'care6', gs); const raw = SaveSystem.load(3).data;
    Game.loadSave(3); const g2 = Game.state;
    const a = { pinch: g2.tankCare.pinch, healed: g2.tankCare.healed, extra: g2.air.extra, free: AirTanks.freeLeft(g2), copper: g2.air.mats.copper, up: g2.inventory.air_up3, rawHas: !!(raw.tankCare && raw.air) };
    const all = SaveSystem.getAll(); delete all[3].data.tankCare; delete all[3].data.air; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(3); const g3 = Game.state;
    const b = { pinch: g3.tankCare.pinch, extra: g3.air.extra, free: AirTanks.freeLeft(g3), copper: g3.air.mats.copper };
    SaveSystem.delete(3);
    return { a, b };
  });
  ok(sv.a.rawHas && sv.a.pinch === 2 && sv.a.healed === 3 && sv.a.extra === 2 && sv.a.free === 2 && sv.a.copper === 3 && sv.a.up === 1, T + `care + air state saved and loaded (${JSON.stringify(sv.a)})`);
  ok(sv.b.pinch === 0 && sv.b.extra === 0 && sv.b.free === 3 && sv.b.copper === 0, T + `an old save without them loads with defaults (${JSON.stringify(sv.b)})`);
  ok(!errs.length, T + 'no page errors ' + errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.env.CARE6_ONLY ? process.env.CARE6_ONLY.split(',') : ['ipad', 'phone'];
  for (const d of only) await run(b, d);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
