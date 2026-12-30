import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { HUB_ORE_LINES, INTERACTION_COPY } from "../data/conversations.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  activateCartwheelHubFixture,
  giveHubOreFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { ensureDestination, routeBlocked } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { readRequiredRolePlan } from "./requiredRolePlans.ts";
import { fill } from "./shop.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function launched() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  return model;
}

it("admits the guarded Hub and resolves its hosted introduction before taking ore", () => {
  const model = launched();
  const flight = model.state.flight!;
  expect(readRequiredRolePlan(flight, "hub")).not.toBeNull();
  expect(model.map!.places.some(({ id }) => id === "hub")).toBe(false);
  const hub = activateCartwheelHubFixture(CONTENT, model);
  expect(readRequiredRolePlan(flight, "hub")).toBeNull();
  expect(routeBlocked("hub", flight)).toBe(true);
  expect(stationPopulationObjects(flight).filter(({ routeId }) => routeId === "hub")).toHaveLength(
    1,
  );
  const visited = visitCartwheelHubFixture(CONTENT, model);
  expect(visited.id).toBe(hub.id);
  expect(routeBlocked("hub", flight)).toBe(false);
  flight.cargo = CONTENT.tuning.miningMilestones[0];
  const beforeTalk = { deposited: 0, introduced: false, known: ["hub"], stage: 0 };
  expect(model.state.progress[2]).toMatchObject(beforeTalk);
  expect(model.state.dialogue).toBeNull();
  const time = flight.time;
  model.step(1 / 60, idle);
  expect(flight.time).toBeGreaterThan(time);
  expect(model.state.dialogue).toBeNull();
  expect(model.state.docked).toBeNull();
  expect(model.contextAction).toBe("dock");
  expect(model.state.progress[2]).toMatchObject(beforeTalk);

  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state).toEqual(model.state);
  expect(resumed.contextAction).toBe("dock");
  const continuedFlight = resumed.state.flight!;
  continuedFlight.dangerFor = 1;
  resumed.interact();
  expect(REFUSAL_LINES.danger).toContain(resumed.state.notice);
  expect(resumed.state.docked).toBeNull();
  expect(resumed.stationTalk).toBeNull();
  expect(resumed.state.progress[2]).toMatchObject(beforeTalk);
  expect(continuedFlight.cargo).toBe(flight.cargo);
  continuedFlight.dangerFor = 0;

  resumed.step(1 / 60, { ...idle, use: true });
  expect(resumed.state.docked).toBe("hub");
  expect(resumed.state.dialogue).toBeNull();
  const intro = resumed.stationTalk!.panel!;
  expect(intro).toMatchObject({
    context: "hub",
    presentation: { category: "story" },
    title: "Station",
  });
  expect(interactionCopy(2, intro)).toEqual(INTERACTION_COPY["2.hub"]);
  expect(resumed.dockGreeting()?.displayName).toBe("Quartz");
  expect(resumed.stationServices).toMatchObject({
    exchange: true,
    jobs: true,
    shop: [expect.any(String), expect.any(String)],
  });
  expect(resumed.shopGroups()).toBeDefined();
  expect(resumed.stationTalk?.panel).toBe(intro);
  expect(resumed.state.progress[2]).toMatchObject(beforeTalk);
  resumed.undock();
  expect(resumed.contextAction).toBe("dock");
  expect(resumed.stationTalk).toBeNull();
  resumed.interact();
  expect(resumed.stationTalk?.panel).toEqual(intro);
  expect(resumed.stationTalk?.panel).not.toBe(intro);

  const docked = relaunch(CONTENT, resumed.save());
  expect(docked.state.docked).toBe("hub");
  expect(docked.stationTalk?.panel).toEqual(intro);
  docked.chooseStationTalk(intro, "giveOre");
  expect(docked.state.flight!.cargo).toBe(flight.cargo);
  docked.chooseStationTalk(intro, "continue");
  expect(docked.state.progress[2]).toMatchObject(beforeTalk);
  const current = docked.stationTalk!.panel!;
  docked.chooseStationTalk(current, "continue");
  docked.chooseStationTalk(current, "continue");
  expect(docked.state.progress[2]).toMatchObject({ deposited: 0, introduced: true, stage: 1 });
  expect(docked.stationTalk?.panel?.finished).toBeDefined();
  expect(docked.state.flight!.cargo).toBe(flight.cargo);
  expect(docked.state.docked).toBe("hub");
  const introduced = relaunch(CONTENT, docked.save());
  expect(introduced.stationTalk?.panel?.context).toBe("hubOre");

  // Done on the welcome opens Quartz's question about the ore in the same visit.
  docked.closeStationTalk();
  expect(docked.stationTalk?.panel).toMatchObject({
    choices: [{ id: "giveOre", label: `Give ${flight.cargo} ore` }],
    context: "hubOre",
    text: HUB_ORE_LINES.carrying,
  });
  giveHubOreFixture(docked);
  expect(docked.state.docked).toBe("hub");
  expect(docked.state.flight!.cargo).toBe(0);
  expect(docked.state.progress[2]).toMatchObject({ deposited: flight.cargo, stage: 2 });
  expect(docked.state.dialogue).toBeNull();
  expect(docked.stationTalk?.panel).toMatchObject({
    choices: [],
    text: fill(HUB_ORE_LINES.reached, { total: flight.cargo }),
  });
  expect(docked.state.flight?.storyScene).toMatchObject({ id: "blocked", lineDue: true });
  const afterDeposit = relaunch(CONTENT, docked.save());
  expect(afterDeposit.state.docked).toBe("hub");
  expect(afterDeposit.state.progress[2].deposited).toBe(flight.cargo);
  expect(afterDeposit.stationTalk?.panel).toMatchObject({ choices: [], context: "hubOre" });
  expect(afterDeposit.shopGroups()).toBeDefined();
  introduced.undock();
  expect(introduced.contextAction).toBe("dock");
  const introducedFlight = introduced.state.flight!;
  introducedFlight.cargo = flight.cargo - 1;
  giveHubOreFixture(introduced);
  expect(introduced.state.progress[2]).toMatchObject({
    deposited: flight.cargo - 1,
    stage: 1,
  });
  expect(introducedFlight.storyScene).toBeUndefined();
  introducedFlight.cargo = 1;
  giveHubOreFixture(introduced);
  expect(introduced.state.progress[2]).toMatchObject({
    deposited: flight.cargo,
    introduced: true,
    stage: 2,
  });
  expect(introduced.state.flight?.storyScene).toMatchObject({ id: "blocked", lineDue: true });
});

it("delivers a legitimately held job before starting the Hub introduction", () => {
  const model = launched();
  const hub = visitCartwheelHubFixture(CONTENT, model);
  const flight = model.state.flight!;
  model.state.tasks[2] = {
    carrying: true,
    id: "job:delivery",
    item: "parts",
    kind: "job",
    reward: 15,
    rewardIsFinal: true,
    station: "station:-3,-2",
    target: { id: hub.id, x: hub.x, y: hub.y },
    type: "delivery",
  };
  flight.cargo = 3;
  expect(model.contextAction).toBe("deliver");
  model.interact();
  expect(model.state.dialogue?.context).toBe("deliver");
  expect(model.state.tasks[2]).toBeUndefined();
  expect(model.state.progress[2]).toMatchObject({ deposited: 0, introduced: false, stage: 0 });
  expect(model.state.docked).toBeNull();
  expect(flight.cargo).toBe(3);
  model.choose("continue");
  expect(model.contextAction).toBe("dock");
});

it("classifies direct ensureDestination after launch as a detached plan read, not activation", () => {
  const model = launched();
  const flight = model.state.flight!;
  const before = structuredClone(model.state);
  const hub = ensureDestination(CONTENT, "hub", flight);
  expect(hub).toBe(readRequiredRolePlan(flight, "hub")!.site);
  expect(flight.objects.some(({ id }) => id === "hub")).toBe(false);
  expect(model.state).toEqual(before);
});

it("resolved board fixtures configured before launch have a loaded hub without a new guard", () => {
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
  const flight = model.state.flight!;
  const hub = stationPopulationObjects(flight).find(({ id }) => id === "hub")!;
  expect(hub).toBeDefined();
  expect(readRequiredRolePlan(flight, "hub")).toBeNull();
  expect(stationPopulationObjects(flight).some(({ routeId }) => routeId === "hub")).toBe(false);
  flight.player = { x: hub.x, y: hub.y };
  model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
  expect(model.contextAction).toBe("dock");
  model.interact();
  expect(model.state.docked).toBe("hub");
});
