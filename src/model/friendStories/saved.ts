import { FRIEND_STORIES } from "../../data/friendStories/index.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";

/** Whether a saved story has a place and a step the galaxy's story holds. */
export function validFriendProgress(galaxy: GalaxyNumber, value: unknown): boolean {
  const steps = FRIEND_STORIES[galaxy]?.steps.length;
  const { lane, place, step } = (value ?? {}) as {
    lane?: { from?: Partial<Vec> | null; lit?: unknown } | null;
    place?: Partial<Vec> | null;
    step?: unknown;
  };
  return (
    (lane === undefined ||
      (galaxy === 5 &&
        Number.isSafeInteger(lane?.lit) &&
        Number(lane?.lit) >= 0 &&
        Number.isFinite(lane?.from?.x) &&
        Number.isFinite(lane?.from?.y))) &&
    steps !== undefined &&
    Number.isInteger(step) &&
    Number(step) >= 0 &&
    Number(step) <= steps &&
    Number.isFinite(place?.x) &&
    Number.isFinite(place?.y)
  );
}
