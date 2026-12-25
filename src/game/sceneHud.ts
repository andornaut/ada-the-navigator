// Drawing the in-world HUD: the Use callout, edge markers, indicators, feedback and keylines.
// Functions over the scene's HudContext.
import {
  GameObjects,
  Math as PhaserMath,
  type Renderer,
  ScaleModes,
  type Scene,
  Scenes,
  Textures,
} from "phaser";

import {
  alphaTopRow,
  type EffectShape,
  type FeedbackPulse,
  inkEdges,
  type JetTriangle,
  joinsJets,
  KEYLINE_ALPHA,
  keylineOffsets,
  keylineWidth,
  LIGHT_FIELD,
  loopTop,
  spriteOwner,
  thresholdSilhouette,
  USE_CALLOUT_DEPTH,
} from "../art/index.ts";
import { EMERGENCY_RETURN } from "../data/emergencyReturn.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import {
  activeProvocationPulses,
  explorationWreckId,
  explorationWreckSite,
  type ProvocationPulse,
} from "../model/flight/index.ts";
import type { FlightState } from "../model/index.ts";
import { USE_CALLOUT_FADE_MS, useCalloutAlpha, useCalloutLift } from "../ui/index.ts";
import { createUseCallout } from "./chrome/index.ts";
import { frameAlpha } from "./framePixels.ts";
import type { GameScene } from "./scene.ts";
import { filterTexture } from "./sceneAssets.ts";
import { poiArtTops, recordTargetArtLayer } from "./sceneTargetMarkers.ts";

/** The scene state and methods this module's functions use. */
type HudContext = Partial<Pick<GameScene, "fieldLight">> &
  Scene &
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
    | "trailArt"
    | "useCallout"
    | "whaleArt"
    | "whaleRequests"
    | "whirlpoolProjects"
  >;

/**
 * The Use callout above the target Use acts on (art/destinations.md "Use callout"): the Use
 * disc's symbol (GameModel.useView), O on the pivot's vertical with the same artwork gap as the
 * world marker, fading in and out over 150 ms with cubicOut, at once under reduced motion.
 */
export function drawUseCallout(
  scene: HudContext & Pick<GameScene, "destinationPlaceholderTops" | "landmarkSprites">,
  flight: FlightState | null | undefined,
): void {
  scene.useCallout ??= createUseCallout(scene, scene.rasters.scale).setDepth(USE_CALLOUT_DEPTH);
  const view = flight ? scene.model.useView : undefined;
  const target =
    view?.targetId === undefined
      ? undefined
      : { glyph: view.glyph, id: view.targetId, label: view.label };
  // A loaded object or landmark, a rescue's stranded craft, or the guided calf.
  const findObject = (id: string): Vec | undefined => {
    if (!flight) {
      return undefined;
    }
    const object = flight.objects.find((entry) => entry.id === id && entry.kind !== "enemy");
    if (object) {
      return object;
    }
    const scenery = scene.model.jobScenery;
    return (
      scenery.landmarks.find((entry) => entry.id === id) ??
      (scenery.craft?.id === id ? scenery.craft : undefined) ??
      (id === "activity:calf" ? (scene.model.guidedCalf ?? undefined) : undefined)
    );
  };
  const object = target && findObject(target.id);
  const now = scene.time.now;
  const state = scene.calloutState;
  if (object && target) {
    if (!state.showing || state.id !== target.id) {
      state.edge = state.showing ? now : now - calloutRemaining(scene, now);
      state.showing = true;
      state.id = target.id;
    }
    state.label = target.label;
    scene.useCallout.setFrame(target.glyph);
  } else if (state.showing) {
    state.edge = now - calloutRemaining(scene, now);
    state.showing = false;
  }
  const alpha = useCalloutAlpha(now - state.edge, scene.reducedMotion, state.showing);
  const anchored = object ?? (flight && alpha > 0 ? findObject(state.id) : undefined);
  if (anchored) {
    const point = scene.project(anchored);
    const artTop = poiArtTops(scene, flight ?? null, [state.id])?.get(state.id);
    const top =
      artTop === undefined
        ? (scene.destinationPlaceholderTops.get(state.id) ?? drawnTop(scene, state.id, point))
        : point.y - artTop;
    state.at = { x: point.x, y: point.y - useCalloutLift(top) };
  }
  scene.useCallout
    .setPosition(state.at.x, state.at.y)
    .setAlpha(alpha)
    .setVisible(alpha > 0);
}

/**
 * How far into the opposite fade the callout's current alpha already is, so a reversed fade
 * continues from where it stands: fading in, 1 - (1 - t)^3 = a; fading out, (1 - t)^3 = a.
 */
export function calloutRemaining(scene: HudContext, now: number): number {
  const state = scene.calloutState;
  const alpha = useCalloutAlpha(now - state.edge, scene.reducedMotion, state.showing);
  const t = state.showing ? 1 - Math.cbrt(alpha) : 1 - Math.cbrt(1 - alpha);
  return t * USE_CALLOUT_FADE_MS;
}

/**
 * A drawn object's top in display px above its pivot at `point`: the topmost pixel at alpha 0.5
 * or more over its sprites and every frame they have shown this flight, or of their whole loops
 * (loopTop).
 */
export function drawnTop(
  scene: HudContext & Pick<GameScene, "landmarkSprites">,
  id: string,
  point: Vec,
): number {
  // A wreck site draws no landmark: its frigate wreck, whole or salvaged (drawSalvaged), is what
  // is drawn there.
  let top = Math.max(
    scene.drawnTops.get(id) ?? 0,
    scene.drawnTops.get(explorationWreckId(id)) ?? 0,
  );
  const owns = (key: string) => {
    const owner = spriteOwner(key);
    return owner === id || explorationWreckSite(owner) === id;
  };
  for (const sprites of [scene.enemySprites, scene.landmarkSprites]) {
    for (const [key, sprite] of sprites) {
      if (owns(key) && sprite.visible) {
        const fraction = loopTop(sprite.frame.texture.key) ?? frameTop(scene, sprite.frame);
        const drawn =
          sprite.y - sprite.originY * sprite.displayHeight + fraction * sprite.displayHeight;
        top = Math.max(top, point.y - drawn);
      }
    }
  }
  scene.drawnTops.set(id, top);
  return top;
}

/**
 * The topmost row of a frame with alpha `threshold` (0 to 1) or more, by default 0.5, as a fraction
 * of its height.
 */
export function frameTop(
  scene: Pick<HudContext, "frameTops">,
  frame: Textures.Frame,
  threshold = KEYLINE_ALPHA,
): number {
  const key = `${frame.texture.key}#${String(frame.name)}@${frame.cutWidth}>${threshold}`;
  const known = scene.frameTops.get(key);
  if (known !== undefined) {
    return known;
  }
  const height = Math.max(1, frame.cutHeight);
  const context = alphaContext();
  let row = height;
  if (context) {
    const { data, width } = frameAlpha(frame, context);
    row = alphaTopRow(data, width, height, threshold);
  }
  const fraction = row / height;
  scene.frameTops.set(key, fraction);
  return fraction;
}

/**
 * The placed art's highest ink and the reach of its keyline, when drawn: over every frame of a
 * loop or turning craft that has one height (loopTop), else the placed frame's own.
 */
export function recordPoiSpriteTop(
  scene: Pick<HudContext, "frameTops">,
  id: string,
  sprite: Pick<GameObjects.Image, "displayHeight" | "frame" | "originY" | "y"> &
    Partial<Pick<GameObjects.Image, "getBounds" | "rotation">>,
  keyline: number,
): void {
  recordTargetArtLayer(scene, id, () => {
    if (sprite.rotation && sprite.getBounds) {
      return sprite.getBounds().top - keyline;
    }
    const { displayHeight, frame, originY, y } = sprite;
    const rowAt = (fraction: number) =>
      fraction < 1
        ? y + (fraction - originY - 0.5 / Math.max(1, frame.cutHeight)) * displayHeight
        : Infinity;
    const held = loopTop(frame.texture.key);
    if (held !== undefined) {
      return rowAt(held) - keyline;
    }
    const ink = rowAt(frameTop(scene, frame, 1 / 255));
    const outline = keyline > 0 ? rowAt(frameTop(scene, frame)) - keyline : Infinity;
    return Math.min(ink, outline);
  });
}

/**
 * On a light field, records a sprite of a keylined kind (`lightField.keylined`) for this
 * frame's ink keyline.
 */
export function keylineSprite(
  scene: HudContext,
  kind: string,
  key: string,
  sprite: GameObjects.Image,
  depth?: number,
  targetId: string | null = spriteOwner(key),
): void {
  const width = keylineReach(scene, kind);
  if (targetId !== null && sprite.visible && sprite.alpha > 0) {
    recordPoiSpriteTop(scene, explorationWreckSite(targetId) ?? targetId, sprite, width);
  }
  if (width) {
    scene.keyed.push({ depth, key, sprite, width });
  }
}

/** How far a kind's keyline reaches beyond its silhouette on this field: 0 when it has none. */
export function keylineReach(scene: Pick<HudContext, "light">, kind: string): number {
  return scene.light &&
    (LIGHT_FIELD.keylined.includes(kind) || LIGHT_FIELD.destinationKeyline.kinds.includes(kind))
    ? keylineWidth(LIGHT_FIELD, kind)
    : 0;
}

/** The scene state a craft's jets draw with. */
type CraftJetsContext = Pick<
  GameScene,
  "add" | "craftJets" | "craftJetsDrawn" | "enemyJets" | "light"
>;

/**
 * A craft's drawn jets at screen `point`. On a light field, a keylined kind whose jets join its
 * keyline (`lightField.jetKeyline`) draws them in its own depth slot, between its keyline at
 * `depth` - 2e-6 and its hull at `depth`, over ink grown by the keyline width in all eight
 * directions around every triangle of alpha 0.5 or more, so craft and jets keyline as one
 * shape. Otherwise they draw on the shared jets layer.
 */
export function drawCraftJets(
  scene: CraftJetsContext,
  kind: string,
  key: string,
  point: Vec,
  depth: number,
  triangles: readonly JetTriangle[],
): void {
  if (!scene.light || !joinsJets(LIGHT_FIELD, kind)) {
    fillJets(scene.enemyJets, point, triangles);
    return;
  }
  let graphics = scene.craftJets.get(key);
  if (!graphics) {
    graphics = scene.add.graphics();
    scene.craftJets.set(key, graphics);
  }
  scene.craftJetsDrawn.add(key);
  graphics
    .clear()
    .setDepth(depth - 1e-6)
    .setVisible(true);
  fillJetKeyline(graphics, kind, point, triangles);
  fillJets(graphics, point, triangles);
}

function fillTriangle(
  graphics: GameObjects.Graphics,
  point: Vec,
  offset: Vec,
  triangle: JetTriangle,
): void {
  const [a, b, c] = triangle.points;
  graphics.fillTriangle(
    point.x + a.x + offset.x,
    point.y + a.y + offset.y,
    point.x + b.x + offset.x,
    point.y + b.y + offset.y,
    point.x + c.x + offset.x,
    point.y + c.y + offset.y,
  );
}

/** Jet triangles at screen `point` in their own colours and alphas. */
export function fillJets(
  graphics: GameObjects.Graphics,
  point: Vec,
  triangles: readonly JetTriangle[],
): void {
  const still = { x: 0, y: 0 };
  for (const triangle of triangles) {
    graphics.fillStyle(triangle.color, triangle.alpha);
    fillTriangle(graphics, point, still, triangle);
  }
}

/**
 * A kind's jet keyline at screen `point`: opaque ink under every triangle of alpha 0.5 or more,
 * grown by the kind's keyline width in all eight directions (a square kernel).
 */
export function fillJetKeyline(
  graphics: GameObjects.Graphics,
  kind: string,
  point: Vec,
  triangles: readonly JetTriangle[],
): void {
  graphics.fillStyle(LIGHT_FIELD.ink, 1);
  for (const offset of keylineOffsets(keylineWidth(LIGHT_FIELD, kind))) {
    for (const triangle of triangles) {
      if (triangle.alpha >= KEYLINE_ALPHA) {
        fillTriangle(graphics, point, offset, triangle);
      }
    }
  }
}

// One quad's fragment for a keyline: the silhouette sampled once for each of the eight copies,
// each sample clipped to that copy's own rectangle and laid over the last as the blend of eight
// separate copies would, so the quad covers each pixel once. The copies stand in three columns and
// three rows: uCopies holds each column's left and width, then each row's top and height.
const KEYLINE_FRAGMENT = `#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec4 uCopies0;
uniform vec4 uCopies1;
uniform vec4 uCopies2;
uniform vec3 uInk;
uniform float uAlpha;
uniform float uFlipY;
varying vec2 outTexCoord;
float clear (vec2 point, vec4 column, vec4 row)
{
    vec2 at = (point - vec2(column.x, row.z)) / max(vec2(column.y, row.w), vec2(0.000001));
    float inside = step(0.0, at.x) * step(0.0, at.y) * (1.0 - step(1.0, at.x)) * (1.0 - step(1.0, at.y));
    float ink = texture2D(uMainSampler, vec2(at.x, mix(at.y, 1.0 - at.y, uFlipY))).a;
    return 1.0 - inside * uAlpha * ink;
}
void main ()
{
    vec2 point = vec2(outTexCoord.x, 1.0 - outTexCoord.y);
    float through = clear(point, uCopies0, uCopies0) * clear(point, uCopies1, uCopies0)
        * clear(point, uCopies2, uCopies0) * clear(point, uCopies0, uCopies1)
        * clear(point, uCopies2, uCopies1) * clear(point, uCopies0, uCopies2)
        * clear(point, uCopies1, uCopies2) * clear(point, uCopies2, uCopies2);
    float alpha = 1.0 - through;
    gl_FragColor = vec4(uInk * alpha, alpha);
}
`;

const INK_RGB = [
  ((LIGHT_FIELD.ink >> 16) & 255) / 255,
  ((LIGHT_FIELD.ink >> 8) & 255) / 255,
  (LIGHT_FIELD.ink & 255) / 255,
];

/** Each context's subpixel steps per pixel, or 0 where it cannot draw the keyline quad. */
const quadGrids = new WeakMap<WebGLRenderingContext, number>();

/**
 * The context's subpixel steps per pixel when it can draw the keyline quad as the eight copies
 * draw, or 0: the fragment needs high precision and must compile, and the copies' places need
 * the rasteriser's subpixel precision. A lost context answers 0 and is asked again.
 */
export function keylineQuadGrid(gl: WebGLRenderingContext): number {
  const known = quadGrids.get(gl);
  if (known !== undefined) {
    return known;
  }
  if (gl.isContextLost()) {
    return 0;
  }
  const bits: unknown = gl.getParameter(gl.SUBPIXEL_BITS);
  const precise =
    (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0) > 0;
  let grid = 0;
  if (precise && typeof bits === "number" && Number.isInteger(bits) && bits > 0 && bits <= 16) {
    const shader = gl.createShader(gl.FRAGMENT_SHADER);
    if (shader) {
      gl.shaderSource(shader, KEYLINE_FRAGMENT);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        grid = 2 ** bits;
      }
      gl.deleteShader(shader);
    }
  }
  quadGrids.set(gl, grid);
  return grid;
}

/**
 * Where the rasteriser puts a canvas coordinate: through the projection and back in single
 * precision, then onto its subpixel grid. `flip` is for the vertical axis, which runs upward there.
 */
export function rasterised(value: number, size: number, grid: number, flip: boolean): number {
  const single = Math.fround;
  const scaled = single(single(value) * single((flip ? -2 : 2) / size));
  const clip = single(scaled + (flip ? 1 : -1));
  const placed = single(single(clip * single(size / 2)) + single(size / 2));
  const snapped = Math.round(placed * grid) / grid;
  return flip ? size - snapped : snapped;
}

/** One axis of an upright view, sprite and silhouette frame. */
export interface KeylineAxis {
  /** The frame's near edge from the sprite's origin, and its length, in texels. */
  readonly edge: number;
  readonly length: number;
  /** The sprite's place, and its scale over the frame's texels. */
  readonly at: number;
  readonly scale: number;
  /** The view's offset and scale. */
  readonly viewAt: number;
  readonly viewScale: number;
}

const near = new Float64Array(3);
const far = new Float64Array(3);

/**
 * Where the renderer would draw the copies `-grow`, 0 and `grow` px from the sprite along one axis,
 * in canvas pixels: the image transform in the renderer's single precision, then `place`. Writes
 * each copy's near edge and length, as shares of the span around all three, to `copies` from
 * `slot` on, and answers the span's ends.
 */
export function keylineSpan(
  axis: KeylineAxis,
  grow: number,
  place: (value: number) => number,
  copies: readonly [number[], number[], number[]],
  slot: 0 | 2,
): [number, number] {
  const single = Math.fround;
  const { at, edge, length, viewAt } = axis;
  const viewScale = single(axis.viewScale);
  const scale = single(single(axis.scale) * viewScale);
  for (let index = 0; index < 3; index++) {
    const from = single(single(at + (index - 1) * grow) * viewScale + single(viewAt));
    near[index] = place(single(edge * scale + from));
    far[index] = place(single((edge + length) * scale + from));
  }
  const start = Math.min(near[0]!, near[1]!, near[2]!);
  const end = Math.max(far[0]!, far[1]!, far[2]!);
  for (let index = 0; index < 3; index++) {
    copies[index]![slot] = (near[index]! - start) / (end - start);
    copies[index]![slot + 1] = (far[index]! - near[index]!) / (end - start);
  }
  return [start, end];
}

/**
 * Whether one quad draws this sprite's keyline as the eight copies would. The copies take a
 * sprite's place and size but not its turn or mirroring, so only an upright sprite under an
 * upright camera qualifies.
 */
function drawsAsOneQuad(
  sprite: GameObjects.Image,
  view: GameObjects.Components.TransformMatrix | undefined,
): view is GameObjects.Components.TransformMatrix {
  return (
    view !== undefined &&
    view.b === 0 &&
    view.c === 0 &&
    view.a > 0 &&
    view.d > 0 &&
    sprite.rotation === 0 &&
    sprite.scaleX > 0 &&
    sprite.scaleY > 0
  );
}

export function keylineShader(scene: Pick<HudContext, "add">, texture = "__WHITE") {
  const config = { fragmentSource: KEYLINE_FRAGMENT, name: "Keyline" };
  return scene.add.shader(config, 0, 0, 1, 1, [texture]);
}

function drawKeylineQuad(
  scene: HudContext,
  view: GameObjects.Components.TransformMatrix,
  keyed: { depth: number | undefined; key: string; sprite: GameObjects.Image },
  silhouette: string,
  grow: number,
  grid: number,
): void {
  const { depth, key, sprite } = keyed;
  const camera = scene.cameras.main;
  const frame = scene.textures.getFrame(silhouette);
  const { height, width } = scene.renderer;
  const scaleX = sprite.displayWidth / frame.realWidth;
  const scaleY = sprite.displayHeight / frame.realHeight;
  // An unscaled image takes the camera's whole-pixel rounding. Any other's corners move to the
  // rasteriser's subpixel grid, which shifts the copy's texels with them.
  const whole =
    camera.roundPixels &&
    Math.fround(Math.fround(scaleX) * view.a) === 1 &&
    Math.fround(Math.fround(scaleY) * view.d) === 1;
  const places: [number[], number[], number[]] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  // A trimmed frame's place and size are those of its trimmed part.
  const [left, right] = keylineSpan(
    {
      at: sprite.x,
      edge: -sprite.originX * frame.realWidth + frame.x,
      length: frame.width,
      scale: scaleX,
      viewAt: view.e,
      viewScale: view.a,
    },
    grow,
    whole ? Math.round : (value) => rasterised(value, width, grid, false),
    places,
    0,
  );
  const [top, bottom] = keylineSpan(
    {
      at: sprite.y,
      edge: -sprite.originY * frame.realHeight + frame.y,
      length: frame.height,
      scale: scaleY,
      viewAt: view.f,
      viewScale: view.d,
    },
    grow,
    whole ? Math.round : (value) => rasterised(value, height, grid, true),
    places,
    2,
  );
  let copies = scene.keylines.get(key);
  let shader = copies?.[0];
  if (!shader || shader instanceof GameObjects.Image) {
    for (const copy of copies ?? []) {
      copy.destroy();
    }
    shader = keylineShader(scene, silhouette).setOrigin(0, 0).setVertexRoundMode("off");
    copies = [shader];
    scene.keylines.set(key, copies);
  }
  if (shader.textures[0]?.key !== silhouette) {
    shader.setTextures([silhouette]);
  }
  // The quad is the rectangle around the copies, taken back from canvas pixels to the scene.
  shader
    .setPosition((left - view.e) / view.a, (top - view.f) / view.d)
    .setSize((right - left) / view.a, (bottom - top) / view.d)
    .setDepth(depth ?? sprite.depth - 2e-6)
    .setVisible(true)
    .setUniform("uInk", INK_RGB)
    .setUniform("uAlpha", sprite.alpha)
    .setUniform("uFlipY", frame.source.flipY ? 1 : 0);
  places.forEach((place, index) => shader.setUniform(`uCopies${index}`, place));
}

/**
 * Each keylined sprite's ink keyline: its frame's ink silhouette at the eight offsets of its
 * kind's keyline width in every direction (a square kernel), just beneath it in its depth slot
 * (or at its group's keyline depth), at its alpha. An upright sprite's is one quad that blends
 * the eight in its fragment; any other's is eight copies. Keylines not drawn this frame are
 * destroyed.
 */
export function drawKeylines(
  scene: HudContext & Pick<GameScene, "arrival" | "craftJets" | "craftJetsDrawn">,
): void {
  const used = new Set<string>();
  // The canvas draws through the camera's combined matrix.
  const view = scene.cameras?.main.getViewMatrix(false);
  const gl = (scene.renderer as Renderer.WebGL.WebGLRenderer | undefined)?.gl;
  const grid = view && gl ? keylineQuadGrid(gl) : 0;
  for (const { depth, key, sprite, width } of scene.keyed) {
    const offsets = keylineOffsets(width);
    if (!sprite.visible) {
      continue;
    }
    used.add(key);
    const silhouette = keylineSilhouette(scene, sprite, () => scene.arrival.makes());
    if (!silhouette) {
      // Only images keep a silhouette's texture from the sweep, so a quad goes with its texture.
      const held = scene.keylines.get(key)?.[0];
      if (held && !(held instanceof GameObjects.Image)) {
        used.delete(key);
      }
      continue;
    }
    if (grid > 0 && offsets.length === 8 && drawsAsOneQuad(sprite, view)) {
      drawKeylineQuad(scene, view, { depth, key, sprite }, silhouette, width, grid);
      continue;
    }
    let copies = scene.keylines.get(key);
    if (!copies || copies.length !== offsets.length) {
      for (const copy of copies ?? []) {
        copy.destroy();
      }
      copies = offsets.map(() => scene.add.image(0, 0, silhouette));
      scene.keylines.set(key, copies);
    }
    (copies as GameObjects.Image[]).forEach((copy, index) => {
      copy
        .setTexture(silhouette)
        .setOrigin(sprite.originX, sprite.originY)
        .setDisplaySize(sprite.displayWidth, sprite.displayHeight)
        .setPosition(sprite.x + offsets[index]!.x, sprite.y + offsets[index]!.y)
        .setDepth(depth ?? sprite.depth - 2e-6)
        .setAlpha(sprite.alpha)
        .setVisible(true);
    });
  }
  for (const [key, copies] of scene.keylines) {
    if (!used.has(key)) {
      for (const copy of copies) {
        copy.destroy();
      }
      scene.keylines.delete(key);
    }
  }
  // Craft jets drawn in their own slot this frame stay; the rest go.
  for (const [key, graphics] of scene.craftJets) {
    if (!scene.craftJetsDrawn.has(key)) {
      graphics.destroy();
      scene.craftJets.delete(key);
    }
  }
  scene.craftJetsDrawn.clear();
  // The textures on display, collected once and only when an idle silhouette asks.
  let shown: Set<string> | undefined;
  scene.silhouettes.sweep(
    scene.rasters.scale,
    (key) => {
      if (!shown) {
        shown = new Set();
        for (const child of scene.children.list) {
          if (child instanceof GameObjects.Image) {
            shown.add(child.texture.key);
          }
        }
      }
      return shown.has(key);
    },
    (key) => scene.textures.remove(key),
  );
}

// Scratch pixels are needed only while reading one frame.
let alphaRaster: CanvasRenderingContext2D | null | undefined;

function alphaContext(): CanvasRenderingContext2D | null {
  alphaRaster ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  return alphaRaster;
}

/**
 * A sprite frame's keyline source: opaque ink where the frame's alpha is
 * at least KEYLINE_ALPHA, clear elsewhere, so the grown edge is crisp. None while one that is not
 * here may not be made yet, which `makes` tells.
 */
export function keylineSilhouette(
  scene: HudContext,
  sprite: { frame: Textures.Frame },
  makes: () => boolean = () => true,
): string | undefined {
  const frame = sprite.frame;
  const key = scene.silhouettes.use(frame, scene.rasters.scale);
  if (!key) {
    return undefined;
  }
  const release = scene.silhouettes.bindTextureStore(scene.textures);
  if (release) {
    const dispose = () => {
      scene.events.off(Scenes.Events.SHUTDOWN, dispose);
      scene.events.off(Scenes.Events.DESTROY, dispose);
      release();
    };
    scene.events.once(Scenes.Events.SHUTDOWN, dispose);
    scene.events.once(Scenes.Events.DESTROY, dispose);
  }
  if (scene.textures.exists(key)) {
    return key;
  }
  if (!makes()) {
    return undefined;
  }
  const width = Math.max(1, frame.cutWidth);
  const height = Math.max(1, frame.cutHeight);
  const context = alphaContext();
  if (!context) {
    return undefined;
  }
  const pixels = frameAlpha(frame, context);
  const bounds = thresholdSilhouette(LIGHT_FIELD.ink, KEYLINE_ALPHA, pixels);
  // Its texels upload from an array, so no silhouette holds a canvas: a phone limits canvas memory.
  const row = bounds.width * 4;
  const texels = new Uint8Array(row * bounds.height);
  for (let y = 0; y < bounds.height; y++) {
    const from = ((bounds.y + y) * width + bounds.x) * 4;
    texels.set(pixels.data.subarray(from, from + row), y * row);
  }
  const texture = scene.textures.addUint8Array(key, texels, bounds.width, bounds.height);
  if (!texture) {
    return undefined;
  }
  // Keep the source frame's full dimensions and origin for both sprites and offscreen stamps.
  if (bounds.width !== width || bounds.height !== height) {
    texture.get().setTrim(width, height, bounds.x, bounds.y, bounds.width, bounds.height);
  }
  // The silhouette samples as its source does.
  filterTexture(scene, key, frame.source.scaleMode === ScaleModes.NEAREST ? "nearest" : "linear");
  return key;
}

/** On a light field, the ink edges beneath an effect whose kind takes them (`lightField.effects`). */
export function keylineEdges(
  scene: HudContext,
  kinds: readonly string[],
  shapes: readonly EffectShape[],
): EffectShape[] {
  return scene.light && kinds.some((kind) => LIGHT_FIELD.effects.includes(kind))
    ? inkEdges(LIGHT_FIELD.ink, LIGHT_FIELD.keyline, shapes)
    : [];
}

/** In-world holodisk beacon only; all off-screen target icons share the DOM marker layer. */
export function drawIndicators(scene: HudContext): void {
  for (const target of scene.model.indicatorTargets) {
    if (target.kind !== "holodisk") {
      continue;
    }
    const point = scene.project(target);
    if (point.x >= 0 && point.y >= 0 && point.x <= SCREEN.width && point.y <= SCREEN.height) {
      const pulse = (scene.time.now / 1000) % 1;
      scene.overlay.lineStyle(2, scene.palette.pointOfInterest, 0.9 - pulse * 0.6);
      scene.overlay.strokeCircle(point.x, point.y, 24 + pulse * 16);
    }
  }
}

/**
 * Feedback pulses; on a light field each stroke first draws in ink 2 keyline wider on the same
 * path, its 1 px ink edge.
 */
export function drawFeedback(scene: HudContext): void {
  const flight = scene.model.state.flight;
  const provocation = flight ? activeProvocationPulses(flight) : [];
  const grow = scene.light ? LIGHT_FIELD.keyline : 0;
  for (const edge of grow ? [true, false] : [false]) {
    for (const pulse of [...scene.feedback.pulses, ...provocation]) {
      // Player travel uses the quantum jump. Local quest handoffs may still draw the pulse.
      if (pulse.kind !== "teleport" || !scene.quantum) {
        drawPulse(scene, edge ? grow : 0, pulse);
      }
    }
  }
}

/** The depletion cue advances independently over the held flight, with its light-field keyline. */
export function drawCompromisedShield(
  scene: HudContext,
  elapsed: number,
  {
    opacity = 1,
    reducedMotion = scene.reducedMotion,
    zoom = 1,
  }: { readonly opacity?: number; readonly reducedMotion?: boolean; readonly zoom?: number } = {},
): void {
  if (opacity <= 0) {
    return;
  }
  // Hold the ring in view units so its expansion continues as the camera pulls wide.
  const appearance = { opacity, scale: 1 / zoom };
  const pulse: FeedbackPulse = {
    age: EMERGENCY_RETURN.shield.age + (reducedMotion ? 0 : elapsed),
    compromised: true,
    kind: "damage",
    x: 0,
    y: 0,
  };
  if (scene.light) {
    drawPulse(scene, LIGHT_FIELD.keyline, pulse, appearance);
  }
  drawPulse(scene, 0, pulse, appearance);
}

/** One feedback pulse, or with `grow` its ink edge: the same strokes `2 grow` wider in ink. */
export function drawPulse(
  scene: HudContext,
  grow: number,
  pulse: FeedbackPulse | (ProvocationPulse & { compromised?: never }),
  appearance?: { readonly opacity: number; readonly scale: number },
): void {
  const at = scene.project(pulse);
  const scale = appearance?.scale ?? 1;
  const age = pulse.kind === "provocation" && scene.reducedMotion ? 0 : pulse.age;
  const radius = (12 + age * (pulse.kind === "teleport" ? 140 : 55)) * scale;
  const opacity =
    appearance?.opacity ?? (pulse.compromised ? 1 : Math.max(0, 1 - pulse.age / 0.65));
  scene.overlay.lineStyle(
    ((pulse.kind === "damage" ? 3 : 1.5) + 2 * grow) * scale,
    grow
      ? LIGHT_FIELD.ink
      : pulse.compromised
        ? EMERGENCY_RETURN.shield.colour
        : pulse.kind === "damage"
          ? scene.palette.obstacle
          : pulse.kind === "pickup"
            ? scene.palette.active
            : pulse.kind === "hit"
              ? scene.palette.weapon
              : scene.palette.pointOfInterest,
    opacity,
  );
  if (pulse.kind === "hit" || pulse.kind === "disabled") {
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      scene.overlay.lineBetween(
        at.x + Math.cos(angle) * radius,
        at.y + Math.sin(angle) * radius,
        at.x + Math.cos(angle) * (radius + 7),
        at.y + Math.sin(angle) * (radius + 7),
      );
    }
    if (pulse.kind === "disabled") {
      scene.overlay.strokeRect(at.x - radius, at.y - radius, radius * 2, radius * 2);
    }
  } else if (pulse.kind === "pickup" || pulse.kind === "deposit") {
    scene.overlay.strokePoints(
      [
        new PhaserMath.Vector2(at.x, at.y - radius),
        new PhaserMath.Vector2(at.x + radius, at.y),
        new PhaserMath.Vector2(at.x, at.y + radius),
        new PhaserMath.Vector2(at.x - radius, at.y),
      ],
      true,
    );
    if (pulse.kind === "deposit") {
      scene.overlay.strokeCircle(at.x, at.y, radius * 0.65);
    }
  } else {
    scene.overlay.strokeCircle(at.x, at.y, radius);
    if (pulse.kind === "damage") {
      scene.overlay.lineBetween(
        at.x - radius,
        at.y - radius,
        at.x - radius * 0.65,
        at.y - radius * 0.65,
      );
      scene.overlay.lineBetween(
        at.x + radius,
        at.y + radius,
        at.x + radius * 0.65,
        at.y + radius * 0.65,
      );
    }
    if (pulse.compromised && !grow) {
      scene.overlay.lineStyle(3 * scale, EMERGENCY_RETURN.shield.damagedColour, opacity);
      scene.overlay.beginPath();
      scene.overlay.arc(
        at.x,
        at.y,
        radius,
        EMERGENCY_RETURN.shield.sectorStart,
        EMERGENCY_RETURN.shield.sectorEnd,
      );
      scene.overlay.strokePath();
    }
    if (pulse.kind === "teleport") {
      scene.overlay.strokeCircle(at.x, at.y, radius * 0.6);
    }
  }
}
