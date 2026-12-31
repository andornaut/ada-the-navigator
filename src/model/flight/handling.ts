import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import { ECONOMY } from "../../data/economy.ts";
import { JOB_TUNING } from "../../data/jobs.ts";
import type { GameContent } from "../../data/types.ts";
import { magnitude } from "../../lib/index.ts";
import { speedFraction } from "../shipPhysics.ts";
import type { FlightState } from "../types.ts";
import { noLevels, shipTuning } from "../upgrades.ts";

/**
 * Fraction of maxSpeed requested by a movement deflection from 0 (just past the dead zone)
 * to 1 (full reach). No input requests no speed; any input requests at least minSpeedFraction.
 */
export function movementSpeedFraction(
  tuning: Pick<GameContent["tuning"], "minSpeedFraction" | "speedCurveExponent">,
  deflection: number,
): number {
  const m = clamp01(deflection);
  if (!m) {
    return 0;
  }
  return tuning.minSpeedFraction + (1 - tuning.minSpeedFraction) * m ** tuning.speedCurveExponent;
}
/**
 * Current ship speed as a fraction of Ada's maximum speed at her engine level, clamped to
 * [0, 1]. Flights without levels use the base engine.
 */
export function shipSpeedFraction(
  content: GameContent,
  flight: Pick<FlightState, "velocity"> & Partial<Pick<FlightState, "levels">>,
): number {
  const physics = shipTuning(ECONOMY, content, flight.levels ?? noLevels()).physics;
  return speedFraction(physics.maxSpeed, flight.velocity);
}

/**
 * While a tow line is attached, Ada's current handling scaled by the tow multipliers
 * (gameplay/quests.md "Tow handling"): a lower top speed, slower speed changes, wider turns.
 */
export function towing<
  T extends {
    accelerationSeconds: number;
    brakingSeconds: number;
    maxSpeed: number;
    turnSeconds: number;
  },
>(flight: Pick<FlightState, "friend" | "tow">, physics: T): T {
  if (!flight.tow && !flight.friend?.tow) {
    return physics;
  }
  const { responseScale, topSpeedScale, turnScale } = JOB_TUNING.tow;
  return {
    ...physics,
    accelerationSeconds: physics.accelerationSeconds * responseScale,
    brakingSeconds: physics.brakingSeconds * responseScale,
    maxSpeed: physics.maxSpeed * topSpeedScale,
    turnSeconds: physics.turnSeconds * turnScale,
  };
}

/**
 * Ada's thrust jets (gameplay/rules.md "Flight and combat"): the engine's requested speed
 * fraction this step and whether the request points ahead of her facing or behind it. Absent
 * with no movement request, even while she coasts or brakes.
 */
export function engineThrust(
  flight: Pick<FlightState, "facing" | "thrust">,
): { direction: "forward" | "reverse"; fraction: number } | undefined {
  const { facing, thrust } = flight;
  const fraction = thrust ? clamp01(magnitude(thrust)) : 0;
  if (!thrust || !(fraction > 0)) {
    return undefined;
  }
  return {
    direction: facing.x * thrust.x + facing.y * thrust.y < 0 ? "reverse" : "forward",
    fraction,
  };
}
