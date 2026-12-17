import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { capitalEscortKinds, enemyDefinition } from "../data/enemyCatalog.ts";
import { spacingRadius } from "../data/enemySpacing.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import {
  HOSTILE_LOCAL_ALLOWANCE,
  SPAWNER_POLICIES,
  SPAWNER_REGIONS,
} from "../data/spawnerCatalog.ts";
import { SPAWN_BLEND_WIDTH, SPAWN_TARGETS } from "../data/spawnTargets.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { hit } from "./flight/hitResolution.ts";
import { stepFlight, useEncounterRandom } from "./flight/index.ts";
import { GameModel } from "./game/index.ts";
import { encounterOf, escortPackId } from "./geography.ts";
import { planRegion, type SpawnPlacement, type SpawnRules } from "./spawn/planner/index.ts";
import { spawnRules } from "./spawn/targets/index.ts";
import { wrappedDistance } from "./world/index.ts";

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
/** A later galaxy's roster, the same in every region. */
const everywhere = (ranges: Ranges): readonly Ranges[] => [ranges, ranges, ranges];
const RANGES: Readonly<Record<GalaxyNumber, readonly Ranges[]>> = {
  1: [
    { fighter: [1, 2], swarm: [1, 3] },
    { fighter: [1, 3], swarm: [1, 3] },
    { fighter: [2, 3], swarm: [1, 3] },
  ],
  2: everywhere({
    capital: [1, 1],
    fighter: [2, 4],
    frigate: [1, 2],
    interceptor: [1, 3],
    retaliator: [2, 3],
    swarm: [2, 4],
  }),
  3: everywhere({
    fighter: [2, 3],
    frigate: [1, 1],
    retaliator: [1, 1],
    swarm: [2, 3],
  }),
  4: everywhere({
    capital: [1, 1],
    fighter: [2, 4],
    frigate: [1, 1],
    interceptor: [1, 1],
    retaliator: [1, 2],
    swarm: [2, 3],
  }),
  5: everywhere({
    capital: [1, 1],
    fighter: [2, 4],
    frigate: [1, 1],
    interceptor: [1, 2],
    retaliator: [1, 3],
    swarm: [2, 4],
  }),
  6: everywhere({
    capital: [1, 2],
    fighter: [2, 4],
    frigate: [1, 2],
    interceptor: [2, 3],
    swarm: [3, 4],
  }),
};
const FLEXIBLE = ["fighter", "interceptor", "retaliator", "swarm"];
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
  it("sets each galaxy's budget and archetype limit by region", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const stages = SPAWNER_POLICIES[galaxy].stages;
      expect(
        stages.map(({ localCap }) => localCap),
        `${galaxy}`,
      ).toEqual(BUDGETS[galaxy]);
      expect(stages.map(({ maxNearbyArchetypes }) => maxNearbyArchetypes)).toEqual(
        Array(3).fill(ARCHETYPE_LIMITS[galaxy]),
      );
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

  it("flies no ambient interceptor or retaliator in any Sunflower region", () => {
    for (const [region, stage] of SPAWNER_POLICIES[SUNFLOWER].stages.entries()) {
      const kinds = spawnRules(SUNFLOWER).bands[region]!.enemies.map(({ kind }) => kind);
      for (const archetype of ["interceptor", "retaliator"]) {
        expect(stage.roster.some((entry) => entry.archetype === archetype)).toBe(false);
        expect(kinds).not.toContain(archetype);
      }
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
    expect(SPAWN_TARGETS[SUNFLOWER].map(({ enemies }) => enemies.retaliator)).toEqual([0, 0, 0]);
    expect(SPAWN_TARGETS[WHIRLPOOL].map(({ enemies }) => enemies.interceptor)).toEqual([0, 0, 0]);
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

  it("draws swarm, fighter, interceptor and retaliator sizes over their ranges, shrinking to the budget", () => {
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
              expect(["interceptor", "retaliator"]).not.toContain(kind);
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

  it("shares one roster-sized escort complement across solo capitals and pairs", () => {
    for (const galaxy of [NEEDLE, ANDROMEDA, CARTWHEEL, PHANTOM] as const) {
      const options = capitalEscortKinds(galaxy);
      const bands = spawnRules(galaxy).bands;
      for (const band of bands) {
        const capital = band.enemies.find(({ kind }) => kind === "capital")!;
        expect(capital.escorts).toMatchObject(
          options.map(({ archetype, groupSize, weight }) => ({ archetype, groupSize, weight })),
        );
      }
      const kinds = new Set<string>();
      const sizes = new Set<number>();
      for (let seed = 1; seed <= 3; seed++) {
        const groups = plannedGroups(galaxy, 2, seed, "capital");
        expect(groups).toEqual(plannedGroups(galaxy, 2, seed, "capital"));
        for (const group of groups) {
          const escorts = group.filter(({ leader }) => leader !== undefined);
          const kind = escorts[0]!.archetype!;
          const option = options.find(({ archetype }) => archetype === kind)!;
          expect(escorts.every(({ archetype }) => archetype === kind)).toBe(true);
          expect(escorts.length).toBeGreaterThanOrEqual(option.groupSize[0]);
          expect(escorts.length).toBeLessThanOrEqual(option.groupSize[1]);
          kinds.add(kind);
          sizes.add(leadersOf(group).length);
        }
      }
      expect([...kinds].sort()).toEqual(["fighter", "interceptor", "swarm"]);
      expect([...sizes].sort()).toEqual(galaxy === PHANTOM ? [1, 2] : [1]);
    }
  });

  it.each(["capital", "frigate"])(
    "clears both Phantom %s hulls and their shared escorts",
    (kind) => {
      const { gap } = spawnRules(PHANTOM);
      let pairs = 0;
      for (const region of [0, 1, 2]) {
        for (let seed = 0; seed < 6; seed++) {
          for (const group of plannedGroups(PHANTOM, region, seed, kind)) {
            if (leadersOf(group).length !== 2) {
              continue;
            }
            for (const [index, a] of group.entries()) {
              for (const b of group.slice(index + 1)) {
                expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(
                  a.radius + b.radius + gap - 1e-9,
                );
              }
            }
            pairs++;
          }
        }
      }
      expect(pairs).toBeGreaterThan(0);
    },
  );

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
          const groups = new Map<string, number>();
          leaders.forEach(({ group }) => groups.set(group!, (groups.get(group!) ?? 0) + 1));
          for (const group of groups.keys()) {
            const escorts = placements.filter(
              (placement) => placement.group === group && placement.leader,
            );
            expect(escorts.length).toBeGreaterThanOrEqual(fighters[0]);
            expect(escorts.length).toBeLessThanOrEqual(fighters[1]);
          }
          pairs += [...groups.values()].filter((size) => size === 2).length;
        }
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });

  it("draws each ambient frigate group's escorts within the fighter range, spread evenly and uncounted", () => {
    // Whirlpool's inner budget of 3 admits a frigate with three escorts only because they take
    // no slot.
    for (const galaxy of [CARTWHEEL, WHIRLPOOL, NEEDLE, ANDROMEDA, PHANTOM] as const) {
      const [least, most] = RANGES[galaxy][0]!.fighter!;
      const counts = new Set<number>();
      for (let seed = 1; seed <= 3; seed++) {
        for (const group of plannedGroups(galaxy, 0, seed, "frigate")) {
          const leaders = leadersOf(group);
          const x = (leaders[0]!.x + leaders.at(-1)!.x) / 2;
          const y = leaders[0]!.y;
          const escorts = group.filter(({ leader }) => leader !== undefined);
          expect(escorts.every(({ archetype }) => archetype === "fighter")).toBe(true);
          counts.add(escorts.length);
          const angles = escorts
            .map((escort) => Math.atan2(escort.y - y, escort.x - x))
            .sort((a, b) => a - b);
          angles.slice(1).forEach((angle, index) => {
            expect(angle - angles[index]!).toBeCloseTo((2 * Math.PI) / escorts.length);
          });
        }
      }
      expect([...counts].sort(), `${galaxy}`).toEqual(
        Array.from({ length: most - least + 1 }, (_, index) => least + index),
      );
    }
  });
});

it("continues a live Phantom capital pair and its shared escorts through one heavy's death", () => {
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, PHANTOM] });
  model.state.progress[PHANTOM].opened = true;
  model.startGalaxy(PHANTOM);
  const flight = model.state.flight!;

  let pack: string | undefined;
  for (let visit = 0; visit < 18 && !pack; visit++) {
    // Centre the first eligible cell, occupy it, then select the last roster entry and a pair.
    const draws = [0.5, 0.5, 0, 0.999999, 0.999999, 0.5];
    useEncounterRandom(flight, () => draws.shift() ?? 0.999999);
    flight.player = { x: 12000 + (visit % 9) * 3800, y: (Math.floor(visit / 9) - 2) * 8200 };
    stepFlight(CONTENT, 1e-6, idle, flight);
    pack =
      Object.values(flight.encounterCells ?? {}).find(
        (id) =>
          id &&
          flight.objects.filter(
            ({ enemy }) => enemy?.packId === id && enemy.archetype === "capital",
          ).length === 2,
      ) ?? undefined;
  }
  expect(pack).toBeDefined();
  const members = (state: typeof flight) =>
    state.objects.filter(
      ({ enemy, hp }) => hp > 0 && enemy?.packId && encounterOf(enemy.packId) === pack,
    );
  const pair = members(flight);
  const escorts = pair.filter(({ enemy }) => enemy!.packId === escortPackId(pack!));
  const kind = escorts[0]!.enemy!.archetype;
  const [least, most] = RANGES[PHANTOM][0]![kind]!;
  expect(escorts.length).toBeGreaterThanOrEqual(least);
  expect(escorts.length).toBeLessThanOrEqual(most);
  for (const { enemy } of escorts) {
    expect(enemy).toMatchObject({ archetype: kind, hp: enemyDefinition(PHANTOM, kind).hp });
  }
  for (const [index, a] of pair.entries()) {
    for (const b of pair.slice(index + 1)) {
      const position = ROUTE_POSITION[PHANTOM];
      const clearance =
        spacingRadius(position, a.enemy!) +
        spacingRadius(position, b.enemy!) +
        spawnRules(PHANTOM).gap;
      expect(wrappedDistance(flight.topology!.side, a, b)).toBeGreaterThanOrEqual(
        clearance - 0.001,
      );
    }
  }

  const continued = (source: GameModel) => {
    const restored = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, source.save());
    restored.continueGame();
    useEncounterRandom(restored.state.flight!, () => 0.999999);
    return restored;
  };
  const resumed = continued(model);
  const resumedFlight = resumed.state.flight!;
  expect(members(resumedFlight)).toEqual(pair);
  expect(resumedFlight.encounterCells).toEqual(flight.encounterCells);
  const deadId = escorts[0]!.enemy!.escortOf;
  const doomed = members(resumedFlight).find(({ id }) => id === deadId)!;
  const survivor = pair.find(({ enemy, id }) => enemy!.packId === pack && id !== deadId)!;
  const events: Parameters<typeof hit>[5] = [];
  hit(CONTENT, 999, null, doomed, resumedFlight, events);
  expect(events).toContainEqual({ id: deadId, type: "enemyDestroyed" });
  stepFlight(CONTENT, 1e-6, idle, resumedFlight);
  const afterDeath = continued(resumed).state.flight!;
  stepFlight(CONTENT, 1e-6, idle, afterDeath);
  expect(members(afterDeath).map(({ id }) => id)).toEqual(
    pair.map(({ id }) => id).filter((id) => id !== deadId),
  );
  expect(
    members(afterDeath)
      .filter(({ enemy }) => enemy!.escortOf === survivor.id)
      .map(({ id }) => id),
  ).toEqual(escorts.map(({ id }) => id));
  expect(afterDeath.combat!.initialPackSizes[escortPackId(pack!)]).toBe(escorts.length);
});
