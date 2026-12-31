import { FRIEND_STORIES } from "../data/friendStories/index.ts";
import type { GalaxyNumber } from "../data/types.ts";
import type { GalaxyProgress } from "../model/index.ts";

/**
 * Test support: progress with the galaxy's friend's story over, so its offer no longer comes ahead
 * of the place's repeatable activity.
 */
export function friendStoryOver(galaxy: GalaxyNumber): Pick<GalaxyProgress, "friendStory"> {
  const story = FRIEND_STORIES[galaxy];
  return story ? { friendStory: { place: { x: 0, y: 0 }, step: story.steps.length } } : {};
}
