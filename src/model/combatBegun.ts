import type { EnemyState } from "./ai/index.ts";
import { encounterOf } from "./geography.ts";
import type { SpaceObject } from "./types.ts";

/** The groups a ship fights with: its encounter's packs, and a leader's formation. */
const groupKeys = ({ escortOf, id, packId }: EnemyState): string[] => [
  escortOf ?? id,
  ...(packId === null ? [] : [encounterOf(packId)]),
];

/**
 * A fight that has begun for one ship has begun for every engaged ship of its group: its
 * encounter's packs, and a leader with its escorts (gameplay/ships.md "Opening fire").
 */
export function shareCombat(objects: readonly SpaceObject[]): void {
  const begun = new Set<string>();
  const waiting: EnemyState[] = [];
  for (const { enemy } of objects) {
    if (enemy?.engaged) {
      if (enemy.inCombat === false) {
        waiting.push(enemy);
      } else {
        for (const key of groupKeys(enemy)) {
          begun.add(key);
        }
      }
    }
  }
  for (const enemy of waiting) {
    if (groupKeys(enemy).some((key) => begun.has(key))) {
      enemy.inCombat = true;
    }
  }
}
