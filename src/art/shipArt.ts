import type { Vec } from "../data/types.ts";
import { headingIndex } from "../lib/index.ts";
import { SHIP_HEADINGS } from "../model/index.ts";

export interface ShipAsset {
  directionIndex?: number;
  displayHeight?: number;
  displayWidth?: number;
  id: string;
  /** The paint scheme of a painted idle frame; Classic frames have none. */
  paint?: string;
  pivot: Vec;
}

// Ship heading 4k of SHIP_HEADINGS (64) faces enemy heading k of ENEMY_HEADINGS (16).
const IDLE = /^ship-\d+$/;

/**
 * Whether every one of the 64 idle headings is present, so the sprite can snap to the nearest.
 * Thrust frames are optional; painted entries and legacy aliases do not count.
 */
export function hasShipHeadings(assets: readonly ShipAsset[]): boolean {
  const indices = new Set<number>();
  for (const asset of assets) {
    if (IDLE.test(asset.id) && asset.paint === undefined) {
      const index = asset.directionIndex;
      if (
        !Number.isInteger(index) ||
        index! < 0 ||
        index! >= SHIP_HEADINGS ||
        Number(asset.id.slice(5)) !== index ||
        indices.has(index!)
      ) {
        return false;
      }
      indices.add(index!);
    }
  }
  return Array.from({ length: SHIP_HEADINGS }, (_, index) => indices.has(index)).every(Boolean);
}

/** The nearest of the 64 hull headings. Aim and movement stay continuous. */
export function selectShipAsset<T extends ShipAsset>(
  assets: readonly T[],
  facing: Vec,
): T | undefined {
  if (!hasShipHeadings(assets)) {
    return undefined;
  }
  const direction = headingIndex(SHIP_HEADINGS, facing);
  return assets.find(
    (asset) =>
      IDLE.test(asset.id) && asset.paint === undefined && asset.directionIndex === direction,
  );
}

/** A paint scheme's idle frames, which load only while that scheme is in use. */
export function paintFrames<T extends ShipAsset>(assets: readonly T[], paint: string): T[] {
  return assets.filter((asset) => asset.paint === paint);
}

const THRUST = /^ship-thrust(?:-\d+)?$/;

/** Painted hulls load on demand. Legacy thrust frames are unused. */
export function skipShipPreload(asset: { readonly id: string; readonly paint?: string }): boolean {
  return asset.paint !== undefined || THRUST.test(asset.id);
}

/** The idle frames of one asset list by heading: Classic's, and each paint scheme's. */
interface ShipFrames<T> {
  readonly classic: ReadonlyMap<number, T>;
  readonly complete: boolean;
  readonly painted: ReadonlyMap<string, ReadonlyMap<number, T>>;
}

// An asset list is replaced, never changed, so its frames are indexed once: the flight asks for
// a frame every frame, from a list that also holds every other loaded asset.
const shipFrames = new WeakMap<readonly ShipAsset[], ShipFrames<ShipAsset>>();

function framesOf<T extends ShipAsset>(assets: readonly T[]): ShipFrames<T> {
  let frames = shipFrames.get(assets) as ShipFrames<T> | undefined;
  if (!frames) {
    const classic = new Map<number, T>();
    const painted = new Map<string, Map<number, T>>();
    for (const asset of assets) {
      const index = asset.directionIndex;
      if (index === undefined) {
        continue;
      }
      let byHeading: Map<number, T> | undefined = classic;
      if (asset.paint !== undefined) {
        byHeading = painted.get(asset.paint);
        if (!byHeading) {
          byHeading = new Map();
          painted.set(asset.paint, byHeading);
        }
      } else if (!IDLE.test(asset.id)) {
        continue;
      }
      // The first frame listed for a heading is the one in use.
      if (!byHeading.has(index)) {
        byHeading.set(index, asset);
      }
    }
    frames = { classic, complete: hasShipHeadings(assets), painted };
    shipFrames.set(assets, frames);
  }
  return frames;
}

/**
 * The frame for the scheme in use: a painted scheme's idle frame at the heading, else the
 * Classic selection if the painted frame is unavailable.
 */
export function selectPaintedShipAsset<T extends ShipAsset>(
  assets: readonly T[],
  paint: string | null,
  facing: Vec,
): T | undefined {
  const frames = framesOf(assets);
  if (!frames.complete) {
    return undefined;
  }
  const direction = headingIndex(SHIP_HEADINGS, facing);
  return (
    (paint === null ? undefined : frames.painted.get(paint)?.get(direction)) ??
    frames.classic.get(direction)
  );
}
