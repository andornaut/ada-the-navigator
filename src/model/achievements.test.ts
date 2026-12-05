import { describe, expect, it } from "vitest";

import { ACHIEVEMENTS, PENNY_FIND_RANGE } from "../data/achievements.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE } from "../data/galaxies.ts";
import { NEEDLE } from "../data/needle.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { galaxyProjects, PROJECTS } from "../data/projects.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import {
  boardAndJump,
  playOpening,
  readStory,
  relaunch,
  supportEntropy,
} from "../testing/launch.ts";
import {
  ACHIEVEMENT_TOTALS,
  achievementProgress,
  type AchievementTotals,
  newAchievements,
  reachSensed,
  recordAchievement,
  recordCampaignAchievementFacts,
  recordSavedAchievementFacts,
  recordSensed,
  unlockAchievements,
} from "./achievements.ts";
import { GameModel, newGameState } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import type { FlightInput, GameSave } from "./types.ts";

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

const id = (name: string) => ACHIEVEMENTS.find((achievement) => achievement.name === name)!.id;
const unlocked = (model: GameModel) => model.state.achievements.unlocked;
const view = (model: GameModel, name: string) =>
  model.achievements.find((entry) => entry.name === name)!;
/** A model in galaxy one's first flight, the prologue read. */
function launched(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.start();
  boardAndJump(model, 1);
  expect(model.state.mode).toBe("space");
  return model;
}
describe("Gameplay's achievements", () => {
  it("lists the 20 campaign badges followed by five galaxy Builders in route order", () => {
    expect(ACHIEVEMENTS.slice(0, 20).map(({ id }) => id)).toEqual([
      "newNavigator",
      "gardenBegins",
      "timeToExplore",
      "steadyHands",
      "truthTeller",
      "roomForEveryone",
      "blockadeBreaker",
      "homeAgain",
      "captainsChallenge",
      "smoothFlight",
      "cartographer",
      "astrasAtlas",
      "helpingHand",
      "localRegular",
      "goodNeighbor",
      "friendsEverywhere",
      "goodCause",
      "communityBuilder",
      "goodNose",
      "fullPalette",
    ]);
    expect(ACHIEVEMENTS).toHaveLength(25);
    expect(
      ACHIEVEMENTS.slice(20).map(({ condition, counted, id, name }) => ({
        condition,
        counted,
        id,
        name,
      })),
    ).toEqual(
      ["Sunflower", "Whirlpool", "Needle", "Andromeda", "Cartwheel"].map((name) => ({
        condition: `Fully fund every project in ${name}.`,
        counted: true,
        id: `builder:${name.toLowerCase()}`,
        name: `${name} Builder`,
      })),
    );
    expect(ACHIEVEMENTS.every(({ astra }) => astra.length > 0)).toBe(true);
  });

  it("counts exactly the retained achievement categories", () => {
    expect(ACHIEVEMENTS.filter(({ counted }) => counted).map(({ id }) => id)).toEqual([
      "cartographer",
      "astrasAtlas",
      "localRegular",
      "goodNeighbor",
      "friendsEverywhere",
      "communityBuilder",
      "goodNose",
      "fullPalette",
      "builder:sunflower",
      "builder:whirlpool",
      "builder:needle",
      "builder:andromeda",
      "builder:cartwheel",
    ]);
  });
});

describe("story achievements", () => {
  it("unlocks New Navigator as the prologue ends and announces it in flight", () => {
    const model = launched();
    expect(unlocked(model)).toEqual([id("New Navigator")]);
    model.step(0.05, idle);
    expect(model.achievementNotice).toEqual({ name: "New Navigator" });
    expect(model.conversation).toMatchObject({
      achievement: true,
      speaker: "astra",
      text: "Ready, Navigator? We've got a lot of sky to explore.",
    });
  });

  it("unlocks The Garden Begins when the Sunflower chapter completes", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    playOpening(model);
    Object.assign(model.state.progress[1], {
      discoveries: 3,
      holodisk: true,
      introduced: true,
      known: ["growers", "workshop", "salvagers"],
      opened: true,
      questComplete: true,
      questItem: null,
      resolved: false,
      stage: 4,
    });
    model.returnHome();
    expect(unlocked(model)).not.toContain(id("The Garden Begins"));
    readStory(model);
    expect(model.state.progress[1].resolved).toBe(true);
    expect(unlocked(model)).toContain(id("The Garden Begins"));
    expect(unlocked(model)).not.toContain(id("Room for Everyone"));
  });
});

describe("recorded chapter outcomes", () => {
  it("uses only a defeated optional captain, verified practice and the completed Phantom aftermath", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    old.progress[3].sounder = { outcome: "defeated", phase: "resolved" };
    old.progress[4].needle = {
      approach: "feedback",
      briefed: true,
      eyeLit: 0,
      met: true,
      practiceLit: NEEDLE.practiceGates,
      practiceThanked: true,
    };
    Object.assign(old.progress[6], { holodisk: true, questComplete: true });
    const state = newAchievements();
    recordSavedAchievementFacts(state, old.progress);
    expect(unlockAchievements(ACHIEVEMENTS, ACHIEVEMENT_TOTALS, state, old)).toEqual([]);
    old.progress[1].capitalBoss = { outcome: "salvaged", phase: "resolved", site: { x: 0, y: 0 } };
    recordSavedAchievementFacts(state, old.progress);
    expect(unlockAchievements(ACHIEVEMENTS, ACHIEVEMENT_TOTALS, state, old)).toEqual([]);
    old.progress[1].capitalBoss = { outcome: "defeated", phase: "resolved", site: { x: 0, y: 0 } };
    old.progress[4].needle.practiceNoSpeedRejection = true;
    old.progress[6].phantom = {
      aftermathComplete: true,
      broken: [...PHANTOM_DESTINATIONS],
      flagshipKnown: true,
      freed: [...PHANTOM_DESTINATIONS],
    };
    recordSavedAchievementFacts(state, old.progress);
    expect(
      unlockAchievements(ACHIEVEMENTS, ACHIEVEMENT_TOTALS, state, old).map(({ id }) => id),
    ).toEqual(["homeAgain", "captainsChallenge", "smoothFlight"]);
  });
});

describe("Penny finds", () => {
  it("counts a sensed point once Ada comes within 160, once per point", () => {
    const state = newAchievements();
    recordSensed(state, ["penny:1:cache", "penny:2:hub"]);
    const points = [{ id: "cache", x: PENNY_FIND_RANGE + 1, y: 0 }];
    reachSensed(PENNY_FIND_RANGE, 1, points, { x: 0, y: 0 }, state);
    expect(state.found).toEqual([]);
    reachSensed(PENNY_FIND_RANGE, 1, points, { x: 1, y: 0 }, state);
    expect(state.found).toEqual(["penny:1:cache"]);
    expect(state.finds).toBe(1);
    // Another galaxy's point waits for its own flight; a found point is not sensed again.
    expect(state.sensed).toEqual(["penny:2:hub"]);
    recordSensed(state, ["penny:1:cache"]);
    expect(state.sensed).toEqual(["penny:2:hub"]);
    reachSensed(PENNY_FIND_RANGE, 1, points, { x: 1, y: 0 }, state);
    expect(state.finds).toBe(1);
  });

  it("unlocks Good Nose at the tenth find", () => {
    const state = newAchievements();
    state.finds = 9;
    const game = newGameState();
    expect(unlockAchievements(ACHIEVEMENTS, ACHIEVEMENT_TOTALS, state, game)).toEqual([]);
    state.finds = 10;
    expect(unlockAchievements(ACHIEVEMENTS, ACHIEVEMENT_TOTALS, state, game)).toEqual([
      ACHIEVEMENTS.find(({ name }) => name === "Good Nose"),
    ]);
  });

  it("counts a sensed cache that Ada collects in the same step", () => {
    const model = launched();
    const flight = model.state.flight!;
    flight.objects.push({
      amount: ECONOMY.discoveryStardust,
      hp: 1,
      id: "sensed-cache",
      kind: "pickup",
      radius: CONTENT.tuning.flight.pickupRadius,
      role: "discovery",
      x: flight.player.x + 5,
      y: flight.player.y,
    });
    model.state.achievements.sensed.push("penny:1:sensed-cache");
    model.step(1 / 60, idle);
    expect(flight.objects.some(({ id: object }) => object === "sensed-cache")).toBe(false);
    expect(model.state.achievements.found).toEqual(["penny:1:sensed-cache"]);
    expect(view(model, "Good Nose").progress).toEqual({ have: 1, need: 10 });
  });
});

describe("collections and helping", () => {
  it("unlocks a completed smaller galaxy even when the card counts a larger incomplete galaxy", () => {
    const state = newAchievements();
    const totals = { ...ACHIEVEMENT_TOTALS, landmarks: { 1: 5, 2: 1 } };
    state.charted = { 1: ["a", "b", "c", "d"], 2: ["e"] };
    const cartographer = ACHIEVEMENTS.find(({ id }) => id === "cartographer")!;
    expect(achievementProgress(totals, cartographer.goal, state)).toEqual({ have: 4, need: 5 });
    expect(unlockAchievements([cartographer], totals, state, newGameState())).toEqual([
      cartographer,
    ]);
  });

  it("retains authored unlock order, entry identity and the earned list across repeated evaluation", () => {
    const state = newAchievements();
    const game = newGameState();
    game.prologueSeen = true;
    state.jobs = 30;
    const first = ACHIEVEMENTS.find(({ goal }) => goal.kind === "prologue")!;
    const helped = ACHIEVEMENTS.find(({ goal }) => goal.kind === "jobs")!;
    const catalog = [helped, first];
    const earned = state.unlocked;
    const result = unlockAchievements(catalog, ACHIEVEMENT_TOTALS, state, game);
    expect(result).toEqual(catalog);
    expect(result[0]).toBe(helped);
    expect(result[1]).toBe(first);
    expect(state.unlocked).toBe(earned);
    expect(earned).toEqual(catalog.map(({ id }) => id));
    expect(achievementProgress(ACHIEVEMENT_TOTALS, helped.goal, state)).toEqual({
      have: 30,
      need: 1,
    });
    expect(unlockAchievements(catalog, ACHIEVEMENT_TOTALS, state, game)).toEqual([]);
    expect(state.unlocked).toBe(earned);
    expect(earned).toEqual(catalog.map(({ id }) => id));
  });

  it("keeps unavailable totals locked even when their retained counters are positive", () => {
    const state = newAchievements();
    state.allies = ["friend"];
    state.projects = ["project"];
    state.paints = ["classic"];
    const totals = { allies: 0, landmarks: {}, paints: 0, projects: 0 };
    const catalog = ACHIEVEMENTS.filter(({ goal }) =>
      ["allies", "projects", "paints", "chartOne", "chartAll"].includes(goal.kind),
    );
    expect(catalog.length).toBeGreaterThan(0);
    expect(unlockAchievements(catalog, totals, state, newGameState())).toEqual([]);
  });

  it("counts paints owned with Classic and unlocks Full Palette once every paint is owned", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    expect(view(model, "Full Palette").progress).toEqual({
      have: 1,
      need: Object.keys(ECONOMY.paints).length,
    });
    model.state.economy.paints = Object.keys(ECONOMY.paints);
    model.recordAchievement({ kind: "jobCompleted" });
    expect(unlocked(model)).toContain(id("Full Palette"));
    expect(view(model, "Full Palette").progress).toBeUndefined();
  });

  it("counts successful jobs by local galaxy and distinct types across galaxies", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    expect(view(model, "Good Neighbor").progress).toEqual({ have: 0, need: 4 });
    for (let index = 0; index < 25; index++) {
      model.recordAchievement({ kind: "activityCompleted" });
    }
    for (let index = 0; index < 4; index++) {
      model.recordAchievement({ galaxy: 1, jobType: "delivery", kind: "jobCompleted" });
    }
    model.recordAchievement({ galaxy: 2, jobType: "survey", kind: "jobCompleted" });
    expect(unlocked(model)).toEqual([id("Helping Hand")]);
    expect(view(model, "Local Regular").progress).toEqual({ have: 4, need: 5 });
    expect(view(model, "Good Neighbor").checklist).toEqual([
      { checked: true, id: "survey", label: "Survey" },
      { checked: false, id: "hunt", label: "Hunt" },
      { checked: true, id: "delivery", label: "Delivery" },
      { checked: false, id: "rescue", label: "Rescue" },
    ]);
    model.recordAchievement({ galaxy: 1, jobType: "hunt", kind: "jobCompleted" });
    model.recordAchievement({ galaxy: 3, jobType: "rescue", kind: "jobCompleted" });
    expect(unlocked(model)).toEqual([id("Helping Hand"), id("Local Regular"), id("Good Neighbor")]);
    expect(relaunch(CONTENT, model.save()).state.achievements).toEqual(model.state.achievements);
  });

  it("backfills only verified legacy job facts and preserves the older Good Neighbor unlock", () => {
    const base = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    base.achievements.jobs = 30;
    base.achievements.unlocked = ["goodNeighbor"];
    base.progress[1].lastCompletedStationJob = "delivery";
    base.progress[2].lastCompletedStationJob = "delivery";
    base.progress[6].lastCompletedStationJob = "rescue";
    const model = relaunch(CONTENT, base);
    expect(view(model, "Local Regular").progress).toEqual({ have: 1, need: 5 });
    expect(view(model, "Good Neighbor").unlocked).toBe(true);
    expect(view(model, "Good Neighbor").checklist?.filter(({ checked }) => checked)).toHaveLength(
      2,
    );
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.achievements.stationJobs).toEqual(model.state.achievements.stationJobs);
    expect(resumed.achievementNotice).toBeUndefined();
  });

  it("uses the three cleared settlement ids and retains partial lifetime progress on Restart", () => {
    const base = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const saved = JSON.parse(base.save()) as GameSave;
    saved.achievements.blockade = true;
    saved.progress[6].phantom = {
      broken: PHANTOM_DESTINATIONS.slice(0, 2),
      flagshipKnown: false,
      freed: [],
    };
    const model = relaunch(CONTENT, saved);
    expect(view(model, "Blockade Breaker").unlocked).toBe(false);
    expect(model.state.achievements.brokenBlockades).toEqual(PHANTOM_DESTINATIONS.slice(0, 2));
    const fullSave = structuredClone(saved);
    fullSave.progress[6].phantom!.broken = [...PHANTOM_DESTINATIONS];
    const backfilled = relaunch(CONTENT, fullSave);
    expect(view(backfilled, "Blockade Breaker").unlocked).toBe(true);
    backfilled.startGalaxy(1);
    backfilled.step(0.05, idle);
    expect(backfilled.achievementNotice).toBeUndefined();
    model.restart();
    expect(model.state.progress[6].phantom).toBeUndefined();
    model.state.progress[6].phantom = {
      broken: PHANTOM_DESTINATIONS.slice(2),
      flagshipKnown: false,
      freed: [],
    };
    model.startGalaxy(1);
    model.step(0.05, idle);
    expect(unlocked(model)).toContain("blockadeBreaker");
    expect(model.state.achievements.brokenBlockades).toEqual(PHANTOM_DESTINATIONS);
    const continued = relaunch(CONTENT, model.save());
    expect(view(continued, "Blockade Breaker").unlocked).toBe(true);
    continued.step(0.05, idle);
    expect(continued.achievementNotice).toBeUndefined();
  });

  it("counts landmarks and projects toward the game's own totals", () => {
    expect(ACHIEVEMENT_TOTALS).toEqual({
      allies: 19,
      landmarks: Object.fromEntries(
        GALAXY_NUMBERS.map((galaxy) => [galaxy, landmarkSites(galaxy).length]),
      ),
      paints: Object.keys(ECONOMY.paints).length,
      projects: Object.values(PROJECTS).flat().length,
    });
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    for (const site of landmarkSites(2).slice(0, 3)) {
      model.recordAchievement({ galaxy: 2, id: site.id, kind: "landmarkCharted" });
    }
    model.recordAchievement({ id: PROJECTS[1]![0]!.id, kind: "projectFunded" });
    expect(view(model, "Cartographer").progress).toEqual({
      have: 3,
      need: landmarkSites(2).length,
    });
    expect(view(model, "Community Builder").progress).toEqual({
      have: 1,
      need: ACHIEVEMENT_TOTALS.projects,
    });
    expect(unlocked(model)).toEqual([id("Good Cause")]);
    expect(view(model, "Sunflower Builder").progress).toEqual({ have: 1, need: 3 });
    expect(view(model, "Cartwheel Builder").progress).toEqual({ have: 0, need: 2 });
    for (const site of landmarkSites(2).slice(3)) {
      model.recordAchievement({ galaxy: 2, id: site.id, kind: "landmarkCharted" });
    }
    expect(unlocked(model)).toContain(id("Cartographer"));
  });

  it("counts only distinct funded ids in the local catalog, including retained lifetime ids", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    old.achievements.projects = ["greenhouseRing", "greenhouseRing", "dockingBay", "unknown"];
    old.achievements.unlocked = ["project:greenhouseRing", "project:workshopCrane"];
    const model = relaunch(CONTENT, old);
    expect(view(model, "Sunflower Builder")).toMatchObject({
      progress: { have: 1, need: 3 },
      unlocked: false,
    });
    expect(view(model, "Cartwheel Builder")).toMatchObject({
      progress: { have: 1, need: 2 },
      unlocked: false,
    });
    expect(model.achievements.some(({ id }) => id.startsWith("project:"))).toBe(false);
    expect(unlocked(model)).toContain("project:workshopCrane");
  });

  it("counts Astra's Atlas over all six galaxies and exposes the eligible ally total", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.progress[1].activityCompleted = true;
    model.recordAchievement({ kind: "activityCompleted" });
    for (const galaxy of [1, 2, 3] as const) {
      for (const site of landmarkSites(galaxy)) {
        model.recordAchievement({ galaxy, id: site.id, kind: "landmarkCharted" });
      }
    }
    expect(view(model, "Astra's Atlas")).toMatchObject({
      progress: {
        have: ([1, 2, 3] as const).reduce((sum, galaxy) => sum + landmarkSites(galaxy).length, 0),
        need: GALAXY_NUMBERS.reduce((sum, galaxy) => sum + landmarkSites(galaxy).length, 0),
      },
      unlocked: false,
    });
    expect(view(model, "Friends Everywhere")).toMatchObject({
      progress: { have: 1, need: 19 },
      unlocked: false,
    });
  });

  it("counts charting, allies and projects toward the totals their systems supply", () => {
    const totals: AchievementTotals = {
      ...ACHIEVEMENT_TOTALS,
      allies: 2,
      landmarks: { 1: 2, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1 },
      projects: 3,
    };
    const state = newAchievements();
    const game = newGameState();
    const goal = (name: string) => ACHIEVEMENTS.find((entry) => entry.name === name)!.goal;
    recordAchievement(state, { galaxy: 1, id: "a", kind: "landmarkCharted" });
    recordAchievement(state, { galaxy: 2, id: "a", kind: "landmarkCharted" });
    recordAchievement(state, { galaxy: 2, id: "a", kind: "landmarkCharted" });
    recordAchievement(state, { galaxy: 2, id: "b", kind: "landmarkCharted" });
    // The galaxy with the most charted counts: two of galaxy two's two, which completes it.
    expect(achievementProgress(totals, goal("Cartographer"), state)).toEqual({ have: 2, need: 2 });
    expect(achievementProgress(totals, goal("Astra's Atlas"), state)).toEqual({ have: 3, need: 9 });
    game.progress[1].activityCompleted = true;
    recordCampaignAchievementFacts(state, game.progress);
    recordAchievement(state, { id: "greenhouseRing", kind: "projectFunded" });
    const names = (list: readonly { readonly name: string }[]) => list.map(({ name }) => name);
    expect(names(unlockAchievements(ACHIEVEMENTS, totals, state, game))).toEqual([
      "Cartographer",
      "Good Cause",
    ]);
    game.progress[2].activityCompleted = true;
    recordCampaignAchievementFacts(state, game.progress);
    recordAchievement(state, { id: "courierSchool", kind: "projectFunded" });
    recordAchievement(state, { id: "courierSchool", kind: "projectFunded" });
    recordAchievement(state, { id: "dockingBay", kind: "projectFunded" });
    expect(names(unlockAchievements(ACHIEVEMENTS, totals, state, game))).toEqual([
      "Friends Everywhere",
      "Community Builder",
    ]);
  });
});

describe("notices and persistence", () => {
  it("waits under a flight cover, freezes the current line and presents unlocks once in order", () => {
    const model = launched();
    model.recordAchievement({ kind: "jobCompleted" });
    model.step(0.05, idle, undefined, false, true);
    expect(model.achievementNotice).toBeUndefined();
    model.step(0.05, idle);
    expect(model.achievementNotice).toEqual({ name: "New Navigator" });
    const elapsed = model.conversation!.elapsed;
    model.step(0.3, idle, undefined, false, true);
    expect(model.achievementNotice).toBeUndefined();
    expect(model.conversation?.achievement).toBeUndefined();
    model.step(0.05, idle);
    expect(model.conversation).toMatchObject({ achievement: true });
    expect(model.conversation!.elapsed).toBeCloseTo(elapsed + 0.05);
    model.dismissConversation();
    model.step(0.05, idle);
    expect(model.achievementNotice).toEqual({ name: "Helping Hand" });
    model.dismissConversation();
    model.step(0.05, idle);
    expect(model.achievementNotice).toBeUndefined();
  });

  it("backfills funded projects, real finale eligibility and resolved chapters silently", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const saved = JSON.parse(old.save()) as GameSave;
    saved.achievements.activities = 80;
    saved.achievements.allies = ["not-in-roster"];
    saved.achievements.unlocked = ["grandfathered", "project:greenhouseRing"];
    for (const galaxy of [4, 5] as const) {
      Object.assign(saved.progress[galaxy], {
        holodisk: true,
        questComplete: true,
        resolved: true,
      });
    }
    for (const galaxy of ROUTE) {
      for (const project of galaxyProjects(galaxy)) {
        saved.progress[galaxy].donated[project.id] = project.cost;
      }
    }
    for (const galaxy of [1, 2, 3, 4] as const) {
      saved.progress[galaxy].activityCompleted = true;
    }
    expect(restoreSave(saved)).not.toBeNull();
    const model = relaunch(CONTENT, saved);
    expect(unlocked(model)).toEqual(
      expect.arrayContaining([
        "grandfathered",
        "steadyHands",
        "truthTeller",
        "project:greenhouseRing",
        "builder:sunflower",
        "builder:whirlpool",
        "builder:needle",
        "builder:andromeda",
        "builder:cartwheel",
        "goodCause",
        "communityBuilder",
      ]),
    );
    expect(unlocked(model).filter((id) => id.startsWith("project:"))).toEqual([
      "project:greenhouseRing",
    ]);
    expect(model.achievements.some(({ id }) => id.startsWith("project:"))).toBe(false);
    expect(view(model, "Friends Everywhere").progress).toEqual({ have: 18, need: 19 });
    expect(model.state.achievements.activities).toBe(80);
    const silentlyRestored = model.save();
    model.startGalaxy(1);
    model.step(0.05, idle);
    expect(model.achievementNotice).toBeUndefined();
    const last = relaunch(CONTENT, silentlyRestored);
    last.state.progress[5].activityCompleted = true;
    last.recordAchievement({ kind: "activityCompleted" });
    expect(view(last, "Friends Everywhere").unlocked).toBe(true);
    last.recordAchievement({ kind: "activityCompleted" });
    expect(last.state.achievements.allies.filter((id) => id === "pip")).toHaveLength(1);
    last.restart();
    expect(view(last, "Friends Everywhere").unlocked).toBe(true);
    expect(last.state.achievements.activities).toBe(82);
  });

  it("keeps achievements, counts and paints ever owned on Restart, starting a new world's finds", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.started = true;
    model.recordAchievement({ kind: "jobCompleted" });
    model.recordAchievement({ galaxy: 1, id: "nebula", kind: "landmarkCharted" });
    const point = [{ id: "a", x: 0, y: 0 }];
    recordSensed(model.state.achievements, ["penny:1:a"]);
    reachSensed(PENNY_FIND_RANGE, 1, point, { x: 0, y: 0 }, model.state.achievements);
    model.state.achievements.sensed.push("penny:1:b");
    model.state.economy.paints.push("iris");
    model.recordAchievement({ kind: "activityCompleted" });
    model.restart();
    expect(model.state.started).toBe(false);
    expect(model.state.economy.paints).toEqual([ECONOMY.defaultPaint]);
    expect(model.state.achievements).toMatchObject({
      activities: 1,
      charted: { 1: ["nebula"] },
      finds: 1,
      found: [],
      jobs: 1,
      paints: [ECONOMY.defaultPaint, "iris"],
      sensed: [],
      unlocked: [id("Helping Hand")],
    });
    expect(view(model, "Full Palette").progress?.have).toBe(2);
    // The same point in the new world is a new find.
    recordSensed(model.state.achievements, ["penny:1:a"]);
    reachSensed(PENNY_FIND_RANGE, 1, point, { x: 0, y: 0 }, model.state.achievements);
    expect(model.state.achievements.finds).toBe(2);
  });

  it("saves and restores achievements, rejecting a malformed record", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.recordAchievement({ kind: "jobCompleted" });
    const saved = JSON.parse(model.save());
    expect(restoreSave(saved)?.achievements).toEqual(model.state.achievements);
    expect(restoreSave({ ...saved, achievements: { ...saved.achievements, jobs: -1 } })).toBeNull();
    expect(restoreSave({ ...saved, achievements: { unlocked: "x" } })).toBeNull();
    for (const brokenBlockades of [
      ["unknown"],
      [PHANTOM_DESTINATIONS[0], PHANTOM_DESTINATIONS[0]],
    ]) {
      expect(
        restoreSave({ ...saved, achievements: { ...saved.achievements, brokenBlockades } }),
      ).toBeNull();
    }
  });
});
