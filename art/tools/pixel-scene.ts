// Shared pixel-art scene canvas for the Earth story backgrounds: 180 native rows, 320 columns
// (960 logical) or wider for a scene that pans, with palette helpers, outlined primitives,
// ordered dithering, Archie source loading and the exact 6x nearest-neighbour export (1920 by
// 1080 encoded px for a 320-column scene, 960 by 540 logical at pixel ratio 2).
import { readFileSync } from "node:fs";

import { decodePng } from "@andornaut/art-kit/build/png";
import { resizeNearest } from "@andornaut/art-kit/build/raster";
import { blankImage, type RgbaImage } from "@andornaut/art-kit/build/rgbaImage";

export type { RgbaImage };

/** The default scene size; wider scenes keep the height. */
export const NATIVE = { width: 320, height: 180 } as const;
/** Logical px per native px; the encoded base doubles it again. */
export const LOGICAL = 3;
/** Encoded px per native px. */
export const SCALE = LOGICAL * 2;

export type Rgb = readonly [number, number, number];
/** Inclusive native pixel bounds. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** A scene's subject box in logical px on the 960 by 540 canvas, edges exclusive. */
export interface Subject {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function hex(value: string): Rgb {
  const digits = value.replace("#", "");
  return [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16)) as unknown as Rgb;
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  a.map((value, c) => Math.round(value + (b[c]! - value) * t)) as unknown as Rgb;

/** ITU-R 601 luma, 0 to 255. */
export const luma = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;

export const sameRgb = (a: Rgb, b: Rgb) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** The native box's logical subject box: each native px covers LOGICAL logical px. */
export const subjectOf = ({ bottom, left, right, top }: Box): Subject => ({
  top: top * LOGICAL,
  bottom: (bottom + 1) * LOGICAL,
  left: left * LOGICAL,
  right: (right + 1) * LOGICAL,
});

/** Seeded mulberry32 stream, so textured scatter stays byte-identical across runs. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** An integer in [low, high). */
  const int = (low: number, high: number) => low + Math.floor(next() * (high - low));
  return { int, next };
}

// 4x4 Bayer thresholds, 0 to 15.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
/** The 4x4 Bayer threshold at a pixel, 0 to 15. */
export const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!;

/** An opaque RGB pixel canvas; every primitive clips to the canvas and takes inclusive bounds. */
export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
  /** Pixels drawn as light sources, which a lighting grade keeps. */
  readonly emissive: Uint8Array;

  constructor(width: number, height: number, fill: Rgb) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 3);
    this.emissive = new Uint8Array(width * height);
    this.rect(0, 0, width - 1, height - 1, fill);
  }

  /** A canvas holding the source image's RGB. */
  static from(source: RgbaImage): PixelCanvas {
    const canvas = new PixelCanvas(source.width, source.height, [0, 0, 0]);
    canvas.copy(
      source,
      { left: 0, top: 0, right: source.width - 1, bottom: source.height - 1 },
      0,
      0,
    );
    return canvas;
  }

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** An ordinary pixel; it replaces any light source there. */
  px(x: number, y: number, colour: Rgb) {
    if (!this.inside(x, y)) return;
    this.data.set(colour, (y * this.width + x) * 3);
    this.emissive[y * this.width + x] = 0;
  }

  /** A light-source pixel: drawn like px and kept by grade. */
  light(x: number, y: number, colour: Rgb) {
    if (!this.inside(x, y)) return;
    this.px(x, y, colour);
    this.emissive[y * this.width + x] = 1;
  }

  get(x: number, y: number): Rgb {
    const at = (y * this.width + x) * 3;
    return [this.data[at]!, this.data[at + 1]!, this.data[at + 2]!];
  }

  is(x: number, y: number, colour: Rgb) {
    return this.inside(x, y) && sameRgb(this.get(x, y), colour);
  }

  rect(x0: number, y0: number, x1: number, y1: number, colour: Rgb) {
    for (let y = Math.max(0, y0); y <= Math.min(this.height - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(this.width - 1, x1); x++) this.px(x, y, colour);
  }

  hline(x0: number, x1: number, y: number, colour: Rgb) {
    this.rect(x0, y, x1, y, colour);
  }

  vline(x: number, y0: number, y1: number, colour: Rgb) {
    this.rect(x, y0, x, y1, colour);
  }

  /** A filled rectangle with a one-pixel ink outline. */
  box(x0: number, y0: number, x1: number, y1: number, fill: Rgb, ink: Rgb) {
    this.rect(x0, y0, x1, y1, ink);
    this.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, fill);
  }

  /** Bresenham line, both ends included. */
  line(x0: number, y0: number, x1: number, y1: number, colour: Rgb) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let x = x0, y = y0; ;) {
      this.px(x, y, colour);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  /** Fills the pixels whose centres lie inside the polygon (even-odd), then outlines its edges. */
  poly(points: readonly (readonly [number, number])[], fill: Rgb, ink?: Rgb) {
    const ys = points.map(([, y]) => y);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const cy = y + 0.5;
      const crossings: number[] = [];
      for (const [i, [ax, ay]] of points.entries()) {
        const [bx, by] = points[(i + 1) % points.length]!;
        if (ay <= cy !== by <= cy) crossings.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      crossings.sort((a, b) => a - b);
      for (let k = 0; k + 1 < crossings.length; k += 2)
        for (let x = Math.ceil(crossings[k]! - 0.5); x + 0.5 <= crossings[k + 1]!; x++)
          this.px(x, y, fill);
    }
    if (ink)
      for (const [i, [ax, ay]] of points.entries()) {
        const [bx, by] = points[(i + 1) % points.length]!;
        this.line(Math.round(ax), Math.round(ay), Math.round(bx), Math.round(by), ink);
      }
  }

  /** Ordered 4x4 dither between a and b: level 0 is all a, 16 all b. */
  dither(x0: number, y0: number, x1: number, y1: number, a: Rgb, b: Rgb, level: number) {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) this.px(x, y, BAYER[(y & 3) * 4 + (x & 3)]! < level ? b : a);
  }

  /** Copies the source's RGB inside `from` so its top-left lands on (x, y). */
  copy(source: RgbaImage, from: Box, x: number, y: number) {
    for (let sy = from.top; sy <= from.bottom; sy++)
      for (let sx = from.left; sx <= from.right; sx++) {
        const at = (sy * source.width + sx) * 4;
        this.px(x + sx - from.left, y + sy - from.top, [
          source.data[at]!,
          source.data[at + 1]!,
          source.data[at + 2]!,
        ]);
      }
  }

  /** Replaces exact colours inside the box, as [from, to] pairs. */
  remap(within: Box, pairs: readonly (readonly [Rgb, Rgb])[]) {
    for (let y = within.top; y <= within.bottom; y++)
      for (let x = within.left; x <= within.right; x++) {
        const pair = pairs.find(([from]) => this.is(x, y, from));
        if (pair) this.px(x, y, pair[1]);
      }
  }

  /** Recolours every pixel that is not a light source. */
  grade(colour: (rgb: Rgb) => Rgb) {
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++)
        if (!this.emissive[y * this.width + x]) this.px(x, y, colour(this.get(x, y)));
  }

  /** The canvas as an opaque RGBA image at native size. */
  image(): RgbaImage {
    const image = blankImage(this.width, this.height);
    for (let i = 0; i < this.width * this.height; i++) {
      image.data.set(this.data.subarray(i * 3, i * 3 + 3), i * 4);
      image.data[i * 4 + 3] = 255;
    }
    return image;
  }
}

/** A scene canvas, 180 rows by `width` columns. */
export const sceneCanvas = (fill: Rgb, width: number = NATIVE.width) =>
  new PixelCanvas(width, NATIVE.height, fill);

const sources = new URL("../sources/archie/", import.meta.url);

/** One of Archie's backdrop PNGs copied into art/sources/archie/. */
export const loadSource = (name: string): RgbaImage =>
  decodePng(readFileSync(new URL(name, sources)));

/** The exact 6x nearest-neighbour base: every native pixel becomes a 6 by 6 block. */
export function exportScene(canvas: PixelCanvas): RgbaImage {
  if (canvas.height !== NATIVE.height || canvas.width < NATIVE.width)
    throw new Error(`Scenes are ${NATIVE.height} native rows and at least ${NATIVE.width} wide`);
  return resizeNearest(canvas.width * SCALE, canvas.height * SCALE, canvas.image());
}

/** A scene producer: its id, base, native width, drawing and the subject box the camera frames. */
export interface PixelScene {
  id: string;
  /** The physical base's name; scenes that share pixels share it. */
  base: string;
  width: number;
  draw: () => PixelCanvas;
  subject: Subject;
}
