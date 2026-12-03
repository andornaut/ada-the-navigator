import type {
  TargetKnowledge,
  TargetKnowledgeRecord,
  TargetKnowledgeStore,
} from "./targetMarkers.ts";

/** Each record's ids by insertion order, kept in step with writes made through a store. */
const orders = new WeakMap<
  TargetKnowledgeRecord,
  { readonly ranks: Map<string, number>; next: number }
>();

/** `id`'s place in Object.keys(record), or undefined when the record lacks it. */
export function recordRank(record: TargetKnowledgeRecord, id: string): number | undefined {
  if (!Object.hasOwn(record, id)) {
    return undefined;
  }
  let order = orders.get(record);
  // A write that bypassed the stores leaves an id unranked: read the order afresh.
  if (!order?.ranks.has(id)) {
    const ids = Object.keys(record);
    order = { next: ids.length, ranks: new Map(ids.map((key, rank) => [key, rank])) };
    orders.set(record, order);
  }
  return order.ranks.get(id);
}

/** Writes `knowledge` for `id` and keeps the record's order. */
export function writeRecord(
  record: TargetKnowledgeRecord,
  knowledge: TargetKnowledge,
  id: string,
): void {
  const order = orders.get(record);
  if (order && !Object.hasOwn(record, id)) {
    order.ranks.set(id, order.next++);
  }
  record[id] = knowledge;
}

/** Deletes `id` and keeps the record's order. */
export function deleteFromRecord(record: TargetKnowledgeRecord, id: string): void {
  orders.get(record)?.ranks.delete(id);
  delete record[id];
}

/** The existing record facade uses the record itself as its stable scope identity. */
export function recordTargetKnowledge(record: TargetKnowledgeRecord): TargetKnowledgeStore {
  return {
    get: (id) => (Object.hasOwn(record, id) ? record[id] : undefined),
    ids: () => Object.keys(record),
    rank: (id) => recordRank(record, id),
    remove: (id) => {
      deleteFromRecord(record, id);
    },
    scope: record,
    set: (id, knowledge) => {
      writeRecord(record, knowledge, id);
    },
  };
}
export interface TargetKnowledgeScopes {
  /** Already selected by the owner's shared epoch helper; this adapter does not validate epochs. */
  readonly actors: TargetKnowledgeStore;
  readonly geographic: (id: string) => boolean;
  /** Stable for the active geography/encounter pair, replaced on a scope change. */
  readonly scope: object;
  readonly sites: TargetKnowledgeStore;
}

/** Site ranks come first; an actor's follows every possible site rank. */
const ACTOR_RANKS = 2 ** 32;

/** Writes through to the owner's actual ledgers without flattening them into a detached copy. */
export function scopedTargetKnowledge(context: TargetKnowledgeScopes): TargetKnowledgeStore {
  const { actors, sites } = context;
  const record = (id: string) => (context.geographic(id) ? sites : actors);
  return {
    get: (id): TargetKnowledge | undefined => record(id).get(id),
    ids: () => [...new Set([...sites.ids(), ...actors.ids()])],
    rank: (id) => {
      const site = sites.rank?.(id);
      if (site !== undefined) {
        return site;
      }
      const actor = actors.rank?.(id);
      return actor === undefined ? undefined : ACTOR_RANKS + actor;
    },
    remove: (id) => {
      record(id).remove(id);
    },
    scope: context.scope,
    set: (id, knowledge) => {
      record(id).set(id, knowledge);
    },
  };
}
