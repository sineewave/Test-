'use strict';
// AquaWorld — V4-P 手机 App 化：PWA 安装、离线缓存更新提示、存档保护与导出/导入、全屏手机细节。
/* Loaded from <head> before every other script, so everything that touches game globals
   (Game, UIManager, SaveSystem, icon) runs lazily: on DOMContentLoaded or on a tap.
   On file:// (double-clicked index.html, single-file build) the install / service-worker parts
   stay silent and hidden; save export / import works everywhere. */
const PWA = (() => {
  const ua = navigator.userAgent || '';
  // The single-file build (data-build="single") has no manifest / sw.js / icons next to it, even when served over http.
  const web = /^https?:$/.test(location.protocol) && document.documentElement.dataset.build !== 'single';
  const ios = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const wechat = /MicroMessenger/i.test(ua);
  const iosSafari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|MicroMessenger|QQ\//.test(ua);
  const standalone = () => navigator.standalone === true ||
    ['standalone', 'fullscreen', 'minimal-ui'].some(m => window.matchMedia?.(`(display-mode: ${m})`).matches);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, s) => (typeof icon === 'function' ? icon(n, s) : '');
  // Game / UIManager / SaveSystem are top-level consts in later scripts: not on window, so look them up lazily.
  const getGame = () => (typeof Game !== 'undefined' ? Game : null);
  const UI = () => (typeof UIManager !== 'undefined' ? UIManager : null);
  const save = () => { try { getGame()?._autosave?.(); } catch (e) {} };

  const P = {
    web, ios, android, wechat, iosSafari, standalone,
    deferred: null,      // beforeinstallprompt event (Android / desktop Chrome / Edge)
    installed: false,    // appinstalled fired this session
    reg: null,           // ServiceWorkerRegistration
    waiting: null,       // a new service worker waiting to take over
    persisted: null,     // navigator.storage.persisted() result (null = unknown / unsupported)
    _reloading: false,

    /** Show the 「安装到主屏幕」 entry? Never on file:// or when already running as an app. */
    canOfferInstall() { return web && !standalone() && !this.installed; },

    /* ---------------- <head>: manifest + icons (http/https only, so file:// never fetches them) ---------------- */
    _links() {
      if (!web) return;
      const add = (rel, href, extra) => { const l = document.createElement('link'); l.rel = rel; l.href = href; Object.assign(l, extra || {}); document.head.appendChild(l); };
      add('manifest', 'manifest.webmanifest');
      add('icon', 'icons/favicon-32.png', { type: 'image/png' });
      add('apple-touch-icon', 'icons/apple-touch-icon.png');
    },

    /* ---------------- service worker: offline cache + 「有新版本」 ---------------- */
    _sw() {
      if (!web || !('serviceWorker' in navigator)) return;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!this._reloading) return; // only reload when the player tapped 「刷新」
        location.reload();
      });
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').then(reg => {
          this.reg = reg;
          // A dev (unstamped) worker skips waiting by itself: only prompt for one that is still waiting a moment later.
          const watch = w => { if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) setTimeout(() => { if (w.state === 'installed') this._onWaiting(w); }, 400); }); };
          if (reg.waiting && navigator.serviceWorker.controller) this._onWaiting(reg.waiting);
          watch(reg.installing);
          reg.addEventListener('updatefound', () => watch(reg.installing));
          // Coming back to the app is when phones look for updates.
          document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
        }).catch(e => console.warn('service worker not registered', e));
      });
    },
    _onWaiting(w) {
      this.waiting = w;
      let b = document.getElementById('pwa-update');
      if (!b) {
        b = document.createElement('div'); b.id = 'pwa-update'; b.setAttribute('role', 'status');
        b.innerHTML = `<button type="button" class="pwa-update-go">${ic('sparkle', 16)}<span>有新版本，点击刷新</span></button><button type="button" class="pwa-update-x" aria-label="稍后再说">×</button>`;
        b.querySelector('.pwa-update-go').onclick = () => this.applyUpdate();
        b.querySelector('.pwa-update-x').onclick = () => b.remove(); // 设置 → 检查更新 still offers 刷新
        document.body.appendChild(b);
      }
    },
    /** Save, let the waiting worker take over, reload into the new version. */
    applyUpdate() {
      save();
      const w = this.waiting || this.reg?.waiting;
      if (!w) { location.reload(); return; }
      this._reloading = true;
      w.postMessage({ type: 'skipWaiting' });
      setTimeout(() => location.reload(), 3000); // fallback if controllerchange never comes
    },
    checkUpdate() {
      if (!this.reg) return Promise.resolve(false);
      return this.reg.update().then(() => !!(this.reg.waiting || this.reg.installing)).catch(() => false);
    },

    /* ---------------- install ---------------- */
    _install() {
      window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.deferred = e; this._refreshUI(); });
      window.addEventListener('appinstalled', () => { this.installed = true; this.deferred = null; this._refreshUI(); this._toast('已安装到主屏幕，以后从桌面图标打开就像 App 一样'); });
    },
    /** The install entry: the browser's own prompt when it gave us one, otherwise the illustrated guide. */
    install() {
      if (this.deferred) {
        const e = this.deferred; this.deferred = null;
        e.prompt();
        (e.userChoice || Promise.resolve({})).then(c => { if (c.outcome === 'accepted') this.installed = true; this._refreshUI(); });
        return;
      }
      this.showGuide();
    },
    showGuide() {
      const share = `<svg class="pwa-glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>`;
      const plus = `<svg class="pwa-glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>`;
      const dots = `<svg class="pwa-glyph" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>`;
      const app = `<img class="pwa-mini-icon" src="icons/apple-touch-icon.png" alt="">`;
      let title, steps, phone = '';
      if (wechat) {
        title = '先用浏览器打开';
        steps = [
          [`<b>···</b>`, '点右上角的 <b>···</b>'],
          [`${ic('wave', 20)}`, `选「<b>在浏览器打开</b>」（iPhone 选 Safari）`],
          [plus, '再点一次「安装到主屏幕」，按提示添加'],
        ];
      } else if (ios) {
        title = 'iPhone / iPad 安装步骤';
        steps = [
          [share, iosSafari ? '点 Safari 底部（iPad 在右上）的 <b>分享</b> 按钮' : '请先用 <b>Safari</b> 打开本页，再点 <b>分享</b> 按钮'],
          [plus, '往下滑，点「<b>添加到主屏幕</b>」'],
          [app, '点右上角「<b>添加</b>」，桌面就出现「深海水族馆」'],
        ];
        // Illustration: a mini Safari toolbar with the share button highlighted, then the share menu row.
        phone = `<div class="pwa-phone" aria-hidden="true">
          <div class="pwa-phone-screen"><div class="pwa-phone-app">${app}<span>深海水族馆</span></div>
            <div class="pwa-share-menu"><div class="pwa-share-row">拷贝</div><div class="pwa-share-row hi">添加到主屏幕 ${plus}</div><div class="pwa-share-row">添加书签</div></div></div>
          <div class="pwa-phone-bar"><span>‹</span><span>›</span><span class="hi">${share}</span><span>□</span><span>⧉</span></div>
          <div class="pwa-arrow">↓</div>
        </div>`;
      } else {
        title = '安装到主屏幕';
        steps = [
          [dots, '点浏览器右上角的 <b>⋮</b> 菜单'],
          [plus, '选「<b>安装应用</b>」或「<b>添加到主屏幕</b>」'],
          [app, '确认后桌面出现「深海水族馆」图标'],
        ];
      }
      this.sheet(`<h3 class="pwa-sheet-title">${ic('home', 20)}${title}</h3>
        ${phone}
        <ol class="pwa-steps">${steps.map(([g, t], i) => `<li><span class="pwa-step-n">${i + 1}</span><span class="pwa-step-g">${g}</span><span class="pwa-step-t">${t}</span></li>`).join('')}</ol>
        <p class="pwa-note">装好后全屏、离线也能玩，有自己的图标。${ios ? '<br>注意：主屏幕版和 Safari 的存档是分开的，可以用「存档 → 备份存档」搬过去。' : ''}</p>
        <div class="pwa-sheet-actions"><button type="button" class="btn btn-primary" onclick="PWA.closeSheet()">知道了</button></div>`, 'pwa-guide');
    },

    /* ---------------- save safety: persistent storage + export / import ---------------- */
    _persist() {
      const st = navigator.storage;
      if (!web || !st || !st.persisted) return;
      st.persisted().then(p => {
        this.persisted = p;
        if (!p && st.persist) return st.persist().then(ok => { this.persisted = ok; });
      }).catch(() => {});
    },
    _payload() {
      let saves = {};
      try { saves = SaveSystem.getAll(); } catch (e) {}
      return { app: 'AquaWorld', type: 'saves', v: 1, at: new Date().toISOString(), saves };
    },
    _hasSaves() { try { return Object.keys(SaveSystem.getAll()).length > 0; } catch (e) { return false; } },
    _b64(s) { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); },
    _unb64(s) { const bin = atob(s.replace(/\s+/g, '')); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); },
    // V6 save code: AQW2 = UTF-8 → LZW (9–16-bit codes, width derived from the code index on both sides) → base64.
    // Saves are very repetitive JSON, so this is several times shorter than AQW1 (plain base64), and it needs no
    // CompressionStream (missing on iPadOS 15). AQW1 codes still import.
    _lzw(bytes) {
      const n = bytes.length; if (!n) return new Uint8Array(0);
      const dict = new Map(); let next = 256, w = bytes[0], k = 0;
      const out = []; let acc = 0, nb = 0;
      const put = code => { k++; const width = Math.min(16, Math.max(9, 32 - Math.clz32(256 + k - 2)));
        acc |= code << nb; nb += width; while (nb >= 8) { out.push(acc & 255); acc >>>= 8; nb -= 8; } };
      for (let i = 1; i < n; i++) {
        const c = bytes[i], key = w * 256 + c, hit = dict.get(key);
        if (hit !== undefined) { w = hit; continue; }
        put(w); if (next < 65536) dict.set(key, next++); w = c;
      }
      put(w); if (nb > 0) out.push(acc & 255);
      return Uint8Array.from(out);
    },
    _unlzw(data) {
      let pos = 0, acc = 0, nb = 0, k = 0;
      const get = () => { k++; const width = Math.min(16, Math.max(9, 32 - Math.clz32(256 + k - 2)));
        while (nb < width) { if (pos >= data.length) return -1; acc |= data[pos++] << nb; nb += 8; }
        const v = acc & ((1 << width) - 1); acc >>>= width; nb -= width; return v; };
      const pre = new Int32Array(65536), last = new Uint8Array(65536), first = new Uint8Array(65536), len = new Int32Array(65536);
      for (let i = 0; i < 256; i++) { pre[i] = -1; last[i] = i; first[i] = i; len[i] = 1; }
      let size = 256; const out = [];
      const emit = c => { const L = len[c], start = out.length; out.length += L; for (let j = L - 1; j >= 0; j--) { out[start + j] = last[c]; c = pre[c]; } };
      let w = get(); if (w < 0) return new Uint8Array(0); if (w > 255) throw new Error('bad code'); emit(w);
      for (;;) {
        const c = get(); if (c < 0) break;
        let fb;
        if (c < size) fb = first[c]; else if (c === size) fb = first[w]; else throw new Error('bad code');
        if (size < 65536) { pre[size] = w; last[size] = fb; first[size] = first[w]; len[size] = len[w] + 1; size++; }
        emit(c); w = c;
      }
      return Uint8Array.from(out);
    },
    _binB64(u8) { let o = ''; for (let i = 0; i < u8.length; i += 0x8000) o += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(o); },
    exportCode(payload) {
      const json = JSON.stringify(payload || this._payload());
      try { return 'AQW2:' + this._binB64(this._lzw(new TextEncoder().encode(json))); }
      catch (e) { return 'AQW1:' + this._b64(json); }
    },
    /** While a game is running, the code carries just that slot (much shorter); on the title screen, every slot. */
    _codePayload() {
      const p = this._payload(), G = getGame();
      if (G && G.slotId && p.saves && p.saves[G.slotId]) p.saves = { [G.slotId]: p.saves[G.slotId] };
      return p;
    },
    exportFile() {
      if (!this._hasSaves()) { this._toast('还没有存档可以导出'); return; }
      save();
      const d = new Date(), pad = n => String(n).padStart(2, '0');
      const name = `AquaWorld_save_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.json`;
      const blob = new Blob([JSON.stringify(this._payload())], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      this._toast(`已导出 ${name}`);
    },
    copyCode() {
      if (!this._hasSaves()) { this._toast('还没有存档可以导出'); return; }
      save();
      const code = this.exportCode(this._codePayload());
      const done = () => this._toast('存档码已复制，粘贴到备忘录或发给自己保存');
      const fallback = () => this.sheet(`<h3 class="pwa-sheet-title">${ic('save', 20)}存档码</h3>
        <p class="pwa-note">长按全选并复制，保存到备忘录。导入时粘贴回来即可。</p>
        <textarea class="pwa-code" readonly>${esc(code)}</textarea>
        <div class="pwa-sheet-actions"><button type="button" class="btn btn-primary" onclick="PWA.closeSheet()">完成</button></div>`, 'pwa-code-sheet');
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, fallback); else fallback();
    },
    pickFile() {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
      inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; f.text().then(t => this.importText(t), () => this._toast('读不了这个文件')); };
      inp.click();
    },
    pasteSheet() {
      this.sheet(`<h3 class="pwa-sheet-title">${ic('save', 20)}粘贴存档码</h3>
        <p class="pwa-note">把之前复制的存档码（AQW 开头）或导出的 .json 内容粘贴到这里。</p>
        <textarea class="pwa-code" id="pwa-paste" placeholder="AQW2:…"></textarea>
        <div class="pwa-sheet-actions"><button type="button" class="btn" onclick="PWA.closeSheet()">取消</button><button type="button" class="btn btn-primary" onclick="PWA.importText(document.getElementById('pwa-paste').value)">读取</button></div>`, 'pwa-paste-sheet');
    },
    /** Parse an export (JSON text or AQW1: code). Returns { slotId: save } or throws a player-facing message. */
    parse(text) {
      let t = String(text || '').trim();
      if (!t) throw new Error('内容是空的');
      if (/^AQW1:/i.test(t)) { try { t = this._unb64(t.slice(5)); } catch (e) { throw new Error('存档码不完整，请重新复制'); } }
      else if (/^AQW2:/i.test(t)) { // V6: compressed code
        try { const bin = atob(t.slice(5).replace(/\s+/g, '')); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); t = new TextDecoder().decode(this._unlzw(u8)); }
        catch (e) { throw new Error('存档码不完整，请重新复制'); }
      }
      let o; try { o = JSON.parse(t); } catch (e) { throw new Error('这不是 AquaWorld 的存档'); }
      const saves = o && o.app === 'AquaWorld' ? o.saves : o; // also accept the raw localStorage value
      const out = {};
      for (const [k, s] of Object.entries(saves || {})) {
        if (!/^[1-9]\d*$/.test(k) || !s || typeof s !== 'object' || !s.data || !Array.isArray(s.data.tankFish)) continue;
        // V6 fix: migrate wrappers park data in Game._*Pending; a dry-run parse must not leak it into the next new game
        const G0 = getGame(), saved = {}; if (G0) for (const key of Object.keys(G0)) if (/Pending$/.test(key)) saved[key] = G0[key];
        let okMig = true;
        try { SaveSystem.migrate(JSON.parse(JSON.stringify(s.data))); } catch (e) { okMig = false; } // must load cleanly
        finally { if (G0) { for (const key of Object.keys(G0)) if (/Pending$/.test(key)) G0[key] = (key in saved) ? saved[key] : null; } }
        if (!okMig) continue;
        out[k] = s;
      }
      if (!Object.keys(out).length) throw new Error('里面没有找到可用的存档');
      return out;
    },
    importText(text) {
      let saves;
      try { saves = this.parse(text); } catch (e) { this._toast(e.message || '导入失败'); return; }
      const cur = SaveSystem.getAll();
      const ids = Object.keys(saves).sort();
      const rows = ids.map(i => `<li><b>档位 ${esc(i)}</b> ${esc(saves[i].name)}<small>${esc(saves[i].date || '')}${cur[i] ? ' · <span class="pwa-warn">会覆盖现有档位</span>' : ''}</small></li>`).join('');
      this._pending = saves;
      this.sheet(`<h3 class="pwa-sheet-title">${ic('save', 20)}导入存档</h3>
        <ul class="pwa-import-list">${rows}</ul>
        <div class="pwa-sheet-actions"><button type="button" class="btn" onclick="PWA.closeSheet()">取消</button><button type="button" class="btn btn-primary" onclick="PWA.confirmImport()">导入</button></div>`, 'pwa-import-sheet');
    },
    confirmImport() {
      const saves = this._pending; this._pending = null;
      if (!saves) return;
      const G = getGame(), running = !!(G && G.state && !document.getElementById('game-shell')?.classList.contains('hidden'));
      // Keep the running game's progress unless the import replaces its slot.
      if (running && G.slotId && !saves[G.slotId]) { try { G._autosave(); } catch (e) {} }
      const all = SaveSystem.getAll();
      Object.assign(all, saves);
      try { localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); }
      catch (e) { this._toast('保存失败：浏览器存储空间不足'); return; }
      this.closeSheet();
      if (running) {
        // The imported slot is now the truth: stop autosave from writing the old run over it, back to the title.
        G.slotId = null; clearTimeout(G._autosaveTimer); G._autosaveTimer = null;
        this._toast('导入成功，正在回到标题画面…');
        setTimeout(() => location.reload(), 600);
      } else {
        try { if (typeof _initTitleSlots === 'function') _initTitleSlots(); } catch (e) {}
        this._toast(`导入成功：${Object.keys(saves).length} 个档位`);
      }
    },

    /* ---------------- bottom sheet + toast (work on the title screen too) ---------------- */
    sheet(html, cls) {
      this.closeSheet(true);
      const w = document.createElement('div'); w.id = 'pwa-sheet'; w.className = 'pwa-sheet-wrap';
      w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
      w.innerHTML = `<div class="pwa-sheet ${cls || ''}">${html}</div>`;
      w.addEventListener('click', e => { if (e.target === w) this.closeSheet(); });
      document.body.appendChild(w);
      requestAnimationFrame(() => w.classList.add('show'));
      return w;
    },
    closeSheet(instant) { const w = document.getElementById('pwa-sheet'); if (!w) return; if (instant) w.remove(); else { w.classList.remove('show'); setTimeout(() => w.remove(), 180); } },
    _toast(msg) {
      let t = document.getElementById('pwa-toast');
      if (!t) { t = document.createElement('div'); t.id = 'pwa-toast'; t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
      t.textContent = msg; t.classList.add('show');
      clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2800);
    },

    /* ---------------- UI entries: 设置 / 存档 panels and the title screen ---------------- */
    _settingsHTML() {
      if (!web) return '';
      const rows = [];
      if (this.canOfferInstall()) rows.push(`<div class="settings-row"><span class="settings-row-label">${ic('home', 20)}<span>安装到主屏幕<small class="settings-hint">像 App 一样全屏打开，离线也能玩</small></span></span><button class="btn btn-sm btn-primary" id="pwa-install-btn" onclick="PWA.install()">安装</button></div>`);
      else rows.push(`<div class="settings-row"><span class="settings-row-label">${ic('check', 20)}<span>已作为 App 运行<small class="settings-hint">从桌面图标打开，离线也能玩</small></span></span></div>`);
      if (this.persisted !== null) rows.push(`<div class="settings-row"><span class="settings-row-label">${ic('save', 20)}<span>存档保护<small class="settings-hint">${this.persisted ? '已开启：浏览器不会自动清理存档' : '浏览器可能清理长期不用的存档，建议安装到主屏幕并定期备份'}</small></span></span><span class="pwa-pill${this.persisted ? ' on' : ''}">${this.persisted ? '已开启' : '未开启'}</span></div>`);
      if (this.reg) rows.push(`<div class="settings-row"><span class="settings-row-label">${ic('sparkle', 20)}<span>检查更新<small class="settings-hint">${this.waiting ? '新版本已下载好' : '有网时会自动检查'}</small></span></span><button class="btn btn-sm" onclick="${this.waiting ? 'PWA.applyUpdate()' : 'PWA._manualCheck()'}">${this.waiting ? '刷新' : '检查'}</button></div>`);
      return `<div class="settings-section pwa-settings"><div class="section-head">${ic('home', 16)}手机 App</div><div class="settings-card">${rows.join('')}</div></div>`;
    },
    _manualCheck() { this._toast('正在检查更新…'); this.checkUpdate().then(has => { if (!has) this._toast('已经是最新版本'); }); },
    _backupHTML() {
      return `<div class="section-head">${ic('save', 16)}备份存档</div>
      <div class="pwa-backup">
        <p class="pwa-backup-hint">换手机、换浏览器或安装到主屏幕后，用它把存档搬过去。${ios ? 'iPhone 主屏幕版和 Safari 的存档是分开的。' : ''}</p>
        <div class="pwa-backup-btns">
          <button type="button" class="btn btn-sm" onclick="PWA.exportFile()">${ic('save', 14)}导出文件</button>
          <button type="button" class="btn btn-sm" onclick="PWA.copyCode()">${ic('codex', 14)}复制存档码</button>
          <button type="button" class="btn btn-sm" onclick="PWA.pickFile()">${ic('plus', 14)}导入文件</button>
          <button type="button" class="btn btn-sm" onclick="PWA.pasteSheet()">${ic('plus', 14)}粘贴存档码</button>
        </div>
      </div>`;
    },
    _wrapPanels() {
      const U = UI(); if (!U || U._pwaWrapped) return; U._pwaWrapped = true;
      const oSet = U._settings, oSave = U._save;
      if (oSet) U._settings = function (gs) { const r = oSet.call(this, gs); const el = this._c('settings'); if (el) el.insertAdjacentHTML('beforeend', P._settingsHTML()); return r; };
      if (oSave) U._save = function (gs) { const r = oSave.call(this, gs); const el = this._c('save'); if (el) el.insertAdjacentHTML('beforeend', P._backupHTML()); return r; };
    },
    _titleBar() {
      const panel = document.getElementById('title-save-panel'); if (!panel) return;
      let bar = document.getElementById('pwa-title-bar');
      if (!bar) { bar = document.createElement('div'); bar.id = 'pwa-title-bar'; panel.appendChild(bar); }
      bar.innerHTML = `<button type="button" class="pwa-title-link" onclick="PWA.importMenu()">${ic('save', 15)}导入存档</button>` +
        (this.canOfferInstall() ? `<button type="button" class="pwa-title-link" id="pwa-title-install" onclick="PWA.install()">${ic('home', 15)}安装到主屏幕</button>` : '');
    },
    importMenu() {
      this.sheet(`<h3 class="pwa-sheet-title">${ic('save', 20)}导入存档</h3>
        <p class="pwa-note">从「存档 → 备份存档」导出的文件或存档码恢复。</p>
        <div class="pwa-sheet-actions col"><button type="button" class="btn" onclick="PWA.closeSheet(true);PWA.pickFile()">选择 .json 文件</button><button type="button" class="btn" onclick="PWA.pasteSheet()">粘贴存档码</button><button type="button" class="btn" onclick="PWA.closeSheet()">取消</button></div>`, 'pwa-import-menu');
    },
    _refreshUI() {
      this._titleBar();
      try { if (UI()?.active === 'settings') UI().refresh('settings'); } catch (e) {}
    },

    /* ---------------- phone polish ---------------- */
    _guards() {
      document.documentElement.classList.add('pwa-ready');
      if (standalone()) document.documentElement.classList.add('pwa-standalone');
      // iOS ignores user-scalable=no; block pinch zoom gestures explicitly (canvas games never want them).
      document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
      // Long-press context menu on game UI (not on text fields).
      document.addEventListener('contextmenu', e => { if (!e.target.closest?.('input, textarea, [contenteditable]')) e.preventDefault(); });
      // Chrome may freeze / discard a backgrounded app: save on the way out (Game already saves on pagehide / hidden).
      document.addEventListener('freeze', () => { save(); });
      // Installed app: the Android back gesture closes the open panel first and needs a second press to leave.
      if (standalone() && history.pushState) {
        let armed = 0;
        history.pushState({ aqw: 1 }, '');
        window.addEventListener('popstate', () => {
          const U = UI();
          if (document.getElementById('pwa-sheet')) { this.closeSheet(); history.pushState({ aqw: 1 }, ''); return; }
          if (U && U.active) { U.closePanel(); history.pushState({ aqw: 1 }, ''); return; }
          if (Date.now() - armed < 2000) { save(); history.back(); return; }
          armed = Date.now();
          save();
          this._toast('已自动存档 · 再按一次返回退出');
          history.pushState({ aqw: 1 }, '');
        });
      }
    },

    _boot() {
      this._wrapPanels(); this._titleBar(); this._guards(); this._persist();
    },
  };

  P._links(); P._sw(); P._install();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => P._boot());
  else P._boot();
  return P;
})();
