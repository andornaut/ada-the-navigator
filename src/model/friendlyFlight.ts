import { clamp } from "@andornaut/game-kit/runtime/numbers";

import { ECONOMY } from "../data/economy.ts";
import { DRAW_MARGIN, WIDEST_VIEW } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { add, dot, magnitude, rotate, scale, subtract } from "../lib/index.ts";
import { onScreen } from "./viewport.ts";

// How every friendly ship flies (gameplay/ships.md "Friendly flight"): along its nose, with limited
// acceleration and turn rate, and into and out of the flight only beyond the widest view.

/** A friendly ship's motion. Its velocity always lies along its facing. */
export interface FlyingShip extends Vec {
  velocity: Vec;
  facing: Vec;
}

export interface FlightLimits {
  /** The most its velocity changes, forward and sideways together, world units per second squared. */
  readonly acceleration: number;
  readonly maxSpeed: number;
}

/** Where a ship is to be: a point, the velocity it moves with, and the way to face once there. */
export interface FlightGoal {
  readonly at: Vec;
  /** The seconds it takes to close the gap, when longer than it needs to slow down. */
  readonly easeSeconds?: number;
  readonly facing?: Vec;
  readonly velocity?: Vec;
}

const REST = { x: 0, y: 0 };
/** Shares of the acceleration for speed and for turning: together they stay within it. */
const FORWARD = 0.6;
const SIDEWAYS = 0.8;
/** The fastest turn, radians per second, which a slow ship reaches. */
const TURN_RATE = 3.5;
/** Up to this share of extra speed for a ship far behind its goal, from `near` to `far` units. */
const CATCH_UP = { far: 400, near: 100, share: 0.6 };
/** Within this distance of a still goal, and below this speed, a ship settles without turning. */
const SETTLE = { distance: 6, speed: 15 };
/** A ship leaves half as fast again as Ada's fastest engine flies, and gains as much each second. */
const EXIT_SPEED = ECONOMY.engineLevels.maxSpeed.at(-1)! * 1.5;
const EXIT_ACCELERATION = EXIT_SPEED * 2;

const unit = (v: Vec, otherwise: Vec): Vec => {
  const size = magnitude(v);
  return size > 1e-9 ? scale(1 / size, v) : otherwise;
};

/** The signed angle from one direction to another. */
const angleTo = (from: Vec, to: Vec): number =>
  Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);

function turn(acceleration: number, dt: number, towards: Vec, ship: FlyingShip): number {
  const angle = angleTo(ship.facing, towards);
  const speed = magnitude(ship.velocity);
  const rate = Math.min(TURN_RATE, speed > 0 ? (acceleration * SIDEWAYS) / speed : TURN_RATE);
  ship.facing = unit(rotate(clamp(-rate * dt, rate * dt, angle), ship.facing), ship.facing);
  return angle;
}

/** A vector shortened by up to `most`. */
function shed(most: number, v: Vec): Vec {
  const size = magnitude(v);
  return size > most ? scale(1 - most / size, v) : REST;
}

/** Turns towards the wanted velocity and gains or sheds speed, slowing for a sharp turn. */
export function flyAlong(acceleration: number, dt: number, wanted: Vec, ship: FlyingShip): void {
  const most = acceleration * FORWARD * dt;
  const speed = dot(ship.velocity, ship.facing);
  // What is left of a drift onto a resting place.
  const drift = shed(most, subtract(ship.velocity, scale(speed, ship.facing)));
  let aim = magnitude(wanted);
  if (aim > 1) {
    aim *= Math.max(0, Math.cos(turn(acceleration, dt, wanted, ship)));
  }
  ship.velocity = add(scale(speed + clamp(-most, most, aim - speed), ship.facing), drift);
  ship.x += ship.velocity.x * dt;
  ship.y += ship.velocity.y * dt;
}

/** Flies to a goal, slowing down to arrive, and rests there facing the goal's way. */
export function flyTo(
  { acceleration, maxSpeed }: FlightLimits,
  dt: number,
  { at, easeSeconds = 0, facing, velocity = REST }: FlightGoal,
  ship: FlyingShip,
): void {
  const offset = subtract(at, ship);
  const gap = magnitude(offset);
  const still = magnitude(velocity) < 1;
  const forward = acceleration * FORWARD;
  // Long enough to shed top speed, and to turn onto the goal instead of circling it.
  const easing = Math.max(maxSpeed / forward, 2.2 / TURN_RATE, easeSeconds);
  if (still && gap <= SETTLE.distance && magnitude(ship.velocity) <= SETTLE.speed) {
    const change = subtract(scale(1 / easing, offset), ship.velocity);
    const size = magnitude(change);
    ship.velocity = add(
      ship.velocity,
      size > forward * dt ? scale((forward * dt) / size, change) : change,
    );
    ship.x += ship.velocity.x * dt;
    ship.y += ship.velocity.y * dt;
    if (facing) {
      turn(acceleration, dt, facing, ship);
    }
    return;
  }
  const behind = clamp(0, 1, (gap - CATCH_UP.near) / (CATCH_UP.far - CATCH_UP.near));
  const cap = maxSpeed * (1 + CATCH_UP.share * behind);
  const closing = Math.min(cap, gap / easing, Math.sqrt(2 * forward * gap));
  // Alongside a moving goal it keeps the goal's pace; from far behind it heads straight for it.
  const wanted = add(scale(1 - behind, velocity), scale(closing, unit(offset, ship.facing)));
  const size = magnitude(wanted);
  flyAlong(acceleration, dt, size > cap ? scale(cap / size, wanted) : wanted, ship);
}

/** Whether any of a ship of `reach`, its jets included, can show on the widest view round Ada. */
export function shipInView(player: Vec, reach: number, at: Vec): boolean {
  return onScreen(WIDEST_VIEW, player, { radius: reach + DRAW_MARGIN, x: at.x, y: at.y });
}

/** A ship just beyond the widest view on the side of `goal`, flying in to it at top speed. */
export function enterFlight(
  player: Vec,
  { reach, speed }: { readonly reach: number; readonly speed: number },
  goal: Vec,
): FlyingShip {
  const out = unit(subtract(goal, player), { x: 0, y: 1 });
  const margin = reach + DRAW_MARGIN + 1;
  const distance = Math.min(
    (WIDEST_VIEW.width / 2 + margin) / Math.abs(out.x - out.y),
    (WIDEST_VIEW.height + 2 * margin) / Math.abs(out.x + out.y),
  );
  const inward = scale(-1, out);
  return { ...add(player, scale(distance, out)), facing: inward, velocity: scale(speed, inward) };
}

/** The way out for a ship leaving Ada: outwards, on from its own course and off hers. */
export function exitHeading(ada: { readonly at: Vec; readonly velocity: Vec }, ship: FlyingShip) {
  const outward = unit(subtract(ship, ada.at), ship.facing);
  const hers = scale(1 / Math.max(EXIT_SPEED, magnitude(ada.velocity)), ada.velocity);
  return unit(add(add(outward, scale(0.5, ship.facing)), scale(-1, hers)), outward);
}

/** Flies a leaving ship out, faster the longer it takes, so that Ada cannot stay with it. */
export function flyOut(
  dt: number,
  { age, heading }: { readonly age: number; readonly heading: Vec },
  ship: FlyingShip,
): void {
  flyAlong(EXIT_ACCELERATION, dt, scale(EXIT_SPEED * (1 + age), heading), ship);
}
