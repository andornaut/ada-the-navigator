import { markerActorTracked, validMarkerActors } from "./markerKnowledge.ts";
import {
  deleteFromRecord,
  recordRank,
  scopedTargetKnowledge,
  writeRecord,
} from "./targetKnowledgeStore.ts";
import type { TargetKnowledgeStore } from "./targetMarkers.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";
import { flightEncounterSeed } from "./world/index.ts";

const scopes = new WeakMap<FlightState, WeakMap<GalaxyProgress, object>>();
/** The ids each scope's stores have written or removed since its changes were last taken. */
const changes = new WeakMap<object, Set<string>>();

function changed(scope: object, id: string): void {
  let ids = changes.get(scope);
  if (!ids) {
    ids = new Set();
    changes.set(scope, ids);
  }
  ids.add(id);
}

/** The ids written or removed through `scope`'s stores since the last call, which clears them. */
export function takeKnowledgeChanges(scope: object): readonly string[] {
  const ids = changes.get(scope);
  if (!ids?.size) {
    return [];
  }
  changes.delete(scope);
  return [...ids];
}

/** Bind the actual optional save fields, creating a ledger only when knowledge changes. */
export function markerKnowledgeStore(
  progress: GalaxyProgress,
  flight: FlightState,
  geographic: (id: string) => boolean,
): TargetKnowledgeStore {
  let byProgress = scopes.get(flight);
  if (!byProgress) {
    byProgress = new WeakMap();
    scopes.set(flight, byProgress);
  }
  let scope = byProgress.get(progress);
  if (!scope) {
    scope = {};
    byProgress.set(progress, scope);
  }
  const owner = scope;
  const actors: TargetKnowledgeStore = {
    get: (id) => (markerActorTracked(flight, id) ? flight.markerActors?.knowledge[id] : undefined),
    ids: () =>
      validMarkerActors(flight, flight.markerActors)
        ? Object.keys(flight.markerActors.knowledge)
        : [],
    // A record written through these stores stays valid, so membership stands for ids()'s check.
    rank: (id) =>
      markerActorTracked(flight, id) ? recordRank(flight.markerActors!.knowledge, id) : undefined,
    remove: (id) => {
      if (markerActorTracked(flight, id)) {
        deleteFromRecord(flight.markerActors!.knowledge, id);
        changed(owner, id);
      }
    },
    scope,
    set: (id, knowledge) => {
      if (!validMarkerActors(flight, flight.markerActors)) {
        flight.markerActors = { encounterSeed: flightEncounterSeed(flight), knowledge: {} };
      }
      writeRecord(flight.markerActors.knowledge, knowledge, id);
      changed(owner, id);
    },
  };
  const sites: TargetKnowledgeStore = {
    get: (id) =>
      progress.markerKnowledge && Object.hasOwn(progress.markerKnowledge, id)
        ? progress.markerKnowledge[id]
        : undefined,
    ids: () => Object.keys(progress.markerKnowledge ?? {}),
    rank: (id) => (progress.markerKnowledge ? recordRank(progress.markerKnowledge, id) : undefined),
    remove: (id) => {
      if (progress.markerKnowledge) {
        deleteFromRecord(progress.markerKnowledge, id);
        changed(owner, id);
      }
    },
    scope,
    set: (id, knowledge) => {
      writeRecord((progress.markerKnowledge ??= {}), knowledge, id);
      changed(owner, id);
    },
  };
  return scopedTargetKnowledge({ actors, geographic, scope, sites });
}
