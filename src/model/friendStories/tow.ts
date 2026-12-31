import { randomInt, randomStream } from "@andornaut/game-kit/runtime/random";

import { encounterTable } from "../../data/enemyCatalog.ts";
import type { FriendTowStep } from "../../data/friendStories/index.ts";
import { carriedItemName } from "../../data/itemNames.ts";
import { JOB_TUNING } from "../../data/jobs.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { placeHuntingPack } from "../flight/index.ts";
import { followTowLine } from "../jobs.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import type { FriendRun, FriendStepRules } from "./types.ts";

/** How far a pack's drones spread around the story's place, in world units. */
const PACK_SPREAD = 110;

export const friendCraftId = (galaxy: GalaxyNumber): string => `friend:${galaxy}:craft`;

type TowRun = FriendRun<FriendTowStep>;

const recipient = ({ flight, step }: TowRun) =>
  flight.objects.find(({ id, kind }) => kind === "destination" && id === step.deliverTo) ??
  flight.world.notables[step.deliverTo];

/** One swarm pack of the galaxy's ordinary size, placed once a flight. */
function placePack({ content, flight, progress }: TowRun): void {
  const swarm = encounterTable(flight.galaxy).find(({ archetype }) => archetype === "swarm");
  if (flight.friend?.pack || !swarm) {
    return;
  }
  const id = `friend:${flight.galaxy}:${progress.step}`;
  const [least, most] = swarm.groupSize;
  const count = randomInt(randomStream(flight.seed, id), least, most + 1);
  flight.friend = { ...flight.friend, pack: true };
  placeHuntingPack(content, id, progress.place, count, flight, {
    archetype: "swarm",
    spread: PACK_SPREAD,
  });
}

export const towRules: FriendStepRules<FriendTowStep> = {
  cue: ({ flight, progress, step }, onScreen) =>
    flight.friend?.tow
      ? { id: "attached", line: step.attached }
      : onScreen(progress.place)
        ? { id: "near", line: step.near }
        : undefined,
  step: (run) => {
    const { flight } = run;
    placePack(run);
    if (flight.friend?.tow) {
      flight.friend.tow = followTowLine(
        flightWorldContext(flight),
        flight.player,
        flight.friend.tow,
      );
    }
  },
  target: (run) => {
    const { flight, progress, step } = run;
    const place = flight.friend?.tow && recipient(run);
    return place
      ? { id: step.deliverTo, x: place.x, y: place.y }
      : {
          id: friendCraftId(flight.galaxy),
          label: carriedItemName(step.craft),
          x: progress.place.x,
          y: progress.place.y,
        };
  },
  use: ({ flight, progress }) => {
    flight.friend = { ...flight.friend, tow: { x: progress.place.x, y: progress.place.y } };
  },
  useOffer: (run) => {
    const { content, flight, progress, step } = run;
    const world = flightWorldContext(flight);
    const tow = flight.friend?.tow;
    if (!tow) {
      return worldDistance(world, progress.place, flight.player) <= JOB_TUNING.tow.attach
        ? { action: "tow", id: friendCraftId(flight.galaxy) }
        : undefined;
    }
    const place = recipient(run);
    return place &&
      worldDistance(world, flight.player, place) <= content.tuning.talkRange &&
      worldDistance(world, tow, place) <= JOB_TUNING.tow.complete
      ? { action: "deliver", id: step.deliverTo }
      : undefined;
  },
};
