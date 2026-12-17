// V4-B playtest: 水族馆开张 (public aquarium: themed exhibits, visitors, 口碑, income, expansions) + 年度评展会.
// Usage: node tools/playtests/exhibit/playtest.js [outDir]   (desktop 1440×900 and phone 390×844, deviceScaleFactor 2)
const { chromium, devices } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.argv[2] || path.resolve(ROOT, '.smoke/playtests/exhibit')).replace(/\/?$/, '/');
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);

/** New game, chapters marked done (tested elsewhere), a 4★ tank full of fish, three bred show fish. */
async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await p.evaluate(() => {
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false;
    const gs = Game.state, st = gs.story;
    for (const k of ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8']) st[k] = { stage: 'done', day: 1 };
    gs.tank.stars = 4; gs.coins = 80000; gs.clock.minute = 600;
    for (const t of [1, 7, 13, 15, 31, 34, 37, 2, 4, 6, 40, 41, 43, 44, 10, 27, 57, 9, 19, 11, 51, 3]) {
      const f = new Fish(t, 'tank'); f.age = 8000; f.hunger = 15; f.mood = 85; gs.tankFish.push(f);
    }
    const mk = (t, sp, pt, fn) => { const f = new Fish(t, 'tank'); f.generation = 3; f.age = 9000; f.hunger = 10; f.mood = 92; f.level = 6; const g = f.genes; g.SP = sp; if (pt) g.PT = pt; if (fn) g.FN = fn; f.genes = Genetics2.sanitize(g); gs.tankFish.push(f); return f; };
    mk(9, ['H', 'H'], ['R', 'R'], ['v', 'v']); mk(8, ['F', 'F'], ['C', 'C']); mk(17, ['A', 'A']);
    for (const id of ['deco_coral', 'deco_anemone', 'deco_plant', 'deco_fern', 'deco_lantern', 'deco_chest', 'deco_buoy']) gs.inventory[id] = 1;
    Clock.hold('test');
  });
  await W(p, 900);
  await p.evaluate(() => UIManager.p5CloseModal(true));
}
/** A real tap / click at an element's centre; true when the element (not something on top) gets it. */
async function realClick(p, sel, touch) {
  const loc = p.locator(sel).first();
  const box = await loc.boundingBox(); if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await p.evaluate(({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); return !!(e && e.closest(sel)); }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
/** Every visible button of the expo view is tappable (nothing covers its centre). */
const covered = p => p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('#v4b-expo button, #v4b-show button, #p5-modal .p5-card button')) {
    const r = el.getBoundingClientRect(); if (r.width < 4 || el.disabled || el.closest('.hidden')) continue;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    let clip = false; for (let a = el.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a); if (!/(auto|scroll|hidden)/.test(o.overflow + o.overflowX + o.overflowY)) continue; const ar = a.getBoundingClientRect(); if (x < ar.left || x > ar.right || y < ar.top || y > ar.bottom) { clip = true; break; } }
    if (clip) continue;
    const hit = document.elementFromPoint(x, y);
    const layer = hit && hit.closest('#v4b-show, #p5-modal');
    if (layer && !layer.contains(el)) continue; // intentionally behind an open overlay
    if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest('.toast, #toast-container, .notification, #notify-stack')) out.push((el.textContent || el.className).trim().slice(0, 16) + ' ← ' + (hit.id || hit.className || hit.tagName).toString().slice(0, 30));
  }
  return out;
});

async function run(b, phone) {
  const tag = phone ? 'phone' : 'desktop', P = phone ? 'p_' : 'd_';
  const ctx = await b.newContext(phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); });
  await boot(p);

  // --- API / data ---
  const api = await p.evaluate(() => ({
    fns: ['openAquarium', 'report', 'hallScore', 'fit', 'tick', 'endDay', 'autoArrange', 'buyHall', 'buySet', 'buyUp'].every(k => typeof Expo[k] === 'function'),
    show: ['judge', 'compute', 'run', 'enter', 'rivals', 'current'].every(k => typeof FishShow[k] === 'function'),
    themes: Object.keys(EXPO_THEMES).length, trophies: ['deco_show_gold', 'deco_show_silver', 'deco_show_bronze'].every(id => DECOR_DEFS[id] && Decor.body[id]),
    fitRiver: Expo.fit('river', { type: 7, def: FISH_TYPES[7] }), fitReef: Expo.fit('reef', { type: 7, def: FISH_TYPES[7] }), fitDeep: Expo.fit('deep', { type: 27, def: FISH_TYPES[27] }),
    btn: !!document.querySelector('#tank-tools .tt-expo'),
  }));
  ok(api.fns && api.show, `${tag}: Expo / FishShow API present`);
  ok(api.themes === 5 && api.trophies, `${tag}: 5 themes, 3 trophy decorations registered`);
  ok(api.fitRiver === 1 && api.fitReef === 0 && api.fitDeep === 1, `${tag}: species fit (锦鲤 → 河川 1 / 珊瑚 0, 鮟鱇 → 深海 1)`);

  // --- before opening: the old tank tickets are capped ---
  const cap = await p.evaluate(() => { const td = Aquarium.today(); td.tickets = 5000; td.credited = 0; const c0 = Game.state.coins; Aquarium.payTickets(); const paid = Game.state.coins - c0; td.tickets = td.credited = 0; td.capped = false; td.v6nCap = 0; return { paid, want: typeof V6N !== 'undefined' ? V6N.homeTicketCap() : 1200 }; }); // V6-N: the cap goes by stars
  ok(cap.paid === cap.want && cap.want <= 1200, `${tag}: before opening the home tank's tickets are capped at ${cap.want}/day by stars (paid ${cap.paid})`);

  // --- the tank tool bar button opens the hall (pre-open card) ---
  await p.evaluate(() => { Game.switchScene('tank'); UIManager.updateHUD(); }); await W(p, 500);
  ok(await p.evaluate(() => !document.querySelector('#tank-tools .tt-expo').classList.contains('hidden')), `${tag}: 展馆 button shows in the tank tool bar at 4★`);
  ok(await realClick(p, '#tank-tools .tt-expo', phone), `${tag}: 展馆 button is tappable`);
  await W(p, 1200);
  ok(await p.evaluate(() => Game.scene === 'expo' && !document.getElementById('v4b-expo').classList.contains('hidden') && getComputedStyle(document.getElementById('game-canvas')).display === 'none'), `${tag}: the expo scene is up (main canvas hidden)`);
  ok(await p.evaluate(() => !!document.querySelector('.vx-open-btn') && !document.querySelector('.vx-open-btn').disabled), `${tag}: 开张 card offered with all requirements met`);
  await p.screenshot({ path: OUT + P + 'preopen.png' });

  // --- open ---
  const c0 = await p.evaluate(() => Game.state.coins);
  ok(await realClick(p, '.vx-open-btn', phone), `${tag}: 开张 button tappable`);
  await W(p, 900);
  const op = await p.evaluate(() => { const e = Game.state.expo; return { open: e.open, halls: e.halls.length, filled: e.halls.filter(h => h.theme && h.fish.length).length, coins: Game.state.coins }; });
  ok(op.open && op.halls === 2 && op.filled === 2, `${tag}: aquarium opened with 2 halls auto-arranged (${op.filled} filled)`);
  ok(c0 - op.coins === 5000, `${tag}: opening cost 5000 coins (${c0 - op.coins})`);

  // --- set an exhibit through the editor ---
  await p.evaluate(() => { const H = Game.state.expo.halls; if (H[0].theme === 'deep') { H[0].theme = H[1].theme === 'reef' ? 'river' : 'reef'; } ExpoView.sel = 1; ExpoView.renderPanel(); document.querySelector('.vx-acts [data-act="edit"]')?.scrollIntoView({ block: 'center' }); }); await W(p, 300);
  ok(await realClick(p, '.vx-acts [data-act="edit"]', phone), `${tag}: 管理展区 button tappable`);
  await W(p, 600);
  ok(await p.evaluate(() => !!document.querySelector('#p5-modal .v4b-edit .vx-ed-fish')), `${tag}: exhibit editor opens`);
  await p.evaluate(() => { const b = document.querySelector('#p5-modal [data-theme="deep"]'); if (b && !b.disabled) b.click(); }); await W(p, 200);
  // empty the hall, then add the deep-sea fish by tapping them
  await p.evaluate(() => { const h = Game.state.expo.halls[1]; h.fish = []; ExpoView.edit(1); }); await W(p, 300);
  const deepIds = await p.evaluate(() => Game.state.tankFish.filter(f => Expo.fit('deep', f) >= 1).slice(0, 4).map(f => f.id));
  for (const id of deepIds) { await p.evaluate(id => document.querySelector(`#p5-modal [data-fish="${id}"]`)?.scrollIntoView({ block: 'center' }), id); await realClick(p, `#p5-modal [data-fish="${id}"]`, phone); await W(p, 150); }
  await p.screenshot({ path: OUT + P + 'editor.png' });
  const ed = await p.evaluate(() => { const h = Game.state.expo.halls[1], s = Expo.hallScore(h); return { theme: h.theme, n: h.fish.length, total: s.total, grade: s.grade, fit: s.fit }; });
  ok(ed.theme === 'deep' && ed.n === deepIds.length && ed.n >= 3, `${tag}: hall 2 set to 深海之光 with ${ed.n} fish`);
  ok(ed.fit >= 29 && ed.total > 40, `${tag}: exhibit scored ${ed.total} (${ed.grade}), fit ${Math.round(ed.fit)}/30`);
  const misfit = await p.evaluate(() => { const h = { theme: 'deep', fish: Game.state.tankFish.filter(f => f.type === 1).slice(0, 1).concat(Game.state.tankFish.filter(f => f.type === 7)).map(f => f.id), decor: [], set: 0 }; return Expo.hallScore(h).fit; });
  ok(misfit < 5, `${tag}: goldfish + koi in 深海之光 barely fit (${Math.round(misfit)}/30)`);
  await realClick(p, '#p5-modal .vx-ed-done', phone); await W(p, 500);

  // --- visitors walk the hall and comment ---
  await p.evaluate(() => { Clock.release('test'); Game.state.clock.minute = 660; }); await W(p, 4500);
  const vis = await p.evaluate(() => ({ n: ExpoView.visitors.length, kinds: [...new Set(ExpoView.visitors.map(v => v.kind))].length, bubble: ExpoView.visitors.some(v => v.bubble), look: ExpoView.visitors.some(v => v.state === 'look') }));
  ok(vis.n >= 2, `${tag}: visitors walk the hall (${vis.n} on screen, ${vis.kinds} kinds)`);
  await p.evaluate(() => { const v = ExpoView.visitors[0]; if (v) { v.cur = ExpoView.windows[1]; ExpoView._say(v, true); } }); await W(p, 400);
  ok(await p.evaluate(() => ExpoView.visitors.some(v => v.bubble && v.bubble.text.length > 2)), `${tag}: a visitor says something (点评 bubble)`);
  await p.screenshot({ path: OUT + P + 'hall.png' });
  const cov1 = await covered(p);
  ok(!cov1.length, `${tag}: every expo button is tappable ${cov1.slice(0, 3).join(' | ')}`);

  // --- income on the game clock: visitors → hourly payout → day end, 口碑 moves ---
  const inc = await p.evaluate(() => {
    Clock.hold('test');
    const gs = Game.state, coins0 = gs.coins, r = Expo.report();
    gs.clock.minute = 540; Expo.today().visitors = 0;
    for (let i = 0; i < 600; i++) Clock.advance(1);
    const td = Expo.today(), mid = { visitors: td.visitors, credited: td.credited, coins: gs.coins - coins0 };
    const rep0 = gs.expo.rep, old = Aquarium.today().tickets;
    const res = Aquarium.endDay(gs);
    return { expect: r.visitors, ...mid, oldTickets: old, rep0, rep: gs.expo.rep, target: res.expo ? res.expo.target : r.target, res: { v: res.visitors, t: res.tickets, c: (res.comments || []).length, expo: !!res.expo } };
  });
  ok(inc.visitors > 30 && Math.abs(inc.visitors - inc.expect) <= Math.max(6, inc.expect * 0.25), `${tag}: ${inc.visitors} visitors over 09:00–19:00 (forecast ${inc.expect})`);
  ok(inc.credited > 0 && inc.coins >= inc.credited * 0.95, `${tag}: tickets + extras paid out hourly (+${inc.credited})`);
  ok(inc.oldTickets === 0, `${tag}: the old tank ticket system is absorbed once open (${inc.oldTickets})`);
  ok(inc.res.expo && inc.res.v === inc.visitors && inc.res.c >= 1, `${tag}: day summary data carries the aquarium (visitors ${inc.res.v}, ${inc.res.c} comments)`);
  ok(Math.sign(inc.rep - inc.rep0) === Math.sign(inc.target - inc.rep0) || inc.rep === inc.rep0, `${tag}: 口碑 moves toward the target (${Math.round(inc.rep0)} → ${Math.round(inc.rep)}, target ${inc.target})`);

  // --- expansions: hall, 布景, gift shop, café ---
  const ex = await p.evaluate(() => {
    const gs = Game.state, c0 = gs.coins, v0 = Expo.report().income;
    const a = Expo.buyHall(gs), b = Expo.buySet(0, gs), c = Expo.buyUp('shop', gs), d = Expo.buyUp('cafe', gs);
    Expo.autoArrange(gs, { keepThemes: true });
    return { ok: a && b && c && d, spent: c0 - gs.coins, halls: gs.expo.halls.length, set: gs.expo.halls[0].set, per: Expo.report().perHead, v0, v1: Expo.report().income };
  });
  ok(ex.ok && ex.halls === 3 && ex.set === 1, `${tag}: bought a 3rd hall, 布景 Lv1, gift shop, café (spent ${ex.spent})`);
  ok(ex.spent === 10000 + 1500 + 3000 + 3500 && ex.v1 > ex.v0, `${tag}: expansions are coin sinks that raise the forecast (${ex.v0} → ${ex.v1}/day)`);
  await p.evaluate(() => { ExpoView.tab = 'build'; ExpoView._layout(); ExpoView.renderPanel(); }); await W(p, 600);
  await p.screenshot({ path: OUT + P + 'build.png' });
  ok(await realClick(p, '.vx-tab[data-tab="halls"]', phone), `${tag}: 展区 tab tappable`); await W(p, 300);

  // --- the annual show: registration, judging animation, results, prizes ---
  await p.evaluate(() => { FishShow.debug.regDay(700); ExpoView.tab = 'show'; ExpoView.renderPanel(); }); await W(p, 500);
  const elig = await p.evaluate(() => FishShow.eligible().map(f => f.id));
  ok(elig.length === 3, `${tag}: 3 bred fish are eligible for the show`);
  const coinsReg = await p.evaluate(() => Game.state.coins);
  for (const id of elig) { await p.evaluate(id => document.querySelector(`.fs-ef[data-fish="${id}"]`)?.scrollIntoView({ block: 'center' }), id); await realClick(p, `.fs-ef[data-fish="${id}"]`, phone); await W(p, 200); }
  const reg = await p.evaluate(() => ({ n: FishShow.current().entry?.entries.length || 0, coins: Game.state.coins }));
  ok(reg.n === 3 && coinsReg - reg.coins === 600, `${tag}: registered 3 fish, fee 3×200 (${coinsReg - reg.coins})`);
  await p.screenshot({ path: OUT + P + 'show_tab.png' });
  // show morning: the owner feeds and pampers the entries (the crowded test tank made everyone sad over the day)
  await p.evaluate(() => { FishShow.debug.showDay(700); for (const f of FishShow.eligible()) { f.hunger = 8; f.mood = 94; } }); await W(p, 200);
  // morning reminder + calendar row
  ok(await p.evaluate(() => { const b = GameEvents.bannerItems(GameEvents.today()); return b[0] && b[0].title.includes('年度评展会') && !!b[0].act; }), `${tag}: show-day banner with a 去评展会 button`);
  await p.evaluate(() => GameEvents.openCalendar()); await W(p, 500);
  ok(await p.evaluate(() => !!document.querySelector('#p5-modal .v4b-cal-row.now') && document.querySelectorAll('#p5-modal .evg-cal-row').length === 4), `${tag}: calendar lists the show (today) under the four festivals`);
  await p.evaluate(() => UIManager.p5CloseModal(true)); await W(p, 300);
  await p.evaluate(() => { ExpoView.tab = 'show'; ExpoView.renderPanel(); }); await W(p, 300);
  await p.evaluate(() => { window._notes = []; const on = Game.notify; Game.notify = function (m) { window._notes.push(m); return on.apply(this, arguments); }; document.querySelector('.fs-go')?.scrollIntoView({ block: 'center' }); });
  ok(await realClick(p, '.fs-go', phone), `${tag}: 开始评审 button tappable`);
  await W(p, 3200);
  const dbg = await p.evaluate(() => ({ notes: window._notes, running: FishShow.running, c: FishShow.current().today, min: Clock.state().minute, scene: Game.scene }));
  if (!dbg.running) console.log('debug', JSON.stringify(dbg));
  ok(await p.evaluate(() => FishShow.running && !document.getElementById('v4b-show').classList.contains('hidden') && Clock._holds.has('fishshow')), `${tag}: the judging show runs (clock held)`);
  await p.screenshot({ path: OUT + P + 'show_judging.png' });
  await W(p, 8600);
  await p.screenshot({ path: OUT + P + 'show_me.png' });
  await W(p, 5200);
  const sr = await p.evaluate(() => { const y = Clock.yearOf(Clock.state().day), en = FishShow.ensure().years[y]; return { judged: en && en.judged, rank: en && en.result && en.result.rank, board: en && en.result ? en.result.board.length : 0, ok: !document.querySelector('#v4b-show .fs-ok').classList.contains('hidden'), tr: FishShow.ensure().trophies, inv: Game.state.inventory.deco_show_gold || 0 }; });
  ok(sr.judged && sr.board === 5 && sr.rank >= 1, `${tag}: results: rank ${sr.rank} of ${sr.board}`);
  ok(sr.rank === 1 && sr.tr.gold === 1 && sr.inv === 1, `${tag}: the ghost marble veil betta wins gold → 金奖杯 in the inventory (${JSON.stringify(sr)})`);
  await p.screenshot({ path: OUT + P + 'show_result.png' });
  const cov2 = await covered(p);
  ok(!cov2.length, `${tag}: result buttons tappable ${cov2.slice(0, 3).join(' | ')}`);
  ok(await realClick(p, '#v4b-show .fs-ok', phone), `${tag}: 收下奖杯 closes the show`);
  await W(p, 500);
  ok(await p.evaluate(() => !FishShow.running && !Clock._holds.has('fishshow')), `${tag}: clock released after the show`);
  await W(p, 800);
  const ach = await p.evaluate(() => Object.keys(Game.state.achievements).filter(k => k.startsWith('v4b')));
  ok(ach.includes('v4b_open') && ach.includes('v4b_show_gold'), `${tag}: achievements 开张大吉 + 金奖育种家 unlocked (${ach.join(',')})`);
  // a quietly judged show (slept through) lands on the summary
  const quiet = await p.evaluate(() => {
    const gs = Game.state, y = Clock.yearOf(Clock.state().day) + 1;
    gs.clock.day = FishShow.dayOf(y); FishShow.entry(y, true).entries = FishShow.eligible().map(f => f.id);
    const sum = { day: gs.clock.day }; FishShow.onDayEnd(sum); return !!(sum.fishshow && sum.fishshow.rank);
  });
  ok(quiet, `${tag}: a show day slept through is judged quietly onto the day summary`);

  // --- save / load, and an old v3 save without gs.expo ---
  const sv = await p.evaluate(() => { Game.save(2); const e = Game.state.expo; return JSON.stringify({ open: e.open, halls: e.halls.map(h => [h.theme, h.fish.length, h.set]), up: e.up, tr: e.show.trophies }); });
  await p.reload(); await W(p, 700);
  const ld = await p.evaluate(() => { Game.loadSave(2); const e = Game.state.expo; return JSON.stringify({ open: e.open, halls: e.halls.map(h => [h.theme, h.fish.length, h.set]), up: e.up, tr: e.show.trophies }); });
  ok(ld === sv, `${tag}: save / load keeps the aquarium and trophies`);
  const old = await p.evaluate(() => {
    const all = SaveSystem.getAll(); delete all[2].data.expo; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(2);
    const e = Game.state.expo; return !!e && e.open === false && Array.isArray(e.halls) && e.rep === 50 && typeof e.show === 'object' && Game.scene === 'home' && document.getElementById('v4b-expo')?.classList.contains('hidden') !== false;
  });
  ok(old, `${tag}: an old v3 save without gs.expo loads with defaults`);
  await p.evaluate(() => { Game.switchScene('tank'); ExpoView.open(); }); await W(p, 900);
  ok(await p.evaluate(() => Game.scene === 'expo' && !!document.querySelector('.vx-open')), `${tag}: the old save shows the 开张 card`);
  await p.evaluate(() => ExpoView.close()); await W(p, 300);
  ok(await p.evaluate(() => Game.scene === 'tank' && document.getElementById('v4b-expo').classList.contains('hidden')), `${tag}: back to the tank closes the hall`);

  ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try { await run(b, false); await run(b, true); }
  catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
  process.exit(fails ? 1 : 0);
})();
