// Galaxy landmarks (art/landmarks.md): each galaxy's two landmark kinds of its own, beside the
// shared nebula, wreck and beacon. Each is one model of connected solids in view space (the
// projection's x, y and up z), drawn by the friendly object producer (art/tools/friendly.ts) in
// its galaxy's field tones with lavender pointOfInterest accents, into its galaxy's manifest.
import { seededRandom } from "@andornaut/game-kit/runtime/random";
import { segmentDistance } from "@andornaut/game-kit/runtime/rect";
import { mat, type FriendlyObject } from "./friendly-models.ts";
import type { Point } from "./projection.ts";
import {
  type Mesh,
  meshBall,
  meshBlock,
  meshFace,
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
// One colour on every face, for flat bands facing the viewer.
const flat = (colour: string): Tones => [colour, colour, colour];

const SUNFLOWER = {
  spore: mat("#f6c64a", "#d9a12c", "#ad7a1d"),
  mote: mat("#f4e2a6", "#e9d595", "#dcc887"),
  // The sunstone from its core out to its shaded side.
  sunRamp: ["#fff0b8", "#fbd878", "#f3b950", "#e09a3c", "#c27a3c", "#94592b"] as const,
};
const WHIRLPOOL = {
  // The comet's facets from the lit side to the shaded one.
  iceRamp: ["#ffffff", "#e3f3f6", "#b9dce4", "#86b9c8", "#5490a6", "#386f87"] as const,
  lavenderRamp: ["#ffffff", "#f0ddf8", "#d6c2de", "#b19cbd", "#8a769a", "#7a6886"] as const,
  // The comet's streaks from the core out, lightening toward the field.
  streaks: ["#5ea9a5", "#84c3bc", "#a6d6ce"] as const,
  dust: mat("#5f8e88", "#4b7570", "#385a58"),
  eye: mat("#2a6676", "#1c4a57", "#123842"),
};
const NEEDLE = {
  stone: mat("#b3a68c", "#8f8370", "#6c6253"),
  quartz: mat("#f6f1e6", "#d4cab6", "#a99d86"),
  thread: flat("#dcc8e6"),
};
const ANDROMEDA = {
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

// Seed cloud: a loose scatter of eighteen small teardrop seeds, thirteen golden and five
// lavender, each turned its own way and a little larger or smaller than the next, with no tails,
// over a few faint motes in a layer of their own (field paint, no keyline). Seeded, so reruns
// match.
const SEED_COUNT = 18;
// The seeds' screen bounds in model units: the motes' height and the frame's width.
const BOUNDS = { x: 55.5, down: -20.5, up: 22.4 };
function seedCloud(): { motes: Mesh; seeds: Mesh } {
  const [motes, seeds]: [Mesh, Mesh] = [[], []];
  // A seeded stream, so scattered parts rerun byte-identical.
  const rnd = seededRandom(0x5eed);
  const at = (x: number, up: number, depth = 0) =>
    add(add(mul(RIGHT, x), mul(SCREEN_UP, up)), mul(VIEW, depth));
  // On screen a seed is a capsule `r` wide (its widest radius) from its point to its round end.
  type Flat = readonly [number, number];
  type Seed = { x: number; up: number; r: number; heading: number };
  const ends = ({ x, up, r, heading }: Seed): [Flat, Flat] => {
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    return [
      [x - 1.9 * r * c, up - 1.9 * r * s],
      [x + 0.95 * r * c, up + 0.95 * r * s],
    ];
  };
  const toSegment = (p: Flat, [a, b]: readonly [Flat, Flat]) =>
    segmentDistance({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, { x: p[0], y: p[1] });
  // The gap between two seeds' capsules, less a margin: the least end-to-segment distance, as
  // the segments are too short to cross while their capsules stay apart.
  const clearance = (a: Seed, b: Seed) => {
    const [ea, eb] = [ends(a), ends(b)];
    const d = Math.min(...ea.map((p) => toSegment(p, eb)), ...eb.map((p) => toSegment(p, ea)));
    return d - a.r - b.r - 1.5;
  };
  const inside = (seed: Seed) =>
    ends(seed).every(
      ([x, up]) =>
        Math.abs(x) <= BOUNDS.x - seed.r && up >= BOUNDS.down + seed.r && up <= BOUNDS.up - seed.r,
    );
  // Each seed is the best of a few candidates in an ellipse about the motes, each turned at
  // random: the one farthest from the seeds already placed, within bounds and clear of them, so
  // spacing varies without rows or overlaps.
  const placed: Seed[] = [];
  while (placed.length < SEED_COUNT) {
    const r = 2.65 * (0.85 + 0.3 * rnd());
    let best: (Seed & { gap: number }) | undefined;
    for (let tries = 0; tries < 4 || !best || best.gap < 0; tries++) {
      if (tries > 2000) throw new Error("Seed cloud: no room for another seed");
      const [angle, radius] = [2 * Math.PI * rnd(), Math.sqrt(rnd())];
      const candidate = {
        x: BOUNDS.x * radius * Math.cos(angle),
        up: (BOUNDS.up + BOUNDS.down) / 2 + 24 * radius * Math.sin(angle),
        r,
        heading: 2 * Math.PI * rnd(),
      };
      if (!inside(candidate)) continue;
      const gap = Math.min(Infinity, ...placed.map((seed) => clearance(seed, candidate)));
      if (!best || gap > best.gap) best = { ...candidate, gap };
    }
    placed.push(best);
  }
  for (const [i, { heading, r, up, x }] of placed.entries()) {
    // Tipped a little toward or away from the viewer.
    const tip = rad(-25 + 50 * rnd());
    const flat = add(mul(RIGHT, Math.cos(heading)), mul(SCREEN_UP, Math.sin(heading)));
    const lead = unit(add(mul(flat, Math.cos(tip)), mul(VIEW, Math.sin(tip))));
    const tones = i % 4 === 1 ? LAVENDER : SUNFLOWER.spore;
    teardrop(seeds, at(x, up, -3 + 6 * rnd()), lead, r, tones);
  }
  // The motes' line: screen x and screen up at `s` from 0 (left) to 1 (right).
  const stream = (s: number): Flat => [-45 + 90 * s, -4 + 9 * Math.sin(Math.PI * s * 0.9)];
  // A few faint motes about the line.
  for (const [s, across, r] of [
    [0.08, -17, 1.6],
    [0.36, 17, 1.8],
    [0.62, -17, 1.5],
    [0.9, 15, 1.7],
  ] as const) {
    const [x, up] = stream(s);
    meshBall(motes, at(x, up + across), [r, r, r], SUNFLOWER.mote, { sides: 10, bands: 5 });
  }
  return { motes, seeds };
}

// A teardrop seed about `lead`: a round end leading and a point trailing, `r` its widest radius.
function teardrop(mesh: Mesh, centre: Point, lead: Point, r: number, tones: Tones): void {
  const a = unit(lead);
  const e1 = unit(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const e2 = cross(a, e1);
  meshLoft(
    mesh,
    [
      [0.95, 0.3],
      [0.7, 0.75],
      [0.2, 1],
      [-0.5, 0.78],
      [-1.2, 0.42],
      [-1.9, 0.06],
    ].map(([k, w]) =>
      Array.from({ length: 10 }, (_, i): Point => {
        const [c, s] = polar(w! * r, (360 * i) / 10);
        return add(add(centre, mul(a, k! * r)), add(mul(e1, c), mul(e2, s)));
      }),
    ),
    tones,
  );
}

// Sunstone: a sun of amber facets round a glowing core, with sixteen pointed rays, long and short in
// turn. It faces the viewer, and each facet takes the tone of the way it turns on the screen.
function sunstone(): Mesh {
  const mesh: Mesh = [];
  const ramp = SUNFLOWER.sunRamp;
  const at = (radius: number, degrees: number, depth: number): Point => {
    const [x, y] = polar(radius, degrees);
    return add(add(mul(RIGHT, x), mul(SCREEN_UP, y)), mul(VIEW, depth));
  };
  // Degrees run anticlockwise from screen right; the light comes from the upper left.
  const face = (points: readonly Point[], degrees: number, shift: number) => {
    const tone = Math.round(3 - 1.7 * Math.cos(rad(degrees - 135)) + shift);
    meshFace(mesh, points, VIEW, flat(ramp[Math.min(5, Math.max(1, tone))]!));
  };
  for (let i = 0; i < 16; i++) {
    const middle = 90 + i * 22.5;
    const [reach, half] = i % 2 === 0 ? [42, 9.5] : [33, 7.1];
    const [root, tip] = [at(20, middle, 2), at(reach, middle, 0)];
    face([at(20, middle + half, 0), root, tip], middle + 60, 0.2);
    face([root, at(20, middle - half, 0), tip], middle - 60, 0.8);
  }
  // Two rings of facets, each turned half a facet from the last, up to the flat core.
  const rings = [
    { radius: 24, turn: 0, depth: 3 },
    { radius: 17.3, turn: 15, depth: 6 },
    { radius: 9.8, turn: 30, depth: 8 },
  ];
  for (const [k, outer] of rings.slice(0, 2).entries()) {
    const inner = rings[k + 1]!;
    const corner = (ring: typeof outer, i: number) =>
      at(ring.radius, ring.turn + i * 30, ring.depth);
    for (let i = 0; i < 12; i++) {
      const middle = outer.turn + i * 30 + 15;
      const shift = -0.3 - 0.9 * k;
      face([corner(outer, i), corner(outer, i + 1), corner(inner, i)], middle, shift);
      face([corner(inner, i), corner(outer, i + 1), corner(inner, i + 1)], middle + 15, shift);
    }
  }
  const core = Array.from({ length: 12 }, (_, i) => at(9.8, 30 * i, 8.5));
  meshFace(mesh, core, VIEW, flat(ramp[0]));
  return mesh;
}

// ------------------------------------------------------------------ Whirlpool

// The broken comet's pieces, the largest leading: each one's place along and across the tail, its
// size, and its corners as degrees and radius about that place, in frame px.
const COMET_PIECES: readonly {
  readonly at: readonly [along: number, across: number];
  readonly corners: readonly (readonly [degrees: number, radius: number])[];
  readonly lavender?: true;
  readonly size: number;
}[] = [
  {
    at: [0, 0],
    size: 40,
    corners: [
      [356, 49.4],
      [305, 36.3],
      [262, 51.2],
      [241, 32.5],
      [165, 48.5],
      [121, 29.7],
      [91, 44.5],
      [44, 33.4],
    ],
  },
  {
    at: [76, 26],
    size: 24,
    corners: [
      [17, 26.5],
      [322, 21.7],
      [261, 26.2],
      [215, 17.9],
      [176, 26.0],
      [152, 21.5],
      [100, 26.5],
      [29, 21.5],
    ],
  },
  {
    at: [84, -22],
    size: 19,
    lavender: true,
    corners: [
      [7, 24.5],
      [299, 16.3],
      [250, 24.4],
      [174, 17.4],
      [107, 21.4],
      [65, 14.3],
    ],
  },
  {
    at: [142, 4],
    size: 15,
    corners: [
      [12, 16.0],
      [307, 12.6],
      [257, 18.3],
      [186, 11.7],
      [109, 17.6],
      [66, 12.2],
    ],
  },
  {
    at: [196, 24],
    size: 11,
    lavender: true,
    corners: [
      [353, 11.7],
      [284, 8.0],
      [232, 13.9],
      [196, 9.7],
      [125, 13.1],
      [77, 8.0],
    ],
  },
  {
    at: [204, -16],
    size: 8,
    corners: [
      [11, 10.3],
      [310, 7.0],
      [225, 10.3],
      [185, 6.3],
      [119, 10.0],
      [73, 7.0],
    ],
  },
  {
    at: [262, 6],
    size: 6,
    corners: [
      [350, 7.6],
      [316, 5.5],
      [254, 6.8],
      [176, 5.4],
      [125, 7.7],
      [58, 4.7],
    ],
  },
];

// Ice comet: a comet breaking up. A train of rough ice pieces, two of them lavender, tumbles away
// from the large one in front, and each sheds its own streak up and to screen right in a layer of
// its own (field paint, no keyline).
function iceComet(): { tail: Mesh; head: Mesh } {
  const [tail, head]: [Mesh, Mesh] = [[], []];
  const turn = rad(14);
  // A point `d` along the tail and `s` across it, `depth` toward the viewer.
  const at = (d: number, s: number, depth: number): Point =>
    add(
      add(
        mul(RIGHT, d * Math.cos(turn) - s * Math.sin(turn)),
        mul(SCREEN_UP, d * Math.sin(turn) + s * Math.cos(turn)),
      ),
      mul(VIEW, depth),
    );
  const streak = (
    [d, s]: readonly [number, number],
    length: number,
    half: number,
    tip: number,
    depth: number,
    colour: string,
  ) =>
    meshFace(
      tail,
      [
        at(d, s + half, depth),
        at(d + length, s + tip, depth),
        at(d + length, s - tip, depth),
        at(d, s - half, depth),
      ],
      VIEW,
      flat(colour),
    );
  const [inner, middle, outer] = WHIRLPOOL.streaks;
  for (const [i, { at: place, corners, lavender, size }] of COMET_PIECES.entries()) {
    const [d, s] = place;
    streak(place, Math.min(size * 5.2 + 40, 370 - d), size * 0.8, size * 0.12, 0, outer);
    streak(
      place,
      Math.min(size * 3.6 + 20, 330 - d),
      size * 0.5,
      0.1,
      1,
      size < 20 ? middle : inner,
    );
    // Facets rise from the outline to a small face set off toward the front and the light, and
    // each takes the tone of the way it turns on the screen.
    const ramp = lavender ? WHIRLPOOL.lavenderRamp : WHIRLPOOL.iceRamp;
    const edge = corners.map(([degrees, radius]) => polar(radius, degrees));
    const base = edge.map(([x, y]) => at(d + x, s + y, 4 + i));
    const face = edge.map(([x, y]) =>
      at(d - size * 0.2 + x * 0.34, s + size * 0.2 + y * 0.34, 4 + i + size * 0.4),
    );
    for (const [k, [x0, y0]] of edge.entries()) {
      const next = (k + 1) % edge.length;
      const [x1, y1] = edge[next]!;
      const across = rad(14) + Math.atan2((y0 + y1) / 2, (x0 + x1) / 2);
      const lit = 0.55 * -Math.cos(across) + 0.83 * Math.sin(across);
      const tone = Math.round(((1 - lit) / 2) * (ramp.length - 1));
      const sides: readonly (readonly Point[])[] = [
        [base[k]!, base[next]!, face[next]!],
        [base[k]!, face[next]!, face[k]!],
      ];
      for (const side of sides) {
        meshFace(head, side, VIEW, flat(ramp[tone]!));
      }
    }
    meshFace(head, face, VIEW, flat(ramp[1]));
  }
  return { tail, head };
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

// Crystal web: eight quartz points, long and short in turn, round a lavender hub,
// with three rings of lavender thread sagging between them. It faces the viewer.
function crystalWeb(): Mesh {
  const mesh: Mesh = [];
  const at = (radius: number, degrees: number, side: number, depth: number): Point => {
    const [x, y] = polar(radius, degrees);
    const [u, v] = polar(side, degrees + 90);
    return add(add(mul(RIGHT, x + u), mul(SCREEN_UP, y + v)), mul(VIEW, depth));
  };
  const angle = (i: number) => 90 + i * 45;
  const reach = (i: number) => (i % 2 === 0 ? 46 : 37);
  const steps = 6;
  for (const ring of [0.32, 0.55, 0.8]) {
    for (let i = 0; i < 8; i++) {
      // Each thread runs from point to point and sags toward the hub between them.
      const place = (t: number, half: number) => {
        const span = reach(i) + (reach(i + 1) - reach(i)) * t;
        return at(span * ring * (1 - 0.7 * t * (1 - t)) + half, angle(i) + 45 * t, 0, 0);
      };
      for (let k = 0; k < steps; k++) {
        const [a, b] = [k / steps, (k + 1) / steps];
        meshFace(mesh, [place(a, 1), place(b, 1), place(b, -1), place(a, -1)], VIEW, NEEDLE.thread);
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const [turn, length] = [angle(i), reach(i)];
    const [root, tip] = [at(3, turn, 0, 4), at(length + 3, turn, 0, 4)];
    for (const side of [1, -1]) {
      // The half turned toward the light at the upper left is lit.
      const lit = Math.cos(rad(turn + side * 90 - 135)) > 0.01;
      const tone = NEEDLE.quartz[lit ? 0 : 1];
      meshFace(mesh, [root, at(length - 9, turn, side * 4.4, 3), tip], VIEW, flat(tone));
    }
  }
  const hub = [LAVENDER[1], GLINT[0], GLINT[0], LAVENDER[0], LAVENDER[2], LAVENDER[2]] as const;
  for (const [i, tone] of hub.entries()) {
    const corners = [at(0, 0, 0, 9), at(9, 60 * i, 0, 6), at(9, 60 * i + 60, 0, 6)];
    meshFace(mesh, corners, VIEW, flat(tone));
  }
  return mesh;
}

// ------------------------------------------------------------------ Andromeda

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
  // With `layers`, the frames are layers drawn together at one position, bottom first, rather
  // than frames shown in turn; the `paint` layers are field paint and take no keyline, as the
  // nebula's masses.
  layers?: { paint: readonly string[] };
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
  const cloud = seedCloud();
  const comet = iceComet();
  return [
    {
      ...landmark(
        "seedCloud",
        "sunflower",
        "Seed cloud",
        [108, 72],
        [
          { id: "landmark-seed-cloud-motes", title: "Seed cloud motes", mesh: cloud.motes },
          { id: "landmark-seed-cloud-seeds", title: "Seed cloud seeds", mesh: cloud.seeds },
        ],
      ),
      layers: { paint: ["landmark-seed-cloud-motes"] },
    },
    landmark(
      "sunstone",
      "sunflower",
      "Sunstone",
      [84, 84],
      one("landmark-sunstone", "Sunstone", sunstone()),
    ),
    {
      ...landmark(
        "iceComet",
        "whirlpool",
        "Ice comet",
        [145, 100],
        [
          { id: "landmark-ice-comet-tail", title: "Ice comet tail", mesh: comet.tail },
          { id: "landmark-ice-comet-head", title: "Ice comet head", mesh: comet.head },
        ],
      ),
      layers: { paint: ["landmark-ice-comet-tail"] },
    },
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
    landmark(
      "crystalWeb",
      "needle",
      "Crystal web",
      [98, 98],
      one("landmark-crystal-web", "Crystal web", crystalWeb()),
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
