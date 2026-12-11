'use strict';
/* A2 · 鱼鱼连帽衫猫 — creature fusion: the cat always wears a plush fish hoodie.
   Storybook ink: bold plum-black outline with heavier shadow side, flat fills + hard cel crescents,
   dashed plush stitching.  Deadpan half-lid eyes by default (the personality), big range on demand. */
(() => {
  const K = Cats2, TAU = Math.PI * 2;
  const INK = '#2e2433', LW = 1.45;
  const COATS = {
    white: { name: '白团子', fur: '#fffaf4', cel: '#eadfe6', ear: '#ffb3c0', blush: '#ff9fb0', patch: null, stripe: null, eye: '#1f1a26' },
    tux: { name: '奶牛（黑白）', fur: '#fffaf4', cel: '#eadfe6', ear: '#ffb3c0', blush: '#ff9fb0', patch: '#35303b', stripe: null, eye: '#1f1a26' },
    grey: { name: '灰狸花', fur: '#c3c4cf', cel: '#a2a4b4', ear: '#f5a9b6', blush: '#ff9fb0', patch: null, stripe: '#7c7f92', muzzle: '#f4f2f6', eye: '#1f1a26' },
  };
  const OUTFITS = {
    goldfish: { name: '金鱼（默认）', base: '#ff7a3d', light: '#ffa25e', cel: '#e5552b', belly: '#ffe2b6', lip: '#ffc99a', fin: '#ffb27a', finL: '#e5552b', tail: 'fan', eyes: 'tele' },
    shark: { name: '鲨鱼', base: '#7f9cb5', light: '#a3bdd2', cel: '#5e7b96', belly: '#f3f5f7', lip: '#e7edf2', fin: '#7f9cb5', finL: '#4d6884', tail: 'crescent', eyes: 'small', teeth: 'row', dorsal: 'shark' },
    angler: { name: '鮟鱇（夜潜自带灯）', base: '#4a4470', light: '#655d93', cel: '#332d55', belly: '#9188bb', lip: '#7d72ab', fin: '#5d5590', finL: '#2a2448', tail: 'small', eyes: 'small', teeth: 'fangs', lure: true },
    puffer: { name: '河豚', base: '#f4cf68', light: '#ffe49a', cel: '#d8a943', belly: '#fff5d6', lip: '#ffe7a8', fin: '#f6dc8f', finL: '#c99a3a', tail: 'small', eyes: 'round', spikes: true, spots: '#b9853a' },
  };
  const A = { bodyY: -13, bodyRx: 14, bodyRy: 13.5, neck: -25, headR: 19, sh: [10, -6], hip: [6, 7], arm: 11, leg: 6, paw: 5, standLift: 2 };
  const MCOL = { mouth: INK, mouthIn: '#7d2f45', tongue: '#ff8aa0', mouthW: 1.05 };
  const ST = (o, extra) => ({ base: o.base, ink: INK, lw: LW, flat: true, cel: o.cel, ...extra });

  /* ---------- the cat's eyes: ink deadpan ---------- */
  function eye(ctx, x, y, sx, mode, side, cc, t, look = 0, bl = 0) {
    ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const rx = 3.0 * sx, ry = 3.7;
    const dot = (r1 = 1, lidY = null, px = look, tilt = 0) => {
      ctx.save();
      if (lidY != null) { ctx.beginPath(); ctx.moveTo(-rx * 2, lidY - tilt * side); ctx.lineTo(rx * 2, lidY + tilt * side); ctx.lineTo(rx * 2, ry * 2); ctx.lineTo(-rx * 2, ry * 2); ctx.clip(); }
      ctx.beginPath(); ctx.ellipse(px * 0.5, 0, rx * r1, ry * r1, 0, 0, TAU); ctx.fillStyle = cc.eye; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px * 0.5 - rx * 0.32, (lidY != null ? Math.max(lidY + 1, -ry * 0.35) : -ry * 0.35), 0.95 * r1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(px * 0.5 + rx * 0.35, ry * 0.45, 0.45 * r1, 0, TAU); ctx.fill();
      ctx.restore();
      if (lidY != null) { ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.beginPath(); ctx.moveTo(-rx * 1.35, lidY - tilt * side * 1.3); ctx.lineTo(rx * 1.35, lidY + tilt * side * 1.3); ctx.stroke(); }
    };
    if (mode === 'open' && bl > 0.5) mode = 'closed';
    if (mode === 'open') dot(1, -ry * 0.32 + bl * ry, look, 0);
    else if (mode === 'closed') { ctx.strokeStyle = INK; ctx.lineWidth = 1.35; ctx.beginPath(); ctx.moveTo(-rx * 1.2, -0.2); ctx.quadraticCurveTo(0, 2.4, rx * 1.2, -0.2); ctx.stroke(); }
    else if (mode === 'smile') { ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-rx * 1.25, 1.2); ctx.quadraticCurveTo(0, -3.6, rx * 1.25, 1.2); ctx.stroke(); }
    else if (mode === 'squint') { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-side * rx * 1.1, -2.2); ctx.lineTo(side * rx * 0.8, 0); ctx.lineTo(-side * rx * 1.1, 2.2); ctx.stroke(); }
    else if (mode === 'wide') {
      const j = Math.sin(t * 34) * 0.2;
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.45, ry * 1.3, 0, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = cc.eye; ctx.beginPath(); ctx.arc(j, 0.3, 1.3, 0, TAU); ctx.fill();
    }
    else if (mode === 'focus') dot(1.05, -ry * 0.2, look + 1, 0.9);
    else if (mode === 'sleepy') { dot(1, ry * 0.15 + Math.sin(t * 1.3) * 0.3, 0, -0.1); }
    else if (mode === 'smug') dot(1, -ry * 0.05, 1.8, -0.45);
    else if (mode === 'teary') {
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.25, ry * 1.2, 0, 0, TAU); ctx.fillStyle = cc.eye; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-rx * 0.4, -ry * 0.4, 1.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(rx * 0.45, ry * 0.25, 0.7, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-rx * 0.1, ry * 0.6, 0.45, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8fd6ff'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-rx * 1.3, ry * 0.85); ctx.quadraticCurveTo(0, ry * 1.3 + Math.sin(t * 6) * 0.3, rx * 1.3, ry * 0.85); ctx.stroke();
      const p = (t * 0.8) % 1;
      ctx.fillStyle = 'rgba(150,215,255,0.95)'; ctx.strokeStyle = INK; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(side * rx * 0.5, ry * 1.1); ctx.quadraticCurveTo(side * rx * 1.1, ry * 2.2, side * rx * 0.8, ry * 2.6 + p * 1.5); ctx.quadraticCurveTo(side * rx * 0.2, ry * 2.1, side * rx * 0.1, ry * 1.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function brow(ctx, x, y, side, e) {
    let a = 0, dy = -(e.brow || 0) * 0.8;
    if (e.brow < 0) a = 0.5 * side;
    if (e.browWorry) a = -0.45 * side;
    if (e.browSmug) { if (side > 0) { dy -= 1.3; a = -0.2 * side; } else { a = 0.25 * side; dy += 0.3; } }
    ctx.save(); ctx.translate(x, y + dy); ctx.rotate(a);
    ctx.fillStyle = INK; K.rrect(ctx, -1.7, -0.6, 3.4, 1.3, 0.65); ctx.fill();
    ctx.restore();
  }

  /* ---------- hood ---------- */
  function hoodPath(ctx, of) {
    ctx.beginPath();
    if (of.dorsal === 'shark') { ctx.moveTo(0, -20.5); ctx.bezierCurveTo(12, -20, 21, -11, 21, 1); }
    else { ctx.moveTo(0, -19.5); ctx.bezierCurveTo(12.5, -19.5, 21.5, -11, 21.5, 1); }
    ctx.bezierCurveTo(21.5, 11, 13, 17.5, 0, 17.5);
    ctx.bezierCurveTo(-13, 17.5, -21.5, 11, -21.5, 1);
    if (of.dorsal === 'shark') ctx.bezierCurveTo(-21, -11, -12, -20, 0, -20.5);
    else ctx.bezierCurveTo(-21.5, -11, -12.5, -19.5, 0, -19.5);
    ctx.closePath();
  }
  function fishEye(ctx, x, y, r, of, t, look) {
    const kind = of.eyes;
    if (kind === 'tele') { // telescope-eye goldfish: bulging stalk
      K.shape(ctx, () => K.ell(ctx, x, y + r * 0.35, r * 1.05, r * 0.9), { x, y: y + r * 0.35, rx: r, ry: r * 0.9 }, ST(of));
    }
    const rr = kind === 'small' ? r * 0.72 : r;
    K.shape(ctx, () => K.ell(ctx, x, y, rr, rr), { x, y, rx: rr, ry: rr }, { base: '#fffdf8', ink: INK, lw: LW * 0.9, flat: true, cel: '#e8e1ea' });
    const px = x + look * rr * 0.25 + rr * 0.12, py = y - rr * 0.05;
    ctx.fillStyle = of.lure ? '#1a1530' : '#221b2a'; ctx.beginPath(); ctx.arc(px, py, rr * 0.52, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px - rr * 0.2, py - rr * 0.22, rr * 0.18, 0, TAU); ctx.fill();
    // stitched rim
    ctx.strokeStyle = K.rgba(INK, 0.35); ctx.lineWidth = 0.45; ctx.setLineDash([0.9, 0.8]); K.ell(ctx, x, y, rr * 0.82, rr * 0.82); ctx.stroke(); ctx.setLineDash([]);
  }
  function dorsal(ctx, of, yaw, back, t) {
    const sw = Math.sin(t * 2) * 0.6;
    ctx.save();
    if (of.dorsal === 'shark') {
      const p = () => { ctx.beginPath(); ctx.moveTo(-6 - yaw * 4, -17); ctx.quadraticCurveTo(-4 - yaw * 6, -28, -9 - yaw * 10, -33); ctx.quadraticCurveTo(2 - yaw * 4, -26, 6 - yaw * 2, -16); ctx.closePath(); };
      K.shape(ctx, p, { x: -2, y: -24, rx: 7, ry: 8 }, ST(of, { base: of.base }));
    } else {
      const p = () => { ctx.beginPath(); ctx.moveTo(-5 - yaw * 3, -16); ctx.bezierCurveTo(-6 - yaw * 6, -24, -2 - yaw * 4 + sw, -29, 3 - yaw * 2 + sw, -27.5); ctx.bezierCurveTo(6, -24, 6.5, -20, 5 - yaw, -16); ctx.closePath(); };
      K.shape(ctx, p, { x: 0, y: -22, rx: 6, ry: 6.5 }, { base: of.fin, ink: INK, lw: LW, flat: true, cel: K.mix(of.fin, of.finL, 0.4), inner: () => {
        ctx.strokeStyle = K.rgba(of.finL, 0.7); ctx.lineWidth = 0.7;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-3 + i * 2.2 - yaw * 2, -16); ctx.lineTo(-4 + i * 2.4 - yaw * 4 + sw, -27 + Math.abs(i - 1.5)); ctx.stroke(); }
      } });
    }
    ctx.restore();
  }
  function spikes(ctx, cx, cy, rx, ry, n, of, a0 = 0, a1 = TAU) {
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * (i + 0.5) / n, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-0.5, -1.6); ctx.lineTo(3.4, 0); ctx.lineTo(-0.5, 1.6); ctx.closePath();
      ctx.fillStyle = of.fin; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore();
    }
  }
  function catEar(ctx, x, y, rot, cc, sz, black) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sz, sz);
    const p = () => { ctx.beginPath(); ctx.moveTo(-4.2, 1.5); ctx.quadraticCurveTo(-2.6, -5.5, 0, -9.6); ctx.quadraticCurveTo(3, -5.5, 4.4, 1.5); ctx.closePath(); };
    K.shape(ctx, p, { x: 0, y: -4, rx: 4.5, ry: 6 }, { base: black ? cc.patch : cc.fur, ink: INK, lw: LW, flat: true, cel: black ? '#1f1b24' : cc.cel });
    ctx.beginPath(); ctx.moveTo(-2.2, 1); ctx.quadraticCurveTo(-1.3, -3.8, 0.1, -6.2); ctx.quadraticCurveTo(1.8, -3.8, 2.4, 1); ctx.closePath(); ctx.fillStyle = cc.ear; ctx.fill();
    ctx.restore();
  }

  function face(ctx, R, e, cc, of, t, o, fx, sq) {
    const yaw = R.yaw;
    const fr = { x: fx, y: 3.6, rx: 12.9 * sq, ry: 11.4 };
    // the opening: cat face
    ctx.save(); K.ell(ctx, fr.x, fr.y, fr.rx, fr.ry); ctx.clip();
    ctx.fillStyle = cc.fur; ctx.fillRect(-30, -30, 60, 60);
    // inner shadow from the hood
    const g = ctx.createRadialGradient(fr.x + 1, fr.y + 2, fr.ry * 0.5, fr.x, fr.y, fr.ry * 1.05); g.addColorStop(0, 'rgba(60,30,60,0)'); g.addColorStop(1, 'rgba(60,30,60,0.28)');
    ctx.fillStyle = g; ctx.fillRect(-30, -30, 60, 60);
    if (cc.patch) { ctx.fillStyle = cc.patch; ctx.beginPath(); ctx.moveTo(fx - 14, -10); ctx.bezierCurveTo(fx - 4, -12, fx + 1, -6, fx + 0.5, 0.5); ctx.bezierCurveTo(fx - 2, 4.5, fx - 8, 5, fx - 14, 3); ctx.closePath(); ctx.fill(); }
    if (cc.stripe) { ctx.strokeStyle = cc.stripe; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(fx + i * 2.8, -7.5); ctx.lineTo(fx + i * 2.4, -4.4); ctx.stroke(); }
      ctx.fillStyle = cc.muzzle; ctx.beginPath(); ctx.ellipse(fx, 8.5, 6 * sq, 4.2, 0, 0, TAU); ctx.fill(); }
    // blush (flat, storybook)
    for (const s of [-1, 1]) { ctx.fillStyle = K.rgba(cc.blush, 0.55 * (e.blush || 1)); ctx.beginPath(); ctx.ellipse(fx + s * 7.4 * sq, 6.6, 2.4 * sq, 1.4, 0, 0, TAU); ctx.fill(); }
    const bl = K.blink(t, o.seed || 0);
    const ey = 2.4, gap = 5.7 * sq;
    if (R.gear !== 'mask') {
      if (yaw < 0.9) eye(ctx, fx - gap, ey, 1 - yaw * 0.4, e.eye, -1, cc, t, yaw, bl);
      eye(ctx, fx + gap, ey, 1, e.eye, 1, cc, t, yaw, bl);
      if (yaw < 0.9) brow(ctx, fx - gap, -2.4, -1, e); brow(ctx, fx + gap, -2.4, 1, e);
    }
    // nose + mouth
    ctx.fillStyle = '#ff8fa3'; ctx.strokeStyle = INK; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(fx - 1.3, 5.6); ctx.lineTo(fx + 1.3, 5.6); ctx.lineTo(fx, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    K.mouth(ctx, e.mouth, fx, 7.6, 0.72, MCOL, t);
    ctx.restore();
    if (R.gear === 'mask') mask(ctx, fx, ey, sq, e, cc, t);
    // lips: the fish's open mouth framing the face (thick puffy ring)
    ctx.save();
    ctx.lineWidth = 5.4 + LW * 2; ctx.strokeStyle = INK; K.ell(ctx, fr.x + 0.2, fr.y + 0.4, fr.rx + 1.6, fr.ry + 1.6); ctx.stroke();
    ctx.lineWidth = 5.4; ctx.strokeStyle = of.lip; K.ell(ctx, fr.x, fr.y, fr.rx + 1.6, fr.ry + 1.6); ctx.stroke();
    // cel on the lips (lower-right) + plush shine (upper-left)
    ctx.lineWidth = 2.6; ctx.strokeStyle = K.mix(of.lip, of.cel, 0.45);
    ctx.beginPath(); ctx.ellipse(fr.x + 0.6, fr.y + 0.8, fr.rx + 2.6, fr.ry + 2.6, 0, -0.2, 2.2); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(fr.x, fr.y, fr.rx + 2.4, fr.ry + 2.4, 0, 3.6, 4.5); ctx.stroke();
    // inner ink line of the lips
    ctx.lineWidth = LW * 0.8; ctx.strokeStyle = INK; K.ell(ctx, fr.x, fr.y, fr.rx - 1.4, fr.ry - 1.4); ctx.stroke();
    // corners of the mouth (lip pinch)
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(fr.x + s * (fr.rx + 1.2), fr.y + 1); ctx.lineTo(fr.x + s * (fr.rx + 3.4), fr.y + 1.8); ctx.stroke(); }
    if (of.teeth === 'row' || of.teeth === 'fangs') {
      const n = of.teeth === 'row' ? 7 : 4, L = of.teeth === 'row' ? 2.2 : 3.6;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 0.6;
      for (const top of [1, -1]) for (let i = 0; i < n; i++) {
        const a = (top > 0 ? Math.PI * 1.18 : Math.PI * 0.18) + (i + 0.5) / n * Math.PI * 0.64;
        const ex = fr.x + Math.cos(a) * (fr.rx - 1.2), ey2 = fr.y + Math.sin(a) * (fr.ry - 1.2);
        const ix = fr.x + Math.cos(a) * (fr.rx - 1.2 - L), iy = fr.y + Math.sin(a) * (fr.ry - 1.2 - L);
        const tx = -Math.sin(a) * 1.1, ty = Math.cos(a) * 1.1;
        if (of.teeth === 'fangs' && top < 0 && i % 2) continue;
        ctx.beginPath(); ctx.moveTo(ex + tx, ey2 + ty); ctx.lineTo(ix, iy); ctx.lineTo(ex - tx, ey2 - ty); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
    // whiskers over the lips
    ctx.strokeStyle = INK; ctx.lineWidth = 0.55; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { if (s < 0 && yaw > 0.85) continue;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(fx + s * 8 * sq, 7.4 + i * 1.5); ctx.lineTo(fx + s * (15.5 + i) * sq, 6.4 + i * 3); ctx.stroke(); } }
    return fr;
  }
  function mask(ctx, fx, ey, sq, e, cc, t) {
    // dive mask: one rounded glass over both eyes + strap tucked into the hood
    const w = 15 * sq, h = 8;
    ctx.save();
    K.shape(ctx, () => K.rrect(ctx, fx - w / 2, ey - h / 2 - 0.6, w, h, 3.6), { x: fx, y: ey, rx: w / 2, ry: h / 2 }, { base: '#3fb0c0', ink: INK, lw: 1.0, flat: true });
    ctx.save(); K.rrect(ctx, fx - w / 2 + 1.4, ey - h / 2 + 0.8, w - 2.8, h - 2.8, 2.6); ctx.clip();
    ctx.fillStyle = cc.fur; ctx.fillRect(fx - 10, ey - 6, 20, 12);
    ctx.fillStyle = 'rgba(190,240,250,0.35)'; ctx.fillRect(fx - 10, ey - 6, 20, 12);
    const ex = { ...K.EXPR[e.eye ? 'neutral' : 'neutral'] };
    eye(ctx, fx - 3.6 * sq, ey + 0.2, 0.95, e.eye === 'open' ? 'wide' : e.eye, -1, cc, t, 0.4, 0);
    eye(ctx, fx + 3.6 * sq, ey + 0.2, 0.95, e.eye === 'open' ? 'wide' : e.eye, 1, cc, t, 0.4, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(fx - w / 2 + 2, ey + 2); ctx.lineTo(fx - w / 2 + 5, ey - 3); ctx.lineTo(fx - w / 2 + 6.5, ey - 3); ctx.lineTo(fx - w / 2 + 3.5, ey + 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  function snorkel(ctx, fx, sq) {
    const pts = [{ x: fx + 6 * sq, y: 8.5 }, { x: fx + 16, y: 8 }, { x: fx + 19, y: -6 }, { x: fx + 16, y: -24 }];
    K.tube(ctx, pts, 2.6, { base: '#ff9f43', ink: INK, lw: LW * 0.8 });
    ctx.fillStyle = '#2f7f8f'; ctx.strokeStyle = INK; ctx.lineWidth = 0.9; K.rrect(ctx, fx + 14, -27, 4.4, 3.4, 1.2); ctx.fill(); ctx.stroke();
  }

  function drawHead(ctx, R, cc, of, t, o) {
    const e = { ...(K.EXPR[R.expr] || K.EXPR.neutral) };
    if (R.expr === 'neutral') e.eye = 'open';
    const yaw = R.back ? 0 : R.yaw, fx = yaw * 7.5, sq = 1 - yaw * 0.34;
    ctx.save(); ctx.translate(R.head.x, R.head.y); ctx.rotate(R.head.rot);
    if (of.lure && R.back) lure(ctx, of, yaw, t, true);
    dorsal(ctx, of, R.back ? -0.4 : yaw, R.back, t);
    // far fish eye tucks behind the hood when turned
    const eyY = of.eyes === 'tele' ? -9.5 : -8.5, ex = 17.5, er = of.eyes === 'round' ? 5 : 5.4;
    const eyes = [{ x: -ex + yaw * 15, s: 1 - yaw * 0.35, far: true }, { x: ex + yaw * 4, s: 1, far: false }];
    if (yaw > 0.45 && !R.back) fishEye(ctx, eyes[0].x, eyY - 1, er * eyes[0].s, of, t, yaw);
    if (of.spikes) spikes(ctx, 0, 0, 21, 18.5, 14, of, Math.PI * 0.85, Math.PI * 2.15);
    K.shape(ctx, c => hoodPath(c, of), { x: 0, y: -1, rx: 21.5, ry: 18.5 }, ST(of, { celOff: [-0.12, -0.14], inner: () => {
      // plush shine + stitched seam + scale scallops
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(-9 + yaw * 3, -12, 6, 3.2, -0.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = K.rgba(INK, 0.35); ctx.lineWidth = 0.55; ctx.setLineDash([1, 0.9]);
      ctx.beginPath(); ctx.moveTo(-yaw * 3 - 1, -19); ctx.quadraticCurveTo(-yaw * 4, -10, -yaw * 2 - 0.5, -7.5); ctx.stroke(); ctx.setLineDash([]);
      if (of.spots) { ctx.fillStyle = of.spots; for (const [a, b, r] of [[-12, -6, 1.3], [-6, -13, 1.1], [10, -12, 1.2], [14, -2, 1], [-16, 3, 1.1], [5, -16, 0.9]]) { ctx.beginPath(); ctx.arc(a + yaw * 3, b, r, 0, TAU); ctx.fill(); } }
      else { ctx.strokeStyle = K.rgba(of.cel, 0.75); ctx.lineWidth = 0.75;
        for (let r = 0; r < 2; r++) for (let i = -2; i <= 2; i++) { const x = i * 4.6 + (r % 2) * 2.3 + yaw * 3, y = -14 + r * 3.4; ctx.beginPath(); ctx.arc(x, y, 2.1, 0.2, Math.PI - 0.2); ctx.stroke(); } }
      // gills
      if (!R.back) { ctx.strokeStyle = K.rgba(INK, 0.55); ctx.lineWidth = 0.8;
        for (const s of [-1, 1]) { if (s < 0 && yaw > 0.6) continue; const gx = s * 18.3 + yaw * 3; for (let i = 0; i < (of.dorsal === 'shark' ? 3 : 1); i++) { ctx.beginPath(); ctx.arc(gx - s * i * 2.2, 5, 5, s > 0 ? 2.3 : -0.8, s > 0 ? 3.9 : 0.8); ctx.stroke(); } } }
    } }));
    if (R.back) {
      // back of the hood: a seam down the middle + ears
      ctx.strokeStyle = K.rgba(INK, 0.4); ctx.lineWidth = 0.6; ctx.setLineDash([1, 0.9]); ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, 16); ctx.stroke(); ctx.setLineDash([]);
      for (const s of [-1, 1]) fishEye(ctx, s * 19.5, eyY + 1, er * 0.8, of, t, s);
      for (const s of [-1, 1]) catEar(ctx, s * 7.5, -15.5, s * 0.32, cc, 0.92, cc.patch && s > 0);
      ctx.restore(); return e;
    }
    for (const s of [-1, 1]) catEar(ctx, s * 7.6 + yaw * 3, -15.8, s * 0.32 - yaw * 0.1, cc, s < 0 ? 0.92 - yaw * 0.2 : 0.92, cc.patch && s < 0);
    face(ctx, R, e, cc, of, t, o, fx, sq);
    if (yaw <= 0.45) fishEye(ctx, eyes[0].x, eyY, er * eyes[0].s, of, t, yaw);
    fishEye(ctx, eyes[1].x, eyY, er, of, t, yaw);
    if (of.lure) lure(ctx, of, yaw, t, false);
    if (R.gear === 'mask') snorkel(ctx, fx, sq);
    ctx.restore();
    return e;
  }
  function lure(ctx, of, yaw, t, back) {
    const sw = Math.sin(t * 2.4) * 1.5;
    const b = { x: 8 + yaw * 8 + sw, y: -33 + Math.cos(t * 2.4) * 0.8 };
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(yaw * 2, -18); ctx.quadraticCurveTo(-2 + yaw * 3, -32, b.x, b.y); ctx.stroke();
    ctx.strokeStyle = of.fin; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(yaw * 2, -18); ctx.quadraticCurveTo(-2 + yaw * 3, -32, b.x, b.y); ctx.stroke();
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 14); g.addColorStop(0, 'rgba(255,250,190,0.85)'); g.addColorStop(0.25, 'rgba(255,240,150,0.35)'); g.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff7c0'; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.x, b.y + 1.5, 2.8, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x - 0.8, b.y + 0.7, 0.9, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- body ---------- */
  function bodyPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -13.5);
    ctx.bezierCurveTo(9, -13.5, 14.5, -5, 14.5, 3.5);
    ctx.bezierCurveTo(14.5, 10.5, 9.5, 13.8, 0, 13.8);
    ctx.bezierCurveTo(-9.5, 13.8, -14.5, 10.5, -14.5, 3.5);
    ctx.bezierCurveTo(-14.5, -5, -9, -13.5, 0, -13.5);
    ctx.closePath();
  }
  function drawBody(ctx, R, cc, of, t) {
    const b = R.body, yaw = R.back ? 0 : R.yaw, cx = yaw * 6;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.scale(b.sx, b.sy);
    if (of.spikes) spikes(ctx, 0, 1, 14, 13, 10, of, -0.6, Math.PI + 0.6);
    K.shape(ctx, bodyPath, { x: 0, y: 0, rx: 14.5, ry: 13.7 }, ST(of, { inner: () => {
      if (!R.back) { // belly
        ctx.fillStyle = of.belly; ctx.beginPath(); ctx.ellipse(cx, 4, 8.6 - yaw * 2, 9.6, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = K.rgba(INK, 0.3); ctx.lineWidth = 0.55; ctx.setLineDash([1, 0.9]); ctx.beginPath(); ctx.ellipse(cx, 4, 8.6 - yaw * 2, 9.6, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        // zipper pull shaped like a little fish
        ctx.strokeStyle = K.rgba(INK, 0.45); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(cx, -5.5); ctx.lineTo(cx, 12); ctx.stroke();
        ctx.fillStyle = of.cel; ctx.strokeStyle = INK; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.ellipse(cx + 0.2, -3.5, 1.4, 0.9, 0.3, 0, TAU); ctx.fill(); ctx.stroke();
      }
      if (of.spots) { ctx.fillStyle = of.spots; for (const [a, bb] of [[-10, -2], [-8, 6], [10, -4], [11, 5], [-3, -9]]) { ctx.beginPath(); ctx.arc(a, bb, 1.1, 0, TAU); ctx.fill(); } }
      else { ctx.strokeStyle = K.rgba(of.cel, 0.7); ctx.lineWidth = 0.75;
        for (const [a, bb] of [[-11, -2], [-11, 3], [-9, 8], [11, -2], [11, 3], [9.5, 8]]) { if (!R.back && Math.abs(a - cx) < 9) continue; ctx.beginPath(); ctx.arc(a, bb, 2, 0.2, Math.PI - 0.2); ctx.stroke(); } }
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.ellipse(-7, -6, 3.5, 2.2, -0.6, 0, TAU); ctx.fill();
    } }));
    ctx.restore();
  }
  function fishTail(ctx, R, of, t, cc) {
    const sw = Math.sin(t * (R.swim ? 6 : 2.2)) * (R.swim ? 0.45 : 0.18);
    let base, ang;
    if (R.swim) { base = K.bp(R, 0, 12); ang = R.body.rot + Math.PI / 2 + sw; }
    else if (R.lying) { base = { x: R.body.x - 17, y: -4 }; ang = Math.PI * 0.95 + sw; }
    else if (R.back) { base = K.bp(R, 0, 9); ang = -Math.PI / 2 + sw; }
    else { base = K.bp(R, -10 + R.yaw * 1.5, 7); ang = Math.PI * 0.96 + sw; }
    ctx.save(); ctx.translate(base.x, base.y); ctx.rotate(ang);
    // cat tail peeking out of a hole above the fish tail
    const F = { base: of.fin, ink: INK, lw: LW, flat: true, cel: K.mix(of.fin, of.finL, 0.35) };
    const rib = (pts) => { ctx.strokeStyle = K.rgba(of.finL, 0.7); ctx.lineWidth = 0.7; for (const p of pts) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); ctx.stroke(); } };
    if (of.tail === 'fan') { // flowing double tail (goldfish)
      const f = Math.sin(t * 3.1) * 1.5;
      const p = () => { ctx.beginPath(); ctx.moveTo(0, -2.5); ctx.bezierCurveTo(8, -12 - f, 17, -13, 22, -8 + f); ctx.bezierCurveTo(17, -5, 15, -1, 13, 0); ctx.bezierCurveTo(15, 1, 18, 5, 22, 9 - f); ctx.bezierCurveTo(16, 13, 7, 11 + f, 0, 2.5); ctx.closePath(); };
      K.shape(ctx, p, { x: 11, y: 0, rx: 11, ry: 11 }, { ...F, inner: () => rib([[1, 0, 10, -8, 20, -8], [1, 0, 10, -3, 15, -2], [1, 0, 10, 3, 15, 2], [1, 0, 10, 8, 20, 8]]) });
    } else if (of.tail === 'crescent') {
      const p = () => { ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(8, -6, 14, -14); ctx.quadraticCurveTo(12, -4, 10, 0); ctx.quadraticCurveTo(12, 4, 13, 10); ctx.quadraticCurveTo(7, 4, 0, 2); ctx.closePath(); };
      K.shape(ctx, p, { x: 8, y: -1, rx: 7, ry: 10 }, F);
    } else {
      const p = () => { ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(6, -8, 11, -7); ctx.quadraticCurveTo(9, 0, 11, 7); ctx.quadraticCurveTo(6, 8, 0, 2); ctx.closePath(); };
      K.shape(ctx, p, { x: 6, y: 0, rx: 6, ry: 7 }, { ...F, inner: () => rib([[1, 0, 6, -3, 10, -5], [1, 0, 6, 3, 10, 5]]) });
    }
    ctx.restore();
  }
  function arm(ctx, R, i, of, cc) {
    const sh = R.sh[i], pw = R.paw[i], far = i === 1;
    const dx = pw.x - sh.x, dy = pw.y - sh.y, L = Math.hypot(dx, dy) || 1;
    const wrist = { x: pw.x - dx / L * 2, y: pw.y - dy / L * 2 };
    const mid = { x: (sh.x + wrist.x) / 2 + 1, y: (sh.y + wrist.y) / 2 + 1.5 };
    K.tube(ctx, [sh, mid, wrist], 6, { base: far ? of.cel : of.base, ink: INK, lw: LW, shade: far ? null : K.rgba(of.cel, 0.9) });
    // pectoral fin on the sleeve
    if (!far) {
      const fpt = { x: (sh.x + mid.x) / 2, y: (sh.y + mid.y) / 2 };
      const a = Math.atan2(dy, dx) + Math.PI * 0.55 + Math.sin((R.t || 0) * 4) * 0.15;
      ctx.save(); ctx.translate(fpt.x, fpt.y); ctx.rotate(a);
      K.shape(ctx, () => { ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.quadraticCurveTo(6, -3.5, 7.5, 0); ctx.quadraticCurveTo(6, 3.5, 0, 1.5); ctx.closePath(); }, { x: 4, y: 0, rx: 4, ry: 3 }, { base: of.fin, ink: INK, lw: LW * 0.8, flat: true, cel: K.mix(of.fin, of.finL, 0.35) });
      ctx.restore();
    }
    K.shape(ctx, () => K.ell(ctx, pw.x, pw.y, 3.1, 2.8), { x: pw.x, y: pw.y, rx: 3.1, ry: 2.8 }, { base: far ? cc.cel : (cc.patch && i === 0 ? cc.fur : cc.fur), ink: INK, lw: LW * 0.9, flat: true, cel: cc.cel });
    if (!far) { ctx.strokeStyle = INK; ctx.lineWidth = 0.55; ctx.beginPath(); ctx.moveTo(pw.x + 0.4, pw.y + 0.7); ctx.lineTo(pw.x + 0.6, pw.y + 2.3); ctx.moveTo(pw.x + 1.8, pw.y + 0.3); ctx.lineTo(pw.x + 2.1, pw.y + 1.9); ctx.stroke(); }
  }
  function foot(ctx, R, i, cc, of) {
    const f = R.foot[i], far = i === 1;
    if (R.footMode === 'swim') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(R.body.rot - Math.PI / 2);
      K.shape(ctx, () => K.ell(ctx, -1, 0, 3.6, 2.8), { x: -1, y: 0, rx: 3.6, ry: 2.8 }, { base: far ? of.cel : of.base, ink: INK, lw: LW, flat: true });
      ctx.restore(); return;
    }
    const toe = R.back ? 0 : R.yaw * 2.4;
    if (R.footMode === 'stand') K.tube(ctx, [{ x: f.x, y: f.y - 7 }, { x: f.x, y: f.y - 2 }], 5.4, { base: far ? of.cel : of.base, ink: INK, lw: LW });
    K.shape(ctx, () => K.ell(ctx, f.x + toe, f.y - 2, 4.2, 2.6), { x: f.x + toe, y: f.y - 2, rx: 4.2, ry: 2.6 }, { base: far ? cc.cel : cc.fur, ink: INK, lw: LW, flat: true, cel: cc.cel });
    if (!far && !R.back) { ctx.strokeStyle = INK; ctx.lineWidth = 0.55; ctx.beginPath(); ctx.moveTo(f.x + toe + 1, f.y - 2.6); ctx.lineTo(f.x + toe + 1.4, f.y - 0.8); ctx.moveTo(f.x + toe + 2.7, f.y - 2.4); ctx.lineTo(f.x + toe + 3.1, f.y - 0.9); ctx.stroke(); }
  }

  function render(ctx, R, o) {
    const cc = COATS[o.coat] || COATS.white, of = OUTFITS[o.outfit] || OUTFITS[R.swim ? 'goldfish' : 'goldfish'], t = o.t || 0;
    R.t = t;
    if (!R.swim && !o.noShadow) K.groundShadow(ctx, R.lying ? -2 : 0, 0.5, R.lying ? 27 : 22);
    if (!R.back) fishTail(ctx, R, of, t, cc);
    if (!R.lying) { arm(ctx, R, 1, of, cc); foot(ctx, R, 1, cc, of); }
    if (R.back) arm(ctx, R, 0, of, cc);
    drawBody(ctx, R, cc, of, t);
    if (R.lying) { foot(ctx, R, 1, cc, of); }
    foot(ctx, R, 0, cc, of);
    if (R.back) fishTail(ctx, R, of, t, cc);
    if (o.beforeHead) o.beforeHead(ctx, R);
    const e = drawHead(ctx, R, cc, of, t, o);
    if (o.beforeNear) o.beforeNear(ctx, R);
    if (!R.back) arm(ctx, R, 0, of, cc);
    if (R.lying) arm(ctx, R, 1, of, cc);
    if (o.after) o.after(ctx, R);
    if (!o.noFx) K.fx(ctx, e.fx, R.head.x + 3, R.head.y - 4, 19, t, INK);
  }

  K.register('a2', {
    id: 'a2', A, COATS, OUTFITS, INK, headW: 46, tall: 66, swimCY: A.bodyY + 2,
    draw(ctx, o) {
      const R = K.build(A, o);
      if (o.pose === 'swim') R.gear = 'mask';
      K.props(ctx, R, o, render);
    },
    bust(ctx, o) {
      const of = OUTFITS[o.outfit] || OUTFITS.goldfish, cc = COATS[o.coat] || COATS.white, t = o.t || 0;
      const R = { A, yaw: o.yaw ?? 0.1, back: false, head: { x: 0, y: 1, rot: o.tilt || 0 }, expr: o.expr || 'neutral', body: { x: 0, y: 0, rot: 0 } };
      ctx.save(); ctx.translate(0, 26); K.shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-15, -4); ctx.quadraticCurveTo(0, -9, 15, -4); ctx.lineTo(17, 8); ctx.lineTo(-17, 8); ctx.closePath(); }, { x: 0, y: 0, rx: 16, ry: 7 }, ST(of)); ctx.restore();
      const e = drawHead(ctx, R, cc, of, t, o);
      K.fx(ctx, e.fx, 3, -3, 19, t, INK);
    },
  });
})();
