// ============================================================
//  UIScene — 常驻HUD + 面板系统
// ============================================================
class UIScene extends Phaser.Scene {
  constructor() { super('UIScene'); }

  create() {
    const { width: W, height: H } = this.scale;
    this._buildHUD(W, H);
    this._buildMenuBar(W, H);
    this._currentPanel = null;
    // Update HUD every second
    this.time.addEvent({ delay: 1000, loop: true, callback: this._updateHUD, callbackScope: this });
    this._updateHUD();
  }

  // ── Top HUD ───────────────────────────────────────────
  _buildHUD(W, H) {
    // Background panel
    this.hudBg = this.add.image(104, 60, 'hud_bg').setScrollFactor(0).setDepth(50).setDisplaySize(200, 110);

    // Player name
    this.hudName = this.add.text(14, 14, '', { fontFamily:'serif', fontSize:'15px', fill:'#ffd066' }).setScrollFactor(0).setDepth(51);

    // Cultivation stage badge
    this.hudStage = this.add.text(14, 34, '', { fontFamily:'serif', fontSize:'13px', fill:'#ffcc88' }).setScrollFactor(0).setDepth(51);

    // HP bar
    this.add.text(14, 54, 'HP', { fontFamily:'serif', fontSize:'12px', fill:'#ee4444' }).setScrollFactor(0).setDepth(51);
    this.add.rectangle(33, 60, 156, 12, 0x440000).setScrollFactor(0).setDepth(51).setOrigin(0, 0.5);
    this.hudHpBar = this.add.rectangle(33, 60, 156, 12, 0xee3333).setScrollFactor(0).setDepth(52).setOrigin(0, 0.5);
    this.hudHpTxt = this.add.text(190, 60, '', { fontFamily:'monospace', fontSize:'10px', fill:'#ffaaaa' }).setScrollFactor(0).setDepth(52).setOrigin(1, 0.5);

    // MP bar
    this.add.text(14, 74, 'MP', { fontFamily:'serif', fontSize:'12px', fill:'#4488ee' }).setScrollFactor(0).setDepth(51);
    this.add.rectangle(33, 80, 156, 12, 0x000044).setScrollFactor(0).setDepth(51).setOrigin(0, 0.5);
    this.hudMpBar = this.add.rectangle(33, 80, 156, 12, 0x2255ee).setScrollFactor(0).setDepth(52).setOrigin(0, 0.5);
    this.hudMpTxt = this.add.text(190, 80, '', { fontFamily:'monospace', fontSize:'10px', fill:'#aaccff' }).setScrollFactor(0).setDepth(52).setOrigin(1, 0.5);

    // EXP bar
    this.add.text(14, 94, 'EX', { fontFamily:'serif', fontSize:'11px', fill:'#ddcc00' }).setScrollFactor(0).setDepth(51);
    this.add.rectangle(33, 100, 156, 8, 0x333300).setScrollFactor(0).setDepth(51).setOrigin(0, 0.5);
    this.hudExpBar = this.add.rectangle(33, 100, 1, 8, 0xddcc00).setScrollFactor(0).setDepth(52).setOrigin(0, 0.5);

    // Gold
    this.hudGold = this.add.text(210, 14, '', { fontFamily:'serif', fontSize:'14px', fill:'#ffdd44' }).setScrollFactor(0).setDepth(51);
    // Spirit stones
    this.hudSS = this.add.text(210, 34, '', { fontFamily:'serif', fontSize:'14px', fill:'#88ddff' }).setScrollFactor(0).setDepth(51);
  }

  _updateHUD() {
    const p     = GameState.player;
    const stage = GameData.CULTIVATION_STAGES[p.cultivationStage];
    const next  = GameData.CULTIVATION_STAGES[p.cultivationStage];
    this.hudName.setText(p.name);
    this.hudStage.setText(`[${stage?.name || '炼气期'}]`);
    this.hudHpBar.setDisplaySize(Math.max(1, 156 * (p.hp / p.maxHp)), 12);
    this.hudMpBar.setDisplaySize(Math.max(1, 156 * (p.mp / p.maxMp)), 12);
    this.hudHpTxt.setText(`${p.hp}/${p.maxHp}`);
    this.hudMpTxt.setText(`${p.mp}/${p.maxMp}`);
    const expRatio = stage ? Math.min(1, p.cultivationExp / stage.expReq) : 0;
    this.hudExpBar.setDisplaySize(Math.max(1, 156 * expRatio), 8);
    this.hudGold.setText(`💰 ${p.gold}`);
    this.hudSS.setText(`💎 ${p.spiritStones}`);
  }

  // ── Bottom Menu Bar ────────────────────────────────────
  _buildMenuBar(W, H) {
    const buttons = [
      { label:'角色', icon:'👤', action:() => this.openPanel('character') },
      { label:'后宫', icon:'💞', action:() => this.openPanel('harem')     },
      { label:'灵宠', icon:'🐾', action:() => this.openPanel('pets')      },
      { label:'修仙', icon:'✨', action:() => this.openPanel('culti')     },
      { label:'背包', icon:'🎒', action:() => this.openPanel('bag')       },
      { label:'存档', icon:'💾', action:() => this.openPanel('save')      },
    ];

    const n   = buttons.length;
    const bW  = W / n;
    const BAR_H = 56;

    // Bar background
    const barBg = this.add.graphics().setScrollFactor(0).setDepth(50);
    barBg.fillStyle(0x0d0500, 0.92);
    barBg.fillRect(0, H - BAR_H, W, BAR_H);
    barBg.lineStyle(1, 0x885500);
    barBg.lineBetween(0, H - BAR_H, W, H - BAR_H);

    buttons.forEach((btn, i) => {
      const cx = i * bW + bW/2;
      const cy = H - BAR_H/2;

      const icon = this.add.text(cx, cy - 8, btn.icon, { fontSize:'20px' }).setOrigin(0.5).setScrollFactor(0).setDepth(51);
      const lbl  = this.add.text(cx, cy + 10, btn.label, { fontFamily:'serif', fontSize:'12px', fill:'#cc9944' }).setOrigin(0.5).setScrollFactor(0).setDepth(51);
      const hit  = this.add.rectangle(cx, cy, bW, BAR_H, 0,0).setScrollFactor(0).setDepth(52).setInteractive({ cursor:'pointer' });
      hit.on('pointerover', () => { icon.setAlpha(1); lbl.setStyle({ fill:'#ffdd66' }); });
      hit.on('pointerout',  () => { lbl.setStyle({ fill:'#cc9944' }); });
      hit.on('pointerdown', btn.action);
    });
  }

  // ── Panel system ──────────────────────────────────────
  openPanel(type) {
    this.closePanel();
    const { width: W, height: H } = this.scale;
    const panH = H * 0.75;
    const panY = H - panH - 56 - 10;

    this._panelOverlay = this.add.rectangle(W/2, (panY + H - 56) / 2, W, H - 56, 0x000000, 0.5)
      .setScrollFactor(0).setDepth(60).setInteractive();
    this._panelOverlay.on('pointerdown', () => this.closePanel());

    this._panelContainer = this.add.container(W/2, panY + panH/2).setDepth(61);

    const bg = this.add.graphics();
    bg.fillStyle(0x0d0500, 0.96);
    bg.fillRoundedRect(-W/2+10, -panH/2, W-20, panH, 14);
    bg.lineStyle(2, 0xcc8800);
    bg.strokeRoundedRect(-W/2+10, -panH/2, W-20, panH, 14);
    bg.lineStyle(1, 0xffcc44, 0.3);
    bg.strokeRoundedRect(-W/2+16, -panH/2+6, W-32, panH-12, 10);

    const titles = { character:'角色', harem:'后宫', pets:'灵宠图鉴', culti:'修仙境界', bag:'背包', save:'存档', shop:'商店' };
    const titleTxt = this.add.text(0, -panH/2+20, titles[type] || type, {
      fontFamily:'serif', fontSize:'22px', fill:'#ffd066', letterSpacing:6,
    }).setOrigin(0.5);

    const closeBtnBg = this.add.graphics();
    closeBtnBg.fillStyle(0x3d1500, 0.9);
    closeBtnBg.fillCircle(W/2-25, -panH/2+20, 16);
    const closeBtn = this.add.text(W/2-25, -panH/2+20, '✕', {
      fontFamily:'serif', fontSize:'18px', fill:'#ff8866',
    }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
    closeBtn.on('pointerdown', () => this.closePanel());

    // Deco line
    const deco = this.add.graphics();
    deco.lineStyle(1, 0x885500);
    deco.lineBetween(-W/2+20, -panH/2+44, W/2-20, -panH/2+44);

    this._panelContainer.add([bg, titleTxt, closeBtnBg, closeBtn, deco]);
    this._buildPanelContent(type, panH, W);
    this._currentPanel = type;
  }

  _buildPanelContent(type, panH, W) {
    const c = this._panelContainer;
    const startY = -panH/2 + 60;

    if (type === 'character') this._buildCharPanel(c, startY, W, panH);
    if (type === 'harem')     this._buildHaremPanel(c, startY, W, panH);
    if (type === 'pets')      this._buildPetsPanel(c, startY, W, panH);
    if (type === 'culti')     this._buildCultiPanel(c, startY, W, panH);
    if (type === 'bag')       this._buildBagPanel(c, startY, W, panH);
    if (type === 'save')      this._buildSavePanel(c, startY, W, panH);
    if (type === 'shop')      this._buildShopPanel(c, startY, W, panH);
  }

  _buildCharPanel(c, y0, W, panH) {
    const p  = GameState.player;
    const st = GameData.CULTIVATION_STAGES[p.cultivationStage];
    const sprite = this.add.image(-W/2+75, y0+40, 'player').setScale(2.5);
    c.add(sprite);

    const info = [
      `道号：${p.name}`,
      `境界：${st?.name || '炼气期'}`,
      ``,
      `气血：${p.hp} / ${p.maxHp}`,
      `灵力：${p.mp} / ${p.maxMp}`,
      `攻击：${p.atk}`,
      `防御：${p.def}`,
      `速度：${p.spd}`,
      ``,
      `金币：${p.gold}`,
      `灵石：${p.spiritStones}`,
      ``,
      `已知技能：`,
      ...p.skills.map(s => `  · ${s}`),
    ].join('\n');

    c.add(this.add.text(-W/2+130, y0+8, info, {
      fontFamily: 'serif', fontSize: '16px', fill: '#ffe8cc', lineSpacing: 4,
    }));
  }

  _buildHaremPanel(c, y0, W, panH) {
    const harem = GameState.harem;
    if (harem.length === 0) {
      c.add(this.add.text(0, y0+40, '后宫尚无佳人……\n多与女子交谈，增加好感度。', {
        fontFamily:'serif', fontSize:'17px', fill:'#aa8866', align:'center',
      }).setOrigin(0.5));
      return;
    }
    harem.forEach((h, i) => {
      const iy = y0 + i * 100;
      const npc = GameData.NPCS.find(n => n.id === h.id);
      if (!npc) return;
      const spr = this.add.image(-W/2+50, iy+30, npc.sprite).setScale(1.5);
      c.add(spr);
      const info = [
        h.name,
        `好感度：${h.affection}/100`,
        `子嗣：${h.children.length}人`,
      ].join('\n');
      const txt = this.add.text(-W/2+100, iy+10, info, {
        fontFamily:'serif', fontSize:'15px', fill:'#ffe8cc', lineSpacing:3,
      });
      c.add(txt);

      // Give birth button
      if (GameState.canHaveChild(h.id)) {
        const btn = this.add.text(W/2-80, iy+30, '诞育子嗣', {
          fontFamily:'serif', fontSize:'14px', fill:'#ffdd77',
          backgroundColor:'#3d1500', padding:{x:8,y:4},
        }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
        btn.on('pointerdown', () => {
          const genders = ['子','女'];
          const g = Phaser.Utils.Array.GetRandom(genders);
          const cName = `${h.name.charAt(0)}${g === '子' ? '龙' : '凤'}`;
          GameState.addChild(h.id, cName, g);
          this.closePanel();
          this._showNotif(`${h.name} 为你诞下一${g}，取名 ${cName}！`);
          GameState.save(0);
        });
        c.add(btn);
      }

      // Divider
      const div = this.add.graphics();
      div.lineStyle(1, 0x554422, 0.7);
      div.lineBetween(-W/2+20, iy+80, W/2-20, iy+80);
      c.add(div);
    });
  }

  _buildPetsPanel(c, y0, W, panH) {
    const pets = GameState.pets;
    if (pets.length === 0) {
      c.add(this.add.text(0, y0+40, '尚无灵宠……\n战斗中使用捕灵符捕捉灵宠。', {
        fontFamily:'serif', fontSize:'17px', fill:'#aa8866', align:'center',
      }).setOrigin(0.5));
      return;
    }
    pets.forEach((pet, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const px  = -W/2 + 80 + col * (W/2);
      const py  = y0 + row * 110;
      const petMeta = GameData.PETS.find(p => p.id === pet.id) || GameData.PETS[0];
      const spr = this.add.image(px, py+30, petMeta.id).setScale(1.4);
      c.add(spr);
      const info = `${pet.name}\nLv.${pet.level}\n${petMeta.rarity}`;
      c.add(this.add.text(px+36, py+10, info, {
        fontFamily:'serif', fontSize:'13px', fill:'#ffe8cc', lineSpacing:3,
      }));
    });
  }

  _buildCultiPanel(c, y0, W, panH) {
    const p     = GameState.player;
    const cur   = p.cultivationStage;
    GameData.CULTIVATION_STAGES.forEach((st, i) => {
      const iy    = y0 + i * 68;
      const isCur = i === cur;
      const done  = i < cur;

      const rowBg = this.add.graphics();
      rowBg.fillStyle(done ? 0x2a1800 : isCur ? 0x3d1500 : 0x110800, 0.85);
      rowBg.fillRoundedRect(-W/2+16, iy-4, W-32, 60, 8);
      if (isCur) { rowBg.lineStyle(2, 0xffcc33); rowBg.strokeRoundedRect(-W/2+16, iy-4, W-32, 60, 8); }
      c.add(rowBg);

      const dot = this.add.circle(-W/2+30, iy+22, 10, st.color);
      c.add(dot);

      const nameText = this.add.text(-W/2+48, iy+4, st.name + (isCur ? '  ← 当前' : done ? '  ✓' : ''), {
        fontFamily:'serif', fontSize:'16px',
        fill: isCur ? '#ffdd55' : done ? '#aa9966' : '#665544',
      });
      c.add(nameText);

      if (isCur) {
        const expBar = this.add.graphics();
        expBar.fillStyle(0x333300, 0.8);
        expBar.fillRoundedRect(-W/2+48, iy+28, W-80, 10, 4);
        const ratio = Math.min(1, p.cultivationExp / st.expReq);
        expBar.fillStyle(0xddcc00);
        expBar.fillRoundedRect(-W/2+48, iy+28, (W-80)*ratio, 10, 4);
        c.add(expBar);
        c.add(this.add.text(W/2-24, iy+28, `${p.cultivationExp}/${st.expReq}`, {
          fontFamily:'monospace', fontSize:'11px', fill:'#ddcc00',
        }).setOrigin(1, 0));
      }

      if (isCur && st.skill) {
        c.add(this.add.text(W/2-20, iy+6, `技能: ${st.skill}`, {
          fontFamily:'serif', fontSize:'13px', fill:'#88ddff',
        }).setOrigin(1, 0));
      }
    });
  }

  _buildBagPanel(c, y0, W, panH) {
    const items = GameState.player.items;
    const keys  = Object.keys(items).filter(k => items[k] > 0);
    if (keys.length === 0) {
      c.add(this.add.text(0, y0+40, '背包空空如也……', {
        fontFamily:'serif', fontSize:'17px', fill:'#aa8866', align:'center',
      }).setOrigin(0.5));
      return;
    }
    keys.forEach((key, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const ix  = -W/2 + 50 + col * (W-20)/3;
      const iy  = y0 + row * 90;
      const meta = GameData.ITEMS[key];

      const slotBg = this.add.graphics();
      slotBg.fillStyle(0x2a1000, 0.85);
      slotBg.fillRoundedRect(ix-38, iy, 76, 76, 8);
      slotBg.lineStyle(1, 0x885500);
      slotBg.strokeRoundedRect(ix-38, iy, 76, 76, 8);
      c.add(slotBg);

      c.add(this.add.text(ix, iy+20, key.charAt(0), {
        fontFamily:'serif', fontSize:'26px', fill:'#ffcc44',
      }).setOrigin(0.5));

      c.add(this.add.text(ix, iy+52, key, {
        fontFamily:'serif', fontSize:'11px', fill:'#ffcc88',
      }).setOrigin(0.5));

      c.add(this.add.text(ix+30, iy+4, `×${items[key]}`, {
        fontFamily:'monospace', fontSize:'12px', fill:'#ffeeaa',
      }).setOrigin(0.5));
    });
  }

  _buildSavePanel(c, y0, W, panH) {
    const preview = GameState.getSavePreview(0);
    const txt = preview
      ? `存档1\n道号：${preview.name}\n境界：${preview.stage}\n后宫：${preview.harem}人\n时间：${preview.saveTime || '未知'}`
      : '存档1\n（空档位）';

    c.add(this.add.text(0, y0+20, txt, {
      fontFamily:'serif', fontSize:'16px', fill:'#ffe8cc', lineSpacing:6, align:'center',
    }).setOrigin(0.5));

    const saveBtn = this._makeBtn(0, y0+130, '保存游戏', '#88dd88', () => {
      GameState.save(0);
      this.closePanel();
      this._showNotif('存档已保存！');
    });
    c.add(saveBtn);

    if (preview) {
      const loadBtn = this._makeBtn(0, y0+192, '读取存档', '#88aaff', () => {
        if (GameState.load(0)) {
          this.closePanel();
          this._showNotif('存档已读取！');
        }
      });
      c.add(loadBtn);
    }
  }

  _buildShopPanel(c, y0, W, panH) {
    const items  = GameData.SHOP_ITEMS;
    const player = GameState.player;

    c.add(this.add.text(0, y0+2, `持有金币：${player.gold}`, {
      fontFamily:'serif', fontSize:'15px', fill:'#ffdd44',
    }).setOrigin(0.5));

    items.forEach((key, i) => {
      const meta = GameData.ITEMS[key];
      if (!meta) return;
      const iy = y0 + 32 + i * 52;

      const rowBg = this.add.graphics();
      rowBg.fillStyle(0x1a0800, 0.8);
      rowBg.fillRoundedRect(-W/2+16, iy, W-32, 46, 8);
      c.add(rowBg);

      c.add(this.add.text(-W/2+26, iy+8, key, {
        fontFamily:'serif', fontSize:'16px', fill:'#ffd066',
      }));
      c.add(this.add.text(-W/2+26, iy+26, meta.desc, {
        fontFamily:'serif', fontSize:'12px', fill:'#aa8844',
      }));
      c.add(this.add.text(W/2-80, iy+14, `${meta.price} 金`, {
        fontFamily:'serif', fontSize:'14px', fill:'#ffdd44',
      }).setOrigin(0.5));

      const buyBtn = this.add.text(W/2-20, iy+14, '购买', {
        fontFamily:'serif', fontSize:'14px', fill: player.gold >= meta.price ? '#88ff88' : '#886644',
        backgroundColor: player.gold >= meta.price ? '#1a4000' : '#2a1800',
        padding:{x:8,y:4},
      }).setOrigin(0.5).setInteractive({ cursor: player.gold >= meta.price ? 'pointer' : 'default' });

      if (player.gold >= meta.price) {
        buyBtn.on('pointerdown', () => {
          GameState.addGold(-meta.price);
          GameState.addItem(key);
          this.closePanel();
          this._showNotif(`购买了 ${key}！`);
        });
      }
      c.add(buyBtn);
    });
  }

  _makeBtn(x, y, label, color, action) {
    const bg = this.add.graphics();
    bg.fillStyle(0x3d1500, 0.9);
    bg.fillRoundedRect(x-90, y-22, 180, 44, 10);
    bg.lineStyle(2, 0xdd9900);
    bg.strokeRoundedRect(x-90, y-22, 180, 44, 10);
    const txt = this.add.text(x, y, label, {
      fontFamily:'serif', fontSize:'18px', fill: color,
    }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
    txt.on('pointerdown', action);
    const cont = this.add.container(0,0);
    cont.add([bg, txt]);
    return cont;
  }

  openShop() { this.openPanel('shop'); }

  closePanel() {
    if (this._panelOverlay)   { this._panelOverlay.destroy();   this._panelOverlay   = null; }
    if (this._panelContainer) { this._panelContainer.destroy(); this._panelContainer = null; }
    this._currentPanel = null;
  }

  _showNotif(msg) {
    const { width: W, height: H } = this.scale;
    const t = this.add.text(W/2, H - 80, msg, {
      fontFamily:'serif', fontSize:'16px', fill:'#ffd066',
      backgroundColor:'#1a0a00cc', padding:{x:14,y:8},
    }).setOrigin(0.5).setScrollFactor(0).setDepth(100);
    this.tweens.add({ targets:t, alpha:0, delay:2500, duration:700, onComplete:()=>t.destroy() });
  }
}
