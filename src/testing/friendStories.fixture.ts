import { FRIEND_STORIES } from "../data/friendStories/index.ts";
import type { GalaxyNumber } from "../data/types.ts";
import type { GameModel } from "../model/game/gameModel.ts";
import type { GalaxyProgress } from "../model/index.ts";
import { besideSunflowerPlace } from "./sunflowerStory.fixture.ts";

/**
 * Test support: progress with the galaxy's friend's story over, so its offer no longer comes ahead
 * of the place's repeatable activity.
 */
export function friendStoryOver(galaxy: GalaxyNumber): Pick<GalaxyProgress, "friendStory"> {
  const story = FRIEND_STORIES[galaxy];
  return story ? { friendStory: { place: { x: 0, y: 0 }, step: story.steps.length } } : {};
}

/** Puts Ada beside the story's craft where it waits, its drones gone. */
export function besideFriendCraft(model: GameModel): void {
  const flight = model.state.flight!;
  const { x, y } = model.state.progress[flight.galaxy].friendStory!.place;
  flight.player = { x: x + 60, y };
  flight.velocity = { x: 0, y: 0 };
  model.step(0.01, { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false });
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.dangerFor = 0;
}

/** Brings Ada and the craft she tows to Sunflower's growers. */
export function towToGrowers(model: GameModel): void {
  const place = besideSunflowerPlace(model, "growers");
  model.state.flight!.friend!.tow = { x: place.x, y: place.y + 200 };
}
