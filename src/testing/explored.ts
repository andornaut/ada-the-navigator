import type { Vec } from "../data/types.ts";
import { type GalaxyProgress, recordFlownPath } from "../model/index.ts";

/**
 * Records each point as flown in a galaxy's explored record, as if Ada had passed it, so the map
 * shows what lies within the reveal radius of it.
 */
export function exploreAround(
  progress: Pick<GalaxyProgress, "explored">,
  points: readonly Vec[],
): void {
  progress.explored = points.reduce(
    (explored, point) => recordFlownPath(explored, point, point),
    progress.explored,
  );
}
