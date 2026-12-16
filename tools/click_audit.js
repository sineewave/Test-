#!/usr/bin/env node
/*
 * AquaWorld click audit: for every scene and panel, find visible clickable elements
 * (onclick / button / role=button) and check that a real tap at their centre lands on
 * them (or on an element whose own click does the same thing). Reports covered targets.
 * Usage: node tools/click_audit.js [--phone|--ipad]   (--ipad: iPad Air portrait 820×1180, V5-Q)
 */
const path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const phone = process.argv.includes('--phone');
const ipad = process.argv.includes('--ipad'); // V5-Q
const SCENES = ['home', 'tank', 'city', 'zones', 'shop', 'aqua', 'bounty', 'lab', 'breed', 'fishing', 'harbor']; // V5-H: + 猫邻港湾
const PANELS = ['basket', 'breed', 'codex', 'library', 'settings', 'save'];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext(phone ? { ...devices['iPhone 13'] } : ipad ? { ...devices['iPad Air'], viewport: { width: 820, height: 1180 } } : { viewport: { width: 1440, height: 900 } }); // V5-Q: --ipad
  const p = await ctx.newPage();
  await p.goto('file://' + path.join(ROOT, 'index.html'));
  await p.waitForTimeout(600);
  await p.evaluate(() => {
    Game.newGame(1); window.Story?.skip?.(); UIManager.p5CloseModal?.(true);
    // a populated save so lists have rows
    for (const t of [1, 2, 4, 6]) { const f = new Fish(t, 'basket'); f.age = 99999; Game.state.basket.push(f); }
    Game.state.coins = 99999;
    window.Harbor?.debug?.unlock(); // V5-H: the harbor pin on the map + the harbor scene
  });
  const audit = async label => p.evaluate(label => {
    const out = [];
    const els = [...document.querySelectorAll('[onclick], button, [role="button"]')];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('.hidden') || el.closest('[aria-hidden="true"]')) continue;
      if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      if (el.disabled) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      // skip targets scrolled outside a clipping ancestor (not "covered", just out of view)
      let clipped = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a); if (!/(auto|scroll|hidden)/.test(o.overflow + o.overflowY + o.overflowX)) continue;
        const ar = a.getBoundingClientRect(); if (x < ar.left || x > ar.right || y < ar.top || y > ar.bottom) { clipped = true; break; }
      }
      if (clipped) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit) continue;
      if (el.contains(hit) || hit.contains(el)) continue;
      // anything under an open modal / panel backdrop is intentionally blocked
      if (hit.closest('#p5-modal, #panel-backdrop, .p5-modal, #fish-detail-overlay, .panel.panel-open')) continue;
      const hc = hit.closest('[onclick], button, [role="button"]');
      if (hc && el.getAttribute('onclick') && hc.getAttribute('onclick') === el.getAttribute('onclick')) continue; // same action
      const name = (el.getAttribute('aria-label') || el.textContent || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      const by = hit.id ? '#' + hit.id : (hit.className?.baseVal ?? hit.className ?? hit.tagName).toString().split(' ')[0];
      out.push(`${label}: "${name}" covered by ${hit.tagName.toLowerCase()}.${by}`);
    }
    return out;
  }, label);

  const problems = [];
  for (const s of SCENES) {
    await p.evaluate(s => Game.switchScene(s), s); await p.waitForTimeout(900);
    problems.push(...await audit('scene ' + s));
  }
  // V5-H: the harbor with a neighbor card open
  if (await p.evaluate(() => typeof HarborUI !== 'undefined')) {
    await p.evaluate(() => { Game.switchScene('harbor'); HarborUI.open('hb_su'); }); await p.waitForTimeout(700);
    problems.push(...await audit('harbor card'));
    await p.evaluate(() => HarborUI.close());
  }
  await p.evaluate(() => Game.switchScene('tank'));
  for (const id of PANELS) {
    await p.evaluate(id => UIManager.openPanel(id), id); await p.waitForTimeout(700);
    problems.push(...await audit('panel ' + id));
    await p.evaluate(() => UIManager.closePanel());
  }
  // hover jitter check on SVG targets: a CSS :hover transform on an SVG <g> moves it away from the cursor
  await p.evaluate(() => Game.switchScene('zones')); await p.waitForTimeout(800);
  const svgTargets = await p.evaluate(() => [...document.querySelectorAll('svg [onclick]')].map((e, i) => { e.dataset.auditId = i; const r = e.getBoundingClientRect(); return { i, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }).filter(t => t.w > 4));
  for (const t of svgTargets) {
    const before = await p.evaluate(i => { const r = document.querySelector(`[data-audit-id="${i}"]`).getBoundingClientRect(); return [r.left, r.top]; }, t.i);
    await p.mouse.move(t.x, t.y); await p.waitForTimeout(260);
    const after = await p.evaluate(i => { const r = document.querySelector(`[data-audit-id="${i}"]`).getBoundingClientRect(); return [r.left, r.top]; }, t.i);
    if (Math.hypot(after[0] - before[0], after[1] - before[1]) > 20) problems.push(`zones: SVG target #${t.i} jumps ${Math.round(Math.hypot(after[0] - before[0], after[1] - before[1]))}px on hover`);
  }
  const uniq = [...new Set(problems)];
  console.log(uniq.length ? uniq.join('\n') : 'no covered click targets');
  console.log(`[${phone ? 'phone' : ipad ? 'ipad' : 'desktop'}] ${uniq.length} issue(s)`);
  await b.close();
  process.exit(uniq.length ? 1 : 0);
})();
