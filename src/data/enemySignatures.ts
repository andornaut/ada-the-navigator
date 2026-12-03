import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import { PHANTOM_FLAGSHIP_ID } from "./enemyIdentity.ts";
import { enemyRandom } from "./enemyRandom.ts";
import { type GalaxyPair, galaxyPair } from "./enemyWeaponLevels.ts";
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

const POINT_DEFENSE_MOUNTS = {
  "weapon-rear-left": HEAVY_SIGNATURES.capital.pointDefense,
  "weapon-rear-right": HEAVY_SIGNATURES.capital.pointDefense,
} as const;

/** Named capital turret overrides in route order. Other active mounts carry Laser. */
const BOSS_TURRETS: Readonly<Record<string, Readonly<Partial<Record<string, EnemyWeapon>>>>> = {
  [`1:${SUNFLOWER_CAPITAL_BOSS.id}`]: {
    ...POINT_DEFENSE_MOUNTS,
    "weapon-left": "chargedLance",
    "weapon-right": "rapidMissile",
  },
  [`2:${WHIRLPOOL_CAPITAL_BOSS.id}`]: {
    "weapon-left": "chargedLance",
    "weapon-rear-left": "rapidMissile",
    "weapon-rear-right": "rapidMissile",
    "weapon-right": "rapidMissile",
  },
  [`3:${NEEDLE_CADENCE.id}`]: {
    ...POINT_DEFENSE_MOUNTS,
    "claw-left": "heavyMissile",
    "claw-right": "heavyMissile",
    "weapon-left": "phaser",
    "weapon-right": "heavyMissile",
  },
  [`4:${ANDROMEDA_REDACT.id}`]: {
    ...POINT_DEFENSE_MOUNTS,
    "claw-left": "multiLaser",
    "claw-right": "phaser",
    "weapon-left": "phaser",
    "weapon-right": "multiLaser",
  },
  [`5:${CARTWHEEL_CLAIM.id}`]: {
    ...POINT_DEFENSE_MOUNTS,
    "stern-left": "mineLayer",
    "stern-right": "mineLayer",
  },
  [`6:${PHANTOM_FLAGSHIP_ID}`]: {
    "claw-left": "multiLaser",
    "claw-right": "chargedLance",
    "stern-left": "mineLayer",
    "stern-right": "mineLayer",
    "weapon-left": "chargedLance",
    "weapon-rear-left": "heavyMissile",
    "weapon-rear-right": "heavyMissile",
    "weapon-right": "multiLaser",
  },
};

/** Named capitals carry this multiple of their galaxy's `capital` hull; the flagship keeps its own. */
export const NAMED_BOSS_HULL_SHARE = 1.5;

/** Whether ship `shipId` at a route position is a named capital boss other than the flagship. */
export function namedCapitalBoss(position: RoutePosition, shipId: string): boolean {
  return shipId !== PHANTOM_FLAGSHIP_ID && Object.hasOwn(BOSS_TURRETS, `${position}:${shipId}`);
}

/**
 * Every enemy shared-weapon mount, fixed front guns included, fires at this fraction of Ada's
 * rate for the same weapon at the same level, by galaxy pair.
 */
export const SHARED_MOUNT_RATES = { 1: 0.4, 2: 0.5, 3: 0.6 } as const satisfies Record<
  GalaxyPair,
  number
>;

/** The fraction of Ada's same-level rate every enemy shared-weapon mount fires at. */
export function enemySharedMountRate(position: RoutePosition): number {
  return SHARED_MOUNT_RATES[galaxyPair(position)];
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
  const { variants } = PLATFORM_SIGNATURE;
  const roll = random();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new RangeError("Platform variant draw must be in [0, 1)");
  }
  return variants[Math.floor(roll * variants.length)]!;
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

/** Assigns weapons to existing active mounts. Unnamed capitals keep one seeded specialist. */
export function signatureLoadout(
  archetype: "capital" | "frigate",
  position: RoutePosition,
  shipId: string,
  activeMounts: readonly string[],
): ReadonlyMap<string, EnemyWeapon> {
  const role = HEAVY_SIGNATURES[archetype];
  const boss = archetype === "capital" ? BOSS_TURRETS[`${position}:${shipId}`] : undefined;
  if (boss) {
    return new Map(activeMounts.map((id) => [id, boss[id] ?? role.remaining]));
  }
  const special =
    archetype === "capital"
      ? HEAVY_SIGNATURES.capital[capitalProfile(position, shipId)]
      : HEAVY_SIGNATURES.frigate;
  const pointDefense: Readonly<Partial<Record<string, EnemyWeapon>>> =
    archetype === "capital" ? POINT_DEFENSE_MOUNTS : {};
  return new Map(
    activeMounts.map((id) => [
      id,
      id === special.mount ? special.weapon : (pointDefense[id] ?? role.remaining),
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

/** Existing v1 tiers use the actual route positions, rather than fixed two-position bands. */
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
