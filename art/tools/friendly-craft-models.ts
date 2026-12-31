// Friendly craft models (art/friendly-redesign.md): the craft as connected solids in mesh
// space (forward +x, port +y, up +z) in display px. A model is built per heading, because a
// rounded part splits its two tones on the light as that heading sees it.
import { wedge } from "./fleet-models.ts";
import type { FriendlyManifest } from "./friendly-models.ts";
import { glow, guideBeacon, mat } from "./friendly-models.ts";
import type { Point } from "./projection.ts";
import {
  type Mesh,
  meshBall,
  meshBlock,
  meshBox,
  meshExtrude,
  meshHoop,
  meshLoft,
  meshRing,
  meshScale,
  meshTube,
  type Tones,
} from "./solid.ts";

// Ada's canopy blue and jet blue: every friendly craft carries both.
const GLASS: Tones = ["#2585d0", "#1767b3", "#28558a"];
const JET = glow("#86deff");

type Palette = { body: Tones; trim: Tones; acc: Tones; lamp: Tones };
const slate = mat("#465066", "#333a4c", "#272c3a");
const teal = mat("#2a6676", "#1c4a57", "#123842");
const needleNavy = mat("#3a3f63", "#282c49", "#1b1d30");
const navy = mat("#34376f", "#25275a", "#1a1b3c");
const lilac = mat("#a292c8", "#7e6ea8", "#5f5088");
const ROSE: Palette = {
  body: mat("#e8a3b4", "#c47e90", "#9c5f70"),
  trim: mat("#5a3a6e", "#442b55", "#31203e"),
  acc: mat("#cbb8ee", "#a794cc", "#8472a8"),
  lamp: glow("#fff2c4"),
};
const CANOPY = mat("#2b2f4a", "#202338", "#171a2a");
const SUN: Palette = {
  body: mat("#fff4d6"),
  trim: mat("#6a4630", "#4b3020", "#35211a"),
  acc: mat("#f2a51f", "#c98212", "#a66a0c"),
  lamp: glow("#fff4d6"),
};
const CART: Palette = {
  body: mat("#f3ece1", "#b9b0ae", "#8d8590"),
  trim: slate,
  acc: slate,
  lamp: glow("#ffc43d"),
};
const WH: Palette = {
  body: mat("#f6f1e4", "#c9c3b0", "#a39c88"),
  trim: teal,
  acc: teal,
  lamp: glow("#ff6f4e"),
};
const ND: Palette = {
  body: mat("#f3ecdd", "#c6bca5", "#a0957c"),
  trim: needleNavy,
  acc: needleNavy,
  lamp: glow("#b9a6dc"),
};
const AN: Palette = {
  body: mat("#f4ead3", "#cfc2a4", "#a99c80"),
  trim: navy,
  acc: navy,
  lamp: glow("#ffc43d"),
};
const PH: Palette = {
  body: mat("#f0e9f8", "#c3b6d8", "#a596bf"),
  trim: lilac,
  acc: lilac,
  lamp: glow("#62f0c4"),
};
const SAGE: Palette = { ...CART, body: mat("#a9c29a", "#84a078", "#647c5c") };
const PERIWINKLE: Palette = { ...CART, body: mat("#9aa8e0", "#7684bc", "#586498") };
// The Blocker: chartreuse over mid slate, with white lamps.
const CHARTREUSE: Palette = {
  ...CART,
  body: mat("#c7d63a", "#9caa22", "#74801a"),
  trim: mat("#6a7388", "#525a6e", "#3e4556"),
  lamp: glow("#ffffff"),
};
const SCRAP: Palette = { ...SUN, acc: mat("#9a7b5c", "#775c44", "#574332") };
const SLATE_BLUE: Palette = {
  ...AN,
  body: mat("#8d94c4", "#6c73a4", "#505682"),
  trim: mat("#f4ead3", "#cfc2a4", "#a99c80"),
};
const SAUCER_LIGHT = glow("#ffd977");
const LAVENDER: Palette = { ...ND, body: mat("#d9cdee", "#b0a2cc", "#8a7ca8") };

// One drive port: the centre of its mouth and its radius.
export type CraftMouth = { at: Point; radius: number };
export type CraftBuild = { mesh: Mesh; mouths: CraftMouth[] };

// A chamfered box section at station `l`: half breadth, bottom, top and chamfer.
type Station = readonly [l: number, half: number, bottom: number, top: number, chamfer: number];
function section([l, half, bottom, top, chamfer]: Station): Point[] {
  const c = Math.min(chamfer, half * 0.8, (top - bottom) * 0.45);
  return [
    [l, -half, bottom + c * 0.5],
    [l, -half + c * 0.5, bottom],
    [l, half - c * 0.5, bottom],
    [l, half, bottom + c * 0.5],
    [l, half, top - c],
    [l, half - c, top],
    [l, -half + c, top],
    [l, -half, top - c],
  ];
}

// An elliptical section at station `l`: half width, half height and centre height.
type Ring = readonly [l: number, half: number, rise: number, centre: number];
const ellipse = ([l, half, rise, centre]: Ring, sides: number): Point[] =>
  Array.from({ length: sides }, (_, i) => {
    const a = (2 * Math.PI * (i + 0.5)) / sides;
    return [l, half * Math.cos(a), centre + rise * Math.sin(a)];
  });

// The solids of one craft, and the light as its heading sees it.
class Yard {
  readonly mesh: Mesh = [];
  readonly mouths: CraftMouth[] = [];
  // The yard hull's deck and roof heights and its cabin: aft end, glass start and half width.
  deck = 0;
  roof = 0;
  cabin: readonly [number, number, number] = [0, 0, 0];
  readonly light: Point;

  constructor(light: Point) {
    this.light = light;
  }

  hull(stations: readonly Station[], tones: Tones): void {
    meshLoft(this.mesh, stations.map(section), tones);
  }

  // Rounded body of elliptical sections.
  body(rings: readonly Ring[], tones: Tones, sides = 8): void {
    meshLoft(
      this.mesh,
      rings.map((ring) => ellipse(ring, sides)),
      tones,
    );
  }

  // Shuttle hull: a chamfered loaf whose nose tapers and slopes down to `nose` of its breadth.
  loaf(
    l0: number,
    l1: number,
    half: number,
    bottom: number,
    top: number,
    tones: Tones,
    chamfer: number,
    taper: number,
    nose: number,
  ): void {
    const rise = top - bottom;
    this.hull(
      [
        [l0, half, bottom, top, chamfer],
        [l1 - taper * (l1 - l0), half, bottom, top, chamfer],
        [l1, half * nose, bottom + rise * 0.12, bottom + rise * 0.6, chamfer * 0.6],
      ],
      tones,
    );
  }

  // Glass blister: level aft, sloping to the nose, sunk into the hull below `z0`.
  canopy(l0: number, l1: number, half: number, z0: number, z1: number, drop = 0.45, c = 1): void {
    const middle = l0 + (l1 - l0) * 0.4;
    this.hull(
      [
        [l0, half, z0 - 2, z1, c],
        [middle, half, z0 - 2, z1, c],
        [l1, half * 0.7, z0 - 2, z1 - (z1 - z0 + 2) * drop, c * 0.7],
      ],
      GLASS,
    );
  }

  box(l0: number, l1: number, w0: number, w1: number, z0: number, z1: number, tones: Tones): void {
    meshBox(this.mesh, [l0, w0, z0], [l1, w1, z1], tones);
  }

  // Drum or cone along the hull from `l0` to `l1`, with radius `r` aft and `r1` forward.
  pod(
    l0: number,
    l1: number,
    w: number,
    z: number,
    r: number,
    tones: Tones,
    options: { r1?: number; sides?: number; aft?: Tones } = {},
  ): void {
    const { r1 = r, sides = 12, aft } = options;
    meshTube(this.mesh, [l0, w, z], [l1, w, z], r, r1, tones, sides, aft ? { cap0: aft } : {});
  }

  // A drive port: a drum whose aft face is jet blue.
  port(l0: number, l1: number, w: number, z: number, r: number, tones: Tones, r1 = r): void {
    this.pod(l0, l1, w, z, r, tones, { r1, sides: 10, aft: JET });
    this.mouths.push({ at: [l0, w, z], radius: r });
  }

  // Upright drum on the vertical axis through (l, w).
  drum(l: number, w: number, z0: number, z1: number, r: number, tones: Tones, sides = 12): void {
    meshTube(this.mesh, [l, w, z0], [l, w, z1], r, r, tones, sides);
  }

  ball(centre: Point, radii: Point, tones: Tones, sides = 24, bands = 12): void {
    meshBall(this.mesh, centre, radii, tones, { sides, bands, light: this.light });
  }

  // A lamp: a half-sunk ball, on a base ring when `base` is given.
  lamp(l: number, w: number, z: number, r: number, tones: Tones, base?: Tones): void {
    if (base) this.drum(l, w, z - 0.6, z + 0.6, r * 1.25, base);
    this.ball([l, w, z + r * 0.5], [r, r, r], tones, 12, 6);
  }

  built(k: number): CraftBuild {
    return {
      mesh: meshScale(this.mesh, [k, k, k]),
      mouths: this.mouths.map(({ at, radius }) => ({
        at: [at[0] * k, at[1] * k, at[2] * k],
        radius: radius * k,
      })),
    };
  }
}

type YardShape = {
  length?: number;
  width?: number;
  height?: number;
  // The cabin's aft and forward ends, as shares of the length from the middle.
  cabin?: readonly [number, number];
  cabinWidth?: number;
  cabinHeight?: number;
  // The share of the length the nose tapers over, and the breadth it tapers to.
  taper?: number;
  nose?: number;
  engine?: number;
  engineWidth?: number;
  glass?: number;
};

// The yard hull, in three tiers: a lower hull with a sloped nose, a full-width stern engine
// block with two jet ports, and a cabin tier with a canopy front.
function yard(light: Point, pal: Palette, shape: YardShape = {}): Yard {
  const {
    length = 28,
    width = 13,
    height = 5.5,
    cabin = [-0.3, 0.24],
    cabinWidth = 0.7,
    cabinHeight = 3.4,
    taper = 0.34,
    nose = 0.5,
    engine = 0.2,
    engineWidth = 1.14,
    glass = 0.5,
  } = shape;
  const m = new Yard(light);
  const [x0, x1, half] = [-length / 2, length / 2, width / 2];
  const deck = 1 + height;
  m.loaf(x0 + engine * length * 0.5, x1, half, 1, deck, pal.body, 2, taper, nose);
  m.hull(
    [
      [x0, half * engineWidth, 0.4, deck - height * 0.12, 2],
      [x0 + engine * length, half * engineWidth, 0.4, deck - height * 0.12, 2],
    ],
    pal.trim,
  );
  for (const side of [1, -1]) {
    m.port(x0 - 1.4, x0 + 2, side * half * 0.52, 0.4 + height * 0.46, height * 0.3, pal.trim);
  }
  const [c0, c1] = [cabin[0] * length, cabin[1] * length];
  const glassStart = c1 - (c1 - c0) * glass;
  const cabinHalf = half * cabinWidth;
  m.hull(
    [
      [c0, cabinHalf, deck - 1, deck + cabinHeight, 1.6],
      [glassStart + 1, cabinHalf, deck - 1, deck + cabinHeight, 1.6],
    ],
    pal.body,
  );
  m.canopy(glassStart, c1, cabinHalf * 0.94, deck, deck + cabinHeight, 0.5, 1.5);
  m.deck = deck;
  m.roof = deck + cabinHeight;
  m.cabin = [c0, glassStart, cabinHalf];
  return m;
}

type Model = (light: Point, lit: boolean) => CraftBuild;

// Freighter: one long cargo hold in two stepped tiers, a cab at the bow and an engine block at
// the stern. The short one carries a single tier.
const barge =
  (pal: Palette, k: number, short = false): Model =>
  (light) => {
    const length = short ? 34 : 46;
    const m = yard(light, pal, {
      length,
      cabin: short ? [0.14, 0.4] : [0.22, 0.42],
      cabinWidth: 0.72,
      taper: 0.2,
      glass: 0.6,
      engine: 0.16,
    });
    const x0 = -length / 2;
    const hold = length * (short ? 0.12 : 0.2);
    m.hull(
      [
        [x0 + length * 0.14, 7.6, 0.6, 9.6, 2.4],
        [hold, 7.6, 0.6, 9.6, 2.4],
      ],
      pal.acc,
    );
    if (!short) {
      m.hull(
        [
          [x0 + length * 0.22, 5.2, 9, 12.4, 2],
          [hold - length * 0.16, 5.2, 9, 12.4, 2],
        ],
        pal.acc,
      );
    }
    return m.built(k);
  };

// A flat plate through `points`, `thick` deep along its normal.
function plate(m: Yard, points: readonly Point[], tones: Tones, thick: number): void {
  const [a, b, c] = points as [Point, Point, Point];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [
    u[1]! * v[2]! - u[2]! * v[1]!,
    u[2]! * v[0]! - u[0]! * v[2]!,
    u[0]! * v[1]! - u[1]! * v[0]!,
  ];
  const k = thick / Math.hypot(...n);
  meshExtrude(m.mesh, points, [n[0]! * k, n[1]! * k, n[2]! * k], tones);
}
// A square spar of side `r` from `a` to `b`.
const spar = (m: Yard, a: Point, b: Point, r: number, tones: Tones) =>
  plate(m, [a, b, [b[0], b[1], b[2] + r], [a[0], a[1], a[2] + r]], tones, r);

// Crescent tail: swept back to a point each side of the stern, like a tuna's.
const crescent = (m: Yard, tones: Tones) =>
  wedge(
    m.mesh,
    [
      [-10.5, 0],
      [-12.5, 4.4],
      [-16.5, 8],
      [-22.5, 10.8],
      [-19.4, 5.8],
      [-17, 2.6],
      [-16.6, 0],
    ],
    3,
    7,
    4.6,
    tones,
  );

// Stranded current skimmer: the skimmer hull in rose with a dark canopy, and a ribbed lilac fan
// sail spread low off each side, like a fish's fins, a crescent tail and a steady lamp on the
// canopy.
const FAN_RIBS = 6;
const FAN_RADIUS = 12;
const sailSkimmer: Model = (light) => {
  const pal = ROSE;
  const m = new Yard(light);
  m.body(
    [
      [-13, 4.5, 2.2, 4],
      [-7, 7.5, 3.2, 4],
      [3, 7.5, 3.2, 4],
      [11, 4.5, 2.4, 4],
      [14.5, 2.2, 1.4, 4],
    ],
    pal.body,
  );
  m.hull(
    [
      [0, 3.6, 4.2, 8.6, 1],
      [4, 3.6, 4.2, 8.6, 1],
      [10, 2.5, 4.2, 7.1, 0.7],
    ],
    CANOPY,
  );
  m.pod(-16, -9, 0, 4.4, 3.6, pal.trim, { aft: JET });
  m.mouths.push({ at: [-16, 0, 4.4], radius: 3.6 });
  crescent(m, pal.acc);
  for (const s of [-1, 1]) {
    // The fan's root on the hull side; its rim sweeps from aft to forward, rising outboard.
    const root: Point = [-1, s * 7, 4.6];
    const rim = (t: number, r: number): Point => {
      const a = Math.PI * (0.08 + 0.84 * t);
      return [
        root[0] - r * Math.cos(a),
        root[1] + s * r * Math.sin(a),
        root[2] + r * Math.sin(a) * 0.35,
      ];
    };
    const edge = Array.from({ length: FAN_RIBS + 1 }, (_, i) => rim(i / FAN_RIBS, FAN_RADIUS));
    plate(m, [root, ...edge], pal.acc, 0.4);
    for (let i = 0; i <= FAN_RIBS; i += 2) {
      spar(
        m,
        [root[0], root[1], root[2] + 0.4],
        rim(i / FAN_RIBS, FAN_RADIUS + 0.4),
        0.6,
        pal.trim,
      );
    }
  }
  m.lamp(-3, 0, 8.6, 1.4, pal.lamp);
  return m.built(1.05);
};

// Sightseeing coach: a broad rounded hull under one long glass roof, a drive pod on each side.
const coach =
  (pal: Palette): Model =>
  (light) => {
    const m = new Yard(light);
    m.body(
      [
        [-13, 5, 2.6, 4.4],
        [-8, 8, 3.8, 4.4],
        [6, 8, 3.8, 4.4],
        [12, 5.4, 2.8, 4.2],
        [14.5, 2.8, 1.6, 4],
      ],
      pal.body,
      12,
    );
    m.ball([0, 0, 6.6], [10.5, 5.4, 4.8], GLASS);
    for (const s of [1, -1]) {
      m.port(-15, -1, s * 8.6, 3.6, 2.7, pal.trim);
      m.pod(-1, 2, s * 8.6, 3.6, 2.7, pal.trim, { r1: 1.2, sides: 10 });
    }
    return m.built(1);
  };

type PodFeature = "wheel" | "drum" | "needle" | "y";

// Lifeboat: one rounded capsule, one window band, a stern port, a distress lamp and one feature
// of its galaxy.
const pod =
  (pal: Palette, feature: PodFeature): Model =>
  (light, lit) => {
    const m = new Yard(light);
    m.body(
      [
        [-8.5, 3.6, 3.4, 5],
        [-5.5, 5.6, 5, 5],
        [3, 5.6, 5, 5],
        [7.5, 4, 3.6, 5],
        [9, 2.2, 2, 5],
      ],
      pal.body,
    );
    m.body(
      [
        [0.6, 5.95, 5.3, 5],
        [3.4, 5.8, 5.2, 5],
      ],
      GLASS,
    );
    m.pod(-10.2, -8, 0, 5, 2.8, pal.trim, { sides: 10, aft: JET });
    let mouth: CraftMouth = { at: [-10.2, 0, 5], radius: 2.8 };
    let lamp = -2.4;
    if (feature === "wheel") {
      // Cartwheel: one white wheel rim round the waist.
      meshHoop(m.mesh, [-3.6, 0, 5], [1, 0, 0], 7.6, 5, 2.4, pal.body, 20);
      lamp = 5.2;
    } else if (feature === "drum") {
      // Whirlpool: the family drum on the back, carrying the lamp.
      m.drum(-3.4, 0, 8.4, 12.4, 3.6, pal.trim, 14);
    } else if (feature === "needle") {
      // Needle: a blunt needle cone at each end.
      m.pod(7.6, 12.6, 0, 5, 3.4, pal.trim, { r1: 1.5, sides: 10 });
      m.pod(-13.2, -9.6, 0, 5, 1.5, pal.trim, { r1: 2.8, sides: 10, aft: JET });
      mouth = { at: [-13.2, 0, 5], radius: 1.5 };
    } else if (feature === "y") {
      // Phantom: three thick arms in a Y round the stern.
      for (const degrees of [90, 210, 330]) {
        const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
        meshBlock(
          m.mesh,
          [-6.6, c * 6.2, 5 + s * 6.2],
          [
            [1, 0, 0],
            [0, c, s],
            [0, -s, c],
          ],
          [2.2, 2.6, 1.7],
          pal.trim,
        );
      }
      lamp = 5;
    }
    m.mouths.push(mouth);
    if (feature === "drum") {
      m.lamp(-3.4, 0, 12.9, 1.8, lit ? pal.lamp : pal.trim);
    } else {
      m.lamp(lamp, 0, lamp > 0 ? 8.6 : 9.8, 1.8, lit ? pal.lamp : pal.trim, pal.trim);
    }
    return m.built(1.15);
  };

// Reed's ring ship: a stout spindle hull through a thick eye ring on two broad pylons.
const reed: Model = (light) => {
  const pal = ND;
  const m = new Yard(light);
  m.pod(-5, 5, 0, 5.5, 3.8, pal.body);
  m.pod(5, 15, 0, 5.5, 3.8, pal.body, { r1: 1.6 });
  m.pod(-13, -5, 0, 5.5, 2.6, pal.trim, { r1: 3.8, aft: JET });
  m.mouths.push({ at: [-13, 0, 5.5], radius: 2.6 });
  meshRing(m.mesh, [-2, 0], 4.4, 6.8, 12, 8.8, pal.trim, 32);
  m.box(-4.6, 0.6, -9.6, 9.6, 4.6, 6.6, pal.trim);
  m.ball([4.5, 0, 7.6], [4, 2.8, 2.6], GLASS, 16, 10);
  return m.built(1.05);
};

// Elder Loom's saucer: a disc in three tiers, a centred glass dome and one stern engine block.
const saucer: Model = (light) => {
  const pal = ND;
  const m = new Yard(light);
  m.drum(0, 0, 2.5, 6.5, 14, pal.body, 32);
  m.drum(0, 0, 6.5, 9.2, 9.5, pal.body, 28);
  m.drum(0, 0, 3.8, 5.2, 14.5, pal.trim, 32);
  m.ball([0, 0, 9.2], [5.4, 5.4, 4], GLASS);
  m.hull(
    [
      [-17, 6, 2.2, 7.2, 1.8],
      [-10, 6, 2.2, 7.2, 1.8],
    ],
    pal.trim,
  );
  for (const side of [1, -1]) m.port(-18.2, -15, side * 3, 4.7, 1.8, pal.trim);
  m.lamp(11, 0, 6.3, 1.6, pal.lamp);
  return m.built(1.1);
};

// The stranded glider: a lavender flying saucer, a lens-shaped disc with a big glass dome on a
// navy collar, a ring of lights and a tow lug on the bow rim.
const SAUCER_LIGHTS = 10;
const lensSaucer: Model = (light) => {
  const pal = LAVENDER;
  const m = new Yard(light);
  const cone = (z0: number, z1: number, r0: number, r1: number, tones: Tones) =>
    meshTube(m.mesh, [0, 0, z0], [0, 0, z1], r0, r1, tones, 24);
  cone(0, 3.4, 6, 17, pal.trim);
  cone(3.4, 4.8, 17, 17, pal.body);
  cone(4.8, 8, 17, 8.6, pal.body);
  cone(8, 9, 8.6, 8.6, pal.trim);
  m.ball([0, 0, 9], [7.4, 7.4, 6.4], GLASS, 20, 8);
  for (let i = 0; i < SAUCER_LIGHTS; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / SAUCER_LIGHTS;
    m.drum(13.2 * Math.cos(a), 13.2 * Math.sin(a), 5.2, 7.3, 1.3, SAUCER_LIGHT, 8);
  }
  m.box(15.5, 18.6, -1.3, 1.3, 3.2, 5, pal.trim);
  return m.built(1.12);
};

// A one-side planform of (l, w).
type Planform = readonly (readonly [number, number])[];
// A pair of thick tapering wings: underside at `zb`, top at `zr` on the root and `zt` on the tip.
const thick = (m: Yard, plan: Planform, zb: number, zr: number, zt: number, t: Tones) =>
  wedge(m.mesh, plan, zb, zr, zt, t);
// Side hull at breadth `w`.
const side = (m: Yard, w: number, st: readonly Station[], t: Tones) =>
  meshLoft(
    m.mesh,
    st.map((q) => section(q).map(([l, y, z]): Point => [l, y + w, z])),
    t,
  );
// Clover's container freighter: a spine between cab and engine block, three gold containers down each side.
const clover: Model = (light) => {
  const pal = SUN,
    m = new Yard(light);
  m.box(-16, 13, -2.2, 2.2, 3, 7.6, pal.trim);
  for (const s of [1, -1])
    for (const l of [-13.4, -4.6, 4.2]) m.box(l, l + 7.6, s * 2.6, s * 10.6, 1, 9.4, pal.acc);
  m.hull(
    [
      [12, 6, 0.8, 9, 2],
      [17, 6, 0.8, 9, 2],
      [22, 3.6, 1.6, 6, 1.4],
    ],
    pal.body,
  );
  m.canopy(13, 20.4, 4.6, 8.6, 12, 0.6, 1.6);
  m.hull(
    [
      [-22, 8.4, 0.4, 10.4, 2.2],
      [-15, 8.4, 0.4, 10.4, 2.2],
    ],
    pal.body,
  );
  for (const s of [1, -1]) m.port(-25, -20, s * 4.2, 5.4, 3.2, pal.trim);
  return m.built(1);
};
// Salvager: a blunt hull with two grabber arms reaching ahead of the bow, the cab on its left.
const salvager: Model = (light) => {
  const pal = SUN,
    m = new Yard(light);
  m.hull(
    [
      [-13, 8, 1, 8.4, 2.4],
      [-3, 9.4, 0.6, 9, 2.4],
      [5, 8.4, 0.8, 8, 2.2],
    ],
    pal.body,
  );
  for (const s of [1, -1]) {
    m.box(1, 15, s * 6.6, s * 10.4, 2, 6.4, pal.acc);
    m.box(12, 16.4, s * 3.4, s * 10.4, 2.4, 6, pal.trim);
    m.port(-16.5, -11, s * 4.4, 4.8, 3, pal.trim);
  }
  m.pod(4, 8, 0, 4.2, 3.2, pal.trim);
  m.hull(
    [
      [-6, 3, 8, 12.4, 1],
      [0, 3, 8, 12.4, 1],
    ],
    pal.body,
  );
  m.canopy(-1.4, 6, 2.9, 8.2, 12.2, 0.6, 1);
  m.drum(-8, 5.2, 8, 10.4, 2.8, pal.acc);
  return m.built(1.08);
};
// Seed pod: a round capsule with four gold tanks clustered round its stern.
const seedPod: Model = (light, lit) => {
  const pal = SUN,
    m = new Yard(light);
  for (const [w, z] of [
    [5, 2.6],
    [-5, 2.6],
    [4.6, 8.4],
    [-4.6, 8.4],
  ] as const)
    m.ball([-6.4, w, z], [4, 3.6, 3.6], pal.acc, 8, 4);
  m.pod(-13, -5, 0, 5.4, 2.6, pal.trim, { sides: 10, aft: JET });
  m.mouths.push({ at: [-13, 0, 5.4], radius: 2.6 });
  m.ball([2, 0, 5.6], [6.8, 6.4, 5.8], pal.body, 12, 6);
  m.body(
    [
      [4.2, 6.35, 5.7, 5.6],
      [6.6, 5.3, 4.7, 5.6],
    ],
    GLASS,
    16,
  );
  m.lamp(0, 0, 11, 1.8, lit ? pal.lamp : pal.trim, pal.trim);
  return m.built(1.1);
};
// Crane: two long side hulls joined by a gantry beam, the cab hung between them at the bow.
// Crane: two long side hulls joined by a gantry beam, the cab hung between them at the bow.
const crane: Model = (light) => {
  const pal = SUN,
    m = new Yard(light);
  for (const s of [1, -1]) {
    side(
      m,
      s * 10.4,
      [
        [-14, 3.4, 0.6, 7, 1.4],
        [7, 3.4, 0.6, 7, 1.4],
        [14, 1.8, 1.6, 4.6, 0.8],
      ],
      pal.body,
    );
    m.box(-7.6, -3.4, s * 8.8, s * 12, 6, 12.6, pal.trim);
    m.port(-17, -12, s * 10.4, 4, 2.6, pal.trim);
  }
  m.box(-8.4, -2.6, -14, 14, 12, 15, pal.acc);
  m.box(-6.8, -4.2, -1.6, 1.6, 7, 12.6, pal.trim);
  m.box(1, 6, -9, 9, 2.4, 5.4, pal.acc);
  m.hull(
    [
      [0, 4, 1.6, 8, 1.4],
      [6, 4, 1.6, 8, 1.4],
      [11, 2.4, 2.4, 5.4, 1],
    ],
    pal.body,
  );
  m.canopy(1.4, 9.6, 3.2, 7, 10.6, 0.6, 1.2);
  return m.built(1.05);
};
// First visitor: a wide glazed bridge across the bow, a slim neck and a stern block of three ports.
const visitorOne: Model = (light) => {
  const pal = SAGE,
    m = new Yard(light);
  m.hull(
    [
      [-9, 3, 2, 7.4, 1.4],
      [8, 3, 2, 7.4, 1.4],
    ],
    pal.body,
  );
  m.hull(
    [
      [-15, 7, 0.8, 8.8, 2],
      [-7, 7, 0.8, 8.8, 2],
      [-4, 3.4, 2, 7.6, 1.4],
    ],
    pal.body,
  );
  m.hull(
    [
      [4, 7, 1.6, 8, 1.6],
      [7, 11.4, 1.2, 8.6, 1.8],
      [12, 11.4, 1.2, 8.6, 1.8],
      [14.6, 9.4, 2, 6.4, 1.4],
    ],
    pal.body,
  );
  m.hull(
    [
      [10.4, 9.8, 5, 9.6, 1.2],
      [14.8, 9, 4, 6.8, 1],
    ],
    GLASS,
  );
  for (const w of [-4.4, 0, 4.4]) m.port(-17.6, -13, w, 4.6, 1.9, pal.trim);
  m.drum(-11, 0, 8.4, 10.8, 3, pal.trim);
  return m.built(0.98);
};
// Driller: one large blunt drill cone on a collar, a drive pod tight on each side.
const driller: Model = (light) => {
  const pal = CART,
    m = new Yard(light);
  m.hull(
    [
      [-13, 6, 0.8, 9.4, 2.2],
      [4, 6.6, 0.6, 10, 2.4],
    ],
    pal.body,
  );
  m.pod(3.4, 7, 0, 5.3, 7, pal.lamp, { sides: 16 });
  m.pod(7, 13, 0, 5.3, 6.4, pal.trim, { r1: 4, sides: 16 });
  m.pod(13, 19, 0, 5.3, 4, pal.trim, { r1: 0.9, sides: 16 });
  m.canopy(-5, 3.4, 4.4, 9.4, 13.4, 0.5, 1.5);
  for (const s of [1, -1]) {
    m.box(-9, -3, s * 5, s * 9, 3, 6.4, pal.trim);
    m.pod(-13, 0, s * 10.6, 4.8, 3.7, pal.body);
    m.pod(0, 3, s * 10.6, 4.8, 3.7, pal.trim, { r1: 1.8 });
    m.port(-15.4, -12, s * 10.6, 4.8, 3, pal.trim);
  }
  return m.built(0.98);
};
// Student: a round cockpit ball held by a short frame, a drive pod on an arm each side.
const student: Model = (light) => {
  const pal = LAVENDER,
    m = new Yard(light);
  m.hull(
    [
      [-9, 4.4, 2, 8.4, 1.8],
      [3, 4.4, 2, 8.4, 1.8],
    ],
    pal.trim,
  );
  m.ball([5, 0, 6.2], [7, 6.8, 6], pal.body, 20, 10);
  m.ball([7.4, 0, 7.8], [5.2, 5, 4.8], GLASS, 20, 10);
  for (const s of [1, -1]) {
    m.box(-8.4, -3.4, s * 3, s * 10, 3.6, 6.4, pal.trim);
    m.pod(-11, 0, s * 11.4, 5, 3.4, pal.body);
    m.pod(0, 3, s * 11.4, 5, 3.4, pal.trim, { r1: 1.8 });
    m.port(-13.6, -10, s * 11.4, 5, 2.7, pal.trim);
  }
  m.lamp(-6, 0, 8.4, 1.7, pal.lamp, pal.trim);
  return m.built(1.08);
};
// Practice pod: a short capsule inside one thick bumper ring.
const practicePod: Model = (light) => {
  const pal = ND,
    m = new Yard(light);
  m.body(
    [
      [-9, 4, 3.6, 5.4],
      [-4, 5.6, 4.8, 5.4],
      [4, 5.6, 4.8, 5.4],
      [9, 3.4, 3, 5],
    ],
    pal.body,
    12,
  );
  meshHoop(m.mesh, [5, 0, 5.4], [1, 0, 0], 8, 5.4, 3, pal.trim, 20);
  m.ball([1, 0, 8.6], [4.6, 3.6, 3.4], GLASS, 16, 8);
  for (const s of [1, -1]) m.port(-12, -7, s * 2.9, 5, 2.1, pal.trim);
  return m.built(1.2);
};
// Loom ship: one great cloth beam wound in stripes across the hull, the cab ahead of it.
const loomship: Model = (light) => {
  const pal = ND,
    m = new Yard(light);
  m.hull(
    [
      [-14, 5, 1, 7.4, 1.8],
      [4, 5, 1, 7.4, 1.8],
      [14, 2.8, 2, 5.4, 1.2],
    ],
    pal.body,
  );
  m.canopy(4, 12, 3.8, 6.8, 10.2, 0.6, 1.4);
  const cuts = [-13, -8, -3, 3, 8, 13];
  for (let i = 0; i < 5; i++)
    meshTube(
      m.mesh,
      [-4, cuts[i]!, 7],
      [-4, cuts[i + 1]!, 7],
      5.4,
      5.4,
      i % 2 ? pal.body : pal.lamp,
      16,
    );
  for (const s of [1, -1]) {
    meshTube(m.mesh, [-4, s * 13, 7], [-4, s * 15, 7], 7, 7, pal.trim, 16);
    m.port(-16.6, -12, s * 2.7, 4.2, 2.1, pal.trim);
  }
  return m.built(1);
};
// A pair of flat wings `t` thick, a little thinner at the tips.
const slabWing = (m: Yard, plan: Planform, z: number, t: number, tones: Tones) =>
  thick(m, plan, z, z + t, z + t * 0.8, tones);
// Grower: a short hull under a round garden dome, with a solar panel on a strut each side.
const grower: Model = (light) => {
  const pal = SUN,
    m = new Yard(light);
  m.hull(
    [
      [-11, 5, 1, 7, 1.8],
      [-6, 6.2, 0.6, 8, 2],
      [5, 6.2, 0.6, 8, 2],
      [12, 3.2, 1.4, 5, 1.2],
    ],
    pal.body,
  );
  m.drum(-1.5, 0, 7.4, 9.2, 5, pal.trim, 16);
  m.ball([-1.5, 0, 9.2], [4.4, 4.4, 4], GLASS, 20, 10);
  slabWing(
    m,
    [
      [1, 5.6],
      [1, 9],
      [-3, 9],
      [-3, 5.6],
    ],
    4,
    2,
    pal.trim,
  );
  slabWing(
    m,
    [
      [5, 8.6],
      [5, 19],
      [-7, 19],
      [-7, 8.6],
    ],
    4,
    1.8,
    pal.acc,
  );
  slabWing(
    m,
    [
      [-0.2, 8.6],
      [-0.2, 19.3],
      [-1.8, 19.3],
      [-1.8, 8.6],
    ],
    3.9,
    2.3,
    pal.trim,
  );
  for (const s of [1, -1]) m.port(-12.6, -9, s * 2.6, 3.8, 1.9, pal.trim);
  return m.built(1.05);
};
// Ore hauler: a rounded cab hull with an ore bin at each wing tip. The miner's bins carry drill
// cones; the stranded hauler has a signal dish.
const hauler =
  (drill: boolean): Model =>
  (light) => {
    const pal = CART,
      m = new Yard(light);
    m.hull(
      [
        [-16, 6, 1, 9.4, 2],
        [-8, 7.4, 1, 10, 2.2],
        [6, 6.6, 1, 9.6, 2.2],
        [13, 4.8, 1.8, 7, 1.6],
      ],
      pal.body,
    );
    thick(
      m,
      [
        [5, 6],
        [1, 15],
        [-9, 15],
        [-12, 6],
      ],
      2.6,
      7.6,
      6,
      pal.trim,
    );
    for (const s of [1, -1]) {
      m.hull(
        [
          [-14, 4.2, 0.6, 9.4, 1.8],
          [2, 4.2, 0.6, 9.4, 1.8],
          [7, 2.8, 1.4, 7, 1.4],
        ],
        pal.trim,
      );
      m.box(-12.5, 3.5, s * 12.4, s * 20.4, 1, 9, pal.body);
      m.box(-11, 2, s * 14, s * 18.8, 8.4, 9.6, pal.acc);
      if (drill) m.pod(3.5, 11, s * 16.4, 5, 3.9, pal.trim, { r1: 1.5, sides: 10 });
      m.port(-15.5, -12, s * 16.4, 5, 2.7, pal.trim);
    }
    m.canopy(2, 11, 4.4, 8.6, 11.8);
    if (!drill) {
      m.drum(-8, 0, 9, 11.4, 1.4, pal.trim);
      meshTube(m.mesh, [-8, 0, 11.4], [-8, 0, 13.6], 1.6, 4.4, pal.acc, 14);
    } else m.lamp(-6, 0, 10, 2, pal.lamp, pal.trim);
    return m.built(1);
  };
// The Blocker: a broad wedge of a hull with side intakes, a high rear spoiler and two high beams.
const blocker: Model = (light) => {
  const pal = CHARTREUSE,
    m = new Yard(light);
  m.hull(
    [
      [-14, 9.4, 1, 9, 2.4],
      [-3, 9.4, 1, 9, 2.4],
      [2, 8.6, 1, 7.6, 2],
      [13, 8, 1, 6.2, 1.6],
    ],
    pal.body,
  );
  for (const s of [1, -1]) {
    m.box(-12, 1, s * 9, s * 12.6, 1.2, 7.6, pal.trim);
    m.port(-17, -12.5, s * 5, 4.8, 3, pal.trim);
    m.box(-15, -11.5, s * 6.6, s * 8.4, 8, 14, pal.trim);
    m.lamp(11, s * 5.6, 5.8, 2.2, pal.lamp, pal.trim);
  }
  m.box(-17.5, -10.5, -14, 14, 13, 14.8, pal.body);
  m.box(4, 11, -2.6, 2.6, 5.6, 8.6, pal.trim);
  m.canopy(-8, 3, 5, 8.4, 11.8, 0.6, 1.6);
  return m.built(0.95);
};
// Tug: a short hull behind a full-height push block, with a ducted lift fan on each side.
const tug: Model = (light) => {
  const pal = CART,
    m = yard(light, pal, {
      length: 22,
      width: 11,
      height: 7,
      cabin: [-0.24, 0.26],
      cabinHeight: 3.4,
      taper: 0.02,
      nose: 1,
      engine: 0.2,
    });
  m.hull(
    [
      [10.5, 11, 0, 9.4, 2.6],
      [13.5, 11, 0, 9.4, 2.6],
    ],
    pal.trim,
  );
  thick(
    m,
    [
      [4, 5],
      [3, 10],
      [-7, 10],
      [-8, 5],
    ],
    3,
    6.4,
    5.6,
    pal.trim,
  );
  for (const s of [1, -1]) {
    meshRing(m.mesh, [-2, s * 14.4], 4.6, 6.8, 2.6, 7, pal.body, 24);
    m.drum(-2, s * 14.4, 3, 5.4, 4.7, JET, 20);
    m.drum(-2, s * 14.4, 5, 7.2, 1.6, pal.lamp);
  }
  return m.built(1.05);
};
// Courier: a slim pointed hull through one large engine ring at the stern.
const courier =
  (pal: Palette, k: number, lamp = true): Model =>
  (light) => {
    const m = new Yard(light);
    m.hull(
      [
        [-11, 3, 3, 8.4, 1.4],
        [-3, 4.8, 1.8, 9.2, 2],
        [6, 4.8, 1.8, 9, 2],
        [18, 1.6, 3, 5.4, 0.7],
      ],
      pal.body,
    );
    meshHoop(m.mesh, [-8, 0, 5.8], [1, 0, 0], 10.4, 7.4, 5, pal.trim, 20);
    m.box(-9.6, -6.4, -8, 8, 4.8, 6.8, pal.trim);
    m.canopy(0, 11, 3.6, 8.4, 11.6, 0.6, 1.5);
    m.port(-14, -10, 0, 5.8, 2.7, pal.trim);
    if (lamp) m.lamp(-3, 0, 9.2, 1.7, pal.lamp, pal.trim);
    return m.built(k);
  };
// Trainee: an arrowhead hull under one long canopy with two seats, three engines in a Y at the stern.
const trainee: Model = (light) => {
  const pal = SLATE_BLUE,
    m = new Yard(light);
  m.hull(
    [
      [-9, 5, 1.6, 9, 2],
      [4, 5, 1.6, 9, 2],
      [16, 2, 2.6, 5.4, 0.9],
    ],
    pal.body,
  );
  m.canopy(-5, 11, 3.9, 8, 12, 0.5, 1.5);
  m.box(0.4, 2.4, -4.3, 4.3, 7.6, 12.6, pal.trim);
  for (const [w, z] of [
    [8.6, 3.2],
    [-8.6, 3.2],
    [0, 12],
  ] as const) {
    m.box(
      -10,
      -6,
      Math.min(w, 0) - (w ? 0 : 1.4),
      Math.max(w, 0) + (w ? 0 : 1.4),
      Math.min(z, 6) - 1,
      Math.max(z, 4) + 0.6,
      pal.body,
    );
    m.pod(-13, -4, w, z, 3.3, pal.trim);
    m.pod(-4, -1, w, z, 3.3, pal.trim, { r1: 1.4 });
    m.port(-15.4, -12, w, z, 2.6, pal.body);
  }
  return m.built(1.08);
};
// A guide beacon standing on the deck at (l, z).
const beacon = (m: Yard, pal: Palette, l: number, z: number) => {
  meshTube(m.mesh, [l, 0, z], [l, 0, z + 8.4], 4, 2.6, pal.body, 12);
  m.drum(l, 0, z + 8.4, z + 11.8, 3, pal.lamp);
  m.drum(l, 0, z + 11.8, z + 13.2, 3.7, pal.trim);
};
// Beacon tender: two side hulls carry the cab and an upright guide beacon between them.
const tender: Model = (light) => {
  const pal = AN,
    m = new Yard(light);
  for (const s of [1, -1]) {
    side(
      m,
      s * 9.4,
      [
        [-13, 3.4, 0.8, 7.4, 1.4],
        [6, 3.4, 0.8, 7.4, 1.4],
        [13, 1.9, 1.6, 4.8, 0.8],
      ],
      pal.trim,
    );
    m.port(-16, -11, s * 9.4, 4.2, 2.6, pal.body);
  }
  m.box(-11, 0, -7, 7, 1.8, 4.6, pal.body);
  m.hull(
    [
      [1, 6.4, 1.6, 8.6, 1.8],
      [7, 6.4, 1.6, 8.6, 1.8],
      [12, 4.4, 2.2, 5.6, 1.2],
    ],
    pal.body,
  );
  m.canopy(3, 11, 5, 7.4, 10.8, 0.6, 1.5);
  beacon(m, pal, -5.4, 4.2);
  return m.built(1.04);
};
// Current skimmer: a flat rounded hull with a canopy, broad swept fins and a crescent tail round
// one stern port, with buoys on deck for the tender.
const skimmer =
  (k: number, cargo = 0): Model =>
  (light) => {
    const pal = WH,
      m = new Yard(light);
    m.body(
      [
        [-14, 2.2, 1.6, 4.4],
        [-7, 5.4, 3, 4.2],
        [3, 6.4, 3.4, 4],
        [11, 4, 2.6, 4],
        [14.5, 2, 1.4, 4],
      ],
      pal.body,
    );
    thick(
      m,
      [
        [8, 5],
        [4, 12],
        [-4, 19.5],
        [-7, 19],
        [-5, 11],
        [-8, 5],
      ],
      2.2,
      5.6,
      3.4,
      pal.trim,
    );
    crescent(m, pal.trim);
    m.canopy(0, 10, 3.4, 6.2, 9);
    m.port(-19, -13, 0, 4.4, 2.2, pal.trim, 1.8);
    for (const w of [-3, 3].slice(0, cargo)) {
      m.drum(-5, w, 6, 9.2, 2.4, pal.trim);
      m.lamp(-5, w, 9.2, 1.7, pal.lamp);
    }
    return m.built(k);
  };
// The stranded lamp buoy: a small guide beacon, drawn the same at every heading. Its model is
// in view space, in the guide beacon's units; the producer fits it to `LAMP_BUOY_FIT`.
export const LAMP_BUOY_FIT = [28, 28] as const;
// The float's rim, where the tow line makes fast: its radius and height in the beacon's units.
export const LAMP_BUOY_RIM = { radius: 20, height: 2.5 } as const;
const lampBuoy: Model = (_light, lit) => ({ mesh: guideBeacon(lit ? "lit" : "dim"), mouths: [] });

// Glim's ship: a small round cabin on a navy float ring, with a big front window, a patched roof
// and a lantern on a short mast at the stern.
const GLIM: Palette = { ...AN, body: mat("#e6d3ac", "#bda680", "#94805f") };
const COPPER = mat("#c98d5e", "#a06c45", "#7a5033");
const glim: Model = (light) => {
  const pal = GLIM,
    m = new Yard(light);
  meshRing(m.mesh, [0, 0], 1.4, 4.4, 11.5, 6, pal.trim, 32);
  m.ball([0, 0, 6], [9, 8.2, 6.8], pal.body);
  m.body(
    [
      [3.4, 7, 5.3, 6.6],
      [7, 5.4, 4.2, 6.4],
      [9.8, 3, 2.4, 6],
    ],
    GLASS,
    20,
  );
  m.box(-4.4, 0.4, 1, 5.4, 9.8, 12.2, COPPER);
  for (const s of [1, -1]) m.port(-13.4, -7, s * 4, 4.6, 2.3, pal.trim);
  m.drum(-6.4, 0, 9, 15.4, 0.9, pal.trim, 10);
  m.drum(-6.4, 0, 15, 16, 2.6, pal.trim);
  m.drum(-6.4, 0, 16, 19, 1.9, pal.lamp);
  meshTube(m.mesh, [-6.4, 0, 19], [-6.4, 0, 21.4], 3, 0.6, pal.trim, 12);
  return m.built(1.12);
};

export type CraftGalaxy = FriendlyManifest | "phantom";
export type FriendlyCraft = {
  // The craft's name in its ids, `craft-{name}-{k}`.
  name: string;
  title: string;
  // The manifest that holds its rows, the public folder its files sit in, and its home galaxy.
  manifest: CraftGalaxy;
  folder: Exclude<CraftGalaxy, "core">;
  galaxy: Exclude<CraftGalaxy, "core">;
  model: Model;
  // A stranded craft ships a tow point per heading in place of jets and a nose.
  stranded?: true;
  // Blink frames A (lamp lit) and B (lamp dark) at every heading.
  blink?: true;
  // Drawn the same at every heading, from a model in view space.
  fixed?: true;
};

type Home = Exclude<CraftGalaxy, "core">;
const stranded = (name: string, title: string, galaxy: Home, model: Model): FriendlyCraft => ({
  name: `stranded-${name}`,
  title: `Stranded ${title}`,
  manifest: galaxy,
  folder: galaxy,
  galaxy,
  model,
  stranded: true,
});
const lifeboat = (name: string, title: string, galaxy: Home, model: Model): FriendlyCraft => ({
  ...stranded(name, title, galaxy, model),
  blink: true,
});
// A finale ally: its rows sit in Phantom's manifest.
const ally = (name: string, title: string, galaxy: Home, model: Model): FriendlyCraft => ({
  name,
  title,
  manifest: "phantom",
  folder: "phantom",
  galaxy,
  model,
});

export const friendlyCrafts = (): FriendlyCraft[] => [
  {
    name: "miner",
    title: "Mica's mining ship",
    manifest: "core",
    folder: "cartwheel",
    galaxy: "cartwheel",
    model: hauler(true),
  },
  {
    name: "pip",
    title: "Pip's courier",
    manifest: "core",
    folder: "andromeda",
    galaxy: "andromeda",
    model: courier(AN, 1.1),
  },
  {
    name: "glim",
    title: "Glim's ship",
    manifest: "andromeda",
    folder: "andromeda",
    galaxy: "andromeda",
    model: glim,
  },
  stranded("scrap-barge", "scrap barge", "sunflower", barge(SCRAP, 1, true)),
  lifeboat("seed-pod", "seed pod", "sunflower", seedPod),
  {
    name: "visitor1",
    title: "Visitor 1",
    manifest: "cartwheel",
    folder: "cartwheel",
    galaxy: "cartwheel",
    model: visitorOne,
  },
  {
    name: "visitor2",
    title: "Visitor 2",
    manifest: "cartwheel",
    folder: "cartwheel",
    galaxy: "cartwheel",
    model: coach(PERIWINKLE),
  },
  {
    name: "blocker",
    title: "Blocker",
    manifest: "cartwheel",
    folder: "cartwheel",
    galaxy: "cartwheel",
    model: blocker,
  },
  stranded("hauler", "hauler", "cartwheel", hauler(false)),
  lifeboat("ore-pod", "ore pod", "cartwheel", pod(CART, "wheel")),
  stranded("current-skimmer", "current skimmer", "whirlpool", sailSkimmer),
  lifeboat("whirlpool-pod", "whirlpool pod", "whirlpool", pod(WH, "drum")),
  {
    name: "glider",
    title: "Elder Loom's saucer",
    manifest: "needle",
    folder: "needle",
    galaxy: "needle",
    model: saucer,
  },
  stranded("glider", "glider", "needle", lensSaucer),
  lifeboat("needle-pod", "needle pod", "needle", pod(ND, "needle")),
  stranded("courier", "courier", "andromeda", courier(SLATE_BLUE, 1.1, false)),
  { ...lifeboat("lamp-buoy", "lamp buoy", "andromeda", lampBuoy), fixed: true },
  lifeboat("traveler-pod", "traveler pod", "phantom", pod(PH, "y")),
  ally("barge", "Clover's barge", "sunflower", clover),
  ally("grower", "Grower", "sunflower", grower),
  ally("crane", "Crane", "sunflower", crane),
  ally("salvager", "Salvager", "sunflower", salvager),
  ally("driller", "Driller", "cartwheel", driller),
  ally("tug", "Tug", "cartwheel", tug),
  ally("buoytender", "Buoy tender", "whirlpool", skimmer(1.15, 2)),
  ally("voronguide", "Voron guide", "whirlpool", skimmer(0.85)),
  ally("reed", "Reed's ring ship", "needle", reed),
  ally("student", "Student", "needle", student),
  ally("loomship", "Loom ship", "needle", loomship),
  ally("avipracticeglider", "Avi practice glider", "needle", practicePod),
  ally("trainee", "Trainee", "andromeda", trainee),
  ally("beacontender", "Beacon tender", "andromeda", tender),
  ally("courierrunner", "Courier runner", "andromeda", courier(AN, 0.86)),
];
