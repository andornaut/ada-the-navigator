import { ENEMY_RECOVERY_DELAY } from "../data/enemyNavigation.ts";
import type { GameContent } from "../data/types.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import type { FlightState, SpaceObject } from "./types.ts";

type Clock = Pick<FlightState, "galaxy" | "time">;

/** Heals a surviving enemy for the time since it was last healed, stored time included. */
export function recoverHull(content: GameContent, clock: Clock, object: SpaceObject): void {
  const enemy = object.enemy;
  if (
    !enemy ||
    object.hp <= 0 ||
    enemy.hp <= 0 ||
    enemy.disabled ||
    enemy.surrendered ||
    enemy.salvaged
  ) {
    return;
  }
  const max = enemyEquipmentDefinition(clock.galaxy, enemy).hp;
  if (enemy.hp >= max) {
    // An older save may hold more than the ship's hull has now.
    object.hp = enemy.hp = max;
    return;
  }
  // A damaged ship without a time, as in an older save, counts as hit now.
  enemy.hullRecoversAt ??= clock.time + ENEMY_RECOVERY_DELAY;
  const seconds = clock.time - enemy.hullRecoversAt;
  if (seconds > 0) {
    enemy.hullRecoversAt = clock.time;
    object.hp = enemy.hp = Math.min(
      max,
      enemy.hp + (max * seconds) / content.tuning.shieldFillSeconds,
    );
  }
}

/** Heals a carried boss up to now and moves its time to the next flight's clock, which starts at 0. */
export function rebaseHullRecovery(content: GameContent, clock: Clock, object: SpaceObject): void {
  recoverHull(content, clock, object);
  const enemy = object.enemy;
  if (enemy?.hullRecoversAt !== undefined) {
    enemy.hullRecoversAt = Math.max(0, enemy.hullRecoversAt - clock.time);
  }
}
