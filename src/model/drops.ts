import { chance, randomStream } from "@andornaut/game-kit/runtime/random";

import type { AsteroidSize } from "../data/asteroidCatalog.ts";
import type { EconomyCatalog } from "../data/economy.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { type EnemyArchetype, enemyStardustRange, HEAVIES } from "../data/enemyCatalog.ts";
import { NAMED_BOSSES } from "../data/enemyHullBars.ts";
import { wreckEnemyId } from "../data/enemyIdentity.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber, Weapon } from "../data/types.ts";
import type { SpaceObject } from "./types.ts";

/** Stardust pickups, from drops or discovery caches, carry an amount. */
export function carriesStardust(object: Pick<SpaceObject, "amount" | "kind" | "role">): boolean {
  return object.kind === "pickup" && object.role !== "cargo" && object.amount !== undefined;
}

/** A discovery cache: a Stardust pickup placed as a discovery, drawn with the cache art. */
export function isDiscoveryCache(object: Pick<SpaceObject, "amount" | "kind" | "role">): boolean {
  return object.role === "discovery" && carriesStardust(object);
}

export interface Drop {
  stardust: number;
  /** An upgrade pickup, whose gift is chosen when Ada collects it (upgradeDrops.ts). */
  upgrade: boolean;
}

/** Landmark and story-place placement keep this sequence so every required place still places. */
export function dropRandom(seed: number, id: string): () => number {
  let n = seed >>> 0;
  for (let index = 0; index < id.length; index++) {
    n = Math.imul(n ^ id.charCodeAt(index), 2654435761) >>> 0;
  }
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

interface EnemyPayoutIdentity {
  readonly id: string;
  readonly seed: number;
}

/** A destroyed enemy or a discovery cache, whose galaxy sets its payout range. */
interface DefeatIdentity extends EnemyPayoutIdentity {
  readonly galaxy: GalaxyNumber;
}

/** One payout per original actor and flight seed, independent of the upgrade and ammo streams. */
export function enemyStardust(identity: DefeatIdentity, archetype: EnemyActorKind): number {
  const kind = NAMED_BOSSES.has(wreckEnemyId(identity.id)) ? "namedBoss" : archetype;
  return payoutWithin(enemyStardustRange(identity.galaxy, kind), identity);
}

/** One payout per discovery cache and flight seed, within its galaxy's range. */
export function discoveryStardust(
  { discoveryStardust: { start, step } }: Pick<EconomyCatalog, "discoveryStardust">,
  identity: DefeatIdentity,
): number {
  const more = step * (ROUTE_POSITION[identity.galaxy] - 1);
  return payoutWithin([start[0] + more, start[1] + more], identity);
}

/** A payout drawn evenly from an inclusive range. */
function payoutWithin(
  [low, high]: readonly [number, number],
  identity: EnemyPayoutIdentity,
): number {
  const count = high - low + 1;
  const next = randomStream(identity.seed, `enemy-stardust:${wreckEnemyId(identity.id)}`);
  // Reject the short final bucket so each integer has exactly the same number of source draws.
  const range = 2 ** 32;
  const bucket = Math.floor(range / count);
  let offset: number;
  do {
    offset = Math.floor((next() * range) / bucket);
  } while (offset >= count);
  return low + offset;
}

/** Heavy upgrades replace the full Stardust payout and keep the prior upgrade seed. */
export function rollHeavyDefeatUpgrade(
  catalog: EconomyCatalog,
  { id, seed }: EnemyPayoutIdentity,
  archetype: EnemyActorKind,
): boolean {
  return chance(
    randomStream(seed, `salvage:${wreckEnemyId(id)}`),
    catalog.upgradeDropChance[archetype],
  );
}

/** A destroyed enemy's payout, with an exclusive upgrade outcome for heavies. */
export function rollEnemyDrop(
  catalog: EconomyCatalog,
  identity: DefeatIdentity,
  archetype: EnemyActorKind,
  next: () => number,
): Drop {
  const heavy = archetype === "hostileStation" || HEAVIES.includes(archetype);
  if (heavy && rollHeavyDefeatUpgrade(catalog, identity, archetype)) {
    return { stardust: 0, upgrade: true };
  }
  return {
    stardust: enemyStardust(identity, archetype),
    upgrade: !heavy && chance(next, catalog.upgradeDropChance[archetype]),
  };
}

/** Whether Ada owns a weapon an ammo pack can hold: any other than Laser, in any galaxy. */
function ownsAmmoWeapon(owned: readonly Weapon[]): boolean {
  return owned.some((weapon) => weapon !== "laser");
}

/**
 * Whether a destroyed small craft drops an ammo pack pickup: at the ammo drop chance, apart from
 * its upgrade roll, while Ada owns a weapon other than Laser; a destroyed heavy never does.
 */
export function rollAmmoDrop(
  catalog: EconomyCatalog,
  owned: readonly Weapon[],
  archetype: EnemyActorKind,
  next: () => number,
): boolean {
  const eligible =
    archetype === "fighter" ||
    archetype === "swarm" ||
    archetype === "interceptor" ||
    archetype === "retaliator";
  return eligible && ownsAmmoWeapon(owned) && chance(next, catalog.ammo.dropChance);
}

/**
 * Whether a destroyed asteroid drops an ammo pack pickup: at the rock ammo drop chance for its
 * size while Ada owns a weapon other than Laser. Ore field rocks skip this roll.
 */
export function rollRockAmmoDrop(
  catalog: EconomyCatalog,
  owned: readonly Weapon[],
  size: AsteroidSize,
  next: () => number,
): boolean {
  return ownsAmmoWeapon(owned) && chance(next, catalog.ammo.rockDropChance[size]);
}

/**
 * A salvaged heavy's drop: Stardust within the salvage range, and an upgrade pickup at its
 * kind's chance.
 */
export function rollSalvageDrop(
  catalog: EconomyCatalog,
  identity: EnemyPayoutIdentity,
  archetype: EnemyArchetype,
  next: () => number,
): Drop {
  return {
    stardust: payoutWithin(catalog.salvageStardust, identity),
    upgrade: chance(next, catalog.upgradeDropChance[archetype]),
  };
}

/** Split one resource reward into five-unit bundles, then its single-unit remainder. */
export function splitResourcePickup(amount: number): number[] {
  const total = Math.max(0, Math.floor(amount));
  return [...Array<number>(Math.floor(total / 5)).fill(5), ...Array<number>(total % 5).fill(1)];
}
