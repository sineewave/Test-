// V4-BUB 泡泡网 playtest: 鲸婆婆's quest (ghost net → reef photos → lesson), too-high hint, charging costs O₂,
// a bubble wraps a small fish into the bag, a big one bounces it, condition bonus, Lv2 / Lv3 spiral, save / load.
// Usage: node tools/playtests/bubble/playtest.js   (BUB_ONLY=desktop,phone to run one part; BUB_SHOTS=dir for extra screenshots)
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(ROOT, '.smoke/playtests/bubble') + '/';
const SHOTS = process.env.BUB_SHOTS ? path.resolve(process.env.BUB_SHOTS) + '/' : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const shot = async (p, name) => { await p.screenshot({ path: OUT + name + '.png' }); if (SHOTS) fs.copyFileSync(OUT + name + '.png', SHOTS + name + '.png'); };
const E = (p, fn, arg) => p.evaluate(fn, arg);

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForTimeout(400);
  await E(p, () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); Game.state.story.ch4 = { stage: 'done' }; });
  await p.waitForTimeout(900);
  await E(p, () => UIManager.p5CloseModal?.(true));
}
/** Sail to the open ocean and dive (the usual 潜水 path), then go under at x. */
async function diveOcean(p) {
  await E(p, () => { const gs = Game.state; gs.unlockedZones = ['river', 'coastal', 'ocean']; gs.inventory.dive_basic = 1; gs.stamina = 100; Game.goDive('ocean'); });
  await p.waitForTimeout(3600);
  await E(p, () => UIManager.p5CloseModal?.(true));
  await E(p, () => { const d = Game.dive; d.cat.y = 100; d._tryCharge(); d.pred.next = 999; d.pred.st = d.pred.st === 'off' ? 'off' : 'idle'; });
}
async function realClick(p, sel, touch) {
  const box = await p.locator(sel).first().boundingBox(); if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await E(p, ({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
/** Hold the 泡泡 button for ms (mouse, or a CDP touch on phones). */
async function holdBub(p, ms, cdp) {
  const box = await p.locator('.dv-btn-bub').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const top = await E(p, ({ cx, cy }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest('.dv-btn-bub')); }, { cx, cy });
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 7 }] });
  else { await p.mouse.move(cx, cy); await p.mouse.down(); }
  return { top, cx, cy, release: async () => { if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await p.mouse.up(); } };
}
/** V5-O: an uncommon-or-better fish wriggles in the bubble — 补吹一口 with a real click / tap on 泡泡 (true if it was needed). */
async function topUp(p, touch) {
  for (let i = 0; i < 6; i++) { if (await E(p, () => Game.dive.bub.list.some(b => b.strug))) break; if (await E(p, () => Game.dive.bub.list.some(b => b.o && !b.strug))) return false; await p.waitForTimeout(50); }
  if (!(await E(p, () => Game.dive.bub.list.some(b => b.strug)))) return false;
  await realClick(p, '.dv-btn-bub', touch); await p.waitForTimeout(80);
  return true;
}
/** Skip to the end of a StoryTalk dialogue and press its button (real click / tap). */
async function finishTalk(p, touch) {
  await E(p, () => StoryTalk.skip());
  for (let i = 0; i < 30; i++) { await p.waitForTimeout(100); if (await E(p, () => !document.querySelector('#p9-talk .tk-ok')?.classList.contains('hidden'))) break; }
  await realClick(p, '#p9-talk .tk-ok', touch); await p.waitForTimeout(400);
}
/** Park the cat on the seabed at x, facing right, nothing scary around. */
const parkFloor = (p, x, up = 80) => E(p, ({ x, up }) => {
  const d = Game.dive, w = d.world;
  for (let dx = 0; dx < 3000; dx += 40) { if (w.floorAt(x - dx) < d.gear.depth - 120) { x -= dx; break; } if (w.floorAt(x + dx) < d.gear.depth - 120) { x += dx; break; } } // a seabed the suit can reach
  d.cat.x = x; d.cat.y = w.floorAt(x) - up; d.cat.vx = d.cat.vy = 0; d.cat.facing = 1; d.cat.faceX = 1; d.cat.pitch = 0; d.cat.inv = 99;
  d.jellies.forEach(j => { j.x = -9999; }); d.eels.forEach(e => { e.st = 'scared'; e.t = 0; }); d.pal = null; d.palNext = 999; d.bag = []; d._hudNet();
  d.fish.forEach(o => { if (Math.abs(o.x - x) < 500) o.x = x + 900; });
  d.big.forEach(b => { if (Math.abs(b.x - x) < 600) { b.x = x + 1400; b.home = b.x; } });
  d.bub.list = []; d.bub.bandT = 0;
}, { x, up });

async function desktop(b) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  // old-save defaults
  ok(await E(p, () => { const s = BubbleSkill.st(); return s.stage === 'none' && !s.unlocked && s.lv === 0; }), 'new game: 泡泡网 not learned, quest not started');
  await diveOcean(p);
  let s = await E(p, () => ({ scene: Game.scene, wg: !!Game.dive.wg, tangled: Game.dive.wg?.calf.tangled, btn: !document.querySelector('.dv-btn-bub')?.classList.contains('hidden') }));
  ok(s.scene === 'dive' && s.wg && s.tangled, `open-ocean dive: 鲸婆婆 and the tangled calf are there (${JSON.stringify(s)})`);
  ok(!s.btn, '泡泡 button hidden before the skill is learned');
  await p.waitForTimeout(400);
  ok(await E(p, () => /鲸歌/.test(document.querySelector('.dv-warn')?.textContent || '')), 'a whale song hint is announced on the dive');
  // the quest shows in the quest log
  await E(p, () => UIManager.openPanel('quest')); await p.waitForTimeout(400);
  ok(await E(p, () => /鲸婆婆的泡泡网/.test(document.getElementById('panel-quest').innerText) && /鬼网/.test(document.getElementById('panel-quest').innerText)), 'quest log lists 鲸婆婆的泡泡网 with the ghost-net step');
  await E(p, () => UIManager.closePanel()); await p.waitForTimeout(200);
  // step 1: cut the ghost net — real clicks on the 互动 button (labelled 剪网)
  await E(p, () => { const d = Game.dive, k = d.wg.calf; d.cat.x = k.x + 20; d.cat.y = k.y - 95; d.cat.vx = d.cat.vy = 0; d.cat.inv = 99; d.jellies.forEach(j => { j.x = -9999; }); });
  await p.waitForTimeout(500);
  ok(await E(p, () => /剪网/.test(document.querySelector('.dv-btn-act:not(.hidden)')?.innerText || '')), '互动 button turns into 剪网 next to the calf');
  for (let i = 0; i < 4; i++) { await E(p, () => { const d = Game.dive, k = d.wg.calf; d.cat.x = k.x + 20; d.cat.y = k.y - 95; }); ok(await realClick(p, '.dv-btn-act'), `剪网 button under the pointer (#${i + 1})`); await p.waitForTimeout(220); }
  ok(await E(p, () => Game.dive.wg.calf.cuts === 4 && Game.dive.wg.calf.tangled), '4 snips: the net is nearly cut');
  await shot(p, 'd_01_calf');
  await E(p, () => { const d = Game.dive, k = d.wg.calf; d.cat.x = k.x + 20; d.cat.y = k.y - 95; });
  await realClick(p, '.dv-btn-act');
  await p.waitForTimeout(600);
  s = await E(p, () => ({ st: BubbleSkill.st().stage, free: !Game.dive.wg.calf.tangled }));
  ok(s.free && s.st === 'photos', `5th snip frees the calf → step 2 (${JSON.stringify(s)})`);
  await p.waitForTimeout(1500);
  await shot(p, 'd_02_rescue_talk');
  const o2a = await E(p, () => ({ talk: StoryTalk.open(), o2: Game.dive.o2 }));
  await p.waitForTimeout(600);
  const o2b = await E(p, () => Game.dive.o2);
  ok(o2a.talk && Math.abs(o2a.o2 - o2b) < 0.01, `鲸婆婆's thanks play as a dialogue; the dive (oxygen) waits (${o2a.o2.toFixed(2)} → ${o2b.toFixed(2)})`);
  await finishTalk(p);
  ok(await E(p, () => !StoryTalk.open() && !!Game.state.achievements.v4_ghostnet), 'dialogue closed; achievement 解开鬼网');
  // step 2: reef photos (a deep-sea one doesn't count; duplicates don't count)
  await E(p, () => { GameBus.emit('dive:photo', 23, true); GameBus.emit('dive:photo', 2, true); GameBus.emit('dive:photo', 2, false); });
  ok(await E(p, () => BubbleSkill.st().photos.length === 1), 'only reef / coastal fish photos count, once per species');
  await E(p, () => { for (const t of [4, 6, 24, 39]) GameBus.emit('dive:photo', t, false); });
  ok(await E(p, () => BubbleSkill.st().stage === 'show'), '5 different reef fish photographed → bring them to 鲸婆婆');
  // a real photo through the camera counts too (fresh state: back to step 2 with 4 photos)
  await E(p, () => { const s = BubbleSkill.st(); s.stage = 'photos'; s.photos = [2, 4, 6, 24]; const d = Game.dive; const o = d.fish[0]; o.f = new Fish(39, 'wild'); o.f.age = 0; o.f.birthScale = 0.8; o.x = d.cat.x + 200; o.y = d.cat.y; o.sp = 0; o.vx = 0.01; o.flee = 0; o.fy = o.y; d.cat.facing = 1; d.photo.last = {}; });
  await p.keyboard.press('KeyK');
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(300); if (await E(p, () => BubbleSkill.st().stage === 'show')) break; }
  ok(await E(p, () => BubbleSkill.st().stage === 'show' && BubbleSkill.st().photos.includes(39)), 'a real camera photo of a 河豚 completes step 2');
  await p.keyboard.press('KeyK');
  // step 3: swim to her → the lesson scene → dialogue → skill
  await E(p, () => { const d = Game.dive, g = d.wg; d.cat.x = g.x - 220; d.cat.y = g.y + 60; d.cat.vx = d.cat.vy = 0; });
  await p.waitForTimeout(400);
  ok(await E(p, () => !!(Game.dive.bub.cut && Game.dive.bub.cut.wg)), 'swimming up to 鲸婆婆 starts the lesson scene');
  await p.waitForTimeout(2600);
  await shot(p, 'd_03_teach_curtain');
  const o2c = await E(p, () => Game.dive.o2);
  await p.waitForTimeout(2200);
  await shot(p, 'd_04_teach_gift');
  ok(await E(p, o => Math.abs(Game.dive.o2 - o) < 0.01, o2c), 'oxygen does not drain during the lesson scene');
  for (let i = 0; i < 20 && !(await E(p, () => StoryTalk.open())); i++) await p.waitForTimeout(250);
  ok(await E(p, () => StoryTalk.open()), 'the lesson dialogue follows the scene');
  await E(p, () => StoryTalk.skip()); await p.waitForTimeout(800);
  await shot(p, 'd_05_teach_talk');
  await finishTalk(p); await p.waitForTimeout(200);
  s = await E(p, () => ({ ...BubbleSkill.st(), btn: !document.querySelector('.dv-btn-bub').classList.contains('hidden'), ach: !!Game.state.achievements.v4_bub_student }));
  ok(s.unlocked && s.lv === 1 && s.stage === 'done', `泡泡网 learned at Lv1 (${s.stage}, lv ${s.lv})`);
  ok(s.btn && s.ach, '泡泡 button appears; achievement 鲸婆婆的学生');
  // too high: the hint, no charging, no oxygen spent
  await parkFloor(p, 2000, 600);
  await p.waitForTimeout(300);
  const hi0 = await E(p, () => Game.dive.o2);
  await p.keyboard.down('KeyB'); await p.waitForTimeout(400);
  s = await E(p, () => ({ charging: Game.dive.bub.charging, band: Game.dive.bub.bandT > 0, hint: Game.dive.floaters.some(f => f.text === '靠近海底才能吹泡泡') }));
  await shot(p, 'd_06_too_high');
  await p.keyboard.up('KeyB'); await p.waitForTimeout(200);
  const hi1 = await E(p, () => ({ o2: Game.dive.o2, list: Game.dive.bub.list.length }));
  ok(!s.charging && s.band && s.hint, `too high above the seabed: 「靠近海底才能吹泡泡」 + the floor band (${JSON.stringify(s)})`);
  ok(hi1.list === 0 && hi0 - hi1.o2 < 1.2, 'too high: no bubble, no oxygen spent');
  // charge near the floor with a real mouse hold on the button
  await parkFloor(p, 2000, 80);
  await p.waitForTimeout(300);
  const h = await holdBub(p, 0);
  ok(h.top, '泡泡 button is the top element under the pointer');
  await p.waitForTimeout(1100);
  s = await E(p, () => ({ charging: Game.dive.bub.charging, k: Game.dive.bub.k, o2: Game.dive.o2, on: document.querySelector('.dv-btn-bub').classList.contains('on') }));
  ok(s.charging && s.k > 0.5 && s.on, `holding 泡泡 charges the bubble (k=${s.k.toFixed(2)})`);
  await shot(p, 'd_07_charging');
  const pre = await E(p, () => ({ o2: Game.dive.o2, cost: Game.dive._bubCost(Game.dive.bub.k) }));
  await h.release(); await p.waitForTimeout(60);
  s = await E(p, () => ({ o2: Game.dive.o2, list: Game.dive.bub.list.length, r: Game.dive.bub.list[0]?.r }));
  ok(s.list === 1 && s.r > 25, `released: one bubble rises (r=${Math.round(s.r || 0)})`);
  ok(pre.cost >= 3 && pre.o2 - s.o2 >= pre.cost - 0.01 && pre.o2 - s.o2 < pre.cost + 0.5, `the bubble cost oxygen: −${pre.cost} (${pre.o2.toFixed(1)} → ${s.o2.toFixed(1)})`);
  // a small fish above the bubble gets wrapped and lands in the bag
  const fid = await E(p, () => {
    const d = Game.dive, bb = d.bub.list[0];
    const o = d.fish.find(o => o.f.def.size.w <= 90 && !o.f.def.stackable) || d.fish[0];
    o.f.birthScale = 0.6; o.f.age = 0; o.x = bb.x; o.y = bb.y - 110; o.fy = o.y; o.sp = 0; o.vx = 0.01; o.flee = 0; o.home = o.x;
    return o.f.id;
  });
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(100); if (await E(p, () => Game.dive.bub.list.some(b => b.o))) break; }
  const wr = await topUp(p); // V5-O
  await p.waitForTimeout(250);
  await shot(p, 'd_08_bubble_fish');
  ok(await E(p, () => !Game.dive.bub.list.some(b => b.strug)), `wrapped fish settled in its bubble${wr ? ' (it wriggled — 补吹一口 on 泡泡)' : ''}`);
  for (let i = 0; i < 25; i++) { await p.waitForTimeout(150); if (await E(p, () => Game.dive.bag.length > 0)) break; }
  s = await E(p, id => { const d = Game.dive, f = d.bag.find(f => f.id === id); return { bag: d.bag.length, bubbled: !!(f && f.bubbled), catches: BubbleSkill.st().catches, gone: !d.fish.some(o => o.f.id === id) }; }, fid);
  ok(s.bag === 1 && s.bubbled && s.gone, `bubble wrapped the small fish → into the dive bag, marked unstressed (${JSON.stringify(s)})`);
  ok(s.catches === 1, 'bubble catch counted toward the skill level');
  // a big creature bounces the bubble
  await parkFloor(p, 2000, 80);
  await E(p, () => { const d = Game.dive; d.bub.charging = true; d.bub.k = 1; d.bubbleRelease(); const bb = d.bub.list[0]; let g = d.big.find(g => g.large); if (!g) { d._spawnBig(21); g = d.big[d.big.length - 1]; } g.x = bb.x; g.y = bb.y - 120; g.by = g.y; g.sp = 0; d._bigT = g; });
  for (let i = 0; i < 20; i++) { await p.waitForTimeout(100); if (await E(p, () => Game.dive.bub.list[0]?.bounced > 0)) break; }
  s = await E(p, () => { const d = Game.dive, bb = d.bub.list[0]; return { bounced: !!(bb && bb.bounced > 0), wrapped: !!(bb && bb.o), still: d.big.includes(d._bigT), msg: d.floaters.some(f => /太大了/.test(f.text)) }; });
  ok(s.bounced && !s.wrapped && s.still && s.msg, `a big fish bounces the bubble off (${JSON.stringify(s)})`);
  // fragile little reef fish (camera-only for the net) fit in a bubble
  await parkFloor(p, 2000, 80);
  const frag = await E(p, () => { const d = Game.dive; d._spawnBig(24); const g = d.big[d.big.length - 1]; d.bub.charging = true; d.bub.k = 0.6; d.bubbleRelease(); const bb = d.bub.list[0]; g.x = bb.x; g.y = bb.y - 100; g.by = g.y; g.sp = 0; return g.f.id; });
  for (let i = 0; i < 30; i++) { await p.waitForTimeout(150); await E(p, () => Game.dive.bub.list.some(b => b.strug) && Game.dive.bubbleTopUp()); if (await E(p, id => Game.dive.bag.some(f => f.id === id), frag)) break; } // V5-O: a rare one wriggles — top it up
  ok(await E(p, id => Game.dive.bag.some(f => f.id === id && f.def.name === '草海马'), frag), 'a fragile 草海马 (net can\'t take it) is carried home in a bubble');
  // surface: the bag goes to the basket; condition bonus on price and mood
  await E(p, () => { const d = Game.dive; d.cat.y = 20; d.cat.vy = -50; });
  await p.waitForTimeout(500);
  s = await E(p, () => {
    const gs = Game.state, f = gs.basket.find(f => f.bubbled && f.def.tankable); if (!f) return { none: true, basket: gs.basket.length };
    const pr = getSellPrice(f); f.bubbled = false; const base = getSellPrice(f); f.bubbled = true;
    const idx = gs.basket.indexOf(f); Game.toTank(idx);
    return { pr, base, tank: gs.tankFish.includes(f), mood: f.mood, mt: Aquarium.moodTarget(gs, f, 0) - (f.bubbled = false, Aquarium.moodTarget(gs, f, 0)), name: f.def.name };
  });
  await E(p, () => { const f = Game.state.tankFish[Game.state.tankFish.length - 1]; f.bubbled = true; });
  ok(!s.none && s.pr > s.base, `bubbled fish sell better (${s.base} → ${s.pr} coins, ${s.name})`);
  ok(s.tank && s.mood === 100 && s.mt > 0, `into the tank in perfect mood (${s.mood}), lasting mood bonus +${s.mt}`);
  // Lv2 after enough catches
  await E(p, () => { const st = BubbleSkill.st(); st.catches = BUB.lv2At - 1; BubbleSkill.addCatch(1); });
  ok(await E(p, () => BubbleSkill.lv() === 2), `Lv2 after ${8} bubble catches`);
  ok(await E(p, () => Game.dive._bubR(1) > BubbleSkill.cfg(1).rMax && Game.dive._bubCost(1) < BubbleSkill.cfg(1).o2[0] + BubbleSkill.cfg(1).o2[1]), 'Lv2: bigger bubbles, cheaper oxygen');
  // Lv3 follow-up: 鲸婆婆 calls you back after 20 catches
  await E(p, () => { const st = BubbleSkill.st(); st.catches = BUB.lv3At - 1; BubbleSkill.addCatch(1); });
  ok(await E(p, () => BubbleSkill.st().stage === 'spiral'), `after ${20} catches 鲸婆婆 has a follow-up lesson`);
  await E(p, () => { const d = Game.dive; d.cat.y = 100; d._tryCharge(); d.wg.met = false; const g = d.wg; d.cat.x = g.x - 220; d.cat.y = g.y + 60; d.cat.inv = 99; });
  for (let i = 0; i < 40 && !(await E(p, () => StoryTalk.open())); i++) await p.waitForTimeout(250);
  await finishTalk(p);
  ok(await E(p, () => BubbleSkill.lv() === 3 && BubbleSkill.st().stage === 'master' && !!Game.state.achievements.v4_bub_master), '泡泡螺旋 learned: Lv3 + achievement 泡泡大师');
  // Lv3 spiral: hold B past full until gold → a curtain wraps several fish
  await parkFloor(p, 2300, 70);
  await E(p, () => { const d = Game.dive; d.gear.net = 5; d.o2 = d.o2Max; d.cat.inv = 99; });
  await p.keyboard.down('KeyB'); await p.waitForTimeout(2200);
  ok(await E(p, () => Game.dive.bub.spiralReady), 'Lv3: holding past full turns the ring gold (spiral ready)');
  await shot(p, 'd_09_spiral_ready');
  await E(p, () => {
    const d = Game.dive, cx = d.cat.x + BUB.spiralR, cy = d.cat.y - 40; let n = 0;
    for (const o of d.fish) { if (n >= 3) break; if (o.f.def.size.w > 92) continue; o.f.birthScale = 0.6; o.f.age = 0; o.x = cx + (n - 1) * 60; o.y = cy - 30 - n * 20; o.fy = o.y; o.sp = 0; o.vx = 0.01; o.flee = 0; o.home = o.x; n++; }
  });
  await p.keyboard.up('KeyB');
  await p.waitForTimeout(900);
  await shot(p, 'd_10_spiral');
  ok(await E(p, () => !!Game.dive.bub.spiral || Game.dive.bub.curtain.length > 10), 'releasing starts the bubble spiral (curtain of bubbles)');
  for (let i = 0; i < 30; i++) { await p.waitForTimeout(150); if (await E(p, () => !Game.dive.bub.spiral && !Game.dive.bub.list.length)) break; }
  s = await E(p, () => ({ bag: Game.dive.bag.length, bubbled: Game.dive.bag.filter(f => f.bubbled).length, spirals: BubbleSkill.st().spirals }));
  ok(s.bubbled >= 2 && s.spirals === 1, `the spiral wrapped several fish at once (${JSON.stringify(s)})`);
  // save / load + old save
  const sv = await E(p, () => {
    const d = Game.dive; d.cat.y = 20; d._endDive(true);
    const f = Game.state.basket.find(f => f.bubbled), id = f && f.id;
    SaveSystem.save(3, 'bub', Game.state); const raw = SaveSystem.load(3).data.skills;
    Game.loadSave(3); const a = BubbleSkill.st(), fb = Game.state.basket.find(x => x.id === id);
    const all = SaveSystem.getAll(); delete all[3].data.skills; for (const x of all[3].data.basket) delete x.bubbled; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(3); const o = BubbleSkill.st(); SaveSystem.delete(3);
    return { saved: raw && raw.bubble && raw.bubble.lv, lv: a.lv, catches: a.catches, fish: !!(fb && fb.bubbled), old: { stage: o.stage, lv: o.lv, unlocked: o.unlocked }, oldFish: Game.state.basket.some(x => x.bubbled) };
  });
  ok(sv.saved === 3 && sv.lv === 3 && sv.catches >= 20 && sv.fish, `skill + bubbled fish saved and loaded (${JSON.stringify(sv)})`);
  ok(sv.old.stage === 'none' && sv.old.lv === 0 && !sv.old.unlocked && !sv.oldFish, 'an old save without skills loads with defaults');
  ok(!errs.length, 'desktop: no page errors ' + errs.join(' | '));
  await ctx.close();
}

async function phone(b) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await boot(p);
  await diveOcean(p);
  // calf rescue on the phone: tap the net
  await E(p, () => { const d = Game.dive, k = d.wg.calf; d.cat.x = k.x + 20; d.cat.y = k.y - 95; d.cat.vx = d.cat.vy = 0; d.cat.inv = 99; d.jellies.forEach(j => { j.x = -9999; }); });
  await p.waitForTimeout(600);
  const cv = await p.locator('#game-canvas').boundingBox();
  const netAt = () => E(p, () => { const d = Game.dive, k = d.wg.calf, c = d.cam; return { x: (k.x - c.x) * c.z + d.W / 2, y: (k.y - c.y) * c.z + d.H / 2 }; }); // the camera may still be settling: aim at each tap
  let tp = null;
  for (let i = 0; i < 2; i++) { tp = await netAt(); await p.touchscreen.tap(cv.x + tp.x, cv.y + tp.y); await p.waitForTimeout(350); }
  const tapDbg = await E(p, ({ x, y }) => { const d = Game.dive, el = document.elementFromPoint(x, y); return { scene: Game.scene, cuts: d && d.wg && d.wg.calf.cuts, charged: d && d.charged, paused: d && d._paused(), el: el && (el.id || el.className), cat: d && [Math.round(d.cat.x), Math.round(d.cat.y)], tap: d && d._tapLog }; }, { x: cv.x + tp.x, y: cv.y + tp.y });
  ok(tapDbg.cuts === 2, 'phone: tapping the ghost net snips it ' + JSON.stringify(tapDbg));
  await shot(p, 'p_01_calf');
  for (let i = 0; i < 5 && await E(p, () => Game.dive.wg.calf.tangled); i++) { await E(p, () => { const d = Game.dive, k = d.wg.calf; d.cat.x = k.x + 20; d.cat.y = k.y - 95; }); await realClick(p, '.dv-btn-act', true); await p.waitForTimeout(250); }
  ok(await E(p, () => BubbleSkill.st().stage === 'photos'), 'phone: calf freed with the 剪网 button');
  await p.waitForTimeout(1500);
  await shot(p, 'p_02_rescue_talk');
  await finishTalk(p, true);
  await E(p, () => { for (const t of [2, 4, 6, 24, 39]) GameBus.emit('dive:photo', t, false); const d = Game.dive, g = d.wg; d.cat.x = g.x - 200; d.cat.y = g.y + 60; });
  await p.waitForTimeout(3000);
  await shot(p, 'p_03_teach');
  for (let i = 0; i < 24 && !(await E(p, () => StoryTalk.open())); i++) await p.waitForTimeout(250);
  await E(p, () => StoryTalk.skip()); await p.waitForTimeout(800);
  await shot(p, 'p_04_teach_talk');
  await finishTalk(p, true);
  ok(await E(p, () => BubbleSkill.unlocked()), 'phone: skill learned');
  // the button fits on screen and doesn't overlap the others
  const lay = await E(p, () => {
    const r = e => e.getBoundingClientRect(), bb = r(document.querySelector('.dv-btn-bub'));
    const others = [...document.querySelectorAll('.dv-actions .dv-btn:not(.dv-btn-bub):not(.hidden)')].map(r);
    const over = others.some(o => !(o.right <= bb.left || o.left >= bb.right || o.bottom <= bb.top || o.top >= bb.bottom));
    return { inside: bb.left >= 0 && bb.right <= innerWidth && bb.bottom <= innerHeight && bb.width > 40, over, w: bb.width };
  });
  ok(lay.inside && !lay.over, `phone: 泡泡 button on screen, not overlapping other buttons (${JSON.stringify(lay)})`);
  // too high on the phone
  await parkFloor(p, 2000, 600);
  await p.waitForTimeout(200);
  const cdp = await ctx.newCDPSession(p);
  let h = await holdBub(p, 0, cdp); await p.waitForTimeout(300);
  ok(await E(p, () => !Game.dive.bub.charging && Game.dive.bub.bandT > 0), 'phone: too high → hint, no charging');
  await shot(p, 'p_05_too_high');
  await h.release(); await p.waitForTimeout(200);
  // charge with a finger, a fish above
  await parkFloor(p, 2000, 80);
  await p.waitForTimeout(250);
  h = await holdBub(p, 0, cdp);
  ok(h.top, 'phone: 泡泡 button under the finger');
  await p.waitForTimeout(1100);
  ok(await E(p, () => Game.dive.bub.charging && Game.dive.bub.k > 0.5), 'phone: touch-hold charges');
  await shot(p, 'p_06_charging');
  const o2 = await E(p, () => Game.dive.o2);
  await h.release(); await p.waitForTimeout(60);
  ok(await E(p, o => Game.dive.bub.list.length === 1 && Game.dive.o2 < o - 2, o2), 'phone: release blows a bubble, costs oxygen');
  await E(p, () => { const d = Game.dive, bb = d.bub.list[0], o = d.fish.find(o => o.f.def.size.w <= 90 && !o.f.def.stackable) || d.fish[0]; o.f.birthScale = 0.6; o.f.age = 0; o.x = bb.x; o.y = bb.y - 100; o.fy = o.y; o.sp = 0; o.vx = 0.01; o.flee = 0; });
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(100); if (await E(p, () => Game.dive.bub.list.some(b => b.o))) break; }
  await topUp(p, true); // V5-O
  await p.waitForTimeout(250);
  await shot(p, 'p_07_bubble_fish');
  for (let i = 0; i < 25; i++) { await p.waitForTimeout(150); if (await E(p, () => Game.dive.bag.length > 0)) break; }
  ok(await E(p, () => Game.dive.bag.length === 1 && Game.dive.bag[0].bubbled), 'phone: the bubble brings the fish into the bag');
  // spiral on the phone
  await E(p, () => { const s = BubbleSkill.st(); s.lv = 3; s.stage = 'master'; });
  await parkFloor(p, 2300, 70);
  await E(p, () => { const d = Game.dive; d.gear.net = 5; d.o2 = d.o2Max; });
  h = await holdBub(p, 0, cdp); await p.waitForTimeout(2200);
  await E(p, () => { const d = Game.dive, cx = d.cat.x + BUB.spiralR, cy = d.cat.y - 40; let n = 0; for (const o of d.fish) { if (n >= 3) break; if (o.f.def.size.w > 92) continue; o.f.birthScale = 0.6; o.f.age = 0; o.x = cx + (n - 1) * 50; o.y = cy - 30 - n * 15; o.fy = o.y; o.sp = 0; o.vx = 0.01; o.flee = 0; o.home = o.x; n++; } });
  await h.release(); await p.waitForTimeout(1000);
  await shot(p, 'p_08_spiral');
  for (let i = 0; i < 30; i++) { await p.waitForTimeout(150); if (await E(p, () => !Game.dive.bub.spiral && !Game.dive.bub.list.length)) break; }
  ok(await E(p, () => Game.dive.bag.filter(f => f.bubbled).length >= 3), 'phone: spiral wraps several fish');
  // quest log skill card
  await E(p, () => { const d = Game.dive; d.cat.y = 20; }); await p.waitForTimeout(400);
  await E(p, () => UIManager.openPanel('quest')); await p.waitForTimeout(500);
  await E(p, () => document.querySelector('.bub-ql')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
  ok(await E(p, () => /泡泡网 Lv3/.test(document.querySelector('.bub-ql')?.innerText || '')), 'phone: quest log shows the 泡泡网 skill card at Lv3');
  await shot(p, 'p_09_questlog');
  ok(!errs.length, 'phone: no page errors ' + errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.env.BUB_ONLY ? process.env.BUB_ONLY.split(',') : null;
  for (const [k, fn] of Object.entries({ desktop, phone })) if (!only || only.includes(k)) {
    try { await fn(b); } catch (e) { ok(false, `${k} crashed: ${e.message}`); }
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
