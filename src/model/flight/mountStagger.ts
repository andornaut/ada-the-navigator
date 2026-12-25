import type { EnemyDefinition } from "../../data/enemyCatalog.ts";
import type { EnemyAttackAdmission, EnemyAttackOpportunity } from "../ai/index.ts";
import type { SpaceObject } from "../types.ts";

/** Seconds between the attacks of two mounts of one ship that carry the same weapon. */
export const MOUNT_STAGGER = { heavyMissile: 1, other: 0.5 } as const;

/**
 * One step's attack admission for a ship whose mounts with the same weapon fire one after another:
 * a due attack is held until MOUNT_STAGGER has passed since another mount fired its weapon, then
 * judged by `admit`.
 */
export function staggeredAdmission(
  definition: EnemyDefinition,
  actor: SpaceObject,
  admit: (opportunity: EnemyAttackOpportunity) => EnemyAttackAdmission,
): (opportunity: EnemyAttackOpportunity) => EnemyAttackAdmission {
  const firedNow = new Set<string>();
  return (opportunity) => {
    const { delay, hardpointId, profile } = opportunity;
    const gap = MOUNT_STAGGER[profile.weapon === "heavyMissile" ? "heavyMissile" : "other"];
    const recent = definition.hardpoints.some((part) => {
      const mount = actor.enemy?.hardpoints.find(({ id }) => id === part.id);
      return (
        part.kind === "weapon" &&
        part.id !== hardpointId &&
        part.fire.weapon === profile.weapon &&
        mount !== undefined &&
        mount.hp > 0 &&
        // A mount's cooldown starts at its interval when it fires.
        part.fire.interval - mount.cooldown + delay < gap
      );
    });
    if (recent || firedNow.has(profile.weapon)) {
      return "hold";
    }
    const allowed = admit(opportunity);
    if (allowed !== "hold") {
      firedNow.add(profile.weapon);
    }
    return allowed;
  };
}
