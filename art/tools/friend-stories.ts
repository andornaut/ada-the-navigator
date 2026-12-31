// The lasting changes of the friends' stories (art/friend-stories.md): each is one model of
// connected solids in view space (the projection's x, y and up z), drawn by the friendly object
// producer (art/tools/friendly.ts) into its galaxy's manifest.
import { type FriendlyObject, mat } from "./friendly-models.ts";
import type { Point } from "./projection.ts";
import { type Mesh, meshBall, meshFace, meshLoft, meshTube, type Tones } from "./solid.ts";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const add = (...points: readonly Point[]): Point => [
  points.reduce((sum, p) => sum + p[0], 0),
  points.reduce((sum, p) => sum + p[1], 0),
  points.reduce((sum, p) => sum + p[2], 0),
];
const mul = (a: Point, k: number): Point => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Point): Point => mul(a, 1 / Math.hypot(...a));
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// Toward the viewer, screen right and screen up, in view space.
const VIEW = unit([1, 1, 1]);
const RIGHT = unit([1, -1, 0]);
const SCREEN_UP = cross(RIGHT, VIEW);
const onScreen = (x: number, up: number, depth = 0): Point =>
  add(mul(RIGHT, x), mul(SCREEN_UP, up), mul(VIEW, depth));
const flat = (colour: string): Tones => [colour, colour, colour];

// ------------------------------------------------------------------ Sunflower

const FLOWER = {
  front: [flat("#ffc83a"), flat("#f2a51f")],
  back: [flat("#d98a14"), flat("#b8700f")],
  seed: mat("#6a4630", "#4b3020", "#35211a"),
  heart: flat("#8a5f3c"),
  seedling: flat("#a87848"),
  rim: flat("#5a3a26"),
  stem: mat("#7fa653", "#5f8640", "#456630"),
  leaf: [flat("#7fa653"), flat("#5f8640")],
  bowl: mat("#fff4d6", "#d9c69c", "#b09a6c"),
  soil: mat("#6a4630", "#4b3020", "#35211a"),
} as const;

// A pointed blade from `root` to `tip` in two halves about its midrib, `half` wide each side at
// `belly` of its length and lifted `fold` toward `out` there.
function blade(
  mesh: Mesh,
  root: Point,
  tip: Point,
  half: number,
  belly: number,
  out: Point,
  fold: number,
  [lit, shaded]: readonly [Tones, Tones],
): void {
  const length = add(tip, mul(root, -1));
  const side = unit(cross(out, length));
  const rib = (t: number, lift: number) => add(root, mul(length, t), mul(out, lift));
  for (const s of [1, -1]) {
    const edge = [
      [0, 0.45],
      [belly * 0.55, 0.88],
      [belly, 1],
      [(1 + belly) / 2, 0.68],
    ].map(([t, w]) => add(rib(t!, 0), mul(side, s * half * w!)));
    // Each half is a fan of flat facets on the midrib.
    const spine = [0, belly * 0.55, belly, (1 + belly) / 2, 1].map((t, i) =>
      rib(t, i === 4 ? 0 : fold),
    );
    const tones = s > 0 ? lit : shaded;
    for (let i = 0; i < 3; i++) {
      meshFace(mesh, [spine[i]!, edge[i]!, edge[i + 1]!, spine[i + 1]!], out, tones);
    }
    meshFace(mesh, [spine[3]!, edge[3]!, spine[4]!], out, tones);
  }
}

// Clover's sunflower: one great flower face on a tall curving stem with two leaves, rooted in a
// cream planter bowl. The model's origin is the bowl's rim.
function giantSunflower(): Mesh {
  const mesh: Mesh = [];
  meshTube(mesh, [0, 0, -22], [0, 0, 0], 13, 27, FLOWER.bowl, 40);
  meshTube(mesh, [0, 0, -30], [0, 0, -22], 5, 13, FLOWER.seed, 24);
  meshTube(mesh, [0, 0, 0], [0, 0, 4], 28.5, 28.5, FLOWER.bowl, 40);
  meshBall(mesh, [0, 0, 2], [23, 23, 9], FLOWER.soil, { sides: 40, bands: 16 });
  // The stem's centre line on the screen, by height share.
  const top = 128;
  const bend = (t: number) => -13 * Math.sin(Math.PI * t) * (1 - 0.25 * t);
  const spine = (t: number): Point => add(mul(RIGHT, bend(t)), [0, 0, 6 + top * t]);
  meshLoft(
    mesh,
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const radius = 6.4 - 1.6 * t;
      return Array.from({ length: 16 }, (_, k): Point => {
        const a = rad((360 * k) / 16);
        return add(spine(t), [radius * Math.cos(a), radius * Math.sin(a), 0]);
      });
    }),
    FLOWER.stem,
    "curved",
  );
  for (const [t, x, up, lit] of [
    [0.3, 50, 18, true],
    [0.44, -46, 22, false],
  ] as const) {
    const root = add(spine(t), mul(VIEW, 5));
    const pair = lit ? FLOWER.leaf : ([FLOWER.leaf[1], FLOWER.leaf[0]] as const);
    blade(mesh, root, add(root, onScreen(x, up)), 13, 0.42, VIEW, 2, pair);
  }
  // The face looks at the viewer, turned a little to the left and up.
  const centre = add(spine(1), mul(VIEW, 14), [0, 0, 8]);
  const out = unit(add(VIEW, mul(RIGHT, -0.2), mul(SCREEN_UP, 0.12)));
  const across = unit(cross(SCREEN_UP, out));
  const up = cross(out, across);
  const at = (radius: number, degrees: number, depth: number) =>
    add(
      centre,
      mul(across, radius * Math.cos(rad(degrees))),
      mul(up, radius * Math.sin(rad(degrees))),
      mul(out, depth),
    );
  for (const [reach, turn, depth, tones] of [
    [57, 11.25, 0, FLOWER.back],
    [53, 0, 3, FLOWER.front],
  ] as const) {
    for (let i = 0; i < 16; i++) {
      const a = turn + i * 22.5;
      // The half that turns to the upper left light is the lit one.
      const lit = Math.cos(rad(a + 90 - 135)) > 0;
      const pair = lit ? tones : ([tones[1], tones[0]] as const);
      blade(mesh, at(18, a, depth), at(reach, a, depth), 8.6, 0.45, out, 1.5, pair);
    }
  }
  meshTube(mesh, at(0, 0, -5), at(0, 0, 8), 24, 24, FLOWER.rim, 40);
  meshTube(mesh, at(0, 0, 8), at(0, 0, 11), 16.5, 16.5, FLOWER.heart, 32);
  // Seeds round the rim between the heart and the petals.
  for (let i = 0; i < 18; i++)
    meshBall(mesh, at(20.6, i * 20, 8), [1.6, 1.6, 1.6], FLOWER.seedling);
  return mesh;
}

export function friendStoryObjects(): FriendlyObject[] {
  const place = { sheet: "beacons", pivot: "ground" } as const;
  return [
    {
      ...place,
      key: "friendSunflower",
      name: "Clover's sunflower",
      manifest: "sunflower",
      fit: [120, 196],
      frames: [{ id: "friend-sunflower", title: "Clover's sunflower", mesh: giantSunflower() }],
      row: { facing: "fixed", story: "sunflower" },
    },
  ];
}
