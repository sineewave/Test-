// ============================================================
//  main.js — Phaser 3 游戏初始化
// ============================================================
(function() {
  'use strict';

  const config = {
    type:   Phaser.AUTO,
    width:  480,
    height: 854,
    backgroundColor: '#0d0500',
    parent: 'game-container',
    dom: { createContainer: true },
    scale: {
      mode:             Phaser.Scale.FIT,
      autoCenter:       Phaser.Scale.CENTER_BOTH,
      width:            480,
      height:           854,
    },
    scene: [
      BootScene,
      MainMenuScene,
      WorldScene,
      DialogueScene,
      BattleScene,
      UIScene,
    ],
  };

  window.game = new Phaser.Game(config);
})();
