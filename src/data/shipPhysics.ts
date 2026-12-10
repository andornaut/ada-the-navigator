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

/** Ada's base engine: 1.2 s to 90% speed and a 180-unit coast (gameplay/ships.md "Values"). */
const ada = physics(175, 1.2 / Math.log(10), 180 / (0.99 * 175), 0.2, 0.08);

/**
 * Provisional tuning for Ada's ship and every enemy archetype (gameplay/ships.md "Values"). Ada's
 * row describes her base engine. The upgrades supply higher levels.
 */
export const SHIP_PHYSICS = {
  ada,
  capital: physics(80, 2.5, 3, 1.2, 0.5),
  // Accelerates and brakes like Ada at the same engine level; its speed, turn and aim are its own.
  fighter: physics(150, ada.accelerationSeconds, ada.brakingSeconds, 0.2, 0.15),
  frigate: physics(100, 1.5, 2, 0.8, 0.4),
  interceptor: physics(200, 0.7, 1.2, 0.5, 0.2),
  // Fixed in place: only its turrets turn. The movement constants never act at speed 0.
  platform: physics(0, 1, 1, 1, 0.3),
  retaliator: physics(120, 1.2, 1.5, 0.6, 0.3),
  swarm: physics(175, 0.2, 0.25, 0.1, 0.1),
} satisfies Record<string, ShipPhysics>;
