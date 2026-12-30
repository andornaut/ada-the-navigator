import { clamp } from "@andornaut/game-kit/runtime/numbers";

// Declarations the scene and its modules share.
import type { EnemyFrame, ShipAsset, StationFrame } from "../art/index.ts";
import type { Vec } from "../data/types.ts";

// Story craft darts while their frames load.
export const STORY_SHIP = { blocker: 0x8a7f78, hull: 0xd9c7a6 } as const;
// Art's start screen placement, linked from the core manifest as titleScreen.
export const TITLE_SCREEN_KEY = "title-screen";
// Art's aboard pages' field zoom, ship placement and jump home, linked from the core manifest as
// aboard.
export const ABOARD_KEY = "aboard";
// Art's destruction data; a wreck's flash sprite shares its id plus this suffix.
export const DESTRUCTION_PATH = "/art/enemies/destruction.json";

export interface Asset extends ShipAsset, EnemyFrame {
  path: string;
  width: number;
  height: number;
  /** The SVG sheet at path holds this asset's frame. */
  svgSheet?: true;
  /** An explicit same-sheet member when its ID differs from this asset's logical ID. */
  svgSheetMember?: string;
  frameWidth?: number;
  /** Rectangle consumed by the DOM portrait reader. */
  portraitCrop?: { height: number; width: number; x: number; y: number };
  frameHeight?: number;
  dock?: NonNullable<StationFrame["dock"]>;
  frameMs?: number;
  frames?: Readonly<Record<string, number>>;
  loop?: readonly { readonly frame: number; readonly ms: number }[];
  outpost?: string;
  kind?: string;
  loopFrame?: number;
  craft?: string;
  debris?: string;
  destination?: string;
  frameIndex?: number;
  overlay?: boolean;
  project?: string;
  station?: string;
  variant?: string;
}

/** World axes project diagonally; controls continue to follow screen directions. */
export function screenToWorld(vector: Vec): Vec {
  const x = vector.x / 2 + vector.y;
  const y = vector.y - vector.x / 2;
  const magnitude = Math.hypot(x, y);
  const strength = Math.min(1, Math.hypot(vector.x, vector.y));
  return magnitude === 0
    ? { x: 0, y: 0 }
    : { x: (x / magnitude) * strength, y: (y / magnitude) * strength };
}

/** A Projects row's project id from its shop key, "project:<id>"; null for a shop item. */
export function projectId(key: string): string | null {
  return key.startsWith("project:") ? key.slice("project:".length) : null;
}

// The landmarks' ground layer (art/jobs.md): above the backdrop rocks (-1), under the field ink
// (0), which draws the specks, streaks and the search rim over them, and under every play object.
export const LANDMARK_DEPTH = -0.5;
export const EXPLORATION_WRECK_DEPTH = -0.7;

/** A story place's trail (art/feature-trails.md): over the backdrop rocks, under all else. */
export const TRAIL_DEPTH = -0.75;

/**
 * A friendly ship flying past as scenery (art/asteroids.md "Placement and draw order"): under
 * every rock, passing rocks included, and over the wrecks and backdrop rocks.
 */
export const PASSING_SHIP_DEPTH = -0.68;

/** The world y a passing rock's depth spans, so passing rocks still draw back to front. */
const PASSING_ROCK_REACH = 1e7;

/**
 * A rock passing beneath a point of interest (art/asteroids.md "Placement and draw order"): on
 * the ground layer under the landmarks, so every point of interest and play object draws over
 * it, and above the backdrop rocks; back to front by its screen y within that slot.
 */
export function passingRockDepth(y: number): number {
  const clamped = clamp(-PASSING_ROCK_REACH, PASSING_ROCK_REACH, y);
  return LANDMARK_DEPTH - 0.1 + (clamped / PASSING_ROCK_REACH) * 0.05;
}
