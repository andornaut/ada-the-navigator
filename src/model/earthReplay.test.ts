import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ROUTE } from "../data/galaxies.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { storyPageView } from "../ui/story/index.ts";
import { GameModel } from "./game/gameModel.ts";

function returnedToRoom(): GameModel {
  const saved = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
  saved.started = true;
  saved.prologueSeen = true;
  Object.assign(saved.progress[1], {
    holodisk: true,
    opened: true,
    questComplete: true,
    resolved: true,
  });
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
  model.continueGame();
  expect(model.roomPage).toBe(true);
  return model;
}

function pickerWith(count: number): GameModel {
  const model = returnedToRoom();
  for (const galaxy of ROUTE.slice(1, count)) {
    model.state.unlocked.push(galaxy);
    Object.assign(model.state.progress[galaxy], {
      holodisk: true,
      opened: true,
      questComplete: true,
      resolved: true,
    });
  }
  model.storyChoose(0);
  return model;
}

function enterReplay(model: GameModel): void {
  model.storyChoose(0);
  expect(model.storyView?.choices.map(({ label }) => label)).toEqual([
    CONTENT.chapters[1]!.earthTitle,
  ]);
  model.storyChoose(0);
  expect(model.storyView?.page.id).toBe("opening");
}

describe("optional Earth chapter replay", () => {
  it("replaces both Sunflower branches across Continue and leaves economy and progression intact", () => {
    const model = returnedToRoom();
    const before = structuredClone(model.state);
    expect(model.state.progress[1].earthAnswers).toBeUndefined();
    enterReplay(model);
    expect(model.storyView?.page.background).toBe("grandmaGarden");
    expect(model.storyView?.run.pages.map(({ id }) => id)).not.toContain("opening:arrival:0");
    model.storyChoose(1);
    expect(model.storyView?.page.text).toBe(CONTENT.chapters[1]!.openingBranches[1]);
    model.storyNext();
    expect(model.storyView?.page.id).toBe("resolution");
    model.storyChoose(0);
    const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    loaded.continueGame();
    expect(loaded.storyView?.page).toMatchObject({
      heading: CONTENT.chapters[1]!.earthTitle,
      id: "resolution:branch:0",
      text: CONTENT.chapters[1]!.resolutionBranches[0],
    });
    loaded.storyPrevious();
    loaded.storyChoose(1);
    expect(loaded.storyView?.page.text).toBe(CONTENT.chapters[1]!.resolutionBranches[1]);
    for (let i = 0; !loaded.roomPage && i < 20; i++) {
      loaded.storyNext();
    }
    expect(loaded.roomPage).toBe(true);
    before.progress[1].earthAnswers = {
      opening: "opening:branch:1",
      resolution: "resolution:branch:1",
    };
    before.achievements.differentReplay = true;
    before.achievements.unlocked.push("aDifferentWay");
    before.achievements.pendingFlightCelebrations = ["aDifferentWay"];
    expect(loaded.state).toEqual(before);
    expect(restoreSave(loaded.save())?.progress[1].earthAnswers).toEqual(
      before.progress[1].earthAnswers,
    );
  });

  it("requires advancing a changed saved branch and carries only the active choice through Continue", () => {
    for (const leave of ["next", "skip", "previous", "same"] as const) {
      const model = returnedToRoom();
      model.state.progress[1].earthAnswers = { opening: "opening:branch:0" };
      enterReplay(model);
      model.storyChoose(leave === "same" ? 0 : 1);
      expect(model.state.achievements.unlocked).not.toContain("aDifferentWay");
      const saved = model.saveDocument();
      expect(saved.pendingStory?.changedReplayFrom).toBe(
        leave === "same" ? undefined : "opening:branch:0",
      );
      if (leave !== "same") {
        const bad = structuredClone(saved);
        bad.pendingStory!.changedReplayFrom = "resolution:branch:0";
        expect(restoreSave(bad)).toBeNull();
      }
      const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
      loaded.continueGame();
      if (leave === "skip") {
        loaded.storySkip();
      } else if (leave === "previous") {
        loaded.storyPrevious();
      } else {
        loaded.storyNext();
      }
      expect(loaded.state.achievements.unlocked.includes("aDifferentWay")).toBe(leave === "next");
      expect(loaded.saveDocument().pendingStory?.changedReplayFrom).toBeUndefined();
      expect(loaded.achievementNotice).toBeUndefined();
    }
  });

  it("skips an unanswered choice to the room without consuming waiting story", () => {
    const model = returnedToRoom();
    const room = model.storyView!;
    expect(storyPageView(room.page, room.choices, room.canGoBack, room.canSkip)).toMatchObject({
      action: CONTENT.labels.pickUpRock,
      choices: [{ label: CONTENT.labels.replayChapter }],
      next: true,
    });
    model.state.unlocked.push(3);
    enterReplay(model);
    const replay = model.storyView!;
    expect(
      storyPageView(replay.page, replay.choices, replay.canGoBack, replay.canSkip),
    ).toMatchObject({
      canSkip: false,
      next: false,
    });
    expect(model.state.progress[3].opened).toBe(false);
    model.storySkip();
    expect(model.roomPage).toBe(true);
    expect(model.state.progress[1].earthAnswers).toBeUndefined();
    expect(model.state.progress[3].opened).toBe(false);

    model.storyNext();
    for (let i = 0; model.screen !== "selector" && i < 10; i++) {
      model.storyNext();
    }
    expect(model.screen).toBe("selector");
    model.leaveCockpit();
    expect(model.storyView?.page.text).toBe(CONTENT.chapters[3]!.opening);
  });

  it.each([4, 5, 6])(
    "shows all %i finished chapters together and Back returns to the room",
    (count) => {
      const model = pickerWith(count);
      const view = model.storyView!;
      expect(view.choices.map(({ label }) => label)).toEqual(
        ROUTE.slice(0, count).map((galaxy) => CONTENT.chapters[galaxy]!.earthTitle),
      );
      expect(storyPageView(view.page, view.choices, view.canGoBack, view.canSkip)).toMatchObject({
        canGoBack: true,
        canSkip: false,
        next: false,
        previousAction: CONTENT.labels.questBack,
      });
      model.storyNext();
      expect(model.storyView).toEqual(view);
      model.storyPrevious();
      expect(model.roomPage).toBe(true);
      model.storyChoose(0);
      model.storyChoose(count - 1);
      expect(model.storyView?.page).toMatchObject({
        heading: CONTENT.chapters[ROUTE[count - 1]!]!.earthTitle,
        id: "opening",
      });
    },
  );

  it("rejects a saved replay without its room origin or for a chapter no longer eligible", () => {
    const model = returnedToRoom();
    enterReplay(model);
    const missingRoom = model.saveDocument();
    missingRoom.pendingStory!.cursor = { ...missingRoom.pendingStory!.cursor, earlier: [] };
    expect(restoreSave(missingRoom)).toBeNull();
    const unfinished = structuredClone(model.saveDocument());
    unfinished.progress[1].resolved = false;
    expect(restoreSave(unfinished)).toBeNull();
  });

  it("records the initial choice without a replay entry during mandatory story", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.start();
    CONTENT.premise.gardenArrival.forEach(() => model.storyNext());
    expect(model.storyView?.choices).toEqual(model.storyView?.page.choices);
    model.storyChoose(1);
    expect(model.state.progress[1].earthAnswers).toEqual({ opening: "opening:branch:1" });
  });
});

it("drops answers to the former choices from an earlier save, and keeps everything else", () => {
  const model = returnedToRoom();
  model.state.progress[1].earthAnswers = { opening: "opening:branch:0" };
  enterReplay(model);
  model.storyChoose(1);
  const former = JSON.parse(model.save());
  expect(former.pendingStory.changedReplayFrom).toBe("opening:branch:0");
  former.progress[1].earthChoices = former.progress[1].earthAnswers;
  delete former.progress[1].earthAnswers;
  const restored = restoreSave(former)!;
  const progress = structuredClone(model.state.progress[1]);
  delete progress.earthAnswers;
  expect(restored.progress[1]).toEqual(progress);
  expect(restored.achievements).toEqual(model.state.achievements);
  const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, former);
  loaded.continueGame();
  expect(loaded.storyView?.page.id).toBe("opening:branch:1");
});
