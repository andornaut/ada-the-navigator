import { type Rect, rectContains } from "@andornaut/game-kit/runtime/rect";

import type { MapSymbol } from "../data/destinations.ts";
import type { BossMarkerKind, EdgeMarkerKind } from "../data/edgeMarkers.ts";
import type { TaskCategory } from "../data/taskCategories.ts";
import type { Vec } from "../data/types.ts";
import { gameAreaPoint } from "./edgeMarkers.ts";
import { recordTargetKnowledge } from "./targetKnowledgeStore.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { worldPoint } from "./world/index.ts";

export type TargetKnowledge = "sensed" | "identified";
/** Galaxy-scoped knowledge; positions and existence are reconstructed from world authority. */
export type TargetKnowledgeRecord = Record<string, TargetKnowledge>;
export type TargetSymbol = BossMarkerKind | EdgeMarkerKind | MapSymbol;
/** "radar" marks an unseen enemy as the enemy it is, and records no knowledge of it. */
type TargetContributor = "ordinary" | "sensed" | "quest" | "encounter" | "radar" | "scan";
export type TargetContribution = {
  readonly disclosed?: boolean;
  readonly id: string;
} & (
  | { readonly source: Exclude<TargetContributor, "encounter"> }
  | { readonly distant: boolean; readonly source: "encounter" }
);
export type TargetResolution =
  | { readonly state: "removed" | "unresolved" }
  | {
      /** A ship that fights: on screen it shows no marker, and no label when tracked. */
      readonly enemy?: boolean;
      readonly identified: boolean;
      readonly point: Vec;
      /** Its off-screen marker range; absent, the view's. */
      readonly range?: number;
      readonly state: "present";
      readonly symbol: TargetSymbol;
      readonly taskCategory?: TaskCategory;
      /**
       * A place Ada works inside, whose marker stays on screen under this label. A revealed one is
       * marked without any knowledge of it.
       */
      readonly zone?: { readonly label: string; readonly revealed?: true };
    };
export type TargetObjectResolution =
  | { readonly state: "removed" | "unresolved" }
  | { readonly object: SpaceObject; readonly state: "present" };

/** Missing runtime or retained state is never a destruction event. */
export function resolveTargetObject(
  flight: Pick<FlightState, "objects" | "world">,
  id: string,
): TargetObjectResolution {
  return resolveLoadedTarget(
    flight.objects.find((object) => object.id === id),
    flight,
    id,
  );
}

/** The flight's loaded objects by id, each id's first, as resolveTargetObject finds them. */
export function loadedObjectsById(
  flight: Pick<FlightState, "objects">,
): ReadonlyMap<string, SpaceObject> {
  const byId = new Map<string, SpaceObject>();
  for (const object of flight.objects) {
    if (!byId.has(object.id)) {
      byId.set(object.id, object);
    }
  }
  return byId;
}

/** resolveTargetObject with the loaded objects looked up in `loaded`, from loadedObjectsById. */
export function resolveIndexedTarget(
  loaded: ReadonlyMap<string, SpaceObject>,
  flight: Pick<FlightState, "world">,
  id: string,
): TargetObjectResolution {
  return resolveLoadedTarget(loaded.get(id), flight, id);
}

function resolveLoadedTarget(
  loaded: SpaceObject | undefined,
  flight: Pick<FlightState, "world">,
  id: string,
): TargetObjectResolution {
  if (loaded) {
    return loaded.hp > 0 ? { object: loaded, state: "present" } : { state: "removed" };
  }
  if (!Object.hasOwn(flight.world.notables, id)) {
    return { state: "unresolved" };
  }
  const retained = flight.world.notables[id];
  return retained && retained.hp > 0
    ? { object: retained, state: "present" }
    : { state: "removed" };
}

export interface TargetMarker extends Vec {
  readonly id: string;
  readonly identified: boolean;
  readonly symbol: TargetSymbol;
  readonly taskCategory?: TaskCategory;
  readonly trackedLabel?: string;
  /** An untracked zone's label. */
  readonly zoneLabel?: string;
  readonly onScreen?: boolean;
}
export interface TrackedTarget {
  /** Its track's task tint, or generic for a manual map point. */
  readonly category: TaskCategory;
  /** Can guide to a sensed point without disclosing it. */
  readonly manual?: true;
  readonly id: string;
  readonly label: string;
  /** A route briefing can disclose a waypoint without identifying a world object. */
  readonly revealed?: boolean;
}
interface TargetRegistryView {
  readonly area: Rect;
  readonly player: Vec;
  /** The off-screen marker range of a target whose resolution names none. */
  readonly range: number;
  readonly resolve: (id: string) => TargetResolution;
  /** The tracked targets, one per track and never two on one place. */
  readonly tracked?: readonly TrackedTarget[];
  readonly worldSide?: number;
}
export interface TargetKnowledgeStore {
  readonly scope: object;
  get(id: string): TargetKnowledge | undefined;
  ids(): readonly string[];
  /** `id`'s place in ids(), or undefined when ids() lacks it; absent, ids() orders. */
  rank?(id: string): number | undefined;
  remove(id: string): void;
  set(id: string, knowledge: TargetKnowledge): void;
}
interface TargetRegistryContext extends TargetRegistryView {
  readonly knowledge: TargetKnowledgeRecord;
}
interface TargetRegistryStoreContext extends TargetRegistryView {
  readonly store: TargetKnowledgeStore;
}
type TargetKnowledgeContext =
  Pick<TargetRegistryContext, "knowledge"> | Pick<TargetRegistryStoreContext, "store">;
interface TargetRegistryEntry {
  readonly contributors: Set<TargetContributor>;
  readonly id: string;
  marker: TargetMarker | null;
  /** Its place among the registry's entries, which keep the order they were added in. */
  readonly order: number;
}

/** One identity survives range, narration and materialization changes in the same galaxy. */
export class TargetMarkerRegistry {
  private scope: object | null = null;
  private readonly targets = new Map<string, TargetRegistryEntry>();
  private added = 0;

  entries(): readonly TargetRegistryEntry[] {
    return [...this.targets.values()];
  }

  /** `id`'s entry order, or undefined without an entry. */
  order(id: string): number | undefined {
    return this.targets.get(id)?.order;
  }

  /**
   * The targets of `among` a full evaluation takes, in its order: known ones in the store's order,
   * then registered ones in entry order, then contributed ones in contribution order, then the
   * tracked ones.
   */
  private ordered(
    store: TargetKnowledgeStore,
    grouped: ReadonlyMap<string, unknown>,
    tracked: readonly string[],
    among: Iterable<string>,
  ): string[] {
    const stored = store.rank
      ? (id: string) => store.rank!(id)
      : (
          (ranks) => (id: string) =>
            ranks.get(id)
        )(new Map(store.ids().map((id, rank) => [id, rank])));
    const contributed = new Map([...grouped.keys()].map((id, index) => [id, index]));
    const keyed: [string, number, number][] = [];
    for (const id of new Set(among)) {
      const rank = stored(id);
      const order = this.targets.get(id)?.order;
      const index = contributed.get(id);
      if (rank !== undefined) {
        keyed.push([id, 0, rank]);
      } else if (order !== undefined) {
        keyed.push([id, 1, order]);
      } else if (index !== undefined) {
        keyed.push([id, 2, index]);
      } else if (tracked.includes(id)) {
        keyed.push([id, 3, tracked.indexOf(id)]);
      }
    }
    return keyed.sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([id]) => id);
  }

  /** Explicit destruction/removal uses the same ledger and does not depend on a UI read. */
  forget(context: TargetKnowledgeContext, id: string): void {
    this.bind(context).remove(id);
    this.targets.delete(id);
  }

  private bind(context: TargetKnowledgeContext): TargetKnowledgeStore {
    const store = "store" in context ? context.store : recordTargetKnowledge(context.knowledge);
    if (store.scope !== this.scope) {
      this.targets.clear();
      this.scope = store.scope;
    }
    return store;
  }

  /**
   * Evaluates every known, registered, contributed and tracked target, or only those of them in
   * `among`, in the same order, for a caller that knows every other target would leave its
   * knowledge, entry and marker as they are.
   */
  evaluate(
    context: TargetRegistryContext | TargetRegistryStoreContext,
    contributions: readonly TargetContribution[],
    among?: Iterable<string>,
  ): TargetMarker[] {
    const store = this.bind(context);
    const grouped = new Map<string, TargetContribution[]>();
    for (const contribution of contributions) {
      const group = grouped.get(contribution.id) ?? [];
      group.push(contribution);
      grouped.set(contribution.id, group);
    }
    const trackedIds = (context.tracked ?? []).map(({ id }) => id);
    const ids = among
      ? this.ordered(store, grouped, trackedIds, among)
      : new Set([...store.ids(), ...this.targets.keys(), ...grouped.keys()]);
    if (ids instanceof Set) {
      for (const id of trackedIds) {
        ids.add(id);
      }
    }
    const markers: TargetMarker[] = [];
    for (const id of ids) {
      const resolution = context.resolve(id);
      if (resolution.state === "removed") {
        store.remove(id);
        this.targets.delete(id);
        continue;
      }
      const group = grouped.get(id) ?? [];
      const sensed = group.some(({ source }) => source === "sensed");
      const disclosed = group.some(
        ({ disclosed, source }) =>
          disclosed && (source === "quest" || source === "encounter" || source === "scan"),
      );
      const radar = group.some(({ source }) => source === "radar");
      const seen = resolution.state === "present" && resolution.identified;
      const known = store.get(id);
      const trackedTarget = context.tracked?.find((target) => target.id === id);
      const tracked =
        trackedTarget &&
        (known === "identified" ||
          seen ||
          disclosed ||
          trackedTarget.revealed ||
          trackedTarget.manual)
          ? trackedTarget
          : undefined;
      const zone = resolution.state === "present" && !tracked ? resolution.zone : undefined;
      if (!known && !sensed && !disclosed && !radar && !seen && !tracked && !zone?.revealed) {
        this.targets.delete(id);
        continue;
      }
      const knowledge =
        known === "identified" || disclosed || seen ? "identified" : sensed ? "sensed" : known;
      if (knowledge && knowledge !== known) {
        store.set(id, knowledge);
      }
      let entry = this.targets.get(id);
      if (!entry) {
        entry = { contributors: new Set(), id, marker: null, order: this.added++ };
        this.targets.set(id, entry);
      }
      entry.contributors.clear();
      for (const { source } of group) {
        entry.contributors.add(source);
      }
      entry.marker = null;
      // Unresolved means hidden, not removed. Unloaded targets resolve from authoritative world facts.
      if (resolution.state !== "present") {
        continue;
      }
      const point = worldPoint(context, context.player, resolution.point);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        continue;
      }
      const far = group.some(
        (contribution) => contribution.source === "encounter" && contribution.distant,
      );
      if (
        !far &&
        !tracked &&
        Math.hypot(point.x - context.player.x, point.y - context.player.y) >
          (resolution.range ?? context.range)
      ) {
        continue;
      }
      const at = gameAreaPoint(context.player, point);
      const { area } = context;
      // The area's edges count as on screen.
      const onScreen = rectContains(area, { ...at, height: 0, width: 0 });
      const scanLead = group.some(({ source }) => source === "scan");
      const labelled = onScreen && resolution.enemy ? undefined : tracked;
      const identified = Boolean(
        (tracked && (!tracked.manual || tracked.revealed)) ||
        zone?.revealed ||
        knowledge === "identified" ||
        radar,
      );
      const zoneLabel = identified ? zone?.label : undefined;
      if (onScreen && !labelled && !scanLead && zoneLabel === undefined) {
        continue;
      }
      entry.marker = {
        id,
        identified,
        symbol: tracked?.manual && !identified ? "destination" : resolution.symbol,
        // A tracked highlight takes its track's tint (gameplay/quests.md "Tracked quest objective").
        ...(tracked
          ? { taskCategory: tracked.category }
          : resolution.taskCategory
            ? { taskCategory: resolution.taskCategory }
            : {}),
        ...(scanLead ? { onScreen } : {}),
        ...(labelled ? { onScreen, trackedLabel: labelled.label } : {}),
        ...(zoneLabel === undefined ? {} : { onScreen, zoneLabel }),
        x: point.x,
        y: point.y,
      };
      markers.push(entry.marker);
    }
    return markers;
  }
}
