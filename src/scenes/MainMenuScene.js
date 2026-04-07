// ============================================================
//  MainMenuScene — 标题主菜单
// ============================================================
class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }

  create() {
    const { width: W, height: H } = this.scale;
    this._drawBg(W, H);
    this._drawTitle(W, H);
    this._drawMenuButtons(W, H);
    this._startAmbient();
  }

  _drawBg(W, H) {
    // Sky gradient
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x0d0025, 0x0d0025, 0x1a0050, 0x300070, 1);
    sky.fillRect(0, 0, W, H);

    // Stars
    for (let i = 0; i < 120; i++) {
      const x = Phaser.Math.Between(0, W);
      const y = Phaser.Math.Between(0, H * 0.65);
      const r = Math.random() * 2 + 0.5;
      const star = this.add.circle(x, y, r, 0xffffff, Math.random() * 0.8 + 0.2);
      this.tweens.add({
        targets: star, alpha: { from: star.alpha, to: star.alpha * 0.3 },
        duration: Phaser.Math.Between(1200, 3500), yoyo: true, repeat: -1,
        delay: Phaser.Math.Between(0, 2000),
      });
    }

    // Moon
    const moon = this.add.circle(W * 0.75, H * 0.12, 42, 0xfff8e0, 0.95);
    this.add.circle(W * 0.75 + 18, H * 0.12 - 10, 38, 0x200050, 1); // shadow

    // Distant mountains silhouette
    const mtns = this.add.graphics();
    mtns.fillStyle(0x0d0035, 0.9);
    const pts = [];
    for (let x = 0; x <= W; x += 30) {
      pts.push(x);
      pts.push(H * 0.55 - Math.sin(x * 0.03) * 60 - Math.sin(x * 0.07) * 40);
    }
    pts.push(W, H, 0, H);
    mtns.fillPoints(this._flatToVec(pts), true);

    // Foreground trees silhouette
    const trees = this.add.graphics();
    trees.fillStyle(0x050015, 1);
    for (let x = 0; x < W; x += 40) {
      const h = Phaser.Math.Between(60, 140);
      trees.fillTriangle(x, H, x + 20, H - h, x + 40, H);
    }

    // Ground glow
    const glow = this.add.graphics();
    glow.fillGradientStyle(0x330066, 0x330066, 0x000000, 0x000000, 0.6, 0.6, 0, 0);
    glow.fillRect(0, H * 0.75, W, H * 0.25);

    // Fireflies / qi particles
    for (let i = 0; i < 20; i++) {
      const p = this.add.circle(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(H * 0.5, H),
        Phaser.Math.Between(2, 5),
        0xaaffcc, 0.7
      );
      this.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-80, 80),
        y: p.y + Phaser.Math.Between(-80, 20),
        alpha: { from: 0.7, to: 0.1 },
        duration: Phaser.Math.Between(2000, 4500),
        ease: 'Sine.easeInOut',
        yoyo: true, repeat: -1,
        delay: Phaser.Math.Between(0, 3000),
      });
    }
  }

  _drawTitle(W, H) {
    // Decorative top line
    const deco = this.add.graphics();
    deco.lineStyle(1, 0xcc8800, 0.6);
    deco.lineBetween(W * 0.1, H * 0.15, W * 0.9, H * 0.15);
    deco.lineBetween(W * 0.1, H * 0.17, W * 0.9, H * 0.17);

    // Main title
    const title = this.add.text(W / 2, H * 0.24, '仙缘问道', {
      fontFamily: '"ZCOOL XiaoWei", "Noto Serif SC", serif',
      fontSize: '62px',
      fill: '#ffeebb',
      stroke: '#aa5500',
      strokeThickness: 4,
      shadow: { offsetX: 0, offsetY: 0, color: '#ffaa00', blur: 20, fill: true },
    }).setOrigin(0.5);

    // Subtitle
    this.add.text(W / 2, H * 0.36, '· 修仙 · 探险 · 恋爱 ·', {
      fontFamily: 'serif', fontSize: '20px', fill: '#ddaa66',
      letterSpacing: 4,
    }).setOrigin(0.5);

    // Gold ornament lines
    const orn = this.add.graphics();
    orn.lineStyle(1, 0xcc8800, 0.5);
    orn.lineBetween(W * 0.2, H * 0.39, W * 0.8, H * 0.39);

    // Floating animation for title
    this.tweens.add({
      targets: title, y: H * 0.24 - 8,
      duration: 2500, ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
    });
  }

  _drawMenuButtons(W, H) {
    const items = [
      { label: '开始新游戏', y: H * 0.50, action: () => this._startNewGame() },
      { label: '继续游戏',   y: H * 0.62, action: () => this._loadGame()    },
      { label: '游戏说明',   y: H * 0.74, action: () => this._showHelp()    },
    ];
    items.forEach(item => {
      const btn = this.add.container(W / 2, item.y);

      const bg = this.add.graphics();
      bg.fillStyle(0x1a0a00, 0.75);
      bg.fillRoundedRect(-100, -22, 200, 44, 10);
      bg.lineStyle(2, 0xaa7700);
      bg.strokeRoundedRect(-100, -22, 200, 44, 10);

      const label = this.add.text(0, 0, item.label, {
        fontFamily: 'serif', fontSize: '24px', fill: '#ffd066',
      }).setOrigin(0.5);

      btn.add([bg, label]);
      btn.setSize(200, 44).setInteractive({ cursor: 'pointer' });

      btn.on('pointerover', () => {
        bg.clear();
        bg.fillStyle(0x4a2000, 0.9);
        bg.fillRoundedRect(-100, -22, 200, 44, 10);
        bg.lineStyle(2, 0xffcc33);
        bg.strokeRoundedRect(-100, -22, 200, 44, 10);
        label.setStyle({ fill: '#fff0aa' });
        this.tweens.add({ targets: btn, scaleX: 1.05, scaleY: 1.05, duration: 100 });
      });
      btn.on('pointerout', () => {
        bg.clear();
        bg.fillStyle(0x1a0a00, 0.75);
        bg.fillRoundedRect(-100, -22, 200, 44, 10);
        bg.lineStyle(2, 0xaa7700);
        bg.strokeRoundedRect(-100, -22, 200, 44, 10);
        label.setStyle({ fill: '#ffd066' });
        this.tweens.add({ targets: btn, scaleX: 1, scaleY: 1, duration: 100 });
      });
      btn.on('pointerdown', item.action);
    });

    // Version label
    this.add.text(W - 10, H - 10, 'v0.1 Alpha', {
      fontFamily: 'monospace', fontSize: '12px', fill: '#665544',
    }).setOrigin(1, 1);
  }

  _startAmbient() {
    // Particle stream (qi energy)
    if (this.add.particles) {
      // Phaser 3.60+ particles
    }
  }

  _startNewGame() {
    GameState.reset();
    this._showNameInput();
  }

  _showNameInput() {
    const { width: W, height: H } = this.scale;

    const overlay = this.add.graphics();
    overlay.fillStyle(0x000000, 0.7);
    overlay.fillRect(0, 0, W, H);

    const panel = this.add.graphics();
    panel.fillStyle(0x1a0a00, 0.96);
    panel.fillRoundedRect(W/2-170, H/2-120, 340, 240, 14);
    panel.lineStyle(2, 0xcc8800);
    panel.strokeRoundedRect(W/2-170, H/2-120, 340, 240, 14);

    this.add.text(W/2, H/2-90, '道号', {
      fontFamily: 'serif', fontSize: '22px', fill: '#ffcc66',
    }).setOrigin(0.5);

    this.add.text(W/2, H/2-58, '请输入你的道号', {
      fontFamily: 'serif', fontSize: '14px', fill: '#aa8844',
    }).setOrigin(0.5);

    // DOM input
    const input = this.add.dom(W/2, H/2, 'input', {
      type: 'text',
      value: '',
      placeholder: '无名修士',
      maxLength: '8',
      style: [
        'width:200px', 'height:38px', 'border-radius:6px',
        'border:2px solid #cc8800', 'background:#2a1000',
        'color:#ffd066', 'font-size:20px', 'text-align:center',
        'outline:none', 'font-family:serif', 'padding:0 8px',
      ].join(';'),
    });

    // Confirm button
    const confirmBtn = this.add.container(W/2, H/2+66);
    const cBg = this.add.graphics();
    cBg.fillStyle(0x3d1500, 0.95);
    cBg.fillRoundedRect(-80, -20, 160, 40, 8);
    cBg.lineStyle(2, 0xdd9900);
    cBg.strokeRoundedRect(-80, -20, 160, 40, 8);
    const cLabel = this.add.text(0, 0, '踏上仙途', {
      fontFamily: 'serif', fontSize: '20px', fill: '#ffd066',
    }).setOrigin(0.5);
    confirmBtn.add([cBg, cLabel]);
    confirmBtn.setSize(160, 40).setInteractive({ cursor: 'pointer' });
    confirmBtn.on('pointerdown', () => {
      const name = (input.node.value || '').trim() || '无名修士';
      GameState.player.name = name;
      input.destroy();
      this.scene.start('WorldScene');
      this.scene.start('UIScene');
    });
  }

  _loadGame() {
    if (GameState.load(0)) {
      this.scene.start('WorldScene');
      this.scene.start('UIScene');
    } else {
      this._showMsg('暂无存档，请先开始新游戏');
    }
  }

  _showHelp() {
    const { width: W, height: H } = this.scale;
    const overlay = this.add.graphics();
    overlay.fillStyle(0x000000, 0.75);
    overlay.fillRect(0, 0, W, H);

    const panel = this.add.graphics();
    panel.fillStyle(0x0d0500, 0.96);
    panel.fillRoundedRect(W/2-190, 60, 380, H-120, 14);
    panel.lineStyle(2, 0xcc8800);
    panel.strokeRoundedRect(W/2-190, 60, 380, H-120, 14);

    const helpText = [
      '─ 操作说明 ─',
      '',
      '【探索】点击地图移动人物',
      '  靠近NPC触发对话',
      '  靠近怪物触发战斗',
      '',
      '【战斗】回合制 选择技能/道具',
      '  怪物HP较低时可捕捉',
      '',
      '【修仙】击败怪物/使用灵石',
      '  积累经验突破境界',
      '',
      '【后宫】增加好感度后',
      '  可邀请成为伴侣',
      '',
      '【灵宠】使用捕灵符捕捉',
      '  可携带最多6只灵宠',
      '',
      '点击任意处关闭',
    ].join('\n');

    const txt = this.add.text(W/2, H/2+10, helpText, {
      fontFamily: 'serif', fontSize: '16px', fill: '#ffcc88',
      lineSpacing: 8, align: 'center',
    }).setOrigin(0.5);

    [overlay, panel, txt].forEach(o => {
      o.setInteractive && o.setInteractive();
      o.on && o.on('pointerdown', () => {
        overlay.destroy(); panel.destroy(); txt.destroy();
      });
    });
    this.input.once('pointerdown', () => {
      try { overlay.destroy(); panel.destroy(); txt.destroy(); } catch{}
    });
  }

  _showMsg(msg) {
    const { width: W, height: H } = this.scale;
    const t = this.add.text(W/2, H*0.92, msg, {
      fontFamily: 'serif', fontSize: '16px', fill: '#ff8866',
      backgroundColor: '#1a0a00dd', padding: { x:12, y:6 },
    }).setOrigin(0.5);
    this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 600, onComplete: () => t.destroy() });
  }

  _flatToVec(arr) {
    const pts = [];
    for (let i = 0; i < arr.length; i += 2) pts.push({ x: arr[i], y: arr[i+1] });
    return pts;
  }
}
