import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import type { EnemyDefinition } from "../data/enemyCatalog.ts";
import type { HeavyHullProfile } from "../data/enemyIdentity.ts";
import type { PlatformWeapon } from "../data/enemySignatures.ts";
import { enemyWeaponLevel } from "../data/enemyWeaponLevels.ts";
import type { GalaxyNumber, WeaponLevel } from "../data/types.ts";

export interface EquippedEnemyIdentity {
  readonly archetype: EnemyActorKind;
  readonly id: string;
  readonly hullProfile?: HeavyHullProfile;
  readonly platformWeapon?: PlatformWeapon;
  /** Absent on a save without one, which takes the galaxy's level. */
  readonly weaponLevel?: WeaponLevel;
}

/** Reconstructs equipment from the saved level without sampling or resetting combat clocks. */
export function enemyEquipmentDefinition(
  galaxy: GalaxyNumber,
  enemy: EquippedEnemyIdentity,
): EnemyDefinition {
  return enemyActorDefinition(
    galaxy,
    enemy.archetype,
    enemy.id,
    enemy.weaponLevel ?? enemyWeaponLevel(galaxy),
    enemy.hullProfile,
    enemy.platformWeapon,
  );
}
