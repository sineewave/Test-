'use strict';
// AquaWorld — Fish 2.0 species templates + genes → phenotype adapter
//
// SPECIES2[typeId] describes how each of the 30 FISH_TYPES looks under Fish 2.0 (see fish2.js normalize()).
// Units: fin heights `h` are × body depth; tail `len` × body length, `spread` × half-depth; eye `r` × body depth.
// Body length is derived from def.size.w (so on-screen size stays close to v1 and hit-testing still fits).
//
// fishToPhenotype(fish) is the ONLY place that reads genes / colorVariant. Phase 3 (Genes 2.0) replaces it.

const SPECIES2 = (() => {
  // dorsal / anal / generic fin helpers: (s0, s1, h, peak, end, sweepFront, sweepBack, extra)
  const D = (s0, s1, h, peak = 0.45, end = 0.25, a = 0.45, b = 0.7, x = {}) => Object.assign({ side: -1, s0, s1, h, peak, end, sw: [a, b] }, x);
  const A = (s0, s1, h, peak = 0.45, end = 0.2, a = 0.5, b = 0.7, x = {}) => Object.assign({ side: 1, s0, s1, h, peak, end, sw: [a, b] }, x);
  const PELVIC = (s, h, x = {}) => A(s, s + 0.04, h, 0.35, 0.45, 0.65, 0.8, x);
  const finlets = (from, to, n, col) => {
    const out = [];
    for (let i = 0; i < n; i++) { const s = from + (to - from) * i / (n - 1); out.push(D(s, s + 0.022, 0.13, 0.4, 0, 0.6, 0.7, { color: col, grow: false, alpha: 0.95 }), A(s, s + 0.022, 0.13, 0.4, 0, 0.6, 0.7, { color: col, grow: false, alpha: 0.95 })); }
    return out;
  };
  return {
    // ── common ──
    1: { // 金鱼 — fancy twin-tail goldfish
      body: { a: 'round', b: 'deep', t: 0.3 }, depth: 0.64, base: '#f3852a', second: '#fff1dc', belly: '#ffd7a0', fin: '#ff9a4a', finAlpha: 0.58,
      tail: { type: 'veil', len: 0.6, spread: 1.05, double: true }, fins: [D(0.24, 0.6, 0.62, 0.35, 0.4, 0.5, 0.85), A(0.6, 0.78, 0.4, 0.5, 0.45, 0.5, 0.8), PELVIC(0.36, 0.42)],
      eye: { color: '#e9b04c', r: 0.1 }, mouth: { type: 'lips' }, swim: { freq: 4.2, amp: 0.05 }, pec: { len: 0.42 }, scales: 0.08, metallic: 0.15,
    },
    15: { // 草金鱼 — comet
      body: 'slender', depth: 0.38, base: '#ee8a2a', belly: '#ffe0a8', second: '#ffd890', fin: '#f9a04a', finAlpha: 0.6,
      tail: { type: 'fork', len: 0.5, spread: 1.45, flex: 1.5 }, fins: [D(0.32, 0.62, 0.48, 0.35, 0.3), A(0.64, 0.8, 0.36), PELVIC(0.38, 0.32)],
      eye: { color: '#e0b050', r: 0.1 }, scales: 0.09, metallic: 0.15, swim: { freq: 5.5 },
    },
    2: { // 小丑鱼 — orange, three white bars with black edging, black-rimmed fins
      body: { a: 'standard', b: 'round', t: 0.4 }, depth: 0.5, base: '#f2661c', second: '#fbfbf8', belly: '#ff9550', fin: '#f37220', finEdge: '#141414', finAlpha: 0.92,
      pattern: { type: 'bands', bands: [[0.17, 0.085, 0.022], [0.49, 0.115, 0.05], [0.91, 0.06, 0]], edge: '#141414', edgeW: 0.026, jitter: 0.5 },
      tail: { type: 'round', len: 0.27, spread: 1.15 }, fins: [D(0.26, 0.5, 0.32, 0.5, 0.75, 0.35, 0.4), D(0.5, 0.79, 0.5, 0.35, 0.3, 0.45, 0.6), A(0.6, 0.8, 0.44, 0.4, 0.3), PELVIC(0.33, 0.36, { color: '#f37220' })],
      eye: { color: '#d87a30', r: 0.11 }, pec: { len: 0.34, color: '#f68a3a' }, scales: 0.05, swim: { freq: 7, amp: 0.06 },
    },
    3: { // 鲳鱼 — silver pomfret, deep diamond, deeply forked
      body: 'diamond', depth: 0.78, base: '#a9bccf', second: '#7d93ab', belly: '#eef3f8', fin: '#a6bccf', finAlpha: 0.55, metallic: 0.55, counter: 1.2,
      tail: { type: 'fork', len: 0.42, spread: 1.0 }, fins: [D(0.32, 0.82, 0.48, 0.1, 0.12, 0.75, 0.95), A(0.4, 0.84, 0.48, 0.1, 0.12, 0.75, 0.95)],
      pec: { len: 0.42, w: 0.3 }, mouth: { size: 0.6 }, eye: { color: '#dfe4ea', r: 0.07 }, scales: 0.04, swim: { freq: 5 },
    },
    13: { // 孔雀鱼 — guppy: small grey body, huge spotted delta tail
      body: 'slender', depth: 0.34, base: '#9fb5b2', second: '#ff6fa8', belly: '#e9efe8', fin: '#ffb24e', finAlpha: 0.72,
      pattern: { type: 'spots', count: 7, scale: 1.4, color: '#ff8a3a' },
      tail: { type: 'delta', len: 0.78, spread: 1.3, flex: 1.6, spots: 14, spotColor: '#2c2470' }, tailColor: '#ff6fae',
      fins: [D(0.46, 0.66, 0.62, 0.3, 0.6, 0.7, 0.95, { color: '#ffa04e' }), A(0.62, 0.72, 0.26)],
      eye: { color: '#c8d4d0', r: 0.12 }, scales: 0.06, swim: { freq: 7.5, amp: 0.06 },
    },
    14: { // 鲤鱼 — common carp: bronze, net scales, barbels
      body: 'arched', depth: 0.36, base: '#9d7744', second: '#4c3820', belly: '#ecd8a6', fin: '#a8703c', finAlpha: 0.62, metallic: 0.25,
      pattern: { type: 'reticulate', scale: 1, intensity: 0.7, shine: '#f0d080' }, scales: 0,
      tail: { type: 'fork', len: 0.34, spread: 1.25 }, fins: [D(0.3, 0.68, 0.34, 0.18, 0.35, 0.5, 0.6), A(0.67, 0.8, 0.34), PELVIC(0.42, 0.28)],
      barbels: 2, barbelLen: 0.08, eye: { color: '#d8b040' }, swim: { freq: 4.5 },
    },
    25: { // 鳕鱼 — cod: speckled olive, pale lateral line, three dorsals, chin barbel
      body: 'standard', depth: 0.3, base: '#8b7b52', second: '#55452a', belly: '#f1e9d6', fin: '#8a7a52', finAlpha: 0.82, lateral: 0.6,
      pattern: { type: 'spots', count: 80, scale: 0.55, intensity: 0.85 },
      tail: { type: 'square', len: 0.24, spread: 1.35 }, fins: [D(0.27, 0.4, 0.4, 0.4, 0.2, 0.3, 0.45), D(0.44, 0.62, 0.36), D(0.66, 0.83, 0.32), A(0.45, 0.63, 0.28), A(0.67, 0.83, 0.28)],
      barbels: 1, barbelLen: 0.06, mouth: { size: 1.3 }, eye: { color: '#c8b878' }, swim: { freq: 4.5 },
    },
    // ── uncommon ──
    4: { // 蓝唐鱼 — blue tang: royal blue, black "palette", yellow tail
      body: { a: 'deep', b: 'standard', t: 0.4 }, depth: 0.6, base: '#2c6cd4', second: '#0e1630', belly: '#5d98ea', fin: '#2a5fc4', finEdge: '#0b1430', finAlpha: 0.9,
      marks: [{ type: 'tang' }], tailColor: '#ffd23a',
      tail: { type: 'emarg', len: 0.3, spread: 1.25 }, fins: [D(0.16, 0.9, 0.26, 0.25, 0.65, 0.6, 0.7), A(0.42, 0.9, 0.24, 0.25, 0.65, 0.6, 0.7)],
      pec: { color: '#ffcf3a', len: 0.34 }, mouth: { size: 0.6 }, eye: { color: '#20283a', r: 0.1 }, scales: 0.03, swim: { freq: 5.5 },
    },
    5: { // 神仙鱼 — angelfish: tall disc, swept dorsal/anal, pelvic threads, dark bars
      body: 'disc', depth: 0.8, base: '#d8e2ea', second: '#28313e', belly: '#f2f5f8', fin: '#dde8f0', finAlpha: 0.68,
      pattern: { type: 'bands', bands: [[0.11, 0.06, 0], [0.42, 0.1, 0.01], [0.74, 0.06, 0]], intensity: 0.85 },
      tail: { type: 'lyre', len: 0.28, spread: 1.1 },
      fins: [D(0.22, 0.6, 1.35, 0.22, 0.5, 0.9, 1.15), A(0.3, 0.66, 1.25, 0.22, 0.5, 0.9, 1.1), A(0.3, 0.325, 1.45, 0.3, 0.55, 0.45, 0.55, { grow: true })],
      eye: { color: '#c33a2e', r: 0.1 }, mouth: { size: 0.6 }, scales: 0.05, metallic: 0.2, swim: { freq: 3.8, amp: 0.04 },
    },
    6: { // 蝴蝶鱼 — butterflyfish: yellow, black eye-bar, false eyespot, pointed snout
      body: 'pointy', depth: 0.78, base: '#f7d23a', second: '#151515', belly: '#fff3bc', fin: '#f4cc30', finEdge: '#1a1a1a', finAlpha: 0.88,
      marks: [{ type: 'eyebar', s: 0.15, w: 0.1, edge: '#ffffff' }, { type: 'ocellus', s: 0.72, v: -0.5, r: 0.15 }],
      tail: { type: 'round', len: 0.24, spread: 1.2 }, tailColor: '#f5da5a',
      fins: [D(0.24, 0.88, 0.3, 0.4, 0.6, 0.6, 0.8), A(0.46, 0.88, 0.3, 0.4, 0.6, 0.6, 0.8)],
      eye: { color: '#3a3a3a', r: 0.085, s: 0.15, y: 0.15 }, mouth: { size: 0.5 }, scales: 0.05, swim: { freq: 5 },
    },
    7: { // 锦鲤 — koi: white base with red + black calico patches, barbels
      body: { a: 'arched', b: 'slender', t: 0.3 }, depth: 0.34, base: '#f7f3ea', second: '#e2471c', belly: '#fffaf2', fin: '#fbf6ee', finAlpha: 0.78, metallic: 0.1,
      pattern: { type: 'calico', count: 7, scale: 1.05, third: '#161616' },
      tail: { type: 'fork', len: 0.34, spread: 1.2, flex: 1.2 }, fins: [D(0.3, 0.66, 0.36, 0.22, 0.35, 0.5, 0.6), A(0.68, 0.8, 0.3), PELVIC(0.42, 0.3)],
      pec: { len: 0.42, w: 0.5 }, barbels: 2, barbelLen: 0.07, eye: { color: '#3a3020' }, scales: 0.1, swim: { freq: 4.2 },
    },
    16: { // 虎皮鱼 — tiger barb: gold diamond, four black bars, red-tipped fins
      body: 'diamond', depth: 0.62, base: '#f0b648', second: '#121212', belly: '#fff0c2', fin: '#f2c878', finEdge: '#e33b22', finAlpha: 0.6,
      pattern: { type: 'bands', bands: [[0.1, 0.05, 0], [0.36, 0.085, 0], [0.62, 0.085, 0], [0.89, 0.05, 0]] },
      marks: [{ type: 'head', color: '#e8502a', to: 0.06, alpha: 0.7 }],
      tail: { type: 'fork', len: 0.3, spread: 1.15 }, tailColor: '#f6dcb0',
      fins: [D(0.38, 0.6, 0.52, 0.4, 0.3, 0.4, 0.6, { color: '#151515', alpha: 0.95 }), A(0.6, 0.76, 0.38, 0.4, 0.3, 0.5, 0.7, { color: '#151515', alpha: 0.9 }), PELVIC(0.38, 0.3, { color: '#e33b22', alpha: 0.9 })],
      eye: { color: '#d8a040', r: 0.1 }, mouth: { size: 0.6 }, scales: 0.06, swim: { freq: 7, amp: 0.06 },
    },
    17: { // 血鹦鹉 — blood parrot: round, red-orange, tiny beak mouth, slight hump
      body: 'round', depth: 0.76, base: '#ec5a26', second: '#c23a12', belly: '#ffb07c', fin: '#f06a30', finAlpha: 0.72, hump: { s: 0.12, h: 0.16, w: 0.12 },
      tail: { type: 'round', len: 0.26, spread: 1.25 }, fins: [D(0.25, 0.8, 0.34, 0.3, 0.5, 0.5, 0.7), A(0.55, 0.82, 0.3, 0.35, 0.5), PELVIC(0.36, 0.3)],
      mouth: { type: 'beak', size: 1.2 }, eye: { color: '#f0c040', r: 0.1 }, scales: 0.06, swim: { freq: 4 },
    },
    23: { // 海参 — sea cucumber: soft blob with papillae and feeding tentacles
      plan: 'slug', body: 'slug', depth: 0.36, base: '#6e4424', second: '#d09a60', belly: '#8a5e3c',
      pattern: { type: 'spots', count: 45, scale: 0.5, color: '#3c2210', intensity: 0.7 },
      tail: { type: 'none' }, fins: [], pec: null, eye: { count: 0 }, mouth: { type: 'none' },
      swim: { freq: 1.6, amp: 0.015, k: 0.7, env0: 1, envP: 1 }, scales: 0, lateral: 0, gill: 0,
    },
    26: { // 比目鱼 — flounder: flat oval, fringe fins, both eyes up top, sandy mottling
      body: 'flat', depth: 0.56, base: '#9c8a60', second: '#5c4c30', belly: '#b9a984', fin: '#9a8860', finAlpha: 0.85,
      pattern: { type: 'mottle', count: 45, scale: 0.8, intensity: 0.75, light: '#d8c8a0' }, pattern2: { type: 'spots', count: 8, scale: 1.3, color: '#3a2c18' },
      tail: { type: 'round', len: 0.2, spread: 1.5 }, fins: [D(0.07, 0.93, 0.2, 0.3, 0.7, 0.5, 0.65), A(0.2, 0.93, 0.2, 0.3, 0.7, 0.5, 0.65)],
      eye: { count: 2, s: 0.09, ds: 0.06, y: 0.5, dy: 0.25, r: 0.07, color: '#c8b070' }, mouth: { size: 0.7, y: -0.05 }, pec: { len: 0.2 },
      scales: 0.04, swim: { freq: 3.5, amp: 0.03, k: 1.3 },
    },
    28: { // 弓箭鱼 — archerfish: pale gold, black saddles, upturned mouth, big eye
      body: { a: 'standard', b: 'arowana', t: 0.5 }, depth: 0.42, base: '#e0d9ac', second: '#1b1a12', belly: '#f6f3e0', fin: '#d8d0a0', finAlpha: 0.6, metallic: 0.25,
      pattern: { type: 'saddles', count: 5 },
      tail: { type: 'round', len: 0.26, spread: 1.2 },
      fins: [D(0.56, 0.78, 0.45, 0.4, 0.3, 0.5, 0.7, { color: '#2a2a1a', alpha: 0.9 }), A(0.5, 0.84, 0.45, 0.4, 0.4, 0.45, 0.6, { color: '#2a2a1a', alpha: 0.85, edgeColor: '#d8c060' })],
      mouth: { type: 'up', size: 1 }, eye: { color: '#e0d070', r: 0.13 }, swim: { freq: 5.5 },
    },
    29: { // 鲑鱼 — salmon: silver-pink, black spots on the back, adipose fin, hooked jaw
      body: { a: 'torpedo', b: 'slender', t: 0.5 }, depth: 0.3, base: '#c9705a', second: '#2a2222', belly: '#f4e2da', fin: '#8a4a3a', finAlpha: 0.75, metallic: 0.35,
      pattern: { type: 'spots', count: 34, scale: 0.55, region: 'top' },
      tail: { type: 'emarg', len: 0.32, spread: 1.35 },
      fins: [D(0.36, 0.52, 0.48, 0.3, 0.2, 0.5, 0.6), D(0.8, 0.86, 0.16, 0.5, 0.3, 0.6, 0.8, { col: 'body', grow: false }), A(0.66, 0.8, 0.32), PELVIC(0.5, 0.26)],
      mouth: { type: 'hook' }, eye: { color: '#c8c0a0' }, swim: { freq: 5.5, envP: 2.3 },
    },
    // ── rare ──
    8: { // 七彩神仙 — discus: round disc, red with teal marbling, fringe fins
      body: 'disc', depth: 0.95, base: '#d6402c', second: '#2aa3a2', belly: '#f07a50', fin: '#c84030', finEdge: '#4ac0c0', finAlpha: 0.85,
      pattern: { type: 'marble', scale: 0.6, intensity: 0.9 }, pattern2: { type: 'vbars', count: 9, width: 0.25, color: '#5a1a12', intensity: 0.22 },
      tail: { type: 'round', len: 0.2, spread: 1.3 }, fins: [D(0.2, 0.95, 0.2, 0.4, 0.7, 0.6, 0.8), A(0.38, 0.95, 0.2, 0.4, 0.7, 0.6, 0.8)],
      eye: { color: '#c8302a', r: 0.085 }, mouth: { size: 0.5 }, scales: 0, swim: { freq: 3.6, amp: 0.035 },
    },
    9: { // 斗鱼 — betta: slender body, huge veil tail, flowing dorsal/anal
      body: 'slender', depth: 0.32, base: '#6a35c8', second: '#d04a9a', belly: '#8d5edc', fin: '#8a3ae0', finEdge: '#ff7ac8', finAlpha: 0.78, metallic: 0.2,
      pattern: { type: 'gradient', intensity: 0.7 }, tailColor: '#7a32d0',
      tail: { type: 'veil', len: 0.9, spread: 1.7 },
      fins: [D(0.42, 0.8, 1.25, 0.4, 0.85, 0.7, 0.95), A(0.3, 0.86, 1.15, 0.6, 0.85, 0.6, 0.85), A(0.28, 0.3, 1.0, 0.3, 0.5, 0.35, 0.5, { color: '#d04a9a' })],
      mouth: { type: 'up', size: 0.5 }, eye: { color: '#2a1040', r: 0.1 }, swim: { freq: 3.5, amp: 0.04 },
    },
    10: { // 海鳗 — moray eel: long, continuous fins, open mouth, multi-wave swim
      plan: 'eel', body: 'eel', depth: 0.12, base: '#2e9a5e', second: '#155a36', belly: '#6cc08a', fin: '#2a8a52', finAlpha: 0.92,
      pattern: { type: 'mottle', count: 60, scale: 0.7, intensity: 0.6, light: '#8ae0a0' },
      tail: { type: 'pointed', len: 0.04, spread: 0.8 }, fins: [D(0.12, 1, 0.6, 0.12, 0.95, 0.35, 0.5), A(0.5, 1, 0.45, 0.12, 0.95, 0.35, 0.5)],
      pec: null, eye: { color: '#d8ff60', r: 0.18, s: 0.05, y: 0.45 }, mouth: { type: 'gape', y: 0.15 }, gill: 0, scales: 0, lateral: 0,
      swim: { freq: 4, amp: 0.075, k: 1.5, env0: 0.3, envP: 1 },
    },
    11: { // 鲨鱼 — shark: slender, sharp countershading, tall dorsal, heterocercal tail
      body: 'torpedo', depth: 0.24, base: '#56809f', second: '#3d6480', belly: '#eef3f6', counterSharp: true, finAlpha: 0.95, fin: '#56809f',
      marks: [{ type: 'gillslits' }],
      tail: { type: 'shark', len: 0.38, spread: 2.0 },
      fins: [D(0.36, 0.52, 0.95, 0.12, 0.08, 0.65, 0.85, { col: 'body' }), D(0.76, 0.82, 0.28, 0.3, 0.2, 0.7, 0.8, { col: 'body' }), A(0.74, 0.8, 0.22, 0.3, 0.2, 0.7, 0.8, { col: 'body' }), A(0.55, 0.62, 0.3, 0.3, 0.2, 0.8, 0.9, { col: 'body' })],
      pec: { s: 0.26, y: 0.6, len: 1.4, w: 0.32, droop: 0.75, col: 'body' }, mouth: { type: 'under' }, eye: { color: '#20303a', r: 0.07 },
      gill: 0, scales: 0, lateral: 0, swim: { freq: 3.8, amp: 0.06, envP: 2.2 },
    },
    18: { // 花罗汉 — flowerhorn: nuchal hump, red head, flowerline + pearl spots
      body: { a: 'deep', b: 'standard', t: 0.4 }, depth: 0.58, base: '#4a88c8', second: '#141820', belly: '#ff7a4a', fin: '#ff6b35', finAlpha: 0.75, metallic: 0.15,
      hump: { s: 0.11, h: 0.75, w: 0.13 }, pattern: { type: 'flowerline', count: 7 }, pattern2: { type: 'pearl', color: '#d8f0ff', count: 70, intensity: 0.85 },
      marks: [{ type: 'head', color: '#e5484d', to: 0.22, top: true }],
      tail: { type: 'round', len: 0.3, spread: 1.35 }, fins: [D(0.24, 0.82, 0.55, 0.6, 0.75, 0.6, 0.8), A(0.56, 0.86, 0.5, 0.5, 0.6, 0.6, 0.8), PELVIC(0.36, 0.34)],
      pec: { len: 0.35 }, mouth: { type: 'lips', size: 1.3, color: '#e5484d' }, eye: { color: '#e83030', r: 0.09 }, scales: 0.06, swim: { freq: 4.5 },
    },
    19: { // 红龙鱼 — red arowana: slender, metallic net scales, upturned mouth + chin barbels
      body: 'arowana', depth: 0.27, base: '#cc4430', second: '#7a1c10', belly: '#f2a070', fin: '#d04030', finAlpha: 0.82, metallic: 0.4,
      pattern: { type: 'reticulate', scale: 1.3, intensity: 0.85, shine: '#ffd27a' }, scales: 0,
      tail: { type: 'round', len: 0.32, spread: 1.5 }, fins: [D(0.66, 0.9, 0.6, 0.5, 0.7, 0.3, 0.5), A(0.52, 0.9, 0.6, 0.5, 0.8, 0.3, 0.5), PELVIC(0.4, 0.35)],
      pec: { len: 0.5 }, mouth: { type: 'up', size: 1.3 }, barbels: 2, barbelLen: 0.08, barbelAng: 0.35,
      eye: { color: '#ffd23a', r: 0.1 }, gill: 0.2, swim: { freq: 3.2, amp: 0.045 },
    },
    21: { // 金枪鱼 — tuna: torpedo, navy back, silver belly, yellow finlets, lunate tail
      body: 'torpedo', depth: 0.3, base: '#1e3b6c', second: '#f0c830', belly: '#dfe7ef', counterSharp: true, metallic: 0.45, fin: '#2a4a7a', finAlpha: 0.92,
      tail: { type: 'lunate', len: 0.34, spread: 2.2, flex: 0.6 },
      fins: [D(0.3, 0.45, 0.4, 0.15, 0.3, 0.5, 0.7), D(0.5, 0.58, 0.62, 0.2, 0.15, 0.75, 0.95, { color: '#c8a830' }), A(0.55, 0.63, 0.55, 0.2, 0.15, 0.75, 0.95, { color: '#c8c8d0' })].concat(finlets(0.66, 0.92, 7, '#f0c830')),
      pec: { len: 0.9, w: 0.28, droop: 0.6 }, eye: { color: '#c8d8e8', r: 0.085 }, scales: 0.03, lateral: 0.1,
      swim: { freq: 6, amp: 0.045, env0: 0.02, envP: 3 },
    },
    22: { // 蝠鲼 — manta (top-down, flapping wings, white shoulder patches)
      plan: 'ray', base: '#33506a', second: '#eef2f4', marks: [{ type: 'shoulder' }], eye: { color: '#9aa4ac' },
      tail: { len: 0.55 }, span: 1.15, lenScale: 0.86, swim: { freq: 2.2 },
    },
    24: { // 草海马 — weedy seahorse: upright, curled tail, leafy flaps, fluttering dorsal
      plan: 'seahorse', body: 'seahorse', depth: 0.16, base: '#5e8e2c', second: '#b4d86a', belly: '#a8cc6a', fin: '#9acc58', finAlpha: 0.7,
      pattern: { type: 'rings', count: 26, color: '#3a5a18', intensity: 0.7 },
      fins: [D(0.42, 0.52, 0.95, 0.5, 0.4, 0.25, 0.35, { flutter: 9 }),
        D(0.2, 0.225, 1.5, 0.5, 0, 0.35, 0.6, { color: '#86b844', grow: false }), D(0.34, 0.36, 1.1, 0.5, 0, 0.4, 0.6, { color: '#86b844', grow: false }),
        D(0.6, 0.62, 1.0, 0.5, 0, 0.5, 0.7, { color: '#86b844', grow: false }), A(0.68, 0.7, 0.9, 0.5, 0, 0.5, 0.7, { color: '#86b844', grow: false }), A(0.3, 0.32, 0.8, 0.5, 0, 0.4, 0.6, { color: '#86b844', grow: false })],
      pec: { s: 0.27, y: 0.1, len: 0.5, w: 0.5, droop: 0.1 }, tail: { type: 'none' },
      eye: { s: 0.2, y: 0.12, r: 0.2, color: '#e0d070' }, mouth: { type: 'tube' }, gill: 0, scales: 0, lateral: 0, swim: { freq: 2 },
    },
    27: { // 深海鮟鱇 — anglerfish: dark, huge fanged mouth, glowing lure
      body: 'angler', depth: 0.72, base: '#2a1420', second: '#4a2a38', belly: '#3a2030', fin: '#3a1e2c', finAlpha: 0.85, counter: 0.5,
      pattern: { type: 'mottle', count: 30, intensity: 0.5, light: '#5a3848' },
      tail: { type: 'round', len: 0.26, spread: 1.2 }, fins: [D(0.55, 0.78, 0.3, 0.5, 0.4, 0.5, 0.6), A(0.6, 0.8, 0.25)],
      pec: { len: 0.3 }, mouth: { type: 'fangs' }, lure: { hue: 150, len: 0.38 },
      eye: { color: '#40ff90', r: 0.05, s: 0.15, y: 0.55 }, gill: 0.26, scales: 0, lateral: 0, swim: { freq: 2.5, amp: 0.035 },
    },
    30: { // 旗鱼 — sailfish: huge spotted sail, bill, faint bars, lunate tail
      body: { a: 'torpedo', b: 'slender', t: 0.3 }, depth: 0.2, base: '#1c3c70', belly: '#dfe8f0', second: '#8ab8ea', counterSharp: true, metallic: 0.35, fin: '#2a5a9a', finAlpha: 0.9,
      pattern: { type: 'vbars', count: 12, width: 0.22, intensity: 0.45, taper: 0.25, jitter: 0.3 },
      tail: { type: 'lunate', len: 0.32, spread: 2.4, flex: 0.6 }, bill: 0.32,
      fins: [D(0.1, 0.66, 2.6, 0.3, 0.25, 0.18, 0.45, { color: '#2c66b8', alpha: 0.88, spots: 18, spotColor: '#0d2a5a', edgeColor: '#173a70' }),
        D(0.8, 0.84, 0.3, 0.3, 0.2, 0.6, 0.8, { col: 'body' }), A(0.62, 0.72, 0.4, 0.2, 0.2, 0.7, 0.9, { col: 'body' }), A(0.3, 0.33, 1.0, 0.3, 0.2, 0.6, 0.7, { col: 'body' })],
      pec: { len: 0.7, w: 0.25 }, eye: { color: '#c0d4e8', r: 0.1 }, swim: { freq: 5, amp: 0.045, env0: 0.03, envP: 2.6 },
    },
    // ── legendary ──
    12: { // 幻彩鱼 — prismatic fantasy disc: iridescent gradient, flowing fins, gold accents
      body: 'disc', depth: 0.85, base: '#14c49a', second: '#2a5fe0', belly: '#b8f4e0', fin: '#22b0c0', finEdge: '#ffd166', finAlpha: 0.62,
      pattern: { type: 'gradient', intensity: 0.9 }, special: { iridescent: true }, glints: 4, tailColor: '#3a7ae8',
      tail: { type: 'veil', len: 0.55, spread: 1.3 },
      fins: [D(0.2, 0.65, 1.0, 0.3, 0.6, 0.7, 1.0, { color: '#2a8ae0' }), A(0.3, 0.7, 0.9, 0.3, 0.6, 0.7, 1.0, { color: '#2a8ae0' }), A(0.3, 0.32, 0.85, 0.3, 0.5, 0.45, 0.55, { color: '#ffd166' })],
      eye: { color: '#ffd166', r: 0.1 }, swim: { freq: 3.5, amp: 0.045 },
    },
    20: { // 翻车鱼 — ocean sunfish: deep truncated body, tall flapping dorsal/anal, clavus, no tail
      plan: 'mola', body: 'mola', depth: 0.9, base: '#86a8c2', second: '#5a7e98', belly: '#e2ecf3', fin: '#7f9fb8', finAlpha: 0.95, lenScale: 0.76,
      pattern: { type: 'mottle', count: 25, scale: 1.2, intensity: 0.25 },
      tail: { type: 'clavus', len: 0.1, spread: 0.62, flex: 0.3 },
      fins: [D(0.52, 0.84, 0.62, 0.55, 0.25, 0.1, 0.35, { flap: 0.3, col: 'body', rise: 0.6 }), A(0.52, 0.84, 0.62, 0.55, 0.25, 0.1, 0.35, { flap: 0.3, col: 'body', rise: 0.6 })],
      pec: { len: 0.18 }, mouth: { type: 'beak', size: 0.8 }, eye: { color: '#1a2a40', r: 0.07 }, scales: 0.03, lateral: 0, gill: 0.24,
      swim: { freq: 2.5, amp: 0.01, env0: 0.3 },
    },
  };
})();

/* ============================================================================
   GENES → PHENOTYPE ADAPTER (Phase 2). Isolated so Genes 2.0 can swap it out.
   ============================================================================ */
const Fish2Genes = (() => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const hx = h => Fish2.hexToHsl(h);
  const toHsl = c => typeof c === 'string' ? hx(c) : c ? { h: c.h, s: c.s, l: c.l } : null;
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function genesStr(g) { return g ? `${g.color?.[0]}${g.color?.[1]}${g.pattern?.[0]}${g.pattern?.[1]}${g.fin?.[0]}${g.fin?.[1]}${g.glow?.[0]}${g.glow?.[1]}` : '-'; }
  const PATTERN_OF_VARIANT = { stripe: 'K', spot: 'T', iridescent: 'I', gradient: 'G', melanistic: 'M' };
  const shiftHue = (c, target, k, maxDeg) => { const dh = ((target.h - c.h + 540) % 360) - 180; c.h = (c.h + clamp(dh * k, -maxDeg, maxDeg) + 360) % 360; };
  const contrastCol = (base, second) => Math.abs(second.l - base.l) > 25 ? second : { h: base.h, s: Math.min(90, base.s + 10), l: base.l > 45 ? Math.max(8, base.l - 38) : Math.min(92, base.l + 38) };

  function seedOf(fish) {
    const id = fish.id || (fish._src && fish._src.id) || 0;
    return hash(`${id}|${fish.type ?? fish.def?.id}|${genesStr(fish.genes)}|${id ? '' : fish.colorVariant || ''}`);
  }
  // Cache signature: changes ⇔ the phenotype changes.
  function signature(fish, tint) {
    return `${fish.type ?? fish.def?.id}|${fish.colorVariant || ''}|${genesStr(fish.genes)}|${fish.id || (fish._src && fish._src.id) || 0}|${tint || ''}`;
  }

  function fishToPhenotype(fish, opts = {}) {
    const type = fish.type ?? fish.def?.id, def = FISH_TYPES[type] || fish.def || {};
    const T = SPECIES2[type] || { base: def.body || '#e0a060', fin: def.fin, eye: { color: def.eye } };
    const p = JSON.parse(JSON.stringify(T));
    ['base', 'second', 'belly', 'fin', 'finEdge', 'tailColor'].forEach(k => { if (p[k]) p[k] = toHsl(p[k]); });
    if (!p.second) p.second = { h: (p.base.h + 30) % 360, s: p.base.s, l: Math.max(10, p.base.l - 30) };
    if (!p.belly) p.belly = { h: p.base.h, s: p.base.s * 0.5, l: Math.min(92, p.base.l + 28) };
    p.eye = Object.assign({}, p.eye); p.mouth = Object.assign({}, p.mouth);
    p.pattern = Object.assign({ type: 'none' }, p.pattern);
    p.special = Object.assign({}, p.special);
    const seed = seedOf(fish), r = (k => () => { k = (Math.imul(k ^ (k >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return k / 4294967296; })(seed);

    // ── gene expression ──
    const g = fish.genes || null;
    const ex = g && typeof expressGenes === 'function' ? expressGenes(g) : { color: null, pattern: 'N', fin: 'n', glow: '0' };
    const gv = g && typeof genesToVariant === 'function' ? genesToVariant(g) : 'normal';
    const variant = fish.colorVariant || gv || 'normal';
    // colorVariant is the visible, priced trait. When it disagrees with the genes (codex samples, legacy saves),
    // it decides the pattern; colour/fin alleles still come from the genes.
    const patAllele = g && gv === variant ? ex.pattern : (PATTERN_OF_VARIANT[variant] || 'N');

    // 1. colour allele: pull hue toward the allele, never replacing species identity
    // 'o' (暖橙) is the neutral/wild allele (as in v1): it leaves the species palette untouched.
    if (g && ex.color && ex.color !== 'w' && ex.color !== 'o' && GENE_DEFS.color.alleles[ex.color]) {
      const ac = hx(GENE_DEFS.color.alleles[ex.color].hex);
      if (ex.color === 's') { p.base.s *= 0.55; p.base.l = Math.min(85, p.base.l + 6); p.fin && (p.fin.s *= 0.6); }
      else {
        const lowSat = p.base.s < 22, far = Math.abs(((ac.h - p.base.h + 540) % 360) - 180) > 120;
        // Far-away hues would swing the body through unrelated colours (blue→purple→red), so the body only
        // shifts for nearby hues; fins/tail always carry the allele colour clearly.
        if (!lowSat && !far) { shiftHue(p.base, ac, 0.4, 32); p.base.s = p.base.s * 0.8 + ac.s * 0.2; shiftHue(p.belly, ac, 0.25, 25); }
        if (!lowSat && far) p.base.s *= 0.9;
        if (p.fin) { shiftHue(p.fin, ac, 0.7, 180); p.fin.s = Math.max(p.fin.s * 0.9, ac.s * 0.65); }
        if (p.tailColor) shiftHue(p.tailColor, ac, 0.6, 180);
        else if (p.fin && (p.plan || 'fish') === 'fish') p.tailColor = { h: p.fin.h, s: p.fin.s, l: p.fin.l };
        if (p.second.s > 25 && p.second.l > 15 && p.second.l < 88) shiftHue(p.second, ac, lowSat ? 0.5 : 0.15, lowSat ? 70 : 20);
      }
    }
    // 2. pattern allele
    const prim = p.pattern.type;
    const barCol = contrastCol(p.base, p.second);
    switch (patAllele) {
      case 'K': // stripes
        if (prim === 'bands' || prim === 'vbars') { p.pattern.intensity = 1; if (prim === 'vbars') p.pattern.count = (p.pattern.count || 5) + 1; }
        else p.pattern = { type: 'vbars', count: 4 + Math.floor(r() * 3), width: 0.34, color: barCol, intensity: 0.9 };
        break;
      case 'T': // spots
        p.pattern = { type: 'spots', count: 16 + Math.floor(r() * 22), scale: 0.75 + r() * 0.5, color: barCol, intensity: 0.95 };
        break;
      case 'G': { // gradient
        const sc = p.second.s > 30 && p.second.l > 25 && p.second.l < 82 ? p.second : { h: (p.base.h + 70) % 360, s: Math.max(60, p.base.s), l: clamp(p.base.l + 5, 40, 70) };
        p.pattern2 = { type: 'gradient', color: sc, intensity: 0.9 };
        if (prim === 'none') { p.pattern = p.pattern2; delete p.pattern2; }
        p.tailColor = p.tailColor || { h: sc.h, s: sc.s, l: clamp(sc.l + 8, 0, 85) };
        break;
      }
      case 'I': // iridescent
        p.special.iridescent = true; p.metallic = Math.max(p.metallic || 0, 0.3);
        if (prim === 'none') p.pattern = { type: 'gradient', color: { h: (p.base.h + 60) % 360, s: 85, l: 58 }, intensity: 0.7 };
        break;
      case 'M': p.special.melanistic = true; break;
    }
    // 3. fin allele
    const plan = p.plan || 'fish', tail = p.tail || (p.tail = {}), tt = tail.type || 'fork';
    const pelagic = tt === 'lunate' || tt === 'shark';
    switch (g ? ex.fin : 'n') {
      case 'l': p.finLen = 1.45; p.finH = 1.3; if (plan === 'fish') { if (pelagic) tail.len = (tail.len || 0.32) * 1.25; else if (tt !== 'veil') { tail.type = 'veil'; tail.flex = 2.2; tail.spread = Math.max(tail.spread || 1.2, 1.35); } } break;
      case 'f': p.finLen = 1.15; if (plan === 'fish' && !pelagic && tt !== 'veil') { tail.type = 'fan'; tail.spread = Math.max(tail.spread || 1.2, 1.2); } break;
      case 'x': if (plan === 'fish' && !pelagic && tt !== 'lyre') { tail.type = 'fork'; tail.len = Math.max(tail.len || 0.32, 0.34); tail.spread = Math.max(tail.spread || 1.2, 1.3); } break;
      case 's': p.finLen = 0.72; p.finH = 0.8; break;
    }
    // 4. specials from glow genes + colorVariant
    const glowGG = g && g.glow && g.glow[0] === 'G' && g.glow[1] === 'G';
    if (glowGG || variant === 'sparkle') { p.special.glow = true; p.special.sparkle = true; p.special.glowHue = g && ex.color && GENE_DEFS.color.alleles[ex.color] && ex.color !== 's' && ex.color !== 'w' ? (hx(GENE_DEFS.color.alleles[ex.color].hex).h + 160) % 360 : 175; }
    if (variant === 'albino' || (g && g.color[0] === 'w' && g.color[1] === 'w')) p.special.albino = true;
    if (variant === 'melanistic') p.special.melanistic = true;
    if (variant === 'iridescent') { p.special.iridescent = true; p.metallic = Math.max(p.metallic || 0, 0.3); }
    if (variant === 'skeleton') p.special.ghost = true;
    if (p.special.melanistic) {
      const dk = c => ({ h: c.h, s: c.s * 0.35, l: Math.min(c.l, 16) });
      p.base = dk(p.base); p.belly = { h: p.belly.h, s: p.belly.s * 0.3, l: 26 }; p.fin = p.fin ? { h: p.fin.h, s: p.fin.s * 0.4, l: 22 } : null; if (p.tailColor) p.tailColor = { h: p.tailColor.h, s: p.tailColor.s * 0.4, l: 24 };
      if (p.second.l < 60) p.second = { h: p.second.h, s: p.second.s * 0.6, l: 32 };
      p.metallic = Math.max(p.metallic || 0, 0.15);
    }
    if (p.special.ghost) { p.base = { h: p.base.h, s: p.base.s * 0.35, l: 82 }; p.belly = { h: p.base.h, s: 10, l: 94 }; p.pattern.intensity = (p.pattern.intensity ?? 1) * 0.4; p.fin = { h: p.base.h, s: 25, l: 88 }; p.tailColor = null; p.finAlpha = 0.45; }

    // 5. polygenic jitter: siblings differ slightly
    const dh = (r() * 2 - 1) * 6, ds = (r() * 2 - 1) * 5;
    for (const k of ['base', 'second', 'belly', 'fin', 'tailColor']) if (p[k]) { p[k].h = (p[k].h + dh + 360) % 360; p[k].s = clamp(p[k].s + ds, 0, 100); }
    p.pattern.seed = seed; p.pattern.phase = r();
    if (p.pattern2) p.pattern2.seed = seed + 17;

    // optional flat tint (codex silhouettes etc.)
    if (opts.tint) { const tc = hx(opts.tint); p.base = tc; p.second = { h: tc.h, s: tc.s, l: tc.l - 8 }; p.belly = { h: tc.h, s: tc.s, l: tc.l + 8 }; p.fin = { h: tc.h, s: tc.s, l: tc.l - 4 }; p.tailColor = null; p.finEdge = null; p.pattern = { type: 'none' }; delete p.pattern2; p.marks = []; p.special = {}; p.eye.color = '#7a8898'; }

    // 6. size from def.size so the on-screen footprint matches v1
    const w = (def.size && def.size.w) || 80, h = (def.size && def.size.h) || 60, ls = p.lenScale || 1;
    if (plan === 'seahorse') { p.height = h * 0.92; p.length = h; }
    else if (plan === 'ray') p.length = w * ls / (1 + 0.8 * (tail.len || 0.55));
    else { const tl = tail.type === 'none' ? 0 : (tail.len ?? 0.32); p.length = w * ls / (1 + tl * 0.92 + (p.bill || 0)); }
    return p;
  }
  return { fishToPhenotype, signature, seedOf, genesStr };
})();
const fishToPhenotype = Fish2Genes.fishToPhenotype;
