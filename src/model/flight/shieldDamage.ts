import type { GameContent } from "../../data/types.ts";
import type { FlightState } from "../types.ts";
import { flightAudio } from "./flightAudio.ts";
import { arrivalGraceActive as adaProtected } from "./lifecycle.ts";

/**
 * Removes the difficulty's share of `amount` HP from Ada's shield unless she is protected
 * (adaProtected). Everything that hurts her comes through here. `sound` names the audio receipt of
 * a shield that fell: a bump's own cue stands for its damage.
 */
export function damage(
  content: GameContent,
  amount: number,
  flight: FlightState,
  sound: "collisionDamage" | "ordinaryDamage" = "ordinaryDamage",
): void {
  if (adaProtected(flight)) {
    return;
  }
  const shield = flight.shield;
  flight.shield = Math.max(0, shield - amount * content.tuning.difficulty.adaDamageShare);
  if (flight.shield < shield) {
    flightAudio(flight)[sound] = true;
  }
  flight.sinceDamage = 0;
}
