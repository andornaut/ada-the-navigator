// Phantom's smoke (art/feature-trails.md, Smoke bank): curling violet wisps round a blockaded
// settlement, on the trail to it and in a lookalike patch, as flat shapes and their places in world
// units that Tech draws at runtime. Writes public/art/phantom/smoke.json and links it in Phantom's
// manifest.
// Usage: node art/tools/smoke-bank.ts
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
const FIELD = galaxies.phantom!.colors.background!;
const TONES = { body: "#6a5880", light: "#8a74a4" } as const;

// Gameplay's sizes, in world units.
const RADIUS = 1500;
const TRAIL = { length: 2400, width: 700 } as const;
const PATCH = { length: 1200, width: 500 } as const;
// No wisp comes nearer the settlement's middle than this.
const CLEAR = 130;
const GAP = 11;

type Point = readonly [number, number];
type Station = { x: number; y: number; half: number };
const fixed = (value: number, digits: number) => Number(value.toFixed(digits)) + 0;

// A wisp of length 1 along x, from its thin tail at 0 to its curl at 1: a waving strand that rolls
// over into a shrinking spiral.
const STRAND = 0.78;
const CURL = 0.15;
const TURN = 4.7;
const STEPS = 44;
type Wave = { sway: number; phase: number; half: number };
const WAVES: readonly Wave[] = [
  { sway: 0.045, phase: 0.2, half: 0.05 },
  { sway: 0.06, phase: 2.1, half: 0.046 },
  { sway: 0.035, phase: 3.9, half: 0.054 },
];
function middle({ half, phase, sway }: Wave): Station[] {
  const wave = (v: number) => sway * Math.sin(phase + 4.6 * v) * (1 - v) ** 0.6;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const u = i / STEPS;
    const width = half * Math.min(1, u / 0.5) ** 0.8 * Math.min(1, (1 - u) / 0.42) ** 0.75;
    if (u <= 0.6) return { x: (STRAND * u) / 0.6, y: wave(u / 0.6), half: width };
    const v = (u - 0.6) / 0.4;
    const radius = CURL * (1 - 0.66 * v);
    return {
      x: STRAND + radius * Math.sin(TURN * v),
      y: CURL - radius * Math.cos(TURN * v),
      half: width,
    };
  });
}
/** The outline of a strand `share` of its width, over the stations from `first` to `last`. */
function outline(line: readonly Station[], share: number, first: number, last: number): Point[] {
  const [left, right]: [Point[], Point[]] = [[], []];
  for (let i = first; i <= last; i++) {
    const at = line[i]!;
    const [from, to] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const [nx, ny] = [-(to.y - from.y) / length, (to.x - from.x) / length];
    const taper = share === 1 ? 1 : Math.sin((Math.PI * (i - first)) / (last - first)) ** 0.5;
    const half = at.half * share * taper;
    left.push([fixed(at.x + nx * half, 4), fixed(at.y + ny * half, 4)]);
    right.push([fixed(at.x - nx * half, 4), fixed(at.y - ny * half, 4)]);
  }
  return [...left, ...right.toReversed()];
}
const lines = WAVES.map(middle);
const shapes = lines.map((line) => ({
  body: outline(line, 1, 0, STEPS),
  light: outline(line, 0.4, 4, STEPS - 3),
}));

// Placement: a wisp is its middle point, the angle its curl points at, its length, its side and its
// shape. Every candidate that would touch a wisp already placed is dropped.
type Wisp = { x: number; y: number; angle: number; length: number; side: 1 | -1; shape: number };
const rnd = seededRandom(0x5301);
const between = (low: number, high: number) => low + (high - low) * rnd();
const stations = ({ angle, length, shape, side, x, y }: Wisp): Station[] => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return lines[shape]!.filter((_, i) => i % 3 === 0).map((at) => {
    const [along, across] = [(at.x - 0.5) * length, at.y * length * side];
    return { x: x + along * c - across * s, y: y + along * s + across * c, half: at.half * length };
  });
};
/** The distance between two wisps' middles, the short way round a tile `wrap` long. */
function apart(a: Wisp, b: Wisp, wrap: number): number {
  const dx = Math.abs(a.x - b.x);
  return Math.hypot(wrap ? Math.min(dx, Math.abs(wrap - dx)) : dx, a.y - b.y);
}
/** Place up to `count` wisps from `propose`, clear of each other and, with `wrap`, of the next tile. */
function place(
  count: number,
  propose: () => Wisp,
  inside: (at: Station) => boolean,
  wrap = 0,
): Wisp[] {
  const placed: { wisp: Wisp; line: Station[] }[] = [];
  for (let tries = 0; tries < 12000 && placed.length < count; tries++) {
    const wisp = propose();
    const line = stations(wisp);
    if (!line.every(inside)) continue;
    const touches = placed.some(
      (other) =>
        apart(other.wisp, wisp, wrap) < (other.wisp.length + wisp.length) / 1.6 &&
        other.line.some((a) =>
          line.some((b) => {
            const dx = Math.abs(a.x - b.x);
            const near = wrap ? Math.min(dx, Math.abs(wrap - dx)) : dx;
            return Math.hypot(near, a.y - b.y) < a.half + b.half + GAP;
          }),
        ),
    );
    if (!touches) placed.push({ wisp, line });
  }
  return placed.map(({ wisp }) => wisp);
}
const some = (x: number, y: number, angle: number): Wisp => ({
  x,
  y,
  angle,
  length: between(200, 330),
  side: rnd() < 0.5 ? 1 : -1,
  shape: Math.floor(rnd() * WAVES.length),
});

// Round the settlement the wisps circle one way and lean in towards it.
const bank = place(
  300,
  () => {
    const [turn, radius] = [between(0, 2 * Math.PI), RADIUS * Math.sqrt(rnd())];
    const angle = turn + Math.PI / 2 + between(0.35, 0.75);
    return { ...some(radius * Math.cos(turn), radius * Math.sin(turn), angle), side: 1 };
  },
  ({ x, y }) => Math.hypot(x, y) > CLEAR && Math.hypot(x, y) < RADIUS,
);
const trail = place(
  62,
  () =>
    some(
      between(0, TRAIL.length),
      between(-TRAIL.width / 2, TRAIL.width / 2),
      between(-0.16, 0.16),
    ),
  ({ half, y }) => Math.abs(y) + half < TRAIL.width / 2,
  TRAIL.length,
);
let turned = 0;
const patch = place(
  16,
  () =>
    some(
      between(-PATCH.length / 2, PATCH.length / 2),
      between(-PATCH.width / 2, PATCH.width / 2),
      (turned++ % 2 ? Math.PI : 0) + between(-0.16, 0.16),
    ),
  ({ half, x, y }) => ((Math.abs(x) + half) / 600) ** 2 + ((Math.abs(y) + half) / 250) ** 2 < 1.15,
);

// `from` is the density at which a wisp shows, dealt so every prefix is spread over the area.
const tuples = (wisps: readonly Wisp[]) =>
  wisps.map(({ angle, length, shape, side, x, y }, i) => [
    Math.round(x),
    Math.round(y),
    fixed(i / wisps.length, 3),
    shape,
    Math.round(length),
    fixed(angle % (2 * Math.PI), 2),
    side,
  ]);
const spec = {
  version: 1,
  tones: TONES,
  shapes,
  fade: 0.05,
  bank: {
    radius: RADIUS,
    density: { whole: 1, thinned: 0.25 },
    thinSeconds: 3,
    wisps: tuples(bank),
  },
  trail: { ...TRAIL, density: { tip: 0.3, place: 1 }, wisps: tuples(trail) },
  patch: { ...PATCH, wisps: tuples(patch) },
};
const file = `${art}phantom/smoke.json`;
writeFileSync(file, await format(json(spec), { ...(await resolveConfig(file)), filepath: file }));
linkData("phantom", { smoke: "/art/phantom/smoke.json" });
const ratio = (tone: string) => `${contrast(tone.slice(1), FIELD.slice(1)).toFixed(2)}:1`;
console.log(
  `smoke wisps: bank ${bank.length}, trail ${trail.length}, patch ${patch.length};`,
  Object.values(TONES).map((tone) => `${tone} ${ratio(tone)}`),
);
