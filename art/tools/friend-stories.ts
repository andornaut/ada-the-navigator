// The lasting changes of the friends' stories (art/friend-stories.md): each is one model of
// connected solids in view space (the projection's x, y and up z), drawn by the friendly object
// producer (art/tools/friendly.ts) into its galaxy's manifest.
import { type FriendlyObject, GATE_RIM, glow, mat, WORLD_UNIT } from "./friendly-models.ts";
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

// ------------------------------------------------------------------ Whirlpool

const ECHO = {
  stone: mat("#4f8f9c", "#2f6875", "#1f4a56"),
  foot: mat("#3a7480", "#24525e", "#183b45"),
  groove: flat("#102f38"),
  lit: flat("#fff0b0"),
  heart: flat("#ffb347"),
} as const;

// The Echo Stone: a rounded standing stone on a boulder foot, its face carved with one
// groove winding out from a hollow, like a sound spreading. Lit, the groove and the hollow glow.
function echoStone(lit: boolean): Mesh {
  const mesh: Mesh = [];
  const slab = (
    rings: readonly (readonly [z: number, half: number, deep: number, shift: number])[],
    tones: Tones,
    sides: number,
  ) =>
    meshLoft(
      mesh,
      rings.map(([z, half, deep, shift]) =>
        Array.from({ length: sides }, (_, i): Point => {
          const a = rad((360 * (i + 0.5)) / sides);
          return add(
            mul(RIGHT, shift + half * Math.cos(a)),
            mul(unit([1, 1, 0]), deep * Math.sin(a)),
            [0, 0, z],
          );
        }),
      ),
      tones,
    );
  slab(
    [
      [-20, 7, 6, 2],
      [-10, 21, 17, 1],
      [0, 27, 22, 0],
      [7, 22, 18, 0],
    ],
    ECHO.foot,
    9,
  );
  slab(
    [
      [3, 19, 13, 0],
      [18, 24, 15, 0],
      [40, 26, 15, 0],
      [58, 23, 14, 1],
      [70, 15, 10, 3],
      [76, 6, 5, 4],
    ],
    ECHO.stone,
    12,
  );
  // The carving: one groove winding out from a hollow, on the side toward the viewer.
  const centre = add([0, 0, 37], mul(VIEW, 40));
  const groove = lit ? ECHO.lit : ECHO.groove;
  const [steps, turns] = [60, 2.4];
  const wind = (i: number, across: number) => {
    const t = i / steps;
    const [r, a] = [6.5 + 13.5 * t + across * (2.1 - 1.1 * t), rad(200 - 360 * turns * t)];
    return add(centre, onScreen(r * Math.cos(a), r * Math.sin(a)));
  };
  for (let i = 0; i < steps; i++) {
    meshFace(mesh, [wind(i, -1), wind(i + 1, -1), wind(i + 1, 1), wind(i, 1)], VIEW, groove);
  }
  const hollow = Array.from({ length: 24 }, (_, i) =>
    add(centre, onScreen(4.2 * Math.cos(rad(i * 15)), 4.2 * Math.sin(rad(i * 15)), 1)),
  );
  meshFace(mesh, hollow, VIEW, lit ? ECHO.heart : ECHO.groove);
  // Two small stones about its foot.
  for (const [x, up, r] of [
    [-31, -4, 6],
    [30, -9, 4.5],
  ] as const) {
    meshBall(mesh, onScreen(x, up, 6), [r, r, r * 0.8], ECHO.foot, { sides: 7, bands: 4 });
  }
  return mesh;
}

// ------------------------------------------------------------------ Needle

const RIBBON = {
  loop: [flat("#f08cae"), flat("#d4668e")],
  tail: [flat("#e0769c"), flat("#b84f78")],
  knot: flat("#a8446c"),
} as const;

// A rose bow facing the viewer at `centre`: two loops and a knot over two tails, `long` long, that
// fall a little to either side and end in a notch.
function bow(mesh: Mesh, centre: Point, k: number, long: number): void {
  const at = (x: number, up: number, depth: number) => add(centre, onScreen(x * k, up * k, depth));
  const face = (points: readonly (readonly [number, number])[], depth: number, tones: Tones) =>
    meshFace(
      mesh,
      points.map(([x, up]) => at(x, up, depth)),
      VIEW,
      tones,
    );
  for (const s of [1, -1]) {
    // A tail is a run of strips, in turn lit and shaded as the cloth waves.
    const line = [0, 0.34, 0.68, 1].map((t, i) => {
      const middle = s * (1 + 5.5 * t + (i % 2 ? 1.6 : -0.6));
      return [middle, -long * t, 2 + 1.2 * t] as const;
    });
    for (let i = 0; i < 3; i++) {
      const [x0, y0, w0] = line[i]!;
      const [x1, y1, w1] = line[i + 1]!;
      const tones = RIBBON.tail[i % 2]!;
      if (i < 2) {
        face(
          [
            [x0 - w0, y0],
            [x0 + w0, y0],
            [x1 + w1, y1],
            [x1 - w1, y1],
          ],
          s,
          tones,
        );
      } else {
        face(
          [
            [x0 - w0, y0],
            [x0, y0],
            [x1, y1 + 3.4],
            [x1 - w1, y1],
          ],
          s,
          tones,
        );
        face(
          [
            [x0, y0],
            [x0 + w0, y0],
            [x1 + w1, y1],
            [x1, y1 + 3.4],
          ],
          s,
          tones,
        );
      }
    }
    face(
      [
        [0, 0],
        [s * 5, 5],
        [s * 10.5, 5.4],
        [s * 12, 1],
      ],
      3,
      RIBBON.loop[0],
    );
    face(
      [
        [0, 0],
        [s * 12, 1],
        [s * 10.5, -4],
        [s * 5, -3.4],
      ],
      3,
      RIBBON.loop[1],
    );
  }
  face(
    [
      [-2.6, 2.6],
      [2.6, 2.6],
      [3, -2.6],
      [-3, -2.6],
    ],
    4,
    RIBBON.knot,
  );
}

// The ribbons of one ring gate, in the gate's model units (display px): a bow on each side collar
// and a larger one under the rim. All hang outside the opening.
export function gateRibbons(axisDegrees: number): Mesh {
  const mesh: Mesh = [];
  const side: Point = [-Math.sin(rad(axisDegrees)), Math.cos(rad(axisDegrees)), 0];
  const rim = GATE_RIM.outer * WORLD_UNIT;
  for (const s of [1, -1]) bow(mesh, add(mul(side, s * (rim + 12)), [0, 0, -4]), 0.8, 27);
  bow(mesh, [0, 0, -rim - 1], 1, 25);
  return mesh;
}

// ------------------------------------------------------------------ Andromeda

const LAST = {
  body: mat("#e6d3ac", "#bda680", "#94805f"),
  trim: mat("#4a4a6e", "#343552", "#24253c"),
  patch: mat("#c98d5e", "#a06c45", "#7a5033"),
  lamp: glow("#ffc43d"),
  window: flat("#ffe9a0"),
  door: flat("#34376f"),
} as const;

// The Last Lamp: a small, old guide beacon that is also a home. A worn, wide tower with a door, a
// lit window and a copper patch, on a railed float, under a small lamp and a pointed roof.
function lastLamp(): Mesh {
  const mesh: Mesh = [];
  const tube = (z0: number, z1: number, r0: number, r1: number, tones: Tones, sides = 36) =>
    meshTube(mesh, [0, 0, z0], [0, 0, z1], r0, r1, tones, sides);
  tube(-16, 0, 4, 12, LAST.trim);
  tube(0, 5, 23, 23, LAST.body, 44);
  tube(5, 27, 13.5, 10, LAST.body);
  tube(12, 15.5, 12.9, 12.4, LAST.patch);
  tube(27, 30, 13.5, 13.5, LAST.trim);
  tube(30, 40, 7.5, 7.5, LAST.lamp, 24);
  tube(40, 51, 12, 1.2, LAST.trim, 24);
  meshBall(mesh, [0, 0, 52], [2, 2, 2], LAST.patch, { sides: 12, bands: 6 });
  // The door and the window, on the tower's side toward the viewer.
  const wall = (x: number, up: number): Point => add([0, 0, 16], onScreen(x, up), mul(VIEW, 16));
  const panel = (points: readonly (readonly [number, number])[], tones: Tones) =>
    meshFace(
      mesh,
      points.map(([x, up]) => wall(x, up)),
      VIEW,
      tones,
    );
  panel(
    [
      [-7, -11.5],
      [-1, -13],
      [-1, -3],
      [-2.6, -0.6],
      [-5.6, 0],
      [-7, -1.8],
    ],
    LAST.door,
  );
  panel(
    [
      [2.6, -4],
      [7.2, -2.8],
      [7.2, 2.2],
      [2.6, 1],
    ],
    LAST.window,
  );
  return mesh;
}

// ------------------------------------------------------------------ Phantom

const BALL = { red: mat("#e23a3f", "#b8262f", "#8a1a26"), band: flat("#fff0d8") } as const;
const PLAY = {
  slab: mat("#d8cbe6", "#a596bf", "#7c6c98"),
  under: mat("#8f7fac", "#6a5b86", "#4d4166"),
  orchid: mat("#f0a0e0", "#c870ba", "#98508e"),
  violet: mat("#b8a8f4", "#8c7ad2", "#6856a6"),
  eye: flat("#181425"),
  shine: flat("#ffffff"),
} as const;

// Admiral Archie's ball: red, with one cream band across it.
function redBall(mesh: Mesh, centre: Point, r: number, turn = 0): void {
  meshBall(mesh, centre, [r, r, r], BALL.red, { sides: 28, bands: 14 });
  // The band lies on the side toward the viewer, a strip bowed with the ball.
  const point = (x: number, y: number): Point => {
    const [c, s] = [Math.cos(rad(turn)), Math.sin(rad(turn))];
    const depth = Math.sqrt(Math.max(0, 1 - x * x - y * y)) * r + 0.3;
    return add(centre, onScreen((x * c - y * s) * r, (x * s + y * c) * r, depth));
  };
  const bow = (x: number, offset: number) => offset + 0.22 * (1 - x * x);
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const [x0, x1] = [i, i + 1].map((k) => -0.93 + (1.86 * k) / steps) as [number, number];
    const thin = (x: number) => 0.19 * Math.sqrt(1 - x * x) + 0.02;
    meshFace(
      mesh,
      [
        point(x0, bow(x0, -0.1) - thin(x0)),
        point(x1, bow(x1, -0.1) - thin(x1)),
        point(x1, bow(x1, -0.1) + thin(x1)),
        point(x0, bow(x0, -0.1) + thin(x0)),
      ],
      VIEW,
      BALL.band,
    );
  }
}

// A small Blurb standing at `foot`: a drop of goo on three drips, looking to `look` along the
// screen, `stretch` tall for its volume.
function blurb(mesh: Mesh, foot: Point, look: number, stretch: number, tones: Tones): void {
  const [wide, tall] = [10 / Math.sqrt(stretch), 10.5 * stretch];
  for (const x of [-6.5, 0, 6.5]) {
    const near = x === 0 ? 5 : 1;
    const drip = add(foot, onScreen(x / Math.sqrt(stretch), 1.5, near));
    meshBall(mesh, drip, [3.4, 3.4, 3], tones, { sides: 14, bands: 8 });
  }
  const middle = add(foot, [0, 0, tall * 0.95]);
  meshBall(mesh, middle, [wide, wide, tall], tones, { sides: 32, bands: 18 });
  for (const s of [1, -1]) {
    const eye = add(middle, onScreen(look * 2.6 + s * 3.1, 1.6, 14));
    const oval = (cx: number, cy: number, rx: number, ry: number, depth: number, t: Tones) =>
      meshFace(
        mesh,
        Array.from({ length: 14 }, (_, i) => {
          const a = (2 * Math.PI * i) / 14;
          return add(eye, onScreen(cx + rx * Math.cos(a), cy + ry * Math.sin(a), depth));
        }),
        VIEW,
        t,
      );
    oval(0, 0, 1.35, 2.1, 0, PLAY.eye);
    oval(-0.4, 0.8, 0.5, 0.6, 0.5, PLAY.shine);
  }
}

export const BALL_GAME_FRAMES = 12;
// Two small Blurbs toss the red ball to and fro on a pale slab. Frame `index` of the loop: the ball
// leaves the left Blurb in frame 0 and the right one in frame 6, and each stretches as it throws
// and squashes as it catches.
function ballGame(index: number): Mesh {
  const mesh: Mesh = [];
  const half = BALL_GAME_FRAMES / 2;
  const slab = (r: number) =>
    Array.from({ length: 6 }, (_, i): Point => {
      const a = rad(60 * i + 30);
      return add(mul(RIGHT, r * Math.cos(a) * 1.15), mul(unit([1, 1, 0]), r * Math.sin(a) * 0.92));
    });
  const lift = (points: readonly Point[], z: number) => points.map((p) => add(p, [0, 0, z]));
  meshLoft(mesh, [lift(slab(34), -5), lift(slab(34), 0)], PLAY.slab);
  meshLoft(mesh, [lift(slab(9), -20), lift(slab(29), -5)], PLAY.under);
  const back = index >= half;
  const t = (index % half) / half;
  // How each Blurb stands: tall just after its throw, squat as the ball lands on it.
  const pose = (since: number) => [1.18, 1.08, 1, 1, 1, 0.98, 0.86, 1, 1, 1, 1, 0.94][since]!;
  const turn = (start: number) => (index - start + BALL_GAME_FRAMES) % BALL_GAME_FRAMES;
  // The right Blurb's throw comes half a loop after the left one's.
  const side = 22;
  const left = pose((turn(0) % half) + (back ? 6 : 0));
  const right = pose((turn(half) % half) + (back ? 0 : 6));
  blurb(mesh, mul(RIGHT, -side), 1, left, PLAY.orchid);
  blurb(mesh, mul(RIGHT, side), -1, right, PLAY.violet);
  const from = back ? 1 : -1;
  const x = from * (side - 1) * (1 - 2 * t);
  const height = 25 + 26 * 4 * t * (1 - t);
  redBall(mesh, add(mul(RIGHT, x), [0, 0, height]), 5.2, -from * -360 * t);
  return mesh;
}
const ballPickup = (): Mesh => {
  const mesh: Mesh = [];
  redBall(mesh, [0, 0, 0], 8, -20);
  return mesh;
};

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
    {
      ...place,
      key: "friendEchoStone",
      name: "Echo Stone",
      manifest: "whirlpool",
      fit: [84, 112],
      frames: (["dark", "lit"] as const).map((state) => ({
        id: `friend-echo-stone-${state}`,
        title: `Echo Stone ${state}`,
        mesh: echoStone(state === "lit"),
        row: { state },
      })),
      row: { facing: "fixed", story: "whirlpool" },
    },
    {
      ...place,
      key: "friendLastLamp",
      name: "Last Lamp",
      manifest: "andromeda",
      fit: [50, 70],
      frames: [{ id: "friend-last-lamp", title: "Last Lamp", mesh: lastLamp() }],
      row: { facing: "fixed", story: "andromeda" },
    },
    {
      ...place,
      key: "friendBall",
      name: "The Admiral's ball",
      manifest: "phantom",
      pivot: "centre",
      fit: [14, 14],
      frames: [{ id: "friend-ball", title: "The Admiral's ball", mesh: ballPickup() }],
      row: { facing: "front", story: "phantom" },
    },
    {
      ...place,
      key: "friendBallGame",
      name: "Blurbs' ball game",
      manifest: "phantom",
      fit: [92, 78],
      frames: Array.from({ length: BALL_GAME_FRAMES }, (_, index) => ({
        id: `friend-ball-game-${index}`,
        title: `Blurbs' ball game ${index}`,
        mesh: ballGame(index),
        row: { index },
      })),
      row: { facing: "fixed", frameMs: 90, story: "phantom" },
    },
  ];
}
