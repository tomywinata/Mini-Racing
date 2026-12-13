import Phaser from 'phaser';
import { TitleScene } from './title';
import { RaceScene } from './race';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: 590,
  height: 1180,
  backgroundColor: '#6b8e3e',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [TitleScene, RaceScene],
  input: { activePointers: 3 },
});

(window as unknown as { __TC: unknown }).__TC = { game };
