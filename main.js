'use strict';

/* ============================================
   ASSET CONFIGURATION
   替换素材时修改这里的路径即可
   ============================================ */
const ASSETS = {
  fish: {
    // 右朝向鱼类图片，透明背景，建议 120x120px
    fish_1: 'assets/images/fish/fish_1.png',   // 金鱼
    fish_2: 'assets/images/fish/fish_2.png',   // 小丑鱼
    fish_3: 'assets/images/fish/fish_3.png',   // 蓝唐鱼
    fish_4: 'assets/images/fish/fish_4.png',   // 神仙鱼
    fish_5: 'assets/images/fish/fish_5.png',   // 七彩神仙
    fish_6: 'assets/images/fish/fish_6.png',   // 斗鱼
    fish_7: 'assets/images/fish/fish_7.png',   // 锦鲤
    fish_8: 'assets/images/fish/fish_8.png',   // 幻彩鱼（传说）
  },
  backgrounds: {
    tank_bg_1:      'assets/images/backgrounds/tank_bg_1.png',
    tank_overlay_1: 'assets/images/backgrounds/tank_overlay_1.png',
    fishing_bg_1:   'assets/images/backgrounds/fishing_bg_1.png',
  },
};

/* ============================================
   FISH TYPE DEFINITIONS
   ============================================ */
const FISH_TYPES = {
  1: { id:1, name:'金鱼',     rarity:'common',    desc:'温顺可爱，最常见的观赏鱼',       catchRate:0.9,  size:{w:80,h:60},  body:'#f4a261', fin:'#e76f51', eye:'#333',    glow:'rgba(244,162,97,0.45)',  speed:1.2, catchable:true  },
  2: { id:2, name:'小丑鱼',   rarity:'common',    desc:'橙白相间，活泼好动',             catchRate:0.85, size:{w:70,h:55},  body:'#e76f51', fin:'#fff',    eye:'#222',    glow:'rgba(231,111,81,0.45)', speed:1.5, catchable:true  },
  3: { id:3, name:'蓝唐鱼',   rarity:'uncommon',  desc:'深邃蓝色，优雅游弋',             catchRate:0.6,  size:{w:85,h:65},  body:'#457b9d', fin:'#1d3557', eye:'#a8dadc', glow:'rgba(69,123,157,0.5)',  speed:1.8, catchable:true  },
  4: { id:4, name:'神仙鱼',   rarity:'uncommon',  desc:'修长飘逸，如仙子般灵动',         catchRate:0.55, size:{w:70,h:90},  body:'#a8dadc', fin:'#457b9d', eye:'#1d3557', glow:'rgba(168,218,220,0.5)', speed:1.0, catchable:true  },
  5: { id:5, name:'七彩神仙', rarity:'rare',      desc:'色彩斑斓，如油画般绚丽',         catchRate:0.25, size:{w:90,h:85},  body:'#e63946', fin:'#2a9d8f', eye:'#264653', glow:'rgba(230,57,70,0.6)',   speed:0.8, catchable:true  },
  6: { id:6, name:'斗鱼',     rarity:'rare',      desc:'华丽如珊瑚，孤傲神秘',           catchRate:0.2,  size:{w:80,h:70},  body:'#9d4edd', fin:'#c77dff', eye:'#10002b', glow:'rgba(157,78,221,0.6)',  speed:0.9, catchable:true  },
  7: { id:7, name:'锦鲤',     rarity:'uncommon',  desc:'锦绣花纹，吉祥如意',             catchRate:0.5,  size:{w:95,h:65},  body:'#f77f00', fin:'#ffb347', eye:'#333',    glow:'rgba(247,127,0,0.45)', speed:1.1, catchable:true  },
  8: { id:8, name:'幻彩鱼',   rarity:'legendary', desc:'传说品种，只能通过繁育获得',     catchRate:0,    size:{w:100,h:80}, body:'#06d6a0', fin:'#118ab2', eye:'#ffd166', glow:'rgba(6,214,160,0.7)',   speed:1.3, catchable:false },
};

const RARITY_COLORS = {
  common:    '#95d5b2',
  uncommon:  '#74c0fc',
  rare:      '#da77f2',
  legendary: '#ffd43b',
};

// 繁育结果表：'小id-大id' => 后代typeId
const BREED_CHART = {
  '1-2': 2, '1-3': 3, '1-4': 4, '1-7': 7,
  '2-3': 5, '2-4': 6, '2-7': 8,
  '3-4': 8, '3-7': 5,
  '4-6': 8, '5-6': 8,
};

function getBreedResult(a, b) {
  const key = `${Math.min(a,b)}-${Math.max(a,b)}`;
  return BREED_CHART[key] || a;
}

/* ============================================
   SAVE SYSTEM  (localStorage, 3 slots)
   ============================================ */
const SaveSystem = {
  KEY: 'aquaworld_saves',

  getAll() {
    try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; }
    catch { return {}; }
  },

  save(slotId, name, gs) {
    const saves = this.getAll();
    saves[slotId] = {
      name: name || `存档${slotId}`,
      date: new Date().toLocaleString('zh-CN'),
      ts:   Date.now(),
      data: {
        tankFish:     gs.tankFish.map(f => ({ type: f.type, id: f.id, age: f.age })),
        basket:       gs.basket.map(f => ({ type: f.type })),
        collection:   gs.collection,
        achievements: gs.achievements,
        stats:        gs.stats,
        coins:        gs.coins,
        breedQueue:   gs.breedQueue.map(b => ({
          typeA: b.fishA.type, typeB: b.fishB.type,
          resultType: b.resultType, startTime: b.startTime, duration: b.duration,
        })),
      },
    };
    localStorage.setItem(this.KEY, JSON.stringify(saves));
  },

  load(slotId)   { return this.getAll()[slotId] || null; },
  delete(slotId) {
    const s = this.getAll();
    delete s[slotId];
    localStorage.setItem(this.KEY, JSON.stringify(s));
  },
};

/* ============================================
   FISH ENTITY
   ============================================ */
let _fishId = 0;

class Fish {
  constructor(type, scene = 'tank') {
    this.id    = ++_fishId;
    this.type  = type;
    this.def   = FISH_TYPES[type];
    this.scene = scene;
    this.age   = 0;

    // Position / movement
    this.x      = 200 + Math.random() * 400;
    this.y      = 120 + Math.random() * 200;
    this.baseY  = this.y;
    this.vx     = (Math.random() > 0.5 ? 1 : -1) * this.def.speed;

    // Facing: 1=right, -1=left
    this.facing       = this.vx > 0 ? 1 : -1;
    this.targetFacing = this.facing;
    this.flipT        = 1; // 0..1 flip animation progress

    // Swimming wave
    this.phase      = Math.random() * Math.PI * 2;
    this.wobblePhase = Math.random() * Math.PI * 2;
    this.wobble     = 0;

    // Glow pulse
    this.glowPulse = Math.random() * Math.PI * 2;

    // Captured flag (fishing scene)
    this.captured = false;
  }
}

/* ============================================
   IMAGE LOADER
   ============================================ */
const _imgs = {};

function loadImg(src) {
  if (_imgs[src]) return _imgs[src];
  const img = new Image();
  img.src = src;
  _imgs[src] = img;
  return img;
}

function preloadAll() {
  Object.values(ASSETS.fish).forEach(loadImg);
  Object.values(ASSETS.backgrounds).forEach(loadImg);
}

function imgReady(src) {
  const img = _imgs[src];
  return img && img.complete && img.naturalWidth > 0;
}

/* ============================================
   PROCEDURAL FISH DRAWING
   当 assets/images/fish/fish_N.png 不存在时
   用程序绘制占位鱼，放入图片后自动替换
   ============================================ */
function drawFishShape(ctx, def, w, h, wobble, glowPulse) {
  const bw = w * 0.62, bh = h * 0.52;

  ctx.shadowColor = def.glow;
  ctx.shadowBlur  = 14 + Math.sin(glowPulse) * 5;

  // 身体
  ctx.beginPath();
  ctx.ellipse(0, wobble * 4, bw / 2, bh / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = def.body;
  ctx.fill();

  // 身体高光
  ctx.beginPath();
  ctx.ellipse(-bw * 0.08, wobble * 4 - bh * 0.1, bw * 0.18, bh * 0.12, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();

  // 尾巴（随摆动偏移）
  const tw = wobble * 6;
  ctx.beginPath();
  ctx.moveTo(-bw / 2, wobble * 4);
  ctx.bezierCurveTo(-bw * 0.72, tw - bh * 0.52, -bw * 1.05, tw - bh * 0.52, -bw * 0.95, tw);
  ctx.bezierCurveTo(-bw * 1.05, tw + bh * 0.52, -bw * 0.72, tw + bh * 0.52, -bw / 2, wobble * 4);
  ctx.fillStyle = def.fin;
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 背鳍
  ctx.beginPath();
  ctx.moveTo(-bw * 0.08, wobble * 4 - bh / 2);
  ctx.bezierCurveTo(bw * 0.12, wobble * 4 - bh * 0.9, bw * 0.32, wobble * 4 - bh * 0.88, bw * 0.32, wobble * 4 - bh / 2);
  ctx.fillStyle = def.fin;
  ctx.globalAlpha = 0.7;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 腹鳍
  ctx.beginPath();
  ctx.moveTo(bw * 0.05, wobble * 4 + bh / 2);
  ctx.bezierCurveTo(bw * 0.15, wobble * 4 + bh * 0.78, bw * 0.28, wobble * 4 + bh * 0.76, bw * 0.22, wobble * 4 + bh / 2);
  ctx.fillStyle = def.fin;
  ctx.globalAlpha = 0.7;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 眼白
  const ex = bw * 0.26, ey = wobble * 4 - bh * 0.07, er = Math.min(w, h) * 0.09;
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.shadowBlur = 0;
  ctx.fill();

  // 瞳孔
  ctx.beginPath();
  ctx.arc(ex + 1.5, ey + 1, er * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = def.eye;
  ctx.fill();

  // 眼神光
  ctx.beginPath();
  ctx.arc(ex + 2.5, ey - 1.5, er * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();

  ctx.shadowBlur = 0;
}

function drawFish(ctx, fish, dt) {
  const def = fish.def;
  const { w, h } = fish.def.size;

  fish.glowPulse  += dt * 1.8;
  fish.wobblePhase += dt * 3.5;
  fish.wobble      = Math.sin(fish.wobblePhase) * 0.07;

  // 转向动画：挤压→翻转→恢复，避免纸片感
  if (fish.facing !== fish.targetFacing) {
    fish.flipT += dt * 6;
    if (fish.flipT >= 1) {
      fish.flipT  = 1;
      fish.facing = fish.targetFacing;
    }
  }

  ctx.save();
  ctx.translate(fish.x, fish.y);

  let sx = fish.facing;
  let sy = 1;
  if (fish.facing !== fish.targetFacing) {
    const squeeze = Math.sin(fish.flipT * Math.PI);
    sx = fish.facing * (1 - squeeze * 0.55);
    sy = 1 + squeeze * 0.22;
  }
  ctx.scale(sx, sy);

  // 优先使用用户图片
  const src = ASSETS.fish[`fish_${fish.type}`];
  if (imgReady(src)) {
    ctx.shadowColor = def.glow;
    ctx.shadowBlur  = 10 + Math.sin(fish.glowPulse) * 4;
    ctx.translate(0, fish.wobble * h * 0.35);
    ctx.drawImage(_imgs[src], -w / 2, -h / 2, w, h);
    ctx.shadowBlur = 0;
  } else {
    drawFishShape(ctx, def, w, h, fish.wobble, fish.glowPulse);
  }

  ctx.restore();
}

/* ============================================
   TANK SCENE
   ============================================ */
class TankScene {
  constructor(canvas, gs) {
    this.canvas = canvas;
    this.ctx    = canvas.getContext('2d');
    this.gs     = gs;
    this.t      = 0;

    // 环境气泡
    this.bubbles    = [];
    this.lastBubble = 0;

    // 光柱（5条）
    this.rays = Array.from({ length: 5 }, (_, i) => ({
      x:     (i + 0.5) / 5 * canvas.width + (Math.random() - 0.5) * 50,
      w:     18 + Math.random() * 28,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.035 + Math.random() * 0.03,
    }));
  }

  _spawnBubble() {
    this.bubbles.push({
      x:     50 + Math.random() * (this.canvas.width - 100),
      y:     this.canvas.height - 10,
      r:     2 + Math.random() * 4,
      vy:    0.6 + Math.random() * 0.5,
      drift: 0.6 + Math.random() * 1.2,
      alpha: 0,
    });
  }

  update(dt) {
    this.t += dt;

    // 气泡生成
    if (this.t - this.lastBubble > 0.8 + Math.random() * 1.4) {
      this.lastBubble = this.t;
      this._spawnBubble();
    }
    this.bubbles = this.bubbles.filter(b => b.y > -20);
    for (const b of this.bubbles) {
      b.y    -= b.vy * dt * 60;
      b.x    += Math.sin(this.t * b.drift) * 0.35;
      b.alpha = Math.min(1, b.alpha + dt * 1.5);
    }

    // 鱼运动
    const W = this.canvas.width, H = this.canvas.height;
    for (const f of this.gs.tankFish) {
      f.phase += dt;
      f.y      = f.baseY + Math.sin(f.phase * 0.85 + f.id * 0.7) * 22;
      f.x     += f.vx * dt * 60;

      const m = 75;
      if (f.x < m && f.vx < 0) { f.vx = Math.abs(f.vx); f.targetFacing = 1;  f.flipT = 0; }
      if (f.x > W - m && f.vx > 0) { f.vx = -Math.abs(f.vx); f.targetFacing = -1; f.flipT = 0; }

      // 偶尔垂直漂移
      if (Math.random() < dt * 0.25) {
        f.baseY += (Math.random() - 0.5) * 28;
        f.baseY  = Math.max(65, Math.min(H - 85, f.baseY));
      }
    }
  }

  render(dt) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    this.update(dt);

    // 背景
    const bgSrc = ASSETS.backgrounds.tank_bg_1;
    if (imgReady(bgSrc)) {
      ctx.drawImage(_imgs[bgSrc], 0, 0, W, H);
    } else {
      // 程序生成背景
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0,   '#091b30');
      g.addColorStop(0.4, '#16486e');
      g.addColorStop(1,   '#091b30');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // 焦散纹（caustics）
      ctx.globalAlpha = 0.045;
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
        const cx = (i + 0.5) * W / 7 + Math.sin(this.t * 0.6 + i + j) * 18;
        const cy = (j + 0.5) * H / 4 + Math.cos(this.t * 0.4 + i) * 14;
        ctx.beginPath();
        ctx.arc(cx, cy, 22 + Math.sin(this.t + i * j) * 8, 0, Math.PI * 2);
        ctx.strokeStyle = '#4fc3c7';
        ctx.lineWidth   = 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 光柱
    for (const ray of this.rays) {
      const rx  = ray.x + Math.sin(this.t * 0.28 + ray.phase) * 18;
      const rg  = ctx.createLinearGradient(rx, 0, rx + ray.w * 0.4, H);
      const a   = ray.alpha + Math.sin(this.t * 0.5 + ray.phase) * 0.008;
      rg.addColorStop(0, `rgba(180,225,255,${a})`);
      rg.addColorStop(1, 'rgba(180,225,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(rx - ray.w / 2,     0);
      ctx.lineTo(rx + ray.w / 2,     0);
      ctx.lineTo(rx + ray.w * 1.6,   H);
      ctx.lineTo(rx - ray.w * 0.4,   H);
      ctx.fill();
    }

    // 绘制鱼
    for (const f of this.gs.tankFish) drawFish(ctx, f, dt);

    // 气泡
    for (const b of this.bubbles) {
      ctx.globalAlpha = b.alpha * 0.65;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(180,230,255,0.8)';
      ctx.lineWidth   = 0.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 前景叠层
    const ovSrc = ASSETS.backgrounds.tank_overlay_1;
    if (imgReady(ovSrc)) ctx.drawImage(_imgs[ovSrc], 0, 0, W, H);

    // 玻璃边缘反光
    const gr = ctx.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0,   'rgba(255,255,255,0.05)');
    gr.addColorStop(0.08,'rgba(255,255,255,0)');
    gr.addColorStop(0.92,'rgba(255,255,255,0)');
    gr.addColorStop(1,   'rgba(255,255,255,0.05)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
  }
}

/* ============================================
   FISHING SCENE
   按住蓄力 → 松手发射泡泡 → 套中鱼
   ============================================ */
class FishingScene {
  constructor(canvas, gs) {
    this.canvas    = canvas;
    this.ctx       = canvas.getContext('2d');
    this.gs        = gs;
    this.t         = 0;
    this.active    = false;

    // 泡泡系统
    this.charging    = false;
    this.chargeStart = 0;
    this.chargeX     = canvas.width / 2;
    this.bubbles     = [];  // 已发射的泡泡

    // 野生鱼
    this.wildFish   = [];
    this.lastSpawn  = 0;

    // 粒子特效
    this.particles  = [];

    // 海底装饰（程序生成，固定一次）
    this.seabed = Array.from({ length: 22 }, () => ({
      x: Math.random() * canvas.width,
      y: canvas.height - 18 - Math.random() * 28,
      r: 1.5 + Math.random() * 4,
      c: ['#a8dadc','#457b9d','#e76f51','#95d5b2','#c77dff'][Math.floor(Math.random() * 5)],
    }));

    this._bindInput();
  }

  _bindInput() {
    const c = this.canvas;
    const getX = e => {
      const r = c.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      return (cx - r.left) * (c.width / r.width);
    };

    c.addEventListener('mousedown', e => {
      if (!this.active) return;
      this.charging = true; this.chargeStart = Date.now(); this.chargeX = getX(e);
    });
    c.addEventListener('mousemove', e => {
      if (this.charging && this.active) this.chargeX = getX(e);
    });
    c.addEventListener('mouseup',    e => { if (this.active && this.charging) this._launch(); });
    c.addEventListener('mouseleave', e => { if (this.active && this.charging) this._launch(); });
    c.addEventListener('touchstart', e => {
      if (!this.active) return; e.preventDefault();
      this.charging = true; this.chargeStart = Date.now(); this.chargeX = getX(e);
    }, { passive: false });
    c.addEventListener('touchmove',  e => {
      if (this.charging && this.active) { e.preventDefault(); this.chargeX = getX(e); }
    }, { passive: false });
    c.addEventListener('touchend',   e => { if (this.active && this.charging) { e.preventDefault(); this._launch(); } }, { passive: false });
  }

  _launch() {
    const chargeS = Math.min((Date.now() - this.chargeStart) / 1000, 3);
    const r       = 18 + chargeS * 22;   // 18~84px
    const speed   = 210 + (1 - chargeS / 3) * 90;
    this.bubbles.push({
      x: this.chargeX, y: this.canvas.height - 48,
      r, vy: -speed, life: 0, maxLife: 3.5,
      caught: null, catchAnim: 0,
    });
    this.charging = false;
  }

  _spawnWild() {
    // 按 catchRate 加权随机
    const pool = Object.values(FISH_TYPES).filter(f => f.catchable);
    const total = pool.reduce((s, f) => s + f.catchRate, 0);
    let r = Math.random() * total;
    let def = pool[0];
    for (const f of pool) { r -= f.catchRate; if (r <= 0) { def = f; break; } }

    const fromRight = Math.random() > 0.5;
    const f = new Fish(def.id, 'wild');
    f.x           = fromRight ? this.canvas.width + 60 : -60;
    f.y           = 70 + Math.random() * (this.canvas.height - 180);
    f.baseY       = f.y;
    f.vx          = (fromRight ? -1 : 1) * def.speed * 1.3;
    f.facing      = fromRight ? -1 : 1;
    f.targetFacing = f.facing;
    this.wildFish.push(f);
  }

  _catchParticles(x, y, color) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * (55 + Math.random() * 90),
        vy: Math.sin(a) * (55 + Math.random() * 90) - 70,
        c: color, r: 2 + Math.random() * 2.5,
        life: 0.5 + Math.random() * 0.4, maxLife: 1, alpha: 1,
      });
    }
  }

  _onCatch(bubble) {
    const fish = bubble.caught;
    this.wildFish = this.wildFish.filter(f => f !== fish);

    if (this.gs.basket.length < 8) {
      fish.scene = 'basket';
      this.gs.basket.push(fish);
      this.gs.addCollection(fish.type);
      this.gs.stats.caught++;
      const unlocked = this.gs.checkAchievements();
      Game.notify(`捕获了 ${fish.def.name}！`, 'success');
      unlocked.forEach((a, i) =>
        setTimeout(() => Game.notify(`🏆 成就解锁：${a}`, 'achievement'), 600 + i * 400)
      );
    } else {
      Game.notify('鱼篮已满！先放入鱼缸吧', 'warning');
    }
    UIManager.updateHUD();
  }

  update(dt) {
    this.t += dt;

    // 野生鱼生成
    if (this.t - this.lastSpawn > 2.2 + Math.random() * 2.8 && this.wildFish.length < 6) {
      this.lastSpawn = this.t;
      this._spawnWild();
    }

    // 野生鱼移动
    this.wildFish = this.wildFish.filter(f =>
      f.captured || (f.x > -160 && f.x < this.canvas.width + 160)
    );
    for (const f of this.wildFish) {
      if (f.captured) continue;
      f.phase += dt;
      f.y = f.baseY + Math.sin(f.phase * 1.1 + f.id) * 14;
      f.x += f.vx * dt * 60;
    }

    // 泡泡物理 & 碰撞
    const done = [];
    for (const b of this.bubbles) {
      b.life += dt;

      if (b.caught) {
        // 带鱼上浮
        b.y += b.vy * dt;
        b.vy = Math.max(b.vy - 15 * dt, -160);
        if (b.y < -b.r * 2) { this._onCatch(b); done.push(b); }
      } else {
        b.y += b.vy * dt;
        b.vy = Math.min(b.vy + 25 * dt, 0); // 微微减速

        // 碰撞检测
        for (const f of this.wildFish) {
          if (f.captured) continue;
          const dx = f.x - b.x, dy = f.y - b.y;
          if (Math.sqrt(dx * dx + dy * dy) < b.r + f.def.size.w * 0.28) {
            f.captured = true;
            b.caught   = f;
            b.vy       = -130;
            this._catchParticles(f.x, f.y, f.def.body);
            break;
          }
        }
        if (b.y < -b.r * 2 || b.life > b.maxLife) done.push(b);
      }
    }
    this.bubbles = this.bubbles.filter(b => !done.includes(b));

    // 粒子
    this.particles = this.particles.filter(p => p.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 95 * dt;
      p.life -= dt;
      p.alpha = p.life / p.maxLife;
    }
  }

  _drawBubble(ctx, b, dt) {
    ctx.save();
    ctx.translate(b.x, b.y);

    // 被捕鱼在泡内
    if (b.caught) {
      const f = b.caught;
      const scale = Math.min(b.r * 1.4 / f.def.size.w, b.r * 1.4 / f.def.size.h);
      ctx.save();
      ctx.scale(scale * f.facing, scale);
      drawFishShape(ctx, f.def, f.def.size.w, f.def.size.h, 0, f.glowPulse);
      ctx.restore();
    }

    // 泡泡本体
    const bg = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
    bg.addColorStop(0,   'rgba(210,240,255,0.22)');
    bg.addColorStop(0.5, 'rgba(140,210,255,0.08)');
    bg.addColorStop(1,   'rgba(90,170,255,0.04)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = 'rgba(170,225,255,0.65)';
    ctx.lineWidth   = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.stroke();

    // 高光
    ctx.beginPath();
    ctx.arc(-b.r * 0.36, -b.r * 0.36, b.r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();

    ctx.restore();
  }

  render(dt) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    this.update(dt);

    // 背景
    const bgSrc = ASSETS.backgrounds.fishing_bg_1;
    if (imgReady(bgSrc)) {
      ctx.drawImage(_imgs[bgSrc], 0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0,   '#0b3358');
      g.addColorStop(0.55,'#1a6b8a');
      g.addColorStop(1,   '#0b2235');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // 水面波纹
      ctx.globalAlpha = 0.055;
      for (let i = 0; i < 14; i++) {
        const y   = ((i * 32 + this.t * 14) % (H + 20)) - 10;
        const xo  = Math.sin(this.t * 0.5 + i) * 28;
        ctx.beginPath();
        ctx.moveTo(0, y + xo);
        ctx.bezierCurveTo(W * 0.3, y + xo - 8, W * 0.7, y + xo + 8, W, y + xo);
        ctx.strokeStyle = '#a8dadc'; ctx.lineWidth = 1.4; ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 海底
      const fg = ctx.createLinearGradient(0, H - 58, 0, H);
      fg.addColorStop(0, '#152d45'); fg.addColorStop(1, '#08141f');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(0, H - 48);
      for (let x = 0; x <= W; x += 28)
        ctx.lineTo(x, H - 48 + Math.sin(x * 0.045) * 10);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();

      // 装饰物
      for (const s of this.seabed) {
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.c; ctx.globalAlpha = 0.65; ctx.fill(); ctx.globalAlpha = 1;
      }
    }

    // 野生鱼
    for (const f of this.wildFish) { if (!f.captured) drawFish(ctx, f, dt); }

    // 发射的泡泡
    for (const b of this.bubbles) this._drawBubble(ctx, b, dt);

    // 蓄力显示（底部）
    if (this.charging) {
      const secs = Math.min((Date.now() - this.chargeStart) / 1000, 3);
      const r    = 12 + secs * 22;
      const cx   = this.chargeX, cy = H - 46;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(170,225,255,${0.4 + secs * 0.2})`;
      ctx.lineWidth   = 2; ctx.stroke();
      ctx.fillStyle   = `rgba(140,210,255,${0.08 + secs * 0.08})`; ctx.fill();
      // 进度弧
      ctx.beginPath();
      ctx.arc(cx, cy, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (secs / 3));
      ctx.strokeStyle = 'rgba(100,200,255,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
    }

    // 粒子
    for (const p of this.particles) {
      ctx.globalAlpha = p.alpha;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.c; ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

/* ============================================
   UI MANAGER  —— 菜单、浮窗面板
   ============================================ */
const UIManager = {
  active: null,

  init() {
    document.querySelectorAll('.menu-btn').forEach(btn =>
      btn.addEventListener('click', () => this.toggle(btn.dataset.panel))
    );
    document.getElementById('panel-backdrop').addEventListener('click', () => this.closePanel());

    document.querySelectorAll('.scene-tab').forEach(tab =>
      tab.addEventListener('click', () => {
        document.querySelectorAll('.scene-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        Game.switchScene(tab.dataset.scene);
      })
    );
  },

  toggle(id)  { this.active === id ? this.closePanel() : this.openPanel(id); },

  openPanel(id) {
    this.closePanel();
    const el = document.getElementById(`panel-${id}`);
    if (!el) return;
    this.active = id;
    document.getElementById('panel-backdrop').classList.remove('hidden');
    el.classList.remove('hidden');
    requestAnimationFrame(() => el.classList.add('panel-open'));
    document.querySelector(`[data-panel="${id}"]`)?.classList.add('active');
    this.refresh(id);
  },

  closePanel() {
    if (!this.active) return;
    const el = document.getElementById(`panel-${this.active}`);
    el?.classList.remove('panel-open');
    el?.classList.add('hidden');
    document.getElementById('panel-backdrop').classList.add('hidden');
    document.querySelectorAll('.menu-btn').forEach(b => b.classList.remove('active'));
    this.active = null;
  },

  refresh(id) {
    const gs = Game.state;
    if (!gs) return;
    ({ basket: () => this._basket(gs), breed: () => this._breed(gs),
       codex: () => this._codex(gs),   save:  () => this._save(gs),
       settings: () => this._settings(gs) })[id]?.();
  },

  _content(id) { return document.querySelector(`#panel-${id} .panel-content`); },

  _fishIcon(typeId) {
    const def = FISH_TYPES[typeId];
    const src = ASSETS.fish[`fish_${typeId}`];
    if (imgReady(src))
      return `<img src="${src}" style="width:40px;height:32px;object-fit:contain;">`;
    return `<div style="width:40px;height:32px;border-radius:6px;background:${def.body};box-shadow:0 0 8px ${def.glow}"></div>`;
  },

  _basket(gs) {
    const el = this._content('basket');
    if (!gs.basket.length) {
      el.innerHTML = `<div class="empty-state">鱼篮是空的<br><small>去捕捞场景捕鱼吧</small></div>`; return;
    }
    el.innerHTML = gs.basket.map((f, i) => `
      <div class="basket-fish">
        <div class="fish-icon" style="box-shadow:0 0 10px ${f.def.glow}">${this._fishIcon(f.type)}</div>
        <div class="fish-info">
          <div class="fish-name">${f.def.name}</div>
          <div class="fish-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">● ${f.def.rarity}</div>
        </div>
        <div class="fish-actions">
          <button class="btn-small" onclick="Game.toTank(${i})">放入鱼缸</button>
          <button class="btn-small btn-secondary" onclick="Game.release(${i})">放生</button>
        </div>
      </div>`).join('');
  },

  _selectedBreed: { a: null, b: null },

  selectBreed(col, idx) {
    this._selectedBreed[col] = idx;
    document.querySelectorAll(`[data-bcol="${col}"]`).forEach(e => e.classList.remove('selected'));
    document.querySelector(`[data-bcol="${col}"][data-bidx="${idx}"]`)?.classList.add('selected');
  },

  _breed(gs) {
    const el = this._content('breed');
    let html = '';

    // 繁育中进度
    if (gs.breedQueue.length) {
      html += '<div class="breed-active-header">繁育中</div>';
      html += gs.breedQueue.map(b => {
        const p = Math.min((Date.now() - b.startTime) / b.duration, 1);
        const remain = Math.max(0, Math.ceil((b.duration - (Date.now() - b.startTime)) / 1000));
        return `<div class="breed-progress-item">
          <span>${b.fishA.def.name} × ${b.fishB.def.name}</span>
          <div class="progress-bar"><div class="progress-fill" style="width:${p*100}%"></div></div>
          <span style="font-size:10px;color:var(--text-dim)">${remain}s</span>
        </div>`;
      }).join('');
    }

    if (gs.tankFish.length < 2) {
      html += `<div class="empty-state">需要至少 2 条鱼在鱼缸里<br><small>去捕捞吧！</small></div>`;
    } else {
      html += '<div class="breed-header">选择两条鱼繁育</div>';
      html += '<div class="breed-select">';
      ['a','b'].forEach(col => {
        html += `<div class="breed-col">
          <div class="breed-col-title">鱼 ${col.toUpperCase()}</div>`;
        html += gs.tankFish.map((f, i) => `
          <div class="breed-fish-option" data-bcol="${col}" data-bidx="${i}"
               onclick="UIManager.selectBreed('${col}',${i})">
            <span class="bf-name">${f.def.name}</span>
            <span class="bf-rarity" style="color:${RARITY_COLORS[f.def.rarity]}">●</span>
          </div>`).join('');
        html += '</div>';
        if (col === 'a') html += '<div class="breed-divider">×</div>';
      });
      html += '</div><button class="btn-breed" onclick="Game.breed()">开始繁育</button>';
    }
    el.innerHTML = html;
  },

  _codex(gs) {
    const el = this._content('codex');
    const total = Object.keys(FISH_TYPES).length;
    const found = Object.keys(gs.collection).length;
    let html = `<div class="codex-header">图鉴完成度 ${found} / ${total}</div><div class="codex-grid">`;
    for (const [id, def] of Object.entries(FISH_TYPES)) {
      const got = !!gs.collection[id];
      html += `<div class="codex-item ${got ? '' : 'locked'}" title="${got ? def.desc : '???'}">
        <div class="codex-icon" style="${got ? `box-shadow:0 0 8px ${def.glow}` : ''}">
          ${got ? this._fishIcon(id) : '?'}
        </div>
        <div class="codex-name">${got ? def.name : '???'}</div>
        <div class="codex-rarity" style="color:${got ? RARITY_COLORS[def.rarity] : '#333'}">
          ● ${got ? def.rarity : ''}
        </div>
        ${gs.collection[id] ? `<div class="codex-count">×${gs.collection[id]}</div>` : ''}
      </div>`;
    }
    html += '</div>';
    el.innerHTML = html;
  },

  _save(gs) {
    const el = this._content('save');
    const saves = SaveSystem.getAll();
    let html = '';
    for (let i = 1; i <= 3; i++) {
      const s = saves[i];
      if (s) {
        html += `<div class="save-slot filled">
          <div class="save-info">
            <div class="save-name">${s.name}</div>
            <div class="save-date">${s.date}</div>
            <div class="save-stats">🐟 ${s.data.tankFish.length} 条 · 图鉴 ${Object.keys(s.data.collection).length}/${Object.keys(FISH_TYPES).length}</div>
          </div>
          <div class="save-actions">
            <button class="btn-small" onclick="Game.loadSave(${i})">读取</button>
            <button class="btn-small btn-danger" onclick="Game.delSave(${i})">删除</button>
          </div>
        </div>`;
      } else {
        html += `<div class="save-slot empty">
          <div class="save-empty-label">— 空档位 ${i} —</div>
          <button class="btn-small" onclick="Game.save(${i})">存入此档</button>
        </div>`;
      }
    }
    html += `<div class="save-manual">
      <input type="text" id="save-name-input" placeholder="自定义存档名称…" maxlength="20" class="save-input">
      <div class="save-slot-buttons">
        ${[1,2,3].map(i=>`<button class="btn-small" onclick="Game.saveNamed(${i})">存档 ${i}</button>`).join('')}
      </div>
    </div>`;
    el.innerHTML = html;
  },

  _settings(gs) {
    const el = this._content('settings');
    el.innerHTML = `
    <div class="settings-section">
      <div class="settings-title">主题包</div>
      <div class="theme-list">
        <div class="theme-item active"><div class="theme-preview default-theme"></div><div class="theme-name">默认深海</div></div>
        <div class="theme-item locked"><div class="theme-preview retro-theme">🔒</div><div class="theme-name">怀旧复古</div><div class="theme-badge">即将推出</div></div>
        <div class="theme-item locked"><div class="theme-preview oil-theme">🔒</div><div class="theme-name">油画风格</div><div class="theme-badge">即将推出</div></div>
      </div>
    </div>
    <div class="settings-section">
      <div class="settings-title">成就</div>
      <div class="achievements-list">
        ${Object.values(gs.achievements).map(a =>
          `<div class="achievement-item">🏆 ${a.name}<small> ${a.date}</small></div>`
        ).join('') || '<div class="empty-state" style="padding:8px">暂无成就</div>'}
      </div>
    </div>
    <div class="settings-section">
      <div class="settings-title">统计</div>
      <div class="stats-list">
        <div>捕捞次数：${gs.stats.caught}</div>
        <div>繁育次数：${gs.stats.bred}</div>
        <div>放生次数：${gs.stats.released}</div>
      </div>
    </div>`;
  },

  updateHUD() {
    const gs = Game.state;
    if (!gs) return;
    document.getElementById('hud-fish-count').textContent   = gs.tankFish.length;
    document.getElementById('hud-basket-count').textContent = gs.basket.length;
    document.getElementById('hud-collection').textContent   =
      `${Object.keys(gs.collection).length}/${Object.keys(FISH_TYPES).length}`;
  },
};

/* ============================================
   MAIN GAME CONTROLLER
   ============================================ */
const Game = {
  canvas: null, ctx: null,
  state:  null,
  tank:   null, fishing: null,
  scene:  'tank',
  raf:    null,
  last:   0,

  init() {
    this.canvas        = document.getElementById('game-canvas');
    this.canvas.width  = 700;
    this.canvas.height = 420;
    this.ctx           = this.canvas.getContext('2d');

    // 把 canvas 移到 viewport 里
    document.getElementById('viewport').appendChild(this.canvas);

    preloadAll();
    UIManager.init();
    this._showTitle();
  },

  _showTitle() {
    document.getElementById('title-screen').classList.remove('hidden');
    document.getElementById('game-shell').classList.add('hidden');
    _initTitleSlots();
    _runTitleAnim(this.canvas, this.ctx);
  },

  newGame() {
    _stopTitleAnim();
    this.state = new GameState();
    this._addToTankQuiet(1);
    this._addToTankQuiet(2);
    this._startGame();
  },

  loadSave(slotId) {
    const sv = SaveSystem.load(slotId);
    if (!sv) { this.notify('存档不存在', 'error'); return; }
    _stopTitleAnim();

    _fishId = 0;
    this.state = new GameState();
    const d = sv.data;
    this.state.tankFish    = d.tankFish.map(f => { const fi = new Fish(f.type); fi.age = f.age || 0; return fi; });
    this.state.basket      = d.basket.map(f => new Fish(f.type, 'basket'));
    this.state.collection  = d.collection  || {};
    this.state.achievements= d.achievements|| {};
    this.state.stats       = d.stats       || { caught:0, bred:0, released:0 };
    this.state.coins       = d.coins       || 0;
    // 恢复繁育队列（重新计时）
    this.state.breedQueue = (d.breedQueue || []).map(b => ({
      fishA: new Fish(b.typeA), fishB: new Fish(b.typeB),
      resultType: b.resultType,
      startTime:  b.startTime,
      duration:   b.duration,
    }));

    this._startGame();
    UIManager.closePanel();
    this.notify(`已读取存档：${sv.name}`, 'success');
  },

  save(slotId) {
    SaveSystem.save(slotId, `存档${slotId}`, this.state);
    UIManager.refresh('save');
    this.notify(`已存入档位 ${slotId}`, 'success');
  },

  saveNamed(slotId) {
    const name = document.getElementById('save-name-input')?.value.trim() || `存档${slotId}`;
    SaveSystem.save(slotId, name, this.state);
    UIManager.refresh('save');
    this.notify(`已存档：${name}`, 'success');
  },

  delSave(slotId) {
    SaveSystem.delete(slotId);
    UIManager.refresh('save');
    this.notify(`档位 ${slotId} 已删除`, 'info');
  },

  _startGame() {
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('game-shell').classList.remove('hidden');

    this.tank    = new TankScene(this.canvas, this.state);
    this.fishing = new FishingScene(this.canvas, this.state);
    this.fishing.active = false;
    this.tank.active    = true;
    this.scene          = 'tank';

    document.getElementById('game-shell').dataset.scene = 'tank';
    UIManager.updateHUD();

    // 繁育检查定时器
    setInterval(() => {
      this._checkBreed();
      UIManager.updateHUD();
      if (UIManager.active === 'breed') UIManager.refresh('breed');
    }, 1000);

    this.last = performance.now();
    this._loop();
  },

  _loop() {
    this.raf = requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const dt  = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.scene === 'tank')    this.tank.render(dt);
    else                          this.fishing.render(dt);
  },

  switchScene(s) {
    this.scene = s;
    this.tank.active    = s === 'tank';
    this.fishing.active = s === 'fishing';
    document.getElementById('game-shell').dataset.scene = s;
    UIManager.closePanel();

    // 捕鱼提示
    const hint = document.getElementById('fishing-hint');
    if (s === 'fishing') {
      hint.classList.remove('hidden');
      setTimeout(() => hint.classList.add('hidden'), 4200);
    }
  },

  // 静默添加到鱼缸（初始化用）
  _addToTankQuiet(typeId) {
    const f = new Fish(typeId);
    f.x = 120 + Math.random() * 480;
    f.baseY = 100 + Math.random() * 220;
    f.y = f.baseY;
    this.state.tankFish.push(f);
    this.state.addCollection(typeId);
  },

  toTank(basketIdx) {
    const f = this.state.basket[basketIdx];
    if (!f) return;
    if (this.state.tankFish.length >= 12) { this.notify('鱼缸已满！', 'warning'); return; }
    const fish = new Fish(f.type);
    fish.x = 120 + Math.random() * 480;
    fish.baseY = 100 + Math.random() * 220;
    fish.y = fish.baseY;
    this.state.tankFish.push(fish);
    this.state.basket.splice(basketIdx, 1);
    this.notify(`${f.def.name} 放入鱼缸！`, 'success');
    UIManager.refresh('basket');
    UIManager.updateHUD();
  },

  release(basketIdx) {
    const f = this.state.basket[basketIdx];
    if (!f) return;
    this.state.basket.splice(basketIdx, 1);
    this.state.stats.released++;
    this.notify(`${f.def.name} 被放生了`, 'info');
    UIManager.refresh('basket');
    UIManager.updateHUD();
  },

  breed() {
    const { a, b } = UIManager._selectedBreed;
    if (a === null || b === null) { this.notify('请各选一条鱼', 'warning'); return; }
    if (a === b)                  { this.notify('请选不同的鱼', 'warning'); return; }
    const fA = this.state.tankFish[a], fB = this.state.tankFish[b];
    if (!fA || !fB) return;
    const result   = getBreedResult(fA.type, fB.type);
    const duration = 30000 + Math.random() * 30000;
    this.state.breedQueue.push({ fishA: fA, fishB: fB, resultType: result, startTime: Date.now(), duration });
    UIManager._selectedBreed = { a: null, b: null };
    UIManager.refresh('breed');
    this.notify(`开始繁育：${fA.def.name} × ${fB.def.name}`, 'success');
  },

  _checkBreed() {
    const done = this.state.breedQueue.filter(b => Date.now() - b.startTime >= b.duration);
    for (const b of done) {
      this.state.breedQueue = this.state.breedQueue.filter(x => x !== b);
      const baby = new Fish(b.resultType, 'basket');
      this.state.basket.push(baby);
      this.state.addCollection(b.resultType);
      this.state.stats.bred++;
      const unlocked = this.state.checkAchievements();
      this.notify(`🐣 繁育成功！获得 ${FISH_TYPES[b.resultType].name}`, 'achievement');
      unlocked.forEach((a, i) =>
        setTimeout(() => this.notify(`🏆 成就：${a}`, 'achievement'), 500 + i * 400)
      );
    }
  },

  notify(msg, type = 'info') {
    const area = document.getElementById('notification-area');
    const el   = document.createElement('div');
    el.className = `notification notification-${type}`;
    el.textContent = msg;
    area.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, 2600);
  },
};

/* ============================================
   GAME STATE
   ============================================ */
class GameState {
  constructor() {
    this.tankFish    = [];
    this.basket      = [];
    this.collection  = {};
    this.achievements = {};
    this.stats       = { caught: 0, bred: 0, released: 0 };
    this.coins       = 0;
    this.breedQueue  = [];
  }

  addCollection(typeId) {
    this.collection[typeId] = (this.collection[typeId] || 0) + 1;
  }

  checkAchievements() {
    const defs = [
      { id:'first_catch',   name:'初次捕获',     ok: () => this.stats.caught >= 1 },
      { id:'catch_10',      name:'捕捞达人',      ok: () => this.stats.caught >= 10 },
      { id:'collector_5',   name:'小小收藏家',    ok: () => Object.keys(this.collection).length >= 5 },
      { id:'collector_all', name:'图鉴完成者',    ok: () => Object.keys(this.collection).length >= Object.keys(FISH_TYPES).length },
      { id:'first_breed',   name:'繁育初体验',    ok: () => this.stats.bred >= 1 },
      { id:'tank_full',     name:'满缸欢腾',      ok: () => this.tankFish.length >= 8 },
      { id:'legend',        name:'传说之主',      ok: () => !!this.collection[8] },
    ];
    const unlocked = [];
    for (const d of defs) {
      if (!this.achievements[d.id] && d.ok()) {
        this.achievements[d.id] = { name: d.name, date: new Date().toLocaleString('zh-CN') };
        unlocked.push(d.name);
      }
    }
    return unlocked;
  }
}

/* ============================================
   TITLE SCREEN ANIMATION
   ============================================ */
let _titleRaf = null;

function _initTitleSlots() {
  const saves = SaveSystem.getAll();
  const el    = document.getElementById('title-save-slots');
  let html = '';
  for (let i = 1; i <= 3; i++) {
    const s = saves[i];
    if (s) {
      html += `<div class="title-slot filled" onclick="Game.loadSave(${i})">
        <div class="ts-slot-num">SLOT ${i}</div>
        <div class="ts-name">${s.name}</div>
        <div class="ts-date">${s.date}</div>
        <div class="ts-stats">🐟${s.data.tankFish.length} · 图鉴${Object.keys(s.data.collection).length}/${Object.keys(FISH_TYPES).length}</div>
      </div>`;
    } else {
      html += `<div class="title-slot empty" onclick="Game.newGame()">
        <div class="ts-slot-num">SLOT ${i}</div>
        <div class="ts-new">— 新游戏 —</div>
      </div>`;
    }
  }
  el.innerHTML = html;
}

function _runTitleAnim(canvas, ctx) {
  // 标题画面背景：几条鱼游弋
  const fish = Array.from({ length: 6 }, () => {
    const typeId = Math.ceil(Math.random() * 7);
    const f = new Fish(typeId);
    f.x = Math.random() * canvas.width;
    f.y = 60 + Math.random() * (canvas.height - 120);
    f.baseY = f.y;
    f.vx  *= 0.7;
    return f;
  });

  let t = 0, last = performance.now();

  function frame() {
    const now = performance.now();
    const dt  = Math.min((now - last) / 1000, 0.05);
    last = now; t += dt;

    const W = canvas.width, H = canvas.height;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#030810'); g.addColorStop(0.5, '#081525'); g.addColorStop(1, '#030810');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // 微粒点
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 28; i++) {
      const px = (i * 73 + t * 6) % W;
      const py = (i * 41 + Math.sin(t * 0.3 + i) * 18) % H;
      ctx.beginPath(); ctx.arc(px, py, 1, 0, Math.PI * 2);
      ctx.fillStyle = '#4fc3c7'; ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const f of fish) {
      f.phase += dt;
      f.y = f.baseY + Math.sin(f.phase * 0.8 + f.id) * 18;
      f.x += f.vx * dt * 60;
      if (f.x < -80) f.x = W + 80;
      if (f.x > W + 80) f.x = -80;
      drawFish(ctx, f, dt);
    }

    _titleRaf = requestAnimationFrame(frame);
  }
  frame();
}

function _stopTitleAnim() {
  if (_titleRaf) { cancelAnimationFrame(_titleRaf); _titleRaf = null; }
}

/* ============================================
   BOOT
   ============================================ */
document.addEventListener('DOMContentLoaded', () => Game.init());

