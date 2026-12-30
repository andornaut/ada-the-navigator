import { type Difficulty, DIFFICULTY_TUNING } from "../data/difficulty.ts";
import type { GameContent } from "../data/types.ts";

/** The content as played at a difficulty. */
export function atDifficulty(difficulty: Difficulty, content: GameContent): GameContent {
  return { ...content, tuning: { ...content.tuning, difficulty: DIFFICULTY_TUNING[difficulty] } };
}

/** An enemy's full hull HP at the difficulty played: whole, and at least 1. */
export function fullHull(content: GameContent, catalogHp: number): number {
  return Math.max(1, Math.round(catalogHp * content.tuning.difficulty.enemyHullShare));
}

/** Float error a hull may be left with after a run of hits. */
const EPSILON = 1e-9;

/**
 * What a hit of `amount` takes off a stored hull. Hulls are stored on the catalog's scale at every
 * difficulty, so a ship keeps the share of its hull it had left when the difficulty changes, in
 * flight and in a save alike; an easier difficulty's smaller hull makes each hit count for more.
 */
export function storedHullDamage(
  content: GameContent,
  catalogHp: number,
  hull: number,
  amount: number,
): number {
  const taken = (amount * catalogHp) / fullHull(content, catalogHp);
  return Math.abs(hull - taken) < EPSILON ? hull : taken;
}
