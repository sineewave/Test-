// ============================================================
//  BattleScene — 回合制战斗场景
// ============================================================
class BattleScene extends Phaser.Scene {
  constructor() { super('BattleScene'); }

  init(data) {
    this.monsterData  = { ...data.monster };
    this.mobRef       = data.mobRef;
    this.callerScene  = data.callerScene || 'WorldScene';
    this.monster      = { ...data.monster }; // mutable copy
    this.playerTurn   = true;
    this.battleOver   = false;
  }

  create() {
    const { width: W, height: H } = this.scale;
    this._drawBg(W, H);
    this._drawMonster(W, H);
    this._drawPlayerArea(W, H);
    this._buildActionMenu(W, H);
    this._buildBattleLog(W, H);
    this._startBattle();
  }

  // ── Background ────────────────────────────────────────
  _drawBg(W, H) {
    // Dark battle backdrop
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x050020, 0x050020, 0x100030, 0x100030, 1);
    bg.fillRect(0, 0, W, H);

    // Dramatic light column
    bg.fillStyle(0xffffff, 0.03);
    bg.fillTriangle(W/2, 0, W/2-120, H, W/2+120, H);

    // Ground line
    bg.lineStyle(2, 0x553300, 0.8);
    bg.lineBetween(0, H*0.62, W, H*0.62);
    bg.fillStyle(0x1a0a00, 0.5);
    bg.fillRect(0, H*0.62, W, H*0.38);

    // Chinese pattern border top
    bg.lineStyle(2, 0xaa6600, 0.6);
    bg.lineBetween(0, 0, W, 0);
    bg.lineBetween(0, 4, W, 4);

    // Battle title
    this.add.text(W/2, 18, '— 战斗 —', {
      fontFamily: 'serif', fontSize: '20px', fill: '#cc8800',
      letterSpacing: 8,
    }).setOrigin(0.5);
  }

  // ── Monster display ────────────────────────────────────
  _drawMonster(W, H) {
    const m = this.monster;
    // Monster sprite (large)
    this.monsterSprite = this.add.image(W/2, H * 0.32, m.sprite || 'monster_slime')
      .setScale(2.2);

    // Boss is larger
    if (m.isBoss) this.monsterSprite.setScale(3.0);

    // Monster name
    this.add.text(W/2, 46, m.name, {
      fontFamily: 'serif', fontSize: '22px', fill: '#ff8866',
      stroke: '#440000', strokeThickness: 3,
    }).setOrigin(0.5);

    if (m.isBoss) {
      this.add.text(W/2, 70, '【BOSS】', {
        fontFamily: 'serif', fontSize: '14px', fill: '#ffcc00',
      }).setOrigin(0.5);
    }

    // HP bar
    const BX = W/2 - 100;
    const BY = 88;
    this.add.rectangle(W/2, BY, 200, 14, 0x440000).setOrigin(0.5);
    this.monHpBar = this.add.rectangle(BX, BY, 200, 14, 0xee4422).setOrigin(0, 0.5);
    this.monHpTxt = this.add.text(W/2, BY, `${m.hp}/${m.maxHp}`, {
      fontFamily: 'monospace', fontSize: '11px', fill: '#ffccaa',
    }).setOrigin(0.5);

    // Idle bobbing animation
    this.tweens.add({
      targets: this.monsterSprite, y: H * 0.32 - 8,
      duration: 1200, ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
    });
  }

  // ── Player area ────────────────────────────────────────
  _drawPlayerArea(W, H) {
    const p = GameState.player;
    const stage = GameData.CULTIVATION_STAGES[p.cultivationStage];

    // Player sprite
    this.playerSprite = this.add.image(W * 0.22, H * 0.54, 'player').setScale(1.8);

    // Player stats panel
    const panBg = this.add.graphics();
    panBg.fillStyle(0x1a0800, 0.85);
    panBg.fillRoundedRect(8, H*0.65, W-16, 78, 8);
    panBg.lineStyle(1, 0x885500);
    panBg.strokeRoundedRect(8, H*0.65, W-16, 78, 8);

    const py0 = H * 0.65 + 10;
    this.add.text(14, py0, `${p.name}  [${stage?.name || '炼气期'}]`, {
      fontFamily: 'serif', fontSize: '15px', fill: '#ffd066',
    });

    // HP bar
    this.add.text(14, py0+24, 'HP', { fontFamily: 'serif', fontSize: '13px', fill: '#ee4444' });
    this.add.rectangle(W/2 - 40, py0+30, W/2+20, 12, 0x440000).setOrigin(0, 0.5);
    this.playerHpBar = this.add.rectangle(38, py0+30, W/2+20, 12, 0xee3333).setOrigin(0, 0.5);
    this.playerHpTxt = this.add.text(W - 14, py0+30, `${p.hp}/${p.maxHp}`, {
      fontFamily: 'monospace', fontSize: '11px', fill: '#ffaaaa',
    }).setOrigin(1, 0.5);

    // MP bar
    this.add.text(14, py0+44, 'MP', { fontFamily: 'serif', fontSize: '13px', fill: '#4488ee' });
    this.add.rectangle(W/2 - 40, py0+50, W/2+20, 12, 0x000044).setOrigin(0, 0.5);
    this.playerMpBar = this.add.rectangle(38, py0+50, W/2+20, 12, 0x2255ee).setOrigin(0, 0.5);
    this.playerMpTxt = this.add.text(W - 14, py0+50, `${p.mp}/${p.maxMp}`, {
      fontFamily: 'monospace', fontSize: '11px', fill: '#aaccff',
    }).setOrigin(1, 0.5);

    this._updatePlayerBars();
  }

  _updatePlayerBars() {
    const p = GameState.player;
    const { width: W, height: H } = this.scale;
    const py0 = H * 0.65 + 10;
    const maxW = W / 2 + 20;
    this.playerHpBar.setDisplaySize(maxW * (p.hp / p.maxHp), 12);
    this.playerMpBar.setDisplaySize(maxW * (p.mp / p.maxMp), 12);
    this.playerHpTxt.setText(`${p.hp}/${p.maxHp}`);
    this.playerMpTxt.setText(`${p.mp}/${p.maxMp}`);
  }

  _updateMonsterBar() {
    const m = this.monster;
    const ratio = Math.max(0, m.hp / m.maxHp);
    this.monHpBar.setDisplaySize(200 * ratio, 14);
    this.monHpTxt.setText(`${Math.max(0,m.hp)}/${m.maxHp}`);
  }

  // ── Action Menu ───────────────────────────────────────
  _buildActionMenu(W, H) {
    this.actionMenu = this.add.container(0, H * 0.76);
    const p = GameState.player;

    const actions = [
      { label: '⚔ 普通攻击', action: () => this._useAttack() },
      ...p.skills.map(sk => ({ label: `✨ ${sk}`, action: () => this._useSkill(sk) })),
      { label: '🧪 使用道具', action: () => this._openItems() },
      { label: '🎯 捕灵符',   action: () => this._tryCapture() },
      { label: '🏃 逃跑',     action: () => this._flee() },
    ];

    const cols = 2;
    const btnW = (W - 24) / cols;
    const btnH = 42;
    actions.slice(0, 6).forEach((act, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const bx  = 12 + col * btnW + btnW/2;
      const by  = row * (btnH + 6);

      const bg = this.add.graphics();
      bg.fillStyle(0x2a0e00, 0.88);
      bg.fillRoundedRect(bx - btnW/2, by, btnW - 8, btnH, 8);
      bg.lineStyle(1, 0xaa6600);
      bg.strokeRoundedRect(bx - btnW/2, by, btnW - 8, btnH, 8);

      const label = this.add.text(bx - 4, by + btnH/2, act.label, {
        fontFamily: 'serif', fontSize: '16px', fill: '#ffd066',
      }).setOrigin(0.5);

      const hitArea = this.add.rectangle(bx - 4, by + btnH/2, btnW - 8, btnH, 0, 0)
        .setInteractive({ cursor: 'pointer' });
      hitArea.on('pointerover', () => { bg.clear(); bg.fillStyle(0x5a2200, 0.9); bg.fillRoundedRect(bx-btnW/2, by, btnW-8, btnH, 8); bg.lineStyle(2,0xffcc33); bg.strokeRoundedRect(bx-btnW/2,by,btnW-8,btnH,8); });
      hitArea.on('pointerout',  () => { bg.clear(); bg.fillStyle(0x2a0e00, 0.88); bg.fillRoundedRect(bx-btnW/2, by, btnW-8, btnH, 8); bg.lineStyle(1,0xaa6600); bg.strokeRoundedRect(bx-btnW/2, by, btnW-8, btnH, 8); });
      hitArea.on('pointerdown', () => { if (this.playerTurn && !this.battleOver) act.action(); });

      this.actionMenu.add([bg, label, hitArea]);
    });
  }

  // ── Battle Log ────────────────────────────────────────
  _buildBattleLog(W, H) {
    this.logText = this.add.text(W/2, H * 0.58, '', {
      fontFamily: 'serif', fontSize: '15px', fill: '#ffeecc',
      stroke: '#000000', strokeThickness: 2,
      align: 'center', wordWrap: { width: W - 20 },
    }).setOrigin(0.5, 0);
  }

  _log(msg) {
    this.logText.setText(msg);
    this.tweens.add({ targets: this.logText, alpha: { from: 1, to: 1 }, duration: 100 });
  }

  // ── Battle flow ───────────────────────────────────────
  _startBattle() {
    this._log(`${this.monster.name} 出现了！`);
    this.playerTurn = true;
    this._enableActions(true);
  }

  _enableActions(enabled) {
    if (this.actionMenu) {
      this.actionMenu.list.forEach(child => {
        if (child.type === 'Rectangle') child.setInteractive(enabled);
      });
    }
  }

  _useAttack() {
    this._enableActions(false);
    this.playerTurn = false;
    const p = GameState.player;
    const dmg = Math.max(1, p.atk - this.monster.def + Phaser.Math.Between(-3, 5));
    this._animAttack('player', () => {
      this.monster.hp -= dmg;
      this._showDmgNum(dmg, this.monsterSprite.x, this.monsterSprite.y, '#ffdd44');
      this._updateMonsterBar();
      this._log(`你对 ${this.monster.name} 造成了 ${dmg} 点伤害！`);
      this._checkMonsterDead();
    });
  }

  _useSkill(skillName) {
    const sk = GameData.SKILLS[skillName];
    if (!sk) { this._useAttack(); return; }

    // Item skills
    if (sk.type === 'item') {
      if (sk.healHp) { GameState.healPlayer(sk.healHp); this._updatePlayerBars(); this._log(`使用 ${skillName}，恢复 ${sk.healHp} 点气血！`); this._enemyTurn(); return; }
      if (sk.gainExp) { const st = GameState.addCultivationExp(sk.gainExp); this._log(`使用 ${skillName}，获得 ${sk.gainExp} 点修仙经验！`); this._enemyTurn(); return; }
    }

    const p = GameState.player;
    if (p.mp < sk.mpCost) { this._log(`灵力不足，无法使用 ${skillName}！`); return; }

    this._enableActions(false);
    this.playerTurn = false;
    GameState.player.mp -= sk.mpCost;
    this._updatePlayerBars();

    let dmg;
    if (sk.type === 'physical') {
      dmg = Math.floor(p.atk * sk.dmgMult + Phaser.Math.Between(-2, 4));
    } else {
      dmg = Math.floor((p.atk * 0.7 + p.mp * 0.3) * sk.dmgMult + Phaser.Math.Between(-2, 6));
    }
    dmg = Math.max(1, dmg - (sk.pierce ? 0 : this.monster.def));

    const skillColor = sk.type === 'physical' ? '#ffee44' : sk.type === 'divine' ? '#ffffff' : '#88aaff';
    this._animAttack('skill', () => {
      if (sk.aoe) this.monster.hp -= dmg;
      else this.monster.hp -= dmg;
      this._showDmgNum(dmg, this.monsterSprite.x, this.monsterSprite.y, skillColor);
      this._updateMonsterBar();
      this._log(`${skillName}！对 ${this.monster.name} 造成 ${dmg} 点伤害！`);

      if (sk.debuff === 'stun') {
        this._log(`${this.monster.name} 被昏迷了！`);
        this._checkMonsterDead(true); // skip enemy turn
        return;
      }
      if (sk.buff === 'allUp') {
        GameState.player.atk = Math.floor(GameState.player.atk * 1.3);
        this._log('你的全属性大幅提升！');
      }
      this._checkMonsterDead();
    });
  }

  _tryCapture() {
    if (!GameState.hasItem('捕灵符')) {
      this._log('你没有捕灵符！');
      return;
    }
    this._enableActions(false);
    this.playerTurn = false;
    GameState.removeItem('捕灵符');

    // Capture success depends on monster HP ratio and rarity
    const hpRatio = this.monster.hp / this.monster.maxHp;
    const chance  = this.monster.isBoss ? 0.05 : (1 - hpRatio) * 0.7 + 0.15;
    const success = Math.random() < chance;

    this._log(success ? '捕灵符发出金光……' : '捕灵符破碎了……');

    this.time.delayedCall(1200, () => {
      if (success) {
        // Find matching pet data
        const petData = GameData.PETS.find(pt => {
          // Map monster to pet by rough matching
          const monId = this.monsterData.id;
          if (monId.includes('fox')) return pt.id === 'fox_cub';
          if (monId.includes('wolf')) return pt.id === 'spirit_cat';
          if (monId.includes('ghost')) return pt.id === 'spirit_cat';
          return pt;
        }) || GameData.PETS[0];

        this._endBattle(true, true, petData);
      } else {
        this._log('捕捉失败！');
        this._enemyTurn();
      }
    });
  }

  _openItems() {
    const p = GameState.player;
    const { width: W, height: H } = this.scale;
    const usable = ['回气丹','灵石'];
    const owned = usable.filter(k => GameState.hasItem(k));
    if (owned.length === 0) { this._log('你没有可用的道具！'); return; }

    // Simple inline item picker
    const overlay = this.add.rectangle(W/2, H/2, W, H, 0x000000, 0.5).setDepth(50).setInteractive();
    const panel = this.add.graphics().setDepth(51);
    panel.fillStyle(0x1a0800, 0.95);
    panel.fillRoundedRect(W/2-160, H/2-80, 320, owned.length*50+60, 12);
    panel.lineStyle(2, 0xcc8800);
    panel.strokeRoundedRect(W/2-160, H/2-80, 320, owned.length*50+60, 12);

    const title = this.add.text(W/2, H/2-62, '选择道具', { fontFamily:'serif', fontSize:'18px', fill:'#ffd066' }).setOrigin(0.5).setDepth(52);
    const btns = [];

    owned.forEach((itemKey, i) => {
      const iy = H/2 - 30 + i * 50;
      const itemInfo = GameData.ITEMS[itemKey];
      const count = p.items[itemKey] || 0;

      const bg = this.add.graphics().setDepth(52);
      bg.fillStyle(0x2a0e00, 0.9); bg.fillRoundedRect(W/2-130, iy-18, 260, 40, 8);
      bg.lineStyle(1,0xaa7700); bg.strokeRoundedRect(W/2-130, iy-18, 260, 40, 8);

      const lbl = this.add.text(W/2, iy, `${itemKey} ×${count}  ${itemInfo?.desc||''}`, {
        fontFamily:'serif', fontSize:'15px', fill:'#ffd066',
      }).setOrigin(0.5).setDepth(53);

      const hit = this.add.rectangle(W/2, iy, 260, 40, 0,0).setDepth(54).setInteractive({ cursor:'pointer' });
      hit.on('pointerdown', () => {
        btns.forEach(b => b.destroy());
        [overlay, panel, title].forEach(o => o.destroy());
        // Use item
        this._useSkill(itemKey);
        GameState.removeItem(itemKey);
        this._updatePlayerBars();
      });

      btns.push(bg, lbl, hit);
    });

    // Cancel
    overlay.on('pointerdown', () => {
      btns.forEach(b => b.destroy());
      [overlay, panel, title].forEach(o => o.destroy());
    });
  }

  _flee() {
    const success = Math.random() < 0.6;
    if (success) {
      this._log('你逃脱了战斗！');
      this.time.delayedCall(900, () => this._endBattle(false, false, null, true));
    } else {
      this._log('逃跑失败！');
      this.playerTurn = false;
      this._enableActions(false);
      this._enemyTurn();
    }
  }

  _enemyTurn() {
    if (this.battleOver) return;
    const m = this.monster;
    this.time.delayedCall(800, () => {
      if (this.battleOver) return;
      // Enemy attacks
      const dmg = Math.max(1, m.atk - GameState.player.def + Phaser.Math.Between(-2, 4));
      GameState.damagePlayer(dmg);
      this._animAttack('enemy', () => {
        this._showDmgNum(dmg, this.playerSprite.x, this.playerSprite.y, '#ff4444');
        this._updatePlayerBars();
        this._log(`${m.name} 对你造成了 ${dmg} 点伤害！`);
        if (GameState.isPlayerDead()) {
          this._endBattle(false);
        } else {
          this.playerTurn = true;
          this._enableActions(true);
        }
      });
    });
  }

  _checkMonsterDead(skipEnemyTurn = false) {
    if (this.monster.hp <= 0) {
      this.monster.hp = 0;
      this._updateMonsterBar();
      this.time.delayedCall(600, () => {
        this._log(`${this.monster.name} 被击败了！`);
        this.time.delayedCall(1000, () => this._endBattle(true));
      });
    } else {
      if (skipEnemyTurn) {
        this.playerTurn = true;
        this._enableActions(true);
      } else {
        this._enemyTurn();
      }
    }
  }

  _endBattle(won, captured = false, petData = null, fled = false) {
    if (this.battleOver) return;
    this.battleOver = true;
    this._enableActions(false);

    const m = this.monsterData;
    const result = {
      won,
      fled,
      captured,
      petData,
      monster: m,
      mobRef:  this.mobRef,
      battleResult: true,
      expGained:  won && !captured ? m.exp  : 0,
      goldGained: won && !captured ? m.gold : 0,
      drops:      won && !captured ? m.drop : [],
    };

    if (won && !captured) {
      this._log(`胜利！获得 ${m.exp} 修仙经验，${m.gold} 金币！`);
    } else if (captured) {
      this._log(`捕捉成功！`);
    } else if (!fled) {
      this._log('你被击败了……');
    }

    this.time.delayedCall(1500, () => {
      this.scene.stop('BattleScene');
      this.scene.resume(this.callerScene, result);
    });
  }

  // ── Animations ────────────────────────────────────────
  _animAttack(who, onDone) {
    const target = who === 'player' || who === 'skill' ? this.monsterSprite : this.playerSprite;
    this.tweens.add({
      targets: target,
      x: target.x + (who === 'enemy' ? 20 : -20),
      duration: 80, yoyo: true, repeat: 2,
      onComplete: () => {
        target.setTint(who === 'enemy' ? 0xff6666 : 0xffffaa);
        this.time.delayedCall(200, () => {
          target.clearTint();
          onDone && onDone();
        });
      },
    });
  }

  _showDmgNum(dmg, x, y, color) {
    const { height: H } = this.scale;
    const txt = this.add.text(x, y - 20, `-${dmg}`, {
      fontFamily: 'serif', fontSize: '26px', fill: color,
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(30);
    this.tweens.add({
      targets: txt, y: y - 60, alpha: 0, duration: 1100,
      ease: 'Power2', onComplete: () => txt.destroy(),
    });
  }
}
