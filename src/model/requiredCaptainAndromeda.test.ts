import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_SEARCH_LINES,
  LAMP_LIT_CUE,
  LAMP_PROMPTS,
} from "../data/andromeda.ts";
import { BOSS_ESCORTS } from "../data/bossEscorts.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { besideLostShip, lightLane } from "../testing/andromedaStory.fixture.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { beatBossFixture } from "../testing/cartwheel.fixture.ts";
import { relaunch } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import { ANDROMEDA_REDACT_CUES } from "./andromeda/index.ts";
import { worldNearestSettlerStation } from "./andromeda/places/index.ts";
import { chooseAndromeda, useAndromeda } from "./andromeda/runtime.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import { ensureDestination, placedDestination, reserveRequiredSites } from "./flight/index.ts";
import { projectBossCue } from "./game/bossCues.ts";
import { prepareRedact } from "./game/capitalBossPlacement.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { captainPlaceName, dueCaptain } from "./requiredCaptains.ts";
import { routeGuardEvidence } from "./routeGuardEvidence.ts";
import { flightStationContext } from "./stations/index.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const [first, second] = ANDROMEDA_LOST_SHIPS;
const { id, relayId } = ANDROMEDA_REDACT;
const { objectives } = CONTENT.chapters[5]!;
const [, , , , SEARCH, , PARTS] = objectives;

const progressOf = (model: GameModel) => model.state.progress[5];
const step = (model: GameModel) => model.step(0.001, idle);
const crewOf = (flight: FlightState, boss: string) =>
  stationPopulationObjects(flight).filter(({ enemy }) => enemy?.escortOf === boss);
const place = (model: GameModel, at: string = id) => model.map!.places.find((p) => p.id === at);

/** Pip has just owned up, and Ada has yet to help `helped` fewer ships than there are. */
function searching(helped: 0 | 1 | 2, seed = 11): GameModel {
  const model = new GameModel(CONTENT, () => seed, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.startGalaxy(5);
  const flight = model.state.flight!;
  const progress = progressOf(model);
  const station = worldNearestSettlerStation(flightStationContext(flight), ECONOMY, flight.player);
  Object.assign(progress, { andromeda: { station: station.id }, introduced: true, stage: 3 });
  const context = { content: CONTENT, flight, progress };
  chooseAndromeda(context, useAndromeda(context, station.id)!.dialogue!, "continue");
  progress.andromeda!.lostShipsHelped = helped;
  return model;
}

/** A save made while a guard frigate held the second ship: nothing of Broad Wing in it. */
function frigateSave(): GameModel {
  const model = searching(1);
  const flight = model.state.flight!;
  reserveRequiredSites(CONTENT, progressOf(model), [second], flight);
  ensureDestination(CONTENT, second, flight);
  expect(routeGuardEvidence(flight, second).status).toBe("admitted");
  return model;
}

function helpSecondShip(model: GameModel): void {
  besideLostShip(model, second);
  expect(model.useTarget).toEqual({ action: "talk", id: second });
  model.interact();
  model.choose("continue");
  lightLane(model);
  expect(progressOf(model).andromeda!.lostShipsHelped).toBe(2);
  expect(model.objective).toBe(PARTS);
}

describe("Andromeda's required Broad Wing", () => {
  it("is absent until the second ship's call, then comes at once and holds the ship", () => {
    const model = searching(0);
    step(model);
    expect(progressOf(model).redact).toBeUndefined();
    expect(model.objective).toBe(SEARCH);
    besideLostShip(model, first);
    model.interact();
    model.choose("continue");
    expect(progressOf(model).redact).toBeUndefined();
    lightLane(model);
    expect(progressOf(model).redact?.phase).toBe("active");
    expect(model.objective).toBe(SEARCH);
    const map = place(model);
    expect(map).toMatchObject({ label: "Broad Wing", objective: true, taskCategory: "story" });
    expect(map).not.toHaveProperty("optionalEncounter");
    expect(place(model, second)).toMatchObject({ objective: false, taskCategory: "story" });
    expect(model.targetMarkers(GAME_AREA).find((marker) => marker.id === id)).toMatchObject({
      taskCategory: "story",
      trackedLabel: "Broad Wing",
    });
    expect(captainPlaceName(id)).toBe("Broad Wing");
    const flight = model.state.flight!;
    expect(routeGuardEvidence(flight, second).status).toBe("unknown");

    // The ship's Talk stays closed beside it while Broad Wing lives.
    const ship = placedDestination(flight, second)!;
    flight.player = { x: ship.x, y: ship.y + 100 };
    step(model);
    expect(model.useTarget).toBeUndefined();
    expect(progressOf(model).known).not.toContain(second);
    expect(restoreSave(model.save())).not.toBeNull();
  });

  it("opens the pilot's talk and reveals the relay once beaten, and stays beaten to the end", () => {
    const model = searching(1);
    step(model);
    beatBossFixture(CONTENT, id, model);
    expect(progressOf(model)).toMatchObject({ redact: { phase: "resolved" }, stage: 4 });
    expect(progressOf(model).known).toContain(relayId);
    expect(place(model, second)).toMatchObject({ objective: true });
    expect(projectBossCue(progressOf(model), 5)?.lines).toEqual([
      ANDROMEDA_REDACT_CUES.resolved,
      ANDROMEDA_REDACT_CUES.resolvedAfter,
    ]);
    helpSecondShip(model);
    expect(projectBossCue(progressOf(model), 5)?.lines).toEqual([
      ANDROMEDA_REDACT_CUES.resolvedAfter,
    ]);
    Object.assign(progressOf(model), { questItem: "beaconParts", stage: 5 });
    const loaded = relaunch(CONTENT, model.save());
    expect(progressOf(loaded)).toMatchObject({ redact: { phase: "resolved" }, stage: 5 });
    expect(place(loaded, relayId)).toBeDefined();
  });

  it("waits, still required, after an emergency jump in the fight", () => {
    const model = searching(1);
    step(model);
    const flight = model.state.flight!;
    const { site } = progressOf(model).redact!;
    const boss = capitalBossActor(flight, id)!;
    flight.player = { x: boss.x + 300, y: boss.y };
    endArrivalGrace(flight);
    step(model);
    expect(model.bossHud()).toMatchObject({ id });
    flight.shield = CONTENT.tuning.hazardDamage;
    flight.shots.push({
      damage: 100,
      enemy: true,
      hitIds: [],
      id: "last-hit",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      ...flight.player,
    });
    model.step(0.01, idle);
    expect(model.state.flight).toBeNull();
    expect(progressOf(model)).toMatchObject({ redact: { phase: "away", site }, stage: 4 });

    const next = new GameModel(CONTENT, () => 11, SAVE_RESTORE, model.save());
    next.startGalaxy(5);
    step(next);
    expect(progressOf(next)).toMatchObject({ redact: { phase: "active", site }, stage: 4 });
    expect(place(next)).toMatchObject({ objective: true });
    helpSecondShip(next);
  });

  it("comes with its escorts though Ada's flight started 600 from the lost ship", () => {
    const model = searching(1);
    const flight = model.state.flight!;
    const ship = progressOf(model).requiredSites![second]!;
    flight.arrivals = [{ x: ship.x + 600, y: ship.y }];
    step(model);
    expect(progressOf(model).captainReleased).toBeUndefined();
    expect(progressOf(model).redact?.phase).toBe("active");
    expect(crewOf(flight, id)).toHaveLength(BOSS_ESCORTS.get(id)!.initial);
  });

  it("goes on without a fight in a galaxy with no room for it", () => {
    const model = searching(1);
    const flight = model.state.flight!;
    const progress = progressOf(model);
    const crowd = { hp: 1, id: "crowd", kind: "pickup", radius: 4000 } as const;
    flight.objects.push({ ...progress.requiredSites![second]!, ...crowd });
    prepareRedact(
      { cells: new WeakMap(), content: CONTENT },
      { content: CONTENT, flight, progress },
    );
    expect(progress.captainReleased).toBe(true);
    flight.objects = flight.objects.filter((object) => object.id !== crowd.id);
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded).redact).toBeUndefined();
    expect(place(loaded, second)).toMatchObject({ objective: true });
    helpSecondShip(loaded);
  });

  it("says Gameplay's lines", () => {
    const copy = gameplayDoc("player-copy.md").replace(/\s+/gu, " ");
    const { approach, resolved, resolvedAfter } = ANDROMEDA_REDACT_CUES;
    for (const { text } of [
      approach,
      resolved,
      resolvedAfter,
      ...Object.values(ANDROMEDA_SEARCH_LINES).flat(),
      ...Object.values(LAMP_PROMPTS).flat(),
      LAMP_LIT_CUE.line,
    ]) {
      expect(copy).toContain(text);
    }
  });

  it.each([1, 2, 3, 4, 5, 6])("has a site by the lost ship on seed %i", (seed) => {
    const model = searching(1, seed * 7919);
    step(model);
    expect(progressOf(model).captainReleased).toBeUndefined();
    const { site } = progressOf(model).redact!;
    const ship = progressOf(model).requiredSites![second]!;
    expect(Math.hypot(site.x - ship.x, site.y - ship.y)).toBeLessThan(2000);
    expect(capitalBossActor(model.state.flight!, id)).toBeTruthy();
  });
});

describe("an earlier save", () => {
  it.each([["alive"], ["destroyed"]])(
    "with the second ship's guard frigate %s meets Broad Wing in its place",
    (guard) => {
      const model = frigateSave();
      if (guard === "destroyed") {
        const flight = model.state.flight!;
        const evidence = routeGuardEvidence(flight, second);
        if (evidence.status === "admitted") {
          hit(CONTENT, evidence.guard.enemy!.hp, null, evidence.guard, flight, []);
        }
        progressOf(model).known.push(second);
      }
      const loaded = relaunch(CONTENT, model.save());
      const flight = loaded.state.flight!;
      expect(progressOf(loaded)).toMatchObject({ redact: { phase: "active" }, stage: 4 });
      expect(routeGuardEvidence(flight, second).status).not.toBe("admitted");
      expect(flight.objects.some(({ enemy }) => enemy?.escortOf === `route:${second}`)).toBe(false);
      expect(restoreSave(loaded.save())).not.toBeNull();
      helpSecondShip(loaded);
    },
  );

  it("made between flights at the second ship's call meets Broad Wing on the next flight", () => {
    const model = searching(1);
    model.state.flight!.dangerFor = 0;
    model.returnHome();
    expect(progressOf(model).redact).toBeUndefined();
    const next = new GameModel(CONTENT, () => 11, SAVE_RESTORE, model.save());
    next.startGalaxy(5);
    expect(progressOf(next).redact?.phase).toBe("active");
    helpSecondShip(next);
  });

  it("with the second pilot's talk open finishes it and leaves Broad Wing an extra encounter", () => {
    const model = searching(1);
    progressOf(model).captainReleased = true;
    ensureDestination(CONTENT, second, model.state.flight!);
    besideLostShip(model, second);
    model.interact();
    delete progressOf(model).captainReleased;
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.dialogue?.context).toBe(`andromeda:${second}`);
    loaded.choose("continue");
    lightLane(loaded);
    expect(progressOf(loaded).andromeda!.lostShipsHelped).toBe(2);
    expect(loaded.objective).toBe(PARTS);
    expect(place(loaded)).toMatchObject({ objective: false, optionalEncounter: true });
    expect(restoreSave(loaded.save())).not.toBeNull();
  });

  it("with both ships helped goes on without Broad Wing until the quest is done", () => {
    const loaded = relaunch(CONTENT, searching(2).save());
    step(loaded);
    expect(progressOf(loaded).redact).toBeUndefined();
    expect(loaded.objective).toBe(PARTS);
  });

  it("with the galaxy finished keeps the disk and Broad Wing an extra encounter", () => {
    const model = searching(2);
    const finished = { holodisk: true, questComplete: true, stage: 6 };
    Object.assign(progressOf(model), finished);
    let loaded = relaunch(CONTENT, model.save());
    step(loaded);
    const { redact } = progressOf(loaded);
    expect(redact?.phase).toBe("active");
    loaded = relaunch(CONTENT, loaded.save());
    step(loaded);
    expect(progressOf(loaded)).toMatchObject({ ...finished, redact });
    expect(place(loaded)).toMatchObject({ objective: false, optionalEncounter: true });
    beatBossFixture(CONTENT, id, loaded);
    loaded = relaunch(CONTENT, loaded.save());
    expect(progressOf(loaded)).toMatchObject({ ...finished, redact: { phase: "resolved" } });
  });

  it("is refused with Broad Wing met out of turn", () => {
    const model = searching(1);
    step(model);
    const saved = model.save();
    expect(restoreSave(saved)).not.toBeNull();
    const altered = (change: Partial<GalaxyProgress>) => {
      const document = JSON.parse(saved);
      Object.assign(document.progress[5], change);
      return restoreSave(document);
    };
    const { andromeda } = progressOf(model);
    expect(altered({ stage: 3 })).toBeNull();
    expect(altered({ andromeda: { ...andromeda, lostShipsHelped: 0 } })).toBeNull();
    expect(altered({ stage: 6 })).toBeNull();
    expect(altered({ known: [relayId] })).toBeNull();
    expect(dueCaptain(5, progressOf(model))?.id).toBe(id);
  });
});
