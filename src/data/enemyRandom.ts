import { FNV_BASIS, fnv1a, type Random, seededRandom } from "@andornaut/game-kit/runtime/random";

/** The existing enemy identity-keyed stream: an FNV-1a hash of the key seeds mulberry32. */
export function enemyRandom(key: string): Random {
  return seededRandom(fnv1a(FNV_BASIS, key));
}
