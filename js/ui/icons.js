'use strict';
// AquaWorld — UI icon set (docs/ART_DIRECTION.md §4)
// 24×24 grid · 1.75 stroke · round caps/joins · currentColor · duotone (20% same-colour fill).
// ICONS: name → full SVG string (24px). icon(name, size) returns the same SVG at any size.
// Classic script: defines the globals ICONS, icon(), iconFor().

const _ICON_BODIES = (() => {
  const D = ' fill="currentColor" fill-opacity=".2"';        // duotone fill face
  const S = ' fill="currentColor" stroke="none"';            // solid dot (eyes, pellets)
  const rot = (n, step, body) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${i * step} 12 12)">${body}</g>`).join('');
  const r1 = v => Math.round(v * 100) / 100;

  // Gear outline: 8 rounded teeth
  const gear = (() => {
    const pts = [], N = 8, ro = 9.2, ri = 7.1;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2, w = Math.PI / N;
      const seq = [[ri, a - w * 0.62], [ro, a - w * 0.32], [ro, a + w * 0.32], [ri, a + w * 0.62]];
      for (const [r, t] of seq) pts.push(`${r1(12 + r * Math.cos(t))} ${r1(12 + r * Math.sin(t))}`);
    }
    return 'M' + pts.join('L') + 'Z';
  })();

  // Straight rays around (cx,cy) at the given angles (deg, 0 = up, clockwise)
  const rays = (cx, cy, r0, r1_, degs) => '<path d="' + degs.map(d => {
    const a = (d - 90) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return `M${r1(cx + r0 * c)} ${r1(cy + r0 * s)}L${r1(cx + r1_ * c)} ${r1(cy + r1_ * s)}`;
  }).join('') + '"/>';
  const sunRays = (r0, r1_, n = 8) => rot(n, 360 / n, `<path d="M12 ${12 - r0}V${12 - r1_}"/>`);
  const cloud = 'M7.2 19.5h9.6a4 4 0 0 0 .3-8 5.6 5.6 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7.2 19.5z';
  const cloudHi = 'M7.2 15.5h9.6a4 4 0 0 0 .3-8 5.6 5.6 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7.2 15.5z';
  const fishBody = (x, y, s = 1) =>
    `<path d="M${x} ${y}c${1.4 * s} -1.6 ${3.8 * s} -1.6 ${5.2 * s} 0 ${-1.4 * s} 1.6 ${-3.8 * s} 1.6 ${-5.2 * s} 0z"/><path d="M${x + 5.2 * s} ${y}l${2 * s} -1.4v2.8z"/>`;

  return {
    /* ── Scenes ─────────────────────────────── */
    city: `<path${D} d="M8.5 20.5V4.5h7v16"/><path${D} d="M3.5 20.5v-10l5-2.5"/><path d="M15.5 10.5h4a1 1 0 0 1 1 1v9"/><path d="M2.5 20.5h19"/><path d="M11 8h2M11 11.5h2M11 15h2M5.8 13.5h.4M5.8 17h.4M18 14h.4M18 17.5h.4"/>`,
    tank: `<path${D} stroke="none" d="M3.5 10.6c2.1 1.2 4.2 1.2 6.3 0s4.2-1.2 6.3 0 3.6 1 4.4.6V17a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3z"/><rect x="3.5" y="4.5" width="17" height="15.5" rx="3"/><path d="M3.5 10.6c2.1 1.2 4.2 1.2 6.3 0s4.2-1.2 6.3 0 3.6 1 4.4.6"/>${fishBody(8, 15.4)}<circle cx="17.2" cy="13.6" r=".9"/>`,
    fishing: `<path d="M3.5 20.5L15.5 4"/><path d="M15.5 4c2.4 1.5 3.5 4 3.5 6.4"/><circle${D} cx="19" cy="12.2" r="1.8"/><path d="M19 14v3.6a1.9 1.9 0 0 1-3.8 0v-.9"/><path d="M5.2 17.6l2.4 1.8"/>`,
    breed: `<path${D} d="M12 10.8s-3.4-2-3.4-4.3a1.75 1.75 0 0 1 3.4-.8 1.75 1.75 0 0 1 3.4.8c0 2.3-3.4 4.3-3.4 4.3z"/><path d="M2.8 16.5c1.6-2.3 5-2.5 7.7 0-2.7 2.5-6.1 2.3-7.7 0z"/><path d="M2.8 16.5L1.6 15M2.8 16.5L1.6 18"/><path d="M21.2 16.5c-1.6-2.3-5-2.5-7.7 0 2.7 2.5 6.1 2.3 7.7 0z"/><path d="M21.2 16.5l1.2-1.5M21.2 16.5l1.2 1.5"/>`,

    /* ── Panels ─────────────────────────────── */
    basket: `<path${D} d="M3.5 10.5h17l-1.5 8.3a2 2 0 0 1-2 1.7H7a2 2 0 0 1-2-1.7z"/><path d="M7.5 10.5V9a4.5 4.5 0 0 1 9 0v1.5"/><path d="M2.5 10.5h19"/><path d="M9 13.5v4M12 13.5v4M15 13.5v4"/>`,
    codex: `<path${D} d="M12 6.8C10 5.2 7 4.6 3.5 5v13.2c3.5-.4 6.5.2 8.5 1.8"/><path${D} d="M12 6.8c2-1.6 5-2.2 8.5-1.8v13.2c-3.5-.4-6.5.2-8.5 1.8"/><path d="M12 6.8V20"/><path d="M6 9.5h3M6 12.5h3"/>${fishBody(14.2, 11.6, 0.75)}`,
    library: `<path d="M7.5 3.5h10.5a2.5 2.5 0 0 1 2.5 2.5v10"/><rect${D} x="3.5" y="7" width="14" height="13.5" rx="2.5"/>${fishBody(6.4, 13.8)}<circle cx="8.4" cy="13.5" r=".5"${S}/>`,
    save: `<path${D} d="M5 3.5h10.6l4.9 4.9V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z"/><path d="M7.5 3.5V8h7V3.5"/><rect x="7" y="13" width="10" height="7.5" rx="1.2"/>`,
    settings: `<path${D} d="${gear}"/><circle cx="12" cy="12" r="3"/>`,

    /* ── Toggles / tools ───────────────────── */
    'sound-on': `<path${D} d="M4 9.2h3L11.5 5v14L7 14.8H4a1 1 0 0 1-1-1V10.2a1 1 0 0 1 1-1z"/><path d="M15 9.2a3.8 3.8 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/>`,
    'sound-low': `<path${D} d="M4 9.2h3L11.5 5v14L7 14.8H4a1 1 0 0 1-1-1V10.2a1 1 0 0 1 1-1z"/><path d="M15 9.2a3.8 3.8 0 0 1 0 5.6"/>`,
    'sound-off': `<path${D} d="M4 9.2h3L11.5 5v14L7 14.8H4a1 1 0 0 1-1-1V10.2a1 1 0 0 1 1-1z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>`,
    music: `<path d="M9 18V6l10.5-2.5v12"/><circle${D} cx="6.5" cy="18" r="2.5"/><circle${D} cx="17" cy="15.5" r="2.5"/><path d="M9 9.5l10.5-2.5"/>`,
    observe: `<path${D} d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><circle cx="13" cy="11" r=".8"${S}/>`,
    feed: `<path${D} d="M3.5 12.5h17c0 4.3-3.8 7.5-8.5 7.5s-8.5-3.2-8.5-7.5z"/><circle cx="8.5" cy="8.4" r="1.3"/><circle cx="12.4" cy="5" r="1.3"/><circle cx="15.6" cy="8.8" r="1.3"/>`,
    food: `<path d="M7.5 3.5h9v3.2h-9z"/><path${D} d="M6.5 6.7h11a1.5 1.5 0 0 1 1.5 1.5V18a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18V8.2a1.5 1.5 0 0 1 1.5-1.5z"/><circle cx="9.5" cy="12.5" r="1.1"${S}/><circle cx="13.8" cy="11.6" r="1.1"${S}/><circle cx="11.6" cy="15.6" r="1.1"${S}/><circle cx="15" cy="16.2" r="1.1"${S}/>`,
    shrimp: `<path${D} d="M18 7.2C11.6 6 6.3 9.4 6.3 14.2c0 3 2.2 5.2 5.3 5.6l.9-2.9c-1.6-.4-2.6-1.5-2.6-3 0-2.8 3.1-5 7.6-4.5z"/><path d="M10.4 11.2l2 2.2M13.4 9.4l1 2.6"/><path d="M18 7.2c1.4-1.6 2.8-2.4 4-2.6M17.9 9.8c1.6.1 3 .8 4.1 1.8"/><circle cx="16.3" cy="8.3" r=".8"${S}/><path d="M11.6 19.8l-2.4 1.6M11.6 19.8l.6 2.1"/>`,
    fry: `<path${D} d="M3.5 14c2.4-4 8.6-4.4 12 0-3.4 4.4-9.6 4-12 0z"/><path d="M15.5 14l3.6-2.6v5.2z"/><circle cx="7.6" cy="13.3" r="1.1"${S}/><circle cx="19.5" cy="5.5" r="1.4"/><circle cx="16.5" cy="8" r=".7"/>`,
    fish: `<path${D} d="M2.5 12c3-4.4 10-5.2 14 0-4 5.2-11 4.4-14 0z"/><path d="M16.5 12l5-4v8z"/><circle cx="7" cy="11.2" r="1"${S}/><path d="M10.5 9c.9.9 1.2 2 .9 3.2"/>`,
    egg: `<path${D} d="M12 3.5c3.6 0 6.5 6 6.5 10a6.5 6.5 0 0 1-13 0c0-4 2.9-10 6.5-10z"/><path d="M9.2 13.2h.1M13.8 11h.1M13 16.4h.1"/>`,
    dna: `<path d="M7 3c0 4.5 10 4.5 10 9s-10 4.5-10 9"/><path d="M17 3c0 4.5-10 4.5-10 9s10 4.5 10 9"/><path d="M8.3 5h7.4M9.6 9.6h4.8M9.6 14.4h4.8M8.3 19h7.4"/>`,

    /* ── Resources ─────────────────────────── */
    coin: `<circle${D} cx="12" cy="12" r="8.5"/><rect x="9.8" y="9.8" width="4.4" height="4.4" rx=".9"/><path d="M7.6 8.4a5.6 5.6 0 0 1 2.4-2" stroke-opacity=".7"/>`,
    pearl: `<path${D} d="M3 14h18c0 3.6-4 6.5-9 6.5S3 17.6 3 14z"/><path d="M7 14.2v3.6M12 14.5v5.8M17 14.2v3.6"/><circle${D} cx="12" cy="9.2" r="4.2"/><path d="M10 7.8a2 2 0 0 1 1.6-1.1"/>`,
    stamina: `<path${D} d="M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z"/>`,
    time: `<circle${D} cx="12" cy="12" r="8.8"/><path d="M12 7.2V12l3.4 2"/>`,

    /* ── Seasons ───────────────────────────── */
    spring: `${rot(5, 72, `<path${D} d="M12 11.2C10.2 9 10.2 5.6 12 3.8c1.8 1.8 1.8 5.2 0 7.4z"/>`)}<circle cx="12" cy="12" r="1.6"/>`,
    summer: `<path${D} d="M3.2 11.6C3.2 7 7.2 3.5 12 3.5s8.8 3.5 8.8 8.1z"/><path d="M12 3.5c-2 2.1-3 4.9-3 8.1M12 3.5c2 2.1 3 4.9 3 8.1"/><path d="M12 11.6v8.9"/><path d="M7 20.5h10"/>`,
    autumn: `<path${D} d="M4.5 19.5C3.6 11.5 9 4.8 19.8 4.2c.4 10.6-6 16-15.3 15.3z"/><path d="M4.5 19.5L14.5 9.5"/><path d="M9 15h4.2M11.8 12.2V8.6"/>`,
    winter: `${rot(6, 60, '<path d="M12 12V3.2M9.8 5L12 6.8 14.2 5"/>')}<circle${D} cx="12" cy="12" r="1.8"/>`,

    /* ── Weather / time of day ─────────────── */
    sunny: `<circle${D} cx="12" cy="12" r="4"/>${sunRays(6.6, 8.8)}`,
    cloudy: `<path d="M9.2 7.2a3.6 3.6 0 0 1 6.4.9"/><path d="M12.4 2.6v1.2M17.6 4.6l-.8.8M7.2 4.6l.8.8"/><path${D} d="${cloud}"/>`,
    rainy: `<path${D} d="${cloudHi}"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>`,
    storm: `<path${D} d="${cloudHi}"/><path d="M12.8 15.5l-2.3 3.4h3l-2 3.1"/>`,
    night: `<path${D} d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/><path d="M17.5 3.5v2.6M16.2 4.8h2.6"/>`,
    fog: `<path${D} d="M7 12.5h10a3.6 3.6 0 0 0 .3-7.2 5.2 5.2 0 0 0-9.9 1.2A3 3 0 0 0 7 12.5z"/><path d="M3.5 15.8h13M7 19h13.5"/>`,
    sunrise: `<path${D} d="M6.8 17a5.2 5.2 0 0 1 10.4 0z"/>${rays(12, 17, 7, 8.8, [-60, -30, 30, 60])}<path d="M2.5 17h19M8 20.5h8"/><path d="M12 8.6V3M9.8 5.2L12 3l2.2 2.2"/>`,
    noon: `<circle${D} cx="12" cy="10" r="3.6"/>${rot(8, 45, '<path d="M12 4.2V2.6"/>').replace(/12 12/g, '12 10')}<path d="M3 20h18"/>`,
    sunset: `<path${D} d="M6.8 17a5.2 5.2 0 0 1 10.4 0z"/>${rays(12, 17, 7, 8.8, [-60, -30, 30, 60])}<path d="M2.5 17h19M8 20.5h8"/><path d="M12 3v5.6M9.8 6.4L12 8.6l2.2-2.2"/>`,

    /* ── Navigation / actions ──────────────── */
    back: `<path d="M19 12H5.5M11 6l-6 6 6 6"/>`,
    close: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,
    'chevron-right': `<path d="M9.5 5.5L16 12l-6.5 6.5"/>`,
    'arrow-right': `<path d="M5 12h13.5M13 6l6 6-6 6"/>`,
    plus: `<path d="M12 5v14M5 12h14"/>`,
    check: `<circle${D} cx="12" cy="12" r="8.8"/><path d="M8 12.3l2.7 2.7L16.2 9.4"/>`,
    info: `<circle${D} cx="12" cy="12" r="8.8"/><path d="M12 11v5.2"/><path d="M12 7.6h.01" stroke-width="2.4"/>`,
    warning: `<path${D} d="M10.3 4.4a2 2 0 0 1 3.4 0l7.4 12.8a2 2 0 0 1-1.7 3H4.6a2 2 0 0 1-1.7-3z"/><path d="M12 9.5v4.2"/><path d="M12 16.8h.01" stroke-width="2.4"/>`,
    trash: `<path d="M4 6.5h16M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7"/><path${D} d="M6 6.5h12l-.9 12.2a2 2 0 0 1-2 1.8H8.9a2 2 0 0 1-2-1.8z"/><path d="M10 10.5v6M14 10.5v6"/>`,
    trophy: `<path${D} d="M7 3.5h10v5.5a5 5 0 0 1-10 0z"/><path d="M7 5.5H4.5a3 3 0 0 0 3 4.3M17 5.5h2.5a3 3 0 0 1-3 4.3"/><path d="M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z"/>`,
    gift: `<rect${D} x="4" y="10" width="16" height="10.5" rx="1.5"/><path d="M3 7.5h18v2.5H3zM12 7.5v13"/><path d="M12 7.5C10.5 4 7.2 3.6 7.2 5.6S10 7.5 12 7.5zM12 7.5c1.5-3.5 4.8-3.9 4.8-1.9S14 7.5 12 7.5z"/>`,
    sleep: `<path${D} d="M17.5 15.5A7.5 7.5 0 1 1 8.2 5a6 6 0 0 0 9.3 10.5z"/><path d="M14 3.5h4l-4 4.5h4"/>`,
    rest: `<path${D} d="M4.5 9.5h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 11h1.2a2.3 2.3 0 0 1 0 4.6h-1.6"/><path d="M8.5 3.5c-.8 1 .8 2 0 3M12.5 3.5c-.8 1 .8 2 0 3"/>`,
    search: `<circle${D} cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4l5 5"/>`,
    up: `<path d="M5 15.5l7-7 7 7"/>`,
    down: `<path d="M5 8.5l7 7 7-7"/>`,
    flat: `<path d="M5 12h14M14.5 7.5L19 12l-4.5 4.5"/>`,

    /* ── Places ────────────────────────────── */
    shop: `<path${D} d="M3.5 9L5 4.5h14L20.5 9a2.1 2.1 0 0 1-4.25 0 2.1 2.1 0 0 1-4.25 0 2.1 2.1 0 0 1-4.25 0A2.1 2.1 0 0 1 3.5 9z"/><path d="M5 12v8.5h14V12"/><path d="M10 20.5v-5h4v5"/>`,
    market: `<path d="M9.8 3.5L12 5.4l2.2-1.9"/><path${D} d="M9.5 6c-3.8 2.6-5.5 6-5.5 8.8A5.7 5.7 0 0 0 9.7 20.5h4.6a5.7 5.7 0 0 0 5.7-5.7c0-2.8-1.7-6.2-5.5-8.8z"/><path d="M9.5 6h5"/>${fishBody(8.6, 14.6)}`,
    bounty: `<rect${D} x="4.5" y="4" width="15" height="16.5" rx="2"/><circle cx="12" cy="4" r="1.4"/><circle cx="12" cy="10.8" r="3"/><path d="M12 6.6v1.4M12 13.6V15M7.8 10.8h1.4M14.8 10.8h1.4"/><path d="M8.5 17.5h7"/>`,
    dock: `<circle${D} cx="12" cy="5" r="2"/><path d="M12 7v13.5M8.5 10.5h7"/><path d="M4.5 13a7.5 7.5 0 0 0 15 0"/><path d="M3 14.4l1.5-1.6 1.6 1.4M21 14.4l-1.5-1.6-1.6 1.4"/>`,
    home: `<path${D} d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M16 7.3V4.5h2.2v4.6"/><path d="M10 20.5v-4.2a2 2 0 0 1 4 0v4.2"/><path d="M12 12.2c-.7-.9-2.2-.6-2.2.6 0 1 1.3 1.7 2.2 2.3.9-.6 2.2-1.3 2.2-2.3 0-1.2-1.5-1.5-2.2-.6z" fill="currentColor" stroke="none"/>`,
    boat: `<path${D} d="M3 15.5h18l-2.3 3.6a2 2 0 0 1-1.7.9H7a2 2 0 0 1-1.7-.9z"/><path d="M12 15.5v-12"/><path${D} d="M12 4l6 9.5h-6z"/><path d="M10 6.5l-4.5 7H10"/>`,
    wave: `<path d="M2.5 8c2 0 2.8-1.8 4.8-1.8S10.1 8 12.1 8s2.8-1.8 4.8-1.8S19.5 8 21.5 8"/><path${D} d="M2.5 12.5c2 0 2.8-1.8 4.8-1.8s2.8 1.8 4.8 1.8 2.8-1.8 4.8-1.8 2.6 1.8 4.6 1.8v4c-2 0-2.6-1.8-4.6-1.8s-2.8 1.8-4.8 1.8-2.8-1.8-4.8-1.8-2.8 1.8-4.8 1.8z"/>`,
    plant: `<path${D} d="M12 20.5C9 15 9 9 12 3.5c3 5.5 3 11.5 0 17z"/><path d="M10.5 20.5C7 18 4.5 14 4.5 9.5c3 1.2 5 3.5 6 6.5"/><path d="M13.5 20.5c3.5-2.5 6-6.5 6-11-3 1.2-5 3.5-6 6.5"/><path d="M6 20.5h12"/>`,
    palm: `<path d="M12.5 9.5c.5 4 0 7.5-1.5 11"/><path${D} d="M12.5 9.5C10.5 6 6.5 5.5 3.5 7.5c3 .5 6 1 9 2z"/><path${D} d="M12.5 9.5c2-3.5 6-4 9-2-3 .5-6 1-9 2z"/><path${D} d="M12.5 9.5C12 6 9.5 3.5 6.5 3.5c2 1.5 4 3.5 6 6z"/><path d="M7.5 20.5h9"/>`,
    coral: `<path d="M12 18v-5.5c0-1.8-3-2.2-3-4.6V5M12 12.5c0-1.6 3.5-2.2 3.5-4.6V4.5M9 8.8C7.2 8.8 6 7.6 6 5.5M15.5 7.6c1.5 0 2.5-1 2.5-2.6M12 15.5c-2 0-4.2-.6-5.2-2.8"/><path${D} d="M5.5 20.5c0-1.8 2.8-2.8 6.5-2.8s6.5 1 6.5 2.8z"/>`,
    lantern: `<path d="M9.5 3.5h5M12 3.5v2"/><path${D} d="M8 7.5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"/><path d="M8 9.5h8M8 14.5h8M10 18.5v2h4v-2"/><path d="M12 11v1.5"/>`,
    bulb: `<path${D} d="M8.5 15.5c0-2.2-2.5-3.4-2.5-6.5a6 6 0 0 1 12 0c0 3.1-2.5 4.3-2.5 6.5z"/><path d="M9 18h6M10 20.5h4"/><path d="M10.5 12.5l1.5-2 1.5 2"/>`,
    reel: `<circle${D} cx="11" cy="13" r="6"/><circle cx="11" cy="13" r="2"/><path d="M11 13l5.5-5.5"/><circle cx="17.5" cy="6.5" r="1.6"/><path d="M5 13H3"/>`,
    spool: `<rect${D} x="6" y="5" width="12" height="14" rx="2"/><path d="M4 5h16M4 19h16"/><path d="M8 9h8M8 12h8M8 15h8" stroke-opacity=".7"/>`,
    hook: `<path d="M14 3v10.5a4.5 4.5 0 0 1-9 0V12"/><path d="M5 12l2.5 2"/><circle${D} cx="14" cy="3.5" r="1.3"/>`,
    energy: `<rect${D} x="4" y="8" width="16" height="8" rx="2.5" transform="rotate(-20 12 12)"/><path d="M11 9.5l-1.8 3.2h3.6L11 16" />`,
    bait: `<path d="M12 3v6.5"/><path${D} d="M12 9.5c2.6 0 4.5 1.6 4.5 3.6 0 2.3-2 3.4-4.5 3.4s-4.5-1.1-4.5-3.4c0-2 1.9-3.6 4.5-3.6z"/><path d="M12 16.5v1.8a2.2 2.2 0 0 0 4.4 0v-.8"/><path d="M9.5 12.2h.01M14.5 12.2h.01" stroke-width="2.2"/>`,
    stone: `<path${D} d="M4 18.5c-1-3.5 1-8 4.5-9.5 1.5-2.5 5.5-3 8-1 3 1 4.5 5.5 3.5 10.5z"/><path d="M3 18.5h18"/><path d="M9.5 12.5c1 .2 2 .9 2.4 2M15 10.5c.8.5 1.3 1.3 1.4 2.3"/>`,
    flask: `<path d="M9.5 3.5h5M10.3 3.5v5.2L5 18a1.7 1.7 0 0 0 1.5 2.5h11A1.7 1.7 0 0 0 19 18l-5.3-9.3V3.5"/><path${D} stroke="none" d="M7.2 14.2h9.6l2.2 3.8a1.7 1.7 0 0 1-1.5 2.5h-11A1.7 1.7 0 0 1 5 18z"/><path d="M7.2 14.2h9.6"/><circle cx="11" cy="17.3" r=".6"${S}/><circle cx="14" cy="16.4" r=".6"${S}/>`,
    palette: `<path${D} d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2.2-.6-1.3.3-2.8 1.8-2.8h1.7a3.5 3.5 0 0 0 3.5-3.5c0-4.7-3.8-8.5-8.5-8.5z"/><circle cx="7.8" cy="11" r="1"${S}/><circle cx="10.5" cy="7.4" r="1"${S}/><circle cx="15" cy="7.8" r="1"${S}/>`,

    /* ── Status ────────────────────────────── */
    lock: `<rect${D} x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 14.4v2.2"/>`,
    star: `<path${D} d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.6l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>`,
    heart: `<path${D} d="M12 19.8s-7.5-4.5-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.5-7.5 10-7.5 10z"/>`,
    sparkle: `<path${D} d="M12 3.5c.7 4.4 2.5 6.2 7 7-4.5.8-6.3 2.6-7 7-.7-4.4-2.5-6.2-7-7 4.5-.8 6.3-2.6 7-7z"/><path d="M19 16.5v3.5M17.2 18.2h3.6"/>`,
  };
})();

const ICONS = Object.fromEntries(Object.entries(_ICON_BODIES).map(([k, b]) => [k,
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${b}</svg>`]));

/** Inline SVG for `name` at `size` px (empty string for unknown names). */
function icon(name, size = 20, cls = '') {
  const b = _ICON_BODIES[name];
  if (!b) return '';
  return `<svg class="ico ico-${name}${cls ? ' ' + cls : ''}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${b}</svg>`;
}

/** Game-content keys → icon names (shop items, zones, market categories, time of day). */
const ICON_FOR = {
  // shop
  brine_shrimp: 'shrimp', fish_food: 'food', tank_light: 'bulb', lucky_bait: 'bait', rare_rod: 'fishing',
  deluxe_tank: 'tank', deco_plant: 'plant', deco_stone: 'stone', deco_coral: 'coral',
  carbon_rod: 'fishing', alloy_rod: 'fishing', master_rod: 'fishing', legend_rod: 'fishing',
  smooth_reel: 'reel', pro_reel: 'reel', braided_line: 'spool', titan_line: 'spool', glow_bait: 'bait', hook_sharp: 'hook', energy_bar: 'energy',
  breed_boost: 'flask', lucky_gene: 'dna', golden_tank: 'trophy', skin_slot: 'palette',
  energy_bar: 'stamina',
  // zones
  river: 'plant', coastal: 'wave', mangrove: 'palm', ocean: 'wave', tropical: 'coral', polar: 'winter', deep: 'lantern',
  // market categories
  freshwater: 'plant', marine: 'fish',
  // time of day
  morning: 'sunrise', noon: 'noon', evening: 'sunset',
};
/** Icon for a content key, or '' when none is mapped. */
function iconFor(key, size = 20, cls = '') { return icon(ICON_FOR[key] || key, size, cls); }
