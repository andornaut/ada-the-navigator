import type { EnemyArchetype } from "../../data/enemyCatalog.ts";
import type { Vec } from "../../data/types.ts";
import { viewEdgeDistance, type ViewExtent } from "../ai/index.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldDelta } from "../world/index.ts";

export interface FlightAudio {
  blast?: true;
  collision?: true;
  collisionDamage?: true;
  criticalShield?: true;
  defeats?: EnemyArchetype[];
  enemyRelease?: true;
  minePop?: true;
  ordinaryDamage?: true;
  playerRelease?: true;
  /** The ids of the rocks that broke in view. */
  rockBreaks?: string[];
}

// Receipts belong only to the current step. They do not travel with saved or streamed actors.
const receipts = new WeakMap<FlightState, FlightAudio>();
// The device-safe view of the current step. Without one, no positioned event is audible.
const views = new WeakMap<FlightState, ViewExtent>();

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

export function setAudibleView(view: ViewExtent, flight: FlightState): void {
  views.set(flight, view);
}

function inView(view: ViewExtent, flight: FlightState, point: Vec): boolean {
  const offset = worldDelta(flightWorldContext(flight), flight.player, point);
  return Math.hypot(offset.x, offset.y) <= viewEdgeDistance(view, offset);
}

function audible(flight: FlightState, point: Vec): boolean {
  const view = views.get(flight);
  return view !== undefined && inView(view, flight, point);
}

export function blastCue(flight: FlightState, point: Vec): void {
  if (audible(flight, point)) {
    flightAudio(flight).blast = true;
  }
}

/** A pop that a missile causes has the blast cue instead. */
export function minePopCue(flight: FlightState, point: Vec): void {
  if (audible(flight, point)) {
    flightAudio(flight).minePop = true;
  }
}

export function rockBreakCue(flight: FlightState, rock: Vec & { readonly id: string }): void {
  if (audible(flight, rock)) {
    (flightAudio(flight).rockBreaks ??= []).push(rock.id);
  }
}

/** Only a release inside the same device-safe view that steers enemy range is audible. */
export function enemyRelease(view: ViewExtent, flight: FlightState, muzzle: Vec): void {
  if (receipts.get(flight)?.enemyRelease) {
    return;
  }
  if (inView(view, flight, muzzle)) {
    flightAudio(flight).enemyRelease = true;
  }
}
