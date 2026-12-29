import { partitionPoint } from "@andornaut/game-kit/runtime/arrays";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";

import { LANDMARK_NAME_FORMAT, LANDMARK_TUNING } from "../data/jobs.ts";
import type { LabelKey } from "../data/labels.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { flightDestinationSites } from "./destinationContext.ts";
import { galaxyLayout } from "./layout/index.ts";
import { type LandmarkSite, retainedLandmarkSites } from "./retainedLandmarks.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";
import { flightWorldContext, type LayoutContext, worldDistance } from "./world/index.ts";
export { landmarkTotal, landmarkWord, placeLandmarks } from "./layout/landmarks.ts";
export type { LandmarkSite } from "./retainedLandmarks.ts";

export const landmarkSites = (
  layout: LayoutContext,
  galaxy: GalaxyNumber,
): readonly LandmarkSite[] => galaxyLayout(layout, galaxy).landmarks();

/** Legacy landmarks remain available; only additions yield to retained story destinations. */
export function flightLandmarkSites(flight: FlightState): readonly LandmarkSite[] {
  const context = flightWorldContext(flight);
  const destinations = flightDestinationSites(flight);
  // The same destinations in the same places clear the same landmarks.
  const kept = flightSites.get(flight);
  if (
    kept?.galaxy === flight.galaxy &&
    kept.layoutSeed === context.layoutSeed &&
    kept.worldSide === context.worldSide &&
    kept.destinations.length === destinations.length &&
    kept.destinations.every(
      (at, index) => at.x === destinations[index]!.x && at.y === destinations[index]!.y,
    )
  ) {
    return kept.sites;
  }
  const retained = new Set(retainedLandmarkSites(context, flight.galaxy).map(({ id }) => id));
  const sites = landmarkSites(context, flight.galaxy).filter(
    (site) =>
      retained.has(site.id) ||
      destinations.every(
        (destination) =>
          worldDistance(context, destination, site) >= LANDMARK_TUNING.placeClearance,
      ),
  );
  flightSites.set(flight, {
    destinations: destinations.map(({ x, y }) => ({ x, y })),
    galaxy: flight.galaxy,
    layoutSeed: context.layoutSeed,
    sites,
    worldSide: context.worldSide,
  });
  return sites;
}

/** Each flight's landmark sites and the destination places that cleared them. */
const flightSites = new WeakMap<
  FlightState,
  {
    readonly destinations: readonly Vec[];
    readonly galaxy: GalaxyNumber;
    readonly layoutSeed: number | undefined;
    readonly sites: readonly LandmarkSite[];
    readonly worldSide: number | undefined;
  }
>();

/** Resolves authored names and the stable word qualifier of generated landmarks. */
export function landmarkLabel(label: (key: LabelKey) => string, site: LandmarkSite): string {
  const base = label(site.name);
  return site.nameWords === undefined
    ? base
    : LANDMARK_NAME_FORMAT.replace("{baseName}", base).replace("{landmarkWord}", site.nameWords);
}

/** A landmark by id in its galaxy, or undefined. */
export function landmarkById(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  id: string,
): LandmarkSite | undefined {
  return landmarkSites(layout, galaxy).find((site) => site.id === id);
}

interface IndexedLandmark {
  readonly order: number;
  readonly site: LandmarkSite;
}
const NEARBY_INDEXES = new WeakMap<readonly LandmarkSite[], readonly IndexedLandmark[]>();

/** Uncharted landmarks within range of a point, in canonical catalog order. */
export function unchartedNear(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "charted">,
  range: number,
  point: Vec,
): LandmarkSite[] {
  const catalog = landmarkSites(layout, galaxy);
  if (![range, point.x, point.y].every(Number.isFinite)) {
    return catalog.filter(
      (site) =>
        !progress.charted.includes(site.id) &&
        Math.hypot(site.x - point.x, site.y - point.y) <= range,
    );
  }
  const index = getOrInsertComputed(
    catalog,
    () =>
      catalog
        .map((site, order) => ({ order, site }))
        .sort((a, b) => a.site.x - b.site.x || a.order - b.order),
    NEARBY_INDEXES,
  );
  // The broad phase includes subtraction rounding; the exact distance test keeps its boundary.
  const padding = 2 * Number.EPSILON * (Math.abs(point.x) + Math.abs(range));
  const minimum = point.x - range - padding;
  const maximum = point.x + range + padding;
  const low = partitionPoint(({ site }) => site.x < minimum, index);
  const nearby: IndexedLandmark[] = [];
  for (let cursor = low; cursor < index.length && index[cursor]!.site.x <= maximum; cursor++) {
    const entry = index[cursor]!;
    const { site } = entry;
    if (
      !progress.charted.includes(site.id) &&
      Math.hypot(site.x - point.x, site.y - point.y) <= range
    ) {
      nearby.push(entry);
    }
  }
  return nearby.sort((a, b) => a.order - b.order).map(({ site }) => site);
}

/** Charts every uncharted landmark within charting range of Ada; returns the newly charted. */
export function chartLandmarks(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "charted">,
  player: Vec,
): string[] {
  const charted = unchartedNear(layout, galaxy, progress, LANDMARK_TUNING.chart, player).map(
    (site) => site.id,
  );
  progress.charted.push(...charted);
  return charted;
}

/** Whether an id names a landmark of the galaxy that some layout may hold. */
export function namesLandmark(galaxy: GalaxyNumber, id: string): boolean {
  const match = /^landmark:([1-6]):(0|[1-9]\d{0,2})$/u.exec(id);
  return (
    match !== null &&
    Number(match[1]) === galaxy &&
    Number(match[2]) < LANDMARK_TUNING.count.own.max
  );
}

/** Whether a saved id names one of the galaxy's landmarks in its layout. */
export function isLandmark(layout: LayoutContext, galaxy: GalaxyNumber, id: string): boolean {
  return landmarkSites(layout, galaxy).some((site) => site.id === id);
}

/** What the discovery lore follows: the name of a landmark without a qualifier word, else its kind. */
export const landmarkCue = ({ id, kind, name, nameWords }: LandmarkSite) => ({
  id,
  kind: "landmark" as const,
  ...(nameWords === undefined ? { name } : {}),
  symbol: kind,
});
