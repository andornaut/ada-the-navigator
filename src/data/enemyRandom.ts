import { type Random, seededRandom } from "@andornaut/game-kit/runtime/random";

/** The existing enemy identity-keyed stream: an FNV-1a hash of the key seeds mulberry32. */
export function enemyRandom(key: string): Random {
  let state = 2166136261;
  for (let index = 0; index < key.length; index++) {
    state = Math.imul(state ^ key.charCodeAt(index), 16777619);
  }
  return seededRandom(state);
}
