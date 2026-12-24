import { KEYLINE_ALPHA } from "./lightField.ts";

/** Pixels whose alpha alone is meant, as ImageData holds them. */
export interface AlphaPixels {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly height: number;
  readonly width: number;
}

/**
 * What the game still reads of a texture once the GPU holds its pixels: which texels show at all,
 * and which are solid enough for a keyline. It takes 2 bits a texel, a sixteenth of the picture.
 */
export class TextureAlpha {
  readonly height: number;
  readonly width: number;
  private readonly bits: Uint8Array;

  constructor({ data, height, width }: AlphaPixels) {
    this.height = height;
    this.width = width;
    this.bits = new Uint8Array(Math.ceil((width * height) / 4));
    const solid = KEYLINE_ALPHA * 255;
    for (let texel = 0, at = 3; at < data.length; texel++, at += 4) {
      const alpha = data[at]!;
      if (alpha > 0) {
        this.bits[texel >> 2]! |= (alpha >= solid ? 3 : 1) << ((texel & 3) * 2);
      }
    }
  }

  /** A region's texels: alpha 255 where solid, 1 where one shows less, and 0 where clear. */
  read(left: number, top: number, width: number, height: number): AlphaPixels {
    const data = new Uint8ClampedArray(width * height * 4);
    const right = Math.min(width, this.width - left);
    const bottom = Math.min(height, this.height - top);
    for (let y = 0; y < bottom; y++) {
      for (let x = 0; x < right; x++) {
        const texel = (top + y) * this.width + left + x;
        const level = (this.bits[texel >> 2]! >> ((texel & 3) * 2)) & 3;
        if (level > 0) {
          data[(y * width + x) * 4 + 3] = level === 3 ? 255 : 1;
        }
      }
    }
    return { data, height, width };
  }
}

/** Whether a texture's image came from a file, so the same texels come back whenever it draws. */
export function fromFile(image: unknown): boolean {
  return image instanceof HTMLImageElement || image instanceof TextureAlpha;
}
