// The scrap round Sunflower's salvagers' yard (art/feature-trails.md, Scrap scatter): torn plates of
// round hull, ribbed inside and striped outside. Writes one sheet to public/art/sunflower/ and its
// rows in Sunflower's manifest.
// Usage: node art/tools/hull-scrap.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { contrast } from "@andornaut/art-kit/build/colour";
import { seededRandom } from "@andornaut/game-kit/runtime/random";

import { DISPLAY_SCALE } from "./crafts.ts";
import { mergeEntries } from "./manifest.ts";
import { shelves } from "./sheet-grid.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const { galaxies } = JSON.parse(readFileSync(`${art}galaxies.json`, "utf8")) as {
  galaxies: Record<string, { colors: Record<string, string> }>;
};
const FIELD = galaxies.sunflower!.colors.background!;

// Five tones each, lit to shadow.
const HULL = ["#c3bca2", "#aea78c", "#968f78", "#7d7765", "#656053"] as const;
const INSIDE = ["#7a7364", "#6a6457", "#59544a", "#4b4740", "#403c37"] as const;
const STRIPE = ["#d0a055", "#bd8d45", "#a4783a", "#8a6431", "#735329"] as const;
const RIB = ["#a9b0ae", "#949c9b", "#7e8686", "#697071", "#565d5e"] as const;
type Ramp = typeof HULL | typeof INSIDE | typeof STRIPE | typeof RIB;

// Screen right, away from the viewer along the ground, and up.
type Point = readonly [number, number, number];
type Face = { points: Point[]; front: Ramp; back: Ramp };
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Point): Point => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};
// The viewer looks down at 30 degrees; the light comes from the upper left.
const RISE = Math.PI / 6;
const VIEW: Point = [0, -Math.cos(RISE), Math.sin(RISE)];
const LIGHT = unit([-0.55, -0.25, 0.8]);

const rnd = seededRandom(0x5c4a);
const between = (low: number, high: number) => low + (high - low) * rnd();
const fixed = (value: number, digits = 1) => Number(value.toFixed(digits)) + 0;

type Plate = { radius: number; length: number; span: number; ribs: number; taper: number };
/** A torn plate of a round hull, its axis along y, each edge jagged. `span` is degrees of the round. */
function plate({ length, radius, ribs, span, taper }: Plate): Face[] {
  const sides = Math.max(5, Math.round(span / 14));
  // Along the axis: plain hull, the stripe, plain hull.
  const bands = [
    { from: 0, to: 0.56, front: HULL },
    { from: 0.56, to: 0.67, front: STRIPE },
    { from: 0.67, to: 1, front: HULL },
  ] as const;
  const tear = () => Array.from({ length: sides + 1 }, () => between(0, 0.3));
  const [near, far] = [tear(), tear()];
  const at = (i: number, v: number, inset = 1): Point => {
    const angle = ((-span / 2 + (span * i) / sides) * Math.PI) / 180;
    const reach = radius * inset * (1 + (taper - 1) * v);
    return [reach * Math.sin(angle), length * (v - 0.5), reach * Math.cos(angle)];
  };
  const torn = (i: number, v: number) => Math.min(Math.max(v, near[i]!), 1 - far[i]!);
  const faces: Face[] = [];
  for (let i = 0; i < sides; i++) {
    for (const { from: v, front, to: w } of bands) {
      const points = [
        at(i, torn(i, v)),
        at(i + 1, torn(i + 1, v)),
        at(i + 1, torn(i + 1, w)),
        at(i, torn(i, w)),
      ];
      faces.push({ points, front, back: INSIDE });
    }
    for (let k = 0; k < ribs; k++) {
      const v = (k + 0.7) / (ribs + 0.4);
      if (torn(i, v) !== v || torn(i + 1, v) !== v) continue;
      const wall = [at(i, v, 0.95), at(i + 1, v, 0.95), at(i + 1, v, 0.82), at(i, v, 0.82)];
      const edge = [
        at(i, v - 0.02, 0.82),
        at(i + 1, v - 0.02, 0.82),
        at(i + 1, v + 0.03, 0.82),
        at(i, v + 0.03, 0.82),
      ];
      for (const points of [wall, edge]) faces.push({ points, front: RIB, back: RIB });
    }
  }
  return faces;
}

type Drawn = { depth: number; fill: string; points: [number, number][] };
/** The faces turned by `yaw`, `pitch` and `roll`, each in one flat tone, farthest first. */
function draw(faces: readonly Face[], yaw: number, pitch: number, roll: number): Drawn[] {
  const [ca, sa, cb, sb, cc, sc] = [yaw, pitch, roll].flatMap((a) => [
    Math.cos(a),
    Math.sin(a),
  ]) as [number, number, number, number, number, number];
  const turn = ([x, y, z]: Point): Point => {
    const [y1, z1] = [y * cc - z * sc, y * sc + z * cc];
    const [x2, z2] = [x * cb + z1 * sb, -x * sb + z1 * cb];
    return [x2 * ca - y1 * sa, x2 * sa + y1 * ca, z2];
  };
  return faces
    .flatMap(({ back, front, points }): Drawn[] => {
      const turned = points.map(turn);
      // A torn edge can close a face to a line or a triangle; its diagonals still give its normal.
      const across = cross(minus(turned[2]!, turned[0]!), minus(turned[3]!, turned[1]!));
      if (Math.hypot(...across) < 1e-6) return [];
      const normal = unit(across);
      const seen = dot(normal, VIEW) >= 0;
      const lit = (seen ? 1 : -1) * dot(normal, LIGHT);
      const tone = Math.max(0, Math.min(4, Math.round(2.2 - 2.6 * lit)));
      return [
        {
          depth: turned.reduce((sum, point) => sum + dot(point, VIEW), 0) / turned.length,
          fill: (seen ? front : back)[tone]!,
          points: turned.map(([x, y, z]) => [x, -(z * Math.cos(RISE) + y * Math.sin(RISE))]),
        },
      ];
    })
    .toSorted((a, b) => a.depth - b.depth);
}

// Twelve plates, by their size in display px, so no two in a scatter need be alike.
const SIZES = [74, 66, 60, 56, 52, 48, 44, 40, 36, 32, 27, 22] as const;
const SPANS = [130, 165, 95, 210, 150, 110, 180, 95, 140, 200, 120, 100] as const;
const sprites = SIZES.map((size, i) => {
  const faces = plate({
    length: size * 1.7,
    radius: size * 0.8,
    ribs: 2 + (i % 3),
    span: SPANS[i]!,
    taper: between(0.7, 1.05),
  });
  const drawn = draw(faces, between(0, 2 * Math.PI), between(-0.7, 0.7), between(-0.9, 0.9));
  const xs = drawn.flatMap(({ points }) => points.map(([x]) => x / DISPLAY_SCALE));
  const ys = drawn.flatMap(({ points }) => points.map(([, y]) => y / DISPLAY_SCALE));
  const [left, up] = [Math.floor(Math.min(...xs)) - 2, Math.floor(Math.min(...ys)) - 2];
  return {
    drawn,
    height: Math.ceil(Math.max(...ys)) + 2 - up,
    id: `hull-scrap-${i}`,
    left,
    up,
    width: Math.ceil(Math.max(...xs)) + 2 - left,
  };
});

const { at, height, width } = shelves(sprites.map((sprite) => [sprite.width, sprite.height]));
const roots = sprites.map((sprite, i) => {
  const [x, y] = at[i]!;
  const paths = sprite.drawn.map(({ fill, points }) => {
    const d = points
      .map(
        ([u, v]) =>
          `${fixed(u / DISPLAY_SCALE - sprite.left)},${fixed(v / DISPLAY_SCALE - sprite.up)}`,
      )
      .join("L");
    // A hairline of the face's own tone closes the seams between neighbours.
    return `<path fill="${fill}" stroke="${fill}" d="M${d}Z"/>`;
  });
  const box = `width="${sprite.width}" height="${sprite.height}" viewBox="0 0 ${sprite.width} ${sprite.height}"`;
  return `<svg id="${sprite.id}" x="${x}" y="${y}" xmlns="http://www.w3.org/2000/svg" ${box}><g stroke-width="1" stroke-linejoin="round">${paths.join("")}</g></svg>`;
});
writeFileSync(
  `${art}sunflower/hull-scrap-sheet.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${roots.join("")}</svg>\n`,
);
mergeEntries(
  "sunflower",
  (id) => id.startsWith("hull-scrap-"),
  sprites.map((sprite) => ({
    id: sprite.id,
    path: "/art/sunflower/hull-scrap-sheet.svg",
    svgSheet: true,
    width: sprite.width,
    height: sprite.height,
    displayWidth: sprite.width * DISPLAY_SCALE,
    displayHeight: sprite.height * DISPLAY_SCALE,
    pivot: { x: 0.5, y: 0.5 },
    facing: "fixed",
  })),
);
console.log(
  `hull scrap: sheet ${width} by ${height};`,
  sprites
    .map((s) => `${Math.round(s.width * DISPLAY_SCALE)}x${Math.round(s.height * DISPLAY_SCALE)}`)
    .join(" "),
);
console.log(
  [...HULL, ...INSIDE, ...STRIPE, ...RIB]
    .map((tone) => `${tone} ${contrast(tone.slice(1), FIELD.slice(1)).toFixed(2)}`)
    .join(", "),
);
