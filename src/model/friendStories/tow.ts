import type { FriendTowStep } from "../../data/friendStories/index.ts";
import { carriedItemName } from "../../data/itemNames.ts";
import { JOB_TUNING } from "../../data/jobs.ts";
import { followTowLine } from "../jobs.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { friendPlaceTarget, placeFriendPack } from "./places.ts";
import type { FriendStepRules } from "./types.ts";

export const towRules: FriendStepRules<FriendTowStep> = {
  cue: ({ flight, progress, step }, { onScreen }) => {
    if (flight.friend?.tow) {
      return step.attached && { id: "attached", line: step.attached };
    }
    return step.guarded && onScreen(progress.place)
      ? { id: "near", line: step.guarded }
      : undefined;
  },
  step: (run) => {
    const { flight, progress, step } = run;
    if (step.guarded) {
      placeFriendPack(run, progress.place);
    }
    if (flight.friend?.tow) {
      flight.friend.tow = followTowLine(
        flightWorldContext(flight),
        flight.player,
        flight.friend.tow,
      );
    }
    return false;
  },
  target: (run) =>
    (run.flight.friend?.tow && friendPlaceTarget(run, run.step.at)) ??
    friendPlaceTarget(run, { label: carriedItemName(run.step.craft) }),
  use: ({ flight, progress }) => {
    if (flight.friend?.tow) {
      return "talk";
    }
    flight.friend = { ...flight.friend, tow: { x: progress.place.x, y: progress.place.y } };
    return undefined;
  },
  useOffer: (run) => {
    const { content, flight, step } = run;
    const world = flightWorldContext(flight);
    const tow = flight.friend?.tow;
    if (!tow) {
      const craft = friendPlaceTarget(run, { label: step.craft })!;
      return worldDistance(world, craft, flight.player) <= JOB_TUNING.tow.attach
        ? { action: "tow", id: craft.id }
        : undefined;
    }
    const place = friendPlaceTarget(run, step.at);
    return place &&
      worldDistance(world, flight.player, place) <= content.tuning.talkRange &&
      worldDistance(world, tow, place) <= JOB_TUNING.tow.complete
      ? { action: "deliver", id: place.id }
      : undefined;
  },
};
