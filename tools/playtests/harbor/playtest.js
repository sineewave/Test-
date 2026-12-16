// V5-H playtest: 猫邻港湾 — the harbor district and its five neighbor cats.
// Phone (390×844 @2, touch) and desktop (1280×800): the story beat unlocks the harbor, the scene opens and the
// neighbors render, routines move them, talk / gifts / hearts, a heart event with answers and rewards, the market
// day (buy + sell at a premium), 酥饼's kitchen, the garden, the 委托板 request, neighbors chatting, a fishing
// companion on the dock (bonus + draw), save / load, and an old v4 save without harbor data.
// Usage: node tools/playtests/harbor/playtest.js [outDir] [shotDir]
//   screenshots: .smoke/playtests/harbor/ (and the deliverable set in shotDir when given)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.argv[2] || path.resolve(ROOT, '.smoke/playtests/harbor')).replace(/\/?$/, '/');
const SHOTS = process.argv[3] ? process.argv[3].replace(/\/?$/, '/') : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, a) => p.evaluate(fn, a);
const clean = p => E(p, () => { document.querySelectorAll('.notification').forEach(n => n.remove()); document.querySelectorAll('.evg-banner').forEach(n => n.classList.remove('show')); document.querySelectorAll('#story-bubble, .story-ring').forEach(n => n.classList.add('hidden')); const sb = document.getElementById('story-banner'); if (sb) { sb.classList.remove('show'); sb.classList.add('hidden'); } });
async function realClick(p, sel, touch) {
  const loc = p.locator(sel).first(); await loc.scrollIntoViewIfNeeded().catch(() => {});
  const box = await loc.boundingBox(); if (!box) return false;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const hit = await E(p, ({ cx, cy, sel }) => { const e = document.elementFromPoint(cx, cy); const ok = !!(e && e.closest(sel)); if (!ok) console.log('realClick ' + sel + ' covered by ' + (e ? (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) : 'nothing')); return ok; }, { cx, cy, sel });
  if (touch) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy);
  return hit;
}
/** Every visible button in a container: size ≥ 44 and nothing else on top of its centre. */
const tapAudit = (p, sel) => E(p, sel => {
  const bad = [];
  document.querySelectorAll(sel).forEach(b => {
    const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') return;
    if (r.width < 43.5 || r.height < 43.5) bad.push(`${b.className.slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (r.y + r.height / 2 < innerHeight && (!e || !(e === b || b.contains(e)))) bad.push(`${b.className.slice(0, 30)} covered by ${e && e.className}`);
  });
  return bad;
}, sel);
const fishIn = (p, type, n = 1) => E(p, ({ type, n }) => { for (let i = 0; i < n; i++) { const f = new Fish(type, 'basket'); Game.state.basket.push(f); } return Game.state.basket.length; }, { type, n });

async function run(b, name, phone) {
  const ctx = await b.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (/^realClick/.test(m.text())) console.log('  · ' + m.text());
    if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); if (/harbor|V5-H/i.test(m.text()) && m.type() === 'warning') errs.push('warn: ' + m.text()); });
  const tag = s => `${name}: ${s}`;
  const shot = async (n, deliver) => { await clean(p); await W(p, 60); await p.screenshot({ path: OUT + `${name}_${n}.png` }); if (deliver && SHOTS) await p.screenshot({ path: SHOTS + `${name}_${deliver}.png` }); };
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => { localStorage.removeItem('aquaworld_saves'); });
  await E(p, () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; });
  await W(p, 300);

  /* ---------- gating: locked before the story beat; the beat plays in town on a later day ---------- */
  ok(await E(p, () => !Harbor.unlocked() && !document.querySelector('#city-map-svg .hb-map')), tag('harbor is locked (no map pin) right after chapter 1'));
  await E(p, () => { Game.switchScene('harbor'); });
  ok(await E(p, () => Game.scene === 'city'), tag('a locked harbor sends you back to town'));
  await E(p, () => { Game.state.clock.day = 2; Game.state.story.ch2 = { stage: 'visited', day: 2 }; UIManager.p5CloseModal(true); Game.switchScene('home'); Game.switchScene('city'); });
  await W(p, 900);
  const pin = await E(p, () => ({ unlocked: Harbor.unlocked(), pin: !!document.querySelector('#city-map-svg .hb-map'), label: document.querySelector('.town-label[data-for="harbor"]')?.textContent || '', fresh: !!document.querySelector('.town-label[data-for="harbor"] .tl-new'), talk: StoryTalk.open() }));
  ok(pin.unlocked && pin.pin && /猫邻港湾/.test(pin.label) && pin.fresh && !pin.talk, tag(`day 2: the harbor pin + label (with a new dot) appear on the map, nothing pops up (${JSON.stringify(pin)})`));
  await shot('02_town_pin');
  ok(await realClick(p, '.town-label[data-for="harbor"]', phone), tag('the harbor label is tappable (top element)'));
  await W(p, 1600);
  ok(await E(p, () => Game.scene === 'harbor' && document.getElementById('scene-harbor').style.display !== 'none' && HarborScene.active), tag('tapping the label opens the harbor scene'));
  const intro = await E(p, () => ({ open: StoryTalk.open(), name: document.querySelector('#p9-talk .tk-npc .tk-tag')?.textContent, img: !!document.querySelector('#p9-talk .tk-frame img.hb-portrait') }));
  ok(intro.open && intro.name === '小帆' && intro.img, tag(`the story beat on the first visit: 小帆 runs up (${JSON.stringify(intro)})`));
  await shot('01_intro');
  await E(p, () => { StoryTalk.skip(); StoryTalk.next(); }); await W(p, 300);
  await realClick(p, '#p9-talk .tk-ok', phone); await W(p, 400);
  ok(await E(p, () => Game.state.harbor.intro && !StoryTalk.open()), tag('after the beat the harbor is yours to explore'));

  /* ---------- the scene renders: canvas, five chips, neighbors ---------- */
  await E(p, () => { Harbor.debug.time(9 * 60); Harbor.debug.weather('sunny'); Game.state.clock.day = 2; HarborScene._placeActors(true); });
  await W(p, 900);
  const sc = await E(p, () => {
    const cv = document.querySelector('#scene-harbor .hb-cv'), g = cv.getContext('2d'), d = g.getImageData(cv.width >> 1, cv.height >> 1, 1, 1).data;
    return { w: cv.width, h: cv.height, px: [...d], chips: document.querySelectorAll('.hb-chip').length, vis: HARBOR_IDS.filter(i => HarborScene.actors[i]?.vis).length, cache: !!HarborScene.cache.cv };
  });
  ok(sc.w > 300 && sc.px[3] === 255 && sc.chips === 5 && sc.cache, tag(`harbor canvas draws (${sc.w}×${sc.h}), 5 neighbor chips (${JSON.stringify(sc)})`));
  ok(sc.vis >= 4, tag(`at 09:00 at least four neighbors are out and about (${sc.vis})`));
  await shot('03_morning', 'harbor_morning');
  await clean(p);
  const head = await tapAudit(p, '#scene-harbor .hb-head .btn, #scene-harbor .hb-chip');
  ok(!head.length, tag(`header buttons + chips: ≥44px and not covered (${head.join('; ') || 'ok'})`));

  /* ---------- routine: where they are at which hour ---------- */
  const rt = await E(p, () => {
    const W = (id, m, wx) => Harbor.where(id, m, 2, wx);
    return { lang7: W('hb_lang', 420).spot, lang13: W('hb_lang', 780).spot, lang23: W('hb_lang', 1380).asleep, yan9: W('hb_yan', 540).spot, yanRain: W('hb_yan', 540, 'rainy').spot, ye7: W('hb_ye', 420).asleep, ye20: W('hb_ye', 1200).spot, fan10: W('hb_fan', 600).spot, fan22: W('hb_fan', 1320).asleep,
      mk: Harbor.where('hb_su', 600, 6).spot, mkDay: Harbor.isMarketDay(6) && !Harbor.isMarketDay(5) && Harbor.isMarketDay(13) };
  });
  ok(rt.lang7 === 'pier_end' && rt.lang13 === 'su_home' && rt.lang23 === true, tag(`浪伯: 07:00 pier end, 13:00 at 酥饼's, 23:00 asleep (${JSON.stringify(rt)})`));
  ok(rt.yan9 === 'easel' && rt.yanRain === 'yan_home' && rt.ye7 === true && rt.ye20 === 'ye_home' && rt.fan10 === 'plaza' && rt.fan22 === true, tag('颜颜 paints / stays home in the rain, 页先生 sleeps mornings and keeps the lamp at night, 小帆 plays then sleeps early'));
  ok(rt.mk === 'stall_hb_su' && rt.mkDay, tag('market day = every 周六 (day 6, 13…): neighbors stand at their stalls'));
  // the clock moving makes them walk
  const walk = await E(p, () => { const a = HarborScene.actors.hb_lang; const x0 = a.x; Harbor.debug.time(12 * 60 + 1); return new Promise(r => setTimeout(() => r({ x0, x1: a.x, path: a.path.length, spot: a.spot }), 1200)); });
  ok(walk.spot === 'su_home' && (walk.path > 0 || Math.abs(walk.x1 - walk.x0) > 5), tag(`at 12:00 浪伯 walks to 酥饼小馆 (${JSON.stringify(walk)})`));

  /* ---------- dusk + night palettes ---------- */
  await E(p, () => { Harbor.debug.time(18 * 60 + 30); HarborScene._placeActors(true); }); await W(p, 700);
  ok(await E(p, () => HarborScene.env().tod === 'evening' && HarborScene.env().lightsOn), tag('18:30: evening palette, lanterns lit'));
  await shot('04_dusk', 'harbor_dusk');
  await E(p, () => { Harbor.debug.time(21 * 60 + 30); HarborScene._placeActors(true); HarborScene.focusX(innerWidth < 760 ? 340 : 600, true); }); await W(p, 700);
  ok(await E(p, () => HarborScene.env().tod === 'night' && HarborScene.cache.key.startsWith('night')), tag('21:30: night palette baked (lit windows, lighthouse beam)'));
  await shot('05_night', 'harbor_night');
  await E(p, () => { Harbor.debug.weather('rainy'); Game.state.clock.day = 100; Harbor.debug.time(15 * 60); HarborScene._placeActors(true); HarborScene.focusX(300, true); }); await W(p, 700);
  ok(await E(p, () => HarborScene.env().snow && HarborScene.parts.length > 50), tag('winter + rain = snowfall'));
  await shot('06_winter_snow');
  await E(p, () => { Harbor.debug.weather('sunny'); Game.state.clock.day = 2; Harbor.debug.time(10 * 60); HarborScene._placeActors(true); HarborScene.focusX(362, true); }); await W(p, 300);

  /* ---------- card: talk + hearts ---------- */
  ok(await realClick(p, '.hb-chip[data-id="hb_su"]', phone), tag('the 酥饼 chip is tappable'));
  await W(p, 400);
  const card0 = await E(p, () => ({ open: !document.querySelector('.hb-card').classList.contains('hidden'), name: document.querySelector('.hb-card-name')?.textContent || '', hearts: document.querySelectorAll('.hb-card .hb-h').length, held: Clock.isHeld('harbor-card') }));
  ok(card0.open && /酥饼/.test(card0.name) && card0.hearts === 10 && card0.held, tag(`neighbor card opens with 10 heart slots and pauses the clock (${JSON.stringify(card0)})`));
  const cardAudit = await tapAudit(p, '.hb-card .hb-act, .hb-card .hb-x');
  ok(!cardAudit.length, tag(`card buttons ≥44px, nothing on top (${cardAudit.join('; ') || 'ok'})`));
  const pts0 = await E(p, () => Harbor.c('hb_su').pts);
  await realClick(p, '.hb-card .hb-act[data-a="talk"]', phone); await W(p, 300);
  const t1 = await E(p, () => ({ pts: Harbor.c('hb_su').pts, line: document.querySelector('.hb-card-bubble')?.textContent || '' }));
  await realClick(p, '.hb-card .hb-act[data-a="talk"]', phone); await W(p, 200);
  const t2 = await E(p, () => Harbor.c('hb_su').pts);
  ok(t1.pts === pts0 + 2 && t2 === t1.pts && t1.line.length > 3, tag(`talk: +2 once a day, a line from the pool (${pts0}→${t1.pts}→${t2}: 「${t1.line.slice(0, 18)}」)`));
  await shot('07_card');
  // dialogue pools are keyed to hearts / season / weather
  const pool = await E(p, () => {
    const C = HARBOR_CATS.hb_su; Harbor.debug.setHearts('hb_su', 9);
    const lines = new Set(); for (let i = 0; i < 120; i++) lines.add(Harbor.line('hb_su', 'talk'));
    const hi = C.lines.hearts[3].some(l => lines.has(Harbor._fmt(l))), lo = C.lines.hearts[0].some(l => lines.has(Harbor._fmt(l)));
    Harbor.debug.weather('storm'); const st = new Set(); for (let i = 0; i < 80; i++) st.add(Harbor.line('hb_su', 'talk'));
    const storm = C.lines.wx.storm.some(l => st.has(l)); Harbor.debug.weather('sunny');
    Harbor.debug.setHearts('hb_su', 0); Harbor.c('hb_su').pts = 2;
    return { hi, lo, storm };
  });
  ok(pool.hi && !pool.lo && pool.storm, tag(`dialogue follows hearts (9♥ lines, no 0♥ lines) and weather (storm lines) (${JSON.stringify(pool)})`));

  /* ---------- gifts: love / dislike ---------- */
  await fishIn(p, 50); await fishIn(p, 39);
  await realClick(p, '.hb-card .hb-act[data-a="gift"]', phone); await W(p, 400);
  const gsheet = await E(p, () => ({ rows: document.querySelectorAll('#p5-modal .gift-row').length, love: !!document.querySelector('#p5-modal .gift-tag.love'), dis: !!document.querySelector('#p5-modal .gift-tag.hb-dis') }));
  ok(gsheet.rows >= 2 && gsheet.love && gsheet.dis, tag(`gift sheet lists the basket, marks 最爱 and 不喜欢 (${JSON.stringify(gsheet)})`));
  await shot('08_gift');
  const loveKey = await E(p, () => 'b' + Game.state.basket.find(f => f.type === 50).id);
  ok(await realClick(p, `#p5-modal .gift-row[data-k="${loveKey}"]`, phone), tag('the 秋刀鱼 row is tappable'));
  await W(p, 300);
  const g1 = await E(p, () => ({ pts: Harbor.c('hb_su').pts, gifted: Harbor.c('hb_su').giftDay === Harbor.today(), left: Game.state.basket.filter(f => f.type === 50).length }));
  ok(g1.pts === 2 + 8 && g1.gifted && g1.left === 0, tag(`loved gift (秋刀鱼) → +8 and once a day (${JSON.stringify(g1)})`));
  const g2 = await E(p, () => { Game.state.clock.day = 3; const k = 'b' + Game.state.basket.find(f => f.type === 39).id; const before = Harbor.c('hb_su').pts; const r = Harbor.give('hb_su', k); return { kind: r && r.kind, d: Harbor.c('hb_su').pts - before }; });
  ok(g2.kind === 'dislike' && g2.d === -3, tag(`disliked gift (河豚) → −3 (${JSON.stringify(g2)})`));
  ok(await E(p, () => { const r = Harbor.addPts('hb_su', 100); return Harbor.hearts('hb_su').lv >= 5 && r; }), tag('hearts climb toward 10 (points → heart levels)'));
  await E(p, () => { Harbor.debug.setHearts('hb_su', 0); HarborUI.close(); Game.state.clock.day = 2; });

  /* ---------- heart event (浪伯, 3♥): lines → answers → reply → rewards ---------- */
  await E(p, () => { Harbor.debug.setHearts('hb_lang', 3); Harbor.debug.time(7 * 60); HarborScene._placeActors(true); HarborScene.focusX(938, true); });
  await W(p, 500);
  ok(await E(p, () => Harbor.eventReady('hb_lang')), tag('at 3♥ 浪伯 has a heart event (heart marker over him)'));
  await clean(p);
  ok(await realClick(p, '.hb-chip[data-id="hb_lang"]', phone), tag('the 浪伯 chip is tappable')); await W(p, 400);
  const evc = await E(p, () => ({ cur: HarborUI.cur, acts: [...document.querySelectorAll('.hb-card .hb-act')].map(b => b.dataset.a).join(',') }));
  ok(evc.cur === 'hb_lang' && /event/.test(evc.acts), tag(`浪伯's card offers 心事 (${JSON.stringify(evc)})`));
  ok(await realClick(p, '.hb-card .hb-act[data-a="event"]', phone), tag('the 心事 button is tappable'));
  await W(p, 500);
  await E(p, () => { StoryTalk.skip(); StoryTalk.next(); }); await W(p, 300);
  const ch = await E(p, () => ({ n: document.querySelectorAll('#p9-talk .hb-choice').length, kicker: document.querySelector('#p9-talk .tk-kicker')?.textContent || '' }));
  ok(ch.n === 3 && /浪伯/.test(ch.kicker), tag(`the heart event ends its first part with three answers (${JSON.stringify(ch)})`));
  const chAudit = await tapAudit(p, '#p9-talk .hb-choice');
  ok(!chAudit.length, tag(`answer buttons ≥44px and not covered (${chAudit.join('; ') || 'ok'})`));
  await shot('09_heart_event', 'heart_event');
  await realClick(p, '#p9-talk .hb-choice[data-i="2"]', phone); await W(p, 400);
  ok(await E(p, () => StoryTalk.open() && document.querySelectorAll('#p9-talk .hb-choice').length === 0), tag('choosing an answer plays its reply'));
  await E(p, () => { StoryTalk.skip(); StoryTalk.next(); }); await W(p, 300);
  await realClick(p, '#p9-talk .tk-ok', phone); await W(p, 500);
  const ev1 = await E(p, () => ({ ev: Harbor.c('hb_lang').ev, tip: Harbor.ensure().tips.includes('birds'), bait: Game.state.inventory.harbor_bait || 0, pts: Harbor.c('hb_lang').pts }));
  ok(ev1.ev === 1 && ev1.tip && ev1.bait === 3 && ev1.pts === 24 + 4, tag(`event 1 done: fishing tip 看鸟找鱼 + 3 港湾秘饵, answer bonus +4 (${JSON.stringify(ev1)})`));
  // 6♥ / 9♥ events hand out the wardrobe piece and the unique decor
  const ev23 = await E(p, async () => {
    // drive a whole heart event: finish lines, pick the first answer, accept the rewards
    const done = (id) => new Promise(res => {
      let fin = false; const t0 = Date.now();
      if (!Harbor.playEvent(id, () => { fin = true; })) { res(false); return; }
      const iv = setInterval(() => {
        if (fin || Date.now() - t0 > 8000) { clearInterval(iv); res(fin); return; }
        const c = document.querySelector('#p9-talk .hb-choice'); if (c) { c.click(); return; }
        const o = document.querySelector('#p9-talk .tk-ok:not(.hidden)'); if (o) { o.click(); return; }
        StoryTalk.skip(); StoryTalk.next();
      }, 60);
    });
    Harbor.debug.setHearts('hb_lang', 6); await done('hb_lang');
    Harbor.debug.setHearts('hb_lang', 9); await done('hb_lang');
    for (const id of ['hb_su', 'hb_yan', 'hb_ye', 'hb_fan']) { Harbor.debug.setHearts(id, 3); await done(id); }
    return { ev: Harbor.c('hb_lang').ev, sweater: Wardrobe.owned('hb_sweater'), ship: Game.state.inventory.deco_bottleship || 0, recipe: Harbor.ensure().recipes.includes('soup'), whistle: Wardrobe.owned('hb_whistle'), float: Game.state.inventory.deco_paintfloat || 0, tide: Harbor.ensure().tips.includes('tide') };
  });
  ok(ev23.ev === 3 && ev23.sweater && ev23.ship === 1, tag(`浪伯's 6♥ / 9♥ events: 渔夫毛衣 to the wardrobe, 瓶中船 decor (${JSON.stringify(ev23)})`));
  ok(ev23.recipe && ev23.whistle && ev23.float === 1 && ev23.tide, tag('3♥ events of the others: 鱼丸汤 recipe, 铜哨子, 彩绘浮球, 潮汐表'));
  await clean(p);
  // the new clothes and decor draw without errors
  const draw = await E(p, () => { const c = document.createElement('canvas'); c.width = 300; c.height = 300; const g = c.getContext('2d'); let e = null;
    try { for (const id of ['hb_sweater', 'hb_whistle', 'hb_scarf']) Cat.draw(g, 150, 260, { pose: 'idle', t: 1, scale: 1.4, outfit: Wardrobe.lookOf([id]) });
      for (const id of ['deco_paintfloat', 'deco_seaglow', 'deco_bottleship', 'deco_easel', 'deco_starshell', 'deco_driftbottle']) Decor.draw(g, { id, ph: 0 }, 150, 260, 1, 1, 0.8);
    } catch (err) { e = err.message; } return e; });
  ok(!draw, tag(`new wardrobe pieces and decor render (${draw || 'ok'})`));

  /* ---------- 酥饼's kitchen ---------- */
  const cook = await E(p, () => { const gs = Game.state; gs.stamina = 20; for (let i = 0; i < 2; i++) gs.basket.push(new Fish(14, 'basket')); const n0 = gs.basket.length; const r = Harbor.cook('soup'); return { ok: r.ok, st: gs.stamina, used: n0 - gs.basket.length, left: Harbor.mealsLeft() }; });
  ok(cook.ok && cook.st === 55 && cook.used === 2 && cook.left === 2, tag(`鱼丸汤: two common fish → +35 stamina, meals left 2 (${JSON.stringify(cook)})`));

  /* ---------- 港湾集市日 ---------- */
  await E(p, () => { HarborUI.close(); Game.state.clock.day = 6; Harbor.debug.time(10 * 60); Game.state.coins = 2000; HarborScene._placeActors(true); HarborScene.focusX(350, true); });
  await W(p, 900);
  const mk = await E(p, () => ({ open: Harbor.marketOpen(), atStalls: HARBOR_IDS.filter(i => Harbor.where(i).market).length, live: document.querySelector('.hb-btn[data-a="market"]').classList.contains('live') }));
  ok(mk.open && mk.atStalls === 5 && mk.live, tag(`周六 10:00: market open, all five at their stalls (${JSON.stringify(mk)})`));
  await shot('10_market_scene', 'market_day');
  await realClick(p, '.hb-btn[data-a="market"]', phone); await W(p, 400);
  const sheet = await E(p, () => ({ stalls: document.querySelectorAll('#p5-modal .hb-stall').length, buy: document.querySelectorAll('#p5-modal [data-buy]').length }));
  ok(sheet.stalls === 5 && sheet.buy >= 4, tag(`market sheet: five stalls with goods (${JSON.stringify(sheet)})`));
  await shot('11_market_sheet', 'market_sheet');
  ok(await realClick(p, '#p5-modal [data-buy="hb_lang:0"]', phone), tag('buying 港湾秘饵 is tappable'));
  await W(p, 300);
  const buy = await E(p, () => ({ bait: Game.state.inventory.harbor_bait, coins: Game.state.coins }));
  ok(buy.bait === 6 && buy.coins === 1820, tag(`bought 港湾秘饵 ×3 for 180 (${JSON.stringify(buy)})`));
  const sell = await E(p, () => { const gs = Game.state; const w = Harbor.wanted()[0]; const f = new Fish(w, 'basket'); gs.basket.push(f); const base = getSellPrice(f); const c0 = gs.coins; const r = Harbor.sellFish('b' + f.id); return { ok: r.ok, got: gs.coins - c0, base }; });
  ok(sell.ok && sell.got >= Math.ceil(sell.base * 1.6) - 1, tag(`小帆 buys today's wanted fish at ×1.6 (${JSON.stringify(sell)})`));
  const seeds = await E(p, () => { const r = Harbor.buy('hb_ye', 0); return { ok: r.ok, seeds: Game.state.inventory.hb_seed }; });
  ok(seeds.ok && seeds.seeds === 1, tag('页先生 sells 海灯花种子'));
  await E(p, () => UIManager.p5CloseModal(true));

  /* ---------- the garden ---------- */
  const gd = await E(p, () => { const a = Harbor.plant(); Game.state.clock.day += 3; const st = Harbor.gardenStage(); const b = Harbor.harvest(); return { a: a.ok, st, b: b.ok, glow: Game.state.inventory.deco_seaglow || 0, fl: Game.state.inventory.hb_flower || 0 }; });
  ok(gd.a && gd.st === 3 && gd.b && gd.glow === 1 && gd.fl === 2, tag(`garden: plant → 3 days → harvest 海灯花 decor + 2 flowers (${JSON.stringify(gd)})`));

  /* ---------- neighbors visit each other and chat ---------- */
  await E(p, () => { Game.state.clock.day = 2; Harbor.debug.time(10 * 60 + 30); HarborScene._placeActors(true); });
  const chat = await E(p, () => new Promise(res => { HarborUI.close(); const started = HarborScene._startVisit(); let seen = 0; const t0 = Date.now(); const iv = setInterval(() => { seen = Math.max(seen, HARBOR_IDS.filter(i => HarborScene.actors[i]?.bubble && HarborScene.actors[i].bubble.text.length > 1 && !HARBOR_MUTTER[i].includes(HarborScene.actors[i].bubble.text)).length); if (seen && Date.now() - t0 > 1500 || Date.now() - t0 > 16000) { clearInterval(iv); res({ started, last: HarborScene.lastChat, bubbles: seen }); } }, 150); }));
  ok(chat.started && chat.last && chat.bubbles >= 1, tag(`neighbors walk over and chat in bubbles (${JSON.stringify(chat)})`));
  await shot('12_chat');

  /* ---------- the 委托板: one neighbor request a day, friendship goes to the harbor meter ---------- */
  const dl = await E(p, () => { const d = Dailies.debug.regen(4); const r = d.list.find(x => x.harbor); const before = r ? Harbor.c(r.npc).pts : 0; if (r) Dailies.complete(r); return { has: !!r, npc: r && r.npc, d: r ? Harbor.c(r.npc).pts - before : 0, board: Dailies.boardHTML().includes(r ? NPCS[r.npc].name : '##') }; });
  ok(dl.has && dl.d === 4 && dl.board, tag(`the 委托板 carries a harbor request; finishing it gives the neighbor +4 (${JSON.stringify(dl)})`));

  /* ---------- fishing with a neighbor (5♥) ---------- */
  await E(p, () => { HarborUI.close(); Game.state.clock.day = 4; Harbor.debug.time(9 * 60); Harbor.debug.setHearts('hb_su', 5); HarborScene._placeActors(true); });
  await clean(p);
  ok(await realClick(p, '.hb-chip[data-id="hb_su"]', phone), tag('the 酥饼 chip is tappable (again)')); await W(p, 300);
  ok(await realClick(p, '.hb-card .hb-act[data-a="invite"]', phone), tag('「一起钓鱼」 is tappable at 5♥'));
  await W(p, 200);
  ok(await E(p, () => Harbor.companion() === 'hb_su' && !HarborScene.actors.hb_su.vis), tag('酥饼 agrees and leaves the harbor to wait at the dock'));
  await E(p, () => { HarborUI.close(); Game.state.unlockedZones = ['river', 'coastal']; Game.state.currentZone = 'river'; Game._onTrip = true; Game.switchScene('fishing'); });
  await W(p, 1400);
  const fc = await E(p, () => { const s = Game.fishing; const st0 = (Game.state.stamina = 40); const spy = HarborCompanion.lastPos; s.state = 'idle'; for (let i = 0; i < 3; i++) { s.power = 0.5; s._setState('charge'); s._cast(); s._setState('idle'); } return { pos: !!spy, st: Game.state.stamina, st0, trip: s._v5hTrip }; });
  ok(fc.pos, tag('the companion is drawn on the dock in the fishing scene'));
  ok(fc.trip && fc.trip.snacks === 1, tag(`酥饼's snack: every 3rd cast +6 stamina (${JSON.stringify(fc)})`));
  await E(p, () => { const s = Game.fishing; s.state = 'idle'; s.bobber = null; HarborCompanion.say(s, 'start'); });
  await W(p, 500);
  await shot('13_companion', 'companion_dock');
  const bon = await E(p, () => { const s = Game.fishing; Game.state.harbor.companion = { id: 'hb_lang', day: Harbor.today() }; const f = s._makeFish(FISH_TYPES[1], 0.5); Game.state.harbor.companion = { id: 'hb_yan', day: Harbor.today() }; s.biter = s._makeFish(FISH_TYPES[1], 0.5); s.biter._prof = fishFightProfile(FISH_TYPES[1]); s.bobber = { x: 300, y: 300, dip: 0, dipV: 0, hookY: 320 }; s._bite(); const win = s._window, base = fishFightProfile(FISH_TYPES[1]).window * getFishingGear(Game.state).hookWindow; s.biter = null; s.bobber = null; s.state = 'idle'; Game.state.harbor.companion = { id: 'hb_su', day: Harbor.today() }; return { bs: f.birthScale, win, base }; });
  ok(bon.win > bon.base * 1.2, tag(`颜颜 widens the hook window ×1.25 (${bon.win.toFixed(2)} vs ${bon.base.toFixed(2)})`));
  await E(p, () => Game.goHome('home')); await W(p, 2200);
  ok(await E(p, () => !Game.state.harbor.companion && Game.scene === 'home'), tag('back home: the companion goes home too'));

  /* ---------- save / load ---------- */
  const sv = await E(p, () => { Game.save(2); const pts = Harbor.c('hb_lang').pts; Harbor.c('hb_lang').pts = 0; Game.state.harbor.tips = []; Game.loadSave(2); return { pts, now: Harbor.c('hb_lang').pts, tips: Game.state.harbor.tips.slice(), intro: Game.state.harbor.intro, ev: Harbor.c('hb_lang').ev, wear: Wardrobe.owned('hb_sweater') }; });
  ok(sv.now === sv.pts && sv.tips.includes('birds') && sv.intro && sv.ev === 3 && sv.wear, tag(`save + load keeps hearts, events, tips, intro, wardrobe (${JSON.stringify(sv)})`));
  await clean(p);

  /* ---------- an old v4 save without harbor data ---------- */
  const old = await E(p, () => { const all = SaveSystem.getAll(); const d = JSON.parse(JSON.stringify(all[2])); delete d.data.harbor; d.name = 'v4存档'; all[3] = d; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); Game.loadSave(3); const h = Game.state.harbor; return { h: !!h, intro: h.intro, cats: Object.keys(h.cats).length, pts: h.cats.hb_lang.pts, tips: h.tips.length, unlocked: Harbor.unlocked(), pin: !!document.querySelector('#city-map-svg .hb-map') }; });
  ok(old.h && !old.intro && old.cats === 5 && old.pts === 0 && old.tips === 0 && old.unlocked, tag(`old save without harbor data loads clean: empty harbor (no intro yet, chapter 1 done → open) (${JSON.stringify(old)})`));
  await E(p, () => { UIManager.p5CloseModal(true); Game.switchScene('harbor'); }); await W(p, 1300);
  ok(await E(p, () => StoryTalk.open()), tag('…and the old save meets the neighbors through the story beat'));
  await E(p, () => { StoryTalk.skip(); StoryTalk.next(); }); await W(p, 200); await E(p, () => document.querySelector('#p9-talk .tk-ok')?.click()); await W(p, 300);
  ok(await E(p, () => Game.state.harbor.intro), tag('old save: intro seen after the beat'));

  /* ---------- quest log section ---------- */
  ok(await E(p, () => QuestLog.html().includes('猫邻港湾')), tag('the quest log lists the harbor neighbors'));

  ok(!errs.length, tag(`no page errors (${errs.slice(0, 4).join(' | ') || 'none'})`));
  await ctx.close();
}

/** Portrait sheets: every neighbor's expressions on one image each. */
async function sheets(b) {
  const ctx = await b.newContext({ viewport: { width: 920, height: 300 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 300);
  for (const id of ['hb_lang', 'hb_yan', 'hb_su', 'hb_ye', 'hb_fan']) {
    await E(p, id => {
      document.body.innerHTML = '';
      const moods = ['neutral', 'happy', 'talk', 'sad', 'surprise', HarborCats.SPECIAL[id]];
      const lab = { neutral: '平常', happy: '开心', talk: '说话', sad: '难过', surprise: '惊讶', proud: '得意', shy: '害羞', hungry: '馋', think: '思考', smug: '坏笑' };
      const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;gap:10px;padding:14px;background:#f4ecdc;font:600 14px sans-serif;color:#5a3a26;align-items:flex-end;width:900px;box-sizing:border-box';
      const fig = document.createElement('canvas'); fig.width = 240; fig.height = 440; fig.style.cssText = 'width:120px;height:220px'; const g = fig.getContext('2d'); g.scale(2, 2);
      HarborCats.draw(g, 60, 200, { id, pose: 'stand', t: 1.2, scale: 1.75 });
      const fc = document.createElement('div'); fc.style.cssText = 'text-align:center'; fc.appendChild(fig); fc.appendChild(Object.assign(document.createElement('div'), { textContent: HARBOR_CATS[id].name }));
      wrap.appendChild(fc);
      for (const m of moods) { const d = document.createElement('div'); d.style.cssText = 'text-align:center'; d.innerHTML = `<div style="width:110px;height:110px;border-radius:50%;overflow:hidden;background:${Portraits.BG[id]};border:3px solid #fff">${Portraits.svg(id, { size: 110, mood: m })}</div><div>${lab[m] || m}</div>`; wrap.appendChild(d); }
      document.body.appendChild(wrap);
    }, id);
    await W(p, 200);
    const el = await p.$('body > div');
    await el.screenshot({ path: OUT + `portraits_${id}.png` });
    if (SHOTS) await el.screenshot({ path: SHOTS + `portraits_${id}.png` });
  }
  ok(true, 'portrait sheets written (5 neighbors × 6 expressions)');
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    await run(b, 'phone', true);
    await run(b, 'desktop', false);
    await sheets(b);
  } catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL HARBOR CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
