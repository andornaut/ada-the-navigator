import { expect, it } from "vitest";

import { ACHIEVEMENTS } from "../../data/achievements.ts";
import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { galaxyProjects } from "../../data/projects.ts";
import { radarRanges } from "../../data/ranges.ts";
import { inspectAdaSave, restoreSave, SAVE_RESTORE } from "../../saving/index.ts";
import { supportEntropy } from "../../testing/launchSeeds.ts";
import { exploredPercent, NO_EXPLORED, recordFlownPath } from "../explored.ts";
import { landmarkSites } from "../landmarks.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import { openRewoundCampaign, rewindCampaign } from "./campaignRewind.ts";
import { GameModel } from "./gameModel.ts";

it("rewinds the campaign while keeping persisted equipment, ore, geography and earned credits", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  const save = model.saveDocument();
  save.unlocked = [1, 2, 3, 4, 5, 6];
  save.prologueSeen = true;
  save.economy.stardust = 314;
  save.flight!.cargo = 67;
  save.achievements.jobs = 3;
  save.achievements.projects = ["greenhouseRing"];
  save.achievements.unlocked = [
    "goodCause",
    "newNavigator",
    "helpingHand",
    "project:greenhouseRing",
  ];
  const progress = save.progress[1];
  Object.assign(progress, {
    charted: [landmarkSites(1)[0]!.id],
    deposited: 9,
    destroyedEnemies: 11,
    discoveries: 6,
    donated: { greenhouseRing: 300 },
    explored: recordFlownPath(NO_EXPLORED, { x: 0, y: 0 }, { x: 0, y: 0 }),
    holodisk: true,
    introduced: true,
    known: ["growers", "holodisk"],
    opened: true,
    questComplete: true,
    questItem: "food",
    resolved: true,
    revealed: ["greenhouseRing"],
    stage: 4,
  });
  save.jobs.made = 8;
  // The projects introductions reopen with the projects they introduce.
  save.seenConversations = [
    "lesson:scan",
    "meeting:1:growers",
    "projects:relay:1",
    "projects:welcome:1",
  ];

  const rewind = rewindCampaign(save);
  expect(rewind).toMatchObject({
    achievements: {
      ...save.achievements,
      allies: ["project:1:greenhouseRing"],
      charted: { 1: progress.charted },
      mapped: { 1: exploredPercent(radarRanges(1).places, progress.explored) },
    },
    dialogue: null,
    docked: null,
    economy: { ...save.economy, cargo: 67 },
    flight: null,
    jobs: { boards: {}, made: 0 },
    mode: "home",
    prologueSeen: true,
    seenConversations: ["lesson:scan"],
    selectedGalaxy: 1,
    tasks: {},
    unlocked: [1],
  });
  expect(rewind.progress[1]).toMatchObject({
    charted: progress.charted,
    deposited: 0,
    destroyedEnemies: 11,
    discoveries: 6,
    donated: {},
    explored: recordFlownPath(NO_EXPLORED, { x: 0, y: 0 }, { x: 0, y: 0 }),
    geography: progress.geography,
    holodisk: false,
    introduced: false,
    known: ["growers"],
    opened: false,
    questComplete: false,
    questItem: null,
    resolved: false,
    revealed: [],
    stage: 0,
  });
  expect(rewind.achievements).not.toBe(save.achievements);
  const next = openRewoundCampaign(CONTENT, supportEntropy, SAVE_RESTORE, save);
  expect(next.state.achievements.unlocked).toEqual(save.achievements.unlocked);
  expect(next.achievements.some(({ id }) => id === "project:greenhouseRing")).toBe(false);
  expect(next.achievements.find(({ id }) => id === "builder:sunflower")).toMatchObject({
    progress: { have: 1, need: 3 },
    unlocked: false,
  });
  expect(next.achievementNotice).toBeUndefined();
  expect(inspectAdaSave(next.save()).status).toBe("valid");
  expect(save.flight!.cargo).toBe(67);
  expect(save.progress[1].holodisk).toBe(true);
});

it("persists the new Sunflower Earth opening and reloads it through Continue", () => {
  const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  old.startGalaxy(1);
  const source = old.saveDocument();
  source.prologueSeen = true;
  const next = openRewoundCampaign(CONTENT, supportEntropy, SAVE_RESTORE, source);
  expect(next.screen).toBe("story");
  expect(next.state.flight).toBeNull();
  expect(next.state.prologueSeen).toBe(true);
  expect(next.storyView?.page).toBeDefined();
  const checks = inspectAdaSave(next.save());
  expect(checks.status).toBe("valid");
  const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, next.save());
  expect(resumed.canContinue).toBe(true);
  resumed.continueGame();
  expect(resumed.storyView?.page).toEqual(next.storyView?.page);
  resumed.storyNext();
  next.storyNext();
  expect(resumed.storyView?.page).toEqual(next.storyView?.page);
  expect(resumed.state.unlocked).toEqual([1]);
});

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it.each(["Restart", "rewind"] as const)(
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
      charted: { 1: [landmarkSites(1)[0]!.id] },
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
      oreCollected: 431,
      paints: [ECONOMY.defaultPaint, "iris"],
      pendingFlightCelebrations: ["aDifferentWay"],
      projects: [galaxyProjects(1)[0]!.id],
      secondWind: true,
      unlocked: [...ids, "fullMagazine"],
    });
    flight.shield = 0.5;
    flight.secondWindPending = true;
    source.economy.stardust = 500;
    const expected = structuredClone(source.achievements);
    expect(restoreSave(source)).not.toBeNull();

    const reset =
      route === "rewind"
        ? openRewoundCampaign(CONTENT, supportEntropy, SAVE_RESTORE, source)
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
    expect(reset.state.flight).toBeNull();
    expect(reset.state.achievements).toEqual(expected);

    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, reset.save());
    expect(resumed.canContinue).toBe(true);
    resumed.continueGame();
    expect(resumed.state.achievements).toEqual(expected);
    expect(resumed.achievements).toHaveLength(31);
    expect(resumed.achievementUnlockedPercent).toBe(100);
    expect(resumed.achievementNotice).toBeUndefined();
    resumed.startGalaxy(1);
    expect(resumed.state.flight?.secondWindPending).toBeUndefined();
  },
);

it.each(["Restart", "rewind"] as const)(
  "credits saved evidence once before %s clears the source",
  (route) => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    old.startGalaxy(1);
    const legacy = old.saveDocument();
    delete legacy.achievements.defeats;
    const site = landmarkSites(1)[0]!;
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
      route === "rewind"
        ? openRewoundCampaign(CONTENT, supportEntropy, SAVE_RESTORE, legacy)
        : new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, legacy);
    if (route === "Restart") {
      reset.restart();
      expect(reset.state.progress[1].explored).toBe(NO_EXPLORED);
      reset.start();
    } else {
      expect(reset.state.progress[1].explored).toBe(firstMap);
    }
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
