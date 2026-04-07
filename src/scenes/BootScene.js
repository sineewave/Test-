// ============================================================
//  BootScene — 程序化生成所有贴图/资源
// ============================================================
class BootScene extends Phaser.Scene {
  constructor() { super('BootScene'); }

  preload() {
    // 如果有真实资源，在此加载
    // 例如: this.load.image('player', 'assets/portraits/player.png');
  }

  create() {
    this._genTiles();
    this._genCharacters();
    this._genMonsters();
    this._genUI();
    this._genEffects();
    this.scene.start('MainMenuScene');
  }

  // ─────────────────────────────────────────────────────────
  _genTiles() {
    const T = GameData.TILE_SIZE;
    const configs = [
      { key:'tile_grass',   draw: g => { g.fillStyle(0x5a8c3c); g.fillRect(0,0,T,T); g.fillStyle(0x4a7a2c,0.4); for(let i=0;i<8;i++) g.fillRect(Phaser.Math.Between(2,T-6),Phaser.Math.Between(2,T-6),3,5); } },
      { key:'tile_path',    draw: g => { g.fillStyle(0xc8a87a); g.fillRect(0,0,T,T); g.fillStyle(0xb89060,0.3); for(let i=0;i<6;i++) g.fillRect(Phaser.Math.Between(0,T-4),Phaser.Math.Between(0,T-4),4,3); } },
      { key:'tile_water',   draw: g => { g.fillStyle(0x2266aa); g.fillRect(0,0,T,T); g.fillStyle(0x4488cc,0.5); g.fillRect(4,10,T-8,4); g.fillRect(2,24,T-6,4); g.fillRect(6,38,T-10,4); } },
      { key:'tile_tree',    draw: g => { g.fillStyle(0x3d6e28); g.fillRect(0,0,T,T); g.fillStyle(0x2e5420); g.fillCircle(T/2,T/2,T/2-2); g.fillStyle(0x4a8030); g.fillCircle(T/2,T/2-4,T/2-8); g.fillStyle(0x6a5030); g.fillRect(T/2-4,T-12,8,12); } },
      { key:'tile_rock',    draw: g => { g.fillStyle(0x7a7060); g.fillRect(0,0,T,T); g.fillStyle(0x888880); g.fillEllipse(T/2,T/2,T-8,T-12); g.fillStyle(0x6a6058); g.fillEllipse(T/2-4,T/2+2,10,8); } },
      { key:'tile_flowers', draw: g => { g.fillStyle(0x5a8c3c); g.fillRect(0,0,T,T); const cols=[0xffcc00,0xff8888,0xffaadd,0xaaddff]; for(let i=0;i<6;i++){ g.fillStyle(cols[i%4]); g.fillCircle(8+i*7,8+((i*11)%28),4); } } },
      { key:'tile_ruin',    draw: g => { g.fillStyle(0x888070); g.fillRect(0,0,T,T); g.fillStyle(0x5a5450); g.fillRect(2,2,T-4,T-4); g.fillStyle(0x777060); for(let r=0;r<3;r++) for(let c=0;c<3;c++) g.fillRect(4+c*14,4+r*14,12,12); } },
      { key:'tile_house',   draw: g => { g.fillStyle(0xd4a870); g.fillRect(0,0,T,T); g.fillStyle(0xaa7744); g.fillRect(2,2,T-4,T-4); g.fillStyle(0x442200); g.fillTriangle(0,T/2,T/2,0,T,T/2); g.fillStyle(0xddbb88); g.fillRect(T/2-6,T/2,12,T/2-2); g.fillStyle(0x4488cc,0.7); g.fillRect(4,T/4,10,10); } },
      { key:'tile_castle',  draw: g => { g.fillStyle(0x667788); g.fillRect(0,0,T,T); g.fillStyle(0x556677); g.fillRect(2,2,T-4,T-4); g.fillStyle(0x445566); for(let i=0;i<3;i++) g.fillRect(4+i*14,0,10,8); g.fillStyle(0x3a3a4a); g.fillRect(T/2-6,T/2,12,T/2); } },
    ];
    configs.forEach(cfg => {
      const g = this.make.graphics({ x:0, y:0, add:false });
      cfg.draw(g);
      g.generateTexture(cfg.key, T, T);
      g.destroy();
    });
  }

  _genCharacters() {
    const T = GameData.TILE_SIZE;
    const chars = [
      { key:'player',       body:0x4466aa, hair:0x2244cc, accent:0x88aaff },
      { key:'npc_elder',    body:0x886644, hair:0xddddcc, accent:0xffdd88 },
      { key:'npc_female1',  body:0xddaacc, hair:0x332211, accent:0xff99cc },
      { key:'npc_female2',  body:0xaaccdd, hair:0x221133, accent:0xaaddff },
      { key:'npc_female3',  body:0xcc99dd, hair:0x110022, accent:0xcc66ff },
      { key:'npc_merchant', body:0xddbb77, hair:0x553311, accent:0xffdd44 },
    ];
    chars.forEach(c => {
      const g = this.make.graphics({ x:0, y:0, add:false });
      this._drawCharSprite(g, c.body, c.hair, c.accent, T);
      g.generateTexture(c.key, T, T);
      g.destroy();
    });
  }

  _drawCharSprite(g, bodyCol, hairCol, accentCol, T) {
    // shadow
    g.fillStyle(0x000000, 0.15);
    g.fillEllipse(T/2, T-4, 24, 8);
    // body/robe
    g.fillStyle(bodyCol);
    g.fillRect(T/2-9, T/2+2, 18, 18);
    // arms
    g.fillStyle(bodyCol);
    g.fillRect(T/2-14, T/2+4, 6, 12);
    g.fillRect(T/2+8,  T/2+4, 6, 12);
    // accent sash
    g.fillStyle(accentCol);
    g.fillRect(T/2-9, T/2+8, 18, 4);
    // head
    g.fillStyle(0xf0c8a0);
    g.fillCircle(T/2, T/2-2, 10);
    // hair
    g.fillStyle(hairCol);
    g.fillRect(T/2-10, T/2-12, 20, 8);
    g.fillCircle(T/2, T/2-8, 10);
    // eyes
    g.fillStyle(0x221100);
    g.fillRect(T/2-5, T/2-3, 3, 3);
    g.fillRect(T/2+2, T/2-3, 3, 3);
    // feet
    g.fillStyle(0x332211);
    g.fillRect(T/2-7, T-10, 6, 7);
    g.fillRect(T/2+1, T-10, 6, 7);
  }

  _genMonsters() {
    const T = GameData.TILE_SIZE;
    const monsters = [
      { key:'monster_slime',   col:0x44bb44, shape:'slime' },
      { key:'monster_ghost',   col:0x8899ff, shape:'ghost' },
      { key:'monster_wolf',    col:0x886644, shape:'wolf'  },
      { key:'monster_knight',  col:0x778899, shape:'humanoid' },
      { key:'monster_warlock', col:0x9933aa, shape:'humanoid' },
      { key:'boss_fox',        col:0xff9933, shape:'fox'   },
      { key:'boss_dragon',     col:0xff3322, shape:'dragon'},
    ];
    const pets = [
      { key:'fox_cub',    col:0xffcc88, shape:'fox'    },
      { key:'spirit_cat', col:0xaaaaff, shape:'cat'    },
      { key:'jade_turtle',col:0x55ddaa, shape:'turtle' },
      { key:'silver_fox', col:0xddddff, shape:'fox'    },
      { key:'fire_bird',  col:0xff6600, shape:'bird'   },
      { key:'nine_fox',   col:0xff9933, shape:'fox'    },
      { key:'phoenix',    col:0xff3300, shape:'bird'   },
    ];
    [...monsters, ...pets].forEach(m => {
      const g = this.make.graphics({ x:0, y:0, add:false });
      this._drawMonsterSprite(g, m.col, m.shape, T);
      g.generateTexture(m.key, T, T);
      g.destroy();
    });
  }

  _drawMonsterSprite(g, col, shape, T) {
    g.fillStyle(0,0);
    const dark = Phaser.Display.Color.IntegerToColor(col);
    dark.darken(30);
    const darkCol = dark.color;

    if (shape === 'slime') {
      g.fillStyle(col, 0.85);
      g.fillEllipse(T/2, T/2+6, 30, 22);
      g.fillStyle(0xffffff, 0.5);
      g.fillEllipse(T/2-4, T/2+2, 8, 8);
      g.fillStyle(0x000000);
      g.fillRect(T/2-6, T/2+4, 4, 4);
      g.fillRect(T/2+2, T/2+4, 4, 4);
    } else if (shape === 'ghost') {
      g.fillStyle(col, 0.6);
      g.fillCircle(T/2, T/2-2, 14);
      g.fillRect(T/2-14, T/2-2, 28, 16);
      g.fillStyle(col, 0.3);
      for(let i=0;i<4;i++) g.fillTriangle(T/2-14+i*9,T/2+14, T/2-9+i*9,T/2+22, T/2-4+i*9,T/2+14);
      g.fillStyle(0x112244);
      g.fillEllipse(T/2-5, T/2-2, 7, 9);
      g.fillEllipse(T/2+5, T/2-2, 7, 9);
    } else if (shape === 'wolf') {
      g.fillStyle(col);
      g.fillEllipse(T/2, T/2+4, 30, 20);
      g.fillCircle(T/2+10, T/2-4, 10);
      g.fillStyle(darkCol);
      g.fillTriangle(T/2+6,T/2-14, T/2+9,T/2-20, T/2+14,T/2-12);
      g.fillTriangle(T/2+12,T/2-12, T/2+16,T/2-18, T/2+20,T/2-10);
      g.fillStyle(0xffccaa);
      g.fillCircle(T/2+16, T/2-4, 5);
      g.fillStyle(0xff3300);
      g.fillRect(T/2+13, T/2, 8, 3);
    } else if (shape === 'humanoid') {
      this._drawCharSprite(g, col, darkCol, 0xdddddd, T);
    } else if (shape === 'fox') {
      g.fillStyle(col);
      g.fillEllipse(T/2, T/2+4, 22, 18);
      g.fillCircle(T/2+6, T/2-6, 9);
      g.fillStyle(col, 0.7);
      // tails
      for(let i=-1;i<=1;i++) {
        g.fillEllipse(T/2-12+i*6, T/2+8, 8, 18);
      }
      g.fillStyle(0xffffff);
      g.fillCircle(T/2+6, T/2-5, 3);
      g.fillStyle(0x220000);
      g.fillRect(T/2+4, T/2-7, 3, 3);
      // ears
      g.fillStyle(col);
      g.fillTriangle(T/2+3, T/2-14, T/2+8, T/2-20, T/2+12, T/2-13);
    } else if (shape === 'cat') {
      g.fillStyle(col);
      g.fillCircle(T/2, T/2, 14);
      g.fillEllipse(T/2, T/2+10, 14, 18);
      g.fillStyle(0x000000);
      g.fillTriangle(T/2-8, T/2-12, T/2-4, T/2-19, T/2-1, T/2-12);
      g.fillTriangle(T/2+1, T/2-12, T/2+4, T/2-19, T/2+8, T/2-12);
      g.fillStyle(0x88ddff);
      g.fillEllipse(T/2-4, T/2-1, 6, 8);
      g.fillEllipse(T/2+4, T/2-1, 6, 8);
    } else if (shape === 'turtle') {
      g.fillStyle(col);
      g.fillEllipse(T/2, T/2+2, 32, 26);
      g.fillStyle(darkCol);
      g.fillRect(T/2-8, T/2-4, 16, 14);
      g.lineStyle(2, 0x228855);
      for(let i=-1;i<=1;i++) g.strokeRect(T/2-8+i*8, T/2-4, 8, 7);
      g.fillStyle(0x556644);
      g.fillCircle(T/2, T/2-6, 6);
      g.fillRect(T/2-3, T/2+8, 6, 8);
    } else if (shape === 'bird') {
      g.fillStyle(col);
      g.fillEllipse(T/2, T/2+4, 18, 14);
      g.fillCircle(T/2+4, T/2-6, 8);
      // wings
      g.fillStyle(col, 0.7);
      g.fillEllipse(T/2-12, T/2-2, 18, 10);
      g.fillEllipse(T/2+12, T/2-2, 18, 10);
      // flame effect for fire bird/phoenix
      g.fillStyle(0xff8800, 0.6);
      g.fillEllipse(T/2-10, T/2-4, 14, 8);
      g.fillEllipse(T/2+10, T/2-4, 14, 8);
      g.fillStyle(0xffee00, 0.8);
      g.fillRect(T/2-6, T-8, 4, 8);
      g.fillRect(T/2+2, T-8, 4, 8);
      g.fillStyle(0x220000);
      g.fillRect(T/2+2, T/2-7, 3, 3);
    } else if (shape === 'dragon') {
      g.fillStyle(col);
      g.fillEllipse(T/2, T/2+6, 34, 22);
      g.fillCircle(T/2+12, T/2-6, 10);
      // horns
      g.fillStyle(darkCol);
      g.fillTriangle(T/2+8, T/2-14, T/2+10, T/2-24, T/2+16, T/2-14);
      g.fillTriangle(T/2+14, T/2-14, T/2+17, T/2-22, T/2+22, T/2-12);
      // wings
      g.fillStyle(col, 0.5);
      g.fillEllipse(T/2-14, T/2-4, 20, 14);
      g.fillStyle(0xff8800);
      g.fillCircle(T/2+18, T/2-4, 5); // fire breath
    }
  }

  _genUI() {
    const W = 480, H = 120;
    // dialogue box background
    let g = this.make.graphics({ add:false });
    g.fillStyle(0x1a0a00, 0.88);
    g.fillRoundedRect(0, 0, W, H, 12);
    g.lineStyle(2, 0xcc9922, 1);
    g.strokeRoundedRect(1, 1, W-2, H-2, 12);
    // inner decoration
    g.lineStyle(1, 0xaa7700, 0.5);
    g.strokeRoundedRect(6, 6, W-12, H-12, 8);
    g.generateTexture('dialogue_bg', W, H);
    g.destroy();

    // name tag
    g = this.make.graphics({ add:false });
    g.fillStyle(0x3d1500, 0.95);
    g.fillRoundedRect(0,0,160,32,6);
    g.lineStyle(2, 0xcc9922);
    g.strokeRoundedRect(0,0,160,32,6);
    g.generateTexture('name_tag', 160, 32);
    g.destroy();

    // choice button
    g = this.make.graphics({ add:false });
    g.fillStyle(0x2a0e00, 0.9);
    g.fillRoundedRect(0,0,340,38,8);
    g.lineStyle(1, 0xdd9900);
    g.strokeRoundedRect(0,0,340,38,8);
    g.generateTexture('choice_btn', 340, 38);
    g.destroy();

    // choice button hover
    g = this.make.graphics({ add:false });
    g.fillStyle(0x5a2200, 0.95);
    g.fillRoundedRect(0,0,340,38,8);
    g.lineStyle(2, 0xffcc33);
    g.strokeRoundedRect(0,0,340,38,8);
    g.generateTexture('choice_btn_hover', 340, 38);
    g.destroy();

    // portrait frame
    g = this.make.graphics({ add:false });
    g.fillStyle(0x1a0a00, 0.9);
    g.fillRoundedRect(0,0,120,120,8);
    g.lineStyle(3, 0xcc8800);
    g.strokeRoundedRect(0,0,120,120,8);
    g.lineStyle(1, 0xffcc44, 0.5);
    g.strokeRoundedRect(4,4,112,112,6);
    g.generateTexture('portrait_frame', 120, 120);
    g.destroy();

    // HP / MP bars
    this._genBar('bar_hp_bg', 180, 16, 0x550000);
    this._genBar('bar_hp',    180, 16, 0xee2222);
    this._genBar('bar_mp_bg', 180, 16, 0x000055);
    this._genBar('bar_mp',    180, 16, 0x2244ee);
    this._genBar('bar_exp_bg',180, 10, 0x333300);
    this._genBar('bar_exp',   180, 10, 0xddcc00);

    // HUD panel
    g = this.make.graphics({ add:false });
    g.fillStyle(0x1a0a00, 0.82);
    g.fillRoundedRect(0,0,200,110,10);
    g.lineStyle(2, 0xaa7700);
    g.strokeRoundedRect(0,0,200,110,10);
    g.generateTexture('hud_bg', 200, 110);
    g.destroy();

    // menu button
    g = this.make.graphics({ add:false });
    g.fillStyle(0x2a1400, 0.9);
    g.fillRoundedRect(0,0,70,40,8);
    g.lineStyle(2, 0xcc8800);
    g.strokeRoundedRect(0,0,70,40,8);
    g.generateTexture('menu_btn', 70, 40);
    g.destroy();

    // panel bg
    g = this.make.graphics({ add:false });
    g.fillStyle(0x0d0500, 0.96);
    g.fillRoundedRect(0,0,420,580,14);
    g.lineStyle(3, 0xcc8800);
    g.strokeRoundedRect(0,0,420,580,14);
    g.lineStyle(1, 0xffcc44, 0.3);
    g.strokeRoundedRect(6,6,408,568,10);
    g.generateTexture('panel_bg', 420, 580);
    g.destroy();

    // big button
    g = this.make.graphics({ add:false });
    g.fillStyle(0x3d1500, 0.95);
    g.fillRoundedRect(0,0,200,52,10);
    g.lineStyle(2, 0xdd9900);
    g.strokeRoundedRect(0,0,200,52,10);
    g.generateTexture('big_btn', 200, 52);
    g.destroy();

    // capture talisman icon
    g = this.make.graphics({ add:false });
    g.fillStyle(0xddcc88);
    g.fillRect(0,0,40,50);
    g.fillStyle(0xcc2200);
    g.fillRect(4,4,32,42);
    g.fillStyle(0xffee00);
    g.fillCircle(20,24,12);
    g.lineStyle(2,0x880000);
    g.strokeCircle(20,24,12);
    g.generateTexture('capture_icon', 40, 50);
    g.destroy();

    // affection heart icon
    g = this.make.graphics({ add:false });
    g.fillStyle(0xff4488);
    g.fillCircle(10,8,8); g.fillCircle(22,8,8);
    g.fillTriangle(2,10,16,26,30,10);
    g.generateTexture('heart_icon', 32, 28);
    g.destroy();
  }

  _genBar(key, w, h, col) {
    const g = this.make.graphics({ add:false });
    g.fillStyle(col);
    g.fillRoundedRect(0, 0, w, h, h/2);
    g.generateTexture(key, w, h);
    g.destroy();
  }

  _genEffects() {
    const g = this.make.graphics({ add:false });
    // damage number flash
    g.fillStyle(0xffff00, 0.8);
    g.fillCircle(20, 20, 20);
    g.generateTexture('hit_effect', 40, 40);
    g.destroy();

    // star / sparkle for cultivation
    const g2 = this.make.graphics({ add:false });
    g2.fillStyle(0xffffff);
    for(let i=0;i<8;i++){
      const a = (i/8)*Math.PI*2;
      const r = i%2===0?20:8;
      if(i===0) g2.moveTo(20+Math.cos(a)*r, 20+Math.sin(a)*r);
    }
    g2.fillStyle(0xffeeaa);
    // draw a simple 8-point star manually
    const pts2 = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? 18 : 7;
      pts2.push({ x: 20 + Math.cos(a) * r, y: 20 + Math.sin(a) * r });
    }
    g2.fillPoints(pts2, true);
    g2.generateTexture('sparkle', 40, 40);
    g2.destroy();

    // portrait placeholders for each NPC
    const portraits = [
      { key:'portrait_npc_elder',   bg:0x664422, hair:0xccccaa },
      { key:'portrait_npc_huayue',  bg:0xffaacc, hair:0x221100 },
      { key:'portrait_npc_jianling',bg:0xaaccdd, hair:0x110022 },
      { key:'portrait_npc_yaohou',  bg:0xcc88dd, hair:0x220044 },
      { key:'portrait_npc_merchant',bg:0xddbb66, hair:0x553311 },
      { key:'portrait_player',      bg:0x334466, hair:0x112288 },
    ];
    portraits.forEach(p => {
      const pg = this.make.graphics({ add:false });
      pg.fillStyle(p.bg, 0.8);
      pg.fillRect(0,0,120,120);
      // simple face
      pg.fillStyle(0xf0c8a0);
      pg.fillCircle(60,50,35);
      pg.fillStyle(p.hair);
      pg.fillCircle(60,25,35);
      pg.fillRect(28,20,64,28);
      pg.fillStyle(0x221100);
      pg.fillRect(48,44,8,8);
      pg.fillRect(66,44,8,8);
      pg.fillStyle(0xcc4444);
      pg.fillRect(52,60,16,5);
      // body
      pg.fillStyle(p.bg);
      pg.fillRect(20,80,80,40);
      pg.generateTexture(p.key, 120, 120);
      pg.destroy();
    });
  }
}
