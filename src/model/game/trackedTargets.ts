/**
 * Tracked quest targets (gameplay/quests.md "Tracked quest objective"): where the story and job
 * tracks send Ada, as places, revealed places or waypoints, read from GameModel through a context.
 */
import type { JobType } from "../../data/jobs.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { Vec } from "../../data/types.ts";
import { courierScoutTarget } from "../andromeda/index.ts";
import type { IndicatorTarget } from "../indicators.ts";
import { landmarkById, landmarkLabel } from "../landmarks.ts";
import type { RevealedMapPlace } from "../map.ts";
import { NEEDLE_ACTIVITY_TARGET } from "../needle/activity/index.ts";
import { needleCourses } from "../needle/index.ts";
import type { NeedleTrackedObjective } from "../needle/runtime/index.ts";
import type { PennyPoint } from "../pennyMarkers.ts";
import { type PhantomContext, phantomWaypoint } from "../phantom/index.ts";
import { leadIssuer, taskQuestId } from "../questDetails.ts";
import { stationWords } from "../stations/index.ts";
import type { TrackedTarget } from "../targetMarkers.ts";
import type { FlightState, GalaxyProgress, GameState } from "../types.ts";
import { flightWorldContext } from "../world/index.ts";
import { chartTrackStation } from "./chartTrack.ts";

/** A track's target, before its track's tint: a world object or a waypoint it guides to. */
type TrackedTrackTarget = Omit<TrackedTarget, "category"> & { readonly waypoint?: PennyPoint };
/** A tracked target with its track's tint and the quest it tracks. */
export type TrackedQuestTarget = TrackedTarget & {
  readonly questId: string;
  readonly waypoint?: PennyPoint;
};

/** What the tracked targets read from GameModel. */
export interface TrackedTargetContext {
  readonly chapterContext: () => PhantomContext | undefined;
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly destinationLabel: (id: string) => string;
  readonly jobTrack: (flight: FlightState) => string | null;
  readonly label: (key: string) => string;
  readonly markerPoint: (flight: FlightState, id: string) => PennyPoint | null;
  readonly state: () => GameState;
  readonly storyTrack: (flight: FlightState) => string | null;
  readonly whirlpoolDiskWaypoint: (flight: FlightState) => Vec | null;
}

/** A procedural station's map name without its galaxy word, as an edge marker's label shows it. */
export const shortStationName = (id: string): string =>
  id.startsWith("station:") ? `${stationWords(id)} Station` : "Station";

/**
 * Each track's tracked target in the current galaxy (gameplay/quests.md "Tracked quest
 * objective"): the story track's, then the job track's. Both tracks on one place draw one
 * highlight, in the story tint.
 */
export function trackedMarkers(
  model: TrackedTargetContext,
  f: FlightState,
  known: Pick<ReadonlySet<string>, "has">,
  storyTargets: readonly string[],
  job: IndicatorTarget | null,
  needle: NeedleTrackedObjective | null,
  revealed: readonly RevealedMapPlace[],
): TrackedQuestTarget[] {
  const story = model.storyTrack(f);
  const jobQuest = model.jobTrack(f);
  const targets: TrackedQuestTarget[] = [];
  const storyTarget =
    story === null ? undefined : storyTrackTarget(model, f, known, storyTargets, needle, revealed);
  if (storyTarget && story !== null) {
    targets.push({ ...storyTarget, category: "story", questId: story });
  }
  const jobTarget =
    jobQuest === null ? undefined : jobTrackTarget(model, f, jobQuest, known, job, revealed);
  if (jobTarget && jobQuest !== null && jobTarget.id !== storyTarget?.id) {
    targets.push({ ...jobTarget, category: "job", questId: jobQuest });
  }
  return targets;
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
  revealed: readonly RevealedMapPlace[],
  id: string,
): TrackedTrackTarget | undefined {
  if (known.has(id)) {
    const site = landmarkById(f.galaxy, id);
    const label = model.current().stations.includes(id)
      ? shortStationName(id)
      : site
        ? landmarkLabel((key) => model.label(key), site)
        : model.destinationLabel(id);
    return { id, label };
  }
  // A step's named place is explicitly revealed: marked at any distance, before it is placed too.
  const place = revealed.find((entry) => entry.id === id);
  if (place) {
    return model.markerPoint(f, place.id)
      ? { id: place.id, label: place.label, revealed: true }
      : trackedWaypoint(place.id, place, place.symbol, place.label);
  }
  return undefined;
}

/** Where the job track's quest sends Ada: a lead's issuer, an activity's step or the job's. */
function jobTrackTarget(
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
    return { id: issuer, label: shortStationName(issuer) };
  }
  // A tracked chart sale marks its held station, revealed until Ada discovers it.
  const chartStation = chartTrackStation(quest, f);
  if (chartStation !== null) {
    return trackedPlace(model, f, known, revealed, chartStation);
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
  return job ? trackedPlace(model, f, known, revealed, job.id) : undefined;
}

/** Where the story track's step sends Ada, the Needle's course guidance included. */
function storyTrackTarget(
  model: TrackedTargetContext,
  f: FlightState,
  known: Pick<ReadonlySet<string>, "has">,
  storyTargets: readonly string[],
  needle: NeedleTrackedObjective | null,
  revealed: readonly RevealedMapPlace[],
): TrackedTrackTarget | undefined {
  if (needle) {
    const label = needle.step === "ring" ? `Ring ${needle.ringIndex + 1}` : model.label(needle.id);
    return trackedWaypoint(needle.id, needle.point, "destination", label);
  }
  const id = storyTargets[1] ?? storyTargets[0];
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
