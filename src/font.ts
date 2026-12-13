/**
 * font.ts — chunky 5x7 bitmap pixel font, rendered to canvas textures.
 * Recreates the retro pixel-font look of the reference game HUD (ENERGY / LIFE / LASER / SCORE).
 */

export interface PixelTextOptions {
  /** extra spacing between glyph cells, in font pixels (default 1) */
  tracking?: number;
  /** outline color (drawn 1px thick around glyphs) */
  outline?: string;
  /** drop shadow color, offset by 1 font-pixel down-right */
  shadow?: string;
  cacheKey?: string;
  originX?: number;
  originY?: number;
}

const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00100', '01000', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00110', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '+': ['00100', '00100', '11111', '00100', '00100', '00000', '00000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '<': ['00001', '00010', '00100', '01000', '00100', '00010', '00001'],
  '>': ['10000', '01000', '00100', '00010', '00100', '01000', '10000'],
  "'": ['00100', '00100', '00100', '00000', '00000', '00000', '00000'],
  '*': ['00000', '10101', '01110', '11111', '01110', '10101', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  '❚': ['01100', '01100', '01100', '01100', '01100', '01100', '01100'],
  '★': ['00100', '00100', '11111', '01110', '01110', '11011', '10001'],
  '♦': ['00100', '01110', '11111', '11111', '01110', '00100', '00000'],
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;

/** draw raw pixel text onto a canvas ctx; returns pixel dimensions */
export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  scale: number,
  color: string,
  opts: { outline?: string; shadow?: string } = {},
): { w: number; h: number } {
  const tracking = 1;
  const chars = text.toUpperCase().split('');
  const cellW = GLYPH_W + tracking;
  const textW = chars.length * cellW - tracking;
  const textH = GLYPH_H;
  const pad = (opts.outline ? 1 : 0) * 1 + (opts.shadow ? 1 : 0);
  const w = (textW + pad * 2) * scale;
  const h = (textH + pad * 2) * scale;

  const putGlyph = (dx: number, dy: number, fill: string | null) => {
    if (!fill) return;
    ctx.fillStyle = fill;
    chars.forEach((ch, i) => {
      const rows = GLYPHS[ch] ?? GLYPHS['?'];
      rows.forEach((row, ry) => {
        for (let rx = 0; rx < GLYPH_W; rx++) {
          if (row[rx] === '1') {
            ctx.fillRect(
              Math.round((dx + (i * cellW + rx + pad)) * scale),
              Math.round((dy + (ry + pad)) * scale),
              Math.ceil(scale),
              Math.ceil(scale),
            );
          }
        }
      });
    });
  };

  const baseX = 0;
  const baseY = 0;
  if (opts.shadow) putGlyph(baseX + 1, baseY + 1, opts.shadow);
  if (opts.outline) {
    const o = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [ox, oy] of o) putGlyph(baseX + ox, baseY + oy, opts.outline);
  }
  putGlyph(baseX, baseY, color);
  return { w, h };
}

export function measurePixelText(text: string, scale: number, tracking = 1): { w: number; h: number } {
  const chars = text.toUpperCase().split('');
  const cellW = GLYPH_W + tracking;
  return { w: (chars.length * cellW - tracking) * scale, h: GLYPH_H * scale };
}

/** wrap a canvas-rendered pixel-font string into a Phaser Image with a setText()-like API */
export function pixelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  scale: number,
  color: string,
  opts: PixelTextOptions = {},
): PixelLabel {
  const label = new PixelLabel(scene, x, y, text, scale, color, opts);
  scene.add.existing(label.image);
  return label;
}

export class PixelLabel {
  image: Phaser.GameObjects.Image;
  private scene: Phaser.Scene;
  private scale: number;
  private color: string;
  private opts: PixelTextOptions;
  private text: string;
  private static seq = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, scale: number, color: string, opts: PixelTextOptions = {}) {
    this.scene = scene;
    this.scale = scale;
    this.color = color;
    this.opts = opts;
    this.text = text;
    const key = this.textureKey(text);
    regeneratePixelTexture(scene, key, text, scale, color, opts);
    this.image = scene.add.image(x, y, key).setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  }

  private textureKey(text: string): string {
    if (this.opts.cacheKey) return this.opts.cacheKey;
    const safe = text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
    return `ptx_${safe}_${PixelLabel.seq++}_${this.scale}_${this.color.replace(/[^0-9a-f]/gi, '')}`;
  }

  setText(text: string): this {
    // label may outlive its scene (stale HUD entry after a restart) — no-op then
    if (!this.image || !this.image.active) return this;
    if (text === this.text) return this;
    this.text = text;
    const key = this.textureKey(text);
    regeneratePixelTexture(this.scene, key, text, this.scale, this.color, this.opts);
    this.image.setTexture(key);
    return this;
  }

  getText(): string {
    return this.text;
  }

  setDepthFn(d: number): this {
    this.image.setDepth(d);
    return this;
  }
}

/** ensure a texture exists for the given text (created or reused canvas texture) */
export function regeneratePixelTexture(
  scene: Phaser.Scene,
  key: string,
  text: string,
  scale: number,
  color: string,
  opts: { outline?: string; shadow?: string } = {},
): void {
  const existing = scene.textures.exists(key);
  const tex = existing ? scene.textures.get(key) : scene.textures.createCanvas(key, 1, 1);
  if (!tex) return;
  const canvasTex = tex as Phaser.Textures.CanvasTexture;
  const m = measurePixelText(text, scale);
  const pad = (opts.outline ? 1 : 0) + (opts.shadow ? 1 : 0);
  const w = m.w + pad * 2 * scale;
  const h = m.h + pad * 2 * scale;
  if (existing) {
    canvasTex.setSize(w, h);
  } else {
    canvasTex.setSize(w, h);
  }
  const ctx = canvasTex.getContext();
  ctx.clearRect(0, 0, w, h);
  drawPixelText(ctx, text, scale, color, opts);
  canvasTex.refresh();
}

/** one-off helper: cached static pixel text image (safe to call repeatedly with same args) */
export function staticPixelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  scale: number,
  color: string,
  opts: PixelTextOptions = {},
): Phaser.GameObjects.Image {
  const key =
    opts.cacheKey ??
    `ptxs_${text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32)}_${scale}_${color.replace(/[^0-9a-f]/gi, '')}${
      opts.outline ? 'o' : ''
    }${opts.shadow ? 's' : ''}`;
  regeneratePixelTexture(scene, key, text, scale, color, opts);
  return scene.add
    .image(x, y, key)
    .setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
}
