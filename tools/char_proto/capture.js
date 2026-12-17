// Captures the CURRENT cast for an honest before/after:
//   1. real game screens at phone size (harbor with the five cats, tank with visitors at the glass,
//      the expo hall with visitors, the town map, the shop with 章鱼店长) → <out>/before_*.png
//   2. the same scenes with every character hidden → tools/char_proto/bg/bg_*.jpg (+ placements.js:
//      where and how big the game drew each character, in CSS px) for the in-scene cards.
// Usage: node tools/char_proto/capture.js [outDir]
// Game files are only read: characters are hidden by swapping draw functions at runtime.
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, '.smoke/char_proto')) + '/';
const BG = path.join(__dirname, 'bg') + '/';
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(BG, { recursive: true });
const W = (p, ms) => p.waitForTimeout(ms);

const PATCH = () => {
  window.__hide = false; window.__calls = {};
  const rec = (key, ctx, x, y, s, extra) => {
    const cv = ctx.canvas; if (!cv || !cv.getBoundingClientRect) return;
    const m = ctx.getTransform(), r = cv.getBoundingClientRect(), k = r.width / cv.width;
    const px = (m.a * x + m.c * y + m.e) * k + r.left, py = (m.b * x + m.d * y + m.f) * k + r.top;
    (window.__calls[key] = window.__calls[key] || {})[extra.id || 'x'] = Object.assign({ x: px, y: py, s: Math.hypot(m.a, m.b) * k * s }, extra);
  };
  const wrap = (obj, name, key, info) => {
    const orig = obj[name]; if (!orig) return;
    obj[name] = function (...a) { try { const r = info.apply(this, a); if (r) rec(key, ...r); } catch (e) { /* */ } if (window.__hide) return; return orig.apply(this, a); };
  };
  wrap(Cat, 'draw', 'cat', (ctx, x, y, o = {}) => [ctx, x, y, o.scale || 1, { id: 'me', pose: o.pose, facing: o.facing }]);
  if (typeof HarborCats !== 'undefined') wrap(HarborCats, 'draw', 'harbor', (ctx, x, y, o = {}) => [ctx, x, y, o.scale || 1, { id: o.id, pose: o.pose, facing: o.facing }]);
  if (typeof ExpoView !== 'undefined') wrap(ExpoView, '_drawVisitor', 'expo', function (g, v) { return [g, v.x, v.y, v.s, { id: 'v' + (this.visitors.indexOf(v)), kind: v.kind }]; });
  if (typeof HarborScene !== 'undefined') { const dm = HarborScene._drawMarks; HarborScene._drawMarks = function (...a) { if (!window.__hide) return dm.apply(this, a); }; }
  const TS = Game.tank && Object.getPrototypeOf(Game.tank);
  if (TS && TS._p7DrawVisitor) wrap(TS, '_p7DrawVisitor', 'tank', function (ctx, v) { return [ctx, v.x, this.H + v.h * 0.42, v.h, { id: 'v' + this._p7.visitors.indexOf(v), kind: v.kind }]; });
};

const BEFORE_PARTS = async () => {
  const out = {};
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  let [c, g] = mk(240, 300);
  for (const id of ['hb_lang', 'hb_yan', 'hb_su', 'hb_ye', 'hb_fan']) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 240, 300); HarborCats.draw(g, 120, 280, { id, pose: 'stand', t: 1.3, scale: 3.4, facing: 1 }); out['hb_' + id.slice(3) + '_full'] = c.toDataURL(); }
  for (const id of ['hb_lang', 'hb_yan', 'hb_su', 'hb_ye', 'hb_fan']) out['hb_' + id.slice(3) + '_bust'] = HarborCats.portrait(id, 'neutral', 160);
  g.clearRect(0, 0, 240, 300); Cat.draw(g, 120, 280, { pose: 'idle', t: 1.3, scale: 3.4, lantern: false }); out.tuanzi_full = c.toDataURL();
  const svgImg = s => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ')); });
  [c, g] = mk(240, 240);
  for (const id of ['octopus', 'turtle', 'otter', 'shark', 'captain', 'stranger', 'whalegran']) {
    let svg = Portraits.svg(id, { size: 240 }); if (!/xmlns=/.test(svg)) svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const im = await svgImg(svg); g.clearRect(0, 0, 240, 240); if (im) g.drawImage(im, 0, 0, 240, 240); out['pt_' + id] = c.toDataURL();
  }
  [c, g] = mk(600, 340); g.clearRect(0, 0, 600, 340); WhaleArt.draw(g, 300, 170, { t: 1.3, L: 520, dir: 1, ph: 1 }); out.whale_full = c.toDataURL();
  [c, g] = mk(200, 240);
  const EV = ExpoView, self = Object.assign(Object.create(EV), { t: 1.3 });
  for (const k of Object.keys(VX_KINDS)) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 200, 240); EV._drawVisitor.call(self, g, { kind: k, K: VX_KINDS[k], x: 100, y: 228, s: 190, dir: 1, state: 'walk', ph: 1.2, shirt: '#8fd3c1', treat: null, balloon: '#ff8a8a', emote: null, bubble: null }); out['vx_' + k] = c.toDataURL(); }
  [c, g] = mk(200, 220); const T = Object.create(Object.getPrototypeOf(Game.tank)); Object.defineProperty(T, 'H', { value: 200 });
  [['cat', 'hat'], ['rabbit', 'balloon'], ['otter', 'scarf']].forEach(([k, acc], i) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 200, 220); T._p7DrawVisitor.call(T, g, { kind: k, acc, dir: 1, x: 100, h: 230, stopT: 1, walkT: 1, heart: 0, tone: 0.3 }); out['tankvx_' + k] = c.toDataURL(); });
  return out;
};

/** Builds a 390×844 overlay with every current character drawn by the live game code. */
const BEFORE_CARD = () => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:linear-gradient(180deg,#13283b,#08131f 60%);color:#eef7f7;padding:14px 14px 0;font:15px/1.45 "PingFang SC","Noto Sans SC","WenQuanYi Zen Hei",sans-serif;overflow:hidden';
  const lab = (t, em) => `<div style="font-weight:700;font-size:15px;margin:9px 2px 4px;display:flex;gap:7px;align-items:center"><span style="width:5px;height:15px;border-radius:3px;background:#ffcf7a"></span>${t}<em style="font-style:normal;font-weight:400;color:#a9c2c9;font-size:13px">${em || ''}</em></div>`;
  el.innerHTML = `<div style="position:absolute;inset:0 0 auto 0;height:5px;background:#ffcf7a"></div>
    <div style="display:flex;gap:10px;align-items:center;margin-top:4px"><span style="font:800 15px/1 monospace;color:#10161c;background:#ffcf7a;border-radius:9px;padding:7px 8px">00</span>
    <div><div style="font-size:23px;font-weight:700;line-height:1.15">现在的角色（改之前）</div><small style="color:#a9c2c9;font-size:13px">游戏里实际的画法 · 由游戏代码直接画出</small></div></div>
    ${lab('参照：团子 4B', '粗黑墨线 · 平涂 · 大眼')}<canvas id="bf-cat" width="724" height="230" style="width:362px;height:115px;border-radius:14px;background:#e9f1ee"></canvas>
    ${lab('港湾 5 只猫', '同一套 kit，但比例/眼睛偏离团子')}<canvas id="bf-hb" width="724" height="250" style="width:362px;height:125px;border-radius:14px;background:#efe7d6"></canvas>
    ${lab('小镇 NPC 立绘', 'SVG 渐变 · 彩色细线 · 无墨线')}<div id="bf-pt" style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px 6px"></div>
    ${lab('观众（展馆）', '无描边色块小人')}<canvas id="bf-vx" width="724" height="150" style="width:362px;height:75px;border-radius:14px;background:#7b5a44"></canvas>
    ${lab('观众（鱼缸前）', '深色剪影，只露头肩')}<canvas id="bf-tk" width="724" height="130" style="width:362px;height:65px;border-radius:14px;background:#1c5a68"></canvas>`;
  document.body.appendChild(el);
  const g = id => { const c = document.getElementById(id), x = c.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); return x; };
  let x = g('bf-cat'); Cat.draw(x, 120, 106, { pose: 'idle', t: 1.3, scale: 1.45, lantern: false });
  Cat.draw(x, 250, 106, { pose: 'walk', t: 1.3, scale: 1.1, lantern: false, mood: 'happy' });
  x.font = '13px sans-serif'; x.fillStyle = '#33424a'; x.fillText('头:身≈1:1.2 · 墨线 #14191f', 200, 20);
  x = g('bf-hb'); ['hb_lang', 'hb_yan', 'hb_su', 'hb_ye', 'hb_fan'].forEach((id, i) => HarborCats.draw(x, 38 + i * 72, 116, { id, pose: 'stand', t: 1.3, scale: 1.25, facing: 1 }));
  const names = { octopus: '章鱼店长', turtle: '龟婆婆', otter: '海獭博士', shark: '鲨老板', captain: '铁钩船长', stranger: '鸬鹚老墨', whalegran: '鲸婆婆' };
  document.getElementById('bf-pt').innerHTML = Object.keys(names).map(id => `<figure style="margin:0;text-align:center">${Portraits.svg(id, { size: 74 })}<figcaption style="font-size:13px;margin-top:-3px">${names[id]}</figcaption></figure>`).join('') + `<figure style="margin:0;text-align:center"><canvas id="bf-wh" width="148" height="148" style="width:74px;height:74px"></canvas><figcaption style="font-size:13px;margin-top:-3px">鲸婆婆(场景)</figcaption></figure>`;
  try { const w = g('bf-wh'); w.fillStyle = '#2f6f8a'; w.fillRect(0, 0, 74, 74); WhaleArt.draw(w, 37, 40, { t: 1.3, L: 66, dir: 1, ph: 1 }); } catch (e) { console.log('whale', e.message); }
  x = g('bf-vx'); const kinds = ['rabbit', 'cat', 'calico', 'penguin', 'fox', 'panda', 'hamster', 'otter', 'octopus'];
  const EV = ExpoView; kinds.forEach((k, i) => EV._drawVisitor.call(Object.assign(Object.create(EV), { t: 1.3 }), x, { kind: k, K: VX_KINDS[k], x: 24 + i * 39, y: 68, s: 52, dir: 1, state: i % 3 ? 'look' : 'walk', ph: 1 + i, shirt: ['#8fd3c1', '#ffb3a7', '#b9c6ff', '#ffd58a'][i % 4], treat: i === 2 ? 'balloon' : null, balloon: '#ff8a8a', emote: null, bubble: null }));
  x = g('bf-tk'); const T = Object.create(Object.getPrototypeOf(Game.tank)); Object.defineProperty(T, 'H', { value: 70 });
  ['cat', 'rabbit', 'otter', 'cat', 'rabbit'].forEach((k, i) => T._p7DrawVisitor.call(T, x, { kind: k, acc: ['hat', 'none', 'balloon', 'bow', 'scarf'][i], dir: 1, x: 40 + i * 72, h: 80, stopT: i % 2, walkT: 1 + i, heart: 0, tone: i / 5 }));
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto('file://' + ROOT + '/index.html'); await W(p, 500);
  await p.evaluate(() => {
    localStorage.removeItem('aquaworld_saves');
    Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game._onTrip = false;
    const gs = Game.state, st = gs.story;
    for (const k of ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8']) st[k] = { stage: 'done', day: 1 };
    gs.clock.day = 3; gs.tank.stars = 4; gs.coins = 80000; gs.clock.minute = 600;
    for (const t of [1, 7, 13, 15, 31, 34, 37, 2, 4, 6, 40, 41, 43, 44, 10, 27, 57, 9, 19, 11, 51, 3]) { const f = new Fish(t, 'tank'); f.age = 8000; f.hunger = 15; f.mood = 85; gs.tankFish.push(f); }
    for (const id of ['deco_coral', 'deco_anemone', 'deco_plant', 'deco_fern', 'deco_lantern', 'deco_chest']) gs.inventory[id] = 1;
    gs.harbor = Object.assign(gs.harbor || {}, { intro: true });
    window.getCurrentTimeOfDay = () => 'noon'; window.getCurrentWeather = () => 'sunny';
    Clock.hold('cap');
  });
  await W(p, 700);
  await p.evaluate(() => UIManager.p5CloseModal(true));
  await p.evaluate(PATCH);
  await p.addStyleTag({ content: '#evg-banner,#notification-area,.toast,#toast-container,.p5-toast{display:none!important}' });
  const places = {};
  const clean = () => p.evaluate(() => { UIManager.p5CloseModal?.(true); document.querySelectorAll('.toast,.notification,#notifications > *').forEach(e => e.remove()); });
  async function scene(id, go, settle = 1500) {
    await go(); await W(p, settle); await clean(); await W(p, 200);
    await p.screenshot({ path: OUT + `before_${id}.png` });
    await p.screenshot({ path: BG + `before_${id}.jpg`, type: 'jpeg', quality: 80 });
    await p.evaluate(() => { window.__calls = {}; window.__hide = true; }); await W(p, 450);
    await p.screenshot({ path: BG + `bg_${id}.jpg`, type: 'jpeg', quality: 84 });
    places[id] = await p.evaluate(() => window.__calls);
    await p.evaluate(() => { window.__hide = false; });
    console.log(id, await p.evaluate(() => Game.scene), JSON.stringify(places[id]).slice(0, 200));
  }
  await scene('harbor', () => p.evaluate(() => { Game.switchScene('harbor'); }), 2600);
  await scene('town', () => p.evaluate(() => { HarborUI?.close?.(); Game.switchScene('city'); }), 1200);
  await scene('shop', () => p.evaluate(() => { Game.switchScene('shop'); }), 1000);
  await scene('tank', async () => {
    await p.evaluate(() => { Game.switchScene('tank'); Clock.release('cap'); Game.state.clock.minute = 640; });
    await W(p, 3000);
    await p.evaluate(() => { Clock.hold('cap'); const T = Game.tank, P = T._p7, h = Math.max(74, Math.min(150, T.H * 0.17));
      P.visitT = 999; P.visitors = [['cat', 'hat', 70], ['rabbit', 'balloon', 160], ['otter', 'scarf', 250], ['cat', 'bow', 330]].map(([kind, acc, x], i) => ({ kind, acc, dir: i % 2 ? -1 : 1, x, sp: 0, h: h * (0.9 + i * 0.05), stopAt: x, stopT: 99, looked: false, walkT: i, heart: 0, tone: i / 4 })); });
  }, 300);
  // expo: open it through the real button flow
  await p.evaluate(() => { Game.switchScene('tank'); UIManager.updateHUD(); ExpoView.open(); }); await W(p, 1200);
  await p.evaluate(() => document.querySelector('.vx-open-btn')?.click()); await W(p, 900);
  await scene('expo', async () => { await p.evaluate(() => { Clock.release('cap'); Game.state.clock.minute = 660; }); await W(p, 5500); await p.evaluate(() => Clock.hold('cap')); }, 300);
  // 00_before: the current cast, drawn by the game's own functions, on one phone screen
  await p.evaluate(BEFORE_CARD); await W(p, 600);
  await p.screenshot({ path: OUT + '00_before.png' });
  // individual 'before' renders (transparent PNGs) for the comparison sheets — drawn by the game's own code
  const parts = await p.evaluate(BEFORE_PARTS);
  fs.mkdirSync(BG + 'before', { recursive: true });
  for (const [k, url] of Object.entries(parts)) fs.writeFileSync(BG + 'before/' + k + '.png', Buffer.from(url.split(',')[1], 'base64'));
  console.log('parts', Object.keys(parts).length);
  fs.writeFileSync(BG + 'placements.js', '// generated by capture.js: where the game draws each character (CSS px at 390×844)\nwindow.CP_PLACES = ' + JSON.stringify(places, null, 1) + ';\n');
  await b.close();
  console.log('done →', OUT);
})();
