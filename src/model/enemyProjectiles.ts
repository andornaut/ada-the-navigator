import { enemyWeaponReach } from "../data/enemyCatalog.ts";
import type { Vec } from "../data/types.ts";
import { WEAPON_REACH, type WeaponDefinition } from "../data/weaponCatalog.ts";
import type { FireIntent } from "./ai/index.ts";
import { projectileReach } from "./playerProjectiles.ts";

export interface EnemyProjectileContext {
  readonly baseLifetime: number;
  /** The shared weapon's definition at its level, or null for a Ring burst bolt. */
  readonly definition: WeaponDefinition | null;
  readonly inheritedVelocity: Readonly<Vec>;
}

type EnemyRay = Readonly<Pick<FireIntent, "aim" | "origin">>;

/**
 * Captures a traveling shot's world velocity and reach once per launch: a shared weapon's shot
 * flies its enemy reach (WEAPON_REACH.enemy) with its weapon's fade, and the only enemy-only
 * shot that flies, the Ring burst bolt, the Ring burst's.
 */
export function planEnemyProjectile(
  context: EnemyProjectileContext,
  fire: EnemyRay & Readonly<Pick<FireIntent, "speed" | "weapon">>,
) {
  const { baseLifetime, definition, inheritedVelocity } = context;
  const reach = definition
    ? projectileReach(
        { ...definition, rangeWorld: enemyWeaponReach(fire.weapon) },
        fire.speed,
        baseLifetime,
      )
    : { life: WEAPON_REACH.enemy.ringBurst / fire.speed };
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
