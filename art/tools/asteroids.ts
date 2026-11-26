// Asteroids: seeded low-poly rocks in the shared solid-model projection, flat fills, no strokes
// beyond a same-colour seam. Writes SVG frames or selected sheets to public/art/asteroids/, asteroids.json
// (frame, display, pivot, drawn collision parts, world footprints, drift and spin data, backdrop
// tints, and the crystal variants with their selection rule under `crystals`) and links it from
// the root manifest. The crystal variants of the plain shapes go to their own sheets.
// Usage: node art/tools/asteroids.ts [--backdrop-only|--m1-sheet|--rotating-sheets|--static-sheets|--crystal-sheets]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";

import { packAtlas } from "@andornaut/art-kit/build/atlasLayout";
import { contrast } from "@andornaut/art-kit/build/colour";
import { format, resolveConfig } from "prettier";

import { linkData } from "./manifest.ts";
import { svgText } from "./svg-text.ts";
import { ORE_RAMP } from "./ore.ts";
import { fromOklab, hex, rgb, toOklab } from "./oklab.ts";
import { depth, facesViewer, json, type Point, projectAt } from "./projection.ts";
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
  drift: { eligible: boolean; speed: [number, number] }; // logical px per second
  spin: { frames: number; degPerSecond: [number, number] } | null;
}

const CLASSES: Record<SizeClass, ClassSpec> = {
  small: {
    vertices: [7, 9],
    height: 0.72,
    notches: [0, 1],
    notchDepth: 0.6,
    peaks: 1,
    drift: { eligible: true, speed: [14, 32] },
    spin: { frames: 24, degPerSecond: [8, 18] },
  },
  medium: {
    vertices: [9, 12],
    height: 0.72,
    notches: [1, 1],
    notchDepth: 0.6,
    peaks: 2,
    drift: { eligible: true, speed: [8, 20] },
    spin: { frames: 24, degPerSecond: [4, 10] },
  },
  large: {
    vertices: [12, 15],
    height: 0.6,
    notches: [1, 2],
    notchDepth: 0.62,
    peaks: 2,
    drift: { eligible: false, speed: [0, 0] },
    spin: null,
  },
  huge: {
    vertices: [15, 20],
    height: 0.5,
    notches: [1, 2],
    notchDepth: 0.68,
    peaks: 3,
    drift: { eligible: false, speed: [0, 0] },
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

// Crystal variants of the medium and larger shapes. Each draws its plain shape's stone with ore
// set into the crown, inside the plain rock's drawn silhouette in every frame, so its frame,
// pivot, collision and footprints are the plain shape's. A spinning medium rock has room only for
// flush veins; a large or huge rock carries standing crystals. `full` is for an
// ore-field rock (more veins on a medium rock, five crystals on a large one); ore fields place
// only medium and large rocks. `small` (a small vein, or two crystals on a
// large or huge rock) is for the share of other rocks `CRYSTAL_SELECTION` picks. Small rocks have
// none.
export type Cluster = "full" | "small";
// Standing crystals per cluster on a large or huge rock.
const CLUSTER_CRYSTALS: Readonly<Record<Cluster, Readonly<Record<SizeClass, number>>>> = {
  full: { small: 0, medium: 0, large: 5, huge: 0 },
  small: { small: 0, medium: 0, large: 2, huge: 2 },
};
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
    share: 0.25,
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

function normal(points: readonly Point[]): Point {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length]!;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [nx, ny, nz];
}

function oklch(L: number, C: number, h: number): string {
  const r = (h * Math.PI) / 180;
  return hex(fromOklab(L, C * Math.cos(r), C * Math.sin(r))).toUpperCase();
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  const rnd = mulberry(seed);
  const range = ([a, b]: [number, number]) => a + Math.floor(rnd() * (b - a + 1));
  const n = range(spec.vertices);
  const phase = [rnd() * 6.283, rnd() * 6.283, rnd() * 6.283];
  const notchAt = new Set<number>();
  const notches = range(spec.notches);
  while (notchAt.size < notches) notchAt.add(Math.floor(rnd() * n));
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

// Visible crown and upper shoulder facets are candidate seats for a pointed hexagonal prism.
// Keeping the base below the stone surface makes each prism emerge directly from the rock.
function crystalParts(
  faces: readonly Face[],
  spec: ClassSpec,
  seed: number,
  ore: readonly string[],
  index: number,
) {
  const rnd = mulberry(seed * 13 + index * 61 + 5);
  const radius = (0.058 + rnd() * 0.022) * (index === 0 ? 1.14 : 1);
  const length = (0.44 + rnd() * 0.14) * (index === 0 ? 1.18 : 1);
  const tilt = (rnd() - 0.5) * 0.36;
  return faces
    .map((face) => ({ c: centroid(face), n: unit(normal(face)) }))
    .filter(({ c, n }) => n[2] > 0.55 && c[2] > spec.height * 0.7 && dot(n, [1, 1, 1]) > 0.4)
    .map(({ c, n }) => {
      const lean = unit([n[0] * 0.35 + tilt, n[1] * 0.35 - tilt, 1]);
      const ref: Point = Math.abs(lean[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const u = unit(cross3(lean, ref));
      const v = cross3(lean, u);
      const base = add(c, lean, -0.055);
      // Length scales by `s`; the width keeps at least CRYSTAL_MIN_WIDTH of itself, so a short
      // crystal reads as a stubby gem rather than a needle.
      const build = (s: number): Painted[] => {
        const w = Math.max(s, CRYSTAL_MIN_WIDTH);
        const ring = (along: number, scale: number) =>
          Array.from({ length: 6 }, (_, i) => {
            const a = (i * Math.PI) / 3;
            return add(
              add(add(base, lean, along * s), u, Math.cos(a) * radius * scale * w),
              v,
              Math.sin(a) * radius * scale * w,
            );
          });
        const b0 = ring(0, 1);
        const t0 = ring(length * 0.73, 0.9);
        const tip = add(base, lean, length * s);
        const axisAt = (p: Point) =>
          add(base, lean, dot([p[0] - base[0], p[1] - base[1], p[2] - base[2]], lean));
        const outward = (f: Face): Face => {
          const fc = centroid(f);
          const o = axisAt(fc);
          return dot(normal(f), [fc[0] - o[0], fc[1] - o[1], fc[2] - o[2]]) >= 0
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
        radius: radius * Math.max(s, CRYSTAL_MIN_WIDTH),
      });
      return { axis, faces: build };
    });
}

const CRYSTAL_MIN_WIDTH = 0.7;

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
  const l = dot(unit(normal(face)), LIGHT);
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
    drawn = model.map((face) => ({ face, ramp })),
    write = writeFrame,
  }: { drawn?: readonly Painted[]; write?: FrameWriter } = {},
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
    const polys = projected(faces, pivot);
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

// A rock's drawing: its crystal cluster, if any. `vein` draws it as a flush ore vein set into the
// crown instead of standing crystals.
export type Look = { cluster?: Cluster; vein?: boolean };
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

// Use screen-space axes so two separate prisms cannot hide one another at play scale.
type CrystalProfile = { from: V2; to: V2; radius: number };

function apart(a: CrystalProfile, b: CrystalProfile): boolean {
  if (
    cross(a.from, a.to, b.from) * cross(a.from, a.to, b.to) < 0 &&
    cross(b.from, b.to, a.from) * cross(b.from, b.to, a.to) < 0
  ) {
    return false;
  }
  const gap = Math.min(
    segDist(a.from, b.from, b.to),
    segDist(a.to, b.from, b.to),
    segDist(b.from, a.from, a.to),
    segDist(b.to, a.from, a.to),
  );
  return gap >= a.radius + b.radius + 0.015;
}

const CRYSTAL_SCALES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2];
export const CRYSTAL_FITS = new Map<string, number[]>();

// Fit ore against the plain drawing in every frame at the rock's existing scale.
function oreFit(model: readonly Face[], width: number, plain: ReturnType<typeof build>) {
  const { minX, maxX } = extent(model);
  const scale = width / DISPLAY / (maxX - minX);
  const frames = plain.built.length;
  const yaws = Array.from({ length: frames }, (_, k) => (k * 2 * Math.PI) / frames);
  const front = (faces: readonly Face[], yaw: number) =>
    yawed(faces, yaw, scale)
      .filter(facesViewer)
      .map((face) => face.map((q) => projectAt(...plain.pivot, q)));
  const masks = yaws.map((yaw) => rasterize(front(model, yaw), plain.w, plain.h));
  return (faces: readonly Face[]) =>
    yaws.every((yaw, k) => outside(masks[k]!, front(faces, yaw)) === 0);
}

// Try different seats at each size. Within a size, prefer the most upright projected crystal
// and then the nearer root, so rear facets cannot hide a crystal's base.
function fittedCrystals(
  shape: (typeof SHAPES)[number],
  model: readonly Face[],
  count: number,
  plain: ReturnType<typeof build>,
): Painted[] {
  const inside = oreFit(model, shape.width, plain);
  const drawn = model.map((face) => ({ face, ramp: STONE }));
  const sizes: number[] = [];
  const placed: CrystalProfile[] = [];
  for (let index = 0; index < count; index++) {
    const candidates = crystalParts(model, CLASSES[shape.size], shape.seed, ORE, index);
    const fit = CRYSTAL_SCALES.flatMap((size) =>
      candidates
        .map(({ axis, faces }) => {
          const { from, to, radius } = axis(size);
          // Projection scales both screen axes by sqrt(3/2).
          const profile = {
            from: projectAt(0, 0, from),
            to: projectAt(0, 0, to),
            radius: radius * Math.sqrt(1.5),
          };
          const rise = profile.from[1] - profile.to[1];
          return { profile, faces, size, score: rise - 0.12 * depth([from]) };
        })
        .sort((a, b) => b.score - a.score),
    ).find(
      ({ profile, faces, size }) =>
        placed.every((other) => apart(profile, other)) &&
        inside(faces(size).map(({ face }) => face)),
    );
    if (!fit) throw new Error(`${shape.id} cannot fit crystal ${index + 1} of ${count}`);
    placed.push(fit.profile);
    sizes.push(fit.size);
    drawn.push(...fit.faces(fit.size));
  }
  CRYSTAL_FITS.set(shape.id, sizes);
  return drawn;
}

// Clip a plan-view vein segment to one crown triangle, then lift it to that triangle's plane.
// The clipped pieces meet at facet boundaries and travel with the rock through every spin frame.
function veinOnFacet(plan: V2[], face: Face, n: Point): Face {
  const triangle = face.map(([x, y]): V2 => [x, y]);
  for (const [i, a] of triangle.entries()) {
    const b = triangle[(i + 1) % triangle.length]!;
    plan = plan.flatMap((p, j): V2[] => {
      const q = plan[(j + 1) % plan.length]!;
      const from = cross(a, b, p);
      const to = cross(a, b, q);
      const points = from >= 0 ? [p] : [];
      if (from >= 0 !== to >= 0) {
        const t = from / (from - to);
        points.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
      return points;
    });
  }
  if (Math.abs(area(plan)) < 1e-7) return [];
  const [fx, fy, fz] = face[0]!;
  return plan.map(([x, y]) => [x, y, fz - (n[0] * (x - fx) + n[1] * (y - fy)) / n[2]]);
}

const VEIN_ORE = [ORE[2]!, ORE[2]!, ORE[3]!, ORE[3]!, ORE[4]!];
const VEIN_WALL = [ORE[4]!, ORE[4]!, ORE[4]!, "#3D2334", "#3D2334"];
const VEIN_SCALES = [1, 0.9, 0.8, 0.7, 0.6];
export const VEIN_FITS = new Map<string, number[]>();

// A tapered, angular seam with a dark wall along one side. Coordinates are along and across
// the seam in the rock's plan, before posing. Keep stone between strands even on full rocks.
function fittedVein(
  shape: (typeof SHAPES)[number],
  model: readonly Face[],
  cluster: Cluster,
  plain: ReturnType<typeof build>,
): Painted[] {
  const rnd = mulberry(shape.seed * 29 + 11);
  const angle = rnd() * Math.PI;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const crown = model
    .map((face, on) => ({ face, on, n: unit(normal(face)) }))
    .filter(({ n }) => n[2] > 0.35);
  const inside = oreFit(model, shape.width, plain);
  const drawn = model.map((face) => ({ face, ramp: STONE }));
  const scales: number[] = [];
  const strands = [
    { offset: -0.1, from: -0.43, to: 0.34 },
    { offset: 0.17, from: -0.27, to: 0.42 },
    { offset: -0.31, from: -0.31, to: 0.07 },
  ].slice(0, cluster === "small" ? 1 : 3);
  for (const { offset, from, to } of strands) {
    const knots = [0, 0.23, 0.5, 0.77, 1].map((t, i) => ({
      along: from + (to - from) * t,
      across: offset + (rnd() - 0.5) * 0.17,
      width: i === 0 || i === 4 ? 0 : 0.037 + rnd() * 0.021,
    }));
    const pieces = (scale: number) => {
      const point = ({ along, across, width }: (typeof knots)[number], edge: number): V2 => {
        const y = across + edge * width;
        return [scale * (along * cos - y * sin), scale * (along * sin + y * cos)];
      };
      return knots.slice(1).flatMap((end, i) => {
        const start = knots[i]!;
        return [
          { lo: -0.7, hi: 0, ramp: VEIN_WALL },
          { lo: 0, hi: 0.65, ramp: VEIN_ORE },
        ].flatMap(({ lo, hi, ramp }) => {
          const plan = [point(start, lo), point(end, lo), point(end, hi), point(start, hi)];
          return crown.flatMap(({ face, on, n }) => {
            const strip = veinOnFacet(plan, face, n);
            return strip.length ? [{ face: strip, on, ramp }] : [];
          });
        });
      });
    };
    const size = VEIN_SCALES.find((scale) => inside(pieces(scale).map(({ face }) => face)));
    if (!size) throw new Error(`${shape.id} cannot fit vein ${scales.length + 1}`);
    scales.push(size);
    drawn.push(...pieces(size));
  }
  VEIN_FITS.set(shape.id, scales);
  return drawn;
}

function rock(write: FrameWriter, look: Look, shape: (typeof SHAPES)[number]) {
  const spec = CLASSES[shape.size];
  const model = rockModel(spec, shape.seed, shape.aspect);
  const frames = spec.spin?.frames ?? 1;
  // A crystal variant fits its ore inside the plain rock and must draw no cell outside it.
  const plain = look.cluster
    ? build(shape.id, model, frames, shape.width, STONE, { write: () => {} })
    : undefined;
  let drawn: Painted[] | undefined;
  if (look.cluster && plain && look.vein) {
    drawn = fittedVein(shape, model.faces, look.cluster, plain);
  } else if (look.cluster && plain) {
    drawn = fittedCrystals(shape, model.faces, CLUSTER_CRYSTALS[look.cluster][shape.size], plain);
  }
  const { built, footprintRadius, h, pivot, w } = build(
    shape.id,
    model,
    frames,
    shape.width,
    STONE,
    drawn ? { drawn, write } : { write },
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
    drift: spec.drift,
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
// frame, pivot, collision and footprints frame for frame.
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
  const crystalsOnly = args.includes("--crystal-sheets");
  if ([backdropOnly, m1Only, rotatingOnly, staticOnly, crystalsOnly].filter(Boolean).length > 1) {
    throw new Error("Choose one asteroid export mode");
  }
  if (crystalsOnly) {
    const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
    const { crystals, sheets } = crystalVariants(catalog.asteroids);
    if (!isDeepStrictEqual(JSON.parse(json(crystals)), catalog.crystals)) {
      throw new Error("Crystal sheet export requires the existing catalog contract");
    }
    for (const { file, text } of sheets) writeChanged(svgDir + file, text);
  } else if (staticOnly) {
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
        : { asteroids: [] };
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
