import type { EnemyArchetype } from "../../data/enemyCatalog.ts";
import type { Vec } from "../../data/types.ts";
import { viewEdgeDistance, type ViewExtent } from "../ai/index.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldDelta } from "../world/index.ts";

export interface FlightAudio {
  collision?: true;
  collisionDamage?: true;
  defeats?: EnemyArchetype[];
  enemyRelease?: true;
  ordinaryDamage?: true;
  playerRelease?: true;
}

// Receipts belong only to the current step. They do not travel with saved or streamed actors.
const receipts = new WeakMap<FlightState, FlightAudio>();

export function flightAudio(flight: FlightState): FlightAudio {
  let audio = receipts.get(flight);
  if (!audio) {
    audio = {};
    receipts.set(flight, audio);
  }
  return audio;
}

export function takeFlightAudio(flight: FlightState): FlightAudio | undefined {
  const audio = receipts.get(flight);
  receipts.delete(flight);
  return audio;
}

/** Only a release inside the same device-safe view that steers enemy range is audible. */
export function enemyRelease(view: ViewExtent, flight: FlightState, muzzle: Vec): void {
  if (receipts.get(flight)?.enemyRelease) {
    return;
  }
  const offset = worldDelta(flightWorldContext(flight), flight.player, muzzle);
  if (Math.hypot(offset.x, offset.y) <= viewEdgeDistance(view, offset)) {
    flightAudio(flight).enemyRelease = true;
  }
}
