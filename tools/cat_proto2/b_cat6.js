'use strict';
// Direction 6 — 麻薯豆豆猫 (minimal mascot): the whole cat is one soft mochi — no neck, ears grown out of the
// same outline, four stubby feet, a red-bean spot on the forehead. Bean eyes stay simple; the mouth, blush and
// the body's squash-and-stretch carry the acting. Thick navy outline, flat fills, one shade, one gloss.
// Cat6.draw(ctx, x, y, { size, pose, t, view, expr, outfit, coat, facing, grip, lite })
const Cat6 = (() => {
  const { TAU, clamp, lerp, ease, cr, oval, fill, trace, line, mix, rgba, rodPts, cyc, keys, EXPR, back: backEase } = K;
  const COATS = [
    { name: '团子', note: '白麻薯 · 红豆斑', base: '#fffaf2', shade: '#f0dfcc', line: '#203048', earIn: '#ffb3ba', bean: '#c0453f', blush: '#ff9aa8', eye: '#203048' },
    { name: '芝麻', note: '黑芝麻 · 奶白脸', base: '#3c3a48', shade: '#2b2a35', line: '#131624', earIn: '#d98a98', bean: '#f2efe6', blush: '#ff8fa0', eye: '#131624', face: '#f6efe2' },
    { name: '黄豆粉', note: '黄豆粉 · 焦糖耳', base: '#f3d59e', shade: '#ddb677', line: '#3b2a1e', earIn: '#ffb9a3', bean: '#9a4a2a', blush: '#ff8f8a', eye: '#3b2a1e', tip: '#b9783f' },
  ];
  const OUTFITS = [
    { name: '海蓝小领巾', note: '默认', kerchief: '#3f9fb5', kerchiefD: '#2c7d91' },
    { name: '大草帽', note: '换装 A · 夏日', kerchief: '#ff8a6b', kerchiefD: '#d9644a', hat: 'straw' },
    { name: '毛线帽 + 围巾', note: '换装 B · 冰钓', kerchief: '#f2c25b', kerchiefD: '#c99a33', hat: 'knit', scarf: true },
  ];

  /* ---------------- pose: squash & stretch first ---------------- */
  function pose(o) {
    const t = o.t || 0;
    const P = { sx: 1, sy: 1, rot: 0, jump: 0, feet: [0, 0, 0, 0], armN: [31, -6], armF: [-33, -22], armsOut: false, expr: o.expr || 'neutral', blink: cyc(t, 3.3, 0.1) < 0.05 ? 0 : 1, rod: null, fish: null, marks: [], tail: Math.sin(t * 3) * 0.2, look: 0 };
    const breathe = Math.sin(t * 2.4);
    switch (o.pose) {
      case 'walk': { // waddle-hop: tiny hops with squash on landing
        const u = cyc(t, 0.5), h = Math.sin(u * Math.PI);
        P.jump = -h * 5; P.sy = 1 + (h - 0.5) * 0.08; P.sx = 1 - (h - 0.5) * 0.06; P.rot = Math.sin(t * TAU) * 0.07;
        P.feet = [h * 3 * (Math.floor(t / 0.5) % 2), h * 3 * ((Math.floor(t / 0.5) + 1) % 2), 0, 0]; P.armN = [27, -9 + Math.sin(t * TAU * 2) * 1.5]; P.armF = [-34, -22 - Math.sin(t * TAU * 2) * 3]; P.tail = Math.sin(t * TAU * 2) * 0.4;
        break;
      }
      case 'cast': {
        const u = cyc(t, 2.8);
        const ang = keys(u, [[0, -0.75], [0.36, -2.45], [0.46, -0.38], [0.6, -0.55], [1, -0.62]]);
        const st = keys(u, [[0, 0], [0.36, -0.12], [0.46, 0.14], [0.6, -0.04], [0.75, 0], [1, 0]]);
        P.sy = 1 - st; P.sx = 1 + st * 0.8; P.rot = keys(u, [[0, 0], [0.36, -0.12], [0.46, 0.14], [0.7, 0], [1, 0]]);
        P.rod = { ang, bend: keys(u, [[0, 0.05], [0.36, -0.25], [0.44, 0.5], [0.55, 0.1], [1, 0.08]]), fly: u > 0.42 ? clamp((u - 0.42) / 0.2, 0, 1) : 0, u };
        P.armN = [34, -30]; P.armF = [30, -24]; P.expr = o.expr || (u > 0.3 && u < 0.6 ? 'focus' : 'neutral'); break;
      }
      case 'reel': {
        const j = Math.sin(t * 31) * 0.5 + Math.sin(t * 17) * 0.5;
        P.rot = -0.18 + Math.sin(t * 5.3) * 0.05; P.sx = 1.06 + j * 0.02; P.sy = 0.94 - j * 0.02;
        P.rod = { ang: -0.95 + Math.sin(t * 4.1) * 0.12, bend: 0.95 + Math.sin(t * 6) * 0.15, taut: true };
        P.armN = [34, -30 + j]; P.armF = [28, -24]; P.expr = o.expr || 'serious'; P.marks.push('sweat'); P.feet = [0, 0, Math.abs(j) * 2, 0]; break;
      }
      case 'celebrate': {
        const u = cyc(t, 1.0), h = Math.max(0, Math.sin(u * Math.PI * 1.25 - 0.25));
        const land = u > 0.8 ? Math.sin((u - 0.8) / 0.2 * Math.PI) : 0, pre = u < 0.12 ? Math.sin(u / 0.12 * Math.PI) : 0;
        P.jump = -h * 22; P.sy = 1 + h * 0.12 - land * 0.18 - pre * 0.14; P.sx = 1 - h * 0.08 + land * 0.16 + pre * 0.12;
        P.armN = [26, -86]; P.armF = [-24, -86]; P.armsOut = true; P.fish = { x: 1, y: -94, wig: Math.sin(t * 16) * 0.12 };
        P.expr = o.expr || 'happy'; P.marks.push('spark'); P.tail = Math.sin(t * 20) * 0.5; break;
      }
      default: P.sy = 1 + breathe * 0.025; P.sx = 1 - breathe * 0.02; P.look = Math.sin(t * 0.37) > 0.6 ? 1 : 0;
    }
    // expressions also act with the body
    if (o.pose !== 'celebrate' && o.pose !== 'walk') {
      if (P.expr === 'sad') { P.sy *= 0.86; P.sx *= 1.12; }
      if (P.expr === 'surprise') { const k = Math.abs(Math.sin(t * 9)) * 0.03; P.sy *= 1.1 + k; P.sx *= 0.93; }
      if (P.expr === 'happy' && o.pose !== 'cast') { const u = cyc(t, 0.8), h = Math.sin(u * Math.PI); P.jump = -h * 4; P.sy *= 1 + h * 0.05; }
      if (P.expr === 'smug') P.rot -= 0.08;
      if (P.expr === 'sleepy') { P.rot += 0.1; P.sy *= 0.95; P.sx *= 1.04; }
    }
    return P;
  }

  /* ---------------- shape ---------------- */
  // One closed outline: body + both ears. yaw shifts the ears and face toward the facing side.
  function bodyPts(yaw, view, earDroop) {
    const e = yaw * 9, d = earDroop || 0;
    const ear = (cx, side) => {
      const fold = d * 6 * side;
      return [[cx - side * 10, -65], [cx - side * 4.5 + fold * 0.4, -78 + d * 6], [cx + side * 1 + fold, -85 + d * 9], [cx + side * 6.5 + fold * 0.6, -80 + d * 5], [cx + side * 12, -58]];
    };
    const L = ear(-23 + e * 0.6, -1), R = ear(23 + e, 1);
    const pts = [[-34, -2], [0, 0.5], [34, -2], [45, -12], [46.5, -27], [42 + e * 0.15, -44], ...R.reverse(), [11 + e, -69.5], [0 + e, -70.5], [-11 + e, -69.5], ...L, [-42 + e * 0.15, -44], [-46.5, -27], [-45, -12]];
    // reverse ear arrays were for direction: rebuild in clockwise order
    return cr(pts, true, 6);
  }

  function face(ctx, C, P, E, yaw, t, LW) {
    const fx = yaw * 15, fy = -30;
    const sep = 15 * (1 - yaw * 0.35);
    const exL = fx - sep, exR = fx + sep * (1 - yaw * 0.25), ey = fy + (E.mouth === 'yawn' ? 1 : 0);
    const ink = C.eye;
    const eyeOne = (x, side) => {
      const k = E.eye, look = (E.look || P.look || 0) * 1.6;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (k === 'happy') { ctx.strokeStyle = ink; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x - 4.6, ey + 2); ctx.quadraticCurveTo(x, ey - 4.5, x + 4.6, ey + 2); ctx.stroke(); return; }
      if (k === 'closed' || (P.blink === 0 && k !== 'wide')) { ctx.strokeStyle = ink; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(x - 4.4, ey); ctx.quadraticCurveTo(x, ey + 2.6, x + 4.4, ey); ctx.stroke(); return; }
      if (k === 'squint') { ctx.strokeStyle = ink; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x - 5, ey - side * 1.6 - 0.5); ctx.lineTo(x + 5, ey + side * 1.6 - 0.5); ctx.stroke(); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x - 5 * side - side * 0.5, ey - 7.5 - 1.6); ctx.lineTo(x + 4 * side, ey - 5.2); ctx.stroke(); return; }
      if (k === 'smug') { ctx.strokeStyle = ink; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(x - 4.8, ey - 0.8); ctx.lineTo(x + 4.8, ey - 0.8); ctx.stroke(); ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(x + 2.2, ey + 1.3, 2.4, 2, 0, 0, Math.PI); ctx.fill(); return; }
      if (k === 'wide') { fill(ctx, oval(x, ey, 5.6, 6.6, 0, 22), '#ffffff'); ctx.strokeStyle = ink; ctx.lineWidth = 2.4; trace(ctx, oval(x, ey, 5.6, 6.6, 0, 22)); ctx.stroke(); fill(ctx, oval(x + look * 0.5, ey + 0.5, 2.2, 2.4, 0, 14), ink); return; }
      const h = 4.2 * (E.open ?? 1);
      fill(ctx, oval(x + look, ey, 2.9, Math.max(1.2, h), 0, 18), ink);
      fill(ctx, oval(x + look - 0.9, ey - h * 0.45, 1.05, 1.05, 0, 10), '#ffffff');
      if (k === 'teary') { fill(ctx, oval(x + look + 1, ey + 1.6, 0.8, 0.8, 0, 8), '#ffffff'); const w = 1 + Math.sin(t * 6) * 0.15; fill(ctx, oval(x + side * 1, ey + 6.5 * w, 2, 2.6 * w, 0, 12), 'rgba(140,205,240,0.95)'); }
    };
    // forehead red-bean spot (the 豆豆)
    if (C.bean) { const bx = fx * 0.9, by = -54; fill(ctx, oval(bx, by, 4.2, 3.2, -0.2, 18), C.bean); fill(ctx, oval(bx - 1.3, by - 1.1, 1.3, 0.8, -0.2, 10), 'rgba(255,255,255,0.7)'); }
    // blush
    if (E.blush || o_blush(P)) { ctx.fillStyle = rgba(C.blush, 0.55); for (const [x, s] of [[exL, -1], [exR, 1]]) { ctx.beginPath(); ctx.ellipse(x + s * 3, ey + 9.5, 6.4 * (s > 0 ? 1 - yaw * 0.3 : 1), 3.6, 0, 0, TAU); ctx.fill(); } }
    else { ctx.fillStyle = rgba(C.blush, 0.32); for (const [x, s] of [[exL, -1], [exR, 1]]) { ctx.beginPath(); ctx.ellipse(x + s * 3, ey + 9.5, 5.4 * (s > 0 ? 1 - yaw * 0.3 : 1), 3, 0, 0, TAU); ctx.fill(); } }
    if (yaw < 0.85) eyeOne(exL, -1); eyeOne(exR, 1);
    // brows for attitude (only some expressions)
    if (E.eye === 'teary' || E.eye === 'wide' || E.eye === 'smug') {
      ctx.strokeStyle = ink; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (const [x, s] of [[exL, -1], [exR, 1]]) { if (s < 0 && yaw >= 0.85) continue; const a = E.eye === 'teary' ? -0.45 * s : E.eye === 'smug' ? (s < 0 ? -0.2 : 0.15) : 0, by = ey - 9.5 - (E.eye === 'wide' ? 2.5 : 0) - (E.eye === 'smug' && s < 0 ? 1.5 : 0); ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 3.4, by + Math.sin(a) * 3.4); ctx.lineTo(x + Math.cos(a) * 3.4, by - Math.sin(a) * 3.4); ctx.stroke(); }
    }
    // mouth — the main actor
    const mx = fx + (exR - exL) * 0 + yaw * 2, my = ey + 7.5;
    ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const k = E.mouth;
    const openShape = (pts, tongue) => { fill(ctx, pts, '#a63a4a'); ctx.save(); trace(ctx, pts); ctx.clip(); if (tongue) { ctx.fillStyle = '#ff7f98'; ctx.beginPath(); ctx.ellipse(mx, my + tongue, 5, 3.4, 0, 0, TAU); ctx.fill(); } ctx.restore(); trace(ctx, pts); ctx.stroke(); };
    if (k === 'w' || k === 'smirk') { const up = k === 'smirk' ? 1.8 : 0; ctx.beginPath(); ctx.moveTo(mx - 5, my - 0.6 + up * 0.2); ctx.quadraticCurveTo(mx - 2.5, my + 3.2, mx, my); ctx.quadraticCurveTo(mx + 2.5, my + 3.2 - up, mx + 5 + up * 0.4, my - 0.6 - up); ctx.stroke(); }
    else if (k === 'open') openShape(cr([[mx - 6.5, my - 1], [mx, my - 0.2], [mx + 6.5, my - 1], [mx + 3.6, my + 6.4], [mx - 3.6, my + 6.4]], true, 6), 5.4);
    else if (k === 'o') openShape(oval(mx, my + 2.5, 3.2, 4.4, 0, 18), 0);
    else if (k === 'yawn') { openShape(oval(mx, my + 1.5, 2.4, 2.8, 0, 16), 0); const b = 2.5 + (Math.sin(t * 1.6) * 0.5 + 0.5) * 4.5; ctx.save(); ctx.globalAlpha = 0.85; fill(ctx, oval(mx + 7, my - 4 - b * 0.3, b, b, 0, 20), 'rgba(200,235,250,0.7)'); ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(120,180,210,0.9)'; trace(ctx, oval(mx + 7, my - 4 - b * 0.3, b, b, 0, 20)); ctx.stroke(); fill(ctx, oval(mx + 7 - b * 0.4, my - 4 - b * 0.7, b * 0.25, b * 0.2, 0, 8), '#fff'); ctx.restore(); }
    else if (k === 'grit') { const pts = cr([[mx - 7, my], [mx + 7, my - 0.6], [mx + 6, my + 4.8], [mx - 6, my + 5.2]], true, 4); fill(ctx, pts, '#ffffff'); trace(ctx, pts); ctx.stroke(); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(mx - 6, my + 2.4); ctx.lineTo(mx + 6, my + 2.1); ctx.moveTo(mx - 2, my); ctx.lineTo(mx - 2, my + 4.8); ctx.moveTo(mx + 2.2, my - 0.2); ctx.lineTo(mx + 2.2, my + 4.6); ctx.stroke(); }
    else if (k === 'wobble') { ctx.beginPath(); for (let i = 0; i <= 12; i++) { const u = i / 12, x = mx - 6.5 + u * 13, y = my + 2 + Math.sin(u * TAU * 1.5 + t * 4) * 1.3 - Math.sin(u * Math.PI) * 1.4; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    else if (k === 'flat') { ctx.beginPath(); ctx.moveTo(mx - 3.5, my + 1); ctx.lineTo(mx + 3.5, my + 1); ctx.stroke(); }
    return { hx: fx, hy: -55 };
  }
  const o_blush = P => false;

  function marks(ctx, x, y, E, P, t) {
    const m = new Set(P.marks); if (E.mark) m.add(E.mark); if (E.sweat) m.add('sweat');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (m.has('sweat')) { const sx = x + 38, sy = y - 16 + Math.sin(t * 6); const d = cr([[sx, sy - 7], [sx + 3.6, sy], [sx, sy + 3.4], [sx - 3.6, sy]], true, 6); fill(ctx, d, '#bfe9fb'); ctx.strokeStyle = '#203048'; ctx.lineWidth = 2; trace(ctx, d); ctx.stroke(); }
    if (m.has('bang')) { const s = 1 + Math.abs(Math.sin(t * 9)) * 0.12; ctx.save(); ctx.translate(x + 38, y - 36); ctx.scale(s, s); ctx.rotate(0.12); const b = cr([[-3.4, -13], [3.6, -13], [1.6, 2], [-1.4, 2]], true, 3); fill(ctx, b, '#ffcf5a'); ctx.strokeStyle = '#203048'; ctx.lineWidth = 2.2; trace(ctx, b); ctx.stroke(); fill(ctx, oval(0, 7, 2.6, 2.6, 0, 12), '#ffcf5a'); trace(ctx, oval(0, 7, 2.6, 2.6, 0, 12)); ctx.stroke(); ctx.restore(); }
    if (m.has('z')) for (let i = 0; i < 2; i++) { const u = cyc(t, 2.2, i * 0.5), zx = x + 30 + u * 10, zy = y - 30 - u * 16, s = 1 + i * 0.4; ctx.globalAlpha = Math.sin(u * Math.PI); ctx.strokeStyle = '#203048'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(zx - 3 * s, zy - 3 * s); ctx.lineTo(zx + 3 * s, zy - 3 * s); ctx.lineTo(zx - 3 * s, zy + 3 * s); ctx.lineTo(zx + 3 * s, zy + 3 * s); ctx.stroke(); ctx.globalAlpha = 1; }
    if (m.has('note')) { const nx = x + 36, ny = y - 30 + Math.sin(t * 5) * 2; ctx.strokeStyle = '#203048'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx, ny - 10); ctx.lineTo(nx + 5, ny - 8); ctx.stroke(); fill(ctx, oval(nx - 2, ny + 0.5, 2.8, 2.1, -0.4, 12), '#ff8a6b'); }
    if (m.has('spark')) for (let i = 0; i < 3; i++) { const a = t * 2.4 + i * 2.1, sx = x + Math.cos(a) * 48, sy = y - 30 + Math.sin(a * 1.3) * 12, s = 2 + Math.sin(t * 7 + i) * 0.8; const st = [[sx, sy - 3 * s], [sx + 0.8 * s, sy - 0.8 * s], [sx + 3 * s, sy], [sx + 0.8 * s, sy + 0.8 * s], [sx, sy + 3 * s], [sx - 0.8 * s, sy + 0.8 * s], [sx - 3 * s, sy], [sx - 0.8 * s, sy - 0.8 * s]]; fill(ctx, st, '#ffd45a'); ctx.strokeStyle = '#203048'; ctx.lineWidth = 1.6; trace(ctx, st); ctx.stroke(); }
  }

  function stroke(ctx, pts, col, w, closed = true) { trace(ctx, pts, closed); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

  function nub(ctx, x, y, r, C, LW, fillCol) { r *= 0.9; const p = oval(x, y, r * 1.08, r * 0.92, -0.3, 18); fill(ctx, p, fillCol || C.base); stroke(ctx, p, C.line, LW); ctx.strokeStyle = rgba(C.line, 0.55); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + r * 0.1, y + r * 0.2); ctx.lineTo(x + r * 0.25, y + r * 0.75); ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.7, y + r * 0.5); ctx.stroke(); }

  function fishProp(ctx, x, y, ang, LW, sc) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    const body = cr([[-15, 0], [-5, -8.5], [9, -7], [16, 0], [9, 7], [-5, 8]], true, 6), tl = cr([[-13, 0], [-23, -8], [-20, 0], [-23, 8]], true, 4);
    fill(ctx, tl, '#ff8a6b'); stroke(ctx, tl, '#203048', LW * 0.7);
    fill(ctx, body, '#ffb86b'); ctx.save(); trace(ctx, body); ctx.clip(); fill(ctx, [[-20, 3], [20, 2], [20, 12], [-20, 12]], '#ffe3a3'); ctx.restore(); stroke(ctx, body, '#203048', LW * 0.8);
    fill(ctx, oval(9, -1.5, 2, 2, 0, 10), '#203048'); fill(ctx, oval(8.4, -2.2, 0.7, 0.7, 0, 8), '#fff');
    ctx.restore();
  }

  function hat(ctx, F, C, LW, yaw, t) {
    const e = yaw * 9;
    if (F.hat === 'straw') {
      const brim = oval(e * 0.5, -71, 50, 11, 0, 40); fill(ctx, brim, '#f6d58b'); stroke(ctx, brim, C.line, LW);
      const crown = cr([[-24 + e * 0.5, -72], [-22 + e * 0.5, -91], [0 + e * 0.5, -97], [22 + e * 0.5, -91], [24 + e * 0.5, -72]], false, 6).concat([[24 + e * 0.5, -70], [-24 + e * 0.5, -70]]);
      fill(ctx, crown, '#ffe3a3'); fill(ctx, [[-23.5 + e * 0.5, -80], [23.5 + e * 0.5, -80], [24 + e * 0.5, -72.5], [-24 + e * 0.5, -72.5]], F.kerchief); stroke(ctx, crown, C.line, LW);
      fill(ctx, oval(14 + e * 0.5, -77, 4, 3, 0, 12), '#ffffff'); stroke(ctx, oval(14 + e * 0.5, -77, 4, 3, 0, 12), C.line, LW * 0.6);
      return;
    }
    const cap = cr([[-36 + e * 0.3, -62], [-30 + e * 0.5, -84], [e * 0.6, -94], [30 + e * 0.7, -84], [36 + e * 0.3, -62]], false, 8).concat([[36 + e * 0.3, -60], [-36 + e * 0.3, -60]]);
    fill(ctx, cap, '#ff8a6b'); ctx.save(); trace(ctx, cap); ctx.clip(); ctx.fillStyle = '#ffffff'; for (let i = 0; i < 2; i++) ctx.fillRect(-40, -80 + i * 8, 80, 3.6); ctx.restore(); stroke(ctx, cap, C.line, LW);
    const cuff = cr([[-38 + e * 0.3, -67], [e * 0.4, -70.5], [38 + e * 0.3, -67], [38.5 + e * 0.3, -58], [e * 0.4, -61.5], [-38.5 + e * 0.3, -58]], true, 4); fill(ctx, cuff, '#e8604a'); stroke(ctx, cuff, C.line, LW);
    const pb = 1 + Math.sin(t * 5) * 0.06; const pp = oval(e * 0.6, -99, 8 * pb, 7.4 / pb, 0, 22); fill(ctx, pp, '#fffaf2'); stroke(ctx, pp, C.line, LW);
  }

  /* ---------------- swim: bubble helmet ---------------- */
  function swim(ctx, o, C, F, LW) {
    const t = o.t || 0, k = t * 6;
    ctx.rotate(0.18 + Math.sin(t * 1.4) * 0.06);
    const sq = Math.sin(k) * 0.04;
    // feet paddling (behind)
    for (let i = 0; i < 2; i++) { const a = Math.sin(k + i * Math.PI); nub(ctx, -26 + i * 14 + a * 3, 30 + Math.abs(a) * 3, 6.5, C, LW); }
    ctx.save(); ctx.scale(1 + sq, 1 - sq); ctx.translate(0, 38);
    const P = { expr: o.expr || 'happy', blink: cyc(t, 3.3) < 0.05 ? 0 : 1, look: 1, marks: [] };
    drawBody(ctx, C, F, P, 0.5, t, LW, { noShadow: true, noFeet: true });
    ctx.restore();
    // arm nubs paddling
    nub(ctx, 34 + Math.sin(k) * 4, -6 + Math.cos(k) * 4, 6.5, C, LW); nub(ctx, -34 - Math.sin(k) * 4, -4 - Math.cos(k) * 4, 6.2, C, LW);
    // glass bubble helmet with a brass ring
    const R = 48, hx = 2, hy = -6;
    ctx.fillStyle = 'rgba(200,240,255,0.18)'; ctx.beginPath(); ctx.arc(hx, hy, R, 0, TAU); ctx.fill();
    stroke(ctx, oval(hx, hy, R, R, 0, 48), C.line, LW);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(hx, hy, R - 7, Math.PI * 1.1, Math.PI * 1.38); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hx, hy, R - 7, Math.PI * 1.46, Math.PI * 1.52); ctx.stroke();
    const ring = cr([[hx - 34, hy + 34], [hx, hy + 44], [hx + 34, hy + 34], [hx + 32, hy + 42], [hx, hy + 52], [hx - 32, hy + 42]], true, 5);
    fill(ctx, ring, '#e0a84e'); stroke(ctx, ring, C.line, LW); for (let i = 0; i < 5; i++) fill(ctx, oval(hx - 24 + i * 12, hy + 44 + Math.sin(i / 4 * Math.PI) * 3, 1.8, 1.8, 0, 8), '#fff2c2');
    for (let i = 0; i < 4; i++) { const u = cyc(t, 2, i * 0.25), bx = hx + 30 + Math.sin(u * 9 + i) * 3, by = hy - R - u * 40; ctx.globalAlpha = 1 - u; stroke(ctx, oval(bx, by, 2.4 + i, 2.4 + i, 0, 14), '#ffffff', 2); ctx.globalAlpha = 1; }
  }

  function drawBody(ctx, C, F, P, yaw, t, LW, opt = {}) {
    const E = Object.assign({}, EXPR[P.expr] || EXPR.neutral);
    const back = opt.back;
    const pts = bodyPts(yaw, null, (E.ear || 0) * 0.8);
    // tail (behind)
    const tx = back ? 0 : -36 - yaw * 4, ty = -12;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(-0.5 + P.tail - (back ? 0.4 : 0));
    const tl = cr([[0, 4], [-6, -6], [-6, -16], [1, -19], [5, -12], [5, 2]], true, 5); fill(ctx, tl, C.tip || C.base); stroke(ctx, tl, C.line, LW); ctx.restore();
    // far arm nub behind
    if (P.armsOut) nub(ctx, P.armF[0], P.armF[1], 7, C, LW);
    // feet (front pair visible below body)
    const feet = () => { if (!opt.noFeet) for (const [i, fx] of [[0, -18 + yaw * 6], [1, 16 + yaw * 9]]) { const lift = P.feet[i] || 0; const f = cr([[fx - 8.5, -1 - lift], [fx - 7, -7 - lift], [fx + 7, -7 - lift], [fx + 8.5, -1 - lift], [fx, 1.6 - lift]], true, 5); fill(ctx, f, C.base); stroke(ctx, f, C.line, LW); ctx.strokeStyle = rgba(C.line, 0.6); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(fx - 2, -2 - lift); ctx.lineTo(fx - 2, -5 - lift); ctx.moveTo(fx + 2.4, -2 - lift); ctx.lineTo(fx + 2.4, -5 - lift); ctx.stroke(); } };
    // the mochi
    fill(ctx, pts, C.base);
    ctx.save(); trace(ctx, pts); ctx.clip();
    // ear insides + tips
    const e = yaw * 9;
    for (const [cx, side] of [[-23 + e * 0.6, -1], [23 + e, 1]]) {
      if (C.tip) fill(ctx, oval(cx + side * 1, -84, 10, 9, 0, 16), C.tip);
      if (!back) fill(ctx, cr([[cx - side * 5.5, -64], [cx + side * 1, -79 + (E.ear || 0) * 6], [cx + side * 6.5, -61]], true, 5), C.earIn);
    }
    // sesame face patch
    
    // one flat shade crescent (lower right) + one gloss
    ctx.fillStyle = C.shade; ctx.beginPath(); ctx.ellipse(30, 6, 40, 26, -0.45, 0, TAU); ctx.fill();
    ctx.fillStyle = C.base; ctx.beginPath(); ctx.ellipse(20, -7, 40, 28, -0.45, 0, TAU); ctx.fill();
    if (C.face && !back) { ctx.save(); ctx.beginPath(); ctx.ellipse(yaw * 15, -24, 31 - yaw * 6, 20, 0, 0, TAU); ctx.clip(); ctx.fillStyle = C.face; ctx.fillRect(-60, -60, 120, 80); ctx.restore(); }
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-27, -44, 7, 4, -0.8, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-19, -52, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
    stroke(ctx, pts, C.line, LW);
    feet();
    // inner ear lines (cute separation)
    let fpos = { hx: yaw * 15, hy: -55 };
    if (!back) {
      // kerchief / scarf
      const kx = yaw * 13;
      if (F.scarf) {
        const sc = cr([[-38, -20], [kx, -13], [38, -20], [39, -12], [kx, -5], [-39, -12]], true, 5); fill(ctx, sc, '#5fb3c4'); ctx.save(); trace(ctx, sc); ctx.clip(); ctx.fillStyle = '#ffffff'; for (let i = -40; i < 40; i += 9) ctx.fillRect(i, -22, 3.6, 20); ctx.restore(); stroke(ctx, sc, C.line, LW);
        const end = cr([[kx + 12, -12], [kx + 20, -12], [kx + 22 + Math.sin(t * 3) * 1.5, 6], [kx + 12 + Math.sin(t * 3) * 1.5, 6]], true, 3); fill(ctx, end, '#5fb3c4'); stroke(ctx, end, C.line, LW);
      } else {
        const ky = -11, bw = Math.sin(t * 2.4) * 0.6;
        for (const s2 of [-1, 1]) { const w = cr([[kx + s2 * 2, ky], [kx + s2 * 12, ky - 6.5 - bw], [kx + s2 * 14, ky + 1], [kx + s2 * 11, ky + 7 + bw]], true, 5); fill(ctx, w, F.kerchief); stroke(ctx, w, C.line, LW * 0.8); fill(ctx, oval(kx + s2 * 9, ky - 1, 1.5, 1.5, 0, 8), '#ffffff'); fill(ctx, oval(kx + s2 * 11, ky + 3.4, 1.2, 1.2, 0, 8), '#ffffff'); }
        const knot = oval(kx, ky + 0.5, 3.6, 4.2, 0, 14); fill(ctx, knot, F.kerchiefD); stroke(ctx, knot, C.line, LW * 0.8);
      }
      fpos = face(ctx, C, P, E, yaw, t, LW);
    } else {
      // back: bean-shaped tail already, a tiny seam swirl like a mochi pinch
      ctx.strokeStyle = rgba(C.line, 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -46, 5, 0.2, 4.2); ctx.stroke();
      if (!F.scarf) { const tri = cr([[-15, -15], [15, -15], [0, -20]], true, 3); fill(ctx, tri, F.kerchief); stroke(ctx, tri, C.line, LW * 0.8); }
    }
    if (F.hat) hat(ctx, F, C, LW, back ? 0 : yaw, t);
    return { E, fpos };
  }

  /* ---------------- main ---------------- */
  function draw(ctx, x, y, o = {}) {
    const size = o.size || 80, s = size / 104, fc = o.facing < 0 ? -1 : 1, t = o.t || 0;
    const C = COATS[o.coat || 0], F = OUTFITS[o.outfit || 0];
    const LW = Math.max(3.2, 2.1 / s);
    const view = o.view || '34', yaw = view === 'front' ? 0 : view === 'side' ? 1 : view === 'back' ? 0 : 0.5, back = view === 'back';
    ctx.save(); ctx.translate(x, y); ctx.scale(fc * s, s);
    if (o.pose === 'swim') { ctx.scale(0.8, 0.8); swim(ctx, o, C, F, LW); ctx.restore(); return; }
    const P = pose(o);
    // shadow shrinks as the mochi hops
    ctx.fillStyle = 'rgba(20,30,50,0.2)'; ctx.beginPath(); ctx.ellipse(0, 1, 34 * (1 + P.jump * 0.012) * P.sx, 5, 0, 0, TAU); ctx.fill();
    ctx.translate(0, P.jump); ctx.rotate(P.rot); ctx.scale(P.sx, P.sy);
    let rod = null;
    if (P.rod) rod = rodPts(P.armN[0] - Math.cos(P.rod.ang) * 8, P.armN[1] - Math.sin(P.rod.ang) * 8, P.rod.ang, 78, P.rod.bend);
    if (o.pose === 'hold' && o.grip) { const lx = (o.grip.x - x) / (fc * s), ly = (o.grip.y - y) / s; P.armN = [lx, ly]; }
    const res = drawBody(ctx, C, F, P, yaw, t, LW, { back });
    if (rod) {
      ctx.lineCap = 'round'; stroke(ctx, rod.pts, C.line, 4.6, false); stroke(ctx, rod.pts, '#e7a35c', 2.2, false); stroke(ctx, rod.pts.slice(0, 5), '#9b5b36', 3, false);
      const tip = rod.tip; let end, ctrl;
      if (P.rod.taut) { end = [tip[0] + 90, tip[1] + 160]; ctrl = [tip[0] + 40, tip[1] + 60]; }
      else { const f = P.rod.fly; end = [lerp(tip[0], 160, f), lerp(tip[1] + 10, 2 + Math.sin(t * 3) * 1.2, f) - Math.sin(f * Math.PI) * 30]; ctrl = [lerp(tip[0], (tip[0] + 160) / 2, f), Math.min(tip[1], end[1]) - 20 * f + 18]; if (P.rod.u < 0.42) { end = [tip[0] + 2, tip[1] + 14]; ctrl = [tip[0] + 1, tip[1] + 7]; } }
      ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo(ctrl[0], ctrl[1], end[0], end[1]); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, 0.8 / s); ctx.stroke();
      if (!P.rod.taut) { const b = oval(end[0], end[1], 3.4, 4, 0, 12); fill(ctx, b, '#fff'); ctx.save(); trace(ctx, b); ctx.clip(); ctx.fillStyle = '#ff5a4a'; ctx.fillRect(end[0] - 5, end[1] - 5, 10, 5); ctx.restore(); stroke(ctx, b, C.line, 1.6); }
    }
    if (P.fish) fishProp(ctx, P.fish.x, P.fish.y, P.fish.wig, LW, 1.55);
    if (!back) nub(ctx, P.armN[0], P.armN[1], 7, C, LW);
    if (P.armsOut && !back) {} // far arm drawn behind
    marks(ctx, res.fpos.hx, res.fpos.hy, res.E, P, t);
    ctx.restore();
  }

  return { id: 6, name: '麻薯豆豆猫', draw, COATS, OUTFITS, sizeScale: 0.98, hand: [34, -26], headY: 30, refH: 104, bustK: 0.92, turnK: 0.84 };
})();
