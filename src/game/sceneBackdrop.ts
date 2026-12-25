// The space backdrop: sky, far items, plates, stars and streaks.
// Functions over the scene's BackdropContext.
import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { canvasSize, MAX_RENDER_SCALE } from "@andornaut/game-kit/runtime/view/renderScale";
import {
  BlendModes,
  type GameObjects,
  Geom,
  Renderer,
  Scenes,
  type Textures,
  TintModes,
} from "phaser";

import {
  type AboardArt,
  alphaMesh,
  type ArtMesh,
  BACKDROP_DEPTH,
  type BackdropRock,
  backdropRock,
  backdropRockDepth,
  type BackdropRockRule,
  type BackdropRules,
  backdropTint,
  clusterReach,
  decorationMesh,
  type GalaxyBackdrop,
  paintCluster,
  paintDisc,
  paintPlanet,
  paintSky,
  planetReach,
  SKY_AREA,
  streakEnds,
  viewDecorations,
  type ViewFar,
  viewFar,
  type ViewPlanet,
  viewPlanets,
  viewPlates,
  viewStars,
  viewStreaks,
} from "../art/index.ts";
import type { AsteroidArtCatalog } from "../data/asteroidCatalog.ts";
import { SCREEN } from "../data/screen.ts";
import type { GalaxyNumber } from "../data/types.ts";
import type { FlightState } from "../model/index.ts";
import { storyBackdropRect } from "../ui/layout/index.ts";
import { sceneFit } from "./camera/index.ts";
import type { GameScene } from "./scene.ts";
import { bakeScale, bakeTexture, rockTexture } from "./sceneAssets.ts";
import { keylineShader } from "./sceneHud.ts";

/** The scene state and methods this module's functions use. */
type BackdropContext = Pick<
  GameScene,
  | "add"
  | "arrival"
  | "asteroidArt"
  | "backdropImage"
  | "backdropItems"
  | "backdropRules"
  | "backdropSprites"
  | "backdrops"
  | "buoyArt"
  | "cache"
  | "cameras"
  | "children"
  | "coreAssetIds"
  | "craftArt"
  | "debrisArt"
  | "destruction"
  | "enemyArt"
  | "events"
  | "familyArts"
  | "familyParts"
  | "familyShards"
  | "galaxyBackdrops"
  | "galaxyLoads"
  | "galaxyManifestPaths"
  | "galaxyManifests"
  | "galaxyStations"
  | "game"
  | "hubArt"
  | "jobArt"
  | "load"
  | "loads"
  | "manifest"
  | "model"
  | "pace"
  | "paintAssets"
  | "paintLoads"
  | "partAssets"
  | "partLoads"
  | "plateInk"
  | "rasters"
  | "reducedMotion"
  | "rockQueued"
  | "rockRequests"
  | "scale"
  | "shell"
  | "shipAssets"
  | "skyImage"
  | "starImages"
  | "storyNoses"
  | "strandedCraft"
  | "streakInk"
  | "streakSpec"
  | "textures"
  | "time"
  | "towLine"
  | "trailArt"
  | "whaleArt"
  | "whaleRequests"
  | "whirlpoolProjects"
>;

/**
 * The galaxy whose backdrop layers draw, for a camera at a world position. `zoom` is null in
 * flight, where the layers fill the play view; on an aboard page it is the field's zoom, and the
 * layers fill the whole canvas at that scale (fieldView).
 */
interface BackdropField {
  readonly camera: readonly [number, number];
  readonly galaxy: GalaxyNumber;
  readonly zoom: number | null;
}

/**
 * An aboard page's field (art/aboard.md): the galaxy for a camera at Ada's flight position, or
 * the world origin with no flight there, at Art's field zoom (1 without Art's aboard data).
 */
export function aboardField(
  aboard: Pick<AboardArt, "fieldZoom"> | null,
  flight: Pick<FlightState, "galaxy" | "player"> | null,
  galaxy: GalaxyNumber,
): BackdropField {
  const camera = flight?.galaxy === galaxy ? flight.player : { x: 0, y: 0 };
  return { camera: [camera.x, camera.y], galaxy, zoom: aboard?.fieldZoom ?? 1 };
}

/**
 * A rect in world logical px about the play view's centre that covers the whole canvas for a
 * camera scaled by `zoom` about that centre, never drawing `image` under its own size times
 * 1 / zoom: an aboard page's sky, fixed layer and layer view.
 */
export function fieldCover(
  scene: Pick<BackdropContext, "scale">,
  zoom: number,
  image: { readonly height: number; readonly width: number },
) {
  return storyBackdropRect(canvasSize(sceneFit(scene)), image, zoom);
}

/**
 * The view the parallax layers fill about the play view's centre: the play view in flight, or
 * on a zoomed field the play view divided by the zoom, grown to cover the whole canvas.
 */
export function fieldView(
  scene: Pick<BackdropContext, "scale">,
  zoom: number | null,
): readonly [number, number] {
  if (zoom === null) {
    return [SCREEN.width, SCREEN.height];
  }
  const { height, width } = fieldCover(scene, zoom, SCREEN);
  return [width, height];
}

/** The galaxy's fixed backdrop layer, on the play view's centre, or none. */
export function drawBackdropLayer(scene: BackdropContext, field: BackdropField | null): void {
  const layer = field ? scene.backdrops.get(field.galaxy) : undefined;
  if (!field || !layer) {
    scene.backdropImage?.setVisible(false);
    return;
  }
  const rect = field.zoom === null ? null : fieldCover(scene, field.zoom, layer);
  scene.backdropImage ??= scene.add.image(0, 0, layer.asset).setDepth(BACKDROP_DEPTH.fixed);
  scene.backdropImage
    .setTexture(layer.asset)
    .setOrigin(0.5, 0.5)
    .setPosition(SCREEN.width / 2, SCREEN.height / 2)
    .setDisplaySize(rect?.width ?? layer.width, rect?.height ?? layer.height)
    .setVisible(true);
}

/**
 * A galaxy's backdrop layers under every play object (art/backdrop.md), or none: the sky, the
 * far items and planets, the plates, the stars and the dust streaks, for the field's camera, over
 * its view. The fixed layers draw with drawBackdropLayer.
 */
export function drawBackdropLayers(scene: BackdropContext, field: BackdropField | null): void {
  const rules = scene.backdropRules;
  const backdrop = field ? scene.galaxyBackdrops.get(field.galaxy) : undefined;
  scene.skyImage?.setVisible(false);
  scene.plateInk?.multiply.clear();
  scene.plateInk?.screen.clear();
  scene.streakInk?.clear();
  for (const image of scene.starImages) {
    image.setVisible(false);
  }
  const used = new Set<string>();
  let plateTriangles = 0;
  if (field && rules && backdrop) {
    const { camera, galaxy, zoom } = field;
    const view = fieldView(scene, zoom);
    drawSky(scene, galaxy, backdrop, zoom);
    drawFarItems(scene, rules, galaxy, backdrop, camera, used, view);
    drawDecorations(scene, galaxy, backdrop, camera, used, view);
    plateTriangles = drawPlates(scene, rules, backdrop, camera, view);
    drawStars(scene, rules, backdrop, camera, view);
    drawStreaks(scene, rules, backdrop, camera, view);
  }
  scene.shell.setBackdropPlates(plateTriangles);
  for (const [key, image] of scene.backdropItems) {
    if (!used.has(key)) {
      image.destroy();
      scene.backdropItems.delete(key);
      // Baked planets and clusters are released with their image; nebulae keep their texture.
      if (scene.textures.exists(key)) {
        scene.textures.remove(key);
      }
    }
  }
}

/** A rect, as an image or a camera's view gives it. */
interface Cover {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Whether the sky hides the camera's own fill everywhere: the sky is opaque, so it does where it
 * is shown in full and covers all the camera sees. A turned or shaking camera sees past its
 * resting view, so it keeps its fill.
 */
export function skyCoversCamera(
  camera: {
    readonly height: number;
    readonly originX: number;
    readonly originY: number;
    readonly rotation: number;
    readonly scrollX: number;
    readonly scrollY: number;
    readonly shaking: boolean;
    readonly width: number;
    readonly zoomX: number;
    readonly zoomY: number;
  },
  sky: (Cover & { readonly alpha: number; readonly visible: boolean }) | undefined,
): boolean {
  if (!sky?.visible || sky.alpha !== 1 || camera.rotation !== 0 || camera.shaking) {
    return false;
  }
  // The camera zooms about its origin, a share of its size from its corner.
  const pivotX = camera.width * camera.originX;
  const pivotY = camera.height * camera.originY;
  const left = camera.scrollX + pivotX - pivotX / camera.zoomX;
  const top = camera.scrollY + pivotY - pivotY / camera.zoomY;
  return (
    sky.x <= left &&
    sky.y <= top &&
    sky.x + sky.width >= left + camera.width / camera.zoomX &&
    sky.y + sky.height >= top + camera.height / camera.zoomY
  );
}

const fillWatched = new WeakSet<object>();

/**
 * Leaves out the main camera's fill on each frame the sky hides it everywhere, decided just
 * before the frame renders, when the camera and the sky have their places for that frame.
 */
export function watchCameraFill(scene: BackdropContext): void {
  if (fillWatched.has(scene) || !scene.cameras?.main) {
    return;
  }
  fillWatched.add(scene);
  const decide = () => {
    const camera = scene.cameras.main;
    const sky = scene.skyImage;
    const covered = skyCoversCamera(
      {
        height: camera.height,
        originX: camera.originX,
        originY: camera.originY,
        // Phaser's types leave out the camera's turn.
        rotation: (camera as unknown as { rotation: number }).rotation,
        scrollX: camera.scrollX,
        scrollY: camera.scrollY,
        shaking: camera.shakeEffect.isRunning,
        width: camera.width,
        zoomX: camera.zoomX,
        zoomY: camera.zoomY,
      },
      sky
        ? {
            alpha: sky.alpha,
            height: sky.displayHeight,
            visible: sky.visible,
            width: sky.displayWidth,
            x: sky.x,
            y: sky.y,
          }
        : undefined,
    );
    const alpha = covered ? 0 : 255;
    if (camera.backgroundColor.alpha !== alpha) {
      camera.backgroundColor.alpha = alpha;
      camera.transparent = covered;
    }
  };
  scene.events.on(Scenes.Events.PRE_RENDER, decide);
  scene.events.once(Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Scenes.Events.PRE_RENDER, decide);
    fillWatched.delete(scene);
  });
}

/** The galaxy's sky as a texture, baked once at a quarter texel per px. */
function skyTexture(
  scene: BackdropContext,
  galaxy: GalaxyNumber,
  backdrop: GalaxyBackdrop,
): string {
  const key = `backdrop-sky-${galaxy}`;
  bakeTexture(scene, key, () => paintSky(backdrop.sky, 1 / 4));
  return key;
}

type WebGLRenderer = Renderer.WebGL.WebGLRenderer;
type ProgramManager = Renderer.WebGL.ProgramManager;
type QuadNode = Renderer.WebGL.RenderNodes.BatchHandlerQuad;

/** The renderers whose keyline program is there: only a shader object can tell. */
const keylineCompiled = new WeakSet<WebGLRenderer>();

/** Compiles the program a node draws with as it is set up now, or reports that it is there. */
function compile(renderer: WebGLRenderer, programs: ProgramManager): boolean {
  const factory = renderer.shaderProgramFactory;
  type Key = Parameters<typeof factory.getKey>;
  const { additions, base, features } = programs.currentConfig as {
    additions: Key[1];
    base: Key[0];
    features: Key[2];
  };
  if (factory.has(factory.getKey(base, additions, features))) {
    return false;
  }
  programs.getCurrentProgramSuite();
  return true;
}

/**
 * Compiles one program a flight draws with, and returns whether it did. Phaser has one for each
 * count of textures in a batch and compiles it in the frame that first draws it. `singles` is the
 * batch node of the backdrop's meshes, and `keyline` adds a shader object to take its program from.
 */
function warmProgram(
  scene: BackdropContext,
  singles: string,
  keyline: () => { destroy(): void; renderNode: { programManager: ProgramManager } },
): boolean {
  const renderer = scene.game.renderer as WebGLRenderer;
  const { renderNodes } = renderer;
  for (const [name, counts] of [
    ["BatchHandlerQuad", [2, 3, 4, 5]],
    [singles, [1, 2, 3, 4]],
  ] as const) {
    const node = renderNodes.getNode(name) as QuadNode;
    for (const count of counts) {
      if (count <= node.maxTexturesPerBatch) {
        node.finalizeTextureCount(count);
        if (compile(renderer, node.programManager)) {
          return true;
        }
      }
    }
  }
  const shape = renderNodes.getNode("BatchHandlerShape") as QuadNode;
  if (compile(renderer, shape.programManager)) {
    return true;
  }
  if (keylineCompiled.has(renderer)) {
    return false;
  }
  keylineCompiled.add(renderer);
  const shader = keyline();
  const compiled = compile(renderer, shader.renderNode.programManager);
  shader.destroy();
  return compiled;
}

/**
 * Does one part of a jump's first frame of flight while the jump still shows its source, one a
 * call: a shader program, the sky, a cluster or planet in view of the flight that Continue
 * restores, a mesh or a star disc. Returns whether it did one; the first frame does what is left.
 * `ahead` of the jump, for the galaxy it would go to, clusters and planets wait: one can take two
 * frames of the page.
 */
export function prepareArrival(scene: BackdropContext, ahead?: GalaxyNumber): boolean {
  if (warmProgram(scene, meshNode(scene), () => keylineShader(scene))) {
    return true;
  }
  // The set keeps the order the galaxies were asked for in, and a jump asks for its own.
  const galaxy = ahead ?? [...scene.galaxyLoads].at(-1);
  const backdrop = galaxy === undefined ? undefined : scene.galaxyBackdrops.get(galaxy);
  const rules = scene.backdropRules;
  if (galaxy === undefined || !backdrop || !rules) {
    return false;
  }
  const has = (key: string) => scene.textures.exists(key);
  if (!has(`backdrop-sky-${galaxy}`)) {
    skyTexture(scene, galaxy, backdrop);
    return true;
  }
  const flight = scene.model.continueFlight;
  const camera = flight?.galaxy === galaxy ? ([flight.player.x, flight.player.y] as const) : null;
  if (camera && ahead === undefined) {
    const cluster = viewFar(rules, backdrop, camera).find(
      (item) => item.recipe.look === "cluster" && !has(clusterKey(galaxy, item)),
    );
    if (cluster) {
      clusterTexture(scene, rules, galaxy, backdrop, cluster);
      return true;
    }
    const planet = viewPlanets(rules, backdrop, camera).find(
      (item) => !has(planetKey(galaxy, item)),
    );
    if (planet) {
      planetTexture(scene, rules, galaxy, planet);
      return true;
    }
  }
  const source = (asset: string) => scene.textures.get(asset).source[0]!;
  // Without a flight to look from, any decoration may be in view.
  const sprites = camera ? viewDecorations(backdrop, camera) : backdrop.decorations?.sprites;
  const sprite = sprites?.find(
    ({ asset, bodies }) => bodies && !decorationMeshes.has(bodies) && has(asset),
  );
  if (sprite?.bodies) {
    cachedDecorationMesh(sprite.bodies, source(sprite.asset));
    return true;
  }
  const nebula = backdrop.far
    .flatMap((far) => (far.look === "nebula" ? far.assets : []))
    .find((asset) => has(asset) && !nebulaMeshes.has(source(asset).image!));
  if (nebula) {
    nebulaMesh(source(nebula));
    return true;
  }
  const radii = rules.stars.layers.flatMap(({ radius }) => [
    radius,
    radius * rules.stars.large.scale,
  ]);
  const star = radii.find((r) => !has(starKey(r)));
  if (star !== undefined) {
    starDisc(scene, star);
  }
  return star !== undefined;
}

/**
 * L0: the galaxy's sky, one quad over the view; on a zoomed field, over the whole canvas at the
 * field's zoom.
 */
export function drawSky(
  scene: BackdropContext,
  galaxy: GalaxyNumber,
  backdrop: GalaxyBackdrop,
  zoom: number | null = null,
): void {
  const key = skyTexture(scene, galaxy, backdrop);
  scene.skyImage ??= scene.add
    .image(0, 0, key)
    .setDepth(BACKDROP_DEPTH.sky)
    .setOrigin(0, 0)
    .setVertexRoundMode("off");
  const rect = zoom === null ? SKY_AREA : fieldCover(scene, zoom, SKY_AREA);
  if (scene.skyImage.texture.key !== key) {
    scene.skyImage.setTexture(key);
  }
  scene.skyImage
    .setPosition(rect.x, rect.y)
    .setDisplaySize(rect.width, rect.height)
    .setVisible(true);
}

/** The image drawing backdrop item `key` this frame, made on first use. */
export function backdropItem(
  scene: BackdropContext,
  key: string,
  texture: string,
  depth: number,
  used: Set<string>,
) {
  used.add(key);
  let image = scene.backdropItems.get(key) as GameObjects.Image | undefined;
  if (!image) {
    image = scene.add.image(0, 0, texture).setDepth(depth).setVertexRoundMode("off");
    scene.backdropItems.set(key, image);
  }
  return image.setVisible(true);
}

const clusterKey = (galaxy: GalaxyNumber, { id }: ViewFar) => `backdrop-cluster-${galaxy}-${id}`;

const planetKey = (galaxy: GalaxyNumber, { id }: ViewPlanet) => `backdrop-planet-${galaxy}-${id}`;

function clusterTexture(
  scene: BackdropContext,
  rules: BackdropRules,
  galaxy: GalaxyNumber,
  backdrop: GalaxyBackdrop,
  item: ViewFar,
): string {
  const key = clusterKey(galaxy, item);
  const { recipe } = item;
  if (recipe.look === "cluster") {
    bakeTexture(scene, key, () =>
      paintCluster(rules, backdrop.seed, item, recipe, bakeScale(scene)),
    );
  }
  return key;
}

function planetTexture(
  scene: BackdropContext,
  rules: BackdropRules,
  galaxy: GalaxyNumber,
  planet: ViewPlanet,
): string {
  const key = planetKey(galaxy, planet);
  bakeTexture(scene, key, () => paintPlanet(rules, planet, bakeScale(scene)));
  return key;
}

/** Whether a baked texture is here or may be baked in this frame. */
function mayBake(scene: BackdropContext, key: string): boolean {
  return scene.textures.exists(key) || scene.arrival.makes();
}

/**
 * L2: the far items (nebula textures and baked star clusters) and the baked planets in view,
 * each released once it leaves.
 */
export function drawFarItems(
  scene: BackdropContext,
  rules: BackdropRules,
  galaxy: GalaxyNumber,
  backdrop: GalaxyBackdrop,
  camera: readonly [number, number],
  used: Set<string>,
  view?: readonly [number, number],
): void {
  for (const item of viewFar(rules, backdrop, camera, view)) {
    const { recipe } = item;
    if (recipe.look === "nebula") {
      const asset = recipe.assets[item.variant]!;
      if (
        scene.textures.exists(asset) &&
        (nebulaMeshes.has(scene.textures.get(asset).source[0]!.image!) || scene.arrival.makes())
      ) {
        const key = `backdrop-nebula-${galaxy}-${item.id}`;
        used.add(key);
        nebulaItem(scene, key, asset)
          .setPosition(item.x, item.y)
          .setScale(rules.nebula.display[0], rules.nebula.display[1])
          .setVisible(true);
      }
      continue;
    }
    if (!mayBake(scene, clusterKey(galaxy, item))) {
      continue;
    }
    const key = clusterTexture(scene, rules, galaxy, backdrop, item);
    const [width, height] = clusterReach(rules);
    backdropItem(scene, key, key, BACKDROP_DEPTH.far, used)
      .setPosition(item.x, item.y)
      .setDisplaySize(2 * width, 2 * height);
  }
  for (const planet of viewPlanets(rules, backdrop, camera, view)) {
    if (!mayBake(scene, planetKey(galaxy, planet))) {
      continue;
    }
    const key = planetTexture(scene, rules, galaxy, planet);
    const size = 2 * planetReach(planet.r);
    backdropItem(scene, key, key, BACKDROP_DEPTH.planets, used)
      .setPosition(planet.x, planet.y)
      .setDisplaySize(size, size);
  }
}

type DecorationBodies = NonNullable<ReturnType<typeof viewDecorations>[number]["bodies"]>;

/** Each decoration's mesh, by its bodies: its texture keeps one size. */
const decorationMeshes = new WeakMap<DecorationBodies, ArtMesh>();

/** Each nebula's mesh, by its texture's image. */
const nebulaMeshes = new WeakMap<object, ArtMesh>();

/** Draws a whole mesh of one texture in one batch, with the shader of the lone quads. */
const MESH_NODE = "BatchHandlerArtMesh";

/** The mesh drawing a decoration's art without the clear part of its quad, made on first use. */
function decorationItem(
  scene: BackdropContext,
  key: string,
  asset: string,
  bodies: DecorationBodies,
): GameObjects.Mesh2D {
  return meshItem(scene, key, asset, BACKDROP_DEPTH.decorations, (source) =>
    cachedDecorationMesh(bodies, source),
  );
}

/** The mesh drawing a nebula without the clear part of its quad, made on first use. */
function nebulaItem(scene: BackdropContext, key: string, asset: string): GameObjects.Mesh2D {
  return meshItem(scene, key, asset, BACKDROP_DEPTH.far, nebulaMesh);
}

function cachedDecorationMesh(bodies: DecorationBodies, source: Textures.TextureSource): ArtMesh {
  return getOrInsertComputed(bodies, () => decorationMesh(bodies, source), decorationMeshes);
}

function nebulaMesh({ height, image, width }: Textures.TextureSource): ArtMesh {
  return getOrInsertComputed(
    image,
    () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image as HTMLImageElement, 0, 0);
      return alphaMesh(context.getImageData(0, 0, width, height));
    },
    nebulaMeshes,
  );
}

/** The batch node of the backdrop's meshes, added on first use. */
function meshNode(scene: BackdropContext): string {
  const { renderNodes } = scene.game.renderer as Renderer.WebGL.WebGLRenderer;
  if (!renderNodes.hasNode(MESH_NODE)) {
    renderNodes.addNode(
      MESH_NODE,
      new Renderer.WebGL.RenderNodes.BatchHandlerQuadSingle(renderNodes, {
        instancesPerBatch: 512,
        name: MESH_NODE,
      }),
    );
  }
  return MESH_NODE;
}

function meshItem(
  scene: BackdropContext,
  key: string,
  asset: string,
  depth: number,
  meshOf: (source: Textures.TextureSource) => ArtMesh,
): GameObjects.Mesh2D {
  const made = scene.backdropItems.get(key) as GameObjects.Mesh2D | undefined;
  if (made) {
    return made;
  }
  const { quads, vertices } = meshOf(scene.textures.get(asset).source[0]!);
  const mesh = scene.add
    .mesh2d(0, 0, asset, vertices, quads)
    .setUseOrderedIndices(true)
    .setDepth(depth)
    .setVertexRoundMode("off")
    .setRenderNodeRole("BatchHandler", meshNode(scene));
  mesh.indicesOrdered = quads;
  scene.backdropItems.set(key, mesh);
  return mesh;
}

/** Shared distant decorations have no model objects or per-instance baked textures. */
export function drawDecorations(
  scene: BackdropContext,
  galaxy: GalaxyNumber,
  backdrop: GalaxyBackdrop,
  camera: readonly [number, number],
  used: Set<string>,
  view?: readonly [number, number],
): void {
  if (scene.model.galaxyMapShownInFlight) {
    return;
  }
  for (const item of viewDecorations(backdrop, camera, view)) {
    if (!scene.textures.exists(item.asset)) {
      continue;
    }
    const key = `backdrop-decoration-${galaxy}-${item.id}`;
    if (item.bodies) {
      if (!decorationMeshes.has(item.bodies) && !scene.arrival.makes()) {
        continue;
      }
      used.add(key);
      decorationItem(scene, key, item.asset, item.bodies)
        .setPosition(item.x, item.y)
        .setScale(item.width, item.height)
        .setAngle(item.rotation)
        .setVisible(true);
      continue;
    }
    backdropItem(scene, key, item.asset, BACKDROP_DEPTH.decorations, used)
      .setRenderNodeRole("BatchHandler", "BatchHandlerQuadSingle")
      .setPosition(item.x, item.y)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(item.width, item.height)
      .setAngle(item.rotation);
  }
}

// A motif's triangles as vertex indices into its rings laid end to end, edge ring first: the
// rings filled even-odd, each hole ring cut from the edge.
const motifTriangles = new WeakMap<GalaxyBackdrop["plates"]["motif"], readonly number[]>();

function trianglesOf(motif: GalaxyBackdrop["plates"]["motif"]): readonly number[] {
  let triangles = motifTriangles.get(motif);
  if (!triangles) {
    const holes: number[] = [];
    let count = 0;
    for (const ring of motif.rings) {
      if (count > 0) {
        holes.push(count);
      }
      count += ring.length;
    }
    triangles = Geom.Polygon.Earcut(motif.rings.flat(2), holes);
    motifTriangles.set(motif, triangles);
  }
  return triangles;
}

/**
 * L1: the motif plates in view, darker steps multiplied by their grey, lighter ones screened,
 * each drawn as its motif's triangles so hole rings stay clear. Returns the triangles filled.
 */
export function drawPlates(
  scene: BackdropContext,
  rules: BackdropRules,
  backdrop: GalaxyBackdrop,
  camera: readonly [number, number],
  view?: readonly [number, number],
): number {
  scene.plateInk ??= {
    multiply: scene.add
      .graphics()
      .setDepth(BACKDROP_DEPTH.multiply)
      .setBlendMode(BlendModes.MULTIPLY)
      .setVertexRoundMode("off"),
    screen: scene.add
      .graphics()
      .setDepth(BACKDROP_DEPTH.screen)
      .setBlendMode(BlendModes.SCREEN)
      .setVertexRoundMode("off"),
  };
  const triangles = trianglesOf(backdrop.plates.motif);
  let filled = 0;
  for (const plate of viewPlates(rules, backdrop, camera, view)) {
    const grey = plate.multiply === undefined ? 0 : Math.round(plate.multiply * 255);
    const ink =
      plate.multiply === undefined
        ? scene.plateInk.screen.fillStyle(hexColour(plate.screen!), 1)
        : scene.plateInk.multiply.fillStyle((grey << 16) | (grey << 8) | grey, 1);
    const points = plate.rings.flat();
    for (let k = 0; k < triangles.length; k += 3) {
      const a = points[triangles[k]!]!;
      const b = points[triangles[k + 1]!]!;
      const c = points[triangles[k + 2]!]!;
      ink.fillTriangle(a[0], a[1], b[0], b[1], c[0], c[1]);
      filled++;
    }
  }
  return filled;
}

/** L3: both star depths as tinted antialiased discs, unsnapped, with their twinkle. */
export function drawStars(
  scene: BackdropContext,
  rules: BackdropRules,
  backdrop: GalaxyBackdrop,
  camera: readonly [number, number],
  view?: readonly [number, number],
): void {
  const tint = hexColour(backdrop.stars.color);
  const stars = viewStars(
    rules,
    backdrop,
    camera,
    scene.time.now / 1000,
    scene.reducedMotion,
    view,
  );
  for (const [index, star] of stars.entries()) {
    if (!mayBake(scene, starKey(star.r))) {
      continue;
    }
    const disc = starDisc(scene, star.r);
    let image = scene.starImages[index];
    if (!image) {
      image = scene.add
        .image(0, 0, disc.key)
        .setDepth(BACKDROP_DEPTH.stars)
        .setVertexRoundMode("off")
        .setDisplaySize(disc.size, disc.size);
      scene.starImages.push(image);
    }
    // Most frames change only a star's place and twinkle: its disc and tint are set on change.
    if (image.texture.key !== disc.key) {
      image.setTexture(disc.key).setDisplaySize(disc.size, disc.size);
    }
    if (image.tintTopLeft !== tint) {
      image.setTint(tint);
    }
    image.setPosition(star.x, star.y).setAlpha(star.alpha).setVisible(true);
  }
}

/** Each star radius's baked disc and its drawn size, by scene. */
const starDiscs = new WeakMap<object, Map<number, { key: string; size: number }>>();

const starKey = (r: number) => `backdrop-star-${r}`;

function starDisc(scene: BackdropContext, r: number): { key: string; size: number } {
  const discs = getOrInsertComputed(scene, () => new Map(), starDiscs);
  let disc = discs.get(r);
  if (!disc || !scene.textures.exists(disc.key)) {
    const key = starKey(r);
    bakeTexture(scene, key, () => paintDisc(r, MAX_RENDER_SCALE));
    disc = { key, size: scene.textures.get(key).source[0]!.width / MAX_RENDER_SCALE };
    discs.set(r, disc);
  }
  return disc;
}

/** L4: the dust streaks, 1 px lines of one length at the galaxy's angle and alpha. */
export function drawStreaks(
  scene: BackdropContext,
  rules: BackdropRules,
  backdrop: GalaxyBackdrop,
  camera: readonly [number, number],
  view?: readonly [number, number],
): void {
  scene.streakInk ??= scene.add
    .graphics()
    .setDepth(BACKDROP_DEPTH.streaks)
    .setVertexRoundMode("off");
  scene.streakInk.lineStyle(
    rules.streaks.width,
    hexColour(backdrop.streaks.color),
    backdrop.streaks.alpha,
  );
  for (const streak of viewStreaks(rules, backdrop, camera, view)) {
    const [from, to] = streakEnds(streak);
    scene.streakInk.lineBetween(from[0], from[1], to[0], to[1]);
  }
}

/** A seeded backdrop rock with its drawn size, depth and the keys of its two sprites. */
interface RockCell {
  readonly depth: number;
  /** The background-filled silhouette under the rock. */
  readonly fill: string;
  readonly height: number;
  readonly key: string;
  readonly rock: BackdropRock;
  readonly width: number;
}

/** One rock depth's rocks in the cells around the camera's cell, rebuilt when that cell changes. */
interface RockWindow {
  readonly catalog: AsteroidArtCatalog;
  readonly cells: readonly RockCell[];
  readonly galaxy: GalaxyNumber;
  readonly gx: number;
  readonly gy: number;
  readonly rule: BackdropRockRule;
  readonly seed: number;
  readonly span: number;
}

const rockWindows = new WeakMap<BackdropContext, Map<string, RockWindow>>();

/** The rock depths back to front: far rocks under the specks and rocks. */
const ROCK_DEPTHS = [
  { band: BACKDROP_DEPTH.farRocks, name: "far", rule: (rules: BackdropRules) => rules.farRocks },
  { band: BACKDROP_DEPTH.rocks, name: "near", rule: (rules: BackdropRules) => rules.rocks },
] as const;

function releaseSprite(scene: BackdropContext, key: string): void {
  const sprite = scene.backdropSprites.get(key);
  if (sprite) {
    sprite.destroy();
    scene.backdropSprites.delete(key);
  }
}

function releaseRock(scene: BackdropContext, cell: RockCell): void {
  releaseSprite(scene, cell.fill);
  releaseSprite(scene, cell.key);
}

/** The window of rock depth `name` for the camera's cell, its sprites released as cells leave. */
function rockWindow(
  scene: BackdropContext,
  catalog: AsteroidArtCatalog,
  flight: FlightState,
  depth: (typeof ROCK_DEPTHS)[number],
  rule: BackdropRockRule,
  span: number,
): RockWindow {
  const windows = getOrInsertComputed(scene, () => new Map<string, RockWindow>(), rockWindows);
  const { cell, parallax } = rule;
  const gx = Math.floor((flight.player.x * parallax) / cell);
  const gy = Math.floor((flight.player.y * parallax) / cell);
  const last = windows.get(depth.name);
  const same =
    last?.catalog === catalog &&
    last.rule === rule &&
    last.galaxy === flight.galaxy &&
    last.seed === flight.seed;
  if (same && last.gx === gx && last.gy === gy && last.span === span) {
    return last;
  }
  const cells: RockCell[] = [];
  for (let x = gx - span; x <= gx + span; x++) {
    for (let y = gy - span; y <= gy + span; y++) {
      const rock = backdropRock(catalog, rule, flight.seed, x, y);
      if (rock) {
        const key = `${depth.name}:${x},${y}`;
        cells.push({
          depth: backdropRockDepth(depth.band, (rock.x + rock.y) / 2),
          fill: `${key}:fill`,
          height: rock.sprite.display.height * rock.scale,
          key,
          rock,
          width: rock.sprite.display.width * rock.scale,
        });
      }
    }
  }
  if (last) {
    // A cell keeps its rock while the seed and rule hold, so its sprites stay with it.
    const kept = new Set(same ? cells.map(({ key }) => key) : []);
    for (const old of last.cells) {
      if (!kept.has(old.key)) {
        releaseRock(scene, old);
      }
    }
  }
  const window = { catalog, cells, galaxy: flight.galaxy, gx, gy, rule, seed: flight.seed, span };
  windows.set(depth.name, window);
  return window;
}

/**
 * Backdrop rocks under every play object (art/backdrop.md, Rocks), both depths at their own
 * parallax and cell: greyscale sprites multiplied by the galaxy's backdropLit and moved toward
 * the field background to the depth's value while staying opaque. Each rock draws as a
 * background-filled silhouette and the tinted rock over it at alpha `value`, the pair adjacent
 * at one depth: equal depths keep their creation order, so pairs never interleave. Rocks of a
 * depth draw back to front by projected y. The cells are seeded only when the camera's cell
 * changes, so a frame moves the rocks in view and allocates nothing.
 */
export function drawBackdrop(
  scene: BackdropContext,
  flight: NonNullable<typeof scene.model.state.flight>,
  zoom: number | null = null,
): void {
  const catalog = scene.asteroidArt;
  const rules = scene.backdropRules;
  const backdrop = scene.galaxyBackdrops.get(flight.galaxy);
  if (!catalog || !rules || !backdrop) {
    return;
  }
  const tint = hexColour(backdropTint(catalog, flight.galaxy).backdropLit);
  const background = hexColour(backdrop.background);
  const [viewWidth, viewHeight] = fieldView(scene, zoom);
  const [widest, tallest] = fieldView(scene, zoom === null ? null : 0.5);
  const extraX = Math.max(0, (viewWidth - SCREEN.width) / 2);
  const extraY = Math.max(0, (viewHeight - SCREEN.height) / 2);
  for (const depth of ROCK_DEPTHS) {
    const rule = depth.rule(rules);
    const span = Math.ceil((Math.max(widest, tallest) * 1.5) / rule.cell) + 1;
    const window = rockWindow(scene, catalog, flight, depth, rule, span);
    // The layer origin as projectLayer takes it, applied inline so a frame allocates no points.
    const ox = flight.player.x * rule.parallax;
    const oy = flight.player.y * rule.parallax;
    for (const cell of window.cells) {
      const { height, rock, width } = cell;
      const x = rock.x - ox;
      const y = rock.y - oy;
      const sx = SCREEN.width / 2 + x - y;
      const sy = SCREEN.height / 2 + (x + y) / 2;
      if (
        !rockTexture(scene, rock.sprite.file) ||
        sx < -width - extraX ||
        sy < -height - extraY ||
        sx > SCREEN.width + width + extraX ||
        sy > SCREEN.height + height + extraY
      ) {
        releaseRock(scene, cell);
        continue;
      }
      let fill = scene.backdropSprites.get(cell.fill);
      let top = scene.backdropSprites.get(cell.key);
      if (!fill || !top) {
        releaseRock(scene, cell);
        const { file, pivot } = rock.sprite;
        fill = scene.add
          .image(0, 0, file)
          .setDepth(cell.depth)
          .setOrigin(pivot.x, pivot.y)
          .setDisplaySize(width, height)
          .setTint(background)
          .setTintMode(TintModes.FILL);
        top = scene.add
          .image(0, 0, file)
          .setDepth(cell.depth)
          .setOrigin(pivot.x, pivot.y)
          .setDisplaySize(width, height)
          .setTint(tint)
          .setAlpha(rule.value);
        scene.backdropSprites.set(cell.fill, fill);
        scene.backdropSprites.set(cell.key, top);
      }
      fill.setPosition(sx, sy).setVisible(true);
      top.setPosition(sx, sy).setVisible(true);
    }
  }
}
