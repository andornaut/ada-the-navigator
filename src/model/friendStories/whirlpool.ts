import { CALF } from "../../data/activities.ts";
import type { FriendStepBase, WhirlpoolFriendStep } from "../../data/friendStories/index.ts";
import { calfAtHome, calfAtStone, calfPlay } from "../../data/friendStories/whirlpool.ts";
import type { Vec } from "../../data/types.ts";
import { steerCalf, stepCalf } from "../calf.ts";
import type { GuidedCalf } from "../types.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../world/index.ts";
import { friendPlaceTarget, placeFriendPack } from "./places.ts";
import {
  type FriendGalaxyRules,
  friendPointId,
  type FriendRun,
  type FriendSight,
} from "./types.ts";

const FAMILY = { id: "family" } as const;

/**
 * Within this of its spot at the stone, the calf leaves Ada and swims there. Within this of its
 * place in the family, a calf that does not follow her swims back to it.
 */
const SPOT_REACH = 300;

const REST: Vec = { x: 0, y: 0 };

/** The calf has arrived within this of where it swims. */
const ARRIVED = 2;

/** World units towards Ada from the calf that cover its art, so that none of it is in view. */
const OUT_OF_VIEW = 80;

/**
 * One step of the calf by itself towards a goal that moves at `velocity`, slowing over the last
 * second. It holds its way against currents. Returns true once it is there.
 */
function swimTo(
  { content, flight }: FriendRun<FriendStepBase>,
  dt: number,
  goal: { readonly at: Vec; readonly velocity: Vec },
  calf: GuidedCalf,
): boolean {
  calf.following = false;
  const at = worldPoint(flightWorldContext(flight), calf, goal.at);
  steerCalf(
    content.tuning.physics,
    dt,
    (cap) => {
      const gap = Math.hypot(at.x - calf.x, at.y - calf.y);
      const share = gap > cap ? cap / gap : 1;
      return {
        x: (at.x - calf.x) * share + goal.velocity.x,
        y: (at.y - calf.y) * share + goal.velocity.y,
      };
    },
    calf,
  );
  calf.x += calf.velocity.x * dt;
  calf.y += calf.velocity.y * dt;
  return Math.hypot(at.x - calf.x, at.y - calf.y) <= ARRIVED;
}

/** The story's calf in this flight, placed at rest where its step begins. */
function calfFrom({ flight }: FriendRun<FriendStepBase>, start: Vec): GuidedCalf {
  const follower = flight.friend?.follower ?? {
    following: false,
    velocity: { x: 0, y: 0 },
    x: start.x,
    y: start.y,
  };
  flight.friend = { ...flight.friend, follower };
  return follower;
}

function calfSeen(
  { flight }: FriendRun<FriendStepBase>,
  { onScreen }: FriendSight,
  calf: Vec,
): boolean {
  const ada = worldPoint(flightWorldContext(flight), calf, flight.player);
  const gap = Math.hypot(ada.x - calf.x, ada.y - calf.y);
  const share = gap > OUT_OF_VIEW ? OUT_OF_VIEW / gap : 1;
  return onScreen({
    x: calf.x + (ada.x - calf.x) * share,
    y: calf.y + (ada.y - calf.y) * share,
  });
}

export const whirlpoolFriendRules: FriendGalaxyRules<WhirlpoolFriendStep> = {
  steps: {
    calfHome: {
      step: (run, dt, sight) => {
        const { flight, progress } = run;
        const calf = calfFrom(run, calfAtStone(progress.place));
        const family = friendPlaceTarget(run, FAMILY);
        return (
          !family ||
          !calfSeen(run, sight, calf) ||
          swimTo(run, dt, calfPlay(family, flight.time), calf)
        );
      },
    },
    calfLead: {
      cue: ({ flight, progress, step }, { heard, onScreen }) => {
        if (flight.friend?.follower?.following && !heard("followed")) {
          return { id: "followed", line: step.followed };
        }
        return onScreen(progress.place) ? { id: "near", line: step.near } : undefined;
      },
      step: (run, dt) => {
        const { content, flight, progress } = run;
        const family = friendPlaceTarget(run, FAMILY);
        if (!family) {
          return false;
        }
        const world = flightWorldContext(flight);
        const calf = calfFrom(run, calfAtHome(family));
        const stone = worldPoint(world, family, progress.place);
        placeFriendPack(run, { x: (family.x + stone.x) / 2, y: (family.y + stone.y) / 2 });
        const spot = calfAtStone(progress.place);
        if (worldDistance(world, calf, spot) > SPOT_REACH) {
          const ada = worldPoint(world, calf, flight.player);
          const home = calfAtHome(family);
          if (
            !calf.following &&
            worldDistance(world, calf, ada) > CALF.follow &&
            worldDistance(world, calf, home) <= SPOT_REACH
          ) {
            swimTo(run, dt, { at: home, velocity: REST }, calf);
            return false;
          }
          stepCalf(world, flight.galaxy, content.tuning.physics, dt, ada, calf);
          return false;
        }
        if (!swimTo(run, dt, { at: spot, velocity: REST }, calf)) {
          return false;
        }
        Object.assign(calf, { ...spot, velocity: { x: 0, y: 0 } });
        return true;
      },
      target: (run) => {
        const { flight, progress, step } = run;
        const world = flightWorldContext(flight);
        const calf = flight.friend?.follower;
        const family = friendPlaceTarget(run, FAMILY);
        if (
          calf?.following ||
          (calf && worldDistance(world, calf, calfAtStone(progress.place)) <= SPOT_REACH)
        ) {
          return friendPlaceTarget(run, step.at!);
        }
        if (family && (!calf || worldDistance(world, calf, family) <= SPOT_REACH)) {
          return family;
        }
        return (
          calf && { id: friendPointId(flight.galaxy), label: "Whale calf", x: calf.x, y: calf.y }
        );
      },
    },
  },
};
