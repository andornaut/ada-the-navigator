/**
 * A held bounty's ship in the flight (gameplay/quests.md "Station jobs"): where a board may offer
 * one, its formation at the offered spot, and its release when the job ends.
 */
import { randomInt, weightedPick } from "@andornaut/game-kit/runtime/random";

import { AMBIENT_PACK_PREFIX } from "../../data/enemyIdentity.ts";
import { enemyRandom } from "../../data/enemyRandom.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { bountyMember, bountyPackId, bountyShipId } from "../bounty.ts";
import {
  recordUnloadedPackMember,
  worldDiscardNotable,
  worldPrunePackState,
  worldSyncFlightRegion,
} from "../geography.ts";
import {
  type EnemyTarget,
  excludedBy,
  formationReach,
  groupFormation,
  type SpawnRules,
} from "../spawn/planner/index.ts";
import { spawnRules } from "../spawn/targets/index.ts";
import type { FlightState, HeldJob } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { combat } from "./flightShared.ts";
import { shipNearView } from "./viewEntry.ts";
import { flightSpawnExclusions, placeGroup } from "./worldGeneration.ts";

/** The ambient capital group of the region at `spot`, in every cleared galaxy. */
function capitalGroup(
  flight: FlightState,
  spot: Vec,
): { readonly rules: SpawnRules; readonly target: EnemyTarget } {
  const world = flightWorldContext(flight);
  const rules = spawnRules(flight.galaxy, world.worldSide, true);
  const distance = worldDistance(world, { x: 0, y: 0 }, spot);
  const band = rules.bands.findLast(({ from }) => distance >= from) ?? rules.bands[0]!;
  return { rules, target: band.enemies.find(({ kind }) => kind === "capital")! };
}

/** Whether a bounty's formation at `spot` keeps out of every zone ambient groups keep out of. */
export function bountySpotClear(content: GameContent, flight: FlightState, spot: Vec): boolean {
  const { rules, target } = capitalGroup(flight, spot);
  const radius = formationReach(rules.gap, [target]);
  const zones = flightSpawnExclusions(content, flight, radius, spot);
  return excludedBy(rules, zones, "enemy", { radius, x: spot.x, y: spot.y }) === undefined;
}

/**
 * Keeps the held bounty's formation in the flight: a ship already there is retained, and one that
 * is not, as in a new flight, is placed whole at the job's saved spot. Its hull, escort kind and
 * escort count follow from the job.
 */
export function placeBounty(content: GameContent, flight: FlightState, job: HeldJob): void {
  const id = bountyShipId(job);
  if (Object.hasOwn(flight.world.notables, id)) {
    return;
  }
  const loaded = flight.objects.find((object) => object.id === id);
  if (loaded?.persistent === true) {
    return;
  }
  if (loaded) {
    // Taken again while its released ship still flies.
    for (const object of flight.objects) {
      if (bountyMember(job, object)) {
        object.persistent = true;
      }
    }
    return;
  }
  flight.objects = flight.objects.filter((object) => !bountyMember(job, object));
  const pack = bountyPackId(job);
  const { rules, target } = capitalGroup(flight, job.target);
  const next = enemyRandom(`formation:${pack}`);
  const options = target.escorts!;
  const escort = weightedPick(
    next,
    options,
    options.map(({ weight }) => weight),
  );
  const [least, most] = escort.groupSize;
  const group = groupFormation(
    rules.gap,
    "",
    pack.slice(AMBIENT_PACK_PREFIX.length),
    pack,
    target,
    escort,
    randomInt(next, least, most + 1),
    1,
    { x: job.target.x, y: job.target.y },
    next(),
  );
  placeGroup(content, pack, group, new Set(flight.objects.map((object) => object.id)), flight);
  for (const object of flight.objects) {
    if (bountyMember(job, object)) {
      object.persistent = true;
    }
  }
  const state = combat(flight);
  (state.ambientFireAt ??= {})[pack] = null;
  // Only a rolled pack, whose id names its encounter cell, is recorded as profiled.
  delete state.profiledPacks?.[pack];
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
}

/**
 * Ends the flight's hold on a bounty's formation: in view it flies on as an ordinary ambient
 * group, and out of view it leaves the world.
 */
export function releaseBounty(content: GameContent, flight: FlightState, job: HeldJob): void {
  const world = flightWorldContext(flight);
  for (const object of Object.values(flight.world.notables)) {
    if (object && bountyMember(job, object)) {
      worldDiscardNotable(world, content, object.id, flight);
    }
  }
  const members = flight.objects.filter((object) => bountyMember(job, object));
  for (const object of members) {
    object.persistent = false;
  }
  if (!members.some((object) => object.hp > 0 && shipNearView(flight, object))) {
    members.forEach((object) => {
      recordUnloadedPackMember(object, flight);
    });
    flight.objects = flight.objects.filter((object) => !members.includes(object));
  }
  worldPrunePackState(world, flight);
}
