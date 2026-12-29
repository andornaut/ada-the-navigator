import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import {
  GALAXY_LANDMARK_KINDS,
  LANDMARK_KINDS,
  LANDMARK_TUNING,
  LANDMARK_WORDS,
  landmarkKinds,
  landmarkNameKey,
} from "../data/jobs.ts";
import { labelKey } from "../data/labels.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE, SAVE_VERSION } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { achievementTotals } from "./achievements.ts";
import { createFlight } from "./flight/index.ts";
import { galaxyRoute, GameModel, newGameState } from "./game/gameModel.ts";
import { acceptJob, type BoardContext, stationBoard } from "./jobs.ts";
import {
  chartLandmarks,
  flightLandmarkSites,
  isLandmark,
  landmarkLabel,
  landmarkSites,
  landmarkTotal,
  placeLandmarks,
} from "./landmarks.ts";
import { worldOreFieldsNear } from "./oreFields.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { settlementsNear, stationById, worldStationsNear } from "./stations/index.ts";
import type { SpaceObject } from "./types.ts";

const label = (key: string) => CONTENT.labels[labelKey(key)];
const WORLD = { worldSide: GALAXY_SIDE };

describe("expanded landmark placement", () => {
  it("places each galaxy's drawn total, 80 to 100, after the ones a lower count places", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const sites = landmarkSites({}, galaxy);
      expect(sites).toHaveLength(landmarkTotal({}, galaxy));
      expect(sites.length).toBeGreaterThanOrEqual(80);
      expect(sites.length).toBeLessThanOrEqual(100);
      expect(sites.slice(0, 80)).toEqual(placeLandmarks({}, 80, galaxy));
    }
  });

  it.each([1, 5, 6] as const)("accepts the target safely in galaxy %i", (galaxy) => {
    const sites = landmarkSites({}, galaxy);
    const total = landmarkTotal({}, galaxy);
    expect(LANDMARK_TUNING.radius).toBe(80000);
    expect(sites).toHaveLength(total);
    expect(sites.slice(0, 12)).toEqual(retainedLandmarkSites({}, galaxy));
    expect(new Set(sites.map(({ id }) => id)).size).toBe(total);
    expect(new Set(sites.map((site) => landmarkLabel(label, site))).size).toBe(total);
    for (const [index, site] of sites.entries()) {
      expect(site.id).toBe(`landmark:${galaxy}:${index}`);
      expect(Math.hypot(site.x, site.y)).toBeLessThanOrEqual(80000);
      for (const other of sites.slice(index + 1)) {
        expect(Math.hypot(site.x - other.x, site.y - other.y)).toBeGreaterThanOrEqual(10000);
      }
      expect(worldStationsNear(WORLD, ECONOMY, galaxy, 1500, site)).toEqual([]);
      if (index < 12) {
        continue;
      }
      expect(LANDMARK_WORDS).toContain(site.nameWords);
      if (galaxy === 5) {
        expect(settlementsNear({}, ECONOMY, 1500, site)).toEqual([]);
      }
      expect(worldOreFieldsNear({}, galaxy, ORE_FIELDS.diameter / 2 + 1500, site)).toEqual([]);
    }
    const longest = [...sites].sort(
      (a, b) => landmarkLabel(label, b).length - landmarkLabel(label, a).length,
    )[0]!;
    console.info(
      "LANDMARK_COUNT",
      JSON.stringify({
        accepted: sites.length,
        galaxy,
        longest: { id: longest.id, text: landmarkLabel(label, longest) },
        retained: 12,
      }),
    );
  });

  it("keeps full display identities distinct across all six galaxies", () => {
    const names = GALAXY_NUMBERS.flatMap((galaxy) =>
      landmarkSites({}, galaxy).map((site) => landmarkLabel(label, site)),
    );
    expect(new Set(names).size).toBe(names.length);
  });

  it.each([false, true])(
    "retains old sites while filtering only new destination conflicts (resident=%s)",
    (resident) => {
      const flight = createFlight(CONTENT, 1, 173, { known: [] });
      const sites = landmarkSites({}, 1);
      const target = sites[12]!;
      const destinations: SpaceObject[] = [...retainedLandmarkSites({}, 1), target].map(
        (site, index) => ({
          hp: 1,
          id: `fixture:${index}`,
          kind: "destination",
          radius: 30,
          x: site.x,
          y: site.y,
        }),
      );
      if (resident) {
        for (const object of destinations) {
          flight.world.notables[object.id] = object;
        }
      } else {
        flight.objects.push(...destinations);
      }
      const eligible = flightLandmarkSites(flight);
      expect(eligible).toHaveLength(sites.length - 1);
      expect(eligible.map(({ id }) => id)).not.toContain(target.id);
      expect(eligible).toContainEqual(sites[0]);
      expect(isLandmark({}, 1, target.id)).toBe(true);
      expect(landmarkTotal(flight, 1)).toBe(sites.length);
      flight.topology = { kind: "torus", side: GALAXY_SIDE, version: 1 };
      for (const object of destinations) {
        object.x += GALAXY_SIDE;
      }
      expect(flightLandmarkSites(flight).map(({ id }) => id)).not.toContain(target.id);
    },
  );

  it.each([1, 5, 6] as const)(
    "keeps every canonical goal site reachable in a fresh galaxy %i flight",
    (galaxy) => {
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      // Prior-route unlock and opening acknowledgement fixture, with no target discoveries or rewards.
      model.state.unlocked = [...GALAXY_NUMBERS];
      model.state.prologueSeen = true;
      model.state.progress[galaxy].opened = true;
      model.startGalaxy(galaxy);
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
      const flight = model.state.flight!;
      expect(flight.galaxy).toBe(galaxy);
      const canonical = landmarkSites(flight, galaxy);
      const eligible = flightLandmarkSites(flight);
      console.info(
        "FRESH_LANDMARK_REACH",
        JSON.stringify({
          canonical: canonical.length,
          destinations: flight.objects
            .filter(({ kind }) => kind === "destination")
            .map(({ id, x, y }) => ({ id, x, y })),
          eligible: eligible.length,
          galaxy,
        }),
      );
      expect(eligible).toEqual(canonical);
      expect(achievementTotals(model.state.progress).landmarks[galaxy]).toBe(canonical.length);
    },
  );

  it.each([1, 2, 3] as const)("keeps generated known story places clear in galaxy %i", (galaxy) => {
    const known = [...galaxyRoute(galaxy)];
    const flight = createFlight(CONTENT, galaxy, 173, { known });
    const destinations = flight.objects.filter(({ kind }) => kind === "destination");
    expect(destinations.length).toBe(known.length);
    expect(destinations.length).toBeGreaterThan(0);
    const canonical = landmarkSites({}, galaxy);
    expect(flightLandmarkSites(flight)).toEqual(canonical);
    console.info(
      "GENERATED_STORY_REACH",
      JSON.stringify({
        accepted: canonical.length,
        destinations: destinations.map(({ id, x, y }) => ({ id, x, y })),
        galaxy,
      }),
    );
  });

  it("offers only eligible surveys and preserves already-held tasks", () => {
    const site = landmarkSites({}, 1)[12]!;
    const station = stationById(ECONOMY, 1, "station:0,0")!;
    const context: BoardContext = {
      galaxy: 1,
      hostiles: [],
      landmarks: [site],
      outposts: [],
      progress: { charted: [], stations: [] },
    };
    const book = newGameState();
    const board = stationBoard(context, book, station);
    const survey = board.find(({ type }) => type === "survey")!;
    expect(survey.target.id).toBe(site.id);
    expect(acceptJob(1, station.id, survey.id, book)).toBe("accepted");
    const held = structuredClone(book.tasks[1]);
    const money = book.economy.stardust;
    stationBoard({ ...context, landmarks: [] }, book, station);
    expect(book.tasks[1]).toEqual(held);
    expect(book.economy.stardust).toBe(money);
    const fresh = newGameState();
    expect(
      stationBoard({ ...context, landmarks: [] }, fresh, station).every(
        ({ type }) => type !== "survey",
      ),
    ).toBe(true);
  });

  it("round-trips canonical new chart IDs without adding reward or save fields", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.startGalaxy(1);
    const sites = landmarkSites({}, 1);
    const money = model.state.economy.stardust;
    for (const site of sites) {
      expect(chartLandmarks({}, 1, model.state.progress[1], site)).toEqual([site.id]);
    }
    const save = model.save();
    expect(JSON.parse(save).version).toBe(SAVE_VERSION);
    const restored = restoreSave(save)!;
    expect(restored.progress[1].charted).toEqual(sites.map(({ id }) => id));
    expect(restored.economy.stardust).toBe(money);
    expect(isLandmark({}, 1, "landmark:1:0200")).toBe(false);
    expect(isLandmark({}, 1, "landmark:1:200")).toBe(false);
  });

  it.each([1, 5, 6] as const)(
    "draws galaxy %i's new placements evenly among its five kinds, named from their table",
    (galaxy) => {
      const sites = landmarkSites({}, galaxy);
      const kinds = landmarkKinds(galaxy);
      expect(kinds).toEqual([...LANDMARK_KINDS, ...GALAXY_LANDMARK_KINDS[galaxy]]);
      const added = sites.slice(12);
      const counts = kinds.map((kind) => added.filter((site) => site.kind === kind).length);
      expect(counts.reduce((sum, count) => sum + count, 0)).toBe(added.length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      for (const [offset, site] of added.entries()) {
        const index = offset + 12;
        expect(site.name).toBe(landmarkNameKey(galaxy, site.kind, (index % 4) + 1));
        expect(label(site.name)).not.toBe("");
        expect(landmarkLabel(label, site)).toBe(`${label(site.name)} ${site.nameWords}`);
      }
      // The retained 12 keep the shared kinds only.
      expect(new Set(sites.slice(0, 12).map(({ kind }) => kind))).toEqual(new Set(LANDMARK_KINDS));
    },
  );

  it("drops saved charted ids and surveys past the last permanent index on restore", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.startGalaxy(1);
    const kept = landmarkSites({}, 1).at(-1)!;
    model.state.progress[1].charted.push(kept.id);
    const past = `landmark:1:${landmarkSites({}, 1).length}`;
    const saved = JSON.parse(model.save()) as {
      jobs: { boards: Record<string, Record<string, unknown[]>> };
      progress: Record<string, { charted: string[] }>;
      tasks: Record<string, unknown>;
    };
    const survey = (id: string) => ({
      id: `job:${id}`,
      item: "",
      reward: 10,
      station: "station:0,0",
      target: { id, x: 0, y: 0 },
      type: "survey",
    });
    saved.progress[1]!.charted.push(past, "landmark:1:199");
    saved.progress[2]!.charted.push("landmark:2:150");
    saved.jobs.boards[1] = { "station:0,0": [survey("landmark:1:120")] };
    saved.tasks[1] = { ...survey(past), kind: "job" };
    const restored = restoreSave(saved)!;
    expect(restored).not.toBeNull();
    expect(restored.progress[1].charted).toEqual([kept.id]);
    expect(restored.progress[2].charted).toEqual([]);
    expect(restored.jobs.boards[1]?.["station:0,0"]).toEqual([]);
    expect(restored.tasks[1]).toBeUndefined();
    // An id that never named a landmark still rejects the save.
    saved.progress[1]!.charted.push("landmark:1:x");
    expect(restoreSave(saved)).toBeNull();
  });
});
