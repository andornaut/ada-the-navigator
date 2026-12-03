import { chanceRound, randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { retaliatorVariant } from "../data/enemyIdentity.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { SPAWNER_POLICIES } from "../data/spawnerCatalog.ts";
import {
  MOVING_ROCK_TOP_SPEED,
  MOVING_ROCKS,
  SLOT_ROCK_CLUMPS,
  SLOT_ROCK_COMPACT_FROM,
  SLOT_ROCKS_PER_AREA,
  SPAWN_AREA_CHUNKS,
  SPAWN_TARGETS,
} from "../data/spawnTargets.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import {
  ACCEPTANCE,
  ACCEPTANCE_SEEDS,
  accepted,
  bandAcceptance,
} from "../testing/spawnAcceptance.ts";
import { ASTEROID_SHAPES } from "./asteroids.ts";
import { hostileStationSites } from "./hostileStations/index.ts";
import { type ExclusionZone, planRegion, type SpawnCategory } from "./spawn/planner/index.ts";
import {
  chunkSpawnReach,
  chunkSpawnRegion,
  spawnGatherReach,
  spawnRules,
  worldSpawnExclusions,
  worldSpawnSites,
} from "./spawn/targets/index.ts";
import { worldStationsNear } from "./stations/index.ts";
import type { Vec } from "./types.ts";
import {
  periodicWorldGrid,
  worldCellAt,
  worldCellCenter,
  worldCellKey,
  wrappedDelta,
} from "./world/index.ts";

/**
 * Spawn targets the planner does not deliver, by kind, as `galaxy:band`. Each runs as an
 * expected failure until its target or placement changes; the main dropping rule is noted.
 */
const KNOWN_FAILURES: Readonly<Record<string, readonly string[]>> = {};
const CLUMP_KIND = SLOT_ROCK_CLUMPS.kind;
const SPILL_KIND = SLOT_ROCK_CLUMPS.spill;
/**
 * Galaxies whose ordinary slot rocks fall short of the per-seed galaxy-wide total, as expected
 * failures. Clump rocks without room spill into their chunk's scattered layer, but a chunk that
 * holds a clump rarely has a free quadrant box for a Medium, Large or Huge spill: about 87% in
 * Cartwheel and Phantom, and 89% to 91% in Andromeda, against 90%.
 */
const SLOT_KNOWN_FAILURES: readonly GalaxyNumber[] = [2, 5, 6];

describe("spawn target catalog", () => {
  it("fills lattice cells at 0.75 times each galaxy's enemy density factor", () => {
    const occupancy = { 1: 0.4575, 2: 0.405, 3: 0.375, 4: 0.375, 5: 0.39, 6: 0.5775 } as const;
    for (const galaxy of GALAXY_NUMBERS) {
      expect(spawnRules(galaxy).lattice!.occupancy).toBeCloseTo(occupancy[galaxy], 12);
    }
  });

  it("sizes footprints, member spacing and escort rings by each design's spacing radius", () => {
    const target = (galaxy: GalaxyNumber, kind: string) =>
      spawnRules(galaxy)
        .bands.flatMap((band) => band.enemies)
        .find((enemy) => enemy.kind === kind)!;
    const line = (galaxy: GalaxyNumber, kind: string) => {
      const enemy = target(galaxy, kind);
      return Math.max(enemy.spacing, 2 * enemy.radius + spawnRules(galaxy).gap);
    };
    // Andromeda flies the Twin hull (58), Phantom the Shoulder frigate (63).
    expect(line(5, "frigate")).toBe(136);
    expect(line(6, "frigate")).toBe(146);
    // Each frigate's fighter escorts (13) station 60 beyond the frigate's spacing radius.
    expect(target(5, "frigate").escorts).toMatchObject({ radius: 13, ring: 58 + 60 });
    // A retaliator's hull follows from its ship id, its pack's chunk and its index, so each member
    // takes its own hull's; the largest, the Cargo Hauler's, bounds the group's reach.
    const retaliator = target(1, "retaliator");
    expect(retaliator.radius).toBe(45);
    const radii = new Set<number>();
    for (let x = 0; x < 30; x++) {
      const chunk = `${x},0`;
      const hull = retaliatorVariant({ archetype: "retaliator", id: `pack:${chunk}:0` });
      const radius = retaliator.memberRadius!(chunk, 0);
      expect(radius, chunk).toBe(hull === "retaliatorCargoHauler" ? 45 : 30);
      radii.add(radius);
    }
    expect([...radii].sort()).toEqual([30, 45]);
    expect(target(1, "swarm").radius).toBe(8);
  });

  it("keeps salvage zones around the wreck's footprint", () => {
    const local = SPAWNER_POLICIES[5].localRadius;
    let zones: ExclusionZone[] = [];
    for (let x = 0; !zones.length && x < GALAXY_SIDE; x += 4000) {
      zones = worldSpawnExclusions({ worldSide: GALAXY_SIDE }, 5, 11, [], 4000, { x, y: 0 }).filter(
        (zone) => zone.rule === "salvage",
      );
    }
    const shape = (category: SpawnCategory) =>
      zones.find((zone) => zone.applies.includes(category))!.shape;
    // Andromeda's wreck is a Twin hull (58).
    expect(shape("enemy")).toMatchObject({ radius: 2 * local + 58 });
    expect(shape("rock")).toMatchObject({ radius: 58 + spawnRules(5).gap });
  });

  it("keeps hostile station zones around each seeded station site's footprint", () => {
    const context = { galaxy: 5 as const, geographySeed: 11, worldSide: GALAXY_SIDE };
    const half = GALAXY_SIDE / 2;
    const site = hostileStationSites(context, {
      height: GALAXY_SIDE,
      width: GALAXY_SIDE,
      x: -half,
      y: -half,
    })[0]!;
    const zones = worldSpawnExclusions({ worldSide: GALAXY_SIDE }, 5, 11, [], 100, site).filter(
      (zone) => zone.rule === "hostile-station",
    );
    const shape = (category: SpawnCategory) =>
      zones.find((zone) => zone.applies.includes(category))!.shape;
    // Andromeda's station spans 131.3 x 113.7 display px, r 70.
    expect(shape("enemy")).toMatchObject({
      radius: 2 * SPAWNER_POLICIES[5].localRadius + 70,
      x: site.x,
      y: site.y,
    });
    expect(shape("rock")).toMatchObject({ radius: 70 + spawnRules(5).gap });
    // A galaxy without hostile stations has no station zones.
    expect(
      worldSpawnExclusions({ worldSide: GALAXY_SIDE }, 1, 11, [], 100, site).some(
        (zone) => zone.rule === "hostile-station",
      ),
    ).toBe(false);
  });

  it("requests every positive table density from a roster group, per chunk", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      spawnRules(galaxy).bands.forEach((band, index) => {
        const table = SPAWN_TARGETS[galaxy][index]!;
        expect(band.enemies.map(({ kind }) => kind).sort()).toEqual(
          Object.entries(table.enemies)
            .filter(([, density]) => density > 0)
            .map(([kind]) => kind)
            .sort(),
        );
        for (const [kind, density] of Object.entries(table.enemies)) {
          const target = band.enemies.find((enemy) => enemy.kind === kind);
          expect(target?.density ?? 0, `${galaxy}:${index}:${kind}`).toBeCloseTo(
            density / SPAWN_AREA_CHUNKS,
          );
        }
        const rock = (kind: string) => band.rocks.find((target) => target.kind === kind)!;
        expect(rock("rock").density).toBeCloseTo(SLOT_ROCKS_PER_AREA[galaxy] / SPAWN_AREA_CHUNKS);
        for (const [size, weight] of Object.entries({
          huge: 0.05,
          large: 0.2,
          medium: 0.35,
          small: 0.4,
        })) {
          const total = rock("rock").shapes.reduce(
            (sum, shape) => sum + (shape.size === size ? shape.weight : 0),
            0,
          );
          expect(total, `${galaxy}:${index}:${size}`).toBeCloseTo(weight);
        }
        expect(band.rocks.map((target) => target.kind)).toEqual(["rock-feature", "rock"]);
        expect(rock("rock-feature").density).toBeCloseTo(table.features / SPAWN_AREA_CHUNKS);
        for (const shape of rock("rock-feature").shapes) {
          expect(ASTEROID_SHAPES.get(shape.id)!.size).toBe("large");
        }
      });
    }
  });

  it("searches 48 positions per rock and 24 velocities or anchors per mover and group", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      for (const band of spawnRules(galaxy).bands) {
        expect(band.rocks.map((target) => target.tries)).toEqual([48, 48]);
        expect(band.moving.map((target) => target.tries)).toEqual([24]);
        expect(new Set(band.enemies.map((target) => target.tries))).toEqual(new Set([24]));
      }
    }
  });
});

describe("ordinary slot density and moving-rock demand", () => {
  const rules = spawnRules(6, GALAXY_SIDE);
  const grid = periodicWorldGrid(rules, rules.chunkSize);
  const seed = 31;
  const half = GALAXY_SIDE / 2;
  const cellPlan = (point: Vec, exclusions: readonly ExclusionZone[] = [], localRules = rules) =>
    planRegion(
      localRules,
      { encounter: seed, world: seed },
      { cell: worldCellAt(grid, point), columns: 1, exclusions, rows: 1 },
    );

  it("uses the same open-area slot density from the centre through the wrap edge", () => {
    const points = [
      { x: 0, y: 0 },
      { x: half / 2, y: 0 },
      { x: half / 2, y: half / 2 },
      { x: half, y: 0 },
      { x: half, y: half },
    ];
    // Galaxy order: Sunflower, Whirlpool, Needle, Andromeda, Cartwheel and Phantom.
    for (const [galaxy, requests] of [
      [1, 40],
      [3, 44],
      [4, 48],
      [5, 52],
      [2, 56],
      [6, 60],
    ] as const) {
      const local = spawnRules(galaxy, GALAXY_SIDE);
      expect(SLOT_ROCKS_PER_AREA[galaxy]).toBe(requests);
      for (const point of points) {
        // Half of each chunk's request is scattered; the clump carries the rest.
        const expected = chanceRound(
          randomStream(seed, `spawn:rock:${worldCellKey(grid, worldCellAt(grid, point))}:count`),
          (requests / SPAWN_AREA_CHUNKS) * SLOT_ROCK_CLUMPS.scattered,
        );
        const plan = cellPlan(point, [], local);
        expect(plan.report.kinds.rock!.requested).toBe(expected);
        expect(cellPlan({ x: point.x + GALAXY_SIDE, y: point.y - GALAXY_SIDE }, [], local)).toEqual(
          plan,
        );
      }
    }
  });

  it("keeps the requested mix and full silhouettes in every galaxy, scattered and clumped", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const local = spawnRules(galaxy, GALAXY_SIDE);
      const { density, packing, shapes } = local.bands[0]!.rocks.find(
        ({ kind }) => kind === "rock",
      )!;
      for (const [size, weight] of [
        ["small", 0.4],
        ["medium", 0.35],
        ["large", 0.2],
        ["huge", 0.05],
      ] as const) {
        const variants = shapes.filter((shape) => shape.size === size);
        expect(variants.reduce((sum, shape) => sum + shape.weight, 0)).toBeCloseTo(weight, 12);
      }
      // Compaction starts at seven per chunk, above every galaxy's density.
      expect(packing!.compactFrom).toBe(SLOT_ROCK_COMPACT_FROM);
      expect(SLOT_ROCK_COMPACT_FROM).toBe(7);
      expect(density).toBeLessThan(SLOT_ROCK_COMPACT_FROM);
      const smallest = (size: string | undefined) =>
        Math.min(...shapes.filter((shape) => shape.size === size).map(({ radius }) => radius));
      const rocks = [0, 1, 2, 3, 4, 5].flatMap(
        (i) => cellPlan({ x: half - i * rules.chunkSize, y: 0 }, [], local).placements,
      );
      for (const kind of ["rock", CLUMP_KIND]) {
        expect(
          rocks.some((rock) => rock.kind === kind && rock.radius > smallest(rock.size)),
          `${galaxy}:${kind}`,
        ).toBe(true);
      }
    }
  });

  it("clumps the rest of each chunk's request in a third of chunks, 1.5 times over", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const local = spawnRules(galaxy, GALAXY_SIDE);
      const density = SLOT_ROCKS_PER_AREA[galaxy] / SPAWN_AREA_CHUNKS;
      let chunks = 0;
      let holding = 0;
      let clumped = 0;
      let scattered = 0;
      for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 12; j++) {
          const point = { x: half - i * rules.chunkSize, y: half / 3 - j * rules.chunkSize };
          const key = worldCellKey(grid, worldCellAt(grid, point));
          const report = cellPlan(point, [], local).report.kinds;
          const holds = randomStream(seed, `spawn:${CLUMP_KIND}:${key}:clump`)() < 1 / 3;
          const request = chanceRound(
            randomStream(seed, `spawn:${CLUMP_KIND}:${key}:count`),
            density,
          );
          chunks++;
          holding += Number(holds);
          expect(report[CLUMP_KIND]?.requested ?? 0).toBe(holds ? Math.floor(1.5 * request) : 0);
          clumped += report[CLUMP_KIND]?.requested ?? 0;
          scattered += report.rock!.requested;
        }
      }
      expect(holding / chunks, `${galaxy}`).toBeGreaterThan(0.25);
      expect(holding / chunks, `${galaxy}`).toBeLessThan(0.42);
      // Clumped requests average about half of all ordinary requests.
      expect(clumped / (clumped + scattered), `${galaxy}`).toBeGreaterThan(0.4);
      expect(clumped / (clumped + scattered), `${galaxy}`).toBeLessThan(0.6);
      expect(SLOT_ROCK_CLUMPS).toMatchObject({
        chance: 1 / 3,
        radius: 300,
        scale: 1.5,
        scattered: 0.5,
      });
    }
  });

  it.each(GALAXY_NUMBERS)(
    "budgets galaxy %i movers at 30% of admitted scattered and clumped ordinary rocks",
    (galaxy) => {
      const local = spawnRules(galaxy, GALAXY_SIDE);
      expect(MOVING_ROCKS.share).toBe(0.3);
      // A chunk whose clump admits rocks, so both kinds feed the budget.
      const point = [0, 1, 2, 3, 4, 5, 6, 7, 8]
        .map((i) => ({ x: -half + i * local.chunkSize, y: 0 }))
        .find((candidate) => cellPlan(candidate, [], local).report.kinds[CLUMP_KIND]?.delivered)!;
      expect(point).toBeDefined();
      const key = worldCellKey(grid, worldCellAt(grid, point));
      const open = cellPlan(point, [], local).report.kinds;
      const expected = chanceRound(
        randomStream(seed, `spawn:moving-rock:${key}:count`),
        (open.rock!.delivered + open[CLUMP_KIND]!.delivered + (open[SPILL_KIND]?.delivered ?? 0)) *
          0.3,
      );
      expect(expected).toBeGreaterThan(0);
      expect(open["moving-rock"]).toMatchObject({ delivered: expected, requested: expected });

      for (const applies of ["moving", "path"] as const) {
        const restricted = cellPlan(
          point,
          [
            {
              applies: [applies],
              rule: "protected",
              shape: { ...point, kind: "disc", radius: local.chunkSize * 3 },
            },
          ],
          local,
        ).report.kinds;
        expect(restricted.rock!.delivered).toBe(open.rock!.delivered);
        expect(restricted[CLUMP_KIND]!.delivered).toBe(open[CLUMP_KIND]!.delivered);
        expect(restricted["moving-rock"]).toMatchObject({
          delivered: 0,
          dropped: expected,
          requested: expected,
        });
      }

      const blockedSlots = cellPlan(
        point,
        [
          {
            applies: ["rock"],
            rule: "protected",
            shape: { ...point, kind: "disc", radius: local.chunkSize * 3 },
          },
        ],
        local,
      );
      expect(blockedSlots.placements.some(({ moving }) => moving)).toBe(false);
    },
  );
});

describe("moving rock values", () => {
  it("come from one table: clusters, path seconds, speeds and the ricochet cap", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      for (const target of spawnRules(galaxy).bands.flatMap((band) => band.moving)) {
        expect(target.cluster).toBe(MOVING_ROCKS.cluster);
        expect(target.path).toBe(MOVING_ROCKS.pathSeconds);
        expect(target.speed).toBe(MOVING_ROCKS.speed);
      }
    }
    expect(MOVING_ROCKS.speed).toEqual({
      huge: [20, 60],
      large: [30, 90],
      medium: [40, 120],
      small: [50, 150],
    });
    expect(MOVING_ROCK_TOP_SPEED).toBe(150);
    expect(MOVING_ROCKS.pathSeconds * MOVING_ROCK_TOP_SPEED).toBe(4500);
    expect(CONTENT.tuning.flight.rockRicochet.maxSpeed).toBe(MOVING_ROCK_TOP_SPEED);
  });

  it("launch each rock across its size's range by one fraction per solo rock or cluster", () => {
    const seed = 53;
    let clusters = 0;
    for (const galaxy of GALAXY_NUMBERS) {
      const rules = spawnRules(galaxy, GALAXY_SIDE);
      const grid = periodicWorldGrid(rules, rules.chunkSize);
      const speeds: Record<string, number[]> = {};
      for (let i = 0; i < 40; i++) {
        const cell = worldCellAt(grid, { x: (i - 20) * rules.chunkSize, y: 9000 });
        const movers = planRegion(
          rules,
          { encounter: seed, world: seed },
          { cell, columns: 1, exclusions: [], rows: 1 },
        ).placements.filter((placement) => placement.moving);
        // Movers launched together share their heading.
        const groups = new Map<string, typeof movers>();
        for (const mover of movers) {
          const { x, y } = mover.moving!.velocity;
          const heading = Math.atan2(y, x).toFixed(9);
          groups.set(heading, [...(groups.get(heading) ?? []), mover]);
        }
        for (const group of groups.values()) {
          const fractions = group.map((mover) => {
            const [least, most] = MOVING_ROCKS.speed[mover.size!];
            const speed = Math.hypot(mover.moving!.velocity.x, mover.moving!.velocity.y);
            (speeds[mover.size!] ??= []).push(speed);
            expect(speed).toBeGreaterThanOrEqual(least - 1e-9);
            expect(speed).toBeLessThanOrEqual(most + 1e-9);
            return (speed - least) / (most - least);
          });
          for (const fraction of fractions) {
            expect(fraction).toBeCloseTo(fractions[0]!, 9);
          }
          clusters += Number(group.length > 1);
        }
      }
      const mean = (size: string) =>
        speeds[size]!.reduce((sum, speed) => sum + speed, 0) / speeds[size]!.length;
      // Smaller rocks move faster on average.
      expect(mean("small"), `${galaxy}`).toBeGreaterThan(mean("medium"));
      expect(mean("medium"), `${galaxy}`).toBeGreaterThan(mean("large"));
    }
    expect(clusters).toBeGreaterThan(10);
  });
});

describe("moving rock paths", () => {
  const context = { worldSide: GALAXY_SIDE };

  it("query every zone a moving rock's checked path can reach from its chunk", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const rules = spawnRules(galaxy, GALAXY_SIDE);
      const largest = Math.max(
        ...rules.bands.flatMap((band) =>
          band.rocks.flatMap((target) => target.shapes.map((shape) => shape.radius)),
        ),
      );
      for (const target of rules.bands.flatMap((band) => band.moving)) {
        expect(target.path).toBe(MOVING_ROCKS.pathSeconds);
        // A placed rock's centre lies within half a chunk diagonal of its chunk's centre, plus the
        // clump radius for a clump rock.
        expect(chunkSpawnReach(rules)).toBeGreaterThanOrEqual(
          (rules.chunkSize * Math.SQRT2) / 2 +
            SLOT_ROCK_CLUMPS.radius +
            MOVING_ROCK_TOP_SPEED * MOVING_ROCKS.pathSeconds +
            largest,
        );
        expect(Math.max(...Object.values(target.speed).map(([, most]) => most))).toBe(
          MOVING_ROCK_TOP_SPEED,
        );
      }
    }
  });

  it("keep planned movers' paths clear of launch, arrival and station exclusion zones", () => {
    const galaxy = 2;
    const seed = 4471;
    const rules = spawnRules(galaxy, GALAXY_SIDE);
    const grid = periodicWorldGrid(context, rules.chunkSize);
    const reach = chunkSpawnReach(rules);
    const launch = { x: 0, y: 0 };
    const arrival = { x: 9000, y: -4000 };
    const arrivals = [launch, arrival];
    const stations = worldStationsNear(context, ECONOMY, galaxy, 20_000, launch).slice(0, 2);
    expect(stations.length).toBe(2);
    // A zone wider than any path from the chunk: every disc a path could meet.
    const wide = (centre: Vec) =>
      worldSpawnExclusions(context, galaxy, seed, arrivals, 2 * reach, centre).filter((zone) =>
        zone.applies.includes("path"),
      );
    const met = new Set<string>();
    const near = new Set<string>();
    let reachable = 0;
    for (const site of [launch, arrival, ...stations]) {
      const home = worldCellAt(grid, site);
      for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -4; dy <= 4; dy++) {
          const cell = { x: home.x + dx, y: home.y + dy };
          const centre = worldCellCenter(grid, cell);
          const region = chunkSpawnRegion(
            rules,
            worldSpawnExclusions(context, galaxy, seed, arrivals, reach, centre),
            worldSpawnSites(context, galaxy, reach + spawnGatherReach(rules), centre),
            cell,
          );
          const key = worldCellKey(grid, cell);
          const rocks = planRegion(
            rules,
            { encounter: seed, world: seed },
            region,
          ).placements.filter(
            (placement) => placement.category === "rock" && placement.chunk === key,
          );
          const movers = rocks.filter((placement) => placement.moving);
          for (const zone of wide(centre)) {
            if (zone.shape.kind !== "disc") {
              continue;
            }
            // Every rock starts clear, clumped ones included.
            for (const rock of rocks) {
              const at = wrappedDelta(GALAXY_SIDE, rock, zone.shape);
              if (Math.hypot(at.x, at.y) < zone.shape.radius + 2 * rock.radius) {
                near.add(zone.rule);
              }
              expect(Math.hypot(at.x, at.y), `${rock.id} in ${zone.rule}`).toBeGreaterThanOrEqual(
                zone.shape.radius + rock.radius - 1e-6,
              );
            }
            for (const rock of movers) {
              const at = wrappedDelta(GALAXY_SIDE, rock, zone.shape);
              const travel = {
                x: rock.moving!.velocity.x * MOVING_ROCKS.pathSeconds,
                y: rock.moving!.velocity.y * MOVING_ROCKS.pathSeconds,
              };
              const along = Math.max(
                0,
                Math.min(1, (at.x * travel.x + at.y * travel.y) / (travel.x ** 2 + travel.y ** 2)),
              );
              const clear = zone.shape.radius + rock.radius;
              if (Math.hypot(at.x, at.y) < clear + Math.hypot(travel.x, travel.y)) {
                reachable++;
                met.add(zone.rule);
              }
              expect(
                Math.hypot(at.x - travel.x * along, at.y - travel.y * along),
                `${rock.id} toward ${zone.rule}`,
              ).toBeGreaterThanOrEqual(clear - 1e-6);
            }
          }
        }
      }
    }
    // Movers within a path's length of launch, arrival and station areas were checked.
    expect(reachable).toBeGreaterThan(20);
    expect([...met].sort()).toEqual(["arrival-clearance", "exclusion"]);
    // Rocks sat against the station exclusion (320) and arrival clearance (160) edges.
    expect([...near].sort()).toEqual(["arrival-clearance", "exclusion"]);
  });
});

const ACCEPTANCE_NAME =
  `spawn targets deliver ${ACCEPTANCE.deliveredShare} of requests in ${ACCEPTANCE.areaShare} ` +
  `of 3x3-chunk areas over seeds ${ACCEPTANCE_SEEDS.join(", ")}`;

describe(ACCEPTANCE_NAME, () => {
  for (const galaxy of GALAXY_NUMBERS) {
    const rules = spawnRules(galaxy, GALAXY_SIDE);
    rules.bands.forEach((band, index) => {
      // Ordinary slot rocks are judged galaxy-wide, below.
      const kinds = new Set([
        ...band.rocks.filter((target) => !target.clump).map((target) => target.kind),
        ...band.moving.map((target) => target.kind),
        ...band.enemies.map((target) => target.kind),
      ]);
      for (const kind of kinds) {
        const name = `${galaxy}:${index}:${kind}`;
        const test = KNOWN_FAILURES[kind]?.includes(`${galaxy}:${index}`) ? it.fails : it;
        test(name, () => {
          const result = bandAcceptance(galaxy, index).kinds[kind];
          expect(result, `${name} was never requested`).toBeDefined();
          expect(accepted(result!), JSON.stringify(result)).toBe(true);
        });
      }
    });
    // Clumps fill some areas and skip others, and clump rocks without room spill into the
    // scattered layer, so ordinary slot rocks pass on each fixed seed's galaxy-wide total.
    const slotTest = SLOT_KNOWN_FAILURES.includes(galaxy) ? it.fails : it;
    slotTest(`${galaxy}:ordinary slot rocks over the galaxy, per seed`, () => {
      const kinds = rules.bands.map((_, index) => bandAcceptance(galaxy, index).kinds);
      const total = (kind: string, seed: number, field: "delivered" | "requested") =>
        kinds.reduce((sum, band) => sum + (band[kind]?.seeds[seed]?.[field] ?? 0), 0);
      const shares = ACCEPTANCE_SEEDS.map((seed) => {
        const requested = total("rock", seed, "requested") + total(CLUMP_KIND, seed, "requested");
        const delivered = ["rock", CLUMP_KIND, SPILL_KIND].reduce(
          (sum, kind) => sum + total(kind, seed, "delivered"),
          0,
        );
        expect(requested, `seed ${seed}`).toBeGreaterThan(0);
        return delivered / requested;
      });
      const passing = shares.filter((share) => share >= ACCEPTANCE.deliveredShare).length;
      expect(passing, JSON.stringify(shares)).toBeGreaterThanOrEqual(
        ACCEPTANCE.areaShare * ACCEPTANCE_SEEDS.length,
      );
    });
    // Every clump rock without room is requested again in the scattered layer.
    it(`${galaxy}:spilled clump rocks over the galaxy`, () => {
      const kinds = rules.bands.map((_, index) => bandAcceptance(galaxy, index).kinds);
      const sum = (kind: string, field: "delivered" | "requested") =>
        kinds.reduce((total, band) => total + (band[kind]?.[field] ?? 0), 0);
      const dropped = kinds.reduce(
        (total, band) =>
          total + Object.values(band[CLUMP_KIND]?.drops ?? {}).reduce((a, b) => a + b, 0),
        0,
      );
      const spilled = {
        delivered: sum(SPILL_KIND, "delivered"),
        requested: sum(SPILL_KIND, "requested"),
      };
      expect(spilled.requested, JSON.stringify(spilled)).toBe(dropped);
      expect(spilled.delivered, JSON.stringify(spilled)).toBeGreaterThan(0);
    });
  }
});
