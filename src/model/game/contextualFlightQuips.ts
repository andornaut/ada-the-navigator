import type { Vec } from "../../data/types.ts";
import { worldCurrentAt, worldInCurrent, worldNearestOnCurrent } from "../currents.ts";
import { needleCourses } from "../needle/index.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";

export function followingCurrent(flight: FlightState, previous: Vec): string | undefined {
  const world = flightWorldContext(flight);
  const current = worldCurrentAt(world, flight.galaxy, flight.player);
  if (!current) {
    return undefined;
  }
  const from = worldNearestOnCurrent(world, current, previous);
  const to = worldNearestOnCurrent(world, current, flight.player);
  return from.arc > 0 &&
    to.arc < current.length &&
    from.distance < current.width / 2 &&
    to.distance < current.width / 2 &&
    to.arc > from.arc
    ? current.id
    : undefined;
}

export function leftCurrent(flight: FlightState, previous: Vec, id: string): boolean {
  const world = flightWorldContext(flight);
  return (
    worldCurrentAt(world, flight.galaxy, previous)?.id === id &&
    !worldInCurrent(world, flight.galaxy, 0, flight.player)
  );
}

export function leftNeedlePractice(flight: FlightState, previous: Vec): boolean {
  const practice = needleCourses(flight)?.practice;
  const exit = practice?.path.at(-1);
  const tangent = practice?.gates.at(-1)?.tangent;
  if (!practice || !exit || !tangent) {
    return false;
  }
  const world = flightWorldContext(flight);
  const side = (point: Vec) => {
    const { x, y } = worldPoint(world, exit, point);
    return (x - exit.x) * tangent.x + (y - exit.y) * tangent.y;
  };
  const { x, y } = worldPoint(world, exit, flight.player);
  const lateral = (y - exit.y) * tangent.x - (x - exit.x) * tangent.y;
  return side(previous) <= 0 && side(flight.player) > 0 && Math.abs(lateral) <= practice.width / 2;
}
