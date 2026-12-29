import { isNonnegative } from "@andornaut/game-kit/runtime/json";
import { randomPick, randomStream, weightedPick } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { JOB_TYPES, type JobType, type SharedLandmarkKind } from "../data/jobs.ts";
import type { LabelKey } from "../data/labels.ts";
import { PROCEDURAL_POI_NAMES, PROCEDURAL_POIS as T } from "../data/proceduralPois.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { cellUnit } from "../lib/index.ts";
import { landmarkSites } from "./landmarks.ts";
import { layoutCache, layoutKey } from "./layoutCache.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { worldStationsNear } from "./stations/index.ts";
import {
  type LayoutContext,
  periodicWorldGrid,
  worldCell,
  worldCellChance,
  worldCellKey,
  worldCellOrigin,
  worldCellsNear,
  type WorldGrid,
  wrappedDistanceSquared,
  wrapPoint,
} from "./world/index.ts";

interface ProceduralPoiContext extends LayoutContext {
  /** Absent for legacy flights. Callers extract this only from explicit torus metadata. */
  readonly worldSide?: number;
  /** Existing story/station clearance policy, evaluated on a canonical candidate point. */
  readonly isProtected?: (point: Vec, clearance: number) => boolean;
  readonly protectedPlaces?: readonly (Vec & { readonly radius?: number })[];
  /** Legal mechanic profiles, not temporary heavy-admission or occupied-task-slot status. */
  readonly opportunityEligibility?: ProceduralPoiOpportunityEligibility;
}
export interface ProceduralPoiOpportunityEligibility {
  readonly region?: "near" | "far";
  readonly none: boolean;
  readonly salvage: boolean;
  /** Existing templates with an eligible offer, supplied by the canonical job owner. */
  readonly jobTemplates?: readonly JobType[];
}
type ProceduralPoiOpportunity =
  | { readonly kind: "none" }
  | { readonly kind: "salvage"; readonly profile: "disabledFrigate" }
  | {
      readonly kind: "job";
      readonly profile: "existingJobs";
      readonly templates: readonly JobType[];
    };
export interface ProceduralPoi extends Vec {
  readonly id: string;
  readonly kind: SharedLandmarkKind;
  /** An existing generic player-string key; never an authored landmark's name. */
  readonly name: LabelKey;
  readonly opportunity: ProceduralPoiOpportunity;
}

function opportunity(
  context: ProceduralPoiContext,
  galaxy: GalaxyNumber,
  seed: number,
  id: string,
): ProceduralPoiOpportunity | undefined {
  const eligibility = context.opportunityEligibility;
  const templates = JOB_TYPES.filter((type) => eligibility?.jobTemplates?.includes(type));
  const eligible = (eligibility?.region === "far" ? T.outerOpportunities : T.opportunities).filter(
    (entry) =>
      entry.kind === "job" ? templates.length > 0 : !eligibility || eligibility[entry.kind],
  );
  const total = eligible.reduce((sum, entry) => sum + entry.weight, 0);
  if (!total) {
    return undefined;
  }
  // This independent stream never consumes or changes placement or visual-kind draws.
  const selected = weightedPick(
    randomStream(seed, `procedural-poi-opportunity:${galaxy}:${id}`),
    eligible,
    eligible.map((entry) => entry.weight),
  );
  switch (selected.kind) {
    case "none":
      return { kind: "none" };
    case "salvage":
      return { kind: "salvage", profile: "disabledFrigate" };
    case "job":
      return { kind: "job", profile: "existingJobs", templates };
    default:
      return undefined;
  }
}

function inputs(galaxy: GalaxyNumber, seed: number): void {
  if (!GALAXY_NUMBERS.includes(galaxy)) {
    throw new RangeError("Unknown POI galaxy");
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError("POI seed must be an unsigned galaxy seed");
  }
}

/** A cell's site before anything that depends on the moment hides it or picks its opportunity. */
type SeededSite = Vec & { readonly kind: SharedLandmarkKind };

/** Sets the roll that draws a galaxy's site total apart from its other draws. */
const TOTAL_SALT = 0x90b1;

/** The unnamed sites of a galaxy with its own layout: a seeded draw from the range. */
export function proceduralPoiTotal(seed: number): number {
  const { max, min } = T.perGalaxy;
  return min + Math.floor(cellUnit(seed ^ TOTAL_SALT, 0, 0) * (max - min + 1));
}

const layouts = layoutCache<ReadonlyMap<string, SeededSite>>();

/** The next seeded point in a cell; the inset keeps the spacing between adjoining cells' sites. */
function cellPoint(grid: WorldGrid, next: () => number, worldSide: number, cell: Vec): Vec {
  const origin = worldCellOrigin(grid, cell);
  const jitter = Math.max(0, (grid.pitch - T.spacing) / 2);
  return wrapPoint(worldSide, {
    x: origin.x + grid.pitch / 2 + (next() * 2 - 1) * jitter,
    y: origin.y + grid.pitch / 2 + (next() * 2 - 1) * jitter,
  });
}

/**
 * The sites of a galaxy's own layout by cell key. Each cell rolls once and seeks a point clear of
 * the layout's landmarks and stations; the lowest rolls among the cells that find one fill the
 * drawn total.
 */
function layoutSites(
  context: LayoutContext & { readonly worldSide: number },
  galaxy: GalaxyNumber,
  seed: number,
): ReadonlyMap<string, SeededSite> {
  const { worldSide } = context;
  const grid = periodicWorldGrid(context, T.cellSize);
  const landmarks = landmarkSites(context, galaxy);
  const stationReach = T.placeClearance + ECONOMY.station.exclusionRadius;
  const clear = (point: Vec) =>
    landmarks.every((site) => wrappedDistanceSquared(worldSide, point, site) >= T.spacing ** 2) &&
    worldStationsNear(context, ECONOMY, galaxy, stationReach, point).length === 0;
  const found: { readonly key: string; readonly roll: number; readonly site: SeededSite }[] = [];
  // Half the side covers every cell of the wrapped square along each axis.
  for (const cell of worldCellsNear(grid, worldSide / 2, { x: 0, y: 0 })) {
    const key = worldCellKey(grid, cell);
    const next = randomStream(seed, `procedural-poi:${galaxy}:${key}:0`);
    const roll = next();
    for (let attempt = 0; attempt < T.attempts; attempt++) {
      const point = cellPoint(grid, next, worldSide, cell);
      if (clear(point)) {
        found.push({ key, roll, site: { ...point, kind: randomPick(next, T.kinds) } });
        break;
      }
    }
  }
  found.sort((a, b) => a.roll - b.roll || a.key.localeCompare(b.key));
  return new Map(
    found.slice(0, proceduralPoiTotal(seed)).map(({ key, site }) => [key, site] as const),
  );
}

/** The site a cell of the fixed layout holds: its own chance decides, and the retained landmarks. */
function fixedSite(
  context: ProceduralPoiContext & { readonly worldSide: number },
  galaxy: GalaxyNumber,
  seed: number,
  grid: WorldGrid,
  cell: Vec,
): SeededSite | undefined {
  const { worldSide } = context;
  const next = randomStream(seed, `procedural-poi:${galaxy}:${worldCellKey(grid, cell)}:0`);
  if (next() >= worldCellChance(grid, T.density * T.cellSize ** 2)) {
    return undefined;
  }
  const point = cellPoint(grid, next, worldSide, cell);
  const kind = randomPick(next, T.kinds);
  return retainedLandmarkSites(context, galaxy).some(
    (site) => wrappedDistanceSquared(worldSide, point, site) < T.spacing ** 2,
  )
    ? undefined
    : { ...point, kind };
}

function candidate(
  context: ProceduralPoiContext,
  galaxy: GalaxyNumber,
  seed: number,
  grid: WorldGrid,
  rawCell: Vec,
): ProceduralPoi | undefined {
  const cell = worldCell(grid, rawCell);
  const key = worldCellKey(grid, cell);
  const chart = { ...context, worldSide: context.worldSide! };
  const site =
    context.layoutSeed === undefined
      ? fixedSite(chart, galaxy, seed, grid, cell)
      : layouts(layoutKey(context, galaxy), () => layoutSites(chart, galaxy, seed)).get(key);
  if (!site) {
    return undefined;
  }
  const point = { x: site.x, y: site.y };
  if (
    context.protectedPlaces?.some(
      (place) =>
        wrappedDistanceSquared(context.worldSide!, point, place) <
        (T.placeClearance + (place.radius ?? 0)) ** 2,
    ) ||
    context.isProtected?.(point, T.placeClearance)
  ) {
    return undefined;
  }
  const id = `poi:${galaxy}:${key}:0`;
  const intent = opportunity(context, galaxy, seed, id);
  if (!intent) {
    return undefined;
  }
  return { ...site, id, name: PROCEDURAL_POI_NAMES[site.kind], opportunity: intent };
}

function queryCenter(worldSide: number, range: number, point: Vec): Vec {
  if (!isNonnegative(range) || range > T.maxQueryRadius) {
    throw new RangeError("POI query exceeds the local radius budget");
  }
  return wrapPoint(worldSide, point);
}

function sitesNear(
  worldSide: number,
  grid: WorldGrid,
  center: Vec,
  range: number,
  read: (cell: Vec) => ProceduralPoi | undefined,
): readonly ProceduralPoi[] {
  const sites = new Map<string, ProceduralPoi>();
  // Cover entire cell footprints even when the shared grid query samples only their origins.
  for (const cell of worldCellsNear(grid, range + grid.pitch * Math.SQRT2, center)) {
    const site = read(cell);
    if (site && wrappedDistanceSquared(worldSide, center, site) <= range ** 2) {
      sites.set(site.id, site);
    }
  }
  return [...sites.values()].sort(
    (a, b) =>
      wrappedDistanceSquared(worldSide, center, a) - wrappedDistanceSquared(worldSide, center, b) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * A bounded local query with canonical identities and coordinates. The seed is the stable galaxy
 * seed; a flight seed, query image, visit count or wrap count must not replace it.
 */
export function proceduralPoisNear(
  context: ProceduralPoiContext,
  galaxy: GalaxyNumber,
  seed: number,
  range: number,
  point: Vec,
): readonly ProceduralPoi[] {
  const worldSide = context.worldSide;
  if (worldSide === undefined) {
    return [];
  }
  inputs(galaxy, seed);
  const center = queryCenter(worldSide, range, point);
  const grid = periodicWorldGrid(context, T.cellSize);
  return sitesNear(worldSide, grid, center, range, (cell) =>
    candidate(context, galaxy, seed, grid, cell),
  );
}

// Keep enough recent cells for the overlapping windows used by ambient chunk planning. Discard
// the cache when geography changes and evict the oldest entry when it reaches this bound.
const SPAWN_CANDIDATE_LIMIT = 256;
let spawnSalvage:
  | {
      readonly candidates: Map<string, ProceduralPoi | null>;
      readonly galaxy: GalaxyNumber;
      readonly grid: WorldGrid;
      readonly layoutSeed: number | undefined;
      readonly seed: number;
      readonly worldSide: number;
    }
  | undefined;

/** Reuse ambient candidates only when no caller-owned protection participates. */
export function spawnSalvagePoisNear(
  context: ProceduralPoiContext,
  galaxy: GalaxyNumber,
  seed: number,
  range: number,
  point: Vec,
): readonly Vec[] {
  const query = {
    ...context,
    opportunityEligibility: { jobTemplates: [], none: true, salvage: true },
  };
  const { worldSide } = query;
  if (worldSide === undefined) {
    return [];
  }
  if (query.isProtected || query.protectedPlaces) {
    return proceduralPoisNear(query, galaxy, seed, range, point)
      .filter((site) => site.opportunity.kind === "salvage")
      .map(({ x, y }) => ({ x, y }));
  }
  inputs(galaxy, seed);
  const center = queryCenter(worldSide, range, point);
  if (
    spawnSalvage?.worldSide !== worldSide ||
    spawnSalvage.layoutSeed !== query.layoutSeed ||
    spawnSalvage.galaxy !== galaxy ||
    spawnSalvage.seed !== seed
  ) {
    spawnSalvage = {
      candidates: new Map(),
      galaxy,
      grid: periodicWorldGrid({ worldSide }, T.cellSize),
      layoutSeed: query.layoutSeed,
      seed,
      worldSide,
    };
  }
  const { candidates, grid } = spawnSalvage;
  return sitesNear(worldSide, grid, center, range, (cell) => {
    // worldCellsNear yields canonical cells. Null also memoizes empty and non-salvage cells.
    const key = `${cell.x},${cell.y}`;
    let site = candidates.get(key);
    if (site === undefined) {
      const found = candidate(query, galaxy, seed, grid, cell);
      site = found?.opportunity.kind === "salvage" ? found : null;
      if (candidates.size >= SPAWN_CANDIDATE_LIMIT) {
        candidates.delete(candidates.keys().next().value!);
      }
      candidates.set(key, site);
    }
    return site ?? undefined;
  }).map(({ x, y }) => ({ x, y }));
}

/** A direct identity lookup never scans or materializes the galaxy's population. */
export function proceduralPoiById(
  context: ProceduralPoiContext,
  galaxy: GalaxyNumber,
  seed: number,
  id: string,
): ProceduralPoi | undefined {
  if (context.worldSide === undefined) {
    return undefined;
  }
  inputs(galaxy, seed);
  const match = /^poi:([1-6]):(-?(?:0|[1-9]\d*)),(-?(?:0|[1-9]\d*)):0$/.exec(id);
  if (!match || Number(match[1]) !== galaxy) {
    return undefined;
  }
  const cell = { x: Number(match[2]), y: Number(match[3]) };
  if (!Number.isSafeInteger(cell.x) || !Number.isSafeInteger(cell.y)) {
    return undefined;
  }
  const grid = periodicWorldGrid(context, T.cellSize);
  if (worldCellKey(grid, cell) !== `${match[2]},${match[3]}`) {
    return undefined;
  }
  return candidate(context, galaxy, seed, grid, cell);
}

/** Charted map data is supplied separately from survey landmarks and never grants discovery credit. */
export function chartedProceduralPois(
  context: ProceduralPoiContext,
  galaxy: GalaxyNumber,
  seed: number,
  knownIds: ReadonlySet<string>,
  range: number,
  point: Vec,
): readonly ProceduralPoi[] {
  return proceduralPoisNear(context, galaxy, seed, range, point).filter((site) =>
    knownIds.has(site.id),
  );
}
