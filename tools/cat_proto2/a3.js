'use strict';
/* A3 · 方糖猫 v2 — rounded-cube vinyl toy with attitude.
   No outline: clay/vinyl lighting built from layered gradients — key light upper-left (lit top strip),
   darker cool side face, soft edge between faces, ambient occlusion at the base and under every stacked
   accessory, a cool water-bounce rim on the back edge and a soft + sharp specular on the front corner.
   Half-lid smug eyes + thick brows carry the personality. */
(() => {
  const K = Cats2, TAU = Math.PI * 2;
  const COATS = {
    calico: { name: '三花', base: '#fbf5ec', patches: [['#f29a4a', 'tl'], ['#3a3436', 'side'], ['#3a3436', 'tr']], ear: '#ffb3ad', iris: ['#a6dc8c', '#3d8f5a'], brow: '#3a3436', nose: '#ff8f8f', whisk: 'rgba(120,110,120,0.55)', dark: false },
    white: { name: '奶白', base: '#fbf5ec', patches: [['#f3dcc0', 'ears']], ear: '#ffb8c2', iris: ['#a8dcf2', '#3f7fb4'], brow: '#8a7a86', nose: '#ff9aa6', whisk: 'rgba(120,110,120,0.5)', dark: false },
    coal: { name: '煤球', base: '#3d3a40', patches: [['#f6efe6', 'chin']], ear: '#d98b95', iris: ['#ffe27a', '#e0a22c'], brow: '#18161a', nose: '#e88c99', whisk: 'rgba(255,255,255,0.6)', dark: true },
  };
  const OUTFITS = {
    beanie: { name: '渔夫毛线帽 + 小金鱼（默认）', stack: ['beanie', 'goldfish'] },
    ice: { name: '冰钓：毛球帽 + 围巾 + 雪花夹', stack: ['pompom', 'snow'], scarf: true },
    beach: { name: '海边：草帽 + 墨镜 + 海星', stack: ['straw', 'shades', 'star'] },
  };
  const W = 38, H = 33, D = 30, LEG = 5.5, T = 6;
  // anatomy for the shared rig (only used to place paws / props / hop)
  const A = { bodyY: -22, bodyRx: 19, bodyRy: 17, neck: -10, headR: 17, sh: [12, 4], hip: [8, 12], arm: 9, leg: 5, paw: 6, standLift: 0 };

  /* ---------- clay helpers ---------- */
  function ao(ctx, x, y, rx, ry, a = 0.28) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, `rgba(60,40,50,${a})`); g.addColorStop(1, 'rgba(60,40,50,0)');
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, TAU); ctx.fill(); ctx.restore();
  }
  /** a clay blob (accessory / leg / paw): soft radial volume + spec + bottom occlusion */
  function clay(ctx, path, bb, col, o = {}) {
    path(ctx);
    const g = ctx.createRadialGradient(bb.x - bb.rx * 0.4, bb.y - bb.ry * 0.5, 0.5, bb.x, bb.y, Math.max(bb.rx, bb.ry) * 1.3);
    g.addColorStop(0, K.mix(col, '#ffffff', o.hi ?? 0.42)); g.addColorStop(0.55, col); g.addColorStop(1, K.mix(col, o.shadow || '#3a2c48', o.lo ?? 0.32));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); path(ctx); ctx.clip();
    if (o.rim !== false) { const r = ctx.createLinearGradient(bb.x + bb.rx * 0.2, bb.y, bb.x + bb.rx, bb.y + bb.ry * 0.3); r.addColorStop(0, 'rgba(170,225,255,0)'); r.addColorStop(1, `rgba(170,225,255,${o.rimA ?? 0.45})`); ctx.fillStyle = r; ctx.fillRect(bb.x - bb.rx, bb.y - bb.ry, bb.rx * 2, bb.ry * 2); }
    if (o.inner) o.inner(ctx);
    ctx.restore();
    if (o.spec !== false) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(bb.x - bb.rx * 0.38, bb.y - bb.ry * 0.45, bb.rx * 0.22, bb.ry * 0.14, -0.5, 0, TAU); ctx.fill(); }
  }

  /** geometry of the cube for a given yaw (0 front … 1 side), facing right */
  function geo(yaw, back, h = H) {
    const a = back ? 0 : yaw * Math.PI / 2;
    const fw = W * Math.cos(a), sw = D * Math.sin(a);
    const tw = fw + sw, x0 = -tw / 2;
    return { a, fw, sw, tw, x0, xs: x0, xf: x0 + sw, fcx: x0 + sw + fw / 2, kx: Math.max(0.08, Math.cos(a)), top: -LEG - h, bot: -LEG, h };
  }

  /* ---------- the block ---------- */
  function block(ctx, G, cc, R, t) {
    const r = 10.5, y0 = G.top - T, hh = G.h + T;
    const sil = () => K.rrect(ctx, G.x0, y0, G.tw, hh, r);
    // base colour
    sil(); ctx.fillStyle = cc.base; ctx.fill();
    ctx.save(); sil(); ctx.clip();
    // coat patches (drawn flat, lit by the overlays below)
    for (const [col, where] of cc.patches) {
      ctx.fillStyle = col;
      if (where === 'tl' && !R.back) { ctx.beginPath(); ctx.ellipse(G.fcx - G.fw * 0.34, y0 + 4, 13 * G.kx + 3, 11, 0.2, 0, TAU); ctx.fill(); }
      if (where === 'tr') { const x = R.back ? G.fcx - 10 : G.fcx + G.fw * 0.42; ctx.beginPath(); ctx.ellipse(x, y0 + 2, 9 * G.kx + 2, 7, -0.3, 0, TAU); ctx.fill(); }
      if (where === 'side') { if (G.sw > 2) { ctx.beginPath(); ctx.ellipse(G.xs + G.sw * 0.45, G.top + G.h * 0.5, G.sw * 0.42, G.h * 0.36, 0.1, 0, TAU); ctx.fill(); }
        if (R.back) { ctx.beginPath(); ctx.ellipse(G.fcx + 8, G.top + G.h * 0.55, 10, 9, 0.3, 0, TAU); ctx.fill(); } }
      if (where === 'ears') { /* tips handled by ears */ }
      if (where === 'chin' && !R.back) { ctx.beginPath(); ctx.ellipse(G.fcx, G.top + G.h * 0.72, 9 * G.kx + 1, 7, 0, 0, TAU); ctx.fill(); }
    }
    // lighting overlays
    // 1. front face: gentle vertical falloff
    let g = ctx.createLinearGradient(0, y0, 0, G.bot);
    g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.7, 'rgba(70,50,90,0.06)'); g.addColorStop(1, 'rgba(70,50,90,0.2)');
    ctx.fillStyle = g; ctx.fillRect(G.x0, y0, G.tw, hh);
    // 2. side face: cooler and darker with a soft edge
    if (G.sw > 0.5) {
      g = ctx.createLinearGradient(G.xs, 0, G.xf + 3, 0);
      g.addColorStop(0, 'rgba(70,60,120,0.30)'); g.addColorStop(Math.max(0, 1 - 6 / (G.sw + 3)), 'rgba(70,60,120,0.22)'); g.addColorStop(1, 'rgba(70,60,120,0)');
      ctx.fillStyle = g; ctx.fillRect(G.xs - 1, y0, G.sw + 4, hh);
    }
    // 3. lit top strip (soft)
    g = ctx.createLinearGradient(0, y0, 0, y0 + T + 6);
    g.addColorStop(0, 'rgba(255,255,255,0.7)'); g.addColorStop(0.6, 'rgba(255,255,255,0.32)'); g.addColorStop(0.75, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(G.x0, y0, G.tw, T + 6);
    // 4. ambient occlusion at the base
    g = ctx.createLinearGradient(0, G.bot - 7, 0, G.bot);
    g.addColorStop(0, 'rgba(60,40,70,0)'); g.addColorStop(1, 'rgba(60,40,70,0.28)');
    ctx.fillStyle = g; ctx.fillRect(G.x0, G.bot - 7, G.tw, 7);
    // 5. cool rim on the back edge (water bounce)
    g = ctx.createLinearGradient(G.x0, 0, G.x0 + 5, 0);
    g.addColorStop(0, 'rgba(160,225,255,0.5)'); g.addColorStop(1, 'rgba(160,225,255,0)');
    ctx.fillStyle = g; ctx.fillRect(G.x0, y0, 5, hh);
    // 6. warm bounce on the front-bottom edge
    g = ctx.createLinearGradient(0, G.bot - 3, 0, G.bot); g.addColorStop(0, 'rgba(255,200,150,0)'); g.addColorStop(1, 'rgba(255,200,150,0.18)');
    ctx.fillStyle = g; ctx.fillRect(G.xf, G.bot - 3, G.fw, 3);
    ctx.restore();
    // specular: soft sheen + sharp glint on the front-left top corner
    if (!R.back && G.fw > 10) {
      const sx = G.xf + 6, sy = y0 + 6;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 9); sg.addColorStop(0, 'rgba(255,255,255,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 9, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(sx - 1, sy - 1.5, 2.6, 1.1, -0.6, 0, TAU); ctx.fill();
    }
    // faint vinyl edge (not an outline: a darker seam only on the shadow side)
    ctx.save(); sil(); ctx.strokeStyle = cc.dark ? 'rgba(0,0,0,0.35)' : 'rgba(90,70,100,0.22)'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore();
  }

  function ear(ctx, x, y, side, cc, k, R) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(side * 0.16);
    const p = () => { ctx.beginPath(); ctx.moveTo(-5.6, 2); ctx.quadraticCurveTo(-4.6, -6, -0.6, -9.6); ctx.quadraticCurveTo(0.6, -10.4, 1.6, -9.2); ctx.quadraticCurveTo(5, -5, 5.8, 2); ctx.closePath(); };
    const patchCol = cc.patches.find(p => p[1] === 'ears') ? cc.patches.find(p => p[1] === 'ears')[0] : (cc.patches.find(p => p[1] === (side < 0 ? 'tl' : 'tr')) || [cc.base])[0];
    ao(ctx, 0, 2, 7, 2.2, 0.3);
    clay(ctx, p, { x: 0, y: -4, rx: 5.8, ry: 7 }, R.back ? cc.base : patchCol, { spec: false, lo: 0.42, hi: 0.2 });
    if (!R.back) { ctx.beginPath(); ctx.moveTo(-3.2, 1.5); ctx.quadraticCurveTo(-2.4, -4, -0.2, -6.4); ctx.quadraticCurveTo(2.6, -3.6, 3.4, 1.5); ctx.closePath();
      const g = ctx.createLinearGradient(0, -6, 0, 2); g.addColorStop(0, K.mix(cc.ear, '#ffffff', 0.25)); g.addColorStop(1, K.mix(cc.ear, '#a0506a', 0.25)); ctx.fillStyle = g; ctx.fill(); }
    ctx.restore();
  }

  /* ---------- face ---------- */
  function eye(ctx, x, y, kx, mode, side, cc, t, look, bl) {
    const rx = 5.2 * kx, ry = 5.4;
    ctx.save(); ctx.translate(x, y);
    const lidCol = K.mix(cc.base, '#000000', cc.dark ? 0.15 : 0.06);
    const ball = (lidY, tilt = 0, px = look, low = null) => {
      ctx.save();
      if (lidY != null) { ctx.beginPath(); ctx.moveTo(-rx - 2, lidY - tilt * side); ctx.lineTo(rx + 2, lidY + tilt * side); ctx.lineTo(rx + 2, ry + 2); ctx.lineTo(-rx - 2, ry + 2); ctx.closePath(); ctx.clip(); }
      if (low != null) { ctx.beginPath(); ctx.rect(-rx - 2, -ry - 2, rx * 2 + 4, low + ry + 2); ctx.clip(); }
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.clip();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      const g = ctx.createRadialGradient(px - 0.6, 0.6, 0.3, px, 0.4, ry * 0.95);
      g.addColorStop(0, cc.iris[0]); g.addColorStop(1, cc.iris[1]);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, 0.6, rx * 0.78, ry * 0.84, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#17141a'; ctx.beginPath(); ctx.ellipse(px + 0.2 * side, 0.8, rx * 0.4, ry * 0.48, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px - rx * 0.28, lidY != null ? Math.max(lidY + 1.4, -1.4) : -1.4, 1.1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(px + rx * 0.3, 2.3, 0.5, 0, TAU); ctx.fill();
      if (lidY != null) { const sg = ctx.createLinearGradient(0, lidY, 0, lidY + 2.4); sg.addColorStop(0, 'rgba(40,30,50,0.32)'); sg.addColorStop(1, 'rgba(40,30,50,0)'); ctx.fillStyle = sg; ctx.fillRect(-rx, lidY - 2, rx * 2, 4.6); }
      ctx.restore();
      ctx.strokeStyle = '#2a2329'; ctx.lineCap = 'round'; ctx.lineWidth = 1.6;
      if (lidY != null) { ctx.beginPath(); ctx.moveTo(-rx - 0.7, lidY - tilt * side * 1.12); ctx.lineTo(rx + 0.7, lidY + tilt * side * 1.12); ctx.stroke(); }
      else { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, Math.PI + 0.3, TAU - 0.3); ctx.stroke(); }
      ctx.lineWidth = 0.55; ctx.strokeStyle = 'rgba(40,30,50,0.3)'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0.35, Math.PI - 0.35); ctx.stroke();
    };
    if (mode === 'open' && bl > 0.5) mode = 'closed';
    if (mode === 'open') ball(-ry * 0.12 + bl * ry, -0.25, look);
    else if (mode === 'smug') ball(ry * 0.05, -0.6, look + 1.2);
    else if (mode === 'sleepy') ball(ry * 0.3 + Math.sin(t * 1.3) * 0.25, 0.1, 0, ry * 0.8);
    else if (mode === 'focus') ball(-ry * 0.25, 1.1, look + 0.8);
    else if (mode === 'teary') {
      ball(null, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(-1.2, -1.6, 1.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(1.3, 1.2, 0.6, 0, TAU); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.clip(); ctx.fillStyle = 'rgba(150,220,255,0.55)'; ctx.fillRect(-rx, ry * 0.4 + Math.sin(t * 6) * 0.3, rx * 2, ry); ctx.restore();
      const p = (t * 0.8) % 1; const tg = ctx.createLinearGradient(0, ry, 0, ry * 2.6); tg.addColorStop(0, 'rgba(150,215,255,0.95)'); tg.addColorStop(1, 'rgba(150,215,255,0.5)');
      ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(side * rx * 0.3, ry * 0.8); ctx.quadraticCurveTo(side * rx * 0.9, ry * 1.8, side * rx * 0.6, ry * 2.3 + p * 1.6); ctx.quadraticCurveTo(side * rx * 0.1, ry * 1.8, side * rx * -0.1, ry * 0.9); ctx.fill();
    }
    else if (mode === 'wide') {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.1, ry * 1.12, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2a2329'; ctx.lineWidth = 0.9; ctx.stroke();
      const j = Math.sin(t * 34) * 0.25;
      ctx.fillStyle = cc.iris[1]; ctx.beginPath(); ctx.arc(j, 0.3, 2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#17141a'; ctx.beginPath(); ctx.arc(j, 0.3, 1.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(j - 0.6, -0.4, 0.55, 0, TAU); ctx.fill();
    } else {
      ctx.strokeStyle = '#2a2329'; ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
      if (mode === 'smile') { ctx.beginPath(); ctx.moveTo(-rx, 1.2); ctx.quadraticCurveTo(0, -4, rx, 1.2); ctx.stroke(); }
      else if (mode === 'squint') { ctx.beginPath(); ctx.moveTo(-side * rx, -2.4); ctx.lineTo(side * rx * 0.7, 0); ctx.lineTo(-side * rx, 2.4); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(-rx, 0); ctx.quadraticCurveTo(0, 2.6, rx, 0); ctx.stroke(); }
    }
    ctx.restore();
  }
  function brow(ctx, x, y, side, e, cc, kx) {
    // thick rounded bar — default sits low & slanted (grumpy-smug), the ref "attitude" brow
    let a = 0.32 * side, dy = 0;
    if ((e.brow || 0) > 0.3) { a = 0.05 * side; dy = -e.brow * 1.3; }
    if (e.brow < 0) { a = 0.55 * side; dy = 0.6; }
    if (e.browWorry) { a = -0.42 * side; dy = -1.2; }
    if (e.browSmug) { if (side > 0) { a = -0.08; dy = -1.8; } else { a = 0.42 * side; dy = 0.2; } }
    ctx.save(); ctx.translate(x, y + dy); ctx.rotate(a); ctx.scale(kx, 1);
    ctx.fillStyle = cc.brow; K.rrect(ctx, -3.6, -1.05, 7.2, 2.1, 1.05); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; K.rrect(ctx, -3, -0.9, 5, 0.6, 0.3); ctx.fill();
    ctx.restore();
  }
  function face(ctx, G, cc, e, t, o, R) {
    const cx = G.fcx, k = G.kx, cy = G.top + G.h * 0.5 + 0.5;
    const look = R.yaw * 1.2;
    const bl = K.blink(t, o.seed || 0);
    const ex = 9.6 * k;
    if (k < 0.4) { // profile: one eye near the front edge, nose bump past the silhouette
      const px = cx - 6;
      ctx.fillStyle = cc.base; ctx.beginPath(); ctx.ellipse(cx + 0.5, cy + 3, 3.2, 3, 0, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(cx + 1, cy + 3.5, 0, cx + 1, cy + 3.5, 3.4); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(80,60,90,0.12)'); ctx.fillStyle = g; ctx.fill();
      ctx.fillStyle = cc.nose; ctx.beginPath(); ctx.ellipse(cx + 2.8, cy + 1.6, 1, 0.8, 0, 0, TAU); ctx.fill();
      eye(ctx, px, cy - 2.6, 0.5, e.eye, 1, cc, t, 1.6, bl);
      brow(ctx, px, cy - 9.2, 1, e, cc, 0.55);
      ctx.strokeStyle = cc.whisk; ctx.lineWidth = 0.55; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(cx, cy + 3 + i * 1.6); ctx.quadraticCurveTo(cx + 6, cy + 2 + i * 2.2, cx + 11, cy + 2.6 + i * 3.6); ctx.stroke(); }
      return;
    }
    // blush
    for (const s of [-1, 1]) { const g = ctx.createRadialGradient(cx + s * 12 * k, cy + 4.5, 0, cx + s * 12 * k, cy + 4.5, 4.5); g.addColorStop(0, `rgba(255,130,140,${0.45 * (e.blush || 0.9)})`); g.addColorStop(1, 'rgba(255,130,140,0)'); ctx.fillStyle = g; ctx.fillRect(cx + s * 12 * k - 5, cy, 10, 9); }
    if (k > 0.25) eye(ctx, cx - ex, cy - 2.6, k * (1 - R.yaw * 0.2), e.eye, -1, cc, t, look, bl);
    eye(ctx, cx + ex, cy - 2.6, k, e.eye, 1, cc, t, look, bl);
    if (k > 0.25) brow(ctx, cx - ex, cy - 9.2, -1, e, cc, k);
    brow(ctx, cx + ex, cy - 9.2, 1, e, cc, k);
    // muzzle: tiny clay bumps + nose
    for (const s of [-1, 1]) { const g = ctx.createRadialGradient(cx + s * 2.2 * k - 0.5, cy + 3.2, 0, cx + s * 2.2 * k, cy + 3.8, 3.4); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + s * 2.2 * k, cy + 3.8, 3.4, 0, TAU); ctx.fill(); }
    ctx.fillStyle = cc.nose; ctx.beginPath(); ctx.moveTo(cx - 1.4 * k, cy + 1.3); ctx.quadraticCurveTo(cx, cy + 0.8, cx + 1.4 * k, cy + 1.3); ctx.quadraticCurveTo(cx, cy + 3, cx - 1.4 * k, cy + 1.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(cx - 0.4, cy + 1.3, 0.5, 0.25, 0, 0, TAU); ctx.fill();
    K.mouth(ctx, e.mouth, cx, cy + 3.3, 0.72, { mouth: cc.dark ? '#f1e6ea' : '#3a2f38', mouthIn: '#8a3346', tongue: '#ff8a9a', mouthW: 0.95 }, t);
    // whiskers past the silhouette
    ctx.strokeStyle = cc.whisk; ctx.lineWidth = 0.55; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { if (s < 0 && k < 0.35) continue; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(cx + s * 6 * k, cy + 3 + i * 1.6); ctx.quadraticCurveTo(cx + s * 14 * k, cy + 2 + i * 2.2, cx + s * (22 * k + 4), cy + 2.6 + i * 3.6); ctx.stroke(); } }
  }

  /* ---------- accessories (stack) ---------- */
  function stack(ctx, G, of, t, R, e) {
    let y = G.top - T + 1.5, cx = G.fcx - G.sw * 0.12 + (R.back ? 0 : 0);
    const bob = (i) => Math.sin(t * 3 - i * 0.7) * 0.5 * (i + 1) * (R.hopK || 0.3);
    for (let i = 0; i < of.stack.length; i++) {
      const it = of.stack[i], b = bob(i);
      if (it === 'beanie' || it === 'pompom') {
        const w = 17, h = 9.5, col = it === 'beanie' ? '#2f4f7a' : '#f4efe6';
        ao(ctx, cx, y, w * 0.55, 3, 0.3);
        const p = () => { ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.bezierCurveTo(cx - w / 2, y - h * 1.15 + b, cx + w / 2, y - h * 1.15 + b, cx + w / 2, y); ctx.closePath(); };
        clay(ctx, p, { x: cx, y: y - h * 0.5, rx: w / 2, ry: h * 0.6 }, col, { inner: c => {
          c.strokeStyle = it === 'beanie' ? 'rgba(255,255,255,0.12)' : 'rgba(220,80,70,0.75)'; c.lineWidth = it === 'beanie' ? 0.8 : 1.6;
          if (it === 'beanie') for (let j = -3; j <= 3; j++) { c.beginPath(); c.moveTo(cx + j * 2.4, y); c.lineTo(cx + j * 2.1, y - h); c.stroke(); }
          else for (const yy of [y - 4, y - 7.5]) { c.beginPath(); c.moveTo(cx - w, yy); c.lineTo(cx + w, yy); c.stroke(); }
        } });
        // cuff
        const cuff = () => K.rrect(ctx, cx - w / 2 - 1, y - 3.6, w + 2, 4.4, 2.2);
        clay(ctx, cuff, { x: cx, y: y - 1.4, rx: w / 2, ry: 2.2 }, it === 'beanie' ? '#3a5f8f' : '#d9574c', { spec: false });
        y -= h * 0.95;
        if (it === 'pompom') { const pb = Math.sin(t * 4) * 0.7; clay(ctx, () => K.ell(ctx, cx + pb, y - 2.5 + b, 3.8, 3.6), { x: cx, y: y - 2.5, rx: 3.8, ry: 3.6 }, '#d9574c'); y -= 6; }
      } else if (it === 'straw') {
        ao(ctx, cx, y, 18, 3, 0.25);
        clay(ctx, () => K.ell(ctx, cx, y - 1, 19, 3.6), { x: cx, y: y - 1, rx: 19, ry: 3.6 }, '#e8c27a', { spec: false, inner: c => { c.strokeStyle = 'rgba(160,110,40,0.35)'; c.lineWidth = 0.5; for (let j = 0; j < 3; j++) { c.beginPath(); c.ellipse(cx, y - 1, 8 + j * 3.6, 1.6 + j * 0.6, 0, 0, TAU); c.stroke(); } } });
        const p = () => K.rrect(ctx, cx - 9, y - 10 + b, 18, 9.5, 5);
        clay(ctx, p, { x: cx, y: y - 5, rx: 9, ry: 5 }, '#efcf8a');
        ctx.fillStyle = '#e0574a'; ctx.fillRect(cx - 9, y - 4.2 + b * 0.5, 18, 2.4);
        y -= 10;
      } else if (it === 'shades') {
        y += 1;
        for (const s of [-1, 1]) { ctx.fillStyle = '#1e2a3a'; ctx.beginPath(); ctx.ellipse(cx + s * 4.2, y - 1.5 + b, 3.4, 2.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(140,220,255,0.6)'; ctx.beginPath(); ctx.ellipse(cx + s * 4.2 - 1, y - 2.4 + b, 1.2, 0.6, -0.4, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = '#1e2a3a'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(cx - 1, y - 2 + b); ctx.lineTo(cx + 1, y - 2 + b); ctx.stroke();
        y -= 3;
      } else if (it === 'star') {
        const sx = cx + 6, sy = y - 3 + b;
        ao(ctx, sx, y + 0.5, 5, 1.6, 0.3);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(0.3 + Math.sin(t * 2) * 0.08);
        const p = () => { ctx.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? 2.2 : 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); };
        clay(ctx, p, { x: 0, y: 0, rx: 5, ry: 5 }, '#ff8a6b', { inner: c => { c.fillStyle = 'rgba(255,255,255,0.6)'; for (let j = 0; j < 5; j++) { const a = -Math.PI / 2 + j * TAU / 5; c.beginPath(); c.arc(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.45, 0, TAU); c.fill(); } } });
        ctx.restore();
      } else if (it === 'goldfish') {
        const fx = cx + 1, fy = y - 3.6 + b;
        ao(ctx, fx, y + 0.3, 8, 2, 0.32);
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.sin(t * 2.4) * 0.06);
        // clay goldfish lying on the hat: body, double tail, big eye
        const tail = () => { ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-10, -6 + Math.sin(t * 5), -11.5, -4); ctx.quadraticCurveTo(-9, 0, -11.5, 4); ctx.quadraticCurveTo(-10, 5, -5, 0.5); ctx.closePath(); };
        clay(ctx, tail, { x: -8, y: 0, rx: 4, ry: 5 }, '#ffa060', { spec: false });
        clay(ctx, () => K.ell(ctx, 0, 0, 6.6, 4.4), { x: 0, y: 0, rx: 6.6, ry: 4.4 }, '#ff7d3a');
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(3, -1, 1.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#1b1720'; ctx.beginPath(); ctx.arc(3.3, -0.9, 0.9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(3, -1.3, 0.35, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#c4502a'; ctx.lineWidth = 0.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(5.2, 1, 0.9, 0.3, 2.2); ctx.stroke();
        ctx.restore();
        // a bubble from the fish
        const p = (t * 0.6) % 1; ctx.globalAlpha = 1 - p; ctx.strokeStyle = 'rgba(160,220,255,0.9)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(fx + 7 + p * 2, fy - 4 - p * 10, 1 + p, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        y -= 8;
      } else if (it === 'snow') {
        const sx = G.fcx + G.fw * 0.36, sy = G.top + 3;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.3); ctx.strokeStyle = '#8fd0ff'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
        for (let j = 0; j < 3; j++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-3.2, 0); ctx.lineTo(3.2, 0); ctx.stroke(); }
        ctx.restore();
      }
    }
  }
  function scarf(ctx, G, t) {
    const y = G.top + G.h * 0.78;
    const p = () => K.rrect(ctx, G.x0 - 1, y - 2.8, G.tw + 2, 6.4, 3.2);
    clay(ctx, p, { x: G.x0 + G.tw / 2, y, rx: G.tw / 2, ry: 3.2 }, '#3f9c94', { spec: false, inner: c => { c.fillStyle = 'rgba(255,255,255,0.7)'; for (let x = G.x0 + 2; x < G.x0 + G.tw; x += 5) c.fillRect(x, y - 2.8, 1.6, 6.4); } });
    const tx = G.xf + 4, sw = Math.sin(t * 2) * 0.6;
    const q = () => K.rrect(ctx, tx - 2.6 + sw, y + 1, 5.2, 10, 2.4);
    clay(ctx, q, { x: tx, y: y + 6, rx: 2.6, ry: 5 }, '#3f9c94', { spec: false, inner: c => { c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(tx - 3 + sw, y + 4, 6, 1.4); c.fillRect(tx - 3 + sw, y + 7.4, 6, 1.4); } });
  }

  /* ---------- brass dive box ---------- */
  function diveBox(ctx, G, cc, e, t, o, R) {
    const pad = 3, y0 = G.top - T - pad - 2, hh = G.h + T + pad * 2 + 2, x0 = G.x0 - pad, tw = G.tw + pad * 2;
    // ear domes
    for (const s of [-1, 1]) { const x = G.fcx + s * W * 0.3 * G.kx - G.sw * 0.1; clay(ctx, () => K.ell(ctx, x, y0 + 1, 5.4, 5), { x, y: y0 + 1, rx: 5.4, ry: 5 }, '#e3ac48', { hi: 0.55, lo: 0.45, shadow: '#5a3410' }); }
    // valve
    clay(ctx, () => K.rrect(ctx, G.fcx - 2.5, y0 - 5.5, 5, 6, 1.4), { x: G.fcx, y: y0 - 2.5, rx: 2.5, ry: 3 }, '#e3ac48', { lo: 0.45, shadow: '#5a3410' });
    const box = () => K.rrect(ctx, x0, y0, tw, hh, 12);
    clay(ctx, box, { x: x0 + tw * 0.5, y: y0 + hh * 0.5, rx: tw / 2, ry: hh / 2 }, '#e0a640', { hi: 0.55, lo: 0.5, shadow: '#4a2a0c', rimA: 0.6, spec: true });
    // rivets at the corners + band
    ctx.fillStyle = '#8a5a1c';
    for (const [rx, ry] of [[x0 + 4, y0 + 4], [x0 + tw - 4, y0 + 4], [x0 + 4, y0 + hh - 4], [x0 + tw - 4, y0 + hh - 4]]) { ctx.beginPath(); ctx.arc(rx, ry, 1.1, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,240,190,0.8)'; ctx.beginPath(); ctx.arc(rx - 0.3, ry - 0.3, 0.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a5a1c'; }
    // porthole with the face
    const pr = 12.2 * Math.max(0.6, G.kx), px = G.fcx, py = G.top + G.h * 0.5 - 1;
    ctx.save(); K.ell(ctx, px, py, pr, 12.2); ctx.clip();
    ctx.fillStyle = cc.base; ctx.fillRect(px - 20, py - 20, 40, 40);
    face(ctx, G, cc, e, t, o, R);
    const g = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(0.45, 'rgba(150,220,240,0.1)'); g.addColorStop(1, 'rgba(30,110,150,0.3)');
    ctx.fillStyle = g; ctx.fillRect(px - 20, py - 20, 40, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(px - pr * 0.45, py - 5, 1.4, 4.6, 0.6, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.lineWidth = 3; const rg = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr); rg.addColorStop(0, '#fff0b0'); rg.addColorStop(0.5, '#d9993a'); rg.addColorStop(1, '#7a4a14');
    ctx.strokeStyle = rg; K.ell(ctx, px, py, pr + 1, 13.2); ctx.stroke();
  }

  /* ---------- legs / paws / tail ---------- */
  function leg(ctx, x, yb, lift, col, cc, front, t) {
    const w = 7.6, h = LEG + 2.5;
    const p = () => K.rrect(ctx, x - w / 2, yb - h - lift, w, h, 3.6);
    clay(ctx, p, { x, y: yb - h / 2 - lift, rx: w / 2, ry: h / 2 }, col, { spec: false, lo: front ? 0.25 : 0.4 });
    if (front) { ctx.fillStyle = 'rgba(80,50,60,0.35)'; ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(80,50,60,0.4)'; ctx.beginPath(); ctx.moveTo(x - 1.2, yb - lift - 2.4); ctx.lineTo(x - 1.2, yb - lift - 0.4); ctx.moveTo(x + 1.2, yb - lift - 2.4); ctx.lineTo(x + 1.2, yb - lift - 0.4); ctx.stroke(); }
  }
  function pawNub(ctx, from0, to, cc) {
    const dx = to.x - from0.x, dy = to.y - from0.y, L = Math.hypot(dx, dy) || 1, m = Math.min(L, 8);
    const from = { x: to.x - dx / L * m, y: to.y - dy / L * m };
    K.tube(ctx, [from, to], 6.6, { base: K.mix(cc.base, '#6a5a80', 0.12), lw: 0 });
    K.tube(ctx, [from, to], 4.6, { base: cc.base, lw: 0 });
    clay(ctx, () => K.ell(ctx, to.x, to.y, 4.2, 3.8), { x: to.x, y: to.y, rx: 4.2, ry: 3.8 }, cc.base, { spec: true, lo: 0.3 });
  }
  function tail(ctx, G, cc, t, R) {
    const sw = Math.sin(t * 1.8) * 1.6 * (R.walk ? 1.6 : 1);
    let bx, by;
    if (R.back) { bx = G.fcx; by = G.top + 6; }
    else { bx = G.xs + Math.max(3, G.sw * 0.2) + 2; by = G.top + 5; }
    const pts = R.swim ? [{ x: G.x0 + 2, y: G.top + G.h * 0.5 }, { x: G.x0 - 8, y: G.top + G.h * 0.5 + sw }, { x: G.x0 - 14, y: G.top + G.h * 0.4 - sw }, { x: G.x0 - 19, y: G.top + G.h * 0.5 + sw * 1.5 }]
      : [{ x: bx, y: by }, { x: bx - 4, y: by - 9 }, { x: bx - 1 + sw, y: by - 18 }, { x: bx + 5 + sw, y: by - 16 }];
    const tcol = cc.patches.find(p => p[1] === 'side') ? '#3a3436' : cc.base;
    K.tube(ctx, pts, 6.2, { base: K.mix(tcol, '#5a4a70', 0.25), lw: 0 });
    K.tube(ctx, pts, 4.6, { base: tcol, lw: 0, hi: 'rgba(255,255,255,0.35)' });
  }

  /* ---------- whole toy ---------- */
  function render(ctx, R, o) {
    const cc = COATS[o.coat] || COATS.calico, of = OUTFITS[o.outfit] || OUTFITS.beanie, t = o.t || 0;
    const pose = o.pose || 'sit';
    const e = { ...(K.EXPR[R.expr] || K.EXPR.neutral) };
    const sitting = pose === 'fish' || pose === 'cast' || pose === 'reel';
    const h = R.lying ? H - 6 : H;
    const G = geo(R.yaw, R.back, h);
    const lift = R.hop || 0;
    const rot = R.swim ? 0.12 + (o.pitch || 0) * 0.6 : sitting ? R.body.rot * 0.5 - 0.04 : R.walk ? Math.sin(t * 7.5) * 0.06 : R.lying ? 0 : 0;
    const br = R.swim ? Math.sin(t * 5) * 1 : Math.sin(t * 2.2) * 0.35;
    const sq = R.lying ? { x: 1.12, y: 1 } : { x: 1 - br * 0.006, y: 1 + br * 0.012 };
    if (!R.swim && !o.noShadow) { K.groundShadow(ctx, 0, 0.5, G.tw * 0.62 + 4, 0.26 - lift * 0.01); ao(ctx, 0, -0.5, G.tw * 0.45, 2.2, 0.25); }
    ctx.save();
    const dy = R.swim ? -6 : sitting ? LEG - 1 : R.lying ? LEG : -lift;
    ctx.translate(0, dy);
    ctx.translate(0, -LEG); ctx.rotate(rot); ctx.scale(sq.x, sq.y); ctx.translate(0, LEG);
    // legs behind (side face) and tail
    const legCol = cc.dark ? cc.base : K.mix(cc.base, '#efe6dc', 0.4);
    const ph = t * 7.5;
    const L = (i) => R.walk ? Math.max(0, Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0))) * 2.6 : R.swim ? 0 : 0;
    if (!R.back) tail(ctx, G, cc, t, R);
    if (!sitting && !R.lying) {
      if (G.sw > 3 || R.back) { leg(ctx, G.xs + G.sw * 0.3 + 3, -0.2, L(2), K.mix(legCol, '#6a5a80', 0.18), cc, false, t); }
      if (R.swim) { for (let i = 0; i < 2; i++) { const k = Math.sin(t * 6 + i * 2); leg(ctx, G.xs + 6 + i * 8, 2 + k * 2, 0, K.mix(legCol, '#6a5a80', 0.12), cc, false, t); } }
    }
    if (R.gear === 'box') {
      diveBox(ctx, G, cc, e, t, o, R);
    } else {
      block(ctx, G, cc, R, t);
      // ears on the top face
      for (const s of [-1, 1]) { const x = R.back ? s * W * 0.34 : G.fcx + s * W * 0.36 * G.kx - G.sw * 0.12; if (!R.back && s < 0 && G.kx < 0.25) continue; ear(ctx, x, G.top - T + 2, s, cc, G.kx, R); }
      if (!R.back) face(ctx, G, cc, e, t, o, R);
      else { // back: calico back + a little seam + tail in front
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(G.fcx - 8, G.top + 4, 8, 3, -0.2, 0, TAU); ctx.fill();
        tail(ctx, G, cc, t, R);
      }
      if (of.scarf && !R.lying) scarf(ctx, G, t);
      R.hopK = R.hop ? 1 : 0.3;
      if (!R.lying) stack(ctx, G, of, t, R, e);
    }
    // front legs
    if (!R.lying && !R.swim) {
      const fl = [G.fcx - W * 0.27 * G.kx, G.fcx + W * 0.27 * G.kx];
      if (sitting) { for (const x of fl) clay(ctx, () => K.ell(ctx, x + 4, -0.6, 4.6, 3), { x: x + 4, y: -0.6, rx: 4.6, ry: 3 }, legCol, { spec: false }); }
      else { leg(ctx, fl[0], -0.2, L(0), legCol, cc, true, t); leg(ctx, fl[1], -0.2, L(1), legCol, cc, true, t); }
    }
    if (R.swim) { for (let i = 0; i < 2; i++) { const k = Math.sin(t * 6 + i * 2 + 1); leg(ctx, G.fcx - 6 + i * 10, 2 + k * 2, 0, legCol, cc, true, t); } }
    if (R.lying) { for (const x of [G.fcx + 6, G.fcx + 14]) clay(ctx, () => K.ell(ctx, x, -LEG - 1, 4, 2.8), { x, y: -LEG - 1, rx: 4, ry: 2.8 }, legCol, { spec: false }); }
    ctx.restore();
    // paws reaching for the rod / fish (in world space; the rig gives targets)
    const usePaws = sitting || pose === 'hold';
    R.head = { x: G.fcx * 0.6, y: G.top - 4 + dy, rot: 0 };
    if (usePaws) {
      const shy = G.top + G.h * 0.72 + dy;
      if (o.beforeNear) o.beforeNear(ctx, R);
      pawNub(ctx, { x: G.fcx + G.fw * 0.18, y: shy }, R.paw[1], cc);
      pawNub(ctx, { x: G.fcx + G.fw * 0.36, y: shy + 1 }, R.paw[0], cc);
    } else if (o.beforeNear) o.beforeNear(ctx, R);
    if (o.after) o.after(ctx, R);
    if (!o.noFx) K.fx(ctx, e.fx, G.fcx + 4, G.top + dy + 8, 17, t, '#2a2329');
  }

  function rig(o) {
    const pose = o.pose || 'sit';
    let R;
    if (pose === 'sit' || pose === 'walk' || pose === 'swim' || pose === 'sleep') {
      R = K.build(A, { ...o, pose: pose === 'swim' ? 'swim' : pose === 'sleep' ? 'sleep' : pose === 'walk' ? 'walk' : 'sit' });
      R.yaw = o.back ? 0 : (o.yaw ?? (pose === 'walk' ? 0.55 : pose === 'swim' ? 0.5 : pose === 'sleep' ? 0.4 : 0.4));
      R.walk = pose === 'walk';
      if (pose === 'swim') R.gear = 'box';
    } else {
      R = K.build(A, { ...o });
      R.yaw = o.yaw ?? 0.5;
      if (pose === 'hold') { R.hop = Math.abs(Math.sin((o.t || 0) * 4.2)) * 7; R.fishAt = { x: 29, y: -40 - R.hop, rot: -1.35 + Math.sin((o.t || 0) * 9) * 0.12 }; R.paw = [{ x: 27, y: -30 - R.hop }, { x: 27.5, y: -30.5 - R.hop }]; }
    }
    return R;
  }

  K.register('a3', {
    id: 'a3', A, COATS, OUTFITS, headW: 44, tall: 62, swimCY: -24,
    draw(ctx, o) { const R = rig(o); K.props(ctx, R, o, render); },
    bust(ctx, o) {
      // the cube IS the head: draw the whole toy, front-ish, filling the frame
      ctx.save(); ctx.translate(0, 27); ctx.scale(1.02, 1.02);
      const R = rig({ ...o, pose: 'sit', yaw: o.yaw ?? 0.12 });
      R.expr = o.expr || 'neutral';
      render(ctx, R, { ...o, pose: 'sit', noShadow: false });
      ctx.restore();
    },
  });
})();
