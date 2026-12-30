// Cartwheel's eight ore-field families, each with a realization for 10 to 14 medium and large
// asteroids, which draw as full crystal rocks.
// The loose cluster keeps its seeded positions; each other family reuses its rock order, shapes
// and start frames, with authored positions eased apart to the footprint gap and field radius.
// `holding` has the ore rocks of a holding point near the hub.
// Writes
// public/art/cartwheel/ore-field.json and links it from Cartwheel's manifest as `oreField`.
// Usage: node art/tools/ore-field.ts (after node art/tools/asteroids.ts)
import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { randomInt, randomPick, seededRandom } from "@andornaut/game-kit/runtime/random";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { format, resolveConfig } from "prettier";

import { linkData } from "./manifest.ts";
import { json } from "./projection.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const dir = `${art}cartwheel/`;
mkdirSync(dir, { recursive: true });

// Gameplay values: 10 to 14 rocks about 900 world units across, and the large ones of each count.
const COUNT = [10, 14] as const;
const LARGE_OF: Readonly<Record<number, number>> = { 10: 3, 11: 3, 12: 4, 13: 4, 14: 5 };
const RADIUS = 450;
// Art values: footprint clearance, placement tries per rock, the first seed searched, and the
// disc fraction a rock centre never falls inside (so the centre stays open).
const GAP = 55;
const TRIES = 4000;
const FIRST_SEED = 23;
const INNER = 0.02;

type Size = "medium" | "large";
interface Rock {
  id: string;
  size: Size;
  footprintRadius: number;
  frames: unknown[];
}

const catalog = JSON.parse(readFileSync(`${art}asteroids.json`, "utf8")) as {
  asteroids: Rock[];
};
const bySize = (size: Size) => catalog.asteroids.filter((rock) => rock.size === size);
const [MEDIUM, LARGE] = [bySize("medium"), bySize("large")];

const r2 = (v: number) => Math.round(v * 100) / 100 + 0;

interface Placed {
  id: string;
  x: number;
  y: number;
  frame: number;
  footprintRadius: number;
}

// The loose cluster's seeded draw order: count, kinds, then each rock's tries and start frame. Null
// when a rock finds no room.
function cluster(seed: number): Placed[] | null {
  const rnd = seededRandom(seed);
  const count = randomInt(rnd, COUNT[0], COUNT[1] + 1);
  const large = LARGE_OF[count]!;
  const kinds = Array.from({ length: count }, (_, i) =>
    randomPick(rnd, i < large ? LARGE : MEDIUM),
  );
  const placed: Placed[] = [];
  for (const rock of kinds) {
    const fp = rock.footprintRadius;
    let spot: Placed | undefined;
    for (let t = 0; t < TRIES && !spot; t++) {
      const a = lerp(0, 2 * Math.PI, rnd());
      const d = (RADIUS - fp) * Math.sqrt(lerp(INNER, 1, rnd()));
      const [x, y] = [d * Math.cos(a), d * Math.sin(a)];
      if (placed.every((p) => Math.hypot(x - p.x, y - p.y) >= fp + p.footprintRadius + GAP)) {
        // Every rock draws a start frame; still rocks show their only frame.
        const frame = randomInt(rnd, 0, 24) % rock.frames.length;
        spot = { footprintRadius: fp, frame, id: rock.id, x, y };
      }
    }
    if (!spot) return null;
    placed.push(spot);
  }
  return placed;
}

function countOf(seed: number): number {
  return randomInt(seededRandom(seed), COUNT[0], COUNT[1] + 1);
}

const drawn = (count: number, seed: number) => (countOf(seed) === count ? cluster(seed) : null);

interface Layout {
  count: number;
  large: number;
  seed: number;
  reach: number;
  rocks: { id: string; position: number[]; frame: number }[];
}

const layouts: Layout[] = [];
for (let count = COUNT[0]; count <= COUNT[1]; count++) {
  let seed = FIRST_SEED;
  let rocks = drawn(count, seed);
  while (!rocks) rocks = drawn(count, ++seed);
  // Rounded positions keep every clearance (checked on the published values).
  const out = rocks.map((rock) => ({ ...rock, x: r2(rock.x), y: r2(rock.y) }));
  for (const [i, a] of out.entries()) {
    if (Math.hypot(a.x, a.y) + a.footprintRadius > RADIUS) {
      throw new Error(`seed ${seed}: ${a.id} leaves the field`);
    }
    for (const b of out.slice(i + 1)) {
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.footprintRadius + b.footprintRadius + GAP) {
        throw new Error(`seed ${seed}: ${a.id} and ${b.id} closer than the gap`);
      }
    }
  }
  const reach = Math.max(...out.map((r) => Math.hypot(r.x, r.y) + r.footprintRadius));
  layouts.push({
    count,
    large: out.filter(({ id }) => LARGE.some((rock) => rock.id === id)).length,
    seed,
    reach: r2(reach),
    rocks: out.map(({ frame, id, x, y }) => ({ id, position: [x, y], frame })),
  });
}

type Position = readonly [number, number];
const FAMILIES = [
  "loose-cluster",
  "crescent",
  "two-pockets",
  "broken-ring",
  "scattered-trail",
  "three-pockets",
  "forked-trail",
  "open-spiral",
] as const;
type Family = (typeof FAMILIES)[number];
const polar = (radius: number, degrees: number): Position => [
  radius * Math.cos((degrees * Math.PI) / 180),
  radius * Math.sin((degrees * Math.PI) / 180),
];

function anchors(family: Family, count: number): Position[] {
  if (family === "broken-ring") {
    return Array.from({ length: count }, (_, i) => polar(380, -153 + (306 * i) / (count - 1)));
  }
  if (family === "crescent") {
    // Two ranks open to one side, the outer the longer.
    const outer = Math.ceil(count * 0.6);
    return [
      ...Array.from({ length: outer }, (_, i) => polar(380, -115 + (230 * i) / (outer - 1))),
      ...Array.from({ length: count - outer }, (_, i) =>
        polar(215, -95 + (190 * i) / (count - outer - 1)),
      ),
    ];
  }
  if (family === "two-pockets" || family === "three-pockets") {
    const pockets = family === "two-pockets" ? 2 : 3;
    const points: Position[] = [];
    for (let pocket = 0; pocket < pockets; pocket++) {
      const amount = Math.floor(count / pockets) + (pocket < count % pockets ? 1 : 0);
      const centre: Position =
        pockets === 2 ? [pocket === 0 ? -240 : 240, 0] : polar(270, 90 + pocket * 120);
      for (let i = 0; i < amount; i++) {
        const offset = polar(pockets === 2 ? 145 : 115, (360 * i) / amount + pocket * 24);
        points.push([centre[0] + offset[0], centre[1] + offset[1]]);
      }
    }
    return points;
  }
  if (family === "scattered-trail") {
    return Array.from({ length: count }, (_, i) => [
      -370 + (740 * i) / (count - 1),
      [-150, 20, 150][i % 3]! + 25 * Math.sin((i * Math.PI) / (count - 1)),
    ]);
  }
  if (family === "forked-trail") {
    // Three arms from the middle rock, each splitting at its end.
    const ends: Readonly<Record<number, readonly Position[]>> = {
      3: [
        [130, 0],
        [255, 12],
        [385, 0],
      ],
      4: [
        [130, 0],
        [250, 0],
        [385, -14],
        [385, 14],
      ],
      5: [
        [130, 0],
        [250, 0],
        [385, -23],
        [385, 0],
        [385, 23],
      ],
    };
    const points: Position[] = [[0, 0]];
    for (let arm = 0; arm < 3; arm++) {
      const amount = Math.floor((count - 1) / 3) + (arm < (count - 1) % 3 ? 1 : 0);
      for (const [radius, turn] of ends[amount]!)
        points.push(polar(radius, -90 + arm * 120 + turn));
    }
    return points;
  }
  if (family === "open-spiral") {
    return Array.from({ length: count }, (_, i) =>
      polar(130 + (255 * i) / (count - 1), -170 + (440 * i) / (count - 1)),
    );
  }
  throw new Error(`No authored anchors for ${family}`);
}

const footprint = new Map(catalog.asteroids.map((rock) => [rock.id, rock.footprintRadius]));

// The least room of a set of rocks, to each other past the gap and to the field's edge.
function marginOf(rocks: Layout["rocks"]): number {
  let margin = Infinity;
  for (const [i, rock] of rocks.entries()) {
    const [x, y] = rock.position;
    const fp = footprint.get(rock.id)!;
    margin = Math.min(margin, RADIUS - Math.hypot(x!, y!) - fp);
    for (const other of rocks.slice(i + 1)) {
      const apart = Math.hypot(x! - other.position[0]!, y! - other.position[1]!);
      margin = Math.min(margin, apart - fp - footprint.get(other.id)! - GAP);
    }
  }
  return margin;
}

// The farthest a rock may ease from its anchor, so that a family keeps its pattern.
const EASE = 60;

// Rocks moved apart, and in from the edge, by just what they lack.
function eased(name: string, rocks: Layout["rocks"]): Layout["rocks"] {
  const at = rocks.map(({ position }) => [...position] as [number, number]);
  const placed = () => rocks.map((rock, i) => ({ ...rock, position: at[i]!.map(r2) }));
  for (let step = 0; step < 4000 && marginOf(placed()) < 0; step++) {
    for (const [i, a] of at.entries()) {
      const fp = footprint.get(rocks[i]!.id)!;
      for (const [j, b] of at.entries()) {
        if (j <= i) continue;
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const apart = Math.hypot(dx, dy);
        const lack = fp + footprint.get(rocks[j]!.id)! + GAP + 0.1 - apart;
        if (lack <= 0) continue;
        const [ux, uy] = [(dx / apart) * (lack / 2), (dy / apart) * (lack / 2)];
        a[0] -= ux;
        a[1] -= uy;
        b[0] += ux;
        b[1] += uy;
      }
      const out = Math.hypot(a[0], a[1]) + fp + 0.1 - RADIUS;
      if (out > 0) {
        const pull = 1 - out / Math.hypot(a[0], a[1]);
        a[0] *= pull;
        a[1] *= pull;
      }
    }
  }
  const moved = Math.max(
    ...at.map(([x, y], i) => Math.hypot(x - rocks[i]!.position[0]!, y - rocks[i]!.position[1]!)),
  );
  if (marginOf(placed()) < 0 || moved > EASE) {
    throw new Error(`${name}: rocks ease ${moved.toFixed(0)} from their anchors, or do not fit`);
  }
  return placed();
}

// Pick spacious anchors for the large rocks without changing their published order or frames.
// Every candidate uses the exact footprint radii, including the smaller rocks that fill it.
function realize(family: Family, layout: Layout): Layout {
  const points = anchors(family, layout.count).map(([x, y]) => [r2(x), r2(y)] as const);
  let best: { margin: number; rocks: Layout["rocks"] } | undefined;
  function candidate(indices: number[]): void {
    const selected = new Set(indices);
    const order = [...indices, ...points.map((_, i) => i).filter((i) => !selected.has(i))];
    const rocks = layout.rocks.map((rock, i) => ({ ...rock, position: [...points[order[i]!]!] }));
    const margin = marginOf(rocks);
    if (!best || margin > best.margin) best = { margin, rocks };
  }
  function choose(indices: number[], next: number): void {
    if (indices.length === layout.large) return candidate(indices);
    for (let i = next; i <= points.length - (layout.large - indices.length); i++)
      choose([...indices, i], i + 1);
  }
  choose([], 0);
  const rocks = eased(`${family} ${layout.count}`, best!.rocks);
  const reach = r2(
    Math.max(
      ...rocks.map(
        (rock) => Math.hypot(rock.position[0]!, rock.position[1]!) + footprint.get(rock.id)!,
      ),
    ),
  );
  return { ...layout, reach, rocks };
}

const variants = FAMILIES.map((id) => ({
  id,
  layouts: id === "loose-cluster" ? layouts : layouts.map((layout) => realize(id, layout)),
}));

// The ore rocks of a holding point near the hub, by count: two large, round an open middle where
// the story ships wait, with a lane to the hub toward -X.
const HOLDING = { count: [5, 7], large: 2, middle: 200, lane: 120 } as const;
const holding = Array.from({ length: HOLDING.count[1] - HOLDING.count[0] + 1 }, (_, c) => {
  const count = HOLDING.count[0] + c;
  const rocks = Array.from({ length: count }, (_, i) => {
    const large = i === 1 || i === count - 2;
    const rock = large ? LARGE[(i + c) % LARGE.length]! : MEDIUM[(i + c) % MEDIUM.length]!;
    const [x, y] = polar(i % 2 === 0 ? 385 : 300, -130 + (260 * i) / (count - 1));
    return {
      id: rock.id,
      position: [r2(x), r2(y)],
      frame: rock.frames.length > 1 ? (i * 7 + c * 5) % rock.frames.length : 0,
    };
  });
  for (const { id, position } of rocks) {
    const [x, y] = position as [number, number];
    const fp = footprint.get(id)!;
    if (Math.hypot(x, y) - fp < HOLDING.middle || (x < 0 && Math.abs(y) - fp < HOLDING.lane))
      throw new Error(`holding ${count}: ${id} stands in the middle or the lane`);
  }
  if (marginOf(rocks) < 0) throw new Error(`holding ${count}: rocks do not fit`);
  const reach = Math.max(
    ...rocks.map(({ id, position }) => Math.hypot(...position) + footprint.get(id)!),
  );
  return { count, large: HOLDING.large, reach: r2(reach), rocks };
});

// Scenery rocks round a field or holding point, drawn from the backdrop sprites in solid colour:
// `far` behind every play object, `near` before them, in the ring outside the field's rocks.
const DRESSING = {
  radius: 600,
  far: { count: [12, 18], width: [70, 180] },
  near: { count: [3, 5], width: [80, 110], ring: [500, 600], tint: "#7a625b" },
} as const;

const path = `${dir}ore-field.json`;
writeFileSync(
  path,
  await format(
    json({
      version: 2,
      rocks: "/art/asteroids.json",
      radius: RADIUS,
      gap: GAP,
      count: COUNT,
      variants,
      holding: { ...HOLDING, layouts: holding },
      dressing: DRESSING,
    }),
    { ...(await resolveConfig(path)), filepath: path },
  ),
);

linkData("cartwheel", { oreField: "/art/cartwheel/ore-field.json" });
