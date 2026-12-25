import type { AttackGap, BossSpacing } from "../../data/bossSpacing.ts";
import type { EnemyDefinition } from "../../data/enemyCatalog.ts";
import type { EnemyWeapon } from "../../data/types.ts";
import type { EnemyAttackAdmission, EnemyAttackOpportunity } from "../ai/index.ts";
import type { SpaceObject } from "../types.ts";

/** Seconds between the attacks of two mounts of one ship that carry the same weapon. */
export const MOUNT_STAGGER = { heavyMissile: 1, other: 0.5 } as const;

/** The gaps that make every mount of a ship wait for the others with its weapon. */
export function staggerGaps(definition: EnemyDefinition): readonly AttackGap[] {
  const weapons = new Set(
    definition.hardpoints.flatMap((part) => (part.kind === "weapon" ? [part.fire.weapon] : [])),
  );
  return [...weapons].map((weapon) => ({
    after: weapon,
    seconds: MOUNT_STAGGER[weapon === "heavyMissile" ? "heavyMissile" : "other"],
    weapon,
  }));
}

/**
 * One step's attack admission for a ship that keeps its attacks apart: a due attack is held while a
 * gap since another mount's attack still runs, then judged by `admit`. While the `first` weapon
 * waits for its gap with an attack `admit` would allow, the weapons it has a gap to wait too.
 */
export function spacedAdmission(
  { first, gaps }: BossSpacing,
  definition: EnemyDefinition,
  actor: SpaceObject,
  admit: (opportunity: EnemyAttackOpportunity) => EnemyAttackAdmission,
): (opportunity: EnemyAttackOpportunity) => EnemyAttackAdmission {
  const firedNow = new Map<EnemyWeapon, number>();
  let firstWaits = false;
  /** Whether a mount other than `hardpointId` started an attack of `weapon` within `seconds`. */
  const recent = (weapon: EnemyWeapon, seconds: number, at: EnemyAttackOpportunity): boolean => {
    const now = firedNow.get(weapon);
    return (
      (now !== undefined && at.delay - now < seconds) ||
      definition.hardpoints.some((part) => {
        const mount = actor.enemy?.hardpoints.find(({ id }) => id === part.id);
        if (
          part.kind !== "weapon" ||
          part.id === at.hardpointId ||
          part.fire.weapon !== weapon ||
          mount?.firedAt === undefined ||
          mount.hp <= 0
        ) {
          return false;
        }
        const since = actor.enemy!.age + at.delay - mount.firedAt;
        return since >= 0 && since < seconds;
      })
    );
  };
  return (opportunity) => {
    const { weapon } = opportunity.profile;
    const held = gaps.some(
      (gap) => gap.weapon === weapon && recent(gap.after, gap.seconds, opportunity),
    );
    if (held) {
      firstWaits ||= weapon === first && admit(opportunity) !== "hold";
      return "hold";
    }
    if (firstWaits && gaps.some((gap) => gap.weapon === first && gap.after === weapon)) {
      return "hold";
    }
    const allowed = admit(opportunity);
    if (allowed !== "hold") {
      firedNow.set(weapon, opportunity.delay);
    }
    return allowed;
  };
}

/** Orders a ship's mounts for a step: the `first` weapon's, then whichever fired longest ago. */
export function mountOrder(
  { first }: BossSpacing,
  definition: EnemyDefinition,
  actor: SpaceObject,
): (one: string, other: string) => number {
  const rank = new Map(
    definition.hardpoints.map((part) => {
      const mount = actor.enemy?.hardpoints.find(({ id }) => id === part.id);
      const leads = part.kind === "weapon" && part.fire.weapon === first;
      return [part.id, { firedAt: mount?.firedAt ?? -1, leads: leads ? 0 : 1 }] as const;
    }),
  );
  return (one, other) => {
    const [a, b] = [rank.get(one)!, rank.get(other)!];
    return a.leads - b.leads || a.firedAt - b.firedAt;
  };
}
