import { ECONOMY } from "./economy.ts";
import { LANDMARK_KINDS, LANDMARK_TUNING, type SharedLandmarkKind } from "./jobs.ts";
import type { LabelKey } from "./labels.ts";

/** Additional nonstory places use the survey's initial per-area density, without its credit. */
export const PROCEDURAL_POIS = {
  /** Points a cell of a game's own layout tries before it holds no site. */
  attempts: 16,
  cellSize: ECONOMY.station.cellSize,
  density: LANDMARK_TUNING.retained.count / (Math.PI * LANDMARK_TUNING.retained.radius ** 2),
  kinds: LANDMARK_KINDS,
  /** A local query budget, not a boundary of the galaxy or a survey denominator. */
  maxQueryRadius: LANDMARK_TUNING.retained.radius,
  // A None draw places no site and still resets the site counter (gameplay/quests.md "Site kinds").
  opportunities: [
    { kind: "none", weight: 0.5 },
    { kind: "salvage", weight: 0.35 },
    { kind: "job", weight: 0.15 },
  ],
  outerOpportunities: [
    { kind: "salvage", weight: 0.7 },
    { kind: "job", weight: 0.3 },
  ],
  /** Sites in one galaxy's own layout, drawn from its seed, both ends included. */
  perGalaxy: { max: 210, min: 160 },
  placeClearance: LANDMARK_TUNING.placeClearance,
  /** Apart from one another and from landmarks. */
  spacing: 3000,
} as const;

/** Generic labels distinguish these places from the twelve named survey landmarks. */
export const PROCEDURAL_POI_NAMES: Readonly<Record<SharedLandmarkKind, LabelKey>> = {
  beacon: "mapKindBeacon",
  nebula: "mapKindNebula",
  wreck: "mapKindWreck",
};
