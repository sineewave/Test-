// V5-G playtest: 血脉觉醒（纯血代数、第 5 代觉醒、各科觉醒外观、加成）、鱼的等级（外观、经验来源、效果）、
// 亲昵行为（逃 / 游开 / 摆尾 / 跟手指 / 转圈）、起名（含手机输入）、存读档、旧存档。
// Usage: node tools/playtests/bloodline/playtest.js [outDir] [shotDir]
//   phone 390×844 @2 and desktop 1280×800 @2. Screenshots → outDir (default .smoke/playtests/bloodline);
//   the phone run also writes the showcase shots into shotDir when given.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = (process.argv[2] || path.resolve(ROOT, '.smoke/playtests/bloodline')).replace(/\/?$/, '/');
const SHOTS = process.argv[3] ? process.argv[3].replace(/\/?$/, '/') : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);

/** New game in the tank + page-side helpers (window.T). */
async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await p.evaluate(() => {
    localStorage.removeItem('aquaworld_saves');
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua');
    Game.switchScene('tank');
    const gs = Game.state; gs.coins = 50000; Clock.hold('test'); gs.clock.minute = 600;
    window.T = {
      // A pure line: wild founders → gen N, every generation from two siblings of the same genome.
      line(type, gens, opts = {}) {
        let A = new Fish(type, 'tank'), B = new Fish(type, 'tank');
        const g0 = A.genes; g0.PT = [g0.PT[0], g0.PT[0]]; A.genes = Genetics2.sanitize(g0);
        A.gender = 'M'; B.gender = 'F'; B.genes = JSON.parse(JSON.stringify(A.genes));
        const all = [A, B];
        for (let g = 2; g <= gens; g++) {
          const mk = gd => { const c = new Fish(type, 'tank'); c.genes = JSON.parse(JSON.stringify(A.genes)); c.genes.gen = g; c.gender = gd; c.parentA = ancestorSnap(A); c.parentB = ancestorSnap(B); c.generation = g; c.age = 9000; c.birthScale = 1; c.hunger = 15; c.mood = 85; return c; };
          const a = mk('M'), b = mk('F'); A = a; B = b; all.push(a, b);
        }
        A.age = B.age = 9000; A.birthScale = B.birthScale = 1;
        return opts.pair ? [A, B] : A;
      },
      _busy0: Bloodline._busy,
      quiet() { Bloodline._busy = () => true; },
      loud() { Bloodline._busy = T._busy0; },
      pix(fish, w = 200, h = 140) { // render a fish alone; returns {data, lit}
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
        const f = Object.assign(Object.create(Object.getPrototypeOf(fish)), fish); f.x = w / 2; f.y = h / 2; f.facing = f.targetFacing = 1; f.flipT = 1;
        drawFish(g, f, 0.016);
        const d = g.getImageData(0, 0, w, h).data; let lit = 0, gold = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20) { lit++; if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140) gold++; }
        return { url: c.toDataURL(), lit, gold };
      },
    };
    T.quiet();
  });
  await W(p, 500);
  await p.evaluate(() => UIManager.p5CloseModal(true));
}

async function run(b, phone) {
  const tag = phone ? 'phone' : 'desktop', P = phone ? 'p_' : 'd_';
  const ctx = await b.newContext(phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); });
  await boot(p);
  const shot = async (name, showcase) => { await p.evaluate(() => { const a = document.getElementById('notification-area'); if (a) a.innerHTML = ''; }); await p.screenshot({ path: OUT + P + name + '.png' }); if (phone && showcase && SHOTS) await p.screenshot({ path: SHOTS + showcase + '.png' }); };

  /* ---------------- 1. lineage tracking ---------------- */
  const lin = await p.evaluate(() => {
    const depths = []; for (let g = 1; g <= 5; g++) depths.push(Bloodline.depth(T.line(7, g)));
    const f4 = T.line(7, 4), snap = ancestorSnap(f4);
    // pattern changes → the line starts over
    const [a, b] = T.line(13, 4, { pair: true });
    const kid = new Fish(13, 'tank'); kid.genes = JSON.parse(JSON.stringify(a.genes));
    const other = Object.keys(Genetics2.PATTERNS || { V: 1, S: 1 }).find(k => k !== a.genes.PT[0] && k !== 'N') || 'S';
    kid.genes.PT = [other, other]; kid.genes = Genetics2.sanitize(kid.genes); kid.parentA = ancestorSnap(a); kid.parentB = ancestorSnap(b);
    const patReset = Bloodline.key(kid) !== Bloodline.key(a) ? Bloodline.depth(kid) : -1;
    // a different-species parent → 1
    const x = new Fish(13, 'tank'); x.genes = JSON.parse(JSON.stringify(a.genes)); x.parentA = ancestorSnap(a); x.parentB = ancestorSnap(new Fish(1, 'tank'));
    // max rule: gen-4 × wild same-line fish → 5
    const wild = new Fish(13, 'tank'); wild.genes = JSON.parse(JSON.stringify(a.genes)); wild.parentA = null; wild.parentB = null;
    const mix = new Fish(13, 'tank'); mix.genes = JSON.parse(JSON.stringify(a.genes)); mix.parentA = ancestorSnap(a); mix.parentB = ancestorSnap(wild);
    return { depths, snapBl: snap.bl, snapParentBl: snap.parentA && snap.parentA.bl, patReset, mixed: Bloodline.depth(x), max: Bloodline.depth(mix),
      lineName: Bloodline.lineName(f4), html: Bloodline.lineHTML(f4).includes('第 4 代纯血') };
  });
  ok(lin.depths.join(',') === '1,2,3,4,5', `${tag}: pure-line depth counts generations (${lin.depths.join(',')})`);
  ok(lin.snapBl === 4 && lin.snapParentBl === 3, `${tag}: lineage snapshots store the depth (bl ${lin.snapBl}, parent ${lin.snapParentBl})`);
  ok(lin.patReset === 1 && lin.mixed === 1, `${tag}: a new pattern (${lin.patReset}) or another species (${lin.mixed}) starts the line over`);
  ok(lin.max === 5, `${tag}: a gen-4 × wild same-line fish continues the line (${lin.max})`);
  ok(/锦鲤·/.test(lin.lineName) && lin.html, `${tag}: line name 「${lin.lineName}」 and 「第 4 代纯血」 in the card`);

  /* ---------------- 2. awakening at gen 5 through the real breed room ----------------
     V5-Q: driven by waiting on state, not on one synchronous attempt. Under machine load the 1 s game tick, the
     celebration queue (a modal can make Bloodline._busy() true) and the random clutch (count, a species mutation, a
     pattern segregating away from the line) could leave the single attempt without a pure fry. Now: lay → wait for
     eggs, hatch → wait for a 5th-generation fry of the line (laying a fresh clutch while there is none), feed it →
     wait for the grown fish in the basket, then wait for the 「血脉觉醒」 card (closing any other card in its way). */
  await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0; gs.basket.length = 0;
    const [a, b] = T.line(8, 4, { pair: true }); gs.tankFish.push(a, b);
    Game.moveToBreedRoom(0, 1);
    gs.inventory.brine_shrimp = 99;
    window.__brd = { eggs: 0, fry: 0, fryDepth: [], clutches: 0 };
    // one step of the room: lay a clutch when no egg is waiting, hatch what is there
    window.__brdStep = () => {
      const br = gs.breedRoom, R = window.__brd;
      if (!br.eggs.length && !br.fry.some(f => Bloodline.depth(f) === 5 && f.type === 8)) {
        const orig = Game.nextEggAt; Game.nextEggAt = () => 0; br.lastEggTime = 0;
        try { Game._checkBreedRoom(); } finally { Game.nextEggAt = orig; }
        if (br.eggs.length) { R.clutches++; R.eggs = Math.max(R.eggs, br.eggs.length); }
      }
      for (const e of br.eggs) e.hatchAt = 0;
      if (br.eggs.length) Game._checkBreedRoom();
      R.fry = Math.max(R.fry, br.fry.length); R.fryDepth = br.fry.map(f => Bloodline.depth(f));
      return br.fry.findIndex(f => Bloodline.depth(f) === 5 && f.type === 8);
    };
  });
  await p.waitForFunction(() => window.__brdStep() >= 0, null, { timeout: 20000, polling: 100 }).catch(() => {});
  const fed = await p.evaluate(() => {
    const gs = Game.state, br = gs.breedRoom, i = br.fry.findIndex(f => Bloodline.depth(f) === 5 && f.type === 8);
    if (i < 0) return false;
    T.loud(); window.__nBasket = gs.basket.length;
    for (let k = 0; k < 5; k++) Game.feedFry(i);
    return true;
  });
  await p.waitForFunction(() => Game.state.basket.length > window.__nBasket, null, { timeout: 8000 }).catch(() => {});
  // the celebration card: Bloodline queues it while another card (a rare-catch / mutation card) is open
  await p.waitForFunction(() => {
    if (document.querySelector('#p5-modal:not(.hidden) .bl-cel')) return true;
    if (!document.getElementById('p5-modal')?.classList.contains('hidden')) UIManager.p5CloseModal(true);
    Bloodline.scan(Game.state); Bloodline._flush();
    return !!document.querySelector('#p5-modal:not(.hidden) .bl-cel');
  }, null, { timeout: 8000, polling: 200 }).catch(() => {});
  const brd = await p.evaluate(fed => {
    const gs = Game.state, R = window.__brd, baby = fed ? gs.basket[gs.basket.length - 1] : null;
    return { eggs: R.eggs, fry: R.fry, fryDepth: R.fryDepth, clutches: R.clutches,
      baby: baby ? { depth: Bloodline.depth(baby), aw: Bloodline.awStyle(baby), gen: baby.generation } : null,
      rec: !!gs.bloodline.awakened[8], cel: !!document.querySelector('#p5-modal:not(.hidden) .bl-cel') };
  }, fed);
  ok(brd.eggs > 0 && brd.fry > 0, `${tag}: a gen-4 pure pair lays (${brd.eggs}) and hatches (${brd.fry}) in the breed room`);
  ok(brd.fryDepth.includes(5), `${tag}: their fry are 5th-generation pure (${brd.fryDepth.join(',')})`);
  ok(brd.baby && brd.baby.depth === 5 && brd.baby.aw === 'veil' && brd.baby.gen === 5, `${tag}: the grown fry is born 觉醒 (${JSON.stringify(brd.baby)})`);
  ok(brd.rec && brd.cel, `${tag}: codex record + 「血脉觉醒」 celebration card`);
  await W(p, 900);
  await shot('awaken_card', 'awaken_card');
  await p.evaluate(() => { UIManager.p5CloseModal(true); T.quiet(); Game.switchScene('tank'); });
  await W(p, 300);

  /* ---------------- 3. awakened looks for several families ---------------- */
  const looks = await p.evaluate(() => {
    const out = {};
    for (const t of [7, 1, 27, 10, 43, 76]) {
      const f = T.line(t, 5), plain = T.line(t, 1);
      plain.genes = JSON.parse(JSON.stringify(f.genes));
      const st = Bloodline.awStyle(f), pf = Fish2Genes.fishToPhenotype(f), pp = Fish2Genes.fishToPhenotype(plain);
      const a = T.pix(f), n = T.pix(plain);
      out[t] = { st, sigDiff: Fish2Genes.signature(f) !== Fish2Genes.signature(plain), phDiff: JSON.stringify(pf) !== JSON.stringify(pp), lit: a.lit, litPlain: n.lit, gold: a.gold, goldPlain: n.gold, pixDiff: a.url !== n.url };
    }
    out.thumb = UIManager._fishThumbOf(T.line(7, 5)) !== UIManager._fishThumbOf(Object.assign(T.line(7, 1), {}));
    return out;
  });
  const fam = { 7: 'dragon', 1: 'veil', 27: 'star', 10: 'ink', 43: 'prism', 76: 'frost' };
  for (const [t, st] of Object.entries(fam)) {
    const L = looks[t];
    ok(L.st === st && L.sigDiff && L.phDiff && L.pixDiff, `${tag}: species ${t} awakens as ${st} (signature, phenotype and pixels change)`);
  }
  ok(looks[7].gold > looks[7].goldPlain, `${tag}: 龙鳞金辉 adds gold (${looks[7].goldPlain} → ${looks[7].gold} gold px)`);
  ok(looks[27].lit > looks[27].litPlain, `${tag}: 星屑夜光 adds an aura (${looks[27].litPlain} → ${looks[27].lit} lit px)`);

  // gallery (live canvas, all six families, two at Lv 5)
  await p.evaluate(() => {
    const types = [7, 1, 27, 10, 43, 76], cv = document.createElement('canvas'), Wd = innerWidth, Hd = innerHeight;
    cv.id = 'bl-gallery'; cv.width = Wd * 2; cv.height = Hd * 2; cv.style.cssText = `position:fixed;inset:0;width:${Wd}px;height:${Hd}px;z-index:99999`;
    document.body.appendChild(cv); const g = cv.getContext('2d');
    const cols = Wd > 700 ? 3 : 2, rows = Math.ceil(types.length / cols), cw = Wd / cols, rh = (Hd - 60) / rows;
    const fish = types.map((t, i) => { const f = T.line(t, 5); f.level = i % 3 === 1 ? 5 : 3; f.nick = Bloodline.randomName(f); return f; });
    let last = performance.now(); const T0 = last;
    const step = now => {
      if (!cv.isConnected) return;
      const dt = Math.min(0.05, (now - last) / 1000), tt = (now - T0) / 1000; last = now;
      g.setTransform(2, 0, 0, 2, 0, 0);
      const bg = g.createLinearGradient(0, 0, 0, Hd); bg.addColorStop(0, '#11405e'); bg.addColorStop(1, '#06121f'); g.fillStyle = bg; g.fillRect(0, 0, Wd, Hd);
      g.fillStyle = '#ffe3a3'; g.font = '800 18px system-ui'; g.textAlign = 'center'; g.fillText('血脉觉醒 · 六种觉醒外观', Wd / 2, 34);
      fish.forEach((f, i) => {
        const cx = (i % cols + 0.5) * cw, cy = 60 + (Math.floor(i / cols) + 0.42) * rh;
        f.x = cx + Math.sin(tt * 0.9 + i) * cw * 0.12; f.y = cy + Math.sin(tt * 1.4 + i) * 4;
        const want = Math.cos(tt * 0.9 + i) >= 0 ? 1 : -1; if (want !== f.targetFacing) { f.targetFacing = want; f.flipT = 0; } f.vx = want * 0.6;
        const s = Math.min(1.25, cw / 190);
        g.save(); g.translate(f.x, f.y); g.scale(s, s); g.translate(-f.x, -f.y); drawFish(g, f, dt); g.restore();
        g.fillStyle = BL_STYLES[Bloodline.awStyle(f)].color; g.font = '800 14px system-ui'; g.fillText(BL_STYLES[Bloodline.awStyle(f)].name, cx, cy + rh * 0.4);
        g.fillStyle = '#9fbac2'; g.font = '600 12px system-ui'; g.fillText(`${f.nick} · ${f.def.name} · Lv${f.level}`, cx, cy + rh * 0.4 + 18);
      });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await W(p, 2600);
  await shot('gallery', 'awakened_gallery');
  await p.evaluate(() => document.getElementById('bl-gallery')?.remove());

  /* ---------------- 4. bonuses: price / show / appeal / exhibit ---------------- */
  const bon = await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0;
    const f = T.line(7, 5), plain = T.line(7, 1); plain.genes = JSON.parse(JSON.stringify(f.genes)); plain.generation = 5;
    for (const x of [f, plain]) { x.age = 9000; x.birthScale = 1; x.mood = 80; x.hunger = 20; x.level = 1; }
    const price = [getSellPrice(plain), getSellPrice(f)];
    const show = [FishShow.judge(plain).total, FishShow.judge(f).total, FishShow.judge(f).awBonus];
    gs.tankFish.push(plain); const ap0 = Aquarium.fishAppeal(gs); gs.tankFish.length = 0; gs.tankFish.push(f); const ap1 = Aquarium.fishAppeal(gs);
    const ev = [Expo.value(plain), Expo.value(f)];
    const rival = FishShow.rivals(1)[0]; const rj = FishShow.judge(rival.like);
    return { price, show, ap0, ap1, ev, rivalNoBonus: !rj.blood };
  });
  ok(bon.price[1] === bon.price[0] * 2, `${tag}: awakened sell price ×2 (${bon.price[0]} → ${bon.price[1]})`);
  ok(bon.show[2] === 8 && bon.show[1] >= Math.min(100, bon.show[0] + 8) - 0.5, `${tag}: fish-show score +8 for 觉醒 (${bon.show[0]} → ${bon.show[1]})`);
  ok(bon.ap1 > bon.ap0 * 1.45, `${tag}: aquarium appeal ×1.5 (${bon.ap0.toFixed(1)} → ${bon.ap1.toFixed(1)})`);
  ok(Math.abs(bon.ev[1] - bon.ev[0] * 2) < 0.01 && bon.rivalNoBonus, `${tag}: exhibit value ×2; show rivals get no bonus`);

  /* ---------------- 5. levels: look, XP sources, effects ---------------- */
  const lvl = await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0;
    const a = new Fish(4, 'tank'), b = new Fish(4, 'tank'); b.genes = JSON.parse(JSON.stringify(a.genes)); b.id = a.id + 100;
    for (const x of [a, b]) { x.age = 9000; x.birthScale = 1; x.mood = 80; x.hunger = 20; }
    a.level = 1; b.level = 5;
    const pa = Fish2Genes.fishToPhenotype(a), pb = Fish2Genes.fishToPhenotype(b);
    const px = [T.pix(a).lit, T.pix(b).lit];
    let crowns = 0; const oc = Bloodline.crown; Bloodline.crown = function () { crowns++; return oc.apply(this, arguments); };
    T.pix(a); const c1 = crowns; T.pix(b); const c2 = crowns; Bloodline.crown = oc;
    // effects
    gs.tankFish.push(a); const ap1 = Aquarium.fishAppeal(gs); a.level = 5; const ap5 = Aquarium.fishAppeal(gs); a.level = 1; gs.tankFish.length = 0;
    const j1 = FishShow.judge(Object.assign(a, { generation: 2 })).total; a.level = 5; const j5 = FishShow.judge(a).total; a.level = 1;
    const br = { fishA: { type: 4, level: 1, mood: 80 }, fishB: { type: 4, level: 1, mood: 80 } }; const bm1 = Aquarium.breedMult(br);
    br.fishA.level = br.fishB.level = 5; const bm5 = Aquarium.breedMult(br);
    const ev = [Expo.value(a), Expo.value(Object.assign(Object.create(Fish.prototype), a, { level: 5 }))];
    return { sat: [pa.base.s, pb.base.s], met: [pa.metallic || 0, pb.metallic || 0], glints: pb.glints || 0, sig: [Fish2Genes.signature(a), Fish2Genes.signature(b)],
      px, crown: [c1, c2 - c1], ap: [ap1, ap5], j: [j1, j5], bm: [bm1, bm5], ev };
  });
  ok(lvl.px[1] > lvl.px[0] * 1.2, `${tag}: Lv 5 is visibly bigger (${lvl.px[0]} → ${lvl.px[1]} px)`);
  ok(lvl.sat[1] >= lvl.sat[0] && lvl.met[1] > lvl.met[0] + 0.2 && lvl.glints > 0, `${tag}: Lv 5 is glossier / more saturated (metallic ${lvl.met[0].toFixed(2)} → ${lvl.met[1].toFixed(2)}, glints ${lvl.glints})`);
  ok(lvl.sig[0] !== lvl.sig[1] && /\|L5/.test(lvl.sig[1]), `${tag}: the level is part of the model cache signature`);
  ok(lvl.crown[0] === 0 && lvl.crown[1] === 1, `${tag}: only Lv max wears the crown sparkle`);
  ok(lvl.ap[1] > lvl.ap[0] * 1.2 && lvl.j[1] >= Math.min(100, lvl.j[0] + 4) && lvl.bm[1] > lvl.bm[0] * 1.15 && lvl.ev[1] > lvl.ev[0], `${tag}: level raises appeal (${lvl.ap[0].toFixed(0)}→${lvl.ap[1].toFixed(0)}), show (+${lvl.j[1] - lvl.j[0]}), eggs (×${(lvl.bm[1] / lvl.bm[0]).toFixed(2)}), exhibit value`);

  const xp = await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0;
    const f = new Fish(4, 'tank'); f.age = 9000; f.mood = 80; f.hunger = 60; f.tameness = 60; gs.tankFish.push(f);
    const r = {};
    for (let i = 0; i < 8; i++) Aquarium.ate(f); r.feed = f.xp + (f.level - 1) * 10;
    f.level = 2; f.xp = 0;
    const sc = Game.tank; for (let i = 0; i < 12; i++) Bloodline.tankTap(sc, f, f.x + 30, f.y); r.pet = f.xp;
    f.level = 3; f.xp = 0; f.mood = 80;
    GameBus.emit('day:end', {}); r.day = f.xp;
    f.xp = 0; f.mood = 30; Expo.ensure(gs); const e = gs.expo; if (!e.halls.length) e.halls.push(Expo._newHall(0)); const wasOpen = e.open; e.open = true; e.halls[0].fish = [f.id];
    GameBus.emit('day:end', {}); r.expo = f.xp; e.open = wasOpen; e.halls[0].fish = [];
    f.level = 4; f.xp = FISH_XP_THRESHOLDS[3] - 1; /* V5-I: thresholds rescaled */ const notes = []; const on = Game.notify; Game.notify = (m, k) => { notes.push(m); return on.call(Game, m, k); };
    Bloodline.xp(f, 2); Game.notify = on; r.up = f.level; r.note = notes.find(m => /Lv\.5/.test(m)) || '';
    f.xp = 0; Bloodline.xp(f, 50); r.capped = f.level === 5 && f.xp === 0;
    return r;
  });
  ok(xp.feed === 10, `${tag}: feeding gives XP (+2 × 5 a day → ${xp.feed})`);
  ok(Math.abs(xp.pet - 12) < 0.01, `${tag}: petting a tame fish gives XP (+1.5 × 8 a day → ${xp.pet})`);
  ok(xp.day === 10 && xp.expo === 6, `${tag}: a happy day +10 (${xp.day}); a day on show +6 (${xp.expo})`);
  ok(xp.up === 5 && /皇冠/.test(xp.note) && xp.capped, `${tag}: level-up toast 「${xp.note}」, Lv 5 is the cap`);

  // normal vs max-level in the tank
  await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0;
    const a = new Fish(7, 'tank'), b = new Fish(7, 'tank'); b.genes = JSON.parse(JSON.stringify(a.genes));
    for (const x of [a, b]) { x.age = 9000; x.birthScale = 1; x.mood = 80; x.hunger = 20; x.tameness = 30; x.vx = 0.0001; }
    a.level = 1; b.level = 5; a.nick = '小橘'; b.nick = '团团';
    const sc = Game.tank, Wt = sc.W, Ht = sc.H;
    a.x = Wt * 0.3; b.x = Wt * 0.7; a.baseY = b.baseY = a.y = b.y = Ht * 0.45;
    gs.tankFish.push(a, b); (sc._placed || (sc._placed = new WeakSet())).add(a); sc._placed.add(b);
  });
  await W(p, 400);
  await p.evaluate(() => { for (const f of Game.state.tankFish) { f.vx = 0.0001; f._v5tag = 2.2; } });
  await W(p, 250);
  await shot('levels_tank', 'level_tags_in_tank');
  // side by side, large: the same genome at Lv 1 and Lv 5
  await p.evaluate(() => {
    const [a, b] = Game.state.tankFish, Wd = innerWidth, Hd = innerHeight, cv = document.createElement('canvas');
    cv.id = 'bl-lv'; cv.width = Wd * 2; cv.height = Hd * 2; cv.style.cssText = `position:fixed;inset:0;width:${Wd}px;height:${Hd}px;z-index:99999`;
    document.body.appendChild(cv); const g = cv.getContext('2d');
    const A = Object.assign(Object.create(Fish.prototype), a), B = Object.assign(Object.create(Fish.prototype), b);
    const s = Math.min(2.4, (Wd > 700 ? Wd / 2 : Wd) / 160), col = Wd > 700;
    let last = performance.now();
    const step = now => {
      if (!cv.isConnected) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      g.setTransform(2, 0, 0, 2, 0, 0);
      const bg = g.createLinearGradient(0, 0, 0, Hd); bg.addColorStop(0, '#11405e'); bg.addColorStop(1, '#06121f'); g.fillStyle = bg; g.fillRect(0, 0, Wd, Hd);
      g.textAlign = 'center'; g.fillStyle = '#ffe3a3'; g.font = '800 18px system-ui'; g.fillText('同一条锦鲤：Lv 1 和 Lv 5', Wd / 2, 40);
      [[A, 'Lv 1 · 普通'], [B, 'Lv 5 · 更大、更亮、小皇冠']].forEach(([f, label], i) => {
        f.x = col ? Wd * (0.27 + i * 0.46) : Wd / 2; f.y = col ? Hd * 0.48 : Hd * (0.3 + i * 0.4); f.facing = f.targetFacing = 1; f.flipT = 1; f.vx = 0.5;
        g.save(); g.translate(f.x, f.y); g.scale(s, s); g.translate(-f.x, -f.y); drawFish(g, f, dt);
        g.restore();
        g.fillStyle = i ? '#ffd75e' : '#9fbac2'; g.font = '800 15px system-ui'; g.fillText(label, f.x, f.y + 40 * s);
      });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await W(p, 800);
  await shot('levels', 'level_normal_vs_max');
  await p.evaluate(() => document.getElementById('bl-lv')?.remove());

  /* ---------------- 6. tameness behaviours ---------------- */
  const tame = await p.evaluate(() => {
    const gs = Game.state, sc = Game.tank; gs.tankFish.length = 0;
    const mk = t => { const f = new Fish(4, 'tank'); sc._placeNewFish(); (sc._placed || (sc._placed = new WeakSet())).add(f); f.age = 9000; f.birthScale = 1; f.mood = 80; f.hunger = 20; f.tameness = t; f.x = sc.W / 2; f.baseY = f.y = sc.H * 0.4; f.vx = 0.3; gs.tankFish.push(f); return f; };
    const r = {};
    const f0 = mk(10); Bloodline.tankTap(sc, f0, f0.x + 20, f0.y); r.flee = [f0.fleeTimer, Math.abs(f0.vx) / f0.def.speed];
    const f1 = mk(30); Bloodline.tankTap(sc, f1, f1.x + 20, f1.y); r.drift = [f1.fleeTimer, Math.abs(f1.vx) / f1.def.speed, f1.tameness];
    const f2 = mk(60); Bloodline.tankTap(sc, f2, f2.x + 20, f2.y); r.wag = [f2.fleeTimer || 0, f2._v5wag > 0, f2.tameness, f2._v5tag > 0];
    const f3 = mk(80); const tx = sc.W * 0.2, ty = sc.H * 0.3; f3.x = sc.W * 0.6; Bloodline.tankTap(sc, f3, tx, ty);
    const d0 = Math.hypot(f3.x - tx, f3.baseY - ty);
    for (let i = 0; i < 150; i++) sc.update(1 / 30);
    r.come = [d0, Math.hypot(f3.x - tx, f3.baseY - ty)];
    const f4 = mk(100); Bloodline.tankTap(sc, f4, f4.x, f4.y); r.trick = !!f4._v5tr;
    gs.tankFish.length = 0; return r;
  });
  ok(tame.flee[0] === 1.6 && tame.flee[1] >= 3.4, `${tag}: tameness < 20 → darts away (${tame.flee.map(v => v.toFixed(1))})`);
  ok(tame.drift[0] === 1 && tame.drift[1] < 2 && tame.drift[2] === 31, `${tag}: 20–49 → drifts away slowly and gets used to you`);
  ok(!tame.wag[0] && tame.wag[1] && tame.wag[2] === 62 && tame.wag[3], `${tag}: 50–74 → stays and wags (♥, +2, name tag)`);
  ok(tame.come[1] < tame.come[0] * 0.5, `${tag}: 75+ → swims to the tap (${tame.come[0].toFixed(0)} → ${tame.come[1].toFixed(0)} px)`);
  ok(tame.trick, `${tag}: 100 → does the twirl trick`);

  // follow the finger / cursor (real pointer events on the canvas)
  await p.evaluate(() => {
    const gs = Game.state, sc = Game.tank; gs.tankFish.length = 0;
    const f = new Fish(4, 'tank'); f.age = 9000; f.birthScale = 1; f.mood = 80; f.hunger = 20; f.tameness = 85; f.x = sc.W * 0.6; f.baseY = f.y = sc.H * 0.5; gs.tankFish.push(f); (sc._placed || (sc._placed = new WeakSet())).add(f);
    const g = new Fish(4, 'tank'); g.age = 9000; g.birthScale = 1; g.mood = 80; g.hunger = 20; g.tameness = 10; g.x = sc.W * 0.85; g.baseY = g.y = sc.H * 0.6; g.vx = 0.4; gs.tankFish.push(g); sc._placed.add(g);
    window._blF = f; window._blG = g;
  });
  const box = await p.locator('#game-canvas').boundingBox();
  const tx = box.x + box.width * 0.15, ty = box.y + box.height * 0.35;
  const d0 = await p.evaluate(([x, y]) => { const r = Game.tank.canvas.getBoundingClientRect(); return Math.abs(_blF.x - (x - r.left)); }, [tx, ty]);
  for (let i = 0; i < 20; i++) { await p.mouse.move(tx + (i % 2) * 3, ty); await W(p, 180); }
  const fol = await p.evaluate(([x, y]) => { const r = Game.tank.canvas.getBoundingClientRect(); return { f: Math.abs(_blF.x - (x - r.left)), g: Math.abs(_blG.x - (x - r.left)), ptr: !!Bloodline.ptr }; }, [tx, ty]);
  // V6.1: the player asked for calm tanks — fish no longer chase the pointer (only a tapped tame fish comes over, checked above)
  ok(fol.ptr && fol.f > d0 * 0.6, `${tag}: fish don't crowd after the ${phone ? 'finger' : 'cursor'} any more (${d0.toFixed(0)} → ${fol.f.toFixed(0)} px)`);

  // home: tame fish crowd the glass when 团子 is near the archway tank
  const glass = await p.evaluate(async () => {
    const gs = Game.state; gs.tankFish.length = 0;
    const a = new Fish(4, 'tank'); a.tameness = 80; const b = new Fish(1, 'tank'); b.tameness = 5; gs.tankFish.push(a, b);
    Game.switchScene('home'); await new Promise(r => setTimeout(r, 400));
    const h = Game.home; h.cat.x = 300; h.cat.tx = 300; await new Promise(r => setTimeout(r, 400));
    const far = h._v5glass ? (h._v5glass[a.id] || 0) : 0;
    h.cat.x = 1000; h.cat.tx = 1000; await new Promise(r => setTimeout(r, 1800));
    const near = h._v5glass[a.id] || 0, wild = h._v5glass[b.id] || 0;
    Game.switchScene('tank'); await new Promise(r => setTimeout(r, 300));
    return { far, near, wild };
  });
  ok(glass.far < 0.05 && glass.near > 0.8 && glass.wild < 0.05, `${tag}: at home, tame fish come to the glass when 团子 walks by (${glass.near.toFixed(2)}; shy fish ${glass.wild.toFixed(2)})`);

  /* ---------------- 7. naming ---------------- */
  await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0;
    const f = T.line(7, 4); f.level = 3; f.xp = 33; f.tameness = 78; f.mood = 80; f.hunger = 20; gs.tankFish.push(f);
    Game.showFishDetail('tank', 0);
  });
  await W(p, 400);
  const card = await p.evaluate(() => {
    const r = document.getElementById('fish-detail-content'), inp = r.querySelector('.bl-rename input');
    const cs = getComputedStyle(inp);
    return { tree: !!r.querySelector('.bl-tree .lin-gp') && r.querySelectorAll('.bl-tree .lin-node').length === 7, gen: r.querySelector('.bl-gen')?.textContent || '',
      pure: r.querySelector('.bl-pure')?.textContent || '', grow: !!r.querySelector('.bl-grow .bl-xpbar'), lv: r.querySelector('.bl-lv')?.textContent || '',
      font: parseFloat(cs.fontSize), hint: inp.getAttribute('enterkeyhint'), ac: inp.getAttribute('autocorrect'), dice: !!r.querySelector('.bl-dice'),
      tame: r.querySelector('.fds-tame-txt')?.textContent || '' };
  });
  ok(card.tree && /第 4 代纯血/.test(card.gen) && /第 4 代纯血/.test(card.pure), `${tag}: detail card shows a 3-generation tree and 「${card.gen}」`);
  ok(card.grow && card.lv === 'Lv.3' && /黏人/.test(card.tame), `${tag}: detail card shows Lv / XP and the tameness tier (「${card.tame}」)`);
  ok(card.font >= 16 && card.hint === 'done' && card.ac === 'off' && card.dice, `${tag}: name input is phone-friendly (font ${card.font}px, enterkeyhint=done, no autocorrect) with 随机取名`);
  // detail-card layout: nothing overlaps in the header / growth / rename rows
  const lay = await p.evaluate(() => {
    const q = s => document.querySelector('#fish-detail-content ' + s)?.getBoundingClientRect();
    const els = ['.bl-rename input', '.bl-dice', '.bl-rename .btn-primary'].map(q);
    const over = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const modal = document.getElementById('fish-detail-modal').getBoundingClientRect();
    const inside = els.every(r => r && r.left >= modal.left - 1 && r.right <= modal.right + 1);
    const nodes = [...document.querySelectorAll('#fish-detail-content .bl-tree .lin-node')].map(n => n.getBoundingClientRect());
    let nodeOver = 0; for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (over(nodes[i], nodes[j])) nodeOver++;
    const grow = q('.bl-grow'), head = q('.fds-header');
    return { rowOver: over(els[0], els[1]) || over(els[1], els[2]) || over(els[0], els[2]), inside, nodeOver, growBelow: grow.top >= head.bottom - 1, hScroll: document.getElementById('fish-detail-modal').scrollWidth > document.getElementById('fish-detail-modal').clientWidth + 1 };
  });
  ok(!lay.rowOver && lay.inside && !lay.nodeOver && lay.growBelow && !lay.hScroll, `${tag}: detail card layout has no overlaps (${JSON.stringify(lay)})`);
  // random name fills the field
  const rnd = await p.evaluate(() => { const n = Bloodline.rollName('tank', 0); return { n, v: document.querySelector('.bl-rename input').value, pool: BL_NAMES.includes(n) || Object.values(BL_GRAND_NAMES).flat().includes(n) }; });
  ok(rnd.n && rnd.v === rnd.n && rnd.pool, `${tag}: 「随机取名」 fills in a cute name (「${rnd.n}」)`);
  await p.evaluate(() => { document.querySelector('.bl-rename input').value = ''; document.querySelector('.bl-rename').scrollIntoView({ block: 'center' }); });
  await W(p, 200);
  // real input: tap / click the field, type, press Enter (iOS "done" submits the form)
  const ib = await p.locator('#fish-detail-content .bl-rename input').boundingBox();
  if (phone) await p.touchscreen.tap(ib.x + ib.width / 2, ib.y + ib.height / 2); else await p.mouse.click(ib.x + ib.width / 2, ib.y + ib.height / 2);
  await W(p, 350);
  const focused = await p.evaluate(() => document.activeElement && document.activeElement.name === 'nick');
  await p.keyboard.type('糯米团');
  await W(p, 150);
  await shot('naming', 'naming_ui');
  await p.keyboard.press('Enter');
  await W(p, 400);
  const named = await p.evaluate(() => ({ nick: Game.state.tankFish[0].nick, shown: document.querySelector('#fish-detail-content .fds-name')?.textContent || '', blurred: document.activeElement?.name !== 'nick' }));
  ok(focused && named.nick === '糯米团' && named.shown.includes('糯米团') && named.blurred, `${tag}: typing a name + Enter renames the fish (${named.nick}) and closes the keyboard`);
  // random-name button by a real tap, then 起名
  const db = await p.locator('#fish-detail-content .bl-dice').boundingBox();
  if (phone) await p.touchscreen.tap(db.x + db.width / 2, db.y + db.height / 2); else await p.mouse.click(db.x + db.width / 2, db.y + db.height / 2);
  await W(p, 150);
  const rolled = await p.evaluate(() => document.querySelector('.bl-rename input').value);
  await p.locator('#fish-detail-content .bl-rename .btn-primary').click();
  await W(p, 300);
  ok(rolled && rolled !== '糯米团' && (await p.evaluate(() => Game.state.tankFish[0].nick)) === rolled, `${tag}: tapping 随机取名 then 起名 names it 「${rolled}」`);
  await p.evaluate(() => { Game.state.tankFish[0].nick = '糯米团'; Game.showFishDetail('tank', 0); document.getElementById('fish-detail-modal').scrollTop = 1e4; });
  await W(p, 300);
  await shot('family_tree', 'family_tree_card');
  await p.evaluate(() => Game.closeFishDetail());

  // names elsewhere: tank tap tag, codex, fish show, exhibit thumb, row chips
  const names = await p.evaluate(() => {
    const gs = Game.state, f = gs.tankFish[0], r = {};
    gs.collection[7] = gs.collection[7] || 1;
    Bloodline.tankTap(Game.tank, f, f.x, f.y); r.tag = f._v5tag > 0;
    let drawn = ''; const ot = Bloodline.tag; Bloodline.tag = function (c, fish) { drawn = fishDisplayName(fish); return ot.apply(this, arguments); };
    Game.tank.render(0.016); Bloodline.tag = ot; r.drawn = drawn;
    UIManager.openPanel?.('codex'); UIManager._codexDetail(7);
    r.codex = [...document.querySelectorAll('#panel-codex .bl-cx-name b')].map(b => b.textContent);
    UIManager.closePanel?.();
    r.show = FishShow.eligible(gs).some(x => fishDisplayName(x) === '糯米团');
    Expo.ensure(gs); const e = gs.expo; if (!e.halls.length) e.halls.push(Expo._newHall(0)); const was = e.open; e.open = true; e.halls[0].theme = 'river'; e.halls[0].fish = [f.id];
    ExpoView.sel = 0; r.expo = ExpoView._detailHTML(gs, Expo.report(gs)).includes('bl-vx-nm">糯米团'); e.open = was; e.halls[0].fish = [];
    r.chip = UIManager._lineageChips(f).includes('纯4');
    return r;
  });
  ok(names.tag && names.drawn === '糯米团', `${tag}: tapping a fish in the tank shows its name tag (${names.drawn})`);
  ok(names.codex.includes('糯米团') && names.show && names.expo && names.chip, `${tag}: names show in the codex (${names.codex.join('/')}), fish show, exhibit thumbs; list chip 纯4`);

  // codex 「觉醒」 frame
  const cx = await p.evaluate(() => {
    const gs = Game.state; gs.collection[8] = 1;
    UIManager.openPanel?.('codex'); UIManager._codex(gs);
    const card = document.querySelector('#panel-codex .cx-card.is-awakened');
    UIManager._codexDetail(8);
    const sec = !!document.querySelector('#panel-codex .bl-cx-aw .bl-cx-art img');
    return { card: !!card && !!card.querySelector('.bl-cx-badge'), sec };
  });
  ok(cx.card && cx.sec, `${tag}: codex plate gets the 「觉醒」 frame + badge, species page an awakened section`);
  if (phone) { await W(p, 300); await p.evaluate(() => document.querySelector('#panel-codex .bl-cx-aw')?.scrollIntoView({ block: 'center' })); await W(p, 400); await shot('codex_awakened', 'codex_awakened'); }
  await p.evaluate(() => { UIManager.closePanel?.(); });

  /* ---------------- 8. grandpa's diary at gen 3 ---------------- */
  const diary = await p.evaluate(async () => {
    const gs = Game.state; gs.bloodline.diary = false; gs.tankFish.length = 0; gs.basket.length = 0;
    UIManager.closePanel?.(); UIManager.p5CloseModal(true); Game.closeFishDetail();
    Bloodline._queue = []; gs.tankFish.push(T.line(15, 2)); T.loud(); Bloodline.scan(gs);
    const early = !!document.querySelector('#p5-modal:not(.hidden) .bl-diary');
    gs.tankFish.push(T.line(15, 3)); Bloodline.scan(gs);
    await new Promise(r => setTimeout(r, 900));
    const shown = !!document.querySelector('#p5-modal:not(.hidden) .bl-diary');
    return { early, shown, flag: gs.bloodline.diary, page: P5_DIARY.some(d => d.title === '关于血脉' && d.need(gs)) };
  });
  ok(!diary.early && diary.shown && diary.flag && diary.page, `${tag}: grandpa's diary page appears when a line first reaches gen 3 (and stays in the diary)`);
  await shot('diary', 'diary_page');
  await p.evaluate(() => { UIManager.p5CloseModal(true); T.quiet(); });

  /* ---------------- 9. save / load ---------------- */
  const sv = await p.evaluate(() => {
    const gs = Game.state; gs.tankFish.length = 0; gs.basket.length = 0;
    const f = T.line(43, 5); f.nick = '霞霞'; f.level = 4; f.xp = 12; f.tameness = 90; gs.tankFish.push(f);
    const b = T.line(43, 3); gs.basket.push(b);
    gs.breedRoom.fishA = null; gs.breedRoom.fishB = null; gs.breedRoom.eggs = []; gs.breedRoom.fry = [];
    gs.bloodline.awakened[43] = { day: 3, name: '霞霞', genes: Genetics2.pack(genomeOf(f)), style: 'prism', id: f.id, key: Bloodline.key(f) };
    Game.save(2); return { id: f.id };
  });
  await p.reload(); await W(p, 500);
  const ld = await p.evaluate(id => {
    Game.loadSave(2); UIManager.p5CloseModal(true);
    const gs = Game.state, f = gs.tankFish.find(x => x.id === id), b = gs.basket[0];
    return { depth: Bloodline.depth(f), aw: Bloodline.awStyle(f), nick: f.nick, lv: f.level, xp: f.xp, tame: f.tameness, bdepth: Bloodline.depth(b), rec: gs.bloodline.awakened[43]?.name, diary: gs.bloodline.diary };
  }, sv.id);
  ok(ld.depth === 5 && ld.aw === 'prism' && ld.bdepth === 3, `${tag}: after save → reload → load the line depth and 觉醒 survive (${ld.depth}/${ld.aw}, basket ${ld.bdepth})`);
  ok(ld.nick === '霞霞' && ld.lv === 4 && Math.floor(ld.xp) === 12 && ld.tame === 90 && ld.rec === '霞霞', `${tag}: name, level, XP, tameness and the codex record survive (${ld.nick} Lv${ld.lv} xp ${ld.xp} tame ${ld.tame} rec ${ld.rec})`);

  /* ---------------- 10. an old v4 save (no bloodline data, snapshots without bl) ---------------- */
  const old = await p.evaluate(() => {
    const all = SaveSystem.getAll(), d = JSON.parse(JSON.stringify(all[2].data));
    delete d.bloodline;
    const strip = s => { if (!s || typeof s !== 'object') return; delete s.bl; delete s.aw; strip(s.parentA); strip(s.parentB); };
    for (const f of [...d.tankFish, ...d.basket]) { strip(f.parentA); strip(f.parentB); delete f.nick; }
    all[3] = { name: 'v4 save', date: '', ts: Date.now(), data: d }; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    let err = null; try { Game.loadSave(3); } catch (e) { err = e.message; }
    UIManager.p5CloseModal(true);
    const gs = Game.state, f = gs.tankFish[0];
    const html = (() => { try { Game.showFishDetail('tank', 0); const h = document.getElementById('fish-detail-content').innerHTML; Game.closeFishDetail(); return h; } catch (e) { return 'ERR ' + e.message; } })();
    return { err, st: !!gs.bloodline && typeof gs.bloodline.awakened === 'object', depth: Bloodline.depth(f), price: getSellPrice(f) > 0, html: html.includes('bl-line') };
  });
  ok(!old.err && old.st && old.html && old.price, `${tag}: a v4 save loads (bloodline state created, detail card renders)`);
  ok(old.depth === 3, `${tag}: v4 lineage counts what its snapshots remember (depth ${old.depth} of 5, no awakening without proof)`);

  await p.evaluate(() => { localStorage.removeItem('aquaworld_saves'); });
  ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try { await run(b, true); await run(b, false); }
  catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
