import { createHash } from "node:crypto";

import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { seedLaunches, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/index.ts";
import { planRegion, type SpawnPlan, type SpawnRegion } from "./spawn/planner/index.ts";
import {
  chunkSpawnReach,
  chunkSpawnRegion,
  spawnGatherReach,
  spawnRules,
  worldSpawnExclusions,
  worldSpawnSites,
} from "./spawn/targets/index.ts";
import { periodicWorldGrid, worldCellCenter } from "./world/index.ts";

const GALAXIES: readonly GalaxyNumber[] = [1, 2, 3, 4, 5, 6];
const SEEDS = [11, 4471] as const;
// One chunk on the wrap seam and one in the open world.
const CELLS = [
  { x: 0, y: 0 },
  { x: 9, y: 4 },
] as const;
const context = { worldSide: GALAXY_SIDE };

const digest = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

/**
 * Every chunk plan of one galaxy over the fixed seeds, then the nine encounter lattice cells
 * around the open chunk, each drawn afresh against that chunk's planned rocks.
 */
function plans(galaxy: GalaxyNumber): SpawnPlan[] {
  const rules = spawnRules(galaxy, GALAXY_SIDE);
  const grid = periodicWorldGrid(context, rules.chunkSize);
  const reach = chunkSpawnReach(rules);
  const region = (seed: number, cell: (typeof CELLS)[number]): SpawnRegion => {
    const centre = worldCellCenter(grid, cell);
    return chunkSpawnRegion(
      rules,
      worldSpawnExclusions(context, galaxy, seed, [{ x: 0, y: 0 }], reach, centre),
      worldSpawnSites(context, galaxy, reach + spawnGatherReach(rules), centre),
      cell,
    );
  };
  const planned = SEEDS.flatMap((seed) =>
    CELLS.map((cell) =>
      planRegion(rules, { encounter: seed + 1, world: seed }, region(seed, cell)),
    ),
  );
  const [seed] = SEEDS;
  const [, cell] = CELLS;
  const centre = worldCellCenter(grid, cell);
  const lattice = rules.lattice!;
  const chunk = (value: number) => Math.floor((value - grid.phase) / grid.pitch);
  const radius = Math.hypot(lattice.cell, lattice.cell) / 2 + reach;
  const placed = planned[1]!.placements.filter(({ category }) => category === "rock");
  const drawn = [-1, 0, 1].flatMap((dx) =>
    [-1, 0, 1].map((dy) => {
      const at = {
        x: Math.floor(centre.x / lattice.cell) + dx,
        y: Math.floor(centre.y / lattice.cell) + dy,
      };
      const first = { x: chunk(at.x * lattice.cell) - 1, y: chunk(at.y * lattice.cell) - 1 };
      const last = {
        x: chunk((at.x + 1) * lattice.cell) + 1,
        y: chunk((at.y + 1) * lattice.cell) + 1,
      };
      const middle = { x: (at.x + 0.5) * lattice.cell, y: (at.y + 0.5) * lattice.cell };
      return planRegion(
        rules,
        { encounter: seed + 1, world: seed },
        {
          cell: first,
          columns: last.x - first.x + 1,
          exclusions: worldSpawnExclusions(context, galaxy, seed, [], radius, middle),
          rows: last.y - first.y + 1,
          sites: worldSpawnSites(context, galaxy, radius + spawnGatherReach(rules), middle),
        },
        { cell: at, placed, random: randomStream(seed, `digest:${dx},${dy}`) },
      );
    }),
  );
  return [...planned, ...drawn];
}

/** A first launch into `galaxy` on a fixed seed sequence: its world and its required sites. */
function launched(galaxy: GalaxyNumber): unknown {
  seedLaunches(SEEDS[1]);
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [...GALAXIES];
  model.startGalaxy(galaxy);
  const flight = model.state.flight!;
  return {
    objects: flight.objects.map(({ id, kind, radius, x, y }) => ({ id, kind, radius, x, y })),
    plans: flight.requiredPlans,
    sites: model.state.progress[galaxy].requiredSites,
  };
}

// A deliberate change to the spawn rules, the world's seeded sites or the planner's draws
// changes these digests: replace them with the received values in the same change.
const PLANNED: Record<GalaxyNumber, string> = {
  1: "248a0f1e89700a17",
  2: "13e450fda4cbcbd9",
  3: "a462d98caa3fa5ec",
  4: "c4c56db4b761ca33",
  5: "9555fede4f4f03e3",
  6: "e5c614af2508f703",
};
const LAUNCHED: Record<GalaxyNumber, string> = {
  1: "7760163bf24af8ad",
  2: "30b36a692b760d6b",
  3: "c8e970ae3fbe1d85",
  4: "90e2a423de879475",
  5: "1f90ce9cfc853a8b",
  6: "1edf574609df4317",
};

describe("seeded plans keep their exact placements", () => {
  it.each(GALAXIES)("plans galaxy %i's chunks and a drawn encounter cell", (galaxy) => {
    const all = plans(galaxy);
    const chunks = SEEDS.length * CELLS.length;
    expect(all.slice(0, chunks).every(({ placements }) => placements.length > 0)).toBe(true);
    expect(all.slice(chunks).some(({ placements }) => placements.length > 0)).toBe(true);
    expect(digest(all)).toBe(PLANNED[galaxy]);
  });

  it.each(GALAXIES)("launches galaxy %i with its required and optional world", (galaxy) => {
    expect(digest(launched(galaxy))).toBe(LAUNCHED[galaxy]);
  });
});
