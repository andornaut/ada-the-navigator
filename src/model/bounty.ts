import { AMBIENT_PACK_PREFIX } from "../data/enemyIdentity.ts";
import { encounterOf, liveEnemy, packMemberId } from "./geography.ts";
import type { FlightState, HeldJob, SpaceObject } from "./types.ts";

// A held bounty's ship and escorts (gameplay/quests.md "Station jobs"): an ordinary capital's
// formation the flight retains while the job is held.

const BOUNTY_PACK_PREFIX = `${AMBIENT_PACK_PREFIX}bounty:`;

/** The pack of a bounty's ship. Its ambient prefix draws the hull as ambient capitals draw theirs. */
export const bountyPackId = ({ id }: Pick<HeldJob, "id">): string => `${BOUNTY_PACK_PREFIX}${id}`;
export const bountyShipId = (job: Pick<HeldJob, "id">): string =>
  packMemberId(bountyPackId(job), 0);

/** Whether a ship flies in a held bounty's formation; a dropped job's released ships do not. */
export function heldBounty(object: SpaceObject): boolean {
  return (
    object.persistent === true && object.enemy?.packId?.startsWith(BOUNTY_PACK_PREFIX) === true
  );
}

/** Whether a ship flies in this job's formation, held or released. */
export function bountyMember(job: Pick<HeldJob, "id">, object: SpaceObject): boolean {
  const pack = object.enemy?.packId;
  return pack != null && encounterOf(pack) === bountyPackId(job);
}

/** The bounty's ship where it is now, loaded or retained. */
export function bountyShip(
  flight: Pick<FlightState, "objects" | "world">,
  job: Pick<HeldJob, "id">,
): SpaceObject | undefined {
  const id = bountyShipId(job);
  return (
    flight.objects.find((object) => object.id === id && liveEnemy(object)) ??
    flight.world.notables[id] ??
    undefined
  );
}

/** Whether the held bounty's ship was destroyed, by anyone: retained ships leave a tombstone. */
export function bountyDestroyed(
  flight: Pick<FlightState, "world">,
  job: Pick<HeldJob, "id">,
): boolean {
  return flight.world.notables[bountyShipId(job)] === null;
}

/** Whether Phantom's drones have stood down: its flagship is salvaged. */
export function phantomStoodDown(flight: Pick<FlightState, "galaxy" | "phantom">): boolean {
  return flight.galaxy === 6 && flight.phantom?.phase === "salvaged";
}

/** Whether a ship patrols home and never fires: every drone but a held bounty's formation. */
export function standsDown(
  flight: Pick<FlightState, "galaxy" | "phantom">,
  object: SpaceObject,
): boolean {
  return phantomStoodDown(flight) && !heldBounty(object);
}

/** Whether no loaded enemy may fire, so enemy shots, mines and beams clear. */
export function enemyFireEnds(
  flight: Pick<FlightState, "galaxy" | "objects" | "phantom">,
): boolean {
  return (
    phantomStoodDown(flight) &&
    !flight.objects.some((object) => heldBounty(object) && liveEnemy(object))
  );
}
