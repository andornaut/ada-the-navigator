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

// An asset list is replaced, never changed, so its idle frames are indexed once, by paint and
// heading: the flight asks for a frame every frame, from a list that holds every loaded asset.
const shipFrames = new WeakMap<readonly ShipAsset[], ReadonlyMap<string, ShipAsset>>();

const frameKey = (paint: string | null | undefined, index: number) => `${paint ?? ""}:${index}`;

/** The list's idle frames, none while Classic lacks a heading. */
function framesOf<T extends ShipAsset>(assets: readonly T[]): ReadonlyMap<string, T> {
  let frames = shipFrames.get(assets) as Map<string, T> | undefined;
  if (!frames) {
    frames = new Map();
    for (const asset of hasShipHeadings(assets) ? assets : []) {
      const { directionIndex, id, paint } = asset;
      if (directionIndex !== undefined && (paint !== undefined || IDLE.test(id))) {
        const key = frameKey(paint, directionIndex);
        // The first frame listed for a heading is the one in use.
        frames.set(key, frames.get(key) ?? asset);
      }
    }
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
  const direction = headingIndex(SHIP_HEADINGS, facing);
  return frames.get(frameKey(paint, direction)) ?? frames.get(frameKey(null, direction));
}
