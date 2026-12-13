/**
 * race.ts — TURBO CIRCUIT gameplay: whole-track top-down racer.
 * Auto throttle, drag/keys steering, 3 AI rivals on the extracted circuit,
 * lap counting via waypoint progress, hazard barrels, boost crate, HUD.
 */
import Phaser from 'phaser';
import { TRACK_META } from './assets';
import { loadAssets, buildProceduralTextures } from './textures';
import { pixelText, staticPixelText, PixelLabel } from './font';
import { loadVal, saveVal } from './storage';
import { audio } from './title';

const W = 590;
const H = 1180;
const LAPS = 3;
const N = TRACK_META.waypoints.length; // 240
const MAXV = 250;
const ACCEL = 280;
const DECEL = 470;
const BRAKE = 540;
const TURN = 3.05;

interface Racer {
  name: string;
  key: string; // texture key
  boxColor: number;
  isAI: boolean;
  spr: Phaser.GameObjects.Image;
  flame: Phaser.GameObjects.Image;
  x: number;
  y: number;
  heading: number;
  v: number;
  kbx: number; // knockback velocity from car-to-car impacts
  kby: number;
  wpIdx: number;
  lapNum: number;
  armed: boolean;
  lapStartT: number;
  lastLap: number;
  bestLap: number;
  finished: boolean;
  finishTime: number;
  spinT: number;
  boostT: number;
  laneOff: number;
  aiBase: number;
  smokeT: number;
  skidT: number;
  posRank: number;
}

interface Hazard {
  wpIdx: number;
  x: number;
  y: number;
  barrel: Phaser.GameObjects.Image;
  fire1: Phaser.GameObjects.Image;
  fire2: Phaser.GameObjects.Image;
  relocT: number;
}

const RUBBER = 1.0; // pace multiplier baseline for AI rivals

export class RaceScene extends Phaser.Scene {
  private cars: Racer[] = [];
  private player!: Racer;
  private hazards: Hazard[] = [];
  private crate!: { wpIdx: number; x: number; y: number; spr: Phaser.GameObjects.Image; respawnT: number };
  private surface: Uint8Array = new Uint8Array(0);
  private stateName: 'count' | 'go' | 'over' = 'count';
  private stateT = 0;
  private raceTime = 0;
  private cdLabel!: PixelLabel;
  private clockLabel!: PixelLabel;
  private posLabel!: PixelLabel;
  private lapLabel!: PixelLabel;
  private bestLabel!: PixelLabel;
  private lapNums: PixelLabel[] = [];
  private wheel!: Phaser.GameObjects.Image;
  private wheelBase!: Phaser.GameObjects.Image;
  private panel: Phaser.GameObjects.Container | null = null;
  private overT = 0;
  private paused = false;
  private pausePanel: Phaser.GameObjects.Container | null = null;
  private kbSteer = 0;
  private ptrSteer = 0;
  private ptrActive = false;
  private dragX0 = 0;
  private resultsRows: { rank: number; label: PixelLabel }[] = [];
  private fanfareDone = false;
  private thudCd = 0;
  private keyBrake: Phaser.Input.Keyboard.Key | null = null;
  private keyBrake2: Phaser.Input.Keyboard.Key | null = null;

  constructor() {
    super('Race');
  }

  preload(): void {
    loadAssets(this);
  }

  // ------------------------------------------------------------ setup
  create(): void {
    this.cars = [];
    this.hazards = [];
    this.panel = null;
    this.paused = false;
    this.pausePanel = null;
    this.resultsRows = [];
    this.lapNums = []; // rebuilt in buildHud — stale entries crash updateHud
    this.fanfareDone = false;
    this.stateName = 'count';
    this.stateT = 0;
    this.raceTime = 0;
    this.ptrSteer = 0;
    this.ptrActive = false;

    this.add.image(W / 2, H / 2, 'track').setDepth(0);
    buildProceduralTextures(this);
    this.buildSurfaceMap();

    // ---- grid ----
    const a = TRACK_META.start_angle;
    const sx = TRACK_META.start[0];
    const sy = TRACK_META.start[1];
    const dir = [Math.cos(a), Math.sin(a)];
    const perp = [-Math.sin(a), Math.cos(a)];
    const specs: { name: string; key: string; box: number; ai: boolean; base: number; lane: number }[] = [
      { name: 'RED', key: 'car_red', box: 0xe83a4e, ai: true, base: 212, lane: -7 },
      { name: 'WHITE', key: 'car_white', box: 0xd9dee9, ai: true, base: 206, lane: 7 },
      { name: 'BLUE', key: 'car_blue', box: 0x35c4f0, ai: true, base: 200, lane: -7 },
      { name: 'YOU', key: 'car_yellow', box: 0xffb020, ai: false, base: 0, lane: 7 },
    ];
    specs.forEach((s, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const d = 20 + row * 64;
      const side = (col === 0 ? -1 : 1) * 13;
      const x = sx - dir[0] * d + perp[0] * side;
      const y = sy - dir[1] * d + perp[1] * side;
      const spr = this.add.image(x, y, s.key).setDepth(10).setRotation(a + Math.PI / 2).setScale(0.34);
      const flame = this.add
        .image(x, y, 'flame')
        .setDepth(9)
        .setOrigin(0.5, 0)
        .setScale(0.5)
        .setVisible(false);
      const car: Racer = {
        name: s.name,
        key: s.key,
        boxColor: s.box,
        isAI: s.ai,
        spr,
        flame,
        x,
        y,
        heading: a,
        v: 0,
        kbx: 0,
        kby: 0,
        wpIdx: 0,
        lapNum: 1,
        armed: false,
        lapStartT: 0,
        lastLap: 0,
        bestLap: 0,
        finished: false,
        finishTime: 0,
        spinT: 0,
        boostT: 0,
        laneOff: s.lane,
        aiBase: s.base,
        smokeT: 0,
        skidT: 0,
        posRank: i + 1,
      };
      car.wpIdx = this.nearestWpFull(x, y);
      this.cars.push(car);
    });
    this.player = this.cars[3];

    // ---- hazards + crate ----
    for (let i = 0; i < 3; i++) {
      const wpIdx = this.pickHazardWp([]);
      const hz = this.makeHazard(wpIdx);
      this.hazards.push(hz);
    }
    this.crate = { wpIdx: this.pickCrateWp(), x: 0, y: 0, spr: this.add.image(0, 0, 'crate').setDepth(8).setScale(0.9), respawnT: 0 };
    this.placeCrate();
    this.tweens.add({ targets: this.crate.spr, angle: 360, duration: 1600, repeat: -1 });

    // ---- HUD ----
    this.buildHud();

    // ---- input ----
    this.keyBrake = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN) ?? null;
    this.keyBrake2 = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.S) ?? null;
    this.input.keyboard?.on('keydown-LEFT', () => (this.kbSteer = -1));
    this.input.keyboard?.on('keydown-A', () => (this.kbSteer = -1));
    this.input.keyboard?.on('keydown-RIGHT', () => (this.kbSteer = 1));
    this.input.keyboard?.on('keydown-D', () => (this.kbSteer = 1));
    this.input.keyboard?.on('keyup-LEFT', () => (this.kbSteer = 0));
    this.input.keyboard?.on('keyup-A', () => (this.kbSteer = 0));
    this.input.keyboard?.on('keyup-RIGHT', () => (this.kbSteer = 0));
    this.input.keyboard?.on('keyup-D', () => (this.kbSteer = 0));
    this.input.keyboard?.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.stateName === 'over' && this.overT > 0.8) {
        this.scene.restart();
        return;
      }
      this.ptrActive = true;
      this.dragX0 = p.x;
      audio.resume();
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.ptrActive) this.ptrSteer = Phaser.Math.Clamp((p.x - this.dragX0) / 70, -1, 1);
    });
    this.input.on('pointerup', () => {
      this.ptrActive = false;
      this.ptrSteer = 0;
    });

    audio.startEngine();
    this.events.once('shutdown', () => {
      audio.stopEngine();
      audio.setSkid(false);
    });

    (window as unknown as { __TC: Record<string, unknown> }).__TC['race'] = this;
    (window as unknown as { __TC: Record<string, unknown> }).__TC['cars'] = () =>
      this.cars.map((c) => ({ name: c.name, x: Math.round(c.x), y: Math.round(c.y), v: Math.round(c.v), lap: c.lapNum, wp: c.wpIdx, fin: c.finished }));
  }

  private buildHud(): void {
    // top-center banner
    const banner = this.add.graphics().setDepth(100);
    banner.fillStyle(0xffb020, 1);
    banner.fillRoundedRect(W / 2 - 120, 10, 240, 40, 10);
    banner.lineStyle(4, 0x232735, 1);
    banner.strokeRoundedRect(W / 2 - 120, 10, 240, 40, 10);
    staticPixelText(this, W / 2, 30, 'TURBO CIRCUIT', 3, '#232735', { originY: 0.5 }).setDepth(101);

    // race clock (top-left)
    this.clockLabel = pixelText(this, 16, 20, '0:00.0', 3, '#ffffff', { outline: '#232735', originX: 0, originY: 0.5 });
    this.clockLabel.image.setDepth(101);

    // lap boxes (left column) — fixed racer order like the reference
    const order = [this.cars[0], this.cars[1], this.cars[2], this.cars[3]];
    order.forEach((car, i) => {
      const y = 66 + i * 46;
      const g = this.add.graphics().setDepth(100);
      g.fillStyle(0x232735, 0.92);
      g.fillRoundedRect(16, y, 44, 36, 8);
      g.lineStyle(3.5, car.boxColor, 1);
      g.strokeRoundedRect(16, y, 44, 36, 8);
      const lab = pixelText(this, 38, y + 18, '1', 3, '#ffffff', { outline: '#232735' });
      lab.image.setDepth(101);
      this.lapNums.push(lab);
      if (!car.isAI) {
        this.tweens.add({
          targets: [g, lab.image],
          alpha: { from: 1, to: 0.55 },
          duration: 700,
          yoyo: true,
          repeat: -1,
        });
      }
    });

    // position (top-right)
    this.posLabel = pixelText(this, W - 16, 30, '4TH', 4, '#b9bfcc', { outline: '#232735', originX: 1, originY: 0.5 });
    this.posLabel.image.setDepth(101);

    // pause button (touch-friendly, below the position label)
    const pb = this.add.graphics().setDepth(100);
    pb.fillStyle(0x232735, 0.92);
    pb.fillRoundedRect(W - 54, 56, 38, 32, 8);
    pb.lineStyle(3, 0xeaf3ff, 1);
    pb.strokeRoundedRect(W - 54, 56, 38, 32, 8);
    staticPixelText(this, W - 35, 72, 'II', 2, '#eaf3ff', { originY: 0.5 }).setDepth(101);
    const pauseHit = this.add.zone(W - 35, 72, 46, 40).setInteractive({ useHandCursor: true });
    pauseHit.on('pointerdown', () => this.togglePause());

    // lap + best (bottom-right)
    this.lapLabel = pixelText(this, W - 16, H - 54, 'LAP 1/3', 3, '#ffffff', { outline: '#232735', originX: 1 });
    this.lapLabel.image.setDepth(101);
    this.bestLabel = pixelText(this, W - 16, H - 22, 'BEST -', 2, '#ffd23e', { outline: '#232735', originX: 1 });
    this.bestLabel.image.setDepth(101);

    // steering wheel (bottom-left)
    this.wheelBase = this.add.image(78, H - 92, 'wheel').setDepth(100).setScale(1.05).setAlpha(0.95);
    this.wheel = this.add.image(78, H - 92, 'wheel').setDepth(101).setScale(0.62);
    const wheelHit = new Phaser.Geom.Circle(62, 62, 62);
    this.wheelBase.setInteractive(wheelHit, Phaser.Geom.Circle.Contains);
    this.wheelBase.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.ptrActive = true;
      this.dragX0 = p.x;
    });

    // countdown label
    this.cdLabel = pixelText(this, W / 2, H / 2 - 60, '3', 10, '#ffd23e', { outline: '#232735' });
    this.cdLabel.image.setDepth(110);
    this.cdLabel.setText('3');
  }

  // ------------------------------------------------------------ surface map
  private buildSurfaceMap(): void {
    const src = this.textures.get('track').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(src, 0, 0);
    const data = ctx.getImageData(0, 0, W, H).data;
    const surf = new Uint8Array(W * H); // 0 grass, 1 asphalt, 2 kerb
    for (let i = 0, p = 0; i < surf.length; i++, p += 4) {
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      if (r > 215 && g > 200 && b > 150 && r - b > 22 && r - b < 75) surf[i] = 2;
      else if (mx - mn < 26) surf[i] = 1;
      else surf[i] = 0;
    }
    this.surface = surf;
  }

  private surfaceAt(x: number, y: number): number {
    const xi = Phaser.Math.Clamp(Math.round(x), 0, W - 1);
    const yi = Phaser.Math.Clamp(Math.round(y), 0, H - 1);
    return this.surface[yi * W + xi];
  }

  // ------------------------------------------------------------ waypoints
  private nearestWpFull(x: number, y: number): number {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < N; i++) {
      const dx = TRACK_META.waypoints[i][0] - x;
      const dy = TRACK_META.waypoints[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  private nearestWp(car: Racer): number {
    let best = car.wpIdx;
    let bd = Infinity;
    for (let k = -14; k <= 14; k++) {
      const i = (car.wpIdx + k + N) % N;
      const dx = TRACK_META.waypoints[i][0] - car.x;
      const dy = TRACK_META.waypoints[i][1] - car.y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return bd < 40000 ? best : car.wpIdx;
  }

  private updateProgress(car: Racer): void {
    const ni = this.nearestWp(car);
    const d = (ni - car.wpIdx + N) % N;
    if (d <= 34 || d >= N - 34) car.wpIdx = ni;
    if (car.wpIdx >= 110 && car.wpIdx <= 170) car.armed = true;
    if (car.armed && car.wpIdx < 24) {
      car.armed = false;
      car.lapNum++;
      car.lastLap = this.raceTime - car.lapStartT;
      if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
      car.lapStartT = this.raceTime;
      if (car.lapNum > LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (!car.isAI) {
          const bestStored = parseFloat(loadVal('tc_bestlap') ?? '9999');
          if (car.bestLap > 0 && car.bestLap < bestStored) {
            saveVal('tc_bestlap', car.bestLap.toFixed(1));
          }
          this.stateName = 'over';
          this.overT = 0;
        }
        audio.chime();
      } else if (!car.isAI) {
        audio.chime();
      }
    }
  }

  // ------------------------------------------------------------ hazards & crate
  private pickHazardWp(taken: number[]): number {
    for (let tries = 0; tries < 40; tries++) {
      const i = 30 + Math.floor(Math.random() * (N - 60));
      if (Math.min(Math.min(...taken.map((t) => Math.min(Math.abs(i - t), N - Math.abs(i - t)))), 999) < 40) continue;
      if (Math.min(i, N - i) < 26) continue;
      return i;
    }
    return 60;
  }

  private makeHazard(wpIdx: number): Hazard {
    const [wx, wy] = TRACK_META.waypoints[wpIdx];
    const off = (Math.random() - 0.5) * 18;
    const perpA = Math.atan2(
      TRACK_META.waypoints[(wpIdx + 1) % N][1] - wy,
      TRACK_META.waypoints[(wpIdx + 1) % N][0] - wx,
    );
    const x = wx + Math.cos(perpA + Math.PI / 2) * off;
    const y = wy + Math.sin(perpA + Math.PI / 2) * off;
    const barrel = this.add.image(x, y, 'barrel').setDepth(8).setScale(0.9);
    const fire1 = this.add.image(x, y - 6, 'spark').setDepth(9).setScale(2.4).setAlpha(0.85);
    const fire2 = this.add.image(x, y - 12, 'spark').setDepth(9).setScale(1.7).setAlpha(0.7);
    this.tweens.add({
      targets: [fire1, fire2],
      scale: '*=0.75',
      duration: 140,
      yoyo: true,
      repeat: -1,
    });
    fire2.setPosition(x, y - 14);
    return { wpIdx, x, y, barrel, fire1, fire2, relocT: 11 + Math.random() * 4 };
  }

  private relocateHazard(hz: Hazard): void {
    const taken = this.hazards.map((o) => o.wpIdx);
    const ni = this.pickHazardWp(taken);
    const [wx, wy] = TRACK_META.waypoints[ni];
    const off = (Math.random() - 0.5) * 18;
    const perpA = Math.atan2(
      TRACK_META.waypoints[(ni + 1) % N][1] - wy,
      TRACK_META.waypoints[(ni + 1) % N][0] - wx,
    );
    const nx = wx + Math.cos(perpA + Math.PI / 2) * off;
    const ny = wy + Math.sin(perpA + Math.PI / 2) * off;
    this.tweens.add({
      targets: [hz.barrel, hz.fire1, hz.fire2],
      alpha: 0,
      duration: 250,
      onComplete: () => {
        hz.wpIdx = ni;
        hz.x = nx;
        hz.y = ny;
        hz.barrel.setPosition(nx, ny);
        hz.fire1.setPosition(nx, ny - 6);
        hz.fire2.setPosition(nx, ny - 14);
        this.tweens.add({
          targets: [hz.barrel, hz.fire1, hz.fire2],
          alpha: 1,
          duration: 250,
        });
      },
    });
    hz.relocT = 11 + Math.random() * 4;
  }

  private pickCrateWp(): number {
    return 30 + Math.floor(Math.random() * (N - 60));
  }

  private placeCrate(): void {
    const i = this.crate.wpIdx;
    const [wx, wy] = TRACK_META.waypoints[i];
    const off = (Math.random() - 0.5) * 14;
    const perpA = Math.atan2(
      TRACK_META.waypoints[(i + 1) % N][1] - wy,
      TRACK_META.waypoints[(i + 1) % N][0] - wx,
    );
    this.crate.x = wx + Math.cos(perpA + Math.PI / 2) * off;
    this.crate.y = wy + Math.sin(perpA + Math.PI / 2) * off;
    this.crate.spr.setPosition(this.crate.x, this.crate.y).setAlpha(1).setScale(0.9);
  }

  // ------------------------------------------------------------ car physics
  private applySpin(car: Racer, dt: number): boolean {
    if (car.spinT <= 0) return false;
    car.spinT -= dt;
    car.heading += 8.2 * dt;
    car.v = Math.max(30, car.v - 280 * dt);
    return true;
  }

  private stepCar(car: Racer, dt: number): void {
    car.x += (Math.cos(car.heading) * car.v + car.kbx) * dt;
    car.y += (Math.sin(car.heading) * car.v + car.kby) * dt;
    const kd = Math.exp(-5.2 * dt); // knockback fades out (~0.2s)
    car.kbx *= kd;
    car.kby *= kd;
    if (car.x < 14 || car.x > W - 14 || car.y < 14 || car.y > H - 14) {
      car.x = Phaser.Math.Clamp(car.x, 14, W - 14);
      car.y = Phaser.Math.Clamp(car.y, 14, H - 14);
      car.v *= 0.55;
    }
    car.spr.setPosition(car.x, car.y).setRotation(car.heading + Math.PI / 2);
    // flame behind car when boosting
    if (car.boostT > 0 && !car.isAI) {
      car.flame
        .setPosition(car.x - Math.cos(car.heading) * 34, car.y - Math.sin(car.heading) * 34)
        .setRotation(car.heading + Math.PI / 2)
        .setVisible(true);
    } else {
      car.flame.setVisible(false);
    }
  }

  private updatePlayer(car: Racer, dt: number): void {
    if (this.applySpin(car, dt)) {
      this.stepCar(car, dt);
      return;
    }
    const steer = Phaser.Math.Clamp(this.kbSteer + this.ptrSteer, -1, 1);
    const brake = (this.keyBrake?.isDown ?? false) || (this.keyBrake2?.isDown ?? false);
    const surf = this.surfaceAt(car.x, car.y);
    const surfMul = surf === 0 ? 0.42 : surf === 2 ? 0.8 : 1;
    let surfMax = MAXV * surfMul;
    if (car.boostT > 0) surfMax *= 1.42;
    const speed01 = Phaser.Math.Clamp(car.v / MAXV, 0, 1.2);
    const effMax = surfMax * (1 - 0.42 * Math.abs(steer) * Math.min(1, speed01));
    if (car.v < effMax) car.v = Math.min(effMax, car.v + ACCEL * dt);
    else car.v = Math.max(effMax, car.v - DECEL * dt);
    if (brake) car.v = Math.max(0, car.v - BRAKE * dt);
    car.heading += steer * TURN * dt * Phaser.Math.Clamp(car.v / 140, 0.25, 1);
    car.boostT = Math.max(0, car.boostT - dt);
    this.stepCar(car, dt);

    // off-road smoke + skid marks while cornering hard
    car.smokeT -= dt;
    if (surf === 0 && car.v > 60 && car.smokeT <= 0) {
      car.smokeT = 0.09;
      this.puff(car.x - Math.cos(car.heading) * 26, car.y - Math.sin(car.heading) * 26, 0x8a9052);
    }
    car.skidT -= dt;
    const hardSteer = Math.abs(steer) > 0.85 && car.v > 165 && surf === 1;
    if ((surf === 0 && car.v > 60) || hardSteer) {
      audio.setSkid(true);
      if (car.skidT <= 0) {
        car.skidT = 0.05;
        const mx = car.x - Math.cos(car.heading) * 28 + Math.cos(car.heading + Math.PI / 2) * 9;
        const my = car.y - Math.sin(car.heading) * 28 + Math.sin(car.heading + Math.PI / 2) * 9;
        const s = this.add.image(mx, my, 'skid').setDepth(1).setRotation(car.heading).setAlpha(0.5);
        this.tweens.add({ targets: s, alpha: 0, duration: 1400, onComplete: () => s.destroy() });
      }
    } else {
      audio.setSkid(false);
    }
    this.wheel.setRotation(steer * 1.9);
  }

  private isMuted(): boolean {
    return audio.muted;
  }

  private updateAI(car: Racer, dt: number): void {
    if (this.applySpin(car, dt)) {
      this.stepCar(car, dt);
      return;
    }
    const look = (car.wpIdx + 7) % N;
    const [tx0, ty0] = TRACK_META.waypoints[look];
    const perpA = Math.atan2(
      TRACK_META.waypoints[(look + 1) % N][1] - ty0,
      TRACK_META.waypoints[(look + 1) % N][0] - tx0,
    );
    const tx = tx0 + Math.cos(perpA + Math.PI / 2) * car.laneOff;
    const ty = ty0 + Math.sin(perpA + Math.PI / 2) * car.laneOff;
    const diff = Phaser.Math.Angle.Wrap(Math.atan2(ty - car.y, tx - car.x) - car.heading);
    const steer = Phaser.Math.Clamp(diff * 3.3, -1, 1);
    car.heading += steer * TURN * dt * Phaser.Math.Clamp(car.v / 140, 0.25, 1);
    const lookT = (car.wpIdx + 14) % N;
    const diffL = Math.abs(Phaser.Math.Angle.Wrap(TAN_AT(lookT) - car.heading));
    const surf = this.surfaceAt(car.x, car.y);
    const surfMul = surf === 0 ? 0.5 : surf === 2 ? 0.85 : 1;
    const rubber = RUBBER; // kept simple: fixed pace per rival
    const effMax = car.aiBase * rubber * surfMul * Phaser.Math.Clamp(1.2 - diffL * 0.72, 0.34, 1.0);
    if (car.v < effMax) car.v = Math.min(effMax, car.v + 250 * dt);
    else car.v = Math.max(effMax, car.v - 430 * dt);
    this.stepCar(car, dt);
    car.smokeT -= dt;
    if (surf === 0 && car.v > 60 && car.smokeT <= 0) {
      car.smokeT = 0.11;
      this.puff(car.x - Math.cos(car.heading) * 26, car.y - Math.sin(car.heading) * 26, 0x8a9052);
    }
  }

  private puff(x: number, y: number, tint: number): void {
    const s = this.add.image(x, y, 'smoke').setDepth(9).setScale(0.7).setAlpha(0.55).setTint(tint);
    this.tweens.add({
      targets: s,
      scale: 1.6,
      alpha: 0,
      duration: 650,
      onComplete: () => s.destroy(),
    });
  }

  private boomAt(x: number, y: number): void {
    const f = this.add.image(x, y, 'flash').setDepth(12).setScale(0.4);
    this.tweens.add({ targets: f, scale: 1.25, alpha: 0, duration: 380, onComplete: () => f.destroy() });
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 120;
      const p = this.add.image(x, y, 'spark').setDepth(12).setScale(0.8 + Math.random() * 0.8);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * sp,
        y: y + Math.sin(a) * sp,
        alpha: 0,
        duration: 420 + Math.random() * 220,
        onComplete: () => p.destroy(),
      });
    }
    for (let i = 0; i < 6; i++) {
      const s = this.add.image(x, y, 'smoke').setDepth(12).setScale(0.8).setAlpha(0.6);
      this.tweens.add({
        targets: s,
        x: x + (Math.random() - 0.5) * 70,
        y: y + (Math.random() - 0.5) * 70,
        scale: 1.9,
        alpha: 0,
        duration: 700,
        onComplete: () => s.destroy(),
      });
    }
    this.cameras.main.shake(160, 0.004);
  }

  // ------------------------------------------------------------ collisions
  /**
   * Car-to-car contact: each car is modelled as two circles (front / rear,
   * offset along its heading). Resolves overlap by separating the cars and
   * firing an impulse along the contact normal into the knockback velocity,
   * so cars bounce off each other instead of sliding through.
   */
  private collideCars(): void {
    const OFF = 11; // circle center offset from car center, along heading
    const RAD = 10; // circle radius → contact when circle centers < 20px
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        if (Math.hypot(b.x - a.x, b.y - a.y) > (OFF + RAD) * 2) continue; // broad phase
        for (const sa of [-1, 1]) {
          for (const sb of [-1, 1]) {
            const ax = a.x + Math.cos(a.heading) * OFF * sa;
            const ay = a.y + Math.sin(a.heading) * OFF * sa;
            const bx = b.x + Math.cos(b.heading) * OFF * sb;
            const by = b.y + Math.sin(b.heading) * OFF * sb;
            const dx = bx - ax;
            const dy = by - ay;
            const d = Math.hypot(dx, dy);
            if (d >= RAD * 2 || d <= 0.001) continue;
            const nx = dx / d; // unit normal, a → b
            const ny = dy / d;
            // positional correction: split the overlap
            const push = (RAD * 2 - d) / 2;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
            // closing speed along the normal (forward motion + knockback)
            const avx = Math.cos(a.heading) * a.v + a.kbx;
            const avy = Math.sin(a.heading) * a.v + a.kby;
            const bvx = Math.cos(b.heading) * b.v + b.kbx;
            const bvy = Math.sin(b.heading) * b.v + b.kby;
            const rel = (avx - bvx) * nx + (avy - bvy) * ny; // >0 = approaching
            if (rel > 30) {
              const imp = Math.min(rel * 0.62, 240);
              a.kbx -= nx * imp * 0.5;
              a.kby -= ny * imp * 0.5;
              b.kbx += nx * imp * 0.5;
              b.kby += ny * imp * 0.5;
              a.v *= 0.88;
              b.v *= 0.88;
              // cap knockback so a pile-up can't launch cars
              const ka = Math.hypot(a.kbx, a.kby);
              if (ka > 300) {
                a.kbx *= 300 / ka;
                a.kby *= 300 / ka;
              }
              const kb = Math.hypot(b.kbx, b.kby);
              if (kb > 300) {
                b.kbx *= 300 / kb;
                b.kby *= 300 / kb;
              }
              // noses swing away from the contact side (skip while spinning out)
              const jolt = 0.16 * Math.min(rel / 220, 1);
              if (a.spinT <= 0) {
                const crossA = Math.cos(a.heading) * ny - Math.sin(a.heading) * nx;
                a.heading -= jolt * Phaser.Math.Clamp(crossA, -1, 1);
              }
              if (b.spinT <= 0) {
                const crossB = Math.cos(b.heading) * ny - Math.sin(b.heading) * nx;
                b.heading += jolt * Phaser.Math.Clamp(crossB, -1, 1);
              }
              // feedback only when the player is involved
              if ((a.isAI === false || b.isAI === false) && rel > 90 && this.thudCd <= 0) {
                this.thudCd = 0.3;
                audio.thud();
                this.cameras.main.shake(120, 0.003);
                const cx = (ax + bx) / 2;
                const cy = (ay + by) / 2;
                this.puff(cx, cy, 0xfff3c0);
                this.puff(cx + 4, cy - 3, 0xffd23e);
              }
            }
            break; // one contact per pair per frame is enough
          }
        }
      }
    }
  }

  private collideHazards(): void {
    for (const hz of this.hazards) {
      for (const car of this.cars) {
        if (car.spinT > 0 || car.finished) continue;
        if (Math.hypot(car.x - hz.x, car.y - hz.y) < 27) {
          car.spinT = 1.15;
          car.v *= 0.4;
          this.boomAt(car.x, car.y);
          audio.boom();
        }
      }
    }
  }

  private collideCrate(): void {
    if (this.crate.respawnT > 0) return;
    const p = this.player;
    if (Math.hypot(p.x - this.crate.x, p.y - this.crate.y) < 26) {
      p.boostT = 2.6;
      audio.pickup();
      this.crate.respawnT = 9;
      this.tweens.add({
        targets: this.crate.spr,
        alpha: 0,
        scale: 1.4,
        duration: 200,
        onComplete: () => this.crate.spr.setVisible(false),
      });
    }
  }

  // ------------------------------------------------------------ standings & HUD
  private updateStandings(): void {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      const pa = (a.lapNum - 1) * N + a.wpIdx;
      const pb = (b.lapNum - 1) * N + b.wpIdx;
      return pb - pa;
    });
    sorted.forEach((c, i) => (c.posRank = i + 1));
    return;
  }

  private fmtClock(t: number): string {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const d = Math.floor((t * 10) % 10);
    return `${m}:${String(s).padStart(2, '0')}.${d}`;
  }

  private fmtPos(r: number): string {
    return r === 1 ? '1ST' : r === 2 ? '2ND' : r === 3 ? '3RD' : '4TH';
  }

  private updateHud(): void {
    this.clockLabel.setText(this.fmtClock(this.raceTime));
    this.cars.forEach((car, i) => {
      this.lapNums[i].setText(String(Math.min(car.lapNum, LAPS)));
    });
    const rank = this.player.posRank;
    this.posLabel.setText(this.fmtPos(rank));
    this.posLabel.image.setTint(rank === 1 ? 0xffd23e : rank === 2 ? 0xd9dee9 : rank === 3 ? 0xd8a05a : 0xb9bfcc);
    this.lapLabel.setText(`LAP ${Math.min(this.player.lapNum, LAPS)}/${LAPS}`);
    const best = this.player.bestLap > 0 ? this.player.bestLap.toFixed(1) : loadVal('tc_bestlap') ?? '-';
    this.bestLabel.setText(`BEST ${best}`);
  }

  // ------------------------------------------------------------ results panel
  private showResults(): void {
    const panel = this.add.container(0, 0).setDepth(120);
    const g = this.add.graphics();
    g.fillStyle(0x101522, 0.94);
    g.fillRoundedRect(45, 330, 500, 470, 20);
    g.lineStyle(5, 0xffb020, 1);
    g.strokeRoundedRect(45, 330, 500, 470, 20);
    panel.add(g);
    const title = pixelText(this, W / 2, 380, 'FINISH!', 6, '#ffd23e', { outline: '#232735' });
    title.image.setDepth(121);
    panel.add(title.image);
    const sorted = [...this.cars].sort((a, b) => a.posRank - b.posRank);
    this.resultsRows = [];
    sorted.forEach((car, i) => {
      const y = 470 + i * 62;
      const chip = this.add.rectangle(W / 2 - 190, y, 26, 26, car.boxColor).setDepth(121);
      panel.add(chip);
      const pos = pixelText(this, W / 2 - 140, y, this.fmtPos(car.posRank), 3, '#ffffff', { outline: '#232735' });
      pos.image.setDepth(121);
      panel.add(pos.image);
      const nm = pixelText(this, W / 2 - 40, y, car.name, 3, car.isAI ? '#eaf3ff' : '#ffd23e', {
        outline: '#232735',
        originX: 0,
      });
      nm.image.setDepth(121);
      panel.add(nm.image);
      const t = car.finished ? car.finishTime.toFixed(1) + 'S' : 'RACING';
      const tm = pixelText(this, W / 2 + 200, y, t, 2, '#b9bfcc', { outline: '#232735' });
      tm.image.setDepth(121);
      panel.add(tm.image);
      this.resultsRows.push({ rank: car.posRank, label: tm });
    });
    const bl = this.player.bestLap > 0 ? this.player.bestLap.toFixed(1) : '-';
    const bestLine = pixelText(this, W / 2, 718, `YOUR BEST LAP ${bl}`, 2, '#3ae2ea', { outline: '#232735' });
    bestLine.image.setDepth(121);
    panel.add(bestLine.image);
    const tap = pixelText(this, W / 2, 762, 'TAP TO RACE AGAIN', 3, '#ffffff', { outline: '#232735' });
    tap.image.setDepth(121);
    panel.add(tap.image);
    this.tweens.add({ targets: tap.image, alpha: 0.25, duration: 500, yoyo: true, repeat: -1 });
    this.panel = panel;
  }

  private refreshResults(): void {
    const sorted = [...this.cars].sort((a, b) => a.posRank - b.posRank);
    sorted.forEach((car, i) => {
      const row = this.resultsRows.find((r) => r.rank === car.posRank);
      if (row) row.label.setText(car.finished ? car.finishTime.toFixed(1) + 'S' : 'RACING');
    });
  }

  // ------------------------------------------------------------ pause menu
  private togglePause(): void {
    if (this.stateName !== 'go') return; // no pause during countdown / results
    if (this.paused) this.resumeRace();
    else this.pauseRace();
  }

  private pauseRace(): void {
    if (this.paused) return;
    this.paused = true;
    this.ptrSteer = 0;
    this.ptrActive = false;
    this.kbSteer = 0;
    audio.setSkid(false);
    audio.updateEngine(0, false, false); // fade engine to silence
    this.pausePanel = this.buildPausePanel();
  }

  private resumeRace(): void {
    if (!this.paused) return;
    this.paused = false;
    this.pausePanel?.destroy();
    this.pausePanel = null;
  }

  private buildPausePanel(): Phaser.GameObjects.Container {
    const panel = this.add.container(0, 0).setDepth(130);
    const g = this.add.graphics();
    g.fillStyle(0x101522, 0.9);
    g.fillRect(0, 0, W, H);
    panel.add(g);
    const t = pixelText(this, W / 2, H / 2 - 156, 'PAUSED', 6, '#ffd23e', { outline: '#232735' });
    panel.add(t.image);
    const items: [string, () => void][] = [
      ['RESUME', () => this.resumeRace()],
      [
        'RESTART',
        () => {
          this.paused = false;
          this.pausePanel?.destroy();
          this.pausePanel = null;
          this.scene.restart();
        },
      ],
      [
        'EXIT TO TITLE',
        () => {
          this.paused = false;
          this.pausePanel?.destroy();
          this.pausePanel = null;
          audio.stopEngine();
          audio.setSkid(false);
          this.scene.start('Title');
        },
      ],
    ];
    items.forEach(([label, fn], i) => {
      const y = H / 2 - 44 + i * 80;
      const bw = 300;
      const bg = this.add.graphics();
      bg.fillStyle(0x232735, 1);
      bg.fillRoundedRect(W / 2 - bw / 2, y - 26, bw, 52, 10);
      bg.lineStyle(3.5, 0xffb020, 1);
      bg.strokeRoundedRect(W / 2 - bw / 2, y - 26, bw, 52, 10);
      panel.add(bg);
      const lab = pixelText(this, W / 2, y, label, 3, '#ffffff', { outline: '#232735' });
      panel.add(lab.image);
      const zone = this.add.zone(W / 2, y, bw, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => fn());
      panel.add(zone);
    });
    return panel;
  }

  // ------------------------------------------------------------ main loop
  update(_time: number, delta: number): void {
    if (this.paused) return; // race clock and physics freeze while paused
    const dt = Math.min(delta, 50) / 1000;
    this.stateT += dt;
    this.thudCd = Math.max(0, this.thudCd - dt);

    if (this.stateName === 'count') {
      // engine rev
      audio.updateEngine(0.35 + 0.2 * Math.sin(this.stateT * 12), false, true);
      const stages: [number, string, number][] = [
        [0.0, '3', 0xffd23e],
        [0.85, '2', 0xff8a2a],
        [1.7, '1', 0xff8a2a],
        [2.55, 'GO!', 0x58d858],
      ];
      for (const [t0, txt, col] of stages) {
        if (this.stateT >= t0 && this.stateT - dt < t0) {
          this.cdLabel.setText(txt);
          this.cdLabel.image.setTint(col);
          audio.beep(txt === 'GO!' ? 990 : 660, txt === 'GO!' ? 0.3 : 0.14);
          if (txt === 'GO!') {
            this.time.delayedCall(700, () => this.cdLabel.setText(''));
            this.cars.forEach((c) => (c.lapStartT = 0));
            this.stateName = 'go';
            this.stateT = 0;
          }
        }
      }
      // idle wheel
      this.wheel.setRotation(0);
      return;
    }

    this.raceTime += dt;
    if (this.stateName === 'over') this.overT += dt;

    // racers
    for (const car of this.cars) {
      if (car.isAI) this.updateAI(car, dt);
      else this.updatePlayer(car, dt);
      this.updateProgress(car);
    }
    this.collideCars();
    this.collideHazards();
    this.collideCrate();
    this.updateStandings();

    // hazards relocation timer
    for (const hz of this.hazards) {
      hz.relocT -= dt;
      if (hz.relocT <= 0 && this.stateName === 'go') this.relocateHazard(hz);
    }
    // crate respawn
    if (this.crate.respawnT > 0) {
      this.crate.respawnT -= dt;
      if (this.crate.respawnT <= 0) {
        this.crate.wpIdx = this.pickCrateWp();
        this.placeCrate();
        this.crate.spr.setVisible(true).setAlpha(1).setScale(0.9);
      }
    }

    // engine audio follows player
    audio.updateEngine(Phaser.Math.Clamp(this.player.v / 350, 0, 1.15), this.player.boostT > 0, true);

    this.updateHud();
    if (this.stateName === 'over') {
      if (!this.fanfareDone) {
        this.fanfareDone = true;
        audio.fanfare();
        audio.stopEngine();
        audio.setSkid(false);
        this.showResults();
      }
      this.refreshResults();
    }
  }
}

/** tangent angle at waypoint i (unit-vector encoding for wrap-safe compare) */
function TAN_AT(i: number): number {
  const a = TRACK_META.waypoints[i];
  const b = TRACK_META.waypoints[(i + 1) % N];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}
