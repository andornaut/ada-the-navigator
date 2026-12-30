import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ROUTE } from "../data/galaxies.ts";
import type { EarthText, GalaxyNumber, RecalledText } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { readStory, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";

type Choices = Partial<Record<GalaxyNumber, { opening?: 0 | 1; resolution?: 0 | 1 }>>;

/** Home with every chapter before `galaxy` finished, and `galaxy` waiting on its given scene. */
function home(galaxy: GalaxyNumber, waiting: "opening" | "resolution", choices: Choices = {}) {
  const saved = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
  Object.assign(saved, { prologueSeen: true, started: true });
  const finished = { holodisk: true, opened: true, questComplete: true, resolved: true };
  const before = ROUTE.slice(0, ROUTE.indexOf(galaxy));
  saved.unlocked = [...before, galaxy];
  for (const id of before) {
    Object.assign(saved.progress[id], finished);
  }
  if (waiting === "resolution") {
    Object.assign(saved.progress[galaxy], { ...finished, resolved: false });
  }
  for (const [id, { opening, resolution }] of Object.entries(choices)) {
    saved.progress[Number(id) as GalaxyNumber].earthChoices = {
      ...(opening === undefined ? {} : { opening: `opening:branch:${opening}` }),
      ...(resolution === undefined ? {} : { resolution: `resolution:branch:${resolution}` }),
    };
  }
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
  model.continueGame();
  return model;
}

/** Reads on by Next, taking `choice` at a choice page, to the page `id`. */
function readTo(model: GameModel, id: string, choice: 0 | 1 = 0): void {
  for (let steps = 0; model.storyView?.page.id !== id; steps++) {
    expect(steps, id).toBeLessThan(20);
    if (model.storyView?.page.choices) {
      model.storyChoose(choice);
    } else {
      model.storyNext();
    }
  }
}

const reload = (model: GameModel): GameModel => {
  const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  loaded.continueGame();
  return loaded;
};
const text = (model: GameModel) => model.storyView?.page.text;
const recalled = (line: EarthText | undefined): RecalledText => {
  if (line === undefined || typeof line === "string") {
    throw new Error("The line recalls no answer");
  }
  return line;
};
const chapter = (galaxy: GalaxyNumber) => CONTENT.chapters[galaxy]!;

describe("recalled Earth answers", () => {
  it.each(ROUTE)("ends galaxy %i's chapter by its two answers, or plainly without them", (id) => {
    const { closing, resolution, resolutionArrival } = chapter(id);
    const arrival = recalled(resolutionArrival ?? resolution);
    expect(text(home(id, "resolution"))).toBe(arrival.plain);
    for (const answer of [0, 1] as const) {
      const model = home(id, "resolution", { [id]: { opening: answer } });
      expect(text(model)).toBe(arrival.answers[answer]);
      readTo(model, "closing", answer);
      expect(text(model)).toBe(recalled(closing).answers[answer]);
      expect(text(reload(model))).toBe(recalled(closing).answers[answer]);
    }
  });

  it("recalls the answer chosen last, after Previous", () => {
    const model = home(1, "resolution");
    model.storyChoose(0);
    model.storyNext();
    expect(text(model)).toBe(recalled(chapter(1).closing).answers[0]);
    model.storyPrevious();
    model.storyPrevious();
    // Previous alone keeps the answer.
    expect(model.state.progress[1].earthChoices?.resolution).toBe("resolution:branch:0");
    model.storyChoose(1);
    model.storyNext();
    expect(text(model)).toBe(recalled(chapter(1).closing).answers[1]);
  });

  it("recalls an answer changed in replay in another chapter's replay", () => {
    const model = home(2, "opening", { 1: { resolution: 0 } });
    readTo(model, "room");
    const replay = (index: number) => {
      model.storyChoose(0);
      model.storyChoose(index);
    };
    replay(ROUTE.indexOf(5));
    expect(text(model)).toBe(recalled(chapter(5).opening).answers[0]);
    model.storySkip();
    replay(ROUTE.indexOf(1));
    readTo(model, "room", 1);
    replay(ROUTE.indexOf(5));
    expect(text(model)).toBe(recalled(chapter(5).opening).answers[1]);
    // Skip leaves every answer as it was.
    model.storySkip();
    expect(model.state.progress[5].earthChoices).toBeUndefined();
  });
});

describe("Ada's room after an opening", () => {
  it.each(ROUTE.slice(1))("shows galaxy %i's line on the way aboard, kept by Continue", (id) => {
    const model = home(id, "opening");
    readTo(model, "room");
    const line = chapter(id).room!;
    const plain = typeof line === "string" ? line : line.plain;
    expect(text(model)).toBe(plain);
    const loaded = reload(model);
    expect(text(loaded)).toBe(plain);
    loaded.storyNext();
    const boarded = reload(loaded);
    boarded.storyPrevious();
    expect(text(boarded)).toBe(plain);
  });

  it.each([
    [4, 3],
    [6, 5],
  ] as const)("recalls in galaxy %i's room galaxy %i's resolution answer", (id, earlier) => {
    const line = recalled(chapter(id).room);
    for (const answer of [0, 1] as const) {
      const model = home(id, "opening", { [earlier]: { resolution: answer } });
      readTo(model, "room");
      expect(text(model)).toBe(line.answers[answer]);
    }
  });

  it("keeps the ordinary line for a room saved without its chapter", () => {
    const model = home(3, "opening");
    readTo(model, "room");
    const saved = structuredClone(model.saveDocument());
    const { scene } = saved.pendingStory!.cursor.current;
    expect(scene).toEqual({ background: "adaRoom", chapter: 3, id: "room" });
    Reflect.deleteProperty(scene, "chapter");
    expect(restoreSave(saved)).not.toBeNull();
    const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
    loaded.continueGame();
    expect(text(loaded)).toBe(CONTENT.premise.roomRock);
    // Chapter one has no room line to name.
    Object.assign(scene, { chapter: 1 });
    expect(restoreSave(saved)).toBeNull();
  });
});

it("plays Phantom's rain, then Sam's page with the choice, the party and Ada's room", () => {
  const model = home(6, "resolution", { 2: { resolution: 1 }, 6: { opening: 1 } });
  const pages = readStory(model, 1).slice(0, 8);
  const { closing, closingLines, resolution, resolutionArrival, resolutionBranches } = chapter(6);
  const [rejoin, party] = chapter(6).resolutionRejoin!;
  expect(pages.map((page) => [page.id, page.background, page.text])).toEqual([
    ["resolution:arrival", "gardenLotRain", recalled(resolutionArrival).answers[1]],
    ["resolution", "gardenLotRain", recalled(resolution).answers[1]],
    ["resolution:branch:1", "gardenLotRain", resolutionBranches[1]],
    ["resolution:rejoin:0", "gardenLotRain", rejoin!.text],
    ["resolution:rejoin:1", "gardenLotRain", recalled(party!.text).answers[1]],
    ["closing", "adaRoomNightGlowing", recalled(closing).answers[1]],
    ["closing:0", "adaRoomNightGlowing", closingLines![0]!.text],
    ["closing:1", "adaRoomNightGlowing", closingLines![1]!.text],
  ]);
});
