import { expect, it, vi } from "vitest";

import { readTrailArt, trailAtlas } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { SCREEN } from "../data/screen.ts";
import { createEnemy } from "../model/ai/index.ts";
import { GameModel } from "../model/game/index.ts";
import { storyPlacePoint } from "../model/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch } from "../testing/launch.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { drawFeatureTrail } from "./sceneFeatureTrails.ts";
import { passingRockDepth, TRAIL_DEPTH } from "./sceneShared.ts";

vi.mock("phaser", () => ({}));

const art = readTrailArt(publicJson(GALAXY_MANIFESTS.get(1)!.links.seedDrift!))!;

function counter(seed: number) {
  let next = seed;
  return () => (next = (Math.imul(next, 1664525) + 1013904223) >>> 0);
}

function launch(seed: number): GameModel {
  const model = new GameModel(CONTENT, counter(seed), SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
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
    featureTrail: null,
    model,
    reducedMotion: false,
    scale: { zoom: 1 },
    trailArt: new Map([[1, { art, atlas: trailAtlas(art, 2), texture: "seed-drift" }]]),
  } as unknown as Parameters<typeof drawFeatureTrail>[0];
  return { meshes, scene };
}

const growers = (model: GameModel) =>
  storyPlacePoint(model.state.flight!, model.state.progress[1], "growers")!;

function flyToGrowers(model: GameModel): void {
  const { x, y } = growers(model);
  model.state.flight!.player = { x: x + 200, y };
}

it("draws the drift at the growers under every play object, built once", () => {
  const model = launch(5);
  flyToGrowers(model);
  const { meshes, scene } = fixture(model);
  drawFeatureTrail(scene, model.state.flight!);
  const trail = scene.featureTrail!;
  expect(trail.mesh).toMatchObject({
    depth: TRAIL_DEPTH,
    visible: true,
    x: SCREEN.width / 2 - 200,
    y: SCREEN.height / 2 - 100,
  });
  expect(TRAIL_DEPTH).toBeLessThan(passingRockDepth(-1e9));
  const { vertices } = trail.mesh;
  model.state.flight!.player.x += 40;
  drawFeatureTrail(scene, model.state.flight!);
  expect(scene.featureTrail).toBe(trail);
  expect(trail.mesh.vertices).toBe(vertices);
  expect(meshes).toHaveLength(1);
});

it("holds still with reduced motion", () => {
  const model = launch(5);
  flyToGrowers(model);
  const { scene } = fixture(model);
  const drawn = (time: number) => {
    model.state.flight!.time = time;
    drawFeatureTrail(scene, model.state.flight!);
    return [...scene.featureTrail!.mesh.vertices];
  };
  expect(drawn(100)).not.toEqual(drawn(110));
  scene.reducedMotion = true;
  expect(drawn(100)).toEqual(drawn(110));
});

it("keeps the drift's place after Continue and saves nothing for it", () => {
  const model = launch(5);
  const { scene } = fixture(model);
  const before = JSON.stringify(model.save());
  drawFeatureTrail(scene, model.state.flight!);
  expect(JSON.stringify(model.save())).toBe(before);
  const again = relaunch(CONTENT, model.save());
  const resumed = fixture(again).scene;
  drawFeatureTrail(resumed, again.state.flight!);
  expect(resumed.featureTrail!.place).toEqual(scene.featureTrail!.place);
  expect(resumed.featureTrail!.parts.map(({ origin }) => origin)).toEqual(
    scene.featureTrail!.parts.map(({ origin }) => origin),
  );
});

it("leaves flight and combat exactly as they are without it", () => {
  const fly = (drawn: boolean) => {
    const model = launch(5);
    flyToGrowers(model);
    const { scene } = fixture(model);
    const flight = model.state.flight!;
    const definition = enemyActorDefinition(1, "fighter", "test:fighter", 1);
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
    for (let step = 0; step < 900; step++) {
      const angle = step / 90;
      model.step(1 / 60, {
        aim: { x: Math.cos(angle), y: Math.sin(angle) },
        fire: step % 3 > 0,
        move: { x: Math.cos(angle / 2), y: Math.sin(angle / 2) },
        use: false,
      });
      shots = Math.max(shots, flight.shots.length);
      if (drawn) {
        drawFeatureTrail(scene, model.state.flight!);
      }
    }
    if (drawn) {
      expect(scene.featureTrail!.mesh.visible).toBe(true);
    }
    expect(shots).toBeGreaterThan(0);
    expect(flight.sinceDamage).toBeLessThan(flight.time);
    return JSON.stringify([model.save(), model.state.flight]);
  };
  expect(fly(true)).toBe(fly(false));
});
