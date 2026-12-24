import { clamp, clamp01, lerp } from "@andornaut/game-kit/runtime/numbers";

import type { TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import type { TrailLayout } from "../model/index.ts";
import { rampU, rampV } from "./colourRamps.ts";
import {
  armLine,
  endQuads,
  type FeatureArt,
  type FeatureFrame,
  type FeaturePart,
  type FeatureView,
  type Line,
  listQuad,
  lookalikeLine,
  normal,
  type PartPlan,
  quadList,
  screenX,
  screenY,
  VERTEX,
} from "./featureMesh.ts";
import {
  type DriftMarks,
  type DriftProfile,
  type DriftTile,
  readSeedDriftArt,
  type SeedDriftArt,
} from "./seedDriftArt.ts";
import {
  FADE_LEVELS,
  paintSeedDrift,
  type SeedDriftAtlas,
  seedDriftAtlas,
} from "./seedDriftAtlas.ts";

// The seed drift as triangles (art/feature-trails.md, Seed drift). A part's bands are built with it.
// A frame lists those in view and writes the seeds and spores in view into the part's vertices.

/** Quads each band is cut into along its length. */
const BAND_CUTS = 16;
/** World units between the points a lane's marks are placed from. */
const NODE_STEP = 50;
/** A line that marks lie along: an arm from its tip, 0, or a patch through its centre. */
interface Lane {
  /** The part of the lane in view this frame; empty while `near` exceeds `far`. */
  far: number;
  near: number;
  /** Where marks may lie. */
  readonly from: number;
  readonly to: number;
  /** Density at `s` 0, its rise a world unit, and its greatest. */
  readonly density: { readonly most: number; readonly rise: number; readonly tip: number };
  /** The middle line every NODE_STEP from `start`, its normal and direction, in screen px. */
  readonly nodes: {
    readonly cos: Float32Array;
    readonly nx: Float32Array;
    readonly ny: Float32Array;
    readonly sin: Float32Array;
    readonly start: number;
    readonly x: Float32Array;
    readonly y: Float32Array;
  };
  readonly speed: number;
  readonly tile: DriftTile;
  /** Whether the tile repeats along the lane. */
  readonly tiled: boolean;
}

interface LaneBand {
  readonly cut: number;
  readonly first: number;
  readonly lane: Lane;
  readonly s: number;
}

export interface SeedDriftPart extends FeaturePart {
  readonly atlas: SeedDriftAtlas;
  readonly bands: readonly LaneBand[];
  readonly fade: number;
  readonly lanes: readonly Lane[];
  /** The seeds and spores of the last fill, and the most its vertices hold. */
  marks: number;
  readonly marksHeld: number;
  /** The first vertex of the seeds and spores, after every band's. */
  readonly marksStart: number;
}

/** The profile's half width at `u`, through its points without overshoot (monotone cubic). */
export function profileAt(profile: DriftProfile, u: number): number {
  const last = profile.length - 1;
  let index = 0;
  while (index < last - 1 && u > profile[index + 1]![0]) {
    index++;
  }
  const slope = (at: number) =>
    at < 0 || at >= last
      ? undefined
      : (profile[at + 1]![1] - profile[at]![1]) / (profile[at + 1]![0] - profile[at]![0]);
  const tangent = (at: number) => {
    const before = slope(at - 1);
    const after = slope(at);
    if (before === undefined || after === undefined) {
      return before ?? after ?? 0;
    }
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  const [u0, h0] = profile[index]!;
  const [u1, h1] = profile[index + 1]!;
  const width = u1 - u0;
  const t = clamp01((u - u0) / width);
  const rest = 1 - t;
  return (
    h0 * (1 + 2 * t) * rest * rest +
    tangent(index) * width * t * rest * rest +
    h1 * t * t * (3 - 2 * t) -
    tangent(index + 1) * width * t * t * rest
  );
}

function densityAt({ density }: Pick<Lane, "density">, s: number): number {
  return Math.min(density.most, density.tip + density.rise * s);
}

function laneNodes(end: number, line: Line, start: number): Lane["nodes"] {
  const count = Math.ceil((end - start) / NODE_STEP) + 1;
  const at = Array.from({ length: count }, (_, index) => {
    const s = start + index * NODE_STEP;
    const direction = line.direction(s);
    const along = { x: screenX(direction), y: screenY(direction) };
    const length = Math.hypot(along.x, along.y);
    return {
      cos: along.x / length,
      normal: normal(line, s),
      point: line.point(s),
      sin: along.y / length,
    };
  });
  return {
    cos: Float32Array.from(at, ({ cos }) => cos),
    nx: Float32Array.from(at, (node) => screenX(node.normal)),
    ny: Float32Array.from(at, (node) => screenY(node.normal)),
    sin: Float32Array.from(at, ({ sin }) => sin),
    start,
    x: Float32Array.from(at, ({ point }) => screenX(point)),
    y: Float32Array.from(at, ({ point }) => screenY(point)),
  };
}

interface PlacedBand {
  readonly band: DriftTile["bands"][number];
  readonly lane: Lane;
  readonly line: Line;
  readonly s: number;
}

/** A part from its lanes and the bands on them, in painting order. */
function buildPart(
  art: SeedDriftArt,
  atlas: SeedDriftAtlas,
  origin: Vec,
  reach: number,
  lanes: readonly Lane[],
  placed: readonly PlacedBand[],
  id?: string,
): SeedDriftPart {
  const perBand = 2 * (BAND_CUTS + 1);
  const marksStart = placed.length * perBand;
  // The view is far shorter than a tile, so an arm shows less than two tiles of marks.
  const marksHeld = lanes.reduce(
    (sum, { tile, tiled }) => sum + (tiled ? 2 : 1) * (tile.seeds.s.length + tile.spores.s.length),
    0,
  );
  const vertices = new Float32Array((marksStart + 4 * marksHeld) * VERTEX);
  const bands = placed.map(({ band, lane, line, s }, index): LaneBand => {
    const u = rampU(1, atlas.width);
    const v = rampV(atlas.height, atlas.colors.indexOf(band.color));
    const cut = band.length / BAND_CUTS;
    for (let step = 0; step <= BAND_CUTS; step++) {
      const middle = line.point(s + step * cut);
      const across = normal(line, s + step * cut);
      const half = band.half * profileAt(lane.tile.profile, step / BAND_CUTS);
      for (const side of [0, 1]) {
        const d = band.d + (side ? -half : half);
        const point = { x: middle.x + across.x * d, y: middle.y + across.y * d };
        const at = (index * perBand + 2 * step + side) * VERTEX;
        vertices.set([screenX(point), screenY(point), u, v], at);
      }
    }
    return { cut, first: index * perBand, lane, s };
  });
  const held = placed.length * BAND_CUTS + marksHeld;
  const part: SeedDriftPart = {
    ...quadList(held, vertices.length / VERTEX),
    atlas,
    bands,
    fade: art.fade,
    fill: (frame) => fillPart(frame, part),
    ...(id === undefined ? {} : { id }),
    lanes,
    marks: 0,
    marksHeld,
    marksStart,
    origin,
    reach,
    vertices,
  };
  return part;
}

/** The trail itself: two arms that meet at the place. */
function trailPart(
  art: SeedDriftArt,
  atlas: SeedDriftAtlas,
  rules: TrailRules,
  trail: TrailLayout["trails"][number],
): SeedDriftPart {
  const length = rules.armLength;
  const arms = trail.arms.map((arm) => {
    const line = armLine(arm, length);
    const lane: Lane = {
      density: {
        most: art.density.place,
        rise: (art.density.place - art.density.tip) / length,
        tip: art.density.tip,
      },
      far: 0,
      from: 0,
      near: 1,
      nodes: laneNodes(length + art.overrun, line, 0),
      speed: art.speed,
      tile: art.tile,
      tiled: true,
      to: length,
    };
    return { lane, line };
  });
  const colors = [...new Set(art.tile.bands.map(({ color }) => color))];
  const placed = colors.flatMap((color) =>
    arms.flatMap(({ lane, line }) =>
      art.tile.bands
        .filter((band) => band.color === color)
        .flatMap((band) => {
          const found: PlacedBand[] = [];
          for (let s = band.s; s + band.length <= length + art.overrun; s += art.tile.length) {
            // Whole or not at all, so every edge is opaque.
            if (s >= 0 && densityAt(lane, s + band.length / 2) > band.from) {
              found.push({ band, lane, line, s });
            }
          }
          return found;
        }),
    ),
  );
  const reach = length + art.overrun + art.tile.width;
  return buildPart(
    art,
    atlas,
    trail.place,
    reach,
    arms.map(({ lane }) => lane),
    placed,
    trail.id,
  );
}

function lookalikePart(
  art: SeedDriftArt,
  atlas: SeedDriftAtlas,
  lookalike: TrailLayout["lookalikes"][number],
): SeedDriftPart {
  const { length, width } = art.patch;
  const line = lookalikeLine(lookalike);
  const lane: Lane = {
    density: { most: 1, rise: 0, tip: 1 },
    far: 0,
    from: -length / 2,
    near: 1,
    nodes: laneNodes(length / 2, line, -length / 2),
    speed: 0,
    tile: art.patch,
    tiled: false,
    to: length / 2,
  };
  const placed = art.patch.bands.map((band) => ({ band, lane, line, s: band.s }));
  return buildPart(art, atlas, lookalike, Math.hypot(length, width), [lane], placed);
}

/** Every part of the drift, the trails first. */
export function seedDriftParts(
  art: SeedDriftArt,
  atlas: SeedDriftAtlas,
  layout: TrailLayout,
  rules: TrailRules,
): PartPlan<SeedDriftPart>[] {
  return [
    ...layout.trails.map((trail) => ({
      build: () => trailPart(art, atlas, rules, trail),
      origin: trail.place,
    })),
    ...layout.lookalikes.map((lookalike) => ({
      build: () => lookalikePart(art, atlas, lookalike),
      origin: lookalike,
    })),
  ];
}

/** The drift from its data file, or undefined to draw none. `scale` is texels a logical px. */
export function readSeedDrift(scale: number, value: unknown): FeatureArt | undefined {
  const art = readSeedDriftArt(value);
  if (!art) {
    return undefined;
  }
  const atlas = seedDriftAtlas(art, scale);
  return {
    parts: (layout, rules) => seedDriftParts(art, atlas, layout, rules),
    texture: {
      height: atlas.height,
      paint: (context) => paintSeedDrift(art, atlas, context),
      width: atlas.width,
    },
  };
}

/** Finds the stretch of a lane whose marks, up to half its width off its middle, may be in view. */
function cullLane(lane: Lane, view: FeatureView): void {
  const { start, x, y } = lane.nodes;
  const half = lane.tile.width / 2 + NODE_STEP;
  const reachX = half * Math.SQRT2;
  const reachY = half / Math.SQRT2;
  lane.near = Infinity;
  lane.far = -Infinity;
  for (let index = 0; index < x.length; index++) {
    if (
      x[index]! > view.left - reachX &&
      x[index]! < view.right + reachX &&
      y[index]! > view.top - reachY &&
      y[index]! < view.bottom + reachY
    ) {
      const s = start + index * NODE_STEP;
      lane.near = Math.min(lane.near, s - NODE_STEP);
      lane.far = s + NODE_STEP;
    }
  }
}

/** The first of `values`, in rising order, at or above `least`. */
function firstFrom(least: number, values: Float32Array): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (values[middle]! < least) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/** Places mark `index` at `s` along its lane when it shows and is in view. */
function placeMark(
  index: number,
  lane: Lane,
  part: SeedDriftPart,
  s: number,
  seeds: boolean,
  view: FeatureView,
): void {
  const { atlas, vertices } = part;
  const { nodes } = lane;
  const marks: DriftMarks = seeds ? lane.tile.seeds : lane.tile.spores;
  const cells = seeds ? atlas.seeds : atlas.spores;
  const shown = (densityAt(lane, s) - marks.from[index]!) / part.fade;
  const level = Math.ceil(clamp01(shown) * FADE_LEVELS);
  if (level === 0 || part.marks === part.marksHeld) {
    return;
  }
  const along = (s - nodes.start) / NODE_STEP;
  const node = clamp(0, nodes.x.length - 2, Math.floor(along));
  const within = along - node;
  const d = marks.d[index]!;
  const x =
    lerp(nodes.x[node]!, nodes.x[node + 1]!, within) +
    d * lerp(nodes.nx[node]!, nodes.nx[node + 1]!, within);
  const y =
    lerp(nodes.y[node]!, nodes.y[node + 1]!, within) +
    d * lerp(nodes.ny[node]!, nodes.ny[node + 1]!, within);
  const scale = marks.size[index]! / (2 * cells.size * atlas.scale);
  const halfWidth = cells.width * scale;
  const halfHeight = cells.height * scale;
  const reach = halfWidth + halfHeight;
  if (
    x < view.left - reach ||
    x > view.right + reach ||
    y < view.top - reach ||
    y > view.bottom + reach
  ) {
    return;
  }
  let cos = 1;
  let sin = 0;
  if (seeds) {
    cos = nodes.cos[node]! * marks.cos[index]! - nodes.sin[node]! * marks.sin[index]!;
    sin = nodes.sin[node]! * marks.cos[index]! + nodes.cos[node]! * marks.sin[index]!;
  }
  const u0 = ((level - 1) * cells.width) / atlas.width;
  const u1 = (level * cells.width) / atlas.width;
  const v0 = 1 - (cells.top + marks.tone[index]! * cells.height) / atlas.height;
  const v1 = v0 - cells.height / atlas.height;
  const first = part.marksStart + 4 * part.marks++;
  for (let corner = 0; corner < 4; corner++) {
    const right = corner >= 2;
    const low = corner % 2 === 1;
    const ox = right ? halfWidth : -halfWidth;
    const oy = low ? halfHeight : -halfHeight;
    const at = (first + corner) * VERTEX;
    vertices[at] = x + ox * cos - oy * sin;
    vertices[at + 1] = y + ox * sin + oy * cos;
    vertices[at + 2] = right ? u1 : u0;
    vertices[at + 3] = low ? v1 : v0;
  }
  listQuad(first, part);
}

/** Places the seeds or spores of a lane that are in view. */
function placeMarks(
  lane: Lane,
  part: SeedDriftPart,
  seconds: number,
  seeds: boolean,
  view: FeatureView,
): void {
  const near = Math.max(lane.from, lane.near);
  const far = Math.min(lane.to, lane.far);
  const along = (seeds ? lane.tile.seeds : lane.tile.spores).s;
  const period = lane.tile.length;
  const drift = lane.tiled ? (lane.speed * seconds) % period : 0;
  if (near > far) {
    return;
  }
  let base = lane.tiled ? Math.floor((near - drift) / period) * period + drift : 0;
  while (base <= far) {
    for (let index = firstFrom(near - base, along); index < along.length; index++) {
      const s = base + along[index]!;
      if (s > far) {
        break;
      }
      placeMark(index, lane, part, s, seeds, view);
    }
    if (!lane.tiled) {
      return;
    }
    base += period;
  }
}

/** Lists what a frame shows, in painting order: bands, spores, then seeds. */
function fillPart(frame: FeatureFrame, part: SeedDriftPart): void {
  const { seconds } = frame;
  part.quads = 0;
  part.marks = 0;
  for (const lane of part.lanes) {
    cullLane(lane, frame);
  }
  for (const { cut, first, lane, s } of part.bands) {
    const from = Math.max(0, Math.floor((lane.near - s) / cut));
    const to = Math.min(BAND_CUTS, Math.ceil((lane.far - s) / cut));
    for (let step = from; step < to; step++) {
      listQuad(first + 2 * step, part);
    }
  }
  for (const lane of part.lanes) {
    placeMarks(lane, part, seconds, false, frame);
  }
  for (const lane of part.lanes) {
    placeMarks(lane, part, seconds, true, frame);
  }
  endQuads(part);
}
