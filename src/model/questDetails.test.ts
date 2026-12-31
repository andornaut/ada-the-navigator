import { describe, expect, it, vi } from "vitest";

import {
  MINING_CONTRACT_REWARD,
  MINING_CONTRACT_SHIPMENT,
  SUPPLY_ITEMS,
} from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { huntsShip, JOB_REWARDS, STATION_JOB_TYPES } from "../data/jobs.ts";
import type { LabelKey } from "../data/labels.ts";
import type { GalaxyNumber, GameContent } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { activityDeliveryItem } from "./activities.ts";
import { activateRequiredRoute, ensureDestination } from "./flight/index.ts";
import { layoutContext } from "./galaxyGeography.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkLabel, landmarkSites } from "./landmarks.ts";
import { newProgress } from "./progress.ts";
import { type QuestDetailContext, questDetails, type QuestDetailSnapshot } from "./questDetails.ts";
import type { FlightState, HeldJob, OptionalTask } from "./types.ts";

/** Test support: admit the saved required encounter, then disable its actual noncombat-fixture guard. */
function disableStoryGuard(content: GameContent, flight: FlightState, id: string): void {
  const encounter = activateRequiredRoute(content, id, flight);
  if (encounter.status === "resolved") {
    return;
  }
  if (encounter.status !== "created" && encounter.status !== "existing") {
    throw new Error(`Expected the saved required guard for ${id}, got ${encounter.status}`);
  }
  const guard = encounter.guard;
  if (guard.routeId !== id || guard.enemy?.archetype !== "frigate") {
    throw new Error(`Expected the actual required frigate for ${id}`);
  }
  guard.enemy.disabled = true;
}

// Synthetic templates exercise approved keys and token substitution without duplicating copy.
const templates: Readonly<Record<string, string>> = {
  questBountyDetail: "bounty-detail",
  questCollect: "collect:{item}",
  questDeliver: "deliver:{item}",
  questDeliveryDetail: "{item}|{place}",
  questProgress: "{current}/{required}",
  questRescueDetail: "{craft}",
  questSearchDetail: "{item}",
  questSupplyDetail: "{item}|{source}|{destination}",
  questSurveyDetail: "{landmark}",
};
const label = (key: LabelKey) => templates[key] ?? CONTENT.labels[key];
const context = (galaxy: GalaxyNumber = 1): QuestDetailContext => ({
  galaxy,
  jobText: () => ({ detail: "board-detail", title: "board-title" }),
  label,
  miningMilestones: CONTENT.tuning.miningMilestones,
  nextGalaxyLocked: false,
  openingClue: CONTENT.chapters[galaxy]!.openingClue,
  placeLabel: (id) => `known:${id}`,
});
function flight() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  return model;
}
function snapshot(model: GameModel, task?: OptionalTask): QuestDetailSnapshot {
  const galaxy = model.state.flight!.galaxy;
  return {
    flight: model.state.flight!,
    objectiveIndex: CONTENT.chapters[galaxy]!.objectives.indexOf(model.objective),
    progress: model.state.progress[galaxy],
    ...(task ? { task } : {}),
  };
}
function talk(model: GameModel, id: string) {
  const f = model.state.flight!;
  ensureDestination(CONTENT, id, f);
  const at = f.objects.find((object) => object.id === id)!;
  f.player = { x: at.x, y: at.y };
  model.state.progress[1].known.push(id);
  model.state.dialogue = null;
  disableStoryGuard(CONTENT, f, id);
  model.interact();
  expect(model.state.dialogue).not.toBeNull();
  expect(model.state.dialogue).not.toBeNull();
  model.choose("continue");
}
function job(type: HeldJob["type"]): HeldJob {
  return {
    id: "held",
    item: "seeds",
    kind: "job",
    reward: JOB_REWARDS[1]![type === "delivery" ? "deliveryShort" : type]![0],
    rewardIsFinal: true,
    station: "station:issuer",
    target: { id: "station:receiver", x: 6000, y: 7000 },
    type,
  };
}

describe("story quest facts", () => {
  it("follows real exchange transitions and lost-cargo collection, with no currency outcome", () => {
    const model = flight();
    const p = model.state.progress[1];
    Object.assign(p, { captainReleased: true, introduced: true, questItem: null, stage: 1 });
    for (const [source, destination, item, detail, noun] of [
      ["growers", "workshop", "food", "questFoodDetail", "food"],
      ["workshop", "salvagers", "toolkit", "questToolkitDetail", "tool kit"],
      ["salvagers", "workshop", "parts", "questSparePartsDetail", "parts"],
    ] as const) {
      const collecting = questDetails(context(), snapshot(model)).storyDetails!;
      expect(collecting.nextStep).toMatch(/^collect:/u);
      expect(collecting.description).toBe(label(detail));
      const start = collecting.description!.lastIndexOf(noun);
      expect(collecting.inlineDescription).toEqual({
        icons: [{ end: start + noun.length, icon: "cargo", start }],
        text: collecting.description,
      });
      const unrelated = questDetails(
        { ...context(), label: (key) => (key === detail ? `Here is some ${noun}.` : label(key)) },
        snapshot(model),
      ).storyDetails!;
      expect(unrelated.inlineDescription).toBeUndefined();
      expect(collecting.progress).toBe("0/1");
      expect(collecting).not.toHaveProperty("reward");
      expect(collecting).not.toHaveProperty("outcome");
      talk(model, source);
      expect(p.questItem).toBe(item);
      const delivering = questDetails(context(), snapshot(model)).storyDetails!;
      expect(delivering.nextStep).toMatch(/^deliver:/u);
      expect(delivering.progress).toBe("1/1");
      expect(delivering.source).toBe(source);
      expect(delivering.destination).toBe(p.known.includes(destination) ? destination : null);
      // Shield depletion or dropping cargo does not change the exchange stage.
      p.questItem = null;
      expect(questDetails(context(), snapshot(model)).storyDetails?.nextStep).toMatch(/^collect:/u);
      p.questItem = item;
      talk(model, destination);
      // The next exchange is already carrying its newly issued cargo.
      if (p.stage < 4) {
        p.questItem = null;
      }
    }
    expect(p.questComplete).toBe(true);
    expect(questDetails(context(), snapshot(model)).storyDetails?.objectives).toEqual(
      ["food", "tool kit", "spare parts"].map((item) => ({
        checked: true,
        itemKind: "carrying",
        label: `deliver:the ${item}`,
      })),
    );
  });

  it("describes every galaxy's Explore the galaxy step by its opening clue, with no route", () => {
    const model = flight();
    expect(model.objective).toBe("Explore the galaxy");
    expect(questDetails(context(), snapshot(model)).storyDetails).toEqual({
      description: CONTENT.chapters[1]!.openingClue,
    });
    for (const galaxy of GALAXY_NUMBERS) {
      expect(CONTENT.chapters[galaxy]!.objectives[0]).toBe("Explore the galaxy");
      const details = questDetails(context(galaxy), {
        flight: { cargo: 0 },
        objectiveIndex: 0,
        progress: newProgress(),
      }).storyDetails;
      expect(details).toEqual({ description: CONTENT.chapters[galaxy]!.openingClue });
    }
  });

  it("describes every galaxy's return home once the holodisk is aboard", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const { objectives } = CONTENT.chapters[galaxy]!;
      expect(objectives.at(-1)).toBe("Go home to Earth when ready");
      const details = (holodisk: boolean, nextGalaxyLocked = false) =>
        questDetails(
          { ...context(galaxy), nextGalaxyLocked },
          {
            flight: { cargo: 0 },
            objectiveIndex: objectives.length - 1,
            progress: { ...newProgress(), holodisk, introduced: true, questComplete: true },
          },
        ).storyDetails;
      expect(details(true)).toMatchObject({ description: CONTENT.labels.questHomeDetail });
      expect(details(true, true)).toMatchObject({
        description: CONTENT.labels.questHomeUnlockDetail,
      });
      expect(details(true)).not.toHaveProperty("destination");
      expect(details(false) ?? {}).not.toHaveProperty("description");
    }
  });

  it("describes the Mining Hub's carrier and regulars steps and not the approach after it", () => {
    const objectives = CONTENT.chapters[2]!.objectives;
    const regulars = objectives.indexOf("Ask the regulars to approach together");
    const progress = { ...newProgress(), introduced: true, stage: 3 };
    const details = (objectiveIndex: number) =>
      questDetails(context(2), { flight: { cargo: 0 }, objectiveIndex, progress }).storyDetails;
    expect(details(regulars)).toEqual({ description: CONTENT.labels.questRegularsDetail });
    expect(details(regulars + 1)).toBeUndefined();
    expect(details(objectives.indexOf("Beat the Outrigger Carrier"))).toEqual({
      description: CONTENT.labels.questCarrierDetail,
    });
  });

  it("describes Sunflower's Hammer step", () => {
    const progress = { ...newProgress(), introduced: true, stage: 3 };
    expect(
      questDetails(context(), {
        flight: { cargo: 0 },
        objectiveIndex: CONTENT.chapters[1]!.objectives.indexOf("Beat Hammer"),
        progress,
      }).storyDetails,
    ).toEqual({ description: CONTENT.labels.questHammerDetail });
  });

  it("does not add unapproved details after resolution or in other chapters", () => {
    const state = { ...snapshot(flight()), objectiveIndex: 1 };
    const progress = { ...state.progress, introduced: true, resolved: true, stage: 1 };
    expect(questDetails(context(), { ...state, progress })).not.toHaveProperty("storyDetails");
    expect(questDetails(context(), { ...state, objectiveIndex: 0, progress })).not.toHaveProperty(
      "storyDetails",
    );
    expect(
      questDetails(context(3), { ...state, progress: { ...progress, resolved: false } }),
    ).not.toHaveProperty("storyDetails");
  });

  it("derives mining targets from supplied tuning and uses actual deposits and carried cargo", () => {
    const state = snapshot(flight());
    const milestones = CONTENT.tuning.miningMilestones.map((value) => value * 2);
    for (const [stage, index, objectiveIndex] of [
      [1, 0, 1],
      [2, 1, 2],
      [4, 2, 5],
    ] as const) {
      const progress = {
        ...state.progress,
        deposited: milestones[index]! - 3,
        introduced: true,
        stage,
      };
      const view = questDetails(
        { ...context(2), miningMilestones: milestones },
        { ...state, objectiveIndex, progress },
      );
      expect(view.storyDetails?.progress).toBe(`${progress.deposited}/${milestones[index]}`);
      expect(view.storyDetails?.nextStep).toBe("collect:ore");
      expect(
        questDetails(context(2), {
          ...state,
          flight: { cargo: 7 },
          objectiveIndex,
          progress,
        }).storyDetails?.nextStep,
      ).toBe("deliver:7 ore");
      expect(view.storyDetails).not.toHaveProperty("reward");
    }
  });
});

describe("accepted optional task facts", () => {
  for (const type of STATION_JOB_TYPES) {
    it(`shows canonical ${type} tokens and the accepted reward without inventing collection`, () => {
      const model = flight();
      const task = job(type);
      if (type === "survey") {
        task.target = landmarkSites({}, 1)[0]!;
      }
      const state = snapshot(model, task);
      const before = JSON.stringify(state);
      const view = questDetails(context(), state).jobDetails!;
      expect(view.reward).toBe(`${task.reward} Stardust`);
      expect(view.description).not.toMatch(/[{}]/u);
      if (type === "survey" || huntsShip(type)) {
        expect(view.inlineDescription).toBeUndefined();
      } else {
        expect(view.inlineDescription).toEqual({
          icons: [
            { end: task.item.length, icon: type === "rescue" ? "towing" : "cargo", start: 0 },
          ],
          text: view.description,
        });
      }
      if (type !== "delivery") {
        expect(view).not.toHaveProperty("nextStep");
        expect(view).not.toHaveProperty("source");
        expect(view).not.toHaveProperty("destination");
      }
      expect(
        questDetails(context(), { ...state, task: { ...task, reward: task.reward * 3 } }).jobDetails
          ?.reward,
      ).toBe(`${task.reward * 3} Stardust`);
      expect(JSON.stringify(state)).toBe(before);
    });
  }

  it("hides unmapped endpoints but names the destination and tells collecting from delivering", () => {
    const model = flight();
    const task = job("delivery");
    const placeLabel = vi.fn((id: string) => `sentence:${id}`);
    const collecting = questDetails(
      { ...context(), placeLabel },
      snapshot(model, task),
    ).jobDetails!;
    expect(collecting).toMatchObject({
      destination: null,
      nextStep: "collect:seeds",
      source: null,
    });
    expect(placeLabel.mock.calls).toEqual([[task.target.id]]);
    expect(collecting.description).toBe(`seeds|sentence:${task.target.id}`);
    const duplicate = questDetails(
      { ...context(), placeLabel: () => task.item },
      snapshot(model, task),
    ).jobDetails!;
    expect(duplicate.inlineDescription).toEqual({
      icons: [{ end: 5, icon: "cargo", start: 0 }],
      text: "seeds|seeds",
    });
    model.state.progress[1].stations.push(task.station, task.target.id);
    const delivering = questDetails(
      context(),
      snapshot(model, { ...task, carrying: true }),
    ).jobDetails!;
    expect(delivering).toMatchObject({
      destination: task.target.id,
      nextStep: "deliver:seeds",
      source: task.station,
    });
  });

  it("uses supply item/source/destination and saved pay, including a replacement collection", () => {
    const model = flight();
    const task = {
      carrying: true,
      id: "supplyRun",
      kind: "activity",
      place: "workshop",
      reward: JOB_REWARDS[1]!.deliveryLong![0],
      rewardIsFinal: true,
      target: { id: "station:receiver", x: 6000, y: 7000 },
    } as const;
    model.state.progress[1].known.push(task.place);
    const view = questDetails(context(), snapshot(model, task)).jobDetails!;
    expect(view.description).toBe(
      `${SUPPLY_ITEMS[task.place]}|known:${task.place}|known:${task.target.id}`,
    );
    expect(view.inlineDescription).toEqual({
      icons: [{ end: SUPPLY_ITEMS[task.place]!.length, icon: "cargo", start: 0 }],
      text: view.description,
    });
    expect(view.reward).toBe(`${task.reward} Stardust`);
    expect(view.destination).toBeNull();
    expect(view.nextStep).toBe(`deliver:${SUPPLY_ITEMS[task.place]}`);
    expect(
      questDetails(context(), snapshot(model, { ...task, carrying: false })).jobDetails?.nextStep,
    ).toBe(`collect:${SUPPLY_ITEMS[task.place]}`);
  });

  it("names no settlement in the Dock repair run's description", () => {
    const model = flight();
    const task = {
      carrying: false,
      id: "dockRepairRun",
      kind: "activity",
      place: "settlement:west",
      reward: 150,
      rewardIsFinal: true,
      target: { id: "settlement:east", x: 6000, y: 7000 },
    } as const;
    const view = questDetails(context(6), snapshot(model, task)).jobDetails!;
    const item = activityDeliveryItem(task)!;
    expect(view.description).toBe(`Carry ${item} to another freed settlement.`);
    expect(view.inlineDescription).toEqual({
      icons: [{ end: "Carry ".length + item.length, icon: "cargo", start: "Carry ".length }],
      text: view.description,
    });
  });

  it("counts the contract's ore aboard, independently of story deposits", () => {
    const model = flight();
    model.state.progress[1].deposited = MINING_CONTRACT_SHIPMENT * 4;
    model.state.flight!.cargo = 7;
    const task = {
      id: "miningContract",
      kind: "activity",
      place: "hub",
      reward: MINING_CONTRACT_REWARD,
      rewardIsFinal: true,
      shipmentOre: MINING_CONTRACT_SHIPMENT,
    } as const;
    const view = questDetails(context(2), snapshot(model, task)).jobDetails!;
    expect(view.progress).toBe(`7/${MINING_CONTRACT_SHIPMENT}`);
    expect(view.description).toBe(`Deliver ${MINING_CONTRACT_SHIPMENT} ore in one load.`);
    expect(view.reward).toBe(`${MINING_CONTRACT_REWARD} Stardust`);
  });

  it("changes the calf step only with actual following state", () => {
    const state = snapshot(flight(), {
      id: "guideCalf",
      kind: "activity",
      place: "family",
      reward: 197,
      rewardIsFinal: true,
    });
    expect(questDetails(context(3), state).jobDetails?.nextStep).toBe(label("calfFind"));
    expect(
      questDetails(context(3), { ...state, flight: { calf: { following: true }, cargo: 0 } })
        .jobDetails?.nextStep,
    ).toBe(label("calfGuide"));
  });
});

describe("rescue description articles", () => {
  it.each([
    ["a drifting lamp buoy", "drifting lamp buoy"],
    ["An old craft", "old craft"],
    ["anemone craft", "anemone craft"],
    ["The survey craft", "The survey craft"],
  ])("normalizes only the description token for %s", (item, expected) => {
    const model = flight();
    const task = { ...job("rescue"), item };
    const before = structuredClone(task);
    const details = questDetails(context(), { ...snapshot(model), task });
    expect(details.jobDetails?.description).toBe(expected);
    expect(details.jobDetails?.inlineDescription).toEqual({
      icons: [{ end: expected.length, icon: "towing", start: 0 }],
      text: expected,
    });
    expect(task).toEqual(before);
  });
});

describe("actual named quest requirements", () => {
  it("distinguishes currently aboard food from completed deliveries and lost later cargo", () => {
    const model = flight();
    const progress = model.state.progress[1];
    Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
    expect(questDetails(context(), snapshot(model)).storyDetails?.requirements).toEqual([
      { checked: true, label: label("questFoodAboard") },
    ]);
    Object.assign(progress, { questItem: "toolkit", stage: 2 });
    expect(questDetails(context(), snapshot(model)).storyDetails?.requirements).toEqual([
      { checked: true, label: label("questFoodDelivered") },
      { checked: false, label: label("questToolkitDelivered") },
    ]);
    Object.assign(progress, { captainReleased: true, questItem: null, stage: 3 });
    const details = questDetails(context(), snapshot(model)).storyDetails!;
    expect(details.requirements).toEqual([
      { checked: true, label: label("questFoodDelivered") },
      { checked: true, label: label("questToolkitDelivered") },
      { checked: false, label: label("questSparePartsAboard") },
    ]);
    progress.questItem = "parts";
    expect(
      questDetails(context(), snapshot(model)).storyDetails?.requirements?.at(-1)?.checked,
    ).toBe(true);
  });

  it("checks a rescue only from the actual tow attachment, not carrying flags or title text", () => {
    const model = flight();
    const task = { ...job("rescue"), carrying: true };
    const state = { ...snapshot(model), task };
    expect(questDetails(context(), state).jobDetails?.requirements).toEqual([
      { checked: false, label: label("questTowLineAttached") },
    ]);
    expect(
      questDetails(context(), { ...state, flight: { ...state.flight, tow: { x: 1, y: 2 } } })
        .jobDetails?.requirements,
    ).toEqual([{ checked: true, label: label("questTowLineAttached") }]);
  });

  it("uses deposited counts and the canonical mining goal instead of current cargo", () => {
    const model = flight();
    model.state.selectedGalaxy = 2;
    const progress = model.state.progress[2];
    Object.assign(progress, { deposited: 2, introduced: true, stage: 1 });
    const details = questDetails(context(2), {
      flight: { cargo: 99 },
      objectiveIndex: 1,
      progress,
    });
    expect(details.storyDetails?.requirements).toEqual([
      { count: `2/${CONTENT.tuning.miningMilestones[0]}`, label: label("questOreDeposited") },
    ]);
  });
});

describe("revealed objective checklist facts", () => {
  it("retains completed exchanges without exposing the next exchange", () => {
    const model = flight();
    Object.assign(model.state.progress[1], { introduced: true, questItem: "food", stage: 1 });
    const first = questDetails(context(), snapshot(model)).storyDetails!.objectives!;
    expect(first.map(({ checked, label }) => [checked, label])).toEqual([
      [true, "collect:the food"],
      [false, "deliver:the food"],
    ]);
    expect(JSON.stringify(first)).not.toMatch(/tool kit|spare parts/iu);
    Object.assign(model.state.progress[1], { captainReleased: true, questItem: null, stage: 3 });
    expect(
      questDetails(context(), snapshot(model)).storyDetails!.objectives!.map(
        ({ checked, label }) => [checked, label],
      ),
    ).toEqual([
      [true, "deliver:the food"],
      [true, "deliver:the tool kit"],
      [false, "collect:the spare parts"],
      [false, "deliver:the spare parts"],
    ]);
  });

  it("derives search search completion from entered state and never invents a return", () => {
    const state = snapshot(flight(), job("search"));
    const before = structuredClone(state);
    expect(
      questDetails(context(), state).jobDetails!.objectives!.map((row) => row.checked),
    ).toEqual([false, false]);
    const entered = questDetails(context(), { ...state, task: { ...job("search"), entered: true } })
      .jobDetails!.objectives!;
    expect(entered).toEqual([
      { checked: true, label: "Find the search area" },
      { checked: false, itemKind: "carrying", label: "collect:the seeds" },
    ]);
    expect(state).toEqual(before);
  });

  it("retains the attached tow and found calf as checked actions", () => {
    const model = flight();
    const rescue = questDetails(context(), {
      ...snapshot(model, job("rescue")),
      flight: { cargo: 0, tow: { x: 0, y: 0 } },
    }).jobDetails!.objectives!;
    expect(rescue.map((row) => row.checked)).toEqual([true, false]);
    const calf = questDetails(context(3), {
      ...snapshot(model, {
        id: "guideCalf",
        kind: "activity",
        place: "family",
        reward: 1,
        rewardIsFinal: true,
      }),
      flight: { calf: { following: true }, cargo: 0 },
    }).jobDetails!.objectives!;
    expect(calf.map((row) => row.checked)).toEqual([true, false]);
  });

  it("names the survey landmark exactly while hiding its unrevealed location", () => {
    const model = flight();
    const task = job("survey");
    const layout = layoutContext(model.state.progress[1].geography);
    const target = landmarkSites(layout, 1).find(({ nameWords }) => nameWords !== undefined)!;
    task.target = target;
    const jobCopy = model.jobText(task);
    const detailsContext = {
      ...context(),
      jobText: () => jobCopy,
      label: (key: LabelKey) => CONTENT.labels[key],
      placeLabel: () => landmarkLabel((key) => CONTENT.labels[key], target),
    };
    const state = snapshot(model, task);
    const before = structuredClone(state.progress);
    const hidden = questDetails(detailsContext, state).jobDetails!;
    const name = jobCopy.title.replace(/^Chart the /u, "");
    expect(name).toContain(target.nameWords);
    expect(hidden.description).toBe(`Fly close to ${name} and Scan it.`);
    expect(hidden.objectives![0]).not.toHaveProperty("location");

    const known = { ...state, progress: { ...state.progress, known: [target.id] } };
    const visible = questDetails(detailsContext, known).jobDetails!;
    expect(visible.description).toBe(hidden.description);
    expect(visible.objectives![0]!.location).toBe(target.id);
    expect(visible.reward).toBe(hidden.reward);
    expect(state.progress).toEqual(before);
  });
});
