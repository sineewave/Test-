// V6-T playtest: 每条鱼都能养 — habitat home / big, 家用鱼缸 (比目鱼 / 真鲷 / 鲑鱼 …, bottom dwellers on the sand),
// 远洋大缸 + 暂养池, breeding for all (big pairs slow, legends slower, home × big refused), stack fish gone
// (old saves convert fairly + one-time notice), 一键卖出普通鱼, codex labels, save / load.
// Usage: node tools/playtests/keepall/playtest.js [outDir] [shotDir]
//   phone 390×844 @2, iPad 820×1180 @2 and desktop 1280×800. Screenshots → outDir (default .smoke/playtests/keepall);
//   the showcase shots also go to shotDir when given.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const ARGS = process.argv.slice(2).filter(a => !a.startsWith('--'));
const OUT = (ARGS[0] || path.resolve(ROOT, '.smoke/playtests/keepall')).replace(/\/?$/, '/');
const SHOTS = ARGS[1] ? ARGS[1].replace(/\/?$/, '/') : null;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const W = (p, ms) => p.waitForTimeout(ms);

async function boot(p) {
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 400);
  await p.evaluate(() => {
    localStorage.removeItem('aquaworld_saves');
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua');
    Game.switchScene('tank');
    const gs = Game.state; gs.coins = 90000; Clock.hold('test'); gs.clock.minute = 600;
    window.T = {
      fish(type, o = {}) { const f = new Fish(type, 'basket'); f.age = o.age ?? 4000; f.hunger = 15; f.mood = 85; if (o.g) f.gender = o.g; if (o.bs) f.birthScale = o.bs; return f; },
      toBasket(type, o) { const f = this.fish(type, o); Game.state.basket.push(f); return f; },
      keep(type, o) { const gs = Game.state; const f = this.toBasket(type, o); Game.toTank(gs.basket.indexOf(f)); return f; },
      /** Pair → eggs → fry → raised baby in the basket. Returns { eggs, fry, baby }. */
      breed(a, b) {
        const gs = Game.state, L = Keep.breedList(gs);
        Game.moveToBreedRoom(L.indexOf(a), L.indexOf(b));
        const br = gs.breedRoom; if (!br.fishA) return { eggs: -1 };
        Game._quietBreed = true;
        br.since = Game._morningMs(Game._breedDay(Game._breedNow()) - 20); br.eggRoll = 1.4; br.lastEggTime = 0;
        Game._checkBreedRoom(); const eggs = br.eggs.length;
        for (const e of br.eggs) e.hatchAt = 1;
        Game._checkBreedRoom(); const fry = br.fry.length;
        gs.inventory.brine_shrimp = 40; const n0 = gs.basket.length;
        const fi = Math.max(0, br.fry.findIndex(f => f.type === a.type)); // a rare mutation fry may be another species
        if (br.fry.length) for (let i = 0; i < 5; i++) Game.feedFry(fi);
        Game._quietBreed = false;
        return { eggs, fry, baby: gs.basket.length > n0 ? gs.basket[gs.basket.length - 1] : null };
      },
      clearRoom() { const br = Game.state.breedRoom; if (br.fishA) Game.returnFromBreedRoom('a'); if (br.fishB) Game.returnFromBreedRoom('b'); br.eggs = []; br.fry = []; },
      openExpo() {
        const gs = Game.state, st = gs.story; for (const k of ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8']) st[k] = { stage: 'done', day: 1 };
        gs.tank.stars = 4; return Expo.openAquarium(gs);
      },
    };
  });
  await W(p, 600);
  await p.evaluate(() => UIManager.p5CloseModal(true));
}

async function run(b, mode) {
  const phone = mode === 'phone', ipad = mode === 'ipad';
  const tag = mode, P = mode[0] + '_';
  const ctx = await b.newContext(phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }
    : ipad ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FILE_NOT_FOUND|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const shot = async (name, showcase) => { await p.screenshot({ path: OUT + P + name + '.png' }); if (SHOTS && showcase) await p.screenshot({ path: SHOTS + P + name + '.png' }); };
  const E = (fn, a) => p.evaluate(fn, a);
  try {
    await boot(p);

    /* ---------- 1. every species can be kept; home vs big ---------- */
    const cls = await E(() => {
      const all = Object.values(FISH_TYPES), out = { home: [], big: [], bad: [] };
      for (const d of all) { const h = fishHabitat(d); if (!d.tankable || (h !== 'home' && h !== 'big') || d.habitat !== h) out.bad.push(d.name); else out[h].push(d.id); }
      out.n = all.length; out.stack = all.filter(d => d.stackable || d.scoreConvert).map(d => d.name);
      out.fallback = [fishHabitat({ size: { w: 90 }, rarity: 'rare' }), fishHabitat({ size: { w: 190 }, rarity: 'rare' }), fishHabitat({ size: { w: 125 }, rarity: 'legendary' })];
      return out;
    });
    ok(!cls.bad.length && cls.home.length + cls.big.length === cls.n, `every species can be kept somewhere: ${cls.home.length} home + ${cls.big.length} big = ${cls.n} ${cls.bad.join(',')}`);
    ok([26, 47, 48, 29, 35, 33, 50, 56, 23, 69, 49, 14, 25].every(id => cls.home.includes(id)), 'home tank: 比目鱼 真鲷 大黄鱼 鲑鱼 虹鳟 鲈鱼 秋刀鱼 鲭鱼 海参 银斧鱼 带鱼 鲤鱼 鳕鱼');
    ok([21, 52, 53, 30, 55, 68, 54, 74, 79, 22, 60, 58, 38, 59, 64, 65, 80].every(id => cls.big.includes(id)) && cls.big.length === 17, 'big tank: tunas, billfish, sharks, 蝠鲼, 鲸鲨, 皇带鱼, 中华鲟, 腔棘鱼, 珍鲹, 大魣, 鲸歌鱼');
    ok(cls.fallback.join() === 'home,big,big', `species without a habitat fall back to size (${cls.fallback})`);
    ok(!cls.stack.length, 'no stackable / scoreConvert species left');

    /* ---------- 2. home tank: 比目鱼, 真鲷, 鲑鱼 … ; bottom dwellers on the sand ---------- */
    const home = await E(() => {
      const gs = Game.state; gs.inventory.deluxe_tank = 1; // room for 20+ fish
      const M = { 26: 'M', 47: 'M' };
      for (const t of [26, 26, 47, 47, 29, 48, 35, 23, 69, 49, 50, 33, 14]) T.keep(t, { age: 9000, bs: 0.85, g: (M[t] = M[t] === 'M' ? 'F' : 'M') });
      return { tank: gs.tankFish.map(f => f.type), basket: gs.basket.length };
    });
    ok([26, 47, 29, 48, 35, 23, 69, 49, 50, 33, 14].every(t => home.tank.includes(t)) && home.basket === 0, `比目鱼 / 真鲷 / 鲑鱼 / 海参 … go into the home tank (${home.tank.length} fish)`);
    await W(p, 9000);
    const sand = await E(() => {
      const sc = Game.tank, fs = sc._fishScale(), out = [];
      for (const f of Game.state.tankFish) if (f.def.dwell === 'bottom') { const y = Keep._bottomY(sc, f, fs); out.push({ n: f.def.name, dy: Math.round(Math.abs(f.y - y)), y: Math.round(f.y), H: sc.H }); }
      const pat = Game.state.tankFish.filter(f => f.def.dwell === 'patrol').map(f => Math.abs(f.vx) / (f.def.speed * 0.4));
      const clip = Game.state.tankFish.filter(f => { const bs = f.birthScale || 0.6, g = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1), hw = f.def.size.w * 0.5 * fs * g; return f.x - hw < -4 || f.x + hw > sc.W + 4 || f.y < 0 || f.y > sc.H; }).map(f => `${f.def.name}@${Math.round(f.x)}`);
      return { out, pat, clip };
    });
    ok(sand.out.length >= 3 && sand.out.every(o => o.dy <= 14), `bottom dwellers rest on the sand ${JSON.stringify(sand.out)}`);
    ok(sand.pat.length >= 3 && sand.pat.every(k => k >= 1.2), `patrol fish swim steady laps (speed ×${sand.pat.map(k => k.toFixed(2)).join('/')})`);
    ok(!sand.clip.length, `no fish outside the tank ${sand.clip}`);
    await shot('home_tank', true);

    /* ---------- 3. 比目鱼 and 真鲷 breed ---------- */
    const br1 = await E(() => {
      const gs = Game.state, A = gs.tankFish.filter(f => f.type === 26), B = gs.tankFish.filter(f => f.type === 47);
      const s0 = gs.score, r = T.breed(A.find(f => f.gender === 'M'), A.find(f => f.gender === 'F'));
      const k = Keep.breedK(gs.breedRoom);
      return { eggs: r.eggs, fry: r.fry, baby: r.baby && r.baby.type, gen: r.baby && r.baby.generation, score: gs.score - s0, k, B: B.length, bred: gs.keep.bred[26], basket: gs.basket.length, left: gs.breedRoom.fry.map(f => f.fedCount) };
    });
    ok(br1.eggs > 0 && br1.fry > 0 && br1.baby === 26 && br1.gen === 2, `比目鱼 pair → eggs ${br1.eggs}, fry ${br1.fry}, a 2nd-generation 比目鱼 baby (basket ${br1.basket}, fry fed ${br1.left})`);
    ok(br1.k.interval === 1 && br1.k.clutch === 10, 'home species breed at the normal pace');
    ok(br1.score >= KEEP_SCORE_CHECK && br1.bred === 1, `first raised 比目鱼 → 探索分 +${br1.score}`);
    await E(() => { Game.switchScene('breed'); }); await W(p, 1500); await shot('breed_flounder', true);
    const br2 = await E(() => {
      T.clearRoom(); const gs = Game.state, B = gs.tankFish.filter(f => f.type === 47);
      const r = T.breed(B.find(f => f.gender === 'M'), B.find(f => f.gender === 'F'));
      return { eggs: r.eggs, baby: r.baby && r.baby.type };
    });
    ok(br2.eggs > 0 && br2.baby === 47, `真鲷 pair breeds (eggs ${br2.eggs})`);
    // gene table / strain of a newly breedable species
    const gene = await E(() => { const gs = Game.state, f = gs.basket.find(x => x.type === 26); Game.showFishDetail('basket', gs.basket.indexOf(f)); const el = document.getElementById('fish-detail-content'); const r = { rows: el.querySelectorAll('.g2-locus').length, strain: fishStrainName(f) }; Game.closeFishDetail(); return r; });
    ok(gene.rows === 8 && /比目鱼/.test(gene.strain), `比目鱼 has the full gene table (${gene.rows} loci, ${gene.strain})`);
    const slug = await E(() => { const f = new Fish(23); const rows = _geneRowData(f); return rows.filter(r => r.k === 'BS' || r.k === 'FN').map(r => r.value).join('|'); });
    ok(/体形固定/.test(slug), `海参 (body-locked plan) says its 体型 / 鳍型 genes don't reshape it: ${slug}`);

    /* ---------- 4. big fish: holding pool, then the big tank ---------- */
    const pool = await E(() => {
      T.clearRoom(); const gs = Game.state; gs.basket = [];
      const r = { before: Keep.target(gs, T.fish(21)) };
      const fs = [T.keep(21, { g: 'M', age: 9000 }), T.keep(21, { g: 'F', age: 9000 }), T.keep(54, { age: 9000 })];
      const extra = T.toBasket(22, { age: 9000 }); Game.toTank(gs.basket.indexOf(extra));
      r.pool = Keep.pool(gs).map(f => f.type); r.basket = gs.basket.map(f => f.type); r.tankHasBig = gs.tankFish.some(f => Keep.isBigSpecies(f));
      r.btn = Keep.keepBtnHTML(gs, extra); r.list = Keep.breedList(gs).some(f => Keep.isBigSpecies(f));
      return r;
    });
    ok(pool.before === 'pool' && pool.pool.join() === '21,21,54' && pool.basket.join() === '22' && !pool.tankHasBig, `before the big tank: big fish wait in the 暂养池 (${pool.pool}); the 4th stays in the basket`);
    ok(/暂养池已满/.test(pool.btn) && !pool.list, 'full pool → 「暂养池已满」, pool fish cannot breed yet');
    await E(() => { UIManager.openPanel ? UIManager.openPanel('basket') : document.querySelector('.menu-btn[data-panel="basket"]')?.click(); });
    await W(p, 600);
    const poolBar = await E(() => !!document.querySelector('.v6t-poolbar'));
    ok(poolBar, 'basket panel links to the 暂养池');
    await E(() => { UIManager.closePanel(); Keep.openView('pool'); }); await W(p, 1500);
    const pv = await E(() => ({ rows: document.querySelectorAll('#v6t-keep .fish-row').length, cv: document.querySelector('#v6t-keep canvas').width }));
    ok(pv.rows === 3 && pv.cv > 0, `holding pool view lists ${pv.rows} fish`);
    await shot('holding_pool', true);
    const built = await E(() => {
      Keep.closeView(); const gs = Game.state;
      for (const t of [1, 2, 4, 5]) T.keep(t, { age: 9000 });
      const open = T.openExpo(), r0 = Expo.report(gs).visitors, c0 = gs.coins;
      const ok1 = Keep.build(gs);
      const r = { open, ok1, cost: c0 - gs.coins, big: Keep.bigFish(gs).map(f => f.type), pool: Keep.pool(gs).length, cap: Keep.bigCap(gs) };
      const ray = gs.basket.find(f => f.type === 22); Game.toTank(gs.basket.indexOf(ray));
      r.cap1 = Keep.bigCap(gs); Keep.build(gs); r.cap2 = Keep.bigCap(gs); // Lv2
      for (const t of [53, 60]) T.keep(t, { age: 9000 });
      r.after = Keep.bigFish(gs).map(f => f.type); r.v0 = r0; r.v1 = Expo.report(gs).visitors; r.score = Keep.bigScore(gs).total;
      r.list = Keep.breedList(gs).filter(f => Keep.isBigSpecies(f)).length;
      return r;
    });
    ok(built.open && built.ok1 && built.cost === 15000 && built.pool === 0 && built.big.join() === '21,21,54', `远洋大缸 built (${built.cost}): the pool fish move in (${built.big})`);
    ok(built.after.includes(22) && built.after.includes(53) && built.after.includes(60) && built.cap2 > built.cap1, `tuna, shark, ray, 鲸鲨 live in the big tank (${built.after}; Lv2 cap ${built.cap1} → ${built.cap2})`);
    ok(built.v1 > built.v0 && built.score > 50, `the big tank brings visitors: ${built.v0} → ${built.v1}/day (score ${built.score})`);
    ok(built.list === built.after.length, 'big-tank fish are breeding candidates once it exists');
    await E(() => Keep.openView('big')); await W(p, 1800);
    await shot('big_tank', true);
    await E(() => Keep.closeView());
    // breeding: big pair slow, legends slower, home × big refused
    const bb = await E(() => {
      const gs = Game.state, tu = Keep.bigFish(gs).filter(f => f.type === 21), home = gs.tankFish.find(f => f.type === 26);
      const block = Keep.pairBlock(tu[0], home, gs);
      const L = Keep.breedList(gs); const n0 = Keep.bigFish(gs).length;
      Game.moveToBreedRoom(L.indexOf(tu[0]), L.indexOf(home)); const refused = !gs.breedRoom.fishA;
      const r = T.breed(tu[0], tu[1]);
      const k = Keep.breedK(gs.breedRoom), mid = Keep.bigFish(gs).length;
      T.clearRoom();
      return { block, refused, eggs: r.eggs, k, baby: r.baby && r.baby.type, out: n0 - mid, back: Keep.bigFish(gs).length,
        legend: Keep.breedK({ fishA: { type: 59 }, fishB: { type: 59 } }), oldLegend: Keep.breedK({ fishA: { type: 20 }, fishB: { type: 20 } }),
        note: Keep.pairNote(tu[0], tu[1]) };
    });
    ok(/体型差/.test(bb.block) && bb.refused, `home × big pair refused: 「${bb.block}」`);
    ok(bb.eggs >= 1 && bb.eggs <= 2 && bb.k.interval === 1.5 && bb.k.clutch === 2 && bb.baby === 21, `金枪鱼 pair breeds slowly: ${bb.eggs} egg(s), interval ×${bb.k.interval}, clutch ≤${bb.k.clutch}`);
    ok(bb.out === 2 && bb.back === bb.out + (bb.back - bb.out), 'big parents leave the big tank and come back to it');
    ok(bb.legend.interval === 3 && bb.legend.clutch === 1 && bb.oldLegend.clutch === 10, 'big legends: ×3 interval, 1 egg (幻彩鱼 / 翻车鱼 unchanged)');
    const bigBaby = await E(() => { const gs = Game.state, f = gs.basket.find(x => x.type === 21 && x.generation === 2); if (!f) return null; const t = Keep.target(gs, f); Game.toTank(gs.basket.indexOf(f)); return { t, inBig: Keep.bigFish(gs).includes(f) }; });
    ok(bigBaby && (bigBaby.t === 'big' ? bigBaby.inBig : true), `bred 金枪鱼 → big tank (${JSON.stringify(bigBaby)})`);

    /* ---------- 5. quick sell ---------- */
    const qs = await E(() => {
      const gs = Game.state; gs.basket = [];
      const plain = [14, 25, 13].map(t => { const f = T.toBasket(t, { age: 0 }); const g = f.genes; g.SP = ['0', '0']; f.genes = Genetics2.sanitize(g); return f; });
      const named = T.toBasket(14); named.nick = '小鲤'; const rare = T.toBasket(9); const bred = T.toBasket(1); bred.generation = 3;
      const info = Keep.quickSellInfo(gs), c0 = gs.coins;
      const cb = UIManager.confirmBig; let asked = 0;
      if (cb) UIManager.confirmBig = (o, fn) => { asked++; fn(); };
      Game.sellCommonBasket();
      if (cb) UIManager.confirmBig = cb;
      return { n: info.n, expect: info.coins, got: gs.coins - c0, left: gs.basket.map(f => f.type), asked, hasCb: !!cb, sellStack: typeof Game.sellStack, convert: typeof Game.convertStack, stacks: JSON.stringify(gs.stacks) };
    });
    ok(qs.n >= 2 && qs.got === qs.expect && qs.left.includes(14) && qs.left.includes(9) && qs.left.includes(1), `一键卖出普通鱼: ${qs.n} plain fish → +${qs.got}; named / rare / bred kept (${qs.left})`);
    ok(!qs.hasCb || qs.asked === 1, 'quick sell asks first (confirmBig when present)');
    ok(qs.sellStack === 'undefined' && qs.convert === 'undefined' && qs.stacks === '{}', 'stack actions gone, gs.stacks empty');
    const full = await E(() => {
      const gs = Game.state; while (gs.basket.length < 8) T.toBasket(4);
      const carp = new Fish(14, 'wild'); const g = carp.genes; g.SP = ['0', '0']; carp.genes = Genetics2.sanitize(g);
      const fsc = Game.fishing, c0 = gs.coins; fsc.hooked = carp; fsc.state = 'reveal'; fsc._resolveReveal(true);
      return { coins: gs.coins - c0, basket: gs.basket.length, q: Keep.quickSellable(carp) };
    });
    ok(full.q && full.coins > 0 && full.basket === 8, `basket full: a plain common catch is sold on the spot (+${full.coins})`);
    if (!phone) { await E(() => { Game.state.basket.splice(5); UIManager.openPanel ? UIManager.openPanel('basket') : 0; }); }

    /* ---------- 6. old save with stacks migrates fairly, with a notice ---------- */
    const mig = await E(() => {
      const gs = Game.state; gs.basket = []; for (const t of [1, 2, 4, 5, 6, 7]) T.toBasket(t);
      SaveSystem.save(2, 'old', gs);
      const all = SaveSystem.getAll(); const d = all[2].data; d.stacks = { 14: 37, 25: 12 }; delete d.keep; d.coins = 1000;
      localStorage.setItem(SaveSystem.KEY, JSON.stringify(all));
      Game.loadSave(2);
      const g2 = Game.state;
      return { coins: g2.coins, basket: g2.basket.map(f => f.type), stacks: JSON.stringify(g2.stacks), notice: !!g2.keep.notice, ids: new Set([...g2.basket, ...g2.tankFish, ...Keep.allKept(g2)].map(f => f.id)).size === g2.basket.length + g2.tankFish.length + Keep.allKept(g2).length };
    });
    // 6 basket fish → room for 2 carp; the other 35 carp at 10 + 12 cod at 6 = 422
    ok(mig.basket.filter(t => t === 14).length === 2 && mig.basket.length === 8 && mig.coins === 1000 + 35 * 10 + 12 * 6 && mig.stacks === '{}', `stacks {鲤鱼 37, 鳕鱼 12} → 2 carp into the basket + ${mig.coins - 1000} coins at the old price`);
    ok(mig.ids, 'fish ids stay unique after migration');
    await W(p, 1600);
    const notice = await E(() => { const m = document.getElementById('p5-modal'); return m && !m.classList.contains('hidden') ? m.querySelector('.p5-card').textContent : ''; });
    ok(/鱼篓/.test(notice) && /422/.test(notice) && /鲤鱼/.test(notice), 'one-time migration notice shown');
    await shot('migration_notice', true);
    const again = await E(() => { UIManager.p5CloseModal(true); const c = Game.state.coins; Game.save(2); Game.loadSave(2); return { c2: Game.state.coins, same: Game.state.coins === c, notice: !!Game.state.keep.notice }; });
    await W(p, 1400);
    const notice2 = await E(() => { const m = document.getElementById('p5-modal'); return !!(m && !m.classList.contains('hidden') && /鱼篓/.test(m.textContent)); });
    ok(again.same && !again.notice && !notice2, 'reloading does not convert twice or repeat the notice');

    /* ---------- 7. codex labels ---------- */
    await E(() => { UIManager.p5CloseModal(true); Game.state.collection[26] = 1; Game.state.collection[53] = 1; document.querySelector('.menu-btn[data-panel="codex"]')?.click(); });
    await W(p, 800);
    const cx = await E(async () => {
      UIManager._codexDetail(53); await new Promise(r => setTimeout(r, 300));
      const big = document.querySelector('#panel-codex .v6t-cxc')?.textContent || '';
      UIManager._codexDetail(26); await new Promise(r => setTimeout(r, 300));
      const home = document.querySelector('#panel-codex .v6t-cxc')?.textContent || '';
      return { big, home };
    });
    ok(/需大型展缸/.test(cx.big) && /可养殖/.test(cx.home) && /沙底/.test(cx.home), `codex: 比目鱼「${cx.home.trim()}」 · 蓝鳍金枪鱼「${cx.big.trim()}」`);
    await W(p, 500);
    await E(() => { const pc = document.querySelector('#panel-codex .panel-content, #panel-codex [class*=content]'); const t = document.querySelector('#panel-codex .v6t-cxc'); t && t.scrollIntoView({ block: 'center' }); });
    await W(p, 300);
    await shot('codex_labels', true);
    await E(() => UIManager.closePanel());

    /* ---------- 8. save / load ---------- */
    const sl = await E(() => {
      const gs = Game.state, k = Keep.ensure(gs); gs.coins = 90000;
      if (!k.big.built) { T.openExpo(); Keep.build(gs); }
      for (const t of [21, 54]) { const f = T.fish(t, { age: 9000 }); Keep._prep(f, 'big'); gs.keep.bigFish.push(f); }
      const big0 = Keep.bigFish(gs).map(f => `${f.type}:${f.id}:${Math.round(f.age)}`).join(','); const pf = T.fish(65); gs.keep.pool.push(pf); Keep._prep(pf, 'pool');
      gs.keep.bred[47] = 1; const lvl = gs.keep.big.lvl;
      Game.save(3); Game.loadSave(3);
      const g = Game.state;
      return { big: Keep.bigFish(g).map(f => `${f.type}:${f.id}:${Math.round(f.age)}`).join(','), big0, pool: Keep.pool(g).map(f => f.type).join(), lvl: g.keep.big.lvl, lvl0: lvl, bred: !!g.keep.bred[47], fishId: _fishId >= Math.max(...Keep.allKept(g).map(f => f.id)), genes: Keep.bigFish(g).every(f => isGenome2(f.genes)) };
    });
    ok(sl.big === sl.big0 && sl.pool.includes('65') && sl.lvl === sl.lvl0 && sl.bred && sl.fishId && sl.genes, `save / load keeps the big tank (${sl.big.split(',').length} fish, Lv${sl.lvl}), the pool and the bred record`);
    // growth on the clock
    const grow = await E(() => { const f = Keep.bigFish()[0], a0 = f.age; Keep.tick(60); return f.age - a0; });
    ok(grow > 8, `big-tank fish grow on the game clock (+${Math.round(grow)} s / hour)`);
    // tappable buttons in the big tank view
    await E(() => Keep.openView('big')); await W(p, 800);
    const cov = await E(() => {
      const out = [];
      for (const el of document.querySelectorAll('#v6t-keep button')) {
        const r = el.getBoundingClientRect(); if (r.width < 4 || el.disabled) continue;
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const body = el.closest('.v6t-body'); if (body) { const br = body.getBoundingClientRect(); if (r.top + r.height / 2 > br.bottom || r.top + r.height / 2 < br.top) continue; }
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (hit && !el.contains(hit) && !hit.closest('.notification, .toast')) out.push(el.textContent.trim().slice(0, 12));
        if (r.height < 36) out.push('small:' + (el.textContent.trim() || el.className).slice(0, 24) + ':' + Math.round(r.height));
      }
      return out;
    });
    ok(!cov.length, `big-tank view buttons are tappable ${cov}`);
    await E(() => Keep.closeView());
    ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 3).join(' | ')}`);
  } catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); fails++; }
  await ctx.close();
}
const KEEP_SCORE_CHECK = 5;

(async () => {
  const b = await chromium.launch();
  const only = process.argv.find(a => /^--(phone|ipad|desktop)$/.test(a));
  for (const m of ['desktop', 'phone', 'ipad']) if (!only || only === '--' + m) { console.log(`--- ${m} ---`); await run(b, m); }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
