import { PHANTOM_DESTINATIONS } from "../../data/phantom.ts";
import { phantomBlockadeSignal, type PhantomContext } from "../../model/phantom/index.ts";
import { flightWorldContext, worldPoint } from "../../model/world/index.ts";
import {
  drawEncounterRoute,
  drawEncounterWarning,
  type EncounterOverlay,
} from "../sceneEncounterRoute.ts";

/** Draw steady shapes on the existing world overlay, including with reduced motion. */
export function drawPhantomBlockades(scene: EncounterOverlay, context: PhantomContext): void {
  const flight = context.flight;
  if (!flight.phantom?.blockadePhases) {
    return;
  }
  const world = flightWorldContext(flight);
  for (const id of PHANTOM_DESTINATIONS) {
    const signal = phantomBlockadeSignal(context, id);
    if (!signal) {
      continue;
    }
    const site = worldPoint(world, flight.player, signal.site);
    if (signal.phase === "warning") {
      drawEncounterWarning(scene, flight.player, site);
    } else {
      drawEncounterRoute(scene, undefined, [site, worldPoint(world, site, signal.withdrawal)]);
    }
  }
}
