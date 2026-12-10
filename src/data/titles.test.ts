import { describe, expect, it } from "vitest";

import { ACTIVITIES } from "./activities.ts";
import { CHEAT_COPY } from "./cheatCopy.ts";
import { CONTENT } from "./content.ts";
import { EXCHANGE_COPY } from "./exchangeCopy.ts";
import { GALAXY_NUMBERS } from "./galaxies.ts";
import { STATION_JOB_TYPE_LABELS } from "./jobs.ts";
import { PROJECTS } from "./projects.ts";

// Every title is one sentence with no trailing period (gameplay/player-copy.md). A new title
// source joins one of these lists.

/** Activity objectives shown as Quests rows and Details titles. */
const ACTIVITY_OBJECTIVE_KEYS = [
  "calfFind",
  "calfGuide",
  "contractObjective",
  "contractShipmentObjective",
  "courierGoal",
  "dockRepairGoal",
  "needleGoal",
  "supplyObjective",
] as const;

/** Station job title templates and the job objective prefix. */
const JOB_TITLE_KEYS = [
  "chartTitle",
  "chartsTitle",
  "deliveryTitle",
  "huntTitle",
  "jobObjective",
  "rescueTitle",
  "surveyTitle",
] as const;

/** Card and panel titles. */
const CARD_TITLE_KEYS = [
  "activityDrop",
  "confirmTitle",
  "donateTitle",
  "galaxyEarthTitle",
  "jobBoard",
  "jobDropTitle",
  "pauseTitle",
  "questDetails",
  "quests",
  "restartTitle",
  "shipCarryingTitle",
  "shipTowingTitle",
] as const;

function label(key: string): string {
  const text = CONTENT.labels[key];
  if (text === undefined) {
    throw new Error(`Missing title label ${key}`);
  }
  return text;
}

const chapters = GALAXY_NUMBERS.flatMap((galaxy) => {
  const chapter = CONTENT.chapters[galaxy];
  return chapter ? [{ chapter, galaxy }] : [];
});

const title = (source: string, text: string): readonly [string, string] => [source, text];

const TITLES: readonly (readonly [string, string])[] = [
  ...chapters.flatMap(({ chapter, galaxy }) => [
    ...chapter.objectives.map((text, index) => title(`chapter ${galaxy} objective ${index}`, text)),
    title(`chapter ${galaxy} title`, chapter.earthTitle),
    title(`chapter ${galaxy} panel title`, chapter.name),
  ]),
  ...[...ACTIVITY_OBJECTIVE_KEYS, ...JOB_TITLE_KEYS, ...CARD_TITLE_KEYS].map((key) =>
    title(key, label(key)),
  ),
  ...Object.entries(STATION_JOB_TYPE_LABELS).map(([type, text]) => title(`job type ${type}`, text)),
  ...Object.values(ACTIVITIES).map((activity) => title(`activity ${activity.id}`, activity.name)),
  ...Object.values(PROJECTS)
    .flat()
    .map((project) => title(`project ${project.id}`, project.name)),
  title("cheats title", CHEAT_COPY.title),
  title("cheats reset title", CHEAT_COPY.selectiveResetTitle),
  title("exchange title", EXCHANGE_COPY.title),
  title("update title", CONTENT.update.title),
];

describe("titles", () => {
  it("covers every built chapter", () => {
    expect(chapters.map(({ galaxy }) => galaxy)).toEqual([...GALAXY_NUMBERS]);
  });

  it.each(TITLES)("%s is one sentence with no trailing period", (_source, text) => {
    expect(text.trim()).not.toBe("");
    expect(text).not.toMatch(/\.$/u);
    expect(text).not.toMatch(/\.\s+\p{Lu}/u);
  });
});
