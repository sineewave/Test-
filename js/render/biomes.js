'use strict';
// AquaWorld — 水下生态群落（v3.0 水下场景 2.0）：每个水域的视觉配置
/* ============================================
   BIOMES  (V3-C)
   Visual config per dive / fishing zone, keyed by zone id (same ids as DIVE_ZONES / FISH_ZONE_ENV).
   Read by js/render/underwater.js (shared renderer), js/scenes/dive_env.js and js/scenes/fishing_env.js.
   Gameplay data (size, hazards, nets) stays in DIVE_ZONES (js/core/content.js) — nothing here affects play.

   grade      water colour by world depth (px, 40 px = 1 m): [depth, colour] stops. Warm/green shallows →
              deep blue → black. Lit by the time of day on top.
   floorTint  how much of the water colour seeps into terrain at depth (aerial perspective).
   clarity    metres of visibility-ish: how fast light dies with depth (lightAt), 1 = clear ocean.
   rays/caustic  strength of god rays and seabed caustics (0..1); rayCol / causticCol tints.
   snow       marine snow density (0..1), drifting particles in deep water.
   far        far parallax silhouettes, drawn hazy in the water colour.
   bed        baked seabed details (pebbles, leaves, ripples, mud, shells, gravel …).
   fore       foreground fronds that pass in front of the cat (blurred, darkened).
   boids      ambient schools: count, fish per school, colours [body, back], size.
   critters   decorative creatures (no gameplay): counts per world.
   ============================================ */
const BIOMES = {
  river: {
    grade: [[0, '#a6cf86'], [300, '#6aa877'], [800, '#2f6e57'], [1300, '#163d32']],
    floorTint: 0.35, clarity: 0.95,
    rays: 1.0, rayCol: '#f2f7b0', caustic: 1.0, causticCol: '#fff6c0', snow: 0.15, snowCol: '#e8f0c8',
    far: { kind: 'bank', col: '#2c5a40' }, far2: 'reeds',
    bed: { pebbles: 1.6, leaves: 1, gravel: 1, ripples: 0, mud: 0, tone: ['#8a7a58', '#5a5236'] },
    rock: '#6a6a5c',
    fore: { kind: 'reed', col: '#173a26', n: 1.0 },
    boids: { schools: 2, n: 22, col: ['#cfd8a8', '#6c7c4c'], size: 0.85 },
    critters: { crab: 4, snail: 6, leafDrift: 8, turtle: 1, frog: 0 },
  },
  coastal: {
    grade: [[0, '#8fe0e0'], [400, '#3ea5bf'], [1100, '#17607f'], [1600, '#0b3550']],
    floorTint: 0.3, clarity: 1.2,
    rays: 1.0, rayCol: '#fff3c8', caustic: 1.0, causticCol: '#fffbe0', snow: 0.2, snowCol: '#e6f6f7',
    far: { kind: 'dunes', col: '#2a7a96' }, far2: 'grass',
    bed: { pebbles: 0.3, leaves: 0, gravel: 0.5, ripples: 1, mud: 0, shells: 1, tone: ['#eadbb8', '#c9b38a'] },
    rock: '#9a8a70',
    meadow: 1, // dense seagrass meadow
    fore: { kind: 'seagrass', col: '#14503e', n: 1.0 },
    boids: { schools: 3, n: 26, col: ['#e2f2f6', '#5a8ea8'], size: 0.9 },
    critters: { crab: 5, star: 8, ray: 1, turtle: 1, shrimp: 0 },
  },
  mangrove: {
    grade: [[0, '#a3a86a'], [250, '#6f7f4e'], [700, '#3a5240'], [1300, '#16281f']],
    floorTint: 0.5, clarity: 0.8,
    rays: 0.6, rayCol: '#e6d8a0', caustic: 0.45, causticCol: '#f0e0a8', snow: 0.6, snowCol: '#d8cfa0',
    far: { kind: 'roots', col: '#2a2c1c' }, far2: 'roots',
    bed: { pebbles: 0.2, leaves: 1.4, gravel: 0, ripples: 0, mud: 1, tone: ['#6a5638', '#3a2e1e'] },
    rock: '#4f4838',
    fore: { kind: 'root', col: '#1a140c', n: 1.0 },
    boids: { schools: 3, n: 20, col: ['#e6e0a8', '#7f8a4a'], size: 0.7 },
    critters: { crab: 7, mudskipper: 0, leafDrift: 6, snail: 4 },
  },
  tropical: {
    grade: [[0, '#7ff0e0'], [400, '#2cbcc0'], [1100, '#127a96'], [1800, '#0a3a5a']],
    floorTint: 0.25, clarity: 1.3,
    rays: 1.0, rayCol: '#fff6c8', caustic: 1.0, causticCol: '#ffffe6', snow: 0.15, snowCol: '#f0fffa',
    far: { kind: 'reefwall', col: '#1a7a90' }, far2: 'coral',
    bed: { pebbles: 0.2, leaves: 0, gravel: 0.6, ripples: 0.7, mud: 0, shells: 1, rubble: 1, tone: ['#f4e6c4', '#d8c29a'] },
    rock: '#a8907a',
    fore: { kind: 'coral', col: '#2e1c34', n: 0.8 },
    boids: { schools: 3, n: 26, col: ['#ffd45a', '#3f7fd8'], size: 0.85, alt: [['#5ad0ff', '#1d4fa8'], ['#ff9a6a', '#b84a3a']] },
    critters: { crab: 3, star: 6, anemone: 7, turtle: 2, urchin: 4 },
  },
  ocean: {
    grade: [[0, '#6fb8ea'], [500, '#2a6eb4'], [1300, '#0f3a78'], [2400, '#04122c']],
    floorTint: 0.4, clarity: 1.3,
    rays: 1.25, rayCol: '#e8f4ff', caustic: 0.7, causticCol: '#eaf6ff', snow: 0.5, snowCol: '#dce8ff',
    far: { kind: 'void', col: '#123e78' }, far2: 'kelp',
    bed: { pebbles: 0.6, leaves: 0, gravel: 1, ripples: 0.4, mud: 0, shells: 0.5, tone: ['#8a96a4', '#46505e'] },
    rock: '#5a6474',
    sargassum: 1, wreck: { fx: 0.235 },
    fore: { kind: 'kelp', col: '#10302a', n: 0.8 },
    boids: { schools: 3, n: 30, col: ['#d8e8f6', '#4a6f9a'], size: 1.0 },
    critters: { manta: 1, whale: 1, turtle: 1, jellyFar: 6, star: 2, crab: 2 },
  },
  polar: {
    grade: [[0, '#b8e6f2'], [400, '#5fa0c8'], [1200, '#1f507a'], [2200, '#081c34']],
    floorTint: 0.45, clarity: 1.1,
    rays: 0.7, rayCol: '#f4fcff', caustic: 0.5, causticCol: '#f4fcff', snow: 0.45, snowCol: '#ffffff',
    far: { kind: 'icebergs', col: '#7fb0cf' }, far2: 'kelp',
    bed: { pebbles: 1.2, leaves: 0, gravel: 1, ripples: 0, mud: 0, frost: 1, tone: ['#8a9cac', '#46566a'] },
    rock: '#8a9aa8',
    iceCeiling: 1,
    fore: { kind: 'kelp', col: '#16343e', n: 0.6 },
    boids: { schools: 2, n: 28, col: ['#eaf6ff', '#7fa0c0'], size: 0.8 },
    critters: { star: 5, urchin: 6, jellyFar: 4, seal: 1, crab: 2 },
  },
  deep: {
    grade: [[0, '#2a4e72'], [600, '#123056'], [1500, '#06152c'], [2900, '#010409']],
    floorTint: 0.6, clarity: 1.0,
    rays: 0.25, rayCol: '#9fd8ff', caustic: 0, causticCol: '#9fd8ff', snow: 1.0, snowCol: '#dff4ff',
    far: { kind: 'spires', col: '#0a1a30' }, far2: 'none',
    bed: { pebbles: 0.8, leaves: 0, gravel: 0.6, ripples: 0, mud: 0.5, tone: ['#2a303c', '#10141c'] },
    rock: '#3a3f4a',
    vents: 1,
    fore: { kind: 'none', col: '#000000', n: 0 },
    boids: { schools: 1, n: 18, col: ['#8fe8ff', '#2f6f8f'], size: 0.7, glow: 1 },
    critters: { glowJelly: 8, comb: 5, lantern: 14, urchin: 5, crab: 2, whale: 0 },
  },
};
/** Biome config for a zone id (falls back to the river). */
function biomeOf(id) { return BIOMES[id] || BIOMES.river; }
