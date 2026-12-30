import { ECONOMY } from "../../../data/economy.ts";
import { ORE_FIELDS } from "../../../data/galaxyFeatures.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../../data/storyShips.ts";
import type { Vec } from "../../../data/types.ts";
import { closestOnSegment } from "../../convex.ts";
import { ORE_FIELD_CLEAR_RADIUS, type OreField, worldOreFieldsNear } from "../../oreFields.ts";
import { type StationPlacementContext, worldStationsNear } from "../../stations/index.ts";
import { worldDistance, worldPoint } from "../../world/index.ts";
import { cartwheelRequiredSites } from "../sites/index.ts";

/**
 * How far from the hub the claim's field is sought (gameplay/rules.md "Captain Claim"), the second
 * search distance: the nearest field that fits is also the first search's when that holds one.
 */
export const CARTWHEEL_CLAIM_SEARCH_RADIUS = 12_000;

interface CartwheelClaimFieldContext extends StationPlacementContext {
  readonly arrivals: readonly Vec[];
  /** Maximum reach from the field centre of the proposed encounter, including pursuit. */
  readonly combatClearance: number;
  readonly flightStart: Vec;
  readonly hub: Vec;
  /** The fields in order of preference, given the nearest to the hub first. */
  readonly order: (fields: readonly OreField[]) => readonly OreField[];
  readonly searchRadius?: number;
  /** The flight owner checks actual formation fit against retained and pending occupants. */
  readonly canPlace: (field: OreField) => boolean;
}

/** Select an existing field off the required approach, without reserving or spawning it. */
export function selectCartwheelClaimField(context: CartwheelClaimFieldContext): OreField | null {
  const {
    arrivals,
    canPlace,
    combatClearance,
    flightStart,
    hub,
    order,
    searchRadius = CARTWHEEL_CLAIM_SEARCH_RADIUS,
  } = context;
  const galaxy = CARTWHEEL_STORY_SHIPS.galaxy;
  const buoys = cartwheelRequiredSites(context, hub, ["miner", "visitors"]);
  const legs = [[flightStart, hub] as const, ...buoys.map((buoy) => [hub, buoy] as const)];
  const routeClearance = Math.max(combatClearance, ORE_FIELD_CLEAR_RADIUS);
  // Match the ore-field generator's clearance from the hub, stations and arrivals.
  const fieldClearance = ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2;
  const candidates = worldOreFieldsNear(context, galaxy, searchRadius, hub)
    .map((field) => ({ distance: worldDistance(context, hub, field), field }))
    .sort((a, b) => a.distance - b.distance || a.field.id.localeCompare(b.field.id, "en"))
    .map(({ field }) => field);

  for (const field of order(candidates)) {
    if (
      worldDistance(context, hub, field) < fieldClearance ||
      arrivals.some((point) => worldDistance(context, point, field) < fieldClearance) ||
      legs.some(([from, to]) => {
        const local = worldPoint(context, from, field);
        const nearest = closestOnSegment(local, from, worldPoint(context, from, to));
        return Math.hypot(local.x - nearest.x, local.y - nearest.y) < routeClearance;
      }) ||
      worldStationsNear(context, ECONOMY, galaxy, fieldClearance, field).length > 0 ||
      !canPlace(field)
    ) {
      continue;
    }
    return field;
  }
  return null;
}
