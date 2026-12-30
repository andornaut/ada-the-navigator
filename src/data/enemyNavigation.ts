import type { IndustrialBodyKey } from "./enemyIdentity.ts";

/**
 * Strafe approach and pass steering factors, in floors, the preferred minimum. An approach aims
 * `passOffset` floors beside Ada; a pass bends away from her within `floorMargin` floors, fully
 * by `floorBlendShare` of a floor, with `bendGain`. A loop turns back once its outward speed over
 * `turnBackTurns` of its turn time would carry it to the preferred maximum.
 */
export const ENEMY_STRAFE = {
  bendGain: 3,
  floorBlendShare: 1,
  floorMargin: 1.5,
  passOffset: 0.5,
  turnBackTurns: 2.5,
} as const;

/**
 * Navigation-only world-space clearances. Guards, patrols and planned routes keep `clearance` or
 * `passageClearance` from what they pass, in `directions` around it. Steering keeps the circle
 * around a ship `rockBuffer` from the circle around a rock, each at its farthest drawn reach, where
 * some course does. A ship near Ada chooses its course every `courseSeconds`, ships taking turns,
 * and holds the chosen turn from its request between choices; one flying straight out of a buffer
 * chooses at each step. Prediction flies each course in the next runtime step and up to
 * `integrationSteps` equal steps over the rest of its horizon, and checks the gap after each.
 */
export const ENEMY_AVOIDANCE = {
  clearance: 80,
  courseSeconds: 1 / 15,
  directions: 16,
  integrationSteps: 8,
  lookAheadScale: 1.25,
  passageClearance: 40,
  rockBuffer: 40,
  steeringDirections: 12,
} as const;

/** Existing steering thresholds and frequency, independent of catalog speed and amplitude. */
export const ENEMY_STEERING = {
  arrivalRadius: 5,
  swarmWobbleRadiansPerSecond: 3,
} as const;

/**
 * How a swarm loosens around Ada (gameplay/ships.md "Swarm spread"). A ship drifts from swarm ships
 * within `bearing` radians of its own bearing from her: it holds up to `rangeShift` world units
 * wider or tighter, and leans round her by up to `sideways` of its course. Each ship takes a seeded
 * share of both, at least `leastShare`.
 */
export const ENEMY_SWARM_SPREAD = {
  bearing: 2.1,
  leastShare: 0.3,
  rangeShift: 15,
  sideways: 0.3,
} as const;

/**
 * Fixed forward hull guns fire only along the hull facing, and only while the aim point is within
 * `arcRadians` either side of it. While the ship fights Ada its hull keeps its nose on her,
 * turning with its aimTurnSeconds, and its requested speed is capped by direction: full speed
 * ahead, `lateralShare` of its top speed sideways and `reverseShare` straight back.
 */
export interface ForwardGuns {
  arcRadians: number;
  lateralShare: number;
  reverseShare: number;
}

/** The nose arc and strafing speeds of every ship with fixed forward guns (gameplay/ships.md). */
export const ENEMY_FORWARD_GUNS: ForwardGuns = {
  arcRadians: (20 * Math.PI) / 180,
  lateralShare: 0.8,
  reverseShare: 0.6,
};

/**
 * A second forward beam, the interceptor's Phaser: the nose settles on Ada for the last
 * `settleSeconds` of its recharge, and its aim line starts only within `arcRadians` of her.
 */
export const NOSE_BEAM = { arcRadians: (3 * Math.PI) / 180, settleSeconds: 0.4 } as const;

/**
 * Every enemy ship that can move keeps moving (gameplay/ships.md "Keep moving"). Its request never
 * falls below `minimumShare` of its current top speed. Pack members on their shared route keep
 * at least the galaxy's member spacing and the sum of both radii plus `packGap` apart, each the
 * larger of its spacing and collision radius. A miner traces a rock's drawn outline with its
 * centre its spacing radius plus `edgeGap` from it, for a seeded `dwellSeconds` per rock, and
 * never picks one of its last `recentPicks` again.
 */
export interface EnemyKeepMoving {
  dwellSeconds: readonly [number, number];
  edgeGap: number;
  minimumShare: number;
  packGap: number;
  recentPicks: number;
}

/** The keep-moving values (gameplay/ships.md "Keep moving"). */
export const ENEMY_KEEP_MOVING: EnemyKeepMoving = {
  dwellSeconds: [6, 12],
  edgeGap: 20,
  minimumShare: 0.25,
  packGap: 20,
  recentPicks: 3,
};

/** A siege ship's share of its patrol and search paces (gameplay/ships.md "Keep moving"). */
export const SIEGE_PATROL_SHARE = 0.5;

/**
 * Changing manoeuvres in a fight (gameplay/ships.md "Heavy manoeuvres", "Fighter attack runs").
 * Each lasts a seeded time within `seconds`; cutting across heads for where Ada's course takes her
 * in `leadSeconds`. A manoeuvre with no clear course ends early, once it has lasted
 * `blockedSeconds`.
 */
export const ENEMY_MANOEUVRES = {
  blockedSeconds: 1,
  leadSeconds: 1.5,
  seconds: [3, 6],
} as const;

/**
 * A provoked retaliator's press (gameplay/ships.md "Retaliator press"): it closes to within
 * `arrival` of `stopDistance` from Ada, stands there for a seeded time within `standSeconds`, then
 * backs off, holding its fire, at `backOffShare` of its top speed for a seeded time within
 * `backOffSeconds`, no farther than its preferred maximum. It also backs off after a seeded time
 * within `approachSeconds` in reach of her without arriving. It eases onto a distance over the last
 * `ease` world units.
 */
export const ENEMY_PRESS = {
  approachSeconds: [2, 3],
  arrival: 30,
  backOffSeconds: [1.5, 4],
  backOffShare: 0.5,
  ease: 60,
  standSeconds: [1, 2.5],
  stopDistance: 180,
} as const;

/**
 * Commitment through a brief loss of sight (gameplay/ships.md "Keep moving"). An engaged ship that
 * fought Ada, seeing her within its fighting range, in the last `graceSeconds` keeps that fight
 * against her last-seen position, its nose and steering included, while she is hidden or just
 * beyond that range. It fires only once it sees her within range again, and breaking off ends the
 * fight. A ship that loses sight of Ada while it fights her reverses its circling side, at most
 * once per `sideSeconds`, so its strafe carries it back out of the shadow it entered.
 */
export interface EnemySightLoss {
  graceSeconds: number;
  sideSeconds: number;
}

/** The sight-loss commitment values (gameplay/ships.md "Keep moving"). */
export const ENEMY_SIGHT_LOSS: EnemySightLoss = {
  graceSeconds: 1.5,
  sideSeconds: 3,
};

/**
 * For this long after a hit a ship knows where Ada is as though it sees her, hidden or beyond its
 * perception; each further hit restarts it (gameplay/ships.md "Observation and intents").
 */
export const ENEMY_RETALIATION_SECONDS = 10;

/** Seconds after an enemy's last damage before its hull recovers, at the rate of Ada's shield. */
export const ENEMY_RECOVERY_DELAY = 30;

/** The industrial retaliator bodies that mine: the Mining Freighter traces asteroid edges. */
export const MINING_HULLS: readonly IndustrialBodyKey[] = ["retaliatorMiningFreighter"];
