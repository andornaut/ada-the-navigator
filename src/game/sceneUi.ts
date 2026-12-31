// The scene's DOM interface: building the controls, cards and screens.
// Functions over the scene's UiContext.
import { asRecord } from "@andornaut/game-kit/runtime/json";
import { browserExitPage, exitApp } from "@andornaut/game-kit/runtime/web/pwa/dom/exitApp";
import { currentPageBackNavigation } from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import { watchVisibilitySignals } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";
import { INSTALL_STEPS_TEXT } from "@andornaut/game-kit/runtime/web/pwa/installSteps";
import { UPDATE_OFFER_TEXT } from "@andornaut/game-kit/runtime/web/pwa/updateOfferText";
import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { Scale, Scenes } from "phaser";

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
  markerHue,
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
  TOW_LINE_DEPTH,
} from "../art/index.ts";
import { SPEAKER_CAST } from "../data/cast.ts";
import { CHEAT_COPY, CHEAT_IDS, type CheatId } from "../data/cheatCopy.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { INDUSTRIAL_BODY_KEYS } from "../data/enemyIdentity.ts";
import { isFriendContext } from "../data/friendStories/index.ts";
import { ROUTE } from "../data/galaxies.ts";
import type { LabelKey, Labels } from "../data/labels.ts";
import { friendSpeaker, PROJECT_FRIENDS } from "../data/projectAllies.ts";
import STATION_JOB_BRIEFS from "../data/station-job-briefs.json" with { type: "json" };
import { galaxyCard } from "../data/storybook.ts";
import { TASK_COLORS } from "../data/taskCategories.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { requiredLoading, requiredReady } from "../loading/index.ts";
import { GameModel, openResetGalaxy } from "../model/game/index.ts";
import {
  canFundProject,
  type DialogueState,
  fill,
  type FlightState,
  gainSnapshot,
  type ImmediateExchangeOrder,
  type ImmediateExchangeResult,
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
  offersInstall,
  onInstallStateChange,
  requestUpdateCheck,
  requireNewerVersion,
  stepsKind,
  updateOffer,
} from "../pwa/index.ts";
import { type CampaignSave, SAVE_RESTORE, saves } from "../saving/index.ts";
import {
  aboardGalaxy,
  createBossHud,
  createConversationBox,
  createCourseClock,
  createFpsCounter,
  createGalaxyMap,
  createInteractionCard,
  createJumpOverlay,
  createPennyMarkerLayer,
  createRestartCard,
  createScanFeedbackView,
  createStationView,
  createStorybook,
  galaxiesAvailable,
  itemDetailName,
  loadStoryArt,
  mapDistance,
  mapScreenLabels,
  markerName,
  registerForegroundBlock,
  screenShakes,
  type SheetArt,
  shopDisplayPrice,
  shopItemDetail,
  stationRow,
  trackingLabel,
  upgradeDetailTitle,
} from "../ui/index.ts";
import { VIEW_HOST_ID } from "../ui/layout/index.ts";
import type { FeedbackSettings } from "../ui/settings/index.ts";
import { readTitleScreen, StoryShell } from "../ui/start/index.ts";
import { fitPlayCamera, sceneFit } from "./camera/index.ts";
import { createControls } from "./controls/index.ts";
import { loadingWithJumps } from "./heldOffer.ts";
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
  readSceneryArt,
} from "./sceneAssets.ts";
import { bendWorld, coverShip, endJump, jumpScene, setJumpView } from "./sceneJump.ts";
import { observeMusic } from "./sceneMusic.ts";
import {
  aboardShips,
  flushScene,
  interactionCards,
  observeFeedback,
  observeWeaponEquip,
  openGalaxyResets,
  pausedMapFrames,
  pennyLayers,
  refreshScene,
  renderConversation,
  scanViews,
  type UiContext,
  visibleRescueHandoff,
  writingGalaxyResets,
} from "./sceneRefresh.ts";
import { finishRescueReceipt } from "./sceneRescueHandoff.ts";
import {
  ABOARD_KEY,
  type Asset,
  EXPLORATION_WRECK_DEPTH,
  projectId,
  TITLE_SCREEN_KEY,
} from "./sceneShared.ts";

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
  fitPlayCamera(scene, scene.cameras.main, () => scene.warpZoom ?? aboardZoom(scene));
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
      open: (marker, origin) =>
        openMarker(scene, { apply, jumpAvailable, mapLabels }, marker, origin),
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
  scene.friendTowSprite = scene.add.image(0, 0, "ship").setVisible(false);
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
  const apply = (action: () => void, options?: { preserveInput?: boolean }): void =>
    applyAction(scene, newer, action, options);
  const cheat = (id: CheatId) => cheatAction(scene, apply, id);
  scene.fpsCounter = createFpsCounter(() => scene.game.loop.actualFps, document);
  partial.push(() => scene.fpsCounter.dispose());
  const jumpAvailable = () => canJump(scene, newer);
  const jump: JumpState = { blockInput: false, disposeArrival: undefined };
  partial.push(() => jump.disposeArrival?.());
  const jumpThen: JumpThen = (action, prepare, continuing, routeWarp) =>
    jumpThrough(
      scene,
      { apply, jump, jumpAvailable, newer },
      action,
      prepare,
      continuing,
      routeWarp,
    );
  scene.openGalaxies = () => openGalaxies(scene, apply);
  const leaveFlight: LeaveFlight = (action, prepare, routeWarp) =>
    leaveFlightThrough(scene, jumpThen, action, prepare, routeWarp);
  const closeGalaxyMap = (): void => backFromGalaxyMap(scene, apply);
  scene.shell = new StoryShell({
    continueGame: () => continueFromTitle(scene, jumpThen),
    // A tap on a notice dismisses it without touching flight input.
    dismissNotice: () => {
      scene.model.dismissNotice();
      refreshScene(scene);
    },
    restart: () => scene.restartCard.open(),
    start: () => startFromTitle(scene, jumpThen),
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
  const reset: ResetState = { request: 0, source: null };
  const canReset = () => !newer && galaxyResetAllowed(scene);
  const authorizeReset = (open: boolean) => authorizeGalaxyReset(scene, reset, canReset, open);
  scene.controls = createControls(scene, {
    aboardResource: () => aboardResource(scene),
    achievements: {
      close: CONTENT.labels.close,
      mapped: CONTENT.labels.mapPercent,
      next: CONTENT.labels.next,
      page: CONTENT.labels.achievementsPage,
      previous: CONTENT.labels.previous,
      progress: CONTENT.labels.achievementProgress,
      summary: CONTENT.labels.achievementsSummary,
      title: CONTENT.labels.achievements,
    },
    cheats: {
      labels: CHEAT_COPY,
      onOpenChange: authorizeReset,
      rows: [
        ...CHEAT_IDS.map(cheat),
        {
          available: () => reset.source !== null && canReset(),
          id: "resetGalaxy",
          label: CHEAT_COPY.resetGalaxy,
          run: () => {
            if (!reset.source || !canReset()) {
              return;
            }
            const request = ++reset.request;
            void saves.readCampaign().then((source) => {
              if (request === reset.request && canReset()) {
                reset.source = source;
                if (source) {
                  resetCard.open();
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
          label: CONTENT.labels.exit,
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
      aimControls: CONTENT.labels.aimControls,
      close: CONTENT.labels.close,
      controlsNote: CONTENT.labels.controlsNote,
      difficulty: {
        label: CONTENT.labels.difficulty,
        names: {
          easy: CONTENT.labels.difficultyEasy,
          hard: CONTENT.labels.difficultyHard,
          normal: CONTENT.labels.difficultyNormal,
        },
        notes: {
          easy: CONTENT.labels.difficultyEasyNote,
          hard: CONTENT.labels.difficultyHardNote,
          normal: CONTENT.labels.difficultyNormalNote,
        },
      },
      install: CONTENT.labels.install,
      motionNote: CONTENT.labels.motionNote,
      moveControls: CONTENT.labels.moveControls,
      music: CONTENT.labels.music,
      musicNote: CONTENT.labels.musicNote,
      reducedMotion: CONTENT.labels.reducedMotion,
      settings: CONTENT.labels.settings,
      sound: CONTENT.labels.sound,
      soundNote: CONTENT.labels.soundNote,
    },
    noticeLabels: CONTENT.labels,
    now: clock,
    onDifficultyChange: (difficulty) => scene.model.setDifficulty(difficulty),
    onFeedbackChange: (settings) => applyFeedbackSettings(scene, settings),
    onPauseChange: (paused) => {
      pausedMapFrames.delete(scene);
      scene.settingsOpen = paused;
      flushScene(scene);
    },
    onStartBack: () => exitPrompt.open(),
    onWeaponSelect: (weapon) => selectWeapon(scene, apply, weapon),
    paintSwatch: (scheme) => paintSwatch(scene, scheme),
    // Navigation lives in the Paused card; the local map's Travel here and Galaxies refuse while
    // Ada is in danger, and Back to title never does.
    pause: {
      buttonLabel: CONTENT.labels.pause,
      labels: {
        backToTitle: CONTENT.labels.backToTitle,
        close: CONTENT.labels.close,
        map: CONTENT.labels.map,
        mapScreen: mapScreenLabels(CONTENT.labels),
        resume: CONTENT.labels.resume,
        settings: CONTENT.labels.settings,
        ship: CONTENT.labels.ship,
        shipHeadings: {
          cargo: CONTENT.labels.cargo,
          equipment: CONTENT.labels.equipment,
          weapons: CONTENT.labels.shopWeapons,
        },
        shipRows: CONTENT.labels,
        title: CONTENT.labels.pauseTitle,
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
      onBackToTitle: () => backToTitle(scene, jumpThen),
      onGalaxies: () => scene.openGalaxies(),
      // Astra answers a refused Galaxies or Travel here press (rules.md "Flight and combat").
      onGalaxiesRefused: () => apply(() => scene.model.openGalaxyMap()),
      onTravel: (id) => travelTo(scene, jumpThen, id),
      onTravelRefused: (id) => apply(() => scene.model.refuseMapTravel(id)),
      paint: {
        applyLabel: CONTENT.labels.shipPaintApply,
        current: () => scene.model.state.economy.paint,
        inUseLabel: CONTENT.labels.inUse,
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
        title: CONTENT.labels.shipPaintPicker,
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
    shieldLabel: CONTENT.labels.shield,
    storage: pageLocalStore(window),
    subscribeRequired: (invalidate) => requiredLoading.subscribe(invalidate),
    update: {
      loading: loadingWithJumps(scene.jumps, requiredLoading),
      offer: updateOffer,
      restore: () => scene.shell.defaultControl(),
      // Update now saves the game before it switches builds.
      save: () => flushScene(scene),
      text: {
        ...UPDATE_OFFER_TEXT,
        ...CONTENT.update,
        close: CONTENT.labels.close,
      },
    },
    weaponLabels: {
      ammo: CONTENT.labels.weaponAmmoLabel,
      group: CONTENT.labels.weapon,
      names: {
        heavyMissile: CONTENT.labels.weaponHeavyMissile,
        laser: CONTENT.labels.weaponLaser,
        multiLaser: CONTENT.labels.weaponMultiLaser,
        phaser: CONTENT.labels.weaponPhaser,
        rapidMissile: CONTENT.labels.weaponRapidMissile,
        scattershot: CONTENT.labels.weaponScattershot,
      },
    },
  });
  partial.push(() => scene.controls.dispose());
  const courseClock = createCourseClock(scene.controls.overlay.querySelector(".ada-status")!);
  scene.courseClock = courseClock;
  partial.push(() => courseClock.dispose());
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
  const label = (key: LabelKey): string => labels[key];
  const stationOfferRow = (row: ShopRow) =>
    stationRow(
      ECONOMY,
      labels,
      scene.model.state.economy.stardust,
      row,
      (weapon) => weaponRequirement(labels, weapon),
      (scheme) => paintSwatch(scene, scheme),
    );
  const shopGroup = ({
    category,
    rows,
  }: NonNullable<ReturnType<GameModel["shopGroups"]>>[number]) => ({
    category,
    label: label(category === "gear" ? "shopGear" : "ammo"),
    offers: rows.map(stationOfferRow),
  });
  // The conversation box never pauses play; a tap dismisses it.
  const finishConversation = (): void =>
    apply(() => {
      for (let count = 0; count < 20; count++) {
        const panel = scene.model.state.dialogue;
        const next = panel && linearDialogueContinuation(panel.choices);
        if (!next) {
          break;
        }
        scene.model.converse(next);
        if (scene.model.state.dialogue === panel) {
          break;
        }
      }
    });
  const readTopics = (context: string, topics: readonly string[]) =>
    apply(() => scene.model.keepRead(context, { topics }), { preserveInput: true });
  const interaction = createInteractionCard(scene.controls.overlay, {
    choose: (id) => apply(() => scene.model.converse(id)),
    close: () => apply(() => scene.model.closeInteraction()),
    nextStep: () => scene.model.nextStep,
    playLine: () => scene.feedbackSound.playSqueak(),
    readTopics,
    reducedMotion: () => scene.controls.reducedMotion(),
    skip: finishConversation,
    turnCallPage: (page) => apply(() => scene.model.turnCallPage(page), { preserveInput: true }),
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
  // A tap on the box closes only the line on show.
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
  const transact = (succeeds: () => boolean): void => transactAtStation(scene, apply, succeeds);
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
    buy: (key) => buyAtStation(scene, transact, key),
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
    jobs: () => stationJobs(scene, labels),
    labels: {
      back: label("questBack"),
      close: label("close"),
      communityProjects: label("communityProjects"),
      confirmBuy: label("confirmBuy"),
      continue: label("continue"),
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
          ? {
              shieldHealth: {
                capacity: scene.model.shieldMax,
                rechargeDelay: scene.model.shieldRechargeDelay,
                shield: flight.shield,
              },
            }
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
        projectFriend: {
          line: PROJECT_FRIENDS[project.id]![project.funded ? "thanks" : "promise"],
          name: fill(label("projectFriend"), { ally: PROJECT_FRIENDS[project.id]!.name }),
          portrait: SPEAKER_CAST[friendSpeaker(project.id)]!,
        },
        state: project.funded
          ? "owned"
          : canFundProject(project, scene.model.state.economy.stardust)
            ? "forSale"
            : "unaffordable",
      })),
    services: () => stationServices(scene),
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
            choose: (panel, id) => chooseTalkAtStation(scene, transact, panel, id),
            close: () => apply(() => scene.model.closeStationTalk()),
            context: {
              docked: visit.stationId,
              galaxy: flight.galaxy,
              progress: progress[flight.galaxy],
            },
            continues: visit.panel !== null && scene.model.dialogueContinues(visit.panel),
            nextStep: scene.model.nextStep,
            readTopics,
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
    bendWorld: (amount) => bendWorld(scene, amount),
    labels: {
      done: label("done"),
      next: label("next"),
      previous: label("previous"),
      skip: label("skip"),
    },
    onBurst: () => {
      scene.feedbackSound.playCue("upgrade");
      scene.requestFrame?.();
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
      lockedHomeAction: label("galaxyLockedHomeAction"),
      number: label("galaxyNumber"),
      quest: label("quest"),
      stay: label("stayHere"),
      stayEarth: label("galaxyStayEarth"),
      stayIn: label("galaxyStayIn"),
    },
    now: clock,
    // In flight, the local map or the flight it opened from; at boarding, the Welcome back page.
    onClose: closeGalaxyMap,
    onEarth: () => galaxyMapEarth(scene, apply, leaveFlight),
    onFlightEnd: () => apply(() => scene.model.finishRouteFlight()),
    onJump: () => galaxyMapJump(scene, { apply, closeGalaxyMap, jumpAvailable, leaveFlight }),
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
        opensAfterHome: scene.model.opensAfterHome(galaxy),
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
  const resetCard = createRestartCard(scene.controls.overlay, {
    commit: async (current) => {
      const source = reset.source;
      if (!source || !canReset()) {
        return null;
      }
      return commitGalaxyReset(scene, source, () => !newer && current());
    },
    kind: "reset-galaxy",
    labels: {
      get body() {
        const galaxy = (reset.source?.save ?? scene.model.state).selectedGalaxy;
        return CHEAT_COPY.resetGalaxyBody.replace("{galaxy}", galaxyCard(galaxy).name);
      },
      cancel: CHEAT_COPY.cancel,
      close: CHEAT_COPY.close,
      restart: CHEAT_COPY.reset,
      title: CHEAT_COPY.resetGalaxyTitle,
    },
  });
  openGalaxyResets.set(scene, resetCard.isOpen);
  partial.push(() => {
    openGalaxyResets.delete(scene);
    resetCard.dispose();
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
      isOpen: () => galaxyMapBackOpen(scene),
    }),
    scene.controls.registerBack({
      back: () => scene.restartCard.close(),
      isOpen: () => scene.restartCard.isOpen() && !scene.settingsOpen,
    }),
    scene.controls.registerBack({
      back: resetCard.close,
      isOpen: resetCard.isOpen,
    }),
  ];
  partial.push(() => homeLayers.forEach((unregister) => unregister()));
  partial.push(scene.controls.registerBack({ back: exitPrompt.close, isOpen: exitPrompt.isOpen }));
  const hide = (): void => hideUi(scene);
  const transitionInputBlocked = () => transitionBlocksInput(scene, jump);
  partial.push(registerForegroundBlock(document, transitionInputBlocked));
  const blockReturnInput = (event: Event): void =>
    blockTransitionInput(transitionInputBlocked, event);
  const unregisterReturn = scene.controls.registerBack({
    back: () => undefined,
    isOpen: transitionInputBlocked,
  });
  for (const type of ["keydown", "pointerdown", "click"]) {
    window.addEventListener(type, blockReturnInput, true);
  }
  followPage(scene, { blockReturnInput, disposePartial, hide, stopPartial, unregisterReturn });
  observeFeedback(scene);
  scene.shell.setSavingAvailable(!scene.savingUnavailable);
  if (newer) {
    partial.push(requireNewerVersion((state) => scene.shell.setRequiredUpdate(state)));
  }
  refreshScene(scene);
  loadAsteroidArt(scene);
}

type Apply = (action: () => void, options?: { preserveInput?: boolean }) => void;
type RouteWarp = "to-flight" | "to-earth" | "from-title" | "to-title" | "local-travel";
type JumpThen = (
  action: () => boolean | void,
  prepare: (() => void) | undefined,
  continuing: boolean,
  routeWarp: RouteWarp,
) => void;
type LeaveFlight = (
  action: () => boolean | void,
  prepare: (() => void) | undefined,
  routeWarp: "to-flight" | "to-earth",
) => void;
type Transact = (succeeds: () => boolean) => void;
/** The jump under way: whether it blocks input, and what ends its arrival. */
interface JumpState {
  blockInput: boolean;
  disposeArrival: (() => void) | undefined;
}
/** The save a reset would act on, and the count of the reads asked for it. */
interface ResetState {
  request: number;
  source: CampaignSave | null;
}
interface MarkerWiring {
  apply: Apply;
  jumpAvailable: () => boolean;
  mapLabels: ReturnType<typeof mapScreenLabels>;
}
interface JumpWiring {
  apply: Apply;
  jump: JumpState;
  jumpAvailable: () => boolean;
  newer: boolean;
}
interface GalaxyMapWiring {
  apply: Apply;
  closeGalaxyMap: () => void;
  jumpAvailable: () => boolean;
  leaveFlight: LeaveFlight;
}

// The emergency return commits the story page while the source flight frame is still visible.
// Use the aboard field's full-canvas fit only after the jump covers that flight frame.
export function aboardZoom(scene: UiContext): number | null {
  return scene.holdingJumpSource ||
    aboardGalaxy(scene.model.state, scene.model.storyView?.page) === null
    ? null
    : (scene.aboardArt?.fieldZoom ?? 1);
}

export function openMarker(
  scene: UiContext,
  { apply, jumpAvailable, mapLabels }: MarkerWiring,
  marker: PennyMarker,
  origin: HTMLElement,
): void {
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
          const changed = quest ? quest.toggle() : scene.model.toggleMarkerPointTracking(marker);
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
}

export function applyAction(
  scene: UiContext,
  newer: boolean,
  action: () => void,
  { preserveInput = false } = {},
): void {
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
}

// A cheat acts on the real save like any other action: apply saves it.
export function cheatAction(scene: UiContext, apply: Apply, id: CheatId) {
  return {
    available: () => scene.model.cheatAvailable(id),
    id,
    label: CHEAT_COPY[id],
    ...(id === "addOre" || id === "addStardust"
      ? {}
      : { refusalReason: () => CONTENT.labels.actionUnavailable }),
    run: () => apply(() => scene.model.cheat(id)),
  };
}

export function canJump(scene: UiContext, newer: boolean): boolean {
  return (
    !scene.jumping &&
    scene.entryCurrent() &&
    requiredReady() &&
    !newer &&
    !scene.emergencyReturn.active
  );
}

// The source stays covered through the model transaction and the first usable destination draw.
export function jumpThrough(
  scene: UiContext,
  { apply, jump, jumpAvailable, newer }: JumpWiring,
  action: () => boolean | void,
  prepare: (() => void) | undefined,
  continuing: boolean,
  routeWarp: RouteWarp,
): void {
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
  jump.disposeArrival = () => {
    jump.blockInput = false;
    if (liveWarp) {
      setJumpView(scene, 1, 0);
    }
    cancelDraw?.();
  };
  jump.blockInput = liveWarp || continuing || title !== undefined || routeWarp === "to-flight";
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
    onArrival: () => {
      if (scene.load.isLoading()) {
        // The rest of the galaxy's art may load on after the warp opens.
        readSceneryArt(scene);
      }
    },
    onCover: () => coverShip(scene),
    onDone: () => {
      jump.disposeArrival?.();
      jump.disposeArrival = undefined;
      endJump(scene);
      if (scene.entryCurrent() && scene.model.galaxyMapOpen) {
        // A refused or cancelled switch leaves the map open. Restore its hidden actions.
        scene.galaxies.show(null);
        if (requiredReady()) {
          refreshScene(scene);
        }
      }
    },
    onPhase: (phase) => scene.feedbackSound.playWarp(phase),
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
    reducedMotion: scene.reducedMotion,
    source: jumpScene(scene, cinematic),
    ...(title ? { title } : {}),
  });
}

export function openGalaxies(scene: UiContext, apply: Apply): void {
  if (
    scene.jumping ||
    scene.controls.navigationCovered() ||
    !galaxiesAvailable(scene.model.inDanger)
  ) {
    return;
  }
  apply(() => scene.model.openGalaxyMap());
}

// Leaving the flight from the galaxy map closes the Paused card and the local map under it, so
// the jump plays over the flight.
export function leaveFlightThrough(
  scene: UiContext,
  jumpThen: JumpThen,
  action: () => boolean | void,
  prepare: (() => void) | undefined,
  routeWarp: "to-flight" | "to-earth",
): void {
  if (scene.model.galaxyMapShownInFlight) {
    scene.controls.closePause();
  }
  jumpThen(action, prepare, false, routeWarp);
}

// The galaxy map's back and Escape, and Stay, one step back: in flight the local map again, focus
// back on its Galaxies, or the flight when Go home opened it; at boarding the Welcome back page,
// whose page focuses its Next.
export function backFromGalaxyMap(scene: UiContext, apply: Apply): void {
  const { galaxyMapGoesHome, galaxyMapShownInFlight } = scene.model;
  apply(() => scene.model.closeGalaxyMap());
  if (galaxyMapGoesHome) {
    scene.controls.closePause();
  } else if (galaxyMapShownInFlight) {
    scene.controls.focusGalaxies();
  }
}

export function continueFromTitle(scene: UiContext, jumpThen: JumpThen): void {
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
}

export function startFromTitle(scene: UiContext, jumpThen: JumpThen): void {
  if (scene.model.screen === "start" && !scene.model.canContinue) {
    jumpThen(() => scene.model.start(), undefined, false, "from-title");
  }
}

export function authorizeGalaxyReset(
  scene: UiContext,
  reset: ResetState,
  canReset: () => boolean,
  open: boolean,
): void {
  const request = ++reset.request;
  reset.source = null;
  if (open && canReset()) {
    void saves.readCampaign().then((source) => {
      if (request === reset.request && canReset()) {
        reset.source = source;
        // The paused loop may already sleep, and a frame refreshes the action.
        scene.requestFrame?.();
      }
    });
  }
}

export function aboardResource(scene: UiContext) {
  const aboard = scene.model.aboard;
  if (!aboard) {
    return null;
  }
  const kind = scene.model.carrying || scene.model.towing ? "job" : "story";
  const questId = scene.model.aboardQuestId;
  const quest =
    questId && isFriendContext(questId)
      ? scene.model.quests.find(({ id }) => id === questId)?.line
      : scene.model.map?.quests.find((entry) => entry.kind === kind);
  if (!quest || !("text" in quest)) {
    return null;
  }
  return {
    kind: aboard.kind,
    ...(questId ? { questId } : {}),
    text: quest.description || quest.text,
    title: aboard.name,
  };
}

export function selectWeapon(
  scene: UiContext,
  apply: Apply,
  weapon: FlightState["weapon"],
): boolean {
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
}

export function backToTitle(scene: UiContext, jumpThen: JumpThen): void {
  if (scene.model.screen !== "start") {
    jumpThen(() => scene.model.backToTitle(), undefined, false, "to-title");
  }
}

export function travelTo(scene: UiContext, jumpThen: JumpThen, id: string): void {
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
}

export function transactAtStation(scene: UiContext, apply: Apply, succeeds: () => boolean): void {
  apply(() => {
    if (succeeds()) {
      scene.feedbackSound.playCue("transaction");
    }
  });
}

export function buyAtStation(scene: UiContext, transact: Transact, key: string): void {
  transact(() => {
    const project = projectId(key);
    return project
      ? scene.model.donate(project).kind === "paid"
      : scene.model.buy(item(key)).kind === "bought";
  });
}

/** Takes a Talk choice; one that gives ore sounds like the station's other transactions. */
export function chooseTalkAtStation(
  scene: UiContext,
  transact: Transact,
  panel: DialogueState,
  id: string,
): void {
  transact(() => {
    const flight = scene.model.state.flight;
    const ore = flight?.cargo ?? 0;
    scene.model.chooseStationTalk(panel, id);
    scene.station.refreshTalk();
    return (flight?.cargo ?? 0) < ore;
  });
}

export function stationServices(scene: UiContext) {
  return scene.model.stationServices;
}

// In flight Earth ends the flight with the jump home; at boarding it is the room at once.
export function galaxyMapEarth(scene: UiContext, apply: Apply, leaveFlight: LeaveFlight): void {
  if (scene.model.galaxyMapShownInFlight) {
    if (scene.quantum && !scene.jumping) {
      scene.galaxies.jump();
    }
    leaveFlight(() => scene.model.leaveCockpit(), undefined, "to-earth");
  } else {
    apply(() => scene.model.leaveCockpit());
  }
}

export function galaxyMapJump(
  scene: UiContext,
  { apply, closeGalaxyMap, jumpAvailable, leaveFlight }: GalaxyMapWiring,
): void {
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
}

export function transitionBlocksInput(scene: UiContext, jump: JumpState): boolean {
  return scene.emergencyReturn.active || jump.blockInput;
}

export function blockTransitionInput(blocked: () => boolean, event: Event): void {
  if (blocked()) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}

export function weaponRequirement(
  labels: Labels,
  weapon: NonNullable<ShopRow["requiresWeapon"]>,
): string {
  return fill(labels.requiresWeapon, { weapon: weaponName(labels, weapon) });
}

/** The keeper's brief for a job; Phantom has none for a rematch, which it never offers. */
function jobBrief(galaxy: GalaxyNumber, type: string): { readonly brief?: string } {
  const briefs: Readonly<Record<string, string>> = STATION_JOB_BRIEFS[galaxy];
  const brief = briefs[type];
  return brief === undefined ? {} : { brief };
}

export function stationJobs(scene: UiContext, labels: Labels) {
  const galaxy = scene.model.state.flight?.galaxy;
  return scene.model.jobBoard().map((job) => ({
    ...job,
    ...(galaxy && job.kind === "job" ? jobBrief(galaxy, job.type) : {}),
    rewardText: fill(labels.jobReward, { amount: job.reward }),
  }));
}

export function galaxyMapBackOpen(scene: UiContext): boolean {
  return (
    scene.galaxies.isVisible() &&
    !scene.controls.navigationCovered() &&
    (scene.model.galaxyMapShownInFlight || !scene.settingsOpen)
  );
}

export function applyFeedbackSettings(scene: UiContext, settings: FeedbackSettings): void {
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
}

interface PageWiring {
  blockReturnInput: (event: Event) => void;
  disposePartial: () => void;
  hide: () => void;
  stopPartial: (() => void) | undefined;
  unregisterReturn: () => void;
}

export function hideUi(scene: UiContext): void {
  pausedMapFrames.delete(scene);
  scene.feedbackSound.stopFlightSounds();
  // A hidden page draws no frames, so nothing would end a swell.
  scene.feedbackSound.playWarp("cancel");
  observeMusic(scene, true);
  const scan = scanViews.get(scene);
  if (scan) {
    scan.time = undefined;
    scan.view.renderEquip(true, scene.time.now);
    scan.view.renderCompletion(undefined);
    scan.view.renderAchievement(undefined);
  }
  scene.controls.reset();
  flushScene(scene);
}

/** Opens audio from the page's gestures, hides with the page, and retires the interface once. */
export function followPage(
  scene: UiContext,
  { blockReturnInput, disposePartial, hide, stopPartial, unregisterReturn }: PageWiring,
): void {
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
}

const item = (key: string): ShopItem => JSON.parse(key) as ShopItem;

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

/** Plays `model` in place of the current one, as a launch would: nothing in flight is kept. */
function replaceModel(model: GameModel, scene: UiContext): void {
  model.setDifficulty(scene.model.difficulty);
  scene.model = model;
  scene.held = undefined;
  scene.controls.setGains(null);
  scene.controls.reset();
  refreshScene(scene);
}

function galaxyResetAllowed(scene: UiContext): boolean {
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
export async function commitGalaxyReset(
  scene: UiContext,
  source: CampaignSave,
  current: () => boolean,
): Promise<((present: boolean) => void) | null> {
  const model = scene.model;
  const generation = requiredLoading.state.attempt;
  const authorized = () =>
    current() &&
    galaxyResetAllowed(scene) &&
    scene.model === model &&
    requiredLoading.state.attempt === generation;
  if (!authorized() || writingGalaxyResets.has(scene)) {
    return null;
  }
  writingGalaxyResets.add(scene);
  let committed = false;
  try {
    const next = openResetGalaxy(CONTENT, scene.entropy, SAVE_RESTORE, source.save);
    if (model.screen === "start") {
      // The new flight waits for Continue.
      next.backToTitle();
    }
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
        writingGalaxyResets.delete(scene);
      }
    };
  } finally {
    if (!committed) {
      writingGalaxyResets.delete(scene);
    }
  }
}
