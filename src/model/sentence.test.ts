import { describe, expect, it } from "vitest";

import { ACTIVITIES } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { labelKey } from "../data/labels.ts";
import { dockedJobRows } from "./game/jobBoard.ts";
import { sentence } from "./sentence.ts";

const SENTENCE_END = /[.?!]$/u;
const label = (key: string) => CONTENT.labels[labelKey(key)];

describe("sentence", () => {
  it.each([
    ["Explore the galaxy", "Explore the galaxy."],
    ["Deliver 100 ore in one load.", "Deliver 100 ore in one load."],
    ["Buy the holodisk?", "Buy the holodisk?"],
    ["Clear the rings!", "Clear the rings!"],
    ["", ""],
  ])("%j becomes %j", (title, expected) => {
    expect(sentence(title)).toBe(expected);
  });

  it("ends every story objective spoken as a line with sentence punctuation", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      for (const objective of CONTENT.chapters[galaxy]?.objectives ?? []) {
        expect(sentence(objective)).toMatch(SENTENCE_END);
      }
    }
  });

  it.each(GALAXY_NUMBERS.filter((galaxy) => ACTIVITIES[galaxy]))(
    "titles galaxy %i's activity row with its goal, which its offer shows as a sentence",
    (galaxy) => {
      const [row] = dockedJobRows(
        {
          activity: { held: false, id: ACTIVITIES[galaxy]!.id, reward: 1 },
          busy: false,
          galaxy,
          held: undefined,
          jobText: () => ({ detail: "", title: "" }),
          label,
        },
        [],
      );
      expect(row!.kind).toBe("activity");
      expect(row!.title).not.toMatch(SENTENCE_END);
      expect(row!.detail).toBe(`${row!.title}.`);
    },
  );
});
