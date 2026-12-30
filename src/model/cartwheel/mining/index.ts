import { ORE_FIELDS } from "../../../data/galaxyFeatures.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import { oreFieldClear } from "../../flight/index.ts";
import { type RevealedMapPlace, withinChartingRadius } from "../../map.ts";
import { type OreField, worldOreFieldsNear } from "../../oreFields.ts";
import { HUB_STATION } from "../../stations/index.ts";
import type { FlightState, GalaxyProgress } from "../../types.ts";
import { flightWorldContext, worldDistance } from "../../world/index.ts";
import { oreFieldLabel, oreFieldMinedOut } from "../fields/index.ts";

const nearbyFields = new WeakMap<FlightState, { hub: Vec; fields: readonly OreField[] }>();

/** Offer two real nearby fields during mining steps, without charting or spawning either. */
export function cartwheelMiningChoices(
  content: GameContent,
  flight: FlightState,
  progress: GalaxyProgress,
): RevealedMapPlace[] {
  const { stage } = progress;
  if (
    flight.galaxy !== 2 ||
    !progress.introduced ||
    progress.questComplete ||
    (stage !== 1 &&
      !(stage === 4 && progress.deposited < content.tuning.miningMilestones[2]) &&
      !(stage === 2 && progress.deposited < content.tuning.miningMilestones[1]))
  ) {
    return [];
  }
  const hub =
    flight.objects.find(({ id }) => id === HUB_STATION) ??
    flight.world.notables[HUB_STATION] ??
    progress.requiredSites?.[HUB_STATION];
  if (!hub) {
    return [];
  }
  const world = flightWorldContext(flight);
  let nearby = nearbyFields.get(flight);
  if (!nearby || nearby.hub.x !== hub.x || nearby.hub.y !== hub.y) {
    const fields = worldOreFieldsNear(world, 2, 2 * ORE_FIELDS.cellSize, hub)
      .filter(
        (field) =>
          withinChartingRadius(field) &&
          worldDistance(world, hub, field) >= ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2,
      )
      .sort(
        (a, b) =>
          worldDistance(world, hub, a) - worldDistance(world, hub, b) || a.id.localeCompare(b.id),
      );
    nearby = { fields, hub: { x: hub.x, y: hub.y } };
    nearbyFields.set(flight, nearby);
  }
  const claim = progress.claim;
  const advice: RevealedMapPlace[] = [];
  for (const field of nearby.fields) {
    if (
      (claim && claim.phase !== "resolved" && claim.fieldId === field.id) ||
      oreFieldMinedOut(content, flight, field) ||
      !oreFieldClear(field, flight)
    ) {
      continue;
    }
    advice.push({
      id: field.id,
      kind: "destination",
      label: oreFieldLabel(false),
      symbol: "destination",
      x: field.x,
      y: field.y,
    });
    if (advice.length === 2) {
      break;
    }
  }
  return advice;
}
