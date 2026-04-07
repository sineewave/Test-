// ============================================================
//  BattleScene — 回合制战斗  (横版 1280×720)
//  布局: 左(玩家区) | 中(日志+动作) | 右(怪物区)
// ============================================================
class BattleScene extends Phaser.Scene {
  constructor() { super('BattleScene'); }

  init(data) {
    this.monsterData = { ...data.monster };
    this.mobRef      = data.mobRef;
    this.callerScene = data.callerScene || 'WorldScene';
    this.monster     = { ...data.monster };
    this.playerTurn  = true;
    this.battleOver  = false;
  }

  create() {
    const { width: W, height: H } = this.scale;
    this.L  = Math.floor(W * 0.28);  // left panel width
    this.R  = Math.floor(W * 0.28);  // right panel width
    this.CX = W / 2;                 // center x

    this._drawBg(W, H);
    this._drawRightPanel(W, H);   // enemy first (lower depth)
    this._drawLeftPanel(W, H);    // player
    this._buildLog(W, H);
    this._buildActionBar(W, H);
    this._startBattle();
  }

  // ── Background ────────────────────────────────────────
  _drawBg(W, H) {
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x020015, 0x020015, 0x0e0028, 0x0e0028, 1);
    bg.fillRect(0, 0, W, H);

    // Center light column
    bg.fillStyle(0xffffff, 0.02);
    bg.fillTriangle(W/2, 0, W/2 - 200, H, W/2 + 200, H);

    // Divider lines
    bg.lineStyle(1, 0x553300, 0.6);
    bg.lineBetween(this.L, 0, this.L, H);
    bg.lineBetween(W - this.R, 0, W - this.R, H);

    // Ground stripe
    bg.fillStyle(0x110800, 0.7);
    bg.fillRect(0, H * 0.65, W, H * 0.35);
    bg.lineStyle(1, 0x553300, 0.5);
    bg.lineBetween(0, H * 0.65, W, H * 0.65);

    // Title bar
    bg.fillStyle(0x0d0500, 0.9);
    bg.fillRect(0, 0, W, 46);
    bg.lineStyle(1, 0xaa6600, 0.7);
    bg.lineBetween(0, 46, W, 46);

    this.add.text(W / 2, 23, '— 战　斗 —', {
      fontFamily:'serif', fontSize:'22px', fill:'#cc8800', letterSpacing:10,
    }).setOrigin(0.5);
  }

  // ── Enemy (right) ─────────────────────────────────────
  _drawRightPanel(W, H) {
    const m = this.monster;
    const ex = W - this.R / 2;

    this.monsterSprite = this.add.image(ex, H * 0.38, m.sprite || 'monster_slime')
      .setScale(m.isBoss ? 3.2 : 2.4).setDepth(2);

    this.add.text(ex, 58, m.name, {
      fontFamily:'serif', fontSize:'22px', fill:'#ff8866',
      stroke:'#440000', strokeThickness:3,
    }).setOrigin(0.5);

    if (m.isBoss) {
      this.add.text(ex, 83, '【BOSS】', {
        fontFamily:'serif', fontSize:'14px', fill:'#ffcc00',
      }).setOrigin(0.5);
    }

    // HP bar
    const bx = ex - 100;
    const by = m.isBoss ? 104 : 86;
    this.add.text(bx - 4, by, 'HP', { fontFamily:'serif', fontSize:'13px', fill:'#ee4444' }).setOrigin(1, 0);
    this.add.rectangle(ex, by + 7, 200, 14, 0x440000).setOrigin(0.5, 0);
    this.monHpBar = this.add.rectangle(bx, by + 7, 200, 14, 0xee3322).setOrigin(0, 0);
    this.monHpTxt = this.add.text(ex, by + 7, `${m.hp}/${m.maxHp}`, {
      fontFamily:'monospace', fontSize:'11px', fill:'#ffccaa',
    }).setOrigin(0.5, 0);

    this.tweens.add({ targets:this.monsterSprite, y:H*0.38-10, duration:1300, yoyo:true, repeat:-1, ease:'Sine.easeInOut' });
  }

  // ── Player (left) ─────────────────────────────────────
  _drawLeftPanel(W, H) {
    const p    = GameState.player;
    const st   = GameData.CULTIVATION_STAGES[p.cultivationStage];
    const lx   = this.L / 2;

    this.playerSprite = this.add.image(lx, H * 0.36, 'player').setScale(2.2).setDepth(2);

    this.add.text(lx, 58, p.name, {
      fontFamily:'serif', fontSize:'18px', fill:'#ffd066',
    }).setOrigin(0.5);
    this.add.text(lx, 80, `[${st?.name || '炼气期'}]`, {
      fontFamily:'serif', fontSize:'13px', fill:'#ffcc88',
    }).setOrigin(0.5);

    const bx = 14, by = 104;
    const bw = this.L - 28;

    // HP
    this.add.text(bx, by, 'HP', { fontFamily:'serif', fontSize:'13px', fill:'#ee4444' });
    this.add.rectangle(bx + 22, by + 7, bw - 22, 13, 0x440000).setOrigin(0, 0);
    this.playerHpBar = this.add.rectangle(bx + 22, by + 7, bw - 22, 13, 0xee3333).setOrigin(0, 0);
    this.playerHpTxt = this.add.text(this.L - 8, by + 7, '', { fontFamily:'monospace', fontSize:'11px', fill:'#ffaaaa' }).setOrigin(1, 0);

    // MP
    this.add.text(bx, by + 22, 'MP', { fontFamily:'serif', fontSize:'13px', fill:'#4488ee' });
    this.add.rectangle(bx + 22, by + 29, bw - 22, 13, 0x000044).setOrigin(0, 0);
    this.playerMpBar = this.add.rectangle(bx + 22, by + 29, bw - 22, 13, 0x2255ee).setOrigin(0, 0);
    this.playerMpTxt = this.add.text(this.L - 8, by + 29, '', { fontFamily:'monospace', fontSize:'11px', fill:'#aaccff' }).setOrigin(1, 0);

    this._refreshBars();
  }

  _refreshBars() {
    const p   = GameState.player;
    const bw  = this.L - 28 - 22;
    this.playerHpBar.setDisplaySize(Math.max(1, bw * (p.hp / p.maxHp)), 13);
    this.playerMpBar.setDisplaySize(Math.max(1, bw * (p.mp / p.maxMp)), 13);
    this.playerHpTxt.setText(`${p.hp}/${p.maxHp}`);
    this.playerMpTxt.setText(`${p.mp}/${p.maxMp}`);
  }

  _refreshMonBar() {
    const r = Math.max(0, this.monster.hp / this.monster.maxHp);
    this.monHpBar.setDisplaySize(200 * r, 14);
    this.monHpTxt.setText(`${Math.max(0,this.monster.hp)}/${this.monster.maxHp}`);
  }

  // ── Battle Log ────────────────────────────────────────
  _buildLog(W, H) {
    const lx = this.L;
    const rw = W - this.L - this.R;
    this.logBg = this.add.graphics();
    this.logBg.fillStyle(0x0d0500, 0.7);
    this.logBg.fillRoundedRect(lx + 10, H * 0.52, rw - 20, H * 0.12, 8);

    this.logTxt = this.add.text(lx + rw/2, H * 0.52 + H * 0.06, '', {
      fontFamily:'serif', fontSize:'18px', fill:'#ffeecc',
      stroke:'#000', strokeThickness:2, align:'center',
      wordWrap:{ width: rw - 40 },
    }).setOrigin(0.5);
  }

  _log(msg) {
    this.logTxt.setText(msg);
    this.tweens.add({ targets:this.logTxt, alpha:{from:0,to:1}, duration:200 });
  }

  // ── Action buttons ────────────────────────────────────
  _buildActionBar(W, H) {
    const p = GameState.player;
    this.actionBtns = [];

    const actions = [
      { label:'⚔ 普通攻击', fn:()=>this._useAttack() },
      ...p.skills.slice(0,4).map(sk => ({ label:`✨ ${sk}`, fn:()=>this._useSkill(sk) })),
      { label:'🧪 道具',    fn:()=>this._openItems()  },
      { label:'🎯 捕灵符',  fn:()=>this._tryCapture() },
      { label:'🏃 逃跑',    fn:()=>this._flee()        },
    ];

    const barY   = H * 0.68;
    const barH   = H - barY - 4;
    const bw     = (W - this.L - this.R - 20) / Math.min(actions.length, 5);
    const startX = this.L + 10;

    const rows = [];
    for (let i = 0; i < actions.length; i += 5) rows.push(actions.slice(i, i+5));

    rows.forEach((row, ri) => {
      row.forEach((act, ci) => {
        const bx  = startX + ci * bw;
        const by  = barY + ri * (barH / rows.length) + 4;
        const bh2 = barH / rows.length - 6;

        const bg  = this.add.graphics();
        const _d  = (h) => {
          bg.clear();
          bg.fillStyle(h ? 0x5a2200 : 0x1a0800, 0.92);
          bg.fillRoundedRect(bx, by, bw - 6, bh2, 7);
          bg.lineStyle(h ? 2 : 1, h ? 0xffcc33 : 0xaa6600);
          bg.strokeRoundedRect(bx, by, bw - 6, bh2, 7);
        };
        _d(false);

        const lbl = this.add.text(bx + (bw-6)/2, by + bh2/2, act.label, {
          fontFamily:'serif', fontSize:'15px', fill:'#ffd066',
        }).setOrigin(0.5);

        const hit = this.add.rectangle(bx + (bw-6)/2, by + bh2/2, bw-6, bh2, 0, 0)
          .setInteractive({ cursor:'pointer' });
        hit.on('pointerover', () => _d(true));
        hit.on('pointerout',  () => _d(false));
        hit.on('pointerdown', () => { if (this.playerTurn && !this.battleOver) act.fn(); });

        this.actionBtns.push({ bg, lbl, hit, _d });
      });
    });
  }

  _setActionsEnabled(on) {
    this.actionBtns.forEach(b => {
      b.hit.setInteractive(on);
      b.lbl.setAlpha(on ? 1 : 0.45);
    });
  }

  // ── Battle flow ───────────────────────────────────────
  _startBattle() {
    this._log(`${this.monster.name} 出现了！`);
    this.playerTurn = true;
    this._setActionsEnabled(true);
  }

  _useAttack() {
    this._setActionsEnabled(false);
    this.playerTurn = false;
    const p   = GameState.player;
    const dmg = Math.max(1, p.atk - this.monster.def + Phaser.Math.Between(-3, 6));
    this._animHit('player', () => {
      this.monster.hp -= dmg;
      this._showDmg(dmg, false);
      this._refreshMonBar();
      this._log(`你对 ${this.monster.name} 造成 ${dmg} 伤害！`);
      this._checkMonDead();
    });
  }

  _useSkill(sk) {
    const skill = GameData.SKILLS[sk];
    if (!skill) { this._useAttack(); return; }

    // Item-type skills
    if (skill.type === 'item') {
      if (skill.healHp)  { GameState.healPlayer(skill.healHp);    this._refreshBars(); this._log(`使用 ${sk}，回复 ${skill.healHp} 气血！`); this._enemyTurn(); return; }
      if (skill.gainExp) { GameState.addCultivationExp(skill.gainExp); this._log(`使用 ${sk}，获得 ${skill.gainExp} 修仙经验！`); this._enemyTurn(); return; }
    }

    const p = GameState.player;
    if (p.mp < skill.mpCost) { this._log(`灵力不足！（需要 ${skill.mpCost} MP）`); return; }

    this._setActionsEnabled(false);
    this.playerTurn = false;
    GameState.player.mp -= skill.mpCost;
    this._refreshBars();

    let dmg = skill.type === 'physical'
      ? Math.floor(p.atk * skill.dmgMult + Phaser.Math.Between(-2, 5))
      : Math.floor((p.atk * 0.7 + p.mp * 0.3) * skill.dmgMult + Phaser.Math.Between(-2, 8));
    dmg = Math.max(1, dmg - (skill.pierce ? 0 : this.monster.def));

    const col = skill.type === 'divine' ? '#ffffff' : skill.type === 'magic' ? '#88aaff' : '#ffee44';
    this._animHit('skill', () => {
      this.monster.hp -= dmg;
      this._showDmg(dmg, false, col);
      this._refreshMonBar();
      this._log(`${sk}！造成 ${dmg} 伤害！`);
      if (skill.buff === 'allUp') { GameState.player.atk = Math.floor(GameState.player.atk * 1.3); }
      this._checkMonDead(skill.debuff === 'stun');
    });
  }

  _tryCapture() {
    if (!GameState.hasItem('捕灵符')) { this._log('你没有捕灵符！'); return; }
    this._setActionsEnabled(false);
    this.playerTurn = false;
    GameState.removeItem('捕灵符');

    const hpRatio = this.monster.hp / this.monster.maxHp;
    const chance  = this.monster.isBoss ? 0.04 : (1 - hpRatio) * 0.72 + 0.12;
    const ok      = Math.random() < chance;

    this._log(ok ? '捕灵符发出金光……' : '捕灵符破碎了！');
    this.time.delayedCall(1100, () => {
      if (ok) {
        const pd = GameData.PETS[Phaser.Math.Between(0, 2)];
        this._end(true, true, pd);
      } else {
        this._log('捕捉失败！');
        this._enemyTurn();
      }
    });
  }

  _openItems() {
    const p = GameState.player;
    const { width:W, height:H } = this.scale;
    const usable = Object.keys(p.items).filter(k => p.items[k] > 0 && GameData.SKILLS[k]?.type === 'item');
    if (!usable.length) { this._log('没有可用道具！'); return; }

    const ov = this.add.rectangle(W/2, H/2, W, H, 0,0.5).setDepth(50).setInteractive();
    const bgs = [], lbls = [], hits = [];

    usable.forEach((key, i) => {
      const iy  = H/2 - (usable.length/2 - i) * 52;
      const bg  = this.add.graphics().setDepth(51);
      bg.fillStyle(0x1a0800, 0.95); bg.fillRoundedRect(W/2-150, iy-20, 300, 42, 8);
      bg.lineStyle(1,0xcc8800); bg.strokeRoundedRect(W/2-150, iy-20, 300, 42, 8);
      const lbl = this.add.text(W/2, iy, `${key}  ×${p.items[key]}`, {
        fontFamily:'serif', fontSize:'18px', fill:'#ffd066',
      }).setOrigin(0.5).setDepth(52);
      const hit = this.add.rectangle(W/2, iy, 300, 42, 0,0).setDepth(53).setInteractive({ cursor:'pointer' });
      hit.on('pointerdown', () => {
        [ov,...bgs,...lbls,...hits].forEach(o=>o.destroy());
        GameState.removeItem(key);
        this._useSkill(key);
      });
      bgs.push(bg); lbls.push(lbl); hits.push(hit);
    });

    ov.on('pointerdown', () => { [ov,...bgs,...lbls,...hits].forEach(o=>o.destroy()); });
  }

  _flee() {
    if (Math.random() < 0.6) {
      this._log('成功逃跑！');
      this.time.delayedCall(800, () => this._end(false, false, null, true));
    } else {
      this._log('逃跑失败！'); this.playerTurn = false;
      this._setActionsEnabled(false); this._enemyTurn();
    }
  }

  _enemyTurn() {
    if (this.battleOver) return;
    this.time.delayedCall(700, () => {
      if (this.battleOver) return;
      const dmg = Math.max(1, this.monster.atk - GameState.player.def + Phaser.Math.Between(-2,4));
      GameState.damagePlayer(dmg);
      this._animHit('enemy', () => {
        this._showDmg(dmg, true);
        this._refreshBars();
        this._log(`${this.monster.name} 攻击你，造成 ${dmg} 伤害！`);
        if (GameState.isPlayerDead()) this._end(false);
        else { this.playerTurn = true; this._setActionsEnabled(true); }
      });
    });
  }

  _checkMonDead(skipEnemy = false) {
    if (this.monster.hp <= 0) {
      this.monster.hp = 0; this._refreshMonBar();
      this.time.delayedCall(500, () => {
        this._log(`${this.monster.name} 被击败！`);
        this.time.delayedCall(1000, () => this._end(true));
      });
    } else {
      if (skipEnemy) { this.playerTurn = true; this._setActionsEnabled(true); }
      else this._enemyTurn();
    }
  }

  _end(won, captured=false, petData=null, fled=false) {
    if (this.battleOver) return;
    this.battleOver = true;
    this._setActionsEnabled(false);
    const m = this.monsterData;
    const result = {
      won, fled, captured, petData, monster:m, mobRef:this.mobRef,
      battleResult:true,
      expGained:  won && !captured ? m.exp  : 0,
      goldGained: won && !captured ? m.gold : 0,
      drops:      won && !captured ? (m.drop||[]) : [],
    };
    if (won && !captured) this._log(`胜利！+${m.exp} 修仙经验  +${m.gold} 金币`);
    else if (captured)    this._log('捕捉成功！');
    else if (!fled)       this._log('你被击败了……');
    this.time.delayedCall(1500, () => { this.scene.stop('BattleScene'); this.scene.resume(this.callerScene, result); });
  }

  // ── Animations ────────────────────────────────────────
  _animHit(who, cb) {
    const target = (who === 'enemy') ? this.playerSprite : this.monsterSprite;
    const offX   = (who === 'enemy') ? 20 : -20;
    this.tweens.add({ targets:target, x:target.x+offX, duration:70, yoyo:true, repeat:2,
      onComplete:() => {
        target.setTint(who === 'enemy' ? 0xff6666 : 0xffffaa);
        this.time.delayedCall(180, () => { target.clearTint(); cb && cb(); });
      },
    });
  }

  _showDmg(dmg, isPlayer, color='#ffdd44') {
    const { height:H } = this.scale;
    const tx = isPlayer ? this.L/2 : this.scale.width - this.R/2;
    const ty = H * 0.36;
    const t  = this.add.text(tx, ty - 20, `-${dmg}`, {
      fontFamily:'serif', fontSize:'30px', fill:isPlayer ? '#ff4444' : color,
      stroke:'#000', strokeThickness:3,
    }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets:t, y:ty-80, alpha:0, duration:1100, ease:'Power2', onComplete:()=>t.destroy() });
  }
}
