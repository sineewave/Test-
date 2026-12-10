// V4-D playtest: wardrobe (outfits in home / fishing / dive), photo mode + album (+ 保存到手机), daily requests, save / old-save load.
// Usage: node tools/playtests/life/playtest.js [outDir]   (desktop 1440×900 and phone 390×844 iPhone UA, deviceScaleFactor 2)
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.argv[2] || path.resolve(ROOT, '.smoke/playtests/life')).replace(/\/?$/, '/');
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await p.evaluate(() => { try { localStorage.removeItem('aquaworld_album_v1'); } catch (e) { /* */ } Album._cache = null; });
  await p.evaluate(() => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(p, 900);
  await p.evaluate(() => { UIManager.p5CloseModal(true); document.querySelectorAll('.notification').forEach(n => n.remove()); });
}
/** Click the centre of the first element matching sel, after checking it is the top element there. */
async function realClick(p, sel, touch) {
  const loc = p.locator(sel).first();
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const box = await loc.boundingBox(); if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await p.evaluate(({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
const spyReset = p => p.evaluate(() => {
  if (!window.__v4dSpy) { const h = Cat.HOOKS.head, b = Cat.HOOKS.body; window.__v4dSpy = {}; Cat.HOOKS.head = (ctx, look, o, cur) => { const k = `${Game.scene}:${cur.pose}:head:${look.hat ? look.hat.id : '-'}`; __v4dSpy[k] = (__v4dSpy[k] || 0) + 1; return h(ctx, look, o, cur); }; Cat.HOOKS.body = (ctx, kind, look, br, t) => { const k = `${Game.scene}:${kind}:body:${look.bodyItem ? look.bodyItem.id : '-'}`; __v4dSpy[k] = (__v4dSpy[k] || 0) + 1; return b(ctx, kind, look, br, t); }; }
  for (const k of Object.keys(__v4dSpy)) delete __v4dSpy[k];
});
const spy = p => p.evaluate(() => Object.assign({}, window.__v4dSpy));
const has = (s, re) => Object.keys(s).some(k => re.test(k) && s[k] > 0);

async function run(b, name, phone) {
  const ctx = await b.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); });
  await boot(p);
  const tag = s => `${name}: ${s}`;

  /* ---------- wardrobe ---------- */
  const st0 = await p.evaluate(() => ({ straw: Wardrobe.owned('straw'), bell: Wardrobe.owned('bell'), captain: Wardrobe.owned('captain'), n: WARDROBE_ITEMS.length, hat: Wardrobe.w().hat }));
  ok(st0.straw && st0.bell && !st0.captain && st0.n >= 15 && st0.hat === null, tag(`new game: starters owned, nothing worn, ${st0.n} items`));
  await p.evaluate(() => Game.switchScene('home')); await W(p, 700);
  ok(await realClick(p, '#v4d-dock [data-a="wardrobe"]', phone), tag('home dock 衣柜 button is clickable'));
  await W(p, 600);
  ok(await p.evaluate(() => UIManager.active === 'wardrobe' && !!document.querySelector('#panel-wardrobe .v4w-stage')), tag('wardrobe panel opens with the preview stage'));
  ok(await realClick(p, '#panel-wardrobe .v4w-card[data-id="straw"]', phone), tag('straw hat card is clickable'));
  await W(p, 300);
  await p.evaluate(() => WardrobeUI.setTab('acc')); await W(p, 300);
  await realClick(p, '#panel-wardrobe .v4w-card[data-id="bell"]', phone); await W(p, 300);
  const worn = await p.evaluate(() => ({ hat: Wardrobe.w().hat, acc: Wardrobe.w().acc }));
  ok(worn.hat === 'straw' && worn.acc === 'bell', tag(`equipped straw hat + bell collar (${JSON.stringify(worn)})`));
  await p.screenshot({ path: OUT + name + '-wardrobe.png' });
  // buy the fishing vest in the shop's 服饰 tab
  await p.evaluate(() => { UIManager.closePanel(); Game.state.coins = 5000; Game.switchScene('shop'); UIManager.setShopTab('v4wear'); }); await W(p, 700);
  ok(await realClick(p, '#shop-shelves button[onclick="Wardrobe.buy(\'vest\')"]', phone), tag('shop 服饰 tab: buy button for 钓鱼背心'));
  await W(p, 300);
  ok(await p.evaluate(() => Wardrobe.owned('vest') && Game.state.coins === 5000 - 380), tag('vest bought for 380 coins'));
  await p.screenshot({ path: OUT + name + '-shop-wear.png' });
  await p.evaluate(() => Wardrobe.equip('vest'));
  // festival / achievement unlocks
  await p.evaluate(() => GameBus.emit('festival:join', { id: 'sakura' })); await W(p, 1300);
  ok(await p.evaluate(() => Wardrobe.owned('sakura') && Wardrobe.owned('kimono')), tag('joining the sakura festival unlocks 樱花发饰 + 樱花春衫'));
  await p.evaluate(() => { for (let i = 1; i <= 16; i++) Game.state.collection[i] = Game.state.collection[i] || 1; Wardrobe.check(true); });
  ok(await p.evaluate(() => Wardrobe.owned('glasses')), tag('15 codex species unlock 圆框眼镜'));

  // outfits seen in home, fishing and dive (draw hooks called with the worn items)
  await spyReset(p);
  await p.evaluate(() => Game.switchScene('home')); await W(p, 900);
  let s = await spy(p);
  ok(has(s, /^home:\w+:head:straw$/) && has(s, /^home:\w+:body:vest$/), tag('home: cat drawn with straw hat + vest'));
  await p.screenshot({ path: OUT + name + '-outfit-home.png' });
  await spyReset(p);
  await p.evaluate(() => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); }); await W(p, 900);
  s = await spy(p);
  ok(has(s, /^fishing:fish:head:straw$/) && has(s, /^fishing:sit:body:vest$/), tag('fishing: cat drawn with straw hat + vest'));
  await p.screenshot({ path: OUT + name + '-outfit-fishing.png' });
  // ice fishing: the knit hat + scarf win over the wardrobe hat / accessory, clothes stay
  const ice = await p.evaluate(() => { const o = IceFish.on; IceFish.on = () => true; try { const L = Wardrobe.look('fishing', Game.fishing); return { hat: !!L.hat, acc: !!L.acc, body: !!L.body }; } finally { IceFish.on = o; } });
  ok(!ice.hat && !ice.acc && ice.body, tag('ice fishing: wardrobe hat / accessory step aside, clothes stay'));
  await spyReset(p);
  await p.evaluate(() => { Game.state.unlockedZones = FISHING_ZONES.map(z => z.id); Game.goDive && Game.goDive('coastal'); }); await W(p, 2400);
  s = await spy(p);
  ok(await p.evaluate(() => Game.scene === 'dive') && has(s, /^dive:swim:head:straw$/), tag('dive: the hat stays on underwater'));
  await p.evaluate(() => { UIManager.p5CloseModal?.(true); document.querySelectorAll('.story-bubble,#story-bubble').forEach(n => n.classList.add('hidden')); });
  await p.screenshot({ path: OUT + name + '-outfit-dive.png' });

  /* ---------- daily requests (set a known list) ---------- */
  await p.evaluate(() => {
    Game.switchScene('home');
    Dailies.debug.set([
      { id: 't-0', kind: 'catch', npc: 'octopus', type: 1, goal: 2, cur: 0, done: false, text: '帮章鱼店长钓 2 条金鱼', coins: 100, pts: 3 },
      { id: 't-1', kind: 'photo', npc: 'turtle', photo: 'tank', goal: 1, cur: 0, done: false, text: '在鱼缸前拍一张照片', coins: 90, pts: 3, item: { item: 'lucky_bait', n: 1 } },
      { id: 't-2', kind: 'deliver', npc: 'captain', type: 1, goal: 1, cur: 0, done: false, text: '送一条金鱼给铁钩船长', coins: 120, pts: 3 },
    ]);
  });
  /* ---------- photo mode + album ---------- */
  await p.evaluate(() => Game.switchScene('tank')); await W(p, 900);
  ok(await realClick(p, '#v4d-dock [data-a="camera"]', phone), tag('tank: camera button is clickable'));
  await W(p, 500);
  ok(await p.evaluate(() => PhotoMode.on && document.body.classList.contains('v4d-photo') && getComputedStyle(document.getElementById('menu-bar')).visibility === 'hidden'), tag('photo mode hides the HUD'));
  await realClick(p, '#v4d-photo [data-f="mono"]', phone); await realClick(p, '#v4d-photo [data-fr="film"]', phone); await W(p, 300);
  ok(await p.evaluate(() => PhotoMode.filter === 'mono' && PhotoMode.frameId === 'film' && Game.canvas.style.filter.includes('grayscale')), tag('filter + frame chips (live CSS preview)'));
  await p.screenshot({ path: OUT + name + '-photomode.png' });
  const before = await p.evaluate(() => Album.count());
  ok(await realClick(p, '#v4d-photo .v4p-shutter', phone), tag('shutter is clickable'));
  await W(p, 600);
  const shot = await p.evaluate(() => { const ph = Album.list()[0]; return { n: Album.count(), kind: ph && ph.kind, scene: ph && ph.scene, len: ph ? ph.src.length : 0, jpeg: ph && ph.src.startsWith('data:image/jpeg'), w: ph && ph.w, stored: (localStorage.getItem('aquaworld_album_v1') || '').length }; });
  ok(shot.n === before + 1 && shot.jpeg && shot.scene === 'tank' && shot.w <= 720 && shot.len < 400000 && shot.stored > 1000, tag(`photo stored in the album (${Math.round(shot.len / 1024)} KB, ${shot.w}px)`));
  ok(await p.evaluate(() => Dailies.list().find(r => r.id === 't-1').done), tag('daily 「在鱼缸前拍一张照片」 completed by the photo'));
  await p.screenshot({ path: OUT + name + '-photo-taken.png' });
  // 保存到手机 from the post-shot card
  if (!phone) {
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await realClick(p, '#v4d-photo .v4p-card [data-a="save"]', phone);
    const d = await dl;
    ok(!!d && /\.jpg$/.test(d.suggestedFilename()), tag(`desktop 保存到手机 downloads a .jpg (${d && d.suggestedFilename()})`));
    if (d) { const fp = await d.path(); ok(!!fp && require('fs').statSync(fp).size > 5000, tag('downloaded file has image data')); }
  } else {
    await realClick(p, '#v4d-photo .v4p-card [data-a="save"]', phone); await W(p, 600);
    ok(await p.evaluate(() => { const lb = document.getElementById('v4d-lightbox'); return !!(lb && !lb.classList.contains('hidden') && lb.querySelector('.v4l-img') && lb.querySelector('.v4l-ios')); }), tag('iOS 保存到手机: big image with the long-press hint'));
    await p.screenshot({ path: OUT + name + '-ios-save.png' });
    await p.evaluate(() => AlbumUI.closeLightbox());
  }
  await realClick(p, '#v4d-photo [data-a="close"]', phone); await W(p, 300);
  ok(await p.evaluate(() => !PhotoMode.on && !document.body.classList.contains('v4d-photo') && !Game.canvas.style.filter), tag('photo mode exits cleanly'));
  // a second photo at home (for delete)
  await p.evaluate(() => { Game.switchScene('home'); }); await W(p, 600);
  await p.evaluate(() => { PhotoMode.enter(); PhotoMode.setFrame('polaroid'); PhotoMode.setFilter('warm'); PhotoMode.shoot(); PhotoMode.exit(); });
  await W(p, 300);
  await realClick(p, '#v4d-dock [data-a="album"]', phone); await W(p, 700);
  const cards = await p.evaluate(() => document.querySelectorAll('#panel-album .v4a-card').length);
  ok(cards === 2, tag(`album panel lists the photos (${cards})`));
  await p.screenshot({ path: OUT + name + '-album.png' });
  ok(await realClick(p, '#panel-album .v4a-card', phone), tag('album card opens the big view'));
  await W(p, 400);
  ok(await p.evaluate(() => !!document.querySelector('#v4d-lightbox:not(.hidden) .v4l-img')), tag('lightbox shows the photo'));
  await p.screenshot({ path: OUT + name + '-lightbox.png' });
  if (!phone) {
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await realClick(p, '#v4d-lightbox [data-a="save"]', phone);
    ok(!!(await dl), tag('album big view 保存到手机 downloads'));
  }
  await realClick(p, '#v4d-lightbox [data-a="del"]', phone); await W(p, 150);
  await realClick(p, '#v4d-lightbox [data-a="del"]', phone); await W(p, 400);
  ok(await p.evaluate(() => Album.count() === 1 && document.querySelectorAll('#panel-album .v4a-card').length === 1), tag('delete (tap twice) removes the photo'));
  await p.evaluate(() => UIManager.closePanel()); await W(p, 400);

  /* ---------- dailies via GameBus 'catch' + deliver on the board ---------- */
  const coins0 = await p.evaluate(() => Game.state.coins);
  await p.evaluate(() => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); }); await W(p, 500);
  await p.evaluate(() => { for (let i = 0; i < 2; i++) { const f = new Fish(1, 'wild'); f.birthScale = 0.6; f.lengthCm = 12; f.weightKg = 0.1; Game.fishing._commitCatch(f); } });
  await W(p, 300);
  const dc = await p.evaluate(() => ({ r: Dailies.list().find(x => x.id === 't-0'), coins: Game.state.coins, done: V4Life.ensure().stats.dailies }));
  ok(dc.r.done && dc.r.cur === 2 && dc.coins >= 100 && dc.done >= 2, tag(`catch request completes via GameBus 'catch' (+coins, ${dc.done} done)`));
  void coins0;
  await p.evaluate(() => { Game.fishing._cancelAll?.(); Game._onTrip = false; Game.switchScene('city'); }); await W(p, 900);
  await p.evaluate(() => { const f = new Fish(1, 'wild'); Game.state.basket.push(f); });
  ok(await realClick(p, '#v4d-board-btn', phone), tag('town 每日委托 board button is clickable'));
  await W(p, 700);
  ok(await p.evaluate(() => UIManager.active === 'dailies' && document.querySelectorAll('#panel-dailies .v4b-card').length === 3), tag('request board lists 3 cards'));
  await p.screenshot({ path: OUT + name + '-board.png' });
  ok(await realClick(p, '#panel-dailies [data-deliver="t-2"]', phone), tag('交付 button is clickable'));
  await W(p, 500);
  ok(await p.evaluate(() => Dailies.list().every(r => r.done) && !Game.state.basket.some(f => f.type === 1)), tag('deliver request completes and takes the fish'));
  await p.screenshot({ path: OUT + name + '-board-done.png' });
  await p.evaluate(() => UIManager.openPanel('quest')); await W(p, 600);
  ok(await p.evaluate(() => /今日委托/.test(UIManager._c('quest').textContent)), tag('quest log shows 今日委托'));
  await p.evaluate(() => UIManager.closePanel()); await W(p, 300);
  // a real new day generates fresh requests scaled to the zones
  const gen = await p.evaluate(() => { const d = Dailies.debug.regen(Game.state.clock.day + 1); return d.list.map(r => ({ k: r.kind, t: r.text, c: r.coins, n: r.npc })); });
  ok(gen.length >= 2 && gen.length <= 3 && gen.every(r => r.t && r.c > 0 && NPCS_OK(r.n)), tag(`new day: ${gen.length} fresh requests (${gen.map(r => r.t).join(' / ')})`));
  // dailies milestone → 海盗头巾
  ok(await p.evaluate(() => { Wardrobe.check(true); return Wardrobe.owned('bandana'); }), tag('3 finished requests unlock 海盗头巾'));

  /* ---------- save / load + old v3 save ---------- */
  await p.evaluate(() => { Wardrobe.equip('bandana'); Game._autosave(); Game.loadSave(1); }); await W(p, 1500);
  const ld = await p.evaluate(() => ({ hat: Wardrobe.w().hat, body: Wardrobe.w().body, vest: Wardrobe.owned('vest'), n: Dailies.list().length, stats: V4Life.ensure().stats.dailies }));
  ok(ld.hat === 'bandana' && ld.body === 'vest' && ld.vest && ld.n >= 2 && ld.stats >= 3, tag(`save → load keeps outfits, requests and counters (${JSON.stringify(ld)})`));
  await p.evaluate(() => { const all = SaveSystem.getAll(); const d = all[1].data; delete d.life; d.version = 3; all[2] = { name: 'v3', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(2); });
  await W(p, 1500);
  const old = await p.evaluate(() => ({ straw: Wardrobe.owned('straw'), vest: Wardrobe.owned('vest'), hat: Wardrobe.w().hat, n: Dailies.list().length, life: !!Game.state.life }));
  ok(old.life && old.straw && !old.vest && old.hat === null && old.n >= 2, tag(`old v3 save (no life block) loads with defaults (${JSON.stringify(old)})`));
  await p.evaluate(() => { Game.switchScene('home'); UIManager.p5CloseModal?.(true); }); await W(p, 800);

  ok(errs.length === 0, tag('no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : '')));
  await ctx.close();
}
function NPCS_OK(n) { return ['octopus', 'turtle', 'captain', 'otter'].includes(n); }

(async () => {
  const b = await chromium.launch();
  try { await run(b, 'desktop', false); await run(b, 'phone', true); }
  catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} FAIL` : '\nALL LIFE CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
