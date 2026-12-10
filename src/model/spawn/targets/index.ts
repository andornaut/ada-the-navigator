import { ASTEROID_ART, type AsteroidSize } from "../../../data/asteroidCatalog.ts";
import { ASTEROID_FIELDS } from "../../../data/chunkCatalog.ts";
import { CONTENT } from "../../../data/content.ts";
import { ECONOMY } from "../../../data/economy.ts";
import {
  capitalEscortKinds,
  encounterRate,
  enemyEncounterTuning,
  escortTuning,
} from "../../../data/enemyCatalog.ts";
import { classSpacingRadius, spacingRadius } from "../../../data/enemySpacing.ts";
import { byPosition, ROUTE_POSITION } from "../../../data/galaxies.ts";
import { ORE_FIELDS } from "../../../data/galaxyFeatures.ts";
import { LANDMARK_TUNING } from "../../../data/jobs.ts";
import { PROCEDURAL_POIS } from "../../../data/proceduralPois.ts";
import { HOSTILE_LOCAL_ALLOWANCE, SPAWNER_POLICIES } from "../../../data/spawnerCatalog.ts";
import {
  ENEMY_DENSITY_FACTORS,
  type EnemyGroupTargets,
  LATTICE_OCCUPANCY,
  MOVING_ROCKS,
  SLOT_ROCK_CLUMPS,
  SLOT_ROCK_COMPACT_FROM,
  SLOT_ROCKS_PER_AREA,
  SPAWN_AREA_CHUNKS,
  SPAWN_BLEND_WIDTH,
  SPAWN_TARGETS,
} from "../../../data/spawnTargets.ts";
import type { GalaxyNumber, Vec } from "../../../data/types.ts";
import { ASTEROID_SHAPES, galaxyCrystals, placementRadius } from "../../asteroids.ts";
import { worldCurrentsNear } from "../../currents.ts";
import { ambientPackId, packMemberId } from "../../geography.ts";
import { hostileStationSites } from "../../hostileStations/index.ts";
import { landmarkSites } from "../../landmarks.ts";
import { ORE_FIELD_CLEAR_RADIUS, worldOreFieldsNear } from "../../oreFields.ts";
import { spawnSalvagePoisNear } from "../../proceduralPois.ts";
import { worldStationsNear } from "../../stations/index.ts";
import { type WorldCellContext, wrappedDistance } from "../../world/index.ts";
import { SPAWN_GAP, worldFitsEncounter } from "../encounters/index.ts";
import {
  clumpDepth,
  enemyGroupReach,
  type EnemyTarget,
  type ExclusionZone,
  type SpawnBand,
  type SpawnRegion,
  type SpawnRules,
  type SpawnShape,
} from "../planner/index.ts";

const MOVING_KIND = "moving-rock";
const CLUMP_MEAN_COUNT =
  SLOT_ROCK_CLUMPS.counts.reduce((sum, count) => sum + count, 0) / SLOT_ROCK_CLUMPS.counts.length;
/**
 * Planner search effort by pass: candidate positions per slot or feature rock and anchors per
 * enemy group, each before the spawn is dropped.
 */
const PLACEMENT_TRIES = { enemies: 24, rocks: 48 } as const;
/** Region site kind that Cartwheel's claim jumpers gather beside. */
export const ORE_FIELD_SITE = "ore-field";

const tuning = CONTENT.tuning;
const flight = tuning.flight;

/** Shapes of the weighted sizes, each size's weight split evenly over its variants. */
function sized(sizes: Readonly<Partial<Record<AsteroidSize, number>>>): SpawnShape[] {
  const shapes = [...ASTEROID_SHAPES.values()];
  return shapes.flatMap((shape) => {
    const weight = sizes[shape.size] ?? 0;
    const variants = shapes.filter((other) => other.size === shape.size).length;
    return weight > 0
      ? [
          {
            id: shape.id,
            radius: placementRadius({ asteroid: shape.id, kind: "rock", radius: shape.radius }),
            size: shape.size,
            weight: weight / variants,
          },
        ]
      : [];
  });
}

/** Chunks between encounter lattice cells, as flight's encounter director spaces them. */
export function encounterLatticeSpacing(galaxy: GalaxyNumber): number {
  return (
    Math.max(3, Math.ceil(enemyEncounterTuning.quietDistance / tuning.chunkSize)) /
    Math.sqrt(encounterRate(galaxy))
  );
}

/** The kinds whose groups shrink to fit the local budget, never below their range minimum. */
const FLEXIBLE_KINDS: ReadonlySet<string> = new Set(["fighter", "interceptor", "swarm"]);
/**
 * The admission archetype of an ambient capital's escorts: one small-craft kind per capital,
 * drawn when the group is placed (ambientCapitalEscortKind).
 */
export const CAPITAL_ESCORT_ARCHETYPE = "capital-escort";

/**
 * One band's enemy targets: the table's group densities, with group shapes from the spawner
 * stage's roster. Swarm, fighter and interceptor groups draw a size within their range and shrink
 * to the largest size the local budget admits, never below the range minimum; other entries draw
 * uniformly over their sizes that fit empty space and stay whole. Each ambient capital takes the
 * region's escorts, which the budget does not count. Cartwheel's fighters gather beside ore fields
 * at the jumper share. Footprints, member spacing and escort rings follow each design's spacing
 * radius; a capital's escort ring fits the largest kind that may escort it, and a capital pair sits
 * far enough apart that the two escort rings keep the placement gap.
 */
function enemyTargets(
  galaxy: GalaxyNumber,
  stageIndex: number,
  densities: EnemyGroupTargets,
): EnemyTarget[] {
  const policy = SPAWNER_POLICIES[galaxy];
  const stage = policy.stages[stageIndex]!;
  const position = ROUTE_POSITION[galaxy];
  return stage.roster.flatMap((entry) => {
    const density = densities[entry.archetype as keyof EnemyGroupTargets] ?? 0;
    if (entry.weight <= 0 || density <= 0) {
      return [];
    }
    const flexible = FLEXIBLE_KINDS.has(entry.archetype);
    const counts: number[] = [];
    for (let count = entry.groupSize[0]; count <= entry.groupSize[1]; count++) {
      const escorts = entry.escorts && { ...entry.escorts, count: count * entry.escorts.count };
      const plan = { archetype: entry.archetype, count, ...(escorts ? { escorts } : {}) };
      if (worldFitsEncounter({}, policy, stage, position, [], { x: 0, y: 0 }, plan)) {
        counts.push(count);
      }
    }
    if (!counts.length || (flexible && counts[0] !== entry.groupSize[0])) {
      return [];
    }
    const hull = classSpacingRadius(position, entry.archetype);
    const escorts =
      entry.archetype === "capital" && stage.capitalEscorts > 0
        ? {
            archetype: CAPITAL_ESCORT_ARCHETYPE,
            perLeader: stage.capitalEscorts,
            radius: Math.max(
              ...capitalEscortKinds(galaxy).map(({ archetype }) =>
                classSpacingRadius(position, archetype),
              ),
            ),
          }
        : entry.escorts && {
            archetype: entry.escorts.archetype,
            perLeader: entry.escorts.count,
            radius: spacingRadius(position, { archetype: entry.escorts.archetype }),
          };
    const gathers = ORE_FIELDS.galaxies.includes(galaxy) && entry.archetype === "fighter";
    const target: EnemyTarget = {
      density: density / SPAWN_AREA_CHUNKS,
      ...(escorts
        ? {
            escorts: {
              archetype: escorts.archetype,
              kind: `${entry.archetype}-escort`,
              perLeader: escorts.perLeader,
              radius: escorts.radius,
              ring: hull + escortTuning.stationGap,
            },
            // A capital pair's escort rings keep clear of each other; other pairs, frigates
            // included, keep the member spacing.
            ...(entry.archetype === "capital" ? { escortsClear: true } : {}),
          }
        : {}),
      ...(gathers
        ? {
            gather: {
              distance: ORE_FIELDS.diameter / 2,
              reach: (encounterLatticeSpacing(galaxy) * tuning.chunkSize) / 2,
              share: ORE_FIELDS.jumperShare,
              site: ORE_FIELD_SITE,
            },
          }
        : {}),
      groupSize: flexible ? entry.groupSize : [counts[0]!, counts.at(-1)!],
      kind: entry.archetype,
      // Each member's ship id, and so its hull, follows from its pack's chunk and its index.
      memberRadius: (chunk, member) =>
        spacingRadius(position, {
          archetype: entry.archetype,
          id: packMemberId(ambientPackId(chunk), member),
        }),
      radius: hull,
      ...(flexible ? { smallest: entry.groupSize[0] } : {}),
      spacing: policy.memberSpacing,
      tries: PLACEMENT_TRIES.enemies,
    };
    return [target];
  });
}

/**
 * The spawn target catalog as planner rules (gameplay/rules.md "Spawn targets"): enemy groups
 * first, then feature and slot rocks, all ordinary asteroids, then moving rocks chosen from them.
 * Part of each chunk's slot request is scattered and the rest gathers in seeded clumps. Movers
 * take a flat share of admitted scattered and clumped slot rocks, at speeds set by size.
 * Large-only features and enemy groups follow the table. Enemy groups sit on the encounter
 * lattice, one seeded anchor per occupied cell with the kind drawn by the table's densities.
 * Groups keep the quiet distance over the root of the encounter rate apart. Salvage sites come
 * first. Densities count per open area and blend across the region
 * boundaries; budgets and archetype limits switch at the boundaries.
 */
export function spawnRules(galaxy: GalaxyNumber, worldSide?: number): SpawnRules {
  const field = byPosition(ASTEROID_FIELDS, galaxy);
  const policy = SPAWNER_POLICIES[galaxy];
  const slotsPerChunk = SLOT_ROCKS_PER_AREA[galaxy] / SPAWN_AREA_CHUNKS;
  const { scattered, sizes } = SLOT_ROCK_CLUMPS;
  const clumped = 1 - scattered;
  const scatteredSizes = {
    huge: ((field.slotSizes.huge ?? 0) - clumped * sizes.huge) / scattered,
    large: ((field.slotSizes.large ?? 0) - clumped * sizes.large) / scattered,
    medium: ((field.slotSizes.medium ?? 0) - clumped * sizes.medium) / scattered,
    small: ((field.slotSizes.small ?? 0) - clumped * sizes.small) / scattered,
  };
  const bands: SpawnBand[] = policy.stages.map((stage, index) => {
    const targets = SPAWN_TARGETS[galaxy][index]!;
    return {
      admission: { archetypes: stage.maxNearbyArchetypes, cap: stage.localCap },
      enemies: enemyTargets(galaxy, index, targets.enemies),
      from: stage.centerDistance,
      moving: [
        {
          cluster: MOVING_ROCKS.cluster,
          density: MOVING_ROCKS.share,
          from: ["rock-feature", "rock", SLOT_ROCK_CLUMPS.kind, SLOT_ROCK_CLUMPS.spill],
          fromPlaced: { kinds: ["rock", SLOT_ROCK_CLUMPS.kind, SLOT_ROCK_CLUMPS.spill] },
          kind: MOVING_KIND,
          speed: MOVING_ROCKS.speed,
        },
      ],
      rocks: [
        {
          density: targets.features / SPAWN_AREA_CHUNKS,
          kind: "rock-feature",
          shapes: sized({ large: 1 }),
          tries: PLACEMENT_TRIES.rocks,
        },
        {
          clump: { ...SLOT_ROCK_CLUMPS, chance: (slotsPerChunk * clumped) / CLUMP_MEAN_COUNT },
          density: slotsPerChunk,
          kind: "rock",
          packing: { compactFrom: SLOT_ROCK_COMPACT_FROM },
          shapes: sized(scatteredSizes),
          tries: PLACEMENT_TRIES.rocks,
        },
      ],
    };
  });
  const crystals = galaxyCrystals(ASTEROID_ART.crystals.selection, galaxy);
  return {
    admission: {
      allowance: HOSTILE_LOCAL_ALLOWANCE,
      capital: "capital",
      maxCapitals: policy.maxNearbyCapitals,
    },
    bands,
    blend: SPAWN_BLEND_WIDTH,
    chunkSize: tuning.chunkSize,
    corridor: flight.shipRadius + flight.shipRadius,
    ...(crystals ? { crystals } : {}),
    gap: SPAWN_GAP,
    lattice: {
      cell: encounterLatticeSpacing(galaxy) * tuning.chunkSize,
      occupancy: LATTICE_OCCUPANCY * ENEMY_DENSITY_FACTORS[galaxy],
      spacing: enemyEncounterTuning.quietDistance / Math.sqrt(encounterRate(galaxy)),
    },
    openArea: true,
    order: ["enemies", "rocks", "moving"],
    search: tuning.chunkSize / 2,
    ...(worldSide === undefined ? {} : { worldSide }),
  };
}

const disc = (rule: string, applies: ExclusionZone["applies"], at: Vec, radius: number) => ({
  applies,
  rule,
  shape: { kind: "disc" as const, radius, x: at.x, y: at.y },
});

/**
 * The seeded world's exclusion zones within `radius` of a point, as `generate` applies them:
 * station exclusion zones, quantum and launch arrivals (an arrival clearance for rocks, the calm radius
 * for enemies), landmark charting ranges, currents, ore fields, salvage sites and hostile station
 * sites. A salvage site's disabled frigate and a hostile station keep rocks the spawn gap from
 * their footprint and enemy groups out of their local admission neighbourhood, so their sites
 * are planned before them. Moving rocks launch from footprints clear of the zones that apply to
 * them; their paths are not checked. Flight-state zones (the player, story destinations,
 * required routes and the Needle channel) are the caller's.
 */
export function worldSpawnExclusions(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  seed: number,
  arrivals: readonly Vec[],
  radius: number,
  point: Vec,
): ExclusionZone[] {
  const position = ROUTE_POSITION[galaxy];
  const local = 2 * SPAWNER_POLICIES[galaxy].localRadius;
  // A salvage site's disabled frigate: its footprint is its galaxy's frigate design.
  const wreck = spacingRadius(position, { archetype: "frigate" });
  const neighbourhood = local + wreck;
  const station = spacingRadius(position, { archetype: "hostileStation" });
  const stationReach = radius + local + station;
  const near = (at: Vec, reach: number) =>
    (context.worldSide === undefined
      ? Math.hypot(at.x - point.x, at.y - point.y)
      : wrappedDistance(context.worldSide, at, point)) <=
    radius + reach;
  const stationZone = ECONOMY.station.exclusionRadius;
  return [
    ...worldStationsNear(context, ECONOMY, galaxy, radius + stationZone, point).map((station) =>
      disc("exclusion", ["rock", "moving", "enemy"], station, stationZone),
    ),
    ...arrivals.flatMap((arrival) => [
      ...(near(arrival, tuning.exclusionRadius)
        ? [disc("arrival-clearance", ["rock", "moving"], arrival, tuning.exclusionRadius)]
        : []),
      ...(near(arrival, flight.arrivalCalm)
        ? [disc("arrival-calm", ["enemy"], arrival, flight.arrivalCalm)]
        : []),
    ]),
    ...landmarkSites(galaxy)
      .filter((site) => near(site, LANDMARK_TUNING.chart))
      .map((site) => disc("landmark", ["rock"], site, LANDMARK_TUNING.chart)),
    ...worldCurrentsNear(context, galaxy, radius, point).map((current) => ({
      applies: ["rock", "moving"] as const,
      rule: "current",
      shape: { halfWidth: current.width / 2, kind: "path" as const, points: current.points },
    })),
    ...worldOreFieldsNear(context, galaxy, radius + ORE_FIELD_CLEAR_RADIUS, point).map((field) =>
      disc("ore-field", ["rock", "moving"], field, ORE_FIELD_CLEAR_RADIUS),
    ),
    ...spawnSalvagePoisNear(
      context,
      galaxy,
      seed,
      Math.min(PROCEDURAL_POIS.maxQueryRadius, radius + neighbourhood),
      point,
    ).flatMap((site) => [
      // Rocks keep the spawn gap from the wreck's footprint.
      disc("salvage", ["rock", "moving"], site, wreck + SPAWN_GAP),
      disc("salvage", ["enemy"], site, neighbourhood),
    ]),
    ...hostileStationSites(
      { ...context, galaxy, geographySeed: seed },
      {
        height: 2 * stationReach,
        width: 2 * stationReach,
        x: point.x - stationReach,
        y: point.y - stationReach,
      },
    )
      .filter((site) => near(site, local + station))
      .flatMap((site) => [
        // Rocks keep the spawn gap from the station's footprint.
        disc("hostile-station", ["rock", "moving"], site, station + SPAWN_GAP),
        disc("hostile-station", ["enemy"], site, local + station),
      ]),
  ];
}

/** The seeded world's ore field centres within `radius` of a point, as gathering sites. */
export function worldSpawnSites(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): Readonly<Record<string, readonly Vec[]>> {
  return {
    [ORE_FIELD_SITE]: worldOreFieldsNear(context, galaxy, radius, point).map(({ x, y }) => ({
      x,
      y,
    })),
  };
}

/**
 * Chunks around a planned chunk whose enemy groups are planned with it, uncounted: every group
 * whose footprint plus the gap can reach the chunk, or any chunk whose scattered and feature rocks
 * the chunk's clump and spilled rocks depend on, anchors within them.
 */
export function spawnMargin(rules: SpawnRules): number {
  return Math.ceil((enemyGroupReach(rules) + rules.gap) / rules.chunkSize) + clumpDepth(rules);
}

/**
 * One chunk's planning region: the chunk itself, with the enemy groups of the margin around it
 * planned first, so its rocks leave their space. Rocks and moving rocks are planned in the
 * chunk alone. Every scattered and feature footprint stays inside its chunk's outside lanes,
 * including Huge rocks whose footprint needs the chunk's interior quadrant boundaries; clump rocks
 * may reach into neighbouring chunks and place around those chunks' scattered and feature rocks.
 * The region is a function of the chunk, its zones and sites, so a chunk plans the same
 * content whichever neighbour loads it.
 */
export function chunkSpawnRegion(
  rules: SpawnRules,
  exclusions: readonly ExclusionZone[],
  sites: Readonly<Record<string, readonly Vec[]>>,
  cell: Vec,
): SpawnRegion {
  const margin = spawnMargin(rules);
  return {
    cell: { x: cell.x - margin, y: cell.y - margin },
    columns: 2 * margin + 1,
    exclusions,
    report: { cell, columns: 1, neighbours: ["enemies"], rows: 1 },
    rows: 2 * margin + 1,
    sites,
  };
}

/**
 * World units from a chunk's centre that its planning region, every group in it and every rock
 * of its clump reach, so a chunk's zones include every one a footprint can meet.
 */
export function chunkSpawnReach(rules: SpawnRules): number {
  const rock = Math.max(
    0,
    ...rules.bands.flatMap((band) =>
      band.rocks.flatMap((target) => target.shapes.map((shape) => shape.radius)),
    ),
  );
  // A clump rock's centre lies up to the clump radius beyond its chunk.
  const clump = Math.max(
    0,
    ...rules.bands.flatMap((band) => band.rocks.map((target) => target.clump?.radius ?? 0)),
  );
  return Math.max(
    (spawnMargin(rules) + 0.5) * rules.chunkSize * Math.SQRT2 + enemyGroupReach(rules),
    (rules.chunkSize * Math.SQRT2) / 2 + clump + rock,
  );
}

/** The farthest any gathering group looks for a site from its seeded anchor. */
export function spawnGatherReach(rules: SpawnRules): number {
  return Math.max(
    0,
    ...rules.bands.flatMap((band) => band.enemies.map((target) => target.gather?.reach ?? 0)),
  );
}
