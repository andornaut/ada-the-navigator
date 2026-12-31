import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../../data/economy.ts";
import type { PhantomFriendStep } from "../../data/friendStories/index.ts";
import { phantomFriendStory } from "../../data/friendStories/phantom.ts";
import { JOB_TUNING } from "../../data/jobs.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { Vec } from "../../data/types.ts";
import { carryPickup, pickupTouched } from "../flight/index.ts";
import { archieGone } from "../phantomDeparture.ts";
import { SEARCH_GLINT } from "../pickupBody.ts";
import type { FriendProgress } from "../types.ts";
import { shipTuning } from "../upgrades.ts";
import { flightWorldContext, worldDistance, wrapPoint } from "../world/index.ts";
import { friendPlaceTarget } from "./places.ts";
import { talkRules } from "./talk.ts";
import type { FriendGalaxyRules, FriendRun } from "./types.ts";

const { glint, radius } = JOB_TUNING.search;

/** Where each story's ball is. The tractor beam moves it, and a load puts it back. */
const balls = new WeakMap<FriendProgress, Vec>();

/** The ball's hidden spot, drawn from its area as a Search job's lost item is. */
function ball({ flight, progress }: Pick<FriendRun, "flight" | "progress">): Vec {
  const known = balls.get(progress);
  if (known) {
    return known;
  }
  const { x, y } = progress.place;
  const next = randomStream(1, `friend:6:ball:${x},${y}`);
  const reach = Math.sqrt(next()) * radius * 0.8;
  const angle = next() * Math.PI * 2;
  const { worldSide } = flightWorldContext(flight);
  const point = { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
  const spot = worldSide === undefined ? point : wrapPoint(worldSide, point);
  balls.set(progress, spot);
  return spot;
}

export const phantomFriendRules: FriendGalaxyRules<PhantomFriendStep> = {
  // The friend waits until the flagship has flown out of view.
  due: (progress, flight) =>
    archieGone(progress) && !flight?.objects.some(({ id }) => id === PHANTOM_FLAGSHIP),
  place: ({ phantom }) => phantom?.waypoint,
  steps: {
    found: {
      ...talkRules,
      cue: ({ step }) => ({ id: "aboard", line: step.aboard }),
    },
    search: {
      glint: (run) => {
        const spot = ball(run);
        const { flight } = run;
        return worldDistance(flightWorldContext(flight), spot, flight.player) <= glint
          ? spot
          : undefined;
      },
      step: (run, dt, { collect }) => {
        const { content, flight } = run;
        const spot = ball(run);
        carryPickup(shipTuning(ECONOMY, content, flight.levels), dt, flight, spot);
        const { pickupRadius } = content.tuning.flight;
        if (!pickupTouched(content, flight, spot, pickupRadius, SEARCH_GLINT ?? null)) {
          return false;
        }
        collect(spot, true);
        return true;
      },
      target: (run) => {
        const target = friendPlaceTarget(run, run.step.at);
        return target && { ...target, area: radius };
      },
    },
  },
  story: ({ phantom }) => phantomFriendStory(phantom?.freed),
};
