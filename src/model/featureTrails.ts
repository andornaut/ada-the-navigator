import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { randomStream } from "@andornaut/game-kit/runtime/random";

import type { TrailRules } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";

// Where a trail feature lies (gameplay/rules.md "Features at story places"): two gently curved arms
// from its story place and lookalike patches elsewhere in the charting circle, all from the galaxy's
// seed and the place's position. Scenery only: nothing here is saved or read by the simulation.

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

export interface TrailLayout {
  readonly arms: readonly [TrailArm, TrailArm];
  readonly lookalikes: readonly TrailLookalike[];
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
/** Draws tried for each lookalike; the circle has room for far more than a trail's few. */
const TRIES = 200;

/** A trail's layout from the galaxy's `seed` and its place's id and position. */
export function trailLayout(rules: TrailRules, seed: number, id: string, place: Vec): TrailLayout {
  const random = randomStream(seed, `trail:${id}`);
  const heading = random() * 2 * Math.PI;
  const bend = () =>
    ((random() < 0.5 ? -1 : 1) * lerp(rules.turn[0], rules.turn[1], random())) / rules.armLength;
  const arms = [
    { bend: bend(), heading },
    { bend: bend(), heading: heading + Math.PI },
  ] as const;
  const middle: Vec[] = arms.flatMap((arm) =>
    Array.from({ length: Math.floor(rules.armLength / ARM_STEP) + 1 }, (_, step) => {
      const point = armPoint(arm, step * ARM_STEP);
      return { x: place.x + point.x, y: place.y + point.y };
    }),
  );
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
    const beyond = (least: number) => (point: Vec) => Math.hypot(point.x - x, point.y - y) >= least;
    if (middle.every(beyond(fromTrail)) && lookalikes.every(beyond(fromOther))) {
      lookalikes.push({ angle, mirrored, x, y });
    }
  }
  return { arms, lookalikes };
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
