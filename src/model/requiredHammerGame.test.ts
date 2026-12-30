import { describe, expect, it } from "vitest";

import { SUNFLOWER_BOSS_CUES, SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { SALVAGER_HAMMER_LINES } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import {
  beatHammerFixture,
  completeSunflowerChapter,
  readCards,
  useAtSunflowerPlace,
} from "../testing/sunflowerStory.fixture.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import {
  activateRequiredRoute,
  ensureDestination,
  ensureStation,
  routeBlocked,
  syncFlightRegion,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { newProgress } from "./progress.ts";
import { dueCaptain } from "./requiredCaptains.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { GalaxyProgress } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const { id } = SUNFLOWER_CAPITAL_BOSS;
const [BEAT, DELIVER, HOME] = CONTENT.chapters[1]!.objectives.slice(3);

const progressOf = (model: GameModel) => model.state.progress[1];
const step = (model: GameModel) => model.step(0.001, idle);
const place = (model: GameModel) => model.map!.places.find((at) => at.id === id);
const storyTarget = (model: GameModel) => {
  const quest = model.map!.quests.find(({ kind }) => kind === "story")!;
  return "target" in quest ? quest.target : undefined;
};

/** Ada by the salvagers, Patch's talk open, by the story's own exchanges. */
function atPatch(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  for (const at of ["growers", "workshop"]) {
    useAtSunflowerPlace(model, at);
    readCards(model);
  }
  expect(progressOf(model).capitalBoss).toBeUndefined();
  expect(place(model)).toBeUndefined();
  useAtSunflowerPlace(model, "salvagers");
  return model;
}

/** An earlier save's spare-parts leg: the parts aboard and Hammer never placed. */
function earlierParts(progress: Partial<GalaxyProgress> = {}, entropy = supportEntropy): GameModel {
  const model = new GameModel(CONTENT, entropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.rivetGift = true;
  model.startGalaxy(1);
  Object.assign(progressOf(model), {
    introduced: true,
    known: ["growers", "workshop", "salvagers"],
    questItem: "parts",
    stage: 3,
    ...progress,
  } satisfies Partial<GalaxyProgress>);
  model.state.dialogue = null;
  model.state.flight!.dangerFor = 0;
  return model;
}

/** Ada at rest in Talk range of the workshop, whatever holds the way there. */
function flyToWorkshop(model: GameModel): void {
  const flight = model.state.flight!;
  const { x, y } = ensureDestination(CONTENT, "workshop", flight);
  flight.player = { x, y: y + 130 };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  flight.dangerFor = 0;
}

/** The workshop's own guard beaten, as a save from before Hammer's step can still hold it. */
function clearGuard(model: GameModel): void {
  const flight = model.state.flight!;
  flight.objects = flight.objects.filter(({ routeId }) => routeId !== "workshop");
  flight.world.notables["route:workshop"] = null;
}

function deliver(model: GameModel): void {
  flyToWorkshop(model);
  expect(model.useTarget).toEqual({ action: "deliver", id: "workshop" });
  model.interact();
  expect(model.state.dialogue?.context).toBe("deliveryComplete");
  expect(progressOf(model)).toMatchObject({ holodisk: true, questComplete: true, stage: 4 });
}

describe("Sunflower's required captain", () => {
  const site = { x: 0, y: 0 };

  it.each<[string, Partial<GalaxyProgress>, boolean]>([
    ["before its step", { stage: 2 }, false],
    ["at its step", { stage: 3 }, true],
    ["fighting", { capitalBoss: { phase: "active", site }, stage: 3 }, true],
    ["beaten", { capitalBoss: { outcome: "defeated", phase: "resolved", site }, stage: 3 }, false],
    ["without room", { captainReleased: true, stage: 3 }, false],
    ["past its step", { questComplete: true, stage: 4 }, false],
  ])("%s", (_when, progress, due) => {
    expect(dueCaptain(1, { ...newProgress(), ...progress })?.id).toBe(due ? id : undefined);
  });

  it("comes with Patch's parts, holds the delivery, and opens it once beaten", () => {
    const model = atPatch();
    const flight = model.state.flight!;
    expect(progressOf(model).capitalBoss?.phase).toBe("active");
    const patch = model.state.dialogue!;
    const talk = () => interactionCopy({ galaxy: 1, progress: progressOf(model) }, patch).lines;
    expect(talk().slice(-3, -1)).toEqual(SALVAGER_HAMMER_LINES);
    expect(talk().at(-1)?.text).toBe("Which way will you fly?");
    model.choose("continue");

    expect(model.objective).toBe(BEAT);
    expect(storyTarget(model)).toBe(id);
    expect(model.map!.quests.find(({ kind }) => kind === "story")).toMatchObject({
      description: CONTENT.labels.questHammerDetail,
    });
    expect(place(model)).toMatchObject({ label: "Hammer", objective: true });
    expect(place(model)).not.toHaveProperty("optionalEncounter");
    expect(model.map!.places.find((at) => at.id === "workshop")).toMatchObject({
      objective: false,
    });
    expect(model.targetMarkers(GAME_AREA).find((marker) => marker.id === id)).toMatchObject({
      taskCategory: "story",
      trackedLabel: "Hammer",
    });

    flyToWorkshop(model);
    expect(model.useTarget?.action).not.toBe("deliver");
    model.interact();
    expect(progressOf(model)).toMatchObject({ questComplete: false, stage: 3 });

    beatHammerFixture(model);
    expect(model.conversation).toMatchObject(SUNFLOWER_BOSS_CUES.resolved);
    expect(model.objective).toBe(DELIVER);
    expect(storyTarget(model)).toBe("workshop");
    expect(place(model)).toBeUndefined();
    expect(capitalBossActor(flight, SUNFLOWER_CAPITAL_BOSS.cacheId)).toBeTruthy();
    expect(talk()).not.toContainEqual(SALVAGER_HAMMER_LINES[0]);
    deliver(relaunch(CONTENT, model.save()));
  });

  it("comes after the growers on the way past them", () => {
    const model = atPatch();
    model.choose("viaGrowers");
    expect(model.objective).toBe(BEAT);
    expect(storyTarget(model)).toBe("growers");
    expect(place(model)).toMatchObject({ objective: false });
    expect(place(model)).not.toHaveProperty("optionalEncounter");
    const flight = model.state.flight!;
    flight.player = { ...progressOf(model).requiredSites!.growers! };
    syncFlightRegion(CONTENT, flight);
    step(model);
    expect(progressOf(model).sunflowerViaGrowers).toBeUndefined();
    expect(storyTarget(model)).toBe(id);
  });

  it("waits with its escorts though the next flight starts 600 from it", () => {
    const model = earlierParts();
    step(model);
    const flight = model.state.flight!;
    const boss = capitalBossActor(flight, id)!;
    const [station] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40_000,
      flight.player,
    );
    const crew = stationPopulationObjects(flight).filter(
      (object) => object.id === id || object.enemy?.escortOf === id,
    );
    const by = { x: station!.x + 600 - boss.x, y: station!.y - boss.y };
    for (const ship of crew) {
      const { home, position } = ship.enemy!;
      for (const at of [ship, home, position]) {
        at.x += by.x;
        at.y += by.y;
      }
    }
    progressOf(model).stations = [station!.id];
    flight.player = { x: station!.x, y: station!.y };
    model.state.dialogue = null;
    flight.dangerFor = 0;
    model.returnHome();
    expect(progressOf(model).capitalBoss?.phase).toBe("away");

    const next = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    next.startGalaxy(1);
    step(next);
    const started = next.state.flight!;
    const waiting = capitalBossActor(started, id)!;
    expect(started.arrivals).toHaveLength(1);
    expect(worldDistance(flightWorldContext(started), waiting, started.player)).toBeCloseTo(600, 0);
    expect(progressOf(next).capitalBoss?.phase).toBe("active");
    expect(
      stationPopulationObjects(started).filter(({ enemy }) => enemy?.escortOf === id),
    ).toHaveLength(crew.length - 1);
  });

  it("waits, still required, after an emergency jump in the fight", () => {
    const model = earlierParts();
    step(model);
    const flight = model.state.flight!;
    const { site } = progressOf(model).capitalBoss!;
    const hammer = capitalBossActor(flight, id)!;
    flight.player = { x: hammer.x + 300, y: hammer.y };
    endArrivalGrace(flight);
    step(model);
    expect(model.bossHud()).toMatchObject({ id });
    // Continue in the fight goes on with it.
    expect(relaunch(CONTENT, model.save()).bossHud()).toMatchObject({ id });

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
    expect(progressOf(model)).toMatchObject({
      capitalBoss: { phase: "away", site },
      questComplete: false,
      questItem: "parts",
      stage: 3,
    });

    const next = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    next.startGalaxy(1);
    step(next);
    expect(progressOf(next).capitalBoss).toMatchObject({ phase: "active", site });
    expect(next.objective).toBe(BEAT);
    beatHammerFixture(next);
    deliver(next);
  });

  it("goes on without a fight in a galaxy with no room for it", () => {
    const model = relaunch(CONTENT, earlierParts({ captainReleased: true }).save());
    step(model);
    expect(progressOf(model).capitalBoss).toBeUndefined();
    expect(model.objective).toBe(DELIVER);
    clearGuard(model);
    deliver(model);
    step(model);
    expect(progressOf(model).capitalBoss).toBeUndefined();
  });

  it("says Gameplay's lines", () => {
    const copy = gameplayDoc("player-copy.md").replace(/\s+/gu, " ");
    for (const text of [
      ...SALVAGER_HAMMER_LINES.map((line) => line.text),
      SUNFLOWER_BOSS_CUES.approachAfter.text,
      SUNFLOWER_BOSS_CUES.resolved.text,
      SUNFLOWER_BOSS_CUES.resolvedAfter.text,
      BEAT!,
    ]) {
      expect(copy).toContain(text);
    }
    expect(gameplayDoc("quests.md")).toContain(CONTENT.labels.questHammerDetail);
  });

  it("has a site near the workshop in every galaxy tried", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const model = earlierParts({}, () => seed * 7919);
      step(model);
      const { capitalBoss, captainReleased, requiredSites } = progressOf(model);
      expect(captainReleased, `seed ${seed}`).toBeUndefined();
      expect(capitalBoss?.phase, `seed ${seed}`).toBe("active");
      const flight = model.state.flight!;
      const hammer = capitalBossActor(flight, id)!;
      expect(
        worldDistance(flightWorldContext(flight), hammer, requiredSites!.workshop!),
        `seed ${seed}`,
      ).toBeLessThan(4300);
    }
  }, 20_000);
});

describe("an earlier Sunflower save", () => {
  it.each([["alive"], ["destroyed"]])(
    "with the parts aboard and the workshop's guard %s gets Hammer at once",
    (guard) => {
      const model = earlierParts();
      const flight = model.state.flight!;
      expect(activateRequiredRoute(CONTENT, "workshop", flight).status).toMatch(/created|existing/);
      if (guard === "destroyed") {
        clearGuard(model);
      }
      const loaded = relaunch(CONTENT, model.save());
      expect(progressOf(loaded)).toMatchObject({
        capitalBoss: { phase: "active" },
        questItem: "parts",
        stage: 3,
      });
      expect(loaded.objective).toBe(BEAT);
      beatHammerFixture(loaded);
      expect(routeBlocked("workshop", loaded.state.flight!)).toBe(guard === "alive");
      clearGuard(loaded);
      deliver(loaded);
    },
  );

  it("docked at a station gets Hammer without leaving it", () => {
    const model = earlierParts();
    const flight = model.state.flight!;
    const [station] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40_000,
      flight.player,
    );
    progressOf(model).stations.push(station!.id);
    ensureStation(CONTENT, station!.id, flight);
    flight.player = { x: station!.x, y: station!.y };
    flight.velocity = { x: 0, y: 0 };
    model.interact();
    expect(model.state.docked).toBe(station!.id);
    expect(progressOf(model).capitalBoss).toBeUndefined();
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.docked).toBe(station!.id);
    expect(progressOf(loaded).capitalBoss?.phase).toBe("active");
    expect(loaded.objective).toBe(BEAT);
  });

  it("between flights gets Hammer on the next one", () => {
    const model = earlierParts();
    model.returnHome();
    const next = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    next.startGalaxy(1);
    expect(progressOf(next).capitalBoss?.phase).toBe("active");
    expect(next.objective).toBe(BEAT);
  });

  it("with the quest finished keeps the holodisk, and Hammer as an extra encounter", () => {
    const model = atPatch();
    readCards(model);
    const { capitalBoss } = progressOf(model);
    Object.assign(progressOf(model), {
      holodisk: true,
      questComplete: true,
      questItem: null,
      stage: 4,
    });
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded)).toMatchObject({ capitalBoss, holodisk: true, questComplete: true });
    expect(loaded.objective).toBe(HOME);
    expect(place(loaded)).toMatchObject({ objective: false, optionalEncounter: true });
  });

  it("with Hammer beaten keeps it beaten", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    completeSunflowerChapter(model);
    const beaten = progressOf(model).capitalBoss;
    expect(beaten).toMatchObject({ outcome: "defeated", phase: "resolved" });
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded).capitalBoss).toEqual(beaten);
    expect(loaded.objective).toBe(HOME);
  });

  it("is refused with Hammer's record at a step that cannot have it", () => {
    const model = earlierParts();
    step(model);
    const broken = (change: Partial<GalaxyProgress>) => {
      const save = structuredClone(model.saveDocument());
      Object.assign(save.progress[1], change);
      return restoreSave(save);
    };
    expect(broken({})).not.toBeNull();
    expect(broken({ questItem: "toolkit", stage: 2 })).toBeNull();
    expect(broken({ questComplete: true })).toBeNull();
    expect(broken({ questItem: null, stage: 4 })).toBeNull();
  });
});
