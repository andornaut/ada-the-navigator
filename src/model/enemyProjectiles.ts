import { ENEMY_REACH } from "../data/enemyCatalog.ts";
import type { WeaponDefinition } from "../data/weaponCatalog.ts";
import type { FireIntent } from "./ai/index.ts";
import { projectileReach } from "./playerProjectiles.ts";
import { playerWeaponCoverage, type PlayerWeaponCoverageContext } from "./playerWeaponCoverage.ts";
import type { Vec } from "./types.ts";

export interface EnemyProjectileContext {
  readonly baseLifetime: number;
  readonly coverage: PlayerWeaponCoverageContext;
  /** The shared weapon's definition at its level, or null for a Ring burst bolt. */
  readonly definition: WeaponDefinition | null;
  readonly inheritedVelocity: Readonly<Vec>;
}

type EnemyRay = Readonly<Pick<FireIntent, "aim" | "origin">>;

/** A shared hitscan weapon uses the same muzzle-relative rounded coverage as Ada. */
export function enemyBeamReach(coverage: PlayerWeaponCoverageContext, fire: EnemyRay): number {
  return playerWeaponCoverage(coverage, { direction: fire.aim, origin: fire.origin });
}

/**
 * The range an enemy shot of `definition` flies: a bolt Ada's coverage from its muzzle, a missile
 * the enemy missile reach, any other shot its weapon's range.
 */
function enemyRange(
  coverage: PlayerWeaponCoverageContext,
  fire: EnemyRay,
  definition: WeaponDefinition,
): Pick<WeaponDefinition, "fadeStartFraction" | "rangeWorld"> {
  switch (definition.projectileKind) {
    case "bolt":
      return {
        ...definition,
        rangeWorld: playerWeaponCoverage(coverage, { direction: fire.aim, origin: fire.origin }),
      };
    case "missile":
      return { ...definition, rangeWorld: ENEMY_REACH.missile };
    default:
      return definition;
  }
}

/**
 * Captures a traveling shot's world velocity and reach once per launch. The only enemy-only shot
 * that flies, the Ring burst bolt, reaches ENEMY_REACH.ringBurst.
 */
export function planEnemyProjectile(
  context: EnemyProjectileContext,
  fire: EnemyRay & Readonly<Pick<FireIntent, "speed">>,
) {
  const { baseLifetime, coverage, definition, inheritedVelocity } = context;
  const reach = definition
    ? projectileReach(enemyRange(coverage, fire, definition), fire.speed, baseLifetime)
    : { life: ENEMY_REACH.ringBurst / fire.speed };
  return {
    ...(definition?.blastRadius === null || definition === null
      ? {}
      : { blast: definition.blastRadius }),
    ...reach,
    velocity: {
      x: fire.aim.x * fire.speed + (definition ? inheritedVelocity.x : 0),
      y: fire.aim.y * fire.speed + (definition ? inheritedVelocity.y : 0),
    },
  };
}
