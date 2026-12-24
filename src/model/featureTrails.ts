import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { randomStream } from "@andornaut/game-kit/runtime/random";

import type { ScatterRules, TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";

// Where a trail feature lies (gameplay/rules.md "Features at story places"): two gently curved arms
// from each story place and lookalike patches elsewhere in the charting circle, all from the galaxy's
// seed and the places' positions. Scenery only: nothing here is saved or read by the simulation.

/** One arm: a circular arc leaving the place at `heading`, turning by `bend` radians a world unit. */
export interface TrailArm {
  readonly bend: number;
  readonly heading: number;
}

/** A lookalike patch: its centre, the angle of its long axis and whether it is mirrored. */
export interface TrailLookalike extends Vec {
  readonly angle: number;
  readonly mirrored: boolean;
}

/** A story place with a trail, by destination id. */
export interface TrailPlace {
  readonly id: string;
  readonly place: Vec;
}

export interface Trail extends TrailPlace {
  readonly arms: readonly [TrailArm, TrailArm];
}

export interface TrailLayout {
  readonly lookalikes: readonly TrailLookalike[];
  readonly trails: readonly Trail[];
}

/** The arm's middle line `out` world units from the place, relative to it; negative runs past it. */
export function armPoint(arm: TrailArm, out: number): Vec {
  // The chord of a circular arc: its length times sinc of half the turn, at the middle heading.
  const half = (arm.bend * out) / 2;
  const chord = half === 0 ? out : (out * Math.sin(half)) / half;
  return { x: chord * Math.cos(arm.heading + half), y: chord * Math.sin(arm.heading + half) };
}

/** The arm's direction of travel, towards the place, `out` world units from it. */
export function armDirection(arm: TrailArm, out: number): Vec {
  const angle = arm.heading + arm.bend * out;
  return { x: -Math.cos(angle), y: -Math.sin(angle) };
}

const ARM_STEP = 100;
/** Draws tried for each lookalike and for the trails; both need far fewer. */
const TRIES = 200;

const middleLine = (rules: TrailRules, { arms, place }: Trail): Vec[] =>
  arms.flatMap((arm) =>
    Array.from({ length: Math.floor(rules.armLength / ARM_STEP) + 1 }, (_, step) => {
      const point = armPoint(arm, step * ARM_STEP);
      return { x: place.x + point.x, y: place.y + point.y };
    }),
  );

/** Whether every point of `line` lies `least` or further from `x` and `y`. */
const beyond = (line: readonly Vec[], least: number, x: number, y: number): boolean =>
  line.every((point) => Math.hypot(point.x - x, point.y - y) >= least);

/** The layout of a galaxy's trails and lookalikes from its `seed` and its places' positions. */
export function trailLayout(
  rules: TrailRules,
  seed: number,
  places: readonly TrailPlace[],
): TrailLayout {
  const random = randomStream(seed, `trail:${places[0]?.id}`);
  const bend = () =>
    ((random() < 0.5 ? -1 : 1) * lerp(rules.turn[0], rules.turn[1], random())) / rules.armLength;
  let trails: Trail[] = [];
  let lines: Vec[][] = [];
  const clear = () =>
    lines.every((line, index) =>
      lines
        .slice(0, index)
        .every((other) => line.every(({ x, y }) => beyond(other, rules.apart, x, y))),
    );
  for (let tries = 0; tries === 0 || (tries < TRIES && !clear()); tries++) {
    trails = places.map(({ id, place }) => {
      const heading = random() * 2 * Math.PI;
      const arms = [
        { bend: bend(), heading },
        { bend: bend(), heading: heading + Math.PI },
      ] as const;
      return { arms, id, place };
    });
    lines = trails.map((trail) => middleLine(rules, trail));
  }
  const { clearance, count, length, width } = rules.lookalikes;
  // From rim to rim, whatever way a patch lies.
  const reach = Math.hypot(length, width) / 2;
  const fromTrail = clearance + reach + rules.armWidth / 2;
  const fromOther = clearance + 2 * reach;
  const lookalikes: TrailLookalike[] = [];
  for (let tries = 0; tries < count * TRIES && lookalikes.length < count; tries++) {
    const radius = (CHARTING_RADIUS - reach) * Math.sqrt(random());
    const spoke = random() * 2 * Math.PI;
    const angle = random() * 2 * Math.PI;
    const mirrored = random() < 0.5;
    const x = radius * Math.cos(spoke);
    const y = radius * Math.sin(spoke);
    if (
      lines.every((line) => beyond(line, fromTrail, x, y)) &&
      beyond(lookalikes, fromOther, x, y)
    ) {
      lookalikes.push({ angle, mirrored, x, y });
    }
  }
  return { lookalikes, trails };
}

/** A scattered piece: its index among the pieces' sizes and its place, relative to the story place. */
export interface ScatterPiece extends Vec {
  readonly piece: number;
}

/**
 * Where the pieces round a story place lie, thicker near it. They are dealt in a random order, each
 * again only once all are placed, and no two overlap on screen; `sizes` are theirs in screen px,
 * about their centres.
 */
export function scatterLayout(
  rules: ScatterRules,
  seed: number,
  id: string,
  sizes: readonly { readonly height: number; readonly width: number }[],
): ScatterPiece[] {
  const random = randomStream(seed, `scatter:${id}`);
  const placed: ScatterPiece[] = [];
  let deal: number[] = [];
  const free = (piece: number, x: number, y: number) =>
    placed.every((other) => {
      const dx = x - other.x;
      const dy = y - other.y;
      const { height, width } = sizes[piece]!;
      const { height: otherHeight, width: otherWidth } = sizes[other.piece]!;
      return (
        Math.hypot(dx, dy) >= rules.spacing &&
        (Math.abs(dx - dy) >= (width + otherWidth) / 2 || Math.abs(dx + dy) >= height + otherHeight)
      );
    });
  for (let index = 0; index < rules.count; index++) {
    if (deal.length === 0) {
      deal = sizes.map((_, piece) => piece);
    }
    const [piece] = deal.splice(Math.floor(random() * deal.length), 1);
    for (let tries = 0; tries < TRIES; tries++) {
      // Even along the distance, so the ground is thicker with pieces the nearer it lies.
      const out = lerp(rules.distance[0], rules.distance[1], random());
      const spoke = random() * 2 * Math.PI;
      const x = out * Math.cos(spoke);
      const y = out * Math.sin(spoke);
      if (free(piece!, x, y)) {
        placed.push({ piece: piece!, x, y });
        break;
      }
    }
  }
  return placed;
}

/**
 * Where a story place stands: its object in the flight, else its reserved site, else the position
 * the campaign keeps for it. Undefined before it has one.
 */
export function storyPlacePoint(
  flight: Pick<FlightState, "objects" | "requiredPlans">,
  progress: Pick<GalaxyProgress, "requiredSites">,
  id: string,
): Vec | undefined {
  for (const object of flight.objects) {
    if (object.kind === "destination" && object.id === id) {
      return object;
    }
  }
  const plans = flight.requiredPlans;
  return plans && Object.hasOwn(plans, id) ? plans[id]!.site : progress.requiredSites?.[id];
}

/** Whether Ada has broken the blockade at a settlement, so its smoke thins. */
export const placeFreed = (progress: Pick<GalaxyProgress, "phantom">, id: string): boolean =>
  progress.phantom?.broken.includes(id) ?? false;
