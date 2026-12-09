// Ada's house cutaway: one 480 by 180 drawing (1440 by 540 logical) for every Earth interior at
// home, wide enough that each room's subject box fits a phone's 779-logical-px view at 1:1.
// Upstairs: the landing and stairs, Ada's room, the bathroom and a linen closet; downstairs: the
// front hall with the stairs and the kitchen, under a Cabbagetown bay-and-gable roof with a front
// garden and sidewalk below.
//
// Scale: Ada's shipped story sprite is 18 native rows. Each storey is 30 rows: a 25-row back
// wall, a 5-row floor plane, then a 4-row section slab.
import {
  bayer,
  type Box,
  hex,
  loadSource,
  LOGICAL,
  luma,
  mix,
  type PixelCanvas,
  type PixelScene,
  type Rgb,
  sameRgb,
  sceneCanvas,
  seeded,
  subjectOf,
} from "./pixel-scene.ts";

// Archie's Cabbagetown colours, exact from the source PNG.
const INK: Rgb = [46, 32, 25];
const BRICK: Rgb = [142, 59, 43];
const BRICK_D: Rgb = [94, 38, 32];
const SLATE: Rgb = [90, 105, 136];
const SLATE_D: Rgb = [58, 68, 102];
const WHITE: Rgb = [255, 255, 255];
const STONE: Rgb = [138, 133, 124];
const STONE_D: Rgb = [98, 94, 88];
const STONE_L: Rgb = [192, 203, 220];
const JOIST: Rgb = [115, 62, 57];
const JOIST_L: Rgb = [184, 111, 80];
const SKY: Rgb = [167, 123, 217];
const DUSK_PINK: Rgb = [246, 117, 122];
const DUSK_ORANGE: Rgb = [255, 158, 107];
const DUSK_YELLOW: Rgb = [249, 199, 79];
const SKYLINE: Rgb = [109, 75, 176];
const WIN_FRAME: Rgb = [62, 39, 49];
const IRON: Rgb = [38, 41, 47];
const IRON_L: Rgb = [53, 59, 69];
const GRASS_D: Rgb = [30, 77, 43];
const GRASS: Rgb = [53, 122, 47];
const GRASS_L: Rgb = [107, 138, 53];
const OLIVE: Rgb = [68, 90, 38];
const SOIL: Rgb = [82, 58, 44];
const ARCHIE_LIT: Rgb = [254, 174, 52];
const ARCHIE_LIT_L: Rgb = [254, 231, 97];
const ARCHIE_GLASS: Rgb = [44, 232, 245];

// Dusk seen through glass: the sky bands darkened toward the window frame, so every window stays
// dimmer than the rock's glow.
const glass = (colour: Rgb) => mix(colour, WIN_FRAME, 0.3);
const WINDOW_BANDS = [SKY, SKY, DUSK_PINK, DUSK_ORANGE, DUSK_YELLOW].map(glass);
const WINDOW_SKYLINE = glass(SKYLINE);
const LIT = mix(ARCHIE_LIT, BRICK_D, 0.35);
const LIT_L = mix(ARCHIE_LIT_L, BRICK_D, 0.35);

// Ada's room.
const WALL = hex("dfc9e9");
const WALL_PAT = hex("d3b9e1");
const WALL_INK = hex("6a4f7d");
const TRIM = hex("f6f0ea");
const TRIM_INK = hex("7b6680");
const FLOOR = hex("d9b98f");
const WOOD = hex("c48858");
const WOOD_L = hex("dda673");
const WOOD_D = hex("975f3c");
const WOOD_INK = hex("4a2c20");
const BLANKET = hex("7da6e2");
const BLANKET_L = hex("a7c6f2");
const BLANKET_D = hex("5a7fc6");
const BLANKET_INK = hex("2c3c78");
const SHEET = hex("f4eff7");
const CURTAIN = hex("ec8aa2");
const CURTAIN_L = hex("f5b0c1");
const CURTAIN_D = hex("c9647e");
const CURTAIN_INK = hex("7a3448");
const GLOW_LINE = hex("53d1c2");
export const GLOW = hex("96ecde");
/** The light the glow casts on the room, a little paler than the glow itself. */
const WASH = mix(GLOW, WHITE, 0.25);
const LAMP = hex("f2c95c");
const LAMP_D = hex("d39b38");
const METAL = hex("5b6788");
const SPINDLE = hex("eadfcf");
const POSTER = hex("f2d36b");
const PURPLE = hex("9f7cc9");
const TEAL = hex("4fa3a0");
const RED = hex("d9545e");
const GOLD = hex("f0b24a");
const VIOLET = hex("7d6bc7");
const LEAF = hex("5fb35a");
const LEAF_D = hex("3c8a44");
const POT = hex("d9825b");
const ROCK = hex("93877e");
const ROCK_L = hex("b8aea5");
const ROCK_D = hex("6c625b");
const ROCK_INK = hex("2f2826");
// Desk props: Phantom's blank cards, Needle's recorder on its song sheet, the party cards.
const PAPER = hex("fbf7ee");
const PAPER_INK = hex("b9a98c");
const RECORDER = hex("69473a");
const RECORDER_L = hex("8c6450");
const RINGS = hex("efe4c8");
const STAFF = hex("8a7f9c");
const PARTY_CARDS = ["f6757a", "fee761", "63c74d", "8fb2dc"].map(hex);
// The banister in light wood, so the stair head reads as a rail rather than a dark band.
const RAIL = WOOD_L;
const RAIL_EDGE = WOOD;

// Hall, kitchen and bathroom.
const HALL_WALL = hex("e8d8c0");
const HALL_FLOOR = hex("d6b48e");
const KITCHEN_WALL = hex("f6e2b8");
const CABINET = hex("93c2b0");
const CABINET_D = hex("6f9e8c");
const CABINET_L = hex("b5dccd");
const COUNTER = hex("e9d6b0");
const CLOTH = hex("ef9b84");
const CLOTH_D = hex("cf7a66");
const TILE = hex("d9b487");
const TILE_D = hex("c49d6c");
const DOOR = hex("a98bc4");
const DOOR_D = hex("8a6ca6");
const DOOR_L = hex("c4abd9");
const COAT_Y = hex("f0c95e");
const COAT_B = hex("86ade0");
const LEAD = hex("d34a4a");
const BATH_WALL = hex("cfe7e4");
const BATH_GROUT = hex("a9d1cc");
const BATH_FLOOR = hex("b7d3e3");
const PORCELAIN = hex("f7f7f4");
const PORCELAIN_D = hex("c9d2d6");
const MIRROR = hex("bfe3f0");
const STEEL = hex("9aa6b4");
const STEEL_D = hex("6d7886");
const SHOWER = hex("f2c95c");
const SHOWER_D = hex("d9a63e");
const PLASTER = hex("efe6d8");
const CUPBOARD = hex("cdb79a");
const FRIDGE = hex("eef1ee");
const FOOD = hex("e98a3d");
const BREAD = hex("f6b26b");
const GREEN = hex("6fb36a");
const HOB = hex("3a3a48");
const POT_RED = hex("ef8a8a");
const BLUE = hex("5a7fc6");
const MAT = hex("8f6a4a");
const MAT_L = hex("a57d58");
const SHOE = hex("3a3a48");

// Layout, native px.
const WIDTH = 480;
const HX0 = 33;
const HX1 = 464;
const IX0 = HX0 + 4;
const IX1 = HX1 - 4;
/**
 * The attic slab's first row. The house and Archie's backdrop sit LIFT rows above his layout,
 * the sky trimmed at the top and the garden deepened below, so the downstairs floor clears the
 * tallest story panel on a phone (art/storybook.md "Subject boxes").
 */
const LIFT = 16;
const ATTIC = 37 - LIFT;
interface Storey {
  ceil: number;
  base: number;
  floor0: number;
  floor1: number;
  foot: number;
}
/** A storey from its ceiling row: a 25-row back wall, then a 5-row floor. */
const storey = (ceil: number): Storey => ({
  ceil,
  base: ceil + 24,
  floor0: ceil + 25,
  floor1: ceil + 29,
  foot: ceil + 26,
});
const UP = storey(ATTIC + 4);
const SLAB1 = UP.floor1 + 1;
const GR = storey(SLAB1 + 4);
const SLAB0 = GR.floor1 + 1;
/** First row below the foundation: the front garden, then the sidewalk. */
const GARDEN = SLAB0 + 8;

/** The rooms' inclusive native bounds, back wall to floor front. */
export const ROOMS = {
  adaRoom: { left: 176, top: UP.ceil, right: 303, bottom: UP.floor1 },
  bathroom: { left: 308, top: UP.ceil, right: 404, bottom: UP.floor1 },
  frontHall: { left: IX0, top: GR.ceil, right: 226, bottom: GR.floor1 },
  kitchen: { left: 231, top: GR.ceil, right: IX1, bottom: GR.floor1 },
  landing: { left: IX0, top: UP.ceil, right: 171, bottom: UP.floor1 },
  linen: { left: 409, top: UP.ceil, right: IX1, bottom: UP.floor1 },
} as const satisfies Record<string, Box>;
/** The rock's cells on Ada's desk, which stands from column 51 of her room, top row foot - 11. */
const ROCK_BOX: Box = {
  left: ROOMS.adaRoom.left + 63,
  top: UP.foot - 16,
  right: ROOMS.adaRoom.left + 70,
  bottom: UP.foot - 12,
};
/** The front door's leaf, and the stairs' first riser. */
const FRONT_DOOR = { left: 56, right: 69 } as const;
const STAIR_X = 122;

export type Lighting = "day" | "night" | "morning";

/** One drawing's inputs: the lighting and which variant props are shown. */
export interface HouseOptions {
  lighting: Lighting;
  /** The rock on Ada's desk, as dug up or polished with its glowing pattern. */
  rock: "unpolished" | "polished";
  /** Supper on the kitchen table. */
  supper: boolean;
  /** A boarding glow frame: the rock's glow grown to a third, two thirds or all of the room. */
  glow?: 1 | 2 | 3;
  /** At night, the rock's peak glow, the top of the sleep scene's breath. */
  peak?: boolean;
  /** What lies on the desk's free left end. */
  desk?: "invitations" | "recorder" | "party";
}

export interface House {
  canvas: PixelCanvas;
  /** Every window pane's glass, for the brightness check against the rock's glow. */
  windows: Box[];
  /** The rock's cells on the desk. */
  rock: Box;
}

/** Window glass and the sky behind the house for one lighting. */
interface Outside {
  /** Glass bands, top to bottom, and the rooftops seen through it. */
  glass: readonly Rgb[];
  skyline: Rgb;
  /** Archie's sky colours replaced: his flat sky by bands down the canvas, the rest one to one. */
  sky?: { bands: readonly Rgb[]; pairs: readonly (readonly [Rgb, Rgb])[] };
}

const NIGHT_SKY = ["10143a", "131843", "171d4c", "1b2255", "20285c"].map(hex);
const MORNING_SKY = ["a9c6e6", "bcd2e6", "d3dbe0", "ecd9c4", "f6d4b0"].map(hex);
const OUTSIDE: Record<Lighting, Outside> = {
  day: { glass: WINDOW_BANDS, skyline: WINDOW_SKYLINE },
  night: {
    glass: ["121839", "151b42", "181f4a", "1c2452", "202959"].map(hex),
    skyline: hex("0b0e26"),
    sky: {
      bands: NIGHT_SKY,
      pairs: [
        [DUSK_PINK, hex("232b60")],
        [DUSK_ORANGE, hex("262f66")],
        [DUSK_YELLOW, hex("2a346c")],
        [SKYLINE, hex("0e1230")],
      ],
    },
  },
  morning: {
    glass: ["b9d3e8", "d6dee0", "f3d7b0", "f8cf98", "fbd690"].map(hex).map(glass),
    skyline: glass(hex("9d97b8")),
    sky: {
      bands: MORNING_SKY,
      pairs: [
        [DUSK_PINK, hex("f8c6a4")],
        [DUSK_ORANGE, hex("fbd49c")],
        [DUSK_YELLOW, hex("fde3aa")],
        [SKYLINE, hex("a29fc2")],
      ],
    },
  },
};
/** Night: the moon and stars, drawn as light so the grade keeps them; all stay below the rock. */
const MOON = hex("aeb4ca");
const MOON_D = hex("8e95ad");
const STAR = hex("9aa3c8");
const SUN = hex("fff0c2");
const SUN_HALO = hex("ffe1a6");
const SUNBEAM = hex("ffd98a");

type Draw = (c: PixelCanvas, windows: Box[], options: HouseOptions) => void;

const pattern = (
  c: PixelCanvas,
  x: number,
  y: number,
  rows: readonly string[],
  ink: Record<string, Rgb>,
) => {
  for (const [j, row] of rows.entries())
    for (const [i, key] of [...row].entries()) if (ink[key]) c.px(x + i, y + j, ink[key]);
};

/**
 * Archie's Cabbagetown sky, neighbours and roofline from two overlapping 240-column spans of the
 * 360-column source, joined behind the house and raised LIFT rows with the house, so the top of
 * his sky is trimmed; its lit windows dimmed like the house's. At night
 * and in the morning the sky is recoloured as light the grade keeps, and at night the
 * neighbours' lamplit windows stay warm.
 */
function background(c: PixelCanvas, lighting: Lighting) {
  const source = loadSource("backdrop-cabbagetown.png");
  const [top, bottom] = [LIFT, GARDEN - 1 + LIFT];
  c.copy(source, { left: 10, top, right: 249, bottom }, 0, 0);
  c.copy(source, { left: 115, top, right: 354, bottom }, 240, 0);
  // Clear sky above the roof, where the trim leaves only the shaft of Archie's tower.
  c.rect(HX0 - 8, 0, HX1 + 8, ATTIC - 1, SKY);
  c.remap({ left: 0, top: 0, right: c.width - 1, bottom: GARDEN - 1 }, [
    [ARCHIE_LIT, LIT],
    [ARCHIE_LIT_L, LIT_L],
    [ARCHIE_GLASS, mix(ARCHIE_GLASS, WIN_FRAME, 0.45)],
  ]);
  const { sky } = OUTSIDE[lighting];
  if (!sky) return;
  const lit = lighting === "night" ? [LIT, LIT_L] : [];
  const span = GARDEN - 30;
  for (let y = 0; y < GARDEN; y++)
    for (let x = 0; x < c.width; x++) {
      const at = c.get(x, y);
      if (sameRgb(at, SKY)) {
        const band = Math.min(sky.bands.length - 1, (y * sky.bands.length) / span);
        const step = Math.floor(band + bayer(x, y) / 16 - 0.5);
        c.light(x, y, sky.bands[Math.max(0, Math.min(sky.bands.length - 1, step))]!);
      } else {
        const pair = sky.pairs.find(([from]) => sameRgb(at, from));
        if (pair) c.light(x, y, pair[1]);
        else if (lit.some((colour) => sameRgb(at, colour))) c.light(x, y, at);
      }
    }
  if (lighting === "night") {
    const random = seeded(7);
    for (let k = 0; k < 70; k++) {
      const [x, y] = [random.int(0, c.width), random.int(0, 40)];
      if (sky.bands.some((band) => sameRgb(c.get(x, y), band)))
        c.light(x, y, k % 5 ? mix(STAR, NIGHT_SKY[0]!, 0.35) : STAR);
    }
  } else {
    // The low sun over the rooftops on the right, with a dithered halo.
    const [sx, sy] = [446, 10];
    for (let y = sy - 9; y <= sy + 9; y++)
      for (let x = sx - 9; x <= sx + 9; x++) {
        const d = Math.hypot(x - sx, y - sy);
        const here = c.get(x, y);
        if (!sky.bands.some((band) => sameRgb(here, band))) continue;
        if (d <= 4.5) c.light(x, y, SUN);
        else if (d <= 6.5 || (d <= 9 && bayer(x, y) < 6)) c.light(x, y, SUN_HALO);
      }
  }
}

function roomBox(
  c: PixelCanvas,
  x0: number,
  x1: number,
  st: Storey,
  wall: Rgb,
  floor: Rgb,
  tiles?: Rgb,
) {
  c.rect(x0, st.ceil, x1, st.base, wall);
  c.hline(x0, x1, st.ceil, mix(wall, INK, 0.25));
  c.hline(x0, x1, st.base - 2, mix(wall, INK, 0.45));
  c.hline(x0, x1, st.base - 1, TRIM);
  c.hline(x0, x1, st.base, mix(wall, INK, 0.45));
  const shade = tiles ?? mix(floor, INK, 0.18);
  for (let y = st.floor0; y <= st.floor1; y++) {
    c.hline(x0, x1, y, floor);
    if (tiles) {
      const w = 3 + (y - st.floor0);
      for (let x = x0; x <= x1; x++)
        if ((Math.floor((x - x0) / w) + y) % 2 === 0) c.px(x, y, shade);
    } else {
      if (y % 2 === 0) c.hline(x0, x1, y, mix(floor, WHITE, 0.12));
      const step = 17 + (y - st.floor0) * 3;
      for (let x = x0 + ((y * 7) % step); x <= x1; x += step) c.px(x, y, shade);
    }
  }
  c.hline(x0, x1, st.floor0, shade);
}

function slab(c: PixelCanvas, y: number) {
  c.hline(IX0, IX1, y, INK);
  c.rect(IX0, y + 1, IX1, y + 2, JOIST);
  for (let x = IX0 + 2; x < IX1; x += 7) c.rect(x, y + 1, x + 2, y + 2, JOIST_L);
  c.hline(IX0, IX1, y + 3, INK);
}

/** An interior wall in section, 4 px thick, with an optional doorway from row `door`. */
function cutWall(c: PixelCanvas, x: number, st: Storey, door?: number) {
  c.rect(x, st.ceil, x + 3, st.floor1, INK);
  c.rect(x + 1, st.ceil, x + 2, st.floor1, PLASTER);
  if (door === undefined) return;
  c.rect(x, door, x + 3, st.floor1, mix(PLASTER, INK, 0.2));
  c.rect(x, st.floor0, x + 3, st.floor1, c.get(x - 1, st.floor0 + 1));
  c.hline(x, x + 3, door - 1, INK);
  c.vline(x, door, st.base, TRIM);
  c.vline(x + 3, door, st.base, TRIM);
}

function outerWalls(c: PixelCanvas) {
  for (const x0 of [HX0, HX1 - 3]) {
    c.rect(x0, ATTIC, x0 + 3, SLAB0 + 2, INK);
    c.rect(x0 + 1, ATTIC + 1, x0 + 2, SLAB0 + 2, BRICK);
    for (let y = ATTIC + 2; y < SLAB0 + 2; y += 3)
      c.px(x0 + 1 + (Math.floor(y / 3) % 2), y, BRICK_D);
  }
  c.rect(HX0 - 2, SLAB0 + 3, HX1 + 2, SLAB0 + 7, STONE);
  c.hline(HX0 - 2, HX1 + 2, SLAB0 + 3, INK);
  c.hline(HX0 - 2, HX1 + 2, SLAB0 + 7, STONE_D);
  for (let x = HX0; x < HX1; x += 8) c.vline(x + (x % 16 ? 4 : 0), SLAB0 + 4, SLAB0 + 6, STONE_D);
  c.hline(HX0 - 2, HX1 + 2, SLAB0 + 5, STONE_D);
}

/** A window of the lighting's sky with rooftops, a frame and a sill; stars at night. */
function window(
  c: PixelCanvas,
  windows: Box[],
  lighting: Lighting,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const { glass: bands, skyline } = OUTSIDE[lighting];
  const height = y1 - y0 + 1;
  const pane = lighting === "day" ? c.px.bind(c) : c.light.bind(c);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      pane(
        x,
        y,
        bands[Math.min(bands.length - 1, Math.floor(((y - y0) * bands.length) / height))]!,
      );
  for (let x = x0; x <= x1; x++)
    for (let y = y1 - (Math.floor(x / 4) % 3 ? 2 : 4); y <= y1; y++) pane(x, y, skyline);
  if (lighting === "night")
    for (const [dx, dy] of [
      [2, 1],
      [x1 - x0 - 3, 2],
      [Math.floor((x1 - x0) / 2) + 2, 4],
    ] as const)
      if (y0 + dy < y1 - 4) c.light(x0 + dx, y0 + dy, STAR);
  const mullion = Math.floor((x0 + x1) / 2);
  c.vline(mullion, y0, y1, TRIM);
  c.hline(x0 - 1, x1 + 1, y0 - 1, TRIM);
  c.hline(x0 - 1, x1 + 1, y1 + 1, TRIM);
  c.vline(x0 - 1, y0 - 1, y1 + 1, TRIM);
  c.vline(x1 + 1, y0 - 1, y1 + 1, TRIM);
  c.hline(x0 - 2, x1 + 2, y0 - 2, TRIM_INK);
  c.vline(x0 - 2, y0 - 2, y1 + 2, TRIM_INK);
  c.vline(x1 + 2, y0 - 2, y1 + 2, TRIM_INK);
  c.hline(x0 - 3, x1 + 3, y1 + 2, TRIM);
  c.hline(x0 - 3, x1 + 3, y1 + 3, TRIM_INK);
  windows.push(
    { left: x0, top: y0, right: mullion - 1, bottom: y1 },
    { left: mullion + 1, top: y0, right: x1, bottom: y1 },
  );
}

const roof: Draw = (c, windows, { lighting }) => {
  const eave = ATTIC - 1;
  // The slate roof rises 24 rows over 66 across, from its eave to row 8.
  const ridge = 8;
  const run = Math.round((66 * (eave - ridge)) / 24);
  const [lx0, lx1, rx0, rx1] = [HX0 - 8, HX0 - 8 + run, HX1 + 8, HX1 + 8 - run];
  for (let y = ridge; y <= eave; y++) {
    const t = (y - ridge) / (eave - ridge);
    const xa = Math.round(lx1 + (lx0 - lx1) * t);
    const xb = Math.round(rx1 + (rx0 - rx1) * t);
    c.hline(xa, xb, y, SLATE);
    if ((y - ridge) % 3 === 2) c.hline(xa, xb, y, SLATE_D);
    else
      for (let x = xa + (Math.floor((y - ridge) / 3) % 2 ? 0 : 3); x < xb; x += 6)
        c.px(x, y, SLATE_D);
  }
  c.line(lx0, eave, lx1, ridge, WHITE);
  c.line(rx0, eave, rx1, ridge, WHITE);
  c.hline(lx1, rx1, ridge, WHITE);
  c.hline(lx0, rx0, eave, SLATE_D);
  // Chimney.
  const chimney = 150;
  c.rect(chimney, ridge - 6, chimney + 10, ridge + 4, INK);
  c.rect(chimney + 1, ridge - 5, chimney + 9, ridge + 4, BRICK);
  for (let y = ridge - 4; y < ridge + 4; y += 3) c.hline(chimney + 1, chimney + 9, y, BRICK_D);
  c.rect(chimney - 1, ridge - 7, chimney + 11, ridge - 6, STONE_D);
  // Bay-and-gable: a brick gable from row 1 with a white bargeboard and the lit attic window,
  // whose six rows of glass end 7 rows above the eave.
  const apexX = 380;
  const [gx0, gx1, apexY] = [apexX - 32, apexX + 32, 1];
  for (let y = apexY; y <= eave; y++) {
    const t = (y - apexY) / (eave - apexY);
    const xa = Math.round(apexX + (gx0 - apexX) * t);
    const xb = Math.round(apexX + (gx1 - apexX) * t);
    c.hline(xa, xb, y, BRICK);
    if (y % 3 === 0)
      for (let x = xa + (Math.floor(y / 3) % 2) * 2; x < xb; x += 4) c.px(x, y, BRICK_D);
  }
  for (const dx of [0, 1]) {
    c.line(gx0 - dx, eave, apexX, apexY - dx, WHITE);
    c.line(gx1 + dx, eave, apexX, apexY - dx, WHITE);
  }
  c.line(gx0 + 2, eave, apexX, apexY + 2, INK);
  c.line(gx1 - 2, eave, apexX, apexY + 2, INK);
  const [g0, g1] = [eave - 12, eave - 7];
  c.rect(apexX - 7, g0 - 2, apexX + 7, g1 + 1, WIN_FRAME);
  // Lamplit at dusk; dark glass at night and in the morning.
  const { glass: bands } = OUTSIDE[lighting];
  for (let y = g0; y <= g1; y++)
    for (let x = apexX - 5; x <= apexX + 5; x++)
      c.light(
        x,
        y,
        lighting === "day"
          ? y < g0 + 2
            ? LIT_L
            : LIT
          : bands[Math.floor(((y - g0) * bands.length) / (g1 - g0 + 1))]!,
      );
  c.vline(apexX, g0, g1, WIN_FRAME);
  c.hline(apexX - 5, apexX + 5, g0 + 3, WIN_FRAME);
  c.rect(apexX - 8, g1 + 2, apexX + 8, g1 + 3, WHITE);
  for (const x of [apexX - 6, apexX + 6]) c.px(x, g0 - 3, WHITE);
  c.hline(apexX - 5, apexX + 5, g0 - 4, WHITE);
  windows.push({ left: apexX - 5, top: g0, right: apexX + 5, bottom: g1 });
};

const ROCK_SHAPE = ["..XXXX..", ".XLLMMX.", "XLMGBMDX", "XGMMGGDX", ".XXXXXX."];

/**
 * The rock on the desk, its cells' box returned. Polished, every cell is light the grade keeps,
 * and `shine` (0 faint to 1 full) brightens the pattern and tints the stone; its halo is
 * `glowWash`.
 */
function rock(c: PixelCanvas, rx: number, base: number, shine?: number): Box {
  const ry = base - ROCK_SHAPE.length + 1;
  const ink: Record<string, Rgb> = { X: ROCK_INK, L: ROCK_L, M: ROCK, D: ROCK_D, G: ROCK, B: ROCK };
  for (const [j, row] of ROCK_SHAPE.entries())
    for (const [i, key] of [...row].entries()) {
      if (key === ".") continue;
      const [x, y] = [rx + i, ry + j];
      if (shine === undefined) c.px(x, y, ink[key]!);
      else if (key === "G") c.light(x, y, mix(GLOW_LINE, mix(GLOW, WHITE, 0.6), shine));
      else if (key === "B") c.light(x, y, shine > 0 ? WHITE : mix(GLOW, WHITE, 0.5));
      else c.light(x, y, key === "X" ? ink[key]! : mix(ink[key]!, GLOW, 0.4 * shine));
    }
  if (shine === undefined) c.px(rx + 2, ry + 3, SOIL);
  return { left: rx, top: ry, right: rx + ROCK_SHAPE[0]!.length - 1, bottom: base };
}

/**
 * The rock's glow over Ada's room: within `radius` of the rock (rows counting 1 / 0.6, so the
 * halo is an ellipse 0.6 as high as wide) the falloff is linear, posterised into four solid bands
 * with ordered dither only across each band's outer half; band k of 4 mixes toward the glow
 * colour by k / 4 of `peak`. Light sources keep their colour.
 */
function glowWash(c: PixelCanvas, rock: Box, radius: number, peak: number) {
  const { bottom, left, right, top } = ROOMS.adaRoom;
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      if (c.emissive[y * c.width + x]) continue;
      const dx = Math.max(rock.left - x, 0, x - rock.right);
      const dy = Math.max(rock.top - y, 0, y - rock.bottom) / 0.6;
      const s = 4 * (1 - Math.hypot(dx, dy) / radius);
      if (s <= 0.5) continue;
      let band = Math.floor(s);
      if (s - band > 0.5 && bayer(x, y) < (s - band - 0.5) * 32) band++;
      if (band > 0) c.px(x, y, mix(c.get(x, y), WASH, (Math.min(band, 4) / 4) * peak));
    }
}

/** The rock's halo radius and peak for each glowing state. */
const HALO = {
  faint: [5, 0.55],
  night: [14, 0.75],
  peak: [22, 0.85],
  1: [20, 0.6],
  2: [48, 0.65],
  3: [130, 0.7],
} as const;

/** The desk props on the free left end, from column `x` (nine columns), standing on `surface`. */
function deskProps(c: PixelCanvas, x: number, surface: number, kind: HouseOptions["desk"]) {
  if (kind === "invitations") {
    // Two blank cream cards standing side by side.
    c.box(x, surface - 5, x + 4, surface, PAPER, PAPER_INK);
    c.box(x + 4, surface - 4, x + 8, surface, PAPER, PAPER_INK);
  } else if (kind === "party") {
    // Four coloured cards standing in two rows, the front pair lower.
    for (const [k, colour] of PARTY_CARDS.entries()) {
      const [a, top] = [x + (k % 2) * 4 + (k < 2 ? 0 : 1), surface - (k < 2 ? 6 : 3)];
      c.box(a, top, a + 3, surface, colour, mix(colour, INK, 0.45));
    }
  } else if (kind === "recorder") {
    // The song sheet lying on the desk, the recorder on it: ivory beak left, two ivory rings,
    // the bell flaring at the right.
    c.hline(x, x + 8, surface, PAPER_INK);
    c.hline(x, x + 8, surface - 1, PAPER);
    for (let k = x + 1; k < x + 8; k += 2) c.px(k, surface - 1, STAFF);
    c.hline(x + 1, x + 8, surface - 2, RECORDER);
    c.px(x, surface - 2, RINGS);
    for (const k of [x + 3, x + 5]) c.px(k, surface - 2, RINGS);
    c.px(x + 1, surface - 3, RECORDER_L);
    c.hline(x + 7, x + 8, surface - 3, RECORDER);
  }
}

const adaRoom: Draw = (c, windows, options) => {
  const { desk, lighting, rock: state } = options;
  const st = UP;
  const { left: x0, right: x1 } = ROOMS.adaRoom;
  roomBox(c, x0, x1, st, WALL, FLOOR);
  for (let y = st.ceil + 4; y < st.base - 3; y += 6)
    for (let x = x0 + (Math.floor(y / 6) % 2 ? 3 : 0); x < x1; x += 6) c.px(x, y, WALL_PAT);
  const F = st.foot;
  // Bed, head on the left by the doorway.
  const [bx0, bx1] = [x0 + 2, x0 + 33];
  c.rect(bx0, F - 15, bx0 + 2, F, WOOD_INK);
  c.vline(bx0 + 1, F - 14, F - 1, WOOD);
  c.rect(bx1 - 2, F - 10, bx1, F, WOOD_INK);
  c.vline(bx1 - 1, F - 9, F - 1, WOOD);
  c.rect(bx0 + 3, F - 4, bx1 - 3, F - 2, WOOD_INK);
  c.hline(bx0 + 3, bx1 - 3, F - 3, WOOD);
  c.rect(bx0 + 3, F - 8, bx1 - 3, F - 5, SHEET);
  c.hline(bx0 + 3, bx1 - 3, F - 8, WALL_INK);
  c.rect(bx0 + 3, F - 10, bx0 + 8, F - 8, WALL_INK);
  c.rect(bx0 + 4, F - 9, bx0 + 7, F - 8, SHEET);
  c.rect(bx0 + 10, F - 9, bx1 - 3, F - 3, BLANKET_INK);
  c.rect(bx0 + 11, F - 8, bx1 - 3, F - 4, BLANKET);
  c.rect(bx0 + 11, F - 8, bx0 + 12, F - 4, BLANKET_L);
  c.hline(bx0 + 13, bx1 - 3, F - 8, BLANKET_L);
  c.hline(bx0 + 13, bx1 - 3, F - 4, BLANKET_D);
  for (let x = bx0 + 17; x < bx1 - 3; x += 5) c.px(x, F - 6, BLANKET_D);
  // Shelf above the bed.
  const [sx, sy] = [x0 + 8, F - 18];
  let bx = sx + 1;
  for (const [colour, height] of [
    [RED, 4],
    [TEAL, 3],
    [GOLD, 4],
    [VIOLET, 3],
  ] as const) {
    c.rect(bx, sy - height, bx + 1, sy - 1, colour);
    c.px(bx + 1, sy - height, WOOD_INK);
    bx += 2;
  }
  c.rect(sx + 12, sy - 2, sx + 14, sy - 1, POT);
  c.px(sx + 12, sy - 3, LEAF);
  c.px(sx + 13, sy - 4, LEAF);
  c.px(sx + 14, sy - 3, LEAF_D);
  c.rect(sx, sy, sx + 16, sy + 1, WOOD_INK);
  c.hline(sx + 1, sx + 15, sy, WOOD_L);
  // Poster.
  const px0 = x0 + 37;
  c.box(px0, st.ceil + 5, px0 + 6, st.ceil + 13, POSTER, WALL_INK);
  c.rect(px0 + 2, st.ceil + 7, px0 + 3, st.ceil + 8, PURPLE);
  c.rect(px0 + 3, st.ceil + 10, px0 + 4, st.ceil + 11, PURPLE);
  // Chair facing the desk.
  const cx = x0 + 44;
  c.rect(cx, F - 13, cx + 1, F, WOOD_INK);
  c.vline(cx + 1, F - 12, F - 7, PURPLE);
  c.rect(cx, F - 7, cx + 6, F - 6, WOOD_INK);
  c.hline(cx + 1, cx + 6, F - 7, PURPLE);
  c.vline(cx + 6, F - 5, F, WOOD_INK);
  // Desk with the rock and the lamp, off.
  const [dx0, dx1, top] = [x0 + 51, x0 + 77, F - 11];
  c.rect(dx0, top, dx1, top + 2, WOOD_INK);
  c.hline(dx0 + 1, dx1 - 1, top + 1, WOOD_L);
  c.rect(dx0 + 1, top + 3, dx0 + 2, F, WOOD_INK);
  c.vline(dx0 + 2, top + 3, F - 1, WOOD);
  c.rect(dx1 - 8, top + 3, dx1 - 1, F, WOOD_INK);
  c.rect(dx1 - 7, top + 3, dx1 - 2, F - 1, WOOD);
  c.hline(dx1 - 7, dx1 - 2, top + 6, WOOD_D);
  c.px(dx1 - 5, top + 4, WOOD_INK);
  c.px(dx1 - 5, top + 8, WOOD_INK);
  const surface = top - 1;
  deskProps(c, dx0 + 2, surface, desk);
  const lx = dx1 - 2;
  c.hline(lx - 1, lx + 1, surface, METAL);
  c.vline(lx, surface - 3, surface - 1, METAL);
  c.hline(lx - 1, lx + 1, surface - 5, LAMP);
  c.hline(lx - 2, lx + 2, surface - 4, LAMP);
  c.px(lx + 2, surface - 4, LAMP_D);
  c.hline(lx - 1, lx + 1, surface - 6, WOOD_INK);
  rock(c, ROCK_BOX.left, ROCK_BOX.bottom, state === "polished" ? shine(options) : undefined);
  // Window with pink curtains.
  const [wx0, wx1, wy0, wy1] = [x0 + 83, x0 + 97, st.ceil + 5, st.ceil + 14];
  window(c, windows, lighting, wx0, wy0, wx1, wy1);
  c.hline(wx0 - 6, wx1 + 6, wy0 - 3, WOOD_INK);
  for (const cx0 of [wx0 - 5, wx1 + 3]) {
    for (let y = wy0 - 2; y < wy1 + 4; y++) {
      c.hline(cx0, cx0 + 2, y, CURTAIN);
      c.px(cx0, y, CURTAIN_INK);
      c.px(cx0 + 2, y, CURTAIN_INK);
      c.px(cx0 + 1, y, y % 2 ? CURTAIN_L : CURTAIN);
    }
    c.hline(cx0, cx0 + 2, wy1 - 2, GOLD);
  }
  if (lighting === "night")
    for (const [dy, a, b] of [
      [1, 3, 4],
      [2, 2, 5],
      [3, 2, 5],
      [4, 3, 4],
    ] as const)
      for (let x = wx1 - 6 + a; x <= wx1 - 6 + b; x++)
        c.light(x, wy0 + dy, x === wx1 - 6 + a || dy === 4 ? MOON_D : MOON);
  // Bookcase in the corner.
  const [kx0, kx1] = [x0 + 108, x0 + 122];
  c.rect(kx0, F - 18, kx1, F, WOOD_INK);
  c.rect(kx0 + 1, F - 17, kx1 - 1, F - 1, WOOD_D);
  for (const shelf of [F - 12, F - 6]) c.hline(kx0 + 1, kx1 - 1, shelf, WOOD_INK);
  for (const [row, colours] of [
    [F - 13, [RED, TEAL, GOLD, VIOLET, TEAL]],
    [F - 7, [GOLD, PURPLE, RED, TEAL]],
    [F - 1, [VIOLET, GOLD, TEAL, RED, PURPLE]],
  ] as const)
    for (const [k, colour] of colours.entries())
      c.vline(kx0 + 2 + k * 2, row - 3 - (k % 2), row, colour);
  c.hline(kx0 + 1, kx1 - 1, F - 18, WOOD_L);
  // The pencil cup on top.
  c.rect(kx0 + 2, F - 21, kx0 + 3, F - 19, TEAL);
  c.px(kx0 + 2, F - 22, RED);
  c.px(kx0 + 3, F - 22, GOLD);
};

/** A white radiator under a window, legs on `foot`. */
function radiator(c: PixelCanvas, x0: number, x1: number, foot: number) {
  c.rect(x0, foot - 8, x1, foot - 1, STEEL_D);
  c.rect(x0 + 1, foot - 7, x1 - 1, foot - 2, PORCELAIN);
  for (let x = x0 + 2; x < x1; x += 2) c.vline(x, foot - 7, foot - 2, PORCELAIN_D);
  for (const x of [x0 + 1, x1 - 1]) c.px(x, foot, STEEL_D);
}

/** A potted plant, pot rows `foot - 4` to `foot`. */
function plant(c: PixelCanvas, x: number, foot: number) {
  c.rect(x, foot - 4, x + 4, foot, POT);
  c.hline(x, x + 4, foot - 4, WOOD_INK);
  for (const [dx, dy] of [
    [-1, -7],
    [1, -9],
    [2, -6],
    [3, -8],
    [5, -7],
    [2, -10],
    [4, -5],
    [0, -5],
  ] as const)
    c.px(x + dx, foot + dy, (dx + dy) % 2 ? GREEN : LEAF_D);
}

const landing: Draw = (c, windows, { lighting }) => {
  const st = UP;
  roomBox(c, IX0, ROOMS.landing.right, st, HALL_WALL, HALL_FLOOR);
  window(c, windows, lighting, 46, st.ceil + 6, 58, st.ceil + 14);
  plant(c, 50, st.foot);
  window(c, windows, lighting, 84, st.ceil + 6, 98, st.ceil + 14);
  radiator(c, 85, 97, st.foot);
  c.box(158, st.ceil + 6, 166, st.ceil + 12, TEAL, WOOD_INK);
  c.rect(160, st.ceil + 8, 164, st.ceil + 10, mix(TEAL, WHITE, 0.4));
};

const bathroom: Draw = (c, windows, { lighting }) => {
  const st = UP;
  const { left: x0, right: x1 } = ROOMS.bathroom;
  roomBox(c, x0, x1, st, BATH_WALL, BATH_FLOOR, mix(BATH_FLOOR, INK, 0.18));
  for (let y = st.ceil + 3; y < st.base - 2; y += 4) c.hline(x0, x1, y, BATH_GROUT);
  for (let x = x0 + 3; x < x1; x += 4)
    for (let y = st.ceil + 3; y < st.base - 2; y++)
      if (Math.floor((y - st.ceil - 3) / 4) % 2 === Math.floor(x / 4) % 2) c.px(x, y, BATH_GROUT);
  const F = st.foot;
  // Tub, shower rail and curtain.
  c.rect(x0 + 3, F - 8, x0 + 33, F - 1, INK);
  c.rect(x0 + 4, F - 7, x0 + 32, F - 2, PORCELAIN);
  c.hline(x0 + 4, x0 + 32, F - 3, PORCELAIN_D);
  c.hline(x0 + 5, x0 + 31, F - 7, mix(PORCELAIN, BATH_FLOOR, 0.5));
  for (const fx of [x0 + 5, x0 + 30]) c.rect(fx, F, fx + 1, F, INK);
  c.vline(x0 + 30, F - 12, F - 9, STEEL_D);
  c.hline(x0 + 28, x0 + 30, F - 12, STEEL_D);
  c.hline(x0 + 3, x0 + 33, st.ceil + 3, STEEL_D);
  c.rect(x0 + 31, st.ceil + 4, x0 + 33, F - 9, SHOWER);
  c.vline(x0 + 32, st.ceil + 4, F - 9, SHOWER_D);
  // Toilet.
  const tx = x0 + 40;
  c.rect(tx, F - 12, tx + 5, F - 7, INK);
  c.rect(tx + 1, F - 11, tx + 4, F - 8, PORCELAIN);
  c.rect(tx - 1, F - 6, tx + 7, F - 4, INK);
  c.hline(tx, tx + 6, F - 5, PORCELAIN);
  c.rect(tx + 1, F - 3, tx + 4, F, INK);
  c.rect(tx + 2, F - 3, tx + 3, F - 1, PORCELAIN);
  // Sink, mirror and towel.
  const sx = x0 + 54;
  c.rect(sx, F - 10, sx + 9, F - 8, INK);
  c.hline(sx + 1, sx + 8, F - 9, PORCELAIN);
  c.rect(sx + 3, F - 7, sx + 6, F, INK);
  c.rect(sx + 4, F - 7, sx + 5, F - 1, PORCELAIN);
  c.vline(sx + 4, F - 12, F - 11, STEEL_D);
  c.box(sx + 1, st.ceil + 6, sx + 8, st.ceil + 13, MIRROR, STEEL_D);
  c.px(sx + 3, st.ceil + 8, WHITE);
  c.px(sx + 4, st.ceil + 7, WHITE);
  c.hline(x0 + 64, x0 + 70, st.ceil + 11, STEEL_D);
  c.rect(x0 + 65, st.ceil + 12, x0 + 69, st.ceil + 18, CURTAIN);
  c.hline(x0 + 65, x0 + 69, st.ceil + 17, CURTAIN_D);
  // Small window over a wicker hamper.
  window(c, windows, lighting, x0 + 78, st.ceil + 5, x0 + 88, st.ceil + 12);
  c.rect(x0 + 78, F - 8, x0 + 88, F, WOOD_D);
  c.rect(x0 + 79, F - 7, x0 + 87, F - 1, WOOD_L);
  for (let y = F - 6; y < F; y += 2) c.hline(x0 + 79, x0 + 87, y, WOOD);
  c.hline(x0 + 77, x0 + 89, F - 8, WOOD_D);
};

const TOWELS = [CURTAIN, BLANKET, WHITE, COAT_Y, TEAL, CURTAIN_L] as const;

/** Linen closet: shelves of folded towels and a laundry basket. */
const linen: Draw = (c) => {
  const st = UP;
  const { left: x0, right: x1 } = ROOMS.linen;
  roomBox(c, x0, x1, st, HALL_WALL, HALL_FLOOR);
  const F = st.foot;
  for (const [k, shelf] of [st.ceil + 8, st.ceil + 15, F - 7].entries()) {
    c.rect(x0 + 3, shelf, x0 + 30, shelf + 1, WOOD_INK);
    c.hline(x0 + 4, x0 + 29, shelf, WOOD_L);
    for (let i = 0; i < 4; i++) {
      const colour = TOWELS[(k * 4 + i) % TOWELS.length]!;
      const x = x0 + 5 + i * 6;
      const h = 3 + ((k + i) % 2);
      c.box(x, shelf - h - 1, x + 4, shelf - 1, colour, mix(colour, INK, 0.4));
      c.hline(x + 1, x + 3, shelf - 1 - Math.floor(h / 2), mix(colour, INK, 0.2));
    }
  }
  c.rect(x0 + 35, F - 6, x0 + 47, F, WOOD_D);
  c.rect(x0 + 36, F - 5, x0 + 46, F - 1, WOOD_L);
  c.rect(x0 + 37, F - 8, x0 + 42, F - 6, BLANKET);
  c.hline(x0 + 37, x0 + 42, F - 8, BLANKET_L);
};

const COAT = [
  "..X..",
  ".XCX.",
  "XCCCX",
  ...Array.from({ length: 6 }, () => "XCSCX"),
  "XCCCX",
  ".XXX.",
];

const hall: Draw = (c) => {
  const st = GR;
  roomBox(c, IX0, ROOMS.frontHall.right, st, HALL_WALL, HALL_FLOOR);
  const F = st.foot;
  // Umbrella stand by the door.
  c.rect(42, F - 7, 47, F, STEEL_D);
  c.rect(43, F - 6, 46, F - 1, STEEL);
  c.vline(44, F - 11, F - 8, RED);
  c.px(45, F - 12, RED);
  c.vline(46, F - 10, F - 8, BLUE);
  // Front door with its transom.
  const { left: dx0, right: dx1 } = FRONT_DOOR;
  c.rect(dx0 - 2, st.ceil + 1, dx1 + 2, st.base - 1, TRIM_INK);
  c.rect(dx0 - 1, st.ceil + 2, dx1 + 1, st.base - 1, TRIM);
  c.rect(dx0, st.ceil + 3, dx1, st.base - 1, DOOR);
  c.rect(dx0, st.ceil + 3, dx1, st.ceil + 5, mix(DUSK_ORANGE, DOOR, 0.3));
  c.hline(dx0, dx1, st.ceil + 6, TRIM);
  for (const [a, b, d, e] of [
    [dx0 + 2, st.ceil + 8, dx1 - 2, st.ceil + 14],
    [dx0 + 2, st.ceil + 16, dx1 - 2, st.base - 3],
  ] as const) {
    c.rect(a, b, d, e, DOOR_D);
    c.rect(a + 1, b + 1, d - 1, e - 1, DOOR);
    c.hline(a + 1, d - 1, b + 1, DOOR_L);
  }
  c.rect(dx1 - 3, st.ceil + 15, dx1 - 2, st.ceil + 15, LIT_L);
  c.vline(dx0, st.ceil + 3, st.base - 1, DOOR_D);
  // Mat and the dog's bowl.
  c.hline(dx0 - 1, dx1 + 1, F, MAT);
  c.hline(dx0, dx1, F + 1, MAT_L);
  c.rect(dx0 - 8, F + 1, dx0 - 4, F + 2, INK);
  c.hline(dx0 - 7, dx0 - 5, F + 1, RED);
  // Coat hooks, coats and Penny's lead.
  const hx = dx1 + 5;
  c.hline(hx, hx + 14, st.ceil + 5, WOOD_INK);
  for (const k of [hx + 2, hx + 7, hx + 12]) c.px(k, st.ceil + 6, WOOD_INK);
  for (const [cx0, colour] of [
    [hx, COAT_Y],
    [hx + 5, COAT_B],
  ] as const)
    pattern(c, cx0, st.ceil + 6, COAT, { X: INK, C: colour, S: mix(colour, INK, 0.3) });
  const lx = hx + 12;
  for (let y = st.ceil + 6; y < st.ceil + 15; y++) {
    c.px(lx - 1, y, LEAD);
    c.px(lx + 1, y, LEAD);
  }
  c.px(lx, st.ceil + 6, LEAD);
  c.px(lx, st.ceil + 15, LEAD);
  c.vline(lx, st.ceil + 16, st.ceil + 17, STEEL_D);
  // Shoe rack under the coats.
  c.hline(hx, hx + 14, st.base - 6, WOOD_INK);
  c.hline(hx, hx + 14, st.base - 3, WOOD_INK);
  c.vline(hx, st.base - 6, F, WOOD_INK);
  c.vline(hx + 14, st.base - 6, F, WOOD_INK);
  for (const [sx, colour] of [
    [hx + 2, RED],
    [hx + 6, BLUE],
    [hx + 10, SHOE],
  ] as const)
    c.rect(sx, st.base - 8, sx + 2, st.base - 7, colour);
  for (const [sx, colour] of [
    [hx + 3, COAT_Y],
    [hx + 8, MAT],
  ] as const)
    c.rect(sx, st.base - 5, sx + 3, st.base - 4, colour);
  // Past the stairs: a console table with a lamp and a mirror, and a radiator.
  const tx0 = 170;
  c.box(tx0 + 3, st.ceil + 3, tx0 + 17, st.ceil + 11, MIRROR, WOOD_INK);
  c.px(tx0 + 6, st.ceil + 5, WHITE);
  c.px(tx0 + 7, st.ceil + 6, WHITE);
  c.rect(tx0, F - 10, tx0 + 20, F - 9, WOOD_INK);
  c.hline(tx0 + 1, tx0 + 19, F - 10, WOOD_L);
  for (const x of [tx0 + 1, tx0 + 18]) c.rect(x, F - 8, x + 1, F, WOOD_INK);
  c.hline(tx0 + 2, tx0 + 18, F - 5, WOOD_INK);
  c.vline(tx0 + 5, F - 13, F - 11, METAL);
  c.hline(tx0 + 3, tx0 + 7, F - 14, LAMP);
  c.hline(tx0 + 2, tx0 + 8, F - 15, LAMP);
  c.hline(tx0 + 3, tx0 + 7, F - 16, WOOD_INK);
  c.rect(tx0 + 12, F - 12, tx0 + 17, F - 11, BLUE);
  c.hline(tx0 + 13, tx0 + 16, F - 12, mix(BLUE, WHITE, 0.4));
  radiator(c, 200, 218, F);
};

/** 17 steps of 2 rows rising left to right from the hall to the landing. */
const stairs: Draw = (c) => {
  const x0 = STAIR_X;
  const n = 17;
  const tread = (i: number) => GR.foot - 2 * (i + 1);
  // Open the slab and the upstairs floor above the upper flight.
  for (let x = x0 + 11; x < x0 + 2 * n; x++)
    for (let y = UP.floor0; y < SLAB1 + 4; y++)
      c.px(x, y, y > UP.floor1 ? mix(HALL_WALL, INK, 0.12) : HALL_WALL);
  for (let i = 0; i < n; i++) {
    const xa = x0 + 2 * i;
    const t = tread(i);
    for (const x of [xa, xa + 1]) {
      c.vline(x, t, t + 6, WOOD);
      c.px(x, t, WOOD_L);
      c.px(x, t + 6, WOOD_INK);
    }
    c.vline(xa, t, t + 1, WOOD_INK);
    c.px(xa, t + 5, WOOD_D);
    c.px(xa + 1, t + 5, WOOD_D);
  }
  // Under-stair cupboard.
  c.rect(x0 + 14, GR.base - 12, x0 + 26, GR.base, TRIM_INK);
  c.rect(x0 + 15, GR.base - 11, x0 + 25, GR.base, CUPBOARD);
  c.px(x0 + 23, GR.base - 6, WOOD_INK);
  // Handrail, spindles and newel posts.
  for (let i = 0; i < n; i++) {
    const xa = x0 + 2 * i;
    const r = tread(i) - 11;
    c.hline(xa, xa + 1, r, RAIL);
    c.hline(xa, xa + 1, r - 1, RAIL_EDGE);
    if (i % 2 === 0) c.vline(xa + 1, r + 1, tread(i) - 1, SPINDLE);
  }
  const post = (x: number, top: number, bottom: number) => {
    c.rect(x, top, x + 1, bottom, RAIL);
    c.vline(x + 1, top, bottom, RAIL_EDGE);
  };
  post(x0 - 2, tread(0) - 13, GR.foot);
  post(x0 + 2 * n, tread(n - 1) - 13, UP.foot);
  // Guard rail along the stair head on the upstairs floor.
  const guard = UP.foot - 12;
  c.hline(x0 + 10, x0 + 2 * n, guard, RAIL);
  c.hline(x0 + 10, x0 + 2 * n, guard - 1, RAIL_EDGE);
  for (let x = x0 + 11; x < x0 + 2 * n; x += 3) c.vline(x, guard + 1, UP.foot, SPINDLE);
  post(x0 + 9, guard - 2, UP.foot);
};

const kitchen: Draw = (c, windows, { lighting, supper }) => {
  const st = GR;
  const { left: x0, right: x1 } = ROOMS.kitchen;
  roomBox(c, x0, x1, st, KITCHEN_WALL, TILE, TILE_D);
  const F = st.foot;
  // Fridge with Ada's drawing.
  const [fx0, fx1] = [x0 + 3, x0 + 15];
  c.rect(fx0, st.ceil + 3, fx1, F, INK);
  c.rect(fx0 + 1, st.ceil + 4, fx1 - 1, F - 1, FRIDGE);
  c.hline(fx0 + 1, fx1 - 1, st.ceil + 11, STEEL);
  c.vline(fx0 + 2, st.ceil + 6, st.ceil + 9, STEEL_D);
  c.vline(fx0 + 2, st.ceil + 13, st.ceil + 17, STEEL_D);
  c.rect(fx0 + 5, st.ceil + 13, fx0 + 10, st.ceil + 18, WHITE);
  c.px(fx0 + 7, st.ceil + 13, RED);
  for (const [dx, dy, colour] of [
    [6, 15, BLUE],
    [7, 15, BLUE],
    [8, 16, BLUE],
    [7, 17, SHOWER],
    [9, 15, LEAF_D],
    [6, 17, LEAF_D],
  ] as const)
    c.px(fx0 + dx, st.ceil + dy, colour);
  // Base cabinets and counter.
  const [cx0, cx1, counter] = [x0 + 17, x0 + 96, F - 13];
  c.rect(cx0, counter, cx1, F, INK);
  c.rect(cx0 + 1, counter + 3, cx1 - 1, F - 1, CABINET);
  for (let d = cx0 + 1; d < cx1 - 6; d += 8) {
    c.rect(d + 1, counter + 4, d + 6, F - 2, CABINET_D);
    c.rect(d + 2, counter + 5, d + 5, F - 3, CABINET);
    c.hline(d + 2, d + 5, counter + 5, CABINET_L);
    c.px(d + 4, counter + 7, INK);
  }
  c.rect(cx0 - 1, counter, cx1 + 1, counter + 2, INK);
  c.hline(cx0, cx1, counter + 1, COUNTER);
  for (const [a, b] of [
    [cx0, cx0 + 22],
    [cx1 - 10, cx1],
  ] as const) {
    c.rect(a, st.ceil + 2, b, st.ceil + 8, INK);
    c.rect(a + 1, st.ceil + 3, b - 1, st.ceil + 7, CABINET);
    c.hline(a + 1, b - 1, st.ceil + 3, CABINET_L);
    for (let k = a + 5; k < b; k += 6) c.vline(k, st.ceil + 3, st.ceil + 7, CABINET_D);
  }
  // Hob with a pot.
  const hx = cx0 + 3;
  c.rect(hx, counter - 1, hx + 12, counter, INK);
  c.hline(hx + 1, hx + 11, counter - 1, HOB);
  c.rect(hx + 2, counter - 6, hx + 10, counter - 2, INK);
  c.rect(hx + 3, counter - 5, hx + 9, counter - 2, RED);
  c.hline(hx + 3, hx + 9, counter - 5, POT_RED);
  c.hline(hx + 4, hx + 8, counter - 7, INK);
  c.px(hx + 6, counter - 8, INK);
  c.px(hx + 1, counter - 4, INK);
  c.px(hx + 11, counter - 4, INK);
  // Sink under the window.
  const [wx0, wx1] = [cx0 + 38, cx0 + 56];
  window(c, windows, lighting, wx0, st.ceil + 3, wx1, st.ceil + 11);
  const sx0 = wx0 + 2;
  c.rect(sx0, counter, sx0 + 13, counter + 1, STEEL_D);
  c.hline(sx0 + 1, sx0 + 12, counter, STEEL);
  c.vline(sx0 + 7, counter - 3, counter - 1, STEEL_D);
  c.hline(sx0 + 5, sx0 + 7, counter - 3, STEEL_D);
  // Jar shelf.
  const jx = cx1 + 6;
  c.rect(jx, st.ceil + 10, jx + 14, st.ceil + 11, WOOD_INK);
  c.hline(jx + 1, jx + 13, st.ceil + 10, WOOD_L);
  for (const [k, colour] of [FOOD, RED, SHOWER].entries()) {
    const x = jx + 1 + k * 5;
    c.rect(x, st.ceil + 6, x + 3, st.ceil + 9, INK);
    c.rect(x + 1, st.ceil + 7, x + 2, st.ceil + 9, colour);
    c.hline(x, x + 3, st.ceil + 5, STEEL_D);
  }
  // Round table with its cloth, two empty chairs and the clock above.
  const tx = x0 + 141;
  const tableTop = F - 11;
  c.rect(tx - 14, tableTop, tx + 14, tableTop + 1, INK);
  c.hline(tx - 13, tx + 13, tableTop, WOOD_L);
  for (let y = tableTop + 1; y < tableTop + 7; y++) {
    const inset = y < tableTop + 6 ? 0 : 1;
    c.hline(tx - 14 + inset, tx + 14 - inset, y, CLOTH);
    c.px(tx - 14 + inset, y, INK);
    c.px(tx + 14 - inset, y, INK);
  }
  for (let x = tx - 13; x < tx + 14; x++)
    c.px(x, tableTop + 6 + (x % 4 === 0 ? 1 : 0), x % 4 === 0 ? INK : CLOTH_D);
  c.rect(tx - 1, tableTop + 7, tx + 1, F - 1, WOOD_INK);
  c.hline(tx - 4, tx + 4, F, WOOD_INK);
  if (supper) {
    for (const p of [tx - 10, tx + 6]) {
      c.hline(p, p + 4, tableTop - 1, INK);
      c.hline(p + 1, p + 3, tableTop - 1, WHITE);
      c.px(p + 2, tableTop - 2, FOOD);
      c.px(p + 1, tableTop - 2, GREEN);
    }
    c.hline(tx - 3, tx + 3, tableTop - 1, INK);
    c.hline(tx - 3, tx + 3, tableTop - 2, INK);
    c.hline(tx - 2, tx + 2, tableTop - 2, BLUE);
    c.hline(tx - 2, tx + 2, tableTop - 3, FOOD);
    c.px(tx - 3, tableTop - 3, INK);
    c.px(tx + 3, tableTop - 3, INK);
    c.hline(tx - 1, tx + 1, tableTop - 4, BREAD);
    for (const gx of [tx - 6, tx + 4]) c.vline(gx, tableTop - 3, tableTop - 1, MIRROR);
  }
  for (const [chx, face] of [
    [tx - 22, 1],
    [tx + 21, -1],
  ] as const) {
    const back = face === 1 ? chx : chx + 1;
    c.rect(back, F - 13, face === 1 ? back + 1 : back, F, WOOD_INK);
    c.vline(chx + (face === 1 ? 1 : 0), F - 12, F - 7, WOOD);
    const [a, b] = face === 1 ? [chx, chx + 6] : [chx - 5, chx + 1];
    c.rect(a, F - 7, b, F - 6, WOOD_INK);
    c.hline(a + (face === 1 ? 1 : 0), b - (face === 1 ? 0 : 1), F - 7, WOOD);
    c.vline(face === 1 ? b : a, F - 5, F, WOOD_INK);
  }
  c.rect(tx - 3, st.ceil + 3, tx + 3, st.ceil + 9, INK);
  c.rect(tx - 2, st.ceil + 4, tx + 2, st.ceil + 8, WHITE);
  for (const [x, y] of [
    [tx - 3, st.ceil + 3],
    [tx + 3, st.ceil + 3],
    [tx - 3, st.ceil + 9],
    [tx + 3, st.ceil + 9],
  ] as const)
    c.px(x, y, KITCHEN_WALL);
  c.vline(tx, st.ceil + 5, st.ceil + 6, INK);
  c.px(tx + 1, st.ceil + 6, INK);
  // A window past the table with a plant on its sill; the wall beyond it stays plain, where Skip
  // sits at the story view's top right.
  window(c, windows, lighting, x0 + 165, st.ceil + 4, x0 + 181, st.ceil + 12);
  plant(c, x0 + 171, st.ceil + 14);
  // Two cat bowls.
  for (const [bx, colour] of [
    [x1 - 16, BLUE],
    [x1 - 10, RED],
  ] as const) {
    c.rect(bx, F + 1, bx + 4, F + 2, INK);
    c.hline(bx + 1, bx + 3, F + 1, colour);
  }
};

const WALK = { left: FRONT_DOOR.left - 4, right: FRONT_DOOR.right + 4 } as const;
/** The front fence: the lawn is 30 rows deep plus half the rows the house was raised. */
const FENCE = GARDEN + 30 + Math.ceil(LIFT / 2);
const SIDEWALK = FENCE + 9;
const CURB = SIDEWALK + 15;

/** Archie's lawn: soft slanted mowing stripes with darker grass ticks. */
function lawn(c: PixelCanvas, y0: number, y1: number) {
  const light = mix(GRASS, GRASS_L, 0.3);
  for (let y = y0; y <= y1; y++)
    for (let x = 0; x < c.width; x++) {
      c.px(x, y, Math.floor((x + Math.floor((y - y0) / 2) + 400) / 12) % 2 ? light : GRASS);
      if ((x * 7 + y * 13) % 31 === 0) c.px(x, y, OLIVE);
      else if ((x * 11 + y * 5) % 37 === 0) c.px(x, y, GRASS_D);
    }
}

/** Front garden with a bed of shrubs, the stoop and walk, a low iron fence, then the sidewalk. */
const garden: Draw = (c) => {
  lawn(c, GARDEN, FENCE + 8);
  // Bed of shrubs and flowers along the foundation, either side of the stoop.
  c.rect(HX0 - 2, GARDEN, HX1 + 2, GARDEN + 4, SOIL);
  c.hline(HX0 - 2, HX1 + 2, GARDEN + 5, INK);
  const random = seeded(105);
  for (let x = HX0; x < HX1 - 8; x += random.int(11, 16)) {
    const w = random.int(7, 11);
    const h = random.int(3, 6);
    if (x + w >= WALK.left - 5 && x <= WALK.right + 5) continue;
    c.poly(
      [
        [x, GARDEN + 4],
        [x + 1, GARDEN + 1 - h / 2],
        [x + w / 2, GARDEN - h],
        [x + w - 1, GARDEN + 1 - h / 2],
        [x + w, GARDEN + 4],
      ],
      GRASS,
      GRASS_D,
    );
    c.px(x + Math.floor(w / 2) - 1, GARDEN - h + 2, GRASS_L);
    c.px(x + Math.floor(w / 2), GARDEN - h + 3, GRASS_L);
    for (const [dx, dy, colour] of [
      [2, 1, DUSK_PINK],
      [w - 3, 0, random.next() < 0.5 ? DUSK_PINK : WHITE],
      [Math.floor(w / 2), 2 - Math.floor(h / 2), random.next() < 0.5 ? DUSK_YELLOW : DUSK_PINK],
    ] as const)
      c.px(x + dx, GARDEN + dy, colour);
  }
  // Stoop of three steps, then the stone walk to the gate.
  for (const [k, inset] of [0, 2, 4].entries()) {
    const y = GARDEN + k * 2;
    c.rect(WALK.left - inset, y, WALK.right + inset, y + 1, STONE);
    c.hline(WALK.left - inset, WALK.right + inset, y + 1, STONE_D);
    c.vline(WALK.left - inset, y, y + 1, STONE_D);
    c.vline(WALK.right + inset, y, y + 1, STONE_D);
  }
  for (let y = GARDEN + 6; y <= FENCE + 8; y++) {
    c.hline(WALK.left, WALK.right, y, STONE);
    c.px(WALK.left, y, STONE_D);
    c.px(WALK.right, y, STONE_D);
    if ((y - GARDEN) % 6 === 0) c.hline(WALK.left, WALK.right, y, STONE_D);
  }
  // Low iron fence with finials and an open gateway at the walk.
  for (let x = 0; x < c.width; x++) {
    if (x >= WALK.left - 1 && x <= WALK.right + 1) continue;
    c.px(x, FENCE + 1, IRON);
    c.px(x, FENCE + 6, IRON);
    if (x % 3 === 0) {
      c.vline(x, FENCE, FENCE + 8, IRON);
      c.px(x, FENCE - 1, IRON_L);
    }
  }
  for (const x of [WALK.left - 3, WALK.right + 2]) {
    c.rect(x, FENCE - 3, x + 1, FENCE + 8, IRON);
    c.px(x, FENCE - 4, IRON_L);
  }
  // Sidewalk slabs, then the curb and a grass boulevard.
  c.rect(0, SIDEWALK, c.width - 1, CURB - 1, STONE);
  c.hline(0, c.width - 1, SIDEWALK, STONE_D);
  c.hline(0, c.width - 1, SIDEWALK + 1, mix(STONE, STONE_L, 0.4));
  for (let x = 7; x < c.width; x += 24) c.vline(x, SIDEWALK + 1, CURB - 1, STONE_D);
  for (const [x, y] of [
    [40, SIDEWALK + 6],
    [41, SIDEWALK + 7],
    [150, SIDEWALK + 10],
    [226, SIDEWALK + 4],
    [227, SIDEWALK + 4],
    [290, SIDEWALK + 9],
  ] as const)
    c.px(x, y, STONE_D);
  c.hline(0, c.width - 1, CURB, STONE_D);
  c.hline(0, c.width - 1, CURB + 1, mix(STONE, STONE_L, 0.4));
  lawn(c, CURB + 2, c.height - 1);
};

/**
 * Recolours the whole drawing except its light sources: night is a dark blue grade (part
 * desaturated, then scaled toward blue), morning a warm wash.
 */
const MORNING_WARMTH: Rgb = [255, 196, 128];
/** The morning lighting's warm wash over the house. */
const morningGrade = (rgb: Rgb): Rgb => mix(rgb, MORNING_WARMTH, 0.22);
/**
 * The same wash on a figure in the morning room, scaled by its luma up to 160 so its blacks
 * stay black: Gadget's coat and the ink edges barely warm, Kiwi's grey stripes take it whole.
 */
export const morningFigureGrade = (rgb: Rgb): Rgb =>
  mix(rgb, MORNING_WARMTH, 0.22 * Math.min(1, luma(rgb) / 160));

function light(c: PixelCanvas, lighting: Lighting) {
  if (lighting === "night")
    c.grade((rgb) => {
      const grey = luma(rgb);
      const [r, g, b] = mix(rgb, [grey, grey, grey], 0.4);
      return [Math.round(r * 0.2 + 8), Math.round(g * 0.24 + 11), Math.round(b * 0.36 + 32)];
    });
  else if (lighting === "morning") c.grade(morningGrade);
}

/**
 * Low morning sun through every window below the roof: a dithered shaft falling to the left
 * from below the sill to the front of the floor, and a brighter patch where it lands, kept
 * inside the window's room.
 */
function sunbeams(c: PixelCanvas, windows: readonly Box[]) {
  for (const pane of windows) {
    const room = Object.values(ROOMS).find(
      ({ left, right, top, bottom }) =>
        pane.left >= left && pane.right <= right && pane.top >= top && pane.bottom <= bottom,
    );
    if (!room) continue;
    const floor0 = room.bottom - 4;
    for (let y = pane.bottom + 3; y <= room.bottom; y++) {
      const shift = Math.round((y - pane.bottom) * 0.6);
      for (let x = Math.max(room.left, pane.left - shift); x <= pane.right - shift; x++) {
        const amount = y >= floor0 ? 0.55 : bayer(x, y) < 8 ? 0.3 : 0.12;
        c.px(x, y, mix(c.get(x, y), SUNBEAM, amount));
      }
    }
  }
}

/** The rock's glow for the drawing's state: none unpolished, else its halo. */
function rockGlow(c: PixelCanvas, { glow, lighting, peak, rock: state }: HouseOptions) {
  if (state === "unpolished") return;
  const [radius, amount] =
    HALO[glow ?? (lighting === "night" ? (peak ? "peak" : "night") : "faint")];
  glowWash(c, ROCK_BOX, radius, amount);
}

/** The polished rock's shine: brighter through the boarding frames and at night. */
const shine = ({ glow, lighting, peak }: HouseOptions) =>
  glow ? glow / 3 : lighting === "night" ? (peak ? 0.6 : 0.3) : 0;

export function house(options: HouseOptions): House {
  const c = sceneCanvas(INK, WIDTH);
  const windows: Box[] = [];
  background(c, options.lighting);
  // The attic void behind the section.
  c.rect(HX0, ATTIC, HX1, SLAB0 + 2, INK);
  for (const draw of [landing, adaRoom, bathroom, linen, hall, kitchen]) draw(c, windows, options);
  slab(c, ATTIC);
  slab(c, SLAB1);
  c.rect(IX0, SLAB0, IX1, SLAB0 + 2, INK);
  c.hline(IX0, IX1, SLAB0 + 1, JOIST);
  stairs(c, windows, options);
  cutWall(c, ROOMS.adaRoom.left - 4, UP, UP.floor1 - 22);
  cutWall(c, ROOMS.bathroom.left - 4, UP);
  cutWall(c, ROOMS.linen.left - 4, UP, UP.floor1 - 22);
  cutWall(c, ROOMS.kitchen.left - 4, GR, GR.floor1 - 22);
  outerWalls(c);
  roof(c, windows, options);
  garden(c, windows, options);
  light(c, options.lighting);
  if (options.lighting === "morning") sunbeams(c, windows);
  rockGlow(c, options);
  return { canvas: c, windows, rock: ROCK_BOX };
}

/** The brightest window pixel's luma, which stays below the rock glow's. */
export const brightestWindow = ({ canvas, windows }: House) =>
  Math.max(
    ...windows.flatMap(({ bottom, left, right, top }) =>
      Array.from({ length: (bottom - top + 1) * (right - left + 1) }, (_, i) =>
        luma(canvas.get(left + (i % (right - left + 1)), top + Math.floor(i / (right - left + 1)))),
      ),
    ),
  );

const DAY: HouseOptions = { lighting: "day", rock: "polished", supper: false };
const NIGHT: HouseOptions = { ...DAY, lighting: "night" };
const MORNING: HouseOptions = { ...DAY, lighting: "morning" };
const SUPPER: HouseOptions = { ...DAY, supper: true };

/** The house bases: Ada's room by day, night and morning, and the supper house. */
export const HOUSE_SCENES = {
  "story-ada-room": { base: "base-house", options: DAY, room: ROOMS.adaRoom },
  "story-ada-room-night": { base: "base-house-night", options: NIGHT, room: ROOMS.adaRoom },
  "story-ada-room-morning": { base: "base-house-morning", options: MORNING, room: ROOMS.adaRoom },
  "story-kitchen": { base: "base-house-supper", options: SUPPER, room: ROOMS.kitchen },
  "story-front-door": { base: "base-house-supper", options: SUPPER, room: ROOMS.frontHall },
} as const;

/** The logical row under figures resting on Ada's blanket: two below its top edge's row. */
const BLANKET_TOP = (UP.foot - 8) * LOGICAL + 2;

/** Logical top-left of the figures placed in Ada's room: in the doorway, in bed and on it. */
export const ROOM_FIGURES = {
  /** Ada with her list (26 by 54), feet on the floor in the doorway in the cut wall. */
  list: { x: (ROOMS.adaRoom.left - 2) * LOGICAL - 13, y: (UP.foot + 1) * LOGICAL - 54 },
  /** Ada in bed (48 by 42), her blanket's hem on the bed rail, her head by the pillow. */
  night: { x: (ROOMS.adaRoom.left + 5) * LOGICAL, y: (UP.foot - 4) * LOGICAL - 42 },
  /** Gadget lying (27 by 17) on the blanket by the pillow, facing the doorway. */
  gadget: { x: (ROOMS.adaRoom.left + 9) * LOGICAL, y: BLANKET_TOP - 17 },
  /** Kiwi lying (27 by 17) beside her, mirrored to face the desk. */
  kiwi: { x: (ROOMS.adaRoom.left + 20) * LOGICAL, y: BLANKET_TOP - 17 },
  /** Gadget and Kiwi curled asleep (23 by 14) side by side at the foot of the bed. */
  gadgetCurled: { x: (ROOMS.adaRoom.left + 15) * LOGICAL, y: BLANKET_TOP - 14 },
  kiwiCurled: { x: (ROOMS.adaRoom.left + 23) * LOGICAL, y: BLANKET_TOP - 14 },
} as const;

/** Logical top-left of the Garden Party Penny (47 by 50) sitting on the hall floor by the door. */
export const HALL_FIGURES = {
  penny: { x: (FRONT_DOOR.left + 6) * LOGICAL, y: (GR.foot + 1) * LOGICAL - 50 },
} as const;

/**
 * A room's subject box: its back wall below the ceiling row down to the floor's third row, where
 * figures stand, 28 native rows (84 logical) so it fits the 89-row strip above the tallest phone
 * panel with room to spare.
 */
const roomSubject = (room: Box) =>
  subjectOf({ ...room, top: room.top + 1, bottom: room.bottom - 1 });

/**
 * The kitchen's box: its back wall below the ceiling row down to the shrubs below the foundation,
 * 47 native rows (141 logical). The camera puts its run's view tops on the upstairs floor below
 * the furniture's feet and in the floor slab, so the upstairs furniture stays wholly above the
 * view and the neighbour's roof right of the house wholly inside it.
 */
const KITCHEN_SUBJECT = subjectOf({
  ...ROOMS.kitchen,
  top: ROOMS.kitchen.top + 1,
  bottom: GR.floor1 + 18,
});

/**
 * The box every Ada's-room scene frames, so its variants and cross-fades share one camera: the
 * room's rows, from the doorway where Ada stands with her list to just past the bookcase, 398
 * logical px wide so the Galaxy Map's 400-wide thumbnail holds it with a pixel to spare each side.
 */
export const ADA_ROOM_SUBJECT = {
  ...roomSubject(ROOMS.adaRoom),
  left: ROOM_FIGURES.list.x - 2,
  right: ROOM_FIGURES.list.x - 2 + 398,
};

/**
 * The Galaxy Map's Earth thumbnail on `story-ada-room`, logical px: a 2:1 crop of 400 by 200
 * centred on Ada's room, so it shows her room under the roof with the floor slab below.
 */
export const ADA_ROOM_THUMBNAIL = {
  x: (ADA_ROOM_SUBJECT.left + ADA_ROOM_SUBJECT.right) / 2 - 200,
  y: (ADA_ROOM_SUBJECT.top + ADA_ROOM_SUBJECT.bottom) / 2 - 100,
  width: 400,
  height: 200,
} as const;

const boarding = (id: string, options: HouseOptions) => ({
  [id]: options,
  ...Object.fromEntries(
    ([1, 2, 3] as const).map((glow) => [`${id}-glow-${glow}`, { ...options, glow }]),
  ),
});

/**
 * Ada's-room variants drawn whole, which the composition producer patches over their house
 * base; aliases of the same drawing are listed with it.
 */
export const ROOM_VARIANTS: Readonly<Record<string, HouseOptions>> = {
  "story-ada-room-unpolished": { ...DAY, rock: "unpolished" },
  "story-ada-room-unpolished-cats": { ...DAY, rock: "unpolished" },
  ...boarding("story-ada-room", DAY),
  ...boarding("story-ada-room-invitations", { ...DAY, desk: "invitations" }),
  ...boarding("story-ada-room-recorder", { ...DAY, desk: "recorder" }),
  "story-ada-room-recorder-dad": { ...DAY, desk: "recorder" },
  ...boarding("story-ada-room-party", { ...DAY, desk: "party" }),
  "story-ada-room-party-ada": { ...DAY, desk: "party" },
  "story-ada-room-night-glowing": { ...NIGHT, peak: true },
};

export const HOUSE: readonly PixelScene[] = Object.entries(HOUSE_SCENES).map(
  ([id, { base, options, room }]) => ({
    id,
    base,
    width: WIDTH,
    draw: () => house(options).canvas,
    subject:
      room === ROOMS.adaRoom
        ? ADA_ROOM_SUBJECT
        : room === ROOMS.kitchen
          ? KITCHEN_SUBJECT
          : roomSubject(room),
  }),
);
