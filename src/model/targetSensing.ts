import { TARGET_MARKER_RANGE } from "../data/targetMarkers.ts";
import type { Vec } from "../data/types.ts";
import { TargetGrid } from "./targetGrid.ts";
import type { WorldCellContext } from "./world/index.ts";

/**
 * What a flight's marker projections keep between frames so that one reads only the targets
 * that can change: those within the marker range, the moving ones and those whose knowledge
 * changed. Any change to what else decides a target's knowledge (the epoch) starts afresh.
 */
export interface TargetSensing {
  /** The values whose change requires evaluating every target again (sameEpoch). */
  readonly epoch: readonly unknown[];
  /** The appended lists' lengths when last read: progress.known, stations and charted. */
  readonly lengths: number[];
  /** Targets at a fixed position, by it. */
  readonly grid: TargetGrid;
  /** Targets read every time: waypoints, hunt spots and the holodisk, wherever they are. */
  readonly moving: Set<string>;
  /**
   * The ids of the objects loaded at the last projection or at any flight step since, to read
   * again once they unload.
   */
  loaded: Set<string>;
}

export function newTargetSensing(
  context: WorldCellContext,
  epoch: readonly unknown[],
  lengths: readonly number[],
): TargetSensing {
  return {
    epoch,
    grid: new TargetGrid(context, TARGET_MARKER_RANGE),
    lengths: [...lengths],
    loaded: new Set(),
    moving: new Set(),
  };
}

export function sameEpoch(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * Records where an evaluated target is: `point` for one fixed there, or null with `moving` for
 * one read every time, or null alone for one that only a change of epoch, a load or a knowledge
 * write can bring back.
 */
export function placeTarget(
  sensing: TargetSensing,
  point: Vec | null,
  moving: boolean,
  id: string,
): void {
  if (point) {
    sensing.grid.file(0, point, id);
  } else {
    sensing.grid.unfile(id);
  }
  if (moving && !point) {
    sensing.moving.add(id);
  } else {
    sensing.moving.delete(id);
  }
}

/** Each list's first index of each id, extended as the list grows. */
const listIndexes = new WeakMap<
  readonly string[],
  { readonly first: Map<string, number>; read: number }
>();

/** `id`'s first index in `list`, or undefined; lists are only appended to in place. */
export function firstIndex(list: readonly string[], id: string): number | undefined {
  let index = listIndexes.get(list);
  if (!index || index.read > list.length) {
    index = { first: new Map(), read: 0 };
    listIndexes.set(list, index);
  }
  for (; index.read < list.length; index.read++) {
    const entry = list[index.read]!;
    if (!index.first.has(entry)) {
      index.first.set(entry, index.read);
    }
  }
  return index.first.get(id);
}

/** A flight's scannable sites, landmarks then exploration sites, by id and by position. */
export interface SiteIndex<Site extends Vec & { readonly id: string }> {
  readonly landmarks: readonly Site[];
  readonly sites: readonly Site[];
  readonly worldSide: number | undefined;
  readonly list: readonly Site[];
  /** Each id's first site in the list. */
  readonly byId: ReadonlyMap<string, Site>;
  /** Each exploration site id's first index among the exploration sites. */
  readonly siteOrder: ReadonlyMap<string, number>;
  /** Each site's list index, by position. */
  readonly grid: TargetGrid;
}

/** `previous` while it indexes the same sites, else a new index of them. */
export function siteIndex<Site extends Vec & { readonly id: string }>(
  context: WorldCellContext,
  previous: SiteIndex<Site> | undefined,
  landmarks: readonly Site[],
  sites: readonly Site[],
): SiteIndex<Site> {
  if (
    previous &&
    previous.worldSide === context.worldSide &&
    (previous.sites === sites || (!previous.sites.length && !sites.length)) &&
    previous.landmarks.length === landmarks.length &&
    previous.landmarks.every((site, index) => site === landmarks[index])
  ) {
    return previous;
  }
  const list = sites.length ? [...landmarks, ...sites] : landmarks;
  const byId = new Map<string, Site>();
  const grid = new TargetGrid(context, TARGET_MARKER_RANGE);
  list.forEach((site, index) => {
    if (!byId.has(site.id)) {
      byId.set(site.id, site);
    }
    grid.file(index, site, String(index));
  });
  const siteOrder = new Map<string, number>();
  sites.forEach(({ id }, index) => {
    if (!siteOrder.has(id)) {
      siteOrder.set(id, index);
    }
  });
  return { byId, grid, landmarks, list, siteOrder, sites, worldSide: context.worldSide };
}

/** The list indexes of the sites in the cells within `radius` of `point`, ascending. */
export function siteIndexesNear<Site extends Vec & { readonly id: string }>(
  index: SiteIndex<Site>,
  radius: number,
  point: Vec,
): number[] {
  return index.grid.near(radius, point).map(Number);
}
