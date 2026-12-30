import { describe, expect, it } from "vitest";

import {
  ABOARD_HOLODISK_FRAMES,
  galaxyLoadsAtOnce,
  galaxyManifestKey,
  galaxyManifestPaths,
  galaxyTowKey,
  readGalaxyManifest,
} from "../art/index.ts";
import { GALAXY_ID, GALAXY_NUMBERS } from "../data/galaxies.ts";
import { ART_MANIFEST, CORE_MANIFEST, GALAXY_MANIFESTS } from "../testing/publicArt.ts";

describe("split art manifest", () => {
  it("maps each galaxy to its manifest from the core manifest, keyed by stable galaxy id", () => {
    // Every galaxy Art has drawn, by its stable id, at /art/{id}/manifest.json.
    const drawn = GALAXY_NUMBERS.filter((galaxy) =>
      Object.hasOwn(CORE_MANIFEST.galaxies, GALAXY_ID[galaxy]),
    );
    expect(drawn).toEqual(expect.arrayContaining([1, 2, 3, 4, 5]));
    expect(galaxyManifestPaths(CORE_MANIFEST.galaxies)).toEqual(
      Object.fromEntries(
        drawn.map((galaxy) => [galaxy, `/art/${GALAXY_ID[galaxy]}/manifest.json`]),
      ),
    );
    expect([...GALAXY_MANIFESTS.keys()]).toEqual(drawn);
    expect(galaxyManifestKey(2)).toBe("art-manifest-galaxy-2");
  });

  it("loads only string paths under /art/, never inline data or other values", () => {
    expect(galaxyManifestPaths(undefined)).toEqual({});
    expect(galaxyManifestPaths("/art/sunflower/manifest.json")).toEqual({});
    expect(
      galaxyManifestPaths({
        1: "/art/sunflower/manifest.json",
        cartwheel: "https://example.invalid/manifest.json",
        extra: "/art/extra/manifest.json",
        needle: "/art/needle/manifest.json",
        sunflower: { assets: [] },
        whirlpool: "/art/whirlpool/manifest.json",
      }),
    ).toEqual({ 3: "/art/whirlpool/manifest.json", 4: "/art/needle/manifest.json" });
  });

  it("reads a version 1 galaxy manifest's assets and string data links", () => {
    expect(GALAXY_MANIFESTS.get(2)!.links).toEqual({
      allies: "/art/phantom/allies.json",
      backdrop: "/art/cartwheel/backdrop-lattice.json",
      cartwheelDebris: "/art/cartwheel/debris.json",
      oreDust: "/art/cartwheel/ore-dust.json",
      oreField: "/art/cartwheel/ore-field.json",
      spentRocks: "/art/cartwheel/spent-rocks.json",
    });
    expect(GALAXY_MANIFESTS.get(3)!.links).toEqual({
      allies: "/art/phantom/allies.json",
      backdrop: "/art/whirlpool/backdrop-lattice.json",
      whales: "/art/friendly-whales.json",
      whirlpoolCurrents: "/art/whirlpool/currents.json",
      whirlpoolDebris: "/art/whirlpool/debris.json",
      whirlpoolProjects: "/art/whirlpool/projects.json",
    });
    expect(GALAXY_MANIFESTS.get(1)!.links).toEqual({
      allies: "/art/phantom/allies.json",
      backdrop: "/art/sunflower/backdrop-lattice.json",
      seedDrift: "/art/sunflower/seed-drift.json",
    });
    // Every galaxy links the ally data; Phantom also links the shared whale metadata.
    const phantom = GALAXY_MANIFESTS.get(6)!;
    expect(phantom.links).toEqual({
      allies: "/art/phantom/allies.json",
      backdrop: "/art/phantom/backdrop-lattice.json",
      smoke: "/art/phantom/smoke.json",
      whales: "/art/friendly-whales.json",
    });
    expect(phantom.assets.map(({ id }) => id)).toEqual(
      expect.arrayContaining([
        "outpost-homes-mended-a",
        "outpost-harbour-cracked-b",
        "outpost-signal-mended-b",
        "nebula-phantom-1",
        "dollop-portrait",
      ]),
    );
    expect(readGalaxyManifest({ assets: [], tow: 3, version: 1, whales: "/art/w.json" })).toEqual({
      assets: [],
      links: { whales: "/art/w.json" },
      sidecars: new Map(),
    });
    expect(readGalaxyManifest({ assets: [], version: 2 })).toBeUndefined();
    expect(readGalaxyManifest({ version: 1 })).toBeUndefined();
    expect(readGalaxyManifest(null)).toBeUndefined();
  });

  it("reads each galaxy's stranded craft data apart from its links", () => {
    for (const [galaxy, manifest] of GALAXY_MANIFESTS) {
      expect(manifest.tow, GALAXY_ID[galaxy]).toBe(`/art/${GALAXY_ID[galaxy]}/friendly-tow.json`);
      expect(manifest.links).not.toHaveProperty("tow");
    }
    // Core's tow, which holds the tow line, keeps its name once the galaxies' links merge.
    expect(ART_MANIFEST.tow).toBe(CORE_MANIFEST.tow);
    expect(readGalaxyManifest({ assets: [], tow: "/art/x/tow.json", version: 1 })).toEqual({
      assets: [],
      links: {},
      sidecars: new Map(),
      tow: "/art/x/tow.json",
    });
    expect(galaxyTowKey(4)).toBe("tow-galaxy-4");
  });

  it("keeps placed DOM portrait strips out of the flight texture queue", () => {
    const portrait = GALAXY_MANIFESTS.get(5)!.assets.find(({ id }) => id === "pip-portrait")!;
    expect(portrait).toMatchObject({
      frameHeight: 32,
      frameWidth: 32,
      portraitCrop: { height: 32, width: 96, x: 0, y: 33 },
    });
    expect(galaxyLoadsAtOnce(portrait)).toBe(false);
  });

  it("reserves packed Aboard holodisk members for Storybook without changing loose loading", () => {
    const frames = CORE_MANIFEST.assets.filter(({ id }) => ABOARD_HOLODISK_FRAMES.has(id));
    expect(frames).toHaveLength(4);
    for (const { id, pivot } of frames) {
      const loose = { id, pivot };
      expect(galaxyLoadsAtOnce(loose)).toBe(true);
      expect(galaxyLoadsAtOnce({ ...loose, svgSheet: true })).toBe(false);
    }
  });

  it("keeps every id in exactly one manifest", () => {
    const ids = ART_MANIFEST.assets.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(CORE_MANIFEST.assets.length).toBeGreaterThan(0);
  });
});
