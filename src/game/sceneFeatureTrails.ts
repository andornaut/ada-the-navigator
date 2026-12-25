// Drawing the scenery that leads Ada to a story place (gameplay/rules.md "Features at story
// places"): one mesh on the field, under every play object.
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";
import type { GameObjects } from "phaser";

import type { FeatureArt, FeatureFrame, FeaturePart, PartPlan, ScatterArt } from "../art/index.ts";
import { type FeatureName, GALAXY_FEATURES, TRAIL_RULES } from "../data/featureTrails.ts";
import { HIT_SHAKE } from "../data/layout.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { type FlightState, placeFreed, storyPlacePoint, trailLayout } from "../model/index.ts";
import { flightWorldContext, worldCoordinate, worldDistance } from "../model/world/index.ts";
import type { GameScene } from "./scene.ts";
import { TRAIL_DEPTH } from "./sceneShared.ts";

/** A feature with its texture's key. */
export interface LoadedTrail {
  readonly art: FeatureArt | ScatterArt;
  readonly texture: string;
}

/** A feature built for one galaxy's seed and places, and the mesh that draws the part in view. */
export interface FeatureTrail {
  /** The flight time each freed place's danger ended; before the trail was built, -Infinity. */
  readonly freed: Map<string, number>;
  readonly loaded: LoadedTrail;
  readonly mesh: GameObjects.Mesh2D;
  readonly parts: FeaturePart[];
  readonly places: readonly Vec[];
  /** The parts still to build, the one that stood nearest Ada last. */
  readonly planned: PartPlan[];
  readonly seed: number;
}

type TrailContext = Pick<
  GameScene,
  "add" | "arrival" | "cameras" | "featureTrails" | "model" | "reducedMotion" | "scale" | "trailArt"
>;

/** How long a frame under a jump's cover builds a part for, in ms. */
const BUILD_MS = 8;

const frame: FeatureFrame = { bottom: 0, cleared: 0, left: 0, right: 0, seconds: 0, top: 0 };

function buildTrail(
  scene: TrailContext,
  ids: readonly string[],
  loaded: LoadedTrail,
  points: readonly Vec[],
  flight: FlightState,
): FeatureTrail {
  const { art } = loaded;
  const places = points.map(({ x, y }) => ({ x, y }));
  const placed = ids.map((id, index) => ({ id, place: places[index]! }));
  const mesh = scene.add
    .mesh2d(0, 0, loaded.texture, [], [])
    .setDepth(TRAIL_DEPTH)
    .setUseOrderedIndices(true)
    .setVertexRoundMode("off")
    .setVisible(false);
  const { player, seed } = flight;
  const world = flightWorldContext(flight);
  const away = ({ origin }: PartPlan) => worldDistance(world, player, origin);
  const plans: PartPlan[] =
    "scatter" in art
      ? placed.map((place) => ({ build: () => art.scatter(seed, place), origin: place.place }))
      : art.parts(trailLayout(TRAIL_RULES, seed, placed), TRAIL_RULES);
  return {
    freed: new Map(),
    loaded,
    mesh,
    parts: [],
    places,
    planned: plans.sort((a, b) => away(b) - away(a)),
    seed,
  };
}

/** How far a part's place has cleared since Ada freed it, from 0 to 1. */
function clearedShare(flight: FlightState, id: string | undefined, trail: FeatureTrail): number {
  const since = id === undefined ? undefined : trail.freed.get(id);
  const { art } = trail.loaded;
  const clearSeconds = "scatter" in art ? undefined : art.clearSeconds;
  return since === undefined || clearSeconds === undefined
    ? 0
    : clamp01((flight.time - since) / clearSeconds);
}

/** A feature as its places stand now, or null before it has loaded and each has a position. */
function currentTrail(
  scene: TrailContext,
  flight: FlightState,
  ids: readonly string[],
  name: FeatureName,
): FeatureTrail | null {
  const loaded = scene.trailArt.get(name);
  if (!loaded) {
    return null;
  }
  const progress = scene.model.state.progress[flight.galaxy];
  let trail = scene.featureTrails.get(name);
  let built = trail?.loaded === loaded && trail.seed === flight.seed;
  for (let index = 0; index < ids.length; index++) {
    const place = storyPlacePoint(flight, progress, ids[index]!);
    if (!place) {
      return null;
    }
    const known = trail?.places[index];
    built &&= known?.x === place.x && known.y === place.y;
  }
  if (!trail || !built) {
    const points = ids.map((id) => storyPlacePoint(flight, progress, id)!);
    trail?.mesh.destroy();
    trail = buildTrail(scene, ids, loaded, points, flight);
    scene.featureTrails.set(name, trail);
  }
  for (const id of ids) {
    const since = trail.freed.get(id);
    if (!placeFreed(progress, id)) {
      trail.freed.delete(id);
    } else if (since === undefined || since > flight.time) {
      // A place freed before this flight, whose clock starts over, has long been clear.
      trail.freed.set(id, built && since === undefined ? flight.time : -Infinity);
    }
  }
  return trail;
}

/**
 * Draws the part of each of the galaxy's features in view: one feature's parts lie too far apart for
 * two to show at once. When the seed or a place changes the parts are built one a frame, the nearest
 * first; other frames allocate nothing. Under a jump's cover, laying them out takes a frame too, and
 * a part that takes long is built over several.
 */
export function drawFeatureTrails(scene: TrailContext, flight: FlightState): void {
  for (const { name, places } of GALAXY_FEATURES[flight.galaxy] ?? []) {
    if (scene.trailArt.has(name) && !scene.featureTrails.has(name) && !scene.arrival.makes()) {
      continue;
    }
    const trail = currentTrail(scene, flight, places, name);
    if (trail) {
      const next = trail.planned.at(-1);
      const part = next && scene.arrival.makes() && next.build(scene.arrival.spends(BUILD_MS));
      if (part) {
        trail.planned.pop();
        trail.parts.push(part);
      }
      drawTrail(scene, flight, trail);
    }
  }
}

function drawTrail(scene: TrailContext, flight: FlightState, trail: FeatureTrail): void {
  // What the camera shows, grown past a hit shake's reach, as the dust specks take it.
  const camera = scene.cameras.main;
  const margin = HIT_SHAKE.offset / (camera.zoom * scene.scale.zoom);
  const { player } = flight;
  const world = flightWorldContext(flight);
  frame.seconds = scene.reducedMotion ? 0 : flight.time;
  for (const part of trail.parts) {
    const x = worldCoordinate(world, player.x, part.origin.x) - player.x;
    const y = worldCoordinate(world, player.y, part.origin.y) - player.y;
    // The scene's projection, applied inline so a frame allocates no points.
    const sx = SCREEN.width / 2 + x - y;
    const sy = SCREEN.height / 2 + (x + y) / 2;
    frame.left = camera.scrollX - margin - sx;
    frame.right = frame.left + camera.width / camera.zoom + 2 * margin;
    frame.top = camera.scrollY - margin - sy;
    frame.bottom = frame.top + camera.height / camera.zoom + 2 * margin;
    if (
      frame.left > part.reach * Math.SQRT2 ||
      frame.right < -part.reach * Math.SQRT2 ||
      frame.top > part.reach * Math.SQRT1_2 ||
      frame.bottom < -part.reach * Math.SQRT1_2
    ) {
      continue;
    }
    frame.cleared = clearedShare(flight, part.id, trail);
    part.fill(frame);
    if (part.quads > 0) {
      // Phaser only reads these by index; its types name plain arrays.
      trail.mesh.vertices = part.vertices as unknown as number[];
      trail.mesh.indicesOrdered = part.indices as unknown as number[];
      trail.mesh.setPosition(sx, sy).setVisible(true);
      return;
    }
  }
}
