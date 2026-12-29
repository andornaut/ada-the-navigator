import { partitionPoint } from "@andornaut/game-kit/runtime/arrays";
import { clamp01, clampFromMinimum, lerp } from "@andornaut/game-kit/runtime/numbers";

import { ECONOMY } from "../data/economy.ts";
import { CURRENTS } from "../data/galaxyFeatures.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { cellUnit } from "../lib/index.ts";
import { ACTIVE_CHUNK_RADIUS } from "./geography.ts";
import { type Current, currentIn } from "./layout/currents.ts";
import { galaxyLayout } from "./layout/index.ts";
import { worldStationsNear } from "./stations/index.ts";
import {
  nearestImage,
  periodicWorldGrid,
  worldCell,
  worldCellAt,
  worldCellCenter,
  worldCellChance,
  type WorldCellContext,
  worldCellKey,
  worldCellsNear,
  type WorldGrid,
  wrappedDistance,
} from "./world/index.ts";
const distance = (context: WorldCellContext, a: Vec, b: Vec): number =>
  context.worldSide === undefined
    ? Math.hypot(a.x - b.x, a.y - b.y)
    : wrappedDistance(context.worldSide, a, b);

export type { Current } from "./layout/currents.ts";

/** Fixed seeds, for a layout that is not whole. */
const GALAXY_SEEDS: Readonly<Partial<Record<GalaxyNumber, number>>> = {
  1: 0xc0_4401,
  2: 0xc0_4402,
  3: 0xc0_4403,
};

const cache = new Map<string, Current | null>();

/**
 * The current in one placement cell, or null. A whole layout holds the galaxy's drawn total; the
 * fixed currents leave out each that would come too near the flight start or a station.
 */
export function worldCurrentInCell(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  rawCell: Vec,
): Current | null {
  const grid = periodicWorldGrid(context, CURRENTS.cellSize);
  const cell = worldCell(grid, rawCell);
  if (context.whole) {
    return galaxyLayout(context, galaxy).currents().get(worldCellKey(grid, cell))?.() ?? null;
  }
  const key = `${context.worldSide ?? "legacy"}:${context.layoutSeed ?? "fixed"}:${galaxy}:${cell.x},${cell.y}`;
  if (cache.has(key)) {
    return cache.get(key)!;
  }
  const current = buildCurrent(context, grid, galaxy, cell);
  // Geometry cache capacity follows the existing active-region neighbourhood.
  if (cache.size >= (2 * ACTIVE_CHUNK_RADIUS + 1) ** 2) {
    cache.delete(cache.keys().next().value!);
  }
  cache.set(key, current);
  return current;
}

function buildCurrent(
  context: WorldCellContext,
  grid: WorldGrid,
  galaxy: GalaxyNumber,
  cell: Vec,
): Current | null {
  if (!CURRENTS.galaxies.includes(galaxy)) {
    return null;
  }
  const seed = GALAXY_SEEDS[galaxy]!;
  const roll = (salt: number) => cellUnit(seed ^ salt, cell.x, cell.y);
  if (roll(0) >= worldCellChance(grid, CURRENTS.chance)) {
    return null;
  }
  const current = currentIn(grid, 30, roll, cell);
  const { points, width } = current;
  const keep = CURRENTS.clearance + width / 2;
  const near = worldStationsNear(
    context,
    ECONOMY,
    galaxy,
    grid.pitch + keep,
    worldCellCenter(grid, cell),
  );
  return [{ x: 0, y: 0 }, ...near].some((place) =>
    points.some((point) => distance(context, point, place) < keep),
  )
    ? null
    : current;
}

/** The current whose cell holds a point, if any; currents never leave their own cell. */
export function worldCurrentAt(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  point: Vec,
): Current | null {
  return worldCurrentInCell(
    context,
    galaxy,
    worldCellAt(periodicWorldGrid(context, CURRENTS.cellSize), point),
  );
}

/** Currents whose cells overlap a square of half-side radius around a point. */
export function worldCurrentsNear(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): Current[] {
  const found: Current[] = [];
  for (const cell of worldCellsNear(periodicWorldGrid(context, CURRENTS.cellSize), radius, point)) {
    const current = worldCurrentInCell(context, galaxy, cell);
    if (current) {
      found.push(current);
    }
  }
  return found;
}

/** Each explored list's currents, for the layout they were read from. */
const exploredLists = new WeakMap<
  readonly Vec[],
  { readonly currents: readonly Current[]; readonly key: string }
>();

/**
 * The currents whose placement cells hold any of the explored area's sample points, for the Map.
 * The same explored list returns the same currents until the reveal changes.
 */
export function exploredCurrents(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  explored: readonly Vec[],
): readonly Current[] {
  if (!CURRENTS.galaxies.includes(galaxy)) {
    return [];
  }
  const key = `${context.worldSide}:${context.layoutSeed}:${context.whole}:${galaxy}`;
  const known = exploredLists.get(explored);
  if (known?.key === key) {
    return known.currents;
  }
  const grid = periodicWorldGrid(context, CURRENTS.cellSize);
  const cells = new Map<string, Vec>();
  for (const point of explored) {
    const cell = worldCellAt(grid, point);
    cells.set(`${cell.x},${cell.y}`, cell);
  }
  const currents = [...cells.values()].flatMap(
    (cell) => worldCurrentInCell(context, galaxy, cell) ?? [],
  );
  exploredLists.set(explored, { currents, key });
  return currents;
}

/** Selects one image of the query point relative to the whole continuous path. */
export function worldNearestOnCurrent(
  context: WorldCellContext,
  current: Current,
  point: Vec,
): ReturnType<typeof nearestOnCurrent> {
  if (context.worldSide === undefined) {
    return nearestOnCurrent(current, point);
  }
  const first = current.points[0]!;
  const last = current.points.at(-1)!;
  const centre = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
  return nearestOnCurrent(current, nearestImage(context.worldSide, centre, point).point);
}

/** The nearest point on a current's path: its distance, arc position and unit tangent. */
export function nearestOnCurrent(
  current: Current,
  point: Vec,
): { arc: number; distance: number; tangent: Vec } {
  // The best segment's numbers stay in locals so that only the result is allocated.
  let arc = 0;
  let nearest = Infinity;
  let tangentX = 1;
  let tangentY = 0;
  for (let index = 1; index < current.points.length; index++) {
    const a = current.points[index - 1]!;
    const b = current.points[index]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segment = current.stations[index]! - current.stations[index - 1]!;
    if (segment === 0) {
      continue;
    }
    const t = clamp01(((point.x - a.x) * dx + (point.y - a.y) * dy) / segment ** 2);
    const distance = Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
    if (distance < nearest) {
      arc = current.stations[index - 1]! + segment * t;
      nearest = distance;
      tangentX = dx / segment;
      tangentY = dy / segment;
    }
  }
  return { arc, distance: nearest, tangent: { x: tangentX, y: tangentY } };
}

/** A steady change in current drift settles 95% in one second. */
export function currentDriftBlend(dt: number): number {
  return -Math.expm1(-3 * dt);
}

/**
 * The flow at a point: strongest at the centre line, zero at the edges, fading over the last
 * `fade` units at each end, along the path's direction.
 */
export function worldFlowAt(context: WorldCellContext, galaxy: GalaxyNumber, point: Vec): Vec {
  const current = worldCurrentAt(context, galaxy, point);
  if (!current) {
    return { x: 0, y: 0 };
  }
  const { arc, distance, tangent } = worldNearestOnCurrent(context, current, point);
  const strength = CURRENTS.peakFlow * flowFraction(current, arc, distance);
  return { x: tangent.x * strength, y: tangent.y * strength };
}

/**
 * The flow over the peak at arc `arc` and offset `offset` across a current: 1 - (2d / w)^2
 * across, fading over `fade` at each end, zero at and beyond the edges.
 */
export function flowFraction(
  current: Pick<Current, "length" | "width">,
  arc: number,
  offset: number,
): number {
  const half = current.width / 2;
  if (Math.abs(offset) >= half) {
    return 0;
  }
  const ends = Math.min(1, arc / CURRENTS.fade, (current.length - arc) / CURRENTS.fade);
  return (1 - (offset / half) ** 2) * Math.max(0, ends);
}

/** Whether a disc of `radius` at a point touches any current's band. */
export function worldInCurrent(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): boolean {
  return worldCurrentsNear(context, galaxy, radius, point).some(
    (current) =>
      worldNearestOnCurrent(context, current, point).distance < current.width / 2 + radius,
  );
}

type CurrentPath = Pick<Current, "length" | "points" | "stations">;

/** The polyline segment holding an arc position: its end index and the arc clamped to the path. */
function segmentAt(current: CurrentPath, arc: number): { at: number; index: number } {
  const at = clampFromMinimum(0, current.length, arc);
  // Cumulative stations can repeat. A tie belongs to the first segment ending at that arc.
  const boundary = partitionPoint((station) => station < at, current.stations);
  const index = clampFromMinimum(1, current.stations.length - 1, boundary);
  return { at, index };
}

/**
 * A point on a current's path at an arc position, with its segment's unit tangent: the
 * direction the flow and the debris river follow (flowAt, placeRiverRock).
 */
export function pointOnCurrent(current: CurrentPath, arc: number): { point: Vec; tangent: Vec } {
  const { at, index } = segmentAt(current, arc);
  const a = current.points[index - 1]!;
  const b = current.points[index]!;
  const segment = current.stations[index]! - current.stations[index - 1]!;
  const t = segment > 0 ? (at - current.stations[index - 1]!) / segment : 0;
  const tangent =
    segment > 0 ? { x: (b.x - a.x) / segment, y: (b.y - a.y) / segment } : { x: 1, y: 0 };
  return { point: { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }, tangent };
}

/**
 * The drawn streaks' frame at an arc position: pointOnCurrent's point, with a tangent that turns
 * smoothly from one segment's direction to the next between their midpoints, so streak lanes
 * offset along its normal follow a bend instead of jumping at its vertex. Drawing only; the
 * flow keeps each segment's direction.
 */
export function streakFrame(current: CurrentPath, arc: number): { point: Vec; tangent: Vec } {
  const { points, stations } = current;
  const { at, index } = segmentAt(current, arc);
  const { point } = pointOnCurrent(current, arc);
  const direction = (i: number): Vec | null => {
    const length = stations[i]! - stations[i - 1]!;
    const from = points[i - 1]!;
    const to = points[i]!;
    return length > 0 ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : null;
  };
  const middle = (i: number) => (stations[i - 1]! + stations[i]!) / 2;
  const own = direction(index);
  if (!own) {
    return { point, tangent: { x: 1, y: 0 } };
  }
  // The neighbouring segment on this side of the segment's midpoint, and how far across.
  const before = at < middle(index);
  const other = before ? index - 1 : index + 1;
  const neighbour = other >= 1 && other < stations.length ? direction(other) : null;
  if (!neighbour) {
    return { point, tangent: own };
  }
  // Linear from this segment's direction at its midpoint to the neighbour's at its midpoint.
  const span = Math.abs(middle(index) - middle(other));
  const weight = span > 0 ? Math.abs(middle(index) - at) / span : 0;
  const blend = {
    x: own.x * (1 - weight) + neighbour.x * weight,
    y: own.y * (1 - weight) + neighbour.y * weight,
  };
  const size = Math.hypot(blend.x, blend.y);
  return { point, tangent: size > 1e-9 ? { x: blend.x / size, y: blend.y / size } : own };
}

export function currentInCell(galaxy: GalaxyNumber, cell: Vec): Current | null {
  return worldCurrentInCell({}, galaxy, cell);
}
export function currentsNear(galaxy: GalaxyNumber, radius: number, point: Vec): Current[] {
  return worldCurrentsNear({}, galaxy, radius, point);
}
export function flowAt(galaxy: GalaxyNumber, point: Vec): Vec {
  return worldFlowAt({}, galaxy, point);
}
export function inCurrent(galaxy: GalaxyNumber, radius: number, point: Vec): boolean {
  return worldInCurrent({}, galaxy, radius, point);
}
