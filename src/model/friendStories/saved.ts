import { FRIEND_STORIES } from "../../data/friendStories/index.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";

/** Whether a saved story has a place and a step the galaxy's story holds. */
export function validFriendProgress(galaxy: GalaxyNumber, value: unknown): boolean {
  const steps = FRIEND_STORIES[galaxy]?.steps.length;
  const { place, step } = (value ?? {}) as { place?: Partial<Vec> | null; step?: unknown };
  return (
    steps !== undefined &&
    Number.isInteger(step) &&
    Number(step) >= 0 &&
    Number(step) <= steps &&
    Number.isFinite(place?.x) &&
    Number.isFinite(place?.y)
  );
}
