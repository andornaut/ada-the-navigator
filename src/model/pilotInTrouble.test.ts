import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { besideFriendCraft } from "../testing/friendStories.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import { drawnStoryShips } from "./storyShips.ts";

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

function calm(model: GameModel, seconds = 0.05): void {
  const flight = model.state.flight!;
  for (let time = 0; time < seconds; time += 0.05) {
    flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    flight.dangerFor = 0;
    model.step(0.05, IDLE);
  }
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.dangerFor = 0;
}

const hubOf = (model: GameModel) =>
  model.state.flight!.objects.find(({ id, kind }) => id === "hub" && kind !== "enemy")!;

/** Ada docked at the hub in Cartwheel's finished chapter. */
function docked(): GameModel {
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
  const { x, y } = hubOf(model);
  model.state.flight!.player = { x, y };
  calm(model);
  model.interact();
  expect(model.state.docked).toBe("hub");
  return model;
}

/** The story accepted in the hub's Talk tab. */
function accepted(): GameModel {
  const model = docked();
  model.chooseStationTalk(model.stationTalk!.panel!, "accept");
  model.undock();
  model.step(0.01, IDLE);
  return model;
}

const story = (model: GameModel) => model.state.progress[2].friendStory!;
const wing = (model: GameModel) =>
  model.state.flight!.claimAllies?.allies.map(({ id }) => id) ?? [];
const pilotShip = (model: GameModel) =>
  drawnStoryShips(hubOf(model), model.state.progress[2], model.state.flight!).find(
    ({ id }) => id === "blocker",
  );

/** Comes to the ship with its drones gone, so that the talk with the pilot is open. */
function reachPilot(model: GameModel): void {
  besideFriendCraft(model);
  calm(model);
}

function talkToPilot(model: GameModel): void {
  model.interact();
  expect(model.state.dialogue?.context).toBe("friend:2:talk:1");
  model.converse("continue");
  model.closeInteraction();
}

describe("the pilot in trouble", () => {
  it("offers Mica's story after a Mining contract that Ada can hand in", () => {
    const model = docked();
    const talk = () => model.stationTalk!.panel!;
    expect(talk().context).toBe("friend:2:offer");
    expect(model.acceptJob("miningContract")).toBe("accepted");
    expect(talk().context).toBe("friend:2:offer");
    model.state.flight!.cargo = 150;
    expect(talk().title).toBe("Quartz");
    model.chooseStationTalk(talk(), "giveOre");
    expect(model.state.flight!.cargo).toBe(50);
    expect(talk()).toMatchObject({ choices: [], title: "Quartz" });
    model.closeStationTalk();
    expect(talk().context).toBe("friend:2:offer");
  });

  it("goes from the hub with Mica to the pilot, and leaves the pilot's ship behind Mica's", () => {
    let model = accepted();
    expect(wing(model)).toEqual(["mica"]);
    expect(model.state.flight!.allyVisit).toBeUndefined();
    expect(model.map!.places.find(({ id }) => id === "friend:2:craft")).toMatchObject({
      label: "Pilot's ship",
      symbol: "ship",
    });
    expect(pilotShip(model)).toBeUndefined();

    const pack = model.state.flight!.objects.filter(({ enemy }) => enemy?.packId === "friend:2:0");
    expect(new Set(pack.map(({ enemy }) => enemy!.archetype))).toEqual(new Set(["swarm"]));
    reachPilot(model);
    expect(story(model).step).toBe(1);
    talkToPilot(model);
    expect(story(model).step).toBe(2);

    model.interact();
    expect(model.aboard).toEqual({ kind: "towing", name: "Pilot's ship" });
    model = relaunch(CONTENT, model.save());
    expect(wing(model)).toEqual(["mica"]);
    const flight = model.state.flight!;
    const hub = hubOf(model);
    flight.player = { x: hub.x, y: hub.y };
    const left = { x: hub.x + 60, y: hub.y };
    flight.friend!.tow = { ...left };
    calm(model);
    expect(model.contextAction).toBe("deliver");
    const { tow } = flight.friend!;
    const { stardust } = model.state.economy;
    model.interact();
    model.converse("continue");
    model.closeInteraction();
    expect(model.state.economy.stardust).toBeGreaterThan(stardust);
    expect(pilotShip(model)!.at.x).toBeCloseTo(tow!.x);
    expect(pilotShip(model)!.at.y).toBeCloseTo(tow!.y);

    calm(model, 15);
    expect(flight.claimAllies).toBeUndefined();
    const ships = drawnStoryShips(hubOf(model), model.state.progress[2], flight);
    const miner = ships.find(({ id }) => id === "miner")!;
    const pilot = pilotShip(model)!;
    expect(Math.hypot(pilot.at.x - miner.at.x, pilot.at.y - miner.at.y)).toBeCloseTo(48, 0);
    expect(pilot.thrust).toBe(0);
    expect(SAVE_RESTORE.restoreSave(JSON.parse(model.save()))).toEqual(model.state);
  });

  it("keeps the finished talk over a flight's end, with Mica and the ship back where they were", () => {
    const model = accepted();
    reachPilot(model);
    talkToPilot(model);
    model.interact();
    const { place } = story(model);
    model.returnHome();
    expect(story(model)).toEqual({ place, step: 2 });
    model.startGalaxy(2);
    model.state.dialogue = null;
    calm(model);
    expect(wing(model)).toEqual(["mica"]);
    expect(model.friendCraft).toMatchObject({ towing: false, x: place.x, y: place.y });
  });

  it("leaves the ship while another task's craft is on the line", () => {
    const model = accepted();
    reachPilot(model);
    talkToPilot(model);
    const flight = model.state.flight!;
    flight.tow = { ...flight.player };
    model.interact();
    expect(flight.friend?.tow).toBeUndefined();
    expect(model.state.notice).toBe(CONTENT.labels.jobBusy);
  });
});
