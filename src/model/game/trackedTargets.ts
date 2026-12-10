/**
 * The tracked target (gameplay/quests.md "Tracked quest objective"): where the one track sends
 * Ada, as a place, a revealed place or a waypoint, read from GameModel through a context.
 */
import { CAST } from "../../data/cast.ts";
import type { JobType } from "../../data/jobs.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { Vec } from "../../data/types.ts";
import { courierScoutTarget } from "../andromeda/index.ts";
import {
  CARTWHEEL_APPROACH_TARGET,
  cartwheelApproachWaypoint,
} from "../cartwheel/approach/index.ts";
import { type IndicatorTarget, sunflowerApproachWaypoint } from "../indicators.ts";
import { landmarkById, landmarkLabel } from "../landmarks.ts";
import type { RevealedMapPlace } from "../map.ts";
import { NEEDLE_ACTIVITY_TARGET } from "../needle/activity/index.ts";
import { needleCourses } from "../needle/index.ts";
import type { NeedleTrackedObjective } from "../needle/runtime/index.ts";
import type { PennyPoint } from "../pennyMarkers.ts";
import { type PhantomContext, phantomWaypoint } from "../phantom/index.ts";
import { leadIssuer, taskQuestId } from "../questDetails.ts";
import { HUB_STATION, stationDisplayName } from "../stations/index.ts";
import type { TrackedTarget } from "../targetMarkers.ts";
import type { FlightState, GalaxyProgress, GameState } from "../types.ts";
import { flightWorldContext } from "../world/index.ts";
import { chartTrackStation } from "./chartTrack.ts";
import { WHIRLPOOL_SONG_TARGET, whirlpoolSongWaypoint } from "./whirlpoolReturn.ts";

/** A track's target, before its track's tint: a world object or a waypoint it guides to. */
type TrackedTrackTarget = Omit<TrackedTarget, "category"> & { readonly waypoint?: PennyPoint };
/** A tracked target with its track's tint and the quest it tracks. */
type ProjectedTrackedTarget = TrackedTarget & {
  readonly questId?: string;
  readonly waypoint?: PennyPoint;
};

/** The tracked quest of the highlighted object, by its id. */
export function questTrackOwners(
  targets: readonly ProjectedTrackedTarget[],
): ReadonlyMap<string, string> {
  return new Map(targets.flatMap(({ id, questId }) => (questId ? [[id, questId] as const] : [])));
}

/** What the tracked targets read from GameModel. */
export interface TrackedTargetContext {
  readonly chapterContext: () => PhantomContext | undefined;
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly destinationLabel: (id: string) => string;
  readonly label: (key: string) => string;
  readonly manualTrack: (
    flight: FlightState,
    revealed: readonly RevealedMapPlace[],
  ) => ProjectedTrackedTarget | undefined;
  readonly projectSite: (flight: FlightState, id: string) => string | null;
  readonly markerPoint: (flight: FlightState, id: string) => PennyPoint | null;
  readonly state: () => GameState;
  /** The tracked quest while it is active, and whether it is the story; null otherwise. */
  readonly trackedQuest: (
    flight: FlightState,
  ) => { readonly id: string; readonly story: boolean } | null;
  readonly whirlpoolDiskWaypoint: (flight: FlightState) => Vec | null;
}

/** A procedural station's map name without its galaxy word, as an edge marker's label shows it. */
export const trackedStationName = (id: string): string =>
  id.startsWith("station:") || id === HUB_STATION ? stationDisplayName(id) : "Station";

/**
 * The tracked target in the current galaxy (gameplay/quests.md "Tracked quest objective"): the
 * tracked quest's, tinted by its kind, or the tracked point's; none with nothing tracked.
 */
export function trackedMarkers(
  model: TrackedTargetContext,
  f: FlightState,
  known: Pick<ReadonlySet<string>, "has">,
  storyTargets: readonly string[],
  job: IndicatorTarget | null,
  needle: NeedleTrackedObjective | null,
  revealed: readonly RevealedMapPlace[],
): ProjectedTrackedTarget[] {
  const quest = model.trackedQuest(f);
  if (quest === null) {
    const manual = model.manualTrack(f, revealed);
    return manual ? [manual] : [];
  }
  if (quest.story) {
    const target = storyTrackTarget(model, f, known, storyTargets, needle, () => revealed);
    return target ? [{ ...target, category: "story", questId: quest.id }] : [];
  }
  const project = model.projectSite(f, quest.id);
  const target = project
    ? trackedPlace(model, f, known, () => revealed, project)
    : taskTrackTarget(model, f, quest.id, known, job, revealed);
  return target ? [{ ...target, category: project ? "project" : "job", questId: quest.id }] : [];
}

/** A tracked target set at a waypoint rather than a world object. */
function trackedWaypoint(
  id: string,
  point: Vec,
  symbol: PennyPoint["symbol"],
  label: string,
  jobType?: JobType,
): TrackedTrackTarget {
  return {
    id,
    label,
    revealed: true,
    waypoint: {
      category: "objective",
      id,
      known: true,
      symbol,
      x: point.x,
      y: point.y,
      ...(jobType ? { jobType } : {}),
    },
  };
}

/** A known or step-revealed place's tracked target, named as the edge label names it. */
function trackedPlace(
  model: TrackedTargetContext,
  f: FlightState,
  known: Pick<ReadonlySet<string>, "has">,
  revealed: () => readonly RevealedMapPlace[],
  id: string,
): TrackedTrackTarget | undefined {
  if (known.has(id) || model.markerPoint(f, id)?.known) {
    const site = landmarkById(f.galaxy, id);
    const label =
      id.startsWith("station:") || model.current().stations.includes(id)
        ? trackedStationName(id)
        : site
          ? landmarkLabel((key) => model.label(key), site)
          : model.destinationLabel(id);
    return { id, label };
  }
  // A step's named place is explicitly revealed: marked at any distance, before it is placed too.
  const place = revealed().find((entry) => entry.id === id);
  if (place) {
    return model.markerPoint(f, place.id)
      ? { id: place.id, label: place.label, revealed: true }
      : trackedWaypoint(place.id, place, place.symbol, place.label);
  }
  return undefined;
}

/** Where a tracked task sends Ada: a lead's issuer, a chart sale's station, an activity's step or the job's. */
function taskTrackTarget(
  model: TrackedTargetContext,
  f: FlightState,
  quest: string,
  known: Pick<ReadonlySet<string>, "has">,
  job: IndicatorTarget | null,
  revealed: readonly RevealedMapPlace[],
): TrackedTrackTarget | undefined {
  // A tracked lead marks its issuer, a station Ada has docked at.
  const issuer = leadIssuer(f.galaxy, quest);
  if (issuer !== null) {
    return { id: issuer, label: trackedStationName(issuer) };
  }
  // A tracked chart sale marks its held station, revealed until Ada discovers it.
  const chartStation = chartTrackStation(f);
  if (chartStation !== null) {
    return trackedPlace(model, f, known, () => revealed, chartStation);
  }
  const task = model.state().tasks[f.galaxy];
  if (!task || taskQuestId(f.galaxy, task) !== quest) {
    return undefined;
  }
  if (task.kind === "activity" && task.id === "courierRun") {
    const scout = courierScoutTarget(flightWorldContext(f), task);
    if (scout) {
      return trackedWaypoint(scout.id, scout, "job", model.label(scout.label));
    }
  } else if (task.kind === "activity" && task.id === "threadNeedle") {
    const ring = task.lit ?? 0;
    const gate = needleCourses(f)?.activity.gates[ring];
    return (
      gate && trackedWaypoint(NEEDLE_ACTIVITY_TARGET, gate.point, "destination", `Ring ${ring + 1}`)
    );
  }
  if (task.kind === "job" && task.type === "hunt") {
    const search = `job:${task.id}:search`;
    return trackedWaypoint(search, task.target, "job", "Search area", task.type);
  }
  if (task.kind === "job" && task.type === "rescue" && !f.tow && job) {
    return trackedWaypoint(job.id, job, "job", task.item, task.type);
  }
  return job ? trackedPlace(model, f, known, () => revealed, job.id) : undefined;
}

/** Where the tracked story quest's step sends Ada, the Needle's course guidance included. */
export function storyTrackTarget(
  model: TrackedTargetContext,
  f: FlightState,
  known: Pick<ReadonlySet<string>, "has">,
  storyTargets: readonly string[],
  needle: NeedleTrackedObjective | null,
  revealed: () => readonly RevealedMapPlace[],
): TrackedTrackTarget | undefined {
  if (needle) {
    const label = needle.step === "ring" ? `Ring ${needle.ringIndex + 1}` : model.label(needle.id);
    return trackedWaypoint(needle.id, needle.point, "destination", label);
  }
  const approach = cartwheelApproachWaypoint(f);
  if (approach) {
    const label =
      f.storyScene?.approach?.phase === "meet" ? CAST.mica.name : model.destinationLabel("hub");
    return trackedWaypoint(CARTWHEEL_APPROACH_TARGET, approach, "destination", label);
  }
  const song = whirlpoolSongWaypoint(f, model.current());
  if (song) {
    return trackedWaypoint(WHIRLPOOL_SONG_TARGET, song, "destination", "Follow the song");
  }
  const id = sunflowerApproachWaypoint(model.current()) ?? storyTargets[1] ?? storyTargets[0];

  const place = id ? trackedPlace(model, f, known, revealed, id) : undefined;
  if (place) {
    return place;
  }
  if (!id || id === "holodisk") {
    const disk = model.whirlpoolDiskWaypoint(f);
    if (disk) {
      return trackedWaypoint("holodisk", disk, "holodisk", model.label("mapHolodiskWaypoint"));
    }
  }
  if (id === PHANTOM_FLAGSHIP) {
    const context = model.chapterContext();
    const point = context && phantomWaypoint(context);
    if (point) {
      return trackedWaypoint(id, point, "destination", model.label(id));
    }
  }
  return undefined;
}
