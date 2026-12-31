import { clamp } from "@andornaut/game-kit/runtime/numbers";

import { ECONOMY } from "../../data/economy.ts";
import type {
  NeedleFriendStep,
  NeedleLeadStep,
  NeedleWatchStep,
} from "../../data/friendStories/needle.ts";
import { NEEDLE } from "../../data/needle.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { add, distance, dot, magnitude, scale, subtract } from "../../lib/index.ts";
import { flyAlong, type FlyingShip, flyTo } from "../friendlyFlight.ts";
import { type NeedleCourse, needleCourses, stepNeedleCourse } from "../needle/index.ts";
import type { FlightState, GuidedCalf } from "../types.ts";
import { shipTuning } from "../upgrades.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";
import { friendPlaceTarget } from "./places.ts";
import type { FriendGalaxyRules, FriendRun, FriendStepRules } from "./types.ts";

// Reed's last ring (gameplay/quests.md "Friends' stories"). Reed keeps to the middle of the Bobbin's
// channel, so that they pass each ring as Ada does, however she comes back to them.

const REED = {
  /** Reed starts to follow within this of Ada, and waits once she is beyond `release`. */
  follow: 160,
  /** Reed keeps this far behind Ada along the channel. */
  gap: 90,
  /** Reed stops this far short of the last ring. */
  hold: 110,
  /** Reed has cleared the last ring this far beyond it, with Ada still in reach of both. */
  out: 30,
  release: 340,
  /** Reed waits this far short of a ring Ada has yet to clear. */
  short: 60,
  /** Reed has bumped the rim once this close to it. */
  touch: 14,
} as const;

/**
 * Reed's own flight at the last ring, in world units along and across its way in from its middle.
 * `flight.friend.count` is 0 up to the bump, then one more than the points of the turn passed.
 */
const ATTEMPT = {
  /** How far ahead on the ring's middle line Reed steers. */
  ahead: 60,
  bounce: -90,
  near: 30,
  speed: 100,
  turn: [
    [-50, -40],
    [-140, -40],
    [-190, 0],
  ],
} as const;

/** The way Reed last faced. A reloaded flight takes it from their course. */
const facings = new WeakMap<GuidedCalf, Vec>();
/** Where Ada was in the step before. */
const previous = new WeakMap<FlightState, Vec>();

const bobbin = (flight: FlightState): NeedleCourse | undefined => needleCourses(flight)?.bobbin;

const lastRing = ({ gates }: NeedleCourse) => gates.at(-1)!;
const beforeLastRing = (course: NeedleCourse, short: number): Vec => {
  const { point, tangent } = lastRing(course);
  return add(point, scale(-short, tangent));
};

/** How far along the channel's middle the nearest point to `at` lies. */
function alongOf({ path }: NeedleCourse, at: Vec): number {
  let best = { along: 0, gap: Infinity };
  let start = 0;
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1]!;
    const leg = subtract(path[index]!, from);
    const length = magnitude(leg);
    const on = clamp(0, 1, dot(subtract(at, from), leg) / (length * length));
    const gap = distance(at, add(from, scale(on, leg)));
    if (gap < best.gap) {
      best = { along: start + on * length, gap };
    }
    start += length;
  }
  return best.along;
}

/** The point this far along the channel's middle. */
function pointAlong({ path }: NeedleCourse, along: number): Vec {
  let left = Math.max(0, along);
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1]!;
    const leg = subtract(path[index]!, from);
    const length = magnitude(leg);
    if (left <= length) {
      return add(from, scale(left / length, leg));
    }
    left -= length;
  }
  return path.at(-1)!;
}

/** Reed in this flight, at `start` when the flight has none yet. */
function reedAt(flight: FlightState, start: Vec): GuidedCalf {
  flight.friend ??= {};
  return (flight.friend.follower ??= {
    following: false,
    velocity: { x: 0, y: 0 },
    x: start.x,
    y: start.y,
  });
}

export const reedFacing = (reed: GuidedCalf): Vec | undefined =>
  facings.get(reed) ?? (magnitude(reed.velocity) > 1 ? reed.velocity : undefined);

/** Moves Reed as `fly` moves a friendly ship, facing along `facing` when nothing else tells. */
function moveReed(facing: Vec, reed: GuidedCalf, fly: (ship: FlyingShip) => void): void {
  const way = facings.get(reed) ?? (magnitude(reed.velocity) > 1 ? reed.velocity : facing);
  const ship = {
    facing: scale(1 / magnitude(way), way),
    velocity: reed.velocity,
    x: reed.x,
    y: reed.y,
  };
  fly(ship);
  reed.velocity = ship.velocity;
  reed.x = ship.x;
  reed.y = ship.y;
  facings.set(reed, ship.facing);
}

const limits = ({ tuning }: GameContent) => ({
  acceleration: tuning.physics.maxSpeed / tuning.physics.accelerationSeconds,
  maxSpeed: tuning.physics.maxSpeed,
});

/** Flies Reed to rest at a point. */
function flyReed(content: GameContent, dt: number, at: Vec, facing: Vec, reed: GuidedCalf): void {
  moveReed(facing, reed, (ship) => flyTo(limits(content), dt, { at, facing }, ship));
}

/** Ada's place in the course's own part of the world. */
const adaOn = (course: NeedleCourse, flight: FlightState): Vec =>
  worldPoint(flightWorldContext(flight), course.path[0]!, flight.player);

const lead: FriendStepRules<NeedleLeadStep> = {
  cue: ({ flight, step }, { heard }) => {
    const count = flight.friend?.count ?? 0;
    const ring = step.rings.findIndex((_, index) => index < count && !heard(`ring${index}`));
    return ring < 0 ? undefined : { id: `ring${ring}`, line: step.rings[ring]! };
  },
  step: ({ content, flight, step }, dt, { heard }) => {
    const course = bobbin(flight);
    if (!course) {
      return false;
    }
    const reed = reedAt(flight, course.path[0]!);
    const ada = adaOn(course, flight);
    const friend = flight.friend!;
    let lit = friend.count ?? 0;
    const near = distance(ada, reed);
    reed.following = near <= (reed.following ? REED.release : REED.follow);
    if (reed.following && lit < step.rings.length) {
      const pass = stepNeedleCourse(
        {
          from: previous.get(flight) ?? ada,
          to: ada,
          topSpeed: shipTuning(ECONOMY, content, flight.levels).physics.maxSpeed,
          velocity: flight.velocity,
        },
        course,
        lit,
      );
      lit = Math.min(pass.lit, step.rings.length);
      friend.count = lit;
    }
    previous.set(flight, ada);
    const own = alongOf(course, reed);
    const hold = alongOf(course, beforeLastRing(course, REED.hold));
    const cleared = lit === step.rings.length;
    const limit = cleared ? hold : alongOf(course, course.gates[lit]!.point) - REED.short;
    const goal = reed.following
      ? Math.max(own, Math.min(limit, cleared ? hold : alongOf(course, ada) - REED.gap))
      : own;
    flyReed(content, dt, pointAlong(course, goal), lastRing(course).tangent, reed);
    const stopped = Math.abs(hold - own) < 10 && magnitude(reed.velocity) < 3;
    return cleared && stopped && heard(`ring${step.rings.length - 1}`);
  },
};

const watch: FriendStepRules<NeedleWatchStep> = {
  cue: ({ flight, step }) => (flight.friend?.count ? { id: "bump", line: step.bump } : undefined),
  step: ({ content, flight }, dt, { onScreen }) => {
    const course = bobbin(flight);
    if (!course) {
      return false;
    }
    const reed = reedAt(flight, beforeLastRing(course, REED.hold));
    reed.following = false;
    const friend = flight.friend!;
    const { point, tangent } = lastRing(course);
    if (!onScreen(reed)) {
      flyReed(content, dt, { x: reed.x, y: reed.y }, tangent, reed);
      return false;
    }
    const side = { x: -tangent.y, y: tangent.x };
    const at = (along: number, across: number) =>
      add(point, add(scale(along, tangent), scale(across, side)));
    const steer = (goal: Vec) => {
      const way = subtract(goal, reed);
      const wanted = scale(ATTEMPT.speed / Math.max(1, magnitude(way)), way);
      moveReed(tangent, reed, (ship) => flyAlong(limits(content).acceleration, dt, wanted, ship));
      return dot(subtract(reed, point), tangent);
    };
    const passed = friend.count ?? 0;
    const { depth, inner, outer } = NEEDLE.gate.rim;
    if (passed === 0) {
      // Aims beyond the rim, so that Reed meets it at speed.
      const rim = (inner + outer) / 2;
      if (steer(at(ATTEMPT.ahead, rim)) >= -depth / 2 - REED.touch) {
        reed.velocity = scale(ATTEMPT.bounce, facings.get(reed)!);
        friend.count = 1;
      }
      return false;
    }
    const next = ATTEMPT.turn[passed - 1];
    if (next) {
      const goal = at(next[0], next[1]);
      steer(goal);
      if (distance(reed, goal) < ATTEMPT.near) {
        friend.count = passed + 1;
      }
      return false;
    }
    const along = dot(subtract(reed, point), tangent);
    return steer(at(along + ATTEMPT.ahead, 0)) > REED.out;
  },
  target: (run) => {
    const place = run.step.at && friendPlaceTarget(run, run.step.at);
    const reed = run.flight.friend?.follower;
    return place && reed ? { ...place, x: reed.x, y: reed.y } : place;
  },
};

/**
 * How many of the Bobbin's rings are lit while the story is under way, and whether Ada's next ring
 * is among them; null when the course shows as her own progress has it.
 */
export function friendBobbinRings(
  { friendStory }: { readonly friendStory?: FriendRun["progress"] },
  flight: FlightState,
): { readonly lit: number; readonly next: boolean } | null {
  switch (friendStory?.step) {
    case 0:
      return { lit: flight.friend?.count ?? 0, next: true };
    case 1:
    case 2:
      return { lit: 2, next: false };
    default:
      return null;
  }
}

export const needleFriendRules: FriendGalaxyRules<NeedleFriendStep> = {
  // A save that went from the practice run to the Eye has no Bobbin.
  due: ({ requiredSites }) => requiredSites?.needleBobbin !== undefined,
  place: (flight) => {
    const course = bobbin(flight);
    return course ? beforeLastRing(course, REED.hold) : flight.player;
  },
  steps: {
    leadReed: lead,
    watchReed: watch,
  },
};
