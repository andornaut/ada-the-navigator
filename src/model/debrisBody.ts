import { modulo } from "@andornaut/game-kit/runtime/numbers";
import { randomInt, streamSeed } from "@andornaut/game-kit/runtime/random";

import cartwheel from "../../public/art/cartwheel/debris.json" with { type: "json" };
import whirlpool from "../../public/art/whirlpool/debris.json" with { type: "json" };
import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import { ASTEROID_FIELDS } from "../data/chunkCatalog.ts";
import { byPosition } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { ASTEROID_SHAPES, type Silhouette } from "./asteroids.ts";
import { partsReach } from "./convex.ts";
import { ORE_FIELD_ROLE } from "./oreFields.ts";
import { seededRockOre } from "./rockLoot.ts";
import { MOVING_ROCK_PREFIX } from "./rockRicochet.ts";
import type { FlightState, SpaceObject } from "./types.ts";

// Art's traveling debris as drawn (art/cartwheel-props.md, art/whirlpool.md "River debris"):
// each piece's tumble frames carry their silhouettes as convex parts in the piece's frame px.

/** A stable value in [0, 1) for an id and a salt. */
const unit = (id: string, salt: number): number => streamSeed(salt, id) / 2 ** 32;

/** The piece of `count` a debris object draws, chosen from its id. */
export function debrisPieceIndex(count: number, id: string): number {
  return randomInt(() => unit(id, 0x2d6e), 0, count);
}

const WHIRLPOOL_PIECE_HP = whirlpool.debris.map(({ radius }) => {
  const displayRadius = radius * whirlpool.displayScale;
  const closest = ASTEROID_ART.asteroids.reduce((best, candidate) =>
    Math.abs(candidate.footprintRadius - displayRadius) <
    Math.abs(best.footprintRadius - displayRadius)
      ? candidate
      : best,
  );
  return byPosition(ASTEROID_FIELDS, 3).hp[closest.size];
});

export function whirlpoolDebrisHp(id: string): number {
  return WHIRLPOOL_PIECE_HP[debrisPieceIndex(WHIRLPOOL_PIECE_HP.length, id)]!;
}

/**
 * The tumble frame of `count` a piece shows `seconds` into flight: frame k is the piece turned
 * 360k / count degrees, at a per-object rate within `degPerSecond` from a per-object phase.
 * Reduced motion shows frame 0.
 */
export function debrisFrameIndex(
  degPerSecond: readonly [number, number],
  count: number,
  id: string,
  reducedMotion: boolean,
  seconds: number,
): number {
  if (reducedMotion) {
    return 0;
  }
  const [slow, fast] = degPerSecond;
  const rate = slow + unit(id, 0x7a3b) * (fast - slow);
  const angle = unit(id, 0x19c4) * 360 + rate * seconds;
  const step = 360 / count;
  return Math.floor(modulo(360, angle) / step) % count;
}

interface DebrisFile {
  displayScale: number;
  tumble: { degPerSecond: number[] };
  debris: {
    frame: { width: number; height: number };
    display: { width: number; height: number };
    pivot: number[];
    radius: number;
    frames: { collision?: number[][][] }[];
  }[];
}

interface DebrisOutlines {
  readonly degPerSecond: readonly [number, number];
  readonly pieces: readonly Silhouette[];
  /** Each piece's farthest drawn point from its pivot in display px. */
  readonly radii: readonly number[];
}

/** A galaxy's debris pieces as silhouettes in display px from the pivot, or undefined. */
function readOutlines(file: DebrisFile): DebrisOutlines | undefined {
  const pieces: Silhouette[] = [];
  for (const piece of file.debris) {
    const scaleX = piece.display.width / piece.frame.width;
    const scaleY = piece.display.height / piece.frame.height;
    const originX = piece.pivot[0]! * piece.frame.width;
    const originY = piece.pivot[1]! * piece.frame.height;
    if (!piece.frames.length || piece.frames.some((frame) => !frame.collision?.length)) {
      return undefined;
    }
    const frames = piece.frames.map((frame) =>
      frame.collision!.map((part) =>
        part.map(([x, y]) => ({ x: (x! - originX) * scaleX, y: (y! - originY) * scaleY })),
      ),
    );
    pieces.push({ frames, reach: Math.max(...frames.map(partsReach)) });
  }
  const [slow, fast] = file.tumble.degPerSecond;
  return pieces.length && slow !== undefined && fast !== undefined
    ? {
        degPerSecond: [slow, fast],
        pieces,
        radii: file.debris.map(({ radius }) => radius * file.displayScale),
      }
    : undefined;
}

/** Conservative display reach over all Whirlpool frames, pivots and trailing marks. */
export const WHIRLPOOL_DEBRIS_VIEW_REACH =
  Math.max(
    ...whirlpool.debris.map(({ display, pivot }) =>
      Math.hypot(
        display.width * Math.max(pivot[0]!, 1 - pivot[0]!),
        display.height * Math.max(pivot[1]!, 1 - pivot[1]!),
      ),
    ),
  ) +
  Math.max(
    ...whirlpool.marks.dashes.map(
      ({ behind, length, side }) => Math.hypot(behind + length / 2, side) + whirlpool.marks.width,
    ),
  );

const OUTLINES = new Map<GalaxyNumber, DebrisOutlines>();
for (const [galaxy, file] of [
  [2, cartwheel],
  [3, whirlpool],
] as const) {
  const outlines = readOutlines(file as DebrisFile);
  if (outlines) {
    OUTLINES.set(galaxy, outlines);
  }
}

/** The widest screen reach of any rock's or traveling debris piece's silhouette. */
export const SCENERY_DRAWN_REACH = Math.max(
  ...[...ASTEROID_SHAPES.values()].map(({ silhouette }) => silhouette.reach),
  ...[...OUTLINES.values()].flatMap(({ pieces }) => pieces.map(({ reach }) => reach)),
);

type DebrisContext = Pick<FlightState, "galaxy" | "seed">;

const barrenRocks = new WeakMap<SpaceObject, boolean>();

/** Whether a moving rock is drawn as Cartwheel's debris piece: a planned mover without ore. */
export function wearsWheelRim({ galaxy, seed }: DebrisContext, object: SpaceObject): boolean {
  if (
    galaxy !== 2 ||
    !object.id.startsWith(MOVING_ROCK_PREFIX) ||
    object.crystals !== undefined ||
    object.role === ORE_FIELD_ROLE
  ) {
    return false;
  }
  let barren = barrenRocks.get(object);
  if (barren === undefined) {
    barren = seededRockOre(seed, object) === 0;
    barrenRocks.set(object, barren);
  }
  return barren;
}

const SCALED = new WeakMap<Silhouette, Map<number, Silhouette>>();

/** A piece's silhouette scaled by `scale`, built once per scale. */
function scaledSilhouette(scale: number, piece: Silhouette): Silhouette {
  let scales = SCALED.get(piece);
  if (!scales) {
    scales = new Map();
    SCALED.set(piece, scales);
  }
  let scaled = scales.get(scale);
  if (!scaled) {
    scaled = {
      frames: piece.frames.map((parts) =>
        parts.map((part) => part.map(({ x, y }) => ({ x: x * scale, y: y * scale }))),
      ),
      reach: piece.reach * scale,
    };
    scales.set(scale, scaled);
  }
  return scaled;
}

/**
 * The silhouette a traveling debris object is drawn with in its galaxy: its piece's, scaled to the
 * object's radius for a rock that wears it. Null for a rock drawn as itself and for a galaxy
 * without debris art, which keeps the debris circle.
 */
export function debrisSilhouette(context: DebrisContext, object: SpaceObject): Silhouette | null {
  const outlines = OUTLINES.get(context.galaxy);
  if (
    !outlines ||
    object.kind !== "debris" ||
    !object.velocity ||
    object.orbit ||
    (object.asteroid && !wearsWheelRim(context, object))
  ) {
    return null;
  }
  const index = debrisPieceIndex(outlines.pieces.length, object.id);
  const piece = outlines.pieces[index]!;
  return object.asteroid ? scaledSilhouette(object.radius / outlines.radii[index]!, piece) : piece;
}

/** The tumble frame a traveling debris object shows and collides with now. */
export function debrisFrameOf(
  context: DebrisContext,
  object: SpaceObject,
  reducedMotion: boolean,
  seconds: number,
): number {
  const outlines = OUTLINES.get(context.galaxy);
  const piece = debrisSilhouette(context, object);
  return outlines && piece
    ? debrisFrameIndex(
        outlines.degPerSecond,
        piece.frames.length,
        object.id,
        reducedMotion,
        seconds,
      )
    : 0;
}
