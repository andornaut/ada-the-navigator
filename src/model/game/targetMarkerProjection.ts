/**
 * The target-marker projection: each frame, the markers and edge chips of the targets Ada knows,
 * is guided to or senses, read from GameModel through a context it supplies once.
 */
import type { Rect } from "@andornaut/game-kit/runtime/rect";

import { huntsShip } from "../../data/jobs.ts";
import { isNeedleCourseStart } from "../../data/needle.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { radarRanges } from "../../data/ranges.ts";
import type { Vec } from "../../data/types.ts";
import { cloaked } from "../ai/index.ts";
import { bountyShipId } from "../bounty.ts";
import { edgeMarkerKind } from "../edgeMarkers.ts";
import { attacksAda } from "../flight/index.ts";
import { liveEnemy } from "../geography.ts";
import type { IndicatorTarget } from "../indicators.ts";
import type { RevealedMapPlace } from "../map.ts";
import { NEEDLE_ACTIVITY_TARGET } from "../needle/activity/index.ts";
import type { NeedleTrackedObjective } from "../needle/runtime/index.ts";
import type { PennyMarker, PennyPoint } from "../pennyMarkers.ts";
import { storyBossOver } from "../requiredCaptains.ts";
import type { ScanActionLead } from "../scanOutcomes.ts";
import {
  type TargetContribution,
  type TargetKnowledgeStore,
  TargetMarkerRegistry,
  type TargetObjectResolution,
  type TargetResolution,
} from "../targetMarkers.ts";
import { placeTarget } from "../targetSensing.ts";
import type { FlightState, GalaxyProgress, GameState, SpaceObject } from "../types.ts";
import { onScreen } from "../viewport.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../world/index.ts";
import { bossMarkerKind, storyBoss } from "./capitalBossPlacement.ts";
import { explorationSites } from "./explorationOffers.ts";
import { type MarkerTaskContext, markerTaskContext } from "./localMapProjection.ts";
import { knownTargetPlace, markerSensing, type MarkerSensingContext } from "./markerSensing.ts";
import {
  questTrackOwners,
  searchAreas,
  trackedMarkers,
  type TrackedTargetContext,
} from "./trackedTargets.ts";

/**
 * How far from Ada an actor's off-screen marker shows (gameplay/rules.md "Radar"): any distance
 * for an enemy that attacks her, the points of interest range for a required route guard or a boss
 * she has identified and for everything but an enemy, and the enemy range for the rest.
 */
function actorMarkerRange(flight: FlightState, identified: boolean, actor: SpaceObject): number {
  if (attacksAda(actor)) {
    return Infinity;
  }
  const { enemies, places } = radarRanges(flight.levels.radar);
  return actor.kind !== "enemy" ||
    (identified && (actor.routeId !== undefined || storyBoss(flight.galaxy, actor.id)))
    ? places
    : enemies;
}

/** Whether an enemy's hull is in view or its edge marker shows. */
export function enemyInSight(
  view: { readonly height: number; readonly width: number },
  flight: FlightState,
  identified: boolean,
  actor: SpaceObject,
): boolean {
  const world = flightWorldContext(flight);
  const point = worldPoint(world, flight.player, actor);
  return (
    onScreen(view, flight.player, { ...point, radius: actor.radius }) ||
    worldDistance(world, flight.player, actor) <= actorMarkerRange(flight, identified, actor)
  );
}

/** The live loaded enemies the radar marks though Ada has not identified them, in load order. */
function radarContacts(store: Pick<TargetKnowledgeStore, "get">, flight: FlightState): string[] {
  const world = flightWorldContext(flight);
  const contacts: string[] = [];
  for (const object of flight.objects) {
    if (
      liveEnemy(object) &&
      !object.enemy?.disabled &&
      store.get(object.id) !== "identified" &&
      worldDistance(world, flight.player, object) <= actorMarkerRange(flight, false, object)
    ) {
      contacts.push(object.id);
    }
  }
  return contacts;
}

/** What the target-marker projection reads from GameModel. */
export interface TargetMarkerContext {
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly flightIndicators: (
    flight: FlightState,
    job: IndicatorTarget | null,
    needle: NeedleTrackedObjective | null,
  ) => IndicatorTarget[];
  readonly jobIndicator: (flight: FlightState) => IndicatorTarget | null;
  readonly localMap: MarkerTaskContext;
  readonly markerPoint: (flight: FlightState, id: string) => PennyPoint | null;
  /** The frame's marker registry, which a projection that is not read-only updates. */
  readonly markerRegistry: TargetMarkerRegistry;
  readonly markerSensingContext: MarkerSensingContext;
  readonly markerStore: (flight: FlightState) => TargetKnowledgeStore;
  readonly needleMarkerObjective: (flight: FlightState) => NeedleTrackedObjective | null;
  /** The running projection's loaded objects by id, when one is indexing them. */
  readonly projection: () => { readonly objects?: ReadonlyMap<string, SpaceObject> } | null;
  readonly friendHeart: (flight: FlightState) => string | undefined;
  readonly repeatablePlaces: (flight: FlightState) => ReadonlySet<string>;
  readonly revealedPlaces: (flight: FlightState) => RevealedMapPlace[];
  readonly scanLeads: WeakMap<FlightState, ScanActionLead & { origin: Vec }>;
  readonly scannedSite: (id: string) => boolean;
  readonly state: () => GameState;
  readonly targetObject: (flight: FlightState, id: string) => TargetObjectResolution;
  readonly trackedTargets: TrackedTargetContext;
}

/**
 * One target-marker projection of the flight: every target Ada knows, is guided to or senses,
 * with its marker or edge chip in `area`. `readOnly` leaves the frame's marker registry as it was.
 */
export function projectTargetMarkers(
  model: TargetMarkerContext,
  f: FlightState,
  area: Rect,
  readOnly: boolean,
) {
  const progress = model.state().progress[f.galaxy];
  const store = model.markerStore(f);
  const heart = model.friendHeart(f);
  const repeatable = model.repeatablePlaces(f);
  // Every target, or only those that can change between frames (markerSensing).
  const { departed, examined, sensing } = readOnly
    ? { departed: new Set<string>(), examined: null, sensing: undefined }
    : markerSensing(model.markerSensingContext, store, f);
  // Each examined target's place in the store, and in the known list as a full read builds it.
  const ranks = new Map<string, number | undefined>();
  const rank = (id: string) => {
    if (!ranks.has(id)) {
      ranks.set(id, store.rank?.(id));
    }
    return ranks.get(id);
  };
  const places = new Map<string, readonly [number, number] | null>();
  const knownPlace = (id: string) => {
    if (!places.has(id)) {
      places.set(id, knownTargetPlace(model.markerSensingContext, f, store, rank(id), id));
    }
    return places.get(id)!;
  };
  const byPlace = (a: readonly number[], b: readonly number[]) =>
    a.reduce((order, value, index) => order || value - b[index]!, 0);
  // A full read's known list; a bounded one has its examined part, in the same order.
  const fullKnown = examined
    ? null
    : [
        ...new Set([
          ...progress.known,
          ...progress.stations,
          ...progress.charted,
          ...explorationSites(model.current(), f)
            .filter(({ id }) => model.scannedSite(id))
            .map(({ id }) => id),
          ...store.ids().filter((id) => store.get(id) === "identified"),
        ]),
      ];
  const knownIds: Pick<ReadonlySet<string>, "has"> = fullKnown
    ? new Set(fullKnown)
    : { has: (id) => knownPlace(id) !== null };
  const encounterIds =
    f.galaxy === 6 &&
    !progress.questComplete &&
    f.phantom?.phase === "flagship" &&
    f.phantom.enemyIds.includes(PHANTOM_FLAGSHIP)
      ? [PHANTOM_FLAGSHIP]
      : [];
  const job = model.jobIndicator(f);
  const needle = model.needleMarkerObjective(f);
  const indicators = new Map(
    model.flightIndicators(f, job, needle).map(({ id, kind }) => [id, kind]),
  );
  const revealed = model.revealedPlaces(f);
  const revealedIds = revealed.map(({ id }) => id);
  const indicatorIds = [...indicators.keys()];
  const contacts = radarContacts(store, f);
  const tasks = markerTaskContext(
    model.localMap,
    f,
    fullKnown
      ? new Set([...fullKnown, ...revealedIds])
      : { has: (id) => knownIds.has(id) || revealedIds.includes(id) },
  );
  const tracked = trackedMarkers(
    model.trackedTargets,
    f,
    knownIds,
    tasks.storyTargets,
    job,
    needle,
    revealed,
  );
  const searches = searchAreas(model.trackedTargets, f).filter(
    ({ id }) => !tracked.some((target) => target.id === id),
  );
  const lead = model.scanLeads.get(f);
  const leadTarget = lead && model.targetObject(f, lead.targetId);
  const activeLead =
    lead && leadTarget?.state === "present" && scanLeadAvailable(f, lead.origin, leadTarget.object)
      ? lead
      : undefined;
  // The indicated, encounter, revealed, tracked and scanned targets are read wherever they are.
  for (const id of [
    ...indicatorIds,
    ...encounterIds,
    ...revealedIds,
    ...tracked.map(({ id }) => id),
    ...searches.map(({ id }) => id),
    ...(activeLead ? [activeLead.targetId] : []),
  ]) {
    examined?.add(id);
  }
  // A full read takes candidates as known, stored, indicated, encounter, then revealed targets,
  // and the radar's contacts after them.
  const candidateOrder = (id: string): readonly number[] | null => {
    const place = knownPlace(id);
    const stored = rank(id);
    const lists = [indicatorIds, encounterIds, revealedIds];
    const listed = lists.findIndex((list) => list.includes(id));
    return place
      ? [0, ...place]
      : stored !== undefined
        ? [1, stored, 0]
        : listed >= 0
          ? [2 + listed, lists[listed]!.indexOf(id), 0]
          : null;
  };
  const known =
    fullKnown ??
    [...examined!]
      .filter((id) => knownPlace(id) !== null)
      .sort((a, b) => byPlace(knownPlace(a)!, knownPlace(b)!));
  const candidates = new Set([
    ...(fullKnown
      ? [...fullKnown, ...store.ids(), ...indicatorIds, ...encounterIds, ...revealedIds]
      : [...examined!]
          .filter((id) => candidateOrder(id) !== null)
          .sort((a, b) => byPlace(candidateOrder(a)!, candidateOrder(b)!))),
    ...contacts,
  ]);
  const categories = new Map<string, NonNullable<PennyMarker["taskCategory"]>>();
  const contributions: TargetContribution[] = [
    ...known.map((id) => ({ id, source: "ordinary" as const })),
    // Only a placed place takes knowledge: a site still held in its required plan saves none,
    // and the tracked waypoint marks it meanwhile.
    ...revealed
      .filter(({ id }) => model.markerPoint(f, id))
      .map(({ id }) => ({ disclosed: true, id, source: "quest" as const })),
  ];
  for (const { id } of searches) {
    contributions.push({ id, source: "quest" });
  }
  for (const id of contacts) {
    contributions.push({ id, source: "radar" });
  }
  if (activeLead) {
    contributions.push({
      id: activeLead.targetId,
      source: "scan",
    });
  } else if (lead && !readOnly) {
    model.scanLeads.delete(f);
  }
  for (const id of candidates) {
    const links = tasks.links(id);
    const indicator = indicators.get(id);
    const category = tasks.category(
      id,
      indicator === "objective" || indicator === "questItem" || indicator === "holodisk",
      indicator === "job",
    );
    categories.set(
      id,
      storyBoss(f.galaxy, id) && !storyBossOver(f.galaxy, progress) ? "story" : category,
    );
    if (links.length > 0) {
      contributions.push({ id, source: "quest" });
    }
    if (encounterIds.includes(id)) {
      const resolved = model.targetObject(f, id);
      if (
        resolved.state === "present" &&
        resolved.object.enemy &&
        !resolved.object.enemy.disabled &&
        !resolved.object.enemy.salvaged
      ) {
        const kind = edgeMarkerKind(resolved.object);
        if (kind === "guard" || kind === "heavy") {
          contributions.push({ disclosed: true, distant: true, id, source: "encounter" });
        }
      }
    }
  }
  const points = new Map<string, PennyPoint>();
  // These waypoints move or end without a load or a knowledge write.
  const moving = (id: string) =>
    id === "holodisk" || id.startsWith("job:") || id.startsWith("friend:");
  const place = (point: Vec | null, keep: boolean, id: string) => {
    if (sensing) {
      placeTarget(sensing, point, keep, id);
    }
  };
  // A known object that left the loaded objects without a retained record stays read until it
  // resolves again or Ada forgets it.
  const vanished = (id: string) =>
    moving(id) || departed.has(id) || sensing?.moving.has(id) === true;
  const task = model.state().tasks[f.galaxy];
  const bountyId =
    task?.kind === "job" && tracked.some(({ waypoint }) => huntsShip(waypoint?.jobType ?? ""))
      ? bountyShipId(task)
      : undefined;
  const resolvedIds = new Set<string>();
  const resolve = (id: string): TargetResolution => {
    resolvedIds.add(id);
    const resolved = model.targetObject(f, id);
    if (resolved.state === "removed") {
      place(null, false, id);
      return { state: "removed" };
    }
    const trackedTarget = tracked.find((target) => target.id === id);
    const waypoint = trackedTarget?.waypoint;
    const search = searches.find((area) => area.id === id);
    // A tracked bounty's or rematch's marker follows its ship, so the ship takes no second one.
    if (id === bountyId) {
      place(null, vanished(id), id);
      return { state: "unresolved" };
    }
    // A boss that has gone dark takes no marker until it starts to fade back in.
    if (resolved.state === "present" && cloaked(resolved.object.enemy)) {
      place(null, true, id);
      return { state: "unresolved" };
    }
    // Course flags stay physical places. Their flight guidance comes from the active course step.
    if (!trackedTarget && f.galaxy === 4 && isNeedleCourseStart(id)) {
      place(null, vanished(id), id);
      return { state: "unresolved" };
    }
    const point = waypoint ?? search?.waypoint ?? model.markerPoint(f, id);
    if (!point) {
      place(null, vanished(id), id);
      return { state: "unresolved" };
    }
    // A loaded object is read while it is loaded and once more after it unloads.
    const loaded = model.projection()?.objects?.has(id) === true;
    place(waypoint || loaded || moving(id) ? null : point, !loaded, id);
    points.set(id, point);
    const actor = resolved.state === "present" ? resolved.object : undefined;
    const identified = store.get(id) === "identified";
    return {
      identified: (!waypoint && !search && point.known) || identified,
      point,
      // A disabled ship, such as a wreck site's frigate or the surrendered flagship, fights no more.
      ...(actor
        ? {
            enemy: actor.kind === "enemy" && !actor.enemy?.disabled,
            range: actorMarkerRange(f, identified, actor),
          }
        : huntsShip(waypoint?.jobType ?? "")
          ? { enemy: true }
          : {}),
      state: "present",
      symbol: (!waypoint && actor && bossMarkerKind(f.galaxy, progress, actor)) || point.symbol,
      taskCategory: waypoint
        ? waypoint.symbol === "job" || waypoint.jobType || id === NEEDLE_ACTIVITY_TARGET
          ? "job"
          : "story"
        : (search?.category ?? categories.get(id) ?? "generic"),
      ...(search
        ? { zone: { label: search.label, revealed: true as const } }
        : point.zone
          ? { zone: { label: point.zone } }
          : {}),
    };
  };
  // Details use the same visibility rules without recording discoveries or retiring markers.
  const registry = readOnly ? new TargetMarkerRegistry() : model.markerRegistry;
  const markers = registry
    .evaluate(
      {
        area,
        player: f.player,
        range: radarRanges(f.levels.radar).places,
        resolve,
        store: readOnly ? { ...store, remove: () => {}, set: () => {} } : store,
        ...flightWorldContext(f),
        ...(tracked.length ? { tracked } : {}),
      },
      contributions,
      examined ?? undefined,
    )
    .flatMap((marker) => {
      const point = points.get(marker.id);
      if (!point) {
        return [];
      }
      if (!marker.identified && marker.trackedLabel !== undefined) {
        return [{ ...marker, category: "objective" as const, known: false }];
      }
      return [
        {
          ...point,
          ...marker,
          ...(marker.id === heart
            ? { friend: true as const }
            : repeatable.has(marker.id)
              ? { repeat: true as const }
              : {}),
        },
      ];
    });
  // An examined id the registry passed over is no target: only a write, a load or a
  // contribution makes it one again, and each of those has it read.
  for (const id of examined ?? []) {
    if (!resolvedIds.has(id)) {
      place(null, false, id);
    }
  }
  return {
    known: knownIds,
    markers,
    questTracks: questTrackOwners(tracked),
    storyTargets: tasks.storyTargets,
    waypoints: new Map(
      [...tracked, ...searches].flatMap(({ questId, waypoint }) =>
        questId && waypoint ? [[waypoint.id, questId] as const] : [],
      ),
    ),
  };
}

export function scanLeadAvailable(flight: FlightState, origin: Vec, object: SpaceObject): boolean {
  const enemy = object.enemy;
  if (!enemy || object.hp <= 0) {
    return false;
  }
  const world = flightWorldContext(flight);
  const { places } = radarRanges(flight.levels.radar);
  if (
    worldDistance(world, origin, object) > places ||
    worldDistance(world, flight.player, object) > places
  ) {
    return false;
  }
  return !enemy.disabled && enemy.packId?.startsWith("pack:") === true;
}
