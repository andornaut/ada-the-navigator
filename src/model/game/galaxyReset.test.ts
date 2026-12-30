import { expect, it } from "vitest";

import { ACHIEVEMENTS } from "../../data/achievements.ts";
import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { galaxyProjects } from "../../data/projects.ts";
import { radarRanges } from "../../data/ranges.ts";
import { STORY_CALL_SEEN } from "../../data/storyCalls.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../../saving/index.ts";
import { readStory, relaunch, supportEntropy } from "../../testing/launch.ts";
import { completeSunflowerChapter } from "../../testing/sunflowerStory.fixture.ts";
import { exploredPercent, NO_EXPLORED, recordFlownPath } from "../explored.ts";
import { landmarkSites } from "../landmarks.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { GameSave } from "../types.ts";
import { openResetGalaxy, resetGalaxy } from "./galaxyReset.ts";
import { GameModel } from "./gameModel.ts";

/** Seen ids that belong to a galaxy, some of which hold neither its number nor its name. */
const seenOf: Readonly<Record<GalaxyNumber, readonly string[]>> = {
  1: ["chapter:sunflower:growers:approach", "funded:greenhouseRing"],
  2: [
    "chapter:cartwheel:firstDeposit",
    "boss:cartwheel:outrigger-carrier:approach",
    STORY_CALL_SEEN.claimFarewell,
  ],
  3: ["current:first", "route:holodisk:sounder:resolved", "chapter:3:holodisk:pickup:173"],
  4: [
    "chapter:encounter:chargedLance",
    "flight:reaction:needleEye",
    "meeting:4:avi",
    "funded:loomHall",
  ],
  5: ["andromeda:lane-courier:sighted", "greeting:5:lamp", "chapter:encounter:andromedaCourier"],
  6: [
    "archie:held:5",
    STORY_CALL_SEEN.battleAllies,
    STORY_CALL_SEEN.flagshipAttack,
    "phantom:blockade:recovery:first",
  ],
};
const seenIn = (galaxy: GalaxyNumber) => [
  ...seenOf[galaxy],
  `arrival:${galaxy}`,
  `chapter:cue:home:${galaxy}`,
  `guidance:storyLead:${galaxy}`,
  `poi:heard:penny:${galaxy}:landmark:3:1`,
  `projects:relay:${galaxy}`,
  `projects:welcome:${galaxy}`,
];
const SEEN_ANYWHERE = ["lesson:scan", "archie:held:3", "flight:reaction:rescue"];

/** A home save with every galaxy flown, its story, projects and map done, and a job board. */
function finishedSave(): GameSave {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.state.prologueSeen = true;
  const stations = new Map<GalaxyNumber, string>();
  for (const galaxy of GALAXY_NUMBERS) {
    model.startGalaxy(galaxy);
    const flight = model.state.flight!;
    stations.set(
      galaxy,
      worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 60_000, flight.player)[0]!
        .id,
    );
    flight.dangerFor = 0;
    model.returnHome();
    expect(model.state.mode).toBe("home");
  }
  const save = model.saveDocument();
  save.stationRestock = { flightSeconds: 9, stations: {} };
  for (const galaxy of GALAXY_NUMBERS) {
    const station = stations.get(galaxy)!;
    const landmark = landmarkSites({}, galaxy)[0]!.id;
    const projects = galaxyProjects(galaxy);
    Object.assign(save.progress[galaxy], {
      charted: [landmark],
      destroyedEnemies: 11,
      discoveries: 6,
      donated: Object.fromEntries(projects.map(({ cost, id }) => [id, cost])),
      explored: recordFlownPath(NO_EXPLORED, { x: 0, y: 0 }, { x: 0, y: 0 }),
      greetings: { [station]: 2 },
      holodisk: true,
      introduced: true,
      markerKnowledge: { [landmark]: "identified" },
      opened: true,
      questComplete: true,
      resolved: true,
      revealed: projects.map(({ id }) => id),
      stations: [station],
      unsoldCharts: [landmark],
    });
    save.jobs.boards[galaxy] = { [station]: [] };
    save.stationRestock.stations[JSON.stringify([galaxy, station])] = {};
  }
  save.seenConversations = [...SEEN_ANYWHERE, ...GALAXY_NUMBERS.flatMap(seenIn)];
  expect(restoreSave(save)).not.toBeNull();
  return save;
}
const finished = finishedSave();
const without = <T extends object>(record: T, dropped: (key: string) => boolean) =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !dropped(key)));

it.each(GALAXY_NUMBERS)("starts galaxy %i over as in a new game and changes no other", (galaxy) => {
  const saved = { ...structuredClone(finished), selectedGalaxy: galaxy };
  const source = structuredClone(saved);
  const draws = () => {
    let next = 700;
    return () => next++;
  };
  const model = openResetGalaxy(CONTENT, draws(), SAVE_RESTORE, saved);
  expect(saved).toEqual(source);

  const fresh = new GameModel(CONTENT, draws(), SAVE_RESTORE);
  fresh.state.unlocked = [...GALAXY_NUMBERS];
  fresh.state.progress[galaxy].opened = true;
  fresh.startGalaxy(galaxy);
  expect(model.state.progress[galaxy]).toEqual(fresh.state.progress[galaxy]);
  expect(model.state.flight).toMatchObject({ galaxy, seed: fresh.state.flight!.seed });
  expect(model.state.flight!.track).toEqual(fresh.state.flight!.track);
  const questsHere = ({ quests }: GameModel) => quests.filter((quest) => quest.galaxy === galaxy);
  expect(questsHere(model)).toEqual(questsHere(fresh));

  const reset = resetGalaxy(saved, 700);
  const others = (key: string) => key === String(galaxy);
  expect(without(reset.progress, others)).toEqual(without(saved.progress, others));
  expect(reset).toMatchObject({
    economy: saved.economy,
    jobs: { boards: without(saved.jobs.boards, others), made: saved.jobs.made },
    seenConversations: [
      ...SEEN_ANYWHERE,
      ...GALAXY_NUMBERS.filter((id) => id !== galaxy).flatMap(seenIn),
    ],
    selectedGalaxy: galaxy,
    unlocked: saved.unlocked,
  });
  expect(reset.jobs.boards[galaxy]).toBeUndefined();
  expect(Object.keys(reset.stationRestock!.stations)).toHaveLength(5);

  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.mode).toBe("space");
  expect(resumed.state.progress).toEqual(model.state.progress);
});

it("plays a reset galaxy to its end again with later galaxies done", () => {
  const before = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, {
    ...structuredClone(finished),
    selectedGalaxy: 1,
  });
  before.startGalaxy(1);
  before.state.flight!.cargo = 67;
  before.state.tasks[1] = {
    carrying: false,
    id: "supplyRun",
    kind: "activity",
    place: "growers",
    reward: 20,
    rewardIsFinal: true,
  } as never;
  const model = openResetGalaxy(CONTENT, supportEntropy, SAVE_RESTORE, before.saveDocument());
  expect(model.state.tasks[1]).toBeUndefined();
  expect(model.state.flight!.cargo).toBe(67);
  expect(model.projects ?? []).toEqual([]);
  completeSunflowerChapter(model);
  expect(model.state.progress[1]).toMatchObject({ holodisk: true, questComplete: true });
  model.returnHome();
  readStory(model);
  expect(model.state.progress[1].resolved).toBe(true);
  expect(model.state.unlocked).toEqual(GALAXY_NUMBERS);
  expect(model.state.announceGalaxy).toBe(false);
  expect(model.routeFlight).toBeNull();
});

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it.each(["Restart", "reset"] as const)(
  "preserves the lifetime ledger through %s and actual Continue",
  (route) => {
    const before = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    before.startGalaxy(1);
    const source = before.saveDocument();
    const flight = source.flight!;
    const station = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      30_000,
      flight.player,
    )[0]!;
    const ids = ACHIEVEMENTS.map(({ id }) => id);
    Object.assign(source.achievements, {
      activities: 14,
      allies: ["pip"],
      charted: { 1: [landmarkSites({}, 1)[0]!.id] },
      completedActivities: ["threadNeedle", "dockRepairRun"],
      defeatedCaptains: ["captainTally"],
      defeats: 59,
      differentReplay: true,
      dockedStations: { 1: [station.id] },
      earnedPaints: [ECONOMY.defaultPaint, "iris"],
      earnedTrackLevels: { engine: 2 },
      earnedWeaponLevels: { laser: 3 },
      emergencyReturns: 7,
      homeAgain: true,
      hostileStationsDefeated: ["hostile-station:andromeda:173:-1,-2:0"],
      jobs: 3,
      mapped: { 1: 42, 3: 100 },
      notAScratch: true,
      oreCollected: 431,
      paints: [ECONOMY.defaultPaint, "iris"],
      pendingFlightCelebrations: ["aDifferentWay"],
      projects: [galaxyProjects(1)[0]!.id],
      quickWork: true,
      secondWind: true,
      threeForOne: true,
      unlocked: [...ids, "fullMagazine"],
      wrecksSalvaged: 26,
    });
    flight.shield = 0.5;
    flight.secondWindPending = true;
    source.economy.stardust = 500;
    const expected = structuredClone(source.achievements);
    expect(restoreSave(source)).not.toBeNull();

    const reset =
      route === "reset"
        ? openResetGalaxy(CONTENT, supportEntropy, SAVE_RESTORE, source)
        : new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, source);
    if (route === "Restart") {
      expect(reset.screen).toBe("start");
      reset.restart();
      expect(reset.canContinue).toBe(false);
      expect(reset.state.economy.stardust).toBe(0);
      reset.start();
    } else {
      expect(reset.state.economy.stardust).toBe(500);
    }
    expect(reset.state.achievements).toEqual(expected);

    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, reset.save());
    expect(resumed.canContinue).toBe(true);
    resumed.continueGame();
    expect(resumed.state.achievements).toEqual(expected);
    expect(resumed.achievements).toHaveLength(ids.length);
    expect(resumed.achievementUnlockedPercent).toBe(100);
    expect(resumed.achievementNotice).toBeUndefined();
    if (route === "Restart") {
      resumed.startGalaxy(1);
    }
    expect(resumed.state.flight).not.toBeNull();
    expect(resumed.state.flight?.secondWindPending).toBeUndefined();
  },
);

it.each(["Restart", "reset"] as const)(
  "credits saved evidence once before %s clears the source",
  (route) => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    old.startGalaxy(1);
    const legacy = old.saveDocument();
    delete legacy.achievements.defeats;
    const site = landmarkSites({}, 1)[0]!;
    const project = galaxyProjects(1)[0]!;
    legacy.progress[1].charted = [site.id];
    legacy.progress[1].activityCompleted = true;
    legacy.progress[1].destroyedEnemies = 11;
    legacy.progress[1].donated[project.id] = project.cost;
    legacy.progress[1].donated[galaxyProjects(1)[1]!.id] = 1;
    const firstMap = recordFlownPath(NO_EXPLORED, { x: 0, y: 0 }, { x: 0, y: 0 });
    legacy.progress[1].explored = firstMap;
    legacy.economy.paints = [...ECONOMY.paintOrder];
    expect(restoreSave(legacy)).not.toBeNull();

    const reset =
      route === "reset"
        ? openResetGalaxy(CONTENT, supportEntropy, SAVE_RESTORE, legacy)
        : new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, legacy);
    if (route === "Restart") {
      reset.restart();
      reset.start();
    }
    expect(reset.state.progress[1].explored).toBe(NO_EXPLORED);
    expect(reset.state.progress[1].donated).toEqual({});
    expect(reset.state.progress[1].activityCompleted).toBeUndefined();
    const expected = structuredClone(reset.state.achievements);
    expect(expected).toMatchObject({
      charted: { 1: [site.id] },
      completedActivities: ["supplyRun"],
      defeats: 11,
      mapped: { 1: exploredPercent(radarRanges(1).places, firstMap) },
      paints: [ECONOMY.defaultPaint],
      projects: [project.id],
    });
    expect(expected.allies).toContain(`project:1:${project.id}`);
    expect(expected.unlocked).not.toContain("fullPalette");

    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, reset.save());
    resumed.continueGame();
    expect(resumed.state.achievements).toEqual(expected);
    if (route === "Restart") {
      resumed.startGalaxy(1);
      const flight = resumed.state.flight!;
      flight.player = { x: 10_000, y: 0 };
      flight.velocity = { x: 0, y: 0 };
      flight.objects = [];
      resumed.step(0.01, idle);
      expect(resumed.map?.mapped).toBe(exploredPercent(radarRanges(1).places, firstMap));
      expect(resumed.achievements.find(({ id }) => id === "fullCircle")?.progress).toEqual({
        have: exploredPercent(radarRanges(1).places, firstMap),
        need: 100,
      });
    }
  },
);
