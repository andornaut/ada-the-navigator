import type { EnemyDefinition } from "../../data/enemyCatalog.ts";
import { ENEMY_MANOEUVRES } from "../../data/enemyNavigation.ts";
import { seeded } from "./course.ts";

/** The manoeuvres of a fighting heavy (gameplay/ships.md "Heavy manoeuvres"). */
export const HEAVY_MANOEUVRES = ["reverse", "cutAcross", "backOff", "face"] as const;
/** A chasing fighter's hold and its attack run (gameplay/ships.md "Fighter attack runs"). */
export const FIGHTER_MANOEUVRES = ["hold", "attackRun"] as const;
export type ManoeuvreKind = (typeof HEAVY_MANOEUVRES)[number] | (typeof FIGHTER_MANOEUVRES)[number];

/** The manoeuvre a fighting ship flies, by the ship's age. */
export interface ManoeuvreState {
  /** The age it began at. */
  at: number;
  /** How many manoeuvres the ship has drawn in this fight, which seeds the next draw. */
  draws: number;
  kind: ManoeuvreKind;
  /** The age it ends at; an attack run ends with its retreat instead. */
  until: number;
}

/** The manoeuvres a ship of `definition` draws from while it fights, or null for one with none. */
export function manoeuvresOf(
  definition: Pick<EnemyDefinition, "behaviour">,
  archetype: string,
): readonly ManoeuvreKind[] | null {
  if (definition.behaviour.kind === "siege") {
    return HEAVY_MANOEUVRES;
  }
  return definition.behaviour.kind === "chase" && archetype === "fighter"
    ? FIGHTER_MANOEUVRES
    : null;
}

/** The next manoeuvre at `age`, by the ship's own seed: any of `kinds` but the `last`. */
export function drawManoeuvre(
  kinds: readonly ManoeuvreKind[],
  id: string,
  age: number,
  last?: ManoeuvreState,
): ManoeuvreState {
  const draws = (last?.draws ?? 0) + 1;
  // A fight opens with a fighter's hold, or with a heavy's nose and front guns on Ada.
  const choices = last
    ? kinds.filter((kind) => kind !== last.kind)
    : [kinds === FIGHTER_MANOEUVRES ? ("hold" as const) : ("face" as const)];
  const seed = `${id}:manoeuvre`;
  const [least, most] = ENEMY_MANOEUVRES.seconds;
  return {
    at: age,
    draws,
    kind: choices[Math.floor(seeded(seed, 2 * draws) * choices.length)]!,
    until: age + least + seeded(seed, 2 * draws + 1) * (most - least),
  };
}
