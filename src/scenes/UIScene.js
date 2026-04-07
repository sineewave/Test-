// ============================================================
//  UIScene — 常驻HUD + 面板  (横版 1280×720)
//  顶部窄条 + 底部菜单栏 + 居中面板
// ============================================================
class UIScene extends Phaser.Scene {
  constructor() { super('UIScene'); }

  create() {
    const { width:W, height:H } = this.scale;
    this.W = W; this.H = H;
    this._currentPanel = null;
    this._buildTopBar(W, H);
    this._buildBottomBar(W, H);
    // refresh every second
    this.time.addEvent({ delay:1000, loop:true, callback:this._updateHUD, callbackScope:this });
    this._updateHUD();
  }

  // ── Top HUD bar ───────────────────────────────────────
  _buildTopBar(W, H) {
    const BAR = 50;
    // Background
    const bg = this.add.graphics().setScrollFactor(0).setDepth(40);
    bg.fillStyle(0x0d0500, 0.9);
    bg.fillRect(0, 0, W, BAR);
    bg.lineStyle(1, 0x885500, 0.8);
    bg.lineBetween(0, BAR, W, BAR);
    bg.lineStyle(1, 0xffcc44, 0.2);
    bg.lineBetween(0, BAR - 1, W, BAR - 1);

    // Left: name + stage
    this.hudName  = this.add.text(12, 8,  '', { fontFamily:'serif', fontSize:'16px', fill:'#ffd066' }).setScrollFactor(0).setDepth(41);
    this.hudStage = this.add.text(12, 28, '', { fontFamily:'serif', fontSize:'12px', fill:'#ffcc88' }).setScrollFactor(0).setDepth(41);

    // Center: HP / MP bars
    const CX = W / 2;
    // HP
    this.add.text(CX - 120, 8, 'HP', { fontFamily:'serif', fontSize:'13px', fill:'#ee4444' }).setScrollFactor(0).setDepth(41);
    this.add.rectangle(CX - 100, 15, 210, 12, 0x440000).setScrollFactor(0).setDepth(41).setOrigin(0, 0);
    this.hudHpBar = this.add.rectangle(CX - 100, 15, 1, 12, 0xee3333).setScrollFactor(0).setDepth(42).setOrigin(0, 0);
    this.hudHpTxt = this.add.text(CX + 116, 15, '', { fontFamily:'monospace', fontSize:'11px', fill:'#ffaaaa' }).setScrollFactor(0).setDepth(42).setOrigin(0, 0);

    // MP
    this.add.text(CX - 120, 29, 'MP', { fontFamily:'serif', fontSize:'13px', fill:'#4488ee' }).setScrollFactor(0).setDepth(41);
    this.add.rectangle(CX - 100, 33, 210, 10, 0x000044).setScrollFactor(0).setDepth(41).setOrigin(0, 0);
    this.hudMpBar = this.add.rectangle(CX - 100, 33, 1, 10, 0x2255ee).setScrollFactor(0).setDepth(42).setOrigin(0, 0);
    this.hudMpTxt = this.add.text(CX + 116, 33, '', { fontFamily:'monospace', fontSize:'11px', fill:'#aaccff' }).setScrollFactor(0).setDepth(42).setOrigin(0, 0);

    // EXP bar (thin, below MP)
    this.add.rectangle(CX - 100, 44, 210, 4, 0x333300).setScrollFactor(0).setDepth(41).setOrigin(0, 0);
    this.hudExpBar = this.add.rectangle(CX - 100, 44, 1, 4, 0xddcc00).setScrollFactor(0).setDepth(42).setOrigin(0, 0);

    // Right: gold + spirit stones + save hint
    this.hudGold = this.add.text(W - 14, 10, '', { fontFamily:'serif', fontSize:'15px', fill:'#ffdd44' }).setScrollFactor(0).setDepth(41).setOrigin(1, 0);
    this.hudSS   = this.add.text(W - 14, 30, '', { fontFamily:'serif', fontSize:'13px', fill:'#88ddff' }).setScrollFactor(0).setDepth(41).setOrigin(1, 0);
  }

  _updateHUD() {
    const p  = GameState.player;
    const st = GameData.CULTIVATION_STAGES[p.cultivationStage];
    this.hudName.setText(p.name);
    this.hudStage.setText(`[${st?.name || '炼气期'}]`);
    this.hudHpBar.setDisplaySize(Math.max(1, 210 * (p.hp/p.maxHp)), 12);
    this.hudMpBar.setDisplaySize(Math.max(1, 210 * (p.mp/p.maxMp)), 10);
    this.hudHpTxt.setText(`${p.hp}/${p.maxHp}`);
    this.hudMpTxt.setText(`${p.mp}/${p.maxMp}`);
    const er = st ? Math.min(1, p.cultivationExp/st.expReq) : 0;
    this.hudExpBar.setDisplaySize(Math.max(1, 210 * er), 4);
    this.hudGold.setText(`💰 ${p.gold} 金`);
    this.hudSS.setText(`💎 ${p.spiritStones} 灵石`);
  }

  // ── Bottom menu bar ───────────────────────────────────
  _buildBottomBar(W, H) {
    const BAR = 52;
    const by  = H - BAR;
    const bg  = this.add.graphics().setScrollFactor(0).setDepth(40);
    bg.fillStyle(0x0d0500, 0.92);
    bg.fillRect(0, by, W, BAR);
    bg.lineStyle(1, 0x885500, 0.8);
    bg.lineBetween(0, by, W, by);

    const btns = [
      { label:'角色', icon:'👤', panel:'character' },
      { label:'后宫', icon:'💞', panel:'harem'     },
      { label:'灵宠', icon:'🐾', panel:'pets'      },
      { label:'修仙', icon:'✨', panel:'culti'     },
      { label:'背包', icon:'🎒', panel:'bag'       },
      { label:'存档', icon:'💾', panel:'save'      },
    ];

    const bw = W / btns.length;
    btns.forEach((btn, i) => {
      const cx = i * bw + bw/2;
      const cy = by + BAR/2;
      this.add.text(cx, cy - 9,  btn.icon,  { fontSize:'18px' }).setOrigin(0.5).setScrollFactor(0).setDepth(41);
      this.add.text(cx, cy + 10, btn.label, { fontFamily:'serif', fontSize:'12px', fill:'#cc9944' }).setOrigin(0.5).setScrollFactor(0).setDepth(41);
      const hit = this.add.rectangle(cx, cy, bw, BAR, 0, 0).setScrollFactor(0).setDepth(42).setInteractive({ cursor:'pointer' });
      hit.on('pointerover',  () => hit.setFillStyle(0xffffff, 0.06));
      hit.on('pointerout',   () => hit.setFillStyle(0, 0));
      hit.on('pointerdown',  () => this.openPanel(btn.panel));
    });
  }

  // ── Panel system ──────────────────────────────────────
  openPanel(type) {
    this.closePanel();
    const { width:W, height:H } = this.scale;
    const PW = 700, PH = 560;
    const PX = W/2, PY = H/2;

    // Overlay
    this._panelOverlay = this.add.rectangle(PX, PY, W, H, 0x000000, 0.55)
      .setScrollFactor(0).setDepth(60).setInteractive();
    this._panelOverlay.on('pointerdown', () => this.closePanel());

    // Panel container
    this._panelContainer = this.add.container(PX, PY).setDepth(61).setScrollFactor(0);

    const bg = this.add.graphics();
    bg.fillStyle(0x0d0500, 0.97);
    bg.fillRoundedRect(-PW/2, -PH/2, PW, PH, 14);
    bg.lineStyle(2, 0xcc8800);
    bg.strokeRoundedRect(-PW/2, -PH/2, PW, PH, 14);
    bg.lineStyle(1, 0xffcc44, 0.25);
    bg.strokeRoundedRect(-PW/2+6, -PH/2+6, PW-12, PH-12, 10);

    const titles = { character:'角色', harem:'后宫', pets:'灵宠图鉴', culti:'修仙境界', bag:'背包', save:'存档', shop:'商店' };
    const titleT = this.add.text(0, -PH/2 + 22, titles[type] || type, {
      fontFamily:'serif', fontSize:'24px', fill:'#ffd066', letterSpacing:8,
    }).setOrigin(0.5);

    // Close button
    const closeBg = this.add.graphics();
    closeBg.fillStyle(0x3d1500, 0.9); closeBg.fillCircle(PW/2-22, -PH/2+22, 16);
    const closeBtn = this.add.text(PW/2-22, -PH/2+22, '✕', {
      fontFamily:'serif', fontSize:'18px', fill:'#ff8866',
    }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
    closeBtn.on('pointerdown', () => this.closePanel());

    const divider = this.add.graphics();
    divider.lineStyle(1, 0x885500);
    divider.lineBetween(-PW/2+16, -PH/2+46, PW/2-16, -PH/2+46);

    this._panelContainer.add([bg, titleT, closeBg, closeBtn, divider]);
    this._buildContent(type, PW, PH);
    this._currentPanel = type;
  }

  _buildContent(type, PW, PH) {
    const c   = this._panelContainer;
    const y0  = -PH/2 + 58;
    if (type==='character') this._buildCharPanel(c, y0, PW, PH);
    if (type==='harem')     this._buildHaremPanel(c, y0, PW, PH);
    if (type==='pets')      this._buildPetsPanel(c, y0, PW, PH);
    if (type==='culti')     this._buildCultiPanel(c, y0, PW, PH);
    if (type==='bag')       this._buildBagPanel(c, y0, PW, PH);
    if (type==='save')      this._buildSavePanel(c, y0, PW, PH);
    if (type==='shop')      this._buildShopPanel(c, y0, PW, PH);
  }

  _buildCharPanel(c, y0, PW, PH) {
    const p  = GameState.player;
    const st = GameData.CULTIVATION_STAGES[p.cultivationStage];
    c.add(this.add.image(-PW/2+80, y0+80, 'player').setScale(3.5));
    const lines = [
      `道号：${p.name}`,
      `境界：${st?.name||'炼气期'}  (${p.cultivationStage+1}/7)`,
      ``, `气血：${p.hp} / ${p.maxHp}`,
      `灵力：${p.mp} / ${p.maxMp}`,
      `攻击：${p.atk}    防御：${p.def}    速度：${p.spd}`,
      ``, `金币：${p.gold}    灵石：${p.spiritStones}`,
      ``, `已知技能：`,
      ...p.skills.map(s => `  ·  ${s}  —  ${GameData.SKILLS[s]?.desc||''}`),
    ].join('\n');
    c.add(this.add.text(-PW/2+170, y0+10, lines, {
      fontFamily:'serif', fontSize:'17px', fill:'#ffe8cc', lineSpacing:5,
      wordWrap:{ width:PW-200 },
    }));
  }

  _buildHaremPanel(c, y0, PW, PH) {
    const harem = GameState.harem;
    if (!harem.length) {
      c.add(this.add.text(0, y0+60, '后宫尚无佳人……\n多与女性NPC对话，赠送礼物增加好感度。', {
        fontFamily:'serif', fontSize:'18px', fill:'#aa8866', align:'center',
      }).setOrigin(0.5));
      return;
    }
    harem.forEach((h, i) => {
      const bx  = -PW/2 + 24 + i * (PW-24)/Math.min(harem.length, 3);
      const npc = GameData.NPCS.find(n=>n.id===h.id);
      if (!npc) return;
      c.add(this.add.image(bx + 55, y0+60, npc.sprite).setScale(2));
      c.add(this.add.text(bx + 55, y0+116, h.name, { fontFamily:'serif', fontSize:'16px', fill:'#ffddcc' }).setOrigin(0.5));
      // Affection bar
      const abg = this.add.graphics();
      abg.fillStyle(0x330011,1); abg.fillRoundedRect(bx+10, y0+136, 90, 10, 4);
      abg.fillStyle(0xff4488); abg.fillRoundedRect(bx+10, y0+136, 90*(h.affection/100), 10, 4);
      c.add(abg);
      c.add(this.add.text(bx+55, y0+152, `好感 ${h.affection}/100`, { fontFamily:'serif', fontSize:'13px', fill:'#ff9999' }).setOrigin(0.5));
      c.add(this.add.text(bx+55, y0+170, `子嗣 ${h.children.length}人`, { fontFamily:'serif', fontSize:'13px', fill:'#ffccaa' }).setOrigin(0.5));
      // Children
      h.children.forEach((ch, ci) => {
        c.add(this.add.text(bx+55, y0+190+ci*18, `${ch.name}（${ch.gender}）`, { fontFamily:'serif', fontSize:'12px', fill:'#ffddaa' }).setOrigin(0.5));
      });
      // Spawn child button
      if (GameState.canHaveChild(h.id)) {
        const btn = this.add.text(bx+55, y0+260, '诞育子嗣', {
          fontFamily:'serif', fontSize:'15px', fill:'#ffdd77',
          backgroundColor:'#3d1500', padding:{x:10,y:5},
        }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
        btn.on('pointerdown', () => {
          const g = Math.random()<0.5 ? '子' : '女';
          GameState.addChild(h.id, `${h.name.charAt(0)}${g==='子'?'龙':'凤'}`, g);
          this.closePanel(); this._toast(`${h.name} 为你诞下一${g}！`, '#ffaacc');
          GameState.save(0);
        });
        c.add(btn);
      }
    });
  }

  _buildPetsPanel(c, y0, PW, PH) {
    const pets = GameState.pets;
    if (!pets.length) {
      c.add(this.add.text(0, y0+60, '尚无灵宠……\n战斗中使用捕灵符可捕捉灵宠。', {
        fontFamily:'serif', fontSize:'18px', fill:'#aa8866', align:'center',
      }).setOrigin(0.5));
      return;
    }
    const cols = 3;
    pets.forEach((pet, i) => {
      const col  = i % cols, row = Math.floor(i/cols);
      const cw   = (PW-40)/cols;
      const px   = -PW/2 + 20 + col*cw + cw/2;
      const py   = y0 + row*140 + 60;
      const meta = GameData.PETS.find(p=>p.id===pet.id) || GameData.PETS[0];
      c.add(this.add.image(px, py, meta.id).setScale(1.6));
      c.add(this.add.text(px, py+44, `${pet.name}  Lv.${pet.level}`, { fontFamily:'serif', fontSize:'14px', fill:'#ffe8cc' }).setOrigin(0.5));
      c.add(this.add.text(px, py+62, meta.rarity, { fontFamily:'serif', fontSize:'12px', fill: meta.rarity==='传说'?'#ffcc00':meta.rarity==='稀有'?'#cc88ff':'#88cc88' }).setOrigin(0.5));
      c.add(this.add.text(px, py+80, `技能: ${meta.skill}`, { fontFamily:'serif', fontSize:'12px', fill:'#88aaff' }).setOrigin(0.5));
    });
  }

  _buildCultiPanel(c, y0, PW, PH) {
    const p   = GameState.player;
    const cur = p.cultivationStage;
    GameData.CULTIVATION_STAGES.forEach((st, i) => {
      const iy   = y0 + i*70;
      const done = i < cur, isCur = i === cur;

      const rbg = this.add.graphics();
      rbg.fillStyle(isCur ? 0x3d1500 : done ? 0x1a0e00 : 0x0d0700, 0.9);
      rbg.fillRoundedRect(-PW/2+16, iy, PW-32, 62, 8);
      if (isCur) { rbg.lineStyle(2, 0xffcc33); rbg.strokeRoundedRect(-PW/2+16, iy, PW-32, 62, 8); }
      c.add(rbg);

      c.add(this.add.circle(-PW/2+38, iy+31, 12, st.color));
      c.add(this.add.text(-PW/2+56, iy+8, st.name + (isCur?' ← 当前':done?' ✓':''), {
        fontFamily:'serif', fontSize:'18px', fill: isCur?'#ffdd55':done?'#aa9966':'#554433',
      }));

      if (isCur) {
        const ew  = PW - 250;
        const ex  = this.add.graphics();
        ex.fillStyle(0x333300); ex.fillRoundedRect(-PW/2+56, iy+34, ew, 10, 4);
        const r = Math.min(1, p.cultivationExp/st.expReq);
        ex.fillStyle(0xddcc00); ex.fillRoundedRect(-PW/2+56, iy+34, ew*r, 10, 4);
        c.add(ex);
        c.add(this.add.text(PW/2-20, iy+34, `${p.cultivationExp}/${st.expReq}`, {
          fontFamily:'monospace', fontSize:'12px', fill:'#ddcc00',
        }).setOrigin(1,0));
      }

      if (st.skill) {
        c.add(this.add.text(PW/2-20, iy+10, `技能: ${st.skill}`, {
          fontFamily:'serif', fontSize:'13px', fill: done||isCur ? '#88ddff':'#446688',
        }).setOrigin(1,0));
      }
    });
  }

  _buildBagPanel(c, y0, PW, PH) {
    const items = GameState.player.items;
    const keys  = Object.keys(items).filter(k=>items[k]>0);
    if (!keys.length) {
      c.add(this.add.text(0, y0+60, '背包空空如也……', { fontFamily:'serif', fontSize:'18px', fill:'#aa8866' }).setOrigin(0.5));
      return;
    }
    const cols = 5, sw = (PW-40)/cols;
    keys.forEach((key, i) => {
      const col=i%cols, row=Math.floor(i/cols);
      const sx=-PW/2+20+col*sw+sw/2, sy=y0+row*100+50;
      const meta = GameData.ITEMS[key];
      const slotBg = this.add.graphics();
      slotBg.fillStyle(0x1a0800,0.85); slotBg.fillRoundedRect(sx-40,sy-40,80,80,8);
      slotBg.lineStyle(1,0x885500); slotBg.strokeRoundedRect(sx-40,sy-40,80,80,8);
      c.add(slotBg);
      c.add(this.add.text(sx, sy-10, key.charAt(0), { fontFamily:'serif', fontSize:'28px', fill:'#ffcc44' }).setOrigin(0.5));
      c.add(this.add.text(sx, sy+22, key, { fontFamily:'serif', fontSize:'11px', fill:'#ffcc88', wordWrap:{width:76} }).setOrigin(0.5));
      c.add(this.add.text(sx+32, sy-36, `×${items[key]}`, { fontFamily:'monospace', fontSize:'12px', fill:'#ffeeaa' }).setOrigin(0.5));
    });
  }

  _buildSavePanel(c, y0, PW, PH) {
    const prev = GameState.getSavePreview(0);
    const info = prev
      ? `存档槽 1\n道号：${prev.name}\n境界：${prev.stage}\n后宫：${prev.harem} 人\n时间：${prev.saveTime||'未知'}`
      : '存档槽 1\n（空档位）';
    c.add(this.add.text(0, y0+30, info, { fontFamily:'serif', fontSize:'17px', fill:'#ffe8cc', lineSpacing:6, align:'center' }).setOrigin(0.5));

    const mk = (label, color, x, action) => {
      const bg = this.add.graphics();
      bg.fillStyle(0x3d1500,0.9); bg.fillRoundedRect(x-90,-5,180,46,10);
      bg.lineStyle(2,0xdd9900); bg.strokeRoundedRect(x-90,-5,180,46,10);
      const t = this.add.text(x, 18, label, { fontFamily:'serif', fontSize:'19px', fill:color }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
      t.on('pointerdown', action);
      const cont = this.add.container(0, y0+120);
      cont.add([bg, t]);
      return cont;
    };
    c.add(mk('保存游戏', '#88dd88', -110, () => { GameState.save(0); this.closePanel(); this._toast('存档已保存！'); }));
    if (prev) {
      c.add(mk('读取存档', '#88aaff',  110, () => {
        if (GameState.load(0)) { this.closePanel(); this._toast('存档已读取！'); }
      }));
    }
    c.add(mk('返回主菜单', '#ff9966', 0, () => {
      this.closePanel();
      this.scene.stop('UIScene');
      this.scene.stop('WorldScene');
      this.scene.start('MainMenuScene');
    }).setPosition && mk('返回主菜单', '#ff9966', 0, () => {
      this.closePanel();
      this.scene.stop('UIScene');
      this.scene.stop('WorldScene');
      this.scene.start('MainMenuScene');
    }));

    // The above is a bit messy; just add a separate button
    const retBg = this.add.graphics();
    retBg.fillStyle(0x3d1500,0.9); retBg.fillRoundedRect(-90,y0+190,180,46,10);
    retBg.lineStyle(2,0xdd9900); retBg.strokeRoundedRect(-90,y0+190,180,46,10);
    const retT = this.add.text(0, y0+213, '返回主菜单', { fontFamily:'serif', fontSize:'17px', fill:'#ff9966' }).setOrigin(0.5).setInteractive({ cursor:'pointer' });
    retT.on('pointerdown', () => {
      this.closePanel();
      this.scene.stop('UIScene');
      this.scene.stop('WorldScene');
      this.scene.start('MainMenuScene');
    });
    c.add([retBg, retT]);
  }

  _buildShopPanel(c, y0, PW, PH) {
    const player = GameState.player;
    c.add(this.add.text(0, y0+4, `当前金币：${player.gold}`, { fontFamily:'serif', fontSize:'15px', fill:'#ffdd44' }).setOrigin(0.5));

    const cols = 2, iw = (PW-50)/cols;
    GameData.SHOP_ITEMS.forEach((key, i) => {
      const meta = GameData.ITEMS[key]; if (!meta) return;
      const col=i%cols, row=Math.floor(i/cols);
      const ix=-PW/2+24+col*iw, iy=y0+28+row*54;

      const rbg = this.add.graphics();
      rbg.fillStyle(0x1a0800,0.85); rbg.fillRoundedRect(ix, iy, iw-10, 48, 8);
      c.add(rbg);
      c.add(this.add.text(ix+10, iy+7, key, { fontFamily:'serif', fontSize:'16px', fill:'#ffd066' }));
      c.add(this.add.text(ix+10, iy+27, meta.desc, { fontFamily:'serif', fontSize:'12px', fill:'#aa8844' }));
      c.add(this.add.text(ix+iw-50, iy+14, `${meta.price}金`, { fontFamily:'serif', fontSize:'14px', fill:'#ffdd44' }).setOrigin(0.5));

      const canBuy = player.gold >= meta.price;
      const buyBtn = this.add.text(ix+iw-16, iy+14, '购买', {
        fontFamily:'serif', fontSize:'14px', fill: canBuy?'#88ff88':'#665544',
        backgroundColor: canBuy?'#1a4000':'#2a1800', padding:{x:8,y:4},
      }).setOrigin(1,0.5).setInteractive({ cursor: canBuy?'pointer':'default' });
      if (canBuy) {
        buyBtn.on('pointerdown', () => {
          GameState.addGold(-meta.price);
          GameState.addItem(key);
          this.closePanel();
          this._toast(`购买了 ${key}！`);
        });
      }
      c.add(buyBtn);
    });
  }

  openShop() { this.openPanel('shop'); }

  closePanel() {
    if (this._panelOverlay)   { this._panelOverlay.destroy();   this._panelOverlay   = null; }
    if (this._panelContainer) { this._panelContainer.destroy(); this._panelContainer = null; }
    this._currentPanel = null;
  }

  _toast(msg, color='#ffd066') {
    const { width:W, height:H } = this.scale;
    const t = this.add.text(W/2, 70, msg, {
      fontFamily:'serif', fontSize:'17px', fill:color,
      backgroundColor:'#1a0a00cc', padding:{x:14,y:8},
    }).setOrigin(0.5).setScrollFactor(0).setDepth(100);
    this.tweens.add({ targets:t, alpha:0, delay:2500, duration:700, onComplete:()=>t.destroy() });
  }
}
