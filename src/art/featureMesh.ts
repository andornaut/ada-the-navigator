import { lerp } from "@andornaut/game-kit/runtime/numbers";

import type { TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import {
  armDirection,
  armPoint,
  type TrailArm,
  type TrailLayout,
  type TrailPlace,
} from "../model/index.ts";

// What every feature at a story place shares (art/feature-trails.md): parts whose triangles are built
// once in screen px about their origin, of which a frame only lists the quads in view.

/** Numbers of a vertex (x, y, u, v) and of a quad's two triangles (a, b, c and texture page). */
export const VERTEX = 4;
export const QUAD = 8;
/** Quads are listed in blocks this large, filled up with empty ones, over views made once. */
const QUAD_BLOCK = 32;

/** What a frame shows of a part. */
export interface FeatureFrame {
  /** What the camera shows, in screen px about the part's origin. */
  bottom: number;
  left: number;
  right: number;
  top: number;
  /** How far the danger at the part's place has cleared, from 0 to 1. */
  cleared: number;
  /** The flight clock, or 0 to hold still. */
  seconds: number;
}

export type FeatureView = Pick<FeatureFrame, "bottom" | "left" | "right" | "top">;

/** The quads of a part's last fill, as Phaser's Mesh2D reads them. */
export interface QuadList {
  /** A view of `views`. */
  indices: Uint16Array | Uint32Array;
  quads: number;
  /** `views[n]` holds the first n blocks of one index buffer. */
  readonly views: readonly (Uint16Array | Uint32Array)[];
}

export interface FeaturePart extends QuadList {
  /** Lists what `frame` shows, in painting order. Allocates nothing. */
  readonly fill: (frame: FeatureFrame) => void;
  /** The story place the part stands at; none for a lookalike. */
  readonly id?: string;
  readonly origin: Vec;
  /** World units from the origin that hold the whole part. */
  readonly reach: number;
  /** Numbers of each vertex: x and y in screen px about the origin, then u and v. */
  readonly vertices: Float32Array;
}

/** A part yet to be built, and where it stands. */
export interface PartPlan<Part extends FeaturePart = FeaturePart> {
  /** Builds the part. It may stop once `spent` says so and return none: the next call goes on. */
  readonly build: (spent: () => boolean) => Part | undefined;
  readonly origin: Vec;
}

/** Pieces scattered round one story place: their part from the galaxy's seed. */
export interface ScatterArt {
  readonly scatter: (seed: number, trail: TrailPlace) => FeaturePart;
}

/** A trail feature, read from its data: its parts for a layout and how they are painted. */
export interface FeatureArt {
  /** Seconds the feature takes to thin once its place is out of danger; none if it never does. */
  readonly clearSeconds?: number;
  readonly parts: (layout: TrailLayout, rules: TrailRules) => PartPlan[];
  /** The texture it paints; none when it draws from a sheet the scene loads. */
  readonly texture?: {
    readonly height: number;
    readonly paint: (context: CanvasRenderingContext2D) => void;
    readonly width: number;
  };
}

/** A line that marks lie along: its point and unit direction at `s`, in world units about the origin. */
export interface Line {
  readonly direction: (s: number) => Vec;
  readonly point: (s: number) => Vec;
  /** 1, or -1 to mirror what lies along the line across it. */
  readonly side: 1 | -1;
}

export const screenX = (point: Vec): number => point.x - point.y;
export const screenY = (point: Vec): number => (point.x + point.y) / 2;

export const normal = ({ direction, side }: Line, s: number): Vec => {
  const { x, y } = direction(s);
  return { x: -y * side, y: x * side };
};

/** An arm's middle line from its tip, `length` world units out, towards its place. */
export const armLine = (arm: TrailArm, length: number): Line => ({
  direction: (s) => armDirection(arm, length - s),
  point: (s) => armPoint(arm, length - s),
  side: 1,
});

/** A lookalike's long axis, through its centre. */
export function lookalikeLine({
  angle,
  mirrored,
}: Pick<TrailLayout["lookalikes"][number], "angle" | "mirrored">): Line {
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  return {
    direction: () => direction,
    point: (s) => ({ x: direction.x * s, y: direction.y * s }),
    side: mirrored ? -1 : 1,
  };
}

/** The point `d` world units across `line` at `s` along it. */
export function onLine(d: number, line: Line, s: number): Vec {
  const middle = line.point(s);
  const across = normal(line, s);
  return { x: middle.x + across.x * d, y: middle.y + across.y * d };
}

/**
 * Every mark along a trail's two arms, whose tile of marks repeats each `length` from the tip: the
 * mark with its `x` from the tip, and the density there.
 */
export function armMarks<T extends { readonly x: number }>(
  density: { readonly place: number; readonly tip: number },
  length: number,
  marks: readonly T[],
  rules: TrailRules,
  trail: TrailLayout["trails"][number],
): { readonly density: number; readonly line: Line; readonly mark: T }[] {
  const tiles = Array.from({ length: Math.ceil(rules.armLength / length) }, (_, tile) => tile);
  return trail.arms.flatMap((arm) => {
    const line = armLine(arm, rules.armLength);
    return tiles.flatMap((tile) =>
      marks.map((mark) => {
        const x = mark.x + tile * length;
        const at = lerp(density.tip, density.place, x / rules.armLength);
        return { density: at, line, mark: { ...mark, x } };
      }),
    );
  });
}

/** Whether a box, in screen px about the part's origin, shows in `view`. */
export const inView = (
  bottom: number,
  view: FeatureView,
  left: number,
  right: number,
  top: number,
): boolean => right >= view.left && left <= view.right && bottom >= view.top && top <= view.bottom;

/** An empty list with room for `held` quads over `vertices` vertices. */
export function quadList(held: number, vertices: number): QuadList {
  const blocks = Math.ceil(held / QUAD_BLOCK);
  const length = blocks * QUAD_BLOCK * QUAD;
  const buffer = vertices > 0xffff ? new Uint32Array(length) : new Uint16Array(length);
  const views = Array.from({ length: blocks + 1 }, (_, count) =>
    buffer.subarray(0, count * QUAD_BLOCK * QUAD),
  );
  return { indices: views[0]!, quads: 0, views };
}

/** Lists the quad whose four corners start at vertex `first`: two either side of each end. */
export function listQuad(first: number, list: QuadList): void {
  const indices = list.views.at(-1)!;
  const at = list.quads++ * QUAD;
  indices[at] = first;
  indices[at + 1] = first + 1;
  indices[at + 2] = first + 2;
  indices[at + 3] = 0;
  indices[at + 4] = first + 1;
  indices[at + 5] = first + 2;
  indices[at + 6] = first + 3;
  indices[at + 7] = 0;
}

/** Ends a fill: `indices` holds the listed quads, its last block filled up with empty ones. */
export function endQuads(list: QuadList): void {
  list.indices = list.views[Math.ceil(list.quads / QUAD_BLOCK)]!;
  // An empty quad has every corner on one vertex.
  list.indices.fill(0, list.quads * QUAD);
}
