import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  CARTWHEEL_CLAIM_CUES,
  NEEDLE_CADENCE,
  SUNFLOWER_BOSS_CUES,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_BOSS_CUES,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import type { ConversationLine } from "../../data/conversations.ts";
import { ANDROMEDA_REDACT_CUES, lostShipDue } from "../andromeda/index.ts";
import { NEEDLE_CADENCE_CUES } from "../needle/runtime/index.ts";
import type { GalaxyProgress } from "../types.ts";

type ProgressKey = "capitalBoss" | "claim" | "redact" | "sounder";

function bossCues(
  progress: ProgressKey,
  lines: {
    readonly approach: ConversationLine;
    readonly approachAfter?: ConversationLine;
    readonly resolved: ConversationLine;
    readonly resolvedAfter?: ConversationLine;
  },
  id: string,
) {
  return {
    active: {
      id: `${id}:approach`,
      lines: [lines.approach, ...(lines.approachAfter ? [lines.approachAfter] : [])],
      needsVisibleBoss: true,
    },
    progress,
    resolved: {
      id: `${id}:resolved`,
      lines: [lines.resolved, ...(lines.resolvedAfter ? [lines.resolvedAfter] : [])],
      needsVisibleBoss: false,
    },
  } as const;
}

const CUES = {
  1: bossCues("capitalBoss", SUNFLOWER_BOSS_CUES, SUNFLOWER_CAPITAL_BOSS.id),
  2: bossCues("claim", CARTWHEEL_CLAIM_CUES, CARTWHEEL_CLAIM.id),
  3: bossCues("sounder", WHIRLPOOL_BOSS_CUES, WHIRLPOOL_CAPITAL_BOSS.id),
  4: bossCues("capitalBoss", NEEDLE_CADENCE_CUES, NEEDLE_CADENCE.id),
  5: bossCues("redact", ANDROMEDA_REDACT_CUES, ANDROMEDA_REDACT.id),
};

export type BossCueGalaxy = keyof typeof CUES;

/** Read the authored cue for the encounter's phase. The caller admits visibility and queues it. */
export function projectBossCue(progress: GalaxyProgress, galaxy: BossCueGalaxy) {
  const cues = CUES[galaxy];
  const boss = progress[cues.progress];
  // No one held a disk that was released without a fight.
  if (boss?.phase === "resolved" && boss.outcome === "released") {
    return undefined;
  }
  // With the disk already hers, Crossbow held none.
  if (galaxy === 4 && boss?.phase === "resolved" && progress.holodisk) {
    return { ...CUES[4].resolved, lines: [NEEDLE_CADENCE_CUES.resolvedAfter] };
  }
  // Its pilot line has no one to check on once both lost ships are home.
  if (galaxy === 5 && boss?.phase === "resolved" && !lostShipDue(progress)) {
    return { ...cues.resolved, lines: cues.resolved.lines.slice(1) };
  }
  const phase = boss?.phase;
  return phase === "active" || phase === "resolved" ? cues[phase] : undefined;
}
