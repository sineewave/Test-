'use strict';
// AquaWorld — Fish 2.0 templates for species 31–60 (V3「大海更大」). Merged into SPECIES2 (load after species2.js).
// Same units as species2.js: fin `h` × body depth, tail `len` × body length, `spread` × half-depth, eye `r` × depth.
// V3 renderer features used here (fish2.js): brow, puffer, hammer, billW, spiky / lobe fins, pec.fan, segK,
// photo / hband / blob / backwash / facelines marks, spotgrid / scutes patterns, mouth 'wide', tail 'diphy'.
// lockBody: genes may recolour / repattern / resize the fish but never reshape it (its silhouette IS the species).

(() => {
  const D = (s0, s1, h, peak = 0.45, end = 0.25, a = 0.45, b = 0.7, x = {}) => Object.assign({ side: -1, s0, s1, h, peak, end, sw: [a, b] }, x);
  const A = (s0, s1, h, peak = 0.45, end = 0.2, a = 0.5, b = 0.7, x = {}) => Object.assign({ side: 1, s0, s1, h, peak, end, sw: [a, b] }, x);
  const PELVIC = (s, h, x = {}) => A(s, s + 0.04, h, 0.35, 0.45, 0.65, 0.8, x);
  const BODYFIN = { col: 'body' };
  const finlets = (from, to, n, col, edge, h = 0.14) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = from + (to - from) * i / (n - 1), x = { color: col, grow: false, alpha: 0.97 };
      if (edge) x.edgeColor = edge;
      out.push(D(s, s + 0.022, h, 0.4, 0, 0.6, 0.7, x), A(s, s + 0.022, h, 0.4, 0, 0.6, 0.7, Object.assign({}, x)));
    }
    return out;
  };
  const T = {
    // ───────────────────────── 淡水 ─────────────────────────
    31: { // 鳜鱼 — mandarin fish: olive-gold, dark marbling, line through the eye, huge mouth, spiny dorsal
      body: { a: 'standard', b: 'deep', t: 0.3 }, depth: 0.42, base: '#b9a25e', second: '#2e2414', belly: '#f0e6c4', fin: '#ab925a', finAlpha: 0.82,
      pattern: { type: 'mottle', count: 18, scale: 1.3, intensity: 0.85 }, pattern2: { type: 'spots', count: 34, scale: 0.4, color: '#2a2010', intensity: 0.8 },
      marks: [{ type: 'facelines', color: '#2a1e10', w: 0.08, lines: [[0.0, 0.0, 0.24, -0.78, -0.12]] }],
      tail: { type: 'round', len: 0.26, spread: 1.3, spots: 8, spotColor: '#3a2a14' },
      fins: [D(0.2, 0.55, 0.52, 0.3, 0.7, 0.4, 0.6, { spiky: 9, notch: 0.45, spineColor: '#6a5a30' }), D(0.56, 0.8, 0.55, 0.4, 0.4, 0.5, 0.7, { spots: 6, spotColor: '#3a2a14' }),
        A(0.6, 0.8, 0.45), PELVIC(0.32, 0.3)],
      mouth: { type: 'hook', size: 1.6, y: 0.2 }, eye: { color: '#d8b040', r: 0.085, y: 0.38 }, scales: 0.08, swim: { freq: 4.5, amp: 0.045 },
    },
    32: { // 鲶鱼 — Amur catfish: dark scaleless body, broad flat head, long barbels, tiny dorsal, very long anal fin
      body: 'catfish', depth: 0.26, base: '#4a4a3a', second: '#2a2a20', belly: '#d8d4c4', fin: '#4a4636', finAlpha: 0.88,
      pattern: { type: 'mottle', count: 25, intensity: 0.45, light: '#6a6a50' },
      tail: { type: 'emarg', len: 0.2, spread: 1.15 },
      fins: [D(0.3, 0.36, 0.35, 0.4, 0.3, 0.4, 0.6), A(0.42, 0.97, 0.32, 0.08, 0.85, 0.5, 0.6), PELVIC(0.4, 0.22)],
      barbels: 2, barbelLen: 0.32, barbelAng: 0.25, mouth: { size: 1.7, y: 0.05 }, eye: { color: '#b0a060', r: 0.05, s: 0.08, y: 0.45 },
      scales: 0, lateral: 0.12, gill: 0.16, swim: { freq: 3.6, amp: 0.06, k: 1.2 },
    },
    33: { // 鲈鱼 — Chinese sea bass (花鲈): silver, black spots on back and dorsal, two dorsals, big mouth
      body: { a: 'standard', b: 'torpedo', t: 0.35 }, depth: 0.32, base: '#7d8c8a', second: '#151515', belly: '#eef1f0', fin: '#8a9898', finAlpha: 0.8, metallic: 0.45,
      pattern: { type: 'spots', region: 'top', count: 34, scale: 0.42, intensity: 0.9, color: '#1a1c1c' },
      tail: { type: 'emarg', len: 0.28, spread: 1.3 },
      fins: [D(0.3, 0.5, 0.48, 0.35, 0.55, 0.4, 0.6, { spiky: 9, notch: 0.5, spineColor: '#6a7878' }), D(0.52, 0.72, 0.42, 0.3, 0.4, 0.5, 0.7, { spots: 8, spotColor: '#222' }),
        A(0.62, 0.76, 0.36), PELVIC(0.34, 0.28)],
      mouth: { size: 1.5, y: 0.18 }, eye: { color: '#e0d8b0' }, lateral: 0.35, scales: 0.07, swim: { freq: 5 },
    },
    34: { // 鳗鲡 — Japanese eel: olive back, yellow-white belly, small pectorals, fins start far back
      plan: 'eel', body: 'eel', depth: 0.1, base: '#4d5a2e', second: '#2a3018', belly: '#c4bc88', fin: '#5a6030', finAlpha: 0.72,
      tail: { type: 'pointed', len: 0.04, spread: 0.8 }, fins: [D(0.36, 1, 0.5, 0.1, 0.95, 0.35, 0.5), A(0.44, 1, 0.45, 0.1, 0.95, 0.35, 0.5)],
      pec: { s: 0.14, y: 0.1, len: 0.6, w: 0.55, droop: 0.4 }, eye: { color: '#c8c080', r: 0.13, s: 0.045, y: 0.4 }, mouth: { y: 0.1 },
      gill: 0, scales: 0, lateral: 0.2, swim: { freq: 3.6, amp: 0.07, k: 1.6, env0: 0.3, envP: 1 },
    },
    35: { // 虹鳟 — rainbow trout: olive back, pink lateral band, black spots everywhere, adipose fin
      body: { a: 'torpedo', b: 'standard', t: 0.5 }, depth: 0.3, base: '#6e8a5a', second: '#1a1a1a', belly: '#f2f0e6', fin: '#8a8a6a', finAlpha: 0.78, metallic: 0.35,
      pattern: { type: 'spots', count: 70, scale: 0.4, intensity: 0.9 },
      marks: [{ type: 'hband', color: '#e2607a', v0: -0.14, v1: 0.2, s0: 0.1, s1: 0.92, alpha: 0.85, feather: 0.12, wave: 0.02 }, { type: 'blob', s: 0.15, v: 0.12, rx: 0.34, ry: 0.3, color: '#e2607a', alpha: 0.5 }],
      tail: { type: 'emarg', len: 0.3, spread: 1.35, spots: 14, spotColor: '#1a1a1a' },
      fins: [D(0.38, 0.54, 0.45, 0.4, 0.3, 0.5, 0.6, { spots: 8, spotColor: '#222' }), D(0.8, 0.86, 0.16, 0.5, 0.3, 0.6, 0.8, { col: 'body', grow: false }), A(0.66, 0.8, 0.32), PELVIC(0.5, 0.26)],
      eye: { color: '#d8d0a0' }, swim: { freq: 5.5 },
    },
    36: { // 霓虹灯鱼 — neon tetra: glowing blue stripe, red rear belly, glassy fins
      body: 'slender', depth: 0.34, base: '#8a96a8', second: '#16d6ff', belly: '#d0d6e0', fin: '#c8d0d8', finAlpha: 0.3, metallic: 0.3, glints: 3,
      marks: [{ type: 'hband', color: '#20c8ff', v0: -0.44, v1: -0.06, s0: 0.1, s1: 0.82, feather: 0.1 }, { type: 'hband', color: '#ff2438', v0: 0.0, v1: 0.75, s0: 0.45, s1: 0.96, feather: 0.15 }],
      tail: { type: 'fork', len: 0.32, spread: 1.2 }, tailColor: '#d8e0e8',
      fins: [D(0.45, 0.58, 0.45), D(0.8, 0.84, 0.12, 0.5, 0.3, 0.6, 0.8, { col: 'body', grow: false }), A(0.6, 0.82, 0.3), PELVIC(0.42, 0.2)],
      eye: { color: '#4ae0ff', r: 0.15 }, scales: 0.03, geneWeight: 0.55, swim: { freq: 8, amp: 0.06 },
    },
    37: { // 地图鱼 — oscar: velvet black-olive with orange marbling, orange-ringed tail eyespot
      body: { a: 'deep', b: 'round', t: 0.3 }, depth: 0.56, base: '#2e2c24', second: '#e8642a', belly: '#4a3a28', fin: '#2a2820', finAlpha: 0.9,
      pattern: { type: 'marble', scale: 0.9, intensity: 0.75 },
      marks: [{ type: 'blob', s: 0.92, v: -0.05, rx: 0.32, color: '#f06a20' }, { type: 'blob', s: 0.92, v: -0.05, rx: 0.16, color: '#141414' }],
      tail: { type: 'round', len: 0.28, spread: 1.35 },
      fins: [D(0.2, 0.86, 0.35, 0.6, 0.8, 0.55, 0.75), A(0.58, 0.88, 0.35, 0.5, 0.7, 0.55, 0.75), PELVIC(0.34, 0.32)],
      mouth: { type: 'lips', size: 1.2 }, eye: { color: '#e85020', r: 0.09 }, scales: 0.06, swim: { freq: 3.8, amp: 0.045 },
    },
    38: { // 中华鲟 — Chinese sturgeon: shark-like tail, conical snout, rows of bony scutes, barbels under the snout
      body: 'sturgeon', depth: 0.22, base: '#5a6878', second: '#d8d8cc', belly: '#f2f2ee', counterSharp: true, fin: '#5a6878', finAlpha: 0.9, lockBody: true,
      pattern: { type: 'scutes', count: 13, intensity: 0.9 },
      bill: 0.1, billW: 1.6, billColor: '#6a7888',
      tail: { type: 'shark', len: 0.34, spread: 1.8 },
      fins: [D(0.66, 0.74, 0.55, 0.25, 0.2, 0.6, 0.8, BODYFIN), A(0.7, 0.78, 0.4, 0.3, 0.2, 0.6, 0.8, BODYFIN), PELVIC(0.56, 0.28, BODYFIN)],
      pec: { s: 0.24, y: 0.7, len: 0.7, w: 0.45, droop: 0.8, col: 'body' },
      mouth: { type: 'under' }, barbels: 2, barbelLen: 0.05, barbelAng: 1.5, eye: { color: '#2a3a40', r: 0.05, s: 0.1, y: 0.4 },
      gill: 0.17, scales: 0, lateral: 0, geneWeight: 0.45, swim: { freq: 3, amp: 0.05, envP: 2.2 },
    },
    // ───────────────────────── 近岸 / 珊瑚礁 ─────────────────────────
    39: { // 河豚 — obscure pufferfish: olive back, white belly, ringed black shoulder spot; puffs up
      body: 'puffer', depth: 0.58, base: '#6c6a40', second: '#141414', belly: '#f4f0e2', counterSharp: true, fin: '#d8c070', finAlpha: 0.78, lockBody: true,
      pattern: { type: 'spots', region: 'top', count: 40, scale: 0.4, intensity: 0.5, color: '#3a3820' },
      marks: [{ type: 'hband', color: '#e8c840', v0: 0.04, v1: 0.24, s0: 0.12, s1: 0.86, alpha: 0.65 },
        { type: 'blob', s: 0.36, v: -0.1, rx: 0.24, ry: 0.2, color: '#141414', ring: 0.06, ringColor: '#f4f0e2' },
        { type: 'blob', s: 0.64, v: -0.6, rx: 0.14, ry: 0.11, color: '#141414', ring: 0.05, ringColor: '#f4f0e2' }],
      tail: { type: 'round', len: 0.18, spread: 1.2 }, tailColor: '#c8b060',
      fins: [D(0.68, 0.78, 0.42, 0.4, 0.4, 0.4, 0.6), A(0.7, 0.8, 0.36)],
      pec: { s: 0.3, y: 0.15, len: 0.3, w: 0.7, color: '#e8d080' }, mouth: { type: 'beak', size: 1.1, y: 0.08 },
      eye: { color: '#d8e060', r: 0.11, s: 0.15, y: 0.45 }, puffer: { max: 0.62, spines: 22, spineColor: '#d8d0b0' },
      scales: 0, lateral: 0, gill: 0, swim: { freq: 4.5, amp: 0.03 },
    },
    40: { // 狮子鱼 — lionfish: cream with maroon bars, venomous banded dorsal spines, huge fan pectorals
      body: { a: 'standard', b: 'deep', t: 0.25 }, depth: 0.44, base: '#f3e4da', second: '#8c2416', belly: '#fbf2ea', fin: '#f6d8cc', finAlpha: 0.42, lockBody: true,
      pattern: { type: 'vbars', count: 13, width: 0.5, jitter: 0.5, intensity: 0.95, from: 0.04, to: 0.96 },
      tail: { type: 'round', len: 0.3, spread: 1.4, spots: 16, spotColor: '#8c2416' }, tailColor: '#f6e0d6',
      fins: [D(0.14, 0.58, 1.45, 0.3, 0.5, 0.12, 0.55, { spiky: 12, notch: 0.22, color: '#f4dcd2', alpha: 0.35, spineColor: '#f6e6dc', bandColor: '#9a2a1a', rayW: 0.028, bandLen: 0.09, flutter: 2 }),
        D(0.6, 0.86, 0.75, 0.35, 0.5, 0.5, 0.7, { spots: 10, spotColor: '#8c2416', alpha: 0.5 }), A(0.62, 0.84, 0.65, 0.35, 0.5, 0.5, 0.7, { spots: 8, spotColor: '#8c2416', alpha: 0.5 }),
        D(0.1, 0.125, 0.55, 0.5, 0, 0.5, 0.7, { color: '#f0c8b8', grow: false, alpha: 0.8 }), PELVIC(0.3, 0.9, { color: '#e8b0a0', alpha: 0.6 })],
      pec: { s: 0.27, y: 0.35, len: 2.0, w: 0.6, droop: 1.05, fan: 11, spread: 1.0, notch: 0.45, color: '#f6d4c8', alpha: 0.32, spineColor: '#f6e8e0', bandColor: '#9a2a1a', rayW: 0.02, bandLen: 0.1 },
      mouth: { type: 'up', size: 1.2 }, eye: { color: '#c83020', r: 0.1 }, scales: 0.04, swim: { freq: 3.2, amp: 0.035 },
    },
    41: { // 鹦嘴鱼 — stoplight parrotfish (male): teal-green, pink-edged scales, pink face stripes, beak
      body: { a: 'standard', b: 'deep', t: 0.35 }, depth: 0.44, base: '#2bb39b', second: '#e8689c', belly: '#7ad8c0', fin: '#2aa890', finEdge: '#e8689c', finAlpha: 0.88,
      pattern: { type: 'reticulate', scale: 1.05, intensity: 0.45 },
      marks: [{ type: 'facelines', color: '#e8689c', w: 0.07, lines: [[0.02, 0.15, 0.17, 0.05, 0.05], [0.03, 0.32, 0.16, 0.38, 0]] }, { type: 'blob', s: 0.2, v: -0.5, rx: 0.24, ry: 0.13, color: '#f8c040', alpha: 0.85 }],
      tail: { type: 'emarg', len: 0.3, spread: 1.4 },
      fins: [D(0.22, 0.84, 0.3, 0.3, 0.7, 0.6, 0.75), A(0.58, 0.86, 0.3, 0.3, 0.7, 0.6, 0.75), PELVIC(0.34, 0.28, { color: '#e8689c' })],
      pec: { color: '#3ac0a8' }, mouth: { type: 'beak', size: 1.6, y: 0.05, color: '#d8f4ec' }, eye: { color: '#f0d040', r: 0.085 }, scales: 0.1, swim: { freq: 5, amp: 0.04 },
    },
    42: { // 苏眉 — humphead (Napoleon) wrasse: big forehead hump, thick lips, lines behind the eye
      body: { a: 'deep', b: 'standard', t: 0.5 }, depth: 0.48, base: '#2f8f8a', second: '#16404a', belly: '#6cc4b8', fin: '#2a7e7a', finAlpha: 0.9, hump: { s: 0.1, h: 0.55, w: 0.12 },
      pattern: { type: 'reticulate', scale: 1.2, intensity: 0.45, shine: '#8ae0d0' },
      marks: [{ type: 'facelines', color: '#1a3a4a', w: 0.045, lines: [[0.14, -0.28, 0.25, -0.5, 0], [0.14, -0.12, 0.27, -0.08, 0], [0.13, 0.04, 0.25, 0.25, 0.05]] }],
      tail: { type: 'round', len: 0.28, spread: 1.4 },
      fins: [D(0.2, 0.84, 0.4, 0.6, 0.75, 0.55, 0.75), A(0.58, 0.86, 0.4, 0.5, 0.7, 0.55, 0.75), PELVIC(0.36, 0.3)],
      pec: { len: 0.4, color: '#f0c040', alpha: 0.7 }, mouth: { type: 'lips', size: 1.6, color: '#3a8a80' }, eye: { color: '#e8c040', r: 0.07, s: 0.13, y: 0.4 },
      scales: 0.1, swim: { freq: 3.8, amp: 0.04 },
    },
    43: { // 皇帝神仙 — emperor angelfish: navy with gold stripes, black blue-edged eye mask, yellow tail
      body: 'disc', depth: 0.78, base: '#1c3fa0', second: '#f6d43a', belly: '#2a4fb0', fin: '#2448a8', finAlpha: 0.95,
      pattern: { type: 'hstripe', count: 11, scale: 0.55, intensity: 1 },
      marks: [{ type: 'eyebar', s: 0.14, w: 0.11, color: '#0a0e18', edge: '#5ab8ff' }, { type: 'eyebar', s: 0.3, w: 0.08, color: '#0a0e18', edge: '#5ab8ff' },
        { type: 'blob', s: 0.03, v: 0.12, rx: 0.3, ry: 0.32, color: '#e8f0f8' }],
      tail: { type: 'round', len: 0.2, spread: 1.3 }, tailColor: '#f4b21a',
      fins: [D(0.26, 0.92, 0.3, 0.6, 0.85, 0.6, 0.8, { color: '#2a50b0' }), A(0.5, 0.92, 0.3, 0.5, 0.8, 0.6, 0.8, { color: '#1a3070', edgeColor: '#6ac0ff' })],
      mouth: { size: 0.5 }, eye: { color: '#202838', r: 0.08, s: 0.13 }, scales: 0.03, swim: { freq: 4 },
    },
    44: { // 黄金吊 — yellow tang: all lemon yellow, pointed snout, white scalpel spine by the tail
      body: { a: 'pointy', b: 'disc', t: 0.4 }, depth: 0.78, base: '#ffd21a', second: '#ffffff', belly: '#ffe46a', fin: '#ffd21a', finAlpha: 0.92,
      marks: [{ type: 'blob', s: 0.9, v: 0.05, rx: 0.17, ry: 0.06, color: '#ffffff' }],
      tail: { type: 'emarg', len: 0.26, spread: 1.25 },
      fins: [D(0.18, 0.9, 0.36, 0.4, 0.6, 0.6, 0.75), A(0.42, 0.9, 0.34, 0.4, 0.6, 0.6, 0.75)],
      mouth: { size: 0.5 }, eye: { color: '#202020', r: 0.085, s: 0.15, y: 0.25 }, scales: 0.02, geneWeight: 0.5, swim: { freq: 5.5 },
    },
    45: { // 炮弹鱼 — clown triggerfish: black, big white belly spots, leopard-dotted yellow saddle, yellow lips
      body: 'diamond', depth: 0.62, base: '#16181e', second: '#f2f2ee', belly: '#1a1c22', fin: '#16181e', finAlpha: 0.9, counter: 0.5,
      marks: [
        ...[[0.36, 0.45, 0.24], [0.48, 0.62, 0.26], [0.6, 0.42, 0.24], [0.42, 0.85, 0.2], [0.56, 0.86, 0.22], [0.7, 0.66, 0.2], [0.28, 0.75, 0.2], [0.68, 0.22, 0.16]].map(b => ({ type: 'blob', s: b[0], v: b[1], rx: b[2], color: '#f2f2ee' })),
        { type: 'blob', s: 0.47, v: -0.66, rx: 0.5, ry: 0.3, color: '#e8b830' },
        ...[[0.4, -0.7], [0.48, -0.58], [0.55, -0.72], [0.44, -0.84], [0.52, -0.9], [0.6, -0.6]].map(b => ({ type: 'blob', s: b[0], v: b[1], rx: 0.07, color: '#16181e' })),
        { type: 'blob', s: 0.12, v: 0.02, rx: 0.36, ry: 0.08, color: '#e8b830', rot: 0.3 }],
      tail: { type: 'round', len: 0.22, spread: 1.2, spots: 4, spotColor: '#f2f2ee' }, tailColor: '#202228',
      fins: [D(0.3, 0.36, 0.4, 0.4, 0.3, 0.4, 0.6), D(0.55, 0.82, 0.42, 0.3, 0.4, 0.5, 0.7, { color: '#f0e0b0', alpha: 0.75 }), A(0.55, 0.82, 0.42, 0.3, 0.4, 0.5, 0.7, { color: '#f0e0b0', alpha: 0.75 })],
      pec: { len: 0.25 }, mouth: { type: 'lips', size: 1.1, color: '#f0b820' }, eye: { color: '#f0b820', r: 0.07, s: 0.24, y: 0.55 },
      scales: 0.05, geneWeight: 0.45, swim: { freq: 4.5, amp: 0.03 },
    },
    46: { // 石斑鱼 — brown-marbled grouper: blotched brown, dense dark freckles, huge mouth
      body: { a: 'standard', b: 'deep', t: 0.3 }, depth: 0.4, base: '#8a6a40', second: '#3e2814', belly: '#d8c098', fin: '#7a5a34', finAlpha: 0.9,
      pattern: { type: 'mottle', count: 26, scale: 1.35, intensity: 0.85 }, pattern2: { type: 'spots', count: 90, scale: 0.32, color: '#2a1a0c', intensity: 0.7 },
      tail: { type: 'round', len: 0.24, spread: 1.3, spots: 10, spotColor: '#2a1a0c' },
      fins: [D(0.24, 0.56, 0.32, 0.3, 0.7, 0.45, 0.6, { spiky: 10, notch: 0.55 }), D(0.57, 0.82, 0.42, 0.4, 0.5), A(0.62, 0.82, 0.4), PELVIC(0.34, 0.3)],
      pec: { len: 0.4 }, mouth: { size: 1.8, y: 0.22 }, eye: { color: '#c8a040', r: 0.07, s: 0.12, y: 0.45 }, scales: 0.09, swim: { freq: 3.6, amp: 0.04 },
    },
    47: { // 真鲷 — red seabream: rosy pink, sky-blue dots on the back, steep forehead
      body: { a: 'deep', b: 'arched', t: 0.4 }, depth: 0.5, base: '#e86878', second: '#4aa8f0', belly: '#fbe2e6', fin: '#f08090', finAlpha: 0.72, metallic: 0.35, hump: { s: 0.1, h: 0.12, w: 0.12 },
      pattern: { type: 'spots', count: 45, scale: 0.3, color: '#3ab0ff', region: 'top', intensity: 0.95 },
      tail: { type: 'fork', len: 0.3, spread: 1.3 }, tailColor: '#e85a6a',
      fins: [D(0.24, 0.56, 0.45, 0.25, 0.6, 0.45, 0.65, { spiky: 11, notch: 0.5 }), D(0.57, 0.8, 0.32), A(0.62, 0.8, 0.3), PELVIC(0.34, 0.3)],
      eye: { color: '#e8c080', r: 0.09, s: 0.12, y: 0.45 }, scales: 0.07, swim: { freq: 5 },
    },
    48: { // 大黄鱼 — large yellow croaker: golden belly, bronze back, red lips, long soft dorsal
      body: { a: 'standard', b: 'slender', t: 0.4 }, depth: 0.32, base: '#b8963c', second: '#6a4a14', belly: '#ffd02a', counterSharp: true, fin: '#e8b830', finAlpha: 0.85, metallic: 0.45,
      marks: [{ type: 'belly', color: '#ffcc20', to: 0.95, alpha: 0.9 }],
      tail: { type: 'round', len: 0.3, spread: 1.1 }, tailColor: '#d8a830',
      fins: [D(0.28, 0.42, 0.42, 0.35, 0.5, 0.4, 0.6, { spiky: 8, notch: 0.5 }), D(0.43, 0.86, 0.3, 0.15, 0.6, 0.5, 0.65), A(0.66, 0.8, 0.28), PELVIC(0.34, 0.24)],
      mouth: { type: 'lips', size: 1.0, color: '#e04a3a' }, lateral: 0.3, eye: { color: '#e8d090' }, scales: 0.1, swim: { freq: 4.5 },
    },
    49: { // 带鱼 — largehead hairtail: mirror-silver ribbon, no tail fin, fangs, big golden eye
      plan: 'eel', body: 'ribbon', depth: 0.1, segK: 1.3, base: '#cdd6e2', second: '#8a98b0', belly: '#eef2f8', metallic: 0.85, fin: '#dfe6f0', finAlpha: 0.45, glints: 4,
      tail: { type: 'pointed', len: 0.05, spread: 0.5 }, fins: [D(0.04, 1, 0.55, 0.05, 0.95, 0.3, 0.45, { color: '#e8eef6', alpha: 0.5 })],
      pec: { s: 0.1, y: 0.4, len: 0.3, w: 0.4, droop: 0.5, color: '#dfe6f0' }, mouth: { type: 'fangs', size: 0.45, y: 0.05 },
      eye: { color: '#f0d050', r: 0.3, s: 0.05, y: 0.35 }, gill: 0, lateral: 0.25, scales: 0, swim: { freq: 3, amp: 0.05, k: 1.6, env0: 0.35, envP: 1 },
    },
    50: { // 秋刀鱼 — Pacific saury: slim blue-silver, yellow-tipped beak, finlets
      body: 'slender', depth: 0.16, base: '#25467e', second: '#c8d8e8', belly: '#eef2f6', counterSharp: true, metallic: 0.55, fin: '#2a4a7a', finAlpha: 0.8,
      bill: 0.05, billColor: '#e8c030',
      tail: { type: 'fork', len: 0.3, spread: 1.6 },
      fins: [D(0.68, 0.76, 0.5), A(0.66, 0.74, 0.5)].concat(finlets(0.78, 0.94, 5, '#2a4a7a')),
      mouth: { size: 0.5 }, eye: { color: '#202838', r: 0.14 }, swim: { freq: 6.5 },
    },
    // ───────────────────────── 远洋 ─────────────────────────
    51: { // 鬼头刀 — mahi-mahi (bull): square forehead, dorsal from head to tail, gold flanks, blue-green back, blue speckles
      body: 'mahi', depth: 0.34, brow: { h: 1.08, k: 0.07, s: 0.2 }, base: '#e2c22e', second: '#1f6fd0', belly: '#f4eaa4', fin: '#1a5ec8', finAlpha: 0.95, metallic: 0.4, glints: 5,
      pattern: { type: 'spots', region: 'mid', count: 55, scale: 0.4, intensity: 1 },
      marks: [{ type: 'backwash', color: '#16a78c', color2: '#1e7fc8', v: -0.05, alpha: 0.92 }, { type: 'hband', color: '#7fd04a', v0: -0.3, v1: 0.05, s0: 0.12, s1: 0.86, alpha: 0.35, feather: 0.2 }],
      tail: { type: 'fork', len: 0.38, spread: 1.7, flex: 0.9 }, tailColor: '#c8cc3a',
      fins: [D(0.035, 0.9, 0.5, 0.1, 0.42, 0.3, 0.6, { color: '#1a5ec8', alpha: 0.95 }), A(0.48, 0.9, 0.34, 0.08, 0.45, 0.4, 0.62, { color: '#d8c040', alpha: 0.9 }), PELVIC(0.24, 0.42, { color: '#e8d860' })],
      pec: { s: 0.2, len: 0.5, w: 0.35, color: '#e8d040', alpha: 0.9 }, mouth: { y: 0.3, size: 1.1 }, eye: { color: '#202020', r: 0.07, s: 0.07, y: 0.15 },
      scales: 0.03, lateral: 0, gill: 0.15, geneWeight: 0.45, swim: { freq: 6, amp: 0.05, env0: 0.03, envP: 2.4 },
    },
    52: { // 黄鳍金枪鱼 — yellowfin tuna: navy back, gold side stripe, very long yellow sickle 2nd dorsal + anal, yellow finlets
      body: 'torpedo', depth: 0.28, base: '#1b2f5e', second: '#f2c21a', belly: '#dfe6ee', counterSharp: true, metallic: 0.5, fin: '#2a3e6a', finAlpha: 0.94, lockBody: true,
      pattern: { type: 'vbars', count: 15, width: 0.16, intensity: 0.35, color: '#ffffff', v0: 0.12, v1: 0.85, jitter: 0.4, from: 0.3, to: 0.82 },
      marks: [{ type: 'hband', color: '#f2c21a', v0: -0.36, v1: -0.2, s0: 0.12, s1: 0.8, alpha: 0.9, feather: 0.15, taper: 0.7, blur: 0.04 }],
      tail: { type: 'lunate', len: 0.3, spread: 1.9, flex: 0.6 }, tailColor: '#34486e',
      fins: [D(0.28, 0.42, 0.38, 0.15, 0.3, 0.5, 0.7), D(0.5, 0.57, 1.3, 0.15, 0.1, 0.92, 1.18, { color: '#f2c21a' }), A(0.54, 0.61, 1.2, 0.15, 0.1, 0.92, 1.18, { color: '#f2c21a' })]
        .concat(finlets(0.66, 0.92, 7, '#f6cc1e', '#1a1a1a', 0.11)),
      pec: { len: 0.95, w: 0.26, droop: 0.6 }, eye: { color: '#c8d8e8', r: 0.085 }, scales: 0.03, lateral: 0.08, geneWeight: 0.45,
      swim: { freq: 6.2, amp: 0.045, env0: 0.02, envP: 3 },
    },
    53: { // 蓝鳍金枪鱼 — Pacific bluefin: huge and deep, blue-black back, silver flank lines, short fins, yellow finlets
      body: { a: 'torpedo', b: 'round', t: 0.35 }, depth: 0.36, base: '#101c36', second: '#dfe6ee', belly: '#e8edf2', counterSharp: true, metallic: 0.55, fin: '#1a2846', finAlpha: 0.96, lockBody: true,
      pattern: { type: 'vbars', count: 16, width: 0.14, intensity: 0.4, color: '#ffffff', v0: 0.05, v1: 0.8, jitter: 0.5, from: 0.28, to: 0.86 },
      marks: [{ type: 'hband', color: '#4a7ae0', v0: -0.55, v1: -0.3, s0: 0.12, s1: 0.86, alpha: 0.5, feather: 0.25, headFade: true, blur: 0.12 }],
      tail: { type: 'lunate', len: 0.27, spread: 1.65, flex: 0.5 }, tailColor: '#1e2c48',
      fins: [D(0.28, 0.43, 0.42, 0.15, 0.3, 0.5, 0.7), D(0.5, 0.57, 0.55, 0.2, 0.15, 0.75, 0.95, { color: '#8a8460' }), A(0.55, 0.62, 0.5, 0.2, 0.15, 0.75, 0.95, { color: '#b8bcc4' })]
        .concat(finlets(0.66, 0.92, 8, '#f0c428', '#1a1a1a', 0.09)),
      pec: { len: 0.6, w: 0.28, droop: 0.6 }, eye: { color: '#d0d8e4', r: 0.075 }, scales: 0.02, lateral: 0.06, gill: 0.2, geneWeight: 0.4,
      swim: { freq: 5, amp: 0.04, env0: 0.02, envP: 3.2 },
    },
    54: { // 锤头鲨 — scalloped hammerhead: T-shaped head, tall sickle dorsal, bronze-grey back
      body: 'torpedo', depth: 0.22, base: '#7d8a90', second: '#5d6a70', belly: '#eef1f2', counterSharp: true, fin: '#7d8a90', finAlpha: 0.95, lockBody: true,
      marks: [{ type: 'gillslits' }], hammer: { w: 1.6, t: 0.05, s: 0.012 },
      tail: { type: 'shark', len: 0.42, spread: 2.1 },
      fins: [D(0.36, 0.5, 1.25, 0.15, 0.06, 0.7, 0.95, BODYFIN), D(0.76, 0.81, 0.22, 0.3, 0.2, 0.7, 0.8, BODYFIN), A(0.73, 0.79, 0.24, 0.3, 0.2, 0.7, 0.8, BODYFIN), A(0.55, 0.6, 0.24, 0.3, 0.2, 0.8, 0.9, BODYFIN)],
      pec: { s: 0.28, y: 0.6, len: 1.2, w: 0.3, droop: 0.8, col: 'body' }, mouth: { type: 'under' }, eye: { color: '#d8c880', r: 0.07 },
      gill: 0, scales: 0, lateral: 0, geneWeight: 0.45, swim: { freq: 3.6, amp: 0.06, envP: 2.2 },
    },
    55: { // 剑鱼 — swordfish: long flat sword, rigid crescent dorsal, no pelvic fins, dark bronze back
      body: { a: 'torpedo', b: 'slender', t: 0.4 }, depth: 0.24, base: '#3c3448', second: '#2a2434', belly: '#c9c4cf', counterSharp: true, metallic: 0.35, fin: '#3c3448', finAlpha: 0.95, lockBody: true,
      bill: 0.55, billW: 2.2, billColor: '#2c2634',
      tail: { type: 'lunate', len: 0.32, spread: 2.4, flex: 0.5 },
      fins: [D(0.1, 0.24, 1.35, 0.22, 0.04, 0.55, 0.95, BODYFIN), D(0.86, 0.89, 0.2, 0.3, 0.2, 0.7, 0.8, BODYFIN), A(0.5, 0.6, 0.5, 0.2, 0.1, 0.7, 0.9, BODYFIN), A(0.86, 0.89, 0.18, 0.3, 0.2, 0.7, 0.8, BODYFIN)],
      pec: { s: 0.2, y: 0.7, len: 1.0, w: 0.25, droop: 0.9, col: 'body' }, eye: { color: '#4a7ad8', r: 0.11, s: 0.06 },
      scales: 0, lateral: 0, gill: 0.14, geneWeight: 0.45, swim: { freq: 4.5, amp: 0.045, envP: 2.6 },
    },
    56: { // 鲭鱼 — chub mackerel: green-blue back with wavy black bars, silver belly, finlets
      body: { a: 'torpedo', b: 'standard', t: 0.3 }, depth: 0.24, base: '#2c7a78', second: '#0e1a1e', belly: '#eef2f4', counterSharp: true, metallic: 0.55, fin: '#5a8a88', finAlpha: 0.8,
      pattern: { type: 'vbars', count: 16, width: 0.3, jitter: 1.8, taper: -0.08, intensity: 0.95, from: 0.12, to: 0.88 },
      tail: { type: 'fork', len: 0.3, spread: 1.5 },
      fins: [D(0.3, 0.42, 0.42), D(0.56, 0.64, 0.32), A(0.58, 0.66, 0.3)].concat(finlets(0.7, 0.92, 5, '#5a8a88')),
      eye: { color: '#d0d8e0', r: 0.1 }, swim: { freq: 7 },
    },
    // ───────────────────────── 深海 / 传说 ─────────────────────────
    57: { // 灯笼鱼 — lanternfish: dark blue-silver, huge eye, rows of glowing photophores
      body: { a: 'standard', b: 'torpedo', t: 0.3 }, depth: 0.3, base: '#26344e', second: '#8fa0bc', belly: '#a8b4c8', metallic: 0.6, fin: '#3a4a68', finAlpha: 0.5,
      marks: [{ type: 'photo', hue: 195, r: 0.085, rows: [[0.55, 9, 0.14, 0.86], [0.28, 7, 0.2, 0.75], [-0.15, 3, 0.08, 0.18]] }],
      tail: { type: 'fork', len: 0.3, spread: 1.3 },
      fins: [D(0.42, 0.58, 0.42), D(0.8, 0.84, 0.13, 0.5, 0.3, 0.6, 0.8, { col: 'body', grow: false }), A(0.6, 0.8, 0.32), PELVIC(0.44, 0.2)],
      eye: { color: '#c8d8f0', r: 0.19, s: 0.12, y: 0.3, pupil: 0.72 }, geneWeight: 0.5, swim: { freq: 6 },
    },
    58: { // 皇带鱼 — giant oarfish: endless silver ribbon, scarlet dorsal + head crest, oar-like pelvic ray
      plan: 'eel', body: 'ribbon', depth: 0.075, segK: 1.6, base: '#d6dce6', second: '#46597a', belly: '#e8ecf2', metallic: 0.7, fin: '#e0283a', finAlpha: 0.85, glints: 5,
      pattern: { type: 'spots', count: 90, scale: 0.55, intensity: 0.55, color: '#3a4c70' }, pattern2: { type: 'vbars', count: 26, width: 0.12, intensity: 0.14, jitter: 1.4, color: '#5a6c90' },
      tail: { type: 'pointed', len: 0.03, spread: 0.6 },
      fins: [D(0.06, 1, 0.42, 0.04, 0.75, 0.3, 0.45, { color: '#e8303c', alpha: 0.72 }),
        ...[3.4, 3.0, 2.6, 2.1, 1.6, 1.1].map((h, i) => D(0.008 + i * 0.009, 0.02 + i * 0.009, h, 0.45, 0.1, 0.25 + i * 0.07, 0.55 + i * 0.05, { color: '#ff3440', grow: false, alpha: 0.88, flutter: 2.2 + i * 0.3 })),
        A(0.06, 0.068, 3.0, 0.5, 0, 0.3, 0.45, { color: '#ff3a40', grow: false, alpha: 0.9, flutter: 1.6 })],
      pec: { s: 0.05, y: 0.3, len: 0.5, w: 0.4, droop: 0.5, color: '#e05060' }, mouth: { size: 0.5, y: 0.1 },
      eye: { color: '#d8e0f0', r: 0.22, s: 0.03, y: 0.3 }, gill: 0, lateral: 0, scales: 0, geneWeight: 0.4,
      swim: { freq: 1.8, amp: 0.035, k: 2.4, env0: 0.35, envP: 1 },
    },
    59: { // 腔棘鱼 — coelacanth: steel blue with white blotches, fleshy lobed fins, three-lobed tail
      body: { a: 'standard', b: 'deep', t: 0.4 }, depth: 0.36, base: '#2a3c5c', second: '#e8eef2', belly: '#3c5070', fin: '#2c3e60', finAlpha: 0.92, counter: 0.5, lockBody: true,
      pattern: { type: 'mottle', count: 16, scale: 1.0, intensity: 0.9 },
      tail: { type: 'diphy', len: 0.42, spread: 1.3, flex: 0.6 },
      fins: [D(0.32, 0.42, 0.6, 0.3, 0.4, 0.45, 0.65), D(0.6, 0.7, 0.62, 0.45, 0.3, 0.6, 0.8, { lobe: 0.45 }), A(0.62, 0.72, 0.6, 0.45, 0.3, 0.6, 0.8, { lobe: 0.45 }),
        A(0.42, 0.5, 0.5, 0.45, 0.3, 0.6, 0.8, { lobe: 0.5 })],
      pec: { s: 0.26, y: 0.4, len: 0.8, w: 0.4, droop: 0.7, lobe: 0.45 }, mouth: { size: 1.3, y: 0.2 }, eye: { color: '#7ae0c8', r: 0.1, s: 0.1, y: 0.45 },
      gill: 0.22, scales: 0.14, geneWeight: 0.4, swim: { freq: 2.8, amp: 0.035 },
    },
    60: { // 鲸鲨 — whale shark: broad flat head, front mouth, white spots between pale stripes and ridges
      body: 'whale', depth: 0.26, base: '#3e5f7e', second: '#eef3f6', belly: '#e8eef2', counterSharp: true, fin: '#3e5f7e', finAlpha: 0.98, lockBody: true,
      pattern: { type: 'spotgrid', count: 26, rows: 7, intensity: 0.9, vBot: 0.35 },
      marks: [{ type: 'gillslits' }],
      tail: { type: 'shark', len: 0.4, spread: 2.1 },
      fins: [D(0.42, 0.55, 0.75, 0.2, 0.1, 0.65, 0.85, BODYFIN), D(0.72, 0.77, 0.28, 0.3, 0.2, 0.7, 0.8, BODYFIN), A(0.72, 0.77, 0.24, 0.3, 0.2, 0.7, 0.8, BODYFIN), A(0.56, 0.62, 0.28, 0.3, 0.2, 0.8, 0.9, BODYFIN)],
      pec: { s: 0.24, y: 0.7, len: 1.6, w: 0.32, droop: 0.75, col: 'body' }, mouth: { type: 'wide', size: 1.3, y: 0.1 }, eye: { color: '#2a3038', r: 0.035, s: 0.1, y: 0.2 },
      gill: 0, scales: 0, lateral: 0, geneWeight: 0.45, swim: { freq: 2.2, amp: 0.05, envP: 2.4 },
    },
  };
  Object.assign(SPECIES2, T);
})();
