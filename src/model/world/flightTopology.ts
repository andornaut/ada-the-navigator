import { isRecord } from "@andornaut/game-kit/runtime/json";

import type { Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import type { FlightState } from "../types.ts";
import { layoutOf } from "./cells.ts";
import type { WorldContext } from "./contacts.ts";
import { wrapPoint } from "./geometry.ts";

/** Explicit metadata selects periodic geometry; absence always means a legacy chart. */
export interface FlightTopology {
  readonly kind: "torus";
  readonly side: number;
  readonly version: 1;
}

export const CURRENT_FLIGHT_TOPOLOGY = Object.freeze<FlightTopology>({
  kind: "torus",
  side: GALAXY_SIDE,
  version: 1,
});

function hasOwnDataProperty(value: object, key: keyof FlightTopology): boolean {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor !== undefined && Object.hasOwn(descriptor, "value");
}

export function validFlightTopology(value: unknown): value is FlightTopology {
  if (!isRecord(value)) {
    return false;
  }
  const topology = value;
  const prototype = Object.getPrototypeOf(topology);
  return (
    (prototype === Object.prototype || prototype === null) &&
    Reflect.ownKeys(topology).length === 3 &&
    hasOwnDataProperty(topology, "kind") &&
    hasOwnDataProperty(topology, "side") &&
    hasOwnDataProperty(topology, "version") &&
    topology.kind === "torus" &&
    topology.side === GALAXY_SIDE &&
    topology.version === 1
  );
}

const legacy: WorldContext = Object.freeze({});
const current: WorldContext = Object.freeze({ worldSide: CURRENT_FLIGHT_TOPOLOGY.side });
const contexts = new WeakMap<FlightTopology, WorldContext>();

/** The last seeded layout's context: one flight reads its context many times a step. */
let seeded: WorldContext = Object.freeze({});

/**
 * The flight's chart and layout. No other seed, coordinate or galaxy inference changes an existing
 * flight's chart.
 */
export function flightWorldContext(
  flight: Pick<FlightState, "layoutSeed" | "topology" | "whole">,
): WorldContext {
  const { layoutSeed, topology, whole } = flight;
  if (layoutSeed !== undefined) {
    if (!validFlightTopology(topology)) {
      throw new RangeError("A seeded layout needs the current flight topology");
    }
    if (seeded.layoutSeed !== layoutSeed || seeded.whole !== whole) {
      seeded = Object.freeze({ ...layoutOf(flight), worldSide: topology.side });
    }
    return seeded;
  }
  if (topology === undefined) {
    return legacy;
  }
  if (topology === CURRENT_FLIGHT_TOPOLOGY) {
    return current;
  }
  // Restored and caller-supplied records can change despite the readonly type.
  if (!validFlightTopology(topology)) {
    throw new RangeError("Unsupported flight topology");
  }
  let context = contexts.get(topology);
  if (!context) {
    context = Object.freeze({ worldSide: topology.side });
    contexts.set(topology, context);
  }
  return context;
}

/** Continue preserves the stored value; legacy flights keep their exact existing identity. */
export function flightEncounterSeed(flight: Pick<FlightState, "seed" | "encounterSeed">): number {
  return flight.encounterSeed ?? flight.seed;
}

/** Canonicalize a mutable position only when this flight uses the periodic chart. */
export function canonicalPosition(flight: Pick<FlightState, "topology">, point: Vec): void {
  if (flight.topology) {
    Object.assign(point, wrapPoint(flight.topology.side, point));
  }
}
