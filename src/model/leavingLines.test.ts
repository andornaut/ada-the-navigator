import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SUNFLOWER_APPROACH_COPY } from "../data/conversations.ts";
import { LEAVING_LINES, LEAVING_STORY_LINES, LEAVING_TUNING } from "../data/leavingLines.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  activateCartwheelHubFixture,
  giveHubOreFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { supportEntropy } from "../testing/launch.ts";
import { readCards, useAtSunflowerPlace } from "../testing/sunflowerStory.fixture.ts";
import { GameModel } from "./game/gameModel.ts";
import { beginVisit, leavingLines, visitCost } from "./game/leavingLines.ts";
import { fill } from "./shop.ts";
import type { HeldJob } from "./types.ts";

const STEP = 0.05;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const [firstGoal] = CONTENT.tuning.miningMilestones;

/** The task lines heard over some seconds of flight, in order. */
function heard(model: GameModel, seconds = 14): string[] {
  const lines: string[] = [];
  for (let time = 0; time < seconds; time += STEP) {
    model.step(STEP, idle);
    const line = model.conversation;
    if (line?.quest && lines.at(-1) !== line.text) {
      lines.push(line.text);
    }
  }
  return lines;
}

/** Ada docked at the hub with its introduction read, all in one visit. */
function atHub() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [1, 3, 4, 5, 2];
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  visitCartwheelHubFixture(CONTENT, model);
  const flight = model.state.flight!;
  flight.dangerFor = 0;
  model.interact();
  model.chooseStationTalk(model.stationTalk!.panel!, "continue");
  const deposit = (ore: number) => {
    flight.cargo = ore;
    giveHubOreFixture(model);
  };
  return { deposit, flight, model };
}

describe("leaving lines", () => {
  it("says the story line, then the visit's summed ore, and holds the cost until flight resumes", () => {
    const { deposit, flight, model } = atHub();
    deposit(20);
    deposit(15);
    model.undock();
    expect(model.visitCost).toMatchObject({ ore: 35, settled: false, stardust: 0 });
    const resumed = flight.time;
    model.step(STEP, idle);
    expect(model.visitCost).toMatchObject({ ore: 35, settled: true, stardust: 0 });
    while (model.conversation?.text !== LEAVING_STORY_LINES[2]!.begun!.text) {
      expect(flight.time - resumed).toBeLessThan(LEAVING_TUNING.delaySeconds + 2 * STEP);
      model.step(STEP, idle);
    }
    expect(flight.time - resumed).toBeGreaterThanOrEqual(LEAVING_TUNING.delaySeconds - 1e-6);
    expect(model.conversation).toMatchObject({ quest: { category: "story" }, speaker: "ada" });
    // It sends Ada to any ore field, so it marks none.
    expect(model.conversation).not.toHaveProperty("place");
    expect(heard(model)).toEqual([
      LEAVING_STORY_LINES[2]!.begun!.text,
      fill(LEAVING_LINES.oreMore.text, { amount: 35, left: firstGoal - 35 }),
    ]);
  });

  it("says a repeated deposit each time, and enough at an ore goal", () => {
    const { deposit, model } = atHub();
    model.undock();
    heard(model);
    model.state.flight!.dangerFor = 0;
    model.interact();
    deposit(firstGoal);
    model.undock();
    expect(heard(model)).toContain(fill(LEAVING_LINES.oreEnough.text, { amount: firstGoal }));
  });

  it("skips a line whose step has passed before it shows", () => {
    const { deposit, model } = atHub();
    deposit(20);
    model.undock();
    model.step(STEP, idle);
    model.state.progress[2].deposited = firstGoal;
    model.state.progress[2].stage = 2;
    expect(heard(model).filter((line) => /ore/u.test(line))).toEqual([]);
  });

  it.each([
    ["continue", []],
    ["viaGrowers", [SUNFLOWER_APPROACH_COPY.growersGuidance]],
  ] as const)("replaces the instruction of the step after the %s route", (route, after) => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.rivetGift = true;
    model.startGalaxy(1);
    useAtSunflowerPlace(model, "growers");
    readCards(model);
    useAtSunflowerPlace(model, "workshop");
    readCards(model);
    useAtSunflowerPlace(model, "salvagers");
    model.choose(route);
    expect(heard(model)).toEqual([LEAVING_STORY_LINES[1]!.stages![3]!.text, ...after]);
  });

  it("caps a visit at two lines, the story's first, and names a job taken or dropped", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2];
    model.state.progress[2].opened = true;
    model.startGalaxy(2);
    activateCartwheelHubFixture(CONTENT, model);
    const { flight, state } = { flight: model.state.flight!, state: model.state };
    const context = {
      nextStep: () => undefined,
      oreGoals: CONTENT.tuning.miningMilestones,
      route: () => undefined,
      state,
      storyStep: () => "",
      taskTitle: () => "Deliver mail",
    };
    const said = (visit: ReturnType<typeof beginVisit>) =>
      leavingLines(context, visit).map(({ line }) => line.text);
    const job: HeldJob = {
      id: "job",
      item: "mail",
      kind: "job",
      reward: 1,
      rewardIsFinal: true,
      station: "hub",
      target: { id: "hub", x: 0, y: 0 },
      type: "delivery",
    };
    const taken = fill(LEAVING_LINES.jobAccepted.text, { title: "Deliver mail" });
    const gave = fill(LEAVING_LINES.oreMore.text, { amount: 5, left: firstGoal - 5 });

    const story = beginVisit(1, state, flight);
    state.progress[2].introduced = true;
    state.progress[2].stage = 1;
    state.progress[2].deposited = 5;
    state.tasks[2] = job;
    expect(said(story)).toEqual([LEAVING_STORY_LINES[2]!.begun!.text, gave]);

    const accept = beginVisit(2, { ...state, tasks: {} }, flight);
    expect(said(accept)).toEqual([taken]);

    const drop = beginVisit(3, state, flight);
    delete state.tasks[2];
    state.jobs.boards[2] = {};
    expect(said(drop)).toEqual([]);
    state.jobs.boards[2] = { hub: [job] };
    expect(said(drop)).toEqual([LEAVING_LINES.jobDropped.text]);
    state.jobs.boards[2] = {};
    drop.droppedActivity = true;
    expect(said(drop)).toEqual([LEAVING_LINES.jobDroppedNoBoard.text]);

    const donation = beginVisit(4, state, flight);
    state.progress[2].donated = { hubRepairs: 40 };
    expect(visitCost(state, donation, true)).toMatchObject({ ore: 0, stardust: 40 });
    expect(said(donation)).toEqual([]);

    const opal = beginVisit(6, state, flight);
    state.progress[2].stage = 4;
    expect(said(opal)[0]).toBe(LEAVING_STORY_LINES[2]!.captain![4]!.text);
    state.progress[2].captainReleased = true;
    expect(said(opal)[0]).toBe(LEAVING_STORY_LINES[2]!.stages![4]!.text);

    const contract = beginVisit(5, state, flight);
    contract.shipped = 30;
    expect(said(contract)).toEqual([fill(LEAVING_LINES.contract.text, { amount: 30 })]);
  });
});
