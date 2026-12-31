import { CLOVERS_SUNFLOWER } from "../../data/friendStories/sunflower.ts";
import { drawFriendSprite, type DrawFriendStory } from "./sprites.ts";

/** The outpost is 132 wide and the sunflower 111, so this leaves 27 between them. */
const SUNFLOWER_OFFSET = { x: 149, y: 30 };

/** The giant sunflower beside the growers' outpost. */
export const drawSunflowerStory: DrawFriendStory = (scene, { finished, flight }) => {
  const growers = flight.objects.find(({ id }) => id === CLOVERS_SUNFLOWER.place);
  if (finished && growers) {
    drawFriendSprite(scene, "sunflower", "friend-sunflower", growers, SUNFLOWER_OFFSET);
  }
};
