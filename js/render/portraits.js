'use strict';
// AquaWorld — 小镇角色立绘（阶段 6）
/* ============================================
   PORTRAITS  (town NPCs, drawn to match js/render/cat.js)
   Portraits.svg(id, { mood, size, cls }) → inline SVG string (head-and-shoulders bust, 120×120 box)
     id    'octopus' 章鱼店长 · 'turtle' 龟婆婆 · 'captain' 铁钩船长 · 'otter' 海獭博士
           'shark' 鲨老板 · 'mayor' 兔子镇长 (phase 9b: rival and contest judge)
     mood  'neutral' | 'happy' (^ ^ eyes) | 'talk' (open mouth)
   Portraits.cat(canvas, size, mood) draws the white cat's portrait (Cat.portrait) into a canvas.
   Same recipe as the cat: chibi proportions (head ≈ 60% of the bust), soft radial fills lit from the
   upper left, a darker outline in the character's own colour family (never black), pink blush,
   glossy two-dot eyes with a lash line, ω mouth. Eyes blink through CSS (.pt-blink).
   ============================================ */
const Portraits = (() => {
  let uid = 0;
  const LINE_W = 1.9;

  /** Soft radial fill lit from the upper left (cat.js fur()). */
  const radial = (id, c0, c1, c2, cx = '38%', cy = '30%') =>
    `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="78%"><stop offset="0" stop-color="${c0}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>`;
  const vgrad = (id, c0, c1) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;

  /** One eye like cat.js eye(): iris gradient, pupil, lid shadow, lash line, two gloss dots. */
  function eye(p, x, y, o) {
    const s = o.s || 1, line = o.pupil || '#17203a';
    if (o.mood === 'happy') return `<path d="M${x - 5 * s} ${y + 1.5 * s} Q${x} ${y - 5 * s} ${x + 5 * s} ${y + 1.5 * s}" fill="none" stroke="${line}" stroke-width="${2.2 * s}" stroke-linecap="round"/>`;
    const rx = 5.4 * s, ry = 6.6 * s * (o.open ?? 1);
    const g = `${p}ir`;
    return `<g class="pt-blink" style="transform-origin:${x}px ${y}px">
      <clipPath id="${p}c${x | 0}"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/></clipPath>
      <g clip-path="url(#${p}c${x | 0})">
        <rect x="${x - rx - 1}" y="${y - ry - 1}" width="${rx * 2 + 2}" height="${ry * 2 + 2}" fill="url(#${g})"/>
        <ellipse cx="${x + (o.px || 0)}" cy="${y + ry * 0.22}" rx="${3.6 * s}" ry="${4.7 * s * (o.open ?? 1)}" fill="${line}"/>
        <rect x="${x - rx - 1}" y="${y - ry - 1}" width="${rx * 2 + 2}" height="${ry * 0.55}" fill="rgba(23,32,58,.32)"/>
      </g>
      <path d="M${x - rx} ${y - ry * 0.1} A${rx} ${ry} 0 0 1 ${x + rx} ${y - ry * 0.1}" fill="none" stroke="${line}" stroke-width="${1.5 * s}"/>
      <circle cx="${x - 1.7 * s}" cy="${y - 2.4 * s}" r="${2.1 * s}" fill="#fff"/>
      <circle cx="${x + 1.9 * s}" cy="${y + 2.2 * s}" r="${1 * s}" fill="#fff" opacity=".85"/>
    </g>`;
  }
  /** ω mouth / open talking mouth / gentle smile, under a nose at (x,y). */
  function mouth(x, y, mood, col, s = 1) {
    if (mood === 'talk') return `<ellipse cx="${x}" cy="${y + 5 * s}" rx="${3.6 * s}" ry="${3.4 * s}" fill="#c2546f" stroke="${col}" stroke-width="1.3"/><ellipse cx="${x}" cy="${y + 7 * s}" rx="${2.4 * s}" ry="${1.4 * s}" fill="#ff7f98"/>`;
    return `<path d="M${x} ${y + 0.6} V${y + 2.4 * s} M${x - 4.6 * s} ${y + 2.2 * s} Q${x - 2.3 * s} ${y + 6 * s} ${x} ${y + 2.4 * s} Q${x + 2.3 * s} ${y + 6 * s} ${x + 4.6 * s} ${y + 2.2 * s}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
  }
  const blush = (x1, x2, y, c = 'rgba(255,135,160,.38)') => `<ellipse cx="${x1}" cy="${y}" rx="6" ry="3.4" fill="${c}"/><ellipse cx="${x2}" cy="${y}" rx="6" ry="3.4" fill="${c}"/>`;
  const whiskers = (cx, y, span, col) => {
    let d = '';
    for (let i = -1; i <= 1; i++) {
      d += `M${cx - span * 0.35} ${y + i * 2.4} Q${cx - span * 0.7} ${y + i * 3.6 - 1} ${cx - span} ${y + i * 5.2}`;
      d += `M${cx + span * 0.35} ${y + i * 2.4} Q${cx + span * 0.7} ${y + i * 3.6 - 1} ${cx + span} ${y + i * 5.2}`;
    }
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width=".9" stroke-linecap="round" opacity=".75"/>`;
  };

  /* ---------- 章鱼店长 · coral octopus shopkeeper (talkative) ---------- */
  function octopus(p, mood) {
    const L = '#b0606a';
    const tent = (d, w = 11) => `<path d="${d}" fill="none" stroke="${L}" stroke-width="${w + 3.4}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="url(#${p}t)" stroke-width="${w}" stroke-linecap="round"/>`;
    const sucker = (x, y, r = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffe0cf" stroke="${L}" stroke-width=".8" opacity=".9"/>`;
    return `<defs>${radial(p + 'b', '#ffd9c6', '#ff9f80', '#ea7464')}${vgrad(p + 't', '#ff9a7c', '#e8705f')}${vgrad(p + 'ir', '#5a3d8a', '#a98ad8')}${vgrad(p + 'ap', '#fffaf0', '#f1e3cc')}</defs>
      <ellipse cx="60" cy="117" rx="40" ry="5" fill="rgba(10,20,40,.16)"/>
      ${tent('M30 92 Q14 100 18 114')}${tent('M90 92 Q106 100 102 114')}
      ${tent('M44 98 Q36 110 44 118')}${tent('M76 98 Q84 110 76 118')}
      ${sucker(16.5, 106)}${sucker(103.5, 106)}${sucker(38.6, 110)}${sucker(81.4, 110)}
      <path d="M26 84 Q60 108 94 84 L92 98 Q60 116 28 98 Z" fill="url(#${p}t)" stroke="${L}" stroke-width="${LINE_W}" stroke-linejoin="round"/>
      <path d="M24 64 C20 28 40 10 60 10 C80 10 100 28 96 64 C94 86 80 96 60 96 C40 96 26 86 24 64 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/>
      <ellipse cx="44" cy="28" rx="6" ry="4.5" fill="rgba(220,96,90,.25)"/><ellipse cx="78" cy="34" rx="4.5" ry="3.4" fill="rgba(220,96,90,.22)"/><ellipse cx="86" cy="50" rx="3" ry="2.4" fill="rgba(220,96,90,.2)"/>
      <path d="M40 84 Q60 92 80 84 L78 98 Q60 104 42 98 Z" fill="url(#${p}ap)" stroke="${L}" stroke-width="1.4"/>
      <rect x="54" y="88" width="12" height="7" rx="2.5" fill="none" stroke="#d7a58c" stroke-width="1.2"/>
      <path d="M34 26 Q44 6 64 10 Q70 4 76 9" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
      <g transform="rotate(-8 64 13)"><ellipse cx="64" cy="15" rx="21" ry="5.2" fill="#3f8f94" stroke="#2e6a72" stroke-width="1.5"/><path d="M47 14 Q48 2 64 1.5 Q80 2 81 14 Z" fill="#5fb3b4" stroke="#2e6a72" stroke-width="1.5"/><circle cx="64" cy="0.5" r="3.4" fill="#ffcf5a" stroke="#c8963a" stroke-width="1"/></g>
      ${blush(38, 82, 70)}
      ${eye(p, 47, 59, { mood, s: 1.05, pupil: '#2a1840' })}${eye(p, 73, 59, { mood, s: 1.05, pupil: '#2a1840' })}
      ${mouth(60, 69, mood, '#8a3e4a')}
      ${tent('M28 82 Q12 82 12 66 Q12 58 18 57', 8.5)}
      <g transform="translate(16 50) rotate(-14)"><circle r="8" fill="#ffcf5a" stroke="#b8862e" stroke-width="1.5"/><circle r="5" fill="none" stroke="#e8a93a" stroke-width="1.2"/><path d="M-1.5 -2.5 h3 M0 -3 v6" stroke="#b8862e" stroke-width="1.2" stroke-linecap="round"/></g>`;
  }

  /* ---------- 龟婆婆 · gentle turtle granny with a headscarf and glasses ---------- */
  function turtle(p, mood) {
    const L = '#6d8a72', SL = '#8b6d4e';
    let hex = '';
    for (const [x, y] of [[26, 92], [42, 84], [60, 81], [78, 84], [94, 92], [34, 104], [52, 98], [70, 98], [86, 104]])
      hex += `<path d="M${x - 7} ${y} L${x - 3.5} ${y - 6} L${x + 3.5} ${y - 6} L${x + 7} ${y} L${x + 3.5} ${y + 6} L${x - 3.5} ${y + 6} Z" fill="rgba(255,240,200,.28)" stroke="${SL}" stroke-width="1" opacity=".8"/>`;
    const e = mood === 'happy' ? mood : 'soft';
    return `<defs>${radial(p + 'b', '#e3f2d6', '#b4d6a2', '#8fb985')}${radial(p + 's', '#ecd39b', '#cfa96a', '#a98350', '40%', '20%')}${vgrad(p + 'ir', '#3b5f45', '#86b98e')}${vgrad(p + 'sc', '#d9b8ea', '#b391cf')}${vgrad(p + 'sh', '#ffd2c8', '#f0a99b')}</defs>
      <ellipse cx="60" cy="117" rx="42" ry="5" fill="rgba(10,20,40,.16)"/>
      <path d="M10 118 C8 86 30 70 60 70 C90 70 112 86 110 118 Z" fill="url(#${p}s)" stroke="${SL}" stroke-width="${LINE_W}"/>
      ${hex}
      <path d="M28 118 C30 96 44 88 60 88 C76 88 90 96 92 118 Z" fill="url(#${p}sh)" stroke="#c98478" stroke-width="1.6"/>
      <path d="M36 104 h48 M34 112 h52" stroke="#e48d80" stroke-width="1.2" stroke-dasharray="2.5 3" opacity=".7"/>
      <path d="M50 80 Q60 92 70 80 L70 90 Q60 96 50 90 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="1.5"/>
      <ellipse cx="60" cy="54" rx="29" ry="27" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/>
      <path d="M29 48 C30 22 44 14 60 14 C76 14 90 22 91 48 C84 36 72 31 60 31 C48 31 36 36 29 48 Z" fill="url(#${p}sc)" stroke="#8d6aa8" stroke-width="1.6"/>
      <circle cx="44" cy="25" r="2" fill="#fff" opacity=".7"/><circle cx="58" cy="20" r="2" fill="#fff" opacity=".7"/><circle cx="72" cy="24" r="2" fill="#fff" opacity=".7"/><circle cx="82" cy="34" r="1.8" fill="#fff" opacity=".7"/><circle cx="36" cy="36" r="1.8" fill="#fff" opacity=".7"/>
      <path d="M58 14 Q50 2 44 8 Q48 14 58 14 Q66 2 74 7 Q70 14 58 14 Z" fill="url(#${p}sc)" stroke="#8d6aa8" stroke-width="1.4"/>
      ${blush(40, 80, 66)}
      ${eye(p, 48, 56, { mood: e === 'soft' ? 'neutral' : 'happy', s: 0.85, open: 0.7, pupil: '#22302a' })}${eye(p, 72, 56, { mood: e === 'soft' ? 'neutral' : 'happy', s: 0.85, open: 0.7, pupil: '#22302a' })}
      <g fill="none" stroke="#c8963a" stroke-width="1.4"><circle cx="48" cy="56" r="8.6"/><circle cx="72" cy="56" r="8.6"/><path d="M56.6 55 Q60 52.5 63.4 55"/></g>
      <path d="M38 47 q4 -2 8 0 M74 47 q4 -2 8 0" fill="none" stroke="${L}" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>
      <ellipse cx="60" cy="65" rx="2.4" ry="1.5" fill="#5f7d63"/>
      ${mouth(60, 66, mood, '#4f6a55', 0.9)}
      <path d="M33 70 q3 2 6 1.5 M87 70 q-3 2 -6 1.5" fill="none" stroke="${L}" stroke-width="1" opacity=".55"/>`;
  }

  /* ---------- 铁钩船长 · gruff-but-soft brown bear sea captain ---------- */
  function captain(p, mood) {
    const L = '#7a5a56';
    return `<defs>${radial(p + 'b', '#e9c9a2', '#c49a70', '#9d7352')}${vgrad(p + 'ir', '#244a6e', '#6fb0d8')}${vgrad(p + 'c', '#3d5e92', '#263f68')}${radial(p + 'm', '#fff8ec', '#f1e0c6', '#dcc4a2')}</defs>
      <ellipse cx="60" cy="117" rx="42" ry="5" fill="rgba(10,20,40,.16)"/>
      <path d="M14 118 C14 92 32 80 60 80 C88 80 106 92 106 118 Z" fill="url(#${p}c)" stroke="#1f3150" stroke-width="${LINE_W}"/>
      <path d="M60 84 L46 82 L52 118 M60 84 L74 82 L68 118" fill="none" stroke="#1f3150" stroke-width="1.4"/>
      <circle cx="56" cy="100" r="2.4" fill="#ffcf5a" stroke="#b8862e"/><circle cx="64" cy="100" r="2.4" fill="#ffcf5a" stroke="#b8862e"/><circle cx="56" cy="111" r="2.4" fill="#ffcf5a" stroke="#b8862e"/><circle cx="64" cy="111" r="2.4" fill="#ffcf5a" stroke="#b8862e"/>
      <path d="M16 96 q8 -8 18 -6 M104 96 q-8 -8 -18 -6" fill="none" stroke="#ffcf5a" stroke-width="3" stroke-linecap="round"/>
      <path d="M98 112 q10 -2 9 -11 q-1 -7 -7 -6" fill="none" stroke="#7c8a99" stroke-width="3.6" stroke-linecap="round"/><path d="M98 112 q10 -2 9 -11" fill="none" stroke="#dbe5ee" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="33" cy="30" r="10" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/><circle cx="33" cy="30" r="5" fill="#e9a99a"/>
      <circle cx="87" cy="30" r="10" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/><circle cx="87" cy="30" r="5" fill="#e9a99a"/>
      <ellipse cx="60" cy="54" rx="32" ry="29" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/>
      <path d="M32 66 C34 88 48 94 60 94 C72 94 86 88 88 66 C82 74 72 76 60 76 C48 76 38 74 32 66 Z" fill="url(#${p}m)" stroke="#b8a48a" stroke-width="1.5"/>
      <path d="M44 84 q2 4 0 8 M54 86 q1 4 -1 7 M66 86 q-1 4 1 7 M76 84 q-2 4 0 8" fill="none" stroke="#c7b291" stroke-width="1" opacity=".8"/>
      <ellipse cx="60" cy="66" rx="13" ry="9.5" fill="url(#${p}m)" stroke="#b8a48a" stroke-width="1.3"/>
      <path d="M54 61.5 Q60 58.5 66 61.5 Q63.5 66.5 60 66.5 Q56.5 66.5 54 61.5 Z" fill="#4a3433"/><ellipse cx="58" cy="61.4" rx="2" ry="1" fill="#fff" opacity=".5"/>
      ${blush(38, 82, 66)}
      <path d="M33 47 L87 40" stroke="#3a2a28" stroke-width="2"/>
      <ellipse cx="46" cy="52" rx="8.8" ry="7.6" fill="#3a2a28" stroke="#22191a" stroke-width="1.2"/>
      ${eye(p, 74, 52, { mood, s: 1.05, pupil: '#17203a' })}
      <path d="M66 42 q8 -4 15 0" fill="none" stroke="${L}" stroke-width="2.4" stroke-linecap="round"/>
      ${mouth(60, 67, mood, '#5a4040', 0.95)}
      <path d="M22 33 C26 8 94 8 98 33 C90 26 30 26 22 33 Z" fill="#2c4470" stroke="#1a2a48" stroke-width="${LINE_W}"/>
      <path d="M24 32 C32 38 88 38 96 32 L98 36 C88 44 32 44 22 36 Z" fill="#1f3256" stroke="#1a2a48" stroke-width="1.5"/>
      <path d="M24 34.5 C34 41 86 41 96 34.5" fill="none" stroke="#ffcf5a" stroke-width="1.6"/>
      <g transform="translate(60 22)"><circle r="6.2" fill="#ffcf5a" stroke="#b8862e" stroke-width="1.2"/><path d="M0 -3.4 V3.4 M-2.6 -1 H2.6 M-3 1.8 Q0 4.6 3 1.8" fill="none" stroke="#7a5420" stroke-width="1.2" stroke-linecap="round"/></g>`;
  }

  /* ---------- 海獭博士 · sea otter scientist: round glasses, lab coat ---------- */
  function otter(p, mood) {
    const L = '#7f6158';
    return `<defs>${radial(p + 'b', '#dcbfa2', '#b08a6c', '#8a6550')}${radial(p + 'f', '#fffaf1', '#f3e6d2', '#e0ccb2')}${vgrad(p + 'ir', '#2c3d58', '#7aa3c8')}${vgrad(p + 'coat', '#ffffff', '#e4e8ef')}</defs>
      <ellipse cx="60" cy="117" rx="42" ry="5" fill="rgba(10,20,40,.16)"/>
      <path d="M14 118 C14 92 32 80 60 80 C88 80 106 92 106 118 Z" fill="url(#${p}coat)" stroke="#9aa3b5" stroke-width="${LINE_W}"/>
      <path d="M60 82 L48 82 L58 104 Z M60 82 L72 82 L62 104 Z" fill="#f4f6fa" stroke="#9aa3b5" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M50 84 Q60 98 70 84 L62 104 L58 104 Z" fill="#6fa7b8" stroke="#4f8091" stroke-width="1.2"/>
      <rect x="74" y="98" width="16" height="12" rx="2" fill="none" stroke="#b5bccb" stroke-width="1.3"/>
      <path d="M78 98 v-6 M83 98 v-8" stroke="#ff8a6b" stroke-width="2.2" stroke-linecap="round"/><path d="M87 98 v-5" stroke="#5fb3c4" stroke-width="2.2" stroke-linecap="round"/>
      <g transform="translate(36 104)"><path d="M-4 -6 q8 3 0 6 q-8 3 0 6" fill="none" stroke="#5fb3c4" stroke-width="1.5"/><path d="M4 -6 q-8 3 0 6 q8 3 0 6" fill="none" stroke="#ff8a6b" stroke-width="1.5"/></g>
      <circle cx="31" cy="38" r="8" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/><circle cx="31" cy="38" r="3.6" fill="#7d5b4a"/>
      <circle cx="89" cy="38" r="8" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/><circle cx="89" cy="38" r="3.6" fill="#7d5b4a"/>
      <path d="M60 22 C82 22 92 36 91 54 C90 74 76 84 60 84 C44 84 30 74 29 54 C28 36 38 22 60 22 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/>
      <path d="M57 22 q-2 -7 3 -10 q-1 5 4 7" fill="url(#${p}b)" stroke="${L}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M35 60 C34 46 46 42 60 46 C74 42 86 46 85 60 C84 76 72 82 60 82 C48 82 36 76 35 60 Z" fill="url(#${p}f)" stroke="#c7ae92" stroke-width="1.3"/>
      ${blush(40, 80, 66)}
      ${eye(p, 48, 54, { mood, s: 0.95, pupil: '#1d2433' })}${eye(p, 72, 54, { mood, s: 0.95, pupil: '#1d2433' })}
      <g fill="rgba(200,230,245,.18)" stroke="#c8963a" stroke-width="1.7"><circle cx="48" cy="54" r="9.6"/><circle cx="72" cy="54" r="9.6"/></g>
      <path d="M57.6 53 Q60 50.4 62.4 53 M38.4 52 L31 49 M81.6 52 L89 49" fill="none" stroke="#c8963a" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M54.5 63 Q60 60 65.5 63 Q63 68 60 68 Q57 68 54.5 63 Z" fill="#3b2a2a"/><ellipse cx="58.4" cy="62.8" rx="1.8" ry=".9" fill="#fff" opacity=".5"/>
      ${mouth(60, 68, mood, '#6a4a44', 0.9)}
      ${whiskers(60, 70, 30, '#8f7466')}`;
  }

  /* ---------- 鲨老板 · smug-but-fair shark in a sharp pinstripe suit (phase 9b) ---------- */
  function shark(p, mood) {
    const L = '#4d6a85';
    const smug = mood === 'neutral';
    const grin = mood === 'talk'
      ? `<path d="M44 68 Q60 84 76 68 Q60 74 44 68 Z" fill="#7d3a4c" stroke="#3d5670" stroke-width="1.4" stroke-linejoin="round"/>
         <path d="M46 69 l2.6 3.4 l2.6 -2.6 l2.6 3 l2.6 -2.6 l2.6 3 l2.6 -2.6 l2.6 3 l2.6 -2.6 l2.6 3 l2.6 -3.6" fill="#fff" stroke="#c9d6e2" stroke-width=".6" stroke-linejoin="round"/>`
      : `<path d="M41 66 Q60 ${mood === 'happy' ? 82 : 78} 81 63" fill="none" stroke="#3d5670" stroke-width="1.9" stroke-linecap="round"/>
         <path d="M47 69.2 l2.2 3 l2.2 -2.2 M55 71.6 l2.2 3 l2.2 -2.4 M63 71.6 l2.2 2.8 l2.2 -2.6 M71 69.4 l2.2 2.6 l2 -2.8" fill="#fff" stroke="#9fb3c6" stroke-width=".7" stroke-linejoin="round"/>`;
    const eyeO = { mood: mood === 'happy' ? 'happy' : 'neutral', s: 0.9, open: smug ? 0.62 : 0.9, pupil: '#1b2638', px: smug ? 1.2 : 0 };
    const lid = (x, y) => smug ? `<path d="M${x - 5.6} ${y - 2.6} Q${x} ${y - 5.2} ${x + 5.6} ${y - 2.6}" fill="none" stroke="${L}" stroke-width="2.2" stroke-linecap="round"/>` : '';
    return `<defs>${radial(p + 'b', '#d9e7f2', '#97b6cd', '#6b8fab')}${vgrad(p + 'ir', '#28466a', '#7fb4d6')}${vgrad(p + 'suit', '#36405f', '#1d2338')}${vgrad(p + 'tie', '#ff6b6b', '#c73a4b')}</defs>
      <ellipse cx="60" cy="117" rx="42" ry="5" fill="rgba(10,20,40,.16)"/>
      <path d="M12 118 C12 92 30 80 60 80 C90 80 108 92 108 118 Z" fill="url(#${p}suit)" stroke="#141a2c" stroke-width="${LINE_W}"/>
      <path d="M26 94 L22 118 M38 86 L35 118 M82 86 L85 118 M94 94 L98 118" stroke="#8b93b3" stroke-width=".8" opacity=".35"/>
      <path d="M48 82 L60 104 L72 82 Z" fill="#fbfcff" stroke="#b9c3d6" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M44 82 L56 108 L46 112 L36 90 Z M76 82 L64 108 L74 112 L84 90 Z" fill="#283152" stroke="#141a2c" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M57 86 L63 86 L64.6 91 L66 108 L60 115 L54 108 L55.4 91 Z" fill="url(#${p}tie)" stroke="#8e2738" stroke-width="1.1" stroke-linejoin="round"/>
      <rect x="55.6" y="85" width="8.8" height="5.4" rx="1.6" fill="#e2485a" stroke="#8e2738" stroke-width="1"/>
      <rect x="53" y="97" width="14" height="2.4" rx="1" fill="#ffcf5a" stroke="#b8862e" stroke-width=".7"/>
      <path d="M86 96 l9 -1 l-2 5 Z" fill="#ffe69a" stroke="#c8963a" stroke-width=".9" stroke-linejoin="round"/>
      <path d="M50 20 Q60 -3 76 5 Q68 11 70 21 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}" stroke-linejoin="round"/>
      <path d="M60 14 C85 14 99 32 99 54 C99 74 83 87 60 87 C37 87 21 74 21 54 C21 32 35 14 60 14 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/>
      <path d="M30 60 C34 79 47 87 60 87 C73 87 86 79 90 60 C82 69 71 72 60 72 C49 72 38 69 30 60 Z" fill="#f4f8fc" stroke="#a9bfd2" stroke-width="1.2"/>
      <path d="M38 22 Q50 14 62 15" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>
      <path d="M25.5 54 q3.4 5 1.4 11 M29.5 52 q3.4 5 1.4 11 M94.5 54 q-3.4 5 -1.4 11 M90.5 52 q-3.4 5 -1.4 11" fill="none" stroke="${L}" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>
      ${blush(36, 84, 61, 'rgba(255,140,165,.3)')}
      ${eye(p, 45, 49, eyeO)}${eye(p, 75, 49, eyeO)}${lid(45, 49)}${lid(75, 49)}
      <path d="M37 ${smug ? 39.5 : 38} q7 -2.4 14 ${smug ? 0.4 : -1} M69 ${smug ? 36 : 38} q7 ${smug ? -5 : -2.4} 14 ${smug ? -0.6 : 1}" fill="none" stroke="${L}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="56" cy="58" r="1.2" fill="${L}"/><circle cx="64" cy="58" r="1.2" fill="${L}"/>
      ${grin}`;
  }

  /* ---------- 兔子镇长 · contest head judge: long ears, monocle, mayor's sash (phase 9b) ---------- */
  function mayor(p, mood) {
    const L = '#9a8a8e';
    const ear = (sx) => `<g transform="translate(60 0) scale(${sx} 1) translate(-60 0)"><path d="M42 40 C30 18 32 0 41 1 C50 2 54 20 53 38 Z" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}" stroke-linejoin="round"/><path d="M44 34 C37 18 38 7 42 7 C47 8 49 20 49 33 Z" fill="#ffc9d3"/></g>`;
    const m = mood === 'talk'
      ? `<path d="M60 66 v2 M54.5 68 Q57 72 60 68 Q63 72 65.5 68" fill="none" stroke="#7a5a62" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="60" cy="73.5" rx="3.6" ry="3" fill="#c2546f" stroke="#7a5a62" stroke-width="1.1"/><rect x="57.7" y="69.2" width="4.6" height="3.6" rx=".8" fill="#fff" stroke="#c9bfc4" stroke-width=".6"/>`
      : `<path d="M60 66 v2.6 M54.5 68.4 Q57 72.4 60 68.6 Q63 72.4 65.5 68.4" fill="none" stroke="#7a5a62" stroke-width="1.5" stroke-linecap="round"/>`;
    return `<defs>${radial(p + 'b', '#ffffff', '#f2eef0', '#d8d0d4')}${vgrad(p + 'ir', '#6a3b52', '#c47a98')}${vgrad(p + 'coat', '#4f7a63', '#30543f')}${vgrad(p + 'sash', '#ff7a7a', '#d84a5a')}</defs>
      <ellipse cx="60" cy="117" rx="42" ry="5" fill="rgba(10,20,40,.16)"/>
      ${ear(1)}${ear(-1)}
      <path d="M14 118 C14 92 32 82 60 82 C88 82 106 92 106 118 Z" fill="url(#${p}coat)" stroke="#24402f" stroke-width="${LINE_W}"/>
      <path d="M50 84 L60 98 L70 84 Z" fill="#fffaf2" stroke="#cfc3b2" stroke-width="1.1"/>
      <path d="M54 86 L60 92 L66 86 L60 89.5 Z" fill="#3b4f86"/>
      <path d="M30 88 L90 118 L78 118 L24 94 Z" fill="url(#${p}sash)" stroke="#9e3242" stroke-width="1.2" stroke-linejoin="round"/>
      <g transform="translate(63 106)"><circle r="6.4" fill="#ffcf5a" stroke="#b8862e" stroke-width="1.2"/><path d="M0 -3.6 L1.1 -1.1 L3.6 -1 L1.6 .7 L2.3 3.3 L0 1.9 L-2.3 3.3 L-1.6 .7 L-3.6 -1 L-1.1 -1.1 Z" fill="#fff4c8"/></g>
      <ellipse cx="60" cy="58" rx="29" ry="27" fill="url(#${p}b)" stroke="${L}" stroke-width="${LINE_W}"/>
      <path d="M40 40 Q50 33 62 34" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
      ${blush(40, 80, 66)}
      ${eye(p, 48, 56, { mood, s: 0.9, pupil: '#2b1a26' })}${eye(p, 72, 56, { mood, s: 0.9, pupil: '#2b1a26' })}
      <circle cx="72" cy="56" r="9" fill="rgba(220,240,255,.14)" stroke="#c8963a" stroke-width="1.6"/>
      <path d="M81 57 Q88 70 84 84" fill="none" stroke="#c8963a" stroke-width="1.1" stroke-dasharray="1.6 1.6"/>
      <path d="M57 63.5 Q60 61.5 63 63.5 Q61.5 66 60 66 Q58.5 66 57 63.5 Z" fill="#e88a9e"/>
      ${m}
      ${whiskers(60, 67, 28, '#b3a6aa')}`;
  }

  const DRAW = { octopus, turtle, captain, otter, shark, mayor };
  const BG = { octopus: '#ffe6da', turtle: '#e6f1dc', captain: '#f3e3c8', otter: '#e9eef5', shark: '#dfe7f1', mayor: '#f6e9ee', cat: '#e9f3f6' };

  /** Inline SVG portrait. */
  function svg(id, opts = {}) {
    const fn = DRAW[id]; if (!fn) return '';
    const p = `pt${++uid}_`, size = opts.size || 120;
    return `<svg class="portrait pt-${id}${opts.cls ? ' ' + opts.cls : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><g class="pt-body">${fn(p, opts.mood || 'neutral')}</g></svg>`;
  }
  /** The white cat's bust into a canvas (CSS size px), via Cat.portrait. */
  function cat(cv, size = 52, mood = 'neutral', t) {
    if (!cv || typeof Cat === 'undefined') return;
    const dpr = devicePixelRatio || 1;
    if (cv.width !== Math.round(size * dpr) || cv._ptSize !== size) { cv.width = cv.height = Math.round(size * dpr); cv.style.width = cv.style.height = size + 'px'; cv._ptSize = size; }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, size, size);
    Cat.portrait(c, size / 2, size * 0.54, size * 0.77, { t: t ?? performance.now() / 1000, mood });
  }
  return { svg, cat, BG, ids: Object.keys(DRAW) };
})();
