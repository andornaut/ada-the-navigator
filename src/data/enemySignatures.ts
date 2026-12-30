import { randomPick } from "@andornaut/game-kit/runtime/random";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import { PHANTOM_FLAGSHIP_ID } from "./enemyIdentity.ts";
import { enemyRandom } from "./enemyRandom.ts";
import type { RoutePosition } from "./galaxies.ts";
import type { EnemyWeapon, Weapon } from "./types.ts";

export const SMALL_CRAFT_SIGNATURES = {
  fighter: "multiLaser",
  interceptor: "laser",
  retaliator: "rapidMissile",
  swarm: "laser",
} as const satisfies Record<string, Weapon>;

/**
 * A second forward weapon a small craft fires along its facing beside its signature weapon, from
 * Art's flush `port` (a `facing` hardpoint): the retaliator's Multi-Laser leaves its prow. The
 * interceptor's two ports come from its hull file (src/model/muzzles.ts).
 */
export const SMALL_CRAFT_SECOND_WEAPONS = {
  interceptor: { weapon: "phaser" },
  retaliator: { port: "prow", weapon: "multiLaser" },
} as const satisfies Partial<
  Record<keyof typeof SMALL_CRAFT_SIGNATURES, { port?: string; weapon: Weapon }>
>;

export const HEAVY_SIGNATURES = {
  capital: {
    lance: { mount: "weapon-left", weapon: "chargedLance" },
    mine: { mount: "weapon-rear-right", weapon: "mineLayer" },
    pointDefense: "scattershot",
    remaining: "laser",
  },
  frigate: { mount: "port", remaining: "laser", weapon: "heavyMissile" },
  /** Every frigate's and capital's fixed front guns, but for a boss's own (BOSS_WEAPONS). */
  frontGun: "multiLaser",
} as const;

/** The weapons of a named capital or the flagship. */
interface BossWeapons {
  /** Its fixed front guns' weapon, null for no front guns; HEAVY_SIGNATURES.frontGun when absent. */
  readonly frontGun?: null | Weapon;
  /** Its turrets by mount. A mount left out stays unarmed under Art's capped plate. */
  readonly turrets: Readonly<Partial<Record<string, EnemyWeapon>>>;
}

/**
 * Boss weapons in route order. Every ship, its fixed front guns included, carries at most eight
 * weapon mounts, four of one weapon and, but for the flagship, four weapons (gameplay/ships.md
 * "Enemy weapons").
 */
const BOSS_WEAPONS: Readonly<Record<string, BossWeapons>> = {
  [`1:${SUNFLOWER_CAPITAL_BOSS.id}`]: {
    frontGun: null,
    turrets: {
      "claw-left": "multiLaser",
      "claw-right": "multiLaser",
      "weapon-left": "laser",
      "weapon-rear-left": "scattershot",
      "weapon-rear-right": "scattershot",
      "weapon-right": "laser",
    },
  },
  [`2:${WHIRLPOOL_CAPITAL_BOSS.id}`]: {
    frontGun: "laser",
    turrets: {
      "weapon-left": "heavyMissile",
      "weapon-rear-left": "rapidMissile",
      "weapon-rear-right": "rapidMissile",
      "weapon-right": "heavyMissile",
    },
  },
  [`3:${NEEDLE_CADENCE.id}`]: {
    frontGun: "laser",
    turrets: {
      "weapon-left": "chargedLance",
      "weapon-rear-left": "scattershot",
      "weapon-rear-right": "scattershot",
      "weapon-right": "phaser",
    },
  },
  [`4:${ANDROMEDA_REDACT.id}`]: {
    turrets: {
      "claw-left": "laser",
      "claw-right": "laser",
      "weapon-left": "heavyMissile",
      "weapon-rear-left": "ringBurst",
      "weapon-rear-right": "ringBurst",
      "weapon-right": "heavyMissile",
    },
  },
  [`5:${CARTWHEEL_CLAIM.id}`]: {
    frontGun: "scattershot",
    turrets: {
      "claw-left": "rapidMissile",
      "claw-right": "rapidMissile",
      "weapon-left": "multiLaser",
      "weapon-rear-left": "mineLayer",
      "weapon-rear-right": "mineLayer",
      "weapon-right": "multiLaser",
    },
  },
  [`6:${PHANTOM_FLAGSHIP_ID}`]: {
    turrets: {
      "claw-left": "chargedLance",
      "claw-right": "chargedLance",
      "weapon-left": "heavyMissile",
      "weapon-rear-left": "ringBurst",
      "weapon-rear-right": "ringBurst",
      "weapon-right": "rapidMissile",
    },
  },
};

/** The weapon a ship's fixed front guns fire, null for a boss without them. */
export function frontGunWeapon(
  archetype: string,
  position: RoutePosition,
  shipId: string,
): null | Weapon {
  const own = bossWeapons(archetype, position, shipId)?.frontGun;
  return own === undefined ? HEAVY_SIGNATURES.frontGun : own;
}

/** Whether a hardpoint is a front gun port of a ship without front guns: no gun and no stump. */
export function emptyFrontPort(
  archetype: string,
  position: RoutePosition,
  shipId: string,
  hardpoint: string,
): boolean {
  return hardpoint.startsWith("prow-") && frontGunWeapon(archetype, position, shipId) === null;
}

function bossWeapons(
  archetype: string,
  position: RoutePosition,
  shipId: string,
): BossWeapons | undefined {
  return archetype === "capital" ? BOSS_WEAPONS[`${position}:${shipId}`] : undefined;
}

/** Whether ship `shipId` at a route position is a named capital boss other than the flagship. */
export function namedCapitalBoss(position: RoutePosition, shipId: string): boolean {
  return shipId !== PHANTOM_FLAGSHIP_ID && Object.hasOwn(BOSS_WEAPONS, `${position}:${shipId}`);
}

/**
 * Every enemy shared-weapon mount, fixed front guns included, fires at this fraction of
 * Ada's rate for the same weapon at the same level, by route position (gameplay/ships.md "Enemy
 * weapons").
 */
export const SHARED_MOUNT_RATES = {
  1: 0.3,
  2: 0.32,
  3: 0.34,
  4: 0.36,
  5: 0.38,
  6: 0.4,
} as const satisfies Record<RoutePosition, number>;

/** The fraction of Ada's same-level rate every enemy shared-weapon mount fires at. */
export function enemySharedMountRate(position: RoutePosition): number {
  return SHARED_MOUNT_RATES[position];
}

export const CAPITAL_PROFILE_SELECTION = {
  lanceWeight: 1,
  mineFromPosition: 5,
  mineWeight: 1,
} as const;

/**
 * A turret platform's active mounts by route position. `port` carries the platform's variant,
 * drawn with equal weight when it is placed; every other mount carries a Scattershot.
 */
export const PLATFORM_SIGNATURE = {
  fill: ["port", "starboard", "aft"],
  // Needle's platforms, before Cartwheel's on the route, arm Cartwheel's two turrets.
  tiers: [
    { count: 2, position: 5 },
    { count: 3, position: 6 },
  ],
  variants: ["multiLaser", "rapidMissile"],
} as const;

/** A turret platform's variant: the weapon beside its Scattershot. */
export type PlatformWeapon = (typeof PLATFORM_SIGNATURE.variants)[number];

/** Whether a saved value is a platform weapon variant. */
export function isPlatformWeapon(value: unknown): value is PlatformWeapon {
  return PLATFORM_SIGNATURE.variants.some((variant) => variant === value);
}

/** The weapon a platform of `variant` carries on mount `id`. */
export function platformMountWeapon(
  variant: PlatformWeapon,
  id: string,
): PlatformWeapon | "scattershot" {
  return id === "port" ? variant : "scattershot";
}

/** Draws a platform's variant with equal weight from the placement's uniform draw source. */
export function drawPlatformWeapon(random: () => number): PlatformWeapon {
  return randomPick(random, PLATFORM_SIGNATURE.variants);
}

/**
 * Hostile stations arm all eight mounts in every galaxy. `pairs` lists the weapons on
 * `weapon-0` to `weapon-3`; each repeats on the opposite mount, four further on.
 */
export const HOSTILE_STATION_SIGNATURE = {
  fill: [
    "weapon-0",
    "weapon-1",
    "weapon-2",
    "weapon-3",
    "weapon-4",
    "weapon-5",
    "weapon-6",
    "weapon-7",
  ],
  pairs: ["heavyMissile", "ringBurst", "phaser", "rapidMissile"],
  tiers: [
    { hullHp: 150, position: 4 },
    { hullHp: 155, position: 5 },
    { hullHp: 160, position: 6 },
  ],
} as const satisfies {
  fill: readonly string[];
  pairs: readonly EnemyWeapon[];
  tiers: readonly { hullHp: number; position: RoutePosition }[];
};

/** The weapon on a hostile station mount, the same as on its opposite mount. */
export function hostileStationWeapon(mount: string): EnemyWeapon {
  const { fill, pairs } = HOSTILE_STATION_SIGNATURE;
  const index = fill.findIndex((id) => id === mount);
  if (index < 0) {
    throw new RangeError(`Unknown hostile station mount ${mount}`);
  }
  return pairs[index % pairs.length]!;
}

export function capitalProfile(position: RoutePosition, shipId: string): "lance" | "mine" {
  const { lanceWeight, mineFromPosition, mineWeight } = CAPITAL_PROFILE_SELECTION;
  return position >= mineFromPosition &&
    enemyRandom(`capital-profile:${position}:${shipId}`)() < mineWeight / (mineWeight + lanceWeight)
    ? "mine"
    : "lance";
}

/** An ordinary capital carries two Scattershots. */
const CAPITAL_SCATTERSHOTS = 2;

/**
 * The capital's turret mounts from bow to stern, mounts level with each other in fill order: the
 * order of the catalog's mount offsets, which every capital design's Art hardpoints share.
 */
export const CAPITAL_MOUNTS_FRONT_TO_BACK = [
  "claw-left",
  "claw-right",
  "weapon-left",
  "weapon-right",
  "weapon-rear-left",
  "weapon-rear-right",
] as const;

/**
 * Assigns weapons to the active mounts. A boss carries its BOSS_WEAPONS. An ordinary heavy keeps
 * its specialist, a capital's Scattershots take the front-most of its other active mounts
 * (CAPITAL_MOUNTS_FRONT_TO_BACK; gameplay/ships.md "Enemy weapons") and the rest carry Laser.
 */
export function signatureLoadout(
  archetype: "capital" | "frigate",
  position: RoutePosition,
  shipId: string,
  activeMounts: readonly string[],
): ReadonlyMap<string, EnemyWeapon> {
  const boss = bossWeapons(archetype, position, shipId)?.turrets;
  if (boss) {
    return new Map(
      activeMounts.flatMap((id) => {
        const weapon = boss[id];
        return weapon ? [[id, weapon] as const] : [];
      }),
    );
  }
  const special =
    archetype === "capital"
      ? HEAVY_SIGNATURES.capital[capitalProfile(position, shipId)]
      : HEAVY_SIGNATURES.frigate;
  const front: readonly string[] =
    archetype === "capital"
      ? CAPITAL_MOUNTS_FRONT_TO_BACK.filter(
          (id) => activeMounts.includes(id) && id !== special.mount,
        ).slice(0, CAPITAL_SCATTERSHOTS)
      : [];
  const { remaining } = HEAVY_SIGNATURES[archetype];
  return new Map(
    activeMounts.map((id) => [
      id,
      id === special.mount
        ? special.weapon
        : front.includes(id)
          ? HEAVY_SIGNATURES.capital.pointDefense
          : remaining,
    ]),
  );
}

export interface SignatureTier {
  readonly mounts: Readonly<Record<string, { readonly armed: true } | null>>;
  readonly positions: readonly [RoutePosition, RoutePosition];
}

function weaponTier(
  fill: readonly string[],
  position: RoutePosition,
  count: number,
): SignatureTier {
  return {
    mounts: Object.fromEntries(
      fill.map((id, index) => [id, index < count ? { armed: true } : null]),
    ),
    positions: [position, position],
  };
}

/** One tier per route position that changes the count, rather than fixed two-position bands. */
export function platformSignatureTiers(): readonly SignatureTier[] {
  return PLATFORM_SIGNATURE.tiers.map(({ count, position }) =>
    weaponTier(PLATFORM_SIGNATURE.fill, position, count),
  );
}

export function hostileStationSignatureTiers(): readonly SignatureTier[] {
  const { fill } = HOSTILE_STATION_SIGNATURE;
  return HOSTILE_STATION_SIGNATURE.tiers.map(({ position }) =>
    weaponTier(fill, position, fill.length),
  );
}

/** Station hull by route position, independent of weapon count and hardpoint HP. */
export function hostileStationHullHp(position: RoutePosition): number | undefined {
  return HOSTILE_STATION_SIGNATURE.tiers.find((tier) => tier.position === position)?.hullHp;
}
