import { partKey } from "../../art/index.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import {
  calfAtHome,
  calfAtStone,
  calfPlay,
  calfPlayCentre,
  WHIRLPOOL_FRIEND_STORY,
} from "../../data/friendStories/whirlpool.ts";
import type { Vec } from "../../data/types.ts";
import { headingIndex } from "../../lib/index.ts";
import { friendPointId, type FriendSceneView } from "../../model/index.ts";
import type { GameScene } from "../scene.ts";
import { keylineReach, recordPoiSpriteTop } from "../sceneHud.ts";
import { drawWhale } from "../sceneObjects.ts";
import { drawFriendSprite, type DrawFriendStory } from "./sprites.ts";

const { galaxy, place: FAMILY, steps } = WHIRLPOOL_FRIEND_STORY;
const CALF_KEY = partKey(friendQuestId(galaxy), "calf");
const TALK_STEP = steps.findIndex(({ kind }) => kind === "talk");
const HOME_STEP = steps.findIndex(({ kind }) => kind === "calfHome");

interface CalfPose {
  readonly at: Vec;
  readonly velocity: Vec;
}

const resting = (at: Vec): CalfPose => ({ at, velocity: { x: 0, y: 0 } });

/** Where the calf is: with its family, on its way or at the stone. */
function calfPose(
  reducedMotion: boolean,
  { flight, place, step }: FriendSceneView,
): CalfPose | undefined {
  const follower = flight.friend?.follower;
  if (follower && step <= HOME_STEP) {
    return { at: follower, velocity: follower.velocity };
  }
  if (step === TALK_STEP || step === HOME_STEP) {
    return resting(calfAtStone(place));
  }
  const family = flight.objects.find(({ id }) => id === FAMILY);
  if (!family) {
    return undefined;
  }
  if (step < TALK_STEP) {
    return resting(calfAtHome(family));
  }
  return reducedMotion ? resting(calfPlayCentre(family)) : calfPlay(family, flight.time);
}

/** Each flight's last drawn heading, which the calf keeps at rest and while a new one loads. */
const headings = new WeakMap<FriendSceneView["flight"], number>();

function drawCalf(scene: GameScene, view: FriendSceneView): void {
  const art = scene.whaleArt?.kinds.get("youngCalf");
  const pose = calfPose(scene.reducedMotion, view);
  if (!art || !pose) {
    return;
  }
  const { at, velocity } = pose;
  const moving = Math.hypot(velocity.x, velocity.y) > 1;
  const kept = headings.get(view.flight) ?? art.stationaryHeading;
  const heading = moving ? headingIndex(art.frames.length, velocity) : kept;
  if (drawWhale(scene, "youngCalf", CALF_KEY, at, { heading, moving })) {
    headings.set(view.flight, heading);
  } else if (heading !== kept) {
    drawWhale(scene, "youngCalf", CALF_KEY, at, { heading: kept, moving });
  }
}

/** The Echo Stone, lit once the story is over, and the family's smallest calf. */
export const drawWhirlpoolStory: DrawFriendStory = (scene, view) => {
  const art = view.finished ? "friend-echo-stone-lit" : "friend-echo-stone-dark";
  const stone = drawFriendSprite(scene, "stone", art, view.place);
  if (stone) {
    recordPoiSpriteTop(scene, friendPointId(galaxy), stone, keylineReach(scene, "outpost"));
  }
  drawCalf(scene, view);
};
