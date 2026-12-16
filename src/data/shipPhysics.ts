/** Movement tuning shared by every ship; times are exponential time constants in seconds. */
export interface ShipPhysics {
  /** Maximum speed in world units per second. */
  maxSpeed: number;
  /** Time constant for velocity to approach a non-zero target. */
  accelerationSeconds: number;
  /** Time constant for velocity to approach zero with no target. */
  brakingSeconds: number;
  /** Time constant for the movement heading to turn toward its target. */
  turnSeconds: number;
  /** Time constant for the aim direction to turn toward its target. */
  aimTurnSeconds: number;
}

const physics = (
  maxSpeed: number,
  accelerationSeconds: number,
  brakingSeconds: number,
  turnSeconds: number,
  aimTurnSeconds: number,
): ShipPhysics => ({
  accelerationSeconds,
  aimTurnSeconds,
  brakingSeconds,
  maxSpeed,
  turnSeconds,
});

/** Movement tuning shared by every ship. */
export interface SharedShipPhysics {
  /** Time constant for an enemy hull to turn toward its velocity direction. */
  hullTurnSeconds: number;
  /** A ship with no movement request comes to rest below this fraction of its maximum speed. */
  restSpeedFraction: number;
}

/** Provisional shared tuning. */
export const SHARED_SHIP_PHYSICS: SharedShipPhysics = {
  hullTurnSeconds: 0.08,
  restSpeedFraction: 0.01,
};

/** Time constant for Ada's 300-unit coast from top speed to the existing rest threshold. */
export function adaBrakingSeconds(topSpeed: number): number {
  return 300 / ((1 - SHARED_SHIP_PHYSICS.restSpeedFraction) * topSpeed);
}

/** Ada's base engine: 1.2 s to 90% speed (gameplay/ships.md "Values"). */
const adaBaseSpeed = 175;
const ada = physics(adaBaseSpeed, 1.2 / Math.log(10), adaBrakingSeconds(adaBaseSpeed), 0.2, 0.08);

/**
 * Provisional tuning for Ada's ship and every enemy archetype (gameplay/ships.md "Values"). Ada's
 * row describes her base engine. The upgrades supply higher levels.
 */
export const SHIP_PHYSICS = {
  ada,
  capital: physics(80, 2.5, 3, 1.2, 0.5),
  // Keep the fighter's original braking while Ada's coast is tuned separately.
  fighter: physics(150, ada.accelerationSeconds, 180 / (0.99 * 175), 0.2, 0.15),
  frigate: physics(100, 1.5, 2, 0.8, 0.4),
  interceptor: physics(200, 0.7, 1.2, 0.5, 0.2),
  // Fixed in place: only its turrets turn. The movement constants never act at speed 0.
  platform: physics(0, 1, 1, 1, 0.3),
  retaliator: physics(120, 1.2, 1.5, 0.6, 0.3),
  swarm: physics(175, 0.2, 0.25, 0.1, 0.1),
} satisfies Record<string, ShipPhysics>;
