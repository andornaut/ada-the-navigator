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
 * Navigation-only world-space hull clearance and bounded prediction resolution. A ship near Ada
 * chooses its course every `courseSeconds`, ships taking turns, and holds the chosen turn from its
 * request between choices; one leaving a berth it has lost chooses at each step. A detour side, once
 * taken, is tried first until `sideHoldSeconds` after the ship last needed it, so a ship passing a
 * rock keeps to one side of it. Prediction integrates each course at the runtime step, at most
 * `integrationSteps` steps over its horizon, and checks clearance at `predictionSamples` poses;
 * near a berth it checks every integrated pose between them, unless they are at most
 * `sweepResolution` world units apart relative to the obstacles.
 */
export const ENEMY_AVOIDANCE = {
  clearance: 80,
  courseSeconds: 1 / 15,
  directions: 16,
  integrationSteps: 32,
  lookAheadScale: 1.25,
  passageClearance: 40,
  predictionSamples: 12,
  sideHoldSeconds: 1,
  steeringDirections: 12,
  sweepResolution: 2,
} as const;

/** Existing steering thresholds and frequency, independent of catalog speed and amplitude. */
export const ENEMY_STEERING = {
  arrivalRadius: 5,
  swarmWobbleRadiansPerSecond: 3,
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
