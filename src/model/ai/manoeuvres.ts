import { clamp } from "@andornaut/game-kit/runtime/numbers";

import type { EnemyDefinition } from "../../data/enemyCatalog.ts";
import { ENEMY_MANOEUVRES, ENEMY_PRESS } from "../../data/enemyNavigation.ts";
import { seeded } from "./course.ts";

/** The manoeuvres of a fighting heavy (gameplay/ships.md "Heavy manoeuvres"). */
export const HEAVY_MANOEUVRES = ["reverse", "cutAcross", "backOff", "face"] as const;
/** A chasing fighter's hold and its attack run (gameplay/ships.md "Fighter attack runs"). */
export const FIGHTER_MANOEUVRES = ["hold", "attackRun"] as const;
/** A provoked retaliator's press, in order (gameplay/ships.md "Retaliator press"). */
export const RETALIATOR_MANOEUVRES = ["approach", "stand", "withdraw"] as const;
export type ManoeuvreKind =
  | (typeof HEAVY_MANOEUVRES)[number]
  | (typeof FIGHTER_MANOEUVRES)[number]
  | (typeof RETALIATOR_MANOEUVRES)[number];

/** The manoeuvre a fighting ship flies, by the ship's age. */
export interface ManoeuvreState {
  /** The age it began at. */
  at: number;
  /** How many manoeuvres the ship has drawn in this fight, which seeds the next draw. */
  draws: number;
  kind: ManoeuvreKind;
  /** The age it ends at; an attack run ends with its retreat, and an approach also on arrival. */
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
  if (definition.behaviour.kind !== "chase") {
    return null;
  }
  return archetype === "fighter"
    ? FIGHTER_MANOEUVRES
    : archetype === "retaliator"
      ? RETALIATOR_MANOEUVRES
      : null;
}

/**
 * The stage of a retaliator's press at `age`, `distance` from Ada with its longest weapon's reach
 * `reach`: its `last`, or the next.
 */
export function pressStage(
  id: string,
  age: number,
  reach: number,
  distance: number,
  last?: ManoeuvreState,
): ManoeuvreState {
  const draws = (last?.draws ?? 0) + 1;
  const drawn = ([least, most]: readonly [number, number]) =>
    age + least + seeded(`${id}:press`, draws) * (most - least);
  switch (last?.kind) {
    case "approach":
      if (distance <= ENEMY_PRESS.stopDistance + ENEMY_PRESS.arrival) {
        return { at: age, draws, kind: "stand", until: drawn(ENEMY_PRESS.standSeconds) };
      }
      if (distance > reach) {
        // Its time to arrive runs only within reach.
        return { ...last, until: drawn(ENEMY_PRESS.approachSeconds) };
      }
      break;
    case "stand":
    case "withdraw":
      break;
    default:
      return { at: age, draws, kind: "approach", until: drawn(ENEMY_PRESS.approachSeconds) };
  }
  if (age < last.until) {
    return last;
  }
  return last.kind === "withdraw"
    ? { at: age, draws, kind: "approach", until: drawn(ENEMY_PRESS.approachSeconds) }
    : { at: age, draws, kind: "withdraw", until: drawn(ENEMY_PRESS.backOffSeconds) };
}

/**
 * How fast a retaliator closes on Ada in its press, as a share of its top speed and negative away
 * from her. `gap` is its distance from her once the momentum between them is spent, and `leaving`
 * how fast she flies away from it, as the same share. It backs off to `far`. Undefined for a ship
 * that is not pressing.
 */
export function pressPace(
  far: number,
  gap: number,
  leaving: number,
  stage?: ManoeuvreState,
): number | undefined {
  const { backOffShare, ease, stopDistance } = ENEMY_PRESS;
  /** The pace that takes it to its stop distance and keeps it there. */
  const press = clamp(-1, 1, (gap - stopDistance) / ease + leaving);
  switch (stage?.kind) {
    case "approach":
      return press;
    case "stand":
      // It never follows her, and gives way when she closes on it.
      return Math.min(0, press);
    case "withdraw":
      return Math.min(0, press, clamp(-backOffShare, 0, (gap - far) / ease));
    default:
      return undefined;
  }
}

/**
 * The next manoeuvre at `age`, by the ship's own seed: any of `kinds` but the `last`. A heavy that
 * `closes` for its front guns flies its Face after each other manoeuvre.
 */
export function drawManoeuvre(
  kinds: readonly ManoeuvreKind[],
  closes: boolean,
  id: string,
  age: number,
  last?: ManoeuvreState,
): ManoeuvreState {
  const draws = (last?.draws ?? 0) + 1;
  // A fight opens with a fighter's hold, or with a heavy's nose and front guns on Ada.
  const opening: ManoeuvreKind = kinds === FIGHTER_MANOEUVRES ? "hold" : "face";
  const choices =
    !last || (closes && last.kind !== "face")
      ? [opening]
      : kinds.filter((kind) => kind !== last.kind);
  const seed = `${id}:manoeuvre`;
  const [least, most] = ENEMY_MANOEUVRES.seconds;
  return {
    at: age,
    draws,
    kind: choices[Math.floor(seeded(seed, 2 * draws) * choices.length)]!,
    until: age + least + seeded(seed, 2 * draws + 1) * (most - least),
  };
}
