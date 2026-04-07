// ============================================================
//  WorldScene — 大地图探险主场景
// ============================================================
class WorldScene extends Phaser.Scene {
  constructor() { super('WorldScene'); }

  create() {
    const { width: W, height: H } = this.scale;
    this.T = GameData.TILE_SIZE;
    this.mapCols = GameData.MAP_COLS;
    this.mapRows = GameData.MAP_ROWS;

    this._buildMap();
    this._spawnNPCs();
    this._spawnMonsters();
    this._createPlayer();
    this._setupCamera(W, H);
    this._setupInput(W, H);
    this._setupCollision();

    // event listener from other scenes
    this.events.on('resume', this._onResume, this);

    // show intro dialogue on first play
    if (!GameState.getFlag('intro_shown')) {
      GameState.setFlag('intro_shown');
      this.time.delayedCall(600, () => this._triggerDialogue('intro', 'elder_li'));
    }
  }

  update() {
    this._handleMovement();
    this._checkInteractions();
    this._updateMonsters();
  }

  // ── Map ────────────────────────────────────────────────
  _buildMap() {
    const T = this.T;
    const tileKeys = ['tile_grass','tile_path','tile_water','tile_tree','tile_rock','tile_flowers','tile_ruin','tile_house','tile_castle'];
    this.mapLayer  = this.add.layer();
    this.solidTiles = new Set(); // store "tx,ty" strings for solid tiles

    GameData.WORLD_MAP.forEach((row, ry) => {
      row.forEach((tileId, rx) => {
        const key = tileKeys[tileId] || 'tile_grass';
        const img = this.add.image(rx * T + T/2, ry * T + T/2, key);
        this.mapLayer.add(img);
        // solid tiles: trees, rocks, water, castle wall, house
        if ([2,3,4,8].includes(tileId)) {
          this.solidTiles.add(`${rx},${ry}`);
        }
      });
    });
  }

  isSolid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.mapCols || ty >= this.mapRows) return true;
    if (this.solidTiles.has(`${tx},${ty}`)) return true;
    return false;
  }

  // ── NPCs ───────────────────────────────────────────────
  _spawnNPCs() {
    const T = this.T;
    this.npcs = [];
    GameData.NPCS.forEach(npcData => {
      const x = npcData.tileX * T + T/2;
      const y = npcData.tileY * T + T/2;
      const sprite = this.add.image(x, y, npcData.sprite).setDepth(1);
      sprite.setTint(npcData.color);

      // Name label
      const label = this.add.text(x, y - T/2 - 4, npcData.name, {
        fontFamily: 'serif', fontSize: '13px', fill: '#ffd066',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(2);

      // Interaction bubble
      const bubble = this.add.text(x, y - T - 4, '!', {
        fontFamily: 'serif', fontSize: '22px', fill: '#ffee00',
        stroke: '#aa5500', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(3).setVisible(false);
      this.tweens.add({ targets: bubble, y: bubble.y - 6, duration: 700, yoyo: true, repeat: -1 });

      this.npcs.push({ data: npcData, sprite, label, bubble, tileX: npcData.tileX, tileY: npcData.tileY });
    });
  }

  // ── Monsters ───────────────────────────────────────────
  _spawnMonsters() {
    const T = this.T;
    this.monsters = [];
    GameData.MONSTER_SPAWNS.forEach(spawn => {
      for (let i = 0; i < spawn.count; i++) {
        const tx = Phaser.Math.Between(spawn.minX, spawn.maxX);
        const ty = Phaser.Math.Between(spawn.minY, spawn.maxY);
        if (this.isSolid(tx, ty)) continue;

        const mData = GameData.MONSTERS.find(m => m.id === spawn.monsterId);
        if (!mData) continue;

        const x = tx * T + T/2;
        const y = ty * T + T/2;
        const sprite = this.add.image(x, y, mData.sprite).setDepth(1);

        // HP bar above monster
        const barBg = this.add.rectangle(x, y - T/2 - 4, 38, 6, 0x440000).setDepth(2);
        const barFg = this.add.rectangle(x - 19, y - T/2 - 4, 38, 6, 0xee2222).setOrigin(0,0.5).setDepth(2);

        const mob = {
          data: mData, sprite, barBg, barFg,
          tileX: tx, tileY: ty,
          hp: mData.hp, maxHp: mData.hp,
          alive: true,
          moveTimer: 0,
          moveInterval: Phaser.Math.Between(2000, 5000),
        };
        this.monsters.push(mob);

        // Idle float
        this.tweens.add({ targets: sprite, y: y - 4, duration: Phaser.Math.Between(900,1500), yoyo:true, repeat:-1, delay: Phaser.Math.Between(0,600) });
      }
    });
  }

  _updateMonsters() {
    const now = this.time.now;
    this.monsters.forEach(mob => {
      if (!mob.alive) return;
      if (now > mob.moveTimer) {
        mob.moveTimer = now + mob.moveInterval;
        // random wander
        const dirs = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}];
        const d = Phaser.Utils.Array.GetRandom(dirs);
        const nx = mob.tileX + d.dx;
        const ny = mob.tileY + d.dy;
        if (!this.isSolid(nx, ny) && !this._npcAt(nx,ny)) {
          mob.tileX = nx; mob.tileY = ny;
          const px = nx * this.T + this.T/2;
          const py = ny * this.T + this.T/2;
          this.tweens.add({ targets: mob.sprite, x: px, y: py, duration: 400 });
          mob.barBg.setPosition(px, py - this.T/2 - 4);
          mob.barFg.setPosition(px - 19, py - this.T/2 - 4);
        }
      }
    });
  }

  // ── Player ─────────────────────────────────────────────
  _createPlayer() {
    const T = this.T;
    const p  = GameState.player;
    const px = p.mapX * T + T/2;
    const py = p.mapY * T + T/2;

    this.playerSprite = this.add.image(px, py, 'player').setDepth(5);

    // Selection ring
    this.playerRing = this.add.circle(px, py, T/2 - 2, 0x00ffff, 0)
      .setDepth(4).setStrokeStyle(2, 0x44ffff, 0.8);

    this.playerTileX = p.mapX;
    this.playerTileY = p.mapY;
    this.isMoving = false;
    this.moveTarget = null;
    this.moveQueue = [];
  }

  // ── Camera ────────────────────────────────────────────
  _setupCamera(W, H) {
    const T  = this.T;
    const mw = this.mapCols * T;
    const mh = this.mapRows * T;
    this.cameras.main.setBounds(0, 0, mw, mh);
    this.cameras.main.startFollow(this.playerSprite, true, 0.12, 0.12);
    this.cameras.main.setZoom(1);
  }

  // ── Input / Touch ─────────────────────────────────────
  _setupInput(W, H) {
    // Keyboard
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({ up:'W', down:'S', left:'A', right:'D' });
    this.keyLast = 0;

    // Click / tap to move
    this.input.on('pointerdown', pointer => {
      if (this.dialogueActive) return;
      // Convert screen -> world
      const worldX = pointer.worldX;
      const worldY = pointer.worldY;
      const tx = Math.floor(worldX / this.T);
      const ty = Math.floor(worldY / this.T);
      if (!this.isSolid(tx, ty)) {
        this._pathfindTo(tx, ty);
      }
    });

    // Virtual D-pad (if on mobile)
    this._createDPad(W, H);
  }

  _createDPad(W, H) {
    const PAD_X = 80;
    const PAD_Y = H - 90;
    const BTN_R = 28;
    const dirs = [
      { label: '▲', dx:0,  dy:-1, ox:0,   oy:-50 },
      { label: '▼', dx:0,  dy:1,  ox:0,   oy:50  },
      { label: '◀', dx:-1, dy:0,  ox:-50, oy:0   },
      { label: '▶', dx:1,  dy:0,  ox:50,  oy:0   },
    ];
    this.dpadActive = null;
    dirs.forEach(d => {
      const btn = this.add.circle(PAD_X + d.ox, PAD_Y + d.oy, BTN_R, 0xffffff, 0.12)
        .setScrollFactor(0).setDepth(20).setInteractive();
      this.add.text(PAD_X + d.ox, PAD_Y + d.oy, d.label, {
        fontSize: '18px', fill: '#ffffff88',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(21);

      btn.on('pointerdown', () => { this.dpadActive = { dx:d.dx, dy:d.dy }; });
      btn.on('pointerup',   () => { this.dpadActive = null; });
      btn.on('pointerout',  () => { this.dpadActive = null; });
    });
  }

  _handleMovement() {
    if (this.dialogueActive || this.isMoving) return;
    const now = this.time.now;
    if (now - this.keyLast < 180) return;

    let dx = 0, dy = 0;
    if (this.cursors.left.isDown  || this.wasd.left.isDown)  dx = -1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) dx =  1;
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    dy = -1;
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  dy =  1;

    if (this.dpadActive) { dx = this.dpadActive.dx; dy = this.dpadActive.dy; }

    if (dx !== 0 || dy !== 0) {
      this.keyLast = now;
      this._tryMove(this.playerTileX + dx, this.playerTileY + dy);
    }

    // Process queued path
    if (!this.isMoving && this.moveQueue.length > 0) {
      const next = this.moveQueue.shift();
      this._tryMove(next.x, next.y, true);
    }
  }

  _tryMove(tx, ty, fromQueue = false) {
    if (this.isSolid(tx, ty)) return;
    // check if NPC is there — if so, interact
    const npc = this._npcAt(tx, ty);
    if (npc) { this._interactNPC(npc); return; }
    // check monster
    const mob = this._monsterAt(tx, ty);
    if (mob) { this._startBattle(mob); return; }

    this.isMoving = true;
    this.playerTileX = tx;
    this.playerTileY = ty;
    GameState.player.mapX = tx;
    GameState.player.mapY = ty;

    const px = tx * this.T + this.T/2;
    const py = ty * this.T + this.T/2;

    this.tweens.add({
      targets: [this.playerSprite, this.playerRing],
      x: px, y: py,
      duration: 160,
      ease: 'Linear',
      onComplete: () => { this.isMoving = false; },
    });
  }

  _pathfindTo(tx, ty) {
    // Simple BFS pathfinding
    const start = { x: this.playerTileX, y: this.playerTileY };
    const goal  = { x: tx, y: ty };
    if (start.x === goal.x && start.y === goal.y) return;

    const visited = new Set();
    const queue = [{ ...start, path: [] }];
    const key = (p) => `${p.x},${p.y}`;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === goal.x && cur.y === goal.y) {
        this.moveQueue = cur.path.concat([{ x: goal.x, y: goal.y }]);
        return;
      }
      if (visited.has(key(cur))) continue;
      visited.add(key(cur));
      if (visited.size > 400) break; // limit search

      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (!visited.has(`${nx},${ny}`) && !this.isSolid(nx, ny)) {
          queue.push({ x:nx, y:ny, path:[...cur.path, {x:cur.x, y:cur.y}] });
        }
      }
    }
  }

  // ── Interactions ───────────────────────────────────────
  _checkInteractions() {
    const px = this.playerTileX;
    const py = this.playerTileY;

    this.npcs.forEach(npc => {
      const dist = Math.abs(npc.tileX - px) + Math.abs(npc.tileY - py);
      npc.bubble.setVisible(dist <= 2 && !this.dialogueActive);
    });
  }

  _npcAt(tx, ty) {
    return this.npcs.find(n => n.tileX === tx && n.tileY === ty) || null;
  }

  _monsterAt(tx, ty) {
    return this.monsters.find(m => m.alive && m.tileX === tx && m.tileY === ty) || null;
  }

  _interactNPC(npc) {
    const hm = GameState.getHaremMember(npc.data.id);
    let dialogueId = npc.data.dialogue;

    // if already in harem, use different dialogue
    if (hm && npc.data.role === 'romance') {
      dialogueId = this._getHaremDialogue(npc.data.id, hm.affection);
    }

    this._triggerDialogue(dialogueId, npc.data.id);
  }

  _getHaremDialogue(npcId, affection) {
    const dailyMap = {
      hua_yue:  affection >= 80 ? 'huayue_harem' : 'huayue_intro',
      jian_ling:affection >= 80 ? 'jianling_harem': 'jianling_intro',
      yao_hou:  affection >= 80 ? 'yaohou_harem' : 'yaohou_intro',
    };
    return dailyMap[npcId] || 'merchant';
  }

  _triggerDialogue(dialogueId, npcId) {
    if (this.dialogueActive) return;
    this.dialogueActive = true;

    const dialogueScene = this.scene.get('UIScene');
    this.scene.pause('WorldScene');
    this.scene.launch('DialogueScene', {
      dialogueId,
      npcId,
      callerScene: 'WorldScene',
    });
  }

  _startBattle(mob) {
    if (!mob.alive) return;
    this.scene.pause('WorldScene');
    this.scene.launch('BattleScene', {
      monster: { ...mob.data, hp: mob.hp, maxHp: mob.maxHp },
      mobRef: mob,
      callerScene: 'WorldScene',
    });
  }

  _onResume(sys, data) {
    this.dialogueActive = false;
    this.moveQueue = [];
    if (!data) return;

    // Handle dialogue effects
    if (data.effect === 'addHarem') {
      GameState.addHaremMember(data.npcId);
      this._showWorldMsg(`${GameData.NPCS.find(n=>n.id===data.npcId)?.name} 加入了你的后宫！`);
    }
    if (data.effect === 'affection') {
      GameState.addAffection(data.npcId, data.val);
      const h = GameState.getHaremMember(data.npcId);
      const name = GameData.NPCS.find(n=>n.id===data.npcId)?.name;
      if (h) this._showWorldMsg(`${name} 好感度: ${h.affection}/100`);
    }
    if (data.effect === 'openShop') {
      this._openShop();
    }
    if (data.battleResult) {
      this._handleBattleResult(data);
    }
    if (data.captured) {
      this._handleCapture(data);
    }
  }

  _handleBattleResult({ won, monster, mobRef, expGained, goldGained, drops }) {
    if (won) {
      // Remove monster from map
      if (mobRef) {
        mobRef.alive = false;
        mobRef.sprite.setVisible(false);
        mobRef.barBg.setVisible(false);
        mobRef.barFg.setVisible(false);
        // Respawn after 30 seconds
        this.time.delayedCall(30000, () => {
          mobRef.alive = true;
          mobRef.tileX = mobRef.data.tileX || Phaser.Math.Between(2,8);
          mobRef.tileY = mobRef.data.tileY || Phaser.Math.Between(2,8);
          mobRef.hp = mobRef.maxHp;
          mobRef.sprite.setPosition(mobRef.tileX * this.T + this.T/2, mobRef.tileY * this.T + this.T/2);
          mobRef.sprite.setVisible(true);
          mobRef.barBg.setVisible(true);
          mobRef.barFg.setVisible(true);
        });
      }

      // Add rewards
      GameState.addGold(goldGained || 0);
      drops && drops.forEach(item => GameState.addItem(item));
      const stage = GameState.addCultivationExp(expGained || 0);

      let msg = `战斗胜利！获得 ${goldGained || 0} 金币`;
      if (stage) msg += `\n🎉 突破至 ${stage.name}！`;
      this._showWorldMsg(msg);
    } else {
      // Defeated — revive at village
      GameState.player.hp = Math.floor(GameState.player.maxHp * 0.3);
      GameState.player.mapX = 12;
      GameState.player.mapY = 10;
      this.playerTileX = 12;
      this.playerTileY = 10;
      const px = 12 * this.T + this.T/2;
      const py = 10 * this.T + this.T/2;
      this.playerSprite.setPosition(px, py);
      this.playerRing.setPosition(px, py);
      this._showWorldMsg('你被击败了，在村庄苏醒……');
    }
  }

  _handleCapture({ petData, success }) {
    if (success) {
      if (GameState.addPet(petData)) {
        this._showWorldMsg(`成功捕捉 ${petData.name}！`);
      } else {
        this._showWorldMsg('灵宠栏已满（最多6只）');
      }
    } else {
      this._showWorldMsg('捕捉失败，灵宠逃脱了……');
    }
  }

  _openShop() {
    // Launch shop UI via UIScene
    const uiScene = this.scene.get('UIScene');
    if (uiScene) uiScene.openShop();
  }

  _showWorldMsg(msg) {
    const { width: W } = this.scale;
    const t = this.add.text(W/2, 80, msg, {
      fontFamily: 'serif', fontSize: '17px', fill: '#ffd066',
      backgroundColor: '#1a0a00cc', padding: { x:14, y:8 },
      align: 'center', wordWrap: { width: W - 40 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(100);
    this.tweens.add({ targets: t, alpha:0, delay:2800, duration:700, onComplete:()=>t.destroy() });
  }

  _setupCollision() {
    // handled via isSolid() in _tryMove
  }
}
