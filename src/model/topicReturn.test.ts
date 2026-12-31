import { expect, it } from "vitest";

import { ANDROMEDA_CONVERSATIONS } from "../data/andromeda.ts";
import { CONTENT } from "../data/content.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import {
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { friendStoryOver } from "../testing/friendStories.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { useAtSunflowerPlace } from "../testing/sunflowerStory.fixture.ts";
import { topicConversationVisits } from "../testing/topicConversations.ts";
import {
  conversationRead,
  InteractionConversation,
  interactionCopy,
} from "./conversations/interaction/index.ts";
import { GameModel } from "./game/index.ts";

/** Reads the model's open card as the conversation card does, page by page. */
function reader(model: GameModel) {
  const run = new InteractionConversation();
  const sync = () => {
    const { dialogue, flight, progress, selectedGalaxy } = model.state;
    if (dialogue?.text) {
      const context = { galaxy: flight!.galaxy, progress: progress[selectedGalaxy] };
      run.show(
        interactionCopy(context, dialogue),
        dialogue,
        model.dialogueContinues(dialogue),
        conversationRead(context, dialogue.context),
      );
    } else if (!dialogue) {
      run.hide();
    }
  };
  const choose = (id: string) => {
    model.converse(id);
    sync();
  };
  const settle = () => run.commitEnd(() => choose("continue"));
  sync();
  return {
    choose: (id: string) => {
      run.choose(id, () => choose(id));
      settle();
    },
    /** Reads from the topic list's story option until the pages stop at a choice or the list. */
    readStory(): string[] {
      const lines: string[] = [];
      run.topicExitAction()();
      for (let page = 0; page < 20 && run.line && !run.topicExitLabel; page++) {
        settle();
        lines.push(run.line.text);
        if (run.nextAction === "page") {
          run.advance();
        } else if (run.nextAction === "continue" && model.state.dialogue?.text) {
          run.choose("continue", () => choose("continue"));
        } else {
          break;
        }
      }
      return lines;
    },
    run,
    sync,
  };
}

function launch(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, galaxy];
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  return model;
}

it("returns every listed conversation to its own list with the story option read once", () => {
  for (const { context, panel } of topicConversationVisits()) {
    const galaxy = typeof context === "number" ? context : context.galaxy;
    const model = launch(galaxy as GalaxyNumber);
    const { progress } = typeof context === "number" ? { progress: {} } : context;
    Object.assign(model.state.progress[galaxy as GalaxyNumber], structuredClone(progress));
    model.state.dialogue = { ...structuredClone(panel), text: "Shown" };
    const { readStory, run } = reader(model);
    const label = run.topicExitLabel;
    readStory();
    if (model.state.dialogue?.finished) {
      expect(run.topicExitLabel, panel.context).toBe(label);
      expect(run.completedTopicExit, panel.context).toBe(true);
      const settled = JSON.stringify(model.state.progress);
      expect(readStory().length, panel.context).toBeGreaterThan(0);
      expect(run.topicExitLabel, panel.context).toBe(label);
      expect(JSON.stringify(model.state.progress), panel.context).toBe(settled);
    } else {
      // These go on into a scene, or into a conversation with its own list.
      expect(["deliveryComplete", "holodiskHandover", "needle.arrival", "reunion"]).toContain(
        panel.context,
      );
    }
    model.closeInteraction();
  }
});

it("ends the spare parts on Astra's line and passes over the answered route", () => {
  const model = launch(1);
  for (const id of ["growers", "workshop", "salvagers"]) {
    useAtSunflowerPlace(model, id);
  }
  const { choose, readStory, run } = reader(model);
  const pages = readStory();
  expect(pages.at(-1)).toBe("Which way will you fly?");
  choose("viaGrowers");
  const end = "Spare parts aboard. Back to the workshop!";
  expect([run.line, run.forwardLabel]).toMatchObject([{ speaker: "Astra", text: end }, "done"]);
  expect(model.state.progress[1].sunflowerViaGrowers).toBe(true);

  // A save keeps the outcome and not the read conversation.
  expect(relaunch(CONTENT, model.save()).state).toMatchObject({ dialogue: null });
  run.advance();
  expect(readStory()).toEqual([...pages.slice(0, -1), end]);
  model.closeInteraction();
  expect(model.state.dialogue).toBeNull();
  expect(model.reopenInteraction()).toBe(false);
  expect(model.state.progress[1].sunflowerViaGrowers).toBe(true);
});

it("moves from Loom's welcome to the practice list and returns there after the learning choice", () => {
  const model = launch(4);
  model.state.dialogue = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "needle.arrival",
    text: "Welcome",
    title: "Elder Loom",
  };
  const { choose, readStory, run } = reader(model);
  readStory();
  expect(run.topicExitLabel).toBe("Ask for a shorter course");
  expect(readStory().at(-1)).toBe("How would you like to practice?");
  choose("show");
  expect([run.topicExitLabel, run.completedTopicExit]).toEqual(["Ask for a shorter course", true]);
  expect(model.state.progress[4].needle).toMatchObject({ approach: "show", briefed: true });
  expect(readStory().at(-1)).toBe("Okay. Two gates. I can take my time.");
  for (let page = 0; page < 9 && run.hasPrevious; page++) {
    run.previous();
  }
  expect([run.topicExitLabel, run.completedTopicExit]).toEqual(["Ask about the disk", true]);
});

it("returns from the holodisk scene to the handover, whose reread only remembers", () => {
  const model = launch(1);
  Object.assign(model.state.progress[1], { introduced: true, questItem: "parts", stage: 3 });
  model.state.rivetGift = true;
  useAtSunflowerPlace(model, "workshop");
  const { choose, readStory, run, sync } = reader(model);
  expect(run.topicExitLabel).toBe("Discuss the repairs");
  readStory();
  choose("continue");
  expect(run.topicExitLabel).toBe("Ask Astra about the holodisk");
  expect(readStory().at(-1)).toBe("Take it. And thank you.");
  expect(model.screen).toBe("story");
  for (let page = 0; page < 5 && model.screen === "story"; page++) {
    model.storyNext();
  }
  sync();
  expect([run.topicExitLabel, run.completedTopicExit]).toEqual([
    "Ask Astra about the holodisk",
    true,
  ]);
  expect(readStory().at(-1)).toBe(CONTENT.premise.holodisk.memories[0]);
  expect(model.screen).toBe("space");

  // Previous leads back to the delivery's list, whose story option leads here again.
  for (let page = 0; page < 9 && run.hasPrevious; page++) {
    run.previous();
  }
  expect([run.topicExitLabel, run.completedTopicExit]).toEqual(["Discuss the repairs", true]);
  run.skip();
  expect(run.topicExitLabel).toBe("Ask Astra about the holodisk");
});

it("lists the beacon repair's topics after the repair commits, and rereads it without effect", () => {
  const model = launch(5);
  const progress = model.state.progress[5];
  Object.assign(progress, { introduced: true, questItem: "beaconParts", stage: 5 });
  const flight = model.state.flight!;
  const { x, y } = flight.objects.find(({ id }) => id === "darkBeacon")!;
  Object.assign(flight.player, { x, y });
  model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
  model.interact();
  expect(progress).toMatchObject({ holodisk: true, questItem: null, stage: 6 });
  const { choose, readStory, run } = reader(model);
  expect(run.topics.map(({ label }) => label)).toEqual([
    "Who needs the beacon?",
    "What was damaged?",
  ]);
  expect([run.topicExitLabel, run.completedTopicExit]).toEqual(["Give Pip the parts", false]);
  const pages = readStory();
  expect(pages).toEqual(ANDROMEDA_CONVERSATIONS.repaired.lines.slice(1).map(({ text }) => text));
  choose("continue");
  expect(run.topicExitLabel).toBe("Tell Pip about the disk");

  const settled = JSON.stringify([progress, model.state.economy]);
  run.previous();
  while (!run.topicExitLabel) {
    run.previous();
  }
  expect([run.topicExitLabel, run.completedTopicExit]).toEqual(["Give Pip the parts", true]);
  expect(readStory()).toEqual(pages);
  choose("continue");
  expect(run.topicExitLabel).toBe("Tell Pip about the disk");
  expect(JSON.stringify([progress, model.state.economy])).toBe(settled);
});

it("keeps a finished Talk and its checkmarks at its station until the quest is home or Restart", () => {
  const model = launch(2);
  const hub = visitCartwheelHubFixture(CONTENT, model);
  completeCartwheelHubIntroductionFixture(model);
  expect(model.stationTalk).toBeNull();
  expect(model.useTarget?.action).not.toBe("talk");
  // Quartz's kept welcome shows again once the hub wants no more ore.
  Object.assign(model.state.progress[2], {
    ...friendStoryOver(2),
    holodisk: true,
    questComplete: true,
  });
  model.interact();
  const kept = model.stationTalk!.panel!;
  expect(kept).toMatchObject({ choices: [], context: "hub", finished: {} });
  model.chooseStationTalk(kept, "continue");
  model.keepRead(kept.context, { topics: ["ore-for-shields"] });
  expect(model.stationTalk?.panel).toBe(kept);
  model.undock();

  const saved = model.saveDocument();
  const resumed = relaunch(CONTENT, saved);
  resumed.interact();
  expect(resumed.stationTalk?.panel).toEqual(kept);
  expect(resumed.state.progress[2].conversations).toMatchObject({
    hub: { topics: ["ore-for-shields"] },
  });
  const progress = { ...saved.progress[2] };
  delete progress.talks;
  expect(restoreSave({ ...saved, progress: { ...saved.progress, 2: progress } })).not.toBeNull();
  for (const talk of [
    { context: "miner", read: [] },
    { context: "hub", read: [1] },
  ]) {
    const talks = { [hub.id]: talk };
    const bad = { ...saved.progress, 2: { ...progress, talks } };
    expect(restoreSave({ ...saved, progress: bad } as unknown)).toBeNull();
  }

  // An earlier save keeps the read topics with the talk.
  const earlier = { ...progress };
  delete earlier.conversations;
  const old = { ...earlier, talks: { [hub.id]: { context: "hub", read: ["ore-for-shields"] } } };
  const moved = restoreSave({ ...saved, progress: { ...saved.progress, 2: old } } as unknown)!;
  expect(moved.progress[2]).toMatchObject({
    conversations: { hub: { topics: ["ore-for-shields"] } },
    talks: { [hub.id]: { context: "hub" } },
  });

  // The holodisk is home: a save that still holds the talk opens on the keeper's welcome.
  expect(resumed.nextStep).toBe("Head home");
  const home = { ...saved.progress[2], resolved: true };
  const finished = relaunch(CONTENT, { ...saved, progress: { ...saved.progress, 2: home } });
  finished.interact();
  expect(finished.state.docked).toBe(hub.id);
  expect(finished.state.progress[2].talks).toBeDefined();
  expect(finished.stationTalk).toEqual({ panel: null, stationId: hub.id });
  expect(finished.nextStep).toBeUndefined();

  resumed.backToTitle();
  resumed.restart();
  expect(resumed.state.progress[2].talks).toBeUndefined();
  expect(resumed.state.progress[2].conversations).toBeUndefined();
});

it("checks Marlo's call for help under its later context, and Loom's list beside its choice", () => {
  const marlo = launch(3);
  const progress = marlo.state.progress[3];
  marlo.keepRead("whale", { story: true });
  expect(conversationRead({ galaxy: 3, progress }, "trapped")).toEqual({ story: true, topics: [] });

  const loom = launch(4);
  const { flight } = loom.state;
  Object.assign(loom.state.progress[4].needle!, { approach: "show", briefed: true, met: true });
  const { x, y } =
    flight!.objects.find(({ id }) => id === "elderLoom") ?? flight!.world.notables.elderLoom!;
  Object.assign(flight!.player, { x, y });
  loom.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
  loom.interact();
  expect(loom.state.dialogue).toMatchObject({
    choices: [{ id: "continue" }, { id: "changeApproach" }],
    context: "needle.practice",
  });
  expect(reader(loom).run.completedTopicExit).toBe(true);
});
