// story-community-garden and the Garden Party's rain scene: a fenced lot of packed earth with the
// lilac shed, one sprouting and two empty raised beds and a green bin, in front of Archie's
// Cabbagetown street recoloured to daytime. The rain scene grades it overcast and adds rain,
// puddles and storm clouds; the composition producer layers the party figures over it.
import {
  CLOUD,
  GLASS_L,
  GRASS,
  GRASS_D,
  GRASS_L,
  DEEP,
  INK,
  IRON,
  pattern,
  SKY,
  SLATE,
  SLATE_D,
  STEEL,
  tree,
  tufts,
  WHITE,
  WOOD,
  WOOD_D,
} from "./pixel-outdoor.ts";
import {
  hex,
  loadSource,
  luma,
  mix,
  NATIVE,
  type PixelCanvas,
  type PixelScene,
  type Rgb,
  sceneCanvas,
  seeded,
  subjectOf,
} from "./pixel-scene.ts";

// Archie's Cabbagetown dusk colours, exact from the source PNG, and their daytime replacements.
const DUSK_SKY: Rgb = [167, 123, 217];
const DUSK_PINK: Rgb = [246, 117, 122];
const DUSK_ORANGE: Rgb = [255, 158, 107];
const DUSK_YELLOW: Rgb = [249, 199, 79];
const SKYLINE: Rgb = [109, 75, 176];
const MOON: Rgb = [234, 212, 170];
const LIT: Rgb = [254, 174, 52];
const LIT_L: Rgb = [254, 231, 97];
const ARCHIE_GLASS: Rgb = [44, 232, 245];

const EARTH = hex("cfae82");
const EARTH_L = hex("dcc196");
const EARTH_D = hex("b8956a");
const PATCH = hex("a9c98b");
const PATCH_D = hex("8fb173");
const SHED = hex("b49ad6");
const SHED_L = hex("cbb6e6");
const SHED_D = hex("9479b8");
const SHED_ROOF = hex("6d4bb0");
const SHED_ROOF_D = hex("4f3590");
const SHED_INK = hex("2e2040");
const TRIM = hex("efe8f6");
const BIN = hex("6f9a7a");
const BIN_L = hex("8fb89a");
const BIN_D = hex("557a62");
const BIN_INK = hex("2b3d33");
const SOIL = hex("633b28");
const SOIL_L = hex("7d4c33");
const SPROUT = hex("63c74d");
const SPROUT_D = hex("3e8948");
const CAN = hex("4fa3a0");
const CAN_D = hex("3a7f7c");
const PUDDLE = hex("8b9bb4");
const PUDDLE_L = hex("c0cbdc");
const RAIN = hex("c7d3e6");
const STORM = hex("6f7890");
const STORM_D = hex("5a6378");

/**
 * Rows the lot sits above its first layout, so the shed's doors and the beds fit rows 61 to 88:
 * the strip above the tallest story panel of the lot's runs on a phone, where the story camera
 * holds the canvas at its bottom (art/storybook.md "Subject boxes").
 */
const RISE = 13;
/** Archie rows dropped from the top: canvas row = Archie row - SKY_CUT. */
const SKY_CUT = 14 + RISE;
/** Archie columns dropped from the left: canvas x = Archie x - CROP_X. */
const CROP_X = 20;
/** The lot's first row of ground, at the back fence's foot. */
const LOT = 97 - RISE;
/**
 * The shed: a tall board wall with its eave above row 45, so the roof stays above every story
 * camera's view top and a view top crosses only plain boards; its doors stand in the subject box.
 */
const SHED_BOX = { left: 14, right: 62, eave: 44, apex: 28, feet: 99 - RISE } as const;
const SHED_DOOR = SHED_BOX.feet - 24;
const BED_FEET = 100 - RISE;
const BEDS = [80, 132, 184] as const;
const BED_WIDTH = 43;
const BIN_X = 262;

/**
 * Archie's Cabbagetown street as daytime: the dusk bands become a pale blue horizon, the skyline a
 * hazy blue, the stars and moon sky, and the lit windows and lamps unlit glass.
 */
function street(c: PixelCanvas) {
  const source = loadSource("backdrop-cabbagetown.png");
  c.copy(
    source,
    { left: CROP_X, top: SKY_CUT, right: CROP_X + c.width - 1, bottom: LOT + SKY_CUT },
    0,
    0,
  );
  // The moon over the dusk bands takes the band colour of its row.
  for (let y = 48 - SKY_CUT; y <= 61 - SKY_CUT; y++)
    for (let x = 44 - CROP_X; x <= 62 - CROP_X; x++)
      if (c.is(x, y, MOON)) c.px(x, y, c.get(63 - CROP_X, y));
  const band = (t: number) => mix(SKY, WHITE, t);
  const sky = { left: 0, top: 0, right: c.width - 1, bottom: 81 - SKY_CUT };
  for (let y = 0; y < 48 - SKY_CUT; y++)
    for (let x = 0; x < c.width; x++) if (c.is(x, y, WHITE)) c.px(x, y, DUSK_SKY);
  c.remap(sky, [
    [DUSK_SKY, SKY],
    [DUSK_PINK, band(0.16)],
    [DUSK_ORANGE, band(0.3)],
    [DUSK_YELLOW, band(0.44)],
    [SKYLINE, mix(SKY, SLATE, 0.45)],
  ]);
  c.remap({ left: 0, top: 0, right: c.width - 1, bottom: c.height - 1 }, [
    [LIT, ARCHIE_GLASS],
    [LIT_L, GLASS_L],
    [DUSK_YELLOW, CLOUD],
  ]);
}

/** The lilac shed: board walls, a gabled roof, a round gable window and double doors. */
function shed(c: PixelCanvas) {
  const { apex, eave, feet, left, right } = SHED_BOX;
  const cx = (left + right) / 2;
  c.rect(left, eave, right, feet, SHED_INK);
  c.rect(left + 1, eave + 1, right - 1, feet - 1, SHED);
  for (let x = left + 4; x < right - 1; x += 4) c.vline(x, eave + 1, feet - 1, SHED_D);
  c.vline(left + 1, eave + 1, feet - 1, SHED_L);
  for (let y = apex; y <= eave; y++) {
    const half = Math.round(((y - apex) / (eave - apex)) * ((right - left) / 2 + 4));
    c.hline(cx - half, cx + half, y, (y - apex) % 3 === 2 ? SHED_ROOF_D : SHED_ROOF);
    c.px(cx - half, y, SHED_INK);
    c.px(cx + half, y, SHED_INK);
  }
  c.px(cx, apex - 1, SHED_INK);
  c.hline(left - 4, right + 4, eave, SHED_INK);
  // Gable window.
  c.rect(cx - 4, eave - 9, cx + 4, eave - 3, SHED_INK);
  c.rect(cx - 3, eave - 8, cx + 3, eave - 4, TRIM);
  c.rect(cx - 2, eave - 7, cx + 2, eave - 5, ARCHIE_GLASS);
  c.px(cx - 2, eave - 7, GLASS_L);
  // Double doors with cross braces, trim and a hasp.
  const [d0, d1, top] = [cx - 11, cx + 11, SHED_DOOR];
  c.rect(d0 - 1, top - 1, d1 + 1, feet - 1, TRIM);
  for (const [a, b] of [
    [d0, cx - 1],
    [cx + 1, d1],
  ] as const) {
    c.rect(a, top, b, feet - 1, SHED);
    c.rect(a, top, b, top + 1, SHED_D);
    c.rect(a, feet - 2, b, feet - 1, SHED_D);
    c.line(a, feet - 3, b, top + 2, SHED_D);
    c.vline(a, top, feet - 1, SHED_L);
  }
  c.vline(cx, top, feet - 1, SHED_INK);
  c.rect(cx - 1, top + 11, cx + 1, top + 12, IRON);
  // A rake leaning on the right wall.
  const head = feet - 22;
  c.line(right + 2, feet, right + 8, head + 1, WOOD);
  c.line(right + 3, feet, right + 9, head + 1, WOOD_D);
  c.hline(right + 6, right + 12, head, IRON);
  for (let x = right + 6; x <= right + 12; x += 2) c.px(x, head + 1, IRON);
}

/**
 * A line of street trees behind the hedge, their crowns closing over every row a story camera's
 * view top crosses, so the street shows only above them.
 */
function streetTrees(c: PixelCanvas) {
  const random = seeded(55);
  for (let x = -10; x < c.width + 30; x += random.int(36, 44))
    tree(c, x, 30 + random.int(0, 5), LOT - 1, random.int(60, 68));
}

/** A hedge along the far side of the fence, so the street reads as across the way. */
function hedge(c: PixelCanvas) {
  const random = seeded(51);
  const base = LOT - 1;
  for (let x = -4; x < c.width;) {
    const w = random.int(8, 18);
    const h = random.int(17, 22);
    for (let r = 0; r < h; r++) {
      const inset = [3, 1, 1][r] ?? 0;
      const colour = r === 0 ? GRASS_L : r < 3 ? GRASS : r > h - 4 ? DEEP : GRASS_D;
      c.hline(x + inset, x + w - 1 - inset, base - h + 1 + r, colour);
    }
    x += w + random.int(-3, 1);
  }
}

/** The rail fence along the back of the lot, posts on the lot's first row. */
function backFence(c: PixelCanvas) {
  const top = LOT - 18;
  for (const y of [top + 1, top + 9]) {
    c.hline(0, c.width - 1, y, STEEL);
    c.hline(0, c.width - 1, y + 1, SLATE);
  }
  for (let x = 6; x < c.width; x += 22) {
    c.rect(x, top, x + 2, LOT, SLATE_D);
    c.vline(x, top, LOT, STEEL);
    c.px(x + 1, top, STEEL);
  }
  // A blank green sign board with a leaf, wired to the fence.
  const [sx, sy] = [236, top + 2];
  c.rect(sx, sy, sx + 16, sy + 7, BIN_INK);
  c.rect(sx + 1, sy + 1, sx + 15, sy + 6, BIN);
  pattern(c, sx + 6, sy + 2, ["..LL", ".LLL", "LLL.", "S..."], { L: SPROUT, S: TRIM });
}

/** A raised bed: planks on `BED_FEET`, with sprouts in a row or bare soil furrows. */
function bed(c: PixelCanvas, x0: number, sprouting: boolean) {
  const x1 = x0 + BED_WIDTH - 1;
  const top = BED_FEET - 7;
  c.rect(x0 + 1, top - 1, x1 - 1, top, SOIL);
  for (let x = x0 + 3; x < x1 - 1; x += 4) c.px(x, top - 2, SOIL_L);
  if (sprouting)
    for (let x = x0 + 3; x < x1 - 4; x += 6)
      pattern(c, x, top - 5, ["LL.LL", ".LSL.", "..S..", "..S.."], { L: SPROUT, S: SPROUT_D });
  c.rect(x0, top, x1, BED_FEET, INK);
  c.rect(x0 + 1, top + 1, x1 - 1, BED_FEET - 1, WOOD_D);
  c.hline(x0 + 1, x1 - 1, top + 1, WOOD);
  c.hline(x0 + 1, x1 - 1, top + 4, mix(WOOD_D, INK, 0.3));
  c.hline(x0 + 1, x1 - 1, BED_FEET + 1, EARTH_D);
}

/** Toronto's green bin: a wheeled body, its lid and a leaf badge. */
function greenBin(c: PixelCanvas) {
  pattern(
    c,
    BIN_X,
    BED_FEET - 16,
    [
      ".KKKKKKKKKK.",
      "KDDDDDDDDDDK",
      "KKKKKKKKKKKK",
      ".KLBBBBBBDK.",
      ".KLBBBBBBDK.",
      ".KLBBSSBBDK.",
      ".KLBSSSBBDK.",
      ".KLBBSBBBDK.",
      ".KLBBBBBBDK.",
      ".KLBBBBBBDK.",
      ".KLBBBBBBDK.",
      ".KLBBBBBBDK.",
      ".KLBBBBBBDK.",
      ".KLBBBBBBDK.",
      ".KKKKKKKKKK.",
      "..WW....WW..",
      "..WW....WW..",
    ],
    { K: BIN_INK, D: BIN_D, B: BIN, L: BIN_L, S: TRIM, W: IRON },
  );
}

/** A watering can on the ground, spout to the left. */
function wateringCan(c: PixelCanvas, x: number, feet: number) {
  pattern(
    c,
    x,
    feet - 7,
    [
      "....KKKK..",
      "...K....K.",
      "K..KCCCCKK",
      ".K.KCCCCK.",
      "..KCCCCCK.",
      "...KCCDDK.",
      "...KDDDDK.",
      "....KKKK..",
    ],
    { K: INK, C: CAN, D: CAN_D },
  );
}

/** The lot ground: packed earth with grass patches and weeds along the back fence. */
function ground(c: PixelCanvas) {
  c.rect(0, LOT, c.width - 1, NATIVE.height - 1, EARTH);
  const random = seeded(52);
  for (let i = 0; i < 14; i++) {
    const w = random.int(10, 30);
    const h = random.int(2, 5);
    const x = random.int(-8, c.width - 8);
    const y = random.int(LOT + 6, NATIVE.height - 4);
    for (let r = 0; r < h; r++) {
      const inset = r === 0 || r === h - 1 ? 2 : 0;
      c.hline(x + inset, x + w - inset, y + r, r === h - 1 ? PATCH_D : PATCH);
    }
  }
  tufts(
    c,
    53,
    { left: 0, top: LOT, right: c.width - 1, bottom: NATIVE.height - 1 },
    EARTH,
    [EARTH_L, EARTH_D],
    420,
  );
  for (let x = 0; x < c.width; x++) {
    const h = (x * 7 + (x >> 2)) % 4;
    c.vline(x, LOT - h, LOT, x % 3 ? GRASS : GRASS_D);
    if (h === 3) c.px(x, LOT - h, GRASS_L);
  }
  c.hline(0, c.width - 1, LOT + 1, EARTH_D);
}

/** The low front fence across the foreground, larger for being near. */
function frontFence(c: PixelCanvas) {
  const top = 146 - RISE;
  for (const y of [top + 2, top + 10]) {
    c.rect(0, y, c.width - 1, y + 2, INK);
    c.hline(0, c.width - 1, y, STEEL);
    c.hline(0, c.width - 1, y + 1, SLATE);
  }
  for (let x = 10; x < c.width; x += 44) {
    c.rect(x, top - 1, x + 4, top + 20, INK);
    c.rect(x + 1, top, x + 3, top + 19, SLATE);
    c.vline(x + 1, top, top + 19, STEEL);
  }
  c.rect(0, top + 21, c.width - 1, top + 22, EARTH_D);
}

/** The dry community garden. */
function lot(): PixelCanvas {
  const c = sceneCanvas(SKY);
  street(c);
  streetTrees(c);
  hedge(c);
  backFence(c);
  ground(c);
  shed(c);
  for (const [i, x] of BEDS.entries()) bed(c, x, i === 0);
  greenBin(c);
  wateringCan(c, 238, BED_FEET + 3);
  frontFence(c);
  return c;
}

/** Overcast: every colour greyed toward a cool slate and darkened. */
const overcast = (rgb: Rgb): Rgb => {
  const grey = luma(rgb);
  return mix(mix(rgb, [grey, grey, grey], 0.45), SLATE_D, 0.22);
};

/** The rain scene: the lot graded overcast, storm clouds, puddles and slanting rain. */
function rainyLot(): PixelCanvas {
  const c = lot();
  c.grade(overcast);
  const random = seeded(54);
  // Low storm clouds along the top: rounded banks with a lit crest and a dark base.
  for (const [row, light] of [
    [16, false],
    [4, true],
  ] as const)
    for (let x = -12; x < c.width;) {
      const w = random.int(26, 52);
      const h = random.int(8, 13);
      const top = row - random.int(0, 4);
      for (let r = 0; r < h; r++) {
        const inset = [7, 4, 2, 1][r] ?? 0;
        let colour = r > h - 4 ? STORM_D : STORM;
        if (r === 0 && light) colour = mix(STORM, WHITE, 0.25);
        c.hline(x + inset, x + w - inset, top + r, colour);
      }
      x += w - random.int(6, 14);
    }
  // Puddles on the open ground, each with a lit rim and a ripple.
  for (const [x, dy, w] of [
    [4, 112, 22],
    [56, 124, 26],
    [160, 108, 20],
    [186, 120, 30],
    [250, 110, 26],
    [270, 130, 34],
    [110, 136, 30],
  ] as const) {
    const y = dy - RISE;
    c.hline(x + 2, x + w - 2, y, PUDDLE_L);
    c.rect(x, y + 1, x + w, y + 2, PUDDLE);
    c.hline(x + 2, x + w - 2, y + 3, PUDDLE);
    c.hline(x + Math.floor(w / 3), x + Math.floor(w / 3) + 4, y + 1, PUDDLE_L);
  }
  // Slanting rain: two-pixel streaks over everything but the figures, which layer above.
  for (let i = 0; i < 520; i++) {
    const x = random.int(0, c.width + 20);
    const y = random.int(0, NATIVE.height);
    c.px(x, y, RAIN);
    c.px(x - 1, y + 1, RAIN);
    if (random.next() < 0.3) c.px(x - 2, y + 2, RAIN);
  }
  return c;
}

/** Party figures, logical px: [figure, x, feet] with their shipped heights, in layer order. */
const HEIGHTS = {
  "story-party-grandma": 73,
  "story-party-mom": 71,
  "story-party-dad": 76,
  "story-party-casey": 55,
  "story-party-ada": 54,
  "story-party-sam": 56,
  "story-party-friend": 54,
  "story-party-penny": 50,
} as const;
/** The adults' feet, logical px; the children stand 14 px nearer and Penny 16. */
const ADULT_FEET = 306 - RISE * 3;
/** The group's left edge, logical px: beside the shed. */
const GROUP_X = 204;

const placed = (name: keyof typeof HEIGHTS, dx: number, feet: number) =>
  [name, GROUP_X + dx, feet - HEIGHTS[name], 1] as const;

/** The rain scene's figure layers, in draw order: [asset id, x, y, scale] in logical px. */
export const RAIN_FIGURES = [
  placed("story-party-grandma", 29, ADULT_FEET),
  placed("story-party-mom", 78, ADULT_FEET),
  placed("story-party-dad", 144, ADULT_FEET),
  placed("story-party-casey", 0, ADULT_FEET + 14),
  placed("story-party-ada", 58, ADULT_FEET + 14),
  placed("story-party-sam", 117, ADULT_FEET + 14),
  placed("story-party-friend", 173, ADULT_FEET + 14),
  placed("story-party-penny", 198, ADULT_FEET + 16),
] as const;

/** The shed's doors and the three beds: rows 61 to 88. */
const LOT_SUBJECT = {
  left: SHED_BOX.left - 4,
  top: SHED_DOOR - 1,
  right: BEDS[2] + BED_WIDTH,
  bottom: BED_FEET + 1,
};

export const COMMUNITY_GARDEN: PixelScene = {
  id: "story-community-garden",
  base: "base-community-garden",
  width: NATIVE.width,
  draw: lot,
  subject: subjectOf(LOT_SUBJECT),
};

export const COMMUNITY_GARDEN_RAIN: PixelScene = {
  id: "story-community-garden-rain",
  base: "base-community-garden-rain",
  width: NATIVE.width,
  draw: rainyLot,
  // The party beside the shed: the figures' heads to their feet, the shed's door to Penny.
  subject: {
    top: ADULT_FEET - HEIGHTS["story-party-dad"] - 6,
    bottom: ADULT_FEET + 18,
    left: SHED_BOX.left * 3,
    right: GROUP_X + 198 + 47 + 3,
  },
};
