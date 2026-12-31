import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { FriendStory } from "../data/friendStories/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { phantomFriendRules } from "./friendStories/phantom.ts";
import { GameModel } from "./game/gameModel.ts";

// A story of every shared step kind, whose friend is at a docked place.
vi.mock("../data/friendStories/cartwheel.ts", () => {
  const talk = { lines: [{ speaker: "Mica", text: "Hello." }], party: "Mica", topics: [] };
  const story: FriendStory = {
    accept: "Yes.",
    call: { speaker: "miner", text: "Come and see me." },
    description: "A story at the hub.",
    galaxy: 2,
    offer: talk,
    place: "hub",
    steps: [
      {
        at: { label: "Far ship" },
        carries: "a letter",
        kind: "talk",
        objective: "Talk to the pilot",
        talk,
      },
      {
        at: { id: "hub" },
        craft: "a freighter",
        kind: "tow",
        objective: "Tow the ship to the hub",
        talk,
      },
      { kind: "call", lines: [{ speaker: "miner", text: "Thank you." }] },
    ],
    title: "A test story",
    waiting: "Talk to a friend",
  };
  return { CARTWHEEL_FRIEND_STORY: story };
});

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

function calm(model: GameModel, seconds = 0.01): void {
  const flight = model.state.flight!;
  for (let time = 0; time < seconds; time += 0.05) {
    flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    flight.dangerFor = 0;
    model.step(0.01, IDLE);
  }
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.dangerFor = 0;
}

function dockedAtHub(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  Object.assign(model.state.progress[2], {
    holodisk: true,
    introduced: true,
    known: ["hub"],
    opened: true,
    questComplete: true,
    resolved: true,
    stage: 5,
  });
  model.startGalaxy(2);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const { x, y } = flight.objects.find(({ id }) => id === "hub")!;
  flight.player = { x, y };
  calm(model);
  model.interact();
  expect(model.state.docked).toBe("hub");
  return model;
}

const saves = (model: GameModel) =>
  expect(SAVE_RESTORE.restoreSave(JSON.parse(model.save()))).toEqual(model.state);

describe("the shared steps of friends' stories", () => {
  it("offers a story in a station's Talk tab, once a docking after Not now", () => {
    const model = dockedAtHub();
    const { panel } = model.stationTalk!;
    expect(panel?.context).toBe("friend:2:offer");
    model.chooseStationTalk(panel!, "skip");
    expect(model.stationTalk?.panel?.context).not.toBe("friend:2:offer");
    expect(model.state.progress[2].friendStory).toBeUndefined();
  });

  it("goes from the offer through a talk, a tow to a station and the last call", () => {
    const model = dockedAtHub();
    model.chooseStationTalk(model.stationTalk!.panel!, "accept");
    const story = model.state.progress[2].friendStory!;
    model.undock();
    expect(model.aboard).toEqual({ kind: "carrying", name: "Letter" });
    expect(model.aboardQuestId).toBe("friend:2");
    const flight = model.state.flight!;
    const hub = { ...flight.player };
    flight.player = { x: story.place.x + 40, y: story.place.y };
    calm(model);
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(model.state.dialogue?.context).toBe("friend:2:talk:0");
    model.converse("continue");
    model.closeInteraction();
    expect(story.step).toBe(1);
    expect(model.aboard).toBeNull();

    flight.friend = { count: 2, follower: { ...hub, following: true, velocity: { x: 0, y: 0 } } };
    saves(model);
    model.interact();
    expect(model.aboard).toEqual({ kind: "towing", name: "Freighter" });
    flight.player = { ...hub };
    flight.friend.tow = { x: hub.x + 60, y: hub.y };
    calm(model);
    expect(model.contextAction).toBe("deliver");
    model.interact();
    model.converse("continue");
    model.closeInteraction();
    expect(story.step).toBe(2);
    expect(flight.friend).toEqual({ follower: expect.objectContaining({ following: true }) });
    const row = model.quests.find(({ id }) => id === "friend:2")!.line;
    expect("objectives" in row && row.objectives?.map(({ checked }) => checked)).toEqual([
      true,
      false,
    ]);

    const { stardust } = model.state.economy;
    calm(model, 20);
    expect(model.state.dialogue).toMatchObject({ context: "friend:2:call:2", page: 0 });
    saves(model);
    model.converse("continue");
    expect(story.step).toBe(3);
    expect(model.state.economy.stardust).toBeGreaterThan(stardust);
    expect(flight.friend).toBeUndefined();
  });

  it("waits in Phantom until Archie has flown away", () => {
    const phantom = { broken: [], flagshipKnown: true, freed: [] };
    expect(phantomFriendRules.due?.({ phantom, questComplete: true })).toBe(true);
    expect(
      phantomFriendRules.due?.({
        phantom: { ...phantom, surrenderAftermathDue: true },
        questComplete: true,
      }),
    ).toBe(false);
  });
});
