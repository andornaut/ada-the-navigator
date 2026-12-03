import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { LANDMARK_GALAXIES } from "../data/jobs.ts";
import { landmarkById, landmarkLabel, landmarkSites } from "./landmarks.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { identityWords, stationWords } from "./stations/index.ts";

const label = (key: string) => CONTENT.labels[key] ?? "";

describe("landmark identity labels", () => {
  it("leaves every retained landmark's exact label key and display unchanged", () => {
    for (const galaxy of LANDMARK_GALAXIES) {
      for (const site of retainedLandmarkSites(galaxy)) {
        expect(site.nameWords).toBeUndefined();
        expect(landmarkLabel(label, site)).toBe(label(site.name));
        expect(landmarkLabel(label, site)).not.toBe("");
      }
    }
  });

  it("names a site by its authored override without changing its identity", () => {
    const wreck = {
      id: "landmark:3:116",
      kind: "wreck",
      name: "landmark3Wreck1",
      nameWords: identityWords(BigInt(6 * 116 + 2)),
      x: 0,
      y: 0,
    } as const;
    expect(wreck.nameWords).toBe("Comet Lantern Kite");
    expect(landmarkLabel(label, wreck)).toBe("Sunken Kite");
    expect(landmarkLabel(label, { ...wreck, id: "landmark:3:79" })).toBe(
      `${label(wreck.name)} ${wreck.nameWords}`,
    );
    // The permanent indices end at 79.
    expect(landmarkById(3, wreck.id)).toBeUndefined();
    const retained = retainedLandmarkSites(3).find(({ name }) => name === wreck.name)!;
    expect(landmarkLabel(label, retained)).toBe("Sunken Skimmer");
  });

  it("uses the approved short word qualifier without changing the base name", () => {
    const site = landmarkSites(1)[0]!;
    expect(landmarkLabel(label, { ...site, nameWords: identityWords(72n) })).toBe(
      `${label(site.name)} Ember Iris`,
    );
    expect(identityWords(1199n)).toBe("Ember Kite Pebble");
    expect(identityWords(0n)).toBe("Amber");
    expect(() => identityWords(-1n)).toThrow();
    expect(stationWords("station:0,0")).toBe("Amber");
  });
});
