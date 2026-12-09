import { isRecord } from "@andornaut/game-kit/runtime/json";

import { APPROACH_RADIUS, TALK_RANGE } from "../../../data/ranges.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../../data/storyShips.ts";
import type { Vec } from "../../../data/types.ts";
import { dot } from "../../../lib/index.ts";
import type { StorySceneState } from "../../storyShips.ts";
import type { FlightState } from "../../types.ts";
import { flightWorldContext, worldDelta, worldDistance, worldPoint } from "../../world/index.ts";

export const CARTWHEEL_APPROACH_TARGET = "cartwheel:approach";

export type CartwheelApproach =
  { readonly fraction: number; readonly phase: "meet" | "return" } | { readonly phase: "arrived" };

const { scenes, station } = CARTWHEEL_STORY_SHIPS;
const docking = scenes.docking;
const gathering = (["miner", "visitor-1", "visitor-2"] as const).map(
  (id) => docking.paths[id]![1]!,
);
const meetAt = gathering[0]!.at;
const meetOffset = gathering.reduce(
  ({ x, y }, point) => ({ x: x + point.x / gathering.length, y: y + point.y / gathering.length }),
  { x: 0, y: 0 },
);
const distance = Math.hypot(meetOffset.x, meetOffset.y);
// Come within docking range without flying through the Hub's pivot.
const hubReach = APPROACH_RADIUS / 2;
const joinReach = TALK_RANGE / 5;

export function validCartwheelApproach(value: unknown): value is CartwheelApproach {
  return (
    isRecord(value) &&
    (value.phase === "arrived" ||
      ((value.phase === "meet" || value.phase === "return") &&
        typeof value.fraction === "number" &&
        value.fraction >= 0 &&
        value.fraction <= 1))
  );
}

export function startCartwheelApproach(at: number): StorySceneState {
  return { approach: { fraction: 0, phase: "meet" }, at, id: "docking", lineDue: true };
}

/** Sample the existing docking paths from Ada's flight progress. Older scenes keep their clock. */
export function cartwheelApproachElapsed(scene: StorySceneState, time: number): number {
  const { approach } = scene;
  switch (approach?.phase) {
    case "meet":
      return meetAt * approach.fraction;
    case "return":
      return meetAt + (docking.duration - meetAt) * approach.fraction;
    case "arrived":
      return docking.duration;
    default:
      return time - scene.at;
  }
}

function approachPoints(flight: FlightState) {
  const hub = flight.objects.find(({ id }) => id === station) ?? flight.world.notables[station];
  return hub
    ? {
        finish: {
          x: hub.x + (hubReach * meetOffset.x) / distance,
          y: hub.y + (hubReach * meetOffset.y) / distance,
        },
        hub,
        meet: { x: hub.x + meetOffset.x, y: hub.y + meetOffset.y },
      }
    : null;
}

export function cartwheelApproachPending(flight: FlightState): boolean {
  const phase = flight.storyScene?.approach?.phase;
  return phase === "meet" || phase === "return";
}

export function cartwheelApproachWaypoint(flight: FlightState): Vec | null {
  const phase = flight.storyScene?.approach?.phase;
  const route = cartwheelApproachPending(flight) ? approachPoints(flight) : null;
  return (
    route &&
    worldPoint(
      flightWorldContext(flight),
      flight.player,
      phase === "meet" ? route.meet : route.finish,
    )
  );
}

/** Join the three craft and fly their short lane home. Drifting away pauses their approach. */
export function stepCartwheelApproach(flight: FlightState): void {
  const scene = flight.storyScene;
  const approach = scene?.approach;
  if (!scene || !approach || approach.phase === "arrived") {
    return;
  }
  const route = approachPoints(flight);
  if (!route) {
    return;
  }
  const world = flightWorldContext(flight);
  const [from, to] =
    approach.phase === "meet" ? [route.hub, route.meet] : [route.meet, route.finish];
  if (worldDistance(world, flight.player, to) <= joinReach) {
    scene.approach =
      approach.phase === "meet" ? { fraction: 0, phase: "return" } : { phase: "arrived" };
    return;
  }

  const along = worldDelta(world, from, to);
  const offset = worldDelta(world, from, flight.player);
  const length = Math.hypot(along.x, along.y);
  if (Math.abs(along.x * offset.y - along.y * offset.x) <= joinReach * length) {
    const fraction = Math.min(1, dot(along, offset) / length ** 2);
    if (fraction > approach.fraction) {
      scene.approach = { fraction, phase: approach.phase };
    }
  }
}
