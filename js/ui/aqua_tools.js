'use strict';
// AquaWorld — 鱼缸工具栏（喂食 / 清洁 / 布置 / 观赏）、布置托盘、水族馆星级 HUD（阶段 7）
/* ==========================================================================
   Markup: #tank-tools lives inside #feed-fab (index.html); in the tank scene CSS swaps the
   round feed FAB for this tool bar. The decor tray (#p7-tray), the cleaning hint (#p7-hint) and
   the star badge (#p7-hud) are created here inside #viewport.
   ========================================================================== */
const P7_NEED_WORDS = {
  hunger: h => h < 30 ? '吃饱了' : h < 60 ? '有点饿' : h < 85 ? '饿了' : '饿坏了',
  mood: m => m > 75 ? '开心' : m > 45 ? '平静' : m > 25 ? '闷闷不乐' : '难过',
};
/** Fish detail: hunger and mood bars (Game.showFishDetail, tank fish only). */
function _needsBarsHTML(f) {
  if (typeof Aquarium !== 'undefined') Aquarium.ensureFish(f);
  const h = Math.round(f.hunger ?? 20), m = Math.round(f.mood ?? 65);
  const bar = (cls, label, pct, word) => `<div class="p7-need ${cls}"><span class="p7-need-k">${label}</span><span class="p7-need-track"><span class="p7-need-fill" style="width:${pct}%"></span></span><span class="p7-need-v">${word}</span></div>`;
  return `<div class="p7-needs">${bar(h >= 60 ? 'hungry' : 'fed', '饱腹', 100 - h, P7_NEED_WORDS.hunger(h))}${bar(m < 40 ? 'sad' : m > 75 ? 'happy' : 'calm', '心情', m, P7_NEED_WORDS.mood(m))}${h >= 90 ? '<div class="p7-need-note">太饿了，暂时不长个子…喂点鱼粮吧</div>' : ''}</div>`;
}

Object.assign(UIManager, {
  _p7Tool: 'none',

  /** Tool bar buttons. */
  tankTool(name) {
    const tank = Game.tank;
    if (name === 'feed') { this._p7SetTool('none'); this.toggleFeedMenu(); return; }
    if (name === 'observe') { this._p7SetTool('none'); document.getElementById('feed-menu')?.classList.add('hidden'); this.toggleObsMode(); return; }
    document.getElementById('feed-menu')?.classList.add('hidden');
    this._p7SetTool(this._p7Tool === name || name === 'none' ? 'none' : name);
    if (this._p7Tool === 'clean' && Game.state?.tank?.clean >= 99) Game.notify('玻璃已经亮晶晶的啦', 'info');
    if (!tank) return;
  },
  _p7SetTool(name) {
    this._p7Tool = name;
    Game.tank?.p7SetTool(name);
    document.querySelectorAll('#tank-tools .tt-btn').forEach(b => b.classList.toggle('on', b.dataset.tool === name));
    const shell = document.getElementById('game-shell'); if (shell) shell.dataset.tool = name;
    this._p7Hint(name === 'clean');
    this._p7Tray(name === 'decor');
  },

  /* ---------- cleaning hint ---------- */
  _p7Hint(show) {
    let el = document.getElementById('p7-hint');
    if (!show) { el?.classList.add('hidden'); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'p7-hint'; el.className = 'p7-hint';
      document.getElementById('viewport').appendChild(el);
    }
    el.innerHTML = `${icon('sparkle', 18)}<span>按住拖动，擦掉玻璃上的青苔<small>每次清洁消耗 ${AQ.CLEAN_COST} 体力</small></span><button class="btn btn-sm" onclick="UIManager.tankTool('none')">完成</button>`;
    el.classList.remove('hidden');
  },

  /* ---------- decor tray ---------- */
  _p7Tray(show) {
    let el = document.getElementById('p7-tray');
    if (!show) { el?.classList.add('hidden'); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'p7-tray'; el.className = 'p7-tray';
      el.setAttribute('role', 'region'); el.setAttribute('aria-label', '布置');
      document.getElementById('viewport').appendChild(el);
    }
    el.classList.remove('hidden');
    this.p7DecorRefresh(true);
  },
  p7OverTray(cx, cy) {
    const el = document.getElementById('p7-tray'); if (!el || el.classList.contains('hidden')) return false;
    const r = el.getBoundingClientRect();
    return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
  },
  p7DecorRefresh(full) {
    const el = document.getElementById('p7-tray'); if (!el || el.classList.contains('hidden') || !Game.state) return;
    const gs = Game.state, b = Aquarium.beauty(gs), sel = Game.tank?._p7?.sel;
    const ids = Object.keys(DECOR_DEFS).filter(id => Aquarium.owned(id, gs) > 0);
    const themes = Object.keys(DECOR_SETS).map(k => {
      const n = b.sets[k] || 0, on = b.themes.some(t => t.id === k);
      return `<span class="p7-theme ${on ? 'on' : ''}" style="--tc:${DECOR_SETS[k].color}" title="同一主题摆满 3 件：美观度加成">${DECOR_SETS[k].name} ${Math.min(n, 3)}/3</span>`;
    }).join('');
    const sig = ids.map(id => `${id}:${Aquarium.free(id, gs)}`).join(',') + '|' + b.total + '|' + (sel ? sel.id + sel.flip + sel.scale : '');
    if (!full && el._sig === sig) return;
    el._sig = sig;
    el.innerHTML = `
      <div class="p7-tray-head">
        <b>${icon('palette', 18)}布置</b>
        <span class="p7-beauty" title="美观度 = 装饰美观 × 主题加成 × 水草覆盖">${icon('sparkle', 14)}美观度 <b>${b.total}</b>${b.theme > 1 ? `<i>主题 ×${b.theme.toFixed(2)}</i>` : ''}</span>
        <span class="p7-themes">${themes}</span>
        <button class="btn btn-sm btn-primary p7-done" onclick="UIManager.tankTool('none')">完成</button>
      </div>
      ${sel ? `<div class="p7-sel"><span class="p7-sel-name">${_esc(DECOR_DEFS[sel.id]?.name || '')}</span>
        <button class="btn btn-sm" data-act="flip">翻转</button><button class="btn btn-sm" data-act="big">放大</button><button class="btn btn-sm" data-act="small">缩小</button><button class="btn btn-sm p7-rm" data-act="remove">收起</button></div>`
        : `<div class="p7-tip">点一下或把装饰拖进鱼缸；拖动摆好的装饰可以挪位置，拖回这里就收起</div>`}
      <div class="p7-items">${ids.length ? ids.map(id => {
        const d = DECOR_DEFS[id], free = Aquarium.free(id, gs), set = d.set ? DECOR_SETS[d.set] : null;
        return `<button class="p7-item ${free ? '' : 'none'}" data-id="${id}" ${free ? '' : 'aria-disabled="true"'}>
          <canvas width="72" height="60" data-thumb="${id}"></canvas>
          <span class="p7-item-n">${_esc(d.name)}</span>
          <span class="p7-item-m">${set ? `<i style="background:${set.color}"></i>` : ''}美 ${d.beauty} · ×${free}</span>
        </button>`;
      }).join('') : `<div class="p7-empty">还没有装饰。去城市商场的「鱼缸」货架看看吧～</div>`}</div>`;
    this._injectIcons?.(el);
    el.querySelectorAll('canvas[data-thumb]').forEach(c => this._p7Thumb(c, c.dataset.thumb));
    el.querySelectorAll('.p7-sel [data-act]').forEach(btn => btn.onclick = () => this._p7SelAct(btn.dataset.act));
    el.querySelectorAll('.p7-item').forEach(btn => this._p7BindItem(btn));
  },
  _p7Thumb(c, id) {
    const d = DECOR_DEFS[id], dpr = Math.min(2, devicePixelRatio || 1); if (!d) return;
    c.width = 72 * dpr; c.height = 60 * dpr; c.style.width = '72px'; c.style.height = '60px';
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min(60 / (d.w * 1.15), 50 / (d.h * 1.1));
    Decor.draw(g, { id, flip: false, scale: 1, ph: 0.3 }, 36, 54, s, 1.2, 0.3);
  },
  _p7BindItem(btn) {
    const id = btn.dataset.id;
    let st = null;
    btn.addEventListener('pointerdown', e => { if (Aquarium.free(id) > 0) st = { x: e.clientX, y: e.clientY, drag: false }; });
    btn.addEventListener('pointermove', e => {
      if (!st || st.drag) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st.drag = true; try { btn.releasePointerCapture?.(e.pointerId); } catch (_) { /* */ } Game.tank?.p7BeginNew(id, e); }
    });
    btn.addEventListener('pointerup', () => { setTimeout(() => { st = null; }, 0); });
    btn.addEventListener('click', () => {
      if (st && st.drag) return;
      if (Aquarium.free(id) <= 0) { Game.notify('这件装饰已经全摆进鱼缸啦', 'info'); return; }
      Game.tank?.p7PlaceNew(id); this.p7DecorRefresh();
    });
  },
  _p7SelAct(act) {
    const tank = Game.tank, sel = tank?._p7?.sel; if (!sel) return;
    if (act === 'flip') sel.flip = !sel.flip;
    if (act === 'big') sel.scale = Math.min(1.3, Math.round((sel.scale + 0.15) * 100) / 100);
    if (act === 'small') sel.scale = Math.max(0.7, Math.round((sel.scale - 0.15) * 100) / 100);
    if (act === 'remove') { Game.state.tank.decor = Game.state.tank.decor.filter(d => d !== sel); tank._p7.sel = null; }
    tank._p7DecorChanged(false);
    this.p7DecorRefresh(true);
  },

  /* ---------- star badge ---------- */
  p7Hud() {
    const gs = Game.state, vp = document.getElementById('viewport'); if (!gs || !gs.tank || !vp) return;
    let el = document.getElementById('p7-hud');
    if (!el) {
      el = document.createElement('button'); el.id = 'p7-hud'; el.className = 'p7-hud'; el.type = 'button';
      el.setAttribute('aria-expanded', 'false');
      el.onclick = () => { const on = el.classList.toggle('open'); el.setAttribute('aria-expanded', on); this.p7Hud(); };
      vp.appendChild(el);
    }
    const t = gs.tank, td = Aquarium.today(gs), open = Aquarium.isOpen(), st = t.stars;
    const b = Aquarium.beauty(gs), mood = Math.round(Aquarium.avgMood(gs)), clean = Math.round(t.clean), n = gs.tankFish.length, cap = Aquarium.capacity(gs);
    const avg = t.history.length ? Math.round(t.history.reduce((a, c) => a + c, 0) / t.history.length) : 0, next = AQ.STAR_AT[st];
    const status = !n ? '鱼缸空空的' : open ? `营业中 · 今日 ${td.visitors} 位访客` : Clock.state().minute < AQ.OPEN ? '09:00 开门' : `已打烊 · 今日 ${td.visitors} 位`;
    const key = [st, status, b.total, mood, clean, n, cap, avg, el.classList.contains('open')].join('|');
    if (el._k === key) return;
    el._k = key;
    const row = (k, v, pct, cls = '') => `<div class="p7-hud-row"><span>${k}</span>${pct != null ? `<span class="p7-hud-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>` : ''}<b>${v}</b></div>`;
    el.innerHTML = `<span class="p7-hud-stars" aria-label="水族馆 ${st} 星">${'<i class="on">★</i>'.repeat(st)}${'<i>★</i>'.repeat(5 - st)}</span><span class="p7-hud-st ${open && n ? 'open' : ''}">${status}</span>
      <div class="p7-hud-more">
        ${row('美观度', b.total)}${row('平均心情', mood, mood, mood < 40 ? 'warn' : '')}${row('清洁度', clean + '%', clean, clean < 45 ? 'warn' : '')}
        ${row('鱼', `${n}/${cap}`)}${row('门票', `${Aquarium.ticket(gs)} 金币`)}
        ${row('口碑', next ? `${avg} / ${next}` : `${avg} · 满星`, next ? avg / next * 100 : 100)}
        <div class="p7-hud-note">营业 09:00–18:00 · 每升一星鱼缸容量 +2</div>
      </div>`;
  },
});

(() => {
  const orig = UIManager.updateHUD;
  UIManager.updateHUD = function (...a) { const r = orig.apply(this, a); try { this.p7Hud(); if (this._p7Tool === 'decor') this.p7DecorRefresh(); } catch (e) { console.warn('p7 hud', e); } return r; };
  GameBus.on('scene', s => { if (s !== 'tank' && UIManager._p7Tool !== 'none') UIManager._p7SetTool('none'); });
  GameBus.on('aqua:decor', () => UIManager.p7Hud());
  // shop icons for the new decorations
  if (typeof ICON_FOR !== 'undefined') Object.assign(ICON_FOR, {
    deco_moss: 'plant', deco_fern: 'plant', deco_driftwood: 'plant', deco_diver: 'sparkle', deco_anemone: 'coral',
    deco_lantern: 'lantern', deco_arch: 'stone', deco_chest: 'gift', deco_clam: 'pearl', deco_castle: 'home' });
})();
