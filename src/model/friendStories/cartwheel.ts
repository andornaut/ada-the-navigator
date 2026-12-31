import type { CartwheelFriendStep } from "../../data/friendStories/index.ts";
import { leavePilotShip } from "../storyShips.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { placeFriendPack } from "./places.ts";
import type { FriendGalaxyRules } from "./types.ts";

export const cartwheelFriendRules: FriendGalaxyRules<CartwheelFriendStep> = {
  over: ({ flight }) => {
    if (flight.friend?.tow) {
      leavePilotShip(flight, flight.friend.tow);
    }
  },
  steps: {
    escort: {
      cue: ({ progress, step }, { onScreen }) =>
        onScreen(progress.place) ? { id: "near", line: step.guarded } : undefined,
      // It is over where the talk opens: beside the ship, out of danger.
      step: (run) => {
        const { content, flight, progress } = run;
        placeFriendPack(run, progress.place);
        return (
          flight.dangerFor <= 0 &&
          worldDistance(flightWorldContext(flight), flight.player, progress.place) <=
            content.tuning.talkRange
        );
      },
    },
  },
};
