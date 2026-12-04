// Stable seeded values for procedural placement and art, from integer hashes.

/** FNV-1a over `text` from `seed`, then a final mix. */
function textHash(seed: number, text: string): number {
  let value = seed >>> 0 || 0x811c9dc5;
  for (const character of text) {
    value = Math.imul(value ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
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
