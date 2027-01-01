import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { HUB_ORE_LINES } from "../data/conversations.ts";
import type { GameContent } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  beatCarrierFixture,
  completeCartwheelHubIntroductionFixture,
  giveHubOreFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { InteractionConversation, interactionCopy } from "./conversations/interaction/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { fill } from "./shop.ts";
import type { DialogueState, GalaxyProgress } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** Ada docked at the hub, its welcome read on an earlier visit. */
function atHub(
  cargo: number,
  progress: Partial<GalaxyProgress> = {},
  content: GameContent = CONTENT,
) {
  const model = new GameModel(content, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.startGalaxy(2);
  visitCartwheelHubFixture(content, model);
  completeCartwheelHubIntroductionFixture(model);
  const flight = model.state.flight!;
  Object.assign(model.state.progress[2], progress);
  flight.cargo = cargo;
  model.interact();
  expect(model.state.docked).toBe("hub");
  return { flight, model, progress: model.state.progress[2] };
}

const shown = (model: GameModel) => {
  const panel = model.stationTalk!.panel!;
  return [panel.text, ...panel.choices.map(({ label }) => label)];
};

describe("Quartz's talk about ore", () => {
  it.each([
    [0, 0, [fill(HUB_ORE_LINES.none, { left: 150 })]],
    [0, 75, [fill(HUB_ORE_LINES.none, { left: 75 })]],
    [300, 0, [HUB_ORE_LINES.carrying, "Give 200 ore"]],
    [300, 190, [HUB_ORE_LINES.carrying, "Give 10 ore"]],
    [300, 200, [HUB_ORE_LINES.enough]],
    [300, 700, [HUB_ORE_LINES.enough]],
  ])("with %i ore aboard and %i given", (cargo, deposited, expected) => {
    const { model } = atHub(cargo, { deposited, stage: 2 });
    expect(shown(model)).toEqual(expected);
  });

  it("names the current difficulty's recharge delay", () => {
    const { model } = atHub(0);
    const answer = () => {
      const copy = interactionCopy(2, model.stationTalk!.panel!);
      return copy.topics.find(({ id }) => id === "recharge-timing")!.lines[0]!.text;
    };
    for (const [difficulty, delay] of [
      ["easy", "Five"],
      ["normal", "Ten"],
      ["hard", "Fifteen"],
    ] as const) {
      model.setDifficulty(difficulty);
      expect(answer()).toBe(
        `${delay} seconds after our last hit. Save ore to get past twenty percent.`,
      );
    }
  });

  it("answers with the total, keeps the rest aboard and Ada docked", () => {
    const { flight, model, progress } = atHub(45);
    giveHubOreFixture(model);
    expect(shown(model)).toEqual([fill(HUB_ORE_LINES.more, { goal: 100, total: 45 })]);
    flight.cargo = 260;
    expect(shown(model)).toEqual([HUB_ORE_LINES.carrying, "Give 155 ore"]);
    giveHubOreFixture(model);
    expect(shown(model)).toEqual([fill(HUB_ORE_LINES.reached, { total: 200 })]);
    expect([flight.cargo, progress.deposited]).toEqual([105, 200]);
    expect(model.state.docked).toBe("hub");
    model.closeStationTalk();
    expect(shown(model)).toEqual([HUB_ORE_LINES.enough]);
  });

  it("starts a reached milestone's scene once Ada undocks", () => {
    const { flight, model } = atHub(100);
    giveHubOreFixture(model);
    const { at } = flight.storyScene!;
    model.step(5, idle);
    expect([flight.time, flight.storyScene?.lineDue]).toEqual([at, true]);
    model.undock();
    model.step(0.05, idle);
    expect(flight.time).toBeGreaterThan(at);
    expect(flight.storyScene).toMatchObject({ at, id: "blocked", lineDue: true });
  });

  it("never gives ore by Skip, Next or a stale or generic choice", () => {
    const { flight, model } = atHub(45);
    const panel = model.stationTalk!.panel!;
    const run = new InteractionConversation();
    run.show(interactionCopy(2, panel), panel);
    const apply = () => model.chooseStationTalk(panel, "giveOre");
    run.skip(apply);
    run.topicAction("keep-ore")();
    run.skip(apply);
    run.topicAction("keep-ore")();
    run.advance();
    run.commitEnd(apply);
    expect(run.choices.map(({ id }) => id)).toEqual(["giveOre"]);
    model.chooseStationTalk(panel, "continue");
    expect(flight.cargo).toBe(45);
    model.chooseStationTalk(panel, "giveOre");
    flight.cargo = 45;
    model.chooseStationTalk(panel, "giveOre");
    expect(flight.cargo).toBe(45);
  });

  it("says no ore line and shows no minus when Ada leaves with her ore", () => {
    const { model } = atHub(45);
    model.undock();
    expect(model.visitCost?.ore ?? 0).toBe(0);
    const heard = new Set<string>();
    for (let time = 0; time < 14; time += 0.05) {
      model.step(0.05, idle);
      if (model.conversation?.quest) {
        heard.add(model.conversation.text);
      }
    }
    expect([...heard].filter((line) => line.startsWith("We gave the hub"))).toEqual([]);
  });
});

describe("a save from the earlier goals of 60, 100 and 140 ore", () => {
  const EARLIER = {
    ...CONTENT,
    tuning: { ...CONTENT.tuning, miningMilestones: [60, 100, 140] as const },
  };

  it.each([
    [60, 60],
    [99, 99],
    [100, 150],
    [140, 150],
  ])("keeps the story step of %i ore given, as %i", (given, kept) => {
    const { model } = atHub(given, {}, EARLIER);
    giveHubOreFixture(model);
    model.undock();
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.progress[2]).toMatchObject({ deposited: kept, stage: 2 });
    expect(loaded.state.flight!.storyScene).toMatchObject({ id: "blocked", lineDue: true });
    expect(loaded.state.flight!.objects.some(({ id }) => id === "miner")).toBe(given >= 100);
  });

  it("does not hand a save under today's goals its second one", () => {
    const { model } = atHub(120);
    giveHubOreFixture(model);
    model.undock();
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.progress[2]).toMatchObject({ deposited: 120, stage: 2 });
  });
});

describe("a return to Cartwheel between the ore goals", () => {
  it.each([
    [120, false],
    [150, true],
  ])("with %i ore given keeps the count and shows Mica: %s", (deposited, shown) => {
    const { model } = atHub(0, { deposited, stage: 2 });
    model.undock();
    model.state.flight!.dangerFor = 0;
    model.openGalaxyMap();
    model.leaveCockpit();
    expect(model.state.mode).not.toBe("space");
    const loaded = relaunch(CONTENT, model.save());
    loaded.startGalaxy(2);
    loaded.step(0.05, idle);
    expect(loaded.state.progress[2]).toMatchObject({ deposited, stage: 2 });
    expect(loaded.state.flight!.objects.some(({ id }) => id === "miner")).toBe(shown);
  });
});

it("advances through Mica, Opal and the approach with 700 ore already given", () => {
  const { flight, model, progress } = atHub(20, { deposited: 700, stage: 2 });
  model.undock();
  const loaded = relaunch(CONTENT, model.save());
  const live = loaded.state.flight!;
  for (const [id, stage] of [
    ["miner", 3],
    ["visitors", 4],
  ] as const) {
    live.freshDistance =
      CONTENT.tuning.introFreshDistance + 4 * CONTENT.tuning.encounterFreshDistance;
    loaded.step(0.001, idle);
    const place = live.objects.find((object) => object.id === id)!;
    live.player = { x: place.x, y: place.y };
    loaded.step(0.001, idle);
    live.dangerFor = 0;
    loaded.interact();
    expect(loaded.state.dialogue?.context).toBe(id);
    expect(loaded.state.progress[2].stage).toBe(stage);
    loaded.choose("continue");
    if (id === "miner") {
      beatCarrierFixture(CONTENT, loaded);
    }
  }
  loaded.step(0.05, idle);
  expect(loaded.state.progress[2]).toMatchObject({
    deposited: 700,
    questComplete: true,
    stage: 5,
  });
  expect(live.storyScene).toMatchObject({ approach: { phase: "meet" }, id: "docking" });
  expect([live.cargo, flight.cargo, progress.deposited]).toEqual([20, 20, 700]);
});

it.each(["open", "docked", "suspended"] as const)(
  "loads a save with the earlier ore conversation %s, crediting nothing",
  (presentation) => {
    const { model, progress } = atHub(0, { deposited: 5 });
    const deposit: DialogueState = {
      choices: [{ id: "continue", label: "Continue" }],
      context: "deposit",
      text: "We've deposited the ore at the hub. Even a small load counts.",
      title: "Astra",
    };
    if (presentation !== "docked") {
      model.undock();
    }
    const saved = model.saveDocument();
    const loaded = relaunch(
      CONTENT,
      presentation === "suspended"
        ? { ...saved, pendingInteraction: { dialogue: deposit, galaxy: 2, place: "hub" } }
        : { ...saved, dialogue: deposit },
    );
    expect(loaded.state.progress[2].deposited).toBe(progress.deposited);
    expect(loaded.state.dialogue).toBeNull();
    if (presentation !== "docked") {
      expect(loaded.contextAction).toBe("dock");
      loaded.interact();
    }
    expect(loaded.state.docked).toBe("hub");
    expect(shown(loaded)).toEqual([fill(HUB_ORE_LINES.none, { left: 95 })]);
  },
);
