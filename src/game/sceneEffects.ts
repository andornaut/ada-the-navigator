// Stardust zips and rock breaks.
// Functions over the scene's EffectsContext.
import { type GameObjects, Math as PhaserMath, type Scene } from "phaser";

import {
  drawnRockId,
  heavyDefeatSections,
  KEYLINE_ALPHA,
  keylineOffsets,
  LIGHT_FIELD,
  playDepth,
  QUEST_CONSTELLATION,
  questConstellation,
  reducedAt,
  rockArt,
  thresholdSilhouette,
  zipAt,
} from "../art/index.ts";
import type { AsteroidArt } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { ENEMY_DEFEAT } from "../data/enemyDefeat.ts";
import type { Vec } from "../data/types.ts";
import { type FlightEvent, rockFrame } from "../model/index.ts";
import { flightWorldContext, worldPoint } from "../model/world/index.ts";
import { framePicture } from "./framePixels.ts";
import type { GameScene } from "./scene.ts";
import { filterTexture, rockFrameTexture } from "./sceneAssets.ts";
import { keylineReach, keylineSprite } from "./sceneHud.ts";

/** The scene state and methods this module's functions use. */
type EffectsContext = Scene &
  Pick<
    GameScene,
    | "add"
    | "asteroidArt"
    | "backdropRules"
    | "backdrops"
    | "buoyArt"
    | "cache"
    | "calloutState"
    | "children"
    | "controls"
    | "coreAssetIds"
    | "craftArt"
    | "debrisArt"
    | "destruction"
    | "drawnTops"
    | "edgeMarkerInk"
    | "enemyArt"
    | "enemySprites"
    | "familyArts"
    | "familyParts"
    | "familyShards"
    | "feedback"
    | "frameTops"
    | "flightClock"
    | "galaxyBackdrops"
    | "galaxyLoads"
    | "galaxyManifestPaths"
    | "galaxyManifests"
    | "galaxyStations"
    | "glintSprite"
    | "hubArt"
    | "indicatorInk"
    | "jobArt"
    | "keyed"
    | "keylines"
    | "light"
    | "load"
    | "loads"
    | "manifest"
    | "model"
    | "overlay"
    | "pace"
    | "paintAssets"
    | "paintLoads"
    | "palette"
    | "partAssets"
    | "partLoads"
    | "project"
    | "quantum"
    | "rasters"
    | "reducedMotion"
    | "rockBreaks"
    | "rockQueued"
    | "rockRequests"
    | "scale"
    | "shell"
    | "shipAssets"
    | "silhouettes"
    | "storyNoses"
    | "strandedCraft"
    | "streakSpec"
    | "textures"
    | "towLine"
    | "trailArt"
    | "useCallout"
    | "whaleArt"
    | "whaleRequests"
    | "whirlpoolProjects"
    | "zips"
  >;

/**
 * Each pickup collected this step zips into the ship as it last showed (its sprite copied);
 * reduced motion, or a pickup drawn without a sprite, shows none.
 */
export function startZips(scene: EffectsContext, nowMs: number): void {
  if (scene.reducedMotion) {
    return;
  }
  for (const event of scene.model.flightEvents) {
    if (event.type !== "collected") {
      continue;
    }
    const source = event.lostItem ? scene.glintSprite : scene.enemySprites.get(event.id);
    if (!source?.visible) {
      continue;
    }
    const sprite = scene.add
      .image(source.x, source.y, source.texture.key, source.frame.name)
      .setOrigin(source.originX, source.originY)
      .setDisplaySize(source.displayWidth, source.displayHeight)
      .setDepth(source.depth);
    if (source.isTinted) {
      sprite.setTint(source.tintTopLeft).setTintMode(source.tintMode);
    }
    scene.zips.push({
      from: { x: event.x, y: event.y },
      height: source.displayHeight,
      sprite,
      startedMs: nowMs,
      width: source.displayWidth,
    });
  }
}

/** Moves each zipping pickup toward Ada for CONTENT's pickupZip, then removes it. */
export function drawZips(scene: EffectsContext): void {
  const flight = scene.model.state.flight;
  scene.zips = scene.zips.filter((zip) => {
    const state =
      flight &&
      zipAt(
        CONTENT.tuning.flight.pickupZip,
        (scene.flightClock - zip.startedMs) / 1000,
        zip.from,
        flight.player,
      );
    if (!state) {
      zip.sprite.destroy();
      return false;
    }
    const point = scene.project(state.at);
    zip.sprite
      .setPosition(point.x, point.y)
      .setDisplaySize(zip.width * state.scale, zip.height * state.scale)
      .setVisible(true);
    return true;
  });
}

interface SpriteBreakSource {
  readonly texture: string;
  readonly frame: string | number;
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
}

type RockBreakSource = SpriteBreakSource | { readonly art: AsteroidArt; readonly frame: number };

interface BreakAt {
  readonly at: Vec;
  readonly id: string;
  readonly startedMs: number;
  sprite?: GameObjects.Image;
}

interface RiverBreak extends BreakAt {
  readonly offset: Vec;
  readonly velocity: Vec;
  readonly source: SpriteBreakSource;
  sprite: GameObjects.Image;
}

export type RockBreak = RiverBreak | (BreakAt & { readonly source: RockBreakSource });

/** Clip a few pieces from the last sprite, keeping its lit material and coral outline. */
function startRiverBreak(
  scene: EffectsContext,
  event: Extract<FlightEvent, { type: "riverDebrisRetired" }>,
  nowMs: number,
): void {
  const live = scene.enemySprites.get(event.id);
  const contour = scene.debrisArt.get(3)?.contour.width;
  if (!live?.visible || contour === undefined) {
    return;
  }
  const frame = live.frame;
  const width = frame.cutWidth;
  const height = frame.cutHeight;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ink = canvas.getContext("2d", { willReadFrequently: true });
  if (!ink) {
    return;
  }
  const picture = framePicture(scene, frame);
  ink.drawImage(picture.image, picture.x, picture.y, width, height, 0, 0, width, height);
  const center = { x: width * live.originX, y: height * live.originY };
  const reach = 2 * Math.hypot(width, height);
  const sections = heavyDefeatSections(ink.getImageData(0, 0, width, height), center, 3);
  const section = document.createElement("canvas");
  section.width = width;
  section.height = height;
  const clipped = section.getContext("2d", { willReadFrequently: true });
  if (!clipped) {
    return;
  }
  const keyline = keylineReach(scene, "debris");
  const scaleX = live.displayWidth / width;
  const scaleY = live.displayHeight / height;
  const padX = Math.ceil(keyline / scaleX);
  const padY = Math.ceil(keyline / scaleY);
  const paddedWidth = width + 2 * padX;
  const paddedHeight = height + 2 * padY;
  for (const [index, { from, to }] of sections.entries()) {
    const id = `river-break:${event.id}:${nowMs}:${index}`;
    const texture = scene.textures.createCanvas(id, paddedWidth, paddedHeight);
    if (!texture) {
      continue;
    }
    clipped.clearRect(0, 0, width, height);
    clipped.save();
    clipped.beginPath();
    clipped.moveTo(center.x, center.y);
    clipped.arc(center.x, center.y, reach, from, to);
    clipped.closePath();
    clipped.clip();
    clipped.drawImage(canvas, 0, 0);
    clipped.restore();
    const fragment = texture.getContext();
    fragment.drawImage(section, padX, padY);
    // Bake the ink behind the fill so the sprite's fade applies once to the composed piece.
    if (keyline > 0) {
      const mask = clipped.getImageData(0, 0, width, height);
      thresholdSilhouette(LIGHT_FIELD.ink, KEYLINE_ALPHA, mask);
      clipped.putImageData(mask, 0, 0);
      fragment.globalCompositeOperation = "destination-over";
      for (const { x, y } of keylineOffsets(keyline)) {
        fragment.drawImage(section, padX + x / scaleX, padY + y / scaleY);
      }
      fragment.globalCompositeOperation = "source-over";
    }
    texture.refresh();
    filterTexture(scene, id, "linear");
    const sprite = scene.add.image(0, 0, id).setVisible(false);
    sprite.once("destroy", () => scene.textures.remove(id));
    const angle = (from + to) / 2;
    scene.rockBreaks.push({
      at: { x: event.x, y: event.y },
      id,
      offset: { x: Math.cos(angle) * contour, y: Math.sin(angle) * contour },
      source: {
        frame: sprite.frame.name,
        height: paddedHeight * scaleY,
        originX: (center.x + padX) / paddedWidth,
        originY: (center.y + padY) / paddedHeight,
        texture: id,
        width: paddedWidth * scaleX,
      },
      sprite,
      startedMs: nowMs,
      velocity: event.velocity,
    });
  }
}

/** Snapshot the last live sprite before the next draw retires it. */
export function startRockBreaks(scene: EffectsContext, nowMs: number): void {
  const flight = scene.model.state.flight;
  const catalog = scene.asteroidArt;
  if (!flight) {
    return;
  }
  for (const event of scene.model.flightEvents) {
    if (event.type === "riverDebrisRetired") {
      startRiverBreak(scene, event, nowMs);
      continue;
    }
    if (event.type !== "asteroidDestroyed" || !catalog) {
      continue;
    }
    const sprite = scene.enemySprites.get(event.id);
    let source: RockBreakSource;
    if (sprite) {
      source = {
        frame: sprite.frame.name,
        height: sprite.displayHeight,
        originX: sprite.originX,
        originY: sprite.originY,
        texture: sprite.texture.key,
        width: sprite.displayWidth,
      };
    } else {
      const art = rockArt(drawnRockId(catalog.crystals, event));
      if (!art) {
        continue;
      }
      source = {
        art,
        frame: rockFrame(art, flight.seed, scene.reducedMotion, event.id, flight.time),
      };
    }
    scene.rockBreaks.push({
      at: { x: event.x, y: event.y },
      id: event.id,
      source,
      startedMs: nowMs,
    });
  }
}

/** Drift along the inherited tangent, with a small separation between the cut faces. */
function drawRiverBreak(scene: EffectsContext, rock: RiverBreak): boolean {
  const age = Math.max(0, scene.flightClock - rock.startedMs);
  const progress = age / ENEMY_DEFEAT.small.durationMs;
  const flight = scene.model.state.flight;
  if (progress >= 1 || !flight) {
    rock.sprite.destroy();
    return false;
  }
  const { offset, source, sprite, velocity } = rock;
  const drift = scene.reducedMotion ? 0 : age / 1000;
  const separation = scene.reducedMotion ? 1 : 1 + progress;
  const point = scene.project(
    worldPoint(flightWorldContext(flight), flight.player, {
      x: rock.at.x + velocity.x * drift,
      y: rock.at.y + velocity.y * drift,
    }),
  );
  sprite
    .setOrigin(source.originX, source.originY)
    .setDisplaySize(source.width, source.height)
    .setPosition(point.x + offset.x * separation, point.y + offset.y * separation)
    .setDepth(playDepth(point.y))
    .setAlpha(scene.reducedMotion ? 1 - progress : Math.min(1, (1 - progress) / 0.36))
    .setVisible(true);
  return true;
}

/**
 * Destroyed rocks take the archetype-independent destruction (art/asteroids.md
 * "Destruction"): shrink about the pivot, multiply darken and fade linearly, at every motion
 * setting. Asteroid timings are not authored; the fighter's reduced timing stands in.
 */
export function drawRockBreaks(scene: EffectsContext): void {
  const data = scene.destruction;
  const timing = data?.archetypes.fighter;
  scene.rockBreaks = scene.rockBreaks.filter((rock) => {
    if ("velocity" in rock) {
      return drawRiverBreak(scene, rock);
    }
    const state =
      data && timing ? reducedAt(data, timing, scene.flightClock - rock.startedMs) : null;
    const source = rock.source;
    const pose =
      "texture" in source
        ? source
        : {
            frame: undefined,
            height: source.art.display.height,
            originX: source.art.pivot.x,
            originY: source.art.pivot.y,
            texture: rockFrameTexture(scene, source.art, source.frame),
            width: source.art.display.width,
          };
    if (!state || !pose.texture) {
      rock.sprite?.destroy();
      return false;
    }
    const point = scene.project(rock.at);
    rock.sprite ??= scene.add.image(0, 0, pose.texture, pose.frame);
    rock.sprite
      .setOrigin(pose.originX, pose.originY)
      .setDisplaySize(pose.width * state.scale, pose.height * state.scale)
      .setPosition(point.x, point.y)
      .setDepth(playDepth(point.y))
      .setAlpha(state.alpha)
      .setTint(state.tint)
      .setVisible(true);
    keylineSprite(scene, "asteroid", `break:${rock.id}`, rock.sprite);
    return true;
  });
}

/** Paint beside Ada in the same projected space as the other flight effects. */
export function drawQuestConstellation(
  ink: GameScene["overlay"],
  pivot: GameScene["ship"],
  age: number,
): void {
  const frame = questConstellation(age, pivot);
  if (!frame) {
    return;
  }
  const { cream, gold, ink: edge, stroke } = QUEST_CONSTELLATION;
  const { alpha, path, stars } = frame;
  if (path.length > 1) {
    const points = path.map(({ x, y }) => new PhaserMath.Vector2(x, y));
    ink.lineStyle(stroke.keyline, edge, alpha).strokePoints(points);
    ink.lineStyle(stroke.inset, gold, alpha).strokePoints(points);
  }
  for (const star of stars) {
    const points = star.map(({ x, y }) => new PhaserMath.Vector2(x, y));
    ink.lineStyle(stroke.starKeyline, edge, alpha).strokePoints(points, true);
    ink.fillStyle(cream, alpha).fillPoints(points, true);
  }
}
