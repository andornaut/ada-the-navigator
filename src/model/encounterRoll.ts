import { randomInt, weightedPick } from "@andornaut/game-kit/runtime/random";

import type { EncounterEntry, EnemyArchetype } from "../data/enemyCatalog.ts";

/**
 * Chooses an encounter's archetype by weight and its group size from that archetype's
 * inclusive range. Rolls are uniform in [0, 1); the count roll is drawn first so the
 * equal-weight shared table keeps its original seeded results.
 */
export function rollEncounter(
  table: readonly EncounterEntry[],
  countRoll: number,
  archetypeRoll: number,
): { archetype: EnemyArchetype; count: number; escorts?: EncounterEntry["escorts"] } {
  const chosen = table.length
    ? weightedPick(
        () => archetypeRoll,
        table,
        table.map((entry) => Math.max(0, entry.weight)),
      )
    : undefined;
  const [low, high] = chosen?.groupSize ?? [1, 1];
  const result = {
    archetype: chosen?.archetype ?? "fighter",
    count: randomInt(() => countRoll, low, high + 1),
  };
  return chosen?.escorts ? { ...result, escorts: chosen.escorts } : result;
}
