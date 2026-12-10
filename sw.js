/* AquaWorld service worker (V4-P): offline play from a versioned cache.
 *
 * tools/package.js stamps VERSION (version + content hash) and FILES (every game file) into the copy
 * in dist/AquaWorld_v<ver>_web/. A new build therefore has a new sw.js byte-for-byte, the browser
 * installs it next to the old one, and js/pwa.js shows 「有新版本，点击刷新」 while it waits.
 *
 * Unstamped (served straight from the repo while developing): the file list is read from index.html
 * at install time and requests go network-first, so edits show up on a plain reload.
 */
'use strict';
const VERSION = '__AQW_VERSION__';
const FILES = /*__AQW_FILES__*/[];
const DEV = VERSION.charAt(0) === '_';
const CACHE = 'aquaworld-' + (DEV ? 'dev' : VERSION);
const BASE = ['./', './index.html', './style.css', './manifest.webmanifest', './tankbg01.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'];

async function fileList() {
  if (FILES.length) return FILES;
  // Dev: derive the scripts from index.html so the list never goes stale.
  const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
  const srcs = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => './' + m[1]);
  return BASE.concat(srcs);
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const list = [...new Set(await fileList())];
    // cache: 'reload' skips the HTTP cache so a new version never stores an old file.
    await Promise.all(list.map(async u => {
      try { const r = await fetch(new Request(u, { cache: 'reload' })); if (r.ok) await cache.put(u, r); }
      catch (err) { /* one missing optional file must not block install */ }
    }));
    if (DEV) self.skipWaiting(); // released builds wait for the player to tap 「刷新」
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('aquaworld-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting' || (e.data && e.data.type === 'skipWaiting')) self.skipWaiting();
  if (e.data && e.data.type === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const nav = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = () => cache.match(req, { ignoreSearch: true }).then(r => r || (nav ? cache.match('./index.html') : undefined));
    const network = async () => {
      const r = await fetch(req);
      if (r && r.ok && r.type === 'basic') cache.put(req, r.clone());
      return r;
    };
    if (DEV) { try { return await network(); } catch (err) { const c = await cached(); if (c) return c; throw err; } }
    const c = await cached();
    if (c) return c;
    try { return await network(); }
    catch (err) { return new Response('离线中，且这个文件还没有缓存。', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
