import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { controlHelpText } from "../ui/controlHelp/controlHelp.ts";
import { SHIELD_PILL } from "../ui/layout/core/playView.ts";
import { ANDROMEDA_CHAPTER } from "./andromeda.ts";
import { SUNFLOWER_BOSS_CUES, WHIRLPOOL_BOSS_CUES } from "./capitalBosses.ts";
import { CONTROL_WORDS } from "./controlWords.ts";
import {
  ARCHIE_NAMED,
  BOX_PRIORITIES,
  CONVERSATION_PRIORITIES,
  CONVERSATION_TUNING,
  CONVERSATIONS,
  INTERACTION_COPY,
  SPEAKERS,
} from "./conversations.ts";
import { TARGET_MARKER_RANGE } from "./ranges.ts";

// Gameplay's documents, with their line wrapping undone.
const read = (name: string) =>
  readFileSync(new URL(`../../gameplay/${name}`, import.meta.url), "utf8")
    .replace(/\s+/gu, " ")
    .trim();
// The player copy, and the job lines in the quests document.
// Inline icon copy compares its accessible control name.
const COPY = read("player-copy.md")
  .replaceAll("{useIcon}", CONTROL_WORDS.use)
  .replace("Admiral Archie, as the flagship attacks:", "Admiral Archie:");
const QUESTS = read("quests.md");

// A copy passage from its heading or lead-in up to until, by default the next heading.
function passage(start: string, until = " ## "): string {
  const from = COPY.indexOf(start);
  const end = COPY.indexOf(until, from + start.length);
  if (from < 0 || end < 0) {
    throw new Error(`No copy passage from "${start}" to "${until}"`);
  }
  return COPY.slice(from, end);
}

// Every speaker line in passage, with the mood marker that may follow it; a desktop wording
// follows its line as (desktop: "...") and has no speaker of its own.
function spokenLines(text: string): { mood?: string; name: string; text: string }[] {
  return Array.from(
    text.matchAll(
      /(Astra|Ada|Penny|Unknown voice|Admiral Archie|Captain \w+): "([^"]+)"(?: \((happy|neutral|upset)\))?/gu,
    ),
    ([, name = "", line = "", mood]) => (mood ? { mood, name, text: line } : { name, text: line }),
  );
}

// Ambient copy covers all galaxies; Phantom battle cues retain their explicit triggers.
const IN_FLIGHT = passage("## In-flight conversations");
const BATTLE = passage("Battle chatter stays in the small box:", "Award the last holodisk");
const BROADCASTS = passage("Memory lines and broadcasts follow", "Outposts handing over");

type Conversation = (typeof CONVERSATIONS)[number];

// A speaker's tab as the documents name it: Archie's broadcasts from the third holodisk on
// play under his name.
const nameOf = ({ trigger }: Conversation, speaker: keyof typeof SPEAKERS) =>
  speaker === "archie" &&
  ((trigger.kind === "archie" && trigger.held >= ARCHIE_NAMED.holodisks) ||
    trigger.kind === "chapter")
    ? ARCHIE_NAMED.name
    : SPEAKERS[speaker].name;

// A line as the documents write it: each control token as the control's name.
const written = (text: string) => controlHelpText(CONTROL_WORDS, text);

// Conversations' lines as the documents name their speakers, with any mood.
const spoken = (conversations: readonly Conversation[]) =>
  conversations.flatMap((conversation) =>
    conversation.lines.map(({ mood, speaker, text: line }) => {
      const name = nameOf(conversation, speaker);
      const text = written(line);
      return mood ? { mood, name, text } : { name, text };
    }),
  );
// Job lines are the quests document's; every other line is the player copy's.
const isJob = ({ trigger }: Conversation) => trigger.kind === "job" || trigger.kind === "jobLore";
const DATA_LINES = spoken(
  CONVERSATIONS.filter(
    (conversation) => !isJob(conversation) && conversation.trigger.kind !== "chapter",
  ),
);
const BATTLE_CUES = CONVERSATIONS.filter(({ trigger }) => trigger.kind === "chapter");
const memoryCue = ({ id }: Conversation) => id.startsWith("chapter:phantom:flagshipMemory");

describe("in-flight conversations", () => {
  it("speak every line as the player copy has it, with its speaker", () => {
    for (const conversation of CONVERSATIONS) {
      const { lines, trigger } = conversation;
      for (const { desktop, speaker, text: line } of lines) {
        const text = written(line);
        if (trigger.kind === "jobLore") {
          // The quests document lists Astra's job lore lines by galaxy.
          expect(speaker).toBe("astra");
          expect(QUESTS).toContain(`"${text}"`);
          continue;
        }
        if (memoryCue(conversation)) {
          expect(speaker).toBe("astra");
          continue;
        }
        const source = trigger.kind === "job" ? QUESTS : COPY;
        expect(source).toContain(`${nameOf(conversation, speaker)}: "${text}"`);
        if (desktop !== undefined) {
          expect(COPY).toContain(`${text}" (desktop: "${desktop}")`);
        }
      }
    }
    expect(COPY).toContain(`then "${ARCHIE_NAMED.name}"`);
  });

  it("speak every line of the copy's in-flight section and Archie's broadcasts", () => {
    const copied = [...spokenLines(IN_FLIGHT), ...spokenLines(BROADCASTS)];
    expect(copied.length).toBeGreaterThan(30);
    expect(DATA_LINES).toEqual(expect.arrayContaining(copied));
    expect(copied).toEqual(expect.arrayContaining(DATA_LINES));
    expect(copied).toHaveLength(DATA_LINES.length);
  });

  it("matches the actual Sunflower boss cues to the authored radio lines in order", () => {
    const cues = Object.values(SUNFLOWER_BOSS_CUES).map(({ speaker, text }) => ({
      name: SPEAKERS[speaker].name,
      text: written(text),
    }));
    expect(cues).toEqual(spokenLines(passage("## Captain Tally and Hammer")));
  });

  it("matches the actual Whirlpool boss cues to the authored radio lines in order", () => {
    const cues = Object.values(WHIRLPOOL_BOSS_CUES).map(({ speaker, text }) => ({
      name: SPEAKERS[speaker].name,
      text: written(text),
    }));
    const authored = passage("### Captain Sounder and Manta Dreadnought", "Home resolution:");
    expect(cues).toEqual(spokenLines(authored));
  });

  it("speaks exactly the authored Phantom battle cues with their moods and known Admiral", () => {
    expect(BATTLE_CUES.map(({ id }) => id)).toEqual([
      "chapter:phantom:battleAllies",
      "chapter:phantom:battleAlone",
      "chapter:phantom:flagshipAttack",
      "chapter:phantom:flagshipStandDown",
      "chapter:phantom:flagshipSurrender",
      "chapter:phantom:flagshipMemory",
      "chapter:phantom:flagshipMemoryEnding",
    ]);
    expect(spoken(BATTLE_CUES.filter((cue) => !memoryCue(cue)))).toEqual(spokenLines(BATTLE));
    const memory = spoken(BATTLE_CUES.filter(memoryCue)).map(({ text }) => text);
    expect(COPY).toContain(`Sixth: "${memory.join(" ")}"`);
    expect(INTERACTION_COPY["6.phantom.flagshipHardpoint"]).toBeUndefined();
    expect(INTERACTION_COPY["6.phantom.flagshipDisabled"]).toBeUndefined();
    expect(
      BATTLE_CUES.every(({ trigger }) => trigger.kind === "chapter" && trigger.galaxy === 6),
    ).toBe(true);
  });

  it("speak the quests document's in-flight job lines with their moods", () => {
    const start = QUESTS.indexOf("In-flight lines");
    const copied = spokenLines(QUESTS.slice(start, QUESTS.indexOf(" ## ", start)));
    const jobs = spoken(CONVERSATIONS.filter(({ trigger }) => trigger.kind === "job"));
    expect(jobs).toEqual(copied);
    expect(jobs).toContainEqual({ mood: "happy", name: "Ada", text: "Hold on, we've got you!" });
  });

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

  it("places Grandma's discovery after the accident in the unchanged second opening choice", () => {
    expect(ANDROMEDA_CHAPTER.openingBranches[1]).toBe(
      "It was an accident. But later, when Grandma finds the spilled soil and looks so puzzled and sad, " +
        "Ada knows that staying quiet isn't.",
    );
    expect(ANDROMEDA_CHAPTER.openingChoices).toEqual([
      "Hope nobody notices.",
      "Tell herself it was an accident.",
    ]);
  });

  it("grow Astra with an arrival and two quiet stretches in each later galaxy", () => {
    for (const galaxy of [2, 3, 4, 5, 6]) {
      expect(
        CONVERSATIONS.filter(
          ({ priority, trigger }) =>
            priority === "lore" &&
            (trigger.kind === "arrival" || trigger.kind === "quiet") &&
            trigger.galaxy === galaxy,
        ).map(({ id }) => id.split(":")[0]),
      ).toEqual(["arrival", "quiet", "quiet"]);
    }
  });

  it("give Ada's and Penny's lines the copy's moods, neutral when unmarked", () => {
    // Every mood the copy marks, and only those: its other lines show neutral.
    const copied = [...spokenLines(IN_FLIGHT), ...spokenLines(BROADCASTS)];
    for (const mood of ["happy", "upset"] as const) {
      const marked = (lines: readonly { mood?: string; name: string; text: string }[]) =>
        lines
          .filter((spoken) => spoken.mood === mood)
          .map(({ name, text }) => `${name}: ${text}`)
          .sort();
      expect(marked(DATA_LINES), mood).toEqual(marked(copied));
    }
    expect(DATA_LINES).toContainEqual({ mood: "happy", name: "Ada", text: "Like a magnet!" });
    expect(DATA_LINES).toContainEqual({ mood: "upset", name: "Penny", text: "Grr..." });
    for (const { lines } of CONVERSATIONS) {
      for (const { mood, speaker } of lines) {
        if (mood !== undefined) {
          expect(["ada", "penny"]).toContain(speaker);
        }
      }
    }
  });

  it("have one to three lines and distinct ids", () => {
    const ids = CONVERSATIONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { lines } of CONVERSATIONS) {
      expect(lines.length).toBeGreaterThanOrEqual(1);
      expect(lines.length).toBeLessThanOrEqual(3);
    }
  });

  it("seat Ada on the left and every other speaker on the right", () => {
    expect(Object.entries(SPEAKERS).map(([speaker, { side }]) => [speaker, side])).toEqual([
      ["ada", "left"],
      ["archie", "right"],
      ["astra", "right"],
      ["avi", "right"],
      ["blurbs", "right"],
      ["captainCadence", "right"],
      ["captainClaim", "right"],
      ["captainRedact", "right"],
      ["captainSounder", "right"],
      ["captainTally", "right"],
      ["dollop", "right"],
      ["elderLoom", "right"],
      ["grower", "right"],
      ["miner", "right"],
      ["penny", "right"],
      ["pip", "right"],
      ["salvager", "right"],
      ["settler", "right"],
      ["station", "right"],
      ["whaleFamily", "right"],
      ["workshop", "right"],
    ]);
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

  it("use the provisional timing and ranges", () => {
    expect(CONVERSATION_TUNING).toMatchObject({
      cooldownSeconds: 20,
      lineSeconds: 3,
      lineSecondsPerCharacter: 0.05,
      pennyIntervalSeconds: 60,
      pennyRange: TARGET_MARKER_RANGE,
      quietSeconds: 60,
      shieldLowFraction: 0.25,
    });
  });
});

describe("approved Use copy", () => {
  it("keeps essential exchanges short with optional topics outside progression", () => {
    expect(INTERACTION_COPY["4.needle.collect"]).toEqual({
      lines: [{ speaker: "Astra", text: "Collect the holodisk." }],
      party: "Astra",
      topics: [],
    });
    for (const [key, copy] of Object.entries(INTERACTION_COPY)) {
      if (key === "4.needle.collect") {
        continue;
      }
      const cue = BATTLE_CUES.find(
        ({ trigger }) => trigger.kind === "chapter" && key === `6.phantom.${trigger.id}`,
      );
      if (cue) {
        expect(
          copy.lines.map(({ text }) => text),
          key,
        ).toEqual(cue.lines.map(({ text }) => text));
        expect(copy.topics, key).toHaveLength(0);
        continue;
      }
      if (key === "6.phantom.flagshipSalvage") {
        expect(copy.lines, key).toHaveLength(2);
      }
      expect(copy.lines.length, key).toBeGreaterThanOrEqual(
        key === "6.phantom.flagshipSalvage" ? 2 : key.includes(".") ? 4 : 2,
      );
      expect(copy.lines.length, key).toBeLessThanOrEqual(8);
      expect(copy.topics, key).toHaveLength(2);
      expect(
        copy.topics.every(({ lines }) => lines.length > 0),
        key,
      ).toBe(true);
    }
  });

  it("guides nonperson salvage and deposits as Astra", () => {
    for (const key of ["salvage", "deposit"]) {
      const copy = INTERACTION_COPY[key]!;
      expect(copy.party).toBe("Astra");
      expect(copy.lines[0]?.speaker).toBe("Astra");
      expect(copy.lines.some(({ speaker }) => speaker === "Station" || speaker === "Quartz")).toBe(
        false,
      );
    }
  });

  it("attributes each line separately from the party", () => {
    const copy = INTERACTION_COPY["2.approach"]!;
    expect(copy.party).toBe("Jasper");
    expect(copy.lines.map(({ speaker }) => speaker)).toEqual(["Jasper", "Ada", "Mica", "Jasper"]);
  });
});
