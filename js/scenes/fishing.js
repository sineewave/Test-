'use strict';
// AquaWorld — 钓鱼场景 2.0：抛竿 → 等口 → 提竿 → 溜鱼 → 揭晓
/* ============================================
   FISHING SCENE 2.0
   States: idle → charge → cast → wait (approach / nibble) → bite → fight → land → reveal
           (+ reel: reel in empty, lost: snap / shake-off / miss, back to idle)
   Environment drawing lives in fishing_env.js (FishingEnv).
   ============================================ */
const _FISHING_BASKET_CAP = 8;

// Rarity colour tokens (ART_DIRECTION §2)
const FISH_RARITY_TOKENS = { common: '#b7c5cc', uncommon: '#5fd0a0', rare: '#6fb2ff', legendary: '#ffcf5a', variant: '#d78bff' };
const FISH_RARITY_LABEL = { common: '普通', uncommon: '少见', rare: '稀有', legendary: '传说' };
const FISH_FIGHT_STYLE_NAMES = { gentle: '温和', dash: '急冲', steady: '持续', thrash: '甩头' };
const _FISH_UI_FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
// Per-species fight-style overrides (others derive from speed / body shape)
const _FISH_STYLE_OVERRIDE = {
  1: 'gentle', 15: 'gentle', 23: 'gentle', 24: 'gentle', 17: 'gentle',   // 金鱼 草金鱼 海参 海马 血鹦鹉
  9: 'dash', 13: 'dash', 30: 'dash', 16: 'dash', 2: 'dash',             // 斗鱼 孔雀鱼 旗鱼 虎皮鱼 小丑鱼
  10: 'thrash', 19: 'thrash', 7: 'thrash',                              // 海鳗 红龙鱼 锦鲤
  11: 'steady', 21: 'steady', 22: 'steady', 27: 'steady', 26: 'steady', // 鲨鱼 金枪鱼 蝠鲼 鮟鱇 比目鱼
};
// Zone water depth (m) at the farthest cast, for the readouts
const _FISH_ZONE_DEPTH = { river: 4, coastal: 7, mangrove: 5, ocean: 40, tropical: 14, polar: 25, deep: 220 };
const _FISH_RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 };

/** How a species fights: style, pull power, stamina (seconds of good tension to tire), hook window. */
function fishFightProfile(def) {
  const rank = _FISH_RANK[def.rarity] || 0;
  // V3: FISH_INFO names each species' fight kind (leap / dive / puff …); `style` stays the FishFight mechanic.
  const info = typeof FISH_INFO !== 'undefined' ? FISH_INFO[def.id] : null;
  const kindDef = info && typeof FISH_FIGHT_KINDS !== 'undefined' ? FISH_FIGHT_KINDS[info.fight] : null;
  let style = kindDef ? kindDef.base : _FISH_STYLE_OVERRIDE[def.id];
  if (!style) {
    const elong = def.size.w / def.size.h;
    if (elong > 2.6) style = 'thrash';
    else if (def.speed >= 1.5) style = 'dash';
    else if (def.speed <= 0.85 || def.size.w * def.size.h > 7000) style = 'steady';
    else style = 'gentle';
  }
  const window = Math.max(0.45, Math.min(0.9, 0.95 - (def.speed - 0.3) * 0.16 - rank * 0.04));
  return {
    style, rank, typeId: def.id, // V3-F: lets the fight constructor recognise 巨物
    kind: kindDef ? info.fight : style, label: (info && info.fightLabel) || (kindDef && kindDef.label) || FISH_FIGHT_STYLE_NAMES[style],
    power: [0.8, 0.98, 1.06, 1.14][rank],
    stamina: [2.6, 4.6, 9, 12][rank],
    reel: [0.3, 0.23, 0.15, 0.12][rank],
    window,
    nibbles: rank >= 2 ? 2 + (Math.random() < 0.5 ? 1 : 0) : 1 + Math.floor(Math.random() * 3),
  };
}

/* Gear bonuses per inventory item (existing SHOP_ITEMS plus ids future shop items can use). */
const _FISHING_GEAR_ITEMS = {
  // slot items are listed from lowest to highest tier
  carbon_rod:  { slot: 'rod', cast: 0.08, red: 0.02 },
  rare_rod:    { slot: 'rod', cast: 0.18, red: 0.03, reel: 0.08, snap: 0.1 },   // 精英鱼竿 (also +20% rare via rareBoost)
  alloy_rod:   { slot: 'rod', cast: 0.14, red: 0.035, reel: 0.05 },
  master_rod:  { slot: 'rod', cast: 0.2, red: 0.05, reel: 0.08 },
  legend_rod:  { slot: 'rod', cast: 0.25, red: 0.065, reel: 0.12, snap: 0.15 },
  smooth_reel: { slot: 'reel', reel: 0.15 }, pro_reel: { slot: 'reel', reel: 0.28 },
  braided_line:{ slot: 'line', snap: 0.2, red: 0.02 }, titan_line: { slot: 'line', snap: 0.35, red: 0.03 },
  lucky_bait:  { bite: 0.15, perStack: true },                                   // 幸运鱼饵 ×3
  glow_bait:   { bite: 0.2, window: 0.1 }, hook_sharp: { window: 0.15 },
};
/** Derive rod power (cast reach), tension tolerance (red-zone start), reel speed etc. from the inventory. */
function getFishingGear(gs) {
  const inv = (gs && gs.inventory) || {};
  const g = { castReach: 0.8, redStart: 0.86, snapTime: 0.6, reelSpeed: 1, biteSpeed: 1, hookWindow: 1, rareBoost: 1 + (inv.rare_rod || 0) * 0.2, items: [] };
  // Rods / reels / lines are tiers: only the best owned item in each slot applies.
  const best = {};
  for (const [id, b] of Object.entries(_FISHING_GEAR_ITEMS)) if (b.slot && inv[id] > 0) best[b.slot] = id; // listed low → high tier
  for (const [id, b] of Object.entries(_FISHING_GEAR_ITEMS)) {
    if (b.slot && best[b.slot] !== id) continue;
    const n = Math.min(inv[id] || 0, b.perStack ? 3 : 1);
    if (!n) continue;
    g.items.push(id);
    g.castReach += (b.cast || 0) * n; g.redStart += (b.red || 0) * n; g.snapTime += (b.snap || 0) * n;
    g.reelSpeed += (b.reel || 0) * n; g.hookWindow += (b.window || 0) * n;
    if (b.bite) g.biteSpeed *= Math.pow(1 - b.bite, n);
  }
  g.castReach = Math.min(1, g.castReach); g.redStart = Math.min(0.94, g.redStart);
  return g;
}

/* ============================================
   FIGHT MODEL (pure: no drawing, testable)
   T tension 0..1+, S fish stamina 1→0, D distance 1 (hook depth) → 0 (surface, landed)
   ============================================ */
const FISH_TENSION = { slack: 0.12, green0: 0.36, green1: 0.76 };
class FishFight {
  constructor(profile, gear, grade, fish) {
    // V3-F: 巨物 (js/boss.js) — legendary giants / trophy-size big game get a multi-phase boss model with this same interface
    if (typeof BossFight !== 'undefined' && !(profile && profile.noBoss)) { const bf = BossFight.maybe(profile, gear, grade, fish); if (bf) return bf; }
    this.p = profile; this.g = gear;
    this.T = grade === 'perfect' ? 0.5 : 0.42; this.S = grade === 'perfect' ? 0.85 : 1; this.D = grade === 'perfect' ? 0.88 : 1;
    this.t = 0; this.P = 0.3; this.warn = 0; this.phase = 'rest'; this.phaseT = 0; this.redTime = 0; this.slackTime = 0;
    this.burst = 0; this._seq = 0; this.result = null;
    this.redStart = gear.redStart; this.snapTime = gear.snapTime;
    this._nextPhase('rest');
  }
  // deterministic-ish rhythm: rests vary a little but always telegraph
  _rest() { this._seq++; const j = ((this._seq * 7919) % 100) / 100; return this.p.style === 'steady' ? 1.6 + j * 0.8 : 1.2 + j * 1.1 - this.p.rank * 0.1; }
  _nextPhase(ph) {
    this.phase = ph; this.phaseT = 0;
    const st = this.p.style;
    this.phaseDur = ph === 'rest' ? this._rest() : ph === 'warn' ? (st === 'steady' ? 0.7 : 0.6 - this.p.rank * 0.03) : (st === 'steady' ? 2.0 + this.p.rank * 0.3 : 0.75 + this.p.rank * 0.1);
  }
  /** Raw pull 0..~1.1 by style, before power and fatigue. */
  _pull(dt) {
    const st = this.p.style, t = this.t;
    if (st === 'gentle') { this.warn = 0; return 0.34 + 0.12 * Math.sin(t * 1.4) + 0.06 * Math.sin(t * 3.3); }
    if (st === 'thrash') {
      // side-to-side head shakes: rhythmic, the pull peaks with each swing
      // starts in a trough so the first swing comes after a beat (never an unannounced yank)
      const ph = Math.max(0, t - 0.5) * Math.PI * 2 / 1.5 - Math.PI / 2;
      const s = this.swing = Math.sin(ph), q = (1 + s) / 2;
      this.warn = s > 0.6 ? 0 : Math.max(0, Math.sin(ph + 1.0)) * 0.5;
      return 0.28 + 1.0 * Math.pow(q, 1.5);
    }
    this.phaseT += dt;
    if (this.phaseT >= this.phaseDur) this._nextPhase(this.phase === 'rest' ? 'warn' : this.phase === 'warn' ? 'pull' : 'rest');
    const u = this.phaseT / this.phaseDur;
    if (st === 'dash') {
      this.warn = this.phase === 'warn' ? 0.4 + 0.6 * u : 0;
      if (this.phase === 'pull') return 1.2 * (u < 0.12 ? u / 0.12 : 1);
      return 0.3 + 0.06 * Math.sin(t * 2.3) + (this.phase === 'warn' ? 0.05 : 0);
    }
    // steady: heavy long pulls, nose-down telegraph
    this.warn = this.phase === 'warn' ? 0.4 + 0.6 * u : 0;
    if (this.phase === 'pull') return 0.95 + 0.04 * Math.sin(t * 2);
    return this.phase === 'warn' ? 0.5 + 0.12 * u : 0.46 + 0.05 * Math.sin(t * 1.1);
  }
  /** Advance; returns null or 'snap' | 'shake' | 'land'. */
  update(dt, holding) {
    if (this.result) return this.result;
    this.t += dt;
    const fatigue = 0.68 + 0.32 * this.S;
    const P = this.P = this._pull(dt) * this.p.power * fatigue;
    const target = holding ? 0.27 + 0.72 * P : Math.max(0, 0.62 * P - 0.13);
    const k = holding ? 3.2 : 3.6;
    this.T += (target - this.T) * (1 - Math.exp(-k * dt));
    const T = this.T, green = T >= FISH_TENSION.green0 && T <= FISH_TENSION.green1;
    this.inGreen = green;
    // fish tires while you keep it in the comfort zone
    this.S = Math.max(0, this.S - dt / this.p.stamina * (green ? 1 : T > FISH_TENSION.green1 ? 0.6 : 0.12));
    // distance: reeling brings it in (faster when tired, slower against a strong pull); giving line lets it run
    if (holding) this.D -= dt * this.p.reel * this.g.reelSpeed * (0.3 + 0.7 * (1 - this.S)) * Math.max(0.15, 1 - 0.6 * Math.min(P, 1)) * (T > FISH_TENSION.slack ? 1 : 0.4);
    else this.D += dt * P * 0.09;
    this.D = Math.min(1.25, this.D);
    if (T >= this.redStart) { this.redTime += dt * Math.min(3, 1 + 2 * (T - this.redStart) / (1 - this.redStart)); if (this.redTime >= this.snapTime) return (this.result = 'snap'); }
    else this.redTime = Math.max(0, this.redTime - dt);
    if (this.t > 1 && T < FISH_TENSION.slack) { this.slackTime += dt; if (this.slackTime >= 1.8) return (this.result = 'shake'); }
    else this.slackTime = Math.max(0, this.slackTime - dt * 2);
    if (this.D <= 0) { this.D = 0; return (this.result = 'land'); }
    return null;
  }
}

/* ============================================
   SCENE
   ============================================ */
class FishingScene {
  constructor(canvas, gs) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.gs = gs; this.t = 0; this._active = false;
    this.env = new FishingEnv();
    this.state = 'idle'; this.stateT = 0;
    this.ambient = []; this.lastSpawn = -10;
    this.particles = []; this.ripples = []; this.floaters = [];
    this.bobber = null; this.biter = null; this.fight = null; this.hooked = null; this.reveal = null; this.lineSnap = null;
    this.pointerDown = false; this.spaceDown = false; this.power = 0; this.chargeT = 0;
    this.cam = { shake: 0, amp: 0, zoom: 0, fx: 0, fy: 0 };
    this.rodBend = 0; this.rodSwing = 0; this._clickT = 0; this._warnPlayed = false;
    this.stats = { casts: 0, catches: 0, fights: [] }; // session telemetry (playtests)
    this._hintEl = document.getElementById('fishing-hint');
    this._bindInput();
    this._onResize = () => this._clampToBounds();
    canvas.addEventListener('viewportresize', this._onResize);
  }

  get W() { return viewSize(this.canvas).W; }
  get H() { return viewSize(this.canvas).H; }

  // Leaving the scene (Game.switchScene sets active=false) cancels whatever is in progress.
  get active() { return this._active; }
  set active(v) {
    v = !!v;
    if (!v && this._active) this._cancelAll();
    this._active = v;
    if (!v) { this.pointerDown = false; this.spaceDown = false; }
  }

  _isLive() { return this._active && !this._destroyed && typeof Game !== 'undefined' && Game.scene === 'fishing' && Game.fishing === this; }

  destroy() {
    for (const [tgt, type, fn, opt] of this._listeners || []) tgt.removeEventListener(type, fn, opt);
    this._listeners = [];
    this.canvas.removeEventListener('viewportresize', this._onResize);
    this._cancelAll();
    this._active = false; this._destroyed = true;
  }

  get zone() { return FISHING_ZONES.find(z => z.id === (this.gs.currentZone || 'river')) || FISHING_ZONES[0]; }

  /* ---------- geometry ---------- */
  _geo() {
    const W = this.W, H = this.H, L = FishingEnv.layout(W, H);
    const boat = !!(FISH_ZONE_ENV[this.zone.id] || {}).boat;
    const tab = W >= 741 && W <= 1100 && H > W; // V5-Q: portrait tablets — a roomier dock so 团子 is not tiny on an iPad
    const dockW0 = Math.round(Math.max(74, Math.min(170, W * (tab ? 0.175 : 0.14))));
    const dockW = dockW0 + (W < 560 ? 26 : 0); // V5-V: phones get a longer dock so 团子's tail + lantern clear the left edge
    const deckY = L.waterY - (boat ? 14 : 9);
    const butt = { x: dockW * 0.66, y: deckY - 12 };
    const rodLen = Math.max(105, Math.min(250, Math.min(W * 0.24, L.waterY * 0.95)));
    const vs = Math.max(0.85, Math.min(1.9, Math.min(W, H * 1.6) / 600)); // fish view scale
    const castMin = butt.x + rodLen * 0.62 + 40, castMax = W - Math.max(36, W * 0.05);
    return { ...L, boat, dockW, dockW0, deckY, butt, rodLen, vs, castMin, castMax, catSpot: { x: butt.x - Math.max(16, dockW0 * 0.16), y: deckY } };
  }
  _rodTip(G, bend = 0, swing = 0) {
    const a = (G.rodA ?? -0.92) + swing - bend * 0.35; // V3-G: ice mode holds a short rod low over the hole
    return { x: G.butt.x + Math.cos(a) * G.rodLen, y: G.butt.y + Math.sin(a) * G.rodLen, a };
  }
  _distFrac(x, G) { return Math.max(0, Math.min(1, (x - G.castMin) / (G.castMax - G.castMin))); }
  _hookY(df, G) { return G.waterY + (0.24 + 0.56 * df) * (G.floorY - G.waterY); }
  _depthM(df) { return (_FISH_ZONE_DEPTH[this.zone.id] || 5) * (0.25 + 0.75 * df); }

  _clampToBounds() {
    const G = this._geo();
    for (const f of this.ambient) { f.baseY = Math.max(G.waterY + 30, Math.min(G.floorY - 20, f.baseY)); }
    if (this.bobber) this.bobber.x = Math.min(this.bobber.x, G.castMax);
  }

  /* ---------- stamina / basket ---------- */
  _basketSpaceLeft() { return _FISHING_BASKET_CAP - this.gs.basket.length; }
  _canCast() {
    if ((this.gs.stamina ?? 100) <= 0) { Game.notify('体力耗尽！吃根能量棒，或者回家睡一觉吧 😴', 'warning'); return false; }
    if (this._basketSpaceLeft() <= 0) { Game.notify('鱼篮已满，先去整理鱼篮', 'warning'); return false; }
    return true;
  }
  _spendStamina(base) {
    const drain = TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain;
    const cost = Math.max(1, Math.round(base * drain));
    this.gs.stamina = Math.max(0, (this.gs.stamina ?? 100) - cost);
    this._staminaFlash = { v: cost, t: 0 };
    UIManager._updateStaminaBar(this.gs);
    return drain;
  }

  /* ---------- input ---------- */
  _bindInput() {
    const c = this.canvas;
    const pt = e => { const p = eventPoint(e); return Viewport.toLogical(c, p.clientX, p.clientY); };
    const onMouseDown = e => { if (e.button !== 0 || !this._isLive()) return; this.pointerDown = true; const p = pt(e); this._press(p.x, p.y); };
    const onMouseUp = () => { if (!this.pointerDown) return; this.pointerDown = false; if (this._isLive()) this._release(); };
    const onTouchStart = e => { if (!this._isLive()) return; e.preventDefault(); this.pointerDown = true; const p = pt(e); this._press(p.x, p.y); };
    const onTouchEnd = e => { if (!this.pointerDown) return; if (this._isLive()) e.preventDefault(); this.pointerDown = false; if (this._isLive()) this._release(); };
    // An interrupted touch (system gesture, alert…) releases without casting.
    const onTouchCancel = () => { this.pointerDown = false; if (this.state === 'charge') this._setState('idle'); };
    const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
    const panelOpen = () => typeof UIManager !== 'undefined' && !!UIManager.active;
    const onKeyDown = e => {
      if (!this._isLive() || typing() || panelOpen()) return;
      if (this.state === 'bossshow') { if (!e.repeat && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); BossFight.press(this, null, null); } else if (e.key === ' ') e.preventDefault(); return; } // V3-F
      if (this.state === 'reveal') {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._resolveReveal(true); }
        else if (e.key === 'Escape') { e.preventDefault(); this._resolveReveal(false); }
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (e.repeat || this.spaceDown) return;
        this.spaceDown = true; this._press(null, null);
      }
    };
    const onKeyUp = e => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (this._isLive()) e.preventDefault();
      if (!this.spaceDown) return;
      this.spaceDown = false; if (this._isLive()) this._release();
    };
    const onBlur = () => { this.pointerDown = false; this.spaceDown = false; if (this.state === 'charge') this._setState('idle'); };
    const np = { passive: false };
    this._listeners = [
      [c, 'mousedown', onMouseDown, undefined], [window, 'mouseup', onMouseUp, undefined],
      [c, 'touchstart', onTouchStart, np], [c, 'touchend', onTouchEnd, np], [c, 'touchcancel', onTouchCancel, undefined],
      [window, 'keydown', onKeyDown, undefined], [window, 'keyup', onKeyUp, undefined], [window, 'blur', onBlur, undefined],
    ];
    for (const [tgt, type, fn, opt] of this._listeners) tgt.addEventListener(type, fn, opt);
  }
  get holding() { return this.pointerDown || this.spaceDown; }

  _press(x, y) {
    switch (this.state) {
      case 'idle':
        if (!this._canCast()) return;
        if (typeof IceFish !== 'undefined' && IceFish.onPress(this)) return; // V3-G: first press on the ice drills the hole
        this._setState('charge'); this.chargeT = 0; this.power = 0; AudioManager.sfxButton?.();
        break;
      case 'wait':
        if (this.biter && this.biter._st === 'nibble') this._tooEarly();
        else if (this.bobber && this.bobber.landed && this.stateT > 0.25) this._reelInEmpty();
        break;
      case 'bite': this._hook(); break;
      case 'bossshow': BossFight.press(this, x, y); break; // V3-F
      case 'reveal':
        if (x == null) break;
        for (const b of (this.reveal && this.reveal.buttons) || []) {
          if (b.enabled !== false && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { this._resolveReveal(b.keep); break; }
        }
        break;
    }
  }
  _release() { if (this.state === 'charge') this._cast(); }

  _setState(s) {
    this.state = s; this.stateT = 0;
    // V3-I: while the catch card is up, toasts drop below it and the 小憩 / 回家 dock steps aside (style.css)
    try { document.body.classList.toggle('fish-reveal', s === 'reveal'); } catch (e) { /* no DOM in tools */ }
  }

  /* ---------- species picking (existing rarity / catchRate / weather logic) ---------- */
  _pickSpecies(df) {
    const zone = this.zone;
    let eligible = zone.fishPool.length
      ? zone.fishPool.map(id => FISH_TYPES[id]).filter(f => f && f.catchable)
      : Object.values(FISH_TYPES).filter(f => f.catchable);
    // V3: season / time-of-day / weather gates (js/core/fishinfo.js). Never leaves the pool empty.
    if (typeof fishAvailable === 'function') {
      const ctx = fishSpawnContext(zone.id), ok = eligible.filter(f => fishAvailable(f.id, ctx));
      if (ok.length) eligible = ok;
    }
    const gear = getFishingGear(this.gs);
    const wt = WEATHER_TYPES[getCurrentWeather()] || WEATHER_TYPES.sunny;
    // deeper (farther) casts favour rarer fish
    const depthBias = r => Math.pow(0.55 + 0.9 * df, r);
    const ev = typeof GameEvents !== 'undefined' ? GameEvents : null; // V3-G: fish runs, festivals, night / rain / ice bonuses
    const w = f => {
      const r = _FISH_RANK[f.rarity] || 0;
      return f.catchRate * (r >= 2 ? gear.rareBoost * wt.rareMult : wt.commonMult) * depthBias(r) * (ev ? ev.biteBonus(zone.id, f.id) : 1);
    };
    const total = eligible.reduce((s, f) => s + w(f), 0);
    let r = Math.random() * total, def = eligible[0];
    for (const f of eligible) { r -= w(f); if (r <= 0) { def = f; break; } }
    // rare fish only show up some of the time, more often on deep casts
    if ((def.rarity === 'rare' || def.rarity === 'legendary') && !(ev && ev.biteBonus(zone.id, def.id) >= 2) && Math.random() > 0.3 + 0.35 * df) { // V3-G: a boosted species is not re-rolled away
      // V3-I: a pool with no commons (深海) falls back to its uncommons — before, every rare bite there stuck
      // (~55 % rares, 2.2× the coins per stamina of the zone before it)
      let commons = eligible.filter(f => f.rarity === 'common');
      if (!commons.length) commons = eligible.filter(f => f.rarity === 'uncommon');
      if (commons.length) def = commons[Math.floor(Math.random() * commons.length)];
    }
    return def;
  }
  _makeFish(def, df) {
    const f = new Fish(def.id, 'wild');
    f.age = 0;
    f.birthScale = Math.random() < 0.03 * (1 + df) ? 0.8 + Math.random() * 0.2 : Math.min(0.78, 0.35 + Math.random() * 0.3 + 0.12 * df);
    return f;
  }
  _spawnAmbient() {
    const G = this._geo();
    const f = this._makeFish(this._pickSpecies(Math.random()), Math.random());
    const fromRight = Math.random() > 0.5;
    f.x = fromRight ? G.W + 80 : -80;
    f.baseY = G.waterY + 40 + Math.random() * (G.floorY - G.waterY - 70); f.y = f.baseY;
    f.vx = (fromRight ? -1 : 1) * (18 + f.def.speed * 16) * G.vs;
    f.facing = f.targetFacing = fromRight ? -1 : 1; f.flipT = 1;
    this.ambient.push(f);
  }

  /* ---------- cast ---------- */
  _cast() {
    if (!this._canCast()) { this._setState('idle'); return; }
    const G = this._geo(), gear = getFishingGear(this.gs);
    const reach = this.power * gear.castReach;
    const tx = G.castMin + (G.castMax - G.castMin) * reach;
    const drain = this._spendStamina(2);
    this.stats.casts++;
    if ((this.gs.stamina ?? 100) <= 20 && (this.gs.stamina ?? 100) > 0) {
      Game.notify(`体力不足了，快回去休息 🥱 (当前时段 ${drain > 1 ? '消耗×' + drain.toFixed(1) : ''})`, 'info');
    }
    const df = this._distFrac(tx, G);
    this.bobber = { x: 0, y: 0, tx, df, hookY: this._hookY(df, G), sinkY: 0, landed: false, flyT: 0, flyDur: 0.5 + 0.45 * reach, dip: 0, dipV: 0, from: null, arc: 0 };
    this.rodSwing = 0; this._setState('cast');
    AudioManager.sfxCastWhoosh?.(reach);
  }

  _landBobber() {
    const b = this.bobber, G = this._geo();
    b.landed = true; b.x = b.tx; b.y = this.env.waveY(b.x, this.t); b.sinkY = b.y;
    this._splash(b.x, b.y, 10, 1); this._ripple(b.x, b.y, 26); this._ripple(b.x, b.y, 14, 0.25);
    AudioManager.sfxPlop?.();
    this._setState('wait');
    const quiet = Math.random() < 0.14;
    const gear = getFishingGear(this.gs);
    const base = typeof V7Fish !== 'undefined' ? V7Fish.baseWait() : quiet ? 9 + Math.random() * 6 : 0.8 + Math.random() * 2.6; // V7-B: snappier bites
    this._noticeAt = this.t + base * gear.biteSpeed / Math.sqrt(this.zone.spawnFactor) * (typeof GameEvents !== 'undefined' ? GameEvents.biteSpeed(this.zone.id) : 1); // V3-G
    this._waitStart = this.t;
    void G;
  }

  _reelInEmpty() {
    if (this.biter) this._scare(this.biter);
    this._setState('reel'); this._reelFrom = { x: this.bobber.x, y: this.bobber.y };
    AudioManager.sfxReelClick?.(0.2);
  }

  /* ---------- bite sequence ---------- */
  _notice() {
    const G = this._geo(), b = this.bobber;
    const def = (this.debugSpecies && FISH_TYPES[this.debugSpecies]) || (typeof BossFight !== 'undefined' && BossFight.retryDef(this)) || this._pickSpecies(b.df), f = this._makeFish(def, b.df); // V3-F: a lost 巨物 lingers
    if (typeof BossFight !== 'undefined') BossFight.onNotice(this, f); // V3-F
    const prof = fishFightProfile(def);
    // come in from the nearer side, starting deep in the murk
    const fromRight = (G.W - b.x) < (b.x - G.dockW) || Math.random() < 0.35;
    f.x = fromRight ? G.W + 70 : Math.max(-70, G.dockW - 90);
    f.y = f.baseY = Math.min(G.floorY - 20, b.hookY + (Math.random() - 0.3) * 60);
    f.facing = f.targetFacing = fromRight ? -1 : 1; f.flipT = 1;
    f._st = 'approach'; f._prof = prof; f._nib = prof.nibbles; f._nibT = 0; f._spd = Math.max(110, Math.abs(f.x - b.x) / 2.2) * (0.8 + 0.2 * G.vs);
    this.biter = f;
  }
  _mouth(f, G) { const hl = f.def.size.w * 0.5 * (f.birthScale || 0.6) * G.vs * 0.92; return { x: f.x + f.facing * hl, y: f.y, hl }; }

  _updateBiter(dt, G) {
    const f = this.biter, b = this.bobber; if (!f) return;
    if (f._st === 'flee') {
      f.x += f.vx * dt; f.y += (f.baseY - f.y) * dt;
      if (f.x < -200 || f.x > G.W + 200) this.biter = null;
      return;
    }
    if (!b) return;
    const hookX = b.x, hookY = b.hookY;
    const hl = this._mouth(f, G).hl;
    const side = f.x < hookX ? -1 : 1; // which side of the hook the body sits on
    const want = side === -1 ? 1 : -1;
    if (f.targetFacing !== want && Math.abs(f.x - hookX) > hl * 0.6) { f.targetFacing = want; f.flipT = 0; }
    let tx = hookX + side * hl, ty = hookY + 2;
    if (f._st === 'approach') {
      const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
      const sp = f._spd * dt * Math.min(1, 0.35 + d / 120);
      if (d > 3) { f.x += dx / d * Math.min(sp, d); f.y += dy / d * Math.min(sp, d); }
      if (d < 8) { f._st = 'nibble'; f._nibT = 0; f._nibPeriod = 0.5 + Math.random() * 0.35; }
    } else if (f._st === 'nibble') {
      f._nibT += dt;
      const u = f._nibT / f._nibPeriod;
      const back = u < 0.6 ? Math.sin(u / 0.6 * Math.PI * 0.5) * 12 : (1 - (u - 0.6) / 0.4) * 12;
      f.x += ((tx + side * back) - f.x) * Math.min(1, dt * 14); f.y += (ty - f.y) * Math.min(1, dt * 6);
      if (u >= 1) {
        f._nibT = 0; f._nibPeriod = 0.45 + Math.random() * 0.45;
        if (f._nib > 0) { f._nib--; this._nibble(); }
        else this._bite();
      }
    } else if (f._st === 'bite') {
      // pulls down and away with the bait
      f.x += ((hookX + side * hl * 0.7) - f.x) * Math.min(1, dt * 8);
      f.y += ((hookY + 22) - f.y) * Math.min(1, dt * 5);
    }
  }
  _nibble() {
    const b = this.bobber; b.dipV += 55 + Math.random() * 30;
    this._ripple(b.x, b.y, 12, 0, 0.55);
    AudioManager.sfxNibble?.();
  }
  _bite() {
    const f = this.biter, b = this.bobber; f._st = 'bite';
    b.dip = 4; b.dipV = 220; b.plunge = 1;
    this._splash(b.x, b.y, 14, 1.2); this._ripple(b.x, b.y, 34, 0, 1); this._ripple(b.x, b.y, 20, 0.12, 1);
    this._shake(5, 0.28); this._zoom(0.035, b.x, b.y);
    this._floater('!', b.x, b.y - 38, '#ffb86b', 40, 0.9, 'bang');
    AudioManager.sfxBiteAlarm?.();
    const gear = getFishingGear(this.gs);
    this._window = f._prof.window * gear.hookWindow;
    this._setState('bite');
  }
  _scare(f) {
    f._st = 'flee'; const dir = f.x < (this.bobber ? this.bobber.x : this.W / 2) ? -1 : 1;
    f.vx = dir * (260 + f.def.speed * 80); f.baseY = f.y + 30;
    if (f.targetFacing !== dir) { f.targetFacing = dir; f.flipT = 0; }
  }
  _tooEarly() {
    const b = this.bobber;
    this._floater('太早！鱼被吓跑了', b.x, b.y - 30, '#ff8a6b', 16, 1.2);
    this._scare(this.biter); AudioManager.sfxSpook?.();
    this._ripple(b.x, b.y, 18);
    this._noticeAt = this.t + 3 + Math.random() * 3;
    this.stats.early = (this.stats.early || 0) + 1;
  }
  _missed() {
    const b = this.bobber;
    this._floater('太晚…鱼吐钩跑了', b.x, b.y - 30, '#ff8a6b', 16, 1.2);
    b.plunge = 0;
    this._scare(this.biter); AudioManager.sfxSpook?.();
    this._setState('wait'); this._noticeAt = this.t + 2.5 + Math.random() * 3; this._waitStart = this.t;
    this.stats.late = (this.stats.late || 0) + 1;
  }
  _hook() {
    const u = this.stateT / this._window;
    const grade = u <= 0.3 ? 'perfect' : 'good';
    const f = this.biter, b = this.bobber, G = this._geo();
    this._floater(grade === 'perfect' ? '完美！' : '不错', b.x, b.y - 34, grade === 'perfect' ? '#ffcf5a' : '#a8e0e3', grade === 'perfect' ? 24 : 19, 1.1, 'pop');
    this.hooked = f; this.biter = null; f._st = 'hooked';
    // V3: real-world size ranges per species (FISH_INFO cm / kg); bigger birthScale → bigger fish
    const meas = typeof fishInfoMeasure === 'function' ? fishInfoMeasure(f.type, (f.birthScale - 0.35) / 0.65) : null;
    if (meas) { f.lengthCm = meas.cm; f.weightKg = meas.kg; }
    else {
      f.lengthCm = Math.round(f.def.size.w * 0.28 * (0.55 + f.birthScale) * (0.94 + Math.random() * 0.12) * 10) / 10;
      f.weightKg = Math.round(3.6e-5 * Math.pow(f.lengthCm, 3) * (f.def.size.h / f.def.size.w) * (0.9 + Math.random() * 0.2) * 100) / 100;
    }
    this.fight = new FishFight(f._prof, getFishingGear(this.gs), grade, f); // V3-F: pass the fish (trophy size → 巨物)
    this.fight.grade = grade; this.fight.hookDepth = b.hookY; this.fight.anchorX = b.x;
    if (this.fight.boss) BossFight.onHook(this, f, G); // V3-F
    this._fightGrade = grade;
    this._splash(b.x, b.y, 10, 1); this._shake(3, 0.15);
    AudioManager.sfxHookSet?.(grade === 'perfect');
    this._setState('fight');
    void G;
  }

  /* ---------- fight ---------- */
  _updateFight(dt, G) {
    const fight = this.fight, f = this.hooked, b = this.bobber;
    const res = fight.update(dt, this.holding);
    // where the fish wants to be: far = hook depth near the cast point, near = under the rod tip
    const tip = this._rodTip(G, this.rodBend);
    const landX = Math.max(G.dockW + 50, tip.x + 20);
    const Dv = Math.max(0, fight.D);
    const st = fight.p.style, t = fight.t;
    let tx = landX + (fight.anchorX - landX) * Math.min(1, Dv) + (Dv > 1 ? (Dv - 1) * 120 : 0);
    let ty = G.waterY + 18 + Math.min(1.2, Dv) * (fight.hookDepth - G.waterY - 18);
    let rot = 0;
    if (st === 'thrash') { const s = fight.swing || 0; tx += s * 26; rot = s * 0.42; }
    else if (st === 'dash') { if (fight.phase === 'pull') { tx += 46; rot = -0.12; } else if (fight.phase === 'warn') tx -= 10 * fight.warn; }
    else if (st === 'steady') { rot = fight.phase === 'pull' ? 0.38 : fight.phase === 'warn' ? 0.25 * fight.warn : 0.05; if (fight.phase === 'pull') ty += fight.p.kind === 'dive' ? 30 : 14; }
    else { tx += Math.sin(t * 1.3) * 14; rot = Math.sin(t * 1.3) * 0.12; }
    // V3 'leap' (鬼头刀、旗鱼、剑鱼…): each run ends in a jump clear of the water
    if (fight.p.kind === 'leap' && fight.phase === 'pull') {
      const u = fight.phaseT / (fight.phaseDur || 1), arc = Math.sin(Math.PI * Math.min(1, u * 1.25));
      ty = G.waterY + 10 - arc * Math.min(90, G.waterY * 0.5) * G.vs; rot = -0.6 + 1.2 * Math.min(1, u * 1.25);
      if (u < 0.08 && !fight._leapSplash) { fight._leapSplash = true; this._splash(f.x, G.waterY, 12, 1.2); }
    } else if (fight._leapSplash && fight.phase !== 'pull') { fight._leapSplash = false; this._splash(f.x, G.waterY, 14, 1.3); }
    if (fight.boss) [tx, ty, rot] = BossFight.frame(this, f, G, dt, tx, ty, rot); // V3-F
    tx = Math.min(G.castMax + 20, tx); ty = Math.min(G.floorY - 16, ty);
    const k = fight.boss ? fight.followK || 4 : st === 'dash' && fight.phase === 'pull' ? 7 : 4; // V3-F
    f.x += (tx - f.x) * Math.min(1, dt * k); f.y += (ty - f.y) * Math.min(1, dt * k);
    if (f.targetFacing !== 1 && st !== 'thrash') { f.targetFacing = 1; f.flipT = 0; }
    f._rot = (f._rot || 0) + (rot - (f._rot || 0)) * Math.min(1, dt * 8);
    // bobber dragged along the surface where the line enters the water
    const m = this._mouth(f, G);
    const ex = m.x - (m.y - G.waterY) * 0.25;
    b.x += (ex - b.x) * Math.min(1, dt * 6);
    if (fight.P > 0.75 && Math.random() < dt * 6) this._splash(b.x, this.env.waveY(b.x, this.t), 2, 0.6);
    // juice
    this.rodBend += (Math.min(1.15, fight.T) - this.rodBend) * Math.min(1, dt * 10);
    if (fight.warn > 0.3 && !this._warnPlayed) { this._warnPlayed = true; AudioManager.sfxWarn?.(); }
    if (fight.warn === 0 && fight.phase !== 'warn') this._warnPlayed = false;
    if (this.holding) {
      this._clickT -= dt;
      if (this._clickT <= 0) { this._clickT = 1 / (7 + 9 * fight.T); AudioManager.sfxReelClick?.(fight.T); }
    }
    if (res) this._endFight(res);
  }

  _endFight(res) {
    const f = this.hooked, fight = this.fight, G = this._geo();
    this.stats.fights.push({ type: f.type, rarity: f.def.rarity, style: fight.p.style, dur: fight.t, res, grade: fight.grade });
    if (res === 'land') {
      this._spendStamina(3 + 5 * Math.min(1, (f.birthScale - 0.35) / 0.55));
      this.fight = null;
      this._setState('land');
      const m = this._mouth(f, G);
      this._leap = { x0: f.x, y0: G.waterY + 4, x1: Math.max(G.dockW + 40, this._rodTip(G).x - 10), y1: G.waterY - 30, peak: Math.min(G.waterY * 0.75, 120) };
      this._splash(m.x, G.waterY, 18, 1.5); this._ripple(f.x, G.waterY, 40, 0, 1);
      this._shake(4, 0.25); this._zoom(0.05, f.x, G.waterY);
      AudioManager.sfxSplash?.();
      this.bobber = null;
      this.revealInfo = this._commitCatch(f); // all bookkeeping happens exactly once, here
      this.stats.catches++;
      if (fight.boss) BossFight.onLanded(this, fight, f); // V3-F
    } else {
      const snap = res === 'snap';
      this._spendStamina(4);
      const b = this.bobber, tip = this._rodTip(G, this.rodBend);
      if (snap) {
        this.lineSnap = { x: tip.x, y: tip.y, bx: b.x, by: b.y, t: 0 };
        this._floater('啪！线断了', b.x, G.waterY - 40, '#ff8a6b', 24, 1.6, 'pop');
        this._shake(7, 0.35); AudioManager.sfxSnap?.();
      } else {
        this._floater('鱼脱钩了…', b.x, G.waterY - 36, '#a8e0e3', 19, 1.4);
        AudioManager.sfxSpook?.();
      }
      if (fight.boss) BossFight.onLost(this, fight, res, f); // V3-F
      f._st = 'flee'; f.vx = 320; f.baseY = f.y + 40; f._rot = 0;
      this.biter = f; this.hooked = null; this.fight = null; this.bobber = snap ? null : this.bobber;
      this._setState('lost');
    }
    this.rodBend = res === 'snap' ? 0 : this.rodBend;
  }

  /* ---------- catch bookkeeping (preserves the old _onCatch side-effects) ---------- */
  _commitCatch(fish) {
    const gs = this.gs, def = fish.def;
    const isNew = !gs.collection[fish.type];
    const pearlReward = gs.addCollection(fish.type, fish.colorVariant || 'normal');
    if (pearlReward > 0) { gs.pearls = (gs.pearls || 0) + pearlReward; Game.notify(`✨ 图鉴完成！+${pearlReward}🐚`, 'achievement'); }
    gs.stats.caught++;
    const unlocked = gs.checkAchievements();
    Game._earnScore(def.rarity);
    Game._checkBountyProgress(fish);
    unlocked.forEach((a, i) => setTimeout(() => Game.notify(`🏆 成就：${a}`, 'achievement'), 900 + i * 400));
    UIManager.updateHUD();
    const isSpecial = fish.colorVariant && fish.colorVariant !== 'normal' && fish.colorVariant !== 'stripe' && fish.colorVariant !== 'spot';
    const labels = { albino: '白化个体', melanistic: '黑化个体', gradient: '渐变花纹', sparkle: '闪光花纹', iridescent: '虹彩花纹', skeleton: '透骨花纹', stripe: '条纹', spot: '斑点' };
    const vl = fish.colorVariant && fish.colorVariant !== 'normal' ? (labels[fish.colorVariant] || '特殊花纹') : null;
    return { isNew, isSpecial: !!isSpecial, variantLabel: vl, grade: this._fightGrade }; // V6-T: no stackable flag
  }

  _resolveReveal(keep) {
    if (this.state !== 'reveal' && this.state !== 'land') return;
    const f = this.hooked, gs = this.gs; if (!f) { this._setState('idle'); return; }
    // V6-T: basket full + a plain common fish → the keep button sells it on the spot (the old stack fish never filled
    // the basket; now 鲤鱼 / 鳕鱼 are real fish, so a quick sale keeps dock fishing flowing)
    const quick = keep && gs.basket.length >= _FISHING_BASKET_CAP && typeof Keep !== 'undefined' && Keep.quickSellable(f);
    if (quick) { const p = Keep.sellLoose(gs, f); Game.notify(`鱼篮满了：${f.def.name} 直接卖掉 +${p}🪙`, 'success'); AudioManager.sfxSell?.(); }
    else if (keep && gs.basket.length >= _FISHING_BASKET_CAP) { Game.notify('鱼篮已满！只能放生', 'warning'); keep = false; }
    if (keep && !quick) {
      f.scene = 'basket'; f.age = 0; f.captured = false; f._rot = 0;
      delete f._st; delete f._prof;
      gs.basket.push(f);
      Game.notify(`${f.def.name} 放进了鱼篮`, 'success');
      AudioManager.sfxCoin?.();
    } else if (!quick) { // V6-T
      gs.stats.released = (gs.stats.released || 0) + 1;
      Game.notify(`放生了 ${f.def.name}，它开心地游走了`, 'info');
      // swims away under the dock: a little goodbye
      if (this._active) { const G = this._geo(); f.x = G.dockW + 30; f.y = G.waterY + 40; f.vx = 140; f._st = 'flee'; f.baseY = f.y + 60; f.targetFacing = 1; f.facing = 1; f._rot = 0; this.biter = f; }
    }
    this.hooked = null; this.reveal = null; this.revealInfo = null; this.bobber = null;
    UIManager.updateHUD();
    Game._requestAutosave?.();
    this._setState('idle');
  }

  _cancelAll() {
    // Leaving mid-anything: no extra stamina cost; a landed fish is kept automatically.
    if (this.state === 'bossshow' || this._bossShowPending) { this._bossShowPending = null; BossFight.closeShow(this, true); } // V3-F
    if (this.state === 'land' || this.state === 'reveal') { this._resolveReveal(true); }
    if (this.fight) this.stats.fights.push({ type: this.hooked?.type, rarity: this.hooked?.def.rarity, dur: this.fight.t, res: 'cancel' });
    this.bobber = null; this.biter = null; this.hooked = null; this.fight = null; this.reveal = null; this.lineSnap = null;
    this.rodBend = 0; this.rodSwing = 0; this.power = 0;
    this.pointerDown = false; this.spaceDown = false;
    this.cam.shake = 0; this.cam.zoom = 0;
    this.state = 'idle'; this.stateT = 0;
  }

  /* ---------- juice helpers ---------- */
  _shake(amp, dur) { this.cam.amp = Math.max(this.cam.amp * (this.cam.shake > 0 ? 1 : 0), amp); this.cam.shake = Math.max(this.cam.shake, dur); this.cam.shakeDur = Math.max(this.cam.shake, dur); }
  _zoom(z, fx, fy) { this.cam.zoom = z; this.cam.fx = fx; this.cam.fy = fy; }
  _splash(x, y, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = (70 + Math.random() * 120) * power;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.2 + Math.random() * 2.2, life: 0.5 + Math.random() * 0.4, max: 0.9, y0: y });
    }
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  }
  _ripple(x, y, r, delay = 0, a = 0.8) { this.ripples.push({ x, y, r, t: -delay, a }); if (this.ripples.length > 40) this.ripples.shift(); }
  _floater(text, x, y, col, size, life, anim) { this.floaters.push({ text, x, y, col, size, t: 0, life, anim }); }

  /* ---------- update ---------- */
  update(dt) {
    if (this.state === 'fight' && this.fight && this.fight.boss) dt *= this.fight.timeScale || 1; // V3-F: slow-mo on leaps
    this.t += dt; this.stateT += dt;
    const G = this._geo();
    const zone = this.zone;
    if (this._zoneId !== zone.id) { // new water: fresh fish, nothing in flight
      if (this._zoneId && this.state !== 'idle') this._cancelAll();
      this._zoneId = zone.id; this.ambient = []; this.lastSpawn = -10; this.biter = null;
      for (let i = 0; i < 3; i++) { this._spawnAmbient(); const f = this.ambient[this.ambient.length - 1]; f.x = G.W * (0.25 + Math.random() * 0.7); }
    }
    // ambient fish
    const maxAmb = Math.max(3, Math.min(6, Math.round(G.W / 280)));
    const bait = 1 - Math.min(this.gs.inventory?.lucky_bait || 0, 3) * 0.15;
    if (this.t - this.lastSpawn > (2.2 + Math.random() * 2.8) / zone.spawnFactor * bait && this.ambient.length < maxAmb) { this.lastSpawn = this.t; this._spawnAmbient(); }
    for (const f of this.ambient) {
      f.phase += dt; f.x += f.vx * dt; f.y = f.baseY + Math.sin(f.phase * 0.9 + f.id) * 10;
      // curious fish glance at the bobber but keep swimming
    }
    this.ambient = this.ambient.filter(f => f.x > -200 && f.x < G.W + 200);

    switch (this.state) {
      case 'charge': {
        this.chargeT += dt;
        const u = this.chargeT / 1.1; // ping-pong power meter, 1.1 s per sweep
        this.power = 1 - Math.abs((u % 2) - 1);
        this.rodSwing += ((-0.35 * this.power) - this.rodSwing) * Math.min(1, dt * 12);
        break;
      }
      case 'cast': {
        const b = this.bobber;
        if (this.stateT < 0.16) { this.rodSwing += (0.55 - this.rodSwing) * Math.min(1, dt * 30); break; }
        if (!b.from) { const tip = this._rodTip(G, 0, this.rodSwing); b.from = { x: tip.x, y: tip.y }; b.arc = Math.min(G.waterY * 0.8, 40 + 140 * b.df); }
        this.rodSwing += (0 - this.rodSwing) * Math.min(1, dt * 8);
        b.flyT += dt; const u = Math.min(1, b.flyT / b.flyDur);
        const ty = this.env.waveY(b.tx, this.t);
        b.x = b.from.x + (b.tx - b.from.x) * u;
        b.y = b.from.y + (ty - b.from.y) * u - b.arc * 4 * u * (1 - u);
        if (u >= 1) this._landBobber();
        break;
      }
      case 'wait': case 'bite': {
        const b = this.bobber;
        this.rodSwing *= Math.max(0, 1 - dt * 6);
        if (this.state === 'wait' && !this.biter && this.t >= this._noticeAt) this._notice();
        this._updateBiter(dt, G);
        if (this.state === 'bite' && this.stateT > this._window) this._missed();
        // bobber physics: bob on the waves + spring dips
        const k = 160, damp = 11;
        const target = this.state === 'bite' ? 15 : 0;
        b.dipV += ((target - b.dip) * k - b.dipV * damp) * dt; b.dip += b.dipV * dt;
        b.x = b.tx; b.y = this.env.waveY(b.x, this.t) + b.dip;
        b.sinkY += (b.hookY - b.sinkY) * Math.min(1, dt * 2.5);
        this.rodBend += ((this.state === 'bite' ? 0.35 : 0.04) - this.rodBend) * Math.min(1, dt * 8);
        break;
      }
      case 'fight': this._updateFight(dt, G); break;
      case 'reel': {
        const b = this.bobber, tip = this._rodTip(G), u = Math.min(1, this.stateT / 0.45);
        b.x = this._reelFrom.x + (tip.x - this._reelFrom.x) * u; b.y = this._reelFrom.y + (tip.y - this._reelFrom.y) * u - Math.sin(u * Math.PI) * 30;
        if (u >= 1) { this.bobber = null; this._setState('idle'); }
        this._updateBiter(dt, G);
        break;
      }
      case 'land': {
        const L = this._leap, u = Math.min(1, this.stateT / (this._landDur || 0.85)), f = this.hooked; // V7-B: quick catches leap faster
        f.x = L.x0 + (L.x1 - L.x0) * u; f.y = L.y0 + (L.y1 - L.y0) * u - L.peak * 4 * u * (1 - u);
        f._rot = -1.1 + u * 2.2; if (f.targetFacing !== -1) { f.targetFacing = -1; f.flipT = 0; }
        this.rodBend += (0.5 - this.rodBend) * Math.min(1, dt * 6);
        if (u >= 1) this._openReveal();
        break;
      }
      case 'lost': {
        this._updateBiter(dt, G);
        this.rodBend *= Math.max(0, 1 - dt * 5);
        if (this.bobber) { const tip = this._rodTip(G); this.bobber.x += (tip.x - this.bobber.x) * Math.min(1, dt * 3); this.bobber.y += (tip.y - this.bobber.y) * Math.min(1, dt * 3); }
        if (this.stateT > 1.3) { this.bobber = null; this._setState('idle'); }
        break;
      }
      case 'reveal': this.reveal.t += dt; break;
      default:
        this.rodSwing *= Math.max(0, 1 - dt * 6); this.rodBend *= Math.max(0, 1 - dt * 6);
        if (this.biter && this.biter._st === 'flee') this._updateBiter(dt, G);
    }
    if (this.lineSnap) { this.lineSnap.t += dt; if (this.lineSnap.t > 0.8) this.lineSnap = null; }
    // particles / ripples / floaters
    for (const p of this.particles) { p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.y > p.y0 + 6 && p.vy > 0) p.life = Math.min(p.life, 0.05); }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter(r => r.t < 1.2);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter(f => f.t < f.life);
    if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt);
    this.cam.zoom *= Math.max(0, 1 - dt * 2.2);
    if (this._staminaFlash) { this._staminaFlash.t += dt; if (this._staminaFlash.t > 1.2) this._staminaFlash = null; }
  }

  _openReveal() {
    if (typeof BossFight !== 'undefined' && BossFight.openShow(this)) return; // V3-F: 巨物结算演出 first
    const f = this.hooked;
    f.x = 0; f.y = 0; f._rot = 0; f.facing = f.targetFacing = 1; f.flipT = 1;
    this.reveal = { t: 0, buttons: [], info: this.revealInfo };
    this._setState('reveal');
    for (let i = 0; i < 22; i++) this._sparkle();
    AudioManager.sfxCatchChime?.(f.def.rarity, !!(this.revealInfo && this.revealInfo.isNew));
  }
  _sparkle() { (this._sparkles || (this._sparkles = [])).push({ a: Math.random() * 6.28, r: 0.3 + Math.random() * 0.7, t: Math.random() * 2, s: 1 + Math.random() * 2 }); }

  /* ---------- render ---------- */
  render(dt) {
    const ctx = this.ctx, W = this.W, H = this.H;
    if (this._hintEl && !this._hintEl.classList.contains('hidden')) this._hintEl.classList.add('hidden'); // one hint system
    this.update(dt);
    const zone = this.zone, tod = getCurrentTimeOfDay(), weather = getCurrentWeather();
    this.env.ensure(zone.id, tod, weather, W, H, this.canvas.dpr || 1);
    const G = this._geo();
    ctx.save();
    // camera: slight zoom toward the action + shake
    const cam = this.cam;
    if (cam.zoom > 0.001) { ctx.translate(cam.fx, cam.fy); ctx.scale(1 + cam.zoom, 1 + cam.zoom); ctx.translate(-cam.fx, -cam.fy); }
    if (cam.shake > 0) { const a = cam.amp * (cam.shake / (cam.shakeDur || 0.3)); ctx.translate((Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a); }
    this.env.drawBack(ctx, this.t, dt);
    // underwater actors
    for (const f of this.ambient) this._drawFishAt(ctx, f, dt, G);
    this._drawUnderLine(ctx, G);
    if (this.biter) this._drawFishAt(ctx, this.biter, dt, G);
    if (this.hooked && (this.state === 'fight')) {
      const puff = typeof Fish2 !== 'undefined' && Fish2.setPuffOverride; // V3: a hooked puffer blows up
      if (puff) Fish2.setPuffOverride(1);
      if (this.fight && this.fight.boss) BossFight.drawUnder(ctx, this, G); // V3-F
      this._drawFishAt(ctx, this.hooked, dt, G, this.hooked._rot || 0);
      if (puff) Fish2.setPuffOverride(null);
      this._drawFightFishFx(ctx, G);
    }
    this.env.drawSurface(ctx, this.t);
    this._drawRipples(ctx);
    this._drawDock(ctx, G);
    if (typeof HarborCompanion !== 'undefined') HarborCompanion.draw(ctx, this, G); // V5-H: a neighbor sits on the dock
    this._drawRodAndLine(ctx, G);
    this._drawCat(ctx, G); // phase 5: 团子 on the cushion, paws on the rod
    if (this.hooked && this.state === 'land') this._drawFishAt(ctx, this.hooked, dt, G, this.hooked._rot || 0);
    this._drawParticles(ctx);
    this.env.drawFront(ctx, this.t, dt);
    this._drawFloaters(ctx);
    ctx.restore();
    // HUD (screen space)
    this._drawHUD(ctx, G);
    if (this.state === 'reveal') this._drawReveal(ctx, G, dt);
    if (this._boss) BossFight.drawOverlay(ctx, this, G, dt); // V3-F
    _checkTimeTransition();
  }

  _drawFishAt(ctx, f, dt, G, rot = 0, extraScale = 1) {
    const s = G.vs * extraScale;
    ctx.save();
    ctx.translate(f.x, f.y); if (rot) ctx.rotate(rot * f.facing); ctx.scale(s, s); ctx.translate(-f.x, -f.y);
    if (typeof _drawGlowHalo === 'function' && G.vs) _drawGlowHalo(ctx, f, this.t);
    drawFish(ctx, f, dt);
    if (typeof _drawFishSparkles === 'function') _drawFishSparkles(ctx, f, this.t);
    ctx.restore();
  }

  /* ---------- phase 5: the cat on the cushion ---------- */
  // Reacts to the line: tense in a fight (leans back, sweats near the red zone), happy hop on a
  // catch, a sad droop after a snap or a lost fish, yawns when tired. Drawn after the rod so the
  // paws sit on the handle.
  _drawCat(ctx, G) {
    if (typeof Cat === 'undefined') return;
    const st = this.state, t = this.t;
    if (st === 'lost') this._catSadUntil = t + 2.2;
    if (st === 'land' || st === 'reveal') this._catHappyUntil = t + 1.4;
    // V4-R: the 4B cat stands on the dock, 1.4× bigger; expressions follow the line:
    //   惊讶 on a bite, 认真 while reeling, 委屈 when the fish escapes, 开心 / 得意 (big catch) on landing, 困 when tired
    const ck = Cat.GAME_K || 1;
    const cs = G.catSpot, sc = Math.max(0.62, Math.min(1.15, (G.dockW0 || G.dockW) / 150)) * ck, bob = G.boat ? Math.sin(t * 1.4) * 2 : 0;
    const y = G.deckY - 6 - (G.boat ? 4 : 0) + bob;
    const tip = this._rodTip(G, this.rodBend, this.rodSwing), u = 0.1;
    const grip = { x: G.butt.x + (tip.x - G.butt.x) * u, y: G.butt.y + (tip.y - G.butt.y) * u + bob };
    const tired = (this.gs.stamina ?? 100) < (this.gs.maxStamina || 100) * 0.3;
    if (st === 'land' && this.hooked) { const d = this.hooked.def || {}; this._catBig = !['common', 'uncommon'].includes(d.rarity) || (d.size && d.size.w > 140); this._catFish = { body: d.body, fin: d.fin }; }
    let o;
    if (st === 'land') o = { pose: 'hop', expr: this._catBig ? 'smug' : 'happy' };
    else if (this._catHappyUntil > t && st !== 'fight') o = { pose: 'hop', expr: this._catBig ? 'smug' : 'happy', fish: this._catFish && /^#[0-9a-f]{6}$/i.test(this._catFish.body || '') ? this._catFish : {} }; // celebrate holding the fish
    else if (this._catSadUntil > t) o = { pose: 'fish', expr: 'sad', grip };
    else if (st === 'fight') o = { pose: 'fish', expr: 'serious', grip, tension: this.fight ? Math.min(1, 0.35 + this.fight.T * 0.65) : 0.6 };
    else if (st === 'bite') o = { pose: 'fish', expr: 'surprise', grip, tension: 0.2 };
    else if (st === 'idle' && tired) o = { pose: 'yawn', expr: 'sleepy' };
    else o = { pose: 'fish', mood: 'neutral', grip, tension: st === 'charge' ? 0.15 : 0, expr: st === 'charge' ? 'focus' : null };
    // V6 fix: keep 团子 on the dock during the catch card (on wide screens the card doesn't cover it, so it looked like the cat vanished)
    const ice = typeof IceFish !== 'undefined' && IceFish.on && IceFish.on(this), night = typeof NightFish !== 'undefined' && NightFish.on && NightFish.on(this);
    this._catLast = o.expr || 'drowsy';
    Cat.draw(ctx, cs.x, y, { ...o, t, scale: sc, facing: 1, light: Math.max(0.45, this.env.light ?? 1), lantern: ice || night ? true : undefined, outfit: typeof Wardrobe !== 'undefined' ? Wardrobe.look('fishing', this) : null }); // V4-D: outfit
  }

  _drawDock(ctx, G) {
    const { dockW, deckY, waterY } = G;
    ctx.save();
    const lk = this.env.light, wood = _envCss(_envMul('#8a6440', 0.45 + 0.55 * lk)), woodD = _envCss(_envMul('#5a3e26', 0.45 + 0.55 * lk));
    if (G.boat) {
      // boat bow edge bobbing with the swell
      const bob = Math.sin(this.t * 1.4) * 2;
      ctx.translate(0, bob);
      ctx.fillStyle = _envCss(_envMul('#d9e4ea', 0.4 + 0.6 * lk));
      ctx.beginPath(); ctx.moveTo(-10, deckY - 6); ctx.lineTo(dockW + 18, deckY - 6); ctx.quadraticCurveTo(dockW + 10, waterY + 10, dockW - 20, waterY + 18); ctx.lineTo(-10, waterY + 18); ctx.fill();
      ctx.fillStyle = _envCss(_envMul('#c0563f', 0.4 + 0.6 * lk)); ctx.fillRect(-10, deckY - 2, dockW + 24, 5);
      ctx.fillStyle = wood; ctx.fillRect(-10, deckY - 10, dockW + 26, 5);
    } else {
      // wooden dock: planks + posts into the water
      ctx.fillStyle = woodD;
      for (const px of [dockW * 0.18, dockW * 0.82]) ctx.fillRect(px - 4, deckY, 8, waterY - deckY + 34);
      ctx.fillStyle = wood; ctx.fillRect(-4, deckY - 6, dockW + 6, 7);
      ctx.strokeStyle = woodD; ctx.lineWidth = 1;
      for (let x = 10; x < dockW; x += 16) { ctx.beginPath(); ctx.moveTo(x, deckY - 6); ctx.lineTo(x, deckY + 1); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(-4, deckY - 6, dockW + 6, 1.5);
    }
    // ── CAT SPOT: the white cat protagonist (phase 5) sits here. Only a cushion for now. ──
    const cs = G.catSpot;
    ctx.fillStyle = _envCss(_envMul('#ff8a6b', 0.5 + 0.5 * lk), 0.9);
    ctx.beginPath(); ctx.ellipse(cs.x, deckY - 8 - (G.boat ? 4 : 0), Math.min(24, dockW * 0.2), 5, 0, 0, Math.PI * 2); ctx.fill();
    // tackle box + bucket
    ctx.fillStyle = _envCss(_envMul('#3f8a5f', 0.45 + 0.55 * lk)); ctx.fillRect(dockW * 0.78, deckY - 18 - (G.boat ? 4 : 0), 14, 11);
    if (this.env.tod === 'evening' || (this.env.tod === 'night' && typeof NightFish === 'undefined')) { // little lantern (V3-G: at night NightFish draws 小雪's big lantern)
      const lx = dockW * 0.08 + 4, ly = deckY - 24;
      ctx.fillStyle = woodD; ctx.fillRect(lx - 1, ly, 2, 18);
      const g = ctx.createRadialGradient(lx, ly - 4, 0, lx, ly - 4, 40); g.addColorStop(0, 'rgba(255,207,120,0.55)'); g.addColorStop(1, 'rgba(255,207,120,0)');
      ctx.fillStyle = g; ctx.fillRect(lx - 40, ly - 44, 80, 80);
      ctx.fillStyle = '#ffd88a'; ctx.beginPath(); ctx.arc(lx, ly - 4, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /** Underwater part of the line: bobber → sinker / hook (or to the hooked fish's mouth). */
  _drawUnderLine(ctx, G) {
    const b = this.bobber; if (!b || !b.landed) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(235,245,250,0.45)'; ctx.lineWidth = 0.9;
    if (this.state === 'fight' && this.hooked) {
      const m = this._mouth(this.hooked, G), T = this.fight.T;
      const jit = T > 0.7 ? (Math.random() - 0.5) * (T - 0.7) * 10 : 0;
      ctx.beginPath(); ctx.moveTo(b.x, b.y + 4); ctx.quadraticCurveTo((b.x + m.x) / 2 + jit, (b.y + m.y) / 2 + (1 - Math.min(1, T)) * 18, m.x, m.y); ctx.stroke();
    } else if (this.state !== 'reel' && this.state !== 'lost') {
      ctx.beginPath(); ctx.moveTo(b.x, b.y + 4); ctx.lineTo(b.x, b.sinkY); ctx.stroke();
      ctx.fillStyle = 'rgba(160,170,180,0.9)'; ctx.beginPath(); ctx.ellipse(b.x, b.sinkY - 6, 1.6, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      // hook + bait
      ctx.strokeStyle = 'rgba(210,220,228,0.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(b.x, b.sinkY - 3); ctx.lineTo(b.x, b.sinkY + 4); ctx.arc(b.x - 3, b.sinkY + 4, 3, 0, Math.PI * 0.95); ctx.stroke();
      if (!(this.biter && this.biter._st === 'bite')) { ctx.fillStyle = '#e88a8a'; ctx.beginPath(); ctx.ellipse(b.x - 3, b.sinkY + 6.5, 2.4, 1.6, 0.4, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }

  _drawRodAndLine(ctx, G) {
    const st = this.state;
    const bend = Math.max(0, this.rodBend), swing = this.rodSwing;
    const base = G.butt, tip0 = this._rodTip(G, 0, swing);
    // the tip deflects toward the line under load
    let target = this.bobber && st !== 'cast' ? this.bobber : null;
    if (st === 'land' && this.hooked) target = this.hooked;
    let tip = { ...tip0 };
    if (target && bend > 0.01) {
      const dx = target.x - tip0.x, dy = target.y - tip0.y, d = Math.hypot(dx, dy) || 1;
      tip.x += dx / d * bend * G.rodLen * 0.32; tip.y += dy / d * bend * G.rodLen * 0.32;
    }
    const ctrl = { x: base.x + Math.cos(tip0.a) * G.rodLen * 0.55, y: base.y + Math.sin(tip0.a) * G.rodLen * 0.55 };
    ctx.save(); ctx.lineCap = 'round';
    // rod: tapered quadratic, drawn as a few strokes of decreasing width
    const lk = this.env.light;
    const segs = 10, pts = [];
    for (let i = 0; i <= segs; i++) { const u = i / segs, v = 1 - u; pts.push({ x: v * v * base.x + 2 * v * u * ctrl.x + u * u * tip.x, y: v * v * base.y + 2 * v * u * ctrl.y + u * u * tip.y }); }
    for (let i = 0; i < segs; i++) {
      ctx.strokeStyle = i < 3 ? _envCss(_envMul('#3a2a20', 0.5 + 0.5 * lk)) : _envCss(_envMul('#c79a5a', 0.5 + 0.5 * lk));
      ctx.lineWidth = 5.5 - i * 0.42;
      ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i + 1].x, pts[i + 1].y); ctx.stroke();
    }
    // reel
    const rp = pts[2];
    ctx.fillStyle = _envCss(_envMul('#a8b4bc', 0.5 + 0.5 * lk)); ctx.beginPath(); ctx.arc(rp.x + 3, rp.y + 6, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = _envCss(_envMul('#5a6670', 0.5 + 0.5 * lk)); ctx.lineWidth = 1.5;
    const ra = this.state === 'fight' && this.holding ? this.t * 18 : 0;
    ctx.beginPath(); ctx.moveTo(rp.x + 3, rp.y + 6); ctx.lineTo(rp.x + 3 + Math.cos(ra) * 6, rp.y + 6 + Math.sin(ra) * 6); ctx.stroke();
    // line: tip → bobber, sagging with low tension (quadratic curve)
    const lineCol = 'rgba(240,248,252,0.8)';
    ctx.strokeStyle = lineCol; ctx.lineWidth = 1;
    const b = this.bobber;
    if (this.lineSnap) {
      const s = this.lineSnap, u = Math.min(1, s.t / 0.5);
      ctx.globalAlpha = 1 - s.t / 0.8;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.bezierCurveTo(tip.x + 40 * (1 - u), tip.y - 50 * u, tip.x - 60 * u, tip.y - 20 + 30 * u, tip.x - 30 * u, tip.y + 40 + 30 * u); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (st === 'land' && this.hooked) {
      const m = this.hooked;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(m.x, m.y); ctx.stroke();
    } else if (b) {
      const T = st === 'fight' ? this.fight.T : st === 'bite' ? 0.45 : st === 'charge' ? 0 : 0.1;
      const dx = b.x - tip.x, dist = Math.abs(dx) + Math.abs(b.y - tip.y);
      const sag = st === 'cast' ? 4 : (1 - Math.min(1, T)) * dist * 0.22;
      const vib = st === 'fight' && T > 0.68 ? Math.sin(this.t * 90) * (T - 0.68) * 9 : 0;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + b.x) / 2 + vib, Math.min((tip.y + b.y) / 2 + sag + vib, (st === 'cast' ? b.y + 40 : Math.min(b.y, G.waterY) - 3)), b.x, b.y);
      if (st === 'fight' && T > 0.76) { ctx.strokeStyle = T >= this.fight.redStart ? 'rgba(255,170,150,0.95)' : 'rgba(255,240,200,0.9)'; ctx.lineWidth = 1.3; }
      ctx.stroke();
      this._drawBobber(ctx, b);
    } else if (st === 'idle' || st === 'charge') {
      // dangling hook at the tip
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + Math.sin(this.t * 1.6) * 2, tip.y + 26); ctx.stroke();
      this._drawBobber(ctx, { x: tip.x + Math.sin(this.t * 1.6) * 2, y: tip.y + 26, dip: 0 }, 0.85);
    }
    ctx.restore();
    if (st === 'charge') this._drawPowerMeter(ctx, G, tip);
  }

  _drawBobber(ctx, b, s = 1) {
    ctx.save(); ctx.translate(b.x, b.y);
    const sub = Math.max(0, Math.min(1, (b.dip || 0) / 15)); // how far under
    const tilt = this.state === 'fight' ? -0.5 : 0;
    ctx.rotate(tilt); ctx.scale(s, s);
    ctx.globalAlpha = 1 - sub * 0.55;
    ctx.fillStyle = '#ff6b4a'; ctx.beginPath(); ctx.ellipse(0, -3, 5, 6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f5f7f8'; ctx.beginPath(); ctx.ellipse(0, -3, 5, 5, 0, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#ff6b4a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, -14); ctx.stroke();
    ctx.restore();
  }

  _drawPowerMeter(ctx, G, tip) {
    const p = this.power, gear = getFishingGear(this.gs);
    const cx = G.butt.x, cy = G.butt.y, R = Math.max(30, Math.min(46, G.rodLen * 0.26));
    const a0 = Math.PI * 1.05, a1 = Math.PI * 1.95;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(7,22,36,0.55)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
    const col = p > 0.85 ? '#ff8a6b' : p > 0.55 ? '#ffb86b' : '#5fb3c4';
    ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a0 + (a1 - a0) * Math.max(0.02, p)); ctx.stroke();
    ctx.restore();
    // landing preview on the water + depth readout
    const tx = G.castMin + (G.castMax - G.castMin) * p * gear.castReach, ty = this.env.waveY(tx, this.t);
    const df = this._distFrac(tx, G);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(tx, ty, 14, 4, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(tx, ty + 6); ctx.lineTo(tx, this._hookY(df, G)); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.stroke();
    this._text(ctx, `${this._depthM(df).toFixed(1)}m`, tx, ty - 14, 12, 'rgba(234,246,247,0.9)', 'center', true);
    ctx.restore();
  }

  _drawFightFishFx(ctx, G) {
    const f = this.hooked, fight = this.fight; if (!f || !fight) return;
    const hl = this._mouth(f, G).hl;
    // telegraph shimmer: a bright pulsing outline before a dash / heavy pull
    if (fight.warn > 0.05) {
      ctx.save();
      const a = fight.warn * (0.5 + 0.5 * Math.sin(this.t * 30));
      ctx.globalAlpha = a * 0.9; ctx.strokeStyle = '#ffe3a3'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, hl * 1.15, hl * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      this._text(ctx, '!', f.x, f.y - hl * 0.75 - 6, 20, '#ffcf5a', 'center', true, 'bold');
      ctx.restore();
    }
    // fish stamina bar above the fish
    const w = Math.max(44, Math.min(80, hl * 1.6)), x = f.x - w / 2, y = f.y - hl * 0.7 - 16;
    ctx.save();
    ctx.fillStyle = 'rgba(7,22,36,0.6)'; this._rr(ctx, x - 2, y - 2, w + 4, 8, 4); ctx.fill();
    ctx.fillStyle = fight.S > 0.5 ? '#ff8a6b' : fight.S > 0.2 ? '#ffb86b' : '#86c07a'; this._rr(ctx, x, y, Math.max(2, w * fight.S), 4, 2); ctx.fill();
    ctx.restore();
  }

  _drawRipples(ctx) {
    ctx.save(); ctx.lineWidth = 1.2;
    for (const r of this.ripples) {
      if (r.t < 0) continue;
      const u = r.t / 1.2;
      ctx.strokeStyle = `rgba(235,248,252,${(1 - u) * r.a})`;
      ctx.beginPath(); ctx.ellipse(r.x, r.y + 1, r.r * (0.3 + u), r.r * (0.3 + u) * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  _drawParticles(ctx) {
    ctx.save(); ctx.fillStyle = 'rgba(225,245,250,0.9)';
    for (const p of this.particles) { ctx.globalAlpha = Math.min(1, p.life / 0.3); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  _drawFloaters(ctx) {
    for (const f of this.floaters) {
      const u = f.t / f.life;
      let s = 1;
      if (f.anim === 'bang') s = u < 0.15 ? 0.4 + u / 0.15 * 0.9 : 1.3 - Math.min(0.3, (u - 0.15) * 2);
      if (f.anim === 'pop') s = u < 0.12 ? 0.6 + u / 0.12 * 0.5 : 1.1 - Math.min(0.1, (u - 0.12));
      ctx.save(); ctx.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      ctx.translate(f.x, f.y - u * 18); ctx.scale(s, s);
      this._text(ctx, f.text, 0, 0, f.size, f.col, 'center', true, 'bold');
      ctx.restore();
    }
  }

  /* ---------- HUD ---------- */
  _rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  _glass(ctx, x, y, w, h, r) {
    ctx.fillStyle = 'rgba(10,28,44,0.78)'; this._rr(ctx, x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = 'rgba(168,224,227,0.18)'; ctx.lineWidth = 1; ctx.stroke();
  }
  _text(ctx, s, x, y, size, col, align = 'left', shadow = false, weight = '600') {
    ctx.font = `${weight} ${size}px ${_FISH_UI_FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (shadow) { ctx.fillStyle = 'rgba(4,14,24,0.75)'; ctx.fillText(s, x + 1, y + 1.5); }
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  _hintText() {
    const st = this.state;
    if (st === 'idle') return (this.gs.stamina ?? 100) <= 0 ? '体力耗尽了，回去休息吧' : this._basketSpaceLeft() <= 0 ? '鱼篮满了，先去整理鱼篮' : '按住蓄力，松开抛竿';
    if (st === 'charge') return '松开抛竿！越远越深，大鱼越多';
    if (st === 'cast') return '抛竿！';
    if (st === 'wait') {
      if (this.biter && this.biter._st === 'nibble') return '有鱼在试探…别急';
      if (this.biter && this.biter._st === 'approach') return '有鱼注意到鱼饵了…';
      return this.t - (this._waitStart || 0) > 6 ? '没动静？点一下收线重抛' : '等待咬钩…';
    }
    if (st === 'bite') return '点击提竿！';
    if (st === 'bossshow') return ''; // V3-F
    if (st === 'fight' && this.fight.boss) return BossFight.hint(this); // V3-F
    if (st === 'fight') {
      const f = this.fight;
      if (f.T >= f.redStart) return '线要断了！快松手！';
      if (f.warn > 0.3) return f.p.style === 'steady' ? '它要发力了，准备放线！' : '小心！它要冲了！';
      if (f.T < FISH_TENSION.slack + 0.04 && f.t > 1) return '线太松了，收线！';
      return '按住收线，别让线绷断！';
    }
    if (st === 'reel') return '收线…';
    if (st === 'land') return '上钩啦！';
    if (st === 'lost') return '再来一竿吧';
    return '';
  }

  _drawHUD(ctx, G) {
    const W = G.W, phone = W < 640, pad = phone ? 10 : 14, h = phone ? 30 : 34, fs = phone ? 13 : 14;
    ctx.save();
    // stamina pill (top-left)
    const st = Math.round(this.gs.stamina ?? 100), drain = TIME_CONFIG[getCurrentTimeOfDay()].staminaDrain;
    const sw = phone ? 126 : 156;
    this._glass(ctx, pad, pad, sw, h, h / 2);
    const bx = pad + 12, by = pad + h / 2;
    ctx.fillStyle = '#ffb86b'; ctx.beginPath(); ctx.moveTo(bx + 3, by - 8); ctx.lineTo(bx - 3, by + 1); ctx.lineTo(bx + 1, by + 1); ctx.lineTo(bx - 1, by + 8); ctx.lineTo(bx + 5, by - 1); ctx.lineTo(bx + 1, by - 1); ctx.closePath(); ctx.fill();
    const tw = sw - (phone ? 70 : 84);
    ctx.fillStyle = 'rgba(168,224,227,0.15)'; this._rr(ctx, bx + 12, by - 3.5, tw, 7, 3.5); ctx.fill();
    const mxSt = this.gs.maxStamina || 100, stF = st / mxSt;
    ctx.fillStyle = stF > 0.6 ? '#86c07a' : stF > 0.25 ? '#ffb86b' : '#ff8a6b'; this._rr(ctx, bx + 12, by - 3.5, Math.max(4, tw * Math.min(1, stF)), 7, 3.5); ctx.fill();
    this._text(ctx, `${st}`, pad + sw - 12, by, fs, '#eaf6f7', 'right', false, '700');
    if (drain > 1) this._text(ctx, `消耗×${drain}`, pad + 4, pad + h + 10, 11, '#ffb86b', 'left', true);
    if (this._staminaFlash) { const u = this._staminaFlash.t / 1.2; ctx.globalAlpha = 1 - u; this._text(ctx, `-${this._staminaFlash.v}`, pad + sw + 8, by - u * 10, fs, '#ff8a6b', 'left', true, '700'); ctx.globalAlpha = 1; }
    // zone + weather pill (top-right)
    const wk = getCurrentWeather(), wt = WEATHER_TYPES[wk] || WEATHER_TYPES.sunny;
    const zoneLabel = this.zone.name, wLabel = wt.name;
    ctx.font = `600 ${fs}px ${_FISH_UI_FONT}`;
    const rm = wt.rareMult, rareTxt = rm !== 1 ? `稀有×${rm}` : '';
    const zwText = ctx.measureText(zoneLabel).width, wwText = ctx.measureText(wLabel).width;
    ctx.font = `600 ${fs - 2}px ${_FISH_UI_FONT}`; const rwText = rareTxt ? ctx.measureText(rareTxt).width + 10 : 0;
    const zw = zwText + wwText + rwText + 54, zx = W - pad - zw;
    this._glass(ctx, zx, pad, zw, h, h / 2);
    this._text(ctx, zoneLabel, zx + 14, by, fs, '#eaf6f7', 'left', false, '700');
    this._weatherIcon(ctx, wk, zx + 14 + zwText + 16, by);
    this._text(ctx, wLabel, zx + 14 + zwText + 28, by, fs, '#9fbac2');
    if (rareTxt) this._text(ctx, rareTxt, zx + zw - 12, by, fs - 2, rm > 1 ? '#6fb2ff' : '#ff8a6b', 'right', false, '700');
    // hint pill: same row on desktop, second row on phone
    const hint = this._hintText();
    if (hint) {
      const urgent = this.state === 'bite' || (this.state === 'fight' && (this.fight.T >= this.fight.redStart || this.fight.warn > 0.3));
      const hfs = phone ? 14 : 16;
      ctx.font = `700 ${hfs}px ${_FISH_UI_FONT}`;
      const hw = ctx.measureText(hint).width + 32, hh = phone ? 32 : 36;
      let hy = pad; if (phone || W / 2 - hw / 2 < pad + sw + 10 || W / 2 + hw / 2 > zx - 10) hy = pad + h + (drain > 1 ? 22 : 10);
      const pulse = urgent ? 1 + Math.sin(this.t * 14) * 0.04 : 1;
      ctx.save(); ctx.translate(W / 2, hy + hh / 2); ctx.scale(pulse, pulse);
      ctx.fillStyle = urgent ? 'rgba(255,138,107,0.92)' : 'rgba(10,28,44,0.78)'; this._rr(ctx, -hw / 2, -hh / 2, hw, hh, hh / 2); ctx.fill();
      ctx.strokeStyle = 'rgba(168,224,227,0.18)'; ctx.stroke();
      this._text(ctx, hint, 0, 0, hfs, urgent ? '#071624' : '#eaf6f7', 'center', false, '700');
      ctx.restore();
      this._hintBottom = hy + hh;
    }
    ctx.restore();
    if (this.state === 'fight' && this.fight) this._drawTension(ctx, G);
  }

  _weatherIcon(ctx, wk, x, y) {
    ctx.save(); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.strokeStyle = '#a8e0e3'; ctx.fillStyle = 'rgba(168,224,227,0.25)';
    const cloud = (cx, cy) => { ctx.beginPath(); ctx.arc(cx - 3, cy + 1, 3.5, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(cx + 1, cy - 2, 4.5, Math.PI, 0); ctx.arc(cx + 5, cy + 1, 3.5, Math.PI * 1.5, Math.PI * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    if (wk === 'sunny') { ctx.strokeStyle = '#ffcf5a'; ctx.fillStyle = 'rgba(255,207,90,0.3)'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 6.5, y + Math.sin(a) * 6.5); ctx.lineTo(x + Math.cos(a) * 8.5, y + Math.sin(a) * 8.5); ctx.stroke(); } }
    else if (wk === 'night') { ctx.strokeStyle = '#ffe3a3'; ctx.fillStyle = 'rgba(255,227,163,0.3)'; ctx.beginPath(); ctx.arc(x, y, 6, Math.PI * 0.35, Math.PI * 1.65); ctx.arc(x + 3, y - 1, 4.6, Math.PI * 1.45, Math.PI * 0.55, true); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (wk === 'fog') { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x - 7 + (i % 2) * 2, y - 4 + i * 4); ctx.lineTo(x + 7 - (i % 2) * 2, y - 4 + i * 4); ctx.stroke(); } }
    else { cloud(x, y - (wk === 'cloudy' ? 0 : 2)); if (wk === 'rainy' || wk === 'storm') { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x - 3 + i * 3, y + 5); ctx.lineTo(x - 4 + i * 3, y + 8); ctx.stroke(); } } if (wk === 'storm') { ctx.strokeStyle = '#ffcf5a'; ctx.beginPath(); ctx.moveTo(x + 1, y + 3); ctx.lineTo(x - 1, y + 7); ctx.lineTo(x + 2, y + 7); ctx.lineTo(x, y + 10); ctx.stroke(); } }
    ctx.restore();
  }

  /** Tension gauge (green comfort zone, red snap zone) + distance bar + fight-style tag. */
  _drawTension(ctx, G) {
    const f = this.fight, W = G.W, phone = W < 640;
    const tip = this._rodTip(G);
    const w = Math.min(phone ? 236 : 380, W - 40);
    let x = W / 2 - w / 2; if (phone) x = Math.max(x, Math.min(W - w - 14, tip.x + 18));
    const y0 = (this._hintBottom || 60) + (phone ? 8 : 12);
    ctx.font = `700 12px ${_FISH_UI_FONT}`;
    const sname = f.p.label || FISH_FIGHT_STYLE_NAMES[f.p.style], sw = ctx.measureText(sname).width + 16; // V3: longer fight labels (狂野跳跃)
    const lab = 36, tag = Math.max(54, sw + 8), bx = x + lab, bw = w - lab - tag, h = phone ? 14 : 16, y = y0 + 10;
    const T = Math.min(1, f.T), red = f.redStart;
    const nearRed = f.T > red - 0.1;
    ctx.save();
    const ph = h + (phone ? 44 : 48);
    this._glass(ctx, x - 12, y0, w + 24, ph, 14);
    this._text(ctx, '张力', x, y + h / 2, 12, '#9fbac2', 'left', false, '700');
    const warn = f.warn > 0.3;
    ctx.font = `700 12px ${_FISH_UI_FONT}`;
    ctx.fillStyle = warn ? 'rgba(255,207,90,0.9)' : 'rgba(168,224,227,0.14)'; this._rr(ctx, x + w - sw, y + h / 2 - 10, sw, 20, 10); ctx.fill();
    this._text(ctx, sname, x + w - sw / 2, y + h / 2, 12, warn ? '#071624' : '#a8e0e3', 'center', false, '700');
    // bar pulses near the red zone
    const pulse = nearRed ? 1 + 0.05 * Math.sin(this.t * 22) : 1;
    ctx.save();
    ctx.translate(bx + bw / 2, y + h / 2); ctx.scale(pulse, pulse); ctx.translate(-(bx + bw / 2), -(y + h / 2));
    ctx.save(); this._rr(ctx, bx, y, bw, h, h / 2); ctx.clip();
    ctx.fillStyle = 'rgba(95,179,196,0.22)'; ctx.fillRect(bx, y, bw, h);
    ctx.fillStyle = 'rgba(159,186,194,0.28)'; ctx.fillRect(bx, y, bw * FISH_TENSION.slack, h);
    ctx.fillStyle = 'rgba(134,192,122,0.7)'; ctx.fillRect(bx + bw * FISH_TENSION.green0, y, bw * (FISH_TENSION.green1 - FISH_TENSION.green0), h);
    ctx.fillStyle = 'rgba(255,184,107,0.45)'; ctx.fillRect(bx + bw * FISH_TENSION.green1, y, bw * (red - FISH_TENSION.green1), h);
    ctx.fillStyle = `rgba(255,108,86,${0.6 + (nearRed ? 0.35 * Math.abs(Math.sin(this.t * 11)) : 0)})`; ctx.fillRect(bx + bw * red, y, bw * (1 - red), h);
    if (f.redTime > 0) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(bx + bw * red, y + h - 4, bw * (1 - red) * Math.min(1, f.redTime / f.snapTime), 4); }
    ctx.restore();
    const nx = bx + bw * T;
    ctx.fillStyle = 'rgba(4,14,24,0.65)'; this._rr(ctx, nx - 3.5, y - 5, 7, h + 10, 3); ctx.fill();
    ctx.fillStyle = f.T >= red ? '#ff8a6b' : f.inGreen ? '#eaf6f7' : '#ffe3a3'; this._rr(ctx, nx - 2, y - 4, 4, h + 8, 2); ctx.fill();
    ctx.restore();
    // distance to the surface
    const dy = y + h + (phone ? 17 : 19);
    this._text(ctx, '距离', x, dy, 12, '#9fbac2', 'left', false, '700');
    ctx.fillStyle = 'rgba(168,224,227,0.15)'; this._rr(ctx, bx, dy - 3, bw, 6, 3); ctx.fill();
    const prog = 1 - Math.min(1, f.D);
    ctx.fillStyle = '#5fb3c4'; this._rr(ctx, bx, dy - 3, Math.max(6, bw * prog), 6, 3); ctx.fill();
    ctx.fillStyle = '#eaf6f7'; ctx.beginPath(); ctx.arc(bx + bw * prog, dy, 4.5, 0, Math.PI * 2); ctx.fill();
    const meters = this._depthM(this.bobber ? this.bobber.df : 0.5) * Math.max(0, f.D);
    this._text(ctx, `${meters.toFixed(1)} m`, x + w - sw / 2, dy, 12, '#eaf6f7', 'center', false, '700');
    ctx.restore();
  }

  /* ---------- reveal card ---------- */
  _drawReveal(ctx, G, dt) {
    const R = this.reveal, f = this.hooked, info = R.info || {}, def = f.def, W = G.W, H = G.H;
    const u = Math.min(1, R.t / 0.35), ease = 1 - Math.pow(1 - u, 3);
    ctx.save();
    ctx.fillStyle = `rgba(4,12,22,${0.55 * ease})`; ctx.fillRect(0, 0, W, H);
    const cw = Math.min(W - 32, 400), ch = Math.min(H - 28, 430);
    const cx = W / 2, cy = H / 2 + (1 - ease) * 30;
    const x0 = cx - cw / 2, y0 = cy - ch / 2;
    ctx.globalAlpha = ease;
    const rare = def.rarity === 'rare' || def.rarity === 'legendary';
    const col = info.isSpecial ? FISH_RARITY_TOKENS.variant : (FISH_RARITY_TOKENS[def.rarity] || '#fff');
    // card
    ctx.shadowColor = 'rgba(0,8,16,0.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = 'rgba(11,34,54,0.96)'; this._rr(ctx, x0, y0, cw, ch, 22); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = _envCss(col, 0.55); ctx.lineWidth = 1.5; this._rr(ctx, x0, y0, cw, ch, 22); ctx.stroke();
    // fish stage
    const stageH = ch * 0.44, sx = cx, sy = y0 + 26 + stageH / 2;
    ctx.save(); this._rr(ctx, x0 + 12, y0 + 12, cw - 24, stageH + 28, 16); ctx.clip();
    const bg = ctx.createRadialGradient(sx, sy, 10, sx, sy, cw * 0.6);
    bg.addColorStop(0, _envCss(_envMix(col, '#1d4e6e', 0.55), 0.9)); bg.addColorStop(1, 'rgba(7,22,36,0.9)');
    ctx.fillStyle = bg; ctx.fillRect(x0, y0, cw, stageH + 40);
    if (rare || info.isNew || info.isSpecial) { // light burst
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(R.t * 0.35);
      const n = rare ? 14 : 10;
      for (let i = 0; i < n; i++) {
        ctx.rotate(Math.PI * 2 / n);
        ctx.fillStyle = _envCss(col, rare ? 0.16 : 0.09);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cw * 0.7, -cw * 0.06); ctx.lineTo(cw * 0.7, cw * 0.06); ctx.fill();
      }
      ctx.restore();
    }
    // fish, large
    const gsz = f.birthScale || 0.6;
    const sc = Math.min((cw * 0.62) / (def.size.w * gsz), (stageH * 0.78) / (def.size.h * gsz)) * (0.85 + 0.15 * ease);
    const bobY = Math.sin(R.t * 2) * 3;
    ctx.save(); ctx.translate(sx, sy + bobY); ctx.scale(sc, sc); ctx.translate(-f.x, -f.y);
    drawFish(ctx, f, dt);
    if (typeof _drawFishSparkles === 'function') _drawFishSparkles(ctx, f, this.t);
    ctx.restore();
    // sparkles
    if (rare || info.isSpecial) {
      for (const s of this._sparkles || []) {
        s.t += dt; const a = Math.max(0, Math.sin(s.t * s.s * 2));
        const px = sx + Math.cos(s.a + R.t * 0.2) * s.r * cw * 0.42, py = sy + Math.sin(s.a + R.t * 0.2) * s.r * stageH * 0.48;
        ctx.globalAlpha = a * ease; ctx.fillStyle = '#fffbe8';
        ctx.beginPath(); ctx.moveTo(px, py - 5); ctx.lineTo(px + 1.4, py - 1.4); ctx.lineTo(px + 5, py); ctx.lineTo(px + 1.4, py + 1.4); ctx.lineTo(px, py + 5); ctx.lineTo(px - 1.4, py + 1.4); ctx.lineTo(px - 5, py); ctx.lineTo(px - 1.4, py - 1.4); ctx.fill();
      }
      ctx.globalAlpha = ease;
    }
    ctx.restore();
    // badges on the stage
    if (info.isNew) {
      ctx.font = `700 13px ${_FISH_UI_FONT}`; const bw = ctx.measureText('新发现！').width + 20;
      ctx.fillStyle = '#ff8a6b'; this._rr(ctx, x0 + 22, y0 + 22, bw, 24, 12); ctx.fill();
      this._text(ctx, '新发现！', x0 + 22 + bw / 2, y0 + 34, 13, '#071624', 'center', false, '700');
    }
    if (info.grade === 'perfect') this._text(ctx, '完美提竿', x0 + cw - 24, y0 + 34, 12, '#ffcf5a', 'right', true, '700');
    // text block
    let ty = y0 + 12 + stageH + 28 + 26;
    const title = (typeof fishDisplayName === 'function' ? fishDisplayName(f) : '') || def.name;
    this._text(ctx, title, cx, ty, title.length > 9 ? 19 : 24, '#eaf6f7', 'center', false, '800');
    ty += 28;
    const rl = FISH_RARITY_LABEL[def.rarity] || def.rarity;
    const tags = [[rl, FISH_RARITY_TOKENS[def.rarity] || '#fff']];
    if (info.variantLabel) tags.push([info.variantLabel, FISH_RARITY_TOKENS.variant]);
    ctx.font = `700 12px ${_FISH_UI_FONT}`;
    const tw = tags.map(([s]) => ctx.measureText(s).width + 20);
    let tx = cx - (tw.reduce((a, b) => a + b, 0) + (tags.length - 1) * 8) / 2;
    tags.forEach(([s, c], i) => { ctx.fillStyle = _envCss(c, 0.18); this._rr(ctx, tx, ty - 11, tw[i], 22, 11); ctx.fill(); ctx.strokeStyle = _envCss(c, 0.6); ctx.lineWidth = 1; ctx.stroke(); this._text(ctx, s, tx + tw[i] / 2, ty, 12, c, 'center', false, '700'); tx += tw[i] + 8; });
    ty += 28;
    const wt = f.weightKg >= 1 ? `${f.weightKg.toFixed(2)} kg` : `${Math.round(f.weightKg * 1000)} g`;
    this._text(ctx, `长度 ${f.lengthCm.toFixed(1)} cm   ·   重量 ${wt}`, cx, ty, 14, '#9fbac2', 'center', false, '600');
    // buttons
    // V6-T: no stack fish; a full basket still takes a plain common fish as a quick sale
    const quick = this.gs.basket.length >= _FISHING_BASKET_CAP && typeof Keep !== 'undefined' && Keep.quickSellable(f);
    const full = this.gs.basket.length >= _FISHING_BASKET_CAP && !quick;
    const bh = 44, gap = 12, bw2 = (cw - 32 - gap) / 2, byy = y0 + ch - bh - 16;
    const keepLabel = quick ? `直接卖掉 +${Keep.loosePrice(f)}` : full ? '鱼篮已满' : '放入鱼篮';
    R.buttons = [
      { x: x0 + 16, y: byy, w: bw2, h: bh, keep: true, enabled: !full },
      { x: x0 + 16 + bw2 + gap, y: byy, w: bw2, h: bh, keep: false },
    ];
    const b1 = R.buttons[0], b2 = R.buttons[1];
    ctx.fillStyle = full ? 'rgba(159,186,194,0.25)' : '#ff8a6b'; this._rr(ctx, b1.x, b1.y, b1.w, b1.h, 14); ctx.fill();
    this._text(ctx, keepLabel, b1.x + b1.w / 2, b1.y + bh / 2, 16, full ? '#9fbac2' : '#071624', 'center', false, '800');
    ctx.fillStyle = 'rgba(29,78,110,0.7)'; this._rr(ctx, b2.x, b2.y, b2.w, b2.h, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(168,224,227,0.25)'; ctx.stroke();
    this._text(ctx, '放生', b2.x + b2.w / 2, b2.y + bh / 2, 16, '#eaf6f7', 'center', false, '700');
    if (G.W >= 640) this._text(ctx, 'Enter 收下 · Esc 放生', cx, byy - 14, 11, 'rgba(159,186,194,0.7)', 'center');
    ctx.restore();
  }
}
