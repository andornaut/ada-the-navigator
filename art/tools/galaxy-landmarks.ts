// Galaxy landmarks (art/landmarks.md): each galaxy's two landmark kinds of its own, beside the
// shared nebula, wreck and beacon. Each is one model of connected solids in view space (the
// projection's x, y and up z), drawn by the friendly object producer (art/tools/friendly.ts) in
// its galaxy's field tones with lavender pointOfInterest accents, into its galaxy's manifest.
import { glow, mat, type FriendlyObject } from "./friendly-models.ts";
import type { Point } from "./projection.ts";
import {
  type Mesh,
  meshBall,
  meshBlock,
  meshDome,
  meshHoop,
  meshLoft,
  meshPlace,
  meshSpiral,
  meshTube,
  meshCapped,
  type Tones,
} from "./solid.ts";

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const polar = (radius: number, degrees: number): [number, number] => [
  radius * Math.cos(rad(degrees)),
  radius * Math.sin(rad(degrees)),
];
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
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

// ------------------------------------------------------------------ palettes

// The pointOfInterest lavender, its shade and a lit lavender for glints.
const LAVENDER = mat("#c4afcc", "#9a86a6", "#7a6886");
const GLINT = mat("#f0ddf8", "#c4afcc", "#8f7c9c");
const HOLLOW = mat("#2e2533", "#241d29", "#1b1620");

const SUNFLOWER = {
  spore: mat("#f6c64a", "#d9a12c", "#ad7a1d"),
  tuft: mat("#fff4d6", "#e8d9b0", "#c4b48a"),
  stone: mat("#e7a35a", "#c27a3c", "#94592b"),
  glow: glow("#fff0b0"),
};
const WHIRLPOOL = {
  ice: mat("#f2f8f6", "#c9dedb", "#9dbcbc"),
  tail: mat("#6fbdb6", "#4a9a98", "#2f7579"),
  tailCore: mat("#b8e6dc", "#8fcfc6", "#64aaa6"),
  dust: mat("#5f8e88", "#4b7570", "#385a58"),
  eye: mat("#2a6676", "#1c4a57", "#123842"),
};
const NEEDLE = {
  stone: mat("#b3a68c", "#8f8370", "#6c6253"),
  quartz: mat("#f6f1e6", "#d4cab6", "#a99d86"),
};
const ANDROMEDA = {
  cloud: mat("#e7e8f6", "#c4c7e0", "#a2a6c6"),
  star: mat("#fff3c4", "#ffd970", "#e0b24a"),
  moon: mat("#c9cbd9", "#9397b0", "#6f7390"),
  crater: mat("#a7aac0", "#8d91aa", "#757993"),
};
const CARTWHEEL = {
  rock: mat("#a27e6f", "#806154", "#5e463d"),
  beam: mat("#6b7488", "#535a6c", "#3d4251"),
  rind: mat("#e6d6c8", "#c7b2a2", "#a08878"),
};
const PHANTOM = {
  light: mat("#f8f3fc", "#ddd0e6", "#b9a8c6"),
  halo: mat("#d6c6e0", "#b19fc0", "#8e7ca0"),
  faded: mat("#a596b0", "#8f7f9c", "#7a6b88"),
  haloFaded: mat("#7f7089", "#71637b", "#65586e"),
  shell: mat("#ece4f4", "#c3b4d4", "#9886ae"),
};

// ------------------------------------------------------------------ shared solids

// A crystal of two pyramids on a square girdle about `axis`, `radius` across and `up` and `down`
// long either side of `centre`.
function crystal(
  mesh: Mesh,
  centre: Point,
  axis: Point,
  radius: number,
  up: number,
  down: number,
  tones: Tones,
  turn = 0,
): void {
  const a = unit(axis);
  const e1 = unit(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const e2 = cross(a, e1);
  const girdle = [0, 1, 2, 3].map((i) => {
    const [c, s] = polar(radius, 45 + turn + 90 * i);
    return add(centre, add(mul(e1, c), mul(e2, s)));
  });
  const tip = (length: number) =>
    girdle.map((p) => add(add(centre, mul(a, length)), mul(add(p, mul(centre, -1)), 0.02)));
  meshLoft(mesh, [girdle, tip(up)], tones);
  meshLoft(mesh, [girdle, tip(-down)], tones);
}

// A faceted rock: a loft of turned and shifted ellipses, each `sides` cornered. `rings` gives
// each section's height, radii, shift and turn.
function rock(
  mesh: Mesh,
  rings: readonly (readonly [
    z: number,
    rx: number,
    ry: number,
    dx: number,
    dy: number,
    turn: number,
  ])[],
  tones: Tones,
  sides = 9,
): void {
  meshLoft(
    mesh,
    rings.map(([z, rx, ry, dx, dy, turn]) =>
      Array.from({ length: sides }, (_, i): Point => {
        const a = rad(turn + (360 * i) / sides);
        return [dx + rx * Math.cos(a), dy + ry * Math.sin(a), z];
      }),
    ),
    tones,
  );
}

// A ring of `count` carved blocks about `axis`, each `gap` degrees short of its neighbour.
function blockRing(
  mesh: Mesh,
  centre: Point,
  axis: Point,
  outer: number,
  inner: number,
  thick: number,
  count: number,
  gap: number,
  tones: (index: number) => Tones,
  shift: (index: number) => Point = () => [0, 0, 0],
): void {
  const ax = unit(axis);
  const e1 = unit(cross(ax, Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const e2 = cross(ax, e1);
  const at = (degrees: number, radius: number, side: number, offset: Point) => {
    const [c, s] = polar(radius, degrees);
    return add(add(add(centre, offset), add(mul(e1, c), mul(e2, s))), mul(ax, (side * thick) / 2));
  };
  for (let i = 0; i < count; i++) {
    const step = 360 / count;
    const [a0, a1] = [i * step + gap / 2 + 90, (i + 1) * step - gap / 2 + 90];
    const offset = shift(i);
    const sections = [a0, (a0 + a1) / 2, a1].map((a) => [
      at(a, inner, -1, offset),
      at(a, outer, -1, offset),
      at(a, outer, 1, offset),
      at(a, inner, 1, offset),
    ]);
    meshLoft(mesh, sections, tones(i));
  }
}

// ------------------------------------------------------------------ Sunflower

// Seed cloud: a drift of golden spores in clumps along a gentle curve, each large spore with a
// cream tuft, and three lavender spores among them.
function seedCloud(): Mesh {
  const mesh: Mesh = [];
  // [x along the drift, y across, z, radius, lavender]
  const spores: readonly (readonly [number, number, number, number, boolean?])[] = [
    [-62, 4, 10, 6],
    [-52, -2, 16, 4],
    [-44, 6, 4, 5],
    [-30, -4, 12, 9],
    [-22, 4, 20, 6],
    [-18, -8, 4, 6, true],
    [-8, 2, 10, 11],
    [4, -6, 18, 7],
    [8, 8, 4, 8],
    [16, -2, 26, 5, true],
    [22, 2, 12, 10],
    [34, -6, 20, 6],
    [36, 8, 6, 7],
    [48, 0, 14, 5],
    [58, -4, 24, 4, true],
    [64, 6, 8, 4],
    [74, -2, 18, 3],
  ];
  for (const [u, v, z, r, lavender] of spores) {
    const centre = add(add(mul(RIGHT, u), mul([1, 1, 0], v / Math.SQRT2)), [0, 0, z + u * 0.18]);
    meshBall(mesh, centre, [r, r, r], lavender ? LAVENDER : SUNFLOWER.spore, {
      sides: 16,
      bands: 8,
    });
    if (r >= 7 && !lavender) {
      meshDome(mesh, add(centre, [0, 0, r * 0.72]), r * 0.42, SUNFLOWER.tuft, {
        sides: 12,
        bands: 3,
      });
    }
  }
  return mesh;
}

// Sunstone: a faceted warm boulder split by a glowing seam, with lavender crystals at its foot.
function sunstone(): Mesh {
  const mesh: Mesh = [];
  rock(
    mesh,
    [
      [-20, 20, 17, 0, 0, 10],
      [-10, 30, 26, 1, -1, 25],
      [4, 32, 28, 0, 1, 5],
      [16, 26, 23, -2, 2, 30],
      [26, 15, 13, -3, 1, 15],
      [31, 5, 4, -3, 0, 0],
    ],
    SUNFLOWER.stone,
    10,
  );
  // The glowing seam: two thick bands across the face toward the viewer.
  const seam = (a: Point, b: Point, width: number) =>
    meshTube(mesh, a, b, width, width, SUNFLOWER.glow, 8);
  seam([24, 10, 14], [27, -3, 4], 2.2);
  seam([27, -3, 4], [22, -16, -6], 2.2);
  seam([16, 21, 10], [24, 10, 14], 1.8);
  crystal(mesh, [-6, 4, 26], [-0.25, 0.1, 1], 4.2, 13, 3, LAVENDER);
  crystal(mesh, [-1, 12, 24], [0.2, 0.5, 1], 3.2, 9, 3, LAVENDER, 20);
  crystal(mesh, [-12, -2, 24], [-0.6, -0.2, 1], 2.8, 8, 3, LAVENDER, 35);
  return mesh;
}

// ------------------------------------------------------------------ Whirlpool

// Ice comet: a pale ice nucleus tumbling ahead of a long teal tail, with a lighter core stream
// and lavender ice chips shed along it.
function iceComet(): Mesh {
  const mesh: Mesh = [];
  // The tail streams away up and to screen right of the nucleus.
  const back = unit(add(mul(RIGHT, 1), mul(SCREEN_UP, 0.32)));
  const head: Point = [0, 0, 0];
  // The tail swells behind the nucleus and tapers away; its lighter core stream lies on the
  // side toward the viewer.
  const e1 = unit(cross(VIEW, back));
  const e2 = unit(cross(back, e1));
  const plume = (
    rows: readonly (readonly [along: number, width: number, depth: number, lift: number])[],
    shift: Point,
    tones: Tones,
  ) =>
    meshLoft(
      mesh,
      rows.map(([k, r, d, lift]) =>
        Array.from({ length: 14 }, (_, i): Point => {
          const [c, s] = polar(1, (360 * i) / 14);
          return add(
            add(add(head, shift), mul(back, k)),
            add(mul(e1, r * c + lift), mul(e2, d * s)),
          );
        }),
      ),
      tones,
    );
  plume(
    [
      [2, 12, 8, 0],
      [30, 21, 7, 2],
      [80, 27, 6, 7],
      [130, 21, 5, 13],
      [176, 2, 1, 20],
    ],
    [0, 0, 0],
    WHIRLPOOL.tail,
  );
  plume(
    [
      [4, 7, 4, 0],
      [40, 10, 3, 2],
      [90, 8, 2, 6],
      [134, 0.6, 0.6, 10],
    ],
    mul(e2, 7),
    WHIRLPOOL.tailCore,
  );
  rock(
    mesh,
    [
      [-17, 10, 9, 4, 4, 0],
      [-9, 18, 16, 5, 4, 20],
      [3, 20, 18, 4, 5, 40],
      [13, 16, 14, 3, 4, 10],
      [20, 7, 7, 3, 5, 30],
    ],
    WHIRLPOOL.ice,
    8,
  );
  for (const [k, lift, r] of [
    [52, -26, 4],
    [100, 32, 3.4],
    [150, -22, 3],
  ] as const) {
    crystal(
      mesh,
      add(add(head, mul(back, k)), mul(SCREEN_UP, lift)),
      VIEW,
      r,
      r * 1.8,
      r * 1.8,
      GLINT,
      15,
    );
  }
  return mesh;
}

// Eddy: three arms of glittering dust wind into a dark eye on a shallow funnel. `turn` turns the
// whole vortex about its axis; `glitter` picks which glints are lit.
function eddy(turn: number): Mesh {
  const mesh: Mesh = [];
  const sweep = 260;
  const radius = (t: number) => 9 + (58 * t) / sweep;
  const width = (t: number) => 9 - (5 * t) / sweep;
  const top = (t: number) => -5 + (5 * t) / sweep;
  for (let i = 0; i < 3; i++) {
    const start = turn + i * 120;
    meshSpiral(
      mesh,
      start,
      0,
      sweep,
      { radius, width, top, bottom: (t) => top(t) - 2.5 },
      WHIRLPOOL.dust,
      8,
    );
    // Glints ride the arms; the outermost is lavender.
    for (const [t, tones] of [
      [70, GLINT],
      [150, GLINT],
      [230, LAVENDER],
    ] as const) {
      const [x, y] = polar(radius(t), start + t);
      crystal(mesh, [x, y, top(t) + 3.4], [0, 0, 1], 3.4, 6, 3.4, tones, start + t);
    }
  }
  meshTube(mesh, [0, 0, -9], [0, 0, -3], 6.5, 8.5, WHIRLPOOL.eye, 20);
  return mesh;
}

// ------------------------------------------------------------------ Needle

// Old gate: a ring of carved stone blocks on edge, one block slipped from its place and three
// carrying lavender carved inlays.
function oldGate(): Mesh {
  const mesh: Mesh = [];
  const axis: Point = unit([1, 0.35, 0]);
  const [outer, inner, thick] = [46, 33, 12];
  blockRing(
    mesh,
    [0, 0, 0],
    axis,
    outer,
    inner,
    thick,
    11,
    3,
    () => NEEDLE.stone,
    (i) => (i === 7 ? [0, 0, -5] : [0, 0, 0]),
  );
  // Carved inlays on the face toward the viewer.
  const ax = axis;
  const e1 = unit(cross(ax, [0, 0, 1]));
  const e2 = cross(ax, e1);
  for (const a of [90, 90 + (360 / 11) * 4, 90 - (360 / 11) * 4]) {
    const [c, s] = polar((outer + inner) / 2, a + 360 / 22);
    const centre = add(add(mul(e1, c), mul(e2, s)), mul(ax, thick / 2));
    const radial = unit(add(mul(e1, c), mul(e2, s)));
    meshBlock(mesh, centre, [radial, cross(ax, radial), ax], [3.4, 2.6, 0.9], LAVENDER);
  }
  return mesh;
}

// Spire: one tall thin six-sided crystal standing on a short point, its lit tip lavender, with
// two small crystals at its foot.
function spire(): Mesh {
  const mesh: Mesh = [];
  const hex = (r: number, z: number, dx = 0, dy = 0) =>
    Array.from({ length: 6 }, (_, i): Point => {
      const [x, y] = polar(r, 15 + 60 * i);
      return [dx + x, dy + y, z];
    });
  rock(
    mesh,
    [
      [-22, 9, 8, 0, 0, 0],
      [-14, 17, 15, 1, 1, 20],
      [-6, 15, 13, 0, 2, 5],
      [-1, 8, 7, -1, 1, 25],
    ],
    NEEDLE.stone,
    8,
  );
  meshLoft(mesh, [hex(8.6, -8), hex(9, 0), hex(9, 78)], NEEDLE.quartz);
  meshLoft(mesh, [hex(9, 78), hex(5.6, 94)], LAVENDER);
  meshLoft(mesh, [hex(5.6, 94), hex(0.3, 108)], GLINT);
  const small = (dx: number, dy: number, height: number, r: number, tilt: Point) => {
    const base: Point = [dx, dy, -8];
    const a = unit(tilt);
    crystal(mesh, add(base, mul(a, height * 0.4)), a, r, height * 0.6, height * 0.4, NEEDLE.quartz);
  };
  small(9, 5, 30, 4.6, [0.5, 0.3, 1]);
  small(3, 11, 20, 3.8, [-0.2, 0.6, 1]);
  crystal(mesh, [10, -4, -8], unit([0.7, -0.4, 1]), 3.2, 10, 3, LAVENDER);
  return mesh;
}

// ------------------------------------------------------------------ Andromeda

// Star nursery: a bright cloud of overlapping billows with young stars in it: gold ones and one
// lavender.
function starNursery(): Mesh {
  const mesh: Mesh = [];
  // [screen x, screen up, depth, radius]
  const billows: readonly (readonly [number, number, number, number])[] = [
    [-54, -4, 0, 18],
    [-32, 8, 4, 26],
    [-4, 14, -2, 30],
    [26, 6, 2, 26],
    [50, -6, -2, 18],
    [-14, -12, 10, 20],
    [16, -14, 8, 18],
  ];
  const at = (x: number, up: number, depth: number) =>
    add(add(mul(RIGHT, x), mul(SCREEN_UP, up)), mul(VIEW, depth));
  for (const [x, up, depth, r] of billows) {
    meshBall(mesh, at(x, up, depth), [r, r, r * 0.8], ANDROMEDA.cloud, { sides: 20, bands: 10 });
  }
  for (const [x, up, r, tones] of [
    [-30, 26, 4.2, ANDROMEDA.star],
    [6, 34, 5.2, GLINT],
    [34, 22, 3.6, ANDROMEDA.star],
    [-6, 2, 3.4, ANDROMEDA.star],
    [44, 4, 3, ANDROMEDA.star],
  ] as const) {
    crystal(mesh, at(x, up, 30), [0, 0, 1], r, r * 2, r * 2, tones, 0);
    crystal(mesh, at(x, up, 30), RIGHT, r * 0.7, r * 1.5, r * 1.5, tones, 45);
  }
  return mesh;
}

// Rogue moon: one cratered moon, its largest crater holding a lavender frost crystal.
function rogueMoon(): Mesh {
  const mesh: Mesh = [];
  const R = 40;
  meshBall(mesh, [0, 0, 0], [R, R, R], ANDROMEDA.moon, { sides: 32, bands: 16 });
  // Craters on the side toward the viewer: [screen x, screen up, radius].
  const craters: readonly (readonly [number, number, number])[] = [
    [-12, 14, 9],
    [16, -4, 7],
    [-4, -20, 5.5],
    [22, 20, 4.5],
    [-24, -6, 4],
  ];
  for (const [i, [x, up, r]] of craters.entries()) {
    const flat = add(mul(RIGHT, x), mul(SCREEN_UP, up));
    const depth = Math.sqrt(R * R - x * x - up * up);
    const n = unit(add(flat, mul(VIEW, depth)));
    const surface = mul(n, R);
    meshHoop(mesh, surface, n, r + 1.6, r - 0.4, 2.4, ANDROMEDA.moon, 24);
    meshTube(mesh, mul(n, R - 4), mul(n, R + 0.1), r, r, ANDROMEDA.crater, 24, {
      cap1: ANDROMEDA.crater,
    });
    if (i === 0) crystal(mesh, mul(n, R + 1.5), n, 3.2, 6, 2, LAVENDER, 10);
  }
  return mesh;
}

// ------------------------------------------------------------------ Cartwheel

// Spent mine: a hollowed asteroid with a dark shaft mouth framed by old slate scaffolds, one
// plank landing and a lavender lamp left hanging.
function spentMine(): Mesh {
  const mesh: Mesh = [];
  rock(
    mesh,
    [
      [-26, 30, 26, 0, 0, 0],
      [-14, 46, 40, 2, -2, 18],
      [2, 50, 44, 0, 2, 6],
      [16, 42, 38, -3, 1, 28],
      [28, 26, 24, -4, 2, 12],
      [34, 10, 9, -4, 1, 0],
    ],
    CARTWHEEL.rock,
    9,
  );
  // The shaft: a dark bore into the rock's face toward the viewer.
  const face = unit([1, 1, 0.1]);
  const mouth = mul(face, 40);
  meshTube(mesh, mul(face, 18), add(mouth, mul(face, 7)), 13, 15, HOLLOW, 20);
  // The scaffold: two posts, a lintel and a landing, in thick weathered beams.
  const side = unit(cross([0, 0, 1], face));
  const post = (s: number) =>
    meshBlock(
      mesh,
      add(add(mouth, mul(face, 6)), mul(side, s * 17)),
      [side, face, [0, 0, 1]],
      [2.6, 2.6, 22],
      CARTWHEEL.beam,
    );
  post(1);
  post(-1);
  meshBlock(
    mesh,
    add(add(mouth, mul(face, 6)), [0, 0, 20]),
    [side, face, [0, 0, 1]],
    [22, 3, 2.6],
    CARTWHEEL.beam,
  );
  meshBlock(
    mesh,
    add(add(mouth, mul(face, 9)), [0, 0, -19]),
    [side, face, [0, 0, 1]],
    [21, 9, 1.8],
    CARTWHEEL.beam,
  );
  // A brace from the left post to the lintel.
  meshTube(
    mesh,
    add(add(mouth, mul(face, 8)), add(mul(side, 17), [0, 0, 4])),
    add(add(mouth, mul(face, 8)), add(mul(side, 6), [0, 0, 18])),
    2,
    2,
    CARTWHEEL.beam,
    8,
  );
  // The lamp under the lintel.
  const lamp = add(add(mouth, mul(face, 10)), add(mul(side, -9), [0, 0, 11]));
  meshTube(mesh, add(lamp, [0, 0, 7]), add(lamp, [0, 0, 3]), 1.4, 1.4, CARTWHEEL.beam, 8);
  meshBall(mesh, lamp, [4, 4, 4.4], GLINT, { sides: 14, bands: 8 });
  return mesh;
}

// Geode: a round rock split in two. One half lies open toward the viewer, its cut a cream rind
// round a dark hollow lined with lavender crystal; the other half rests beside it, rind out.
function geode(): Mesh {
  const R = 30;
  const half = (toward: Point, open: boolean): Mesh => {
    const mesh: Mesh = [];
    const ball: Mesh = [];
    meshBall(ball, [0, 0, 0], [R, R, R * 0.9], CARTWHEEL.rock, { sides: 18, bands: 9 });
    mesh.push(...meshCapped(ball, [0, 0, 0], mul(toward, -1), CARTWHEEL.rind));
    if (!open) return mesh;
    const n = unit(toward);
    meshTube(mesh, [0, 0, 0], mul(n, 0.6), R * 0.72, R * 0.72, HOLLOW, 24, { cap1: HOLLOW });
    // Crystals line the hollow's rim, pointing in.
    const e1 = unit(cross(n, [0, 0, 1]));
    const e2 = cross(n, e1);
    for (let i = 0; i < 10; i++) {
      const a = 18 + i * 36;
      const [c, s] = polar(R * 0.6, a);
      const out = add(mul(e1, c), mul(e2, s));
      const inward = unit(add(mul(out, -1 / (R * 0.6)), mul(n, 0.9)));
      crystal(
        mesh,
        add(out, mul(n, 0.5)),
        inward,
        3.6 + (i % 3) * 0.6,
        6 + (i % 2) * 2,
        1,
        i % 2 ? GLINT : LAVENDER,
        a,
      );
    }
    return mesh;
  };
  return [
    ...half(unit([0.8, 0.8, 1.5]), true),
    ...meshPlace(half(unit([0.2, 1, -0.5]), false), 0, 0.92, add(mul(RIGHT, 56), [0, 0, -6])),
  ];
}

// ------------------------------------------------------------------ Phantom

// Ghost light: a pale light in two halo rings, all facing the viewer. Frame B fades it toward the
// field.
function ghostLight(lit: boolean): Mesh {
  const mesh: Mesh = [];
  const [light, halo] = lit ? [PHANTOM.light, PHANTOM.halo] : [PHANTOM.faded, PHANTOM.haloFaded];
  meshBall(mesh, [0, 0, 0], [13, 13, 15], light, { sides: 24, bands: 12 });
  meshHoop(mesh, [0, 0, 0], VIEW, 23, 19.5, 1.5, halo, 48);
  meshHoop(mesh, [0, 0, 0], VIEW, 33, 30.5, 1.5, halo, 56);
  return mesh;
}

// Echo shell: a coiled shell whose open mouth turns toward the viewer, a lavender lip round its
// dark hollow. Frame B hums: the lip lights and a ring sounds round the mouth.
function echoShell(humming: boolean): Mesh {
  const mesh: Mesh = [];
  // The coil lies in the plane of screen right and a direction leaning away from the viewer, so
  // its last whorl opens down and toward the viewer.
  const u = RIGHT;
  const w = unit(add(SCREEN_UP, mul(VIEW, -0.9)));
  const n = unit(cross(u, w));
  const turns = 1.6;
  const steps = 28;
  const ring = (t: number) => {
    const angle = rad(-40 + 360 * turns * t);
    const grow = Math.exp(1.9 * (t - 1));
    const radial = unit(add(mul(u, Math.cos(angle)), mul(w, Math.sin(angle))));
    const centre = mul(radial, 34 * grow);
    return { centre, radial, tube: 15 * grow };
  };
  const sections: Point[][] = [];
  for (let i = 0; i <= steps; i++) {
    const { centre, radial, tube } = ring(i / steps);
    sections.push(
      Array.from({ length: 12 }, (_, k) => {
        const [c, s] = polar(tube, (360 * k) / 12);
        return add(centre, add(mul(radial, c), mul(n, s)));
      }),
    );
  }
  meshLoft(mesh, sections, PHANTOM.shell);
  // The mouth: a dark hollow just inside the last section, a lavender lip round it and, humming,
  // a ring sounding beyond it.
  const end = ring(1);
  const before = ring(1 - 1 / steps);
  const out = unit(add(end.centre, mul(before.centre, -1)));
  meshTube(
    mesh,
    add(end.centre, mul(out, -2)),
    add(end.centre, mul(out, 0.4)),
    end.tube * 0.78,
    end.tube * 0.78,
    HOLLOW,
    24,
    { cap1: HOLLOW },
  );
  meshHoop(
    mesh,
    add(end.centre, mul(out, 0.6)),
    out,
    end.tube + 1.2,
    end.tube * 0.78,
    2.4,
    humming ? GLINT : LAVENDER,
    32,
  );
  if (humming) {
    meshHoop(mesh, add(end.centre, mul(out, 5)), out, end.tube + 5, end.tube + 3, 1.6, GLINT, 36);
  }
  return mesh;
}

// ------------------------------------------------------------------ roster

const fixed = { facing: "fixed" } as const;
const one = (id: string, name: string, mesh: Mesh) => [{ id, title: name, mesh }];
const blink = (id: string, name: string, model: (lit: boolean) => Mesh) => [
  { id: `${id}-a`, title: `${name} A`, mesh: model(true) },
  { id: `${id}-b`, title: `${name} B`, mesh: model(false) },
];

// Each landmark's kind key (its jobs.json `landmarks` key and light-field keyline kind), galaxy,
// manifest ids, display box and motion.
export type GalaxyLandmark = FriendlyObject & {
  kind: string;
  galaxy: "sunflower" | "whirlpool" | "needle" | "andromeda" | "cartwheel" | "phantom";
  frameMs?: number;
};

// Eddy turns a quarter of its three-armed period per frame, so its four frames loop as one turn.
const EDDY_TURNS = [0, 30, 60, 90] as const;

export function galaxyLandmarks(): GalaxyLandmark[] {
  const landmark = (
    kind: string,
    galaxy: GalaxyLandmark["galaxy"],
    name: string,
    fit: readonly [number, number],
    frames: FriendlyObject["frames"],
    frameMs?: number,
  ): GalaxyLandmark => ({
    kind,
    galaxy,
    key: kind,
    name,
    manifest: galaxy,
    sheet: "landmarks",
    pivot: "centre",
    fit,
    frames,
    row: frameMs ? { ...fixed, frameMs } : fixed,
    ...(frameMs ? { frameMs } : {}),
  });
  return [
    landmark(
      "seedCloud",
      "sunflower",
      "Seed cloud",
      [150, 90],
      one("landmark-seed-cloud", "Seed cloud", seedCloud()),
    ),
    landmark(
      "sunstone",
      "sunflower",
      "Sunstone",
      [96, 84],
      one("landmark-sunstone", "Sunstone", sunstone()),
    ),
    landmark(
      "iceComet",
      "whirlpool",
      "Ice comet",
      [189, 100],
      one("landmark-ice-comet", "Ice comet", iceComet()),
    ),
    landmark(
      "eddy",
      "whirlpool",
      "Eddy",
      [160, 90],
      EDDY_TURNS.map((turn, i) => ({
        id: `landmark-eddy-${"abcd"[i]}`,
        title: `Eddy ${"ABCD"[i]}`,
        mesh: eddy(turn),
      })),
      500,
    ),
    landmark(
      "oldGate",
      "needle",
      "Old gate",
      [110, 120],
      one("landmark-old-gate", "Old gate", oldGate()),
    ),
    landmark("spire", "needle", "Spire", [56, 124], one("landmark-spire", "Spire", spire())),
    landmark(
      "starNursery",
      "andromeda",
      "Star nursery",
      [180, 110],
      one("landmark-star-nursery", "Star nursery", starNursery()),
    ),
    landmark(
      "rogueMoon",
      "andromeda",
      "Rogue moon",
      [104, 104],
      one("landmark-rogue-moon", "Rogue moon", rogueMoon()),
    ),
    landmark(
      "spentMine",
      "cartwheel",
      "Spent mine",
      [150, 110],
      one("landmark-spent-mine", "Spent mine", spentMine()),
    ),
    landmark("geode", "cartwheel", "Geode", [120, 84], one("landmark-geode", "Geode", geode())),
    landmark(
      "ghostLight",
      "phantom",
      "Ghost light",
      [84, 84],
      blink("landmark-ghost-light", "Ghost light", ghostLight),
      1100,
    ),
    landmark(
      "echoShell",
      "phantom",
      "Echo shell",
      [120, 84],
      blink("landmark-echo-shell", "Echo shell", (rest) => echoShell(!rest)),
      700,
    ),
  ];
}
