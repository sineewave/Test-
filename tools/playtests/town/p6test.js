// Phase 6 verification: screenshots + functional checks.
const { chromium, devices } = require('playwright');
const ROOT = require('path').resolve(__dirname, '../../..') + '/index.html';
const OUT = require('path').resolve(__dirname, '../../../.smoke/playtests/town') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

async function run(vn, opt) {
  const b = await chromium.launch();
  const ctx = await b.newContext(opt); const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND')) errs.push(m.text()); });
  await p.goto('file://' + ROOT); await p.waitForTimeout(500);
  await p.evaluate(() => { localStorage.clear(); Game.newGame(1); });
  await p.waitForTimeout(600);
  await p.evaluate(() => { Story.skip(); UIManager.p5CloseModal(true); document.querySelectorAll('.toast').forEach(t => t.remove()); });
  const shot = async n => { await p.evaluate(() => document.querySelectorAll('#notification-area > *').forEach(t => t.remove())); await p.screenshot({ path: `${OUT}${vn}_${n}.png` }); };
  const setClock = (minute, wx) => p.evaluate(([m, w]) => { const c = Game.state.clock; c.minute = m; c.wx.today = w; c.wx.changeAt = null; UIManager._cityAmbient(); }, [minute, wx]);

  // city: day / night / rain / fog
  await p.evaluate(() => Game.switchScene('city'));
  await setClock(720, 'sunny'); await p.waitForTimeout(2500); await shot('01_city_day');
  await setClock(1320, 'sunny'); await p.waitForTimeout(2500); await shot('02_city_night');
  await setClock(1000, 'rainy'); await p.waitForTimeout(2500); await shot('03_city_rain');
  await setClock(480, 'fog'); await p.waitForTimeout(2500); await shot('04_city_fog_morning');
  await setClock(720, 'sunny');

  // every pin navigates
  const pins = await p.evaluate(() => [...document.querySelectorAll('#city-map-svg .town-loc')].map(g => g.dataset.loc));
  ok(`${vn} 6 pins`, pins.length === 6, pins.join(','));
  for (const loc of pins) {
    await p.evaluate(() => Game.switchScene('city')); await p.waitForTimeout(300);
    const box = await p.evaluate(l => { const r = document.querySelector(`.town-loc[data-loc="${l}"] .bld`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.6 }; }, loc);
    await p.mouse.click(box.x, box.y); await p.waitForTimeout(300);
    const sc = await p.evaluate(() => Game.scene);
    ok(`${vn} pin ${loc}`, sc === loc, `→ ${sc}`);
    if (loc !== 'home') { // label navigates too
      await p.evaluate(() => Game.switchScene('city')); await p.waitForTimeout(300);
      await p.click(`.town-label[data-for="${loc}"]`); await p.waitForTimeout(200);
      ok(`${vn} label ${loc}`, (await p.evaluate(() => Game.scene)) === loc);
    }
  }
  // labels inside the viewport (phone composition)
  const lb = await p.evaluate(() => { Game.switchScene('city'); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('.town-label')].map(e => { const b = e.getBoundingClientRect(); return [e.dataset.for, b.left >= -2 && b.right <= innerWidth + 2 && b.top > 0 && b.bottom < innerHeight]; })), 400)); });
  ok(`${vn} labels on screen`, lb.every(x => x[1]), JSON.stringify(lb.filter(x => !x[1])));

  // sea chart + travel
  await p.evaluate(() => { Game.state.score = 900; Game.state.unlockedZones = ['river', 'coastal', 'mangrove', 'ocean']; Game.switchScene('zones'); });
  await p.waitForTimeout(900); await shot('05_chart');
  const before = await p.evaluate(() => Clock.state().minute);
  await p.evaluate(() => document.querySelector('.chart-zone[data-zone="ocean"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForTimeout(1200); await shot('06_chart_sailing');
  await p.waitForTimeout(2200);
  const after = await p.evaluate(() => ({ sc: Game.scene, m: Clock.state().minute, z: Game.state.currentZone }));
  ok(`${vn} sail to ocean`, after.sc === 'fishing' && after.z === 'ocean' && after.m - before >= 29, JSON.stringify(after) + ' from ' + before);
  await p.evaluate(() => { Game._p5Busy = false; Game._onTrip = false; Game.switchScene('city'); });

  // shop with tabs
  await p.evaluate(() => { Game.state.coins = 5000; Game.state.inventory.carbon_rod = 1; Game.state.inventory.rare_rod = 1; UIManager._shopTab = 'gear'; Game.switchScene('shop'); });
  await p.waitForTimeout(700); await shot('07_shop_gear');
  const tierOk = await p.evaluate(() => { const a = document.querySelectorAll('.shelf-active'); return a.length === 1 && a[0].textContent.includes('精英鱼竿') && document.querySelectorAll('#shop-tabs .shop-tab').length >= 5; }); // V4-D adds the 「服饰」 tab
  ok(`${vn} shop tabs + active tier`, tierOk);
  await p.evaluate(() => UIManager.setShopTab('feed')); await p.waitForTimeout(200);
  const c0 = await p.evaluate(() => Game.state.coins);
  await p.evaluate(() => Game.buyShopItem('energy_bar')); await p.waitForTimeout(200);
  ok(`${vn} buy still works`, (await p.evaluate(() => Game.state.coins)) === c0 - 60 && (await p.evaluate(() => Game.state.inventory.energy_bar)) === 1);
  await shot('08_shop_feed');
  await p.evaluate(() => NPC.talk('octopus')); await p.waitForTimeout(600); await shot('09_shop_talk');

  // market + bounty
  await p.evaluate(() => Game.switchScene('aqua')); await p.waitForTimeout(800); await shot('10_market');
  await p.evaluate(() => Game.switchScene('bounty')); await p.waitForTimeout(800); await shot('11_bounty');
  // friendship: talk once a day, gifts
  const fr = await p.evaluate(() => {
    const r0 = NPC.rec('captain').pts; NPC.talk('captain'); NPC.talk('captain');
    const r1 = NPC.rec('captain').pts;
    const f = new Fish(21, 'basket'); Game.state.basket.push(f); NPC.give('captain', 'b' + f.id);
    const r2 = NPC.rec('captain').pts;
    const g = new Fish(1, 'basket'); Game.state.basket.push(g); const again = NPC.give('captain', 'b' + g.id);
    return { r0, r1, r2, again, hearts: NPC.hearts('captain').lv };
  });
  ok(`${vn} friendship`, fr.r1 - fr.r0 === 1 && fr.r2 - fr.r1 === 5 && fr.again === false, JSON.stringify(fr));
  await p.waitForTimeout(500); await shot('12_bounty_gift');

  // lab: chapter-2 letter next morning, tutorial quest, generated commissions
  const inv = await p.evaluate(() => { Game.state.clock.day = 2; return Chapter2.maybeInvite(); });
  await p.waitForTimeout(1300); await shot('13_otter_letter');
  ok(`${vn} ch2 invite`, inv === true && (await p.evaluate(() => Chapter2.stage())) === 'invited');
  await p.evaluate(() => { UIManager.p5CloseModal(); Game.switchScene('city'); }); await p.waitForTimeout(600); await shot('14_city_ch2_guide');
  await p.evaluate(() => Game.switchScene('lab')); await p.waitForTimeout(900);
  ok(`${vn} ch2 visited`, (await p.evaluate(() => Chapter2.stage())) === 'visited');
  await shot('15_lab_quests');
  // matching: tutorial needs generation ≥ 2
  const m = await p.evaluate(() => {
    const q = Lab.state().quests.find(x => x.tut);
    const wild = Game.state.tankFish[0];
    const a = Lab.check(wild, q).ok;
    const baby = new Fish(4, 'tank'); baby.generation = 2; baby.genes.gen = 2;
    const b = Lab.check(baby, q).ok;
    // generated quest: build a matching fish from the requirements, plus a near-miss
    const gq = Lab.generate(3, _seededRand(12345), Game.state);
    const f = new Fish(gq.species, 'basket'); const g = f.genes;
    const set = { albino: () => g.SP = ['A', 'A'], glow: () => g.SP = ['F', 'F'], ghost: () => g.SP = ['H', 'H'], metallic: () => g.SP = ['M', 'M'],
      veil: () => g.FN = ['v', 'v'], lyre: () => g.FN = ['l', 'l'], fan: () => g.FN = ['f', 'f'], swallow: () => g.FN = ['f', 'l'], giant: () => g.SZ = ['G', 'G'], mini: () => g.SZ = ['s', 's'],
      white: () => g.BC = ['w', 'w'], melanistic: () => g.BC = ['m', 'm'], vbars: () => g.PT = ['V', 'V'], hstripe: () => g.PT = ['H', 'H'], spots: () => g.PT = ['S', 'S'], reticulate: () => g.PT = ['X', 'X'],
      marble: () => g.PT = ['R', 'R'], gradient: () => g.PT = ['G', 'G'], calico: () => g.PT = ['C', 'C'], grid: () => g.PT = ['H', 'V'], stargrad: () => g.PT = ['G', 'S'], brocade: () => g.PT = ['C', 'R'] };
    g.SP = ['0', '0'];
    for (const t of gq.traits) set[t]();
    if (gq.color) g.BC = [gq.color, gq.color];
    f.generation = gq.minGen || 1;
    const c = Lab.check(f, gq);
    const f2 = new Fish(gq.species, 'basket'); f2.genes = JSON.parse(JSON.stringify(g)); f2.generation = 1; // too young (tier 3 needs gen 3)
    const d = Lab.check(f2, gq);
    const f3 = new Fish(gq.species === 1 ? 2 : 1, 'basket'); f3.genes = JSON.parse(JSON.stringify(g)); f3.generation = 5; // wrong species
    const e = Lab.check(f3, gq);
    return { wild: a, baby: b, gq: Lab.title(gq) + ' ' + JSON.stringify(Lab.reqs(gq).map(r => r.label)), match: c.ok, young: d.ok, species: e.ok, checks: c.checks.map(x => x.label + ':' + x.ok).join(',') };
  });
  ok(`${vn} tutorial match (wild ✗, gen2 ✓)`, m.wild === false && m.baby === true);
  ok(`${vn} generated quest match`, m.match === true && m.young === false && m.species === false, m.gq + ' | ' + m.checks);
  // submit a gen-2 fish through the UI
  await p.evaluate(() => { const baby = new Fish(6, 'tank'); baby.generation = 2; baby.genes.gen = 2; Game.state.tankFish.push(baby); UIManager._renderLab(Game.state); });
  await p.waitForTimeout(400); await shot('16_lab_ready');
  await p.evaluate(() => UIManager.openDreamSubmit('tut')); await p.waitForTimeout(500); await shot('17_lab_submit_picker');
  const s0 = await p.evaluate(() => ({ coins: Game.state.coins, pearls: Game.state.pearls, tank: Game.state.tankFish.length }));
  await p.click('.dq-row:not(.no)'); await p.waitForTimeout(1500); await shot('18_lab_submitted_ch2');
  const s1 = await p.evaluate(() => ({ coins: Game.state.coins, pearls: Game.state.pearls, tank: Game.state.tankFish.length, ch2: Chapter2.stage(), done: Lab.state().quests.find(q => q.id === 'tut')?.done }));
  ok(`${vn} submit dream fish`, s1.tank === s0.tank - 1 && s1.coins > s0.coins && s1.pearls > s0.pearls && s1.ch2 === 'done', JSON.stringify([s0, s1]));
  await p.evaluate(() => { document.getElementById('story-banner')?.classList.add('hidden'); UIManager._renderLab(Game.state); });
  // negative: mismatched fish refused
  const neg = await p.evaluate(() => { const q = Lab.state().quests.find(x => !x.done); const w = Game.state.tankFish[0]; const c = Lab.check(w, q); return c.ok ? 'skip' : Lab.submit(q.id, w.id).ok; });
  ok(`${vn} mismatched submit refused`, neg === false || neg === 'skip', String(neg));
  // weekly refresh
  const wk = await p.evaluate(() => { const a = Lab.state().quests.map(q => q.id).join(); Game.state.clock.day = 9; Lab.ensure(); const b = Lab.state().quests.map(q => q.id).join(); return [a, b, Lab.state().quests.length]; });
  ok(`${vn} weekly refresh`, wk[0] !== wk[1] && wk[2] === 3, JSON.stringify(wk));
  await p.evaluate(() => UIManager._renderLab(Game.state)); await p.waitForTimeout(300); await shot('19_lab_week2');
  // encyclopedia: with some traits discovered
  await p.evaluate(() => { const cv = Game.state.collectionVariants; cv['13_trait_veil'] = cv['4_trait_albino'] = cv['16_trait_vbars'] = cv['5_trait_metallic'] = true; UIManager.setLabTab('codex'); });
  await p.waitForTimeout(400); await shot('20_lab_codex');
  await p.evaluate(() => UIManager.setLabTab('quests'));
  // save/load keeps town state
  const sv = await p.evaluate(() => { Game._autosave(); Game.loadSave(1); return new Promise(r => setTimeout(() => r({ pts: NPC.rec('captain').pts, ch2: Chapter2.stage(), q: Lab.state().quests.length }), 800)); });
  ok(`${vn} save/load town`, sv.pts >= 6 && sv.ch2 === 'done' && sv.q === 3, JSON.stringify(sv));
  ok(`${vn} no errors`, errs.length === 0, errs.slice(0, 5).join(' | '));
  await b.close();
}
(async () => {
  if (only !== 'phone') await run('desk', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  if (only !== 'desk') await run('phone', { ...devices['iPhone 13'], deviceScaleFactor: 2 });
  console.log(results.join('\n'));
})();
