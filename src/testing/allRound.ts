import type { EnemyDefinition } from "../data/enemyCatalog.ts";

/** A definition whose turrets fire all round, for a test of what every gun does at once. */
export function allRound(definition: EnemyDefinition): EnemyDefinition {
  return {
    ...definition,
    hardpoints: definition.hardpoints.map((part) => {
      const free = { ...part };
      if (free.kind === "weapon") {
        delete free.arc;
      }
      return free;
    }),
  };
}
