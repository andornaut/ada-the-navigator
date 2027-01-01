import { DESTINATIONS, type MapSymbol } from "../data/destinations.ts";
import type { DialogueText } from "../data/dialogueText.ts";
import type { JobType, LandmarkKind } from "../data/jobs.ts";
import { SCREEN } from "../data/screen.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import type { TaskCategory } from "../data/taskCategories.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import type { Current } from "./currents.ts";
import {
  CHARTING_RADIUS,
  exploredCells,
  exploredPercent,
  insideExplored,
  knownPlacesRadius,
  surelyExplored,
} from "./explored.ts";
import type { StationPlacementContext } from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { type WorldContext, worldDelta } from "./world/index.ts";

// The pause menu's Map (gameplay/rules.md "Pause"): the current galaxy with Ada's position, the
// explored area and every station, destination and landmark inside it, the places the current
// quest steps reveal, the held station job's target (gameplay/quests.md), a known holodisk
// waypoint until its holodisk is recovered, and how much of the charting circle is explored.
// No other place appears.

export { CHARTING_RADIUS };

export const CHARTING_ORIGIN: Readonly<Vec> = { x: 0, y: 0 };

/** A station in Ada's normal ship-centred flight rectangle can be reached by flying. */
export function mapTravelTooClose(world: WorldContext, player: Vec, station: Vec): boolean {
  const { x, y } = worldDelta(world, player, station);
  return Math.abs(x) <= SCREEN.width / 2 && Math.abs(y) <= SCREEN.height / 2;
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
export function destinationSymbol(id: string): MapSymbol {
  return DESTINATIONS[id]?.mapKind ?? "destination";
}

/**
 * The place panel's type line kinds (gameplay/player-copy.md "Map place panel"): every landmark
 * kind names itself.
 */
export type MapPlaceType = LandmarkKind | "holodisk" | "outpost" | "station" | "story";

const PLACE_TYPES: Readonly<Record<MapSymbol, MapPlaceType | null>> = {
  beacon: "beacon",
  crystalWeb: "crystalWeb",
  destination: "story",
  echoShell: "echoShell",
  eddy: "eddy",
  geode: "geode",
  ghostLight: "ghostLight",
  growers: "outpost",
  holodisk: "holodisk",
  hostileStation: "station",
  iceComet: "iceComet",
  job: null,
  miningHub: "station",
  nebula: "nebula",
  oldGate: "oldGate",
  person: "story",
  rogueMoon: "rogueMoon",
  salvagers: "outpost",
  seedCloud: "seedCloud",
  ship: "story",
  spentMine: "spentMine",
  starNursery: "starNursery",
  station: "station",
  sunstone: "sunstone",
  workshop: "outpost",
  wreck: "wreck",
};

/** A place's type line kind; a held job's own spot has none. */
export function placeType(place: Pick<MapPlace, "symbol">): MapPlaceType | null {
  return PLACE_TYPES[place.symbol];
}

export type HostileStationMapStatus = "present" | "disabled" | "removed" | "unresolved";

/**
 * The tracked item's kind, whose face fills the tracked indicator on the tracked Local Map point
 * (art/map.md "Symbols"): a task tint's kind, or a manual point with no known task.
 */
export type MapTrackFace = "job" | "manual" | "story";

/** A tracking action based on the current map's disclosure. */
export interface MapTracking {
  readonly kind: "station" | "other";
  readonly tracked: boolean;
}

export const UNKNOWN_SIGNAL_LABEL = "Unknown signal";

/** A place the map shows. Discovered friendly stations offer Travel here. */
export interface MapPlace {
  readonly hostileStationStatus?: HostileStationMapStatus;
  readonly id: string;
  /**
   * Whether Ada has seen or discovered it, or a quest step names it: else its chip shows `?`,
   * unnamed, as its edge marker does (gameplay/rules.md "Pause").
   */
  readonly identified: boolean;
  /** Whether it is the held job's target. */
  readonly job: boolean;
  /** A held job's own spot's job type, whose glyph its chip shows; an activity's has none. */
  readonly jobType?: JobType;
  readonly kind: MapPlaceKind;
  readonly label: string;
  /** An ore field with no rock left, whose chip is grey. */
  readonly minedOut?: true;
  /**
   * Whether it is the current story objective's destination, whether or not the story is tracked.
   */
  readonly objective: boolean;
  readonly optionalEncounter?: true;
  readonly questLinks?: readonly { readonly id: string; readonly label: string }[];
  /**
   * Its activity is offered or active (gameplay/quests.md "Repeatable activities"): its chip
   * carries the repeat badge.
   */
  readonly repeatable?: true;
  /** A friend here waits to tell Ada their story: the chip carries the heart. */
  readonly friend?: true;
  readonly symbol: MapSymbol;
  readonly taskCategory?: TaskCategory;
  /** The tracked item's kind when it is the tracked point, filling its indicator; else absent. */
  readonly tracked?: MapTrackFace;
  readonly travel: boolean;
  readonly x: number;
  readonly y: number;
}

/** A place a flight line sends Ada to, and its name unless the line shows the icon alone. */
export interface PlaceTag {
  readonly name?: string;
  readonly place: MapPlace;
}

/** A place's tag beside a speaker's tab: named unless it is unidentified or is the speaker. */
export function placeTag(place: MapPlace, speaker: string): PlaceTag {
  return place.identified && place.label !== speaker ? { name: place.label, place } : { place };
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
  /** Decorative spans for the exact description, when its template names a carried item. */
  readonly inlineDescription?: Exclude<DialogueText, string>;
  readonly nextStep?: string;
  readonly progress?: string;
  readonly outcome?: string;
  readonly source?: string | null;
  readonly reward?: string;
}

export type QuestLine =
  | (QuestDetails & {
      readonly kind: "friend" | "job" | "story";
      readonly target: string | null;
      readonly text: string;
    })
  | { readonly kind: "jobBoards" | "storyComplete" };

export interface LocalMap {
  /** Omitted for a legacy flight; explicit side selects periodic map geometry. */
  readonly worldSide?: number;
  /**
   * The explored area for the light reveal: the centre of each `EXPLORED_CELL` square whose centre
   * lies within the reveal radius of Ada's flown path. An empty record draws no fog.
   */
  readonly explored: readonly Vec[];
  /**
   * The currents that reach the explored area, read only while the Map draws; absent in a galaxy
   * without currents. The same explored list returns the same list.
   */
  readonly currents?: () => readonly Current[];
  /** The radius the flown path reveals, the radar's points of interest range. */
  readonly revealRadius: number;
  /** Ada's facing, which her arrow points along. */
  readonly facing: Vec;
  /** The explored share of the charting circle, whole percent rounded down. */
  readonly mapped: number;
  /** The share of the charting circle's landmarks charted, which fills the survey pips. */
  readonly surveyed: number;
  readonly places: readonly MapPlace[];
  readonly player: Vec;
  /** The Quests modal's lines; empty with nothing to do. */
  readonly quests: readonly QuestLine[];
  /** The held Search area’s centre and world radius. */
  readonly searchArea: (Vec & { readonly radius: number }) | null;
  /** The search area of a friend's story. */
  readonly friendArea?: Vec & { readonly radius: number };
}

/**
 * A station, destination or landmark the map shows while it lies inside the explored area, with
 * whether Ada has identified it.
 */
export interface AreaMapPlace extends Vec {
  readonly id: string;
  readonly identified: boolean;
  /** Penny has sensed it: it has been within her range of Ada by exact distance. */
  readonly sensed?: true;
  readonly kind: "destination" | "landmark" | "station";
  readonly label: string;
  /** An ore field with no rock left. */
  readonly minedOut?: true;
  readonly symbol: MapSymbol;
}

/** A place a current quest step names, shown before Ada discovers it. */
export interface RevealedMapPlace extends Vec {
  readonly id: string;
  readonly kind: "destination" | "landmark" | "station";
  readonly label: string;
  readonly symbol: MapSymbol;
}

export interface MapContext extends StationPlacementContext {
  readonly canTravelToStation: (id: string) => boolean;
  readonly knownHostileStationPlaces?: readonly KnownHostileStationMapPlace[];
  /** Taken from the active flight topology, never inferred from the current build. */
  readonly worldSide?: number;
  /**
   * Every station, destination and landmark the galaxy holds near the explored area, discovered
   * or not; the map shows those inside it.
   */
  readonly areaPlaces: readonly AreaMapPlace[];
  /** The galaxy's explored record across flights (GalaxyProgress.explored). */
  readonly explored: string;
  /** The radar's points of interest range, which the flown path reveals. */
  readonly revealRadius: number;
  readonly flight: Pick<FlightState, "facing" | "objects" | "player" | "galaxy">;
  /** The revealed Whirlpool story waypoint until the holodisk is recovered, or null. */
  readonly holodisk: Vec | null;
  /** An authored chapter waypoint, with the same non-Travel marker as a holodisk. */
  readonly chapterWaypoint?: Vec & {
    readonly id: string;
    readonly label: string;
    readonly minedOut?: true;
    readonly objective: boolean;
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
  /** The story place Astra's lead shows on the fog, `?` until Ada identifies it. */
  readonly lead?: string | undefined;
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

export const withinChartingRadius = (point: Vec) =>
  Math.hypot(point.x - CHARTING_ORIGIN.x, point.y - CHARTING_ORIGIN.y) <= CHARTING_RADIUS;

/**
 * The galaxy's map: the explored area, every place inside it, and the places a quest step names,
 * Ada's held job's target and the chapter's waypoints wherever they lie.
 */
export function localMap(context: MapContext): LocalMap {
  const { flight, landmarks, objective, progress } = context;
  const galaxy = flight.galaxy as GalaxyNumber;
  const objectivePlace =
    objective === null ? null : (stationForMapDestination(galaxy, objective) ?? objective);
  type Place = Omit<MapPlace, "travel">;
  // Only places inside the explored area show, once they have been within the reveal radius of
  // Ada by exact distance, the edge markers' test: an identified or sensed place within the known
  // places' radius, or one surely explored. A place a quest step or story line reveals shows as
  // revealed, its real icon, inside the explored area or on the fog.
  const revealedIds = new Set((context.revealed ?? []).map(({ id }) => id));
  const listed = new Set<string>();
  const area = context.areaPlaces.flatMap(({ sensed, ...place }): Place[] =>
    stationForMapDestination(galaxy, place.id) === null &&
    !revealedIds.has(place.id) &&
    !listed.has(place.id) &&
    listed.add(place.id) &&
    (place.id === context.lead ||
      (place.identified || sensed
        ? insideExplored(knownPlacesRadius(context.revealRadius), context.explored, place)
        : surelyExplored(context.revealRadius, context.explored, place)))
      ? [
          {
            ...place,
            job: false,
            label: place.identified ? place.label : "",
            objective: place.identified && place.id === objectivePlace,
          },
        ]
      : [],
  );
  const surveyed = landmarks.charted.filter(withinChartingRadius).length;
  const survey = landmarks.surveyTotal ?? landmarks.total;
  const waypoint: Place[] = context.holodisk
    ? [
        {
          id: "holodisk",
          identified: true,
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
    const { id, label, minedOut, optionalEncounter, x, y } = context.chapterWaypoint;
    waypoint.push({
      id,
      identified: true,
      job: false,
      kind: "destination",
      label,
      ...(minedOut ? { minedOut } : {}),
      objective: context.chapterWaypoint.objective,
      ...(optionalEncounter ? { optionalEncounter } : {}),
      symbol: context.chapterWaypoint.symbol ?? "holodisk",
      x,
      y,
    });
  }
  const places = [...area, ...waypoint];
  const present = new Set(places.map(({ id }) => id));
  for (const place of context.knownHostileStationPlaces ?? []) {
    if (!present.has(place.id)) {
      present.add(place.id);
      places.push(place);
    }
  }
  for (const { id, kind, label, symbol, x, y } of context.revealed ?? []) {
    if (!present.has(id)) {
      present.add(id);
      places.push({
        id,
        identified: true,
        job: false,
        kind,
        label,
        objective: id === objectivePlace,
        symbol,
        x,
        y,
      });
    }
  }
  const { job } = context;
  const marked = places.map((entry) => (entry.id === job?.id ? { ...entry, job: true } : entry));
  // A place unidentified on the map is unnamed there, so it names no quest target either.
  const spot: Place[] =
    job && !places.some((entry) => entry.id === job.id)
      ? [
          {
            id: job.id,
            identified: true,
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
  const shown = [...marked, ...spot].map((place) => ({
    ...place,
    travel: context.canTravelToStation(place.id),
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
    explored: exploredCells(context.revealRadius, context.explored),
    facing: { x: flight.facing.x, y: flight.facing.y },
    mapped: exploredPercent(context.revealRadius, context.explored),
    places: shown,
    player: { x: flight.player.x, y: flight.player.y },
    quests: [...story, ...jobLine],
    revealRadius: context.revealRadius,
    searchArea: job?.area ? { radius: job.area, x: job.x, y: job.y } : null,
    surveyed: survey > 0 ? Math.min(surveyed, survey) / survey : 0,
  };
}
