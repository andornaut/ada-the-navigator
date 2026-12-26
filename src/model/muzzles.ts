import { modulo } from "@andornaut/game-kit/runtime/numbers";

import interceptorArt from "../../public/art/enemies/fleetInterceptor-jets.json" with { type: "json" };
import type { Point } from "../data/enemyCatalog.ts";
import { ENEMY_DISPLAY_SCALE, type MuzzleArt, type MuzzleLayout } from "../data/enemyMuzzles.ts";
import { fromScreen, headingIndex } from "../lib/index.ts";

/** Art's sixteen hull headings and turret aim frames. */
const DRAWN_DIRECTIONS = 16;

/** The drawn frame for a world direction: index `i` faces world angle `i * 22.5` degrees. */
export function drawnIndex(direction: Point): number {
  return headingIndex(DRAWN_DIRECTIONS, direction);
}

/** The place of each interceptor weapon's port among a heading's muzzles in Art's file. */
const INTERCEPTOR_PORTS = { laser: 1, phaser: 0 } as const;

/** An interceptor weapon's flush port on the drawn hull, from the hull centre in world axes. */
export function interceptorMuzzleOffset(
  weapon: keyof typeof INTERCEPTOR_PORTS,
  facing: Point,
): Point {
  const [x, y] = interceptorArt.headings[drawnIndex(facing)]!.muzzles[INTERCEPTOR_PORTS[weapon]]!;
  const half = interceptorArt.frame / 2;
  return fromScreen({
    x: (x! - half) * ENEMY_DISPLAY_SCALE,
    y: (y! - half) * ENEMY_DISPLAY_SCALE,
  });
}

/**
 * World offset from the hull centre to a turret's drawn barrel tip: the pivot of the hull's
 * drawn heading plus the muzzle of the top's drawn aim frame, cycling through the top's barrels
 * by `volley`; an aft top's drawn aim is `(k + 8) mod 16` at hull heading k. Undefined when the
 * art defines no muzzle for that turret, which keeps the model origin.
 */
export function muzzleOffset(
  layout: MuzzleLayout | undefined,
  turret: string | null,
  facing: Point,
  aim: Point,
  volley: number,
): Point | undefined {
  const part = turret === null ? layout?.primary : layout?.turrets.get(turret);
  const heading = drawnIndex(facing);
  const pivot = part?.pivots[heading];
  const tips =
    part?.tips[part.aft ? (heading + DRAWN_DIRECTIONS / 2) % DRAWN_DIRECTIONS : drawnIndex(aim)];
  if (!pivot || !tips?.length) {
    return undefined;
  }
  const tip = tips[modulo(tips.length, volley)]!;
  return fromScreen({
    x: (pivot.x + tip.x) * ENEMY_DISPLAY_SCALE,
    y: (pivot.y + tip.y) * ENEMY_DISPLAY_SCALE,
  });
}

/** The actual drawn base anchor, converted once from raw frame px into world axes. */
export function hardpointAnchorOffset(
  art: MuzzleArt | undefined,
  id: string,
  facing: Point,
): Point | undefined {
  const anchor = art?.anchors.get(id)?.[drawnIndex(facing)];
  return anchor
    ? fromScreen({ x: anchor.x * ENEMY_DISPLAY_SCALE, y: anchor.y * ENEMY_DISPLAY_SCALE })
    : undefined;
}

/**
 * World offset from the hull centre to a fixed front Laser's drawn shot origin at the hull's drawn
 * heading, or undefined when Art draws none for it.
 */
export function fixedMuzzleOffset(
  art: MuzzleArt | undefined,
  id: string,
  facing: Point,
): Point | undefined {
  const muzzle = art?.fixed.get(id)?.[drawnIndex(facing)];
  return muzzle
    ? fromScreen({ x: muzzle.x * ENEMY_DISPLAY_SCALE, y: muzzle.y * ENEMY_DISPLAY_SCALE })
    : undefined;
}
