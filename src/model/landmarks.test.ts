import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { LANDMARK_GALAXIES, LANDMARK_WORDS, landmarkKinds, landmarkNameKey } from "../data/jobs.ts";
import { labelKey } from "../data/labels.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  flightLandmarkSites,
  landmarkById,
  landmarkLabel,
  landmarkSites,
  landmarkWord,
} from "./landmarks.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { stationWords } from "./stations/index.ts";

const label = (key: string) => CONTENT.labels[labelKey(key)];

describe("landmark identity labels", () => {
  it("leaves every retained landmark's exact label key and display unchanged", () => {
    for (const galaxy of LANDMARK_GALAXIES) {
      for (const site of retainedLandmarkSites({}, galaxy)) {
        expect(site.nameWords).toBeUndefined();
        expect(landmarkLabel(label, site)).toBe(label(site.name));
        expect(landmarkLabel(label, site)).not.toBe("");
      }
    }
  });

  it("names every generated site by its base name and one word, with no authored override", () => {
    const wreck = landmarkSites({}, 3).find(({ id }) => id === "landmark:3:79")!;
    expect(wreck.nameWords).toBeDefined();
    expect(landmarkLabel(label, wreck)).toBe(`${label(wreck.name)} ${wreck.nameWords}`);
    // The permanent indices end at 79.
    expect(landmarkById({}, 3, "landmark:3:116")).toBeUndefined();
    const retained = retainedLandmarkSites({}, 3).find(({ name }) => name === "landmark3Wreck1")!;
    expect(landmarkLabel(label, retained)).toBe("Sunken Skimmer");
  });

  it.each([1, 3, 6] as const)(
    "gives galaxy %i's new landmarks the nth word among those sharing a base name",
    (galaxy) => {
      const added = landmarkSites({}, galaxy).slice(12);
      const seen = new Map<string, number>();
      for (const site of added) {
        const rank = seen.get(site.name) ?? 0;
        seen.set(site.name, rank + 1);
        expect(site.nameWords).toBe(LANDMARK_WORDS[rank]);
      }
      const labels = landmarkSites({}, galaxy).map((site) => landmarkLabel(label, site));
      expect(new Set(labels).size).toBe(labels.length);
      // Every group stays within the list, so no label needs the fallback.
      expect(Math.max(...seen.values())).toBeLessThanOrEqual(LANDMARK_WORDS.length);
    },
  );

  it("uses no qualifier word that appears in any base name", () => {
    const words = new Set<string>(LANDMARK_WORDS);
    expect(words.size).toBe(50);
    for (const galaxy of LANDMARK_GALAXIES) {
      for (const kind of landmarkKinds(galaxy)) {
        for (const nth of [1, 2, 3, 4]) {
          const base = label(landmarkNameKey(galaxy, kind, nth));
          expect(base).not.toBe("");
          for (const part of base.split(" ")) {
            expect(words.has(part), `${base} contains ${part}`).toBe(false);
          }
        }
      }
    }
  });

  it("names a 51st landmark sharing a base name with a leading word for each pass", () => {
    expect(landmarkWord(0)).toBe("Acorn");
    expect(landmarkWord(49)).toBe("Zephyr");
    expect(landmarkWord(50)).toBe("Acorn Acorn");
    expect(landmarkWord(51)).toBe("Acorn Alder");
    expect(landmarkWord(100)).toBe("Alder Acorn");
    // The list and one leading word per pass keep 50 + 50 * 50 ranks distinct.
    const words = Array.from({ length: 2550 }, (_, rank) => landmarkWord(rank));
    expect(new Set(words).size).toBe(words.length);
  });

  it("keeps the station word code for stations", () => {
    expect(stationWords("station:0,0")).toBe("Flint");
  });
});

describe("a flight's landmark sites", () => {
  const launch = () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    Object.assign(model.state, {
      prologueSeen: true,
      started: true,
      unlocked: [...GALAXY_NUMBERS],
    });
    model.startGalaxy(3);
    return model.state.flight!;
  };

  it("are read once while the destinations stay where they are", () => {
    const flight = launch();
    const sites = flightLandmarkSites(flight);
    expect(flightLandmarkSites(flight)).toBe(sites);
    flight.player = { x: flight.player.x + 500, y: flight.player.y };
    flight.time += 1;
    expect(flightLandmarkSites(flight)).toBe(sites);
  });

  it("are read again when a destination loads, moves or unloads", () => {
    const flight = launch();
    const retained = new Set(retainedLandmarkSites({}, 3).map(({ id }) => id));
    const sites = flightLandmarkSites(flight);
    const [first, second] = sites.filter(({ id }) => !retained.has(id));
    const ids = () => flightLandmarkSites(flight).map(({ id }) => id);
    const destination = {
      hp: 1,
      id: "test:destination",
      kind: "destination" as const,
      radius: 1,
      x: first!.x,
      y: first!.y,
    };
    flight.objects.push(destination);
    expect(ids()).not.toContain(first!.id);
    expect(ids()).toContain(second!.id);
    destination.x = second!.x;
    destination.y = second!.y;
    expect(ids()).toContain(first!.id);
    expect(ids()).not.toContain(second!.id);
    flight.objects.pop();
    expect(ids()).toEqual(sites.map(({ id }) => id));
  });

  it("keep every retained landmark beside a destination", () => {
    const flight = launch();
    const [kept] = retainedLandmarkSites({}, 3);
    flight.objects.push({
      hp: 1,
      id: "test:destination",
      kind: "destination",
      radius: 1,
      x: kept!.x,
      y: kept!.y,
    });
    expect(flightLandmarkSites(flight).map(({ id }) => id)).toContain(kept!.id);
  });
});
