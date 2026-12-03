// Node unit tests for Genetics 2.0: node tools/test_genetics2.js
const G = require('../js/core/genetics2.js');
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const base = () => G.sanitize({ BC: ['o','o'], SC: ['k','k'], PT: ['N','N'], PS: ['m','m'], BS: ['n','n'], FN: ['n','n'], SZ: ['N','N'], SP: ['0','0'], q: {} });

// 1. Mendel: two albino carriers (A/0 × A/0) → ~25% albino
const a = base(); a.SP = ['A','0']; const b = base(); b.SP = ['0','A'];
let albino = 0, N = 20000;
for (let i = 0; i < N; i++) if (G.express(G.breed(a, b, { mutationRate: 0, seed: i + 1 })).special.albino) albino++;
ok(Math.abs(albino / N - 0.25) < 0.015, `carrier×carrier albino rate ${(albino / N * 100).toFixed(1)}% ≈ 25%`);

// 2. Recessive veil fins only show v/v; heterozygote looks standard
const v = base(); v.FN = ['v','n'];
ok(G.express(v).fin.tail !== 'veil', 'v/n does not show veil');
v.FN = ['v','v']; ok(G.express(v).fin.tail === 'veil', 'v/v shows veil');

// 3. Codominant colour: red × blue heterozygote is purple-ish (hue between 212 and 364)
const rb = base(); rb.BC = ['r','b']; const h = G.express(rb).base.h;
ok(h > 250 && h < 330, `r/b hue ${h.toFixed(0)} is purple (circular mix)`);

// 4. Odds table sums to 100 per trait
const t = G.odds(a, b);
ok(Object.values(t).every(rows => Math.abs(rows.reduce((s, r) => s + r.pct, 0) - 100) <= 2), 'odds rows sum to ~100%');
ok(t['特殊'].some(r => r.label === '白化' && r.pct === 25), 'odds shows 25% 白化 for carrier cross');

// 5. Siblings differ (polygenic), but stay within bounds
const s1 = G.breed(a, b, { seed: 11 }), s2 = G.breed(a, b, { seed: 12 });
ok(JSON.stringify(s1.q) !== JSON.stringify(s2.q), 'siblings have different fine-tune values');
ok(Object.values(s1.q).every(x => x >= -1.5 && x <= 1.5), 'fine-tune values bounded');

// 6. Generations count up; mutation produces recorded mutations at high rate
const c = G.breed(G.breed(a, b, { seed: 3 }), b, { seed: 4 });
ok(c.gen === 3, 'generation increments to 3');
const mut = G.breed(a, b, { seed: 5, mutationRate: 0.5 });
ok(mut.mutations.length > 0, `high mutation rate records ${mut.mutations.length} mutations`);

// 7. Wild genomes are valid for every zone, phenotype has renderer fields
for (const zone of [...Object.keys(G.ZONE_POOLS), undefined]) {
  for (let i = 0; i < 200; i++) {
    const g = G.wild({ zone, rarity: 'rare', seed: i + 7, speciesHint: { BC: 'o', PT: 'V' } });
    const p = G.phenotype(g, { base: { h: 26, s: 88, l: 55 }, length: 100, depth: 0.45 });
    if (!(p.base && p.pattern && p.length > 0 && p.depth > 0 && p.tail)) { ok(false, `phenotype invalid in ${zone}`); break; }
  }
}
ok(true, 'wild genomes valid for all zones (1600 samples)');

// 8. Species hint dominates wild colouring (clownfish stays orange mostly)
let orange = 0; for (let i = 0; i < 500; i++) { const g = G.wild({ zone: 'beach', speciesHint: { BC: 'o' }, seed: 900 + i }); if (g.BC.includes('o')) orange++; }
ok(orange / 500 > 0.85, `species hint keeps ${(orange / 5).toFixed(0)}% carrying wild colour`);

// 9. v1 migration
const m = G.fromV1({ color: ['w','w'], pattern: ['K','N'], fin: ['l','x'], glow: ['G','G'] }, 'albino', {}, 42);
ok(m.BC.join('') === 'ww' && m.PT.join('') === 'VN' && m.FN.join('') === 'lx' && G.express(m).special.albino, 'v1 genes + albino variant migrate');
ok(G.fromV1(null, 'normal', {}, 1).v === 2, 'missing v1 genes still yields valid genome');

// 10. Names and values
const fancy = base(); fancy.BC = ['y','y']; fancy.PT = ['V','V']; fancy.FN = ['v','v']; fancy.SP = ['F','F'];
const name = G.strainName(fancy, '斗鱼');
ok(name.includes('荧光') && name.includes('虎纹') && name.includes('飘纱') && name.endsWith('斗鱼'), `strain name: ${name}`);
ok(G.valueMultiplier(fancy) > 3 && G.valueMultiplier(base()) < 1.6, `value: fancy ×${G.valueMultiplier(fancy)}, plain ×${G.valueMultiplier(base())}`);

// 10b. Strain names skip the species' wild-type colour and fin
{
  const w = base(); w.BC = ['y','y']; w.FN = ['x','x'];
  ok(G.strainName(w, '蝴蝶鱼', { BC: 'y', FN: 'x' }) === '蝴蝶鱼', `wild type is just the species name ("${G.strainName(w, '蝴蝶鱼', { BC: 'y', FN: 'x' })}")`);
  const m = base(); m.BC = ['b','b']; m.FN = ['x','x']; m.PT = ['V','V'];
  ok(G.strainName(m, '蝴蝶鱼', { BC: 'y', FN: 'x' }) === '蓝·虎纹 蝴蝶鱼', `mutant colour + pattern named ("${G.strainName(m, '蝴蝶鱼', { BC: 'y', FN: 'x' })}")`);
}

// 11. Compact pack/unpack round trip (ancestor snapshots)
{
  let same = 0;
  for (let i = 0; i < 300; i++) {
    const g = G.wild({ zone: 'tropical', rarity: 'rare', seed: 3000 + i }); g.gen = 1 + (i % 5);
    const u = G.unpack(G.pack(g));
    if (G.LOCUS_KEYS.every(k => u[k].join('') === g[k].join('')) && u.gen === g.gen &&
        Object.keys(g.q).every(k => Math.abs(u.q[k] - g.q[k]) < 0.006)) same++;
  }
  ok(same === 300, `pack/unpack round-trips (${same}/300), e.g. "${G.pack(G.wild({ seed: 1 }))}"`);
  ok(G.pack(G.wild({ seed: 2 })).length < 40, 'packed genome is under 40 bytes');
  ok(G.unpack('').v === 2 && G.unpack(null).BC.length === 2, 'unpack tolerates empty input');
  const obj = G.wild({ seed: 4 }); ok(G.hashGenome(G.unpack(obj)) === G.hashGenome(obj), 'unpack accepts a genome object (deep copy)');
}

// 12. Relative phenotype: wild type looks like the species template; other alleles shift it
{
  const tpl = { base: { h: 330, s: 35, l: 12 }, second: { h: 330, s: 30, l: 22 }, geneWeight: 0.5, relative: { BC: 'r', SC: 'r', BS: 'n', FN: 'n' }, depth: 0.7 };
  const wildT = base(); wildT.BC = ['r', 'r']; wildT.SC = ['r', 'r'];
  const p = G.phenotype(wildT, tpl);
  ok(Math.abs(p.base.l - 12) < 1 && Math.abs(p.base.h - 330) < 1 && Math.abs(p.depth - 0.7) < 1e-9, `wild type keeps template colour (l=${p.base.l.toFixed(1)}) and depth`);
  const blue = base(); blue.BC = ['b', 'b'];
  const pb = G.phenotype(blue, tpl);
  ok(Math.abs(((pb.base.h - 330 + 540) % 360) - 180) > 40 && pb.base.l < 25, `b/b shifts hue (${pb.base.h.toFixed(0)}) but a dark species stays dark (l=${pb.base.l.toFixed(0)})`);
  const deep = base(); deep.BS = ['r', 'r'];
  ok(G.phenotype(deep, tpl).depth > 0.8, 'round body deepens relative to wild type');
  ok(G.phenotype(deep, { ...tpl, lockBody: true, body: 'eel' }).depth === 0.7, 'lockBody ignores body genes');
}

console.log(fail ? `\n${fail} FAILED` : '\nall passed'); process.exit(fail ? 1 : 0);
