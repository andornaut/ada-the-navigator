/**
 * A held bounty's or rematch's ship in the flight (gameplay/quests.md "Station jobs" and "Captain
 * rematches"): where a board may offer one, its formation at the offered spot, and its release when
 * the job ends.
 */
import { randomInt, weightedPick } from "@andornaut/game-kit/runtime/random";

import { AMBIENT_PACK_PREFIX } from "../../data/enemyIdentity.ts";
import { enemyRandom } from "../../data/enemyRandom.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { bountyMember, bountyPackId, bountyShip, bountyShipId, rebuiltBossId } from "../bounty.ts";
import {
  liveEnemy,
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
import { stationFormationClear } from "../stations/formation/index.ts";
import type { FlightState, HeldJob, SpaceObject } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { enterBoss, fittingEscorts } from "./bossEscorts.ts";
import { bossPlacementContext, combat } from "./flightShared.ts";
import { canonicalObject, clearOfExclusionZones, spawnEnemy } from "./placement.ts";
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

/** A rematch's boss at a spot, as the story fight places it. */
function rebuiltBoss(
  content: GameContent,
  flight: FlightState,
  id: string,
  { x, y }: Vec,
): SpaceObject {
  const boss = spawnEnemy(content, flight, "capital", id, { x, y });
  boss.persistent = true;
  canonicalObject(flight, boss);
  return boss;
}

/** Whether a rematch's boss may wait at `spot` with at least `escorts` of its opening escorts. */
export function rematchSpotClear(
  content: GameContent,
  flight: FlightState,
  id: string,
  escorts: number,
  spot: Vec,
): boolean {
  if (!bountySpotClear(content, flight, spot)) {
    return false;
  }
  const boss = rebuiltBoss(content, flight, id, spot);
  return (
    clearOfExclusionZones(content, boss, flight) &&
    stationFormationClear(bossPlacementContext(content, flight), [boss]) &&
    fittingEscorts(content, flight, boss).length >= escorts
  );
}

/**
 * Clears what an earlier fight left of an accepted rematch's formation, its casualty records
 * included, so the boss is placed whole. A boss that still fights stays, and the job takes it.
 */
export function clearBeatenBoss(content: GameContent, flight: FlightState, job: HeldJob): void {
  const id = rebuiltBossId(job);
  const boss = id === undefined ? undefined : bountyShip(flight, job);
  if (id === undefined || (boss && liveEnemy(boss) && !boss.enemy?.disabled)) {
    return;
  }
  const world = flightWorldContext(flight);
  for (const key of Object.keys(flight.world.notables)) {
    if (key === id || key.startsWith(`${id}:`)) {
      worldDiscardNotable(world, content, key, flight);
    }
  }
  flight.objects = flight.objects.filter((object) => !bountyMember(job, object));
}

/**
 * Keeps the held job's formation in the flight: a ship already there is retained, and one that
 * is not, as in a new flight, is placed whole at the job's saved spot. A bounty's hull, escort kind
 * and escort count follow from the job; a rematch's are its story fight's.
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
  const boss = rebuiltBossId(job);
  if (boss !== undefined) {
    enterBoss(content, rebuiltBoss(content, flight, boss, job.target), flight);
    return;
  }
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
 * Ends the flight's hold on a job's formation: in view it flies on as ordinary drones, and out of
 * view it leaves the world.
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
