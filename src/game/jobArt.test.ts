import { describe, expect, it } from "vitest";

import {
  glintFrame,
  type JobFrame,
  landmarkMotionFrame,
  LIGHT_FIELD,
  nebulaTint,
  readJobArt,
} from "../art/index.ts";
import { SEARCH_GLINT } from "../model/pickupBody.ts";
import { CORE_MANIFEST, GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";

const FILE = publicJson("/art/jobs.json") as Record<string, unknown>;
const assets = CORE_MANIFEST.assets as unknown as JobFrame[];
const art = readJobArt(assets, FILE)!;

describe("the station jobs' art in flight", () => {
  it("layers the nebula as its outer mass, core and stars, and tints the masses per galaxy", () => {
    expect(art.nebula!.map(({ frame, keyline, tint }) => [frame.id, tint, keyline])).toEqual([
      ["landmark-nebula-outer", "nebulaOuter", undefined],
      ["landmark-nebula-core", "nebulaCore", undefined],
      ["landmark-nebula-stars", undefined, "nebulaStars"],
    ]);
    expect(nebulaTint(art, 1, "nebulaOuter")).toBe(0xbaab77);
    expect(nebulaTint(art, 3, "nebulaCore")).toBe(0x7c908b);
    // Tints are looked up by stable galaxy id, whatever the file's key order.
    expect(nebulaTint(art, 4, "nebulaOuter")).toBe(0x9e937e);
    expect(nebulaTint(art, 5, "nebulaCore")).toBe(0x5f647f);
    // A galaxy without its own tint takes the base one.
    const tints = Object.fromEntries(
      Object.entries(FILE.tints as Record<string, unknown>).filter(([id]) => id !== "needle"),
    );
    const fallback = readJobArt(assets, { ...FILE, tints })!;
    expect(nebulaTint(fallback, 4, "nebulaOuter")).toBe(0x555161);
    expect(art.wreck!.map(({ frame, keyline }) => [frame.id, keyline])).toEqual([
      ["landmark-wreck", "wreck"],
    ]);
  });

  it("alternates the beacon's arcs every 700 ms and holds frame A under reduced motion", () => {
    const beacon = art.beacon!;
    expect(beacon.frames.map(({ id }) => id)).toEqual(["landmark-beacon-a", "landmark-beacon-b"]);
    expect([0, 699, 700, 1399, 1400].map((t) => landmarkMotionFrame(beacon, false, t))).toEqual([
      0, 0, 1, 1, 0,
    ]);
    expect(landmarkMotionFrame(beacon, true, 700)).toBe(0);
  });

  it("plays the glint's sheet loop, rest under reduced motion", () => {
    const glint = art.glint!;
    expect(glint.loopMs).toBe(420 + 60 + 80 + 60);
    expect([0, 419, 420, 480, 560, 619].map((t) => glintFrame(glint, false, t))).toEqual([
      0, 0, 1, 2, 3, 3,
    ]);
    expect(glintFrame(glint, true, 480)).toBe(glint.rest);
  });

  it("collects the lost item where its glint's core is drawn, every frame alike", () => {
    expect(SEARCH_GLINT).toBeDefined();
    const xs = SEARCH_GLINT!.flat().map(({ x }) => x);
    // The core's traced parts lie inside the 15 frame, centred on the pivot.
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-7.5);
    expect(Math.max(...xs)).toBeLessThanOrEqual(7.5);
  });

  it("reads each galaxy's own kinds from its manifest, every one keylined", () => {
    const own = [...GALAXY_MANIFESTS.values()].flatMap(
      ({ assets: rows }) => rows as unknown as JobFrame[],
    );
    const kinds = Object.keys(readJobArt([...assets, ...own], FILE)!.kinds!);
    expect(kinds.sort()).toEqual(
      [
        "echoShell",
        "eddy",
        "geode",
        "ghostLight",
        "iceComet",
        "oldGate",
        "rogueMoon",
        "seedCloud",
        "spentMine",
        "crystalWeb",
        "starNursery",
        "sunstone",
      ].sort(),
    );
    for (const kind of kinds) {
      expect(LIGHT_FIELD.keylined, kind).toContain(kind);
    }
    // Without the galaxy's manifest loaded, its kinds keep their placeholder.
    expect(art.kinds).toBeUndefined();
  });

  it("keeps a part's placeholder when its frames are missing", () => {
    const bare = readJobArt([], FILE)!;
    expect(bare.nebula).toBeUndefined();
    expect(bare.beacon).toBeUndefined();
    expect(bare.kinds).toBeUndefined();
    expect(bare.glint).toBeUndefined();
    expect(bare.searchArea).toBeDefined();
    expect(readJobArt(assets, { ...FILE, version: 2 })).toBeUndefined();
  });
});
