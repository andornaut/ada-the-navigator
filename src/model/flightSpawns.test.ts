import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { EnemyArchetype } from "../data/enemyCatalog.ts";
import { spacingRadius } from "../data/enemySpacing.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import {
  createUnpopulatedFlight,
  flightSpawnMemoSize,
  stepFlight,
  useEncounterRandom,
} from "./flight/index.ts";
import { escortPackId } from "./geography.ts";
import { planRegion, type SpawnSeeds } from "./spawn/planner/index.ts";
import {
  chunkSpawnReach,
  chunkSpawnRegion,
  spawnGatherReach,
  spawnMargin,
  spawnRules,
  worldSpawnExclusions,
  worldSpawnSites,
} from "./spawn/targets/index.ts";
import { periodicWorldGrid, worldCellAt, worldCellCenter, worldCellOrigin } from "./world/index.ts";

/** A planned object as flight shows it: kind, archetype and position. */
interface Seen extends Vec {
  readonly archetype?: string;
  readonly kind: string;
  readonly radius: number;
}

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const context = { worldSide: GALAXY_SIDE };
const grid = periodicWorldGrid(context, CONTENT.tuning.chunkSize);
// Andromeda's route runs from its inner region, across the middle region's blend, to its outer
// region, and its targets include every ambient enemy kind.
const GALAXY: GalaxyNumber = 5;
const WORLD_SEED = 4471;
const ROUTE = { from: 13000, to: 25000, y: 2600 } as const;
// Chunks this close to either end are loaded beside Ada, inside her clearance.
const END_CHUNKS = 3;
const PLANNED = /^(rock:|rock-feature:|rock-clump:|rock-spill:|moving:)/;

/** A planned flight id's chunk key. */
function chunkOf(id: string): string {
  const body = id.startsWith("moving:") ? id.slice("moving:".length) : id;
  return body.split(":")[1]!;
}

/**
 * Flies Ada along the route in steps of a quarter chunk, in either direction, and records each
 * seeded rock the moment its chunk loads, by chunk. No encounter cell rolls a group, so no rock
 * gives way to one.
 */
function fly(encounter: number, eastward: boolean): Map<string, Map<string, Seen>> {
  const flight = createUnpopulatedFlight(CONTENT, GALAXY, WORLD_SEED, undefined, encounter);
  flight.topology = { kind: "torus", side: GALAXY_SIDE, version: 1 };
  useEncounterRandom(flight, () => 0.999999);
  const step = grid.pitch / 4;
  const xs: number[] = [];
  for (let x = ROUTE.from; x <= ROUTE.to; x += step) {
    xs.push(x);
  }
  const chunks = new Map<string, Map<string, Seen>>();
  for (const x of eastward ? xs : xs.reverse()) {
    flight.player = { x, y: ROUTE.y };
    flight.shield = Infinity;
    stepFlight(CONTENT, 1e-6, idle, flight);
    expect(flight.objects.some(({ enemy }) => enemy?.packId?.startsWith("pack:"))).toBe(false);
    for (const object of flight.objects) {
      if (!PLANNED.test(object.id)) {
        continue;
      }
      const key = chunkOf(object.id);
      const seen = chunks.get(key) ?? new Map<string, Seen>();
      chunks.set(key, seen);
      if (!seen.has(object.id)) {
        seen.set(object.id, {
          kind: object.kind,
          radius: object.radius,
          x: object.x,
          y: object.y,
          ...(object.enemy ? { archetype: object.enemy.archetype } : {}),
        });
      }
    }
  }
  return chunks;
}

/** The planner's placements for one chunk, under the flight ids they take. */
function planned(seeds: SpawnSeeds, key: string, rocksOnly = false): Map<string, Seen> {
  const [x, y] = key.split(",").map(Number) as [number, number];
  const cell = { x, y };
  const catalog = spawnRules(GALAXY, GALAXY_SIDE);
  // Flight plans its seeded rocks without enemy groups, which roll apart from them.
  const rules = rocksOnly
    ? { ...catalog, bands: catalog.bands.map((band) => ({ ...band, enemies: [] })) }
    : catalog;
  const centre = worldCellCenter(grid, cell);
  const reach = chunkSpawnReach(rules);
  const region = chunkSpawnRegion(
    rules,
    worldSpawnExclusions(context, GALAXY, WORLD_SEED, [{ x: 0, y: 0 }], reach, centre),
    worldSpawnSites(context, GALAXY, reach + spawnGatherReach(rules), centre),
    cell,
  );
  const result = new Map<string, Seen>();
  const placements = planRegion(rules, seeds, region).placements.filter(
    (placement) => placement.chunk === key,
  );
  const pack = `pack:${key}`;
  const leaders = placements.filter(
    (placement) => placement.category === "enemy" && placement.leader === undefined,
  );
  const escorts = placements.filter((placement) => placement.leader !== undefined);
  leaders.forEach((placement, index) =>
    result.set(`${pack}:${index}`, {
      archetype: placement.archetype!,
      kind: "enemy",
      radius: placement.radius,
      x: placement.x,
      y: placement.y,
    }),
  );
  escorts.forEach((placement, index) =>
    result.set(`${escortPackId(pack)}:${index}`, {
      archetype: placement.archetype!,
      kind: "enemy",
      radius: placement.radius,
      x: placement.x,
      y: placement.y,
    }),
  );
  for (const placement of placements) {
    if (placement.category === "rock") {
      result.set(placement.moving ? `moving:${placement.id}` : placement.id, {
        kind: placement.moving ? "debris" : "rock",
        radius: placement.radius,
        x: placement.x,
        y: placement.y,
      });
    }
  }
  return result;
}

/** Chunk keys along the route, away from its ends, in a fixed order. */
function inner(chunks: ReadonlyMap<string, unknown>): string[] {
  const first = worldCellAt(grid, { x: ROUTE.from, y: ROUTE.y }).x + END_CHUNKS;
  const last = worldCellAt(grid, { x: ROUTE.to, y: ROUTE.y }).x - END_CHUNKS;
  return [...chunks.keys()]
    .filter((key) => {
      const x = Number(key.split(",")[0]);
      return x >= first && x <= last;
    })
    .sort();
}

/** Same ids and kinds; positions within the distance one step of motion can move them. */
function expectSame(actual: ReadonlyMap<string, Seen>, expected: ReadonlyMap<string, Seen>) {
  expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
  for (const [id, want] of expected) {
    const got = actual.get(id)!;
    expect({ archetype: got.archetype, kind: got.kind }, id).toEqual({
      archetype: want.archetype,
      kind: want.kind,
    });
    expect(Math.hypot(got.x - want.x, got.y - want.y), id).toBeLessThan(0.01);
  }
}

describe("flight spawns from the planner", () => {
  const encounter = 902;
  const east = fly(encounter, true);
  const west = fly(encounter, false);

  it("loads exactly the planner's seeded rocks in every chunk along a route", () => {
    const keys = inner(east);
    expect(keys.length).toBeGreaterThan(20);
    const kinds = new Set<string>();
    for (const key of keys) {
      const expected = planned({ encounter, world: WORLD_SEED }, key, true);
      expectSame(east.get(key)!, expected);
      for (const seen of expected.values()) {
        kinds.add(seen.kind);
      }
    }
    // The route meets static and moving rocks.
    expect(kinds).toEqual(new Set(["rock", "debris"]));
  });

  it("sizes each planned ship's footprint by the spacing radius of the hull it flies", () => {
    const position = ROUTE_POSITION[GALAXY];
    let checked = 0;
    for (const key of inner(east)) {
      for (const [id, seen] of planned({ encounter, world: WORLD_SEED }, key)) {
        if (seen.kind !== "enemy") {
          continue;
        }
        const identity = { archetype: seen.archetype as EnemyArchetype, id };
        expect(seen.radius, id).toBe(spacingRadius(position, identity));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("keeps the rock layers of chunks within planning reach of Ada and forgets the rest", () => {
    const flight = createUnpopulatedFlight(CONTENT, GALAXY, WORLD_SEED, undefined, encounter);
    flight.topology = { kind: "torus", side: GALAXY_SIDE, version: 1 };
    // Chunks generate within two chunk widths of Ada, and plan their rocks without enemy groups
    // with a margin around them.
    const rules = spawnRules(GALAXY, GALAXY_SIDE);
    const reach =
      3 + spawnMargin({ ...rules, bands: rules.bands.map((band) => ({ ...band, enemies: [] })) });
    const sizes: number[] = [];
    for (let x = ROUTE.from; x <= ROUTE.to; x += grid.pitch) {
      flight.player = { x, y: ROUTE.y };
      flight.shield = Infinity;
      stepFlight(CONTENT, 1e-6, idle, flight);
      sizes.push(flightSpawnMemoSize(flight));
    }
    expect(Math.min(...sizes)).toBeGreaterThan(0);
    expect(Math.max(...sizes)).toBeLessThanOrEqual((2 * reach + 1) ** 2);
  });

  it("plans the chunks ahead of a drifting Ada and enters them with the same rocks", () => {
    const origin = worldCellOrigin(grid, worldCellAt(grid, { x: ROUTE.from, y: ROUTE.y }));
    const steps = 300;
    // Ada waits beside her cell's east edge, drifting toward it or still, then crosses it.
    const enter = (drifting: boolean) => {
      const flight = createUnpopulatedFlight(CONTENT, GALAXY, WORLD_SEED, undefined, encounter);
      flight.topology = { kind: "torus", side: GALAXY_SIDE, version: 1 };
      useEncounterRandom(flight, () => 0.999999);
      for (let step = 0; step <= steps; step++) {
        flight.player = { x: origin.x + grid.pitch + (step < steps ? -1 : 1), y: ROUTE.y };
        flight.velocity = { x: drifting ? 1 : 0, y: 0 };
        flight.shield = Infinity;
        stepFlight(CONTENT, 1e-6, idle, flight);
      }
      return new Map(
        flight.objects
          .filter((object) => PLANNED.test(object.id) && !object.velocity)
          .map(({ id, x, y }) => [id, { x, y }]),
      );
    };
    const ahead = enter(true);
    const column = worldCellAt(grid, { x: origin.x + grid.pitch + 1, y: ROUTE.y }).x + 2;
    expect([...ahead.keys()].some((id) => chunkOf(id).startsWith(`${column},`))).toBe(true);
    expect(ahead).toEqual(enter(false));
  });

  it("loads the same chunk content whichever direction Ada approaches from", () => {
    const keys = inner(east);
    expect(inner(west)).toEqual(keys);
    for (const key of keys) {
      expectSame(west.get(key)!, east.get(key)!);
    }
  });

  it("keeps every chunk's static rocks clear of every other footprint across chunk edges", () => {
    const keys = inner(east);
    const rules = spawnRules(GALAXY, GALAXY_SIDE);
    const statics: (Seen & { id: string })[] = [];
    let clumped = 0;
    for (const key of keys) {
      const [x, y] = key.split(",").map(Number) as [number, number];
      const origin = worldCellOrigin(grid, { x, y });
      for (const [id, rock] of east.get(key)!) {
        if (rock.kind !== "rock") {
          continue;
        }
        statics.push({ ...rock, id });
        if (id.startsWith("rock-clump:")) {
          clumped++;
          continue;
        }
        // Lanes keep a scattered or feature rock's centre inside its chunk's quadrants.
        expect(rock.x - origin.x, id).toBeGreaterThan(rules.corridor!);
        expect(origin.x + grid.pitch - rock.x, id).toBeGreaterThan(rules.corridor!);
        expect(rock.y - origin.y, id).toBeGreaterThan(rules.corridor!);
        expect(origin.y + grid.pitch - rock.y, id).toBeGreaterThan(rules.corridor!);
      }
    }
    expect(clumped).toBeGreaterThan(0);
    // Clump rocks reach across chunk edges and still keep the gap from every other rock.
    const overlaps: string[] = [];
    for (const [index, a] of statics.entries()) {
      for (const b of statics.slice(index + 1)) {
        if (Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius - 1e-6) {
          overlaps.push(`${a.id} and ${b.id}`);
        }
      }
    }
    expect(overlaps).toEqual([]);
  });

  it("keeps rocks identical across fresh entries, whatever their encounter identity", () => {
    const other = fly(encounter + 1, true);
    const keys = inner(east);
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) {
      expectSame(other.get(key)!, east.get(key)!);
    }
  });

  it("plans at most one enemy group per chunk", () => {
    for (let galaxy = 1; galaxy <= 6; galaxy++) {
      const rules = spawnRules(galaxy as GalaxyNumber, GALAXY_SIDE);
      // Two anchors in one chunk would be closer than its diagonal.
      expect(rules.lattice!.spacing).toBeGreaterThan(Math.SQRT2 * grid.pitch);
    }
  });
});
