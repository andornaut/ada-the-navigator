// Enemy fleet models (art/enemy-redesign.md): each ship is one set of connected solids in mesh
// space (forward +x, port +y, up +z), authored in display px at game scale and scaled to its
// contract span by the producer. Helpers take stations `l` along the hull, half-breadths `w` to
// port and heights `z`.
import type { Point } from "./projection.ts";
import {
  LIGHT,
  type Mesh,
  meshBall,
  meshBox,
  meshDome,
  meshExtrude,
  meshFace,
  meshLoft,
  meshScale,
  meshTube,
  type Tones,
} from "./solid.ts";

export const FLEET_FAMILIES = ["coral", "claim", "garnet", "needle"] as const;
export type FleetFamily = (typeof FLEET_FAMILIES)[number];
export type JetRamps = { outer: [string, string]; core: [string, string] };
// A family's materials, each in three flat tones. The industrial stems' role paint (`cargo`,
// `saddle`, `mining`, `scoop`, `metal`) is the same in every family.
export type Paint = {
  hull: Tones;
  plate: Tones;
  turret: Tones;
  collar: Tones;
  gun: Tones;
  glow: Tones;
  dark: Tones;
  cargo: Tones;
  saddle: Tones;
  mining: Tones;
  scoop: Tones;
  metal: Tones;
  // Cold armour of the frigates, and its shaded underside.
  armour: Tones;
  under: Tones;
  // Cold armour of the capitals, and its shaded keel.
  capital: Tones;
  keel: Tones;
  // The interceptor's deep hull (the hull's side tone as a top), its darker tail block (the
  // hull's rear tone as a top) and its tip caps (the salvage plate).
  deep: Tones;
  tail: Tones;
  cap: Tones;
};

const INK = [0x18, 0x14, 0x25] as const;
const hex = (channels: readonly number[]) =>
  `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
// `colour` at strength k over ink.
export function shade(colour: string, k: number): string {
  return hex(
    [1, 3, 5].map((at, i) =>
      Math.round(parseInt(colour.slice(at, at + 2), 16) * k + INK[i]! * (1 - k) * 0.55),
    ),
  );
}
const mat = (top: string): Tones => [top, shade(top, 0.76), shade(top, 0.56)];
// A material's turned top: of two mirrored level faces, the one the light favours less is one
// soft step darker, as Ada's two wing tops are.
export const turned = (tones: Tones): Tones => [shade(tones[0], 0.88), tones[1], tones[2]];
// An emitter keeps its colour on lit and left faces.
const glow = (colour: string): Tones => [colour, colour, shade(colour, 0.85)];

const AMBER: Tones = ["#f0bd68", "#b98a40", "#8a6630"];
const VISOR: Tones = ["#2a2433", "#1e1a26", "#16131c"];
const paint = (
  hull: Tones,
  plate: string,
  turret: string,
  gun: Tones,
  dark: Tones,
  armour: Tones,
  capital: Tones,
): Paint => ({
  hull,
  plate: mat(plate),
  turret: mat(turret),
  collar: mat(shade(turret, 0.78)),
  gun,
  glow: glow(gun[0]),
  dark,
  cargo: ["#8a9db2", "#516681", "#3b4c64"],
  saddle: ["#6c6383", "#45435a", "#24263b"],
  mining: ["#65a097", "#467971", "#355d58"],
  scoop: ["#3a6864", "#294946", "#1f3836"],
  metal: mat("#a1aaa0"),
  armour,
  under: [armour[1], armour[2], shade(armour[2], 0.8)],
  capital,
  keel: [capital[1], capital[2], shade(capital[2], 0.8)],
  deep: mat(hull[1]),
  tail: mat(hull[2]),
  cap: mat(plate),
});

export const FLEET_PAINT: Readonly<Record<FleetFamily, Paint>> = {
  coral: paint(
    ["#d68b72", "#a8654f", "#7f4b3d"],
    "#e6a890",
    "#c27a62",
    AMBER,
    VISOR,
    ["#809caa", "#58717f", "#405563"],
    ["#777f9c", "#555c77", "#394159"],
  ),
  claim: paint(
    ["#bd7042", "#924e28", "#703921"],
    "#b5a998",
    "#a95e30",
    ["#fa6d38", "#bc4524", "#8c331b"],
    ["#2b1d1c", "#1f1514", "#17100f"],
    ["#8d9f89", "#627967", "#43594b"],
    ["#788e85", "#536d65", "#38524d"],
  ),
  garnet: paint(
    ["#e47485", "#b0495b", "#823643"],
    "#deb7b6",
    "#c65c6d",
    AMBER,
    VISOR,
    ["#9b91af", "#706985", "#514c68"],
    ["#8584aa", "#5c5e83", "#3e4165"],
  ),
  needle: paint(
    ["#d65b6c", "#a14350", "#75313a"],
    "#d7cfc9",
    "#b44858",
    AMBER,
    VISOR,
    ["#879eaf", "#607889", "#40586a"],
    ["#887b9c", "#605573", "#443952"],
  ),
};

// Speed jet ramps, slow to fast, per family.
export const FLEET_JETS: Readonly<Record<FleetFamily, JetRamps>> = {
  coral: { outer: ["#b8644c", "#f0a07c"], core: ["#d68b72", "#ffe2c8"] },
  claim: { outer: ["#bc4524", "#fa6d38"], core: ["#fa6d38", "#ffebda"] },
  garnet: { outer: ["#c1445c", "#fb8898"], core: ["#e47485", "#ffe0e0"] },
  needle: { outer: ["#993847", "#ed7477"], core: ["#d65b6c", "#ffe7e9"] },
};

// ------------------------------------------------------------------ authoring helpers

// Box from station l0 to l1, breadth w0 to w1 and height z0 to z1.
function bx(
  mesh: Mesh,
  l0: number,
  l1: number,
  w0: number,
  w1: number,
  z0: number,
  z1: number,
  tones: Tones,
): void {
  meshBox(mesh, [l0, w0, z0], [l1, w1, z1], tones);
}

// Hull station: l, half-breadth, keel and deck heights, then the deck chamfer's drop and inset.
type Station = readonly [l: number, hw: number, zb: number, zt: number, cz?: number, cw?: number];

const section = ([l, hw, zb, zt, cz = 0, cw = 0]: Station, w0: number): Point[] => [
  [l, w0 - hw, zb],
  [l, w0 + hw, zb],
  [l, w0 + hw, zt - cz],
  [l, w0 + hw - cw, zt],
  [l, w0 - hw + cw, zt],
  [l, w0 - hw, zt - cz],
];

// Hull lofted through its stations, centred on breadth w0.
function hull(mesh: Mesh, stations: readonly Station[], tones: Tones, w0 = 0): void {
  meshLoft(
    mesh,
    stations.map((station) => section(station, w0)),
    tones,
  );
}

// A pair of wings from a one-side planform of (l, w), t thick with its underside at z.
function wing(
  mesh: Mesh,
  plan: readonly (readonly [number, number])[],
  z: number,
  t: number,
  tones: Tones,
): void {
  for (const side of [1, -1]) {
    meshExtrude(
      mesh,
      plan.map(([l, w]): Point => [l, side * w, z]),
      [0, 0, t],
      tones,
    );
  }
}

// A pair of thick tapering wings from a one-side planform of (l, w): underside at zb, top at
// zr on the root and zt on the tip. Returns the top's height at breadth w.
function wedge(
  mesh: Mesh,
  plan: readonly (readonly [number, number])[],
  zb: number,
  zr: number,
  zt: number,
  tones: Tones,
): (w: number) => number {
  const breadths = plan.map(([, w]) => w);
  const [w0, w1] = [Math.min(...breadths), Math.max(...breadths)];
  const top = (w: number) => zr + ((zt - zr) * (Math.abs(w) - w0)) / (w1 - w0);
  for (const side of [1, -1]) {
    const points = plan.map(([l, w]) => [l, side * w] as const);
    const area = points.reduce((sum, a, i) => {
      const b = points[(i + 1) % points.length]!;
      return sum + a[0] * b[1] - b[0] * a[1];
    }, 0);
    const sign = area > 0 ? 1 : -1;
    const upper = points.map(([l, w]): Point => [l, w, top(w)]);
    const lower = points.map(([l, w]): Point => [l, w, zb]);
    meshFace(mesh, upper, [0, 0, 1], tones);
    meshFace(mesh, lower, [0, 0, -1], tones);
    for (const [i, a] of points.entries()) {
      const j = (i + 1) % points.length;
      const b = points[j]!;
      meshFace(
        mesh,
        [lower[i]!, lower[j]!, upper[j]!, upper[i]!],
        [sign * (b[1] - a[1]), sign * (a[0] - b[0]), 0],
        tones,
      );
    }
  }
  return top;
}

// Fore-and-aft tube at breadth w and height z: radius r at its aft end l0 and r1 at l1.
function pod(
  mesh: Mesh,
  l0: number,
  l1: number,
  w: number,
  z: number,
  r: number,
  tones: Tones,
  sides: number,
  ends: { r1?: number; aft?: Tones } = {},
): void {
  meshTube(mesh, [l0, w, z], [l1, w, z], r, ends.r1 ?? r, tones, sides, {
    ...(ends.aft ? { cap0: ends.aft } : {}),
  });
}

// ------------------------------------------------------------------ craft

// One solid group of a craft. A `loose` part breaks off whole in the destruction effect; the
// others break along the craft's wedge cuts.
export type FleetPart = { name: string; loose?: true; mesh: Mesh };
// A drive mouth: the centre of its aft disc and the disc's radius. On a ship with several engine
// hardpoints, `hardpoint` is the engine that drives it.
export type FleetMouth = { at: Point; radius: number; hardpoint?: string };
// An aimed weapon mount: the centre of its collar's foot on the deck, and the collar's radius.
export type FleetMount = { at: Point; radius: number };
// A frigate's or capital's hardpoints. A block is an engine or the command tower: one hardpoint
// about `at`, with its solids intact and wrecked. Each weapon mount stands on the deck at `at`;
// `capped` mounts also have a capped plate for the route positions that leave them unarmed. Ids
// follow the shipped layout: `port` and every `-left` id are to port on screen, at negative
// breadth.
export type FleetBlock = {
  id: string;
  role: "engine" | "command";
  at: Point;
  intact: Mesh;
  destroyed: Mesh;
};
// A fixed front gun, the Multi-Laser: a flush port at the prow that fires along the facing only. Its solids
// intact and destroyed are about `at`, and `muzzle` is the centre of its emitter face.
export type FleetLaser = { id: string; at: Point; muzzle: Point; intact: Mesh; destroyed: Mesh };
export type FleetHeavy = {
  blocks: FleetBlock[];
  mounts: { id: string; at: Point; capped: boolean }[];
  lasers?: FleetLaser[];
};
export type FleetCraft = {
  archetype: "swarm" | "fighter" | "interceptor" | "retaliator" | "frigate" | "capital";
  // The frame key of the shipped rows the craft replaces: `enemy-{stem}-{index}`.
  stem: string;
  // The sidecar key and file stem.
  key: string;
  // The hull's own lateral span in Ada widths, when not its archetype's contract span.
  span?: number;
  design: string;
  // `parts` lit from heading 0. A craft with `lit` draws each heading from `lit(light)`, with the
  // view's light turned back into mesh space by that heading: its lit canopy and turned tops.
  parts: FleetPart[];
  lit?: (light: Point) => FleetPart[];
  // The frame when larger than the fitted one, so the craft keeps its shipped display size.
  minFrame?: number;
  mouths: FleetMouth[];
  // The shot origin of a craft whose weapon is a hull port: the centre of the flush port.
  muzzle?: Point;
  // The aimed launcher of a retaliator, which carries the `pod` top.
  mount?: FleetMount;
  // A retaliator's fixed front Multi-Laser: one flush prow port on the centreline, ahead of the
  // launcher, that fires along the facing only. It is never destroyed.
  ports?: FleetLaser[];
  // The engines, command tower and weapon mounts of a frigate or capital.
  heavy?: FleetHeavy;
  // The families that fly the craft, when not all of them.
  families?: readonly FleetFamily[];
  // Where a family's rows go when not under `stem` in the family's own manifest.
  rows?: Partial<Record<FleetFamily, { stem: string; manifest?: "whirlpool" | "phantom" }>>;
  // The material of the destruction flecks.
  fleck: Tones;
  // Destruction wedge cut angles in degrees about the origin, forward at -90 and port at 0.
  cuts: number[];
};

// Small craft are drawn 1.35 times their authored height.
const TALL = 1.35;
const solid = (name: string, build: (mesh: Mesh) => void, loose = false): FleetPart => {
  const mesh: Mesh = [];
  build(mesh);
  return { name, mesh, ...(loose ? { loose: true as const } : {}) };
};
const part = (name: string, build: (mesh: Mesh) => void, loose = false): FleetPart => {
  const { mesh, ...rest } = solid(name, build, loose);
  return { ...rest, mesh: meshScale(mesh, [1, 1, TALL]) };
};
const mouth = (l: number, w: number, z: number, radius: number): FleetMouth => ({
  at: [l, w, z * TALL],
  radius,
});

// Pincer drone: blunt slug, one plate band, two forward-swept blades, a drive cone and a flush
// nose port for the Laser.
function pincer(p: Paint): FleetCraft {
  return {
    archetype: "swarm",
    stem: "swarm",
    key: "fleetSwarm",
    design: "Pincer drone",
    parts: [
      part("body", (m) => {
        hull(
          m,
          [
            [6.5, 1.4, 1.2, 3.0, 0.5, 0.5],
            [3.5, 2.6, 0.8, 4.2, 0.9, 0.9],
            [-3.5, 2.6, 0.8, 4.2, 0.9, 0.9],
          ],
          p.hull,
        );
        bx(m, -1.6, 0.8, -2.8, 2.8, 0.7, 4.4, p.plate);
        wing(
          m,
          [
            [-3.5, 2.4],
            [2.0, 7.5],
            [5.0, 7.5],
            [-0.2, 2.4],
          ],
          1.6,
          1.1,
          p.hull,
        );
        bx(m, 6.2, 6.9, -1.0, 1.0, 1.5, 2.8, p.gun);
      }),
      part(
        "drive",
        (m) => pod(m, -6.8, -3.2, 0, 2.5, 2.7, p.dark, 12, { r1: 1.6, aft: p.glow }),
        true,
      ),
      part("visor", (m) => bx(m, 2.3, 4.1, -1.4, 1.4, 3.6, 4.5, p.dark), true),
    ],
    mouths: [mouth(-6.8, 0, 2.5, 2.7)],
    muzzle: [6.9, 0, 2.15 * TALL],
    fleck: p.hull,
    cuts: [-90, -10, 80, 170],
  };
}

// Arrowhead: wedge fuselage, two swept wings, an engine pod on each wing and three flush ports
// for the Multi-Laser at the nose and wing roots.
function arrowhead(p: Paint): FleetCraft {
  return {
    archetype: "fighter",
    stem: "fighter",
    key: "fleetFighter",
    design: "Arrowhead",
    parts: [
      part("body", (m) => {
        hull(
          m,
          [
            [12, 0.9, 1.4, 2.6],
            [6, 2.2, 0.9, 4.0, 0.8, 0.7],
            [-5, 2.8, 0.6, 4.6, 0.9, 0.8],
            [-10, 2.4, 0.8, 4.2, 0.8, 0.7],
          ],
          p.hull,
        );
        wing(
          m,
          [
            [3, 2],
            [-3, 9.4],
            [-9, 9.4],
            [-8.5, 2],
          ],
          1.4,
          1.1,
          p.plate,
        );
        bx(m, 11.6, 12.4, -1.05, 1.05, 1.3, 2.7, p.gun);
        for (const side of [1, -1]) {
          bx(m, 0.2, 2.4, side * 3.3, side * 4.8, 1.5, 2.9, p.gun);
        }
      }),
      ...[1, -1].map((side) =>
        part(
          side === 1 ? "port engine" : "starboard engine",
          (m) => {
            pod(m, -11.5, -2.5, side * 5.6, 3.4, 1.7, p.dark, 10, { aft: p.glow });
            pod(m, -2.5, -1.0, side * 5.6, 3.4, 1.7, p.dark, 10, { r1: 0.8 });
          },
          true,
        ),
      ),
      part("visor", (m) => bx(m, 1, 5, -1.3, 1.3, 3.8, 4.9, p.dark), true),
    ],
    mouths: [mouth(-11.5, 5.6, 3.4, 1.7), mouth(-11.5, -5.6, 3.4, 1.7)],
    // The fan of three leaves from the nose port.
    muzzle: [12.4, 0, 2 * TALL],
    fleck: p.hull,
    cuts: [-90, -25, 55, 125, 205],
  };
}

// Ada's hull construction: a vertical skirt round a mirrored plan, a flat floor, planar upper
// faces up to a ridge and a stern face. `plan` is the port outline from the nose (at w 0) aft;
// each of `tops` is a port upper face, mirrored to starboard.
function ridged(
  mesh: Mesh,
  plan: readonly (readonly [number, number])[],
  skirt: number,
  tops: readonly (readonly Point[])[],
  stern: readonly Point[],
  tones: Tones,
): void {
  const ring: (readonly [number, number])[] = [
    ...plan,
    ...plan
      .toReversed()
      .filter(([, w]) => w > 1e-9)
      .map(([l, w]) => [l, -w] as const),
  ];
  const area = ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0);
  const sign = area > 0 ? 1 : -1;
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length]!;
    meshFace(
      mesh,
      [
        [a[0], a[1], 0],
        [b[0], b[1], 0],
        [b[0], b[1], skirt],
        [a[0], a[1], skirt],
      ],
      [sign * (b[1] - a[1]), sign * (a[0] - b[0]), 0],
      tones,
    );
  }
  meshFace(
    mesh,
    ring.map(([l, w]): Point => [l, w, 0]),
    [0, 0, -1],
    tones,
  );
  for (const face of tops) {
    for (const side of [1, -1]) {
      meshFace(
        mesh,
        face.map(([l, w, z]): Point => [l, side * w, z]),
        [0, 0, 1],
        tones,
      );
    }
  }
  meshFace(mesh, stern, [-1, 0, 0], tones);
}

// Each face split by the plane n . p = d; the part where n . p >= d takes `tones`.
function paintRegion(mesh: Mesh, n: Point, d: number, tones: Tones): Mesh {
  const side = (p: Point) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d;
  return mesh.flatMap((face) =>
    [1, -1].flatMap((sign) => {
      const points: Point[] = [];
      for (const [i, p] of face.points.entries()) {
        const q = face.points[(i + 1) % face.points.length]!;
        const [sp, sq] = [sign * side(p), sign * side(q)];
        if (sp >= 0) points.push(p);
        if (sp >= 0 !== sq >= 0) {
          const t = sp / (sp - sq);
          points.push([
            p[0] + (q[0] - p[0]) * t,
            p[1] + (q[1] - p[1]) * t,
            p[2] + (q[2] - p[2]) * t,
          ]);
        }
      }
      const ring = points.filter(
        (p, i) => Math.hypot(...p.map((v, k) => v - points[(i + 1) % points.length]![k]!)) > 1e-9,
      );
      return ring.length >= 3
        ? [{ ...face, points: ring, tones: sign === 1 ? tones : face.tones }]
        : [];
    }),
  );
}

// A tapering slab from a root chord (leading `rl`, trailing `rt`) at (w0, z0) to a tip chord
// (`tl`, `tt`) `span` along the unit direction (dw, dz) across the hull: `thick` at the root and
// half that at the tip.
function slab(
  mesh: Mesh,
  { rl, rt, tl, tt }: { rl: number; rt: number; tl: number; tt: number },
  [w0, z0]: readonly [number, number],
  [dw, dz]: readonly [number, number],
  span: number,
  thick: number,
  tones: Tones,
): void {
  const [nw, nz] = [-dz, dw];
  const at = (l: number, s: number, d: number): Point => [
    l,
    w0 + dw * s + nw * d,
    z0 + dz * s + nz * d,
  ];
  const [h0, h1] = [thick / 2, thick / 4];
  const up = [at(rl, 0, h0), at(tl, span, h1), at(tt, span, h1), at(rt, 0, h0)];
  const down = [at(rl, 0, -h0), at(tl, span, -h1), at(tt, span, -h1), at(rt, 0, -h0)];
  meshFace(mesh, up, [0, nw, nz], tones);
  meshFace(mesh, down, [0, -nw, -nz], tones);
  const mid = [(rl + rt + tl + tt) / 4, w0 + (dw * span) / 2, z0 + (dz * span) / 2] as const;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const quad = [up[i]!, up[j]!, down[j]!, down[i]!];
    const c = quad.reduce((a, b) => [a[0] + b[0] / 4, a[1] + b[1] / 4, a[2] + b[2] / 4], [0, 0, 0]);
    meshFace(mesh, quad, [c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]], tones);
  }
}

// Of each mirrored pair of level faces in `materials`, the one `light` (in mesh space) favours
// less takes its material's turned top.
function turnTops(mesh: Mesh, light: Point, materials: readonly Tones[]): Mesh {
  const turns = new Map(materials.map((tones) => [tones, turned(tones)]));
  return mesh.map((face) => {
    const to = turns.get(face.tones);
    const [nx, ny, nz] = face.normal;
    if (!to || nz < 0.6 || Math.abs(ny) < 1e-6) return face;
    const lit = nx * light[0] + ny * light[1] + nz * light[2];
    const mirror = nx * light[0] - ny * light[1] + nz * light[2];
    return lit < mirror - 1e-9 ? { ...face, tones: to } : face;
  });
}

// Spear: a sharp diamond widest at mid-length with light tip caps, a ridge rising to a small
// canopy, a short tail boom, one swept fin per side canted 45 degrees up, a drive cone at the
// boom's end and a flush emitter nose cap for the Phaser. Authored at Ada's span and heights.
const SPEAR = {
  skirt: 1.2,
  nose: 42,
  tip: [-6, 21.44],
  root: [-21, 4.4],
  boom: 17.4,
  endWidth: 3.8,
  shoulder: [4, 8.0],
  apex: [-9, 14],
  rootTop: [2.6, 8.4],
  endTop: [2.4, 5.6],
  canopy: { l: 15, radii: [7.0, 5.0, 3.9], sink: 1.3 },
  // Leading edge of the fin root ahead of the boom's end, root and tip chords, the tip's sweep
  // aft of the root's leading edge, span, cant up from level and root thickness.
  fin: { fore: 15.5, chord: 11, tipChord: 4.6, sweep: 7.0, span: 12.0, cant: 45, thick: 2.0 },
  capFrom: 13.5,
  tailFrom: -9,
  noseCap: 6,
  cone: 3.6,
} as const;

function spear(p: Paint): FleetCraft {
  const s = SPEAR;
  const end = s.root[0] - s.boom;
  const N: Point = [s.nose, 0, s.skirt];
  const T: Point = [s.tip[0], s.tip[1], s.skirt];
  const R: Point = [s.root[0], s.root[1], s.skirt];
  const E: Point = [end, s.endWidth, s.skirt];
  const Sh: Point = [s.shoulder[0], 0, s.shoulder[1]];
  const Ap: Point = [s.apex[0], 0, s.apex[1]];
  const Rt: Point = [s.root[0], ...s.rootTop];
  const Et: Point = [end, ...s.endTop];
  // The ridge's height at station l: up from the nose to the shoulder, then on to the apex.
  const ridge = (l: number) =>
    l >= Sh[0]
      ? s.skirt + ((s.nose - l) / (s.nose - Sh[0])) * (Sh[2] - s.skirt)
      : Sh[2] + ((Sh[0] - l) / (Sh[0] - Ap[0])) * (Ap[2] - Sh[2]);
  const radius = s.endWidth * 0.85;
  const drive = { radius, z: Math.max(s.skirt + (Et[2] - s.skirt) * 0.35, radius * 0.75) };
  const lit = (light: Point): FleetPart[] => {
    const turn = (part: FleetPart) => ({
      ...part,
      mesh: turnTops(part.mesh, light, [p.deep, p.tail, p.cap]),
    });
    return [
      solid("body", (m) => {
        let hull: Mesh = [];
        ridged(
          hull,
          [[s.nose, 0], s.tip, s.root, [end, s.endWidth]],
          s.skirt,
          [
            [N, T, Sh],
            [Sh, T, Ap],
            [T, R, Ap],
            [R, Rt, Ap],
            [R, E, Et],
            [R, Et, Rt],
            [Rt, Et, [Et[0], 0, Et[2]], [Rt[0], 0, Rt[2]]],
            [Rt, [Rt[0], 0, Rt[2]], Ap],
          ],
          [
            [end, s.endWidth, 0],
            [end, s.endWidth, s.skirt],
            Et,
            [Et[0], -Et[1], Et[2]],
            [end, -s.endWidth, s.skirt],
            [end, -s.endWidth, 0],
          ],
          p.deep,
        );
        // The tail block inboard of the roots, the tip caps outboard of `capFrom` and the
        // emitter cap over the nose.
        hull = paintRegion(hull, [-1, 0, 0], -s.tailFrom, p.tail);
        for (const side of [1, -1]) hull = paintRegion(hull, [0, side, 0], s.capFrom, p.cap);
        hull = paintRegion(hull, [1, 0, 0], s.nose - s.noseCap, p.gun);
        m.push(...hull);
      }),
      solid(
        "canopy",
        (m) =>
          meshBall(
            m,
            [s.canopy.l, 0, ridge(s.canopy.l) - s.canopy.sink],
            s.canopy.radii,
            [p.saddle[0], p.dark[0], p.dark[1]],
            { light, terminator: 0.72 },
          ),
        true,
      ),
      solid("fins", (m) => {
        const f = s.fin;
        const rl = end + f.fore;
        const tl = rl - f.sweep;
        const chords = { rl, rt: rl - f.chord, tl, tt: tl - f.tipChord };
        const w0 = (s.endWidth + Et[1]) / 2 + 0.2;
        const z0 = s.skirt + (Et[2] - s.skirt) * 0.42;
        const cant = (f.cant * Math.PI) / 180;
        for (const side of [1, -1]) {
          slab(
            m,
            chords,
            [side * w0, z0],
            [side * Math.cos(cant), Math.sin(cant)],
            f.span,
            f.thick,
            p.cap,
          );
        }
      }),
      solid(
        "drive",
        (m) =>
          meshTube(
            m,
            [end - s.cone, 0, drive.z],
            [end + 0.4, 0, drive.z],
            drive.radius,
            drive.radius * 0.7,
            p.dark,
            14,
            { cap0: p.glow },
          ),
        true,
      ),
    ].map(turn);
  };
  return {
    archetype: "interceptor",
    stem: "interceptor",
    key: "fleetInterceptor",
    design: "Spear",
    parts: lit(LIGHT),
    lit,
    minFrame: 128,
    mouths: [{ at: [end - s.cone, 0, drive.z], radius: drive.radius }],
    muzzle: [s.nose, 0, s.skirt * 0.6],
    fleck: p.deep,
    cuts: [-90, -15, 75, 105, 195],
  };
}

// ------------------------------------------------------------------ weapon mounts

// Mount radius of a weapon top, and of the launcher in the Cargo Hauler's spine well.
const MOUNT_RADIUS = 4.6;
const WELL_RADIUS = 3.8;
const COLLAR_HEIGHT = 1.2;

// The round collar of a mount, standing on the deck at `at`: the mount's base.
export function collar(p: Paint, { at, radius }: FleetMount): Mesh {
  const mesh: Mesh = [];
  meshTube(mesh, at, [at[0], at[1], at[2] + COLLAR_HEIGHT], radius, radius, p.collar, 16);
  return mesh;
}
// The pivot of the mount's top: the centre of the collar's upper face.
export const mountPivot = ({ at }: FleetMount): Point => [at[0], at[1], at[2] + COLLAR_HEIGHT];

// A weapon top about its pivot at the origin, muzzle toward +x, with its shot origins. A top with
// round solids is built once per aim, with the light turned into its own space.
export type FleetTop = { mesh: Mesh; muzzles: Point[] };

// Rapid Missile `pod`: a low flat box launcher with two bright cells on its face and no barrel.
// Each cell is a shot origin.
export function podTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  bx(mesh, -0.85 * r, 0.95 * r, -0.85 * r, 0.85 * r, 0, 0.55 * r, p.turret);
  for (const side of [1, -1]) {
    bx(mesh, 0.95 * r, 1.1 * r, side * 0.12 * r, side * 0.7 * r, 0.1 * r, 0.46 * r, p.gun);
  }
  return {
    mesh,
    muzzles: [1, -1].map((side): Point => [1.1 * r, side * 0.41 * r, 0.28 * r]),
  };
}

// A destroyed mount: a low scorched stump with a breach.
export function stump(p: Paint, { at, radius }: FleetMount): Mesh {
  const mesh: Mesh = [];
  const top = at[2] + COLLAR_HEIGHT * 0.6;
  const breach: Tones = [p.dark[2], p.dark[2], p.dark[2]];
  meshTube(mesh, at, [at[0], at[1], top], radius, radius, p.dark, 16);
  meshTube(
    mesh,
    [at[0], at[1], top],
    [at[0], at[1], top + 0.1],
    0.6 * radius,
    0.6 * radius,
    breach,
    12,
  );
  return mesh;
}

// An unarmed mount: the collar closed by a low plate.
export function capped(p: Paint, mount: FleetMount): Mesh {
  const mesh = collar(p, mount);
  const [l, w, z] = mountPivot(mount);
  meshTube(mesh, [l, w, z], [l, w, z + 0.5], 0.7 * mount.radius, 0.7 * mount.radius, p.plate, 12);
  return mesh;
}

// Laser `gun`: one narrow block along the aim with a bright muzzle face.
export function gunTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  bx(mesh, -0.9 * r, 1.1 * r, -0.36 * r, 0.36 * r, 0, 0.62 * r, p.turret);
  bx(mesh, 1.1 * r, 1.3 * r, -0.3 * r, 0.3 * r, 0.1 * r, 0.52 * r, p.gun);
  return { mesh, muzzles: [[1.3 * r, 0, 0.31 * r]] };
}

// Heavy Missile `rail`: a dark sled carrying one large missile.
export function railTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  bx(mesh, -1.0 * r, 1.2 * r, -0.5 * r, 0.5 * r, 0, 0.3 * r, p.dark);
  pod(mesh, -0.9 * r, 0.9 * r, 0, 0.66 * r, 0.38 * r, p.plate, 12);
  pod(mesh, 0.9 * r, 1.6 * r, 0, 0.66 * r, 0.38 * r, p.gun, 12, { r1: 0.06 * r });
  return { mesh, muzzles: [[1.6 * r, 0, 0.66 * r]] };
}

// Scattershot `spread`: a flared fan body with a wide bright mouth. Five shot origins span the
// mouth.
export function spreadTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  meshExtrude(
    mesh,
    [
      [-0.6 * r, -0.4 * r, 0],
      [1.4 * r, -1.2 * r, 0],
      [1.4 * r, 1.2 * r, 0],
      [-0.6 * r, 0.4 * r, 0],
    ],
    [0, 0, 0.6 * r],
    p.turret,
  );
  bx(mesh, 1.4 * r, 1.58 * r, -1.1 * r, 1.1 * r, 0.1 * r, 0.5 * r, p.gun);
  return {
    mesh,
    muzzles: [-0.88, -0.44, 0, 0.44, 0.88].map((w): Point => [1.58 * r, w * r, 0.3 * r]),
  };
}

// Charged Lance `lance`: a capacitor block and two short broad rails round a dark slot.
export function lanceTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  bx(mesh, -1.0 * r, 0.1 * r, -0.75 * r, 0.75 * r, 0, 0.75 * r, p.turret);
  bx(mesh, 0, 1.5 * r, -0.3 * r, 0.3 * r, 0.1 * r, 0.36 * r, p.dark);
  for (const side of [1, -1]) {
    bx(mesh, 0, 1.7 * r, side * 0.3 * r, side * 0.72 * r, 0.1 * r, 0.6 * r, p.gun);
  }
  return { mesh, muzzles: [[1.7 * r, 0, 0.35 * r]] };
}

// Mine Layer `hopper`: a square tray holding two round mines, each with a bright cap. It holds
// its aim aft, and its shot origin is the tray's leading edge. `light` is the light in the top's
// own space at the aim it is drawn at.
export function hopperTop(p: Paint, r: number, light?: Point): FleetTop {
  const mesh: Mesh = [];
  bx(mesh, -0.9 * r, 0.9 * r, -0.95 * r, 0.95 * r, 0, 0.4 * r, p.turret);
  for (const side of [1, -1]) {
    const [l, w] = [0.15 * r, side * 0.47 * r];
    meshDome(mesh, [l, w, 0.55 * r], 0.4 * r, p.dark, {
      sides: 12,
      bands: 3,
      full: true,
      ...(light ? { light } : {}),
    });
    meshTube(mesh, [l, w, 0.9 * r], [l, w, 1.02 * r], 0.16 * r, 0.16 * r, p.gun, 8);
  }
  return { mesh, muzzles: [[0.9 * r, 0, 0.2 * r]] };
}

// Multi-Laser `triple`: a wide head of three stub lobes fanned from a back bar, each with a bright
// tip that is a shot origin.
export function tripleTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  bx(mesh, -0.85 * r, -0.2 * r, -1.0 * r, 1.0 * r, 0, 0.55 * r, p.turret);
  const along = (degrees: number, reach: number): Point => [
    -0.3 * r + reach * Math.cos((degrees * Math.PI) / 180),
    reach * Math.sin((degrees * Math.PI) / 180),
    0.3 * r,
  ];
  const fan = [-32, 0, 32];
  for (const degrees of fan) {
    meshTube(mesh, along(degrees, 0), along(degrees, 1.15 * r), 0.29 * r, 0.29 * r, p.turret, 10);
    meshTube(mesh, along(degrees, 1.15 * r), along(degrees, 1.4 * r), 0.3 * r, 0.3 * r, p.gun, 10);
  }
  return { mesh, muzzles: fan.map((degrees) => along(degrees, 1.4 * r)) };
}

// Phaser `dish`: a low round disc wider than its collar, a dark centre and one bright emitter
// dot, which is the shot origin.
export function dishTop(p: Paint, r: number): FleetTop {
  const mesh: Mesh = [];
  const disc = (z0: number, z1: number, radius: number, tones: Tones, sides: number) =>
    meshTube(mesh, [0, 0, z0 * r], [0, 0, z1 * r], radius * r, radius * r, tones, sides);
  disc(0, 0.28, 1.15, p.turret, 24);
  disc(0.28, 0.46, 0.68, p.dark, 18);
  disc(0.46, 0.6, 0.26, p.gun, 12);
  return { mesh, muzzles: [[0, 0, 0.6 * r]] };
}

// Ring Burst `dome`: a dome over a bright ring, with no barrel. It fires all round, from eight
// shot origins on the ring. `light` is the light in the top's own space at the aim it is drawn at.
export function domeTop(p: Paint, r: number, light?: Point): FleetTop {
  const mesh: Mesh = [];
  meshTube(mesh, [0, 0, 0], [0, 0, 0.25 * r], r, r, p.turret, 20);
  meshTube(mesh, [0, 0, 0.25 * r], [0, 0, 0.5 * r], 0.9 * r, 0.9 * r, p.gun, 20);
  meshDome(mesh, [0, 0, 0.5 * r], 0.74 * r, p.plate, {
    sides: 16,
    bands: 4,
    ...(light ? { light } : {}),
  });
  return {
    mesh,
    muzzles: Array.from({ length: 8 }, (_, i): Point => [
      0.9 * r * Math.cos((i * Math.PI) / 4),
      0.9 * r * Math.sin((i * Math.PI) / 4),
      0.375 * r,
    ]),
  };
}

type TopBuilder = (p: Paint, r: number, light?: Point) => FleetTop;
// A structure that carries a top: its frame key, the top's name in its hardpoints file and rows,
// and the families that draw it.
export type TopCarrier = { stem: string; top: string; families: readonly FleetFamily[] };
const STATION_FAMILIES = ["coral", "claim", "garnet"] as const;
const station = (top: string): TopCarrier => ({
  stem: "hostileStation",
  top,
  families: STATION_FAMILIES,
});
const platform = (top: string): TopCarrier => ({ stem: "platform", top, families: ["claim"] });
// The tops no fleet hull carries, at game scale, and the hostile stations and turret platform
// that carry them. A top with no carrier ships as data only.
export const WEAPON_TOPS: Readonly<
  Record<string, { build: TopBuilder; carriers: readonly TopCarrier[] }>
> = {
  gun: { build: gunTop, carriers: [] },
  pod: { build: podTop, carriers: [station("pod"), platform("pod")] },
  dome: { build: domeTop, carriers: [station("dome")] },
  triple: { build: tripleTop, carriers: [platform("triple")] },
  dish: { build: dishTop, carriers: [station("dish")] },
  rail: { build: railTop, carriers: [station("rail")] },
};

// The carrier whose row ids name the nested roots of a top's sheet in one family: the first that
// family draws. The other carriers' rows in that family name those roots.
export function sheetCarrier(name: string, family: FleetFamily): TopCarrier | undefined {
  return WEAPON_TOPS[name]?.carriers.find(({ families }) => families.includes(family));
}

// The top designs a class's mounts carry.
export const HEAVY_TOPS: Readonly<
  Record<"frigate" | "capital", Readonly<Record<string, TopBuilder>>>
> = {
  frigate: { gun: gunTop, rail: railTop, triple: tripleTop },
  capital: { spread: spreadTop, lance: lanceTop, hopper: hopperTop },
};
export const CAPITAL_TOP_BUILDERS = {
  ...HEAVY_TOPS.capital,
  gun: gunTop,
  triple: tripleTop,
  pod: podTop,
  rail: railTop,
  dish: dishTop,
} as Readonly<Record<string, TopBuilder>>;
export const HEAVY_MOUNT_RADIUS = MOUNT_RADIUS;

// ------------------------------------------------------------------ retaliators

const nozzles = (
  m: Mesh,
  p: Paint,
  breadths: readonly number[],
  l0: number,
  l1: number,
  z: number,
  r: number,
  r1: number,
) => {
  for (const w of breadths) pod(m, l0, l1, w, z, r, p.dark, 12, { r1, aft: p.glow });
};

// Manta gunship: tall centre body, two thick wedge wings, two short dark intake lobes that end
// behind the nose, three stern mouths and the launcher sunk into the deck.
function manta(p: Paint): FleetCraft {
  return {
    archetype: "retaliator",
    stem: "retaliator",
    key: "fleetRetaliator",
    design: "Manta gunship",
    parts: [
      solid("body", (m) => {
        wedge(
          m,
          [
            [12, 6],
            [4, 12],
            [-3, 28.15],
            [-8, 27.2],
            [-9.5, 14],
            [-15, 6],
          ],
          1,
          10,
          3.5,
          p.hull,
        );
        hull(
          m,
          [
            [17, 2.5, 2, 7, 1, 1],
            [8, 7, 0, 13, 3, 2],
            [-10, 8, 0, 15, 3, 2],
            [-16, 6, 1, 12, 2, 2],
          ],
          p.plate,
        );
        for (const side of [1, -1]) bx(m, -17, -16, side * 2.8, side * 6.2, 4, 9, p.glow);
        bx(m, -17, -16, -1.7, 1.7, 4, 9, p.glow);
      }),
      ...[1, -1].map((side) =>
        solid(
          side === 1 ? "port intake" : "starboard intake",
          (m) =>
            hull(
              m,
              [
                [16, 1.0, 3, 6],
                [11, 2.2, 1, 9, 1, 1],
                [2, 2.2, 1, 9, 1, 1],
              ],
              p.dark,
              side * 10,
            ),
          true,
        ),
      ),
      solid("visor", (m) => bx(m, 4.5, 8.5, -3, 3, 13, 15, p.dark), true),
    ],
    mouths: [-4.5, 0, 4.5].map((w) => ({ at: [-17, w, 6.5] as Point, radius: 1.7 })),
    mount: { at: [-5, 0, 13.6], radius: MOUNT_RADIUS },
    ports: prowPorts(p, { l: 17, w: 0, hw: 1, depth: 4.5, fore: 7, aft: 10 }),
    fleck: p.hull,
    cuts: [-90, -30, 30, 90, 150, 210],
  };
}

// Cargo Hauler: one long hull, a tall spine with low saddle blocks hugging each side and a
// crate on each aft saddle, a bow cab, a stern engine house with three nozzles that carries the
// span, and the launcher in a lowered section of the spine. Its span is 2.5 Ada widths.
function cargoHauler(p: Paint): FleetCraft {
  const window: Tones = [p.saddle[2], p.saddle[2], p.saddle[2]];
  const house: Tones = [p.saddle[1], p.saddle[2], p.saddle[2]];
  const nozzleBreadths = [-13, 0, 13];
  return {
    archetype: "retaliator",
    stem: "retaliatorCargoHauler",
    key: "fleetRetaliatorCargoHauler",
    design: "Cargo Hauler",
    span: 2.5,
    parts: [
      solid("body", (m) => {
        hull(
          m,
          [
            [38, 4.05, 2, 7.8, 1, 1],
            [33, 9, 0, 13, 2.5, 2],
            [27, 9, 0, 13, 2.5, 2],
          ],
          p.cargo,
        );
        bx(m, 29, 32, -5.58, 5.58, 12.8, 14, window);
        hull(
          m,
          [
            [28, 7, 0, 13, 3, 2],
            [9, 7, 0, 13, 3, 2],
          ],
          p.cargo,
        );
        // The lowered section that seats the launcher.
        hull(
          m,
          [
            [10, 6, 0, 9.5, 2, 1.5],
            [-4, 6, 0, 9.5, 2, 1.5],
          ],
          p.cargo,
        );
        hull(
          m,
          [
            [-3, 7, 0, 13, 3, 2],
            [-30, 7, 0, 13, 3, 2],
          ],
          p.cargo,
        );
        for (const side of [1, -1]) {
          bx(m, 4, 26, side * 6.5, side * 17, 1, 8, p.saddle);
          bx(m, -27, -6, side * 6.5, side * 19, 1, 9, p.saddle);
          bx(m, -22, -12, side * 9, side * 17, 9, 12, p.cargo);
        }
        bx(m, -41, -29, -23.45, 23.45, 1, 13, house);
      }),
      solid("nozzles", (m) => nozzles(m, p, nozzleBreadths, -46, -40, 7, 3.4, 3.4 * 0.68), true),
    ],
    mouths: nozzleBreadths.map((w) => ({ at: [-46, w, 7] as Point, radius: 3.4 })),
    mount: { at: [3, 0, 9.5], radius: WELL_RADIUS },
    ports: prowPorts(p, { l: 38, w: 0, hw: 1.2, depth: 4, fore: 7.8, aft: 11.96 }),
    fleck: p.saddle,
    cuts: [-90, -45, 0, 45, 90, 180],
  };
}

// Mining Freighter: split bow with a cutter drum between the prongs, main hull, two side scoops,
// a stern with three nozzles and the launcher sunk into the deck.
function miningFreighter(p: Paint): FleetCraft {
  return {
    archetype: "retaliator",
    stem: "retaliatorMiningFreighter",
    key: "fleetRetaliatorMiningFreighter",
    design: "Mining Freighter",
    parts: [
      solid("body", (m) => {
        for (const side of [1, -1]) {
          hull(
            m,
            [
              [25, 2.0, 3, 7],
              [15, 4.6, 0, 12, 2.5, 1.5],
              [3, 4.6, 0, 12, 2.5, 1.5],
            ],
            p.mining,
            side * 9.4,
          );
          hull(
            m,
            [
              [11, 4.2, 2, 8, 1, 1],
              [7, 6.15, 0, 12, 2.5, 1.5],
              [-11, 6.15, 0, 12, 2.5, 1.5],
            ],
            p.scoop,
            side * 22,
          );
          bx(m, 11, 11.6, side * 19.6, side * 24.4, 3, 7, p.dark);
        }
        hull(
          m,
          [
            [7, 16, 0, 16, 3.5, 2],
            [-12, 16, 0, 16, 3.5, 2],
          ],
          p.mining,
        );
        hull(
          m,
          [
            [-11, 11, 1, 14, 3, 2],
            [-21, 9, 2, 12, 2, 2],
          ],
          p.mining,
        );
      }),
      solid(
        "cutter",
        (m) => {
          meshTube(m, [16, -5.2, 5], [16, 5.2, 5], 3.6, 3.6, p.metal, 14);
          bx(m, 15, 17, -0.8, 0.8, 1, 9, p.gun);
        },
        true,
      ),
      solid("visor", (m) => bx(m, 2.5, 5.5, -5, 5, 16, 18.4, p.dark), true),
      solid("nozzles", (m) => nozzles(m, p, [-5.5, 0, 5.5], -25, -20.5, 7, 3.2, 2.1), true),
    ],
    mouths: [-5.5, 0, 5.5].map((w) => ({ at: [-25, w, 7] as Point, radius: 3.2 })),
    mount: { at: [-5, 0, 15], radius: MOUNT_RADIUS },
    ports: prowPorts(p, { l: 7, w: 0, hw: 2, depth: 1.5, fore: 16, aft: 16 }),
    fleck: p.mining,
    cuts: [-90, -30, 30, 90, 150, 210],
  };
}

// ------------------------------------------------------------------ frigates

// A short pedestal in armour under a mount on a sloped deck.
const pedestal = (
  m: Mesh,
  p: Paint,
  l: number,
  w: number,
  z0: number,
  z1: number,
  tones: Tones = p.armour,
) => meshTube(m, [l, w, z0], [l, w, z1], MOUNT_RADIUS * 1.15, MOUNT_RADIUS * 1.15, tones, 16);

// A drive cone: its dark nozzle flaring aft from l1 to l0, with the glow in its mouth while the
// engine runs. A wrecked cone loses its flared lip and its mouth is dark, the first with one ember.
// `r` and `r1` are the mouth and throat radii, and `rd` the wrecked mouth's.
function driveCone(
  m: Mesh,
  p: Paint,
  w: number,
  z: number,
  l0: number,
  l1: number,
  state: "intact" | "destroyed" | "ember",
  { r, r1, rd }: { r: number; r1: number; rd: number } = { r: 6.6, r1: 4.4, rd: 5.4 },
): void {
  if (state === "intact") {
    pod(m, l0, l1, w, z, r, p.dark, 18, { r1, aft: p.glow });
    return;
  }
  const cut = l0 + (l1 - l0) * 0.25;
  const breach: Tones = [p.dark[2], p.dark[2], p.dark[2]];
  const ember = (1.2 * r) / 6.6;
  pod(m, cut, l1, w, z, rd, p.dark, 18, { r1, aft: breach });
  if (state === "ember") bx(m, cut - 0.4, cut, w - ember, w + ember, z - ember, z + ember, p.gun);
}

// A fixed front gun's flush prow port: a bright emitter panel in a thin dark rim, let into the
// prow deck and following its slope. Its forward face is at station l, centred on breadth w; the
// deck there is `fore` high and `aft` high `depth` aft of it. hw is the emitter's half-breadth.
// Destroyed, the rim is a low cut-back stump with a dark breach and no emitter. One port on the
// centreline is `prow`; a pair either side of it is `prow-left`, at negative breadth, and
// `prow-right`.
export type ProwPort = {
  l: number;
  w: number;
  hw: number;
  depth: number;
  fore: number;
  aft: number;
};
const PORT_RIM = 0.6;
// How far the port stands proud of the deck, and its height below the deck.
const PORT_LIFT = 0.9;
const PORT_HEIGHT = 3.2;
function prowPorts(p: Paint, { aft, depth, fore, hw, l, w }: ProwPort): FleetLaser[] {
  const sides: readonly (readonly [string, number])[] =
    w === 0
      ? [["prow", 0]]
      : [
          ["prow-left", -w],
          ["prow-right", w],
        ];
  const breach: Tones = [p.dark[2], p.dark[2], p.dark[2]];
  // A box between stations l0 and l1, half-breadth h about breadth c, from height `under` below
  // the deck to `over` above it.
  const panel = (
    m: Mesh,
    l0: number,
    l1: number,
    c: number,
    h: number,
    under: number,
    over: number,
    tones: Tones,
  ) => {
    const deck = (at: number) => fore + ((aft - fore) * (l - at)) / depth;
    meshLoft(
      m,
      [l1, l0].map((at): Point[] => [
        [at, c - h, deck(at) - under],
        [at, c + h, deck(at) - under],
        [at, c + h, deck(at) + over],
        [at, c - h, deck(at) + over],
      ]),
      tones,
    );
  };
  const rw = hw + PORT_RIM;
  return sides.map(([id, at]) => {
    const intact: Mesh = [];
    panel(intact, l - depth, l - 0.2, at, rw, PORT_HEIGHT, PORT_LIFT, p.dark);
    panel(
      intact,
      l - depth + PORT_RIM,
      l + 0.3,
      at,
      hw,
      PORT_HEIGHT - PORT_RIM,
      PORT_LIFT + 0.15,
      p.gun,
    );
    const destroyed: Mesh = [];
    const cut = l - 1.2;
    panel(destroyed, l - depth, cut, at, rw, PORT_HEIGHT, 0.35, p.dark);
    panel(destroyed, l - depth + PORT_RIM, cut - PORT_RIM, at, hw, 0, 0.45, breach);
    // The shot origin is on the emitter's face where it stands above the deck.
    return {
      id,
      at: [l - depth / 2, at, (fore + aft) / 2 + (PORT_LIFT - PORT_HEIGHT) / 2],
      muzzle: [l + 0.3, at, fore + (PORT_LIFT + 0.15) / 2],
      intact,
      destroyed,
    };
  });
}

// The single-hull frigate, the Shoulder frigate: one long low hull with a pointed bow, decks
// stepping up aft (a mid deck with the band on its forward face, then a citadel with a dark
// window), one forward-canted angular wing per side and twin drive cones in one stern block.
// `port` and `starboard` stand on the wings, `spine` on the citadel and `bow` on the bow deck.
// Its span is 4.35 Ada widths, below the frigate class's 5.
const SHOULDER = {
  span: 4.35,
  // The wing plan from its trailing root forward to its tip, its root and tip top heights, and
  // the wing mounts' station and breadth.
  wing: [
    [-38, 13],
    [-8, 13],
    [10, 40.8],
    [1, 40.8],
  ],
  rootTop: 11,
  tipTop: 5.5,
  mount: { l: -8, w: 27 },
} as const;

function slimDelta(p: Paint): FleetCraft {
  const s = SHOULDER;
  let wingTop = (w: number) => w;
  const body = solid("body", (m) => {
    hull(
      m,
      [
        [50, 5, -3, 3],
        [30, 9, -5, 3],
        [-42, 9, -5, 3],
      ],
      p.under,
    );
    hull(
      m,
      [
        [60, 4, 3, 8, 1.5, 1.2],
        [48, 14, 0, 12, 4.5, 4],
        [-44, 14, 0, 12, 4.5, 4],
      ],
      p.armour,
    );
    // The mid deck, one step up, with the one band in the family's hull colour on its forward
    // face.
    hull(
      m,
      [
        [26, 9.5, 10, 17, 3, 3],
        [-44, 11, 10, 17, 3, 3],
      ],
      p.armour,
    );
    hull(
      m,
      [
        [26.3, 9.6, 9.9, 17.2, 3.1, 3.1],
        [21, 9.8, 9.9, 17.2, 3.1, 3.1],
      ],
      p.hull,
    );
    // The citadel, the second step, with its window.
    hull(
      m,
      [
        [-8, 6, 16, 23, 2.5, 2],
        [-40, 7, 16, 23, 2.5, 2],
      ],
      p.armour,
    );
    bx(m, -8.6, -7.8, -3.6, 3.6, 19.5, 21.5, p.dark);
    wingTop = wedge(m, s.wing, 2, s.rootTop, s.tipTop, p.armour);
  });
  const engine = (wrecked: boolean): Mesh => {
    const m: Mesh = [];
    bx(m, -48, -36, -12, 12, 1, 14.6, p.dark);
    driveCone(m, p, 6.6, 7.8, -59, -46, wrecked ? "ember" : "intact");
    driveCone(m, p, -6.6, 7.8, -59, -46, wrecked ? "destroyed" : "intact");
    return m;
  };
  const wing = { ...s.mount, z: wingTop(s.mount.w) };
  return {
    archetype: "frigate",
    stem: "frigate",
    key: "fleetFrigate",
    design: "Shoulder frigate",
    span: s.span,
    families: ["coral", "claim"],
    parts: [body],
    mouths: [6.6, -6.6].map((w) => ({ at: [-59, w, 7.8] as Point, radius: 6.6 })),
    heavy: {
      blocks: [
        {
          id: "engine",
          role: "engine",
          at: [-42, 0, 7.8],
          intact: engine(false),
          destroyed: engine(true),
        },
      ],
      mounts: [
        { id: "port", at: [wing.l, -wing.w, wing.z], capped: false },
        { id: "starboard", at: [wing.l, wing.w, wing.z], capped: false },
        { id: "spine", at: [-30, 0, 23], capped: true },
        { id: "bow", at: [38, 0, 12], capped: true },
      ],
      lasers: prowPorts(p, { l: 60, w: 0, hw: 2.6, depth: 6, fore: 8, aft: 9.6 }),
    },
    fleck: p.armour,
    cuts: [],
  };
}

// Twin hull: two parallel hulls on a low bridge deck, a centre command pod and one drive cone
// per hull. `port` and `starboard` stand one on each hull, `spine` and `bow` on the centre pod.
function twinHull(p: Paint): FleetCraft {
  const beam = 38.4;
  const body = solid("body", (m) => {
    for (const side of [1, -1]) {
      hull(
        m,
        [
          [54, 2.5, 4, 9, 1, 1],
          [42, 8.5, 0, 17, 4, 3],
          [-36, 8.5, 0, 17, 4, 3],
          [-43, 7, 2, 15, 3, 2],
        ],
        p.armour,
        side * beam,
      );
      hull(
        m,
        [
          [-14, 6, 17, 22, 2, 2],
          [-36, 6, 17, 22, 2, 2],
        ],
        p.under,
        side * beam,
      );
    }
    bx(m, -22, 20, -31, 31, 5, 11, p.under);
    hull(
      m,
      [
        [34, 3.5, 8, 13, 1, 1],
        [24, 8, 5, 21, 4, 3],
        [-16, 8, 5, 21, 4, 3],
        [-22, 6, 8, 18, 3, 2],
      ],
      p.armour,
    );
    // The one band in the family's hull colour.
    hull(
      m,
      [
        [21, 8.2, 4.9, 21.2, 4.1, 3.1],
        [16, 8.2, 4.9, 21.2, 4.1, 3.1],
      ],
      p.hull,
    );
    bx(m, 24.5, 27.5, -4, 4, 20.2, 21.8, p.dark);
  });
  const engine = (wrecked: boolean): Mesh => {
    const m: Mesh = [];
    driveCone(m, p, beam, 8.5, -54, -42, wrecked ? "ember" : "intact");
    driveCone(m, p, -beam, 8.5, -54, -42, wrecked ? "destroyed" : "intact");
    return m;
  };
  return {
    archetype: "frigate",
    stem: "frigateTwin",
    key: "fleetFrigateTwin",
    design: "Twin hull",
    // The Twin hull spans 5 Ada widths, wider than the Shoulder frigate.
    span: 5,
    families: ["coral", "garnet", "needle"],
    // Whirlpool alone flies the coral Twin hull, so its rows are Whirlpool's; Andromeda and Needle
    // fly it as their family's frigate.
    rows: {
      coral: { stem: "frigateTwin", manifest: "whirlpool" },
      garnet: { stem: "frigate" },
      needle: { stem: "frigate" },
    },
    parts: [body],
    mouths: [beam, -beam].map((w) => ({ at: [-54, w, 8.5] as Point, radius: 6.6 })),
    heavy: {
      blocks: [
        {
          id: "engine",
          role: "engine",
          at: [-48, 0, 8.5],
          intact: engine(false),
          destroyed: engine(true),
        },
      ],
      mounts: [
        { id: "port", at: [10, -beam, 17], capped: false },
        { id: "starboard", at: [10, beam, 17], capped: false },
        { id: "spine", at: [-9, 0, 21], capped: true },
        { id: "bow", at: [8, 0, 21], capped: true },
      ],
      lasers: prowPorts(p, { l: 34, w: 0, hw: 1.9, depth: 5, fore: 13, aft: 17 }),
    },
    fleck: p.armour,
    cuts: [],
  };
}

// ------------------------------------------------------------------ capitals

const CAPITAL_PAIRS = ["weapon", "weapon-rear", "claw", "stern"] as const;
// A mount pair: its station and half-breadth, and its pedestal's foot and top heights.
type Pair = readonly [l: number, w: number, z0: number, z1: number];
type Pairs = Readonly<Record<(typeof CAPITAL_PAIRS)[number], Pair>>;

// The pedestals of a capital's eight mounts, in its armour.
function pedestals(m: Mesh, p: Paint, pairs: Pairs): void {
  for (const [l, w, z0, z1] of Object.values(pairs)) {
    for (const side of [1, -1]) pedestal(m, p, l, side * w, z0, z1, p.capital);
  }
}

// A capital's eight mounts in fill order. The `claw` and `stern` pairs have capped plates.
const capitalMounts = (pairs: Pairs): FleetHeavy["mounts"] =>
  CAPITAL_PAIRS.flatMap((name) => {
    const [l, w, , z1] = pairs[name];
    const plated = name === "claw" || name === "stern";
    return [
      { id: `${name}-left`, at: [l, -w, z1] as Point, capped: plated },
      { id: `${name}-right`, at: [l, w, z1] as Point, capped: plated },
    ];
  });

// The command tower: a dark block from l0 to l1 with one bright window on its forward face.
// Wrecked, it is a low scorched stump with a breach and one ember.
function tower(p: Paint, l0: number, l1: number, z0: number, z1: number, hw = 5.5): FleetBlock {
  const intact: Mesh = [];
  bx(intact, l0, l1, -hw, hw, z0, z1, p.dark);
  bx(intact, l1, l1 + 0.8, 1.3 - hw, hw - 1.3, z1 - 4, z1 - 1.8, p.gun);
  const destroyed: Mesh = [];
  const top = z0 + (z1 - z0) * 0.4;
  const middle = (l0 + l1) / 2;
  const breach: Tones = [p.dark[2], p.dark[2], p.dark[2]];
  bx(destroyed, l0, l1, -hw, hw, z0, top, p.dark);
  meshTube(destroyed, [middle, 0, top], [middle, 0, top + 0.1], 0.6 * hw, 0.6 * hw, breach, 12);
  bx(destroyed, l1, l1 + 0.4, -1.2, 1.2, top - 2.4, top, p.gun);
  return { id: "command", role: "command", at: [middle, 0, (z0 + z1) / 2], intact, destroyed };
}

// A capital's two engines, one drive cone each at half-breadth w: the cone flares aft from l1 to
// l0, with mouth radius r and throat radius r1. `engine-left` is at negative breadth.
function engines(
  p: Paint,
  w: number,
  z: number,
  l0: number,
  l1: number,
  r: number,
  r1: number,
): { blocks: FleetBlock[]; mouths: FleetMouth[] } {
  const size = { r, r1, rd: r1 + (r - r1) / 2.2 };
  const sides = [
    ["engine-left", -w],
    ["engine-right", w],
  ] as const;
  return {
    blocks: sides.map(([id, at]) => {
      const cone = (state: "intact" | "ember"): Mesh => {
        const m: Mesh = [];
        driveCone(m, p, at, z, l0, l1, state, size);
        return m;
      };
      return {
        id,
        role: "engine" as const,
        at: [(l0 + l1) / 2, at, z] as Point,
        intact: cone("intact"),
        destroyed: cone("ember"),
      };
    }),
    mouths: sides.map(([id, at]) => ({ at: [l0, at, z] as Point, radius: r, hardpoint: id })),
  };
}

// The one band of a capital, in the family's hull colour, wrapped round the hull's section
// between two stations.
const band = (m: Mesh, p: Paint, fore: Station, aft: Station) => hull(m, [fore, aft], p.hull);

type CapitalSpec = Pick<FleetCraft, "stem" | "key" | "design" | "families"> & {
  rows?: FleetCraft["rows"];
  body: (m: Mesh) => void;
  command: FleetBlock;
  drive: { blocks: FleetBlock[]; mouths: FleetMouth[] };
  pairs: Pairs;
  // The two fixed front guns' ports, either side of the centreline.
  prow: ProwPort;
};
const capital = (
  p: Paint,
  { body, command, drive, pairs, prow, ...craft }: CapitalSpec,
): FleetCraft => ({
  archetype: "capital",
  ...craft,
  parts: [
    solid("body", (m) => {
      body(m);
      pedestals(m, p, pairs);
    }),
  ],
  mouths: drive.mouths,
  heavy: {
    blocks: [command, ...drive.blocks],
    mounts: capitalMounts(pairs),
    lasers: prowPorts(p, prow),
  },
  fleck: p.capital,
  cuts: [],
});

// Hammer: a deep full-width bow bar with a raised centre block, a narrow neck, a body rising to
// the stern and two proud engine housings. `weapon` stands on the bow bar's ends, `claw` inboard
// of it, `weapon-rear` on the engine housings and `stern` on the body aft of the tower.
function hammer(p: Paint): FleetCraft {
  return capital(p, {
    stem: "capital",
    key: "fleetCapital",
    design: "Hammer",
    families: ["coral"],
    body: (m) => {
      hull(
        m,
        [
          [20, 5, -4, 3],
          [8, 9, -7, 3],
          [-50, 9, -7, 3],
        ],
        p.keel,
      );
      hull(
        m,
        [
          [84, 34, 5, 12, 2, 2],
          [76, 56.3, 0, 20, 4, 3],
          [58, 56.3, 0, 20, 4, 3],
          [52, 42, 2, 16, 3, 2],
        ],
        p.capital,
      );
      hull(
        m,
        [
          [80, 9, 20, 25, 2, 2],
          [58, 11, 20, 28, 2, 2],
        ],
        p.capital,
      );
      hull(
        m,
        [
          [58, 9, 2, 18, 3, 2],
          [8, 9, 2, 18, 3, 2],
        ],
        p.capital,
      );
      hull(
        m,
        [
          [14, 17, 0, 26, 5, 3],
          [-52, 17, 0, 31, 5, 3],
          [-60, 14, 2, 27, 4, 3],
        ],
        p.capital,
      );
      band(m, p, [6, 17.3, -0.1, 26.9, 5.1, 3.1], [-1, 17.3, -0.1, 27.45, 5.1, 3.1]);
      for (const side of [1, -1]) {
        hull(
          m,
          [
            [-18, 7.5, 2, 21, 3, 3],
            [-56, 7.5, 2, 21, 3, 3],
          ],
          p.dark,
          side * 24.5,
        );
      }
    },
    command: tower(p, -34, -20, 28, 37),
    drive: engines(p, 24.5, 11, -75, -55, 8.2, 5.5),
    pairs: {
      weapon: [67, 43, 19, 20],
      "weapon-rear": [-36, 24.5, 20, 21],
      claw: [67, 22, 19, 20],
      stern: [-47, 8, 28, 31],
    },
    prow: { l: 84, w: 17, hw: 3, depth: 6, fore: 12, aft: 18 },
  });
}

// Manta dreadnought: a tall spine body rising aft, thick swept wedge wings and two thick tapered
// tail housings carrying the engines. `weapon` stands forward on the wings, `weapon-rear`
// outboard, `claw` on the wing roots at the bow and `stern` on the body's stern.
function mantaDreadnought(p: Paint): FleetCraft {
  // The wing deck height by breadth, set as the body is built.
  let top: (w: number) => number = () => 0;
  const body = (m: Mesh) => {
    hull(
      m,
      [
        [52, 4, -5, 3],
        [38, 8, -10, 3],
        [-40, 10, -10, 3],
      ],
      p.keel,
    );
    hull(
      m,
      [
        [72, 3, 4, 12, 1, 1],
        [44, 12, 0, 28, 6, 3],
        [-38, 15, 0, 36, 6, 3],
        [-46, 12, 2, 31, 5, 3],
      ],
      p.capital,
    );
    band(m, p, [-21, 14.7, -0.1, 34.65, 6.1, 3.1], [-27, 14.9, -0.1, 35.2, 6.1, 3.1]);
    top = wedge(
      m,
      [
        [50, 9],
        [34, 26],
        [2, 56.3],
        [-12, 54],
        [-18, 32],
        [-40, 20],
        [-40, 10],
      ],
      1,
      24,
      9,
      p.capital,
    );
    for (const side of [1, -1]) {
      hull(
        m,
        [
          [-34, 8.5, 2, 25, 3, 3],
          [-70, 6, 4, 16, 2, 2],
        ],
        p.dark,
        side * 15,
      );
    }
  };
  body([]);
  return capital(p, {
    stem: "capitalManta",
    key: "fleetCapitalManta",
    design: "Manta dreadnought",
    families: ["coral"],
    // Whirlpool alone flies the Manta dreadnought, so its rows are Whirlpool's.
    rows: { coral: { stem: "capitalManta", manifest: "whirlpool" } },
    body,
    command: tower(p, 0, 14, 30, 41),
    drive: engines(p, 15, 10, -81, -69, 6.6, 4.6),
    pairs: {
      weapon: [14, 30, top(30) - 2, top(30) + 1],
      "weapon-rear": [-7, 45, top(45) - 2, top(45) + 1],
      claw: [36, 19, top(19) - 2, top(19) + 1],
      stern: [-36, 6.6, 33, 36.8],
    },
    prow: { l: 60, w: 2.6, hw: 1.6, depth: 6, fore: 18.86, aft: 22.29 },
  });
}

// Outrigger carrier: a tall box bow, a single-band hull, wedge wings to two short outrigger
// hulls and a tall stern block. `weapon` stands on the wings, `weapon-rear` on the outrigger
// hulls, `claw` on the box bow and `stern` on the stern block.
function outriggerCarrier(p: Paint): FleetCraft {
  const beam = 47.3;
  // The wing deck height by breadth, set as the body is built.
  let top: (w: number) => number = () => 0;
  const body = (m: Mesh) => {
    hull(
      m,
      [
        [56, 5, -4, 3],
        [44, 7, -7, 3],
        [-50, 7, -7, 3],
      ],
      p.keel,
    );
    hull(
      m,
      [
        [86, 9, 4, 16, 2, 2],
        [72, 16, 0, 26, 5, 3],
        [52, 16, 0, 26, 5, 3],
      ],
      p.capital,
    );
    hull(
      m,
      [
        [56, 12, 0, 22, 5, 3],
        [-50, 12, 0, 22, 5, 3],
      ],
      p.capital,
    );
    band(m, p, [38, 12.3, -0.1, 22.3, 5.1, 3.1], [30, 12.3, -0.1, 22.3, 5.1, 3.1]);
    top = wedge(
      m,
      [
        [10, 11],
        [0, 40],
        [-40, 40],
        [-46, 11],
      ],
      2,
      16,
      9,
      p.capital,
    );
    for (const side of [1, -1]) {
      hull(
        m,
        [
          [10, 4, 4, 12, 1, 1],
          [-2, 9, 0, 20, 4, 3],
          [-48, 9, 0, 20, 4, 3],
        ],
        p.capital,
        side * beam,
      );
    }
    hull(
      m,
      [
        [-46, 15, 0, 29, 5, 3],
        [-66, 15, 0, 29, 5, 3],
      ],
      p.dark,
    );
  };
  body([]);
  return capital(p, {
    stem: "capital",
    key: "fleetCapitalOutrigger",
    design: "Outrigger carrier",
    families: ["claim"],
    body,
    command: tower(p, -30, -16, 21, 31),
    drive: engines(p, beam, 10, -66, -47, 8.2, 5.5),
    pairs: {
      weapon: [-24, 28, top(28) - 2, top(28) + 1],
      "weapon-rear": [-28, beam, 19, 20],
      claw: [63, 8.5, 25, 26],
      stern: [-56, 8, 28, 29],
    },
    prow: { l: 86, w: 4.2, hw: 2, depth: 6, fore: 16, aft: 20.29 },
  });
}

// Broad wing: a wedge prow rising to a tall stern, a deep keel, thick short-chord wedge wings
// and a nacelle riding each wing. Each nacelle is an engine. `weapon` stands forward on the
// wings, `weapon-rear` outboard, `claw` on the prow and `stern` on the hull's stern.
function broadWing(p: Paint): FleetCraft {
  const nacelle = { w: 31, z: 24, r: 6.8, aft: -60, shoulder: -14, nose: -6 };
  // The wing deck height by breadth, set as the body is built.
  let top: (w: number) => number = () => 0;
  const body = (m: Mesh) => {
    hull(
      m,
      [
        [50, 4, -5, 3],
        [36, 8, -10, 3],
        [-40, 10, -10, 3],
      ],
      p.keel,
    );
    hull(
      m,
      [
        [80, 3, 4, 12, 1, 1],
        [60, 10, 0, 22, 5, 3],
        [30, 14, 0, 30, 6, 3],
        [-40, 16, 0, 36, 6, 3],
        [-52, 13, 2, 31, 5, 3],
      ],
      p.capital,
    );
    band(m, p, [23, 14.5, -0.1, 30.9, 6.1, 3.1], [17, 14.67, -0.1, 31.4, 6.1, 3.1]);
    top = wedge(
      m,
      [
        [24, 13],
        [-14, 56.3],
        [-38, 56.3],
        [-44, 15],
      ],
      1,
      24,
      9,
      p.capital,
    );
  };
  body([]);
  const sides = [
    ["engine-left", -nacelle.w],
    ["engine-right", nacelle.w],
  ] as const;
  // Wrecked, a nacelle loses its aft end and glow, and its mouth holds one ember.
  const build = (w: number, wrecked: boolean): Mesh => {
    const m: Mesh = [];
    const { aft, nose, r, shoulder, z } = nacelle;
    const breach: Tones = [p.dark[2], p.dark[2], p.dark[2]];
    const cut = wrecked ? aft + 8 : aft;
    pod(m, cut, shoulder, w, z, r, p.dark, 18, { aft: wrecked ? breach : p.glow });
    pod(m, shoulder, nose, w, z, r, p.dark, 18, { r1: 2.6 });
    if (wrecked) bx(m, cut - 0.4, cut, w - 1.2, w + 1.2, z - 1.2, z + 1.2, p.gun);
    return m;
  };
  return capital(p, {
    stem: "capital",
    key: "fleetCapitalBroad",
    design: "Broad wing",
    families: ["garnet"],
    body,
    command: tower(p, -14, 0, 32, 43),
    drive: {
      blocks: sides.map(([id, w]) => ({
        id,
        role: "engine" as const,
        at: [(nacelle.aft + nacelle.nose) / 2, w, nacelle.z] as Point,
        intact: build(w, false),
        destroyed: build(w, true),
      })),
      mouths: sides.map(([id, w]) => ({
        at: [nacelle.aft, w, nacelle.z] as Point,
        radius: nacelle.r,
        hardpoint: id,
      })),
    },
    pairs: {
      weapon: [2, 24, top(24) - 2, top(24) + 1],
      "weapon-rear": [-28, 46.5, top(46.5) - 2, top(46.5) + 1],
      claw: [44, 6, 24, 27],
      stern: [-45, 7.5, 31, 34.6],
    },
    prow: { l: 72, w: 2.2, hw: 1.4, depth: 6, fore: 16, aft: 19 },
  });
}

// Crossbow: a long spire rising aft in tiers, short thick shoulders carrying a gun pod each,
// stern stub wings and twin drive cones in one stern block. `weapon` stands on the gun pods,
// `weapon-rear` on the stub wings, `claw` on the prow and `stern` on the hull aft of the upper
// tier.
function crossbow(p: Paint): FleetCraft {
  const beam = 47.3;
  // The wing deck height by breadth, set as the body is built.
  let top: (w: number) => number = () => 0;
  const body = (m: Mesh) => {
    hull(
      m,
      [
        [60, 4, -4, 3],
        [46, 7, -7, 3],
        [-52, 9, -7, 3],
      ],
      p.keel,
    );
    hull(
      m,
      [
        [84, 3, 5, 11, 1, 1],
        [62, 10, 0, 18, 4, 3],
        [16, 12, 0, 24, 5, 3],
        [-54, 14, 0, 27, 5, 3],
        [-62, 11, 2, 23, 4, 3],
      ],
      p.capital,
    );
    band(m, p, [16, 12.3, -0.1, 24.3, 5.1, 3.1], [9, 12.5, -0.1, 24.6, 5.1, 3.1]);
    hull(
      m,
      [
        [2, 6.5, 24, 30, 2, 2],
        [-40, 7.5, 26, 34, 2, 2],
      ],
      p.capital,
    );
    wedge(
      m,
      [
        [34, 11],
        [34, 40],
        [6, 40],
        [2, 11],
      ],
      1,
      20,
      14,
      p.capital,
    );
    top = wedge(
      m,
      [
        [-32, 12],
        [-40, 31],
        [-54, 31],
        [-54, 12],
      ],
      2,
      16,
      8,
      p.capital,
    );
    for (const side of [1, -1]) {
      hull(
        m,
        [
          [44, 3, 5, 11, 1, 1],
          [34, 9, 0, 19, 4, 3],
          [4, 9, 0, 19, 4, 3],
          [-4, 5, 3, 14, 2, 2],
        ],
        p.capital,
        side * beam,
      );
    }
    bx(m, -68, -54, -16, 16, 1, 24, p.dark);
  };
  body([]);
  return capital(p, {
    stem: "capital",
    key: "fleetCapitalCrossbow",
    design: "Crossbow",
    families: ["needle"],
    body,
    command: tower(p, -28, -15, 32, 39, 4.8),
    // The two cones stand clear of each other, so each wrecks on its own.
    drive: engines(p, 8, 12, -82, -64, 7.9, 5.4),
    pairs: {
      weapon: [20, beam, 18, 19],
      "weapon-rear": [-46, 22.5, top(22.5) - 2, top(22.5) + 1],
      claw: [44, 5.6, 18, 21],
      stern: [-48, 7.6, 24, 27.4],
    },
    prow: { l: 76, w: 2.1, hw: 1.3, depth: 6, fore: 13.55, aft: 15.45 },
  });
}

// Forked fortress: a twin-prong bow, a deep keel, a tall hull, short thick wedge wings, two proud
// nacelle housings and a stern citadel. `weapon` stands forward on the wings, `weapon-rear`
// outboard, `claw` on the prongs and `stern` on the nacelle housings.
function forkedFortress(p: Paint): FleetCraft {
  // The wing deck height by breadth, set as the body is built.
  let top: (w: number) => number = () => 0;
  const body = (m: Mesh) => {
    hull(
      m,
      [
        [66, 4, -5, 3],
        [50, 9, -10, 3],
        [-58, 11, -10, 3],
        [-66, 7, -6, 3],
      ],
      p.keel,
    );
    for (const side of [1, -1]) {
      hull(
        m,
        [
          [90, 2.5, 7, 14, 1, 1],
          [74, 8, 0, 24, 5, 3],
          [40, 8, 0, 24, 5, 3],
        ],
        p.capital,
        side * 15.5,
      );
      hull(
        m,
        [
          [-22, 8.5, 2, 28, 4, 3],
          [-62, 8.5, 2, 28, 4, 3],
        ],
        p.dark,
        side * 33,
      );
    }
    hull(
      m,
      [
        [58, 13, 0, 30, 6, 3],
        [-22, 13, 0, 30, 6, 3],
        [-26, 18, 0, 33, 6, 3],
        [-62, 18, 0, 33, 6, 3],
      ],
      p.capital,
    );
    band(m, p, [35, 13.3, -0.1, 30.3, 6.1, 3.1], [28, 13.3, -0.1, 30.3, 6.1, 3.1]);
    top = wedge(
      m,
      [
        [30, 12],
        [24, 44],
        [12, 56.3],
        [-18, 56.3],
        [-36, 40],
        [-46, 17],
      ],
      1,
      22,
      10,
      p.capital,
    );
    hull(
      m,
      [
        [18, 8, 30, 36, 3, 2],
        [-40, 8, 33, 42, 3, 2],
      ],
      p.capital,
    );
  };
  body([]);
  return capital(p, {
    stem: "capitalForked",
    key: "fleetCapitalForked",
    design: "Forked fortress",
    families: ["coral"],
    // Phantom alone flies the Forked fortress, so its rows are Phantom's.
    rows: { coral: { stem: "capitalForked", manifest: "phantom" } },
    body,
    command: tower(p, -26, -12, 39, 48),
    drive: engines(p, 33, 15, -80, -61, 10, 6.4),
    pairs: {
      weapon: [15, 40, top(40) - 2, top(40) + 1],
      "weapon-rear": [-9, 47, top(47) - 2, top(47) + 1],
      claw: [56, 15.5, 23, 24],
      stern: [-44, 33, 27, 28],
    },
    prow: { l: 84, w: 15.5, hw: 1.8, depth: 6, fore: 17.75, aft: 21.5 },
  });
}

export const fleet = (p: Paint): FleetCraft[] => [
  pincer(p),
  arrowhead(p),
  spear(p),
  manta(p),
  cargoHauler(p),
  miningFreighter(p),
  slimDelta(p),
  twinHull(p),
  hammer(p),
  mantaDreadnought(p),
  outriggerCarrier(p),
  broadWing(p),
  crossbow(p),
  forkedFortress(p),
];
