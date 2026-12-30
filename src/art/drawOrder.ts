// The layers over the backdrop: play objects sort by pivot screen y (playDepth); the tow craft
// and its line draw above them; Ada draws above all of those; shots, indicators, flashes and
// markers draw above her.
import { clamp } from "@andornaut/game-kit/runtime/numbers";
import { edgeBoxesOverlap as overlaps } from "@andornaut/game-kit/runtime/rect";

import type { Vec } from "../data/types.ts";
import type { EffectShape } from "./weaponEffects.ts";

/** A drawn rectangle in screen px. */
export interface DrawnBox {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/** What a sprite's drawn rectangle is read from: its pivot, display size and origin. */
export interface Placed {
  readonly displayHeight: number;
  readonly displayWidth: number;
  readonly originX: number;
  readonly originY: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Ada's layers about her hull, by depth offset: her jets, the one keyline round hull and jets,
 * and her own shots under the hull; the hull redrawn over forward plumes above it.
 */
export const ADA_LAYERS = {
  jetKeyline: -2e-6,
  jets: -1e-6,
  launch: -0.5e-6,
  occludedHull: 3e-6,
} as const;

/**
 * The tow craft's layer, stranded, towed or handed off (art/asteroids.md "Placement and draw
 * order"): it collides with nothing, so it draws above every play object whatever its screen y,
 * under Ada.
 */
export const TOW_DEPTH = 2.5;

/** The tow line's layer: above every play object, under the tow craft's keyline (2e-6 under it). */
export const TOW_LINE_DEPTH = TOW_DEPTH - 3e-6;

/**
 * Ada's hull depth (art/asteroids.md "Placement and draw order"): with all her layers above every
 * play object, the tow craft and its line, under the shots and indicators (3).
 */
export const ADA_DEPTH = 2.75;

/**
 * The edge markers' layer (model/edgeMarkers.ts): above every play object, Ada, the shots and
 * indicators (3) and the destruction flash (4). The HTML HUD stays above the
 * canvas.
 */
export const EDGE_MARKER_DEPTH = 5;

/**
 * The Use callout's layer (art/destinations.md "Use callout"): in front of every play object, the
 * shots, indicators and destruction flash, behind the edge markers and the HUD.
 */
export const USE_CALLOUT_DEPTH = 4.5;

/**
 * The hit flash's layer (art/layout.md "Hit flash"): above the backdrop, every play object and
 * the Use callout, below the edge markers, the sticks and the HTML HUD.
 */
export const HIT_FLASH_DEPTH = 4.75;

/** A sprite's drawn rectangle from its pivot, display size and origin. */
export function drawnBox(sprite: Placed): DrawnBox {
  const left = sprite.x - sprite.originX * sprite.displayWidth;
  const top = sprite.y - sprite.originY * sprite.displayHeight;
  return {
    bottom: top + sprite.displayHeight,
    left,
    right: left + sprite.displayWidth,
    top,
  };
}

/** The smallest rectangle holding every drawn effect shape, or undefined for none. */
export function effectBox(shapes: readonly EffectShape[]): DrawnBox | undefined {
  const spans = shapes.flatMap((shape): { at: Vec; x: number; y: number }[] => {
    if (shape.kind === "disc") {
      return [{ at: shape.at, x: shape.radius, y: shape.radius }];
    }
    if (shape.kind === "ellipse") {
      const grow = (shape.stroke ?? 0) / 2;
      return [{ at: shape.at, x: shape.halfWidth + grow, y: shape.halfHeight + grow }];
    }
    if (shape.kind === "line") {
      return [shape.from, shape.to].map((at) => ({ at, x: shape.width / 2, y: shape.width / 2 }));
    }
    if (shape.kind === "polygon") {
      return shape.points.map((at) => ({ at, x: 0, y: 0 }));
    }
    return [shape.head, shape.tail].map(({ at, width }) => ({ at, x: width / 2, y: width / 2 }));
  });
  if (!spans.length) {
    return undefined;
  }
  return {
    bottom: Math.max(...spans.map(({ at, y }) => at.y + y)),
    left: Math.min(...spans.map(({ at, x }) => at.x - x)),
    right: Math.max(...spans.map(({ at, x }) => at.x + x)),
    top: Math.min(...spans.map(({ at, y }) => at.y - y)),
  };
}

export { overlaps };

/**
 * The backdrop layers (art/backdrop.md), back to front over the field's background fill: the sky
 * (L0), the fixed layers (Andromeda's haze, Needle's band), far items and planets (L2), the
 * plates (L1, multiply then screen), the stars (L3) and the dust streaks (L4); then the far
 * backdrop rocks, the backdrop rocks, the landmarks, the dust specks on the field ink (0) and
 * every play object.
 */
export const BACKDROP_DEPTH = {
  decorations: -2.65,
  far: -2.7,
  farRocks: -1.5,
  fixed: -2.8,
  multiply: -2.5,
  planets: -2.6,
  rocks: -1,
  screen: -2.4,
  sky: -2.9,
  stars: -2.3,
  streaks: -2.2,
} as const;

/**
 * An ore field's scenery (art/cartwheel-props.md "Dressing rocks", "Ore dust"), fixed in the world:
 * the far rocks over the backdrop rocks' band, the dust over them and under all else on the field,
 * and the near rocks over every play object and Ada, under the shots and indicators (3).
 */
export const ORE_FIELD_DEPTH = { dust: -0.77, farRocks: -0.79, nearRocks: 2.9 } as const;

/** Half the depth band a backdrop rock depth spreads over, and the layer y it spans. */
const ROCK_BAND = 0.2;
const ROCK_REACH = 1e7;

/**
 * A backdrop rock's depth within its band by its projected layer y, so rocks of one depth draw
 * back to front. The layer moves as one, so the order needs no update as the camera moves.
 */
export function backdropRockDepth(band: number, layerY: number): number {
  return band + (clamp(-ROCK_REACH, ROCK_REACH, layerY) / ROCK_REACH) * ROCK_BAND;
}
