import { ECONOMY } from "./economy.ts";
import { type GalaxyPair, galaxyPair } from "./enemyWeaponLevels.ts";
import type { RoutePosition } from "./galaxies.ts";
import { SHIP_PHYSICS, type ShipPhysics } from "./shipPhysics.ts";

/** Enemies have engine levels 1 and 2 only (gameplay/ships.md "Values"). */
export type EnemyEngineLevel = 1 | 2;

/** Every mobile enemy's engine level in each galaxy pair: 1 in Sunflower and Whirlpool, else 2. */
export const ENEMY_ENGINE_LEVEL = { 1: 1, 2: 2, 3: 2 } as const satisfies Record<
  GalaxyPair,
  EnemyEngineLevel
>;

/** Ada's engine level 2 value of `key` over her base value. */
const adaLevelTwo = (key: keyof ShipPhysics) =>
  ECONOMY.engineLevels[key][0] / SHIP_PHYSICS.ada[key];

/**
 * Engine level 2 scales each value as Ada's engine level 2 scales her base: speed by 200 / 175,
 * acceleration by 0.80 / 0.95 and braking, turning and aiming by 0.875, so braking keeps the
 * coast distance.
 */
export const ENEMY_ENGINE_LEVEL_TWO_SCALE: Readonly<ShipPhysics> = {
  accelerationSeconds: adaLevelTwo("accelerationSeconds"),
  aimTurnSeconds: adaLevelTwo("aimTurnSeconds"),
  brakingSeconds: adaLevelTwo("brakingSeconds"),
  maxSpeed: adaLevelTwo("maxSpeed"),
  turnSeconds: adaLevelTwo("turnSeconds"),
};

/** The engine level of every mobile enemy at a route position. */
export function enemyEngineLevel(position: RoutePosition): EnemyEngineLevel {
  return ENEMY_ENGINE_LEVEL[galaxyPair(position)];
}

/**
 * A ship's level-1 `physics` at a route position's engine level. A stationary ship, with no top
 * speed, keeps its own.
 */
export function enemyEnginePhysics(position: RoutePosition, physics: ShipPhysics): ShipPhysics {
  if (enemyEngineLevel(position) === 1 || !(physics.maxSpeed > 0)) {
    return physics;
  }
  const scale = ENEMY_ENGINE_LEVEL_TWO_SCALE;
  return {
    accelerationSeconds: physics.accelerationSeconds * scale.accelerationSeconds,
    aimTurnSeconds: physics.aimTurnSeconds * scale.aimTurnSeconds,
    brakingSeconds: physics.brakingSeconds * scale.brakingSeconds,
    maxSpeed: physics.maxSpeed * scale.maxSpeed,
    turnSeconds: physics.turnSeconds * scale.turnSeconds,
  };
}
