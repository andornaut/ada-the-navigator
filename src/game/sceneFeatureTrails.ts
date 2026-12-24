// Drawing the scenery that leads Ada to a story place (gameplay/rules.md "Features at story
// places"): one mesh on the field, under every play object.
import type { GameObjects } from "phaser";

import {
  fillTrailPart,
  type TrailArt,
  type TrailAtlas,
  type TrailPart,
  trailParts,
} from "../art/index.ts";
import { TRAIL_PLACES, TRAIL_RULES } from "../data/featureTrails.ts";
import { HIT_SHAKE } from "../data/layout.ts";
import { SCREEN } from "../data/screen.ts";
import { type FlightState, storyPlacePoint, trailLayout } from "../model/index.ts";
import { flightWorldContext, worldCoordinate } from "../model/world/index.ts";
import type { GameScene } from "./scene.ts";
import { TRAIL_DEPTH } from "./sceneShared.ts";

/** A galaxy's trail data with its texture's layout and key. */
export interface LoadedTrail {
  readonly art: TrailArt;
  readonly atlas: TrailAtlas;
  readonly texture: string;
}

/** The trail built for one galaxy's seed and place, and the mesh that draws the part in view. */
export interface FeatureTrail {
  readonly loaded: LoadedTrail;
  readonly mesh: GameObjects.Mesh2D;
  readonly parts: readonly TrailPart[];
  readonly place: { readonly x: number; readonly y: number };
  readonly seed: number;
}

type TrailContext = Pick<
  GameScene,
  "add" | "cameras" | "featureTrail" | "model" | "reducedMotion" | "scale" | "trailArt"
>;

const view = { bottom: 0, left: 0, right: 0, top: 0 };

function buildTrail(
  scene: TrailContext,
  id: string,
  loaded: LoadedTrail,
  place: { readonly x: number; readonly y: number },
  seed: number,
): FeatureTrail {
  scene.featureTrail?.mesh.destroy();
  const at = { x: place.x, y: place.y };
  const layout = trailLayout(TRAIL_RULES, seed, id, at);
  const mesh = scene.add
    .mesh2d(0, 0, loaded.texture, [], [])
    .setDepth(TRAIL_DEPTH)
    .setUseOrderedIndices(true)
    .setVertexRoundMode("off")
    .setVisible(false);
  const parts = trailParts(loaded.art, loaded.atlas, layout, at, TRAIL_RULES);
  return { loaded, mesh, parts, place: at, seed };
}

/**
 * Draws the part of the galaxy's trail or its lookalikes in view, which lie too far apart for two
 * to show at once. The geometry is built when the trail's seed or place changes; other frames
 * allocate nothing.
 */
export function drawFeatureTrail(scene: TrailContext, flight: FlightState): void {
  const id = TRAIL_PLACES[flight.galaxy];
  const loaded = scene.trailArt.get(flight.galaxy);
  const place =
    id && loaded
      ? storyPlacePoint(flight, scene.model.state.progress[flight.galaxy], id)
      : undefined;
  if (!id || !loaded || !place) {
    return;
  }
  let trail = scene.featureTrail;
  if (
    !trail ||
    trail.loaded !== loaded ||
    trail.seed !== flight.seed ||
    trail.place.x !== place.x ||
    trail.place.y !== place.y
  ) {
    trail = buildTrail(scene, id, loaded, place, flight.seed);
    scene.featureTrail = trail;
  }
  // What the camera shows, grown past a hit shake's reach, as the dust specks take it.
  const camera = scene.cameras.main;
  const margin = HIT_SHAKE.offset / (camera.zoom * scene.scale.zoom);
  const { player } = flight;
  const world = flightWorldContext(flight);
  for (const part of trail.parts) {
    const x = worldCoordinate(world, player.x, part.origin.x) - player.x;
    const y = worldCoordinate(world, player.y, part.origin.y) - player.y;
    // The scene's projection, applied inline so a frame allocates no points.
    const sx = SCREEN.width / 2 + x - y;
    const sy = SCREEN.height / 2 + (x + y) / 2;
    view.left = camera.scrollX - margin - sx;
    view.right = view.left + camera.width / camera.zoom + 2 * margin;
    view.top = camera.scrollY - margin - sy;
    view.bottom = view.top + camera.height / camera.zoom + 2 * margin;
    if (
      view.left > part.reach * Math.SQRT2 ||
      view.right < -part.reach * Math.SQRT2 ||
      view.top > part.reach * Math.SQRT1_2 ||
      view.bottom < -part.reach * Math.SQRT1_2
    ) {
      continue;
    }
    fillTrailPart(part, scene.reducedMotion ? 0 : flight.time, view);
    if (part.quads > 0) {
      // Phaser only reads these by index; its types name plain arrays.
      trail.mesh.vertices = part.vertices as unknown as number[];
      trail.mesh.indicesOrdered = part.indices as unknown as number[];
      trail.mesh.setPosition(sx, sy).setVisible(true);
      return;
    }
  }
}
