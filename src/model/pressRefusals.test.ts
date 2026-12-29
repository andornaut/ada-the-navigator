import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { ROUTE_POSITION, type RoutePosition } from "../data/galaxies.ts";
import { REFUSAL_LINES, refusalVariant } from "../data/refusalLines.ts";
import { SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { activateCartwheelHubFixture } from "../testing/cartwheel.fixture.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import {
  activateRequiredRoute,
  ensureDestination,
  ensureStation,
  routeBlocked,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldSyncFlightRegion } from "./geography.ts";
import { landmarkSites } from "./landmarks.ts";
import {
  flightStationContext,
  HUB_STATION,
  stationsNear,
  worldStationById,
} from "./stations/index.ts";
import type { FlightInput, FlightState, HeldJob, SpaceObject } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** A Sunflower flight with every line heard, its grace run out and nothing hostile near. */
function sunflower(): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.progress[1].opened = true;
  model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
  model.startGalaxy(1);
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  model.state.dialogue = null;
  calm(flight);
  return model;
}

/** Removes every drone, hazard and enemy shot. */
function calm(flight: FlightState): void {
  flight.objects = flight.objects.filter(
    (object) => object.kind !== "enemy" && object.kind !== "hazard" && object.kind !== "debris",
  );
  flight.shots = flight.shots.filter((shot) => !shot.enemy);
  flight.dangerFor = 0;
}

/** Sunflower's station nearest the world origin, placed in the flight and discovered. */
function station(model: GameModel) {
  const flight = model.state.flight!;
  const [nearest] = stationsNear(ECONOMY, 1, 20_000, { x: 0, y: 0 }).sort(
    (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
  );
  const site = worldStationById(flightStationContext(flight), ECONOMY, 1, nearest!.id)!;
  ensureStation(CONTENT, site.id, flight);
  model.state.progress[1].stations.push(site.id);
  return site;
}

/** A known story outpost with its required route guard defeated. */
function outpost(model: GameModel, id: string): SpaceObject {
  const flight = model.state.flight!;
  const site = ensureDestination(CONTENT, id, flight);
  flight.player = { x: site.x + 100, y: site.y };
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  const encounter = activateRequiredRoute(CONTENT, id, flight);
  if (encounter.status === "created" || encounter.status === "existing") {
    hit(CONTENT, encounter.guard.enemy!.hp, null, encounter.guard, flight, []);
  }
  calm(flight);
  model.state.progress[1].known.push(id);
  return flight.objects.find((object) => object.id === id)!;
}

/** Ada at rest beside a point, out of danger. */
function beside(model: GameModel, point: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x: point.x + 100, y: point.y };
  flight.velocity = { x: 0, y: 0 };
  flight.shield = model.shieldMax;
  flight.dangerFor = 0;
}

function delivery(model: GameModel, from: string, to: SpaceObject): HeldJob {
  const job: HeldJob = {
    carrying: true,
    id: "job:test",
    item: "seeds",
    kind: "job",
    reward: 15,
    rewardIsFinal: true,
    station: from,
    target: { id: to.id, x: to.x, y: to.y },
    type: "delivery",
  };
  model.state.tasks[1] = job;
  return job;
}

/** Use refused in danger: Astra answers in the box and the Use disc cues the refusal. */
function expectDangerRefusal(model: GameModel, refusals: number): void {
  expect(REFUSAL_LINES.danger).toContain(model.state.notice);
  expect(model.conversation).toMatchObject({
    name: "Astra",
    refusal: true,
    speaker: "astra",
    text: model.state.notice,
  });
  expect(model.useRefusals).toBe(refusals + 1);
  expect(model.state.dialogue).toBeNull();
  expect(model.state.docked).toBeNull();
}

describe("danger refusals", () => {
  it("refuses a Sunflower outpost delivery with a chasing drone in the battle square", () => {
    const model = sunflower();
    const flight = model.state.flight!;
    const home = station(model);
    const growers = outpost(model, "growers");
    const job = delivery(model, home.id, growers);
    beside(model, growers);
    const definition = enemyDefinition(1, "frigate", "chaser");
    const at = { x: growers.x + 400, y: growers.y };
    const enemy = createEnemy(
      definition,
      { archetype: "frigate", id: "chaser", packId: null, phase: 0 },
      at,
    );
    enemy.engaged = true;
    flight.objects.push({ ...at, enemy, hp: enemy.hp, id: "chaser", kind: "enemy", radius: 50 });
    model.step(SIMULATION_STEP_SECONDS, idle);
    expect(model.inDanger).toBe(true);
    // Use stays visible as Deliver.
    expect(model.useView?.action).toBe("deliver");
    const refusals = model.useRefusals;
    model.interact();
    expectDangerRefusal(model, refusals);
    expect(model.state.tasks[1]).toEqual(job);
    calm(flight);
    beside(model, growers);
    model.step(SIMULATION_STEP_SECONDS, idle);
    expect(model.inDanger).toBe(false);
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
  });

  it("refuses Dock in danger and docks out of it", () => {
    const model = sunflower();
    const site = station(model);
    beside(model, site);
    expect(model.contextAction).toBe("dock");
    model.state.flight!.dangerFor = 1;
    const refusals = model.useRefusals;
    model.interact();
    expectDangerRefusal(model, refusals);
    model.state.flight!.dangerFor = 0;
    model.interact();
    expect(model.state.docked).toBe(site.id);
  });

  it("refuses an outpost's Talk in danger, and its card reopened, and opens both out of it", () => {
    const model = sunflower();
    const growers = outpost(model, "growers");
    beside(model, growers);
    expect(model.contextAction).toBe("talk");
    model.state.flight!.dangerFor = 1;
    const refusals = model.useRefusals;
    model.interact();
    expectDangerRefusal(model, refusals);
    model.state.flight!.dangerFor = 0;
    model.dismissNotice();
    model.interact();
    const card = model.state.dialogue;
    expect(card).not.toBeNull();
    model.closeInteraction();
    expect(model.state.dialogue).toBeNull();
    // Reopening the closed card is refused in danger too.
    model.state.flight!.dangerFor = 1;
    model.interact();
    expectDangerRefusal(model, refusals + 1);
    model.state.flight!.dangerFor = 0;
    model.interact();
    expect(model.state.dialogue).toBe(card);
  });

  it("refuses a towed craft's hand-off in danger and hands it over out of it", () => {
    const model = sunflower();
    const flight = model.state.flight!;
    const site = station(model);
    model.state.tasks[1] = {
      id: "job:rescue",
      item: "a scout pod",
      kind: "job",
      reward: 15,
      rewardIsFinal: true,
      station: site.id,
      target: { id: "", x: site.x + 5000, y: site.y },
      type: "rescue",
    };
    beside(model, site);
    flight.tow = { ...flight.player };
    expect(model.useTarget).toEqual({ action: "deliver", id: site.id });
    flight.dangerFor = 1;
    const refusals = model.useRefusals;
    model.interact();
    expectDangerRefusal(model, refusals);
    expect(model.state.tasks[1]?.id).toBe("job:rescue");
    flight.dangerFor = 0;
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
  });

  it("refuses reopening a closed card by Use in flight while danger holds", () => {
    const model = sunflower();
    const flight = model.state.flight!;
    const growers = outpost(model, "growers");
    beside(model, growers);
    model.interact();
    model.closeInteraction();
    // An enemy bolt held inside the battle square keeps the danger running.
    flight.shots.push({
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "held",
      life: 60,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: flight.player.x,
      y: flight.player.y + 300,
    });
    model.step(SIMULATION_STEP_SECONDS, idle);
    expect(model.inDanger).toBe(true);
    const refusals = model.useRefusals;
    model.step(SIMULATION_STEP_SECONDS, { ...idle, use: true });
    expectDangerRefusal(model, refusals);
  });

  it("keeps Tow attach and Scan available in danger", () => {
    const model = sunflower();
    const flight = model.state.flight!;
    const site = station(model);
    const craft = { x: site.x + 5000, y: site.y };
    model.state.tasks[1] = {
      id: "job:rescue",
      item: "a scout pod",
      kind: "job",
      reward: 15,
      rewardIsFinal: true,
      station: site.id,
      target: { id: "", ...craft },
      type: "rescue",
    };
    beside(model, craft);
    expect(model.contextAction).toBe("tow");
    flight.dangerFor = 1;
    model.interact();
    expect(flight.tow).toEqual(craft);
    expect(REFUSAL_LINES.danger).not.toContain(model.state.notice);
    model.choose("continue");
    delete model.state.tasks[1];
    delete flight.tow;
    const landmark = landmarkSites({}, 1)[0]!;
    flight.player = { x: landmark.x, y: landmark.y };
    expect(model.useTarget).toEqual({ action: "scan", id: landmark.id });
    flight.dangerFor = 1;
    model.interact();
    expect(model.state.progress[1].charted).toContain(landmark.id);
    expect(REFUSAL_LINES.danger).not.toContain(model.state.notice);
  });

  it("answers a Dock press at the Hub while its guards hold the approach", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    Object.assign(model.state.progress[2], { introduced: true, opened: true, stage: 1 });
    model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
    model.startGalaxy(2);
    model.state.dialogue = null;
    const hub = activateCartwheelHubFixture(CONTENT, model);
    const flight = model.state.flight!;
    expect(routeBlocked(HUB_STATION, flight)).toBe(true);
    if (!model.state.progress[2].known.includes(HUB_STATION)) {
      model.state.progress[2].known.push(HUB_STATION);
    }
    beside(model, hub);
    const marker = model.targetMarkers(GAME_AREA).find(({ id }) => id === HUB_STATION)!;
    const dock = model.markerUse(marker)!;
    expect(dock.label()).toBe("Dock");
    const refusals = model.useRefusals;
    dock.run();
    expect(REFUSAL_LINES.guarded).toContain(model.state.notice);
    expect(model.conversation).toMatchObject({ refusal: true, speaker: "astra" });
    expect(model.useRefusals).toBe(refusals + 1);
    expect(model.state.docked).toBeNull();
  });

  it("answers a Dock press while another place's card waits to reopen", () => {
    const model = sunflower();
    const growers = outpost(model, "growers");
    const site = station(model);
    beside(model, site);
    // The station's Dock press is shown, then the outpost just past it takes Use.
    const [marker] = model
      .targetMarkers(GAME_AREA, { useCalloutId: site.id })
      .filter(({ id }) => id === site.id);
    const dock = model.markerUse(marker!)!;
    expect(dock.label()).toBe("Dock");
    Object.assign(growers, { x: site.x + 180, y: site.y });
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    expect(dock.label()).toBe("Dock");
    const refusals = model.useRefusals;
    dock.run();
    expect(model.state.notice).toBe(REFUSAL_LINES.busy[0]);
    expect(model.conversation).toMatchObject({ refusal: true, speaker: "astra" });
    expect(model.useRefusals).toBe(refusals + 1);
    expect(model.state.docked).toBeNull();
  });

  it("draws Astra's variants without showing the same one twice in a row", () => {
    const model = sunflower();
    beside(model, station(model));
    model.state.flight!.dangerFor = 1;
    const shown: string[] = [];
    for (let press = 0; press < 24; press++) {
      model.interact();
      shown.push(model.state.notice);
      expect(model.conversation?.speaker).toBe("astra");
    }
    for (let press = 1; press < shown.length; press++) {
      expect(shown[press]).not.toBe(shown[press - 1]);
    }
    expect(new Set(shown)).toEqual(new Set(REFUSAL_LINES.danger));
  });

  it("answers Galaxies, Earth and Travel here in danger, and a locked galaxy's Jump", () => {
    const model = sunflower();
    const flight = model.state.flight!;
    const site = station(model);
    flight.player = { x: site.x + 6000, y: site.y };
    model.state.economy.stardust = 50;
    flight.dangerFor = 1;
    expect(model.openGalaxyMap()).toBe(false);
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    model.dismissNotice();
    model.returnHome();
    expect(model.state.mode).toBe("space");
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    model.dismissNotice();
    model.refuseMapTravel(site.id);
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    // Map presses give the button's own refusal feedback, not the Use disc's.
    expect(model.useRefusals).toBe(0);
    flight.dangerFor = 0;
    model.dismissNotice();
    expect(model.openGalaxyMap()).toBe(true);
    const locked = ([1, 2, 3, 4, 5, 6] as const satisfies readonly RoutePosition[]).find(
      (position) => {
        model.viewGalaxy(position);
        return !model.isUnlocked(model.galaxyMapSelection!);
      },
    );
    expect(locked).toBeDefined();
    model.refuseLockedJump();
    expect(model.state.notice).toBe(REFUSAL_LINES.locked[0]);
    expect(model.refusalLine).toMatchObject({ refusal: true, speaker: "astra" });
    // With only the visit home left before it, the next galaxy's refusal sends her home.
    const galaxy = model.state.flight!.galaxy;
    Object.assign(model.state.progress[galaxy], { holodisk: true, questComplete: true });
    model.viewGalaxy((ROUTE_POSITION[galaxy] + 1) as RoutePosition);
    model.refuseLockedJump();
    expect(model.state.notice).toBe(REFUSAL_LINES.lockedHome[0]);
  });
});

describe("refusal variants", () => {
  it("draws uniformly over every variant but the last shown", () => {
    for (const roll of [0, 0.3, 0.6, 0.99]) {
      expect(refusalVariant(1, 0, roll)).toBe(0);
      expect(refusalVariant(1, undefined, roll)).toBe(0);
    }
    const drawn = [0, 0.34, 0.67, 0.999].map((roll) => refusalVariant(4, 2, roll));
    expect(drawn).toEqual([0, 1, 3, 3]);
    expect([0, 0.25, 0.5, 0.75].map((roll) => refusalVariant(4, undefined, roll))).toEqual([
      0, 1, 2, 3,
    ]);
  });
});
