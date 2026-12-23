// The scene's DOM interface: building the controls, cards and screens, and refreshing them.
// Functions over the scene's UiContext.
import { cssHex } from "@andornaut/game-kit/runtime/colour";
import { asRecord } from "@andornaut/game-kit/runtime/json";
import { safeGameArea } from "@andornaut/game-kit/runtime/view/playView";
import type { NetworkPlayNotice } from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { browserExitPage, exitApp } from "@andornaut/game-kit/runtime/web/pwa/dom/exitApp";
import { currentPageBackNavigation } from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import { watchVisibilitySignals } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";
import { INSTALL_STEPS_TEXT } from "@andornaut/game-kit/runtime/web/pwa/installSteps";
import { UPDATE_OFFER_TEXT } from "@andornaut/game-kit/runtime/web/pwa/updateOfferText";
import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { Scale, type Scene, Scenes } from "phaser";

import PROJECTS_FILE from "../../public/art/projects.json" with { type: "json" };
import {
  AMMO_PACK_FRAMES,
  applyHitShake,
  type CameraShake,
  type CoreManifest,
  EDGE_MARKER_DEPTH,
  enemyPartFrame,
  engineJets,
  FALLBACK_SPACE_PALETTE,
  GALAXY_FAMILIES,
  galaxyManifestKey,
  galaxyPalettes,
  hasShipHeadings,
  HIT_FLASH_DEPTH,
  HOLODISK_FRAMES,
  lightGalaxy,
  markerHue,
  QUEST_CONSTELLATION,
  RASTER_SCALE_EVENT,
  readAboardArt,
  readBeaconArt,
  readCacheArt,
  readDestruction,
  readEnemyWeaponsArt,
  readGalaxyFields,
  readGalaxyManifest,
  readLightGalaxies,
  readLoopArt,
  readOutpostArt,
  readProjectArt,
  readQuantumJump,
  readRouteArt,
  readRouteMarkers,
  readSpacePalette,
  readStardustArt,
  readStationArt,
  readUpgradePickup,
  readWeaponSolids,
  routePreviews,
  staticShipJets,
  TELEPORT_DISTANCE,
  TOW_LINE_DEPTH,
} from "../art/index.ts";
import { CHEAT_COPY, CHEAT_IDS, type CheatId } from "../data/cheatCopy.ts";
import { CONTENT } from "../data/content.ts";
import { lineDuration } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { INDUSTRIAL_BODY_KEYS } from "../data/enemyIdentity.ts";
import { BUILT, ROUTE, ROUTE_POSITION } from "../data/galaxies.ts";
import { HIT_SHAKE } from "../data/layout.ts";
import STATION_JOB_BRIEFS from "../data/station-job-briefs.json" with { type: "json" };
import { type AboardBackground, galaxyCard, isAboard } from "../data/storybook.ts";
import { TASK_COLORS } from "../data/taskCategories.ts";
import { coarsePointer } from "../input/index.ts";
import { requiredLoading, requiredReady } from "../loading/index.ts";
import type { FlightAudio } from "../model/flight/index.ts";
import { type CompletionCue, GameModel, openRewoundCampaign } from "../model/game/index.ts";
import {
  canFundProject,
  chartsQuestId,
  fill,
  type FlightEvent,
  type FlightState,
  gainSnapshot,
  type ImmediateExchangeOrder,
  type ImmediateExchangeResult,
  type ItemGain,
  itemGains,
  itemName,
  linearDialogueContinuation,
  type PennyMarker,
  type ShopItem,
  type ShopRow,
  weaponName,
} from "../model/index.ts";
import {
  installApp,
  installState,
  keepScreenOn,
  networkPlayNotice,
  offersInstall,
  onInstallStateChange,
  requestUpdateCheck,
  requireNewerVersion,
  stepsKind,
  updateOffer,
} from "../pwa/index.ts";
import { type CampaignSave, SAVE_RESTORE, saves } from "../saving/index.ts";
import type { ConversationLineView } from "../ui/conversation/index.ts";
import {
  aboardGalaxy,
  aboardLabel,
  BOX_OCCUPANT,
  boxOccupant,
  createBossHud,
  createConversationBox,
  createCoveredPaint,
  createFpsCounter,
  createGalaxyMap,
  createInteractionCard,
  createJumpOverlay,
  createPennyMarkerLayer,
  createRestartCard,
  createScanFeedbackView,
  createStationView,
  createStorybook,
  fogColor,
  galaxiesAvailable,
  itemDetailName,
  loadStoryArt,
  mapDistance,
  type MapField,
  mapScreenLabels,
  markerFootprints,
  markerName,
  navigationEntry,
  registerForegroundBlock,
  screenShakes,
  type SheetArt,
  type ShipView,
  shopDisplayPrice,
  shopItemDetail,
  stardustCount,
  stationRow,
  storyPageView,
  trackingLabel,
  upgradeDetailTitle,
} from "../ui/index.ts";
import { SAFE_AREA, VIEW_HOST_ID } from "../ui/layout/index.ts";
import { readTitleScreen, StoryShell, type TitleScreenArt } from "../ui/start/index.ts";
import { fitPlayCamera, sceneFit } from "./camera/index.ts";
import { createControls } from "./controls/index.ts";
import type { GameScene } from "./scene.ts";
import {
  loadAsteroidArt,
  loadGalaxyArt,
  materialClassicShipFrame,
  materialShipFrames,
  materialShipHeading,
  materialWarpPoses,
  paintInUse,
  paintSwatch,
  preloadTravelArt,
  publishCoreShards,
  readEnemyArt,
} from "./sceneAssets.ts";
import { coverShip, endJump, jumpCue, jumpScene, setJumpView } from "./sceneJump.ts";
import { observeMusic } from "./sceneMusic.ts";
import { finishRescueReceipt, rescueHandoffLine } from "./sceneRescueHandoff.ts";
import {
  ABOARD_KEY,
  type Asset,
  EXPLORATION_WRECK_DEPTH,
  projectId,
  TITLE_SCREEN_KEY,
} from "./sceneShared.ts";
import { poiArtTops } from "./sceneTargetMarkers.ts";

const scanViews = new WeakMap<
  object,
  {
    /** The achievement lines whose cue has sounded, by line key. */
    achievementsHeard?: Set<string>;
    equipFlight?: FlightState;
    questFlight?: FlightState;
    completionPending?: CompletionCue[];
    completionLabel?: string;
    questStarted?: number;
    view: ReturnType<typeof createScanFeedbackView>;
    state: GameModel["state"];
    time: number | undefined;
  }
>();

const pennyLayers = new WeakMap<object, ReturnType<typeof createPennyMarkerLayer>>();
const interactionCards = new WeakMap<object, ReturnType<typeof createInteractionCard>>();
// The title ship each aboard page draws: Engine 1's jets aboard, the jump home's Engine level
// on the jump-home page.
const aboardShips = new WeakMap<object, Readonly<Record<AboardBackground, TitleScreenArt>>>();

const openCampaignRewinds = new WeakMap<UiContext, () => boolean>();
const writingCampaignRewinds = new WeakSet<UiContext>();

const pausedMapFrames = new WeakMap<
  UiContext,
  { flight: FlightState; model: GameModel; stardust: number; time: number }
>();

const shieldOreFlights = new WeakMap<object, FlightState | null>();

/** The scene state and methods this module's functions use. */
type UiContext = Partial<Pick<GameScene, "fieldLight" | "requestFrame">> &
  Scene &
  Pick<
    GameScene,
    | "aboardArt"
    | "add"
    | "afterFlightDraw"
    | "ammoPackArt"
    | "asteroidArt"
    | "backdropRules"
    | "backdrops"
    | "basePalette"
    | "beaconArt"
    | "boxOccupant"
    | "buoyArt"
    | "cache"
    | "cacheArt"
    | "cameras"
    | "children"
    | "bossHud"
    | "calloutState"
    | "controls"
    | "conversationBox"
    | "coreAssetIds"
    | "craftArt"
    | "debrisArt"
    | "destruction"
    | "edgeMarkerInk"
    | "emergencyReturn"
    | "enabled"
    | "entropy"
    | "entryCurrent"
    | "registerEntryCleanup"
    | "disposeEntryResources"
    | "enemyArt"
    | "enemyJets"
    | "explorationWreckInk"
    | "enemyWeaponsArt"
    | "events"
    | "familyArts"
    | "familyParts"
    | "familyShards"
    | "feedback"
    | "feedbackSound"
    | "fpsCounter"
    | "frameTurn"
    | "galaxies"
    | "galaxyBackdrops"
    | "galaxyLoads"
    | "galaxyManifestPaths"
    | "galaxyManifests"
    | "galaxyPalettes"
    | "galaxyStations"
    | "game"
    | "held"
    | "hitAt"
    | "hitFlashInk"
    | "holodiskArt"
    | "holdingJumpSource"
    | "hubArt"
    | "indicatorInk"
    | "ink"
    | "jetKeyline"
    | "jets"
    | "jobArt"
    | "jumping"
    | "launchInk"
    | "lightGalaxies"
    | "light"
    | "load"
    | "loads"
    | "manifest"
    | "model"
    | "openGalaxies"
    | "outpostArt"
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
    | "reducedMotion"
    | "rescueHandoff"
    | "restartCard"
    | "rockQueued"
    | "rockRequests"
    | "routeGalaxies"
    | "initialSave"
    | "savingUnavailable"
    | "scale"
    | "screenOn"
    | "screenShake"
    | "settingsOpen"
    | "shards"
    | "shell"
    | "ship"
    | "shipAssets"
    | "shipJets"
    | "spaceBackground"
    | "specks"
    | "stardustArt"
    | "startShown"
    | "station"
    | "stationArt"
    | "storyNoses"
    | "storybook"
    | "strandedCraft"
    | "streakSpec"
    | "textures"
    | "towInk"
    | "towLine"
    | "towSprite"
    | "upgradePickupArt"
    | "useCallout"
    | "useRefusals"
    | "warpCover"
    | "warpPaint"
    | "warpScheme"
    | "warpZoom"
    | "weaponSolids"
    | "whaleArt"
    | "whaleRequests"
    | "whirlpoolProjects"
  >;

export function buildScene(scene: UiContext): void {
  const partial: (() => void)[] = [];
  let disposedPartial = false;
  const disposePartial = () => {
    if (disposedPartial) {
      return;
    }
    disposedPartial = true;
    for (const dispose of [...partial].reverse()) {
      dispose();
    }
  };
  const stopPartial = scene.registerEntryCleanup?.(disposePartial);
  const saved = scene.initialSave;
  // The session's clock, which the interface's timing reads through its options.
  const clock = () => performance.now();
  const newer = saved.status === "newer";
  scene.savingUnavailable = newer || saved.status === "unavailable";
  scene.model = new GameModel(CONTENT, scene.entropy, SAVE_RESTORE, newer ? undefined : saved.save);
  scene.basePalette =
    readSpacePalette(scene.cache.json.get("space-palette")) ?? FALLBACK_SPACE_PALETTE;
  scene.palette = scene.basePalette;
  // Art's field colours by stable galaxy id; a galaxy Art has none for flies in the base field.
  scene.galaxyPalettes = galaxyPalettes(
    scene.basePalette,
    readGalaxyFields(scene.cache.json.get("galaxy-fields")),
  );
  scene.lightGalaxies = readLightGalaxies(scene.cache.json.get("galaxy-fields"));
  const background = scene.palette.background;
  scene.game.config.backgroundColor.setTo(
    (background >> 16) & 255,
    (background >> 8) & 255,
    background & 255,
  );
  scene.cameras.main.setBackgroundColor(background);
  scene.spaceBackground = background;
  // The emergency return commits the story page while the source flight frame is still visible.
  // Use the aboard field's full-canvas fit only after the jump covers that flight frame.
  const aboardZoom = () =>
    scene.holdingJumpSource || aboardGalaxy(scene.model.state, scene.model.storyView?.page) === null
      ? null
      : (scene.aboardArt?.fieldZoom ?? 1);
  fitPlayCamera(scene, scene.cameras.main, () => scene.warpZoom ?? aboardZoom());
  // SVGs (as each is next drawn, rasterDrawn), and the touch chrome on RASTER_SCALE_EVENT,
  // rasterise again once a resize moves the camera's zoom far enough (art/svg/rasters.ts).
  const followZoom = (): void => {
    if (scene.rasters.resize(sceneFit(scene).zoom)) {
      scene.events.emit(RASTER_SCALE_EVENT, scene.rasters.scale);
    }
  };
  followZoom();
  scene.scale.on(Scale.Events.RESIZE, followZoom);
  partial.push(() => scene.scale.off(Scale.Events.RESIZE, followZoom));
  const host = document.getElementById(VIEW_HOST_ID);
  if (host) {
    const mapLabels = mapScreenLabels(CONTENT.labels);
    const penny = createPennyMarkerLayer(document, host, {
      available: () =>
        scene.enabled === true &&
        !scene.startShown &&
        !scene.jumping &&
        !document.hidden &&
        !scene.settingsOpen &&
        !scene.model.state.dialogue &&
        !scene.model.state.docked,
      open: (marker, origin) => {
        // The in-world Use icon is a Use press: it runs the action it shows, through the same
        // priority as the Use disc and keys, and never opens the target's details instead.
        if (origin.hasAttribute("data-use-callout")) {
          if (
            scene.useCallout?.visible &&
            scene.useCallout.alpha > 0 &&
            scene.calloutState.id === marker.id &&
            scene.model.useTarget?.id === marker.id
          ) {
            scene.controls.requestUse();
          }
          return;
        }
        const details = scene.model.markerDetails(marker);
        if (!details) {
          return;
        }
        const offer = scene.model.markerUse(marker);
        const use = offer && {
          label: () => (jumpAvailable() && !document.hidden ? offer.label() : null),
          ...(offer.reason && { reason: offer.reason }),
          run: () => {
            if (
              jumpAvailable() &&
              scene.enabled &&
              !scene.startShown &&
              !document.hidden &&
              !scene.settingsOpen &&
              !scene.controls.navigationCovered()
            ) {
              apply(offer.run);
            }
          },
        };
        const quest =
          details.kind === "quest" ? scene.model.markerQuestActions(marker, details.details) : null;
        const { point } = details;
        const kind = markerName(point);
        scene.controls.openMarkerDetails(
          {
            description: [
              point.label && point.label !== kind ? kind : "",
              mapDistance(mapLabels, point.distance, scene.model.state.flight?.topology?.side),
            ]
              .filter(Boolean)
              .join(" · "),
            ...(quest && { quests: quest.details }),
            title: point.label ?? kind,
            tracking: {
              label: () => {
                const action = quest ? quest.tracking() : scene.model.markerPointTracking(marker);
                return action ? trackingLabel(action.tracked) : null;
              },
              toggle: () => {
                const changed = quest
                  ? quest.toggle()
                  : scene.model.toggleMarkerPointTracking(marker);
                if (changed) {
                  renderConversation(scene, true);
                }
                return changed;
              },
              // The tracked highlight's task tint, neutral for a point with no known task.
              trackedFace: () =>
                (quest ? quest.tracking() : scene.model.markerPointTracking(marker))?.tracked
                  ? TASK_COLORS[marker.taskCategory ?? "generic"]
                  : null,
            },
          },
          origin,
          use,
        );
      },
    });
    pennyLayers.set(scene, penny);
    partial.push(() => {
      penny.destroy();
      pennyLayers.delete(scene);
    });
  }
  scene.ink = scene.add.graphics();
  scene.explorationWreckInk = scene.add.graphics().setDepth(EXPLORATION_WRECK_DEPTH);
  // Enemy jets draw behind enemy sprites; shots and feedback draw above both.
  scene.enemyJets = scene.add.graphics().setDepth(1);
  scene.overlay = scene.add.graphics().setDepth(3);
  scene.launchInk = scene.add.graphics();
  scene.indicatorInk = scene.add.graphics().setDepth(3 - 1e-6);
  scene.edgeMarkerInk = scene.add.graphics().setDepth(EDGE_MARKER_DEPTH);
  scene.hitFlashInk = scene.add.graphics().setDepth(HIT_FLASH_DEPTH);
  // Cancel the camera shake just before rendering so the band follows only its own poses.
  const holdHitFlash = (): void => {
    const camera = scene.cameras.main;
    const shake = camera.shakeEffect as unknown as CameraShake;
    const counter = applyHitShake(camera.zoom * scene.scale.zoom, shake);
    scene.hitFlashInk.setPosition(counter.x, counter.y);
  };
  scene.events.on(Scenes.Events.PRE_RENDER, holdHitFlash);
  partial.push(() => scene.events.off(Scenes.Events.PRE_RENDER, holdHitFlash));
  scene.jetKeyline = scene.add.graphics();
  scene.jets = scene.add.graphics().setDepth(9);
  scene.ship = scene.add.image(0, 0, "ship").setDepth(10);
  scene.towInk = scene.add.graphics().setDepth(TOW_LINE_DEPTH);
  scene.towSprite = scene.add.image(0, 0, "ship").setVisible(false);
  const manifest = scene.cache.json.get("art-manifest") as CoreManifest<Asset> | undefined;
  // Sunflower's outposts come from Sunflower's manifest, loaded with the boot set.
  const sunflower = readGalaxyManifest<Asset>(scene.cache.json.get(galaxyManifestKey(1)));
  if (sunflower) {
    scene.galaxyManifests.set(1, sunflower);
  }
  const bootAssets = [...(manifest?.assets ?? []), ...(sunflower?.assets ?? [])];
  scene.shipAssets = bootAssets.filter((asset) => scene.textures.exists(asset.id));
  scene.partAssets = (manifest?.assets ?? []).filter(
    (asset) => enemyPartFrame(asset) && asset.family === undefined,
  );
  for (const { family } of GALAXY_FAMILIES) {
    scene.familyParts.set(
      family,
      (manifest?.assets ?? []).filter((asset) => enemyPartFrame(asset) && asset.family === family),
    );
  }
  readEnemyArt(scene);
  scene.enemyWeaponsArt = readEnemyWeaponsArt(scene.cache.json.get("enemy-weapons"));
  // Art without its loaded textures or data keeps the placeholders.
  scene.stationArt = readStationArt(scene.shipAssets);
  scene.outpostArt = readOutpostArt(scene.shipAssets);
  scene.projectArt = readProjectArt(scene.shipAssets, scene.outpostArt, PROJECTS_FILE);
  scene.stardustArt = readStardustArt(scene.shipAssets);
  scene.cacheArt = readCacheArt(scene.shipAssets);
  scene.upgradePickupArt = readUpgradePickup(manifest?.assets ?? []);
  scene.weaponSolids = readWeaponSolids(manifest?.assets ?? []);
  scene.holodiskArt = readLoopArt(scene.shipAssets, "holodisk", HOLODISK_FRAMES);
  scene.ammoPackArt = readLoopArt(scene.shipAssets, "ammo-pack", AMMO_PACK_FRAMES);
  scene.coreAssetIds = (manifest?.assets ?? []).map(({ id }) => id);
  scene.manifest = {
    assets: bootAssets,
    ...(manifest?.tow ? { tow: manifest.tow } : {}),
    ...(manifest?.jobs ? { jobs: manifest.jobs } : {}),
    ...(manifest?.backdropLayers ? { backdropLayers: manifest.backdropLayers } : {}),
  };
  scene.beaconArt = readBeaconArt(scene.shipAssets);
  scene.destruction = readDestruction(scene.cache.json.get("destruction"));
  for (const archetype of [
    ...Object.keys(scene.destruction?.archetypes ?? {}),
    ...INDUSTRIAL_BODY_KEYS,
  ]) {
    publishCoreShards(scene, archetype);
  }
  scene.paintAssets = (manifest?.assets ?? []).filter((asset) => asset.paint !== undefined);
  const ship = scene.shipAssets.find((asset) => asset.id === "ship");
  scene.ship.setDisplaySize(ship?.displayWidth ?? 42, ship?.displayHeight ?? 42);
  scene.ship.setOrigin(ship?.pivot.x ?? 0.5, ship?.pivot.y ?? 0.5);
  const apply = (action: () => void, { preserveInput = false } = {}): void => {
    if (!scene.entryCurrent() || !requiredReady()) {
      return;
    }
    if (newer || scene.emergencyReturn.active) {
      return;
    }
    const before = scene.model.screen;
    action();
    observeFeedback(scene);
    if (!preserveInput) {
      scene.controls.reset();
    }
    flushScene(scene);
    refreshScene(scene);
    if ((before === "start") !== (scene.model.screen === "start")) {
      requestUpdateCheck();
    }
  };
  // A cheat acts on the real save like any other action: apply saves it.
  const cheat = (id: CheatId) => ({
    available: () => scene.model.cheatAvailable(id),
    id,
    label: CHEAT_COPY[id],
    ...(id === "addOre" || id === "addStardust"
      ? {}
      : { refusalReason: () => CONTENT.labels.actionUnavailable! }),
    run: () => apply(() => scene.model.cheat(id)),
  });
  scene.fpsCounter = createFpsCounter(() => scene.game.loop.actualFps, document);
  partial.push(() => scene.fpsCounter.dispose());
  const jumpAvailable = () =>
    !scene.jumping &&
    scene.entryCurrent() &&
    requiredReady() &&
    !newer &&
    !scene.emergencyReturn.active;
  let disposeArrival: (() => void) | undefined;
  let blockJumpInput = false;
  partial.push(() => disposeArrival?.());
  // The source stays covered through the model transaction and the first usable destination draw.
  const jumpThen = (
    action: () => boolean | void,
    prepare: (() => void) | undefined,
    continuing: boolean,
    routeWarp: "to-flight" | "to-earth" | "from-title" | "to-title" | "local-travel",
  ): void => {
    if (!jumpAvailable()) {
      return;
    }
    const sourceModel = scene.model;
    const sourceFlight = sourceModel.state.flight;
    if (!scene.quantum) {
      prepare?.();
      apply(action);
      return;
    }
    const title =
      routeWarp === "from-title" ? "departure" : routeWarp === "to-title" ? "arrival" : undefined;
    const liveWarp = !scene.reducedMotion && !title;
    let destinationFlight: FlightState | undefined;
    let cancelDraw: (() => void) | undefined;
    let destinationDrawn = false;
    disposeArrival = () => {
      blockJumpInput = false;
      if (liveWarp) {
        setJumpView(scene, 1, 0);
      }
      cancelDraw?.();
    };
    blockJumpInput = liveWarp || continuing || title !== undefined || routeWarp === "to-flight";
    scene.jumping = true;
    prepare?.();
    const arrivalReady = () =>
      destinationDrawn ||
      !destinationFlight ||
      scene.model !== sourceModel ||
      scene.model.state.flight !== destinationFlight ||
      scene.model.state.mode !== "space" ||
      Boolean(scene.model.storyView) ||
      !scene.entryCurrent() ||
      !requiredReady() ||
      scene.settingsOpen ||
      newer;
    const cinematic = !scene.reducedMotion;
    scene.quantum.play({
      cinematic,
      ...(liveWarp || (cinematic && title === "departure")
        ? { onView: (zoom: number, distortion: number) => setJumpView(scene, zoom, distortion) }
        : {}),
      ...(prepare ? { arrivalReady } : {}),
      destination: () => jumpScene(scene, cinematic, continuing),
      ...(routeWarp === "to-earth" ? { earthArrival: true } : {}),
      emergency: false,
      onCover: () => coverShip(scene),
      onDone: () => {
        disposeArrival?.();
        disposeArrival = undefined;
        endJump(scene);
        if (scene.entryCurrent() && scene.model.galaxyMapOpen) {
          // A refused or cancelled switch leaves the map open. Restore its hidden actions.
          scene.galaxies.show(null);
          if (requiredReady()) {
            refreshScene(scene);
          }
        }
      },
      onSwitch: () => {
        if (
          scene.settingsOpen ||
          scene.model !== sourceModel ||
          sourceModel.state.flight !== sourceFlight
        ) {
          return;
        }
        apply(() => {
          const switched = action();
          if (switched && prepare && scene.model.state.mode === "space" && !scene.model.storyView) {
            const flight = scene.model.state.flight;
            if (flight) {
              destinationFlight = flight;
              cancelDraw = scene.afterFlightDraw(flight, () => {
                destinationDrawn = true;
              });
              // Optional art can keep loading over this flight once Phaser presents its first frame.
              preloadTravelArt(scene, flight, flight.player);
            }
          }
        });
      },
      onTransit: (phase) => jumpCue(scene, phase),
      reducedMotion: scene.reducedMotion,
      source: jumpScene(scene, cinematic),
      ...(title ? { title } : {}),
    });
  };
  scene.openGalaxies = () => {
    if (
      scene.jumping ||
      scene.controls.navigationCovered() ||
      !galaxiesAvailable(scene.model.inDanger)
    ) {
      return;
    }
    apply(() => scene.model.openGalaxyMap());
  };
  // Leaving the flight from the galaxy map closes the Paused card and the local map under it, so
  // the jump plays over the flight.
  const leaveFlight = (
    action: () => boolean | void,
    prepare: (() => void) | undefined,
    routeWarp: "to-flight" | "to-earth",
  ): void => {
    if (scene.model.galaxyMapShownInFlight) {
      scene.controls.closePause();
    }
    jumpThen(action, prepare, false, routeWarp);
  };
  // The galaxy map's back and Escape, and Stay, one step back: in flight the local map again, focus
  // back on its Galaxies; at boarding the Welcome back page, whose page focuses its Next.
  const closeGalaxyMap = (): void => {
    const inFlight = scene.model.galaxyMapShownInFlight;
    apply(() => scene.model.closeGalaxyMap());
    if (inFlight) {
      scene.controls.focusGalaxies();
    }
  };
  scene.shell = new StoryShell({
    continueGame: () => {
      if (scene.model.screen !== "start" || !scene.model.canContinue) {
        return;
      }
      const galaxy = scene.model.continueFlightGalaxy;
      jumpThen(
        () => {
          if (scene.model.continueFlightGalaxy !== galaxy) {
            return false;
          }
          scene.model.continueGame();
          return scene.model.state.mode === "space";
        },
        galaxy === undefined
          ? undefined
          : () => {
              if (!scene.galaxyLoads.has(galaxy)) {
                loadGalaxyArt(scene, galaxy);
              }
            },
        true,
        "from-title",
      );
    },
    // A tap on a notice dismisses it without touching flight input.
    dismissNotice: () => {
      scene.model.dismissNotice();
      refreshScene(scene);
    },
    restart: () => scene.restartCard.open(),
    start: () => {
      if (scene.model.screen === "start" && !scene.model.canContinue) {
        jumpThen(() => scene.model.start(), undefined, false, "from-title");
      }
    },
  });
  partial.push(() => scene.shell.dispose());
  // The start screen's art: its field, wordmark, each paint's ship frame and the speed jets at
  // Engine level 1.
  const titleAssets = (manifest?.assets ?? []).map((asset) => {
    const heading = materialShipHeading(asset);
    return heading === undefined
      ? asset
      : {
          ...asset,
          path: materialShipFrames(scene, asset.paint ?? null)[heading] ?? "",
        };
  });
  const titleData = scene.cache.json.get(TITLE_SCREEN_KEY);
  const titleShipAt = (engineLevel: number) =>
    readTitleScreen(
      titleAssets,
      scene.shipJets && engineJets(scene.shipJets, engineLevel),
      titleData,
    );
  const titleArt = titleShipAt(1);
  if (!titleArt || !scene.shipJets || !hasShipHeadings(scene.shipAssets)) {
    throw new Error("Required first-screen art or speed jets are invalid");
  }
  // The aboard pages' field and ship (art/aboard.md); without Art's data the field is unzoomed
  // and the jump home keeps Engine 1's jets.
  scene.aboardArt = readAboardArt(
    asRecord(asRecord(titleData)?.ship)?.frame,
    scene.cache.json.get(ABOARD_KEY),
  );
  aboardShips.set(scene, {
    aboard: titleArt,
    aboardEmergency:
      (scene.aboardArt && titleShipAt(scene.aboardArt.emergency.engineLevel)) ?? titleArt,
  });
  scene.shell.setTitleArt(titleArt);
  let rewindSource: CampaignSave | null = null;
  let rewindRequest = 0;
  const canRewind = () => !newer && campaignRewindAllowed(scene);
  const authorizeCampaignRewind = (open: boolean) => {
    const request = ++rewindRequest;
    rewindSource = null;
    if (open && canRewind()) {
      void saves.readCampaign().then((source) => {
        if (request === rewindRequest && canRewind()) {
          rewindSource = source;
          // The paused loop may already sleep, and a frame refreshes the action.
          scene.requestFrame?.();
        }
      });
    }
  };
  scene.controls = createControls(scene, {
    aboardResource: () => {
      const aboard = scene.model.aboard;
      if (!aboard) {
        return null;
      }
      const kind = scene.model.carrying || scene.model.towing ? "job" : "story";
      const quest = scene.model.map?.quests.find((entry) => entry.kind === kind);
      if (!quest || (quest.kind !== "job" && quest.kind !== "story")) {
        return null;
      }
      const questId = scene.model.aboardQuestId;
      return {
        kind: aboard.kind,
        ...(questId ? { questId } : {}),
        text: quest.description || quest.text,
        title: aboard.name,
      };
    },
    achievements: {
      close: CONTENT.labels.close ?? "",
      mapped: CONTENT.labels.mapPercent ?? "",
      next: CONTENT.labels.next ?? "",
      page: CONTENT.labels.achievementsPage ?? "",
      previous: CONTENT.labels.previous ?? "",
      progress: CONTENT.labels.achievementProgress ?? "",
      summary: CONTENT.labels.achievementsSummary ?? "",
      title: CONTENT.labels.achievements ?? "",
    },
    cheats: {
      labels: CHEAT_COPY,
      onOpenChange: authorizeCampaignRewind,
      rows: [
        ...CHEAT_IDS.map(cheat),
        {
          available: () => rewindSource !== null && canRewind(),
          id: "selectiveReset",
          label: CHEAT_COPY.selectiveReset,
          run: () => {
            if (!rewindSource || !canRewind()) {
              return;
            }
            const request = ++rewindRequest;
            void saves.readCampaign().then((source) => {
              if (request === rewindRequest && canRewind()) {
                rewindSource = source;
                if (source) {
                  rewindCard.open();
                }
              }
            });
          },
        },
      ],
    },
    contextQuestDetails: () => scene.model.contextQuestDetails,
    // Exit shows only where the page's Back owner offers it, and closes the window.
    exit: currentPageBackNavigation(window)?.exitOffered
      ? {
          label: CONTENT.labels.exit ?? "",
          onExit: () => exitApp(browserExitPage(), { tab: "close" }),
        }
      : undefined,
    fpsCounter: scene.fpsCounter,
    frameTurn: scene.frameTurn,
    install: {
      port: {
        install: installApp,
        offers: offersInstall,
        onChange: onInstallStateChange,
        state: installState,
        stepsKind,
      },
      steps: INSTALL_STEPS_TEXT,
    },
    labels: {
      aimControls: CONTENT.labels.aimControls ?? "",
      close: CONTENT.labels.close ?? "",
      controlsNote: CONTENT.labels.controlsNote ?? "",
      install: CONTENT.labels.install ?? "",
      motionNote: CONTENT.labels.motionNote ?? "",
      moveControls: CONTENT.labels.moveControls ?? "",
      music: CONTENT.labels.music ?? "",
      musicNote: CONTENT.labels.musicNote ?? "",
      reducedMotion: CONTENT.labels.reducedMotion ?? "",
      settings: CONTENT.labels.settings ?? "",
      sound: CONTENT.labels.sound ?? "",
      soundNote: CONTENT.labels.soundNote ?? "",
    },
    noticeLabels: CONTENT.labels,
    now: clock,
    onFeedbackChange: (settings) => {
      scene.feedbackSound.enabled = settings.sound;
      scene.feedbackSound.music.enabled = settings.music;
      scene.screenShake = screenShakes(settings);
      if (scene.reducedMotion !== settings.reducedMotion) {
        scene.reducedMotion = settings.reducedMotion;
        scene.storybook?.refreshPortraitMotion();
      }
      if (!scene.screenShake) {
        scene.cameras.main.shakeEffect.reset();
      }
    },
    onPauseChange: (paused) => {
      pausedMapFrames.delete(scene);
      scene.settingsOpen = paused;
      if (paused) {
        pauseNetworkPlayClock(scene);
      }
      flushScene(scene);
    },
    onStartBack: () => exitPrompt.open(),
    onWeaponSelect: (weapon) => {
      const state = scene.model.state;
      let refused = false;
      if (!scene.settingsOpen && state.mode === "space" && !state.dialogue && !state.docked) {
        apply(
          () => {
            const flight = state.flight;
            const previous = flight?.weapon;
            refused = !scene.model.selectWeapon(weapon);
            if (!refused && flight && previous !== undefined) {
              observeWeaponEquip(scene, flight, previous);
              if (flight.weapon !== previous) {
                scene.feedbackSound.playCue("weaponChange");
              }
            }
          },
          { preserveInput: true },
        );
      }
      return refused;
    },
    paintSwatch: (scheme) => paintSwatch(scene, scheme),
    // Navigation lives in the Paused card; the local map's Travel here and Galaxies refuse while
    // Ada is in danger, and Back to title never does.
    pause: {
      buttonLabel: CONTENT.labels.pause ?? "",
      labels: {
        backToTitle: CONTENT.labels.backToTitle ?? "",
        close: CONTENT.labels.close ?? "",
        map: CONTENT.labels.map ?? "",
        mapScreen: mapScreenLabels(CONTENT.labels),
        resume: CONTENT.labels.resume ?? "",
        settings: CONTENT.labels.settings ?? "",
        ship: CONTENT.labels.ship ?? "",
        shipHeadings: {
          ammo: CONTENT.labels.ammo ?? "",
          cargo: CONTENT.labels.cargo ?? "",
          equipment: CONTENT.labels.equipment ?? "",
          weapons: CONTENT.labels.shopWeapons ?? "",
        },
        shipRows: CONTENT.labels,
        title: CONTENT.labels.pauseTitle ?? "",
      },
      mapTracking: {
        label: (place) => {
          const action = scene.model.mapTracking(place);
          return action ? trackingLabel(action.tracked) : null;
        },
        quests: (place) => scene.model.mapPlaceQuests(place),
        toggle: (place) => {
          if (scene.model.toggleMapTracking(place)) {
            pausedMapFrames.delete(scene);
            renderConversation(scene, true);
          }
        },
      },
      menuLabel: CONTENT.labels.menu ?? "Menu",
      onBackToTitle: () => {
        if (scene.model.screen !== "start") {
          jumpThen(() => scene.model.backToTitle(), undefined, false, "to-title");
        }
      },
      onGalaxies: () => scene.openGalaxies(),
      // Astra answers a refused Galaxies or Travel here press (rules.md "Flight and combat").
      onGalaxiesRefused: () => apply(() => scene.model.openGalaxyMap()),
      onTravel: (id) => {
        if (scene.model.canTeleport(id)) {
          jumpThen(
            () => scene.model.teleport(id),
            () => {
              const flight = scene.model.state.flight;
              const arrival = scene.model.map?.places.find((place) => place.id === id);
              if (flight && arrival) {
                const active = flight.objects.find((object) => object.id === id);
                const retained = active ? undefined : (flight.world.notables[id] ?? undefined);
                const object = active ?? retained;
                const point =
                  object?.kind === "destination" || object?.kind === "station" ? object : arrival;
                preloadTravelArt(scene, flight, point, retained);
              }
            },
            false,
            "local-travel",
          );
        }
      },
      onTravelRefused: (id) => apply(() => scene.model.refuseMapTravel(id)),
      paint: {
        applyLabel: CONTENT.labels.shipPaintApply ?? "",
        current: () => scene.model.state.economy.paint,
        inUseLabel: CONTENT.labels.inUse ?? "",
        schemes: () =>
          ECONOMY.paintOrder
            .filter(
              (id) => id === ECONOMY.defaultPaint || scene.model.state.economy.paints.includes(id),
            )
            .map((id) => {
              const swatch = paintSwatch(scene, id);
              return {
                id,
                name: itemName(ECONOMY, CONTENT.labels, { kind: "paint", scheme: id }),
                ...(swatch ? { swatch } : {}),
              };
            }),
        select: (id) => apply(() => scene.model.selectPaint(id), { preserveInput: true }),
        title: CONTENT.labels.shipPaintPicker ?? "",
      },
      questTracking: {
        canTrack: (id) => scene.model.canTrackQuest(id),
        isTracked: (id) => scene.model.isTrackedQuest(id),
        stop: (id) => {
          if (!scene.model.stopTrackingQuest(id)) {
            return false;
          }
          pausedMapFrames.delete(scene);
          renderConversation(scene, true);
          return true;
        },
        track: (id) => {
          if (!scene.model.trackQuest(id)) {
            return false;
          }
          pausedMapFrames.delete(scene);
          renderConversation(scene, true);
          return true;
        },
      },
      shipFrame: (heading) => materialClassicShipFrame(scene, heading),
    },
    rasterScale: scene.rasters.scale,
    requiredReady,
    shieldLabel: CONTENT.labels.shield ?? "",
    storage: pageLocalStore(window),
    subscribeRequired: (invalidate) => requiredLoading.subscribe(invalidate),
    update: {
      loading: requiredLoading,
      offer: updateOffer,
      restore: () => scene.shell.defaultControl(),
      // Update now saves the game before it switches builds.
      save: () => flushScene(scene),
      text: {
        ...UPDATE_OFFER_TEXT,
        ...CONTENT.update,
        close: CONTENT.labels.close ?? UPDATE_OFFER_TEXT.close,
      },
    },
    weaponLabels: {
      ammo: CONTENT.labels.weaponAmmoLabel ?? "",
      group: CONTENT.labels.weapon ?? "",
      names: {
        heavyMissile: CONTENT.labels.weaponHeavyMissile ?? "",
        laser: CONTENT.labels.weaponLaser ?? "",
        multiLaser: CONTENT.labels.weaponMultiLaser ?? "",
        phaser: CONTENT.labels.weaponPhaser ?? "",
        rapidMissile: CONTENT.labels.weaponRapidMissile ?? "",
        scattershot: CONTENT.labels.weaponScattershot ?? "",
      },
    },
  });
  partial.push(() => scene.controls.dispose());
  const bossHud = createBossHud(scene.controls.overlay);
  scene.bossHud = bossHud;
  partial.push(() => bossHud.dispose());
  const scanView = createScanFeedbackView(
    document.getElementById(VIEW_HOST_ID) ?? scene.controls.overlay,
    scene.controls.overlay,
  );
  scanViews.set(scene, { state: scene.model.state, time: scene.time.now, view: scanView });
  partial.push(() => {
    scanView.dispose();
    scanViews.delete(scene);
  });
  const labels = CONTENT.labels;
  const label = (key: string): string => labels[key] ?? "";
  const stationOfferRow = (row: ShopRow) =>
    stationRow(
      ECONOMY,
      labels,
      scene.model.state.economy.stardust,
      row,
      (weapon) => fill(label("requiresWeapon"), { weapon: weaponName(labels, weapon) }),
      (scheme) => paintSwatch(scene, scheme),
    );
  const shopGroup = ({
    category,
    rows,
  }: NonNullable<ReturnType<GameModel["shopGroups"]>>[number]) => ({
    category,
    label: label({ ammo: "ammo", equipment: "equipment", weapons: "shopWeapons" }[category]),
    offers: rows.map(stationOfferRow),
  });
  const item = (key: string): ShopItem => JSON.parse(key) as ShopItem;
  // The conversation box never pauses play; a tap dismisses it.
  const finishConversation = (): void =>
    apply(() => {
      for (let count = 0; count < 20; count++) {
        const panel = scene.model.state.dialogue;
        const next = panel && linearDialogueContinuation(panel.choices);
        if (!next) {
          break;
        }
        scene.model.choose(next);
        if (scene.model.state.dialogue === panel) {
          break;
        }
      }
    });
  const interaction = createInteractionCard(scene.controls.overlay, {
    choose: (id) => apply(() => scene.model.choose(id)),
    close: () => apply(() => scene.model.closeInteraction()),
    reducedMotion: () => scene.controls.reducedMotion(),
    skip: finishConversation,
  });
  interactionCards.set(scene, interaction);
  partial.push(() => {
    interaction.dispose();
    interactionCards.delete(scene);
  });
  const unregisterInteraction = scene.controls.registerBack({
    back: interaction.back,
    isOpen: () => interaction.isOpen() && !scene.settingsOpen,
  });
  partial.push(unregisterInteraction);
  // A tap on the box dismisses the whole conversation, skipping its remaining lines.
  scene.conversationBox = createConversationBox(() => {
    if (scene.emergencyReturn.active) {
      return;
    }
    const handoff = scene.rescueHandoff;
    if (handoff?.receiptAt !== undefined && visibleRescueHandoff(scene)) {
      finishRescueReceipt(handoff);
    } else {
      scene.model.dismissConversation();
    }
    renderConversation(scene);
  });
  partial.push(() => scene.conversationBox.dispose());
  const transact = (succeeds: () => boolean): void =>
    apply(() => {
      if (succeeds()) {
        scene.feedbackSound.playCue("transaction");
      }
    });
  scene.station = createStationView(scene.controls.overlay, {
    acceptJob: (id) => {
      let accepted = false;
      apply(() => {
        accepted = scene.model.acceptJob(id) === "accepted";
      });
      return accepted;
    },
    balance: () => ({
      ore: scene.model.state.flight?.cargo ?? 0,
      stardust: scene.model.state.economy.stardust,
    }),
    busyLine: () => scene.model.jobBusyLine,
    buy: (key) =>
      transact(() => {
        const project = projectId(key);
        return project
          ? scene.model.donate(project).kind === "paid"
          : scene.model.buy(item(key)).kind === "bought";
      }),
    deposit: {
      available: () => scene.model.canDepositAtStation,
      run: () =>
        transact(() => {
          const flight = scene.model.state.flight;
          const ore = flight?.cargo ?? 0;
          scene.model.depositAtStation();
          return (flight?.cargo ?? 0) < ore;
        }),
    },
    dropJob: () => apply(() => scene.model.dropJob()),
    exchange: {
      exchangeImmediately: (order) => confirmStationExchange(scene, order),
      preview: (order) => scene.model.previewImmediateExchange(order),
    },
    greeting: () => scene.model.dockWelcome(),
    isJobTracked: (id) => {
      const quest = scene.model.stationJobQuest(id);
      return quest !== null && scene.model.isTrackedQuest(quest);
    },
    jobs: () => {
      const galaxy = scene.model.state.flight?.galaxy;
      return scene.model.jobBoard().map((job) => ({
        ...job,
        ...(galaxy && job.kind === "job" && job.type !== "activity"
          ? { brief: STATION_JOB_BRIEFS[galaxy][job.type] }
          : {}),
        rewardText: fill(label("jobReward"), { amount: job.reward }),
      }));
    },
    labels: {
      back: label("questBack"),
      close: label("close"),
      communityProjects: label("communityProjects"),
      confirmBuy: label("confirmBuy"),
      continue: label("continue"),
      inUse: label("inUse"),
      jobAccept: label("jobAccept"),
      jobActive: label("jobActive"),
      jobBoard: label("jobBoard"),
      jobBoardIntro: label("jobBoardIntro"),
      jobBusy: label("jobBusy"),
      jobDrop: label("jobDrop"),
      jobs: label("jobs"),
      owned: label("owned"),
      projectFunded: label("projectFunded"),
      projects: label("projects"),
      questReward: label("questReward"),
      repeatable: label("repeatable"),
      shipPaint: label("shipPaint"),
      shop: label("shop"),
      shopShip: label("shopShip"),
      shopWeapons: label("shopWeapons"),
      station: label("station"),
      stationWelcome: label("stationWelcome"),
      undock: label("undock"),
    },
    reducedMotion: () => scene.controls.reducedMotion(),
    request: (key) => {
      const project = projectId(key);
      if (project) {
        const view = scene.model.projects?.find(({ id }) => id === project);
        const donation = scene.model.donationRequest(project);
        return donation.kind === "refused" || !view
          ? { kind: "refused" }
          : {
              about: label(`projectAbout${view.copy}`),
              action: label("donate"),
              kind: "confirm",
              price: donation.amount,
              title: view.name,
            };
      }
      const offer = scene.model
        .shopGroups()
        ?.flatMap(({ rows }) => rows)
        .find(({ item }) => JSON.stringify(item) === key);
      if (!offer) {
        return { kind: "refused" };
      }
      const request = scene.model.requestPurchase(offer.item);
      const flight = scene.model.state.flight;
      const detail = shopItemDetail(ECONOMY, labels, offer, {
        ownedWeapon: (weapon) => scene.model.weapons().find(({ id }) => id === weapon),
        ...(flight && offer.item.kind === "track" && offer.item.track === "shield"
          ? { shieldHealth: { capacity: scene.model.shieldMax, shield: flight.shield } }
          : {}),
      });
      const detailTitle =
        "identity" in detail ? upgradeDetailTitle(detail) : itemDetailName(detail);
      const details = {
        action: label("confirmBuy"),
        item: detail,
        title: detailTitle,
      };
      if (request.kind === "confirm") {
        return { ...details, kind: "confirm", price: request.price };
      }
      const owned = offer.owned || offer.purchased;
      return {
        ...details,
        kind: "inspect",
        ...(owned ? { owned: true } : {}),
        price: shopDisplayPrice(ECONOMY, offer),
        reason:
          request.reason === "cantAfford"
            ? label("shopNotEnoughStardust")
            : offer.requiresWeapon
              ? fill(label("requiresWeapon"), { weapon: weaponName(labels, offer.requiresWeapon) })
              : offer.full
                ? label("shopAmmoFull")
                : owned
                  ? label("shopAlreadyOwned")
                  : label("shopUnavailable"),
      };
    },
    rows: () =>
      // Show an effect before funding and the remaining price and progress afterward.
      (scene.model.projects ?? []).map((project) => ({
        glyph: { key: project.icon, kind: "stateVector" },
        group: "items",
        key: `project:${project.id}`,
        level:
          project.paid > 0
            ? fill(label("projectProgress"), { paid: project.paid, price: project.cost })
            : label(`projectEffect${project.copy}`),
        name: project.name,
        price: project.funded ? null : project.remaining,
        project: true,
        projectDetails: label(`projectAbout${project.copy}`),
        state: project.funded
          ? "owned"
          : canFundProject(project, scene.model.state.economy.stardust)
            ? "forSale"
            : "unaffordable",
      })),
    select: (key) => {
      const chosen = item(key);
      if (chosen.kind === "paint") {
        apply(() => scene.model.selectPaint(chosen.scheme));
      }
    },
    services: () => scene.model.stationServices,
    shopGroups: () => {
      const groups = scene.model.shopGroups();
      return groups ? [shopGroup(groups[0]), shopGroup(groups[1])] : undefined;
    },
    stationTitle: () => scene.model.dockedStationName,
    talk: () => {
      const visit = scene.model.stationTalk;
      const { flight, progress } = scene.model.state;
      return visit && flight
        ? {
            ...visit,
            choose: (panel, id) =>
              apply(() => {
                scene.model.chooseStationTalk(panel, id);
                scene.station.refreshTalk();
              }),
            context: {
              docked: visit.stationId,
              galaxy: flight.galaxy,
              progress: progress[flight.galaxy],
            },
            continues: visit.panel !== null && scene.model.dialogueContinues(visit.panel),
          }
        : null;
    },
    toggleJobTracking: (id) =>
      apply(
        () => {
          const quest = scene.model.stationJobQuest(id);
          if (quest !== null) {
            if (scene.model.isTrackedQuest(quest)) {
              scene.model.stopTrackingQuest(quest);
            } else {
              scene.model.trackQuest(quest);
            }
          }
        },
        { preserveInput: true },
      ),
    undock: () =>
      apply(() => {
        const { docked, flight, mode } = scene.model.state;
        scene.model.undock();
        if (mode === "space" && flight && docked && !scene.model.state.docked) {
          scene.feedbackSound.playAction("undock");
        }
      }),
  });
  partial.push(() => scene.station.dispose());
  // Back and Escape leave the shop for the station card, and the card undocks. Settings
  // opened over either closes first, as the innermost card.
  const { card, inner } = scene.station.layers;
  const stationLayers = [card, inner].map((layer) =>
    scene.controls.registerBack({
      back: layer.back,
      isOpen: () => layer.isOpen() && !interaction.isOpen() && !scene.settingsOpen,
    }),
  );
  const unregisterStation = () => stationLayers.forEach((unregister) => unregister());
  partial.push(unregisterStation);
  // Art's quantum jump, played over every layer.
  const artManifest = scene.cache.json.get("art-manifest") as
    { assets?: (Asset & { frames?: Record<string, number> })[] } | undefined;
  const artAssets = artManifest?.assets ?? [];
  const sheet = (id: string): SheetArt | undefined => {
    const asset = artAssets.find((entry) => entry.id === id);
    return asset?.frameWidth && asset.frameHeight && asset.frames
      ? {
          frameHeight: asset.frameHeight,
          frameWidth: asset.frameWidth,
          frames: asset.frames,
          height: asset.height,
          url: asset.path,
          width: asset.width,
        }
      : undefined;
  };
  const jumpData = readQuantumJump(scene.cache.json.get("quantum-jump"));
  const [field, glow, star, tunnel] = [
    sheet("quantum-jump-field"),
    sheet("quantum-jump-glow"),
    sheet("quantum-jump-star"),
    jumpData && sheet(jumpData.warp.tunnel),
  ];
  scene.quantum =
    jumpData && field && glow && star && tunnel
      ? createJumpOverlay(clock, scene.controls.overlay, {
          current: sheet("cinematic-warp-current"),
          field,
          glow,
          jump: jumpData,
          star,
          tunnel,
        })
      : null;
  partial.push(() => scene.quantum?.dispose());
  // The home half: storybook pages, galaxy selection and Restart's confirm.
  scene.storybook = createStorybook(scene.controls.overlay, {
    labels: {
      done: label("done"),
      next: label("next"),
      previous: label("previous"),
      skip: label("skip"),
    },
    onChoose: (index) => apply(() => scene.model.storyChoose(index)),
    onNext: () => apply(() => scene.model.storyNext()),
    onPrevious: () => apply(() => scene.model.storyPrevious()),
    onSkip: () => apply(() => scene.model.storySkip()),
    reducedMotion: () => scene.controls.reducedMotion(),
  });
  partial.push(() => scene.storybook.dispose());
  scene.galaxies = createGalaxyMap(scene.controls.overlay, {
    departureWarning: (earth) =>
      jumpAvailable() && scene.model.galaxyDepartureWarns(earth)
        ? label("galaxyDepartureWarning")
        : "",
    labels: {
      back: label("questBack"),
      close: label("close"),
      development: label("galaxyInDevelopment"),
      earthDescription: label("galaxyEarthDescription"),
      earthKicker: label("galaxyEarthKicker"),
      earthTitle: label("galaxyEarthTitle"),
      galaxies: label("galaxies"),
      home: label("homeButton"),
      job: label("job"),
      jump: label("jump"),
      jumpEarth: label("galaxyJumpEarth"),
      jumpTo: label("galaxyJumpTo"),
      locked: label("galaxyLocked"),
      lockedAction: label("galaxyLockedAction"),
      number: label("galaxyNumber"),
      quest: label("quest"),
      stay: label("stayHere"),
      stayEarth: label("galaxyStayEarth"),
      stayIn: label("galaxyStayIn"),
    },
    now: clock,
    // In flight, the local map it opened from; at boarding, the Welcome back page.
    onClose: closeGalaxyMap,
    // In flight Earth ends the flight with the jump home; at boarding it is the room at once.
    onEarth: () => {
      if (scene.model.galaxyMapShownInFlight) {
        if (scene.quantum && !scene.jumping) {
          scene.galaxies.jump();
        }
        leaveFlight(() => scene.model.leaveCockpit(), undefined, "to-earth");
      } else {
        apply(() => scene.model.leaveCockpit());
      }
    },
    onFlightEnd: () => apply(() => scene.model.finishRouteFlight()),
    onJump: () => {
      if (!jumpAvailable()) {
        return;
      }
      const selected = scene.model.galaxyMapSelection;
      if (scene.model.galaxyMapStays) {
        // Stay here returns to the local map that opened this galaxy map.
        closeGalaxyMap();
      } else if (selected !== null && scene.model.isUnlocked(selected)) {
        // The map is the jump's source: its panel and destination action go at once.
        if (scene.quantum) {
          scene.galaxies.jump();
        }
        leaveFlight(
          () => scene.model.galaxyMapSelection === selected && scene.model.jump(),
          () => loadGalaxyArt(scene, selected),
          "to-flight",
        );
      } else {
        apply(() => scene.model.jump());
      }
    },
    onJumpRefused: () => apply(() => scene.model.refuseLockedJump()),
    onQuest: (id, restore) =>
      scene.model.galaxyMapQuest?.id === id &&
      scene.controls.openGalaxyQuest(id, () => {
        refreshScene(scene);
        restore();
      }),
    onStep: (delta) => apply(() => scene.model.stepGalaxy(delta)),
    // A marker can gain focus during its own pointer press. Its panel change keeps that press.
    onView: (position) => apply(() => scene.model.viewGalaxy(position), { preserveInput: true }),
    reducedMotion: () => scene.controls.reducedMotion(),
  });
  partial.push(() => scene.galaxies.dispose());
  // The route map's art: the sky, ground and figures, the marker hues and Ada's frames.
  const routeAssets = manifest?.assets ?? [];
  const markers = readRouteMarkers(scene.cache.json.get("galaxy-fields"));
  const travelMaterial = () => {
    const state = scene.model.state;
    const flight = state.mode === "space" ? state.flight : null;
    return staticShipJets(scene.shipJets, flight?.levels.engine ?? state.economy.levels.engine);
  };
  const routeArt = readRouteArt(routeAssets, markers, () =>
    materialShipFrames(scene, paintInUse(scene)),
  );
  if (routeArt) {
    scene.galaxies.setArt({ ...routeArt, jets: travelMaterial });
  }
  void loadStoryArt(manifest).then(
    (home) => {
      if (disposedPartial || !scene.entryCurrent()) {
        return;
      }
      const resolved = readRouteArt(
        routeAssets,
        markers,
        () => materialShipFrames(scene, paintInUse(scene)),
        home,
      );
      if (resolved) {
        scene.galaxies.setArt({ ...resolved, jets: travelMaterial });
      }
    },
    () => undefined,
  );
  // The warp ship: the paint's poses, and its idle frames for the sprite steps.
  scene.warpPaint = () => {
    const scheme = scene.model.state.economy.paint;
    const poses = materialWarpPoses(scene, scheme);
    return {
      jets: travelMaterial,
      ...(poses ? { poses } : {}),
      scheme,
      sprites: materialShipFrames(scene, paintInUse(scene)),
    };
  };
  scene.routeGalaxies = () =>
    ROUTE.map((galaxy) => {
      const card = galaxyCard(galaxy);
      return {
        flavor: card.flavor,
        hue: markerHue(markers, galaxy),
        name: card.name,
        placeholder: !BUILT.has(galaxy),
        preview: routePreviews(card),
        unlocked: scene.model.isUnlocked(galaxy),
      };
    });
  scene.restartCard = createRestartCard(scene.controls.overlay, {
    labels: {
      cancel: label("confirmCancel"),
      close: label("close"),
      restart: label("restart"),
      title: label("restartTitle"),
      warning: label("restartWarning"),
    },
    onRestart: () => apply(() => scene.model.restart()),
  });
  partial.push(() => scene.restartCard.dispose());
  const exitPrompt = createRestartCard(scene.controls.overlay, {
    canExit: () => currentPageBackNavigation(window)?.canLeave() ?? false,
    kind: "exit-prompt",
    labels: {
      cancel: label("confirmCancel"),
      close: label("close"),
      restart: label("exit"),
      title: label("exit"),
    },
    refusalReason: label("actionUnavailable"),
    requestExit: () => currentPageBackNavigation(window)?.leave() ?? Promise.resolve(false),
  });
  partial.push(() => exitPrompt.dispose());
  const rewindCard = createRestartCard(scene.controls.overlay, {
    commit: async (current) => {
      const source = rewindSource;
      if (!source || !canRewind()) {
        return null;
      }
      return commitCampaignRewind(scene, source, () => !newer && current());
    },
    kind: "rewind-quests",
    labels: {
      body: CHEAT_COPY.selectiveResetBody,
      cancel: CHEAT_COPY.cancel,
      close: CHEAT_COPY.close,
      restart: CHEAT_COPY.reset,
      title: CHEAT_COPY.selectiveResetTitle,
    },
  });
  openCampaignRewinds.set(scene, rewindCard.isOpen);
  partial.push(() => {
    openCampaignRewinds.delete(scene);
    rewindCard.dispose();
  });
  const homeLayers = [
    // Back on a storybook page acts as Previous, and does nothing on a scene's first page. On
    // Ada's room page, back and Escape open the Paused card instead.
    scene.controls.registerBack({
      back: () => apply(() => scene.model.storyPrevious()),
      isOpen: () => scene.model.screen === "story" && !scene.model.roomPage && !scene.settingsOpen,
    }),
    // Back and Escape on the galaxy map: one step back. In flight it opens
    // over the Paused card's local map, so it is the innermost card while that card is open.
    scene.controls.registerBack({
      back: closeGalaxyMap,
      isOpen: () =>
        scene.galaxies.isVisible() &&
        !scene.controls.navigationCovered() &&
        (scene.model.galaxyMapShownInFlight || !scene.settingsOpen),
    }),
    scene.controls.registerBack({
      back: () => scene.restartCard.close(),
      isOpen: () => scene.restartCard.isOpen() && !scene.settingsOpen,
    }),
    scene.controls.registerBack({
      back: rewindCard.close,
      isOpen: rewindCard.isOpen,
    }),
  ];
  partial.push(() => homeLayers.forEach((unregister) => unregister()));
  partial.push(scene.controls.registerBack({ back: exitPrompt.close, isOpen: exitPrompt.isOpen }));
  const hide = (): void => {
    pausedMapFrames.delete(scene);
    scene.feedbackSound.stopFlightSounds();
    observeMusic(scene, true);
    const scan = scanViews.get(scene);
    if (scan) {
      scan.time = undefined;
      scan.view.renderEquip(true, scene.time.now);
      scan.view.renderCompletion(undefined);
      scan.view.renderAchievement(undefined);
    }
    pauseNetworkPlayClock(scene);
    scene.controls.reset();
    flushScene(scene);
  };
  const transitionInputBlocked = () => scene.emergencyReturn.active || blockJumpInput;
  partial.push(registerForegroundBlock(document, transitionInputBlocked));
  const blockReturnInput = (event: Event): void => {
    if (transitionInputBlocked()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  const unregisterReturn = scene.controls.registerBack({
    back: () => undefined,
    isOpen: transitionInputBlocked,
  });
  for (const type of ["keydown", "pointerdown", "click"]) {
    window.addEventListener(type, blockReturnInput, true);
  }
  scene.feedbackSound.keepRunning(window, document);
  const stopVisibility = watchVisibilitySignals(
    { pageHideTarget: window, visibilityTarget: document },
    hide,
  );
  let disposedUi = false;
  const disposeUi = () => {
    if (disposedUi) {
      return;
    }
    disposedUi = true;
    scene.events.off(Scenes.Events.SHUTDOWN, disposeUi);
    scene.events.off(Scenes.Events.DESTROY, disposeUi);
    flushScene(scene);
    stopVisibility();
    scene.feedbackSound.dispose();
    unregisterReturn();
    for (const type of ["keydown", "pointerdown", "click"]) {
      window.removeEventListener(type, blockReturnInput, true);
    }
    scene.emergencyReturn.cancel();
    scene.controls.overlay.inert = false;
    disposePartial();
  };
  scene.disposeEntryResources = disposeUi;
  scene.events.once(Scenes.Events.SHUTDOWN, disposeUi);
  scene.events.once(Scenes.Events.DESTROY, disposeUi);
  stopPartial?.();
  scene.registerEntryCleanup?.(disposeUi);
  observeFeedback(scene);
  scene.shell.setSavingAvailable(!scene.savingUnavailable);
  if (newer) {
    partial.push(requireNewerVersion((state) => scene.shell.setRequiredUpdate(state)));
  }
  partial.push(
    networkPlayNotice((notice) => {
      networkPlays.set(scene, { reason: notice.reason });
    }),
  );
  refreshScene(scene);
  loadAsteroidArt(scene);
}

/** A station trade updates its status without fabricating flight pickup feedback. */
export function confirmStationExchange(
  scene: UiContext,
  order: ImmediateExchangeOrder,
): ImmediateExchangeResult {
  if (scene.emergencyReturn.active) {
    return { kind: "refused", reason: "unavailable" };
  }
  const result = scene.model.exchangeImmediately(order);
  if (result.kind === "exchanged") {
    scene.feedbackSound.playCue("transaction");
    scene.controls.reset();
    scene.feedback.baseline(scene.model.state);
    const flight = scene.model.state.flight;
    if (flight) {
      scene.held = {
        flight,
        snapshot: gainSnapshot(scene.model.state.economy.paints, scene.model.ship),
      };
    }
    flushScene(scene);
    refreshScene(scene);
  }
  return result;
}

const coveredScenePaint = new WeakMap<
  object,
  {
    conversation: ReturnType<typeof createCoveredPaint<GameModel["conversation"]>>;
    markers: ReturnType<typeof createCoveredPaint<ReturnType<GameModel["targetMarkers"]>[number]>>;
  }
>();

// The network-play notice per scene once the launch reports it: the time it still has to show,
// set at the first flight, and the frame time it last showed at.
const networkPlays = new WeakMap<
  object,
  { reason: NetworkPlayNotice["reason"]; remaining?: number; shownAt?: number | undefined }
>();

function pauseNetworkPlayClock(scene: object): void {
  const notice = networkPlays.get(scene);
  if (notice) {
    notice.shownAt = undefined;
  }
}

/**
 * Whether the network-play notice wants the save status slot. Once per launch from the first
 * flight, the notice uses the line's full reading time, running only between visible samples.
 */
export function showNetworkPlay(
  scene: Pick<UiContext, "model" | "shell" | "time">,
  visible: boolean,
): boolean {
  const notice = networkPlays.get(scene);
  if (!notice) {
    return false;
  }
  const { flight, mode } = scene.model.state;
  const now = scene.time.now;
  const inFlight = mode === "space" && Boolean(flight);
  if (notice.remaining === undefined && inFlight) {
    const label = notice.reason === "quota" ? "networkPlayQuota" : "networkPlayUnsupported";
    notice.remaining = lineDuration(CONTENT.labels[label] ?? "") * 1000;
  }
  const reading = visible && inFlight;
  if (reading && notice.shownAt !== undefined && notice.remaining !== undefined) {
    notice.remaining -= Math.max(0, now - notice.shownAt);
  }
  const wanted = notice.remaining !== undefined && notice.remaining > 0;
  notice.shownAt = wanted && reading ? now : undefined;
  scene.shell.setNetworkPlay(wanted ? notice.reason : undefined);
  return wanted;
}

function visibleRescueHandoff(scene: UiContext) {
  const display = scene.rescueHandoff;
  const { dialogue, docked, flight } = scene.model.state;
  return display &&
    display.flight === flight &&
    !dialogue &&
    !docked &&
    !scene.settingsOpen &&
    !scene.model.warningShowing
    ? rescueHandoffLine(display, scene.reducedMotion)
    : null;
}

/** The flight overlay draws only while the completion label's flight is current and uncovered. */
export function questConstellationAge(scene: UiContext): number | undefined {
  const scan = scanViews.get(scene);
  const { dialogue, docked, flight, mode } = scene.model.state;
  return scan?.questStarted !== undefined &&
    flight === scan.questFlight &&
    mode === "space" &&
    !dialogue &&
    !docked &&
    scene.enabled &&
    !scene.settingsOpen &&
    !scene.controls.navigationCovered() &&
    !scene.jumping &&
    !scene.startShown &&
    !scene.reducedMotion &&
    !document.hidden
    ? scene.time.now - scan.questStarted
    : undefined;
}

/** The conversation box, in the desktop wording without a coarse pointer. */
export function renderConversation(scene: UiContext, refreshTracking = false): void {
  const emergency = scene.emergencyReturn.line;
  const { dialogue, docked, notice } = scene.model.state;
  const covered = !emergency && (scene.settingsOpen || Boolean(dialogue) || Boolean(docked));
  const sceneCovered = !emergency && (Boolean(dialogue) || Boolean(docked));
  let paint = coveredScenePaint.get(scene);
  if (!paint) {
    paint = {
      conversation: createCoveredPaint(),
      markers: createCoveredPaint(),
    };
    coveredScenePaint.set(scene, paint);
  }
  const scan = scanViews.get(scene);
  let line: ConversationLineView | null =
    emergency ??
    // Astra's press refusal shows at once over the maps and cards too.
    scene.model.refusalLine ??
    paint.conversation(
      scene.model.state.flight ?? scene.model.state,
      scene.settingsOpen,
      !sceneCovered && !emergency,
      () => [(scene.rescueHandoff && visibleRescueHandoff(scene)) ?? scene.model.conversation],
    )[0] ??
    null;
  const flightFeedbackCovered =
    Boolean(scan || line?.achievement) &&
    (covered ||
      Boolean(emergency) ||
      scene.controls.navigationCovered() ||
      scene.jumping ||
      scene.startShown ||
      !scene.enabled ||
      document.hidden ||
      scene.model.state.mode !== "space" ||
      !scene.model.state.flight);
  if (line?.achievement && flightFeedbackCovered) {
    line = null;
  }
  scene.conversationBox.render(line, !coarsePointer(window), scene.reducedMotion);
  // UI covers retain the scene box beneath their scrim; actual interaction replaces it.
  const showsLine = line !== null && !sceneCovered;
  // A notice waits hidden under a card, a station or a story moment (GameModel.noticeOpacity).
  const showsNotice = notice !== "" && !sceneCovered && scene.model.textNoticeOpacity > 0;
  const networkPlay = showNetworkPlay(
    scene,
    !showsLine &&
      !showsNotice &&
      !covered &&
      !scene.jumping &&
      !document.hidden &&
      scene.model.screen === "space",
  );
  const occupant = boxOccupant({
    line: showsLine,
    notice: showsNotice,
    saveStatus: scene.savingUnavailable || networkPlay,
  });
  // Written only on a change: an attribute write restyles the whole play area.
  if (occupant !== scene.boxOccupant) {
    scene.boxOccupant = occupant;
    const host = document.getElementById(VIEW_HOST_ID);
    if (occupant) {
      host?.setAttribute(BOX_OCCUPANT, occupant);
    } else {
      host?.removeAttribute(BOX_OCCUPANT);
    }
  }
  const { insets, view } = scene.controls.layout();
  const area = safeGameArea(SAFE_AREA, insets, view);
  const state = scene.model.state;
  const flight = state.flight;
  if (scan) {
    if (scan.state !== state) {
      scan.view.reset();
      scan.state = state;
      delete scan.achievementsHeard;
      delete scan.equipFlight;
    }
    if (
      scan.equipFlight &&
      (scan.equipFlight !== flight || state.mode !== "space" || scene.startShown)
    ) {
      scan.view.clearEquip();
      delete scan.equipFlight;
    }
    const outcomes = scene.model.drainScanOutcomes();
    scan.view.enqueue(outcomes);
    const scanCovered = flightFeedbackCovered;
    if (!scanCovered && outcomes.some(({ source }) => source === "scan")) {
      scene.feedbackSound.playAction("scan");
    }
    if (line?.achievement && !scan.achievementsHeard?.has(line.key)) {
      (scan.achievementsHeard ??= new Set()).add(line.key);
      scene.feedbackSound.playCue("achievement");
    }
    const now = scene.time.now;
    const elapsed = scanCovered || scan.time === undefined ? 0 : Math.max(0, now - scan.time);
    scan.time = scanCovered ? undefined : now;
    scan.view.render({ covered: scanCovered, time: now }, elapsed);
    scan.view.renderEquip(scanCovered, now, line?.key);
    if (flight !== scan.questFlight) {
      delete scan.questStarted;
      delete scan.completionLabel;
      delete scan.completionPending;
      if (flight) {
        scan.questFlight = flight;
      } else {
        delete scan.questFlight;
      }
    }
    const completionCues = scene.model.drainCompletionCues(flight);
    if (completionCues.length) {
      (scan.completionPending ??= []).push(...completionCues);
    }
    const rescue = scene.rescueHandoff;
    if (
      !scanCovered &&
      rescue &&
      !rescue.celebrated &&
      line?.key === `rescue:${rescue.handoff.quest.id}:${rescue.started}`
    ) {
      rescue.celebrated = true;
      (scan.completionPending ??= []).push({ amount: rescue.handoff.reward.amount, kind: "job" });
    }
    if (
      scan.questStarted !== undefined &&
      now - scan.questStarted >=
        (scene.reducedMotion ? QUEST_CONSTELLATION.reducedLabelMs : QUEST_CONSTELLATION.labelMs)
    ) {
      delete scan.questStarted;
      delete scan.completionLabel;
    }
    if (!scanCovered && scan.questStarted === undefined) {
      const cue = scan.completionPending?.shift();
      if (cue) {
        scan.questStarted = now;
        scan.completionLabel =
          cue.kind === "job"
            ? fill(CONTENT.labels.jobComplete ?? "", { amount: cue.amount })
            : CONTENT.labels.questComplete!;
      }
    }
    scan.view.renderCompletion(scanCovered ? undefined : scan.completionLabel, line?.key);
    scan.view.renderAchievement(
      line?.achievement ? scene.model.achievementNotice?.name : undefined,
      line?.key,
    );
  }
  const penny = pennyLayers.get(scene);
  if (!penny) {
    return;
  }
  const callout = scene.useCallout;
  const visibleCallout = callout?.visible && callout.alpha > 0 && !sceneCovered && !emergency;
  const useCalloutId =
    visibleCallout && scene.calloutState.showing ? scene.calloutState.id : undefined;
  const markers = paint.markers(
    flight,
    scene.settingsOpen,
    !sceneCovered && !emergency,
    () =>
      scene.model.targetMarkers(area, {
        ...(refreshTracking && { readOnly: true }),
        ...(useCalloutId && { useCalloutId }),
      }),
    refreshTracking,
  );
  const host = document.getElementById(VIEW_HOST_ID);
  const blocked = markers.length > 0 ? markerFootprints(document, host) : [];
  const shield = markers.some((marker) => !marker.onScreen && marker.trackedLabel !== undefined)
    ? markerFootprints(document, host, ".ada-shield")
    : [];
  const inWorld = markers.some((marker) => marker.onScreen);
  if (inWorld && scene.ship.visible) {
    blocked.push(scene.ship.getBounds());
  }
  const useCallout =
    visibleCallout && (useCalloutId || inWorld)
      ? {
          bounds: callout.getBounds(),
          id: scene.calloutState.id,
          label: scene.calloutState.label,
        }
      : undefined;
  if (useCallout) {
    blocked.push(useCallout.bounds);
  }
  penny.place(
    flight?.player ?? { x: 0, y: 0 },
    area,
    {
      artTops: poiArtTops(
        scene,
        flight,
        markers.filter((marker) => marker.identified && marker.onScreen).map(({ id }) => id),
      ),
      blocked,
      color: cssHex(scene.palette.pointOfInterest),
      light: lightGalaxy(scene.lightGalaxies, state.mode === "space" ? flight?.galaxy : undefined),
      ...(!covered &&
      !refreshTracking &&
      !emergency &&
      scene.enabled &&
      !scene.startShown &&
      !scene.jumping &&
      !document.hidden
        ? { markerShown: (marker: PennyMarker) => scene.model.flightMarkerShown(marker) }
        : {}),
      reducedMotion: scene.reducedMotion,
      shield,
      threat: cssHex(scene.palette.threat),
      useCallout,
    },
    markers,
  );
}

export function observeWeaponEquip(
  scene: UiContext,
  flight: FlightState,
  previous: FlightState["weapon"],
): void {
  const state = scene.model.state;
  const scan = scanViews.get(scene);
  if (
    scan?.state === state &&
    !scene.startShown &&
    state.mode === "space" &&
    state.flight === flight &&
    flight.weapon !== previous
  ) {
    scan.equipFlight = flight;
    scan.view.equip(flight.weapon, weaponName(CONTENT.labels, flight.weapon));
  }
}

export function observeFeedback(
  scene: UiContext,
  shieldLost = false,
  audio?: FlightAudio,
  stepEvents?: readonly FlightEvent[],
): void {
  // The jump cues replace the teleport tone for a warp's own relocation.
  const kinds = scene.feedback
    .observe(TELEPORT_DISTANCE, scene.model.state, stepEvents, audio?.rockBreaks)
    .filter((kind) => !(scene.jumping && kind === "teleport"));
  // A depletion return has already cleared the flight when the observer reads the model.
  if (shieldLost && !kinds.includes("damage")) {
    kinds.unshift("damage");
  }
  if (audio) {
    scene.feedbackSound.playFlight(kinds, audio);
  } else {
    scene.feedbackSound.play(kinds);
  }
  if (!kinds.includes("damage")) {
    return;
  }
  scene.hitAt = scene.time.now;
  const camera = scene.cameras.main;
  if (scene.screenShake && !camera.shakeEffect.isRunning) {
    // Use Phaser's clock with zero random jitter. The pre-render hook sets the displacement.
    camera.shake(HIT_SHAKE.duration, 0);
  }
}

/** The Ship card's facts with the current paint label and material swatch. */
export function shipView(scene: UiContext): ShipView {
  const ship = scene.model.ship;
  const flight = scene.model.state.flight;
  const paint = ECONOMY.paints[ship.paint]?.label;
  const swatch = paintSwatch(scene, ship.paint);
  return {
    ...ship,
    ...(flight
      ? {
          shieldHealth: {
            capacity: scene.model.shieldMax,
            rechargeDelay: CONTENT.tuning.shieldRechargeDelay,
            shield: flight.shield,
          },
        }
      : {}),
    ...(scene.model.aboardQuestId ? { aboardQuestId: scene.model.aboardQuestId } : {}),
    paint: (paint && CONTENT.labels[paint]) ?? "",
    ...(swatch ? { paintSwatch: swatch } : {}),
  };
}

// Queues item notices for what Ada gained since last frame; a new flight starts from what she
// holds, and leaving flight clears them.
export function noticeGains(scene: UiContext): void {
  const pickups = scene.model.drainPickupFeedback();
  const { flight, mode } = scene.model.state;
  if (mode !== "space" || !flight) {
    if (scene.held) {
      scene.held = undefined;
      scene.controls.setGains(null);
    }
    return;
  }
  const snapshot = gainSnapshot(scene.model.state.economy.paints, scene.model.ship);
  const gains: ItemGain[] = [];
  if (scene.held?.flight === flight) {
    gains.push(...itemGains(Boolean(scene.model.state.docked), scene.held.snapshot, snapshot));
  } else if (scene.held) {
    scene.controls.setGains(null);
  }
  gains.push(...pickups);
  if (gains.length > 0) {
    scene.controls.setGains(gains);
  }
  scene.held = { flight, snapshot };
}

/** Baselines a new or loaded flight before the pill observes its cumulative paid ore. */
export function renderStatus(scene: UiContext): void {
  const state = scene.model.state;
  scene.bossHud?.show(scene.model.bossHud());
  const flight = state.mode === "space" ? state.flight : null;
  if (!shieldOreFlights.has(scene) || shieldOreFlights.get(scene) !== flight) {
    scene.controls.resetShieldOreSpent(flight?.shieldOreSpent ?? 0);
    shieldOreFlights.set(scene, flight);
  }
  const aboard = scene.model.aboard;
  const chartCount = flight ? (state.progress[flight.galaxy]?.unsoldCharts?.length ?? 0) : 0;
  scene.controls.setStatus({
    ...(flight && chartCount
      ? {
          charts: {
            count: chartCount,
            label: fill(CONTENT.labels.chartsCount ?? "", { count: chartCount }),
            questId: chartsQuestId(flight.galaxy),
          },
        }
      : {}),
    aboard: aboard && { kind: aboard.kind, label: aboardLabel(CONTENT.labels, aboard) },
    capacity: scene.model.shieldMax,
    level: state.flight?.levels.shield ?? state.economy.levels.shield,
    lightField: lightGalaxy(
      scene.lightGalaxies,
      state.mode === "space" ? state.flight?.galaxy : undefined,
    ),
    ore: scene.model.ship.ore,
    oreLabel: CONTENT.labels.ore ?? "",
    rechargeDelay: CONTENT.tuning.shieldRechargeDelay,
    recharging: scene.model.shieldRecharging,
    shield: state.flight?.shield ?? 0,
    shieldOreSpent: flight?.shieldOreSpent ?? 0,
    sinceDamage: state.flight?.sinceDamage ?? 0,
    stardust: state.economy.stardust,
    stardustLabel: fill(CONTENT.labels.stardustAmount ?? "", {
      amount: stardustCount(state.economy.stardust),
    }),
  });
}

// Flight and story clocks stop while the Local Map pauses play. Map input owns its own camera and
// selection; a tracking change calls for a new model projection even though flight time stands still.
function reusePausedMap(scene: UiContext, entry: ReturnType<typeof navigationEntry>): boolean {
  const { model } = scene;
  const { economy, flight } = model.state;
  if (
    entry !== "pause" ||
    !flight ||
    !scene.settingsOpen ||
    !scene.controls.localMapOpen() ||
    scene.controls.navigationCovered()
  ) {
    pausedMapFrames.delete(scene);
    return false;
  }
  const previous = pausedMapFrames.get(scene);
  if (
    previous?.model === model &&
    previous.flight === flight &&
    previous.time === flight.time &&
    previous.stardust === economy.stardust
  ) {
    return true;
  }
  pausedMapFrames.set(scene, { flight, model, stardust: economy.stardust, time: flight.time });
  return false;
}

/**
 * The interface for this frame. Under a storybook page that covers the game area (`covered`), the
 * flight HUD and the Pause card's local map, which the page hides, are left as they are; the page
 * itself, the shell and navigation still update.
 */
export function refreshScene(
  scene: UiContext,
  covered = false,
  source: "event" | "frame" = "event",
): void {
  if (source === "event") {
    scene.requestFrame?.();
  }
  const fromVisibleFrame = source === "frame" && !covered;
  if (!fromVisibleFrame) {
    pausedMapFrames.delete(scene);
  }
  const state = scene.model.state;
  // The warp ship loads the paint in use, again on a paint change.
  if (scene.quantum && scene.warpPaint && state.economy.paint !== scene.warpScheme) {
    scene.warpScheme = state.economy.paint;
    scene.quantum.setPaint(scene.warpPaint());
  }
  const enabled = state.mode === "space" && !state.dialogue && !state.docked;
  if (enabled !== scene.enabled) {
    scene.enabled = enabled;
    scene.controls.setEnabled(enabled);
    scene.controls.reset();
  }
  if (!covered) {
    // The Use disc draws the same symbol and name as the in-world Use icon (drawUseCallout).
    const use = enabled ? scene.model.useView : undefined;
    scene.controls.setContext(use && { action: use.action, glyph: use.glyph, label: use.label });
    // Each Use press the model refused since the last frame plays the Use disc's refusal cue.
    const refusals = scene.model.useRefusals;
    if (refusals > scene.useRefusals) {
      scene.controls.refuseUse();
      if (!document.hidden) {
        scene.feedbackSound.playAction("useRefused");
      }
    }
    scene.useRefusals = refusals;
    scene.controls.setWeapons(scene.model.weapons());
    noticeGains(scene);
    renderStatus(scene);
  }
  scene.station.setOpen(state.mode === "space" && Boolean(state.docked));
  const screen = scene.model.screen;
  const start = screen === "start";
  scene.startShown = start;
  // Play keeps the screen on; the start screen and the Paused card let it sleep.
  const playing = !start && !scene.settingsOpen;
  if (playing !== scene.screenOn) {
    scene.screenOn = playing;
    keepScreenOn(playing);
  }
  scene.controls.setExitButton(start && (currentPageBackNavigation(window)?.exitOffered ?? false));
  const entry = navigationEntry({
    background: document.hidden,
    dialogue: Boolean(state.dialogue),
    docked: Boolean(state.docked),
    flight: state.flight,
    jumping: scene.jumping,
    mandatoryStory: Boolean(scene.model.storyView),
    mapOpen: scene.model.galaxyMapOpen,
    mode: state.mode,
  });
  if (!fromVisibleFrame || !reusePausedMap(scene, entry)) {
    scene.controls.setPause({
      carrying: scene.model.carrying,
      field: mapField(scene),
      flightLog: scene.model.flightLog,
      ...(state.mode === "space" && state.flight ? { galaxy: state.flight.galaxy } : {}),
      inDanger: scene.model.inDanger,
      job: scene.model.jobObjective,
      // Built on first read, then kept: a closed Paused card reads its view only as it opens.
      get map() {
        const map = covered ? null : scene.model.map;
        Object.defineProperty(this, "map", { value: map });
        return map;
      },
      menuContext: start ? "start" : "nonplay",
      navigation: entry,
      place: entry === "pause" ? "flight" : null,
      questEntries: scene.model.quests,
      ship: state.mode === "space" && state.flight ? shipView(scene) : null,
      stardust: state.economy.stardust,
      towing: scene.model.towing,
    });
  }
  scene.controls.setAchievements(scene.model.achievements, scene.model.achievementUnlockedPercent);
  const continuation: GameModel & { readonly canContinue?: boolean } = scene.model;
  scene.shell.render(
    state,
    screen,
    continuation.canContinue,
    continuation.textNoticeOpacity,
    continuation.noticeInlineText,
  );
  const interactionPanel = screen === "space" && state.dialogue?.text ? state.dialogue : null;
  const interactionGalaxy = state.flight?.galaxy ?? state.selectedGalaxy;
  interactionCards.get(scene)?.show(
    {
      ...(state.docked ? { docked: state.docked } : {}),
      galaxy: interactionGalaxy,
      progress: state.progress[interactionGalaxy],
    },
    interactionPanel,
    interactionPanel !== null && scene.model.dialogueContinues(interactionPanel),
  );
  const flightGalaxy =
    (state.mode === "space" ? state.flight?.galaxy : undefined) ??
    aboardGalaxy(state, scene.model.storyView?.page);
  scene.palette = (flightGalaxy && scene.galaxyPalettes.get(flightGalaxy)) || scene.basePalette;
  const background = scene.palette.background;
  if (background !== scene.spaceBackground) {
    scene.spaceBackground = background;
    scene.cameras.main.setBackgroundColor(background);
  }
  const story = scene.model.storyView;
  const selected = scene.model.galaxyMapSelection;
  scene.storybook.show(
    story && {
      ...storyPageView(story.page, story.choices, story.canGoBack, story.canSkip, story.terminal),
      run: story.run,
      ...(isAboard(story.page.background) && aboardShips.get(scene)
        ? {
            aboard: {
              art: aboardShips.get(scene)![story.page.background],
              paint: state.economy.paint,
            },
          }
        : {}),
    },
    null,
  );
  const panel = scene.model.selectedPosition;
  const ship = scene.model.shipPosition;
  const quest = scene.model.galaxyMapQuest;
  scene.galaxies.show(
    selected !== null && panel !== null && ship !== null
      ? {
          atEarth: !scene.model.galaxyMapShownInFlight,
          ...(scene.model.galaxyMapShownInFlight && state.flight
            ? { currentFlightPosition: ROUTE_POSITION[state.flight.galaxy] }
            : {}),
          flight: scene.model.routeFlight,
          galaxies: scene.routeGalaxies(),
          panel,
          ship,
          stay: scene.model.galaxyMapStays,
          ...(quest && scene.controls.canOpenGalaxyQuest() && { quest }),
        }
      : null,
  );
  if (screen !== "start") {
    scene.restartCard.close();
  }
}

/** The flight's galaxy for the map: its name, its field's background and fog, and whether it is light. */
export function mapField(scene: UiContext): MapField | null {
  const galaxy = scene.model.state.mode === "space" ? scene.model.state.flight?.galaxy : undefined;
  if (!galaxy) {
    return null;
  }
  const palette = scene.galaxyPalettes.get(galaxy) ?? scene.basePalette;
  return {
    background: cssHex(palette.background),
    fog: fogColor(palette.environment, palette.environmentDetail),
    light: lightGalaxy(scene.lightGalaxies, galaxy),
    name: galaxyCard(galaxy).name,
  };
}

/** The one save write, so every save path shares its admission. */
export async function flushScene(scene: UiContext): Promise<void> {
  if (
    writingCampaignRewinds.has(scene) ||
    openCampaignRewinds.get(scene)?.() ||
    !requiredReady() ||
    !scene.entryCurrent()
  ) {
    return;
  }
  const admitted = scene.entryCurrent;
  const generation = requiredLoading.state.attempt;
  const document = scene.model.saveDocument();
  const result = await saves.save(document);
  if (
    !admitted() ||
    !requiredReady() ||
    generation !== requiredLoading.state.attempt ||
    !scene.sys.isActive()
  ) {
    return;
  }
  const available = result.status === "saved";
  scene.shell.setSavingAvailable(available);
  scene.savingUnavailable = !available;
}

/** Plays `model` in place of the current one, as a launch would: nothing in flight is kept. */
function replaceModel(model: GameModel, scene: UiContext): void {
  scene.model = model;
  scene.held = undefined;
  scene.controls.setGains(null);
  scene.controls.reset();
  refreshScene(scene);
}

function campaignRewindAllowed(scene: UiContext): boolean {
  const { screen, state } = scene.model;
  return (
    requiredReady() &&
    scene.entryCurrent() &&
    scene.sys.isActive() &&
    !scene.savingUnavailable &&
    !scene.emergencyReturn.active &&
    !scene.jumping &&
    !scene.model.galaxyMapOpen &&
    !state.dialogue &&
    !state.docked &&
    !state.flight?.storyScene &&
    (screen === "start" || screen === "space")
  );
}

/** Build offscreen and replace the model only after the authorized real save was committed. */
async function commitCampaignRewind(
  scene: UiContext,
  source: CampaignSave,
  current: () => boolean,
): Promise<((present: boolean) => void) | null> {
  const model = scene.model;
  const generation = requiredLoading.state.attempt;
  const authorized = () =>
    current() &&
    campaignRewindAllowed(scene) &&
    scene.model === model &&
    requiredLoading.state.attempt === generation;
  if (!authorized() || writingCampaignRewinds.has(scene)) {
    return null;
  }
  writingCampaignRewinds.add(scene);
  let committed = false;
  try {
    const next = openRewoundCampaign(CONTENT, scene.entropy, SAVE_RESTORE, source.save);
    const adoptGeneration = await saves.commitCampaign(source, next.saveDocument(), authorized);
    if (!adoptGeneration) {
      return null;
    }
    committed = true;
    return (present) => {
      try {
        if (present && scene.entryCurrent() && scene.sys.isActive()) {
          // Closing navigation calls onPauseChange, which can request a save of the old model.
          scene.controls.closeSettings();
          scene.controls.closePause();
          adoptGeneration();
          replaceModel(next, scene);
        }
      } finally {
        writingCampaignRewinds.delete(scene);
      }
    };
  } finally {
    if (!committed) {
      writingCampaignRewinds.delete(scene);
    }
  }
}
