// ============================================================
//  MainMenuScene — 标题主菜单  (横版 1280×720)
// ============================================================
class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }

  create() {
    const { width: W, height: H } = this.scale;
    this._drawBg(W, H);
    this._drawTitle(W, H);
    this._drawMenuButtons(W, H);
  }

  // ── Background ────────────────────────────────────────
  _drawBg(W, H) {
    // Sky gradient
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x020010, 0x020010, 0x0d0035, 0x1a0050, 1);
    sky.fillRect(0, 0, W, H);

    // Stars
    for (let i = 0; i < 200; i++) {
      const x = Phaser.Math.Between(0, W);
      const y = Phaser.Math.Between(0, H * 0.75);
      const r = Math.random() * 1.8 + 0.3;
      const s = this.add.circle(x, y, r, 0xffffff, Math.random() * 0.7 + 0.2);
      this.tweens.add({
        targets: s, alpha: { from: s.alpha, to: s.alpha * 0.2 },
        duration: Phaser.Math.Between(1000, 3500), yoyo: true, repeat: -1,
        delay: Phaser.Math.Between(0, 2500),
      });
    }

    // Large moon (right side)
    this.add.circle(W * 0.82, H * 0.18, 70, 0xfff8e0, 0.92);
    this.add.circle(W * 0.82 + 28, H * 0.18 - 14, 62, 0x0d0035, 1); // shadow crescent

    // Flowing qi particles
    for (let i = 0; i < 30; i++) {
      const p = this.add.circle(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(H * 0.4, H),
        Phaser.Math.Between(2, 6),
        Phaser.Utils.Array.GetRandom([0x88ffcc, 0xaaddff, 0xffcc88]),
        0.6
      );
      this.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-120, 120),
        y: p.y - Phaser.Math.Between(40, 140),
        alpha: { from: 0.6, to: 0 },
        duration: Phaser.Math.Between(2500, 5000),
        ease: 'Sine.easeInOut',
        repeat: -1, yoyo: false,
        delay: Phaser.Math.Between(0, 4000),
        onRepeat: (t) => { t.targets[0].x = Phaser.Math.Between(0, W); t.targets[0].y = Phaser.Math.Between(H*0.5, H); },
      });
    }

    // Mountain silhouettes
    const mtns = this.add.graphics();
    // back mountains
    mtns.fillStyle(0x080020, 0.9);
    for (let i = 0; i < 8; i++) {
      const bx = i * 180 - 40;
      const bh = Phaser.Math.Between(140, 260);
      mtns.fillTriangle(bx, H, bx + 130, H - bh, bx + 260, H);
    }
    // front trees
    mtns.fillStyle(0x030010, 1);
    for (let x = -20; x < W + 20; x += 44) {
      const th = Phaser.Math.Between(70, 160);
      mtns.fillTriangle(x, H, x + 22, H - th, x + 44, H);
    }

    // Ground glow
    const g2 = this.add.graphics();
    g2.fillGradientStyle(0x220055, 0x220055, 0, 0, 0.5, 0.5, 0, 0);
    g2.fillRect(0, H * 0.72, W, H * 0.28);

    // Decorative horizontal lines
    const deco = this.add.graphics();
    deco.lineStyle(1, 0xcc8800, 0.3);
    deco.lineBetween(0, H * 0.78, W, H * 0.78);
    deco.lineBetween(0, H * 0.80, W, H * 0.80);
  }

  _drawTitle(W, H) {
    // Side ornament lines
    const orn = this.add.graphics();
    orn.lineStyle(1, 0xcc8800, 0.5);
    orn.lineBetween(W * 0.05, H * 0.30, W * 0.30, H * 0.30);
    orn.lineBetween(W * 0.05, H * 0.32, W * 0.30, H * 0.32);
    orn.lineBetween(W * 0.70, H * 0.30, W * 0.95, H * 0.30);
    orn.lineBetween(W * 0.70, H * 0.32, W * 0.95, H * 0.32);

    // Main title
    const title = this.add.text(W / 2, H * 0.20, '仙缘问道', {
      fontFamily: '"ZCOOL XiaoWei","Noto Serif SC",serif',
      fontSize: '96px',
      fill: '#ffeebb',
      stroke: '#aa5500',
      strokeThickness: 5,
      shadow: { offsetX: 0, offsetY: 0, color: '#ffaa00', blur: 30, fill: true },
    }).setOrigin(0.5);

    // Subtitle
    this.add.text(W / 2, H * 0.38, '· 修仙  ·  探险  ·  恋爱  ·  后宫 ·', {
      fontFamily: 'serif', fontSize: '22px', fill: '#ddaa66', letterSpacing: 6,
    }).setOrigin(0.5);

    // Gentle float
    this.tweens.add({
      targets: title, y: H * 0.20 - 10,
      duration: 3000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
    });
  }

  _drawMenuButtons(W, H) {
    const items = [
      { label: '踏上仙途',  sub:'开始新游戏', action: () => this._startNewGame() },
      { label: '故地重游',  sub:'继续上次',   action: () => this._loadGame()    },
      { label: '游戏说明',  sub:'操作 / 玩法', action: () => this._showHelp()   },
    ];

    const total = items.length;
    const BW = 200, BH = 68, gap = 30;
    const startX = W / 2 - (total * BW + (total - 1) * gap) / 2;

    items.forEach((item, i) => {
      const cx = startX + i * (BW + gap) + BW / 2;
      const cy = H * 0.60;

      const btn = this.add.container(cx, cy);
      const bg  = this.add.graphics();
      const _draw = (hover) => {
        bg.clear();
        bg.fillStyle(hover ? 0x4a2000 : 0x1a0a00, 0.88);
        bg.fillRoundedRect(-BW/2, -BH/2, BW, BH, 12);
        bg.lineStyle(hover ? 2 : 1, hover ? 0xffcc33 : 0xaa7700);
        bg.strokeRoundedRect(-BW/2, -BH/2, BW, BH, 12);
      };
      _draw(false);

      const lbl = this.add.text(0, -8, item.label, {
        fontFamily: 'serif', fontSize: '26px', fill: '#ffd066',
      }).setOrigin(0.5);
      const sub = this.add.text(0, 18, item.sub, {
        fontFamily: 'serif', fontSize: '13px', fill: '#886644',
      }).setOrigin(0.5);

      btn.add([bg, lbl, sub]);
      btn.setSize(BW, BH).setInteractive({ cursor: 'pointer' });
      btn.on('pointerover',  () => { _draw(true);  lbl.setStyle({ fill: '#fff0aa' }); this.tweens.add({ targets: btn, y: cy - 4, duration: 80 }); });
      btn.on('pointerout',   () => { _draw(false); lbl.setStyle({ fill: '#ffd066' }); this.tweens.add({ targets: btn, y: cy,     duration: 80 }); });
      btn.on('pointerdown',  item.action);
    });

    // Version
    this.add.text(W - 10, H - 10, 'v0.1 Alpha', {
      fontFamily: 'monospace', fontSize: '12px', fill: '#443322',
    }).setOrigin(1, 1);

    // Controls hint
    this.add.text(W / 2, H * 0.76, '方向键 / WASD 移动    Space / E 交互    鼠标点击 寻路', {
      fontFamily: 'serif', fontSize: '14px', fill: '#665544', letterSpacing: 2,
    }).setOrigin(0.5);
  }

  _startNewGame() {
    GameState.reset();
    const raw  = window.prompt('请输入你的道号（最多6字）', '无名修士');
    const name = (raw || '无名修士').trim().substring(0, 6) || '无名修士';
    GameState.player.name = name;
    // WorldScene will launch UIScene internally
    this.scene.start('WorldScene');
  }

  _loadGame() {
    if (GameState.load(0)) {
      this.scene.start('WorldScene');
    } else {
      this._showMsg('暂无存档，请先开始新游戏');
    }
  }

  _showHelp() {
    const { width: W, height: H } = this.scale;
    const ov = this.add.rectangle(W/2, H/2, W, H, 0x000000, 0.72).setDepth(50).setInteractive();
    const pg = this.add.graphics().setDepth(51);
    pg.fillStyle(0x0d0500, 0.97); pg.fillRoundedRect(W/2-340, 60, 680, H-120, 14);
    pg.lineStyle(2, 0xcc8800); pg.strokeRoundedRect(W/2-340, 60, 680, H-120, 14);

    const cols = [
      ['─ 移动 ─', '方向键 / WASD', '键盘移动', '鼠标左键', '点击目标寻路', '靠近NPC', '自动出现交互提示',
       '', '─ 交互 ─', 'Space / E', '与NPC对话', '靠近怪物', '触发战斗'],
      ['─ 战斗 ─', '选择技能', '消耗灵力攻击', '使用道具', '回气丹等', '捕灵符', '捕捉灵宠',
       '逃跑', '60%概率成功', '', '─ 修仙 ─', '击败怪物', '积累修仙经验，突破境界'],
      ['─ 后宫 ─', '与女性NPC对话', '选择赠送礼物', '好感度+10~20', '好感≥80', '可邀请入宫',
       '入宫后好感≥80', '可诞育子嗣', '', '─ 灵宠 ─', '战斗中使用捕灵符', '敌人HP越低',
       '捕捉成功率越高'],
    ];

    const startX = W/2 - 300;
    cols.forEach((col, ci) => {
      col.forEach((line, li) => {
        const isHeader = line.startsWith('─');
        this.add.text(startX + ci * 210, 90 + li * 26, line, {
          fontFamily: 'serif', fontSize: isHeader ? '15px' : '13px',
          fill: isHeader ? '#ffcc66' : '#ccaa88',
        }).setDepth(52);
      });
    });

    this.add.text(W/2, H - 82, '点击任意处关闭', {
      fontFamily:'serif', fontSize:'14px', fill:'#665544',
    }).setOrigin(0.5).setDepth(52);

    this.input.once('pointerdown', () => { try { ov.destroy(); pg.destroy(); this.children.each(c => { if (c.depth >= 51) c.destroy(); }); } catch{} });
  }

  _showMsg(msg) {
    const { width: W, height: H } = this.scale;
    const t = this.add.text(W/2, H * 0.88, msg, {
      fontFamily:'serif', fontSize:'17px', fill:'#ff8866',
      backgroundColor:'#1a0a00dd', padding:{x:14,y:8},
    }).setOrigin(0.5);
    this.tweens.add({ targets:t, alpha:0, delay:2200, duration:600, onComplete:()=>t.destroy() });
  }
}
