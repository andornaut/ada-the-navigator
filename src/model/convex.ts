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

const BOXES = new WeakMap<readonly Vec[], readonly [number, number, number, number]>();
/**
 * Whether a point outside a part lies clearly more than `radius` from its bounding box, so
 * partContact finds no edge within `radius`. The slack keeps rounding in the edge distances on
 * the side of testing the part.
 */
function beyondBox(part: readonly Vec[], center: Vec, radius: number): boolean {
  let box = BOXES.get(part);
  if (!box) {
    const xs = part.map(({ x }) => x);
    const ys = part.map(({ y }) => y);
    box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    BOXES.set(part, box);
  }
  const dx = Math.max(box[0] - center.x, 0, center.x - box[1]);
  const dy = Math.max(box[2] - center.y, 0, center.y - box[3]);
  const slack = 1e-6 * (1 + radius + Math.abs(center.x) + Math.abs(center.y));
  return Math.hypot(dx, dy) > radius + slack;
}

/** Nearest edges of a union searched for one at a time before the rest are sorted. */
const EDGE_SEARCHES = 8;
/** Each edge's distance from the centre in one `unionContact` call, reused between calls. */
let edgeGaps = new Float64Array(0);

/**
 * A circle against the union of convex parts that overlap at their seams. Outside the union the
 * nearest part decides. Inside it, the circle leaves through the nearest outer edge: an edge
 * point whose outward step, SEAM_STEP or SEAM_SKIN, lands in another part is a seam, not the
 * outline.
 */
export function unionContact(parts: Parts, center: Vec, radius: number): Contact | null {
  const container = parts.find((part) => inside(part, center));
  if (!container) {
    if (radius <= 0) {
      return null;
    }
    let deepest: Contact | null = null;
    for (const part of parts) {
      if (beyondBox(part, center, radius)) {
        continue;
      }
      const contact = partContact(part, center, radius);
      if (contact && (!deepest || contact.depth > deepest.depth)) {
        deepest = contact;
      }
    }
    return deepest;
  }
  // Every edge's nearest point, nearest first and in part order among equals; the first that is
  // not a seam is the exit. Few are tried, so each next nearest is searched for instead of sorted.
  let edges = 0;
  for (const part of parts) {
    edges += part.length;
  }
  if (edgeGaps.length < edges) {
    edgeGaps = new Float64Array(edges * 2);
  }
  let edge = 0;
  for (const part of parts) {
    for (let index = 0; index < part.length; index++) {
      const at = closestOnSegment(center, part[index]!, part[(index + 1) % part.length]!);
      edgeGaps[edge++] = Math.hypot(at.x - center.x, at.y - center.y);
    }
  }
  let lastGap = -Infinity;
  let lastEdge = -1;
  // Past EDGE_SEARCHES seams, the remaining edges are sorted once instead.
  let order: number[] | undefined;
  for (let tried = 0; tried < edges; tried++) {
    let nearest = -1;
    let gap = Infinity;
    if (tried === EDGE_SEARCHES) {
      const gaps = edgeGaps;
      order = Array.from({ length: edges }, (_, index) => index).sort(
        (p, q) => gaps[p]! - gaps[q]! || p - q,
      );
    }
    if (order) {
      nearest = order[tried]!;
      gap = edgeGaps[nearest]!;
    } else {
      for (let index = 0; index < edges; index++) {
        const value = edgeGaps[index]!;
        if (value < gap && (value > lastGap || (value === lastGap && index > lastEdge))) {
          gap = value;
          nearest = index;
        }
      }
      if (nearest < 0) {
        break;
      }
      lastGap = gap;
      lastEdge = nearest;
    }
    let index = nearest;
    let part = parts[0]!;
    for (const each of parts) {
      if (index < each.length) {
        part = each;
        break;
      }
      index -= each.length;
    }
    const a = part[index]!;
    const b = part[(index + 1) % part.length]!;
    const at = closestOnSegment(center, a, b);
    // The edge's outward unit normal, away from its part's centroid.
    const centroid = centroidOf(part);
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let normal = { x: (b.y - a.y) / length, y: (a.x - b.x) / length };
    if (normal.x * (at.x - centroid.x) + normal.y * (at.y - centroid.y) < 0) {
      normal = { x: -normal.x, y: -normal.y };
    }
    const steps = [SEAM_STEP, SEAM_SKIN].map((step) => ({
      x: at.x + normal.x * step,
      y: at.y + normal.y * step,
    }));
    if (parts.some((other) => other !== part && steps.some((step) => inside(other, step)))) {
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
type GrownGeneration = WeakMap<Parts, WeakMap<Parts, Parts>>;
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

/** `grownParts` built once per obstacle and body outline while the pair stays in use. */
export function grown(obstacle: Parts, body: Parts): Parts {
  const known = grownCache.current.get(obstacle)?.get(body);
  if (known) {
    return known;
  }
  const parts = grownCache.previous.get(obstacle)?.get(body) ?? grownParts(obstacle, body);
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
  byBody.set(body, parts);
  grownCache.size++;
  return parts;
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
  return unionContact(grown(shape, own), offset, margin);
}
