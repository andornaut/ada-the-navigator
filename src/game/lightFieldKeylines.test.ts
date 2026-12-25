import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { type JetTriangle, KEYLINE_ALPHA, keylineOffsets, LIGHT_FIELD } from "../art/index.ts";
import {
  drawCraftJets,
  drawKeylines,
  fillJetKeyline,
  keylineQuadGrid,
  keylineSilhouette,
  keylineSpan,
  keylineSprite,
  rasterised,
} from "./sceneHud.ts";
import { LANDMARK_DEPTH } from "./sceneShared.ts";
import { drawLandmarkLayer } from "./sceneWorld.ts";

vi.mock("phaser", () => ({
  GameObjects: { Image: class {} },
  Math: {},
  ScaleModes: { LINEAR: 1, NEAREST: 0 },
  Textures: {},
}));
vi.mock("./sceneAssets.ts", () => ({ filterTexture: vi.fn() }));
vi.mock("./chrome/index.ts", () => ({ createUseCallout: vi.fn() }));

/** A Graphics stand-in that records its depth and every fill. */
class Graphics {
  depth = 0;
  destroyed = false;
  fills: { color: number; alpha: number; points: number[] }[] = [];
  style = { alpha: 1, color: 0 };
  clear() {
    this.fills = [];
    return this;
  }
  destroy() {
    this.destroyed = true;
  }
  fillStyle(color: number, alpha = 1) {
    this.style = { alpha, color };
    return this;
  }
  fillTriangle(...points: number[]) {
    this.fills.push({ ...this.style, points });
    return this;
  }
  setDepth(depth: number) {
    this.depth = depth;
    return this;
  }
  setVisible() {
    return this;
  }
}

function jetsScene(light: boolean) {
  const made: Graphics[] = [];
  return {
    add: {
      graphics: () => {
        const graphics = new Graphics();
        made.push(graphics);
        return graphics;
      },
    },
    craftJets: new Map<string, Graphics>(),
    craftJetsDrawn: new Set<string>(),
    enemyJets: new Graphics(),
    light,
    made,
  };
}
const triangles: JetTriangle[] = [
  {
    alpha: 1,
    color: 0x7f4b3d,
    points: [
      { x: -10, y: 0 },
      { x: -20, y: -2 },
      { x: -20, y: 2 },
    ],
  },
  {
    alpha: 0.3,
    color: 0xa8654f,
    points: [
      { x: -10, y: 4 },
      { x: -24, y: 3 },
      { x: -24, y: 5 },
    ],
  },
];
const DEPTH = 2.5;
const POINT = { x: 100, y: 50 };

describe("light-field craft jets", () => {
  it("draws a keylined craft's jets in its own slot over the ink grown round them", () => {
    const scene = jetsScene(true);
    drawCraftJets(scene as never, "frigate", "enemy:1", POINT, DEPTH, triangles);
    expect(scene.enemyJets.fills).toEqual([]);
    const graphics = scene.craftJets.get("enemy:1")!;
    // Above the craft's keyline slot (DEPTH - 2e-6) and below its hull (DEPTH).
    expect(graphics.depth).toBeGreaterThan(DEPTH - 2e-6);
    expect(graphics.depth).toBeLessThan(DEPTH);
    const offsets = keylineOffsets(LIGHT_FIELD.keyline);
    const ink = graphics.fills.filter(({ color }) => color === LIGHT_FIELD.ink);
    // Only the triangle at alpha 0.5 or more joins the keyline, once per offset.
    expect(triangles.filter(({ alpha }) => alpha >= KEYLINE_ALPHA)).toHaveLength(1);
    expect(ink).toHaveLength(offsets.length);
    expect(ink.every(({ alpha }) => alpha === 1)).toBe(true);
    expect(ink.map(({ points }) => [points[0]! - 90, points[1]! - 50])).toEqual(
      offsets.map(({ x, y }) => [x, y]),
    );
    // The jets themselves draw last, over the ink, at their own colours and alphas.
    expect(graphics.fills.slice(-2)).toEqual([
      { alpha: 1, color: 0x7f4b3d, points: [90, 50, 80, 48, 80, 52] },
      { alpha: 0.3, color: 0xa8654f, points: [90, 54, 76, 53, 76, 55] },
    ]);
  });

  it("inks Ada's plumes at her 0.25 px keyline, the hull's width, round every opaque triangle", () => {
    const graphics = new Graphics();
    fillJetKeyline(graphics as never, "ship", POINT, triangles);
    expect(
      graphics.fills.every(({ alpha, color }) => alpha === 1 && color === LIGHT_FIELD.ink),
    ).toBe(true);
    expect(graphics.fills.map(({ points }) => [points[0]! - 90, points[1]! - 50])).toEqual(
      keylineOffsets(0.25).map(({ x, y }) => [x, y]),
    );
  });

  it("keeps an unkeylined kind's jets and every dark field's jets on the shared jets layer", () => {
    for (const [light, kind] of [
      [true, "holodiskBeacon"],
      [false, "frigate"],
    ] as const) {
      const scene = jetsScene(light);
      drawCraftJets(scene as never, kind, "craft", POINT, DEPTH, triangles);
      expect(scene.craftJets.size, kind).toBe(0);
      expect(
        scene.enemyJets.fills.map(({ color }) => color),
        kind,
      ).toEqual([0x7f4b3d, 0xa8654f]);
    }
  });

  it("releases a craft's jets layer once it no longer draws", () => {
    const scene = {
      ...jetsScene(true),
      children: { list: [] },
      keyed: [],
      keylines: new Map(),
      rasters: { scale: 1 },
      silhouettes: { sweep: vi.fn() },
      textures: { remove: vi.fn() },
    };
    drawCraftJets(scene as never, "fighter", "enemy:2", POINT, DEPTH, triangles);
    drawKeylines(scene as never);
    expect(scene.craftJets.has("enemy:2")).toBe(true);
    drawKeylines(scene as never);
    expect(scene.craftJets.has("enemy:2")).toBe(false);
    expect(scene.made[0]!.destroyed).toBe(true);
  });
});

describe("light-field keyline kinds", () => {
  it("draws the comet head's ink above its field-painted tail and below the head", () => {
    const image = () => ({
      alpha: 1,
      clearTint: vi.fn().mockReturnThis(),
      depth: 0,
      frame: {},
      setAlpha: vi.fn().mockReturnThis(),
      setDepth(depth: number) {
        this.depth = depth;
        return this;
      },
      setDisplaySize: vi.fn().mockReturnThis(),
      setOrigin: vi.fn().mockReturnThis(),
      setPosition: vi.fn().mockReturnThis(),
      setTexture: vi.fn().mockReturnThis(),
      setVisible: vi.fn().mockReturnThis(),
      visible: true,
    });
    const scene = {
      ...jetsScene(true),
      add: { image },
      children: { list: [] },
      keyed: [],
      keylines: new Map<string, ReturnType<typeof image>[]>(),
      landmarkSprites: new Map<string, ReturnType<typeof image>>(),
      landmarksDrawn: new Set<string>(),
      rasters: { scale: 1 },
      silhouettes: { bindTextureStore: vi.fn(), sweep: vi.fn(), use: () => "head-ink" },
      textures: { exists: () => true, remove: vi.fn() },
    };
    const frame = { displayHeight: 105, displayWidth: 199.5, pivot: { x: 0.5, y: 0.5 } };
    drawLandmarkLayer(
      scene as never,
      "tail",
      { ...frame, id: "landmark-ice-comet-tail" },
      POINT,
      0,
      {},
    );
    drawLandmarkLayer(
      scene as never,
      "head",
      { ...frame, id: "landmark-ice-comet-head" },
      POINT,
      1,
      {
        keyline: "iceComet",
      },
    );
    drawKeylines(scene as never);
    const tail = scene.landmarkSprites.get("tail")!;
    const head = scene.landmarkSprites.get("head")!;
    expect(tail.depth).toBe(LANDMARK_DEPTH);
    expect(scene.keylines.has("tail")).toBe(false);
    const ink = scene.keylines.get("head")!;
    expect(ink).toHaveLength(keylineOffsets(LIGHT_FIELD.keyline).length);
    for (const copy of ink) {
      expect(copy.depth).toBeGreaterThan(tail.depth);
      expect(copy.depth).toBeLessThan(head.depth);
    }
    expect(head.depth).toBeLessThan(0);
    for (const sprite of [tail, head]) {
      expect(sprite.setDisplaySize).toHaveBeenCalledWith(199.5, 105);
      expect(sprite.setOrigin).toHaveBeenCalledWith(0.5, 0.5);
      expect(sprite.setPosition).toHaveBeenCalledWith(POINT.x, POINT.y);
    }
  });

  const record = (kind: string, dark = false) => {
    const scene = { keyed: [] as unknown[], light: !dark };
    keylineSprite(scene as never, kind, "key", {} as never);
    return scene.keyed;
  };

  it("keylines every listed kind at 1 px, destinations at 2 px and nothing on a dark field", () => {
    const added = [
      "debris",
      "nurseryBeacon",
      "currentBuoy",
      "archie",
      "hostileStation",
      "platform",
      "storyCraft",
      "guideBeacon",
      "mooringBuoy",
      "orePickup",
      "needleGate",
      "needleLamp",
      "whale",
    ];
    expect(LIGHT_FIELD.keylined).toEqual(expect.arrayContaining(added));
    for (const kind of added) {
      expect(record(kind), kind).toEqual([expect.objectContaining({ width: LIGHT_FIELD.keyline })]);
      expect(record(kind, true), kind).toEqual([]);
    }
    for (const kind of LIGHT_FIELD.destinationKeyline.kinds) {
      expect(record(kind), kind).toEqual([expect.objectContaining({ width: 2 })]);
    }
    // The holodisk's waypoint beacon keeps its own rule: no keyline.
    expect(record("holodiskBeacon")).toEqual([]);
  });

  it("draws each keylined kind's sprites over a keyline in its own draw path", () => {
    const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
    const paths: readonly [string, string, RegExp][] = [
      ["debris", "./sceneObjects.ts", /keylineSprite\(scene, "debris"/u],
      ["debris", "./sceneNeedle.ts", /keyline\?\.\("debris"/u],
      ["nurseryBeacon", "./sceneWorld.ts", /keylineSprite\(scene, "nurseryBeacon"/u],
      ["currentBuoy", "./sceneWorld.ts", /keylineSprite\(scene, "currentBuoy"/u],
      ["mooringBuoy", "./sceneWorld.ts", /keylineSprite\(scene, "mooringBuoy"/u],
      ["storyCraft", "./sceneWorld.ts", /keylineSprite\(scene, "storyCraft"/u],
      ["storyCraft", "./sceneAndromeda.ts", /keylineSprite\(scene, "storyCraft"/u],
      [
        "whale and storyCraft",
        "./phantom/render.ts",
        new RegExp(
          String.raw`keylineSprite\(\s*scene,\s*ally\.behavior === "whale" \? "whale" : "storyCraft",` +
            String.raw`\s*key,\s*sprite,\s*depth - 2e-6,\s*\)`,
          "u",
        ),
      ],
      ["guideBeacon", "./sceneObjects.ts", /keylineSprite\(scene, "guideBeacon"/u],
      ["orePickup", "./sceneObjects.ts", /"orePickup",/u],
      ["whale", "./sceneObjects.ts", /keylineSprite\(scene, "whale"/u],
      ["needleGate", "./sceneNeedle.ts", /keyline\?\.\("needleGate"/u],
      // Enemy archetypes (archie, hostileStation, platform) keyline by their archetype.
      ["enemy", "./sceneEnemies.ts", /keylineSprite\(scene, enemy\.archetype, key, sprite, depth/u],
    ];
    for (const [kind, file, pattern] of paths) {
      expect(source(file), `${kind} in ${file}`).toMatch(pattern);
    }
    // Craft that draw jets join them to their keyline.
    for (const file of ["./sceneEnemies.ts", "./sceneWorld.ts", "./phantom/render.ts"]) {
      expect(source(file), file).toMatch(/drawCraftJets\(/u);
      expect(source(file), file).not.toMatch(/enemyJets\.fillTriangle/u);
    }
  });
});

describe("a keyline drawn as one quad", () => {
  it("covers every copy and gives each copy's place as shares of the quad", () => {
    const copies: [number[], number[], number[]] = [[], [], []];
    const axis = { at: 10, edge: -4, length: 8, scale: 1, viewAt: 100, viewScale: 2 };

    expect(keylineSpan(axis, 1, (value) => value, copies, 0)).toEqual([110, 130]);
    expect(copies).toEqual([
      [0, 16 / 20],
      [2 / 20, 16 / 20],
      [4 / 20, 16 / 20],
    ]);
  });

  it("places each copy before it takes the span around them", () => {
    const copies: [number[], number[], number[]] = [[], [], []];
    const axis = { at: 10.2, edge: -4, length: 8, scale: 1, viewAt: 0, viewScale: 1 };

    expect(keylineSpan(axis, 0.5, Math.round, copies, 2)).toEqual([6, 15]);
    expect(copies.map((copy) => copy[2]! * 9)).toEqual([0, 0, 1]);
    expect(copies.map((copy) => copy[3]! * 9)).toEqual([8, 8, 8]);
  });

  it("keeps the eight copies on a context that cannot draw the quad as they draw", () => {
    const context = (over: {
      bits?: unknown;
      compiles?: boolean;
      lost?: boolean;
      precision?: number;
    }) =>
      ({
        compileShader: () => undefined,
        createShader: () => ({}),
        deleteShader: () => undefined,
        getParameter: () => ("bits" in over ? over.bits : 8),
        getShaderParameter: () => over.compiles ?? true,
        getShaderPrecisionFormat: () => ({ precision: over.precision ?? 23 }),
        isContextLost: () => over.lost ?? false,
        shaderSource: () => undefined,
      }) as unknown as WebGLRenderingContext;

    expect(keylineQuadGrid(context({}))).toBe(256);
    expect(keylineQuadGrid(context({ bits: 4 }))).toBe(16);
    expect(keylineQuadGrid(context({ precision: 0 }))).toBe(0);
    expect(keylineQuadGrid(context({ compiles: false }))).toBe(0);
    expect(keylineQuadGrid(context({ bits: null }))).toBe(0);
    expect(keylineQuadGrid(context({ bits: 0 }))).toBe(0);
    expect(keylineQuadGrid(context({ lost: true }))).toBe(0);
  });

  it("puts a coordinate on the rasteriser's subpixel grid", () => {
    expect(rasterised(100.03, 1748, 16, false)).toBe(100);
    expect(rasterised(100.04, 1748, 16, false)).toBe(100.0625);
    expect(rasterised(100.04, 804, 16, true)).toBe(100.0625);
    expect(rasterised(100.04, 1748, 256, false)).toBeCloseTo(100.04, 2);
  });
});

describe("a silhouette's texture", () => {
  it("uploads the trimmed ink from an array, and makes no canvas for it", () => {
    // Two opaque texels in a 5 by 4 frame: the trim keeps one clear texel around them.
    const data = new Uint8ClampedArray(5 * 4 * 4);
    for (const [x, y] of [
      [2, 1],
      [2, 2],
    ] as const) {
      data[(y * 5 + x) * 4 + 3] = 255;
    }
    const createElement = vi.fn(() => ({
      getContext: () => ({
        canvas: {},
        drawImage: vi.fn(),
        getImageData: () => ({ data, height: 4, width: 5 }),
      }),
    }));
    vi.stubGlobal("document", { createElement });
    try {
      const setTrim = vi.fn();
      const addUint8Array = vi.fn<
        (key: string, texels: Uint8Array, width: number, height: number) => unknown
      >(() => ({ get: () => ({ setTrim }) }));
      const scene = {
        rasters: { scale: 1 },
        silhouettes: { bindTextureStore: vi.fn(), use: (frame: { name: string }) => frame.name },
        textures: { addUint8Array, exists: () => false, get: () => ({ source: [] }) },
      };
      const frame = { cutHeight: 4, cutWidth: 5, cutX: 0, cutY: 0, source: { scaleMode: 0 } };

      for (const name of ["first", "second"]) {
        expect(keylineSilhouette(scene as never, { frame: { ...frame, name } } as never)).toBe(
          name,
        );
      }
      const waits = () => false;
      expect(
        keylineSilhouette(scene as never, { frame: { ...frame, name: "third" } } as never, waits),
      ).toBeUndefined();
      const [key, texels, width, height] = addUint8Array.mock.calls[0]!;
      expect([key, width, height]).toEqual(["first", 3, 4]);
      const alpha = Array.from({ length: 12 }, (_, index) => texels[index * 4 + 3]);
      expect(alpha).toEqual([0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0]);
      expect(setTrim).toHaveBeenLastCalledWith(5, 4, 1, 0, 3, 4);
      expect(createElement).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
