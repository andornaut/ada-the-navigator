// story-schoolyard and story-schoolyard-friends: the brick school with its door and clock, an
// asphalt yard with chalk hopscotch, the play structure with its slide and climbing bars, and a
// tree behind the yard fence, under Archie's High Park sky. The friends scene shares the base; the
// composition producer layers the four children over it.
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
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
  SKY,
  SLATE,
  SLATE_D,
  STEEL,
  STONE,
  STONE_D,
  tree,
  tufts,
  WHITE,
  CLOUD,
  YELLOW,
} from "./pixel-outdoor.ts";
import {
  hex,
  mix,
  NATIVE,
  type PixelCanvas,
  type PixelScene,
  sceneCanvas,
  subjectOf,
} from "./pixel-scene.ts";

const BRICK = hex("d48f7e");
const BRICK_D = hex("b06e60");
const BRICK_L = hex("e3a898");
const MORTAR = hex("c27d6d");
const ASPHALT = hex("b6aebf");
const ASPHALT_D = hex("a49bb0");
const ASPHALT_L = hex("c8c1d1");
const CHALK = hex("f6f2fa");
const CHALK_Y = hex("f7e08a");
const SLIDE = hex("f2c95c");
const SLIDE_L = hex("f8e08e");
const SLIDE_D = hex("d9a63e");
const BARS = hex("ea8f84");
const BARS_D = hex("c96e66");
const BARS_INK = hex("6e3430");
const DECK = hex("9aa6b4");
const DECK_D = hex("6d7886");
const DOOR = hex("5a7fc6");
const DOOR_D = hex("3f5f9e");

/**
 * Rows the yard sits above its first layout, so the play structure and the children fit the strip
 * above the tallest story panel of the friends scene's run on the notched phone, where the story
 * camera holds the canvas at its bottom (art/storybook.md "Subject boxes").
 */
const RISE = 12;
/** The lawn behind the yard fence, then the yard's first asphalt row. */
const LAWN = 80 - RISE;
const YARD = 98 - RISE;
const SCHOOL = { left: 0, right: 126, top: 36 - RISE, base: 99 - RISE } as const;
/** The double door; its canopy sits between rows 45 and 60 and its frame starts below row 60. */
const DOOR_BOX = { left: 62, right: 80, top: 78 - RISE } as const;
/**
 * The facade's two window rows, by their top rows below the coping: the upper row ends above row
 * 45 and the lower starts below row 60, so a story camera's view top crosses only plain brick.
 */
const WINDOW_ROWS = [3, 38] as const;
/**
 * The junior play structure: its tower posts' outer columns, its deck, the eave of its low roof
 * and the asphalt row its feet stand on, 31 rows from the finial to the feet.
 */
const TOWER = { left: 154, right: 179, deck: 92 - 12, roof: 92 - 24, feet: 104 - RISE } as const;
/** The low roof's rise, and the finial's top above the eave. */
const ROOF_RISE = 5;
const FINIAL = ROOF_RISE + 2;
const SLIDE_END = 214;
const BARS_LEFT = 132;

/** One window: white frame, glass with a lit corner and two mullions. */
function window(c: PixelCanvas, x0: number, y0: number, x1: number, y1: number) {
  c.rect(x0, y0, x1, y1, INK);
  c.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, WHITE);
  c.rect(x0 + 2, y0 + 2, x1 - 2, y1 - 2, GLASS);
  for (let y = y0 + 2; y <= y0 + 5; y++) c.hline(x0 + 2, x0 + 2 + (y0 + 5 - y), y, GLASS_L);
  c.rect(x0 + 2, y1 - 3, x1 - 2, y1 - 2, GLASS_D);
  c.vline(Math.floor((x0 + x1) / 2), y0 + 1, y1 - 1, WHITE);
  c.hline(x0 + 1, x1 - 1, y0 + Math.floor((y1 - y0) / 2), WHITE);
  c.hline(x0 - 1, x1 + 1, y1 + 1, STONE);
  c.hline(x0 - 1, x1 + 1, y1 + 2, STONE_D);
}

/** The two-storey brick school: coping, a pediment with the clock, windows and the double door. */
function school(c: PixelCanvas) {
  const { base, left, right, top } = SCHOOL;
  const cx = Math.floor((DOOR_BOX.left + DOOR_BOX.right) / 2);
  // Pediment above the door, then the facade.
  for (let y = top - 12; y <= top; y++) {
    const half = Math.round(((y - (top - 12)) / 12) * 22);
    c.hline(cx - half, cx + half, y, BRICK);
    c.px(cx - half, y, INK);
    c.px(cx + half, y, INK);
  }
  c.px(cx, top - 13, INK);
  c.rect(cx - 4, top - 8, cx + 4, top - 1, INK);
  c.rect(cx - 3, top - 7, cx + 3, top - 2, WHITE);
  c.vline(cx, top - 6, top - 4, INK);
  c.hline(cx, cx + 2, top - 4, INK);
  c.rect(left, top, right, base, INK);
  c.rect(left, top + 1, right - 1, base - 1, BRICK);
  for (let y = top + 4; y < base - 3; y += 3) {
    c.hline(left, right - 1, y, MORTAR);
    for (let x = left + (Math.floor(y / 3) % 2 ? 2 : 5); x < right - 1; x += 7)
      c.px(x, y - 1, MORTAR);
  }
  c.vline(right - 1, top + 1, base - 1, BRICK_D);
  c.rect(left, top - 2, right + 1, top + 1, STONE);
  c.hline(left, right + 1, top - 3, INK);
  c.hline(left, right + 1, top + 1, STONE_D);
  c.rect(left, base - 3, right - 1, base - 1, STONE);
  c.hline(left, right - 1, base - 3, STONE_D);
  c.hline(left, right, top + 30, BRICK_L);
  c.hline(left, right, top + 31, BRICK_D);
  for (const x of [6, 26, 46, 88, 108])
    for (const row of WINDOW_ROWS) window(c, x, top + row, x + 13, top + row + 15);
  window(c, DOOR_BOX.left + 2, top + WINDOW_ROWS[0], DOOR_BOX.right - 2, top + WINDOW_ROWS[0] + 15);
  // Door: transom, canopy, double leaves, handles and the steps.
  const { left: d0, right: d1, top: dt } = DOOR_BOX;
  c.rect(d0 - 4, dt - 9, d1 + 4, dt - 7, STONE);
  c.hline(d0 - 4, d1 + 4, dt - 7, STONE_D);
  c.hline(d0 - 4, d1 + 4, dt - 10, INK);
  c.rect(d0, dt - 6, d1, base - 1, INK);
  c.rect(d0 + 1, dt - 5, d1 - 1, dt - 2, GLASS);
  c.hline(d0 + 1, d0 + 5, dt - 5, GLASS_L);
  c.hline(d0 + 1, d1 - 1, dt - 1, INK);
  c.rect(d0 + 1, dt, d1 - 1, base - 1, DOOR);
  c.vline(cx, dt, base - 1, INK);
  for (const [a, b] of [
    [d0 + 3, cx - 3],
    [cx + 3, d1 - 3],
  ] as const) {
    c.rect(a, dt + 3, b, dt + 10, DOOR_D);
    c.rect(a + 1, dt + 4, b - 1, dt + 9, GLASS);
    c.rect(a, dt + 13, b, base - 3, DOOR_D);
  }
  c.px(cx - 2, dt + 12, YELLOW);
  c.px(cx + 2, dt + 12, YELLOW);
  for (const [i, w] of [24, 28].entries()) {
    const y = base + 1 + i * 2;
    c.rect(cx - w / 2, y - 1, cx + w / 2, y + 1, STONE_D);
    c.rect(cx - w / 2, y - 1, cx + w / 2 - 1, y, STONE);
    c.hline(cx - w / 2, cx + w / 2 - 1, y - 1, CLOUD);
  }
}

/** The yard fence: rails between posts from the school's corner to the right edge. */
function fence(c: PixelCanvas) {
  const top = YARD - 16;
  for (const y of [top + 1, top + 8]) {
    c.hline(SCHOOL.right + 1, c.width - 1, y, STEEL);
    c.hline(SCHOOL.right + 1, c.width - 1, y + 1, SLATE);
  }
  for (let x = SCHOOL.right + 8; x < c.width; x += 20) {
    c.rect(x, top, x + 1, YARD, SLATE_D);
    c.vline(x, top, YARD, STEEL);
  }
  // Chain-link mesh between the rails.
  for (let y = top + 3; y < YARD; y++)
    for (let x = SCHOOL.right + 1; x < c.width; x++)
      if ((x + y) % 6 === 0 || (x - y + 600) % 6 === 0) c.px(x, y, mix(c.get(x, y), STEEL, 0.55));
}

/** Chalk hopscotch on the asphalt: singles and side-by-side pairs, seen low from the front. */
function hopscotch(c: PixelCanvas) {
  const y0 = 105 - RISE;
  const y1 = 111 - RISE;
  let x = 8;
  for (const [i, pair] of [false, false, true, false, true, false, true].entries()) {
    const w = 10;
    const colour = i % 2 ? CHALK_Y : CHALK;
    c.hline(x, x + w, y0, colour);
    c.hline(x, x + w, y1, colour);
    c.vline(x, y0, y1, colour);
    c.vline(x + w, y0, y1, colour);
    if (pair) c.hline(x, x + w, (y0 + y1) >> 1, colour);
    x += w;
  }
  // The home arc at the far end.
  c.line(x, y0, x + 4, y0 + 2, CHALK);
  c.vline(x + 4, y0 + 2, y1 - 2, CHALK);
  c.line(x + 4, y1 - 2, x, y1, CHALK);
}

/** The play structure: climbing bars, the tower with its deck, roof and ladder, and the slide. */
function playStructure(c: PixelCanvas) {
  const { deck, feet, left, right, roof } = TOWER;
  const post = (x: number, top: number) => {
    c.rect(x - 1, top, x + 2, feet, BARS_INK);
    c.rect(x, top, x + 1, feet, BARS);
    c.vline(x + 1, top, feet, BARS_D);
  };
  // Climbing bars from a frame at the left to the tower.
  const barTop = roof + 6;
  post(BARS_LEFT, barTop);
  c.rect(BARS_LEFT, barTop - 1, left, barTop + 1, BARS_INK);
  c.hline(BARS_LEFT + 1, left, barTop, BARS);
  for (let x = BARS_LEFT + 4; x < left; x += 4) c.vline(x, barTop + 1, barTop + 3, BARS_D);
  // Tower: posts, deck, guard rail, ladder rungs and the roof.
  post(left, roof);
  post(right - 1, roof);
  c.rect(left - 1, deck, right + 1, deck + 2, DECK_D);
  c.hline(left - 1, right + 1, deck, DECK);
  for (let x = left + 3; x < right - 1; x += 3) c.vline(x, deck - 7, deck - 1, BARS_D);
  c.hline(left + 2, right - 2, deck - 8, BARS);
  c.hline(left + 2, right - 2, deck - 7, BARS_D);
  for (let y = deck + 4; y < feet; y += 3) c.hline(left - 1, left + 2, y, BARS_D);
  const cx = Math.floor((left + right) / 2);
  for (let y = roof - ROOF_RISE; y <= roof; y++) {
    const half = Math.round(5 + ((y - (roof - ROOF_RISE)) / ROOF_RISE) * 12);
    c.hline(cx - half, cx + half, y, (y - roof) % 2 === 0 ? BARS_D : BARS);
    c.px(cx - half, y, BARS_INK);
    c.px(cx + half, y, BARS_INK);
  }
  c.hline(cx - 5, cx + 5, roof - ROOF_RISE, BARS_INK);
  c.hline(cx - 17, cx + 17, roof + 1, BARS_INK);
  c.vline(cx, roof - FINIAL + 1, roof - ROOF_RISE - 1, BARS_INK);
  c.px(cx, roof - FINIAL, YELLOW);
  // Slide from the deck's right edge down to its run-out, on one leg.
  const x0 = right + 2;
  const x1 = SLIDE_END - 6;
  for (let x = x0; x <= SLIDE_END; x++) {
    const y = Math.round(
      deck + (feet - 3 - deck) * easeProgress("smoothstep", (x - x0) / (x1 - x0)),
    );
    c.px(x, y - 2, INK);
    c.px(x, y - 1, SLIDE_L);
    c.px(x, y, SLIDE);
    c.px(x, y + 1, SLIDE_D);
    c.px(x, y + 2, INK);
  }
  c.rect(x1 - 4, feet - 6, x1 - 3, feet, DECK_D);
  c.hline(left - 2, SLIDE_END + 1, feet + 1, ASPHALT_D);
}

/** The schoolyard, shared by the friends scene. */
export function schoolyard(): PixelCanvas {
  const c = sceneCanvas(SKY);
  cloud(c, 1, 150, 8);
  cloud(c, 0, 236, 16);
  horizon(c, {
    haze: 46 - RISE,
    hills: 52 - RISE,
    forest: 66 - RISE,
    bottom: LAWN - 1,
    seed: 20261205,
  });
  c.rect(0, LAWN, c.width - 1, YARD - 1, GRASS);
  tufts(
    c,
    61,
    { left: 0, top: LAWN, right: c.width - 1, bottom: YARD - 1 },
    GRASS,
    [GRASS_L, GRASS_D],
    120,
  );
  tree(c, 290, 24 - RISE, YARD - 2, 60);
  fence(c);
  // Asphalt with seams and cracks, a painted line and a darker strip at the front.
  c.rect(0, YARD, c.width - 1, NATIVE.height - 1, ASPHALT);
  tufts(
    c,
    62,
    { left: 0, top: YARD, right: c.width - 1, bottom: NATIVE.height - 1 },
    ASPHALT,
    [ASPHALT_D, ASPHALT_L],
    520,
  );
  for (const y of [126 - RISE, 152 - RISE]) c.hline(0, c.width - 1, y, ASPHALT_D);
  // A painted four-square court on the open asphalt.
  for (const [x0, x1] of [
    [176, 216],
    [216, 256],
  ] as const) {
    c.hline(x0, x1, 132 - RISE, CHALK_Y);
    c.hline(x0, x1, 148 - RISE, CHALK_Y);
    c.vline(x0, 132 - RISE, 148 - RISE, CHALK_Y);
    c.vline(x1, 132 - RISE, 148 - RISE, CHALK_Y);
    c.hline(x0, x1, 140 - RISE, CHALK_Y);
  }
  c.rect(0, 166 - RISE, c.width - 1, NATIVE.height - 1, GRASS);
  c.hline(0, c.width - 1, 166 - RISE, GRASS_D);
  tufts(
    c,
    63,
    { left: 0, top: 167 - RISE, right: c.width - 1, bottom: NATIVE.height - 1 },
    GRASS,
    [GRASS_L, GRASS_D],
    120,
  );
  school(c);
  hopscotch(c);
  playStructure(c);
  return c;
}

/**
 * The four children, logical px: [asset id, x, y, scale], left to right. Casey and the friend
 * stand on native row 92, the tower's feet row, and Ada and Sam one native row in front, so
 * every foot ends by canvas row 282, 2 or more above the notched phone's 105.22 strip with the
 * canvas held at its bottom.
 */
const FRIENDS_X = 648;
const FRIENDS_FEET = 315 - RISE * 3;
export const SCHOOLYARD_FIGURES = [
  ["story-schoolyard-casey", FRIENDS_X, FRIENDS_FEET - 55, 1],
  ["story-schoolyard-ada", FRIENDS_X + 24, FRIENDS_FEET + 3 - 54, 1],
  ["story-schoolyard-sam", FRIENDS_X + 51, FRIENDS_FEET + 3 - 56, 1],
  ["story-schoolyard-friend", FRIENDS_X + 73, FRIENDS_FEET - 54, 1],
] as const;

/** The school's door and the play structure beside it, from the finial down. */
const YARD_SUBJECT = {
  left: DOOR_BOX.left - 6,
  top: TOWER.roof - FINIAL,
  right: SLIDE_END + 2,
  bottom: TOWER.feet + 3,
};

export const SCHOOLYARD: PixelScene = {
  id: "story-schoolyard",
  base: "base-schoolyard",
  width: NATIVE.width,
  draw: schoolyard,
  subject: subjectOf(YARD_SUBJECT),
};

export const SCHOOLYARD_FRIENDS: PixelScene = {
  ...SCHOOLYARD,
  id: "story-schoolyard-friends",
  // The play structure from its roof down and the four children beside its slide, down to Ada's
  // and Sam's feet. The finial above the roof stays in view: the box's centre holds the camera
  // at the canvas bottom on the notched phone, so the view starts at row 180, above the finial.
  subject: {
    ...subjectOf({ ...YARD_SUBJECT, left: BARS_LEFT - 4, top: TOWER.roof - ROOF_RISE }),
    right: FRIENDS_X + 73 + 30 + 6,
    bottom: FRIENDS_FEET + 3,
  },
};
