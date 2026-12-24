import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { expect, it, vi } from "vitest";

import needleManifest from "../../public/art/needle/manifest.json";
import { craftArt, partKey, selectEnemyFrame, spriteOwner, storyCraftSets } from "../art/index.ts";
import { explorationWreckId, explorationWreckSite } from "../model/flight/index.ts";
import { flightWorldContext, worldDelta } from "../model/world/index.ts";
import { USE_CALLOUT_FADE_MS, useCalloutAlpha, useCalloutLift } from "../ui/touchChrome.ts";
import { type Asset, EXPLORATION_WRECK_DEPTH, passingRockDepth } from "./sceneShared.ts";
import { beginPoiArtFrame, poiArtTops, recordPoiArtTop } from "./sceneTargetMarkers.ts";

function functions(file: string, names: readonly string[]): string {
  const source = ts.createSourceFile(
    file,
    readFileSync(new URL(file, import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  return source.statements
    .filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text ?? ""))
    .map(
      (node) =>
        ts.transpileModule(node.getText(source).replace("export ", ""), {
          compilerOptions: { target: ts.ScriptTarget.ESNext },
        }).outputText,
    )
    .join("\n");
}

it("positions Scan above the actual landmark sprite and removes it when no Scan target remains", () => {
  const id = "landmark:1:0";
  const landmark = { charted: false, id, kind: "wreck", x: 100, y: 100 };
  const callout = {
    setAlpha: vi.fn().mockReturnThis(),
    setFrame: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const scene = {
    calloutState: { at: { x: 0, y: 0 }, edge: 0, id: "", label: "", showing: false },
    destinationPlaceholderTops: new Map(),
    drawnTops: new Map(),
    enemySprites: new Map(),
    landmarkSprites: new Map([
      [
        partKey(id, "0"),
        {
          displayHeight: 84,
          frame: { texture: { key: "landmark-wreck" } },
          originY: 0.5,
          visible: true,
          y: 100,
        },
      ],
    ]),
    model: {
      jobScenery: { landmarks: [landmark] },
      useView: { action: "scan", glyph: "scan", label: "Scan", targetId: id } as
        { action: string; glyph: string; label: string; targetId: string } | undefined,
    },
    project: (point: unknown) => point,
    reducedMotion: true,
    time: { now: 100 },
    useCallout: callout,
  };
  const context = createContext({
    USE_CALLOUT_FADE_MS,
    explorationWreckId,
    explorationWreckSite,
    frameTop: () => 0.25,
    loopTop: () => undefined,
    poiArtTops,
    spriteOwner,
    useCalloutAlpha,
    useCalloutLift,
  });
  const render = runInContext(
    `${functions("./sceneHud.ts", ["drawUseCallout", "drawnTop", "calloutRemaining"])};drawUseCallout`,
    context,
  ) as (value: typeof scene, flight: { objects: unknown[] }) => void;
  render(scene, { objects: [] });
  expect(callout.setFrame).toHaveBeenLastCalledWith("scan");
  expect(callout.setPosition).toHaveBeenLastCalledWith(100, 100 - useCalloutLift(21));
  expect(callout.setVisible).toHaveBeenLastCalledWith(true);
  const flight = { objects: [] };
  beginPoiArtFrame(scene, flight);
  recordPoiArtTop(scene, id, 65);
  render(scene, flight);
  expect(callout.setPosition).toHaveBeenLastCalledWith(100, 100 - useCalloutLift(35));
  scene.reducedMotion = false;
  scene.time.now += USE_CALLOUT_FADE_MS;
  scene.model.useView = undefined;
  landmark.x = 104;
  landmark.y = 103;
  render(scene, flight);
  expect(callout.setPosition).toHaveBeenLastCalledWith(104, 65 - useCalloutLift(0));
  expect(callout.setVisible).toHaveBeenLastCalledWith(true);
  scene.time.now += USE_CALLOUT_FADE_MS;
  render(scene, { objects: [] });
  expect(callout.setVisible).toHaveBeenLastCalledWith(false);
});

it("draws Elder Loom's published Needle glider and clears its visible pixels with Talk", () => {
  const assets = needleManifest.assets as unknown as Asset[];
  const craft = craftArt(() => undefined, storyCraftSets(assets, []));
  expect(craft.get("glider")?.frames).toHaveLength(16);
  const id = "elderLoom";
  const destination = { id, kind: "destination", radius: 30, x: 100, y: 100 };
  const flight = { galaxy: 4, objects: [destination], player: { x: 140, y: 100 } };
  const callout = {
    setAlpha: vi.fn().mockReturnThis(),
    setFrame: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const sprite = {
    displayHeight: 0,
    frame: { texture: { key: "craft-glider-0" } },
    originY: 0,
    setDepth: vi.fn().mockReturnThis(),
    setDisplaySize: vi.fn((_width: number, height: number) => {
      sprite.displayHeight = height;
      return sprite;
    }),
    setOrigin: vi.fn((_x: number, y: number) => {
      sprite.originY = y;
      return sprite;
    }),
    setPosition: vi.fn((_x: number, y: number) => {
      sprite.y = y;
      return sprite;
    }),
    visible: true,
    y: 0,
  };
  const scene = {
    calloutState: { at: { x: 0, y: 0 }, edge: 0, id: "", label: "", showing: false },
    craftArt: craft,
    destinationPlaceholderTops: new Map(),
    drawnTops: new Map(),
    enemySprites: new Map(),
    fieldLight: true,
    ink: { fillEllipse: vi.fn(), fillStyle: vi.fn(), lineStyle: vi.fn(), strokeEllipse: vi.fn() },
    landmarkSprites: new Map(),
    light: true,
    model: {
      state: { flight },
      useView: { action: "talk", glyph: "talk", label: "Talk", targetId: id },
    },
    outpostArt: new Map(),
    palette: { pointOfInterest: 0xd4d4d4 },
    project: (point: unknown) => point,
    reducedMotion: true,
    textures: { exists: vi.fn(() => true) },
    time: { now: 100 },
    useCallout: callout,
  };
  const objectSprite = vi.fn((_scene: unknown, key: string) => {
    scene.enemySprites.set(key, sprite);
    return sprite;
  });
  const keylineSprite = vi.fn();
  const context = createContext({
    LIGHT_FIELD: { ink: 0x181425 },
    USE_CALLOUT_FADE_MS,
    acknowledgePrimitiveTarget: vi.fn(),
    destinationDrawn: () => true,
    explorationWreckId,
    explorationWreckSite,
    flightWorldContext,
    frameTop: () => 0.25,
    keylineSprite,
    loopTop: () => undefined,
    objectSprite,
    playDepth: (y: number) => y,
    poiArtTops,
    selectEnemyFrame,
    spriteOwner,
    useCalloutAlpha,
    useCalloutLift,
    worldDelta,
  });
  const render = runInContext(
    `${functions("./sceneObjects.ts", ["drawDestination"])}
      ${functions("./sceneHud.ts", ["drawUseCallout", "drawnTop", "calloutRemaining"])}
      ({ drawDestination, drawUseCallout })`,
    context,
  );
  render.drawDestination(scene, destination, destination, destination.radius);
  expect(objectSprite).toHaveBeenCalledWith(scene, id, "craft-glider-0");
  expect(sprite.setDisplaySize).toHaveBeenCalledWith(49, 49);
  expect(sprite.setOrigin).toHaveBeenCalledWith(0.5, 0.5);
  expect(keylineSprite).toHaveBeenCalledWith(scene, "storyCraft", id, sprite);
  expect(scene.ink.fillEllipse).not.toHaveBeenCalled();

  render.drawUseCallout(scene, flight);
  expect(callout.setFrame).toHaveBeenLastCalledWith("talk");
  expect(callout.setPosition).toHaveBeenLastCalledWith(100, 100 - useCalloutLift(49 / 4));
  expect(callout.setVisible).toHaveBeenLastCalledWith(true);

  scene.textures.exists.mockReturnValue(false);
  render.drawDestination(scene, destination, destination, destination.radius);
  expect(scene.ink.fillEllipse).toHaveBeenCalledWith(100, 100, 75, 37.5);
  expect(scene.ink.fillEllipse).toHaveBeenCalledWith(100, 85, 37.5, 22.5);
  expect(scene.ink.lineStyle).toHaveBeenLastCalledWith(2, 0x181425);
  expect(scene.ink.fillStyle).toHaveBeenLastCalledWith(0xd4d4d4);
  expect(objectSprite).toHaveBeenCalledTimes(1);
  render.drawUseCallout(scene, flight);
  expect(callout.setPosition).toHaveBeenLastCalledWith(100, 100 - useCalloutLift(27.25));

  scene.fieldLight = false;
  render.drawDestination(scene, destination, destination, destination.radius);
  expect(scene.ink.lineStyle).toHaveBeenLastCalledWith(2, 0xd4d4d4);
  expect(scene.ink.fillStyle).toHaveBeenLastCalledWith(0x181425);

  scene.destinationPlaceholderTops.clear();
  scene.textures.exists.mockReturnValue(true);
  render.drawDestination(scene, destination, destination, destination.radius);
  render.drawUseCallout(scene, flight);
  expect(callout.setPosition).toHaveBeenLastCalledWith(100, 100 - useCalloutLift(49 / 4));
});

it("acknowledges only a visible, uncovered landmark and preserves its foreground keyline", () => {
  const ack = vi.fn();
  const sprites = new Map();
  const layer = vi.fn((_scene: unknown, key: string) =>
    sprites.set(key, {
      getBounds: () => ({ bottom: 50, left: -10, right: 30, top: 10 }),
      visible: true,
    }),
  );
  const scene = {
    jobArt: { wreck: [{ frame: { id: "landmark-wreck" }, keyline: "wreck" }] },
    landmarkSprites: sprites,
    model: {
      jobScenery: { landmarks: [{ id: "wreck", kind: "wreck", x: -5, y: 20 }] },
      landmarkDisplayed: ack,
      state: { flight: { galaxy: 1 } },
    },
    project: (point: unknown) => point,
    reducedMotion: true,
    settingsOpen: false,
    time: { now: 0 },
  };
  const context = createContext({
    SCREEN: { height: 360, width: 720 },
    drawLandmarkLayer: layer,
    partKey,
    spriteOwner,
  });
  const render = runInContext(
    `${functions("./sceneWorld.ts", ["drawJobs"])};drawJobs`,
    context,
  ) as (value: typeof scene) => void;
  render(scene);
  expect(ack).toHaveBeenCalledExactlyOnceWith("wreck");
  expect(layer.mock.calls[0]!.at(-1)).toEqual({ keyline: "wreck" });
  ack.mockClear();
  scene.settingsOpen = true;
  render(scene);
  expect(ack).not.toHaveBeenCalled();
});

it("draws ground wrecks for empty sites and lifts Scan above their art", () => {
  const id = "poi:1:0,0:0";
  const ack = vi.fn();
  const layer = vi.fn();
  const primitive = vi.fn();
  const ink = { fillCircle: vi.fn(), fillEllipse: vi.fn(), strokePoints: vi.fn() };
  const explorationWreckInk = { lineStyle: vi.fn(), strokePoints: vi.fn() };
  const callout = {
    setAlpha: vi.fn().mockReturnThis(),
    setFrame: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setVisible: vi.fn().mockReturnThis(),
  };
  const scene = {
    calloutState: { at: { x: 0, y: 0 }, edge: 0, id: "", label: "", showing: false },
    destinationPlaceholderTops: new Map(),
    drawnTops: new Map(),
    enemySprites: new Map(),
    explorationWreckInk,
    ink,
    jobArt: {
      beacon: { frames: [{ id: "landmark-beacon" }] },
      nebula: [{ frame: { id: "landmark-nebula" } }],
      wreck: [{ frame: { id: "landmark-wreck" }, keyline: "wreck" }],
    },
    landmarkSprites: new Map(),
    model: {
      jobScenery: {
        landmarks: [
          { charted: false, id, kind: "wreck", wreck: true, x: 100, y: 100 },
          { charted: false, id: "poi:1:1,0:0", kind: "beacon", wreck: true, x: 120, y: 90 },
        ],
      },
      landmarkDisplayed: ack,
      state: { flight: { galaxy: 1 } },
      useView: { action: "scan", glyph: "scan", label: "Scan", targetId: id },
    },
    palette: { environmentDetail: 0 },
    project: (point: unknown) => point,
    reducedMotion: true,
    settingsOpen: false,
    time: { now: 100 },
    useCallout: callout,
  };
  const context = createContext({
    EXPLORATION_WRECK_DEPTH,
    PhaserMath: {
      Vector2: class {
        readonly x: number;
        readonly y: number;
        constructor(x: number, y: number) {
          this.x = x;
          this.y = y;
        }
      },
    },
    SCREEN: { height: 360, width: 720 },
    USE_CALLOUT_FADE_MS,
    acknowledgePrimitiveTarget: primitive,
    drawLandmarkLayer: layer,
    explorationWreckId,
    explorationWreckSite,
    frameTop: () => 0.25,
    landmarkMotionFrame: () => 0,
    loopTop: () => undefined,
    partKey,
    poiArtTops,
    spriteOwner,
    useCalloutAlpha,
    useCalloutLift,
  });
  const render = runInContext(
    `${functions("./sceneWorld.ts", ["drawJobs"])}
      ${functions("./sceneHud.ts", ["drawUseCallout", "drawnTop", "calloutRemaining"])}
      ({ drawJobs, drawUseCallout })`,
    context,
  );
  render.drawJobs(scene);
  expect(layer).toHaveBeenCalledTimes(2);
  expect(layer.mock.calls.map((call) => [call[1], call[2].id, call[5]])).toEqual([
    [partKey(id, "0"), "landmark-wreck", { depth: EXPLORATION_WRECK_DEPTH, keyline: "wreck" }],
    [
      partKey("poi:1:1,0:0", "0"),
      "landmark-wreck",
      { depth: EXPLORATION_WRECK_DEPTH, keyline: "wreck" },
    ],
  ]);
  expect(EXPLORATION_WRECK_DEPTH).toBeLessThan(passingRockDepth(-1e7));
  expect(primitive).not.toHaveBeenCalled();
  Object.values(ink).forEach((draw) => expect(draw).not.toHaveBeenCalled());
  expect(ack.mock.calls).toEqual([[id], ["poi:1:1,0:0"]]);

  scene.drawnTops.set(id, 28);
  render.drawUseCallout(scene, { objects: [] });
  expect(callout.setPosition).toHaveBeenLastCalledWith(100, 100 - useCalloutLift(28));

  delete (scene.jobArt as { wreck?: unknown }).wreck;
  render.drawJobs(scene);
  expect(explorationWreckInk.strokePoints).toHaveBeenCalledTimes(2);
  expect(primitive.mock.calls.map((call) => call[1])).toEqual([
    explorationWreckInk,
    explorationWreckInk,
  ]);
});
