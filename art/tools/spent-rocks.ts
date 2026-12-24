// Cartwheel's spent rocks (art/feature-trails.md, Spent rocks): drilled rubble, some of it under a
// dead drill pod, strung out behind the biggest rock of each cluster on the trail to the mining hub.
// Writes one sheet and the clusters' places to public/art/cartwheel/, with their rows and link in
// Cartwheel's manifest.
// Usage: node art/tools/spent-rocks.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { contrast } from "@andornaut/art-kit/build/colour";
import { seededRandom } from "@andornaut/game-kit/runtime/random";
import { format, resolveConfig } from "prettier";

import { DISPLAY_SCALE } from "./crafts.ts";
import { linkData, mergeEntries } from "./manifest.ts";
import { json } from "./projection.ts";
import { shelves } from "./sheet-grid.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const { galaxies } = JSON.parse(readFileSync(`${art}galaxies.json`, "utf8")) as {
  galaxies: Record<string, { colors: Record<string, string> }>;
};
const FIELD = galaxies.cartwheel!.colors.background!;

// Clay lit from the upper left, lightest first; the bores; the pods' dull steel.
const CLAY = ["#cbb0a4", "#b8998b", "#a68778", "#927466", "#7d6155", "#66503f"] as const;
const BORE = { rim: "#5a463c", deep: "#463630" } as const;
const STEEL = { lit: "#aaa4b1", top: "#857f8e", under: "#5f596a" } as const;

type Flat = readonly [number, number];
type Shape = { fill: string; points: Flat[]; seam?: boolean };
const rnd = seededRandom(0x0c4e);
const between = (low: number, high: number) => low + (high - low) * rnd();
const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
const fixed = (value: number, digits = 1) => Number(value.toFixed(digits)) + 0;

// ------------------------------------------------------------------ rocks

// Sizes are display px: a rock's `radius` is its mean reach from its middle.
const ellipse = (x: number, y: number, rx: number, ry: number): Flat[] =>
  Array.from({ length: 20 }, (_, i) => {
    const angle = (i * Math.PI) / 10;
    return [x + rx * Math.cos(angle), y + ry * Math.sin(angle)];
  });
const facing = (x: number, y: number, dull: number) => {
  const towards = Math.cos(Math.atan2(y, x) - (225 * Math.PI) / 180);
  return CLAY[Math.max(0, Math.min(4, Math.round(2 - 2 * towards + dull)))]!;
};

function rock(radius: number): Shape[] {
  const sides = pick([5, 6, 7, 8]);
  const [squash, stretch, lean] = [between(0.5, 0.85), between(0.75, 1.35), between(-0.6, 0.6)];
  const top = Array.from({ length: sides }, (_, i): Flat => {
    const angle = ((i + between(-0.38, 0.38)) * 2 * Math.PI) / sides;
    const reach = radius * between(0.68, 1.18);
    const [x, y] = [
      reach * stretch * Math.cos(angle),
      ((reach * squash) / stretch) * Math.sin(angle),
    ];
    return [x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean)];
  });
  const depth = radius * between(0.28, 0.6);
  const peak: Flat = [radius * between(-0.22, 0.22), -radius * between(0.02, 0.22)];
  const base = top.map(([x, y]): Flat => [x * between(0.72, 0.9), y * 0.86 + depth]);
  const shapes: Shape[] = [];
  const next = (i: number) => (i + 1) % sides;
  for (let i = 0; i < sides; i++) {
    const [a, b] = [top[i]!, top[next(i)]!];
    if (a[1] + b[1] <= -0.24 * radius) continue;
    const fill = a[0] + b[0] < 0 ? CLAY[4] : CLAY[5];
    shapes.push({ fill, points: [a, b, base[next(i)]!, base[i]!], seam: true });
  }
  for (let i = 0; i < sides; i++) {
    const [a, b] = [top[i]!, top[next(i)]!];
    const fill = facing(a[0] + b[0] - 2 * peak[0], a[1] + b[1] - 2 * peak[1], pick([-0.5, 0, 0.5]));
    shapes.push({ fill, points: [a, b, peak], seam: true });
  }
  if (radius > 8) {
    for (let i = radius < 17 ? 1 : pick([1, 1, 2, 3]); i > 0; i--)
      shapes.push(...bore(radius, peak));
  }
  return shapes;
}

function bore(radius: number, peak: Flat): Shape[] {
  const angle = between(0, 2 * Math.PI);
  const size = radius * between(0.17, 0.36);
  const x = peak[0] + radius * 0.3 * Math.cos(angle);
  const y = peak[1] * 0.4 + radius * 0.2 * Math.sin(angle);
  const rim = Array.from({ length: 8 }, (_, i): Flat => {
    const turn = (i * Math.PI) / 4;
    return [
      x + size * between(0.8, 1.15) * Math.cos(turn),
      y + size * 0.62 * between(0.8, 1.15) * Math.sin(turn),
    ];
  });
  return [
    { fill: BORE.rim, points: rim },
    { fill: BORE.deep, points: rim.map(([u, v]): Flat => [u, v < y ? v + size * 0.26 : v]) },
  ];
}

/** A dead drill pod: a flat steel hull on two stub arms, its bit still in the rock. */
function pod(radius: number): Shape[] {
  const q = Math.min(24, Math.max(15, radius * 0.72));
  const lean = between(-0.42, 0.42);
  const arm = (side: 1 | -1): Flat[] => [
    [side * q * 0.36, q * -0.6],
    [side * q * 0.7, q * -0.84],
    [side * q * 0.74, q * -0.75],
    [side * q * 0.38, q * -0.48],
  ];
  const shapes: Shape[] = [
    { fill: BORE.deep, points: ellipse(0, q * 0.06, q * 0.24, q * 0.12) },
    { fill: STEEL.under, points: arm(1) },
    { fill: STEEL.under, points: arm(-1) },
    {
      fill: STEEL.under,
      points: [
        [q * -0.13, q * -0.35],
        [q * 0.13, q * -0.35],
        [0, q * 0.12],
      ],
    },
    {
      fill: STEEL.lit,
      points: [
        [q * -0.13, q * -0.35],
        [0, q * -0.35],
        [0, q * 0.12],
      ],
    },
    { fill: STEEL.under, points: ellipse(0, q * -0.52, q * 0.42, q * 0.24) },
    { fill: STEEL.top, points: ellipse(0, q * -0.58, q * 0.42, q * 0.21) },
    { fill: STEEL.lit, points: ellipse(q * -0.07, q * -0.66, q * 0.2, q * 0.11) },
  ];
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  return shapes.map(({ fill, points }) => ({
    fill,
    points: points.map(([x, y]): Flat => [x * c - y * s, x * s + y * c]),
  }));
}

const CLASSES = [
  { name: "large", radii: [29, 34, 38, 43, 47], pods: 3 },
  { name: "medium", radii: [15, 17, 19, 21, 23, 25, 27], pods: 2 },
  { name: "small", radii: [8.5, 9.5, 10.5, 11.5, 12.5, 13.5], pods: 0 },
  { name: "crumb", radii: [3.6, 4.2, 4.8, 5.4, 6], pods: 0 },
] as const;
const sprites = CLASSES.flatMap(({ name, pods, radii }) =>
  radii.map((radius, i) => {
    // The pods sit on every other rock of a class, from its largest down.
    const manned = (radii.length - 1 - i) % 2 === 0 && (radii.length - 1 - i) / 2 < pods;
    const shapes = [...rock(radius), ...(manned ? pod(radius) : [])];
    const xs = shapes.flatMap(({ points }) => points.map(([x]) => x / DISPLAY_SCALE));
    const ys = shapes.flatMap(({ points }) => points.map(([, y]) => y / DISPLAY_SCALE));
    const [left, up] = [Math.floor(Math.min(...xs)) - 2, Math.floor(Math.min(...ys)) - 2];
    const width = Math.ceil(Math.max(...xs)) + 2 - left;
    const height = Math.ceil(Math.max(...ys)) + 2 - up;
    // The farthest drawn point from the pivot, in display px.
    const reach = Math.max(...xs.map((x, k) => Math.hypot(x, ys[k]!))) * DISPLAY_SCALE;
    return {
      height,
      id: `spent-rock-${name}-${i}`,
      kind: name,
      left,
      manned,
      reach,
      shapes,
      up,
      width,
    };
  }),
);

const { at, height, width } = shelves(sprites.map((sprite) => [sprite.width, sprite.height]));
const roots = sprites.map((sprite, i) => {
  const [x, y] = at[i]!;
  const paths = sprite.shapes.map(({ fill, points, seam }) => {
    const d = points
      .map(
        ([u, v]) =>
          `${fixed(u / DISPLAY_SCALE - sprite.left)},${fixed(v / DISPLAY_SCALE - sprite.up)}`,
      )
      .join("L");
    // Neighbouring facets share an edge; a hairline of the facet's own tone closes the seam.
    const stroke = seam ? ` stroke="${fill}" stroke-width="1" stroke-linejoin="round"` : "";
    return `<path fill="${fill}"${stroke} d="M${d}Z"/>`;
  });
  const box = `width="${sprite.width}" height="${sprite.height}" viewBox="0 0 ${sprite.width} ${sprite.height}"`;
  return `<svg id="${sprite.id}" x="${x}" y="${y}" xmlns="http://www.w3.org/2000/svg" ${box}>${paths.join("")}</svg>`;
});
const PATH = "/art/cartwheel/spent-rocks-sheet.svg";
writeFileSync(
  `${art}cartwheel/spent-rocks-sheet.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${roots.join("")}</svg>\n`,
);
mergeEntries(
  "cartwheel",
  (id) => id.startsWith("spent-rock-"),
  sprites.map((sprite) => ({
    id: sprite.id,
    path: PATH,
    svgSheet: true,
    width: sprite.width,
    height: sprite.height,
    displayWidth: sprite.width * DISPLAY_SCALE,
    displayHeight: sprite.height * DISPLAY_SCALE,
    pivot: {
      x: fixed(-sprite.left / sprite.width, 5),
      y: fixed(-sprite.up / sprite.height, 5),
    },
    facing: "fixed",
  })),
);

// ------------------------------------------------------------------ places

// Gameplay's sizes, in world units.
const TRAIL = { length: 2400, width: 700 } as const;
const PATCH = { length: 1200, width: 500 } as const;
// The projection draws a world distance at no less than 1 / sqrt(2) of it, so rocks this far
// apart, in reaches, never touch on screen at any trail angle.
const APART = 1.5;
type Rock = { x: number; y: number; sprite: number };
type Cluster = { rocks: Rock[] };
const ofKind = (kind: string) => sprites.flatMap((sprite, i) => (sprite.kind === kind ? [i] : []));
const kinds = {
  crumb: ofKind("crumb"),
  large: ofKind("large"),
  medium: ofKind("medium"),
  small: ofKind("small"),
};

/** One cluster at `(x, y)`: a lead rock, and the rest strewn behind it, `-side` along x. */
function cluster(x: number, y: number, side: number): Cluster {
  const lead = rnd();
  const first = pick(lead < 0.42 ? kinds.large : lead < 0.8 ? kinds.medium : kinds.small);
  const rocks: Rock[] = [{ x, y, sprite: first }];
  const count = pick([0, 1, 1, 2, 2, 3, 3, 4, 5, 6, 8]);
  const stray = sprites[first]!.reach;
  for (let i = 0; i < count; i++) {
    const size = rnd();
    const sprite = pick(size < 0.5 ? kinds.crumb : size < 0.87 ? kinds.small : kinds.medium);
    const { reach } = sprites[sprite]!;
    for (let tries = 0; tries < 40; tries++) {
      const back = (stray + reach) * between(0.2, 1.5) + 95 * rnd() ** 2;
      const across = (stray + 26) * between(-1.5, 1.5);
      const next = { x: x - side * back, y: y + across, sprite };
      if (rocks.every((other) => clear(other, next))) {
        rocks.push(next);
        break;
      }
    }
  }
  return { rocks };
}
const clear = (a: Rock, b: Rock, wrap = 0, room = 0) => {
  const dx = Math.abs(a.x - b.x);
  const near = wrap ? Math.min(dx, Math.abs(wrap - dx)) : dx;
  return (
    Math.hypot(near, a.y - b.y) >
    APART * (sprites[a.sprite]!.reach + sprites[b.sprite]!.reach) + room
  );
};
function place(count: number, propose: () => Cluster, inside: (rock: Rock) => boolean, wrap = 0) {
  const placed: Cluster[] = [];
  for (let tries = 0; tries < 8000 && placed.length < count; tries++) {
    const next = propose();
    const fits =
      next.rocks.every(inside) &&
      placed.every((other) =>
        other.rocks.every((a) => next.rocks.every((b) => clear(a, b, wrap, 14))),
      );
    if (fits) placed.push(next);
  }
  // The early places take the big rocks most easily, so deal the order anew: `from` follows it.
  for (let i = placed.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [placed[i], placed[j]] = [placed[j]!, placed[i]!];
  }
  return placed;
}
const trail = place(
  84,
  () => cluster(between(0, TRAIL.length), between(-TRAIL.width / 2, TRAIL.width / 2), 1),
  ({ sprite, y }) => Math.abs(y) + sprites[sprite]!.reach < TRAIL.width / 2,
  TRAIL.length,
);
let turned = 0;
const patch = place(
  14,
  () =>
    cluster(
      between(-PATCH.length / 2, PATCH.length / 2),
      between(-PATCH.width / 2, PATCH.width / 2),
      turned++ % 2 ? 1 : -1,
    ),
  ({ sprite, x, y }) => {
    const { reach } = sprites[sprite]!;
    return ((Math.abs(x) + reach) / 600) ** 2 + ((Math.abs(y) + reach) / 250) ** 2 < 1.2;
  },
);
const tuples = (clusters: readonly Cluster[]) =>
  clusters.flatMap(({ rocks }, i) =>
    rocks.map(({ sprite, x, y }) => [
      Math.round(x),
      Math.round(y),
      fixed(i / clusters.length, 3),
      sprite,
    ]),
  );
const file = `${art}cartwheel/spent-rocks.json`;
const spec = {
  version: 1,
  sprites: sprites.map(({ id }) => id),
  trail: { ...TRAIL, density: { tip: 0.22, place: 1 }, clear: 150, rocks: tuples(trail) },
  patch: { ...PATCH, rocks: tuples(patch) },
};
writeFileSync(file, await format(json(spec), { ...(await resolveConfig(file)), filepath: file }));
linkData("cartwheel", { spentRocks: "/art/cartwheel/spent-rocks.json" });

const count = (clusters: readonly Cluster[]) =>
  `${clusters.length} clusters, ${clusters.reduce((sum, { rocks }) => sum + rocks.length, 0)} rocks`;
console.log(
  `spent rocks: ${sprites.length} sprites on ${width} by ${height}; trail ${count(trail)}; patch ${count(patch)};`,
  [...CLAY, ...Object.values(BORE), ...Object.values(STEEL)]
    .map((tone) => `${tone} ${contrast(tone.slice(1), FIELD.slice(1)).toFixed(2)}:1`)
    .join(", "),
);
