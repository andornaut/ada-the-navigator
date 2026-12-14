// Stardust zips and rock breaks.
// Functions over the scene's EffectsContext.
import { type GameObjects, Math as PhaserMath, type Scene } from "phaser";

import {
  drawnRockId,
  playDepth,
  QUEST_CONSTELLATION,
  questConstellation,
  reducedAt,
  rockArt,
  zipAt,
} from "../art/index.ts";
import type { AsteroidArt } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { rockFrame } from "../model/index.ts";
import type { GameScene } from "./scene.ts";
import { rockFrameTexture } from "./sceneAssets.ts";
import { keylineSprite } from "./sceneHud.ts";

/** The scene state and methods this module's functions use. */
export type EffectsContext = Scene &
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
    | "time"
    | "towLine"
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
        (scene.time.now - zip.startedMs) / 1000,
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

type RockBreakSource =
  | {
      readonly texture: string;
      readonly frame: string | number;
      readonly originX: number;
      readonly originY: number;
      readonly width: number;
      readonly height: number;
    }
  | { readonly art: AsteroidArt; readonly frame: number };

export interface RockBreak {
  readonly source: RockBreakSource;
  readonly at: { readonly x: number; readonly y: number };
  readonly id: string;
  readonly startedMs: number;
  sprite?: GameObjects.Image;
}

/** Snapshot the last live sprite before the next draw retires it. */
export function startRockBreaks(scene: EffectsContext, nowMs: number): void {
  const flight = scene.model.state.flight;
  const catalog = scene.asteroidArt;
  if (!flight || !catalog) {
    return;
  }
  for (const event of scene.model.flightEvents) {
    if (event.type !== "asteroidDestroyed") {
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

/**
 * Destroyed rocks take the archetype-independent destruction (art/asteroids.md
 * "Destruction"): shrink about the pivot, multiply darken and fade linearly, at every motion
 * setting. Asteroid timings are not authored; the fighter's reduced timing stands in.
 */
export function drawRockBreaks(scene: EffectsContext): void {
  const data = scene.destruction;
  const timing = data?.archetypes.fighter;
  scene.rockBreaks = scene.rockBreaks.filter((rock) => {
    const state = data && timing ? reducedAt(data, timing, scene.time.now - rock.startedMs) : null;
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
