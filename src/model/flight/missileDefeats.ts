import { MISSILE_DEFEATS } from "../../data/achievements.ts";
import { missileOfBlast } from "../../data/weaponCatalog.ts";
import type { FlightEvent, Shot } from "../types.ts";

/**
 * Earns Three for One when the events a shot added, from `before` on, hold enough defeats and the
 * shot is Ada's Heavy Missile (gameplay/quests.md "Achievements"). A missile is spent where it
 * explodes, so one call sees both its impact and its blast. A surrender counts as a defeat.
 */
export function missileDefeats(shot: Shot, before: number, events: FlightEvent[]): void {
  if (shot.ally || shot.blast === undefined || missileOfBlast(shot.blast) !== "heavyMissile") {
    return;
  }
  const defeats = events
    .slice(before)
    .filter(({ type }) => type === "enemyDestroyed" || type === "enemySurrendered").length;
  if (defeats >= MISSILE_DEFEATS) {
    events.push({ feat: "threeForOne", type: "featEarned" });
  }
}
