import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../../data/economy.ts";
import { WRECK_ID_PREFIX } from "../../data/enemyIdentity.ts";
import { PHANTOM_FLAGSHIP, PHANTOM_TUNING } from "../../data/phantom.ts";
import type { GameContent, Vec, Weapon } from "../../data/types.ts";
import { asteroidSize } from "../asteroids.ts";
import {
  type Drop,
  rollAmmoDrop,
  rollEnemyDrop,
  rollRockAmmoDrop,
  rollSalvageDrop,
  splitResourcePickup,
} from "../drops.ts";
import { EXPLORATION_WRECK_SUFFIX, explorationWreckId } from "../explorationWrecks.ts";
import { orePickupSize, stardustPickupReach, stardustPickupSize } from "../pickupBody.ts";
import { proceduralPoiById } from "../proceduralPois.ts";
import { rockDropId, rockLoot } from "../rockLoot.ts";
import {
  type PickupObstacle,
  pickupRowGap,
  pickupSpacingRadius,
  stardustDropOffsets,
} from "../stardustPlacement.ts";
import type { FlightState, PickupRelease, SpaceObject } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { flightAudio } from "./flightAudio.ts";

/**
 * An ammo outcome replaces the destroyed asteroid's combined ore/Stardust payout. A crystal rock
 * skips the ammo roll and gives at least `CRYSTAL_MINIMUM_ORE` within its size's combined cap;
 * an ore field's rock then doubles its ore.
 * A moving rock rolls under its placed rock's id and keeps its flag, so it drops what that
 * rock would have dropped had it stayed still.
 */
export function dropFromRock(content: GameContent, object: SpaceObject, flight: FlightState): void {
  const size = asteroidSize(object);
  const crystal = object.crystals !== undefined;
  const id = rockDropId(object.id);
  if (
    !crystal &&
    rollRockAmmoDrop(ECONOMY, ammoOwned(flight), size, randomStream(flight.seed, `ammo:${id}`))
  ) {
    pushAmmoPack(content, object, flight);
    return;
  }
  const next = randomStream(flight.seed, id);
  const loot = rockLoot(object, next);
  const amounts = splitResourcePickup(loot.ore);
  const orePieces = amounts.length;
  const widths = amounts.map(orePickupSize);
  const gap = pickupRowGap(ECONOMY.stardustPickupGap);
  const span = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, orePieces - 1) * gap;
  let edge = -span / 2;
  const obstacles: PickupObstacle[] = [];
  for (let p = 0; p < orePieces; p++) {
    const centre = edge + widths[p]! / 2;
    edge += widths[p]! + gap;
    obstacles.push({ radius: pickupSpacingRadius(widths[p]!), x: centre, y: 0 });
    flight.objects.push({
      amount: amounts[p]!,
      hp: 1,
      id: `piece:${flight.nextId++}`,
      kind: "pickup",
      radius: content.tuning.flight.pieceRadius,
      role: "cargo",
      x: object.x + centre / 2,
      y: object.y - centre / 2,
    });
  }
  const release = { at: flight.time + ROCK_RELEASE.releaseSeconds };
  releaseStardust(obstacles, object, ROCK_RELEASE.spread, next, loot.stardust, release, flight);
}

/** The weapons ammo packs drop for: those Ada owns. */
function ammoOwned(flight: FlightState): readonly Weapon[] {
  return flight.ownedWeapons ?? [];
}

/** An ammo pack pickup at `at`, its pack chosen as Ada collects it. */
function pushAmmoPack(content: GameContent, at: Vec, flight: FlightState): void {
  flight.objects.push({
    ammoPack: true,
    hp: 1,
    id: `drop:${flight.nextId++}`,
    kind: "pickup",
    radius: content.tuning.flight.pickupRadius,
    role: "drop",
    x: at.x,
    y: at.y,
  });
}

/** Marks a destroyed enemy's wreck as destroyed by a blast. */
export function markBlasted(object: SpaceObject, flight: FlightState): void {
  if (object.kind !== "enemy" || object.hp > 0) {
    return;
  }
  const wreck = flight.objects.find((other) => other.id === wreckId(object.id))?.wreck;
  if (wreck) {
    wreck.blasted = true;
  }
}

/** The id of the wreck that replaces a destroyed enemy. */
export function wreckId(enemyId: string): string {
  return `${WRECK_ID_PREFIX}${enemyId}`;
}

/**
 * A defeated enemy is replaced by a wreck that breaks apart, then releases its drops, or none when
 * `drops` is false.
 */
export function destroyEnemy(object: SpaceObject, flight: FlightState, drops = true): void {
  object.hp = 0;
  const archetype = object.enemy?.archetype ?? "fighter";
  const id = wreckId(object.id);
  if (flight.objects.some((other) => other.id === id)) {
    return;
  }
  const enemy = object.enemy;
  flight.objects.push({
    hp: 1,
    id,
    kind: "wreck",
    radius: object.radius,
    wreck: {
      age: 0,
      archetype,
      facing: { ...(object.enemy?.facing ?? { x: 0, y: -1 }) },
      ...(enemy?.hullProfile === undefined ? {} : { hullProfile: enemy.hullProfile }),
      ...(enemy && archetype !== "platform"
        ? {
            ...(enemy.aim ? { aim: { ...enemy.aim } } : {}),
            mounts: enemy.hardpoints.map((part) => ({
              aim: { ...(part.aim ?? enemy.aim ?? enemy.facing) },
              id: part.id,
              intact: part.hp > 0,
            })),
          }
        : {}),
      ...(drops ? {} : { released: true }),
    },
    x: object.x,
    y: object.y,
  });
  (flightAudio(flight).defeats ??= []).push(archetype);
}

/**
 * A destroyed rock takes the generic reduced destruction at every motion setting
 * (art/asteroids.md "Destruction"): its Stardust
 * appears in place at 240 ms, spread over 7.68 * U(0.6, 1) world units.
 */
const ROCK_RELEASE = ECONOMY.rockRelease;

/**
 * Releases a drop's Stardust pickups around a destroyed object (art/destruction.md): pickup
 * i of n heads to screen angle 2 pi i / n within 0.3 rad, at spread * U(0.6, 1) with the
 * screen-y offset squashed by 0.8. Each records its release for the view.
 */
export function releaseStardust(
  obstacles: readonly PickupObstacle[],
  at: Vec,
  spread: number,
  next: () => number,
  amount: number,
  release: PickupRelease,
  flight: FlightState,
) {
  const pieces = splitResourcePickup(amount);
  const candidates = pieces.map((value, index) => {
    const angle = (index / pieces.length) * Math.PI * 2 + (next() * 2 - 1) * 0.3;
    const reach = spread * (0.6 + next() * 0.4);
    return {
      radius: pickupSpacingRadius(stardustPickupSize(value)),
      x: Math.cos(angle) * reach,
      y: Math.sin(angle) * reach * 0.8,
    };
  });
  const offsets = stardustDropOffsets({ ...ECONOMY, obstacles }, candidates);
  pieces.forEach((value, index) => {
    const screen = offsets[index]!;
    flight.objects.push({
      amount: value,
      hp: 1,
      id: `stardust:${flight.nextId++}`,
      kind: "pickup",
      radius: stardustPickupReach(ECONOMY.stardustPickupRadius, value),
      release: { ...release },
      role: "stardust",
      // The view's projection maps screen offsets back to world axes.
      x: at.x + screen.y + screen.x / 2,
      y: at.y + screen.y - screen.x / 2,
    });
  });
}

/** The disabled heavy nearest Ada within Talk range that she can salvage. */
export function salvageTarget(content: GameContent, flight: FlightState): SpaceObject | undefined {
  return flight.objects
    .filter(
      (object) =>
        object.kind === "enemy" &&
        object.hp > 0 &&
        object.enemy?.disabled === true &&
        !object.enemy.surrendered &&
        object.enemy.archetype !== "hostileStation" &&
        !object.enemy.salvaged &&
        worldDistance(flightWorldContext(flight), object, flight.player) <=
          content.tuning.talkRange,
    )
    .sort(
      (a, b) =>
        worldDistance(flightWorldContext(flight), a, flight.player) -
        worldDistance(flightWorldContext(flight), b, flight.player),
    )[0];
}

/**
 * Salvages the disabled heavy nearest Ada within Talk range: it drops Stardust
 * and rolls for a heavy upgrade, then powers down, spared. Returns whether one was.
 */
export function salvage(content: GameContent, flight: FlightState): boolean {
  return claimSalvage(content, flight, salvageTarget(content, flight)) !== undefined;
}

/** Recognizes the procedural site's disabled frigate at its original home. */
export function isExplorationWreck(flight: FlightState, wreck: SpaceObject): boolean {
  const enemy = wreck.enemy;
  if (
    wreck.kind !== "enemy" ||
    wreck.hp <= 0 ||
    !enemy?.disabled ||
    enemy.archetype !== "frigate" ||
    enemy.hp <= 0 ||
    enemy.id !== wreck.id ||
    enemy.surrendered ||
    !wreck.id.startsWith("poi:") ||
    !wreck.id.endsWith(EXPLORATION_WRECK_SUFFIX)
  ) {
    return false;
  }
  const world = flightWorldContext(flight);
  const site = proceduralPoiById(
    { ...world, opportunityEligibility: { none: false, salvage: true } },
    flight.galaxy,
    flight.seed,
    wreck.id.slice(0, -EXPLORATION_WRECK_SUFFIX.length),
  );
  return site?.opportunity.kind === "salvage" && worldDistance(world, site, enemy.home) === 0;
}

/** Recovers only the loaded frigate for the caller's admitted exploration site: its drop. */
export function recoverExplorationWreck(
  content: GameContent,
  flight: FlightState,
  siteId: string,
): Drop | undefined {
  const id = explorationWreckId(siteId);
  const wreck = flight.objects.find((object) => object.id === id);
  return wreck &&
    !wreck.enemy?.salvaged &&
    isExplorationWreck(flight, wreck) &&
    worldDistance(flightWorldContext(flight), flight.player, wreck) <= content.tuning.talkRange
    ? claimSalvage(content, flight, wreck)
    : undefined;
}

function claimSalvage(
  content: GameContent,
  flight: FlightState,
  object: SpaceObject | undefined,
): Drop | undefined {
  const enemy = object?.enemy;
  if (!object || !enemy || enemy.archetype === "hostileStation") {
    return undefined;
  }
  enemy.salvaged = true;
  enemy.engaged = false;
  enemy.velocity = { x: 0, y: 0 };
  const next = randomStream(flight.seed, `salvage:${object.id}`);
  const drop = rollSalvageDrop(
    ECONOMY,
    { id: object.id, seed: flight.seed },
    enemy.archetype,
    next,
  );
  releaseStardust(
    [],
    object,
    ECONOMY.destruction[enemy.archetype].spread,
    next,
    object.id === PHANTOM_FLAGSHIP ? PHANTOM_TUNING.legacySalvageStardust : drop.stardust,
    { at: flight.time, from: { x: object.x, y: object.y } },
    flight,
  );
  if (drop.upgrade) {
    flight.objects.push({
      hp: 1,
      id: `drop:${flight.nextId++}`,
      kind: "pickup",
      radius: content.tuning.flight.pickupRadius,
      role: "drop",
      upgrade: true,
      x: object.x,
      y: object.y,
    });
  }
  return drop;
}

/** Advance defeat and release from the same wreck clock. */
export function stepWrecks(
  content: GameContent,
  dt: number,
  reducedMotion: boolean,
  flight: FlightState,
): void {
  for (const object of [...flight.objects]) {
    if (object.kind !== "wreck" || !object.wreck || object.hp <= 0) {
      continue;
    }
    object.wreck.age += dt;
    const destruction = ECONOMY.destruction[object.wreck.archetype];
    const timing = reducedMotion ? destruction.reduced : destruction;
    // Absorb roundoff at the authored ship beats. The platform keeps its legacy clock.
    const age = object.wreck.age + (object.wreck.archetype === "platform" ? 0 : 1e-9);
    if (age >= timing.durationSeconds) {
      object.hp = 0;
    }
    if (object.wreck.released || age < timing.releaseSeconds) {
      continue;
    }
    object.wreck.released = true;
    const next = randomStream(flight.seed, object.id);
    const drop =
      object.id === PHANTOM_FLAGSHIP
        ? { stardust: PHANTOM_TUNING.legacyWreckStardust, upgrade: false }
        : rollEnemyDrop(
            ECONOMY,
            { galaxy: flight.galaxy, id: object.id, seed: flight.seed },
            object.wreck.archetype,
            next,
          );
    releaseStardust(
      [],
      object,
      timing.spread,
      next,
      drop.stardust,
      { at: flight.time, from: { x: object.x, y: object.y } },
      flight,
    );
    if (drop.upgrade) {
      flight.objects.push({
        hp: 1,
        id: `drop:${flight.nextId++}`,
        kind: "pickup",
        radius: content.tuning.flight.pickupRadius,
        role: "drop",
        upgrade: true,
        x: object.x,
        y: object.y,
      });
    }
    // The ammo roll has its own stream, so it never moves the Stardust's spread.
    const ammo = randomStream(flight.seed, `ammo:${object.id}`);
    if (rollAmmoDrop(ECONOMY, ammoOwned(flight), object.wreck.archetype, ammo)) {
      pushAmmoPack(content, object, flight);
    }
  }
}
