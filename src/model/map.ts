import { DESTINATIONS, type MapSymbol } from "../data/destinations.ts";
import type { EconomyCatalog } from "../data/economy.ts";
import type { JobType, LandmarkKind } from "../data/jobs.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import type { TaskCategory } from "../data/taskCategories.ts";
import type { GalaxyNumber } from "../data/types.ts";
import {
  type StationPlacementContext,
  worldStationById,
  worldStationsNear,
} from "./stations/index.ts";
import type { FlightState, Vec } from "./types.ts";
import { chunkCoordinates } from "./visited.ts";

// The pause menu's Map (gameplay/rules.md "Pause"): the current galaxy with Ada's position, the
// discovered destinations and stations, charted landmarks, the places the current quest steps
// reveal, the held station job's target (gameplay/quests.md), and how much of the galaxy is
// mapped, a known holodisk waypoint until its holodisk is recovered. Other undiscovered places
// never appear.

/**
 * The charted area: a circle of this many world units around the galaxy's origin, which holds its
 * destinations, the stations that count toward the percent and its landmarks. Stations beyond it
 * still show once discovered.
 */
export const CHARTING_RADIUS = 25000;

export const CHARTING_ORIGIN: Readonly<Vec> = { x: 0, y: 0 };

/** A chunk's id, "x,y" in chunk coordinates (flight chunks), from a world point in it. */
export function chunkId(chunkSize: number, point: Vec): string {
  return `${Math.floor(point.x / chunkSize)},${Math.floor(point.y / chunkSize)}`;
}

/** Whether a chunk's centre lies in the charting disc: the explored record keeps only these. */
export function chartedChunk(chunkSize: number, chunk: Vec): boolean {
  return withinChartingRadius({
    x: (chunk.x + 0.5) * chunkSize,
    y: (chunk.y + 0.5) * chunkSize,
  });
}

const chunkCounts = new Map<number, number>();
/**
 * The charting disc's chunk count, the explored record's bound: 7500 ids at the 512 chunk size,
 * at most 7 characters each, so at most about 75 KB of save per galaxy.
 */
export function chartingChunks(chunkSize: number): number {
  const known = chunkCounts.get(chunkSize);
  if (known !== undefined) {
    return known;
  }
  const reach = Math.ceil(CHARTING_RADIUS / chunkSize);
  let count = 0;
  for (let x = -reach - 1; x <= reach; x++) {
    for (let y = -reach - 1; y <= reach; y++) {
      count += chartedChunk(chunkSize, { x, y }) ? 1 : 0;
    }
  }
  chunkCounts.set(chunkSize, count);
  return count;
}

/**
 * Adds the chunk holding point to a galaxy's explored record (GalaxyProgress.explored) when the
 * chunk lies in the charting disc and is new to it.
 */
export function recordExplored(chunkSize: number, explored: string[], point: Vec): void {
  const id = chunkId(chunkSize, point);
  const chunk = chunkCoordinates(id);
  if (chunk && chartedChunk(chunkSize, chunk) && !explored.includes(id)) {
    explored.push(id);
  }
}

// Each explored record's chunk centres, kept while the record only grows (recordExplored), so
// the Map, built every frame, decodes each id once.
const centres = new WeakMap<
  readonly string[],
  { chunkSize: number; list: readonly Vec[]; size: number }
>();
function exploredCentres(chunkSize: number, explored: readonly string[]): readonly Vec[] {
  const known = centres.get(explored);
  if (known && known.size === explored.length && known.chunkSize === chunkSize) {
    return known.list;
  }
  const list = explored.flatMap((id) => {
    const chunk = chunkCoordinates(id);
    return chunk ? [{ x: (chunk.x + 0.5) * chunkSize, y: (chunk.y + 0.5) * chunkSize }] : [];
  });
  centres.set(explored, { chunkSize, list, size: explored.length });
  return list;
}

/** A saved explored record: distinct chunk ids, each in the charting disc, so within its bound. */
export function validExplored(chunkSize: number, value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length > chartingChunks(chunkSize)) {
    return false;
  }
  return (
    new Set(value).size === value.length &&
    value.every((id) => {
      const chunk = typeof id === "string" ? chunkCoordinates(id) : null;
      return chunk !== null && chartedChunk(chunkSize, chunk);
    })
  );
}

/** A charted landmark, as the landmark model reports it. */
export interface MapLandmark {
  readonly id: string;
  readonly kind: LandmarkKind;
  readonly label: string;
  readonly x: number;
  readonly y: number;
}

/** The galaxy's landmarks: those Ada has charted, and how many the charted area holds. */
export interface LandmarkChart {
  /** The subset inside the charting circle; omitted by legacy callers. */
  readonly surveyTotal?: number;
  readonly charted: readonly MapLandmark[];
  readonly total: number;
}

/** No landmarks yet: the slot the landmark model fills. */
export const NO_LANDMARKS: LandmarkChart = { charted: [], total: 0 };

export type MapPlaceKind =
  "destination" | "holodisk" | "hostileStation" | "job" | "landmark" | "station";

/** A story destination's symbol: the Map kind its data declares (data/destinations.ts). */
function destinationSymbol(id: string): MapSymbol {
  return DESTINATIONS[id]?.mapKind ?? "destination";
}

/** The place panel's type line kinds (gameplay/player-copy.md "Map place panel"). */
export type MapPlaceType =
  "beacon" | "holodisk" | "nebula" | "outpost" | "station" | "story" | "wreck";

const PLACE_TYPES: Readonly<Record<MapSymbol, MapPlaceType | null>> = {
  beacon: "beacon",
  destination: "story",
  growers: "outpost",
  holodisk: "holodisk",
  hostileStation: "station",
  job: null,
  nebula: "nebula",
  salvagers: "outpost",
  station: "station",
  workshop: "outpost",
  wreck: "wreck",
};

/** A place's type line kind; a held job's own spot has none. */
export function placeType(place: Pick<MapPlace, "symbol">): MapPlaceType | null {
  return PLACE_TYPES[place.symbol];
}

export type HostileStationMapStatus = "present" | "disabled" | "removed" | "unresolved";

/** A place the map shows. Named places offer Travel here. */
export interface MapPlace {
  readonly hostileStationStatus?: HostileStationMapStatus;
  readonly id: string;
  /** Whether it is the held job's target. */
  readonly job: boolean;
  /** A held job's own spot's job type, whose glyph its chip shows; an activity's has none. */
  readonly jobType?: JobType;
  readonly kind: MapPlaceKind;
  readonly label: string;
  /** Whether it is the current objective's destination. */
  readonly objective: boolean;
  readonly optionalEncounter?: true;
  readonly pendingJobLead?: true;
  readonly questLinks?: readonly { readonly id: string; readonly label: string }[];
  readonly symbol: MapSymbol;
  readonly taskCategory?: TaskCategory;
  readonly travel: boolean;
  readonly x: number;
  readonly y: number;
}

/** Model-composed geographic rows before the map assigns travel. They confer no station services. */
export interface KnownHostileStationMapPlace extends MapPlace {
  readonly hostileStationStatus: HostileStationMapStatus;
  readonly job: false;
  readonly kind: "hostileStation";
  readonly objective: false;
  readonly symbol: "hostileStation";
  readonly travel: false;
}

/**
 * One of the Quests modal's lines (gameplay/rules.md "Pause"), in its order: the story objective,
 * or the chapter's story complete; then the held job's objective (shown as "Job: {objective}"),
 * or, with no job held and a station discovered, the job boards' hint. A story or job line is tied
 * to its target, the id of the target's chip once mapped, else null.
 */
export interface QuestRequirement {
  readonly label: string;
  readonly checked?: boolean;
  readonly count?: string;
}

export interface QuestDetails {
  readonly requirements?: readonly QuestRequirement[];
  readonly destination?: string | null;
  readonly description?: string;
  readonly nextStep?: string;
  readonly progress?: string;
  readonly outcome?: string;
  readonly source?: string | null;
  readonly reward?: string;
}

export type QuestLine =
  | (QuestDetails & {
      readonly kind: "job" | "story";
      readonly target: string | null;
      readonly text: string;
    })
  | { readonly kind: "jobBoards" | "storyComplete" };

export interface LocalMap {
  /** Omitted for a legacy flight; explicit side selects periodic map geometry. */
  readonly worldSide?: number;
  /**
   * Where Ada has explored, for the fog: the centre of each chunk in the galaxy's explored record.
   * An empty record draws no fog.
   */
  readonly explored: readonly Vec[];
  /** Ada's facing, which her arrow points along. */
  readonly facing: Vec;
  /** Whole percent of the charted area's places discovered or charted, rounded down. */
  readonly mapped: number;
  readonly places: readonly MapPlace[];
  readonly player: Vec;
  /** The Quests modal's lines; empty with nothing to do. */
  readonly quests: readonly QuestLine[];
  /** A held hunt's search area: its centre, the hunt's own spot, and its world radius. */
  readonly searchArea: (Vec & { readonly radius: number }) | null;
}

/** A place a current quest step names, shown before Ada discovers it. */
export interface RevealedMapPlace extends Vec {
  readonly id: string;
  readonly kind: "destination" | "landmark" | "station";
  readonly label: string;
  readonly symbol: MapSymbol;
}

export interface MapContext extends StationPlacementContext {
  readonly knownHostileStationPlaces?: readonly KnownHostileStationMapPlace[];
  /** Known procedural POIs, separate from the bounded authored survey and its credit. */
  readonly chartedPois?: readonly MapLandmark[];
  /** Taken from the active flight topology, never inferred from the current build. */
  readonly worldSide?: number;
  readonly catalog: EconomyCatalog;
  /** World units per chunk, whose visited centres are the explored record. */
  readonly chunkSize: number;
  /** The galaxy's story destinations, every one of which counts toward the percent. */
  readonly destinations: readonly string[];
  /** The galaxy's explored record across flights: chunk ids (GalaxyProgress.explored). */
  readonly explored: readonly string[];
  readonly flight: Pick<FlightState, "facing" | "objects" | "player" | "galaxy">;
  /** The revealed Whirlpool story waypoint until the holodisk is recovered, or null. */
  readonly holodisk: Vec | null;
  /** An authored chapter waypoint, with the same non-Travel marker as a holodisk. */
  readonly chapterWaypoint?: Vec & {
    readonly id: string;
    readonly label: string;
    readonly objective?: boolean;
    readonly optionalEncounter?: true;
    readonly symbol?: MapSymbol;
  };
  /**
   * The held job's target, with the job's title: it marks the place there, or shows as its own
   * spot when no shown place is there. It never counts toward the percent.
   */
  readonly job:
    | (Vec & {
        readonly area: number | null;
        readonly id: string;
        readonly label: string;
        readonly type: JobType | null;
      })
    | null;
  /** Each discovered destination's, station's and the holodisk waypoint's label, by id. */
  readonly label: (id: string, kind: "destination" | "holodisk" | "station") => string;
  readonly landmarks: LandmarkChart;
  /** The current objective's destination, shown once it is mapped. */
  readonly objective: string | null;
  readonly progress: {
    readonly known: readonly string[];
    readonly stations: readonly string[];
  };
  /**
   * Places the current quest steps reveal before their discovery (gameplay/quests.md "Marker
   * eligibility"), each at its place with its real icon. They never count toward the percent.
   */
  readonly revealed?: readonly RevealedMapPlace[];
  /**
   * The quests to list: the story objective's text (or empty), whether the chapter is resolved,
   * and the held job's objective, or null without one.
   */
  readonly quests: {
    readonly jobDetails?: QuestDetails;
    readonly storyDetails?: QuestDetails;
    readonly job: string | null;
    readonly story: string;
    readonly storyComplete: boolean;
  };
}

/**
 * Story characters waiting at a station, such as Cartwheel's miner and visitors, are not map
 * places: the station stands for them, including as the objective's place.
 */
export function stationForMapDestination(galaxy: GalaxyNumber, id: string): string | null {
  return galaxy === CARTWHEEL_STORY_SHIPS.galaxy &&
    Object.hasOwn(CARTWHEEL_STORY_SHIPS.destinations, id)
    ? CARTWHEEL_STORY_SHIPS.station
    : null;
}

/** Select a rehydratable destination or a travelable map place without paging either one. */
export function selectMapTravelTarget(
  context: {
    readonly galaxy: GalaxyNumber;
    readonly hasStationSite: (id: string) => boolean;
    readonly map: () => LocalMap | null;
    readonly progress: MapContext["progress"];
  },
  id: string,
): { readonly station: boolean; readonly place: MapPlace | undefined } | null {
  const { galaxy, progress } = context;
  const station = progress.stations.includes(id) && context.hasStationSite(id);
  // Needle's disk is a waypoint here. Travel must not materialize it as an ordinary destination.
  const destination =
    progress.known.includes(id) &&
    stationForMapDestination(galaxy, id) === null &&
    !(galaxy === 4 && id === "holodisk");
  const place =
    station || destination ? undefined : context.map()?.places.find((p) => p.id === id && p.travel);
  return station || destination || place ? { place, station } : null;
}

export const withinChartingRadius = (point: Vec) =>
  Math.hypot(point.x - CHARTING_ORIGIN.x, point.y - CHARTING_ORIGIN.y) <= CHARTING_RADIUS;

/** The galaxy's map from what Ada has discovered and charted, and nothing else. */
export function localMap(context: MapContext): LocalMap {
  const { catalog, flight, landmarks, objective, progress } = context;
  const galaxy = flight.galaxy as GalaxyNumber;
  const mapped = (id: string) => stationForMapDestination(galaxy, id) === null;
  const objectivePlace =
    objective === null ? null : (stationForMapDestination(galaxy, objective) ?? objective);
  type Place = Omit<MapPlace, "travel">;
  const destinations = progress.known.filter(mapped).flatMap((id): Place[] => {
    const object = flight.objects.find((entry) => entry.kind === "destination" && entry.id === id);
    return object
      ? [
          {
            id,
            job: false,
            kind: "destination",
            label: context.label(id, "destination"),
            objective: id === objectivePlace,
            symbol: destinationSymbol(id),
            x: object.x,
            y: object.y,
          },
        ]
      : [];
  });
  const stations = progress.stations.flatMap((id): Place[] => {
    const site = worldStationById(context, catalog, galaxy, id);
    return site
      ? [
          {
            id,
            job: false,
            kind: "station",
            label: context.label(id, "station"),
            objective: id === objectivePlace,
            symbol: "station",
            x: site.x,
            y: site.y,
          },
        ]
      : [];
  });
  const charted: Place[] = landmarks.charted.map(({ id, kind, label, x, y }) => ({
    id,
    job: false,
    kind: "landmark",
    label,
    objective: false,
    symbol: kind,
    x,
    y,
  }));
  const found =
    context.destinations.filter((id) => mapped(id) && progress.known.includes(id)).length +
    stations.filter(withinChartingRadius).length +
    charted.filter(withinChartingRadius).length;
  const total =
    context.destinations.filter(mapped).length +
    worldStationsNear(context, catalog, galaxy, CHARTING_RADIUS, CHARTING_ORIGIN).length +
    (landmarks.surveyTotal ?? landmarks.total);
  const waypoint: Place[] = context.holodisk
    ? [
        {
          id: "holodisk",
          job: false,
          kind: "holodisk",
          label: context.label("holodisk", "holodisk"),
          objective: true,
          symbol: "holodisk",
          x: context.holodisk.x,
          y: context.holodisk.y,
        },
      ]
    : [];
  if (context.chapterWaypoint) {
    const { id, label, optionalEncounter, x, y } = context.chapterWaypoint;
    waypoint.push({
      id,
      job: false,
      kind: "destination",
      label,
      objective: context.chapterWaypoint.objective ?? true,
      ...(optionalEncounter ? { optionalEncounter } : {}),
      symbol: context.chapterWaypoint.symbol ?? "holodisk",
      x,
      y,
    });
  }
  const places = [...destinations, ...stations, ...charted, ...waypoint];
  const present = new Set(places.map(({ id }) => id));
  for (const { id, kind, label, x, y } of context.chartedPois ?? []) {
    if (present.has(id)) {
      continue;
    }
    present.add(id);
    places.push({
      id,
      job: false,
      kind: "landmark",
      label,
      objective: false,
      symbol: kind,
      x,
      y,
    });
  }
  for (const place of context.knownHostileStationPlaces ?? []) {
    if (!present.has(place.id)) {
      present.add(place.id);
      places.push(place);
    }
  }
  for (const { id, kind, label, symbol, x, y } of context.revealed ?? []) {
    if (!present.has(id)) {
      present.add(id);
      places.push({ id, job: false, kind, label, objective: id === objectivePlace, symbol, x, y });
    }
  }
  const { job } = context;
  const marked = places.map((entry) => (entry.id === job?.id ? { ...entry, job: true } : entry));
  const spot: Place[] =
    job && !places.some((entry) => entry.id === job.id)
      ? [
          {
            id: job.id,
            job: true,
            ...(job.type ? { jobType: job.type } : {}),
            kind: "job",
            label: job.label,
            objective: false,
            symbol: "job",
            x: job.x,
            y: job.y,
          },
        ]
      : [];
  const { chunkSize } = context;
  const shown = [...marked, ...spot].map((place) => ({
    ...place,
    travel: place.label.trim().length > 0,
  }));
  const target = (tied: (place: MapPlace) => boolean) => shown.find(tied)?.id ?? null;
  const { quests } = context;
  const story: QuestLine[] = quests.storyComplete
    ? [{ kind: "storyComplete" }]
    : quests.story
      ? [
          {
            ...quests.storyDetails,
            kind: "story",
            target: target((place) => place.objective),
            text: quests.story,
          },
        ]
      : [];
  const jobLine: QuestLine[] =
    quests.job !== null
      ? [
          {
            ...quests.jobDetails,
            kind: "job",
            target: target((place) => place.job),
            text: quests.job,
          },
        ]
      : progress.stations.length > 0
        ? [{ kind: "jobBoards" }]
        : [];
  return {
    ...(context.worldSide === undefined ? {} : { worldSide: context.worldSide }),
    explored: exploredCentres(chunkSize, context.explored),
    facing: { x: flight.facing.x, y: flight.facing.y },
    mapped: total > 0 ? Math.floor((100 * Math.min(found, total)) / total) : 0,
    places: shown,
    player: { x: flight.player.x, y: flight.player.y },
    quests: [...story, ...jobLine],
    searchArea: job?.area ? { radius: job.area, x: job.x, y: job.y } : null,
  };
}
