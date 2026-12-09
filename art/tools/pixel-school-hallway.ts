// story-school-hallway: a long Toronto public-school corridor seen across from its far side in
// one-point perspective. The ceiling and its lights fill the top, the back wall stands front-on at
// Ada's scale and the polished tile floor fills the bottom.
//
// Back wall, left to right: the stair doors under an exit sign, a bank of lockers under a row of
// children's paintings, a classroom door, the notice board over a bench, a drinking fountain, a
// second classroom door, more lockers under borrowed-light windows and a trophy case; glazed-tile
// wainscot below.
//
// Scale: Ada's shipped story sprite is 18 native rows, 1.25 m, so the back wall is 14.4 native px
// per metre: lockers 24 rows, doors 26 rows, a 49-row wall. The subject box runs from the door
// frames at row 60 to the floor at row 99, and the story camera puts every view top of the
// hallway's run on the plain wall between the decor band, rows 43 to 54, and the door frames
// (art/storybook.md "Subject boxes").
import { modulo } from "@andornaut/game-kit/runtime/numbers";
import {
  hex,
  mix,
  NATIVE,
  type PixelCanvas,
  type PixelScene,
  type Rgb,
  sceneCanvas,
  subjectOf,
} from "./pixel-scene.ts";

const INK: Rgb = [46, 32, 25];
const WHITE: Rgb = [255, 255, 255];
const WALL = hex("f1e3c6");
const WALL_D = mix(WALL, INK, 0.1);
const GLAZE = hex("e8d6ad");
const GLAZE_L = hex("f3e6c7");
const GROUT = hex("cdb990");
const BAND = hex("4f9a8f");
const BAND_D = hex("3a7a70");
const LOCKER = hex("5fb3a6");
const LOCKER_L = hex("86cdbf");
const LOCKER_D = hex("44917f");
const LOCKER_INK = hex("1f4a44");
const FLOOR = hex("d8c29c");
const FLOOR_D = hex("cdb68f");
const FLOOR_BAND = hex("8fc4b6");
const FLOOR_BAND_D = hex("79b1a3");
const BENCH = hex("7d8fc0");
const BENCH_L = hex("a3b2dd");
const BENCH_D = hex("5b6a9c");
const BENCH_INK = hex("2c3560");
const WOOD = hex("b5835a");
const WOOD_L = hex("cf9d70");
const WOOD_D = hex("8c5f3d");
const WOOD_INK = hex("4a2c20");
const GLASS = hex("bfe3f0");
const GLASS_D = hex("94c4d8");
const CLASSROOM = hex("f6e6b4");
const CORK = hex("c9955e");
const CORK_D = hex("a87443");
const CEILING_TILE = hex("ebe4d5");
const CEILING_GRID = hex("d3c8b2");
const LAMP = hex("fffcef");
const LAMP_EDGE = hex("c9cdd2");
const STEEL = hex("9aa6b4");
const STEEL_L = hex("c9d2d6");
const STEEL_D = hex("6d7886");
const EXIT = hex("2f9e5a");
const GOLD = hex("f0b24a");
const GOLD_D = hex("c98a2c");
const RED = hex("d9545e");
const BALL = hex("e98a3d");
const PAPERS = [hex("f5a3b5"), hex("f2d36b"), hex("a7c6f2"), hex("a9d98b"), hex("fbf7ee")] as const;

const WIDTH = NATIVE.width;
/** The back wall's top and foot rows. */
const CEILING = 39;
const FOOT = 88;
/**
 * The top row of the band the picture rail, exit sign, paintings, clock and borrowed-light
 * windows hang in: rows 43 to 54, wholly above every view top of the hallway's run.
 */
const DECOR = CEILING + 4;
/** The vanishing point: eye height 1.45 m above the floor at the back wall. */
const VP = { x: 160, y: FOOT - 21 } as const;
/** Metres from the back wall to the camera. */
const DEPTH = 4.5;
const PER_M = 14.4;

/** Relative depth of a plane `metres` in front of the back wall: 1 at the wall. */
const depthZ = (metres: number) => (DEPTH - metres) / DEPTH;
/** The back-wall point (x, y) brought forward to relative depth z. */
const toward = (x: number, y: number, z: number): [number, number] => [
  VP.x + (x - VP.x) / z,
  VP.y + (y - VP.y) / z,
];

/** Ceiling tiles in perspective with two rows of fluorescent fixtures. */
function ceiling(c: PixelCanvas) {
  c.rect(0, 0, WIDTH - 1, CEILING - 1, CEILING_TILE);
  for (let m = 0.6; ; m += 0.6) {
    const y = Math.round(toward(0, CEILING, depthZ(m))[1]);
    if (y < 0) break;
    c.hline(0, WIDTH - 1, y, CEILING_GRID);
  }
  const top = (VP.y - CEILING) / VP.y;
  for (let k = -40; k <= 40; k++) {
    const x = VP.x + k * 0.6 * PER_M;
    const [tx] = toward(x, CEILING, top);
    c.line(Math.round(x), CEILING - 1, Math.round(tx), 0, CEILING_GRID);
  }
  for (const [near, far] of [
    [0.6, 0.9],
    [1.8, 2.1],
  ] as const)
    for (let lateral = -12; lateral <= 12; lateral += 3) {
      const [a, b] = [lateral - 0.6, lateral + 0.6].map((m) => VP.x + m * PER_M);
      const corners = [
        toward(a!, CEILING, depthZ(near)),
        toward(b!, CEILING, depthZ(near)),
        toward(b!, CEILING, depthZ(far)),
        toward(a!, CEILING, depthZ(far)),
      ];
      c.poly(corners, LAMP, LAMP_EDGE);
    }
  // Cornice where the ceiling meets the back wall.
  c.hline(0, WIDTH - 1, CEILING, mix(WALL, INK, 0.45));
  c.hline(0, WIDTH - 1, CEILING + 1, GLAZE_L);
  c.hline(0, WIDTH - 1, CEILING + 2, mix(WALL, INK, 0.2));
}

/** Plaster, a picture rail, the glazed-tile wainscot with its band and the baseboard. */
function wall(c: PixelCanvas) {
  c.rect(0, CEILING + 3, WIDTH - 1, FOOT, WALL);
  for (let y = CEILING + 6; y < FOOT - 20; y += 5)
    for (let x = (y % 2) * 4; x < WIDTH; x += 9) c.px(x, y, WALL_D);
  c.hline(0, WIDTH - 1, DECOR + 1, WOOD_INK);
  c.hline(0, WIDTH - 1, DECOR + 2, WOOD_L);
  c.hline(0, WIDTH - 1, DECOR + 3, WOOD_D);
  c.rect(0, FOOT - 17, WIDTH - 1, FOOT - 2, GLAZE);
  for (let y = FOOT - 17; y < FOOT - 2; y += 3) {
    c.hline(0, WIDTH - 1, y, GROUT);
    c.hline(0, WIDTH - 1, y + 1, GLAZE_L);
    for (let x = (Math.floor(y / 3) % 2) * 3; x < WIDTH; x += 6) c.vline(x, y, y + 2, GROUT);
  }
  c.hline(0, WIDTH - 1, FOOT - 20, BAND_D);
  c.rect(0, FOOT - 19, WIDTH - 1, FOOT - 18, BAND);
  c.hline(0, WIDTH - 1, FOOT - 19, mix(BAND, WHITE, 0.3));
  c.hline(0, WIDTH - 1, FOOT - 2, WOOD_INK);
  c.rect(0, FOOT - 1, WIDTH - 1, FOOT, WOOD_D);
}

/** A row of interior windows into the classrooms, from x0 to x1 inclusive. */
function borrowedLights(c: PixelCanvas, x0: number, x1: number) {
  const [y0, y1] = [DECOR, DECOR + 9];
  c.rect(x0, y0, x1, y1, WOOD_INK);
  const panes = Math.max(1, Math.round((x1 - x0) / 9));
  const step = (x1 - x0) / panes;
  for (let i = 0; i < panes; i++) {
    const a = Math.round(x0 + i * step) + 1;
    const b = Math.round(x0 + (i + 1) * step) - 1;
    c.rect(a, y0 + 1, b, y1 - 1, CLASSROOM);
    c.rect(a, y0 + 5, b, y1 - 1, GLASS);
    for (let x = a + 1; x < b; x += 4) c.rect(x, y0 + 6, x + 1, y1 - 2, GLASS_D);
    c.hline(a, b, y0 + 2, LAMP);
    c.px(a + 1, y0 + 4, WHITE);
    c.px(a + 2, y0 + 3, WHITE);
  }
  c.hline(x0 - 1, x1 + 1, y1 + 1, WOOD_L);
  c.hline(x0 - 1, x1 + 1, y1 + 2, WOOD_INK);
}

/** A bank of `count` lockers from x0, each 6 px wide and 24 rows tall. */
function lockers(c: PixelCanvas, x0: number, count: number) {
  const top = FOOT - 25;
  const x1 = x0 + count * 6;
  c.rect(x0, top - 2, x1, FOOT - 1, LOCKER_INK);
  c.hline(x0 + 1, x1 - 1, top - 1, LOCKER_D);
  for (let i = 0; i < count; i++) {
    const x = x0 + i * 6 + 1;
    c.rect(x, top + 1, x + 4, FOOT - 3, LOCKER);
    c.vline(x, top + 1, FOOT - 3, LOCKER_L);
    c.vline(x + 4, top + 1, FOOT - 3, LOCKER_D);
    for (const vent of [top + 3, top + 5, top + 7]) c.hline(x + 1, x + 3, vent, LOCKER_D);
    c.vline(x + 3, top + 12, top + 14, STEEL_L);
    c.px(x + 3, top + 15, STEEL_D);
    c.px(x + 1, top + 10, mix(LOCKER, WHITE, 0.6));
    for (const vent of [FOOT - 7, FOOT - 5]) c.hline(x + 1, x + 3, vent, LOCKER_D);
  }
  c.hline(x0, x1, FOOT - 2, LOCKER_INK);
}

/** A classroom door 18 px wide in its frame, with its glass slit and room plate. */
function classroomDoor(c: PixelCanvas, x0: number) {
  const x1 = x0 + 17;
  const top = FOOT - 27;
  c.rect(x0, top - 1, x1, FOOT - 1, WOOD_INK);
  c.rect(x0 + 1, top, x1 - 1, FOOT - 1, WOOD_D);
  // Leaf.
  c.rect(x0 + 2, top, x1 - 2, FOOT - 1, WOOD);
  c.vline(x0 + 2, top, FOOT - 1, WOOD_L);
  c.vline(x1 - 2, top, FOOT - 1, WOOD_D);
  c.rect(x0 + 4, top + 3, x0 + 8, top + 14, WOOD_INK);
  c.rect(x0 + 5, top + 4, x0 + 7, top + 13, GLASS);
  c.rect(x0 + 5, top + 4, x0 + 7, top + 6, CLASSROOM);
  c.px(x0 + 5, top + 8, WHITE);
  c.rect(x1 - 5, top + 13, x1 - 4, top + 14, STEEL_D);
  c.px(x1 - 5, top + 13, STEEL_L);
  c.rect(x0 + 3, FOOT - 5, x1 - 3, FOOT - 2, STEEL);
  c.hline(x0 + 3, x1 - 3, FOOT - 5, STEEL_L);
  // Room plate.
  c.box(x1 + 2, top + 9, x1 + 5, top + 12, WHITE, WOOD_INK);
  c.px(x1 + 3, top + 10, BAND_D);
  c.px(x1 + 4, top + 11, BAND_D);
}

/** The green running-figure exit sign, 9 by 5, top-left at (x, y). */
function exitSign(c: PixelCanvas, x: number, y: number) {
  c.box(x, y, x + 8, y + 4, EXIT, INK);
  for (const [dx, dy] of [
    [4, 1],
    [3, 2],
    [4, 2],
    [5, 2],
    [3, 3],
    [5, 3],
  ] as const)
    c.light(x + dx, y + dy, WHITE);
  c.light(x + 1, y + 2, WHITE);
  c.light(x + 7, y + 2, WHITE);
}

/** Double doors to the stairwell with wired glass and push bars, under the exit sign. */
function stairDoors(c: PixelCanvas, x0: number) {
  const x1 = x0 + 25;
  const top = FOOT - 26;
  c.rect(x0, top - 2, x1, FOOT - 1, WOOD_INK);
  c.rect(x0 + 1, top - 1, x1 - 1, FOOT - 1, STEEL_D);
  for (const a of [x0 + 2, x0 + 13]) {
    const b = a + 10;
    c.rect(a, top, b, FOOT - 1, BAND);
    c.vline(a, top, FOOT - 1, mix(BAND, WHITE, 0.3));
    c.rect(a + 2, top + 2, b - 2, top + 13, INK);
    c.rect(a + 3, top + 3, b - 3, top + 12, GLASS);
    for (let y = top + 4; y < top + 12; y += 3)
      for (let x = a + 3; x <= b - 3; x += 3) c.px(x + (y % 2), y, GLASS_D);
    c.rect(a + 1, top + 16, b - 1, top + 17, STEEL_L);
    c.hline(a + 1, b - 1, top + 17, STEEL_D);
  }
  c.vline(x0 + 12, top, FOOT - 1, WOOD_INK);
  exitSign(c, x0 + 9, DECOR + 6);
}

/** The cork notice board with pinned papers, x0 to x1 inclusive. */
function noticeBoard(c: PixelCanvas, x0: number, x1: number) {
  const [y0, y1] = [FOOT - 28, FOOT - 13];
  c.rect(x0, y0, x1, y1, WOOD_INK);
  c.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, WOOD);
  c.rect(x0 + 2, y0 + 2, x1 - 2, y1 - 2, CORK);
  for (let y = y0 + 3; y < y1 - 2; y += 3)
    for (let x = x0 + 3 + (y % 2) * 2; x < x1 - 2; x += 5) c.px(x, y, CORK_D);
  // A paper-letter banner along the top, then the notices.
  for (let x = x0 + 4, k = 0; x + 2 < x1 - 3; x += 4, k++)
    c.rect(x, y0 + 3, x + 2, y0 + 4, PAPERS[k % PAPERS.length]!);
  for (const [dx, dy, w, h, k] of [
    [3, 7, 6, 6, 4],
    [11, 6, 5, 7, 0],
    [18, 7, 7, 5, 2],
    [27, 6, 5, 6, 1],
    [34, 7, 5, 6, 3],
  ] as const) {
    const [x, y] = [x0 + dx, y0 + dy];
    if (x + w > x1 - 2) continue;
    const paper = PAPERS[k]!;
    c.rect(x, y, x + w - 1, y + h - 1, paper);
    c.hline(x, x + w - 1, y + h - 1, mix(paper, INK, 0.25));
    for (let line = y + 2; line < y + h - 1; line += 2)
      c.hline(x + 1, x + w - 2, line, mix(paper, INK, 0.35));
    c.px(x + Math.floor(w / 2), y, RED);
  }
}

/** A plain painted bench against the wall, x0 to x1 inclusive, with a backpack on it. */
function bench(c: PixelCanvas, x0: number, x1: number) {
  const seat = FOOT - 8;
  c.rect(x0, seat, x1, seat + 3, BENCH_INK);
  c.hline(x0 + 1, x1 - 1, seat + 1, BENCH_L);
  c.hline(x0 + 1, x1 - 1, seat + 2, BENCH);
  for (const leg of [x0 + 2, Math.floor((x0 + x1) / 2), x1 - 3]) {
    c.rect(leg, seat + 4, leg + 1, FOOT, BENCH_INK);
    c.px(leg, seat + 4, BENCH_D);
  }
  c.hline(x0 + 3, x1 - 3, seat + 6, BENCH_INK);
  // Backpack slumped at the bench's right end.
  const bx = x1 - 10;
  c.rect(bx, seat - 7, bx + 6, seat - 1, INK);
  c.rect(bx + 1, seat - 6, bx + 5, seat - 1, RED);
  c.hline(bx + 1, bx + 5, seat - 6, mix(RED, WHITE, 0.3));
  c.rect(bx + 2, seat - 3, bx + 4, seat - 1, mix(RED, INK, 0.3));
  c.hline(bx + 2, bx + 4, seat - 8, INK);
}

/** A wall-mounted steel drinking fountain centred on x. */
function fountain(c: PixelCanvas, x: number) {
  const top = FOOT - 14;
  c.rect(x - 5, top, x + 5, top + 3, STEEL_D);
  c.hline(x - 4, x + 4, top + 1, STEEL_L);
  c.hline(x - 4, x + 4, top + 2, STEEL);
  c.rect(x - 2, top + 4, x + 2, top + 9, STEEL_D);
  c.rect(x - 1, top + 4, x + 1, top + 8, STEEL);
  c.px(x + 2, top - 1, STEEL_D);
  c.px(x + 2, top - 2, STEEL_L);
  c.px(x - 3, top + 1, GLASS);
}

/** A lit trophy case on its cabinet against the wall, x0 to x1 inclusive. */
function trophyCase(c: PixelCanvas, x0: number, x1: number) {
  const [y0, y1] = [FOOT - 28, FOOT - 9];
  c.rect(x0, y0, x1, FOOT - 1, WOOD_INK);
  c.rect(x0 + 1, y1 + 1, x1 - 1, FOOT - 2, WOOD_D);
  c.hline(x0 + 1, x1 - 1, y1 + 1, WOOD_L);
  c.rect(x0 + 2, y0 + 2, x1 - 2, y1 - 1, mix(GLASS, WHITE, 0.4));
  c.hline(x0 + 2, x1 - 2, y0 + 2, LAMP);
  for (const shelf of [y0 + 10, y1 - 1]) c.hline(x0 + 2, x1 - 2, shelf, WOOD);
  // Cups and a plaque on the top shelf, a pennant and a ball below.
  for (const [dx, h] of [
    [4, 5],
    [10, 6],
    [17, 4],
  ] as const) {
    const x = x0 + dx;
    const base = y0 + 9;
    c.rect(x, base - h, x + 3, base - h + 2, GOLD);
    c.hline(x, x + 3, base - h + 2, GOLD_D);
    c.vline(x + 1, base - h + 3, base - 1, GOLD_D);
    c.hline(x, x + 3, base, WOOD_INK);
    c.px(x + 1, base - h, mix(GOLD, WHITE, 0.5));
  }
  c.box(x0 + 23, y0 + 4, x0 + 28, y0 + 9, GOLD_D, WOOD_INK);
  c.poly(
    [
      [x0 + 4, y0 + 12],
      [x0 + 16, y0 + 14],
      [x0 + 4, y0 + 17],
    ],
    RED,
    mix(RED, INK, 0.4),
  );
  c.box(x0 + 21, y1 - 7, x0 + 26, y1 - 2, BALL, mix(BALL, INK, 0.5));
  c.vline(x0 + 23, y1 - 6, y1 - 3, mix(BALL, INK, 0.5));
  for (let y = y0 + 3; y < y1 - 2; y += 6) c.px(x1 - 3, y, WHITE);
}

/** A round wall clock centred on (x, y). */
function clock(c: PixelCanvas, x: number, y: number) {
  c.rect(x - 2, y - 3, x + 2, y + 3, INK);
  c.rect(x - 3, y - 2, x + 3, y + 2, INK);
  c.rect(x - 1, y - 2, x + 1, y + 2, WHITE);
  c.rect(x - 2, y - 1, x + 2, y + 1, WHITE);
  c.vline(x, y - 2, y, INK);
  c.hline(x, x + 1, y, INK);
}

/** Children's paintings pinned along the plaster between x0 and x1. */
function paintings(c: PixelCanvas, x0: number, x1: number) {
  const y = DECOR + 3;
  for (let x = x0, k = 0; x + 6 <= x1; x += 9, k++) {
    const paper = PAPERS[(k + 4) % PAPERS.length]!;
    c.rect(x, y, x + 6, y + 7, mix(paper, INK, 0.2));
    c.rect(x + 1, y + 1, x + 5, y + 6, PAPERS[4]);
    const paint = PAPERS[k % 4]!;
    c.rect(x + 2, y + 3 + (k % 2), x + 4, y + 5, mix(paint, INK, 0.15));
    c.px(x + 2 + (k % 3), y + 2, k % 2 ? GOLD : BAND);
  }
}

/** The floor tile under a point `lateral` metres along the hall and `depth` metres out. */
function floorTile(lateral: number, depth: number): Rgb {
  const i = Math.floor(lateral / 0.3);
  const j = Math.floor(depth / 0.3);
  const checker = (i + j) % 2 === 0;
  // A border course of teal tiles along the wall, then a field with a coloured tile every
  // fourth course.
  if (j === 2) return checker ? FLOOR_BAND : FLOOR_BAND_D;
  if (j > 3 && (j - 4) % 4 === 0 && modulo(4, i) === (j % 8 === 0 ? 0 : 2)) return FLOOR_BAND;
  return checker ? FLOOR : FLOOR_D;
}

/** Polished tiles in perspective, with the wall's reflection on alternate rows by the wall. */
function floor(c: PixelCanvas) {
  for (let y = FOOT + 1; y < c.height; y++) {
    const z = (FOOT - VP.y) / (y + 0.5 - VP.y);
    const depth = (1 - z) * DEPTH;
    for (let x = 0; x < WIDTH; x++) {
      const tile = floorTile(((x + 0.5 - VP.x) * z) / PER_M, depth);
      // Sparse speckle in the vinyl.
      c.px(x, y, (x * 7 + y * 13) % 29 === 0 ? mix(tile, INK, 0.12) : tile);
    }
  }
  const fade = 10;
  for (let k = 1; k < fade; k += 2) {
    const y = FOOT + 1 + k;
    for (let x = 0; x < WIDTH; x++)
      c.px(x, y, mix(c.get(x, y), c.get(x, 2 * FOOT + 1 - y), 0.28 * (1 - k / fade)));
  }
  c.hline(0, WIDTH - 1, FOOT + 1, mix(FLOOR_D, INK, 0.25));
}

/** Soft shadows on the floor under the bench and the fountain. */
function shadow(c: PixelCanvas, x0: number, x1: number, rows: number) {
  for (let y = FOOT + 1; y <= FOOT + rows; y++)
    for (let x = x0; x <= x1; x++) c.px(x, y, mix(c.get(x, y), INK, 0.18));
}

/** A basketball left on the floor in front of the bench, centred on x, resting on row y. */
function basketball(c: PixelCanvas, x: number, y: number) {
  const ink = mix(BALL, INK, 0.55);
  c.rect(x - 2, y - 5, x + 2, y, ink);
  c.rect(x - 3, y - 4, x + 3, y - 1, ink);
  c.rect(x - 2, y - 4, x + 2, y - 1, BALL);
  c.hline(x - 1, x + 1, y - 5, BALL);
  c.px(x - 1, y - 4, mix(BALL, WHITE, 0.4));
  c.vline(x, y - 5, y, ink);
  c.hline(x - 3, x + 3, y - 2, ink);
  c.hline(x - 2, x + 2, y + 1, mix(FLOOR_D, INK, 0.2));
}

const LAYOUT = {
  stairs: 4,
  lockersA: 36,
  doorA: 96,
  board: { left: 122, right: 162 },
  fountain: 172,
  doorB: 184,
  lockersB: 210,
  trophy: { left: 284, right: 315 },
} as const;

export function schoolHallway(): PixelCanvas {
  const c = sceneCanvas(WALL);
  ceiling(c);
  wall(c);
  borrowedLights(c, LAYOUT.lockersB, LAYOUT.lockersB + 11 * 6);
  paintings(c, LAYOUT.stairs + 32, LAYOUT.doorA - 4);
  clock(c, 142, DECOR + 4);
  c.rect(176, DECOR, 181, DECOR + 4, mix(WALL, INK, 0.5));
  for (let x = 177; x < 181; x += 2) c.vline(x, DECOR + 1, DECOR + 3, WALL_D);
  stairDoors(c, LAYOUT.stairs);
  lockers(c, LAYOUT.lockersA, 9);
  classroomDoor(c, LAYOUT.doorA);
  noticeBoard(c, LAYOUT.board.left, LAYOUT.board.right);
  bench(c, LAYOUT.board.left + 1, LAYOUT.board.right - 1);
  fountain(c, LAYOUT.fountain);
  classroomDoor(c, LAYOUT.doorB);
  lockers(c, LAYOUT.lockersB, 11);
  trophyCase(c, LAYOUT.trophy.left, LAYOUT.trophy.right);
  floor(c);
  shadow(c, LAYOUT.board.left + 2, LAYOUT.board.right - 2, 3);
  shadow(c, LAYOUT.fountain - 3, LAYOUT.fountain + 3, 1);
  basketball(c, LAYOUT.board.left + 12, FOOT + 6);
  return c;
}

/**
 * The lockers, the doors, the notice board, the bench and the ball, from the door frames to the
 * floor in front: 40 rows, so the camera centres every view top of the run below the decor band
 * and above the door frames, and 711 logical px across so it fits the 720-wide view.
 */
export const HALLWAY_SUBJECT = {
  left: LAYOUT.lockersA + 2,
  top: FOOT - 28,
  right: LAYOUT.lockersB + 11 * 6 - 2,
  bottom: FOOT + 11,
};

export const SCHOOL_HALLWAY: PixelScene = {
  id: "story-school-hallway",
  base: "base-school-hallway",
  width: WIDTH,
  draw: schoolHallway,
  subject: subjectOf(HALLWAY_SUBJECT),
};
