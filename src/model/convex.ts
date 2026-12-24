import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import type { Vec } from "../data/types.ts";
import { distance, fromScreen, toScreen } from "../lib/index.ts";

/** A drawn outline as convex parts, which may overlap slightly at their seams. */
export type Parts = readonly (readonly Vec[])[];

export interface Contact {
  /** Unit vector from the obstacle surface toward the circle center. */
  readonly normal: Vec;
  /** Overlap depth along the normal. */
  readonly depth: number;
}

/** Screen px past an edge that tells a seam from the outline, where the next part continues. */
const SEAM_STEP = 1.5;
/**
 * Screen px just past an edge, below the least screen distance of a scenery push's 0.01 world
 * margin (0.01 * sqrt(0.5)): a part thinner than SEAM_STEP that abuts the edge holds this point,
 * so the edge is a seam, and a part thinner than it the push clears.
 */
const SEAM_SKIN = 0.005;
const SEAM_STEPS = [SEAM_STEP, SEAM_SKIN] as const;

const WORLD_PARTS = new WeakMap<Parts, Parts>();
/** A screen outline on the world plane: the parts whose projection is the outline. */
export function worldParts(screen: Parts): Parts {
  let parts = WORLD_PARTS.get(screen);
  if (!parts) {
    parts = screen.map((part) => part.map(fromScreen));
    WORLD_PARTS.set(screen, parts);
  }
  return parts;
}

/**
 * Where a ray from `origin` along unit `direction` first meets a circle, as a distance along
 * the ray within `range`, or null. An origin inside the circle meets it at 0.
 */
export function rayCircle(
  origin: Vec,
  direction: Vec,
  range: number,
  center: Vec,
  radius: number,
): number | null {
  const along = (center.x - origin.x) * direction.x + (center.y - origin.y) * direction.y;
  const square = (center.x - origin.x) ** 2 + (center.y - origin.y) ** 2 - along * along;
  if (square > radius * radius) {
    return null;
  }
  const half = Math.sqrt(radius * radius - square);
  if (along + half < 0) {
    return null;
  }
  const entry = Math.max(0, along - half);
  return entry <= range ? entry : null;
}

/**
 * A screen contact in world units. A screen edge with normal n is the world line with normal
 * P^T n, where P is the projection, and moving 1 world unit along that unit normal moves the
 * point |P^T n| screen px off the edge.
 */
export function worldContact(screen: Contact): Contact {
  const { x, y } = screen.normal;
  const normal = { x: x + y / 2, y: y / 2 - x };
  const scale = Math.hypot(normal.x, normal.y);
  return { depth: screen.depth / scale, normal: { x: normal.x / scale, y: normal.y / scale } };
}

export function closestOnSegment(point: Vec, a: Vec, b: Vec): Vec {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const square = dx * dx + dy * dy;
  const t = square ? clamp01(((point.x - a.x) * dx + (point.y - a.y) * dy) / square) : 0;
  return { x: a.x + dx * t, y: a.y + dy * t };
}

export function inside(part: readonly Vec[], point: Vec): boolean {
  let sign = 0;
  for (let index = 0; index < part.length; index++) {
    const a = part[index]!;
    const b = part[(index + 1) % part.length]!;
    const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    if (cross === 0) {
      continue;
    }
    if (sign && Math.sign(cross) !== sign) {
      return false;
    }
    sign = Math.sign(cross);
  }
  return true;
}

const CENTROIDS = new WeakMap<readonly Vec[], Vec>();
/** The mean of a part's vertices, computed once per immutable part. */
function centroidOf(part: readonly Vec[]): Vec {
  let centroid = CENTROIDS.get(part);
  if (!centroid) {
    centroid = {
      x: part.reduce((sum, at) => sum + at.x, 0) / part.length,
      y: part.reduce((sum, at) => sum + at.y, 0) / part.length,
    };
    CENTROIDS.set(part, centroid);
  }
  return centroid;
}

/** Circle against one convex part, in the part's local frame. */
export function partContact(part: readonly Vec[], center: Vec, radius: number): Contact | null {
  let nearest: Vec | null = null;
  let best = Infinity;
  for (let index = 0; index < part.length; index++) {
    const at = closestOnSegment(center, part[index]!, part[(index + 1) % part.length]!);
    const gap = Math.hypot(center.x - at.x, center.y - at.y);
    if (gap < best) {
      best = gap;
      nearest = at;
    }
  }
  if (!nearest) {
    return null;
  }
  if (inside(part, center)) {
    // A center inside the part leaves through the nearest edge.
    const out =
      best > 1e-9
        ? { x: nearest.x - center.x, y: nearest.y - center.y }
        : { x: center.x - centroidOf(part).x, y: center.y - centroidOf(part).y };
    const scale = Math.hypot(out.x, out.y) || 1;
    return { depth: best + radius, normal: { x: out.x / scale, y: out.y / scale } };
  }
  if (best >= radius) {
    return null;
  }
  return {
    depth: radius - best,
    normal: { x: (center.x - nearest.x) / best, y: (center.y - nearest.y) / best },
  };
}

/** An outline's edges and part bounds as flat numbers, prepared once per immutable outline. */
interface Outline {
  /** Each part's least x, greatest x, least y and greatest y. */
  readonly boxes: Float64Array;
  /** Each edge's start x and y, then its end x and y, in part order. */
  readonly edges: Float64Array;
  /** The first edge of each part, then the edge count. */
  readonly starts: Int32Array;
  /** 1 for an edge found to be a seam from every point along it. */
  readonly seams: Uint8Array;
}

const OUTLINES = new WeakMap<Parts, Outline>();

function outlineOf(parts: Parts): Outline {
  let outline = OUTLINES.get(parts);
  if (outline) {
    return outline;
  }
  const starts = new Int32Array(parts.length + 1);
  parts.forEach((part, index) => {
    starts[index + 1] = starts[index]! + part.length;
  });
  const count = starts[parts.length]!;
  const boxes = new Float64Array(parts.length * 4);
  const edges = new Float64Array(count * 4);
  let edge = 0;
  parts.forEach((part, index) => {
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (let corner = 0; corner < part.length; corner++) {
      const { x, y } = part[corner]!;
      const next = part[(corner + 1) % part.length]!;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      edges.set([x, y, next.x, next.y], edge);
      edge += 4;
    }
    boxes.set([left, right, top, bottom], index * 4);
  });
  outline = { boxes, edges, seams: new Uint8Array(count), starts };
  OUTLINES.set(parts, outline);
  return outline;
}

/**
 * Whether a point lies clearly more than `radius` from the box at `box`, so its part neither
 * holds the point nor has an edge within `radius`. The slack keeps rounding in the edge distances
 * on the side of testing the part.
 */
function beyondBox(boxes: Float64Array, box: number, x: number, y: number, radius: number) {
  const dx = Math.max(boxes[box]! - x, 0, x - boxes[box + 1]!);
  const dy = Math.max(boxes[box + 2]! - y, 0, y - boxes[box + 3]!);
  const reach = radius + 1e-6 * (1 + radius + Math.abs(x) + Math.abs(y));
  return dx * dx + dy * dy > reach * reach;
}

/** `inside` for part `index` of an outline, rejected by its box first. */
function holds(outline: Outline, parts: Parts, index: number, point: Vec): boolean {
  const part = parts[index]!;
  // Two corners hold every point on their line.
  return (
    (part.length < 3 || !beyondBox(outline.boxes, index * 4, point.x, point.y, 0)) &&
    inside(part, point)
  );
}

/** Whether a point lies inside a part and clear of its edges by more than rounding. */
function wellInside(part: readonly Vec[], x: number, y: number): boolean {
  let sign = 0;
  for (let index = 0; index < part.length; index++) {
    const a = part[index]!;
    const b = part[(index + 1) % part.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const cross = dx * (y - a.y) - dy * (x - a.x);
    if (Math.abs(cross) <= 1e-6 * (Math.abs(dx) + Math.abs(dy)) || cross * sign < 0) {
      return false;
    }
    sign = Math.sign(cross);
  }
  return sign !== 0;
}

/** Nearest edges of a union searched for one at a time before the rest are sorted. */
const EDGE_SEARCHES = 8;
/** Each edge's squared distance from the centre in one `unionContact` call, reused between calls. */
let edgeSquares = new Float64Array(0);

/** The distance from `center` to edge `edge` of an outline. */
function edgeGap(outline: Outline, edge: number, center: Vec): number {
  const { edges } = outline;
  const at = closestOnSegment(
    center,
    { x: edges[edge * 4]!, y: edges[edge * 4 + 1]! },
    { x: edges[edge * 4 + 2]!, y: edges[edge * 4 + 3]! },
  );
  return Math.hypot(at.x - center.x, at.y - center.y);
}

/**
 * A circle against the union of convex parts that overlap at their seams. Outside the union the
 * nearest part decides. Inside it, the circle leaves through the nearest outer edge: an edge
 * point whose outward step, SEAM_STEP or SEAM_SKIN, lands in another part is a seam, not the
 * outline.
 */
export function unionContact(parts: Parts, center: Vec, radius: number): Contact | null {
  const outline = outlineOf(parts);
  const container = parts.find((_, index) => holds(outline, parts, index, center));
  if (!container) {
    if (radius <= 0) {
      return null;
    }
    let deepest: Contact | null = null;
    for (let index = 0; index < parts.length; index++) {
      if (beyondBox(outline.boxes, index * 4, center.x, center.y, radius)) {
        continue;
      }
      const contact = partContact(parts[index]!, center, radius);
      if (contact && (!deepest || contact.depth > deepest.depth)) {
        deepest = contact;
      }
    }
    return deepest;
  }
  // Every edge's nearest point, nearest first and in part order among equals; the first that is
  // not a seam is the exit. Few are tried, so each next nearest is searched for instead of sorted.
  const { edges, seams, starts } = outline;
  const count = seams.length;
  if (edgeSquares.length < count) {
    edgeSquares = new Float64Array(count * 2);
  }
  const squares = edgeSquares;
  for (let edge = 0; edge < count; edge++) {
    if (seams[edge]) {
      squares[edge] = Infinity;
      continue;
    }
    // closestOnSegment, without its point.
    const ax = edges[edge * 4]!;
    const ay = edges[edge * 4 + 1]!;
    const dx = edges[edge * 4 + 2]! - ax;
    const dy = edges[edge * 4 + 3]! - ay;
    const square = dx * dx + dy * dy;
    const t = square ? clamp01(((center.x - ax) * dx + (center.y - ay) * dy) / square) : 0;
    const x = ax + dx * t - center.x;
    const y = ay + dy * t - center.y;
    squares[edge] = x * x + y * y;
  }
  // Past EDGE_SEARCHES seams, the remaining edges are sorted once instead.
  let order: { edge: number; gap: number }[] | undefined;
  for (let tried = 0; tried < count; tried++) {
    let nearest = -1;
    let gap = Infinity;
    if (tried === EDGE_SEARCHES) {
      order = [];
      for (let edge = 0; edge < count; edge++) {
        if (squares[edge]! < Infinity) {
          order.push({ edge, gap: edgeGap(outline, edge, center) });
        }
      }
      order.sort((p, q) => p.gap - q.gap || p.edge - q.edge);
    }
    if (order) {
      const next = order[tried - EDGE_SEARCHES];
      if (!next) {
        break;
      }
      ({ edge: nearest, gap } = next);
    } else {
      let least = Infinity;
      for (let edge = 0; edge < count; edge++) {
        if (squares[edge]! < least) {
          least = squares[edge]!;
        }
      }
      if (least === Infinity) {
        break;
      }
      // Squares within rounding of the least are compared by distance, the first edge among equals.
      const limit = least * (1 + 1e-12);
      for (let edge = 0; edge < count; edge++) {
        if (squares[edge]! <= limit) {
          const value = edgeGap(outline, edge, center);
          if (value < gap) {
            gap = value;
            nearest = edge;
          }
        }
      }
      squares[nearest] = Infinity;
    }
    let own = 0;
    while (starts[own + 1]! <= nearest) {
      own++;
    }
    const part = parts[own]!;
    const index = nearest - starts[own]!;
    const a = part[index]!;
    const b = part[(index + 1) % part.length]!;
    const at = closestOnSegment(center, a, b);
    // The edge's outward unit normal, away from its part's centroid.
    const centroid = centroidOf(part);
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let normal = { x: (b.y - a.y) / length, y: (a.x - b.x) / length };
    const outward = normal.x * (at.x - centroid.x) + normal.y * (at.y - centroid.y);
    if (outward < 0) {
      normal = { x: -normal.x, y: -normal.y };
    }
    let seam = false;
    const past = { x: 0, y: 0 };
    for (let other = 0; other < parts.length && !seam; other++) {
      if (parts[other] === part) {
        continue;
      }
      for (const step of SEAM_STEPS) {
        past.x = at.x + normal.x * step;
        past.y = at.y + normal.y * step;
        if (!holds(outline, parts, other, past)) {
          continue;
        }
        seam = true;
        // A convex part that holds the step past both ends holds it past every point between.
        if (
          Math.abs(outward) > 1e-6 &&
          wellInside(parts[other]!, a.x + normal.x * step, a.y + normal.y * step) &&
          wellInside(parts[other]!, b.x + normal.x * step, b.y + normal.y * step)
        ) {
          seams[nearest] = 1;
        }
        break;
      }
    }
    if (seam) {
      continue;
    }
    const exit = gap > 1e-9 ? { x: (at.x - center.x) / gap, y: (at.y - center.y) / gap } : normal;
    return { depth: gap + radius, normal: exit };
  }
  return partContact(container, center, radius);
}

/** Whether segments ab and cd cross. */
function crosses(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const side = (p: Vec, q: Vec, r: Vec) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** Whether segment ab passes within `inflate` of the union of convex parts. */
export function segmentNearParts(parts: Parts, a: Vec, b: Vec, inflate: number): boolean {
  return parts.some(
    (part) =>
      inside(part, a) ||
      part.some((corner, index) => {
        const next = part[(index + 1) % part.length]!;
        if (crosses(a, b, corner, next)) {
          return true;
        }
        return (
          Math.min(
            distance(corner, closestOnSegment(corner, a, b)),
            distance(a, closestOnSegment(a, corner, next)),
            distance(b, closestOnSegment(b, corner, next)),
          ) < inflate
        );
      }),
  );
}

const PARTS_REACH = new WeakMap<Parts, number>();
/** The farthest point of immutable parts from their origin, prepared once per outline. */
export function partsReach(parts: Parts): number {
  let reach = PARTS_REACH.get(parts);
  if (reach === undefined) {
    reach = 0;
    for (const part of parts) {
      for (const at of part) {
        reach = Math.max(reach, Math.hypot(at.x, at.y));
      }
    }
    PARTS_REACH.set(parts, reach);
  }
  return reach;
}

/**
 * The share of the way from `a` to `b` beyond which a disc of `radius` stays clear of the parts:
 * 0 when it never meets them, and 1 when it still does at `b`.
 */
export function partsExit(parts: Parts, a: Vec, b: Vec, radius: number): number {
  const at = (share: number) => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
  if (!segmentNearParts(parts, a, b, radius)) {
    return 0;
  }
  // The rest of the way meets the parts up to one share and none after it.
  let met = 0;
  let clear = 1;
  for (let step = 0; step < 12; step++) {
    const middle = (met + clear) / 2;
    if (segmentNearParts(parts, at(middle), b, radius)) {
      met = middle;
    } else {
      clear = middle;
    }
  }
  return clear;
}

/** Convex hull of points, counter-clockwise in screen axes (y down), by monotone chain. */
export function hull(points: readonly Vec[]): Vec[] {
  const sorted = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  const cross = (o: Vec, a: Vec, b: Vec) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const chain = (list: Vec[]) => {
    const out: Vec[] = [];
    for (const point of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, point) <= 1e-12) {
        out.pop();
      }
      out.push(point);
    }
    out.pop();
    return out;
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}

/**
 * The obstacle grown by the body: every Minkowski sum of an obstacle part with a body part
 * mirrored through its origin. The body's origin overlaps the obstacle exactly when it lies in
 * their union, so a polygon body meets a polygon obstacle as a point meets this union.
 */
export function grownParts(obstacle: Parts, body: Parts): Parts {
  return obstacle.flatMap((part) => body.map((piece) => grownPart(part, piece)));
}

/** One part of `grownParts`: an obstacle part grown by one body part. */
export function grownPart(part: readonly Vec[], piece: readonly Vec[]): Vec[] {
  return hull(
    part.flatMap((at) => piece.map((point) => ({ x: at.x - point.x, y: at.y - point.y }))),
  );
}

/** Pairs kept per generation of the `grown` cache. */
export const GROWN_GENERATION = 512;
/** An obstacle outline grown by a body outline, each part built when first needed. */
interface GrownPair {
  readonly parts: (readonly Vec[] | undefined)[];
  /** Every part, once one call needed them all. */
  whole?: Parts;
}
type GrownGeneration = WeakMap<Parts, WeakMap<Parts, GrownPair>>;
// Rock frames and enemy poses pair in far more ways than a flight meets at once, so the pairs
// live in two generations: a pair met again moves to the current one, and a full current
// generation retires the previous, whose pairs are then released. A retained pair keeps its
// identity, which the outline bounds cached against it key on.
const grownCache: { current: GrownGeneration; previous: GrownGeneration; size: number } = {
  current: new WeakMap(),
  previous: new WeakMap(),
  size: 0,
};

/** The pairs the current `grown` generation holds: at most GROWN_GENERATION. */
export function grownCacheSize(): number {
  return grownCache.size;
}

function grownPair(obstacle: Parts, body: Parts): GrownPair {
  const known = grownCache.current.get(obstacle)?.get(body);
  if (known) {
    return known;
  }
  const pair = grownCache.previous.get(obstacle)?.get(body) ?? { parts: [] };
  if (grownCache.size >= GROWN_GENERATION) {
    grownCache.previous = grownCache.current;
    grownCache.current = new WeakMap();
    grownCache.size = 0;
  }
  let byBody = grownCache.current.get(obstacle);
  if (!byBody) {
    byBody = new WeakMap();
    grownCache.current.set(obstacle, byBody);
  }
  byBody.set(body, pair);
  grownCache.size++;
  return pair;
}

function wholePair(obstacle: Parts, body: Parts, pair: GrownPair): Parts {
  pair.whole ??= obstacle.flatMap((part, outer) =>
    body.map((piece, inner) => pair.parts[outer * body.length + inner] ?? grownPart(part, piece)),
  );
  return pair.whole;
}

/** `grownParts` built once per obstacle and body outline while the pair stays in use. */
export function grown(obstacle: Parts, body: Parts): Parts {
  return wholePair(obstacle, body, grownPair(obstacle, body));
}

/**
 * A circle of `radius` at `center` against the obstacle grown by the body (grownParts). A grown
 * part's bounds follow from its two parts' bounds, so a circle clear of them all builds nothing,
 * and a point builds only the parts whose bounds hold it until one of them does.
 */
export function grownContact(
  obstacle: Parts,
  body: Parts,
  center: Vec,
  radius: number,
): Contact | null {
  const pair = grownPair(obstacle, body);
  if (!pair.whole && !nearGrown(obstacle, body, center, radius, pair)) {
    return null;
  }
  return unionContact(wholePair(obstacle, body, pair), center, radius);
}

/** Whether the obstacle grown by the body (grownParts) holds a point. */
export function grownHolds(obstacle: Parts, body: Parts, point: Vec): boolean {
  return nearGrown(obstacle, body, point, 0, grownPair(obstacle, body));
}

/** Whether a circle may touch the grown obstacle; for a point, whether a grown part holds it. */
function nearGrown(
  obstacle: Parts,
  body: Parts,
  center: Vec,
  radius: number,
  pair: GrownPair,
): boolean {
  const outer = outlineOf(obstacle).boxes;
  const inner = outlineOf(body).boxes;
  const { x, y } = center;
  const grow = Math.max(0, radius);
  const reach = grow + 1e-6 * (1 + grow + Math.abs(x) + Math.abs(y));
  for (let part = 0; part < obstacle.length; part++) {
    const left = outer[part * 4]! - reach;
    const right = outer[part * 4 + 1]! + reach;
    const top = outer[part * 4 + 2]! - reach;
    const bottom = outer[part * 4 + 3]! + reach;
    for (let piece = 0; piece < body.length; piece++) {
      if (
        x < left - inner[piece * 4 + 1]! ||
        x > right - inner[piece * 4]! ||
        y < top - inner[piece * 4 + 3]! ||
        y > bottom - inner[piece * 4 + 2]!
      ) {
        continue;
      }
      if (radius > 0) {
        return true;
      }
      const index = part * body.length + piece;
      const sum =
        pair.whole?.[index] ?? (pair.parts[index] ??= grownPart(obstacle[part]!, body[piece]!));
      if (inside(sum, center)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * A world circle against a drawn outline, its screen parts from `origin`, on the world plane:
 * the normal points from the outline toward the circle's centre.
 */
export function outlineContact(
  outline: Parts,
  origin: Vec,
  center: Vec,
  radius: number,
): Contact | null {
  const world = worldParts(outline);
  const offset = { x: center.x - origin.x, y: center.y - origin.y };
  if (Math.hypot(offset.x, offset.y) >= partsReach(world) + radius) {
    return null;
  }
  return unionContact(world, offset, radius);
}

/**
 * A screen circle of `radius` px at world point `center` against a drawn outline, its screen
 * parts from world point `origin`, on the screen: the normal points from the outline toward the
 * circle's centre, and the depth is in screen px.
 */
export function screenOutlineContact(
  outline: Parts,
  origin: Vec,
  center: Vec,
  radius: number,
): Contact | null {
  const offset = toScreen({ x: center.x - origin.x, y: center.y - origin.y });
  if (Math.hypot(offset.x, offset.y) >= partsReach(outline) + radius) {
    return null;
  }
  return unionContact(outline, offset, radius);
}

/**
 * A drawn body, its screen parts from `position`, against a drawn obstacle from `origin`, on the
 * world plane, within `margin` world units: the contact pushes the body.
 */
export function outlinesContact(
  obstacle: Parts,
  origin: Vec,
  body: Parts,
  position: Vec,
  margin = 0,
): Contact | null {
  const shape = worldParts(obstacle);
  const own = worldParts(body);
  const offset = { x: position.x - origin.x, y: position.y - origin.y };
  if (Math.hypot(offset.x, offset.y) >= partsReach(shape) + partsReach(own) + margin) {
    return null;
  }
  return grownContact(shape, own, offset, margin);
}
