// story-park: Archie's High Park backdrop with the zoo and castle cleared to one lawn, the bench
// and the dig spot with its spade and the dug-up rock.
import { modulo } from "@andornaut/game-kit/runtime/numbers";
import {
  hex,
  loadSource,
  NATIVE,
  PixelCanvas,
  type PixelScene,
  type Rgb,
  sameRgb,
  sceneCanvas,
  seeded,
  subjectOf,
} from "./pixel-scene.ts";

// Archie's High Park colours, exact from the source PNG.
const GRASS_D: Rgb = [30, 77, 43];
const GRASS: Rgb = [53, 122, 47];
const GRASS_L: Rgb = [107, 138, 53];
const DEEP: Rgb = [17, 48, 28];
const OLIVE: Rgb = [68, 90, 38];
const WOOD: Rgb = [184, 111, 80];
const WOOD_D: Rgb = [115, 62, 57];
const WOOD_L: Rgb = [228, 166, 114];
const INK: Rgb = [46, 32, 25];
const DIRT: Rgb = [82, 58, 44];
const HOLE: Rgb = [24, 20, 37];
const IRON: Rgb = [38, 41, 47];
const LAMP_POST: Rgb = [87, 96, 106];
const PINK: Rgb = [246, 117, 122];
const YELLOW: Rgb = [249, 199, 79];
const LAMP_LIGHT: Rgb = [254, 231, 97];
const WHITE: Rgb = [255, 255, 255];
const STEEL: Rgb = [139, 155, 180];
const STEEL_L: Rgb = [192, 203, 220];
const TAN: Rgb = [194, 133, 105];
const ROCK = hex("93877e");
const ROCK_L = hex("b8aea5");
const ROCK_D = hex("6c625b");
const ROCK_INK = hex("2f2826");

/**
 * Archie rows dropped from the top: canvas row = Archie row - SKY_CUT. The cut lifts the bench and
 * the dig spot so they clear the tallest story panel of the park's runs on a phone.
 */
const SKY_CUT = 20;
/** Archie columns dropped from the left: canvas x = Archie x - CROP_X. */
const CROP_X = 20;
/** The lawn's ground row on the canvas (Archie row 119). */
const GROUND = 119 - SKY_CUT;
const BENCH_X = 136 - CROP_X;
const DIG_X = 196 - CROP_X;

const shapes = (
  canvas: PixelCanvas,
  x: number,
  y: number,
  rows: readonly string[],
  ink: Record<string, Rgb>,
) => {
  for (const [j, row] of rows.entries())
    for (const [i, key] of [...row].entries()) if (ink[key]) canvas.px(x + i, y + j, ink[key]);
};

/** Front-view park bench, 28 px wide, legs on `ground`. */
function bench(c: PixelCanvas, x0: number, ground: number) {
  const top = ground - 16;
  for (const post of [x0 + 3, x0 + 24]) c.rect(post, top + 1, post + 1, top + 9, IRON);
  for (const slat of [top, top + 4]) {
    c.rect(x0, slat, x0 + 27, slat + 3, INK);
    c.hline(x0 + 1, x0 + 26, slat + 1, WOOD_L);
    c.hline(x0 + 1, x0 + 26, slat + 2, WOOD);
  }
  const seat = top + 9;
  c.rect(x0 - 1, seat, x0 + 28, seat + 4, INK);
  c.hline(x0, x0 + 27, seat + 1, WOOD_L);
  c.hline(x0, x0 + 27, seat + 2, WOOD);
  c.hline(x0, x0 + 27, seat + 3, WOOD_D);
  for (const arm of [x0 - 2, x0 + 28]) {
    c.rect(arm, top + 6, arm + 1, top + 7, IRON);
    c.vline(arm < x0 ? arm : arm + 1, top + 7, seat, IRON);
  }
  for (const leg of [x0 + 2, x0 + 24]) c.rect(leg, seat + 5, leg + 1, ground, IRON);
  c.rect(x0 + 4, ground - 1, x0 + 23, ground, DEEP);
  c.rect(x0 + 1, ground, x0 + 26, ground, DEEP);
}

const DUG_ROCK = [
  "...XXXXXX...",
  "..XLLLLMMX..",
  ".XLLLMMMMMX.",
  "XLLMMMMMMMDX",
  "XLMMMMMMMDDX",
  "XMMMMMMMDDDX",
  "XMMMMMMDDDDX",
  ".XDDMDDDDDX.",
  "..XXXXXXXX..",
];

/** Soil mound with the spade, the open hole and the dug-up grey rock beside it. */
function digSpot(c: PixelCanvas, cx: number, ground: number) {
  const hole0 = cx + 3;
  const hole1 = cx + 15;
  c.hline(hole0 + 2, hole1 - 2, ground - 3, DIRT);
  c.hline(hole0, hole1, ground - 2, INK);
  c.hline(hole0 + 1, hole1 - 1, ground - 1, HOLE);
  c.hline(hole0 + 2, hole1 - 2, ground - 1, INK);
  c.hline(hole0 + 1, hole1 - 1, ground, DIRT);
  c.hline(hole0 + 3, hole1 - 3, ground, WOOD_D);
  const heights = [2, 3, 5, 6, 7, 8, 8, 8, 8, 7, 7, 6, 5, 4, 3, 2];
  const mound = cx - 13;
  for (const [i, h] of heights.entries()) {
    const x = mound + i;
    c.px(x, ground - h, INK);
    c.vline(x, ground - h + 1, ground, WOOD_D);
    if (h >= 4) c.px(x, ground - h + 1, WOOD);
    if (i >= 4 && i <= 8) c.px(x, ground - h + 2, i % 2 ? WOOD : WOOD_D);
    c.px(x, ground, DIRT);
  }
  for (const [dx, dy] of [
    [3, 3],
    [7, 4],
    [10, 2],
    [5, 1],
  ] as const)
    c.px(mound + dx, ground - dy, TAN);
  for (const [dx, dy] of [
    [6, 2],
    [9, 4],
    [2, 1],
  ] as const)
    c.px(mound + dx, ground - dy, DIRT);
  for (const [x, y] of [
    [mound - 2, ground],
    [mound - 4, ground - 1],
    [hole1 + 2, ground],
    [hole1 + 1, ground - 3],
    [mound + 15, ground - 5],
  ] as const)
    c.px(x, y, WOOD_D);
  const rx = hole1 + 3;
  const ry = ground - 8;
  shapes(c, rx, ry, DUG_ROCK, { X: ROCK_INK, L: ROCK_L, M: ROCK, D: ROCK_D });
  c.px(rx + 6, ry + 5, DIRT);
  c.px(rx + 3, ry + 5, WOOD_D);
  c.hline(rx + 1, rx + 11, ry + 9, DEEP);
  const sx = mound + 4;
  const sy = ground - 7;
  c.rect(sx, sy, sx + 4, sy + 3, IRON);
  c.rect(sx + 1, sy, sx + 3, sy + 2, STEEL_L);
  c.px(sx + 3, sy + 2, STEEL);
  c.rect(sx + 1, sy - 9, sx + 3, sy - 1, INK);
  c.vline(sx + 2, sy - 8, sy - 1, WOOD);
  c.rect(sx, sy - 11, sx + 4, sy - 9, INK);
  c.hline(sx + 1, sx + 3, sy - 10, WOOD_L);
}

const lawn = (colour: Rgb) =>
  [GRASS_D, GRASS, GRASS_L, DEEP, OLIVE].some((g) => sameRgb(g, colour));

/** Archie's backdrop cleared of the zoo and castle, extended to 196 rows, then the props. */
export function park(): PixelCanvas {
  const source = PixelCanvas.from(loadSource("backdrop-high-park.png"));
  const a = PixelCanvas.from(source.image());
  const random = seeded(20261203);
  const zones = [
    [118, 243],
    [251, 307],
  ] as const;
  const inZone = (x: number) => zones.some(([low, high]) => x >= low && x <= high);

  // Clear the zoo sign, gate, fence, animals, castle and hot-dog cart by tiling clean forest
  // columns of the same rows.
  for (let y = 60; y < 98; y++) {
    const origin = y < 77 ? 231 : 221;
    for (let x = 0; x < a.width; x++) {
      if (!(inZone(x) || (y >= 76 && x >= 244 && x <= 250))) continue;
      if (y < 76 && x < 251) continue;
      a.px(x, y, source.get(origin + modulo(20, x - origin), y));
    }
  }
  // Tiling repeats the distant dark crowns; flatten them, then add a hedge band with a bumpy top.
  for (let y = 76; y < 88; y++)
    for (let x = 118; x < 308; x++) if (a.is(x, y, DEEP)) a.px(x, y, GRASS_D);
  a.rect(118, 80, 307, 82, DEEP);
  for (let x = 116; x < 308;) {
    const w = random.int(6, 15);
    const h = random.int(2, 5);
    for (let r = 0; r < h; r++) {
      const inset = h > 2 ? [2, 1, 0, 0][Math.min(r, 3)]! : [1, 0][Math.min(r, 1)]!;
      for (let xx = x + inset; xx < x + w - inset; xx++)
        if (xx >= 118 && xx <= 307) a.px(xx, 80 - h + r, DEEP);
    }
    x += w + random.int(1, 6);
  }
  // One continuous lawn between the pond and the right-hand tree.
  for (let y = 98; y < 121; y++)
    for (let x = 116; x < 330; x++) {
      if (!(inZone(x) || lawn(source.get(x, y)))) continue;
      let colour = GRASS;
      if (y <= 100) colour = GRASS_D;
      else if (y === 101) colour = x % 4 === 0 ? GRASS : GRASS_D;
      else if (y >= 120) colour = (x + y) % 2 === 0 ? GRASS_D : GRASS;
      a.px(x, y, colour);
    }
  for (let i = 0; i < 140; i++) {
    const x = random.int(116, 330);
    const y = random.int(103, 119);
    if (a.is(x, y, GRASS) && a.is(x, y + 1, GRASS)) {
      if (random.next() < 0.55) a.px(x, y, GRASS_D);
      else {
        a.px(x, y, GRASS_L);
        a.px(x, y + 1, GRASS_L);
      }
    }
  }
  // The dark verge above the path, without the zoo-gate path.
  for (let y = 121; y < 125; y++)
    for (let x = 150; x < 206; x++) a.px(x, y, random.next() < 0.05 ? DEEP : GRASS_D);
  // Restore the lamp posts and heads inside the cleared zones.
  for (let y = 76; y < 125; y++)
    for (const x of [
      ...Array.from({ length: 14 }, (_, i) => 108 + i),
      ...Array.from({ length: 13 }, (_, i) => 239 + i),
    ]) {
      const original = source.get(x, y);
      if ([IRON, LAMP_POST, YELLOW, LAMP_LIGHT].some((colour) => sameRgb(colour, original)))
        a.px(x, y, original);
    }
  for (const [x, y, colour] of [
    [126, 109, PINK],
    [176, 106, YELLOW],
    [232, 110, PINK],
    [262, 104, YELLOW],
    [283, 112, PINK],
    [298, 106, YELLOW],
    [168, 116, WHITE],
  ] as const) {
    a.px(x, y, colour);
    a.px(x, y + 1, GRASS_D);
  }
  // Extend the foreground to SKY_CUT + 180 rows from Archie's own 22-row foreground period.
  const extended = new PixelCanvas(a.width, SKY_CUT + NATIVE.height, GRASS_D);
  for (let y = 0; y < extended.height; y++)
    for (let x = 0; x < a.width; x++) {
      if (y < a.height) extended.px(x, y, a.get(x, y));
      else {
        const colour = a.get(x, 136 + ((y - 136) % 22));
        extended.px(x, y, sameRgb(colour, DIRT) ? GRASS_D : colour);
      }
    }
  for (let i = 0; i < 260; i++) {
    const x = random.int(0, a.width);
    const y = random.int(a.height, extended.height);
    if (extended.is(x, y, GRASS_D)) extended.px(x, y, DEEP);
  }
  const c = sceneCanvas(GRASS_D);
  c.copy(
    extended.image(),
    {
      left: CROP_X,
      top: SKY_CUT,
      right: CROP_X + NATIVE.width - 1,
      bottom: SKY_CUT + NATIVE.height - 1,
    },
    0,
    0,
  );
  bench(c, BENCH_X, GROUND);
  digSpot(c, DIG_X, GROUND + 1);
  return c;
}

/** The bench and the dig spot with its spade and rock. */
export const PARK_SUBJECT = {
  left: BENCH_X - 4,
  top: GROUND - 20,
  right: DIG_X + 32,
  bottom: GROUND + 2,
};

export const PARK: PixelScene = {
  id: "story-park",
  base: "base-park",
  width: NATIVE.width,
  draw: park,
  subject: subjectOf(PARK_SUBJECT),
};
