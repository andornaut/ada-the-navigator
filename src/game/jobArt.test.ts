import { describe, expect, it } from "vitest";

import {
  dashes,
  glintFrame,
  glintPing,
  type JobFrame,
  landmarkMotionFrame,
  LIGHT_FIELD,
  nebulaTint,
  readJobArt,
  readMapArea,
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

  it("keylines the wreck, the beacon, the nebula's stars and the glint on a light field", () => {
    for (const kind of ["wreck", "beacon", "nebulaStars", "huntGlint"]) {
      expect(LIGHT_FIELD.keylined, kind).toContain(kind);
    }
    expect(art.beacon!.keyline).toBe("beacon");
    expect(art.glint!.keyline).toBe("huntGlint");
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

  it("grows the ping from 8 to 28 across, narrowing 2 to 1 px in held alpha steps; none reduced", () => {
    const glint = art.glint!;
    expect(glint.ping.lightInk).toBe(4);
    expect(glintPing(glint, false, 0)).toEqual({ alpha: 1, height: 4, stroke: 2, width: 8 });
    const half = glintPing(glint, false, 600)!;
    expect(half.width).toBeCloseTo(18);
    expect(half.height).toBeCloseTo(9);
    expect(half.stroke).toBeCloseTo(1.5);
    expect(
      [0, 599, 600, 959, 960, 1199].map((time) => glintPing(glint, false, time)!.alpha),
    ).toEqual([1, 1, 0.6, 0.6, 0.3, 0.3]);
    expect(glintPing(glint, true, 600)).toBeNull();
  });

  it("rims the search area in 12 on and 8 off dashes, with the ink underlay for a light field", () => {
    expect(art.searchArea).toEqual({
      alpha: 0.8,
      dash: [12, 8],
      lightInk: { alpha: 0.8, width: 4 },
      width: 2,
    });
    const square = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 40 },
      { x: 0, y: 40 },
    ];
    const runs = dashes(square, [12, 8]);
    // 160 around, a dash every 20: eight dashes, each 12 long.
    expect(runs).toHaveLength(8);
    const length = (run: { x: number; y: number }[]) =>
      run.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - run[i]!.x, p.y - run[i]!.y), 0);
    for (const run of runs) {
      expect(length(run)).toBeCloseTo(12);
    }
    // The third dash turns the first corner.
    expect(runs[2]).toEqual([
      { x: 40, y: 0 },
      { x: 40, y: 12 },
    ]);
    expect(runs[1]).toEqual([
      { x: 20, y: 0 },
      { x: 32, y: 0 },
    ]);
  });

  it("reads the Map's search area tokens", () => {
    expect(readMapArea(FILE)).toEqual({
      colour: "#feae34",
      dash: [6, 4],
      ink: 4,
      minRadius: 19,
      width: 2,
    });
  });

  it("collects the lost item where its glint's core is drawn, every frame alike", () => {
    expect(SEARCH_GLINT).toBeDefined();
    const xs = SEARCH_GLINT!.flat().map(({ x }) => x);
    // The core's traced parts lie inside the 15 frame, centred on the pivot.
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-7.5);
    expect(Math.max(...xs)).toBeLessThanOrEqual(7.5);
  });

  it("reads each galaxy's own kinds from its manifest: still layers, or looping frames", () => {
    const own = [...GALAXY_MANIFESTS.values()].flatMap(
      ({ assets: rows }) => rows as unknown as JobFrame[],
    );
    const kinds = readJobArt([...assets, ...own], FILE)!.kinds!;
    const summary = Object.fromEntries(
      Object.entries(kinds).map(([kind, entry]) => [
        kind,
        "motion" in entry
          ? {
              frameMs: entry.motion.frameMs,
              frames: entry.motion.frames.map(({ id }) => id),
              galaxy: entry.galaxy,
              keyline: entry.motion.keyline,
              reducedFrame: entry.motion.reducedFrame,
            }
          : {
              galaxy: entry.galaxy,
              layers: entry.layers.map(({ frame, keyline }) => [frame.id, keyline]),
            },
      ]),
    );
    expect(Object.keys(summary).sort()).toEqual(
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
    // Still kinds list their layers bottom first; a layer without a keyline draws without one.
    expect(summary.seedCloud).toEqual({
      galaxy: "sunflower",
      layers: [
        ["landmark-seed-cloud-motes", undefined],
        ["landmark-seed-cloud-seeds", "seedCloud"],
      ],
    });
    expect(summary.iceComet).toEqual({
      galaxy: "whirlpool",
      layers: [
        ["landmark-ice-comet-tail", undefined],
        ["landmark-ice-comet-head", "iceComet"],
      ],
    });
    expect(summary.starNursery).toEqual({
      galaxy: "andromeda",
      layers: [
        ["landmark-star-nursery-outer", undefined],
        ["landmark-star-nursery-middle", undefined],
        ["landmark-star-nursery-core", undefined],
        ["landmark-star-nursery-stars", "starNursery"],
      ],
    });
    for (const [kind, id] of [
      ["sunstone", "landmark-sunstone"],
      ["oldGate", "landmark-old-gate"],
      ["crystalWeb", "landmark-crystal-web"],
      ["rogueMoon", "landmark-rogue-moon"],
      ["spentMine", "landmark-spent-mine"],
      ["geode", "landmark-geode"],
    ] as const) {
      expect(summary[kind], kind).toMatchObject({ layers: [[id, kind]] });
    }
    // Moving kinds loop their frames like the beacon; reduced motion holds frame A.
    expect(summary.eddy).toEqual({
      frameMs: 500,
      frames: ["a", "b", "c", "d"].map((frame) => `landmark-eddy-${frame}`),
      galaxy: "whirlpool",
      keyline: "eddy",
      reducedFrame: 0,
    });
    expect(summary.ghostLight).toMatchObject({ frameMs: 1100, keyline: "ghostLight" });
    expect(summary.echoShell).toMatchObject({ frameMs: 700, keyline: "echoShell" });
    const eddy = kinds.eddy!;
    expect("motion" in eddy).toBe(true);
    if ("motion" in eddy) {
      expect(
        [0, 499, 500, 1000, 1500, 1999, 2000].map((t) =>
          landmarkMotionFrame(eddy.motion, false, t),
        ),
      ).toEqual([0, 0, 1, 2, 3, 3, 0]);
      expect(landmarkMotionFrame(eddy.motion, true, 1500)).toBe(0);
    }
    for (const kind of Object.keys(summary)) {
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
