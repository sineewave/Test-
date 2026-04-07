// ============================================================
//  main.js — Phaser 3 游戏初始化  (横版 1280×720 桌面版)
// ============================================================
(function () {
  'use strict';

  const config = {
    type: Phaser.AUTO,
    width:  1280,
    height:  720,
    backgroundColor: '#0d0500',
    parent: 'game-container',
    pixelArt: false,
    scale: {
      mode:      Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width:  1280,
      height:  720,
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
