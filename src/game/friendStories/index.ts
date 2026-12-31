import { spriteOwner } from "../../art/index.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import type { GameScene } from "../scene.ts";
import { drawAndromedaStory } from "./andromeda.ts";
import { drawCartwheelStory } from "./cartwheel.ts";
import { drawNeedleStory } from "./needle.ts";
import { drawPhantomStory } from "./phantom.ts";
import type { DrawFriendStory } from "./sprites.ts";
import { drawSunflowerStory } from "./sunflower.ts";
import { drawWhirlpoolStory } from "./whirlpool.ts";

const STORIES: Readonly<Record<GalaxyNumber, DrawFriendStory | undefined>> = {
  1: drawSunflowerStory,
  2: drawCartwheelStory,
  3: drawWhirlpoolStory,
  4: drawNeedleStory,
  5: drawAndromedaStory,
  6: drawPhantomStory,
};

/** Draws the galaxy's friend's story, and returns the owner of its sprites while it has one. */
export function drawFriendStory(scene: GameScene): string | undefined {
  const view = scene.model.friendScene;
  const draw = view && STORIES[view.flight.galaxy];
  if (!draw) {
    return undefined;
  }
  const owner = friendQuestId(view.flight.galaxy);
  for (const [key, sprite] of scene.enemySprites) {
    if (spriteOwner(key) === owner) {
      sprite.setVisible(false);
    }
  }
  draw(scene, view);
  return owner;
}
