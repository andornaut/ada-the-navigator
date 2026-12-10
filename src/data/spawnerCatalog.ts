import { randomInt } from "@andornaut/game-kit/runtime/random";

import { type EncounterEntry, encounterTable } from "./enemyCatalog.ts";
import { enemyRandom } from "./enemyRandom.ts";
import type { GalaxyNumber } from "./types.ts";

export interface SpawnerStage {
  /** Escorts guarding each ambient capital, all one small-craft kind (ambientCapitalEscortKind). */
  capitalEscorts: number;
  /** Galactic-center distance at which this discrete region begins, in world units. */
  centerDistance: number;
  localCap: number;
  maxNearbyArchetypes: number;
  roster: readonly EncounterEntry[];
}

export interface SpawnerPolicy {
  localRadius: number;
  memberSpacing: number;
  maxNearbyCapitals: number;
  stages: readonly SpawnerStage[];
}

/**
 * Combat region starts by galactic-center distance (gameplay/ships.md "Ambient admission"). The
 * charting circle (CHARTING_RADIUS) and station placement radii are separate values.
 */
export const SPAWNER_REGIONS = {
  centerDistances: [0, 15000, 35000],
  transitionWidth: 2000,
} as const;
/** One nonstacking local allowance around a capital or an explicitly hostile station. */
export const HOSTILE_LOCAL_ALLOWANCE = 2;

/** An inner, middle and outer region value (gameplay/ships.md "Ambient admission"). */
type ByRegion = readonly [inner: number, middle: number, outer: number];

const sunflower: SpawnerPolicy = {
  localRadius: 900,
  maxNearbyCapitals: 1,
  memberSpacing: 120,
  stages: [
    {
      capitalEscorts: 0,
      centerDistance: SPAWNER_REGIONS.centerDistances[0],
      localCap: 2,
      maxNearbyArchetypes: 2,
      roster: [
        { archetype: "swarm", groupSize: [1, 2], weight: 0.55 },
        { archetype: "fighter", groupSize: [1, 2], weight: 0.45 },
      ],
    },
    {
      capitalEscorts: 0,
      centerDistance: SPAWNER_REGIONS.centerDistances[1],
      localCap: 3,
      maxNearbyArchetypes: 2,
      roster: [
        { archetype: "swarm", groupSize: [1, 3], weight: 0.45 },
        { archetype: "fighter", groupSize: [1, 3], weight: 0.4 },
        { archetype: "retaliator", groupSize: [1, 1], weight: 0.15 },
      ],
    },
    {
      capitalEscorts: 0,
      centerDistance: SPAWNER_REGIONS.centerDistances[2],
      localCap: 4,
      maxNearbyArchetypes: 2,
      roster: [
        { archetype: "swarm", groupSize: [2, 3], weight: 0.4 },
        { archetype: "fighter", groupSize: [2, 3], weight: 0.35 },
        { archetype: "retaliator", groupSize: [1, 1], weight: 0.15 },
      ],
    },
  ],
};

/** A later galaxy's regions: its whole roster in every region, with each region's limits. */
function laterStages(
  galaxy: GalaxyNumber,
  maxNearbyArchetypes: number,
  localCaps: ByRegion,
  capitalEscorts: ByRegion = [0, 0, 0],
): readonly SpawnerStage[] {
  const roster = encounterTable(galaxy);
  return SPAWNER_REGIONS.centerDistances.map((centerDistance, index) => ({
    capitalEscorts: capitalEscorts[index]!,
    centerDistance,
    localCap: localCaps[index]!,
    maxNearbyArchetypes,
    roster,
  }));
}

/**
 * Explicit ambient budgets by galaxy; encounter frequency remains independently configured.
 * Phantom's capital count admits its capital pairs.
 */
export const SPAWNER_POLICIES: Readonly<Record<GalaxyNumber, SpawnerPolicy>> = {
  1: sunflower,
  // Cartwheel
  2: {
    localRadius: 900,
    maxNearbyCapitals: 1,
    memberSpacing: 100,
    stages: laterStages(2, 4, [5, 6, 7], [3, 4, 4]),
  },
  // Whirlpool
  3: {
    localRadius: 900,
    maxNearbyCapitals: 1,
    memberSpacing: 110,
    stages: laterStages(3, 2, [3, 4, 5]),
  },
  // Needle
  4: {
    localRadius: 900,
    maxNearbyCapitals: 1,
    memberSpacing: 110,
    stages: laterStages(4, 3, [4, 5, 6], [2, 3, 3]),
  },
  // Andromeda
  5: {
    localRadius: 900,
    maxNearbyCapitals: 1,
    memberSpacing: 100,
    stages: laterStages(5, 3, [5, 6, 7], [2, 3, 3]),
  },
  // Phantom
  6: {
    localRadius: 900,
    maxNearbyCapitals: 2,
    memberSpacing: 100,
    stages: laterStages(6, 4, [6, 7, 8], [3, 4, 4]),
  },
};

/** Discrete numeric budgets with composition weights blended across centered transition bands. */
export function spawnerStageAtDistance(policy: SpawnerPolicy, distance: number): SpawnerStage {
  const active =
    policy.stages.findLast((stage) => distance >= stage.centerDistance) ?? policy.stages[0]!;
  const half = SPAWNER_REGIONS.transitionWidth / 2;
  for (let index = 1; index < policy.stages.length; index++) {
    const upper = policy.stages[index]!;
    const lower = policy.stages[index - 1]!;
    const start = upper.centerDistance - half;
    if (distance <= start || distance >= upper.centerDistance + half) {
      continue;
    }
    const mix = (distance - start) / SPAWNER_REGIONS.transitionWidth;
    const types = new Set([...lower.roster, ...upper.roster].map(({ archetype }) => archetype));
    const roster = [...types].flatMap((archetype) => {
      const from = lower.roster.find((entry) => entry.archetype === archetype);
      const to = upper.roster.find((entry) => entry.archetype === archetype);
      const weight = (from?.weight ?? 0) * (1 - mix) + (to?.weight ?? 0) * mix;
      const entry = active.roster.find((entry) => entry.archetype === archetype) ?? from ?? to!;
      return weight > 0 ? [{ ...entry, weight }] : [];
    });
    return { ...active, roster };
  }
  return active;
}

/** The numeric argument is center distance, independent of fresh exploration or lifetime state. */
export function spawnerStage(galaxy: GalaxyNumber, centerDistance: number): SpawnerStage {
  return spawnerStageAtDistance(SPAWNER_POLICIES[galaxy], centerDistance);
}

/**
 * The roster kind whose group range numbers each formation's escorts (gameplay/ships.md "Escort
 * counts"): a frigate's fighters, a required guard's support included, a hostile station's swarm
 * defenders and a platform's swarm drones.
 */
export const ESCORT_KINDS = {
  frigate: "fighter",
  hostileStation: "swarm",
  platform: "swarm",
} as const;
export type EscortLeader = keyof typeof ESCORT_KINDS;

/** A formation's inclusive escort count range: its escort kind's roster group range in the stage. */
export function escortRange(stage: SpawnerStage, leader: EscortLeader): readonly [number, number] {
  const kind = ESCORT_KINDS[leader];
  const entry = stage.roster.find(({ archetype }) => archetype === kind);
  if (!entry) {
    throw new RangeError(`No ${kind} roster entry`);
  }
  return entry.groupSize;
}

/**
 * A formation's escort count: a stable draw keyed on its id within its escort range at its
 * galactic-center distance, so a reload draws the same count.
 */
export function escortCount(
  galaxy: GalaxyNumber,
  leader: EscortLeader,
  centerDistance: number,
  formationId: string,
): number {
  const [least, most] = escortRange(spawnerStage(galaxy, centerDistance), leader);
  return randomInt(enemyRandom(`escorts:${formationId}`), least, most + 1);
}
