import { describe, expect, it } from "vitest";

import type { DialogueText } from "../data/dialogueText.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { fillDialogueSlot, savedPayoutText, taskPanelInlineText } from "./taskDialogue.ts";

function spans(line: DialogueText | undefined) {
  return typeof line === "string" || !line
    ? []
    : line.icons.map(({ end, icon, start }) => [line.text.slice(start, end), icon]);
}

describe("task dialogue decoration", () => {
  it("marks the job item slot even when the place repeats the exact words", () => {
    const text = fillDialogueSlot(
      "At {place}, find {item}, then give {item} back.",
      { item: "seeds", place: "seeds" },
      "item",
      "cargo",
    );
    expect(text).toEqual({
      icons: [
        { end: 20, icon: "cargo", start: 15 },
        { end: 37, icon: "cargo", start: 32 },
      ],
      text: "At seeds, find seeds, then give seeds back.",
    });
  });

  it("reprojects a saved delivery quote and active cargo from their exact task copy", () => {
    expect(
      spans(
        taskPanelInlineText(1, {
          context: "activity:growers",
          text: "Could you take this fresh food to the traders at the station?\n\n150 Stardust",
        }),
      ),
    ).toEqual([
      ["fresh food", "cargo"],
      ["150 Stardust", "stardust"],
    ]);
    expect(
      spans(
        taskPanelInlineText(1, {
          context: "activityActive:workshop",
          text: "Carry repaired tools to the station.",
        }),
      ),
    ).toEqual([["repaired tools", "cargo"]]);
    for (const offer of [
      "We're sending a crate of repair parts to a settlement called repair parts. Can you take it over?",
      "The dock at a settlement called repair parts needs repair parts. Can you take a crate over?",
    ]) {
      const marked = taskPanelInlineText(6, {
        context: `activity:${PHANTOM_DESTINATIONS[0]}`,
        text: `${offer}\n\n150 Stardust`,
      });
      expect(spans(marked)).toEqual([
        ["repair parts", "cargo"],
        ["150 Stardust", "stardust"],
      ]);
      expect(marked?.icons[0]?.start).toBe(
        offer.includes("We're sending")
          ? offer.indexOf("repair parts")
          : offer.lastIndexOf("repair parts"),
      );
    }
  });

  it("keeps ambiguous prose, unrelated contexts and invalid payout amounts plain", () => {
    expect(
      spans(savedPayoutText("Job complete: +{amount} Stardust", "Job complete: +50 Stardust")),
    ).toEqual([["+50 Stardust", "stardust"]]);
    expect(
      taskPanelInlineText(1, {
        context: "workshop",
        text: "Job complete: +50 Stardust",
      }),
    ).toBeUndefined();
    expect(
      taskPanelInlineText(1, {
        context: "activity:growers",
        text: "Stardust, fresh food and spare parts.\n\n150 Stardust",
      }),
    ).toBeUndefined();
    for (const text of [
      "Job complete: +0 Stardust",
      "Job complete: +50 Stardust per visit",
      "Find 50 Stardust",
    ]) {
      expect(savedPayoutText("Job complete: +{amount} Stardust", text)).toBeUndefined();
    }
  });
});
