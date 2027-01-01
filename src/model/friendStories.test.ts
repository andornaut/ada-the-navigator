import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { FRIEND_STORIES } from "../data/friendStories/index.ts";
import { CLOVERS_SUNFLOWER } from "../data/friendStories/sunflower.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { besideFriendCraft, towToGrowers } from "../testing/friendStories.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import {
  besideSunflowerPlace,
  completeSunflowerChapter,
} from "../testing/sunflowerStory.fixture.ts";
import { resetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };
const CALL = "friend:1:call";
const QUEST = "friend:1";

function finished(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  model.state.dialogue = null;
  completeSunflowerChapter(model);
  model.dismissNotice();
  return model;
}

/** Flies on in calm space without input, ending any story call that opens. */
function wait(model: GameModel, seconds: number): void {
  for (let time = 0; time < seconds; time += 0.05) {
    model.state.flight!.objects = model.state.flight!.objects.filter(
      ({ kind }) => kind !== "enemy",
    );
    model.step(0.05, IDLE);
    // Reading the box shows its line.
    void model.conversation;
    if (model.state.dialogue) {
      model.converse("continue");
    }
  }
}

/** Flies on until Clover's call has shown. */
function hearCall(model: GameModel): void {
  for (let time = 0; time < 40 && !model.state.seenConversations.includes(CALL); time += 0.1) {
    wait(model, 0.1);
  }
  wait(model, 0.1);
  expect(model.state.seenConversations).toContain(CALL);
}

function talkAtGrowers(model: GameModel): void {
  besideSunflowerPlace(model, "growers");
  model.interact();
}

function accept(model: GameModel): void {
  talkAtGrowers(model);
  model.converse("accept");
  model.closeInteraction();
}

/** The open card, read afresh past the narrowing of a cleared one. */
const open = (model: GameModel): string | undefined => model.state.dialogue?.context;

const story = (model: GameModel) => model.state.progress[1].friendStory;

function tow(model: GameModel): void {
  besideFriendCraft(model);
  model.interact();
}

describe("Clover's sunflower", () => {
  it("calls once when due, then marks the growers until Ada accepts", () => {
    const model = finished();
    besideSunflowerPlace(model, "growers");
    expect(model.map!.places.find(({ id }) => id === "growers")?.friend).toBeUndefined();
    let tag;
    for (let time = 0; time < 40; time += 0.1) {
      wait(model, 0.1);
      if (model.conversation?.key.startsWith(CALL)) {
        tag = model.conversation.place;
      }
    }
    expect(tag).toMatchObject({
      name: "Growers' Outpost",
      place: { friend: true, id: "growers", identified: true, symbol: "growers" },
    });
    expect(model.state.seenConversations.filter((id) => id === CALL)).toHaveLength(1);
    expect(model.map!.places.find(({ id }) => id === "growers")?.friend).toBe(true);
    accept(model);
    expect(model.map!.places.find(({ id }) => id === "growers")?.friend).toBeUndefined();
  });

  it("waits in Quests from the call, tracked while nothing else is, until Ada accepts", () => {
    const model = finished();
    delete model.state.flight!.track;
    const row = () => model.quests.find(({ id }) => id === QUEST);
    expect(row()).toBeUndefined();
    besideSunflowerPlace(model, "growers");
    hearCall(model);
    expect(row()).toMatchObject({
      line: {
        description: CLOVERS_SUNFLOWER.description,
        destination: "growers",
        objectives: [{ checked: false, label: CLOVERS_SUNFLOWER.waiting }],
        reward: "100 Stardust",
        text: CLOVERS_SUNFLOWER.title,
      },
      locations: [{ id: "growers" }],
    });
    expect(model.trackedQuest).toBe(QUEST);
    expect(model.map!.places.find(({ id }) => id === "growers")?.tracked).toBe("story");
    talkAtGrowers(model);
    model.converse("skip");
    expect(row()).toBeDefined();
    expect(model.stopTrackingQuest(QUEST)).toBe(true);
    expect(model.canTrackQuest(QUEST)).toBe(true);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.quests.some(({ id }) => id === QUEST)).toBe(true);
  });

  it("leaves what Ada tracks alone as the friend calls", () => {
    const model = finished();
    const point = { id: "workshop", kind: "point" } as const;
    model.state.flight!.track = point;
    hearCall(model);
    expect(model.state.flight!.track).toEqual(point);
  });

  it.each(GALAXY_NUMBERS)("calls and waits in Gameplay's words in galaxy %i", (galaxy) => {
    const copy = gameplayDoc("player-copy.md").replace(/\s+/gu, " ");
    expect(copy).toContain(`| ${FRIEND_STORIES[galaxy]!.waiting} |`);
    expect(copy).toContain(FRIEND_STORIES[galaxy]!.call.text);
  });

  it("offers the story, tracks it once accepted and draws its place in reach", () => {
    const model = finished();
    talkAtGrowers(model);
    expect(model.state.dialogue).toMatchObject({
      choices: [
        { id: "accept", label: CLOVERS_SUNFLOWER.accept },
        { id: "skip", label: "Not now" },
      ],
      context: "friend:1:offer",
    });
    model.converse("accept");
    expect(model.state.dialogue?.finished).toBeDefined();
    model.closeInteraction();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.trackedQuest).toBe(QUEST);
    const { place, step } = story(model)!;
    expect(step).toBe(0);
    const growers = model.state.flight!.objects.find(({ id }) => id === "growers")!;
    const distance = worldDistance({ worldSide: GALAXY_SIDE }, growers, place);
    expect(distance).toBeGreaterThanOrEqual(3000 - 1);
    expect(distance).toBeLessThanOrEqual(5000 + 1);
    expect(model.quests.find(({ id }) => id === QUEST)?.line).toMatchObject({
      kind: "friend",
      reward: "100 Stardust",
      text: "Clover's sunflower",
    });
    expect(model.map!.places.find(({ id }) => id === "friend:1:craft")).toMatchObject({
      taskCategory: "story",
      tracked: "story",
      x: place.x,
      y: place.y,
    });
  });

  it("leaves the place its ordinary answer after Not now, and asks again on the next visit", () => {
    const model = finished();
    talkAtGrowers(model);
    model.converse("skip");
    expect(model.state.dialogue).toBeNull();
    expect(story(model)).toBeUndefined();
    model.interact();
    expect(open(model)).not.toBe("friend:1:offer");
    model.state.dialogue = null;
    model.state.flight!.player = { x: model.state.flight!.player.x + 2000, y: 0 };
    model.step(0.01, IDLE);
    talkAtGrowers(model);
    expect(open(model)).toBe("friend:1:offer");
  });

  it("refuses the tow while another task's craft is on the line, beside a held job", () => {
    const model = finished();
    accept(model);
    besideFriendCraft(model);
    const flight = model.state.flight!;
    flight.tow = { ...flight.player };
    model.interact();
    expect(flight.friend?.tow).toBeUndefined();
    expect(model.state.notice).toBe(CONTENT.labels.jobBusy);
    delete flight.tow;
    model.interact();
    expect(flight.friend?.tow).toBeDefined();
    expect(model.towing).toBe(true);
    expect(model.aboard).toEqual({ kind: "towing", name: "Seed pod" });
  });

  it("places one swarm of the galaxy's ordinary size at the pod", () => {
    const model = finished();
    accept(model);
    const flight = model.state.flight!;
    const { x, y } = story(model)!.place;
    flight.player = { x: x + 60, y };
    model.step(0.01, IDLE);
    const pack = flight.objects.filter(({ enemy }) => enemy?.packId === "friend:1:0");
    expect(pack.length).toBeGreaterThanOrEqual(4);
    expect(pack.length).toBeLessThanOrEqual(6);
    expect(new Set(pack.map(({ enemy }) => enemy!.archetype))).toEqual(new Set(["swarm"]));
  });

  it("keeps the tow for Continue and returns the pod when the flight ends", () => {
    const model = finished();
    accept(model);
    const place = { ...story(model)!.place };
    tow(model);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.flight?.friend?.tow).toBeDefined();
    expect(resumed.trackedQuest).toBe(QUEST);
    resumed.returnHome();
    expect(resumed.state.flight).toBeNull();
    expect(story(resumed)).toEqual({ place, step: 0 });
  });

  it("ends on the deliver talk's last page, pays once and leaves the sunflower", () => {
    const model = finished();
    accept(model);
    tow(model);
    towToGrowers(model);
    expect(model.friendScene?.finished).toBe(false);
    const { stardust } = model.state.economy;
    model.interact();
    expect(model.state.dialogue?.context).toBe("friend:1:talk:0");
    expect(model.state.economy.stardust).toBe(stardust);
    model.converse("continue");
    expect(model.state.economy.stardust).toBe(stardust + 100);
    expect(story(model)?.step).toBe(1);
    expect(model.towing).toBe(false);
    expect(model.trackedQuest).toBeNull();
    expect(model.quests.some(({ id }) => id === QUEST)).toBe(false);
    expect(model.friendScene?.finished).toBe(true);
    talkAtGrowers(model);
    expect(open(model) ?? "").not.toMatch(/^friend:/u);
    const saved = JSON.parse(model.save()) as object;
    expect(SAVE_RESTORE.restoreSave(saved)?.progress[1].friendStory?.step).toBe(1);
  });

  it("takes the pod at the growers alone", () => {
    const model = finished();
    accept(model);
    tow(model);
    const place = besideSunflowerPlace(model, "workshop");
    model.state.flight!.friend!.tow = { x: place.x, y: place.y + 200 };
    expect(model.contextAction).not.toBe("deliver");
  });

  it("refuses a malformed story in a save and loads one from before stories", () => {
    const model = finished();
    const saved = JSON.parse(model.save()) as {
      progress: Record<number, Record<string, unknown>>;
    };
    expect(saved.progress[1]).not.toHaveProperty("friendStory");
    expect(SAVE_RESTORE.restoreSave(saved)).not.toBeNull();
    for (const friendStory of [{ place: { x: 0, y: 0 }, step: 2 }, { step: 0 }, null]) {
      const progress = { ...saved.progress, 1: { ...saved.progress[1], friendStory } };
      expect(SAVE_RESTORE.restoreSave({ ...saved, progress })).toBeNull();
    }
  });

  it("starts over after a galaxy reset", () => {
    const model = finished();
    model.state.seenConversations.push(CALL);
    accept(model);
    const reset = resetGalaxy(model.saveDocument(), 700);
    expect(reset.progress[1].friendStory).toBeUndefined();
    expect(reset.seenConversations).not.toContain(CALL);
  });
});
