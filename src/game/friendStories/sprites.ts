// What each friend's story draws its own sprites with.
import type { GameObjects } from "phaser";

import { partKey, playDepth } from "../../art/index.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import type { Vec } from "../../data/types.ts";
import type { FriendSceneView } from "../../model/index.ts";
import type { GameScene } from "../scene.ts";
import { keylineSprite } from "../sceneHud.ts";
import { objectSprite } from "../sceneSprites.ts";

/** Draws what one galaxy's story adds to this frame of flight, accepted or finished. */
export type DrawFriendStory = (scene: GameScene, view: FriendSceneView) => void;

/**
 * Draws one of the story's sprites, `part`, by a row of the galaxy's manifest: solid, keylined as
 * the outposts and in its depth slot below Ada. `offset` is in display px from the world point.
 * A sprite not drawn in a frame is hidden.
 */
export function drawFriendSprite(
  scene: GameScene,
  part: string,
  art: string,
  at: Vec,
  offset: Vec = { x: 0, y: 0 },
): GameObjects.Image | undefined {
  const galaxy = scene.model.state.selectedGalaxy;
  const frame = scene.galaxyManifests.get(galaxy)?.assets.find(({ id }) => id === art);
  if (!frame || !scene.textures.exists(art)) {
    return undefined;
  }
  const point = scene.project(at);
  const y = point.y + offset.y;
  const key = partKey(friendQuestId(galaxy), part);
  const sprite = objectSprite(scene, key, frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x + offset.x, y)
    .setDepth(playDepth(y));
  keylineSprite(scene, "outpost", key, sprite, undefined, null);
  return sprite;
}
