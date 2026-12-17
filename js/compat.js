'use strict';
// AquaWorld — compatibility shims for older browsers (loaded first, from <head>).
// iPadOS / iOS 15 and older Safari have no canvas roundRect(): every call threw, so a frame stopped
// right after the background (no furniture, no cat, no fish). These fill the gaps with the same output.
(function () {
  function roundRect(x, y, w, h, r) {
    // Normalise radii like the spec: number | DOMPointInit | array of 1–4 of them.
    let rs = Array.isArray(r) ? r : [r === undefined ? 0 : r];
    rs = rs.map(v => (typeof v === 'object' && v !== null ? +(v.x || 0) : +v || 0));
    let tl, tr, br, bl;
    if (rs.length === 1) tl = tr = br = bl = rs[0];
    else if (rs.length === 2) { tl = br = rs[0]; tr = bl = rs[1]; }
    else if (rs.length === 3) { tl = rs[0]; tr = bl = rs[1]; br = rs[2]; }
    else { tl = rs[0]; tr = rs[1]; br = rs[2]; bl = rs[3]; }
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    // Scale radii down so adjacent corners never overlap.
    const k = Math.min(1, w / ((tl + tr) || 1), w / ((bl + br) || 1), h / ((tl + bl) || 1), h / ((tr + br) || 1));
    tl *= k; tr *= k; br *= k; bl *= k;
    this.moveTo(x + tl, y);
    this.lineTo(x + w - tr, y);
    if (tr) this.arcTo(x + w, y, x + w, y + tr, tr); else this.lineTo(x + w, y);
    this.lineTo(x + w, y + h - br);
    if (br) this.arcTo(x + w, y + h, x + w - br, y + h, br); else this.lineTo(x + w, y + h);
    this.lineTo(x + bl, y + h);
    if (bl) this.arcTo(x, y + h, x, y + h - bl, bl); else this.lineTo(x, y + h);
    this.lineTo(x, y + tl);
    if (tl) this.arcTo(x, y, x + tl, y, tl); else this.lineTo(x, y);
    this.closePath();
    this.moveTo(x, y);
  }
  const targets = [window.CanvasRenderingContext2D, window.Path2D, window.OffscreenCanvasRenderingContext2D];
  for (const T of targets) if (T && T.prototype && !T.prototype.roundRect) T.prototype.roundRect = roundRect;

  if (!Array.prototype.at) {
    Object.defineProperty(Array.prototype, 'at', { configurable: true, writable: true, value: function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; } });
  }
  if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  if (typeof window.structuredClone !== 'function') window.structuredClone = v => JSON.parse(JSON.stringify(v));

  // A player-visible error note: if something still breaks on a device we can't test, the first error
  // shows once as a small toast and stays readable in 设置 (window.AQW_ERRORS), so it can be screenshotted.
  window.AQW_ERRORS = [];
  const note = (msg, src, line) => {
    const text = String(msg || '未知错误').slice(0, 200) + (src ? ` @ ${String(src).split('/').pop()}:${line || '?'}` : '');
    if (window.AQW_ERRORS.length >= 5 || window.AQW_ERRORS.includes(text)) return;
    window.AQW_ERRORS.push(text);
    if (window.AQW_ERRORS.length === 1) setTimeout(() => {
      try {
        const d = document.createElement('div');
        d.className = 'aqw-err-note';
        d.textContent = '画面出错了，截图发给开发者：' + text;
        d.onclick = () => d.remove();
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 12000);
      } catch (e) { /* ignore */ }
    }, 800);
  };
  window.addEventListener('error', e => note(e.message, e.filename, e.lineno));
  window.addEventListener('unhandledrejection', e => note(e.reason && (e.reason.message || e.reason)));
})();
