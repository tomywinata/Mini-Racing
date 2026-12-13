/**
 * textures.ts — asset loading + procedural canvas textures for TURBO CIRCUIT.
 */
import { TRACK_PNG, CAR_YELLOW, CAR_RED, CAR_WHITE, CAR_BLUE, FLAME_PNG } from './assets';

export function loadAssets(scene: Phaser.Scene): void {
  if (scene.textures.exists('track')) return; // global cache — load once
  scene.load.image('track', TRACK_PNG);
  scene.load.image('car_yellow', CAR_YELLOW);
  scene.load.image('car_red', CAR_RED);
  scene.load.image('car_white', CAR_WHITE);
  scene.load.image('car_blue', CAR_BLUE);
  scene.load.image('flame', FLAME_PNG);
}

function mkTex(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const c = tex.getContext();
  c.clearRect(0, 0, w, h);
  draw(c);
  tex.refresh();
}

export function buildProceduralTextures(scene: Phaser.Scene): void {
  // ---- steering wheel (reference-style: green rim, blue hub + spokes) ----
  mkTex(scene, 'wheel', 124, 124, (c) => {
    c.translate(62, 62);
    c.lineWidth = 15;
    c.strokeStyle = '#2f9e44';
    c.beginPath();
    c.arc(0, 0, 45, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 4;
    c.strokeStyle = '#155d26';
    c.beginPath();
    c.arc(0, 0, 52, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#3f8cff';
    c.lineWidth = 9;
    c.lineCap = 'round';
    for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
      c.beginPath();
      c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      c.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
      c.stroke();
    }
    c.fillStyle = '#3f8cff';
    c.beginPath();
    c.arc(0, 0, 17, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#123c73';
    c.beginPath();
    c.arc(0, 0, 7, 0, Math.PI * 2);
    c.fill();
  });

  // ---- boost crate (blue box, bolt icon) ----
  mkTex(scene, 'crate', 38, 38, (c) => {
    c.fillStyle = '#1663c7';
    c.fillRect(3, 3, 32, 32);
    c.fillStyle = '#2f86ee';
    c.fillRect(3, 3, 32, 8);
    c.strokeStyle = '#0a3a80';
    c.lineWidth = 3;
    c.strokeRect(3, 3, 32, 32);
    c.fillStyle = '#eaf3ff';
    c.beginPath();
    c.moveTo(22, 8);
    c.lineTo(13, 21);
    c.lineTo(18, 21);
    c.lineTo(15, 31);
    c.lineTo(26, 17);
    c.lineTo(20, 17);
    c.closePath();
    c.fill();
  });

  // ---- hazard barrel ----
  mkTex(scene, 'barrel', 36, 34, (c) => {
    c.fillStyle = '#4a4f5e';
    c.fillRect(5, 4, 26, 27);
    c.fillStyle = '#e8eaf0';
    c.fillRect(5, 12, 26, 6);
    c.fillStyle = '#e83a4e';
    c.fillRect(5, 12, 8, 6);
    c.fillRect(21, 12, 8, 6);
    c.fillStyle = '#6a7286';
    c.fillRect(5, 4, 26, 3);
    c.fillStyle = '#232735';
    c.fillRect(5, 28, 26, 3);
  });

  // ---- soft smoke puff ----
  mkTex(scene, 'smoke', 30, 30, (c) => {
    const g = c.createRadialGradient(15, 15, 2, 15, 15, 14);
    g.addColorStop(0, 'rgba(190,195,205,0.85)');
    g.addColorStop(1, 'rgba(190,195,205,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 30, 30);
  });

  // ---- dark skid dot ----
  mkTex(scene, 'skid', 12, 12, (c) => {
    const g = c.createRadialGradient(6, 6, 1, 6, 6, 5);
    g.addColorStop(0, 'rgba(40,42,52,0.75)');
    g.addColorStop(1, 'rgba(40,42,52,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 12, 12);
  });

  // ---- orange spark ----
  mkTex(scene, 'spark', 10, 10, (c) => {
    c.fillStyle = '#ffb020';
    c.beginPath();
    c.arc(5, 5, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff3c4';
    c.beginPath();
    c.arc(5, 5, 2, 0, Math.PI * 2);
    c.fill();
  });

  // ---- warning ring ----
  mkTex(scene, 'ring', 96, 96, (c) => {
    c.translate(48, 48);
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(232,58,78,0.9)';
    c.beginPath();
    c.arc(0, 0, 40, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(255,176,32,0.8)';
    c.beginPath();
    c.arc(0, 0, 33, 0, Math.PI * 2);
    c.stroke();
  });

  // ---- explosion flash ----
  mkTex(scene, 'flash', 130, 130, (c) => {
    const g = c.createRadialGradient(65, 65, 4, 65, 65, 60);
    g.addColorStop(0, 'rgba(255,244,200,0.95)');
    g.addColorStop(0.4, 'rgba(255,176,32,0.75)');
    g.addColorStop(1, 'rgba(232,58,78,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 130, 130);
  });

  // ---- small colored chip for the lap boxes ----
  mkTex(scene, 'chip', 26, 10, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 26, 10);
  });
}
