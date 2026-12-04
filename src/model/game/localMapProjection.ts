import { CARTWHEEL_CLAIM, SUNFLOWER_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { ECONOMY } from "../../data/economy.ts";
import { BUILT } from "../../data/galaxies.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { ANDROMEDA_REDACT } from "../andromeda/index.ts";
import { capitalBossActor } from "../capitalBossEncounter.ts";
import { exploredStations } from "../exploredStations.ts";
import { hostileStationMapPlaces } from "../hostileStations/index.ts";
import { questItemDestination } from "../indicators.ts";
import { landmarkLabel, type LandmarkSite, landmarkSites } from "../landmarks.ts";
import {
  type AreaMapPlace,
  destinationSymbol,
  type LocalMap,
  localMap,
  type MapContext,
  type RevealedMapPlace,
  withinChartingRadius,
} from "../map.ts";
import { NEEDLE_CADENCE } from "../needle/runtime/index.ts";
import { type PhantomContext, phantomWaypoint } from "../phantom/index.ts";
import type { ProceduralPoi } from "../proceduralPois.ts";
import {
  leadIssuer,
  questDetails,
  type QuestEntry,
  storyQuestId,
  taskQuestId,
} from "../questDetails.ts";
import { type QuestObjectLink, questsForObject, taskMarkerCategory } from "../questObjectLinks.ts";
import { discoveryCacheGroup, isDiscoveryCachePickup } from "../stardustPlacement.ts";
import { flightStationContext } from "../stations/index.ts";
import type { TargetKnowledgeStore } from "../targetMarkers.ts";
import type { FlightState, GalaxyProgress, GameState, JobOffer, Vec } from "../types.ts";
import { storyBoss } from "./capitalBossPlacement.ts";

/**
 * The Local Map projection: every place near the explored area, the chapter waypoint, the quest
 * lines and the task colour of each place, read from GameModel through a context.
 */

/** What a marker's task colouring reads from GameModel. */
export interface MarkerTaskContext {
  readonly objectiveId: (galaxy: GalaxyNumber) => string | null;
  readonly questLines: (galaxy: GalaxyNumber) => Omit<QuestEntry, "locations">[];
  readonly state: () => GameState;
}

/** What the Local Map reads from GameModel. */
export interface LocalMapContext extends MarkerTaskContext {
  readonly chapterContext: () => PhantomContext | undefined;
  readonly content: GameContent;
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly destinationLabel: (id: string) => string;
  readonly destinations: () => readonly { readonly id: string; readonly label: string }[];
  readonly jobMapTarget: (flight: FlightState) => MapContext["job"];
  readonly jobObjective: () => string | null;
  readonly jobText: (job: JobOffer) => { readonly detail: string; readonly title: string };
  readonly keeperStationName: (galaxy: GalaxyNumber, id: string) => string;
  readonly label: (key: string) => string;
  readonly locatedProgress: (galaxy: GalaxyNumber) => GalaxyProgress;
  readonly markerStore: (flight: FlightState) => TargetKnowledgeStore;
  readonly objective: () => string;
  readonly placeLabel: (id: string) => string;
  readonly postedLeadIssuer: (galaxy: GalaxyNumber, id: string) => boolean;
  readonly repeatablePlaces: (flight: FlightState) => ReadonlySet<string>;
  readonly revealedPlaces: (flight: FlightState) => RevealedMapPlace[];
  readonly scannableSites: (flight: FlightState) => readonly (LandmarkSite | ProceduralPoi)[];
  readonly scannedSite: (id: string) => boolean;
  readonly trackedQuestIds: () => readonly string[];
  readonly whirlpoolDiskWaypoint: (flight: FlightState) => Vec | null;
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
  const story = BUILT.has(f.galaxy) && progress.introduced && !progress.resolved;
  const storyTargets = [context.objectiveId(f.galaxy), questItemDestination(progress)].filter(
    (id): id is string => typeof id === "string",
  );
  const questContext = {
    galaxy: f.galaxy,
    knownIds: known,
    quests: (task || story ? (quests ?? context.questLines(f.galaxy)) : []).filter(
      ({ galaxy, line }) => galaxy === f.galaxy && (line.kind === "story" ? story : task),
    ),
    storyTargets,
    ...(task ? { task } : {}),
  };
  return {
    category: (
      id: string,
      links: readonly QuestObjectLink[],
      currentStory: boolean,
      currentJob: boolean,
    ) =>
      taskMarkerCategory(
        links,
        story && (currentStory || storyTargets.includes(id)),
        Boolean(task && (currentJob || (task.kind === "job" && id === `job:${task.id}`))),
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
  objective: string | null,
): AreaMapPlace[] {
  const progress = context.current();
  const store = context.markerStore(f);
  const seen = (id: string) => store.get(id) === "identified";
  const places = new Map<string, AreaMapPlace>();
  for (const object of [...f.objects, ...Object.values(f.world.notables)]) {
    // The holodisk keeps its own disclosure: mapped once known, never as an unknown place.
    if (
      !object ||
      object.kind !== "destination" ||
      object.hp <= 0 ||
      (object.id === "holodisk" && !progress.known.includes(object.id)) ||
      places.has(object.id)
    ) {
      continue;
    }
    const { id, x, y } = object;
    places.set(id, {
      id,
      identified: progress.known.includes(id) || seen(id),
      kind: "destination",
      label: labels.get(id) ?? context.destinationLabel(id),
      symbol: destinationSymbol(id),
      x,
      y,
    });
  }
  for (const { id, x, y } of exploredStations(progress.explored, f)) {
    if (!places.has(id)) {
      places.set(id, {
        id,
        identified: progress.stations.includes(id) || seen(id),
        kind: "station",
        label:
          id === objective ? context.keeperStationName(f.galaxy, id) : context.label("station"),
        symbol: "station",
        x,
        y,
      });
    }
  }
  // A discovery cache once Ada has seen it on screen, until it is collected (gameplay/rules.md
  // "Pause"), with one chip for a cache's members.
  const caches = new Set<string>();
  for (const object of [...f.objects, ...Object.values(f.world.notables)]) {
    if (!object) {
      continue;
    }
    const cache = discoveryCacheGroup(ECONOMY, object) ?? object.id;
    if (
      isDiscoveryCachePickup(ECONOMY, object) &&
      object.hp > 0 &&
      seen(object.id) &&
      !caches.has(cache)
    ) {
      caches.add(cache);
      places.set(object.id, {
        id: object.id,
        identified: true,
        kind: "cache",
        label: context.label("mapStardustCache"),
        symbol: "stardust",
        x: object.x,
        y: object.y,
      });
    }
  }
  for (const site of context.scannableSites(f)) {
    if (!places.has(site.id)) {
      places.set(site.id, {
        id: site.id,
        identified: context.scannedSite(site.id) || seen(site.id),
        kind: "landmark",
        label:
          "opportunity" in site
            ? context.label(site.name)
            : landmarkLabel((key) => context.label(key), site),
        symbol: site.kind,
        x: site.x,
        y: site.y,
      });
    }
  }
  return [...places.values()];
}

/** The Local Map of the flight, with its quest lines, tracked targets and task colours. */
export function projectLocalMap(context: LocalMapContext, f: FlightState): LocalMap {
  const landmarks = landmarkSites(f.galaxy);
  const revealed = context.revealedPlaces(f);
  const labels = new Map(context.destinations().map(({ id, label }) => [id, label]));
  const objective = context.objectiveId(f.galaxy);
  const chapter = context.chapterContext();
  const waypoint = chapter && f.galaxy === 6 ? phantomWaypoint(chapter) : null;
  const boss = f.galaxy === 1 ? context.current().capitalBoss : undefined;
  const sunflowerWaypoint =
    boss?.phase === "resolved"
      ? {
          ...boss.site,
          id: SUNFLOWER_CAPITAL_BOSS.routeId,
          label: boss.cacheClaimed
            ? SUNFLOWER_CAPITAL_BOSS.chartLabel.route
            : SUNFLOWER_CAPITAL_BOSS.chartLabel.cache,
          objective: false,
          symbol: "destination" as const,
        }
      : boss?.phase === "active"
        ? {
            ...(capitalBossActor(f, SUNFLOWER_CAPITAL_BOSS.id)?.enemy?.home ?? boss.site),
            id: SUNFLOWER_CAPITAL_BOSS.id,
            label: SUNFLOWER_CAPITAL_BOSS.ship,
            objective: false,
            optionalEncounter: true as const,
            symbol: "destination" as const,
          }
        : undefined;
  const needle = f.galaxy === 4 ? context.current().capitalBoss : undefined;
  const redact = f.galaxy === 5 ? context.current().redact : undefined;
  const otherWaypoint =
    redact?.phase === "active"
      ? {
          ...redact.site,
          id: ANDROMEDA_REDACT.id,
          label: ANDROMEDA_REDACT.ship,
          objective: false,
          optionalEncounter: true as const,
          symbol: "destination" as const,
        }
      : needle?.phase === "active"
        ? {
            ...needle.site,
            id: NEEDLE_CADENCE.id,
            label: NEEDLE_CADENCE.ship,
            objective: false,
            optionalEncounter: true as const,
            symbol: "destination" as const,
          }
        : sunflowerWaypoint;
  const claim = f.galaxy === 2 ? context.current().claim : undefined;
  const optionalBossWaypoint =
    claim?.phase === "active" || claim?.phase === "resolved"
      ? {
          ...(claim.phase === "active" ? claim.site : claim.fieldSite),
          id: claim.phase === "active" ? CARTWHEEL_CLAIM.id : claim.fieldId,
          label: claim.phase === "active" ? CARTWHEEL_CLAIM.ship : CARTWHEEL_CLAIM.fieldLabel,
          objective: false,
          ...(claim.phase === "active" ? { optionalEncounter: true as const } : {}),
          symbol: "destination" as const,
        }
      : otherWaypoint;
  const map = localMap({
    ...flightStationContext(f),
    ...(waypoint
      ? {
          chapterWaypoint: {
            ...waypoint,
            id: PHANTOM_FLAGSHIP,
            label: context.label(PHANTOM_FLAGSHIP),
            objective: !context.current().questComplete,
            symbol: "destination" as const,
          },
        }
      : optionalBossWaypoint
        ? { chapterWaypoint: optionalBossWaypoint }
        : {}),
    areaPlaces: mapAreaPlaces(context, f, labels, objective),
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
      return labels.get(id) ?? id;
    },
    landmarks: {
      charted: landmarks
        .filter(({ id }) => context.current().charted.includes(id))
        .map((site) => ({
          id: site.id,
          kind: site.kind,
          label: landmarkLabel((key) => context.label(key), site),
          x: site.x,
          y: site.y,
        })),
      surveyTotal: landmarks.filter(withinChartingRadius).length,
      total: landmarks.length,
    },
    objective,
    progress: context.current(),
    quests: {
      ...questDetails(
        {
          galaxy: f.galaxy,
          jobText: (job) => context.jobText(job),
          label: (key) => context.label(key),
          miningMilestones: context.content.tuning.miningMilestones,
          placeLabel: (id) => context.placeLabel(id),
        },
        {
          flight: f,
          progress: context.locatedProgress(f.galaxy),
          ...(context.state().tasks[f.galaxy] ? { task: context.state().tasks[f.galaxy]! } : {}),
        },
      ),
      job: context.jobObjective(),
      story: context.objective(),
      storyComplete: context.current().resolved,
    },
    revealed,
  });
  const tasks = markerTaskContext(
    context,
    f,
    new Set([
      ...context.current().known,
      ...context.current().stations,
      ...context.current().charted,
      ...map.places.filter(({ kind }) => kind === "holodisk").map(({ id }) => id),
      ...revealed.map(({ id }) => id),
    ]),
    map.quests.flatMap((line) =>
      line.kind === "job" || line.kind === "story" ? [{ galaxy: f.galaxy, line }] : [],
    ),
  );
  const task = context.state().tasks[f.galaxy];
  // Tracking a lead takes its issuer as the objective (art/map.md "Symbols").
  const trackedJob = context.trackedQuestIds().find((id) => leadIssuer(f.galaxy, id) !== null);
  const trackedLead = trackedJob && leadIssuer(f.galaxy, trackedJob);
  const repeatable = context.repeatablePlaces(f);
  return {
    ...map,
    places: map.places.map((place) => {
      const pendingJobLead =
        place.kind === "station" &&
        place.identified &&
        context.postedLeadIssuer(f.galaxy, place.id);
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
        links,
        place.objective || place.kind === "holodisk",
        place.job,
      );
      return {
        ...place,
        ...(pendingJobLead
          ? { label: context.keeperStationName(f.galaxy, place.id), pendingJobLead: true as const }
          : {}),
        ...(pendingJobLead && place.id === trackedLead ? { objective: true } : {}),
        ...(questLinks.length ? { questLinks } : {}),
        ...(repeatable.has(place.id) ? { repeatable: true as const } : {}),
        taskCategory: storyBoss(f.galaxy, place.id)
          ? "story"
          : pendingJobLead && category === "generic"
            ? "job"
            : category,
      };
    }),
  };
}
