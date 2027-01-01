import { describe, expect, it } from "vitest";

import { ACHIEVEMENTS } from "../data/achievements.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { galaxyProjects, PROJECTS } from "../data/projects.ts";
import { radarRanges } from "../data/ranges.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { boardAndJump, relaunch, supportEntropy } from "../testing/launch.ts";
import {
  achievementProgress,
  type AchievementTotals,
  achievementTotals,
  newAchievements,
  recordAchievement,
  recordEarnedPaint,
  recordEarnedUpgrade,
  recordSavedAchievementFacts,
  unlockAchievements,
} from "./achievements.ts";
import { exploredCell, exploredPercent, recordFlownPath } from "./explored.ts";
import { ensureStation } from "./flight/index.ts";
import { layoutContext } from "./galaxyGeography.ts";
import { resetGalaxy } from "./game/galaxyReset.ts";
import { GameModel, newGameState } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightInput, GameSave, GameState } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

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
  it("lists the 28 campaign badges followed by five galaxy Builders in route order", () => {
    expect(ACHIEVEMENTS.slice(0, 28).map(({ id }) => id)).toEqual([
      "newNavigator",
      "homeAgain",
      "aDifferentWay",
      "captainsChallenge",
      "clearSkies",
      "strongholdBreaker",
      "chartCollector",
      "astrasAtlas",
      "fullCircle",
      "sixFullCircles",
      "portOfCall",
      "findersKeepers",
      "helpingHand",
      "reliableHand",
      "backForMore",
      "fullPalette",
      "fullyArmed",
      "completeArsenal",
      "shipshape",
      "fullRefit",
      "seasonedPilot",
      "veteranNavigator",
      "secondWind",
      "notAScratch",
      "threeForOne",
      "quickWork",
      "stillFlying",
      "oreAndAway",
    ]);
    expect(ACHIEVEMENTS).toHaveLength(33);
    expect(
      ACHIEVEMENTS.slice(28).map(({ condition, counted, id, name }) => ({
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

  it("counts unique active unlocks across the entire catalog", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const history = model.state.achievements.unlocked;
    history.push(
      "steadyHands",
      "communityBuilder",
      "fullMagazine",
      "blockadeBreaker",
      "project:greenhouseRing",
      "goodCause",
      "goodNeighbor",
      "localRegular",
    );
    expect(model.achievementUnlockedPercent).toBe(0);
    history.push(ACHIEVEMENTS[0]!.id, ACHIEVEMENTS[0]!.id);
    expect(model.achievementUnlockedPercent).toBe(Math.floor(100 / ACHIEVEMENTS.length));
    history.push(...ACHIEVEMENTS.slice(1, -1).map(({ id }) => id));
    expect(model.achievementUnlockedPercent).toBeLessThan(100);
    history.push(ACHIEVEMENTS.at(-1)!.id);
    expect(model.achievementUnlockedPercent).toBe(100);
    expect(unlocked(relaunch(CONTENT, model.save()))).toEqual(history);
  });

  it("counts exactly the retained achievement categories", () => {
    expect(ACHIEVEMENTS.filter(({ counted }) => counted).map(({ id }) => id)).toEqual([
      "clearSkies",
      "strongholdBreaker",
      "chartCollector",
      "astrasAtlas",
      "fullCircle",
      "sixFullCircles",
      "portOfCall",
      "findersKeepers",
      "reliableHand",
      "backForMore",
      "fullPalette",
      "fullyArmed",
      "completeArsenal",
      "shipshape",
      "fullRefit",
      "seasonedPilot",
      "veteranNavigator",
      "stillFlying",
      "oreAndAway",
      "builder:sunflower",
      "builder:whirlpool",
      "builder:needle",
      "builder:andromeda",
      "builder:cartwheel",
    ]);
  });
});

describe("Cartographer lifetime evidence", () => {
  it("counts the same landmark once per galaxy and persists credit through Restart", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const first = landmarkSites({}, 1)[0]!.id;
    const other = landmarkSites({}, 2)[0]!.id;
    for (const galaxy of [1, 2] as const) {
      const landmark = galaxy === 1 ? first : other;
      model.recordAchievement({ galaxy, id: landmark, kind: "chartAcquired" });
      model.recordAchievement({ galaxy, id: landmark, kind: "chartAcquired" });
    }
    expect(view(model, "Cartographer").progress).toEqual({ have: 2, need: 50 });
    model.restart();
    expect(view(model, "Cartographer").progress).toEqual({ have: 2, need: 50 });
    model.recordAchievement({ galaxy: 1, id: first, kind: "chartAcquired" });
    expect(view(model, "Cartographer").progress).toEqual({ have: 2, need: 50 });
  });

  it("backfills only unsold charts in a legacy save and preserves the evidence through a galaxy reset", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const saved = model.saveDocument();
    const [saleable, unproven] = landmarkSites({}, 1);
    saved.progress[1].charted = [saleable!.id, unproven!.id];
    saved.progress[1].unsoldCharts = [saleable!.id];
    saved.achievements.charted = { 1: [saleable!.id, unproven!.id] };
    expect(saved.achievements.saleableCharts).toBeUndefined();
    const continued = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
    expect(view(continued, "Cartographer").progress).toEqual({ have: 1, need: 50 });
    expect(continued.state.achievements.saleableCharts).toEqual({ 1: [saleable!.id] });
    const reset = resetGalaxy(saved, 173);
    expect(reset.achievements.saleableCharts).toEqual({ 1: [saleable!.id] });
    const again = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, reset);
    expect(view(again, "Cartographer").progress).toEqual({ have: 1, need: 50 });
    expect(restoreSave(again.save())?.achievements.saleableCharts).toEqual({ 1: [saleable!.id] });
  });

  it("silently unlocks from proven legacy stock and rejects invalid lifetime identities", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const saved = model.saveDocument();
    const charts = landmarkSites({}, 1)
      .slice(0, 50)
      .map(({ id }) => id);
    expect(charts).toHaveLength(50);
    saved.progress[1].charted = charts;
    saved.progress[1].unsoldCharts = charts;
    const continued = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
    expect(view(continued, "Cartographer").unlocked).toBe(true);
    expect(continued.achievementNotice).toBeUndefined();
    expect(continued.state.achievements.pendingFlightCelebrations ?? []).not.toContain(
      "chartCollector",
    );
    for (const saleableCharts of [
      { 1: [charts[0], charts[0]] },
      { 1: ["unknown"] },
      { 9: [charts[0]] },
    ]) {
      expect(
        restoreSave({ ...saved, achievements: { ...saved.achievements, saleableCharts } }),
      ).toBeNull();
    }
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
});

describe("recorded chapter outcomes", () => {
  it("uses only verified optional captain defeats and the completed Phantom aftermath", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    old.progress[3].sounder = { outcome: "defeated", phase: "resolved" };
    Object.assign(old.progress[6], { holodisk: true, questComplete: true });
    const state = newAchievements();
    recordSavedAchievementFacts(radarRanges(1).places, state, old.progress);
    expect(unlockAchievements(ACHIEVEMENTS, achievementTotals(old.progress), state, old)).toEqual(
      [],
    );
    old.progress[1].capitalBoss = { outcome: "salvaged", phase: "resolved", site: { x: 0, y: 0 } };
    recordSavedAchievementFacts(radarRanges(1).places, state, old.progress);
    expect(unlockAchievements(ACHIEVEMENTS, achievementTotals(old.progress), state, old)).toEqual(
      [],
    );
    old.progress[1].capitalBoss = { outcome: "defeated", phase: "resolved", site: { x: 0, y: 0 } };
    old.progress[6].phantom = {
      aftermathComplete: true,
      broken: [...PHANTOM_DESTINATIONS],
      flagshipKnown: true,
      freed: [...PHANTOM_DESTINATIONS],
    };
    recordSavedAchievementFacts(radarRanges(1).places, state, old.progress);
    expect(
      unlockAchievements(ACHIEVEMENTS, achievementTotals(old.progress), state, old).map(
        ({ id }) => id,
      ),
    ).toEqual(["homeAgain", "captainsChallenge"]);
    expect(state.defeatedCaptains).toEqual(["captainTally"]);
    delete old.progress[1].capitalBoss;
    old.progress[4].capitalBoss = { outcome: "defeated", phase: "resolved", site: { x: 0, y: 0 } };
    old.progress[5].redact = {
      outcome: "defeated",
      phase: "resolved",
      relay: { x: 0, y: 0 },
      site: { x: 0, y: 0 },
    };
    for (let repeat = 0; repeat < 2; repeat++) {
      recordSavedAchievementFacts(radarRanges(1).places, state, old.progress);
      expect(unlockAchievements(ACHIEVEMENTS, achievementTotals(old.progress), state, old)).toEqual(
        [],
      );
    }
    const clearSkies = ACHIEVEMENTS.find(({ id }) => id === "clearSkies")!;
    expect(achievementProgress(achievementTotals(old.progress), clearSkies.goal, state)).toEqual({
      have: 3,
      need: 4,
    });
    old.progress[2].claim = {
      fieldId: "claim-field",
      fieldSite: { x: 0, y: 0 },
      outcome: "defeated",
      phase: "resolved",
      site: { x: 0, y: 0 },
    };
    recordSavedAchievementFacts(radarRanges(1).places, state, old.progress);
    expect(unlockAchievements(ACHIEVEMENTS, achievementTotals(old.progress), state, old)).toEqual([
      clearSkies,
    ]);
    expect(
      restoreSave({
        ...new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument(),
        achievements: state,
      })?.achievements.defeatedCaptains,
    ).toEqual(["captainTally", "captainCadence", "captainRedact", "captainClaim"]);
  });
});

describe("lifetime map coverage", () => {
  it("backfills five full charts silently and unlocks the sixth only at the Map's 100%", () => {
    // A lattice of flown cells covers the charting circle, except for the omitted central cell.
    const runs: string[] = [];
    let next = 0;
    for (let y = -30000; y <= 30000; y += 3000) {
      for (let x = -30000; x <= 30000; x += 3000) {
        if (x !== 0 || y !== 0) {
          const index = exploredCell({ x, y });
          runs.push((index - next).toString(36), "1");
          next = index + 1;
        }
      }
    }
    const partial = runs.join(".");
    const centre = { x: 0, y: 0 };
    const full = recordFlownPath(partial, centre, centre);
    expect(exploredPercent(radarRanges(1).places, partial)).toBe(99);
    expect(exploredPercent(radarRanges(1).places, full)).toBe(100);

    const saved = launched().saveDocument();
    saved.progress[1].explored = partial;
    const single = relaunch(CONTENT, saved);
    expect(view(single, "Full Circle")).toMatchObject({
      progress: { have: 99, need: 100 },
      unlocked: false,
    });
    for (const galaxy of GALAXY_NUMBERS.filter((id) => id !== 1)) {
      saved.progress[galaxy].explored = full;
    }
    const model = relaunch(CONTENT, saved);
    expect(view(model, "Full Circle").unlocked).toBe(true);
    expect(view(model, "Completionist").progress).toEqual({ have: 5, need: 6 });
    expect(model.achievementNotice).toBeUndefined();
    expect(model.map?.mapped).toBe(99);
    const flight = model.state.flight!;
    flight.objects = [];
    flight.player = { ...centre };
    flight.velocity = { x: 0, y: 0 };
    model.step(0.001, idle);
    expect(model.map?.mapped).toBe(100);
    expect(view(model, "Completionist").unlocked).toBe(true);
    expect(unlocked(model).filter((id) => id === "sixFullCircles")).toHaveLength(1);
    const nextModel = relaunch(CONTENT, resetGalaxy(model.saveDocument(), 173));
    expect(view(nextModel, "Completionist").unlocked).toBe(true);
    expect(nextModel.state.achievements.mapped).toEqual(model.state.achievements.mapped);
    nextModel.restart();
    expect(view(nextModel, "Completionist").unlocked).toBe(true);
  });
});

describe("collections and helping", () => {
  it("keeps counting after the unlock on exactly the entries whose count can pass its target", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.achievements.unlocked = ACHIEVEMENTS.map(({ id }) => id);
    model.state.achievements.jobs = 10;
    model.recordAchievement({ kind: "jobCompleted" });
    expect(view(model, "Reliable Hand").progress).toEqual({ have: 11, need: 10 });
    expect(model.achievements.filter(({ progress }) => progress).map(({ name }) => name)).toEqual([
      "Stronghold Breaker",
      "Cartographer",
      "Port of Call",
      "Finders Keepers",
      "Reliable Hand",
      "Back for More",
      "Seasoned Pilot",
      "Veteran Navigator",
      "Still Flying",
      "Master Miner",
    ]);
  });

  it("keeps the retired one-galaxy badge in a save without unlocking Cartographer", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    old.achievements.unlocked = ["cartographer"];
    const model = relaunch(CONTENT, old);
    expect(unlocked(model)).toContain("cartographer");
    expect(view(model, "Cartographer").unlocked).toBe(false);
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
    const result = unlockAchievements(catalog, achievementTotals(game.progress), state, game);
    expect(result).toEqual(catalog);
    expect(result[0]).toBe(helped);
    expect(result[1]).toBe(first);
    expect(state.unlocked).toBe(earned);
    expect(earned).toEqual(catalog.map(({ id }) => id));
    expect(achievementProgress(achievementTotals(game.progress), helped.goal, state)).toEqual({
      have: 30,
      need: 1,
    });
    expect(unlockAchievements(catalog, achievementTotals(game.progress), state, game)).toEqual([]);
    expect(state.unlocked).toBe(earned);
    expect(earned).toEqual(catalog.map(({ id }) => id));
  });

  it("keeps unavailable totals locked even when their retained counters are positive", () => {
    const state = newAchievements();
    state.earnedPaints = ["classic"];
    const totals = { landmarks: {}, paints: 0 };
    const catalog = ACHIEVEMENTS.filter(({ goal }) => ["paints", "chartAll"].includes(goal.kind));
    expect(catalog.length).toBeGreaterThan(0);
    expect(unlockAchievements(catalog, totals, state, newGameState())).toEqual([]);
  });

  it("counts paints owned with Classic and unlocks Full Palette once every paint is owned", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    expect(view(model, "Full Palette").progress).toEqual({
      have: 1,
      need: Object.keys(ECONOMY.paints).length,
    });
    for (const scheme of Object.keys(ECONOMY.paints)) {
      recordEarnedPaint(model.state.achievements, scheme);
    }
    model.recordAchievement({ kind: "jobCompleted" });
    expect(unlocked(model)).toContain(id("Full Palette"));
    expect(view(model, "Full Palette").progress).toBeUndefined();
  });

  it("counts lifetime jobs separately from activities and restores the tenth without replay", () => {
    const save = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    save.achievements.jobs = 9;
    save.achievements.unlocked = ["goodNeighbor", "goodCause", "localRegular", "helpingHand"];
    save.progress[1].lastCompletedStationJob = "delivery";
    save.progress[2].lastCompletedStationJob = "survey";
    const model = relaunch(CONTENT, save);
    expect(view(model, "Reliable Hand").progress).toEqual({ have: 9, need: 10 });
    model.recordAchievement({ id: "supplyRun", kind: "activityCompleted" });
    expect(view(model, "Reliable Hand").progress).toEqual({ have: 9, need: 10 });
    model.recordAchievement({ kind: "jobCompleted" });
    expect(view(model, "Reliable Hand").unlocked).toBe(true);
    const resumed = relaunch(CONTENT, model.save());
    expect(unlocked(resumed)).toEqual([
      "goodNeighbor",
      "goodCause",
      "localRegular",
      "helpingHand",
      "reliableHand",
    ]);
    expect(
      resumed.achievements.some(({ id }) =>
        ["goodCause", "goodNeighbor", "localRegular"].includes(id),
      ),
    ).toBe(false);
    expect(resumed.achievementNotice).toBeUndefined();
  });

  it("backfills first-completion flags only, then counts each run ID once through a galaxy reset", () => {
    const save = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    save.achievements.activities = 80;
    save.progress[4].activityCompleted = true;
    save.progress[6].activityCompleted = true;
    const model = relaunch(CONTENT, resetGalaxy(save, 173));
    expect(view(model, "Back for More").progress).toEqual({ have: 2, need: 3 });
    model.recordAchievement({ id: "dockRepairRun", kind: "activityCompleted" });
    expect(view(model, "Back for More").progress).toEqual({ have: 2, need: 3 });
    model.recordAchievement({ id: "miningContract", kind: "activityCompleted" });
    expect(view(model, "Back for More").unlocked).toBe(true);
    expect(model.state.achievements.completedActivities).toEqual([
      "threadNeedle",
      "dockRepairRun",
      "miningContract",
    ]);
    expect(relaunch(CONTENT, model.save()).state.achievements.completedActivities).toEqual(
      model.state.achievements.completedActivities,
    );
  });

  it("counts landmarks and projects toward their own catalogs", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    expect(achievementTotals(model.state.progress)).toEqual({
      landmarks: Object.fromEntries(
        GALAXY_NUMBERS.map((galaxy) => [galaxy, landmarkSites({}, galaxy).length]),
      ),
      paints: Object.keys(ECONOMY.paints).length,
    });
    for (const site of landmarkSites({}, 2).slice(0, 3)) {
      model.recordAchievement({ galaxy: 2, id: site.id, kind: "landmarkCharted" });
    }
    model.recordAchievement({ id: PROJECTS[1]![0]!.id, kind: "projectFunded" });
    expect(view(model, "Astra's Atlas").progress).toMatchObject({ have: 3 });
    expect(unlocked(model)).toEqual([]);
    expect(view(model, "Sunflower Builder").progress).toEqual({ have: 1, need: 3 });
    expect(view(model, "Cartwheel Builder").progress).toEqual({ have: 0, need: 2 });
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

  it("counts the landmarks of the game's own layouts, before entry and after a galaxy reset", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const totals = (progress: GameState["progress"]) =>
      GALAXY_NUMBERS.map(
        (galaxy) => landmarkSites(layoutContext(progress[galaxy].geography), galaxy).length,
      );
    const { landmarks } = achievementTotals(model.state.progress);
    expect(Object.values(landmarks)).toEqual(totals(model.state.progress));
    const saved = model.saveDocument();
    // A seed whose layout holds a different number of landmarks.
    const seed = [1, 2, 3, 4].find(
      (layoutSeed) => landmarkSites({ layoutSeed }, 1).length !== landmarks[1],
    )!;
    const reset = resetGalaxy(saved, seed);
    expect(achievementTotals(reset.progress).landmarks[1]).toBe(
      landmarkSites({ layoutSeed: seed }, 1).length,
    );
  });

  it("counts Astra's Atlas over all six galaxies", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    for (const galaxy of [1, 2, 3] as const) {
      for (const site of landmarkSites({}, galaxy)) {
        model.recordAchievement({ galaxy, id: site.id, kind: "landmarkCharted" });
      }
    }
    expect(view(model, "Astra's Atlas")).toMatchObject({
      progress: {
        have: ([1, 2, 3] as const).reduce(
          (sum, galaxy) => sum + landmarkSites({}, galaxy).length,
          0,
        ),
        need: GALAXY_NUMBERS.reduce((sum, galaxy) => sum + landmarkSites({}, galaxy).length, 0),
      },
      unlocked: false,
    });
  });

  it("counts charting toward the total its system supplies", () => {
    const totals: AchievementTotals = {
      ...achievementTotals(newGameState().progress),
      landmarks: { 1: 2, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1 },
    };
    const state = newAchievements();
    const game = newGameState();
    const goal = (name: string) => ACHIEVEMENTS.find((entry) => entry.name === name)!.goal;
    recordAchievement(state, { galaxy: 1, id: "a", kind: "landmarkCharted" });
    recordAchievement(state, { galaxy: 2, id: "a", kind: "landmarkCharted" });
    recordAchievement(state, { galaxy: 2, id: "a", kind: "landmarkCharted" });
    recordAchievement(state, { galaxy: 2, id: "b", kind: "landmarkCharted" });
    expect(achievementProgress(totals, goal("Astra's Atlas"), state)).toEqual({ have: 3, need: 9 });
    expect(unlockAchievements(ACHIEVEMENTS, totals, state, game)).toEqual([]);
  });
});

describe("Finders Keepers", () => {
  const ofKind = (model: GameModel, wreck: boolean) =>
    landmarkSites(flightWorldContext(model.state.flight!), 1).filter(
      ({ kind }) => (kind === "wreck") === wreck,
    );

  it("counts a wreck landmark on its first Scan, and no other kind", () => {
    const model = launched();
    const flight = model.state.flight!;
    const scan = ({ id, x, y }: { id: string; x: number; y: number }) => {
      flight.objects = [];
      flight.player = { x, y };
      flight.velocity = { x: 0, y: 0 };
      model.state.dialogue = null;
      expect(model.useTarget).toEqual({ action: "scan", id });
      model.interact();
      expect(model.state.progress[1].charted).toContain(id);
    };
    scan(ofKind(model, false)[0]!);
    expect(model.state.achievements.wrecksSalvaged).toBeUndefined();
    scan(ofKind(model, true)[0]!);
    expect(model.state.achievements.wrecksSalvaged).toBe(1);
  });

  it("credits an old save's scanned wrecks once, never lowering a larger total", () => {
    const model = launched();
    const saved = model.saveDocument();
    let wrecks = 0;
    for (const galaxy of [1, 2] as const) {
      const sites = landmarkSites(layoutContext(saved.progress[galaxy].geography), galaxy);
      saved.progress[galaxy].charted = sites.map(({ id }) => id);
      wrecks += sites.filter(({ kind }) => kind === "wreck").length;
    }
    expect(wrecks).toBeGreaterThanOrEqual(25);
    saved.achievements.wrecksSalvaged = 3;
    const once = relaunch(CONTENT, saved);
    expect(once.state.achievements.wrecksSalvaged).toBe(wrecks);
    expect(view(once, "Finders Keepers").unlocked).toBe(true);
    expect(relaunch(CONTENT, once.save()).state.achievements.wrecksSalvaged).toBe(wrecks);

    saved.achievements.wrecksSalvaged = wrecks + 1;
    expect(relaunch(CONTENT, saved).state.achievements.wrecksSalvaged).toBe(wrecks + 1);
  });
});

it("earns Port of Call on the thirtieth real Dock and deduplicates a return visit", () => {
  const first = launched();
  const flight = first.state.flight!;
  const stations = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    1,
    60_000,
    flight.player,
  );
  expect(stations.length).toBeGreaterThanOrEqual(30);
  const [destination, ...others] = stations;
  const saved = first.saveDocument();
  saved.progress[1].greetings = Object.fromEntries(others.slice(0, 29).map(({ id }) => [id, 2]));
  saved.progress[1].stations.push(destination!.id);
  const model = relaunch(CONTENT, saved);
  expect(view(model, "Port of Call").progress).toEqual({ have: 29, need: 30 });
  const current = model.state.flight!;
  current.objects = [];
  const station = ensureStation(CONTENT, destination!.id, current)!;
  current.player = { x: station.x, y: station.y };
  current.velocity = { x: 0, y: 0 };
  expect(model.contextAction).toBe("dock");
  model.interact();
  expect(model.state.docked).toBe(destination!.id);
  expect(view(model, "Port of Call").unlocked).toBe(true);
  expect(model.achievementNotice).toBeUndefined();
  const continued = relaunch(CONTENT, model.save());
  expect(continued.state.achievements.pendingFlightCelebrations).toContain("portOfCall");
  continued.undock();
  for (let step = 0; step < 100; step++) {
    continued.step(0.1, idle);
    if (
      continued.conversation?.text ===
      "Thirty stations. Penny’s already picked her favorite welcome mat."
    ) {
      break;
    }
    continued.dismissConversation();
  }
  expect(continued.achievementNotice).toEqual({ name: "Port of Call" });
  expect(continued.state.achievements.pendingFlightCelebrations).toBeUndefined();
  continued.interact();
  expect(continued.state.achievements.dockedStations?.[1]).toHaveLength(30);
  expect(unlocked(continued).filter((id) => id === "portOfCall")).toHaveLength(1);
  expect(resetGalaxy(continued.saveDocument(), 173).achievements.dockedStations?.[1]).toHaveLength(
    30,
  );
});

it("credits the exact real ore pickup and ignores cargo from a legacy hold or cheat", () => {
  const initial = launched();
  initial.state.flight!.cargo = 1_000;
  const model = relaunch(CONTENT, initial.save());
  expect(view(model, "Master Miner").progress).toEqual({ have: 0, need: 5_000 });
  expect(model.cheat("addOre")).toBe(true);
  expect(view(model, "Master Miner").progress?.have).toBe(0);
  model.state.achievements.oreCollected = 4_995;
  const flight = model.state.flight!;
  const { x, y } = flight.player;
  const cargo = flight.cargo;
  flight.objects = [
    { amount: 5, hp: 1, id: "ore-proof", kind: "pickup", radius: 10, role: "cargo", x, y },
  ];
  model.step(0.01, idle);
  expect(flight.cargo).toBe(cargo + 5);
  expect(model.flightEvents).toContainEqual(
    expect.objectContaining({ id: "ore-proof", ore: 5, type: "collected" }),
  );
  expect(view(model, "Master Miner").unlocked).toBe(true);
  model.step(0.01, idle);
  expect(model.state.achievements.oreCollected).toBe(5_000);
  flight.cargo = 0;
  const resumed = relaunch(CONTENT, resetGalaxy(model.saveDocument(), 173));
  expect(resumed.state.achievements.oreCollected).toBe(5_000);
  expect(view(resumed, "Master Miner").unlocked).toBe(true);
});

describe("earned loadout and combat milestones", () => {
  it("uses the catalog final level, records a real purchase, and excludes direct cheat grants", () => {
    const laser = { kind: "weaponUpgrade", weapon: "laser" } as const;
    for (const galaxy of [1, 2] as const) {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked.push(2);
      model.startGalaxy(galaxy);
      model.state.dialogue = null;
      model.state.economy.stardust = 100_000;
      const flight = model.state.flight!;
      flight.levels.weapons.laser = galaxy === 1 ? 1 : 4;
      for (const site of worldStationsNear(
        flightStationContext(flight),
        ECONOMY,
        galaxy,
        30_000,
        flight.player,
      )) {
        model.state.docked = site.id;
        if (model.requestPurchase(laser).kind === "confirm") {
          break;
        }
      }
      expect(model.buy(laser).kind).toBe("bought");
      expect(model.state.achievements.earnedWeaponLevels?.laser).toBe(galaxy === 1 ? 2 : 5);
      const early = galaxy === 1;
      expect(view(model, "Fully Armed")).toMatchObject(
        early ? { progress: { have: 2, need: 5 }, unlocked: false } : { unlocked: true },
      );
      expect(model.cheat("unlockAllWeapons")).toBe(true);
      expect(model.cheat("maxWeaponLevels")).toBe(true);
      expect(model.cheat("unlockAllEquipment")).toBe(true);
      const old = model.saveDocument();
      delete old.achievements.earnedWeaponLevels;
      old.achievements.unlocked = old.achievements.unlocked.filter((id) => id !== "fullyArmed");
      expect(restoreSave(old)).not.toBeNull();
      const continued = relaunch(CONTENT, old);
      expect(view(continued, "Fully Armed").unlocked).toBe(!early);
      expect(continued.state.achievements.earnedWeaponLevels).toEqual({ laser: early ? 2 : 5 });
      expect(continued.achievementNotice).toBeUndefined();
      expect(resetGalaxy(old, 173).achievements.earnedWeaponLevels).toEqual({
        laser: early ? 2 : 5,
      });
      expect(view(continued, "Complete Arsenal").progress).toEqual({
        have: early ? 0 : 1,
        need: 6,
      });
      expect(view(continued, "Full Refit").progress).toEqual({ have: 0, need: 4 });
    }
  });

  it("keeps upgrade achievements earned at level four, and counts on toward level five", () => {
    const saved = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    saved.achievements.earnedWeaponLevels = { laser: 4 };
    saved.achievements.unlocked.push("fullyArmed");
    const model = relaunch(CONTENT, saved);
    expect(view(model, "Fully Armed").unlocked).toBe(true);
    expect(view(model, "Complete Arsenal")).toMatchObject({
      progress: { have: 0, need: 6 },
      unlocked: false,
    });
    recordEarnedUpgrade(model.state.achievements, { weapon: "laser" }, 5);
    expect(view(model, "Complete Arsenal").progress).toEqual({ have: 1, need: 6 });
  });

  it("counts only distinct earned maxima, even after weaker repeat upgrades and Restart", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const { achievements, economy } = model.state;
    for (const weapon of [
      "laser",
      "multiLaser",
      "rapidMissile",
      "heavyMissile",
      "scattershot",
      "phaser",
    ] as const) {
      economy.levels.weapons[weapon] = ECONOMY.weaponUpgradePrices[weapon].length + 1;
      recordEarnedUpgrade(achievements, { weapon }, economy.levels.weapons[weapon]);
    }
    for (const track of ["shield", "engine", "tractor", "radar"] as const) {
      economy.levels[track] = ECONOMY.trackPrices[track].length + 1;
      recordEarnedUpgrade(achievements, { track }, economy.levels[track]);
    }
    economy.levels.engine = 2;
    recordEarnedUpgrade(achievements, { track: "engine" }, economy.levels.engine);
    const continued = relaunch(CONTENT, model.save());
    continued.restart();
    for (const name of ["Fully Armed", "Complete Arsenal", "Shipshape", "Full Refit"]) {
      expect(view(continued, name).unlocked).toBe(true);
    }
  });

  it("backfills existing defeat totals exactly once, quietly and across a galaxy reset", () => {
    const saved = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    delete saved.achievements.defeats;
    for (const galaxy of GALAXY_NUMBERS) {
      saved.progress[galaxy].destroyedEnemies = galaxy === 6 ? 500 : 100;
    }
    const model = relaunch(CONTENT, saved);
    expect(model.state.achievements.defeats).toBe(1_000);
    expect(view(model, "Seasoned Pilot").unlocked).toBe(true);
    expect(view(model, "Veteran Navigator").unlocked).toBe(true);
    model.startGalaxy(1);
    model.step(1 / 60, idle);
    expect(model.achievementNotice).toBeUndefined();
    const continued = relaunch(CONTENT, resetGalaxy(model.saveDocument(), 173));
    expect(continued.state.achievements.defeats).toBe(1_000);
    continued.restart();
    expect(continued.state.achievements.defeats).toBe(1_000);
  });
});

describe("notices and persistence", () => {
  it("waits under a flight cover, freezes the current line and presents unlocks once in order", () => {
    const model = launched();
    model.recordAchievement({ kind: "jobCompleted" });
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
    // The next unlock waits out the conversation gap. The shield stays full so no hit ends the
    // flight first.
    const flight = model.state.flight!;
    let waited = 0;
    while (!model.achievementNotice && waited < 2 * CONVERSATION_TUNING.gapSeconds) {
      flight.shield = model.shieldMax;
      model.step(0.05, idle);
      waited += 0.05;
    }
    expect(waited).toBeGreaterThan(CONVERSATION_TUNING.gapSeconds - 0.1);
    expect(model.achievementNotice).toEqual({ name: "Helping Hand" });
    model.dismissConversation();
    model.step(0.05, idle);
    expect(model.achievementNotice).toBeUndefined();
  });

  it("backfills funded projects and real finale eligibility while retaining retired history silently", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const saved = JSON.parse(old.save()) as GameSave;
    saved.achievements.activities = 80;
    saved.achievements.allies = ["not-in-roster", "marlo", "pip"];
    saved.achievements.unlocked = ["grandfathered", "project:greenhouseRing", "communityBuilder"];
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
    for (const galaxy of [1, 3, 4, 5] as const) {
      saved.progress[galaxy].activityCompleted = true;
    }
    expect(restoreSave(saved)).not.toBeNull();
    const model = relaunch(CONTENT, saved);
    expect(unlocked(model)).toEqual(
      expect.arrayContaining([
        "grandfathered",
        "communityBuilder",
        "project:greenhouseRing",
        "builder:sunflower",
        "builder:whirlpool",
        "builder:needle",
        "builder:andromeda",
        "builder:cartwheel",
        "backForMore",
      ]),
    );
    expect(unlocked(model).filter((id) => id.startsWith("project:"))).toEqual([
      "project:greenhouseRing",
    ]);
    expect(model.achievements.some(({ id }) => id.startsWith("project:"))).toBe(false);
    expect(model.state.achievements.allies).not.toContain("mica");
    expect(model.state.achievements.activities).toBe(80);
    const silentlyRestored = model.save();
    model.startGalaxy(1);
    model.step(0.05, idle);
    expect(model.achievementNotice).toBeUndefined();
    const last = relaunch(CONTENT, silentlyRestored);
    last.state.progress[2].activityCompleted = true;
    last.recordAchievement({ id: "courierRun", kind: "activityCompleted" });
    last.recordAchievement({ id: "courierRun", kind: "activityCompleted" });
    expect(last.state.achievements.allies.filter((id) => id === "mica")).toHaveLength(1);
    last.restart();
    expect(last.state.achievements.activities).toBe(82);
  });

  it("backfills all 17 optional allies silently on loading a save", () => {
    const saved = JSON.parse(
      new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).save(),
    ) as GameSave;
    for (const galaxy of ROUTE.filter((entry) => entry !== 6)) {
      Object.assign(saved.progress[galaxy], {
        holodisk: true,
        questComplete: true,
        resolved: true,
        ...([1, 2, 4].includes(galaxy) ? { activityCompleted: true } : {}),
      });
      for (const project of galaxyProjects(galaxy)) {
        saved.progress[galaxy].donated[project.id] = project.cost;
      }
    }
    saved.achievements.allies = [];
    const model = relaunch(CONTENT, saved);
    expect(model.state.achievements.allies).toHaveLength(17);
    model.startGalaxy(1);
    model.step(0.05, idle);
    expect(model.achievementNotice).toBeUndefined();
  });

  it("keeps achievements, counts and paints ever owned on Restart", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.started = true;
    model.recordAchievement({ kind: "jobCompleted" });
    model.recordAchievement({ galaxy: 1, id: "nebula", kind: "landmarkCharted" });
    recordEarnedPaint(model.state.achievements, "iris");
    model.recordAchievement({ id: "supplyRun", kind: "activityCompleted" });
    model.restart();
    expect(model.state.started).toBe(false);
    expect(model.state.economy.paints).toEqual([ECONOMY.defaultPaint]);
    expect(model.state.achievements).toMatchObject({
      activities: 1,
      charted: { 1: ["nebula"] },
      earnedPaints: [ECONOMY.defaultPaint, "iris"],
      jobs: 1,
      unlocked: [id("Helping Hand")],
    });
    expect(view(model, "Full Palette").progress?.have).toBe(2);
  });

  it("saves and restores achievements, rejecting a malformed record", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.recordAchievement({ kind: "jobCompleted" });
    const saved = JSON.parse(model.save());
    expect(restoreSave(saved)?.achievements).toEqual(model.state.achievements);
    expect(restoreSave({ ...saved, achievements: { ...saved.achievements, jobs: -1 } })).toBeNull();
    expect(restoreSave({ ...saved, achievements: { unlocked: "x" } })).toBeNull();
    for (const earnedPaints of [["unknown"], [ECONOMY.defaultPaint, ECONOMY.defaultPaint]]) {
      expect(
        restoreSave({ ...saved, achievements: { ...saved.achievements, earnedPaints } }),
      ).toBeNull();
    }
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
