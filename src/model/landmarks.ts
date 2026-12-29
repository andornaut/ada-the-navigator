import { partitionPoint } from "@andornaut/game-kit/runtime/arrays";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { shuffled } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../data/economy.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import {
  LANDMARK_NAME_FORMAT,
  LANDMARK_TUNING,
  LANDMARK_WORDS,
  type LandmarkGalaxy,
  type LandmarkKind,
  landmarkKinds,
  landmarkNameKey,
} from "../data/jobs.ts";
import { type LabelKey, labelKey } from "../data/labels.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { cellUnit } from "../lib/index.ts";
import { flightDestinationSites } from "./destinationContext.ts";
import { dropRandom } from "./drops.ts";
import { layoutCache, layoutKey } from "./layoutCache.ts";
import { worldOreFieldsNear } from "./oreFields.ts";
import {
  LANDMARK_SEEDS,
  landmarkSeed,
  type LandmarkSite,
  retainedLandmarkSites,
} from "./retainedLandmarks.ts";
import { retainedSettlementWithin, settlementsNear, worldStationsNear } from "./stations/index.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";
import { flightWorldContext, type LayoutContext, worldDistance } from "./world/index.ts";
export type { LandmarkSite } from "./retainedLandmarks.ts";

/** Sets the roll that draws a galaxy's landmark total apart from its other draws. */
const TOTAL_SALT = 0x16;

const sites = layoutCache<readonly LandmarkSite[]>();

export function landmarkSites(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
): readonly LandmarkSite[] {
  return sites(layoutKey(layout, galaxy), () =>
    placeLandmarks(layout, landmarkTotal(layout, galaxy), galaxy),
  );
}

/** A galaxy's landmarks, the retained ones included: a seeded draw from its layout's range. */
export function landmarkTotal(layout: LayoutContext, galaxy: GalaxyNumber): number {
  const seed = landmarkSeed(layout, galaxy);
  if (seed === undefined) {
    return 0;
  }
  const { max, min } = LANDMARK_TUNING.count[layout.layoutSeed === undefined ? "fixed" : "own"];
  return min + Math.floor(cellUnit(seed ^ TOTAL_SALT, 0, 0) * (max - min + 1));
}

/**
 * The kinds of the landmarks after the retained ones, drawn evenly among the galaxy's five
 * (gameplay/quests.md "Landmarks"). Each list has its own shuffle, so more landmarks leave the
 * first list as it is.
 */
function addedKinds(count: number, galaxy: LandmarkGalaxy, seed: number): LandmarkKind[] {
  const { firstKinds, retained } = LANDMARK_TUNING;
  const own = landmarkKinds(galaxy);
  const list = (stream: string, from: number, to: number) =>
    shuffled(
      dropRandom(seed, `${stream}:${galaxy}`),
      Array.from(
        { length: Math.max(0, to - from) },
        (_, index) => own[(from - retained.count + index) % own.length]!,
      ),
    );
  return [
    ...list("expanded-landmark-kinds", retained.count, Math.min(count, firstKinds)),
    ...list("later-landmark-kinds", firstKinds, count),
  ];
}

/** Places a galaxy's landmarks in index order; a higher count only adds to the end. */
export function placeLandmarks(
  { layoutSeed }: LayoutContext,
  count: number,
  galaxy: GalaxyNumber,
): readonly LandmarkSite[] {
  const layout = layoutSeed === undefined ? {} : { layoutSeed };
  const seed = landmarkSeed(layout, galaxy)!;
  const retained = retainedLandmarkSites(layout, galaxy);
  const placed = [...retained];
  const { attempts, placeClearance, radius, spacing, startDistance } = LANDMARK_TUNING;
  const kinds = addedKinds(count, galaxy as LandmarkGalaxy, LANDMARK_SEEDS[galaxy]!);
  const next = dropRandom(seed, `expanded-landmarks:${galaxy}`);
  for (let attempt = 0; placed.length < count && attempt < attempts; attempt++) {
    const reach = Math.sqrt(next()) * radius;
    const angle = next() * Math.PI * 2;
    const at = { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    if (
      reach < startDistance ||
      placed.some((site) => Math.hypot(site.x - at.x, site.y - at.y) < spacing)
    ) {
      continue;
    }
    // The flight's wrapped station layout, so a landmark keeps its clearance from every station.
    if (
      worldStationsNear({ ...layout, worldSide: GALAXY_SIDE }, ECONOMY, galaxy, placeClearance, at)
        .length
    ) {
      continue;
    }
    if (
      galaxy === 5 &&
      (layoutSeed === undefined
        ? settlementsNear(layout, ECONOMY, placeClearance, at).length > 0
        : retainedSettlementWithin(
            { layoutSeed, worldSide: GALAXY_SIDE },
            ECONOMY,
            placeClearance,
            at,
          ))
    ) {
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
      name: labelKey(landmarkNameKey(galaxy, kind, (index % 4) + 1)),
    });
  }
  // The nth new landmark sharing a base name, by index over the full placement, takes the nth word.
  const ranks = new Map<string, number>();
  return placed.map((site, index) => {
    if (index < retained.length) {
      return site;
    }
    const rank = ranks.get(site.name) ?? 0;
    ranks.set(site.name, rank + 1);
    return { ...site, nameWords: landmarkWord(rank) };
  });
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
