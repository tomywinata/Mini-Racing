/**
 * title.ts — title screen: banner, car preview, controls, best lap, sound toggle.
 */
import Phaser from 'phaser';
import { TRACK_META } from './assets';
import { loadAssets, buildProceduralTextures } from './textures';
import { pixelText, staticPixelText, PixelLabel } from './font';
import { loadVal } from './storage';
import { RacerAudio } from './audio';

export const audio = new RacerAudio();

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  preload(): void {
    loadAssets(this);
  }

  create(): void {
    buildProceduralTextures(this);
    const W = this.scale.width;
    const H = this.scale.height;

    // dimmed track backdrop
    const bg = this.add.image(W / 2, H / 2, 'track').setDepth(0);
    bg.setScale(Math.min((W - 30) / bg.width, (H - 40) / bg.height) * 0.82);
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x0c1408, 0.55).setDepth(1);

    // ---- banner (reference-style yellow rounded box) ----
    const banner = this.add.graphics().setDepth(5);
    banner.fillStyle(0xffb020, 1);
    banner.fillRoundedRect(W / 2 - 190, 112, 380, 94, 16);
    banner.lineStyle(6, 0x232735, 1);
    banner.strokeRoundedRect(W / 2 - 190, 112, 380, 94, 16);
    // two-line title
    staticPixelText(this, W / 2, 140, 'TURBO', 5, '#232735', { originY: 0.5 }).setDepth(6);
    staticPixelText(this, W / 2, 186, 'CIRCUIT', 5, '#232735', { originY: 0.5 }).setDepth(6);

    // ---- player car preview with flame ----
    const cx = W / 2;
    const cy = 400;
    const flame = this.add
      .image(cx, cy + 88, 'flame')
      .setScale(2.2, 1.1)
      .setDepth(6)
      .setOrigin(0.5, 0);
    this.tweens.add({
      targets: flame,
      scaleY: 1.3,
      scaleX: 2.5,
      duration: 160,
      yoyo: true,
      repeat: -1,
    });
    const car = this.add.image(cx, cy, 'car_yellow').setScale(0.95).setDepth(6);
    this.tweens.add({
      targets: [car, flame],
      y: '-=10',
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    staticPixelText(this, cx, cy + 165, 'YOU', 3, '#ffd23e', { outline: '#232735' }).setDepth(6);

    // ---- start prompt ----
    const tap = pixelText(this, cx, 660, 'TAP TO START', 4, '#ffffff', { outline: '#232735' });
    this.tweens.add({ targets: tap.image, alpha: 0.25, duration: 500, yoyo: true, repeat: -1 });

    // ---- controls hint ----
    const hintY = 760;
    const hints: [string, string][] = [
      ['DRAG', 'STEER'],
      ['ARROWS / WASD', 'STEER + BRAKE'],
      ['THROTTLE', 'AUTOMATIC'],
      ['RACE', '3 LAPS VS 3 RIVALS'],
      ['CRATE', 'TURBO BOOST'],
      ['BARREL', 'SPIN OUT - AVOID'],
    ];
    hints.forEach(([a, b], i) => {
      staticPixelText(this, W / 2, hintY + i * 34, `${a} : ${b}`, 2, '#eaf3ff', { outline: '#232735' });
    });

    // ---- best lap ----
    const best = loadVal('tc_bestlap');
    if (best) {
      staticPixelText(this, cx, hintY + hints.length * 34 + 18, `BEST LAP ${best}`, 2, '#ffd23e', {
        outline: '#232735',
      });
    }

    // ---- sound toggle ----
    let suppressStart = false;
    const snd = pixelText(this, W - 86, 40, audio.muted ? 'SOUND OFF' : 'SOUND ON', 2, '#eaf3ff', {
      outline: '#232735',
    });
    snd.image.setDepth(20).setInteractive({ useHandCursor: true });
    snd.image.on('pointerdown', () => {
      suppressStart = true;
      audio.resume();
      const m = audio.toggleMute();
      snd.setText(m ? 'SOUND OFF' : 'SOUND ON');
      this.time.delayedCall(0, () => {
        suppressStart = false;
      });
    });

    shade.setInteractive();
    this.input.on('pointerdown', () => {
      if (suppressStart) return;
      audio.resume();
      audio.beep(880, 0.1);
      this.scene.start('Race');
    });
  }
}
