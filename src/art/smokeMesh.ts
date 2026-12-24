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
import {
  readSmokeArt,
  type SmokeArt,
  type SmokeRibbon,
  type SmokeShape,
  type SmokeWisp,
} from "./smokeArt.ts";

// Phantom's smoke as triangles (art/feature-trails.md, Smoke bank). Every wisp is built with its
// part and nothing moves: a frame lists the ribs in view, and fades a bank's as it thins.

/** How far a rib left out may lie from the ribbon drawn without it, in screen px. */
const RIB_SLACK = 0.75;
const TEXTURE = { height: 2 * RAMP.height, width: RAMP.width } as const;
const TONES = ["body", "light"] as const;

/** A wisp's points from its middle's `s` along a line and `d` across it, for each of its tones. */
interface PlacedWisp {
  /** Whether it lies in a bank, which thins. */
  readonly banked: boolean;
  readonly points: readonly SmokeRibbon[];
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
export function thinRibbon(ribbon: SmokeRibbon, slack: number): SmokeRibbon {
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
        if (off > slack) {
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
  const bent = ([s, d]: readonly [number, number]) => {
    const { x, y } = onLine(d, line, s);
    return [x, y] as const;
  };
  return points.map((ribbon) => ribbon.map(([left, right]) => [bent(left), bent(right)]));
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
  let reach = 0;
  const project = ([x, y]: readonly [number, number]) => {
    reach = Math.max(reach, Math.hypot(x, y));
    return [screenX({ x, y }), screenY({ x, y })] as const;
  };
  const drawn = placed.map(({ points }) =>
    points.map((ribbon) =>
      thinRibbon(
        ribbon.map(([left, right]) => [project(left), project(right)]),
        RIB_SLACK,
      ),
    ),
  );
  const ribs = drawn.reduce((sum, ribbons) => sum + ribbons.flat().length, 0);
  const vertices = new Float32Array(2 * ribs * VERTEX);
  const wisps: Wisps = {
    bottom: new Float32Array(placed.length),
    first: new Uint32Array(placed.length),
    from: Float32Array.from(placed, ({ wisp }) => wisp.from),
    left: new Float32Array(placed.length),
    quads: new Uint16Array(placed.length),
    right: new Float32Array(placed.length),
    shown: new Float32Array(placed.length).fill(1),
    top: new Float32Array(placed.length),
  };
  const starts: number[][] = [];
  let vertex = 0;
  for (const [index, ribbons] of drawn.entries()) {
    const corners = ribbons.flat(2);
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    wisps.bottom[index] = Math.max(...ys);
    wisps.first[index] = vertex;
    wisps.left[index] = Math.min(...xs);
    wisps.right[index] = Math.max(...xs);
    wisps.top[index] = Math.min(...ys);
    const quads: number[] = [];
    for (const [row, ribbon] of ribbons.entries()) {
      for (const [rib, sides] of ribbon.entries()) {
        if (rib < ribbon.length - 1) {
          quads.push(vertex);
        }
        for (const at of sides) {
          vertices.set(
            [...at, rampU(1, TEXTURE.width), rampV(TEXTURE.height, row)],
            vertex * VERTEX,
          );
          vertex++;
        }
      }
    }
    wisps.quads[index] = quads.length;
    starts.push(quads);
  }
  const quadStarts = Uint32Array.from(starts.flat());
  // The bank's wisps come first, and only they change.
  const banked = placed.filter((wisp) => wisp.banked).length;
  const part: FeaturePart = {
    ...quadList(quadStarts.length, vertex),
    fill: (frame) => {
      fillPart(art, banked, frame, part, quadStarts, wisps);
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

/** The bank round a settlement and the two arms that lead to it. */
function placePart(
  art: SmokeArt,
  rules: TrailRules,
  trail: TrailLayout["trails"][number],
): FeaturePart {
  const { bank } = art;
  const { density, length, wisps } = art.trail;
  const placed: PlacedWisp[] = bank.wisps.map((wisp) => ({
    banked: true,
    points: wispPoints(art.shapes, wisp),
    wisp,
  }));
  for (const { density: at, line, mark } of armMarks(density, length, wisps, rules, trail)) {
    const along = wispPoints(art.shapes, mark);
    const points = bend(line, along);
    if (
      at > mark.from &&
      everyPoint(along, (s) => s >= 0) &&
      everyPoint(points, (x, y) => Math.hypot(x, y) >= bank.radius)
    ) {
      placed.push({ banked: false, points, wisp: mark });
    }
  }
  return buildPart(art, trail.place, placed, trail.id);
}

function lookalikePart(art: SmokeArt, lookalike: TrailLayout["lookalikes"][number]): FeaturePart {
  const line = lookalikeLine(lookalike);
  const placed = art.patch.wisps.map((wisp) => ({
    banked: false,
    points: bend(line, wispPoints(art.shapes, wisp)),
    wisp,
  }));
  return buildPart(art, lookalike, placed);
}

/** The smoke from its data file, or undefined to draw none. */
export function readSmoke(value: unknown): FeatureArt | undefined {
  const art = readSmokeArt(value);
  if (!art) {
    return undefined;
  }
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
