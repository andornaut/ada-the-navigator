import type { Vec } from "../../data/types.ts";
import { cellUnit } from "../../lib/index.ts";
import { worldCellKey, worldCellsNear, type WorldGrid } from "../world/index.ts";

/** Past every cell of the chart, so that no two of its cells lie opposite each other. */
const OWN_CELLS = 1000;

/**
 * A cell's roll in [0, 1) in a game's own layout. `cellUnit` gives two cells opposite the origin the
 * same roll when their coordinates are odd, so this reads the cells away from the origin.
 */
export const ownCellUnit = (seed: number, cell: Vec): number =>
  cellUnit(seed, cell.x + OWN_CELLS, cell.y + OWN_CELLS);

/** A total drawn from an inclusive range by a seed salted apart from the layout's other draws. */
export const drawTotal = (
  range: { readonly max: number; readonly min: number },
  seed: number,
): number => range.min + Math.floor(cellUnit(seed, 0, 0) * (range.max - range.min + 1));

/**
 * Fills cells of a wrapped chart in the order of their rolls until `total` hold a place. A cell for
 * which `place` finds no room is passed over, so the next one makes up for it.
 */
export function fillCells<T>(
  grid: WorldGrid & { readonly worldSide: number },
  total: number,
  roll: (cell: Vec) => number,
  place: (cell: Vec) => T | undefined,
): Map<string, T> {
  const cells = Array.from(worldCellsNear(grid, grid.worldSide / 2, { x: 0, y: 0 }), (cell) => ({
    cell,
    key: worldCellKey(grid, cell),
    roll: roll(cell),
  })).sort((a, b) => a.roll - b.roll || a.key.localeCompare(b.key));
  const filled = new Map<string, T>();
  for (const { cell, key } of cells) {
    if (filled.size === total) {
      break;
    }
    const placed = place(cell);
    if (placed !== undefined) {
      filled.set(key, placed);
    }
  }
  return filled;
}
