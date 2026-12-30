// Drawing the scenery round Cartwheel's ore fields (art/cartwheel-props.md "Dressing rocks", "Ore
// dust"): opaque rocks and specks fixed in the world, which nothing hits, targets or saves.
import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { type GameObjects, TintModes } from "phaser";

import {
  backdropTint,
  dressField,
  type DressingRock,
  type DustFrame,
  type DustPart,
  dustPart,
  dustTexture,
  type FeatureView,
  inView,
  ORE_FIELD_DEPTH,
  type OreDustArt,
  readOreDust,
} from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import { ORE_FIELD_DRESSING } from "../data/oreFieldLayouts.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import {
  drawnOreFields,
  oreFieldHasRock,
  oreFieldMinedOut,
} from "../model/cartwheel/fields/index.ts";
import type { FlightState, OreField } from "../model/index.ts";
import { flightWorldContext, worldCoordinate, worldDistance } from "../model/world/index.ts";
import type { GameScene } from "./scene.ts";
import { filterTexture, rockTexture } from "./sceneAssets.ts";
import { viewAbout } from "./sceneFeatureTrails.ts";

/** The loader's key for the dust's data file, and its texture's. */
const DUST_KEY = "ore-dust";
/** World units Ada flies between searches for the fields near her. */
const SEARCH_STEP = 400;
/** World units past a field's scenery that its tallest rock reaches on screen. */
const ROCK_REACH = 200;

/** A scenery rock and the images that draw it, made once its texture loads. */
interface SceneryRock {
  images: readonly GameObjects.Image[];
  readonly rock: DressingRock;
}

interface FieldScenery {
  /** The flight time its last rock was destroyed; -Infinity when it had none as it came near. */
  cleared: number | undefined;
  dust: { readonly mesh: GameObjects.Mesh2D; readonly part: DustPart } | undefined;
  readonly field: OreField;
  /** Whether a rock of it stood when it was last drawn. */
  hadRock: boolean;
  readonly rocks: readonly SceneryRock[];
}

/** The scenery of the fields near Ada, and where they were last searched for. */
export interface OreFieldScenery {
  readonly at: Vec;
  dust: OreDustArt | undefined;
  readonly fields: Map<string, FieldScenery>;
  /** The flight searched; its arrivals bar fields from places near them. */
  flight: FlightState | null;
  arrivals: number;
  radius: number;
}

export const newOreFieldScenery = (): OreFieldScenery => ({
  arrivals: 0,
  at: { x: 0, y: 0 },
  dust: undefined,
  fields: new Map(),
  flight: null,
  radius: 0,
});

type OreFieldContext = Parameters<typeof rockTexture>[0] &
  Pick<
    GameScene,
    | "add"
    | "asteroidArt"
    | "backdropRules"
    | "cache"
    | "cameras"
    | "galaxyBackdrops"
    | "oreFields"
    | "reducedMotion"
    | "scale"
    | "textures"
  >;

const view: { -readonly [Side in keyof FeatureView]: FeatureView[Side] } = {
  bottom: 0,
  left: 0,
  right: 0,
  top: 0,
};
const frame: DustFrame = { bottom: 0, clearing: -1, left: 0, right: 0, seconds: 0, top: 0 };

/** Hides every field's scenery, for a frame that may not draw it. */
export function hideOreFields({ oreFields }: Pick<GameScene, "oreFields">): void {
  for (const { dust, rocks } of oreFields.fields.values()) {
    dust?.mesh.setVisible(false);
    for (const { images } of rocks) {
      for (const image of images) {
        image.setVisible(false);
      }
    }
  }
}

function release({ dust, rocks }: FieldScenery): void {
  dust?.mesh.destroy();
  for (const { images } of rocks) {
    for (const image of images) {
      image.destroy();
    }
  }
}

function releaseAll({ fields }: OreFieldScenery): void {
  for (const scenery of fields.values()) {
    release(scenery);
  }
  fields.clear();
}

function dressed(scene: OreFieldContext, field: OreField, flight: FlightState): FieldScenery {
  const seed = flight.layoutSeed ?? flight.seed;
  const rocks = dressField(scene.asteroidArt, ORE_FIELD_DRESSING, seed, field.id);
  return {
    cleared: undefined,
    dust: undefined,
    field,
    hadRock: false,
    rocks: rocks.map((rock) => ({ images: [], rock })),
  };
}

/** Keeps the scenery of the fields that can come into view before Ada has flown a search step. */
function search(scene: OreFieldContext, flight: FlightState): void {
  const { oreFields } = scene;
  // The world distance from Ada to the farthest corner of the view.
  viewAbout(scene, SCREEN.width / 2, SCREEN.height / 2, view);
  const across = Math.max(-view.left, view.right);
  const down = Math.max(-view.top, view.bottom);
  const radius =
    Math.hypot(across, 2 * down) * Math.SQRT1_2 +
    ORE_FIELD_DRESSING.radius +
    ROCK_REACH +
    SEARCH_STEP;
  const arrivals = flight.arrivals?.length ?? 0;
  if (oreFields.flight !== flight) {
    releaseAll(oreFields);
  } else if (
    oreFields.arrivals === arrivals &&
    oreFields.radius >= radius &&
    worldDistance(flightWorldContext(flight), oreFields.at, flight.player) < SEARCH_STEP
  ) {
    return;
  }
  Object.assign(oreFields, { arrivals, flight, radius });
  Object.assign(oreFields.at, { x: flight.player.x, y: flight.player.y });
  const near = new Map(drawnOreFields(flight, radius).map((field) => [field.id, field]));
  for (const [id, scenery] of oreFields.fields) {
    if (!near.has(id)) {
      release(scenery);
      oreFields.fields.delete(id);
    }
  }
  for (const [id, field] of near) {
    if (!oreFields.fields.has(id)) {
      oreFields.fields.set(id, dressed(scene, field, flight));
    }
  }
}

/**
 * A rock's images, muted as the backdrop rocks are: a silhouette in the field's background under
 * the tinted sprite, so that it stays opaque.
 */
function rockImages(
  scene: OreFieldContext,
  flight: FlightState,
  index: number,
  { height, sprite, width }: DressingRock,
): GameObjects.Image[] {
  const image = (tint: number) =>
    scene.add
      .image(0, 0, sprite.file)
      .setDepth(ORE_FIELD_DEPTH.rocks + index * 1e-5)
      .setOrigin(sprite.pivot.x, sprite.pivot.y)
      .setDisplaySize(width, height)
      .setTint(tint);
  const { background } = scene.galaxyBackdrops.get(flight.galaxy)!;
  const { backdropLit } = backdropTint(scene.asteroidArt, flight.galaxy);
  return [
    image(hexColour(background)).setTintMode(TintModes.FILL),
    image(hexColour(backdropLit)).setAlpha(scene.backdropRules!.rocks.value),
  ];
}

function drawRocks(
  scene: OreFieldContext,
  { rocks }: FieldScenery,
  flight: FlightState,
  sx: number,
  sy: number,
): void {
  for (let index = 0; index < rocks.length; index++) {
    const scenery = rocks[index]!;
    const { bottom, left, right, top } = scenery.rock.box;
    if (!inView(bottom, view, left, right, top) || !rockTexture(scene, scenery.rock.sprite.file)) {
      continue;
    }
    if (!scenery.images.length) {
      scenery.images = rockImages(scene, flight, index, scenery.rock);
    }
    for (const image of scenery.images) {
      image.setPosition(sx + scenery.rock.x, sy + scenery.rock.y).setVisible(true);
    }
  }
}

/** Follows the field's rocks: its dust clears from the moment the last one goes. */
function followRocks(flight: FlightState, scenery: FieldScenery): void {
  if (oreFieldHasRock(flight, scenery.field.id)) {
    scenery.hadRock = true;
    scenery.cleared = undefined;
  } else if (!oreFieldMinedOut(CONTENT, flight, scenery.field)) {
    // Its ground has yet to load its rocks.
    scenery.hadRock = false;
    scenery.cleared = undefined;
  } else if (scenery.cleared === undefined) {
    scenery.cleared = scenery.hadRock ? flight.time : -Infinity;
  }
}

/** The dust as Art's file gives it, with its texture painted when it first draws. */
function dustArt(scene: OreFieldContext): OreDustArt | undefined {
  const { oreFields } = scene;
  if (!oreFields.dust && scene.cache.json.exists(DUST_KEY)) {
    oreFields.dust = readOreDust(scene.cache.json.get(DUST_KEY));
  }
  if (oreFields.dust && !scene.textures.exists(DUST_KEY)) {
    const { height, paint, width } = dustTexture(oreFields.dust);
    const texture = scene.textures.createCanvas(DUST_KEY, width, height);
    if (!texture) {
      return undefined;
    }
    paint(texture.getContext());
    texture.refresh();
    filterTexture(scene, DUST_KEY, "nearest");
  }
  return oreFields.dust;
}

function drawDust(
  scene: OreFieldContext,
  scenery: FieldScenery,
  flight: FlightState,
  sx: number,
  sy: number,
): void {
  const art = dustArt(scene);
  followRocks(flight, scenery);
  const clearing = scenery.cleared === undefined ? -1 : flight.time - scenery.cleared;
  if (!art || clearing >= art.clearSeconds) {
    return;
  }
  const across = art.radius * Math.SQRT2;
  if (!inView(across / 2, view, -across, across, -across / 2)) {
    return;
  }
  scenery.dust ??= {
    mesh: scene.add
      .mesh2d(0, 0, DUST_KEY, [], [])
      .setDepth(ORE_FIELD_DEPTH.dust)
      .setUseOrderedIndices(true)
      .setVertexRoundMode("off"),
    part: dustPart(art, scenery.field.turn),
  };
  const { mesh, part } = scenery.dust;
  frame.bottom = view.bottom;
  frame.left = view.left;
  frame.right = view.right;
  frame.top = view.top;
  frame.clearing = clearing;
  frame.seconds = scene.reducedMotion ? null : flight.time;
  part.fill(frame);
  if (part.quads > 0) {
    // Phaser only reads these by index; its types name plain arrays.
    mesh.vertices = part.vertices as unknown as number[];
    mesh.indicesOrdered = part.indices as unknown as number[];
    mesh.setPosition(sx, sy).setVisible(true);
  }
}

/**
 * Draws the scenery in view of the ore fields near Ada. A field's rocks are placed and its dust
 * built once, as it comes near; other frames move them and repaint the specks whose glint changed.
 */
export function drawOreFields(scene: OreFieldContext, flight: FlightState): void {
  if (!ORE_FIELDS.galaxies.includes(flight.galaxy)) {
    releaseAll(scene.oreFields);
    return;
  }
  if (!scene.backdropRules || !scene.galaxyBackdrops.has(flight.galaxy)) {
    return;
  }
  search(scene, flight);
  const world = flightWorldContext(flight);
  const { player } = flight;
  for (const scenery of scene.oreFields.fields.values()) {
    const { field } = scenery;
    const x = worldCoordinate(world, player.x, field.x) - player.x;
    const y = worldCoordinate(world, player.y, field.y) - player.y;
    // The scene's projection, applied inline so a frame allocates no points.
    const sx = SCREEN.width / 2 + x - y;
    const sy = SCREEN.height / 2 + (x + y) / 2;
    viewAbout(scene, sx, sy, view);
    drawRocks(scene, scenery, flight, sx, sy);
    drawDust(scene, scenery, flight, sx, sy);
  }
}
