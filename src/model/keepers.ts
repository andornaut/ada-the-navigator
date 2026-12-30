import { randomPick, randomStream } from "@andornaut/game-kit/runtime/random";

import type { CastKey } from "../data/cast.ts";
import type { EconomyCatalog } from "../data/economy.ts";
import { type KeeperGreetings, KEEPERS, PHANTOM_KEEPER_GREETINGS } from "../data/keepers.ts";
import { KEEPER_NAME_PARTS } from "../data/stationCopy.ts";
import type { GalaxyNumber } from "../data/types.ts";
import {
  HUB_STATION,
  type StationPlacementContext,
  worldStationById,
  worldStationsNear,
} from "./stations/index.ts";
import { identityStream, type LayoutContext } from "./world/index.ts";

// Which keeper greets at a station (gameplay/rules.md "Species and greeters"): a station's rank by
// distance from its galaxy's origin picks one of the galaxy's three keepers in turn, so the nearest
// three stations have different keepers. Cartwheel's mining hub is always Quartz's, and its other
// stations take Slate and Garnet in turn. Ranks come from the station generator alone, never from
// saved state. Phantom's stations have a Blurb until its aftermath is complete, then Admiral Archie.

export type KeeperKey = CastKey | "archie";

/** The model supplies completion only after the approved Phantom aftermath is complete. */
interface StationKeeperContext extends StationPlacementContext {
  readonly phantomComplete?: boolean;
}

/** What the station card's keeper block shows: the keeper and the docking's line on show. */
export interface StationGreeting {
  /** Text range of a chart receipt's amount and currency in the joined welcome. */
  readonly chartPayout?: readonly [start: number, end: number];
  readonly displayName: string;
  /** How many lines this docking shows. */
  readonly count: number;
  /** The line on show, from 0. */
  readonly index: number;
  readonly keeper: KeeperKey;
  readonly line: string;
}

/** `greetings` are the keeper's own lines, separate from galaxy welcome copy. */
export type StationKeeper =
  | { readonly greetings: KeeperGreetings; readonly key: "archie" }
  | { readonly greetings?: KeeperGreetings; readonly key: CastKey };

/**
 * A generated station's rank in its galaxy: how many of the galaxy's stations sit nearer the
 * origin, ties broken by id. Null for an id no station of the galaxy has.
 */
function worldStationRank(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): number | null {
  const site = worldStationById(context, catalog, galaxy, id);
  if (!site) {
    return null;
  }
  const reach = Math.hypot(site.x, site.y);
  return worldStationsNear(context, catalog, galaxy, reach, { x: 0, y: 0 }).filter((other) => {
    const near = Math.hypot(other.x, other.y);
    return near < reach || (near === reach && other.id < site.id);
  }).length;
}

export function stationRank(
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): number | null {
  return worldStationRank({}, catalog, galaxy, id);
}

/** The authored hub label or the personal name drawn by the layout and the station. */
export function stationKeeperPersonalName(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  id: string,
): string {
  if (id === HUB_STATION) {
    return "Quartz";
  }
  const [given, family] = KEEPER_NAME_PARTS[galaxy];
  const random = randomStream(identityStream(layout, galaxy), `keeper-name:${id}`);
  const givenName = randomPick(random, given);
  return `${givenName} ${randomPick(random, family)}`;
}

/** The keeper at a real station; Phantom's is Admiral Archie once the context completes it. */
export function worldStationKeeper(
  context: StationKeeperContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): StationKeeper | null {
  if (galaxy === 6) {
    if (worldStationById(context, catalog, galaxy, id) === null) {
      return null;
    }
    return context.phantomComplete === true
      ? { greetings: PHANTOM_KEEPER_GREETINGS, key: "archie" }
      : { key: "blurb-settler" };
  }
  const keepers = KEEPERS[galaxy];
  if (!keepers) {
    return null;
  }
  const { greetings, keepers: keys } = keepers;
  if (galaxy === 2 && id === HUB_STATION) {
    return { greetings: keepers.hub ?? greetings, key: keys[0] };
  }
  const rank = worldStationRank(context, catalog, galaxy, id);
  if (rank === null) {
    return null;
  }
  // Cartwheel's other stations take its second and third keepers in turn.
  const key = galaxy === 2 ? keys[1 + (rank % 2)]! : keys[rank % keys.length]!;
  return { greetings, key };
}

/** The keeper on the shared layout, with Phantom's aftermath incomplete. */
export function stationKeeper(
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): StationKeeper | null {
  return worldStationKeeper({}, catalog, galaxy, id);
}

/**
 * The lines one docking shows: the full greeting the first time, then one later line in turn,
 * the station's own count of later dockings picking it.
 */
export function greetingLines(
  greetings: Pick<KeeperGreetings, "later"> & { readonly first: readonly string[] },
  docked: number,
): readonly string[] {
  return docked === 0 ? greetings.first : [greetings.later[(docked - 1) % greetings.later.length]!];
}
