import { PHANTOM_DESTINATIONS } from "./phantom.ts";
import type { GalaxyNumber } from "./types.ts";

/** A trail's sizes in world units (gameplay/rules.md "Features at story places"). */
export interface TrailRules {
  /** Least distance between two trails' middle lines: none reaches another or its bank. */
  readonly apart: number;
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

/** The radius of the bank of smoke round a settlement. */
const BANK_RADIUS = 1500;
const ARM_WIDTH = 700;

export const TRAIL_RULES: TrailRules = {
  apart: BANK_RADIUS + ARM_WIDTH / 2,
  armLength: 8000,
  armWidth: ARM_WIDTH,
  lookalikes: { clearance: 2500, count: 10, length: 1200, width: 500 },
  turn: [0.35, 0.8],
};

/** The story places each galaxy's trails lead to, by destination id. */
export const TRAIL_PLACES: Readonly<Partial<Record<GalaxyNumber, readonly string[]>>> = {
  1: ["growers"],
  2: ["hub"],
  6: PHANTOM_DESTINATIONS,
};
