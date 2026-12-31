import { describe, expect, it } from "vitest";

import { BOSS_ESCORTS } from "../data/bossEscorts.ts";
import { NEEDLE_CADENCE } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { NEEDLE } from "../data/needle.ts";
import { NEEDLE_LEARNING } from "../data/needleCopy.ts";
import { enemyPerception } from "../data/ranges.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import { beatCrossbowFixture } from "../testing/needle.fixture.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureDestinationAt, placedDestination, spawnChapterEnemy } from "./flight/index.ts";
import { projectBossCue } from "./game/bossCues.ts";
import { prepareNeedleBoss } from "./game/capitalBossPlacement.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldSyncFlightRegion } from "./geography.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { inNeedleChannel, needleChainCourses, needleCourses } from "./needle/index.ts";
import { NEEDLE_CADENCE_CUES } from "./needle/runtime/index.ts";
import { captainWaypoint } from "./requiredCaptains.ts";
import type { GalaxyProgress } from "./types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const { id } = NEEDLE_CADENCE;
const { nextSteps, objectives } = CONTENT.chapters[4]!;
const [EYE, BEAT, COLLECT, HOME] = objectives.slice(5);

const progressOf = (model: GameModel) => model.state.progress[4];
const step = (model: GameModel) => model.step(0.001, idle);
const eyeOf = (model: GameModel) => needleCourses(model.state.flight!)!.eye;
const bossOf = (model: GameModel) => capitalBossActor(model.state.flight!, id);
const place = (model: GameModel, at: string) => model.map!.places.find((entry) => entry.id === at);
const disk = (model: GameModel) => placedDestination(model.state.flight!, "holodisk");

/** Ada at the Eye's last gate with `eyeLit` gates lit, before the next step of flight. */
function atEye(eyeLit: number, progress: Partial<GalaxyProgress> = {}, seed = 173): GameModel {
  const model = new GameModel(CONTENT, () => seed, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const galaxy of Object.values(model.state.progress)) {
    galaxy.opened = true;
  }
  model.startGalaxy(4);
  Object.assign(progressOf(model), { introduced: true, ...progress });
  Object.assign(progressOf(model).needle!, {
    approach: "independent",
    bobbinLit: 3,
    braidLit: 5,
    briefed: true,
    eyeLit,
    met: true,
    practiceLit: NEEDLE.practiceGates,
    practiceThanked: true,
  });
  moveTo(model, eyeOf(model).gates.at(-1)!.point);
  return model;
}

function moveTo(model: GameModel, { x, y }: { x: number; y: number }): void {
  const flight = model.state.flight!;
  flight.player = { x, y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
}

/** Puts Ada 300 from Crossbow, on its side away from the Eye. */
function meetBoss(model: GameModel): void {
  const boss = bossOf(model)!;
  const exit = eyeOf(model).path.at(-1)!;
  const away = worldDelta(flightWorldContext(model.state.flight!), exit, boss);
  const scale = 300 / Math.hypot(away.x, away.y);
  moveTo(model, { x: boss.x + away.x * scale, y: boss.y + away.y * scale });
  expect(inNeedleChannel({}, eyeOf(model), model.state.flight!.player)).toBe(false);
}

/** Ada holds her place for a time, her shield kept full. */
function hold(model: GameModel, seconds: number): void {
  const flight = model.state.flight!;
  const at = { ...flight.player };
  for (let time = 0; time < seconds; time += 0.05) {
    flight.player = { ...at };
    flight.shield = model.shieldMax;
    model.step(0.05, idle);
  }
}

/** An earlier version's save, whose holodisk came with the last gate. */
function withDisk(model: GameModel): GameModel {
  const flight = model.state.flight!;
  ensureDestinationAt(CONTENT, "holodisk", eyeOf(model).holodisk, flight);
  progressOf(model).known.push("holodisk");
  return model;
}

function collect(model: GameModel): void {
  moveTo(model, eyeOf(model).holodisk);
  step(model);
  model.interact();
  expect(model.state.dialogue?.context).toBe("needle.collect");
  model.choose("continue");
  expect(progressOf(model)).toMatchObject({ holodisk: true, questComplete: true });
}

describe("Needle's required Crossbow", () => {
  it("is absent until the Eye's last gate is lit", () => {
    const model = atEye(NEEDLE.eyeGates - 1);
    step(model);
    expect(progressOf(model).capitalBoss).toBeUndefined();
    expect(stationPopulationObjects(model.state.flight!).some(({ id }) => /exit/u.test(id))).toBe(
      false,
    );
    expect(model.objective).toBe(EYE);
  });

  it("holds the disk beyond the exit as the quest's destination until it is beaten", () => {
    const model = atEye(NEEDLE.eyeGates);
    step(model);
    const progress = progressOf(model);
    expect(progress.capitalBoss?.phase).toBe("active");
    expect(model.objective).toBe(BEAT);
    expect(nextSteps[objectives.indexOf(BEAT!)]).toBe("Beat Crossbow");
    expect(nextSteps).toHaveLength(objectives.length);
    expect(place(model, id)).toMatchObject({ label: "Crossbow", objective: true });
    expect(place(model, id)).not.toHaveProperty("optionalEncounter");
    expect(captainWaypoint(model.state.flight!, progress)).toMatchObject({ id });
    expect(model.targetMarkers(GAME_AREA).find((marker) => marker.id === id)).toMatchObject({
      onScreen: false,
      taskCategory: "story",
      trackedLabel: "Crossbow",
    });
    step(model);
    expect(disk(model)).toBeUndefined();
    expect(progress.known).not.toContain("holodisk");
    expect(place(model, "holodisk")).toBeUndefined();

    beatCrossbowFixture(CONTENT, model);
    expect(model.objective).toBe(COLLECT);
    expect(disk(model)).toMatchObject(eyeOf(model).holodisk);
    expect(place(model, "holodisk")).toMatchObject({ objective: true });
    expect(place(model, id)).toBeUndefined();
    collect(model);
    expect(model.objective).toBe(HOME);
  });

  it("is named by Astra as it appears, once", () => {
    const model = atEye(NEEDLE.eyeGates);
    let shown = 0;
    let showing = false;
    for (let time = 0; time < 8; time += 0.05) {
      model.step(0.05, idle);
      const now = model.conversation?.text === NEEDLE_LEARNING.crossbow;
      shown += Number(now && !showing);
      showing = now;
    }
    expect(shown).toBe(1);
  });

  it("stays idle while Ada is in the Eye's channel, until she leaves it or hits its crew", () => {
    const start = () => {
      const model = atEye(NEEDLE.eyeGates);
      step(model);
      const { path } = eyeOf(model);
      moveTo(model, path.at(-2)!);
      const flight = model.state.flight!;
      endArrivalGrace(flight);
      expect(inNeedleChannel({}, eyeOf(model), flight.player)).toBe(true);
      expect(worldDistance(flightWorldContext(flight), flight.player, bossOf(model)!)).toBeLessThan(
        enemyPerception(4),
      );
      return model;
    };
    const waiting = start();
    hold(waiting, 3);
    expect(bossOf(waiting)!.enemy!.engaged).toBe(false);
    meetBoss(waiting);
    hold(waiting, 1);
    expect(bossOf(waiting)!.enemy!.engaged).toBe(true);

    const hit = start();
    const target = bossOf(hit)!;
    const flight = hit.state.flight!;
    flight.shots.push({
      damage: 1,
      enemy: false,
      hitIds: flight.objects.filter((object) => object !== target).map((object) => object.id),
      id: "first-hit",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: target.x,
      y: target.y,
    });
    hold(hit, 1);
    expect(bossOf(hit)!.enemy!.engaged).toBe(true);
  });

  it("waits, still required, after an emergency jump in the fight", () => {
    const model = atEye(NEEDLE.eyeGates);
    step(model);
    const flight = model.state.flight!;
    const { site } = progressOf(model).capitalBoss!;
    meetBoss(model);
    endArrivalGrace(flight);
    hold(model, 0.2);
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
    expect(progressOf(model)).toMatchObject({
      capitalBoss: { phase: "away", site },
      holodisk: false,
      needle: { eyeLit: NEEDLE.eyeGates },
    });
    const next = new GameModel(CONTENT, () => 301, SAVE_RESTORE, model.save());
    next.startGalaxy(4);
    step(next);
    expect(progressOf(next).capitalBoss).toMatchObject({ phase: "active", site });
    expect(next.objective).toBe(BEAT);
    expect(disk(next)).toBeUndefined();
    beatCrossbowFixture(CONTENT, next);
    collect(next);
  });

  it("comes to its usual site though Ada's flight started 600 from it", () => {
    const usual = atEye(NEEDLE.eyeGates);
    step(usual);
    const { site } = progressOf(usual).capitalBoss!;
    const model = atEye(NEEDLE.eyeGates);
    model.state.flight!.arrivals = [{ x: site.x + 600, y: site.y }];
    step(model);
    expect(progressOf(model).capitalBoss).toMatchObject({ phase: "active", site });
  });

  it("opens the disk without a fight or a line in a galaxy with no room for it", () => {
    const model = atEye(NEEDLE.eyeGates);
    const flight = model.state.flight!;
    const crowd = { hp: 1, id: "crowd", kind: "pickup", radius: 20_000 } as const;
    flight.objects.push({ ...flight.player, ...crowd });
    prepareNeedleBoss(
      { cells: new WeakMap(), content: CONTENT },
      { content: CONTENT, flight, progress: progressOf(model) },
    );
    flight.objects = flight.objects.filter((object) => object.id !== crowd.id);
    step(model);
    const progress = progressOf(model);
    expect(progress).toMatchObject({ captainReleased: true });
    expect(progress.capitalBoss).toBeUndefined();
    expect(model.state.flight!.needle!.chatter).toEqual([]);
    expect(model.objective).toBe(COLLECT);
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded).capitalBoss).toBeUndefined();
    collect(loaded);
  });

  it("says Gameplay's lines, and not that the disk is there once Ada has it", () => {
    const copy = gameplayDoc("player-copy.md").replace(/\s+/gu, " ");
    for (const text of [
      NEEDLE_LEARNING.crossbow,
      NEEDLE_CADENCE_CUES.resolved.text,
      NEEDLE_CADENCE_CUES.resolvedAfter.text,
      NEEDLE_CADENCE_CUES.resolvedAfterNamed.text,
      BEAT!,
    ]) {
      expect(copy).toContain(text);
    }
    const model = atEye(NEEDLE.eyeGates);
    const progress = progressOf(model);
    progress.capitalBoss = { outcome: "defeated", phase: "resolved", site: { x: 0, y: 0 } };
    expect(projectBossCue(progress, 4)!.lines).toEqual([
      NEEDLE_CADENCE_CUES.resolved,
      NEEDLE_CADENCE_CUES.resolvedAfter,
    ]);
    progress.holodisk = true;
    expect(projectBossCue(progress, 4)!.lines).toEqual([NEEDLE_CADENCE_CUES.resolvedAfter]);
  });

  it.each([
    ["before Ada has the disk", { holodisk: false }, "resolvedAfter"],
    ["before its memory is over", { holodisk: true, needleMemoryRead: false }, "resolvedAfter"],
    ["after its memory", { holodisk: true, needleMemoryRead: true }, "resolvedAfterNamed"],
    ["in an older save with the memory behind it", { holodisk: true }, "resolvedAfterNamed"],
  ] as const)("reads the transmission aloud %s", (_, memory, line) => {
    const model = atEye(NEEDLE.eyeGates);
    step(model);
    meetBoss(model);
    for (const galaxy of [1, 3] as const) {
      model.state.progress[galaxy].holodisk = true;
    }
    Object.assign(progressOf(model), memory);
    beatCrossbowFixture(CONTENT, model);
    const heard = new Set<string>();
    for (let time = 0; time < 30; time += 0.25) {
      const flight = model.state.flight!;
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      flight.shots = [];
      flight.dangerFor = 0;
      model.step(0.25, idle);
      heard.add(model.conversation?.text ?? "");
    }
    expect([...heard].filter((text) => text.includes("transmission"))).toEqual([
      NEEDLE_CADENCE_CUES[line].text,
    ]);
  });

  it("has a site clear of every course in every galaxy tried, with its escorts", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const model = atEye(NEEDLE.eyeGates, {}, seed * 7919);
      step(model);
      const flight = model.state.flight!;
      const courses = needleCourses(flight)!;
      expect(progressOf(model).captainReleased, `seed ${seed}`).toBeUndefined();
      const crew = stationPopulationObjects(flight).filter(({ enemy }) => enemy?.escortOf === id);
      expect(crew, `seed ${seed}`).toHaveLength(BOSS_ESCORTS.get(id)!.initial);
      for (const ship of [bossOf(model)!, ...crew]) {
        for (const course of [...needleChainCourses(courses), courses.activity]) {
          expect(inNeedleChannel({ radius: ship.radius }, course, ship), `seed ${seed}`).toBe(
            false,
          );
        }
      }
    }
  });
});

describe("an earlier save", () => {
  it("in the middle of a gate run goes on to the fight", () => {
    const model = withDisk(atEye(3));
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded).needle!.eyeLit).toBe(3);
    expect(loaded.objective).toBe(EYE);
    expect(disk(loaded)).toBeUndefined();
    progressOf(loaded).needle!.eyeLit = NEEDLE.eyeGates;
    step(loaded);
    expect(loaded.objective).toBe(BEAT);
    expect(progressOf(loaded).capitalBoss?.phase).toBe("active");
  });

  it("with the last gate lit and no disk or boss yet gets Crossbow at once", () => {
    const loaded = relaunch(CONTENT, atEye(NEEDLE.eyeGates).save());
    expect(progressOf(loaded).capitalBoss?.phase).toBe("active");
    expect(loaded.objective).toBe(BEAT);
    expect(place(loaded, id)).toMatchObject({ objective: true });
  });

  it.each(["alive", "never placed", "beaten", "away"] as const)(
    "with the disk lying past the last gate keeps it, Crossbow %s",
    (boss) => {
      const model = atEye(NEEDLE.eyeGates);
      if (boss !== "never placed") {
        step(model);
      }
      if (boss === "beaten") {
        beatCrossbowFixture(CONTENT, model);
      } else {
        withDisk(model);
      }
      if (boss === "away") {
        model.state.flight!.dangerFor = 0;
        model.returnHome();
        expect(progressOf(model).capitalBoss?.phase).toBe("away");
      }
      let loaded: GameModel;
      if (boss === "away") {
        loaded = new GameModel(CONTENT, () => 301, SAVE_RESTORE, model.save());
        loaded.startGalaxy(4);
      } else {
        loaded = relaunch(CONTENT, model.save());
      }
      step(loaded);
      expect(loaded.objective).toBe(COLLECT);
      expect(place(loaded, "holodisk")).toMatchObject({ objective: true });
      if (boss === "beaten") {
        expect(bossOf(loaded) ?? null).toBeNull();
      } else {
        expect(progressOf(loaded).capitalBoss?.phase).toBe("active");
        expect(place(loaded, id)).toMatchObject({ objective: false, optionalEncounter: true });
      }
      expect(loaded.state.flight!.needle!.chatter).toEqual([]);
      collect(loaded);
    },
  );

  it.each([
    ["the holodisk held", { holodisk: true, questComplete: true }],
    ["the galaxy finished", { holodisk: true, questComplete: true, resolved: true }],
  ])("with %s stays so", (_when, progress) => {
    const model = withDisk(atEye(NEEDLE.eyeGates));
    Object.assign(progressOf(model), progress);
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded)).toMatchObject(progress);
    expect(loaded.objective).toBe(HOME);
    expect(place(loaded, id)).not.toMatchObject({ objective: true });
  });

  it.each([["alive"], ["destroyed"]])(
    "with the drone pack at the exit %s loads without it",
    (pack) => {
      const model = atEye(NEEDLE.eyeGates - 1);
      const flight = model.state.flight!;
      const { guardSite } = eyeOf(model);
      flight.needle!.exitPackPlaced = true;
      if (pack === "alive") {
        for (let index = 0; index < 3; index++) {
          const at = { x: guardSite.x + index * 60, y: guardSite.y };
          spawnChapterEnemy(CONTENT, "swarm", `needle:exit:${index}`, at, flight, {
            home: guardSite,
            packId: "needle:exit",
          });
        }
      } else {
        flight.world.notables["needle:exit:0"] = null;
      }
      const saved = model.save();
      expect(restoreSave(saved)).not.toBeNull();
      const loaded = relaunch(CONTENT, saved);
      const drones = () =>
        stationPopulationObjects(loaded.state.flight!).filter(
          ({ enemy }) => enemy?.packId === "needle:exit",
        );
      expect(drones()).toEqual([]);
      progressOf(loaded).needle!.eyeLit = NEEDLE.eyeGates;
      step(loaded);
      expect(progressOf(loaded).capitalBoss?.phase).toBe("active");
      const again = relaunch(CONTENT, loaded.save());
      expect(again.state.flight!.needle).not.toHaveProperty("exitPackPlaced");
      expect(bossOf(again)).toBeTruthy();
    },
  );

  it("is still refused when its Crossbow came before the last gate", () => {
    const model = atEye(NEEDLE.eyeGates);
    step(model);
    const malformed = JSON.parse(model.save());
    malformed.progress[4].needle.eyeLit = NEEDLE.eyeGates - 1;
    expect(restoreSave(malformed)).toBeNull();
  });
});
