import type { AsteroidSize } from "./asteroidCatalog.ts";
import type { EnemyActorKind } from "./enemyActors.ts";
import type { EnemyArchetype } from "./enemyCatalog.ts";
import { type DefeatProfile, ENEMY_DEFEAT } from "./enemyDefeat.ts";
import type { RoutePosition } from "./galaxies.ts";
import type { LabelKey } from "./labels.ts";
import { STATION_DISCOVERY_RADIUS, STATION_EXCLUSION_RADIUS } from "./ranges.ts";
import { adaBrakingSeconds, type ShipPhysics } from "./shipPhysics.ts";
import type { GalaxyNumber, Weapon } from "./types.ts";
import { FINAL_UPGRADE_LEVEL } from "./upgradeLevels.ts";
import { CHARTING_RADIUS } from "./world.ts";

const [engineTwoSpeed, engineThreeSpeed, engineFourSpeed, engineFiveSpeed] = [200, 225, 250, 275];

const STATION_CELL_SIZE = 12000;
const STATION_JITTER = 4000;
/** The starter station's nearest distance from the flight start. */
const STARTER_STATION_MIN_DISTANCE = 1500;
/**
 * The starter station's farthest distance from the flight start: the level 1 radar's points of
 * interest range, so Penny senses it at launch. Placement never reads the radar level.
 */
const STARTER_STATION_MAX_DISTANCE = 2500;

export type UpgradeWeapon = Exclude<Weapon, "laser">;
export type UpgradeTrack = "shield" | "engine" | "tractor" | "radar";

/** One value per bought level, from level 2 to the final level. */
type BoughtLevels = readonly [number, number, number, number];

/** A tuning value with its level 1 base and one value per bought level from level 2. */
export interface LeveledValue {
  base: number;
  levels: readonly number[];
}

/** A cosmetic colour scheme for Ada's ship; Art designs each one. */
export interface PaintScheme {
  /** Player string key for the scheme's name. */
  label: LabelKey;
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
  /** The cells whose r is within this hold a station with the inner chance. */
  chartingRadius: number;
  /** Beyond the charting circle a cell's chance is in proportion to `(chartingRadius / r) ** falloff`. */
  falloff: number;
  /**
   * Each galaxy's stations inside the charting circle that stand apart from the grid. They count
   * toward the circle's average, so its cells hold a station less often.
   */
  fixed: Readonly<Partial<Record<GalaxyNumber, number>>>;
  /**
   * A cell's chance inside the charting circle, about 10 stations there with the near-start shops
   * and the starter station.
   */
  innerChance: number;
  /** A station keeps this map spacing from every landmark; a cell whose station cannot is empty. */
  landmarkSpacing: number;
  /**
   * The flight start's nearest station on each colour of the cells' checkerboard within
   * this distance always stand, whatever their cells' chance. The starter station is one of them.
   */
  nearStartShops: number;
  /** Each galaxy draws its station total from this range; the cells beyond the circle fill it. */
  perGalaxy: { readonly max: number; readonly min: number };
  /**
   * The flight start's own cell always holds the starter station, a seeded distance in this range
   * from the flight start. No other grid station or settlement is closer. It counts toward the
   * charting circle like a fixed station.
   */
  starterDistance: { readonly max: number; readonly min: number };
}

export interface EconomyCatalog {
  /**
   * Chance by enemy kind, the same in every galaxy, of a free upgrade pickup
   * (gameplay/economy.md "Earning Stardust"). A destroyed small craft rolls it besides its
   * Stardust; a destroyed heavy's success replaces its Stardust, and a salvaged heavy rolls it
   * besides its Stardust. Named bosses are capitals.
   */
  upgradeDropChance: Readonly<Record<EnemyActorKind, number>>;
  /**
   * An upgrade drop's weights (gameplay/economy.md "Earning Stardust"): each category's, then
   * each weapon's within Weapons. A category or weapon with nothing left leaves the pool.
   */
  upgradeDropWeights: {
    readonly categories: Readonly<Record<UpgradeTrack | "weapons", number>>;
    readonly weapons: Readonly<Record<Weapon, number>>;
  };
  /**
   * Ammunition for every upgrade weapon (Laser is unlimited). A new weapon grants two shop packs,
   * a found duplicate one, and a world pickup a third of one. Eligible
   * destroyed small craft roll at `dropChance`, and non-crystal asteroids at their size's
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
    grant: Readonly<Record<UpgradeWeapon, number>>;
    pack: Readonly<Record<UpgradeWeapon, number>>;
    /** Each weapon's shop pack price, in Stardust. */
    packPrice: Readonly<Record<UpgradeWeapon, number>>;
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
   * Ada's speed and independent response times at engine levels 2 and up. Level 1 uses
   * her base ship physics.
   */
  engineLevels: Readonly<Record<keyof ShipPhysics, BoughtLevels>>;
  /**
   * The Shield capacity at levels 2 and up. Shared recharge timing comes from content tuning.
   */
  shieldLevels: { readonly capacity: BoughtLevels };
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
  /** The Stardust range of a salvaged wreck, both ends included. */
  salvageStardust: readonly [number, number];
  /**
   * Each archetype's destruction, from Art's destruction guide: the wreck releases its drops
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
const WEAPON_UNLOCKS: Readonly<Record<RoutePosition, UpgradeWeapon | null>> = {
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

/** The highest weapon or equipment level sold or dropped at a route position. */
export function upgradeLevelCap(position: RoutePosition): number {
  return Math.min(position + 1, FINAL_UPGRADE_LEVEL);
}

/** Each upgrade level past level 2 adds this share of the level 2 price. */
export const UPGRADE_PRICE_SHARE = 0.5;
/** Prices past level 2 are multiples of this many Stardust. */
const UPGRADE_PRICE_STEP = 50;

/**
 * Prices of level 2 through the final level from the authored level 2 price, which stands as set;
 * each later one is rounded to the nearest price step, halves down.
 */
function tierPrices(levelTwo: number): readonly number[] {
  const later = Array.from(
    { length: FINAL_UPGRADE_LEVEL - 2 },
    (_, index) =>
      UPGRADE_PRICE_STEP *
      Math.ceil((levelTwo * (1 + UPGRADE_PRICE_SHARE * (index + 1))) / UPGRADE_PRICE_STEP - 0.5),
  );
  return [levelTwo, ...later];
}

/** The units in one world ammo pickup. */
export function worldAmmoPack(
  catalog: Pick<EconomyCatalog, "ammo">,
  weapon: UpgradeWeapon,
): number {
  return catalog.ammo.worldPack[weapon];
}

/** Each weapon's upgrade prices from its authored level 2 price. */
const UPGRADE_PRICES: Readonly<Record<Weapon, readonly number[]>> = {
  heavyMissile: tierPrices(350),
  laser: tierPrices(250),
  multiLaser: tierPrices(250),
  phaser: tierPrices(500),
  rapidMissile: tierPrices(300),
  scattershot: tierPrices(450),
};
/** The world pickup, each weapon's one authored ammunition size (gameplay/economy.md). */
const AMMO_PICKUP: Readonly<Record<UpgradeWeapon, number>> = {
  heavyMissile: 15,
  multiLaser: 30,
  phaser: 15,
  rapidMissile: 30,
  scattershot: 15,
};
const PICKUPS_PER_SHOP_PACK = 3;
const SHOP_PACKS_PER_GRANT = 2;

/** Each weapon's ammunition in `count` pickups. */
function ammoPickups(count: number): Record<UpgradeWeapon, number> {
  return {
    heavyMissile: count * AMMO_PICKUP.heavyMissile,
    multiLaser: count * AMMO_PICKUP.multiLaser,
    phaser: count * AMMO_PICKUP.phaser,
    rapidMissile: count * AMMO_PICKUP.rapidMissile,
    scattershot: count * AMMO_PICKUP.scattershot,
  };
}

// Provisional tuning from gameplay/economy.md; station geometry is Tech's provisional layout.
function shipDestruction(
  profile: DefeatProfile,
  spread: number,
  reducedSpread: number,
): Destruction {
  const timing = {
    durationSeconds: profile.durationMs / 1000,
    releaseSeconds: profile.releaseMs / 1000,
  };
  return { ...timing, reduced: { ...timing, spread: reducedSpread }, spread };
}

export const ECONOMY: EconomyCatalog = {
  ammo: {
    capacity: 9999,
    // Separate ammo roll for destroyed small craft.
    dropChance: 0.12,
    // Each weapon about three quarters as likely as the one before it in weapon order.
    dropWeights: { heavyMissile: 9, multiLaser: 16, phaser: 5, rapidMissile: 12, scattershot: 7 },
    grant: ammoPickups(SHOP_PACKS_PER_GRANT * PICKUPS_PER_SHOP_PACK),
    pack: ammoPickups(PICKUPS_PER_SHOP_PACK),
    packPrice: { heavyMissile: 50, multiLaser: 25, phaser: 35, rapidMissile: 25, scattershot: 50 },
    rockDropChance: { huge: 0.09, large: 0.06, medium: 0.03, small: 0.01 },
    worldPack: ammoPickups(1),
  },
  defaultPaint: "classic",
  destruction: {
    capital: shipDestruction(ENEMY_DEFEAT.large, 40, 16),
    fighter: shipDestruction(ENEMY_DEFEAT.small, 16.8, 6.72),
    frigate: shipDestruction(ENEMY_DEFEAT.large, 30, 12),
    interceptor: shipDestruction(ENEMY_DEFEAT.small, 24, 9.6),
    platform: {
      durationSeconds: 0.6,
      reduced: { durationSeconds: 0.6, releaseSeconds: 0.6, spread: 12 },
      releaseSeconds: 0.6,
      spread: 30,
    },
    retaliator: shipDestruction(ENEMY_DEFEAT.medium, 33.6, 13.44),
    swarm: shipDestruction(ENEMY_DEFEAT.small, 13.2, 5.28),
  },
  discoveryStardust: 10,
  // Time to 90% is 1.10 / 1.00 / 0.90 / 0.80 s. All levels share Ada's clear-space coast distance.
  engineLevels: {
    accelerationSeconds: [
      1.1 / Math.log(10),
      1 / Math.log(10),
      0.9 / Math.log(10),
      0.8 / Math.log(10),
    ],
    aimTurnSeconds: [0.07, 0.06, 0.05, 0.04],
    brakingSeconds: [
      adaBrakingSeconds(engineTwoSpeed),
      adaBrakingSeconds(engineThreeSpeed),
      adaBrakingSeconds(engineFourSpeed),
      adaBrakingSeconds(engineFiveSpeed),
    ],
    maxSpeed: [engineTwoSpeed, engineThreeSpeed, engineFourSpeed, engineFiveSpeed],
    turnSeconds: [0.18, 0.16, 0.14, 0.12],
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
  salvageStardust: [15, 25],
  // Shield upgrades add capacity. All levels share the content's recharge timing.
  shieldLevels: { capacity: [15, 20, 25, 30] },
  shieldRecharge: { capacityPerOre: 0.02, freeCapacity: 0.2 },
  stardustPickupGap: 2,
  stardustPickupRadius: 5,
  station: {
    cellSize: STATION_CELL_SIZE,
    // Occupancy only gates a cell, so seeded positions never move.
    density: {
      chartingRadius: CHARTING_RADIUS,
      falloff: 1.9,
      // Cartwheel's mining hub stands inside the charting circle.
      fixed: { 2: 1 },
      innerChance: 0.86,
      landmarkSpacing: 1020,
      nearStartShops: 1.5 * STATION_CELL_SIZE,
      perGalaxy: { max: 40, min: 30 },
      starterDistance: { max: STARTER_STATION_MAX_DISTANCE, min: STARTER_STATION_MIN_DISTANCE },
    },
    destinationClearance: 1200,
    discoveryRadius: STATION_DISCOVERY_RADIUS,
    exclusionRadius: STATION_EXCLUSION_RADIUS,
    jitter: STATION_JITTER,
    minimumSpacing: (STATION_CELL_SIZE - STATION_JITTER) / Math.SQRT2,
    originClearance: 3000,
    radius: 60,
  },
  trackPrices: {
    engine: tierPrices(200),
    radar: tierPrices(150),
    shield: tierPrices(300),
    tractor: tierPrices(125),
  },
  // The tractor beam's pull radius and speed by level, alike for every pickup.
  tractorRadius: { base: 60, levels: [90, 120, 150, 180] },
  tractorSpeed: { base: 150, levels: [175, 200, 225, 250] },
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
    categories: { engine: 1, radar: 1, shield: 1, tractor: 1, weapons: 1 },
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
