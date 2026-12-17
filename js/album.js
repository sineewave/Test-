'use strict';
// AquaWorld — V4-D 小猫的生活（二）：拍照模式 + 相册
/* ==========================================================================
   PHOTO MODE + ALBUM
   - #v4d-dock (in #viewport): 衣柜 / 相册 (at home) and the camera (home, tank, fishing, dive).
   - PhotoMode: hides the HUD (DOM bars by visibility, canvas HUDs by small prototype wraps below), a live
     filter preview (CSS filter on the canvas) and frame preview (overlay canvas), then captures the game
     canvas → filter (the same colour matrix as the CSS preview) → frame → JPEG.
   - Album: kept outside the save slots in localStorage 'aquaworld_album_v1' (photos are big; saves are
     rewritten on every autosave). Each photo ≤ 720 px, JPEG 0.72 (~50–90 KB); at most ALBUM_MAX photos,
     the oldest go first when full or when the browser's storage quota is hit.
   - 保存到手机: an <a download> on desktop / Android; on iOS the Web Share sheet with the file when it is
     available, else the big image with 「长按图片 → 存储到照片」.
   - Dive photos (js/scenes/dive.js 'dive:photo'): a new species snapped underwater lands in the album too
     (the viewfinder crop, polaroid frame).
   - GameBus 'photo:taken' (meta: scene, tod, weather, zone, wearing) — js/dailies.js photo requests.
   ========================================================================== */
const ALBUM_KEY = 'aquaworld_album_v1';
const ALBUM_MAX = 24;
const ALBUM_SIDE = 720, ALBUM_Q = 0.72, PHOTO_FULL_SIDE = 1280;

const PHOTO_FILTERS = [
  { id: 'none', name: '原图', ops: [] },
  { id: 'warm', name: '暖阳', ops: [['sepia', 0.22], ['saturate', 1.3], ['brightness', 1.05]] },
  { id: 'retro', name: '复古', ops: [['sepia', 0.62], ['contrast', 0.92], ['brightness', 1.04]] },
  { id: 'mono', name: '黑白', ops: [['grayscale', 1], ['contrast', 1.12]] },
  { id: 'cool', name: '清凉', ops: [['hue-rotate', -14], ['saturate', 1.22], ['brightness', 1.04]] },
  { id: 'dream', name: '梦幻', ops: [['saturate', 1.45], ['hue-rotate', 12], ['brightness', 1.08], ['contrast', 0.9]] },
];
const PHOTO_FRAMES = [
  { id: 'none', name: '无' },
  { id: 'polaroid', name: '拍立得' },
  { id: 'film', name: '胶片' },
  { id: 'sakura', name: '樱花' },
  { id: 'stars', name: '星星' },
  { id: 'paws', name: '猫爪' },
];

/* ---------- colour matrices (CSS filter spec) ---------- */
const PhotoFx = {
  css(f) { return f.ops.map(([k, v]) => k === 'hue-rotate' ? `hue-rotate(${v}deg)` : `${k}(${v})`).join(' ') || 'none'; },
  _m(k, v) { // 4×4 on [r,g,b,1]
    const I = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    if (k === 'brightness') return [[v, 0, 0, 0], [0, v, 0, 0], [0, 0, v, 0], [0, 0, 0, 1]];
    if (k === 'contrast') { const o = 0.5 - 0.5 * v; return [[v, 0, 0, o], [0, v, 0, o], [0, 0, v, o], [0, 0, 0, 1]]; }
    if (k === 'grayscale') { const a = 1 - v; return [[0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a, 0], [0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a, 0], [0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a, 0], [0, 0, 0, 1]]; }
    if (k === 'sepia') { const a = 1 - v; return [[0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0], [0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0], [0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a, 0], [0, 0, 0, 1]]; }
    if (k === 'saturate') { const s = v; return [[0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0], [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0], [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0], [0, 0, 0, 1]]; }
    if (k === 'hue-rotate') {
      const a = v * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      return [[0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0],
        [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0],
        [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0], [0, 0, 0, 1]];
    }
    return I;
  },
  _mul(A, B) { const R = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[i][k] * B[k][j]; R[i][j] = s; } return R; },
  matrix(f) { let M = this._m('none'); for (const [k, v] of f.ops) M = this._mul(this._m(k, v), M); return M; },
  apply(ctx, w, h, f) {
    if (!f || !f.ops.length) return;
    const M = this.matrix(f), img = ctx.getImageData(0, 0, w, h), d = img.data;
    const a = M[0][0], b = M[0][1], c = M[0][2], o0 = M[0][3] * 255, e = M[1][0], g = M[1][1], hh = M[1][2], o1 = M[1][3] * 255, i2 = M[2][0], j = M[2][1], k = M[2][2], o2 = M[2][3] * 255;
    for (let p = 0; p < d.length; p += 4) {
      const r = d[p], gg = d[p + 1], bb = d[p + 2];
      d[p] = a * r + b * gg + c * bb + o0; d[p + 1] = e * r + g * gg + hh * bb + o1; d[p + 2] = i2 * r + j * gg + k * bb + o2; // Uint8ClampedArray clamps
    }
    ctx.putImageData(img, 0, 0);
  },
  /** Frame + caption over an image of size w×h (also the live preview overlay). */
  frame(ctx, w, h, id, caption, t = 0) {
    const u = Math.min(w, h) / 100;
    ctx.save();
    if (id === 'polaroid') {
      const s = 2.6 * u, b = 10 * u;
      ctx.fillStyle = '#fbf8f1';
      ctx.fillRect(0, 0, w, s); ctx.fillRect(0, 0, s, h); ctx.fillRect(w - s, 0, s, h); ctx.fillRect(0, h - b, w, b);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = Math.max(1, u * 0.3); ctx.strokeRect(s, s, w - 2 * s, h - s - b);
      ctx.fillStyle = '#5a4a3c'; ctx.font = `700 ${Math.round(3.8 * u)}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(caption || '', s + 2 * u, h - b / 2);
      this._paw(ctx, w - s - 7 * u, h - b / 2, 3.2 * u, '#ff9ab0');
    } else if (id === 'film') {
      const s = 7 * u;
      ctx.fillStyle = '#141414'; ctx.fillRect(0, 0, s, h); ctx.fillRect(w - s, 0, s, h);
      ctx.fillStyle = '#f4efe2'; const hw = 3.2 * u, hhh = 2.2 * u;
      for (let y = 2 * u; y < h - hhh; y += 5.4 * u) { this._rr(ctx, (s - hw) / 2, y, hw, hhh, 0.5 * u); ctx.fill(); this._rr(ctx, w - s + (s - hw) / 2, y, hw, hhh, 0.5 * u); ctx.fill(); }
      ctx.fillStyle = '#ff9a3c'; ctx.font = `700 ${Math.round(4.2 * u)}px ui-monospace,Menlo,Consolas,monospace`; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(255,120,40,0.7)'; ctx.shadowBlur = u; ctx.fillText(caption || '', w - s - 3 * u, h - 3 * u);
    } else if (id === 'sakura') {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(255,200,220,0)'); vg.addColorStop(1, 'rgba(255,190,214,0.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
      const P = [[0.04, 0.06, 7], [0.12, 0.03, 5], [0.03, 0.17, 4.5], [0.95, 0.94, 7], [0.86, 0.97, 5], [0.97, 0.83, 4.5], [0.93, 0.07, 4], [0.07, 0.92, 4]];
      for (const [x, y, r] of P) this._flower(ctx, x * w, y * h, r * u);
      ctx.fillStyle = '#c94f78'; ctx.font = `700 ${Math.round(4 * u)}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(caption || '', 14 * u, h - 3 * u);
    } else if (id === 'stars') {
      ctx.strokeStyle = 'rgba(255,214,90,0.9)'; ctx.lineWidth = 1.2 * u; this._rr(ctx, 2.4 * u, 2.4 * u, w - 4.8 * u, h - 4.8 * u, 4 * u); ctx.stroke();
      const S = [[0.06, 0.09, 5, 0.2], [0.13, 0.05, 3, 0.6], [0.93, 0.1, 4, 0.1], [0.9, 0.9, 6, 0.4], [0.82, 0.95, 3, 0.9], [0.06, 0.88, 3.4, 0.7]];
      for (const [x, y, r, ph] of S) { const tw = 1 + Math.sin(t * 2 + ph * 6) * 0.08; ctx.fillStyle = '#ffe07a'; ctx.strokeStyle = '#c98a1a'; ctx.lineWidth = 0.5 * u; this._star(ctx, x * w, y * h, r * u * tw); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#fff4c8'; ctx.font = `800 ${Math.round(4.2 * u)}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = u; ctx.fillText(caption || '', w / 2, h - 4 * u);
    } else if (id === 'paws') {
      const P = [[0.06, 0.1, -0.4], [0.12, 0.2, -0.2], [0.9, 0.86, 0.5], [0.95, 0.74, 0.3], [0.86, 0.12, 0.2], [0.1, 0.86, -0.3]];
      for (const [x, y, r] of P) { ctx.save(); ctx.translate(x * w, y * h); ctx.rotate(r); this._paw(ctx, 0, 0, 4.2 * u, 'rgba(255,255,255,0.88)', 'rgba(255,143,171,0.95)'); ctx.restore(); }
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(4 * u)}px "PingFang SC","Noto Sans SC",system-ui,sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = u; ctx.fillText(caption ? `${caption} · 喵` : '喵', w - 4 * u, h - 3 * u);
    }
    ctx.restore();
  },
  _rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); },
  _star(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.46 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); },
  _flower(ctx, x, y, r) {
    ctx.fillStyle = '#ffc6d6'; ctx.strokeStyle = 'rgba(217,87,126,0.5)'; ctx.lineWidth = r * 0.06;
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.34, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, Math.PI * 2); ctx.fill();
  },
  _paw(ctx, x, y, r, col, beans) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + r * 0.3, r * 0.62, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    for (const [dx, dy] of [[-0.62, -0.32], [-0.22, -0.68], [0.22, -0.68], [0.62, -0.32]]) { ctx.beginPath(); ctx.ellipse(x + dx * r, y + dy * r, r * 0.21, r * 0.26, dx * 0.4, 0, Math.PI * 2); ctx.fill(); }
    if (beans) { ctx.fillStyle = beans; ctx.beginPath(); ctx.ellipse(x, y + r * 0.34, r * 0.34, r * 0.26, 0, 0, Math.PI * 2); ctx.fill(); }
  },
};

/* ---------- album storage ---------- */
const Album = {
  _cache: null,
  load() {
    if (this._cache) return this._cache;
    let a = null;
    try { a = JSON.parse(localStorage.getItem(ALBUM_KEY) || 'null'); } catch (e) { a = null; }
    if (!a || !Array.isArray(a.photos)) a = { photos: [], seq: 0 };
    a.photos = a.photos.filter(p => p && typeof p.src === 'string' && p.src.startsWith('data:image/'));
    a.seq = Math.max(Number(a.seq) || 0, ...a.photos.map(p => p.id || 0), 0);
    return (this._cache = a);
  },
  list() { return this.load().photos.slice().sort((x, y) => (y.ts || 0) - (x.ts || 0)); },
  get(id) { return this.load().photos.find(p => p.id === Number(id)) || null; },
  count() { return this.load().photos.length; },
  _write() {
    const a = this.load();
    for (let tries = 0; tries < ALBUM_MAX + 2; tries++) {
      try { localStorage.setItem(ALBUM_KEY, JSON.stringify(a)); return true; }
      catch (e) { // quota: drop the oldest photo and retry
        if (a.photos.length <= 1) break;
        a.photos.sort((x, y) => (x.ts || 0) - (y.ts || 0)); a.photos.shift(); this._dropped = (this._dropped || 0) + 1;
      }
    }
    return false;
  },
  /** Add a photo ({ src, label, kind, scene, ... }). Returns the stored record or null. */
  add(rec) {
    const a = this.load();
    const p = { ...rec, id: ++a.seq, ts: Date.now() };
    a.photos.push(p);
    let dropped = 0;
    while (a.photos.length > ALBUM_MAX) { a.photos.sort((x, y) => (x.ts || 0) - (y.ts || 0)); a.photos.shift(); dropped++; }
    this._dropped = dropped;
    if (!this._write()) { a.photos = a.photos.filter(x => x !== p); Game.notify?.('手机存储空间不够了，照片没能存进相册', 'warning'); return null; }
    if (this._dropped) Game.notify?.(`相册满了（最多 ${ALBUM_MAX} 张），最早的照片被挪走了`, 'info');
    if (UIManager.active === 'album') UIManager.refresh('album');
    return p;
  },
  remove(id) {
    const a = this.load(), n = a.photos.length;
    a.photos = a.photos.filter(p => p.id !== Number(id));
    if (a.photos.length !== n) this._write();
    if (UIManager.active === 'album') UIManager.refresh('album');
  },
  /** Downscale a canvas (or region) to the album size → JPEG data URL. */
  shrink(src, sx = 0, sy = 0, sw = src.width, sh = src.height, side = ALBUM_SIDE, q = ALBUM_Q) {
    const k = Math.min(1, side / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#0b2236'; x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
    return { canvas: c, url: c.toDataURL('image/jpeg', q), w, h };
  },
  isIOS() { const ua = navigator.userAgent || ''; return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
  fileName(p) { const d = new Date(p && p.ts || Date.now()); const z = n => String(n).padStart(2, '0'); return `AquaWorld-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.jpg`; },
  /** 保存到手机: download (desktop / Android) · iOS: share sheet with the file, else the long-press view. */
  saveToDevice(url, p) {
    const name = this.fileName(p);
    if (this.isIOS()) {
      const fallback = () => AlbumUI.lightbox(p || { src: url, label: '' }, { ios: true });
      try {
        if (navigator.canShare && window.File) {
          const bin = atob(url.split(',')[1]), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          const file = new File([arr], name, { type: 'image/jpeg' });
          if (navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: '深海水族馆' }).catch(() => fallback()); return 'share'; }
        }
      } catch (e) { /* fall through */ }
      fallback(); return 'longpress';
    }
    const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 100);
    Game.notify?.('照片已保存（在下载文件夹里）', 'success');
    return 'download';
  },
};

/* ---------- photo mode ---------- */
const PhotoMode = {
  on: false, filter: 'none', frameId: 'none', last: null,
  SCENES: ['home', 'tank', 'fishing', 'dive'],
  can() { return !!(Game.state && this.SCENES.includes(Game.scene) && !Game._sleeping && !Game._p5Busy); },
  caption() {
    const gs = Game.state; if (!gs) return '';
    const place = { home: '家', tank: '鱼缸', fishing: (FISHING_ZONES.find(z => z.id === gs.currentZone) || {}).name || '海边', dive: '水下' }[Game.scene] || '';
    let d = ''; try { d = `${Clock.dateLabel()} ${Clock.hhmm()}`; } catch (e) { /* */ }
    return [d, place].filter(Boolean).join(' · ');
  },
  enter() {
    if (this.on) return;
    if (!this.can()) { Game.notify?.('这里不能拍照哦', 'info'); return; }
    if (UIManager.active) UIManager.closePanel?.(); UIManager.p5CloseModal?.(true);
    this.on = true; document.body.classList.add('v4d-photo');
    if (Game.dive && Game.scene === 'dive' && Game.dive.photo && Game.dive.photo.on) Game.dive.toggleCamera?.(false);
    this._ui(); this._preview();
    AudioManager.sfxButton?.();
    GameBus.emit('photo:mode', true);
  },
  exit() {
    if (!this.on) return;
    this.on = false; document.body.classList.remove('v4d-photo');
    if (Game.canvas) Game.canvas.style.filter = '';
    const el = document.getElementById('v4d-photo'); if (el) el.classList.add('hidden');
    cancelAnimationFrame(this._raf);
    GameBus.emit('photo:mode', false);
  },
  setFilter(id) { this.filter = id; this._preview(); this._chips(); },
  setFrame(id) { this.frameId = id; this._preview(); this._chips(); },
  _ui() {
    let el = document.getElementById('v4d-photo');
    if (!el) {
      el = document.createElement('div'); el.id = 'v4d-photo'; el.className = 'v4d-photo-ui hidden';
      el.innerHTML = `<canvas class="v4p-frame" aria-hidden="true"></canvas><div class="v4p-flash"></div>
        <div class="v4p-top"><span class="v4p-hint">${icon('camera', 16)}拍照模式 · 界面已隐藏，可以继续操作取景</span><button class="v4p-close" data-a="close" aria-label="退出拍照">${icon('close', 22)}</button></div>
        <div class="v4p-bottom">
          <div class="v4p-row" data-row="filter" role="group" aria-label="滤镜"></div>
          <div class="v4p-row" data-row="frame" role="group" aria-label="相框"></div>
          <div class="v4p-bar"><button class="v4p-album" data-a="album" aria-label="相册">${icon('album', 22)}<span>相册</span></button>
            <button class="v4p-shutter" data-a="shot" aria-label="拍照"><i></i></button>
            <button class="v4p-album" data-a="close2" aria-label="完成">${icon('check', 22)}<span>完成</span></button></div>
        </div>
        <div class="v4p-card hidden" role="status"><img alt="刚拍的照片"><div class="v4p-card-b"><b>已存入相册</b><small></small>
          <div class="v4p-card-a"><button class="btn btn-sm btn-primary" data-a="save">${icon('download', 14)}保存到手机</button><button class="btn btn-sm" data-a="album">${icon('album', 14)}看相册</button></div></div></div>`;
      (document.getElementById('viewport') || document.body).appendChild(el);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-a],[data-f],[data-fr]'); if (!b) return;
        e.stopPropagation();
        if (b.dataset.f) return this.setFilter(b.dataset.f);
        if (b.dataset.fr) return this.setFrame(b.dataset.fr);
        const a = b.dataset.a;
        if (a === 'close' || a === 'close2') this.exit();
        else if (a === 'shot') this.shoot();
        else if (a === 'album') { this.exit(); AlbumUI.open(); }
        else if (a === 'save' && this.last) Album.saveToDevice(this.last.full, this.last.rec);
      });
      for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.querySelectorAll('.v4p-top,.v4p-bottom,.v4p-card').forEach(n => n.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
      if (!this._keyHooked) { this._keyHooked = true; window.addEventListener('keydown', e => { if (this.on && e.key === 'Escape') { e.preventDefault(); this.exit(); } }); }
      if (!this._resHooked) { this._resHooked = true; window.addEventListener('resize', () => { if (this.on) this._preview(); }); }
    }
    el.classList.remove('hidden');
    el.querySelector('.v4p-card').classList.add('hidden');
    this._chips();
  },
  _chips() {
    const el = document.getElementById('v4d-photo'); if (!el) return;
    el.querySelector('[data-row="filter"]').innerHTML = `<span class="v4p-lbl">滤镜</span>` + PHOTO_FILTERS.map(f => `<button class="v4p-chip${this.filter === f.id ? ' on' : ''}" data-f="${f.id}" aria-pressed="${this.filter === f.id}">${f.name}</button>`).join('');
    el.querySelector('[data-row="frame"]').innerHTML = `<span class="v4p-lbl">相框</span>` + PHOTO_FRAMES.map(f => `<button class="v4p-chip${this.frameId === f.id ? ' on' : ''}" data-fr="${f.id}" aria-pressed="${this.frameId === f.id}">${f.name}</button>`).join('');
  },
  /** V4-Q: phones — the canvas stops above the controls (style.css), so measure how tall they are. */
  _fitPhone() {
    const el = document.getElementById('v4d-photo'), b = el && el.querySelector('.v4p-bottom'), vp = document.getElementById('viewport');
    if (!b || !vp) return;
    const h = Math.ceil(vp.getBoundingClientRect().bottom - b.getBoundingClientRect().top) + 6;
    document.body.style.setProperty('--v4q-photo-ctrl', Math.max(120, h) + 'px');
  },
  _preview() {
    if (this.on) this._fitPhone(); // V4-Q
    const f = PHOTO_FILTERS.find(x => x.id === this.filter) || PHOTO_FILTERS[0];
    if (Game.canvas) Game.canvas.style.filter = f.ops.length ? PhotoFx.css(f) : '';
    const el = document.getElementById('v4d-photo'), cv = el && el.querySelector('.v4p-frame'); if (!cv || !Game.canvas) return;
    const r = Game.canvas.getBoundingClientRect(), vr = (document.getElementById('viewport') || document.body).getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.left = (r.left - vr.left) + 'px'; cv.style.top = (r.top - vr.top) + 'px'; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
    cancelAnimationFrame(this._raf);
    const draw = () => {
      if (!this.on) return;
      const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      PhotoFx.frame(x, cv.width, cv.height, this.frameId, this.caption(), performance.now() / 1000);
      if (this.frameId === 'stars') this._raf = requestAnimationFrame(draw);
    };
    draw();
  },
  /** Capture the game canvas with the chosen filter + frame. Returns the album record (or null). */
  shoot() {
    if (!this.on && !this.can()) return null;
    const src = Game.canvas; if (!src || !src.width) return null;
    const f = PHOTO_FILTERS.find(x => x.id === this.filter) || PHOTO_FILTERS[0];
    const k = Math.min(1, PHOTO_FULL_SIDE / Math.max(src.width, src.height)), w = Math.round(src.width * k), h = Math.round(src.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    let full, rec;
    try {
      x.fillStyle = '#0b2236'; x.fillRect(0, 0, w, h);
      x.drawImage(src, 0, 0, src.width, src.height, 0, 0, w, h);
      PhotoFx.apply(x, w, h, f);
      PhotoFx.frame(x, w, h, this.frameId, this.caption(), performance.now() / 1000);
      full = c.toDataURL('image/jpeg', 0.9);
      const small = Album.shrink(c);
      const meta = this.meta();
      rec = Album.add({ src: small.url, w: small.w, h: small.h, kind: 'photo', label: this.caption(), filter: f.id, frame: this.frameId, ...meta });
    } catch (e) {
      console.warn('photo failed', e); Game.notify?.('这个画面暂时拍不了照', 'warning'); return null;
    }
    if (!rec) return null;
    this.last = { full, rec };
    const L = typeof V4Life !== 'undefined' ? V4Life.ensure() : null; if (L) L.stats.photos++;
    try { (typeof DiveSfx !== 'undefined' && DiveSfx.shutter) ? DiveSfx.shutter() : AudioManager.sfxButton?.(); } catch (e) { /* */ }
    this._flash(); this._card(rec);
    Game._requestAutosave?.();
    GameBus.emit('photo:taken', rec);
    return rec;
  },
  meta() {
    const gs = Game.state || {}, w = (typeof Wardrobe !== 'undefined' && Wardrobe.w(gs)) || {};
    let tod = 'morning', wx = 'sunny'; try { tod = getCurrentTimeOfDay(); wx = Clock.baseWeather ? Clock.baseWeather() : getCurrentWeather(); } catch (e) { /* */ }
    return { scene: Game.scene, tod, wx, zone: gs.currentZone || null, day: (gs.clock && gs.clock.day) || 1, minute: (gs.clock && gs.clock.minute) || 0,
      wearing: { hat: w.hat || null, body: w.body || null, acc: w.acc || null } };
  },
  _flash() { const f = document.querySelector('#v4d-photo .v4p-flash'); if (!f) return; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); },
  _card(rec) {
    const el = document.querySelector('#v4d-photo .v4p-card'); if (!el) return;
    el.querySelector('img').src = rec.src; el.querySelector('small').textContent = `${rec.label || ''} · 相册 ${Album.count()}/${ALBUM_MAX}`;
    el.classList.remove('hidden'); clearTimeout(this._cardT); this._cardT = setTimeout(() => el.classList.add('hidden'), 5000);
  },
};

/* ---------- album panel + lightbox ---------- */
const AlbumUI = {
  ensurePanel() {
    if (document.getElementById('panel-album')) return;
    const ref = document.getElementById('panel-quest'); if (!ref) return;
    const el = document.createElement('div');
    el.id = 'panel-album'; el.className = 'panel hidden';
    el.innerHTML = `<div class="panel-header"><h2 class="panel-title">${icon('album', 20)}相册</h2>
      <button class="panel-close" onclick="UIManager.closePanel()" aria-label="关闭">${icon('close', 20)}</button></div><div class="panel-content"></div>`;
    ref.parentElement.insertBefore(el, ref.nextSibling);
  },
  open() { this.ensurePanel(); UIManager.openPanel('album'); },
  html() {
    const list = Album.list();
    const cards = list.map(p => `<button class="v4a-card" data-id="${p.id}" aria-label="查看照片 ${_esc(p.label || '')}"><img src="${p.src}" alt="" loading="lazy">
      <span class="v4a-cap">${p.kind === 'dive' ? `${icon('wave', 12)}` : ''}${_esc(p.label || '')}</span></button>`).join('');
    return `<div class="v4a-top"><div class="v4a-count">${icon('album', 16)}${list.length}/${ALBUM_MAX} 张</div>
        <button class="btn btn-sm btn-primary v4a-shoot" ${PhotoMode.can() ? '' : 'disabled'} data-a="shoot">${icon('camera', 14)}去拍照</button></div>
      ${typeof DiveRoll !== 'undefined' && DiveRoll.roll.length ? `<button type="button" class="btn btn-gold v4a-roll" onclick="DiveRoll.review()">${icon('camera', 16)}还有 ${DiveRoll.roll.length} 张潜水照片没挑选 · 去挑选</button>` : ''}
      ${list.length ? `<div class="v4a-grid">${cards}</div>` : `<div class="v4a-empty">${icon('camera', 28)}<p>相册还是空的。<br>在家、鱼缸、钓鱼或潜水时，点右边的相机按钮拍一张吧！</p></div>`}
      <div class="ql-foot">${icon('info', 14)}照片存在这台设备上，最多 ${ALBUM_MAX} 张；想永久保留就点开照片「保存到手机」。</div>`;
  },
  render() {
    const pc = UIManager._c('album'); if (!pc) return;
    pc.innerHTML = this.html();
    pc.querySelectorAll('.v4a-card').forEach(b => b.onclick = () => { const p = Album.get(b.dataset.id); if (p) this.lightbox(p); });
    const s = pc.querySelector('[data-a="shoot"]'); if (s) s.onclick = () => { UIManager.closePanel(); PhotoMode.enter(); };
  },
  lightbox(p, opts = {}) {
    let ov = document.getElementById('v4d-lightbox');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'v4d-lightbox'; ov.className = 'v4d-lightbox hidden'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '照片');
      (document.getElementById('game-shell') || document.body).appendChild(ov);
      ov.addEventListener('click', e => { if (e.target === ov) this.closeLightbox(); });
    }
    const ios = opts.ios || Album.isIOS();
    const d = p.ts ? new Date(p.ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    ov.innerHTML = `<div class="v4l-card"><button class="v4l-x" data-a="x" aria-label="关闭">${icon('close', 20)}</button>
      <img class="v4l-img" src="${p.src}" alt="${_esc(p.label || '照片')}">
      <div class="v4l-meta"><b>${_esc(p.label || '照片')}</b>${d ? `<small>拍于 ${_esc(d)}</small>` : ''}</div>
      ${opts.ios ? `<div class="v4l-ios">${icon('info', 14)}长按上面的图片 →「存储到照片」，就能保存到手机相册啦</div>` : ''}
      <div class="v4l-acts">${p.id ? `<button class="btn btn-sm v4l-del" data-a="del">${icon('trash', 14)}删除</button>` : ''}
        ${opts.ios ? '' : `<button class="btn btn-sm btn-primary" data-a="save">${icon('download', 14)}保存到手机</button>`}</div></div>`;
    ov.classList.remove('hidden');
    ov.querySelector('[data-a="x"]').onclick = () => this.closeLightbox();
    const sv = ov.querySelector('[data-a="save"]'); if (sv) sv.onclick = () => Album.saveToDevice(p.src, p);
    const del = ov.querySelector('[data-a="del"]');
    if (del) del.onclick = () => {
      if (del.dataset.sure) { Album.remove(p.id); this.closeLightbox(); Game.notify?.('照片已删除', 'info'); return; }
      del.dataset.sure = '1'; del.classList.add('sure'); del.innerHTML = `${icon('trash', 14)}再点一次删除`;
    };
    void ios;
  },
  closeLightbox() { const ov = document.getElementById('v4d-lightbox'); if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; } },
};

/* ---------- the dock (衣柜 · 相册 · 拍照) ---------- */
const V4Dock = {
  build() {
    if (document.getElementById('v4d-dock')) return;
    const vp = document.getElementById('viewport'); if (!vp) return;
    const el = document.createElement('div'); el.id = 'v4d-dock'; el.className = 'v4d-dock';
    el.innerHTML = `<button class="v4d-btn v4d-home-only" data-a="wardrobe" aria-label="衣柜">${icon('hanger', 22)}<span>衣柜</span><i class="v4d-dot"></i></button>
      <button class="v4d-btn v4d-home-only" data-a="album" aria-label="相册">${icon('album', 22)}<span>相册</span></button>
      <button class="v4d-btn v4d-cam" data-a="camera" aria-label="拍照模式">${icon('camera', 22)}<span>相机</span></button>`;
    vp.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return; e.stopPropagation();
      if (b.dataset.a === 'wardrobe') WardrobeUI.open();
      else if (b.dataset.a === 'album') AlbumUI.open();
      else if (b.dataset.a === 'camera') PhotoMode.enter();
    });
    for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    Wardrobe._badge?.();
  },
};

/* ---------- wiring ---------- */
(() => {
  if (typeof UIManager === 'undefined') return;
  AlbumUI.ensurePanel(); V4Dock.build();
  const origRefresh = UIManager.refresh;
  UIManager.refresh = function (id, force) {
    if (id !== 'album') return origRefresh.call(this, id, force);
    const pc = this._c('album'); if (!pc) return;
    const top = pc.scrollTop; AlbumUI.render();
    if (!force) pc.scrollTop = top;
    this._updScrollCue?.(pc);
  };
  GameBus.on('scene', () => { if (PhotoMode.on && !PhotoMode.SCENES.includes(Game.scene)) PhotoMode.exit(); else if (PhotoMode.on) setTimeout(() => PhotoMode._preview(), 60); });
  GameBus.on('day:end', () => PhotoMode.exit());
  // a panel opening (bottom menu) ends photo mode
  const origOpen = UIManager.openPanel;
  UIManager.openPanel = function () { if (PhotoMode.on) PhotoMode.exit(); return origOpen.apply(this, arguments); };

  // canvas HUDs step aside while framing a photo
  const skip = (Cls, name) => {
    if (typeof Cls === 'undefined' || !Cls.prototype[name]) return;
    const o = Cls.prototype[name];
    Cls.prototype[name] = function () { if (PhotoMode.on) return; return o.apply(this, arguments); };
  };
  if (typeof FishingScene !== 'undefined') skip(FishingScene, '_drawHUD');
  if (typeof HomeScene !== 'undefined') { skip(HomeScene, '_drawHUD'); skip(HomeScene, '_drawLabels'); }
  if (typeof Trolling !== 'undefined') skip(Trolling, '_drawRodBadges');
  if (typeof DiveScene !== 'undefined' && DiveScene.prototype._drawOverlays) {
    const o = DiveScene.prototype._drawOverlays;
    DiveScene.prototype._drawOverlays = function (ctx) {
      if (!PhotoMode.on) return o.call(this, ctx);
      const joy = this.joy, co = this._coarse, ph = this.photo && this.photo.on;
      this.joy = null; this._coarse = false; if (this.photo) this.photo.on = false;
      try { return o.call(this, ctx); } finally { this.joy = joy; this._coarse = co; if (this.photo) this.photo.on = ph; }
    };
  }

  // V6: every dive photo goes onto this dive's film roll (the viewfinder crop in a polaroid frame); when the dive
  // ends the player picks which ones go into the album. Before, only new / rare species were kept, silently, and a
  // full album dropped its oldest photo without asking.
  GameBus.on('dive:photo', (type, isNew) => {
    try {
      const sc = Game.dive, def = FISH_TYPES[type]; if (!sc || !def || !Game.canvas) return;
      const cv = Game.canvas, k = cv.width / (sc.W || cv.width), fr = sc._photoFrame ? sc._photoFrame() : { x: 0, y: 0, w: sc.W, h: sc.H };
      const sx = Math.max(0, fr.x * k), sy = Math.max(0, fr.y * k), sw = Math.min(cv.width - sx, fr.w * k), sh = Math.min(cv.height - sy, fr.h * k);
      const crop = document.createElement('canvas'); crop.width = Math.round(sw); crop.height = Math.round(sh);
      const x = crop.getContext('2d'); x.drawImage(cv, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
      const label = `潜水照 · ${def.name}`;
      PhotoFx.frame(x, crop.width, crop.height, 'polaroid', label);
      const small = Album.shrink(crop);
      DiveRoll.push({ src: small.url, w: small.w, h: small.h, kind: 'dive', label, fish: type, isNew: !!isNew, rare: ['rare', 'legendary'].includes(def.rarity), ...PhotoMode.meta() });
    } catch (e) { /* the album is a bonus */ }
  });
  if (typeof DiveScene !== 'undefined' && DiveScene.prototype._endDive) {
    const oEnd = DiveScene.prototype._endDive;
    DiveScene.prototype._endDive = function (...a) { const was = this.charged, r = oEnd.apply(this, a); if (was) setTimeout(() => DiveRoll.nudge(), a[0] ? 200 : 900); return r; };
  }
  // photo mode: when the album is full, ask before replacing the oldest photo instead of dropping it silently
  if (PhotoMode.shoot) {
    const oShoot = PhotoMode.shoot;
    PhotoMode.shoot = function (...a) {
      if (Album.count() >= ALBUM_MAX && !this._okFull && UIManager.confirmBig) {
        const oldest = Album.list().slice(-1)[0];
        return UIManager.confirmBig({ title: `相册满了（${ALBUM_MAX} 张）`, body: `<p>再拍一张，会把最早的一张${oldest ? `「${_esc(oldest.label || '照片')}」` : ''}挪走。</p><p>也可以先去相册里删掉不要的照片。</p>`, ok: '替换最早的一张', danger: false },
          () => { this._okFull = true; try { oShoot.apply(this, a); } finally { this._okFull = false; } });
      }
      return oShoot.apply(this, a);
    };
  }
})();

/* ---------- V6: the dive film roll + the pick-which-to-keep sheet ---------- */
const DiveRoll = {
  MAX: 30,          // photos remembered per dive (memory only, never saved)
  roll: [],
  push(p) { this.roll.push(p); if (this.roll.length > this.MAX) this.roll.shift(); },
  clear() { this.roll = []; },
  /** A small tappable chip (never blocks play): 「这次潜水拍了 N 张 · 挑选放进相册」. The album panel keeps the entry too. */
  nudge() {
    if (!this.roll.length) return;
    let c = document.getElementById('dive-roll-chip');
    if (!c) { c = document.createElement('button'); c.type = 'button'; c.id = 'dive-roll-chip'; c.className = 'dive-roll-chip'; document.body.appendChild(c); }
    c.innerHTML = `${icon('camera', 16)}这次潜水拍了 ${this.roll.length} 张 · 挑选放进相册`;
    c.onclick = () => { c.remove(); this.review(); };
    clearTimeout(this._chipT); this._chipT = setTimeout(() => c.remove(), 14000);
  },
  /** After a dive: choose which photos go into the album. New species and rare fish start ticked. */
  review() {
    const roll = this.roll; if (!roll.length || document.getElementById('dive-roll')) return;
    const free = Math.max(0, ALBUM_MAX - Album.count());
    const pick = new Set(roll.map((p, i) => (p.isNew || p.rare) ? i : -1).filter(i => i >= 0).slice(0, Math.max(free, 0) || 0));
    const el = document.createElement('div'); el.id = 'dive-roll'; el.className = 'aqw-confirm dive-roll';
    const render = () => {
      const n = pick.size, over = Math.max(0, n - free);
      el.innerHTML = `<div class="aqw-confirm-box dive-roll-box" role="dialog" aria-modal="true">
        <h3>这次潜水拍了 ${roll.length} 张</h3>
        <p class="dive-roll-sub">点照片选择要放进相册的（相册 ${Album.count()}/${ALBUM_MAX}，还能放 ${free} 张）</p>
        <div class="dive-roll-grid">${roll.map((p, i) => `<button type="button" class="dive-roll-item${pick.has(i) ? ' on' : ''}" data-i="${i}" aria-pressed="${pick.has(i)}">
          <img src="${p.src}" alt=""><span class="dive-roll-tag">${p.isNew ? '新图鉴' : p.rare ? '稀有' : ''}</span><i class="dive-roll-check">${icon('check', 16)}</i></button>`).join('')}</div>
        ${over ? `<p class="aqw-confirm-warn">选多了 ${over} 张：保存时会挪走相册里最早的 ${over} 张照片</p>` : ''}
        <div class="aqw-confirm-btns"><button type="button" class="btn dive-roll-none">都不要</button>
        <button type="button" class="btn btn-primary dive-roll-save"${n ? '' : ' disabled'}>放进相册（${n}）</button></div></div>`;
      el.querySelectorAll('.dive-roll-item').forEach(b => b.onclick = () => { const i = +b.dataset.i; pick.has(i) ? pick.delete(i) : pick.add(i); render(); });
      el.querySelector('.dive-roll-none').onclick = () => {
        if (!roll.length) return close();
        UIManager.confirmBig ? UIManager.confirmBig({ title: '这次的照片都不要了？', body: `<p>${roll.length} 张潜水照片不会放进相册，之后也找不回来。</p><p>（图鉴和探索分已经记下了，不受影响。）</p>`, ok: '都不要' }, close) : close();
      };
      el.querySelector('.dive-roll-save').onclick = () => {
        const chosen = [...pick].sort((a, b) => a - b).map(i => roll[i]);
        const go = () => { let ok = 0; for (const p of chosen) { const { isNew, rare, ...rec } = p; const r = Album.add(rec); if (r) { ok++; GameBus.emit('photo:taken', r); } } close(); if (ok) Game.notify(`${ok} 张潜水照片放进了相册`, 'success'); };
        if (over && UIManager.confirmBig) UIManager.confirmBig({ title: `相册会挪走 ${over} 张旧照片`, body: `<p>相册最多 ${ALBUM_MAX} 张。放进这 ${chosen.length} 张，会挪走最早的 ${over} 张。</p>`, ok: '确定替换', danger: true }, go);
        else go();
      };
    };
    const close = () => { el.remove(); this.clear(); document.getElementById('dive-roll-chip')?.remove(); if (UIManager.active === 'album') UIManager.refresh('album'); };
    render(); document.body.appendChild(el);
  },
};
