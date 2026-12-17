// V4-P phone-app (PWA) playtest:
//  web build — manifest valid + icons, service worker registers and controls, game plays offline,
//              a new build shows 「有新版本，点击刷新」 and the tap moves to the new worker,
//              install entry (beforeinstallprompt + Android/iOS guide), standalone polish + back-button guard;
//  file://   — index.html and the single-file build: no console errors, no PWA bits, save export / import works.
// Usage: node tools/playtests/pwa/playtest.js [--shots DIR]
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const argv = process.argv.slice(2);
const OUT = argv.includes('--shots') ? path.resolve(argv[argv.indexOf('--shots') + 1]) : path.resolve(ROOT, '.smoke/playtests/pwa');
fs.mkdirSync(OUT, { recursive: true });
let failures = 0;
const assert = (c, m) => { if (!c) { console.log('  FAIL:', m); failures++; } else console.log('  ok:', m); };
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const BOOT = () => { Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false; Game.switchScene('aqua'); };

// ---- build the web + single-file versions ----
const VER = 'pwatest';
execFileSync('node', [path.join(ROOT, 'tools/package.js'), VER], { stdio: 'pipe' });
const WEB = path.join(ROOT, 'dist', `AquaWorld_v${VER}_web`);
const SINGLE = path.join(ROOT, 'dist', `AquaWorld_v${VER}`, 'AquaWorld_单文件版.html');

// ---- tiny static server; `bump` rewrites sw.js as if a new build had been uploaded ----
let bump = 0;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(WEB, rel);
  if (!file.startsWith(WEB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  let body = fs.readFileSync(file);
  if (rel === '/sw.js' && bump) body = Buffer.from(body.toString().replace(/const VERSION = "([^"]+)"/, (m, v) => `const VERSION = "${v}-b${bump}"`));
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(body);
});

const pngSize = buf => [buf.readUInt32BE(16), buf.readUInt32BE(20)];
const watch = page => {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  // "Failed to load resource" is judged by URL below: the game probes optional legacy art under assets/images/
  // (never shipped; procedural fallback) — that is pre-existing and not a PWA error. Anything else that fails counts.
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !/\/assets\/images\//.test(r.url())) errors.push(`http ${r.status()}: ${r.url()}`); });
  page.on('requestfailed', r => { if (!/\/assets\/images\//.test(r.url())) errors.push(`request failed: ${r.url()} ${r.failure()?.errorText}`); });
  return errors;
};

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();

  // ================= 1. web build: manifest, icons, service worker, offline =================
  console.log('== web build (Android phone) ==');
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, userAgent: ANDROID_UA });
    const page = await ctx.newPage(); const errors = watch(page);
    await page.goto(BASE); await page.waitForTimeout(400);
    const head = await page.evaluate(() => ({
      manifest: document.querySelector('link[rel=manifest]')?.href, apple: document.querySelector('link[rel=apple-touch-icon]')?.href,
      vp: document.querySelector('meta[name=viewport]').content, theme: document.querySelector('meta[name=theme-color]')?.content,
      capable: document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content, web: PWA.web }));
    assert(head.web && head.manifest && head.manifest.endsWith('manifest.webmanifest'), 'manifest linked on http');
    assert(head.apple && head.apple.endsWith('icons/apple-touch-icon.png'), 'apple-touch-icon linked');
    assert(/viewport-fit=cover/.test(head.vp) && head.theme === '#071624' && head.capable === 'yes', 'viewport-fit=cover, theme-color, apple-mobile-web-app-capable');

    // manifest is valid JSON with what Chrome's installability check wants
    const man = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.webmanifest'), 'utf8'));
    assert(man.name === '深海水族馆 AquaWorld' && man.short_name && /standalone|fullscreen/.test(man.display) && man.orientation === 'portrait', 'manifest name / short_name / display / orientation');
    assert(man.start_url && man.scope && man.theme_color === '#071624' && man.background_color === '#071624', 'manifest start_url / scope / colours');
    for (const ic of man.icons) {
      const r = await page.request.get(BASE + ic.src);
      const [w, h] = pngSize(await r.body());
      assert(r.ok() && `${w}x${h}` === ic.sizes, `icon ${ic.src} ${ic.sizes} (${ic.purpose})`);
    }
    assert(man.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512') && man.icons.some(i => i.purpose === 'any' && i.sizes === '192x192'), 'icons: 192 any + 512 maskable');
    const apple = pngSize(fs.readFileSync(path.join(WEB, 'icons/apple-touch-icon.png')));
    assert(apple[0] === 180 && apple[1] === 180, 'apple-touch-icon is 180x180');

    // service worker
    const ver = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      return new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = e => r(e.data); reg.active.postMessage({ type: 'version' }, [ch.port2]); });
    });
    assert(new RegExp(`^${VER}-[0-9a-f]{10}$`).test(ver), `service worker active and controlling (${ver})`);
    const cached = await page.evaluate(async () => { const c = await caches.open((await caches.keys()).find(k => k.startsWith('aquaworld-'))); return (await c.keys()).map(r => new URL(r.url).pathname); });
    const scripts = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => '/' + m[1]);
    assert(scripts.length > 40 && scripts.every(s => cached.includes(s)) && ['/index.html', '/style.css', '/tankbg01.png', '/manifest.webmanifest', '/icons/icon-512.png'].every(s => cached.includes(s)),
      `every game file precached (${cached.length} entries, ${scripts.length} scripts)`);

    // play a bit online, then go offline and reload: the whole game comes from the cache
    await page.evaluate(BOOT); await page.waitForTimeout(500);
    await ctx.setOffline(true);
    await page.reload(); await page.waitForTimeout(800);
    const off = await page.evaluate(() => ({ title: !document.getElementById('title-screen').classList.contains('hidden'), slots: document.querySelectorAll('.title-slot.filled').length, online: navigator.onLine }));
    assert(!off.online && off.title && off.slots >= 1, 'offline reload: title screen and the autosaved slot are there');
    await page.evaluate(() => Game.loadSave(1)); await page.waitForTimeout(400);
    await page.evaluate(() => { Game.switchScene('fishing'); }); await page.waitForTimeout(500);
    const scene = await page.evaluate(() => ({ s: Game.scene, bg: [...document.images].every(i => i.complete) }));
    assert(scene.s === 'fishing', 'offline: loaded the save and went fishing');
    await page.screenshot({ path: path.join(OUT, 'offline_fishing.png') });
    await ctx.setOffline(false);

    // settings: install entry (browser gave a beforeinstallprompt) + 存档保护 + 检查更新
    await page.evaluate(() => {
      window.__prompted = 0;
      const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted++; }; e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
      UIManager.openPanel('settings');
    });
    await page.waitForTimeout(400);
    const set = await page.evaluate(() => ({ btn: !!document.getElementById('pwa-install-btn'), txt: document.querySelector('#panel-settings .pwa-settings')?.textContent || '' }));
    assert(set.btn && /安装到主屏幕/.test(set.txt) && /检查更新/.test(set.txt), 'settings: 手机 App section with 安装 + 检查更新');
    await page.click('#pwa-install-btn'); await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ prompted: window.__prompted, btn: !!document.getElementById('pwa-install-btn') }));
    assert(after.prompted === 1 && !after.btn, 'install button calls the browser prompt, then hides once accepted');
    await page.evaluate(() => UIManager.closePanel(true));

    // ---- update flow: upload a "new build" (different sw.js), the game offers 有新版本 ----
    bump = 1;
    await page.evaluate(() => PWA.checkUpdate());
    await page.waitForSelector('#pwa-update', { timeout: 10000 }).catch(() => {});
    const upd = await page.evaluate(() => document.getElementById('pwa-update')?.textContent || '');
    assert(/有新版本，点击刷新/.test(upd), 'new service worker waiting → 「有新版本，点击刷新」 shown');
    await page.screenshot({ path: path.join(OUT, 'update_prompt.png') });
    const coinsBefore = await page.evaluate(() => { Game.state.coins = 4321; return Game.state.coins; });
    await Promise.all([page.waitForEvent('load', { timeout: 10000 }).catch(() => {}), page.click('#pwa-update .pwa-update-go')]);
    await page.waitForTimeout(800);
    const ver2 = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = e => r(e.data); navigator.serviceWorker.controller.postMessage({ type: 'version' }, [ch.port2]); });
    });
    const keys = await page.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('aquaworld-')));
    const saved = await page.evaluate(() => SaveSystem.load(1)?.data?.coins);
    assert(ver2 === ver + '-b1' && keys.length === 1 && keys[0].endsWith('-b1'), `tap → reloaded under the new worker, old cache deleted (${ver2})`);
    assert(saved === coinsBefore, 'progress autosaved before the update reload');
    assert(!errors.length, 'no console errors on the web build' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }

  // ================= 2. iPhone Safari: install guide sheet =================
  console.log('== iPhone Safari install guide ==');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
    const page = await ctx.newPage(); const errors = watch(page);
    await page.goto(BASE); await page.waitForTimeout(600);
    const tb = await page.evaluate(() => document.getElementById('pwa-title-bar')?.textContent || '');
    assert(/导入存档/.test(tb) && /安装到主屏幕/.test(tb), 'title screen: 导入存档 + 安装到主屏幕 links');
    await page.screenshot({ path: path.join(OUT, 'iphone_title.png') });
    await page.click('#pwa-title-install'); await page.waitForTimeout(400);
    const g = await page.evaluate(() => { const s = document.querySelector('#pwa-sheet .pwa-guide'); const r = s?.getBoundingClientRect();
      return { txt: s?.textContent || '', inView: r && r.top >= 0 && r.bottom <= innerHeight + 1, phone: !!s?.querySelector('.pwa-phone'), icon: s?.querySelector('.pwa-mini-icon')?.naturalWidth || 0 }; });
    assert(/分享/.test(g.txt) && /添加到主屏幕/.test(g.txt) && /添加/.test(g.txt) && g.phone, 'iOS guide: 分享 → 添加到主屏幕 → 添加, with the illustration');
    assert(g.inView && g.icon === 180, 'guide sheet fits the iPhone screen, app icon shown');
    await page.screenshot({ path: path.join(OUT, 'iphone_install_sheet.png') });
    await page.click('#pwa-sheet .btn-primary'); await page.waitForTimeout(300);
    assert(await page.evaluate(() => !document.getElementById('pwa-sheet')), '知道了 closes the sheet');
    // in game: settings entry opens the same guide (no beforeinstallprompt on iOS)
    await page.evaluate(BOOT); await page.waitForTimeout(400);
    await page.evaluate(() => UIManager.openPanel('settings')); await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById('pwa-install-btn').scrollIntoView()); await page.click('#pwa-install-btn'); await page.waitForTimeout(400);
    assert(await page.evaluate(() => /添加到主屏幕/.test(document.querySelector('#pwa-sheet')?.textContent || '')), 'settings 安装 → iOS guide');
    await page.screenshot({ path: path.join(OUT, 'iphone_install_sheet_ingame.png') });
    assert(!errors.length, 'no console errors on iPhone' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }

  // ================= 3. installed (standalone): no install entry, back button guard, polish =================
  console.log('== standalone app ==');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ANDROID_UA });
    await ctx.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*(standalone|fullscreen)/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q); });
    const page = await ctx.newPage(); const errors = watch(page);
    await page.goto(BASE); await page.waitForTimeout(500);
    const st = await page.evaluate(() => ({ sa: PWA.standalone(), cls: document.documentElement.classList.contains('pwa-standalone'), inst: !!document.getElementById('pwa-title-install') }));
    assert(st.sa && st.cls && !st.inst, 'standalone: detected, no install link on the title');
    await page.evaluate(BOOT); await page.waitForTimeout(400);
    await page.evaluate(() => UIManager.openPanel('settings')); await page.waitForTimeout(300);
    const s2 = await page.evaluate(() => ({ btn: !!document.getElementById('pwa-install-btn'), txt: document.querySelector('.pwa-settings')?.textContent || '' }));
    assert(!s2.btn && /已作为 App 运行/.test(s2.txt), 'standalone: settings says 已作为 App 运行 instead of 安装');
    // back gesture: first closes the panel, then needs a second press (and autosaves)
    await page.evaluate(() => { Game.state.coins = 777; });
    await page.goBack({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(300);
    const b1 = await page.evaluate(() => ({ panel: UIManager.active, url: location.href }));
    assert(!b1.panel && b1.url.startsWith(BASE), 'back: closes the open panel, stays in the app');
    await page.goBack({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(300);
    const b2 = await page.evaluate(() => ({ toast: document.getElementById('pwa-toast')?.textContent || '', coins: SaveSystem.load(1)?.data?.coins, url: location.href }));
    assert(/再按一次返回退出/.test(b2.toast) && b2.coins === 777 && b2.url.startsWith(BASE), 'back with no panel: autosaves and asks for a second press');
    const css = await page.evaluate(() => { const b = getComputedStyle(document.body), h = getComputedStyle(document.documentElement);
      return { os: h.overscrollBehaviorY, ta: getComputedStyle(document.querySelector('.menu-btn')).touchAction, us: b.userSelect || b.webkitUserSelect, inp: (() => { const i = document.createElement('input'); document.body.appendChild(i); const v = getComputedStyle(i).userSelect; i.remove(); return v; })() }; });
    assert(css.os === 'none' && css.ta === 'manipulation' && css.us === 'none' && css.inp === 'text', `phone polish: overscroll none, touch-action manipulation on controls, no selection except inputs (${JSON.stringify(css)})`);
    assert(!errors.length, 'no console errors standalone' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }

  // ================= 4. file:// — index.html and the single-file build =================
  for (const [label, file] of [['index.html', path.join(ROOT, 'index.html')], ['single-file build', SINGLE]]) {
    console.log(`== file:// ${label} ==`);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, userAgent: IPHONE_UA });
    const page = await ctx.newPage(); const errors = watch(page);
    await page.goto('file://' + file); await page.waitForTimeout(600);
    const f = await page.evaluate(() => ({ web: PWA.web, man: !!document.querySelector('link[rel=manifest]'), sw: 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null,
      install: !!document.getElementById('pwa-title-install'), imp: /导入存档/.test(document.getElementById('pwa-title-bar')?.textContent || '') }));
    assert(!f.web && !f.man && !f.sw && !f.install && f.imp, 'file://: no manifest / service worker / install entry; 导入存档 still offered');
    await page.evaluate(BOOT); await page.waitForTimeout(400);
    await page.evaluate(() => { Game.state.coins = 2468; Game._autosave(); UIManager.openPanel('settings'); });
    await page.waitForTimeout(300);
    assert(await page.evaluate(() => !document.querySelector('#panel-settings .pwa-settings')), 'file://: settings has no 手机 App section');
    await page.evaluate(() => UIManager.openPanel('save')); await page.waitForTimeout(300);
    const bk = await page.evaluate(() => [...document.querySelectorAll('#panel-save .pwa-backup-btns button')].map(b => b.textContent.trim()));
    assert(bk.join() === '导出文件,复制存档码,导入文件,粘贴存档码', 'save panel: 备份存档 export / import buttons');
    if (label === 'index.html') await page.screenshot({ path: path.join(OUT, 'save_backup.png') });
    // export as a file
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.evaluate(() => PWA.exportFile())]);
    let exported = null;
    if (dl) { const p = await dl.path(); exported = JSON.parse(fs.readFileSync(p, 'utf8')); }
    assert(dl && /^AquaWorld_save_\d{8}_\d{4}\.json$/.test(dl.suggestedFilename()) && exported?.app === 'AquaWorld' && exported.saves['1']?.data?.coins === 2468, 'export file downloads a .json with the slots');
    // code round-trip: wipe the slot, paste the code back, the running game goes back to the title with the slot restored
    const code = await page.evaluate(() => PWA.exportCode());
    assert(/^AQW2:[A-Za-z0-9+/=]+$/.test(code), 'export code is the short AQW2:base64 (V6)');
    await page.evaluate(() => { PWA.importText('not a save'); });
    assert(/不是 AquaWorld 的存档/.test(await page.evaluate(() => document.getElementById('pwa-toast')?.textContent)), 'garbage import is refused with a message');
    await page.evaluate(() => { const all = SaveSystem.getAll(); all[1].data.coins = 5; localStorage.setItem(SaveSystem.KEY, JSON.stringify(all)); });
    await page.evaluate(() => PWA.pasteSheet()); await page.waitForTimeout(200);
    await page.fill('#pwa-paste', code); await page.click('#pwa-sheet .btn-primary'); await page.waitForTimeout(250);
    const conf = await page.evaluate(() => document.querySelector('#pwa-sheet .pwa-import-list')?.textContent || '');
    assert(/档位 1/.test(conf) && /会覆盖现有档位/.test(conf), 'import confirm lists the slot and warns about overwriting');
    await Promise.all([page.waitForEvent('load', { timeout: 5000 }).catch(() => {}), page.click('#pwa-sheet .btn-primary')]);
    await page.waitForTimeout(700);
    const back = await page.evaluate(() => ({ title: !document.getElementById('title-screen').classList.contains('hidden'), coins: SaveSystem.load(1)?.data?.coins }));
    assert(back.title && back.coins === 2468, 'import restored the slot (running game did not overwrite it) and returned to the title');
    // the file importer reads a picked .json too
    const fn = path.join(OUT, 'export_test.json'); fs.writeFileSync(fn, JSON.stringify(exported));
    await page.evaluate(() => { localStorage.removeItem(SaveSystem.KEY); _initTitleSlots(); });
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), page.evaluate(() => PWA.pickFile())]);
    if (chooser) await chooser.setFiles(fn);
    await page.waitForSelector('#pwa-sheet .pwa-import-list', { timeout: 3000 }).catch(() => {});
    await page.click('#pwa-sheet .btn-primary').catch(() => {}); await page.waitForTimeout(400);
    const t2 = await page.evaluate(() => ({ slots: document.querySelectorAll('.title-slot.filled').length, coins: SaveSystem.load(1)?.data?.coins }));
    assert(chooser && t2.slots === 1 && t2.coins === 2468, 'import from a picked .json on the title screen');
    await page.evaluate(() => Game.loadSave(1)); await page.waitForTimeout(400);
    assert(await page.evaluate(() => Game.state.coins === 2468), 'imported save loads and plays');
    const real = errors.filter(e => !/ERR_FILE_NOT_FOUND/.test(e));
    assert(!real.length, `no console errors (${label})` + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }

  await browser.close(); server.close();
  fs.rmSync(WEB, { recursive: true, force: true }); fs.rmSync(path.dirname(SINGLE), { recursive: true, force: true });
  console.log(failures ? `\n${failures} FAILED` : '\nALL PWA CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.log('FAIL: crashed', e && e.stack || e); process.exit(1); });
