// Asteroids: seeded low-poly rocks in the shared solid-model projection, flat fills, no strokes
// beyond a same-colour seam. Writes SVG frames or selected sheets to public/art/asteroids/, asteroids.json
// (frame, display, pivot, drawn collision parts, world footprints, spin data, backdrop
// tints, and the crystal variants with their selection rule under `crystals`) and links it from
// the root manifest. The crystal variants of the plain shapes go to their own sheets.
// Usage: node art/tools/asteroids.ts [--backdrop-only|--m1-sheet|--rotating-sheets|--static-sheets]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";

import { packAtlas } from "@andornaut/art-kit/build/atlasLayout";
import { contrast } from "@andornaut/art-kit/build/colour";
import { randomInt, seededRandom } from "@andornaut/game-kit/runtime/random";
import { format, resolveConfig } from "prettier";

import packing from "../sources/asteroid-packing.json" with { type: "json" };
import { linkData } from "./manifest.ts";
import { svgText } from "../../src/lib/svgText.ts";
import { ORE_RAMP } from "./ore.ts";
import { fromOklab, hex, rgb, toOklab } from "./oklab.ts";
import { depth, facesViewer, json, type Point, polygonNormal, projectAt } from "./projection.ts";
import {
  area,
  check,
  convexParts,
  cross,
  grow,
  type Mask,
  rasterize,
  SS,
  segDist,
  strictlyConvex,
  trace,
  union,
  type V2,
} from "./silhouette.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const svgDir = `${art}asteroids/`;
const catalogPath = `${art}asteroids.json`;
const M1_ID = "asteroid-m1";
const sheetFile = (id: string) => `${id}-sheet.svg`;
const sheetUrl = (id: string) => `/art/asteroids/${sheetFile(id)}`;
mkdirSync(svgDir, { recursive: true });

// Display px per frame px, as for Ada's ship (96 frame px at 42 display px).
export const DISPLAY = 0.4375;
// World light, from above and screen-left of the viewer (ship.ts LIGHT).
const LIGHT = unit([-0.25, 0.45, 1]);

// Play-object stone ramp, lit to shadow: one warm neutral hue at low chroma in every galaxy, so
// asteroids read as solid matter, never as the coral hazard/enemy signal or as tinted field.
const STONE_HUE = 70;
const STONE_CHROMA = 0.016;
const STONE_L = [0.61, 0.545, 0.48, 0.42, 0.365] as const;
const STONE = STONE_L.map((L) => oklch(L, STONE_CHROMA, STONE_HUE));

// Backdrop rocks: greyscale, white tops and BACKDROP_SIDE sides, multiplied at runtime by the
// galaxy's backdropLit colour (Phaser setTint), so side = backdropLit * BACKDROP_SIDE exactly.
const BACKDROP_SIDE = 0.8;
// Backdrop tint rule: the galaxy's environmentDetail lightness plus BACKDROP_LIFT, at the galaxy
// hue with BACKDROP_CHROMA times the galaxy tint chroma. The base field keeps its own hue. A light
// galaxy's rocks sit below its background instead: its lightness minus BACKDROP_LIGHT_DROP, at
// the tint chroma and hue, so the darker sides read as the rock's shade.
const BACKDROP_LIFT = 0.035;
const BACKDROP_CHROMA = 1.5;
const BACKDROP_LIGHT_DROP = 0.045;
// Backdrop rocks stay field: backdropLit on the galaxy background stays below this contrast.
const BACKDROP_MAX_CONTRAST = 1.8;

type SizeClass = "small" | "medium" | "large" | "huge";

interface ClassSpec {
  vertices: [number, number];
  height: number; // model height / radius
  notches: [number, number]; // concave bays
  notchDepth: number; // bay radius factor
  peaks: number; // crown ridge peaks
  spin: { frames: number; degPerSecond: [number, number] } | null;
}

const CLASSES: Record<SizeClass, ClassSpec> = {
  small: {
    vertices: [7, 9],
    height: 0.72,
    notches: [0, 1],
    notchDepth: 0.6,
    peaks: 1,
    spin: { frames: 24, degPerSecond: [8, 18] },
  },
  medium: {
    vertices: [9, 12],
    height: 0.72,
    notches: [1, 1],
    notchDepth: 0.6,
    peaks: 2,
    spin: { frames: 24, degPerSecond: [4, 10] },
  },
  large: {
    vertices: [12, 15],
    height: 0.6,
    notches: [1, 2],
    notchDepth: 0.62,
    peaks: 2,
    spin: null,
  },
  huge: {
    vertices: [15, 20],
    height: 0.5,
    notches: [1, 2],
    notchDepth: 0.68,
    peaks: 3,
    spin: null,
  },
};

// Frame 0 silhouette width in display px; the generator scales each model to hit it. The widths
// put each footprint radius inside its class's world range (small 12 to 18, medium 24 to 34,
// large 52 to 70, huge 84 to 104) and keep each class's footprint radius order.
export const SHAPES: readonly {
  id: string;
  size: SizeClass;
  width: number;
  seed: number;
  aspect: number;
}[] = [
  { id: "asteroid-s1", size: "small", width: 40, seed: 11, aspect: 1.15 },
  { id: "asteroid-s2", size: "small", width: 26.71, seed: 23, aspect: 1.45 },
  { id: "asteroid-s3", size: "small", width: 39.86, seed: 37, aspect: 1.0 },
  { id: "asteroid-s4", size: "small", width: 50, seed: 41, aspect: 1.3 },
  { id: M1_ID, size: "medium", width: 84, seed: 53, aspect: 1.2 },
  { id: "asteroid-m2", size: "medium", width: 76.94, seed: 67, aspect: 1.6 },
  { id: "asteroid-m3", size: "medium", width: 79.11, seed: 71, aspect: 1.1 },
  { id: "asteroid-m4", size: "medium", width: 57.12, seed: 83, aspect: 1.4 },
  { id: "asteroid-l1", size: "large", width: 135.34, seed: 97, aspect: 1.35 },
  { id: "asteroid-l2", size: "large", width: 151.27, seed: 101, aspect: 1.7 },
  { id: "asteroid-l3", size: "large", width: 167.19, seed: 113, aspect: 1.15 },
  { id: "asteroid-h1", size: "huge", width: 260, seed: 127, aspect: 1.5 },
  { id: "asteroid-h2", size: "huge", width: 233.29, seed: 131, aspect: 1.25 },
  { id: "asteroid-h3", size: "huge", width: 258.36, seed: 139, aspect: 1.8 },
];

// Backdrop rocks reuse the medium model rules at backdrop widths. The largest silhouettes
// remain scenery: muted by the backdrop tint and separated from play objects by parallax.
const BACKDROP: readonly { id: string; width: number; seed: number; aspect: number }[] = [
  { id: "backdrop-1", width: 160, seed: 211, aspect: 1.3 },
  { id: "backdrop-2", width: 180, seed: 223, aspect: 1.6 },
  { id: "backdrop-3", width: 192, seed: 227, aspect: 1.2 },
  { id: "backdrop-4", width: 216, seed: 229, aspect: 1.5 },
  { id: "backdrop-5", width: 240, seed: 233, aspect: 1.7 },
  { id: "backdrop-6", width: 270, seed: 239, aspect: 1.05 },
];

// Crystal variants of the medium and larger shapes, each on its plain shape's stone and
// footprints. `full` is for an ore-field rock, of which there are only medium and large ones:
// large crystals burst out of it on every side (BURSTS), so it has its own frame, pivot and
// collision. `small` is for the share of other rocks `CRYSTAL_SELECTION` picks: a flush vein on a
// spinning medium rock (VEIN_AREA), two standing crystals on a large or huge one, all inside the
// plain rock's drawn silhouette in every frame, so its frame, pivot and collision are the plain
// shape's. Small rocks have none.
export type Cluster = "full" | "small";
// Standing crystals on a `small` large or huge rock.
const CLUSTER_CRYSTALS = 2;
const CRYSTAL_FULL_SIZES: readonly SizeClass[] = ["medium", "large"];
const CRYSTAL_SMALL_SIZES: readonly SizeClass[] = ["medium", "large", "huge"];
export const crystalId = (shape: string, cluster: Cluster) => `${shape}-crystals-${cluster}`;
export const CRYSTAL_VARIANTS = SHAPES.flatMap((shape) =>
  (["small", "full"] as const)
    .filter((cluster) =>
      (cluster === "small" ? CRYSTAL_SMALL_SIZES : CRYSTAL_FULL_SIZES).includes(shape.size),
    )
    .map((cluster) => ({ ...shape, id: crystalId(shape.id, cluster), shape: shape.id, cluster })),
);
// One per-rock flag, `crystals`, drives both the drawing and the yield. Every ore-field rock has
// `oreField`. Any other placed rock of an `ordinary.sizes` class outside the `ordinary.except`
// galaxies has `ordinary.value` when unit(flight seed, placement id, `ordinary.salt`), the
// world-seeded [0, 1) hash its spin already uses, is below `ordinary.share`; otherwise it has no
// flag. A moving rock hashes its placed rock's id, so it keeps that rock's flag. A flagged rock
// draws `variants[asteroid][crystals]`.
const CRYSTAL_SELECTION = {
  flag: "crystals",
  oreField: "full",
  ordinary: {
    value: "small",
    sizes: CRYSTAL_SMALL_SIZES,
    share: 0.5,
    salt: "crystals",
    except: ["cartwheel"],
  },
};
const CRYSTAL_STATIC_PAGES = {
  full: "asteroid-crystals-full-static",
  small: "asteroid-crystals-small-static",
};

const STATIC_PLAIN = "asteroid-static";
const STATIC_SHAPES = SHAPES.filter(({ size }) => size === "large" || size === "huge");

// ------------------------------------------------------------------ maths

function unit([x, y, z]: Point): Point {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function oklch(L: number, C: number, h: number): string {
  const r = (h * Math.PI) / 180;
  return hex(fromOklab(L, C * Math.cos(r), C * Math.sin(r))).toUpperCase();
}

// ------------------------------------------------------------------ model

type Face = Point[];

// A star-shaped plan, extruded through a tapered base, a full girth, an inset shoulder and a
// faceted crown: every face is a triangle, so each facet takes one flat tone. `base` is the ring
// on the world plane (z = 0) that the rock stands on.
function rockModel(
  spec: ClassSpec,
  seed: number,
  aspect: number,
): { base: Point[]; faces: Face[] } {
  const rnd = seededRandom(seed);
  const range = ([a, b]: [number, number]) => randomInt(rnd, a, b + 1);
  const n = range(spec.vertices);
  const phase = [rnd() * 6.283, rnd() * 6.283, rnd() * 6.283];
  const notchAt = new Set<number>();
  const notches = range(spec.notches);
  while (notchAt.size < notches) notchAt.add(randomInt(rnd, 0, n));
  const turn = rnd() * Math.PI;
  const plan: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = ((i + (rnd() - 0.5) * 0.55) / n) * Math.PI * 2;
    let r =
      1 +
      0.14 * Math.sin(2 * t + phase[0]!) +
      0.08 * Math.sin(3 * t + phase[1]!) +
      0.05 * Math.sin(5 * t + phase[2]!);
    r *= 0.86 + rnd() * 0.24;
    if (notchAt.has(i)) r *= spec.notchDepth + rnd() * 0.12;
    const x = Math.cos(t) * r * Math.sqrt(aspect);
    const y = (Math.sin(t) * r) / Math.sqrt(aspect);
    plan.push([x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
  }
  const h = spec.height;
  const ring = (scale: number, z: number, jitter: number): [number, number, number][] =>
    plan.map(([x, y]) => {
      const k = scale * (1 + (rnd() - 0.5) * jitter);
      return [x * k, y * k, z * (1 + (rnd() - 0.5) * 0.35)];
    });
  const rings = [ring(0.74, 0.0001, 0.1), ring(1, h * 0.42, 0.06), ring(0.7, h * 0.82, 0.16)];
  const big = spec.vertices[0] >= 12;
  if (big) rings.push(ring(0.36, h * 0.97, 0.3));
  for (const p of rings[0]!) p[2] = 0;
  // Crown: one to three peaks on a ridge along the plan's long axis, so large rocks get a
  // ridgeline instead of a radial star. Each top vertex joins its nearest peak along the axis.
  const peaks = spec.peaks;
  const axis: [number, number] = [Math.cos(turn), Math.sin(turn)];
  const along = (p: Point) => p[0] * axis[0] + p[1] * axis[1];
  const top = rings.at(-1)!;
  const span = Math.max(...top.map(along)) - Math.min(...top.map(along));
  const apexes: Point[] = Array.from({ length: peaks }, (_, k) => {
    const t = peaks === 1 ? 0 : (k / (peaks - 1) - 0.5) * span * 0.55;
    const off = (rnd() - 0.5) * 0.18;
    return [axis[0] * t - axis[1] * off, axis[1] * t + axis[0] * off, h * (0.98 + rnd() * 0.16)];
  });
  const nearest = (p: Point) =>
    apexes.reduce(
      (b, a, k) => (Math.abs(along(a) - along(p)) < Math.abs(along(apexes[b]!) - along(p)) ? k : b),
      0,
    );
  const faces: Face[] = [];
  for (let r = 0; r + 1 < rings.length; r++) {
    const a = rings[r]!;
    const b = rings[r + 1]!;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      // Alternate the quad diagonal so neighbouring facets do not all lean one way.
      if ((i + r) % 2) {
        faces.push([a[i]!, a[j]!, b[j]!], [a[i]!, b[j]!, b[i]!]);
      } else {
        faces.push([a[i]!, a[j]!, b[i]!], [a[j]!, b[j]!, b[i]!]);
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ki, kj] = [nearest(top[i]!), nearest(top[j]!)];
    faces.push([top[i]!, top[j]!, apexes[kj]!]);
    if (ki !== kj) faces.push([top[i]!, apexes[kj]!, apexes[ki]!]);
  }
  // The plan runs counterclockwise and every face is listed lower-ring-first in plan order, so
  // each one is already wound outward; concave bays need no per-face test.
  return { base: rings[0]!, faces };
}

function yawed(faces: readonly Face[], yaw: number, scale: number): Face[] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return faces.map((f) =>
    f.map(([x, y, z]) => [(x * c - y * s) * scale, (x * s + y * c) * scale, z * scale] as Point),
  );
}

// ------------------------------------------------------------------ crystals

// A facet with the ramp its tones come from. `on` is the index of the facet it lies on, in the
// same list: it draws just after that facet.
type Painted = { face: Face; ramp: readonly string[]; on?: number };

const centroid = (f: Face): Point => {
  const n = f.length;
  return [
    f.reduce((s, p) => s + p[0], 0) / n,
    f.reduce((s, p) => s + p[1], 0) / n,
    f.reduce((s, p) => s + p[2], 0) / n,
  ];
};
const add = (a: Point, b: Point, k = 1): Point => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const cross3 = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

// The ore ramp's shadow tones, for crown facets that seat crystals.
const seatOf = (ore: readonly string[]) => [ore[2]!, ore[3]!, ore[4]!, ore[4]!, ore[4]!];

// A cluster of `count` hexagonal ore crystals growing from the crown facets nearest the highest
// one, each tilted out along its facet's normal. A smaller cluster is the first crystals of a
// larger one, largest first. Compact seat facets under the cluster take the ore ramp's shadow
// tones; long slivers stay stone so no stripe runs down the flank. Crystals never lean down-screen
// past the rock. Model units, before the yaw and scale, so the cluster turns with the rock. Each
// crystal builds at a size `s` about its base, so a fit can shrink it; `seat` is the index of the
// facet it seats on, if that facet takes the seat tones.
function crystalParts(
  faces: readonly Face[],
  spec: ClassSpec,
  seed: number,
  ore: readonly string[],
  count: number,
): {
  stone: Painted[];
  crystals: {
    seat?: number;
    faces: (s: number) => Painted[];
    axis: (s: number) => { from: Point; to: Point; radius: number };
  }[];
} {
  const rnd = seededRandom(seed * 13 + 5);
  const big = spec.vertices[0] >= 12;
  const seatRamp = seatOf(ore);
  const stone: Painted[] = faces.map((face) => ({ face, ramp: STONE }));
  const tops = faces
    .map((face, i) => ({ c: centroid(face), face, i, n: unit(polygonNormal(face)) }))
    .filter(({ c, n }) => n[2] > 0.6 && c[2] > spec.height * 0.8)
    .sort((a, b) => b.c[2] - a.c[2]);
  // The crown facets nearest the yaw axis turn least across the frames.
  const reach = (c: Point) => Math.hypot(c[0], c[1]);
  const chosen = tops.toSorted((a, b) => reach(a.c) - reach(b.c)).slice(0, count);
  const seats = chosen.map(({ c, face, i, n }) => {
    const seated =
      Math.min(...face.map((p) => p[2])) > spec.height * 0.62 && n[2] > 0.85 && c[2] > 0;
    if (seated) stone[i]!.ramp = seatRamp;
    return seated ? i : undefined;
  });
  const crystals = chosen.map(({ c, n }, k) => {
    let [lx, ly] = [n[0] * 0.9 + (rnd() - 0.5) * 0.6, n[1] * 0.9 + (rnd() - 0.5) * 0.6];
    const lh = Math.hypot(lx, ly);
    if (lh > 0.55) [lx, ly] = [(lx * 0.55) / lh, (ly * 0.55) / lh];
    if (lx + ly > 0.35) [lx, ly] = [lx - (lx + ly - 0.35) / 2, ly - (lx + ly - 0.35) / 2];
    const lean = unit([lx, ly, 1]);
    const r = (big ? 0.06 : 0.085) * (0.8 + rnd() * 0.4) * (k === 0 ? 1.2 : 1);
    const length = (big ? 0.4 : 0.52) * (0.7 + rnd() * 0.45) * (k === 0 ? 1.3 : 1);
    // Each ring vertex draws once from the sequence, unused, so the approved cluster's later
    // crystals keep their sizes.
    for (let i = 0; i < 12; i++) rnd();
    const ref: Point = Math.abs(lean[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = unit(cross3(lean, ref));
    const v = cross3(lean, u);
    const base = add(c, lean, -0.04);
    // Length scales by `s`; the width keeps at least CRYSTAL_MIN_WIDTH of itself, so a short
    // crystal reads as a stubby gem rather than a needle.
    const build = (s: number): Painted[] => {
      const w = Math.max(s, CRYSTAL_MIN_WIDTH);
      const ring = (along: number, scale: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3;
          return add(
            add(add(base, lean, along * s), u, Math.cos(a) * r * scale * w),
            v,
            Math.sin(a) * r * scale * w,
          );
        });
      const b0 = ring(0, 1);
      const t0 = ring(length * 0.68, 0.92);
      const tip = add(base, lean, length * s);
      const axisAt = (p: Point) =>
        add(base, lean, dot([p[0] - base[0], p[1] - base[1], p[2] - base[2]], lean));
      const outward = (f: Face): Face => {
        const fc = centroid(f);
        const o = axisAt(fc);
        return dot(polygonNormal(f), [fc[0] - o[0], fc[1] - o[1], fc[2] - o[2]]) >= 0
          ? f
          : f.toReversed();
      };
      return Array.from({ length: 6 }, (_, i) => {
        const j = (i + 1) % 6;
        return [
          { face: outward([b0[i]!, b0[j]!, t0[j]!, t0[i]!]), ramp: ore },
          { face: outward([t0[i]!, t0[j]!, tip]), ramp: ore },
        ];
      }).flat();
    };
    const axis = (s: number) => ({
      from: base,
      to: add(base, lean, length * s),
      radius: r * Math.max(s, CRYSTAL_MIN_WIDTH),
    });
    return { axis, faces: build, ...(seats[k] === undefined ? {} : { seat: seats[k] }) };
  });
  return { crystals, stone };
}

const CRYSTAL_MIN_WIDTH = 0.7;

// An ore-field rock's crystals per class: `sites` clusters, each a main crystal of `length` and
// `radius` with two smaller ones splayed about it (model units, the rock's radius being about 1).
const BURSTS: Readonly<
  Partial<Record<SizeClass, { length: number; radius: number; sites: number }>>
> = {
  medium: { length: 0.74, radius: 0.18, sites: 5 },
  large: { length: 0.62, radius: 0.145, sites: 6 },
};
// Each crystal of a cluster: its share of the main one's length and radius, and how far it leans
// from the cluster's axis.
const BURST_CRYSTALS = [
  { length: 1, radius: 1, splay: 0 },
  { length: 0.66, radius: 0.8, splay: 0.62 },
  { length: 0.5, radius: 0.7, splay: 0.7 },
] as const;

// The ore ramp a step lighter, so a crystal's shaded side still reads purple on the stone.
const BURST_RAMP = [ORE_RAMP[0]!, ORE_RAMP[1]!, ORE_RAMP[1]!, ORE_RAMP[2]!, ORE_RAMP[3]!];

// Large ore crystals bursting out of the stone on every side the rock shows: the first cluster on
// the facet nearest the yaw axis, each next on the facet farthest from those before it. A still
// rock keeps them on the side the camera sees. Crystals lean up, so none grows down past the base,
// and cross the plain rock's silhouette, so the rock has its own frame and collision.
function burst(
  faces: readonly Face[],
  size: SizeClass,
  seed: number,
): { clusters: number[][]; drawn: Painted[] } {
  const { length, radius, sites } = BURSTS[size]!;
  const still = CLASSES[size].spin === null;
  const rnd = seededRandom(seed * 17 + 3);
  const spots = faces
    .map((face, i) => ({ c: centroid(face), i, n: unit(polygonNormal(face)) }))
    .filter(({ c, n }) => n[2] > 0.05 && c[2] > CLASSES[size].height * 0.3)
    .filter(({ n }) => !still || n[0] + n[1] + n[2] > 0.75);
  const apartFrom = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const chosen = [
    spots.toSorted((a, b) => Math.hypot(a.c[0], a.c[1]) - Math.hypot(b.c[0], b.c[1]))[0]!,
  ];
  while (chosen.length < Math.min(sites, spots.length)) {
    const gap = (c: Point) => Math.min(...chosen.map((other) => apartFrom(c, other.c)));
    chosen.push(spots.reduce((best, spot) => (gap(spot.c) > gap(best.c) ? spot : best)));
  }
  const seated = new Set(chosen.map(({ i }) => i));
  const clusters = chosen.map(({ c, n }) => {
    const axis = unit([n[0], n[1], Math.max(n[2], 0) + 0.55]);
    const side = unit(cross3(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const other = cross3(axis, side);
    const turn = rnd() * Math.PI * 2;
    const scale = 0.85 + rnd() * 0.3;
    return BURST_CRYSTALS.flatMap((crystal, k) => {
      const angle = turn + k * 2.6;
      const away = add(add([0, 0, 0], side, Math.cos(angle)), other, Math.sin(angle));
      const lean = unit(add(axis, away, crystal.splay));
      return hexCrystal(
        add(add(c, away, k === 0 ? 0 : radius * 0.7), lean, -0.08),
        lean,
        length * crystal.length * scale + 0.08,
        radius * crystal.radius * scale,
      );
    });
  });
  let next = faces.length;
  return {
    // The indices in `drawn` of each cluster's faces.
    clusters: clusters.map((own) => own.map(() => next++)),
    drawn: [
      ...faces.map((face, i) => ({ face, ramp: seated.has(i) ? seatOf(ORE) : STONE })),
      ...clusters.flat().map((face): Painted => ({ face, ramp: BURST_RAMP })),
    ],
  };
}

// A hexagonal prism with a pointed tip, from `base` along `lean`, every face wound outward.
function hexCrystal(base: Point, lean: Point, length: number, radius: number): Face[] {
  const u = unit(cross3(lean, Math.abs(lean[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const v = cross3(lean, u);
  const ring = (along: number, scale: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3;
      return add(
        add(add(base, lean, along), u, Math.cos(a) * radius * scale),
        v,
        Math.sin(a) * radius * scale,
      );
    });
  const foot = ring(0, 0.9);
  const shoulder = ring(length * 0.7, 1);
  const tip = add(base, lean, length);
  return Array.from({ length: 6 }, (_, i): Face[] => {
    const j = (i + 1) % 6;
    return [
      [foot[i]!, foot[j]!, shoulder[j]!, shoulder[i]!],
      [shoulder[i]!, shoulder[j]!, tip],
    ];
  }).flat();
}

// ------------------------------------------------------------------ silhouette

function projected(faces: readonly Painted[], pivot: V2): (Painted & { pts: V2[] })[] {
  const key = ({ face, on }: Painted) =>
    on === undefined ? depth(face) : depth(faces[on]!.face) - 1e-9;
  return faces
    .filter(({ face }) => facesViewer(face))
    .toSorted((a, b) => key(b) - key(a))
    .map((p) => ({ ...p, pts: p.face.map((q) => projectAt(pivot[0], pivot[1], q)) }));
}

function extent(faces: readonly Face[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of faces)
    for (const p of f) {
      const [x, y] = projectAt(0, 0, p);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  return { maxX, maxY, minX, minY };
}

// Seam stroke width in frame px: hides anti-aliasing cracks between facets.
const SEAM = 1.2;

// Whether a convex polygon covers a point, within SEAM / 2 of its edges.
function covers(poly: readonly V2[], p: V2): boolean {
  const sign = Math.sign(area(poly));
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    return cross(a, b, p) * sign >= 0 || segDist(p, a, b) <= SEAM / 2;
  });
}

// ------------------------------------------------------------------ render

const r2 = (v: number) => Math.round(v * 100) / 100;
const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

function tone(face: Face, ramp: readonly string[]): string {
  const l = dot(unit(polygonNormal(face)), LIGHT);
  // Lit facets spread over the upper tones; facets turned from the light take the deepest.
  const steps = [0.9, 0.78, 0.6, 0.3];
  const i = steps.findIndex((s) => l >= s);
  return ramp[i < 0 ? ramp.length - 1 : i]!;
}

// The viewBox is frame px and the SVG declares frame size; Tech loads it at `displayScale`.
function svgFrame(
  title: string,
  w: number,
  h: number,
  polys: { pts: V2[]; fill: string }[],
  tips: readonly { pts: V2[]; fill: string }[] = [],
) {
  const points = (pts: readonly V2[]) =>
    pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  // Notch tips sit under the facets with no seam, so they fill only the gap.
  const body = [
    ...tips.map(({ fill, pts }) => `  <polygon fill="${fill}" points="${points(pts)}"/>`),
    ...polys.map(
      ({ fill, pts }) =>
        `  <polygon fill="${fill}" stroke="${fill}" stroke-width="${SEAM}" stroke-linejoin="round" points="${points(pts)}"/>`,
    ),
  ].join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <title>${title}</title>\n${body}\n</svg>\n`;
}

// World units from the pivot for a point on the art's world plane (model units at frame scale):
// the art projects it to display px as DISPLAY * ((x - y) sqrt(3) / 2, (x + y) / 2), and the
// game projects world (X, Y) to display px as (X - Y, (X + Y) / 2), so X and Y invert the latter.
function world([x, y]: Point): V2 {
  const sx = (DISPLAY * (x - y) * Math.sqrt(3)) / 2;
  const sy = (DISPLAY * (x + y)) / 2;
  return [sx / 2 + sy, sy - sx / 2];
}

// The base ring as convex parts in world units from the pivot, from the same posed model.
function footprint(id: string, base: readonly Point[]): V2[][] {
  const parts = convexParts(base.map(world)).map((part) =>
    part.map(([x, y]) => [r2(x), r2(y)] as V2),
  );
  if (!parts.every(strictlyConvex)) throw new Error(`${id} footprint part is not convex`);
  return parts;
}

type FrameWriter = (file: string, source: string) => void;
const writeFrame: FrameWriter = (file, source) => writeFileSync(svgDir + file, source);

interface Built {
  file: string;
  collision: V2[][];
  footprint: V2[][];
  // The drawn alpha with its seam, before notch tips.
  mask: Mask;
}

// The polygons that show, bottom to top: one wholly under later ones is left out of the drawing.
function seen<T extends { pts: V2[] }>(polys: readonly T[], w: number, h: number): T[] {
  const taken = new Uint8Array(w * SS * h * SS);
  return polys
    .toReversed()
    .filter(({ pts }) => {
      let shows = false;
      rasterize([pts], w, h).cells.forEach((cell, i) => {
        if (!cell || taken[i]) return;
        taken[i] = 1;
        shows = true;
      });
      return shows;
    })
    .toReversed();
}

// Twice the area, in square frame px, a hull corner must add to stay.
const HULL_BEND = 25;
// The convex hull of points on whole frame px, less the corners that barely bend it.
function hull(points: readonly V2[]): V2[] {
  const sorted = points
    .map(([x, y]): V2 => [Math.round(x), Math.round(y)])
    .toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (list: readonly V2[]) => {
    const out: V2[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out.at(-2)!, out.at(-1)!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const corners = [...chain(sorted), ...chain(sorted.toReversed())];
  while (corners.length > 3) {
    const bends = corners.map((p, i) =>
      Math.abs(cross(corners.at(i - 1)!, p, corners[(i + 1) % corners.length]!)),
    );
    const least = Math.min(...bends);
    if (least >= HULL_BEND) break;
    corners.splice(bends.indexOf(least), 1);
  }
  return corners;
}

// The least share of a burst rock's drawing and collision that must agree.
const BURST_IOU = 0.93;

// A burst rock's collision: its stone's traced parts, then one convex part per crystal cluster
// that shows past the stone. Exact crystal outlines would take several times as many parts.
function burstCollision(
  id: string,
  stone: readonly Painted[],
  clusters: readonly number[][],
  faces: readonly Painted[],
  pivot: V2,
  drawn: Mask,
): V2[][] {
  const [w, h] = [drawn.width / SS, drawn.height / SS];
  const own = grow(
    rasterize(
      projected(stone, pivot).map(({ pts }) => pts),
      w,
      h,
    ),
    SEAM / 2,
  );
  const parts = [
    ...trace(own).collision,
    ...clusters
      .map((cluster) => cluster.flatMap((i) => faces[i]!.face))
      .map((points) => hull(points.map((p) => projectAt(pivot[0], pivot[1], p))))
      .filter((part) => rasterize([part], w, h).cells.some((cell, i) => cell && !own.cells[i])),
  ];
  if (!parts.every(strictlyConvex)) throw new Error(`${id} collision part is not convex`);
  const covered = rasterize(parts, w, h).cells;
  let [both, either] = [0, 0];
  covered.forEach((cell, i) => {
    if (cell && drawn.cells[i]) both++;
    if (cell || drawn.cells[i]) either++;
  });
  if (both / either < BURST_IOU) {
    throw new Error(`${id}: collision agrees with ${(both / either).toFixed(3)} of the drawing`);
  }
  return parts;
}

// `drawn` defaults to the model's facets in `ramp`; a crystal variant passes its stone facets plus
// its crystals or vein. The scale always comes from the stone model, so a variant keeps its plain
// shape's size, base ring and footprints.
function build(
  id: string,
  { base, faces: model }: { base: Point[]; faces: Face[] },
  frames: number,
  widthDisplay: number,
  ramp: readonly string[],
  {
    clusters,
    drawn = model.map((face) => ({ face, ramp })),
    write = writeFrame,
  }: { clusters?: readonly number[][]; drawn?: readonly Painted[]; write?: FrameWriter } = {},
) {
  // Scale so frame 0's silhouette is the target width.
  const e0 = extent(model);
  const scale = widthDisplay / DISPLAY / (e0.maxX - e0.minX);
  const yaws = Array.from({ length: frames }, (_, k) => (k * 2 * Math.PI) / frames);
  const posed = yaws.map((y) => {
    const faces = yawed(
      drawn.map((p) => p.face),
      y,
      scale,
    );
    return faces.map((face, i): Painted => {
      const { on, ramp: own } = drawn[i]!;
      return on === undefined ? { face, ramp: own } : { face, on, ramp: own };
    });
  });
  const bases = yaws.map((y) => yawed([base], y, scale)[0]!);
  const bounds = posed
    .map((p) => extent(p.map(({ face }) => face)))
    .reduce((a, b) => ({
      maxX: Math.max(a.maxX, b.maxX),
      maxY: Math.max(a.maxY, b.maxY),
      minX: Math.min(a.minX, b.minX),
      minY: Math.min(a.minY, b.minY),
    }));
  const margin = 2;
  // Symmetric horizontal margins keep the pivot at the frame's horizontal centre.
  const half = Math.ceil(Math.max(-bounds.minX, bounds.maxX)) + margin;
  const w = half * 2;
  const top = Math.ceil(-bounds.minY) + margin;
  const h = top + Math.ceil(bounds.maxY) + margin;
  const pivot: V2 = [half, top];
  const built: Built[] = posed.map((faces, k) => {
    const polys = clusters ? seen(projected(faces, pivot), w, h) : projected(faces, pivot);
    const file = frames > 1 ? `${id}-${k}.svg` : `${id}.svg`;
    const fills = polys.map(({ face, pts, ramp: own }) => ({ fill: tone(face, own), pts }));
    // The same-colour seam stroke grows the drawing by SEAM / 2.
    const drawn = grow(
      rasterize(
        polys.map((p) => p.pts),
        w,
        h,
      ),
      SEAM / 2,
    );
    if (clusters) {
      const stone = faces.slice(0, model.length);
      const collision = burstCollision(`${id} ${k}`, stone, clusters, faces, pivot, drawn);
      write(file, svgText(svgFrame(`${id} ${k}`, w, h, fills)));
      return { collision, file, footprint: footprint(`${id} ${k}`, bases[k]!), mask: drawn };
    }
    const { collision, tips } = trace(drawn);
    // A tip takes the colour of the topmost facet over its apex.
    const filled = tips.map((pts) => ({
      fill: fills.findLast((f) => covers(f.pts, pts[1]!))?.fill ?? ramp.at(-1)!,
      pts: pts.map(([x, y]) => [r2(x), r2(y)] as V2),
    }));
    write(file, svgText(svgFrame(`${id} ${k}`, w, h, fills, filled)));
    check(`${id} ${k}`, collision, union(drawn, rasterize(tips, w, h)));
    return { collision, file, footprint: footprint(`${id} ${k}`, bases[k]!), mask: drawn };
  });
  const footprintRadius = Math.max(
    ...bases.flatMap((ring) => ring.map((p) => Math.hypot(...world(p)))),
  );
  return { built, footprintRadius, h, pivot, w };
}

// ------------------------------------------------------------------ tint

const palette = JSON.parse(readFileSync(`${art}space-palette.json`, "utf8")) as {
  colors: Record<string, string>;
};
const galaxies = JSON.parse(readFileSync(`${art}galaxies.json`, "utf8")) as {
  galaxies: Record<
    string,
    {
      tint: { lightness: number; chroma: number; hue: number; light?: boolean };
      colors: Record<string, string>;
    }
  >;
};

function backdropLit(
  field: Record<string, string>,
  { chroma, hue, light }: { chroma: number; hue: number; light?: boolean },
): string {
  if (light) {
    const [L] = toOklab(rgb(field.background!));
    return oklch(L - BACKDROP_LIGHT_DROP, chroma, hue);
  }
  const [L] = toOklab(rgb(field.environmentDetail!));
  let lightness = L + BACKDROP_LIFT;
  let colour = oklch(lightness, chroma * BACKDROP_CHROMA, hue);
  while (
    contrast(field.background!.slice(1), colour.slice(1)) >= BACKDROP_MAX_CONTRAST &&
    lightness > 0
  ) {
    lightness -= 0.002;
    colour = oklch(lightness, chroma * BACKDROP_CHROMA, hue);
  }
  return colour;
}

function multiply(colour: string, k: number): string {
  const scaled = rgb(colour).map((c) => Math.round(c * k)) as unknown as [number, number, number];
  return hex(scaled).toUpperCase();
}

const [, ba, bb] = toOklab(rgb(palette.colors.environmentDetail!));
const baseTint = { chroma: Math.hypot(ba, bb), hue: (Math.atan2(bb, ba) * 180) / Math.PI };
const fields = [
  { id: "base", colors: palette.colors, tint: baseTint },
  ...Object.entries(galaxies.galaxies).map(([id, g]) => ({ id, colors: g.colors, tint: g.tint })),
].map(({ colors, id, tint }) => {
  const lit = backdropLit(colors, tint);
  return { colors, id, lit, side: multiply(lit, BACKDROP_SIDE) };
});
// Both tones stay field: on a light field the side is the darker, higher-contrast tone.
for (const { colors, id, lit, side } of fields) {
  for (const [name, colour] of [
    ["backdropLit", lit],
    ["backdropSide", side],
  ] as const) {
    const ratio = contrast(colors.background!.slice(1), colour.slice(1));
    if (ratio >= BACKDROP_MAX_CONTRAST) {
      throw new Error(
        `${name} on ${id} is ${ratio.toFixed(2)}:1, not below ${BACKDROP_MAX_CONTRAST}:1`,
      );
    }
  }
}
const tints = Object.fromEntries(
  fields.map(({ id, lit, side }) => [id, { backdropLit: lit, backdropSide: side }]),
);

// ------------------------------------------------------------------ main

// Ore ramp, lit to shadow (art/tools/ore.ts): crystal rocks read as the same ore as the nugget a
// rock releases.
const ORE = ORE_RAMP;

// A rock's drawing: its crystal cluster, if any. `burst` draws an ore-field rock's crystals; `vein` draws it as a flush ore vein set into the
// crown instead of standing crystals.
export type Look = { burst?: boolean; cluster?: Cluster; vein?: boolean };
const PLAIN: Look = {};

// A fitted crystal stays half a frame px inside the silhouette, so an antialiasing renderer
// draws no crystal pixel past it either.
const FIT_MARGIN: readonly V2[] = (() => {
  const r = SS / 2;
  const disc: V2[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) disc.push([dx, dy]);
  return disc;
})();

// Cells of `polys` (frame px), rasterized as `rasterize` does, that fall outside `mask` or
// within FIT_MARGIN of its edge.
function outside(mask: Mask, polys: readonly V2[][]): number {
  if (!polys.length) return 0;
  const xs = polys.flat().map(([x]) => x);
  const ys = polys.flat().map(([, y]) => y);
  const [ox, oy] = [Math.floor(Math.min(...xs)) - 1, Math.floor(Math.min(...ys)) - 1];
  const [bw, bh] = [Math.ceil(Math.max(...xs)) - ox + 2, Math.ceil(Math.max(...ys)) - oy + 2];
  const local = rasterize(
    polys.map((poly) => poly.map(([x, y]) => [x - ox, y - oy] as V2)),
    bw,
    bh,
  );
  const drawn = (gx: number, gy: number) =>
    gx >= 0 && gy >= 0 && gx < mask.width && gy < mask.height && mask.cells[gy * mask.width + gx];
  let count = 0;
  for (let y = 0; y < local.height; y++) {
    for (let x = 0; x < local.width; x++) {
      if (!local.cells[y * local.width + x]) continue;
      const [gx, gy] = [x + ox * SS, y + oy * SS];
      if (FIT_MARGIN.some(([dx, dy]) => !drawn(gx + dx, gy + dy))) count++;
    }
  }
  return count;
}

// The closest approach of two crystal axes, sampled along both.
function apart(a: { from: Point; to: Point }, b: { from: Point; to: Point }): number {
  const at = (p: { from: Point; to: Point }, t: number): Point => [
    p.from[0] + (p.to[0] - p.from[0]) * t,
    p.from[1] + (p.to[1] - p.from[1]) * t,
    p.from[2] + (p.to[2] - p.from[2]) * t,
  ];
  let best = Infinity;
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 20; j++) {
      const [p, q] = [at(a, i / 20), at(b, j / 20)];
      best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    }
  }
  return best;
}

// Crystal sizes a fit tries, largest first; a crystal that fits at none is left out.
const CRYSTAL_SCALES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2];
// Each crystal variant's fitted crystal sizes, in cluster order (0 for one left out).
export const CRYSTAL_FITS = new Map<string, number[]>();

// The variant's cluster with each crystal at the largest tried size that keeps it inside the
// plain rock's drawn silhouette in every frame, so collision stays the plain rock's. A crystal
// with no fitting size is left out, with its seat. `plain` is the plain rock's build.
function fittedCrystals(
  shape: (typeof SHAPES)[number],
  model: { base: Point[]; faces: Face[] },
  count: number,
  plain: ReturnType<typeof build>,
): { drawn: Painted[]; sizes: number[] } {
  const spec = CLASSES[shape.size];
  const frames = plain.built.length;
  const e0 = extent(model.faces);
  const scale = shape.width / DISPLAY / (e0.maxX - e0.minX);
  const yaws = Array.from({ length: frames }, (_, k) => (k * 2 * Math.PI) / frames);
  const front = (faces: readonly Face[], yaw: number) =>
    yawed(faces, yaw, scale)
      .filter(facesViewer)
      .map((face) => face.map((q) => projectAt(plain.pivot[0], plain.pivot[1], q)));
  const masks = yaws.map((yaw) => rasterize(front(model.faces, yaw), plain.w, plain.h));
  // The crown facets nearest the yaw axis turn least across the frames, so they hold the
  // largest crystals that stay inside the silhouette.
  const { stone, crystals } = crystalParts(model.faces, spec, shape.seed, ORE, count);
  // A crystal also keeps clear of the crystals already placed, so no two pass through each other.
  const placed: ReturnType<(typeof crystals)[number]["axis"]>[] = [];
  const sizes = crystals.map(({ axis, faces }) => {
    const size =
      CRYSTAL_SCALES.find((s) => {
        const own = axis(s);
        if (placed.some((other) => apart(own, other) < own.radius + other.radius)) return false;
        const drawn = faces(s).map(({ face }) => face);
        return yaws.every((yaw, k) => outside(masks[k]!, front(drawn, yaw)) === 0);
      }) ?? 0;
    if (size) placed.push(axis(size));
    return size;
  });
  crystals.forEach(({ seat }, k) => {
    if (!sizes[k] && seat !== undefined) stone[seat]!.ramp = STONE;
  });
  return {
    drawn: [...stone, ...crystals.flatMap(({ faces }, k) => (sizes[k] ? faces(sizes[k]) : []))],
    sizes,
  };
}

// A vein's share of the rock's upward facet area.
const VEIN_AREA = 0.12;
// Heights a vein facet's crystal point rises to, as a share of the facet's size (the square root
// of twice its area), highest first.
const VEIN_LIFTS = [0.35, 0.28, 0.21, 0.14, 0.07];
// The inset crystal's margin inside its vein facet, as a share of the facet.
const VEIN_INSET = 0.22;

// A flush ore vein: a connected patch of upward crown facets, grown from the one nearest the
// yaw axis toward the nearest neighbours that are not thin slivers, until it covers
// VEIN_AREA of the upward area. `crystal(i, lift)` is the crystal set on vein facet `i`,
// inset by VEIN_INSET of its size: three facets meeting at a point raised `lift` times the facet's
// size along its normal, drawn just after the facet. The vein's facets and crystals take the ore
// ramp's shadow tones, as the crown facets under standing crystals do, so a vein shows the same
// darker purples as a large rock's standing crystals under the same light.
function vein(faces: readonly Face[], seed: number) {
  const rnd = seededRandom(seed * 29 + 11);
  const key = (p: Point) => p.map((v) => v.toFixed(6)).join(",");
  const area3 = (f: Face) => Math.hypot(...polygonNormal(f)) / 2;
  const info = faces.map((face, i) => {
    const c = centroid(face);
    const n = unit(polygonNormal(face));
    const edges = face.map((p, k) => [key(p), key(face[(k + 1) % face.length]!)].sort().join("|"));
    const longest = Math.max(
      ...face.map((p, k) => {
        const q = face[(k + 1) % face.length]!;
        return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      }),
    );
    // Height over the longest edge: a sliver's is small.
    const stout = (2 * area3(face)) / longest / longest;
    return { area: area3(face), c, edges, i, n, ok: n[2] > 0.35 && stout > 0.18 };
  });
  const upward = info.filter(({ ok }) => ok);
  const total = upward.reduce((sum, { area }) => sum + area, 0);
  const start = upward.toSorted(
    (a, b) => Math.hypot(a.c[0], a.c[1]) - Math.hypot(b.c[0], b.c[1]),
  )[0]!;
  const chosen = [start.i];
  let covered = start.area;
  while (covered < VEIN_AREA * total) {
    const edges = new Set(chosen.flatMap((i) => info[i]!.edges));
    const next = upward
      .filter(({ i, edges: own }) => !chosen.includes(i) && own.some((e) => edges.has(e)))
      .toSorted(
        (a, b) =>
          Math.hypot(a.c[0] - start.c[0], a.c[1] - start.c[1]) -
          Math.hypot(b.c[0] - start.c[0], b.c[1] - start.c[1]),
      )[0];
    if (!next) break;
    chosen.push(next.i);
    covered += next.area;
  }
  const height = new Map(chosen.map((i) => [i, 0.7 + rnd() * 0.3]));
  const crystal = (i: number, lift: number): Face[] => {
    const face = faces[i]!;
    const { c, n } = info[i]!;
    if (!lift) return [];
    const apex = add(c, n, lift * Math.sqrt(2 * area3(face)) * height.get(i)!);
    const inset = face.map((p) => add(c, [p[0] - c[0], p[1] - c[1], p[2] - c[2]], 1 - VEIN_INSET));
    return inset.map((p, k): Face => [p, inset[(k + 1) % inset.length]!, apex]);
  };
  return { chosen, crystal };
}

// Each vein variant's facets and their crystal lifts, in vein order.
export const VEIN_FITS = new Map<string, number[]>();

// The vein with each facet's crystal at the highest VEIN_LIFTS height that keeps FIT_MARGIN
// inside the plain silhouette in every frame; a facet whose crystal fits at none is a flat ore
// facet. Vein facets are the plain facets recoloured, so the outline is the plain rock's.
function fittedVein(
  shape: (typeof SHAPES)[number],
  model: { base: Point[]; faces: Face[] },
  plain: ReturnType<typeof build>,
): Painted[] {
  const frames = plain.built.length;
  const e0 = extent(model.faces);
  const scale = shape.width / DISPLAY / (e0.maxX - e0.minX);
  const yaws = Array.from({ length: frames }, (_, k) => (k * 2 * Math.PI) / frames);
  const front = (faces: readonly Face[], yaw: number) =>
    yawed(faces, yaw, scale)
      .filter(facesViewer)
      .map((face) => face.map((q) => projectAt(plain.pivot[0], plain.pivot[1], q)));
  const masks = yaws.map((yaw) => rasterize(front(model.faces, yaw), plain.w, plain.h));
  const inside = (faces: readonly Face[]) =>
    yaws.every((yaw, k) => outside(masks[k]!, front(faces, yaw)) === 0);
  const { chosen, crystal } = vein(model.faces, shape.seed);
  const lifts = chosen.map((i) => VEIN_LIFTS.find((lift) => inside(crystal(i, lift))) ?? 0);
  VEIN_FITS.set(shape.id, lifts);
  const veined = new Set(chosen);
  return [
    ...model.faces.map((face, i) => ({ face, ramp: veined.has(i) ? seatOf(ORE) : STONE })),
    ...chosen.flatMap((i, k) =>
      crystal(i, lifts[k]!).map((face): Painted => ({ face, on: i, ramp: seatOf(ORE) })),
    ),
  ];
}

function rock(write: FrameWriter, look: Look, shape: (typeof SHAPES)[number]) {
  const spec = CLASSES[shape.size];
  const model = rockModel(spec, shape.seed, shape.aspect);
  const frames = spec.spin?.frames ?? 1;
  // Any other crystal variant fits its ore inside the plain rock and draws no cell outside it.
  const plain =
    look.cluster && !look.burst
      ? build(shape.id, model, frames, shape.width, STONE, { write: () => {} })
      : undefined;
  let drawn: Painted[] | undefined;
  let clusters: number[][] | undefined;
  if (look.burst) {
    ({ clusters, drawn } = burst(model.faces, shape.size, shape.seed));
  } else if (look.cluster && plain && look.vein) {
    drawn = fittedVein(shape, model, plain);
  } else if (look.cluster && plain) {
    const fit = fittedCrystals(shape, model, CLUSTER_CRYSTALS, plain);
    CRYSTAL_FITS.set(shape.id, fit.sizes);
    drawn = fit.drawn;
  }
  const { built, footprintRadius, h, pivot, w } = build(
    shape.id,
    model,
    frames,
    shape.width,
    STONE,
    drawn ? { ...(clusters && { clusters }), drawn, write } : { write },
  );
  if (plain) {
    if (w !== plain.w || h !== plain.h || !isDeepStrictEqual(pivot, plain.pivot)) {
      throw new Error(`${shape.id} frame differs from its plain rock`);
    }
    built.forEach(({ collision, mask }, k) => {
      const base = plain.built[k]!;
      const extra = mask.cells.reduce((n, cell, i) => n + (cell && !base.mask.cells[i] ? 1 : 0), 0);
      if (extra || !isDeepStrictEqual(collision, base.collision)) {
        throw new Error(`${shape.id} ${k} draws ${extra} cells outside its plain rock`);
      }
    });
  }
  return {
    id: shape.id,
    size: shape.size,
    frame: { width: w, height: h },
    display: { width: r2(w * DISPLAY), height: r2(h * DISPLAY) },
    pivot: [r5(pivot[0] / w), r5(pivot[1] / h)],
    footprintRadius: r2(footprintRadius),
    spin: spec.spin ? { degPerSecond: spec.spin.degPerSecond } : false,
    frames: built.map((b) => ({
      file: `/art/asteroids/${b.file}`,
      collision: b.collision,
      footprint: b.footprint,
    })),
  };
}

type Shape = (typeof SHAPES)[number];

export function rockFrames(shape: Shape, look: Look) {
  const frames: { file: string; source: string }[] = [];
  const entry = rock(
    (file, source) => {
      frames.push({ file, source });
    },
    look,
    shape,
  );
  return { entry, frames };
}

function rockSheet(shape: Shape, look = PLAIN) {
  const { id } = shape;
  const { entry, frames } = rockFrames(shape, look);
  const { width, height } = entry.frame;
  const columns = 4;
  const wide = width * columns;
  const high = height * Math.ceil(frames.length / columns);
  const layout = packAtlas(
    { compare: () => 0, extrude: 0, maxSize: Math.max(wide, high), widths: [wide] },
    [{ rectangles: frames.map(() => entry.frame), value: id }],
  )?.pages[0];
  if (!entry.spin || frames.length !== 24 || !layout || layout.height !== high) {
    throw new Error(`Invalid rotating asteroid sheet: ${id}`);
  }
  const namespace = "http://www.w3.org/2000/svg";
  const root = `<svg xmlns="${namespace}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  const roots = frames.map(({ file, source }, k) => {
    if (file !== `${id}-${k}.svg` || !source.startsWith(root) || !source.endsWith("</svg>")) {
      throw new Error(`Invalid rotating asteroid frame: ${file}`);
    }
    const { x, y } = layout.placed[0]!.at[k]!;
    return `<svg id="${id}-${k}" x="${x}" y="${y}" ${source.slice("<svg ".length)}`;
  });
  const text = `<svg xmlns="${namespace}" width="${wide}" height="${high}" viewBox="0 0 ${wide} ${high}">${roots.join("")}</svg>\n`;
  return { entry, frames, text };
}

function writeChanged(path: string, text: string) {
  if (!existsSync(path) || readFileSync(path, "utf8") !== text) {
    writeFileSync(path, text);
  }
}

type CatalogRow = { id: string; svgSheet?: string };
type Catalog = { asteroids: CatalogRow[]; crystals?: unknown };

/** The shipped packing choices for an ordinary build without an installed catalog. */
function initialCatalog(): Catalog {
  const staticSheet = sheetUrl(STATIC_PLAIN);
  const asteroids = packing.map((row) => {
    if (row.svgSheet !== staticSheet) return row;
    const shape = STATIC_SHAPES.find(({ id }) => id === row.id);
    if (!shape) throw new Error(`Unexpected static rock selection: ${row.id}`);
    return { ...JSON.parse(json(rockFrames(shape, PLAIN).entry)), svgSheet: row.svgSheet };
  });
  return { asteroids };
}

async function catalogText(data: unknown, path = catalogPath) {
  return format(json(data), { ...(await resolveConfig(path)), filepath: path });
}

function checkedRockSheet(row: CatalogRow, shape: Shape, requireLoose: boolean) {
  const { entry, frames, text } = rockSheet(shape);
  const standalone = checkRockFrames(row, entry, frames, requireLoose);
  return { entry, standalone, text };
}

function checkRockFrames(
  row: CatalogRow,
  entry: ReturnType<typeof rock>,
  frames: readonly { file: string; source: string }[],
  requireLoose: boolean,
) {
  const { id } = entry;
  const original = { ...row };
  delete original.svgSheet;
  if (!isDeepStrictEqual(JSON.parse(json(entry)), original)) {
    throw new Error(`The ${id} model differs from the installed catalog`);
  }
  const standalone = frames.filter(({ file }) => existsSync(svgDir + file));
  if (requireLoose && standalone.length !== frames.length) {
    throw new Error(`Missing standalone frames for ${id}`);
  }
  for (const { file, source } of standalone) {
    if (readFileSync(svgDir + file, "utf8") !== source) {
      throw new Error(`${file} differs from the ${id} model`);
    }
  }
  return standalone;
}

function staticRockSheet(catalog: Catalog, select = false) {
  const rows = catalog.asteroids;
  const shapes = STATIC_SHAPES;
  const pageId = STATIC_PLAIN;
  const path = sheetUrl(pageId);
  const selected = rows.filter(({ svgSheet }) => svgSheet === path);
  if (!select && !selected.length) return undefined;
  if (selected.some(({ id }) => !shapes.some((shape) => shape.id === id))) {
    throw new Error(`Unexpected catalog selection for ${path}`);
  }
  const items = shapes.map((shape) => {
    const row = rows.find(({ id }) => id === shape.id);
    if (!row || (row.svgSheet !== path && (!select || row.svgSheet !== undefined))) {
      throw new Error(`Select the complete static rock set for ${path}: ${shape.id}`);
    }
    const { entry, frames } = rockFrames(shape, PLAIN);
    checkRockFrames(row, entry, frames, row.svgSheet === undefined);
    const { file, source } = frames[0]!;
    if (entry.spin || frames.length !== 1 || file !== `${shape.id}.svg`) {
      throw new Error(`Invalid static rock member: ${file}`);
    }
    return { rectangles: [entry.frame], value: { entry, row, source } };
  });
  const text = staticPage(path, items);
  return {
    entries: new Map(items.map(({ value: { entry } }) => [entry.id, { ...entry, svgSheet: path }])),
    file: sheetFile(pageId),
    path,
    rows: items.map(({ value: { row } }) => row),
    text,
  };
}

// One sheet of still rocks, each frame as a nested root at its packed place.
function staticPage<T extends { entry: { id: string }; source: string }>(
  path: string,
  items: readonly { rectangles: { width: number; height: number }[]; value: T }[],
): string {
  const layout = packAtlas(
    { compare: () => 0, extrude: 0, maxSize: 1280, widths: [768, 1024, 1280] },
    items,
  );
  if (layout?.pages.length !== 1) throw new Error(`Expected one static rock page for ${path}`);
  const { width, height, placed } = layout.pages[0]!;
  const roots = placed.map(({ item: { value }, at }) => {
    const { x, y } = at[0]!;
    return `<svg id="${value.entry.id}-0" x="${x}" y="${y}" ${value.source.slice("<svg ".length)}`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${roots.join("")}</svg>\n`;
}

async function selectRockSheets(catalog: Catalog, shapes: readonly Shape[], retireM1 = false) {
  const rows = catalog.asteroids;
  const catalogFile = catalogPath;
  const sheets = shapes.map((shape) => {
    const { id } = shape;
    const row = rows.find((candidate) => candidate.id === id);
    const path = sheetUrl(id);
    if (!row || (row.svgSheet !== undefined && row.svgSheet !== path)) {
      throw new Error(`The asteroid catalog must own ${id}`);
    }
    return {
      id,
      path,
      row,
      ...checkedRockSheet(row, shape, !retireM1 && row.svgSheet === undefined),
    };
  });

  for (const { path, row } of sheets) row.svgSheet = path;
  const updated = await catalogText(catalog, catalogFile);
  for (const { id, text } of sheets) writeChanged(svgDir + sheetFile(id), text);
  writeChanged(catalogFile, updated);
  if (retireM1) {
    for (const { file } of sheets[0]!.standalone) rmSync(svgDir + file, { force: true });
  }
}

type Entry = ReturnType<typeof rock>;

// Each crystal variant with its sheet, checked against its plain shape's catalog row: the same
// footprints and, but for a burst, the same frame, pivot and collision frame for frame.
export function crystalVariants(plain: readonly Entry[]) {
  const sheets: { file: string; text: string }[] = [];
  const statics: Record<
    Cluster,
    { rectangles: Entry["frame"][]; value: { entry: Entry; source: string } }[]
  > = {
    full: [],
    small: [],
  };
  const entries = CRYSTAL_VARIANTS.map((variant) => {
    const look: Look = {
      cluster: variant.cluster,
      ...(variant.cluster === "full" ? { burst: true } : {}),
      ...(variant.size === "medium" ? { vein: true } : {}),
    };
    const base = plain.find(({ id }) => id === variant.shape)!;
    let entry: Entry;
    let svgSheet: string;
    if (CLASSES[variant.size].spin) {
      const sheet = rockSheet(variant, look);
      entry = sheet.entry;
      svgSheet = sheetUrl(variant.id);
      sheets.push({ file: sheetFile(variant.id), text: sheet.text });
    } else {
      const { entry: still, frames } = rockFrames(variant, look);
      entry = still;
      svgSheet = sheetUrl(CRYSTAL_STATIC_PAGES[variant.cluster]);
      statics[variant.cluster].push({
        rectangles: [entry.frame],
        value: { entry, source: frames[0]!.source },
      });
    }
    const row: Entry & { svgSheet?: string } = { ...base };
    delete row.svgSheet;
    // Its base on the world plane is its plain rock's, so placement and ship contact are too.
    if (
      entry.footprintRadius !== base.footprintRadius ||
      entry.frames.some(
        ({ footprint: own }, k) => !isDeepStrictEqual(own, base.frames[k]!.footprint),
      )
    ) {
      throw new Error(`${variant.id} footprints differ from ${variant.shape}`);
    }
    if (look.burst) return { ...entry, svgSheet };
    // Everything but the id and the frame files.
    const keep = (e: Entry) => ({
      ...e,
      id: "",
      frames: e.frames.map((frame) => ({ ...frame, file: "" })),
    });
    if (!isDeepStrictEqual(JSON.parse(json(keep(entry))), JSON.parse(json(keep(row))))) {
      throw new Error(`${variant.id} frame, collision or footprints differ from ${variant.shape}`);
    }
    return { ...entry, svgSheet };
  });
  for (const cluster of ["full", "small"] as const) {
    const id = CRYSTAL_STATIC_PAGES[cluster];
    sheets.push({ file: sheetFile(id), text: staticPage(sheetUrl(id), statics[cluster]) });
  }
  const variants = Object.fromEntries(
    SHAPES.map(({ id }) => [
      id,
      Object.fromEntries(
        CRYSTAL_VARIANTS.filter(({ shape }) => shape === id).map((v) => [v.cluster, v.id]),
      ),
    ]),
  );
  return {
    crystals: { ramp: ORE, selection: CRYSTAL_SELECTION, variants, rocks: entries },
    sheets,
  };
}

async function rebuild(catalog: Catalog, backdropOnly: boolean) {
  const staticPlain = backdropOnly ? undefined : staticRockSheet(catalog);
  const selected = new Set(
    catalog.asteroids.filter(({ id, svgSheet }) => svgSheet === sheetUrl(id)).map(({ id }) => id),
  );
  const asteroids = backdropOnly
    ? []
    : SHAPES.map((shape) => {
        const still = staticPlain?.entries.get(shape.id);
        if (still) return still;
        if (CLASSES[shape.size].spin && selected.has(shape.id)) {
          const { entry, text } = rockSheet(shape);
          writeChanged(svgDir + sheetFile(shape.id), text);
          return { ...entry, svgSheet: sheetUrl(shape.id) };
        }
        return rock(writeFrame, PLAIN, shape);
      });

  if (staticPlain) writeChanged(svgDir + staticPlain.file, staticPlain.text);

  // The crystal variants' sheets ship beside the plain ones; their rows and selection rule go to
  // `crystals`, outside `asteroids`, so placement and saves choose only plain shapes.
  let crystals = catalog.crystals;
  if (!backdropOnly) {
    const variants = crystalVariants(asteroids);
    for (const { file, text } of variants.sheets) writeChanged(svgDir + file, text);
    crystals = variants.crystals;
  }

  const white = "#FFFFFF";
  const grey = [
    white,
    white,
    multiply(white, (1 + BACKDROP_SIDE) / 2),
    multiply(white, BACKDROP_SIDE),
    multiply(white, BACKDROP_SIDE),
  ];
  const sprites = BACKDROP.map((b) => {
    const model = rockModel(CLASSES.medium, b.seed, b.aspect);
    const { h, pivot, w } = build(b.id, model, 1, b.width, grey);
    return {
      id: b.id,
      file: `/art/asteroids/${b.id}.svg`,
      frame: { width: w, height: h },
      display: { width: r2(w * DISPLAY), height: r2(h * DISPLAY) },
      pivot: [r5(pivot[0] / w), r5(pivot[1] / h)],
      tint: "backdropLit",
    };
  });

  writeFileSync(
    catalogPath,
    await catalogText({
      version: 1,
      displayScale: DISPLAY,
      stone: STONE,
      asteroids: backdropOnly ? catalog.asteroids : asteroids,
      crystals,
      backdrop: {
        sideScale: BACKDROP_SIDE,
        rule: { lift: BACKDROP_LIFT, chromaScale: BACKDROP_CHROMA, lightDrop: BACKDROP_LIGHT_DROP },
        sprites,
      },
      tints,
    }),
  );

  // The root manifest names the asteroid data next to the other data files.
  if (!backdropOnly) {
    linkData("core", { asteroids: "/art/asteroids.json" });
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const backdropOnly = args.includes("--backdrop-only");
  const m1Only = args.includes("--m1-sheet");
  const rotatingOnly = args.includes("--rotating-sheets");
  const staticOnly = args.includes("--static-sheets");
  if ([backdropOnly, m1Only, rotatingOnly, staticOnly].filter(Boolean).length > 1) {
    throw new Error("Choose one asteroid export mode");
  }
  if (staticOnly) {
    const plain = JSON.parse(readFileSync(catalogPath, "utf8")) as Catalog;
    const page = staticRockSheet(plain, true)!;
    for (const row of page.rows) row.svgSheet = page.path;
    const plainText = await catalogText(plain);
    writeChanged(svgDir + page.file, page.text);
    writeChanged(catalogPath, plainText);
  } else {
    const catalog =
      m1Only || rotatingOnly || backdropOnly || existsSync(catalogPath)
        ? (JSON.parse(readFileSync(catalogPath, "utf8")) as Catalog)
        : initialCatalog();
    if (m1Only || rotatingOnly) {
      const shapes = SHAPES.filter(({ id, size }) =>
        m1Only ? id === M1_ID : id !== M1_ID && Boolean(CLASSES[size].spin),
      );
      await selectRockSheets(catalog, shapes, m1Only);
    } else {
      await rebuild(catalog, backdropOnly);
    }
  }
}
