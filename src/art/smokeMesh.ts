import { clamp01, lerp } from "@andornaut/game-kit/runtime/numbers";

import type { TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import type { TrailLayout } from "../model/index.ts";
import { paintRamps, RAMP, rampU, rampV } from "./colourRamps.ts";
import {
  armMarks,
  endQuads,
  type FeatureArt,
  type FeatureFrame,
  type FeaturePart,
  inView,
  type Line,
  listQuad,
  lookalikeLine,
  onLine,
  quadList,
  screenX,
  screenY,
  VERTEX,
} from "./featureMesh.ts";
import { readSmokeArt, type SmokeArt, type SmokeShape, type SmokeWisp } from "./smokeArt.ts";

// Phantom's smoke as triangles (art/feature-trails.md, Smoke bank). Every wisp is built with its
// part and nothing moves: a frame lists the ribs in view, and fades a bank's as it thins.

/** How far a rib left out may lie from the ribbon drawn without it, in screen px. */
const RIB_SLACK = 0.75;
const TEXTURE = { height: 2 * RAMP.height, width: RAMP.width } as const;
const TONES = ["body", "light"] as const;

/** A ribbon's ribs laid end to end: the x and y of each one's left point, then of its right. */
type Ribs = Float64Array;
const RIB = 4;

/** A wisp's ribbon for each of its tones, thinned and in screen px about its part's origin. */
interface DrawnWisp {
  /** Whether it lies in a bank, which thins. */
  readonly banked: boolean;
  /** World units from the origin that hold it. */
  readonly reach: number;
  readonly ribbons: readonly Ribs[];
  readonly wisp: SmokeWisp;
}

/** Wisps as columns, so a frame reads them without allocating. */
interface Wisps {
  readonly first: Uint32Array;
  readonly from: Float32Array;
  /** Each wisp's quads. */
  readonly quads: Uint16Array;
  /** The opacity its vertices hold. */
  readonly shown: Float32Array;
  /** The box that holds it, in screen px. */
  readonly bottom: Float32Array;
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly top: Float32Array;
}

/** The ribs that keep the ribbon within `slack` of its outline. */
export function thinRibbon(ribs: Ribs, slack: number): Ribs {
  const last = ribs.length - RIB;
  let from = 0;
  let kept = RIB;
  const strays = (to: number) => {
    for (let side = 0; side < RIB; side += 2) {
      const ax = ribs[from + side]!;
      const ay = ribs[from + side + 1]!;
      const dx = ribs[to + side]! - ax;
      const dy = ribs[to + side + 1]! - ay;
      const length = Math.hypot(dx, dy) || 1;
      for (let at = from + RIB + side; at < to; at += RIB) {
        if (Math.abs(dx * (ribs[at + 1]! - ay) - dy * (ribs[at]! - ax)) / length > slack) {
          return true;
        }
      }
    }
    return false;
  };
  const thinned = ribs.slice();
  for (let to = 2 * RIB; to <= last; to += RIB) {
    if (strays(to)) {
      from = to - RIB;
      thinned.copyWithin(kept, from, to);
      kept += RIB;
    }
  }
  thinned.set(ribs.subarray(last), kept);
  return thinned.slice(0, kept + RIB);
}

/** A wisp's ribbons in the units of its data: along and across what it lies on. */
function wispPoints(shapes: readonly SmokeShape[], wisp: SmokeWisp): Ribs[] {
  const cos = Math.cos(wisp.angle);
  const sin = Math.sin(wisp.angle);
  const shape = shapes[wisp.shape]!;
  return TONES.map((tone) => {
    const ribs = new Float64Array(shape[tone].length * RIB);
    let at = 0;
    for (const sides of shape[tone]) {
      for (const [a, b] of sides) {
        const along = (a - 0.5) * wisp.length;
        const across = b * wisp.length * wisp.side;
        ribs[at++] = wisp.x + along * cos - across * sin;
        ribs[at++] = wisp.y + along * sin + across * cos;
      }
    }
    return ribs;
  });
}

/** Bends a wisp's points along `line`, in place. */
function bend(line: Line, points: readonly Ribs[]): void {
  for (const ribs of points) {
    for (let at = 0; at < ribs.length; at += 2) {
      const { x, y } = onLine(ribs[at + 1]!, line, ribs[at]!);
      ribs[at] = x;
      ribs[at + 1] = y;
    }
  }
}

const everyPoint = (points: readonly Ribs[], test: (x: number, y: number) => boolean) => {
  for (const ribs of points) {
    for (let at = 0; at < ribs.length; at += 2) {
      if (!test(ribs[at]!, ribs[at + 1]!)) {
        return false;
      }
    }
  }
  return true;
};

/** A wisp from its points in world units about its part's origin, which it takes over. */
function drawnWisp(banked: boolean, points: readonly Ribs[], wisp: SmokeWisp): DrawnWisp {
  let farthest = 0;
  for (const ribs of points) {
    for (let at = 0; at < ribs.length; at += 2) {
      const point = { x: ribs[at]!, y: ribs[at + 1]! };
      farthest = Math.max(farthest, point.x * point.x + point.y * point.y);
      ribs[at] = screenX(point);
      ribs[at + 1] = screenY(point);
    }
  }
  const ribbons = points.map((ribs) => thinRibbon(ribs, RIB_SLACK));
  return { banked, reach: Math.sqrt(farthest), ribbons, wisp };
}

/** A part from its wisps. */
function buildPart(
  art: SmokeArt,
  origin: Vec,
  placed: readonly DrawnWisp[],
  id?: string,
): FeaturePart {
  let ribs = 0;
  for (const { ribbons } of placed) {
    for (const ribbon of ribbons) {
      ribs += ribbon.length / RIB;
    }
  }
  const vertices = new Float32Array(2 * ribs * VERTEX);
  const wisps: Wisps = {
    bottom: new Float32Array(placed.length).fill(-Infinity),
    first: new Uint32Array(placed.length),
    from: Float32Array.from(placed, ({ wisp }) => wisp.from),
    left: new Float32Array(placed.length).fill(Infinity),
    quads: new Uint16Array(placed.length),
    right: new Float32Array(placed.length).fill(-Infinity),
    shown: new Float32Array(placed.length).fill(1),
    top: new Float32Array(placed.length).fill(Infinity),
  };
  // A ribbon has a quad less than it has ribs.
  const quadStarts = new Uint32Array(ribs - TONES.length * placed.length);
  const whole = rampU(1, TEXTURE.width);
  let quad = 0;
  let vertex = 0;
  for (const [index, { ribbons }] of placed.entries()) {
    const start = quad;
    wisps.first[index] = vertex;
    for (const [row, ribbon] of ribbons.entries()) {
      const v = rampV(TEXTURE.height, row);
      for (let at = 0; at < ribbon.length; at += 2) {
        if (at % RIB === 0 && at < ribbon.length - RIB) {
          quadStarts[quad++] = vertex;
        }
        const x = ribbon[at]!;
        const y = ribbon[at + 1]!;
        const to = vertex++ * VERTEX;
        vertices[to] = x;
        vertices[to + 1] = y;
        vertices[to + 2] = whole;
        vertices[to + 3] = v;
        wisps.bottom[index] = Math.max(wisps.bottom[index]!, y);
        wisps.left[index] = Math.min(wisps.left[index]!, x);
        wisps.right[index] = Math.max(wisps.right[index]!, x);
        wisps.top[index] = Math.min(wisps.top[index]!, y);
      }
    }
    wisps.quads[index] = quad - start;
  }
  // The bank's wisps come first, and only they change.
  const banked = placed.filter((wisp) => wisp.banked).length;
  const part: FeaturePart = {
    ...quadList(quadStarts.length, vertex),
    fill: (frame) => {
      fillPart(art, banked, frame, part, quadStarts, wisps);
    },
    ...(id === undefined ? {} : { id }),
    origin,
    reach: placed.reduce((most, { reach }) => Math.max(most, reach), 0),
    vertices,
  };
  return part;
}

/** Gives wisp `index` an opacity. */
function fadeWisp(alpha: number, index: number, part: FeaturePart, wisps: Wisps): void {
  const end = wisps.first[index + 1] ?? part.vertices.length / VERTEX;
  const u = rampU(alpha, TEXTURE.width);
  for (let vertex = wisps.first[index]!; vertex < end; vertex++) {
    part.vertices[vertex * VERTEX + 2] = u;
  }
  wisps.shown[index] = alpha;
}

/** Whether a rib's quad, whose corners start at vertex `first`, may show in `frame`. */
function quadInView(first: number, frame: FeatureFrame, vertices: Float32Array): boolean {
  let bottom = -Infinity;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  for (let at = first * VERTEX; at < (first + 4) * VERTEX; at += VERTEX) {
    const x = vertices[at]!;
    const y = vertices[at + 1]!;
    bottom = y > bottom ? y : bottom;
    left = x < left ? x : left;
    right = x > right ? x : right;
    top = y < top ? y : top;
  }
  return inView(bottom, frame, left, right, top);
}

/** The opacity of a bank's wisp once the bank is `cleared`, from 0 to 1: whole or 0 at both ends. */
export function bankAlpha(
  { bank: { density }, fade }: Pick<SmokeArt, "bank" | "fade">,
  cleared: number,
  from: number,
): number {
  if (from < density.thinned) {
    return 1;
  }
  const now = lerp(density.whole + fade, density.thinned, cleared);
  return from < density.whole ? clamp01((now - from) / fade) : 0;
}

/** Lists the ribs in view, those of the first `banked` wisps as their bank thins. */
function fillPart(
  art: SmokeArt,
  banked: number,
  frame: FeatureFrame,
  part: FeaturePart,
  quadStarts: Uint32Array,
  wisps: Wisps,
): void {
  part.quads = 0;
  let quad = 0;
  for (let index = 0; index < wisps.first.length; index++) {
    const start = quad;
    quad += wisps.quads[index]!;
    const bottom = wisps.bottom[index]!;
    const left = wisps.left[index]!;
    const right = wisps.right[index]!;
    const top = wisps.top[index]!;
    if (!inView(bottom, frame, left, right, top)) {
      continue;
    }
    if (index < banked) {
      const alpha = bankAlpha(art, frame.cleared, wisps.from[index]!);
      if (alpha === 0) {
        continue;
      }
      if (Math.abs(alpha - wisps.shown[index]!) > 1e-6) {
        fadeWisp(alpha, index, part, wisps);
      }
    }
    const whole =
      left >= frame.left && right <= frame.right && top >= frame.top && bottom <= frame.bottom;
    for (let at = start; at < quad; at++) {
      const corners = quadStarts[at]!;
      if (whole || quadInView(corners, frame, part.vertices)) {
        listQuad(corners, part);
      }
    }
  }
  endQuads(part);
}

/** Adds the wisps still missing to `drawn`, the bank round every settlement: a wisp a piece. */
function* bankWisps(
  { bank, shapes }: SmokeArt,
  drawn: DrawnWisp[],
): Generator<undefined, undefined> {
  for (const wisp of bank.wisps.slice(drawn.length)) {
    drawn.push(drawnWisp(true, wispPoints(shapes, wisp), wisp));
    yield;
  }
}

/** The bank round a settlement and the two arms that lead to it, a wisp a piece. */
function* placePart(
  art: SmokeArt,
  bank: readonly DrawnWisp[],
  rules: TrailRules,
  trail: TrailLayout["trails"][number],
): Generator<undefined, FeaturePart> {
  const { radius } = art.bank;
  const { density, length, wisps } = art.trail;
  const placed = [...bank];
  for (const { density: at, line, mark } of armMarks(density, length, wisps, rules, trail)) {
    if (at <= mark.from) {
      continue;
    }
    const points = wispPoints(art.shapes, mark);
    if (!everyPoint(points, (s) => s >= 0)) {
      continue;
    }
    bend(line, points);
    if (everyPoint(points, (x, y) => x * x + y * y >= radius * radius)) {
      placed.push(drawnWisp(false, points, mark));
    }
    yield;
  }
  return buildPart(art, trail.place, placed, trail.id);
}

function lookalikePart(art: SmokeArt, lookalike: TrailLayout["lookalikes"][number]): FeaturePart {
  const line = lookalikeLine(lookalike);
  const placed = art.patch.wisps.map((wisp) => {
    const points = wispPoints(art.shapes, wisp);
    bend(line, points);
    return drawnWisp(false, points, wisp);
  });
  return buildPart(art, lookalike, placed);
}

/** Builds from pieces: each call does one at least, and more until its `spent` says so. */
function inPieces<T>(
  start: () => Generator<undefined, T>,
): (spent: () => boolean) => T | undefined {
  let pieces: Generator<undefined, T> | undefined;
  return (spent) => {
    pieces ??= start();
    for (;;) {
      const next = pieces.next();
      if (next.done) {
        return next.value;
      }
      if (spent()) {
        return undefined;
      }
    }
  };
}

/** The smoke from its data file, or undefined to draw none. */
export function readSmoke(value: unknown): FeatureArt | undefined {
  const art = readSmokeArt(value);
  if (!art) {
    return undefined;
  }
  return {
    clearSeconds: art.bank.thinSeconds,
    parts: (layout, rules) => {
      const bank: DrawnWisp[] = [];
      return [
        ...layout.trails.map((trail) => ({
          build: inPieces(function* () {
            yield* bankWisps(art, bank);
            return yield* placePart(art, bank, rules, trail);
          }),
          origin: trail.place,
        })),
        ...layout.lookalikes.map((lookalike) => ({
          build: () => lookalikePart(art, lookalike),
          origin: lookalike,
        })),
      ];
    },
    texture: {
      ...TEXTURE,
      paint: (context) => paintRamps([art.tones.body, art.tones.light], context),
    },
  };
}
