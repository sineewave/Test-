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
  const HOOKS = {}; let CUR = null; // V4-D: outfit layers (js/wardrobe.js fills HOOKS; CUR = the opts of the cat being drawn)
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
    // puffed cheeks (holding breath): two round bulges that poke out past the head outline
    if (o.puff > 0.02) {
      const pf = o.puff;
      blob(ctx, -15 + lx * 0.2, 8, 4.5 + 4 * pf, 4 + 3.2 * pf, 0.2, fur(ctx, -15, 6, 8));
      blob(ctx, 18.5 + lx * 0.2, 8, 4.5 + 4 * pf, 4 + 3.2 * pf, -0.2, fur(ctx, 18, 6, 8));
    }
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
    const bk = 1 + (o.puff || 0) * 0.5;
    ctx.beginPath(); ctx.ellipse(-9 + lx, 5.2, 3.8 * bk, 2.2 * bk, 0, 0, TAU); ctx.ellipse(13.5 + lx, 5.2, 3.8 * bk, 2.2 * bk, 0, 0, TAU); ctx.fill();
    // eyes (o.eyeB: a different far eye, e.g. a wink)
    const eo = o.eye || { open: 1 }, eb = o.eyeB || eo;
    eye(ctx, -5 + lx, 0.5, { ...eb, px: (eb.px || 0) + lx * 0.25 });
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
    const wy = 5.5, wf = o.wflow || 0, wig = Math.sin(t * (3.1 + wf * 9)) * (0.4 + wf * 0.9);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const dy = (i - 1) * 2.4;
      // o.wflow: water flowing past sweeps both bunches back (toward -x) and flutters them
      ctx.moveTo(-12 + lx, wy + dy * 0.6); ctx.quadraticCurveTo(-19 + lx - wf * 2, wy + dy - 0.6 + wig - wf * 1.5, -25 + lx - wf * 3, wy + dy * (1.6 - wf * 0.6) + wig - wf * 2.5);
      ctx.moveTo(16.5 + lx, wy + dy * 0.6); ctx.quadraticCurveTo(23.5 + lx - wf * 5, wy + dy - 0.6 - wig + wf * 3, 29.5 + lx - wf * 10, wy + dy * (1.6 - wf * 0.5) - wig + wf * 5);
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
    if (CUR && CUR.outfit && HOOKS.head && CUR.pose !== 'swim') HOOKS.head(ctx, CUR.outfit, o, CUR); // V4-D: hat / accessory in head space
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
    if (CUR && CUR.outfit && CUR.outfit.body && HOOKS.body) { HOOKS.body(ctx, 'sit', CUR.outfit, br, t); ctx.restore(); return br; } // V4-D: clothes (clipped to the body path)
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
    if (CUR && CUR.outfit && CUR.outfit.body && HOOKS.body) HOOKS.body(ctx, 'walk', CUR.outfit, 0, t); // V4-D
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
    if (CUR && CUR.outfit && CUR.outfit.body && HOOKS.body) HOOKS.body(ctx, 'sleep', CUR.outfit, br, t); // V4-D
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

  /* ---------- swim (phase 8 diving; v3: 小雪 comes alive underwater) ----------
     Drawn around the body centre (draw() shifts y so callers pass the centre). Local units, facing right.
     o.phase    swim-cycle phase (radians). Callers advance it with speed so the stroke rate follows the gait.
     o.paddle   0..1 speed (idle float → cruise);  o.dash 0..1 streamlined sprint (paws tucked, tail whip)
     o.pitch    radians (+ = nose down);  o.bank -1..1 turning lean + squash;  o.tailLag radians the tail trails by
     o.turn     -1..1 x-scale while turning around (draw() squashes the drawing; |1| = side view)
     o.flow     0..1.4 water flowing past: ears fold back, whiskers sweep, fur tufts drift
     o.expr     'happy' | 'pet' | 'curious' | 'startled' | 'puff' | 'proud' | 'sleepy' | null (→ o.mood)
     o.look     -2..6 head turn (3 = straight ahead);  o.lookY -1..1 eyes + chin up (-) / down (+)
     o.act      'reach' | 'grab' | 'feed' | 'hug' | 'pose' | 'ride' | 'startle' | 'hide';  o.actK 0..1 progress
                (in/out are eased; pass 0.5 to hold a pose). o.item 'chest'|'clam'|'tin' (hug),
                o.poseKind 'peace'|'thumb' (pose), o.reachY (reach/grab: paw offset down)
     o.fluff    0..1 startled fur puff;  o.bubble '?'|'!'|'heart'|'★'|null overrides the thought bubble
     o.gear     outfit look (SWIM_GEAR_DEFAULT; js/dive_pals.js DIVE_OUTFITS)
     o.lite     skip the small flourishes (画质 低);  o.hurt 0..1;  o.surface head above water;  o.mood as usual. */
  const SWIM_LIFT = 40; // local units the swim drawing is raised by (keeps it inside the tint buffer box)
  const TANK = { a: '#ffd76a', b: '#f0a43a', c: '#b8741f', strap: '#2f6f86', strapD: '#1f4f63', rim: '#2b4256', glass: 'rgba(190,236,255,0.32)', hose: '#3b5568' };
  /** Default look: round swim goggles + a snorkel (the 'snorkel' outfit). */
  const SWIM_GEAR_DEFAULT = { eyes: 'goggles', rim: '#ff8fae', rimD: '#b9557a', lens: 'rgba(205,242,255,0.26)', strap: '#3d86a8', snorkel: { tube: '#ffb44d', tubeD: '#b8701c', tip: '#ff6f6f' } };
  const mix2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  function bodyPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.bezierCurveTo(-25, -12, -12, -15.5, 2, -15);
    ctx.bezierCurveTo(14, -14.5, 22, -9, 21.5, 0);
    ctx.bezierCurveTo(21, 9, 12, 13, 0, 13);
    ctx.bezierCurveTo(-13, 13, -23, 10, -24, 0);
    ctx.closePath();
  }
  /** Pink toe beans on a paw (a kicking sole / an open paw reaching out). */
  function beans(ctx, x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.fillStyle = C.earIn;
    ctx.beginPath(); ctx.ellipse(0, r * 0.28, r * 0.5, r * 0.38, 0, 0, TAU); ctx.fill();
    for (const [bx, by] of [[-r * 0.58, -r * 0.3], [0, -r * 0.55], [r * 0.58, -r * 0.3]]) { ctx.beginPath(); ctx.arc(bx, by, r * 0.21, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  /** A paw making a peace sign (two raised toes) or a thumbs-up (one). */
  function signPaw(ctx, x, y, kind, t) {
    const toes = kind === 'thumb' ? [[-0.1, 9]] : [[-0.42, 10], [0.3, 10.4]];
    const wig = Math.sin(t * 9) * 0.06;
    for (const [a, L] of toes) {
      ctx.save(); ctx.translate(x, y - 1.5); ctx.rotate(a + wig);
      blob(ctx, 0, -L * 0.55, 2.3, L * 0.55, 0, C.fur1, 1.2);
      ctx.fillStyle = C.earIn; ctx.beginPath(); ctx.arc(0, -L + 2, 1.2, 0, TAU); ctx.fill();
      ctx.restore();
    }
    blob(ctx, x, y, 4.2, 3.6, 0, fur(ctx, x, y, 4.6));
    ctx.strokeStyle = 'rgba(143,136,168,0.55)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - 2.4, y + 1.2); ctx.quadraticCurveTo(x, y + 2.4, x + 2.4, y + 1.2); ctx.stroke();
  }
  /** Treasure hugged to the chest. */
  function hugItem(ctx, kind, x, y, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.15 + Math.sin(t * 5) * 0.05);
    const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 13); gl.addColorStop(0, 'rgba(255,236,170,0.7)'); gl.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
    ctx.lineWidth = 1.1;
    if (kind === 'clam') {
      ctx.fillStyle = '#e6c4d4'; ctx.strokeStyle = '#7a5468';
      ctx.beginPath(); ctx.moveTo(-7, 2); ctx.quadraticCurveTo(-7, -7, 0, -7.5); ctx.quadraticCurveTo(7, -7, 7, 2); ctx.quadraticCurveTo(0, 4.5, -7, 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(122,84,104,0.5)'; ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(0, 2.5); ctx.lineTo(i * 2.8, -6 + Math.abs(i)); } ctx.stroke();
      ctx.fillStyle = '#fbf4ff'; ctx.beginPath(); ctx.arc(0, 3.2, 2.2, 0, TAU); ctx.fill();
    } else {
      const tin = kind === 'tin';
      ctx.fillStyle = tin ? '#8fa8b6' : '#9a6a3c'; ctx.strokeStyle = tin ? '#3f5560' : '#4a2c18';
      ctx.beginPath(); ctx.rect(-7, -3, 14, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -3); ctx.quadraticCurveTo(0, -9, 7, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = tin ? '#d8c89a' : '#e8b850'; ctx.fillRect(-4.5, -5.5, 2, 10.5); ctx.fillRect(2.5, -5.5, 2, 10.5);
      if (tin) { ctx.fillStyle = '#f7ecd2'; ctx.beginPath(); ctx.moveTo(4, -4); ctx.quadraticCurveTo(9, -9, 10, -3); ctx.lineTo(6, -2); ctx.closePath(); ctx.fill(); }
      else { ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(0, -6.5, 1.4, 0, TAU); ctx.arc(-2.5, -6, 1.1, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }
  function swimFace(o, expr, t, ly) {
    const bl = blinkOpen(t, 0.7), px = ((o.look ?? 3) - 3) * 0.3, py = ly * 1.3;
    switch (expr) {
      case 'hurt': return { eye: { squeeze: 1 }, mouth: 'o', earDroop: 0.3 };
      case 'happy': case 'pet': return { eye: { open: 1, happy: true }, mouth: 'open', earDroop: 0 };
      case 'proud': return { eye: { open: 1, happy: true }, eyeB: { open: bl, big: 1.05, px }, mouth: 'w', earDroop: -0.05 };
      case 'curious': return { eye: { open: Math.max(0.2, bl), big: 1.14, px: px + 0.5, py }, mouth: 'o', earDroop: -0.12 };
      case 'startled': return { eye: { open: 1, big: 1.26, small: true }, mouth: 'o', earDroop: -0.15 };
      case 'puff': return { eye: { open: Math.min(0.85, bl), lid: 0.3, px, py }, mouth: 'w', puff: 1, earDroop: 0.1 };
      case 'sleepy': return { eye: { open: Math.min(0.5, bl), lid: 0.72, py: 0.4 }, mouth: 'w', earDroop: 0.28 };
    }
    const m = o.mood || 'neutral';
    if (m === 'happy') return { eye: { open: 1, happy: true }, mouth: 'w', earDroop: 0 };
    const f = faceFor(m, t, { sweat: m === 'tense' });
    if (f.eye && !f.eye.happy) f.eye = { ...f.eye, px: (f.eye.px || 0) + px, py: (f.eye.py || 0) + py };
    return f;
  }
  function swimBubble(ctx, x, y, kind, o, t) {
    const pop = 1 + Math.max(0, Math.sin(t * 5)) * 0.06;
    ctx.save(); ctx.translate(x, y + Math.sin(t * 2.4) * 1.2); ctx.scale(pop, pop);
    if (o.facing < 0) ctx.scale(-1, 1); // keep glyphs readable when the cat faces left
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.strokeStyle = C.line; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 8.6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-6.5, 10, 2.1, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-9.5, 13.6, 1.2, 0, TAU); ctx.fill(); ctx.stroke();
    if (kind === 'heart') heart(ctx, 0, 0.6, 4.2);
    else {
      ctx.fillStyle = kind === '!' ? '#e0584f' : kind === '★' ? '#e8a630' : '#3f6fb0';
      ctx.font = `900 ${kind === '★' ? 12 : 13}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(kind, 0, 0.8);
    }
    ctx.restore();
  }
  /** Goggles / mask / brass helmet + snorkel or regulator, in head-local space (after head()). */
  function swimGear(ctx, G, lx, t, o) {
    if (G.eyes === 'helmet') {
      const B = G.brass || { a: '#ffe08a', b: '#d99a3a', c: '#7a4d18' };
      const fx = 2.3 + lx;
      // breastplate collar
      const cg = ctx.createLinearGradient(0, 14, 0, 26); cg.addColorStop(0, B.a); cg.addColorStop(1, B.b);
      blob(ctx, 1, 20, 18, 6.6, 0, cg, 0); ctx.lineWidth = 1.6; ctx.strokeStyle = B.c; ctx.stroke();
      // cat-ear bumps on the dome
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(1 + s * 5, -21); ctx.quadraticCurveTo(1 + s * 13, -31, 1 + s * 16, -17); ctx.closePath();
        ctx.fillStyle = B.b; ctx.fill(); ctx.strokeStyle = B.c; ctx.lineWidth = 1.4; ctx.stroke();
      }
      // dome with a porthole cut out (even-odd)
      const g = ctx.createRadialGradient(-8, -12, 2, 1, -1, 27); g.addColorStop(0, B.a); g.addColorStop(0.55, B.b); g.addColorStop(1, B.c);
      ctx.beginPath(); ctx.arc(1.5, -1, 23.5, 0, TAU); ctx.moveTo(fx + 14.5, 1); ctx.arc(fx, 1, 14.5, 0, TAU, true);
      ctx.fillStyle = g; ctx.fill('evenodd'); ctx.strokeStyle = B.c; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(fx, 1, 14.5, 0, TAU);
      ctx.fillStyle = 'rgba(190,236,255,0.16)'; ctx.fill();
      ctx.lineWidth = 3.4; ctx.strokeStyle = B.c; ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = B.a; ctx.stroke();
      ctx.fillStyle = B.c; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 17, 1 + Math.sin(a) * 17, 1.1, 0, TAU); ctx.fill(); }
      // side port, valve, highlight
      ctx.fillStyle = 'rgba(160,215,240,0.55)'; ctx.strokeStyle = B.c; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(-14.5, 0, 3.6, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = B.b; ctx.beginPath(); ctx.rect(-1, -28.5, 6, 5); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(2, -29.5, 2.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(1.5, -1, 19.5, -2.6, -1.9); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(fx - 8, -6); ctx.lineTo(fx - 4, -10); ctx.stroke();
      return;
    }
    if (G.eyes === 'mask') {
      ctx.save(); ctx.translate(lx - 3, 0);
      ctx.strokeStyle = G.strap || TANK.strapD; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-11, -2.5); ctx.quadraticCurveTo(-16, -5, -18.5, -1.5); ctx.stroke();
      const mx0 = -12, mx1 = 19.5, my0 = -6.2, my1 = 6.6, mr = 5.2;
      const rr = () => { ctx.beginPath(); ctx.moveTo(mx0 + mr, my0); ctx.lineTo(mx1 - mr, my0); ctx.quadraticCurveTo(mx1, my0, mx1, my0 + mr);
        ctx.lineTo(mx1, my1 - mr); ctx.quadraticCurveTo(mx1, my1, mx1 - mr, my1); ctx.lineTo(6.6, my1); ctx.quadraticCurveTo(4.6, my1 - 2.2, 2.6, my1);
        ctx.lineTo(mx0 + mr, my1); ctx.quadraticCurveTo(mx0, my1, mx0, my1 - mr); ctx.lineTo(mx0, my0 + mr); ctx.quadraticCurveTo(mx0, my0, mx0 + mr, my0); ctx.closePath(); };
      rr(); ctx.fillStyle = G.lens || TANK.glass; ctx.fill();
      ctx.lineWidth = 2.6; ctx.strokeStyle = G.rimD || TANK.rim; ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = G.rim || 'rgba(120,200,230,0.8)'; ctx.stroke();
      ctx.save(); rr(); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(mx0 + 3, my0 + 1); ctx.lineTo(mx0 + 8, my0 + 1); ctx.lineTo(mx0 + 1, my1 - 2); ctx.lineTo(mx0 - 1, my1 - 4); ctx.fill();
      ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(mx0 + 11, my0 + 1); ctx.lineTo(mx0 + 13, my0 + 1); ctx.lineTo(mx0 + 7, my1 - 1); ctx.lineTo(mx0 + 5, my1 - 1); ctx.fill();
      ctx.restore(); ctx.restore();
    } else if (G.eyes !== 'none') { // round goggles
      ctx.lineCap = 'round';
      ctx.strokeStyle = G.strapD || 'rgba(20,50,70,0.5)'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(-10 + lx, -0.5); ctx.quadraticCurveTo(-15.5, -4.5, -19.3, -3); ctx.stroke();
      ctx.strokeStyle = G.strap; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.strokeStyle = G.rimD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0.4 + lx, 0.2); ctx.quadraticCurveTo(2.3 + lx, -1.6, 4 + lx, 0.2); ctx.stroke();
      for (const [ex, r] of [[-5 + lx, 5.7], [9.5 + lx, 6.4]]) {
        ctx.beginPath(); ctx.arc(ex, 0.6, r, 0, TAU);
        ctx.fillStyle = G.lens; ctx.fill();
        ctx.lineWidth = 3.2; ctx.strokeStyle = G.rimD; ctx.stroke();
        ctx.lineWidth = 1.7; ctx.strokeStyle = G.rim; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(ex, 0.6, r * 0.66, -2.5, -1.75); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(ex + r * 0.42, 0.6 + r * 0.4, 0.8, 0, TAU); ctx.fill();
      }
    }
    if (G.snorkel) {
      const S = G.snorkel, nx = 2.3 + lx, my = 10.4;
      const tube = () => { ctx.beginPath(); ctx.moveTo(nx + 1, my); ctx.bezierCurveTo(-4, 16, -16, 13, -19.6, 3); ctx.lineTo(-20.6, -16); ctx.quadraticCurveTo(-20.8, -22, -18.6, -25.5); };
      tube(); ctx.strokeStyle = S.tubeD; ctx.lineWidth = 4.8; ctx.lineCap = 'round'; ctx.stroke();
      tube(); ctx.strokeStyle = S.tube; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-21.4, 1); ctx.lineTo(-22, -15); ctx.stroke();
      blob(ctx, -18.3, -26.5, 3.3, 2.3, -0.6, S.tip, 0); ctx.lineWidth = 1; ctx.strokeStyle = S.tubeD; ctx.stroke();
      ctx.fillStyle = G.strap || S.tubeD; ctx.fillRect(-22.4, -5, 4.2, 3.6);
      blob(ctx, nx + 0.6, my, 3.4, 2.3, 0.1, S.tubeD, 0);
      ctx.fillStyle = S.tube; ctx.beginPath(); ctx.ellipse(nx + 1, my - 0.4, 2, 1.1, 0.1, 0, TAU); ctx.fill();
    }
    if (G.tank && !o.surface) { // regulator in the mouth + hose back to the tank valve
      ctx.strokeStyle = TANK.hose; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(1, 11); ctx.bezierCurveTo(-6, 18, -18, 12, -21, 0); ctx.stroke();
      ctx.fillStyle = '#3f4f5e'; ctx.strokeStyle = '#26323e'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(3.4, 10.6, 3.4, 2.4, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(4.4, 10.4, 1, 0, TAU); ctx.fill();
    }
  }
  function swimTank(ctx) {
    ctx.save(); bodyPath(ctx); ctx.clip();
    ctx.fillStyle = TANK.strap; ctx.beginPath(); ctx.moveTo(2, -16); ctx.lineTo(7, -16); ctx.lineTo(4, 14); ctx.lineTo(-1, 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(2.5, -14, 1.4, 26);
    ctx.restore();
    ctx.save(); ctx.translate(-5, -17.5); ctx.rotate(-0.06);
    const tg = ctx.createLinearGradient(0, -6, 0, 6); tg.addColorStop(0, TANK.a); tg.addColorStop(0.55, TANK.b); tg.addColorStop(1, TANK.c);
    ctx.beginPath(); ctx.moveTo(-15, -5.6); ctx.lineTo(10, -5.6); ctx.quadraticCurveTo(15, -5.6, 15, 0); ctx.quadraticCurveTo(15, 5.6, 10, 5.6); ctx.lineTo(-15, 5.6);
    ctx.quadraticCurveTo(-19, 5.6, -19, 0); ctx.quadraticCurveTo(-19, -5.6, -15, -5.6); ctx.closePath();
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#8a5a26'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-3, -3, 10, 1.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = TANK.strapD; ctx.fillRect(-9, -6.4, 3, 12.8); ctx.fillRect(4, -6.4, 3, 12.8);
    ctx.fillStyle = '#7f8d99'; ctx.strokeStyle = '#46525e'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(14.5, -2.6, 4, 5.2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(19.5, -3.5, 2.2, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  const ACT_ROT = { pose: -0.24, hug: -0.26, startle: -0.4, feed: -0.06, reach: 0, grab: 0.1, ride: 0, hide: 0.08 };
  function poseSwim(ctx, o) {
    const t = o.t, sp = clamp(o.paddle ?? 0.5, 0, 1), dash = clamp(o.dash || 0, 0, 1), lite = !!o.lite;
    const G = o.gear || SWIM_GEAR_DEFAULT, act = o.act || null, ak = clamp(o.actK ?? 0.5, 0, 1);
    const w = act ? ease(clamp(Math.min(ak / 0.16, (1 - ak) / 0.16), 0, 1)) : 0; // act blend in / out
    const ph = o.phase ?? t * (2.2 + sp * 9);
    const still = act === 'ride' || act === 'hug' || act === 'hide' ? w : act === 'pose' ? w * 0.8 : 0;
    const amp = (0.26 + sp * 0.74) * (1 - dash * 0.88) * (1 - still * 0.85);
    const flow = clamp(o.flow ?? sp, 0, 1.4), bank = clamp(o.bank || 0, -1, 1);
    const expr = (o.hurt || 0) > 0.2 ? 'hurt' : (o.expr || null);
    const fluff = clamp(o.fluff ?? (expr === 'startled' || act === 'startle' ? 1 : 0), 0, 1);
    const suit = G.suit || null, limbN = suit ? suit.main : C.fur1, limbF = suit ? (suit.dark || suit.main) : C.fur3;

    ctx.save(); ctx.translate(0, -SWIM_LIFT);
    // streamlined sprint: speed streaks trailing behind
    if (dash > 0.05 && !lite) {
      ctx.strokeStyle = `rgba(235,250,255,${(0.45 * dash).toFixed(3)})`; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) { const y = -12 + i * 7.5, x = -36 - ((t * 120 + i * 17) % 34); ctx.moveTo(x, y); ctx.lineTo(x - 14 - i * 2, y); }
      ctx.stroke();
    }
    const bob = Math.sin(ph * 2) * 1.1 * sp * (1 - dash) + Math.sin(t * 1.3) * 1.8 * (1 - sp);
    const rot = clamp(o.pitch || 0, -0.9, 0.9) * (1 - (act === 'pose' || act === 'hug' || act === 'startle' ? w * 0.7 : 0))
      + (ACT_ROT[act] || 0) * w + Math.sin(ph) * 0.035 * sp * (1 - dash) + Math.sin(t * 1.1) * 0.04 * (1 - sp) + bank * 0.1;
    ctx.translate(0, bob); ctx.rotate(rot);
    ctx.scale(1 + dash * 0.1 - Math.abs(bank) * 0.07, 1 - dash * 0.09 + Math.abs(bank) * 0.06 + Math.sin(ph * 2) * 0.025 * sp);

    /* ---- limb targets ---- */
    const shN = [15, 6], shF = [12, 4];
    const pad = (sh, p) => [sh[0] + 9 + Math.cos(p) * 7 * amp, sh[1] + 6 + Math.sin(p) * 5.5 * amp];
    let nf = pad(shN, ph), ff = pad(shF, ph + Math.PI);
    nf = mix2(nf, [shN[0] + 1, shN[1] + 8.5], dash); ff = mix2(ff, [shF[0] - 1, shF[1] + 8.5], dash);
    let nfS = 1 + 0.1 * Math.sin(ph) * amp, nfBeans = false, sign = null;
    const ffS = 1 - 0.1 * Math.sin(ph) * amp;
    const strokeLift = p => (Math.sin(p) < 0 ? -2.4 * amp : 0.6);
    if (act && w > 0) {
      const wob = Math.sin(t * 15);
      let NT = null, FT = null;
      if (act === 'reach') { NT = [51 + wob * 1.4, 1 + (o.reachY || 0) + Math.cos(t * 15) * 1.2]; nfBeans = w > 0.5; nfS = 1.12; }
      else if (act === 'grab') { NT = [30, 15 + (o.reachY || 0) + wob]; FT = [24, 15 + (o.reachY || 0) - wob]; nfBeans = w > 0.5; }
      else if (act === 'feed') { NT = ak < 0.4 ? mix2([24, 12], [20, 17], ease(ak / 0.4)) : mix2([20, 17], [53, -1], ease(Math.min(1, (ak - 0.4) / 0.18))); nfBeans = ak > 0.5; }
      else if (act === 'hug') { NT = [41, 10 + wob * 0.4]; FT = [28, 9]; }
      else if (act === 'pose') { NT = [55, -5]; FT = [20, 11]; sign = o.poseKind || 'peace'; }
      else if (act === 'startle') { NT = [46 + Math.sin(t * 30) * 2.6, 9 + Math.cos(t * 30) * 2.4]; FT = [40 + Math.sin(t * 30 + 2) * 2.6, 11 + Math.cos(t * 30 + 2) * 2]; nfBeans = true; }
      else if (act === 'ride') { NT = [26, 13.5]; FT = [20, 13.5]; }
      else if (act === 'hide') { NT = [23, 10]; FT = [18, 9]; }
      if (NT) nf = mix2(nf, NT, w);
      if (FT) ff = mix2(ff, FT, w);
    }
    const elbow = (sh, p, lift) => [(sh[0] + p[0]) / 2 - 1, (sh[1] + p[1]) / 2 + 2.6 + lift];
    // hind legs: alternating kick, following the front stroke
    const hipN = [-14, 7], hipF = [-17, 5];
    const amp2 = (0.3 + sp * 0.7) * (1 - still * 0.6);
    const kph = act === 'startle' && w > 0.3 ? t * 21 : ph + 1.2;
    const kick = (hip, p, a, far) => {
      const e = 0.5 + 0.5 * Math.sin(p);
      let foot = [hip[0] - 8 - 10 * e * a, hip[1] + 3 + 5.5 * Math.cos(p) * a], knee = [hip[0] - 4 - 3 * e * a, hip[1] + 7 - 2 * e];
      if (dash > 0) { const s = Math.sin(t * 17 + (far ? 0.7 : 0)); foot = mix2(foot, [hip[0] - 20, hip[1] + 1 + s * 3.2], dash); knee = mix2(knee, [hip[0] - 10, hip[1] + 2.5], dash); }
      if (act === 'ride' && w > 0) { foot = mix2(foot, [hip[0] - 21, hip[1] - 1 + Math.sin(t * 16 + (far ? 1 : 0)) * 2.2], w); knee = mix2(knee, [hip[0] - 10, hip[1] + 1], w); }
      if ((act === 'hug' || act === 'pose') && w > 0) { const s = Math.sin(t * 9 + (far ? 1.4 : 0)) * 1.6; foot = mix2(foot, [hip[0] - 5 + s, hip[1] + 9], w); knee = mix2(knee, [hip[0] - 2, hip[1] + 6], w); }
      return { foot, knee, e: dash > 0.5 || (act === 'ride' && w > 0.5) ? 1 : e };
    };
    const nh = kick(hipN, kph, amp2, false), fh = kick(hipF, kph + Math.PI, amp2, true);

    /* ---- far side (behind the body) ---- */
    if (fluff > 0.02) { // startled: the fur puffs out
      ctx.beginPath();
      const n = 26, k = 1 + 0.16 * fluff;
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, r = i % 2 ? 1 : k + 0.08 * Math.sin(i * 1.7 + t * 20) * fluff; const x = -1 + Math.cos(a) * 24 * r, y = -1 + Math.sin(a) * 15 * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fillStyle = C.fur2; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.2; ctx.stroke();
    }
    limb(ctx, [hipF, fh.knee, fh.foot], 5.4, limbF);
    paw(ctx, fh.foot[0] - 1.5, fh.foot[1], 3, C.fur2);
    limb(ctx, [shF, elbow(shF, ff, act ? 0 : strokeLift(ph + Math.PI)), ff], 5.4, limbF);
    paw(ctx, ff[0] + 1, ff[1] + 0.5, 3 * ffS, C.fur2);

    /* ---- tail: a rudder that lags behind turns and curls at the tip ---- */
    {
      const lag = clamp(o.tailLag || 0, -1.2, 1.2);
      let a = Math.PI + 0.18, amp3, tph, curl;
      if (act === 'startle' && w > 0.3) { a = Math.PI + 1.05; amp3 = 0.12; tph = t * 26; curl = 0.1; }
      else if (act === 'hide' && w > 0.3) { a = Math.PI - 0.15; amp3 = 0.08; tph = t * 1.4; curl = -0.4; }
      else if (act === 'ride' && w > 0.3) { a = Math.PI + 0.05; amp3 = 0.2; tph = t * 13; curl = 0.05; }
      else { amp3 = lerp(lerp(0.22, 0.2 + 0.12 * sp, sp), 0.42, dash); tph = lerp(lerp(t * 1.6, ph * 0.5, sp), t * 13, dash); curl = lerp(lerp(0.55, 0.32, sp), 0.02, dash); }
      const P = [[-21, -3]], L = [10, 9.5, 8.8];
      for (let i = 0; i < 3; i++) {
        a += amp3 * Math.sin(tph - i * 1.05) * (0.6 + i * 0.35) + lag * (0.22 + i * 0.14) + (i === 2 ? curl : curl * 0.35);
        P.push([P[i][0] + Math.cos(a) * L[i], P[i][1] + Math.sin(a) * L[i]]);
      }
      const tw = 6.2 + fluff * 4;
      limb(ctx, P, tw, C.fur2);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1] - 1.5);
      ctx.bezierCurveTo(P[1][0], P[1][1] - 1.5, P[2][0], P[2][1] - 1.5, P[3][0], P[3][1] - 1); ctx.stroke();
      if (!lite) { ctx.fillStyle = C.fur1; ctx.beginPath(); ctx.arc(P[3][0], P[3][1], tw * 0.42, 0, TAU); ctx.fill(); } // fluffy tip
    }

    /* ---- body ---- */
    bodyPath(ctx);
    ctx.fillStyle = fur(ctx, -2, -4, 22); ctx.fill();
    if (suit) {
      ctx.save(); bodyPath(ctx); ctx.clip();
      ctx.fillStyle = suit.main; ctx.fillRect(-26, -17, 50, 32);
      ctx.fillStyle = suit.belly || 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.ellipse(-1, 11, 19, 5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = suit.trim; ctx.beginPath(); ctx.moveTo(-25, 2); ctx.bezierCurveTo(-10, -1, 8, -1, 23, 3); ctx.lineTo(23, 6.2); ctx.bezierCurveTo(8, 2.4, -10, 2.4, -25, 5.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(-5, -10.5, 15, 2.6, -0.05, 0, TAU); ctx.fill();
      if (suit.spot) { ctx.fillStyle = suit.spot; ctx.beginPath(); ctx.ellipse(6, -6, 7, 4, -0.2, 0, TAU); ctx.fill(); }
      ctx.restore();
      bodyPath(ctx);
    }
    ctx.strokeStyle = C.line; ctx.lineWidth = 1.3; ctx.stroke();
    if (!suit) { ctx.fillStyle = 'rgba(203,197,219,0.4)'; ctx.beginPath(); ctx.ellipse(-1, 9, 16, 3.2, 0, 0, TAU); ctx.fill(); }
    if (!suit && !G.tank && !lite) { // back fur tufts drifting in the flow
      ctx.fillStyle = C.fur1; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        const bx = 1 - i * 10, by = -15 + i * 0.4, dr = Math.sin(t * 3.6 + i * 1.3) * 0.9;
        const tx = bx - 3 - flow * 3, ty = by - 3 + flow * 1.6 + dr;
        ctx.beginPath(); ctx.moveTo(bx - 2.2, by + 1.6); ctx.quadraticCurveTo(bx - 1.6, by - 2, tx, ty); ctx.quadraticCurveTo(bx + 0.4, by - 1, bx + 2.4, by + 1.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    if (suit) { ctx.strokeStyle = suit.trim; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(18.5, -2, 3, 11, 0.1, -1.4, 1.4); ctx.stroke(); } // collar
    if (G.tank) swimTank(ctx);
    // near hind leg (toe beans flash as the sole kicks back)
    limb(ctx, [hipN, nh.knee, nh.foot], 6, limbN);
    paw(ctx, nh.foot[0] - 1.5, nh.foot[1], 3.3);
    if (!lite && nh.e > 0.62) beans(ctx, nh.foot[0] - 2.2, nh.foot[1] + 0.2, 3.1, -Math.PI / 2);

    /* ---- head ---- */
    const hx = 27, hy = -7, lx = clamp(o.look ?? 3, -2, 6), ly = clamp(o.lookY || 0, -1, 1);
    const f = swimFace(o, expr, t, ly);
    if (act === 'pose' && w > 0.4) { f.eye = { open: 1, big: 1.08 }; f.eyeB = { happy: true, open: 1 }; f.mouth = 'open'; }
    if (act === 'hide' && w > 0.3) { f.eye = { open: 0.55, lid: 0.4, px: 1.2, py: 0.3 }; f.earDroop = 0.8; f.mouth = 'w'; }
    let earL = -flow * 0.55 + earTwitch(t, 1.7) * -1, earR = -flow * 0.45 + earTwitch(t, 2.9);
    if (expr === 'startled' || act === 'startle') { earL -= 0.45; earR -= 0.4; }
    if (expr === 'curious') { earL += 0.1; earR += 0.18; }
    const tilt = 0.06 + Math.sin(ph * 0.5) * 0.03 * sp + ly * 0.14 + (expr === 'curious' ? -0.17 : 0) + (expr === 'proud' ? -0.16 : 0) + (act === 'pose' ? 0.12 * w : 0) + (act === 'hug' ? 0.1 * w : 0);
    const helmet = G.eyes === 'helmet';
    const ho = { t, look: lx, ...f, wflow: helmet ? 0 : flow, tilt, earL, earR };
    if (!o.surface && !helmet && !f.puff && ho.mouth === 'open') ho.mouth = 'o';
    // turning around: keep the head round (it swings to face the viewer) while the body squashes
    const sq = clamp(o._sq ?? 1, 0.3, 1), hk = 1 / sq;
    if (sq < 0.999) { ho.look = lerp(0.6, lx, (sq - 0.3) / 0.7); ctx.save(); ctx.translate(hx, hy); ctx.scale(hk, 1); ctx.translate(-hx, -hy); }
    head(ctx, hx, hy, ho);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(tilt);
    if (!helmet && !lite) { // head tuft drifting in the current
      const dr = Math.sin(t * 3.2) * 1.2;
      ctx.fillStyle = C.fur1; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-2 + lx * 0.3, -15.6); ctx.quadraticCurveTo(-1 + lx * 0.3, -20.5, -5 - flow * 4.5 + lx * 0.3, -21.5 + flow * 3 + dr);
      ctx.quadraticCurveTo(0.6 + lx * 0.3, -19.5, 3 + lx * 0.3, -15.8); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    swimGear(ctx, G, ho.look, t, o);
    if (CUR && CUR.outfit && HOOKS.head && !helmet) HOOKS.head(ctx, CUR.outfit, ho, CUR); // V4-D: the hat stays on underwater
    ctx.restore();
    if (sq < 0.999) ctx.restore();

    /* ---- near front paw, in front of the chest ---- */
    limb(ctx, [shN, elbow(shN, nf, act ? 0 : strokeLift(ph)), nf], 6, limbN);
    if (act === 'hug' && w > 0) { // the treasure, squeezed between both paws under the chin
      ctx.save(); ctx.translate(34.5, 14); ctx.scale(1.45 * (0.6 + 0.4 * w), 1.45 * (0.6 + 0.4 * w)); hugItem(ctx, o.item || 'chest', 0, 0, t); ctx.restore();
      if (w > 0.3) paw(ctx, ff[0] + 1, ff[1] + 0.5, 3.1, C.fur2);
    }
    if (sign && w > 0.45) { ctx.save(); ctx.translate(nf[0] + 0.5, nf[1]); ctx.scale(1.35, 1.35); signPaw(ctx, 0, 0, sign, t); ctx.restore(); }
    else {
      paw(ctx, nf[0] + 1, nf[1] + 0.5, 3.3 * nfS);
      if (nfBeans && !lite) beans(ctx, nf[0] + 1.6, nf[1] + 0.3, 3.2, Math.PI / 2);
    }

    /* ---- thought bubble, hearts, sparkles ---- */
    const bub = o.bubble !== undefined ? o.bubble : expr === 'curious' ? '?' : expr === 'startled' || act === 'startle' ? '!' : expr === 'pet' ? 'heart' : expr === 'proud' ? '★' : null;
    if (bub) swimBubble(ctx, hx + 15, hy - 33, bub, o, t);
    if ((expr === 'pet' || expr === 'happy' || (act === 'hug' && w > 0.3)) && !lite) {
      for (let i = 0; i < 3; i++) {
        const q = (t * 0.8 + i / 3) % 1;
        ctx.globalAlpha = (1 - q) * 0.9; heart(ctx, hx - 14 + i * 13 + Math.sin(q * 6 + i) * 3, hy - 26 - q * 20, 2.6 + i * 0.4); ctx.globalAlpha = 1;
      }
    }
    if ((expr === 'proud' || (act === 'pose' && w > 0.3)) && !lite) {
      ctx.fillStyle = '#ffe9a0';
      for (let i = 0; i < 4; i++) {
        const a = t * 1.6 + i * TAU / 4, r = 30 + Math.sin(t * 3 + i) * 3, s = 1.6 + Math.max(0, Math.sin(t * 6 + i * 2)) * 1.8;
        const px = hx + Math.cos(a) * r, py = hy - 4 + Math.sin(a) * r * 0.75;
        ctx.beginPath(); ctx.moveTo(px, py - s * 2); ctx.lineTo(px + s * 0.5, py); ctx.lineTo(px, py + s * 2); ctx.lineTo(px - s * 0.5, py); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  /** Where exhaled bubbles leave, in body-centred local units (facing right, before pitch):
   *  the snorkel tip, the regulator, the helmet valve or the nose. */
  function swimBreath(gear) {
    const G = gear || SWIM_GEAR_DEFAULT;
    if (G.eyes === 'helmet') return { x: 29, y: -37 };
    if (G.tank) return { x: 31, y: 3.5 };
    if (G.snorkel) return { x: 9, y: -34 };
    return { x: 30, y: -1.5 };
  }

  const POSES = { sit: poseSit, idle: poseSit, yawn: poseYawn, hop: poseHop, walk: (c, o) => poseWalk(c, o, false), run: (c, o) => poseWalk(c, o, true), sleep: poseSleep, fish: poseFish, swim: poseSwim };

  /* ---------- public ---------- */
  let buf = null;
  const BOX = { w: 150, h: 118, ox: 72, oy: 104 }; // local units covered by the tint buffer
  const BOX_SWIM = { w: 200, h: 176, ox: 100, oy: 146 }; // swim: longer body, tail, thought bubble

  function draw(ctx, x, y, opts = {}) {
    const o = { pose: 'sit', t: 0, scale: 1, facing: 1, mood: 'neutral', light: 1, ...opts };
    CUR = o; // V4-D
    const s = o.scale, fc = o.facing < 0 ? -1 : 1, swim = o.pose === 'swim';
    if (swim) y += SWIM_LIFT * s; // swim: callers pass the body centre
    // swim o.turn: turning around squashes the drawing through a narrow, slightly taller "front view"
    const sq = swim && o.turn != null ? clamp(Math.abs(o.turn), 0.3, 1) : 1, sy = 1 + (1 - sq) * 0.1;
    if (swim) o._sq = sq;
    if (o.grip) o._gripLocal = { x: (o.grip.x - x) / s * fc, y: (o.grip.y - y) / s };
    const fn = POSES[o.pose] || poseSit;
    const light = clamp(o.light, 0, 1);
    if (light >= 0.985 && !o.tint) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s * fc * sq, s * sy); try { fn(ctx, o); } finally { CUR = null; } ctx.restore(); // V4-D: CUR reset
      return;
    }
    // night / dim scenes (or o.tint): draw into a buffer and tint it toward the ambient light
    const X = swim ? BOX_SWIM : BOX;
    const m = ctx.getTransform(), k = Math.max(1, Math.min(4, Math.hypot(m.a, m.b))) * s;
    const pw = Math.ceil(X.w * k), ph = Math.ceil(X.h * k);
    if (!buf) buf = document.createElement('canvas');
    if (buf.width !== pw || buf.height !== ph) { buf.width = pw; buf.height = ph; }
    const b = buf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, pw, ph);
    const ox = fc > 0 ? X.ox : X.w - X.ox;
    b.setTransform(k * fc * sq, 0, 0, k * sy, ox * k, X.oy * k);
    try { fn(b, o); } finally { CUR = null; } // V4-D
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-atop';
    b.fillStyle = o.tint || `rgba(24,34,78,${((1 - light) * 0.5).toFixed(3)})`;
    b.fillRect(0, 0, pw, ph);
    b.globalCompositeOperation = 'source-over';
    ctx.drawImage(buf, 0, 0, pw, ph, x - ox * s, y - X.oy * s, X.w * s, X.h * s);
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

  return { draw, portrait, defaultGrip, swimBreath, SWIM_GEAR_DEFAULT, POSES: Object.keys(POSES), COLORS: C, HOOKS, _ear: ear }; // V4-D: HOOKS + ear (hats with ear holes)
})();
