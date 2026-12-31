/**
 * World generation around Ada: each new chunk's rocks, caches and ore fields, its stations, and
 * the ambient encounter groups rolled for each lattice cell, Cartwheel's patrols included.
 */
import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ANDROMEDA_LAMPS } from "../../data/andromeda.ts";
import { ASTEROID_ART } from "../../data/asteroidCatalog.ts";
import { SUNFLOWER_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { ASTEROID_FIELDS, CHUNK_CATALOG } from "../../data/chunkCatalog.ts";
import { ECONOMY } from "../../data/economy.ts";
import { type EnemyArchetype, escortTuning } from "../../data/enemyCatalog.ts";
import { ordinaryHeavy, WORKER_ID_PREFIXES } from "../../data/enemyIdentity.ts";
import { enemyRandom } from "../../data/enemyRandom.ts";
import { drawPlatformWeapon } from "../../data/enemySignatures.ts";
import { classSpacingRadius, spacingRadius } from "../../data/enemySpacing.ts";
import { byPosition, ROUTE_POSITION } from "../../data/galaxies.ts";
import { ORE_FIELDS, PLATFORM_GUARDS } from "../../data/galaxyFeatures.ts";
import { LANDMARK_TUNING } from "../../data/jobs.ts";
import { RESPAWN_RADIUS, SIMULATION_RADIUS } from "../../data/ranges.ts";
import { SCREEN } from "../../data/screen.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import { courierSpawnExclusions } from "../andromeda/courierAmbush/index.ts";
import { lampGround, laneLamps } from "../andromeda/lamps/index.ts";
import { ASTEROID_SHAPES, placementRadius } from "../asteroids.ts";
import { heldBounty } from "../bounty.ts";
import {
  CARTWHEEL_MINING_PATROL,
  type CartwheelMiningPatrolPlan,
  type CartwheelMiningRockPath,
  cartwheelPatrolRockPaths,
  planCartwheelMiningPatrol,
} from "../cartwheel/patrol/index.ts";
import { planChunkCaches } from "../chunkCaches.ts";
import { discoveryStardust } from "../drops.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { layoutZoneRadius } from "../exclusionZones.ts";
import { explorationWreckSite } from "../explorationWrecks.ts";
import { FRIGATE_ESCORT_ROLE } from "../frigateEscorts.ts";
import {
  ambientPackId,
  encounterOf,
  escortPackId,
  liveEnemy,
  oreDefencePackId,
  packMemberId,
  persistentObject,
  PLATFORM_ESCORT_ROLE,
  worldActivateFlightRegion,
} from "../geography.ts";
import { hostileStationContext } from "../hostileStations/placement/index.ts";
import { landmarkSites } from "../landmarks.ts";
import { exhaustedOreFields, oreFieldExhausted, oreRockMined } from "../minedOre.ts";
import { clearNeedleEnemies, ensureNeedleDebris } from "../needle/contact/index.ts";
import { activeNeedleCourses } from "../needle/index.ts";
import {
  ORE_FIELD_CLEAR_RADIUS,
  ORE_FIELD_ROLE,
  type OreField,
  worldOreFieldsNear,
} from "../oreFields.ts";
import { nextPhantomBatchReserved } from "../phantom/reservations/index.ts";
import { phantomTruce } from "../phantomDeparture.ts";
import { discoveryCacheReach } from "../pickupBody.ts";
import { requiredRouteGeometry } from "../requiredRouteGeometry.ts";
import { requiredWorldPopulation } from "../requiredWorldReservations.ts";
import { MOVING_ROCK_PREFIX } from "../rockRicochet.ts";
import {
  worldEscortCount,
  worldFitsEncounter,
  worldSpawnerStage,
} from "../spawn/encounters/index.ts";
import {
  excludedBy,
  type ExclusionZone,
  planRegion,
  type SpawnPlacement,
  type SpawnRules,
} from "../spawn/planner/index.ts";
import { chunkSpawnReach, worldSpawnExclusions } from "../spawn/targets/index.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import {
  flightEncounterSeed,
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellCenter,
  type WorldCellContext,
  worldCellKey,
  worldCellsNear,
  worldDistance,
  type WorldGrid,
  wrapPoint,
} from "../world/index.ts";
import { ensureDebrisRivers } from "./debrisMotion.ts";
import {
  arrivalPoints,
  combat,
  pendingRequiredRoutes,
  questGuardPlacementContext,
} from "./flightShared.ts";
import { oreFieldDefence, oreFieldDefencePlaces } from "./oreFieldDefence.ts";
import {
  actorFootprint,
  canonicalObject,
  claimedOreFields,
  clearOf,
  clearOfExclusionZones,
  encounterRandom,
  flightSpawnRules,
  holdingFields,
  initializingRequiredChapter,
  oreFieldClear,
  placeStation,
  planningRequiredWorld,
  requiredOccupants,
  spawnEnemy,
} from "./placement.ts";

/**
 * Whether an object's footprint keeps clear of every landmark's charting range, so chunk
 * generation leaves the space around landmarks open (gameplay/quests.md "Landmarks").
 */
function clearOfLandmarks(object: SpaceObject, flight: FlightState): boolean {
  return landmarkSites(flightWorldContext(flight), flight.galaxy).every((site) =>
    clearOf(flight, LANDMARK_TUNING.chart, site, object),
  );
}

/** Station sites within the active region become persistent station objects. */
function ensureStations(point: Vec, flight: FlightState): void {
  const reach = RESPAWN_RADIUS;
  for (const site of worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    flight.galaxy,
    reach,
    point,
  )) {
    if (
      !flight.objects.some((object) => object.id === site.id) &&
      !Object.hasOwn(flight.world.notables, site.id)
    ) {
      placeStation(site, flight);
    }
  }
}

/** Chunks generate within this many chunk widths of Ada. */
const GENERATED_CELLS = 2;

/** The world around a point. */
export function generate(
  content: GameContent,
  point: Vec,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): void {
  if (
    planningRequiredWorld.has(flight) ||
    initializingRequiredChapter.has(flight) ||
    !nextPhantomBatchReserved(flight)
  ) {
    return;
  }
  worldActivateFlightRegion(flightWorldContext(flight), content, point, flight);
  ensureStations(point, flight);
  ensureDebrisRivers(canonicalObject, content, point, flight);
  ensureNeedleDebris(content, flight);
  clearNeedleEnemies(flight);
  ensureWreckGuards(content, flight);
  const existing = generateChunks(content, point, flight);
  // Encounter cells roll around Ada alone.
  rollEncounterCells(content, point, existing, cartwheelHubKnown, flight);
}

/** Generates the chunks around a point and returns the ids then loaded. */
export function generateChunks(content: GameContent, point: Vec, flight: FlightState): Set<string> {
  const existing = new Set(flight.objects.map((object) => object.id));
  const grid = periodicWorldGrid(flightWorldContext(flight), content.tuning.chunkSize);
  // Generated chunks may hold packs, whose sizes the combat record keeps.
  combat(flight);
  // Chunks within two of Ada's generate; a chunk's record lapses once any of it lies beyond the
  // simulation radius (geography.ts), so no content it held streams out while it is recorded.
  const fresh = [...worldCellsNear(grid, grid.pitch * GENERATED_CELLS, point)].filter(
    (cell) => !flight.chunks.includes(worldCellKey(grid, cell)),
  );
  if (!fresh.length) {
    return existing;
  }
  const rules = flightRockRules(flight);
  const farthest = (GENERATED_CELLS + 0.5) * grid.pitch * Math.SQRT2;
  const exclusions = flightSpawnExclusions(
    content,
    flight,
    farthest + chunkSpawnReach(rules),
    point,
  );
  for (const cell of fresh) {
    flight.chunks.push(worldCellKey(grid, cell));
    // Rocks follow the galaxy's seed alone.
    const { placements } = planRegion(
      rules,
      { encounter: flightEncounterSeed(flight), world: flight.seed },
      { cell, columns: 1, exclusions, rows: 1 },
    );
    for (const placement of placements) {
      placeRock(content, placement, existing, flight);
    }
    placeCaches(content, cell, existing, flight);
    placeOreFields(content, grid, cell, existing, flight);
    placeHoldingRocks(content, grid, cell, existing, flight);
  }
  // Defences go last, so they keep clear of the rocks and platforms now loaded.
  for (const cell of fresh) {
    for (const field of chunkOreFields(grid, cell, flight)) {
      placeOreFieldDefence(content, field, exclusions, existing, flight);
    }
  }
  return existing;
}

/**
 * The exclusion zones within `radius` of `point`: the seeded world's (station exclusion zones,
 * launch and arrival radii, landmarks, currents and ore fields), the exclusion zones of placed
 * stations and destinations, required routes and their hulls,
 * with each required hull's local admission neighbourhood for enemies, and the Needle channel.
 */
export function flightSpawnExclusions(
  content: GameContent,
  flight: FlightState,
  radius: number,
  point: Vec,
): ExclusionZone[] {
  const context = flightWorldContext(flight);
  const near = (at: Vec, reach: number) => worldDistance(context, at, point) <= radius + reach;
  const disc = (
    rule: string,
    applies: ExclusionZone["applies"],
    at: Vec,
    reach: number,
  ): ExclusionZone[] =>
    near(at, reach)
      ? [{ applies, rule, shape: { kind: "disc", radius: reach, x: at.x, y: at.y } }]
      : [];
  const { gap } = flightSpawnRules(flight);
  const occupants = requiredOccupants(content, flight);
  const routes = requiredRouteGeometry(content, flight);
  const required = {
    actors: [...routes.map(({ guard }) => guard), ...occupants.actors],
    sites: [...routes.map(({ site }) => site), ...occupants.sites],
  };
  return [
    ...worldSpawnExclusions(
      context,
      flight.galaxy,
      flight.seed,
      arrivalPoints(flight),
      radius,
      point,
      exhaustedOreFields(flight),
    ),
    ...flight.objects.flatMap((object) => {
      if (
        object.enemy &&
        !object.enemy.salvaged &&
        (object.id === SUNFLOWER_CAPITAL_BOSS.id ||
          (object.enemy.archetype === "capital" && heldBounty(object)))
      ) {
        return [
          ...disc(
            "authored-capital",
            ["rock", "moving"],
            object.enemy.home,
            Math.max(actorFootprint(flight, object), object.radius + content.tuning.talkRange) +
              gap,
          ),
          ...disc("authored-capital", ["enemy"], object, actorFootprint(flight, object) + gap),
        ];
      }
      if (object.id === SUNFLOWER_CAPITAL_BOSS.cacheId) {
        return disc("authored-cache", ["rock", "moving"], object, object.radius + gap);
      }
      const reach = layoutZoneRadius(content, object);
      return reach === null ? [] : disc(object.kind, ["rock", "moving", "enemy"], object, reach);
    }),
    ...holdingFields(flight).flatMap((field) =>
      disc("holding", ["rock", "moving"], field, ORE_FIELD_CLEAR_RADIUS),
    ),
    ...required.sites.flatMap((site) => {
      const reach = layoutZoneRadius(content, site);
      return reach === null ? [] : disc("required", ["rock", "moving", "enemy"], site, reach);
    }),
    ...required.actors.flatMap((actor) => [
      // Rocks keep the spawn gap from a required hull's footprint.
      ...disc("required", ["rock", "moving"], actor, actorFootprint(flight, actor) + gap),
      // Ambient groups stay out of a required hull's local admission neighbourhood, so its
      // budget remains for the required encounter.
      ...disc(
        "required",
        ["enemy"],
        actor,
        2 * SPAWNER_POLICIES[flight.galaxy].localRadius + actorFootprint(flight, actor),
      ),
    ]),
    ...lampGround(flight).flatMap((point) =>
      disc("lamp", ["rock", "moving"], point, ANDROMEDA_LAMPS.clearance),
    ),
    ...laneLamps(flight).flatMap((lamp) => disc("lamp", ["enemy"], lamp, ANDROMEDA_LAMPS.light)),
    ...courierSpawnExclusions(flight, radius, point),
    ...(flight.cartwheelMiningPatrol
      ? [
          {
            applies: ["rock", "moving"] as const,
            rule: "cartwheel-patrol-bypass",
            shape: {
              halfWidth: CARTWHEEL_MINING_PATROL.bypassWidth / 2,
              kind: "path" as const,
              points: flight.cartwheelMiningPatrol.plan.bypass,
            },
          },
        ]
      : []),
    ...activeNeedleCourses(flight).map((course) => ({
      applies: ["rock", "moving", "enemy"] as const,
      rule: "needle-channel",
      shape: { halfWidth: course.width / 2, kind: "path" as const, points: course.path },
    })),
  ];
}

const rockRules = new Map<SpawnRules, SpawnRules>();

/** The flight's spawn rules without enemy groups: the seeded rock and moving-rock passes. */
function flightRockRules(flight: FlightState): SpawnRules {
  const rules = flightSpawnRules(flight);
  let rocks = rockRules.get(rules);
  if (!rocks) {
    rocks = { ...rules, bands: rules.bands.map((band) => ({ ...band, enemies: [] })) };
    rockRules.set(rules, rocks);
  }
  return rocks;
}

/** The centre of encounter lattice cell `i,j` on a lattice of `size`. */
function latticeCentre(size: number, key: string): Vec {
  const [i, j] = key.split(",").map(Number) as [number, number];
  return { x: (i + 0.5) * size, y: (j + 0.5) * size };
}

/** Whether a pack's encounter still has a live member loaded. */
function encounterLoaded(flight: FlightState, packId: string): boolean {
  const encounter = encounterOf(packId);
  return flight.objects.some((object) => {
    const pack = object.enemy?.packId;
    return liveEnemy(object) && typeof pack === "string" && encounterOf(pack) === encounter;
  });
}

/**
 * Ambient enemy groups (gameplay/rules.md "Persistence and regeneration"): each time Ada comes
 * within the respawn radius of an encounter lattice cell's centre, on her first visit or once the
 * cell's enemies have despawned, the cell rolls afresh from the unseeded encounter source:
 * whether it holds a group, its kind and size and its anchor offset. A cell's record lapses once
 * its centre is beyond the simulation radius and none of its group is loaded.
 */
function rollEncounterCells(
  content: GameContent,
  point: Vec,
  existing: Set<string>,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): void {
  const rules = flightSpawnRules(flight);
  const lattice = rules.lattice;
  if (!lattice) {
    return;
  }
  const world = flightWorldContext(flight);
  const size = lattice.cell;
  const cells = flight.encounterCells;
  if (cells) {
    for (const [key, pack] of Object.entries(cells)) {
      if (
        worldDistance(world, latticeCentre(size, key), point) > SIMULATION_RADIUS &&
        (pack === null || !encounterLoaded(flight, pack))
      ) {
        delete cells[key];
      }
    }
    if (!Object.keys(cells).length) {
      delete flight.encounterCells;
    }
  }
  const span = Math.ceil(RESPAWN_RADIUS / size) + 1;
  const at = world.worldSide === undefined ? point : wrapPoint(world.worldSide, point);
  for (let column = -span; column <= span; column++) {
    for (let row = -span; row <= span; row++) {
      const probe = { x: at.x + column * size, y: at.y + row * size };
      const image = world.worldSide === undefined ? probe : wrapPoint(world.worldSide, probe);
      const cell = { x: Math.floor(image.x / size), y: Math.floor(image.y / size) };
      const key = `${cell.x},${cell.y}`;
      if (
        Object.hasOwn(flight.encounterCells ?? {}, key) ||
        worldDistance(world, latticeCentre(size, key), point) > RESPAWN_RADIUS
      ) {
        continue;
      }
      const group = rollEncounterCell(content, rules, cell, flight);
      (flight.encounterCells ??= {})[key] = group.length
        ? placeAmbientGroup(content, key, group, existing, cartwheelHubKnown, flight)
        : null;
    }
  }
}

/**
 * One encounter lattice cell's group, drawn from the unseeded encounter source, and never within
 * Ada's two-chunk generation reach.
 */
function rollEncounterCell(
  content: GameContent,
  rules: SpawnRules,
  cell: Vec,
  flight: FlightState,
): SpawnPlacement[] {
  const lattice = rules.lattice!;
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, rules.chunkSize);
  const reach = chunkSpawnReach(rules);
  const chunk = (value: number) => Math.floor((value - grid.phase) / grid.pitch);
  const margin = 1;
  const first = {
    x: chunk(cell.x * lattice.cell) - margin,
    y: chunk(cell.y * lattice.cell) - margin,
  };
  const last = {
    x: chunk((cell.x + 1) * lattice.cell) + margin,
    y: chunk((cell.y + 1) * lattice.cell) + margin,
  };
  const centre = latticeCentre(lattice.cell, `${cell.x},${cell.y}`);
  const radius = Math.hypot(lattice.cell, lattice.cell) / 2 + reach;
  const { placements } = planRegion(
    rules,
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    {
      cell: first,
      columns: last.x - first.x + 1,
      exclusions: [
        ...flightSpawnExclusions(content, flight, radius, centre),
        {
          applies: ["enemy"],
          rule: "generation-reach",
          shape: { kind: "disc", radius: 2 * grid.pitch, x: flight.player.x, y: flight.player.y },
        },
      ],
      rows: last.y - first.y + 1,
    },
    {
      cell,
      memberKey: `${cell.x},${cell.y}#${flight.nextId}`,
      random: encounterRandom(flight),
    },
  );
  return placements.filter((placement) => placement.category === "enemy");
}

/** Places a rolled group as a fresh pack, or as Cartwheel's mining patrol; returns its pack. */
function placeAmbientGroup(
  content: GameContent,
  key: string,
  group: readonly SpawnPlacement[],
  existing: Set<string>,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): string {
  const pack = ambientPackId(`${key}#${flight.nextId++}`);
  const patrol =
    cartwheelHubKnown && flight.galaxy === 2 && !flight.cartwheelMiningPatrol
      ? planAmbientCartwheelPatrol(content, pack, group, existing, flight)
      : undefined;
  if (patrol) {
    const actors = group.map((_, index) => packMemberId(pack, index));
    placeGroup(
      content,
      pack,
      group.map((placement, index) => ({ ...placement, ...patrol.homes[index]! })),
      existing,
      flight,
    );
    // Keep the selected physical cover through normal paging, without changing how it moves.
    for (const object of flight.objects) {
      if (actors.includes(object.id) || patrol.coverIds.includes(object.id)) {
        object.persistent = true;
      }
    }
    flight.cartwheelMiningPatrol = { actors, plan: patrol };
  } else {
    placeGroup(content, pack, group, existing, flight);
  }
  const state = combat(flight);
  if (state.initialPackSizes[pack]) {
    (state.ambientFireAt ??= {})[pack] = null;
  }
  return pack;
}

/** Redirect one unspent, already-selected ordinary fighter pack in place of its usual spawn. */
function planAmbientCartwheelPatrol(
  content: GameContent,
  pack: string,
  group: readonly SpawnPlacement[],
  existing: ReadonlySet<string>,
  flight: FlightState,
): CartwheelMiningPatrolPlan | undefined {
  const anchor = group[0];
  if (
    !anchor ||
    group.length > 4 ||
    Object.hasOwn(combat(flight).initialPackSizes, pack) ||
    group.some(({ archetype, leader }, index) => {
      const id = packMemberId(pack, index);
      return (
        archetype !== "fighter" ||
        leader !== undefined ||
        existing.has(id) ||
        Object.hasOwn(flight.world.notables, id)
      );
    })
  ) {
    return undefined;
  }
  const world = flightWorldContext(flight);
  // A group rolls before its field may load, so a field qualifies by its seeded clearance.
  const fields = worldOreFieldsNear(world, flight.galaxy, content.tuning.chunkSize * 2, anchor)
    .filter((field) => oreFieldClear(field, flight))
    .map(({ id, x, y }) => ({
      guarded: flight.objects.some((object) => object.id === `platform:${id}` && liveEnemy(object)),
      id,
      x,
      y,
    }))
    .sort((a, b) => worldDistance(world, anchor, a) - worldDistance(world, anchor, b));
  if (!fields.length) {
    return undefined;
  }
  const actors = group.map((point, index) =>
    spawnEnemy(content, flight, "fighter", packMemberId(pack, index), point, pack),
  );
  const population = requiredWorldPopulation(flight, pendingRequiredRoutes(flight));
  const policy = SPAWNER_POLICIES[flight.galaxy];
  const route = requiredRouteGeometry(content, flight);
  const requiredSites = [
    ...route.map(({ site }) => site),
    ...requiredOccupants(content, flight).sites,
    ...flight.objects.filter((object) => object.kind === "destination" && object.id === "hub"),
  ];
  const result = planCartwheelMiningPatrol({
    ...world,
    admits: (plan) => {
      const placed = actors.map((actor, index) => ({ ...actor, ...plan.homes[index]! }));
      const reach = Math.max(
        ...placed.map(
          (actor) => worldDistance(world, actor, plan.anchor) + actorFootprint(flight, actor),
        ),
      );
      return (
        worldFitsEncounter(
          hostileStationContext(flight),
          policy,
          worldSpawnerStage(world, policy, plan.anchor),
          ROUTE_POSITION[flight.galaxy],
          population,
          plan.anchor,
          { archetype: "fighter", count: placed.length },
          reach,
        ) && stationFormationClear(questGuardPlacementContext(content, flight), placed)
      );
    },
    allocation: {
      anchor,
      fighters: actors.map((actor) => {
        const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
        // Every weapon's reach fits within the play view. Allow the full screen diagonal
        // transformed to world units, plus the launcher's inherited motion.
        const coverage = Math.hypot(SCREEN.width, SCREEN.height) * Math.SQRT2;
        return {
          pursuitRadius: definition.pursuit.homeRadius,
          radius: actorFootprint(flight, actor),
          weaponReach:
            coverage * (1 + definition.physics.maxSpeed / definition.fire.projectileSpeed),
        };
      }),
      id: pack,
    },
    fieldIsClear: (field) =>
      claimedOreFields.get(flight) !== field.id &&
      !oreFieldExhausted(flight, field.id) &&
      !encounterLoaded(flight, oreDefencePackId(field.id)) &&
      requiredSites.every(
        (site) =>
          worldDistance(world, field, site) >= ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2,
      ),
    fields,
    hubKnown: true,
    rocksNear: (field, reach) => cartwheelPatrolTerrain(field, reach, flight),
  });
  return result.status === "planned" ? result.plan : undefined;
}

/** Check seeded terrain beyond the active chunks before placing a patrol. */
function cartwheelPatrolTerrain(
  field: Vec,
  reach: number,
  flight: FlightState,
): CartwheelMiningRockPath[] {
  const rocks = cartwheelPatrolRockPaths(placementRadius, field, reach, flight);
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, flightSpawnRules(flight).chunkSize);
  for (const ore of worldOreFieldsNear(
    world,
    flight.galaxy,
    reach + ORE_FIELD_CLEAR_RADIUS,
    field,
  )) {
    if (flight.chunks.includes(worldCellKey(grid, worldCellAt(grid, ore)))) {
      continue;
    }
    for (const [index, rock] of ore.rocks.entries()) {
      const shape = ASTEROID_SHAPES.get(rock.asteroid)!;
      rocks.push({
        id: `${ore.id}:${index}`,
        radius: placementRadius({ asteroid: shape.id, kind: "rock", radius: shape.radius }),
        start: rock,
        unspawned: true,
      });
    }
  }
  return rocks;
}

/** A planned rock as a static asteroid, or as moving debris with its planned velocity. */
function placeRock(
  content: GameContent,
  placement: SpawnPlacement,
  existing: Set<string>,
  flight: FlightState,
): void {
  const shape = ASTEROID_SHAPES.get(placement.shape!)!;
  const id = placement.moving ? `${MOVING_ROCK_PREFIX}${placement.id}` : placement.id;
  if (existing.has(id) || Object.hasOwn(flight.world.notables, id)) {
    return;
  }
  const object: SpaceObject = {
    asteroid: shape.id,
    hp: byPosition(ASTEROID_FIELDS, flight.galaxy).hp[shape.size],
    id,
    kind: placement.moving ? "debris" : "rock",
    radius: shape.radius,
    x: placement.x,
    y: placement.y,
    ...(placement.crystals ? { crystals: placement.crystals } : {}),
    ...(placement.moving ? { velocity: { ...placement.moving.velocity } } : {}),
  };
  // Ada's clearance moves with her, so it removes rocks and never shapes a chunk's plan.
  if (!clearOf(flight, content.tuning.exclusionRadius, flight.player, object)) {
    return;
  }
  canonicalObject(flight, object);
  flight.objects.push(object);
  existing.add(id);
}

/**
 * A rolled enemy group as one fresh pack of members on its line and, for heavies, an escort pack.
 */
export function placeGroup(
  content: GameContent,
  packId: string,
  group: readonly SpawnPlacement[],
  existing: Set<string>,
  flight: FlightState,
): void {
  const leaders = group.filter((placement) => placement.leader === undefined);
  const archetype = leaders[0]!.archetype as EnemyArchetype;
  const ids = new Map(
    leaders.map((placement, index) => [placement.id, packMemberId(packId, index)]),
  );
  const phase = (id: string) =>
    randomStream(flightEncounterSeed(flight), `ambient-phase:${id}`)() * 2 * Math.PI;
  placePack(
    content,
    existing,
    flight,
    { archetype, escort: false, id: packId },
    (id) => ({ escortOf: null, phase: phase(id) }),
    leaders,
  );
  const escorts = group.filter((placement) => placement.leader !== undefined);
  if (!escorts.length) {
    return;
  }
  const leaderOf = (placement: SpawnPlacement) =>
    leaders.find((member) => member.id === placement.leader)!;
  placePack(
    content,
    existing,
    flight,
    { archetype: escorts[0]!.archetype as EnemyArchetype, escort: true, id: escortPackId(packId) },
    (_, placement) => {
      const leader = leaderOf(placement);
      return {
        escortOf: ids.get(leader.id)!,
        phase: Math.atan2(placement.y - leader.y, placement.x - leader.x),
        ...(archetype === "frigate" ? { role: FRIGATE_ESCORT_ROLE } : {}),
      };
    },
    escorts,
  );
}

/**
 * Adds one fresh pack's members, by index, complete at full hull HP.
 */
function placePack(
  content: GameContent,
  existing: Set<string>,
  flight: FlightState,
  pack: { readonly archetype: EnemyArchetype; readonly escort: boolean; readonly id: string },
  member: (
    id: string,
    placement: SpawnPlacement,
  ) => { escortOf: string | null; phase: number; role?: string },
  placements: readonly SpawnPlacement[],
): void {
  const { archetype, id: packId } = pack;
  const state = combat(flight);
  let admitted = 0;
  for (const [index, placement] of placements.entries()) {
    const id = packMemberId(packId, index);
    if (existing.has(id) || Object.hasOwn(flight.world.notables, id)) {
      continue;
    }
    const { escortOf, phase, role } = member(id, placement);
    const object = spawnEnemy(
      content,
      flight,
      archetype,
      id,
      { x: placement.x, y: placement.y },
      packId,
      phase,
      escortOf,
    );
    if (role) {
      object.role = role;
    }
    if (persistentObject(object)) {
      object.persistent = false;
    }
    canonicalObject(flight, object);
    flight.objects.push(object);
    existing.add(id);
    admitted++;
  }
  state.initialPackSizes[packId] = admitted;
  if (!pack.escort && ordinaryHeavy(archetype) && admitted > 0) {
    (state.profiledPacks ??= {})[packId] = archetype;
  }
}

/**
 * The chunk's discovery caches on their template slots, clear of Ada, exclusion zones and landmark
 * charting ranges.
 */
function placeCaches(
  content: GameContent,
  cell: Vec,
  existing: Set<string>,
  flight: FlightState,
): void {
  const tuning = content.tuning.flight;
  const caches = planChunkCaches(CHUNK_CATALOG, {
    ...flightWorldContext(flight),
    clearance: tuning.shipRadius,
    galaxy: flight.galaxy,
    objectsPerChunk: tuning.objectsPerChunk,
    radius: tuning.rockRadius,
    seed: flight.seed,
    shipRadius: tuning.shipRadius,
    size: content.tuning.chunkSize,
    spawnWeights: tuning.spawnWeights,
    x: cell.x,
    y: cell.y,
  });
  for (const cache of caches) {
    // One pickup drawn with the cache art (gameplay/rules.md "Space encounters and feedback").
    const object: SpaceObject = {
      amount: discoveryStardust(ECONOMY, {
        galaxy: flight.galaxy,
        id: cache.id,
        seed: flight.seed,
      }),
      hp: 1,
      id: cache.id,
      kind: "pickup",
      radius: discoveryCacheReach(ECONOMY.stardustPickupRadius),
      role: "discovery",
      x: cache.x,
      y: cache.y,
    };
    if (
      !existing.has(object.id) &&
      !Object.hasOwn(flight.world.notables, object.id) &&
      clearOf(flight, content.tuning.exclusionRadius, flight.player, object) &&
      clearOfExclusionZones(content, object, flight) &&
      clearOfLandmarks(object, flight)
    ) {
      canonicalObject(flight, object);
      flight.objects.push(object);
      existing.add(object.id);
    }
  }
}

/**
 * The platform's hull never turns: Art draws it once, as heading 0, which faces world +x, so
 * its turret mounts and muzzles take heading 0 too.
 */
export const PLATFORM_FACING: Readonly<Vec> = { x: 1, y: 0 };

/**
 * Cartwheel's seeded ore fields whose centres fall in chunk (x, y): their rocks, ordinary
 * asteroids with their size's HP marked with `ORE_FIELD_ROLE` and Art's ore-field crystals, and,
 * when the field rolls one, an ambient platform facing `PLATFORM_FACING`. A field within the
 * ore-field clearance of a station, the hub or a quantum jump arrival is left out.
 */
function placeOreFields(
  content: GameContent,
  grid: WorldGrid,
  cell: Vec,
  existing: Set<string>,
  flight: FlightState,
): void {
  for (const field of chunkOreFields(grid, cell, flight)) {
    if (claimedOreFields.get(flight) !== field.id) {
      placeOreField(content, field, existing, flight);
    }
  }
}

/** The seeded ore fields whose centres fall in a chunk. */
function chunkOreFields(grid: WorldGrid, cell: Vec, flight: FlightState): OreField[] {
  return worldOreFieldsNear(
    flightWorldContext(flight),
    flight.galaxy,
    grid.pitch,
    worldCellCenter(grid, cell),
  ).filter((field) => {
    const owner = worldCellAt(grid, field);
    return owner.x === cell.x && owner.y === cell.y;
  });
}

/** Fields no ambient guard may stand at: the mining patrol's and Captain Claim's. */
function guardFreeField(flight: FlightState, fieldId: string): boolean {
  return (
    flight.cartwheelMiningPatrol?.plan.fieldId === fieldId ||
    platformFreeFields.get(flight)?.has(fieldId) === true
  );
}

/**
 * Places the flight's defence of an ore field as the field loads (gameplay/ships.md "Ore field
 * defence"): at the first place out of Ada's generation reach, clear of the platform's site, every
 * loaded footprint and the zones ambient groups keep out of, and within the population limits. A
 * destroyed member leaves a casualty record and is not placed again.
 */
function placeOreFieldDefence(
  content: GameContent,
  field: OreField,
  exclusions: readonly ExclusionZone[],
  existing: Set<string>,
  flight: FlightState,
): void {
  const pack = oreDefencePackId(field.id);
  if (
    !oreFieldClear(field, flight) ||
    oreFieldExhausted(flight, field.id) ||
    guardFreeField(flight, field.id) ||
    encounterLoaded(flight, pack)
  ) {
    return;
  }
  const defence = oreFieldDefence(flight, field);
  if (!defence) {
    return;
  }
  const world = flightWorldContext(flight);
  const rules = flightSpawnRules(flight);
  const position = ROUTE_POSITION[flight.galaxy];
  const generated = GENERATED_CELLS * periodicWorldGrid(world, rules.chunkSize).pitch;
  // The platform and its worker keep their side of the field whether or not this load drew them.
  const guard = PLATFORM_GUARDS.escorts[flight.galaxy];
  const platformReach =
    spacingRadius(position, { archetype: "platform" }) +
    escortTuning.stationGap +
    (guard ? 2 * classSpacingRadius(position, guard.archetype) : 0);
  const clear = (ship: SpawnPlacement) =>
    worldDistance(world, ship, flight.player) >= generated + ship.radius &&
    worldDistance(world, ship, field.platformSite) >= platformReach + ship.radius + rules.gap &&
    excludedBy(rules, exclusions, "enemy", ship) === undefined &&
    flight.objects.every(
      (object) =>
        !(object.kind === "enemy" || object.kind === "rock") ||
        worldDistance(world, ship, object) >= ship.radius + actorFootprint(flight, object),
    );
  const formation = oreFieldDefencePlaces(flight, field, defence).find((ships) =>
    ships.every(clear),
  );
  if (!formation) {
    return;
  }
  const policy = SPAWNER_POLICIES[flight.galaxy];
  if (
    !worldFitsEncounter(
      hostileStationContext(flight),
      policy,
      worldSpawnerStage(world, policy, field),
      position,
      requiredWorldPopulation(flight, pendingRequiredRoutes(flight)),
      field,
      { archetype: defence.archetype, count: defence.count },
      Math.max(...formation.map((ship) => worldDistance(world, ship, field) + ship.radius)),
    )
  ) {
    return;
  }
  placeGroup(content, pack, formation, existing, flight);
  const state = combat(flight);
  // Only a rolled pack, whose id names its encounter cell, is recorded as profiled.
  delete state.profiledPacks?.[pack];
  if (encounterLoaded(flight, pack)) {
    (state.ambientFireAt ??= {})[pack] = null;
  }
}

/**
 * The ore rocks round the holding points whose centres fall in a chunk. They are persistent, so
 * one that is destroyed stays gone for the flight.
 */
function placeHoldingRocks(
  content: GameContent,
  grid: WorldGrid,
  cell: Vec,
  existing: Set<string>,
  flight: FlightState,
): void {
  for (const field of holdingFields(flight)) {
    const owner = worldCellAt(grid, field);
    if (owner.x === cell.x && owner.y === cell.y) {
      placeFieldRocks(content, field, { persistent: true }, existing, flight);
    }
  }
}

export function placeOreField(
  content: GameContent,
  field: OreField,
  existing: Set<string>,
  flight: FlightState,
): void {
  if (!oreFieldClear(field, flight) || oreFieldExhausted(flight, field.id)) {
    return;
  }
  placeFieldRocks(content, field, {}, existing, flight);
  // Each time the field loads, an unseeded draw gives it a platform; the mining patrol's field
  // and Captain Claim's never roll one.
  if (guardFreeField(flight, field.id)) {
    return;
  }
  rollSiteGuard(content, existing, flight, field.id, field, field.platformSite);
}

function placeFieldRocks(
  content: GameContent,
  field: OreField,
  extra: Pick<SpaceObject, "persistent">,
  existing: Set<string>,
  flight: FlightState,
): void {
  const hp = byPosition(ASTEROID_FIELDS, flight.galaxy).hp;
  field.rocks.forEach((rock, index) => {
    const shape = ASTEROID_SHAPES.get(rock.asteroid)!;
    const object: SpaceObject = {
      ...rock,
      ...extra,
      crystals: ASTEROID_ART.crystals.selection.oreField,
      hp: hp[shape.size],
      id: `${field.id}:${index}`,
      kind: "rock",
      radius: shape.radius,
      role: ORE_FIELD_ROLE,
    };
    if (
      !existing.has(object.id) &&
      !oreRockMined(flight, field.id, index) &&
      !Object.hasOwn(flight.world.notables, object.id) &&
      clearOf(flight, content.tuning.exclusionRadius, flight.player, object) &&
      clearOfExclusionZones(content, object, flight) &&
      flight.objects.every(
        (other) =>
          other.kind !== "rock" ||
          worldDistance(flightWorldContext(flight), other, object) > other.radius + object.radius,
      )
    ) {
      canonicalObject(flight, object);
      flight.objects.push(object);
      existing.add(object.id);
    }
  });
}

/** The id of the platform guarding site `siteId`. */
export function sitePlatformId(siteId: string): string {
  return `platform:${siteId}`;
}

/**
 * A platform's escort ids (gameplay/ships.md "Platforms"): a worker's prefix names its body;
 * drones are numbered, as many as the platform's stable draw at `at` (worldEscortCount).
 */
export function platformEscortIds(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  at: Vec,
  platformId: string,
): string[] {
  const escort = PLATFORM_GUARDS.escorts[galaxy];
  if (!escort) {
    return [];
  }
  if (escort.archetype === "retaliator") {
    return [`${WORKER_ID_PREFIXES[escort.body]}${platformId}`];
  }
  return Array.from(
    { length: worldEscortCount(context, galaxy, "platform", at, platformId) },
    (_, index) => `${platformId}:drone:${index}`,
  );
}

/**
 * Each time a guarded site loads, an unseeded draw gives it a platform at `at`, facing
 * `PLATFORM_FACING`, with the galaxy's escort spread evenly around it from the side away from the
 * site's centre (gameplay/ships.md "Platforms"). The platform and its escort fly in one pack, so
 * they stream out together. An escort destroyed earlier in the flight leaves a casualty record and
 * is not placed again.
 */
function rollSiteGuard(
  content: GameContent,
  existing: Set<string>,
  flight: FlightState,
  siteId: string,
  center: Vec,
  at: Vec,
): void {
  const id = sitePlatformId(siteId);
  const escort = PLATFORM_GUARDS.escorts[flight.galaxy];
  if (!escort || existing.has(id) || Object.hasOwn(flight.world.notables, id)) {
    return;
  }
  const draw = encounterRandom(flight)();
  if (draw >= PLATFORM_GUARDS.chance) {
    return;
  }
  const packId = siteGuardPackId(siteId);
  // Below the chance the draw is uniform again, so the same draw picks the weapon variant.
  const platform = spawnEnemy(
    content,
    flight,
    "platform",
    id,
    at,
    packId,
    0,
    null,
    undefined,
    drawPlatformWeapon(() => draw / PLATFORM_GUARDS.chance),
  );
  platform.enemy!.facing = { ...PLATFORM_FACING };
  platform.persistent = false;
  flight.objects.push(platform);
  existing.add(id);
  const state = combat(flight);
  state.initialPackSizes[packId] = 1;
  const position = ROUTE_POSITION[flight.galaxy];
  const outward = Math.atan2(at.y - center.y, at.x - center.x);
  const ring =
    spacingRadius(position, platform.enemy!) +
    classSpacingRadius(position, escort.archetype) +
    escortTuning.stationGap;
  const ids = platformEscortIds(flightWorldContext(flight), flight.galaxy, at, id);
  const escortPack = escortPackId(packId);
  let placed = 0;
  ids.forEach((escortId, index) => {
    if (existing.has(escortId) || Object.hasOwn(flight.world.notables, escortId)) {
      return;
    }
    const angle = outward + ((index - (ids.length - 1) / 2) * 2 * Math.PI) / ids.length;
    const object = spawnEnemy(
      content,
      flight,
      escort.archetype,
      escortId,
      { x: at.x + Math.cos(angle) * ring, y: at.y + Math.sin(angle) * ring },
      escortPack,
      angle,
      // Drones keep station around their platform; a worker patrols its site.
      escort.archetype === "retaliator" ? null : id,
    );
    object.persistent = false;
    object.role = PLATFORM_ESCORT_ROLE;
    canonicalObject(flight, object);
    flight.objects.push(object);
    existing.add(escortId);
    placed++;
  });
  if (placed) {
    state.initialPackSizes[escortPack] = placed;
  }
}

/** The pack a site's platform flies in, with its escort in the pack's escort role. */
function siteGuardPackId(siteId: string): string {
  return `guard:${siteId}`;
}

/**
 * Needle's and Phantom's environmental wrecks: each wreck that has loaded since the last call
 * rolls its platform, placed the wreck's footprint, the platform's and a guard gap from the
 * wreck at a seeded angle. Phantom places none during its truce.
 */
function ensureWreckGuards(content: GameContent, flight: FlightState): void {
  if (!PLATFORM_GUARDS.wreckGalaxies.includes(flight.galaxy)) {
    return;
  }
  let loaded = loadedWrecks.get(flight);
  if (!loaded) {
    loaded = new Set();
    loadedWrecks.set(flight, loaded);
  }
  const quiet = phantomTruce(flight);
  const present = new Set<string>();
  let existing: Set<string> | undefined;
  for (const object of flight.objects) {
    const site = object.kind === "enemy" && object.hp > 0 && explorationWreckSite(object.id);
    if (!site) {
      continue;
    }
    present.add(object.id);
    if (loaded.has(object.id) || quiet) {
      continue;
    }
    loaded.add(object.id);
    existing ??= new Set(flight.objects.map(({ id }) => id));
    const position = ROUTE_POSITION[flight.galaxy];
    const reach =
      spacingRadius(position, object.enemy!) +
      spacingRadius(position, { archetype: "platform" }) +
      PLATFORM_GUARDS.wreckGap;
    const angle = enemyRandom(`wreck-guard:${object.id}`)() * 2 * Math.PI;
    const at = { x: object.x + Math.cos(angle) * reach, y: object.y + Math.sin(angle) * reach };
    rollSiteGuard(content, existing, flight, site, object, at);
  }
  // A wreck that streamed out rolls again the next time it loads.
  for (const id of loaded) {
    if (!present.has(id)) {
      loaded.delete(id);
    }
  }
}

const loadedWrecks = new WeakMap<FlightState, Set<string>>();

export const platformFreeFields = new WeakMap<FlightState, Set<string>>();
