/**
 * The Local Map projection: every place near the explored area, the chapter waypoint, the quest
 * lines and the task colour of each place, read from GameModel through a context.
 */
import { CARTWHEEL_CLAIM, SUNFLOWER_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import { nextGalaxyLocked } from "../../data/galaxies.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import type { LabelKey } from "../../data/labels.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { radarRanges } from "../../data/ranges.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import { ANDROMEDA_REDACT, lampLaneShip, lostShipDue } from "../andromeda/index.ts";
import { capitalBossActor } from "../capitalBossEncounter.ts";
import { oreFieldLabel, oreFieldMinedOut, oreFieldPlace } from "../cartwheel/fields/index.ts";
import { holdingPointLeft } from "../cartwheel/holding/index.ts";
import { exploredCurrents } from "../currents.ts";
import { knownPlacesRadius } from "../explored.ts";
import { exploredStations } from "../exploredStations.ts";
import type { FriendTarget } from "../friendStories/index.ts";
import { hostileStationMapPlaces } from "../hostileStations/index.ts";
import { questItemDestination, sunflowerApproachWaypoint } from "../indicators.ts";
import { type LandmarkSite, landmarkSites } from "../landmarks.ts";
import {
  type AreaMapPlace,
  destinationSymbol,
  type LocalMap,
  localMap,
  type MapContext,
  type MapPlace,
  type MapTrackFace,
  type RevealedMapPlace,
  withinChartingRadius,
} from "../map.ts";
import { NEEDLE_CADENCE } from "../needle/runtime/index.ts";
import { type PhantomContext, phantomWaypoint } from "../phantom/index.ts";
import { canonicalPoiName } from "../poiNames.ts";
import type { ProceduralPoi } from "../proceduralPois.ts";
import { questDetails, type QuestEntry, storyQuestId, taskQuestId } from "../questDetails.ts";
import { type QuestObjectLink, questsForObject, taskMarkerCategory } from "../questObjectLinks.ts";
import { dueCaptain, storyBossOver } from "../requiredCaptains.ts";
import { flightStationContext } from "../stations/index.ts";
import { storyLeadPlaces } from "../storyLead.ts";
import type { TargetKnowledgeStore } from "../targetMarkers.ts";
import type { FlightState, GalaxyProgress, GameState, JobOffer, OptionalTask } from "../types.ts";
import { flightWorldContext } from "../world/index.ts";
import { storyBoss } from "./capitalBossPlacement.ts";
import { chartTrackStation } from "./chartTrack.ts";
import { canTravelToStation, stationSite } from "./stationVisits.ts";
import type { TrackedTargetContext } from "./trackedTargets.ts";

/** What a marker's task colouring reads from GameModel. */
export interface MarkerTaskContext {
  readonly jobMapTarget: (flight: FlightState) => MapContext["job"];
  readonly objectiveId: (galaxy: GalaxyNumber) => string | null;
  readonly questLines: (galaxy: GalaxyNumber) => Omit<QuestEntry, "locations">[];
  readonly state: () => GameState;
}

/** What the Local Map reads from GameModel. */
export interface LocalMapContext
  extends MarkerTaskContext, Pick<TrackedTargetContext, "trackedQuest"> {
  readonly chapterContext: () => PhantomContext | undefined;
  readonly content: GameContent;
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly destinationLabel: (id: string) => string;
  readonly destinations: () => readonly { readonly id: string; readonly label: string }[];
  readonly jobObjective: () => string | null;
  readonly jobText: (job: JobOffer) => { readonly detail: string; readonly title: string };
  readonly keeperStationName: (galaxy: GalaxyNumber, id: string) => string;
  readonly label: (key: LabelKey) => string;
  readonly locatedProgress: (galaxy: GalaxyNumber) => GalaxyProgress;
  readonly markerStore: (flight: FlightState) => TargetKnowledgeStore;
  readonly objective: () => string;
  /** The index of a galaxy's current story objective in its chapter's objectives. */
  readonly objectiveIndex: (galaxy: GalaxyNumber) => number;
  readonly placeLabel: (id: string) => string;
  readonly friendHeart: (flight: FlightState) => string | undefined;
  readonly friendTarget: (flight: FlightState) => FriendTarget | undefined;
  readonly repeatablePlaces: (flight: FlightState) => ReadonlySet<string>;
  readonly revealedPlaces: (flight: FlightState) => RevealedMapPlace[];
  readonly scannableSites: (flight: FlightState) => readonly (LandmarkSite | ProceduralPoi)[];
  readonly scannedSite: (id: string) => boolean;
  /** The story place Astra's lead shows, until Ada finds it and starts the quest. */
  readonly storyLead: (flight: FlightState) => string | undefined;
  readonly whirlpoolDiskWaypoint: (flight: FlightState) => Vec | null;
}

/**
 * Whether the galaxy's story sends Ada to `id` now (gameplay/quests.md "Task category colours"):
 * the current objective's place, or a first story place before the quest starts.
 */
export function currentStoryPlace(
  context: Pick<MarkerTaskContext, "objectiveId" | "state">,
  f: FlightState,
  id: string,
): boolean {
  const progress = context.state().progress[f.galaxy];
  if (progress.resolved) {
    return false;
  }
  if (!progress.introduced) {
    return storyLeadPlaces(f.galaxy).includes(id);
  }
  // Sunflower's optional first leg comes before the place its parts go to.
  const carriedTo = sunflowerApproachWaypoint(progress) ?? questItemDestination(f.galaxy, progress);
  // Broad Wing is the objective while it holds the lost ship, which stays a story place.
  const lostShip = f.galaxy === 5 && !lampLaneShip(progress) ? lostShipDue(progress) : undefined;
  return ["holodisk", context.objectiveId(f.galaxy), carriedTo, lostShip].includes(id);
}

/** An activity's current place while its target is not loaded: the cargo's, or its own. */
function activityPlace(task: Readonly<OptionalTask>): string | undefined {
  return task.kind === "activity"
    ? task.carrying && task.target
      ? task.target.id
      : task.place
    : undefined;
}

/** Colour existing task associations without admitting or identifying another target. */
export function markerTaskContext(
  context: MarkerTaskContext,
  f: FlightState,
  known: Pick<ReadonlySet<string>, "has">,
  quests?: readonly QuestObjectLink[],
) {
  const progress = context.state().progress[f.galaxy];
  const task = context.state().tasks[f.galaxy];
  const story = progress.introduced && !progress.resolved;
  const storyTargets = [
    context.objectiveId(f.galaxy),
    questItemDestination(f.galaxy, progress),
  ].filter((id): id is string => typeof id === "string");
  const questContext = {
    galaxy: f.galaxy,
    knownIds: known,
    quests: (task || story ? (quests ?? context.questLines(f.galaxy)) : []).filter(
      ({ galaxy, line }) => galaxy === f.galaxy && (line.kind === "story" ? story : task),
    ),
    storyTargets,
    ...(task ? { task } : {}),
  };
  const jobPlace = context.jobMapTarget(f)?.id ?? (task && activityPlace(task));
  return {
    category: (id: string, currentStory: boolean, currentJob: boolean) =>
      taskMarkerCategory(
        currentStoryPlace(context, f, id) || (story && currentStory),
        currentJob || id === jobPlace,
      ),
    links: (id: string) => questsForObject(questContext, id),
    storyTargets,
  };
}

/**
 * Every station, destination and landmark near the explored area, each identified once Ada has
 * discovered, charted or seen it (gameplay/rules.md "Pause"). The holodisk keeps its waypoint.
 */
function mapAreaPlaces(
  context: LocalMapContext,
  f: FlightState,
  labels: ReadonlyMap<string, string>,
): AreaMapPlace[] {
  const progress = context.current();
  const store = context.markerStore(f);
  const seen = (id: string) => store.get(id) === "identified";
  const sensed = (id: string) => (store.get(id) === "sensed" ? { sensed: true as const } : {});
  const places = new Map<string, AreaMapPlace>();
  for (const object of [...f.objects, ...Object.values(f.world.notables)]) {
    // The holodisk keeps its own disclosure: mapped once known, never as an unknown place.
    if (
      !object ||
      object.kind !== "destination" ||
      object.hp <= 0 ||
      (object.id === "holodisk" && !progress.known.includes(object.id)) ||
      holdingPointLeft(f.galaxy, object.id, progress) ||
      places.has(object.id)
    ) {
      continue;
    }
    const { id, x, y } = object;
    places.set(id, {
      id,
      identified: progress.known.includes(id) || seen(id),
      ...sensed(id),
      kind: "destination",
      label: labels.get(id) ?? context.destinationLabel(id),
      symbol: destinationSymbol(id),
      x,
      y,
    });
  }
  for (const id of store.ids()) {
    // The field Captain Claim held keeps its waypoint.
    const field = id === progress.claim?.fieldId ? undefined : oreFieldPlace(f, progress, id);
    if (field) {
      const minedOut = oreFieldMinedOut(context.content, f, field);
      places.set(id, {
        id,
        identified: seen(id),
        ...sensed(id),
        kind: "destination",
        label: oreFieldLabel(minedOut),
        ...(minedOut ? { minedOut } : {}),
        symbol: "destination",
        x: field.x,
        y: field.y,
      });
    }
  }
  const radius = knownPlacesRadius(radarRanges(f.levels.radar).places);
  for (const { id, x, y } of exploredStations(radius, progress.explored, f)) {
    if (!places.has(id)) {
      places.set(id, {
        id,
        identified: progress.stations.includes(id) || seen(id),
        ...sensed(id),
        kind: "station",
        label: context.keeperStationName(f.galaxy, id),
        symbol: "station",
        x,
        y,
      });
    }
  }
  for (const site of context.scannableSites(f)) {
    if (!places.has(site.id)) {
      places.set(site.id, {
        id: site.id,
        identified: context.scannedSite(site.id) || seen(site.id),
        ...sensed(site.id),
        kind: "landmark",
        label:
          canonicalPoiName(context.content, flightStationContext(f), f.galaxy, site.id) ??
          context.label(site.name),
        symbol: site.kind,
        x: site.x,
        y: site.y,
      });
    }
  }
  return [...places.values()];
}

/** The current authored Map waypoint, which can exist before its actor is loaded. */
function mapChapterWaypoint(
  context: LocalMapContext,
  f: FlightState,
): MapContext["chapterWaypoint"] {
  const chapter = context.chapterContext();
  const waypoint = chapter && f.galaxy === 6 ? phantomWaypoint(chapter) : null;
  const boss = f.galaxy === 1 ? context.current().capitalBoss : undefined;
  const sunflowerWaypoint =
    boss?.phase === "resolved" && !boss.cacheClaimed
      ? {
          ...boss.site,
          id: SUNFLOWER_CAPITAL_BOSS.routeId,
          label: SUNFLOWER_CAPITAL_BOSS.cacheLabel,
          objective: false,
          symbol: "destination" as const,
        }
      : boss?.phase === "active"
        ? {
            ...(capitalBossActor(f, SUNFLOWER_CAPITAL_BOSS.id)?.enemy?.home ?? boss.site),
            id: SUNFLOWER_CAPITAL_BOSS.id,
            label: SUNFLOWER_CAPITAL_BOSS.ship,
            // The way past the growers comes before it.
            objective: context.objectiveId(f.galaxy) === SUNFLOWER_CAPITAL_BOSS.id,
            ...(dueCaptain(f.galaxy, context.current())
              ? {}
              : { optionalEncounter: true as const }),
            symbol: "destination" as const,
          }
        : undefined;
  const needle = f.galaxy === 4 ? context.current().capitalBoss : undefined;
  const needleDue = dueCaptain(f.galaxy, context.current())?.id === NEEDLE_CADENCE.id;
  const redact = f.galaxy === 5 ? context.current().redact : undefined;
  const redactDue = dueCaptain(f.galaxy, context.current())?.id === ANDROMEDA_REDACT.id;
  const otherWaypoint =
    redact?.phase === "active"
      ? {
          ...redact.site,
          id: ANDROMEDA_REDACT.id,
          label: ANDROMEDA_REDACT.ship,
          objective: redactDue,
          ...(redactDue ? {} : { optionalEncounter: true as const }),
          symbol: "destination" as const,
        }
      : needle?.phase === "active"
        ? {
            ...needle.site,
            id: NEEDLE_CADENCE.id,
            label: NEEDLE_CADENCE.ship,
            objective: needleDue,
            ...(needleDue ? {} : { optionalEncounter: true as const }),
            symbol: "destination" as const,
          }
        : sunflowerWaypoint;
  const claim = f.galaxy === 2 ? context.current().claim : undefined;
  const claimMinedOut =
    claim?.phase === "resolved" &&
    oreFieldMinedOut(context.content, f, { ...claim.fieldSite, id: claim.fieldId });
  const claimDue = dueCaptain(f.galaxy, context.current())?.id === CARTWHEEL_CLAIM.id;
  const optionalBossWaypoint =
    claim?.phase === "active" || claim?.phase === "resolved"
      ? {
          ...(claim.phase === "active" ? claim.site : claim.fieldSite),
          id: claim.phase === "active" ? CARTWHEEL_CLAIM.id : claim.fieldId,
          label: claim.phase === "active" ? CARTWHEEL_CLAIM.ship : oreFieldLabel(claimMinedOut),
          ...(claimMinedOut ? { minedOut: true as const } : {}),
          objective: claimDue,
          ...(claim.phase === "active" && !claimDue ? { optionalEncounter: true as const } : {}),
          symbol: "destination" as const,
        }
      : otherWaypoint;
  return waypoint
    ? {
        ...waypoint,
        id: PHANTOM_FLAGSHIP,
        label: context.label(PHANTOM_FLAGSHIP),
        objective: !context.current().questComplete,
        symbol: "destination",
      }
    : optionalBossWaypoint;
}

/** A mapped point without a corresponding ordinary flight marker. */
export function mapTrackingWaypoint(
  context: LocalMapContext,
  f: FlightState,
  id: string,
): (Vec & Pick<MapPlace, "label" | "symbol">) | undefined {
  const pinnedStation = mapPinnedStation(context, f);
  if (pinnedStation?.id === id) {
    return pinnedStation;
  }
  const waypoint = mapChapterWaypoint(context, f);
  if (waypoint?.id === id) {
    return { ...waypoint, symbol: waypoint.symbol ?? "holodisk" };
  }
  const job = context.jobMapTarget(f);
  if (job?.id === id) {
    return { ...job, symbol: "job" };
  }
  return hostileStationMapPlaces(f, context.current()).find(
    (place) => place.id === id && place.hostileStationStatus !== "removed",
  );
}

/**
 * The tracked indicator's face on the tracked Local Map point (art/map.md "Symbols"), where the
 * tracked highlight marks it in flight: the story objective or Astra's story lead; a held job's
 * target or a chart sale's station in the job face; or the tracked point.
 */
function mapTrackFace(
  context: LocalMapContext,
  f: FlightState,
): (place: MapPlace) => MapTrackFace | null {
  const quest = context.trackedQuest(f);
  if (quest?.story) {
    return (place) => (place.objective ? "story" : null);
  }
  if (quest?.id === friendQuestId(f.galaxy)) {
    const target = context.friendTarget(f)?.id;
    return (place) => (place.id === target ? "story" : null);
  }
  if (quest) {
    const task = context.state().tasks[f.galaxy];
    const held = task !== undefined && taskQuestId(f.galaxy, task) === quest.id;
    const point = chartTrackStation(f);
    return (place) => (place.id === point || (held && place.job) ? "job" : null);
  }
  const point = f.track?.kind === "point" ? f.track.id : null;
  const face = point !== null && point === context.storyLead(f) ? "story" : "manual";
  return (place) => (place.id === point && place.hostileStationStatus !== "removed" ? face : null);
}

/** A station shown through the already disclosed Map waypoint Ada chose to pin. */
function mapPinnedStation(context: LocalMapContext, f: FlightState): RevealedMapPlace | null {
  const track = f.track;
  const site = track?.kind === "point" && track.waypoint ? stationSite(f, track.id) : null;
  return site
    ? {
        id: site.id,
        kind: "station",
        label: context.keeperStationName(f.galaxy, site.id),
        symbol: "station",
        x: site.x,
        y: site.y,
      }
    : null;
}

/** The Local Map of the flight, with its quest lines, tracked targets and task colours. */
export function projectLocalMap(context: LocalMapContext, f: FlightState) {
  const landmarks = landmarkSites(flightStationContext(f), f.galaxy);
  const revealed = context.revealedPlaces(f);
  const pinnedStation = mapPinnedStation(context, f);
  const labels = new Map(context.destinations().map(({ id, label }) => [id, label]));
  const objective = context.objectiveId(f.galaxy);
  const chapterWaypoint = mapChapterWaypoint(context, f);
  const lead = context.storyLead(f);
  const map = localMap({
    ...flightStationContext(f),
    ...(chapterWaypoint ? { chapterWaypoint } : {}),
    areaPlaces: mapAreaPlaces(context, f, labels),
    canTravelToStation: (id) => canTravelToStation(f, context.state().progress[f.galaxy], id),
    explored: context.current().explored,
    flight: f,
    holodisk: context.whirlpoolDiskWaypoint(f),
    job: context.jobMapTarget(f),
    knownHostileStationPlaces: hostileStationMapPlaces(f, context.current()),
    label: (id, kind) => {
      if (kind === "holodisk") {
        return context.label("mapHolodiskWaypoint");
      }
      if (kind === "station" && id === objective) {
        return context.keeperStationName(f.galaxy, id);
      }
      return (
        labels.get(id) ??
        canonicalPoiName(context.content, flightStationContext(f), f.galaxy, id) ??
        id
      );
    },
    landmarks: {
      charted: landmarks
        .filter(({ id }) => context.current().charted.includes(id))
        .map((site) => ({
          id: site.id,
          kind: site.kind,
          label:
            canonicalPoiName(context.content, flightStationContext(f), f.galaxy, site.id) ??
            context.label(site.name),
          x: site.x,
          y: site.y,
        })),
      surveyTotal: landmarks.filter(withinChartingRadius).length,
      total: landmarks.length,
    },
    lead,
    objective,
    progress: context.current(),
    quests: {
      ...questDetails(
        {
          galaxy: f.galaxy,
          jobText: (job) => context.jobText(job),
          label: (key) => context.label(key),
          miningMilestones: context.content.tuning.miningMilestones,
          nextGalaxyLocked: nextGalaxyLocked(f.galaxy, context.state().unlocked),
          openingClue: context.content.chapters[f.galaxy]!.openingClue,
          placeLabel: (id) => context.placeLabel(id),
        },
        {
          flight: f,
          objectiveIndex: context.objectiveIndex(f.galaxy),
          progress: context.locatedProgress(f.galaxy),
          ...(context.state().tasks[f.galaxy] ? { task: context.state().tasks[f.galaxy]! } : {}),
        },
      ),
      job: context.jobObjective(),
      story: context.objective(),
      storyComplete: context.current().resolved,
    },
    revealRadius: radarRanges(f.levels.radar).places,
    revealed: pinnedStation ? [...revealed, pinnedStation] : revealed,
  });
  const tasks = markerTaskContext(
    context,
    f,
    new Set([
      ...context.current().known,
      ...context.current().stations,
      ...context.current().charted,
      ...map.places.filter(({ identified }) => identified).map(({ id }) => id),
      ...revealed.map(({ id }) => id),
    ]),
    map.quests.flatMap((line) =>
      line.kind === "job" || line.kind === "story" ? [{ galaxy: f.galaxy, line }] : [],
    ),
  );
  const task = context.state().tasks[f.galaxy];
  // A tracked chart sale's held station takes the job tint.
  const chartStation = chartTrackStation(f);
  const trackFace = mapTrackFace(context, f);
  const repeatable = context.repeatablePlaces(f);
  const heart = context.friendHeart(f);
  const friend = context.friendTarget(f);
  const friendTarget = friend?.id;
  const projectedMap: LocalMap = {
    ...map,
    ...(friend?.area === undefined
      ? {}
      : { friendArea: { radius: friend.area, x: friend.x, y: friend.y } }),
    ...(CURRENTS.galaxies.includes(f.galaxy)
      ? { currents: () => exploredCurrents(flightWorldContext(f), f.galaxy, map.explored) }
      : {}),
    places: map.places.map((place) => {
      const links = tasks.links(place.id);
      const questLinks = links.flatMap(({ line }) => {
        const id =
          line.kind === "story"
            ? storyQuestId(f.galaxy, context.current().stage)
            : task && taskQuestId(f.galaxy, task);
        return id ? [{ id, label: line.text }] : [];
      });
      const category = tasks.category(
        place.id,
        place.objective || place.kind === "holodisk",
        place.job,
      );
      const tracked = trackFace(place);
      return {
        ...place,
        ...(questLinks.length ? { questLinks } : {}),
        ...(place.id === heart
          ? { friend: true as const }
          : repeatable.has(place.id)
            ? { repeatable: true as const }
            : {}),
        ...(tracked ? { tracked } : {}),
        taskCategory:
          (storyBoss(f.galaxy, place.id) && !storyBossOver(f.galaxy, context.current())) ||
          place.id === friendTarget
            ? "story"
            : place.id === chartStation && category === "generic"
              ? "job"
              : category,
      } satisfies MapPlace;
    }),
  };
  return { map: projectedMap, revealed, storyTargets: tasks.storyTargets };
}
