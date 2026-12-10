#!/usr/bin/env node
/*
 * V4-P: draw the AquaWorld app icon procedurally (no external assets) and write the PNGs to icons/.
 *   icons/icon-192.png, icon-512.png            rounded square, "any" purpose
 *   icons/icon-maskable-192.png, -512.png       full-bleed, art inside the 80% safe circle
 *   icons/apple-touch-icon.png (180)            full-bleed square (iOS rounds the corners itself)
 *   icons/favicon-32.png
 * Usage: node tools/make_icons.js     (needs Playwright's chromium, same as the playtests)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const OUT = path.resolve(__dirname, '..', 'icons');

// Runs in the page: draws one icon on a canvas and returns a PNG data URL.
function draw({ size, mode }) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); const S = size / 512; g.scale(S, S);
  const P = { ink900: '#071624', ink700: '#12344f', water500: '#2f7f9a', water300: '#5fb3c4', water100: '#a8e0e3',
    coral: '#ff8a6b', apricot: '#ffb86b', sun: '#ffe3a3', kelp500: '#3f8a5f', kelp300: '#86c07a', text: '#eaf6f7' };
  // Background: deep-sea gradient. "any" = rounded square with a transparent margin; maskable/apple = full bleed.
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.save();
  if (mode === 'any') { rr(16, 16, 480, 480, 108); g.clip(); }
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, P.water300); bg.addColorStop(0.45, P.water500); bg.addColorStop(1, P.ink700);
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  // light rays
  g.globalAlpha = 0.13; g.fillStyle = P.water100;
  for (const [x, w] of [[120, 50], [250, 34], [360, 60]]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 2.2 - 40, 512); g.lineTo(x - 60, 512); g.closePath(); g.fill(); }
  g.globalAlpha = 1;
  // sand + kelp at the bottom
  g.fillStyle = '#c9b38a'; g.beginPath(); g.moveTo(0, 455); g.quadraticCurveTo(256, 420, 512, 462); g.lineTo(512, 512); g.lineTo(0, 512); g.fill();
  g.strokeStyle = P.kelp300; g.lineWidth = 14; g.lineCap = 'round';
  for (const [x, h, s] of [[78, 150, 1], [104, 105, -1], [430, 130, -1], [452, 90, 1]]) {
    g.beginPath(); g.moveTo(x, 470); g.bezierCurveTo(x + 26 * s, 470 - h * 0.35, x - 26 * s, 470 - h * 0.7, x + 8 * s, 470 - h); g.stroke();
  }
  // Content group: scaled toward the centre for the maskable safe zone.
  const k = mode === 'maskable' ? 0.8 : 1;
  g.translate(256, 256); g.scale(k, k); g.translate(-256, -256);
  // bubbles
  g.strokeStyle = 'rgba(234,246,247,0.85)'; g.lineWidth = 6;
  for (const [x, y, r] of [[388, 118, 18], [418, 72, 11], [366, 64, 8], [140, 120, 10]]) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(234,246,247,0.7)'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.25, 0, Math.PI * 2); g.fill();
  }
  // Fish (coral, round and cute), swimming left above the cat
  g.save(); g.translate(262, 178); g.rotate(-0.08);
  g.fillStyle = P.apricot; // tail
  g.beginPath(); g.moveTo(78, 0); g.quadraticCurveTo(118, -48, 138, -54); g.quadraticCurveTo(122, 0, 138, 54); g.quadraticCurveTo(118, 48, 78, 0); g.fill();
  g.fillStyle = P.apricot; // dorsal fin
  g.beginPath(); g.moveTo(-20, -52); g.quadraticCurveTo(20, -96, 52, -44); g.closePath(); g.fill();
  const body = g.createLinearGradient(0, -64, 0, 64); body.addColorStop(0, '#ffa184'); body.addColorStop(1, P.coral);
  g.fillStyle = body; g.beginPath(); g.ellipse(0, 0, 96, 66, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = P.sun; g.globalAlpha = 0.9; // belly stripe
  g.beginPath(); g.ellipse(-6, 30, 64, 22, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 9; // stripes
  for (const x of [22, 50]) { g.beginPath(); g.moveTo(x, -56); g.quadraticCurveTo(x + 12, 0, x, 52); g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-48, -12, 24, 0, Math.PI * 2); g.fill(); // eye
  g.fillStyle = P.ink900; g.beginPath(); g.arc(-52, -10, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-57, -16, 5.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,120,120,0.55)'; g.beginPath(); g.ellipse(-36, 22, 13, 8, 0, 0, Math.PI * 2); g.fill(); // blush
  g.strokeStyle = '#b2513c'; g.lineWidth = 5; g.beginPath(); g.arc(-80, 14, 9, 0.2, Math.PI - 0.6); g.stroke(); // smile
  g.restore();
  // White cat (the player) peeking up from the bottom, looking at the fish
  g.save(); g.translate(256, 420);
  g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(18,52,79,0.25)'; g.lineWidth = 6;
  g.lineJoin = 'round';
  for (const s of [-1, 1]) { // ears (rounded triangles), drawn under the head
    g.beginPath(); g.moveTo(s * 120, -10); g.quadraticCurveTo(s * 128, -92, s * 112, -104); g.quadraticCurveTo(s * 84, -96, s * 40, -66); g.closePath(); g.fill(); g.stroke();
  }
  g.beginPath(); g.ellipse(0, 26, 138, 96, 0, 0, Math.PI * 2); g.fill(); g.stroke(); // head
  g.fillStyle = '#ffc2c7'; // inner ears
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 106, -40); g.quadraticCurveTo(s * 110, -78, s * 104, -86); g.quadraticCurveTo(s * 84, -78, s * 62, -62); g.closePath(); g.fill(); }
  g.fillStyle = P.ink900; // eyes looking up at the fish
  for (const x of [-52, 52]) { g.beginPath(); g.ellipse(x, -6, 16, 21, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 5, -15, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = P.ink900; }
  g.fillStyle = '#ff9aa6'; g.beginPath(); g.moveTo(-10, 18); g.lineTo(10, 18); g.lineTo(0, 28); g.closePath(); g.fill(); // nose
  g.fillStyle = 'rgba(255,140,150,0.45)'; for (const x of [-86, 86]) { g.beginPath(); g.ellipse(x, 22, 16, 9, 0, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = 'rgba(18,52,79,0.45)'; g.lineWidth = 4; // whiskers
  for (const s of [-1, 1]) for (const dy of [-4, 8]) { g.beginPath(); g.moveTo(s * 40, 26 + dy * 0.3); g.lineTo(s * 112, 18 + dy); g.stroke(); }
  g.restore();
  g.restore();
  return c.toDataURL('image/png');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  const jobs = [
    ['icon-192.png', 192, 'any'], ['icon-512.png', 512, 'any'],
    ['icon-maskable-192.png', 192, 'maskable'], ['icon-maskable-512.png', 512, 'maskable'],
    ['apple-touch-icon.png', 180, 'full'], ['favicon-32.png', 32, 'any'],
  ];
  for (const [name, size, mode] of jobs) {
    const url = await page.evaluate(draw, { size, mode });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.join('icons', name), size + 'px', mode);
  }
  await browser.close();
})();
