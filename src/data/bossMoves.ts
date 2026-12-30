import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import { PHANTOM_FLAGSHIP } from "./phantom.ts";

/** A boss's own move (gameplay/ships.md "Boss flight patterns"). */
export const BOSS_MOVE_KINDS = [
  "aimAndDash",
  "charge",
  "currentPass",
  "goDark",
  "mineLine",
] as const;
export type BossMoveKind = (typeof BOSS_MOVE_KINDS)[number];

const MOVES: Readonly<Record<string, BossMoveKind>> = {
  [ANDROMEDA_REDACT.id]: "goDark",
  [CARTWHEEL_CLAIM.id]: "mineLine",
  [NEEDLE_CADENCE.id]: "aimAndDash",
  [SUNFLOWER_CAPITAL_BOSS.id]: "charge",
  [WHIRLPOOL_CAPITAL_BOSS.id]: "currentPass",
};

/** The flagship's move after each wave it has launched, and none before the first. */
const FLAGSHIP_MOVES: readonly BossMoveKind[] = ["charge", "aimAndDash", "goDark"];

/** The move a ship flies, with `waves` launched, or null for a ship without one. */
export function bossMoveOf(id: string, waves: number): BossMoveKind | null {
  return id === PHANTOM_FLAGSHIP
    ? (FLAGSHIP_MOVES[Math.min(waves, FLAGSHIP_MOVES.length) - 1] ?? null)
    : (MOVES[id] ?? null);
}

/** The values of the boss moves. Speeds are at engine level 1; distances are in world units. */
export const BOSS_MOVES = {
  /** A rock may end a charge short, but never less than `past` beyond Ada's position. */
  charge: { length: 500, past: 80, speed: 220 },
  currentPass: { speed: 200 },
  dash: { speed: 240, turn: Math.PI / 2 },
  /** The fade out, and the fade in, of a boss that goes dark. */
  fadeSeconds: 0.3,
  goDark: { speed: 240, turn: [Math.PI / 2, Math.PI] },
  interval: [8, 12],
  mineLine: { length: 400, speed: 120 },
  recoverySeconds: 2,
  /** The wait before a boss looks again for a clear path. */
  retrySeconds: 1,
  /** The longest a boss takes to reach the far edge of its range before it aims. */
  setUpSeconds: 3,
  shimmerSeconds: 0.75,
  warningSeconds: 1,
} as const;

/** How a boss handles while it flies a move: it answers faster than its class. */
export const BOSS_MOVE_PHYSICS = {
  accelerationSeconds: 0.35,
  brakingSeconds: 0.5,
  turnSeconds: 0.2,
} as const;
