// Drawing story ships, currents, Whirlpool projects, landmarks, tows and jobs.
// Functions over the scene's WorldContext.
import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { Math as PhaserMath, type Scene } from "phaser";

import {
  boundsOnScreen,
  buoyFrame,
  buoyPlaces,
  craftFrame,
  craftHeading,
  dots,
  type EffectShape,
  enemyJetTriangles,
  frameBounds,
  glintFrame,
  glintPing,
  hubBuoyKey,
  hubStoryKey,
  type JobFrame,
  type LandmarkMotion,
  landmarkMotionFrame,
  LIGHT_FIELD,
  nebulaTint,
  nurseryFrame,
  partKey,
  playDepth,
  poolRings,
  revealAlpha,
  selectEnemyFrame,
  spriteOwner,
  stationFrame,
  strandedCraftId,
  streakMarks,
  TOW_DEPTH,
  towClamp,
  towCurve,
  type TowLine,
  towOffset,
  whalesCurrent,
} from "../art/index.ts";
import { CURRENTS } from "../data/galaxyFeatures.ts";
import { type GalaxyLandmarkKind, JOB_TUNING } from "../data/jobs.ts";
import { SCREEN, WIDEST_VIEW } from "../data/screen.ts";
import { CARTWHEEL_STORY_SHIPS, STORY_SHIP_CRAFT } from "../data/storyShips.ts";
import type { Vec } from "../data/types.ts";
import { COLOURS } from "../data/uiColours.ts";
import { laneLamps } from "../model/andromeda/index.ts";
import {
  chartingDashesNear,
  drawnHeading,
  drawnStoryShips,
  type FlightState,
  flowFraction,
  worldCurrentsNear,
} from "../model/index.ts";
import { flightWorldContext, worldPoint } from "../model/world/index.ts";
import type { GameScene } from "./scene.ts";
import { drawAndromedaLaneCourier, drawFollowingLostShip } from "./sceneAndromeda.ts";
import {
  drawCraftJets,
  drawPulse,
  keylineEdges,
  keylineReach,
  keylineSprite,
  recordPoiSpriteTop,
} from "./sceneHud.ts";
import {
  REDUCED_FADE_SECONDS,
  RESCUE_GLIDE_SECONDS,
  type RescueHandoffDisplay,
  rescueHandoffSeconds,
} from "./sceneRescueHandoff.ts";
import { EXPLORATION_WRECK_DEPTH, LANDMARK_DEPTH, STORY_SHIP } from "./sceneShared.ts";
import { objectSprite } from "./sceneSprites.ts";
import { acknowledgePrimitiveTarget, recordPoiArtTop } from "./sceneTargetMarkers.ts";

/** The scene state and methods this module's functions use. */
export type WorldContext = Partial<Pick<GameScene, "fieldLight">> &
  Scene &
  Pick<
    GameScene,
    | "add"
    | "asteroidArt"
    | "backdropRules"
    | "backdrops"
    | "buoyArt"
    | "buoySprites"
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
    | "craftJets"
    | "craftJetsDrawn"
    | "enemyJets"
    | "enemySprites"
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
    | "glintSprite"
    | "hubArt"
    | "indicatorInk"
    | "ink"
    | "lampLight"
    | "explorationWreckInk"
    | "jobArt"
    | "keyed"
    | "keylines"
    | "landmarkSprites"
    | "landmarksDrawn"
    | "light"
    | "load"
    | "loads"
    | "manifest"
    | "warpCover"
    | "model"
    | "overlay"
    | "paintAssets"
    | "paintLoads"
    | "palette"
    | "partAssets"
    | "partLoads"
    | "project"
    | "projectArt"
    | "quantum"
    | "rasters"
    | "settingsOpen"
    | "reducedMotion"
    | "reveals"
    | "rockQueued"
    | "rockRequests"
    | "scale"
    | "shell"
    | "shipAssets"
    | "silhouettes"
    | "strandedCraft"
    | "streakSpec"
    | "textures"
    | "time"
    | "towInk"
    | "towLine"
    | "friendTowSprite"
    | "towSprite"
    | "trailArt"
    | "useCallout"
    | "whaleArt"
    | "whaleRequests"
    | "whalesCurrentFor"
    | "whirlpoolProjects"
  >;

/**
 * Draw the repaired Andromeda lane courier and Cartwheel's hub traffic. Cartwheel craft
 * use the closest authored heading and fall back to vector darts during loading.
 */
export function drawStoryShips(scene: WorldContext, flight: FlightState): void {
  if (flight.galaxy === 5) {
    drawAndromedaLaneCourier(scene, flight);
    drawFollowingLostShip(scene, flight);
    return;
  }
  const hub =
    flight.galaxy === CARTWHEEL_STORY_SHIPS.galaxy
      ? flight.objects.find((object) => object.kind === "destination" && object.id === "hub")
      : undefined;
  if (!hub) {
    return;
  }
  if (scene.buoyArt) {
    for (const [group, offset] of Object.entries(CARTWHEEL_STORY_SHIPS.buoys)) {
      const at = { x: hub.x + offset.x, y: hub.y + offset.y };
      const point = scene.project(at);
      const frame = stationFrame(scene.buoyArt, scene.reducedMotion, scene.time.now);
      const key = hubBuoyKey(hub.id, group);
      const sprite = objectSprite(scene, key, frame.id)
        .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
        .setOrigin(frame.pivot.x, frame.pivot.y)
        .setPosition(point.x, point.y)
        .setDepth(playDepth(point.y));
      keylineSprite(scene, "mooringBuoy", key, sprite, undefined, null);
    }
  }
  const progress = scene.model.state.progress[flight.galaxy];
  for (const { at: place, heading: facing, id, thrust } of drawnStoryShips(hub, progress, flight)) {
    const point = scene.project(place);
    const art = scene.craftArt.get(STORY_SHIP_CRAFT[id]);
    if (art) {
      const frame = selectEnemyFrame(art, facing);
      const key = hubStoryKey(hub.id, id);
      const depth = playDepth(point.y);
      const sprite = objectSprite(scene, key, frame.id)
        .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
        .setOrigin(frame.pivot.x, frame.pivot.y)
        .setPosition(point.x, point.y)
        .setDepth(depth);
      keylineSprite(scene, "storyCraft", key, sprite, depth - 2e-6, null);
      drawCraftJets(scene, "storyCraft", key, point, depth, enemyJetTriangles(art, frame, thrust));
      continue;
    }
    const heading = drawnHeading(facing);
    const at = (along: number, across: number) =>
      scene.project({
        x: place.x + heading.x * along - heading.y * across,
        y: place.y + heading.y * along + heading.x * across,
      });
    const nose = at(10, 0);
    const left = at(-8, 7);
    const right = at(-8, -7);
    scene.ink.fillStyle(id === "blocker" ? STORY_SHIP.blocker : STORY_SHIP.hull);
    scene.ink.fillTriangle(nose.x, nose.y, left.x, left.y, right.x, right.y);
    scene.ink.lineStyle(1, scene.palette.environmentDetail);
    scene.ink.strokeTriangle(nose.x, nose.y, left.x, left.y, right.x, right.y);
  }
}

/**
 * Whirlpool's current streaks from Art's spec (currentStreaks.ts): filled darts on the world
 * plane in each lane, moving with the lane's flow and stepping in size and alpha with it, on the
 * field above the specks and backdrop rocks and below every play object.
 */
export function drawCurrents(scene: WorldContext, flight: FlightState): void {
  const spec = scene.streakSpec;
  if (!spec) {
    return;
  }
  const reach = Math.max(SCREEN.width, SCREEN.height) * 1.5;
  const color = hexColour(spec.color);
  const margin = 24;
  const near = (point: Vec) => {
    const at = scene.project(point);
    return (
      at.x > -margin &&
      at.y > -margin &&
      at.x < SCREEN.width + margin &&
      at.y < SCREEN.height + margin
    );
  };
  // The flight's chart places the bands where worldFlowAt carries Ada.
  const world = flightWorldContext(flight);
  for (const current of worldCurrentsNear(world, flight.galaxy, reach, flight.player)) {
    // Each band is drawn at its image nearest Ada, across the periodic seam.
    const first = current.points[0]!;
    const last = current.points.at(-1)!;
    const centre = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
    const image = worldPoint(world, flight.player, centre);
    const local = (point: Vec): Vec => ({
      x: point.x + image.x - centre.x,
      y: point.y + image.y - centre.y,
    });
    const marks = streakMarks(
      spec,
      current,
      CURRENTS.peakFlow,
      (arc, offset) => flowFraction(current, arc, offset),
      flight.time,
      scene.reducedMotion,
      (point) => near(local(point)),
    );
    for (const mark of marks) {
      scene.ink.fillStyle(color, mark.alpha);
      scene.ink.fillPoints(
        mark.points.map((point) => {
          const at = scene.project(local(point));
          return new PhaserMath.Vector2(at.x, at.y);
        }),
        true,
      );
    }
  }
}

/** Paints four corners round `at` as two triangles. */
function fillQuad(ink: WorldContext["ink"], at: Vec, corners: readonly number[]): void {
  const [ax, ay, bx, by, cx, cy, dx, dy] = corners as readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  ink.fillTriangle(at.x + ax, at.y + ay, at.x + bx, at.y + by, at.x + cx, at.y + cy);
  ink.fillTriangle(at.x + ax, at.y + ay, at.x + cx, at.y + cy, at.x + dx, at.y + dy);
}

/** Screen px past the play view, on each axis, within which a mark can still show. */
const LAMP_MARK_REACH = {
  x: (WIDEST_VIEW.width - SCREEN.width) / 2 + 30,
  y: (WIDEST_VIEW.height - SCREEN.height) / 2 + 30,
};

/**
 * The marks on the ground round each lit lamp of Andromeda's lanes (art/andromeda.md "Edge of the
 * light"), below every play object.
 */
export function drawLampLights(
  scene: Pick<WorldContext, "ink" | "lampLight" | "project">,
  flight: FlightState,
): void {
  const light = scene.lampLight;
  if (!light) {
    return;
  }
  const world = flightWorldContext(flight);
  for (const lamp of laneLamps(flight)) {
    if (!lamp.lit) {
      continue;
    }
    const at = scene.project(worldPoint(world, flight.player, lamp));
    // The ring reaches at most a view and a half from its lamp.
    if (Math.abs(at.x) > 2 * SCREEN.width || Math.abs(at.y) > 2 * SCREEN.height) {
      continue;
    }
    for (const part of ["rim", "fill"] as const) {
      scene.ink.fillStyle(hexColour(light[part]));
      for (const mark of light.marks) {
        const x = at.x + mark.rim[0]!;
        const y = at.y + mark.rim[1]!;
        if (
          x > -LAMP_MARK_REACH.x &&
          y > -LAMP_MARK_REACH.y &&
          x < SCREEN.width + LAMP_MARK_REACH.x &&
          y < SCREEN.height + LAMP_MARK_REACH.y
        ) {
          fillQuad(scene.ink, at, mark[part]);
        }
      }
    }
  }
}

/** The charting line: the galaxy map's own colours for the circle, 2 px over 4 px of ink. */
const CHARTING_LINE = {
  alpha: 0.8,
  colour: hexColour(COLOURS.supporting),
  ink: LIGHT_FIELD.ink,
  inkWidth: 4,
  width: 2,
} as const;

/**
 * The dashed line of the charting circle (gameplay/rules.md "Charting line"), on the field below
 * every play object. Nothing in the model knows of it, so it never collides, marks or maps.
 */
export function drawChartingLine(
  scene: Pick<WorldContext, "ink" | "project">,
  flight: Pick<FlightState, "player">,
): void {
  const { alpha, colour, ink, inkWidth, width } = CHARTING_LINE;
  const dashes = chartingDashesNear(flight.player).map(
    ([from, to]) => [scene.project(from), scene.project(to)] as const,
  );
  for (const [size, tint] of [
    [inkWidth, ink],
    [width, colour],
  ] as const) {
    scene.ink.lineStyle(size, tint, alpha);
    for (const [from, to] of dashes) {
      scene.ink.lineBetween(from.x, from.y, to.x, to.y);
    }
  }
}

/**
 * Whirlpool's funded world changes (art/whirlpool.md "Project world changes"): the nursery
 * beacon at the family with its light pool on the field below every play object, and the
 * current-map buoys along both edges of the whales' current. Both are passable decoration. A
 * change not yet revealed stays unseen until the first frame its site is on screen in live
 * flight, then fades in (reduced motion cuts).
 */
export function drawWhirlpoolProjects(scene: WorldContext, flight: FlightState): void {
  const art = scene.whirlpoolProjects;
  const family = flight.objects.find(
    (object) => object.kind === "destination" && object.id === "family",
  );
  if (!art || !family) {
    pruneBuoys(scene, new Set());
    return;
  }
  const funded = new Map(
    scene.model.worldChanges(flight.galaxy).map((change) => [change.project, change]),
  );
  const now = scene.flightClock;
  const revealMs = scene.projectArt?.revealMs ?? 0;
  // A funded change's opacity scene frame, recording its reveal the first frame its site shows;
  // undefined while it stays unseen.
  const alphaOf = (project: string, onScreen: boolean): number | undefined => {
    const change = funded.get(project);
    if (!change) {
      return undefined;
    }
    if (!change.revealed) {
      if (!onScreen || !scene.flightLive) {
        return undefined;
      }
      scene.model.revealWorldChange(flight.galaxy, project);
      if (!scene.reducedMotion) {
        scene.reveals.set(project, now);
      }
    }
    const start = scene.reveals.get(project);
    if (start === undefined) {
      return 1;
    }
    if (now - start >= revealMs) {
      scene.reveals.delete(project);
      return 1;
    }
    return revealAlpha(revealMs, now - start);
  };
  const beacon = art.nurseryBeacon;
  if (beacon) {
    const index = nurseryFrame(art, beacon, scene.reducedMotion, scene.time.now);
    const frame = beacon.frames[index];
    const point = scene.project({ x: family.x + beacon.offset.x, y: family.y + beacon.offset.y });
    const rings = poolRings(beacon, family, index);
    const pool = scene.project(rings[0]!.centre);
    // The outermost ring bounds the pool, which reaches past the lantern.
    const reach = Math.max(...rings.map(({ radius }) => radius));
    const onScreen =
      boundsOnScreen(SCREEN, point, frameBounds(frame)) ||
      boundsOnScreen(SCREEN, pool, {
        bottom: reach / Math.SQRT2,
        left: -reach * Math.SQRT2,
        right: reach * Math.SQRT2,
        top: -reach / Math.SQRT2,
      });
    const alpha = alphaOf("nurseryBeacon", onScreen);
    if (alpha !== undefined) {
      const color = hexColour(beacon.pool.color);
      for (const ring of rings) {
        scene.ink.fillStyle(color, ring.alpha * alpha);
        // A world circle on the projected plane: sqrt 2 r across and r / sqrt 2 down.
        scene.ink.fillEllipse(
          pool.x,
          pool.y,
          2 * Math.SQRT2 * ring.radius,
          Math.SQRT2 * ring.radius,
        );
      }
      const key = partKey(family.id, "nurseryBeacon");
      const sprite = objectSprite(scene, key, frame.id)
        .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
        .setOrigin(frame.pivot.x, frame.pivot.y)
        .setPosition(point.x, point.y)
        .setDepth(playDepth(point.y))
        .setAlpha(alpha);
      // The lantern comes and goes beside the family, so it never lifts the family's pin.
      keylineSprite(scene, "nurseryBeacon", key, sprite, undefined, null);
    }
  }
  const buoys = art.currentBuoys;
  const drawn = new Set<string>();
  if (buoys) {
    const world = flightWorldContext(flight);
    if (
      scene.whalesCurrentFor?.family.x !== family.x ||
      scene.whalesCurrentFor.family.y !== family.y
    ) {
      scene.whalesCurrentFor = {
        current: whalesCurrent(world, flight.galaxy, family),
        family: { x: family.x, y: family.y },
      };
    }
    const current = scene.whalesCurrentFor.current;
    const visible = current
      ? buoyPlaces(buoys, current)
          .map((place) => ({
            ...place,
            frame:
              buoys.frames[buoyFrame(art, buoys, place.k, scene.reducedMotion, scene.time.now)],
            // Each buoy stands at its image nearest Ada, across the periodic seam.
            screen: scene.project(worldPoint(world, flight.player, place.point)),
          }))
          .filter(({ frame, screen }) => boundsOnScreen(SCREEN, screen, frameBounds(frame)))
      : [];
    const alpha = alphaOf("currentBuoys", visible.length > 0);
    for (const { frame, k, screen, side } of alpha === undefined ? [] : visible) {
      const key = `${current!.id}:${side}:${k}`;
      drawn.add(key);
      let sprite = scene.buoySprites.get(key);
      if (!sprite) {
        sprite = scene.add.image(0, 0, frame.id);
        scene.buoySprites.set(key, sprite);
      }
      sprite
        .setTexture(frame.id)
        .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
        .setOrigin(frame.pivot.x, frame.pivot.y)
        .setPosition(screen.x, screen.y)
        .setDepth(playDepth(screen.y))
        .setAlpha(alpha!)
        .setVisible(true);
      keylineSprite(scene, "currentBuoy", `current-buoy:${key}`, sprite);
    }
  }
  pruneBuoys(scene, drawn);
}

/** Destroys the buoy sprites not drawn this frame. */
function pruneBuoys(scene: WorldContext, drawn: ReadonlySet<string>): void {
  for (const [key, sprite] of scene.buoySprites) {
    if (!drawn.has(key)) {
      sprite.destroy();
      scene.buoySprites.delete(key);
    }
  }
}

/**
 * Landmarks, a rescue's craft on its tow line, the marked Search area and its lost item's glint
 * (gameplay/quests.md, art/jobs.md). Landmarks and the search rim lie on the ground layer under
 * play objects, and Ada flies through the landmarks; a part whose art is missing keeps its
 * placeholder. Exploration wrecks draw under the rocks from the admitted site itself.
 */
export function drawJobs(scene: WorldContext): void {
  const scenery = scene.model.jobScenery;
  const galaxy = scene.model.state.flight?.galaxy;
  const art = scene.jobArt;
  const margin = 200;
  const near = (point: Vec) =>
    point.x >= -margin &&
    point.y >= -margin &&
    point.x <= SCREEN.width + margin &&
    point.y <= SCREEN.height + margin;
  const pulse = scene.reducedMotion ? 0.5 : (scene.time.now / 1200) % 1;
  for (const landmark of scenery.landmarks) {
    const point = scene.project(landmark);
    if (!near(point)) {
      continue;
    }
    const key = landmark.id;
    const kind = landmark.wreck ? "wreck" : landmark.kind;
    if (kind === "nebula" && art?.nebula && galaxy) {
      art.nebula.forEach((layer, index) =>
        drawLandmarkLayer(scene, partKey(key, String(index)), layer.frame, point, index, {
          ...(layer.keyline ? { keyline: layer.keyline } : {}),
          ...(layer.tint ? { tint: nebulaTint(art, galaxy, layer.tint) } : {}),
        }),
      );
    } else if (kind === "wreck" && art?.wreck?.length) {
      art.wreck.forEach((layer, index) =>
        drawLandmarkLayer(scene, partKey(key, String(index)), layer.frame, point, index, {
          ...(layer.keyline ? { keyline: layer.keyline } : {}),
          ...(landmark.wreck ? { depth: EXPLORATION_WRECK_DEPTH } : {}),
        }),
      );
    } else if (kind === "beacon" && art?.beacon) {
      drawLandmarkMotion(scene, key, art.beacon, point);
    } else if (art?.kinds && Object.hasOwn(art.kinds, kind)) {
      // A galaxy's own kind (art/landmarks.md): still layers bottom first, or looping frames.
      const own = art.kinds[kind as GalaxyLandmarkKind]!;
      if ("motion" in own) {
        drawLandmarkMotion(scene, key, own.motion, point);
      } else {
        own.layers.forEach((layer, index) =>
          drawLandmarkLayer(scene, partKey(key, String(index)), layer.frame, point, index, {
            ...(layer.keyline ? { keyline: layer.keyline } : {}),
          }),
        );
      }
    } else if (kind === "nebula") {
      scene.ink.fillStyle(scene.palette.environmentDetail, 0.22);
      scene.ink.fillEllipse(point.x, point.y, 220, 110);
      scene.ink.fillEllipse(point.x + 46, point.y - 16, 130, 64);
      scene.ink.fillEllipse(point.x - 52, point.y + 12, 110, 52);
      for (const [x, y, width, height] of [
        [point.x, point.y, 220, 110],
        [point.x + 46, point.y - 16, 130, 64],
        [point.x - 52, point.y + 12, 110, 52],
      ]) {
        acknowledgePrimitiveTarget(
          scene,
          scene.ink,
          {
            center: { x: x!, y: y! },
            filled: true,
            height: height!,
            kind: "ellipse",
            width: width!,
          },
          key,
          true,
        );
      }
    } else if (kind === "wreck") {
      const ink = landmark.wreck ? scene.explorationWreckInk : scene.ink;
      ink.lineStyle(2, scene.palette.environmentDetail, 0.9);
      const hull = [
        [-34, 4],
        [-10, -12],
        [18, -8],
        [4, 2],
        [30, 12],
        [-6, 16],
      ].map(([x, y]) => new PhaserMath.Vector2(point.x + x!, point.y + y!));
      ink.strokePoints(hull, true);
      acknowledgePrimitiveTarget(
        scene,
        ink,
        { closed: true, filled: false, kind: "path", points: hull, strokeWidth: 2 },
        key,
        true,
      );
    } else {
      scene.ink.fillStyle(scene.palette.pointOfInterest, 0.9);
      scene.ink.fillCircle(point.x, point.y, 4);
      acknowledgePrimitiveTarget(
        scene,
        scene.ink,
        { center: point, filled: true, height: 8, kind: "ellipse", width: 8 },
        key,
        true,
      );
      scene.ink.lineStyle(1, scene.palette.pointOfInterest, 0.7 - pulse * 0.5);
      scene.ink.strokeCircle(point.x, point.y, 10 + pulse * 18);
      acknowledgePrimitiveTarget(
        scene,
        scene.ink,
        {
          center: point,
          filled: false,
          height: 2 * (10 + pulse * 18),
          kind: "ellipse",
          strokeWidth: 1,
          width: 2 * (10 + pulse * 18),
        },
        key,
        true,
        point.y - 28.5,
      );
    }
    if (!scene.settingsOpen) {
      const sprites = [...scene.landmarkSprites].filter(
        ([id, sprite]) => spriteOwner(id) === key && sprite.visible,
      );
      const visible =
        sprites.length > 0
          ? sprites.some(([, sprite]) => {
              const bounds = sprite.getBounds();
              return (
                bounds.right > 0 &&
                bounds.bottom > 0 &&
                bounds.left < SCREEN.width &&
                bounds.top < SCREEN.height
              );
            })
          : point.x >= 0 && point.x <= SCREEN.width && point.y >= 0 && point.y <= SCREEN.height;
      if (visible) {
        scene.model.landmarkDisplayed(landmark.id);
      }
    }
  }
  for (const area of [scenery.area, scenery.friendArea]) {
    if (!area) {
      continue;
    }
    const { radius, x, y } = area;
    const points = Array.from({ length: 96 }, (_, index) => {
      const angle = (index / 96) * Math.PI * 2;
      return scene.project({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius });
    });
    const rim = art?.searchArea;
    if (rim) {
      const spots = dots(points, rim.spacing);
      const dotted = (width: number, colour: number, alpha: number) => {
        scene.ink.fillStyle(colour, alpha);
        for (const { x: px, y: py } of spots) {
          scene.ink.fillCircle(px, py, width / 2);
        }
      };
      // On a light field the dots draw over larger ink ones.
      if (scene.light) {
        dotted(rim.lightInk.width, LIGHT_FIELD.ink, rim.lightInk.alpha);
      }
      dotted(rim.width, scene.palette.pointOfInterest, rim.alpha);
    } else {
      scene.ink.lineStyle(1, scene.palette.pointOfInterest, 0.45);
      scene.ink.strokePoints(
        points.map(({ x: px, y: py }) => new PhaserMath.Vector2(px, py)),
        true,
      );
    }
  }
  if (scenery.craft) {
    drawTow(scene, scenery.craft, scenery.towing);
  }
  const friend = scene.model.friendCraft;
  if (friend) {
    drawTow(scene, friend, friend.towing, 1, "friendTowSprite");
  }
  if (scenery.glint) {
    const glint = scene.project(scenery.glint);
    const sprite = art?.glint;
    if (sprite) {
      const ping = glintPing(sprite, scene.reducedMotion, scene.time.now);
      if (ping) {
        // The ping is on the world plane, under the glint; a light field draws it over ink.
        if (scene.light) {
          scene.ink.lineStyle(sprite.ping.lightInk, LIGHT_FIELD.ink, ping.alpha);
          scene.ink.strokeEllipse(glint.x, glint.y, ping.width, ping.height);
        }
        scene.ink.lineStyle(ping.stroke, scene.palette.pointOfInterest, ping.alpha);
        scene.ink.strokeEllipse(glint.x, glint.y, ping.width, ping.height);
      }
      scene.glintSprite ??= scene.add.image(0, 0, sprite.asset.id);
      const image = scene.glintSprite
        .setTexture(sprite.asset.id, glintFrame(sprite, scene.reducedMotion, scene.time.now))
        .setDisplaySize(sprite.asset.displayWidth!, sprite.asset.displayHeight!)
        .setOrigin(sprite.asset.pivot.x, sprite.asset.pivot.y)
        .setPosition(glint.x, glint.y)
        .setDepth(playDepth(glint.y))
        .setVisible(true);
      if (sprite.keyline) {
        keylineSprite(scene, sprite.keyline, "hunt-glint", image);
      }
      recordPoiSpriteTop(
        scene,
        scenery.glint.id,
        image,
        sprite.keyline ? keylineReach(scene, sprite.keyline) : 0,
      );
    } else {
      const size = 4 + pulse * 4;
      scene.overlay.lineStyle(2, scene.palette.active, 1 - pulse * 0.5);
      scene.overlay.lineBetween(glint.x - size, glint.y, glint.x + size, glint.y);
      scene.overlay.lineBetween(glint.x, glint.y - size, glint.x, glint.y + size);
      // The pin clears the cross at its largest.
      recordPoiArtTop(scene, scenery.glint.id, glint.y - 8 - 1);
    }
  }
}

/**
 * One landmark layer on the ground layer, under every play object: its frame at the landmark's
 * point, multiplied by its galaxy tint, keylined on a light field when its kind is.
 */
/** A moving landmark's current frame, the beacon's or a galaxy kind's, keylined as its kind. */
function drawLandmarkMotion(
  scene: WorldContext,
  key: string,
  motion: LandmarkMotion<JobFrame>,
  point: Vec,
): void {
  const frame = motion.frames[landmarkMotionFrame(motion, scene.reducedMotion, scene.time.now)]!;
  drawLandmarkLayer(scene, key, frame, point, 0, {
    ...(motion.keyline ? { keyline: motion.keyline } : {}),
  });
}

export function drawLandmarkLayer(
  scene: WorldContext,
  key: string,
  frame: JobFrame,
  point: Vec,
  layer: number,
  style: { depth?: number; keyline?: string; tint?: number },
): void {
  let sprite = scene.landmarkSprites.get(key);
  if (!sprite) {
    sprite = scene.add.image(0, 0, frame.id);
    scene.landmarkSprites.set(key, sprite);
  }
  sprite
    .setTexture(frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x, point.y)
    // Leave room for each layer's 2e-6 keyline depth offset above the preceding layer.
    .setDepth((style.depth ?? LANDMARK_DEPTH) + layer * 3e-6)
    .setVisible(true);
  if (style.tint === undefined) {
    sprite.clearTint();
  } else {
    sprite.setTint(style.tint);
  }
  scene.landmarksDrawn.add(key);
  if (style.keyline) {
    keylineSprite(scene, style.keyline, key, sprite);
  } else {
    recordPoiSpriteTop(scene, spriteOwner(key), sprite, 0);
  }
}

/**
 * A rescue's craft facing Ada, and its tow line while attached: the flight's galaxy's stranded
 * craft, keylined on a light field, on its layer above every play object (TOW_DEPTH), and Art's
 * cable, else the placeholder ellipse and line.
 */
export function drawTow(
  scene: WorldContext,
  craft: Vec & { readonly id?: string; readonly item: string },
  towing: boolean,
  alpha = 1,
  slot: "friendTowSprite" | "towSprite" = "towSprite",
): void {
  const flight = scene.model.state.flight!;
  const point = scene.project(craft);
  const id = strandedCraftId(flight.galaxy, craft.item);
  const art = id === undefined ? undefined : scene.strandedCraft.get(flight.galaxy)?.get(id);
  const heading = craftHeading(craft, flight.player);
  const frame = art && craftFrame(art, heading, scene.reducedMotion, scene.time.now);
  const offset = art && frame ? towOffset(art, frame, heading) : { x: 0, y: 0 };
  if (towing) {
    const ship = scene.project(flight.player);
    if (scene.towLine) {
      drawTowLine(scene, scene.towLine, flight, craft, offset);
    } else {
      scene.ink.lineStyle(1, scene.palette.pointOfInterest, 0.8);
      scene.ink.lineBetween(ship.x, ship.y, point.x, point.y);
    }
  }
  if (frame) {
    const sprite = scene[slot];
    sprite
      .setTexture(frame.id)
      .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
      .setOrigin(frame.pivot.x, frame.pivot.y)
      .setPosition(point.x, point.y)
      .setDepth(TOW_DEPTH)
      .setAlpha(alpha)
      .setVisible(true);
    keylineSprite(scene, "strandedCraft", slot, sprite);
    if (craft.id) {
      recordPoiSpriteTop(scene, craft.id, sprite, keylineReach(scene, "strandedCraft"));
    }
    return;
  }
  scene.ink.fillStyle(scene.palette.environmentDetail, alpha);
  scene.ink.fillEllipse(point.x, point.y, 22, 12);
  scene.ink.lineStyle(1, scene.palette.active, alpha * 0.9);
  scene.ink.strokeEllipse(point.x, point.y, 22, 12);
  if (craft.id) {
    recordPoiArtTop(scene, craft.id, point.y - 6.5);
  }
}

export function drawRescueHandoff(scene: GameScene, display: RescueHandoffDisplay): void {
  const { flight, handoff, started } = display;
  if (scene.model.state.flight !== flight) {
    return;
  }
  const age = flight.time - started;
  if (age < 0 || age >= rescueHandoffSeconds(scene.reducedMotion)) {
    return;
  }
  const world = flightWorldContext(flight);
  const from = worldPoint(world, flight.player, handoff.craft);
  if (scene.reducedMotion) {
    drawTow(scene, { ...from, item: handoff.craft.item }, false, 1 - age / REDUCED_FADE_SECONDS);
    return;
  }
  const to = worldPoint(world, from, handoff.recipient);
  if (age < RESCUE_GLIDE_SECONDS) {
    const fraction = Math.min(1, age / RESCUE_GLIDE_SECONDS);
    const point: Vec = {
      x: lerp(from.x, to.x, fraction),
      y: lerp(from.y, to.y, fraction),
    };
    drawTow(scene, { ...point, item: handoff.craft.item }, false);
    return;
  }
  const pulse = { ...to, age: age - RESCUE_GLIDE_SECONDS, kind: "teleport" as const };
  if (scene.light) {
    drawPulse(scene, LIGHT_FIELD.keyline, pulse);
  }
  drawPulse(scene, 0, pulse);
}

/**
 * The cable from Ada's pivot to the craft's tow point, `offset` display px from its pivot:
 * Art's layered stroke with round joins and caps, over an ink stroke on a light field, and the
 * clamp block at the craft end with its lit face, taking the ink keyline on a light field.
 */
function drawTowLine(
  scene: WorldContext,
  line: TowLine,
  flight: NonNullable<typeof scene.model.state.flight>,
  craft: Vec,
  offset: Vec,
): void {
  const curve = towCurve(JOB_TUNING.tow.line, flight.velocity, flight.player, craft);
  // The craft end moves onto the tow point, the offset easing in along the line.
  const points = curve.map((world, index) => {
    const at = scene.project(world);
    const t = index / (curve.length - 1);
    return { x: at.x + offset.x * t, y: at.y + offset.y * t };
  });
  const strokes = [
    ...(scene.light ? [{ color: LIGHT_FIELD.ink, width: line.lightInk }] : []),
    ...line.layers.map(({ color, width }) => ({ color: hexColour(color), width })),
  ];
  for (const { color, width } of strokes) {
    scene.towInk.lineStyle(width, color, 1);
    scene.towInk.strokePoints(
      points.map((point) => new PhaserMath.Vector2(point.x, point.y)),
      false,
    );
    scene.towInk.fillStyle(color, 1);
    for (const point of points) {
      scene.towInk.fillCircle(point.x, point.y, width / 2);
    }
  }
  const { block, face } = towClamp(line.clamp, points);
  const shapes: EffectShape[] = [
    { alpha: 1, colour: hexColour(line.clamp.color), kind: "polygon", points: block },
    { alpha: 1, colour: hexColour(line.clamp.face.color), kind: "polygon", points: face },
  ];
  // The block's keyline: its ink silhouette and round ink strokes along its edges.
  for (const shape of [...keylineEdges(scene, ["towClamp"], shapes.slice(0, 1)), ...shapes]) {
    if (shape.kind === "polygon") {
      scene.towInk.fillStyle(shape.colour, shape.alpha);
      scene.towInk.fillPoints(
        shape.points.map((point) => new PhaserMath.Vector2(point.x, point.y)),
        true,
      );
    } else if (shape.kind === "line") {
      scene.towInk.lineStyle(shape.width, shape.colour, shape.alpha);
      scene.towInk.lineBetween(shape.from.x, shape.from.y, shape.to.x, shape.to.y);
      scene.towInk.fillStyle(shape.colour, shape.alpha);
      scene.towInk.fillCircle(shape.from.x, shape.from.y, shape.width / 2);
      scene.towInk.fillCircle(shape.to.x, shape.to.y, shape.width / 2);
    }
  }
}
