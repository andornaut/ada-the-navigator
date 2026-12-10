import { ECONOMY } from "./economy.ts";
import { type GalaxyPair, galaxyPair } from "./enemyWeaponLevels.ts";
import type { RoutePosition } from "./galaxies.ts";
import { SHIP_PHYSICS, type ShipPhysics } from "./shipPhysics.ts";

/** An enemy ship's entry in the physics table. */
export type EnemyShip = Exclude<keyof typeof SHIP_PHYSICS, "ada">;

/** Enemies have engine levels 1 and 2 only (gameplay/ships.md "Values"). */
export type EnemyEngineLevel = 1 | 2;

/** Every mobile enemy's engine level in each galaxy pair: 1 in Sunflower and Whirlpool, else 2. */
export const ENEMY_ENGINE_LEVEL = { 1: 1, 2: 2, 3: 2 } as const satisfies Record<
  GalaxyPair,
  EnemyEngineLevel
>;

/**
 * Engine level 2 scales speed by 200 / 175, acceleration by 0.80 / 0.95 and braking, turning and
 * aiming by 0.875, so braking keeps the coast distance. The multipliers are fixed, independent of
 * Ada's engine tuning.
 */
export const ENEMY_ENGINE_LEVEL_TWO_SCALE: Readonly<ShipPhysics> = {
  accelerationSeconds: 0.8 / 0.95,
  aimTurnSeconds: 0.875,
  brakingSeconds: 0.875,
  maxSpeed: 200 / 175,
  turnSeconds: 0.875,
};

/** Ada's engine level 2 acceleration and braking, the first row of her engine upgrade table. */
const ADA_LEVEL_TWO_THRUST = {
  accelerationSeconds: ECONOMY.engineLevels.accelerationSeconds[0],
  brakingSeconds: ECONOMY.engineLevels.brakingSeconds[0],
} satisfies Partial<ShipPhysics>;

/** The engine level of every mobile enemy at a route position. */
export function enemyEngineLevel(position: RoutePosition): EnemyEngineLevel {
  return ENEMY_ENGINE_LEVEL[galaxyPair(position)];
}

/**
 * A `ship`'s physics at a route position's engine level. A stationary ship, with no top speed,
 * keeps its own.
 */
export function enemyEnginePhysics(position: RoutePosition, ship: EnemyShip): ShipPhysics {
  const physics = SHIP_PHYSICS[ship];
  if (enemyEngineLevel(position) === 1 || !(physics.maxSpeed > 0)) {
    return physics;
  }
  const scale = ENEMY_ENGINE_LEVEL_TWO_SCALE;
  const scaled = {
    accelerationSeconds: physics.accelerationSeconds * scale.accelerationSeconds,
    aimTurnSeconds: physics.aimTurnSeconds * scale.aimTurnSeconds,
    brakingSeconds: physics.brakingSeconds * scale.brakingSeconds,
    maxSpeed: physics.maxSpeed * scale.maxSpeed,
    turnSeconds: physics.turnSeconds * scale.turnSeconds,
  };
  // A fighter accelerates and brakes like Ada at the same engine level.
  return ship === "fighter" ? { ...scaled, ...ADA_LEVEL_TWO_THRUST } : scaled;
}
