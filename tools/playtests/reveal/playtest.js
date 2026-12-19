// V6-R playtest — 鱼苗性状慢慢揭晓 (js/v6r_reveal.js):
//   1 hatch: species + sex only — toasts, cards, egg cards, scene tags (纯N / 将觉醒), codex / achievements, carriers
//   2 stages: 2 feeds → 主色 / 副色, 4 feeds → 花纹 / 体型 / 鳍型 / 品系, nothing rarer leaks before growing up
//   3 release confirms: unrevealed fry say 「还没长大，看不出是不是稀有花色」; revealed ones list their reasons
//   4 grown: the reveal moment — rare-pattern toast, sparkle, rare overlay, carriers proven, codex updated; plain toast
//   5 old saves: fry hatched before V6-R stay fully revealed after loading
//   6 save / load mid-growth keeps the stage
// Usage: node tools/playtests/reveal/playtest.js [shotDir]   (screenshots also land in .smoke/playtests/reveal/)
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.resolve(ROOT, '.smoke/playtests/reveal') + '/';
const SHOTS = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);
const E = (p, fn, a) => p.evaluate(fn, a);
const clean = p => E(p, () => {
  document.querySelectorAll('.notification').forEach(n => n.remove()); UIManager._toastQ = [];
  document.querySelectorAll('.evg-banner').forEach(n => n.classList.remove('show'));
  document.querySelectorAll('#story-bubble, .story-ring').forEach(n => n.classList.add('hidden'));
  document.getElementById('aqw-confirm')?.remove(); UIManager.p5CloseModal(true);
});
// words that must not appear before the fry has grown (the test fry carry 荧光, 虎纹, a mutation and a 纯4 line)
const SECRET = /荧光|纯4|将觉醒|突变！|稀有花色：[^？]|第 4 代|血统：纯|快要觉醒/;
const PATTERN = /虎纹|竖条|长鳍/;

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await E(p, () => {
    localStorage.removeItem('aquaworld_saves'); Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua');
    // a pure line (same helper as the polish5 / bloodline playtests)
    window.RV = {
      line(type, gens) {
        let A = new Fish(type, 'tank'), B = new Fish(type, 'tank');
        const g0 = A.genes; g0.PT = [g0.PT[0], g0.PT[0]]; g0.SP = ['F', '0']; A.genes = Genetics2.sanitize(g0);
        A.gender = 'M'; B.gender = 'F'; B.genes = JSON.parse(JSON.stringify(A.genes));
        for (let g = 2; g <= gens; g++) {
          const mk = gd => { const c = new Fish(type, 'tank'); c.genes = JSON.parse(JSON.stringify(A.genes)); c.genes.gen = g; c.gender = gd; c.parentA = ancestorSnap(A); c.parentB = ancestorSnap(B); c.generation = g; c.age = 9000; c.birthScale = 1; c.hunger = 15; c.mood = 85; return c; };
          const a = mk('M'), b = mk('F'); A = a; B = b;
        }
        A.age = B.age = 9000; A.birthScale = B.birthScale = 1;
        return [A, B];
      },
      lay() { const br = Game.state.breedRoom, o = Game.nextEggAt; Game.nextEggAt = () => 0; br.lastEggTime = 0; try { Game._checkBreedRoom(); } finally { Game.nextEggAt = o; } },
      toasts: [],
      tags: 0,
      carriers: 0,
      sheet() { const el = document.getElementById('panel-breed'); if (!el) return ''; let s = el.innerText; el.querySelectorAll('[title],[aria-label]').forEach(n => { s += ' ' + (n.getAttribute('title') || '') + ' ' + (n.getAttribute('aria-label') || ''); }); return s; },
      card(i) { const c = document.querySelector(`#v6u1-fry-box .v6f-card[data-fry="${i}"]`); if (!c) return ''; c.querySelectorAll('details').forEach(d => { d.open = true; }); let s = c.innerText; c.querySelectorAll('[title]').forEach(n => { s += ' ' + n.getAttribute('title'); }); return s; },
    };
    const ot = UIManager.toast; UIManager.toast = function (m, t) { RV.toasts.push({ m: String(m), t }); return ot.apply(this, arguments); };
    const og = BreedingScene.prototype._v5qGenTag; BreedingScene.prototype._v5qGenTag = function () { RV.tags++; return og.apply(this, arguments); };
    const orc = Game._revealCarriers; Game._revealCarriers = function () { RV.carriers++; return orc.apply(this, arguments); };
    Bloodline._busy = () => true; // keep the awakening card out of the way
  });
  await W(p, 300);
}

async function run(b) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE')) errs.push('console: ' + m.text()); if (/V6-R/.test(m.text())) errs.push('warn: ' + m.text()); });
  const shot = async (n, clip) => { await p.screenshot({ path: OUT + n + '.png', ...(clip ? { clip } : {}) }); if (SHOTS) await p.screenshot({ path: SHOTS + n + '.png', ...(clip ? { clip } : {}) }); };
  const cardShot = async (i, n) => {
    await E(p, i => { const c = document.querySelector(`#v6u1-fry-box .v6f-card[data-fry="${i}"]`); c.querySelectorAll('details').forEach(d => { d.open = true; }); c.scrollIntoView({ block: 'start' }); }, i);
    await W(p, 250); await E(p, () => { document.querySelectorAll('.notification').forEach(n => n.remove()); });
    const r = await E(p, i => { const q = document.querySelector(`#v6u1-fry-box .v6f-card[data-fry="${i}"]`).getBoundingClientRect(); return { x: Math.max(0, q.left - 6), y: Math.max(0, q.top - 6), width: Math.min(390 - Math.max(0, q.left - 6), q.width + 12), height: Math.min(844 - Math.max(0, q.top - 6), q.height + 12) }; }, i);
    await shot(n, r);
  };
  await boot(p);

  /* ---------- 1. lay + hatch ---------- */
  const lay = await E(p, () => {
    const gs = Game.state; gs.tankFish.length = 0;
    const [a, b] = RV.line(1, 3); gs.tankFish.push(a, b); Game.moveToBreedRoom(0, 1);
    const br = gs.breedRoom;
    for (let i = 0; i < 6 && br.eggs.length < 3; i++) RV.lay();
    // make the clutch deterministic for the test: egg 0 → 荧光 · 赤 · 虎纹 · 长鳍, egg 1 → a pattern mutation, egg 2 → plain
    const e0 = br.eggs[0].genes; e0.BC = ['r', 'r']; e0.SC = ['y', 'y']; e0.PT = ['V', 'V']; e0.FN = ['l', 'l']; e0.SP = ['F', 'F'];
    const e1 = br.eggs[1].genes; e1.SP = ['0', '0']; e1.PT = ['S', 'S']; br.eggs[1].mutations = [{ locus: 'PT', from: 'N', to: 'S' }];
    const e2 = br.eggs[2].genes; e2.SP = ['0', '0']; e2.PT = ['N', 'N']; e2.FN = ['n', 'n']; e2.BC = ['k', 'k'];
    return { n: br.eggs.length, gl: br.eggs.map(e => Bloodline.genLabel(e)) };
  });
  ok(lay.n >= 3 && lay.gl.includes('纯4'), `a gen-3 pure pair lays ${lay.n} eggs of a 「纯4」 line (${lay.gl.join('/')})`);
  // egg cards / scene before hatching
  await E(p, () => { (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed')); }); await W(p, 600);
  const eggCard = await E(p, () => {
    const c = document.querySelector('#v6u1-fry-box .v6f-card.egg'); c.querySelectorAll('details').forEach(d => { d.open = true; });
    return { txt: RV.sheet(), dot: c.querySelector('.g2-egg-dot').style.background, chips: document.querySelectorAll('#panel-breed .v5q-gen').length, col: Game.breeding ? null : 'n/a' };
  });
  ok(!SECRET.test(eggCard.txt) && eggCard.chips === 0, `egg cards: no line tag, specials or mutations (${eggCard.chips} chips)`);
  ok(/鱼种：/.test(eggCard.txt) && /孵化时揭晓/.test(eggCard.txt), 'egg card: species known, sex waits for hatching');
  ok((() => { const m = (eggCard.dot.match(/\d+/g) || []).slice(0, 3).map(Number); return m.length === 3 && Math.max(...m) - Math.min(...m) < 30 && Math.min(...m) > 190; })(), `egg dots are pearly (no colour hint): ${eggCard.dot}`);
  await E(p, () => { UIManager.closePanel(); Game.switchScene('breed'); RV.tags = 0; }); await W(p, 1200);
  ok(await E(p, () => RV.tags === 0), 'breeding room: eggs carry no 纯N / 将觉醒 tag');

  const hatch = await E(p, () => {
    const gs = Game.state, br = gs.breedRoom;
    // keep 3 eggs (the test clutch); remember the codex and achievements
    br.eggs.length = 3;
    const before = JSON.stringify([gs.collection, gs.collectionVariants, gs.achievements]);
    RV.toasts = []; RV.carriers = 0;
    for (const e of br.eggs) e.hatchAt = 0;
    Game._checkBreedRoom();
    const after = JSON.stringify([gs.collection, gs.collectionVariants, gs.achievements]);
    return { fry: br.fry.length, toasts: RV.toasts.map(t => t.m), same: before === after, carriers: RV.carriers, gl: br.fry.map(f => Bloodline.genLabel(f)), st: br.fry.map(f => V6R.stage(f)), sex: br.fry.every(f => f.gender === 'M' || f.gender === 'F') };
  });
  ok(hatch.fry === 3 && hatch.st.every(s => s === 0) && hatch.sex, `3 fry hatch at stage 0 (${hatch.st.join(',')})`);
  ok(hatch.toasts.length && hatch.toasts.every(m => !SECRET.test(m) && !PATTERN.test(m) && !/豹斑/.test(m)) && hatch.toasts.some(m => /孵化|意想不到/.test(m)), `hatch toasts name only species + sex: ${hatch.toasts.slice(0, 2).join(' | ')}`);
  ok(hatch.same, 'hatching adds no codex entry, trait or achievement');
  ok(hatch.carriers === 0, 'hatching no longer proves the parents carry 荧光 (that waits for growing up)');
  ok(hatch.gl.includes('纯4'), `the fry ARE 纯4 underneath (${hatch.gl.join('/')}) …`);
  await E(p, () => { RV.tags = 0; }); await W(p, 1000);
  ok(await E(p, () => RV.tags === 0), '… but the breeding room shows no tag over them');

  // the sheet at stage 0
  await E(p, () => { Game.state.inventory.brine_shrimp = 30; (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed')); }); await W(p, 700);
  const s0 = await E(p, () => ({ sheet: RV.sheet(), c0: RV.card(0), c1: RV.card(1), sil: !!document.querySelector('#v6u1-fry-box .v6f-card[data-fry="0"] .v6r-sil'), prec: document.querySelectorAll('#v6u1-fry-box .v6f-card.precious').length, mut: document.querySelectorAll('#v6u1-fry-box .g2-mut-chip').length, chips: document.querySelectorAll('#panel-breed .v5q-gen').length }));
  ok(!SECRET.test(s0.sheet) && !PATTERN.test(s0.sheet) && !/豹斑/.test(s0.sheet), 'stage 0: nothing hidden anywhere in the breed sheet (text, titles, aria labels)');
  ok(/金鱼鱼苗/.test(s0.c0) && /性别：/.test(s0.c0) && /主色 \/ 副色：？/.test(s0.c0) && /特殊基因 · 稀有花色：？/.test(s0.c0) && /再喂 2 次看颜色/.test(s0.c0), 'stage 0 card: species + sex known, the rest 「？」, 「再喂 2 次看颜色」');
  ok(!/不用为了看花色再喂/.test(s0.sheet), 'the old 「不用为了看花色再喂」 note is gone');
  ok(s0.sil && s0.prec === 0 && s0.mut === 0 && s0.chips === 0, `stage 0: silhouette thumbnail, no 珍贵 / 突变 / 纯N chips (${s0.prec}/${s0.mut}/${s0.chips})`);
  await cardShot(0, 'card_stage0_hatched');

  /* ---------- 3a. release confirm (unrevealed) ---------- */
  await E(p, () => { RV.toasts = []; V6U1.release('fry', 0); }); await W(p, 300);
  const cf0 = await E(p, () => document.getElementById('aqw-confirm')?.innerText || '');
  ok(/还没长大，看不出是不是稀有花色/.test(cf0) && !SECRET.test(cf0) && !PATTERN.test(cf0), `release confirm (unrevealed): 「${cf0.replace(/\s+/g, ' ').slice(0, 60)}」`);
  await shot('confirm_unrevealed');
  await E(p, () => document.querySelector('#aqw-confirm .aqw-confirm-no').click()); await W(p, 200);
  ok(await E(p, () => Game.state.breedRoom.fry.length === 3), '再想想 keeps the fry');
  await E(p, () => V6U1.releaseUnselected()); await W(p, 300);
  const cfa = await E(p, () => document.getElementById('aqw-confirm')?.innerText || '');
  ok(/3 个还没长大/.test(cfa) && !SECRET.test(cfa), `bulk release: 「${cfa.replace(/\s+/g, ' ').slice(0, 70)}」`);
  await E(p, () => document.querySelector('#aqw-confirm .aqw-confirm-no').click()); await W(p, 200);

  /* ---------- 2. stage 1 (2 feeds) ---------- */
  await E(p, () => { RV.toasts = []; Game.feedFry(0); Game.feedFry(0); }); await W(p, 500);
  const s1 = await E(p, () => ({ st: V6R.stage(Game.state.breedRoom.fry[0]), c0: RV.card(0), sheet: RV.sheet(), toasts: RV.toasts.map(t => t.m), sil: !!document.querySelector('#v6u1-fry-box .v6f-card[data-fry="0"] .v6r-sil') }));
  ok(s1.st === 1 && /主色：赤红/.test(s1.c0) && /副色：明黄/.test(s1.c0) && /再喂 2 次看花纹/.test(s1.c0) && !s1.sil, 'stage 1 (2 feeds): 主色 赤红 / 副色 明黄 known, real colours in the thumbnail, 「再喂 2 次看花纹」');
  ok(/花纹 · 纹路 · 体型 · 鳍型：？/.test(s1.c0) && !PATTERN.test(s1.c0) && !SECRET.test(s1.sheet), 'stage 1: pattern / body / fins still 「？」, nothing rarer leaks');
  ok(s1.toasts.some(m => /颜色出来了/.test(m)) && s1.toasts.every(m => !SECRET.test(m) && !PATTERN.test(m)), `stage-up toast: ${s1.toasts.filter(m => /颜色/.test(m)).join(' ')}`);
  await cardShot(0, 'card_stage1_colours');

  /* ---------- 2. stage 2 (4 feeds) ---------- */
  await E(p, () => { RV.toasts = []; Game.feedFry(0); Game.feedFry(0); Game.feedFry(2); Game.feedFry(2); }); await W(p, 500);
  const s2 = await E(p, () => ({ st: V6R.stage(Game.state.breedRoom.fry[0]), c0: RV.card(0), sheet: RV.sheet(), toasts: RV.toasts.map(t => t.m), name: V6R.name(Game.state.breedRoom.fry[0]) }));
  ok(s2.st === 2 && /花纹：竖条/.test(s2.c0) && /鳍型：长鳍/.test(s2.c0) && /体型：/.test(s2.c0) && /品系：赤·虎纹·长鳍 金鱼/.test(s2.c0), `stage 2 (4 feeds): pattern / fins / body / strain known (${s2.name})`);
  ok(/再喂 1 次长大/.test(s2.c0) && /特殊基因 · 稀有花色：？/.test(s2.c0) && !SECRET.test(s2.sheet), 'stage 2: specials, mutations, line and size still 「？」 — no 荧光 / 纯4 / 突变 anywhere');
  ok(s2.toasts.some(m => /花纹出来了/.test(m)) && s2.toasts.every(m => !SECRET.test(m)), `stage-up toast: ${s2.toasts.filter(m => /花纹/.test(m)).join(' ')}`);
  await cardShot(0, 'card_stage2_pattern');
  await E(p, () => { RV.tags = 0; }); await W(p, 800);
  ok(await E(p, () => RV.tags === 0), 'stage 2: still no line tag in the breeding room');

  // breeding room with silhouette (fry 1, stage 0) vs coloured (fry 2, stage 1) vs patterned (fry 0, stage 2)
  await E(p, () => {
    UIManager.closePanel(); const br = Game.state.breedRoom;
    br.fry[1].fedCount = 0; br.fry[2].fedCount = 2;
    const sc = Game.breeding, W = sc.W, H = sc.H;
    [0.32, 0.5, 0.68].forEach((x, i) => { const fa = sc._fryAnimFor(br.fry[[1, 2, 0][i]]); fa.x = W * x; fa.y = H * 0.74; fa.vx = 0.05 * (i - 1); fa.vy = 0; });
  });
  await W(p, 400); await clean(p);
  const room = await E(p, () => { const c = Game.breeding.canvas; const r = c.getBoundingClientRect(); const sc = Game.breeding; return { x: r.left, y: r.top + r.height * 0.58, w: r.width, h: r.height * 0.28, cw: sc.W }; });
  await shot('room_full');
  await shot('room_stages_silhouette_colour_pattern', { x: room.x, y: room.y, width: room.w, height: room.h });
  // the canvas really draws three different looks: sample pixels around each fry
  const px = await E(p, () => {
    const sc = Game.breeding, br = Game.state.breedRoom, c = sc.canvas, g = c.getContext('2d'), k = c.width / sc.W;
    return [1, 2, 0].map(i => { const fa = sc._fryAnimFor(br.fry[i]); const d = g.getImageData((fa.x - 14) * k, (fa.y - 8) * k, 28 * k, 16 * k).data; let sat = 0, n = 0; for (let j = 0; j < d.length; j += 4) { const mx = Math.max(d[j], d[j + 1], d[j + 2]), mn = Math.min(d[j], d[j + 1], d[j + 2]); if (mx > 90) { sat += (mx - mn); n++; } } return n ? Math.round(sat / n) : 0; });
  });
  ok(px[0] < px[1] && px[0] < px[2], `breeding room: the hatchling is a pale silhouette, the older fry are coloured (saturation ${px.join(' / ')})`);

  /* ---------- 4. grown: rare reveal ---------- */
  await E(p, () => { RV.toasts = []; RV.carriers = 0; window.__basket = Game.state.basket.length; window.__cv = JSON.stringify(Game.state.collectionVariants); }); await clean(p);
  await E(p, () => Game.feedFry(0)); await W(p, 500);
  const g = await E(p, () => {
    const t = RV.toasts.find(x => /长大了/.test(x.m)), el = [...document.querySelectorAll('.notification')].find(n => /长大了/.test(n.textContent));
    const baby = Game.state.basket[Game.state.basket.length - 1];
    return { t: t && t.m, type: t && t.t, cls: el ? el.className : '', last: V6R.last, basket: Game.state.basket.length - window.__basket, ov: !document.getElementById('rare-catch-overlay').classList.contains('hidden') || null,
      spark: Game.breeding._particles.filter(q => q.sparkle).length, burst: !!V6R._burst, carriers: RV.carriers, cv: JSON.stringify(Game.state.collectionVariants) !== window.__cv, glow: genomeTraits(genomeOf(baby)).includes('glow'), name: fishDisplayName(baby) };
  });
  ok(g.basket === 1 && g.glow, `the 5th feed grows the fry into the basket (${g.name})`);
  ok(/长大了！是稀有的『荧光』花色！/.test(g.t || '') && g.type === 'v6rare' && /notification-v6rare/.test(g.cls), `rare reveal toast: 「${g.t}」 (${g.type})`);
  ok(g.spark >= 15 && g.burst, `sparkle burst over the fry in the breeding room (${g.spark} sparkles)`);
  ok(g.carriers >= 1, 'growing up proves the parents carry 荧光 (moved from hatching)');
  ok(g.cv, 'codex traits are noted at the reveal');
  await W(p, 200);
  await shot('grown_reveal_toast');
  ok(await E(p, () => !document.getElementById('rare-catch-overlay').classList.contains('hidden')), 'a rare reveal also shows the big 「稀有」 card');
  await W(p, 2400); await shot('grown_reveal_after');

  // mutation fry (fry index shifts: the old fry 1 is now 0) — grows with a 突变 reveal
  await E(p, () => { RV.toasts = []; const br = Game.state.breedRoom; br.fry[0].fedCount = 4; Game.feedFry(0); }); await W(p, 300);
  const gm = await E(p, () => RV.toasts.map(t => t.m).find(m => /长大了/.test(m)) || '');
  ok(/突变/.test(gm) || /稀有/.test(gm), `a mutation shows at the reveal: 「${gm}」`);
  // plain fry: an ordinary reveal toast (it can still roll a rare mutation as it grows, ≈1%: then the rare wording is right)
  await E(p, () => { RV.toasts = []; const br = Game.state.breedRoom; br.fry[0].fedCount = 4; Game.feedFry(0); }); await W(p, 300);
  const gp = await E(p, () => ({ t: RV.toasts.find(t => /长大了/.test(t.m)), last: V6R.last }));
  ok(gp.t && (/长大了！是『/.test(gp.t.m) && gp.last.rare === false || /稀有|突变/.test(gp.t.m)), `plain reveal toast: 「${gp.t && gp.t.m}」`);
  ok(gp.last.gl === '纯4' && /纯4血统/.test(gp.t.m), `the reveal names the line generation it hid until now (${gp.last.gl})`);

  /* ---------- 3b. release confirm (revealed: an old-save fry) ---------- */
  await E(p, () => {
    const br = Game.state.breedRoom; const [a, b] = RV.line(1, 3); const g0 = JSON.parse(JSON.stringify(a.genes)); g0.SP = ['F', 'F']; g0.gen = 4;
    br.fry = [{ type: 1, genes: g0, colorVariant: genomeVariant(g0), gender: 'F', gen: 4, fedCount: 1, isMutation: false, mutations: [], parentA: ancestorSnap(a), parentB: ancestorSnap(b), v6rAll: true }];
    br.eggs = []; (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed'));
  });
  await W(p, 600); await clean(p);
  await E(p, () => V6U1.release('fry', 0)); await W(p, 300);
  const cf1 = await E(p, () => document.getElementById('aqw-confirm')?.innerText || '');
  ok(/荧光/.test(cf1) && /第 4 代/.test(cf1) && !/还没长大/.test(cf1), `release confirm (revealed): 「${cf1.replace(/\s+/g, ' ').slice(0, 70)}」`);
  await shot('confirm_revealed');
  await E(p, () => document.querySelector('#aqw-confirm .aqw-confirm-no').click()); await W(p, 200);

  /* ---------- 5. old save: hatched fry stay fully revealed ---------- */
  const old = await E(p, () => {
    const br = Game.state.breedRoom, g0 = JSON.parse(JSON.stringify(br.fry[0].genes));
    br.fry = [{ type: 1, genes: g0, colorVariant: genomeVariant(g0), gender: 'M', gen: 4, fedCount: 1, isMutation: false, mutations: [], parentA: br.fry[0].parentA, parentB: br.fry[0].parentB }];
    Game._autosave();
    // turn the slot into a pre-V6-R save: no marker, no per-fry flag
    const all = SaveSystem.getAll(), d = all[Game.slotId].data; delete d.v6r; for (const f of d.breedRoom.fry) delete f.v6rAll;
    localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
    Game.loadSave(Game.slotId);
    return { all: Game.state.breedRoom.fry.map(f => !!f.v6rAll), st: Game.state.breedRoom.fry.map(f => V6R.stage(f)) };
  });
  await W(p, 600);
  ok(old.all[0] && old.st[0] === 3, `old save: the hatched fry is marked fully revealed (stage ${old.st[0]})`);
  await E(p, () => { Story.skip?.(); UIManager.p5CloseModal(true); (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed')); }); await W(p, 700);
  const oc = await E(p, () => RV.card(0));
  ok(/荧光/.test(oc) && /特殊基因：荧光/.test(oc) && /纯4/.test(oc), `old-save card shows what it showed before (strain, specials, 纯4): ${oc.split('\n')[0]}`);
  await cardShot(0, 'card_old_save_revealed');
  const oc2 = await E(p, () => { Game._autosave(); Game.loadSave(Game.slotId); return { st: V6R.stage(Game.state.breedRoom.fry[0]), mark: SaveSystem.getAll()[Game.slotId].data.v6r }; });
  ok(oc2.st === 3 && oc2.mark === 1, 'saving again keeps the old fry revealed (d.v6r = 1)');

  /* ---------- 6. save / load mid-growth keeps the stage ---------- */
  const mid = await E(p, () => {
    const br = Game.state.breedRoom, g0 = JSON.parse(JSON.stringify(br.fry[0].genes));
    br.fry = [{ type: 1, genes: g0, colorVariant: genomeVariant(g0), gender: 'F', gen: 4, fedCount: 3, isMutation: false, mutations: [], parentA: br.fry[0].parentA, parentB: br.fry[0].parentB }];
    Game._autosave(); const before = JSON.stringify(br.fry[0].genes);
    Game.loadSave(Game.slotId);
    const f = Game.state.breedRoom.fry[0];
    return { st: V6R.stage(f), all: !!f.v6rAll, fed: f.fedCount, same: JSON.stringify(f.genes) === before };
  });
  ok(mid.st === 1 && !mid.all && mid.fed === 3 && mid.same, `save / load mid-growth: still stage 1 (3 feeds), genes unchanged, not marked revealed`);
  await E(p, () => { UIManager.p5CloseModal(true); (typeof V6U1 !== 'undefined' && (V6U1._fryOpen = true), UIManager.openPanel('breed')); }); await W(p, 700);
  const mc = await E(p, () => ({ c: RV.card(0), sheet: RV.sheet() }));
  ok(/再喂 1 次看花纹/.test(mc.c) && /主色：/.test(mc.c) && !SECRET.test(mc.sheet), 'after loading, the card still reads 「再喂 1 次看花纹」 and hides the rest');

  /* ---------- 7. every species (V6-T: all are breedable, tankable or not) ---------- */
  const all = await E(p, () => {
    Game.switchScene('breed'); const bad = []; let n = 0, nt = 0;
    for (const id of Object.keys(FISH_TYPES)) {
      const t = +id; n++; if (!FISH_TYPES[t].tankable) nt++;
      for (const fed of [0, 2, 4]) {
        try {
          const f = new Fish(t, 'basket'), fry = { type: t, genes: f.genes, colorVariant: f.colorVariant, gender: 'F', gen: 2, fedCount: fed, isMutation: false, mutations: [], parentA: null, parentB: null };
          V6R.name(fry); V6R.traitCard(fry, false); V6R.thumb(fry, 72, 58, ''); V6R.drawFryBody(Game.breeding.ctx, fry, Game.breeding._fryAnimFor(fry), 8);
          const egg = { offType: t, genes: f.genes, hatchAt: 0 }; V6R.name(egg, true); V6R.traitCard(egg, true);
        } catch (e) { bad.push(`${t}@${fed}: ${e.message}`); }
      }
    }
    return { n, nt, bad };
  });
  ok(!all.bad.length, `all ${all.n} species (${all.nt} not tankable) render fry / egg views at every stage (${all.bad.slice(0, 3).join(' | ')})`);

  ok(!errs.length, `no page errors (${errs.slice(0, 3).join(' | ')})`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try { await run(b); } catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
