import type { GalaxyNumber } from "../data/types.ts";
import { NO_EXPLORED } from "./explored.ts";
import type { GalaxyProgress } from "./types.ts";

/** A galaxy's progress before Ada first flies there. */
export function newProgress(): GalaxyProgress {
  return {
    charted: [],
    deposited: 0,
    destroyedEnemies: 0,
    discoveries: 0,
    donated: {},
    explored: NO_EXPLORED,
    greetings: {},
    holodisk: false,
    introduced: false,
    known: [],
    opened: false,
    questComplete: false,
    questItem: null,
    resolved: false,
    revealed: [],
    stage: 0,
    stations: [],
  };
}

/** Whether Ada has talked with Marlo; his quest can begin before that. */
export function talkedWithMarlo(
  progress: Pick<GalaxyProgress, "introduced" | "marloUnmet">,
): boolean {
  return progress.introduced && !progress.marloUnmet;
}

/** Holodisks recovered across every galaxy, the count memory lines and broadcasts follow. */
export function holodisksHeld(
  progress: Readonly<Partial<Record<GalaxyNumber, Pick<GalaxyProgress, "holodisk">>>>,
): number {
  return Object.values(progress).filter((p) => p?.holodisk).length;
}
