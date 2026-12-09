import { streamSeed } from "@andornaut/game-kit/runtime/random";

// Stable seeded values for procedural placement and art, from integer hashes.

/**
 * A stable value in [0, 1) for a seed, an id and a salt: the Kit's stream seed for `id:salt`
 * over 2^32. The layered backdrop seeds with it too (art/backdrop.md, Generation).
 */
export function hashUnit(seed: number, id: string, salt: string): number {
  return streamSeed(seed, `${id}:${salt}`) / 2 ** 32;
}

/** A stable value in [0, 1) for an integer cell `(x, y)` and a seed. */
export function cellUnit(seed: number, x: number, y: number): number {
  let n = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
