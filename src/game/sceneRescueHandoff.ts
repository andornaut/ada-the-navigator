import { CONTENT } from "../data/content.ts";
import { lineDuration, SPEAKERS } from "../data/conversations.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import type { RescueHandoff } from "../model/game/index.ts";
import { fill, fillDialogueSlot, type FlightState } from "../model/index.ts";
import type { ConversationLineView } from "../ui/conversation/index.ts";
import { chipGlyph } from "../ui/map/index.ts";

/** Every towed craft glides into the receiving place for the same time. */
export const RESCUE_GLIDE_SECONDS = 1.5;
const TELEPORT_SECONDS = 0.3;
export const REDUCED_FADE_SECONDS = 0.2;

/** The paid craft remains visible only for its local departure effect. */
export interface RescueHandoffDisplay {
  readonly handoff: RescueHandoff;
  readonly flight: FlightState;
  readonly started: number;
  celebrated?: boolean;
  receiptAt?: number;
  dismissed?: boolean;
}

export function rescueHandoffSeconds(reducedMotion: boolean): number {
  return reducedMotion ? REDUCED_FADE_SECONDS : RESCUE_GLIDE_SECONDS + TELEPORT_SECONDS;
}

/** Complete only an exposed receipt, whether its timer elapsed or Ada dismissed it. */
export function finishRescueReceipt(display: RescueHandoffDisplay): void {
  if (display.receiptAt === undefined || display.dismissed) {
    return;
  }
  display.dismissed = true;
  display.handoff.onReceiptFinished?.();
}

export function rescueHandoffLine(
  display: RescueHandoffDisplay,
  reducedMotion: boolean,
): ConversationLineView | null {
  const { flight, handoff, started } = display;
  if (display.dismissed || flight.time - started < rescueHandoffSeconds(reducedMotion)) {
    return null;
  }
  const { name, portrait, speaker } = handoff.contact;
  const { quest, reward } = handoff;
  const key =
    speaker === "astra"
      ? "rescueAstraThanks"
      : handoff.galaxy === 1 && quest.itemText === "the seed pod"
        ? "rescueSeedPodThanks"
        : "rescueThanks";
  const inlineText = fillDialogueSlot(
    CONTENT.labels[key] ?? "",
    { craft: quest.itemText },
    "craft",
    "towing",
  );
  const text = typeof inlineText === "string" ? inlineText : inlineText.text;
  display.receiptAt ??= flight.time;
  const elapsed = flight.time - display.receiptAt;
  if (elapsed >= lineDuration(text)) {
    finishRescueReceipt(display);
    return null;
  }
  return {
    elapsed,
    inlineText,
    key: `rescue:${quest.id}:${started}`,
    mood: "neutral",
    name,
    named: true,
    ...(portrait === undefined ? {} : { portrait }),
    quest: {
      category: "job",
      icon: uiIconUrl(chipGlyph({ ...quest.icon, identified: true })!),
      ...(reward.amount > 0
        ? {
            reward: {
              icon: uiIconUrl("icon-stardust-20"),
              label: fill(CONTENT.labels.stardustAmount ?? "", { amount: `+${reward.amount}` }),
            },
          }
        : {}),
    },
    side: SPEAKERS[speaker].side,
    speaker,
    text,
  };
}
