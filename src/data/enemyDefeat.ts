import type { EnemyActorKind } from "./enemyActors.ts";

export const ENEMY_DEFEAT = {
  large: {
    bursts: [
      [0, -51, 1, 33, 230],
      [125, 54, -10, 42, 250],
      [265, 10, 9, 53, 320],
      [410, 0, 0, 105, 470],
    ],
    durationMs: 1530,
    referenceWidth: 231,
    releaseMs: 1050,
    sections: 11,
    separateMs: 360,
    travel: 66,
  },
  medium: {
    bursts: [
      [0, -12, 0, 29, 170],
      [110, 10, 0, 38, 220],
    ],
    durationMs: 930,
    referenceWidth: 70,
    releaseMs: 620,
    sections: 7,
    separateMs: 85,
    travel: 38,
  },
  small: {
    bursts: [[0, 0, 0, 21, 130]],
    durationMs: 540,
    referenceWidth: 35,
    releaseMs: 310,
    sections: 4,
    separateMs: 35,
    travel: 22,
  },
} as const;

export type DefeatProfile = (typeof ENEMY_DEFEAT)[keyof typeof ENEMY_DEFEAT];

export function enemyDefeat(archetype: EnemyActorKind): DefeatProfile | undefined {
  switch (archetype) {
    case "capital":
    case "frigate":
    case "hostileStation":
      return ENEMY_DEFEAT.large;
    case "retaliator":
      return ENEMY_DEFEAT.medium;
    case "fighter":
    case "interceptor":
    case "swarm":
      return ENEMY_DEFEAT.small;
    default:
      return undefined;
  }
}
