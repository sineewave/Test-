'use strict';
/* A1 · 小黄雨衣渔夫猫 — tabby in a yellow oilskin sou'wester + raincoat + rubber boots.
   Clean warm-brown ink with heavier lines on the shadow side, soft radial volume, oilskin gloss streaks,
   huge glossy eyes (dark iris → amber glow, 3 highlights, lash line). */
(() => {
  const K = Cats2, TAU = Math.PI * 2;
  const INK = '#4a2c20';
  const COATS = {
    orange: { name: '橘虎斑', fur: '#f5a65b', light: '#ffdcae', dark: '#d9793a', stripe: '#c0601f', muzzle: '#fff5e8', ear: '#ffad9e', paw: '#fff1df', iris: ['#21120b', '#5a2e18', '#eea24a'] },
    cream: { name: '奶油虎斑', fur: '#efd3ad', light: '#fff5e4', dark: '#d2ab7c', stripe: '#c08f5a', muzzle: '#fffaf3', ear: '#ffb8ad', paw: '#fffaf2', iris: ['#13202e', '#2c5576', '#86cdea'] },
    white: { name: '白团子', fur: '#fbf8f5', light: '#ffffff', dark: '#dcd5e3', stripe: null, muzzle: '#ffffff', ear: '#ffb6c4', paw: '#ffffff', iris: ['#1a2040', '#2f5d9e', '#93d8f5'] },
  };
  const OUTFITS = {
    rain: { name: '黄雨衣（默认）', coat: { base: '#ffd23f', light: '#fff3a6', dark: '#eaa21a', deep: '#c98309', hem: '#e9a51c' }, hat: 'souwester', boots: '#2e5f7f', acc: null },
    ice: { name: '冰钓：毛线帽 + 围巾', coat: { base: '#ffd23f', light: '#fff3a6', dark: '#eaa21a', deep: '#c98309', hem: '#e9a51c' }, hat: 'knit', boots: '#7a3b2a', acc: 'scarf' },
    night: { name: '夜钓：藏青雨衣 + 头灯', coat: { base: '#36557c', light: '#6f90b8', dark: '#22395a', deep: '#182a44', hem: '#2a4466' }, hat: 'souwester', boots: '#f2c230', acc: 'lamp', reflect: true },
  };
  const A = { bodyY: -14, bodyRx: 13.5, bodyRy: 13, neck: -25, headR: 17, sh: [9, -7], hip: [6, 7], arm: 12, leg: 7, paw: 5 };
  const MCOL = { mouth: INK, mouthIn: '#9b3a46', tongue: '#ff8396', mouthW: 0.95 };

  /* ---------- eyes ---------- */
  function eye(ctx, x, y, sx, mode, side, cc, t, look = 0, bl = 0) {
    const rx = 4.5 * sx, ry = 5.5;
    ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const lid = (yIn, yOut, col) => { // fill the lid area above a line from inner to outer corner
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, rx + 0.4, ry + 0.4, 0, 0, TAU); ctx.clip();
      ctx.beginPath(); ctx.moveTo(-side * rx * 1.4, yIn); ctx.lineTo(side * rx * 1.4, yOut); ctx.lineTo(side * rx * 1.4, -ry * 2); ctx.lineTo(-side * rx * 1.4, -ry * 2); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.35; ctx.beginPath();
      const xi = -side * rx * 1.02, xo = side * rx * 1.08;
      ctx.moveTo(xi, yIn + (yOut - yIn) * -0.0); ctx.lineTo(xo, yOut); ctx.stroke();
    };
    const iris = (scaleI = 1, px = look, py = 0) => {
      const g = ctx.createLinearGradient(0, -ry, 0, ry);
      g.addColorStop(0, cc.iris[0]); g.addColorStop(0.5, cc.iris[1]); g.addColorStop(1, cc.iris[2]);
      ctx.beginPath(); ctx.ellipse(px * 0.6, py, rx * scaleI, ry * scaleI, 0, 0, TAU); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); ctx.ellipse(px * 0.9, py - 0.4, rx * 0.56 * scaleI, ry * 0.6 * scaleI, 0, 0, TAU); ctx.fillStyle = 'rgba(12,6,4,0.85)'; ctx.fill();
      // reflected glow at the bottom
      ctx.strokeStyle = K.rgba(cc.iris[2], 0.9); ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(px * 0.6, py, rx * 0.72 * scaleI, ry * 0.74 * scaleI, 0, 0.45, Math.PI - 0.45); ctx.stroke();
      // highlights
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(px * 0.5 - 1.5 * sx, py - 2.1, 1.75 * sx * scaleI, 1.55 * scaleI, -0.35, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(px * 0.5 + 1.75 * sx, py + 2.0, 0.8 * scaleI, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(px * 0.5 + 2.1 * sx, py - 2.9, 0.42 * scaleI, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    };
    const lash = () => { // upper lash line + outer flick
      ctx.strokeStyle = INK; ctx.lineWidth = 1.45;
      ctx.beginPath(); ctx.ellipse(0, 0, rx + 0.25, ry + 0.25, 0, Math.PI + 0.25, TAU - 0.25); ctx.stroke();
      ctx.lineWidth = 1.0; ctx.beginPath(); ctx.moveTo(side * rx * 0.92, -ry * 0.42); ctx.quadraticCurveTo(side * (rx + 1.4), -ry * 0.62, side * (rx + 1.9), -ry * 0.95); ctx.stroke();
      ctx.lineWidth = 0.6; ctx.strokeStyle = K.rgba(INK, 0.5); ctx.beginPath(); ctx.ellipse(0, 0, rx + 0.1, ry + 0.1, 0, 0.5, Math.PI - 0.5); ctx.stroke();
    };
    if (mode === 'open' && bl > 0.5) mode = 'blink';
    if (mode === 'open') {
      ctx.save(); ctx.scale(1, 1 - bl * 0.8); iris(); ctx.restore(); lash();
    } else if (mode === 'blink' || mode === 'closed') {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-rx, 0.4); ctx.quadraticCurveTo(0, mode === 'closed' ? 3.6 : 2.6, rx, 0.4); ctx.stroke();
      ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(side * rx * 0.95, 0.6); ctx.lineTo(side * (rx + 1.6), -0.4); ctx.stroke();
    } else if (mode === 'smile') {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(-rx * 0.95, 1.6); ctx.quadraticCurveTo(0, -4.8, rx * 0.95, 1.6); ctx.stroke();
    } else if (mode === 'squint') {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(side * -rx, -2.6); ctx.lineTo(side * rx * 0.6, 0); ctx.lineTo(side * -rx, 2.6); ctx.stroke();
    } else if (mode === 'wide') {
      const j = Math.sin(t * 34) * 0.25;
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.08, ry * 1.1, 0, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.beginPath(); ctx.arc(j + side * 0.3, 0.3, 2.3, 0, TAU); ctx.fillStyle = cc.iris[0]; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(j + side * 0.3 - 0.8, -0.6, 0.75, 0, TAU); ctx.fill();
    } else if (mode === 'focus') {
      iris(1, 1.1, 0.6); lash();
      lid(-ry * 0.02, -ry * 0.62, cc.fur);
    } else if (mode === 'sleepy') {
      iris(1, 0, 0.8); lash();
      const d = Math.sin(t * 1.3) * 0.5;
      lid(-ry * 0.02 + d, ry * 0.08 + d, cc.fur);
      ctx.strokeStyle = K.rgba(INK, 0.6); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(side * rx * 0.9, ry * 0.25 + d); ctx.lineTo(side * (rx + 1.3), ry * 0.5 + d); ctx.stroke();
    } else if (mode === 'smug') {
      iris(1, side > 0 ? 1.6 : 1.6, 0.9); lash();
      lid(-ry * 0.08, ry * 0.02, cc.fur);
    } else if (mode === 'teary') {
      iris(1.02, 0, 0.3); lash();
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.clip();
      ctx.fillStyle = 'rgba(160,225,255,0.55)'; ctx.beginPath(); ctx.moveTo(-rx, ry * 0.35);
      for (let i = 0; i <= 6; i++) ctx.lineTo(-rx + i * rx / 3, ry * 0.35 + Math.sin(t * 6 + i) * 0.5);
      ctx.lineTo(rx, ry); ctx.lineTo(-rx, ry); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-1.8 * sx, 1.2, 0.7, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(1.2 * sx, -0.6, 0.5, 0, TAU); ctx.fill();
      // stream
      const p = (t * 0.8) % 1;
      ctx.fillStyle = 'rgba(150,215,255,0.9)'; ctx.strokeStyle = K.rgba(INK, 0.5); ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(side * rx * 0.55, ry * 0.75); ctx.quadraticCurveTo(side * rx * 0.9, ry * 1.6, side * rx * 0.75, ry * 2.1 + p * 1.5);
      ctx.quadraticCurveTo(side * rx * 0.35, ry * 1.6, side * rx * 0.2, ry * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function brow(ctx, x, y, side, e, cc) {
    let a = 0, dy = -(e.brow || 0) * 0.9;
    if (e.brow < 0) a = 0.42 * side * -e.brow; // angry: inner end down
    if (e.browWorry) a = -0.38 * side;          // worried: inner end up
    if (e.browSmug) { if (side > 0) { dy -= 1.2; a = -0.15 * side; } else { dy += 0.4; a = 0.12 * side; } }
    ctx.save(); ctx.translate(x, y + dy); ctx.rotate(a);
    ctx.strokeStyle = cc.stripe || '#8b7a8e'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2.2, 0.3); ctx.quadraticCurveTo(0, -0.7, 2.2, 0.2); ctx.stroke();
    ctx.restore();
  }

  /* ---------- head ---------- */
  function headPath(ctx, yaw) {
    const m = yaw * 3.2; // muzzle bump on the near side in profile
    ctx.beginPath();
    ctx.moveTo(0, -15.5);
    ctx.bezierCurveTo(9, -15.5, 16, -11, 17.2, -3);
    ctx.bezierCurveTo(17.6, 0, 18.6, 1.5, 19.6 + m, 3.4);   // cheek tuft
    ctx.lineTo(17.4 + m, 4.2); ctx.lineTo(18.8 + m, 6.6); ctx.lineTo(16 + m, 7.6);
    ctx.bezierCurveTo(13.5 + m * 0.6, 12.5, 7, 14, 0, 14);
    ctx.bezierCurveTo(-7, 14, -13.5, 12.5, -16, 7.6);
    ctx.lineTo(-18.8, 6.6); ctx.lineTo(-17.4, 4.2); ctx.lineTo(-19.6, 3.4);
    ctx.bezierCurveTo(-18.6, 1.5, -17.6, 0, -17.2, -3);
    ctx.bezierCurveTo(-16, -11, -9, -15.5, 0, -15.5);
    ctx.closePath();
  }
  function ear(ctx, bx, by, side, rot, cc, sz = 1) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot); ctx.scale(sz, sz);
    const p = () => { ctx.beginPath(); ctx.moveTo(-4.6, 2); ctx.quadraticCurveTo(-3.6, -6, -0.4, -10.6); ctx.quadraticCurveTo(0.6, -11.4, 1.4, -10.2); ctx.quadraticCurveTo(4.4, -5, 4.8, 2); ctx.closePath(); };
    K.shape(ctx, p, { x: 0, y: -4, rx: 5, ry: 7 }, { base: cc.fur, light: cc.light, dark: cc.dark, ink: INK, lw: 1.05 });
    ctx.beginPath(); ctx.moveTo(-2.6, 1.5); ctx.quadraticCurveTo(-1.8, -4.5, 0.2, -7.6); ctx.quadraticCurveTo(2.6, -3.5, 2.8, 1.5); ctx.closePath();
    ctx.fillStyle = cc.ear; ctx.fill();
    ctx.strokeStyle = K.rgba('#ffffff', 0.85); ctx.lineWidth = 0.55; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-1.6, 1); ctx.lineTo(-0.6, -3); ctx.moveTo(0.4, 1.4); ctx.lineTo(0.8, -2.2); ctx.moveTo(1.8, 1); ctx.lineTo(1.6, -2); ctx.stroke();
    if (cc.stripe) { ctx.strokeStyle = K.rgba(cc.stripe, 0.7); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-3.4, -3); ctx.lineTo(-1.8, -2.4); ctx.stroke(); }
    ctx.restore();
  }

  /** hat layers: 'back' (underside of the brim behind the head), 'front' (crown + ears + brim) */
  function hat(ctx, layer, yaw, cc, of, t, R) {
    const C = of.coat, sx = yaw * 3;
    if (of.hat === 'knit') {
      if (layer === 'back') return;
      // knit beanie with folded cuff + pompom, ears through holes
      const p = () => { ctx.beginPath(); ctx.moveTo(-16.5 + sx * 0.3, -6); ctx.bezierCurveTo(-16, -19, -7, -22.5, 0 + sx, -22.5); ctx.bezierCurveTo(7 + sx, -22.5, 16, -19, 16.5 + sx * 0.3, -6); ctx.closePath(); };
      K.shape(ctx, p, { x: sx * 0.5, y: -14, rx: 16.5, ry: 9 }, { base: '#e2574c', light: '#ff8f7d', dark: '#b8362f', ink: INK, lw: 1.1, inner: () => {
        ctx.strokeStyle = 'rgba(140,30,30,0.35)'; ctx.lineWidth = 0.8;
        for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 4.2 + sx, -22); ctx.quadraticCurveTo(i * 4.6 + sx * 0.6, -14, i * 4.4 + sx * 0.3, -7); ctx.stroke(); }
      } });
      ear(ctx, -9 + sx, -16, -1, -0.42, cc, 0.9 - yaw * 0.1); ear(ctx, 9 + sx, -16, 1, 0.42, cc, 0.9);
      const q = () => { K.rrect(ctx, -18 + sx * 0.25, -9.5, 36, 6.4, 3.2); };
      K.shape(ctx, q, { x: sx * 0.25, y: -6.3, rx: 18, ry: 3.2 }, { base: '#f6efe2', light: '#ffffff', dark: '#d8cdb9', ink: INK, lw: 1.05, inner: () => {
        ctx.strokeStyle = 'rgba(150,120,90,0.35)'; ctx.lineWidth = 0.6; for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * 2.1 + sx * 0.25, -9); ctx.lineTo(i * 2.1 + sx * 0.25 + 0.5, -3.6); ctx.stroke(); }
      } });
      const pb = Math.sin(t * 3) * 0.8;
      K.shape(ctx, () => K.ell(ctx, sx + 1 + pb, -25.5, 4.6, 4.2), { x: sx + 1, y: -25.5, rx: 4.6, ry: 4.2 }, { base: '#f6efe2', light: '#fff', dark: '#d2c4ac', ink: INK, lw: 1 });
      return;
    }
    // sou'wester
    if (layer === 'back') {
      const p = () => { ctx.beginPath(); ctx.ellipse(-yaw * 7, 1.5 + yaw * 1.5, 20.5 + yaw * 4, 12.5, -yaw * 0.18, 0, Math.PI * 2); };
      K.shape(ctx, p, { x: -yaw * 6, y: 2, rx: 21, ry: 11 }, { base: C.dark, light: C.base, dark: C.deep, ink: INK, lw: 1.05, flat: false });
      return;
    }
    // crown
    const cp = () => { ctx.beginPath(); ctx.moveTo(-15.5 + sx * 0.2, -7); ctx.bezierCurveTo(-15.5, -16, -9, -21, 0 + sx, -21.5); ctx.bezierCurveTo(9 + sx, -21, 15.5 + sx * 0.5, -16, 15.5 + sx * 0.4, -7); ctx.closePath(); };
    K.shape(ctx, cp, { x: sx * 0.6, y: -14, rx: 15.5, ry: 8 }, { base: C.base, light: C.light, dark: C.dark, ink: INK, lw: 1.1, inner: () => {
      ctx.strokeStyle = K.rgba(C.deep, 0.45); ctx.lineWidth = 0.6; ctx.setLineDash([1.1, 1]);
      ctx.beginPath(); ctx.moveTo(sx - 0.5, -21); ctx.quadraticCurveTo(sx * 0.5 - 1, -14, sx * 0.4 - 1.5, -7.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-9 + sx * 0.6, -18.5); ctx.quadraticCurveTo(-12 + sx * 0.5, -13, -12.5 + sx * 0.4, -7.5); ctx.stroke();
      ctx.setLineDash([]);
      // gloss
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(-10, -15.5); ctx.quadraticCurveTo(-7.5, -19.6, -2.5, -20.2); ctx.quadraticCurveTo(-7, -18, -8.6, -14.2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(-11, -12.6, 0.8, 0, TAU); ctx.fill();
      if (!of.reflect) { // little embroidered fish badge on the crown's near side
        K.fish(ctx, 8 + sx * 0.6, -12, 7, -0.15, 'blue', 0, 0);
      }
    } });
    // ears through the crown (hole rims)
    const ey = -16, ex = 8.6;
    for (const s of [-1, 1]) {
      const sz = (s < 0 ? 1 - yaw * 0.18 : 1) * 0.8;
      ear(ctx, s * ex + sx, ey, s, s * 0.36 - yaw * 0.08, cc, sz);
      ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.fillStyle = C.deep;
      ctx.beginPath(); ctx.ellipse(s * ex + sx, ey + 1.6, 5.2 * sz, 1.4, s * 0.25, 0, Math.PI); ctx.fill(); ctx.stroke();
    }
    if (of.acc === 'lamp') { // headlamp on the crown front
      ctx.save(); ctx.translate(sx * 1.4 + 1, -13.5);
      K.shape(ctx, () => K.rrect(ctx, -3.4, -2.8, 6.8, 5.6, 1.8), { x: 0, y: 0, rx: 3.4, ry: 2.8 }, { base: '#e9eef4', light: '#ffffff', dark: '#9aa7b8', ink: INK, lw: 0.9 });
      const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 7); gl.addColorStop(0, 'rgba(255,248,200,0.95)'); gl.addColorStop(0.3, 'rgba(255,240,170,0.45)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // front brim: wide lens, tips droop past the cheeks (the signature silhouette)
    const bp = () => {
      ctx.beginPath();
      ctx.moveTo(-24 + sx * 0.6, -0.5);
      ctx.bezierCurveTo(-23 + sx * 0.6, -3.5, -18, -9.6, sx * 0.8, -10.4);
      ctx.bezierCurveTo(18 + sx, -9.6, 23.5 + sx, -3.5, 24.5 + sx * 1.2, -0.5);
      ctx.bezierCurveTo(25 + sx * 1.2, 1.4, 23 + sx, 1.6, 21.5 + sx, 0.6);
      ctx.bezierCurveTo(15 + sx, -4.6, 6 + sx, -6.6, sx * 0.8, -6.8);
      ctx.bezierCurveTo(-6, -6.6, -15 + sx * 0.6, -4.6, -21.5 + sx * 0.6, 0.6);
      ctx.bezierCurveTo(-23 + sx * 0.6, 1.6, -25 + sx * 0.6, 1.4, -24 + sx * 0.6, -0.5);
      ctx.closePath();
    };
    K.shape(ctx, bp, { x: sx, y: -5, rx: 24, ry: 5 }, { base: C.base, light: C.light, dark: C.dark, ink: INK, lw: 1.15, inner: () => {
      ctx.strokeStyle = K.rgba(C.deep, 0.5); ctx.lineWidth = 0.55; ctx.setLineDash([1.1, 0.9]);
      ctx.beginPath(); ctx.moveTo(-21.5 + sx * 0.6, -0.8); ctx.bezierCurveTo(-15, -6.5, -6, -8.4, sx * 0.8, -8.6); ctx.bezierCurveTo(6 + sx, -8.4, 15 + sx, -6.5, 22 + sx, -0.8); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.moveTo(-17, -6.4); ctx.quadraticCurveTo(-10, -9.6, -3, -9.8); ctx.quadraticCurveTo(-10, -8.4, -15.4, -5.4); ctx.closePath(); ctx.fill();
      if (of.reflect) { ctx.fillStyle = 'rgba(230,240,255,0.9)'; ctx.fillRect(-24, -4.2, 48, 1.3); }
    } });
  }

  function face(ctx, R, e, cc, t, opts = {}) {
    const yaw = R.yaw, fx = yaw * 6.5, sq = 1 - yaw * 0.3;
    const look = opts.look ?? yaw * 0.8;
    // tabby cheek stripes
    if (cc.stripe) {
      ctx.strokeStyle = K.rgba(cc.stripe, 0.85); ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        const ex = s * 17.5 + (s > 0 ? yaw * 1.5 : yaw * 2);
        for (let i = 0; i < 2; i++) { ctx.lineWidth = 1.3 - i * 0.3; ctx.beginPath(); ctx.moveTo(ex, 1 + i * 3); ctx.lineTo(ex - s * (4 - i), 1.6 + i * 3.2); ctx.stroke(); }
      }
    }
    // muzzle puffs + chin
    ctx.fillStyle = cc.muzzle;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * 3.1 * sq, 7.3, 4.3 * sq, 3.5, 0, 0, TAU); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(fx, 10.6, 4.2 * sq, 2.6, 0, 0, TAU); ctx.fill();
    // blush with hatching
    const bA = 0.4 * (e.blush || 0.9);
    for (const s of [-1, 1]) {
      const bx = fx + s * 12 * sq + (s < 0 ? yaw * 1.5 : 0);
      ctx.fillStyle = `rgba(255,120,120,${bA})`; ctx.beginPath(); ctx.ellipse(bx, 7.2, 3.2 * (s < 0 ? sq : 1), 1.9, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(220,80,80,${bA * 1.3})`; ctx.lineWidth = 0.45;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(bx + i * 1.3 - 0.4, 8.1); ctx.lineTo(bx + i * 1.3 + 0.5, 6.4); ctx.stroke(); }
    }
    // eyes
    const bl = K.blink(t, opts.seed || 0);
    const eyeY = 2.2, gap = 7.8;
    const exL = fx - gap * sq * (1 - yaw * 0.15), exR = fx + gap * sq;
    if (yaw < 0.92) eye(ctx, exL, eyeY, 1 - yaw * 0.42, e.eye, -1, cc, t, look, bl);
    eye(ctx, exR, eyeY, 1 - yaw * 0.08, e.eye, 1, cc, t, look, bl);
    // nose + mouth
    ctx.fillStyle = '#ff8c98'; ctx.strokeStyle = INK; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(fx - 1.5, 4.9); ctx.quadraticCurveTo(fx, 4.3, fx + 1.5, 4.9); ctx.quadraticCurveTo(fx + 0.4, 6.6, fx, 6.6); ctx.quadraticCurveTo(fx - 0.4, 6.6, fx - 1.5, 4.9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(fx - 0.5, 5.0, 0.5, 0.3, 0, 0, TAU); ctx.fill();
    K.mouth(ctx, e.mouth, fx, 7.3, 0.85, MCOL, t);
    // whiskers (long, thin, past the silhouette)
    ctx.strokeStyle = K.rgba(INK, 0.55); ctx.lineWidth = 0.45; ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      if (s < 0 && yaw > 0.85) continue;
      const wx = fx + s * 8 * sq;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(wx, 7.4 + i * 1.6); ctx.quadraticCurveTo(wx + s * 7, 6.4 + i * 2.6, wx + s * 13, 6.8 + i * 4); ctx.stroke(); }
    }
    return { exL, exR, eyeY };
  }

  function drawHead(ctx, R, cc, of, t, o) {
    const e = { ...(K.EXPR[R.expr] || K.EXPR.neutral) };
    const yaw = R.yaw;
    ctx.save(); ctx.translate(R.head.x, R.head.y); ctx.rotate(R.head.rot);
    const helmet = R.gear === 'helmet';
    if (!helmet && of.hat === 'souwester') hat(ctx, 'back', yaw, cc, of, t, R);
    if (helmet) { helmetDraw(ctx, R, cc, of, t, e, o); ctx.restore(); return e; }
    if (R.back) {
      K.shape(ctx, c => headPath(c, 0), { x: 0, y: 0, rx: 18, ry: 15 }, { base: cc.fur, light: cc.light, dark: cc.dark, ink: INK, lw: 1.15, rim: '#bfe6ff' });
      if (cc.stripe) { ctx.strokeStyle = K.rgba(cc.stripe, 0.8); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, 2); ctx.lineTo(i * 4.5, 9); ctx.stroke(); } }
      hat(ctx, 'front', 0, cc, of, t, R);
      ctx.restore(); return e;
    }
    K.shape(ctx, c => headPath(c, yaw), { x: 0, y: 0, rx: 18, ry: 15 }, { base: cc.fur, light: cc.light, dark: cc.dark, ink: INK, lw: 1.15, rim: '#bfe6ff', rimW: 1.2 });
    face(ctx, R, e, cc, t, o);
    hat(ctx, 'front', yaw, cc, of, t, R);
    // brows peek under the brim (drawn over it: they carry the attitude)
    const fx = yaw * 6.5, sq = 1 - yaw * 0.3;
    if (yaw < 0.92) brow(ctx, fx - 7.8 * sq, -4.3, -1, e, cc);
    brow(ctx, fx + 7.8 * sq, -4.3, 1, e, cc);
    ctx.restore();
    return e;
  }

  /* brass diving helmet with ear domes */
  function helmetDraw(ctx, R, cc, of, t, e, o) {
    const yaw = R.yaw, px = yaw * 5;
    const B = { base: '#e9b64f', light: '#fff0b0', dark: '#a8691f', ink: INK, lw: 1.2 };
    for (const s of [-1, 1]) K.shape(ctx, () => K.ell(ctx, s * 11 + px * 0.6, -16, 5.2, 5.6, s * 0.3), { x: s * 11, y: -16, rx: 5.2, ry: 5.6 }, B);
    K.shape(ctx, () => K.ell(ctx, 0, -1, 21, 20), { x: 0, y: -1, rx: 21, ry: 20 }, { ...B, rim: '#9fe8ff', rimW: 1.4 });
    // rivets band
    ctx.fillStyle = '#7a4a18';
    for (let i = 0; i < 9; i++) { const a = Math.PI * 0.1 + i * Math.PI * 0.1; ctx.beginPath(); ctx.arc(Math.cos(a + Math.PI) * 19 * -1 * 0 + Math.cos(Math.PI + a) * 19.2, -1 + Math.sin(Math.PI + a) * 19.2 * -1 * -1, 0.7, 0, TAU); ctx.fill(); }
    // porthole: the face inside
    const pr = 12.6;
    ctx.save(); K.ell(ctx, px, 2, pr, pr); ctx.clip();
    ctx.fillStyle = '#cdeaf2'; ctx.fillRect(-30, -30, 60, 60);
    ctx.save(); ctx.translate(px * 0.2, 0.5); ctx.scale(0.92, 0.92);
    K.shape(ctx, c => headPath(c, yaw), { x: 0, y: 0, rx: 18, ry: 15 }, { base: cc.fur, light: cc.light, dark: cc.dark, ink: INK, lw: 1.1 });
    if (cc.stripe) { ctx.strokeStyle = K.rgba(cc.stripe, 0.8); ctx.lineWidth = 1.6; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 3.5 + yaw * 3, -14); ctx.lineTo(i * 3 + yaw * 3, -9); ctx.stroke(); } }
    face(ctx, R, e, cc, t, o);
    const fx = yaw * 6.5, sq = 1 - yaw * 0.3;
    if (yaw < 0.92) brow(ctx, fx - 7.8 * sq, -4.3, -1, e, cc); brow(ctx, fx + 7.8 * sq, -4.3, 1, e, cc);
    ctx.restore();
    // glass tint + reflections
    const g = ctx.createLinearGradient(px - pr, -pr, px + pr, pr); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.4, 'rgba(160,220,240,0.08)'); g.addColorStop(1, 'rgba(40,120,160,0.25)');
    ctx.fillStyle = g; ctx.fillRect(-30, -30, 60, 60);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(px - 6, -5, 1.6, 5, 0.7, 0, TAU); ctx.fill();
    ctx.restore();
    // porthole ring + bolts
    ctx.lineWidth = 3.4; ctx.strokeStyle = INK; K.ell(ctx, px, 2, pr + 0.4, pr + 0.4); ctx.stroke();
    const rg = ctx.createLinearGradient(px - pr, -pr, px + pr, pr + 4); rg.addColorStop(0, '#fff2b8'); rg.addColorStop(0.5, '#e1a744'); rg.addColorStop(1, '#8a5520');
    ctx.lineWidth = 2.4; ctx.strokeStyle = rg; K.ell(ctx, px, 2, pr + 0.4, pr + 0.4); ctx.stroke();
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; ctx.fillStyle = '#fff1bd'; ctx.strokeStyle = INK; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(px + Math.cos(a) * (pr + 0.4), 2 + Math.sin(a) * (pr + 0.4), 0.9, 0, TAU); ctx.fill(); ctx.stroke(); }
    // valve on top
    K.shape(ctx, () => K.rrect(ctx, -2.2 - px * 0.2, -24.5, 4.4, 4.5, 1.2), { x: 0, y: -22, rx: 2.2, ry: 2.2 }, B);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-12, -10, 2.2, 4.5, 0.6, 0, TAU); ctx.fill();
  }

  /* ---------- body parts ---------- */
  function coatPath(ctx, flare = 0) {
    ctx.beginPath();
    ctx.moveTo(-7.5, -12.5);
    ctx.bezierCurveTo(-11.5, -11.5, -12.6, -6, -13.4, 0);
    ctx.bezierCurveTo(-14.2, 6, -16 - flare, 10, -16.4 - flare, 12.4);
    ctx.bezierCurveTo(-16.2 - flare, 14.6, -12, 14.8, -8, 14.2);
    ctx.quadraticCurveTo(0, 15.8, 8, 14.2);
    ctx.bezierCurveTo(12, 14.8, 16.2 + flare, 14.6, 16.4 + flare, 12.4);
    ctx.bezierCurveTo(16 + flare, 10, 14.2, 6, 13.4, 0);
    ctx.bezierCurveTo(12.6, -6, 11.5, -11.5, 7.5, -12.5);
    ctx.closePath();
  }
  function drawBody(ctx, R, cc, of, t) {
    const C = of.coat, yaw = R.yaw, b = R.body;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.scale(b.sx, b.sy);
    const flare = R.footMode === 'stand' ? Math.sin((t || 0) * 7.5) * 0.8 : R.swim ? 1.5 : 0;
    const cx = yaw * 6;
    K.shape(ctx, c => coatPath(c, flare), { x: 0, y: 1, rx: 15, ry: 14 }, { base: C.base, light: C.light, dark: C.dark, ink: INK, lw: 1.2, rim: '#bfe8ff', rimW: 1.2, inner: () => {
      // hem band
      ctx.fillStyle = K.rgba(C.deep, 0.35); ctx.fillRect(-20, 10.8, 40, 6);
      ctx.strokeStyle = K.rgba(C.deep, 0.6); ctx.lineWidth = 0.5; ctx.setLineDash([1, 0.9]);
      ctx.beginPath(); ctx.moveTo(-17, 10.6); ctx.quadraticCurveTo(0, 12.2, 17, 10.6); ctx.stroke(); ctx.setLineDash([]);
      if (of.reflect) { ctx.fillStyle = 'rgba(225,238,255,0.95)'; ctx.fillRect(-20, 6.4, 40, 1.6); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(-20, 6.4, 40, 0.5); }
      if (!R.back) {
        // front opening + toggles
        ctx.strokeStyle = K.rgba(INK, 0.7); ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(cx, -10); ctx.quadraticCurveTo(cx + 0.8, 2, cx + 0.4, 14.6); ctx.stroke();
        for (const ty of [-4.5, 2.5]) {
          ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(cx - 2.4, ty); ctx.lineTo(cx + 2.6, ty); ctx.stroke();
          ctx.fillStyle = '#8a5a34'; ctx.strokeStyle = INK; ctx.lineWidth = 0.5;
          K.rrect(ctx, cx - 0.3, ty - 0.9, 3.4, 1.8, 0.9); ctx.fill(); ctx.stroke();
        }
        // pocket on the near side
        const px = cx + 7.5 - yaw * 2;
        ctx.fillStyle = K.rgba(C.dark, 0.55); K.rrect(ctx, px - 3.2, 3.6, 6.2, 5, 1.2); ctx.fill();
        ctx.strokeStyle = K.rgba(INK, 0.6); ctx.lineWidth = 0.6; ctx.stroke();
        ctx.fillStyle = C.base; K.rrect(ctx, px - 3.5, 2.8, 6.8, 2, 0.9); ctx.fill(); ctx.stroke();
      } else {
        ctx.strokeStyle = K.rgba(C.deep, 0.5); ctx.lineWidth = 0.6; ctx.setLineDash([1, 0.9]);
        ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 13.5); ctx.stroke(); ctx.setLineDash([]);
      }
      // oilskin gloss streaks
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(-10.2, -6); ctx.quadraticCurveTo(-11.6, 0, -11.2, 5.5); ctx.quadraticCurveTo(-10.2, 0.5, -8.8, -5.4); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(-10.4, 7.6, 0.75, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(-5.5, -10.6); ctx.quadraticCurveTo(-3, -11.4, -0.8, -11.2); ctx.quadraticCurveTo(-3, -10.4, -5, -9.6); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    } });
    // collar flaps
    if (!R.back) {
      for (const s of [-1, 1]) {
        const p = () => { ctx.beginPath(); ctx.moveTo(cx * 0.6 + s * 1, -12.8); ctx.lineTo(cx * 0.8 + s * 8.6, -13.2); ctx.quadraticCurveTo(cx * 0.8 + s * 7.5, -8.5, cx * 0.8 + s * 3.4, -6.4); ctx.closePath(); };
        K.shape(ctx, p, { x: cx * 0.8 + s * 4.5, y: -10.5, rx: 4.5, ry: 3.5 }, { base: C.light, light: '#ffffff', dark: C.base, ink: INK, lw: 0.95 });
      }
    }
    if (of.acc === 'scarf') {
      const p = () => { K.rrect(ctx, -11, -15.5, 22, 6, 3); };
      K.shape(ctx, p, { x: 0, y: -12.5, rx: 11, ry: 3 }, { base: '#3f8f8a', light: '#7cc6bd', dark: '#2a6662', ink: INK, lw: 1.05, inner: () => { ctx.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = -4; i <= 4; i += 2) ctx.fillRect(i * 2.4 - 0.6, -15.5, 1.2, 6); } });
      const q = () => { ctx.beginPath(); ctx.moveTo(cx + 3, -11); ctx.lineTo(cx + 7.6, -10); ctx.lineTo(cx + 7, 0.5); ctx.lineTo(cx + 3.2, 0); ctx.closePath(); };
      K.shape(ctx, q, { x: cx + 5, y: -5, rx: 2.4, ry: 5 }, { base: '#3f8f8a', light: '#7cc6bd', dark: '#2a6662', ink: INK, lw: 1, inner: () => { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(cx, -6, 10, 1.2); ctx.fillRect(cx, -3, 10, 1.2); } });
    }
    ctx.restore();
  }
  function sleeve(ctx, R, i, of, cc) {
    const C = of.coat, sh = R.sh[i], pw = R.paw[i];
    const dx = pw.x - sh.x, dy = pw.y - sh.y, L = Math.hypot(dx, dy) || 1;
    const wrist = { x: pw.x - dx / L * 2.4, y: pw.y - dy / L * 2.4 };
    const mid = { x: (sh.x + wrist.x) / 2 + (R.pawMode[i] === 'up' ? -2 : 1.2), y: (sh.y + wrist.y) / 2 + 1.5 };
    const far = i === 1;
    K.tube(ctx, [sh, mid, wrist], 6.4, { base: far ? C.dark : C.base, ink: INK, lw: 1.1, shade: far ? null : K.rgba(C.dark, 0.7), hi: far ? null : K.rgba(C.light, 0.8) });
    // cuff
    ctx.save(); ctx.translate(wrist.x, wrist.y); ctx.rotate(Math.atan2(dy, dx));
    K.shape(ctx, () => K.ell(ctx, 0, 0, 1.6, 3.9), { x: 0, y: 0, rx: 1.6, ry: 3.9 }, { base: far ? C.deep : C.dark, ink: INK, lw: 0.9, flat: true });
    ctx.restore();
    // paw
    K.shape(ctx, () => K.ell(ctx, pw.x, pw.y, 3.3, 3), { x: pw.x, y: pw.y, rx: 3.3, ry: 3 }, { base: far ? K.mix(cc.paw, cc.dark, 0.35) : cc.paw, light: '#ffffff', dark: K.mix(cc.paw, cc.dark, 0.4), ink: INK, lw: 0.95 });
    if (!far) { ctx.strokeStyle = K.rgba(INK, 0.5); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(pw.x + 0.3, pw.y + 0.6); ctx.lineTo(pw.x + 0.6, pw.y + 2.4); ctx.moveTo(pw.x + 1.8, pw.y + 0.3); ctx.lineTo(pw.x + 2.2, pw.y + 2); ctx.stroke(); }
  }
  function boot(ctx, R, i, of) {
    const f = R.foot[i], far = i === 1, col = of.boots;
    const yaw = R.yaw, fwd = R.footMode === 'swim' ? -1 : 1;
    const B = { base: far ? K.mix(col, '#000000', 0.25) : col, light: K.mix(col, '#ffffff', 0.45), dark: K.mix(col, '#000000', 0.35), ink: INK, lw: 1.05 };
    if (R.footMode === 'swim') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(R.body.rot - Math.PI / 2 + Math.sin((R.t || 0) * 6 + i) * 0.2);
      K.shape(ctx, () => { K.rrect(ctx, -3.2, -3, 6.4, 6.2, 2.4); }, { x: 0, y: 0, rx: 3.2, ry: 3 }, B);
      K.shape(ctx, () => K.ell(ctx, -3.2, 2.2, 4.6, 2.6, 0.2), { x: -3.2, y: 2.2, rx: 4.6, ry: 2.6 }, B);
      ctx.restore(); return;
    }
    if (R.footMode === 'tuck') {
      K.shape(ctx, () => K.ell(ctx, f.x, f.y - 1.5, 4.2, 3), { x: f.x, y: f.y - 1.5, rx: 4.2, ry: 3 }, B); return;
    }
    const toe = (R.back ? 0 : 2.6 * (yaw * 0.9 + 0.1)) * fwd;
    const shaftTop = R.footMode === 'stand' ? -8 : -4.5;
    // shaft
    K.shape(ctx, () => K.rrect(ctx, f.x - 3.3, f.y + shaftTop, 6.6, -shaftTop + 0.2, 2.2), { x: f.x, y: f.y - 3, rx: 3.3, ry: 3.5 }, B);
    // toe
    K.shape(ctx, () => K.ell(ctx, f.x + toe, f.y - 1.9, 4.4 + Math.abs(toe) * 0.4, 2.9), { x: f.x + toe, y: f.y - 1.9, rx: 4.8, ry: 2.9 }, B);
    // sole + shine
    ctx.fillStyle = '#f3ede2'; ctx.strokeStyle = INK; ctx.lineWidth = 0.6;
    K.rrect(ctx, f.x + toe - 4.6, f.y - 0.6, 9.2 + Math.abs(toe) * 0.3, 1.4, 0.7); ctx.fill(); ctx.stroke();
    if (!far) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(f.x - 1.5, f.y + shaftTop + 1.8, 0.6, 1.4, 0, 0, TAU); ctx.fill(); }
  }
  function tail(ctx, R, cc, t) {
    const b = R.tail; let pts;
    if (R.swim) {
      const base = K.bp(R, -3, 13);
      pts = [base, { x: base.x - 8, y: base.y + 2 + b.swish * 4 }, { x: base.x - 15, y: base.y - 2 - b.swish * 5 }, { x: base.x - 21, y: base.y + b.swish * 6 }];
    } else if (R.lying) {
      const base = { x: R.body.x - 15, y: -5 };
      pts = [base, { x: base.x - 6, y: base.y + 3 }, { x: base.x - 2, y: 2 }, { x: base.x + 10 + b.swish * 3, y: 0.5 }];
    } else if (R.back) {
      const base = K.bp(R, 0, 11);
      pts = [base, { x: base.x + 2 + b.swish * 2, y: base.y - 2 }, { x: base.x - 6 + b.swish * 4, y: base.y - 12 }, { x: base.x - 2 + b.swish * 6, y: base.y - 20 - b.lift * 2 }];
    } else {
      const base = K.bp(R, -11 + R.yaw * 1, 10);
      const up = 13 + b.lift * 5;
      pts = [base, { x: base.x - 9, y: base.y + 2 }, { x: base.x - 15 + b.swish * 3, y: base.y - up * 0.55 }, { x: base.x - 10 + b.swish * 6, y: base.y - up }];
    }
    K.tube(ctx, pts, 5.2, { base: cc.fur, ink: INK, lw: 1.1, shade: K.rgba(cc.dark, 0.6), hi: K.rgba(cc.light, 0.7) });
    if (cc.stripe) {
      ctx.save(); ctx.setLineDash([1.7, 2.6]); ctx.lineDashOffset = -1.2; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
      ctx.strokeStyle = K.rgba(cc.stripe, 0.9); ctx.lineWidth = 4.6; ctx.stroke(); ctx.restore();
    }
    // tip
    const tp = pts[3]; ctx.fillStyle = cc.stripe ? cc.stripe : cc.dark; ctx.beginPath(); ctx.arc(tp.x, tp.y, 2.2, 0, TAU); ctx.fill();
  }

  /* ---------- whole cat ---------- */
  function render(ctx, R, o) {
    const cc = COATS[o.coat] || COATS.orange, of = OUTFITS[o.outfit] || OUTFITS.rain, t = o.t || 0;
    R.t = t;
    if (!R.swim && !o.noShadow) K.groundShadow(ctx, R.lying ? -2 : 1, 0.5, R.lying ? 26 : 21);
    const backFirst = R.back;
    if (!backFirst) tail(ctx, R, cc, t);
    const sitB = R.footMode === 'sit';
    if (!R.lying) { sleeve(ctx, R, 1, of, cc); }
    if (R.back) sleeve(ctx, R, 0, of, cc);
    if (R.lying) { boot(ctx, R, 1, of); boot(ctx, R, 0, of); }
    drawBody(ctx, R, cc, of, t);
    if (!R.lying) boot(ctx, R, 1, of);
    if (!R.lying && !R.back) boot(ctx, R, 0, of);
    if (backFirst) tail(ctx, R, cc, t);
    if (o.beforeHead) o.beforeHead(ctx, R);
    const e = drawHead(ctx, R, cc, of, t, o);
    if (o.beforeNear) o.beforeNear(ctx, R);
    if (!R.back) sleeve(ctx, R, 0, of, cc);
    if (R.lying) sleeve(ctx, R, 1, of, cc);
    if (o.after) o.after(ctx, R);
    if (!o.noFx) K.fx(ctx, e.fx, R.head.x, R.head.y - 2, 17, t, INK);
  }

  const skin = {
    id: 'a1', A, COATS, OUTFITS, INK, headW: 40, tall: 66, swimCY: A.bodyY + 2,
    draw(ctx, o) {
      const pose = o.pose || 'sit';
      const R = K.build(A, o);
      if (pose === 'swim') { R.gear = 'helmet'; }
      K.props(ctx, R, o, render);
    },
    bust(ctx, o) {
      const R = { A, yaw: o.yaw ?? 0.12, back: false, head: { x: 0, y: 4, rot: o.tilt || 0 }, expr: o.expr || 'neutral', body: { x: 0, y: 0, rot: 0 } };
      const cc = COATS[o.coat] || COATS.orange, of = OUTFITS[o.outfit] || OUTFITS.rain, t = o.t || 0;
      // a hint of collar under the chin
      ctx.save(); ctx.translate(0, 26); ctx.scale(1.05, 1);
      const C = of.coat;
      K.shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-15, -6); ctx.quadraticCurveTo(0, -11, 15, -6); ctx.lineTo(17, 6); ctx.lineTo(-17, 6); ctx.closePath(); }, { x: 0, y: 0, rx: 16, ry: 7 }, { base: C.base, light: C.light, dark: C.dark, ink: INK, lw: 1.1 });
      ctx.restore();
      const e = drawHead(ctx, R, cc, of, t, o);
      K.fx(ctx, e.fx, 0, 2, 17, t, INK);
    },
  };
  K.register('a1', skin);
})();
