import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP, PHANTOM_TUNING } from "../data/phantom.ts";
import type { Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { readStory, relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { clearPhantomTraffic } from "../testing/phantomTraffic.ts";
import { awaitStoryCall, hearStoryCall } from "../testing/storyCalls.ts";
import { outlineContact, worldParts } from "./convex.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { enemyHull } from "./enemyBody.ts";
import { ensureDestination, ensureStation, salvage, stepFlight } from "./flight/index.ts";
import { openResetGalaxy } from "./game/galaxyReset.ts";
import { GameModel, newGameState } from "./game/gameModel.ts";
import { activateFlightRegion } from "./geography.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function placePlayer(model: GameModel, point: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x: point.x, y: point.y };
  activateFlightRegion(CONTENT, flight.player, flight);
}

function travel(model: GameModel, point: Vec): void {
  placePlayer(model, point);
  model.step(0.000001, idle);
}

function represented(model: GameModel, id: string): SpaceObject | null | undefined {
  const flight = model.state.flight!;
  return flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
}

/** Hit a point inside a drawn hull part through the actual projectile step. */
function queueHullHit(flight: FlightState, target: SpaceObject, damage: number): void {
  const { id } = target;
  const hull = enemyHull(target.enemy!, ROUTE_POSITION[6])!;
  const polygon = worldParts(hull)[0]!;
  const point = polygon.reduce(
    (sum, vertex) => ({
      x: sum.x + vertex.x / polygon.length,
      y: sum.y + vertex.y / polygon.length,
    }),
    { x: target.x, y: target.y },
  );
  expect(outlineContact(hull, target, point, 0)).not.toBeNull();
  flight.shots.push({
    damage,
    enemy: false,
    hitIds: [...flight.objects, ...flight.mines]
      .filter((entry) => entry.id !== id)
      .map((entry) => entry.id),
    id: `route-impact:${id}`,
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
    ...point,
  });
}

function hitEnemy(model: GameModel, target: SpaceObject, damage: number): void {
  queueHullHit(model.state.flight!, target, damage);
  model.step(0.000001, idle);
}

/** Deterministic impact fixtures exercise collision and damage, without measuring combat balance. */
function defeat(model: GameModel, id: string): void {
  const initial = represented(model, id);
  if (!initial || initial.hp <= 0 || initial.enemy?.disabled) {
    return;
  }
  placePlayer(model, { x: initial.x + 600, y: initial.y });
  const flight = model.state.flight!;
  // The synthetic shot excludes other targets by ID. Each impact keeps the chapter actors and
  // landmarks without simulating the surrounding traffic and debris, including what the first
  // impact's step generates. Travel and reload still use their normal world paths.
  clearPhantomTraffic(flight);
  expect(represented(model, id), `fixture must retain ${id}`).toBeDefined();
  const target = represented(model, id)!;
  hitEnemy(model, target, target.hp);
  expect(represented(model, id)?.hp ?? 0).toBe(0);
}

function reload(model: GameModel): GameModel {
  const saved = model.save();
  expect(restoreSave(saved), "route checkpoint must pass strict restoration").not.toBeNull();
  return relaunch(CONTENT, saved);
}

function admitPriorChapters(initial: ReturnType<typeof newGameState>): void {
  initial.unlocked = [...GALAXY_NUMBERS];
  for (const id of GALAXY_NUMBERS.filter((id) => id !== 6)) {
    Object.assign(initial.progress[id], {
      holodisk: true,
      introduced: true,
      opened: true,
      questComplete: true,
      resolved: true,
    });
  }
}

/** Phantom's row on Quests: its one story line, or undefined while the quest is not listed. */
const storyLine = (model: GameModel) =>
  model.quests.find(({ galaxy, line }) => galaxy === 6 && line.kind === "story")?.line;

function reachFlagship(initialModel: GameModel): GameModel {
  let model = initialModel;
  model.startGalaxy(6);
  expect(model.state.flight?.phantom?.phase).toBe("blockades");
  expect(model.canTeleport(PHANTOM_FLAGSHIP)).toBe(false);
  for (const id of PHANTOM_DESTINATIONS) {
    const guards = [...model.state.flight!.phantom!.blockades[id]!];
    for (const guard of guards) {
      defeat(model, guard);
    }
    expect(model.state.progress[6].phantom!.broken).toContain(id);
    const last = id === PHANTOM_DESTINATIONS.at(-1);
    expect(storyLine(model)?.text).toBe(
      last ? "Talk with the freed Blurbs" : "Break the drone blockades",
    );
    const destination = ensureDestination(CONTENT, id, model.state.flight!);
    travel(model, destination);
    // Ada has broken contact, so Talk opens the card (rules.md "Flight and combat").
    model.state.flight!.dangerFor = 0;
    model.interact();
    expect(model.state.dialogue?.context).toBe(`phantom.${id}`);
    model.choose("continue");
    expect(model.state.progress[6].phantom!.freed).toContain(id);
    model = reload(model);
  }
  expect(storyLine(model)?.text).toBe("Fly to Archie's flagship");
  const flagshipMarker = model.map!.places.find(({ id }) => id === PHANTOM_FLAGSHIP)!;
  expect(flagshipMarker.travel).toBe(false);
  model.state.flight!.dangerFor = 0;
  const balance = model.state.economy.stardust;
  const departure = { ...model.state.flight!.player };
  expect(model.teleport(PHANTOM_FLAGSHIP)).toBe(false);
  expect(model.state.flight!.player).toEqual(departure);
  expect(model.state.economy.stardust).toBe(balance);
  placePlayer(model, flagshipMarker);
  expect(model.state.progress[6].holodisk).toBe(false);
  expect(model.state.dialogue).toBeNull();
  clearPhantomTraffic(model.state.flight!);
  hearStoryCall(model, "call:battleAlone");
  model.step(0.000001, idle);
  for (let wave = 1; wave <= PHANTOM_TUNING.waves; wave++) {
    expect(model.state.flight!.phantom!.wave).toBe(wave);
    expect(model.state.flight!.phantom!.phase).toBe("waves");
    for (const id of [...model.state.flight!.phantom!.enemyIds]) {
      defeat(model, id);
    }
  }
  expect(model.state.flight!.phantom!.phase).toBe("waves");
  clearPhantomTraffic(model.state.flight!);
  // The waves' escorts, still after Ada, go too.
  hearStoryCall(model, "call:flagshipAttack", () => {
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    flight.shots = [];
  });
  model.step(0.000001, idle);
  expect(model.state.flight!.phantom!.phase).toBe("flagship");
  return model;
}

describe("Phantom full route", () => {
  it("earns the final disk, completes the aftermath, meets the Admiral and resolves Earth across reload", () => {
    // Initial precondition only: these five chapters are not exercised by this test.
    const initial = newGameState();
    initial.started = initial.prologueSeen = true;
    admitPriorChapters(initial);
    expect(restoreSave(JSON.stringify(initial))).not.toBeNull();
    let model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, JSON.stringify(initial));
    model.continueGame();
    readStory(model);
    expect(model.state.progress[6].opened).toBe(true);
    model = reachFlagship(model);
    const flagship = represented(model, PHANTOM_FLAGSHIP)!;
    const definition = enemyDefinition(6, "capital", PHANTOM_FLAGSHIP);
    expect(flagship.hp).toBe(definition.hp);
    travel(model, { x: flagship.x + 300, y: flagship.y });
    clearPhantomTraffic(model.state.flight!);
    const mounts = flagship.enemy!.hardpoints.map(({ hp }) => hp);
    hitEnemy(model, flagship, 1);
    expect(flagship.hp).toBe(definition.hp - 1);
    expect(flagship.enemy!.hardpoints.map(({ hp }) => hp)).toEqual(mounts);
    // Leaving starts the next approach at the flagship, its hull and escorts whole.
    expect(model.state.progress[6].phantom!.wavesGone).toBe(true);
    let retry = reload(model);
    retry.state.flight!.dangerFor = 0;
    retry.returnHome();
    readStory(retry);
    retry.startGalaxy(6);
    retry = reload(retry);
    expect(retry.state.flight!.phantom).toMatchObject({
      phase: "approach",
      wave: PHANTOM_TUNING.waves,
    });
    const paid = retry.state.economy.stardust;
    placePlayer(retry, retry.state.flight!.phantom!.waypoint);
    clearPhantomTraffic(retry.state.flight!);
    retry.step(0.01, idle);
    expect(retry.state.flight!.phantom!.allies.length).toBeGreaterThan(0);
    expect(represented(retry, PHANTOM_FLAGSHIP)).toBeUndefined();
    for (let time = 0; time < PHANTOM_TUNING.arrivalSeconds + 0.2; time += 0.1) {
      retry.step(0.1, idle);
    }
    expect(retry.state.dialogue).toBeNull();
    expect(retry.state.flight!.phantom!.phase).toBe("flagship");
    const again = represented(retry, PHANTOM_FLAGSHIP)!;
    expect(again.hp).toBe(definition.hp);
    expect(again.enemy!.wavesReleased ?? 0).toBe(0);
    const escorts = (game: GameModel) =>
      game.state.flight!.objects.filter(({ enemy }) => enemy?.escortOf === PHANTOM_FLAGSHIP);
    expect(escorts(retry).length).toBeGreaterThan(0);
    expect(retry.state.economy.stardust).toBe(paid);

    const before = model.state.economy.stardust;
    const defeats = model.state.achievements.defeats!;
    const legacy = reload(model);
    const legacyFlight = legacy.state.flight!;
    const legacyFlagship = represented(legacy, PHANTOM_FLAGSHIP)!;
    legacyFlight.player = { x: legacyFlagship.x, y: legacyFlagship.y };
    legacyFlagship.enemy!.disabled = true;
    const existing = new Set(legacyFlight.objects);
    expect(salvage(CONTENT, legacyFlight)).toBe(true);
    const legacyDrops = legacyFlight.objects.filter(
      (object) => !existing.has(object) && object.role === "stardust",
    );
    expect(legacyDrops.reduce((sum, object) => sum + (object.amount ?? 0), 0)).toBe(50);
    expect(salvage(CONTENT, legacyFlight)).toBe(false);

    // Save immediately after physics latches surrender, before the model can consume its event.
    const pending = reload(model);
    const pendingFlight = pending.state.flight!;
    const pendingFlagship = represented(pending, PHANTOM_FLAGSHIP)!;
    queueHullHit(pendingFlight, pendingFlagship, definition.hp * 2);
    const events = stepFlight(CONTENT, 0.000001, idle, pendingFlight);
    expect(events).toContainEqual({ id: PHANTOM_FLAGSHIP, type: "enemySurrendered" });
    expect(pending.state.progress[6].holodisk).toBe(false);
    expect(pending.state.economy.stardust).toBe(before);
    const restoredLatch = reload(pending);
    expect(restoredLatch.flightEvents).toEqual([]);
    expect(restoredLatch.state.progress[6]).toMatchObject({
      holodisk: true,
      questComplete: true,
    });
    expect(restoredLatch.state.economy.stardust).toBe(before + 100);
    expect(restoredLatch.state.achievements.defeats).toBe(defeats + 1);
    expect(restoredLatch.state.dialogue).toBeNull();
    // Model a save that already collected the previous 50-Stardust award.
    const previouslyPaid = structuredClone(restoredLatch.saveDocument());
    previouslyPaid.economy.stardust = before + 50;
    expect(relaunch(CONTENT, previouslyPaid).state.economy.stardust).toBe(before + 50);
    const settled = reload(restoredLatch);
    expect(settled.state.economy.stardust).toBe(before + 100);
    expect(settled.state.achievements.defeats).toBe(defeats + 1);

    hitEnemy(model, flagship, definition.hp * 2);
    expect(model.flightEvents.filter(({ type }) => type === "enemySurrendered")).toEqual([
      { id: PHANTOM_FLAGSHIP, type: "enemySurrendered" },
    ]);
    expect(flagship.enemy).toMatchObject({ hp: 8, surrendered: true });
    const surrenderHud = {
      captain: "Admiral Archie",
      hull: 8,
      id: PHANTOM_FLAGSHIP,
      maxHull: 160,
      surrendered: true,
    };
    expect(model.bossHud()).toMatchObject(surrenderHud);
    // The tracked story quest now sends Ada home, so the ship on screen needs no marker.
    expect(model.objective).toBe("Go home to Earth when ready");
    expect(
      model.targetMarkers(GAME_AREA, { readOnly: true }).some(({ id }) => id === PHANTOM_FLAGSHIP),
    ).toBe(false);
    expect(model.state.achievements.defeats).toBe(defeats + 1);
    expect(model.state.economy.stardust).toBe(before + 100);
    expect(model.state.progress[6]).toMatchObject({ holodisk: true, questComplete: true });
    expect(model.state.dialogue).toBeNull();
    expect(model.screen).toBe("space");

    // Saves load with the flagship's hull above its maximum or its surrender at another threshold.
    for (const [hp, surrendered] of [
      [definition.hp + 50, false],
      [16, true],
    ] as const) {
      const saved = structuredClone(model.saveDocument());
      const actor = saved.flight!.objects.find(({ id }) => id === PHANTOM_FLAGSHIP)!;
      actor.hp = actor.enemy!.hp = hp;
      if (!surrendered) {
        actor.enemy!.disabled = false;
        delete actor.enemy!.surrendered;
      }
      expect(represented(relaunch(CONTENT, saved), PHANTOM_FLAGSHIP)?.hp).toBe(
        Math.min(hp, definition.hp),
      );
    }
    model = reload(model);
    const resumed = represented(model, PHANTOM_FLAGSHIP)!;
    expect(resumed.enemy).toMatchObject({ hp: 8, surrendered: true });
    expect(model.bossHud()).toMatchObject(surrenderHud);
    expect(model.state.economy.stardust).toBe(before + 100);
    hitEnemy(model, resumed, definition.hp * 2);
    expect(resumed.hp).toBe(8);
    expect(model.flightEvents.some(({ type }) => type === "enemySurrendered")).toBe(false);
    expect(model.state.achievements.defeats).toBe(defeats + 1);
    clearPhantomTraffic(model.state.flight!);
    // A save from partway through the lines' older form opens them at the first page, and so does
    // the next flight in Phantom.
    const older = model.saveDocument();
    (older.flight!.phantom!.chatter as string[]).push("flagshipMemory", "flagshipStandDown");
    older.seenConversations.push("chapter:phantom:flagshipSurrender");
    const left = relaunch(CONTENT, JSON.stringify(older));
    expect(awaitStoryCall(left)).toBe("call:flagshipSurrender");
    expect(left.state.dialogue?.page).toBe(0);
    left.state.dialogue = null;
    left.state.flight!.dangerFor = 0;
    left.returnHome();
    readStory(left);
    left.startGalaxy(6);
    expect(awaitStoryCall(left)).toBe("call:flagshipSurrender");
    expect(awaitStoryCall(model)).toBe("call:flagshipSurrender");
    model.closeInteraction();
    model.turnCallPage(2);
    model = reload(model);
    expect(model.state.dialogue).toMatchObject({ context: "call:flagshipSurrender", page: 2 });
    model.converse("continue");
    expect(model.state.progress[6].phantom!.wavesGone).toBeUndefined();
    // The holodisk scene follows, and a reload keeps it.
    model = reload(model);
    expect(model.state.economy.stardust).toBe(before + 100);
    expect(model.storyView?.page.holodisk).toBe(true);
    const memory = CONTENT.premise.holodisk.memories[5]!;
    for (let page = 0; page < 9 && model.storyView?.page.text !== memory; page++) {
      model.storyNext();
    }
    expect(model.storyView?.page.text).toBe(memory);
    model.storyNext();
    expect(model.state.dialogue?.context).toBe("phantom.aftermath");
    expect(model.state.progress[6].phantom!.aftermathComplete).toBeUndefined();
    model.choose("continue");
    expect(model.state.progress[6].phantom!.aftermathComplete).toBe(true);
    expect(model.bossHud()).toBeNull();
    // Archie flies off, and a save on his way out resumes without him.
    model.step(0.05, idle);
    const leaving = represented(model, PHANTOM_FLAGSHIP)!;
    expect(Math.hypot(leaving.enemy!.velocity.x, leaving.enemy!.velocity.y)).toBeGreaterThan(0);
    model = reload(model);
    expect(represented(model, PHANTOM_FLAGSHIP) ?? null).toBeNull();
    expect(model.state.economy.stardust).toBe(before + 100);
    expect(model.state.dialogue).toBeNull();
    const site = worldStationsNear(
      flightStationContext(model.state.flight!),
      ECONOMY,
      6,
      100000,
      model.state.flight!.player,
    )[0]!;
    expect(site).toBeDefined();
    const station = ensureStation(CONTENT, site.id, model.state.flight!)!;
    travel(model, station);
    model.interact();
    expect(model.state.docked).toBe(site.id);
    expect(model.stationGreeting).toMatchObject({ count: 3, index: 0, keeper: "archie" });
    model.advanceGreeting();
    model.advanceGreeting();
    expect(model.stationGreeting?.index).toBe(2);
    model.undock();
    expect(storyLine(model)).toMatchObject({
      description: CONTENT.labels.questHomeDetail,
      text: "Go home to Earth when ready",
    });
    model.returnHome();
    const party = readStory(model);
    expect(party.some((page) => page.text.includes("I'd like to keep flying with you."))).toBe(
      true,
    );
    expect(model.state.progress[6].resolved).toBe(true);
    expect(storyLine(model)).toBeUndefined();
    const final = restoreSave(model.save());
    expect(final?.progress[6]).toEqual(model.state.progress[6]);

    model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, final);
    model.continueGame();
    expect(model.roomPage).toBe(true);
    model.storyChoose(0);
    const replay = model.storyView!.choices.findIndex(
      ({ label }) => label === CONTENT.chapters[6]!.earthTitle,
    );
    expect(replay).toBeGreaterThanOrEqual(0);
    model.storyChoose(replay);
    model.storySkip();
    expect(model.roomPage).toBe(true);
    expect(model.state.economy.stardust).toBe(before + 100);
    model.startGalaxy(6);
    model.step(0.000001, idle);
    expect(model.state.flight).toMatchObject({ galaxy: 6, phantom: { phase: "departed" } });
    expect(represented(model, PHANTOM_FLAGSHIP)).toBeUndefined();
    expect(model.state.progress[6].holodisk).toBe(true);
    expect(model.state.economy.stardust).toBe(before + 100);

    // A reset Phantom plays its whole route again, on a seed whose waves need no wait for room.
    seedLaunches(7919);
    let next = openResetGalaxy(CONTENT, supportEntropy, SAVE_RESTORE, final!);
    expect(next.state.economy.stardust).toBe(before + 100);
    expect(next.state.progress[6].holodisk).toBe(false);
    next = reachFlagship(next);
    const nextFlagship = represented(next, PHANTOM_FLAGSHIP)!;
    travel(next, { x: nextFlagship.x + 300, y: nextFlagship.y });
    clearPhantomTraffic(next.state.flight!);
    const beforeSecondSurrender = next.state.economy.stardust;
    hitEnemy(next, nextFlagship, definition.hp * 2);
    expect(next.state.progress[6]).toMatchObject({ holodisk: true, questComplete: true });
    expect(next.state.economy.stardust).toBe(beforeSecondSurrender + 100);
    expect(reload(next).state.economy.stardust).toBe(beforeSecondSurrender + 100);
  });
});
