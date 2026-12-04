import type { Vec } from "../data/types.ts";
import {
  periodicWorldGrid,
  worldCellAt,
  type WorldCellContext,
  worldCellKey,
  worldCellsNear,
  type WorldGrid,
} from "./world/index.ts";

/**
 * Target ids filed by position in wrap-aware cells, so a range query reads only the cells around
 * a point however many targets are filed. Each id has one position, its last filed; an id keeps
 * the order it was first filed with until it is unfiled.
 */
export class TargetGrid {
  private readonly cells = new Map<string, Map<string, number>>();
  private readonly filed = new Map<string, string>();
  private readonly grid: WorldGrid;

  /** `pitch` is the nominal cell side, at least the usual query radius to keep queries small. */
  constructor(context: WorldCellContext, pitch: number) {
    this.grid = periodicWorldGrid(context, pitch);
  }

  get size(): number {
    return this.filed.size;
  }

  has(id: string): boolean {
    return this.filed.has(id);
  }

  /** Files `id` at `point` with `order`; a non-finite point unfiles it. */
  file(order: number, point: Vec, id: string): void {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      this.unfile(id);
      return;
    }
    const key = worldCellKey(this.grid, worldCellAt(this.grid, point));
    const previous = this.filed.get(id);
    if (previous === key) {
      return;
    }
    const kept = previous === undefined ? order : this.cells.get(previous)!.get(id)!;
    if (previous !== undefined) {
      this.remove(previous, id);
    }
    let cell = this.cells.get(key);
    if (!cell) {
      cell = new Map();
      this.cells.set(key, cell);
    }
    cell.set(id, kept);
    this.filed.set(id, key);
  }

  unfile(id: string): void {
    const key = this.filed.get(id);
    if (key !== undefined) {
      this.remove(key, id);
      this.filed.delete(id);
    }
  }

  /**
   * The ids filed in the cells that reach within `radius` of `point`, a superset of those within
   * it, in the order they were first filed.
   */
  near(radius: number, point: Vec): string[] {
    const found: [string, number][] = [];
    for (const cell of worldCellsNear(this.grid, radius, point)) {
      const ids = this.cells.get(worldCellKey(this.grid, cell));
      if (ids) {
        found.push(...ids);
      }
    }
    return found.sort((a, b) => a[1] - b[1]).map(([id]) => id);
  }

  private remove(key: string, id: string): void {
    const cell = this.cells.get(key)!;
    cell.delete(id);
    if (!cell.size) {
      this.cells.delete(key);
    }
  }
}
