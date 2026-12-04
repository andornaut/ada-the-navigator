import type { GameContent } from "./types.ts";
import { weaponAt } from "./weaponCatalog.ts";

/** HP lost by each ship in a closing hull impact. */
export const SHIP_IMPACT_DAMAGE = 1;

/** Shared time between damaging scenery impacts, in seconds. */
export const SCENERY_IMPACT_SECONDS = 0.5;

/** Least time between damaging closing hull impacts with enemies, in seconds, as for scenery. */
export const SHIP_IMPACT_SECONDS = SCENERY_IMPACT_SECONDS;

/** One obstacle impact costs one basic Laser hit, independent of the equipped weapon or level. */
export function sceneryImpactDamage(
  tuning: Pick<GameContent["tuning"]["flight"], "playerShotDamage">,
): number {
  return tuning.playerShotDamage * weaponAt("laser", 1).damageRatio;
}
