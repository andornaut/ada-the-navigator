import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import { ECONOMY } from "../../data/economy.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { magnitude } from "../../lib/index.ts";
import { reflectDirection } from "../asteroids.ts";
import { worldFlowAt } from "../currents.ts";
import { needleRims } from "../needle/contact/index.ts";
import { stepShipMotion, turnToward } from "../shipPhysics.ts";
import type { FlightEvent, FlightInput, FlightState, SpaceObject } from "../types.ts";
import { shipTuning } from "../upgrades.ts";
import { markVisited, visitedChunk } from "../visited.ts";
import {
  canonicalPosition,
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellKey,
  worldDistance,
} from "../world/index.ts";
import { movementSpeedFraction, towing } from "./handling.ts";
import { resolveScenery, type SceneryContactOf } from "./sceneryResolution.ts";

/**
 * Smoothed requested movement direction per flight. It is transient so saves gain
 * no field; a restored or newly pressed stick starts from the velocity heading.
 */
const movementHeadings = new WeakMap<FlightState, Vec>();

/** Current drift is transient and separate from the engine velocity and heading. */
const currentDrifts = new WeakMap<FlightState, Vec>();

function pilotCurrentDrift(flight: FlightState, normalTop: number, dt: number): Vec {
  const flow = worldFlowAt(flightWorldContext(flight), flight.galaxy, flight.player);
  const previous = currentDrifts.get(flight);
  const still = flow.x === 0 && flow.y === 0;
  if (still && !previous) {
    return flow;
  }

  const scale = (0.25 * normalTop) / CURRENTS.peakFlow;
  // A steady change settles 95% in one second, at any simulation step size.
  const blend = -Math.expm1(-3 * dt);
  const x = previous?.x ?? 0;
  const y = previous?.y ?? 0;
  const drift = {
    x: x + (flow.x * scale - x) * blend,
    y: y + (flow.y * scale - y) * blend,
  };
  if (still && magnitude(drift) < 0.001) {
    currentDrifts.delete(flight);
    return flow;
  }
  currentDrifts.set(flight, drift);
  return drift;
}

export function reflectPilotHeading(flight: FlightState, normal: Vec): void {
  const heading = movementHeadings.get(flight);
  if (heading) {
    movementHeadings.set(flight, reflectDirection(normal, heading));
  }
}
/** Ada at rest with no engine request, as after docking, undocking or a jump arrival. */
export function stopPilot(flight: FlightState): void {
  flight.velocity = { x: 0, y: 0 };
  delete flight.thrust;
  movementHeadings.delete(flight);
  currentDrifts.delete(flight);
}

export function flightChunkKey(content: GameContent, flight: FlightState, point: Vec): string {
  const grid = periodicWorldGrid(flightWorldContext(flight), content.tuning.chunkSize);
  return worldCellKey(grid, worldCellAt(grid, point));
}

/** An undo that returns position to where it is now. */
function returnTo(position: Vec): () => void {
  const { x, y } = position;
  return () => {
    position.x = x;
    position.y = y;
  };
}

interface PilotScenery {
  readonly contactOf: (flight: FlightState) => SceneryContactOf;
  readonly onContact: (
    content: GameContent,
    events: FlightEvent[],
    flight: FlightState,
  ) => (normal: Vec, surface: Vec, object: SpaceObject) => void;
  readonly resolution: Parameters<typeof resolveScenery>[0];
}

export type FreshTravel = (distance: number, seconds: number, point: Vec) => void;

export function movePilot(
  scenery: PilotScenery,
  content: GameContent,
  dt: number,
  input: FlightInput,
  events: FlightEvent[],
  flight: FlightState,
  freshTravel?: FreshTravel,
): Vec {
  const stick = Math.min(1, magnitude(input.move));
  const normalPhysics = shipTuning(ECONOMY, content, flight.levels).physics;
  const physics = towing(flight, normalPhysics);
  const top = physics.maxSpeed;
  const speedFraction =
    input.throttle === undefined
      ? movementSpeedFraction(content.tuning, stick)
      : clamp01(input.throttle);
  // The jets show this request, not the velocity: under tow it stays a fraction of the towed
  // top speed, so full deflection shows a full engine.
  if (stick > 0 && speedFraction > 0) {
    const scale = speedFraction / magnitude(input.move);
    flight.thrust = { x: input.move.x * scale + 0, y: input.move.y * scale + 0 };
  } else {
    delete flight.thrust;
  }
  const motion = stepShipMotion(
    physics,
    dt,
    { maxSpeed: top },
    {
      direction: input.move,
      speed: speedFraction * top,
    },
    { heading: movementHeadings.get(flight) ?? null, velocity: flight.velocity },
  );
  if (motion.heading) {
    movementHeadings.set(flight, motion.heading);
  } else {
    movementHeadings.delete(flight);
  }
  flight.velocity = motion.velocity;
  const start = { ...flight.player };
  const contactOf = scenery.contactOf(flight);
  const onContact = scenery.onContact(content, events, flight);
  // Drifting scenery can reach a resting ship, so contacts resolve before any travel.
  resolveScenery(
    scenery.resolution,
    flight,
    contactOf,
    onContact,
    flight.player,
    undefined,
    needleRims(flight),
  );
  // A current's flow adds drift outside Ada's physics and speed cap.
  const drift = pilotCurrentDrift(flight, normalPhysics.maxSpeed, dt);
  const travel = { x: flight.velocity.x + drift.x, y: flight.velocity.y + drift.y };
  const steps = Math.max(1, Math.ceil((magnitude(travel) * dt) / 4));
  for (let i = 0; i < steps; i++) {
    const before = { ...flight.player };
    const key = flightChunkKey(content, flight, before);
    flight.player.x += (travel.x * dt) / steps;
    flight.player.y += (travel.y * dt) / steps;
    resolveScenery(
      scenery.resolution,
      flight,
      contactOf,
      onContact,
      flight.player,
      () => {
        flight.player.x = before.x;
        flight.player.y = before.y;
      },
      needleRims(flight),
    );
    canonicalPosition(flight, flight.player);
    const afterKey = flightChunkKey(content, flight, flight.player);
    if (flight.freshChunk === key) {
      const distance = worldDistance(flightWorldContext(flight), before, flight.player);
      const previous = flight.freshDistance;
      flight.freshDistance += distance;
      if (freshTravel && stick > 0 && speedFraction > 0 && flight.freshDistance > previous) {
        freshTravel(flight.freshDistance - previous, dt / steps, flight.player);
      }
    }
    if (afterKey !== key) {
      flight.freshChunk = visitedChunk(flight.visited, afterKey) ? null : afterKey;
      markVisited(flight.visited, afterKey);
    }
  }
  if (
    input.turn === undefined &&
    magnitude(input.aim) <= 0.01 &&
    worldDistance(flightWorldContext(flight), start, flight.player) > 0.001 &&
    magnitude(flight.velocity)
  ) {
    const turnedFrom = flight.facing;
    const settled = returnTo(flight.player);
    flight.facing = turnToward(dt, physics.aimTurnSeconds, flight.velocity, flight.facing);
    // A new heading draws a new outline, which may reach scenery; one wedged in it keeps the old.
    resolveScenery(
      scenery.resolution,
      flight,
      contactOf,
      onContact,
      flight.player,
      () => {
        settled();
        flight.facing = turnedFrom;
      },
      needleRims(flight),
    );
  }
  return start;
}
