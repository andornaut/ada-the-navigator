// The trails that lead Ada to a story place (art/feature-trails.md): one repeating tile of marks per
// feature, in world units along and across the trail, that Tech draws at runtime. Writes Sunflower's
// seed drift to public/art/sunflower/seed-drift.json and links it in that galaxy's manifest.
// Usage: node art/tools/feature-trails.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { contrast } from "@andornaut/art-kit/build/colour";
import { seededRandom } from "@andornaut/game-kit/runtime/random";
import { format, resolveConfig } from "prettier";

import { linkData } from "./manifest.ts";
import { json } from "./projection.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const { galaxies } = JSON.parse(readFileSync(`${art}galaxies.json`, "utf8")) as {
  galaxies: Record<string, { colors: Record<string, string> }>;
};
const FIELD = galaxies.sunflower!.colors.background!;

// Gameplay's trail: `width` across. The tile repeats every `length` along it.
const WIDTH = 700;
const TILE = 2400;

// A band's half width along its length, as [part of the length, part of `half`], from the far end to
// the end nearer the place. A trail's bands swell towards the place, a patch's are even.
const TRAIL_PROFILE = [
  [0, 0],
  [0.14, 0.13],
  [0.3, 0.34],
  [0.46, 0.64],
  [0.6, 0.9],
  [0.7, 1],
  [0.79, 0.88],
  [0.88, 0.55],
  [0.95, 0.2],
  [1, 0],
] as const;
const PATCH_PROFILE = [
  [0, 0],
  [0.1, 0.25],
  [0.25, 0.7],
  [0.4, 0.96],
  [0.5, 1],
  [0.6, 0.96],
  [0.75, 0.7],
  [0.9, 0.25],
  [1, 0],
] as const;

const BANDS = [
  { color: "#dfc67a", count: 6, half: [70, 120], length: [1300, 1700] },
  { color: "#d9b85a", count: 7, half: [26, 48], length: [1000, 1500] },
  { color: "#cfa63c", count: 6, half: [9, 17], length: [800, 1300] },
] as const;
const SEED_TONES = [
  { body: "#c98d1c", shade: "#8f5f10", glint: "#f2c65a" },
  { body: "#b87c16", shade: "#80530d", glint: "#e8b545" },
  { body: "#dba02a", shade: "#a06c14", glint: "#ffe08a" },
] as const;
const SPORE_TONES = ["#fff3c4", "#c2922c"] as const;
const SEED_COUNT = 260;
const SPORE_COUNT = 300;

const rnd = seededRandom(0xd21f7);
const between = (low: number, high: number) => low + (high - low) * rnd();
const fixed = (value: number, digits = 0) => Number(value.toFixed(digits)) + 0;

/** Order `count` marks so every prefix by `from` stays spread along the tile. */
const spread = (index: number, step: number) => (index * step) % 1;

// `from` is the density at which a mark appears: the first of each kind shows from the trail's tip.
const bands = BANDS.flatMap(({ color, count, half, length }, kind) =>
  Array.from({ length: count }, (_, i) => {
    const reach = fixed(between(half[0], half[1]));
    const room = WIDTH / 2 - reach;
    return {
      color,
      s: fixed(TILE * ((spread(i, 0.618034) + 0.27 * kind + 0.05 * rnd()) % 1)),
      d: fixed(room * (2 * ((spread(i, 0.754878) + 0.5 + 0.13 * kind) % 1) - 1) * 0.92),
      length: fixed(between(length[0], length[1])),
      half: reach,
      from: fixed((i / count) * 0.92, 3),
    };
  }),
);

// Seeds and spores gather towards the middle line.
const across = () => {
  for (;;) {
    const d = 160 * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    if (Math.abs(d) <= WIDTH / 2 - 10) return fixed(d);
  }
};
const seeds = Array.from({ length: SEED_COUNT }, (_, i) => ({
  s: fixed(TILE * rnd()),
  d: across(),
  size: fixed(between(2.6, 4), 2),
  turn: fixed(between(-50, 50)),
  tone: i % SEED_TONES.length,
  from: fixed(i / SEED_COUNT, 3),
}));
const spores = Array.from({ length: SPORE_COUNT }, (_, i) => ({
  s: fixed(TILE * rnd()),
  d: across(),
  radius: fixed(between(0.9, 1.9), 2),
  tone: i % SPORE_TONES.length,
  from: fixed(i / SPORE_COUNT, 3),
}));

// A lookalike: one still patch, even from end to end, thinning only at its rim. `s` and `d` run from
// its centre.
const PATCH = { length: 1200, width: 500 } as const;
const PATCH_BANDS = [
  { color: "#dfc67a", s: -110, d: -70, length: 900, half: 84 },
  { color: "#dfc67a", s: 150, d: 90, length: 860, half: 76 },
  { color: "#d9b85a", s: 60, d: -120, length: 780, half: 30 },
  { color: "#d9b85a", s: -90, d: 60, length: 900, half: 36 },
  { color: "#d9b85a", s: 200, d: 165, length: 520, half: 24 },
  { color: "#cfa63c", s: -120, d: -40, length: 700, half: 12 },
  { color: "#cfa63c", s: 170, d: 95, length: 640, half: 13 },
] as const;
const inPatch = (): [number, number] => {
  const [angle, radius] = [2 * Math.PI * rnd(), Math.sqrt(rnd())];
  return [
    fixed((PATCH.length / 2 - 10) * radius * Math.cos(angle)),
    fixed((PATCH.width / 2 - 10) * radius * Math.sin(angle)),
  ];
};
const patch = {
  ...PATCH,
  profile: PATCH_PROFILE,
  bands: PATCH_BANDS,
  // Tuples: seeds [s, d, tone, size, turn], spores [s, d, tone, radius].
  seeds: Array.from({ length: 64 }, (_, i) => [
    ...inPatch(),
    i % SEED_TONES.length,
    fixed(between(2.6, 4), 2),
    fixed(between(-50, 50)),
  ]),
  spores: Array.from({ length: 74 }, (_, i) => [
    ...inPatch(),
    i % SPORE_TONES.length,
    fixed(between(0.9, 1.9), 2),
  ]),
};

const drift = {
  version: 1,
  tile: { length: TILE, width: WIDTH },
  // Density at an arm's tip and at its place.
  density: { tip: 0.18, place: 1 },
  // A band's near end may run this far past the place, so the trail is whole there.
  overrun: 700,
  // A mark fades in over this much density past its `from`.
  fade: 0.05,
  // World units per second towards the place, for seeds and spores. The bands hold still.
  speed: 14,
  profile: TRAIL_PROFILE,
  seedShape: {
    body: "M-2.4 0C-1 -1.1 0.3 -1.2 1.1 -0.8A1 1 0 0 1 1.1 0.8C0.3 1.2 -1 1.1 -2.4 0Z",
    shade: "M-2.4 0C-1 1.1 0.3 1.2 1.1 0.8A1 1 0 0 0 1.6 0Z",
    glint: "M-0.4 -0.5L0.9 -0.4",
    glintWidth: 0.28,
  },
  tones: { seeds: SEED_TONES, spores: SPORE_TONES },
  bands,
  // Tuples, to keep the file small: seeds [s, d, from, tone, size, turn], spores [s, d, from, tone, radius].
  seeds: seeds.map(({ d, from, s, size, tone, turn }) => [s, d, from, tone, size, turn]),
  spores: spores.map(({ d, from, radius, s, tone }) => [s, d, from, tone, radius]),
  patch,
};

const file = `${art}sunflower/seed-drift.json`;
writeFileSync(
  file,
  await format(json(drift), { ...(await resolveConfig(file)), filepath: file, printWidth: 100 }),
);
linkData("sunflower", { seedDrift: "/art/sunflower/seed-drift.json" });

const ratio = (tone: string) => `${contrast(tone.slice(1), FIELD.slice(1)).toFixed(2)}:1`;
console.log(
  [
    ...BANDS.map(({ color }) => color),
    ...SEED_TONES.flatMap((tone) => Object.values(tone)),
    ...SPORE_TONES,
  ]
    .map((tone) => `${tone} ${ratio(tone)}`)
    .join(", "),
);
