// story-grandma-garden and its spilled and replanted states: Grandma's cottage (warm wall, red
// roof), a white picket fence, two raised beds in bloom and a tree under Archie's High Park sky.
// The states add the potting table on the lawn with its green tray of eight terracotta pots.
import {
  cloud,
  GLASS,
  GLASS_D,
  GLASS_L,
  GRASS,
  GRASS_D,
  GRASS_L,
  horizon,
  INK,
  MAGENTA,
  pattern,
  PINK,
  SKY,
  STEEL,
  STONE,
  STONE_D,
  tree,
  tufts,
  WHITE,
  CLOUD,
  WOOD,
  WOOD_D,
  WOOD_L,
  YELLOW,
  DEEP,
} from "./pixel-outdoor.ts";
import {
  hex,
  mix,
  NATIVE,
  type PixelCanvas,
  type PixelScene,
  sceneCanvas,
  seeded,
  subjectOf,
} from "./pixel-scene.ts";

const WALL = hex("f0d7a8");
const WALL_D = hex("d9b98a");
const WALL_L = hex("f8e8c8");
const ROOF = hex("d06a55");
const ROOF_D = hex("a84e3f");
const ROOF_L = hex("e48b72");
const ROOF_INK = hex("5e2620");
const BRICK = hex("8e3b2b");
const DOOR = hex("2f7fa6");
const DOOR_D = hex("1d5576");
const BLOOM = hex("ef7f8f");
const VIOLET = hex("9f7cc9");
const LEAF = hex("3e8948");
const LEAF_L = hex("63c74d");
const TRAY = hex("4f6a5a");
const TRAY_L = hex("6c8a78");
const TRAY_D = hex("364a3e");
const POT = hex("d9825b");
const POT_L = hex("eba47d");
const POT_D = hex("a85a3c");
const SOIL = hex("633b28");
const SEEDLING = hex("70c943");
const SEEDLING_D = hex("3e8948");
const TROWEL = hex("9aa6b4");
const TROWEL_D = hex("6d7886");
const SACK = hex("c9a978");
const SACK_D = hex("a88a5c");
const SACK_L = hex("ddc49a");

/**
 * Rows the garden sits above its first layout, so the door, fence, beds and table fit rows 61 to
 * 88: the strip above the tallest story panel of the garden's runs on a phone, where the story
 * camera holds the canvas at its bottom (art/storybook.md "Subject boxes").
 */
const RISE = 9;
/** The lawn's first row; the fence, house and tree stand on the rows below it. */
const LAWN = 78 - RISE;
const FENCE_TOP = 78 - RISE;
const FENCE_BASE = 90 - RISE;
/**
 * The cottage. Its eave sits above row 41, so the roof stays wholly above every story camera's
 * view top and the wall below it is plain siding where a view top crosses it.
 */
const HOUSE = { left: 12, right: 98, eave: 40, base: 94 - RISE } as const;
/** The ground-floor windows' top row, and the door's. */
const WINDOW_TOP = 70 - RISE;
const DOOR_TOP = 72 - RISE;
/**
 * The upstairs window, over the left ground-floor window. Its columns stay left of every
 * potting-table view, and the plain garden's view tops at a 874x402 view's left edge pass below
 * its bottom row, so no view top crosses it.
 */
const UPSTAIRS = { left: 23, top: 49, bottom: 55 } as const;
const DOOR_X = 49;
const BED_FEET = 96 - RISE;
const BEDS = [164, 200] as const;
const BED_WIDTH = 31;
/** The potting table: its top's left and right columns, top row and feet. */
const TABLE = { left: 103, right: 147, top: 83 - RISE, feet: 95 - RISE } as const;
const TRAY_X = TABLE.left + 2;

export type GardenState = "plain" | "spilled" | "replanted";

/** Grandma's cottage front: siding, two windows with flower boxes, the door and a stone step. */
function cottage(c: PixelCanvas) {
  const { base, eave, left, right } = HOUSE;
  c.rect(left, eave, right, base, INK);
  c.rect(left + 1, eave + 1, right - 1, base - 3, WALL);
  for (let y = eave + 3; y < base - 3; y += 3) c.hline(left + 1, right - 1, y, WALL_D);
  c.vline(left + 1, eave + 1, base - 3, WALL_L);
  c.vline(right - 1, eave + 1, base - 3, WALL_D);
  c.rect(left + 1, base - 2, right - 1, base - 1, STONE);
  c.hline(left + 1, right - 1, base - 1, STONE_D);
  // Chimney behind the roof, then the roof from the eaves to the ridge.
  const ridge = eave - 23;
  c.rect(74, ridge - 8, 82, ridge + 10, INK);
  c.rect(75, ridge - 7, 81, ridge + 10, BRICK);
  for (let y = ridge - 5; y < ridge + 10; y += 3) c.hline(75, 81, y, mix(BRICK, INK, 0.35));
  c.rect(73, ridge - 10, 83, ridge - 8, INK);
  c.hline(74, 82, ridge - 9, STONE);
  for (let y = ridge; y <= eave; y++) {
    const t = (y - ridge) / (eave - ridge);
    const xa = Math.round(34 - 28 * t);
    const xb = Math.round(76 + 28 * t);
    c.hline(xa, xb, y, (y - ridge) % 4 === 3 ? ROOF_D : ROOF);
    if ((y - ridge) % 4 === 1)
      for (let x = xa + 2 + ((y >> 2) % 2) * 3; x < xb - 1; x += 6) c.px(x, y, ROOF_D);
    c.px(xa, y, ROOF_INK);
    c.px(xb, y, ROOF_INK);
    if (y > ridge) c.px(xa + 1, y, ROOF_L);
  }
  c.hline(34, 76, ridge - 1, ROOF_INK);
  c.hline(35, 75, ridge, ROOF_L);
  c.hline(5, 105, eave, ROOF_INK);
  c.hline(6, 104, eave - 1, ROOF_D);
  // A small upstairs window with a white frame and a mullion.
  const { bottom: uy1, left: ux0, top: uy0 } = UPSTAIRS;
  const ux1 = ux0 + 10;
  c.rect(ux0, uy0, ux1, uy1, INK);
  c.rect(ux0 + 1, uy0 + 1, ux1 - 1, uy1 - 1, WHITE);
  c.rect(ux0 + 2, uy0 + 2, ux1 - 2, uy1 - 2, GLASS);
  c.hline(ux0 + 2, ux0 + 4, uy0 + 2, GLASS_L);
  c.rect(ux0 + 2, uy1 - 2, ux1 - 2, uy1 - 2, GLASS_D);
  c.vline(ux0 + 5, uy0 + 1, uy1 - 1, WHITE);
  // Windows with white frames, cross mullions and flower boxes.
  for (const x0 of [20, 74]) {
    const [y0, x1, y1] = [WINDOW_TOP, x0 + 16, WINDOW_TOP + 13];
    c.rect(x0, y0, x1, y1, INK);
    c.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, WHITE);
    c.rect(x0 + 2, y0 + 2, x1 - 2, y1 - 2, GLASS);
    for (let y = y0 + 2; y <= y0 + 5; y++) c.hline(x0 + 2, x0 + 2 + (y0 + 5 - y), y, GLASS_L);
    c.rect(x0 + 2, y1 - 3, x1 - 2, y1 - 2, GLASS_D);
    c.vline(x0 + 8, y0 + 1, y1 - 1, WHITE);
    c.hline(x0 + 1, x1 - 1, y0 + 7, WHITE);
    c.rect(x0 - 1, y1 + 1, x1 + 1, y1 + 3, INK);
    c.rect(x0, y1 + 1, x1, y1 + 2, WOOD);
    c.hline(x0, x1, y1 + 1, WOOD_L);
    for (let x = x0; x <= x1; x += 2) {
      c.px(x, y1, LEAF);
      c.px(x + 1, y1 - 1, [BLOOM, YELLOW, WHITE, VIOLET][(x >> 1) % 4]!);
    }
  }
  // The door, its knob and the stone step.
  const y0 = DOOR_TOP;
  c.rect(DOOR_X, y0, DOOR_X + 12, HOUSE.base - 1, INK);
  c.rect(DOOR_X + 1, y0 + 1, DOOR_X + 11, HOUSE.base - 1, DOOR);
  c.rect(DOOR_X + 3, y0 + 3, DOOR_X + 9, y0 + 9, DOOR_D);
  c.rect(DOOR_X + 4, y0 + 4, DOOR_X + 8, y0 + 8, GLASS);
  c.rect(DOOR_X + 3, y0 + 12, DOOR_X + 9, HOUSE.base - 3, DOOR_D);
  c.rect(DOOR_X + 4, y0 + 13, DOOR_X + 8, HOUSE.base - 4, DOOR);
  c.px(DOOR_X + 10, y0 + 11, YELLOW);
  c.rect(DOOR_X - 3, HOUSE.base, DOOR_X + 15, HOUSE.base + 2, INK);
  c.rect(DOOR_X - 2, HOUSE.base, DOOR_X + 14, HOUSE.base + 1, STONE);
  c.hline(DOOR_X - 2, DOOR_X + 14, HOUSE.base, CLOUD);
}

/** The white picket fence across the back of the lawn, from the cottage to the right edge. */
function fence(c: PixelCanvas) {
  for (const y of [FENCE_TOP + 4, FENCE_TOP + 9]) {
    c.hline(HOUSE.right + 1, c.width - 1, y, CLOUD);
    c.hline(HOUSE.right + 1, c.width - 1, y + 1, STEEL);
  }
  for (let x = HOUSE.right + 2; x < c.width; x += 5) {
    c.rect(x, FENCE_TOP + 1, x + 2, FENCE_BASE, WHITE);
    c.vline(x + 2, FENCE_TOP + 1, FENCE_BASE, CLOUD);
    c.px(x + 1, FENCE_TOP, WHITE);
    c.vline(x + 3, FENCE_TOP + 2, FENCE_BASE, STEEL);
    c.hline(x, x + 2, FENCE_BASE, CLOUD);
  }
}

const BLOOMS = [BLOOM, YELLOW, VIOLET, BLOOM, WHITE, MAGENTA] as const;

/** A raised bed of flowers: planks on `BED_FEET`, soil and a row of leafy plants in bloom. */
function bed(c: PixelCanvas, x0: number, seed: number) {
  const x1 = x0 + BED_WIDTH - 1;
  const top = BED_FEET - 7;
  const random = seeded(seed);
  // Leafy mounds first, so the box's top board crosses their stems, then the blooms on top.
  const plants: [number, number][] = [];
  for (let x = x0 + 2; x < x1 - 3; x += 5) plants.push([x + 2, random.int(8, 12)]);
  for (const [stem, h] of plants) {
    for (let r = 0; r < h - 2; r++) {
      const y = top - r;
      const half = r < h - 5 ? 3 : 2;
      c.hline(stem - half, stem + half, y, LEAF);
      c.px(stem - half + ((r * 3) % 4), y, LEAF_L);
    }
  }
  for (const [i, [stem, h]] of plants.entries()) {
    const bloom = BLOOMS[(i + seed) % BLOOMS.length]!;
    const by = top - h;
    pattern(c, stem - 2, by, [".BBB.", "BBCBB", ".BBB."], {
      B: bloom,
      C: bloom === YELLOW ? WOOD : YELLOW,
    });
    c.px(stem - 1, by, mix(bloom, WHITE, 0.45));
    if (random.next() < 0.6)
      c.rect(stem + 2, by + 5, stem + 3, by + 6, BLOOMS[(i + 3) % BLOOMS.length]!);
  }
  c.rect(x0, top, x1, BED_FEET, INK);
  c.rect(x0 + 1, top + 1, x1 - 1, BED_FEET - 1, WOOD);
  c.hline(x0 + 1, x1 - 1, top + 1, WOOD_L);
  c.hline(x0 + 1, x1 - 1, top + 4, WOOD_D);
  for (const x of [x0 + 1, x1 - 1]) c.vline(x, top + 1, BED_FEET - 1, WOOD_D);
  c.hline(x0 + 1, x1 - 1, BED_FEET + 1, GRASS_D);
}

/** A terracotta pot 5 wide with its rim at `y`; `lean` shifts the rim and soil sideways. */
function pot(c: PixelCanvas, x: number, y: number, seedling: boolean, lean = 0) {
  c.hline(x + lean, x + 4 + lean, y, POT_L);
  c.px(x + 4 + lean, y, POT);
  c.hline(x + 1 + lean, x + 3 + lean, y, SOIL);
  c.hline(x + Math.trunc(lean / 2), x + 4 + Math.trunc(lean / 2), y + 1, POT);
  c.px(x + 4 + Math.trunc(lean / 2), y + 1, POT_D);
  c.hline(x + 1, x + 3, y + 2, POT);
  c.px(x + 3, y + 2, POT_D);
  c.hline(x + 1, x + 3, y + 3, POT_D);
  if (!seedling) return;
  const s = x + 2 + lean;
  c.vline(s, y - 2, y - 1, SEEDLING_D);
  c.px(s - 1, y - 3, SEEDLING);
  c.px(s + 1, y - 3, SEEDLING);
  c.px(s - 1, y - 2, SEEDLING_D);
  c.px(s, y - 3, SEEDLING_D);
}

/** A seedling lying on its side with its root ball at the left, on row `y`. */
function lyingSeedling(c: PixelCanvas, x: number, y: number) {
  pattern(c, x, y - 2, ["...L.L", "RRSSSL", "RR.L.."], {
    L: SEEDLING,
    R: SOIL,
    S: SEEDLING_D,
  });
}

/** The potting table on the lawn with its tray of eight pots, in one of the two states. */
function pottingTable(c: PixelCanvas, state: Exclude<GardenState, "plain">) {
  const { feet, left, right, top } = TABLE;
  for (const x of [left + 2, right - 3]) {
    c.rect(x, top + 2, x + 1, feet, WOOD_D);
    c.vline(x, top + 2, feet, WOOD);
  }
  c.rect(left + 2, top + 8, right - 2, top + 9, INK);
  c.hline(left + 3, right - 3, top + 8, WOOD_D);
  c.rect(left, top, right, top + 2, INK);
  c.hline(left + 1, right - 1, top, WOOD_L);
  c.hline(left + 1, right - 1, top + 1, WOOD);
  c.hline(left + 3, right - 3, feet + 1, GRASS_D);
  // Back row of pots, then the front row, then the tray's front face over their bases.
  const front = [0, 1, 2, 3].map((i) => TRAY_X + 2 + i * 6);
  const back = front.map((x) => x + 3);
  const spilled = state === "spilled";
  for (const [i, x] of back.entries()) pot(c, x, top - 7, !(spilled && i === 3));
  for (const [i, x] of front.entries()) {
    if (spilled) pot(c, x, top - 6, i === 0 || i === 3, i % 2 ? 1 : -1);
    else pot(c, x, top - 5, true);
  }
  const trayRight = TRAY_X + 27;
  c.rect(TRAY_X, top - 3, trayRight, top - 1, TRAY);
  c.hline(TRAY_X, trayRight, top - 3, TRAY_L);
  c.hline(TRAY_X + 1, trayRight - 1, top - 1, TRAY_D);
  c.vline(TRAY_X, top - 4, top - 1, TRAY_D);
  c.vline(trayRight, top - 4, top - 1, TRAY_D);
  if (spilled) {
    lyingSeedling(c, trayRight + 3, top - 1);
    lyingSeedling(c, trayRight + 10, top - 1);
    lyingSeedling(c, right + 3, feet);
    for (const [x, y] of [
      [trayRight + 2, top - 1],
      [trayRight + 9, top - 1],
      [trayRight + 17, top - 1],
      [TRAY_X + 6, top - 3],
      [TRAY_X + 13, top - 3],
      [right - 6, feet - 1],
      [right - 1, feet],
      [right + 2, feet - 2],
      [right + 10, feet - 1],
      [right + 12, feet + 1],
      [left + 30, feet + 1],
    ] as const) {
      c.px(x, y, SOIL);
      c.px(x + 1, y, SOIL);
    }
  } else {
    // A trowel on the table and the potting-soil sack slumped on the grass beside it.
    pattern(c, trayRight + 4, top - 2, ["...HHH.TTTT.", "IIIHHHTTTTTT", "......IIIII."], {
      H: WOOD,
      T: TROWEL,
      I: TROWEL_D,
    });
    c.px(trayRight + 4, top - 1, WOOD_D);
    pattern(
      c,
      right + 3,
      feet - 12,
      [
        "..KKKKKKK..",
        ".KLLLLLLLK.",
        ".KSSDSSDSK.",
        "KSSSSSSSSSK",
        "KSLLLLLLSDK",
        "KSLGGGGLSDK",
        "KSLGEEGLSDK",
        "KSLLLLLLSDK",
        "KSSSSSSSSDK",
        "KSSSSSSSDDK",
        "KSSSSSSSSDK",
        "KDSSSSSSDDK",
        ".KKKKKKKKK.",
      ],
      { K: INK, L: SACK_L, S: SACK, D: SACK_D, G: LEAF, E: SOIL },
    );
    c.hline(right + 4, right + 13, feet + 1, GRASS_D);
  }
}

/** Grandma's garden; the states add the potting table, tray and its props. */
export function grandmaGarden(state: GardenState): PixelCanvas {
  const c = sceneCanvas(SKY);
  cloud(c, 0, 128, 10);
  cloud(c, 1, 206, 4);
  horizon(c, {
    haze: 44 - RISE,
    hills: 50 - RISE,
    forest: 64 - RISE,
    bottom: LAWN - 1,
    seed: 20261204,
  });
  // Lawn, mown stripes, then a darker foreground.
  const near = 140 - RISE;
  c.rect(0, LAWN, c.width - 1, NATIVE.height - 1, GRASS);
  for (let y = LAWN; y < near; y++)
    if (y % 6 < 3) c.hline(0, c.width - 1, y, mix(GRASS, GRASS_L, 0.35));
  c.rect(0, near, c.width - 1, NATIVE.height - 1, GRASS_D);
  c.hline(0, c.width - 1, near, GRASS);
  tufts(
    c,
    41,
    { left: 0, top: LAWN, right: c.width - 1, bottom: near - 1 },
    GRASS,
    [GRASS_L, GRASS_D],
    260,
  );
  tufts(
    c,
    42,
    { left: 0, top: near + 1, right: c.width - 1, bottom: NATIVE.height - 1 },
    GRASS_D,
    [DEEP, GRASS],
    220,
  );
  tree(c, 286, 20 - RISE, FENCE_BASE - 1, 62);
  fence(c);
  cottage(c);
  // Stepping stones from the door down the lawn, wider as they come forward.
  const random = seeded(43);
  for (let y = HOUSE.base + 5, w = 8; y < NATIVE.height; y += Math.round(w * 0.55) + 3, w += 1) {
    const x = DOOR_X + 6 - Math.floor(w / 2) + random.int(-1, 2);
    const h = Math.max(2, Math.round(w / 3.5));
    c.rect(x, y, x + w, y + h, STONE_D);
    c.rect(x, y, x + w - 1, y + h - 1, CLOUD);
    c.hline(x + 1, x + w - 2, y + h - 1, STONE);
  }
  // A border of flowers along the foreground lawn.
  for (let x = 2; x < c.width; x += 7) {
    const y = 150 - RISE + ((x * 7) % 5);
    c.rect(x, y, x + 3, y + 3, mix(GRASS, GRASS_L, 0.5));
    c.rect(x + 1, y - 2, x + 2, y - 1, BLOOMS[Math.floor(x / 7) % BLOOMS.length]!);
    c.px(x, y + 4, DEEP);
  }
  for (const [i, x] of BEDS.entries()) bed(c, x, 44 + i);
  // A low clump of shrubs against the cottage's left wall.
  for (const [x, y, w] of [
    [2, 84 - RISE, 12],
    [0, 88 - RISE, 9],
  ] as const) {
    c.rect(x, y, x + w, HOUSE.base, GRASS);
    c.hline(x + 1, x + w - 1, y, GRASS_L);
    c.rect(x, HOUSE.base - 2, x + w, HOUSE.base, GRASS_D);
    c.px(x + 3, y + 2, PINK);
    c.px(x + 7, y + 4, PINK);
  }
  if (state !== "plain") pottingTable(c, state);
  return c;
}

/**
 * The cottage's door and window, the fence and both beds in bloom: rows 61 to 88. The box runs
 * the widest a 720 view holds (237 columns) past the beds, so the camera centres the view where
 * Skip, at the view's top right or beside Settings, covers only the fence past them.
 */
const GARDEN_SUBJECT = {
  left: DOOR_X - 5,
  top: WINDOW_TOP,
  right: DOOR_X - 5 + 236,
  bottom: BED_FEET + 1,
};
/** The potting table with its tray and props, and the beds: rows 61 to 88. */
const TABLE_SUBJECT = {
  left: TABLE.left - 4,
  top: TABLE.top - 13,
  right: BEDS[1] + BED_WIDTH + 1,
  bottom: TABLE.feet + 2,
};

export const GRANDMA_GARDEN: PixelScene = {
  id: "story-grandma-garden",
  base: "base-grandma-garden",
  width: NATIVE.width,
  draw: () => grandmaGarden("plain"),
  subject: subjectOf(GARDEN_SUBJECT),
};

/** The two states the producer layers as difference patches over the garden's base. */
export const GRANDMA_GARDEN_STATES: readonly PixelScene[] = (["spilled", "replanted"] as const).map(
  (state) => ({
    id: `story-grandma-garden-${state}`,
    base: GRANDMA_GARDEN.base,
    width: NATIVE.width,
    draw: () => grandmaGarden(state),
    subject: subjectOf(TABLE_SUBJECT),
  }),
);
