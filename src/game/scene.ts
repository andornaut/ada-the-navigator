import {
  frameSteps,
  holdStepClock,
  startStepClock,
  type StepClock,
} from "@andornaut/game-kit/runtime/clock/fixedStep";
import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { type LoaderWatch, watchLoader } from "@andornaut/game-kit/runtime/load/phaser/watchLoader";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import type { StoreLoadResult } from "@andornaut/game-kit/runtime/save/saveStore";
import { filterWithoutUpload } from "@andornaut/game-kit/runtime/view/phaser/textureFilter";
import { safeGameArea } from "@andornaut/game-kit/runtime/view/playView";
import { viewShift } from "@andornaut/game-kit/runtime/view/renderScale";
import {
  createFrameDemand,
  type FrameDemand,
  WAKE_WINDOW_EVENTS,
  wakeOn,
} from "@andornaut/game-kit/runtime/web/pwa/dom/frameDemand";
import { watchVisibilitySignals } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";
import { GameObjects, Loader, Renderer, Scale, Scene, Scenes, Textures } from "phaser";

import {
  type AboardArt,
  ADA_DEPTH,
  ADA_LAYERS,
  ADA_MISSILES,
  type BackdropHaze,
  type BackdropRules,
  backdropTint,
  beam,
  blastEdges,
  type BlinkArt,
  type CacheArt,
  clipBehind,
  type CoreManifest,
  craftFrameSets,
  type DebrisArt,
  type DestructionData,
  type DrawnBox,
  drawnBox,
  effectBox,
  type EffectShape,
  type EnemyArt,
  enemyBolt,
  enemyFan,
  enemyJetsPath,
  enemyMissileFlame,
  enemyPellet,
  enemyShardsPath,
  type EnemyWeaponsArt,
  type EngineJets,
  FALLBACK_SPACE_PALETTE,
  fanVolley,
  fileFilter,
  foregroundEdge,
  FORWARD_FLIGHT_KEY,
  FORWARD_FLIGHT_PATH,
  type ForwardFlightJets,
  type GalaxyBackdrop,
  galaxyLoadsAtOnce,
  type GalaxyManifest,
  galaxyManifestKey,
  galaxyManifestPaths,
  type GalaxyStationArt,
  hasPlayerHeadingPackage,
  heldFade,
  HIT_FLASH_FILL,
  hitFlashAlpha,
  hitFlashBands,
  HitFlashes,
  type HubArt,
  impactEffect,
  inkEdges,
  type JetDisplay,
  jetOccluderRegions,
  jetsInFront,
  jetTriangles,
  type JobArt,
  joinsJets,
  type LampLight,
  laserBolt,
  LIGHT_FIELD,
  lightGalaxy,
  type LoopArt,
  missileFlame,
  missileFrame,
  missileKind,
  missileSolid,
  ModelFeedback,
  overlaps,
  pellet,
  type ProjectArtSet,
  readDestruction,
  readForwardFlightJets,
  readGalaxyManifest,
  readShards,
  readSidecars,
  screenAngle,
  selectPaintedShipAsset,
  type ShardData,
  type ShipJets,
  type Sidecars,
  Silhouettes,
  skipShipPreload,
  type SpacePalette,
  SPECK_RADIUS,
  speckField,
  spriteOwner,
  staleSpriteKeys,
  type StardustArt,
  type StationArt,
  type StrandedCraftArt,
  type StreakSpec,
  SvgRasters,
  type TowLine,
  travelJets,
  type UpgradePickupArt,
  type WeaponSolids,
  type WhaleArt,
  type WhirlpoolProjects,
} from "../art/index.ts";
import { FOLLOWING_LOST_SHIP } from "../data/andromeda.ts";
import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { INDUSTRIAL_BODY_KEYS } from "../data/enemyIdentity.ts";
import type { FeatureName } from "../data/featureTrails.ts";
import { HIT_SHAKE } from "../data/layout.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { SCREEN } from "../data/screen.ts";
import { FLIGHT_FRAME_STEPS, SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import { OVERNIGHT_SLEEP } from "../data/storybook.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { coarsePointer } from "../input/index.ts";
import { requiredSceneFile } from "../loading/game/index.ts";
import { requiredReady, waitedProgress } from "../loading/index.ts";
import { followingLostShip } from "../model/andromeda/index.ts";
import {
  activeBeamFlashes,
  activeWeaponImpacts,
  drawnBeamFlash,
  engineThrust,
  takeFlightAudio,
} from "../model/flight/index.ts";
import { type Entropy, GameModel } from "../model/game/index.ts";
import {
  type ContextQuestDetails,
  type Current,
  type FlightInput,
  type FlightState,
  friendBobbinRings,
  type GainSnapshot,
  type GameSave,
  heldActivity,
  nosePoint,
  projectileOpacity,
  shipHeading,
  shipSilhouette,
  shipTuning,
} from "../model/index.ts";
import { allyWing } from "../model/phantom/allies/index.ts";
import { FeedbackSound } from "../platform/index.ts";
import {
  aboardGalaxy,
  type BoxOccupant,
  type ConversationBox,
  type createBossHud,
  type createCourseClock,
  type createFpsCounter,
  type createGalaxyMap,
  type createJumpOverlay,
  type createRestartCard,
  type createStationView,
  type createStorybook,
  EmergencyReturn,
  type GalaxyMapView,
  type JumpScene,
  returnedOnDepletion,
  storyCoversScene,
  type WarpPaint,
} from "../ui/index.ts";
import { SAFE_AREA } from "../ui/layout/index.ts";
import { StoryShell } from "../ui/start/index.ts";
import { cameraWorldView, parentFit, playViewport, sceneFit } from "./camera/index.ts";
import { preloadTouchChrome } from "./chrome/index.ts";
import { createControls } from "./controls/index.ts";
import { idleFrame } from "./frameDemand.ts";
import { drawFriendStory } from "./friendStories/index.ts";
import { JumpSignal } from "./heldOffer.ts";
import {
  clearPhantomSong,
  drawPhantomAllies,
  drawPhantomFlagship,
  drawPhantomSettlement,
  loadProjectAllies,
} from "./phantom/index.ts";
import { setRendering } from "./renderLoop.ts";
import { aheadGalaxy, aheadPage, aheadPieces, heldFiles } from "./sceneAhead.ts";
import { drawAndromeda } from "./sceneAndromeda.ts";
import {
  filterTexture,
  flightShipMask,
  loadGalaxyArt,
  loadGalaxyAsset,
  loadSvg,
  materialShipHeading,
  paintInUse,
  pixelsLost,
  queueCoralEnemyData,
  queueCoreSvgSheets,
  queueShipMaterialSources,
  queueSvg,
  rasterAgain,
  rasterDrawn,
  releasePixels,
  startRockLoads,
} from "./sceneAssets.ts";
import { LoadAhead } from "./sceneAssets/loadAhead.ts";
import {
  flightSliceMs,
  INLINE_LOAD_SLICE,
  type LoadPace,
  paceInlineLoads,
} from "./sceneAssets/pacedLoads.ts";
import { splitSheetFiles } from "./sceneAssets/sheetFiles.ts";
import { packInlineSvgs, pagePackPorts } from "./sceneAssets/svgPacks.ts";
import {
  aboardField,
  drawBackdrop,
  drawBackdropLayer,
  drawBackdropLayers,
} from "./sceneBackdrop.ts";
import { drawEarlyEncounters } from "./sceneEarlyEncounters.ts";
import {
  drawQuestConstellation,
  drawRockBreaks,
  drawZips,
  type RockBreak,
  startRockBreaks,
  startZips,
} from "./sceneEffects.ts";
import { drawEffect, drawEnemyWeapons, enemyWeaponsView } from "./sceneEnemies.ts";
import { drawFeatureTrails, type FeatureTrail, type LoadedTrail } from "./sceneFeatureTrails.ts";
import { ForwardJetComposition } from "./sceneForwardJets.ts";
import { createGuideLights } from "./sceneGuideLights.ts";
import {
  drawCompromisedShield,
  drawFeedback,
  drawIndicators,
  drawKeylines,
  drawUseCallout,
  fillJetKeyline,
  fillJets,
  keylineEdges,
  keylineSprite,
} from "./sceneHud.ts";
import { coverShip, endJump, jumpScene, setJumpView, spaceJumpScene } from "./sceneJump.ts";
import { observeMusic } from "./sceneMusic.ts";
import { createNeedleRenderer, needleRenderFrame } from "./sceneNeedle.ts";
import { drawGuidedCalf, drawObject } from "./sceneObjects.ts";
import { drawOreFields, hideOreFields, newOreFieldScenery } from "./sceneOreFields.ts";
import {
  flushScene,
  observeFeedback,
  observeWeaponEquip,
  questConstellationAge,
  refreshScene,
  renderConversation,
} from "./sceneRefresh.ts";
import type { RescueHandoffDisplay } from "./sceneRescueHandoff.ts";
import {
  ABOARD_KEY,
  type Asset,
  DESTRUCTION_PATH,
  screenToWorld,
  TITLE_SCREEN_KEY,
} from "./sceneShared.ts";
import { acknowledgeTargetDraws, beginPoiArtFrame } from "./sceneTargetMarkers.ts";
import { buildScene } from "./sceneUi.ts";
import {
  drawChartingLine,
  drawCurrents,
  drawJobs,
  drawLampLights,
  drawRescueHandoff,
  drawStoryShips,
  drawWhirlpoolProjects,
} from "./sceneWorld.ts";

type EmergencyMotion = "warping" | "reduced" | "deferred";

export class GameScene extends Scene {
  // Read from the save once the launch's update check lets the first screen show (build).
  model!: GameModel;
  shell!: StoryShell;
  controls!: ReturnType<typeof createControls>;
  ink!: GameObjects.Graphics;
  explorationWreckInk!: GameObjects.Graphics;
  ship!: GameObjects.Image;
  shipAssets: readonly Asset[] = [];
  // What Ada held last frame in this flight, for the item notices' gains.
  held: { readonly flight: object; readonly snapshot: GainSnapshot } | undefined;
  jets!: GameObjects.Graphics;
  private occludedHull: { image: GameObjects.Image; shape: GameObjects.Graphics } | undefined;
  shipJets: EngineJets | undefined;
  shipRetroJets: EngineJets | undefined;
  forwardJetComposition: ForwardJetComposition | undefined;
  private forwardFlight: ForwardFlightJets | undefined;
  private forwardFlightRequested = false;
  /** Shots and feedback draw above enemy sprites. */
  overlay!: GameObjects.Graphics;
  /** Ada's own shots still over her hull draw just beneath it, so they leave from her nose. */
  launchInk!: GameObjects.Graphics;
  /** Ada's missile frames still over her hull this frame, which draw with `launchInk`. */
  launching: GameObjects.Image[] = [];
  edgeMarkerInk!: GameObjects.Graphics;
  /** The hit flash's band around the game area, redrawn each frame while it fades. */
  hitFlashInk!: GameObjects.Graphics;
  /** When Ada's shield last took damage, in scene time ms. */
  hitAt = -Infinity;
  enemyJets!: GameObjects.Graphics;
  enemyArt = new Map<string, EnemyArt<Asset>>();
  enemySprites = new Map<string, GameObjects.Image>();
  useCallout: GameObjects.Sprite | undefined;
  /**
   * The Use callout's target and the Use action's name it shows, whether it is showing, when its
   * last fade began and where.
   */
  calloutState: { at: Vec; edge: number; id: string; label: string; showing: boolean } = {
    at: { x: 0, y: 0 },
    edge: -Infinity,
    id: "",
    label: "",
    showing: false,
  };
  /** Each destination's drawn top above its pivot over the frames it has shown, by id. */
  drawnTops = new Map<string, number>();
  /** Visible procedural destination extents for the current render pass. */
  destinationPlaceholderTops = new Map<string, number>();
  /** Each texture frame's topmost row at alpha 0.5 or more, as a fraction of its height. */
  frameTops = new Map<string, number>();
  /** Enemies drawn as vector placeholders this frame, while their frames load. */
  enemyPlaceholders = 0;
  /** The upgrade pickup's chevrons and climb, and when each pickup first drew, in ms. */
  upgradePickupArt: UpgradePickupArt | undefined;
  /** Art's missile and mine frames from the core manifest, once they read. */
  weaponSolids: WeaponSolids | undefined;
  /** Each of Ada's missiles' frame sprite, by shot id. */
  missileSprites = new Map<string, GameObjects.Image>();
  /** Each mine's frame sprite, sorted with its graphics, by mine id. */
  mineSprites = new Map<string, GameObjects.Image>();
  pickupSeen = new Map<string, number>();
  hitFlashes = new HitFlashes();
  // A heavy's part frames load on demand, once per archetype.
  partAssets: Asset[] = [];
  partLoads = new Set<string>();
  // A light field (art/galaxies.md "Light fields"): this frame's keylined sprites, each keyline's
  // eight ink copies by key, the ship jets' ink edge and the indicators' ink stroke layer.
  /** Whether the flight's galaxy draws foreground edges (foregroundEdge). */
  light = false;
  fieldLight = false;
  keyed: {
    depth: number | undefined;
    key: string;
    sprite: GameObjects.Image;
    width: number;
  }[] = [];
  keylines = new Map<string, GameObjects.Image[]>();
  /** Craft whose jets join their keyline: each one's jets in its own depth slot, by key. */
  craftJets = new Map<string, GameObjects.Graphics>();
  craftJetsDrawn = new Set<string>();
  silhouettes = new Silhouettes();
  // Every SVG's raster scale (art/svg/rasters.ts), from the canvas's fit when preload starts.
  rasters!: SvgRasters;
  jetKeyline!: GameObjects.Graphics;
  indicatorInk!: GameObjects.Graphics;
  stationArt: StationArt<Asset> | undefined;
  /** Each galaxy's own station art; a galaxy without it draws the shared station. */
  galaxyStations = new Map<GalaxyNumber, GalaxyStationArt<Asset>>();
  outpostArt: ReadonlyMap<string, StationArt<Asset>> = new Map();
  // Funded projects' world changes at the outposts (art/projects.md "World changes"): each reveal
  // in play by project, from its start on the flight clock, and its after state's group texture.
  // The flight clock runs only while flight does, so the pause card, the full-screen Map, a
  // station card or a dialogue neither starts a reveal under it nor plays one out.
  projectArt: ProjectArtSet<Asset> | undefined;
  flightLive = false;
  /** Last frame's storybook cover, so the conversation box settles once as a page covers it. */
  storyCovered = false;
  flightClock = 0;
  private flightStepClock: StepClock = startStepClock;
  /** A Use press from a frame that banked less than one flight step. */
  private flightUseHeld = false;
  reveals = new Map<string, number>();
  revealGroups = new Map<string, GameObjects.RenderTexture>();
  /** Art's enemy-only weapon effects, once enemy-weapons.json loads and validates. */
  enemyWeaponsArt: EnemyWeaponsArt | undefined;
  /** Each mine's graphics by mine id and its glow's by `glow:` and that id, sorted with the play objects. */
  mineInk = new Map<string, Phaser.GameObjects.Graphics>();
  /** Each salvaged heavy composed into one texture, dimmed as a group, by enemy id. */
  salvagedGroups = new Map<string, GameObjects.RenderTexture>();
  // Whirlpool's nursery beacon and current-map buoys (whirlpoolProjects.ts), the buoys' sprites
  // by buoy, and the whales' current with the family position it was found from.
  whirlpoolProjects: WhirlpoolProjects<Asset> | undefined;
  // The station jobs' art (jobArt.ts): the landmarks' layer sprites by landmark and layer, those
  // drawn this frame, and the search's lost-item glint.
  jobArt: JobArt<Asset> | undefined;
  landmarkSprites = new Map<string, GameObjects.Image>();
  landmarksDrawn = new Set<string>();
  glintSprite: GameObjects.Image | undefined;
  buoySprites = new Map<string, GameObjects.Image>();
  whalesCurrentFor: { current: Current | null; family: Vec } | undefined;
  // The core manifest's assets and every loaded galaxy manifest's, with their data links.
  // The core manifest's entry ids, apart from the galaxies' own.
  coreAssetIds: readonly string[] = [];
  manifest: {
    assets: readonly Asset[];
    backdropLayers?: string;
    cartwheelDebris?: string;
    jobs?: string;
    tow?: string;
    whales?: string;
    whirlpoolCurrents?: string;
    whirlpoolDebris?: string;
  } = { assets: [] };
  // Each galaxy's manifest path from the core manifest, and the galaxy manifests loaded so far:
  // Sunflower's at boot, every other galaxy's with its art on its first flight.
  galaxyManifestPaths: Partial<Record<GalaxyNumber, string>> = {};
  galaxyManifests = new Map<GalaxyNumber, GalaxyManifest<Asset>>();
  galaxyLoads = new Set<GalaxyNumber>();
  private readonly ahead = new LoadAhead<GalaxyNumber>({
    files: () => heldFiles(this),
    now: () => performance.now(),
    pieces: (galaxy) => aheadPieces(this, galaxy),
  });
  hubArt: HubArt<Asset> | undefined;
  buoyArt: StationArt<Asset> | undefined;
  craftArt: ReadonlyMap<string, EnemyArt<Asset>> = new Map();
  /** Each story craft's nose distance by heading, for its docked spot (art/cartwheel.md). */
  // Every galaxy's tow line, and each galaxy's stranded craft by id; a rescue keeps its
  // placeholder craft or line until its art loads.
  towLine: TowLine | undefined;
  strandedCraft = new Map<GalaxyNumber, ReadonlyMap<string, StrandedCraftArt<Asset>>>();
  towInk!: GameObjects.Graphics;
  towSprite!: GameObjects.Image;
  friendTowSprite!: GameObjects.Image;
  // The guided calf's heading, kept while it rests.
  calfHeading = 0;
  // Cartwheel's claim jumpers; a claim archetype without loaded art draws the coral family's.
  // Each galaxy family's art, shards and part frames (GALAXY_FAMILIES), by family.
  familyArts = new Map<string, Map<string, EnemyArt<Asset>>>();
  familyShards = new Map<string, Map<string, NonNullable<ReturnType<typeof readShards>>>>();
  familyParts = new Map<string, readonly Asset[]>();
  debrisArt: ReadonlyMap<GalaxyNumber, DebrisArt> = new Map();
  lampLight: LampLight | undefined;
  streakSpec: StreakSpec | undefined;
  // Each galaxy's trail data once loaded, and the trail built for the flight's place.
  trailArt = new Map<FeatureName, LoadedTrail>();
  featureTrails = new Map<FeatureName, FeatureTrail>();
  // The dust and scenery rocks of Cartwheel's ore fields near Ada.
  oreFields = newOreFieldScenery();
  stardustArt: StardustArt<Asset> | undefined;
  cacheArt: CacheArt<Asset> | undefined;
  holodiskArt: LoopArt<Asset> | undefined;
  beaconArt: BlinkArt<Asset> | undefined;
  ammoPackArt: LoopArt<Asset> | undefined;
  // Discovery caches Ada has approached in this flight; a lit cache stays lit.
  litCaches = new Set<string>();
  litFlight: number | undefined;
  destruction: DestructionData | undefined;
  shards = new Map<string, ShardData>();
  // Art's rocks and backdrop; their frames load on demand.
  readonly asteroidArt = ASTEROID_ART;
  backdropSprites = new Map<string, GameObjects.Image>();
  // Each galaxy's fixed backdrop layer once loaded (its haze texture or its painted band) and the
  // one image that draws it.
  backdrops = new Map<GalaxyNumber, Pick<BackdropHaze, "asset" | "height" | "width">>();
  backdropImage: GameObjects.Image | null = null;
  // The backdrop layers (art/backdrop.md): Art's shared rules, each galaxy's backdrop once read,
  // and the objects that draw the sky, the far items and planets by key, the plates, the stars
  // and the dust streaks.
  backdropRules: BackdropRules | undefined;
  galaxyBackdrops = new Map<GalaxyNumber, GalaxyBackdrop>();
  skyImage: GameObjects.Image | null = null;
  backdropItems = new Map<string, GameObjects.Image | GameObjects.Mesh2D>();
  plateInk: Record<"multiply" | "screen", GameObjects.Graphics> | null = null;
  starImages: GameObjects.Image[] = [];
  streakInk: GameObjects.Graphics | null = null;
  // Art's aboard pages (art/aboard.md): the field zoom, ship placement and jump-home jets.
  aboardArt: AboardArt | null = null;
  // Rock SVGs requested from the loader, and whether new ones wait for a start.
  rockRequests = new Set<string>();
  rockQueued = false;
  whaleArt: WhaleArt<Asset> | undefined;
  whaleRequests = new Set<string>();
  // Collected pickups zipping into the ship: a copy of each one's sprite as last drawn.
  zips: {
    readonly from: Vec;
    readonly height: number;
    readonly sprite: GameObjects.Image;
    readonly startedMs: number;
    readonly width: number;
  }[] = [];
  // Destroyed rocks keep the last displayed pose while the break effect plays.
  rockBreaks: RockBreak[] = [];
  reducedMotion = false;
  /** Whether the last save failed, so the save status waits for a free box. */
  savingUnavailable = false;
  boxOccupant: BoxOccupant | null = null;
  // Art's quantum jump: the overlay, whether a jump is playing (flight pauses), whether the
  // presentation holds the source scene, whether the warp ship covers Ada's, the last drawn space
  // scene's specks, and the warp ship's paint: its source and the scheme last loaded.
  quantum: ReturnType<typeof createJumpOverlay> | null = null;
  warpZoom: number | null = null;
  readonly jumps = new JumpSignal();
  get jumping(): boolean {
    return this.jumps.active;
  }
  set jumping(value: boolean) {
    this.jumps.active = value;
  }
  readonly emergencyReturn = new EmergencyReturn();
  private emergencyMotion: EmergencyMotion | "lead" = "deferred";
  private holdSource = false;
  get holdingJumpSource(): boolean {
    return this.holdSource;
  }
  private displayedFlight: FlightState | null = null;
  private arrivalDraw: { flight: FlightState; onRender: () => void } | undefined;
  rescueHandoff: RescueHandoffDisplay | undefined;
  private readonly drawGuideLights = createGuideLights();
  private needleFlight: FlightState | undefined;
  private needleRenderer: ReturnType<typeof createNeedleRenderer> | undefined;
  warpCover = false;
  specks: Vec[] = [];
  warpPaint: (() => WarpPaint) | null = null;
  warpScheme = "";
  // Painted ship frames load only for the scheme in use.
  paintAssets: Asset[] = [];
  paintLoads = new Set<string>();
  settingsOpen = false;
  screenOn = false;
  // The local map's Galaxies: the galaxy map over the paused flight; refused in danger, never
  // while towing (pause.ts galaxiesAvailable). Set once the scene's commands are ready.
  openGalaxies: () => void = () => {};
  startShown = false;
  enabled: boolean | undefined;
  // The model's Use refusal count the Use disc has already cued.
  useRefusals = 0;
  private durable = "";
  private savedAt = 0;
  // The game loop's frame demand while the entry is current.
  private frames: FrameDemand | undefined;
  feedback = new ModelFeedback();
  feedbackSound = new FeedbackSound();
  screenShake = true;
  palette = FALLBACK_SPACE_PALETTE;
  // The palette at home and before a galaxy is set, and each galaxy's retinted field.
  basePalette = FALLBACK_SPACE_PALETTE;
  galaxyPalettes: ReadonlyMap<GalaxyNumber, SpacePalette> = new Map();
  // The galaxies whose field is light, from the same galaxies.json as their palettes.
  lightGalaxies: ReadonlySet<GalaxyNumber> = new Set();
  // The space background in use: the flight's galaxy field, else the base palette's.
  spaceBackground = FALLBACK_SPACE_PALETTE.background;
  station!: ReturnType<typeof createStationView>;
  storybook!: ReturnType<typeof createStorybook>;
  galaxies!: ReturnType<typeof createGalaxyMap>;
  // Each galaxy's route map marker hue, from Art's galaxies.json, and its preview cards.
  routeGalaxies: () => GalaxyMapView["galaxies"] = () => [];
  restartCard!: ReturnType<typeof createRestartCard>;
  fpsCounter!: ReturnType<typeof createFpsCounter>;
  bossHud?: ReturnType<typeof createBossHud>;
  courseClock?: ReturnType<typeof createCourseClock>;
  conversationBox!: ConversationBox;
  // The loader runs the player waits for show the loading bar; on-demand art loads silently. The
  // kit's watch also gives every file the loader's timeout and retries failed loads in rounds.
  loads: LoaderWatch | undefined;
  pace!: LoadPace;

  entryCurrent: () => boolean = () => true;
  entryFailure: ((error: unknown) => void) | undefined;
  entryCreate: ((create: () => void) => void) | undefined;
  registerEntryCleanup: ((cleanup: () => void) => () => void) | undefined;
  disposeEntryResources: (() => void) | undefined;

  readonly initialSave: StoreLoadResult<GameSave>;
  readonly entropy: Entropy;
  readonly frameTurn: Parameters<typeof createControls>[1]["frameTurn"];
  bootUiManifest?: unknown;

  constructor(
    entropy: Entropy,
    initialSave: StoreLoadResult<GameSave>,
    frameTurn: GameScene["frameTurn"],
  ) {
    super("game");
    this.initialSave = initialSave;
    this.entropy = entropy;
    this.frameTurn = frameTurn;
  }

  preload(): void {
    if (!this.entryCurrent()) {
      return;
    }
    try {
      this.preloadEntry();
    } catch (error) {
      if (this.entryFailure) {
        this.entryFailure(error);
      } else {
        throw error;
      }
    }
  }

  /** Whether the flight is on screen: in space, past the jump's cover. Preload has no model yet. */
  private flightShows(): boolean {
    return (this.model as GameModel | undefined)?.state.mode === "space" && !this.warpCover;
  }

  private preloadEntry(): void {
    filterWithoutUpload(this.game.renderer);
    // A sheet's frames start a few each frame; fewer once the flight shows, so it keeps its pace.
    this.pace = paceInlineLoads(this.load, (elapsed) =>
      this.flightShows()
        ? flightSliceMs(elapsed)
        : ((this.jumping ? undefined : this.ahead.sliceMs) ?? INLINE_LOAD_SLICE.covered),
    );
    this.events.once(Scenes.Events.SHUTDOWN, this.pace.stop);
    this.events.once(Scenes.Events.SHUTDOWN, splitSheetFiles(this.load));
    this.events.once(
      Scenes.Events.SHUTDOWN,
      packInlineSvgs(this.load, {
        ...pagePackPorts,
        loaded: (key, pixels) => releasePixels(this, key, pixels),
      }),
    );
    // Each time the scene starts, before its files queue; scene shutdown disposes it.
    this.loads = watchLoader(
      {
        console,
        progress: waitedProgress,
        retryMode: (failure) => (requiredSceneFile(failure) ? "manual" : "automatic"),
        timer: window,
      },
      this,
    );
    this.loads.waitFor();
    // Preload runs before followFrameTurn sizes the canvas, so the raster scale starts from the
    // fit the canvas's parent will give.
    const parent = this.game.canvas.parentElement;
    this.rasters = new SvgRasters(parent ? parentFit(window.devicePixelRatio, parent).zoom : 1);
    // Each texture file samples by its kind (textures.ts) once it loads; an SVG asked for at a
    // raster scale since replaced rasterises again.
    this.load.on(Loader.Events.FILE_COMPLETE, (key: string, type: string) => {
      if (!this.entryCurrent()) {
        return;
      }

      const filter = fileFilter(type);
      if (filter && this.textures.exists(key)) {
        filterTexture(this, key, filter);
      }
      const stale = type === "svg" ? this.rasters.loaded(key) : undefined;
      if (stale) {
        rasterAgain(this, [stale]);
      }
    });
    // Coral's shards need the destruction data's archetypes and core's sidecars map, so whichever
    // of the two files completes second queues them.
    let shardArchetypes: readonly string[] | undefined;
    let coreSidecars: Sidecars | undefined;
    const queueShards = () => {
      if (!shardArchetypes || !coreSidecars) {
        return;
      }
      for (const archetype of shardArchetypes) {
        const path = enemyShardsPath(coreSidecars, archetype);
        if (path) {
          this.load.json(`shards-${archetype}`, path);
        }
      }
      shardArchetypes = undefined;
    };
    this.load.once("filecomplete-json-art-manifest", () => {
      if (!this.entryCurrent()) {
        return;
      }
      try {
        const manifest = this.cache.json.get("art-manifest") as CoreManifest<Asset>;
        if (
          !hasPlayerHeadingPackage(
            ECONOMY.paintOrder.filter((paint) => paint !== ECONOMY.defaultPaint),
            manifest,
          )
        ) {
          throw new Error("Player art requires the complete active heading package");
        }
        if (manifest.spacePalette) {
          this.load.json("space-palette", manifest.spacePalette);
        }
        if (typeof manifest.galaxyFields === "string") {
          this.load.json("galaxy-fields", manifest.galaxyFields);
        }
        // The galaxies map is paths, never inline data: only a string path is loaded.
        this.galaxyManifestPaths = galaxyManifestPaths(manifest.galaxies);
        const sunflower = this.galaxyManifestPaths[1];
        if (sunflower) {
          this.load.once(`filecomplete-json-${galaxyManifestKey(1)}`, () => {
            if (!this.entryCurrent()) {
              return;
            }
            const galaxy = readGalaxyManifest<Asset>(this.cache.json.get(galaxyManifestKey(1)));
            const assets = galaxy?.assets ?? [];
            queueCoreSvgSheets(
              this,
              () => this.entryCurrent(),
              (error) => console.warn(error),
              assets,
            );
            for (const asset of assets) {
              loadGalaxyAsset(this, asset);
            }
          });
          this.load.json(galaxyManifestKey(1), sunflower);
        }
        if (manifest.quantumJump) {
          this.load.json("quantum-jump", manifest.quantumJump);
        }
        if (manifest.enemyWeapons) {
          this.load.json("enemy-weapons", manifest.enemyWeapons);
        }
        if (manifest.titleScreen) {
          this.load.json(TITLE_SCREEN_KEY, manifest.titleScreen);
        }
        if (manifest.aboard) {
          this.load.json(ABOARD_KEY, manifest.aboard);
        }
        const sidecars = readSidecars(manifest.sidecars);
        if (!sidecars) {
          throw new Error("The art manifest's sidecars map is malformed");
        }
        queueShipMaterialSources(this, manifest);
        queueCoralEnemyData(this, manifest.assets, sidecars);
        // Story craft that several galaxies fly are in core; their jets load with it.
        for (const craft of craftFrameSets(manifest.assets).keys()) {
          const jets = enemyJetsPath(sidecars, craft);
          if (jets) {
            this.load.json(`craft-jets-${craft}`, jets);
          }
        }
        coreSidecars = sidecars;
        queueShards();
        queueCoreSvgSheets(
          this,
          () => this.entryCurrent(),
          (error) => {
            if (this.entryFailure) {
              this.entryFailure(error);
            } else {
              throw error;
            }
          },
          manifest.assets,
        );
        for (const asset of manifest.assets) {
          // Painted hulls, heavy parts and whale frames load when needed. Legacy thrust frames
          // are unused. Each galaxy has its own art manifest.
          if (
            asset.svgSheet ||
            skipShipPreload(asset) ||
            !galaxyLoadsAtOnce(asset) ||
            materialShipHeading(asset) !== undefined
          ) {
            continue;
          }
          if (asset.path.endsWith(".svg")) {
            loadSvg(this, asset);
          } else if (asset.frameWidth && asset.frameHeight) {
            this.load.spritesheet(asset.id, asset.path, {
              frameHeight: asset.frameHeight,
              frameWidth: asset.frameWidth,
            });
          }
        }
      } catch (error) {
        if (this.entryFailure) {
          this.entryFailure(error);
        } else {
          throw error;
        }
      }
    });
    this.load.once("filecomplete-json-destruction", () => {
      if (!this.entryCurrent()) {
        return;
      }
      const data = readDestruction(this.cache.json.get("destruction"));
      if (!data) {
        return;
      }
      queueSvg(this, {
        key: "destruction-flash",
        path: data.flash.path,
        size: (scale) => ({ scale }),
      });
      shardArchetypes = [...Object.keys(data.archetypes), ...INDUSTRIAL_BODY_KEYS];
      queueShards();
    });
    this.load.json("art-manifest", "/art/manifest.json");
    this.load.json("destruction", DESTRUCTION_PATH);
    this.load.json("ship-jets", "/art/ship-jets.json");
    this.load.json("ship-retro-jets", "/art/ship-retro-jets.json");
    preloadTouchChrome(this, this.bootUiManifest);
  }

  // The first screen, always the start screen, shows at once from the version on disk. A save
  // from a newer version is never read or overwritten: saving stops, Start stays closed and the
  // newer version installs (requireNewerVersion). update waits for the controls build makes.
  create(): void {
    if (!this.entryCurrent()) {
      return;
    }
    try {
      if (this.entryCreate) {
        this.entryCreate(() => this.createEntry());
      } else {
        this.createEntry();
      }
    } catch (error) {
      if (this.entryFailure) {
        this.entryFailure(error);
      } else {
        throw error;
      }
    }
  }

  private createEntry(): void {
    this.jumping = false;
    this.holdSource = false;
    this.forwardFlight = undefined;
    this.forwardFlightRequested = false;
    this.emergencyReturn.cancel();
    this.emergencyMotion = "deferred";
    buildScene(this);
    const chipColor = () => {
      const color = this.asteroidArt?.stone[1];
      return color ? hexColour(color) : this.palette.obstacle;
    };
    const renderer = createNeedleRenderer({
      add: this.add,
      get chipColor() {
        return chipColor();
      },
      ink: this.ink,
      keyline: (kind, key, image, targetId) =>
        keylineSprite(this, kind, key, image as GameObjects.Image, undefined, targetId),
      project: (point) => this.project(point),
      textures: this.textures,
      viewport: SCREEN,
    });
    this.needleRenderer = renderer;
    const resetFlightFrameClock = () => {
      this.flightStepClock = holdStepClock(this.flightStepClock);
      this.flightUseHeld = false;
      this.flightLive = false;
    };
    const stopVisibility = watchVisibilitySignals(
      { visibilityTarget: document },
      resetFlightFrameClock,
    );
    resetFlightFrameClock();
    const frames = createFrameDemand(
      { document, window },
      (state) => this.fpsCounter.setLoopState(state),
      this.game.loop,
    );
    this.frames = frames;
    const stopWakes = wakeOn(
      {
        emitters: [
          [this.scale, [Scale.Events.RESIZE]],
          [this.load, [Loader.Events.START, Loader.Events.COMPLETE]],
          [this.textures, [Textures.Events.ADD]],
          [this.game.renderer, [Renderer.Events.RESTORE_WEBGL]],
        ],
        targets: [
          [window, WAKE_WINDOW_EVENTS],
          [window.visualViewport, ["resize"]],
          [document.fonts, ["loadingdone"]],
        ],
      },
      frames,
    );
    const stopTouches = wakeOn(
      { emitters: [], targets: [[window, WAKE_WINDOW_EVENTS]] },
      { request: () => this.ahead.touched() },
    );
    const restored = () => this.rasters.restore((key) => pixelsLost(this, key));
    this.game.renderer.on(Renderer.Events.RESTORE_WEBGL, restored);
    this.events.once(Scenes.Events.SHUTDOWN, () =>
      this.game.renderer.off(Renderer.Events.RESTORE_WEBGL, restored),
    );
    let disposedRenderer = false;
    const disposeRenderer = () => {
      if (disposedRenderer) {
        return;
      }
      disposedRenderer = true;
      this.events.off(Scenes.Events.SHUTDOWN, disposeRenderer);
      this.events.off(Scenes.Events.DESTROY, disposeRenderer);
      stopVisibility();
      stopWakes();
      stopTouches();
      frames.dispose();
      if (this.frames === frames) {
        this.frames = undefined;
      }
      if (this.arrivalDraw) {
        this.events.off(Scenes.Events.RENDER, this.arrivalDraw.onRender);
        this.arrivalDraw = undefined;
      }
      renderer.dispose();
      this.load.off(`filecomplete-json-${FORWARD_FLIGHT_KEY}`, this.acceptForwardFlight);
      this.forwardJetComposition?.destroy();
      this.forwardJetComposition = undefined;
      this.occludedHull?.image.destroy();
      this.occludedHull?.shape.destroy();
      this.occludedHull = undefined;
      this.needleFlight = undefined;
      this.needleRenderer = undefined;
      // Phaser destroys these scene-owned objects; restarted scenes recreate their draw caches.
      this.backdropImage = null;
      this.skyImage = null;
      this.plateInk = null;
      this.streakInk = null;
      this.featureTrails.clear();
      this.oreFields = newOreFieldScenery();
      this.backdropSprites.clear();
      this.craftJets.clear();
      this.backdropItems.clear();
      this.starImages = [];
    };
    this.events.once(Scenes.Events.SHUTDOWN, disposeRenderer);
    this.events.once(Scenes.Events.DESTROY, disposeRenderer);
    this.registerEntryCleanup?.(disposeRenderer);
  }

  /** Something changed that a frame must show: wakes a sleeping game loop. */
  requestFrame(): void {
    this.frames?.request();
  }

  /** Whether this frame left nothing to animate (frameDemand.ts idleFrame). */
  private idleFrame(covered: boolean): boolean {
    return idleFrame({
      covered,
      docked: Boolean(this.model.state.docked),
      flightLive: this.flightLive,
      motion:
        this.jumping ||
        this.storybook.bursting() ||
        this.holdSource ||
        this.emergencyReturn.pending ||
        this.arrivalDraw !== undefined ||
        this.load.isLoading() ||
        this.ahead.waiting ||
        this.model.sleeping ||
        this.model.refusalShowing ||
        this.model.dockedNotice !== null ||
        this.feedback.pulses.length > 0 ||
        this.cameras.main.shakeEffect.isRunning ||
        hitFlashAlpha(this.reducedMotion, this.time.now - this.hitAt) > 0,
      paused: this.settingsOpen,
      screen: this.model.screen,
    });
  }

  /** Wait for a newly drawn destination to reach Phaser's renderer. */
  afterFlightDraw(flight: FlightState, ready: () => void): () => void {
    if (this.arrivalDraw) {
      this.events.off(Scenes.Events.RENDER, this.arrivalDraw.onRender);
    }
    const cancel = () => {
      this.events.off(Scenes.Events.RENDER, onRender);
      if (this.arrivalDraw?.onRender === onRender) {
        this.arrivalDraw = undefined;
      }
    };
    const onRender = () => {
      cancel();
      if (this.model.state.flight === flight) {
        ready();
      }
    };
    this.arrivalDraw = { flight, onRender };
    return cancel;
  }

  /** The opaque Local Map stays mounted beneath in-flight Quests and Galaxies. */
  mapCoversFlight(): boolean {
    return (
      this.settingsOpen &&
      !this.jumping &&
      !this.holdSource &&
      !this.arrivalDraw &&
      this.model.state.mode === "space" &&
      this.model.state.flight !== null &&
      this.controls.localMapOpen()
    );
  }

  private canStepFlight(flight: FlightState | null): flight is FlightState {
    const state = this.model.state;
    return (
      flight !== null &&
      flight === state.flight &&
      !this.jumping &&
      !this.storybook.bursting() &&
      !this.settingsOpen &&
      !document.hidden &&
      state.mode === "space" &&
      !state.dialogue &&
      !state.docked
    );
  }

  private finishEmergencyJump(): void {
    this.emergencyReturn.cancel();
    endJump(this);
    this.controls.overlay.inert = false;
  }

  private playEmergencyJump(
    quantum: NonNullable<GameScene["quantum"]>,
    motion: EmergencyMotion,
    source: JumpScene,
  ): void {
    const reducedMotion = motion === "reduced";
    quantum.play({
      cinematic: !reducedMotion,
      destination: () => jumpScene(this),
      earthArrival: !reducedMotion,
      emergency: reducedMotion,
      onCover: () => this.coverEmergencyShip(),
      onDone: () => {
        // The warp can finish first. Keep Astra and the input lock until the warning has run.
        if (!this.emergencyReturn.pending) {
          this.finishEmergencyJump();
        }
      },
      onPhase: (phase) => this.feedbackSound.playWarp(phase),
      onSwitch: () => {
        this.holdSource = false;
      },
      ...(reducedMotion
        ? {}
        : { onView: (zoom, distortion) => setJumpView(this, zoom, distortion) }),
      reducedMotion,
      source,
    });
  }

  private coverEmergencyShip(): void {
    coverShip(this);
    // A held frame is not redrawn to remove these source-only ship layers.
    this.jets.clear();
    this.jetKeyline.clear();
    this.occludedHull?.image.setVisible(false);
    for (const copy of this.keylines.get("player-ship") ?? []) {
      copy.setVisible(false);
    }
  }

  override update(time: number, milliseconds: number): void {
    if (!this.controls) {
      return;
    }
    // A frame that does not step flight drops banked time and marks its time, so the next step
    // counts only the time since this frame.
    const holdFlight = () => {
      this.flightStepClock = holdStepClock(
        frameSteps(FLIGHT_FRAME_STEPS, time, this.flightStepClock).clock,
      );
      this.flightUseHeld = false;
      this.feedbackSound.stopDefeat();
    };
    if (!this.entryCurrent() || !requiredReady()) {
      holdFlight();
      this.flightLive = false;
      this.controls.setEnabled(false);
      this.controls.reset();
      return;
    }
    const state = this.model.state;
    const continuedFlight = this.flightLive && this.displayedFlight === state.flight;
    if (!this.holdSource && state.flight !== this.displayedFlight) {
      holdFlight();
      if (this.displayedFlight) {
        this.releaseFlightDisplay();
      }
      this.displayedFlight = state.flight;
    }
    this.feedback.advance(Math.min(milliseconds / 1000, 0.05));
    const wasInSpace = state.mode === "space";
    const returnHeading = state.flight ? shipHeading(state.flight.facing) : null;
    const flight = state.flight;
    this.flightLive = this.canStepFlight(flight);
    // The interval before the first active frame belongs to the transition or pause.
    if (continuedFlight && this.canStepFlight(flight) && this.game.loop.rawDelta > 0) {
      const point = this.project(flight.player);
      const fit = sceneFit(this);
      const shift = viewShift(fit, playViewport(fit));
      const sampled = this.controls.sample({
        ship: { x: point.x + shift.x, y: point.y + shift.y },
      });
      const { insets, view } = this.controls.layout();
      const input: FlightInput = {
        aim: screenToWorld(sampled.aim),
        ...(sampled.fire === undefined ? {} : { fire: sampled.fire }),
        ...(sampled.turn === undefined
          ? {}
          : {
              throttle: Math.min(1, Math.hypot(sampled.move.x, sampled.move.y)),
              turn: sampled.turn,
            }),
        move: screenToWorld(sampled.move),
        reducedMotion: this.reducedMotion,
        // Enemies hold their ranges inside the safe game area.
        safeArea: safeGameArea(SAFE_AREA, insets, view),
        use: sampled.use || this.flightUseHeld,
        viewportHeight: this.cameras.main.height / this.cameras.main.zoom,
        viewportWidth: this.cameras.main.width / this.cameras.main.zoom,
      };
      // Sampling handles current Quest Details. Use can find a new winner after flight moves.
      if (this.canStepFlight(flight)) {
        const openDetails = (details: ContextQuestDetails) =>
          this.controls.openContextQuests(details);
        const desktopDialogue = !coarsePointer(window);
        const { clock, steps } = frameSteps(FLIGHT_FRAME_STEPS, time, this.flightStepClock);
        this.flightStepClock = clock;
        // A Use press waits for the next step when this frame banks less than one.
        this.flightUseHeld = steps === 0 && input.use;
        // Every step this frame banked, taken as one: a late frame that took two or three would
        // make the next one late too. False once flight stops.
        const stepFlight = (): boolean => {
          const previousWeapon = flight.weapon;
          this.flightClock += steps * FLIGHT_FRAME_STEPS.stepMs;
          const shieldLost = this.model.step(
            steps * SIMULATION_STEP_SECONDS,
            { ...input, wholeStep: true },
            openDetails,
            desktopDialogue,
            !this.enabled || this.controls.navigationCovered(),
          );
          const [handoff] = this.model.drainRescueHandoffs();
          if (handoff) {
            this.rescueHandoff = { flight, handoff, started: flight.time };
          }
          observeWeaponEquip(this, flight, previousWeapon);
          observeFeedback(this, shieldLost, takeFlightAudio(flight), this.model.flightEvents);
          startRockBreaks(this, this.flightClock);
          startZips(this, this.flightClock);
          // Go home opened the galaxy map, which pauses play over the local map like Galaxies.
          if (this.model.galaxyMapGoesHome) {
            this.controls.openLocalMap();
          }
          return this.canStepFlight(flight);
        };
        if (steps > 0 && !stepFlight()) {
          this.flightStepClock = holdStepClock(this.flightStepClock);
        }
      } else {
        holdFlight();
      }
      this.flightLive = this.canStepFlight(flight);
    } else if (!this.flightLive || !continuedFlight) {
      holdFlight();
    }
    // The overnight sleep scene plays on while the page shows, as flight does.
    if (!this.jumping && !this.settingsOpen && !document.hidden) {
      // It lasts as long as Art's overnight sequence, or OVERNIGHT_SLEEP until that loads.
      this.model.storyTick(
        this.storybook.sleepSeconds() ?? OVERNIGHT_SLEEP.seconds,
        Math.min(milliseconds / 1000, 0.05),
      );
    }
    // A press refusal over the maps or a card, and a payout at a station, run their time while
    // flight holds.
    if (!this.jumping && !this.flightLive && !document.hidden) {
      this.model.tickHeldFlight(Math.min(milliseconds / 1000, 0.05));
    }
    // Outcomes are already durable. Only the presentation waits over the last flight frame.
    if (
      !this.jumping &&
      returnedOnDepletion(wasInSpace, this.model.state, this.model.flightEvents)
    ) {
      const source = { ...spaceJumpScene(this), heading: returnHeading };
      if (this.emergencyReturn.begin(true, source)) {
        this.feedbackSound.playCue("emergencyReturn");
        this.jumping = true;
        this.holdSource = true;
        this.enabled = false;
        this.controls.setEnabled(false);
        this.controls.reset();
        this.controls.overlay.inert = true;
        flushScene(this);
        this.emergencyMotion = this.reducedMotion ? "reduced" : this.quantum ? "lead" : "deferred";
      }
    }
    if (this.emergencyReturn.pending) {
      const quantum = this.quantum;
      const motion = this.emergencyMotion;
      if (motion !== "warping") {
        this.overlay.clear();
        drawCompromisedShield(
          this,
          motion === "lead"
            ? this.emergencyReturn.ringPulseSeconds
            : this.emergencyReturn.line!.elapsed,
          {
            reducedMotion: motion === "reduced",
          },
        );
      }
      const source = this.emergencyReturn.advance(
        !document.hidden && !this.settingsOpen,
        milliseconds / 1000,
      );
      if (motion === "lead" && quantum && this.emergencyReturn.openingSource) {
        this.overlay.clear();
        this.emergencyMotion = "warping";
        this.playEmergencyJump(quantum, "warping", this.emergencyReturn.openingSource);
      }
      if (source) {
        if (!quantum) {
          this.holdSource = false;
          this.finishEmergencyJump();
        } else if (motion === "deferred" || motion === "reduced") {
          this.overlay.clear();
          this.playEmergencyJump(quantum, motion, source);
        } else {
          this.emergencyReturn.endWarning();
          if (!quantum.active()) {
            this.finishEmergencyJump();
          }
        }
      }
    }
    this.ahead.frame(aheadGalaxy(this, aheadPage()));
    // A storybook page that covers the game area hides the flight scene: it is neither drawn nor
    // rendered, so the canvas is not presented again until the page closes. The story clock above
    // and the save below keep running, and refreshScene keeps showing the page and navigation.
    const covered = !this.jumping && storyCoversScene(this.model.state, this.model.storyView?.page);
    setRendering(this.game, this, !covered);
    this.drawHitFlash(!covered && (this.holdSource || state.mode === "space"));
    if (this.holdSource && this.displayedFlight && this.warpZoom !== null) {
      // The model has committed Home; render the expanded field from the retained flight.
      const { galaxy, player } = this.displayedFlight;
      const field = { camera: [player.x, player.y] as const, galaxy, zoom: this.warpZoom };
      drawBackdropLayer(this, field);
      drawBackdropLayers(this, field);
      drawBackdrop(this, this.displayedFlight, field.zoom);
    }
    if (!this.holdSource) {
      refreshScene(this, covered, "frame");
      if (!covered && !this.mapCoversFlight()) {
        this.draw();
        rasterDrawn(this);
        const arrival = this.arrivalDraw;
        if (arrival?.flight === this.displayedFlight) {
          this.events.off(Scenes.Events.RENDER, arrival.onRender);
          this.events.once(Scenes.Events.RENDER, arrival.onRender);
        }
      }
    }
    // The box follows the model even while a jump holds its source frame. As a page covers it, it
    // settles once (a finished return's line clears) and is not laid out again under the page.
    if (!covered || !this.storyCovered) {
      renderConversation(this);
    }
    this.storyCovered = covered;
    observeMusic(this, document.hidden);
    const durable = JSON.stringify([
      state.mode,
      state.selectedGalaxy,
      state.progress,
      state.unlocked,
      state.dialogue,
      state.docked,
      state.economy,
      state.seenConversations,
    ]);
    // A sleeping loop saves on its last frame; an input wakes it before any change.
    const sleeps = this.frames?.frame(this.idleFrame(covered)) ?? false;
    if (durable !== this.durable || time - this.savedAt >= 1000 || sleeps) {
      flushScene(this);
      this.durable = durable;
      this.savedAt = time;
    }
  }

  project(point: Vec): Vec {
    return this.projectLayer(point, 1);
  }

  /**
   * A point of a backdrop layer that keeps the world's layout (art/backdrop.md, Coordinates):
   * projected about the camera's world position times the layer's parallax.
   */
  projectLayer(point: Vec, parallax: number): Vec {
    const camera = this.model.state.flight?.player ?? { x: 0, y: 0 };
    const x = point.x - camera.x * parallax;
    const y = point.y - camera.y * parallax;
    return { x: SCREEN.width / 2 + x - y, y: SCREEN.height / 2 + (x + y) / 2 };
  }

  /** The hit flash over the game area in flight, fading from the latest shield hit. */
  private drawHitFlash(visible: boolean): void {
    this.hitFlashInk.clear();
    const sinceMs = this.time.now - this.hitAt;
    const alpha = visible ? hitFlashAlpha(this.reducedMotion, sinceMs) : 0;
    if (alpha <= 0) {
      return;
    }
    this.hitFlashInk.fillStyle(HIT_FLASH_FILL, alpha);
    const camera = this.cameras.main;
    // Scale Manager shrinks the high-density backing to its displayed CSS size.
    const cssZoom = camera.zoom * this.scale.zoom;
    for (const band of hitFlashBands(cssZoom, sinceMs, cameraWorldView(camera, 0))) {
      this.hitFlashInk.fillRect(band.x, band.y, band.width, band.height);
    }
  }

  /**
   * Ada's and the enemies' traveling shots (art/weapons.md "Bolt, pellet and fan", "Missiles"
   * and "Enemy shots"): bolts, fans, pellets and missile frames over their flames, each past its
   * fade point at the held fade. Ring burst bolts draw with the enemy weapons. Where a field edge
   * exists the edged parts draw over it and the missile frames take its keyline. Ada's own shots
   * draw just beneath her hull while they overlap her drawn silhouette's bounds, with a bolt's
   * trail and a missile's flame cut at her nose.
   */
  private drawShots(flight: FlightState): void {
    const art = this.enemyWeaponsArt;
    const shotEdge = this.light ? LIGHT_FIELD.shotEdge : 0;
    const draw = (effect: { edged: readonly EffectShape[]; shapes: readonly EffectShape[] }) =>
      drawEffect(
        this,
        effect.shapes,
        shotEdge ? inkEdges(LIGHT_FIELD.ink, shotEdge, effect.edged) : [],
      );
    const hull = effectBox(
      shipSilhouette(shipHeading(flight.facing)).map((part) => ({
        alpha: 1,
        colour: 0,
        kind: "polygon" as const,
        points: part.map(({ x, y }) => ({ x: SCREEN.width / 2 + x, y: SCREEN.height / 2 + y })),
      })),
    );
    const launched = (box: DrawnBox | undefined) =>
      hull !== undefined && box !== undefined && overlaps(box, hull);
    // A launching bolt's trail and missile flame start at her nose, never reaching behind it.
    const tip = this.project(nosePoint(flight.facing, flight.player));
    const launch = (shapes: readonly EffectShape[], angle?: number) =>
      angle !== undefined && launched(effectBox(shapes)) ? clipBehind(tip, angle, shapes) : shapes;
    const drawOwn = (drawn: readonly EffectShape[], angle?: number, edged = true) => {
      const shapes = launch(drawn, angle);
      const edges = edged && shotEdge ? inkEdges(LIGHT_FIELD.ink, shotEdge, shapes) : [];
      const ink = launched(effectBox([...edges, ...shapes])) ? this.launchInk : this.overlay;
      drawEffect(this, shapes, edges, ink);
    };
    const fans = new Map<
      string,
      { enemy: boolean; heads: { at: Vec; velocity: Vec }[]; nose: Vec }
    >();
    const missiles = new Set<string>();
    for (const shot of flight.shots.filter((entry) => entry.enemyWeapon !== "ringBurst")) {
      if (shot.enemy && !art) {
        continue;
      }
      const point = this.project(shot);
      const fade = shot.fade ? projectileOpacity(shot.fade, shot.life) : 1;
      const alpha = shot.enemy && art ? heldFade(fade, art.fade) : heldFade(fade);
      if (shot.projectile === "missile" && shot.blast !== undefined) {
        const kind = missileKind(shot.blast);
        const frame = missileFrame(kind, this.reducedMotion, this.time.now);
        const flame =
          shot.enemy && art
            ? enemyMissileFlame(art, kind, point, shot.velocity, frame)
            : launch(missileFlame(kind, point, shot.velocity, frame), screenAngle(shot.velocity));
        const own = !shot.enemy && launched(effectBox(flame));
        drawEffect(this, flame, [], own ? this.launchInk : this.overlay);
        const model = shot.enemy && art ? art.missiles[kind] : ADA_MISSILES[kind];
        if (this.drawMissileFrame(shot.id, model, point, shot.velocity)) {
          missiles.add(shot.id);
          const sprite = this.missileSprites.get(shot.id)!;
          if (!shot.enemy && launched(drawnBox(sprite))) {
            this.launching.push(sprite);
          }
        }
      } else if (shot.projectile === "dot") {
        if (shot.enemy && art) {
          draw(enemyPellet(art, point, shot.id, alpha));
        } else {
          drawOwn(pellet(point, shot.id, alpha), undefined, false);
        }
      } else if (shot.projectile !== "missile" && shot.fan) {
        const { count, origin } = shot.fan;
        const key = `${shot.enemy}:${count}:${origin.x}:${origin.y}`;
        const fan = fans.get(key) ?? { enemy: shot.enemy, heads: [], nose: this.project(origin) };
        fan.heads.push({ at: point, velocity: shot.velocity });
        fans.set(key, fan);
      } else if (shot.projectile !== "missile") {
        if (shot.enemy && art) {
          draw(enemyBolt(art, point, shot.velocity, alpha));
        } else {
          const angle = screenAngle(shot.velocity);
          drawOwn(laserBolt(point, angle, alpha), angle);
        }
      }
    }
    for (const { enemy, heads, nose } of fans.values()) {
      if (enemy && art) {
        draw(enemyFan(art, nose, heads));
      } else {
        drawOwn(fanVolley(nose, heads));
      }
    }
    for (const [id, sprite] of this.missileSprites) {
      if (!missiles.has(id)) {
        sprite.destroy();
        this.missileSprites.delete(id);
      }
    }
  }

  /**
   * A missile's frame for its heading from Art's `model` over its flame, with the field keyline
   * where an edge exists; false while the model or its texture is missing.
   */
  private drawMissileFrame(id: string, model: string, point: Vec, velocity: Vec): boolean {
    const solid = this.weaponSolids && missileSolid(this.weaponSolids, model, velocity);
    if (!solid || !this.textures.exists(solid.id)) {
      return false;
    }
    let sprite = this.missileSprites.get(id);
    if (!sprite) {
      sprite = this.add.image(0, 0, solid.id).setDepth(this.overlay.depth);
      this.missileSprites.set(id, sprite);
    }
    sprite
      .setTexture(solid.id)
      .setOrigin(solid.pivot.x, solid.pivot.y)
      .setDisplaySize(solid.width, solid.height)
      .setPosition(point.x, point.y)
      .setDepth(this.overlay.depth)
      .setVisible(true);
    if (this.light && LIGHT_FIELD.effects.includes("missile")) {
      this.keyed.push({
        depth: undefined,
        key: `missile:${id}`,
        sprite,
        width: LIGHT_FIELD.keyline,
      });
    }
    return true;
  }

  /** Drops display instances for the old flight. Their shared textures stay registered. */
  private releaseFlightDisplay(): void {
    this.rescueHandoff = undefined;
    for (const objects of [
      this.buoySprites,
      this.craftJets,
      this.enemySprites,
      this.landmarkSprites,
      this.mineInk,
      this.mineSprites,
      this.missileSprites,
      this.revealGroups,
      this.salvagedGroups,
    ]) {
      for (const object of objects.values()) {
        object.destroy();
      }
      objects.clear();
    }
    for (const copies of this.keylines.values()) {
      for (const copy of copies) {
        copy.destroy();
      }
    }
    for (const zip of this.zips) {
      zip.sprite.destroy();
    }
    for (const rock of this.rockBreaks) {
      rock.sprite?.destroy();
    }
    this.keylines.clear();
    this.zips = [];
    this.rockBreaks = [];
    this.drawnTops.clear();
    this.pickupSeen.clear();
    this.reveals.clear();
    this.litCaches.clear();
    this.hitFlashes.clear();
    this.hitAt = -Infinity;
    this.calloutState = { at: { x: 0, y: 0 }, edge: -Infinity, id: "", label: "", showing: false };
    this.useCallout?.setVisible(false);
    this.whalesCurrentFor = undefined;
    this.calfHeading = 0;
  }

  private draw(): void {
    // A storybook page over the flight, an aboard page, shows only the backdrop.
    const flight = this.model.storyView ? null : this.model.state.flight;
    const galaxy = this.model.state.mode === "space" ? flight?.galaxy : undefined;
    this.fieldLight = lightGalaxy(this.lightGalaxies, galaxy);
    this.light = foregroundEdge(galaxy) !== undefined;
    if (flight !== this.needleFlight) {
      this.needleRenderer?.clear();
      this.needleFlight = flight ?? undefined;
    }
    this.ink.clear();
    this.explorationWreckInk.clear();
    beginPoiArtFrame(this, flight);
    this.destinationPlaceholderTops.clear();
    clearPhantomSong(this);
    this.jets.clear();
    this.forwardJetComposition?.hide();
    this.occludedHull?.image.setVisible(false);
    this.occludedHull?.shape.clear();
    this.overlay.clear();
    this.launchInk.clear();
    this.launching = [];
    this.edgeMarkerInk.clear();
    this.enemyJets.clear();
    this.jetKeyline.clear();
    this.indicatorInk.clear();
    this.towInk.clear();
    this.towSprite.setVisible(false);
    this.friendTowSprite.setVisible(false);
    this.keyed = [];
    for (const sprite of [
      ...this.enemySprites.values(),
      ...this.missileSprites.values(),
      ...this.mineSprites.values(),
    ]) {
      sprite.setVisible(false);
    }
    for (const sprite of this.backdropSprites.values()) {
      sprite.setVisible(false);
    }
    for (const group of this.revealGroups.values()) {
      group.setVisible(false);
    }
    for (const sprite of this.buoySprites.values()) {
      sprite.setVisible(false);
    }
    for (const sprite of this.landmarkSprites.values()) {
      sprite.setVisible(false);
    }
    this.landmarksDrawn.clear();
    this.glintSprite?.setVisible(false);
    for (const { mesh } of this.featureTrails.values()) {
      mesh.setVisible(false);
    }
    hideOreFields(this);
    for (const group of this.salvagedGroups.values()) {
      group.setVisible(false);
    }

    for (const rock of this.rockBreaks) {
      rock.sprite?.setVisible(false);
    }
    this.ship.setVisible(Boolean(flight) && this.model.state.mode === "space" && !this.warpCover);
    const page = this.model.storyView?.page;
    const presentationGalaxy = aboardGalaxy(this.model.state, page);
    if (presentationGalaxy !== null) {
      loadGalaxyArt(this, presentationGalaxy);
    }
    const field =
      flight && this.model.state.mode === "space"
        ? {
            camera: [flight.player.x, flight.player.y] as const,
            galaxy: flight.galaxy,
            zoom: this.warpZoom,
          }
        : presentationGalaxy === null
          ? null
          : aboardField(this.aboardArt, this.model.state.flight, presentationGalaxy);
    drawBackdropLayer(this, field);
    drawBackdropLayers(this, field);
    if (!flight || this.model.state.mode !== "space") {
      this.needleRenderer?.clear();
      drawKeylines(this);
      drawUseCallout(this, undefined);
      return;
    }
    drawBackdrop(this, flight, field?.zoom ?? null);
    // Dust specks, the debris layer's motion cue at its parallax and cell, in the galaxy's
    // backdropSide. Only specks the camera can show are drawn, its view grown past a hit shake's
    // reach, converted from CSS pixels to world units.
    this.specks = [];
    const specks = this.backdropRules?.specks;
    if (specks) {
      const field = speckField(
        specks,
        flight.player,
        cameraWorldView(
          this.cameras.main,
          HIT_SHAKE.offset / (this.cameras.main.zoom * this.scale.zoom),
        ),
      );
      this.specks = field.inScreen;
      const speckColor = hexColour(backdropTint(this.asteroidArt, flight.galaxy).backdropSide);
      this.ink.fillStyle(speckColor, specks.alpha);
      for (const speck of field.drawn) {
        this.ink.fillCircle(speck.x, speck.y, SPECK_RADIUS);
      }
    }
    loadGalaxyArt(this, flight.galaxy);
    loadProjectAllies(this);
    drawFeatureTrails(this, flight);
    drawOreFields(this, flight);
    drawCurrents(this, flight);
    drawChartingLine(this, flight);
    drawLampLights(this, flight);
    drawWhirlpoolProjects(this, flight);
    const guideLights = this.drawGuideLights(this, flight);
    drawJobs(this);
    if (this.rescueHandoff) {
      drawRescueHandoff(this, this.rescueHandoff);
    }
    for (const [key, sprite] of this.landmarkSprites) {
      if (!this.landmarksDrawn.has(key)) {
        sprite.destroy();
        this.landmarkSprites.delete(key);
      }
    }
    this.enemyPlaceholders = 0;
    const activity = heldActivity(flight.galaxy, this.model.state);
    const needleFrame =
      flight.galaxy === 4 && flight.needle
        ? needleRenderFrame(
            {
              activityLit: activity?.id === "threadNeedle" ? (activity.lit ?? 0) : 0,
              friendBobbin: friendBobbinRings(this.model.state.progress[4], flight),
              playerDepth: this.ship.depth,
              playerSize: Math.max(this.ship.displayWidth, this.ship.displayHeight),
              progress: this.model.state.progress[4].needle,
              reducedMotion: this.reducedMotion,
              topSpeed: shipTuning(ECONOMY, CONTENT, flight.levels).physics.maxSpeed,
              trackedObjective: this.model.needleMarkerObjective(flight),
            },
            flight,
          )
        : null;
    const needleHandled = needleFrame ? this.needleRenderer?.draw(needleFrame) : undefined;
    if (!needleFrame) {
      this.needleRenderer?.clear();
    }
    for (const object of flight.objects) {
      if (needleHandled?.has(object.id)) {
        continue;
      }
      if (object.id === PHANTOM_FLAGSHIP && object.enemy) {
        if (!drawPhantomFlagship(this, object)) {
          drawObject(this, object);
        }
      } else if (!drawAndromeda(this, object) && !drawPhantomSettlement(this, object)) {
        drawObject(this, object);
      }
    }
    acknowledgeTargetDraws(this);
    this.shell.setEnemyArt(this.enemyPlaceholders === 0);
    drawStoryShips(this, flight);
    drawGuidedCalf(this);
    const friendStory = drawFriendStory(this);
    drawPhantomAllies(this);
    drawRockBreaks(this);
    drawZips(this);
    startRockLoads(this);
    for (const impact of activeWeaponImpacts(flight)) {
      const enemyArt = this.enemyWeaponsArt;
      const shapes = impactEffect(
        {
          at: this.project(impact),
          reducedMotion: this.reducedMotion,
          ...(enemyArt ? { ripple: enemyArt.ripple } : {}),
        },
        impact,
      );
      // A fill inside an edged ring takes no edge: the shockwave edges only its listed parts.
      const edgedShapes =
        impact.family === "shockwave"
          ? shapes.filter(
              (shape) =>
                "part" in shape &&
                shape.part !== undefined &&
                (enemyArt?.mine.popEdged ?? []).includes(shape.part),
            )
          : shapes;
      const edges =
        impact.family === "missile"
          ? this.light &&
            ["blastRing", "blastFlash"].some((kind) => LIGHT_FIELD.effects.includes(kind))
            ? blastEdges(LIGHT_FIELD.ink, LIGHT_FIELD.keyline, shapes)
            : []
          : keylineEdges(this, ["hitSpark"], edgedShapes);
      drawEffect(this, shapes, edges);
    }
    // The Phaser starts at Ada's current nose and ends at its fire-time point.
    // Where a field edge exists its amber band and outer bloom disc grow by it in the edge.
    for (const flash of activeBeamFlashes(flight)) {
      const drawn = drawnBeamFlash(flight, flash);
      const effect = beam(
        this.project(drawn.from),
        this.project(drawn.to),
        false,
        this.reducedMotion,
        flash.age * 1000,
      );
      drawEffect(
        this,
        effect.shapes,
        this.light ? inkEdges(LIGHT_FIELD.ink, LIGHT_FIELD.phaser.edge, effect.edged) : [],
      );
    }
    drawEarlyEncounters(this, flight);
    drawEnemyWeapons(this, enemyWeaponsView(flight));
    this.drawShots(flight);
    drawIndicators(this);
    drawFeedback(this);
    this.ship.setPosition(SCREEN.width / 2, SCREEN.height / 2);
    // Her jets show the engine's request, not the velocity's inertia.
    const thrust = engineThrust(flight);
    const travel = thrust?.direction;
    // Ada's flight uses the same direction-specific engine colors in every galaxy.
    const activeJets = travelJets(this.shipJets, this.shipRetroJets, flight.levels.engine, travel);
    const speed = thrust?.fraction ?? 0;
    const ship = selectPaintedShipAsset(this.shipAssets, paintInUse(this), flight.facing);
    this.ship.setTexture(ship?.id ?? "ship");
    this.ship.setDisplaySize(ship?.displayWidth ?? 42, ship?.displayHeight ?? 42);
    this.ship.setOrigin(ship?.pivot.x ?? 0.5, ship?.pivot.y ?? 0.5);
    // Authored direction frames already include perspective and must not rotate in screen space.
    this.ship.setRotation(0);
    let composed = false;
    let tailRegions: readonly (readonly Vec[])[] = [];
    if (activeJets && ship?.directionIndex !== undefined) {
      this.jets.setPosition(this.ship.x, this.ship.y);
      this.jetKeyline.setPosition(this.ship.x, this.ship.y);
      const display = {
        displayHeight: ship.displayHeight ?? 42,
        displayWidth: ship.displayWidth ?? 42,
        pivot: ship.pivot,
      };
      composed =
        travel === "forward" &&
        this.drawForwardJetComposition(activeJets, display, ship.directionIndex, speed);
      if (!composed) {
        if (travel === "forward") {
          tailRegions = jetOccluderRegions(activeJets, display, ship.directionIndex);
        }
        // The jet graphics sit at Ada's pivot, so the triangles draw at their own coordinates.
        const pivot = { x: 0, y: 0 };
        const triangles = jetTriangles(activeJets, display, ship.directionIndex, speed);
        // On a light field Ada's plumes join her hull keyline as one shape, at its depth.
        const keyline = this.light && joinsJets(LIGHT_FIELD, "ship");
        if (keyline) {
          fillJetKeyline(this.jetKeyline, "ship", pivot, triangles);
        }
        fillJets(this.jets, pivot, triangles);
      }
    }
    keylineSprite(this, "ship", "player-ship", this.ship);
    this.placeAda(travel === "forward" && jetsInFront(activeJets, ship?.directionIndex ?? -1));
    if (composed) {
      this.forwardJetComposition?.place(this.ship.depth);
    }
    const launchDepth = this.ship.depth + ADA_LAYERS.launch;
    this.launchInk.setDepth(launchDepth);
    for (const sprite of this.launching) {
      sprite.setDepth(launchDepth);
    }
    if (tailRegions.length) {
      this.drawOccludedHull(tailRegions);
    }
    const activeIds = new Set([...flight.objects.map((object) => object.id), ...guideLights]);
    if (this.model.guidedCalf) {
      activeIds.add("activity:calf");
    }
    if (friendStory) {
      activeIds.add(friendStory);
    }
    if (followingLostShip(flight)) {
      activeIds.add(FOLLOWING_LOST_SHIP);
    }
    const wing = allyWing(flight);
    for (const ally of [...(wing?.allies ?? []), ...(wing?.departures ?? [])]) {
      activeIds.add(`phantomAlly:${ally.id}`);
    }
    this.hitFlashes.retain(activeIds, spriteOwner);
    for (const id of staleSpriteKeys(activeIds, this.enemySprites.keys())) {
      this.enemySprites.get(id)!.destroy();
      this.enemySprites.delete(id);
    }
    for (const id of this.pickupSeen.keys()) {
      if (!activeIds.has(id)) {
        this.pickupSeen.delete(id);
      }
    }
    for (const [id, group] of this.salvagedGroups) {
      if (!activeIds.has(id)) {
        group.destroy();
        this.salvagedGroups.delete(id);
      }
    }

    drawKeylines(this);
    // Use the visible source sprite to draw Ada's hull keyline before the compositor replaces it.
    if (composed) {
      this.ship.setVisible(false);
    }
    const constellationAge = questConstellationAge(this);
    if (constellationAge !== undefined) {
      drawQuestConstellation(this.overlay, this.ship, constellationAge);
    }
    drawUseCallout(this, flight);
  }

  /** Redraws the loaded hull image inside the plume occluders, over the plumes drawn in front. */
  private readonly acceptForwardFlight = (): void => {
    if (this.entryCurrent()) {
      this.forwardFlight = readForwardFlightJets(this.cache.json.get(FORWARD_FLIGHT_KEY));
    }
  };

  private requestForwardFlight(): void {
    if (this.forwardFlightRequested) {
      return;
    }
    this.forwardFlightRequested = true;
    const manifest = this.cache.json.get("art-manifest") as CoreManifest<Asset> | undefined;
    if (manifest?.shipForwardFlight !== FORWARD_FLIGHT_PATH) {
      return;
    }
    if (this.cache.json.exists(FORWARD_FLIGHT_KEY)) {
      this.acceptForwardFlight();
      return;
    }
    this.load.once(`filecomplete-json-${FORWARD_FLIGHT_KEY}`, this.acceptForwardFlight);
    this.load.json(FORWARD_FLIGHT_KEY, FORWARD_FLIGHT_PATH);
    if (!this.load.isLoading()) {
      this.load.start();
    }
  }

  private drawForwardJetComposition(
    jets: ShipJets,
    display: JetDisplay,
    index: number,
    speed: number,
  ): boolean {
    if (this.jumping || !(speed > 0) || !this.ship.visible) {
      return false;
    }
    this.requestForwardFlight();
    const heading = this.forwardFlight?.[index];
    if (!heading) {
      return false;
    }
    const paths = flightShipMask(this, index);
    if (!paths) {
      return false;
    }
    this.forwardJetComposition ??= new ForwardJetComposition(this);
    const plumes = this.forwardJetComposition.select(jets, heading, index, display, speed);
    if (!plumes) {
      return false;
    }
    const axis = jets.headings[index]![0]!.axis;
    const endOn = (2 * Math.abs(axis.y)) / Math.hypot(axis.x, 2 * axis.y);
    const lateral = Math.abs(axis.x) / Math.hypot(axis.x, axis.y);
    const rearRestore = Math.max(easeProgress("smoothstep", (lateral - 0.55) / 0.45), endOn ** 4);
    if (
      !this.forwardJetComposition.draw(
        this.ship,
        display,
        heading,
        index,
        paths,
        plumes,
        this.rasters.scale,
        rearRestore,
      )
    ) {
      return false;
    }
    this.rasters.mark(this.ship.texture.key);
    return true;
  }

  private drawOccludedHull(regions: readonly (readonly Vec[])[]): void {
    if (!regions.length) {
      return;
    }
    const ship = this.ship;
    if (!this.occludedHull) {
      const image = this.add.image(ship.x, ship.y, ship.texture.key).setVisible(false);
      const shape = this.make.graphics({ x: 0, y: 0 }, false);
      image.enableFilters();
      image.filters!.internal.addMask(shape, false, image.filters!.internal.camera);
      this.occludedHull = { image, shape };
    }
    const { image, shape } = this.occludedHull;
    shape.setPosition(ship.x, ship.y);
    shape.clear();
    shape.fillStyle(0xffffff, 1);
    for (const region of regions) {
      shape.beginPath();
      for (const [index, point] of region.entries()) {
        if (index === 0) {
          shape.moveTo(point.x, point.y);
        } else {
          shape.lineTo(point.x, point.y);
        }
      }
      shape.closePath();
      shape.fillPath();
    }
    image.setTexture(ship.texture.key, ship.frame.name);
    image.setPosition(ship.x, ship.y);
    image.setOrigin(ship.originX, ship.originY);
    image.setDisplaySize(ship.displayWidth, ship.displayHeight);
    image.setRotation(ship.rotation);
    image.setAlpha(ship.alpha);
    image.setDepth(ship.depth + ADA_LAYERS.occludedHull);
    image.setVisible(true);
  }

  /**
   * Ada's depth: her fixed band above every play object and the tow craft (ADA_DEPTH). Normal
   * aperture jets draw above her hull; legacy jets stay below.
   */
  private placeAda(normalFront = false): void {
    const depth = ADA_DEPTH;
    this.ship.setDepth(depth);
    this.jets.setDepth(depth + (normalFront ? -ADA_LAYERS.jetKeyline : ADA_LAYERS.jets));
    // The plumes' ink sits with the hull keyline, so no ink falls between hull and plume.
    this.jetKeyline.setDepth(depth + ADA_LAYERS.jetKeyline);
  }
}
