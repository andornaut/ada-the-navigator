import { phantomFriendStory } from "../../data/friendStories/phantom.ts";
import { drawFriendSprite, type DrawFriendStory } from "./sprites.ts";

/** The widest settlement reaches 73 from its middle and the ball game 46, so 30 is between them. */
const GAME_OFFSET = { x: 149, y: 24 };
const GAME_FRAMES = 12;
const GAME_FRAME_MS = 90;
/** The ball at the top of its arc. */
const STILL_FRAME = 3;

/** The ball under its glint, then the Blurbs' ball game beside Dollop's settlement. */
export const drawPhantomStory: DrawFriendStory = (scene, { finished, flight }) => {
  const spot = scene.model.friendGlint;
  if (spot) {
    const ball = drawFriendSprite(scene, "ball", "friend-ball", spot);
    ball?.setDepth(ball.depth - 1e-6);
    return;
  }
  if (!finished) {
    return;
  }
  const { place } = phantomFriendStory(scene.model.state.progress[6].phantom?.freed);
  const settlement = flight.objects.find(({ id }) => id === place);
  if (settlement) {
    const frame = scene.reducedMotion
      ? STILL_FRAME
      : Math.floor(scene.time.now / GAME_FRAME_MS) % GAME_FRAMES;
    drawFriendSprite(scene, "game", `friend-ball-game-${frame}`, settlement, GAME_OFFSET);
  }
};
