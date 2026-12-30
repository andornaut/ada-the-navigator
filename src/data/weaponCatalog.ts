import { clamp } from "@andornaut/game-kit/runtime/numbers";

import type { EnemyWeapon, Weapon } from "./types.ts";
import { FINAL_UPGRADE_LEVEL } from "./upgradeLevels.ts";

export interface WeaponDefinition {
  intervalSeconds: number;
  speedRatio: number;
  damageRatio: number;
  /** A beam is hitscan: it has no projectile object. */
  projectileKind: "bolt" | "missile" | "dot" | "beam";
  /** Visible angular offsets in the projected aim plane, before unprojection. */
  anglesDegrees: readonly number[];
  /** When present, each pellet's launch offset in seconds, in angle order. */
  pelletDelays?: readonly number[];
  /** Ada's reach (WEAPON_REACH) for a projectile weapon; null for the base lifetime. */
  rangeWorld: number | null;
  fadeStartFraction: number | null;
  /** A missile's blast radius on screen in px; it damages every enemy it covers. Null without. */
  blastRadius: number | null;
  /** Ada's reach (WEAPON_REACH) for a hitscan beam; null for projectile weapons. */
  beamRange: number | null;
}

/** One combat definition per level, independent of the levels offered by progression. */
export type WeaponLevels = readonly [
  WeaponDefinition,
  WeaponDefinition,
  WeaponDefinition,
  WeaponDefinition,
  WeaponDefinition,
];

/**
 * A Phaser beam's half-width, Ada's or an enemy's, how long its flash shows and how long a hit's
 * spark shows (art/weapons.md "Phaser beam").
 */
export const BEAM = { flashSeconds: 0.3, halfWidth: 5, sparkSeconds: 0.16 } as const;

/** Full missile collision width is 12 world units. */
export const MISSILE_HIT_RADIUS = 6;
/** The enemy-only charged lance has its own collision width. */
export const LANCE_HIT_RADIUS = 10;

const projectile = {
  beamRange: null,
  blastRadius: null,
  fadeStartFraction: null,
  rangeWorld: null,
  speedRatio: 1,
} as const;
/** The base projectile speed every speed ratio multiplies (tuning.flight.projectileSpeed). */
export const BASE_PROJECTILE_SPEED = 600;
/** The speed ratio that flies a projectile at `worldSpeed` world units per second. */
const flies = (worldSpeed: number) => worldSpeed / BASE_PROJECTILE_SPEED;
const ADA_REACH = {
  heavyMissile: 250,
  laser: 300,
  multiLaser: 300,
  phaser: 350,
  rapidMissile: 250,
  scattershot: 150,
} as const satisfies Readonly<Record<Weapon, number>>;
/** An enemy's reach once its fight with Ada has begun, relative to hers. */
const ENEMY_REACH_MULTIPLIER = 1.5;
/** Its reach until then, relative to hers (gameplay/ships.md "Opening fire"). */
const ENEMY_OPENING_MULTIPLIER = 1;
/** An enemy weapon's opening reach as a share of its reach in a fight. */
export const ENEMY_OPENING_SHARE = ENEMY_OPENING_MULTIPLIER / ENEMY_REACH_MULTIPLIER;
/** The enemy-only ring burst's reach before that multiplier; Ada has no such weapon. */
const RING_BURST_REACH = 240;
const enemyReach = (weapon: Weapon) => ADA_REACH[weapon] * ENEMY_REACH_MULTIPLIER;
/**
 * Weapon reach in world units, from the true muzzle, the same in every direction and at every
 * level (gameplay/rules.md "Flight and combat"): Ada's, which her allies share, and the enemies' in
 * a fight that has begun, derived from hers but for the ring burst. The charged lance reaches the
 * game area's width and a mine only what touches it, so neither has an entry.
 */
export const WEAPON_REACH: {
  readonly ada: Readonly<Record<Weapon, number>>;
  readonly enemy: Readonly<Record<Exclude<EnemyWeapon, "chargedLance" | "mineLayer">, number>>;
} = {
  ada: ADA_REACH,
  enemy: {
    heavyMissile: enemyReach("heavyMissile"),
    laser: enemyReach("laser"),
    multiLaser: enemyReach("multiLaser"),
    phaser: enemyReach("phaser"),
    rapidMissile: enemyReach("rapidMissile"),
    ringBurst: RING_BURST_REACH * ENEMY_REACH_MULTIPLIER,
    scattershot: enemyReach("scattershot"),
  },
};
const fan = (count: number, spread: number) =>
  Array.from({ length: count }, (_, index) => -spread + (2 * spread * index) / (count - 1));

// Each baseline holds one weapon's values shared by its levels.
const MULTI_LASER_SPREAD = 8;
const SCATTER_ROW_SECONDS = 0.03;
/** The most a pellet's angle and speed change either way (gameplay/rules.md "Flight and combat"). */
export const PELLET_VARIATION = { degrees: 2, speedShare: 0.03 } as const;

function scatterRows(first: number, middle: number, last: number) {
  const rows = [fan(first, 30), fan(middle, 15), last === 1 ? [0] : fan(last, 4)];
  return {
    anglesDegrees: rows.flat(),
    pelletDelays: rows.flatMap((row, index) => row.map(() => index * SCATTER_ROW_SECONDS)),
  };
}

const heavyMissileBase = {
  ...projectile,
  anglesDegrees: [0],
  intervalSeconds: 1.5,
  projectileKind: "missile",
  rangeWorld: WEAPON_REACH.ada.heavyMissile,
  speedRatio: flies(350),
} as const;
const laserBase = {
  ...projectile,
  anglesDegrees: [0],
  intervalSeconds: 0.3,
  projectileKind: "bolt",
  rangeWorld: WEAPON_REACH.ada.laser,
} as const;
const multiLaserBase = {
  ...projectile,
  intervalSeconds: 0.4,
  projectileKind: "bolt",
  rangeWorld: WEAPON_REACH.ada.multiLaser,
  speedRatio: flies(400),
} as const;
const phaserBase = {
  ...projectile,
  anglesDegrees: [0],
  beamRange: WEAPON_REACH.ada.phaser,
  projectileKind: "beam",
} as const;
const rapidMissileBase = {
  ...projectile,
  anglesDegrees: [0],
  blastRadius: 40,
  projectileKind: "missile",
  rangeWorld: WEAPON_REACH.ada.rapidMissile,
} as const;
const scattershotBase = {
  ...projectile,
  damageRatio: 1,
  fadeStartFraction: 0.65,
  projectileKind: "dot",
  rangeWorld: WEAPON_REACH.ada.scattershot,
  speedRatio: flies(400),
} as const;

/** Canonical weapon values; levels change only each weapon's growth dimensions. */
export const WEAPON_CATALOG: Readonly<Record<Weapon, WeaponLevels>> = {
  heavyMissile: [
    { ...heavyMissileBase, blastRadius: 60, damageRatio: 6 },
    { ...heavyMissileBase, blastRadius: 70, damageRatio: 8 },
    { ...heavyMissileBase, blastRadius: 80, damageRatio: 10 },
    { ...heavyMissileBase, blastRadius: 90, damageRatio: 12 },
    { ...heavyMissileBase, blastRadius: 100, damageRatio: 14 },
  ],
  laser: [
    { ...laserBase, damageRatio: 1, speedRatio: flies(450) },
    { ...laserBase, damageRatio: 1.35, speedRatio: flies(500) },
    { ...laserBase, damageRatio: 1.7, speedRatio: flies(550) },
    { ...laserBase, damageRatio: 2.05, speedRatio: flies(600) },
    { ...laserBase, damageRatio: 2.4, speedRatio: flies(650) },
  ],
  multiLaser: [
    { ...multiLaserBase, anglesDegrees: fan(3, MULTI_LASER_SPREAD), damageRatio: 0.8 },
    { ...multiLaserBase, anglesDegrees: fan(5, MULTI_LASER_SPREAD), damageRatio: 0.725 },
    { ...multiLaserBase, anglesDegrees: fan(7, MULTI_LASER_SPREAD), damageRatio: 0.65 },
    { ...multiLaserBase, anglesDegrees: fan(9, MULTI_LASER_SPREAD), damageRatio: 0.575 },
    { ...multiLaserBase, anglesDegrees: fan(11, MULTI_LASER_SPREAD), damageRatio: 0.5 },
  ],
  phaser: [
    { ...phaserBase, damageRatio: 4, intervalSeconds: 1.5 },
    { ...phaserBase, damageRatio: 6, intervalSeconds: 1.35 },
    { ...phaserBase, damageRatio: 8, intervalSeconds: 1.2 },
    { ...phaserBase, damageRatio: 10, intervalSeconds: 1.05 },
    { ...phaserBase, damageRatio: 12, intervalSeconds: 0.9 },
  ],
  rapidMissile: [
    { ...rapidMissileBase, damageRatio: 2.5, intervalSeconds: 0.5, speedRatio: flies(450) },
    { ...rapidMissileBase, damageRatio: 3, intervalSeconds: 0.435, speedRatio: flies(500) },
    { ...rapidMissileBase, damageRatio: 3.5, intervalSeconds: 0.37, speedRatio: flies(550) },
    { ...rapidMissileBase, damageRatio: 4, intervalSeconds: 0.305, speedRatio: flies(600) },
    { ...rapidMissileBase, damageRatio: 4.5, intervalSeconds: 0.24, speedRatio: flies(650) },
  ],
  scattershot: [
    { ...scattershotBase, ...scatterRows(7, 3, 1), intervalSeconds: 1.2 },
    { ...scattershotBase, ...scatterRows(8, 4, 1), intervalSeconds: 1.1 },
    { ...scattershotBase, ...scatterRows(9, 4, 2), intervalSeconds: 1 },
    { ...scattershotBase, ...scatterRows(11, 4, 2), intervalSeconds: 0.9 },
    { ...scattershotBase, ...scatterRows(12, 5, 2), intervalSeconds: 0.8 },
  ],
};

// Rapid Missile's blast radii tell its missiles and explosions from Heavy Missile's.
const RAPID_BLASTS = new Set(WEAPON_CATALOG.rapidMissile.map(({ blastRadius }) => blastRadius));

export type Missile = Extract<Weapon, "heavyMissile" | "rapidMissile">;

/** Which missile a blast radius belongs to, Ada's or an enemy's. */
export function missileOfBlast(radius: number): Missile {
  return RAPID_BLASTS.has(radius) ? "rapidMissile" : "heavyMissile";
}

/** A weapon's projectile speed in world units per second; 0 for the hitscan beam. */
export function definitionSpeed(definition: WeaponDefinition): number {
  return definition.projectileKind === "beam" ? 0 : definition.speedRatio * BASE_PROJECTILE_SPEED;
}

const levelIndex = (level: number) => clamp(1, FINAL_UPGRADE_LEVEL, Math.floor(level)) - 1;

/** Ada's weapon at a supported combat level; out-of-range levels clamp. */
export function weaponAt(weapon: Weapon, level: number): WeaponDefinition {
  return WEAPON_CATALOG[weapon][levelIndex(level)]!;
}

/** The share of Ada's shot speed at which every enemy and ally fires the shared weapons. */
export const NPC_SHOT_SPEED_MULTIPLIER = 0.75;

/** A weapon as an enemy or an ally fires it: Ada's at that level, with slower shots. */
export function npcWeaponAt(weapon: Weapon, level: number): WeaponDefinition {
  const definition = weaponAt(weapon, level);
  return { ...definition, speedRatio: definition.speedRatio * NPC_SHOT_SPEED_MULTIPLIER };
}
