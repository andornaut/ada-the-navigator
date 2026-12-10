import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import {
  ambientCapitalEscortKind,
  capitalEscortKinds,
  encounterTable,
  enemyDefinition,
} from "../data/enemyCatalog.ts";
import { AMBIENT_PACK_PREFIX } from "../data/enemyIdentity.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import {
  HOSTILE_LOCAL_ALLOWANCE,
  SPAWNER_POLICIES,
  SPAWNER_REGIONS,
} from "../data/spawnerCatalog.ts";
import { SPAWN_BLEND_WIDTH, SPAWN_TARGETS } from "../data/spawnTargets.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { newProgress } from "./progress.ts";
import { planRegion, type SpawnPlacement, type SpawnRules } from "./spawn/planner/index.ts";
import { CAPITAL_ESCORT_ARCHETYPE, spawnRules } from "./spawn/targets/index.ts";
import type { SpaceObject } from "./types.ts";

type Range = readonly [number, number];
type Ranges = Readonly<Record<string, Range>>;

// gameplay/ships.md "Ambient admission", the encounter table and each roster, keyed by galaxy
// number: 1 Sunflower, 2 Cartwheel, 3 Whirlpool, 4 Needle, 5 Andromeda and 6 Phantom.
const SUNFLOWER = 1,
  CARTWHEEL = 2,
  WHIRLPOOL = 3,
  NEEDLE = 4,
  ANDROMEDA = 5,
  PHANTOM = 6;
const BUDGETS: Readonly<Record<GalaxyNumber, readonly number[]>> = {
  1: [2, 3, 4],
  2: [5, 6, 7],
  3: [3, 4, 5],
  4: [4, 5, 6],
  5: [5, 6, 7],
  6: [6, 7, 8],
};
const ARCHETYPE_LIMITS: Readonly<Record<GalaxyNumber, number>> = {
  1: 2,
  2: 4,
  3: 2,
  4: 3,
  5: 3,
  6: 4,
};
const CAPITAL_ESCORTS: Readonly<Record<GalaxyNumber, readonly number[]>> = {
  1: [0, 0, 0],
  2: [3, 4, 4],
  3: [0, 0, 0],
  4: [2, 3, 3],
  5: [2, 3, 3],
  6: [3, 4, 4],
};
/** A later galaxy's roster, the same in every region. */
const everywhere = (ranges: Ranges): readonly Ranges[] => [ranges, ranges, ranges];
const RANGES: Readonly<Record<GalaxyNumber, readonly Ranges[]>> = {
  1: [
    { fighter: [1, 2], swarm: [1, 2] },
    { fighter: [1, 3], retaliator: [1, 1], swarm: [1, 3] },
    { fighter: [2, 3], retaliator: [1, 1], swarm: [2, 3] },
  ],
  2: everywhere({
    capital: [1, 1],
    fighter: [2, 4],
    frigate: [1, 2],
    interceptor: [2, 3],
    retaliator: [1, 1],
    swarm: [3, 5],
  }),
  3: everywhere({
    fighter: [2, 3],
    frigate: [1, 1],
    interceptor: [1, 2],
    retaliator: [1, 1],
    swarm: [2, 3],
  }),
  4: everywhere({
    capital: [1, 1],
    fighter: [2, 4],
    frigate: [1, 1],
    interceptor: [1, 3],
    retaliator: [1, 1],
    swarm: [2, 4],
  }),
  5: everywhere({
    capital: [1, 1],
    fighter: [2, 4],
    frigate: [1, 1],
    interceptor: [2, 3],
    retaliator: [1, 1],
    swarm: [3, 4],
  }),
  6: everywhere({
    capital: [1, 2],
    fighter: [2, 4],
    frigate: [1, 2],
    interceptor: [2, 4],
    swarm: [3, 5],
  }),
};
const FLEXIBLE = ["fighter", "interceptor", "swarm"];
const REGIONS = ["inner", "middle", "outer"] as const;

/** One region's enemy groups, planned on every lattice cell of a square of chunks. */
function plannedGroups(
  galaxy: GalaxyNumber,
  region: number,
  seed: number,
  only?: string,
): SpawnPlacement[][] {
  const rules = spawnRules(galaxy);
  const band = rules.bands[region]!;
  const enemies = band.enemies.filter((target) => only === undefined || target.kind === only);
  const single: SpawnRules = {
    ...rules,
    bands: [{ ...band, enemies, from: 0, moving: [], rocks: [] }],
    lattice: { ...rules.lattice!, occupancy: 1 },
  };
  const { placements } = planRegion(
    single,
    { encounter: seed, world: seed },
    { cell: { x: 0, y: 0 }, columns: 16, exclusions: [], rows: 16 },
  );
  const groups = new Map<string, SpawnPlacement[]>();
  for (const placement of placements) {
    if (placement.category === "enemy") {
      groups.set(placement.group!, [...(groups.get(placement.group!) ?? []), placement]);
    }
  }
  return [...groups.values()];
}

const leadersOf = (group: readonly SpawnPlacement[]) =>
  group.filter((placement) => placement.leader === undefined);

describe("enemy group limits (gameplay/ships.md Ambient admission)", () => {
  it("sets each galaxy's budget, archetype limit and capital escorts by region", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const stages = SPAWNER_POLICIES[galaxy].stages;
      expect(
        stages.map(({ localCap }) => localCap),
        `${galaxy}`,
      ).toEqual(BUDGETS[galaxy]);
      expect(stages.map(({ maxNearbyArchetypes }) => maxNearbyArchetypes)).toEqual(
        Array(3).fill(ARCHETYPE_LIMITS[galaxy]),
      );
      expect(stages.map(({ capitalEscorts }) => capitalEscorts)).toEqual(CAPITAL_ESCORTS[galaxy]);
      expect(SPAWNER_POLICIES[galaxy].maxNearbyCapitals).toBe(galaxy === PHANTOM ? 2 : 1);
      const bands = spawnRules(galaxy).bands;
      expect(bands.map(({ admission }) => admission)).toEqual(
        BUDGETS[galaxy].map((cap) => ({ archetypes: ARCHETYPE_LIMITS[galaxy], cap })),
      );
    }
  });

  it("uses each roster's exact group ranges in every region", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      SPAWNER_POLICIES[galaxy].stages.forEach((stage, region) => {
        expect(
          Object.fromEntries(
            stage.roster.map(({ archetype, groupSize }) => [archetype, groupSize]),
          ),
          `${galaxy} ${REGIONS[region]}`,
        ).toEqual(RANGES[galaxy][region]);
      });
    }
  });

  it("flies no ambient interceptor in any Sunflower region", () => {
    for (const [region, stage] of SPAWNER_POLICIES[SUNFLOWER].stages.entries()) {
      expect(stage.roster.some(({ archetype }) => archetype === "interceptor")).toBe(false);
      expect(spawnRules(SUNFLOWER).bands[region]!.enemies.map(({ kind }) => kind)).not.toContain(
        "interceptor",
      );
    }
  });

  it("puts ambient capitals on every region's roster from Needle on", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const capitals = SPAWNER_POLICIES[galaxy].stages.map((stage) =>
        stage.roster.some(({ archetype }) => archetype === "capital"),
      );
      const expected = galaxy !== SUNFLOWER && galaxy !== WHIRLPOOL;
      expect(capitals, `${galaxy}`).toEqual([expected, expected, expected]);
    }
  });

  it("starts the middle region at 15000 and the outer at 35000, blending across 2000", () => {
    expect(SPAWNER_REGIONS.centerDistances).toEqual([0, 15000, 35000]);
    expect(SPAWNER_REGIONS.transitionWidth).toBe(2000);
    expect(SPAWN_BLEND_WIDTH).toBe(2000);
    for (const galaxy of GALAXY_NUMBERS) {
      const rules = spawnRules(galaxy);
      expect(rules.bands.map(({ from }) => from)).toEqual([0, 15000, 35000]);
      expect(rules.blend).toBe(2000);
    }
    // The charting circle stays its own value inside the middle region.
    expect(CHARTING_RADIUS).toBe(25000);
  });

  it("gives ambient capitals one density in every region from Needle on", () => {
    const capital = { 1: 0, 2: 0.012, 3: 0, 4: 0.006, 5: 0.007, 6: 0.017 } as const;
    for (const galaxy of GALAXY_NUMBERS) {
      expect(
        SPAWN_TARGETS[galaxy].map(({ enemies }) => enemies.capital),
        `${galaxy}`,
      ).toEqual(Array(3).fill(capital[galaxy]));
    }
    expect(SPAWN_TARGETS[SUNFLOWER].map(({ enemies }) => enemies.interceptor)).toEqual([0, 0, 0]);
  });

  it("places ambient capitals in the inner region from Needle on", () => {
    for (const galaxy of [NEEDLE, ANDROMEDA, CARTWHEEL, PHANTOM] as const) {
      const capitals = [0, 1, 2, 3].flatMap((seed) =>
        plannedGroups(galaxy, 0, seed, "capital").flatMap(leadersOf),
      );
      expect(capitals.length, `${galaxy}`).toBeGreaterThan(0);
      for (const leader of capitals) {
        expect(leader.archetype).toBe("capital");
      }
    }
  });

  it("draws swarm, fighter and interceptor sizes over their ranges, shrinking to the budget", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      spawnRules(galaxy).bands.forEach((band, region) => {
        for (const target of band.enemies) {
          const range = RANGES[galaxy][region]![target.kind]!;
          if (FLEXIBLE.includes(target.kind)) {
            expect(target.groupSize, `${galaxy} ${region} ${target.kind}`).toEqual(range);
            expect(target.smallest).toBe(range[0]);
          } else {
            // Other groups stay whole: only the sizes that fit are drawn.
            expect(target.smallest).toBeUndefined();
            expect(target.groupSize[0]).toBe(range[0]);
            expect(target.groupSize[1]).toBeLessThanOrEqual(range[1]);
          }
        }
      });
    }
  });

  it("never places a group above its budget or archetype limit, or below its range minimum", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      for (const region of [0, 1, 2]) {
        const budget = BUDGETS[galaxy][region]!;
        const sizes = new Map<string, Set<number>>();
        let groups = 0;
        for (let seed = 1; seed <= 6; seed++) {
          for (const group of plannedGroups(galaxy, region, seed)) {
            const leaders = leadersOf(group);
            const kind = leaders[0]!.archetype!;
            const capital = kind === "capital";
            const label = `${galaxy} ${REGIONS[region]} ${kind}`;
            // Escorts take neither a budget slot nor an archetype.
            expect(leaders.length, label).toBeLessThanOrEqual(
              budget + (capital ? HOSTILE_LOCAL_ALLOWANCE : 0),
            );
            expect(new Set(leaders.map(({ archetype }) => archetype)).size).toBeLessThanOrEqual(
              ARCHETYPE_LIMITS[galaxy],
            );
            const [least, most] = RANGES[galaxy][region]![kind]!;
            expect(leaders.length, label).toBeGreaterThanOrEqual(least);
            expect(leaders.length, label).toBeLessThanOrEqual(most);
            if (galaxy === SUNFLOWER) {
              expect(kind).not.toBe("interceptor");
            }
            sizes.set(kind, (sizes.get(kind) ?? new Set()).add(leaders.length));
            groups++;
          }
        }
        expect(groups, `${galaxy} ${REGIONS[region]}`).toBeGreaterThan(20);
        // Flexible groups take every size from the range minimum to the largest that fits.
        for (const kind of FLEXIBLE) {
          const range = RANGES[galaxy][region]![kind];
          if (!range || !sizes.has(kind)) {
            continue;
          }
          const largest = Math.min(range[1], budget);
          expect([...sizes.get(kind)!].sort(), `${galaxy} ${REGIONS[region]} ${kind}`).toEqual(
            Array.from({ length: largest - range[0] + 1 }, (_, index) => range[0] + index),
          );
        }
      }
    }
  });

  it("never places more than two local enemies in Sunflower's inner region", () => {
    let groups = 0;
    for (let seed = 1; seed <= 40; seed++) {
      for (const group of plannedGroups(SUNFLOWER, 0, seed)) {
        expect(group.length).toBeLessThanOrEqual(2);
        groups++;
      }
    }
    expect(groups).toBeGreaterThanOrEqual(1000);
  });

  it("stations each capital's own escorts, and draws Phantom's capitals solo or as a pair", () => {
    for (const galaxy of [NEEDLE, ANDROMEDA, CARTWHEEL, PHANTOM] as const) {
      spawnRules(galaxy).bands.forEach((band, region) => {
        const capital = band.enemies.find(({ kind }) => kind === "capital");
        if (!capital) {
          return;
        }
        expect(capital.groupSize, `${galaxy} ${REGIONS[region]}`).toEqual(
          RANGES[galaxy][region]!.capital,
        );
        expect(capital.escorts).toMatchObject({
          archetype: CAPITAL_ESCORT_ARCHETYPE,
          perLeader: [CAPITAL_ESCORTS[galaxy][region], CAPITAL_ESCORTS[galaxy][region]],
        });
      });
      for (let seed = 1; seed <= 2; seed++) {
        for (const group of plannedGroups(galaxy, 2, seed, "capital")) {
          const capitals = leadersOf(group);
          expect(capitals.length).toBeLessThanOrEqual(RANGES[galaxy][2]!.capital![1]);
          for (const capital of capitals) {
            const own = group.filter(({ leader }) => leader === capital.id);
            expect(own).toHaveLength(CAPITAL_ESCORTS[galaxy][2]!);
            expect(own.every(({ archetype }) => archetype === CAPITAL_ESCORT_ARCHETYPE)).toBe(true);
          }
        }
      }
    }
  });

  it("spaces a capital or frigate pair so each escort ring keeps the gap from the other leader and its ring", () => {
    const { gap } = spawnRules(PHANTOM);
    const distance = (a: SpawnPlacement, b: SpawnPlacement) => Math.hypot(a.x - b.x, a.y - b.y);
    let pairs = 0;
    for (const [region, kind] of [0, 1, 2].flatMap((index) =>
      (["capital", "frigate"] as const).map((leader) => [index, leader] as const),
    )) {
      for (let seed = 0; seed < 6; seed++) {
        for (const group of plannedGroups(PHANTOM, region, seed, kind)) {
          const [first, second] = leadersOf(group);
          if (!second) {
            continue;
          }
          const side = (leader: SpawnPlacement) =>
            group.filter(({ id, leader: own }) => id === leader.id || own === leader.id);
          for (const a of side(first!)) {
            for (const b of side(second)) {
              expect(distance(a, b), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(
                a.radius + b.radius + gap - 1e-9,
              );
            }
          }
          pairs++;
        }
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });

  it("places every frigate pair whole, beside the region's rocks, with its drawn escorts", () => {
    let pairs = 0;
    for (const galaxy of [CARTWHEEL, PHANTOM] as const) {
      const rules = spawnRules(galaxy);
      for (const [region, band] of rules.bands.entries()) {
        if (!band.enemies.some(({ kind }) => kind === "frigate")) {
          continue;
        }
        const fighters = RANGES[galaxy][region]!.fighter!;
        for (let seed = 1; seed <= 4; seed++) {
          const { placements, report } = planRegion(
            { ...rules, bands: [{ ...band, from: 0 }] },
            { encounter: seed, world: seed },
            { cell: { x: 0, y: 0 }, columns: 12, exclusions: [], rows: 12 },
          );
          // Neither frigate of a pair, nor any drawn escort, is dropped to make room.
          expect(report.kinds.frigate?.dropped ?? 0, `${galaxy} ${region} ${seed}`).toBe(0);
          const leaders = placements.filter(
            ({ kind, leader }) => kind === "frigate" && leader === undefined,
          );
          for (const frigate of leaders) {
            const escorts = placements.filter(({ leader }) => leader === frigate.id).length;
            expect(escorts).toBeGreaterThanOrEqual(fighters[0]);
            expect(escorts).toBeLessThanOrEqual(fighters[1]);
          }
          const groups = new Map<string, number>();
          leaders.forEach(({ group }) => groups.set(group!, (groups.get(group!) ?? 0) + 1));
          pairs += [...groups.values()].filter((size) => size === 2).length;
        }
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });

  it("draws each ambient frigate's fighter escorts within the fighter range, spread evenly and uncounted", () => {
    // Whirlpool's inner budget of 3 admits a frigate with three escorts only because they take
    // no slot.
    for (const galaxy of [CARTWHEEL, WHIRLPOOL, NEEDLE, ANDROMEDA, PHANTOM] as const) {
      const [least, most] = RANGES[galaxy][0]!.fighter!;
      const counts = new Set<number>();
      for (let seed = 1; seed <= 3; seed++) {
        for (const group of plannedGroups(galaxy, 0, seed, "frigate")) {
          for (const frigate of leadersOf(group)) {
            const own = group.filter(({ leader }) => leader === frigate.id);
            expect(own.every(({ archetype }) => archetype === "fighter")).toBe(true);
            counts.add(own.length);
            const angles = own
              .map(({ x, y }) => Math.atan2(y - frigate.y, x - frigate.x))
              .sort((a, b) => a - b);
            angles.slice(1).forEach((angle, index) => {
              expect(angle - angles[index]!).toBeCloseTo((2 * Math.PI) / own.length);
            });
          }
        }
      }
      expect([...counts].sort(), `${galaxy}`).toEqual(
        Array.from({ length: most - least + 1 }, (_, index) => least + index),
      );
    }
  });
});

describe("ambient capital escort kinds (gameplay/ships.md Ambient admission)", () => {
  const capitalId = (index: number) => `${AMBIENT_PACK_PREFIX}${index},0#1:0`;

  it("draws one stable kind per capital from its roster's small craft by weight", () => {
    for (const galaxy of [NEEDLE, ANDROMEDA, CARTWHEEL, PHANTOM] as const) {
      const kinds = capitalEscortKinds(galaxy);
      const total = kinds.reduce((sum, { weight }) => sum + weight, 0);
      const drawn = new Map<string, number>();
      const draws = 6000;
      for (let index = 0; index < draws; index++) {
        const kind = ambientCapitalEscortKind(galaxy, capitalId(index));
        expect(ambientCapitalEscortKind(galaxy, capitalId(index))).toBe(kind);
        drawn.set(kind, (drawn.get(kind) ?? 0) + 1);
      }
      expect([...drawn.keys()].sort()).toEqual(kinds.map(({ archetype }) => archetype).sort());
      for (const { archetype, weight } of kinds) {
        expect(drawn.get(archetype)! / draws, `${galaxy} ${archetype}`).toBeCloseTo(
          weight / total,
          1,
        );
      }
    }
  });

  it("never escorts a capital with retaliators, though most rosters carry them", () => {
    for (const galaxy of [NEEDLE, ANDROMEDA, CARTWHEEL, PHANTOM] as const) {
      const kinds = capitalEscortKinds(galaxy).map(({ archetype }) => archetype);
      expect(kinds).not.toContain("retaliator");
      expect(kinds.every((kind) => ["fighter", "interceptor", "swarm"].includes(kind))).toBe(true);
      for (let index = 0; index < 2000; index++) {
        expect(ambientCapitalEscortKind(galaxy, capitalId(index))).not.toBe("retaliator");
      }
    }
    expect(
      ([NEEDLE, ANDROMEDA, CARTWHEEL] as const).filter((galaxy) =>
        encounterTable(galaxy).some(({ archetype }) => archetype === "retaliator"),
      ).length,
    ).toBeGreaterThan(0);
  });

  it("escorts each generated capital with its own drawn kind, at that kind's hull HP", () => {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    let capitals = 0;
    for (let seed = 0; seed < 40 && capitals < 6; seed++) {
      const flight = createFlight(CONTENT, PHANTOM, seed, newProgress());
      flight.player = { x: 40000, y: 0 };
      stepFlight(CONTENT, 0.001, idle, flight);
      const ambient = flight.objects.filter(
        (object) =>
          object.enemy?.archetype === "capital" && object.enemy.packId?.startsWith("pack:"),
      );
      for (const capital of ambient) {
        const escorts: SpaceObject[] = flight.objects.filter(
          (object) => object.enemy?.escortOf === capital.id,
        );
        const kind = ambientCapitalEscortKind(PHANTOM, capital.id);
        expect(escorts).toHaveLength(CAPITAL_ESCORTS[PHANTOM][2]!);
        for (const escort of escorts) {
          expect(escort.enemy!.archetype).toBe(kind);
          expect(escort.enemy!.hp).toBe(enemyDefinition(PHANTOM, kind).hp);
        }
        capitals++;
      }
    }
    expect(capitals).toBeGreaterThan(0);
  });
});
