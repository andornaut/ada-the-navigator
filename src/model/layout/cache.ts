import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";

import type { GalaxyNumber } from "../../data/types.ts";
import type { LayoutContext } from "../world/index.ts";

/** Room for a save's six galaxies, a loaded save's and the fixed layouts. */
const LIMIT = 32;

/** Names one galaxy's layout. */
export const layoutKey = ({ layoutSeed, whole }: LayoutContext, galaxy: GalaxyNumber): string =>
  `${galaxy}:${layoutSeed ?? "fixed"}:${whole ? "whole" : ""}`;

/** What each layout computes once, dropping the oldest past the limit. */
export function layoutCache<T>(): (key: string, compute: () => T) => T {
  const kept = new Map<string, T>();
  return (key, compute) => {
    if (!kept.has(key) && kept.size >= LIMIT) {
      kept.delete(kept.keys().next().value!);
    }
    return getOrInsertComputed(key, compute, kept);
  };
}
