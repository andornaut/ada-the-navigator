// Drawing flight objects: rocks, stations, outposts, destinations, pickups and wrecks.
// Functions over the scene's ObjectsContext.
import { hexColour, mixRgb } from "@andornaut/game-kit/runtime/colour";
import { densityTexels } from "@andornaut/game-kit/runtime/view/renderScale";
import { type GameObjects, Math as PhaserMath, type Scene } from "phaser";

import {
  ammoPackFrame,
  type AsteroidOutline,
  beaconKey,
  blinkRow,
  boundsOnScreen,
  cacheApproached,
  cacheRow,
  composeEnemy,
  debrisFrame,
  debrisMarks,
  debrisPiece,
  defeatBursts,
  defeatMotion,
  defeatShardPolygons,
  drawnFrameKey,
  drawnRockId,
  driftChips,
  type EffectShape,
  familyMembers,
  flashKey,
  footprintOutline,
  heavyDefeatSections,
  holodiskFrame,
  holodiskWaypoint,
  hubBayKey,
  hubLayers,
  inkEdges,
  isDiscoveryCache,
  keylineOffsets,
  LIGHT_FIELD,
  loopPhase,
  mainDefeatCore,
  type OutpostPart,
  outpostParts,
  partKey,
  partsBounds,
  type PartSprite,
  playDepth,
  PULL_STREAK,
  pullStreakWedges,
  revealAlpha,
  rockArt,
  sceneryDetail,
  selectEnemyFrame,
  shardFamily,
  spaceObjectColor,
  spritesBounds,
  stardustDrawn,
  stardustFrame,
  stardustPhase,
  stardustShown,
  type StationArt,
  stationFrame,
  stationFrameIndex,
  stationLoopFrame,
  UPGRADE_CHEVRON,
  upgradeFrame,
  type WhaleKind,
  whaleLoopFrame,
  whalePhase,
} from "../art/index.ts";
import { ASTEROID_ART, type AsteroidArt } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { destinationDrawn } from "../data/destinations.ts";
import { ECONOMY } from "../data/economy.ts";
import { emptyFrontPort, enemyActorLoadout } from "../data/enemyActorDefinition.ts";
import { type DefeatProfile, enemyDefeat } from "../data/enemyDefeat.ts";
import { ENEMY_SIZE_RATIOS } from "../data/enemyDimensions.ts";
import { hullPosition, wreckEnemyId } from "../data/enemyIdentity.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { isNeedleCourseStart } from "../data/needle.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { headingIndex, toScreen } from "../lib/index.ts";
import { explorationWreckSite } from "../model/flight/index.ts";
import {
  carriesStardust,
  debrisPieceIndex,
  drawnSilhouette,
  enemyHull,
  type FlightState,
  hubBay,
  hubWorn,
  oreFieldOfRock,
  orePickupFrameSize,
  rockFrame,
  rockPassing,
  shipTuning,
  type SpaceObject,
  stardustPickupFrameSize,
  wearsWheelRim,
} from "../model/index.ts";
import { flightWorldContext, worldDelta } from "../model/world/index.ts";
import { framePicture } from "./framePixels.ts";
import type { GameScene } from "./scene.ts";
import {
  enemyArtKey,
  familyArt,
  familyOf,
  filterTexture,
  loadEnemyParts,
  rockFrameTexture,
  whaleTexture,
} from "./sceneAssets.ts";
import { drawEffect, drawEnemy } from "./sceneEnemies.ts";
import { keylineEdges, keylineSilhouette, keylineSprite, recordPoiSpriteTop } from "./sceneHud.ts";
import { type Asset, passingRockDepth } from "./sceneShared.ts";
import { groupTexture, objectSprite } from "./sceneSprites.ts";
import {
  acknowledgeCachePrimitive,
  acknowledgeCacheSprite,
  acknowledgePointTarget,
  acknowledgePrimitiveTarget,
  recordPoiArtTop,
} from "./sceneTargetMarkers.ts";

/** The scene state and methods this module's functions use. */
export type ObjectsContext = Partial<Pick<GameScene, "fieldLight">> &
  Scene &
  Pick<
    GameScene,
    | "add"
    | "asteroidArt"
    | "ammoPackArt"
    | "backdropRules"
    | "backdrops"
    | "beaconArt"
    | "buoyArt"
    | "cache"
    | "cacheArt"
    | "calfHeading"
    | "calloutState"
    | "children"
    | "controls"
    | "coreAssetIds"
    | "craftArt"
    | "debrisArt"
    | "destruction"
    | "destinationPlaceholderTops"
    | "drawnTops"
    | "edgeMarkerInk"
    | "enemyArt"
    | "craftJets"
    | "craftJetsDrawn"
    | "enemyJets"
    | "enemyPlaceholders"
    | "enemySprites"
    | "enemyWeaponsArt"
    | "familyArts"
    | "familyParts"
    | "familyShards"
    | "feedback"
    | "flightClock"
    | "flightLive"
    | "frameTops"
    | "galaxyBackdrops"
    | "galaxyLoads"
    | "galaxyManifestPaths"
    | "galaxyManifests"
    | "galaxyStations"
    | "hitFlashes"
    | "holodiskArt"
    | "hubArt"
    | "indicatorInk"
    | "ink"
    | "jobArt"
    | "keyed"
    | "keylines"
    | "galaxyManifests"
    | "light"
    | "litCaches"
    | "litFlight"
    | "load"
    | "loads"
    | "manifest"
    | "mineInk"
    | "pace"
    | "settingsOpen"
    | "warpCover"
    | "model"
    | "outpostArt"
    | "overlay"
    | "paintAssets"
    | "paintLoads"
    | "palette"
    | "partAssets"
    | "partLoads"
    | "pickupSeen"
    | "project"
    | "projectArt"
    | "quantum"
    | "rasters"
    | "reducedMotion"
    | "revealGroups"
    | "reveals"
    | "rockQueued"
    | "rockRequests"
    | "salvagedGroups"
    | "scale"
    | "shards"
    | "shell"
    | "shipAssets"
    | "silhouettes"
    | "spaceBackground"
    | "stardustArt"
    | "stationArt"
    | "strandedCraft"
    | "lampLight"
    | "streakSpec"
    | "textures"
    | "time"
    | "towLine"
    | "trailArt"
    | "upgradePickupArt"
    | "useCallout"
    | "whaleArt"
    | "whaleRequests"
    | "whirlpoolProjects"
  >;

const DEBRIS_STONES = ASTEROID_ART.asteroids.filter(({ size }) => size === "small");

/** Traveling debris uses its galaxy's authored pieces, or neutral stone in Sunflower. */
export function drawTravelingDebris(
  scene: ObjectsContext,
  object: SpaceObject,
  point: Vec,
): boolean {
  const flight = scene.model.state.flight!;
  const art = scene.debrisArt.get(flight.galaxy);
  if (!object.velocity || object.orbit) {
    return false;
  }
  if (object.asteroid && (!art || !wearsWheelRim(flight, object))) {
    return false;
  }
  if (!art) {
    if (flight.galaxy !== 1) {
      return false;
    }
    const stone = DEBRIS_STONES[debrisPieceIndex(DEBRIS_STONES.length, object.id)]!;
    // Match the existing collider's radius without changing the object's gameplay shape.
    drawAsteroidSprite(scene, object, point, stone, object.radius / stone.footprintRadius);
    return true;
  }
  const piece = debrisPiece(art, object.id);
  let scale = 1;
  if (object.asteroid) {
    if (piece.radius === undefined) {
      return false;
    }
    scale = object.radius / (piece.radius * art.displayScale);
  }
  const frame = debrisFrame(art, piece, object.id, scene.reducedMotion, flight.time);
  const velocity = {
    x: object.velocity.x - object.velocity.y,
    y: (object.velocity.x + object.velocity.y) / 2,
  };
  const mark = hexColour(art.marks.color);
  for (const dash of debrisMarks(art, piece, frame, velocity)) {
    scene.ink.lineStyle(art.marks.width, mark, dash.alpha);
    scene.ink.lineBetween(
      point.x + dash.from.x * scale,
      point.y + dash.from.y * scale,
      point.x + dash.to.x * scale,
      point.y + dash.to.y * scale,
    );
  }
  const sprite = objectSprite(scene, object.id, `${piece.id}-${frame}`)
    .setDisplaySize(piece.display.width * scale, piece.display.height * scale)
    .setOrigin(piece.pivot.x, piece.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(playDepth(point.y));
  // The keyline follows the drawn frame, its coral contour included.
  keylineSprite(scene, "debris", object.id, sprite);
  return true;
}

/**
 * The upgrade pickup's chevron strip (art/friendly-redesign.md "Pickup animations"): the climb
 * loops from the still frame when the pickup first draws, showing each step's lit frame;
 * reduced motion holds the still frame.
 */
function drawUpgradeChevrons(scene: ObjectsContext, object: SpaceObject, point: Vec): void {
  const art = scene.upgradePickupArt;
  if (!art || !scene.textures.exists(UPGRADE_CHEVRON)) {
    return;
  }
  const since = scene.pickupSeen.get(object.id) ?? scene.time.now;
  scene.pickupSeen.set(object.id, since);
  const frame = upgradeFrame(art, scene.reducedMotion, scene.time.now - since);
  const key = partKey(object.id, "chevrons");
  const sprite = objectSprite(scene, key, UPGRADE_CHEVRON, frame)
    .setOrigin(art.pivot.x, art.pivot.y)
    .setDisplaySize(art.size.width, art.size.height)
    .setPosition(point.x, point.y)
    .setDepth(playDepth(point.y));
  keylineSprite(scene, "upgradePickup", key, sprite);
}

/**
 * A station in its galaxy's own art where it has some, its funded replacement swapped in (the
 * Loom hall), else the shared station's A/B blink; reduced motion holds frame 0. Stations draw
 * no name label.
 */
export function drawStation(
  scene: ObjectsContext,
  object: SpaceObject,
  point: Vec,
  radius: number,
): void {
  const galaxy = scene.model.state.flight?.galaxy;
  const ownArt = galaxy === undefined ? undefined : scene.galaxyStations.get(galaxy);
  if (ownArt && galaxy !== undefined) {
    const funded = new Set(scene.model.worldChanges(galaxy).map(({ project }) => project));
    const replaced = [...ownArt.projects].find(([project]) => funded.has(project))?.[1];
    const frame = stationLoopFrame(replaced ?? ownArt.base, scene.reducedMotion, scene.time.now);
    placeStationFrame(scene, frame, "station", object, point);
    return;
  }
  if (!scene.stationArt) {
    drawStationPlaceholder(scene, point, radius);
    acknowledgePrimitiveTarget(
      scene,
      scene.ink,
      {
        center: point,
        filled: true,
        height: radius * 1.2,
        kind: "ellipse",
        strokeWidth: 2,
        width: radius * 2.4,
      },
      object.id,
    );
    return;
  }
  drawBlink(scene, scene.stationArt, "station", object, point);
}

/**
 * A fixed-facing station or outpost frame at its pivot, blinking A and B, sorted by its pivot;
 * `layer` orders a layered outpost's frames within that slot.
 */
function drawBlink(
  scene: ObjectsContext,
  art: StationArt<Asset>,
  kind: "outpost" | "station",
  object: SpaceObject,
  point: Vec,
  key = object.id,
  layer = 0,
): void {
  placeStationFrame(
    scene,
    stationFrame(art, scene.reducedMotion, scene.time.now),
    kind,
    object,
    point,
    key,
    layer,
  );
}

/** One fixed-facing station or outpost frame at its pivot, sorted by its pivot. */
export function placeStationFrame(
  scene: ObjectsContext,
  frame: Asset,
  kind: "guideBeacon" | "outpost" | "station",
  object: SpaceObject,
  point: Vec,
  key = object.id,
  layer = 0,
): void {
  const sprite = objectSprite(scene, key, frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(playDepth(point.y) + layer * 1e-7);
  keylineSprite(scene, kind, key, sprite);
}

/**
 * An outpost with its galaxy's funded world changes. A change not yet revealed stays unseen until
 * the first frame the outpost is on screen in live flight, which records the reveal and fades
 * the after state in over the before state as one group (reduced motion cuts to it).
 */
export function drawOutpost(
  scene: ObjectsContext,
  art: StationArt<Asset>,
  object: SpaceObject,
  point: Vec,
): void {
  const index = stationFrameIndex(art, scene.reducedMotion, scene.time.now);
  const galaxy = scene.model.state.flight?.galaxy;
  const projects = scene.projectArt?.projects;
  const changes =
    galaxy && projects
      ? scene.model
          .worldChanges(galaxy)
          .filter(({ project, site }) => site === object.id && projects.has(project))
      : [];
  const changeArt = (ids: readonly string[]) => ids.map((id) => projects!.get(id)!);
  const all = changes.map(({ project }) => project);
  const now = scene.flightClock;
  let unseen = changes.filter(({ revealed }) => !revealed).map(({ project }) => project);
  if (
    unseen.length > 0 &&
    scene.flightLive &&
    boundsOnScreen(SCREEN, point, partsBounds(outpostParts(art, changeArt(all), index)))
  ) {
    for (const project of unseen) {
      scene.model.revealWorldChange(galaxy!, project);
      if (!scene.reducedMotion) {
        scene.reveals.set(project, now);
      }
    }
    unseen = [];
  }
  const revealMs = scene.projectArt?.revealMs ?? 0;
  const elapsed = all.flatMap((project) => {
    const start = scene.reveals.get(project);
    if (start !== undefined && now - start >= revealMs) {
      scene.reveals.delete(project);
    }
    return scene.reveals.has(project) ? [{ ms: now - start!, project }] : [];
  });
  const fading = new Set(elapsed.map(({ project }) => project));
  const after = all.filter((project) => !unseen.includes(project));
  const before = after.filter((project) => !fading.has(project));
  drawOutpostParts(scene, object.id, outpostParts(art, changeArt(before), index), point);
  drawFriendDecoration(scene, object.id, point);
  if (elapsed.length === 0) {
    scene.revealGroups.get(object.id)?.destroy();
    scene.revealGroups.delete(object.id);
    return;
  }
  const alpha = revealAlpha(revealMs, Math.min(...elapsed.map(({ ms }) => ms)));
  drawRevealGroup(scene, object.id, outpostParts(art, changeArt(after), index), point, alpha);
}

/** What a finished friend's story leaves beside its place, in its own depth slot below Ada. */
function drawFriendDecoration(scene: ObjectsContext, id: string, point: Vec): void {
  const decoration = scene.model.friendDecoration(id);
  const frame = decoration && scene.shipAssets.find((asset) => asset.id === decoration.art);
  if (!frame) {
    return;
  }
  const key = partKey(id, "friend");
  const y = point.y + decoration.offset.y;
  const sprite = objectSprite(scene, key, frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x + decoration.offset.x, y)
    .setDepth(playDepth(y));
  keylineSprite(scene, "outpost", key, sprite, undefined, null);
}

/**
 * An outpost's sprites in its depth slot, behind parts first, keylined on a light field as one
 * silhouette beneath them all.
 */
function drawOutpostParts(
  scene: ObjectsContext,
  id: string,
  parts: readonly OutpostPart<Asset>[],
  point: Vec,
): void {
  const depth = playDepth(point.y);
  const keylineDepth = depth + parts[0]!.order * 1e-7 - 2e-6;
  for (const part of parts) {
    // Under the outpost's id (spriteOwner), so each part lives as long as its outpost.
    const key = part.order === 0 ? id : partKey(id, `part${part.order}`);
    const sprite = objectSprite(scene, key, part.frame.id)
      .setDisplaySize(part.frame.displayWidth!, part.frame.displayHeight!)
      .setOrigin(part.frame.pivot.x, part.frame.pivot.y)
      .setPosition(point.x + part.offset.x, point.y + part.offset.y)
      .setDepth(depth + part.order * 1e-7);
    // A guide beacon overlay keylines 1 px in its own slot; the rest join the outpost's 2 px.
    if (GUIDE_BEACON_FRAME.test(part.frame.id)) {
      keylineSprite(scene, "guideBeacon", key, sprite);
    } else {
      keylineSprite(scene, "outpost", key, sprite, keylineDepth);
    }
  }
}

/** Andromeda's lit and spare guide beacon frames (art/andromeda.md "Guide beacons"). */
const GUIDE_BEACON_FRAME = /^beacon-guide-(?:lit|spare)-/u;

/**
 * The after state drawn into one texture at the raster scale, its keyline beneath its
 * sprites, then shown over the before state at the reveal's alpha, so the group fades as one.
 */
export function drawRevealGroup(
  scene: ObjectsContext,
  id: string,
  parts: readonly OutpostPart<Asset>[],
  point: Vec,
  alpha: number,
): void {
  const grow = scene.light && LIGHT_FIELD.keylined.includes("outpost") ? LIGHT_FIELD.keyline : 0;
  const bounds = partsBounds(parts);
  const left = Math.floor(point.x + bounds.left - grow - 1);
  const top = Math.floor(point.y + bounds.top - grow - 1);
  const width = Math.ceil(point.x + bounds.right + grow + 1) - left;
  const height = Math.ceil(point.y + bounds.bottom + grow + 1) - top;
  const r = scene.rasters.scale;
  const texels = { height: densityTexels(r, height), width: densityTexels(r, width) };
  const group = groupTexture(scene, scene.revealGroups, () => {}, id, texels);
  group.clear();
  const stamps = parts.map((part) => {
    const frame = scene.textures.getFrame(part.frame.id);
    if (alpha > 0) {
      recordPoiSpriteTop(
        scene,
        id,
        {
          displayHeight: part.frame.displayHeight!,
          frame,
          originY: part.frame.pivot.y,
          y: point.y + part.offset.y,
        },
        grow,
      );
    }
    return {
      config: {
        originX: part.frame.pivot.x,
        originY: part.frame.pivot.y,
        scaleX: (r * part.frame.displayWidth!) / frame.width,
        scaleY: (r * part.frame.displayHeight!) / frame.height,
      },
      frame,
      x: point.x + part.offset.x - left,
      y: point.y + part.offset.y - top,
    };
  });
  if (grow > 0) {
    for (const { config, frame, x, y } of stamps) {
      const silhouette = keylineSilhouette(scene, { frame });
      for (const offset of silhouette ? keylineOffsets(grow) : []) {
        group.stamp(silhouette!, undefined, r * (x + offset.x), r * (y + offset.y), config);
      }
    }
  }
  for (const { config, frame, x, y } of stamps) {
    scene.rasters.mark(frame.texture.key);
    group.stamp(frame.texture.key, undefined, r * x, r * y, config);
  }
  group.render();
  group
    .setDisplaySize(width, height)
    .setPosition(left, top)
    .setDepth(playDepth(point.y) + parts[parts.length - 1]!.order * 1e-7 + 1e-7)
    .setAlpha(alpha)
    .setVisible(true);
}

/**
 * A destination: its authored art or an opaque, outlined placeholder; nothing for one its
 * data marks undrawn (data/destinations.ts): its buoy and craft stand for it, or for a Needle
 * course start its flag marker.
 */
export function drawDestination(
  scene: ObjectsContext,
  object: SpaceObject,
  point: Vec,
  radius: number,
): void {
  if (!destinationDrawn(object.id)) {
    if (isNeedleCourseStart(object.id)) {
      acknowledgePointTarget(scene, point, object.id);
    }
    return;
  }
  if (object.id === "hub" && scene.hubArt) {
    const progress = scene.model.state.progress[scene.model.state.flight!.galaxy];
    hubLayers(scene.hubArt, hubWorn(progress), hubBay(progress)).forEach((layer, index) => {
      drawBlink(
        scene,
        layer,
        "outpost",
        object,
        point,
        index ? hubBayKey(object.id) : object.id,
        index,
      );
    });
    return;
  }
  const outpost = scene.outpostArt.get(object.id);
  if (outpost) {
    drawOutpost(scene, outpost, object, point);
    return;
  }
  if (object.id === "holodisk" && scene.holodiskArt) {
    drawHolodisk(scene, object, point);
    return;
  }
  if (object.id === "whale" && drawWhale(scene, "whale", object.id, object)) {
    return;
  }
  // The family: the smaller adult at the destination with its calves at their offsets.
  if (
    object.id === "family" &&
    scene.whaleArt &&
    familyMembers(scene.model.calfAway, scene.whaleArt.family).every(({ kind, offset }) =>
      drawWhale(scene, kind, partKey(object.id, kind), {
        x: object.x + offset.x,
        y: object.y + offset.y,
      }),
    )
  ) {
    return;
  }
  if (object.id === "elderLoom") {
    const flight = scene.model.state.flight;
    const craft = scene.craftArt.get("glider");
    if (flight?.galaxy === 4 && craft) {
      const frame = selectEnemyFrame(
        craft,
        worldDelta(flightWorldContext(flight), object, flight.player),
      );
      if (scene.textures.exists(frame.id)) {
        const sprite = objectSprite(scene, object.id, frame.id)
          .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
          .setOrigin(frame.pivot.x, frame.pivot.y)
          .setPosition(point.x, point.y)
          .setDepth(playDepth(point.y));
        keylineSprite(scene, "storyCraft", object.id, sprite);
        return;
      }
    }
  }
  // Enlarge only the drawn placeholder. Drawn geometry also owns identification and Talk lift.
  const strokeWidth = 2;
  const shapes = [
    { center: point, height: radius * 1.25, width: radius * 2.5 },
    {
      center: { x: point.x, y: point.y - radius * 0.5 },
      height: radius * 0.75,
      width: radius * 1.25,
    },
  ];
  const ink = LIGHT_FIELD.ink;
  const signal = scene.palette.pointOfInterest;
  const lightField = scene.fieldLight ?? scene.light;
  scene.ink.fillStyle(lightField ? signal : ink);
  scene.ink.lineStyle(strokeWidth, lightField ? ink : signal);
  let top = 0;
  for (const { center, height, width } of shapes) {
    scene.ink.fillEllipse(center.x, center.y, width, height);
    scene.ink.strokeEllipse(center.x, center.y, width, height);
    const ellipse = { center, height, kind: "ellipse" as const, width };
    acknowledgePrimitiveTarget(scene, scene.ink, { ...ellipse, filled: true }, object.id);
    acknowledgePrimitiveTarget(
      scene,
      scene.ink,
      { ...ellipse, filled: false, strokeWidth },
      object.id,
    );
    top = Math.max(top, point.y - center.y + (height + strokeWidth) / 2);
  }
  scene.destinationPlaceholderTops.set(object.id, top);
}

/**
 * Guide a calf's calf, owned by the family destination: Art's `calf` frames in the heading of
 * its travel, swimming while it moves and idling while it waits
 * (art/friendly-redesign.md "Whale motion and placement").
 */
export function drawGuidedCalf(scene: ObjectsContext): void {
  const calf = scene.model.guidedCalf;
  if (!calf) {
    return;
  }
  const speed = Math.hypot(calf.velocity.x, calf.velocity.y);
  const kind = scene.whaleArt?.kinds.get("calf");
  // A resting calf keeps the heading it last swam in.
  if (speed > 1) {
    scene.calfHeading = headingIndex(kind?.frames.length ?? 16, calf.velocity);
  }
  drawWhale(scene, "calf", "activity:calf", calf, {
    heading: scene.calfHeading,
    moving: speed > 1,
  });
}

/**
 * A whale at its world position, pivot on the world plane: stationary in its fixed heading and
 * idle loop from its own phase, or in `motion`'s heading with the swim loop while it moves. Its
 * loop's frames load on first draw; false until frame 0 has. `key` is its sprite key: its
 * owner's id, or a part key under it.
 */
export function drawWhale(
  scene: ObjectsContext,
  kind: WhaleKind,
  key: string,
  at: Vec,
  motion?: {
    readonly heading: number;
    readonly moving: boolean;
    readonly present?: (frame: Asset) => boolean;
  },
): boolean {
  const art = scene.whaleArt?.kinds.get(kind);
  if (!art || !scene.whaleArt) {
    return false;
  }
  const frames = art.frames[motion?.heading ?? art.stationaryHeading]!;
  const wanted =
    frames[
      whaleLoopFrame(
        scene.whaleArt,
        art,
        motion?.moving ?? false,
        scene.reducedMotion,
        whalePhase(key, art.idleMs * frames.length),
        scene.time.now,
      )
    ]!;
  const ready = frames.map((frame) => whaleTexture(scene, frame));
  const frame = ready[frames.indexOf(wanted)] ? wanted : ready[0] ? frames[0]! : undefined;
  if (!frame) {
    return false;
  }
  if (motion?.present?.(frame)) {
    return true;
  }
  const point = scene.project(at);
  const sprite = objectSprite(scene, key, frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(playDepth(point.y));
  // Each whale, calf and family member keylines in its own slot.
  keylineSprite(scene, "whale", key, sprite);
  return true;
}

/**
 * The holodisk turns from its own phase over the beacon, which pulses on its waypoint while
 * the holodisk's location is known and it is not yet recovered.
 */
function drawHolodisk(scene: ObjectsContext, object: SpaceObject, point: Vec): void {
  const flight = scene.model.state.flight;
  const art = scene.holodiskArt!;
  const beacon = scene.beaconArt;
  if (
    beacon &&
    flight &&
    holodiskWaypoint(scene.model.state.progress[flight.galaxy].holodisk, [object])
  ) {
    // A light field holds the beacon on its lit A frame, with no pulse.
    const row = blinkRow(
      beacon,
      scene.reducedMotion || Boolean(scene.fieldLight ?? scene.light),
      scene.time.now,
    );
    objectSprite(scene, beaconKey(object.id), row.id)
      .setDisplaySize(row.displayWidth!, row.displayHeight!)
      .setOrigin(row.pivot.x, row.pivot.y)
      .setPosition(point.x, point.y)
      .setDepth(1.5);
  }
  const frame = holodiskFrame(
    art,
    scene.reducedMotion,
    loopPhase(object.id, art.loopMs),
    scene.time.now,
  );
  const sprite = objectSprite(scene, object.id, art.asset.id, frame)
    .setDisplaySize(art.asset.displayWidth!, art.asset.displayHeight!)
    .setOrigin(art.asset.pivot.x, art.asset.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(playDepth(point.y));
  keylineSprite(scene, "holodisk", object.id, sprite);
}

/**
 * The ammo pack's cartridge clip, its glint looping from rest from when the pack first draws;
 * reduced motion holds rest. On a light field it draws over its ink keyline.
 */
function drawAmmoPack(scene: ObjectsContext, object: SpaceObject, point: Vec): void {
  const art = scene.ammoPackArt!;
  const since = scene.pickupSeen.get(object.id) ?? scene.time.now;
  scene.pickupSeen.set(object.id, since);
  const frame = ammoPackFrame(art, scene.reducedMotion, scene.time.now - since);
  const sprite = objectSprite(scene, object.id, art.asset.id, frame)
    .setDisplaySize(art.asset.displayWidth!, art.asset.displayHeight!)
    .setOrigin(art.asset.pivot.x, art.asset.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(playDepth(point.y));
  keylineSprite(scene, "ammoPickup", object.id, sprite);
}

/** A discovery cache stays hidden until Ada first approaches it, then loops its lights. */
function drawCache(scene: ObjectsContext, object: SpaceObject, point: Vec): void {
  const flight = scene.model.state.flight!;
  const art = scene.cacheArt!;
  if (scene.litFlight !== flight.seed) {
    scene.litFlight = flight.seed;
    scene.litCaches.clear();
  }
  if (cacheApproached(CONTENT.tuning.approachRadius, flight.player, object)) {
    scene.litCaches.add(object.id);
  }
  const row = cacheRow(art, scene.litCaches.has(object.id), scene.reducedMotion, scene.time.now);
  const sprite = objectSprite(scene, object.id, row.id)
    .setDisplaySize(row.displayWidth!, row.displayHeight!)
    .setOrigin(row.pivot.x, row.pivot.y)
    .setPosition(point.x, point.y);
  keylineSprite(scene, "discoveryCache", object.id, sprite);
  acknowledgeCacheSprite(scene, sprite, object.id);
}

/**
 * Fallback without the station art: a ring hull and its approach ring, at Talk range, where Use
 * offers Dock.
 */
export function drawStationPlaceholder(scene: ObjectsContext, point: Vec, radius: number): void {
  const ring = CONTENT.tuning.talkRange;
  scene.ink.lineStyle(1, scene.palette.pointOfInterest, 0.35);
  scene.ink.strokeEllipse(point.x, point.y, ring * 2, ring);
  scene.ink.fillStyle(scene.palette.environment);
  scene.ink.lineStyle(2, scene.palette.pointOfInterest);
  scene.ink.fillEllipse(point.x, point.y, radius * 2.4, radius * 1.2);
  scene.ink.strokeEllipse(point.x, point.y, radius * 2.4, radius * 1.2);
}

/**
 * Art's Stardust gem with its glint loop from a per-pickup phase. A released pickup draws from
 * its release time and settles out from its wreck; a rock's appears in place; reduced motion
 * shows the rest frame where it lands.
 */
export function drawStardust(
  scene: ObjectsContext,
  object: SpaceObject,
  point: Vec,
  radius: number,
): void {
  const art = scene.stardustArt;
  const flight = scene.model.state.flight;
  if (flight && !stardustShown(object.release, flight.time)) {
    return;
  }
  const cache = isDiscoveryCache(object);
  if (!art || !flight) {
    scene.ink.fillStyle(scene.palette.active);
    scene.ink.fillCircle(point.x, point.y, radius / 2);
    const shape = {
      center: point,
      filled: true,
      height: radius,
      kind: "ellipse",
      width: radius,
    } as const;
    if (cache) {
      acknowledgeCachePrimitive(scene, scene.ink, shape, object.id);
    }
    return;
  }
  const at = stardustDrawn(
    scene.destruction?.pickups.settleMs ?? 110,
    scene.reducedMotion,
    object.release?.from && scene.project(object.release.from),
    object.release ? (flight.time - object.release.at) * 1000 : 0,
    point,
  );
  const frame = stardustFrame(
    art,
    scene.reducedMotion,
    stardustPhase(object.id, art.loopMs),
    scene.time.now,
  );
  drawPullStreak(scene, flight, object, at);
  const { height, width } = stardustPickupFrameSize(object.amount);
  const sprite = objectSprite(scene, object.id, art.asset.id, frame)
    .setDisplaySize(width, height)
    .setOrigin(art.asset.pivot.x, art.asset.pivot.y)
    .setPosition(at.x, at.y)
    .setDepth(stardustDepth(scene, flight, object));
  keylineSprite(scene, "stardust", object.id, sprite);
  if (cache) {
    acknowledgeCacheSprite(scene, sprite, object.id);
  }
}

/** Lift wreck Stardust just above its fading hull while leaving ordinary drops in their slot. */
function stardustDepth(scene: ObjectsContext, flight: FlightState, object: SpaceObject): number {
  const origin = object.release?.from;
  if (
    scene.reducedMotion &&
    origin &&
    flight.objects.some(
      ({ hp, wreck, x, y }) =>
        hp > 0 &&
        wreck &&
        enemyDefeat(wreck.archetype) &&
        wreck.released &&
        x === origin.x &&
        y === origin.y,
    )
  ) {
    return playDepth(scene.project(origin).y) + 1e-5;
  }
  return 2;
}

/**
 * Art's pull streak behind a Stardust pickup whose centre lies within Ada's tractor radius, the
 * model's pull condition: flat wedges trailing opposite the pull, the keylined ones over ink on
 * a light field; none under reduced motion unless Art's streak allows it.
 */
function drawPullStreak(
  scene: ObjectsContext,
  flight: FlightState,
  object: SpaceObject,
  at: Vec,
): void {
  const streak = PULL_STREAK;
  if (!streak || (scene.reducedMotion && !streak.reducedMotion)) {
    return;
  }
  const delta = worldDelta(flightWorldContext(flight), object, flight.player);
  const gap = Math.hypot(delta.x, delta.y);
  if (gap === 0 || gap > shipTuning(ECONOMY, CONTENT, flight.levels).tractorRadius) {
    return;
  }
  const wedges = pullStreakWedges(streak, toScreen(delta), at);
  const shapes = wedges.map(
    ({ color, points }) =>
      ({ alpha: 1, colour: hexColour(color), kind: "polygon", points }) as const,
  );
  const edges =
    scene.light && LIGHT_FIELD.keylined.includes("stardust")
      ? inkEdges(
          LIGHT_FIELD.ink,
          LIGHT_FIELD.keyline,
          shapes.filter((_, index) => wedges[index]!.keyline),
        )
      : [];
  drawEffect(scene, shapes, edges, scene.ink);
}

/** Draw the last ship pose from the same clock that releases its pickups. */
function drawWreck(scene: ObjectsContext, object: SpaceObject, point: Vec): void {
  const wreck = object.wreck;
  if (!wreck) {
    return;
  }
  const profile = enemyDefeat(wreck.archetype);
  if (!profile) {
    drawWreckPlaceholder(scene, object.id, wreck, point);
    return;
  }
  const id = wreckEnemyId(object.id);
  const key = enemyArtKey(scene, wreck.archetype, id);
  const family = familyOf(scene, key);
  const art = familyArt(scene, wreck.archetype, id);
  if (!art) {
    drawWreckPlaceholder(scene, object.id, wreck, point, profile);
    return;
  }
  const time = wreck.age * 1000;
  const frame = selectEnemyFrame(art, wreck.facing);
  const width = frame.displayWidth ?? 42;
  const heading = frame.directionIndex ?? headingIndex(16, wreck.facing);
  const radians = (heading * 2 * Math.PI) / 16;
  const facing = toScreen({ x: Math.cos(radians), y: Math.sin(radians) });
  const angle = Math.atan2(facing.y, facing.x);
  const data = scene.destruction;
  const frameKey = drawnFrameKey(family, key);
  const shards = family
    ? scene.familyShards.get(family.family)?.get(frameKey)
    : scene.shards?.get(frameKey);

  if (
    !scene.reducedMotion &&
    data &&
    shards &&
    profile.sections < 11 &&
    time >= profile.separateMs
  ) {
    const pivot = { x: frame.pivot.x * frame.width, y: frame.pivot.y * frame.height };
    const scale = width / frame.width;
    const polygons = defeatShardPolygons(
      data,
      shardFamily(family?.family),
      shards,
      profile,
      { heading, pivot, scale, width },
      time,
    );
    const pieces = polygons.flatMap<EffectShape>((polygon) => {
      if (polygon.alpha <= 0) {
        return [];
      }
      const points: Vec[] = [];
      for (let index = 0; index + 1 < polygon.points.length; index += 2) {
        points.push({
          x: point.x + (polygon.points[index]! - pivot.x) * scale,
          y: point.y + (polygon.points[index + 1]! - pivot.y) * scale,
        });
      }
      return [{ alpha: polygon.alpha, colour: polygon.color, kind: "polygon", points }];
    });
    drawEffect(scene, pieces, keylineEdges(scene, ["destructionShards"], pieces));
  } else {
    const galaxy = scene.model.state.flight?.galaxy;
    const position = galaxy === undefined ? 1 : ROUTE_POSITION[galaxy];
    const loadout = enemyActorLoadout(wreck.archetype, position, id);
    const mounts = wreck.mounts;
    const sprites = composeEnemy(
      art,
      {
        aim: (mount) =>
          mounts?.find((entry) => entry.id === mount)?.aim ?? wreck.aim ?? wreck.facing,
        empty: (mount) => emptyFrontPort(wreck.archetype, position, id, mount),
        intact: (mount) => mounts?.find((entry) => entry.id === mount)?.intact ?? true,
        position: hullPosition({ archetype: wreck.archetype, id }, position),
        weapon: (mount) => loadout?.get(mount),
      },
      frame,
    );
    if (scene.reducedMotion || time < profile.separateMs) {
      const alpha = scene.reducedMotion ? Math.max(0, 1 - time / profile.durationMs) : 1;
      sprites.forEach((part, index) => {
        const spriteId = partKey(object.id, `hull:${index}`);
        const sprite = wreckSprite(scene, spriteId, part, point, index).setAlpha(alpha);
        keylineSprite(scene, wreck.archetype, spriteId, sprite);
      });
    } else {
      drawHullSections(scene, object.id, point, frame, sprites, profile, time);
    }
  }
  if (!scene.reducedMotion) {
    drawEffect(scene, defeatBursts(profile, time, point, width, angle));
    const core = mainDefeatCore(profile, time, width);
    if (core && data && scene.textures.exists("destruction-flash")) {
      objectSprite(scene, flashKey(object.id), "destruction-flash")
        .setDisplaySize(core.width, (core.width * data.flash.height) / data.flash.width)
        .setPosition(point.x, point.y)
        .setAlpha(core.alpha)
        .setDepth(scene.overlay.depth + 1e-6);
    }
  }
}

function wreckSprite(
  scene: ObjectsContext,
  id: string,
  part: PartSprite<Asset>,
  point: Vec,
  layer: number,
) {
  return objectSprite(scene, id, part.frame.id)
    .setDisplaySize(part.frame.displayWidth!, part.frame.displayHeight!)
    .setOrigin(part.frame.pivot.x, part.frame.pivot.y)
    .setPosition(point.x + part.offset.x, point.y + part.offset.y)
    .setDepth(playDepth(point.y) + layer * 1e-7);
}

interface HullSection {
  readonly angle: number;
  readonly sprite: GameObjects.Image;
}

interface HullFragments {
  readonly bounds: ReturnType<typeof spritesBounds>;
  readonly sections: readonly HullSection[];
}

const HULL_SECTIONS = new WeakMap<GameObjects.Image, HullFragments>();

/** Composite the actual pose before clipping, so each wedge keeps its paint and mounted surfaces. */
function prepareHullSections(
  scene: ObjectsContext,
  objectId: string,
  hull: Asset,
  sprites: readonly PartSprite<Asset>[],
  count: number,
): HullFragments | undefined {
  const bounds = spritesBounds(sprites);
  const hullTexture = scene.textures.getFrame(hull.id);
  const scale = hullTexture.cutWidth / hull.displayWidth!;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((bounds.right - bounds.left) * scale);
  canvas.height = Math.ceil((bounds.bottom - bounds.top) * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return undefined;
  }
  for (const { frame, offset } of sprites) {
    const texture = scene.textures.getFrame(frame.id);
    const width = frame.displayWidth!;
    const height = frame.displayHeight!;
    const picture = framePicture(scene, texture);
    context.drawImage(
      picture.image,
      picture.x,
      picture.y,
      texture.cutWidth,
      texture.cutHeight,
      (offset.x - frame.pivot.x * width - bounds.left) * scale,
      (offset.y - frame.pivot.y * height - bounds.top) * scale,
      width * scale,
      height * scale,
    );
  }
  const center = { x: -bounds.left * scale, y: -bounds.top * scale };
  const reach = Math.hypot(canvas.width, canvas.height) * 2;
  const cuts = heavyDefeatSections(
    context.getImageData(0, 0, canvas.width, canvas.height),
    center,
    count,
  );
  const sections = cuts.flatMap(({ from, to }, index) => {
    const key = partKey(objectId, `section:${index}`);
    const texture = scene.textures.createCanvas(key, canvas.width, canvas.height);
    if (!texture) {
      return [];
    }
    const ink = texture.getContext();
    ink.beginPath();
    ink.moveTo(center.x, center.y);
    ink.arc(center.x, center.y, reach, from, to);
    ink.closePath();
    ink.clip();
    ink.drawImage(canvas, 0, 0);
    texture.refresh();
    filterTexture(scene, key, "linear");
    const sprite = objectSprite(scene, key, key)
      .setOrigin(0)
      .setDisplaySize(canvas.width / scale, canvas.height / scale);
    sprite.once("destroy", () => scene.textures.remove(key));
    return [{ angle: (from + to) / 2, sprite }];
  });
  const result = { bounds, sections };
  const first = sections[0]?.sprite;
  if (first) {
    HULL_SECTIONS.set(first, result);
  }
  return result;
}

function drawHullSections(
  scene: ObjectsContext,
  objectId: string,
  point: Vec,
  hull: Asset,
  sprites: readonly PartSprite<Asset>[],
  profile: DefeatProfile,
  time: number,
): void {
  const width = hull.displayWidth ?? 42;
  const height = hull.displayHeight ?? 42;
  const state = defeatMotion(profile, time);
  const travel = (profile.travel * width * state.drift) / profile.referenceWidth;
  const tint = mixRgb(0xffffff, 0x8f8180, state.progress * 0.55);
  const first = scene.enemySprites.get(partKey(objectId, "section:0"));
  const fragments =
    (first && HULL_SECTIONS.get(first)) ??
    prepareHullSections(scene, objectId, hull, sprites, profile.sections);
  fragments?.sections.forEach(({ angle, sprite }) => {
    sprite
      .setPosition(
        point.x + fragments.bounds.left + Math.cos(angle) * travel,
        point.y + fragments.bounds.top + Math.sin(angle) * travel * 0.7,
      )
      .setDepth(playDepth(point.y))
      .setTint(tint)
      .setAlpha(state.alpha)
      .setVisible(true);
  });
  const alpha = Math.max(0, 1 - state.progress / 0.6);
  if (alpha > 0 && state.drift > 0) {
    const flecks = [0.3, 1.8, 3.3, 5.1].map<EffectShape>((angle) => ({
      alpha,
      at: {
        x: point.x + Math.cos(angle) * (width * 0.09 + travel * 1.5),
        y: point.y + Math.sin(angle) * (height * 0.08 + travel),
      },
      colour: tint,
      kind: "disc",
      radius: width * 0.008,
    }));
    drawEffect(scene, flecks);
  }
}

/** Fallback without shard art: hull fragments flying outward. */
function drawWreckPlaceholder(
  scene: ObjectsContext,
  objectId: string,
  wreck: NonNullable<SpaceObject["wreck"]>,
  point: Vec,
  profile?: DefeatProfile,
): void {
  const timing = ECONOMY.destruction[wreck.archetype];
  const progress = Math.min(1, wreck.age / timing.durationSeconds);
  const size = Math.max(6, ENEMY_SIZE_RATIOS[wreck.archetype] * 10);
  if (profile && scene.reducedMotion) {
    const hull = enemyHull({ ...wreck, id: wreckEnemyId(objectId) });
    const pieces = (hull ?? []).map<EffectShape>((vertices) => ({
      alpha: 1 - progress,
      colour: scene.palette.obstacle,
      kind: "polygon",
      points: vertices.map(({ x, y }) => ({ x: point.x + x, y: point.y + y })),
    }));
    drawEffect(scene, pieces);
    return;
  }
  let spreadX = 1;
  let spreadY = 1;
  if (wreck.hullProfile !== undefined) {
    const { archetype, facing, hullProfile } = wreck;
    const identity = { archetype, facing, id: wreckEnemyId(objectId) };
    const stock = enemyHull(identity)?.flat();
    const profile = enemyHull({ ...identity, hullProfile })?.flat();
    if (stock?.length && profile?.length) {
      const reach = (points: Vec[], axis: keyof Vec) =>
        Math.max(...points.map((vertex) => Math.abs(vertex[axis])));
      spreadX = reach(profile, "x") / (reach(stock, "x") || 1);
      spreadY = reach(profile, "y") / (reach(stock, "y") || 1);
    }
  }
  scene.ink.lineStyle(1.5, scene.palette.obstacle, 1 - progress);
  const sections = profile?.sections ?? 6;
  for (let i = 0; i < sections; i++) {
    const angle = (i * Math.PI * 2) / sections + Math.atan2(wreck.facing.y, wreck.facing.x);
    const reach = size * (0.3 + progress * 1.4);
    const x = point.x + Math.cos(angle) * reach * spreadX;
    const y = point.y + Math.sin(angle) * reach * 0.5 * spreadY;
    scene.ink.lineBetween(
      x - Math.cos(angle + 1) * size * 0.3 * spreadX,
      y - Math.sin(angle + 1) * size * 0.15 * spreadY,
      x + Math.cos(angle + 1) * size * 0.3 * spreadX,
      y + Math.sin(angle + 1) * size * 0.15 * spreadY,
    );
  }
}

export function drawObject(scene: ObjectsContext, object: SpaceObject): void {
  // The admitted site draws the ground wreck, including when a legacy defeat replaced its hull.
  if (
    (object.kind === "enemy" && object.enemy?.disabled && explorationWreckSite(object.id)) ||
    (object.kind === "wreck" && explorationWreckSite(wreckEnemyId(object.id)))
  ) {
    return;
  }
  // A restored wreck can arrive without its live ship having loaded the mount textures.
  const wreck = object.wreck && enemyDefeat(object.wreck.archetype) ? object.wreck : undefined;
  const archetype = object.enemy?.archetype ?? wreck?.archetype;
  const assetKey =
    archetype && enemyArtKey(scene, archetype, wreck ? wreckEnemyId(object.id) : object.enemy?.id);
  const family = (assetKey && familyOf(scene, assetKey)?.family) ?? "coral";
  if (assetKey && !scene.partLoads.has(`${family}:${assetKey}`)) {
    loadEnemyParts(scene, assetKey);
  }
  const point = scene.project(object);
  const ratio = archetype ? ENEMY_SIZE_RATIOS[archetype] : undefined;
  const radius = ratio
    ? Math.max(object.radius, ratio * CONTENT.tuning.flight.shipRadius * 2)
    : object.radius;
  // A crystal rock draws its plain rock's variant, whose crystals may stick out of it.
  const rock = object.asteroid
    ? rockArt(
        drawnRockId(scene.asteroidArt.crystals, {
          asteroid: object.asteroid,
          crystals: object.crystals,
        }),
      )
    : undefined;
  // Art's rocks reach past their footprint; cull by the drawn silhouette's reach.
  const reach = Math.max(radius, drawnSilhouette(object)?.reach ?? 0);
  if (
    point.x < -reach - 60 ||
    point.y < -reach - 60 ||
    point.x > SCREEN.width + reach + 60 ||
    point.y > SCREEN.height + reach + 60
  ) {
    return;
  }
  const color = spaceObjectColor(scene.palette, object);
  scene.ink.lineStyle(1.5, color);
  scene.ink.fillStyle(scene.palette.environment);
  switch (object.kind) {
    case "destination":
      drawDestination(scene, object, point, radius);
      break;
    case "station":
      drawStation(scene, object, point, radius);
      break;
    case "wreck":
      drawWreck(scene, object, point);
      break;
    case "hazard":
      scene.ink.strokeCircle(point.x, point.y, radius);
      recordPoiArtTop(scene, object.id, point.y - radius - 0.75);
      scene.ink.lineBetween(
        point.x - radius / 2,
        point.y - radius / 2,
        point.x + radius / 2,
        point.y + radius / 2,
      );
      scene.ink.lineBetween(
        point.x + radius / 2,
        point.y - radius / 2,
        point.x - radius / 2,
        point.y + radius / 2,
      );
      break;
    case "enemy":
      drawEnemy(scene, point, object);
      break;
    case "pickup":
      if (scene.cacheArt && isDiscoveryCache(object)) {
        drawCache(scene, object, point);
        break;
      }
      if (carriesStardust(object)) {
        drawStardust(scene, object, point, radius);
        break;
      }
      if (scene.ammoPackArt && object.ammoPack) {
        drawAmmoPack(scene, object, point);
        break;
      }
      if (scene.light && object.upgrade && LIGHT_FIELD.keylined.includes("upgradePickup")) {
        // The square's ink keyline: a stroke 2 keyline wider on the same path.
        scene.ink.lineStyle(1.5 + 2 * LIGHT_FIELD.keyline, LIGHT_FIELD.ink);
        scene.ink.strokeRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
        scene.ink.lineStyle(1.5, color);
      }
      if (object.role === "cargo" && scene.textures.exists("ore-nugget")) {
        // Five ore uses the shared larger footprint, a scale of the same frame.
        const { height, width } = orePickupFrameSize(object.amount);
        keylineSprite(
          scene,
          "orePickup",
          object.id,
          objectSprite(scene, object.id, "ore-nugget")
            .setDisplaySize(width, height)
            .setOrigin(0.5)
            .setPosition(point.x, point.y)
            .setDepth(playDepth(point.y)),
        );
        break;
      }
      scene.ink.strokeRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
      recordPoiArtTop(scene, object.id, point.y - radius - 0.75);
      if (object.role === "cargo") {
        scene.ink.fillStyle(color);
        scene.ink.fillCircle(point.x, point.y, radius / 3);
      } else if (object.upgrade) {
        drawUpgradeChevrons(scene, object, point);
      }
      break;
    case "rock":
    case "debris": {
      if (object.kind === "debris" && drawTravelingDebris(scene, object, point)) {
        break;
      }
      if (rock) {
        drawAsteroidSprite(scene, object, point, rock);
        break;
      }
      scene.ink.fillEllipse(point.x, point.y, radius * 2, radius * 1.4);
      scene.ink.strokeEllipse(point.x, point.y, radius * 2, radius * 1.4);
      recordPoiArtTop(scene, object.id, point.y - radius * 0.7 - 0.75);
      if (object.kind === "rock") {
        const detail = sceneryDetail(object.id);
        scene.ink.lineStyle(1, scene.palette.environmentDetail);
        scene.ink.strokePoints(
          detail.outline.map(
            (at) => new PhaserMath.Vector2(point.x + at.x * radius, point.y + at.y * radius),
          ),
          true,
        );
        for (const [start, end] of detail.seams) {
          scene.ink.lineBetween(
            point.x + start.x * radius,
            point.y + start.y * radius,
            point.x + end.x * radius,
            point.y + end.y * radius,
          );
        }
      }
      break;
    }
  }
}

/**
 * Art's rock at its pivot, in the spin frame for flight time, sorted by pivot screen y; a
 * drifting rock trails its stone chips (art/asteroids.md "Drift cue").
 */
export function drawAsteroidSprite(
  scene: ObjectsContext,
  object: SpaceObject,
  point: Vec,
  art: AsteroidArt,
  scale = 1,
): void {
  const flight = scene.model.state.flight!;
  const frame =
    object.stillFrame ??
    rockFrame(art, flight.seed, scene.reducedMotion, object.id, flight.time, object.spinStart);
  const texture = rockFrameTexture(scene, art, frame);
  if (!texture) {
    drawAsteroid(scene, point, footprintOutline(art, frame), scale);
    return;
  }
  const sprite = objectSprite(scene, object.id, texture)
    .setOrigin(art.pivot.x, art.pivot.y)
    .setDisplaySize(art.display.width * scale, art.display.height * scale)
    .setPosition(point.x, point.y)
    .setDepth(rockPassing(object) ? passingRockDepth(point.y) : playDepth(point.y));
  keylineSprite(scene, "asteroid", object.id, sprite);
  // A field draws nothing but its rocks, so the first one in view identifies it.
  const field = oreFieldOfRock(object);
  if (field) {
    acknowledgePointTarget(scene, point, field);
  }
  const velocity = object.orbit ? object.velocity : undefined;
  if (!velocity) {
    return;
  }
  // The reverse drift, projected to screen.
  const behind = { x: velocity.y - velocity.x, y: -(velocity.x + velocity.y) / 2 };
  for (const chip of driftChips(art, flight.seed, frame, object.id, behind)) {
    scene.ink.fillStyle(hexColour(scene.asteroidArt!.stone[1]!), chip.alpha);
    scene.ink.fillRect(
      point.x + chip.x - chip.size / 2,
      point.y + chip.y - chip.size / 2,
      chip.size,
      chip.size,
    );
  }
}

/** A rock whose frame has not loaded: its footprint in shadow stone, outlined on the union. */
export function drawAsteroid(
  scene: ObjectsContext,
  point: Vec,
  outline: AsteroidOutline,
  scale = 1,
): void {
  const stone = scene.asteroidArt.stone;
  scene.ink.fillStyle(hexColour(stone.at(-1)!));
  for (const part of outline.parts) {
    scene.ink.fillPoints(
      part.map((at) => new PhaserMath.Vector2(point.x + at.x * scale, point.y + at.y * scale)),
      true,
    );
  }
  scene.ink.lineStyle(1.5, hexColour(stone[1]!));
  for (const [start, end] of outline.edges) {
    scene.ink.lineBetween(
      point.x + start.x * scale,
      point.y + start.y * scale,
      point.x + end.x * scale,
      point.y + end.y * scale,
    );
  }
}
