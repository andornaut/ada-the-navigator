import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { COLOURS } from "../data/uiColours.ts";
import type { EnemyState } from "../model/ai/index.ts";
import type { Parts } from "../model/index.ts";

const COMPACT_HULLS = new Set<EnemyActorKind>(["platform", "frigate", "capital", "hostileStation"]);
const NAMED_BOSSES = new Set<string>([
  ANDROMEDA_REDACT.id,
  CARTWHEEL_CLAIM.id,
  NEEDLE_CADENCE.id,
  PHANTOM_FLAGSHIP,
  SUNFLOWER_CAPITAL_BOSS.id,
  WHIRLPOOL_CAPITAL_BOSS.id,
]);

const WIDTH = 64;
const HEIGHT = 8;
const GAP = 5;
const RIM = 1;
const TRACK = hexColour(COLOURS.ink);
const FILL = hexColour(COLOURS.refusalRed);

interface HullBounds {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

type HullState = Pick<
  EnemyState,
  "archetype" | "disabled" | "engaged" | "fleeing" | "hp" | "returning" | "salvaged"
>;

export function hasCompactHullHud(id: string, enemy: HullState): boolean {
  return (
    COMPACT_HULLS.has(enemy.archetype) &&
    !NAMED_BOSSES.has(id) &&
    enemy.engaged &&
    !enemy.disabled &&
    !enemy.fleeing &&
    !enemy.returning &&
    !enemy.salvaged &&
    enemy.hp > 0
  );
}

interface HullInk {
  fillStyle(colour: number): unknown;
  fillRect(x: number, y: number, width: number, height: number): unknown;
}

/** The screen bounds of a hull's drawn outline (screen px from its centre) centred at `point`. */
export function drawnHullBounds(point: Vec, outline: Parts): HullBounds {
  const bounds = { bottom: -Infinity, left: Infinity, right: -Infinity, top: Infinity };
  for (const part of outline) {
    for (const vertex of part) {
      bounds.bottom = Math.max(bounds.bottom, point.y + vertex.y);
      bounds.left = Math.min(bounds.left, point.x + vertex.x);
      bounds.right = Math.max(bounds.right, point.x + vertex.x);
      bounds.top = Math.min(bounds.top, point.y + vertex.y);
    }
  }
  return bounds;
}

/**
 * Draw centred on the hull's drawn bounds at its current heading, the bar's bottom GAP above the
 * hull's top, inside the flight camera's logical viewport. On a dark field `outline` is the
 * colour of a RIM-wide ring outside the track (art/heavies.md "Hull bar"), and the viewport
 * clamp keeps the ring inside too.
 */
export function drawCompactHullHud(
  ink: HullInk,
  outline: number | undefined,
  hull: HullBounds,
  current: number,
  max: number,
): void {
  if (
    hull.right <= 0 ||
    hull.bottom <= 0 ||
    hull.left >= SCREEN.width ||
    hull.top >= SCREEN.height ||
    !Number.isFinite(max) ||
    max <= 0
  ) {
    return;
  }
  const ring = outline === undefined ? 0 : RIM;
  const x = clampFromMinimum(
    ring,
    SCREEN.width - WIDTH - ring,
    (hull.left + hull.right - WIDTH) / 2,
  );
  const y = Math.max(ring, hull.top - GAP - HEIGHT);
  if (outline !== undefined) {
    ink.fillStyle(outline);
    ink.fillRect(x - ring, y - ring, WIDTH + 2 * ring, HEIGHT + 2 * ring);
  }
  ink.fillStyle(TRACK);
  ink.fillRect(x, y, WIDTH, HEIGHT);
  ink.fillStyle(FILL);
  ink.fillRect(x + RIM, y + RIM, (WIDTH - 2 * RIM) * Math.min(1, current / max), HEIGHT - 2 * RIM);
}
