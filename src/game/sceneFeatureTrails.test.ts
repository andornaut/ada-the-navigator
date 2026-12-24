import { readFileSync } from "node:fs";

import { expect, it, vi } from "vitest";

import {
  featureSprite,
  readHullScrap,
  readSeedDrift,
  readSmoke,
  readSpentRocks,
  vectorSheet,
} from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { SCREEN } from "../data/screen.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { createEnemy } from "../model/ai/index.ts";
import { GameModel } from "../model/game/index.ts";
import { storyPlacePoint } from "../model/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { readStory, relaunch } from "../testing/launch.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { drawFeatureTrails } from "./sceneFeatureTrails.ts";
import { passingRockDepth, TRAIL_DEPTH } from "./sceneShared.ts";

vi.mock("phaser", () => ({}));

const DRIFT = readSeedDrift(2, publicJson(GALAXY_MANIFESTS.get(1)!.links.seedDrift!))!;
const SMOKE = readSmoke(publicJson(GALAXY_MANIFESTS.get(6)!.links.smoke!))!;
/** A galaxy's feature sprites and the sheet that holds them. */
function sheetSprites(galaxy: GalaxyNumber) {
  const assets = GALAXY_MANIFESTS.get(galaxy)!.assets.filter(featureSprite);
  const file = new URL(`../../public${assets[0]!.path}`, import.meta.url);
  return [assets, vectorSheet(readFileSync(file, "utf8"))] as const;
}
const ROCKS = readSpentRocks(
  ...sheetSprites(2),
  publicJson(GALAXY_MANIFESTS.get(2)!.links.spentRocks!),
)!;
const SCRAP = readHullScrap(...sheetSprites(1))!;
/** Each feature: its galaxy and the place it is flown to here. */
const FEATURES = [
  [1, "growers", "seedDrift"],
  [1, "salvagers", "scrap"],
  [2, "hub", "spentRocks"],
  [6, "phantomSettlement1", "smoke"],
] as const;
type FeatureGalaxy = (typeof FEATURES)[number][0];
type Feature = (typeof FEATURES)[number][2];

function counter(seed: number) {
  let next = seed;
  return () => (next = (Math.imul(next, 1664525) + 1013904223) >>> 0);
}

function launch(galaxy: FeatureGalaxy): GameModel {
  const model = new GameModel(CONTENT, counter(5), SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  return model;
}

function fixture(model: GameModel) {
  const meshes: { destroyed: boolean; visible: boolean }[] = [];
  const scene = {
    add: {
      mesh2d: () => {
        const mesh = {
          depth: 0,
          destroy: () => (mesh.destroyed = true),
          destroyed: false,
          indicesOrdered: [] as number[],
          setDepth: (depth: number) => ((mesh.depth = depth), mesh),
          setPosition: (x: number, y: number) => ((mesh.x = x), (mesh.y = y), mesh),
          setUseOrderedIndices: () => mesh,
          setVertexRoundMode: () => mesh,
          setVisible: (visible: boolean) => ((mesh.visible = visible), mesh),
          vertices: [] as number[],
          visible: false,
          x: 0,
          y: 0,
        };
        meshes.push(mesh);
        return mesh;
      },
    },
    cameras: {
      main: { height: SCREEN.height, scrollX: 0, scrollY: 0, width: SCREEN.width, zoom: 1 },
    },
    featureTrails: new Map(),
    model,
    reducedMotion: false,
    scale: { zoom: 1 },
    trailArt: new Map([
      ["seedDrift", { art: DRIFT, texture: "seed-drift" }],
      ["scrap", { art: SCRAP, texture: "scrap" }],
      ["spentRocks", { art: ROCKS, texture: "spent-rocks" }],
      ["smoke", { art: SMOKE, texture: "smoke" }],
    ]),
  } as unknown as Parameters<typeof drawFeatureTrails>[0];
  return { meshes, scene };
}

/** The feature as `scene` last drew it. */
const drawnOf = (name: Feature, scene: ReturnType<typeof fixture>["scene"]) =>
  scene.featureTrails.get(name)!;

/** Draws until every part of the galaxy's features is built. */
function drawWhole(scene: ReturnType<typeof fixture>["scene"], model: GameModel): void {
  do {
    drawFeatureTrails(scene, model.state.flight!);
  } while ([...scene.featureTrails.values()].some(({ planned }) => planned.length > 0));
}

function flyTo(model: GameModel, id: string): void {
  const flight = model.state.flight!;
  const { x, y } = storyPlacePoint(flight, model.state.progress[flight.galaxy], id)!;
  flight.player = { x: x + 200, y };
}

it("draws the drift at the growers under every play object, built once", () => {
  const model = launch(1);
  flyTo(model, "growers");
  const { meshes, scene } = fixture(model);
  drawFeatureTrails(scene, model.state.flight!);
  const trail = drawnOf("seedDrift", scene);
  expect(trail.mesh).toMatchObject({
    depth: TRAIL_DEPTH,
    visible: true,
    x: SCREEN.width / 2 - 200,
    y: SCREEN.height / 2 - 100,
  });
  expect(TRAIL_DEPTH).toBeLessThan(passingRockDepth(-1e9));
  const { vertices } = trail.mesh;
  model.state.flight!.player.x += 40;
  drawFeatureTrails(scene, model.state.flight!);
  expect(drawnOf("seedDrift", scene)).toBe(trail);
  expect(trail.mesh.vertices).toBe(vertices);
  expect(meshes).toHaveLength(2);
});

it("builds one part a frame, the one Ada is at first", () => {
  const model = launch(6);
  flyTo(model, "phantomSettlement2");
  const { scene } = fixture(model);
  drawFeatureTrails(scene, model.state.flight!);
  const trail = drawnOf("smoke", scene);
  expect(trail.parts.map(({ id }) => id)).toEqual(["phantomSettlement2"]);
  expect(trail.mesh.visible).toBe(true);
  drawFeatureTrails(scene, model.state.flight!);
  expect(trail.parts).toHaveLength(2);
});

it("holds still with reduced motion", () => {
  const model = launch(1);
  flyTo(model, "growers");
  const { scene } = fixture(model);
  const drawn = (time: number) => {
    model.state.flight!.time = time;
    drawFeatureTrails(scene, model.state.flight!);
    return [...drawnOf("seedDrift", scene).mesh.vertices];
  };
  expect(drawn(100)).not.toEqual(drawn(110));
  scene.reducedMotion = true;
  expect(drawn(100)).toEqual(drawn(110));
});

it.each(FEATURES)(
  "keeps galaxy %i's feature at %s after Continue and saves nothing",
  (galaxy, _, name) => {
    const model = launch(galaxy);
    const { scene } = fixture(model);
    const before = JSON.stringify(model.save());
    drawWhole(scene, model);
    expect(JSON.stringify(model.save())).toBe(before);
    const again = relaunch(CONTENT, model.save());
    const resumed = fixture(again).scene;
    drawWhole(resumed, again);
    expect(drawnOf(name, resumed).places).toEqual(drawnOf(name, scene).places);
    expect(drawnOf(name, resumed).parts.map(({ origin }) => origin)).toEqual(
      drawnOf(name, scene).parts.map(({ origin }) => origin),
    );
  },
);

it.each(FEATURES)(
  "keeps galaxy %i's feature at %s after a return to Earth and a jump",
  (galaxy, id, name) => {
    const model = launch(galaxy);
    const { scene } = fixture(model);
    /** The feature a fresh scene builds, and the one the flying scene keeps, at the place itself. */
    const seen = () => {
      flyTo(model, id);
      const fresh = fixture(model).scene;
      for (const each of [fresh, scene]) {
        drawWhole(each, model);
      }
      const shapes = [fresh, scene].map((each) =>
        drawnOf(name, each).parts.map(({ origin, vertices }) => [
          origin.x,
          origin.y,
          vertices.length,
        ]),
      );
      expect(shapes[1]).toEqual(shapes[0]);
      const { x, y } = drawnOf(name, scene).mesh;
      return { shape: shapes[0], x, y };
    };
    const jumpTo = (to: GalaxyNumber) => {
      model.viewGalaxy(ROUTE_POSITION[to]);
      expect(model.jump()).toBe(true);
      model.state.dialogue = null;
      expect(model.state.flight!.galaxy).toBe(to);
    };
    const before = seen();
    let flight = model.state.flight;
    // Jump away in flight and back.
    for (const to of [4, galaxy] as const) {
      expect(model.openGalaxyMap()).toBe(true);
      jumpTo(to);
    }
    expect(model.state.flight).not.toBe(flight);
    expect(seen()).toEqual(before);
    flight = model.state.flight;
    // Earth, then back.
    expect(model.openGalaxyMap()).toBe(true);
    model.leaveCockpit();
    expect(model.state.flight).toBeNull();
    readStory(model);
    jumpTo(galaxy);
    expect(model.state.flight).not.toBe(flight);
    expect(seen()).toEqual(before);
  },
);

it("thins a settlement's smoke over 3 seconds once its blockade breaks, and keeps it thin", () => {
  const model = launch(6);
  flyTo(model, "phantomSettlement1");
  const { scene } = fixture(model);
  const flight = model.state.flight!;
  const quads = (at: number) => {
    flight.time = at;
    drawFeatureTrails(scene, model.state.flight!);
    return drawnOf("smoke", scene).parts[0]!.quads;
  };
  const whole = quads(20);
  model.state.progress[6].phantom!.broken.push("phantomSettlement1");
  expect(quads(21)).toBe(whole);
  const part = quads(22.5);
  const thin = quads(24);
  expect(part).toBeLessThan(whole);
  expect(thin).toBeLessThan(part);
  expect(quads(60)).toBe(thin);
  // A new flight, whose clock starts over, and a fresh scene show it thin at once.
  expect(quads(0)).toBe(thin);
  const again = relaunch(CONTENT, model.save());
  flyTo(again, "phantomSettlement1");
  const resumed = fixture(again).scene;
  drawFeatureTrails(resumed, again.state.flight!);
  expect(drawnOf("smoke", resumed).parts[0]!.quads).toBe(thin);
});

it.each(FEATURES)(
  "leaves galaxy %i's flight and combat at %s as they are without it",
  (galaxy, id, name) => {
    const fly = (drawn: boolean) => {
      const model = launch(galaxy);
      flyTo(model, id);
      const { scene } = fixture(model);
      const flight = model.state.flight!;
      const definition = enemyActorDefinition(galaxy, "fighter", "test:fighter", 1);
      const at = { x: flight.player.x + 150, y: flight.player.y };
      const actor = {
        archetype: "fighter" as const,
        id: "test:fighter",
        packId: null,
        phase: 0,
        weaponLevel: 1 as const,
      };
      const enemy = createEnemy(definition, actor, at);
      enemy.engaged = true;
      flight.objects.push({
        ...at,
        enemy,
        hp: enemy.hp,
        id: actor.id,
        kind: "enemy",
        persistent: false,
        radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
      });
      let shots = 0;
      let steps = 0;
      // The first hit on Ada comes later in galaxy 1 than in the others.
      const most = galaxy === 1 ? 420 : 300;
      for (let step = 0; step < most && model.state.flight; step++) {
        const angle = step / 90;
        model.step(1 / 60, {
          aim: { x: Math.cos(angle), y: Math.sin(angle) },
          fire: step % 3 > 0,
          move: { x: Math.cos(angle / 2), y: Math.sin(angle / 2) },
          use: false,
        });
        shots = Math.max(shots, flight.shots.length);
        if (drawn && model.state.flight) {
          drawFeatureTrails(scene, model.state.flight);
        }
        steps = step;
      }
      if (drawn) {
        expect(drawnOf(name, scene).mesh.visible).toBe(true);
      }
      expect(steps).toBeGreaterThan(120);
      expect(shots).toBeGreaterThan(0);
      expect(flight.sinceDamage).toBeLessThan(flight.time);
      return JSON.stringify([steps, model.save(), flight]);
    };
    expect(fly(true)).toBe(fly(false));
  },
);
