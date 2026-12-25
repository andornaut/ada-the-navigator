/**
 * World generation around Ada: each new chunk's rocks, caches and ore fields, its stations, and
 * the ambient encounter groups rolled for each lattice cell, Cartwheel's patrols included.
 */
import { randomStream } from "@andornaut/game-kit/runtime/random";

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
import { ASTEROID_SHAPES, placementRadius } from "../asteroids.ts";
import {
  CARTWHEEL_MINING_PATROL,
  type CartwheelMiningPatrolPlan,
  type CartwheelMiningRockPath,
  cartwheelPatrolRockPaths,
  planCartwheelMiningPatrol,
} from "../cartwheel/patrol/index.ts";
import { planChunkCaches } from "../chunkCaches.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { layoutZoneRadius } from "../exclusionZones.ts";
import { explorationWreckSite } from "../explorationWrecks.ts";
import { FRIGATE_ESCORT_ROLE } from "../frigateEscorts.ts";
import {
  ambientPackId,
  encounterOf,
  escortPackId,
  liveEnemy,
  packMemberId,
  persistentObject,
  PLATFORM_ESCORT_ROLE,
  worldActivateFlightRegion,
} from "../geography.ts";
import { hostileStationContext } from "../hostileStations/placement/index.ts";
import { landmarkSites } from "../landmarks.ts";
import { clearNeedleEnemies, ensureNeedleDebris } from "../needle/contact/index.ts";
import { activeNeedleCourses } from "../needle/index.ts";
import {
  ORE_FIELD_CLEAR_RADIUS,
  ORE_FIELD_ROLE,
  type OreField,
  worldOreFieldsNear,
} from "../oreFields.ts";
import { nextPhantomBatchReserved } from "../phantom/reservations/index.ts";
import { discoveryCacheReach } from "../pickupBody.ts";
import { type Pieces, runPieces } from "../pieces.ts";
import { requiredRouteGeometry } from "../requiredRouteGeometry.ts";
import { requiredWorldPopulation } from "../requiredWorldReservations.ts";
import { MOVING_ROCK_PREFIX } from "../rockRicochet.ts";
import {
  worldEscortCount,
  worldFitsEncounter,
  worldSpawnerStage,
} from "../spawn/encounters/index.ts";
import {
  type ExclusionZone,
  planRegion,
  SpawnMemo,
  type SpawnPlacement,
  type SpawnRegion,
  type SpawnRules,
  warmRegion,
} from "../spawn/planner/index.ts";
import {
  chunkSpawnReach,
  spawnGatherReach,
  spawnMargin,
  worldSpawnExclusions,
  worldSpawnSites,
} from "../spawn/targets/index.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import {
  flightEncounterSeed,
  flightWorldContext,
  periodicWorldGrid,
  worldCell,
  worldCellAt,
  worldCellCenter,
  type WorldCellContext,
  worldCellKey,
  worldCellOrigin,
  worldCellsNear,
  worldDelta,
  worldDistance,
  type WorldGrid,
  worldPoint,
  wrapPoint,
} from "../world/index.ts";
import { ensureDebrisRivers } from "./debrisMotion.ts";
import {
  arrivalPoints,
  combat,
  pendingRequiredRoutes,
  questGuardPlacementContext,
} from "./flightShared.ts";
import {
  actorFootprint,
  canonicalObject,
  chunkIndexes,
  claimedOreFields,
  clearOf,
  clearOfExclusionZones,
  encounterRandom,
  flightSpawnRules,
  generatedChunks,
  initializingRequiredChapter,
  oreFieldClear,
  placeStation,
  planningRequiredWorld,
  requiredOccupants,
  spawnEnemy,
  spawnMemos,
} from "./placement.ts";

/**
 * Whether an object's footprint keeps clear of every landmark's charting range, so chunk
 * generation leaves the space around landmarks open (gameplay/quests.md "Landmarks").
 */
function clearOfLandmarks(object: SpaceObject, flight: FlightState): boolean {
  return landmarkSites(flight.galaxy).every((site) =>
    clearOf(flight, LANDMARK_TUNING.chart, site, object),
  );
}

const ASTEROID_SHAPE_LIST = [...ASTEROID_SHAPES.values()];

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

export function generate(
  content: GameContent,
  point: Vec,
  cartwheelHubKnown: boolean,
  flight: FlightState,
  view?: { viewportHeight?: number; viewportWidth?: number },
): void {
  if (!prepareGeneration(content, point, flight, view)) {
    return;
  }
  const existing = generateChunks(content, point, flight);
  // Encounter cells roll around Ada alone.
  runPieces(rollEncounterCells(content, point, existing, cartwheelHubKnown, flight));
}

/** The world `generate` makes around a point, its rocks planned a few layers a piece. */
export function* generatePieces(
  content: GameContent,
  point: Vec,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): Pieces {
  if (!prepareGeneration(content, point, flight)) {
    return;
  }
  yield;
  yield* warmChunks(content, point, flight);
  const existing = generateChunks(content, point, flight);
  yield;
  yield* rollEncounterCells(content, point, existing, cartwheelHubKnown, flight);
}

/** Everything a point's chunks keep clear of, or false while the flight generates nothing. */
function prepareGeneration(
  content: GameContent,
  point: Vec,
  flight: FlightState,
  view?: { viewportHeight?: number; viewportWidth?: number },
): boolean {
  if (
    planningRequiredWorld.has(flight) ||
    initializingRequiredChapter.has(flight) ||
    !nextPhantomBatchReserved(flight)
  ) {
    return false;
  }
  worldActivateFlightRegion(flightWorldContext(flight), content, point, flight);
  ensureStations(point, flight);
  ensureDebrisRivers(canonicalObject, content, point, flight, view);
  ensureNeedleDebris(content, flight);
  clearNeedleEnemies(flight);
  ensureWreckGuards(content, flight);
  return true;
}

/** The chunks within two of a point that the flight has not generated. */
function freshChunks(grid: WorldGrid, point: Vec, flight: FlightState): Vec[] {
  const generated = generatedChunks(flight);
  return [...worldCellsNear(grid, grid.pitch * GENERATED_CELLS, point)].filter(
    (cell) => !generated.has(worldCellKey(grid, cell)),
  );
}

/**
 * Plans the rocks of a point's fresh chunks, a few layers a piece, for the `generateChunks` that
 * follows to take.
 */
function* warmChunks(content: GameContent, point: Vec, flight: FlightState): Pieces {
  const grid = periodicWorldGrid(flightWorldContext(flight), content.tuning.chunkSize);
  const cells = freshChunks(grid, point, flight);
  if (!cells.length) {
    return;
  }
  const from = spawnMemos.get(flight);
  const { region } = rockRegion(content, grid, cells, point, flight);
  const state: Warmed = {
    done: false,
    from,
    key: worldCellKey(grid, worldCellAt(grid, point)),
    recorded: false,
    region: { ...region, memo: from?.clone() ?? new SpawnMemo() },
  };
  warmed.set(flight, state);
  while (!state.done) {
    yield;
    warmLayers(flight, state, LAUNCH_LAYERS);
  }
  yield;
}

/** Generates the chunks around a point and returns the ids then loaded. */
export function generateChunks(content: GameContent, point: Vec, flight: FlightState): Set<string> {
  const size = content.tuning.chunkSize;
  const generated = generatedChunks(flight);
  const existing = new Set(flight.objects.map((object) => object.id));
  const grid = periodicWorldGrid(flightWorldContext(flight), size);
  // Generated chunks may hold packs, whose sizes the combat record keeps.
  combat(flight);
  // Chunks within two of Ada's generate; a chunk's record lapses once any of it lies beyond the
  // simulation radius (geography.ts), so no content it held streams out while it is recorded.
  const fresh = freshChunks(grid, point, flight);
  // The new chunks' rocks are planned together, which shares the neighbourhood they depend on;
  // each plans as it would alone.
  const planned = plannedRocks(content, grid, fresh, point, flight);
  if (!fresh.length) {
    warmNextChunks(content, grid, point, flight);
  }
  for (const cell of fresh) {
    const key = worldCellKey(grid, cell);
    flight.chunks.push(key);
    generated.add(key);
    chunkIndexes.get(flight)!.length = flight.chunks.length;
    placeRocks(grid, worldCell(grid, cell), planned.get(key) ?? [], existing, flight);
    placeCaches(content, cell, existing, flight);
    placeOreFields(content, grid, cell, existing, flight);
  }
  return existing;
}

/**
 * The exclusion zones within `radius` of `point`: the seeded world's (station exclusion zones,
 * launch and arrival radii, landmarks, currents and ore fields), the exclusion zones of placed
 * stations and destinations, required routes and their hulls,
 * with each required hull's local admission neighbourhood for enemies, and the Needle channel.
 */
function flightSpawnExclusions(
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
    ),
    ...flight.objects.flatMap((object) => {
      if (object.id === SUNFLOWER_CAPITAL_BOSS.id && object.enemy && !object.enemy.salvaged) {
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

/**
 * Ada's clearance for rocks. It moves with her, so it removes the rocks of the chunks being
 * generated where they touch it and never shapes the neighbourhood plans that later chunks share.
 */
function playerClearance(content: GameContent, flight: FlightState): ExclusionZone {
  return {
    applies: ["rock", "moving"],
    rule: "player-clearance",
    shape: {
      kind: "disc",
      radius: content.tuning.exclusionRadius,
      x: flight.player.x,
      y: flight.player.y,
    },
  };
}

/**
 * The seeded rocks and moving rocks of `cells`, planned without enemy groups in one region around
 * them, as each chunk's placements by its key, in the chunk's own canonical frame. Rocks follow
 * the galaxy's seed alone. The region reuses the rock layers of earlier steps' regions, and the
 * memo forgets chunks beyond any region planned from here.
 */
function plannedRocks(
  content: GameContent,
  grid: WorldGrid,
  cells: readonly Vec[],
  point: Vec,
  flight: FlightState,
): Map<string, SpawnPlacement[]> {
  const byChunk = new Map<string, SpawnPlacement[]>();
  if (!cells.length) {
    return byChunk;
  }
  const { frame, home, margin, region, rules } = rockRegion(content, grid, cells, point, flight);
  // The plan warmed ahead left its layers in a copy of the memo, which takes the memo's place:
  // where a zone has changed since, or for another cell, the plan makes only the layers that
  // depend on it again.
  const ahead = warmed.get(flight);
  warmed.delete(flight);
  let memo = spawnMemos.get(flight);
  if (ahead && ahead.from === memo) {
    memo = ahead.region.memo;
  }
  memo ??= new SpawnMemo();
  spawnMemos.set(flight, memo);
  const { placements } = planRegion(
    rules,
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    { ...region, memo },
  );
  const farthest = Math.max(
    ...frame.map(({ cell }) => Math.max(Math.abs(cell.x - home.x), Math.abs(cell.y - home.y))),
  );
  memo.retain(worldCell(grid, home), Math.max(farthest, GENERATED_CELLS + 1) + margin);
  const shifts = new Map(
    frame.map(({ canonical, cell }) => [
      worldCellKey(grid, canonical),
      {
        x: (canonical.x - cell.x) * grid.pitch,
        y: (canonical.y - cell.y) * grid.pitch,
      },
    ]),
  );
  for (const placement of placements) {
    const shift = shifts.get(placement.chunk);
    if (shift) {
      const list = byChunk.get(placement.chunk) ?? [];
      list.push({ ...placement, x: placement.x + shift.x, y: placement.y + shift.y });
      byChunk.set(placement.chunk, list);
    }
  }
  return byChunk;
}

/** The region that plans the rocks of `cells` for a flight whose Ada is at `point`. */
function rockRegion(
  content: GameContent,
  grid: WorldGrid,
  cells: readonly Vec[],
  point: Vec,
  flight: FlightState,
) {
  // Each cell in one frame beside the point's cell, so the region stays whole across a seam.
  const home = worldCellAt(grid, point);
  const period = grid.periodCells;
  const unwrap = (value: number, from: number) =>
    period === undefined
      ? value
      : from +
        ((((value - from) % period) + period + Math.floor(period / 2)) % period) -
        Math.floor(period / 2);
  const frame = cells.map((cell) => ({
    canonical: worldCell(grid, cell),
    cell: { x: unwrap(cell.x, home.x), y: unwrap(cell.y, home.y) },
  }));
  const xs = frame.map(({ cell }) => cell.x);
  const ys = frame.map(({ cell }) => cell.y);
  const first = { x: Math.min(...xs), y: Math.min(...ys) };
  const columns = Math.max(...xs) - first.x + 1;
  const rows = Math.max(...ys) - first.y + 1;
  const rules = flightRockRules(flight);
  const margin = spawnMargin(rules);
  const corner = worldCellOrigin(grid, first);
  const centre = {
    x: corner.x + (columns * grid.pitch) / 2,
    y: corner.y + (rows * grid.pitch) / 2,
  };
  const reach = chunkSpawnReach(rules) + (Math.hypot(columns - 1, rows - 1) * grid.pitch) / 2;
  const region: SpawnRegion = {
    cell: { x: first.x - margin, y: first.y - margin },
    columns: columns + 2 * margin,
    exclusions: flightSpawnExclusions(content, flight, reach, centre),
    report: { cell: first, columns, neighbours: ["enemies"], rows },
    reportExclusions: [playerClearance(content, flight)],
    rows: rows + 2 * margin,
  };
  return { frame, home, margin, region, rules };
}

/** Rock layers planned ahead in one step. */
const WARM_LAYERS = 2;

/** Rock layers planned in one piece of a launch. */
const LAUNCH_LAYERS = 12;

/** A flight's rock layers planned ahead of the chunks Ada is heading for. */
interface Warmed {
  /** Whether no layer remains to plan. */
  done: boolean;
  /** Whether the region is recorded in the memo copy, which comes before any layer. */
  recorded: boolean;
  /** The flight's memo when the plan began, which the plan leaves as it is. */
  readonly from: SpawnMemo | undefined;
  /** The cell whose entry the plan is for. */
  readonly key: string;
  /** The region planned when Ada enters the cell, with a copy of `from` as its memo. */
  readonly region: SpawnRegion;
}

const warmed = new WeakMap<FlightState, Warmed>();

/**
 * Plans ahead, a few layers a step, the rocks of the chunks that generate when Ada enters the
 * cell she is heading for, in a copy of the flight's spawn memo. The next chunks to generate take
 * the copy and plan the same rocks from it, at the same step, as they would without it.
 */
function warmNextChunks(content: GameContent, grid: WorldGrid, point: Vec, flight: FlightState) {
  const from = spawnMemos.get(flight);
  const { x, y } = flight.velocity;
  if (!x && !y) {
    return;
  }
  const home = worldCellAt(grid, point);
  const origin = worldCellOrigin(grid, home);
  const local = worldDelta(flightWorldContext(flight), origin, point);
  // Steps to the cell's edge on each axis; the sooner edge leads to the next cell.
  const until = (offset: number, speed: number) =>
    speed > 0 ? (grid.pitch - offset) / speed : speed < 0 ? offset / -speed : Infinity;
  const next = worldCell(
    grid,
    until(local.x, x) <= until(local.y, y)
      ? { x: home.x + Math.sign(x), y: home.y }
      : { x: home.x, y: home.y + Math.sign(y) },
  );
  const key = worldCellKey(grid, next);
  let state = warmed.get(flight);
  if (state?.key !== key || state.from !== from) {
    const centre = worldCellCenter(grid, next);
    const generated = generatedChunks(flight);
    const cells: Vec[] = [];
    for (const cell of worldCellsNear(grid, grid.pitch * GENERATED_CELLS, centre)) {
      if (!generated.has(worldCellKey(grid, cell))) {
        cells.push(cell);
      }
    }
    if (!cells.length) {
      warmed.delete(flight);
      return;
    }
    const { region } = rockRegion(content, grid, cells, centre, flight);
    state = {
      done: false,
      from,
      key,
      recorded: false,
      // A plan for another cell from the same memo goes on in its copy, with the layers it has.
      region: {
        ...region,
        memo: (state?.from === from && state?.region.memo) || (from?.clone() ?? new SpawnMemo()),
      },
    };
    warmed.set(flight, state);
    return;
  }
  if (!state.done) {
    warmLayers(flight, state, WARM_LAYERS);
  }
}

/** Plans at most `layers` more; the copy, the record and the first layers each take their own step. */
function warmLayers(flight: FlightState, state: Warmed, layers: number): void {
  state.done = warmRegion(
    flightRockRules(flight),
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    state.region,
    state.recorded ? layers : 0,
  );
  state.recorded = true;
}

/**
 * Adds one chunk's planned rocks and moving rocks that are not already present or recorded as
 * removed. A rolled ambient group already loaded keeps its footprint: a rock that would meet it
 * is left out while the chunk is loaded, as the seeded planner kept rocks off its seeded groups.
 */
function placeRocks(
  grid: WorldGrid,
  cell: Vec,
  planned: readonly SpawnPlacement[],
  existing: Set<string>,
  flight: FlightState,
): void {
  const world = flightWorldContext(flight);
  const { gap } = flightSpawnRules(flight);
  const centre = worldCellCenter(grid, cell);
  const groups = flight.objects.flatMap((object) =>
    object.enemy?.packId?.startsWith(AMBIENT_PACK) &&
    worldDistance(world, object.enemy.home, centre) <= grid.pitch * 2
      ? [{ ...object.enemy.home, radius: actorFootprint(flight, object) }]
      : [],
  );
  for (const placement of planned) {
    if (
      groups.every(
        (member) =>
          worldDistance(world, member, placement) >= member.radius + placement.radius + gap,
      )
    ) {
      placeRock(placement, existing, flight);
    }
  }
}

const AMBIENT_PACK = ambientPackId("");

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
function* rollEncounterCells(
  content: GameContent,
  point: Vec,
  existing: Set<string>,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): Pieces {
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
      yield;
    }
  }
}

/**
 * One encounter lattice cell's group, drawn from the unseeded encounter source among the loaded
 * scenery, and never within Ada's two-chunk generation reach.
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
  // Loaded scenery blocks the group; rocks of chunks still to load give way to it (placeRocks).
  const placed: SpawnPlacement[] = flight.objects.flatMap((object, index) =>
    (object.kind === "rock" || object.kind === "debris") &&
    object.hp > 0 &&
    worldDistance(world, object, centre) <= radius
      ? [
          {
            category: "rock" as const,
            chunk: "",
            id: `loaded:${index}`,
            kind: object.kind,
            radius: placementRadius(object),
            ...worldPoint(world, centre, object),
          },
        ]
      : [],
  );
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
      sites: worldSpawnSites(world, flight.galaxy, radius + spawnGatherReach(rules), centre),
    },
    {
      cell,
      memberKey: `${cell.x},${cell.y}#${flight.nextId}`,
      placed,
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
      requiredSites.every(
        (site) =>
          worldDistance(world, field, site) >= ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2,
      ),
    fields,
    hubKnown: true,
    rocksNear: (field, radii) => cartwheelPatrolTerrain(content, field, radii, flight),
  });
  return result.status === "planned" ? result.plan : undefined;
}

/** Check seeded terrain beyond the active chunks before placing a patrol. */
function cartwheelPatrolTerrain(
  content: GameContent,
  field: Vec,
  radii: Readonly<{ homes: number; route: number }>,
  flight: FlightState,
): CartwheelMiningRockPath[] {
  const rocks = cartwheelPatrolRockPaths(placementRadius, field, radii.route, flight);
  const rules = flightRockRules(flight);
  const grid = periodicWorldGrid(flightWorldContext(flight), rules.chunkSize);
  const cell = worldCellAt(grid, field);
  const chunkReach = chunkSpawnReach(rules);
  // The reserved bypass excludes future ambient rocks when their chunks generate.
  // The pending rocks only need to leave the fighters' possible starting footprints clear.
  const span = Math.ceil((radii.homes + chunkReach) / grid.pitch);
  const radius = (span + 1) * grid.pitch * Math.SQRT2 + chunkReach;
  const generated = generatedChunks(flight);
  const { placements } = planRegion(
    rules,
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    {
      cell: { x: cell.x - span, y: cell.y - span },
      columns: span * 2 + 1,
      // A prediction of chunks not yet generated, with Ada's clearance where she is now.
      exclusions: [
        ...flightSpawnExclusions(content, flight, radius, field),
        playerClearance(content, flight),
      ],
      rows: span * 2 + 1,
      sites: worldSpawnSites(grid, flight.galaxy, radius + spawnGatherReach(rules), field),
    },
  );
  for (const placement of placements) {
    if (placement.category !== "rock" || generated.has(placement.chunk)) {
      continue;
    }
    const asteroid = ASTEROID_SHAPES.get(placement.shape!)!;
    const movement = placement.moving?.velocity;
    const footprint = placementRadius({
      asteroid: asteroid.id,
      kind: movement ? "debris" : "rock",
      radius: asteroid.radius,
    });
    if (worldDistance(grid, field, placement) > radii.homes + footprint) {
      continue;
    }
    rocks.push({
      id: movement ? MOVING_ROCK_PREFIX + placement.id : placement.id,
      radius: footprint,
      start: { x: placement.x, y: placement.y },
      unspawned: "ambient",
    });
  }
  for (const ore of worldOreFieldsNear(
    grid,
    flight.galaxy,
    radii.route + ORE_FIELD_CLEAR_RADIUS,
    field,
  )) {
    if (generated.has(worldCellKey(grid, worldCellAt(grid, ore)))) {
      continue;
    }
    for (const [index, rock] of ore.rocks.entries()) {
      const shape = ASTEROID_SHAPES.get(rock.asteroid)!;
      rocks.push({
        id: `${ore.id}:${index}`,
        radius: placementRadius({ asteroid: shape.id, kind: "rock", radius: shape.radius }),
        start: rock,
        unspawned: "fixed",
      });
    }
  }
  return rocks;
}

/** A planned rock as a static asteroid, or as moving debris with its planned velocity. */
function placeRock(placement: SpawnPlacement, existing: Set<string>, flight: FlightState): void {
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
  canonicalObject(flight, object);
  flight.objects.push(object);
  existing.add(id);
}

/**
 * A rolled enemy group as one fresh pack of members on its line and, for heavies, an escort pack.
 */
function placeGroup(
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
    field: byPosition(ASTEROID_FIELDS, flight.galaxy),
    galaxy: flight.galaxy,
    objectsPerChunk: tuning.objectsPerChunk,
    radius: tuning.rockRadius,
    seed: flight.seed,
    shapes: ASTEROID_SHAPE_LIST,
    shipRadius: tuning.shipRadius,
    size: content.tuning.chunkSize,
    spawnWeights: tuning.spawnWeights,
    x: cell.x,
    y: cell.y,
  });
  for (const cache of caches) {
    // One pickup drawn with the cache art (gameplay/rules.md "Space encounters and feedback").
    const object: SpaceObject = {
      amount: ECONOMY.discoveryStardust,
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
  const center = worldCellCenter(grid, cell);
  for (const field of worldOreFieldsNear(grid, flight.galaxy, grid.pitch, center)) {
    const owner = worldCellAt(grid, field);
    if (owner.x !== cell.x || owner.y !== cell.y) {
      continue;
    }
    if (claimedOreFields.get(flight) !== field.id) {
      placeOreField(content, field, existing, flight);
    }
  }
}

export function placeOreField(
  content: GameContent,
  field: OreField,
  existing: Set<string>,
  flight: FlightState,
): void {
  if (!oreFieldClear(field, flight)) {
    return;
  }
  const hp = byPosition(ASTEROID_FIELDS, flight.galaxy).hp;
  field.rocks.forEach((rock, index) => {
    const shape = ASTEROID_SHAPES.get(rock.asteroid)!;
    const object: SpaceObject = {
      ...rock,
      crystals: ASTEROID_ART.crystals.selection.oreField,
      hp: hp[shape.size],
      id: `${field.id}:${index}`,
      kind: "rock",
      radius: shape.radius,
      role: ORE_FIELD_ROLE,
    };
    if (
      !existing.has(object.id) &&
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
  // Each time the field loads, an unseeded draw gives it a platform; the mining patrol's field
  // and Captain Claim's never roll one.
  if (
    flight.cartwheelMiningPatrol?.plan.fieldId === field.id ||
    platformFreeFields.get(flight)?.has(field.id)
  ) {
    return;
  }
  rollSiteGuard(content, existing, flight, field.id, field, field.platformSite);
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
 * wreck at a seeded angle. Phantom places none once its chapter is complete.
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
  const quiet = flight.galaxy === 6 && flight.phantom?.phase === "salvaged";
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
