import { createHash } from "node:crypto";

import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  boardAndJump,
  readStory,
  relaunch,
  seedLaunches,
  supportEntropy,
} from "../testing/launch.ts";
import { completeSunflowerChapter } from "../testing/sunflowerStory.fixture.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/index.ts";
import type { ShopTab } from "./shop.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const GALAXIES: readonly GalaxyNumber[] = [1, 2, 3, 4, 5, 6];
const SEED = 4471;
const TABS: readonly ShopTab[] = ["weapons", "ship"];
const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

const digest = (model: GameModel): string =>
  createHash("sha256").update(model.save()).digest("hex").slice(0, 16);

/** Flies `seconds` on a fixed course that turns, aims, fires and presses Use, reading each card. */
function fly(model: GameModel, seconds: number): void {
  for (let frame = 0; frame < seconds * 20 && model.state.mode === "space"; frame++) {
    const turn = frame / 37;
    model.step(0.05, {
      aim: { x: Math.sin(turn), y: Math.cos(turn) },
      fire: frame % 3 === 0,
      move: { x: Math.cos(turn), y: Math.sin(turn) },
      use: frame % 11 === 0,
    });
    model.pennyNoticeDisplayed(model.conversation?.key ?? "");
    if (frame % 7 === 0) {
      model.dismissNotice();
      model.dismissConversation();
    }
    for (let card = 0; card < 8 && model.state.dialogue; card++) {
      model.choose(model.state.dialogue.choices?.[0]?.id ?? "continue");
    }
    for (let page = 0; page < 12 && model.screen === "story"; page++) {
      readStory(model, 1);
    }
  }
}

/**
 * Docks at the station nearest the flight's start and uses its services: the deposit, each shop
 * row Ada can afford, a donation, the keeper's talk and a job, which the visit to station
 * `drop` drops again.
 */
function visitStation(model: GameModel, drop: boolean): void {
  const flight = model.state.flight;
  if (!flight || model.state.mode !== "space") {
    return;
  }
  const [station] = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    flight.galaxy,
    40_000,
    {
      x: 0,
      y: 0,
    },
  ).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  if (!station) {
    return;
  }
  ensureStation(CONTENT, station.id, flight);
  flight.objects = flight.objects.filter(
    ({ kind }) => !["debris", "enemy", "hazard", "rock"].includes(kind),
  );
  flight.shots = [];
  flight.player = { x: station.x, y: station.y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  // One idle step discovers the station, which Use then docks at.
  model.step(0.05, IDLE);
  model.state.dialogue = null;
  model.interact();
  if (!model.state.docked) {
    return;
  }
  model.dockGreeting();
  model.advanceGreeting();
  model.cheat("addStardust");
  model.cheat("addOre");
  model.depositAtStation();
  for (const tab of TABS) {
    for (const row of model.shopRows(tab).slice(0, 2)) {
      if (model.requestPurchase(row.item).kind === "confirm") {
        model.buy(row.item);
      }
    }
  }
  const [project] = model.projects ?? [];
  if (project) {
    model.donate(project.id);
  }
  const talk = model.stationTalk;
  if (talk?.panel) {
    model.chooseStationTalk(talk.panel, talk.panel.choices?.[0]?.id ?? "continue");
  }
  const offer = model.jobBoard().find(({ state }) => state === "offer");
  if (offer) {
    model.acceptJob(offer.id);
  }
  if (drop) {
    model.dropJob();
  }
  model.undock();
  // Clear of the station, so the course's Use presses do not dock again.
  flight.player = { x: station.x + 2000, y: station.y };
}

// A deliberate change to what a campaign saves changes these digests: replace them with the
// received values in the same change. A move of code between modules must leave them as they are.
const STAGES: readonly (readonly [string, string])[] = [
  ["title", "76a3fbe61f84b71b"],
  ["locked jump refused", "5ebc317067c08af0"],
  ["first flight", "061ffed573347ebd"],
  ["Sunflower flown", "bf9c1e680b628f25"],
  ["Sunflower complete", "455548d8676bb671"],
  ["Sunflower station", "1340f039e57e8863"],
  ["galaxy 2 flown", "96f75db2d58cfb73"],
  ["galaxy 2 station", "1bf5a752bc27cbde"],
  ["galaxy 3 flown", "b6946cce64e0fa1f"],
  ["galaxy 3 station", "95aefceeb9641029"],
  ["reloaded in flight", "48623b2d36e611c9"],
  ["galaxy 4 flown", "68000912001c03d1"],
  ["galaxy 4 station", "188b0f3bb9f35950"],
  ["galaxy 5 flown", "3531076f06e95ab2"],
  ["galaxy 5 station", "77d295fed996ecc0"],
  ["galaxy 6 flown", "ee838431c02af91f"],
  ["galaxy 6 station", "b311596ac9a15860"],
  ["galaxy map in flight", "3de4a359cb077d5e"],
  ["back to title", "3de4a359cb077d5e"],
  ["continued", "fe7951e0a935123c"],
  ["restarted", "e901559da11775f7"],
  ["second campaign", "de93cf7a01b2832f"],
  ["second campaign reloaded", "8007e06668d34648"],
];

it("saves the same documents through a scripted campaign on a fixed seed", () => {
  seedLaunches(SEED);
  const stages: [string, string][] = [];
  let model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const stage = (name: string) => stages.push([name, digest(model)]);
  stage("title");
  model.start();
  readStory(model);
  // A press refusal is a notice, which a save made while it shows keeps.
  model.viewGalaxy(ROUTE_POSITION[2]);
  model.refuseLockedJump();
  stage("locked jump refused");
  model.viewGalaxy(ROUTE_POSITION[1]);
  model.jump();
  stage("first flight");
  fly(model, 6);
  stage("Sunflower flown");
  completeSunflowerChapter(model);
  stage("Sunflower complete");
  visitStation(model, false);
  fly(model, 2);
  stage("Sunflower station");
  model.cheat("unlockAllGalaxies");
  for (const galaxy of GALAXIES.slice(1)) {
    model.returnHome();
    boardAndJump(model, galaxy, galaxy % 2);
    fly(model, 6);
    stage(`galaxy ${galaxy} flown`);
    visitStation(model, galaxy % 2 === 0);
    fly(model, 2);
    stage(`galaxy ${galaxy} station`);
    if (galaxy === 3) {
      model = relaunch(CONTENT, model.save());
      fly(model, 2);
      stage("reloaded in flight");
    }
  }
  model.openGalaxyMap();
  model.viewGalaxy(ROUTE_POSITION[1]);
  model.jump();
  fly(model, 2);
  stage("galaxy map in flight");
  model.backToTitle();
  stage("back to title");
  model.continueGame();
  fly(model, 2);
  stage("continued");
  model.backToTitle();
  model.restart();
  stage("restarted");
  model.start();
  boardAndJump(model, 1, 1);
  fly(model, 6);
  visitStation(model, true);
  stage("second campaign");
  model = relaunch(CONTENT, model.save());
  fly(model, 2);
  stage("second campaign reloaded");
  expect(stages).toEqual(STAGES);
}, 60_000);
