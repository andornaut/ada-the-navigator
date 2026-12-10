import type { AsteroidSize } from "./asteroidCatalog.ts";
import type { EnemyActorKind } from "./enemyActors.ts";
import type { EnemyArchetype } from "./enemyCatalog.ts";
import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import {
  STATION_DISCOVERY_RADIUS,
  STATION_EXCLUSION_RADIUS,
  TARGET_MARKER_RANGE,
} from "./ranges.ts";
import type { ShipPhysics } from "./shipPhysics.ts";
import type { GalaxyNumber, Weapon } from "./types.ts";
import { CHARTING_RADIUS } from "./world.ts";

const STATION_CELL_SIZE = 12000;
const STATION_JITTER = 4000;
/** The starter station's nearest distance from the flight start. */
const STARTER_STATION_MIN_DISTANCE = 1500;
/** Within the direction indicator's range, so Penny senses the starter station at launch. */
const STARTER_STATION_MAX_DISTANCE = TARGET_MARKER_RANGE;

export type UpgradeWeapon = Exclude<Weapon, "laser">;
export type UpgradeTrack = "shield" | "engine" | "tractor";

/** A tuning value with its level 1 base and one value per bought level from level 2. */
export interface LeveledValue {
  base: number;
  levels: readonly number[];
}

/** A cosmetic colour scheme for Ada's ship; Art designs each one. */
export interface PaintScheme {
  /** Player string key for the scheme's name. */
  label: string;
  /** The scheme's top colour, Art's `top` in ship-paint.json, which rims its item notice. */
  top: string;
}

export interface DestructionTiming {
  durationSeconds: number;
  releaseSeconds: number;
  spread: number;
}

export interface Destruction extends DestructionTiming {
  /** Under reduced motion: no burst, the drops appear already spread at the reduced release. */
  reduced: DestructionTiming;
}

/**
 * Station occupancy of the station grid (gameplay/economy.md "Stations"). A cell's distance r is
 * the shortest wrapped distance from the galactic center to its centre.
 */
export interface StationDensity {
  /**
   * Outer bounds of the areas that fixed stations count toward, by r: the first is the charting
   * circle, and a last area runs past the final bound to the galaxy's edge.
   */
  areas: readonly number[];
  /** Beyond the charting circle a cell's chance is `outerChance * (areas[0] / r) ** falloff`. */
  falloff: number;
  /**
   * Each galaxy's stations that stand apart from the grid, by area. They count toward their
   * area's average, so that area's cells hold a station less often.
   */
  fixed: Readonly<Partial<Record<GalaxyNumber, readonly number[]>>>;
  /**
   * A cell's chance inside the charting circle, about 10 stations there with the near-start shops
   * and the starter station.
   */
  innerChance: number;
  /** A station keeps this map spacing from every landmark; a cell whose station cannot is empty. */
  landmarkSpacing: number;
  /** The chance the falloff scales beyond the charting circle: one per 14,000 by 14,000 square. */
  outerChance: number;
  /**
   * The flight start's nearest Weapons station and nearest Equipment station within this
   * distance always stand, whatever their cells' chance. The starter station is one of them.
   */
  nearStartShops: number;
  /**
   * The flight start's own cell always holds the starter station, a seeded distance in this range
   * from the flight start. No other grid station or settlement is closer. It counts toward its
   * area like a fixed station.
   */
  starterDistance: { readonly max: number; readonly min: number };
}

export interface EconomyCatalog {
  /**
   * Chance by enemy kind, the same in every galaxy, of a free upgrade pickup
   * (gameplay/economy.md "Earning Stardust"). A destroyed small craft rolls it besides its
   * Stardust; a destroyed heavy's success replaces its Stardust, and a salvaged heavy rolls it
   * besides half its Stardust. Named bosses are capitals.
   */
  upgradeDropChance: Readonly<Record<EnemyActorKind, number>>;
  /**
   * An upgrade drop's weights (gameplay/economy.md "Earning Stardust"): each category's, then
   * each weapon's within Weapons. A category or weapon with nothing left leaves the pool.
   */
  upgradeDropWeights: {
    readonly categories: Readonly<Record<"engine" | "shield" | "tractor" | "weapons", number>>;
    readonly weapons: Readonly<Record<Weapon, number>>;
  };
  /**
   * Ammunition for every upgrade weapon (Laser is unlimited). Shop packs, new weapons, found
   * duplicates, and world pickups each award their own quantities. Eligible destroyed small craft
   * roll at `dropChance`, and non-crystal asteroids at their size's
   * `rockDropChance`. Ada must own a weapon other than Laser. The pack's weapon is selected among
   * eligible owned weapons by `dropWeights` on collection, including an upgrade pickup that falls
   * back to ammo.
   */
  ammo: {
    /** Maximum stored shots per finite-ammunition weapon. */
    capacity: number;
    dropChance: number;
    rockDropChance: Readonly<Record<AsteroidSize, number>>;
    dropWeights: Readonly<Record<UpgradeWeapon, number>>;
    duplicate: Readonly<Record<UpgradeWeapon, number>>;
    grant: Readonly<Record<UpgradeWeapon, number>>;
    pack: Readonly<Record<UpgradeWeapon, number>>;
    packPrice: number;
    worldPack: Readonly<Record<UpgradeWeapon, number>>;
  };
  /** Each upgrade weapon's purchase price: its level 2 upgrade price. */
  weaponPrices: Readonly<Record<UpgradeWeapon, number>>;
  /**
   * Each weapon's prices of levels 2 and up; level 1 is the base, so the level count is each
   * list's length plus 1.
   */
  weaponUpgradePrices: Readonly<Record<Weapon, readonly number[]>>;
  trackPrices: Readonly<Record<UpgradeTrack, readonly number[]>>;
  /**
   * Ada's speed and independent response times at engine levels 2 through 4. Level 1 uses
   * her base ship physics.
   */
  engineLevels: Readonly<Record<keyof ShipPhysics, readonly [number, number, number]>>;
  /**
   * The Shield capacity at levels 2 and 3. Shared recharge timing comes from content tuning.
   */
  shieldLevels: { readonly capacity: readonly [number, number, number] };
  /** Maximum-capacity fraction funded per whole ore and the ore-free recharge floor. */
  shieldRecharge: Readonly<{ capacityPerOre: number; freeCapacity: number }>;
  tractorRadius: LeveledValue;
  tractorSpeed: LeveledValue;
  paints: Readonly<Record<string, PaintScheme>>;
  /** Paint schemes in shop order, as Art's ship-paint.json lists them. */
  paintOrder: readonly string[];
  /** Paid schemes by purchase order; Classic never advances it. */
  paintPrices: readonly number[];
  /** The free starting scheme, always owned. */
  defaultPaint: string;
  /** Stardust in a discovery cache. */
  discoveryStardust: number;
  /**
   * Each archetype's destruction, from Art's destruction.json: the wreck releases its drops
   * at `releaseSeconds`, spread up to `spread` world units, and is gone at `durationSeconds`.
   */
  destruction: Readonly<Record<EnemyArchetype, Destruction>>;
  /** Destroyed asteroid drops: release delay in seconds and spread in world units. */
  rockRelease: { releaseSeconds: number; spread: number };
  stardustPickupGap: number;
  stardustPickupRadius: number;
  station: {
    /** Station placement grid cell, in world units. */
    cellSize: number;
    /** Side of the square band inside each cell where a station may sit. */
    jitter: number;
    /** Minimum separation between stations (gameplay/economy.md "Stations"). */
    minimumSpacing: number;
    /** How many cells hold a station, by distance from the galactic center. */
    density: StationDensity;
    /**
     * Minimum distance from the flight start of a full-layout station and of an Andromeda
     * settlement. The starter station alone stands closer.
     */
    originClearance: number;
    /** Minimum distance between a station and a story destination. */
    destinationClearance: number;
    /** World distance within which the direction indicator marks an undiscovered station (TARGET_MARKER_RANGE). */
    indicatorRange: number;
    /** The station's silhouette radius at its display size (art/destinations.md). */
    radius: number;
    /**
     * The station's exclusion zone: no rock, moving-rock path or enemy group is placed inside it
     * and enemy ships move outside it. It grants no protection (gameplay/rules.md "Protection").
     */
    exclusionRadius: number;
    /** Ada within this of a station's centre discovers it and cues its first meeting. */
    discoveryRadius: number;
  };
}

/**
 * The weapon each route position unlocks (gameplay/economy.md "Weapon unlocks"), cumulative along
 * the route; Phantom adds nothing new.
 */
export const WEAPON_UNLOCKS: Readonly<Record<RoutePosition, UpgradeWeapon | null>> = {
  1: "multiLaser",
  2: "rapidMissile",
  3: "heavyMissile",
  4: "scattershot",
  5: "phaser",
  6: null,
};

/** The upgrade weapons the galaxy at route `position` sells and drops, in route order. */
export function unlockedWeapons(position: RoutePosition): UpgradeWeapon[] {
  return ([1, 2, 3, 4, 5, 6] as const)
    .filter((at) => at <= position)
    .flatMap((at) => WEAPON_UNLOCKS[at] ?? []);
}

/** The highest new weapon or equipment level offered at a route position. */
export function upgradeLevelCap(position: RoutePosition): 3 | 4 {
  return position >= ROUTE_POSITION[2] ? 4 : 3;
}

/** Price levels 2 through 4 from the authored level 2 price. */
function tierPrices(base: number): readonly [number, number, number] {
  return [base, 2 * base, 4 * base];
}

/** Laser's upgrade prices, starting from the level 2 base used for every weapon. */
export const LASER_UPGRADE_PRICES = tierPrices(300);
/** The units in one world ammo pickup. */
export function worldAmmoPack(
  catalog: Pick<EconomyCatalog, "ammo">,
  weapon: UpgradeWeapon,
): number {
  return catalog.ammo.worldPack[weapon];
}

/** Each later weapon in weapon order costs this much more to upgrade, compounded. */
export const UPGRADE_PRICE_STEP = 1.25;

/**
 * Round each weapon's level 2 price up to the next 100 after compounding from Laser's base.
 * Each later level doubles that weapon's preceding price.
 */
export function weaponUpgradePrices(
  laserBase: number,
  step: number,
): Record<Weapon, readonly number[]> {
  const order: Weapon[] = ["laser", ...unlockedWeapons(6)];
  return Object.fromEntries<readonly number[]>(
    order.map((weapon, index) => [
      weapon,
      tierPrices(Math.ceil((laserBase * step ** index) / 100) * 100),
    ]),
  ) as Record<Weapon, readonly number[]>;
}

const UPGRADE_PRICES = weaponUpgradePrices(LASER_UPGRADE_PRICES[0], UPGRADE_PRICE_STEP);
const SHOP_AMMO_PACK = {
  heavyMissile: 75,
  multiLaser: 90,
  phaser: 75,
  rapidMissile: 180,
  scattershot: 120,
};

// Provisional tuning from gameplay/economy.md; station geometry is Tech's provisional layout.
export const ECONOMY: EconomyCatalog = {
  ammo: {
    capacity: 9999,
    // Separate ammo roll for destroyed small craft.
    dropChance: 0.15,
    // Each weapon about three quarters as likely as the one before it in weapon order.
    dropWeights: { heavyMissile: 9, multiLaser: 16, phaser: 5, rapidMissile: 12, scattershot: 7 },
    duplicate: {
      heavyMissile: 40,
      multiLaser: 90,
      phaser: 40,
      rapidMissile: 260,
      scattershot: 60,
    },
    grant: { heavyMissile: 120, multiLaser: 270, phaser: 120, rapidMissile: 780, scattershot: 180 },
    pack: SHOP_AMMO_PACK,
    packPrice: 25,
    rockDropChance: { huge: 0.09, large: 0.06, medium: 0.03, small: 0.01 },
    worldPack: {
      heavyMissile: SHOP_AMMO_PACK.heavyMissile / 3,
      multiLaser: SHOP_AMMO_PACK.multiLaser / 3,
      phaser: SHOP_AMMO_PACK.phaser / 3,
      rapidMissile: SHOP_AMMO_PACK.rapidMissile / 3,
      scattershot: SHOP_AMMO_PACK.scattershot / 3,
    },
  },
  defaultPaint: "classic",
  // Frigates and capitals have no shard art yet and keep a provisional 0.6 s break-apart,
  // with Art's 40% reduced spread.
  destruction: {
    capital: {
      durationSeconds: 0.6,
      reduced: { durationSeconds: 0.6, releaseSeconds: 0.6, spread: 16 },
      releaseSeconds: 0.6,
      spread: 40,
    },
    fighter: {
      durationSeconds: 0.43,
      reduced: { durationSeconds: 0.35, releaseSeconds: 0.23, spread: 6.72 },
      releaseSeconds: 0.14,
      spread: 16.8,
    },
    frigate: {
      durationSeconds: 0.6,
      reduced: { durationSeconds: 0.6, releaseSeconds: 0.6, spread: 12 },
      releaseSeconds: 0.6,
      spread: 30,
    },
    interceptor: {
      durationSeconds: 0.5,
      reduced: { durationSeconds: 0.39, releaseSeconds: 0.26, spread: 9.6 },
      releaseSeconds: 0.16,
      spread: 24,
    },
    // The platform breaks up like the frigate it is sized after.
    platform: {
      durationSeconds: 0.6,
      reduced: { durationSeconds: 0.6, releaseSeconds: 0.6, spread: 12 },
      releaseSeconds: 0.6,
      spread: 30,
    },
    retaliator: {
      durationSeconds: 0.6,
      reduced: { durationSeconds: 0.45, releaseSeconds: 0.3, spread: 13.44 },
      releaseSeconds: 0.19,
      spread: 33.6,
    },
    swarm: {
      durationSeconds: 0.39,
      reduced: { durationSeconds: 0.32, releaseSeconds: 0.21, spread: 5.28 },
      releaseSeconds: 0.13,
      spread: 13.2,
    },
  },
  discoveryStardust: 4,
  // Time to 90% is 1.10 / 1.00 / 0.90 s. Coasting from top speed to the 1% rest threshold
  // travels 180 world units at every level (gameplay/ships.md).
  engineLevels: {
    accelerationSeconds: [1.1 / Math.log(10), 1 / Math.log(10), 0.9 / Math.log(10)],
    aimTurnSeconds: [0.07, 0.06, 0.05],
    brakingSeconds: [180 / (0.99 * 200), 180 / (0.99 * 225), 180 / (0.99 * 250)],
    maxSpeed: [200, 225, 250],
    turnSeconds: [0.18, 0.16, 0.14],
  },
  paintOrder: ["classic", "cobalt", "seafoam", "graphite", "iris", "amber"],
  paintPrices: [1500, 2000, 2500, 3000, 3500],
  paints: {
    amber: { label: "paintAmber", top: "#f4b665" },
    classic: { label: "paintClassic", top: "#ffffff" },
    cobalt: { label: "paintCobalt", top: "#6f9ff0" },
    graphite: { label: "paintGraphite", top: "#ed3046" },
    iris: { label: "paintIris", top: "#8455bf" },
    seafoam: { label: "paintSeafoam", top: "#282d36" },
  },
  rockRelease: { releaseSeconds: 0.24, spread: 7.68 },
  // Shield upgrades add capacity. All levels share the content's recharge timing.
  shieldLevels: { capacity: [15, 20, 25] },
  shieldRecharge: { capacityPerOre: 0.02, freeCapacity: 0.1 },
  stardustPickupGap: 2,
  stardustPickupRadius: 5,
  station: {
    cellSize: STATION_CELL_SIZE,
    // Occupancy only gates a cell, so seeded positions never move.
    density: {
      areas: [CHARTING_RADIUS, 50000, 75000],
      falloff: 1.9,
      // Cartwheel's mining hub stands inside the charting circle.
      fixed: { 2: [1] },
      innerChance: 0.86,
      landmarkSpacing: 1020,
      nearStartShops: 1.5 * STATION_CELL_SIZE,
      outerChance: (STATION_CELL_SIZE / 14000) ** 2,
      starterDistance: { max: STARTER_STATION_MAX_DISTANCE, min: STARTER_STATION_MIN_DISTANCE },
    },
    destinationClearance: 1200,
    discoveryRadius: STATION_DISCOVERY_RADIUS,
    exclusionRadius: STATION_EXCLUSION_RADIUS,
    indicatorRange: TARGET_MARKER_RANGE,
    jitter: STATION_JITTER,
    minimumSpacing: (STATION_CELL_SIZE - STATION_JITTER) / Math.SQRT2,
    originClearance: 3000,
    radius: 60,
  },
  trackPrices: {
    engine: tierPrices(220),
    shield: tierPrices(450),
    tractor: tierPrices(190),
  },
  // The tractor beam's pull radius and speed by level, alike for every pickup.
  tractorRadius: { base: 60, levels: [90, 120, 150] },
  tractorSpeed: { base: 150, levels: [175, 200, 225] },
  upgradeDropChance: {
    capital: 0.05,
    fighter: 0.0025,
    frigate: 0.02,
    hostileStation: 0.05,
    interceptor: 0.0025,
    platform: 0.05,
    retaliator: 0.01,
    swarm: 0.0025,
  },
  upgradeDropWeights: {
    categories: { engine: 1, shield: 1, tractor: 1, weapons: 1 },
    // Each weapon half as likely as the one before it in weapon order.
    weapons: {
      heavyMissile: 8,
      laser: 64,
      multiLaser: 32,
      phaser: 2,
      rapidMissile: 16,
      scattershot: 4,
    },
  },
  // A weapon costs what its level 2 upgrade does.
  weaponPrices: {
    heavyMissile: UPGRADE_PRICES.heavyMissile[0]!,
    multiLaser: UPGRADE_PRICES.multiLaser[0]!,
    phaser: UPGRADE_PRICES.phaser[0]!,
    rapidMissile: UPGRADE_PRICES.rapidMissile[0]!,
    scattershot: UPGRADE_PRICES.scattershot[0]!,
  },
  weaponUpgradePrices: UPGRADE_PRICES,
};
