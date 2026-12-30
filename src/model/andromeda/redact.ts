import { ANDROMEDA_REDACT } from "../../data/capitalBosses.ts";
import type { ConversationLine } from "../../data/conversations.ts";
import type { Vec } from "../../data/types.ts";
import type { ChapterContext } from "../chapterProtocol.ts";
import { questGuardPlacementContext } from "../flight/index.ts";
import { dueCaptain } from "../requiredCaptains.ts";
import type { StationPlacementContext } from "../stations/formation/index.ts";
import type { FlightEvent } from "../types.ts";
import type { AndromedaRedactProgress, RedactPlacement } from "./relay/index.ts";

export { ANDROMEDA_REDACT };

export const ANDROMEDA_REDACT_CUES = {
  approach: {
    speaker: "captainRedact",
    text: "No one finds the way home from here. All patrols, keep that beacon dark.",
  },
  resolved: {
    speaker: "astra",
    text: "Broad Wing's gone! Let's check on that pilot.",
  },
  resolvedAfter: {
    speaker: "astra",
    text: "Their flight log points to a hidden relay. I've added it to the map.",
  },
} as const satisfies Record<string, ConversationLine>;

type RedactOutcome = "defeated" | "salvaged";

/** Plan both sites against the supplied clearance context without changing the live flight. */
export type AndromedaRedactPlacementPort = (
  context: StationPlacementContext,
  encounter: typeof ANDROMEDA_REDACT,
) => RedactPlacement | null;

/** Whether Broad Wing may be placed: the quest needs it, or finished without meeting it. */
export function andromedaRedactEligible({ flight, progress }: ChapterContext): boolean {
  return (
    flight.galaxy === 5 &&
    (dueCaptain(5, progress) !== undefined ||
      (progress.stage === 6 && progress.questComplete && !progress.captainReleased))
  );
}

/** Only request placement for an eligible, unreserved encounter. */
export function reserveAndromedaRedact(
  context: ChapterContext,
  place: AndromedaRedactPlacementPort,
  current: AndromedaRedactProgress | undefined,
): (AndromedaRedactProgress & { readonly phase: "active" }) | undefined {
  if (current || !andromedaRedactEligible(context)) {
    return undefined;
  }
  const { content, flight } = context;
  const placement = place(questGuardPlacementContext(content, flight), ANDROMEDA_REDACT);
  return placement
    ? { phase: "active", relay: { ...placement.relay }, site: { ...placement.site } }
    : undefined;
}

interface RedactResolution {
  readonly progress: AndromedaRedactProgress & { readonly phase: "resolved" };
  readonly relay: Vec & { readonly id: typeof ANDROMEDA_REDACT.relayId };
  readonly discovery: Extract<FlightEvent, { type: "discovered" }> & {
    readonly id: typeof ANDROMEDA_REDACT.relayId;
  };
}

/** Invoke after destruction or successful Salvage and commit the returned progress with discovery. */
export function resolveAndromedaRedact(
  current: AndromedaRedactProgress | undefined,
  event: { readonly id: string; readonly outcome: RedactOutcome },
): RedactResolution | undefined {
  if (current?.phase !== "active" || event.id !== ANDROMEDA_REDACT.id) {
    return undefined;
  }
  const progress = { ...current, outcome: event.outcome, phase: "resolved" } as const;
  return {
    discovery: { id: ANDROMEDA_REDACT.relayId, type: "discovered" },
    progress,
    relay: { ...progress.relay, id: ANDROMEDA_REDACT.relayId },
  };
}
