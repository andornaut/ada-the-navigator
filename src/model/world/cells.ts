import { isNonnegative, isPositive } from "@andornaut/game-kit/runtime/json";

import type { Vec } from "../../data/types.ts";
import { canonicalCell, wrapCoordinate, wrapPoint } from "./geometry.ts";

/** Absence explicitly preserves a legacy flight's unbounded placement grids. */
export interface WorldCellContext {
  readonly worldSide?: number;
}

export interface WorldGrid extends WorldCellContext {
  readonly nominalPitch: number;
  readonly periodCells?: number;
  readonly phase: number;
  readonly pitch: number;
}

function pitchSize(pitch: number): void {
  if (!isPositive(pitch)) {
    throw new RangeError("Invalid placement cell pitch");
  }
}

function grid(context: WorldCellContext, nominalPitch: number, periodic: boolean): WorldGrid {
  pitchSize(nominalPitch);
  const side = context.worldSide;
  if (side === undefined) {
    return { nominalPitch, phase: 0, pitch: nominalPitch };
  }
  wrapCoordinate(side, 0);
  const count = periodic ? Math.floor(side / nominalPitch) : side / nominalPitch;
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("World side must contain a whole placement grid");
  }
  const pitch = side / count;
  return {
    nominalPitch,
    periodCells: count,
    phase: count % 2 ? -pitch / 2 : 0,
    pitch,
    worldSide: side,
  };
}

/** Exact grids preserve their configured pitch and signed near-origin identities. */
export function worldGrid(context: WorldCellContext, nominalPitch: number): WorldGrid {
  return grid(context, nominalPitch, false);
}

/** Uniform periodic cells fill the world without a shortened final cell or a seam gap. */
export function periodicWorldGrid(context: WorldCellContext, nominalPitch: number): WorldGrid {
  return grid(context, nominalPitch, true);
}

/** Occupancy is derived from the configured area density, not the galaxy's total population. */
export function worldCellChance(grid: WorldGrid, nominalChance: number): number {
  if (!isNonnegative(nominalChance) || nominalChance > 1) {
    throw new RangeError("Invalid placement density");
  }
  const chance = nominalChance * (grid.pitch / grid.nominalPitch) ** 2;
  if (chance > 1) {
    throw new RangeError("Placement density exceeds periodic cell capacity");
  }
  return chance;
}

export function worldCell(grid: WorldGrid, cell: Vec): Vec {
  if (!Number.isSafeInteger(cell.x) || !Number.isSafeInteger(cell.y)) {
    throw new RangeError("Invalid placement cell identity");
  }
  return grid.periodCells === undefined ? { ...cell } : canonicalCell(grid.periodCells, cell);
}

export function worldCellKey(grid: WorldGrid, cell: Vec): string {
  const at = worldCell(grid, cell);
  return `${at.x},${at.y}`;
}

function cellIndex(grid: WorldGrid, coordinate: number): number {
  if (grid.worldSide === undefined || grid.periodCells === undefined) {
    return Math.floor(coordinate / grid.pitch);
  }
  // Scale by the integer period so the seam stays exact even with a repeating pitch.
  return Math.floor((coordinate * grid.periodCells) / grid.worldSide + (grid.periodCells % 2) / 2);
}

export function worldCellAt(grid: WorldGrid, point: Vec): Vec {
  const at = grid.worldSide === undefined ? point : wrapPoint(grid.worldSide, point);
  return worldCell(grid, {
    x: cellIndex(grid, at.x),
    y: cellIndex(grid, at.y),
  });
}

export function worldCellOrigin(grid: WorldGrid, cell: Vec): Vec {
  const at = worldCell(grid, cell);
  return {
    x: at.x * grid.pitch + grid.phase,
    y: at.y * grid.pitch + grid.phase,
  };
}

/** The center of an ownership cell in the canonical chart. */
export function worldCellCenter(grid: WorldGrid, cell: Vec): Vec {
  const origin = worldCellOrigin(grid, cell);
  return { x: origin.x + grid.pitch / 2, y: origin.y + grid.pitch / 2 };
}

/** Visits the cells `worldCellsNear` yields, in its order, without allocating a cell for each. */
export function eachWorldCellNear(
  grid: WorldGrid,
  radius: number,
  point: Vec,
  visit: (x: number, y: number) => void,
): void {
  if (!isNonnegative(radius)) {
    throw new RangeError("Invalid placement query radius");
  }
  const at = grid.worldSide === undefined ? point : wrapPoint(grid.worldSide, point);
  const firstX = cellIndex(grid, at.x - radius);
  const firstY = cellIndex(grid, at.y - radius);
  const lastX = cellIndex(grid, at.x + radius);
  const lastY = cellIndex(grid, at.y + radius);
  if (![firstX, firstY, lastX, lastY].every(Number.isSafeInteger)) {
    throw new RangeError("Placement query exceeds safe cell bounds");
  }
  const period = grid.periodCells;
  // canonicalCell's own axis rule.
  const wrapped = (index: number): number => {
    if (period === undefined) {
      return index;
    }
    let cell = index % period;
    if (cell < 0) {
      cell += period;
    }
    if (cell >= Math.ceil(period / 2)) {
      cell -= period;
    }
    return cell === 0 ? 0 : cell;
  };
  const width = Math.min(lastX - firstX + 1, period ?? Infinity);
  const height = Math.min(lastY - firstY + 1, period ?? Infinity);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      visit(wrapped(firstX + x), wrapped(firstY + y));
    }
  }
}

/** Lazy local candidates, with each canonical cell yielded once even across both seams. */
export function* worldCellsNear(grid: WorldGrid, radius: number, point: Vec): Iterable<Vec> {
  if (!isNonnegative(radius)) {
    throw new RangeError("Invalid placement query radius");
  }
  const at = grid.worldSide === undefined ? point : wrapPoint(grid.worldSide, point);
  const first = {
    x: cellIndex(grid, at.x - radius),
    y: cellIndex(grid, at.y - radius),
  };
  const last = {
    x: cellIndex(grid, at.x + radius),
    y: cellIndex(grid, at.y + radius),
  };
  if (![first.x, first.y, last.x, last.y].every(Number.isSafeInteger)) {
    throw new RangeError("Placement query exceeds safe cell bounds");
  }
  const width = Math.min(last.x - first.x + 1, grid.periodCells ?? Infinity);
  const height = Math.min(last.y - first.y + 1, grid.periodCells ?? Infinity);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      yield worldCell(grid, { x: first.x + x, y: first.y + y });
    }
  }
}
