import { randomInt, randomStream } from "@andornaut/game-kit/runtime/random";

import { encounterTable } from "../../data/enemyCatalog.ts";
import type { FriendPlace, FriendStepBase } from "../../data/friendStories/index.ts";
import type { Vec } from "../../data/types.ts";
import { placeHuntingPack } from "../flight/index.ts";
import type { FlightState } from "../types.ts";
import { friendPointId, type FriendRun, type FriendTarget } from "./types.ts";

/** How far a pack's drones spread around their point, in world units. */
const PACK_SPREAD = 110;

/** Where a place of the galaxy is in this flight, if the flight knows it. */
export function knownPlaceTarget(flight: FlightState, id: string): FriendTarget | undefined {
  const place =
    flight.objects.find((object) => object.id === id && object.kind !== "enemy") ??
    flight.world.notables[id];
  return place ? { id, x: place.x, y: place.y } : undefined;
}

/** Where a place of a story is in this flight, if its galaxy's place is known to the flight. */
export function friendPlaceTarget(
  { flight, progress }: Pick<FriendRun<FriendStepBase>, "flight" | "progress">,
  at: FriendPlace,
): FriendTarget | undefined {
  if ("label" in at) {
    const { x, y } = progress.place;
    return { id: friendPointId(flight.galaxy), label: at.label, x, y };
  }
  return knownPlaceTarget(flight, at.id);
}

/** Places the story's one swarm pack of the galaxy's ordinary size, once in a step's flight. */
export function placeFriendPack(
  { content, flight, progress }: FriendRun<FriendStepBase>,
  point: Vec,
): void {
  const swarm = encounterTable(flight.galaxy).find(({ archetype }) => archetype === "swarm");
  if (flight.friend?.pack || !swarm) {
    return;
  }
  const id = `friend:${flight.galaxy}:${progress.step}`;
  const [least, most] = swarm.groupSize;
  const count = randomInt(randomStream(flight.seed, id), least, most + 1);
  flight.friend = { ...flight.friend, pack: true };
  placeHuntingPack(content, id, point, count, flight, { archetype: "swarm", spread: PACK_SPREAD });
}
