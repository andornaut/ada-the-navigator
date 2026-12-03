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
