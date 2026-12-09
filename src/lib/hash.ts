import { FNV_BASIS, fnv1a } from "@andornaut/game-kit/runtime/random";

// Stable seeded values for procedural placement and art, from integer hashes.

/** FNV-1a over `text`'s UTF-16 code units from `seed` (0 meaning the FNV basis), then a final mix. */
function textHash(seed: number, text: string): number {
  let value = fnv1a(seed >>> 0 || FNV_BASIS, text);
  value ^= value >>> 15;
  value = Math.imul(value, 0x2c1b3c6d) >>> 0;
  return (value ^ (value >>> 12)) >>> 0;
}

/**
 * A stable value in [0, 1) for a seed, an id and a salt: the text hash of `id:salt`. The layered
 * backdrop seeds with it too (art/backdrop.md, Generation).
 */
export function hashUnit(seed: number, id: string, salt: string): number {
  return textHash(seed, `${id}:${salt}`) / 0x100000000;
}

/** A stable value in [0, 1) for an integer cell `(x, y)` and a seed. */
export function cellUnit(seed: number, x: number, y: number): number {
  let n = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
