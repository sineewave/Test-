'use strict';
// AquaWorld — V4-BUB 泡泡网：鲸婆婆教的潜水技能（按住蓄力 → 松开吹泡泡 → 泡泡把鱼轻轻包起来带回网兜）
/* ==========================================================================
   BUBBLE-NET SKILL (泡泡网)
   Inspired by humpback whales' bubble-net feeding. Taught by 鲸婆婆 (js/whale_gran.js) in 开放海洋.
   - Only near the seabed (within BUB.band px of the floor): the cat exhales from its helmet air supply,
     and a bubble needs the floor to push off from and to rise *under* the fish (fish don't fear it).
   - Hold 泡泡 / B to charge (the bubble grows at the helmet, a meter rings it), release to blow.
     Each bubble costs oxygen (bigger = more). It rises; a small / medium fish it overlaps is wrapped and
     floats up, then pops into the dive bag (same bag as the net). Too-big fish bounce it.
   - Bubbled fish are unstressed: f.bubbled → +20% sell price, mood 100 when put in the tank and a lasting
     mood bonus. Fragile rare reef fish (the camera-only small ones the net can't take) fit in a bubble; they land
     young and wild-sized like any catch, one a dive (V4-I — the dive shows them full-grown for the camera).
   - Levels: Lv1 single bubble · Lv2 (BUB.lv2At catches) bigger + cheaper · Lv3 泡泡螺旋 (BUB.lv3At catches
     + 鲸婆婆's follow-up): hold the charge past full until the ring turns gold → a spiral curtain herds and
     wraps a whole little group.
   State: gs.skills.bubble = { unlocked, lv, catches, stage, photos:[type], blown, spirals, rescued }
     stage: 'none' → 'photos' (calf freed) → 'show' (5 reef photos) → 'done' (Lv1) → 'spiral' → 'master' (Lv3)
   Saved through SaveSystem hooks (old saves load with defaults). DiveScene mixins below; the dive scene
   only carries two `// V4-BUB` render hooks (_drawWhales / _drawBubbles).
   ========================================================================== */
const BUB = {
  band: 230,            // world px above the seabed where bubbles can be blown (≈ 5.7 m)
  lv2At: 8, lv3At: 20,  // bubble catches for Lv2 / the Lv3 follow-up
  LV: {
    1: { rMin: 20, rMax: 40, o2: [2.5, 4], charge: 1.5 },
    2: { rMin: 22, rMax: 54, o2: [1.5, 3], charge: 1.3 },
    3: { rMin: 22, rMax: 54, o2: [1.5, 3], charge: 1.3, spiral: true },
  },
  spiralHold: 0.55, spiralO2: 9, spiralT: 1.8, spiralR: 96,
  sell: 1.2, mood: 8, photosNeed: 5,
  bigPerDive: 1,        // V4-I: fragile camera creatures a dive can take home (the rest are for the camera)
  // V5-O (1.0 revival): an uncommon-or-better fish wriggles in a single bubble. 补吹一口 — tap the bubble or 泡泡 —
  // inside the window (s, by rarity; a little longer at Lv2 / Lv3) or it breaks free; part of the bubble's O₂ comes back.
  strug: { uncommon: 1.8, rare: 1.3, legendary: 1.0 }, strugLv: { 1: 1, 2: 1.15, 3: 1.3 }, strugRefund: 0.5,
  strugTapR: 64,        // min tap radius around a wriggling bubble, in screen px (≥ 128 px across on a phone)
};
/** V5-O: haptics on phones that support them (never throws). */
const _bubBuzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* optional */ } };
const BUB_STAGES = ['none', 'photos', 'show', 'done', 'spiral', 'master'];

/* ---------- icons ---------- */
(() => {
  if (typeof _ICON_BODIES === 'undefined') return;
  const D = ' fill="currentColor" fill-opacity=".2"';
  Object.assign(_ICON_BODIES, {
    bubble: `<circle${D} cx="10.5" cy="13" r="6.5"/><path d="M7.4 10.6a3.6 3.6 0 0 1 2.6-1.9"/><circle cx="18" cy="6.5" r="2.6"/><circle cx="17.5" cy="15.5" r="1.4"/>`,
    scissors: `<circle${D} cx="6.5" cy="17" r="2.8"/><circle${D} cx="6.5" cy="7" r="2.8"/><path d="M8.8 8.6 20 17.2M8.8 15.4 20 6.8"/>`,
  });
})();

/* ---------- state ---------- */
const BubbleSkill = {
  st(gs = typeof Game !== 'undefined' ? Game.state : null) {
    if (!gs) return null;
    const sk = gs.skills && typeof gs.skills === 'object' ? gs.skills : (gs.skills = {});
    const b = sk.bubble && typeof sk.bubble === 'object' ? sk.bubble : (sk.bubble = {});
    if (!BUB_STAGES.includes(b.stage)) b.stage = 'none';
    b.unlocked = !!b.unlocked || ['done', 'spiral', 'master'].includes(b.stage);
    b.lv = b.unlocked ? Math.max(1, Math.min(3, Math.floor(Number(b.lv) || 1))) : 0;
    if (b.stage === 'master') b.lv = 3;
    for (const k of ['catches', 'blown', 'spirals']) b[k] = Math.max(0, Math.floor(Number(b[k]) || 0));
    if (!Array.isArray(b.photos)) b.photos = [];
    b.photos = [...new Set(b.photos.map(Number).filter(n => Number.isFinite(n)))];
    b.rescued = !!b.rescued || b.stage !== 'none';
    return b;
  },
  unlocked(gs) { const b = this.st(gs); return !!(b && b.unlocked); },
  lv(gs) { const b = this.st(gs); return b ? b.lv : 0; },
  cfg(lv) { return BUB.LV[Math.max(1, Math.min(3, lv || 1))]; },
  /** Small reef & coastal fish 鲸婆婆 wants to see (she is too big for the shallows now). */
  reef() {
    if (this._reef) return this._reef;
    const s = new Set();
    for (const z of ['coastal', 'tropical']) {
      const Z = typeof DIVE_ZONES !== 'undefined' && DIVE_ZONES[z]; if (!Z) continue;
      for (const id of [...Z.net, ...Z.photo]) { const d = typeof FISH_TYPES !== 'undefined' && FISH_TYPES[id]; if (d && d.size && d.size.w <= 110) s.add(Number(id)); }
    }
    return (this._reef = s);
  },
  /** A dive photo (GameBus 'dive:photo'): counts toward step 2 while it runs. */
  onPhoto(type) {
    const gs = Game.state, b = this.st(gs); if (!b || b.stage !== 'photos') return;
    type = Number(type);
    if (!this.reef().has(type) || b.photos.includes(type)) return;
    b.photos.push(type);
    const n = b.photos.length, def = FISH_TYPES[type];
    if (n >= BUB.photosNeed) {
      b.stage = 'show';
      setTimeout(() => Game.notify(`📷 ${BUB.photosNeed} 种小鱼的照片都拍好了！去「开放海洋」潜水，拿给鲸婆婆看吧`, 'achievement'), 900);
    } else setTimeout(() => Game.notify(`鲸婆婆想看的小鱼：${def ? def.name : ''}（${n}/${BUB.photosNeed}）`, 'info'), 900);
    Game._requestAutosave?.();
  },
  /** A fish landed in the bag by bubble: count, level up. */
  addCatch(n = 1) {
    const b = this.st(); if (!b) return;
    b.catches += n;
    if (b.lv === 1 && b.catches >= BUB.lv2At) {
      b.lv = 2;
      setTimeout(() => Game.notify('🫧 泡泡网升到 Lv2！泡泡能吹得更大，也更省氧气了', 'achievement'), 700);
      DiveSfx.newSpecies?.();
    }
    if (b.lv === 2 && b.stage === 'done' && b.catches >= BUB.lv3At) {
      b.stage = 'spiral';
      setTimeout(() => Game.notify('远处传来鲸婆婆的歌声……她好像有新本事要教你（去开放海洋潜水）', 'achievement'), 1600);
    }
    Game._requestAutosave?.();
  },
  levelLine(lv) {
    const c = this.cfg(lv);
    return lv >= 3 ? '泡泡螺旋：蓄满后多憋一会儿，泡泡帘子圈住一小群鱼'
      : lv === 2 ? `大泡泡：最大能包住 ${Math.round(c.rMax * 2)} 像素的鱼，氧气 −${c.o2[0]}~${c.o2[0] + c.o2[1]}`
      : `单泡泡：包住一条小鱼，氧气 −${c.o2[0]}~${c.o2[0] + c.o2[1]}`;
  },

  /* ---------- quest log + skill panel ---------- */
  questInfo(gs = Game.state) {
    const b = this.st(gs); if (!b) return null;
    const oceanOpen = (gs.unlockedZones || []).includes('ocean');
    if (b.stage === 'none' && !oceanOpen) return null;
    const steps = [
      { icon: 'scissors', label: '在开放海洋，剪开缠住小鲸的鬼网', done: b.stage !== 'none', note: b.stage === 'none' ? '潜到开放海洋，循着鲸歌往右下方游' : '' },
      { icon: 'camera', label: `拍 ${BUB.photosNeed} 种近海、珊瑚礁的小鱼给鲸婆婆看`, cur: Math.min(BUB.photosNeed, b.photos.length), max: BUB.photosNeed,
        done: ['show', 'done', 'spiral', 'master'].includes(b.stage), note: b.stage === 'photos' ? '近海、热带珊瑚潜水时用相机拍（每种一张）' : '' },
      { icon: 'bubble', label: '跟鲸婆婆学「泡泡网」', done: b.unlocked, note: b.stage === 'show' ? '去开放海洋潜水，游到鲸婆婆身边' : '' },
    ];
    const objective = b.stage === 'none' ? '开放海洋的深处传来低沉的鲸歌……好像有谁被困住了。'
      : b.stage === 'photos' ? `鲸婆婆想看看浅海的小鱼：拍到 ${b.photos.length}/${BUB.photosNeed} 种了。`
      : b.stage === 'show' ? '照片拍齐啦！去开放海洋潜水，拿给鲸婆婆看。'
      : b.stage === 'spiral' ? '鲸婆婆在开放海洋等你——她要教你「泡泡螺旋」。'
      : '学会了泡泡网。贴着海底按住「泡泡」蓄力，松开吹出泡泡。';
    return { b, steps, objective };
  },
  questHTML(gs = Game.state) {
    const q = this.questInfo(gs); if (!q) return '';
    const b = q.b, face = typeof Portraits !== 'undefined' ? `<span class="bub-face" style="background:${Portraits.BG.whalegran || '#dcebf3'}">${Portraits.svg('whalegran', { size: 44, mood: 'happy' })}</span>` : '';
    let skill = '';
    if (b.unlocked) {
      const next = b.lv === 1 ? { at: BUB.lv2At, label: 'Lv2' } : b.lv === 2 ? { at: BUB.lv3At, label: 'Lv3 需要鲸婆婆再教一次' } : null;
      const pct = next ? Math.round(Math.min(1, b.catches / next.at) * 100) : 100;
      skill = `<div class="bub-skill">
        <div class="bub-lv">${[1, 2, 3].map(i => `<i class="${i <= b.lv ? 'on' : ''}">${i}</i>`).join('')}<b>泡泡网 Lv${b.lv}</b></div>
        <div class="bub-line">${_esc(this.levelLine(b.lv))}</div>
        <div class="bub-prog"><span class="bub-bar"><i style="width:${pct}%"></i></span><small>${next ? `泡泡带回 ${b.catches}/${next.at} 条 → ${_esc(next.label)}` : `已带回 ${b.catches} 条 · 螺旋 ${b.spirals} 次`}</small></div>
        <div class="bub-tip">${icon('info', 14)}贴着海底按住「泡泡」（B）蓄力，松开吹出。泡泡带回的鱼没受惊：售价 +20%，入缸心情满满；娇贵的小鱼也只能这样带回家。</div></div>`;
    }
    const steps = b.unlocked && b.stage !== 'spiral' ? '' : (typeof QuestLog !== 'undefined' ? QuestLog.stepsHTML(b.unlocked ? [{ icon: 'bubble', label: '去开放海洋找鲸婆婆学「泡泡螺旋」', done: false, note: '潜到开放海洋，游到她身边' }] : q.steps) : '');
    return `<div class="section-head">${icon('bubble', 16)}潜水技能 <span class="ql-prog">${b.unlocked ? 'Lv' + b.lv : `${q.steps.filter(s => s.done).length}/3`}</span></div>
      <div class="bub-ql${b.unlocked ? ' learned' : ''}"><div class="bub-head">${face}<div><b>鲸婆婆的泡泡网</b><small>${_esc(q.objective)}</small></div></div>${steps}${skill}</div>`;
  },
};

/* ---------- save / load gs.skills (same pattern as js/dive_pals.js gs.diveLook) ---------- */
(() => {
  if (typeof SaveSystem === 'undefined' || typeof Game === 'undefined') return;
  const origSave = SaveSystem.save, origMigrate = SaveSystem.migrate;
  SaveSystem.save = function (slotId, name, gs) {
    const ok = origSave.call(this, slotId, name, gs);
    if (!ok || !gs || !gs.skills) return ok;
    try {
      const all = this.getAll(), d = all[slotId] && all[slotId].data;
      if (d) { d.skills = JSON.parse(JSON.stringify(gs.skills)); localStorage.setItem(this.KEY, JSON.stringify(all)); }
    } catch (e) { console.warn('skills save failed', e); return false; }
    return ok;
  };
  SaveSystem.migrate = function (data) {
    const sk = data && data.skills && typeof data.skills === 'object' ? data.skills : null;
    const d = origMigrate.call(this, data);
    Game._skillsPending = sk;
    return d;
  };
  const origInit = Game._p5InitState;
  Game._p5InitState = function () {
    const r = origInit.apply(this, arguments);
    const gs = this.state, pend = this._skillsPending; this._skillsPending = null;
    if (gs) { gs.skills = pend ? JSON.parse(JSON.stringify(pend)) : (gs.skills && typeof gs.skills === 'object' ? gs.skills : {}); BubbleSkill.st(gs); }
    return r;
  };
  // a bubbled fish keeps its "perfect condition" mark wherever it goes
  const origSer = SaveSystem.serializeFish;
  SaveSystem.serializeFish = function (f) { const o = origSer.call(this, f); if (f && f.bubbled) o.bubbled = 1; return o; };
  const origRevive = Game._reviveFish;
  Game._reviveFish = function (f, scene) { const fi = origRevive.call(this, f, scene); if (f && f.bubbled && fi) fi.bubbled = true; return fi; };
})();

/* ---------- condition bonus: unstressed fish sell better and settle in happily ---------- */
(() => {
  if (typeof getSellPrice === 'function') {
    const orig = getSellPrice;
    getSellPrice = function (fish) { const p = orig(fish); return fish && fish.bubbled ? Math.ceil(p * BUB.sell) : p; }; // eslint-disable-line no-global-assign
  }
  if (typeof Game !== 'undefined' && Game.toTank) {
    const origToTank = Game.toTank;
    Game.toTank = function (idx) {
      const f = this.state?.basket?.[idx];
      const r = origToTank.apply(this, arguments);
      if (f && f.bubbled && this.state.tankFish.includes(f)) {
        f.mood = 100; f.hunger = Math.min(f.hunger ?? 20, 10);
        setTimeout(() => Game.notify(`${f.def.name}是被泡泡请回家的，一点没受惊，心情满满！`, 'success'), 500);
      }
      return r;
    };
  }
  if (typeof Aquarium !== 'undefined' && Aquarium.moodTarget) {
    const origMT = Aquarium.moodTarget;
    Aquarium.moodTarget = function (gs, f) { const m = origMT.apply(this, arguments); return f && f.bubbled ? Math.min(100, m + BUB.mood) : m; };
  }
  if (typeof GameBus !== 'undefined') GameBus.on('dive:photo', type => { try { BubbleSkill.onPhoto(type); } catch (e) { console.warn('bubble photo', e); } });
})();

/* ---------- quest log: a "潜水技能" section (after the chapters, residents and dailies) ---------- */
(() => {
  if (typeof QuestLog === 'undefined') return;
  const oh = QuestLog.html;
  QuestLog.html = function () {
    const h = oh.apply(this, arguments);
    try { const q = BubbleSkill.questHTML(); if (!q) return h; const i = h.lastIndexOf('<div class="ql-foot">'); return i < 0 ? h + q : h.slice(0, i) + q + h.slice(i); } catch (e) { return h; }
  };
})();

/* ---------- achievements (added to the V3-H panel) ---------- */
(() => {
  if (typeof V3HAch === 'undefined') return;
  const od = V3HAch.defs;
  const c = (cur, max) => [Math.min(cur, max), max];
  V3HAch.defs = function () {
    return od.apply(this, arguments).concat([
      { id: 'v4_ghostnet', group: 'sea', name: '解开鬼网', desc: '在开放海洋剪开缠住小鲸的鬼网', pearls: 1, prog: gs => c(BubbleSkill.st(gs).rescued ? 1 : 0, 1) },
      { id: 'v4_bub_student', group: 'sea', name: '鲸婆婆的学生', desc: '跟鲸婆婆学会「泡泡网」', pearls: 2, prog: gs => c(BubbleSkill.unlocked(gs) ? 1 : 0, 1) },
      { id: 'v4_bub_master', group: 'sea', name: '泡泡大师', desc: '泡泡网练到 Lv3「泡泡螺旋」', pearls: 3, prog: gs => c(BubbleSkill.lv(gs), 3) },
    ]);
  };
})();

/* ---------- sounds (WebAudio, through AudioManager like js/dive_sfx.js) ---------- */
const BubbleSfx = {
  _on() { return typeof AudioManager !== 'undefined' && AudioManager.enabled && AudioManager._gc && AudioManager._gc() && AudioManager._ok(); },
  _t(...a) { if (typeof DiveSfx !== 'undefined') DiveSfx._t(...a); },
  /** A pitch glide (osc frequency ramp). */
  glide(f0, f1, dur, vol, type = 'sine', delay = 0, atk = 0.01) {
    try {
      if (!this._on()) return;
      const A = AudioManager, t = A._t() + delay + 0.004;
      const [e, end] = A._env(A._g.sfx, t, atk, vol, dur);
      const o = A._osc(type, f0, t, end, e); o.frequency.exponentialRampToValueAtTime(f1, t + atk + dur);
    } catch (e) { /* audio is optional */ }
  },
  charge(k) { this.glide(260 + k * 260, 320 + k * 340, 0.08, 0.02 + k * 0.02); },
  ready() { [880, 1174.7].forEach((f, i) => this._t(f, 'sine', 0.05, 0.004, 0.02, 0.12, i * 0.05)); },
  spiralReady() { [1046.5, 1318.5, 1568].forEach((f, i) => this._t(f, 'triangle', 0.045, 0.004, 0.03, 0.18, i * 0.05)); },
  blow(k) { this.glide(170, 520 + k * 200, 0.32 + k * 0.2, 0.07, 'sine'); this.glide(340, 900, 0.18, 0.025, 'triangle', 0.05); DiveSfx.bubble?.(1.2); },
  wrap() { [1318.5, 1760, 2093].forEach((f, i) => this._t(f, 'sine', 0.035, 0.01, 0.04, 0.3, i * 0.06)); this.glide(600, 980, 0.25, 0.03); },
  pop() { this.glide(900, 380, 0.07, 0.07, 'sine'); this._t(1568, 'sine', 0.05, 0.003, 0.02, 0.22, 0.06); this._t(2093, 'sine', 0.04, 0.003, 0.02, 0.3, 0.12); },
  bounce() { this.glide(320, 180, 0.14, 0.06, 'triangle'); this.glide(200, 300, 0.12, 0.04, 'sine', 0.1); },
  nope() { this._t(330, 'sine', 0.05, 0.01, 0.04, 0.12); this._t(262, 'sine', 0.05, 0.01, 0.05, 0.16, 0.1); },
  // V5-O: struggle cues — the wriggle alarm, the tick as time runs out, 补吹一口 saved it, it broke free
  wriggle() { [1175, 1397, 1175, 1397].forEach((f, i) => this._t(f, 'triangle', 0.05, 0.003, 0.02, 0.05, i * 0.07)); },
  tick(k) { this._t(900 + k * 500, 'square', 0.022, 0.001, 0.005, 0.03); },
  saved() { this.glide(520, 1180, 0.16, 0.05, 'sine'); [1568, 2093, 2637].forEach((f, i) => this._t(f, 'sine', 0.05, 0.004, 0.04, 0.35, 0.08 + i * 0.06)); },
  escape() { this.glide(700, 240, 0.22, 0.07, 'triangle'); this.pop(); if (typeof DiveSfx !== 'undefined') DiveSfx.splash?.(); },
  snip() { this._t(2400, 'square', 0.035, 0.001, 0.004, 0.03); this._t(1700, 'square', 0.03, 0.001, 0.004, 0.04, 0.03); this.glide(500, 260, 0.1, 0.03, 'triangle', 0.02); },
  /** 鲸歌: slow, low glides. */
  song(k = 1) {
    this.glide(180, 260, 1.1, 0.07 * k, 'sine', 0, 0.3); this.glide(260, 150, 1.3, 0.06 * k, 'sine', 1.2, 0.2);
    this.glide(360, 520, 0.9, 0.025 * k, 'triangle', 0.4, 0.3); this.glide(140, 110, 1.6, 0.05 * k, 'sine', 2.2, 0.3);
  },
  spiral() { for (let i = 0; i < 8; i++) this.glide(300 + i * 60, 600 + i * 80, 0.12, 0.025, 'sine', i * 0.16); this.glide(120, 240, 1.6, 0.05, 'sine', 0, 0.3); },
};

/* ==========================================================================
   Drawing helpers (shared with js/whale_gran.js)
   ========================================================================== */
const BubbleArt = {
  /** An iridescent, wobbling bubble (world or screen space). */
  draw(ctx, x, y, r, t, ph = 0, a = 1, lite = false) {
    if (r < 1) return;
    const wob = Math.sin(t * 5.2 + ph) * 0.045, rx = r * (1 + wob), ry = r * (1 - wob);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= a;
    // body: clear centre, denser edge
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(220,245,255,0.05)'); g.addColorStop(0.72, 'rgba(190,235,255,0.09)'); g.addColorStop(0.93, 'rgba(210,240,255,0.3)'); g.addColorStop(1, 'rgba(230,250,255,0.5)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    // iridescent film on the rim (conic where supported)
    ctx.lineWidth = Math.max(1.4, r * 0.07);
    if (!lite && ctx.createConicGradient) {
      const cg = ctx.createConicGradient(t * 0.9 + ph, 0, 0);
      [['rgba(255,150,210,.75)', 0], ['rgba(255,226,140,.7)', 0.18], ['rgba(140,255,220,.7)', 0.36], ['rgba(120,190,255,.75)', 0.55], ['rgba(200,150,255,.7)', 0.75], ['rgba(255,150,210,.75)', 1]].forEach(([c, s]) => cg.addColorStop(s, c));
      ctx.strokeStyle = cg;
    } else ctx.strokeStyle = 'rgba(200,240,255,0.7)';
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.8, r * 0.025);
    ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.97, ry * 0.97, 0, 0, Math.PI * 2); ctx.stroke();
    // highlights: a window glint top-left, a dot, a soft reflection bottom-right
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1.2, r * 0.09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.62, Math.max(0.8, r * 0.07), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.78, Math.PI * 0.12, Math.PI * 0.42); ctx.stroke();
    ctx.restore();
  },
};

/* ==========================================================================
   DiveScene mixins
   ========================================================================== */
if (typeof DiveScene !== 'undefined') {
  const P = DiveScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, a); }; };

  wrap('_enter', function (o, a) {
    this.bub = { charging: false, k: 0, hold: 0, list: [], fx: [], curtain: [], spiral: null, bandT: 0, hintT: 0, tick: 0, readyT: 0, full: false };
    const r = o.apply(this, a);
    this._wgEnter?.();
    this._bubHudSync(true);
    return r;
  });
  wrap('_leave', function (o, a) { this._bubFlush(); if (this.bub) { this.bub.charging = false; this.bub.spiral = null; } return o.apply(this, a); });
  wrap('_endDive', function (o, a) { this._bubFlush(); if (this.bub) this.bub.charging = false; return o.apply(this, a); });
  wrap('_blackout', function (o, a) { this._bubDropAll(); return o.apply(this, a); });
  wrap('_predatorSpot', function (o, a) { this._bubDropAll(); return o.apply(this, a); });
  wrap('_paused', function (o, a) { return o.apply(this, a) || (typeof StoryTalk !== 'undefined' && StoryTalk.open()); });
  wrap('update', function (o, a) {
    const dt = a[0], cut = this.bub && this.bub.cut;
    let keep = null;
    if (cut && this.cat) { keep = { x: this.cat.x, y: this.cat.y, o2: this.o2 }; this.cat.inv = Math.max(this.cat.inv, 0.5); if (this.pred && this.pred.st === 'idle') this.pred.next = Math.max(this.pred.next, 12); }
    const r = o.apply(this, a);
    if (keep) { const c = this.cat; c.x = keep.x; c.y = keep.y; c.vx = c.vy = 0; c.hidden = null; this.o2 = keep.o2; this.keys = {}; this.joy = null; this.mouse.down = false; }
    if (this.world && this.bub) { this._bubUpdate(dt); this._wgUpdate?.(dt); }
    return r;
  });
  wrap('_updateCamera', function (o, a) {
    const { cam } = this, px = cam.x, py = cam.y;
    const r = o.apply(this, a);
    const f = this._wgFocus?.(); if (f) { const k = 1 - Math.exp(-2.5 * a[0]); cam.x = px + (f.x - px) * k; cam.y = py + (f.y - py) * k; } // the lesson frames the scene, not the cat
    return r;
  });
  // the net can't take fragile little reef fish: point at the bubble when it's learned
  wrap('_netResolve', function (o, a) {
    const n = this.floaters.length, r = o.apply(this, a);
    if (BubbleSkill.unlocked(this.gs)) for (let i = n; i < this.floaters.length; i++) if (this.floaters[i].text === '太稀有了，用相机记录它吧') this.floaters[i].text = '太娇贵了，网会伤到它——试试泡泡网';
    return r;
  });
  // herding: during a spiral, nearby fish are drawn into the curtain
  wrap('_palSteer', function (o, a) {
    const [f, dt] = a, s = this.bub && this.bub.spiral;
    if (s && !f.friend) {
      const dx = s.cx - f.x, dy = s.cy - 40 - f.y, d = Math.hypot(dx, dy);
      if (d < 360) { f.flee = 0; const sw = 0.9, sp = Math.min(260, 40 + d * 1.6); return { x: (dx / (d || 1)) * sp - dy / (d || 1) * sp * sw * 0.5, y: (dy / (d || 1)) * sp + dx / (d || 1) * sp * sw * 0.3 }; }
    }
    return o.apply(this, a);
  });
  wrap('_buildHud', function (o, a) {
    const r = o.apply(this, a), el = this.hudEl; if (!el) return r;
    const acts = el.querySelector('.dv-actions'), net = acts && acts.querySelector('.dv-btn-net'); if (!acts) return r;
    acts.insertAdjacentHTML('beforeend', `<button class="dv-btn dv-btn-bub hidden" aria-label="泡泡网（按住 B 蓄力，松开吹）"><span class="bub-ring"></span>${icon('bubble', 28)}<span>泡泡</span><b class="bub-lvb">Lv1</b><kbd>B</kbd></button>`);
    const b = acts.querySelector('.dv-btn-bub');
    if (net) acts.insertBefore(b, net);
    const up = e => { if (e) { e.preventDefault(); e.stopPropagation(); } if (b._held) { b._held = false; this.bubbleRelease(); } };
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* */ } b._held = true; this.bubbleStart(); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => e.preventDefault());
    this._bubBtn = b;
    return r;
  });
  wrap('_updateHud', function (o, a) { const r = o.apply(this, a); this._bubHudSync(false); return r; });

  Object.assign(P, {
    /* ---------- where / whether a bubble can be blown ---------- */
    _bubNearFloor() { const c = this.cat; return this.world.floorAt(c.x) - c.y <= BUB.band; },
    _bubCan(quiet) {
      if (!this._isLive() || this.black || this._paused() || !this.bub || this.bub.cut) return false;
      if (!BubbleSkill.unlocked(this.gs)) return false;
      const c = this.cat;
      if (!this.charged || c.y < DIVE_SURFACE_Y + 10) { if (!quiet) this._floater('潜到水下才能吹泡泡', c.x, c.y - 60, '#a8e0e3', 14, 1.4); return false; }
      if (this.ride || this.bub.spiral) return false;
      if (!this._bubNearFloor()) {
        if (!quiet) { this.bub.bandT = 2.6; this._bubHint(); BubbleSfx.nope(); }
        return false;
      }
      return true;
    },
    _bubHint() {
      const c = this.cat; if (this.t - (this.bub.hintT || -9) < 1.2) return;
      this.bub.hintT = this.t;
      this._floater('靠近海底才能吹泡泡', c.x, c.y - 62, '#bfefff', 16, 1.8, true);
    },
    bubbleStart() {
      if (this._bubStruggling()) { this.bubbleTopUp(); return false; } // V5-O: 补吹一口 beats a new bubble
      if (!this._bubCan(false)) return false;
      if (this.photo.on) this.toggleCamera(false);
      const B = this.bub; B.charging = true; B.k = 0; B.hold = 0; B.tick = 0; B.readyT = 0; B.spiralReady = false;
      this._btnPulse?.('bub');
      return true;
    },
    _bubCost(k) { const c = BubbleSkill.cfg(BubbleSkill.lv(this.gs)); return Math.round((c.o2[0] + c.o2[1] * k) * 10) / 10; },
    _bubR(k) { const c = BubbleSkill.cfg(BubbleSkill.lv(this.gs)); return c.rMin + (c.rMax - c.rMin) * k; },
    /** The point in front of the helmet where the bubble forms. */
    _bubMouth(r) { const m = this._mouth(), c = this.cat; return { x: m.x + c.facing * (r * 0.8 + 4), y: m.y - r * 0.5 }; },
    bubbleRelease() {
      const B = this.bub; if (!B || !B.charging) return false;
      B.charging = false;
      if (!this._isLive() || this.black || !this.charged) return false;
      const c = this.cat;
      if (B.spiralReady) { B.spiralReady = false; return this._bubSpiral(); }
      const k = Math.max(0.05, B.k), r = this._bubR(k), cost = this._bubCost(k);
      if (this.o2 - cost < 2) { this._floater('氧气不够吹泡泡了', c.x, c.y - 60, '#ff8a6b', 15, 1.6); BubbleSfx.nope(); return false; }
      this.o2 -= cost;
      const m = this._bubMouth(r);
      B.list.push({ x: m.x, y: m.y, r, vx: c.facing * 18 + c.vx * 0.2, vy: -30, t: 0, ph: Math.random() * 6, o: null, state: 'rise', bounced: 0, life: 5.5, cost }); // V5-O: cost → the escape refund
      BubbleSkill.st(this.gs).blown++;
      this._floater(`-${cost} 氧气`, c.x, c.y - 44, '#8fe0ff', 14, 1.2);
      c.expr = { k: 'happy', t: 0.9 };
      BubbleSfx.blow(k);
      for (let i = 0; i < 6; i++) this.particles.push({ k: 'bub', x: m.x, y: m.y, vx: c.facing * (20 + Math.random() * 40), vy: -20 - Math.random() * 30, r: 1.2 + Math.random() * 2, life: 1.6, max: 1.6, ph: Math.random() * 6, d: i * 0.03 });
      GameBus.emit('dive:bubble', k);
      return true;
    },
    /** Lv3: the cat swims a loop exhaling a curtain of bubbles; fish inside are herded and wrapped. */
    _bubSpiral() {
      const c = this.cat;
      if (this.o2 - BUB.spiralO2 < 2) { this._floater('氧气不够转泡泡螺旋了', c.x, c.y - 60, '#ff8a6b', 15, 1.6); BubbleSfx.nope(); return false; }
      this.o2 -= BUB.spiralO2;
      const R = BUB.spiralR, dir = c.facing;
      this.bub.spiral = { t: 0, cx: c.x + dir * R, cy: c.y, R, dir, emit: 0, y0: c.y };
      this._floater(`泡泡螺旋！ -${BUB.spiralO2} 氧气`, c.x, c.y - 60, '#ffe08a', 17, 1.6, true);
      c.expr = { k: 'proud', t: 2.4 };
      BubbleSfx.spiral();
      BubbleSkill.st(this.gs).spirals++;
      GameBus.emit('dive:bubble-spiral');
      return true;
    },

    /* ---------- per frame ---------- */
    _bubUpdate(dt) {
      const B = this.bub, c = this.cat, w = this.world, t = this.t;
      B.bandT = Math.max(0, B.bandT - dt);
      if (this.black) { B.charging = false; B.spiral = null; }
      // charging: the bubble grows at the helmet; Lv3 can keep holding for the spiral
      if (B.charging) {
        if (!this.charged || this.ride || this.black || c.y < DIVE_SURFACE_Y) B.charging = false;
        else if (!this._bubNearFloor()) { B.charging = false; B.bandT = 2.6; this._bubHint(); BubbleSfx.nope(); }
      }
      if (B.charging) {
        const cfg = BubbleSkill.cfg(BubbleSkill.lv(this.gs)), was = B.k;
        B.k = Math.min(1, B.k + dt / cfg.charge);
        if (B.k >= 1 && was < 1) BubbleSfx.ready();
        if (B.k >= 1 && cfg.spiral) { B.hold += dt; if (B.hold >= BUB.spiralHold && !B.spiralReady) { B.spiralReady = true; BubbleSfx.spiralReady(); } }
        c.expr = { k: 'puff', t: 0.2 };
        const drag = Math.exp(-2.4 * dt); c.vx *= drag; c.vy *= drag; // holding a breath steady
        if ((B.tick -= dt) <= 0 && B.k < 1) { B.tick = 0.16; BubbleSfx.charge(B.k); }
      }
      // the spiral: an orbit in front of the cat, exhaling the curtain
      const S = B.spiral;
      if (S) {
        S.t += dt;
        const u = Math.min(1, S.t / BUB.spiralT), a = Math.PI * (S.dir > 0 ? 1 : 0) + S.dir * u * Math.PI * 2 * -1;
        const ox = Math.cos(a) * S.R, oy = Math.sin(a) * S.R * 0.38;
        const nx = S.cx + ox, ny = Math.min(w.floorAt(S.cx + ox) - 26, S.y0 - u * 70 + oy);
        c.vx = (nx - c.x) / Math.max(dt, 0.001); c.vy = (ny - c.y) / Math.max(dt, 0.001);
        c.vx = Math.max(-420, Math.min(420, c.vx)); c.vy = Math.max(-300, Math.min(300, c.vy));
        c.x = nx; c.y = ny; if (Math.abs(c.vx) > 10) c.facing = c.vx > 0 ? 1 : -1;
        if ((S.emit -= dt) <= 0 && u < 1) {
          S.emit = 0.022;
          const m = this._mouth();
          const ca = Math.atan2((m.y - S.cy) / 0.38, m.x - S.cx), cR = S.R * (0.9 + Math.random() * 0.2);
          B.curtain.push({ a: ca, R: cR, y: m.y - Math.sin(ca) * cR * 0.3, vy: -38 - Math.random() * 26, r: 4 + Math.random() * 7, t: 0, ph: Math.random() * 6, life: 2.8 + Math.random() * 0.6, cx: S.cx });
          if (Math.random() < 0.6) this.particles.push({ k: 'bub', x: m.x, y: m.y, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 40, r: 1.2 + Math.random() * 2.4, life: 2, max: 2, ph: Math.random() * 6, d: 0 });
        }
        if (S.t >= BUB.spiralT) { B.spiral = null; this._bubSpiralClose(S); }
      }
      for (const q of B.curtain) { q.t += dt; q.a += dt * 0.25; q.R *= Math.exp(-dt * 0.12); q.y += q.vy * dt; q.vy = Math.max(-80, q.vy - 12 * dt); }
      B.curtain = B.curtain.filter(q => q.t < q.life && q.y > w.waveY(q.cx, t) + 6);
      // bubbles
      for (const b of B.list) this._bubStep(b, dt);
      B.list = B.list.filter(b => !b.dead);
      for (const f of B.fx) { f.t += dt; }
      B.fx = B.fx.filter(f => f.t < f.life);
    },
    _bubFishW(o, big) { const f = o.f, bs = f.birthScale || 0.6, g = bs + (1 - bs) * Math.min((f.age || 0) / 7200, 1); return f.def.size.w * g * (big ? o.scale || 1 : 1); },
    _bubRoom() { let n = 0; for (const b of this.bub.list) if (b.o) n++; return this.bag.length + n < this.gear.net; },
    _bubStep(b, dt) {
      const w = this.world, t = this.t;
      b.t += dt; b.ph += dt;
      if (b.state === 'rise') {
        b.vy = Math.max(-118, b.vy - 70 * dt); b.vx *= Math.exp(-1.4 * dt);
        b.x += (b.vx + Math.sin(b.t * 3.1 + b.ph) * 16) * dt; b.y += b.vy * dt;
        b.bounced = Math.max(0, b.bounced - dt);
        // fish it meets
        const tryWrap = (o, arr, big) => {
          const half = this._bubFishW(o, big) / 2, d = Math.hypot(o.x - b.x, o.y - b.y);
          if (d > b.r + half * 0.55) return false;
          if (half * 0.92 > b.r) { // too big: the bubble bounces off, the fish startles
            if (b.bounced > 0) return false;
            b.bounced = 0.6; b.vx += (b.x < o.x ? -1 : 1) * 120; b.vy = 40; b.wob = 1;
            if (!big) { o.flee = 0.8; o.fx = Math.sign(o.x - b.x) || 1; o.fyv = -0.3; }
            this._floater(big ? '太大了，泡泡装不下' : '这条鱼太大啦，吹个更大的泡泡', b.x, b.y - b.r - 14, '#bfefff', 14, 1.4);
            BubbleSfx.bounce();
            return false;
          }
          const bigN = this._bubBig && this._bubBig.dive === this.stats.dives ? this._bubBig.n : 0; // V4-I: per dive (charge)
          if (big && bigN + this.bub.list.filter(q => q.o && q.o.big).length >= BUB.bigPerDive) {
            if (b.bounced > 0) return false;
            b.bounced = 0.6; b.vx += (b.x < o.x ? -1 : 1) * 90; b.vy = 30;
            this._floater('今天已经请了一条娇贵的鱼回家，这条就拍张照吧', b.x, b.y - b.r - 14, '#bfefff', 14, 1.6);
            return false;
          }
          if (!this._bubRoom()) { if (!this.bub.full) { this.bub.full = true; this._floater('网兜满了！浮上去倒进鱼篮', b.x, b.y - b.r - 16, '#ffe3a3', 15, 1.8); DiveSfx.netFull?.(); } return false; }
          arr.splice(arr.indexOf(o), 1);
          o.f.captured = true;
          b.o = { o, big, arr }; b.state = 'carry'; b.ct = 0; b.r = Math.max(b.r, half + 6); b.vy = -26; b.vx *= 0.3;
          this._sparkle(o.x, o.y, 10, '#d8f6ff');
          BubbleSfx.wrap();
          this._bubStrugStart(b); // V5-O
          return true;
        };
        for (const o of this.fish.slice()) { if (o.friend || o.f.captured) continue; if (tryWrap(o, this.fish, false)) break; }
        if (b.state === 'rise') for (const g of this.big.slice()) {
          if (g.large || FISH_TYPES[g.f.type]?.rarity === 'legendary') { // never: but a big one still bounces the bubble
            const d = Math.hypot(g.x - b.x, g.y - b.y), half = this._bubFishW(g, true) / 2;
            if (d < b.r + half * 0.5 && !b.bounced) { b.bounced = 0.8; b.vx += (b.x < g.x ? -1 : 1) * 140; b.vy = 30; this._floater('太大了，泡泡装不下', b.x, b.y - b.r - 14, '#bfefff', 14, 1.4); BubbleSfx.bounce(); }
            continue;
          }
          if (tryWrap(g, this.big, true)) break;
        }
        if (b.t > b.life || b.y - b.r < w.waveY(b.x, t) + 4) this._bubPop(b, false);
      } else if (b.state === 'carry' && b.strug) { // V5-O: wriggling — hovers, shakes, counts down
        const S = b.strug, was = S.t; S.t -= dt;
        b.vy = Math.max(b.vy * Math.exp(-3 * dt), -14); b.vx *= Math.exp(-2 * dt);
        b.x += (b.vx + Math.sin(b.t * 19 + b.ph) * 30) * dt; b.y += b.vy * dt;
        const o = b.o.o; o.x = b.x; o.y = b.y; o.f.x = b.x; o.f.y = b.y;
        b.wob = Math.max(b.wob || 0, 0.7);
        const k = 1 - S.t / S.max; if (Math.floor(was * 4) !== Math.floor(S.t * 4) && S.t > 0) BubbleSfx.tick(k);
        if (S.t <= 0) this._bubEscape(b);
      } else if (b.state === 'carry') {
        b.ct += dt;
        b.vy = Math.max(-60, b.vy - 30 * dt);
        b.x += (b.vx + Math.sin(b.t * 2.4 + b.ph) * 10) * dt; b.vx *= Math.exp(-1.2 * dt); b.y += b.vy * dt;
        const o = b.o.o; o.x = b.x; o.y = b.y; o.f.x = b.x; o.f.y = b.y;
        if (b.ct > (b.delay || 0) + 1.15) this._bubPop(b, true);
      }
    },
    _bubPop(b, landed) {
      b.dead = true;
      const n = Quality.n ? Quality.n(10) : 10;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; this.particles.push({ k: 'bub', x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50 - 20, r: 1 + Math.random() * 2, life: 1, max: 1, ph: Math.random() * 6, d: 0 }); }
      this.bub.fx.push({ k: 'ring', x: b.x, y: b.y, r: b.r, t: 0, life: 0.45 });
      if (!landed || !b.o) { DiveSfx.pop?.(); return; }
      const f = b.o.o.f; f.bubbled = true; f.captured = true;
      // V4-I: the dive spawns its camera creatures full-grown (age 7200, birthScale 1) for the photo; one taken home in a
      // bubble is a wild catch like any other — young, wild-sized. As adults they sold for 600–1000 each (a dive with
      // the big net ≈ 150 coins / stamina, ~8× trolling); now ~100–130, the +20% bubble bonus on top.
      if (b.o.big) { f.age = 0; f.level = 1; f.birthScale = 0.58 + Math.random() * 0.28; if (!this._bubBig || this._bubBig.dive !== this.stats.dives) this._bubBig = { dive: this.stats.dives, n: 0 }; this._bubBig.n++; }
      this.bag.push(f); this.stats.netted++; this.stats.bubbled = (this.stats.bubbled || 0) + 1;
      const col = DIVE_RARITY_COL[f.def.rarity] || '#fff';
      this._floater(`🫧 ${f.def.name} · 完好无损`, b.x, b.y - b.r - 12, col === '#b7c5cc' ? '#dff6ff' : col, 16, 1.7, true);
      this._sparkle(b.x, b.y, 12, '#ffe8f6');
      BubbleSfx.pop();
      this._hudNet(); this.cat.expr = { k: 'happy', t: 1.4 };
      BubbleSkill.addCatch(1);
      GameBus.emit('dive:bubble-catch', f.type, b.o.big);
    },
    _bubSpiralClose(S) {
      // everything (small enough) inside the curtain is wrapped, one bubble each
      const inside = (o, big) => { const dx = o.x - S.cx, dy = o.y - (S.cy - 40); return Math.abs(dx) < S.R + 70 && dy > -240 && dy < 110 && (!big || (!o.large && FISH_TYPES[o.f.type]?.rarity !== 'legendary')); };
      const cand = [...this.fish.filter(o => !o.friend && !o.f.captured && inside(o, false)).map(o => [o, this.fish, false]), ...this.big.filter(o => inside(o, true)).map(o => [o, this.big, true])];
      cand.sort((a, b) => Math.hypot(a[0].x - S.cx, a[0].y - S.cy) - Math.hypot(b[0].x - S.cx, b[0].y - S.cy));
      let n = 0, skipped = 0;
      for (const [o, arr, big] of cand) {
        const half = this._bubFishW(o, big) / 2;
        if (half > 60) { skipped++; continue; }
        if (!this._bubRoom()) { skipped++; continue; }
        arr.splice(arr.indexOf(o), 1); o.f.captured = true;
        this.bub.list.push({ x: o.x, y: o.y, r: half + 8, vx: (o.x - S.cx) * 0.6 + (n % 2 ? 55 : -55) * (n > 0 ? 1 : 0), vy: -20 - n * 6, t: 0, ph: Math.random() * 6, o: { o, big, arr }, state: 'carry', ct: 0, delay: n * 0.18, bounced: 0, life: 5 });
        this._sparkle(o.x, o.y, 8, '#fff2c4'); n++;
      }
      for (const s of this.schools) if (Math.hypot(s.x - S.cx, s.y - S.cy) < 420) { s.x += (S.cx - s.x) * 0.5; s.y += (S.cy - 80 - s.y) * 0.5; s.scare = 0; } // the little school swirls up the middle
      this.bub.fx.push({ k: 'ring', x: S.cx, y: S.cy - 60, r: S.R, t: 0, life: 0.7, gold: true });
      if (n) { BubbleSfx.wrap(); this._floater(`泡泡螺旋圈住了 ${n} 条鱼！`, S.cx, S.cy - 120, '#ffe08a', 17, 2, true); this.shake = 0.12; }
      else this._floater(skipped ? '网兜满了，泡泡帘子散开了' : '帘子里没有鱼……对准鱼群再试试', S.cx, S.cy - 110, '#bfefff', 15, 1.8);
    },
    /* ---------- V5-O: the struggle (1.0's needsConfirm / escapeTimer, made fair for phones) ---------- */
    _bubStrugWin(f) {
      const base = f && f.def && BUB.strug[f.def.rarity]; if (!base) return 0;
      return Math.round(base * (BUB.strugLv[BubbleSkill.lv(this.gs)] || 1) * 100) / 100;
    },
    _bubStruggling() { const B = this.bub; return !!(B && B.list.some(b => b.strug && !b.dead)); },
    _bubStrugStart(b) {
      const win = this._bubStrugWin(b.o.o.f); if (!win) return false;
      b.strug = { t: win, max: win }; b.vy = -10; b.wob = 1;
      this._floater('它在挣扎！', b.x, b.y + b.r + 44, '#ffd76a', 16, Math.min(1.4, win), true); // under the bubble: the 「补吹一口！」 label sits above it
      BubbleSfx.wriggle(); _bubBuzz([25, 40, 25]);
      this.stats.bubStruggles = (this.stats.bubStruggles || 0) + 1;
      this._bubHudSync(true);
      GameBus.emit('dive:bubble-struggle', b.o.o.f.type, win);
      return true;
    },
    /** 补吹一口: the most urgent wriggling bubble is sealed and carries on to the bag. */
    bubbleTopUp(b) {
      const B = this.bub; if (!B) return false;
      b = b || B.list.filter(q => q.strug && !q.dead).sort((p, q) => p.strug.t - q.strug.t)[0];
      if (!b || !b.strug) return false;
      const left = b.strug.t / b.strug.max;
      b.strug = null; b.ct = 0; b.vy = -40; b.wob = 1;
      this._sparkle(b.x, b.y, 16, '#fff2b0'); this._sparkle(b.x, b.y, 8, '#d8f6ff');
      B.fx.push({ k: 'ring', x: b.x, y: b.y, r: b.r, t: 0, life: 0.5, gold: true });
      this._floater(left > 0.6 ? '补吹一口！稳稳套住' : '好险！套住了', b.x, b.y - b.r - 16, '#ffe08a', 17, 1.4, true);
      BubbleSfx.saved(); _bubBuzz(18);
      this.cat.expr = { k: 'happy', t: 1.2 };
      this.stats.bubSaved = (this.stats.bubSaved || 0) + 1;
      this._bubTapT = performance.now();
      this._bubHudSync(true);
      GameBus.emit('dive:bubble-saved', b.o.o.f.type);
      return true;
    },
    /** Too slow: pop + splash, the fish swims off, part of the bubble's oxygen comes back. */
    _bubEscape(b, quiet) {
      const { o, arr } = b.o, f = o.f;
      b.strug = null;
      this._bubPop(b, false);
      f.captured = false;
      if (arr === this.big) { o.x = b.x; o.y = b.y; if (!this.big.includes(o)) this.big.push(o); }
      else this._dropFish(f, b.x, b.y);
      this.stats.bubEscaped = (this.stats.bubEscaped || 0) + 1;
      GameBus.emit('dive:bubble-escape', f.type);
      if (quiet) return;
      this._splash(b.x, b.y - 10, 12);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; this.particles.push({ k: 'spark', x: b.x, y: b.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140 - 40, r: 2 + Math.random() * 2, life: 0.6, max: 0.6, col: '#cfefff' }); }
      const back = Math.round((b.cost || 0) * BUB.strugRefund * 10) / 10;
      if (back > 0) this.o2 = Math.min(this.o2Max || this.o2 + back, this.o2 + back);
      this._floater('鱼挣脱了！', b.x, b.y - b.r - 14, '#ff9a7a', 19, 1.6, true);
      if (back > 0) this._floater(`泡泡里的氧气回来了 +${back}`, b.x, b.y - b.r + 10, '#8fe0ff', 13, 1.5);
      BubbleSfx.escape(); _bubBuzz([60, 50, 60]);
      this.shake = Math.max(this.shake || 0, 0.12);
      this.cat.expr = { k: 'sad', t: 1.4 };
      this._bubHudSync(true);
    },
    /** A tap on the canvas (screen / logical px): seals a wriggling bubble when it lands on or near it. */
    _bubTapAt(x, y) {
      const B = this.bub, cam = this.cam; if (!B || !cam || !this._bubStruggling()) return false;
      let best = null, bd = 1e9;
      for (const b of B.list) {
        if (!b.strug || b.dead) continue;
        const sx = (b.x - cam.x) * cam.z + this.W / 2, sy = (b.y - cam.y) * cam.z + this.H / 2;
        const d = Math.hypot(x - sx, y - sy), R = Math.max(BUB.strugTapR, (b.r + 30) * cam.z);
        if (d <= R && d < bd) { bd = d; best = b; }
      }
      return best ? this.bubbleTopUp(best) : false;
    },
    /** Surfacing / leaving: bubbles already carrying a fish land in the bag right away. */
    _bubFlush() {
      const B = this.bub; if (!B) return;
      for (const b of B.list) if (b.state === 'carry' && b.o && !b.dead) { if (b.strug) this._bubEscape(b, true); else this._bubPop(b, true); } // V5-O
      B.list = []; B.curtain = [];
    },
    /** Blackout / the predator: the bubbles burst and the fish swim off. */
    _bubDropAll() {
      const B = this.bub; if (!B) return;
      for (const b of B.list) if (b.o && !b.dead) { const { o, arr } = b.o; o.f.captured = false; if (arr === this.big) this.big.push(o); else this._dropFish(o.f, b.x, b.y); }
      B.list = []; B.charging = false; B.spiral = null;
    },

    /* ---------- drawing (world space; js/scenes/dive.js render hook) ---------- */
    _drawBubbles(ctx) {
      const B = this.bub; if (!B) return;
      const t = this.t, lite = Quality.level === '低', w = this.world, c = this.cat;
      // the "close enough to the floor" band, after a failed try
      if (B.bandT > 0) {
        const a = Math.min(1, B.bandT / 0.6) * (0.55 + 0.25 * Math.sin(t * 6)), x0 = c.x - 340, x1 = c.x + 340;
        ctx.save(); ctx.setLineDash([10, 9]); ctx.lineDashOffset = -t * 30; ctx.lineWidth = 3; ctx.strokeStyle = `rgba(160,236,255,${a.toFixed(3)})`;
        ctx.beginPath(); for (let x = x0; x <= x1; x += 20) { const y = w.floorAt(x) - BUB.band; x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); ctx.setLineDash([]);
        const gy = w.floorAt(c.x) - BUB.band;
        const g = ctx.createLinearGradient(0, gy, 0, gy + BUB.band); g.addColorStop(0, `rgba(140,230,255,${(a * 0.16).toFixed(3)})`); g.addColorStop(1, 'rgba(140,230,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x0, gy, x1 - x0, BUB.band);
        ctx.font = `800 15px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7,22,36,0.75)'; ctx.fillStyle = `rgba(200,244,255,${Math.min(1, a + 0.2).toFixed(3)})`;
        const ly = gy - 12; ctx.strokeText('在这条线以下吹泡泡 ↓', c.x, ly); ctx.fillText('在这条线以下吹泡泡 ↓', c.x, ly);
        // still far above it: chevrons under the cat, with how much further down
        const need = gy - c.y;
        if (need > 20) {
          for (let i = 0; i < 3; i++) { const yy = c.y + 54 + i * 13 + ((t * 26) % 13), aa = a * (1 - i * 0.25);
            ctx.strokeStyle = `rgba(191,244,255,${aa.toFixed(3)})`; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.beginPath(); ctx.moveTo(c.x - 11, yy); ctx.lineTo(c.x, yy + 8); ctx.lineTo(c.x + 11, yy); ctx.stroke(); }
          const txt = `再往下 ${Math.max(1, Math.ceil(need / DIVE_M))} 米`;
          ctx.font = `800 13px ${_DV_FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7,22,36,0.75)'; ctx.fillStyle = `rgba(200,244,255,${Math.min(1, a + 0.2).toFixed(3)})`;
          ctx.strokeText(txt, c.x, c.y + 112); ctx.fillText(txt, c.x, c.y + 112);
        }
        ctx.restore();
      }
      // the spiral's footprint: a soft ring on the water where the curtain stands
      const SP = B.spiral;
      if (SP) {
        const u = Math.min(1, SP.t / BUB.spiralT), cyB = SP.y0 - u * 70;
        ctx.save(); ctx.strokeStyle = `rgba(191,244,255,${(0.35 * Math.sin(u * Math.PI)).toFixed(3)})`; ctx.lineWidth = 3; ctx.setLineDash([3, 7]); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.ellipse(SP.cx, cyB, SP.R, SP.R * 0.38, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        const gg = ctx.createRadialGradient(SP.cx, cyB - 60, 10, SP.cx, cyB - 60, SP.R * 1.6); gg.addColorStop(0, `rgba(255,236,170,${(0.12 * u).toFixed(3)})`); gg.addColorStop(1, 'rgba(255,236,170,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(SP.cx, cyB - 60, SP.R * 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // curtain (spiral): back half first, then front half brighter
      if (B.curtain.length) {
        for (const pass of [0, 1]) for (const q of B.curtain) {
          const front = Math.sin(q.a) > 0; if (front !== !!pass) continue;
          const x = q.cx + Math.cos(q.a) * q.R, k = 1 - q.t / q.life;
          BubbleArt.draw(ctx, x, q.y + Math.sin(q.a) * q.R * 0.3, q.r * (front ? 1.1 : 0.8), t, q.ph, Math.min(1, k * 2) * (front ? 0.95 : 0.5), lite);
        }
      }
      // bubbles (with a fish inside when carrying)
      for (const b of B.list) {
        const wob = b.wob ? (b.wob = Math.max(0, b.wob - 0.03)) : 0, r = b.r * (1 + wob * (b.strug ? 0.09 : 0.15) * Math.sin(t * (b.strug ? 24 : 30)));
        if (b.o) {
          const o = b.o.o, f = o.f, fw = this._bubFishW(o, b.o.big), s = Math.min(1, (r * 1.75) / fw) * (b.o.big ? o.scale || 1 : 1);
          ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.strug ? Math.sin(t * 17 + b.ph) * 0.55 : Math.sin(t * 2.2 + b.ph) * 0.25); ctx.scale(s, s); // V5-O: a wriggling fish thrashes
          f.x = 0; f.y = 0; try { drawFish(ctx, f, 0.016); } catch (e) { /* drawing only */ }
          ctx.restore(); f.x = b.x; f.y = b.y;
          // a soft glow so the wrapped fish reads as "safe"
          const g = ctx.createRadialGradient(b.x, b.y, r * 0.3, b.x, b.y, r * 1.25); g.addColorStop(0, 'rgba(255,240,250,0)'); g.addColorStop(1, 'rgba(255,220,245,0.14)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r * 1.25, 0, Math.PI * 2); ctx.fill();
        }
        BubbleArt.draw(ctx, b.x, b.y, r, t, b.ph, 1, lite);
        if (b.strug) this._bubDrawStrug(ctx, b, r, t); // V5-O
      }
      for (const f of B.fx) {
        const u = f.t / f.life; ctx.strokeStyle = f.gold ? `rgba(255,224,138,${(0.8 * (1 - u)).toFixed(3)})` : `rgba(230,250,255,${(0.8 * (1 - u)).toFixed(3)})`; ctx.lineWidth = 2.5 * (1 - u) + 0.5;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + u * 0.8), 0, Math.PI * 2); ctx.stroke();
      }
      // charging: the bubble forming at the helmet + a meter ring + the oxygen it will cost
      if (B.charging) {
        const k = Math.max(0.05, B.k), r = this._bubR(k), m = this._bubMouth(r);
        BubbleArt.draw(ctx, m.x, m.y, r, t, 0, 0.55 + 0.45 * k, lite);
        const R = r + 10, gold = B.spiralReady;
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(10,30,50,0.35)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(m.x, m.y, R, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = gold ? '#ffd76a' : B.k >= 1 ? '#bff4ff' : '#8fe0ff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(m.x, m.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * B.k); ctx.stroke();
        if (BubbleSkill.cfg(BubbleSkill.lv(this.gs)).spiral && B.k >= 1) { // Lv3: second ring fills toward the spiral
          const u = Math.min(1, B.hold / BUB.spiralHold);
          ctx.strokeStyle = gold ? `rgba(255,215,106,${(0.6 + 0.4 * Math.sin(t * 12)).toFixed(3)})` : 'rgba(255,215,106,0.85)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(m.x, m.y, R + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * u); ctx.stroke();
          if (gold) for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.arc(m.x + Math.cos(a) * (R + 7), m.y + Math.sin(a) * (R + 7), 2.4, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.font = `800 13px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7,22,36,0.75)';
        const lbl = gold ? `泡泡螺旋 −${BUB.spiralO2} 氧气` : `−${this._bubCost(k)} 氧气`;
        ctx.fillStyle = gold ? '#ffe08a' : '#bff4ff'; ctx.strokeText(lbl, m.x, m.y - R - 12); ctx.fillText(lbl, m.x, m.y - R - 12);
        ctx.restore();
      }
    },

    /** V5-O: the struggle cue — a countdown arc, an approach ring closing in, the tap zone and 「补吹一口！」. */
    _bubDrawStrug(ctx, b, r, t) {
      const S = b.strug, k = Math.max(0, S.t / S.max), z = this.cam ? this.cam.z : 1;
      const col = k > 0.5 ? '#ffd76a' : k > 0.25 ? '#ffa94d' : '#ff6b5b';
      const tapR = Math.max(BUB.strugTapR / z, r + 30);
      ctx.save(); ctx.lineCap = 'round';
      // the tap zone (generous on phones)
      ctx.setLineDash([6 / z, 8 / z]); ctx.lineDashOffset = -t * 30; ctx.lineWidth = 2 / z; ctx.strokeStyle = 'rgba(255,240,200,0.35)';
      ctx.beginPath(); ctx.arc(b.x, b.y, tapR, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      // approach ring: closes in on the bubble as time runs out
      const ar = r + 8 + (tapR - r - 8) * k;
      ctx.strokeStyle = col; ctx.globalAlpha = 0.55 + 0.45 * (1 - k); ctx.lineWidth = 3 / z;
      ctx.beginPath(); ctx.arc(b.x, b.y, ar, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      // countdown arc
      ctx.strokeStyle = 'rgba(10,30,50,0.45)'; ctx.lineWidth = 6 / z; ctx.beginPath(); ctx.arc(b.x, b.y, r + 8, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 4.5 / z; ctx.beginPath(); ctx.arc(b.x, b.y, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
      // label
      const pulse = 1 + 0.08 * Math.sin(t * 14);
      ctx.translate(b.x, b.y - r - 22 / z); ctx.scale(pulse / z, pulse / z);
      ctx.font = `900 17px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(7,22,36,0.85)'; ctx.fillStyle = col;
      ctx.strokeText('补吹一口！', 0, 0); ctx.fillText('补吹一口！', 0, 0);
      ctx.font = `700 12px ${_DV_FONT}`; ctx.lineWidth = 4; ctx.fillStyle = '#eaf6ff';
      const how = BUB._tapHint || (BUB._tapHint = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? '点泡泡' : '点泡泡 / 按 B');
      ctx.strokeText(how, 0, 17); ctx.fillText(how, 0, 17);
      ctx.restore();
    },

    /* ---------- HUD button ---------- */
    _bubHudSync(force) {
      const b = this._bubBtn; if (!b || !this.bub) return;
      const sk = BubbleSkill.st(this.gs), on = !!(sk && sk.unlocked), C = this._bubC || (this._bubC = {});
      const ready = on && this.charged && !this.ride && this.cat.y > DIVE_SURFACE_Y && this._bubNearFloor();
      const urgent = this._bubStruggling(); // V5-O
      const key = `${on}|${ready}|${this.bub.charging}|${sk ? sk.lv : 0}|${!!this.bub.spiralReady}|${urgent}`;
      if (!force && C.key === key && !this.bub.charging) return;
      C.key = key;
      b.classList.toggle('hidden', !on);
      b.classList.toggle('ready', ready);
      b.classList.toggle('on', !!this.bub.charging);
      b.classList.toggle('gold', !!this.bub.spiralReady);
      b.classList.toggle('urgent', urgent); // V5-O: 补吹一口 — the button pulses while a fish wriggles
      b.style.setProperty('--k', (this.bub.charging ? this.bub.k : 0).toFixed(3));
      const lv = b.querySelector('.bub-lvb'); if (lv) lv.textContent = 'Lv' + (sk ? sk.lv : 1);
      b.title = urgent ? '鱼在挣扎！点一下补吹一口' : ready ? '按住蓄力，松开吹泡泡' : '靠近海底才能吹泡泡';
    },
  });

  /* ---------- keyboard: hold B ---------- */
  const live = () => typeof Game !== 'undefined' && Game.scene === 'dive' && Game.dive && Game.dive._isLive();
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyB' || !live() || typing()) return;
    e.preventDefault(); if (e.repeat) return;
    Game.dive.bubbleStart();
  });
  window.addEventListener('keyup', e => { if (e.code === 'KeyB' && Game.dive && Game.dive.bub && Game.dive.bub.charging) { e.preventDefault(); Game.dive.bubbleRelease(); } });
  window.addEventListener('blur', () => { const d = typeof Game !== 'undefined' && Game.dive; if (d && d.bub && d.bub.charging) d.bubbleRelease(); });
  // V5-O: tapping on / near a wriggling bubble = 补吹一口 (pointerdown, so it is instant; the touch still starts the joystick)
  window.addEventListener('pointerdown', e => {
    if (!live() || !Game.dive._bubStruggling()) return;
    const c = Game.dive.canvas; if (!c || e.target !== c) return;
    const p = Viewport.toLogical(c, e.clientX, e.clientY);
    Game.dive._bubTapAt(p.x, p.y);
  }, true);
  // …and that tap is not also read as a tap on whatever lies under it (js/dive_pals.js tapAt)
  if (P.tapAt) { const ot = P.tapAt; P.tapAt = function (...a) { if (performance.now() - (this._bubTapT || 0) < 450) return false; return ot.apply(this, a); }; }
}
