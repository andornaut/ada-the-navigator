import { enemyJetTriangles, partKey, playDepth, selectEnemyFrame } from "../../art/index.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import { STORY_DRAWN_HALF } from "../../data/storyShips.ts";
import type { Vec } from "../../data/types.ts";
import { friendPointId, GLIM_MOORED, glimHome, glimShip, shipInView } from "../../model/index.ts";
import { flightWorldContext, worldPoint } from "../../model/world/index.ts";
import type { GameScene } from "../scene.ts";
import { drawCraftJets, keylineReach, keylineSprite, recordPoiSpriteTop } from "../sceneHud.ts";
import { objectSprite } from "../sceneSprites.ts";
import { drawFriendSprite, type DrawFriendStory } from "./sprites.ts";

/** The settlers' station is 205 wide and Glim's ship 35, so this leaves 12 between them. */
const HOME_OFFSET = { x: 132, y: 34 };
/** Half the Last Lamp's drawn height and more, in world units. */
const LAMP_REACH = 60;

function drawGlim(
  scene: GameScene,
  at: Vec,
  facing: Vec,
  { offset = { x: 0, y: 0 }, thrust = false } = {},
): void {
  const art = scene.craftArt.get("glim");
  const frame = art && selectEnemyFrame(art, facing);
  if (!frame || !scene.textures.exists(frame.id)) {
    return;
  }
  const point = scene.project(at);
  point.x += offset.x;
  point.y += offset.y;
  const key = partKey(friendQuestId(5), "glim");
  const depth = playDepth(point.y);
  const sprite = objectSprite(scene, key, frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(depth);
  keylineSprite(scene, "storyCraft", key, sprite, thrust ? depth - 2e-6 : undefined, null);
  if (thrust) {
    drawCraftJets(scene, "storyCraft", key, point, depth, enemyJetTriangles(art, frame, 1));
  }
}

/** The Last Lamp for good, and Glim's ship: at the lamp, on its way, and at the station. */
export const drawAndromedaStory: DrawFriendStory = (scene, { finished, flight, place, step }) => {
  const world = flightWorldContext(flight);
  const near = (at: Vec) => worldPoint(world, flight.player, at);
  const lamp = near(place);
  if (shipInView(flight.player, LAMP_REACH, lamp)) {
    const sprite = drawFriendSprite(scene, "last-lamp", "friend-last-lamp", lamp);
    if (sprite) {
      recordPoiSpriteTop(scene, friendPointId(5), sprite, keylineReach(scene, "outpost"));
    }
  }
  if (finished) {
    const home = glimHome(flight, scene.model.state.progress[5]);
    const station = flight.objects.find(({ id }) => id === home);
    if (station) {
      drawGlim(scene, station, GLIM_MOORED, { offset: HOME_OFFSET });
    }
    return;
  }
  const ship = glimShip(flight, { place, step });
  const at = ship && near(ship);
  if (at && shipInView(flight.player, STORY_DRAWN_HALF, at)) {
    drawGlim(scene, at, ship.facing, { thrust: ship.thrust });
  }
};
