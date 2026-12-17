// One-phone-screen screenshots (390×844 @2x → 780×1688) of every card.
// Usage: node tools/char_proto/shoot.js [outDir] [only-prefix]
const { chromium } = require('playwright');
const path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, 'index.html');
const OUT = (process.argv[2] || path.resolve(__dirname, '../../.smoke/char_proto')) + '/';
const ONLY = process.argv[3] || '';
require('fs').mkdirSync(OUT, { recursive: true });
const JOBS = [
  ['compare', '', '01_compare_A_vs_B'], ['cmp_harbor', '', '02_cmp_harbor_before_A_B'], ['cmp_town1', '', '03a_cmp_town_before_A_B'], ['cmp_town2', '', '03b_cmp_town_before_A_B'], ['cmp_vis', '', '04_cmp_visitors_before_A_B'], ['rules', '', '05_construction_rules'],
  ['harbor', 'A', '10A_harbor_cats'], ['harbor', 'B', '10B_harbor_cats'],
  ['town1', 'A', '11A_town_npcs_1'], ['town2', 'A', '11A_town_npcs_2'], ['town1', 'B', '11B_town_npcs_1'], ['town2', 'B', '11B_town_npcs_2'],
  ['vis1', 'A', '12A_visitors_1'], ['vis2', 'A', '12A_visitors_2'], ['vis1', 'B', '12B_visitors_1'], ['vis2', 'B', '12B_visitors_2'],
  ['walk', 'A', '13A_visitors_walk'], ['walk', 'B', '13B_visitors_walk'], ['react', 'A', '14A_visitors_reactions'], ['react', 'B', '14B_visitors_reactions'],
  ['scene_harbor', '', '30_scene_harbor'], ['scene_town', '', '31_scene_town'], ['scene_shop', '', '31b_scene_shop_portrait'], ['scene_tank', '', '32_scene_tank'], ['scene_expo', '', '33_scene_expo'], ['scene_dive', '', '34_scene_dive_whale'],
];
const PAIRS = ['harbor1_lang_yan', 'harbor2_su_ye', 'harbor3_fan_tuanzi', 'town1_octopus_turtle', 'town2_otter_shark', 'town3_captain_cormorant', 'town4_whale_kitten', 'vis1_seal_penguin', 'vis2_foxes', 'vis3_bunny_hedgehog', 'vis4_redpanda_hamster', 'vis5_duck'];
for (const d of ['A', 'B']) PAIRS.forEach((nm, i) => JOBS.push(['expr', d, `2${String(i + 1).padStart(2, '0')}${d}_expr_${nm}`, i + 1]));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  for (const [card, d, file, n] of JOBS) {
    if (ONLY && !file.startsWith(ONLY)) continue;
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', file, e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', file, m.text()); });
    await p.goto(PAGE + `?card=${card}${d ? '&d=' + d : ''}${n ? '&n=' + n : ''}&shot=1&t=1.3`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__ready && window.__ready(), null, { timeout: 20000 }).catch(() => console.log('timeout', file));
    await p.waitForTimeout(150);
    const errs = await p.evaluate(() => window.__errors());
    if (errs.length) console.log('DRAW ERR', file, errs[0]);
    const over = await p.evaluate(() => document.querySelector('.card').scrollHeight);
    if (over > 844) console.log('OVERFLOW', file, over);
    await p.screenshot({ path: OUT + file + '.png' });
    await p.close();
  }
  await b.close();
  console.log('done', OUT);
})();
