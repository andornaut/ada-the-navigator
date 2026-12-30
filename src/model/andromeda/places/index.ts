import { PIP_PARTS_DISTANCE } from "../../../data/andromeda.ts";
import { ECONOMY, type EconomyCatalog } from "../../../data/economy.ts";
import { DESTINATION_EXCLUSION_RADIUS } from "../../../data/ranges.ts";
import type { Vec } from "../../../data/types.ts";
import {
  settlementsNear,
  type StationPlacementContext,
  type StationSite,
  worldStationsNear,
} from "../../stations/index.ts";
import {
  type LayoutContext,
  type WorldContext,
  worldDelta,
  worldDistance,
} from "../../world/index.ts";
export { settlementById, settlementsNear } from "../../stations/index.ts";

function nearest(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  sites: (radius: number, point: Vec) => readonly StationSite[],
  point: Vec,
): StationSite {
  if (catalog.station.cellSize <= 0 || catalog.station.density.innerChance <= 0) {
    throw new RangeError("The habitat catalog must generate places");
  }
  for (let radius = catalog.station.cellSize; ; radius += catalog.station.cellSize) {
    const found = [...sites(radius, point)].sort(
      (a, b) =>
        worldDistance(context, a, point) - worldDistance(context, b, point) ||
        a.id.localeCompare(b.id),
    )[0];
    if (found) {
      return found;
    }
  }
}

/** The actual closest settlers' station, never a duplicate story-station alias. */
export function nearestSettlerStation(catalog: EconomyCatalog, point: Vec): StationSite {
  return worldNearestSettlerStation({}, catalog, point);
}

export function worldNearestSettlerStation(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  point: Vec,
): StationSite {
  return nearest(
    context,
    catalog,
    (radius, from) => worldStationsNear(context, catalog, 5, radius, from),
    point,
  );
}

/** The closest separate settlement outpost, measured from the accepted trip's station. */
export function nearestSettlement(
  layout: LayoutContext,
  catalog: EconomyCatalog,
  point: Vec,
): StationSite {
  return nearest(
    {},
    catalog,
    (radius, from) => settlementsNear(layout, catalog, radius, from),
    point,
  );
}

/** Where Pip waits beside a station: clear of its exclusion zone, on the dark beacon's side. */
export function pipPost(world: WorldContext, outpost: Vec, beacon: Vec): Vec {
  const delta = worldDelta(world, outpost, beacon);
  const reach =
    (ECONOMY.station.exclusionRadius + DESTINATION_EXCLUSION_RADIUS) / Math.hypot(delta.x, delta.y);
  return { x: outpost.x + delta.x * reach, y: outpost.y + delta.y * reach };
}

/**
 * Where Pip waits beside the settlement with the parts: level with it on screen, on the dark
 * beacon's side, so that he is in view from anywhere within Talk range of it.
 */
export function pipPartsPost(world: WorldContext, settlement: Vec, beacon: Vec): Vec {
  const delta = worldDelta(world, settlement, beacon);
  const side = ((delta.x >= delta.y ? 1 : -1) * PIP_PARTS_DISTANCE) / Math.SQRT2;
  return { x: settlement.x + side, y: settlement.y - side };
}
