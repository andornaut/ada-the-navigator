import { clamp, clamp01, lerp } from "@andornaut/game-kit/runtime/numbers";

import type { TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import { armDirection, armPoint, type TrailLayout } from "../model/index.ts";
import type { TrailArt, TrailMarks, TrailProfile, TrailTile } from "./trailArt.ts";
import { FADE_LEVELS, rampPoint, type TrailAtlas } from "./trailAtlas.ts";

// A trail feature as triangles (art/feature-trails.md). Each part, the trail or one lookalike, is
// built once with its bands in screen px about its origin. A frame then only lists the quads of the
// bands in view and writes the drifting marks in view into buffers made with the part.

/** Quads each band is cut into along its length. */
const BAND_CUTS = 16;
/** World units between the points a lane's marks are placed from. */
const NODE_STEP = 50;
/** Numbers of a vertex (x, y, u, v) and of a quad's two triangles (a, b, c and texture page). */
const VERTEX = 4;
const QUAD = 8;
/** Quads are listed in blocks this large, filled up with empty ones, over views made once. */
const QUAD_BLOCK = 32;

/** What the camera shows, in screen px about a part's origin. */
export interface TrailView {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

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
  readonly tile: TrailTile;
  /** Whether the tile repeats along the lane. */
  readonly tiled: boolean;
}

interface LaneBand {
  readonly cut: number;
  readonly first: number;
  readonly lane: Lane;
  readonly s: number;
}

export interface TrailPart {
  readonly atlas: TrailAtlas;
  readonly bands: readonly LaneBand[];
  readonly fade: number;
  /** The quads of the last fill, as Phaser's Mesh2D reads them: a view of `views`. */
  indices: Uint16Array;
  readonly lanes: readonly Lane[];
  /** The seeds and spores of the last fill, and the most its vertices hold. */
  marks: number;
  readonly marksHeld: number;
  /** The first vertex of the seeds and spores, after every band's. */
  readonly marksStart: number;
  readonly origin: Vec;
  /** World units from the origin that hold every mark. */
  readonly reach: number;
  /** The quads of the last fill. */
  quads: number;
  /** Numbers of each vertex: x and y in screen px about the origin, then u and v. */
  readonly vertices: Float32Array;
  /** `views[n]` holds the first n blocks of one index buffer. */
  readonly views: readonly Uint16Array[];
}

/** A lane's middle line: its point and unit direction at `s`, in world units about the origin. */
interface Line {
  readonly direction: (s: number) => Vec;
  readonly point: (s: number) => Vec;
  /** 1, or -1 to mirror the lane across its middle line. */
  readonly side: 1 | -1;
}

const screenX = (point: Vec) => point.x - point.y;
const screenY = (point: Vec) => (point.x + point.y) / 2;
const normal = ({ direction, side }: Line, s: number): Vec => {
  const { x, y } = direction(s);
  return { x: -y * side, y: x * side };
};

/** The profile's half width at `u`, through its points without overshoot (monotone cubic). */
export function profileAt(profile: TrailProfile, u: number): number {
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
  readonly alpha: number;
  readonly band: TrailTile["bands"][number];
  readonly lane: Lane;
  readonly line: Line;
  readonly s: number;
}

/** A part from its lanes and the bands on them, in painting order. */
function buildPart(
  art: TrailArt,
  atlas: TrailAtlas,
  origin: Vec,
  reach: number,
  lanes: readonly Lane[],
  placed: readonly PlacedBand[],
): TrailPart {
  const perBand = 2 * (BAND_CUTS + 1);
  const marksStart = placed.length * perBand;
  // The view is far shorter than a tile, so an arm shows less than two tiles of marks.
  const marksHeld = lanes.reduce(
    (sum, { tile, tiled }) => sum + (tiled ? 2 : 1) * (tile.seeds.s.length + tile.spores.s.length),
    0,
  );
  const vertices = new Float32Array((marksStart + 4 * marksHeld) * VERTEX);
  const bands = placed.map(({ alpha, band, lane, line, s }, index): LaneBand => {
    const [u, v] = rampPoint(atlas, band.color, alpha);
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
  const blocks = Math.ceil((placed.length * BAND_CUTS + marksHeld) / QUAD_BLOCK);
  const buffer = new Uint16Array(blocks * QUAD_BLOCK * QUAD);
  const views = Array.from({ length: blocks + 1 }, (_, count) =>
    buffer.subarray(0, count * QUAD_BLOCK * QUAD),
  );
  return {
    atlas,
    bands,
    fade: art.fade,
    indices: views[0]!,
    lanes,
    marks: 0,
    marksHeld,
    marksStart,
    origin,
    quads: 0,
    reach,
    vertices,
    views,
  };
}

/** The trail itself: two arms that meet at the place. */
function trailPart(
  art: TrailArt,
  atlas: TrailAtlas,
  layout: TrailLayout,
  place: Vec,
  rules: TrailRules,
): TrailPart {
  const length = rules.armLength;
  const arms = layout.arms.map((arm) => {
    const line: Line = {
      direction: (s) => armDirection(arm, length - s),
      point: (s) => armPoint(arm, length - s),
      side: 1,
    };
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
            const density = densityAt(lane, s + band.length / 2);
            const alpha = clamp01((density - band.from) / art.fade);
            if (s >= 0 && alpha > 0) {
              found.push({ alpha, band, lane, line, s });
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
    place,
    reach,
    arms.map(({ lane }) => lane),
    placed,
  );
}

function lookalikePart(
  art: TrailArt,
  atlas: TrailAtlas,
  lookalike: TrailLayout["lookalikes"][number],
): TrailPart {
  const { length, width } = art.patch;
  const direction = { x: Math.cos(lookalike.angle), y: Math.sin(lookalike.angle) };
  const line: Line = {
    direction: () => direction,
    point: (s) => ({ x: direction.x * s, y: direction.y * s }),
    side: lookalike.mirrored ? -1 : 1,
  };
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
  const placed = art.patch.bands.map((band) => ({ alpha: 1, band, lane, line, s: band.s }));
  return buildPart(art, atlas, lookalike, Math.hypot(length, width), [lane], placed);
}

/** Every part of a trail feature, the trail first. */
export function trailParts(
  art: TrailArt,
  atlas: TrailAtlas,
  layout: TrailLayout,
  place: Vec,
  rules: TrailRules,
): TrailPart[] {
  return [
    trailPart(art, atlas, layout, place, rules),
    ...layout.lookalikes.map((lookalike) => lookalikePart(art, atlas, lookalike)),
  ];
}

/** Finds the stretch of a lane whose marks, up to half its width off its middle, may be in view. */
function cullLane(lane: Lane, view: TrailView): void {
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

/** Lists the quad whose four corners start at vertex `first`: two either side of each end. */
function listQuad(first: number, part: TrailPart): void {
  const indices = part.views.at(-1)!;
  const at = part.quads++ * QUAD;
  indices[at] = first;
  indices[at + 1] = first + 1;
  indices[at + 2] = first + 2;
  indices[at + 3] = 0;
  indices[at + 4] = first + 1;
  indices[at + 5] = first + 2;
  indices[at + 6] = first + 3;
  indices[at + 7] = 0;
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
  part: TrailPart,
  s: number,
  seeds: boolean,
  view: TrailView,
): void {
  const { atlas, vertices } = part;
  const { nodes } = lane;
  const marks: TrailMarks = seeds ? lane.tile.seeds : lane.tile.spores;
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
  part: TrailPart,
  seconds: number,
  seeds: boolean,
  view: TrailView,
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

/**
 * Fills `part.indices` and the drifting marks' vertices with what `view` shows at `seconds` on the
 * flight clock, in painting order: bands, spores, then seeds. Allocates nothing.
 */
export function fillTrailPart(part: TrailPart, seconds: number, view: TrailView): void {
  part.quads = 0;
  part.marks = 0;
  for (const lane of part.lanes) {
    cullLane(lane, view);
  }
  for (const { cut, first, lane, s } of part.bands) {
    const from = Math.max(0, Math.floor((lane.near - s) / cut));
    const to = Math.min(BAND_CUTS, Math.ceil((lane.far - s) / cut));
    for (let step = from; step < to; step++) {
      listQuad(first + 2 * step, part);
    }
  }
  for (const lane of part.lanes) {
    placeMarks(lane, part, seconds, false, view);
  }
  for (const lane of part.lanes) {
    placeMarks(lane, part, seconds, true, view);
  }
  const blocks = Math.ceil(part.quads / QUAD_BLOCK);
  part.indices = part.views[blocks]!;
  // The rest of the last block is empty quads: every corner on one vertex.
  part.indices.fill(0, part.quads * QUAD);
}
