// Seeded generation shared by the layered backdrop: the hash, the motif lattice, the checker and
// chunk placement. The runtime follows the same rules, so the generator's contrast checks see the
// sky the game draws. Contract: art/backdrop.md.

export type Xy = readonly [number, number];
export type Rect = readonly [number, number, number, number];

/** asteroid-art.ts's hash: FNV-1a over the text from the seed, then a final mix. */
export function hash(seed: number, text: string): number {
  let value = seed >>> 0 || 0x811c9dc5;
  for (const character of text) {
    value = Math.imul(value ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
  value ^= value >>> 15;
  value = Math.imul(value, 0x2c1b3c6d) >>> 0;
  return (value ^ (value >>> 12)) >>> 0;
}

/** A stable value in [0, 1) for a seed, a cell id `i,j` and a salt, as backdrop rocks use. */
export function unit(seed: number, id: string, salt: string): number {
  return hash(seed, `${id}:${salt}`) / 0x100000000;
}

/** The scene's isometric projection without its centring: world (x, y) to screen offset. */
export const project = (x: number, y: number): Xy => [x - y, (x + y) / 2];

/** A layer's origin in layer px: the camera's projected position times the layer's parallax. */
export function layerOrigin(camera: Xy, parallax: number): Xy {
  const [sx, sy] = project(camera[0], camera[1]);
  return [sx * parallax, sy * parallax];
}

/** The view rectangle in a layer's px, for a view of `size` centred on the layer origin. */
export function viewRect(origin: Xy, size: Xy, margin = 0): Rect {
  return [
    origin[0] - size[0] / 2 - margin,
    origin[1] - size[1] / 2 - margin,
    origin[0] + size[0] / 2 + margin,
    origin[1] + size[1] / 2 + margin,
  ];
}

// ---------------------------------------------------------------- motif lattice

/** A closed outline in layer px; a shape's first ring is its edge and any further ring a hole. */
export type Ring = readonly Xy[];
export type MotifRules = {
  // Node (i, j) sits at i e1 + j e2.
  lattice: readonly [Xy, Xy];
  // Node (i, j) is empty when (i * empty.i + j * empty.j) mod empty.modulus is 0.
  empty: { i: number; j: number; modulus: number };
};
export type MotifPlate = { rings: Xy[][]; even: boolean };

const mod = (value: number, modulus: number) => ((value % modulus) + modulus) % modulus;

/**
 * The motif plates whose nodes lie within `reach` of `rect` (layer px): one copy of `motif`,
 * given about its node, on every filled node. `even` is whether i + j is even, which picks the
 * first or the second of the galaxy's two plate steps.
 */
export function motifPlates(
  rules: MotifRules,
  motif: readonly Ring[],
  rect: Rect,
  reach: number,
): MotifPlate[] {
  const [[e1x, e1y], [e2x, e2y]] = rules.lattice;
  const det = e1x * e2y - e2x * e1y;
  const corners: Xy[] = [
    [rect[0] - reach, rect[1] - reach],
    [rect[2] + reach, rect[1] - reach],
    [rect[0] - reach, rect[3] + reach],
    [rect[2] + reach, rect[3] + reach],
  ];
  const ij = corners.map(([x, y]) => [(x * e2y - y * e2x) / det, (y * e1x - x * e1y) / det]);
  const i0 = Math.floor(Math.min(...ij.map(([a]) => a!)));
  const i1 = Math.ceil(Math.max(...ij.map(([a]) => a!)));
  const j0 = Math.floor(Math.min(...ij.map(([, b]) => b!)));
  const j1 = Math.ceil(Math.max(...ij.map(([, b]) => b!)));
  const out: MotifPlate[] = [];
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const { empty } = rules;
      if (mod(i * empty.i + j * empty.j, empty.modulus) === 0) continue;
      const [x, y] = [i * e1x + j * e2x, i * e1y + j * e2y];
      if (
        x < rect[0] - reach ||
        x > rect[2] + reach ||
        y < rect[1] - reach ||
        y > rect[3] + reach
      ) {
        continue;
      }
      out.push({
        rings: motif.map((ring) => ring.map(([u, v]): Xy => [x + u, y + v])),
        even: mod(i + j, 2) === 0,
      });
    }
  }
  return out;
}

/** Whether a shape of rings covers a point, by the even-odd rule. */
export function insideRings(rings: readonly Ring[], x: number, y: number): boolean {
  let hit = false;
  for (const ring of rings) {
    if (inside(ring, x, y)) hit = !hit;
  }
  return hit;
}

/**
 * Checker placement: the centre of every cell of `step` layer px whose i + j is even, within
 * `rect`.
 */
export function checkerItems(step: number, rect: Rect): ChunkItem[] {
  const out: ChunkItem[] = [];
  for (let i = Math.floor(rect[0] / step); i <= Math.floor(rect[2] / step); i++) {
    for (let j = Math.floor(rect[1] / step); j <= Math.floor(rect[3] / step); j++) {
      if (mod(i + j, 2) !== 0) continue;
      out.push({ i, j, id: `${i},${j}`, x: (i + 0.5) * step, y: (j + 0.5) * step });
    }
  }
  return out;
}

export type ChunkRule = { chunk: Xy; chance: number };
export type ChunkItem = { i: number; j: number; id: string; x: number; y: number };

/**
 * Items of one chunked layer whose chunks meet `rect`: chunk (i, j) holds one item when
 * unit(seed, `i,j`, salt) is below `chance`, at ((i + 0.2 + 0.6 u) w, (j + 0.2 + 0.6 v) h) with
 * u and v from the salts `{salt}-x` and `{salt}-y`.
 */
export function chunkItems(seed: number, salt: string, rule: ChunkRule, rect: Rect): ChunkItem[] {
  const [w, h] = rule.chunk;
  const out: ChunkItem[] = [];
  for (let i = Math.floor(rect[0] / w); i <= Math.floor(rect[2] / w); i++) {
    for (let j = Math.floor(rect[1] / h); j <= Math.floor(rect[3] / h); j++) {
      const id = `${i},${j}`;
      if (unit(seed, id, salt) >= rule.chance) {
        continue;
      }
      out.push({
        i,
        j,
        id,
        x: (i + 0.2 + 0.6 * unit(seed, id, `${salt}-x`)) * w,
        y: (j + 0.2 + 0.6 * unit(seed, id, `${salt}-y`)) * h,
      });
    }
  }
  return out;
}

/** Even-odd point-in-polygon test. */
export function inside(points: readonly Xy[], x: number, y: number): boolean {
  let hit = false;
  for (let k = 0, l = points.length - 1; k < points.length; l = k++) {
    const [xk, yk] = points[k]!;
    const [xl, yl] = points[l]!;
    if (yk > y !== yl > y && x < ((xl - xk) * (y - yk)) / (yl - yk) + xk) {
      hit = !hit;
    }
  }
  return hit;
}
