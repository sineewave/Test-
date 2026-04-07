// ============================================================
//  WorldScene — 大地图探险主场景  (横版 1280×720)
// ============================================================
class WorldScene extends Phaser.Scene {
  constructor() { super('WorldScene'); }

  create() {
    const { width: W, height: H } = this.scale;
    this.T       = GameData.TILE_SIZE;
    this.mapCols = GameData.MAP_COLS;
    this.mapRows = GameData.MAP_ROWS;

    this._buildMap();
    this._spawnNPCs();
    this._spawnMonsters();
    this._createPlayer();
    this._setupCamera(W, H);
    this._setupInput();
    this._setupInteractKey();

    // UIScene runs in parallel (HUD overlay)
    if (!this.scene.isActive('UIScene')) {
      this.scene.launch('UIScene');
    }

    // Listen for resume from Dialogue / Battle
    this.events.on('resume', this._onResume, this);

    // Show intro on first play
    if (!GameState.getFlag('intro_shown')) {
      GameState.setFlag('intro_shown');
      this.time.delayedCall(400, () => this._triggerDialogue('intro', 'elder_li'));
    }
  }

  update() {
    if (!this.input || !this.input.keyboard) return;
    this._handleMovement();
    this._checkProximity();
    this._updateMonsters();
  }

  // ── Map ───────────────────────────────────────────────
  _buildMap() {
    const T = this.T;
    const keys = ['tile_grass','tile_path','tile_water','tile_tree',
                  'tile_rock','tile_flowers','tile_ruin','tile_house','tile_castle'];
    this.solidTiles = new Set();
    this.mapLayer   = this.add.layer();

    GameData.WORLD_MAP.forEach((row, ry) => {
      row.forEach((id, rx) => {
        const img = this.add.image(rx * T + T/2, ry * T + T/2, keys[id] || 'tile_grass');
        this.mapLayer.add(img);
        if ([2, 3, 4, 8].includes(id)) this.solidTiles.add(`${rx},${ry}`);
      });
    });
  }

  isSolid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.mapCols || ty >= this.mapRows) return true;
    return this.solidTiles.has(`${tx},${ty}`);
  }

  // ── NPCs ──────────────────────────────────────────────
  _spawnNPCs() {
    const T = this.T;
    this.npcs = [];
    GameData.NPCS.forEach(d => {
      const x = d.tileX * T + T/2, y = d.tileY * T + T/2;
      const sprite = this.add.image(x, y, d.sprite).setDepth(1).setTint(d.color);
      const label  = this.add.text(x, y - T/2 - 4, d.name, {
        fontFamily:'serif', fontSize:'13px', fill:'#ffd066',
        stroke:'#000', strokeThickness:3,
      }).setOrigin(0.5, 1).setDepth(2);
      const bubble = this.add.text(x, y - T - 2, '❗', {
        fontSize:'20px',
      }).setOrigin(0.5, 1).setDepth(3).setVisible(false);
      this.tweens.add({ targets:bubble, y:bubble.y - 5, duration:700, yoyo:true, repeat:-1 });
      this.npcs.push({ data:d, sprite, label, bubble, tileX:d.tileX, tileY:d.tileY });
    });
  }

  // ── Monsters ──────────────────────────────────────────
  _spawnMonsters() {
    const T = this.T;
    this.monsters = [];
    GameData.MONSTER_SPAWNS.forEach(spawn => {
      for (let i = 0; i < spawn.count; i++) {
        const tx = Phaser.Math.Between(spawn.minX, spawn.maxX);
        const ty = Phaser.Math.Between(spawn.minY, spawn.maxY);
        if (this.isSolid(tx, ty)) continue;
        const md = GameData.MONSTERS.find(m => m.id === spawn.monsterId);
        if (!md) continue;
        const x = tx * T + T/2, y = ty * T + T/2;
        const sprite = this.add.image(x, y, md.sprite).setDepth(1);
        const barBg  = this.add.rectangle(x, y - T/2 - 5, 40, 6, 0x440000).setDepth(2);
        const barFg  = this.add.rectangle(x - 20, y - T/2 - 5, 40, 6, 0xee2222).setOrigin(0, 0.5).setDepth(2);
        const mob = { data:md, sprite, barBg, barFg, tileX:tx, tileY:ty,
                      hp:md.hp, maxHp:md.hp, alive:true,
                      moveTimer:0, moveInterval:Phaser.Math.Between(2500,6000) };
        this.monsters.push(mob);
        this.tweens.add({ targets:sprite, y:y-5, duration:Phaser.Math.Between(800,1400), yoyo:true, repeat:-1, delay:Phaser.Math.Between(0,700) });
      }
    });
  }

  _updateMonsters() {
    const now = this.time.now;
    this.monsters.forEach(mob => {
      if (!mob.alive) return;
      if (now > mob.moveTimer) {
        mob.moveTimer = now + mob.moveInterval;
        const dirs = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}];
        const d = Phaser.Utils.Array.GetRandom(dirs);
        const nx = mob.tileX + d.dx, ny = mob.tileY + d.dy;
        if (!this.isSolid(nx, ny) && !this._npcAt(nx,ny)) {
          mob.tileX = nx; mob.tileY = ny;
          const px = nx*this.T+this.T/2, py = ny*this.T+this.T/2;
          this.tweens.add({ targets:mob.sprite, x:px, y:py, duration:500 });
          mob.barBg.setPosition(px, py-this.T/2-5);
          mob.barFg.setPosition(px-20, py-this.T/2-5);
        }
      }
    });
  }

  // ── Player ────────────────────────────────────────────
  _createPlayer() {
    const T = this.T, p = GameState.player;
    const px = p.mapX*T+T/2, py = p.mapY*T+T/2;
    this.playerSprite = this.add.image(px, py, 'player').setDepth(5);
    this.playerRing   = this.add.circle(px, py, T/2-2, 0x00ffff, 0).setDepth(4).setStrokeStyle(2, 0x44ffff, 0.7);
    this.playerTileX  = p.mapX;
    this.playerTileY  = p.mapY;
    this.isMoving     = false;
    this.moveQueue    = [];
    this._lastDx      = 0;
    this._lastDy      = 0;
    this._keyLast     = 0;
  }

  // ── Camera ────────────────────────────────────────────
  _setupCamera(W, H) {
    const mw = this.mapCols * this.T, mh = this.mapRows * this.T;
    this.cameras.main.setBounds(0, 0, mw, mh);
    this.cameras.main.startFollow(this.playerSprite, true, 0.1, 0.1);
    this.cameras.main.setZoom(1.05);
  }

  // ── Input ─────────────────────────────────────────────
  _setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd    = this.input.keyboard.addKeys({ up:'W', down:'S', left:'A', right:'D' });

    // Click-to-move
    this.input.on('pointerdown', ptr => {
      if (this.dialogueActive) return;
      // Ignore clicks on HUD area (top 50px)
      if (ptr.y < 50) return;
      const tx = Math.floor(ptr.worldX / this.T);
      const ty = Math.floor(ptr.worldY / this.T);
      // If clicking on adjacent NPC, interact
      const npc = this._npcAt(tx, ty);
      if (npc) { this._interactNPC(npc); return; }
      if (!this.isSolid(tx, ty)) this._pathfindTo(tx, ty);
    });
  }

  _setupInteractKey() {
    // Space or E = interact with nearest adjacent NPC
    this.input.keyboard.on('keydown-SPACE', () => this._tryInteractNearest());
    this.input.keyboard.on('keydown-E',     () => this._tryInteractNearest());
  }

  _tryInteractNearest() {
    if (this.dialogueActive) return;
    const px = this.playerTileX, py = this.playerTileY;
    const adj = [
      this._npcAt(px,   py-1),
      this._npcAt(px,   py+1),
      this._npcAt(px-1, py),
      this._npcAt(px+1, py),
      this._npcAt(px,   py),   // standing on same tile
    ];
    const npc = adj.find(n => n != null);
    if (npc) this._interactNPC(npc);
  }

  // ── Movement ──────────────────────────────────────────
  _handleMovement() {
    if (this.dialogueActive || this.isMoving) return;

    // Process click-path queue first
    if (this.moveQueue.length > 0) {
      const next = this.moveQueue.shift();
      this._tryMove(next.x, next.y, true);
      return;
    }

    const now = this.time.now;
    let dx = 0, dy = 0;

    if      (this.cursors.left.isDown  || this.wasd.left.isDown)  dx = -1;
    else if (this.cursors.right.isDown || this.wasd.right.isDown) dx =  1;
    else if (this.cursors.up.isDown    || this.wasd.up.isDown)    dy = -1;
    else if (this.cursors.down.isDown  || this.wasd.down.isDown)  dy =  1;

    if (dx === 0 && dy === 0) {
      // No key held: reset repeat state so next press is instant
      this._lastDx = 0; this._lastDy = 0; this._keyLast = 0;
      return;
    }

    // First press in this direction = instant; held = 130 ms repeat
    const dirChanged = (dx !== this._lastDx || dy !== this._lastDy);
    if (!dirChanged && now - this._keyLast < 130) return;

    this._lastDx  = dx;
    this._lastDy  = dy;
    this._keyLast = now;
    this._tryMove(this.playerTileX + dx, this.playerTileY + dy);
  }

  _tryMove(tx, ty, fromQueue = false) {
    if (this.isSolid(tx, ty)) return;
    const npc = this._npcAt(tx, ty);
    if (npc && !fromQueue) { this._interactNPC(npc); return; }
    const mob = this._monsterAt(tx, ty);
    if (mob)  { this._startBattle(mob); return; }

    this.isMoving = true;
    this.playerTileX = tx; this.playerTileY = ty;
    GameState.player.mapX = tx; GameState.player.mapY = ty;

    const px = tx*this.T+this.T/2, py = ty*this.T+this.T/2;
    this.tweens.add({
      targets: [this.playerSprite, this.playerRing],
      x:px, y:py, duration:140, ease:'Linear',
      onComplete: () => { this.isMoving = false; },
    });
  }

  // Simple BFS pathfind
  _pathfindTo(tx, ty) {
    const start = { x:this.playerTileX, y:this.playerTileY };
    if (start.x === tx && start.y === ty) return;
    const visited = new Set(), queue = [{ ...start, path:[] }];
    const key = p => `${p.x},${p.y}`;
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === tx && cur.y === ty) {
        this.moveQueue = [...cur.path, {x:tx,y:ty}];
        return;
      }
      if (visited.has(key(cur))) continue;
      visited.add(key(cur));
      if (visited.size > 500) break;
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx=cur.x+dx, ny=cur.y+dy;
        if (!visited.has(`${nx},${ny}`) && !this.isSolid(nx,ny))
          queue.push({ x:nx,y:ny, path:[...cur.path,{x:cur.x,y:cur.y}] });
      }
    }
  }

  // ── Proximity check ───────────────────────────────────
  _checkProximity() {
    const px = this.playerTileX, py = this.playerTileY;
    this.npcs.forEach(npc => {
      const dist = Math.abs(npc.tileX - px) + Math.abs(npc.tileY - py);
      npc.bubble.setVisible(dist <= 2 && !this.dialogueActive);
    });
  }

  _npcAt(tx, ty)     { return this.npcs.find(n => n.tileX === tx && n.tileY === ty) || null; }
  _monsterAt(tx, ty) { return this.monsters.find(m => m.alive && m.tileX === tx && m.tileY === ty) || null; }

  // ── NPC Interaction ───────────────────────────────────
  _interactNPC(npc) {
    if (this.dialogueActive) return;
    const hm = GameState.getHaremMember(npc.data.id);
    let dlgId = npc.data.dialogue;
    if (hm && npc.data.role === 'romance') {
      if (hm.affection >= 80) dlgId = `${npc.data.id.replace('_','')}_harem`.replace('elder_li','elder_li');
    }
    this._triggerDialogue(dlgId, npc.data.id);
  }

  _triggerDialogue(dialogueId, npcId) {
    if (this.dialogueActive) return;
    this.dialogueActive = true;
    this.moveQueue = [];
    this.scene.pause('WorldScene');
    this.scene.launch('DialogueScene', { dialogueId, npcId, callerScene:'WorldScene' });
  }

  _startBattle(mob) {
    if (!mob.alive || this.dialogueActive) return;
    this.moveQueue = [];
    this.scene.pause('WorldScene');
    this.scene.launch('BattleScene', {
      monster:{ ...mob.data, hp:mob.hp, maxHp:mob.maxHp },
      mobRef:mob, callerScene:'WorldScene',
    });
  }

  // ── Resume from Dialogue / Battle ─────────────────────
  _onResume(sys, data) {
    this.dialogueActive = false;
    this.moveQueue      = [];
    this._keyLast       = 0; // reset repeat so next keypress is instant

    if (!data) return;

    if (data.effect === 'addHarem') {
      GameState.addHaremMember(data.npcId);
      const name = GameData.NPCS.find(n=>n.id===data.npcId)?.name;
      this._toast(`${name} 加入了你的后宫！`, '#ffaacc');
    }
    if (data.effect === 'affection') {
      const h = GameState.getHaremMember(data.npcId);
      const name = GameData.NPCS.find(n=>n.id===data.npcId)?.name;
      if (h) this._toast(`${name} 好感度 ${h.affection}/100`, '#ffaaee');
    }
    if (data.effect === 'openShop') {
      const ui = this.scene.get('UIScene');
      if (ui) ui.openPanel('shop');
    }
    if (data.battleResult) this._handleBattleResult(data);
    if (data.captured)     this._handleCapture(data);
  }

  _handleBattleResult({ won, monster, mobRef, expGained, goldGained, drops }) {
    if (won) {
      if (mobRef) {
        mobRef.alive = false;
        mobRef.sprite.setVisible(false);
        mobRef.barBg.setVisible(false);
        mobRef.barFg.setVisible(false);
        this.time.delayedCall(30000, () => {
          mobRef.alive = true;
          mobRef.hp    = mobRef.maxHp;
          const nx = Phaser.Math.Between(2,8), ny = Phaser.Math.Between(2,8);
          mobRef.tileX = nx; mobRef.tileY = ny;
          mobRef.sprite.setPosition(nx*this.T+this.T/2, ny*this.T+this.T/2);
          [mobRef.sprite,mobRef.barBg,mobRef.barFg].forEach(o=>o.setVisible(true));
        });
      }
      GameState.addGold(goldGained||0);
      drops && drops.forEach(item => GameState.addItem(item));
      const stage = GameState.addCultivationExp(expGained||0);
      let msg = `战斗胜利！+${goldGained||0} 金币`;
      if (stage) msg += `\n🎉 突破至【${stage.name}】！`;
      this._toast(msg, '#ffd066');
    } else {
      GameState.player.hp  = Math.floor(GameState.player.maxHp * 0.3);
      GameState.player.mapX = 12; GameState.player.mapY = 10;
      this.playerTileX = 12; this.playerTileY = 10;
      const px=12*this.T+this.T/2, py=10*this.T+this.T/2;
      this.playerSprite.setPosition(px,py);
      this.playerRing.setPosition(px,py);
      this._toast('你被击败了，在村庄苏醒……', '#ff8866');
    }
    // Notify UIScene to refresh HUD
    const ui = this.scene.get('UIScene');
    if (ui && ui._updateHUD) ui._updateHUD();
  }

  _handleCapture({ petData, success }) {
    if (success && GameState.addPet(petData)) {
      this._toast(`成功捕捉 ${petData.name}！`, '#88ffcc');
    } else if (success) {
      this._toast('灵宠栏已满（最多6只）', '#ff8866');
    } else {
      this._toast('捕捉失败，灵宠逃脱了……', '#ff8866');
    }
  }

  _toast(msg, color = '#ffd066') {
    const { width: W } = this.scale;
    const t = this.add.text(W/2, 70, msg, {
      fontFamily:'serif', fontSize:'18px', fill:color,
      backgroundColor:'#1a0a00cc', padding:{x:16,y:8}, align:'center',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(100);
    this.tweens.add({ targets:t, alpha:0, delay:2800, duration:700, onComplete:()=>t.destroy() });
  }
}
