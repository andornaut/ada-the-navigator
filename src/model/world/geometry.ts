import type { Vec } from "../../data/types.ts";

export interface WorldImage {
  /** World-unit translation added to the original point, not a count of periods. */
  readonly offset: Vec;
  readonly point: Vec;
}

function extent(side: number): void {
  if (!Number.isSafeInteger(side) || side <= 0) {
    throw new RangeError("World side must be a positive safe integer");
  }
}
function coordinate(value: number): void {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 2) {
    throw new RangeError("World coordinate exceeds finite save bounds");
  }
}

/** Canonical world coordinates occupy [-side / 2, side / 2), with one representation of zero. */
export function wrapCoordinate(side: number, value: number): number {
  extent(side);
  coordinate(value);
  let wrapped = value % side;
  if (wrapped >= side / 2) {
    wrapped -= side;
  }
  if (wrapped < -side / 2) {
    wrapped += side;
  }
  return wrapped === 0 ? 0 : wrapped;
}

export function wrapPoint(side: number, point: Vec): Vec {
  return { x: wrapCoordinate(side, point.x), y: wrapCoordinate(side, point.y) };
}

/**
 * Whether both coordinates are canonical on a valid side, so wrapping either changes at most the
 * sign of a zero and neither validation can throw.
 */
function canonicalPair(side: number, a: number, b: number): boolean {
  const half = side / 2;
  return a >= -half && a < half && b >= -half && b < half && Number.isSafeInteger(side);
}

/** One axis of `wrappedDelta`, without allocating the wrapped points. */
function wrappedAxis(side: number, from: number, to: number): number {
  const delta = canonicalPair(side, from, to)
    ? to - from
    : wrapCoordinate(side, to) - wrapCoordinate(side, from);
  if (delta > side / 2) {
    return delta - side;
  }
  if (delta < -side / 2) {
    return delta + side;
  }
  return delta === 0 ? 0 : delta;
}

/** Exact half-period ties retain the sign of the canonical displacement, preserving reciprocity. */
export function wrappedDelta(side: number, from: Vec, to: Vec): Vec {
  return { x: wrappedAxis(side, from.x, to.x), y: wrappedAxis(side, from.y, to.y) };
}

export function wrappedDistanceSquared(side: number, from: Vec, to: Vec): number {
  const delta = wrappedDelta(side, from, to);
  return delta.x * delta.x + delta.y * delta.y;
}

export function wrappedDistance(side: number, from: Vec, to: Vec): number {
  const delta = wrappedDelta(side, from, to);
  return Math.hypot(delta.x, delta.y);
}

/** An ephemeral nearby image, never a second entity or an independently wrapped authored shape. */
export function nearestImage(side: number, reference: Vec, point: Vec): WorldImage {
  const x = imageOffset(side, reference.x, point.x);
  const y = imageOffset(side, reference.y, point.y);
  return { offset: { x, y }, point: { x: point.x + x, y: point.y + y } };
}

/** One axis of `nearestImage`'s point, without allocating the image. */
export function nearestImageCoordinate(side: number, reference: number, point: number): number {
  return point + imageOffset(side, reference, point);
}

/** One axis of a nearest image's offset: whole periods, with no negative zero. */
function imageOffset(side: number, reference: number, point: number): number {
  // A canonical pair closer than half a side is its own nearest image: the general form below
  // rounds a rounding error far below one period to zero periods.
  if (canonicalPair(side, reference, point) && Math.abs(point - reference) < side / 2) {
    return 0;
  }
  const periods = Math.round((reference + wrappedAxis(side, reference, point) - point) / side);
  return periods === 0 ? 0 : periods * side;
}

/** A sampler supplies its integer cell period explicitly; a non-dividing spatial pitch is not inferred. */
export function canonicalCell(periodCells: number, cell: Vec): Vec {
  extent(periodCells);
  const axis = (index: number): number => {
    if (!Number.isSafeInteger(index)) {
      throw new RangeError("Cell index must be a safe integer");
    }
    let wrapped = index % periodCells;
    if (wrapped < 0) {
      wrapped += periodCells;
    }
    if (wrapped >= Math.ceil(periodCells / 2)) {
      wrapped -= periodCells;
    }
    return wrapped === 0 ? 0 : wrapped;
  };
  return { x: axis(cell.x), y: axis(cell.y) };
}

export function canonicalCellKey(periodCells: number, cell: Vec): string {
  const canonical = canonicalCell(periodCells, cell);
  return `${canonical.x},${canonical.y}`;
}
