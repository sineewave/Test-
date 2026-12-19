// V5-Q playtest — round-1 leftovers: toasts / banner vs NPC cards, headers and sheets (1); the harbor: guide bubble +
// banners vs the header, the companion's bubble vs 团子's rod, 团子 walking over to chat, the sky / tint from Atmos, iPad
// (2a–e); bloodline readability on a phone tank + 纯N / 将觉醒 on eggs and fry (3); trolling's baked layers blending and its
// season particles (4); the iPad layout pass (5); the login streak on game days (6); the breed-room awakening driven by
// waiting on state (7).
// Usage: node tools/playtests/polish5/playtest.js [phone|ipad_p|ipad_l|desktop|all]   Screenshots: .smoke/playtests/polish5/
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.env.POLISH5_SHOTS || path.join(ROOT, '.smoke/playtests/polish5')) + '/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, arg) => p.evaluate(fn, arg);
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent },
  ipad_p: { ...devices['iPad Air'], viewport: { width: 820, height: 1180 } },
  ipad_l: { ...devices['iPad Air'], viewport: { width: 1180, height: 820 } },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};

async function boot(b, kind) {
  const ctx = await b.newContext(SIZES[kind]);
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) p.errs.push('console: ' + m.text()); });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  return p;
}
/** The standard test boot; keep = keep the startup toasts (item 1 checks them). */
async function fresh(p, keep) {
  await E(p, () => { localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); });
  await W(p, 1000);
  if (!keep) await clean(p);
}
const clean = p => E(p, () => {
  UIManager.p5CloseModal(true); try { StoryTalk.close?.(true); } catch (e) { /* */ }
  document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = []; UIManager.placeToasts?.();
  GameEvents.hideBanner?.(); if (Story._sayG) Story._sayG.until = 0;
});
/** Rects (client px) of what is visible for a selector. */
const rects = (p, sel) => E(p, sel => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('hidden')).map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }), sel);
const hit = (a, b) => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
const anyHit = (A, B) => A.some(a => B.some(b => hit(a, b)));

/* ======================= 1. toasts and the news banner ======================= */
async function t1(p, K) {
  await fresh(p, true);
  // startup toasts (已跳过新手引导 + 第1天签到) over the market
  await p.waitForFunction(() => document.querySelectorAll('#notification-area .notification').length >= 2, null, { timeout: 4000 }).catch(() => {});
  await W(p, 300);
  const toasts0 = await rects(p, '#notification-area .notification:not(.leaving)');
  const furn = await rects(p, '.sub-scene-header, .npc-card, .aqua-market-board');
  ok(toasts0.length >= 1 && !anyHit(toasts0, furn), `${K} 1: startup toasts clear the market header, 龟婆婆's card and the category tiles (${toasts0.length} toasts)`);
  await p.screenshot({ path: OUT + K + '_1_boot_toasts.png' });
  // the 鱼汛 news banner + a burst of toasts
  await clean(p);
  await E(p, () => { GameEvents.debug.run('river', 2); GameEvents.announce(true); for (let i = 0; i < 3; i++) Game.notify(`测试提示 ${i + 1}：今天也要加油`, 'info'); });
  await W(p, 700);
  const ban = await rects(p, '#evg-banner.show'), ts = await rects(p, '#notification-area .notification:not(.leaving)');
  ok(ban.length === 1 && !anyHit(ban, furn), `${K} 1: the 「鱼汛」 banner keeps off 龟婆婆's bubble / name, the header and the tiles`);
  ok(ts.length >= 1 && !anyHit(ts, furn) && !anyHit(ts, ban), `${K} 1: toasts avoid the NPC card, header, tiles and the banner (${ts.length} shown)`);
  await p.screenshot({ path: OUT + K + '_1_market_news.png' });
  // long-lived news folds into a compact chip
  await p.waitForFunction(() => document.getElementById('evg-banner')?.classList.contains('v5q-chip'), null, { timeout: 7000 }).catch(() => {});
  const chip = await E(p, () => { const e = document.getElementById('evg-banner'); const r = e.getBoundingClientRect(); return { chip: e.classList.contains('v5q-chip'), h: r.height, w: r.width, shown: e.classList.contains('show') }; });
  ok(chip.chip && chip.shown && chip.h <= 48 && chip.w <= 310, `${K} 1: after a few seconds the banner folds into a compact chip (${Math.round(chip.w)}×${Math.round(chip.h)})`);
  const chipR = await rects(p, '#evg-banner.show');
  ok(!anyHit(chipR, furn), `${K} 1: the chip stays off the NPC card / header too`);
  await p.screenshot({ path: OUT + K + '_1_market_chip.png' });
  await E(p, () => document.getElementById('evg-banner').click()); await W(p, 200);
  ok(await E(p, () => !document.getElementById('evg-banner').classList.contains('v5q-chip')), `${K} 1: tapping the chip unfolds the full news line`);
  // a banner with a call to action (夏日祭 去捞金鱼) never folds its button away — also when it follows a folding one
  await W(p, 4400);
  await E(p, () => GameEvents.showBanner({ title: '夏日祭 · 第 1/3 天', sub: '镇上的小摊开张了', act: { label: '去捞金鱼', fn: 'void 0' }, life: 9000 }));
  await W(p, 4800);
  ok(await E(p, () => { const b = document.querySelector('#evg-banner .evg-b-act'); return !!b && b.getClientRects().length > 0 && !document.getElementById('evg-banner').classList.contains('v5q-chip'); }), `${K} 1: an action banner keeps its 去捞金鱼 button (no fold, no stale fold timer)`);
  await E(p, () => GameEvents.hideBanner());
  // the harbor header
  await clean(p);
  await E(p, () => { Harbor.debug.unlock(); const h = Harbor.ensure(); h.intro = 1; h.seen.firstVisit = 1; Game.switchScene('harbor'); });
  await W(p, 700); await clean(p);
  await E(p, () => { for (let i = 0; i < 2; i++) Game.notify(`港湾提示 ${i + 1}`, 'info'); });
  await W(p, 500);
  ok(!anyHit(await rects(p, '#notification-area .notification:not(.leaving)'), await rects(p, '.hb-head')), `${K} 1: toasts in the harbor clear its header`);
  // a sheet on phones / a drawer on wide screens
  await clean(p);
  await E(p, () => { Game.switchScene('tank'); UIManager.openPanel('basket'); });
  await W(p, 500);
  await E(p, () => { for (let i = 0; i < 3; i++) Game.notify(`面板提示 ${i + 1}`, 'info'); });
  await W(p, 500);
  const pan = await rects(p, '#panel-basket .panel-header, #panel-basket button');
  ok(!anyHit(await rects(p, '#notification-area .notification:not(.leaving)'), pan), `${K} 1: with a sheet / drawer open, toasts never sit on its header or buttons`);
  await E(p, () => UIManager.closePanel()); await W(p, 400);
}

/* ======================= 2. the harbor ======================= */
async function t2(p, K) {
  await fresh(p);
  await E(p, () => { Harbor.debug.unlock(); const h = Harbor.ensure(); h.intro = 1; h.seen.firstVisit = 1; Clock.hold('t2'); Game.state.clock.minute = 600; Game.switchScene('harbor'); });
  await W(p, 900); await clean(p);
  // (a) a guide line pointing at the top bar + a banner: neither sits on the harbor header
  await E(p, () => { Story.say({ who: 'cat', text: '去镇上的海洋研究所找海獭博士吧。', el: document.querySelector('.scene-tab[data-scene="city"]'), ms: 9000 }); GameEvents.debug.run('river', 2); GameEvents.announce(true); });
  await W(p, 700);
  const head = await rects(p, '.hb-head'), sb = await rects(p, '#story-bubble'), bn = await rects(p, '#evg-banner.show');
  ok(sb.length && !anyHit(sb, head), `${K} 2a: the story guide bubble drops below the harbor header`);
  ok(bn.length && !anyHit(bn, head) && !anyHit(bn, sb), `${K} 2a: the event banner clears the header and the guide bubble`);
  await p.screenshot({ path: OUT + K + '_2a_harbor_header.png' });
  await clean(p);

  // (c) 团子 is in the harbor and walks over to a neighbor you tap
  const me0 = await E(p, () => !!HarborScene.me && Number.isFinite(HarborScene.me.x));
  ok(me0, `${K} 2c: 团子 stands in the harbor (Cat renderer)`);
  const id = await E(p, () => HARBOR_IDS.filter(i => HarborScene.actors[i]?.vis).sort((a, b) => Math.abs(HarborScene.actors[b].x - HarborScene.me.x) - Math.abs(HarborScene.actors[a].x - HarborScene.me.x))[0]);
  await E(p, id => HarborUI.open(id), id);
  const walked = await p.waitForFunction(id => HarborScene.meArrived(id), id, { timeout: 25000 }).then(() => true).catch(() => false);
  await W(p, 400);
  const st = await E(p, id => { const m = HarborScene.me, a = HarborScene.actors[id]; return { dx: m.x - a.x, dy: m.y - a.y, mf: m.facing, af: a.facing, boat: HarborScene._zone(a) === 'boat' }; }, id);
  ok(walked && Math.abs(st.dx) <= 56 && Math.abs(st.dy) <= 30, `${K} 2c: tapping ${id} sends 团子 walking over to stand beside them (dx ${Math.round(st.dx)}, dy ${Math.round(st.dy)})`);
  ok(st.mf === (st.dx < 0 ? 1 : -1) && (st.boat || st.af === (st.dx < 0 ? -1 : 1)), `${K} 2c: during the chat 团子 and the neighbor face each other`);
  if (K === 'phone') { // the card is a bottom sheet: both cats stay above it
    const vis = await E(p, id => { const card = HarborUI.card().getBoundingClientRect(), cv = HarborScene.cv.getBoundingClientRect(); const feet = a => (a.y - HarborScene.cam.y) * HarborScene.cam.s + cv.top; return { me: feet(HarborScene.me), a: feet(HarborScene.actors[id]), top: card.top }; }, id);
    ok(vis.me < vis.top + 4 && vis.a < vis.top + 4, `${K} 2c: 团子 and the neighbor stay above the bottom-sheet card`);
  }
  await p.screenshot({ path: OUT + K + '_2c_tuanzi_chat.png' });
  // a neighbor who is out: 团子 waits by their door
  const out = await E(p, () => { HarborUI.close(); const c = Game.state.clock; c.minute = 23 * 60 + 30; HarborScene._placeActors(); return HARBOR_IDS.find(i => !HarborScene.actors[i]?.vis) || null; });
  if (out) {
    await E(p, id => HarborUI.open(id), out);
    const door = await p.waitForFunction(id => HarborScene.meArrived(id), out, { timeout: 30000 }).then(() => true).catch(() => false);
    const dd = await E(p, id => { const d = HarborScene._spotPos(HARBOR_CATS[id].home), m = HarborScene.me; return Math.hypot(m.x - d.x, m.y - d.y); }, out);
    ok(door && dd < 60, `${K} 2c: a neighbor who is home asleep / away — 团子 walks to their door (${Math.round(dd)} units)`);
    await E(p, () => HarborUI.close());
  }
  await E(p, () => { Game.state.clock.minute = 600; HarborScene._placeActors(true); });

  if (K === 'desktop') {
    // (d) sky + light from V5-V's Atmos at dawn / golden / dusk / 20:30 / night and in four seasons; no stacked weather tint
    const sky = await E(p, async () => {
      const out = []; const c = Game.state.clock;
      const cases = [['dawn', 5, 400, 'sunny'], ['golden', 5, 1050, 'sunny'], ['dusk', 5, 1140, 'sunny'], ['2030', 5, 1230, 'sunny'], ['night', 5, 1320, 'sunny'],
        ['spring', 5, 720, 'cloudy'], ['summer', 33, 720, 'sunny'], ['autumn', 61, 1100, 'sunny'], ['winter', 89, 1320, 'rainy'], ['storm', 40, 720, 'storm']];
      const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const [n, d, m, wx] of cases) {
        c.day = d; c.minute = m; c.wx = { today: wx, changeAt: null, changeTo: null, tomorrow: wx };
        HarborScene.cache.key = ''; await raf(); await raf();
        const env = HarborScene.env(), P = Atmos.palette(undefined, wx, true);
        // sample the sky at the very top of the baked layer (world y≈4) against Atmos' sky top
        const C = HarborScene.cache.cv, k = HarborScene.cam.s * HarborScene.dpr, g = C.getContext('2d');
        const px = g.getImageData(Math.round(80 * k), Math.round(4 * k), 1, 1).data, top = P.sky.top;
        const dist = Math.hypot(px[0] - top[0], px[1] - top[1], px[2] - top[2]);
        const oldWx = ['rgb(110,125,140)', 'rgb(80,96,116)', 'rgb(32,40,60)'];
        out.push({ n, phase: P.phase, tod: env.tod, atmos: !!env.atmos, dist: Math.round(dist), stacked: (env.tint || []).some(([col]) => oldWx.includes(col)), clock: getCurrentTimeOfDay(), lights: env.lightsOn, lamp: P.lamp });
      }
      return out;
    });
    for (const s of sky) ok(s.atmos && s.dist < 30 && !s.stacked, `${K} 2d: harbor ${s.n} — sky from Atmos (Δ${s.dist}), land tint from the palette, no stacked weather tint`);
    const s2030 = sky.find(s => s.n === '2030');
    ok(s2030.phase === 'night' && s2030.tod === 'night' && s2030.clock === 'evening', `${K} 2d: at 20:30 the harbor follows Atmos' night (no sun in a night sky; the 4-step clock still says ${s2030.clock})`);
    ok(sky.find(s => s.n === 'night').lights && !sky.find(s => s.n === 'summer').lights, `${K} 2d: lamps follow the palette (on at night, off at noon)`);
    for (const n of ['dawn', 'dusk', 'night', 'winter']) {
      const s = sky.find(x => x.n === n), [, d, m, wx] = [['dawn', 5, 400, 'sunny'], ['dusk', 5, 1140, 'sunny'], ['night', 5, 1320, 'sunny'], ['winter', 89, 1320, 'rainy']].find(x => x[0] === n);
      await E(p, ([d, m, wx]) => { const c = Game.state.clock; c.day = d; c.minute = m; c.wx = { today: wx, changeAt: null, changeTo: null, tomorrow: wx }; HarborScene.cache.key = ''; }, [d, m, wx]);
      await W(p, 500); await p.screenshot({ path: OUT + K + `_2d_harbor_${n}.png` }); void s;
    }
    await E(p, () => { const c = Game.state.clock; c.day = 1; c.minute = 600; c.wx = { today: 'sunny', changeAt: null, changeTo: null, tomorrow: 'sunny' }; });
  }
  if (K.startsWith('ipad')) { // (e) iPad portrait / landscape
    await E(p, () => { HarborUI.close(); Game.switchScene('harbor'); }); await W(p, 700); await clean(p);
    const lay = await E(p, () => {
      const hd = document.querySelector('.hb-head').getBoundingClientRect(), ch = document.querySelector('.hb-chips').getBoundingClientRect(), vp = document.getElementById('viewport').getBoundingClientRect();
      const btns = [...document.querySelectorAll('.hb-head button')].map(b => b.getBoundingClientRect());
      return { inside: btns.every(r => r.right <= innerWidth + 1 && r.left >= -1 && r.height >= 40), chips: ch.bottom <= vp.bottom + 1 && ch.top > hd.bottom, scale: HarborScene.cam.s, viewW: HarborScene.viewW };
    });
    ok(lay.inside && lay.chips, `${K} 2e: harbor header buttons on screen (≥ 40 px), the neighbor chips inside the view`);
    ok(lay.scale >= 0.8 && lay.scale <= 2.2, `${K} 2e: harbor camera scale is sane (${lay.scale.toFixed(2)}, ${Math.round(lay.viewW)} units wide)`);
    await E(p, id => HarborUI.open(id), id); await p.waitForFunction(id => HarborScene.meArrived(id), id, { timeout: 25000 }).catch(() => {}); await W(p, 400);
    const cov = await E(p, id => { const card = HarborUI.card().getBoundingClientRect(), cv = HarborScene.cv.getBoundingClientRect(); const sp = a => ({ x: (a.x - HarborScene.cam.x) * HarborScene.cam.s + cv.left, y: (a.y - HarborScene.cam.y - 30) * HarborScene.cam.s + cv.top }); const pts = [sp(HarborScene.actors[id]), sp(HarborScene.me)]; return pts.some(q => q.x > card.left && q.x < card.right && q.y > card.top && q.y < card.bottom); }, id);
    ok(!cov, `${K} 2e: the neighbor card does not cover the neighbor or 团子`);
    await p.screenshot({ path: OUT + K + '_2e_harbor_card.png' });
    await E(p, () => HarborUI.close());
  }

  // (b) the companion's speech bubble keeps off 团子's rod (phone: the narrow dock)
  if (K === 'phone' || K === 'desktop' || K === 'ipad_p') {
    const bubbles = [];
    for (const cid of ['hb_su', 'hb_lang', 'hb_fan']) {
      await E(p, cid => { Game.state.harbor.companion = { id: cid, day: Harbor.today() }; Game.state.currentZone = 'river'; Game.switchScene('fishing'); }, cid);
      await W(p, 900); await clean(p);
      await E(p, () => { const s = Game.fishing; HarborCompanion._say = { text: Harbor._fmt('今天风好，咱们慢慢钓，鱼会来的！'), t: s.t, until: s.t + 30 }; });
      await W(p, 300);
      bubbles.push(await E(p, () => {
        const s = Game.fishing, G = s._geo(), tip = s._rodTip(G, s.rodBend || 0, s.rodSwing || 0), B = HarborCompanion.lastBubble;
        let cross = false; for (let i = 0; i <= 30; i++) { const u = i / 30, x = G.butt.x + (tip.x - G.butt.x) * u, y = G.butt.y + (tip.y - G.butt.y) * u; if (x > B.x && x < B.x + B.w && y > B.y && y < B.y + B.h) cross = true; }
        return { clear: B.clear, cross, dock: G.dockW };
      }));
    }
    ok(bubbles.every(b => b.clear && !b.cross), `${K} 2b: the companion's bubble never crosses 团子's rod or the HUD (dock ${bubbles[0].dock}px; ${bubbles.map(b => b.clear && !b.cross ? 'ok' : 'X').join(' ')})`);
    await p.screenshot({ path: OUT + K + '_2b_companion.png' });
    await E(p, () => { Game.state.harbor.companion = null; Game.switchScene('home'); });
    await W(p, 300);
  }
  await E(p, () => Clock.release('t2'));
}

/* ======================= 3. bloodline readability ======================= */
const LINE = () => {
  window.T5 = {
    line(type, gens, opts = {}) {
      let A = new Fish(type, 'tank'), B = new Fish(type, 'tank');
      const g0 = A.genes; g0.PT = [g0.PT[0], g0.PT[0]]; A.genes = Genetics2.sanitize(g0);
      A.gender = 'M'; B.gender = 'F'; B.genes = JSON.parse(JSON.stringify(A.genes));
      for (let g = 2; g <= gens; g++) {
        const mk = gd => { const c = new Fish(type, 'tank'); c.genes = JSON.parse(JSON.stringify(A.genes)); c.genes.gen = g; c.gender = gd; c.parentA = ancestorSnap(A); c.parentB = ancestorSnap(B); c.generation = g; c.age = 9000; c.birthScale = 1; c.hunger = 15; c.mood = 85; return c; };
        const a = mk('M'), b = mk('F'); A = a; B = b;
      }
      A.age = B.age = 9000; A.birthScale = B.birthScale = 1;
      return opts.pair ? [A, B] : A;
    },
  };
  Bloodline._busy = () => true;
};
async function t3(p, K) {
  await fresh(p);
  await E(p, LINE);
  // a phone-scale stage: an on-screen canvas drawn at the tank's world → screen scale (0.875)
  const m = await E(p, () => {
    const mk = () => { const c = document.createElement('canvas'); c.width = 400; c.height = 240; c.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:120px;z-index:99999'; document.body.appendChild(c); const g = c.getContext('2d'); g.setTransform(1.75, 0, 0, 1.75, 0, 0); return [c, g]; };
    const bg = g => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0d2c3e'; g.fillRect(0, 0, 400, 240); g.restore(); };
    // crown on a small Lv5 clownfish
    const f = new Fish(2, 'tank'); f.age = 9000; f.birthScale = 1; f.level = 5; f.x = 60; f.y = 80; f.facing = f.targetFacing = 1; f.flipT = 1;
    let [c, g] = mk(); bg(g); const D = Bloodline.dims(f); Bloodline.crown(g, f, 20, 0, D);
    const d = g.getImageData(0, 0, 400, 240).data; let x0 = 1e9, x1 = -1;
    for (let y = 0; y < 240; y++) for (let x = 0; x < 400; x++) { const i = (y * 400 + x) * 4; if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
    const crownCss = (x1 - x0 + 1) / 2; c.remove();
    // aura: lit pixels of an awakened star fish on screen vs the same draw on an offscreen bitmap (no boost)
    const s = T5.line(27, 5); s.x = 60; s.y = 60; s.facing = s.targetFacing = 1; s.flipT = 1;
    const lit = g => { const d = g.getImageData(0, 0, 400, 240).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 3 * 70) n++; return n; };
    [c, g] = mk(); bg(g); drawFish(g, s, 0.016); const on = lit(g); c.remove();
    const off = document.createElement('canvas'); off.width = 400; off.height = 240; const go = off.getContext('2d'); go.setTransform(1.75, 0, 0, 1.75, 0, 0); bg(go); drawFish(go, s, 0.016); const offN = lit(go);
    // ink trail on dark water: swim an awakened eel across for ~1 s and look for pale pixels behind it
    const e = T5.line(10, 5); e.x = 150; e.y = 70; e.facing = e.targetFacing = -1; e.flipT = 1;
    [c, g] = mk();
    for (let i = 0; i < 60; i++) { bg(g); e.x -= 1.2; drawFish(g, e, 1 / 60); }
    const dd = g.getImageData(0, 0, 400, 240).data; let pale = 0;
    for (let y = 60; y < 200; y++) for (let x = Math.round((e.x + 30) * 1.75); x < 380; x++) { const i = (y * 400 + x) * 4; if (dd[i] + dd[i + 1] + dd[i + 2] > 3 * 60 && Math.abs(dd[i] - dd[i + 2]) < 70) pale++; }
    c.remove();
    return { crownCss, on, offN, pale, aw: Bloodline.awStyle(e) };
  });
  ok(m.crownCss >= 12, `${K} 3: the Lv 5 crown is at least 12 px wide at phone tank scale (${m.crownCss.toFixed(1)} px)`);
  ok(m.on > m.offN * 1.15, `${K} 3: awakened auras are lifted at phone scale (${m.offN} → ${m.on} lit px), thumbnails keep their look`);
  ok(m.aw === 'ink' && m.pale > 40, `${K} 3: the 水墨留痕 trail shows a pale rim / wash on dark water (${m.pale} pale px)`);
  // the live tank (screenshot)
  await E(p, () => { const gs = Game.state; Clock.hold('t3'); gs.tankFish.length = 0; [7, 1, 27, 10, 43, 76].forEach((t, i) => { const f = T5.line(t, 5); f.level = i % 2 ? 5 : 3; gs.tankFish.push(f); }); Game.switchScene('tank'); });
  await W(p, 2200); await clean(p); await p.screenshot({ path: OUT + K + '_3_tank_aura.png' });
  // eggs / fry carry their line generation
  const gen = await E(p, () => {
    const gs = Game.state; gs.tankFish.length = 0;
    const [a, b] = T5.line(8, 3, { pair: true }); gs.tankFish.push(a, b); Game.moveToBreedRoom(0, 1);
    const br = gs.breedRoom, lay = () => { const o = Game.nextEggAt; Game.nextEggAt = () => 0; br.lastEggTime = 0; try { Game._checkBreedRoom(); } finally { Game.nextEggAt = o; } };
    for (let i = 0; i < 5 && !br.eggs.length; i++) lay();
    const eggs = br.eggs.map(e => Bloodline.genLabel(e));
    for (const e of br.eggs) e.hatchAt = 0; Game._checkBreedRoom();
    const fry = br.fry.map(f => Bloodline.genLabel(f)), depth = br.fry.map(f => Bloodline.depth(f));
    (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed'));
    return { eggs, fry, depth };
  });
  await W(p, 700);
  const chips = await E(p, () => [...document.querySelectorAll('#panel-breed .v5q-gen')].map(e => e.textContent));
  ok(gen.eggs.includes('纯4') && gen.fry.includes('纯4'), `${K} 3: eggs and fry of a gen-3 pure pair read 「纯4」 (eggs ${gen.eggs.join('/')}, fry ${gen.fry.join('/')})`);
  ok(!chips.includes('纯4'), `${K} 3: V6-R — the breed sheet keeps the line chip hidden until the fry grows up (${chips.join(' ') || 'none'})`);
  await E(p, () => { const br = Game.state.breedRoom; br.fry.length = 0; br.eggs.length = 0; Game.returnFromBreedRoom('a'); Game.returnFromBreedRoom('b'); UIManager.closePanel(); Game.state.tankFish.length = 0; const [a, b] = T5.line(8, 4, { pair: true }); Game.state.tankFish.push(a, b); Game.moveToBreedRoom(0, 1); });
  await p.waitForFunction(() => { const br = Game.state.breedRoom; if (!br.eggs.length) { const o = Game.nextEggAt; Game.nextEggAt = () => 0; br.lastEggTime = 0; try { Game._checkBreedRoom(); } finally { Game.nextEggAt = o; } } return br.eggs.some(e => Bloodline.genLabel(e) === '将觉醒'); }, null, { timeout: 10000, polling: 100 }).catch(() => {});
  const aw = await E(p, () => Game.state.breedRoom.eggs.map(e => Bloodline.genLabel(e)));
  ok(aw.includes('将觉醒'), `${K} 3: eggs of a gen-4 pure pair read 「将觉醒」 (${aw.join('/')})`);
  await E(p, () => { UIManager.closePanel(); Game.switchScene('breed'); }); await W(p, 1200); await clean(p);
  await p.screenshot({ path: OUT + K + '_3_breed_tags.png' });
  await E(p, () => { (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed')); }); await W(p, 700);
  await p.screenshot({ path: OUT + K + '_3_breed_sheet.png' });
  await E(p, () => { UIManager.closePanel(); Clock.release('t3'); });
}

/* ======================= 4. trolling: blended palette steps, season particles ======================= */
async function enterTroll(p, day, minute, wx) {
  await E(p, ([day, minute, wx]) => {
    const gs = Game.state; gs.clock.day = day; gs.clock.minute = minute; gs.clock.wx = { today: wx, changeAt: null, changeTo: null, tomorrow: wx };
    gs.unlockedZones.push('ocean'); gs.story.ch3 = { stage: 'done' }; gs.story.ch4 = { stage: 'done' }; gs.coins = 5000; Trolling.checkUnlock(gs, true);
    Game.switchScene('zones');
  }, [day, minute, wx]);
  await W(p, 800); await clean(p);
  await p.locator('#zone-view .zc-act-troll').first().click({ force: true });
  await p.waitForFunction(() => Game.scene === 'fishing', null, { timeout: 8000 });
  await W(p, 1200); await clean(p);
  await E(p, () => Clock.hold('t4'));
}
async function t4(p, K) {
  await fresh(p);
  await enterTroll(p, 5, 1145, 'sunny');
  const r = await E(p, async () => {
    const c = Game.canvas, g = c.getContext('2d'), Wd = c.width, Hd = c.height, env = Game.fishing._troll.env;
    const pts = []; for (let i = 0; i < 12; i++) pts.push([Math.round(Wd * (0.08 + 0.07 * i)), Math.round(Hd * (0.5 + 0.035 * i))]);
    const read = () => pts.map(([x, y]) => { const d = g.getImageData(x, y, 1, 1).data; return d[0] + d[1] + d[2]; });
    const raf = () => new Promise(r => requestAnimationFrame(r)), fr = [];
    for (let i = 0; i < 8; i++) { await raf(); fr.push(read()); }
    Game.state.clock.minute = 1166; // one palette step (dusk keeps moving)
    let prevSeen = false;
    for (let i = 0; i < 110; i++) { await raf(); if (env._prev) prevSeen = true; fr.push(read()); }
    let maxStep = 0, total = 0;
    for (let k = 0; k < pts.length; k++) { total = Math.max(total, Math.abs(fr[fr.length - 1][k] - fr[0][k])); for (let i = 1; i < fr.length; i++) maxStep = Math.max(maxStep, Math.abs(fr[i][k] - fr[i - 1][k])); }
    return { maxStep, total, prevSeen, done: !env._prev };
  });
  ok(r.prevSeen && r.done, `${K} 4: a palette step keeps the old sea / underwater / swell layers and cross-fades them`);
  ok(r.total >= 4 && r.maxStep <= Math.max(3, r.total * 0.5), `${K} 4: sea + underwater blend instead of jumping (biggest frame step ${r.maxStep} of a ${r.total} change)`);
  await p.screenshot({ path: OUT + K + '_4_trolling_dusk.png' });
  const seasons = {};
  for (const [s, day, wx] of [['spring', 5, 'sunny'], ['autumn', 61, 'sunny'], ['winter', 89, 'cloudy'], ['winter_rain', 89, 'rainy']]) {
    await E(p, () => { Clock.release('t4'); Game.switchScene('home'); }); await W(p, 300);
    await enterTroll(p, day, 720, wx);
    await W(p, 600);
    seasons[s] = await E(p, () => { const e = Game.fishing._troll.env; return { kind: e._sfx ? e._sfx.kind : null, n: e._sfx ? e._sfx.p.length : 0 }; });
    if (s === 'winter') await p.screenshot({ path: OUT + K + '_4_trolling_snow.png' });
  }
  ok(!seasons.spring.kind && !seasons.autumn.kind, `${K} 4: no petals / leaves far out at sea (spring ${seasons.spring.kind}, autumn ${seasons.autumn.kind})`);
  ok(seasons.winter.kind === 'snow' && seasons.winter.n > 0 && seasons.winter.n <= 45, `${K} 4: winter snow drifts over the open sea, kept light (${seasons.winter.n} flakes)`);
  ok(seasons.winter_rain.kind === 'snow' && seasons.winter_rain.n >= seasons.winter.n, `${K} 4: winter rain falls as (heavier) snow (${seasons.winter_rain.n})`);
  await E(p, () => { Clock.release('t4'); Game.switchScene('home'); }); await W(p, 300);
}

/* ======================= 5. iPad layout pass ======================= */
async function t5(p, K) {
  await fresh(p);
  await E(p, () => { const gs = Game.state; gs.coins = 99999; Harbor.debug.unlock(); const h = Harbor.ensure(); h.intro = 1; h.seen.firstVisit = 1; gs.unlockedZones = FISHING_ZONES.map(z => z.id); });
  const bad = [];
  for (const s of ['home', 'tank', 'city', 'zones', 'shop', 'aqua', 'bounty', 'lab', 'breed', 'fishing', 'harbor']) {
    await E(p, s => Game.switchScene(s), s); await W(p, 700); await clean(p);
    const r = await E(p, () => ({ hs: document.scrollingElement.scrollWidth > innerWidth + 1, tiny: [...document.querySelectorAll('#viewport button, #viewport [role="button"]')].filter(b => { const q = b.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.bottom > 0 && q.top < innerHeight && q.right > 0 && q.left < innerWidth && Math.min(q.width, q.height) < 24 && !b.closest('svg'); }).length }));
    if (r.hs || r.tiny) bad.push(`${s}${r.hs ? ' h-scroll' : ''}${r.tiny ? ` ${r.tiny} tiny` : ''}`);
    if (['shop', 'aqua', 'fishing', 'harbor'].includes(s)) await p.screenshot({ path: OUT + K + `_5_${s}.png` });
  }
  ok(!bad.length, `${K} 5: every scene fits (no sideways scroll, no tap target under 24 px) ${bad.join(', ')}`);
  for (const id of ['basket', 'breed', 'codex', 'library', 'settings', 'save']) {
    await E(p, () => Game.switchScene('tank')); await E(p, id => UIManager.openPanel(id), id); await W(p, 600);
    const r = await E(p, id => { const pn = document.getElementById('panel-' + id).getBoundingClientRect(); return { w: pn.width, inside: pn.left >= -1 && pn.right <= innerWidth + 1 && pn.bottom <= innerHeight + 1 }; }, id);
    if (!r.inside || r.w < 300) bad.push(`panel ${id} ${Math.round(r.w)}px`);
    await E(p, () => UIManager.closePanel()); await W(p, 300);
  }
  ok(!bad.length, `${K} 5: every sheet / drawer sits on screen at a usable width ${bad.join(', ')}`);
  if (K === 'ipad_p') {
    await E(p, () => Game.switchScene('shop')); await W(p, 600); await clean(p);
    const sh = await E(p, () => { const tabs = [...document.querySelectorAll('#shop-tabs .shop-tab')].map(t => t.getBoundingClientRect()), npc = document.querySelector('#scene-shop .npc-card').getBoundingClientRect(), grid = document.querySelector('#scene-shop .shelf-grid'); return { tabsIn: tabs.every(t => t.right <= innerWidth - 4), npcW: npc.width, npcH: npc.height, cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0 }; });
    ok(sh.tabsIn && sh.npcW > 700 && sh.npcH < 170 && sh.cols >= 4, `${K} 5: iPad portrait — NPC card is a top strip (${Math.round(sh.npcW)}×${Math.round(sh.npcH)}), all six shop tabs visible, ${sh.cols} shelf columns`);
    const dk = await E(p, () => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); const G = Game.fishing._geo(); return G.dockW0; });
    ok(dk >= 140, `${K} 5: iPad portrait — a roomier dock so 团子 is not tiny (${dk}px)`);
  }
}
async function t5phone(p, K) {
  // the phone layout must not regress: the NPC card keeps its compact grid, shop tabs fill the row, the dock stays as V5-V set it
  await fresh(p);
  await E(p, () => Game.switchScene('shop')); await W(p, 600); await clean(p);
  const r = await E(p, () => { const npc = document.querySelector('#scene-shop .npc-card'), cs = getComputedStyle(npc); const pr = document.querySelector('#scene-shop .npc-portrait').getBoundingClientRect(); return { grid: cs.display === 'grid', pw: pr.width, hs: document.scrollingElement.scrollWidth > innerWidth + 1 }; });
  const dk = await E(p, () => { Game.state.currentZone = 'river'; Game.switchScene('fishing'); return Game.fishing._geo().dockW; });
  ok(r.grid && r.pw <= 70 && !r.hs && dk === 100, `${K} 5: phone layout unchanged (compact NPC grid ${r.pw}px portrait, dock ${dk}px, no sideways scroll)`);
}

/* ======================= 6. login streak on game days ======================= */
async function t6(p, K) {
  await fresh(p);
  const r = await E(p, async () => {
    const out = {}, gs = Game.state, wait = ms => new Promise(r => setTimeout(r, ms));
    out.d1 = { s: gs.loginStreak, d: gs.loginGameDay };
    const c0 = gs.coins, p0 = gs.pearls || 0;
    gs.clock.day = 2; GameBus.emit('day:start', gs.clock);
    out.d2 = { s: gs.loginStreak, d: gs.loginGameDay, pearls: (gs.pearls || 0) - p0 };
    GameBus.emit('day:start', gs.clock); out.again = { s: gs.loginStreak, pearls: (gs.pearls || 0) - p0, coins: gs.coins - c0 };
    // save → load: no second claim for the same game day
    SaveSystem.save(1, 't', gs); const pe = gs.pearls; Game.loadSave(1); await wait(300);
    out.load = { s: Game.state.loginStreak, d: Game.state.loginGameDay, same: Game.state.pearls === pe };
    const edit = f => { const all = SaveSystem.getAll(); f(all[1].data); localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); };
    // an old save that claimed (real time) today: carried over, no double reward
    edit(d => { delete d.loginGameDay; d.lastLoginDate = new Date().toDateString(); d.loginStreak = 3; });
    Game.loadSave(1); await wait(300); out.oldToday = { s: Game.state.loginStreak, d: Game.state.loginGameDay };
    // an old save that claimed yesterday: the streak continues on this game day
    edit(d => { delete d.loginGameDay; d.lastLoginDate = new Date(Date.now() - 86400000).toDateString(); d.loginStreak = 3; });
    Game.loadSave(1); await wait(300); out.oldYday = { s: Game.state.loginStreak, d: Game.state.loginGameDay };
    // a gap in the calendar: back to day 1
    edit(d => { d.loginGameDay = 1; d.loginStreak = 5; d.clock.day = 9; });
    Game.loadSave(1); await wait(300); out.gap = { s: Game.state.loginStreak, d: Game.state.loginGameDay };
    // the real date no longer matters: a second "real day" on the same game day pays nothing
    const RealDate = Date; const fake = RealDate.now() + 3 * 86400000;
    window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fake])); } static now() { return fake; } };
    const before = Game.state.loginStreak; Game.v5qLogin(); out.realDay = Game.state.loginStreak === before;
    window.Date = RealDate;
    return out;
  });
  ok(r.d1.s === 1 && r.d1.d === 1, `${K} 6: a new game claims game day 1 (streak ${r.d1.s})`);
  ok(r.d2.s === 2 && r.d2.d === 2 && r.d2.pearls === 2, `${K} 6: the next game morning is streak day 2 (+${r.d2.pearls} 珍珠)`);
  ok(r.again.s === 2 && r.again.pearls === 2, `${K} 6: one claim per game day`);
  ok(r.load.s === 2 && r.load.d === 2 && r.load.same, `${K} 6: loading the save does not pay the same game day twice (gs.loginGameDay saved through the hooks)`);
  ok(r.oldToday.s === 3 && r.oldToday.d === 2, `${K} 6: an old real-date save that already claimed today keeps streak 3 without a double reward`);
  ok(r.oldYday.s === 4, `${K} 6: an old real-date save from yesterday continues the streak (→ ${r.oldYday.s})`);
  ok(r.gap.s === 1 && r.gap.d === 9, `${K} 6: a gap in game days restarts at day 1`);
  ok(r.realDay, `${K} 6: the real date changing does not grant a new day`);
}

/* ======================= 7. breed room awakening, waited on state ======================= */
async function t7(p, K) {
  await fresh(p);
  await E(p, LINE);
  await E(p, () => {
    const gs = Game.state; gs.tankFish.length = 0; gs.basket.length = 0; gs.inventory.brine_shrimp = 99;
    const [a, b] = T5.line(8, 4, { pair: true }); gs.tankFish.push(a, b); Game.moveToBreedRoom(0, 1);
    window.__step = () => {
      const br = gs.breedRoom;
      if (!br.eggs.length && !br.fry.some(f => Bloodline.depth(f) === 5 && f.type === 8)) { const o = Game.nextEggAt; Game.nextEggAt = () => 0; br.lastEggTime = 0; try { Game._checkBreedRoom(); } finally { Game.nextEggAt = o; } }
      for (const e of br.eggs) e.hatchAt = 0; if (br.eggs.length) Game._checkBreedRoom();
      return br.fry.findIndex(f => Bloodline.depth(f) === 5 && f.type === 8);
    };
  });
  const found = await p.waitForFunction(() => window.__step() >= 0, null, { timeout: 20000, polling: 100 }).then(() => true).catch(() => false);
  ok(found, `${K} 7: a gen-4 pure pair's fry reach the 5th generation (waited on state)`);
  await E(p, () => { const br = Game.state.breedRoom, i = br.fry.findIndex(f => Bloodline.depth(f) === 5 && f.type === 8); Bloodline._busy = () => false; window.__n = Game.state.basket.length; for (let k = 0; k < 5; k++) Game.feedFry(i); });
  await p.waitForFunction(() => Game.state.basket.length > window.__n, null, { timeout: 8000 }).catch(() => {});
  const baby = await E(p, () => { const b = Game.state.basket[Game.state.basket.length - 1]; return b ? { d: Bloodline.depth(b), aw: Bloodline.awStyle(b) } : null; });
  ok(baby && baby.d === 5 && baby.aw === 'veil', `${K} 7: the grown fry is born 觉醒 (${JSON.stringify(baby)})`);
}

async function run(b, K) {
  console.log(`== ${K} ==`);
  const p = await boot(b, K);
  const steps = { phone: [t1, t2, t3, t4, t5phone, t6, t7], ipad_p: [t1, t2, t5], ipad_l: [t1, t2, t5], desktop: [t1, t2, t3, t4, t6] }[K];
  for (const fn of steps) {
    try { await fn(p, K); } catch (e) { ok(false, `${K} ${fn.name} threw: ${e.message.split('\n')[0]}`); try { await clean(p); } catch (e2) { /* */ } }
  }
  ok(!p.errs.length, `${K}: no page errors ${p.errs.slice(0, 3).join(' | ')}`);
  await p.context().close();
}

(async () => {
  const arg = process.argv[2] || 'all';
  const kinds = arg === 'all' ? ['phone', 'ipad_p', 'ipad_l', 'desktop'] : [arg];
  const b = await chromium.launch();
  for (const k of kinds) await run(b, k);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
