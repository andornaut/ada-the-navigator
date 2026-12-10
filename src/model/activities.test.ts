import { describe, expect, it, vi } from "vitest";

import {
  ACTIVITIES,
  ACTIVITY_REWARDS,
  CALF,
  MINING_CONTRACT_DEPOSITS,
} from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS, lineDuration } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { HUNTING_PACKS } from "../data/galaxyFeatures.ts";
import { JOB_TUNING } from "../data/jobs.ts";
import { questReward } from "../data/questRewards.ts";
import { TARGET_MARKER_RANGE } from "../data/targetMarkers.ts";
import type { GalaxyNumber, GameContent, Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { playOpening, relaunch, supportEntropy } from "../testing/launch.ts";
import {
  acceptActivity,
  activityOffer,
  activityOfferName,
  completeActivity,
  heldActivity,
  resetCourier,
  stepCourier,
  validActivity,
} from "./activities.ts";
import { calfRouteMidpoint, calfStart, crossesCurrent } from "./calf.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { hit } from "./flight/hitResolution.ts";
import { activateRequiredRoute, ensureDestination, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { activityTerms } from "./game/stationVisits.ts";
import { flightStationContext, stationDisplayName, worldStationsNear } from "./stations/index.ts";
import type { FlightState, GameState, HeldActivity } from "./types.ts";

// Counts how often GameModel works out a place's activity terms (repeat badge offers).
vi.mock("./game/stationVisits.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./game/stationVisits.ts")>();
  return { ...actual, activityTerms: vi.fn(actual.activityTerms) };
});

/** Test support: admit the saved required encounter and defeat its actual guard. */
function defeatStoryGuard(content: GameContent, flight: FlightState, id: string): void {
  const encounter = activateRequiredRoute(content, id, flight);
  if (encounter.status === "resolved") {
    return;
  }
  if (encounter.status !== "created" && encounter.status !== "existing") {
    throw new Error(`Expected the saved required guard for ${id}, got ${encounter.status}`);
  }
  const guard = encounter.guard;
  if (guard.routeId !== id || guard.enemy?.archetype !== "frigate") {
    throw new Error(`Expected the actual required frigate for ${id}`);
  }
  hit(content, guard.enemy.hp, null, guard, flight, []);
}

/**
 * The same held target is absent beyond TARGET_MARKER_RANGE and present just inside it, without
 * advancing play.
 */
function expectJobIndicatorRange(model: GameModel, target: Vec & { id: string }): void {
  const flight = model.state.flight!;
  const before = flight.player;
  const match = expect.objectContaining({ id: target.id, kind: "job", x: target.x, y: target.y });
  flight.player = { x: target.x + TARGET_MARKER_RANGE + 1, y: target.y };
  expect(model.indicatorTargets).not.toContainEqual(match);
  flight.player = { x: target.x + TARGET_MARKER_RANGE - 1, y: target.y };
  expect(model.indicatorTargets).toContainEqual(match);
  flight.player = before;
}

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
/** A chapter complete: its quest done and its holodisk recovered. */
const complete = { holodisk: true, questComplete: true };

// A flight in a galaxy whose chapter is complete, with Ada at one of its story places.
/** Docks at the hub and takes the mining contract from the head of its board, then undocks. */
function takeContract(model: GameModel): void {
  model.interact();
  expect(model.state.docked).toBe("hub");
  expect(model.acceptJob("miningContract")).toBe("accepted");
  model.undock();
}

/** Ada at a story place, its chapter complete and resolved, else with its holodisk to recover. */
function atPlace(galaxy: GalaxyNumber, place: string, chapterDone = true) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3];
  if (galaxy === 1) {
    model.startGalaxy(galaxy);
    playOpening(model);
  }
  const progress = model.state.progress[galaxy];
  Object.assign(progress, {
    holodisk: chapterDone,
    introduced: true,
    questComplete: true,
    resolved: chapterDone,
    stage: galaxy === 1 ? 4 : 5,
  });
  progress.known = [...new Set([...progress.known, place])];
  if (galaxy !== 1) {
    model.startGalaxy(galaxy);
    playOpening(model);
  }
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.objects = [];
  const at = ensureDestination(CONTENT, place, flight);
  // Sunflower's supply runs go to a known station at least 3000 from the issuer.
  if (galaxy === 1) {
    progress.stations = [supplyStation(flight, at).id];
  }
  flight.player = { x: at.x, y: at.y };
  flight.velocity = { x: 0, y: 0 };
  if (galaxy === 1) {
    defeatStoryGuard(CONTENT, flight, place);
  }
  return model;
}

/** Galaxy one's nearest station at least the delivery minimum from a point. */
function supplyStation(flight: FlightState, from: Vec) {
  const gap = (site: Vec) => Math.hypot(site.x - from.x, site.y - from.y);
  return worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, from)
    .filter((site) => gap(site) >= JOB_TUNING.delivery.min)
    .sort((a, b) => gap(a) - gap(b))[0]!;
}

/** Ada at a known place in the flight, at rest. */
function flyTo(model: GameModel, place: string) {
  const flight = model.state.flight!;
  if (!model.state.progress[flight.galaxy].known.includes(place)) {
    model.state.progress[flight.galaxy].known.push(place);
  }
  const at = ensureDestination(CONTENT, place, flight);
  flight.player = { x: at.x, y: at.y };
  flight.velocity = { x: 0, y: 0 };
  if (flight.galaxy === 1) {
    defeatStoryGuard(CONTENT, flight, place);
  }
  model.state.dialogue = null;
}

const OFFERS = [
  [1, "growers", "Fresh food for the station traders. Would you carry it?", "Grower"],
  [1, "workshop", "A station ordered these repaired tools. Could you take them?", "Workshop"],
  [1, "salvagers", "A station shop needs these spare parts. Will you bring them?", "Salvager"],
  [
    3,
    "family",
    "One of our young ones swam off to play. Could you guide them home? Stay close. They follow friends.",
    "Whale family",
  ],
] as const;

// A family position whose first guide has a qualifying calf start.
const FAMILY = ((): Vec => {
  for (let x = -20000; x <= 20000; x += 2500) {
    for (let y = -20000; y <= 20000; y += 2500) {
      if (calfStart(3, { x, y }, 0)) {
        return { x, y };
      }
    }
  }
  throw new Error("no family position with a calf start");
})();

// Whirlpool with the family at FAMILY and Ada there.
function atFamily() {
  const model = atPlace(3, "family");
  const flight = model.state.flight!;
  const family = flight.objects.find((o) => o.kind === "destination" && o.id === "family")!;
  Object.assign(family, FAMILY);
  flight.player = { ...FAMILY };
  return { family, flight, model };
}

describe("repeatable activities", () => {
  const courier = (): HeldActivity => ({
    courier: { patrolSpawned: true, position: { x: 0, y: 0 } },
    id: "courierRun",
    kind: "activity",
    place: "pip",
    reward: 165,
    start: { x: 0, y: 0 },
    target: { id: "settlement", x: 5000, y: 0 },
  });

  it("heads each activity's Talk offer with its name and no other page", () => {
    expect(activityOfferName(1, "activity:growers")).toBe("Supply run");
    expect(activityOfferName(3, "activity:family")).toBe("Guide a calf");
    expect(activityOfferName(4, "activity:elderLoom")).toBe("Thread the needle");
    expect(activityOfferName(5, "activity:courier")).toBe("Courier run");
    expect(activityOfferName(2, "activity:hub")).toBe("Mining contract");
    expect(ACTIVITIES[2]!.name).toBe("Mining contract");
    for (const [galaxy, context] of [
      [1, "activityActive:growers"],
      [1, "activity:courier"],
      [1, "activity:family"],
      [3, "approach"],
      [6, "activity:courier"],
    ] as const) {
      expect(activityOfferName(galaxy, context), context).toBeNull();
    }
  });

  it("waits beyond 600, resumes at the boundary and clamps arrival at the settlement", () => {
    const held = courier();
    expect(stepCourier({ baseSpeed: 100, dt: 1, player: { x: 601, y: 0 } }, held)).toBe(false);
    expect(held.courier!.position).toEqual({ x: 0, y: 0 });
    expect(stepCourier({ baseSpeed: 100, dt: 1, player: { x: 600, y: 0 } }, held)).toBe(false);
    expect(held.courier!.position).toEqual({ x: 70, y: 0 });
    held.courier!.position = { x: 4990, y: 0 };
    expect(stepCourier({ baseSpeed: 100, dt: 1, player: { x: 4990, y: 0 } }, held)).toBe(true);
    expect(held.courier!.position).toEqual({ x: 5000, y: 0 });
  });

  it("preserves courier position and patrol through a saved Continue, resetting only when requested", () => {
    const held = courier();
    held.courier!.position = { x: 400, y: 20 };
    const saved = JSON.parse(JSON.stringify(held)) as HeldActivity;
    expect(validActivity(5, saved as unknown as Record<string, unknown>)).toBe(true);
    expect(saved.courier).toEqual({ patrolSpawned: true, position: { x: 400, y: 20 } });
    resetCourier(saved);
    expect(saved.courier).toEqual({ patrolSpawned: false, position: { x: 0, y: 0 } });
    expect(saved.start).toEqual({ x: 0, y: 0 });
    expect(saved.target).toEqual(held.target);
    expect(saved.courier!.position).not.toBe(saved.start);
  });

  it("initializes a courier run once and refuses incomplete terms or an occupied slot", () => {
    const book: Pick<GameState, "tasks"> = { tasks: {} };
    expect(acceptActivity(5, complete, book, "pip", { reward: 165 })).toBe(false);
    const terms = {
      reward: 165,
      start: { x: 0, y: 0 },
      target: { id: "settlement", x: 5000, y: 0 },
    };
    expect(acceptActivity(5, complete, book, "pip", terms)).toBe(true);
    expect(heldActivity(5, book)?.courier).toEqual({
      patrolSpawned: false,
      position: { x: 0, y: 0 },
    });
    expect(acceptActivity(5, complete, book, "pip", terms)).toBe(false);
  });

  it("rejects incomplete courier saves and courier state attached to another activity", () => {
    const held = courier();
    const saved = held as unknown as Record<string, unknown>;
    for (const patch of [
      { start: undefined },
      { target: undefined },
      { target: { x: 5, y: 6 } },
      { courier: undefined },
      { courier: { patrolSpawned: 1, position: { x: 0, y: 0 } } },
      { courier: { patrolSpawned: false, position: { x: Infinity, y: 0 } } },
    ]) {
      expect(validActivity(5, { ...saved, ...patch })).toBe(false);
    }
    expect(
      validActivity(4, {
        courier: held.courier,
        id: "threadNeedle",
        lit: 0,
        place: "elderLoom",
        reward: 150,
      }),
    ).toBe(false);
  });

  it("keeps repeatable Needle gates separate from chapter progress and releases its task slot", () => {
    const book: Pick<GameState, "tasks"> = { tasks: {} };
    const chapter = complete;
    expect(acceptActivity(4, chapter, book, "elderLoom", { reward: 50 })).toBe(true);
    expect(book.tasks[4]).toEqual({
      cleanRun: true,
      id: "threadNeedle",
      kind: "activity",
      lit: 0,
      place: "elderLoom",
      reward: 50,
    });
    expect(activityOffer(4, chapter, book, "elderLoom")).toBeUndefined();
    expect(completeActivity(4, book)).toBe(200);
    expect(completeActivity(4, book)).toBe(0);
    expect(activityOffer(4, chapter, book, "elderLoom")?.id).toBe("threadNeedle");
    expect(acceptActivity(4, chapter, book, "elderLoom", { reward: 50 })).toBe(true);
    expect(book.tasks[4]).toMatchObject({ cleanRun: true, lit: 0 });
  });

  it("validates saved Needle gate counts and rejects chapter or foreign activity fields", () => {
    const saved = { id: "threadNeedle", lit: 0, place: "elderLoom", reward: 50 };
    for (const lit of [0, 1, 7, 8, 9, 10]) {
      expect(validActivity(4, { ...saved, lit }), String(lit)).toBe(true);
    }
    for (const lit of [undefined, -1, 11, 1.5, NaN, "3"]) {
      expect(validActivity(4, { ...saved, lit }), String(lit)).toBe(false);
    }
    expect(validActivity(4, { ...saved, place: "needleEye" })).toBe(false);
    expect(validActivity(4, { ...saved, start: { x: 1, y: 2 } })).toBe(false);
    expect(validActivity(4, { ...saved, cleanRun: false })).toBe(true);
    expect(validActivity(4, { ...saved, cleanRun: "false" })).toBe(false);
    expect(
      validActivity(2, {
        deposited: 0,
        id: "miningContract",
        lit: 0,
        place: "hub",
        reward: 180,
      }),
    ).toBe(false);
  });

  it("pays the approved rewards across the repeatable activities", () => {
    expect(ACTIVITY_REWARDS).toEqual({ 2: 105, 3: 50, 4: 165, 5: 180 });
    expect(ACTIVITIES[3]?.reward).toBe(105);
    expect(ACTIVITIES[2]?.reward).toBe(100);
    expect(ACTIVITIES[1]?.reward).toBeUndefined();
    expect(ACTIVITIES[4]).toMatchObject({
      id: "threadNeedle",
      places: { elderLoom: "activityLoom" },
      reward: 50,
    });
    expect(ACTIVITIES[5]).toMatchObject({
      id: "courierRun",
      places: { pip: "activityPip" },
      reward: 165,
    });
    expect(ACTIVITIES[6]).toMatchObject({ id: "dockRepairRun", reward: 150 });
  });

  it.each(OFFERS)(
    "galaxy %i's %s offers its activity through Talk with Accept and Not now",
    (galaxy, place, line, speaker) => {
      const model = galaxy === 3 ? atFamily().model : atPlace(galaxy, place);
      model.interact();
      expect(model.state.dialogue).toMatchObject({
        choices: [
          { id: "take", label: "Accept" },
          { id: "skip", label: "Not now" },
        ],
        text: galaxy === 1 ? expect.stringContaining(line) : line,
        title: speaker,
      });
      if (galaxy === 1) {
        expect(model.state.dialogue?.text).toMatch(/\n\n(?:100|150) Stardust$/u);
      }
      expect(model.state.dialogue).not.toBeNull();
      model.choose("take");
      expect(model.state.dialogue).toBeNull();
      expect(model.state.tasks[galaxy]).toMatchObject({
        id: ACTIVITIES[galaxy]!.id,
        kind: "activity",
        place,
      });
    },
  );

  describe("repeat badge offers, worked out at their triggers", () => {
    /** The outpost's Map chip badge, with the outpost inside the explored area. */
    const badged = (model: GameModel, place = "growers") => {
      exploreAround(model.state.progress[1], [
        ensureDestination(CONTENT, place, model.state.flight!),
      ]);
      return model.map!.places.find(({ id }) => id === place)?.repeatable === true;
    };
    const terms = () => {
      const spy = vi.mocked(activityTerms);
      spy.mockClear();
      return spy;
    };

    it("badges every outpost whose Talk would offer now, and none without terms", () => {
      const model = atPlace(1, "growers");
      expect(badged(model)).toBe(true);
      const none = atPlace(1, "growers");
      none.state.progress[1].stations = [];
      expect(badged(none)).toBe(false);
    });

    it("works the offers out again when the chapter completes", () => {
      const model = atPlace(1, "growers", false);
      model.state.progress[1].holodisk = false;
      expect(badged(model)).toBe(false);
      model.state.progress[1].holodisk = true;
      expect(badged(model)).toBe(true);
    });

    it("works the offers out again when Ada learns of a station", () => {
      const model = atPlace(1, "growers");
      const known = model.state.progress[1].stations;
      model.state.progress[1].stations = [];
      expect(badged(model)).toBe(false);
      model.state.progress[1].stations = known;
      expect(badged(model)).toBe(true);
    });

    it("works the offers out again when the task slot changes, keeping the active place", () => {
      const model = atPlace(1, "growers");
      model.state.progress[1].stations = [];
      expect(badged(model)).toBe(false);
      model.state.tasks[1] = { id: "supplyRun", kind: "activity", place: "growers", reward: 1 };
      expect(badged(model)).toBe(true);
      delete model.state.tasks[1];
      expect(badged(model)).toBe(false);
    });

    it("works the offers out once per flight start and trigger, not every frame", () => {
      const model = atPlace(1, "growers");
      const spy = terms();
      try {
        expect(badged(model)).toBe(true);
        const first = spy.mock.calls.length;
        expect(first).toBeGreaterThan(0);
        const area = { height: 360, width: 720, x: 0, y: 0 };
        for (let frame = 0; frame < 5; frame++) {
          model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
          model.pennyMarkers(area);
          badged(model);
        }
        expect(spy.mock.calls.length).toBe(first);
        const resumed = relaunch(CONTENT, model.save());
        expect(badged(resumed)).toBe(true);
        expect(spy.mock.calls.length).toBeGreaterThan(first);
      } finally {
        spy.mockClear();
      }
    });
  });

  it("tracks an activity accepted in Talk, replacing the track", () => {
    const model = atPlace(1, "growers");
    const flight = model.state.flight!;
    flight.track = { id: "growers", kind: "point" };
    model.interact();
    model.choose("take");
    expect(model.state.tasks[1]).toMatchObject({ id: "supplyRun", kind: "activity" });
    expect(model.trackedQuest).toBe("activity:1:supplyRun");
    expect(flight.track).toEqual({ id: "activity:1:supplyRun", kind: "quest" });
  });

  it("badges the offering place's map chip and edge marker while offered or active", () => {
    const model = atPlace(1, "growers");
    exploreAround(model.state.progress[1], [
      ensureDestination(CONTENT, "growers", model.state.flight!),
    ]);
    const chip = () => model.map!.places.find(({ id }) => id === "growers");
    expect(chip()).toMatchObject({ repeatable: true });
    // The offer page heads the dialogue with the activity's name.
    model.interact();
    expect(activityOfferName(1, model.state.dialogue!.context)).toBe("Supply run");
    model.choose("take");
    expect(chip()).toMatchObject({ repeatable: true });
    // Ada away from the outpost: its edge marker carries the repeat badge too.
    const flight = model.state.flight!;
    flight.player = { x: flight.player.x + 1200, y: flight.player.y };
    const area = { height: 360, width: 720, x: 0, y: 0 };
    const marker = model.pennyMarkers(area).find(({ id }) => id === "growers");
    expect(marker).toMatchObject({ repeat: true });
    expect(marker).not.toHaveProperty("lead");
    // A station job in the slot instead: Talk still shows the offer card with Accept refused, so
    // the badge stays.
    model.state.tasks[1] = {
      id: "job",
      item: "",
      kind: "job",
      reward: 1,
      station: model.state.progress[1].stations[0]!,
      target: { id: "", x: 0, y: 0 },
      type: "rescue",
    };
    expect(chip()).toMatchObject({ repeatable: true });
    expect(model.pennyMarkers(area).find(({ id }) => id === "growers")).toMatchObject({
      repeat: true,
    });
    flight.player = { x: flight.player.x - 1200, y: flight.player.y };
    model.interact();
    expect(model.state.dialogue).toMatchObject({
      choices: [{ id: "take", refused: true }, { id: "skip" }],
      context: "activity:growers",
    });
  });

  it("offers nothing before the chapter is complete, and Not now leaves the slot empty", () => {
    const early = atPlace(1, "growers", false);
    early.interact();
    expect(early.state.dialogue?.context).toBe("holodiskHandover");
    const model = atPlace(1, "growers");
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.choose("skip");
    expect(model.state.dialogue).toBeNull();
    expect(model.state.tasks[1]).toBeUndefined();
  });

  it("refuses the hub board's contract while a job holds the slot, and job offers while an activity does", () => {
    const model = atPlace(2, "hub");
    model.state.tasks[2] = {
      id: "job:0",
      item: "an ore pod",
      kind: "job",
      reward: 35,
      station: "s",
      target: { id: "", x: 0, y: 0 },
      type: "rescue",
    };
    expect(activityOffer(2, model.state.progress[2], model.state, "hub")).toBeUndefined();
    model.interact();
    expect(model.state.docked).toBe("hub");
    expect(model.jobBoard().slice(0, 2)).toMatchObject([
      { id: "job:0", state: "held" },
      { id: "miningContract", state: "busy" },
    ]);
    expect(model.acceptJob("miningContract")).toBe("busy");
    expect(model.state.tasks[2]).toMatchObject({ kind: "job" });
    expect(model.jobBusyLine).toBe("Finish or drop your current job first.");
    // An activity in the slot: the board keeps its jobs, and Accept refuses with its own line.
    model.state.tasks[2] = {
      deposited: 4,
      id: "miningContract",
      kind: "activity",
      place: "hub",
      reward: 180,
    };
    expect(model.jobBusyLine).toBe("Finish your activity first.");
    model.state.dialogue = null;
    const jobStation = worldStationsNear(
      flightStationContext(model.state.flight!),
      ECONOMY,
      2,
      100000,
      { x: 0, y: 0 },
    ).find(({ id }) => {
      model.state.docked = id;
      return model.stationServices!.jobs;
    });
    expect(jobStation).toBeDefined();
    model.state.docked = jobStation!.id;
    const offer = model.jobBoard().find((row) => row.kind === "job")!;
    expect(offer.state).toBe("busy");
    expect(model.acceptJob(offer.id)).toBe("busy");
    // The slot is per galaxy.
    expect(activityOffer(1, model.state.progress[1], model.state, "growers")).toBeUndefined();
    Object.assign(model.state.progress[1], complete);
    expect(activityOffer(1, model.state.progress[1], model.state, "growers")).toBe(ACTIVITIES[1]);
  });

  it("heads every board in its galaxy with the active activity, marked Active with Drop", () => {
    const model = atPlace(2, "hub");
    takeContract(model);
    const sites = worldStationsNear(flightStationContext(model.state.flight!), ECONOMY, 2, 30000, {
      x: 0,
      y: 0,
    });
    expect(sites.length).toBeGreaterThan(1);
    for (const site of sites) {
      model.state.docked = site.id;
      expect(model.stationServices).toMatchObject({ heldTask: true, jobs: true });
      const rows = model.jobBoard();
      expect(rows[0]).toMatchObject({
        detail: "Deliver 100 ore in one load.",
        kind: "activity",
        reward: 100,
        state: "held",
        title: "Mining contract",
      });
      expect(rows.length).toBeGreaterThan(1);
      expect(rows.slice(1).every((row) => row.kind === "job" && row.state === "busy")).toBe(true);
      expect(model.acceptJob(rows[1]!.id)).toBe("busy");
    }
    model.state.docked = sites.at(-1)!.id;
    expect(model.dropJob()).toBe(true);
    expect(model.state.tasks[2]).toBeUndefined();
  });

  it("fills the mining objective's goal placeholder from the contract requirement", () => {
    const model = new GameModel(
      {
        ...CONTENT,
        labels: {
          ...CONTENT.labels,
          contractObjective: "Deposit ore at the hub: {have} of {need}.",
        },
      },
      supportEntropy,
      SAVE_RESTORE,
    );
    model.state.selectedGalaxy = 2;
    model.state.tasks[2] = {
      deposited: 9,
      id: "miningContract",
      kind: "activity",
      place: "hub",
      reward: 180,
    };
    expect(model.jobObjective).toBe("Deposit ore at the hub: 9 of 30.");
  });

  it("drops the mining contract from the hub's board without spending cargo", () => {
    const model = atPlace(2, "hub");
    takeContract(model);
    model.state.flight!.cargo = 9;
    expect(model.jobObjective).toBe("Deliver ore to the hub: 9 of 100 aboard.");
    model.interact();
    expect(model.jobBoard()[0]).toMatchObject({ id: "miningContract", state: "held" });
    expect(model.dropJob()).toBe(true);
    expect(model.state.tasks[2]).toBeUndefined();
    expect(model.state.flight!.cargo).toBe(9);
    expect(model.jobBoard()[0]).toMatchObject({ id: "miningContract", state: "offer" });
  });

  it("takes a full 100-ore shipment once after Continue, keeps surplus and offers another contract", () => {
    const model = atPlace(2, "hub");
    const flight = model.state.flight!;
    const story = model.state.progress[2].deposited;
    flight.cargo = 99;
    expect(model.contextAction).toBe("dock");
    takeContract(model);
    expect(heldActivity(2, model.state)).toEqual({
      id: "miningContract",
      kind: "activity",
      place: "hub",
      reward: 100,
      rewardIsFinal: true,
      shipmentOre: 100,
    });
    expect(model.jobObjective).toBe("Deliver ore to the hub: 99 of 100 aboard.");
    expect(model.contextAction).toBe("dock");
    model.interact();
    expect(model.jobBoard()[0]).toMatchObject({ id: "miningContract", reward: 100, state: "held" });
    expect(flight.cargo).toBe(99);
    model.undock();
    flight.cargo = 137;

    const resumed = relaunch(CONTENT, model.save());
    const before = resumed.state.economy.stardust;
    expect(resumed.quests.find(({ id }) => id.includes("miningContract"))?.line.reward).toBe(
      "100 Stardust",
    );
    expect(resumed.contextAction).toBe("deposit");
    resumed.interact();
    expect(resumed.state.flight?.cargo).toBe(37);
    expect(resumed.state.tasks[2]).toBeUndefined();
    expect(resumed.state.progress[2].deposited).toBe(story);
    expect(resumed.state.economy.stardust).toBe(before + 100);
    expect(resumed.state.notice).toBe("Job complete: +100 Stardust");
    expect(resumed.contextAction).toBe("dock");
    resumed.interact();
    expect(resumed.state.economy.stardust).toBe(before + 100);
    expect(resumed.jobBoard()[0]).toMatchObject({
      id: "miningContract",
      reward: 100,
      state: "offer",
    });
    expect(resumed.acceptJob("miningContract")).toBe("accepted");
    expect(resumed.state.flight?.cargo).toBe(37);

    const next = relaunch(CONTENT, resumed.save());
    expect(next.state.economy.stardust).toBe(before + 100);
    expect(next.state.tasks[2]).toEqual(resumed.state.tasks[2]);
  });

  it("continues an accepted legacy 30-ore contract with its partial progress and original payout", () => {
    const game = atPlace(2, "hub");
    const legacy = {
      deposited: 12,
      id: "miningContract",
      kind: "activity",
      place: "hub",
      reward: 180,
    } as const;
    game.state.tasks[2] = legacy;
    const model = relaunch(CONTENT, game.save());
    const flight = model.state.flight!;
    expect(heldActivity(2, model.state)).toEqual(legacy);
    expect(model.jobObjective).toBe("Deposit ore at the hub: 12 of 30.");
    const before = model.state.economy.stardust;
    const story = model.state.progress[2].deposited;
    flight.cargo = 12;
    expect(model.contextAction).toBe("deposit");
    model.interact();
    expect(heldActivity(2, model.state)?.deposited).toBe(24);
    expect(model.state.economy.stardust).toBe(before);
    model.choose("continue");
    flight.cargo = MINING_CONTRACT_DEPOSITS - 24;
    model.interact();
    expect(model.state.progress[2].deposited).toBe(story + 18);
    expect(model.state.tasks[2]).toBeUndefined();
    expect(model.state.economy.stardust).toBe(before + questReward(180));
    expect(model.state.notice).toBe("Job complete: +750 Stardust");
  });

  it("sends a supply run to the nearest known station 3000 away, paying the delivery reward", () => {
    const model = atPlace(1, "growers");
    const flight = model.state.flight!;
    const growers = flight.objects.find((o) => o.kind === "destination" && o.id === "growers")!;
    const site = supplyStation(flight, growers);
    // A nearer station under the minimum and a farther one do not change the destination.
    const others = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40_000,
      growers,
    ).filter(({ id }) => id !== site.id);
    model.state.progress[1].stations = [site.id, ...others.map(({ id }) => id)];
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    const length = Math.hypot(site.x - growers.x, site.y - growers.y);
    const reward = length >= JOB_TUNING.delivery.longFrom ? 150 : 100;
    expect(model.state.dialogue?.text).toContain(`${reward} Stardust`);
    const offer = interactionCopy(1, model.state.dialogue!).lines[0]!.inlineText;
    expect(
      typeof offer === "object" &&
        offer.icons.map(({ end, icon, start }) => [offer.text.slice(start, end), icon]),
    ).toEqual([
      ["Fresh food", "cargo"],
      [`${reward} Stardust`, "stardust"],
    ]);
    model.choose("take");
    expect(heldActivity(1, model.state)).toMatchObject({
      carrying: true,
      place: "growers",
      reward,
      rewardIsFinal: true,
      target: { id: site.id, x: site.x, y: site.y },
    });
    expect(model.jobObjective).toBe("Carry fresh food to the station.");
    // The delivery sentence uses its generic noun. The identified Map point names the station.
    const delivery = {
      id: "job:x",
      item: "seeds",
      reward: 45,
      station: site.id,
      target: { id: site.id, x: site.x, y: site.y },
      type: "delivery",
    } as const;
    expect(model.jobText(delivery).title).toBe("Deliver seeds to the station");
    expect(model.map?.places.find(({ id }) => id === site.id)?.label).toBe(
      stationDisplayName(site.id),
    );
    expectJobIndicatorRange(model, site);
    // Kept with the activity on leaving the galaxy (rules.md "What each event keeps").
    flight.dangerFor = 0;
    model.returnHome();
    expect(heldActivity(1, model.state)?.carrying).toBe(true);
    model.startGalaxy(1);
    playOpening(model);
    model.state.dialogue = null;
    // At the station Use delivers, before Dock.
    const before = model.state.economy.stardust;
    ensureStation(CONTENT, site.id, model.state.flight!);
    const next = model.state.flight!;
    next.player = { x: site.x + 100, y: site.y };
    next.velocity = { x: 0, y: 0 };
    next.dangerFor = 0;
    model.state.dialogue = null;
    model.step(0.05, idle);
    expect(model.state.docked).toBeNull();
    expect(model.contextAction).toBe("deliver");
    model.interact();
    expect(model.state.docked).toBeNull();
    expect(model.state.dialogue).toMatchObject({ context: "deliver" });
    expect(model.state.dialogue).not.toBeNull();
    model.choose("continue");
    expect(model.contextAction).toBe("dock");
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.economy.stardust).toBe(before + reward);
    expect(model.state.notice).toBe(`Job complete: +${reward} Stardust`);
  });

  it("offers the supply run once the holodisk is in, before Ada goes home", () => {
    const model = atPlace(1, "workshop");
    model.state.progress[1].resolved = false;
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(model.state.dialogue?.context).toBe("activity:workshop");
  });

  it("makes no supply run offer without a known station 3000 from the outpost", () => {
    const model = atPlace(1, "growers");
    model.state.progress[1].stations = [];
    expect(model.contextAction).not.toBe("talk");
    model.interact();
    // The chapter is complete, so the outpost replays no story card either.
    expect(String(model.state.dialogue?.context)).not.toMatch(/^(activity|grower)/);
    expect(model.state.tasks[1]).toBeUndefined();
  });

  it("refuses Accept at another outpost while one outpost's supply run is held", () => {
    const model = atPlace(1, "growers");
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    flyTo(model, "workshop");
    model.interact();
    expect(model.state.dialogue).toMatchObject({
      choices: [{ id: "take", refused: true }, { id: "skip" }],
      context: "activity:workshop",
    });
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    const notice = "Finish your activity first.";
    expect(model.state.notice).toBe(notice);
    expect(heldActivity(1, model.state)?.place).toBe("growers");

    const advance = (seconds: number) => {
      const steps = Math.ceil(seconds / 0.05);
      for (let i = 0; i < steps; i++) {
        model.step(seconds / steps, idle);
      }
    };
    advance(lineDuration(notice));
    expect(model.noticeOpacity).toBe(1);
    expect(model.state.notice).toBe(notice);
    model.choose("skip");

    advance(lineDuration(notice) - 0.25);
    expect(model.noticeOpacity).toBeCloseTo(0.5, 9);
    model.interact();
    expect(model.state.dialogue?.context).toBe("activity:workshop");
    advance(1);
    expect(model.noticeOpacity).toBeCloseTo(0.5, 9);
    model.choose("skip");

    advance(0.2);
    expect(model.state.notice).toBe(notice);
    expect(model.noticeOpacity).toBeCloseTo(0.1, 9);
    advance(0.05);
    expect(model.state.notice).not.toBe(notice);
  });

  it("keeps an accepted activity through save and restore, and rejects one not the galaxy's", () => {
    const model = atPlace(2, "hub");
    model.interact();
    model.choose("take");
    const saved = JSON.parse(model.save()) as GameState;
    expect(restoreSave(JSON.stringify(saved))!.tasks[2]).toEqual(saved.tasks[2]);
    for (const bad of [
      { deposited: 0, id: "supplyRun", kind: "activity", place: "hub", reward: 180 },
      { deposited: 0, id: "miningContract", kind: "activity", place: "growers", reward: 180 },
      { deposited: 0, id: "miningContract", kind: "activity", place: "hub", reward: 50 },
      { id: "miningContract", kind: "activity", place: "hub", reward: 180 },
      { deposited: -1, id: "miningContract", kind: "activity", place: "hub", reward: 180 },
      {
        carrying: true,
        deposited: 0,
        id: "miningContract",
        kind: "activity",
        place: "hub",
        reward: 180,
      },
      {
        deposited: 0,
        id: "miningContract",
        kind: "activity",
        place: "hub",
        reward: 180,
        target: { id: "x", x: 0, y: 0 },
      },
    ]) {
      const broken = JSON.parse(JSON.stringify(saved)) as { tasks: Record<number, unknown> };
      broken.tasks[2] = bad;
      expect(restoreSave(JSON.stringify(broken)), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("Guide a calf", () => {
  it("starts the calf 5000 to 8000 from the family, with the line home crossing a current", () => {
    for (let guides = 0; guides < 6; guides++) {
      const start = calfStart(3, FAMILY, guides);
      if (!start) {
        continue;
      }
      const reach = Math.hypot(start.x, start.y);
      expect(reach).toBeGreaterThanOrEqual(CALF.distance[0]);
      expect(reach).toBeLessThanOrEqual(CALF.distance[1]);
      expect(crossesCurrent(3, { x: FAMILY.x + start.x, y: FAMILY.y + start.y }, FAMILY)).toBe(
        true,
      );
    }
    // The same galaxy and count give the same spot.
    expect(calfStart(3, FAMILY, 0)).toEqual(calfStart(3, FAMILY, 0));
    // With no current to cross, no spot qualifies and the family makes no offer.
    expect(calfStart(1, { x: 0, y: 0 }, 0)).toBeNull();
  });

  it.each(["dismiss", "finish"] as const)(
    "restores the interrupted calf acknowledgement and can %s it before the instruction",
    (ending) => {
      const { flight, model } = atFamily();
      model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
      model.interact();
      model.choose("take");
      model.step(0.05, idle);
      const calf = flight.calf!;
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      flight.player = { x: calf.x + CALF.follow - 10, y: calf.y };
      model.step(0.05, idle);

      const confirmation = "That step is done.";
      const instruction = "Next stop, the whale family.";
      expect(calf.following).toBe(true);
      expect(model.conversation).toMatchObject({ speaker: "astra", text: confirmation });
      model.step(0.05, idle);
      expect(model.conversation?.elapsed).toBeGreaterThan(0);
      expect(flight.taskGuidance?.pending[0]?.confirmation).toBe("pending");

      const resumed = relaunch(CONTENT, model.save());
      const resumedFlight = resumed.state.flight!;
      resumed.step(0.05, idle);
      expect(resumed.conversation?.text).toBe(confirmation);
      expect(resumedFlight.taskGuidance?.pending[0]?.confirmation).toBe("pending");
      if (ending === "dismiss") {
        resumed.dismissConversation();
      } else {
        const steps = Math.ceil(lineDuration(confirmation) / 0.05);
        for (let step = 0; step < steps; step++) {
          resumed.step(0.05, idle);
        }
      }
      expect(resumedFlight.taskGuidance?.pending[0]?.confirmation).toBeUndefined();
      resumed.step(0.05, idle);
      expect(resumed.conversation).toMatchObject({
        quest: { category: "job" },
        speaker: "astra",
        text: instruction,
      });
      expect(resumedFlight.taskGuidance?.pending).toEqual([]);

      const after = relaunch(CONTENT, resumed.save());
      const afterFlight = after.state.flight!;
      const afterCalf = afterFlight.calf!;
      after.step(0.05, idle);
      expect(after.conversation?.text).not.toBe(instruction);
      expect(afterCalf.following).toBe(true);
      afterFlight.player = { x: afterCalf.x + CALF.release + 10, y: afterCalf.y };
      after.step(0.05, idle);
      expect(afterCalf.following).toBe(false);
      afterFlight.player = { x: afterCalf.x + CALF.follow - 10, y: afterCalf.y };
      after.step(0.05, idle);
      expect(afterCalf.following).toBe(true);
      expect(afterFlight.taskGuidance?.pending).toEqual([]);
      expect(after.conversation?.text).not.toBe(confirmation);

      const reach = CONTENT.tuning.talkRange;
      afterFlight.player = { x: afterCalf.x + reach + 1, y: afterCalf.y };
      expect(after.contextLabel).not.toBe("Repeat next step");
      afterFlight.player = { x: afterCalf.x + reach - 1, y: afterCalf.y };
      expect(after.useTarget).toEqual({ action: "use", id: "activity:calf" });

      const beforeReplay = after.save();
      after.interact();
      expect(after.save()).toBe(beforeReplay);
      after.step(0.05, idle);
      expect(after.conversation?.text).toBe(`The calf’s already following us. ${instruction}`);
      expect(afterFlight.taskGuidance?.pending).toEqual([]);
    },
  );

  it("waits with its pack, follows Ada from 160 to 340, and completes home with the family", () => {
    const { family, flight, model } = atFamily();
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    const held = heldActivity(3, model.state) as HeldActivity;
    expect(held.start).toEqual(calfStart(3, FAMILY, 0));
    expect(model.state.progress[3].guides).toBe(1);
    expect(model.calfAway).toBe(true);
    model.step(0.05, idle);
    const start = { x: FAMILY.x + held.start!.x, y: FAMILY.y + held.start!.y };
    // Placed at its start; a current there may already have drifted it a little.
    expect(flight.calf).toMatchObject({ following: false });
    expect(Math.hypot(flight.calf!.x - start.x, flight.calf!.y - start.y)).toBeLessThan(5);
    expect(model.jobObjective).toBe("Find the whale calf.");
    expectJobIndicatorRange(model, { id: "activity:calf", x: flight.calf!.x, y: flight.calf!.y });
    // One pack of 3 to 4 fighters waits at the midpoint of the straight line home.
    const pack = flight.objects.filter((o) => o.enemy?.packId === "hunt:calf");
    expect(pack.length).toBeGreaterThanOrEqual(HUNTING_PACKS.count[0]);
    expect(pack.length).toBeLessThanOrEqual(HUNTING_PACKS.count[1]);
    const middle = calfRouteMidpoint(FAMILY, held.start!);
    for (const member of pack) {
      expect(Math.hypot(member.x - middle.x, member.y - middle.y)).toBeLessThan(
        HUNTING_PACKS.spread + 1,
      );
    }
    // Ada within 160 starts the follow; the indicator turns to the family.
    flight.objects = flight.objects.filter((o) => o.kind !== "enemy");
    flight.player = { x: flight.calf!.x + CALF.follow - 10, y: flight.calf!.y };
    model.state.dialogue = null;
    model.step(0.05, idle);
    expect(flight.calf!.following).toBe(true);
    expect(model.jobObjective).toBe("Guide the calf home.");
    expectJobIndicatorRange(model, family);
    // It keeps following out to 340, then waits.
    flight.player = { x: flight.calf!.x + CALF.release - 10, y: flight.calf!.y };
    model.step(0.05, idle);
    expect(flight.calf!.following).toBe(true);
    flight.player = { x: flight.calf!.x + CALF.release + 10, y: flight.calf!.y };
    model.step(0.05, idle);
    expect(flight.calf!.following).toBe(false);
    // Home with the family completes the guide, paying 105 with the notice alone.
    const before = model.state.economy.stardust;
    Object.assign(flight.calf!, { x: family.x + CALF.home - 1, y: family.y });
    model.step(0.05, idle);
    expect(model.state.tasks[3]).toBeUndefined();
    expect(flight.calf).toBeUndefined();
    expect(model.calfAway).toBe(false);
    expect(model.state.economy.stardust).toBe(before + questReward(105));
    expect(model.state.notice).toBe("Job complete: +450 Stardust");
  });

  it("returns the calf to its start and places its pack again on reset, Drop and leaving", () => {
    const { flight, model } = atFamily();
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    const held = heldActivity(3, model.state)!;
    model.step(0.05, idle);
    const start = { x: flight.calf!.x, y: flight.calf!.y };
    Object.assign(flight.calf!, { following: true, x: start.x + 900, y: start.y });
    flight.objects = flight.objects.filter((o) => o.enemy?.packId !== "hunt:calf");
    model.resetActivity(3);
    model.state.dialogue = null;
    model.step(0.05, idle);
    expect(flight.calf).toMatchObject({ following: false });
    expect(Math.hypot(flight.calf!.x - start.x, flight.calf!.y - start.y)).toBeLessThan(1);
    expect(flight.objects.some((o) => o.enemy?.packId === "hunt:calf")).toBe(true);
    // Closing the game resumes the guide exactly.
    Object.assign(flight.calf!, { following: true, x: start.x + 300, y: start.y });
    const restored = relaunch(CONTENT, model.save());
    expect(restored.state.flight!.calf).toEqual(flight.calf);
    // Leaving the galaxy: the next flight's calf starts again from the family, wherever it is.
    flight.dangerFor = 0;
    model.returnHome();
    model.startGalaxy(3);
    playOpening(model);
    model.state.dialogue = null;
    model.step(0.05, idle);
    const next = model.state.flight!;
    const family = next.objects.find((o) => o.kind === "destination" && o.id === "family");
    if (family) {
      expect(next.calf).toMatchObject({ following: false });
      expect(
        Math.hypot(
          next.calf!.x - family.x - held.start!.x,
          next.calf!.y - family.y - held.start!.y,
        ),
      ).toBeLessThan(5);
    }
  });

  it("ends the follow on Travel here, leaving the calf where it is", () => {
    const { flight, model } = atFamily();
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    model.step(0.05, idle);
    flight.calf!.following = true;
    const at = { x: flight.calf!.x, y: flight.calf!.y };
    flight.objects = flight.objects.filter((o) => o.kind !== "enemy");
    flight.dangerFor = 0;
    model.state.dialogue = null;
    model.state.economy.stardust = 50;
    const station = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      3,
      20000,
      flight.player,
    )[0]!;
    model.state.progress[3].stations.push(station.id);
    expect(model.teleport(station.id)).toBe(true);
    expect(flight.calf).toMatchObject({ following: false, x: at.x, y: at.y });
  });

  it("rejects a saved calf that is not a position, velocity and follow flag", () => {
    const { flight, model } = atFamily();
    model.interact();
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    model.step(0.05, idle);
    expect(flight.calf).toBeDefined();
    const saved = JSON.parse(model.save()) as { flight: { calf: Record<string, unknown> } };
    for (const bad of [{ following: "yes" }, { velocity: null }, { x: "far" }]) {
      const broken = structuredClone(saved);
      Object.assign(broken.flight.calf, bad);
      expect(restoreSave(JSON.stringify(broken)), JSON.stringify(bad)).toBeNull();
    }
  });
});
