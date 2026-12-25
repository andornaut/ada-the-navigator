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
  interceptor: "phaser",
  retaliator: "rapidMissile",
  swarm: "laser",
} as const satisfies Record<string, Weapon>;

/**
 * A second forward weapon a small craft fires along its facing beside its signature weapon, from
 * Art's flush `port` (a `facing` hardpoint): the retaliator's Multi-Laser leaves its prow.
 */
export const SMALL_CRAFT_SECOND_WEAPONS = {
  retaliator: { port: "prow", weapon: "multiLaser" },
} as const satisfies Partial<
  Record<keyof typeof SMALL_CRAFT_SIGNATURES, { port: string; weapon: Weapon }>
>;

export const HEAVY_SIGNATURES = {
  capital: {
    lance: { mount: "weapon-left", weapon: "chargedLance" },
    mine: { mount: "stern-right", weapon: "mineLayer" },
    pointDefense: "scattershot",
    remaining: "laser",
  },
  frigate: { mount: "port", remaining: "laser", weapon: "heavyMissile" },
  /** Every frigate's and capital's fixed front guns, named bosses and the flagship included. */
  frontGun: "multiLaser",
} as const;

/**
 * A named capital's fixed turrets and whether it also carries the Scattershots, which take its
 * front-most free mounts. Other active mounts carry Laser.
 */
interface BossTurrets {
  /** Multiplies the damage per hit of a weapon on every mount it carries, front guns included. */
  readonly damage?: Readonly<Partial<Record<EnemyWeapon, number>>>;
  /** Divides the interval of every weapon mount it carries (gameplay/ships.md "Boss order"). */
  readonly fireRate: number;
  /** Its hull HP; the flagship's is FLAGSHIP_HULL_HP. */
  readonly hull?: number;
  readonly scattershots: boolean;
  readonly turrets: Readonly<Partial<Record<string, EnemyWeapon>>>;
}

/** Named capital turrets in route order. */
const BOSS_TURRETS: Readonly<Record<string, BossTurrets>> = {
  [`1:${SUNFLOWER_CAPITAL_BOSS.id}`]: {
    damage: { scattershot: 0.8 },
    fireRate: 0.7,
    hull: 150,
    scattershots: true,
    turrets: { "weapon-left": "chargedLance", "weapon-right": "rapidMissile" },
  },
  [`2:${WHIRLPOOL_CAPITAL_BOSS.id}`]: {
    damage: { rapidMissile: 0.6 },
    fireRate: 1,
    hull: 165,
    scattershots: false,
    turrets: {
      "weapon-left": "chargedLance",
      "weapon-rear-left": "rapidMissile",
      "weapon-rear-right": "rapidMissile",
      "weapon-right": "rapidMissile",
    },
  },
  [`3:${NEEDLE_CADENCE.id}`]: {
    damage: { multiLaser: 2, scattershot: 0.8 },
    fireRate: 1.7,
    hull: 250,
    scattershots: true,
    turrets: {
      "claw-left": "heavyMissile",
      "claw-right": "heavyMissile",
      "weapon-left": "phaser",
      "weapon-right": "heavyMissile",
    },
  },
  [`4:${ANDROMEDA_REDACT.id}`]: {
    fireRate: 1.3,
    hull: 275,
    scattershots: true,
    turrets: {
      "claw-left": "multiLaser",
      "claw-right": "phaser",
      "weapon-left": "phaser",
      "weapon-right": "multiLaser",
    },
  },
  [`5:${CARTWHEEL_CLAIM.id}`]: {
    fireRate: 1.1,
    hull: 303,
    scattershots: true,
    turrets: { "stern-left": "mineLayer", "stern-right": "mineLayer" },
  },
  [`6:${PHANTOM_FLAGSHIP_ID}`]: {
    damage: { heavyMissile: 0.85, multiLaser: 1.6 },
    fireRate: 0.7,
    scattershots: false,
    turrets: {
      "claw-left": "multiLaser",
      "claw-right": "chargedLance",
      "stern-left": "mineLayer",
      "stern-right": "mineLayer",
      "weapon-left": "chargedLance",
      "weapon-rear-left": "heavyMissile",
      "weapon-rear-right": "heavyMissile",
      "weapon-right": "multiLaser",
    },
  },
};

/** Whether ship `shipId` at a route position is a named capital boss other than the flagship. */
export function namedCapitalBoss(position: RoutePosition, shipId: string): boolean {
  return shipId !== PHANTOM_FLAGSHIP_ID && Object.hasOwn(BOSS_TURRETS, `${position}:${shipId}`);
}

/** A named capital boss's hull HP. */
export function bossHullHp(position: RoutePosition, shipId: string): number {
  return BOSS_TURRETS[`${position}:${shipId}`]!.hull!;
}

/** The number a ship divides its mounts' intervals by: its boss fire rate, or 1 for other ships. */
export function bossFireRate(position: RoutePosition, archetype: string, shipId: string): number {
  return archetype === "capital" ? (BOSS_TURRETS[`${position}:${shipId}`]?.fireRate ?? 1) : 1;
}

/** A ship's share of `weapon`'s ordinary damage per hit: its boss damage share, or 1. */
export function bossDamageShare(
  position: RoutePosition,
  archetype: string,
  shipId: string,
  weapon: EnemyWeapon,
): number {
  return archetype === "capital"
    ? (BOSS_TURRETS[`${position}:${shipId}`]?.damage?.[weapon] ?? 1)
    : 1;
}

/**
 * Every enemy shared-weapon mount, fixed front guns included, fires at this fraction of Ada's
 * rate for the same weapon at the same level, by route position (gameplay/ships.md "Enemy
 * weapons").
 */
export const SHARED_MOUNT_RATES = {
  1: 0.3,
  2: 0.35,
  3: 0.4,
  4: 0.45,
  5: 0.5,
  6: 0.55,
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
 * A turret platform's active mounts by route position. Each platform is one weapon variant,
 * drawn with equal weight when it is placed; every active mount carries that weapon.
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

/** A turret platform's weapon variant. */
export type PlatformWeapon = (typeof PLATFORM_SIGNATURE.variants)[number];

/** Whether a saved value is a platform weapon variant. */
export function isPlatformWeapon(value: unknown): value is PlatformWeapon {
  return PLATFORM_SIGNATURE.variants.some((variant) => variant === value);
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
    { hullHp: 200, position: 4 },
    { hullHp: 225, position: 5 },
    { hullHp: 250, position: 6 },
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

/** A capital carries two Scattershots, named bosses with them included. */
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
  "stern-left",
  "stern-right",
] as const;

/**
 * Assigns weapons to the active mounts. Unnamed capitals keep one seeded specialist. A
 * capital's Scattershots take the front-most of its free active mounts
 * (CAPITAL_MOUNTS_FRONT_TO_BACK; gameplay/ships.md "Enemy weapons").
 */
export function signatureLoadout(
  archetype: "capital" | "frigate",
  position: RoutePosition,
  shipId: string,
  activeMounts: readonly string[],
): ReadonlyMap<string, EnemyWeapon> {
  const frontToBack: readonly string[] = CAPITAL_MOUNTS_FRONT_TO_BACK;
  const role = HEAVY_SIGNATURES[archetype];
  const boss = archetype === "capital" ? BOSS_TURRETS[`${position}:${shipId}`] : undefined;
  const special =
    archetype === "capital"
      ? HEAVY_SIGNATURES.capital[capitalProfile(position, shipId)]
      : HEAVY_SIGNATURES.frigate;
  const fixed: Readonly<Partial<Record<string, EnemyWeapon>>> = boss?.turrets ?? {
    [special.mount]: special.weapon,
  };
  const scattershots = archetype === "capital" && (boss?.scattershots ?? true);
  const front = scattershots
    ? frontToBack
        .filter((id) => activeMounts.includes(id) && !Object.hasOwn(fixed, id))
        .slice(0, CAPITAL_SCATTERSHOTS)
    : [];
  return new Map(
    activeMounts.map((id) => [
      id,
      fixed[id] ?? (front.includes(id) ? HEAVY_SIGNATURES.capital.pointDefense : role.remaining),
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
