import { FNV_BASIS, fnv1a } from "@andornaut/game-kit/runtime/random";

/**
 * One flight step for the loaded enemies: sensing Ada, steering, aiming and firing, keeping clear
 * of scenery and one another, off-screen stepping, guard patrols and alerting packs.
 */
import { BOSS_SPACING } from "../../data/bossSpacing.ts";
import { WHIRLPOOL_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import {
  SHIP_IMPACT_HULL_DAMAGE,
  SHIP_IMPACT_SECONDS,
  SHIP_IMPACT_SHIELD_DAMAGE,
} from "../../data/collisionDamage.ts";
import type { EnemyActorKind } from "../../data/enemyActors.ts";
import { ENEMY_AIM, enemyCatalog, enemyOnly, enemyWeaponReach } from "../../data/enemyCatalog.ts";
import { ENEMY_SIZE_RATIOS } from "../../data/enemyDimensions.ts";
import { AMBIENT_PACK_PREFIX, ordinaryHeavy, retaliatorVariant } from "../../data/enemyIdentity.ts";
import { ENEMY_AVOIDANCE, ENEMY_KEEP_MOVING, MINING_HULLS } from "../../data/enemyNavigation.ts";
import { spacingRadius } from "../../data/enemySpacing.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP, PHANTOM_TUNING } from "../../data/phantom.ts";
import { PACK_ALERT_RADIUS, SIGHT_CHECK_SECONDS } from "../../data/ranges.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import { weaponAt } from "../../data/weaponCatalog.ts";
import { magnitude, toScreen } from "../../lib/index.ts";
import {
  circlingSide,
  createEnemy,
  type EnemyAttackOpportunity,
  enemyIntegrity,
  hullOffScreen,
  recordVelocity,
  retaliating,
  type StationGuardAnchor,
  stepEnemy,
  type VelocitySample,
  type ViewExtent,
  viewExtent,
  windowVelocity,
} from "../ai/index.ts";
import { worldNavigationQuery } from "../ai/worldNavigation/index.ts";
import { timeBossGap } from "../bossPursuit.ts";
import { partsReach, worldParts } from "../convex.ts";
import { worldFlowAt } from "../currents.ts";
import {
  hammerAllowsMount,
  mantaEscortCommand,
  mantaEscortMayFire,
} from "../earlyEncounterPatterns.ts";
import { EARLY_LANCE_MOUNT, earlyEncounterKind } from "../earlyEncounterRuntime.ts";
import { enemyPhysicalBody } from "../enemyBody.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { stepHullRecovery } from "../enemyHullRecovery.ts";
import { planEnemyProjectile } from "../enemyProjectiles.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import {
  FRIGATE_ESCORT_ROLE,
  frigateEscortStation,
  requiredFrigateEscortId,
} from "../frigateEscorts.ts";
import { encounterOf, worldRetainedPackMembers } from "../geography.ts";
import { guardApproach } from "../guardApproach.ts";
import { hostileStationContext } from "../hostileStations/placement/index.ts";
import { queueHostileStationReward } from "../hostileStations/reward/index.ts";
import { needleChannelContains } from "../needle/contact/index.ts";
import { activePhantomSong, phantomSongSpeed } from "../phantom/allies/index.ts";
import { questGuardAnchor, questGuardHomePorts } from "../questGuardPlacement.ts";
import { retaliatorAsteroidQuery } from "../retaliatorAsteroids.ts";
import { strikeRock } from "../rockRicochet.ts";
import { worldRegionalEngagementAdmissions } from "../spawn/encounters/index.ts";
import type { FlightEvent, FlightInput, FlightState, Shot, SpaceObject } from "../types.ts";
import { impactFamily } from "../weaponImpacts.ts";
import {
  canonicalPosition,
  flightWorldContext,
  worldDelta,
  worldDistance,
  worldPoint,
} from "../world/index.ts";
import { chargeEnemyBeam, rememberEarlyLance } from "./beams/enemyBeams.ts";
import { crossbowAttack, crossbowCycle } from "./crossbow.ts";
import { destroyEnemy, isExplorationWreck } from "./destruction.ts";
import { enemyRelease } from "./flightAudio.ts";
import {
  bounceShips,
  combat,
  damage,
  drawnOf,
  enemyRadiusForFlight,
  FLIGHT_START,
  frameOf,
  OFFSCREEN_STEP_DISTANCE,
  OFFSCREEN_STEP_SECONDS,
  questGuardPlacementContext,
  requiredPopulation,
  sceneryResolution,
} from "./flightShared.ts";
import { hit } from "./hitResolution.ts";
import { arrivalGraceActive as adaProtected } from "./lifecycle.ts";
import { planMantaEscorts } from "./mantaEscorts.ts";
import { minerInput } from "./minerPatrol.ts";
import { layMine } from "./mines.ts";
import { mountOrder, spacedAdmission, staggerGaps } from "./mountStagger.ts";
import { recordRingEmission } from "./ringEmissions.ts";
import { enemySpacing } from "./routeGuardPlacement.ts";
import { resolveScenery, sceneryBlocksFlightSegment } from "./sceneryResolution.ts";
import { meetsView, shipMass, shipSceneryContact } from "./viewEntry.ts";

/**
 * Ada's velocity history for enemy aim per flight, covering the longest mode window
 * (ENEMY_AIM.modeWindowSeconds). It is transient like the movement heading: a restored or new
 * flight starts it from her current velocity.
 */
const aimHistories = new WeakMap<FlightState, VelocitySample[]>();

/** Ada's mean velocity over each leading mode's window after `dt` more seconds at her velocity. */
function aimVelocities(dt: number, flight: FlightState): { lead: Vec; trend: Vec } {
  const history = aimHistories.get(flight) ?? [];
  aimHistories.set(flight, history);
  recordVelocity(dt, flight.velocity, history);
  if (!history.length) {
    return { lead: { ...flight.velocity }, trend: { ...flight.velocity } };
  }
  return {
    lead: windowVelocity(ENEMY_AIM.modeWindowSeconds.lead, history),
    trend: windowVelocity(ENEMY_AIM.modeWindowSeconds.trend, history),
  };
}

/** Ships too heavy to drift with a current, and the fixed platform. */
const DRIFT_PROOF: readonly EnemyActorKind[] = ["frigate", "capital", "platform", "hostileStation"];

/** Navigation accepts canonical geometry validity but never selects or applies a home. */
function guardPatrolFrame(
  content: GameContent,
  flight: FlightState,
  guard: SpaceObject,
): StationGuardAnchor | undefined {
  if (guard.enemy?.archetype !== "frigate" || guard.routeId === undefined) {
    return undefined;
  }
  const context = questGuardPlacementContext(content, flight);
  const ports = questGuardHomePorts(context);
  const site = ports.resolveSite(flight, guard.routeId);
  const world = flightWorldContext(flight);
  if (!site || !ports.validHome(world, site, guard, guard.enemy.home)) {
    return undefined;
  }
  const anchor = questGuardAnchor(context, guard);
  return anchor ? { ...anchor, center: worldPoint(world, guard, anchor.center) } : undefined;
}

/** World units within which a ship already counts as touching a peer or exclusion zone. */
const CONTACT_SLACK = 0.5;

/**
 * A powered enemy's velocity for one movement substep (gameplay/ships.md "Keep moving"): a peer
 * or protected-area contact never stops it. It slides along the contact at least at `floor` speed, two ships head
 * on turn the same way round it and pass, wedged between peers it leaves along their mean contact
 * direction, and at a Phantom blockade's reach it turns along the limit.
 */
function keepClear(
  content: GameContent,
  flight: FlightState,
  blockade: boolean,
  floor: number,
  velocity: Vec,
  drift: Vec,
  dt: number,
  object: SpaceObject,
  bodies: readonly SpaceObject[],
): Vec {
  const enemy = object.enemy!;
  // A ship pressing its request into a contact would otherwise slide ever slower.
  const speed = Math.max(Math.hypot(velocity.x, velocity.y), floor);
  if (!speed) {
    return velocity;
  }
  const world = flightWorldContext(flight);
  /** `velocity` without its component into `normal` at `speed`, else along it on `side`. */
  const slide = (side: number, normal: Vec, current: Vec): Vec => {
    const into = current.x * normal.x + current.y * normal.y;
    if (into >= 0 && (current.x || current.y)) {
      return current;
    }
    const along = { x: current.x - into * normal.x, y: current.y - into * normal.y };
    const size = Math.hypot(along.x, along.y);
    const course =
      size > speed / 2
        ? { x: along.x / size, y: along.y / size }
        : { x: -normal.y * side, y: normal.x * side };
    // Canonicalize zero on axis-aligned slides so JSON saves preserve the velocity.
    return { x: course.x * speed + 0, y: course.y * speed + 0 };
  };
  let next = velocity;
  const ahead = { x: object.x + (next.x + drift.x) * dt, y: object.y + (next.y + drift.y) * dt };
  /** Within `reach` of `other` after this step, or touching it already. */
  const touches = (other: SpaceObject, reach: number): boolean =>
    worldDistance(world, other, ahead) < reach ||
    worldDistance(world, other, object) <= reach + CONTACT_SLACK;
  // Peers and exclusion zones it would enter or already touches all count as contacts, so a
  // slide off one never runs into another.
  const normals = bodies.flatMap((other) => {
    if (other === object) {
      return [];
    }
    const zone = exclusionZoneRadius(content, other);
    const contact =
      zone !== null
        ? touches(other, zone + object.radius)
        : other.kind === "enemy" &&
          other.hp > 0 &&
          !other.enemy?.salvaged &&
          touches(other, enemySpacing(object, other)) &&
          !isExplorationWreck(flight, other);
    if (!contact) {
      return [];
    }
    const away = worldDelta(world, other, object);
    const size = Math.hypot(away.x, away.y);
    return size ? [{ x: away.x / size, y: away.y / size }] : [];
  });
  if (normals.length === 1) {
    // Head on, both ships turn the same way round the contact, so they pass rather than pair.
    next = slide(1, normals[0]!, next);
  } else if (normals.length > 1) {
    // Wedged between peers, it leaves along the mean of the contact normals.
    const out = normals.reduce((sum, normal) => ({ x: sum.x + normal.x, y: sum.y + normal.y }), {
      x: 0,
      y: 0,
    });
    const size = Math.hypot(out.x, out.y);
    next = size
      ? { x: (out.x / size) * speed, y: (out.y / size) * speed }
      : slide(1, normals[0]!, next);
  }
  if (blockade && !enemy.fleeing) {
    const offset = worldDelta(world, enemy.home, {
      x: object.x + (next.x + drift.x) * dt,
      y: object.y + (next.y + drift.y) * dt,
    });
    const reach = Math.hypot(offset.x, offset.y);
    if (reach >= PHANTOM_TUNING.blockadeReach && reach > 0) {
      next = slide(circlingSide(enemy), { x: -offset.x / reach, y: -offset.y / reach }, next);
    }
  }
  return next;
}

function phantomBlockade(galaxy: GalaxyNumber, object: SpaceObject): boolean {
  return galaxy === 6 && PHANTOM_DESTINATIONS.some((id) => id === object.routeId);
}

/**
 * Each enemy checks line of sight to Ada at 10 Hz, by its own age, and holds the last result
 * between checks in its saved state; nothing sees her beyond its perception, which needs no check.
 */
function enemySees(flight: FlightState, perception: number, object: SpaceObject): boolean {
  const world = flightWorldContext(flight);
  const state = object.enemy!;
  if (worldDistance(world, object, flight.player) > perception) {
    delete state.lineOfSight;
    return false;
  }
  const held = state.lineOfSight;
  if (held && held.age <= state.age && state.age - held.age < SIGHT_CHECK_SECONDS - 1e-9) {
    return held.clear;
  }
  const clear = !sceneryBlocksFlightSegment(sceneryResolution, world, flight, {
    clearance: 0,
    from: object,
    to: worldPoint(world, object, flight.player),
  });
  state.lineOfSight = { age: state.age, clear };
  return clear;
}

/** The fastest a contact moves a ship out of scenery, in world units a second. */
const CONTACT_PUSH_SPEED = 720;

/** The widest detour the steering grid offers, in radians, with room for rounding. */
const WIDEST_DETOUR =
  ((Math.ceil(ENEMY_AVOIDANCE.steeringDirections / 4) - 1) * Math.PI * 2) /
    ENEMY_AVOIDANCE.steeringDirections +
  1e-9;

/**
 * Whether the ship in `slot` of the stepped order chooses its obstacle course in the slice that
 * ends at the flight's time. Slots take turns, so a slice carries only a share of the ships.
 */
export function courseChoiceDue(
  flight: Pick<FlightState, "time">,
  sliceDt: number,
  slot: number,
): boolean {
  const turns = Math.max(1, Math.round(ENEMY_AVOIDANCE.courseSeconds / sliceDt));
  return (Math.round(flight.time / sliceDt) + slot) % turns === 0;
}

function offscreenStepDue(flight: FlightState, sliceDt: number, id: string): boolean {
  const offset = (fnv1a(FNV_BASIS, id) % 1000) / 1000;
  const tick = (time: number) => Math.floor(time / OFFSCREEN_STEP_SECONDS + offset);
  return tick(flight.time) !== tick(flight.time - sliceDt);
}

/** Running flight seconds between first view of a joining ambient group and its first fire. */
const AMBIENT_ENTRY_GRACE = 1.5;

function startAmbientEntryGrace(
  view: ViewExtent,
  flight: FlightState,
  objects: readonly SpaceObject[],
): void {
  const entry = flight.combat?.ambientFireAt;
  if (!entry) {
    return;
  }
  const world = flightWorldContext(flight);
  for (const object of objects) {
    const pack = object.enemy?.packId;
    if (!pack || entry[encounterOf(pack)] !== null) {
      continue;
    }
    const { x, y } = toScreen(worldDelta(world, flight.player, object));
    const { radius } = object;
    if (
      x >= -view.left - radius &&
      x <= view.right + radius &&
      y >= -view.top - radius &&
      y <= view.bottom + radius
    ) {
      entry[encounterOf(pack)] = flight.time + AMBIENT_ENTRY_GRACE;
    }
  }
}

export function enemies(
  viewport: {
    readonly safeArea?: FlightInput["safeArea"];
    readonly viewportHeight: number;
    readonly viewportWidth: number;
  },
  content: GameContent,
  sliceDt: number,
  playerDisplacement: Vec,
  admitEnemy: FlightInput["admitEnemy"],
  bossPursuit: FlightInput["bossPursuit"],
  flight: FlightState,
  events: FlightEvent[],
  shotDelays: Map<string, number>,
): ReadonlySet<SpaceObject> | undefined {
  // Once the flagship is salvaged Phantom's drones stand down: they patrol home and never fire.
  const standDown = flight.galaxy === 6 && flight.phantom?.phase === "salvaged";
  if (standDown) {
    flight.shots = flight.shots.filter((shot) => !shot.enemy);
    if (flight.pendingPellets) {
      flight.pendingPellets = flight.pendingPellets.filter(({ shot }) => !shot.enemy);
    }
    flight.mines = [];
    for (const object of flight.objects) {
      if (object.enemy) {
        object.enemy.engaged = false;
      }
    }
  }
  const adaVelocity = aimVelocities(sliceDt, flight);
  // The visible game area around Ada, inside the device-safe insets, whose edge caps each
  // preferred range.
  const gameArea = viewExtent(viewport, viewport.safeArea);
  // Powered-down hulks and exploration wrecks stay clear of combat steering and fire.
  const objects = flight.objects.filter(
    (object) =>
      object.kind === "enemy" &&
      object.hp > 0 &&
      !object.enemy?.salvaged &&
      !isExplorationWreck(flight, object),
  );
  let withheld: Set<SpaceObject> | undefined;
  for (const object of objects) {
    // Legacy saved ships gain canonical state without resetting their damage or identity.
    if (!object.enemy) {
      object.enemy = createEnemy(
        enemyCatalog.fighter,
        { archetype: "fighter", id: object.id, packId: null, phase: 0 },
        object,
      );
      object.enemy.hp = object.hp;
      // Its saved damage is not a fresh hit.
      object.enemy.tactic.integrity = enemyIntegrity(object.enemy);
    }
    if (admitEnemy?.(flight, object) === false) {
      (withheld ??= new Set()).add(object);
      // A previously engaged actor must also forget its last target or it can keep investigating.
      object.enemy.engaged = false;
      object.enemy.lastSeen = null;
    }
    // Hit circles follow the catalog, so saves from earlier sizes adopt the current ones.
    object.radius = enemyRadiusForFlight(
      flight,
      object.enemy,
      content.tuning.flight.shipRadius * ENEMY_SIZE_RATIOS[object.enemy.archetype],
    );
  }
  startAmbientEntryGrace(gameArea, flight, objects);
  const loadedPeers = objects.flatMap((object) => (object.enemy ? [object.enemy] : []));
  const loadedPackMembers: Record<string, number> = Object.create(null);
  for (const peer of loadedPeers) {
    if (peer.hp > 0 && peer.packId !== null) {
      loadedPackMembers[peer.packId] = (loadedPackMembers[peer.packId] ?? 0) + 1;
    }
  }
  Object.freeze(loadedPackMembers);
  const peers = loadedPeers.filter((peer) => peer.hp > 0 && !peer.disabled);
  const visibility = new Map(
    objects.map(
      (object) =>
        [
          object.id,
          enemySees(
            flight,
            enemyEquipmentDefinition(flight.galaxy, object.enemy!).perception,
            object,
          ),
        ] as const,
    ),
  );
  const screen = {
    ...flightWorldContext(flight),
    player: flight.player,
    routePosition: ROUTE_POSITION[flight.galaxy],
    view: gameArea,
  };
  timeBossGap(
    { dt: sliceDt, shipOnScreen: () => peers.some((peer) => !hullOffScreen(screen, peer)) },
    flight,
  );
  const pursuitOf = bossPursuit?.(flight);
  // The exclusion zones, found once a step when a ship first needs a way round them.
  let zones: { radius: number; x: number; y: number }[] | undefined;
  const targetableForRecovery = !adaProtected(flight);
  for (const object of objects) {
    stepHullRecovery(
      content,
      flight,
      targetableForRecovery && (visibility.get(object.id) === true || retaliating(object.enemy!)),
      object,
    );
  }
  const eligible = new Set(
    objects
      .filter((object) => {
        const definition = enemyEquipmentDefinition(flight.galaxy, object.enemy!);
        return (
          !withheld?.has(object) &&
          definition.aggression === "sight" &&
          visibility.get(object.id) &&
          !adaProtected(flight)
        );
      })
      .map((object) => object.id),
  );
  const admissions = worldRegionalEngagementAdmissions(
    hostileStationContext(flight),
    SPAWNER_POLICIES[flight.galaxy],
    requiredPopulation(flight).filter((object) => !isExplorationWreck(flight, object)),
    eligible,
    flight.player,
  );
  const activeSong = activePhantomSong(flight.phantom?.allies ?? []);
  let industrialAsteroids: ReturnType<typeof retaliatorAsteroidQuery> | undefined;
  const dormantPackMembers = worldRetainedPackMembers(flightWorldContext(flight), content, flight);
  const spotters: SpaceObject[] = [];
  // Navigation steers only around live rocks and debris, gathered once for every ship's query.
  const scenery = flight.objects.filter(
    (object) => object.hp > 0 && (object.kind === "rock" || object.kind === "debris"),
  );
  // Only ships and exclusion zones block or turn a ship; the flight's order among them holds.
  let bodies: readonly SpaceObject[] = [];
  let bodiesOf: readonly SpaceObject[] | undefined;
  let bodiesCount = 0;
  let slot = -1;
  for (const object of objects) {
    slot++;
    const far =
      worldDistance(flightWorldContext(flight), object, flight.player) > OFFSCREEN_STEP_DISTANCE &&
      !object.enemy?.engaged &&
      earlyEncounterKind(flight.galaxy, object.id) === undefined &&
      object.enemy?.escortOf === null &&
      !phantomBlockade(flight.galaxy, object);
    if (far && !offscreenStepDue(flight, sliceDt, object.id)) {
      continue;
    }
    const dt = far ? OFFSCREEN_STEP_SECONDS : sliceDt;
    const state = object.enemy!;
    // Out of view a ship passes through everything; it meets the world again as it comes near.
    const near = meetsView(content, flight, objects, object);
    const wasEngaged = state.engaged;
    const base = enemyEquipmentDefinition(flight.galaxy, state);
    const blockade = phantomBlockade(flight.galaxy, object);
    const song = phantomSongSpeed(activeSong, object);
    const definition =
      song === 1
        ? base
        : { ...base, physics: { ...base.physics, maxSpeed: base.physics.maxSpeed * song } };
    const combatAllowed = !standDown && !withheld?.has(object);
    const targetable = combatAllowed && !adaProtected(flight);
    const visible = visibility.get(object.id)!;
    const summoned = combatAllowed && flight.summonedGuards?.includes(object.id) === true;
    const pursuit = targetable ? pursuitOf?.(object) : undefined;
    const before = { x: object.x, y: object.y };
    const pack = state.packId;
    if (
      state.escortOf !== null &&
      pack?.startsWith(AMBIENT_PACK_PREFIX) &&
      !objects.some(({ enemy, hp, id }) => id === state.escortOf && hp > 0 && !enemy?.disabled)
    ) {
      const encounter = encounterOf(pack);
      // A shared escort follows a surviving heavy from its own encounter.
      if (encounter !== pack) {
        const survivor = objects.find(
          ({ enemy, hp }) =>
            hp > 0 &&
            enemy?.packId === encounter &&
            ordinaryHeavy(enemy.archetype) &&
            !enemy.disabled,
        );
        if (survivor) {
          state.escortOf = survivor.id;
        }
      }
    }
    const escortLeader =
      object.role === FRIGATE_ESCORT_ROLE
        ? flight.objects.find(
            (other) => other.id === state.escortOf && other.hp > 0 && !other.enemy?.disabled,
          )
        : undefined;
    // A summoned guard beyond its perception flies to where it last knew Ada to be.
    const approach = escortLeader
      ? frigateEscortStation(ROUTE_POSITION[flight.galaxy], escortLeader, state.phase)
      : summoned &&
          worldDistance(flightWorldContext(flight), object, flight.player) > definition.perception
        ? (state.lastSeen ?? flight.player)
        : flight.player;
    const industrialVariant = retaliatorVariant(state);
    const minerOffset =
      industrialVariant && MINING_HULLS.includes(industrialVariant)
        ? spacingRadius(ROUTE_POSITION[flight.galaxy], state) + ENEMY_KEEP_MOVING.edgeGap
        : null;
    // A ship near Ada holds its obstacle course between its turns to choose one. A turn beyond
    // the widest detour that is no reversal leaves a berth the ship lost, which each step checks.
    const turn = Math.abs(state.avoidTurn ?? 0);
    const courseHeld =
      near &&
      !far &&
      (turn <= WIDEST_DETOUR || turn === Math.PI) &&
      !courseChoiceDue(flight, sliceDt, slot);
    const navigationQuery =
      courseHeld || !near
        ? undefined
        : worldNavigationQuery(
            {
              ...flightWorldContext(flight),
              drawnOf: (entry) => drawnOf(flight, entry),
              drawnReach: sceneryResolution.drawnReach,
              frameOf: (entry) => frameOf(flight, entry),
              // A miner checks its traced rock at the edge gap instead of the avoidance berths.
              ...(minerOffset !== null && state.miner?.rock
                ? { traced: { clearance: ENEMY_KEEP_MOVING.edgeGap / 2, id: state.miner.rock } }
                : {}),
            },
            scenery,
            definition,
            ROUTE_POSITION[flight.galaxy],
            { ...state, position: before, radius: object.radius },
          );
    const stationGuardAnchor = guardPatrolFrame(content, flight, object);
    const industrialBody = industrialVariant
      ? enemyPhysicalBody(ROUTE_POSITION[flight.galaxy], state)
      : null;
    const industrialInput =
      industrialVariant && definition.navigation && industrialBody
        ? { physicalReach: partsReach(worldParts(industrialBody)) }
        : undefined;
    const minerFacts =
      minerOffset !== null && definition.navigation
        ? minerInput(
            sceneryResolution,
            content,
            flight,
            () =>
              (industrialAsteroids ??= retaliatorAsteroidQuery(
                flightWorldContext(flight),
                content.tuning.chunkSize,
                flight.objects,
              )),
            minerOffset,
            object,
          )
        : undefined;
    // Small craft drift with a current; frigates, capitals and platforms are too heavy.
    const drift = DRIFT_PROOF.includes(state.archetype)
      ? { x: 0, y: 0 }
      : worldFlowAt(flightWorldContext(flight), flight.galaxy, object);
    const kind = earlyEncounterKind(flight.galaxy, object.id);
    if (kind === "hammer" && !state.earlyEncounter) {
      state.earlyEncounter = { kind, phase: "ready" };
    }
    if (
      kind === "crossbow" &&
      !state.earlyEncounter &&
      (state.engaged || admissions.has(object.id))
    ) {
      state.earlyEncounter = crossbowCycle(flight, object, 0);
    }
    const early = state.earlyEncounter;
    const lanceAvailable =
      early?.kind === "hammer" &&
      !state.disabled &&
      definition.hardpoints.some(
        (part) =>
          part.id === EARLY_LANCE_MOUNT &&
          part.kind === "weapon" &&
          part.fire.weapon === "chargedLance",
      ) &&
      state.hardpoints.some((part) => part.id === EARLY_LANCE_MOUNT);
    if (early?.kind === "hammer" && early.phase === "ready" && !lanceAvailable) {
      state.earlyEncounter = { kind: "hammer", phase: "complete" };
    }
    const manta = escortLeader?.id === WHIRLPOOL_CAPITAL_BOSS.id ? escortLeader : undefined;
    if (
      manta?.enemy &&
      !manta.enemy.earlyEncounter &&
      (manta.enemy.engaged || admissions.has(manta.id))
    ) {
      const escortPlan = planMantaEscorts(sceneryResolution, FLIGHT_START, flight, manta);
      if (escortPlan) {
        manta.enemy.earlyEncounter = { ...escortPlan, kind: "manta" };
      }
    }
    const mantaState = manta?.enemy?.earlyEncounter;
    const escort =
      manta && state.id === requiredFrigateEscortId(manta.id, 0)
        ? 0
        : manta && state.id === requiredFrigateEscortId(manta.id, 1)
          ? 1
          : undefined;
    const command =
      escort !== undefined && mantaState?.kind === "manta"
        ? mantaEscortCommand(mantaState, { escort, leader: manta! })
        : undefined;
    let firstTellDue = false;
    let lanceFailed = false;
    // The flagship keeps only its mounts of each weapon apart.
    const spacing =
      flight.galaxy === 6 && object.id === PHANTOM_FLAGSHIP
        ? { gaps: staggerGaps(definition) }
        : BOSS_SPACING[object.id];
    const allowAttack =
      kind === "crossbow"
        ? spacedAdmission(
            { ...spacing, gaps: [...(spacing?.gaps ?? []), ...staggerGaps(definition)] },
            definition,
            object,
            (attack) =>
              crossbowAttack(
                { content, flight, viewportWidth: viewport.viewportWidth },
                object,
                attack,
              ),
          )
        : early?.kind === "hammer" && early.phase !== "complete"
          ? (attack: EnemyAttackOpportunity) => {
              const allowed =
                !firstTellDue &&
                hammerAllowsMount({ lanceAvailable, phase: early.phase }, attack.hardpointId);
              if (allowed && lanceAvailable && attack.hardpointId === EARLY_LANCE_MOUNT) {
                if (!magnitude(attack.aim)) {
                  lanceFailed = true;
                  return false;
                }
                firstTellDue = true;
              }
              return allowed;
            }
          : escort !== undefined && mantaState?.kind === "manta"
            ? (attack: EnemyAttackOpportunity) =>
                mantaEscortMayFire(mantaState.elapsed + attack.delay, escort)
            : spacing && spacedAdmission(spacing, definition, object, () => true);
    const fireAt = pack === null ? undefined : flight.combat?.ambientFireAt?.[encounterOf(pack)];
    const fireDelay =
      fireAt === null
        ? Infinity
        : fireAt === undefined
          ? 0
          : Math.max(0, fireAt - (flight.time - dt));
    const intent = stepEnemy(
      definition,
      {
        ...flightWorldContext(flight),
        adaWidth: content.tuning.flight.shipRadius * 2,
        aim: ENEMY_AIM.aim[ROUTE_POSITION[flight.galaxy]],
        ...(allowAttack ? { allowAttack } : {}),
        ...(spacing ? { mountOrder: mountOrder(spacing, definition, object) } : {}),
        dormantPackMembers,
        dt,
        enemyDrift: drift,
        engagementHeld: !admissions.has(object.id),
        fireDelay,
        ...(command ? { escortTarget: command.target } : {}),
        initialPackSizes: combat(flight).initialPackSizes,
        loadedPackMembers,
        ...(minerFacts ? { miner: minerFacts } : {}),
        ...(navigationQuery ? { navigationQuery } : {}),
        ...(courseHeld ? { navigationHeld: true as const } : {}),
        ...(near ? {} : { passes: true }),
        packSpacing: SPAWNER_POLICIES[flight.galaxy].memberSpacing,
        peers,
        player: flight.player,
        playerDisplacement,
        playerTrend: adaVelocity.trend,
        playerVelocity: adaVelocity.lead,
        ...(pursuit ? { pursuit } : {}),
        ...(blockade ? { pursuitHomeRadius: PHANTOM_TUNING.blockadeReach } : {}),
        routePosition: ROUTE_POSITION[flight.galaxy],
        ...(industrialInput ? { retaliatorNavigation: industrialInput } : {}),
        ...(stationGuardAnchor ? { stationGuardAnchor } : {}),
        summoned,
        // The flagship keeps its siege speed and leash, so it does not close.
        ...(summoned || (pursuit && !(pursuit === "knows" && state.archetype === "capital"))
          ? {
              summonTarget: guardApproach(
                flightWorldContext(flight),
                (zones ??= flight.objects.flatMap((other) => {
                  const radius = exclusionZoneRadius(content, other);
                  return radius === null ? [] : [{ radius, x: other.x, y: other.y }];
                })),
                pursuit ? flight.player : approach,
                object,
              ),
            }
          : {}),
        targetable,
        view: gameArea,
        visibility: visible ? "visible" : "occluded",
      },
      { ...state, position: { x: object.x, y: object.y } },
    );
    const launchVelocity = { ...intent.velocity };
    object.enemy = intent.state;
    if (!wasEngaged && intent.state.engaged && !summoned && visible) {
      spotters.push(object);
    }
    if (lanceFailed) {
      object.enemy.earlyEncounter = { kind: "hammer", phase: "complete" };
    }
    if (intent.effects.defeated) {
      queueHostileStationReward(flight, events, object, content);
      destroyEnemy(object, flight);
      events.push({ id: object.id, type: "enemyDestroyed" });
      continue;
    }
    // Neither scenery nor a peer moves a stationary hull, which holds its place.
    const stationary = definition.behaviour.kind === "stationary";
    let velocity = stationary ? { x: 0, y: 0 } : intent.velocity;
    // Only a ship under power slides along a peer or a limit; one coasting keeps to its physics.
    const powered =
      definition.navigation !== null && !intent.effects.disabled && !intent.effects.movementStopped;
    // A ship and a rock share a contact by their masses (gameplay/rules.md "Contact by mass"),
    // which never leaves the ship faster than its top speed or its speed before.
    const onContact = (normal: Vec, surface: Vec, rock: SpaceObject): void => {
      const limit = Math.max(definition.physics.maxSpeed, magnitude(velocity));
      const struck = strikeRock(
        content.tuning.flight.rockRicochet,
        shipMass(ROUTE_POSITION[flight.galaxy], object),
        normal,
        surface,
        velocity,
        rock,
      );
      const speed = magnitude(struck);
      velocity =
        speed > limit ? { x: (struck.x * limit) / speed, y: (struck.y * limit) / speed } : struck;
      object.enemy!.velocity = { ...velocity };
    };
    const steps = stationary
      ? 0
      : !near
        ? 1
        : Math.max(1, Math.ceil((Math.hypot(velocity.x + drift.x, velocity.y + drift.y) * dt) / 4));
    object.enemy.velocity = { ...velocity };
    // A wreck, drop or arrival during the loop changes the objects, so they are listed again.
    if (bodiesOf !== flight.objects || bodiesCount !== flight.objects.length) {
      bodiesOf = flight.objects;
      bodiesCount = bodiesOf.length;
      bodies = bodiesOf.filter(
        (other) => other.kind === "enemy" || exclusionZoneRadius(content, other) !== null,
      );
    }
    for (let i = 0; i < steps; i++) {
      if (powered) {
        velocity = keepClear(
          content,
          flight,
          Boolean(blockade),
          definition.physics.maxSpeed * intent.effects.thrust * ENEMY_KEEP_MOVING.minimumShare,
          velocity,
          drift,
          dt / steps,
          object,
          near ? bodies : [],
        );
      }
      object.enemy.velocity = { ...velocity };
      /** A live peer blocks `point`, unless the move takes the ships apart. */
      const peerBlocks = (point: Vec): boolean =>
        bodies.some(
          (other) =>
            other !== object &&
            exclusionZoneRadius(content, other) === null &&
            other.kind === "enemy" &&
            other.hp > 0 &&
            !other.enemy?.salvaged &&
            worldDistance(flightWorldContext(flight), other, point) < enemySpacing(object, other) &&
            worldDistance(flightWorldContext(flight), other, point) <=
              worldDistance(flightWorldContext(flight), other, object) &&
            !isExplorationWreck(flight, other),
        );
      // A powered ship sliding along a contact moves on both axes at once, since one axis of a
      // slide alone closes on the peer.
      const sliding =
        near &&
        powered &&
        !peerBlocks({
          x: object.x + ((velocity.x + drift.x) * dt) / steps,
          y: object.y + ((velocity.y + drift.y) * dt) / steps,
        });
      for (const axis of ["x", "y"] as const) {
        const point = { x: object.x, y: object.y };
        point[axis] += ((velocity[axis] + drift[axis]) * dt) / steps;
        if (blockade && !object.enemy.fleeing) {
          const offset = worldDelta(flightWorldContext(flight), object.enemy.home, point);
          const reach = magnitude(offset);
          if (reach > PHANTOM_TUNING.blockadeReach) {
            point.x = object.enemy.home.x + (offset.x / reach) * PHANTOM_TUNING.blockadeReach;
            point.y = object.enemy.home.y + (offset.y / reach) * PHANTOM_TUNING.blockadeReach;
          }
        }
        const blocked =
          near &&
          (needleChannelContains({ radius: object.radius }, flight, point) ||
            bodies.some((other) => {
              const zone = exclusionZoneRadius(content, other);
              const reach = worldDistance(flightWorldContext(flight), other, point);
              // A ship already inside a zone's edge, pushed there by scenery, may still move out.
              return (
                other !== object &&
                zone !== null &&
                reach < zone + object.radius &&
                reach <= worldDistance(flightWorldContext(flight), other, object)
              );
            }) ||
            (!sliding && peerBlocks(point)));
        if (!blocked) {
          object[axis] = point[axis];
        } else {
          object.enemy.velocity[axis] = 0;
        }
      }
      if (!near) {
        continue;
      }
      const point = { x: object.x, y: object.y };
      const { contactOf, reach } = shipSceneryContact(flight, object);
      resolveScenery(
        sceneryResolution,
        flight,
        contactOf,
        onContact,
        point,
        undefined,
        undefined,
        reach,
      );
      // A ship wedged between rocks leaves them over several steps rather than jump in view.
      const moved = { x: point.x - object.x, y: point.y - object.y };
      const share = Math.min(1, (CONTACT_PUSH_SPEED * dt) / steps / (magnitude(moved) || 1));
      object.x += moved.x * share;
      object.y += moved.y * share;
    }
    canonicalPosition(flight, object);
    object.enemy.position = { x: object.x, y: object.y };
    // A closing hull impact damages both ships at most once per SHIP_IMPACT_SECONDS.
    if (
      near &&
      bounceShips(content, flight, object) &&
      flight.time - (flight.lastShipImpact ?? -Infinity) >= SHIP_IMPACT_SECONDS - 1e-9
    ) {
      flight.lastShipImpact = flight.time;
      damage(SHIP_IMPACT_SHIELD_DAMAGE, flight);
      hit(content, SHIP_IMPACT_HULL_DAMAGE, null, object, flight, events, "collision");
      if (object.hp <= 0 || object.enemy.surrendered) {
        continue;
      }
    }
    const rings = new Map<number, Vec[]>();
    // A Multi-Laser volley's bolts share their delay and muzzle, and draw as one fan.
    const volley = (fire: (typeof intent.fire)[number]) =>
      `${fire.delay}:${fire.origin.x}:${fire.origin.y}`;
    const fans = new Map<string, number>();
    for (const fire of intent.fire) {
      if (fire.weapon === "multiLaser" && fire.projectile === "bolt") {
        fans.set(volley(fire), (fans.get(volley(fire)) ?? 0) + 1);
      }
    }
    for (const fire of intent.fire) {
      const amount = content.tuning.flight.playerShotDamage * fire.damageRatio;
      const shared = enemyOnly(fire.weapon) ? null : weaponAt(fire.weapon, fire.level);
      if (fire.projectile === "beam") {
        const beam = chargeEnemyBeam(
          flight,
          amount,
          enemyWeaponReach(fire.weapon) ?? 0,
          before,
          object.id,
          fire,
        );
        if (
          beam &&
          beam.kind === "lance" &&
          beam.hardpointId === EARLY_LANCE_MOUNT &&
          (firstTellDue || early?.kind === "crossbow")
        ) {
          rememberEarlyLance(object, beam, "started");
        }
        continue;
      }
      if (fire.projectile === "mine") {
        if (layMine(amount, fire, object.id, flight)) {
          enemyRelease(gameArea, flight, object);
        }
        continue;
      }
      if (fire.weapon === "ringBurst") {
        rings.set(fire.delay, [...(rings.get(fire.delay) ?? []), fire.origin]);
      }
      const id = `shot:${flight.nextId++}`;
      // A shared weapon keeps its range, fade and blast whoever fires it.
      const lifetime = content.tuning.flight.enemyProjectileLifetime;
      const launch = planEnemyProjectile(
        {
          baseLifetime: lifetime,
          definition: shared,
          inheritedVelocity: launchVelocity,
        },
        fire,
      );
      const shot: Shot = {
        ...fire.origin,
        ...launch,
        damage: amount,
        effectFamily: impactFamily(fire.weapon),
        enemy: true,
        ...(fire.weapon === "ringBurst" ? { enemyWeapon: "ringBurst" as const } : {}),
        ...(fire.weapon === "multiLaser" && (fans.get(volley(fire)) ?? 0) > 1
          ? { fan: { count: fans.get(volley(fire))!, origin: { ...fire.origin } } }
          : {}),
        hitIds: [],
        id,
        piercing: false,
        projectile: fire.projectile,
      };
      if (fire.weapon === "scattershot" && fire.delay >= dt) {
        (flight.pendingPellets ??= []).push({ delay: fire.delay, shot });
      } else {
        shotDelays.set(id, fire.delay);
        flight.shots.push(shot);
        enemyRelease(gameArea, flight, object, fire.weapon);
      }
    }
    for (const [delay, origins] of rings) {
      recordRingEmission(
        delay,
        before,
        origins,
        content.tuning.flight.shipRadius * definition.sizeRatio,
        flight,
      );
    }
  }
  alertPacks(flight, objects, spotters, admissions, withheld);
  return withheld;
}

/**
 * When one pack member spots Ada, every live member of its encounter within the pack alert
 * radius of it wakes with it, heading for where the spotter saw her.
 */
function alertPacks(
  flight: FlightState,
  objects: readonly SpaceObject[],
  spotters: readonly SpaceObject[],
  admissions: ReadonlySet<string>,
  withheld: ReadonlySet<SpaceObject> | undefined,
): void {
  const world = flightWorldContext(flight);
  for (const spotter of spotters) {
    const pack = spotter.enemy?.packId;
    if (!pack || !spotter.enemy?.lastSeen) {
      continue;
    }
    for (const member of objects) {
      const state = member.enemy;
      if (
        member === spotter ||
        !state ||
        member.hp <= 0 ||
        state.engaged ||
        state.disabled ||
        state.returning ||
        state.fleeing ||
        state.packId === null ||
        encounterOf(state.packId) !== encounterOf(pack) ||
        ((pack.startsWith(AMBIENT_PACK_PREFIX) || encounterOf(state.packId) !== state.packId) &&
          !admissions.has(member.id)) ||
        withheld?.has(member) ||
        enemyEquipmentDefinition(flight.galaxy, state).aggression !== "sight" ||
        worldDistance(world, member, spotter) > PACK_ALERT_RADIUS
      ) {
        continue;
      }
      state.engaged = true;
      state.lastSeen = { ...spotter.enemy.lastSeen };
      state.lastSeenAge = 0;
      state.pursuitSeconds = 0;
    }
  }
}
