'use strict';
/* 团子 round-2 prototypes — shared core (procedural canvas only).
   Local space = the game's: 1 unit = 1 px at scale 1, origin on the ground under the cat, facing right,
   sitting cat ≈ 64 units tall.  Each direction (a1/a2/a3) registers a skin in Cats2.skins. */
const Cats2 = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => (u = clamp(u, 0, 1), u * u * (3 - 2 * u));
  const easeOut = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3);

  /* ---------- colour ---------- */
  const _rgbC = {};
  function rgb(h) {
    if (_rgbC[h]) return _rgbC[h];
    let s = h.replace('#', ''); if (s.length === 3) s = s.split('').map(c => c + c).join('');
    return (_rgbC[h] = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]);
  }
  function mix(a, b, u) { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], u)).toString(16).padStart(2, '0')).join(''); }
  function rgba(h, a) { const A = rgb(h); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; }

  /* ---------- geometry ---------- */
  function rotP(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; }
  /** point in "body space" (offset from body centre, rotated with the body) */
  function bp(R, dx, dy) { const p = rotP(dx * (R.body.sx || 1), dy * (R.body.sy || 1), R.body.rot); return { x: R.body.x + p.x, y: R.body.y + p.y }; }

  /** Ellipse path */
  function ell(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU); }
  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /** Inked, shaded shape.
   *  path(ctx) builds the path (must call beginPath).  bb = {x,y,rx,ry} rough bounds for gradients.
   *  f = { base, light, dark, ink, lw, off:[dx,dy] (ink hull offset → heavier bottom-right line),
   *        cel: colour (hard crescent shadow, A2), celOff, rim: colour (cool bounce light on the shadow side),
   *        flat: true (no gradient), ao: true }  */
  function shape(ctx, path, bb, f) {
    const lw = f.lw ?? 1.1;
    if (lw > 0 && f.ink) {
      ctx.save();
      const ox = f.off ? f.off[0] : lw * 0.35, oy = f.off ? f.off[1] : lw * 0.6;
      ctx.translate(bb.x + ox, bb.y + oy);
      ctx.scale((bb.rx + lw) / bb.rx, (bb.ry + lw) / bb.ry);
      ctx.translate(-bb.x, -bb.y);
      path(ctx); ctx.fillStyle = f.ink; ctx.fill();
      ctx.restore();
    }
    path(ctx);
    let fill = f.base;
    if (!f.flat && f.light) {
      const g = ctx.createRadialGradient(bb.x - bb.rx * 0.38, bb.y - bb.ry * 0.5, Math.max(bb.rx, bb.ry) * 0.05, bb.x - bb.rx * 0.1, bb.y - bb.ry * 0.1, Math.max(bb.rx, bb.ry) * 1.25);
      g.addColorStop(0, f.light); g.addColorStop(0.5, f.base); g.addColorStop(1, f.dark || f.base);
      fill = g;
    }
    ctx.fillStyle = fill; ctx.fill();
    if (f.cel || f.rim || f.ao || f.inner) {
      ctx.save(); path(ctx); ctx.clip();
      if (f.cel) { // hard-edged crescent shadow on the bottom-right
        ctx.fillStyle = f.cel; ctx.fillRect(bb.x - bb.rx * 1.5, bb.y - bb.ry * 1.5, bb.rx * 3, bb.ry * 3);
        const co = f.celOff || [-0.16, -0.2];
        ctx.save(); ctx.translate(bb.rx * co[0], bb.ry * co[1]); path(ctx); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
      }
      if (f.rim) { // thin cool rim on the shadow side
        const g = ctx.createLinearGradient(bb.x - bb.rx * 0.2, bb.y - bb.ry * 0.2, bb.x + bb.rx, bb.y + bb.ry);
        g.addColorStop(0, rgba(f.rim, 0)); g.addColorStop(0.55, rgba(f.rim, 0)); g.addColorStop(1, rgba(f.rim, 0.95));
        path(ctx); ctx.strokeStyle = g; ctx.lineWidth = (f.rimW || 1.6) * 2; ctx.stroke();
      }
      if (f.inner) f.inner(ctx);
      ctx.restore();
    }
  }

  /** Inked tube (limb / sleeve / tail) along a polyline/curve. pts: 2–4 points. */
  function tube(ctx, pts, w, f) {
    const path = () => {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 2) ctx.lineTo(pts[1].x, pts[1].y);
      else if (pts.length === 3) ctx.quadraticCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
      else ctx.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const lw = f.lw ?? 1.1;
    if (lw > 0 && f.ink) {
      ctx.save(); ctx.translate(lw * 0.3, lw * 0.5); path(); ctx.strokeStyle = f.ink; ctx.lineWidth = w + lw * 2; ctx.stroke(); ctx.restore();
    }
    path(); ctx.strokeStyle = f.base; ctx.lineWidth = w; ctx.stroke();
    if (f.shade) { ctx.save(); ctx.translate(w * 0.18, w * 0.22); path(); ctx.strokeStyle = f.shade; ctx.lineWidth = w * 0.45; ctx.stroke(); ctx.restore();
      path(); ctx.strokeStyle = 'rgba(0,0,0,0)'; }
    if (f.hi) { ctx.save(); ctx.translate(-w * 0.18, -w * 0.2); path(); ctx.strokeStyle = f.hi; ctx.lineWidth = w * 0.28; ctx.stroke(); ctx.restore(); }
  }

  /** soft ground shadow */
  function groundShadow(ctx, x, y, rx, a = 0.22) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, `rgba(20,24,48,${a})`); g.addColorStop(0.7, `rgba(20,24,48,${a * 0.5})`); g.addColorStop(1, 'rgba(20,24,48,0)');
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.28); ctx.translate(-x, -y);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, TAU); ctx.fill(); ctx.restore();
  }

  /* ---------- expressions ---------- */
  // eye: open | smile | wide | focus | sleepy | teary | smug | closed | squint
  const EXPR = {
    neutral: { eye: 'open', brow: 0, mouth: 'w' },
    happy: { eye: 'smile', brow: 0.6, mouth: 'open', blush: 1.3, fx: ['sparkle'] },
    surprised: { eye: 'wide', brow: 1.4, mouth: 'o', fx: ['exclaim'] },
    serious: { eye: 'focus', brow: -1, mouth: 'grit', fx: ['sweat'] },
    sleepy: { eye: 'sleepy', brow: -0.2, mouth: 'small', fx: ['zz'] },
    sad: { eye: 'teary', brow: 1, browWorry: 1, mouth: 'wobble', blush: 1.2, fx: ['tear'] },
    smug: { eye: 'smug', brow: 0.4, browSmug: 1, mouth: 'smirk', blush: 1, fx: ['sparkle2'] },
    sleep: { eye: 'closed', brow: 0, mouth: 'w', fx: ['zzz'] },
    yawn: { eye: 'squint', brow: 0.3, mouth: 'yawn' },
  };
  const EXPR_LABEL = { happy: '开心', surprised: '惊讶（咬钩了！）', serious: '认真（拉鱼）', sleepy: '困', sad: '委屈', smug: '得意' };

  /** blink: 0 = open, 1 = shut */
  function blink(t, seed = 0) { const p = (t + seed * 1.7) % 3.9; return p < 0.12 ? Math.sin(p / 0.12 * Math.PI) : 0; }

  /** Mouths, drawn at (x,y) in head space, s = size unit (≈1 at headR 17). */
  function mouth(ctx, kind, x, y, s, C, t = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = C.mouth; ctx.lineWidth = C.mouthW || 0.9;
    const w = (a, b) => { ctx.beginPath(); ctx.moveTo(-2.6, -0.4); ctx.quadraticCurveTo(-1.3, 1.6 * a, 0, -0.3); ctx.quadraticCurveTo(1.3, 1.6 * b, 2.6, -0.4); ctx.stroke(); };
    if (kind === 'w') w(1, 1);
    else if (kind === 'smirk') { ctx.beginPath(); ctx.moveTo(-2.4, 0.1); ctx.quadraticCurveTo(-1.2, 1.4, 0, -0.2); ctx.quadraticCurveTo(1.6, 1.0, 3.2, -1.2); ctx.stroke();
      ctx.fillStyle = C.tongue; ctx.beginPath(); ctx.ellipse(0.9, 1.0, 0.9, 1.0, 0, 0, Math.PI); ctx.fill(); }
    else if (kind === 'open' || kind === 'yawn') {
      const big = kind === 'yawn' ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(-3 * big, -0.6); ctx.quadraticCurveTo(0, -1.4, 3 * big, -0.6); ctx.quadraticCurveTo(2.6 * big, 4.6 * big, 0, 4.8 * big); ctx.quadraticCurveTo(-2.6 * big, 4.6 * big, -3 * big, -0.6); ctx.closePath();
      ctx.fillStyle = C.mouthIn; ctx.fill(); ctx.save(); ctx.clip();
      ctx.fillStyle = C.tongue; ctx.beginPath(); ctx.ellipse(0, 4.6 * big, 2.4 * big, 2 * big, 0, 0, TAU); ctx.fill(); ctx.restore();
      ctx.stroke();
    } else if (kind === 'o') {
      ctx.beginPath(); ctx.ellipse(0, 1.3, 1.5, 1.9, 0, 0, TAU); ctx.fillStyle = C.mouthIn; ctx.fill(); ctx.stroke();
    } else if (kind === 'small') {
      ctx.beginPath(); ctx.ellipse(0, 0.8, 0.9, 0.8, 0, 0, TAU); ctx.fillStyle = C.mouthIn; ctx.fill(); ctx.stroke();
    } else if (kind === 'grit') {
      ctx.beginPath(); ctx.moveTo(-2.8, 0); ctx.lineTo(2.8, 0); ctx.lineTo(2.4, 1.9); ctx.lineTo(-2.4, 1.9); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
      ctx.lineWidth *= 0.6; ctx.beginPath(); ctx.moveTo(-2.6, 0.95); ctx.lineTo(2.6, 0.95); ctx.moveTo(-0.9, 0); ctx.lineTo(-0.9, 1.9); ctx.moveTo(0.9, 0); ctx.lineTo(0.9, 1.9); ctx.stroke();
    } else if (kind === 'wobble') {
      ctx.beginPath(); ctx.moveTo(-3, 1); for (let i = 1; i <= 6; i++) ctx.lineTo(-3 + i, 1 + (i % 2 ? -0.6 : 0.4)); ctx.stroke();
    } else if (kind === 'flat') { ctx.beginPath(); ctx.moveTo(-1.6, 0.5); ctx.lineTo(1.6, 0.5); ctx.stroke(); }
    ctx.restore();
  }

  /* ---------- FX (in head space or local space) ---------- */
  function star(ctx, x, y, r, col, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.28 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drop(ctx, x, y, r, col, line) {
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.8); ctx.bezierCurveTo(x + r * 1.1, y - r * 0.5, x + r, y + r, x, y + r); ctx.bezierCurveTo(x - r, y + r, x - r * 1.1, y - r * 0.5, x, y - r * 1.8);
    ctx.fillStyle = col; ctx.fill(); if (line) { ctx.strokeStyle = line; ctx.lineWidth = 0.6; ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.1, r * 0.22, r * 0.4, 0.3, 0, TAU); ctx.fill();
  }
  /** fx near a head: hx,hy head centre, R head radius */
  function fx(ctx, list, hx, hy, R, t, ink = '#3a2a3a') {
    for (const k of list || []) {
      if (k === 'sparkle' || k === 'sparkle2') {
        for (let i = 0; i < 3; i++) {
          const a = t * 2 + i * 2.1, p = (Math.sin(a) + 1) / 2;
          const x = hx + R * (1.05 + i * 0.12) * (i === 1 ? -1 : 1), y = hy - R * (0.9 - i * 0.35);
          star(ctx, x, y, R * (0.12 + 0.07 * p), k === 'sparkle2' ? '#ffd94a' : '#fff6b8', a * 0.3);
        }
      } else if (k === 'exclaim') {
        const j = Math.sin(t * 30) * R * 0.03;
        ctx.save(); ctx.translate(hx + R * 1.15 + j, hy - R * 1.25); ctx.rotate(0.18);
        ctx.fillStyle = '#ff5a4e'; ctx.strokeStyle = ink; ctx.lineWidth = R * 0.05;
        ctx.beginPath(); ctx.moveTo(-R * 0.1, -R * 0.42); ctx.lineTo(R * 0.12, -R * 0.42); ctx.lineTo(R * 0.05, R * 0.08); ctx.lineTo(-R * 0.04, R * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, R * 0.22, R * 0.075, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
        // shock lines
        ctx.strokeStyle = ink; ctx.lineWidth = R * 0.05; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) { const a = -2.3 + i * 0.4; ctx.beginPath(); ctx.moveTo(hx - R * 0.95 + Math.cos(a) * R * 0.1, hy - R * 0.85 + Math.sin(a) * R * 0.1); ctx.lineTo(hx - R * 0.95 + Math.cos(a) * R * 0.35, hy - R * 0.85 + Math.sin(a) * R * 0.35); ctx.stroke(); }
      } else if (k === 'sweat') {
        const p = (t * 0.9) % 1;
        drop(ctx, hx + R * 0.95, hy - R * 0.45 + p * R * 0.3, R * 0.12, '#9fe0ff', ink);
      } else if (k === 'tear') {
        // handled by eyes (streams); add a small floating drop
      } else if (k === 'zz' || k === 'zzz') {
        ctx.save(); ctx.fillStyle = '#8fb6e8'; ctx.strokeStyle = ink; ctx.lineWidth = R * 0.03;
        const n = k === 'zzz' ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const p = ((t * 0.5 + i / n) % 1), s = R * (0.18 + p * 0.16);
          const x = hx + R * (0.9 + p * 0.6), y = hy - R * (0.7 + p * 0.9);
          ctx.globalAlpha = Math.sin(p * Math.PI);
          ctx.font = `900 ${s * 1.8}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.strokeText('Z', x, y); ctx.fillText('Z', x, y);
        }
        ctx.restore();
      } else if (k === 'heart') {
        const p = (t * 0.7) % 1; ctx.save(); ctx.globalAlpha = Math.sin(p * Math.PI); heart(ctx, hx + R * 1.1, hy - R * (0.8 + p * 0.6), R * 0.18, '#ff6f91'); ctx.restore();
      }
    }
  }
  function heart(ctx, x, y, s, col) {
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); ctx.fillStyle = col; ctx.fill();
  }

  /* ---------- props: fish, rod, bubbles (game look: soft gradient vector fish, thin outline) ---------- */
  const FISH_COL = {
    carp: ['#ffcf73', '#f08a3c', '#c2562a'],
    blue: ['#bfe8ff', '#4fa3d9', '#2a5d93'],
    koi: ['#fff4ea', '#ff7a5c', '#d9442e'],
  };
  function fish(ctx, x, y, len, rot, kind = 'carp', t = 0, wig = 1) {
    const [c0, c1, c2] = FISH_COL[kind] || FISH_COL.carp;
    const h = len * 0.36, w = Math.sin(t * 14) * 0.25 * wig;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(c2, 0.9); ctx.lineWidth = Math.max(0.5, len * 0.03);
    // tail
    ctx.save(); ctx.translate(-len * 0.42, 0); ctx.rotate(w);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-len * 0.2, -h * 0.9, -len * 0.3, -h * 0.85); ctx.quadraticCurveTo(-len * 0.2, 0, -len * 0.3, h * 0.85); ctx.quadraticCurveTo(-len * 0.2, h * 0.9, 0, 0);
    ctx.fillStyle = c1; ctx.fill(); ctx.stroke(); ctx.restore();
    // dorsal fin
    ctx.beginPath(); ctx.moveTo(-len * 0.15, -h * 0.42); ctx.quadraticCurveTo(-len * 0.02, -h * 1.05, len * 0.12, -h * 0.45); ctx.closePath(); ctx.fillStyle = c1; ctx.fill(); ctx.stroke();
    // body
    const g = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5); g.addColorStop(0, c1); g.addColorStop(0.55, c0); g.addColorStop(1, '#fffaf0');
    ctx.beginPath(); ctx.moveTo(len * 0.5, 0); ctx.bezierCurveTo(len * 0.42, -h * 0.7, -len * 0.25, -h * 0.75, -len * 0.45, 0); ctx.bezierCurveTo(-len * 0.25, h * 0.7, len * 0.42, h * 0.62, len * 0.5, 0);
    ctx.fillStyle = g; ctx.fill(); ctx.stroke();
    // scales hint + gill + eye
    ctx.strokeStyle = rgba(c2, 0.35); ctx.lineWidth = len * 0.02;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-len * 0.12 + i * len * 0.11, -h * 0.05, h * 0.18, -1, 1); ctx.stroke(); }
    ctx.strokeStyle = rgba(c2, 0.7); ctx.beginPath(); ctx.arc(len * 0.22, 0, h * 0.38, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#1d2340'; ctx.beginPath(); ctx.arc(len * 0.33, -h * 0.1, len * 0.045, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * 0.34, -h * 0.13, len * 0.017, 0, TAU); ctx.fill();
    // pectoral fin
    ctx.save(); ctx.translate(len * 0.1, h * 0.15); ctx.rotate(0.5 + w * 0.6); ctx.beginPath(); ctx.ellipse(-len * 0.06, 0, len * 0.08, h * 0.13, 0, 0, TAU); ctx.fillStyle = rgba(c1, 0.85); ctx.fill(); ctx.restore();
    ctx.restore();
  }
  /** rod from butt (x,y) at angle a (rad, 0 = +x, negative up), length L, bend 0..1 (tip pulled down-right) */
  function rodGeom(x, y, a, L, bend = 0) {
    const tipA = a + bend * 0.9;
    const mid = { x: x + Math.cos(a) * L * 0.55, y: y + Math.sin(a) * L * 0.55 };
    const tip = { x: mid.x + Math.cos(tipA) * L * 0.45, y: mid.y + Math.sin(tipA) * L * 0.45 };
    return { butt: { x, y }, mid, tip, a };
  }
  function rod(ctx, G, s = 1, ink = '#3b2a22') {
    ctx.save(); ctx.lineCap = 'round';
    const { butt, mid, tip, a } = G;
    const c = { x: lerp(butt.x, mid.x, 1.35) * 1, y: lerp(butt.y, mid.y, 1.35) };
    // blank
    ctx.strokeStyle = ink; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.quadraticCurveTo(c.x, c.y, tip.x, tip.y); ctx.stroke();
    const g = ctx.createLinearGradient(butt.x, butt.y, tip.x, tip.y); g.addColorStop(0, '#9a5b34'); g.addColorStop(0.35, '#e6b26a'); g.addColorStop(1, '#f6dc9e');
    ctx.strokeStyle = g; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.quadraticCurveTo(c.x, c.y, tip.x, tip.y); ctx.stroke();
    // cork grip + reel
    const gx = butt.x + Math.cos(a) * 7, gy = butt.y + Math.sin(a) * 7;
    ctx.strokeStyle = ink; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.strokeStyle = '#c98b52'; ctx.lineWidth = 2.6 * s; ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.lineTo(gx, gy); ctx.stroke();
    const rx = butt.x + Math.cos(a) * 4 + Math.cos(a + Math.PI / 2) * 3.2, ry = butt.y + Math.sin(a) * 4 + Math.sin(a + Math.PI / 2) * 3.2;
    ctx.fillStyle = '#5c6f86'; ctx.strokeStyle = ink; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(rx, ry, 2.4, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b8c7d6'; ctx.beginPath(); ctx.arc(rx - 0.5, ry - 0.5, 1, 0, TAU); ctx.fill();
    ctx.restore();
    return { reel: { x: rx, y: ry } };
  }
  function line(ctx, from, to, sag = 0, col = 'rgba(255,255,255,0.85)') {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 + sag, to.x, to.y); ctx.stroke(); ctx.restore();
  }
  function bobber(ctx, x, y, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = '#3b2a22'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.6, Math.PI, TAU); ctx.fillStyle = '#ff5a4e'; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function bubbles(ctx, x, y, t, n = 4, s = 1) {
    ctx.save(); ctx.strokeStyle = 'rgba(230,250,255,0.9)'; ctx.lineWidth = 0.6 * s; ctx.fillStyle = 'rgba(220,245,255,0.18)';
    for (let i = 0; i < n; i++) {
      const p = (t * 0.55 + i / n) % 1;
      const bx = x + Math.sin(t * 3 + i * 2) * 2 * s, by = y - p * 30 * s, r = (0.9 + i % 3 * 0.6) * s * (0.6 + p * 0.6);
      ctx.globalAlpha = 1 - p * 0.8;
      ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- POSES → rig ----------
     The rig is shared by the soft-body directions (a1 raincoat, a2 hoodie). a3 (cube) builds its own.
     A = anatomy {bodyY, bodyRx, bodyRy, neck, headR, sh:[dx,dy], hip:[dx,dy], arm, leg} */
  function limbX(d, side, yaw, fwd) { return d * side * (1 - 0.72 * Math.abs(yaw)) + fwd * yaw; }

  function baseRig(A, o) {
    const yaw = o.back ? 0 : (o.yaw ?? 0.35);
    return { A, yaw, back: !!o.back, body: { x: 0, y: A.bodyY, rot: 0, sx: 1, sy: 1 }, head: { x: 0, y: 0, rot: 0 },
      sh: [], paw: [], hip: [], foot: [], tail: { swish: 0, lift: 0 }, expr: o.expr || 'neutral', props: [], gear: null,
      pawMode: ['rest', 'rest'], footMode: 'sit' };
  }
  function finishHead(R, dx = 0, dy = 0, rot = 0) {
    const n = bp(R, 0, R.A.neck);
    R.head = { x: n.x + dx, y: n.y + dy, rot: R.body.rot * 0.35 + rot };
  }
  const POSES = {
    sit(A, o) {
      const R = baseRig(A, o), t = o.t || 0, br = Math.sin(t * 2.2) * 0.5;
      R.body.y = A.bodyY + br * 0.25; R.body.sy = 1 + br * 0.008;
      finishHead(R, 0, br * 0.4, Math.sin(t * 0.8) * 0.035);
      const y = R.yaw;
      for (const s of [1, -1]) {
        const i = s > 0 ? 0 : 1;
        R.sh[i] = bp(R, limbX(A.sh[0], s, y, 1), A.sh[1]);
        R.paw[i] = { x: limbX(A.sh[0] * 0.55, s, y, 5) + (s < 0 ? y * -1.5 : 0), y: -A.paw - (s < 0 ? 0.5 : 0) };
        R.hip[i] = bp(R, limbX(A.hip[0], s, y, 0), A.hip[1]);
        R.foot[i] = { x: limbX(A.hip[0] * 1.1, s, y, 7) + (s < 0 ? -y * 2 : 0), y: 0 };
      }
      R.tail = { swish: Math.sin(t * 1.6) * 0.5, lift: 0.2 };
      return R;
    },
    walk(A, o) {
      const R = baseRig(A, { yaw: 0.8, ...o }), t = o.t || 0, ph = t * 7.5, y = R.yaw;
      const bob = Math.abs(Math.sin(ph)) * 1.6;
      R.body.y = A.bodyY - (A.standLift ?? 3.5) - bob; R.body.rot = 0.06;
      finishHead(R, 0.5, Math.sin(ph * 2) * 0.4, Math.sin(ph) * 0.04);
      for (const s of [1, -1]) {
        const i = s > 0 ? 0 : 1, sw = Math.sin(ph + (s > 0 ? 0 : Math.PI));
        R.sh[i] = bp(R, limbX(A.sh[0], s, y, 1), A.sh[1]);
        R.paw[i] = bp(R, limbX(A.sh[0] * 1.1, s, y, -sw * 6), A.sh[1] + A.arm * 0.9);
        R.hip[i] = bp(R, limbX(A.hip[0], s, y, 0), A.hip[1]);
        R.foot[i] = { x: limbX(A.hip[0], s, y, sw * 7), y: -Math.max(0, Math.cos(ph + (s > 0 ? 0 : Math.PI))) * 3 };
      }
      R.footMode = 'stand'; R.pawMode = ['swing', 'swing'];
      R.tail = { swish: Math.sin(ph * 0.5) * 0.4, lift: 0.6 };
      return R;
    },
    /** fishing: o.grip (local) = rod handle; o.tension 0..1; o.cast (0..1 cast phase) handled by caller via props */
    fish(A, o) {
      const R = baseRig(A, { yaw: 0.55, ...o }), t = o.t || 0, T = clamp(o.tension || 0, 0, 1), y = R.yaw;
      const br = Math.sin(t * 2.2) * 0.5, shake = T > 0.4 ? Math.sin(t * 40) * 0.4 * T : 0;
      R.body.rot = -0.22 * T + (o.lean || 0); R.body.y = A.bodyY + br * 0.25;
      R.body.x = shake;
      finishHead(R, 0.5 - T * 1.5, br * 0.4, -T * 0.08);
      const g = o.grip || { x: 18, y: -22 };
      for (const s of [1, -1]) {
        const i = s > 0 ? 0 : 1;
        R.sh[i] = bp(R, limbX(A.sh[0], s, y, 1), A.sh[1]);
        R.paw[i] = s > 0 ? { x: g.x, y: g.y } : { x: g.x + 4, y: g.y - 2.5 };
        R.hip[i] = bp(R, limbX(A.hip[0], s, y, 0), A.hip[1]);
        R.foot[i] = { x: limbX(A.hip[0] * 1.1, s, y, 8 + T * 3), y: 0 };
      }
      if (o.crank) { const c = t * 12; R.paw[0] = { x: o.crank.x + Math.cos(c) * 2.4, y: o.crank.y + Math.sin(c) * 2.4 }; }
      R.pawMode = ['grip', 'grip'];
      R.tail = { swish: Math.sin(t * (T > 0.3 ? 5 : 1.6)) * (0.3 + T * 0.4), lift: 0.2 + T * 0.6 };
      return R;
    },
    hold(A, o) { // celebrate: hop with the fish overhead
      const R = baseRig(A, { yaw: 0.15, ...o }), t = o.t || 0, y = R.yaw;
      const hop = Math.abs(Math.sin(t * 4.2)), up = hop * 7;
      R.body.y = A.bodyY - up; R.body.sy = 1 + (1 - hop) * 0.04 * (hop < 0.25 ? 1 : 0); R.body.rot = Math.sin(t * 2.1) * 0.05;
      finishHead(R, 0, -0.5, Math.sin(t * 2.1) * 0.08);
      for (const s of [1, -1]) {
        const i = s > 0 ? 0 : 1;
        R.sh[i] = bp(R, limbX(A.sh[0], s, y, 1), A.sh[1]);
        R.paw[i] = s > 0 ? { x: R.head.x + A.headR * 1.0, y: R.head.y + A.headR * 0.2 } : { x: R.head.x + A.headR * 1.42, y: R.head.y - A.headR * 0.55 };
        R.hip[i] = bp(R, limbX(A.hip[0], s, y, 0), A.hip[1]);
        R.foot[i] = { x: limbX(A.hip[0] * 1.1, s, y, 2), y: -up + hop * 1.5 };
      }
      R.footMode = 'stand'; R.pawMode = ['up', 'up'];
      R.tail = { swish: Math.sin(t * 6) * 0.6, lift: 1 };
      R.hop = up; R.fishAt = { x: R.head.x + A.headR * 1.3, y: R.head.y - A.headR * 0.25, rot: -1.25 + Math.sin(t * 9) * 0.1 };
      return R;
    },
    swim(A, o) {
      const R = baseRig(A, { yaw: 0.6, ...o }), t = o.t || 0, ph = t * 5, y = R.yaw;
      const pitch = o.pitch || 0;
      R.body.rot = 1.32 + pitch; R.body.y = A.bodyY + 2 + Math.sin(ph) * 1.2; R.body.x = -4;
      const n = bp(R, 0, A.neck);
      R.head = { x: n.x + 2, y: n.y + 3, rot: 0.12 + pitch * 0.7 + Math.sin(ph) * 0.03 };
      for (const s of [1, -1]) {
        const i = s > 0 ? 0 : 1, st = Math.sin(ph + (s > 0 ? 0 : 2.4));
        R.sh[i] = bp(R, limbX(A.sh[0], s, y * 0.3, 0), A.sh[1]);
        // paddle: reach forward → sweep down/back
        R.paw[i] = bp(R, s * 2 + st * 3, A.sh[1] - 6 + Math.cos(ph + (s > 0 ? 0 : 2.4)) * 7);
        R.paw[i].x += 6;
        R.hip[i] = bp(R, limbX(A.hip[0], s, y * 0.3, 0), A.hip[1]);
        R.foot[i] = bp(R, s * 3 + Math.sin(ph * 1.3 + (s > 0 ? 0 : Math.PI)) * 4, A.hip[1] + A.leg + 1);
      }
      R.footMode = 'swim'; R.pawMode = ['swim', 'swim'];
      R.tail = { swish: Math.sin(ph * 0.8) * 0.5, lift: 0, stream: true };
      R.swim = true;
      return R;
    },
    sleep(A, o) {
      const R = baseRig(A, { yaw: 0.6, ...o }), t = o.t || 0, br = Math.sin(t * 1.4);
      R.body.y = -A.bodyRy * 0.62 + br * 0.3; R.body.sx = 1.3; R.body.sy = 0.66 + br * 0.012; R.body.x = -3;
      R.head = { x: A.bodyRx * 0.9 + 4, y: -A.headR * 0.78, rot: 0.18 };
      for (const s of [1, -1]) {
        const i = s > 0 ? 0 : 1;
        R.sh[i] = { x: R.head.x - 2 + s * 2, y: -6 };
        R.paw[i] = { x: R.head.x + 5 + s * 4, y: -2 };
        R.hip[i] = { x: -A.bodyRx, y: -5 }; R.foot[i] = { x: -A.bodyRx + 4 + s * 3, y: -1.5 };
      }
      R.pawMode = ['tuck', 'tuck']; R.footMode = 'tuck';
      R.tail = { swish: Math.sin(t * 0.8) * 0.15, lift: -1, curl: true };
      R.expr = 'sleep'; R.lying = true;
      return R;
    },
  };

  /* ---------- action poses built on the rig (cast / reel / celebrate) ---------- */
  const ROD_L = 42;
  function build(A, o) {
    const t = o.t || 0, pose = o.pose || 'sit';
    if (pose === 'cast') {
      const u = (t % 2.8) / 2.8;
      let a, gx, gy, lean, expr;
      if (u < 0.42) { const k = ease(u / 0.42); a = lerp(-0.45, -2.25, k); gx = lerp(15, 7, k); gy = lerp(-21, -33, k); lean = lerp(0, -0.14, k); expr = 'serious'; }
      else if (u < 0.52) { const k = easeOut((u - 0.42) / 0.1); a = lerp(-2.25, -0.32, k); gx = lerp(7, 17, k); gy = lerp(-33, -22, k); lean = lerp(-0.14, 0.14, k); expr = 'serious'; }
      else { const k = ease((u - 0.52) / 0.2); a = -0.32 - Math.sin(clamp((u - 0.52) / 0.12, 0, 1) * Math.PI) * 0.12; gx = 17; gy = -22; lean = lerp(0.14, 0.02, k); expr = u > 0.62 ? 'smug' : 'happy'; }
      const R = POSES.fish(A, { ...o, grip: { x: gx, y: gy }, lean, tension: 0 });
      R.expr = o.expr || expr;
      const G = rodGeom(gx - Math.cos(a) * 4, gy - Math.sin(a) * 4, a, ROD_L, 0);
      R.rodG = G;
      // bobber flight
      if (u >= 0.47) {
        const k = clamp((u - 0.47) / 0.25, 0, 1), land = { x: G.tip.x + 62, y: 9 };
        const from = rodGeom(15 - Math.cos(-0.5) * 4, -22, -0.5, ROD_L).tip;
        const bx = lerp(from.x, land.x, easeOut(k)), by = lerp(from.y, land.y, k) - Math.sin(k * Math.PI) * 26;
        R.bob = { x: bx, y: k >= 1 ? land.y + Math.sin(t * 5) * 0.7 : by, landed: k >= 1, sag: k >= 1 ? 6 : -4 };
      }
      return R;
    }
    if (pose === 'reel') {
      const T = o.tension ?? 0.85;
      const grip = { x: 13, y: -19 };
      const a = -0.95 + Math.sin(t * 9) * 0.05, bend = 0.55 + Math.sin(t * 7) * 0.12;
      const G = rodGeom(grip.x - Math.cos(a) * 4, grip.y - Math.sin(a) * 4, a, ROD_L, bend);
      const crank = { x: grip.x - Math.cos(a) * 0 + Math.cos(a + Math.PI / 2) * 3.4, y: grip.y - Math.sin(a) * 0 + Math.sin(a + Math.PI / 2) * 3.4 };
      const R = POSES.fish(A, { ...o, grip: { x: grip.x + 5, y: grip.y - 5.5 }, tension: T, crank });
      R.rodG = G; R.expr = o.expr || 'serious'; R.fightFish = { x: G.tip.x + 30 + Math.sin(t * 6) * 4, y: 12 + Math.cos(t * 9) * 1.5 };
      return R;
    }
    if (pose === 'fish' && !o.noRod) {
      const g = o.grip || { x: 17, y: -22 };
      const R = POSES.fish(A, { ...o, grip: g });
      const a = -0.5;
      R.rodG = rodGeom(g.x - Math.cos(a) * 4, g.y - Math.sin(a) * 4, a, ROD_L, 0);
      return R;
    }
    return (POSES[pose] || POSES.sit)(A, o);
  }

  /** draws rod / fish / bubbles around a skin's render(ctx, R, hooks) */
  function props(ctx, R, o, render) {
    const t = o.t || 0;
    const hooks = { ...o };
    const prevNear = o.beforeNear, prevAfter = o.after;
    hooks.beforeNear = (c, RR) => {
      if (RR.rodG) {
        const G = RR.rodG; rod(c, G, 1);
        if (RR.bob) { line(c, G.tip, RR.bob, RR.bob.sag); bobber(c, RR.bob.x, RR.bob.y); }
        else if (RR.fightFish) { line(c, G.tip, RR.fightFish, -1); }
        else if (!o.noLine) { const b = { x: G.tip.x + 30, y: 9 + Math.sin(t * 3) * 0.6 }; line(c, G.tip, b, 6); bobber(c, b.x, b.y); }
      }
      if (RR.pawMode && RR.pawMode[0] === 'up' && !o.noFish) {
        const F = RR.fishAt; fish(c, F.x, F.y, RR.A.headR * 1.75, F.rot, o.fishKind || 'carp', t, 1);
      }
      prevNear && prevNear(c, RR);
    };
    hooks.after = (c, RR) => {
      if (RR.fightFish) {
        const f = RR.fightFish; fish(c, f.x, f.y - 3, 16, -0.6 + Math.sin(t * 12) * 0.3, 'blue', t * 2, 1.5);
        c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 0.7; c.lineCap = 'round';
        for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.45, r0 = 6 + (t * 20 + i * 3) % 5; c.beginPath(); c.moveTo(f.x + Math.cos(a) * r0, f.y + 2 + Math.sin(a) * r0); c.lineTo(f.x + Math.cos(a) * (r0 + 3), f.y + 2 + Math.sin(a) * (r0 + 3)); c.stroke(); }
      }
      if (RR.swim && !o.noBubbles) { const h = RR.head; bubbles(c, h.x + 4, h.y - 20, t, 4, 1); }
      prevAfter && prevAfter(c, RR);
    };
    render(ctx, R, hooks);
  }

  /* ---------- skins + public API ---------- */
  const skins = {};
  function register(id, skin) { skins[id] = skin; }

  /** Draw a full cat.  o: pose, t, scale, facing, expr, coat, outfit, yaw|back, grip(local), tension, props… */
  function draw(id, ctx, x, y, o = {}) {
    const sk = skins[id]; if (!sk) return;
    const s = o.scale || 1, fc = o.facing < 0 ? -1 : 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(s * fc, s);
    try { sk.draw(ctx, o); } finally { ctx.restore(); }
  }
  /** Bust / face for the expression sheet: (cx,cy) = head centre, size = head width in px */
  function bust(id, ctx, cx, cy, size, o = {}) {
    const sk = skins[id]; if (!sk) return;
    ctx.save(); ctx.translate(cx, cy); const k = size / (sk.headW || 34); ctx.scale(k, k);
    try { sk.bust(ctx, o); } finally { ctx.restore(); }
  }

  /** Adapter: the game's Cat.draw(ctx, x, y, opts) → our skins (used for live in-game screenshots). */
  function gameDraw(id, ctx, x, y, go = {}) {
    const s = go.scale || 1, fc = go.facing < 0 ? -1 : 1;
    const moodExpr = { neutral: 'neutral', happy: 'happy', sad: 'sad', tense: 'serious', sleepy: 'sleepy' }[go.mood || 'neutral'] || 'neutral';
    const o = { t: go.t || 0, scale: s, facing: fc, expr: moodExpr, coat: go.coat, outfit: go.outfit2 };
    let pose = go.pose;
    if (pose === 'fish') {
      o.pose = 'fish'; o.tension = go.tension || 0; o.noRod = true;
      if (go.grip) o.grip = { x: (go.grip.x - x) / s * fc, y: (go.grip.y - y) / s };
      if (go.mood === 'tense' && (go.tension || 0) < 0.3) o.expr = 'surprised';
    } else if (pose === 'swim') { o.pose = 'swim'; o.pitch = go.pitch || 0; y -= (skins[id].swimCY ?? -12) * s; o.expr = go.expr === 'sleepy' ? 'sleepy' : go.expr === 'startled' ? 'surprised' : moodExpr; }
    else if (pose === 'walk' || pose === 'run') o.pose = 'walk';
    else if (pose === 'sleep') o.pose = 'sleep';
    else if (pose === 'hop') { o.pose = 'hold'; o.expr = 'happy'; o.noFish = true; }
    else if (pose === 'yawn') { o.pose = 'sit'; o.expr = 'yawn'; }
    else o.pose = 'sit';
    draw(id, ctx, x, y, o);
  }

  return { TAU, clamp, lerp, ease, easeOut, mix, rgba, rotP, bp, ell, rrect, shape, tube, groundShadow, EXPR, EXPR_LABEL, blink, mouth, fx, star, drop, heart,
    fish, rodGeom, rod, line, bobber, bubbles, POSES, build, props, skins, register, draw, bust, gameDraw };
})();
if (typeof window !== 'undefined') window.Cats2 = Cats2;
