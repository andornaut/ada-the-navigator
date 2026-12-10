import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { TEXT_BUTTON } from "../data/layout.ts";
import { NOTCH } from "../testing/deviceViews.ts";
import { gameplayDoc, namedRow } from "../testing/markdownTable.ts";
import { lineCount } from "../testing/textMetrics.ts";
import { dialogueChoiceWidth, storyPanelLayout } from "../ui/layout/storyPage.ts";
import {
  boardingScene,
  openingScene,
  prologueScene,
  resolutionScene,
  roomScene,
  type Scene,
} from "./storybook.ts";

// A dialogue line as the copy has it: its speaker, perhaps with where it shows ("Mom, after the
// branch page:"), then the line in quotes.
const literal = (text: string) => text.replace(/[.*+?^$()|[\]\\{}]/gu, "\\$&");
const spoken = (speaker: string, text: string) =>
  new RegExp(`${literal(speaker)}(?:, [^:"]+)?: "${literal(text)}"`, "u");

// Gameplay's player copy and rules, with their line wrapping undone.
const read = (name: string) =>
  readFileSync(new URL(`../../gameplay/${name}`, import.meta.url), "utf8")
    .replace(/\s+/gu, " ")
    .trim();
const COPY = read("player-copy.md");
const CONTRACT = read("rules.md");

const labels = {
  next: CONTENT.labels.next ?? "",
  pickUpRock: CONTENT.labels.pickUpRock ?? "",
};
const galaxies = [1, 2, 3] as const;
const scenes: readonly Scene[] = [
  ...galaxies.flatMap((galaxy) => [
    openingScene(CONTENT, galaxy),
    resolutionScene(CONTENT, galaxy),
  ]),
  // The first launch frames chapter one's opening with Grandma's garden.
  openingScene(CONTENT, 1, true),
  prologueScene(CONTENT, labels),
  roomScene(CONTENT, labels, false),
  roomScene(CONTENT, labels, true),
  boardingScene(CONTENT, false),
  boardingScene(CONTENT, true),
];

describe("storybook text", () => {
  it("shows every page as the player copy has it, with its speaker or as narration", () => {
    for (const { pages } of scenes) {
      for (const { speaker, text } of pages.filter(({ text }) => text !== "")) {
        const source = text === CONTENT.premise.roomRock ? CONTRACT : COPY;
        expect(source).toContain(`"${text}"`);
        if (speaker) {
          expect(COPY).toMatch(spoken(speaker, text));
        }
      }
    }
  });

  it("shows narration without a name tab", () => {
    for (const { pages } of scenes) {
      for (const { speaker, text } of pages) {
        if (COPY.includes(`Narration: "${text}"`) || speaker === undefined) {
          expect(speaker).toBeUndefined();
        } else {
          expect(COPY).toMatch(spoken(speaker, text));
        }
      }
    }
    const narration = scenes.flatMap(({ pages }) => pages).filter(({ speaker }) => !speaker);
    expect(narration.map(({ text }) => text)).toEqual(
      expect.arrayContaining([
        CONTENT.chapters[1]!.opening,
        CONTENT.premise.roomRock,
        CONTENT.premise.emptyHome,
        "Ada holds Penny close and lifts the rock. Its light spreads until she can't see the room.",
      ]),
    );
  });

  it("pages the opening as the copy's sections, each at its location", () => {
    const { gardenArrival, gardenFarewell, prologue } = CONTENT.premise;
    // Each section of the copy, as its heading and its lines in order, with the pages that show it.
    const line = ({ speaker, text }: { speaker?: string; text: string }) =>
      `- ${speaker ?? "Narration"}: "${text}"`;
    const section = (heading: string, steps: readonly { speaker?: string; text: string }[]) =>
      `${heading} ${steps.map(line).join(" ")}`;
    const park = prologue.slice(0, 3);
    // Ada polishes the rock, and Archie and Kiwi watch from the bed.
    const polish = prologue.slice(3, 5);
    const glow = prologue[5]!;
    const standing = prologue.filter((step) => !step.background);
    const seated = prologue.filter((step) => step.background === "aboard");
    expect(COPY).toContain(
      section(
        "First launch only, before chapter one's opening, in Grandma's garden:",
        gardenArrival,
      ),
    );
    expect(COPY).toContain(`garden: ${line(gardenFarewell)}`);
    expect(COPY).toContain(section("In the park:", park));
    expect(COPY).toContain(section("Ada's room, rock unpolished:", polish));
    expect(COPY).toContain(`Ada's room, rock glowing: ${line(glow)} Action: "${glow.choice}"`);
    expect(COPY).toContain(section("Aboard, standing:", standing));
    expect(COPY).toContain(section("Aboard, seated:", seated.slice(0, 2)));
    expect(COPY).toContain(`${line(seated[2]!)} Action: "${seated[2]!.choice}"`);
    expect([...gardenArrival, gardenFarewell].map((step) => step.background)).toEqual(
      Array<string>(5).fill("grandmaGarden"),
    );
    expect([...park, ...polish, glow].map((step) => step.background)).toEqual([
      "park",
      "park",
      "park",
      "adaRoomUnpolished",
      "adaRoomUnpolishedCats",
      "adaRoom",
    ]);
    expect(standing).toHaveLength(14);
    expect(seated).toHaveLength(3);
  });

  it("follows each chapter choice with its own branch page", () => {
    for (const galaxy of [1, 3, 4, 5, 2, 6] as const) {
      const chapter = CONTENT.chapters[galaxy]!;
      const pairs = [
        [chapter.openingChoices, chapter.openingBranches],
        [chapter.resolutionChoices, chapter.resolutionBranches],
      ] as const;
      for (const [choices, branches] of pairs) {
        choices.forEach((choice, index) => {
          expect(COPY).toContain(`- "${choice}": "${branches[index]}"`);
        });
      }
      expect(COPY).toContain(`Opening: "${chapter.opening}"`);
      expect(COPY).toContain(`Home resolution: "${chapter.resolution}"`);
      expect(COPY).toContain(`Closing: "${chapter.closing}"`);
    }
  });

  it("offers each choice, question and named action as the player copy has it", () => {
    for (const { pages } of scenes) {
      for (const { action, choices, questions } of pages) {
        for (const { label } of [...(choices ?? []), ...(questions ?? [])]) {
          expect(COPY).toContain(`"${label}"`);
        }
        if (action && !questions && action !== labels.next && action !== labels.pickUpRock) {
          expect(COPY).toContain(`Action: "${action}"`);
        }
      }
    }
    for (const { answer, question } of CONTENT.premise.prologue.flatMap(
      (step) => step.questions ?? [],
    )) {
      expect(COPY).toContain(`- "${question}" Astra: "${answer}"`);
    }
    expect(COPY).toContain(
      `Ada's room page, before boarding: Narration: ` +
        `"${CONTENT.premise.roomRock}" then ${labels.pickUpRock}`,
    );
    expect(COPY).toContain(
      `Earth with nothing new: Narration: "${CONTENT.premise.emptyHome}" then ${labels.pickUpRock}`,
    );
  });
  it("keeps every page within Gameplay's limits: 220 characters and three choices", () => {
    expect(COPY).toContain(
      "Story pages follow the limits in the table below. " +
        "On a page with three choices every label fits one line of the choice column; a label " +
        "that wraps appears only on pages with two choices or fewer.",
    );
    // Each limit's number from player-copy.md's limits table.
    const markdown = gameplayDoc("player-copy.md");
    const limit = (name: string, unit: string) => {
      const match = new RegExp(`^(\\d+)${unit} max$`, "u").exec(namedRow(markdown, name).Value!);
      expect(match, name).not.toBeNull();
      return Number(match![1]);
    };
    const textLimit = limit("Story page text", " characters");
    const choiceLimit = limit("Choices per page", "");
    const wrappedLines = limit("Label lines, page with two choices or fewer", "");
    const fullPageLines = Number(namedRow(markdown, "Label lines, page with three choices").Value);
    expect([textLimit, choiceLimit, fullPageLines, wrappedLines]).toEqual([220, 3, 1, 2]);
    // A label's lines at the narrowest choice column cap, the notched phone's, inside the text
    // button's side insets.
    const { columns } = storyPanelLayout(NOTCH.insets, NOTCH.view);
    const narrowest = dialogueChoiceWidth(Math.floor(columns.width + 1e-3), Infinity);
    const labelLines = (label: string) =>
      lineCount(label, TEXT_BUTTON.label.size, "bold", () => narrowest - 2 * TEXT_BUTTON.inset);
    for (const { pages } of scenes) {
      for (const { choices, questions, text } of pages) {
        const offered = choices ?? questions ?? [];
        expect(text.length, text).toBeLessThanOrEqual(textLimit);
        expect(offered.length, text).toBeLessThanOrEqual(choiceLimit);
        // Three choices keep one line each; two or fewer may wrap to two.
        const most = offered.length === choiceLimit ? fullPageLines : wrappedLines;
        for (const { label } of offered) {
          expect(labelLines(label), label).toBeLessThanOrEqual(most);
        }
      }
    }
  });

  it("heads every chapter page with its panel title, including branches and first launch", () => {
    for (const galaxy of [1, 2, 3, 4, 5, 6] as const) {
      const chapter = CONTENT.chapters[galaxy]!;
      expect(COPY).toContain(`Panel title: ${chapter.earthTitle}.`);
      const chapterScenes = [openingScene(CONTENT, galaxy), resolutionScene(CONTENT, galaxy)];
      if (galaxy === 1) {
        chapterScenes.push(openingScene(CONTENT, galaxy, true));
      }
      for (const scene of chapterScenes) {
        expect(scene.pages.length).toBeGreaterThan(0);
        for (const page of scene.pages) {
          expect(page.heading, page.id).toBe(chapter.earthTitle);
        }
      }
    }
    // Prologue and ordinary room pages show no chapter heading.
    for (const scene of [prologueScene(CONTENT, labels), roomScene(CONTENT, labels, true)]) {
      expect(scene.pages.filter(({ heading }) => heading !== undefined)).toEqual([]);
    }
  });
});
