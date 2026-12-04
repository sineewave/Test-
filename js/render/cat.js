'use strict';
// AquaWorld — 白猫团子（程序化绘制，阶段 5）
/* ============================================
   CAT  (the protagonist: a chubby white cat)
   Cat.draw(ctx, x, y, { pose, t, scale, facing, mood, light, grip, tension, phase })
     x,y     ground point under the cat (canvas coords)
     pose    'sit' | 'walk' | 'sleep' | 'yawn' | 'hop' | 'fish' | 'run' | 'swim'
             ('swim': x,y is the body centre; extra opts pitch, paddle, hurt, surface — phase 8 diving)
     t       seconds (drives blinks, tail, breathing; pass a steady clock)
     scale   1 ≈ 64 px tall sitting cat
     facing  1 = right, -1 = left
     mood    'neutral' | 'happy' | 'sad' | 'tense' | 'sleepy'
     light   0..1 scene light; < 1 tints the cat toward the night ambient (drawn via a buffer)
     grip    {x,y} canvas point the paws hold (pose 'fish': the rod handle)
     tension 0..1 ('fish': leans back, ears pinned, sweat when high)
   Local space: 1 unit = 1 px at scale 1, origin at the ground under the body, facing right.
   Soft volume: light from the upper left, lavender-grey shade, a warm-grey outline (ART_DIRECTION §1).
   ============================================ */
const Cat = (() => {
  const C = {
    fur0: '#ffffff', fur1: '#f5f3f8', fur2: '#e2deec', fur3: '#cbc5db',
    line: '#958eae', earIn: '#ffb3c2', earInD: '#f28fa6', nose: '#ff8fa3', mouth: '#7a6a86',
    blush: 'rgba(255,135,160,0.38)', iris0: '#7fd0f0', iris1: '#2f6fae', pupil: '#17203a',
    tongue: '#ff7f98', mouthIn: '#c2546f', shadow: 'rgba(10,20,40,0.22)',
  };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => u * u * (3 - 2 * u);

  /** Soft radial fur fill lit from the upper left. */
  function fur(ctx, cx, cy, r, dark) {
    const g = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.5, r * 0.05, cx, cy, r * 1.15);
    g.addColorStop(0, C.fur0); g.addColorStop(0.5, dark ? C.fur2 : C.fur1); g.addColorStop(1, dark ? C.fur3 : C.fur2);
    return g;
  }
  function blob(ctx, cx, cy, rx, ry, rot, fill, lw = 1.3) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
    ctx.fillStyle = fill; ctx.fill();
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = C.line; ctx.stroke(); }
  }
  /** Thick furry limb/tail: outline stroke then fur stroke. */
  function limb(ctx, pts, w, col) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = () => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 2) ctx.lineTo(pts[1][0], pts[1][1]);
      else if (pts.length === 3) ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
      else ctx.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
    };
    path(); ctx.strokeStyle = C.line; ctx.lineWidth = w + 2.6; ctx.stroke();
    path(); ctx.strokeStyle = col || C.fur1; ctx.lineWidth = w; ctx.stroke();
  }
  function paw(ctx, x, y, r = 3.6, col) {
    blob(ctx, x, y, r * 1.25, r, 0, col || fur(ctx, x, y, r * 1.3));
    ctx.strokeStyle = 'rgba(143,136,168,0.55)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - r * 0.35, y + r * 0.2); ctx.lineTo(x - r * 0.35, y + r * 0.85);
    ctx.moveTo(x + r * 0.35, y + r * 0.2); ctx.lineTo(x + r * 0.35, y + r * 0.85); ctx.stroke();
  }

  /* ---------- head ---------- */
  // Head centred at (hx,hy); o.look shifts the face toward the facing side; o.earL/earR rotate ears.
  function ear(ctx, bx, by, side, rot, droop) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rot + side * droop * 0.9);
    // outer
    ctx.beginPath();
    ctx.moveTo(-6.5, 3); ctx.quadraticCurveTo(-5.5, -7, side * 1.5 - 0.5, -11.5);
    ctx.quadraticCurveTo(side * 1.5 + 1.8, -12.4, 3, -9.5);
    ctx.quadraticCurveTo(6.5, -4, 7, 3); ctx.closePath();
    ctx.fillStyle = fur(ctx, 0, -4, 9); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    // inner
    ctx.beginPath();
    ctx.moveTo(-3.6, 1.5); ctx.quadraticCurveTo(-3, -5.5, side * 1.2 - 0.2, -8.4);
    ctx.quadraticCurveTo(3.4, -3.5, 3.8, 1.5); ctx.closePath();
    const g = ctx.createLinearGradient(0, -8, 0, 2); g.addColorStop(0, C.earInD); g.addColorStop(1, C.earIn);
    ctx.fillStyle = g; ctx.fill();
    ctx.restore();
  }
  function eye(ctx, x, y, o) {
    const open = o.open, big = o.big || 1;
    if (o.happy) { // ^ ^
      ctx.strokeStyle = C.pupil; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 3.2, y + 1); ctx.quadraticCurveTo(x, y - 3.6, x + 3.2, y + 1); ctx.stroke(); return;
    }
    if (o.squeeze) { // > <
      ctx.strokeStyle = C.pupil; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      const d = o.squeeze;
      ctx.beginPath(); ctx.moveTo(x - 3 * d, y - 2.2); ctx.lineTo(x + 2.4 * d, y); ctx.lineTo(x - 3 * d, y + 2.2); ctx.stroke(); return;
    }
    if (open < 0.15) { // closed: soft downward curve (sleep / blink)
      ctx.strokeStyle = C.pupil; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 3.4, y); ctx.quadraticCurveTo(x, y + 2.6, x + 3.4, y); ctx.stroke(); return;
    }
    const rx = 3.7 * big, ry = 4.6 * big * open;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.clip();
    const g = ctx.createLinearGradient(x, y - ry, x, y + ry);
    g.addColorStop(0, C.iris1); g.addColorStop(1, C.iris0);
    ctx.fillStyle = g; ctx.fillRect(x - rx - 1, y - ry - 1, rx * 2 + 2, ry * 2 + 2);
    const pr = o.small ? 0.5 : 1;
    ctx.fillStyle = C.pupil; ctx.beginPath(); ctx.ellipse(x + (o.px || 0), y + 0.3 * ry + (o.py || 0) - 0.3, 2.5 * big * pr, 3.4 * big * open * pr, 0, 0, TAU); ctx.fill();
    // upper lid shadow
    ctx.fillStyle = 'rgba(23,32,58,0.35)'; ctx.fillRect(x - rx - 1, y - ry - 1, rx * 2 + 2, ry * 0.55);
    // droopy lid (sad / sleepy)
    if (o.lid) { ctx.fillStyle = C.fur1; ctx.beginPath(); ctx.ellipse(x, y - ry * (1.25 - o.lid), rx * 1.6, ry * 0.9, o.lidTilt || 0, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = 1.1; ctx.strokeStyle = C.pupil;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); // lash line
    if (o.lid) { ctx.beginPath(); ctx.ellipse(x, y - ry * (1.25 - o.lid), rx * 1.6, ry * 0.9, o.lidTilt || 0, Math.PI * 0.25, Math.PI * 0.75); ctx.stroke(); }
    // gloss
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x - 1.2 * big + (o.px || 0) * 0.3, y - 1.6 * big * open, 1.5 * big, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(x + 1.3 * big, y + 1.6 * big * open, 0.7 * big, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
  function head(ctx, hx, hy, o) {
    const lx = o.look || 0, t = o.t || 0;
    ctx.save(); ctx.translate(hx, hy); if (o.tilt) ctx.rotate(o.tilt);
    // ears (behind the head)
    const droop = o.earDroop || 0;
    ear(ctx, -9 + lx * 0.3, -11.5, -1, -0.32 + (o.earL || 0), droop);
    ear(ctx, 11 + lx * 0.3, -11.5, 1, 0.32 + (o.earR || 0), droop);
    // cheek fluff tufts
    ctx.fillStyle = C.fur1; ctx.strokeStyle = C.line; ctx.lineWidth = 1.3;
    for (const s of [-1, 1]) {
      const cx = s < 0 ? -17.5 : 19.5;
      ctx.beginPath(); ctx.moveTo(cx - s * 3, -3); ctx.lineTo(cx + s * 3.2, 1.5); ctx.lineTo(cx - s * 1, 3.2); ctx.lineTo(cx + s * 2.2, 6.4); ctx.lineTo(cx - s * 5, 7.5); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    // head ball: a little wider than tall, cheeks bulge
    ctx.beginPath();
    ctx.moveTo(1, -16.2);
    ctx.bezierCurveTo(13.5, -16.4, 21, -9, 20.4, 0.5);
    ctx.bezierCurveTo(20, 9.5, 11, 14, 1, 14);
    ctx.bezierCurveTo(-9, 14, -18, 9.5, -18.4, 0.5);
    ctx.bezierCurveTo(-19, -9, -11.5, -16.2, 1, -16.2);
    ctx.closePath();
    ctx.fillStyle = fur(ctx, 1, -1, 19); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    // soft muzzle highlight
    const mg = ctx.createRadialGradient(2 + lx, 6, 0, 2 + lx, 6, 9); mg.addColorStop(0, 'rgba(255,255,255,0.9)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(2 + lx, 6, 9, 0, TAU); ctx.fill();
    // forehead tuft
    ctx.strokeStyle = 'rgba(143,136,168,0.5)'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-1 + lx * 0.5, -15.5); ctx.quadraticCurveTo(0 + lx * 0.5, -12.5, 1.5 + lx * 0.5, -13); ctx.moveTo(3 + lx * 0.5, -15.8); ctx.quadraticCurveTo(3.6 + lx * 0.5, -13.4, 5 + lx * 0.5, -13.6); ctx.stroke();
    // blush
    ctx.fillStyle = C.blush;
    ctx.beginPath(); ctx.ellipse(-9 + lx, 5.2, 3.8, 2.2, 0, 0, TAU); ctx.ellipse(13.5 + lx, 5.2, 3.8, 2.2, 0, 0, TAU); ctx.fill();
    // eyes
    const eo = o.eye || { open: 1 };
    eye(ctx, -5 + lx, 0.5, { ...eo, px: (eo.px || 0) + lx * 0.25 });
    eye(ctx, 9.5 + lx, 0.5, { ...eo, px: (eo.px || 0) + lx * 0.25, lidTilt: -(eo.lidTilt || 0) });
    // nose + mouth
    const nx = 2.3 + lx, ny = 5.6;
    ctx.fillStyle = C.nose; ctx.beginPath();
    ctx.moveTo(nx - 2, ny - 1); ctx.quadraticCurveTo(nx, ny - 1.8, nx + 2, ny - 1); ctx.quadraticCurveTo(nx + 0.6, ny + 1.4, nx, ny + 1.4); ctx.quadraticCurveTo(nx - 0.6, ny + 1.4, nx - 2, ny - 1); ctx.fill();
    ctx.strokeStyle = C.mouth; ctx.lineWidth = 1; ctx.lineCap = 'round';
    const m = o.mouth || 'w';
    if (m === 'open' || m === 'yawn') {
      const a = m === 'yawn' ? (o.mouthOpen ?? 1) : 0.55;
      const w = m === 'yawn' ? 3.4 : 3, h = 1.2 + 5.4 * a;
      ctx.beginPath(); ctx.ellipse(nx, ny + 2 + h / 2, w * (0.7 + 0.3 * a), h / 2, 0, 0, TAU);
      ctx.fillStyle = C.mouthIn; ctx.fill(); ctx.stroke();
      ctx.save(); ctx.clip(); ctx.fillStyle = C.tongue; ctx.beginPath(); ctx.ellipse(nx, ny + 2 + h, w * 0.8, h * 0.45, 0, 0, TAU); ctx.fill(); ctx.restore();
    } else if (m === 'frown') {
      ctx.beginPath(); ctx.moveTo(nx, ny + 1.4); ctx.lineTo(nx, ny + 2.6);
      ctx.moveTo(nx - 2.6, ny + 4.4); ctx.quadraticCurveTo(nx, ny + 2.4, nx + 2.6, ny + 4.4); ctx.stroke();
    } else if (m === 'o') {
      ctx.beginPath(); ctx.moveTo(nx, ny + 1.4); ctx.lineTo(nx, ny + 2.4); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(nx, ny + 3.9, 1.2, 1.4, 0, 0, TAU); ctx.fillStyle = C.mouthIn; ctx.fill(); ctx.stroke();
    } else { // ω
      ctx.beginPath(); ctx.moveTo(nx, ny + 1.4); ctx.lineTo(nx, ny + 2.4);
      ctx.moveTo(nx - 3.2, ny + 2.2); ctx.quadraticCurveTo(nx - 1.6, ny + 4.6, nx, ny + 2.4); ctx.quadraticCurveTo(nx + 1.6, ny + 4.6, nx + 3.2, ny + 2.2); ctx.stroke();
    }
    // whiskers
    ctx.strokeStyle = 'rgba(143,136,168,0.75)'; ctx.lineWidth = 0.75;
    const wy = 5.5, wig = Math.sin(t * 3.1) * 0.4;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const dy = (i - 1) * 2.4;
      ctx.moveTo(-12 + lx, wy + dy * 0.6); ctx.quadraticCurveTo(-19 + lx, wy + dy - 0.6 + wig, -25 + lx, wy + dy * 1.6 + wig);
      ctx.moveTo(16.5 + lx, wy + dy * 0.6); ctx.quadraticCurveTo(23.5 + lx, wy + dy - 0.6 - wig, 29.5 + lx, wy + dy * 1.6 - wig);
    }
    ctx.stroke();
    // sweat drop
    if (o.sweat) {
      const sy = -9 + (t * 8 % 6);
      ctx.fillStyle = 'rgba(150,215,255,0.9)'; ctx.strokeStyle = 'rgba(70,130,190,0.8)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(22, sy - 4); ctx.quadraticCurveTo(25, sy + 1, 22, sy + 2.4); ctx.quadraticCurveTo(19, sy + 1, 22, sy - 4); ctx.fill(); ctx.stroke();
    }
    if (o.tear) {
      ctx.fillStyle = 'rgba(150,215,255,0.9)';
      ctx.beginPath(); ctx.ellipse(-5.5 + lx, 6 + (t * 6 % 5), 1, 1.5, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- shared bits ---------- */
  function shadow(ctx, rx = 22, y = 0) {
    const g = ctx.createRadialGradient(0, y, 0, 0, y, rx);
    g.addColorStop(0, C.shadow); g.addColorStop(1, 'rgba(10,20,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, y, rx, rx * 0.24, 0, 0, TAU); ctx.fill();
  }
  function tail(ctx, bx, by, t, swish, mode) {
    const s = Math.sin(t * 1.7) * swish, s2 = Math.sin(t * 1.7 - 0.9) * swish;
    let pts;
    if (mode === 'flat') pts = [[bx, by], [bx - 12, by + 4], [bx - 22, by + 4], [bx - 30 + s2 * 2, by + 2]];
    else if (mode === 'up') pts = [[bx, by], [bx - 10, by - 6], [bx - 8 + s * 4, by - 24], [bx - 2 + s2 * 6, by - 30]];
    else pts = [[bx, by], [bx - 15, by + 2], [bx - 21 + s * 3, by - 10], [bx - 14 + s2 * 7, by - 20]]; // curl up by the side
    limb(ctx, pts, 5.8, C.fur2);
    // lighter top stroke for volume
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1] - 1.5);
    ctx.bezierCurveTo(pts[1][0], pts[1][1] - 1.5, pts[2][0] - 1.5, pts[2][1], pts[3][0] - 1, pts[3][1]); ctx.stroke();
  }
  function blinkOpen(t, seed = 0) {
    const p = (t + seed) % 4.2;           // a blink every ~4 s…
    const d = (t * 0.37 + seed) % 11;     // …and an occasional double blink
    const b = p < 0.14 ? Math.abs(p - 0.07) / 0.07 : 1;
    const b2 = d > 7.2 && d < 7.34 ? Math.abs(d - 7.27) / 0.07 : 1;
    return Math.min(b, b2);
  }
  function earTwitch(t, seed = 0) {
    const p = (t + seed) % 6.5;
    return p < 0.25 ? Math.sin(p / 0.25 * Math.PI) * 0.35 : 0;
  }
  function faceFor(mood, t, extra = {}) {
    const o = { open: blinkOpen(t) };
    if (mood === 'happy') return { eye: { open: 1, happy: true }, mouth: 'open', earDroop: 0 };
    if (mood === 'sad') return { eye: { open: 0.85, lid: 0.55, lidTilt: 0.35, py: 0.6 }, mouth: 'frown', earDroop: 0.55, tear: extra.tear };
    if (mood === 'tense') return { eye: { open: 1, big: 1.1, small: true }, mouth: 'o', earDroop: -0.1, sweat: extra.sweat };
    if (mood === 'sleepy') return { eye: { open: Math.min(0.75, o.open), lid: 0.65 }, mouth: 'w', earDroop: 0.25 };
    return { eye: o, mouth: 'w', earDroop: 0 };
  }

  /* ---------- poses ---------- */
  function sitBody(ctx, t, o, lean = 0) {
    const br = Math.sin(t * 2.1) * 0.5;
    // tail behind
    tail(ctx, -13, -6, t, o.mood === 'sad' ? 0.2 : 1, o.mood === 'sad' ? 'flat' : 'curl');
    ctx.save(); ctx.rotate(lean);
    // haunch
    blob(ctx, -9, -10, 14.5, 10.5, -0.2, fur(ctx, -8, -12, 14, true));
    // body
    ctx.beginPath();
    ctx.moveTo(2, -33 - br);
    ctx.bezierCurveTo(15, -33 - br, 21.5, -19, 20, -7);
    ctx.bezierCurveTo(19, -1.5, 13, 0, 3, 0);
    ctx.bezierCurveTo(-9, 0, -17.5, -2.5, -17, -13);
    ctx.bezierCurveTo(-16.5, -25, -10, -33 - br, 2, -33 - br);
    ctx.closePath();
    ctx.fillStyle = fur(ctx, 2, -18, 20); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    // chest fluff
    const cg = ctx.createRadialGradient(7, -20, 0, 7, -20, 10); cg.addColorStop(0, 'rgba(255,255,255,0.95)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(7, -20, 10, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(143,136,168,0.45)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(4, -27); ctx.lineTo(6, -24.5); ctx.lineTo(8, -27); ctx.moveTo(6.5, -22); ctx.lineTo(8.5, -19.5); ctx.lineTo(10.5, -22); ctx.stroke();
    ctx.restore();
    return br;
  }
  function frontLegs(ctx, o) {
    // two front legs straight down; the far one a touch darker
    limb(ctx, [[13, -11], [14, -2]], 7, C.fur2);
    paw(ctx, 14.8, -1.8, 3.5, C.fur2);
    limb(ctx, [[6.5, -11], [6.8, -2]], 7.4, C.fur1);
    paw(ctx, 7.6, -1.6, 3.7);
  }

  function poseSit(ctx, o) {
    const t = o.t, mood = o.mood || 'neutral';
    shadow(ctx, 23);
    const br = sitBody(ctx, t, o);
    frontLegs(ctx, o);
    const f = faceFor(mood, t, { tear: mood === 'sad' });
    head(ctx, 2, -39 - br * 0.6, { t, look: 2, ...f, earL: earTwitch(t, 1.3) * -1, earR: earTwitch(t, 4.1), tilt: Math.sin(t * 0.6) * 0.03 + (mood === 'sad' ? 0.08 : 0) });
  }

  function poseYawn(ctx, o) {
    const t = o.t, P = 4.6, u = (t % P) / P;
    shadow(ctx, 23);
    const br = sitBody(ctx, t, { mood: 'sleepy' });
    frontLegs(ctx, o);
    const yu = u < 0.42 ? u / 0.42 : 0, open = yu > 0 ? Math.sin(yu * Math.PI) : 0;
    const f = yu > 0.08 && yu < 0.92
      ? { eye: { squeeze: 1 }, mouth: 'yawn', mouthOpen: open, earDroop: 0.35 * open }
      : faceFor('sleepy', t);
    head(ctx, 2, -39 - br * 0.6 + open * 0.5, { t, look: 1.5, ...f, tilt: -0.2 * open });
  }

  function poseHop(ctx, o) {
    const t = o.t, P = 0.62, u = (t % P) / P;
    const air = u < 0.72 ? Math.sin(u / 0.72 * Math.PI) : 0;
    const land = u >= 0.72 ? Math.sin((u - 0.72) / 0.28 * Math.PI) : 0;
    const h = air * 15;
    shadow(ctx, 23 - air * 6);
    ctx.save(); ctx.translate(0, -h); ctx.scale(1 + land * 0.1 - air * 0.04, 1 - land * 0.1 + air * 0.06);
    const br = sitBody(ctx, t, { mood: 'happy' });
    // paws up in the air
    limb(ctx, [[12, -22], [17, -27 - air * 4]], 6, C.fur2); paw(ctx, 17.5, -28 - air * 4, 3.3, C.fur2);
    limb(ctx, [[5, -22], [9, -29 - air * 4]], 6.4, C.fur1); paw(ctx, 9.5, -30 - air * 4, 3.5);
    head(ctx, 2, -39 - br * 0.6, { t, look: 2, ...faceFor('happy', t), tilt: Math.sin(t * 9) * 0.06 });
    ctx.restore();
    // little hearts
    for (let i = 0; i < 3; i++) {
      const q = ((t * 0.9 + i / 3) % 1);
      const hx = -14 + i * 16 + Math.sin(q * 6 + i) * 3, hy = -62 - q * 22;
      ctx.globalAlpha = (1 - q) * 0.95; heart(ctx, hx, hy, 3.2 + i * 0.4); ctx.globalAlpha = 1;
    }
  }
  function heart(ctx, x, y, s) {
    ctx.fillStyle = '#ff8fab'; ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.5);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); ctx.fill();
  }

  function poseWalk(ctx, o, fast) {
    const t = o.t, ph = (o.phase ?? t * (fast ? 13 : 8.5));
    const bob = Math.abs(Math.sin(ph)) * (fast ? 2.2 : 1.4);
    shadow(ctx, 25);
    ctx.save(); ctx.translate(0, -bob);
    const leg = (x, p, far) => {
      const sw = Math.sin(p) * (fast ? 6 : 4.2), lift = Math.max(0, Math.cos(p)) * (fast ? 3.2 : 2.2);
      limb(ctx, [[x, -12], [x + sw * 0.5, -6 - lift * 0.6], [x + sw, -1.5 - lift]], far ? 5.6 : 6.2, far ? C.fur3 : C.fur1);
      paw(ctx, x + sw + 1, -1.4 - lift + bob * 0, 3.1, far ? C.fur2 : undefined);
    };
    // far legs
    leg(-9, ph + Math.PI, true); leg(13, ph, true);
    // tail up, swishing
    tail(ctx, -17, -19, t * 1.6, 1, 'up');
    // body
    ctx.beginPath();
    ctx.moveTo(-18, -17);
    ctx.bezierCurveTo(-19, -27, -8, -30, 3, -29.5);
    ctx.bezierCurveTo(14, -29.5, 21, -25, 20.5, -16);
    ctx.bezierCurveTo(20, -8.5, 12, -7.5, 1, -7.5);
    ctx.bezierCurveTo(-10, -7.5, -17.5, -9, -18, -17);
    ctx.closePath();
    ctx.fillStyle = fur(ctx, 0, -19, 21); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    // belly shade
    ctx.fillStyle = 'rgba(203,197,219,0.35)'; ctx.beginPath(); ctx.ellipse(0, -10.5, 15, 3.2, 0, 0, TAU); ctx.fill();
    // near legs
    leg(-5, ph, false); leg(16.5, ph + Math.PI, false);
    head(ctx, 20, -34 + Math.sin(ph * 2) * 0.5, { t, look: 4, ...faceFor(o.mood || 'neutral', t), tilt: 0.05 });
    ctx.restore();
  }

  function poseSleep(ctx, o) {
    const t = o.t, br = Math.sin(t * 1.4);
    shadow(ctx, 30, 0);
    // the loaf: one round mound
    ctx.save(); ctx.scale(1, 1 + br * 0.03); ctx.translate(0, -br * 0.3);
    ctx.beginPath();
    ctx.moveTo(-26, -1);
    ctx.bezierCurveTo(-30, -16, -16, -27, 0, -26);
    ctx.bezierCurveTo(16, -25.5, 26, -16, 25, -1);
    ctx.quadraticCurveTo(0, 2, -26, -1);
    ctx.closePath();
    ctx.fillStyle = fur(ctx, -4, -14, 26); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    // back curve fur line
    ctx.strokeStyle = 'rgba(143,136,168,0.4)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-16, -18); ctx.quadraticCurveTo(-10, -22, -4, -21); ctx.stroke();
    // tail wrapped in front
    limb(ctx, [[-24, -3], [-14, 3], [6, 2], [18, -2]], 6.8, C.fur1);
    ctx.restore();
    // paws under the chin + head resting on them
    paw(ctx, 15, -4, 3.4); paw(ctx, 22, -4.5, 3.2, C.fur2);
    head(ctx, 13, -15.5 + br * 0.4, { t, look: 1, eye: { open: 0 }, mouth: 'w', earDroop: 0.3, tilt: 0.18, earL: -0.05 });
    // zzz
    ctx.fillStyle = '#c9c2ff'; ctx.strokeStyle = 'rgba(40,30,90,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const q = ((t * 0.32 + i / 3) % 1);
      const zx = 22 + q * 16 + Math.sin(q * 5 + i) * 3, zy = -30 - q * 26, sz = 6 + q * 6;
      ctx.globalAlpha = Math.sin(q * Math.PI) * 0.95;
      ctx.font = `800 ${sz}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText('z', zx, zy); ctx.fillText('z', zx, zy);
    }
    ctx.globalAlpha = 1;
  }

  function poseFish(ctx, o) {
    const t = o.t, T = clamp(o.tension || 0, 0, 1), mood = o.mood || 'neutral';
    const lean = -T * 0.14 - (mood === 'tense' ? 0.03 : 0);
    shadow(ctx, 23);
    const br = sitBody(ctx, t, o, lean);
    // grip point in local units (default: in front of the chest)
    const g = o._gripLocal || { x: 18, y: -20 };
    const sh1 = rot(9, -24, lean), sh2 = rot(4, -25, lean);
    // far arm, then near arm, reaching to the rod
    limb(ctx, [sh1, [lerp(sh1[0], g.x + 2, 0.5), lerp(sh1[1], g.y - 3, 0.5) + 2], [g.x + 2.5, g.y - 2.5]], 5.8, C.fur2);
    paw(ctx, g.x + 3, g.y - 2.5, 3.1, C.fur2);
    // back paws peeking out
    paw(ctx, 8, -1.8, 3.4, C.fur2);
    paw(ctx, 14.5, -1.8, 3.4);
    const f = faceFor(mood, t, { sweat: T > 0.72, tear: mood === 'sad' });
    const hb = rot(2, -39 - br * 0.6, lean);
    head(ctx, hb[0], hb[1], { t, look: 3, ...f, tilt: lean * 0.6 + (mood === 'sad' ? 0.1 : 0) + (mood === 'tense' ? Math.sin(t * 22) * 0.012 : 0), earL: mood === 'tense' ? 0.12 : earTwitch(t, 1.1) * -1, earR: mood === 'tense' ? -0.12 : earTwitch(t, 3.3) });
    limb(ctx, [sh2, [lerp(sh2[0], g.x, 0.5), lerp(sh2[1], g.y, 0.5) + 3], [g.x, g.y]], 6.4, C.fur1);
    paw(ctx, g.x + 0.5, g.y, 3.4);
  }
  function rot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }

  /* ---------- swim (phase 8: diving) ----------
     Horizontal doggy-paddle with a little diving mask, a yellow air tank on the back and a
     regulator hose. Drawn around the body centre (draw() shifts y so callers pass the centre).
     o.pitch  radians (+ = nose down), o.paddle 0..1 stroke strength, o.hurt 0..1 (squeezed eyes),
     o.surface true = head above water (calmer kick), o.mood as usual. */
  const SWIM_LIFT = 40; // local units the swim drawing is raised by (keeps it inside the tint buffer box)
  const TANK = { a: '#ffd76a', b: '#f0a43a', c: '#b8741f', strap: '#2f6f86', strapD: '#1f4f63', rim: '#2b4256', glass: 'rgba(190,236,255,0.32)', hose: '#3b5568' };
  function poseSwim(ctx, o) {
    const t = o.t, pd = clamp(o.paddle ?? 0.5, 0, 1), mood = o.mood || 'neutral';
    const kf = 5 + pd * 7, ph = (o.phase ?? t * kf);               // stroke frequency follows speed
    const amp = 0.35 + pd * 0.65;
    ctx.save(); ctx.translate(0, -SWIM_LIFT); ctx.rotate(clamp(o.pitch || 0, -0.9, 0.9));
    const bob = Math.sin(ph * 0.5) * 1.2;
    ctx.translate(0, bob);
    // far back leg + far front leg (behind the body, darker)
    const kick = s => Math.sin(ph + s) * 7 * amp;
    limb(ctx, [[-16, 5], [-26, 7 + kick(Math.PI) * 0.4], [-33, 6 + kick(Math.PI)]], 5.4, C.fur3);
    paw(ctx, -34.5, 6 + kick(Math.PI), 3, C.fur2);
    const paddleF = s => [Math.cos(ph + s) * 6 * amp, Math.sin(ph + s) * 5 * amp];
    const pf2 = paddleF(Math.PI);
    limb(ctx, [[12, 6], [19 + pf2[0] * 0.5, 11], [24 + pf2[0], 13 + pf2[1]]], 5.4, C.fur3);
    paw(ctx, 25 + pf2[0], 13.5 + pf2[1], 3, C.fur2);
    // tail trailing, undulating
    const w1 = Math.sin(ph * 0.7) * 4 * (0.5 + amp), w2 = Math.sin(ph * 0.7 - 1.2) * 6 * (0.5 + amp);
    const tp = [[-21, -3], [-33, -4 + w1 * 0.5], [-41, -9 + w1], [-47, -17 + w2]];
    limb(ctx, tp, 6.2, C.fur2);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(tp[0][0], tp[0][1] - 1.5);
    ctx.bezierCurveTo(tp[1][0], tp[1][1] - 1.5, tp[2][0], tp[2][1] - 1.5, tp[3][0], tp[3][1] - 1); ctx.stroke();
    // body: a soft horizontal loaf
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.bezierCurveTo(-25, -12, -12, -15.5, 2, -15);
    ctx.bezierCurveTo(14, -14.5, 22, -9, 21.5, 0);
    ctx.bezierCurveTo(21, 9, 12, 13, 0, 13);
    ctx.bezierCurveTo(-13, 13, -23, 10, -24, 0);
    ctx.closePath();
    ctx.fillStyle = fur(ctx, -2, -4, 22); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = 'rgba(203,197,219,0.4)'; ctx.beginPath(); ctx.ellipse(-1, 9, 16, 3.2, 0, 0, TAU); ctx.fill();
    // harness strap around the chest
    ctx.save(); ctx.beginPath(); ctx.moveTo(-24, 0); ctx.bezierCurveTo(-25, -12, -12, -15.5, 2, -15); ctx.bezierCurveTo(14, -14.5, 22, -9, 21.5, 0);
    ctx.bezierCurveTo(21, 9, 12, 13, 0, 13); ctx.bezierCurveTo(-13, 13, -23, 10, -24, 0); ctx.closePath(); ctx.clip();
    ctx.fillStyle = TANK.strap; ctx.beginPath(); ctx.moveTo(2, -16); ctx.lineTo(7, -16); ctx.lineTo(4, 14); ctx.lineTo(-1, 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(2.5, -14, 1.4, 26);
    ctx.restore();
    // air tank strapped on the back
    ctx.save(); ctx.translate(-5, -17.5); ctx.rotate(-0.06);
    const tg = ctx.createLinearGradient(0, -6, 0, 6); tg.addColorStop(0, TANK.a); tg.addColorStop(0.55, TANK.b); tg.addColorStop(1, TANK.c);
    ctx.beginPath(); ctx.moveTo(-15, -5.6); ctx.lineTo(10, -5.6); ctx.quadraticCurveTo(15, -5.6, 15, 0); ctx.quadraticCurveTo(15, 5.6, 10, 5.6); ctx.lineTo(-15, 5.6);
    ctx.quadraticCurveTo(-19, 5.6, -19, 0); ctx.quadraticCurveTo(-19, -5.6, -15, -5.6); ctx.closePath();
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#8a5a26'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-3, -3, 10, 1.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TANK.strapD; ctx.fillRect(-9, -6.4, 3, 12.8); ctx.fillRect(4, -6.4, 3, 12.8);
    // valve
    ctx.fillStyle = '#7f8d99'; ctx.strokeStyle = '#46525e'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(14.5, -2.6, 4, 5.2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(19.5, -3.5, 2.2, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    // near back leg (kicking)
    limb(ctx, [[-14, 7], [-24, 10 + kick(0) * 0.4], [-32, 10 + kick(0)]], 6, C.fur1);
    paw(ctx, -33.5, 10 + kick(0), 3.3);
    // head + mask
    const hx = 27, hy = -7;
    const hurt = o.hurt || 0;
    let f = faceFor(mood, t, { sweat: mood === 'tense' });
    if (hurt > 0.2) f = { eye: { squeeze: 1 }, mouth: 'o', earDroop: 0.3 };
    else if (mood === 'happy') f = { eye: { open: 1, happy: true }, mouth: 'w', earDroop: 0 };
    head(ctx, hx, hy, { t, look: 3, ...f, mouth: o.surface ? f.mouth : 'o', tilt: 0.06 + Math.sin(ph * 0.5) * 0.03, earL: earTwitch(t, 1.7) * -1, earR: earTwitch(t, 2.9) });
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(0.06 + Math.sin(ph * 0.5) * 0.03);
    // mask strap round the back of the head
    ctx.strokeStyle = TANK.strapD; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-11, -2.5); ctx.quadraticCurveTo(-16, -5, -18.5, -1.5); ctx.stroke();
    // mask: one rounded window over both eyes
    const mx0 = -12, mx1 = 19.5, my0 = -6.2, my1 = 6.6, mr = 5.2;
    const rr = () => { ctx.beginPath(); ctx.moveTo(mx0 + mr, my0); ctx.lineTo(mx1 - mr, my0); ctx.quadraticCurveTo(mx1, my0, mx1, my0 + mr);
      ctx.lineTo(mx1, my1 - mr); ctx.quadraticCurveTo(mx1, my1, mx1 - mr, my1); ctx.lineTo(6.6, my1); ctx.quadraticCurveTo(4.6, my1 - 2.2, 2.6, my1);
      ctx.lineTo(mx0 + mr, my1); ctx.quadraticCurveTo(mx0, my1, mx0, my1 - mr); ctx.lineTo(mx0, my0 + mr); ctx.quadraticCurveTo(mx0, my0, mx0 + mr, my0); ctx.closePath(); };
    rr(); ctx.fillStyle = TANK.glass; ctx.fill();
    ctx.lineWidth = 2.6; ctx.strokeStyle = TANK.rim; ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(120,200,230,0.8)'; ctx.stroke();
    ctx.save(); rr(); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.moveTo(mx0 + 3, my0 + 1); ctx.lineTo(mx0 + 8, my0 + 1); ctx.lineTo(mx0 + 1, my1 - 2); ctx.lineTo(mx0 - 1, my1 - 4); ctx.fill();
    ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(mx0 + 11, my0 + 1); ctx.lineTo(mx0 + 13, my0 + 1); ctx.lineTo(mx0 + 7, my1 - 1); ctx.lineTo(mx0 + 5, my1 - 1); ctx.fill();
    ctx.restore();
    // regulator in the mouth + hose back to the tank valve
    if (!o.surface) {
      ctx.strokeStyle = TANK.hose; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(1, 11); ctx.bezierCurveTo(-6, 18, -18, 12, -21, 0); ctx.stroke();
      ctx.fillStyle = '#3f4f5e'; ctx.strokeStyle = '#26323e'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(3.4, 10.6, 3.4, 2.4, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(4.4, 10.4, 1, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // near front paw paddling in front of the chest
    const pf = paddleF(0);
    limb(ctx, [[14, 7], [21 + pf[0] * 0.5, 12], [27 + pf[0], 14 + pf[1]]], 6, C.fur1);
    paw(ctx, 28 + pf[0], 14.5 + pf[1], 3.3);
    ctx.restore();
  }

  const POSES = { sit: poseSit, idle: poseSit, yawn: poseYawn, hop: poseHop, walk: (c, o) => poseWalk(c, o, false), run: (c, o) => poseWalk(c, o, true), sleep: poseSleep, fish: poseFish, swim: poseSwim };

  /* ---------- public ---------- */
  let buf = null;
  const BOX = { w: 150, h: 118, ox: 72, oy: 104 }; // local units covered by the tint buffer

  function draw(ctx, x, y, opts = {}) {
    const o = { pose: 'sit', t: 0, scale: 1, facing: 1, mood: 'neutral', light: 1, ...opts };
    const s = o.scale, fc = o.facing < 0 ? -1 : 1;
    if (o.pose === 'swim') y += SWIM_LIFT * s; // swim: callers pass the body centre
    if (o.grip) o._gripLocal = { x: (o.grip.x - x) / s * fc, y: (o.grip.y - y) / s };
    const fn = POSES[o.pose] || poseSit;
    const light = clamp(o.light, 0, 1);
    if (light >= 0.985 && !o.tint) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s * fc, s); fn(ctx, o); ctx.restore();
      return;
    }
    // night / dim scenes: draw into a buffer and tint it toward the ambient light
    const m = ctx.getTransform(), k = Math.max(1, Math.min(4, Math.hypot(m.a, m.b))) * s;
    const pw = Math.ceil(BOX.w * k), ph = Math.ceil(BOX.h * k);
    if (!buf) buf = document.createElement('canvas');
    if (buf.width !== pw || buf.height !== ph) { buf.width = pw; buf.height = ph; }
    const b = buf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, pw, ph);
    b.setTransform(k * fc, 0, 0, k, (fc > 0 ? BOX.ox : BOX.w - BOX.ox) * k, BOX.oy * k);
    fn(b, o);
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-atop';
    b.fillStyle = o.tint || `rgba(24,34,78,${((1 - light) * 0.5).toFixed(3)})`;
    b.fillRect(0, 0, pw, ph);
    b.globalCompositeOperation = 'source-over';
    ctx.drawImage(buf, 0, 0, pw, ph, x - (fc > 0 ? BOX.ox : BOX.w - BOX.ox) * s, y - BOX.oy * s, BOX.w * s, BOX.h * s);
  }

  /** Head-and-shoulders portrait centred at (cx,cy), `size` ≈ the head's width. */
  function portrait(ctx, cx, cy, size, opts = {}) {
    const s = size / 40;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, size * 0.62, 0, TAU); ctx.clip();
    draw(ctx, cx - 2 * s, cy + 36 * s, { pose: 'sit', scale: s, ...opts });
    ctx.restore();
  }

  /** Paw position (canvas coords) a 'fish' pose would use by default — for callers placing a rod. */
  function defaultGrip(x, y, scale = 1, facing = 1) { return { x: x + 18 * scale * facing, y: y - 20 * scale }; }

  return { draw, portrait, defaultGrip, POSES: Object.keys(POSES), COLORS: C };
})();
