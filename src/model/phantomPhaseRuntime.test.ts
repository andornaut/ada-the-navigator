import { afterEach, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE, ROUTE_POSITION } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP, PHANTOM_TUNING } from "../data/phantom.ts";
import { galaxyProjects } from "../data/projects.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { clearPhantomTraffic } from "../testing/phantomTraffic.ts";
import { outlinesContact } from "./convex.ts";
import { enemyPhysicalBody } from "./enemyBody.ts";
import { hit } from "./flight/hitResolution.ts";
import { spawnChapterEnemy } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { ACTIVE_CHUNK_RADIUS, worldActivateFlightRegion } from "./geography.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import * as pendingPlans from "./phantom/pending/index.ts";
import { shipTuning } from "./upgrades.ts";
import { flightWorldContext, periodicWorldGrid, worldPoint } from "./world/index.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

function launched(withAlly = false) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  if (withAlly) {
    // Every ally, so that the first group makes way for the next.
    for (const galaxy of ROUTE.filter((id) => id !== 6)) {
      const progress = model.state.progress[galaxy];
      Object.assign(progress, {
        activityCompleted: true,
        holodisk: true,
        questComplete: true,
        resolved: true,
      });
      for (const { cost, id } of galaxyProjects(galaxy)) {
        progress.donated[id] = cost;
      }
    }
  }
  model.state.progress[6].opened = true;
  model.startGalaxy(6);
  return model;
}

function defeatPrimary(model: GameModel, ids: readonly string[]): void {
  const flight = model.state.flight!;
  for (const id of ids) {
    const represented = stationPopulationObjects(flight).find((object) => object.id === id)!;
    worldActivateFlightRegion(flightWorldContext(flight), CONTENT, represented, flight);
    const actor = flight.objects.find((object) => object.id === id)!;
    hit(CONTENT, actor.hp, null, actor, flight, []);
  }
}

function freeSettlements(model: GameModel): void {
  const flight = model.state.flight!;
  for (const id of PHANTOM_DESTINATIONS) {
    defeatPrimary(model, flight.phantom!.blockades[id]!);
    const site = stationPopulationObjects(flight).find((object) => object.id === id)!;
    flight.player = { x: site.x, y: site.y };
    flight.velocity = { x: 0, y: 0 };
    model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    // The first step generated the settlement's region; only the chapter's actors and landmarks
    // stay loaded.
    clearPhantomTraffic(flight);
    model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    model.interact();
    expect(model.state.dialogue, id).not.toBeNull();
    model.choose("continue");
  }
  expect(model.state.progress[6].phantom!.flagshipKnown).toBe(true);
  expect(flight.phantom!.phase).toBe("approach");
}

it("prepares one full next batch before optional generation and retains it unchanged on reads and Continue", () => {
  const model = launched();
  const flight = model.state.flight!;
  const pending = pendingPlans.readPendingPhantomEncounter(flight)!;
  expect(pending).toMatchObject({ kind: "wave", wave: 1 });
  expect(flight.phantom).toMatchObject({ enemyIds: [], phase: "blockades", wave: 0 });
  const active = new Set(stationPopulationObjects(flight).map(({ id }) => id));
  expect(pending.actors.every(({ id }) => !active.has(id))).toBe(true);
  const before = structuredClone(model.state);
  void model.map;
  void model.quests;
  void model.contextQuestDetails;
  expect(pendingPlans.readPendingPhantomEncounter(flight)).toBe(pending);
  expect(model.state).toEqual(before);
  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.flight).toEqual(flight);
});

it("saves a leaving ally in flight and restores older departures without a heading", () => {
  const model = launched(true);
  const flight = model.state.flight!;
  freeSettlements(model);
  flight.player = { ...flight.phantom!.waypoint };
  const input = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  model.step(0.001, input);
  const state = flight.phantom!;
  const ally = state.allies.find(({ id }) => id === "clover")!;
  ally.facing = { x: 0.6, y: -0.8 };
  ally.velocity = { x: 0, y: 0 };
  defeatPrimary(model, state.enemyIds);
  model.step(0.000001, input);
  const current = state.departures?.find(({ id }) => id === ally.id);
  if (!current) {
    throw new Error("Clover did not depart at the wave boundary");
  }
  expect(current.facing!.x).toBeCloseTo(0.6, 3);
  expect(current.facing!.y).toBeCloseTo(-0.8, 3);
  expect(restoreSave(model.save())?.flight?.phantom?.departures).toEqual(state.departures);
  delete current.facing;
  expect(restoreSave(model.save())?.flight?.phantom?.departures).toEqual(state.departures);
});

it("brings Marlo and Pip to flights saved before the battle and inside it without them", () => {
  const input = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  const ids = (model: GameModel) => model.state.flight!.phantom!.allies.map(({ id }) => id);
  const before = launched();
  freeSettlements(before);
  const saved = relaunch(CONTENT, before.save());
  const flight = saved.state.flight!;
  flight.player = { ...flight.phantom!.waypoint };
  saved.step(0.001, input);
  expect(ids(saved)).toEqual(["marlo", "pip"]);

  Object.assign(flight.phantom!, { allies: [], chatter: ["battleAlone"] });
  expect(restoreSave(saved.save())).not.toBeNull();
  const inside = relaunch(CONTENT, saved.save());
  expect(ids(inside)).toEqual([]);
  defeatPrimary(inside, inside.state.flight!.phantom!.enemyIds);
  inside.step(0.001, input);
  expect(inside.state.flight!.phantom!.wave).toBe(2);
  expect(ids(inside)).toEqual(["marlo", "pip"]);
});

it("loads a save made while a low shield interrupts the opening chatter", () => {
  const input = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  const model = launched();
  freeSettlements(model);
  const flight = model.state.flight!;
  flight.player = { ...flight.phantom!.waypoint };
  // An enemy shot held beside Ada keeps her in danger.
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
  const step = (game: GameModel, shield = 0.1) => {
    const current = game.state.flight!;
    current.shield = game.shieldMax * shield;
    game.step(0.01, input);
    return game.conversation?.key;
  };
  for (let count = 0; count < 20; count++) {
    step(model, 1);
  }
  expect(step(model, 1)).toBe("chapter:phantom:battleAlone:0");
  expect(step(model)).toBe("warning:shieldLow:0");
  const during = model.save();
  closeConversation(model);
  expect(step(model)).toBe("chapter:phantom:battleAlone:0");

  // Like any chatter that has shown, the rest of the interrupted lines is not saved.
  const saved = relaunch(CONTENT, during);
  expect(saved.state.flight!.phantom).toMatchObject({ chatter: [], phase: "waves", wave: 1 });
  for (let count = 0; count < 20; count++) {
    expect(step(saved) ?? "").not.toContain("battleAlone");
    closeConversation(saved);
  }
});

it("transfers the real batches after hull defeat and moves the flagship clear of a blocked waypoint", () => {
  const stored = vi.spyOn(pendingPlans, "storePendingPhantomEncounter");
  const model = launched();
  const flight = model.state.flight!;
  freeSettlements(model);
  flight.player = { ...flight.phantom!.waypoint };
  model.markerTargetDisplayed(PHANTOM_FLAGSHIP);
  expect(flight.markerActors?.knowledge[PHANTOM_FLAGSHIP]).toBeUndefined();
  const completed: number[] = [];
  const blockerId = "fixture:flagship-blocker";
  for (let phase = 0; phase <= PHANTOM_TUNING.waves; phase++) {
    const beforeWave = flight.phantom!.wave;
    const beforePhase: string = flight.phantom!.phase;
    let transferred = false;
    const seconds = 0.1;
    const physics = shipTuning(ECONOMY, CONTENT, flight.levels).physics;
    const world = flightWorldContext(flight);
    const departure =
      (ACTIVE_CHUNK_RADIUS + 1) * periodicWorldGrid(world, CONTENT.tuning.chunkSize).pitch;
    const frameLimit = Math.ceil(
      (departure / physics.maxSpeed + physics.accelerationSeconds * 2 + physics.brakingSeconds) /
        seconds,
    );
    for (let frame = 0; frame < frameLimit; frame++) {
      // Isolate phase geometry while canonical AI moves surviving support fighters: the chapter's
      // actors and landmarks stay loaded, without the generated rocks and debris around them.
      clearPhantomTraffic(flight);
      for (const actor of stationPopulationObjects(flight)) {
        if (!actor.enemy) {
          continue;
        }
        actor.enemy.primaryCooldown = 999;
        for (const part of actor.enemy.hardpoints) {
          part.cooldown = 999;
        }
      }
      const pending = pendingPlans.readPendingPhantomEncounter(flight);
      if (frame === 0 && pending?.kind === "flagship") {
        const leader = pending.actors.find(({ id }) => id === PHANTOM_FLAGSHIP)!;
        const blocker = spawnChapterEnemy(CONTENT, "platform", blockerId, leader, flight, {
          admit: () => true,
        })!;
        blocker.enemy!.hardpoints.forEach((part) => (part.cooldown = 999));
        const position = ROUTE_POSITION[flight.galaxy];
        const hull = enemyPhysicalBody(position, leader.enemy!)!;
        const obstacle = enemyPhysicalBody(position, blocker.enemy!)!;
        expect(
          outlinesContact(hull, leader, obstacle, worldPoint(world, leader, blocker)),
        ).toBeTruthy();
        model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
        expect(flight.phantom!.phase).toBe("flagship");
        const moved = stationPopulationObjects(flight).find(({ id }) => id === PHANTOM_FLAGSHIP)!;
        expect(
          outlinesContact(hull, moved, obstacle, worldPoint(world, moved, blocker)),
        ).toBeFalsy();
      }
      model.step(seconds, { aim: { x: 0, y: 0 }, move: { x: 1, y: 0 }, use: false });
      if (flight.phantom!.wave !== beforeWave || flight.phantom!.phase !== beforePhase) {
        transferred = true;
        break;
      }
    }
    expect(transferred, `phase ${phase}: mode=${model.state.mode}, shield=${flight.shield}`).toBe(
      true,
    );
    const batch = stored.mock.results
      .flatMap((result) => (result.type === "return" ? [result.value] : []))
      .findLast((batch) =>
        flight.phantom!.phase === "flagship"
          ? batch.kind === "flagship"
          : batch.kind === "wave" && batch.wave === flight.phantom!.wave,
      )!;
    expect(batch).toBeDefined();
    const represented = stationPopulationObjects(flight);
    for (const actor of batch.actors) {
      const entered = represented.find(({ id }) => id === actor.id);
      // The blocked waypoint moved the flagship's group.
      if (batch.kind === "flagship") {
        expect(entered).toBeDefined();
      } else {
        expect(entered).toBe(actor);
      }
    }
    expect(relaunch(CONTENT, model.save()).state.flight).toEqual(flight);
    if (flight.phantom!.phase === "flagship") {
      break;
    }
    completed.push(flight.phantom!.wave);
    defeatPrimary(model, flight.phantom!.enemyIds);
  }
  expect(completed).toEqual([1, 2, 3]);
  expect(flight.phantom!.phase).toBe("flagship");
  expect(pendingPlans.readPendingPhantomEncounter(flight)).toBeNull();
});
