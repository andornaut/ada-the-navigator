import { clamp01, lerp } from "@andornaut/game-kit/runtime/numbers";

import type { TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import type { TrailLayout } from "../model/index.ts";
import { paintRamps, RAMP, rampU, rampV } from "./colourRamps.ts";
import {
  armLine,
  endQuads,
  type FeatureArt,
  type FeatureFrame,
  type FeaturePart,
  type Line,
  listQuad,
  lookalikeLine,
  normal,
  quadList,
  screenX,
  screenY,
  VERTEX,
} from "./featureMesh.ts";
import {
  readSmokeArt,
  type SmokeArt,
  type SmokeRibbon,
  type SmokeShape,
  type SmokeWisp,
} from "./smokeArt.ts";

// Phantom's smoke as triangles (art/feature-trails.md, Smoke bank). Every wisp is built with its
// part and nothing moves: a frame lists the wisps in view, and fades a bank's as it thins.

/** How far a rib left out may lie from the ribbon drawn without it, for a wisp of length 1. */
const RIB_SLACK = 0.001;
const TEXTURE = { height: 2 * RAMP.height, width: RAMP.width } as const;
const TONES = ["body", "light"] as const;

/** A wisp's points from its middle's `s` along a line and `d` across it, for each of its tones. */
interface PlacedWisp {
  /** The density where it lies; none for a bank's, whose density changes. */
  readonly density?: number;
  readonly points: readonly SmokeRibbon[];
  readonly wisp: SmokeWisp;
}

/** Wisps as columns, so a frame reads them without allocating. */
interface Wisps {
  readonly first: Uint32Array;
  readonly from: Float32Array;
  /** Each wisp's quads. */
  readonly quads: Uint16Array;
  /** Screen px either side of its middle that hold it; half as many hold it above and below. */
  readonly reach: Float32Array;
  /** The opacity its vertices hold. */
  readonly shown: Float32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
}

/** The ribs that keep the ribbon within RIB_SLACK of its outline. */
export function thinRibbon(ribbon: SmokeRibbon): SmokeRibbon {
  const kept = [ribbon[0]!];
  let from = 0;
  const strays = (to: number) => {
    for (let rib = from + 1; rib < to; rib++) {
      for (const side of [0, 1] as const) {
        const [ax, ay] = ribbon[from]![side];
        const [bx, by] = ribbon[to]![side];
        const [px, py] = ribbon[rib]![side];
        const length = Math.hypot(bx - ax, by - ay);
        const off = Math.abs((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / (length || 1);
        if (off > RIB_SLACK) {
          return true;
        }
      }
    }
    return false;
  };
  for (let to = 2; to < ribbon.length; to++) {
    if (strays(to)) {
      from = to - 1;
      kept.push(ribbon[from]!);
    }
  }
  return [...kept, ribbon.at(-1)!];
}

/** A wisp's ribbons in the units of its data: along and across what it lies on. */
function wispPoints(shapes: readonly SmokeShape[], wisp: SmokeWisp): SmokeRibbon[] {
  const cos = Math.cos(wisp.angle);
  const sin = Math.sin(wisp.angle);
  const place = ([a, b]: readonly [number, number]) => {
    const along = (a - 0.5) * wisp.length;
    const across = b * wisp.length * wisp.side;
    return [wisp.x + along * cos - across * sin, wisp.y + along * sin + across * cos] as const;
  };
  const shape = shapes[wisp.shape]!;
  return TONES.map((tone) => shape[tone].map(([left, right]) => [place(left), place(right)]));
}

/** Bends a wisp's points along `line`. */
const bend = (line: Line, points: readonly SmokeRibbon[]): SmokeRibbon[] => {
  const onLine = ([s, d]: readonly [number, number]) => {
    const middle = line.point(s);
    const across = normal(line, s);
    return [middle.x + across.x * d, middle.y + across.y * d] as const;
  };
  return points.map((ribbon) => ribbon.map(([left, right]) => [onLine(left), onLine(right)]));
};

const everyPoint = (points: readonly SmokeRibbon[], test: (x: number, y: number) => boolean) =>
  points.every((ribbon) => ribbon.every((rib) => rib.every(([x, y]) => test(x, y))));

/** A part from its wisps, whose points are in world units about its origin. */
function buildPart(
  art: SmokeArt,
  origin: Vec,
  placed: readonly PlacedWisp[],
  id?: string,
): FeaturePart {
  const ribs = placed.reduce((sum, { points }) => sum + points.flat().length, 0);
  const vertices = new Float32Array(2 * ribs * VERTEX);
  const wisps: Wisps = {
    first: new Uint32Array(placed.length),
    from: Float32Array.from(placed, ({ wisp }) => wisp.from),
    quads: new Uint16Array(placed.length),
    reach: new Float32Array(placed.length),
    shown: new Float32Array(placed.length).fill(1),
    x: new Float32Array(placed.length),
    y: new Float32Array(placed.length),
  };
  const starts: number[][] = [];
  let vertex = 0;
  let reach = 0;
  for (const [index, { density, points, wisp }] of placed.entries()) {
    const alpha = density === undefined ? 1 : clamp01((density - wisp.from) / art.fade);
    const [middle] = points[0]![points[0]!.length >> 1]!;
    const x = screenX({ x: middle[0], y: middle[1] });
    const y = screenY({ x: middle[0], y: middle[1] });
    wisps.first[index] = vertex;
    wisps.shown[index] = alpha;
    wisps.x[index] = x;
    wisps.y[index] = y;
    const quads: number[] = [];
    for (const [row, ribbon] of points.entries()) {
      for (const [rib, sides] of ribbon.entries()) {
        if (rib < ribbon.length - 1) {
          quads.push(vertex);
        }
        for (const [px, py] of sides) {
          const point = { x: px, y: py };
          const at = [screenX(point), screenY(point)] as const;
          vertices.set(
            [...at, rampU(alpha, TEXTURE.width), rampV(TEXTURE.height, row)],
            vertex * VERTEX,
          );
          vertex++;
          reach = Math.max(reach, Math.hypot(px, py));
          wisps.reach[index] = Math.max(
            wisps.reach[index]!,
            Math.abs(at[0] - x),
            2 * Math.abs(at[1] - y),
          );
        }
      }
    }
    wisps.quads[index] = quads.length;
    starts.push(quads);
  }
  const quadStarts = Uint32Array.from(starts.flat());
  const { density } = art.bank;
  // The bank's wisps come first, and only they change.
  const banked = placed.filter((wisp) => wisp.density === undefined).length;
  const part: FeaturePart = {
    ...quadList(quadStarts.length, vertex),
    fill: (frame) => {
      const now = lerp(density.whole, density.thinned, frame.cleared);
      fillPart(art.fade, banked, now, frame, part, quadStarts, wisps);
    },
    ...(id === undefined ? {} : { id }),
    origin,
    reach,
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

/** Lists the wisps in view, the first `banked` of them at the bank's `density`. */
function fillPart(
  fade: number,
  banked: number,
  density: number,
  frame: FeatureFrame,
  part: FeaturePart,
  quadStarts: Uint32Array,
  wisps: Wisps,
): void {
  part.quads = 0;
  let quad = 0;
  for (let index = 0; index < wisps.x.length; index++) {
    const start = quad;
    quad += wisps.quads[index]!;
    const x = wisps.x[index]!;
    const y = wisps.y[index]!;
    const reach = wisps.reach[index]!;
    if (
      x + reach < frame.left ||
      x - reach > frame.right ||
      y + reach / 2 < frame.top ||
      y - reach / 2 > frame.bottom
    ) {
      continue;
    }
    if (index < banked) {
      const alpha = clamp01((density - wisps.from[index]!) / fade);
      if (alpha === 0) {
        continue;
      }
      if (Math.abs(alpha - wisps.shown[index]!) > 1e-6) {
        fadeWisp(alpha, index, part, wisps);
      }
    }
    for (let at = start; at < quad; at++) {
      listQuad(quadStarts[at]!, part);
    }
  }
  endQuads(part);
}

/** The bank round a settlement and the two arms that lead to it. */
function placePart(
  art: SmokeArt,
  rules: TrailRules,
  trail: TrailLayout["trails"][number],
): FeaturePart {
  const { bank } = art;
  const { density, length, wisps } = art.trail;
  const placed: PlacedWisp[] = bank.wisps.map((wisp) => ({
    points: wispPoints(art.shapes, wisp),
    wisp,
  }));
  for (const arm of trail.arms) {
    const line = armLine(arm, rules.armLength);
    for (let tile = 0; tile < rules.armLength; tile += length) {
      for (const tiled of wisps) {
        const wisp = { ...tiled, x: tiled.x + tile };
        const along = wispPoints(art.shapes, wisp);
        const points = bend(line, along);
        const at = lerp(density.tip, density.place, wisp.x / rules.armLength);
        if (
          at > wisp.from &&
          everyPoint(along, (s) => s >= 0) &&
          everyPoint(points, (x, y) => Math.hypot(x, y) >= bank.radius)
        ) {
          placed.push({ density: at, points, wisp });
        }
      }
    }
  }
  return buildPart(art, trail.place, placed, trail.id);
}

function lookalikePart(art: SmokeArt, lookalike: TrailLayout["lookalikes"][number]): FeaturePart {
  const line = lookalikeLine(lookalike);
  const placed = art.patch.wisps.map((wisp) => ({
    density: Infinity,
    points: bend(line, wispPoints(art.shapes, wisp)),
    wisp,
  }));
  return buildPart(art, lookalike, placed);
}

/** The smoke from its data file, or undefined to draw none. */
export function readSmoke(_scale: number, value: unknown): FeatureArt | undefined {
  const read = readSmokeArt(value);
  if (!read) {
    return undefined;
  }
  const art: SmokeArt = {
    ...read,
    shapes: read.shapes.map(({ body, light }) => ({
      body: thinRibbon(body),
      light: thinRibbon(light),
    })),
  };
  return {
    clearSeconds: art.bank.thinSeconds,
    parts: (layout, rules) => [
      ...layout.trails.map((trail) => placePart(art, rules, trail)),
      ...layout.lookalikes.map((lookalike) => lookalikePart(art, lookalike)),
    ],
    texture: {
      ...TEXTURE,
      paint: (context) => paintRamps([art.tones.body, art.tones.light], context),
    },
  };
}
