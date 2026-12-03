'use strict';
// AquaWorld — Genetics 2.0
// 8 diploid loci + polygenic "fine-tune" values. Pure logic (no DOM), testable in Node.
//
//   BC 主色   SC 副色   PT 花纹   PS 纹路尺度   BS 体型   FN 鳍型   SZ 体格   SP 特殊
//
// A genome looks like:
//   { v:2, BC:['o','b'], SC:['k','k'], PT:['V','N'], PS:['m','c'], BS:['n','d'], FN:['l','v'],
//     SZ:['N','N'], SP:['0','A'], q:{ hue:0.1, sat:-0.2, lum:0.05, phase:0.7 }, gen:1 }
//
// express(genome)  → readable traits (what the player sees, with dominance resolved)
// phenotype(genome, speciesTemplate) → numbers the Fish 2.0 renderer consumes
// breed(a, b, opts) → child genome (Mendelian + mutation + polygenic blending)
// odds(a, b) → per-trait probability table for the breeding preview

const Genetics2 = (() => {
  // ── Allele tables ──────────────────────────────────────────────────────────
  // Colour alleles (shared by BC and SC). hue in degrees; rec = recessive.
  const COLORS = {
    r: { name: '赤', label: '赤红', h: 4,   s: 78, l: 52 },
    o: { name: '橙', label: '暖橙', h: 26,  s: 88, l: 55 },
    y: { name: '金', label: '明黄', h: 46,  s: 90, l: 56 },
    g: { name: '翠', label: '翠绿', h: 120, s: 55, l: 48 },
    t: { name: '青', label: '青碧', h: 178, s: 65, l: 46, rare: true },
    b: { name: '蓝', label: '深蓝', h: 212, s: 70, l: 46 },
    p: { name: '紫', label: '神紫', h: 280, s: 55, l: 50 },
    k: { name: '银', label: '银灰', h: 205, s: 12, l: 66 },
    w: { name: '白', label: '纯白', h: 40,  s: 18, l: 92, rec: true },
    m: { name: '墨', label: '墨黑', h: 230, s: 20, l: 14, rec: true },
  };

  // Pattern alleles: dom = dominance rank (higher wins in heterozygotes).
  const PATTERNS = {
    N: { name: '',     label: '素色',   dom: 0, type: 'none' },
    V: { name: '虎纹', label: '竖条',   dom: 5, type: 'vbars' },
    H: { name: '霓纹', label: '横纹',   dom: 4, type: 'hstripe' },
    S: { name: '豹斑', label: '斑点',   dom: 4, type: 'spots' },
    X: { name: '网纹', label: '网鳞',   dom: 3, type: 'reticulate' },
    R: { name: '云石', label: '大理石', dom: 3, type: 'marble' },
    G: { name: '霞染', label: '渐变',   dom: 2, type: 'gradient' },
    C: { name: '三色', label: '花斑',   dom: 1, type: 'calico', codom: true }, // C/x shows faint patches, C/C full calico
  };
  // Heterozygous combos that create a distinct look.
  const PATTERN_COMBOS = {
    'HV': { type: 'reticulate', name: '格纹', label: '网格' },
    'GS': { type: 'spots', name: '星霞', label: '渐变斑点', overlay: 'gradient' },
    'CR': { type: 'marble', name: '锦云', label: '彩色云石', overlay: 'calico' },
  };

  const SCALES = { f: { label: '细', v: 0.6 }, m: { label: '中', v: 1.0 }, c: { label: '粗', v: 1.6 } };

  // Body shape: depth / length multipliers and the renderer profile.
  const BODIES = {
    s: { label: '修长', depth: 0.8,  length: 1.08, profile: 'slender' },
    n: { label: '标准', depth: 1.0,  length: 1.0,  profile: 'standard' },
    d: { label: '高身', depth: 1.18, length: 0.97, profile: 'deep' },
    r: { label: '圆胖', depth: 1.28, length: 0.9,  profile: 'round' },
  };

  const FINS = {
    n: { name: '',     label: '标准',  dom: 3, tail: null,    finLen: 1.0 },
    l: { name: '长鳍', label: '长鳍',  dom: 4, tail: 'lyre',  finLen: 1.45 },
    f: { name: '扇尾', label: '扇尾',  dom: 4, tail: 'fan',   finLen: 1.2 },
    x: { name: '叉尾', label: '叉尾',  dom: 5, tail: 'fork',  finLen: 1.0 },
    v: { name: '飘纱', label: '飘纱',  dom: 1, tail: 'veil',  finLen: 1.7, rec: true }, // only v/v
  };
  const FIN_COMBOS = { 'fl': { name: '燕尾', label: '长扇尾', tail: 'veil', finLen: 1.5 } };

  const SIZES = { s: { label: '迷你', rec: true }, N: { label: '标准' }, G: { label: '巨型' } };

  const SPECIALS = {
    '0': { label: '无',     name: '' },
    F:   { label: '荧光',   name: '荧光', rec: true },
    A:   { label: '白化',   name: '白化', rec: true },
    M:   { label: '金属',   name: '金属' },           // dominant: M/0 half sheen, M/M full
    H:   { label: '幽灵',   name: '幽灵', rec: true },
    D:   { label: '龙鳞',   name: '龙鳞', rec: true, legendary: true },
  };

  const LOCI = {
    BC: { label: '主色', alleles: COLORS },
    SC: { label: '副色', alleles: COLORS },
    PT: { label: '花纹', alleles: PATTERNS },
    PS: { label: '纹路', alleles: SCALES },
    BS: { label: '体型', alleles: BODIES },
    FN: { label: '鳍型', alleles: FINS },
    SZ: { label: '体格', alleles: SIZES },
    SP: { label: '特殊', alleles: SPECIALS },
  };
  const LOCUS_KEYS = Object.keys(LOCI);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];
  function rng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function gauss(rnd) { return (rnd() + rnd() + rnd() - 1.5) / 1.5; } // ~N(0, 0.33), bounded
  function hashGenome(g) {
    let h = 2166136261;
    const s = LOCUS_KEYS.map(k => g[k].join('')).join('|') + '|' + Object.values(g.q || {}).map(v => v.toFixed(3)).join(',');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // Circular hue mean so red+blue → purple, not green.
  function mixHue(h1, h2, t = 0.5) { const d = ((h2 - h1 + 540) % 360) - 180; return (h1 + d * t + 360) % 360; }
  const homo = (pair, a) => pair[0] === a && pair[1] === a;
  const has = (pair, a) => pair[0] === a || pair[1] === a;

  // ── Expression (dominance resolved) ───────────────────────────────────────
  function expressColor(pair) {
    const [a, b] = pair, A = COLORS[a], B = COLORS[b];
    if (a === b) return { ...A, key: a + a };
    // Recessive white/black only show when homozygous; in a heterozygote they lighten/darken the partner.
    if (A.rec && !B.rec) return { ...B, l: clamp(B.l + (a === 'w' ? 12 : -12), 8, 90), s: clamp(B.s - 12, 0, 100), name: B.name, label: B.label, key: a + b };
    if (B.rec && !A.rec) return { ...A, l: clamp(A.l + (b === 'w' ? 12 : -12), 8, 90), s: clamp(A.s - 12, 0, 100), name: A.name, label: A.label, key: a + b };
    if (A.rec && B.rec) return { h: 220, s: 6, l: 55, name: '灰', label: '灰', key: a + b };
    // Codominant blend.
    const h = mixHue(A.h, B.h), s = (A.s + B.s) / 2, l = (A.l + B.l) / 2;
    return { h, s, l, name: A.name + B.name, label: A.label + '×' + B.label, key: a + b };
  }

  function expressPattern(pt, ps) {
    const [a, b] = pt, A = PATTERNS[a], B = PATTERNS[b];
    const scale = (SCALES[ps[0]].v + SCALES[ps[1]].v) / 2;
    if (a === b) return { type: A.type, name: A.name, label: A.label, intensity: a === 'N' ? 0 : 1, scale };
    const combo = PATTERN_COMBOS[[a, b].sort().join('')];
    if (combo) return { type: combo.type, name: combo.name, label: combo.label, overlay: combo.overlay, intensity: 0.9, scale };
    if (A.codom || B.codom) { // calico heterozygote: faint patches
      const other = A.codom ? B : A;
      if (other.type === 'none') return { type: 'calico', name: '淡斑', label: '淡花斑', intensity: 0.45, scale };
    }
    const W = A.dom >= B.dom ? A : B;
    return { type: W.type, name: W.name, label: W.label, intensity: 0.75, scale };
  }

  function expressFin(pair) {
    const [a, b] = pair;
    if (a === b) return { ...FINS[a], key: a };
    const combo = FIN_COMBOS[[a, b].sort().join('')];
    if (combo) return { ...combo, key: a + b };
    const A = FINS[a], B = FINS[b];
    if (A.rec) return { ...B, key: a + b };
    if (B.rec) return { ...A, key: a + b };
    return { ...(A.dom >= B.dom ? A : B), key: a + b };
  }

  function expressSize(pair) {
    const g = pair.filter(x => x === 'G').length;
    if (homo(pair, 's')) return { label: '迷你', mul: 0.7, name: '迷你' };
    if (g === 2) return { label: '巨型', mul: 1.4, name: '巨型' };
    if (g === 1) return { label: '大型', mul: 1.15, name: '' };
    return { label: '标准', mul: 1.0, name: '' };
  }

  function expressSpecial(pair) {
    const out = { albino: false, glow: false, metallic: 0, ghost: false, dragon: false, names: [] };
    if (homo(pair, 'A')) { out.albino = true; out.names.push('白化'); }
    if (homo(pair, 'F')) { out.glow = true; out.names.push('荧光'); }
    if (homo(pair, 'H')) { out.ghost = true; out.names.push('幽灵'); }
    if (homo(pair, 'D')) { out.dragon = true; out.metallic = 1; out.names.push('龙鳞'); }
    if (has(pair, 'M')) { out.metallic = Math.max(out.metallic, homo(pair, 'M') ? 1 : 0.5); out.names.push('金属'); }
    // Carriers (hidden recessives) — shown as "?" in UI until expressed.
    out.carries = pair.filter(x => SPECIALS[x].rec && !homo(pair, x));
    return out;
  }

  function express(g) {
    const body = { depth: (BODIES[g.BS[0]].depth + BODIES[g.BS[1]].depth) / 2, length: (BODIES[g.BS[0]].length + BODIES[g.BS[1]].length) / 2 };
    const bp = g.BS[0] === g.BS[1] ? BODIES[g.BS[0]].profile : { a: BODIES[g.BS[0]].profile, b: BODIES[g.BS[1]].profile, t: 0.5 };
    return {
      base: expressColor(g.BC),
      second: expressColor(g.SC),
      pattern: expressPattern(g.PT, g.PS),
      body: { ...body, profile: bp, label: g.BS[0] === g.BS[1] ? BODIES[g.BS[0]].label : BODIES[g.BS[0]].label + '/' + BODIES[g.BS[1]].label },
      fin: expressFin(g.FN),
      size: expressSize(g.SZ),
      special: expressSpecial(g.SP),
    };
  }

  // ── Phenotype for the renderer ─────────────────────────────────────────────
  // `tpl` is the species' Fish 2.0 template (base/second colours, body, tail, length, depth…).
  // Genes steer colours toward the allele colours but keep the species recognisable.
  // tpl.relative = { BC, SC, BS, FN } — the species' wild-type alleles. When given, genes act as a
  // DIFFERENCE from wild type: a fish homozygous for its wild-type alleles looks exactly like the species
  // template (dark anglerfish stay dark, silver pomfret stay silver), while other alleles shift hue,
  // saturation and lightness by (expressed − wild) × geneWeight. Without it, colours blend toward the allele.
  function phenotype(g, tpl = {}) {
    const e = express(g), q = g.q || {}, rel = tpl.relative || null;
    const geneW = tpl.geneWeight ?? 0.6; // how strongly genes override species colouring
    const blend = (spc, gc) => spc ? { h: mixHue(spc.h, gc.h, geneW), s: spc.s + (gc.s - spc.s) * geneW, l: spc.l + (gc.l - spc.l) * geneW } : { h: gc.h, s: gc.s, l: gc.l };
    const shift = (spc, gc, wildAllele, w) => {
      const wc = COLORS[wildAllele] || gc, dh = ((gc.h - wc.h + 540) % 360) - 180;
      // hue only matters once the colour is saturated enough to show it
      const hk = Math.min(1, Math.min(gc.s, Math.max(spc.s, 25)) / 30);
      return { h: (spc.h + dh * w * hk + 360) % 360, s: clamp(spc.s + (gc.s - wc.s) * w * 0.75, 0, 100), l: clamp(spc.l + (gc.l - wc.l) * w * 0.7, 6, 94) };
    };
    let base = rel && tpl.base ? shift(tpl.base, e.base, rel.BC, geneW) : blend(tpl.base, e.base);
    let second = rel && tpl.second ? shift(tpl.second, e.second, rel.SC || rel.BC, geneW * 0.8) : blend(tpl.second, e.second);
    // Polygenic fine-tuning: every fish is slightly unique (siblings differ visibly).
    base = { h: (base.h + (q.hue || 0) * 14 + 360) % 360, s: clamp(base.s + (q.sat || 0) * 12, 0, 100), l: clamp(base.l + (q.lum || 0) * 8, 6, 94) };
    second = { h: (second.h + (q.hue || 0) * 8 + 360) % 360, s: clamp(second.s + (q.sat || 0) * 8, 0, 100), l: second.l };
    if (homo(g.BC, 'm')) base = { h: base.h, s: 18, l: 13 }; // melanistic
    const pattern = e.pattern.type === 'none' && tpl.pattern
      ? { ...tpl.pattern, seed: hashGenome(g) % 100000 }                         // species default marking
      : { type: e.pattern.type, scale: e.pattern.scale * (tpl.patternScale || 1), intensity: e.pattern.intensity, overlay: e.pattern.overlay, seed: (hashGenome(g) + Math.round((q.phase || 0) * 1000)) % 100000 };
    const wb = rel && BODIES[rel.BS] ? BODIES[rel.BS] : { depth: 1, length: 1 };
    const wf = rel && FINS[rel.FN] ? FINS[rel.FN] : { finLen: 1 };
    const lock = !!tpl.lockBody;
    return {
      base, second,
      length: (tpl.length || 100) * (lock ? 1 : e.body.length / wb.length),
      depth: (tpl.depth || 0.42) * (lock ? 1 : e.body.depth / wb.depth),
      body: lock ? tpl.body : e.body.profile,
      tail: e.fin.tail || tpl.tail || 'fork',
      finLen: (tpl.finLen || 1) * (lock ? 1 : e.fin.finLen / wf.finLen),
      dorsal: tpl.dorsal ?? 1, anal: tpl.anal ?? 1,
      sizeMul: e.size.mul,
      pattern,
      special: { albino: e.special.albino, glow: e.special.glow, metallic: e.special.metallic > 0, ghost: e.special.ghost, dragon: e.special.dragon },
      eye: tpl.eye,
      swim: tpl.swim ?? 1,
    };
  }

  // ── Wild genomes (catching) ────────────────────────────────────────────────
  // Zone allele frequencies (DESIGN.md §4.3). Strings are weighted pools.
  const ZONE_POOLS = {
    river:     { BC: 'rroooyyggk', PT: 'NNNNVVVSGN', FN: 'nnnnnnlfxn', BS: 'nnnnrsnnnd', SP: '000000000A', SZ: 'NNNNNNNNNs' },
    beach:     { BC: 'bbbooykkwt', PT: 'NNVVHHHSNN', FN: 'nnnnlnnxxn', BS: 'nnnsnndnnn', SP: '00000000MA', SZ: 'NNNNNNNNNG' },
    mangrove:  { BC: 'rrppoggyyk', PT: 'NSSCCRVNNN', FN: 'nnffvnnnfl', BS: 'nnddnnrnnn', SP: '0000000A0H', SZ: 'NNNNNNNNss' },
    ocean:     { BC: 'bbbbkkkttw', PT: 'NNHHHXXNNN', FN: 'xxxxnnnnnl', BS: 'ssssnnnnnn', SP: '0000000MMM', SZ: 'NNNNNNNGGG' },
    tropical:  { BC: 'rroyybpptg', PT: 'VHSCRGGGXN', FN: 'llffnnnnxv', BS: 'nndddnnnrn', SP: '000000FFMA', SZ: 'NNNNNNNNNs' },
    polar:     { BC: 'wwwbbkkkbb', PT: 'NNNNNNHXNN', FN: 'nnnnnnnnnx', BS: 'nnnnnrrrnn', SP: '00000AAAH0', SZ: 'ssNNNNNNNG' },
    deep:      { BC: 'mmmkkbbttp', PT: 'NNNNXXRNNN', FN: 'xxxnnnnnnv', BS: 'nnnnnddrrn', SP: '0FFFFHHDAM', SZ: 'NNNNNGGGss' },
  };
  const DEFAULT_POOL = { BC: 'rooyygbpkk', PT: 'NNNNNVHSGN', FN: 'nnnnnnlfxn', BS: 'nnnnnnsdrn', SP: '0000000000', SZ: 'NNNNNNNNNN' };
  const RARITY_BONUS = { common: 0, uncommon: 0.08, rare: 0.18, legendary: 0.35 };

  // speciesHint: { BC:'o', SC:'k', PT:'V', BS:'n', FN:'x' } — the species' "wild type" alleles,
  // which appear with high probability so a clownfish still looks like a clownfish.
  function wild({ zone, rarity = 'common', speciesHint = {}, seed } = {}) {
    const rnd = rng(seed ?? (Math.random() * 2 ** 32));
    const pool = ZONE_POOLS[zone] || DEFAULT_POOL, bonus = RARITY_BONUS[rarity] || 0;
    const draw = (locus, hintP = 0.6) => {
      const hint = speciesHint[locus];
      return [0, 1].map(() => (hint && rnd() < hintP) ? hint : pick((pool[locus] || DEFAULT_POOL[locus] || 'n').split(''), rnd));
    };
    const g = {
      v: 2, gen: 1,
      BC: draw('BC', 0.7), SC: speciesHint.SC ? draw('SC', 0.75) : draw('BC', 0.3),
      PT: draw('PT', 0.6 - bonus), PS: [0, 1].map(() => pick(['f', 'm', 'm', 'c'], rnd)),
      BS: draw('BS', 0.75), FN: draw('FN', 0.6 - bonus),
      SZ: [0, 1].map(() => pick((pool.SZ || 'NNNNNNNNNN').split(''), rnd)),
      SP: [0, 1].map(() => rnd() < 0.25 + bonus ? pick((pool.SP || '0').split(''), rnd) : '0'),
      q: { hue: gauss(rnd), sat: gauss(rnd), lum: gauss(rnd), phase: rnd() },
    };
    sanitize(g);
    return g;
  }

  function sanitize(g) { // make sure every allele is valid (defensive for old/corrupt saves)
    const fallback = { BC: 'o', SC: 'k', PT: 'N', PS: 'm', BS: 'n', FN: 'n', SZ: 'N', SP: '0' };
    for (const k of LOCUS_KEYS) {
      if (!Array.isArray(g[k]) || g[k].length !== 2) g[k] = [fallback[k], fallback[k]];
      g[k] = g[k].map(a => LOCI[k].alleles[a] ? a : fallback[k]);
    }
    g.q = Object.assign({ hue: 0, sat: 0, lum: 0, phase: 0.5 }, g.q || {});
    g.v = 2; g.gen = g.gen || 1;
    return g;
  }

  // ── Inheritance ────────────────────────────────────────────────────────────
  const MUTATION_POOL = {
    BC: 'roygtbpkwm', SC: 'roygtbpkwm', PT: 'NVHSXRGC', PS: 'fmc', BS: 'sndr', FN: 'nlfxv', SZ: 'sNG', SP: '0FAMHD',
  };
  // opts: { mutationRate=0.02, seed, luckyGene=false }
  function breed(a, b, opts = {}) {
    const rnd = rng(opts.seed ?? (Math.random() * 2 ** 32));
    const rate = (opts.mutationRate ?? 0.02) * (opts.luckyGene ? 2 : 1);
    const child = { v: 2, gen: Math.max(a.gen || 1, b.gen || 1) + 1, mutations: [] };
    for (const k of LOCUS_KEYS) {
      child[k] = [a[k][rnd() < 0.5 ? 0 : 1], b[k][rnd() < 0.5 ? 0 : 1]];
      for (let i = 0; i < 2; i++) {
        if (rnd() < rate) {
          let pool = MUTATION_POOL[k].split('');
          if (k === 'SP') pool = rnd() < 0.85 ? pool.filter(x => x !== 'D') : pool; // dragon is extra rare
          const m = pick(pool, rnd);
          if (m !== child[k][i]) { child.mutations.push({ locus: k, from: child[k][i], to: m }); child[k][i] = m; }
        }
      }
    }
    const qa = a.q || {}, qb = b.q || {};
    child.q = {};
    for (const key of ['hue', 'sat', 'lum', 'phase']) {
      const mid = ((qa[key] ?? 0) + (qb[key] ?? 0)) / 2;
      child.q[key] = key === 'phase' ? rnd() : clamp(mid + gauss(rnd) * 0.35, -1.5, 1.5);
    }
    return child;
  }

  // ── Breeding preview (Punnett odds per trait) ──────────────────────────────
  function odds(a, b) {
    const table = {};
    const combos = (k) => { const out = []; for (const x of a[k]) for (const y of b[k]) out.push([x, y]); return out; };
    const tally = (key, items) => {
      const m = new Map(); items.forEach(it => m.set(it, (m.get(it) || 0) + 1));
      table[key] = [...m.entries()].map(([label, n]) => ({ label, pct: Math.round(n / items.length * 100) })).sort((p, q) => q.pct - p.pct);
    };
    tally('主色', combos('BC').map(p => expressColor(p).label));
    tally('花纹', combos('PT').map(p => expressPattern(p, ['m', 'm']).label));
    tally('体型', combos('BS').map(p => p[0] === p[1] ? BODIES[p[0]].label : BODIES[p[0]].label + '/' + BODIES[p[1]].label));
    tally('鳍型', combos('FN').map(p => expressFin(p).label));
    tally('体格', combos('SZ').map(p => expressSize(p).label));
    tally('特殊', combos('SP').map(p => { const s = expressSpecial(p); return s.names.length ? s.names.join('·') : '无'; }));
    return table;
  }

  // ── Naming & value ─────────────────────────────────────────────────────────
  // wild (optional) = the species' wild-type alleles { BC, FN }: traits every wild fish of the species
  // already has (its usual colour, a tuna's forked tail) are left out, so names highlight what is special.
  function strainName(g, speciesName = '鱼', wild = null) {
    const e = express(g), parts = [];
    if (e.special.names.length) parts.push(e.special.names[0]);
    const wildColour = wild && wild.BC && homo(g.BC, wild.BC);
    if (!e.special.albino && !wildColour) parts.push(e.base.name.length > 1 ? e.base.name.slice(0, 2) : e.base.name);
    if (e.pattern.name) parts.push(e.pattern.name);
    if (e.fin.name && !(wild && wild.FN && FINS[wild.FN] && e.fin.tail === FINS[wild.FN].tail)) parts.push(e.fin.name);
    if (e.size.name) parts.push(e.size.name);
    return parts.filter(Boolean).join('·') + (parts.length ? ' ' : '') + speciesName;
  }

  const TRAIT_VALUE = {
    special: { albino: 2.0, glow: 2.6, ghost: 3.2, dragon: 6.0, metallicHalf: 1.25, metallicFull: 1.6 },
    pattern: { calico: 1.5, marble: 1.4, reticulate: 1.3, gradient: 1.15, spots: 1.1, vbars: 1.05, hstripe: 1.05, none: 1.0 },
    fin: { veil: 1.5, lyre: 1.25, fan: 1.15, fork: 1.0 },
    size: { 0.7: 1.4, 1.4: 1.35, 1.15: 1.1, 1: 1.0 },
  };
  // Multiplier on top of the species base price. Rewards rare recessives and purebred lines.
  function valueMultiplier(g) {
    const e = express(g), T = TRAIT_VALUE;
    let m = 1;
    if (e.special.albino) m *= T.special.albino;
    if (e.special.glow) m *= T.special.glow;
    if (e.special.ghost) m *= T.special.ghost;
    if (e.special.dragon) m *= T.special.dragon;
    else if (e.special.metallic) m *= e.special.metallic >= 1 ? T.special.metallicFull : T.special.metallicHalf;
    m *= (T.pattern[e.pattern.type] || 1) * (e.pattern.intensity >= 1 ? 1.1 : 1);
    m *= T.fin[e.fin.tail] || 1;
    m *= T.size[e.size.mul] || 1;
    const homozygous = LOCUS_KEYS.filter(k => g[k][0] === g[k][1]).length;
    if (homozygous >= 6) m *= 1 + (homozygous - 5) * 0.1; // purebred line bonus
    return Math.round(m * 100) / 100;
  }

  // ── Migration from v1 genes {color,pattern,fin,glow} (+ legacy colorVariant) ──
  function fromV1(old, colorVariant, speciesHint = {}, seed) {
    const g = wild({ speciesHint, seed });
    if (!old) return g;
    const C = { r: 'r', o: 'o', y: 'y', g: 'g', b: 'b', p: 'p', s: 'k', w: 'w' };
    const P = { N: 'N', K: 'V', T: 'S', I: 'G', G: 'G', M: 'N' };
    const F = { n: 'n', l: 'l', f: 'f', s: 'n', x: 'x' };
    if (old.color) g.BC = old.color.map(a => C[a] || 'o');
    if (old.pattern) {
      g.PT = old.pattern.map(a => P[a] || 'N');
      if (old.pattern.includes('I')) g.SP = ['M', g.SP[1]];                       // iridescent → metallic sheen
      if (old.pattern[0] === 'M' && old.pattern[1] === 'M') g.BC = ['m', 'm'];   // melanistic
    }
    if (old.fin) g.FN = old.fin.map(a => F[a] || 'n');
    if (old.glow) g.SP = old.glow.map((a, i) => a === 'G' ? 'F' : g.SP[i]);
    if (colorVariant === 'albino') { g.SP = ['A', 'A']; }
    if (colorVariant === 'skeleton') { g.SP = ['H', 'H']; }
    if (colorVariant === 'sparkle') { g.SP = ['F', 'F']; }
    return sanitize(g);
  }

  // Short gene code for UI chips, e.g. "BC o/b · PT V/N …"
  function code(g) { return LOCUS_KEYS.map(k => `${k} ${g[k][0]}/${g[k][1]}`).join(' · '); }

  // Compact string form for ancestor snapshots in saves: 16 allele chars ~ q×100 ~ gen
  //   e.g. "obkkVNmcndlvNN0A~12,-30,5,70~3"  (≈30 bytes instead of ≈250 for the object)
  function pack(g) {
    if (!g) return '';
    const q = g.q || {};
    return LOCUS_KEYS.map(k => g[k][0] + g[k][1]).join('') + '~' +
      ['hue', 'sat', 'lum', 'phase'].map(k => Math.round((q[k] || 0) * 100)).join(',') + '~' + (g.gen || 1);
  }
  function unpack(s) {
    if (s && typeof s === 'object') return sanitize(JSON.parse(JSON.stringify(s)));
    const [al = '', qs = '', gen = '1'] = String(s || '').split('~');
    const g = { v: 2 };
    LOCUS_KEYS.forEach((k, i) => { g[k] = [al[i * 2], al[i * 2 + 1]]; });
    const qv = qs.split(',').map(Number);
    g.q = { hue: (qv[0] || 0) / 100, sat: (qv[1] || 0) / 100, lum: (qv[2] || 0) / 100, phase: (qv[3] ?? 50) / 100 };
    g.gen = parseInt(gen, 10) || 1;
    return sanitize(g);
  }

  const api = { LOCI, LOCUS_KEYS, COLORS, PATTERNS, FINS, BODIES, SIZES, SPECIALS, ZONE_POOLS,
    express, phenotype, wild, breed, odds, strainName, valueMultiplier, fromV1, sanitize, hashGenome, code, rng, pack, unpack };
  return api;
})();

if (typeof module !== 'undefined') module.exports = Genetics2;
