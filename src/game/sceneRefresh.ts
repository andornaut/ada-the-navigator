// The scene's DOM interface, each frame: refreshing the controls, cards and screens, and saving.
// Functions over the scene's UiContext.
import { cssHex } from "@andornaut/game-kit/runtime/colour";
import { safeGameArea } from "@andornaut/game-kit/runtime/view/playView";
import { currentPageBackNavigation } from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import type { Scene } from "phaser";

import { lightGalaxy, QUEST_CONSTELLATION, TELEPORT_DISTANCE } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { HIT_SHAKE } from "../data/layout.ts";
import { type AboardBackground, galaxyCard, isAboard } from "../data/storybook.ts";
import { coarsePointer } from "../input/index.ts";
import { requiredLoading, requiredReady } from "../loading/index.ts";
import type { FlightAudio } from "../model/flight/index.ts";
import { type CompletionCue, GameModel } from "../model/game/index.ts";
import {
  chartsQuestId,
  fill,
  type FlightEvent,
  type FlightState,
  gainSnapshot,
  type ItemGain,
  itemGains,
  type PennyMarker,
  weaponName,
} from "../model/index.ts";
import { keepScreenOn } from "../pwa/index.ts";
import { saves } from "../saving/index.ts";
import type { ConversationLineView } from "../ui/conversation/index.ts";
import {
  aboardGalaxy,
  aboardLabel,
  BOSS_ROW_SELECTORS,
  BOX_OCCUPANT,
  boxOccupant,
  createCoveredPaint,
  createInteractionCard,
  createPennyMarkerLayer,
  createScanFeedbackView,
  fogColor,
  type MapField,
  markerFootprints,
  navigationEntry,
  type ShipView,
  stardustCount,
  storyPageView,
} from "../ui/index.ts";
import { SAFE_AREA, VIEW_HOST_ID } from "../ui/layout/index.ts";
import type { TitleScreenArt } from "../ui/start/index.ts";
import type { GameScene } from "./scene.ts";
import { paintSwatch } from "./sceneAssets.ts";
import { rescueHandoffLine } from "./sceneRescueHandoff.ts";
import { poiArtTops } from "./sceneTargetMarkers.ts";

export const scanViews = new WeakMap<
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

export const pennyLayers = new WeakMap<object, ReturnType<typeof createPennyMarkerLayer>>();
export const interactionCards = new WeakMap<object, ReturnType<typeof createInteractionCard>>();
// The title ship each aboard page draws: Engine 1's jets aboard, the jump home's Engine level
// on the jump-home page.
export const aboardShips = new WeakMap<
  object,
  Readonly<Record<AboardBackground, TitleScreenArt>>
>();

export const openCampaignRewinds = new WeakMap<UiContext, () => boolean>();
export const writingCampaignRewinds = new WeakSet<UiContext>();

export const pausedMapFrames = new WeakMap<
  UiContext,
  { flight: FlightState; model: GameModel; stardust: number; time: number }
>();

const shieldOreFlights = new WeakMap<object, FlightState | null>();

/** The scene state and methods this module's functions use. */
export type UiContext = Partial<Pick<GameScene, "fieldLight" | "requestFrame">> &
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
    | "pace"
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
    | "jumps"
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
    | "trailArt"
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

const coveredScenePaint = new WeakMap<
  object,
  {
    conversation: ReturnType<typeof createCoveredPaint<GameModel["conversation"]>>;
    markers: ReturnType<typeof createCoveredPaint<ReturnType<GameModel["targetMarkers"]>[number]>>;
  }
>();

export function visibleRescueHandoff(scene: UiContext) {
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
  const occupant = boxOccupant({
    line: showsLine,
    notice: showsNotice,
    saveStatus: scene.savingUnavailable,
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
            ? fill(CONTENT.labels.jobComplete, { amount: cue.amount })
            : CONTENT.labels.questComplete;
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
  const bossRow =
    scene.bossHud?.shown && markers.some((marker) => marker.trackedLabel !== undefined)
      ? markerFootprints(document, host, BOSS_ROW_SELECTORS)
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
      bossRow,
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
  // The warp voice replaces the teleport tone for a warp's own relocation.
  const kinds = scene.feedback
    .observe(TELEPORT_DISTANCE, scene.model.state, stepEvents, audio)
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
    paint: paint ? CONTENT.labels[paint] : "",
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
            label: fill(CONTENT.labels.chartsCount, { count: chartCount }),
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
    oreLabel: CONTENT.labels.ore,
    rechargeDelay: CONTENT.tuning.shieldRechargeDelay,
    recharging: scene.model.shieldRecharging,
    shield: state.flight?.shield ?? 0,
    shieldOreSpent: flight?.shieldOreSpent ?? 0,
    sinceDamage: state.flight?.sinceDamage ?? 0,
    stardust: state.economy.stardust,
    stardustLabel: fill(CONTENT.labels.stardustAmount, {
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
    scene.controls.setContext(useContext(use));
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
  scene.controls.setExitButton(exitOffered(start));
  const entry = pauseEntry(scene);
  if (!fromVisibleFrame || !reusePausedMap(scene, entry)) {
    scene.controls.setPause(pauseState(scene, entry, covered, start));
  }
  scene.controls.setAchievements(() => ({
    entries: scene.model.achievements,
    percent: scene.model.achievementUnlockedPercent,
  }));
  renderShell(scene, state, screen);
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
    state.dialogue !== null && !interactionPanel,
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
          earthFirst: scene.model.galaxyMapGoesHome,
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

/** What the Use disc shows: the same symbol and name as the in-world Use icon. */
export function useContext(use: GameModel["useView"] | undefined) {
  return use && { action: use.action, glyph: use.glyph, label: use.label };
}

export function exitOffered(start: boolean): boolean {
  return start && (currentPageBackNavigation(window)?.exitOffered ?? false);
}

export function pauseEntry(scene: UiContext): ReturnType<typeof navigationEntry> {
  const state = scene.model.state;
  return navigationEntry({
    background: document.hidden,
    dialogue: Boolean(state.dialogue),
    docked: Boolean(state.docked),
    flight: state.flight,
    jumping: scene.jumping,
    mandatoryStory: Boolean(scene.model.storyView),
    mapOpen: scene.model.galaxyMapOpen,
    mode: state.mode,
  });
}

export function pauseState(
  scene: UiContext,
  entry: ReturnType<typeof navigationEntry>,
  covered: boolean,
  start: boolean,
): Parameters<UiContext["controls"]["setPause"]>[0] {
  const state = scene.model.state;
  return {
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
  };
}

export function renderShell(
  scene: UiContext,
  state: GameModel["state"],
  screen: GameModel["screen"],
): void {
  const continuation: GameModel & { readonly canContinue?: boolean } = scene.model;
  scene.shell.render(
    state,
    screen,
    continuation.canContinue,
    continuation.textNoticeOpacity,
    continuation.noticeInlineText,
  );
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
