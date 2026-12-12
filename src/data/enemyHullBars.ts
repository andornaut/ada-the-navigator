import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import type { EnemyActorKind } from "./enemyActors.ts";
import { PHANTOM_FLAGSHIP } from "./phantom.ts";

const COMPACT_HULLS = new Set<EnemyActorKind>(["platform", "frigate", "capital", "hostileStation"]);
const NAMED_BOSSES = new Set<string>([
  ANDROMEDA_REDACT.id,
  CARTWHEEL_CLAIM.id,
  NEEDLE_CADENCE.id,
  PHANTOM_FLAGSHIP,
  SUNFLOWER_CAPITAL_BOSS.id,
  WHIRLPOOL_CAPITAL_BOSS.id,
]);

export function hasCompactHullBar(id: string, archetype: EnemyActorKind): boolean {
  return COMPACT_HULLS.has(archetype) && !NAMED_BOSSES.has(id);
}

export function hasRecoverableHull(id: string, archetype: EnemyActorKind): boolean {
  return NAMED_BOSSES.has(id) || COMPACT_HULLS.has(archetype);
}
