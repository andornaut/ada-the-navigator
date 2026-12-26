/**
 * Which targets a marker projection evaluates: the sensing GameModel keeps for each flight between
 * projections, and a known target's place in the projection's known list.
 */
import { radarRanges } from "../../data/ranges.ts";
import type { LandmarkSite } from "../landmarks.ts";
import { takeKnowledgeChanges } from "../markerBindings.ts";
import type { ProceduralPoi } from "../proceduralPois.ts";
import type { TargetKnowledgeStore } from "../targetMarkers.ts";
import {
  firstIndex,
  newTargetSensing,
  sameEpoch,
  type SiteIndex,
  type TargetSensing,
} from "../targetSensing.ts";
import type { FlightState, GalaxyProgress, GameState } from "../types.ts";
import { flightEncounterSeed, flightWorldContext } from "../world/index.ts";

/** What marker sensing reads from GameModel. */
export interface MarkerSensingContext {
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly scannedSite: (id: string) => boolean;
  /** What each flight's marker projections keep between frames. */
  readonly sensings: WeakMap<FlightState, TargetSensing>;
  readonly siteIndexOf: (flight: FlightState) => SiteIndex<LandmarkSite | ProceduralPoi>;
  readonly state: () => GameState;
}

/**
 * The targets a projection must evaluate (null for every one) and what the flight keeps between
 * projections. Between frames a target's knowledge or marker can change only if it lies within
 * the marker range, is an enemy the radar marks, moves, is or was just loaded, had its knowledge written or just became
 * known; any other change (the epoch) evaluates every target, as each frame once did.
 */
export function markerSensing(
  model: MarkerSensingContext,
  store: TargetKnowledgeStore,
  f: FlightState,
): { departed: ReadonlySet<string>; examined: Set<string> | null; sensing: TargetSensing } {
  const progress = model.state().progress[f.galaxy];
  const lists = [progress.known, progress.stations, progress.charted];
  const world = flightWorldContext(f);
  const epoch = [
    progress,
    model.current(),
    model.current().charted,
    model.current().explorationSites,
    store.scope,
    progress.markerKnowledge,
    f.markerActors,
    flightEncounterSeed(f),
    world.worldSide,
    model.siteIndexOf(f),
    ...lists,
  ];
  const changed = takeKnowledgeChanges(store.scope);
  const loaded = new Set(f.objects.map(({ id }) => id));
  const previous = model.sensings.get(f);
  const departed = new Set([...(previous?.loaded ?? [])].filter((id) => !loaded.has(id)));
  if (
    !previous ||
    !sameEpoch(previous.epoch, epoch) ||
    lists.some((list, index) => list.length < previous.lengths[index]!)
  ) {
    const sensing = newTargetSensing(
      world,
      epoch,
      lists.map(({ length }) => length),
    );
    sensing.loaded = loaded;
    model.sensings.set(f, sensing);
    return { departed, examined: null, sensing };
  }
  const examined = new Set([
    ...changed,
    ...previous.grid.near(radarRanges(f.levels.radar).places, f.player),
    ...previous.moving,
    ...previous.loaded,
    ...loaded,
  ]);
  lists.forEach((list, index) => {
    for (let at = previous.lengths[index]!; at < list.length; at++) {
      examined.add(list[at]!);
    }
    previous.lengths[index] = list.length;
  });
  previous.loaded = loaded;
  return { departed, examined, sensing: previous };
}

/**
 * A known target's place in a full projection's known list, as its part (progress.known,
 * stations, charted, scanned sites, identified knowledge) and its index there; null for a
 * target Ada does not know. `rank` is its place in the store, if it is stored.
 */
export function knownTargetPlace(
  model: MarkerSensingContext,
  f: FlightState,
  store: TargetKnowledgeStore,
  rank: number | undefined,
  id: string,
): readonly [number, number] | null {
  const progress = model.state().progress[f.galaxy];
  const lists = [progress.known, progress.stations, progress.charted];
  for (let part = 0; part < lists.length; part++) {
    const index = firstIndex(lists[part]!, id);
    if (index !== undefined) {
      return [part, index];
    }
  }
  const site = model.siteIndexOf(f).siteOrder.get(id);
  if (site !== undefined && model.scannedSite(id)) {
    return [3, site];
  }
  return rank !== undefined && store.get(id) === "identified" ? [4, rank] : null;
}
