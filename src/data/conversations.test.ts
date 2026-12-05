import { describe, expect, it } from "vitest";

import { SHIELD_PILL } from "../ui/layout/core/playView.ts";
import {
  BOX_PRIORITIES,
  CONVERSATION_PRIORITIES,
  CONVERSATION_TUNING,
  CONVERSATIONS,
  INTERACTION_COPY,
} from "./conversations.ts";

describe("in-flight conversations", () => {
  it("binds approved people introductions to existing first-encounter cues only once", () => {
    for (const [galaxy, id] of [
      [4, "meeting:4:avi"],
      [5, "meeting:5:munix"],
    ] as const) {
      const entry = CONVERSATIONS.find((entry) => entry.id === id)!;
      expect(entry.trigger).toEqual({ cue: "stationNear", galaxy, kind: "encounter" });
      expect(entry.repeat).toBe("never");
      expect(entry.priority).toBe("lore");
    }
    expect(new Set(CONVERSATIONS.map(({ id }) => id)).size).toBe(CONVERSATIONS.length);
    expect(INTERACTION_COPY["4.needle.arrival"]?.lines[0]?.text).toBeDefined();
  });

  it("have one to three lines and distinct ids", () => {
    const ids = CONVERSATIONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { lines } of CONVERSATIONS) {
      expect(lines.length).toBeGreaterThanOrEqual(1);
      expect(lines.length).toBeLessThanOrEqual(3);
    }
  });

  it("rank press refusals, warnings, notices, lessons, Penny, then lore", () => {
    expect(BOX_PRIORITIES).toEqual(["refusal", "warning", "notice", "lesson", "penny", "lore"]);
    expect(CONVERSATION_PRIORITIES).toEqual(
      BOX_PRIORITIES.filter((priority) => priority !== "refusal" && priority !== "notice"),
    );
    expect(
      CONVERSATIONS.filter(({ id }) => id.startsWith("archie:")).map((c) => c.priority),
    ).toEqual(Array(5).fill("warning"));
  });

  it("warn of a low shield at the same share that turns the shield pill low", () => {
    expect(CONVERSATION_TUNING.shieldLowFraction).toBe(SHIELD_PILL.low);
  });
});

describe("approved Use copy", () => {
  it("attributes each line separately from the party", () => {
    const copy = INTERACTION_COPY["2.approach"]!;
    expect(copy.party).toBe("Jasper");
    expect(copy.lines.map(({ speaker }) => speaker)).toEqual(["Jasper", "Ada", "Mica", "Jasper"]);
  });
});
