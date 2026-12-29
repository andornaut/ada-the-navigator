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

/** Plays the scripted campaign from SEED and returns the document saved at each named stage. */
function playCampaign(): ReadonlyMap<string, string> {
  seedLaunches(SEED);
  const stages = new Map<string, string>();
  let model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const stage = (name: string) => {
    stages.set(name, model.save());
  };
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
  // She starts at the station she visited here; clear of it, Use does not dock.
  model.state.flight!.player.x += 2000;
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
  return stages;
}

let played: ReadonlyMap<string, string> | undefined;
/** One play that both tests read, so neither nears its time limit on a slow machine. */
const campaign = () => (played ??= playCampaign());

it("restores every stage's document unchanged", () => {
  for (const [name, saved] of campaign()) {
    expect(relaunch(CONTENT, saved).save() === saved, name).toBe(true);
  }
});

it("replays a scripted campaign to the same documents from the same seed", () => {
  const first = campaign();
  const second = playCampaign();
  expect([...second.keys()]).toEqual([...first.keys()]);
  for (const [name, saved] of first) {
    expect(second.get(name) === saved, name).toBe(true);
  }
  // The script reaches a flight in every galaxy, and each part of it changes the document.
  for (const galaxy of GALAXIES.slice(1)) {
    expect(first.get(`galaxy ${galaxy} station`)).not.toBe(first.get(`galaxy ${galaxy} flown`));
  }
  expect(first.get("continued")).not.toBe(first.get("back to title"));
});
