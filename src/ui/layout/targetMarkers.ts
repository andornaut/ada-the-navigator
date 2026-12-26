import { clamp } from "@andornaut/game-kit/runtime/numbers";
import { type Rect, rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import { EDGE_MARKERS } from "../../data/edgeMarkers.ts";
import type { Vec } from "../../data/types.ts";
import { edgePoint, gameAreaPoint, type TargetMarker } from "../../model/index.ts";
/** Optional presentation fields on the same registry marker. */
export interface PresentedTargetMarker extends TargetMarker {
  readonly onScreen?: boolean;
  readonly trackedLabel?: string;
}

interface TargetMarkerPlacement<T extends TargetMarker = TargetMarker> {
  readonly at: Vec;
  readonly crowded: boolean;
  readonly edge?: "top" | "bottom" | "left" | "right";
  readonly target: T;
}
export interface TargetMarkerExtent {
  readonly height: number;
  readonly width: number;
  readonly offset?: Vec;
}
interface TargetMarkerLayout<T extends TargetMarker = TargetMarker> {
  readonly area: Rect;
  /** Top of the target's visible world artwork in logical game coordinates, by target id. */
  readonly artTops?: ReadonlyMap<string, number> | undefined;
  /** Actual HUD and dialogue footprints, in the same logical coordinates as area. */
  readonly blocked: readonly Rect[];
  /** Rendered visible bounds, including an emitted outline, in current logical units. */
  readonly extent: (target: T) => TargetMarkerExtent;
  readonly gap: number;
  readonly player: Vec;
  /**
   * The device pixel grid: area px v lie on a device pixel edge where origin + v * scale is whole
   * on that axis, in the frame's axes (Game Kit frameGridOrigin); scale is device px per area px.
   */
  readonly raster?: {
    readonly origin: Vec;
    readonly scale: number;
  };
}
// Device px within which an edge counts as on the grid already, against float error.
const EPSILON = 1e-6;
export const targetMarkerBounds = (size: TargetMarkerExtent, at: Vec): Rect => ({
  height: size.height,
  width: size.width,
  x: at.x + (size.offset?.x ?? 0) - size.width / 2,
  y: at.y + (size.offset?.y ?? 0) - size.height / 2,
});

/** Clear a distinct Use callout without moving the marker down onto its own target. */
export function clearWorldMarkerUse(
  {
    area,
    bossRow = [],
    callout,
    extent,
    label,
  }: {
    readonly area: Rect;
    /** HUD that the label, not the pin, stays clear of. */
    readonly bossRow?: readonly Rect[] | undefined;
    readonly callout: Rect;
    readonly extent: TargetMarkerExtent;
    readonly label?: Rect | undefined;
  },
  at: Vec,
): Vec {
  const pin = targetMarkerBounds(extent, at);
  const ink = label ? [pin, label] : [pin];
  if (!ink.some((box) => rectsOverlap(box, callout))) {
    return at;
  }
  const shifts = ink
    .flatMap((box) => [
      { x: callout.x - box.x - box.width, y: 0 },
      { x: callout.x + callout.width - box.x, y: 0 },
      { x: 0, y: callout.y - box.y - box.height },
    ])
    .filter(({ y }) => y <= 0)
    .sort((a, b) => Math.abs(a.x || a.y) - Math.abs(b.x || b.y));
  const fits = (box: Rect, shift: Vec): boolean =>
    box.x + shift.x >= Math.min(box.x, area.x) &&
    box.y + shift.y >= Math.min(box.y, area.y) &&
    box.x + box.width + shift.x <= Math.max(box.x + box.width, area.x + area.width) &&
    box.y + box.height + shift.y <= Math.max(box.y + box.height, area.y + area.height) &&
    !rectsOverlap({ ...box, x: box.x + shift.x, y: box.y + shift.y }, callout);
  const clear = ({ x, y }: Vec): boolean =>
    !label ||
    !bossRow.some((other) => rectsOverlap({ ...label, x: label.x + x, y: label.y + y }, other));
  const shift = shifts.find((step) => clear(step) && ink.every((box) => fits(box, step)));
  return shift ? { x: at.x + shift.x, y: at.y + shift.y } : at;
}

/** A corner shared by two edges uses the top or bottom edge. */
function contactedEdge(rect: Rect, at: Vec): NonNullable<TargetMarkerPlacement["edge"]> {
  const x = at.x - rect.x;
  const y = at.y - rect.y;
  const horizontal = Math.min(y, rect.height - y);
  const vertical = Math.min(x, rect.width - x);
  if (horizontal <= vertical + EPSILON) {
    return y <= rect.height / 2 ? "top" : "bottom";
  }
  return x <= rect.width / 2 ? "left" : "right";
}
/**
 * Every marker keeps its place, on its bearing at the edge or directly above an on-screen target,
 * and draws under the HUD; overlap is diagnostic only (gameplay/quests.md).
 */
export function layoutTargetMarkers<T extends PresentedTargetMarker>(
  context: TargetMarkerLayout<T>,
  markers: readonly T[],
): TargetMarkerPlacement<T>[] {
  const { area } = context;
  const placed: Rect[] = [];
  // Move each edge of the marker rect inward to the nearest device pixel edge, then intersect the
  // ray; never round its axes separately. EPSILON keeps an edge already on the grid in place.
  const snap = (axis: "x" | "y", value: number, high: boolean): number => {
    const raster = context.raster;
    if (!raster) {
      return value;
    }
    const device = raster.origin[axis] + value * raster.scale;
    const aligned = high ? Math.floor(device + EPSILON) : Math.ceil(device - EPSILON);
    return (aligned - raster.origin[axis]) / raster.scale;
  };
  const left = snap("x", area.x + EDGE_MARKERS.gap, false);
  const top = snap("y", area.y + EDGE_MARKERS.gap, false);
  const right = snap("x", area.x + area.width - EDGE_MARKERS.gap, true);
  const bottom = snap("y", area.y + area.height - EDGE_MARKERS.gap, true);
  const centre = gameAreaPoint(context.player, context.player);
  return [...markers]
    .sort((a, b) => a.id.localeCompare(b.id))
    .flatMap((target) => {
      const size = context.extent(target);
      if (!(size.width > 0 && size.height > 0) || !Number.isFinite(size.width + size.height)) {
        throw new RangeError("Invalid visible target marker extent");
      }
      const offset = size.offset ?? { x: 0, y: 0 };
      const rect = {
        height: Math.max(0, bottom - top - size.height),
        width: Math.max(0, right - left - size.width),
        x: left + size.width / 2 - offset.x,
        y: top + size.height / 2 - offset.y,
      };
      const destination = gameAreaPoint(context.player, target);
      const inWorld = target.identified && target.onScreen === true;
      const artTop = inWorld ? context.artTops?.get(target.id) : undefined;
      const above = (artTop ?? destination.y) - context.gap - size.height / 2 - offset.y;
      // Clamping this pin to the upper edge would put its ink back over the artwork.
      if (artTop !== undefined && above < rect.y) {
        return [];
      }
      const at = inWorld
        ? {
            x: clamp(rect.x, rect.x + rect.width, destination.x),
            y: clamp(rect.y, rect.y + rect.height, above),
          }
        : edgePoint(rect, 0, centre, destination);
      const box = targetMarkerBounds(size, at);
      const crowded = [...context.blocked, ...placed].some((other) => rectsOverlap(box, other));
      placed.push(box);
      return [{ at, crowded, ...(inWorld ? {} : { edge: contactedEdge(rect, at) }), target }];
    });
}
