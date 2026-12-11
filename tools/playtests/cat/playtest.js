// V4-R playtest: the new 团子 (4B 雨夜蓝斗篷·小渔夫) everywhere.
// Checks (desktop 1440×900 and phone 390×844 @2): every scene draws the new cat without errors, the coat picker
// on a new game, the coat persists through save/load, every wardrobe item renders, the lantern lights at night,
// expressions switch on bite / fight / escape / catch, and an old save (no coat) loads as 纯白.
// Usage: node tools/playtests/cat/playtest.js [outDir]     (screenshots: .smoke/playtests/cat/ by default)
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.argv[2] || path.resolve(ROOT, '.smoke/playtests/cat')).replace(/\/?$/, '/');
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, a) => p.evaluate(fn, a);
const clean = p => E(p, () => { UIManager.p5CloseModal?.(true); document.querySelectorAll('.notification').forEach(n => n.remove()); document.querySelectorAll('#story-bubble').forEach(n => n.classList.add('hidden')); });
async function realClick(p, sel, touch) {
  const loc = p.locator(sel).first(); await loc.scrollIntoViewIfNeeded().catch(() => {});
  const box = await loc.boundingBox(); if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await E(p, ({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
/** Record every Cat.draw: scene, pose, expression, lantern lit. */
const spy = p => E(p, () => { window.__cat = []; Cat.onDraw = (o, L) => { if (__cat.length < 400) __cat.push({ scene: L.scene, pose: L.pose, expr: L.expr, lit: L.lit, coat: L.coat, look: L.look }); }; });
const seen = p => E(p, () => { const a = window.__cat || []; window.__cat = []; return a; });
const catPx = (p, sel = '#game-canvas') => E(p, () => { const L = Cat.lastLantern; return L ? { x: Math.round(L.x), y: Math.round(L.y) } : null; });

async function run(b, name, phone) {
  const ctx = await b.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || /Cat\.draw/.test(m.text())) && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); });
  const tag = s => `${name}: ${s}`, shot = n => p.screenshot({ path: OUT + `${name}_${n}.png` });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => { localStorage.removeItem('aquaworld_saves'); });

  /* ---------- new game: the coat picker on the naming card ---------- */
  await E(p, () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; UIManager.openLetters({ naming: true, first: true }); });
  await W(p, 700);
  const n0 = await E(p, () => ({ n: document.querySelectorAll('#p5-modal .lt-coat').length, on: document.querySelector('#p5-modal .lt-coat.on')?.dataset.coat, coat: Game.state.player.coat }));
  ok(n0.n === 4 && n0.on === 'white' && n0.coat === 'white', tag(`naming card shows 4 coats, 纯白 preselected (${JSON.stringify(n0)})`));
  await shot('01_coat_picker');
  for (const c of ['tabby', 'cow', 'calico']) {
    ok(await realClick(p, `#p5-modal .lt-coat[data-coat="${c}"]`, phone), tag(`coat ${c} button is the top element`));
    await W(p, 250);
    ok(await E(p, c => Game.state.player.coat === c && document.querySelector('#p5-modal .lt-coat.on')?.dataset.coat === c, c), tag(`picking ${c} updates gs.player.coat + the selection`));
  }
  await shot('02_coat_picker_calico');
  await realClick(p, '#p5-modal .lt-coat[data-coat="tabby"]', phone); await W(p, 200);
  await realClick(p, '#p5-modal .lt-go', phone); await W(p, 400);
  await clean(p);
  ok(await E(p, () => Game.state.player.coat === 'tabby'), tag('coat chosen on the naming card sticks (橘色虎斑)'));

  /* ---------- coat persists through save / load; an old save loads as 纯白 ---------- */
  const per = await E(p, () => { Game.save(2); Game.state.player.coat = 'white'; Game.loadSave(2); return Game.state.player.coat; });
  ok(per === 'tabby', tag(`coat persists through save + load (${per})`));
  await clean(p);
  const old = await E(p, () => { const all = SaveSystem.getAll(); const d = all[2].data; delete d.player.coat; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(2); return Game.state.player.coat; });
  ok(old === 'white', tag(`an old save without a coat loads as 纯白 (${old})`));
  await clean(p);
  await E(p, () => { Game.state.player.coat = 'white'; });

  /* ---------- every scene draws the new cat ---------- */
  await spy(p);
  await E(p, () => { window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny'; Game.state.clock.minute = 600; Game.switchScene('home'); });
  await W(p, 900); await clean(p);
  let s = await seen(p);
  ok(s.some(r => r.scene === 'home') && !errs.length, tag(`home draws the cat (${[...new Set(s.map(r => r.pose))].join(',')})`));
  await shot('03_home');
  // home walking (true side profile)
  await E(p, () => Game.home && Game.home.walkTo && Game.home.walkTo(200)); await W(p, 350);
  s = await seen(p); ok(s.some(r => r.scene === 'home' && r.pose === 'walk'), tag('home: walking pose (side profile)'));
  await shot('04_home_walk');
  // night at home: the lantern glows
  await E(p, () => { Game.state.clock.minute = 1260; }); await W(p, 600);
  s = await seen(p); ok(s.some(r => r.scene === 'home' && r.lit) && await E(p, () => GameEvents.isNight()), tag('night at home: the lantern is lit'));
  await shot('05_home_night_lantern');
  await E(p, () => { Game.state.clock.minute = 600; });

  /* ---------- fishing dock: expressions on bite / fight / escape / catch ---------- */
  await E(p, () => { Game.state.unlockedZones = FISHING_ZONES.map(z => z.id); Game.state.currentZone = 'river'; Game.state.stamina = 100; Game.switchScene('fishing'); });
  await W(p, 900); await clean(p); await seen(p);
  await shot('06_fishing_idle');
  await E(p, () => { const f = Game.fishing; f._cast(); });
  await W(p, 600);
  await E(p, () => { const f = Game.fishing; for (let i = 0; i < 3000 && (f.state === 'wait' || f.state === 'cast'); i++) { f._noticeAt = 0; f.update(0.05); } });
  for (let i = 0; i < 80 && await E(p, () => Game.fishing.state !== 'bite'); i++) await W(p, 60);
  await W(p, 120);
  ok(await E(p, () => Game.fishing.state === 'bite' && Cat.last.expr === 'surprise'), tag(`bite → 惊讶 (${await E(p, () => Game.fishing.state + '/' + Cat.last.expr)})`));
  await shot('07_fishing_bite');
  await E(p, () => Game.fishing._hook()); await W(p, 500);
  ok(await E(p, () => Game.fishing.state === 'fight' && Cat.last.expr === 'serious'), tag(`reeling → 认真 (${await E(p, () => Game.fishing.state + '/' + Cat.last.expr)})`));
  await shot('08_fishing_fight');
  await E(p, () => { Game.fishing.fight.result = 'shake'; }); await W(p, 400);
  ok(await E(p, () => Game.fishing.state === 'lost' && Cat.last.expr === 'sad'), tag(`the fish escapes → 委屈 (${await E(p, () => Game.fishing.state + '/' + Cat.last.expr)})`));
  await shot('09_fishing_escape');
  for (let i = 0; i < 60 && await E(p, () => Game.fishing.state !== 'idle'); i++) await W(p, 80);
  for (let k = 0; k < 4 && await E(p, () => Game.fishing.state !== 'fight'); k++) {
    await E(p, () => { const f = Game.fishing; f._catSadUntil = 0; if (f.state === 'idle') f._cast(); });
    await W(p, 700);
    await E(p, () => { const f = Game.fishing; for (let i = 0; i < 3000 && (f.state === 'wait' || f.state === 'cast'); i++) { f._noticeAt = 0; f.update(0.05); } });
    for (let i = 0; i < 80 && await E(p, () => !['bite', 'idle'].includes(Game.fishing.state)); i++) await W(p, 60);
    await E(p, () => { if (Game.fishing.state === 'bite') Game.fishing._hook(); }); await W(p, 300);
    for (let i = 0; i < 40 && await E(p, () => !['fight', 'idle'].includes(Game.fishing.state)); i++) await W(p, 60);
  }
  await E(p, () => { if (Game.fishing.fight) Game.fishing.fight.result = 'land'; }); await W(p, 300);
  ok(await E(p, () => Game.fishing.state === 'land' && ['happy', 'smug'].includes(Cat.last.expr) && Cat.last.pose === 'hop'), tag(`landing a fish → 开心/得意 hop (${await E(p, () => Game.fishing.state + '/' + Cat.last.expr)})`));
  await shot('10_fishing_land');
  for (let i = 0; i < 40 && await E(p, () => Game.fishing.state !== 'reveal'); i++) await W(p, 80);
  await E(p, () => { const f = Game.fishing; f._catBig = true; f._resolveReveal ? f._resolveReveal(true) : 0; }); await W(p, 300); await clean(p);
  s = await seen(p);
  ok(s.some(r => r.scene === 'fishing' && r.pose === 'hop' && r.expr === 'smug'), tag(`big catch → 得意, holding the fish up (${JSON.stringify([...new Set(s.map(r => r.pose + '/' + r.expr))])} ${await E(p, () => Game.fishing.state)})`));
  await shot('11_fishing_celebrate');
  
  /* ---------- night fishing + ice fishing (lantern lit, knit hat) ---------- */
  await E(p, () => { window.getCurrentTimeOfDay = () => 'night'; Game.state.clock.minute = 1290; Game.switchScene('home'); }); await W(p, 300);
  await E(p, () => Game.switchScene('fishing')); await W(p, 900); await clean(p); await seen(p); await W(p, 300);
  s = await seen(p);
  ok(s.some(r => r.scene === 'fishing' && r.lit), tag('night fishing: the lantern glows'));
  await shot('12_fishing_night');
  await E(p, () => { window.getCurrentTimeOfDay = () => 'evening'; Game.state.clock.minute = 1000; IceFish.force = true; Game.state.currentZone = 'polar'; Game.switchScene('home'); }); await W(p, 300);
  await E(p, () => Game.switchScene('fishing')); await W(p, 1000); await clean(p); await seen(p); await W(p, 300);
  s = await seen(p);
  ok(s.some(r => r.scene === 'fishing' && r.lit && /^knit\/ice\//.test(r.look || '')), tag(`ice fishing: knit hat + navy cloak + lantern lit (${(s[0] || {}).look})`));
  await shot('13_fishing_ice');
  await E(p, () => { IceFish.force = false; window.getCurrentTimeOfDay = () => 'noon'; Game.state.clock.minute = 700; });

  /* ---------- trolling on 小鲸号 ---------- */
  const tr = await E(p, () => { if (typeof Trolling === 'undefined') return false; const gs = Game.state; gs.currentZone = 'offshore'; gs.stamina = 100; Game.switchScene('home'); return true; });
  if (tr) {
    await W(p, 300); await E(p, () => Game.switchScene('fishing')); await W(p, 1200); await clean(p); await seen(p); await W(p, 300);
    s = await seen(p);
    ok(s.some(r => r.scene === 'fishing' && ['sit', 'yawn', 'hop'].includes(r.pose)), tag(`trolling: the cat rides 小鲸号 (${[...new Set(s.map(r => r.pose))].join(',')})`));
    await shot('14_trolling');
  }

  /* ---------- dive: swim pose, lantern lit underwater, brass helmet ---------- */
  await E(p, () => { const gs = Game.state; gs.currentZone = 'deep'; gs.inventory.dive_basic = 1; gs.inventory.dive_lamp = 1; Game.switchScene('home'); });
  await W(p, 300);
  await E(p, () => { Game._diveNext = true; Game.switchScene('fishing'); }); await W(p, 1200); await clean(p);
  await E(p, () => { const d = Game.dive; d._tryCharge(); d.cat.y = 360; d.o2 = d.o2Max = 1e9; }); await W(p, 700); await seen(p); await W(p, 300);
  s = await seen(p);
  ok(await E(p, () => Game.scene === 'dive') && s.some(r => r.scene === 'dive' && r.pose === 'swim' && r.lit), tag('dive: swimming, the lantern lights the water'));
  await shot('15_dive');
  await E(p, () => { diveLook().outfit = 'brass'; }); await W(p, 600); await seen(p); await W(p, 200);
  s = await seen(p);
  ok(s.some(r => r.scene === 'dive' && r.pose === 'swim' && r.lit), tag('dive: brass helmet with the lantern on top'));
  await shot('16_dive_helmet');
  await E(p, () => { diveLook().outfit = 'snorkel'; const d = Game.dive; d.cat.y = 20; d._endDive && d._endDive(true); }); await W(p, 1500); await clean(p);

  /* ---------- wardrobe: every item renders; 毛色 tab changes the coat ---------- */
  const items = await E(p, () => {
    const out = [], cv = document.createElement('canvas'); cv.width = 240; cv.height = 240; const x = cv.getContext('2d');
    const errs0 = [];
    for (const it of WARDROBE_ITEMS) for (const pose of ['idle', 'walk', 'sit']) {
      x.clearRect(0, 0, 240, 240);
      try { Cat.draw(x, 120, 220, { pose, t: 1.3, scale: 3, outfit: Wardrobe.lookOf([it.id]), lantern: false }); } catch (e) { errs0.push(it.id + ':' + e.message); }
      const d = x.getImageData(0, 0, 240, 240).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      if (pose === 'idle') out.push({ id: it.id, px: n, look: Cat.last.look });
    }
    return { out, errs0, n: WARDROBE_ITEMS.length, hasNew: !!WARDROBE_BY_ID.souhat };
  });
  ok(items.n >= 24 && items.hasNew, tag(`${items.n} wardrobe items incl. the new 黄雨帽·小鱼挂饰`));
  ok(!items.errs0.length && items.out.every(r => r.px > 4000), tag(`every wardrobe item renders on the new cat (${items.out.filter(r => r.px <= 4000).map(r => r.id).join(',') || 'all drawn'})`));
  ok(items.out.every(r => r.look && r.look.includes(r.id) || ['bell', 'bowtie', 'scarf', 'shells'].includes(r.id)), tag('each item reaches the cat look'));
  await E(p, () => { for (const it of WARDROBE_ITEMS) Wardrobe.w().owned[it.id] = 1; Wardrobe.w().hat = 'souhat'; Game.switchScene('home'); }); await W(p, 400);
  await E(p, () => WardrobeUI.open('hat')); await W(p, 700);
  await shot('17_wardrobe_hats');
  await E(p, () => WardrobeUI.setTab('body')); await W(p, 500); await shot('18_wardrobe_clothes');
  await E(p, () => WardrobeUI.setTab('acc')); await W(p, 500); await shot('19_wardrobe_acc');
  await E(p, () => WardrobeUI.setTab('dive')); await W(p, 500); await shot('20_wardrobe_dive');
  await E(p, () => WardrobeUI.setTab('coat')); await W(p, 500);
  ok(await E(p, () => document.querySelectorAll('#panel-wardrobe [data-coat]').length === 4), tag('wardrobe 毛色 tab lists 4 coats'));
  ok(await realClick(p, '#panel-wardrobe [data-coat="cow"]', phone), tag('奶牛 card is clickable'));
  await W(p, 400);
  ok(await E(p, () => Game.state.player.coat === 'cow' && !!document.querySelector('#panel-wardrobe [data-coat="cow"].on')), tag('wardrobe changes the coat to 奶牛'));
  await shot('21_wardrobe_coat');
  await E(p, () => UIManager.closePanel()); await W(p, 300);

  /* ---------- UI callers: day summary portrait, story portrait, codex ---------- */
  const ui = await E(p, () => { const c = document.createElement('canvas'); c.width = c.height = 120; try { Portraits.cat(c, 60, 'happy'); Cat.draw(c.getContext('2d'), 60, 110, { pose: 'sleep', t: 1, scale: 1.4 }); return true; } catch (e) { return e.message; } });
  ok(ui === true, tag(`portrait + sleep pose render (${ui})`));

  ok(!errs.length, tag(`no page errors (${errs.slice(0, 3).join(' | ') || 'clean'})`));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try { await run(b, 'desktop', false); await run(b, 'phone', true); }
  catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL CAT CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
