'use strict';
// AquaWorld — V6-S 海神与海盗：立绘、过场、祭坛、海盗船、藏宝点、远古鱼外形、道具图标（全部程序化绘制）
/* ==========================================================================
   V6-S ART
   - Portraits.svg('seagod') 海神·潮音 — a colossal, gentle sea-cat spirit made of water: fin ears, a mane of
     foam, a coral-and-pearl crown, moon-gold eyes, kelp-ribbon whiskers, a gold tide spiral on the brow.
   - Portraits.svg('pirate') 红钳船长 — a round red crab captain: tricorn hat with a claw-and-anchor badge,
     an eye patch on one eye stalk, a curly moustache, a tiny spyglass.
   - V6SArt.godFull(o)     full figure rising from the sea (cutscene), SVG string
   - V6SArt.altar(o)       the ruined altar (SVG string) with three shell sockets that light per trial
   - V6SArt.mapSvg(o)      a treasure-map parchment for a dive site
   - V6SArt.horizonAltar / pirateShip / digSpot   canvas painters (thick dark outline + flat fills, cat.js style)
   - V6SArt.fossilOverlay  extra strokes for the restored prehistoric species (Fish2.draw wrap)
   - item icons (scale / vial / aura / fossil / map / trident) into the shared icon set; decor bodies.
   Everything here is original art; nothing is traced from or modelled on an existing character or IP.
   ========================================================================== */

var V6SArt = typeof V6SArt !== 'undefined' ? V6SArt : {};

/* ---------- icons ---------- */
(() => {
  if (typeof _ICON_BODIES === 'undefined') return;
  const D = ' fill="currentColor" fill-opacity=".2"';
  Object.assign(_ICON_BODIES, {
    godscale: `<path${D} d="M12 3.2c3.6 2.6 6.2 6.2 6.2 9.8a6.2 6.2 0 0 1-12.4 0c0-3.6 2.6-7.2 6.2-9.8z"/><path d="M8.6 12.6c1 1.4 2.2 2 3.4 2s2.4-.6 3.4-2M9.6 9.4c.8.8 1.6 1.2 2.4 1.2s1.6-.4 2.4-1.2"/><path d="M12 15.2v4.8" opacity=".6"/>`,
    vial: `<path d="M9.5 3.5h5M10.5 3.5v4.2l-3.3 9.1a3 3 0 0 0 2.8 4.2h4a3 3 0 0 0 2.8-4.2l-3.3-9.1V3.5"/><path${D} stroke="none" d="M8.4 13.5h7.2l1.6 3.3a3 3 0 0 1-2.8 4.2h-4a3 3 0 0 1-2.8-4.2z"/><path d="M10.2 16.2c1.2-.8 2.4.8 3.6 0" />`,
    aura: `<path${D} d="M12 20c-4 0-6.5-2.4-6.5-5.4 0-2.6 2-4 3.2-5.6.6 1.4 1.6 2.2 2.6 2.4-.4-2.8.8-5.6 3-7.4-.2 2.6 1 4.4 2.4 6 1 1.2 1.8 2.6 1.8 4.4C18.5 17.6 16 20 12 20z"/><path d="M19.5 4.5v2.5M18.2 5.8h2.6M4.5 6v2M3.5 7h2"/>`,
    fossil: `<circle${D} cx="12" cy="12" r="8.2"/><path d="M12 12a1.4 1.4 0 1 1 1.4 1.4A3 3 0 0 1 10.4 10.4a4.6 4.6 0 0 1 4.6-4.6A6.2 6.2 0 0 1 21 12"/><path d="M5.5 15.5l2-1M7 18.5l1.6-1.6M10.5 20l.6-2.2" opacity=".7"/>`,
    tmap: `<path${D} d="M4 6.5l5-2 6 2 5-2v13l-5 2-6-2-5 2z"/><path d="M9 4.5v13M15 6.5v13"/><path d="M11.2 10.2l2.6 2.6M13.8 10.2l-2.6 2.6" stroke-width="2"/>`,
    trident: `<path d="M12 21V8M7.5 4v3.5A4.5 4.5 0 0 0 12 12a4.5 4.5 0 0 0 4.5-4.5V4M12 3v5"/><path${D} d="M10.5 16h3v5h-3z"/>`,
    skullcrab: `<path${D} d="M7 12.5a5 4.2 0 0 1 10 0c0 2.4-2.2 4-5 4s-5-1.6-5-4z"/><path d="M7.5 10.5L4.5 7l-1 2.5M16.5 10.5L19.5 7l1 2.5M9 17l-1.5 2.5M15 17l1.5 2.5"/><circle cx="10" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r=".9" fill="currentColor" stroke="none"/>`,
  });
  if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, { god_scale: 'godscale', gene_vial: 'vial', mystic_aura: 'aura', fossil: 'fossil', tmap: 'tmap' });
})();

/* ---------- portraits ---------- */
if (typeof NPCS !== 'undefined') {
  const quiet = (name, role, line) => ({
    id: name, name, role, scene: null, place: role, loves: [], likes: [],
    lines: { first: [line], tod: { morning: [line], noon: [line], evening: [line], night: [line] }, wx: {}, season: {}, friend: [[line], [line], [line], [line], [line], [line]], chat: [line],
      gift: { love: [line], like: [line], ok: [line], done: [line] }, catReply: ['……'], levelUp: line },
  });
  if (!NPCS.seagod) { NPCS.seagod = quiet('海神·潮音', '海神祭坛', '潮水来了，又走了。'); NPCS.seagod.id = 'seagod'; }
  if (!NPCS.pirate) { NPCS.pirate = quiet('红钳船长', '海盗船「横行号」', '嘿嘿，此路是我开！'); NPCS.pirate.id = 'pirate'; }
}
(() => {
  if (typeof Portraits === 'undefined') return;
  Portraits.BG.seagod = '#cdeef0';
  Portraits.BG.pirate = '#fbe3d4';
  let uid = 0;
  const eyeMoon = (x, y, mood, s = 1) => mood === 'happy'
    ? `<path d="M${x - 6 * s} ${y + 1.5 * s} Q${x} ${y - 5 * s} ${x + 6 * s} ${y + 1.5 * s}" fill="none" stroke="#173a52" stroke-width="${2.4 * s}" stroke-linecap="round"/>`
    : `<g class="pt-blink" style="transform-origin:${x}px ${y}px"><ellipse cx="${x}" cy="${y}" rx="${6 * s}" ry="${6.6 * s}" fill="#ffe08a" stroke="#173a52" stroke-width="${1.6 * s}"/>
        <ellipse cx="${x}" cy="${y + 0.8 * s}" rx="${2.6 * s}" ry="${4.8 * s}" fill="#173a52"/><path d="M${x - 6 * s} ${y - 1.5 * s} Q${x} ${y - 7.8 * s} ${x + 6 * s} ${y - 1.5 * s} L${x + 6 * s} ${y - 6.8 * s} L${x - 6 * s} ${y - 6.8 * s} Z" fill="#7fd2d6" stroke="#173a52" stroke-width="${1.4 * s}" stroke-linejoin="round"/>
        <circle cx="${x - 2 * s}" cy="${y - 0.4 * s}" r="${1.7 * s}" fill="#fff"/><circle cx="${x + 2.2 * s}" cy="${y + 3 * s}" r="${0.8 * s}" fill="#fff" opacity=".85"/></g>`;
  /** 海神·潮音, head-and-shoulders in a 120 box. Usable as a group inside bigger figures. */
  function god(p, mood) {
    const L = '#1d5a72';
    const talk = mood === 'talk';
    let foam = '';
    for (let i = 0; i < 11; i++) { const a = Math.PI * (0.96 + i * 0.108), r = 44, x = 60 + Math.cos(a) * r, y = 58 + Math.sin(a) * r * 0.9; foam += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(8 + (i % 3) * 1.6).toFixed(1)}"/>`; }
    return `<defs>
        <radialGradient id="${p}b" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#e9fffb"/><stop offset=".5" stop-color="#9fe6e2"/><stop offset="1" stop-color="#4fb3c4"/></radialGradient>
        <linearGradient id="${p}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f9fb6"/><stop offset="1" stop-color="#1f6f8c"/></linearGradient>
        <radialGradient id="${p}h" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="rgba(255,246,200,.9)"/><stop offset="1" stop-color="rgba(255,246,200,0)"/></radialGradient>
        <linearGradient id="${p}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c8fff5"/><stop offset="1" stop-color="#5fc4cf"/></linearGradient>
      </defs>
      <circle cx="60" cy="46" r="52" fill="url(#${p}h)"/>
      <ellipse cx="60" cy="117" rx="44" ry="5" fill="rgba(10,40,60,.18)"/>
      <g fill="#f4fffd" stroke="#8fd4da" stroke-width="1.4">${foam}</g>
      <path d="M8 120 C10 94 30 82 60 82 C90 82 110 94 112 120 Z" fill="url(#${p}c)" stroke="${L}" stroke-width="2"/>
      <path d="M20 120 C24 104 34 96 44 94 M100 120 C96 104 86 96 76 94" fill="none" stroke="#5fc3a0" stroke-width="5" stroke-linecap="round"/>
      <path d="M20 120 C24 104 34 96 44 94 M100 120 C96 104 86 96 76 94" fill="none" stroke="#9fe8c4" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M38 92 Q60 108 82 92" fill="none" stroke="#f4ead2" stroke-width="2"/>
      ${[40, 47, 54, 60, 66, 73, 80].map((x, i) => `<circle cx="${x}" cy="${92 + Math.sin(i / 6 * Math.PI) * 7}" r="${i === 3 ? 4.2 : 2.6}" fill="#fffaf0" stroke="#c9a96a" stroke-width="1"/>`).join('')}
      <path d="M27 40 L12 14 Q24 16 34 30 Z M93 40 L108 14 Q96 16 86 30 Z" fill="url(#${p}f)" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M26 34 L16 18 M29 31 L22 16 M94 34 L104 18 M91 31 L98 16" stroke="#3f9fb6" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>
      <path d="M12 14 Q24 16 34 30 M108 14 Q96 16 86 30" fill="none" stroke="#ffd76a" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="60" cy="56" rx="32" ry="29" fill="url(#${p}b)" stroke="${L}" stroke-width="2.2"/>
      <path d="M36 70 q-4 -6 0 -12 M84 70 q4 -6 0 -12" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.4" stroke-linecap="round"/>
      <g fill="rgba(95,200,210,.45)" stroke="#5fb8c4" stroke-width=".7"><path d="M33 62 a3 2.4 0 0 1 6 0 a3 2.4 0 0 1 -6 0Z"/><path d="M36 67 a3 2.4 0 0 1 6 0 a3 2.4 0 0 1 -6 0Z"/><path d="M81 62 a3 2.4 0 0 1 6 0 a3 2.4 0 0 1 -6 0Z"/><path d="M78 67 a3 2.4 0 0 1 6 0 a3 2.4 0 0 1 -6 0Z"/></g>
      <path d="M60 32 a3 3 0 1 1 3 3 a5.4 5.4 0 0 1 -6.6 -5.4 a8 8 0 0 1 9 -6" fill="none" stroke="#e7b545" stroke-width="2" stroke-linecap="round"/>
      ${eyeMoon(47, 55, mood, 1)}${eyeMoon(73, 55, mood, 1)}
      <ellipse cx="40" cy="65" rx="6" ry="3.2" fill="rgba(255,150,170,.35)"/><ellipse cx="80" cy="65" rx="6" ry="3.2" fill="rgba(255,150,170,.35)"/>
      <path d="M57.4 63.2 Q60 61.6 62.6 63.2 Q61.4 65.6 60 65.6 Q58.6 65.6 57.4 63.2Z" fill="#2f7f96"/>
      ${talk ? `<ellipse cx="60" cy="70" rx="3.6" ry="3.2" fill="#2d5b74" stroke="${L}" stroke-width="1.2"/><ellipse cx="60" cy="71.5" rx="2.2" ry="1.2" fill="#ff9fb0"/>`
        : `<path d="M60 65.6 V67.6 M55.4 67.2 Q57.7 70.6 60 67.6 Q62.3 70.6 64.6 67.2" fill="none" stroke="${L}" stroke-width="1.5" stroke-linecap="round"/>`}
      <path d="M44 66 C30 66 22 74 14 86 M44 69 C34 72 30 82 26 94 M76 66 C90 66 98 74 106 86 M76 69 C86 72 90 82 94 94" fill="none" stroke="#5fc3a0" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M44 66 C30 66 22 74 14 86 M76 66 C90 66 98 74 106 86" fill="none" stroke="#c9f7df" stroke-width=".8" stroke-linecap="round"/>
      <g stroke="#c0505e" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M42 30 C40 22 36 18 34 12 M40 24 L46 18 M37 18 L32 16" fill="none" stroke="#c0505e" stroke-width="5"/>
        <path d="M78 30 C80 22 84 18 86 12 M80 24 L74 18 M83 18 L88 16" fill="none" stroke="#c0505e" stroke-width="5"/>
        <path d="M42 30 C40 22 36 18 34 12 M40 24 L46 18 M37 18 L32 16 M78 30 C80 22 84 18 86 12 M80 24 L74 18 M83 18 L88 16" fill="none" stroke="#ff9aa8" stroke-width="2.8"/>
        <path d="M46 31 Q60 18 74 31 Q60 27 46 31Z" fill="#ff9aa8"/>
      </g>
      <circle cx="60" cy="22" r="5.4" fill="#fffaf0" stroke="#c9a96a" stroke-width="1.4"/><circle cx="58.4" cy="20.4" r="1.6" fill="#fff"/>
      <path d="M50 26 l-4 -3 l1 5 Z M70 26 l4 -3 l-1 5 Z" fill="#ffd76a" stroke="#b8862e" stroke-width="1"/>`;
  }
  /** 红钳船长 — the crab pirate captain. */
  function crab(p, mood) {
    const L = '#8e3324';
    const happy = mood === 'happy', talk = mood === 'talk';
    const eye = (x, y) => happy ? `<path d="M${x - 4.6} ${y + 1} Q${x} ${y - 4} ${x + 4.6} ${y + 1}" fill="none" stroke="#2a1410" stroke-width="2.2" stroke-linecap="round"/>`
      : `<g class="pt-blink" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="${L}" stroke-width="1.6"/><circle cx="${x + 0.6}" cy="${y + 0.8}" r="3.4" fill="#2a1410"/><circle cx="${x - 0.6}" cy="${y - 0.6}" r="1.2" fill="#fff"/></g>`;
    return `<defs>
        <radialGradient id="${p}b" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#ffc0a4"/><stop offset=".55" stop-color="#ff7a5c"/><stop offset="1" stop-color="#d8513c"/></radialGradient>
        <linearGradient id="${p}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3550"/><stop offset="1" stop-color="#211d33"/></linearGradient>
      </defs>
      <ellipse cx="60" cy="117" rx="44" ry="5" fill="rgba(60,20,10,.18)"/>
      <path d="M22 96 C8 92 4 76 12 66 C16 60 26 60 28 66 L22 70 C26 76 30 80 36 82 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M12 66 C8 58 14 50 22 52 L20 60 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M98 96 C112 92 116 76 108 66 C104 60 94 60 92 66 L98 70 C94 76 90 80 84 82 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M108 66 C112 58 106 50 98 52 L100 60 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="2" stroke-linejoin="round"/>
      <g transform="translate(101 50) rotate(-30)"><rect x="-3" y="-16" width="6" height="18" rx="2" fill="#c99a4a" stroke="#6e4a1e" stroke-width="1.4"/><rect x="-4" y="-20" width="8" height="5" rx="1.5" fill="#e0b862" stroke="#6e4a1e" stroke-width="1.2"/></g>
      <path d="M24 108 C20 84 36 68 60 68 C84 68 100 84 96 108 C92 118 28 118 24 108 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="2.2"/>
      <path d="M34 104 h52 M38 96 h44" stroke="rgba(150,40,30,.35)" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M44 72 C40 60 40 50 42 44 M76 72 C80 60 80 50 78 44" fill="none" stroke="${L}" stroke-width="5.4" stroke-linecap="round"/>
      <path d="M44 72 C40 60 40 50 42 44 M76 72 C80 60 80 50 78 44" fill="none" stroke="#ff8a6a" stroke-width="3" stroke-linecap="round"/>
      ${eye(42, 40)}
      <g><circle cx="78" cy="40" r="6.4" fill="#2a2433" stroke="#120e1c" stroke-width="1.4"/><path d="M71 35 L92 24 M72 45 L88 52" stroke="#2a2433" stroke-width="1.6"/></g>
      <ellipse cx="38" cy="90" rx="6" ry="3.4" fill="rgba(255,190,200,.55)"/><ellipse cx="82" cy="90" rx="6" ry="3.4" fill="rgba(255,190,200,.55)"/>
      <path d="M48 84 C52 80 56 82 60 85 C64 82 68 80 72 84 C68 86 66 88 62 87 Q60 86 58 87 C54 88 52 86 48 84 Z" fill="#5a2a1c" stroke="#3a1a10" stroke-width="1"/>
      <path d="M48 84 q-4 -1 -5 -5 M72 84 q4 -1 5 -5" fill="none" stroke="#5a2a1c" stroke-width="1.8" stroke-linecap="round"/>
      ${talk ? `<ellipse cx="60" cy="93" rx="4" ry="3.4" fill="#6a1e1a" stroke="${L}" stroke-width="1.2"/><ellipse cx="60" cy="94.6" rx="2.4" ry="1.3" fill="#ff8f9a"/>` : `<path d="M54 92 Q60 97 66 92" fill="none" stroke="${L}" stroke-width="1.8" stroke-linecap="round"/>`}
      <path d="M18 26 C30 30 46 24 60 14 C74 24 90 30 102 26 C100 34 92 38 60 38 C28 38 20 34 18 26 Z" fill="url(#${p}h)" stroke="#120e1c" stroke-width="2" stroke-linejoin="round"/>
      <path d="M22 30 C36 34 84 34 98 30" fill="none" stroke="#e8c45a" stroke-width="1.8"/>
      <g transform="translate(60 27)"><path d="M-6 3 C-9 -3 -6 -8 -2 -7 L-3 -3 L0 -4 L-1 0 Z M6 3 C9 -3 6 -8 2 -7 L3 -3 L0 -4 L1 0 Z" fill="#f4ead2" stroke="#8a7a5a" stroke-width=".8"/><path d="M0 -2 V6 M-3 4 Q0 7 3 4" fill="none" stroke="#f4ead2" stroke-width="1.4" stroke-linecap="round"/></g>
      <path d="M98 30 q8 4 8 12 q-4 -3 -8 -2" fill="#c0303a" stroke="#7a1a22" stroke-width="1.2"/>`;
  }
  const orig = Portraits.svg;
  Portraits.svg = function (id, opts = {}) {
    if (id !== 'seagod' && id !== 'pirate') return orig.call(this, id, opts);
    const p = `ptv6s${++uid}_`, size = opts.size || 120, fn = id === 'seagod' ? god : crab;
    return `<svg class="portrait pt-${id}${opts.cls ? ' ' + opts.cls : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><g class="pt-body">${fn(p, opts.mood || 'neutral')}</g></svg>`;
  };
  V6SArt._god = god; V6SArt._crab = crab;
})();

Object.assign(V6SArt, {
  _u: 0,
  /** The sea god rising out of the sea, for the cutscene. o.mood, o.glow (0..1). viewBox 0 0 400 480. */
  godFull(o = {}) {
    const p = `v6sg${++this._u}_`, mood = o.mood || 'neutral';
    const head = this._god ? this._god(p + 'h', mood) : '';
    let rays = '';
    for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (i - 5.5) * 0.2; rays += `<path d="M200 170 L${(200 + Math.cos(a - 0.05) * 420).toFixed(0)} ${(170 + Math.sin(a - 0.05) * 420).toFixed(0)} L${(200 + Math.cos(a + 0.05) * 420).toFixed(0)} ${(170 + Math.sin(a + 0.05) * 420).toFixed(0)} Z"/>`; }
    let waves = '';
    for (let r = 0; r < 3; r++) { let d = `M-10 ${380 + r * 34}`; for (let x = -10; x <= 410; x += 40) d += ` q10 -${12 - r * 3} 20 0 t20 0`; waves += `<path class="v6s-wv v6s-wv${r}" d="${d} V500 H-10 Z" fill="${['#2f8fb0', '#1f6f96', '#155377'][r]}" stroke="#0e3550" stroke-width="2.4"/>`; }
    return `<svg class="v6s-godfull" viewBox="0 0 400 480" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id="${p}sky" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#fff6d0"/><stop offset=".35" stop-color="#9fe0de"/><stop offset="1" stop-color="#1b4f78"/></radialGradient>
        <linearGradient id="${p}robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb3c4"/><stop offset=".6" stop-color="#2a86a6"/><stop offset="1" stop-color="rgba(42,134,166,0)"/></linearGradient>
        <linearGradient id="${p}staff" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e7c06a"/><stop offset="1" stop-color="#a8782e"/></linearGradient>
        <radialGradient id="${p}pearl" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#e9f6ff"/><stop offset="1" stop-color="#9fc8e8"/></radialGradient>
      </defs>
      <rect width="400" height="480" fill="url(#${p}sky)"/>
      <g class="v6s-rays" fill="rgba(255,246,210,.16)">${rays}</g>
      <g class="v6s-godbody">
        <path d="M118 470 C112 360 140 290 200 280 C260 290 288 360 282 470 Z" fill="url(#${p}robe)" stroke="#1d5a72" stroke-width="3"/>
        <path d="M150 300 C170 340 176 390 170 470 M250 300 C230 340 224 390 230 470" fill="none" stroke="#5fc3a0" stroke-width="9" stroke-linecap="round" opacity=".9"/>
        <path d="M150 300 C170 340 176 390 170 470 M250 300 C230 340 224 390 230 470" fill="none" stroke="#c9f7df" stroke-width="2.4" stroke-linecap="round"/>
        <g class="v6s-staff"><rect x="296" y="120" width="10" height="330" rx="4" fill="url(#${p}staff)" stroke="#5e3e12" stroke-width="2.6"/>
          <path d="M301 128 C278 120 276 92 292 82 C306 74 324 84 322 102 C320 116 306 118 302 108 C298 100 306 94 312 98" fill="#fff2e0" stroke="#8a5a2a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="301" cy="64" r="13" fill="url(#${p}pearl)" stroke="#6a8aa8" stroke-width="2.2"/><circle class="v6s-pearlglow" cx="301" cy="64" r="24" fill="rgba(255,250,220,.35)"/></g>
        <path d="M270 300 C292 290 300 250 300 230" fill="none" stroke="#1d5a72" stroke-width="22" stroke-linecap="round"/><path d="M270 300 C292 290 300 250 300 230" fill="none" stroke="#7fd2d6" stroke-width="16" stroke-linecap="round"/>
        <circle cx="300" cy="228" r="13" fill="#9fe6e2" stroke="#1d5a72" stroke-width="3"/>
        <path d="M130 300 C104 300 88 280 84 262" fill="none" stroke="#1d5a72" stroke-width="22" stroke-linecap="round"/><path d="M130 300 C104 300 88 280 84 262" fill="none" stroke="#7fd2d6" stroke-width="16" stroke-linecap="round"/>
        <ellipse cx="82" cy="252" rx="17" ry="13" fill="#9fe6e2" stroke="#1d5a72" stroke-width="3"/>
        <circle class="v6s-palm" cx="82" cy="230" r="11" fill="url(#${p}pearl)" stroke="#6a8aa8" stroke-width="2"/>
        <g transform="translate(60 40) scale(2.33)">${head}</g>
      </g>
      ${waves}
      <g class="v6s-bub" fill="none" stroke="rgba(255,255,255,.8)" stroke-width="2"><circle cx="60" cy="360" r="6"/><circle cx="340" cy="340" r="5"/><circle cx="90" cy="300" r="3.5"/><circle cx="320" cy="290" r="4"/><circle cx="210" cy="250" r="3"/></g>
    </svg>`;
  },

  /** The ruined altar. o.done = [b,b,b] lit sockets, o.awake (glow), o.found. viewBox 0 0 360 220. */
  altar(o = {}) {
    const p = `v6sa${++this._u}_`, done = o.done || [false, false, false], awake = !!o.awake;
    const shell = (x, on, i) => `<g class="v6s-sock${on ? ' on' : ''}" transform="translate(${x} 150)">
        ${on ? `<circle r="22" fill="url(#${p}glow)"/>` : ''}
        <path d="M-12 4 C-12 -10 12 -10 12 4 Z" fill="${on ? '#ffe9b8' : '#c9b9a0'}" stroke="#3b2c22" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M0 4 V-7 M-6 4 L-4 -6 M6 4 L4 -6" stroke="#3b2c22" stroke-width="1.4"/>
        <text y="22" text-anchor="middle" font-size="11" font-weight="800" fill="${on ? '#fff3c4' : '#d8e8ec'}" stroke="#0e2a3a" stroke-width="3" paint-order="stroke">${['一', '二', '三'][i]}</text></g>`;
    const pillar = (x, h, broken, tilt = 0) => `<g transform="translate(${x} 150) rotate(${tilt})"><rect x="-10" y="${-h}" width="20" height="${h}" fill="#b9b2a2" stroke="#3b2c22" stroke-width="2.6"/>
        <path d="M-4 ${-h} V0 M4 ${-h} V0" stroke="rgba(59,44,34,.35)" stroke-width="1.4"/>
        ${broken ? `<path d="M-10 ${-h} L-4 ${-h - 7} L1 ${-h - 2} L6 ${-h - 9} L10 ${-h} Z" fill="#b9b2a2" stroke="#3b2c22" stroke-width="2.4" stroke-linejoin="round"/>` : `<rect x="-14" y="${-h - 8}" width="28" height="9" rx="2" fill="#cfc7b6" stroke="#3b2c22" stroke-width="2.4"/>`}
        <path d="M-10 ${-h * 0.55} q6 6 0 14 M10 ${-h * 0.3} q-6 5 0 11" fill="none" stroke="#5fae7a" stroke-width="3" stroke-linecap="round"/></g>`;
    let bub = '';
    for (let i = 0; i < 9; i++) bub += `<circle class="v6s-abub" style="animation-delay:${(i * 0.7).toFixed(1)}s" cx="${30 + i * 37}" cy="${170 - (i % 3) * 20}" r="${2 + (i % 3)}"/>`;
    return `<svg class="v6s-altar${awake ? ' awake' : ''}" viewBox="0 0 360 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="海神祭坛">
      <defs>
        <linearGradient id="${p}sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d7ea6"/><stop offset=".6" stop-color="#17506f"/><stop offset="1" stop-color="#0d3248"/></linearGradient>
        <radialGradient id="${p}glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="rgba(255,236,170,.95)"/><stop offset="1" stop-color="rgba(255,236,170,0)"/></radialGradient>
        <radialGradient id="${p}halo" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="rgba(160,255,240,${awake ? 0.55 : 0.18})"/><stop offset="1" stop-color="rgba(160,255,240,0)"/></radialGradient>
      </defs>
      <rect width="360" height="220" fill="url(#${p}sea)"/>
      <g fill="rgba(200,240,255,.08)"><path d="M60 0 L90 0 L150 220 L100 220Z"/><path d="M200 0 L224 0 L270 220 L232 220Z"/><path d="M300 0 L318 0 L350 220 L322 220Z"/></g>
      <ellipse cx="180" cy="96" rx="140" ry="80" fill="url(#${p}halo)"/>
      <path d="M0 178 C60 168 110 176 180 170 C250 164 300 174 360 168 V220 H0 Z" fill="#d8c79a" stroke="#3b2c22" stroke-width="2.4"/>
      <g transform="translate(180 60)"><path d="M-46 78 L-40 -18 Q0 -40 40 -18 L46 78 Z" fill="#a8a192" stroke="#3b2c22" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M-40 -18 Q0 -40 40 -18" fill="none" stroke="#3b2c22" stroke-width="1.4" transform="translate(0 8)"/>
        <g transform="translate(0 22) scale(.44) translate(-60 -60)" opacity="${awake ? 1 : 0.75}">${this._god ? this._god(p + 'r', awake ? 'happy' : 'neutral').replace(/url\(#[^)]+\)/g, awake ? '#bfeff0' : '#c9c2b2') : ''}</g>
        <path d="M-30 50 l14 -10 l10 12 l14 -14 l10 10 l12 -6" fill="none" stroke="rgba(59,44,34,.5)" stroke-width="1.6"/>
        <path d="M30 -10 q10 18 4 40" fill="none" stroke="#5fae7a" stroke-width="3.4" stroke-linecap="round"/></g>
      ${pillar(66, 84, true, -3)}${pillar(294, 64, true, 4)}${pillar(108, 52, false)}
      <g transform="translate(250 158) rotate(-80)"><rect x="-9" y="-56" width="18" height="56" fill="#b9b2a2" stroke="#3b2c22" stroke-width="2.4"/></g>
      <path d="M96 160 Q180 140 264 160 L272 178 Q180 160 88 178 Z" fill="#cfc7b6" stroke="#3b2c22" stroke-width="2.6" stroke-linejoin="round"/>
      ${shell(140, done[0], 0)}${shell(180, done[1], 1)}${shell(220, done[2], 2)}
      <g stroke="#3b2c22" stroke-width="2" stroke-linejoin="round">
        <path d="M24 178 C20 160 30 150 26 136 M24 178 C34 166 40 160 38 146" fill="none" stroke="#ff8aa0" stroke-width="5" stroke-linecap="round"/>
        <path d="M330 176 C326 158 336 150 334 132 M330 176 C340 166 344 156 342 144" fill="none" stroke="#ffb86b" stroke-width="5" stroke-linecap="round"/>
      </g>
      <g fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.4">${bub}</g>
    </svg>`;
  },

  /** A treasure-map parchment: o.zoneName, o.fx (0..1 along the site), o.seed. */
  mapSvg(o = {}) {
    const fx = Math.max(0.08, Math.min(0.92, o.fx ?? 0.5)), x = 30 + fx * 300, seed = o.seed || 7;
    const r = n => { const s = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return s - Math.floor(s); };
    let floor = 'M20 150';
    for (let i = 0; i <= 12; i++) floor += ` L${20 + i * 26} ${150 + (r(i) - 0.5) * 26}`;
    floor += ' L332 190 L20 190 Z';
    let path = `M40 52`;
    for (let i = 1; i <= 5; i++) path += ` Q${40 + (x - 40) * (i - 0.5) / 5 + (r(i + 20) - 0.5) * 40} ${52 + i * 14 + (r(i + 30) - 0.5) * 30} ${40 + (x - 40) * i / 5} ${52 + i * 16}`;
    return `<svg class="v6s-mapsvg" viewBox="0 0 352 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="藏宝图：${o.zoneName || ''}">
      <path d="M8 14 Q24 4 44 12 Q90 2 140 10 Q200 0 250 10 Q300 2 344 14 Q350 60 342 110 Q352 160 340 198 Q290 208 240 200 Q170 210 110 200 Q50 210 12 198 Q2 150 10 100 Q0 50 8 14 Z" fill="#f1dfb4" stroke="#6b4f3a" stroke-width="2.6"/>
      <path d="M20 40 H332" stroke="rgba(107,79,58,.25)" stroke-width="1" stroke-dasharray="3 5"/>
      <path d="${floor}" fill="#e2c98e" stroke="#6b4f3a" stroke-width="2"/>
      <g fill="none" stroke="#6b4f3a" stroke-width="1.6" stroke-linecap="round" opacity=".7"><path d="M24 34 q8 -6 16 0 t16 0 t16 0"/><path d="M260 30 q8 -6 16 0 t16 0"/></g>
      <path d="M30 40 l14 -14 l14 14 Z" fill="#a8d0d8" stroke="#6b4f3a" stroke-width="1.6"/>
      <path d="${path}" fill="none" stroke="#b0402e" stroke-width="2.4" stroke-dasharray="6 6" stroke-linecap="round"/>
      <g transform="translate(${x.toFixed(1)} ${(52 + 5 * 16).toFixed(1)})"><path d="M-11 -11 L11 11 M11 -11 L-11 11" stroke="#b0402e" stroke-width="5" stroke-linecap="round"/><circle r="18" fill="none" stroke="#b0402e" stroke-width="1.4" stroke-dasharray="3 4"/></g>
      <g transform="translate(306 160)"><circle r="20" fill="#f6e8c6" stroke="#6b4f3a" stroke-width="1.6"/><path d="M0 -17 L4 0 L0 17 L-4 0 Z" fill="#b0402e" stroke="#6b4f3a" stroke-width="1"/><text y="-21" text-anchor="middle" font-size="9" fill="#6b4f3a" font-weight="700">北</text></g>
      <text x="176" y="30" text-anchor="middle" font-size="15" font-weight="800" fill="#6b4f3a">${o.zoneName || '海底'} · 藏宝图</text>
    </svg>`;
  },

  /* ---------- canvas painters ---------- */
  _ol: '#26323b',
  /** Ruins on the horizon while trolling: o.glow 0..1, o.s scale. (x,y) = waterline centre. */
  horizonAltar(ctx, x, y, s, t, glow = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineWidth = 2.2; ctx.strokeStyle = this._ol;
    if (glow > 0) {
      const g = ctx.createRadialGradient(0, -26, 2, 0, -26, 70);
      g.addColorStop(0, `rgba(170,255,240,${0.55 * glow})`); g.addColorStop(1, 'rgba(170,255,240,0)');
      ctx.fillStyle = g; ctx.fillRect(-80, -100, 160, 110);
      ctx.fillStyle = `rgba(255,246,200,${0.18 * glow * (0.7 + 0.3 * Math.sin(t * 2))})`; ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(6, -40); ctx.lineTo(18, -140); ctx.lineTo(-18, -140); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#8f9a96'; // rock
    ctx.beginPath(); ctx.moveTo(-46, 2); ctx.quadraticCurveTo(-34, -12, -18, -10); ctx.quadraticCurveTo(0, -16, 20, -9); ctx.quadraticCurveTo(38, -10, 48, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c7c0ae';
    const col = (cx, h, broken) => { ctx.beginPath(); ctx.rect(cx - 4, -10 - h, 8, h); ctx.fill(); ctx.stroke(); if (broken) { ctx.beginPath(); ctx.moveTo(cx - 4, -10 - h); ctx.lineTo(cx - 1, -14 - h); ctx.lineTo(cx + 2, -11 - h); ctx.lineTo(cx + 4, -15 - h); ctx.lineTo(cx + 4, -10 - h); ctx.fill(); ctx.stroke(); } else { ctx.beginPath(); ctx.rect(cx - 6, -14 - h, 12, 4); ctx.fill(); ctx.stroke(); } };
    col(-26, 30, true); col(26, 22, true); col(-10, 38, false); col(10, 38, false);
    ctx.beginPath(); ctx.moveTo(-16, -52); ctx.quadraticCurveTo(0, -66, 16, -52); ctx.lineTo(16, -47); ctx.quadraticCurveTo(0, -60, -16, -47); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = glow > 0 ? '#ffe9a8' : '#a9a28f'; ctx.beginPath(); ctx.arc(0, -58, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#5fae7a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-26, -30); ctx.quadraticCurveTo(-20, -22, -26, -14); ctx.stroke();
    ctx.restore();
  },
  /** The cute pirate ship「横行号」(crab captain + a cat deckhand). (x,y) waterline centre, facing left (towards us). */
  pirateShip(ctx, x, y, s, t, o = {}) {
    const ol = this._ol, rock = Math.sin(t * 1.6) * 0.04, hit = o.hit || 0;
    ctx.save(); ctx.translate(x + (hit ? Math.sin(t * 60) * 3 * hit : 0), y + Math.sin(t * 1.6) * 3 * s); ctx.rotate(rock); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ol; ctx.lineWidth = 2.6;
    // mast + sails
    ctx.fillStyle = '#7a4e2c'; ctx.fillRect(-3, -118, 6, 104); ctx.strokeRect(-3, -118, 6, 104);
    ctx.fillStyle = '#3a3550';
    ctx.beginPath(); ctx.moveTo(-40, -104); ctx.quadraticCurveTo(-2, -96, 36, -104); ctx.quadraticCurveTo(44, -76, 38, -48); ctx.quadraticCurveTo(-2, -42, -38, -48); ctx.quadraticCurveTo(-46, -76, -40, -104); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4a4466'; ctx.fillRect(16, -70, 12, 10); ctx.strokeRect(16, -70, 12, 10); // a patch
    // emblem: a crab claw holding a fish bone (original badge)
    ctx.save(); ctx.translate(-2, -76); ctx.strokeStyle = '#f4ead2'; ctx.fillStyle = '#f4ead2'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-12, 8); ctx.quadraticCurveTo(-18, -4, -8, -12); ctx.lineTo(-6, -4); ctx.lineTo(-2, -10); ctx.quadraticCurveTo(4, -2, -4, 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, 6); ctx.lineTo(18, -8); ctx.stroke(); for (let i = 0; i < 3; i++) { const u = 6 + i * 4, v = 2 - i * 3.6; ctx.beginPath(); ctx.moveTo(u - 3, v - 3); ctx.lineTo(u + 3, v + 3); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(18, -8); ctx.lineTo(22, -14); ctx.lineTo(24, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
    // flag
    const fw = Math.sin(t * 5) * 3;
    ctx.fillStyle = '#c0303a'; ctx.beginPath(); ctx.moveTo(3, -118); ctx.quadraticCurveTo(16, -122 + fw, 28, -116); ctx.lineTo(3, -108); ctx.closePath(); ctx.fill(); ctx.stroke();
    // hull
    ctx.fillStyle = '#8a5a3a';
    ctx.beginPath(); ctx.moveTo(-62, -18); ctx.lineTo(58, -18); ctx.quadraticCurveTo(66, -22, 70, -32); ctx.lineTo(74, -14); ctx.quadraticCurveTo(52, 12, 0, 12); ctx.quadraticCurveTo(-46, 12, -64, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e0b450'; ctx.fillRect(-58, -12, 120, 5); ctx.strokeRect(-58, -12, 120, 5);
    ctx.fillStyle = '#2a1e18'; for (const cx of [-34, -8, 18]) { ctx.beginPath(); ctx.arc(cx, -1, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    // cannon poking out at the bow
    ctx.fillStyle = '#3a3a44'; ctx.beginPath(); ctx.rect(-74, -26, 16, 8); ctx.fill(); ctx.stroke();
    // crab captain at the bow
    ctx.save(); ctx.translate(-36, -24);
    ctx.fillStyle = '#ff7a5c'; ctx.beginPath(); ctx.ellipse(0, -10, 13, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -18); ctx.lineTo(-7, -26); ctx.moveTo(6, -18); ctx.lineTo(7, -26); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-7, -28, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a2433'; ctx.beginPath(); ctx.arc(7, -28, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1410'; ctx.beginPath(); ctx.arc(-6.4, -27.6, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2638'; ctx.beginPath(); ctx.moveTo(-14, -32); ctx.quadraticCurveTo(0, -46, 14, -32); ctx.quadraticCurveTo(0, -36, -14, -32); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff7a5c'; const wave = Math.sin(t * 4) * 0.3;
    ctx.save(); ctx.translate(-14, -10); ctx.rotate(-0.6 + wave); ctx.beginPath(); ctx.ellipse(-6, 0, 7, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.restore();
    // cat deckhand at the stern (striped shirt, bandana)
    ctx.save(); ctx.translate(34, -22);
    ctx.fillStyle = '#f4f2ee'; ctx.beginPath(); ctx.ellipse(0, -4, 9, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#3a5aa8'; ctx.lineWidth = 2; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-8, -4 + i * 4); ctx.lineTo(8, -4 + i * 4); ctx.stroke(); }
    ctx.strokeStyle = ol; ctx.lineWidth = 2.4; ctx.fillStyle = '#ffc48a';
    ctx.beginPath(); ctx.arc(0, -17, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, -21); ctx.lineTo(-6, -30); ctx.lineTo(-2, -25); ctx.moveTo(8, -21); ctx.lineTo(6, -30); ctx.lineTo(2, -25); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c0303a'; ctx.beginPath(); ctx.moveTo(-9, -21); ctx.quadraticCurveTo(0, -30, 9, -21); ctx.lineTo(13, -18); ctx.lineTo(9, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1410'; ctx.beginPath(); ctx.arc(-3, -16, 1.4, 0, Math.PI * 2); ctx.arc(3, -16, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (o.smoke > 0) { ctx.fillStyle = `rgba(230,230,230,${o.smoke})`; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-80 - i * 8, -24 - i * 5, 6 + i * 2, 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore();
  },
  /** Our little 小鲸号 for the cannon game (facing right). */
  ourBoat(ctx, x, y, s, t, o = {}) {
    const ol = this._ol, hit = o.hit || 0;
    ctx.save(); ctx.translate(x + (hit ? Math.sin(t * 60) * 3 * hit : 0), y + Math.sin(t * 1.8 + 1) * 3 * s); ctx.rotate(Math.sin(t * 1.8) * 0.03); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ol; ctx.lineWidth = 2.6;
    ctx.fillStyle = '#eef2ee'; ctx.beginPath(); ctx.rect(-26, -44, 30, 26); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2f6fa8'; ctx.beginPath(); ctx.moveTo(-30, -44); ctx.lineTo(8, -44); ctx.lineTo(2, -52); ctx.lineTo(-24, -52); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a8d8ec'; ctx.fillRect(-20, -38, 8, 8); ctx.strokeRect(-20, -38, 8, 8); ctx.fillRect(-8, -38, 8, 8); ctx.strokeRect(-8, -38, 8, 8);
    ctx.fillStyle = '#f4f6f2'; ctx.beginPath(); ctx.moveTo(-52, -18); ctx.lineTo(50, -18); ctx.quadraticCurveTo(60, -20, 64, -30); ctx.lineTo(62, -10); ctx.quadraticCurveTo(44, 10, 0, 10); ctx.quadraticCurveTo(-40, 10, -54, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2f6fa8'; ctx.fillRect(-50, -14, 106, 5); ctx.strokeRect(-50, -14, 106, 5);
    ctx.fillStyle = '#3a3a44'; ctx.beginPath(); ctx.rect(48, -30, 18, 8); ctx.fill(); ctx.stroke(); // the deck cannon (a water cannon really)
    // the white cat with a little bandana
    ctx.save(); ctx.translate(30, -26);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -8, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, -12); ctx.lineTo(-7, -22); ctx.lineTo(-2, -17); ctx.moveTo(8, -12); ctx.lineTo(7, -22); ctx.lineTo(2, -17); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a3a50'; ctx.beginPath(); ctx.arc(-3.2, -8, 1.6, 0, Math.PI * 2); ctx.arc(3.2, -8, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,165,.5)'; ctx.beginPath(); ctx.ellipse(-6, -4, 2.6, 1.4, 0, 0, Math.PI * 2); ctx.ellipse(6, -4, 2.6, 1.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  },
  /** The buried treasure spot on the seabed: prog 0..1 (digging), open 0..1 (chest lid). */
  digSpot(ctx, x, y, t, prog = 0, open = 0) {
    const ol = this._ol;
    ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ol; ctx.lineWidth = 2.4;
    if (open <= 0) {
      ctx.fillStyle = '#d9c48e'; ctx.beginPath(); ctx.ellipse(0, -4, 40 * (1 - prog * 0.35), 12 * (1 - prog * 0.5), 0, Math.PI, 0); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#c0303a'; ctx.lineWidth = 5;
      const a = 0.85 + 0.15 * Math.sin(t * 4);
      ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(-12, -14); ctx.lineTo(12, -2); ctx.moveTo(12, -14); ctx.lineTo(-12, -2); ctx.stroke(); ctx.globalAlpha = 1;
      // little marker post with a crab pennant
      ctx.strokeStyle = ol; ctx.lineWidth = 2.4; ctx.fillStyle = '#8a5a34'; ctx.beginPath(); ctx.rect(26, -52, 5, 48); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c0303a'; ctx.beginPath(); ctx.moveTo(31, -52); ctx.lineTo(50, -46 + Math.sin(t * 3) * 2); ctx.lineTo(31, -40); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (prog > 0) { ctx.fillStyle = '#c9b07a'; for (let i = 0; i < 6; i++) { const u = (t * 3 + i * 0.6) % 1; ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.arc((i % 2 ? 1 : -1) * (8 + u * 26), -10 - u * 30 + u * u * 26, 3, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
      const tw = Math.max(0, Math.sin(t * 2.6)); if (tw > 0.5) { const s = 4 + tw * 6; ctx.strokeStyle = `rgba(255,246,210,${tw})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-28 - s, -24); ctx.lineTo(-28 + s, -24); ctx.moveTo(-28, -24 - s); ctx.lineTo(-28, -24 + s); ctx.stroke(); }
    } else {
      const lid = Math.min(1, open);
      ctx.fillStyle = '#d9c48e'; ctx.beginPath(); ctx.ellipse(0, 0, 46, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const g = ctx.createRadialGradient(0, -24, 0, 0, -24, 70); g.addColorStop(0, `rgba(255,230,150,${0.7 * (1 - lid * 0.5)})`); g.addColorStop(1, 'rgba(255,230,150,0)'); ctx.fillStyle = g; ctx.fillRect(-70, -90, 140, 100);
      ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.rect(-26, -30, 52, 28); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0b450'; ctx.fillRect(-20, -30, 6, 28); ctx.fillRect(14, -30, 6, 28); ctx.strokeRect(-20, -30, 6, 28); ctx.strokeRect(14, -30, 6, 28);
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-23, -34, 46, 5);
      ctx.save(); ctx.translate(-26, -30); ctx.rotate(-lid * 1.9); ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10); ctx.quadraticCurveTo(26, -22, 52, -10); ctx.lineTo(52, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  },

  /* ---------- restored prehistoric species: extra strokes over the Fish 2.0 body ---------- */
  /** Called by the Fish2.draw wrap in js/v6s_rare.js with the same transform as the body (model units, head at +L/2). */
  fossilOverlay(ctx, m, kind, o) {
    const L = m.L, hh = m.hh, lw = Math.max(0.6, (m.lw || 0.8) * 1.6);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (kind === 'dunk') { // 邓氏鱼: bony head shield + self-sharpening jaw blades
      const hx = L * 0.5;
      ctx.fillStyle = 'rgba(70,82,88,0.92)'; ctx.strokeStyle = '#1e2a30'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(hx + L * 0.02, -hh * 0.2); ctx.quadraticCurveTo(hx - L * 0.06, -hh * 1.05, hx - L * 0.3, -hh * 0.9); ctx.lineTo(hx - L * 0.34, hh * 0.15); ctx.quadraticCurveTo(hx - L * 0.12, hh * 0.25, hx + L * 0.02, -hh * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,210,214,0.55)'; ctx.lineWidth = lw * 0.7;
      ctx.beginPath(); ctx.moveTo(hx - L * 0.08, -hh * 0.7); ctx.lineTo(hx - L * 0.14, hh * 0.1); ctx.moveTo(hx - L * 0.2, -hh * 0.85); ctx.lineTo(hx - L * 0.24, hh * 0.15); ctx.stroke();
      ctx.fillStyle = '#e8e2cc'; ctx.strokeStyle = '#1e2a30'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(hx + L * 0.03, hh * 0.02); ctx.lineTo(hx - L * 0.02, hh * 0.32); ctx.lineTo(hx - L * 0.05, hh * 0.06); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx + L * 0.02, hh * 0.28); ctx.lineTo(hx - L * 0.03, hh * 0.02); ctx.lineTo(hx - L * 0.07, hh * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (kind === 'heli') { // 旋齿鲨: the famous tooth whorl in the lower jaw
      const cx = L * 0.36, cy = hh * 0.62, R = hh * 0.62;
      ctx.fillStyle = 'rgba(232,226,204,0.95)'; ctx.strokeStyle = '#2a2622'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 5, r = R * (0.12 + 0.86 * i / 40); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      ctx.stroke();
      ctx.fillStyle = '#fffaf0';
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = R; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - 0.18) * r, cy + Math.sin(a - 0.18) * r); ctx.lineTo(cx + Math.cos(a) * r * 1.22, cy + Math.sin(a) * r * 1.22); ctx.lineTo(cx + Math.cos(a + 0.18) * r, cy + Math.sin(a + 0.18) * r); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
  },
  /** 菊石 — a coiled-shell ammonite drawn whole (it has no fish body). Colours from the model's genes. */
  ammonite(ctx, m, x, y, o) {
    const ph = m.ph, L = m.L, s = o.scale || 1, f = o.facing || 1, t = o.time || 0;
    const hsl = (c, dl = 0, a = 1) => `hsla(${c.h.toFixed(0)},${c.s.toFixed(0)}%,${Math.max(4, Math.min(96, c.l + dl)).toFixed(0)}%,${a})`;
    const R = L * 0.42;
    ctx.save(); ctx.translate(x, y); ctx.scale(f * s, s); ctx.rotate(Math.sin(t * 1.3) * 0.05);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const lw = Math.max(0.8, (m.lw || 0.8) * 2.2), ol = '#2a2016';
    // tentacles out of the aperture (front = +x)
    ctx.strokeStyle = hsl(ph.second || ph.base, 10); ctx.lineWidth = R * 0.13;
    for (let i = 0; i < 6; i++) { const yy = -R * 0.25 + i * R * 0.12, w = Math.sin(t * 3 + i) * R * 0.1; ctx.beginPath(); ctx.moveTo(R * 0.7, yy); ctx.quadraticCurveTo(R * 1.05, yy + w, R * 1.3, yy + w * 1.6 + (i - 2.5) * R * 0.06); ctx.stroke(); }
    ctx.strokeStyle = ol; ctx.lineWidth = lw * 0.6;
    for (let i = 0; i < 6; i++) { const yy = -R * 0.25 + i * R * 0.12, w = Math.sin(t * 3 + i) * R * 0.1; ctx.beginPath(); ctx.moveTo(R * 1.18, yy + w * 1.3 + (i - 2.5) * R * 0.05); ctx.lineTo(R * 1.3, yy + w * 1.6 + (i - 2.5) * R * 0.06); ctx.stroke(); }
    // shell
    const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.05);
    g.addColorStop(0, hsl(ph.base, 22)); g.addColorStop(0.6, hsl(ph.base, 0)); g.addColorStop(1, hsl(ph.base, -18));
    ctx.fillStyle = g; ctx.strokeStyle = ol; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // aperture lip
    ctx.fillStyle = hsl(ph.belly || ph.base, 8); ctx.beginPath(); ctx.ellipse(R * 0.72, 0, R * 0.22, R * 0.42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // the coil + ribs
    ctx.lineWidth = lw * 0.9; ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const a = -i / 60 * Math.PI * 4.6, r = R * (0.95 - 0.85 * i / 60); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.stroke();
    ctx.strokeStyle = hsl(ph.second || ph.base, -10, 0.75); ctx.lineWidth = lw * 0.6;
    for (let i = 2; i < 26; i++) { const a = -i / 26 * Math.PI * 2.6, r0 = R * (0.95 - 0.85 * (i / 26) * 0.55), r1 = r0 * 0.62; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.quadraticCurveTo(Math.cos(a + 0.08) * (r0 + r1) / 2, Math.sin(a + 0.08) * (r0 + r1) / 2, Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke(); }
    // eye
    ctx.fillStyle = '#1a1410'; ctx.beginPath(); ctx.arc(R * 0.82, -R * 0.12, R * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(R * 0.8, -R * 0.14, R * 0.025, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 0.5, R * 0.25, R * 0.12, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },
});

/* ---------- rare decor from pirate chests (registered into the tank catalog) ---------- */
if (typeof DECOR_DEFS !== 'undefined') Object.assign(DECOR_DEFS, {
  deco_v6s_ship:   { name: '横行号模型', beauty: 42, plant: 0, w: 96, h: 92, limited: 'pirate' },
  deco_v6s_statue: { name: '潮音石像',   beauty: 55, plant: 0, w: 70, h: 104, limited: 'pirate' },
});
if (typeof Decor !== 'undefined' && Decor.body) {
  Object.assign(Decor.body, {
    deco_v6s_ship(g, s, rnd, t) {
      // a little pirate ship in a sandy cradle (no colours from real flags)
      g.lineJoin = 'round';
      g.fillStyle = 'rgb(205,186,140)'; g.beginPath(); g.ellipse(0, -4 * s, 44 * s, 8 * s, 0, Math.PI, 0); g.fill();
      g.fillStyle = 'rgb(120,78,44)'; g.fillRect(-2 * s, -86 * s, 4 * s, 70 * s);
      g.fillStyle = 'rgb(58,53,80)'; g.beginPath(); g.moveTo(-26 * s, -78 * s); g.quadraticCurveTo(0, -72 * s, 24 * s, -78 * s); g.lineTo(26 * s, -40 * s); g.quadraticCurveTo(0, -36 * s, -26 * s, -40 * s); g.closePath(); g.fill();
      g.fillStyle = 'rgb(244,234,210)'; g.beginPath(); g.arc(0, -60 * s, 6 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgb(192,48,58)'; g.beginPath(); g.moveTo(2 * s, -86 * s); g.lineTo(18 * s, -82 * s); g.lineTo(2 * s, -76 * s); g.fill();
      g.fillStyle = 'rgb(138,90,58)'; g.beginPath(); g.moveTo(-42 * s, -24 * s); g.lineTo(40 * s, -24 * s); g.quadraticCurveTo(46 * s, -28 * s, 48 * s, -34 * s); g.lineTo(46 * s, -16 * s); g.quadraticCurveTo(30 * s, -4 * s, 0, -4 * s); g.quadraticCurveTo(-30 * s, -4 * s, -44 * s, -14 * s); g.closePath(); g.fill();
      g.fillStyle = 'rgb(224,180,80)'; g.fillRect(-40 * s, -20 * s, 84 * s, 3 * s);
      g.fillStyle = 'rgb(42,30,24)'; for (const cx of [-22, 0, 20]) { g.beginPath(); g.arc(cx * s, -12 * s, 3 * s, 0, Math.PI * 2); g.fill(); }
    },
    deco_v6s_statue(g, s) {
      // a small stone statue of 潮音 on a plinth, with a pearl that glows faintly
      g.fillStyle = 'rgb(160,154,138)'; g.fillRect(-26 * s, -20 * s, 52 * s, 20 * s);
      g.fillStyle = 'rgb(186,180,164)'; g.fillRect(-30 * s, -24 * s, 60 * s, 6 * s);
      g.fillStyle = 'rgb(176,196,192)';
      g.beginPath(); g.moveTo(-20 * s, -24 * s); g.quadraticCurveTo(-22 * s, -60 * s, 0, -64 * s); g.quadraticCurveTo(22 * s, -60 * s, 20 * s, -24 * s); g.closePath(); g.fill();
      g.beginPath(); g.ellipse(0, -76 * s, 17 * s, 15 * s, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(-14 * s, -82 * s); g.lineTo(-24 * s, -100 * s); g.lineTo(-6 * s, -88 * s); g.moveTo(14 * s, -82 * s); g.lineTo(24 * s, -100 * s); g.lineTo(6 * s, -88 * s); g.fill();
      g.strokeStyle = 'rgb(110,122,118)'; g.lineWidth = 1.6 * s; g.beginPath(); g.arc(-6 * s, -77 * s, 2.6 * s, Math.PI * 1.1, Math.PI * 1.9); g.arc(6 * s, -77 * s, 2.6 * s, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      g.fillStyle = 'rgb(255,250,220)'; g.beginPath(); g.arc(0, -46 * s, 5 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,240,180,0.3)'; g.beginPath(); g.arc(0, -46 * s, 11 * s, 0, Math.PI * 2); g.fill();
    },
  });
}
