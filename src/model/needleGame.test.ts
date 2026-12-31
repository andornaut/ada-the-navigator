import { describe, expect, it } from "vitest";

import { ACTIVITIES } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { NEEDLE } from "../data/needle.ts";
import { NEEDLE_COURSE_COPY, NEEDLE_LEARNING } from "../data/needleCopy.ts";
import { SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import { ControlState } from "../input/state.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { friendStoryOver } from "../testing/friendStories.fixture.ts";
import { readStory, relaunch, supportEntropy } from "../testing/launch.ts";
import { beatCrossbowFixture } from "../testing/needle.fixture.ts";
import { scenarioStages } from "../testing/stages.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { partsReach, worldParts } from "./convex.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { enemyPhysicalBody } from "./enemyBody.ts";
import { ensureDestinationAt, ensureStation, placedDestination } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldSyncFlightRegion } from "./geography.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { NEEDLE_ACTIVITY_TARGET } from "./needle/activity/index.ts";
import { inNeedleChannel, needleCourses, type NeedleGate } from "./needle/index.ts";
import { NEEDLE_CADENCE, needleTrackedObjective } from "./needle/runtime/index.ts";
import { courseTimeText } from "./ringCourseClock.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { GameSave, HeldActivity } from "./types.ts";
import {
  flightWorldContext,
  worldDelta,
  worldDistance,
  worldPoint,
  wrapPoint,
} from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function launch(seed?: number): GameModel {
  const model = new GameModel(
    CONTENT,
    seed === undefined ? supportEntropy : () => seed,
    SAVE_RESTORE,
  );
  board(model);
  return model;
}
/** Starts Needle's flight in the model's campaign with every galaxy open and lesson heard. */
function board(model: GameModel): void {
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.state.seenConversations.push(
    ...CONVERSATIONS.filter(({ trigger }) => trigger.kind === "lesson").map(({ id }) => id),
  );
  model.startGalaxy(4);
}
function visit(model: GameModel, id: string): void {
  const flight = model.state.flight!;
  const point = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  expect(point, id).toBeDefined();
  flight.player = { x: point!.x, y: point!.y };
  flight.velocity = { x: 0, y: 0 };
  model.step(0.001, idle);
}
function learn(model: GameModel): void {
  visit(model, "elderLoom");
  model.dismissNotice();
  model.interact();
  const budget = CONVERSATIONS.reduce((sum, conversation) => sum + conversation.lines.length, 0);
  for (let line = 0; !model.state.dialogue && line < budget; line++) {
    expect(model.conversation).not.toBeNull();
    model.dismissConversation();
  }
  expect(model.state.dialogue?.context).toBe("needle.arrival");
  expect(interactionCopy(4, model.state.dialogue!).party).toBe("Elder Loom");
  model.choose("continue");
  expect(model.state.dialogue?.context).toBe("needle.practice");
  model.choose("continue");
  expect(model.state.dialogue?.context).toBe("needle.learning");
}

function completeEye(seed: number): GameModel {
  const model = launch(seed);
  const progress = model.state.progress[4];
  const flight = model.state.flight!;
  for (const galaxy of [1, 3] as const) {
    Object.assign(model.state.progress[galaxy], {
      holodisk: true,
      questComplete: true,
      resolved: true,
    });
  }
  Object.assign(progress.needle!, {
    approach: "independent",
    bobbinLit: 3,
    braidLit: 5,
    briefed: true,
    eyeLit: NEEDLE.eyeGates - 1,
    met: true,
    practiceLit: NEEDLE.practiceGates,
    practiceThanked: true,
  });
  const last = needleCourses(flight)!.eye.gates.at(-1)!;
  model.step(0.001, idle);
  expect(model.map?.places.some(({ id }) => id === NEEDLE_CADENCE.id)).toBe(false);
  expect(progress.capitalBoss).toBeUndefined();
  flight.player = {
    x: last.point.x - last.tangent.x * 0.1,
    y: last.point.y - last.tangent.y * 0.1,
  };
  flight.velocity = { x: last.tangent.x * 20, y: last.tangent.y * 20 };
  model.step(0.05, { ...idle, move: { x: last.tangent.x * 0.25, y: last.tangent.y * 0.25 } });
  expect(progress.needle?.eyeLit).toBe(NEEDLE.eyeGates);
  expect(progress.capitalBoss?.phase).toBe("active");
  expect(progress.holodisk).toBe(false);
  expect(model.flightLog).toEqual([]);
  expect(model.map?.places.find(({ id }) => id === NEEDLE_CADENCE.id)).toMatchObject({
    ...progress.capitalBoss!.site,
    label: "Crossbow",
    objective: true,
    travel: false,
  });
  endArrivalGrace(flight);
  return model;
}

function nearCrossbow(model: GameModel, distance: number) {
  const flight = model.state.flight!;
  const boss = capitalBossActor(flight, NEEDLE_CADENCE.id)!;
  const { x, y } = boss;
  flight.player = { x: x - distance, y };
  flight.velocity = { x: 0, y: 0 };
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  expect(flight.objects).toContain(boss);
  return boss;
}

describe("Needle contextual Use and automatic guidance", () => {
  it("hides the holodisk until Crossbow is beaten past the last Eye gate, in a save that already shows it too", () => {
    const model = launch(173);
    const progress = model.state.progress[4];
    Object.assign(progress, { introduced: true });
    Object.assign(progress.needle!, {
      approach: "independent",
      bobbinLit: 3,
      braidLit: 5,
      briefed: true,
      eyeLit: NEEDLE.eyeGates - 1,
      met: true,
      practiceLit: NEEDLE.practiceGates,
    });
    const disk = (at: GameModel) => {
      const flight = at.state.flight!;
      return {
        action: at.useTarget?.id === "holodisk",
        known: at.state.progress[4].known.includes("holodisk"),
        mapped: at.map!.places.filter(({ id }) => id === "holodisk").map((p) => p.objective),
        marked: at.targetMarkers(GAME_AREA).some(({ id }) => id === "holodisk"),
        placed: placedDestination(flight, "holodisk") !== undefined,
      };
    };
    const hidden = { action: false, known: false, mapped: [], marked: false, placed: false };
    const site = needleCourses(model.state.flight!)!.eye.holodisk;
    model.state.flight!.player = { ...site };
    model.step(0.001, idle);
    expect(disk(model)).toEqual(hidden);
    // No rock takes the kept site, so the disk appears on clear ground.
    expect(
      model.state.flight!.objects.filter(
        (object) =>
          object.kind === "rock" &&
          worldDistance(flightWorldContext(model.state.flight!), object, site) <
            object.radius + CONTENT.tuning.talkRange,
      ),
    ).toEqual([]);

    // An earlier version's save holds the disk and knows it.
    ensureDestinationAt(CONTENT, "holodisk", site, model.state.flight!);
    progress.known.push("holodisk");
    const loaded = relaunch(CONTENT, model.save());
    loaded.step(0.001, idle);
    expect(disk(loaded)).toEqual(hidden);

    loaded.state.progress[4].needle!.eyeLit = NEEDLE.eyeGates;
    loaded.state.flight!.player = { x: site.x - 700, y: site.y };
    loaded.step(0.001, idle);
    expect(disk(loaded)).toEqual(hidden);
    beatCrossbowFixture(CONTENT, loaded);
    expect(disk(loaded)).toEqual({
      action: false,
      known: true,
      mapped: [true],
      marked: true,
      placed: true,
    });
  });

  it.each([
    ["needlePractice", "practice", 0, 0, 0],
    ["needlePractice", "practice", 1, 0, 1],
    ["needleEye", "eye", NEEDLE.practiceGates, 0, 0],
    ["needleEye", "eye", NEEDLE.practiceGates, 2, 2],
  ] as const)(
    "approaches %s without offering Use, preserving its cleared rings across Continue (%s %s %s)",
    (id, course, practiceLit, eyeLit, ringIndex) => {
      const model = launch(173);
      const progress = model.state.progress[4];
      Object.assign(progress.needle!, {
        approach: "independent",
        ...(course === "eye" ? { bobbinLit: 3, braidLit: 5 } : {}),
        briefed: true,
        eyeLit,
        met: true,
        practiceLit,
        practiceThanked: course === "eye",
      });
      const flight = model.state.flight!;
      const layout = needleCourses(flight)![course];
      const indicator = () => model.indicatorTargets.filter((target) => target.id === id);
      if (ringIndex === 0) {
        // The Eye's entry lies beyond the marker range of the launch, so Ada nears each flag.
        flight.player = { x: layout.path[0]!.x, y: layout.path[0]!.y + 1000 };
        expect(indicator()).toEqual([{ ...layout.path[0]!, id, kind: "objective" }]);
      }
      visit(model, id);
      model.dismissNotice();
      expect(progress.known).toContain(id);
      expect(model.useTarget).toBeUndefined();
      expect(model.contextAction).toBeUndefined();
      expect(model.contextQuestDetails).toBeNull();
      expect(indicator()).toEqual([{ ...layout.gates[ringIndex]!.point, id, kind: "objective" }]);
      const before = structuredClone(progress);
      const at = { ...flight.player };
      const refusals = model.useRefusals;
      const controls = new ControlState();
      controls.setUseAvailable(true);
      controls.requestUse();
      model.step(0.001, controls.sample());
      expect(progress).toEqual(before);
      expect(flight.player).toEqual(at);
      expect(model.state.dialogue).toBeNull();
      expect(model.useRefusals).toBe(refusals);
      expect(controls.sample().use).toBe(false);
      const restored = relaunch(CONTENT, model.save());
      expect(
        needleTrackedObjective({
          content: CONTENT,
          flight: restored.state.flight!,
          progress: restored.state.progress[4],
        }),
      ).toEqual({ id, point: layout.gates[ringIndex]!.point, ringIndex, step: "ring" });
    },
  );

  it("keeps ring two after a fast attempt at the bend and accepts a coasting retry after Continue", () => {
    let model = launch(173);
    Object.assign(model.state.progress[4].needle!, {
      approach: "independent",
      bobbinLit: 3,
      braidLit: 5,
      briefed: true,
      eyeLit: 2,
      met: true,
      practiceLit: NEEDLE.practiceGates,
    });
    const gate = needleCourses(model.state.flight!)!.eye.gates[2]!;
    const approach = (distance: number) => {
      const flight = model.state.flight!;
      flight.player = {
        x: gate.point.x - gate.tangent.x * distance,
        y: gate.point.y - gate.tangent.y * distance,
      };
      flight.velocity = { x: gate.tangent.x * 175, y: gate.tangent.y * 175 };
      worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
      model.dismissNotice();
    };
    const lit = () => model.state.progress[4].needle!.eyeLit;
    approach(85);
    for (let frame = 0; frame < 48; frame++) {
      model.step(SIMULATION_STEP_SECONDS, { ...idle, move: gate.tangent, throttle: 1 });
    }
    const flight = model.state.flight!;
    const delta = worldDelta(flightWorldContext(flight), gate.point, flight.player);
    expect(delta.x * gate.tangent.x + delta.y * gate.tangent.y).toBeGreaterThan(0);
    expect(lit()).toBe(2);
    expect(model.conversation?.text).toBe(NEEDLE_LEARNING.tooFast);

    model = relaunch(CONTENT, model.save());
    expect(lit()).toBe(2);
    expect(model.state.flight!.needle?.eyeBend).toBe(true);
    expect(needleCourses(model.state.flight!)!.eye.gates[2]).toEqual(gate);
    // A coast from top speed falls below the gate's half speed after about 110 units.
    approach(160);
    for (let frame = 0; frame < 120 && lit() === 2; frame++) {
      model.step(SIMULATION_STEP_SECONDS, idle);
    }
    expect(lit()).toBe(3);
    expect(model.state.progress[4].holodisk).toBe(false);
  });

  it("opens collection once Crossbow is beaten and awards the disk only on Continue", () => {
    const model = completeEye(173);
    const progress = model.state.progress[4];
    beatCrossbowFixture(CONTENT, model);
    // From Crossbow's end the disk is on the map as the destination.
    expect(model.map!.places.find(({ id }) => id === "holodisk")).toMatchObject({
      identified: true,
      travel: false,
    });
    visit(model, "holodisk");
    expect(model.useTarget).toEqual({ action: "use", id: "holodisk" });
    const before = model.useRefusals;
    model.step(0.001, { ...idle, use: true });
    expect(model.state.dialogue?.context).toBe("needle.collect");
    expect(progress.holodisk).toBe(false);
    expect(model.useRefusals).toBe(before);
    model.choose("continue");
    expect(progress.holodisk).toBe(true);
    expect(model.useTarget?.id).not.toBe("holodisk");
  });
});

describe("Captain Cadence admission and outcome", () => {
  describe("fires from every side and retains its clocks through Continue and a new flight", () => {
    const stage = scenarioStages();
    const { id } = NEEDLE_CADENCE;
    let model: GameModel;
    let flight: NonNullable<GameModel["state"]["flight"]>;
    let clocks: NonNullable<ReturnType<typeof nearCrossbow>["enemy"]>["hardpoints"];

    stage("fires at Ada on each side of it, the side toward the Eye included", () => {
      model = completeEye(173);
      flight = model.state.flight!;
      const boss = nearCrossbow(model, 250);
      const world = flightWorldContext(flight);
      const exit = worldDelta(world, boss, needleCourses(flight)!.eye.path.at(-1)!);
      const toward = Math.atan2(exit.y, exit.x);
      for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const before = new Map(boss.enemy!.hardpoints.map(({ cooldown, id }) => [id, cooldown]));
        let fired = false;
        for (let step = 0; step < 6 / SIMULATION_STEP_SECONDS && !fired; step++) {
          flight.player = {
            x: boss.x + Math.cos(toward + turn) * 200,
            y: boss.y + Math.sin(toward + turn) * 200,
          };
          flight.velocity = { x: 0, y: 0 };
          flight.shield = model.shieldMax;
          const phased = boss.enemy!.firePhasesInitialized;
          model.step(SIMULATION_STEP_SECONDS, idle);
          // Once the phases are set, a cooldown rises only when its mount fires.
          for (const { cooldown, id } of boss.enemy!.hardpoints) {
            fired ||= phased === true && cooldown > (before.get(id) ?? 0);
            before.set(id, cooldown);
          }
        }
        expect(fired, `${turn}`).toBe(true);
      }
      expect(model.bossHud()).toMatchObject({
        captain: "Captain Cadence",
        id,
        maxHull: 120,
        ship: "Crossbow",
      });
      clocks = structuredClone(boss.enemy!.hardpoints);
    });
    stage("loads a save made while it fired by sectors", () => {
      const saved = model.saveDocument();
      const parked = saved.flight!.objects.find((object) => object.id === id)!.enemy!;
      Object.assign(parked, { earlyEncounter: { elapsed: 2, kind: "crossbow", side: 1 } });
      const resumed = relaunch(CONTENT, saved);
      expect(capitalBossActor(resumed.state.flight!, id)?.enemy?.hardpoints).toEqual(clocks);
      resumed.step(SIMULATION_STEP_SECONDS, idle);
      expect(resumed.bossHud()).toMatchObject({ id });
    });
    stage("loads a save with the turret it since lost, but no other extra hardpoint", () => {
      const withExtra = (extra: string) => {
        const saved = structuredClone(model.saveDocument());
        const { hardpoints } = saved.flight!.objects.find((object) => object.id === id)!.enemy!;
        hardpoints.push({ ...hardpoints.at(-1)!, id: extra });
        return saved;
      };
      expect(clocks.map((part) => part.id)).not.toContain("claw-right");
      const resumed = relaunch(CONTENT, withExtra("claw-right"));
      resumed.step(SIMULATION_STEP_SECONDS, idle);
      expect(resumed.bossHud()).toMatchObject({ id });
      // No capital has a stern mount, and no hardpoint is there twice.
      expect(restoreSave(withExtra("stern-left"))).toBeNull();
      expect(restoreSave(withExtra("command"))).toBeNull();
    });
    stage("retains the mount clocks through Continue and a new flight", () => {
      model = relaunch(CONTENT, model.save());
      flight = model.state.flight!;
      expect(capitalBossActor(flight, id)?.enemy?.hardpoints).toEqual(clocks);
      flight.dangerFor = 0;
      model.returnHome();
      expect(model.state.progress[4].capitalBoss?.phase).toBe("away");
      const parked = model.state.progress[4].capitalBoss;
      model = new GameModel(CONTENT, () => 301, SAVE_RESTORE, model.save());
      expect(model.state.progress[4].capitalBoss).toEqual(parked);
      model.startGalaxy(4);
      expect(model.state.progress[4].capitalBoss?.phase).toBe("active");
      expect(capitalBossActor(model.state.flight!, id)?.enemy?.hardpoints).toEqual(clocks);
      expect(model.flightLog).toEqual([]);
    });
  });

  it.each(["salvaged", "defeated"] as const)(
    "records one %s transmission and names Archie only after the third memory",
    (outcome) => {
      let model = completeEye(1);
      const { id } = NEEDLE_CADENCE;
      const boss = nearCrossbow(model, 300);
      const flight = model.state.flight!;
      if (outcome === "salvaged") {
        const saved = model.saveDocument();
        const claim = saved.progress[4].capitalBoss!;
        if (claim.phase !== "active") {
          throw new Error("The legacy fixture must start at the admitted Crossbow encounter");
        }
        const savedBoss = saved.flight!.objects.find((object) => object.id === id)!;
        savedBoss.enemy!.disabled = true;
        savedBoss.enemy!.salvaged = true;
        savedBoss.enemy!.engaged = false;
        saved.progress[4].capitalBoss = { ...claim, outcome, phase: "resolved" };
        model = relaunch(CONTENT, saved);
        const paid = model.state.economy.stardust;
        model.step(0.001, idle);
        expect(model.state.economy.stardust).toBe(paid);
        expect(model.flightEvents).not.toContainEqual({ id, type: "enemyDestroyed" });
      } else {
        const shot = {
          damage: 1000,
          enemy: false,
          hitIds: flight.objects.filter((object) => object !== boss).map(({ id }) => id),
          id: "cadence-hull-hit",
          life: 1,
          piercing: false,
          velocity: { x: 0, y: 0 },
          x: boss.x,
          y: boss.y,
        };
        flight.shots.push(shot, { ...shot, id: "cadence-second-hit" });
        model.step(0.01, idle);
        expect(model.flightEvents.filter((event) => event.type === "enemyDestroyed")).toEqual([
          { id, type: "enemyDestroyed" },
        ]);
      }
      expect(model.state.progress[4].capitalBoss).toMatchObject({ outcome, phase: "resolved" });
      expect(model.bossHud()).toBeNull();
      expect(model.map?.places.some((place) => place.id === id)).toBe(false);
      const anonymous = [
        {
          id: `${id}:transmission`,
          text: "Orders from fleet command: Hold the exits. Recover every disk.",
        },
      ];
      expect(model.flightLog).toEqual(anonymous);
      model = relaunch(CONTENT, model.save());
      expect(model.flightLog).toEqual(anonymous);
      visit(model, "holodisk");
      model.interact();
      expect(model.state.dialogue?.context).toBe("needle.collect");
      model.choose("continue");
      expect(model.state.progress[4].holodisk).toBe(true);
      expect(model.flightLog).toEqual(anonymous);
      const legacyPendingMemory = JSON.parse(model.save()) as ReturnType<GameModel["saveDocument"]>;
      delete legacyPendingMemory.progress[4].needleMemoryRead;
      expect(relaunch(CONTENT, legacyPendingMemory).flightLog).toEqual(anonymous);
      model = relaunch(CONTENT, model.save());
      expect(model.flightLog).toEqual(anonymous);
      for (let page = 0; page < 8 && model.storyView?.page.id !== "holodisk:memory"; page++) {
        model.storyNext();
      }
      expect(model.storyView?.page.text).toBe(CONTENT.premise.holodisk.memories[2]);
      expect(model.flightLog).toEqual(anonymous);
      model.storyNext();
      expect(model.state.progress[4].needleMemoryRead).toBe(true);
      const revealed = [
        { ...anonymous[0]!, text: "Admiral Archie's orders: Hold the exits. Recover every disk." },
      ];
      expect(model.flightLog).toEqual(revealed);
      model = relaunch(CONTENT, model.save());
      expect(model.flightLog).toEqual(revealed);
      model.state.flight!.dangerFor = 0;
      model.returnHome();
      expect(model.state.flight).toBeNull();
      expect(model.state.progress[4].capitalBoss).toMatchObject({ outcome, phase: "resolved" });
      model.startGalaxy(4);
      expect(capitalBossActor(model.state.flight!, id)).toBeUndefined();
      expect(model.flightLog).toEqual(revealed);
    },
  );
});

describe("mounted Needle interactions", () => {
  it("restores completed shorter Needle courses", () => {
    const model = launch(173);
    learn(model);
    model.choose("independent");
    const flight = model.state.flight!;
    const disk = ensureDestinationAt(CONTENT, "holodisk", flight.needle!.anchor, flight);
    // A save from before the drawn courses.
    delete flight.needle!.sites;
    delete model.state.progress[4].needle!.bobbinLit;
    delete model.state.progress[4].needle!.braidLit;
    delete model.state.progress[4].requiredSites!.needleBobbin;
    delete model.state.progress[4].requiredSites!.needleBraid;
    flight.objects = flight.objects.filter(
      ({ id }) => id !== "needleBobbin" && id !== "needleBraid",
    );
    Object.assign(disk, {
      x: flight.needle!.anchor.x + NEEDLE.eyeOffset.x + NEEDLE.eye.holodisk[0]!,
      y: flight.needle!.anchor.y + NEEDLE.eyeOffset.y + NEEDLE.eye.holodisk[1]!,
    });
    Object.assign(model.state.progress[4].needle!, {
      eyeLit: 8,
      practiceLit: 3,
      practiceThanked: true,
    });
    const legacy = restoreSave(model.save());
    expect(legacy?.progress[4].needle).toMatchObject({ eyeLit: 6, practiceLit: 2 });
    const resumed = relaunch(CONTENT, legacy!);
    const current = resumed.state.flight!;
    expect(
      current.objects.find(({ id }) => id === "holodisk") ?? current.world.notables.holodisk,
    ).toMatchObject(needleCourses(current)!.eye.holodisk);
  });

  function startRace() {
    const model = launch(173);
    learn(model);
    model.choose("independent");
    Object.assign(model.state.progress[4], {
      ...friendStoryOver(4),
      holodisk: true,
      questComplete: true,
      resolved: true,
    });
    Object.assign(model.state.progress[4].needle!, {
      bobbinLit: 3,
      braidLit: 5,
      eyeLit: 6,
      practiceLit: 2,
      practiceThanked: true,
    });
    visit(model, "elderLoom");
    model.interact();
    model.choose("take");
    return model;
  }

  function crossRaceGate(model: GameModel, gate: NeedleGate, speed = 20) {
    const flight = model.state.flight!;
    flight.player = {
      x: gate.point.x - gate.tangent.x * 0.1,
      y: gate.point.y - gate.tangent.y * 0.1,
    };
    flight.velocity = { x: gate.tangent.x * speed, y: gate.tangent.y * speed };
    model.step(0.05, { ...idle, move: { x: gate.tangent.x * 0.25, y: gate.tangent.y * 0.25 } });
  }

  it("keeps the first race ring tracked when Ada crosses the second ring out of order", () => {
    const model = startRace();
    const race = needleCourses(model.state.flight!)!.activity;
    expect(model.conversation?.speaker).toBe("elderLoom");
    model.dismissConversation();
    crossRaceGate(model, race.gates[1]!);
    expect(model.state.tasks[4]).toMatchObject({ cleanRun: false, lit: 0 });
    expect(model.targetMarkers(GAME_AREA)).toContainEqual(
      expect.objectContaining({ id: NEEDLE_ACTIVITY_TARGET, trackedLabel: "Ring 1" }),
    );
    expect(model.conversation?.text).not.toBe(NEEDLE_LEARNING.tooFast);
  });

  it.each(["clean", "speed"] as const)(
    "handles %s crossings in the 10-ring race through Use and Continue",
    (run) => {
      let model = startRace();
      const story = structuredClone(model.state.progress[4].needle);
      const reward = model.state.economy.stardust + ACTIVITIES[4]!.reward!;
      const race = needleCourses(model.state.flight!)!.activity;
      const marker = () =>
        model.targetMarkers(GAME_AREA).find(({ id }) => id === NEEDLE_ACTIVITY_TARGET);
      const patrols = () =>
        stationPopulationObjects(model.state.flight!).filter(
          ({ id, kind }) => id.startsWith("needle:activity:patrol:") && kind === "enemy",
        );
      expect(model.trackedQuest).toBe("activity:4:threadNeedle");
      expect(marker()).toMatchObject({ ...race.gates[0]!.point, trackedLabel: "Ring 1" });
      if (run === "speed") {
        model.dismissConversation();
        model.step(0.05, idle);
        expect(model.conversation?.text).toBe(NEEDLE_COURSE_COPY.firstTimedRun);
        model.dismissConversation();
        crossRaceGate(model, race.gates[0]!, 150);
        expect(model.state.tasks[4]).toMatchObject({ cleanRun: false, lit: 0 });
        expect(marker()).toMatchObject({ trackedLabel: "Ring 1" });
        expect(model.conversation).toMatchObject({
          speaker: "elderLoom",
          text: NEEDLE_LEARNING.tooFast,
        });
      }
      const admitted = new Set<string>();
      for (const [index, gate] of race.gates.entries()) {
        crossRaceGate(model, gate);
        for (const actor of patrols()) {
          if (admitted.has(actor.id)) {
            continue;
          }
          admitted.add(actor.id);
          const world = flightWorldContext(model.state.flight!);
          const home = actor.enemy!.home;
          const hull = enemyPhysicalBody(ROUTE_POSITION[4], actor.enemy!);
          const radius = hull ? Math.max(actor.radius, partsReach(worldParts(hull))) : actor.radius;
          expect(["swarm", "fighter", "interceptor"]).toContain(actor.enemy!.archetype);
          expect(inNeedleChannel({ radius }, race, worldPoint(world, race.path[0]!, home))).toBe(
            false,
          );
          expect(
            race.gates.every(
              ({ point }) => worldDistance(world, home, point) > NEEDLE.gate.rim.outer + radius,
            ),
          ).toBe(true);
        }
        if (index < 5) {
          expect(model.state.tasks[4]).toMatchObject({ lit: index + 1 });
          expect(marker()).toMatchObject({
            ...race.gates[index + 1]!.point,
            trackedLabel: `Ring ${index + 2}`,
          });
        }
        if (index === 3) {
          const atFour = marker()!;
          const details = model.markerDetails(atFour);
          expect(details).toMatchObject({
            details: {
              quests: [
                {
                  id: "activity:4:threadNeedle",
                  line: {
                    objectives: expect.arrayContaining([
                      { checked: run === "clean", label: "Clean run" },
                    ]),
                    progress: "4 / 6",
                  },
                },
              ],
            },
            kind: "quest",
          });
          if (details?.kind !== "quest") {
            throw new Error("Expected the tracked activity waypoint");
          }
          const actions = model.markerQuestActions(atFour, details.details);
          expect(actions.details()?.quests.map(({ id }) => id)).toEqual([
            "activity:4:threadNeedle",
          ]);
          expect(actions.tracking()?.tracked).toBe(true);
          const before = structuredClone(patrols());
          const saved = model.save();
          expect(restoreSave(saved)).not.toBeNull();
          model = relaunch(CONTENT, saved);
          expect(model.state.tasks[4]).toMatchObject({ cleanRun: run === "clean", lit: 4 });
          expect(marker()).toMatchObject({ trackedLabel: "Ring 5" });
          expect(patrols()).toEqual(before);
        }
      }
      expect(admitted.size).toBe(4);
      expect(patrols()).toEqual([]);
      expect(model.state.tasks[4]).toBeUndefined();
      expect(model.state.economy.stardust).toBe(reward);
      expect(model.state.notice).toBe("Job complete: +220 Stardust");
      expect(model.state.progress[4].needle).toEqual(story);
      expect(marker()).toBeUndefined();
    },
  );

  /** Flies on, dismissing each line, until the flight box shows one ending in `text`. */
  function hear(model: GameModel, text: string): string {
    for (let step = 0; step < 24; step++) {
      const line = model.conversation?.text;
      if (line?.endsWith(text)) {
        return line;
      }
      model.dismissConversation();
      model.step(0.5, idle);
    }
    throw new Error(`Never heard "${text}"`);
  }

  /** Clears every ring, idling `pause` seconds after the first; drifting debris can bump Ada back. */
  function finishRace(model: GameModel, pause: number): void {
    const lit = () => (model.state.tasks[4] as HeldActivity | undefined)?.lit ?? Infinity;
    needleCourses(model.state.flight!)!.activity.gates.forEach((gate, index) => {
      for (let attempt = 0; attempt < 5 && lit() === index; attempt++) {
        crossRaceGate(model, gate);
      }
      for (let left = index === 0 ? pause : 0; left > 0; left -= 0.5) {
        model.step(0.5, idle);
      }
    });
    expect(model.state.tasks[4]).toBeUndefined();
  }

  it("times a run from its first ring and stands still on a page and through Continue", () => {
    let model = startRace();
    const { gates } = needleCourses(model.state.flight!)!.activity;
    model.step(0.5, idle);
    expect(model.courseClock()).toEqual({ time: 0 });
    expect(model.state.tasks[4]).not.toHaveProperty("seconds");
    crossRaceGate(model, gates[0]!);
    expect(model.courseClock()).toEqual({ time: 0 });
    model.step(0.5, idle);
    model.step(0.5, idle);
    expect(model.courseClock()).toEqual({ time: 10 });
    model.state.dialogue = { choices: [], context: "test", text: "test", title: "test" };
    model.step(5, idle);
    model.state.dialogue = null;
    expect(model.courseClock()).toEqual({ time: 10 });
    model = relaunch(CONTENT, model.save());
    expect(model.courseClock()).toEqual({ time: 10 });
    model.step(0.5, idle);
    expect(model.courseClock()).toEqual({ time: 15 });
  });

  it("has Elder Loom explain the first timed run's clock once", () => {
    const model = startRace();
    hear(model, NEEDLE_COURSE_COPY.firstTimedRun);
    expect(model.state.seenConversations).toContain("needle:firstTimedRun");
  });

  it("shows the best time on the offer, the clock and Quest Details", () => {
    const model = startRace();
    model.state.progress[4].courseBest = 412;
    expect(model.courseClock()).toEqual({ best: 412, time: 0 });
    expect(model.quests.find(({ id }) => id === "activity:4:threadNeedle")?.line).toMatchObject({
      description: "Best time: 41.2 seconds",
    });
    delete model.state.tasks[4];
    model.interact();
    expect(model.state.dialogue?.text).toBe(
      `${CONTENT.labels.activityLoom}\n\nBest time: 41.2 seconds`,
    );
  });

  it.each([
    [undefined, "That's our time to beat."],
    [9999, "That's our best yet!"],
    [1, "Our best is still 0.1."],
  ])("finishes a run against a best time of %s", (best, ending) => {
    const model = startRace();
    if (best !== undefined) {
      model.state.progress[4].courseBest = best;
    }
    finishRace(model, 4);
    expect(model.courseClock()).toBeNull();
    const kept = model.state.progress[4].courseBest!;
    const line = hear(model, ending);
    if (best === 1) {
      expect(kept).toBe(1);
      expect(line).toMatch(/4\.\d seconds\. Our best/u);
    } else {
      expect(kept).toBeGreaterThan(40);
      expect(kept).toBeLessThan(50);
      expect(line).toContain(`${courseTimeText(kept)} seconds! `);
    }
    expect(restoreSave(model.save())!.progress[4].courseBest).toBe(kept);
  });

  it("clears a reset run's clock, leaves the best time and leaves an older half-run untimed", () => {
    const model = startRace();
    model.state.progress[4].courseBest = 500;
    const { gates } = needleCourses(model.state.flight!)!.activity;
    crossRaceGate(model, gates[0]!);
    model.step(0.5, idle);
    model.resetActivity(4);
    expect(model.courseClock()).toEqual({ best: 500, time: 0 });
    expect(model.state.progress[4].courseBest).toBe(500);

    const task = model.state.tasks[4] as HeldActivity;
    task.lit = 2;
    const older = relaunch(CONTENT, model.save());
    expect(older.courseClock()).toBeNull();
    for (const gate of gates.slice(2)) {
      crossRaceGate(older, gate);
    }
    expect(older.state.tasks[4]).toBeUndefined();
    expect(older.state.progress[4].courseBest).toBe(500);
  });

  it("rejects a clock or best time no run could have saved", () => {
    const model = startRace();
    const accepted = (change: (saved: GameSave) => void) => {
      const saved = structuredClone(model.saveDocument());
      change(saved);
      return restoreSave(saved) !== null;
    };
    const run = (fields: object) => (saved: GameSave) => {
      Object.assign(saved.tasks[4]!, fields);
    };
    expect(accepted(run({ lit: 1, seconds: 0 }))).toBe(true);
    expect(accepted(run({ lit: 1 }))).toBe(true);
    expect(accepted(run({ lit: 0, seconds: 3 }))).toBe(false);
    expect(accepted(run({ lit: 1, seconds: -1 }))).toBe(false);
    expect(accepted(run({ lit: 1, seconds: "3" }))).toBe(false);
    const best = (galaxy: 1 | 4, value: unknown) => (saved: GameSave) => {
      Object.assign(saved.progress[galaxy], { courseBest: value });
    };
    expect(accepted(best(4, 412))).toBe(true);
    expect(accepted(best(4, 41.2))).toBe(false);
    expect(accepted(best(1, 412))).toBe(false);
  });

  it("lights and marks the race at the adjacent image across the galaxy seam", () => {
    const model = launch(173);
    const flight = model.state.flight!;
    const side = flight.topology!.side;
    const original = needleCourses(flight)!.activity.gates[0]!.point;
    const anchor = flight.needle!.anchor;
    flight.needle = {
      ...flight.needle!,
      anchor: { ...anchor, x: anchor.x - original.x + side / 2 + 0.1 },
    };
    Object.assign(model.state.progress[4], { holodisk: true, questComplete: true, resolved: true });
    model.state.tasks[4] = {
      id: "threadNeedle",
      kind: "activity",
      lit: 0,
      place: "elderLoom",
      reward: ACTIVITIES[4]!.reward!,
      rewardIsFinal: true,
    };
    expect(model.trackQuest("activity:4:threadNeedle")).toBe(true);
    const first = needleCourses(flight)!.activity.gates[0]!;
    flight.player = wrapPoint(side, {
      x: first.point.x - first.tangent.x * 0.4,
      y: first.point.y - first.tangent.y * 0.4,
    });
    flight.velocity = { x: first.tangent.x * 30, y: first.tangent.y * 30 };
    expect(flight.player.x).toBeGreaterThan(side / 2 - 1);
    expect(
      model.targetMarkers(GAME_AREA).find(({ id }) => id === NEEDLE_ACTIVITY_TARGET),
    ).toMatchObject({ onScreen: true, trackedLabel: "Ring 1" });
    model.step(0.05, { ...idle, move: { x: first.tangent.x * 0.25, y: first.tangent.y * 0.25 } });
    expect(flight.player.x).toBeLessThan(-side / 2 + 2);
    expect(model.state.tasks[4]).toMatchObject({ lit: 1 });
    expect(
      model.targetMarkers(GAME_AREA).find(({ id }) => id === NEEDLE_ACTIVITY_TARGET),
    ).toMatchObject({ trackedLabel: "Ring 2" });
  });

  it("requires an actual learning choice and retains it through Close, save and Continue", () => {
    const model = launch();
    learn(model);
    const choice = structuredClone(model.state.dialogue);
    expect(choice?.choices.map(({ id }) => id)).toEqual(["show", "feedback", "independent"]);
    model.choose("continue");
    expect(model.state.dialogue).toEqual(choice);
    expect(model.state.progress[4].needle?.approach).toBeUndefined();
    model.closeInteraction();
    const saved = model.save();
    expect(restoreSave(saved)).not.toBeNull();
    const loaded = relaunch(CONTENT, saved);
    loaded.interact();
    expect(loaded.state.dialogue).toEqual(choice);
    expect(loaded.state.progress[4].needle?.approach).toBeUndefined();
    loaded.choose("show");
    expect(loaded.state.progress[4].needle?.approach).toBe("show");
    expect(
      needleTrackedObjective({
        content: CONTENT,
        flight: loaded.state.flight!,
        progress: loaded.state.progress[4],
      })?.step,
    ).toBe("flag");
    expect(loaded.state.flight!.needle!.chatter).toHaveLength(1);
    expect(loaded.saveDocument().flight!.needle!.chatter).toEqual([]);
    expect(loaded.state.flight!.needle!.chatter).toHaveLength(1);
    loaded.step(0.001, idle);
    expect(loaded.state.flight!.needle!.chatter).toEqual([]);
    expect(relaunch(CONTENT, loaded.save()).state.progress[4].needle?.approach).toBe("show");
  });

  it("keeps the revealed disk navigation-only and collects it after all ten Eye gates", () => {
    const model = launch();
    learn(model);
    model.choose("independent");
    Object.assign(model.state.progress[4].needle!, {
      bobbinLit: 3,
      braidLit: 5,
      eyeLit: 6,
      practiceLit: 2,
      practiceThanked: true,
    });
    model.step(0.001, idle);
    beatCrossbowFixture(CONTENT, model);
    visit(model, "holodisk");
    const marker = model.map!.places.find(({ id }) => id === "holodisk")!;
    expect(marker.travel).toBe(false);
    model.state.flight!.player = { x: marker.x + CONTENT.tuning.talkRange * 2, y: marker.y };
    model.state.economy.stardust = 50;
    const departure = { ...model.state.flight!.player };
    expect(model.canTeleport("holodisk")).toBe(false);
    expect(model.teleport("holodisk")).toBe(false);
    expect(model.state.flight!.player).toEqual(departure);
    expect(model.state.economy.stardust).toBe(50);
    visit(model, "holodisk");
    expect(model.state.progress[4]).toMatchObject({ holodisk: false, questComplete: false });
    model.interact();
    expect(model.state.dialogue?.context).toBe("needle.collect");
    const copy = interactionCopy(4, model.state.dialogue!);
    expect(copy.party).toBe("Astra");
    expect(model.state.progress[4]).toMatchObject({ holodisk: false, questComplete: false });
    model.closeInteraction();
    const loaded = relaunch(CONTENT, model.save());
    loaded.interact();
    expect(loaded.state.dialogue?.context).toBe("needle.collect");
    const stardust = loaded.state.economy.stardust;
    loaded.choose("continue");
    expect(loaded.state.progress[4]).toMatchObject({ holodisk: true, questComplete: true });
    expect(loaded.state.dialogue?.context).toBe("holodiskMoment");
    loaded.choose("continue");
    expect(loaded.state.economy.stardust).toBe(stardust);
    readStory(loaded);
    visit(loaded, "elderLoom");
    expect(loaded.inDanger).toBe(false);
    loaded.returnHome();
    const resolution = readStory(loaded);
    expect(
      resolution.some(
        ({ speaker, text }) =>
          speaker === "Dad" && text === CONTENT.chapters[4]!.resolutionRejoin![0]!.text,
      ),
    ).toBe(true);
    expect(loaded.state.progress[4].resolved).toBe(true);
  });

  it("offers Elder Loom's task once the holodisk is in, replaying no practice card", () => {
    const model = launch();
    learn(model);
    model.choose("feedback");
    Object.assign(model.state.progress[4], {
      ...friendStoryOver(4),
      holodisk: true,
      questComplete: true,
    });
    Object.assign(model.state.progress[4].needle!, {
      bobbinLit: 3,
      braidLit: 5,
      eyeLit: 6,
      practiceLit: 2,
      practiceThanked: true,
    });
    expect(model.state.progress[4].resolved).toBe(false);
    visit(model, "elderLoom");
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(model.state.dialogue?.context).toBe("activity:elderLoom");
    model.choose("skip");
    // The collected holodisk's site replays no collect card either.
    model.state.flight!.player = { ...needleCourses(model.state.flight!)!.eye.holodisk };
    model.step(0.001, idle);
    model.interact();
    expect(String(model.state.dialogue?.context)).not.toMatch(/^needle\./);
  });

  it("offers the real repeatable task and optional help without forcing a different approach", () => {
    const model = launch();
    learn(model);
    model.choose("feedback");
    Object.assign(model.state.progress[4], {
      ...friendStoryOver(4),
      holodisk: true,
      questComplete: true,
      resolved: true,
    });
    Object.assign(model.state.progress[4].needle!, {
      bobbinLit: 3,
      braidLit: 5,
      eyeLit: 6,
      practiceLit: 2,
      practiceThanked: true,
    });
    visit(model, "elderLoom");
    model.interact();
    expect(model.state.dialogue?.context).toBe("activity:elderLoom");
    expect(model.state.dialogue?.choices.map(({ id }) => id)).toEqual([
      "take",
      "skip",
      "changeApproach",
    ]);
    model.choose("changeApproach");
    expect(model.state.dialogue?.context).toBe("needle.learningChange");
    expect(model.state.tasks[4]).toBeUndefined();
    expect(model.state.progress[4].needle!.approach).toBe("feedback");
    model.choose("independent");
    expect(model.state.progress[4].needle!.approach).toBe("independent");
    model.interact();
    model.choose("take");
    expect(model.state.tasks[4]).toMatchObject({ id: "threadNeedle", kind: "activity", lit: 0 });
    const progress = structuredClone(model.state.progress[4].needle);
    model.interact();
    expect(model.state.dialogue?.context).toBe("activityActive:elderLoom");
    // The active panel body speaks the activity's title as a sentence.
    expect(model.state.dialogue?.text).toBe(`${model.jobObjective!}.`);
    expect(model.state.dialogue?.choices).toContainEqual({
      id: "continue",
      label: "Keep activity",
    });
    const activity = model.state.tasks[4];
    model.choose("continue");
    expect(model.state.dialogue).toBeNull();
    expect(model.state.tasks[4]).toBe(activity);
    model.interact();
    model.choose("drop");
    expect(model.state.dialogue?.context).toBe("activityDrop");
    expect(model.state.tasks[4]).toBeDefined();
    model.choose("confirmDrop");
    expect(model.state.tasks[4]).toBeUndefined();
    expect(model.state.progress[4].needle).toEqual(progress);
  });

  it("meets Elder Loom in a campaign restarted in the same session", () => {
    const model = launch();
    model.backToTitle();
    model.restart();
    board(model);
    learn(model);
    expect(model.state.seenConversations).toContain("meeting:4:avi");
  });

  it("rejects invented Needle namespaces and preserves ordinary station Dock", () => {
    const model = launch();
    const saved = JSON.parse(model.save()) as { progress: Record<number, Record<string, unknown>> };
    saved.progress[1]!.needle = saved.progress[4]!.needle;
    expect(restoreSave(saved)).toBeNull();
    delete saved.progress[1]!.needle;
    (saved.progress[4]!.needle as { eyeLit: number }).eyeLit = 9;
    expect(restoreSave(saved)).toBeNull();
    const station = worldStationsNear(
      flightStationContext(model.state.flight!),
      ECONOMY,
      4,
      40000,
      model.state.flight!.player,
    )[0]!;
    ensureStation(CONTENT, station.id, model.state.flight!);
    visit(model, station.id);
    expect(model.contextAction).toBe("dock");
    model.interact();
    expect(model.state.docked).toBe(station.id);
  });
});

it("fits a save from when the courses had more rings to the rings they have", () => {
  const model = launch(173);
  Object.assign(model.state.progress[4].needle!, {
    approach: "independent",
    briefed: true,
    met: true,
  });
  const restored = (rings: Record<string, number>) => {
    const save = JSON.parse(model.save()) as ReturnType<typeof relaunch>["state"];
    Object.assign(save.progress[4].needle!, rings);
    return restoreSave(save)?.progress[4].needle;
  };
  const cleared = { bobbinLit: 3, braidLit: 5, eyeLit: 6, practiceLit: 2 };
  expect(restored({ bobbinLit: 6, braidLit: 8, eyeLit: 10, practiceLit: 4 })).toMatchObject(
    cleared,
  );
  expect(restored({ bobbinLit: 6, braidLit: 3, eyeLit: 0, practiceLit: 4 })).toMatchObject({
    ...cleared,
    braidLit: 3,
    eyeLit: 0,
  });
});
