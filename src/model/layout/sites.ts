import { randomPick, randomStream } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../../data/economy.ts";
import type { SharedLandmarkKind } from "../../data/jobs.ts";
import { PROCEDURAL_POIS as T } from "../../data/proceduralPois.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import {
  periodicWorldGrid,
  worldCellKey,
  worldCellOrigin,
  type WorldGrid,
  wrapPoint,
} from "../world/index.ts";
import { drawTotal, fillCells } from "./cells.ts";
import { clearOf, obstacles } from "./clearance.ts";

/** A cell's unnamed site before anything that depends on the moment hides it or picks its opportunity. */
export type SeededSite = Vec & { readonly kind: SharedLandmarkKind };

/** Sets the roll that draws a galaxy's site total apart from its other draws. */
const TOTAL_SALT = 0x90b1;

/** The unnamed sites of a galaxy with its own layout: a seeded draw from the range. */
export const proceduralPoiTotal = (seed: number): number =>
  drawTotal(T.perGalaxy, seed ^ TOTAL_SALT);

/** The next seeded point in a cell; the inset keeps the spacing between adjoining cells' sites. */
export function cellPoint(grid: WorldGrid, next: () => number, worldSide: number, cell: Vec): Vec {
  const origin = worldCellOrigin(grid, cell);
  const jitter = Math.max(0, (grid.pitch - T.spacing) / 2);
  return wrapPoint(worldSide, {
    x: origin.x + grid.pitch / 2 + (next() * 2 - 1) * jitter,
    y: origin.y + grid.pitch / 2 + (next() * 2 - 1) * jitter,
  });
}

/** A game's own unnamed sites by cell key, clear of the layout's landmarks and stations. */
export function placeSites(
  worldSide: number,
  galaxy: GalaxyNumber,
  layoutSeed: number,
  landmarks: readonly Vec[],
  stations: readonly Vec[],
): ReadonlyMap<string, SeededSite> {
  const grid = { ...periodicWorldGrid({ worldSide }, T.cellSize), worldSide };
  const standing = [
    ...obstacles(T.spacing, landmarks),
    ...obstacles(T.placeClearance + ECONOMY.station.exclusionRadius, stations),
  ];
  const stream = (cell: Vec) =>
    randomStream(layoutSeed, `procedural-poi:${galaxy}:${worldCellKey(grid, cell)}:0`);
  return fillCells(
    grid,
    proceduralPoiTotal(layoutSeed),
    (cell) => stream(cell)(),
    (cell) => {
      const next = stream(cell);
      next();
      for (let attempt = 0; attempt < T.attempts; attempt++) {
        const point = cellPoint(grid, next, worldSide, cell);
        if (clearOf(worldSide, standing, point)) {
          return { ...point, kind: randomPick(next, T.kinds) };
        }
      }
      return undefined;
    },
  );
}
