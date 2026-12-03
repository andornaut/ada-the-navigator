// story-concert-hall: the school's concert hall seen from the back of the seats in one-point
// perspective. The stage sits in a gilt proscenium with its red curtains drawn open, a grand
// piano at one side and a spotlight on the empty stage; the side walls carry wall lights and
// exit doors, and rows of blue chairs fill the floor down to the bottom edge.
//
// Scale: Ada's shipped story sprite is 18 native rows, 1.25 m, so the proscenium plane is 14.4
// native px per metre, seen from 16 m away with the eye 3 m above the floor. The room's shell is
// ray-cast per pixel; furniture and trim are projected onto it.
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
const WALL = hex("efe2cf");
const WALL_D = hex("dccbb0");
const PANEL = hex("b07a52");
const PANEL_D = hex("8c5d3c");
const CEILING_TONE = hex("e6d6bd");
const BEAM = hex("cdb896");
const FLOOR = hex("d7ad7c");
const FLOOR_D = hex("b98d5f");
const CARPET = hex("9e3a4c");
const CARPET_D = hex("7e2a3b");
const STAGE_FLOOR = hex("8a5a3c");
const STAGE_FLOOR_D = hex("6f452d");
const STAGE_FACE = hex("5e3a4e");
const STAGE_FACE_D = hex("482b3c");
const CURTAIN = hex("d34263");
const CURTAIN_L = hex("e8708a");
const CURTAIN_D = hex("a32a4a");
const CURTAIN_INK = hex("5c1428");
const BACKDROP = hex("7d2440");
const BACKDROP_D = hex("64193a");
const GOLD = hex("e0b75a");
const GOLD_L = hex("f4d88c");
const GOLD_D = hex("b48a35");
const CHAIR = hex("6f93cf");
const CHAIR_L = hex("93b1e0");
const CHAIR_D = hex("4f6fa8");
const CHAIR_INK = hex("263a66");
const LEG = hex("3a3f55");
const PIANO = hex("2a2630");
const PIANO_L = hex("4a4554");
const KEYS = hex("f4efe6");
const POOL = hex("fff3c4");
const POOL_EDGE = hex("f6dc96");
const BEAM_LIGHT = hex("fff6d8");
const SCONCE = hex("ffe7a3");
const EXIT = hex("2f9e5a");
const WOOD = hex("b5835a");
const WOOD_L = hex("cf9d70");
const WOOD_INK = hex("4a2c20");
const STEEL = hex("9aa6b4");
const STEEL_D = hex("6d7886");

const WIDTH = NATIVE.width;
/** Metres from the camera to the proscenium plane, and native px per metre there. */
const FRONT = 16;
const PER_M = 14.4;
const K = PER_M * FRONT;
const EYE = 3;
/** The vanishing point, so the hall floor meets the proscenium plane on row 96. */
const VP = { x: 160, y: 96 - EYE * PER_M } as const;
const HALL_HALF = 7;
const HALL_TOP = 5.6;
const STAGE_H = 0.7;
const OPENING = { half: 4.5, top: 3.9 } as const;
const STAGE_BACK = 21.6;
const STAGE_HALF = 6;
const STAGE_TOP = 4.6;
/** The spotlight's pool on the stage floor, lateral and depth centre and radii in metres. */
const SPOT = { lat: 0.9, d: 17, rLat: 1.25, rD: 0.8 } as const;

/** Screen point of a hall point: lateral metres from the centre line, height, distance. */
const project = (lat: number, h: number, d: number): [number, number] => [
  VP.x + (lat * K) / d,
  VP.y + ((EYE - h) * K) / d,
];
/** Proscenium-plane screen column and row for lateral and height metres. */
const px = (lat: number) => Math.round(VP.x + lat * PER_M);
const row = (h: number) => Math.round(VP.y + (EYE - h) * PER_M);

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!;

type Surface =
  "back" | "ceiling" | "floor" | "left" | "right" | "stageFloor" | "backdrop" | "wing" | "fly";
interface Hit {
  surface: Surface;
  lat: number;
  h: number;
  d: number;
}

/** The nearest shell surface along the pixel's ray: the hall, then the stage through the opening. */
function cast(x: number, y: number): Hit {
  const dx = x + 0.5 - VP.x;
  const dy = y + 0.5 - VP.y;
  const at = (surface: Surface, d: number): Hit => ({
    surface,
    lat: (dx * d) / K,
    h: EYE - (dy * d) / K,
    d,
  });
  const nearest = (candidates: [Surface, number][]) =>
    candidates.reduce((best, next) => (next[1] < best[1] ? next : best));
  const hall: [Surface, number][] = [["back", FRONT]];
  if (dy < 0) hall.push(["ceiling", ((HALL_TOP - EYE) * K) / -dy]);
  if (dy > 0) hall.push(["floor", (EYE * K) / dy]);
  if (dx !== 0) hall.push([dx < 0 ? "left" : "right", (HALL_HALF * K) / Math.abs(dx)]);
  const [surface, d] = nearest(hall);
  const hit = at(surface, d);
  if (
    surface !== "back" ||
    Math.abs(hit.lat) > OPENING.half ||
    hit.h < STAGE_H ||
    hit.h > OPENING.top
  )
    return hit;
  const stage: [Surface, number][] = [["backdrop", STAGE_BACK]];
  if (dy > 0) stage.push(["stageFloor", ((EYE - STAGE_H) * K) / dy]);
  if (dy < 0) stage.push(["fly", ((STAGE_TOP - EYE) * K) / -dy]);
  if (dx !== 0) stage.push(["wing", (STAGE_HALF * K) / Math.abs(dx)]);
  return at(...nearest(stage));
}

/** A surface's fill and a cell id; grid lines fall where neighbouring cells differ. */
function shade({ d, h, lat, surface }: Hit): { colour: Rgb; cell: number; line: Rgb } {
  switch (surface) {
    case "ceiling":
      return {
        colour: CEILING_TONE,
        cell: Math.floor(d / 2) * 100 + Math.floor(lat / 2),
        line: BEAM,
      };
    case "floor": {
      if (Math.abs(lat) < 0.6) return { colour: CARPET, cell: 0, line: CARPET_D };
      const plank = Math.floor(lat / 0.5);
      return {
        colour: FLOOR,
        cell: plank * 100 + Math.floor((d + (((plank % 3) + 3) % 3) * 0.8) / 2.4),
        line: FLOOR_D,
      };
    }
    case "left":
    case "right": {
      const bay = d % 3;
      if (h > HALL_TOP - 0.25) return { colour: WALL_D, cell: 1, line: WALL_D };
      if (bay < 0.35) return { colour: WALL_D, cell: 2, line: mix(WALL_D, INK, 0.2) };
      if (h < 1.1) return { colour: PANEL, cell: 3 + Math.floor(d), line: PANEL_D };
      return { colour: WALL, cell: 4, line: mix(WALL, INK, 0.2) };
    }
    case "stageFloor": {
      const ring = ((lat - SPOT.lat) / SPOT.rLat) ** 2 + ((d - SPOT.d) / SPOT.rD) ** 2;
      if (ring <= 1) return { colour: ring < 0.55 ? POOL : POOL_EDGE, cell: 1, line: POOL_EDGE };
      return { colour: STAGE_FLOOR, cell: 10 + Math.floor(d / 1.2), line: STAGE_FLOOR_D };
    }
    case "backdrop": {
      const fold = Math.floor(lat / 0.35);
      return { colour: fold % 2 ? BACKDROP : BACKDROP_D, cell: 0, line: BACKDROP };
    }
    case "wing":
    case "fly":
      return { colour: BACKDROP_D, cell: 0, line: BACKDROP_D };
    default:
      return { colour: WALL, cell: 0, line: WALL };
  }
}

function shell(c: PixelCanvas) {
  const hits = Array.from({ length: c.height }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => cast(x, y)),
  );
  const shades = hits.map((line) => line.map(shade));
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < WIDTH; x++) {
      const here = shades[y]![x]!;
      const edge = [
        [x + 1, y],
        [x, y + 1],
      ].some(([nx, ny]) => {
        const other = shades[ny!]?.[nx!];
        return (
          other !== undefined &&
          hits[ny!]![nx!]!.surface === hits[y]![x]!.surface &&
          other.cell !== here.cell
        );
      });
      const surface = hits[y]![x]!.surface;
      if (surface === "stageFloor" && here.cell === 1)
        c.light(x, y, edge ? here.line : here.colour);
      else c.px(x, y, edge ? here.line : here.colour);
    }
  // The corners where the side walls meet the ceiling and floor.
  for (const side of [-1, 1]) {
    const corner = (h: number, d: number) => project(side * HALL_HALF, h, d);
    for (const h of [0, HALL_TOP]) {
      const [x0, y0] = corner(h, FRONT);
      const [x1, y1] = corner(h, 4);
      c.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), mix(WALL_D, INK, 0.3));
    }
  }
}

/** The proscenium wall: the gilt frame, a crest, side panels and the backstage doors. */
function proscenium(c: PixelCanvas) {
  const [l, r] = [px(-OPENING.half), px(OPENING.half)];
  const top = row(OPENING.top);
  const ceiling = row(HALL_TOP);
  const floor = row(0);
  const lip = row(STAGE_H);
  c.hline(px(-HALL_HALF), px(HALL_HALF), ceiling + 1, mix(WALL_D, INK, 0.3));
  c.hline(px(-HALL_HALF), px(HALL_HALF), ceiling + 2, WALL_D);
  // Gilt frame, three px wide with an ink outline.
  c.hline(l - 4, r + 4, top - 4, INK);
  c.vline(l - 4, top - 4, lip, INK);
  c.vline(r + 4, top - 4, lip, INK);
  c.rect(l - 3, top - 3, r + 3, top - 1, GOLD);
  c.rect(l - 3, top - 3, l - 1, lip, GOLD);
  c.rect(r + 1, top - 3, r + 3, lip, GOLD);
  c.hline(l - 3, r + 3, top - 3, GOLD_L);
  c.vline(l - 3, top - 3, lip, GOLD_L);
  c.vline(r + 1, top - 1, lip, GOLD_D);
  c.hline(l - 1, r + 1, top - 1, GOLD_D);
  for (let x = l - 1; x <= r + 1; x += 4) c.px(x, top - 2, GOLD_D);
  // Crest over the arch: a gilt medallion with a lyre.
  const cx = VP.x;
  const cy = top - 10;
  c.rect(cx - 6, cy - 4, cx + 6, cy + 4, INK);
  c.rect(cx - 7, cy - 3, cx + 7, cy + 3, INK);
  c.rect(cx - 5, cy - 3, cx + 5, cy + 3, GOLD);
  c.rect(cx - 6, cy - 2, cx + 6, cy + 2, GOLD);
  c.hline(cx - 4, cx + 4, cy - 3, GOLD_L);
  for (const dx of [-2, 2]) c.vline(cx + dx, cy - 2, cy + 2, GOLD_D);
  c.hline(cx - 2, cx + 2, cy - 2, GOLD_D);
  c.hline(cx - 2, cx + 2, cy + 2, GOLD_D);
  for (const dx of [-1, 0, 1]) c.vline(cx + dx, cy - 1, cy + 1, mix(GOLD_D, INK, 0.2));
  for (const side of [-1, 1]) {
    // Swags of gold from the crest along the arch.
    for (let i = 0; i < 26; i++) {
      const x = cx + side * (9 + i * 2);
      c.px(x, cy + Math.round(2 * Math.sin((i / 26) * Math.PI * 3)), GOLD_D);
    }
    // Stage face, steps and the flank panels.
    const outer = side < 0 ? px(-HALL_HALF) : px(HALL_HALF);
    const inner = side < 0 ? l - 5 : r + 5;
    const [a, b] = side < 0 ? [outer + 1, inner] : [inner, outer - 1];
    c.rect(a, ceiling + 6, b, row(1.1) - 1, WALL);
    c.box(a + 3, ceiling + 6, b - 3, top + 12, mix(WALL, WALL_D, 0.5), WALL_D);
    c.rect(a, row(1.1), b, floor, PANEL);
    c.hline(a, b, row(1.1), PANEL_D);
    for (let x = a + 4; x < b; x += 8) c.vline(x, row(1.1) + 1, floor, PANEL_D);
    c.hline(a, b, floor - 1, PANEL_D);
    backstageDoor(c, side < 0 ? px(-6.3) : px(5.3));
  }
  // The stage face below the lip.
  c.rect(l - 3, lip, r + 3, floor, STAGE_FACE);
  c.hline(l - 3, r + 3, lip, GOLD_D);
  c.hline(l - 3, r + 3, lip + 1, STAGE_FACE_D);
  for (let x = l + 6; x < r; x += 16) c.vline(x, lip + 2, floor, STAGE_FACE_D);
  c.hline(l - 3, r + 3, floor, INK);
}

/** A green exit sign, 7 by 4, top-left at (x, y). */
function exitSign(c: PixelCanvas, x: number, y: number) {
  c.box(x, y, x + 6, y + 3, EXIT, INK);
  for (const [dx, dy] of [
    [3, 1],
    [2, 2],
    [4, 2],
    [1, 1],
    [5, 1],
  ] as const)
    c.light(x + dx, y + dy, WHITE);
}

/** A door 14 px wide in the proscenium flank, from x, with its exit sign. */
function backstageDoor(c: PixelCanvas, x: number) {
  const top = row(2.1);
  const floor = row(0) - 1;
  c.rect(x, top, x + 14, floor, WOOD_INK);
  c.rect(x + 1, top + 1, x + 13, floor, WOOD);
  c.vline(x + 1, top + 1, floor, WOOD_L);
  c.vline(x + 7, top + 1, floor, WOOD_INK);
  for (const a of [x + 2, x + 9]) c.rect(a, top + 4, a + 3, top + 10, mix(WOOD, INK, 0.2));
  c.hline(x + 2, x + 12, top + 15, STEEL);
  c.hline(x + 2, x + 12, top + 16, STEEL_D);
  exitSign(c, x + 4, top - 6);
}

/** The grand piano in side view on the stage, keyboard toward the centre, and its bench. */
function piano(c: PixelCanvas) {
  const d = 18.2;
  const s = K / d;
  const [x0] = project(-3.2, 0, d);
  const [x1] = project(-1.2, 0, d);
  const [l, r] = [Math.round(x0), Math.round(x1)];
  const floor = Math.round(project(0, STAGE_H, d)[1]);
  const top = Math.round(project(0, STAGE_H + 1.0, d)[1]);
  // Lid raised on its stick, hinged along the far side.
  c.poly(
    [
      [l + 2, top],
      [r - 5, top],
      [l + 7, top - 9],
    ],
    PIANO_L,
    INK,
  );
  c.line(l + 12, top - 1, l + 10, top - 6, INK);
  // Case, rim and keyboard.
  c.rect(l, top, r, top + 4, INK);
  c.rect(l + 1, top + 1, r - 1, top + 3, PIANO);
  c.hline(l + 1, r - 1, top + 1, PIANO_L);
  c.px(l, top, mix(BACKDROP_D, INK, 0.5));
  c.px(l, top + 4, mix(BACKDROP_D, INK, 0.5));
  c.rect(r - 4, top - 4, r - 1, top - 1, INK);
  c.rect(r - 3, top - 3, r - 2, top - 1, PIANO_L);
  c.rect(r, top + 1, r + 2, top + 2, INK);
  c.hline(r, r + 1, top + 1, KEYS);
  for (const x of [l + 3, r - 3]) c.rect(x, top + 5, x + 1, floor, INK);
  c.vline(l + Math.round(0.4 * s), top + 5, floor - 1, INK);
  c.rect(l + 8, floor - 2, l + 14, floor - 1, INK);
  c.vline(l + 11, top + 5, floor - 2, INK);
  // Bench at the keyboard.
  const bench = Math.round(project(0, STAGE_H + 0.5, d)[1]);
  c.rect(r + 4, bench, r + 9, bench + 1, INK);
  c.hline(r + 5, r + 8, bench, PIANO_L);
  for (const x of [r + 4, r + 9]) c.vline(x, bench + 2, floor, INK);
}

/** The main curtain drawn open into two gathered legs, with a scalloped valance and fringe. */
function curtains(c: PixelCanvas) {
  const [l, r] = [px(-OPENING.half), px(OPENING.half)];
  const top = row(OPENING.top);
  const lip = row(STAGE_H) - 1;
  const tie = row(1.6);
  const stripe = (x: number) => [CURTAIN_L, CURTAIN, CURTAIN, CURTAIN_D][((x % 4) + 4) % 4]!;
  for (let y = top; y <= lip; y++) {
    const t = y <= tie ? (y - top) / (tie - top) : 1 - (y - tie) / (lip - tie);
    const width = Math.round(y <= tie ? 18 - 9 * t ** 1.6 : 9 + 5 * (1 - t));
    for (let i = 0; i < width; i++) {
      c.px(l + i, y, stripe(i));
      c.px(r - i, y, stripe(i + 1));
    }
    c.px(l + width, y, CURTAIN_INK);
    c.px(r - width, y, CURTAIN_INK);
  }
  for (const [x, dir] of [
    [l, 1],
    [r, -1],
  ] as const) {
    c.hline(Math.min(x, x + dir * 10), Math.max(x, x + dir * 10), tie, GOLD);
    c.px(x + dir * 10, tie + 1, GOLD_D);
    c.px(x + dir * 10, tie + 2, GOLD);
  }
  // Valance across the top of the opening.
  for (let x = l; x <= r; x++) {
    const phase = (x - l) % 13;
    const bottom = top + 6 + (phase < 2 || phase > 10 ? 0 : phase < 4 || phase > 8 ? 1 : 2);
    for (let y = top; y <= bottom; y++) c.px(x, y, stripe(x));
    c.px(x, bottom + 1, (x - l) % 2 ? GOLD : GOLD_D);
    c.px(x, bottom + 2, CURTAIN_INK);
  }
  c.hline(l, r, top, CURTAIN_D);
}

/** A lighting batten across the hall in front of the stage, with the spotlight that is on. */
function batten(c: PixelCanvas): [number, number] {
  const d = 13.2;
  const [x0, y] = project(-STAGE_HALF, 5.2, d).map(Math.round) as [number, number];
  const [x1] = project(STAGE_HALF, 5.2, d).map(Math.round) as [number, number];
  c.hline(x0, x1, y, LEG);
  c.hline(x0, x1, y - 1, STEEL_D);
  let spot: [number, number] = [0, 0];
  for (const lat of [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5]) {
    const [x] = project(lat, 5.2, d).map(Math.round) as [number, number];
    c.rect(x - 1, y + 1, x + 2, y + 4, LEG);
    c.px(x, y + 1, STEEL);
    if (lat === 0.9) {
      c.light(x, y + 4, BEAM_LIGHT);
      c.light(x + 1, y + 4, BEAM_LIGHT);
      spot = [x + 0.5, y + 4];
    } else c.px(x + 1, y + 4, STEEL_D);
  }
  return spot;
}

/** The beam from the lamp to the pool: a dithered warm wash over everything it crosses. */
function beam(c: PixelCanvas, [ax, ay]: [number, number]) {
  const [px0, py] = project(SPOT.lat - SPOT.rLat, STAGE_H, SPOT.d);
  const [px1] = project(SPOT.lat + SPOT.rLat, STAGE_H, SPOT.d);
  for (let y = Math.ceil(ay) + 1; y < py; y++) {
    const t = (y - ay) / (py - ay);
    const a = ax + (px0 - ax) * t;
    const b = ax + (px1 - ax) * t;
    for (let x = Math.ceil(a); x <= Math.floor(b); x++)
      c.px(x, y, mix(c.get(x, y), BEAM_LIGHT, x - a < 1 || b - x < 1 ? 0.12 : 0.22));
  }
}

/** A quadrilateral on a side wall between two distances and heights. */
const wallQuad = (side: number, d0: number, d1: number, h0: number, h1: number) =>
  [
    project(side * HALL_HALF, h0, d0),
    project(side * HALL_HALF, h1, d0),
    project(side * HALL_HALF, h1, d1),
    project(side * HALL_HALF, h0, d1),
  ] as [number, number][];

/** Each side wall's exit door with its sign, and two lit wall lights. */
function sideWalls(c: PixelCanvas) {
  for (const side of [-1, 1]) {
    c.poly(wallQuad(side, 10.9, 12.1, 0, 2.2), WOOD_INK);
    c.poly(wallQuad(side, 11.0, 12.0, 0, 2.1), WOOD);
    c.poly(wallQuad(side, 11.1, 11.4, 1.1, 1.8), mix(WOOD, INK, 0.25));
    c.poly(wallQuad(side, 11.6, 11.9, 1.1, 1.8), mix(WOOD, INK, 0.25));
    c.poly(wallQuad(side, 11.05, 11.95, 1.0, 1.05), STEEL, STEEL_D);
    c.poly(wallQuad(side, 11.15, 11.85, 2.3, 2.6), EXIT, INK);
    const [sx, sy] = project(side * HALL_HALF, 2.45, 11.5).map(Math.round) as [number, number];
    c.light(sx, sy, WHITE);
    for (const d of [13.6, 15.2]) {
      const [x, y] = project(side * HALL_HALF, 2.8, d).map(Math.round) as [number, number];
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -2; dx <= 2; dx++)
          if (Math.abs(dx) + Math.abs(dy) <= 3 && bayer(x + dx, y + dy) < 8)
            c.px(x + dx, y + dy, mix(c.get(x + dx, y + dy), SCONCE, 0.45));
      c.light(x, y, SCONCE);
      c.light(x, y - 1, WHITE);
      c.px(x, y + 1, GOLD_D);
      c.px(x, y + 2, GOLD_D);
    }
  }
}

/** One folding chair seen from behind, its backrest centred on `lat` at distance d. */
function chair(c: PixelCanvas, lat: number, d: number) {
  const s = K / d;
  const leg = Math.max(1, Math.round(0.035 * s)) - 1;
  const front = d + 0.42;
  for (const side of [-0.19, 0.19]) {
    const [x, y0] = project(lat + side, 0.45, front).map(Math.round) as [number, number];
    const y1 = Math.round(project(0, 0, front)[1]);
    c.rect(x, y0, x + leg, y1, mix(LEG, INK, 0.3));
  }
  const [cx] = project(lat, 0, d);
  const x0 = Math.round(cx - 0.23 * s);
  const x1 = Math.round(cx + 0.23 * s);
  const top = Math.round(project(0, 0.88, d)[1]);
  const bottom = Math.round(project(0, 0.5, d)[1]);
  const floor = Math.round(project(0, 0, d)[1]);
  for (const side of [-0.19, 0.19]) {
    const x = Math.round(cx + side * s);
    c.rect(x - (side < 0 ? 0 : leg), bottom, x + (side < 0 ? leg : 0), floor, LEG);
  }
  c.hline(x0 + 1, x1 - 1, top, CHAIR_INK);
  c.rect(x0, top + 1, x1, bottom, CHAIR_INK);
  c.rect(x0 + 1, top + 1, x1 - 1, bottom - 1, CHAIR);
  c.hline(x0 + 1, x1 - 1, top + 1, CHAIR_L);
  if (x1 - x0 >= 9) c.vline(x1 - 2, top + 2, bottom - 1, CHAIR_D);
  if (bottom - top >= 8) c.hline(x0 + 1, x1 - 1, bottom - 2, CHAIR_D);
  c.hline(x0 + 1, x1 - 1, bottom - 1, CHAIR_D);
}

/** Rows of chairs either side of the carpeted centre aisle, back to front. */
function chairs(c: PixelCanvas) {
  for (let d = 14.2; project(0, 0.88, d)[1] < c.height; d -= 0.95) {
    for (let j = 0; 0.98 + 0.56 * j <= 6.02; j++)
      for (const side of [-1, 1]) chair(c, side * (0.98 + 0.56 * j), d);
    if (d < 1.5) break;
  }
}

export function concertHall(): PixelCanvas {
  const c = sceneCanvas(WALL);
  shell(c);
  proscenium(c);
  piano(c);
  curtains(c);
  sideWalls(c);
  beam(c, batten(c));
  chairs(c);
  return c;
}

/** The stage in its gilt frame, from the crest's foot to the stage face. */
export const CONCERT_SUBJECT = {
  left: px(-OPENING.half) - 7,
  top: row(OPENING.top) - 3,
  right: px(OPENING.half) + 7,
  bottom: row(0) - 1,
};

export const CONCERT_HALL: PixelScene = {
  id: "story-concert-hall",
  base: "base-concert-hall",
  width: WIDTH,
  draw: concertHall,
  subject: subjectOf(CONCERT_SUBJECT),
};
