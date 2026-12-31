import type { FriendTalkStep } from "../../data/friendStories/index.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { friendPlaceTarget } from "./places.ts";
import type { FriendRun, FriendStepRules, FriendTarget } from "./types.ts";

/** A story's own kind can take these rules for a talk of its own. */
type TalkStep = Omit<FriendTalkStep, "kind">;

/** Where the talk is: at the friend who follows Ada, once this flight has one, or at its place. */
function talkTarget(run: FriendRun<TalkStep>): FriendTarget | undefined {
  const place = friendPlaceTarget(run, run.step.at);
  const follower = run.step.follower && run.flight.friend?.follower;
  return place && follower ? { ...place, x: follower.x, y: follower.y } : place;
}

export const talkRules: FriendStepRules<TalkStep> = {
  target: talkTarget,
  use: () => "talk",
  useOffer: (run) => {
    const { content, flight } = run;
    const target = talkTarget(run);
    return target &&
      worldDistance(flightWorldContext(flight), flight.player, target) <= content.tuning.talkRange
      ? { action: "talk", id: target.id }
      : undefined;
  },
};
