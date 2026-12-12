import { fightingRange } from "../data/enemyCatalog.ts";
import { hasRecoverableHull } from "../data/enemyHullBars.ts";
import { ENEMY_SIGHT_LOSS } from "../data/enemyNavigation.ts";
import type { GameContent } from "../data/types.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

type Clock = Pick<FlightState, "galaxy" | "time">;

function survivingHull(object: SpaceObject) {
  const enemy = object.enemy;
  return object.kind === "enemy" &&
    object.hp > 0 &&
    enemy &&
    enemy.hp > 0 &&
    !enemy.disabled &&
    !enemy.surrendered &&
    !enemy.salvaged &&
    hasRecoverableHull(object.id, enemy.archetype)
    ? enemy
    : undefined;
}

export function interruptHullRecovery(time: number, object: SpaceObject): void {
  const enemy = survivingHull(object);
  if (enemy) {
    delete enemy.hullRecovery;
    enemy.hullGraceUntil = time + ENEMY_SIGHT_LOSS.graceSeconds;
  }
}

export function recoverHull(content: GameContent, clock: Clock, object: SpaceObject): void {
  const enemy = survivingHull(object);
  const recovery = enemy?.hullRecovery;
  if (!enemy || !recovery || clock.time <= recovery.updatedAt) {
    return;
  }
  const seconds = Math.max(0, clock.time - Math.max(recovery.updatedAt, recovery.readyAt));
  recovery.updatedAt = clock.time;
  if (seconds > 0) {
    const max = enemyEquipmentDefinition(clock.galaxy, enemy).hp;
    object.hp = enemy.hp = Math.min(
      max,
      enemy.hp + (max * seconds) / content.tuning.shieldFillSeconds,
    );
    if (enemy.hp >= max) {
      delete enemy.hullRecovery;
    }
  }
}

/** Begin disengagement at paging or teleport, advancing any existing recharge first. */
export function disengageHull(
  content: GameContent,
  clock: Clock,
  object: SpaceObject,
  teleport = false,
): void {
  const enemy = survivingHull(object);
  if (!enemy || enemy.hp >= enemyEquipmentDefinition(clock.galaxy, enemy).hp) {
    return;
  }
  const legacyGrace = ENEMY_SIGHT_LOSS.graceSeconds - (enemy.age - (enemy.foughtAt ?? -Infinity));
  const graceUntil = enemy.hullGraceUntil ?? clock.time + legacyGrace;
  const readyAt =
    (teleport ? clock.time : Math.max(clock.time, graceUntil)) + content.tuning.shieldRechargeDelay;
  enemy.hullRecovery ??= {
    readyAt,
    updatedAt: clock.time,
  };
  if (teleport) {
    delete enemy.hullGraceUntil;
    enemy.hullRecovery.readyAt = Math.min(enemy.hullRecovery.readyAt, readyAt);
  }
  recoverHull(content, clock, object);
}

/** Recovery uses physical combat range and does not depend on group engagement admission. */
export function stepHullRecovery(
  content: GameContent,
  flight: FlightState,
  visible: boolean,
  object: SpaceObject,
): void {
  const enemy = survivingHull(object);
  if (!enemy) {
    return;
  }
  const definition = enemyEquipmentDefinition(flight.galaxy, enemy);
  if (enemy.hp >= definition.hp) {
    return;
  }
  const range = fightingRange(definition);
  if (worldDistance(flightWorldContext(flight), object, flight.player) <= range) {
    if (visible) {
      interruptHullRecovery(flight.time, object);
    } else {
      delete enemy.hullRecovery;
    }
    return;
  }
  disengageHull(content, flight, object);
}

/** A carried story boss keeps earned recovery and its remaining delay on the next flight clock. */
export function rebaseHullRecovery(content: GameContent, clock: Clock, object: SpaceObject): void {
  disengageHull(content, clock, object, true);
  const recovery = object.enemy?.hullRecovery;
  if (recovery) {
    recovery.readyAt = Math.max(0, recovery.readyAt - clock.time);
    recovery.updatedAt = 0;
  }
}
