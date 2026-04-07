// ============================================================
//  DialogueScene — 立绘对话场景（叠加在其他场景之上）
// ============================================================
class DialogueScene extends Phaser.Scene {
  constructor() { super('DialogueScene'); }

  init(data) {
    this.dialogueId  = data.dialogueId;
    this.npcId       = data.npcId;
    this.callerScene = data.callerScene || 'WorldScene';
    this.pendingEffect = null;
  }

  create() {
    const { width: W, height: H } = this.scale;

    // Semi-transparent overlay
    this.add.rectangle(W/2, H/2, W, H, 0x000000, 0.35).setDepth(0);

    this._buildDialogueUI(W, H);
    this._loadDialogue();
    this._showLine();
  }

  // ── UI Layout ─────────────────────────────────────────
  _buildDialogueUI(W, H) {
    const BOX_H  = 160;
    const BOX_Y  = H - BOX_H - 10;
    const PORT_W = 120;
    const PORT_H = 130;
    const PORT_Y = BOX_Y - PORT_H + 20;

    // Dialogue box
    this.dialogueBg = this.add.image(W/2, BOX_Y + BOX_H/2, 'dialogue_bg')
      .setDisplaySize(W - 16, BOX_H).setDepth(10);

    // Portrait frame + portrait (left side)
    this.portraitFrame = this.add.image(PORT_W/2 + 10, PORT_Y + PORT_H/2, 'portrait_frame')
      .setDepth(11).setVisible(false);
    this.portrait = this.add.image(PORT_W/2 + 10, PORT_Y + PORT_H/2, 'portrait_player')
      .setDisplaySize(PORT_W-8, PORT_H-8).setDepth(12).setVisible(false);

    // Name tag
    this.nameTag = this.add.image(PORT_W + 30, BOX_Y + 18, 'name_tag')
      .setDisplaySize(160, 32).setDepth(11).setVisible(false);
    this.nameTxt = this.add.text(PORT_W + 30, BOX_Y + 18, '', {
      fontFamily: 'serif', fontSize: '17px', fill: '#ffeebb',
    }).setOrigin(0.5).setDepth(12);

    // Dialogue text
    this.diagTxt = this.add.text(20, BOX_Y + 42, '', {
      fontFamily: 'serif', fontSize: '18px', fill: '#ffe8cc',
      wordWrap: { width: W - 42 }, lineSpacing: 6,
    }).setDepth(12);

    // ► continue indicator
    this.continueArrow = this.add.text(W - 28, BOX_Y + BOX_H - 16, '▶', {
      fontFamily: 'serif', fontSize: '18px', fill: '#ffcc44',
    }).setOrigin(1,1).setDepth(12).setVisible(false);
    this.tweens.add({ targets: this.continueArrow, alpha:0.2, duration:500, yoyo:true, repeat:-1 });

    // Choices container
    this.choicesContainer = this.add.container(0, 0).setDepth(15);

    // Click / tap anywhere to advance
    this.input.on('pointerdown', (ptr) => {
      // don't fire if pointer is on a choice button
      if (this.choicesVisible) return;
      this._advance();
    });
  }

  // ── Dialogue logic ────────────────────────────────────
  _loadDialogue() {
    const db = DialogueData.DB;
    this.lines   = db[this.dialogueId]?.lines || [{ speaker:'', text:'（暂无对话）', autoClose:true, noPortrait:true }];
    this.lineIdx = 0;
    this.typing  = false;
    this.choicesVisible = false;
  }

  _showLine() {
    const { width: W, height: H } = this.scale;
    const BOX_H = 160;
    const BOX_Y = H - BOX_H - 10;

    if (this.lineIdx >= this.lines.length) {
      this._closeDialogue();
      return;
    }

    const line = this.lines[this.lineIdx];

    // Process immediate effects
    if (line.effect) this._processEffect(line);

    // Portrait
    if (!line.noPortrait && line.speaker) {
      const portKey = this._portraitKey(line.speaker, line.portrait);
      this.portrait.setTexture(portKey).setVisible(true);
      this.portraitFrame.setVisible(true);
      // Emotion tint
      this._applyEmotion(line.emotion);
    } else {
      this.portrait.setVisible(false);
      this.portraitFrame.setVisible(false);
    }

    // Name
    if (line.speaker && !line.noPortrait) {
      this.nameTag.setVisible(true);
      this.nameTxt.setText(line.speaker);
    } else {
      this.nameTag.setVisible(false);
      this.nameTxt.setText('');
    }

    // Typewriter effect
    this.continueArrow.setVisible(false);
    this._typewriterText(line.text, () => {
      if (line.choices) {
        this._showChoices(line.choices, W, H);
      } else {
        this.continueArrow.setVisible(true);
        if (line.autoClose) {
          this.time.delayedCall(1200, () => this._closeDialogue());
        }
      }
    });
  }

  _typewriterText(text, onDone) {
    this.typing = true;
    this.diagTxt.setText('');
    let i = 0;
    const timer = this.time.addEvent({
      delay: 35,
      callback: () => {
        this.diagTxt.setText(text.substring(0, i + 1));
        i++;
        if (i >= text.length) {
          timer.remove();
          this.typing = false;
          onDone && onDone();
        }
      },
      repeat: text.length - 1,
    });
    this._typeTimer = timer;
    // Click to skip typewriter
    this._skipTyping = () => {
      if (this.typing) {
        timer.remove();
        this.diagTxt.setText(text);
        this.typing = false;
        onDone && onDone();
      }
    };
  }

  _advance() {
    if (this.typing) {
      this._skipTyping && this._skipTyping();
      return;
    }
    if (this.choicesVisible) return;
    this.lineIdx++;
    this._showLine();
  }

  _showChoices(choices, W, H) {
    this.choicesVisible = true;
    this.choicesContainer.removeAll(true);

    const BOX_H = 160;
    const BOX_Y = H - BOX_H - 10;
    const startY = BOX_Y - 20 - choices.length * 46;

    choices.forEach((c, i) => {
      const cy = startY + i * 46;

      // Check item requirement
      const missing = c.requireItem && !GameState.hasItem(c.requireItem);

      const bg = this.add.image(W/2, cy, missing ? 'choice_btn' : 'choice_btn').setDisplaySize(340, 38).setAlpha(missing ? 0.45 : 1);
      const label = this.add.text(W/2, cy, (missing ? `[需要${c.requireItem}] ` : '') + c.text, {
        fontFamily: 'serif', fontSize: '17px',
        fill: missing ? '#886644' : '#ffd066',
      }).setOrigin(0.5);

      if (!missing) {
        bg.setInteractive({ cursor: 'pointer' });
        bg.on('pointerover', () => bg.setTexture('choice_btn_hover'));
        bg.on('pointerout',  () => bg.setTexture('choice_btn'));
        bg.on('pointerdown', () => {
          this.choicesVisible = false;
          this.choicesContainer.removeAll(true);
          // Consume item if required
          if (c.requireItem) GameState.removeItem(c.requireItem);
          // Jump to next dialogue
          if (c.nextId === '_shop') {
            this._closeDialogue({ effect:'openShop' });
          } else if (c.nextId) {
            this.dialogueId = c.nextId;
            this._loadDialogue();
            this._showLine();
          } else {
            this._closeDialogue();
          }
        });
      }

      this.choicesContainer.add([bg, label]);
    });
  }

  _portraitKey(speaker, portraitHint) {
    if (portraitHint) return `portrait_${portraitHint}`;
    const map = {
      '李长老':  'portrait_npc_elder',
      '花月仙子':'portrait_npc_huayue',
      '剑灵女':  'portrait_npc_jianling',
      '妖后':    'portrait_npc_yaohou',
      '云游商人':'portrait_npc_merchant',
    };
    return map[speaker] || 'portrait_player';
  }

  _applyEmotion(emotion) {
    const tints = {
      happy: 0xffeeaa, sad: 0xaabbdd, surprised: 0xffffff,
      angry: 0xff8888, cold: 0xccddff, arrogant: 0xffccaa,
      touched: 0xffddcc, pleased: 0xffd088, battle_ready: 0xff9966,
      tsundere: 0xffaacc, conflicted: 0xccbbdd,
    };
    if (emotion && tints[emotion]) {
      this.portrait.setTint(tints[emotion]);
    } else {
      this.portrait.clearTint();
    }
  }

  _processEffect(line) {
    // Store effect to pass back to caller
    this.pendingEffect = line;
    if (line.effect === 'affection') {
      GameState.addAffection(line.npcId, line.val);
    }
    if (line.effect === 'addHarem') {
      GameState.addHaremMember(line.npcId);
    }
    if (line.effect === 'battle') {
      // Will trigger after close
    }
  }

  _closeDialogue(extraData = {}) {
    this.scene.stop('DialogueScene');
    this.scene.resume(this.callerScene, {
      ...extraData,
      effect: this.pendingEffect?.effect || extraData.effect,
      npcId: this.pendingEffect?.npcId  || this.npcId,
      val:   this.pendingEffect?.val,
    });
  }
}
