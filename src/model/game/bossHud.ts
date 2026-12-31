import {
  ANDROMEDA_REDACT,
  type CapitalBossHud,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { REMATCHES } from "../../data/rematches.ts";
import { capitalBossActor, encounterBossHud } from "../capitalBossEncounter.ts";
import type { ChapterContext } from "../chapterProtocol.ts";
import { liveEnemy } from "../geography.ts";
import { phantomBossHud } from "../phantom/index.ts";
import { storyBossOver } from "../requiredCaptains.ts";

/** Whether the living boss is engaged with Ada, or stays alive out of the fight. */
export type BossFight = "alive" | "engaged";

/**
 * Sunflower's boss until its progress records its defeat, or its rematch's ship, wherever it is;
 * otherwise null.
 */
export function projectBossFight({
  flight,
  progress,
}: Pick<ChapterContext, "flight" | "progress">): BossFight | null {
  if (flight.galaxy !== 1) {
    return null;
  }
  const actor = capitalBossActor(flight, SUNFLOWER_CAPITAL_BOSS.id);
  const rebuilt = storyBossOver(1, progress) && actor && liveEnemy(actor);
  if (progress.capitalBoss?.phase !== "active" && !rebuilt) {
    return null;
  }
  return actor?.enemy?.engaged ? "engaged" : "alive";
}

/** Select the chapter's visible boss from the active flight without paging its actor. */
export function projectCapitalBossHud(context: ChapterContext): CapitalBossHud | null {
  const { flight, progress } = context;
  const canSalvage = () => false;
  if (flight.galaxy === 6) {
    return phantomBossHud(context, canSalvage);
  }
  const rematch = REMATCHES[flight.galaxy];
  if (rematch && storyBossOver(flight.galaxy, progress)) {
    return encounterBossHud(rematch, flight, canSalvage);
  }
  if (flight.galaxy === 2) {
    return progress.claim?.phase === "active"
      ? encounterBossHud(CARTWHEEL_CLAIM, flight, canSalvage)
      : null;
  }
  if (flight.galaxy === 5) {
    return progress.redact?.phase === "active"
      ? encounterBossHud(ANDROMEDA_REDACT, flight, canSalvage)
      : null;
  }
  const sounder = progress.sounder;
  const optional = progress.capitalBoss?.phase === "active";
  const identity =
    optional && flight.galaxy === 1
      ? SUNFLOWER_CAPITAL_BOSS
      : optional && flight.galaxy === 4
        ? NEEDLE_CADENCE
        : flight.galaxy === 3 &&
            (sounder?.phase === "active" ||
              (sounder?.phase === "resolved" && sounder.outcome === "disabled"))
          ? WHIRLPOOL_CAPITAL_BOSS
          : null;
  return identity && encounterBossHud(identity, flight, canSalvage);
}
