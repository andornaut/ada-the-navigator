import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { isRecord } from "@andornaut/game-kit/runtime/json";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { PHASER_EVENTS } from "@andornaut/game-kit/test/phaser/loaderStub";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import andromeda from "../../public/art/andromeda/manifest.json";
import cartwheel from "../../public/art/cartwheel/manifest.json";
import core from "../../public/art/manifest.json";
import needle from "../../public/art/needle/manifest.json";
import phantom from "../../public/art/phantom/manifest.json";
import sunflower from "../../public/art/sunflower/manifest.json";
import {
  composedArchetypes,
  craftArt,
  craftFrameSets,
  drawnFrameKey,
  ENEMY_HEADINGS,
  type EnemyArt,
  enemyArt,
  enemyArtGalaxy,
  type EnemyFamily,
  enemyFrameSets,
  enemyHardpointsPath,
  enemyJetsPath,
  enemyPartFrame,
  enemyPartsToLoad,
  enemyShardsPath,
  featureSprite,
  fileFilter,
  GALAXY_FAMILIES,
  galaxyLoadsAtOnce,
  type GalaxyManifest,
  galaxyManifestKey,
  galaxyTowKey,
  HAMMER_ART_KEY,
  mergeEnemyAssets,
  readBuoyArt,
  readCraftNose,
  readGalaxyManifest,
  readGalaxyStationArt,
  readHubArt,
  readMarloArt,
  readShardPalettePack,
  readShards,
  readShipJets,
  readSidecars,
  readStrandedCraft,
  readTowedStoryCraft,
  readWhaleArt,
  storyCraftSets,
  SvgRasters,
  type SvgRequest,
  vectorRaster,
  vectorSheetKey,
  whaleFrameAsset,
} from "../art/index.ts";
import { type JobArt, readJobArt } from "../art/jobArt.ts";
import { PHANTOM_ALLIES_ART } from "../art/phantomAllyArt.ts";
import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import {
  ambientCapitalHull,
  enemyAssetKey,
  hullDesign,
  hullDesignClass,
  INDUSTRIAL_BODY_KEYS,
} from "../data/enemyIdentity.ts";
import { GALAXY_ID, GALAXY_NUMBERS } from "../data/galaxies.ts";
import { CARTWHEEL_STORY_SHIPS, STORY_SHIP_CRAFT } from "../data/storyShips.ts";
import { publicJson } from "../testing/publicArt.ts";
import type { Asset } from "./sceneShared.ts";

const m1 = ASTEROID_ART.asteroids.find(({ id }) => id === "asteroid-m1")!;
const claim = GALAXY_FAMILIES.find(({ family }) => family === "claim")!;
function readSource(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(new URL(file, import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
}
const source = readSource("./sceneAssets.ts");
const rockSheets = readSource("./sceneAssets/rockSheets.ts");
const names = new Set([
  "PHANTOM_CRAFT_JETS_KEY",
  "PHANTOM_CRAFT_JETS_PATH",
  "coralSidecars",
  "enemyArtKey",
  "borrowedArt",
  "borrowCraft",
  "borrowedKey",
  "borrowGalaxyArt",
  "enemyJetCacheKey",
  "forgetBackdrop",
  "forgetFailed",
  "ensureEnemyFamilyManifest",
  "ensureEnemySourceManifest",
  "galaxyNumber",
  "isScenery",
  "loadEnemyParts",
  "galaxyArtQueue",
  "galaxyArtQueues",
  "galaxyPieces",
  "loadGalaxyAhead",
  "loadGalaxyArt",
  "loadGalaxyAsset",
  "loadedShardView",
  "publishCoreShards",
  "publishShards",
  "queueFamilyShards",
  "shardPacks",
  "queueEveryPiece",
  "queueNextPiece",
  "releaseGalaxyAhead",
  "releaseOthersAhead",
  "runEveryPiece",
  "usedTextures",
  "queueGalaxyAssets",
  "queueCoralEnemyData",
  "queueEagerSvgSheets",
  "queueEnemyPartSheets",
  "readBackdrop",
  "queueEnemyJets",
  "queueFeatureSheets",
  "queuePhantomCraftJets",
  "svgSheets",
  "loadSvg",
  "sliceStrip",
  "vectorStrip",
  "queueSvg",
  "rasterAgain",
  "readEnemyArt",
  "readSceneryArt",
  "readStoryArt",
  "readSheet",
  "replaceImage",
  "rockTexture",
  "queueRockSvg",
  "rockSheetPorts",
]);
const code = [
  ...rockSheets.statements
    .filter((node) => !ts.isImportDeclaration(node))
    .map((node) => node.getText(rockSheets).replace(/^export /u, "")),
  ...source.statements
    .filter((node) => {
      if (ts.isFunctionDeclaration(node)) {
        return names.has(node.name?.text ?? "");
      }
      return (
        ts.isVariableStatement(node) &&
        node.declarationList.declarations.some(({ name }) => names.has(name.getText(source)))
      );
    })
    .map((node) => node.getText(source).replace(/^export /u, "")),
].join("\n");

function fixture(family: EnemyFamily | undefined = claim, useRealSvg = false) {
  const events = new EventEmitter();
  const cache = new Map<string, unknown>();
  const documents = new Map<string, unknown>();
  const textures = new Set<string>();
  const life = new EventEmitter();
  const loader = { busy: false };
  const xml = vi.fn();
  const extract = vi.fn((_xml: unknown, _path: string, asset: Asset) => `data:${asset.id}`);
  const svg = vi.fn();
  const loadRaster = vi.fn();
  const json = vi.fn();
  const start = vi.fn();
  const backdrop = vi.fn();
  const readArt = vi.fn();
  const readEnemies = vi.fn();
  const readFeatures = vi.fn();
  const scene = {
    asteroidArt: ASTEROID_ART,
    backdrops: new Map(),
    cache: {
      json: {
        add: (key: string, value: unknown) => cache.set(key, value),
        exists: (key: string) => cache.has(key),
        get: (key: string) => cache.get(key),
        remove: (key: string) => cache.delete(key),
      },
      xml: { get: (key: string) => documents.get(key) },
    },
    children: { list: [] as object[] },
    coreAssetIds: ["core"],
    craftArt: new Map<string, unknown>(),
    destruction: { archetypes: { platform: {} } },
    enemyArt: new Map<string, unknown>(),
    family: family as EnemyFamily | undefined,
    familyArts: new Map<string, Map<string, unknown>>(),
    familyParts: new Map(),
    familyShards: new Map(),
    galaxyBackdrops: new Map<number, object>(),
    galaxyLoads: new Set(),
    galaxyManifestPaths: {
      2: "/art/cartwheel/manifest.json",
      4: "/art/needle/manifest.json",
      6: "/art/phantom/manifest.json",
    },
    galaxyManifests: new Map<number, Pick<GalaxyManifest<Asset>, "assets" | "links" | "sidecars">>([
      [6, { assets: [], links: {}, sidecars: new Map() }],
    ]),
    galaxyStations: new Map<number, unknown>(),
    hubArt: undefined as unknown,
    jobArt: undefined as JobArt<Asset> | undefined,
    load: {
      inflight: new Set(),
      isLoading: () => loader.busy,
      json,
      list: new Set<{ key: string; type: string }>(),
      off: events.off.bind(events),
      on: events.on.bind(events),
      once: events.once.bind(events),
      queue: new Set(),
      scene: { events: life, sys: { isActive: () => true } },
      spritesheet: vi.fn(),
      start,
      svg: loadRaster,
      xml,
    },
    loads: { waitFor: vi.fn() },
    manifest: { assets: [] as Asset[] },
    model: { state: { flight: { galaxy: 6 } } },
    pace: { run: (step: () => void) => step(), stop: () => undefined },
    partAssets: [] as Asset[],
    partLoads: new Set<string>(),
    rasters: new SvgRasters(1),
    rockQueued: false,
    rockRequests: new Set<string>(),
    shards: new Map(),
    shipAssets: [] as Asset[],
    strandedCraft: new Map<number, unknown>(),
    textures: {
      exists: (key: string) => textures.has(key),
      getTextureKeys: () => [...textures],
      remove: (key: string) => textures.delete(key),
    },
  };
  const context = createContext({
    ASTEROID_ART,
    CARTWHEEL_STORY_SHIPS,
    ENEMY_HEADINGS,
    GALAXY_FAMILIES,
    GALAXY_ID,
    GALAXY_NUMBERS,
    GameObjects: { Image: class {} },
    HAMMER_ART_KEY,
    INDUSTRIAL_BODY_KEYS,
    Loader: PHASER_EVENTS.Loader,
    PHANTOM_ALLIES_ART,
    STORY_SHIP_CRAFT,
    Scenes: PHASER_EVENTS.Scenes,
    ambientCapitalHull,
    composedArchetypes,
    craftArt,
    craftFrameSets,
    drawnFrameKey,
    enemyArt,
    enemyArtGalaxy,
    enemyAssetKey,
    enemyFrameSets,
    enemyHardpointsPath,
    enemyJetsPath,
    enemyPartFrame,
    enemyPartsToLoad,
    enemyShardsPath,
    familyOf: (value: typeof scene) => value.family,
    featureSprite,
    galaxyLoadsAtOnce,
    galaxyManifestKey,
    galaxyTowKey,
    getOrInsertComputed,
    hullDesign,
    hullDesignClass,
    isRecord,
    materialShipHeading: () => undefined,
    mergeEnemyAssets,
    queueBackdrop: backdrop,
    readBuoyArt,
    readCraftNose,
    readDebrisArt: () => undefined,
    readFeatures,
    readGalaxyArt: readArt,
    readGalaxyManifest,
    readGalaxyStationArt,
    readHubArt,
    readJobArt,
    readMarloArt,
    readShardPalettePack,
    readShards,
    readShipJets,
    readSidecars,
    readStrandedCraft,
    readTowedStoryCraft,
    readWhaleArt,
    storyCraftSets,
    vectorRaster,
    vectorSheetKey,
    vectorSheetSource: extract,
    whaleFrameAsset,
  });
  runInContext(ts.transpile(code), context);
  const publishArt = context.readEnemyArt as (value: typeof scene) => void;
  context.readEnemyArt = readEnemies;
  if (!useRealSvg) {
    context.loadSvg = svg;
  }
  return {
    artKey: context.enemyArtKey as (value: typeof scene, archetype: string, id?: string) => string,
    backdrop,
    borrowCraft: context.borrowCraft as (value: typeof scene, craft: string) => void,
    cache,
    documents,
    events,
    extract,
    json,
    life,
    loadAhead: context.loadGalaxyAhead as (
      value: typeof scene,
      galaxy: number,
    ) => Iterator<boolean, boolean>,
    loadParts: context.loadEnemyParts as (value: typeof scene, archetype: string) => void,
    loadRaster,
    loadWorld: context.loadGalaxyArt as (value: typeof scene, galaxy: number) => void,
    loader,
    publishArt,
    publishCoreShards: context.publishCoreShards as (
      value: typeof scene,
      archetype: string,
    ) => void,
    queueCore: context.queueEagerSvgSheets as (
      value: typeof scene,
      current: () => boolean,
      fail: (error: unknown) => void,
      assets: readonly Asset[],
    ) => void,
    queueJets: context.queueEnemyJets as (value: typeof scene, path: string) => void,
    rasterAgain: context.rasterAgain as (
      value: typeof scene,
      requests: readonly SvgRequest[],
    ) => void,
    readArt,
    readEnemies,
    readFeatures,
    readScenery: context.readSceneryArt as (value: typeof scene) => void,
    rockTexture: context.rockTexture as (value: typeof scene, file: string) => boolean,
    scene,
    start,
    svg,
    textures,
    xml,
  };
}

describe("shard publication", () => {
  const path = "/art/enemies/fleetFighter-shards-packed.json";
  const key = "shards-fighter";
  const event = `filecomplete-json-${key}`;
  const packSource = () =>
    publicJson(path) as {
      core: object;
      palettes: { needle: object };
    };
  const visitAndromeda = (f: ReturnType<typeof fixture>, manifest = andromeda) => {
    Object.assign(f.scene.destruction.archetypes, { fighter: {} });
    f.cache.set("art-manifest", core);
    f.cache.set(galaxyManifestKey(5), manifest);
    f.loadWorld(f.scene, 5);
  };

  it("publishes core and only the requested regional view after a shared optional retry", () => {
    const f = fixture();
    const value = packSource();
    const expected = readShardPalettePack(value, "fighter")!;
    f.publishCoreShards(f.scene, "fighter");
    visitAndromeda(f);
    expect(f.json).not.toHaveBeenCalledWith("garnet-shards-fighter", path);
    f.events.emit("complete");
    expect(f.scene.shards.size).toBe(0);
    expect(f.scene.familyShards.get("garnet").size).toBe(0);
    f.cache.set(key, value);
    f.events.emit(event);
    expect(f.scene.shards.get("fighter")).toBe(value.core);
    expect(f.scene.familyShards.get("garnet").get("fighter")).toStrictEqual(
      expected.forFamily("garnet"),
    );
    expect([...f.scene.familyShards.keys()]).toEqual(["garnet"]);
    expect(f.events.listenerCount(event)).toBe(0);
    expect(f.life.listenerCount("shutdown")).toBe(0);
  });

  it("keeps a distinct regional v1 transport and publishes it without recoloring", () => {
    const f = fixture();
    const legacy = "/art/andromeda/enemies/fighter-shards.json";
    const value = packSource();
    const regional = {
      ...andromeda,
      sidecars: {
        ...andromeda.sidecars,
        fighter: { ...andromeda.sidecars.fighter, shards: legacy },
      },
    };
    const old = readShardPalettePack(value, "fighter")!.forFamily("garnet");
    f.cache.set(key, value);
    f.publishCoreShards(f.scene, "fighter");
    visitAndromeda(f, regional);
    expect(f.json).toHaveBeenCalledWith("garnet-shards-fighter", legacy);
    f.cache.set("garnet-shards-fighter", old);
    f.events.emit("filecomplete-json-garnet-shards-fighter");
    expect(f.scene.shards.get("fighter")).toBe(value.core);
    expect(f.scene.familyShards.get("garnet").get("fighter")).toBe(old);
  });

  it("does not publish a partial pack or publish a retry after shutdown", () => {
    const f = fixture();
    f.cache.set(key, { ...packSource(), palettes: { needle: {} } });
    f.publishCoreShards(f.scene, "fighter");
    visitAndromeda(f);
    expect(f.scene.shards.size).toBe(0);
    expect(f.scene.familyShards.get("garnet").size).toBe(0);
    f.cache.delete(key);
    f.publishCoreShards(f.scene, "fighter");
    expect(f.events.listenerCount(event)).toBe(1);
    f.life.emit("shutdown");
    expect(f.events.listenerCount(event)).toBe(0);
    expect(f.life.listenerCount("destroy")).toBe(0);
    f.cache.set(key, packSource());
    f.events.emit(event);
    expect(f.scene.shards.size).toBe(0);
  });
});

describe("source-family manifest readiness", () => {
  it.each([
    ["/art/needle/enemies/fleetFighter-sheet.svg", false],
    ["/art/needle/enemies/fleetFrigateTwin-sheet.svg", true],
  ] as const)("loads a cold family once and publishes a late %s retry", (path, usesDisplaySize) => {
    const f = fixture();
    const key = galaxyManifestKey(4);
    f.loadWorld(f.scene, 4);
    expect(f.json).toHaveBeenCalledWith(key, "/art/needle/manifest.json");
    expect(f.xml).not.toHaveBeenCalled();
    f.cache.set(key, needle);
    f.events.emit(`filecomplete-json-${key}`);
    const hulls = (needle.assets as readonly Asset[]).filter(
      (asset) => asset.family === "needle" && galaxyLoadsAtOnce(asset),
    );
    const paths = [...new Set(hulls.map((asset) => asset.path))];
    const hullIds = [
      "capital",
      "fighter",
      "frigate",
      "interceptor",
      "retaliator",
      "retaliatorCargoHauler",
      "retaliatorMiningFreighter",
      "swarm",
    ].flatMap((body) =>
      Array.from({ length: ENEMY_HEADINGS }, (_, heading) => `enemy-needle-${body}-${heading}`),
    );
    expect(hulls).toHaveLength(128);
    expect(hulls.map(({ id }) => id).sort()).toEqual(hullIds.sort());
    expect(hulls.every(({ svgSheet }) => svgSheet)).toBe(true);
    expect([...paths].sort()).toEqual([
      "/art/enemies/fleetRetaliatorCargoHauler-sheet.svg",
      "/art/enemies/fleetRetaliatorMiningFreighter-sheet.svg",
      "/art/needle/enemies/fleetCapitalCrossbow-sheet.svg",
      "/art/needle/enemies/fleetFighter-sheet.svg",
      "/art/needle/enemies/fleetFrigateTwin-sheet.svg",
      "/art/needle/enemies/fleetInterceptor-sheet.svg",
      "/art/needle/enemies/fleetRetaliator-sheet.svg",
      "/art/needle/enemies/fleetSwarm-sheet.svg",
    ]);
    for (const path of paths) {
      expect(f.xml.mock.calls.filter(([, url]) => url === path)).toEqual([
        [vectorSheetKey(path), path],
      ]);
    }
    expect(f.svg.mock.calls.some(([, asset]) => paths.includes(asset.path))).toBe(false);

    f.events.emit("complete");
    expect(f.readArt).toHaveBeenCalledTimes(1);
    const sheetKey = vectorSheetKey(path);
    const document = {};
    f.documents.set(sheetKey, document);
    f.events.emit(`filecomplete-xml-${sheetKey}`);
    const frames = hulls.filter((asset) => asset.path === path);
    expect(f.extract.mock.calls).toEqual(
      frames.map((frame) => [
        document,
        path,
        usesDisplaySize
          ? { ...frame, intrinsicHeight: frame.displayHeight, intrinsicWidth: frame.displayWidth }
          : frame,
      ]),
    );
    expect(f.svg.mock.calls.slice(-frames.length)).toEqual(
      frames.map((frame) => [f.scene, { ...frame, path: `data:${frame.id}` }]),
    );
    expect(f.readArt).toHaveBeenCalledTimes(1);
    f.events.emit("complete");
    expect(f.readArt).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])("shares only matching Core and Needle jet URLs (legacy: %s)", (legacy) => {
    const family = GALAXY_FAMILIES.find(({ family }) => family === "needle")!;
    const f = fixture(family);
    const corePath = core.sidecars.fighter.jets;
    const needlePath = legacy ? "/art/needle/enemies/fighter-jets.json" : corePath;
    const coreFrames = (core.assets as readonly Asset[]).filter(
      ({ archetype }) => archetype === "fighter",
    );
    const frames = readGalaxyManifest<Asset>(needle)!.assets.filter(
      ({ archetype }) => archetype === "fighter",
    );
    f.scene.shipAssets.push(...coreFrames);
    f.cache.set("art-manifest", core);
    f.cache.set(galaxyManifestKey(4), {
      ...needle,
      assets: frames,
      sidecars: { fighter: { jets: needlePath } },
    });
    for (const frame of frames) {
      f.textures.add(frame.id);
    }
    f.queueJets(f.scene, corePath);
    f.loadWorld(f.scene, 4);
    f.events.emit(`filecomplete-json-${galaxyManifestKey(4)}`);
    expect(f.json.mock.calls.filter(([, path]) => path.endsWith("-jets.json"))).toEqual([
      [`enemy-jet:${corePath}`, corePath],
      [`enemy-jet:${needlePath}`, needlePath],
    ]);

    const sidecar = publicJson(corePath) as {
      layers: readonly Record<string, unknown>[];
      familyColors: Record<string, unknown>;
    };
    const colors = [
      ["#010203", "#040506"],
      ["#070809", "#0a0b0c"],
    ];
    f.cache.set(`enemy-jet:${corePath}`, {
      ...sidecar,
      familyColors: { needle: colors },
    });
    if (legacy) {
      f.publishArt(f.scene);
      expect(f.scene.familyArts.get(family.family)?.get("fighter")).toMatchObject({
        jets: undefined,
      });
      const raw = {
        ...sidecar,
        layers: sidecar.layers.map((layer, index) => ({ ...layer, colors: colors[index] })),
      };
      Reflect.deleteProperty(raw, "familyColors");
      f.cache.set(`enemy-jet:${needlePath}`, raw);
    }
    f.publishArt(f.scene);
    expect(f.scene.enemyArt.get("fighter")).toMatchObject({
      jets: { layers: readShipJets(sidecar)?.layers },
    });
    expect(f.scene.familyArts.get(family.family)?.get("fighter")).toMatchObject({
      jets: { layers: [{ colors: [0x010203, 0x040506] }, { colors: [0x070809, 0x0a0b0c] }] },
    });
  });

  it.each([
    ["/art/cartwheel/wheel-hub-sheet.svg", cartwheel],
    ["/art/andromeda/hamlet-saucer-sheet.svg", andromeda],
  ] as const)(
    "loads station sheet %s at its raw frame or its row's intrinsic size",
    (path, manifest) => {
      const f = fixture();
      const assets = (manifest.assets as readonly Asset[]).filter((asset) => asset.path === path);
      expect(assets.length).toBeGreaterThan(0);
      const fail = vi.fn();
      f.queueCore(f.scene, () => true, fail, assets);
      const sheet = vectorSheetKey(path);
      expect(f.xml).toHaveBeenCalledExactlyOnceWith(sheet, path);
      const document = {};
      f.documents.set(sheet, document);
      f.events.emit(`filecomplete-xml-${sheet}`, sheet, "xml", document);
      expect(fail).not.toHaveBeenCalled();
      expect(f.extract.mock.calls).toEqual(assets.map((asset) => [document, path, asset]));
    },
  );

  it("waits for Claim's Cartwheel metadata in a direct Phantom flight, then queues only platform parts", () => {
    const f = fixture();
    f.loadParts(f.scene, "platform");
    f.loadParts(f.scene, "platform");
    expect(f.scene.partLoads.size).toBe(0);
    expect(f.json).toHaveBeenCalledExactlyOnceWith(
      galaxyManifestKey(2),
      "/art/cartwheel/manifest.json",
    );
    expect(f.events.listenerCount(`filecomplete-json-${galaxyManifestKey(2)}`)).toBe(1);
    expect(f.scene.loads.waitFor).not.toHaveBeenCalled();
    f.cache.set(galaxyManifestKey(2), cartwheel);
    f.events.emit(`filecomplete-json-${galaxyManifestKey(2)}`);
    expect(f.scene.galaxyManifests.has(2)).toBe(true);
    expect(f.scene.galaxyLoads.has(2)).toBe(false);
    expect(f.scene.partLoads.size).toBe(0);
    expect(f.backdrop).not.toHaveBeenCalled();
    expect(f.json.mock.calls.some(([key]) => key.startsWith("enemy-jet:"))).toBe(false);
    f.loadParts(f.scene, "platform");
    expect(f.scene.partLoads.has("claim:platform")).toBe(true);
    const selected = readGalaxyManifest<Asset>(cartwheel)!.assets.filter(
      (asset) => asset.family === "claim" && asset.archetype === "platform",
    );
    const sheets = [
      ...new Set(selected.filter(({ svgSheet }) => svgSheet).map(({ path }) => path)),
    ];
    expect(f.xml.mock.calls).toEqual(sheets.map((path) => [vectorSheetKey(path), path]));
    // The loader emits both completion events: the hull headings' sheet waits on the keyed one,
    // the part sheets on the generic one.
    for (const path of sheets) {
      const key = vectorSheetKey(path);
      f.documents.set(key, {});
      f.events.emit("filecomplete", key, "xml");
      f.events.emit(`filecomplete-xml-${key}`, key, "xml", {});
    }
    const queued = f.svg.mock.calls.map(([, asset]) => asset);
    expect(queued.map(({ id }) => id).sort()).toEqual(selected.map(({ id }) => id).sort());
    expect(queued.length).toBeGreaterThan(1);
    expect(
      queued.every((asset) => asset.family === "claim" && asset.archetype === "platform"),
    ).toBe(true);
    expect(queued.some(enemyPartFrame)).toBe(true);
    // The platform's layout comes from Cartwheel's sidecars.
    expect(f.json).toHaveBeenCalledWith(
      "claim-hardpoints-platform",
      cartwheel.sidecars.platform.hardpoints,
    );
    expect(cartwheel.sidecars.platform.hardpoints).toBe(
      "/art/cartwheel/enemies/platformWheel-hardpoints.json",
    );
    // A later own flight still queues Cartwheel's world through its unchanged foreground path.
    f.loadWorld(f.scene, 2);
    expect(f.backdrop).toHaveBeenCalledOnce();
    expect(f.scene.loads.waitFor).toHaveBeenCalledExactlyOnceWith();
  });

  it("materializes metadata already in the canonical cache without requesting the manifest again", () => {
    const f = fixture();
    f.cache.set(galaxyManifestKey(2), cartwheel);
    f.loadParts(f.scene, "platform");
    expect(f.scene.galaxyManifests.has(2)).toBe(true);
    expect(f.scene.partLoads.has("claim:platform")).toBe(true);
    expect(f.json.mock.calls.some(([, path]) => path === "/art/cartwheel/manifest.json")).toBe(
      false,
    );
    expect(f.backdrop).not.toHaveBeenCalled();
    expect(f.scene.loads.waitFor).not.toHaveBeenCalled();
  });

  it("never marks invalid source metadata as loaded even when the current flight manifest exists", () => {
    const f = fixture();
    f.cache.set(galaxyManifestKey(2), { assets: [], version: 0 });
    f.loadParts(f.scene, "platform");
    expect(f.scene.galaxyManifests.has(6)).toBe(true);
    expect(f.scene.galaxyManifests.has(2)).toBe(false);
    expect(f.scene.partLoads.size).toBe(0);
    expect(f.svg).not.toHaveBeenCalled();
    expect(f.start).not.toHaveBeenCalled();
  });

  it("retains the existing core-parts path for a craft without a galaxy family", () => {
    const f = fixture();
    f.scene.family = undefined;
    f.loadParts(f.scene, "platform");
    expect(f.scene.partLoads.has("coral:platform")).toBe(true);
    expect(f.json).not.toHaveBeenCalled();
  });
});

const phantomJetsKey = "phantom-friendly-craft-jets";
const phantomJetsPath = "/art/phantom/friendly-craft-jets.json";
const phantomJetsEvent = `filecomplete-json-${phantomJetsKey}`;

function phantomJetsFixture() {
  const f = fixture();
  const manifest = readGalaxyManifest<Asset>(phantom)!;
  // The story craft, apart from the enemy designs Phantom's manifest also carries.
  const craft = [...craftFrameSets(manifest.assets).keys()];
  const sidecars = new Map(craft.map((id) => [id, { jets: phantomJetsPath }]));
  const records =
    enemyJetsPath(manifest.sidecars, craft[0]!) === phantomJetsPath
      ? (publicJson(phantomJetsPath) as Record<string, unknown>)
      : Object.fromEntries(
          craft.map((id) => [id, publicJson(enemyJetsPath(manifest.sidecars, id)!)]),
        );
  return { ...f, craft, manifest: { ...manifest, sidecars }, records };
}

describe("a galaxy manifest's coral enemy rows", () => {
  const whirlpool = publicJson("/art/whirlpool/manifest.json") as {
    assets: Asset[];
    sidecars: Record<string, { hardpoints: string; jets: string }>;
  };
  const rows = whirlpool.assets.filter(({ id }) => id.startsWith("enemy-"));
  const { hardpoints, jets } = whirlpool.sidecars.frigateTwin!;

  it("load with their galaxy under the coral keys and leave core's coral rows as they were", () => {
    const f = fixture();
    f.scene.family = undefined;
    Object.assign(f.scene.galaxyManifestPaths, { 3: "/art/whirlpool/manifest.json" });
    f.scene.model.state.flight.galaxy = 3;
    const swarm = (core.assets as Asset[]).filter(({ id }) => /^enemy-swarm-\d+$/u.test(id));
    f.scene.shipAssets.push(...swarm);
    swarm.forEach(({ id }) => f.textures.add(id));
    f.cache.set("art-manifest", core);
    f.cache.set(`enemy-jet:${core.sidecars.swarm.jets}`, publicJson(core.sidecars.swarm.jets));
    f.loadWorld(f.scene, 3);
    const key = galaxyManifestKey(3);
    f.cache.set(key, { ...whirlpool, assets: rows });
    f.events.emit(`filecomplete-json-${key}`);
    expect(f.scene.partAssets.map(({ id }) => id)).toEqual(
      rows.filter(enemyPartFrame).map(({ id }) => id),
    );
    expect(f.json).toHaveBeenCalledWith(`enemy-jet:${jets}`, jets);
    expect(f.json).toHaveBeenCalledWith("enemy-hardpoints-frigateTwin", hardpoints);

    f.cache.set(`enemy-jet:${jets}`, publicJson(jets));
    f.cache.set("enemy-hardpoints-frigateTwin", publicJson(hardpoints));
    rows.forEach(({ id }) => f.textures.add(id));
    f.publishArt(f.scene);
    const twin = f.scene.enemyArt.get("frigateTwin") as EnemyArt<Asset>;
    expect(twin.frames.map(({ id }) => id)).toEqual(
      Array.from({ length: ENEMY_HEADINGS }, (_, index) => `enemy-frigateTwin-${index}`),
    );
    expect(twin.jets?.headings).toHaveLength(ENEMY_HEADINGS);
    expect(twin.parts?.bases.get("engine")?.get("destroyed")).toHaveLength(ENEMY_HEADINGS);
    const coral = f.scene.enemyArt.get("swarm") as EnemyArt<Asset>;
    expect(coral.frames).toEqual(swarm);
    expect(coral.jets?.headings).toHaveLength(ENEMY_HEADINGS);
    expect(f.scene.enemyArt.has("frigate")).toBe(false);
  });

  it.each([
    [1, undefined, "frigate", "capital"],
    [2, "claim", "frigate", "capital"],
    [3, undefined, "frigateTwin", "capitalManta"],
    [6, undefined, "frigate", "capitalForked"],
  ] as const)(
    "draws galaxy %i's heavies in family %s under %s and %s",
    (galaxy, name, frigate, capital) => {
      const f = fixture();
      f.scene.family = GALAXY_FAMILIES.find(({ family }) => family === name);
      f.scene.model.state.flight.galaxy = galaxy;
      expect(f.artKey(f.scene, "frigate", "ordinary:frigate:0")).toBe(frigate);
      expect(f.artKey(f.scene, "capital", "ordinary:capital:0")).toBe(capital);
      expect(f.artKey(f.scene, "capital", "phantomFlagship")).toBe("archie");
    },
  );
});

describe("Phantom story craft jets", () => {
  it("queues one optional pack and publishes the original payloads under all fifteen cache keys", () => {
    const f = phantomJetsFixture();
    f.scene.galaxyManifests.delete(6);
    f.loadWorld(f.scene, 6);
    expect(f.json).not.toHaveBeenCalledWith(phantomJetsKey, phantomJetsPath);
    f.cache.set(galaxyManifestKey(6), {
      ...phantom,
      sidecars: Object.fromEntries(f.manifest.sidecars),
    });
    f.events.emit(`filecomplete-json-${galaxyManifestKey(6)}`);
    expect(
      f.json.mock.calls.filter(([key]) => key === phantomJetsKey || key.startsWith("craft-jets-")),
    ).toEqual([[phantomJetsKey, phantomJetsPath]]);
    expect(f.craft).toHaveLength(15);
    expect(f.craft.some((id) => f.cache.has(`craft-jets-${id}`))).toBe(false);
    f.events.emit(phantomJetsEvent, phantomJetsKey, "json", f.records);
    for (const id of f.craft) {
      expect(f.cache.get(`craft-jets-${id}`)).toBe(f.records[id]);
    }
    f.events.emit("complete");
    expect(f.readArt).toHaveBeenCalledOnce();
  });

  it("publishes no records if one craft has malformed jet data", () => {
    const f = phantomJetsFixture();
    f.cache.set(galaxyManifestKey(6), {
      ...phantom,
      sidecars: Object.fromEntries(f.manifest.sidecars),
    });
    f.scene.galaxyManifests.delete(6);
    f.loadWorld(f.scene, 6);
    f.events.emit(`filecomplete-json-${galaxyManifestKey(6)}`);
    const records = { ...f.records, [f.craft.at(-1)!]: { headings: [] } };
    f.events.emit(phantomJetsEvent, phantomJetsKey, "json", records);
    expect(f.craft.every((id) => !f.cache.has(`craft-jets-${id}`))).toBe(true);
  });

  it("refreshes derived art when the optional pack arrives on the loader's retry", () => {
    const f = phantomJetsFixture();
    f.cache.set(galaxyManifestKey(6), {
      ...phantom,
      sidecars: Object.fromEntries(f.manifest.sidecars),
    });
    f.scene.galaxyManifests.delete(6);
    f.loadWorld(f.scene, 6);
    f.events.emit(`filecomplete-json-${galaxyManifestKey(6)}`);
    f.events.emit("complete");
    expect(f.readArt).toHaveBeenCalledOnce();
    expect(f.craft.every((id) => !f.cache.has(`craft-jets-${id}`))).toBe(true);
    f.events.emit(phantomJetsEvent, phantomJetsKey, "json", f.records);
    f.events.emit("complete");
    expect(f.readArt).toHaveBeenCalledTimes(2);
    expect(f.craft.every((id) => f.cache.get(`craft-jets-${id}`) === f.records[id])).toBe(true);
  });
});

const commandSheet = "/art/enemies/capital-command-intact-sheet.svg";
const topSheet = "/art/enemies/capital-lance-top-sheet.svg";
const part = (id: string, path: string): Asset => ({
  ...(core.assets.find((asset) => asset.id === id) as Asset),
  path,
  svgSheet: true,
});
const [first, second, top] = [
  part("enemy-capital-command-intact-0", commandSheet),
  part("enemy-capital-command-intact-1", commandSheet),
  part("enemy-capital-lance-top-0", topSheet),
] as const;

describe("deferred core capital sheets", () => {
  it("extracts Art's model-layer craft at their raw frame and debris at its authored intrinsic size", () => {
    const f = fixture(undefined);
    const craft = core.assets.find(({ id }) => id === "craft-miner-0") as Asset;
    const stranded = cartwheel.assets.find(({ id }) => id === "craft-stranded-hauler-0") as Asset;
    const debris = cartwheel.assets.find(({ id }) => id === "cartwheel-debris-0") as Asset;
    const frames = [craft, stranded, debris];
    f.queueCore(f.scene, () => true, vi.fn(), frames);
    const document = {};
    for (const asset of [craft, stranded]) {
      const key = vectorSheetKey(asset.path);
      f.documents.set(key, document);
      f.events.emit(`filecomplete-xml-${key}`);
      expect(f.extract).toHaveBeenCalledWith(document, asset.path, asset);
    }
    const key = vectorSheetKey(debris.path);
    f.documents.set(key, document);
    f.events.emit(`filecomplete-xml-${key}`);
    expect(f.extract).toHaveBeenCalledWith(document, debris.path, {
      ...debris,
      intrinsicHeight: debris.displayHeight,
      intrinsicWidth: debris.displayWidth,
    });
    expect(f.svg.mock.calls).toEqual(
      frames.map((asset) => [f.scene, { ...asset, path: `data:${asset.id}` }]),
    );
  });

  it.each(["enemy-capital-0", "enemy-archie-0"])(
    "passes the intrinsic size of the eager hull %s without rescaling its raw frame",
    (id) => {
      const f = fixture(undefined);
      const hull = core.assets.find((asset) => asset.id === id) as Asset;
      const fail = vi.fn();
      const document = {};
      const key = vectorSheetKey(hull.path);
      f.queueCore(f.scene, () => true, fail, [hull]);
      f.documents.set(key, document);
      f.events.emit(`filecomplete-xml-${key}`);
      expect(f.extract).toHaveBeenCalledExactlyOnceWith(document, hull.path, {
        ...hull,
        intrinsicHeight: hull.displayHeight,
        intrinsicWidth: hull.displayWidth,
      });
      expect(f.svg).toHaveBeenCalledExactlyOnceWith(f.scene, { ...hull, path: `data:${id}` });
      expect(fail).not.toHaveBeenCalled();
    },
  );

  it("uses authored intrinsics for shipped field sheets and raw frames for Art's model-layer beacons and gates", () => {
    const f = fixture(undefined);
    const field = (asset: unknown) => ({ ...(asset as Asset), svgSheet: true as const });
    const displayAssets = [field(cartwheel.assets.find(({ id }) => id === "cartwheel-debris-0"))];
    const rawAssets = [
      field(andromeda.assets.find(({ id }) => id === "beacon-guide-lit-a")),
      field(cartwheel.assets.find(({ id }) => id === "mooring-buoy-a")),
      field(needle.assets.find(({ id }) => id === "needle-gate-dark-0-back")),
      field(needle.assets.find(({ id }) => id === "needle-practice-berth-a")),
      sunflower.assets.find(({ id }) => id === "outpost-growers-ring-a") as Asset,
    ];
    const document = {};
    const fail = vi.fn();
    f.queueCore(f.scene, () => true, fail, [...displayAssets, ...rawAssets]);
    for (const asset of [...displayAssets, ...rawAssets]) {
      const key = vectorSheetKey(asset.path);
      f.documents.set(key, document);
      f.events.emit(`filecomplete-xml-${key}`);
    }
    expect(f.extract.mock.calls).toEqual([
      ...displayAssets.map((asset) => [
        document,
        asset.path,
        { ...asset, intrinsicHeight: asset.displayHeight, intrinsicWidth: asset.displayWidth },
      ]),
      ...rawAssets.map((asset) => [document, asset.path, asset]),
    ]);
    expect(f.svg.mock.calls.map(([, asset]) => asset.id)).toEqual(
      [...displayAssets, ...rawAssets].map(({ id }) => id),
    );
    expect(fail).not.toHaveBeenCalled();
  });

  it("queues the existing hull sheet at boot and leaves packed parts for the flight", () => {
    const f = fixture(undefined);
    const hull = core.assets.find(({ id }) => id === "enemy-fighter-0") as Asset;
    f.queueCore(f.scene, () => true, vi.fn(), [first, second, top, hull]);
    const key = vectorSheetKey(hull.path);
    expect(f.xml).toHaveBeenCalledExactlyOnceWith(key, hull.path);
    expect(f.svg).not.toHaveBeenCalled();
    const document = {};
    f.documents.set(key, document);
    f.events.emit(`filecomplete-xml-${key}`);
    expect(f.extract).toHaveBeenCalledExactlyOnceWith(document, hull.path, hull);
    expect(f.svg).toHaveBeenCalledExactlyOnceWith(f.scene, { ...hull, path: `data:${hull.id}` });
  });

  it("keeps m1's original demand-only extraction and reuses its physical sheet", () => {
    const f = fixture();
    const path = m1.svgSheet!;
    const key = vectorSheetKey(path);
    const first = m1.frames[0]!.file;
    const next = m1.frames[1]!.file;
    expect(f.rockTexture(f.scene, first)).toBe(false);
    expect(f.xml).toHaveBeenCalledExactlyOnceWith(key, path);
    expect(f.loadRaster).not.toHaveBeenCalled();
    const document = {};
    f.documents.set(key, document);
    f.events.emit(`filecomplete-xml-${key}`, key, "xml", document);
    expect(f.extract).toHaveBeenCalledExactlyOnceWith(document, path, {
      id: "asteroid-m1-0",
      intrinsicHeight: m1.frame.height,
      intrinsicWidth: m1.frame.width,
      path,
      ...m1.frame,
    });
    expect(f.loadRaster).toHaveBeenCalledExactlyOnceWith(first, "data:asteroid-m1-0", {
      scale: ASTEROID_ART.displayScale,
    });
    expect(f.rockTexture(f.scene, next)).toBe(false);
    expect(f.loadRaster).toHaveBeenCalledTimes(2);
    expect(f.loadRaster).toHaveBeenLastCalledWith(next, "data:asteroid-m1-1", {
      scale: ASTEROID_ART.displayScale,
    });
    expect(f.xml).toHaveBeenCalledOnce();
  });

  it("streams requested rock frames from one shared XML request during other loads", () => {
    const f = fixture();
    const { load } = f.scene;
    const queued = (type: string, key: string) => {
      const file = { key, type };
      load.list.add(file);
      f.events.emit("addfile", key, type, load, file);
      return file;
    };
    f.xml.mockImplementation((key: string) => queued("xml", key));
    f.loadRaster.mockImplementation((key: string) => queued("svg", key));

    const first = m1.frames[0]!.file;
    const next = m1.frames[1]!.file;
    const path = m1.svgSheet!;
    const key = vectorSheetKey(path);
    f.rockTexture(f.scene, first);
    f.rockTexture(f.scene, next);
    expect(f.xml).toHaveBeenCalledExactlyOnceWith(key, path);
    load.list.delete([...load.list].find((file) => file.key === key)!);
    const unrelated = queued("svg", "unrelated");
    f.events.emit(`filecomplete-xml-${key}`, key, "xml", {});
    expect(f.loadRaster.mock.calls.map(([file]) => file)).toEqual([first, next]);
    expect(load.list.has(unrelated)).toBe(true);
  });

  it("reuses cached XML, deduplicates requests and publishes the whole set after late file success", () => {
    const f = fixture();
    f.scene.family = undefined;
    const cachedKey = vectorSheetKey(topSheet);
    const commandKey = vectorSheetKey(commandSheet);
    const cached = { root: "cached tops" };
    const retried = { root: "command retry" };
    f.documents.set(cachedKey, cached);
    f.scene.partAssets = [first, second, top];

    f.loadParts(f.scene, "capital");
    f.loadParts(f.scene, "capital");
    expect(f.xml).toHaveBeenCalledExactlyOnceWith(commandKey, commandSheet);
    expect(f.extract).toHaveBeenCalledExactlyOnceWith(cached, topSheet, {
      ...top,
      intrinsicHeight: 24.5,
      intrinsicWidth: 24.5,
    });
    expect(f.scene.loads.waitFor).not.toHaveBeenCalled();
    f.textures.add(top.id);
    f.events.emit("filecomplete", top.id, "svg");
    // The first batch can complete before the optional XML or an extracted SVG is retried.
    f.events.emit("complete");
    expect(f.scene.shipAssets).toEqual([]);
    expect(f.readEnemies).not.toHaveBeenCalled();

    f.documents.set(commandKey, retried);
    f.events.emit("filecomplete", commandKey, "xml");
    f.events.emit("filecomplete", commandKey, "xml");
    expect(f.svg.mock.calls.map(([, asset]) => [asset.id, asset.path])).toEqual([
      [top.id, `data:${top.id}`],
      [first.id, `data:${first.id}`],
      [second.id, `data:${second.id}`],
    ]);
    for (const asset of [first, second]) {
      f.events.emit("filecomplete", asset.id, "svg");
      expect(f.readEnemies).not.toHaveBeenCalled();
      f.textures.add(asset.id);
      f.events.emit("filecomplete", asset.id, "svg");
    }
    expect(f.scene.shipAssets).toEqual([first, second, top]);
    expect(f.readEnemies).toHaveBeenCalledOnce();
    expect(f.events.listenerCount("filecomplete")).toBe(0);
    expect(f.life.listenerCount("shutdown")).toBe(0);
  });

  it("loads a shared member under both logical IDs and waits for both textures", () => {
    const f = fixture();
    f.scene.family = undefined;
    const alias = { ...top, id: "enemy-capital-lance-top-1", svgSheetMember: top.id };
    f.scene.partAssets = [top, alias];
    f.loadParts(f.scene, "capital");
    const key = vectorSheetKey(top.path);
    const document = {};
    f.documents.set(key, document);
    f.extract.mockReturnValue("data:shared");
    f.events.emit("filecomplete", key, "xml");
    expect(f.xml).toHaveBeenCalledExactlyOnceWith(key, top.path);
    expect(f.extract).toHaveBeenLastCalledWith(document, top.path, {
      ...alias,
      intrinsicHeight: 24.5,
      intrinsicWidth: 24.5,
    });
    expect(f.svg.mock.calls).toEqual([
      [f.scene, { ...top, path: "data:shared" }],
      [f.scene, { ...alias, path: "data:shared" }],
    ]);
    f.textures.add(top.id);
    f.events.emit("filecomplete", top.id, "svg");
    expect(f.scene.shipAssets).toEqual([]);
    f.textures.add(alias.id);
    f.events.emit("filecomplete", alias.id, "svg");
    expect(f.scene.shipAssets).toEqual([top, alias]);
    expect(f.readEnemies).toHaveBeenCalledOnce();
  });

  it("reuses the extracted SVG and replaces the original linear texture in place on resize", () => {
    const f = fixture(claim, true);
    f.scene.family = undefined;
    f.scene.partAssets = [top];
    const uri = "data:image/svg+xml;base64,PHN2Zy8+";
    f.extract.mockReturnValue(uri);
    f.documents.set(vectorSheetKey(topSheet), {});
    f.loadParts(f.scene, "capital");
    expect(f.loadRaster).toHaveBeenCalledExactlyOnceWith(top.id, uri, { height: 25, width: 25 });
    expect(fileFilter("svg")).toBe("linear");
    f.textures.add(top.id);
    f.scene.rasters.loaded(top.id);
    f.events.emit("filecomplete", top.id, "svg");

    const newImage = { height: 49, width: 49 };
    const source = {
      filter: fileFilter("svg"),
      height: newImage.height,
      updateSource: vi.fn(),
      width: newImage.width,
    };
    const resizeBase = vi.fn();
    const original = {
      get: () => ({ setSize: resizeBase }),
      getFrameNames: () => [],
      source: [source],
    };
    const get = vi.fn(() => original);
    Object.assign(f.scene.textures, { get });
    const file = { addToCache: vi.fn(), data: newImage };
    f.loadRaster.mockImplementation((key: string) =>
      f.events.emit("addfile", key, "svg", f.scene.load, file),
    );
    expect(f.scene.rasters.resize(2)).toBe(true);
    const due = f.scene.rasters.due((key) => key === top.id);
    f.rasterAgain(f.scene, due);
    const replacement = `${top.id}@2`;
    expect(f.loadRaster).toHaveBeenLastCalledWith(replacement, uri, { height: 49, width: 49 });
    file.addToCache();
    expect(get.mock.calls).toEqual([[top.id]]);
    expect(source.updateSource).toHaveBeenCalledExactlyOnceWith(newImage);
    expect(resizeBase).toHaveBeenCalledExactlyOnceWith(49, 49);
    expect(original.source[0]).toBe(source);
    expect(source.filter).toBe("linear");
    // One texture is enough: the new raster never has a texture of its own.
    expect(f.events.listenerCount("addfile")).toBe(0);
    expect(f.xml).not.toHaveBeenCalled();
  });

  it("rasters a vector strip at every frame's display size and cuts it into numbered frames", () => {
    const f = fixture(undefined, true);
    const strip = core.assets.find(({ id }) => id === "ammo-pack") as Asset;
    expect(strip).toMatchObject({ frameWidth: 40, svgSheet: true, width: 160 });
    const uri = "data:image/svg+xml;base64,PHN2Zy8+";
    f.extract.mockReturnValue(uri);
    const fail = vi.fn();
    f.queueCore(f.scene, () => true, fail, [strip]);
    const key = vectorSheetKey(strip.path);
    f.documents.set(key, {});
    f.events.emit(`filecomplete-xml-${key}`);
    expect(fail).not.toHaveBeenCalled();
    // Four 17.5 by 17.5 frames side by side.
    expect(f.loadRaster).toHaveBeenCalledExactlyOnceWith(strip.id, uri, {
      height: vectorRaster(1, { displayHeight: 17.5, displayWidth: 70 }).height,
      width: vectorRaster(1, { displayHeight: 17.5, displayWidth: 70 }).width,
    });
    const add = vi.fn();
    const texture = { add, get: () => ({ height: 18, width: 72 }) };
    Object.assign(f.scene.textures, { get: () => texture });
    f.events.emit(`filecomplete-svg-${strip.id}`);
    expect(add.mock.calls).toEqual([0, 1, 2, 3].map((index) => [index, 0, index * 18, 0, 18, 18]));
  });

  it("keeps a placeholder when one frame is invalid and cancels late events on shutdown", () => {
    const f = fixture();
    f.scene.family = undefined;
    f.scene.partAssets = [first, second, top];
    f.extract
      .mockImplementationOnce(() => "data:first")
      .mockImplementationOnce(() => {
        throw new Error("Wrong viewBox");
      });
    f.loadParts(f.scene, "capital");
    f.events.emit("filecomplete", vectorSheetKey(commandSheet), "xml");
    expect(f.svg).not.toHaveBeenCalled();
    expect(f.scene.shipAssets).toEqual([]);
    f.life.emit("shutdown");
    f.events.emit("filecomplete", vectorSheetKey(topSheet), "xml");
    expect(f.events.listenerCount("filecomplete")).toBe(0);
    expect(f.svg).not.toHaveBeenCalled();
    expect(f.readArt).not.toHaveBeenCalled();
  });
});

it("asks for a galaxy's landmarks first and reads them while the rest still loads", () => {
  const f = fixture();
  const key = galaxyManifestKey(6);
  f.scene.galaxyManifests.clear();
  f.cache.set(key, phantom);
  f.cache.set("jobs", publicJson("/art/jobs.json"));
  f.loadWorld(f.scene, 6);
  f.events.emit(`filecomplete-json-${key}`);
  const landmarks = (phantom.assets as readonly Asset[]).filter(({ id }) =>
    id.startsWith("landmark-"),
  );
  expect(f.xml.mock.calls[0]?.[1]).toBe(landmarks[0]!.path);

  // The smoke is painted once its data is here, without waiting for the rest.
  f.events.emit("filecomplete-json-smoke");
  expect(f.readFeatures).toHaveBeenCalledOnce();

  f.readScenery(f.scene);
  expect(f.scene.jobArt?.kinds).toBeUndefined();
  for (const { id } of landmarks) {
    f.textures.add(id);
  }
  f.readScenery(f.scene);
  expect(Object.keys(f.scene.jobArt!.kinds!)).toEqual(
    expect.arrayContaining(["echoShell", "ghostLight"]),
  );
});

it("streams the chosen galaxy and its queued descendants while another batch is active", () => {
  const f = fixture();
  const { load } = f.scene;
  const queued = (key: string) => {
    const file = { key, type: "json" };
    load.list.add(file);
    f.events.emit("addfile", key, file.type, load, file);
    return file;
  };
  queued("unrelated");
  const key = galaxyManifestKey(2);
  f.json.mockImplementation(queued);
  f.backdrop.mockImplementation(() => {
    queued("backdrop-2");
  });
  f.loadWorld(f.scene, 2);
  f.cache.set(key, { assets: [], sidecars: {}, version: 1 });
  const manifest = [...load.list].find((file) => file.key === key)!;
  load.list.delete(manifest);
  f.events.emit(`filecomplete-json-${key}`);
  expect([...load.list].map(({ key }) => key)).toEqual(["unrelated", "backdrop-2"]);
});

describe("a sheet's art", () => {
  const MANIFESTS = { 2: cartwheel, 4: needle, 6: phantom } as const;
  const frames = (galaxy: 2 | 4 | 6, prefix: string) =>
    (MANIFESTS[galaxy].assets as readonly Asset[]).filter(({ id }) => id.startsWith(prefix));
  /** A galaxy's flight, or its load ahead, whose sheet of `assets` has just arrived. */
  const sheetHere = (galaxy: 2 | 4 | 6, assets: readonly Asset[], ahead = false) => {
    const f = fixture(undefined, true);
    f.scene.galaxyManifests.clear();
    f.cache.set("art-manifest", core);
    f.cache.set(galaxyManifestKey(galaxy), MANIFESTS[galaxy]);
    if (ahead) {
      f.loader.busy = true;
      const pieces = f.loadAhead(f.scene, galaxy);
      while (pieces.next().value) {
        // Queue every piece.
      }
    } else {
      f.loadWorld(f.scene, galaxy);
    }
    for (const path of new Set(assets.map((asset) => asset.path))) {
      f.documents.set(vectorSheetKey(path), {});
      f.events.emit(`filecomplete-xml-${vectorSheetKey(path)}`);
    }
    const arrive = ({ id }: Asset) => {
      f.textures.add(id);
      f.events.emit(`filecomplete-svg-${id}`);
    };
    return { ...f, arrive };
  };

  it.each([
    [4, "glider", "while the rest still loads"],
    [4, "glider", "on a retry after the batch"],
    [2, "blocker", "while the rest still loads"],
    [6, "tug", "while the rest still loads"],
  ] as const)("reads galaxy %i's %s once its last picture is here, %s", (galaxy, craft, when) => {
    const assets = frames(galaxy, `craft-${craft}-`);
    const f = sheetHere(galaxy, assets);
    assets.slice(1).forEach(f.arrive);
    if (when === "on a retry after the batch") {
      f.events.emit("complete");
    }
    expect(f.scene.craftArt.has(craft)).toBe(false);
    f.arrive(assets[0]!);
    expect(f.scene.craftArt.has(craft)).toBe(true);
  });

  it("reads the hub while the rest still loads", () => {
    const assets = frames(2, "").filter(({ destination }) => destination === "hub");
    const f = sheetHere(2, assets);
    assets.forEach(f.arrive);
    expect(f.scene.hubArt).toBeDefined();
    expect(f.readArt).not.toHaveBeenCalled();
  });

  it("reads an enemy's hull while the rest still loads", () => {
    const assets = frames(4, "").filter(
      (asset) => asset.archetype === "interceptor" && !enemyPartFrame(asset),
    );
    const f = sheetHere(4, assets);
    const before = f.readEnemies.mock.calls.length;
    assets.slice(1).forEach(f.arrive);
    expect(f.readEnemies).toHaveBeenCalledTimes(before);
    f.arrive(assets[0]!);
    expect(f.readEnemies).toHaveBeenCalledTimes(before + 1);
  });

  it("reads what loaded ahead as the flight begins, and not before", () => {
    const assets = frames(4, "craft-glider-");
    const f = sheetHere(4, assets, true);
    assets.forEach(f.arrive);
    expect(f.scene.craftArt.has("glider")).toBe(false);
    f.loadWorld(f.scene, 4);
    expect(f.scene.craftArt.has("glider")).toBe(true);
  });
});

it("borrows one visiting craft's frames and jets from Phantom's manifest", () => {
  const f = fixture(undefined, true);
  f.scene.galaxyManifests.clear();
  f.cache.set("art-manifest", core);
  f.scene.galaxyLoads.add(1);
  f.borrowCraft(f.scene, "crane");
  f.borrowCraft(f.scene, "grower");
  expect(f.json.mock.calls.map(([key]) => key as string)).toEqual([galaxyManifestKey(6)]);
  f.cache.set(galaxyManifestKey(6), phantom);
  f.events.emit(`filecomplete-json-${galaxyManifestKey(6)}`);
  expect(f.xml.mock.calls.map(([, path]) => path as string)).toEqual([
    "/art/phantom/friendly-crane-sheet.svg",
  ]);
  expect(f.json.mock.calls.map(([key]) => key as string)).toContain("phantom-friendly-craft-jets");
  // A craft asked for while the manifest loaded is taken when it is asked for again, once.
  f.borrowCraft(f.scene, "grower");
  f.borrowCraft(f.scene, "grower");
  expect(f.xml.mock.calls.map(([, path]) => path as string)).toEqual([
    "/art/phantom/friendly-crane-sheet.svg",
    "/art/phantom/friendly-grower-sheet.svg",
  ]);
  expect(f.backdrop).not.toHaveBeenCalled();
});

describe("a galaxy loaded ahead of its flight", () => {
  const runAll = (pieces: Iterator<unknown, unknown>) => {
    let step = pieces.next();
    while (!step.done) {
      step = pieces.next();
    }
  };
  const requests = (f: ReturnType<typeof fixture>) => [
    ...f.json.mock.calls.map(([key]) => `json ${key as string}`),
    ...f.xml.mock.calls.map(([key]) => `xml ${key as string}`),
    ...f.loadRaster.mock.calls.map(([key]) => `svg ${key as string}`),
    ...f.scene.load.spritesheet.mock.calls.map(([key]) => `sheet ${key as string}`),
    ...f.backdrop.mock.calls.map(([, galaxy]) => `backdrop ${galaxy as number}`),
  ];
  const arrive = (f: ReturnType<typeof fixture>) => {
    f.cache.set("art-manifest", core);
    f.cache.set(galaxyManifestKey(4), needle);
    f.events.emit(`filecomplete-json-${galaxyManifestKey(4)}`);
  };
  const direct = () => {
    const f = fixture(undefined, true);
    f.loadWorld(f.scene, 4);
    arrive(f);
    return requests(f);
  };

  it.each([0, 5, Infinity])(
    "asks for every file once when the flight begins after %d pieces",
    (taken) => {
      const f = fixture(undefined, true);
      const ahead = f.loadAhead(f.scene, 4);
      f.loader.busy = true;
      expect(ahead.next().value).toBe(false);
      f.loader.busy = false;
      arrive(f);
      let piece = 0;
      while (piece < taken && !ahead.next().done) {
        piece += 1;
      }
      const before = requests(f).length;
      f.loadWorld(f.scene, 4);
      expect(requests(f)).toEqual(direct());
      expect(before === requests(f).length).toBe(taken === Infinity);
      expect(ahead.next().done).toBe(true);
      expect(f.scene.loads.waitFor).toHaveBeenCalledTimes(taken === Infinity ? 0 : 1);
      expect(f.readArt).not.toHaveBeenCalled();
      f.events.emit("complete");
      expect(f.readArt).toHaveBeenCalledOnce();
    },
  );

  it("asks for a galaxy whose manifest arrived after another was chosen", () => {
    const f = fixture(undefined, true);
    f.loader.busy = true;
    f.loadAhead(f.scene, 4).next();
    f.loadAhead(f.scene, 2).next();
    arrive(f);
    f.loadWorld(f.scene, 4);
    expect(requests(f)).toEqual(expect.arrayContaining(direct()));
  });

  it("gives up on a manifest that fails, and the flight asks for it again", () => {
    const f = fixture(undefined, true);
    const ahead = f.loadAhead(f.scene, 4);
    f.loader.busy = true;
    expect(ahead.next()).toEqual({ done: false, value: false });
    f.loader.busy = false;
    expect(ahead.next()).toEqual({ done: true, value: false });
    f.json.mockClear();
    f.loadWorld(f.scene, 4);
    expect(f.json).toHaveBeenCalledWith(galaxyManifestKey(4), "/art/needle/manifest.json");
    arrive(f);
    expect(f.xml).toHaveBeenCalled();
  });

  it("gives up once a file fails, and the flight asks for what is missing again", () => {
    const f = fixture(undefined, true);
    const ahead = f.loadAhead(f.scene, 4);
    f.loader.busy = true;
    ahead.next();
    arrive(f);
    for (let piece = 0; piece < 5; piece++) {
      ahead.next();
    }
    f.events.emit("loaderror", { key: "any" });
    expect(ahead.next()).toEqual({ done: true, value: false });
    f.xml.mockClear();
    f.json.mockClear();
    f.loadRaster.mockClear();
    f.scene.load.spritesheet.mockClear();
    f.backdrop.mockClear();
    f.loadWorld(f.scene, 4);
    const all = new Set(direct());
    all.delete(`json ${galaxyManifestKey(4)}`);
    expect(new Set(requests(f))).toEqual(all);
    expect(f.events.listenerCount("loaderror")).toBe(0);
  });

  it("queues the rest when the flight begins before the manifest is here", () => {
    const f = fixture(undefined, true);
    f.loader.busy = true;
    f.loadAhead(f.scene, 4).next();
    f.loadWorld(f.scene, 4);
    arrive(f);
    expect(requests(f)).toEqual(direct());
  });

  describe("and never flown", () => {
    const own = needle.assets.find((asset) => galaxyLoadsAtOnce(asset as Asset))!.id;
    /** Needle loaded ahead, with one of its textures and its sky here. */
    const ahead = () => {
      const f = fixture(undefined, true);
      f.loadAhead(f.scene, 4).next();
      arrive(f);
      const pieces = f.loadAhead(f.scene, 4);
      runAll(pieces);
      for (const key of [own, "core", "backdrop-sky-4", "backdrop-sky-2"]) {
        f.textures.add(key);
      }
      f.scene.galaxyBackdrops.set(4, { far: [{ assets: ["cloud"], look: "nebula" }] });
      f.textures.add("cloud");
      f.cache.set("backdrop-4", {});
      return f;
    };

    it("gives up its own textures for another galaxy, and asks for them again later", () => {
      const f = ahead();
      const before = requests(f).length;
      f.loadAhead(f.scene, 2).next();
      expect([...f.textures]).toEqual(["core", "backdrop-sky-2"]);
      expect(f.scene.galaxyBackdrops.has(4)).toBe(false);
      expect(f.cache.has("backdrop-4")).toBe(false);
      const again = f.loadAhead(f.scene, 4);
      runAll(again);
      expect(requests(f).length).toBeGreaterThan(before + 1);
    });

    it("keeps its textures while it stays the choice, and once its flight begins", () => {
      const f = ahead();
      const held = [...f.textures];
      f.loadAhead(f.scene, 4).next();
      expect([...f.textures]).toEqual(held);
      f.loadWorld(f.scene, 4);
      f.loadAhead(f.scene, 2).next();
      expect([...f.textures]).toEqual(held);
    });

    it("keeps a texture that an object of the paused flight uses, and one its hull borrowed", () => {
      const f = ahead();
      f.scene.children.list = [{ list: [{ texture: { key: own } }] }];
      const hull = needle.assets.find(
        ({ archetype, svgSheet }) => archetype === "capital" && svgSheet,
      )!;
      const held = needle.assets.filter(
        (asset) =>
          galaxyLoadsAtOnce(asset as Asset) &&
          asset.archetype === hull.archetype &&
          asset.family === hull.family,
      );
      for (const { id } of held) {
        f.textures.add(id);
      }
      f.scene.model.state.flight.galaxy = 6;
      f.scene.family = GALAXY_FAMILIES.find(({ family }) => family === hull.family);
      f.loadParts(f.scene, "capital");
      f.loadAhead(f.scene, 2).next();
      expect(f.textures.has(own)).toBe(true);
      expect(held.length).toBeGreaterThan(0);
      expect(held.every(({ id }) => f.textures.has(id))).toBe(true);
      expect(f.textures.has("cloud")).toBe(false);
    });

    it("loads a hull that a flight borrows after the release", () => {
      const f = ahead();
      f.loadAhead(f.scene, 2).next();
      f.xml.mockClear();
      f.loadRaster.mockClear();
      f.scene.family = GALAXY_FAMILIES.find(({ family }) => family === "needle");
      f.loadParts(f.scene, "capital");
      const hulls = needle.assets.filter(
        (asset) => galaxyLoadsAtOnce(asset as Asset) && asset.archetype === "capital",
      );
      expect(hulls.length).toBeGreaterThan(0);
      for (const path of new Set(hulls.map(({ path }) => path))) {
        expect(f.xml).toHaveBeenCalledWith(expect.stringContaining(path), path);
      }
    });

    it("asks again for enemy data that failed before the release", () => {
      const f = ahead();
      f.events.emit("loaderror", { key: "any" });
      f.scene.partLoads.add("needle:frigate");
      f.loadAhead(f.scene, 2).next();
      f.json.mockClear();
      f.loadWorld(f.scene, 4);
      const jets = requests(f).filter((request) => request.startsWith("json enemy-jet:"));
      const all = direct().filter((request) => request.startsWith("json enemy-jet:"));
      expect(new Set(jets)).toEqual(new Set(all));
      expect(f.scene.partLoads.size).toBe(0);
    });

    it("keeps the textures a galaxy flown shares, and reads the art again", () => {
      const f = ahead();
      f.scene.galaxyLoads.add(6);
      f.scene.galaxyManifests.set(6, {
        assets: [{ id: own } as Asset],
        links: {},
        sidecars: new Map(),
      });
      f.loadAhead(f.scene, 2).next();
      expect(f.textures.has(own)).toBe(true);
      expect(f.textures.has("cloud")).toBe(false);
      expect(f.readArt).toHaveBeenCalledOnce();
    });
  });
});
