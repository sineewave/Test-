// V7-F playtest — species habits in the home tank (js/v7f_habits.js):
// schools stay together without overlapping and flow in loops, solitary fish keep their distance, bottom dwellers
// rest on the sand, big fish turn in wide arcs, calmer at night, no stacking after taps, startle → flee, feed mode
// (hungry fish go to food, full ones ignore it), a tame fish still comes to a tap, and a perf comparison
// (update time + 2D-canvas ops per frame, habits on vs off, 25-fish tank).
// Usage: node tools/playtests/habits7/playtest.js [shotDir]
//   iPad 820×1180 @2. Screenshots → .smoke/playtests/habits7/ (and shotDir when given).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(ROOT, '.smoke/playtests/habits7') + '/';
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) + '/' : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const E = (p, fn, a) => p.evaluate(fn, a);
const W = (p, ms) => p.waitForTimeout(ms);
async function shot(p, name) {
  await p.screenshot({ path: OUT + name + '.png' });
  if (SHOTS) fs.copyFileSync(OUT + name + '.png', SHOTS + name + '.png');
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { // count 2D calls (same buckets as tools/perf_phone.js --ops)
    const P = CanvasRenderingContext2D.prototype, c = window.__ops = {};
    const wrap = (names, key) => names.forEach(n => { const o = P[n]; if (typeof o !== 'function') return; P[n] = function () { c[key] = (c[key] || 0) + 1; return o.apply(this, arguments); }; });
    wrap(['fill', 'stroke', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText'], 'draw');
    wrap(['save'], 'save');
    wrap(['createLinearGradient', 'createRadialGradient'], 'grad');
  });
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => { localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('tank'); });
  await W(p, 900);
  await E(p, () => {
    UIManager.p5CloseModal(true);
    const gs = Game.state; Clock.hold('habits7'); gs.clock.minute = 840; gs.coins = 9999;
    window.H7 = {
      /** A fresh tank of these species (grown, content, not hungry), placed by the tank itself. */
      tank(types, o = {}) {
        const gs = Game.state, sc = Game.tank; gs.tankFish = []; sc._placed = new WeakSet(); sc._foodParticles.length = 0;
        if (sc._p7) { sc._p7.invader = null; sc._p7.coins.length = 0; } Aquarium.today(gs).invaderTried = true;
        for (const t of types) { const f = new Fish(t, 'tank'); f.age = 9000; f.birthScale = 0.9; f.mood = o.mood ?? 70; f.hunger = o.hunger ?? 20; f.tameness = o.tame ?? 10; Aquarium.ensureFish?.(f); f.mood = o.mood ?? 70; f.hunger = o.hunger ?? 20; gs.tankFish.push(f); }
        sc._placeNewFish();
        return gs.tankFish.length;
      },
      /** Run the tank for `secs` at 30 fps (no drawing), calling probe every `every` s. */
      sim(secs, every, probe) { const sc = Game.tank, dt = 1 / 30; let acc = 0; for (let i = 0, n = Math.round(secs / dt); i < n; i++) { sc.update(dt); acc += dt; if (probe && acc >= every) { acc = 0; probe(sc); } } },
      /** Normalised body distance (1 = bodies touch), as the habits system measures it. */
      q(a, c) { const ha = Habits.peek(a), hc = Habits.peek(c); return Math.hypot((c.x - a.x) / (ha.rx + hc.rx), (c.y - a.y) / ((ha.ry + hc.ry) * 1.15)); },
      minQ(list) { let m = 9; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) m = Math.min(m, this.q(list[i], list[j])); return m; },
      out(sc) { const b = sc._fishBounds(); return Game.state.tankFish.filter(f => { const h = Habits.peek(f); return f.x - h.rx < -4 || f.x + h.rx > sc.W + 4 || f.y < b.minY * 0.8 || f.y > sc.H - 10; }).map(f => f.def.name + '@' + Math.round(f.x) + ',' + Math.round(f.y)); },
    };
  });

  /* ---------- 0. the behaviour table ---------- */
  const tab = await E(p, () => ({ n: Habits.table().length, neon: Habits.profile({ def: FISH_TYPES[36] }), betta: Habits.profile({ def: FISH_TYPES[9] }), flat: Habits.profile({ def: FISH_TYPES[26] }), shark: Habits.profile({ def: FISH_TYPES[11] }), sh: Habits.profile({ def: FISH_TYPES[24] }), on: Habits.on }));
  ok(tab.on && tab.n >= 80, `every species has a behaviour profile (${tab.n})`);
  ok(tab.neon.social === 'school' && tab.betta.social === 'solo' && tab.betta.terr && tab.flat.layer === 'bottom' && tab.shark.move === 'cruise' && tab.sh.up,
    `霓虹灯鱼 school · 斗鱼 solitary + territorial · 比目鱼 bottom · 鲨鱼 cruise · 海马 upright`);

  /* ---------- 1. schools: cohesive, no overlap, turning together in loops ---------- */
  const sch = await E(p, () => {
    H7.tank([36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 69, 69, 69, 69, 69, 69, 5, 11, 26]);
    const sc = Game.tank, neon = Game.state.tankFish.filter(f => f.type === 36), hatch = Game.state.tankFish.filter(f => f.type === 69);
    H7.sim(20, 0); // settle: fish are dropped in at random spots and gather first
    const r = { spread: [], align: [], minQ: 9, minQall: 9, ang: 0, path: 0, out: [] };
    let lastA = null, last = null;
    H7.sim(60, 0.5, () => {
      for (const S of [neon, hatch]) {
        let cx = 0, cy = 0, ax = 0, ay = 0; for (const f of S) { cx += f.x; cy += f.y; const h = Habits.peek(f), m = Math.hypot(h.vx, h.vy) || 1; ax += h.vx / m; ay += h.vy / m; }
        cx /= S.length; cy /= S.length;
        let sp = 0; for (const f of S) sp += Math.hypot(f.x - cx, f.y - cy); r.spread.push(sp / S.length);
        r.align.push(Math.hypot(ax, ay) / S.length);
        if (S === neon) { const O = Habits._O.get(36), a = Math.atan2((cy - O.cy) / O.ry, (cx - O.cx) / O.rx); if (lastA != null) { let d = a - lastA; d = Math.atan2(Math.sin(d), Math.cos(d)); r.ang += d; } lastA = a; if (last) r.path += Math.hypot(cx - last[0], cy - last[1]); last = [cx, cy]; }
        r.minQ = Math.min(r.minQ, H7.minQ(S));
      }
      r.minQall = Math.min(r.minQall, H7.minQ(Game.state.tankFish));
      r.out.push(...H7.out(sc));
    });
    const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
    const srt = r.spread.slice().sort((a, c) => a - c);
    return { spread: avg(r.spread), spreadMax: srt[Math.floor(srt.length * 0.9)], align: avg(r.align), minQ: r.minQ, minQall: r.minQall, laps: Math.abs(r.ang) / (Math.PI * 2), path: r.path, W: sc.W, out: [...new Set(r.out)].slice(0, 5) };
  });
  ok(sch.spread < sch.W * 0.14 && sch.spreadMax < sch.W * 0.3, `schools stay together (mean spread ${sch.spread.toFixed(0)}px, 90th percentile ${sch.spreadMax.toFixed(0)}px, tank ${sch.W}px)`);
  ok(sch.align > 0.6, `school members swim the same way (alignment ${sch.align.toFixed(2)})`);
  ok(sch.minQ >= 0.6 && sch.minQall >= 0.55, `no two fish overlap (closest school pair ${sch.minQ.toFixed(2)}, closest of all ${sch.minQall.toFixed(2)} body widths)`);
  ok(sch.path > sch.W * 0.8 && sch.laps >= 0.5, `the shoal flows around the tank (${(sch.path / sch.W).toFixed(1)} tank widths, ${sch.laps.toFixed(2)} laps in 60 s)`);
  ok(!sch.out.length, `nobody leaves the tank ${sch.out.join(' ')}`);

  /* ---------- 2. solitary fish keep their distance; territorial ones chase briefly ---------- */
  const solo = await E(p, () => {
    H7.tank([9, 9, 9, 37, 37, 46, 15, 15, 15, 15, 15, 15]);
    const F = Game.state.tankFish, so = F.filter(f => Habits.profile(f).social === 'solo'), gr = F.filter(f => f.type === 15);
    const nn = (f, all) => Math.min(...all.filter(o => o !== f).map(o => H7.q(f, o)));
    H7.sim(5, 0);
    let sS = 0, sG = 0, n = 0, chases = 0, close = 0;
    H7.sim(40, 0.5, () => { for (const f of so) { const d = nn(f, F); sS += d; if (d < 1.2 && !Habits.peek(f).chase) close++; } for (const f of gr) sG += nn(f, gr); n++; for (const f of so) if (Habits.peek(f).chase) chases++; });
    return { solo: sS / n / so.length, group: sG / n / gr.length, chases, close: close / n / so.length };
  });
  ok(solo.solo > 1.8 && solo.close < 0.35 /* statistical: a short sample can catch two passing fish */, `solitary fish keep their distance (nearest neighbour ${solo.solo.toFixed(2)} body widths, within 1.2 only ${(solo.close * 100).toFixed(0)}% of the time; 小群 草金鱼 among themselves ${solo.group.toFixed(2)})`);
  ok(solo.chases >= 1, `territorial 斗鱼 / 地图鱼 now and then chase an intruder off (${solo.chases} samples)`);

  /* ---------- 3. bottom dwellers rest on the sand and occasionally glide ---------- */
  const bot = await E(p, () => {
    H7.tank([26, 26, 32, 23, 63, 1, 1, 2]);
    const sc = Game.tank, B = Game.state.tankFish.filter(f => Habits.profile(f).layer === 'bottom');
    H7.sim(4, 0);
    const r = B.map(f => ({ n: f.def.name, on: 0, all: 0, x0: f.x, moved: 0, maxUp: 0 }));
    H7.sim(50, 0.25, () => B.forEach((f, i) => { const h = Habits.peek(f), y = Habits._sandRest(sc, f, h, f.x), d = y - f.y; r[i].all++; if (Math.abs(d) < 6) r[i].on++; r[i].moved = Math.max(r[i].moved, Math.abs(f.x - r[i].x0)); r[i].maxUp = Math.max(r[i].maxUp, d / h.ry); }));
    return r.map(o => ({ n: o.n, on: +(o.on / o.all).toFixed(2), moved: Math.round(o.moved), up: +o.maxUp.toFixed(1) }));
  });
  const rest = bot.filter(o => /比目鱼|鲶鱼|海参/.test(o.n));
  ok(rest.length === 4 && rest.every(o => o.on >= 0.6 && o.up <= 0.7), `比目鱼 / 鲶鱼 / 海参 lie on the sand most of the time ${JSON.stringify(rest)}`);
  ok(rest.filter(o => o.moved > 15).length >= 2, `…and now and then glide along it`);
  const ray = bot.find(o => o.n === '蓝点魟');
  ok(ray && ray.up > 0.8 && ray.up < 4, `蓝点魟 glides in waves just above the floor ${JSON.stringify(ray)}`);

  /* ---------- 4. big fish turn in wide arcs, small fish twitch ---------- */
  const arc = await E(p, () => {
    H7.tank([11, 42, 2, 2, 28, 28, 28]);
    const F = Game.state.tankFish;
    H7.sim(4, 0);
    const st = F.map(f => ({ n: f.def.name, a: Habits.peek(f).a, rate: 0, r: [], L: Habits.peek(f).L, top: Habits.peek(f).s }));
    H7.sim(40, 1 / 30, () => F.forEach((f, i) => { const h = Habits.peek(f); let d = h.a - st[i].a; d = Math.atan2(Math.sin(d), Math.cos(d)); st[i].a = h.a; const w = Math.abs(d) * 30; st[i].rate = Math.max(st[i].rate, w); st[i].top = Math.max(st[i].top, h.s); if (w > 0.05 && h.s > 0.7 * st[i].top) st[i].r.push(h.s / w); }));
    return st.map(o => ({ n: o.n, rate: +o.rate.toFixed(2), rMin: Math.round(o.r.length ? Math.min(...o.r) : 999), L: Math.round(o.L) }));
  });
  const shark = arc.find(o => o.n === '鲨鱼'), small = arc.filter(o => /小丑鱼|弓箭鱼/.test(o.n));
  ok(shark.rMin >= 30 && shark.rate <= 0.4 /* turn rate is the real limit; a flee can tighten one arc */ && small.every(o => o.rate > shark.rate * 3), `big fish turn in wide arcs (鲨鱼 tightest turn ${shark.rMin}px, max ${shark.rate} rad/s; small fish up to ${small.map(o => o.rate).join('/')} rad/s)`);

  /* ---------- 5. calmer at night ---------- */
  const night = await E(p, () => {
    const speed = minute => { Game.state.clock.minute = minute; H7.tank([1, 1, 1, 4, 4, 15, 15, 47]); H7.sim(3, 0); let s = 0, n = 0; H7.sim(20, 0.5, () => { for (const f of Game.state.tankFish) { s += Habits.peek(f).s; n++; } }); return s / n; };
    const day = speed(840), nt = speed(90); Game.state.clock.minute = 840;
    return { day, nt };
  });
  ok(night.nt < night.day * 0.8, `calmer at night (mean speed ${night.day.toFixed(1)} → ${night.nt.toFixed(1)} px/s)`);

  /* ---------- 6. startle → flee, and no stacking after taps ---------- */
  await E(p, () => { H7.tank([1, 1, 4, 4, 15, 15, 13, 13, 13, 13, 47, 5]); H7.sim(4, 0); document.querySelectorAll('#notification-area > *').forEach(n => n.remove()); });
  const tapAt = await E(p, () => {
    const sc = Game.tank, F = Game.state.tankFish, b = sc._fishBounds();
    // an empty spot of water next to a fish
    const f = F[0]; let x = f.x + Math.max(60, Habits.peek(f).rx + 40) * (f.x < sc.W / 2 ? 1 : -1), y = f.y;
    for (const o of F) if (o !== f && Math.hypot(o.x - x, o.y - y) < 40) y += 50;
    y = Math.max(b.minY + 20, Math.min(b.maxY - 20, y));
    const r = Game.canvas.getBoundingClientRect();
    return { x, y, cx: r.left + x * r.width / sc.W, cy: r.top + y * r.height / sc.H, d0: F.map(o => Math.hypot(o.x - x, o.y - y)) };
  });
  await p.touchscreen.tap(tapAt.cx, tapAt.cy);
  const fled = await E(p, a => {
    const F = Game.state.tankFish, near = F.map((f, i) => [f, i]).filter(([f, i]) => a.d0[i] < 130);
    const flee = near.map(([f]) => f.fleeTimer > 0);
    H7.sim(0.6, 0);
    return { n: near.length, flee: flee.filter(Boolean).length, away: near.filter(([f, i]) => Math.hypot(f.x - a.x, f.y - a.y) > a.d0[i] + 8).length };
  }, tapAt);
  ok(fled.n >= 1 && fled.flee === fled.n && fled.away >= Math.ceil(fled.n * 0.75), `a tap on the water startles the fish nearby and they flee (${fled.flee}/${fled.n} startled, ${fled.away} moved away)`);
  for (let i = 0; i < 6; i++) { await p.touchscreen.tap(tapAt.cx + (i % 2) * 6, tapAt.cy); await W(p, 120); }
  await W(p, 300);
  const stack = await E(p, a => {
    let minQ = 9; H7.sim(4, 0.25, () => { minQ = Math.min(minQ, H7.minQ(Game.state.tankFish)); });
    const F = Game.state.tankFish, at = F.filter(f => Math.hypot(f.x - a.x, f.y - a.y) < 60).length;
    let cl = 0; for (const f of F) cl = Math.max(cl, F.filter(o => o === f || H7.q(f, o) < 0.7).length);
    return { minQ, at, cl };
  }, tapAt);
  ok(stack.minQ >= 0.55 && stack.at <= 1 && stack.cl <= 2, `no stacking after repeated taps (closest pair ${stack.minQ.toFixed(2)} body widths, ${stack.at} fish at the tap, biggest clump ${stack.cl})`);

  /* ---------- 7. feed mode: hungry fish go to food, full ones ignore it ---------- */
  const feed = await E(p, () => {
    H7.tank([1, 1, 15, 15, 4, 4]);
    const sc = Game.tank, F = Game.state.tankFish; H7.sim(2, 0);
    F.forEach((f, i) => { f.hunger = i % 2 ? 5 : 90; f._u2cd = 0; });
    UIManager.tankTool('feed');
    const fx = sc.W * 0.5, fy = sc.H * 0.35; sc.u2Drop(fx, fy);
    let chaseFull = 0; const chased = F.map(() => 0); let minQ = 9;
    H7.sim(10, 0.25, () => { F.forEach((f, i) => { if (f._chasing) { if (i % 2) chaseFull++; else chased[i]++; } }); minQ = Math.min(minQ, H7.minQ(F)); });
    const r = { hungry: F.filter((f, i) => !(i % 2)).map(f => Math.round(f.hunger)), full: F.filter((f, i) => i % 2).map(f => Math.round(f.hunger)), chaseFull, chased: chased.filter((c, i) => !(i % 2)), minQ };
    UIManager.tankTool('none');
    return r;
  });
  ok(feed.chased.every(c => c > 0) && feed.hungry.filter(h => h < 90).length >= 2, `feed mode: hungry fish go to the food and eat (${feed.hungry.join('/')} ← 90, chasing ${feed.chased.join('/')})`);
  ok(feed.chaseFull === 0 && feed.full.every(h => h <= 5), `full fish ignore it (${feed.full.join('/')})`);
  ok(feed.minQ >= 0.5, `fish crowding at food still don't stack (${feed.minQ.toFixed(2)})`);

  /* ---------- 8. a tame fish still comes to a tap, happy flips still happen ---------- */
  const tame = await E(p, () => {
    H7.tank([4, 1, 1, 15], { tame: 85 }); const sc = Game.tank, f = Game.state.tankFish[0]; H7.sim(2, 0);
    const tx = f.x < sc.W / 2 ? sc.W * 0.8 : sc.W * 0.2, ty = sc.H * 0.4, d0 = Math.hypot(f.x - tx, f.y - ty);
    Bloodline.tankTap(sc, f, tx, ty); const goto = !!f._v5goto;
    H7.sim(5, 0); const d1 = Math.round(Math.hypot(f.x - tx, f.y - ty));
    Game.state.tankFish.forEach(o => { o.mood = 95; }); let rolls = 0; H7.sim(30, 0.2, () => { rolls += Game.state.tankFish.filter(o => o._p7roll > 0).length; });
    return { goto, d0: Math.round(d0), d1, rolls };
  });
  ok(tame.goto && tame.d1 < tame.d0 * 0.5, `a tame fish you tap swims over (${tame.d0} → ${tame.d1}px)`);
  ok(tame.rolls > 0, `happy fish still do flips (${tame.rolls})`);

  /* ---------- 9. the doctor shrimp still gets its patient to hold still ---------- */
  const doc = await E(p, () => {
    if (typeof U2Care === 'undefined') return null;
    H7.tank([1, 4, 15]); const gs = Game.state, sc = Game.tank, f = gs.tankFish[0];
    gs.inventory.doctor_shrimp = 1; const c = U2Care.ensure(gs); c.doctor = { id: f.id, t: 0 }; f.sick = true;
    H7.sim(8, 0); const w = sc._u2c && sc._u2c.shrimp[0] && sc._u2c.shrimp[0].working;
    const s = Habits.peek(f).s; c.doctor = null; f.sick = false;
    return { w: !!w, s };
  });
  if (doc) ok(!doc.w || doc.s < 3, `the doctor shrimp's patient holds still while cleaned (working ${doc.w}, speed ${doc.s.toFixed(1)})`);

  /* ---------- 10. perf: update time and canvas ops, habits on vs off (25 fish) ---------- */
  const perf = await E(p, () => {
    const types = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 24, 27, 28, 4, 5, 8];
    const sc = Game.tank, res = {};
    for (const on of [false, true, false, true]) {
      Habits.on = on; H7.tank(types, { mood: 70 }); H7.sim(1, 0);
      let t0 = performance.now(); for (let i = 0; i < 600; i++) sc.update(1 / 60); const ms = (performance.now() - t0) / 600;
      for (const k of Object.keys(window.__ops)) delete window.__ops[k];
      for (let i = 0; i < 60; i++) sc.render(1 / 60);
      const o = {}; for (const k in window.__ops) o[k] = window.__ops[k] / 60;
      const key = on ? 'on' : 'off'; res[key] = res[key] ? { ms: Math.min(res[key].ms, ms), ops: o } : { ms, ops: o };
    }
    Habits.on = true;
    return res;
  });
  const dOps = (perf.on.ops.draw - perf.off.ops.draw) / perf.off.ops.draw;
  console.log(`  perf  update ${perf.off.ms.toFixed(3)} → ${perf.on.ms.toFixed(3)} ms/frame · draw ${perf.off.ops.draw.toFixed(0)} → ${perf.on.ops.draw.toFixed(0)} · save ${perf.off.ops.save.toFixed(0)} → ${perf.on.ops.save.toFixed(0)} · grad ${(perf.off.ops.grad || 0).toFixed(0)} → ${(perf.on.ops.grad || 0).toFixed(0)}`);
  ok(perf.on.ms - perf.off.ms < 0.2, `25-fish tank: habits add ${(perf.on.ms - perf.off.ms).toFixed(3)} ms per update (${perf.off.ms.toFixed(3)} → ${perf.on.ms.toFixed(3)})`);
  ok(Math.abs(dOps) < 0.05 && perf.on.ops.save - perf.off.ops.save <= 26, `canvas work unchanged (draw calls ${(dOps * 100).toFixed(1)}%, +${(perf.on.ops.save - perf.off.ops.save).toFixed(0)} save/frame for body pitch)`);

  /* ---------- 11. screenshots: a mixed tank, then a school circling (1 s apart) ---------- */
  await E(p, () => {
    H7.tank([36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 13, 13, 13, 13, 13, 13, 5, 5, 8, 9, 26, 32, 23, 24, 11, 2, 2, 63]);
    Game.state.tankFish.forEach(f => { f.mood = 70; }); H7.sim(8, 0);
    document.querySelectorAll('#notification-area > *').forEach(n => n.remove());
  });
  for (let i = 0; i < 3; i++) { await W(p, 2500); await shot(p, `mixed_${i + 1}`); }
  await E(p, () => { H7.tank([36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 5, 26, 11]); Game.state.tankFish.forEach(f => { f.mood = 70; }); H7.sim(8, 0); document.querySelectorAll('#notification-area > *').forEach(n => n.remove()); });
  for (let i = 0; i < 6; i++) { await W(p, 1000); await shot(p, `school_${i + 1}`); }

  ok(!errs.length, `no page errors ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
