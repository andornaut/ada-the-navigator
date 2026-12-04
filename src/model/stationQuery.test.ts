import { describe, expect, it } from "vitest";

import { ECONOMY } from "../data/economy.ts";
import type { Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import {
  type StationPlacementContext,
  worldStationInCell,
  worldStationsNear,
} from "./stations/index.ts";
import { stationDistance } from "./stations/primary/index.ts";
import { periodicWorldGrid, worldCellOrigin, worldCellsNear } from "./world/index.ts";

function exhaustive(
  context: StationPlacementContext,
  galaxy: 1 | 2 | 3 | 4 | 5 | 6,
  radius: number,
  point: Vec,
) {
  const grid = periodicWorldGrid(context, ECONOMY.station.cellSize);
  return [...worldCellsNear(grid, radius + 2 * grid.pitch, point)].flatMap((cell) => {
    const site = worldStationInCell(context, ECONOMY, galaxy, cell);
    return site && stationDistance(context, site, point) <= radius ? [site] : [];
  });
}

const sorted = (sites: readonly (Vec & { id: string })[]) =>
  [...new Map(sites.map((site) => [site.id, site])).values()].sort((a, b) =>
    a.id.localeCompare(b.id),
  );

describe("station query candidate bounds", () => {
  it.each([1, 2, 3, 4, 5, 6] as const)(
    "finds every galaxy %i station at cell and wrapped boundaries",
    (galaxy) => {
      for (const context of [{}, { worldSide: GALAXY_SIDE }] satisfies StationPlacementContext[]) {
        const grid = periodicWorldGrid(context, ECONOMY.station.cellSize);
        const origin = worldCellOrigin(grid, { x: 3, y: -2 });
        const found = exhaustive(context, galaxy, 20000, { x: 0, y: 0 })[0]!;
        expect(found).toBeDefined();
        for (const point of [
          origin,
          { x: origin.x + grid.pitch / 2, y: origin.y },
          { x: GALAXY_SIDE / 2 - 1, y: -GALAXY_SIDE / 2 + 1 },
          { x: found.x + 450, y: found.y },
          { x: found.x + 450 - 1e-7, y: found.y },
          { x: found.x + 450 + 1e-7, y: found.y },
        ]) {
          for (const radius of [0, 1, 450, 4000]) {
            expect(sorted(worldStationsNear(context, ECONOMY, galaxy, radius, point))).toEqual(
              sorted(exhaustive(context, galaxy, radius, point)),
            );
          }
        }
      }
    },
  );
});
