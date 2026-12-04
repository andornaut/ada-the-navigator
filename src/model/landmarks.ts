import { ECONOMY } from "../data/economy.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import {
  LANDMARK_NAME_FORMAT,
  LANDMARK_TUNING,
  LANDMARK_WORDS,
  type LandmarkGalaxy,
  landmarkKinds,
  landmarkNameKey,
} from "../data/jobs.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { flightDestinationSites } from "./destinationContext.ts";
import { dropRandom } from "./drops.ts";
import { worldOreFieldsNear } from "./oreFields.ts";
import { LANDMARK_SEEDS, type LandmarkSite, retainedLandmarkSites } from "./retainedLandmarks.ts";
import { settlementsNear, worldStationsNear } from "./stations/index.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";
export type { LandmarkSite } from "./retainedLandmarks.ts";

const sites = new Map<GalaxyNumber, readonly LandmarkSite[]>();

export function landmarkSites(galaxy: GalaxyNumber): readonly LandmarkSite[] {
  const cached = sites.get(galaxy);
  if (cached) {
    return cached;
  }
  const retained = retainedLandmarkSites(galaxy);
  const seed = LANDMARK_SEEDS[galaxy];
  if (seed === undefined) {
    return retained;
  }
  const placed = [...retained];
  const { attempts, count, placeClearance, radius, spacing } = LANDMARK_TUNING;
  // New placements draw evenly among the galaxy's five kinds (gameplay/quests.md "Landmarks").
  const own = landmarkKinds(galaxy as LandmarkGalaxy);
  const kinds = Array.from(
    { length: Math.max(0, count - placed.length) },
    (_, index) => own[index % own.length]!,
  );
  const kindRoll = dropRandom(seed, `expanded-landmark-kinds:${galaxy}`);
  for (let index = kinds.length - 1; index > 0; index--) {
    const swap = Math.floor(kindRoll() * (index + 1));
    [kinds[index], kinds[swap]] = [kinds[swap]!, kinds[index]!];
  }
  const next = dropRandom(seed, `expanded-landmarks:${galaxy}`);
  for (let attempt = 0; placed.length < count && attempt < attempts; attempt++) {
    const reach = Math.sqrt(next()) * radius;
    const angle = next() * Math.PI * 2;
    const at = { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    if (placed.some((site) => Math.hypot(site.x - at.x, site.y - at.y) < spacing)) {
      continue;
    }
    // The flight's wrapped station layout, so a landmark keeps its clearance from every station.
    if (worldStationsNear({ worldSide: GALAXY_SIDE }, ECONOMY, galaxy, placeClearance, at).length) {
      continue;
    }
    if (galaxy === 5 && settlementsNear(ECONOMY, placeClearance, at).length > 0) {
      continue;
    }
    if (worldOreFieldsNear({}, galaxy, ORE_FIELDS.diameter / 2 + placeClearance, at).length > 0) {
      continue;
    }
    const index = placed.length;
    const kind = kinds[index - retained.length]!;
    placed.push({
      ...at,
      id: `landmark:${galaxy}:${index}`,
      kind,
      name: landmarkNameKey(galaxy, kind, (index % 4) + 1),
    });
  }
  // The nth new landmark sharing a base name, by index over the full placement, takes the nth word.
  const ranks = new Map<string, number>();
  const named = placed.map((site, index) => {
    if (index < retained.length) {
      return site;
    }
    const rank = ranks.get(site.name) ?? 0;
    ranks.set(site.name, rank + 1);
    return { ...site, nameWords: landmarkWord(rank) };
  });
  sites.set(galaxy, named);
  return named;
}

/**
 * The qualifier for the `rank`th new landmark sharing a base name, counting from 0. Past the list,
 * which no galaxy's placement reaches, the word repeats after a leading word for each pass, which
 * keeps the first 2,550 ranks distinct.
 */
export function landmarkWord(rank: number): string {
  const words = LANDMARK_WORDS;
  const word = words[rank % words.length]!;
  const pass = Math.floor(rank / words.length);
  return pass === 0 ? word : `${words[(pass - 1) % words.length]!} ${word}`;
}

/** Legacy landmarks remain available; only additions yield to retained story destinations. */
export function flightLandmarkSites(flight: FlightState): readonly LandmarkSite[] {
  const context = flightWorldContext(flight);
  const destinations = flightDestinationSites(flight);
  const retained = new Set(retainedLandmarkSites(flight.galaxy).map(({ id }) => id));
  return landmarkSites(flight.galaxy).filter(
    (site) =>
      retained.has(site.id) ||
      destinations.every(
        (destination) =>
          worldDistance(context, destination, site) >= LANDMARK_TUNING.placeClearance,
      ),
  );
}

/** Resolves authored names and the stable word qualifier of generated landmarks. */
export function landmarkLabel(label: (key: string) => string, site: LandmarkSite): string {
  const base = label(site.name);
  return site.nameWords === undefined
    ? base
    : LANDMARK_NAME_FORMAT.replace("{baseName}", base).replace("{landmarkWord}", site.nameWords);
}

/** A landmark by id in its galaxy, or undefined. */
export function landmarkById(galaxy: GalaxyNumber, id: string): LandmarkSite | undefined {
  return landmarkSites(galaxy).find((site) => site.id === id);
}

interface IndexedLandmark {
  readonly order: number;
  readonly site: LandmarkSite;
}
const NEARBY_INDEXES = new WeakMap<readonly LandmarkSite[], readonly IndexedLandmark[]>();

/** Uncharted landmarks within range of a point, in canonical catalog order. */
export function unchartedNear(
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "charted">,
  range: number,
  point: Vec,
): LandmarkSite[] {
  const catalog = landmarkSites(galaxy);
  if (![range, point.x, point.y].every(Number.isFinite)) {
    return catalog.filter(
      (site) =>
        !progress.charted.includes(site.id) &&
        Math.hypot(site.x - point.x, site.y - point.y) <= range,
    );
  }
  let index = NEARBY_INDEXES.get(catalog);
  if (!index) {
    index = catalog
      .map((site, order) => ({ order, site }))
      .sort((a, b) => a.site.x - b.site.x || a.order - b.order);
    NEARBY_INDEXES.set(catalog, index);
  }
  // The broad phase includes subtraction rounding; the exact distance test keeps its boundary.
  const padding = 2 * Number.EPSILON * (Math.abs(point.x) + Math.abs(range));
  const minimum = point.x - range - padding;
  const maximum = point.x + range + padding;
  let low = 0;
  let high = index.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (index[middle]!.site.x < minimum) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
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
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "charted">,
  player: Vec,
): string[] {
  const charted = unchartedNear(galaxy, progress, LANDMARK_TUNING.chart, player).map(
    (site) => site.id,
  );
  progress.charted.push(...charted);
  return charted;
}

/** Whether a saved id names one of the galaxy's landmarks. */
export function isLandmark(galaxy: GalaxyNumber, id: string): boolean {
  return landmarkSites(galaxy).some((site) => site.id === id);
}
