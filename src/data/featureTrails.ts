import type { GalaxyNumber } from "./types.ts";

/** A trail's sizes in world units (gameplay/rules.md "Features at story places"). */
export interface TrailRules {
  /** Each arm's length from the place. */
  readonly armLength: number;
  readonly armWidth: number;
  readonly lookalikes: {
    /** Least distance from a lookalike to a trail or its place. */
    readonly clearance: number;
    /** How many the charting circle holds. */
    readonly count: number;
    readonly length: number;
    readonly width: number;
  };
  /** An arm's least and greatest whole turn along its length, in radians. */
  readonly turn: readonly [number, number];
}

export const TRAIL_RULES: TrailRules = {
  armLength: 8000,
  armWidth: 700,
  lookalikes: { clearance: 2500, count: 10, length: 1200, width: 500 },
  turn: [0.35, 0.8],
};

/** The story place each galaxy's trail leads to, by destination id. */
export const TRAIL_PLACES: Readonly<Partial<Record<GalaxyNumber, string>>> = { 1: "growers" };
