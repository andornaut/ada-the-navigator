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
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const GALAXIES: readonly GalaxyNumber[] = [1, 2, 3, 4, 5, 6];
const SEED = 4471;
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
  for (const { rows } of model.shopGroups() ?? []) {
    for (const row of rows.slice(0, 2)) {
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
  ["title", "1130e970e5cc6631"],
  ["locked jump refused", "f3a7b30f80dd0840"],
  ["first flight", "17f3f5c72f784ac5"],
  ["Sunflower flown", "f56e22a0a707fa18"],
  ["Sunflower complete", "370aad196a5e30f4"],
  ["Sunflower station", "d6f7aee913b146ad"],
  ["galaxy 2 flown", "8cdfc9895b0d3887"],
  ["galaxy 2 station", "268d4bbf73055871"],
  ["galaxy 3 flown", "0cd2c881f1360bb2"],
  ["galaxy 3 station", "25034fe4119f16ec"],
  ["reloaded in flight", "d388b4ecc6a24952"],
  ["galaxy 4 flown", "d057cca40067be96"],
  ["galaxy 4 station", "b3a6a56c309b3115"],
  ["galaxy 5 flown", "bf9875c21fde2028"],
  ["galaxy 5 station", "db415849a646d9b5"],
  ["galaxy 6 flown", "a16a202cbed88550"],
  ["galaxy 6 station", "d52a37c81e900f6c"],
  ["galaxy map in flight", "4a6fb5c7829f003a"],
  ["back to title", "4a6fb5c7829f003a"],
  ["continued", "3d50781e1c4dc04e"],
  ["restarted", "ef93003fb6c4fdd6"],
  ["second campaign", "c637a6cd96682b23"],
  ["second campaign reloaded", "78cabe4e4cd00900"],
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
  fly(model, 2.5);
  stage("Sunflower flown");
  completeSunflowerChapter(model);
  stage("Sunflower complete");
  visitStation(model, false);
  fly(model, 1);
  stage("Sunflower station");
  model.cheat("unlockAllGalaxies");
  for (const galaxy of GALAXIES.slice(1)) {
    model.returnHome();
    boardAndJump(model, galaxy, galaxy % 2);
    fly(model, 2.5);
    stage(`galaxy ${galaxy} flown`);
    visitStation(model, galaxy % 2 === 0);
    fly(model, 1);
    stage(`galaxy ${galaxy} station`);
    if (galaxy === 3) {
      model = relaunch(CONTENT, model.save());
      fly(model, 1);
      stage("reloaded in flight");
    }
  }
  model.openGalaxyMap();
  model.viewGalaxy(ROUTE_POSITION[1]);
  model.jump();
  fly(model, 1);
  stage("galaxy map in flight");
  model.backToTitle();
  stage("back to title");
  model.continueGame();
  fly(model, 1);
  stage("continued");
  model.backToTitle();
  model.restart();
  stage("restarted");
  model.start();
  boardAndJump(model, 1, 1);
  fly(model, 2.5);
  visitStation(model, true);
  stage("second campaign");
  model = relaunch(CONTENT, model.save());
  fly(model, 1);
  stage("second campaign reloaded");
  expect(stages).toEqual(STAGES);
});
