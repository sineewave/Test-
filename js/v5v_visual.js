'use strict';
// AquaWorld — V5-V 视觉升级：小镇时段色调与季节粒子、水族馆大厅调色、场景切换的气泡转场
/* ============================================
   V5-V VISUAL PASS (hooks only; the art lives in js/render/atmos.js)
   - Town (#city-view, SVG): the clock tint, sky stops and night lights follow Atmos.palette() smoothly
     (inline styles over the old 4-step data-tod rules), and a small canvas over the map drifts the season's
     particles (petals / leaves / snow / fireflies). Its loop only runs while the town is on screen.
   - Aquarium hall (ExpoView): the hall walls / floor take the time-of-day grade; the lit fish windows don't.
   - Scene transition: a quick bubble iris over the viewport whenever Game.switchScene changes scene
     (pointer-events: none, ~360 ms; a plain fade at 低; nothing with prefers-reduced-motion).
   ============================================ */
const V5Visual = {
  /* ---------- town ---------- */
  town: { fx: null, cv: null, raf: 0, key: '', last: 0 },
  townAmbient() {
    const v = document.getElementById('city-view'); if (!v || typeof Atmos === 'undefined') return;
    const P = Atmos.palette(undefined, undefined, true), key = P.key + '|' + (typeof getCurrentSeason === 'function' ? getCurrentSeason() : '');
    const T = this.town;
    if (T.key !== key) {
      T.key = key;
      // multiply tint: the ambient light, eased toward white so the storybook colours survive the day
      const a = P.amb, st = Atmos.seasonTint(), k = P.night > 0.2 ? 1 : 0.85;
      let tint = Atmos.mix([255, 255, 255], a, k); if (st) tint = tint.map((c, i) => c * (1 - 0.5 * (1 - st[i] / 255)));
      const rect = v.querySelector('.cm-tint'); if (rect) rect.style.fill = Atmos.css(tint);
      const stops = document.querySelectorAll('#cm-sky stop');
      if (stops.length >= 3) { stops[0].setAttribute('stop-color', Atmos.css(P.sky.top)); stops[1].setAttribute('stop-color', Atmos.css(P.sky.mid)); stops[2].setAttribute('stop-color', Atmos.css(P.sky.hor)); }
      const night = v.querySelector('.cm-night'); if (night) night.style.opacity = String(Math.round(Math.min(1, P.lamp * 1.15) * 100) / 100);
      v.dataset.phase = P.phase;
      v.style.setProperty('--atm-warm', P.warm.toFixed(2));
    }
    this._townLoop();
  },
  _townLoop() {
    const T = this.town, v = document.getElementById('city-view'); if (!v) return;
    if (!T.cv) {
      T.cv = document.createElement('canvas'); T.cv.id = 'v5v-town-fx'; T.cv.setAttribute('aria-hidden', 'true');
      const labels = document.getElementById('town-labels'); v.insertBefore(T.cv, labels || null);
      T.fx = new SeasonFX(60);
    }
    if (T.raf) return;
    T.last = performance.now();
    const step = now => {
      const shown = v.style.display !== 'none' && typeof Game !== 'undefined' && Game.scene === 'city' && !document.hidden;
      if (!shown) { T.raf = 0; const x = T.cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, T.cv.width, T.cv.height); return; }
      const dt = Math.min(0.05, (now - T.last) / 1000); T.last = now;
      const r = v.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, typeof Quality !== 'undefined' ? Quality.dprCap() : 2, 2);
      const W = Math.round(r.width), H = Math.round(r.height);
      if (T.cv.width !== Math.round(W * dpr) || T.cv.height !== Math.round(H * dpr)) { T.cv.width = Math.round(W * dpr); T.cv.height = Math.round(H * dpr); }
      const x = T.cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      const kind = Atmos.seasonKinds('town').filter(k => k !== 'shimmer')[0] || null;
      const box = kind === 'firefly' ? { x: 0, y: H * 0.3, w: W, h: H * 0.6 } : { x: 0, y: 0, w: W, h: H };
      T.fx.update(dt, kind, box, { wind: Atmos.wind(now / 1000), heavy: (() => { try { return Clock.baseWeather() !== 'sunny'; } catch (e) { return false; } })() });
      T.fx.draw(x, 0.95);
      T.raf = requestAnimationFrame(step);
    };
    T.raf = requestAnimationFrame(step);
  },

  /* ---------- scene transition ---------- */
  _wipeEl: null,
  wipe(from, to) {
    if (from === to || !from) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const vp = document.getElementById('viewport'); if (!vp) return;
    let el = this._wipeEl;
    if (!el || !el.isConnected) {
      el = this._wipeEl = document.createElement('div'); el.id = 'v5v-wipe'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = Array.from({ length: 9 }, (_, i) => `<i style="--i:${i}"></i>`).join('');
      vp.appendChild(el);
    }
    el.classList.remove('go'); void el.offsetWidth; // restart the animation
    el.classList.toggle('lite', typeof Atmos !== 'undefined' && !Atmos.fx.on);
    el.classList.add('go');
    clearTimeout(this._wipeT); this._wipeT = setTimeout(() => el.classList.remove('go'), 520);
  },
};

(() => {
  // town hook
  if (typeof UIManager !== 'undefined' && UIManager._cityAmbient) {
    const orig = UIManager._cityAmbient;
    UIManager._cityAmbient = function () { orig.apply(this, arguments); try { V5Visual.townAmbient(); } catch (e) { console.warn('V5 town', e); } };
  }
  // aquarium hall: grade the hall (not the lit windows)
  if (typeof ExpoView !== 'undefined' && ExpoView._drawHall) {
    const orig = ExpoView._drawHall;
    ExpoView._drawHall = function (g, W, H) {
      orig.call(this, g, W, H);
      if (typeof Atmos !== 'undefined') Atmos.grade(g, W, H, { k: 0.55, horizon: this.floorY });
    };
  }
  // scene transition
  if (typeof Game !== 'undefined' && Game.switchScene) {
    const orig = Game.switchScene;
    Game.switchScene = function (s) {
      const from = this.scene;
      const r = orig.apply(this, arguments);
      try { if (this.state && from && from !== s) V5Visual.wipe(from, s); } catch (e) { /* decoration */ }
      return r;
    };
  }
})();
