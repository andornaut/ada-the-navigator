/**
 * The tracked target (gameplay/quests.md "Tracked quest objective"): where the one track sends
 * Ada, as a place, a revealed place or a waypoint, read from GameModel through a context.
 */
import { CAST } from "../../data/cast.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import { huntsShip, type JobType } from "../../data/jobs.ts";
import type { LabelKey } from "../../data/labels.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { courierScoutTarget } from "../andromeda/index.ts";
import {
  CARTWHEEL_APPROACH_TARGET,
  cartwheelApproachWaypoint,
} from "../cartwheel/approach/index.ts";
import { chartsQuestId } from "../chartSales.ts";
import type { FriendTarget } from "../friendStories/index.ts";
import { type IndicatorTarget, sunflowerApproachWaypoint } from "../indicators.ts";
import { jobItem } from "../jobs.ts";
import type { RevealedMapPlace } from "../map.ts";
import { NEEDLE_ACTIVITY_TARGET } from "../needle/activity/index.ts";
import { needleCourses } from "../needle/index.ts";
import type { NeedleTrackedObjective } from "../needle/runtime/index.ts";
import type { PennyPoint } from "../pennyMarkers.ts";
import { type PhantomContext, phantomWaypoint } from "../phantom/index.ts";
import { taskQuestId } from "../questDetails.ts";
import { captainWaypoint } from "../requiredCaptains.ts";
import type { TrackedTarget } from "../targetMarkers.ts";
import type { FlightState, GalaxyProgress, GameState, HeldActivity, HeldJob } from "../types.ts";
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
  readonly canonicalPoiName: (galaxy: GalaxyNumber, id: string) => string | undefined;
  readonly chapterContext: () => PhantomContext | undefined;
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly destinationLabel: (id: string) => string;
  /** Where the accepted friend's story sends Ada. */
  readonly friendTarget: (flight: FlightState) => FriendTarget | undefined;
  readonly jobObjective: () => string | null;
  readonly label: (key: LabelKey) => string;
  readonly manualTrack: (
    flight: FlightState,
    revealed: readonly RevealedMapPlace[],
  ) => ProjectedTrackedTarget | undefined;
  readonly markerPoint: (flight: FlightState, id: string) => PennyPoint | null;
  readonly state: () => GameState;
  /** The tracked quest while it is active, and whether it is the story; null otherwise. */
  readonly trackedQuest: (
    flight: FlightState,
  ) => { readonly id: string; readonly story: boolean } | null;
  readonly whirlpoolDiskWaypoint: (flight: FlightState) => Vec | null;
}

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
  if (quest.id === friendQuestId(f.galaxy)) {
    const friend = model.friendTarget(f);
    const target =
      friend &&
      (friend.label === undefined
        ? trackedPlace(model, f, known, () => revealed, friend.id)
        : trackedWaypoint(friend.id, friend, "destination", friend.label));
    return target ? [{ ...target, category: "story", questId: quest.id }] : [];
  }
  const target = taskTrackTarget(model, f, quest.id, known, job, revealed);
  return target ? [{ ...target, category: "job", questId: quest.id }] : [];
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
    const label =
      model.canonicalPoiName(f.galaxy, id) ??
      (model.current().stations.includes(id) ? model.label("station") : model.destinationLabel(id));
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

/** The held search's area, named by the job's title as on the Map. */
const jobSearchArea = (
  model: TrackedTargetContext,
  { id, target, type }: HeldJob,
): TrackedTrackTarget =>
  trackedWaypoint(`job:${id}:search`, target, "job", model.jobObjective() ?? "", type);

/** The job's and the friend's story's search areas, tracked or not. */
export function searchAreas(model: TrackedTargetContext, f: FlightState): ProjectedTrackedTarget[] {
  const areas: ProjectedTrackedTarget[] = [];
  const task = model.state().tasks[f.galaxy];
  if (task?.kind === "job" && task.type === "search") {
    areas.push({
      ...jobSearchArea(model, task),
      category: "job",
      questId: taskQuestId(f.galaxy, task),
    });
  }
  const friend = model.friendTarget(f);
  if (friend?.area !== undefined && friend.label !== undefined) {
    const area = trackedWaypoint(friend.id, friend, "destination", friend.label);
    areas.push({ ...area, category: "story", questId: friendQuestId(f.galaxy) });
  }
  return areas;
}

/** The point in space, not a place, that an activity sends Ada to: Courier run's scout or the next ring. */
export function activityWaypoint(
  model: Pick<TrackedTargetContext, "label">,
  f: FlightState,
  activity: HeldActivity,
): TrackedTrackTarget | undefined {
  if (activity.id === "courierRun") {
    const scout = courierScoutTarget(flightWorldContext(f), activity);
    return scout ? trackedWaypoint(scout.id, scout, "job", model.label(scout.label)) : undefined;
  }
  if (activity.id === "threadNeedle") {
    const ring = activity.lit ?? 0;
    const gate = needleCourses(f)?.activity.gates[ring];
    return (
      gate && trackedWaypoint(NEEDLE_ACTIVITY_TARGET, gate.point, "destination", `Ring ${ring + 1}`)
    );
  }
  return undefined;
}

/** Where a tracked task sends Ada: a chart sale's station, an activity's step or the job's. */
function taskTrackTarget(
  model: TrackedTargetContext,
  f: FlightState,
  quest: string,
  known: Pick<ReadonlySet<string>, "has">,
  job: IndicatorTarget | null,
  revealed: readonly RevealedMapPlace[],
): TrackedTrackTarget | undefined {
  // A tracked chart sale marks its held station, revealed until Ada discovers it.
  if (quest === chartsQuestId(f.galaxy)) {
    const chartStation = chartTrackStation(f);
    return chartStation === null
      ? undefined
      : trackedPlace(model, f, known, () => revealed, chartStation);
  }
  const task = model.state().tasks[f.galaxy];
  if (!task || taskQuestId(f.galaxy, task) !== quest) {
    return undefined;
  }
  if (task.kind === "activity") {
    const waypoint = activityWaypoint(model, f, task);
    if (waypoint || task.id === "threadNeedle") {
      return waypoint;
    }
  }
  if (task.kind === "job" && task.type === "search") {
    return jobSearchArea(model, task);
  }
  if (task.kind === "job" && (huntsShip(task.type) || (task.type === "rescue" && !f.tow)) && job) {
    return trackedWaypoint(job.id, job, "job", jobItem(f.galaxy, task), task.type);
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
    const label =
      needle.step === "ring" ? `Ring ${needle.ringIndex + 1}` : model.destinationLabel(needle.id);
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

  const captain = captainWaypoint(f, model.current());
  if (captain && captain.id === id) {
    return known.has(captain.id)
      ? { id: captain.id, label: captain.label }
      : trackedWaypoint(captain.id, captain, "destination", captain.label);
  }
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
      return trackedWaypoint(id, point, "destination", model.destinationLabel(id));
    }
  }
  return undefined;
}
