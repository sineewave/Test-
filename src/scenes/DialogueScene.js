// ============================================================
//  DialogueScene — 立绘对话  (横版 1280×720，底部宽条)
// ============================================================
class DialogueScene extends Phaser.Scene {
  constructor() { super('DialogueScene'); }

  init(data) {
    this.dialogueId    = data.dialogueId;
    this.npcId         = data.npcId;
    this.callerScene   = data.callerScene || 'WorldScene';
    this.pendingEffect = null;
  }

  create() {
    const { width: W, height: H } = this.scale;
    this.BOX_H    = 200;
    this.PORT_W   = 170;
    this.BOX_Y    = H - this.BOX_H;

    // Dim overlay (leaves top portion visible)
    this.add.rectangle(W/2, (H - this.BOX_H)/2, W, H - this.BOX_H, 0x000000, 0.3)
      .setDepth(0).setOrigin(0.5);

    this._buildUI(W, H);
    this._loadDialogue();
    this._showLine();
  }

  _buildUI(W, H) {
    const BOX_H  = this.BOX_H;
    const PORT_W = this.PORT_W;
    const BOX_Y  = this.BOX_Y;

    // ── Bottom dialogue bar ──────────────────────────
    const bar = this.add.graphics().setDepth(10);
    bar.fillStyle(0x0d0500, 0.94);
    bar.fillRect(0, BOX_Y, W, BOX_H);
    bar.lineStyle(2, 0xcc8800, 0.8);
    bar.lineBetween(0, BOX_Y, W, BOX_Y);
    bar.lineStyle(1, 0xffcc44, 0.3);
    bar.lineBetween(0, BOX_Y + 2, W, BOX_Y + 2);

    // Corner decorations
    bar.lineStyle(2, 0xcc8800, 0.7);
    bar.lineBetween(0, BOX_Y, 40, BOX_Y);
    bar.lineBetween(W - 40, BOX_Y, W, BOX_Y);

    // ── Portrait area ────────────────────────────────
    // Frame
    const pf = this.add.graphics().setDepth(11);
    pf.fillStyle(0x1a0800, 0.95);
    pf.fillRect(8, BOX_Y + 4, PORT_W, BOX_H - 8);
    pf.lineStyle(2, 0xcc8800);
    pf.strokeRect(8, BOX_Y + 4, PORT_W, BOX_H - 8);
    pf.lineStyle(1, 0xffcc44, 0.4);
    pf.strokeRect(12, BOX_Y + 8, PORT_W - 8, BOX_H - 16);

    this.portrait = this.add.image(8 + PORT_W/2, BOX_Y + BOX_H/2, 'portrait_player')
      .setDisplaySize(PORT_W - 16, BOX_H - 16).setDepth(12).setVisible(false);

    // ── Name tag ─────────────────────────────────────
    this.nameTagBg = this.add.graphics().setDepth(12);
    this.nameTxt   = this.add.text(PORT_W + 24, BOX_Y + 14, '', {
      fontFamily: 'serif', fontSize: '18px', fill: '#ffeebb',
    }).setDepth(13);

    // ── Dialogue text ─────────────────────────────────
    this.diagTxt = this.add.text(PORT_W + 24, BOX_Y + 44, '', {
      fontFamily: 'serif', fontSize: '19px', fill: '#ffe8cc',
      wordWrap: { width: W - PORT_W - 50 }, lineSpacing: 8,
    }).setDepth(12);

    // ── Continue arrow ────────────────────────────────
    this.contArrow = this.add.text(W - 30, H - 18, '▶', {
      fontFamily: 'serif', fontSize: '20px', fill: '#ffcc44',
    }).setOrigin(1, 1).setDepth(13).setVisible(false);
    this.tweens.add({ targets:this.contArrow, alpha:0.2, duration:500, yoyo:true, repeat:-1 });

    // ── Choices container ─────────────────────────────
    this.choicesLayer = this.add.container(0, 0).setDepth(16);

    // Advance on click (but not if choices are showing)
    this.input.on('pointerdown', () => {
      if (this.choicesVisible) return;
      this._advance();
    });
  }

  // ── Dialogue logic ─────────────────────────────────
  _loadDialogue() {
    this.lines   = DialogueData.DB[this.dialogueId]?.lines ||
                   [{ speaker:'', text:'（暂无对话）', autoClose:true, noPortrait:true }];
    this.lineIdx = 0;
    this.typing  = false;
    this.choicesVisible = false;
  }

  _showLine() {
    const { width: W, height: H } = this.scale;
    if (this.lineIdx >= this.lines.length) { this._closeDialogue(); return; }

    const line = this.lines[this.lineIdx];

    // Immediate effects (affection, etc.)
    if (line.effect) this._processEffect(line);

    // Portrait
    if (!line.noPortrait && line.speaker) {
      const pk = this._portraitKey(line.speaker, line.portrait);
      this.portrait.setTexture(pk).setVisible(true);
      this._applyEmotion(line.emotion);
    } else {
      this.portrait.setVisible(false);
    }

    // Name tag
    this.nameTagBg.clear();
    if (line.speaker && !line.noPortrait) {
      const txt = line.speaker;
      this.nameTxt.setText(txt);
      const tw = this.nameTxt.width + 20;
      const BOX_Y = this.BOX_Y;
      this.nameTagBg.fillStyle(0x3d1500, 0.95);
      this.nameTagBg.fillRoundedRect(this.PORT_W + 16, BOX_Y + 6, tw, 30, 6);
      this.nameTagBg.lineStyle(1, 0xcc8800);
      this.nameTagBg.strokeRoundedRect(this.PORT_W + 16, BOX_Y + 6, tw, 30, 6);
    } else {
      this.nameTxt.setText('');
    }

    // Typewriter
    this.contArrow.setVisible(false);
    this._typewrite(line.text, () => {
      if (line.choices) {
        this._showChoices(line.choices, W, H);
      } else {
        this.contArrow.setVisible(true);
        if (line.autoClose) this.time.delayedCall(1200, () => this._closeDialogue());
      }
    });
  }

  _typewrite(text, onDone) {
    this.typing = true;
    this.diagTxt.setText('');
    let i = 0;
    const timer = this.time.addEvent({
      delay: 32, repeat: text.length - 1,
      callback: () => {
        this.diagTxt.setText(text.substring(0, i + 1));
        i++;
        if (i >= text.length) { this.typing = false; timer.remove(); onDone && onDone(); }
      },
    });
    this._skipFn = () => {
      if (!this.typing) return;
      timer.remove();
      this.diagTxt.setText(text);
      this.typing = false;
      onDone && onDone();
    };
  }

  _advance() {
    if (this.typing) { this._skipFn && this._skipFn(); return; }
    if (this.choicesVisible) return;
    this.lineIdx++;
    this._showLine();
  }

  _showChoices(choices, W, H) {
    this.choicesVisible = true;
    this.choicesLayer.removeAll(true);

    const BOX_Y   = this.BOX_Y;
    const PORT_W  = this.PORT_W;
    const BW = W - PORT_W - 50;
    const BH = 40;

    choices.forEach((c, i) => {
      const cy  = BOX_Y - 16 - (choices.length - i) * (BH + 8);
      const cx  = PORT_W + 24;
      const missing = c.requireItem && !GameState.hasItem(c.requireItem);

      const bg = this.add.graphics();
      const _draw = (hover) => {
        bg.clear();
        bg.fillStyle(hover ? 0x5a2200 : 0x2a0e00, 0.92);
        bg.fillRoundedRect(cx, cy, BW, BH, 8);
        bg.lineStyle(hover ? 2 : 1, hover ? 0xffcc33 : 0xaa6600);
        bg.strokeRoundedRect(cx, cy, BW, BH, 8);
      };
      _draw(false);

      const prefix = missing ? `[需要 ${c.requireItem}]  ` : '';
      const lbl = this.add.text(cx + BW/2, cy + BH/2, prefix + c.text, {
        fontFamily:'serif', fontSize:'17px', fill: missing ? '#886644' : '#ffd066',
      }).setOrigin(0.5);

      if (!missing) {
        const hit = this.add.rectangle(cx + BW/2, cy + BH/2, BW, BH, 0, 0).setInteractive({ cursor:'pointer' });
        hit.on('pointerover',  () => _draw(true));
        hit.on('pointerout',   () => _draw(false));
        hit.on('pointerdown',  () => {
          this.choicesVisible = false;
          this.choicesLayer.removeAll(true);
          if (c.requireItem) GameState.removeItem(c.requireItem);
          if (c.nextId === '_shop') { this._closeDialogue({ effect:'openShop' }); return; }
          if (c.nextId) { this.dialogueId = c.nextId; this._loadDialogue(); this._showLine(); }
          else          { this._closeDialogue(); }
        });
        this.choicesLayer.add([bg, lbl, hit]);
      } else {
        this.choicesLayer.add([bg, lbl]);
      }
    });
  }

  _portraitKey(speaker, hint) {
    if (hint) return `portrait_${hint}`;
    const map = {
      '李长老':'portrait_npc_elder','花月仙子':'portrait_npc_huayue',
      '剑灵女':'portrait_npc_jianling','妖后':'portrait_npc_yaohou',
      '云游商人':'portrait_npc_merchant',
    };
    return map[speaker] || 'portrait_player';
  }

  _applyEmotion(emotion) {
    const t = { happy:0xffeeaa, sad:0xaabbdd, surprised:0xffffff,
                angry:0xff8888, cold:0xccddff, arrogant:0xffccaa,
                touched:0xffddcc, pleased:0xffd088, battle_ready:0xff9966,
                tsundere:0xffaacc, conflicted:0xccbbdd };
    emotion && t[emotion] ? this.portrait.setTint(t[emotion]) : this.portrait.clearTint();
  }

  _processEffect(line) {
    this.pendingEffect = line;
    if (line.effect === 'affection') GameState.addAffection(line.npcId, line.val);
    if (line.effect === 'addHarem')  GameState.addHaremMember(line.npcId);
  }

  _closeDialogue(extra = {}) {
    this.scene.stop('DialogueScene');
    this.scene.resume(this.callerScene, {
      ...extra,
      effect: this.pendingEffect?.effect || extra.effect,
      npcId:  this.pendingEffect?.npcId  || this.npcId,
      val:    this.pendingEffect?.val,
    });
  }
}
