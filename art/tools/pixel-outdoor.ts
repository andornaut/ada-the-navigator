// Shared pieces for the outdoor Earth scenes in Archie's High Park style: a flat sky with
// Archie's clouds, the distant haze, hills and forest band with stepped crowns, blocky lumped
// trees, grass scatter and small sprite patterns.
import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";

import {
  type Box,
  loadSource,
  type PixelCanvas,
  type Rgb,
  sameRgb,
  seeded,
} from "./pixel-scene.ts";

// Archie's High Park colours, exact from the source PNG.
export const SKY: Rgb = [61, 134, 224];
export const HAZE: Rgb = [0, 153, 219];
export const HILL: Rgb = [31, 138, 122];
export const GRASS_D: Rgb = [30, 77, 43];
export const GRASS: Rgb = [53, 122, 47];
export const GRASS_L: Rgb = [107, 138, 53];
export const DEEP: Rgb = [17, 48, 28];
export const OLIVE: Rgb = [68, 90, 38];
export const BARK: Rgb = [82, 58, 44];
export const INK: Rgb = [46, 32, 25];
export const WHITE: Rgb = [255, 255, 255];
export const CLOUD: Rgb = [192, 203, 220];
export const STEEL: Rgb = [139, 155, 180];
export const SLATE: Rgb = [90, 105, 136];
export const SLATE_D: Rgb = [58, 68, 102];
export const IRON: Rgb = [38, 41, 47];
export const WOOD: Rgb = [184, 111, 80];
export const WOOD_D: Rgb = [115, 62, 57];
export const WOOD_L: Rgb = [228, 166, 114];
export const STONE: Rgb = [138, 133, 124];
export const STONE_D: Rgb = [98, 94, 88];
export const PINK: Rgb = [246, 117, 122];
export const MAGENTA: Rgb = [181, 80, 136];
export const YELLOW: Rgb = [249, 199, 79];
export const CREAM: Rgb = [234, 212, 170];
export const GLASS: Rgb = [88, 184, 201];
export const GLASS_L: Rgb = [168, 224, 230];
export const GLASS_D: Rgb = [47, 127, 166];

/** Archie's two High Park clouds, inclusive source bounds. */
const CLOUDS: readonly Box[] = [
  { left: 110, top: 21, right: 155, bottom: 30 },
  { left: 242, top: 15, right: 281, bottom: 22 },
];

/** Draws the rows' characters through `ink`; keys without a colour stay clear. */
export function pattern(
  c: PixelCanvas,
  x: number,
  y: number,
  rows: readonly string[],
  ink: Record<string, Rgb>,
) {
  for (const [j, row] of rows.entries())
    for (const [i, key] of [...row].entries()) if (ink[key]) c.px(x + i, y + j, ink[key]);
}

/** One of Archie's clouds (0 or 1) with its top-left at (x, y), without the sky around it. */
export function cloud(c: PixelCanvas, which: 0 | 1, x: number, y: number) {
  const source = loadSource("backdrop-high-park.png");
  const box = CLOUDS[which]!;
  for (let sy = box.top; sy <= box.bottom; sy++)
    for (let sx = box.left; sx <= box.right; sx++) {
      const at = (sy * source.width + sx) * 4;
      const colour: Rgb = [source.data[at]!, source.data[at + 1]!, source.data[at + 2]!];
      if (!sameRgb(colour, SKY)) c.px(x + sx - box.left, y + sy - box.top, colour);
    }
}

/** A stepped silhouette: per column, how many rows it rises above its base (0 to `rise`). */
function silhouette(seed: number, width: number, run: [number, number], rise: number) {
  const random = seeded(seed);
  const heights: number[] = [];
  let h = random.int(0, rise + 1);
  while (heights.length < width) {
    const length = random.int(run[0], run[1] + 1);
    for (let i = 0; i < length; i++) heights.push(h);
    h = clampFromMinimum(0, rise, h + random.int(-2, 3));
  }
  return heights.slice(0, width);
}

/**
 * The distant view below a flat sky: Archie's haze band from `haze`, teal hills from `hills` and the
 * dark forest band from `forest` down to `bottom`, each with a stepped top edge.
 */
export function horizon(
  c: PixelCanvas,
  {
    bottom,
    forest,
    haze,
    hills,
    seed,
  }: {
    haze: number;
    hills: number;
    forest: number;
    bottom: number;
    seed: number;
  },
) {
  const hazeTop = silhouette(seed, c.width, [8, 20], 2);
  const hillTop = silhouette(seed + 1, c.width, [4, 13], 5);
  const crowns = seeded(seed + 2);
  for (let x = 0; x < c.width; x++) {
    c.vline(x, haze - hazeTop[x]!, bottom, HAZE);
    c.vline(x, hills - hillTop[x]!, bottom, HILL);
  }
  c.rect(0, forest, c.width - 1, bottom, GRASS_D);
  // Rounded crowns along the forest's top edge, some lit along their top row.
  for (let x = -4; x < c.width;) {
    const w = crowns.int(6, 16);
    const h = crowns.int(1, 5);
    const lit = crowns.next() < 0.5;
    for (let r = 0; r < h; r++) {
      const inset = r === 0 && w > 6 ? 2 : r === 1 && h > 2 ? 1 : 0;
      c.hline(x + inset, x + w - 1 - inset, forest - h + r, r === 0 && lit ? GRASS : GRASS_D);
    }
    x += w + crowns.int(-2, 4);
  }
}

interface Lump {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** One canopy lump: a stepped round top, a lit upper-left facet and a shaded, rounded base. */
function lump(c: PixelCanvas, { x0, x1, y0, y1 }: Lump, light: Rgb, mid: Rgb, dark: Rgb) {
  const width = x1 - x0;
  const steps = [7, 5, 3, 2, 1, 1].map((s) => Math.round((s * width) / 34));
  for (let y = y0; y <= y1; y++) {
    const r = y - y0;
    const inset = Math.max(steps[r] ?? 0, y1 - y < 2 ? 2 - (y1 - y) : 0);
    for (let x = x0 + inset; x <= x1 - inset; x++) {
      let colour = mid;
      if (y >= y1 - 2) colour = dark;
      else if (x - x0 + r * 2 < width * 0.5 && r < (y1 - y0) * 0.6) colour = light;
      c.px(x, y, colour);
    }
  }
}

/**
 * An Archie-style tree standing on `ground`: a bark trunk with two branches under a canopy of
 * stepped lumps `size` columns wide, its top at `top`.
 */
export function tree(c: PixelCanvas, cx: number, top: number, ground: number, size: number) {
  const half = Math.round(size / 2);
  const height = Math.round(size * 0.62);
  const canopyBottom = top + height;
  c.rect(cx - 2, canopyBottom - 6, cx + 2, ground, BARK);
  c.vline(cx + 2, canopyBottom - 6, ground, INK);
  c.line(cx - 1, canopyBottom - 2, cx - 6, canopyBottom - 7, BARK);
  c.line(cx, canopyBottom - 3, cx - 5, canopyBottom - 8, BARK);
  c.line(cx + 1, canopyBottom - 2, cx + 6, canopyBottom - 7, BARK);
  c.line(cx, canopyBottom - 3, cx + 5, canopyBottom - 8, BARK);
  c.hline(cx - 4, cx + 4, ground, GRASS_D);
  const s = (f: number) => Math.round(f * size);
  const lumps: Lump[] = [
    { x0: cx - half + s(0.18), x1: cx + half - s(0.22), y0: top, y1: top + s(0.36) },
    { x0: cx - half, x1: cx - s(0.02), y0: top + s(0.16), y1: top + s(0.5) },
    { x0: cx + s(0.04), x1: cx + half, y0: top + s(0.14), y1: canopyBottom - 3 },
    { x0: cx - half + s(0.1), x1: cx + s(0.22), y0: top + s(0.34), y1: canopyBottom },
    { x0: cx + s(0.12), x1: cx + half - s(0.06), y0: top + s(0.38), y1: canopyBottom + 2 },
  ];
  for (const piece of lumps) lump(c, piece, GRASS_L, GRASS, GRASS_D);
}

/** Seeded scatter of one- and two-pixel tufts over pixels of `on` inside the box. */
export function tufts(
  c: PixelCanvas,
  seed: number,
  box: Box,
  on: Rgb,
  colours: readonly Rgb[],
  count: number,
) {
  const random = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x = random.int(box.left, box.right + 1);
    const y = random.int(box.top, box.bottom + 1);
    if (!c.is(x, y, on)) continue;
    const colour = colours[random.int(0, colours.length)]!;
    c.px(x, y, colour);
    if (random.next() < 0.4 && c.is(x, y - 1, on)) c.px(x, y - 1, colour);
  }
}
