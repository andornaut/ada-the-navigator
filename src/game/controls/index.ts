import {
  admitsShortcutEvent,
  admitsShortcutTarget,
  TEXT_ENTRY_SELECTOR,
} from "@andornaut/game-kit/runtime/input/shortcutKeys";
import { refusalPose } from "@andornaut/game-kit/runtime/ui/refusal";
import { type FrameTurn, pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { hudRect } from "@andornaut/game-kit/runtime/view/playView";
import { canvasSize } from "@andornaut/game-kit/runtime/view/renderScale";
import { bindHeldKeys } from "@andornaut/game-kit/runtime/web/input/dom/heldKeys";
import {
  listenPagePresses,
  onPageControl,
  type PagePointerEvent,
} from "@andornaut/game-kit/runtime/web/input/dom/pagePresses";
import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import type { GameObjects, Scene } from "phaser";

import { RASTER_SCALE_EVENT } from "../../art/index.ts";
import { BUILD_LABEL } from "../../buildLabel.ts";
import { CONTENT } from "../../data/content.ts";
import type { Labels } from "../../data/labels.ts";
import { RESOURCE_DESCRIPTIONS } from "../../data/resourceDescriptions.ts";
import type { Weapon } from "../../data/types.ts";
import {
  coarsePointer,
  type ControlSample,
  ControlState,
  DESKTOP_SHORTCUT_KEYS,
  DesktopControlState,
  type DesktopFrame,
  isMenuExitKey,
  touchControlsActive,
  useDiscShown,
} from "../../input/index.ts";
import type { RequiredReady } from "../../loading/index.ts";
import type { ContextQuestDetails, ItemGain, UseOffer } from "../../model/index.ts";
import type { UpdateOffer } from "../../pwa/index.ts";
import {
  type AchievementEntry,
  type AchievementsLabels,
  createAchievementsCard,
} from "../../ui/achievements/index.ts";
import {
  createAdaActionRoot,
  currentView,
  inCurrentView,
  invalidatePressScope,
  subscribePressScope,
} from "../../ui/actions/index.ts";
import { type CheatLabels, createCheats } from "../../ui/cheats/index.ts";
import {
  createItemNotices,
  type NoticePlaces,
  type PaintSwatch,
} from "../../ui/flightFeedback/index.ts";
import {
  activateNavigation,
  type BackLayer,
  type CheatAction,
  consumeContextQuestUse,
  createBackStack,
  createHudNavigationButton,
  createNavigationButton,
  createStatusPill,
  createUpdateCard,
  createUseDisc,
  createViewScaleBridge,
  createWeaponSelector,
  type DeviceStorage,
  holdModalStack,
  type MarkerDetailUse,
  pillCount,
  type PlayLayout,
  pressBack,
  REFUSAL_CUE,
  registerForegroundSurface,
  registerGameEscape,
  type StatusView,
  STICK_DEPTHS,
  stickViews,
  type UpdateCardOptions,
  upgradeableItemDetail,
  type WeaponChoice,
  type WeaponLabels,
} from "../../ui/index.ts";
import {
  HUD_AREA,
  HUD_BUTTON,
  HUD_ROW,
  hudButtonTarget,
  shieldIconCentre,
  STATUS_PILL,
  statusCargoInset,
  statusPillWidth,
  stickTargets,
  units,
  useDiscLayout,
  usePressed,
  VIEW_HOST_ID,
} from "../../ui/layout/index.ts";
import {
  createPauseCards,
  type PauseLabels,
  type PauseOptions,
  type PauseState,
} from "../../ui/pause/index.ts";
import { createResourceCard } from "../../ui/resource/index.ts";
import {
  createSettings,
  EXIT_SHOWN_ATTRIBUTE,
  type FeedbackSettings,
  type SettingsLabels,
  type SettingsOptions,
} from "../../ui/settings/index.ts";
import { createWeaponDetailCard } from "../../ui/weaponDetail/index.ts";
import { fitCanvasCamera, sceneFit } from "../camera/index.ts";
import {
  createSpeedLine,
  createTouchChrome,
  rasterTouchChrome,
  showSpeedLine,
  showTouchChrome,
} from "../chrome/index.ts";
import { bindDesktopInput } from "./desktopDom.ts";
import { pauseWhenShown } from "./pauseViews.ts";

interface ControlsOptions {
  readonly frameTurn: () => FrameTurn;
  /** The clock press, notice and feedback timing read, in milliseconds. */
  readonly now: () => number;
  /** Where the device settings are read and written. */
  readonly storage: DeviceStorage;
  readonly requiredReady?: RequiredReady;
  readonly subscribeRequired?: (invalidate: () => void) => () => void;
  readonly contextQuestDetails?: () => ContextQuestDetails | null;
  readonly aboardResource?: () => {
    readonly questId?: string;
    readonly title: string;
    readonly text: string;
    readonly kind: "carrying" | "towing";
  } | null;
  readonly achievements: AchievementsLabels;
  readonly cheats: {
    readonly labels: CheatLabels;
    readonly onOpenChange?: (open: boolean) => void;
    readonly rows: readonly CheatAction[];
  };
  // The start screen's Exit where the game offers to leave (the page Back owner's exitOffered),
  // or undefined where it does not, which makes no Exit at all.
  readonly exit?: { readonly label: string; readonly onExit: () => void } | undefined;
  readonly onStartBack?: () => void;
  readonly fpsCounter: SettingsOptions["fpsCounter"];
  readonly install?: SettingsOptions["install"];
  readonly labels: SettingsLabels;
  readonly onDifficultyChange?: SettingsOptions["onDifficultyChange"];
  readonly onFeedbackChange?: (settings: FeedbackSettings) => void;
  readonly onPauseChange?: (paused: boolean) => void;
  readonly pause: {
    readonly buttonLabel: string;
    readonly menuLabel?: string;
    readonly labels: Omit<PauseLabels, "achievements" | "cheats" | "menuTitle">;
    readonly paint?: PauseOptions["paint"];
    readonly shipFrame?: (heading: number) => string | undefined;
    readonly onBackToTitle: () => void;
    /** Return to Earth, which the Map offers. */
    readonly onGalaxies: () => void;
    readonly onGalaxiesRefused?: () => void;
    readonly onTravel: (destination: string) => void;
    readonly onTravelRefused?: (destination: string) => void;
    readonly questTracking?: PauseOptions["questTracking"];
    readonly mapTracking?: PauseOptions["mapTracking"];
  };
  // The scene's SVG raster scale when the controls are made; the scene emits
  // RASTER_SCALE_EVENT with each new one, and the touch chrome paints again at it.
  readonly rasterScale: number;
  // The in-session update offer, on any screen; its card pauses play while it shows.
  readonly update?: Omit<UpdateCardOptions, "onOpenChange"> & { readonly offer: UpdateOffer };
  // Returns whether the switch was refused.
  readonly onWeaponSelect: (weapon: Weapon) => boolean;
  // Player copy for the item notices (src/ui/flightFeedback/itemNotice.ts).
  readonly noticeLabels: Labels;
  // Each paint scheme's shop swatch, the paint notice's icon.
  readonly paintSwatch?: PaintSwatch;
  readonly shieldLabel: string;
  readonly weaponLabels: WeaponLabels;
}

/** What Use does here, the symbol the Use disc draws and its accessible name. */
interface UseContext {
  readonly action: UseOffer;
  readonly glyph: UseOffer;
  readonly label: string;
}

export interface Controls {
  closeSettings(): void;
  // Closes the Paused card and the local map, resuming the flight.
  closePause(): void;
  // Focuses the local map's Galaxies, as the galaxy map over it closes.
  focusGalaxies(): void;
  // Opens the Achievements card.
  openAchievements(): void;
  // Adds a card that back and Escape close while it is open, innermost so far.
  registerBack(layer: BackLayer): () => void;
  dispose(): void;
  openSettings(): void;
  openContextQuests(context: ContextQuestDetails): boolean;
  openGalaxyQuest(id: string, restore: () => void): boolean;
  canOpenGalaxyQuest(): boolean;
  openMarkerDetails(
    details: {
      readonly title: string;
      readonly description: string;
      readonly quests?: () => ContextQuestDetails | null;
      readonly tracking: {
        readonly label: () => string | null;
        readonly toggle: () => boolean;
        readonly trackedFace: () => string | null;
      };
    },
    origin: HTMLElement,
    use?: MarkerDetailUse,
  ): void;
  /** The DOM layer that holds the controls and modal cards. */
  readonly overlay: HTMLElement;
  // The play layout in effect: the logical view and its safe insets.
  layout(): PlayLayout;
  // Whether Reduced motion is on, for the refusal cue.
  reducedMotion(): boolean;
  reset(): void;
  sample(frame?: DesktopFrame): ControlSample;
  // The Achievements card's entries.
  /** The Achievements card's entries and unlocked percent, read as it opens and while open. */
  setAchievements(
    read: () => { readonly entries: readonly AchievementEntry[]; readonly percent: number },
  ): void;
  // What Use does here and its name, or undefined with nothing in reach.
  setContext(context: UseContext | undefined): void;
  // Plays the refusal cue on the Use disc; a repeat while it plays restarts it.
  refuseUse(): void;
  // Presses Use, as the Use disc and keys do: the next frame runs the shown Use action.
  requestUse(): void;
  setEnabled(enabled: boolean): void;
  // Shows the start screen's Exit where the game offers to leave.
  setExitButton(shown: boolean): void;
  setPause(state: PauseState): void;
  localMapOpen(): boolean;
  // Pauses play and opens the local map.
  openLocalMap(): void;
  navigationCovered(): boolean;
  // The status pill's shield and Stardust count.
  resetShieldOreSpent(total?: number): void;
  setStatus(view: StatusView): void;
  // Queues item notices for gains; null clears them, as on leaving flight.
  setGains(gains: readonly ItemGain[] | null): void;
  setWeapons(weapons: readonly WeaponChoice[]): void;
}

// The controls Tab can reach, as the foreground router reads them.
const FOCUSABLE = `a[href], button, ${TEXT_ENTRY_SELECTOR}, summary, [tabindex]`;

function requireCanvasParent(canvas: HTMLCanvasElement): HTMLElement {
  const parent = canvas.parentElement;
  if (!parent) {
    throw new Error("Controls require a mounted game canvas");
  }
  return parent;
}

export function createControls(scene: Scene, options: ControlsOptions): Controls {
  const { now } = options;
  const canvas = scene.game.canvas;
  const parent = requireCanvasParent(canvas);
  const host = parent.closest<HTMLElement>(`#${VIEW_HOST_ID}`);
  const view = createViewScaleBridge(host ?? parent, scene.scale.displaySize);
  const previousPosition = parent.style.position;
  const ownsPosition = getComputedStyle(parent).position === "static";
  if (ownsPosition) {
    parent.style.position = "relative";
  }
  const previousTouchAction = canvas.style.touchAction;
  canvas.style.touchAction = "none";
  // The touch layout's keyboard, once required loading is ready. Space requests Use only while the
  // touch layout plays: the desktop layout fires with it.
  const state = new ControlState(undefined, {
    accepts: () => requiredReady(),
    spaceUse: () => !desktopBinding.active() && coarsePointer(window),
  });
  const requiredReady = () => options.requiredReady?.() ?? true;
  const acceptsDesktop = () =>
    requiredReady() &&
    state.accepts() &&
    !document.hidden &&
    canvas.closest("[hidden], [inert]") === null &&
    currentView(settings.root) === settings.root;
  const desktop = new DesktopControlState(acceptsDesktop);
  let enabled = true;
  // Whether the current gameplay view permits the Paused card (PauseState.place).
  let pausable = false;
  let disposed = false;
  let context: UseContext | undefined;
  // Whether the shared dispatcher holds a press on the Use disc.
  let useHeld = false;
  // When the Use disc's latest refusal cue started, if one has played.
  let useRefused: number | undefined;
  let useShown = false;
  let visibility = { aim: true, move: true };
  let reducedMotion = false;
  // Shows the Use disc's faces again when the reduced-motion setting changes; set once it mounts.
  let refreshDiscMotion = () => {};
  let returnToPause: "achievements" | "cheats" | "settings" | undefined;
  let menuContext: "start" | "nonplay" = "nonplay";
  let pressedStoryButton: HTMLElement | undefined;
  const navigationPresentation: {
    showPress?: (element: HTMLElement | null) => void;
  } = {};
  const created: { actions?: ActionRoot } = {};
  const settings = createSettings(parent, {
    // The controls root's action root exists before any control on it binds.
    actions: (root) =>
      (created.actions = createAdaActionRoot(
        {
          allowNonPrimaryTouch: true,
          pointerRelease: {
            onPressChange: (element) => {
              useHeld = element === useButton;
              settings.setPressed(element);
              weapons.setPressed(element);
              navigationPresentation.showPress?.(element);
              pressedStoryButton?.removeAttribute("data-story-pressed");
              pressedStoryButton =
                element &&
                element.getAttribute("data-ui-press-feedback") !== "owned" &&
                (element.classList.contains("ada-story-button") ||
                  element.classList.contains("ada-story-skip"))
                  ? element
                  : undefined;
              pressedStoryButton?.setAttribute("data-story-pressed", "");
            },
            pointerTarget: document,
            resolvePointer: (event) => resolveUsePointer(event),
          },
          required: {
            ready: requiredReady,
            subscribe: options.subscribeRequired ?? (() => () => {}),
          },
        },
        root,
      )),
    build: BUILD_LABEL,
    fpsCounter: options.fpsCounter,
    graphicsContext: () => {
      const renderer = scene.game.renderer;
      return renderer && ("gl" in renderer ? renderer.gl : renderer.gameContext);
    },
    install: options.install,
    labels: options.labels,
    onDifficultyChange: options.onDifficultyChange,
    onFeedbackChange(value) {
      if (reducedMotion !== value.reducedMotion) {
        reducedMotion = value.reducedMotion;
        refreshDiscMotion();
      }
      options.onFeedbackChange?.(value);
    },
    onOpenChange(open) {
      if (!open && returnToPause === "settings") {
        returnToPause = undefined;
        pause.restorePaused("settings");
      }
      syncModal();
    },
    onVisibilityChange(value) {
      visibility = value;
    },
    storage: options.storage,
  });
  const { actions } = created;
  if (!actions) {
    throw new Error("Settings did not create the controls action root");
  }
  // The Kit modal stack every card over the overlay opens on: pause and dim follow it.
  const modals = holdModalStack(settings.root);
  const use = createUseDisc(settings.root, settings.useHost, {
    available: () => state.accepts() && context !== undefined && useShown,
    beforeClick: (event, button) => event.detail === 0 || resolveUsePointer(event) === button,
    current: () => !disposed,
    name: CONTENT.labels.use,
    reducedMotion: () => reducedMotion,
    run: () => state.requestUse(),
  });
  const useButton = use.button;
  // The router gives a page-layer key to the visible surface registered last, so the app surface
  // registers before the views inside it (the local map) and they outrank it while shown.
  const foregroundRoot = settings.root;
  const appRoot = foregroundRoot.closest<HTMLElement>("#app") ?? foregroundRoot;
  // The app's focus order is its DOM order, except that the HUD reads as it shows: the top row
  // (pause, the status pill and the weapons), the conversation box below it, the shield pill at
  // the bottom, then the edge markers. The conversation box and the markers mount outside the
  // overlay, so their DOM places differ. Tab and the arrow keys both step through it.
  const hudRank = (element: HTMLElement) =>
    element.closest(".ada-conversation")
      ? 1
      : status.shield.contains(element)
        ? 2
        : element.closest(".ada-penny-markers")
          ? 3
          : 0;
  const appFocusOrder = () =>
    [...appRoot.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .map((element, index) => ({ element, index, rank: hudRank(element) }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map(({ element }) => element);
  const leaveForeground = registerForegroundSurface({
    escape: "pass-through",
    guard: actions.guard,
    // Tab always steps the app's focus order, which includes the conversation box outside the
    // overlay; other keys stay with play while it accepts input outside the overlay.
    preserveKey: (event) =>
      state.accepts() &&
      event.key !== "Escape" &&
      event.key !== "Tab" &&
      !(event.target instanceof Node && foregroundRoot.contains(event.target)),
    ready: requiredReady,
    root: appRoot,
    tabTargets: appFocusOrder,
    targets: appFocusOrder,
  });
  const cheats = createCheats(settings.root, {
    ...options.cheats,
    onOpenChange(open) {
      options.cheats.onOpenChange?.(open);
      if (!open && returnToPause === "cheats") {
        returnToPause = undefined;
        pause.restorePaused("cheats");
      }
      syncModal();
    },
    reducedMotion: () => reducedMotion,
  });
  const pauseCards = createPauseCards(settings.root, {
    labels: {
      ...options.pause.labels,
      achievements: options.achievements.title,
      cheats: options.cheats.labels.title,
      menuTitle: options.pause.menuLabel ?? "Menu",
    },
    onAchievements: () => {
      returnToPause = "achievements";
      syncAchievements();
      achievements.open({
        intent: "back",
        label: options.pause.labels.mapScreen.questBack ?? options.pause.labels.close,
      });
    },
    onBackToTitle: () => options.pause.onBackToTitle(),
    onCheats: () => {
      returnToPause = "cheats";
      cheats.open();
    },
    onGalaxies: () => options.pause.onGalaxies(),
    onGalaxiesRefused: () => options.pause.onGalaxiesRefused?.(),
    onOpenChange: () => syncModal(),
    onSettings: () => {
      returnToPause = "settings";
      settings.open();
    },
    onTravel: (destination) => options.pause.onTravel(destination),
    onTravelRefused: (destination) => options.pause.onTravelRefused?.(destination),
    ...(options.pause.paint ? { paint: options.pause.paint } : {}),
    ...(options.pause.questTracking ? { questTracking: options.pause.questTracking } : {}),
    ...(options.pause.mapTracking ? { mapTracking: options.pause.mapTracking } : {}),
    reducedMotion: () => reducedMotion,
    shipFrame: (heading) => options.pause.shipFrame?.(heading),
  });
  const pause = pauseWhenShown(pauseCards);
  const achievements = createAchievementsCard(settings.root, {
    labels: options.achievements,
    onOpenChange: (open) => {
      if (!open && returnToPause === "achievements") {
        returnToPause = undefined;
        pause.restorePaused("achievements");
      }
      syncModal();
    },
  });
  // A closed card lists nothing, so its entries are read as it opens and while it is open.
  let readAchievements:
    (() => { readonly entries: readonly AchievementEntry[]; readonly percent: number }) | undefined;
  const syncAchievements = () => {
    const read = readAchievements?.();
    if (read) {
      achievements.setEntries(read.entries, read.percent);
    }
  };
  settings.root.classList.add("ada-no-settings-button");
  const openNavigation = () =>
    activateNavigation(
      {
        mapOpen: pause.mapOpen(),
        menu: (origin) => pause.openMenu(origin),
        pausable,
        pause: () => pause.open(),
      },
      pauseButton,
    );
  const navigation = createNavigationButton(
    settings.root,
    {
      labels: {
        menu: options.pause.menuLabel ?? "Menu",
        pause: options.pause.buttonLabel,
      },
      reducedMotion: () => reducedMotion,
    },
    openNavigation,
  );
  const pauseButton = navigation.button;
  // Mount the optional Start Exit immediately after Menu to keep the tab order.
  const exit = options.exit
    ? createHudNavigationButton(
        settings.root,
        {
          current: (button) => !disposed && inCurrentView(settings.root, button),
          labels: { exit: options.exit.label },
          mode: "exit",
          reducedMotion: () => reducedMotion,
        },
        () => options.exit?.onExit(),
      )
    : undefined;
  const exitButton = exit?.button;
  refreshDiscMotion = () => {
    use.refreshMotion();
    navigation.refreshMotion();
    exit?.refreshMotion();
  };
  navigationPresentation.showPress = (element) => {
    navigation.setPressed(element === pauseButton);
    exit?.setPressed(element === exitButton);
  };
  const navigationCovered = (): boolean =>
    Boolean(returnToPause) ||
    pause.menuOpen() ||
    settings.isOpen() ||
    cheats.isOpen() ||
    achievements.isOpen() ||
    resource.isOpen() ||
    weaponDetail.isOpen() ||
    (update?.isOpen() ?? false);
  // A card that pauses play is open on the modal stack, or the Paused card's views show, its map
  // page included.
  const modalOpen = (): boolean => modals.pausesPlay() || pause.isOpen();
  const syncNavigationEntry = () => {
    navigation.setMode(pausable && !pause.mapOpen() ? "pause" : "menu");
    if (pauseButton.hidden) {
      pauseButton.hidden = false;
    }
    const covered = modalOpen();
    pauseButton.inert = covered || !inCurrentView(settings.root, pauseButton);
    if (exitButton) {
      exitButton.inert = covered;
    }
  };
  function syncModal(): void {
    const open = modalOpen();
    syncNavigationEntry();
    desktop.reset();
    settings.root.classList.toggle("ada-modal-open", open);
    if (open) {
      state.openModal();
    } else {
      state.closeModal();
    }
    weapons.setEnabled(enabled && !open);
    status.setShown(enabled && !pause.mapOpen());
    options.onPauseChange?.(open);
  }
  const openContextQuests = (details: ContextQuestDetails) =>
    !disposed &&
    requiredReady() &&
    !document.hidden &&
    state.accepts() &&
    !modalOpen() &&
    pause.openContextQuests(details);
  const weaponDetail = createWeaponDetailCard(settings.root, {
    closeLabel: options.pause.labels.close,
    onOpenChange: () => syncModal(),
  });
  const resource = createResourceCard(settings.root, {
    closeLabel: options.pause.labels.close,
    onOpenChange: () => syncModal(),
  });
  const status = createStatusPill(settings.root, {
    onResource: (kind, origin) => {
      if (!state.accepts()) {
        return;
      }
      if (kind === "charts") {
        if (statusView?.charts) {
          pause.openQuest(statusView.charts.questId, "flight");
        }
        return;
      }
      // The resource button holds its own icon.
      const iconSource = origin.querySelector<HTMLElement>(
        kind === "aboard"
          ? ".ada-status-aboard"
          : kind === "ore"
            ? ".ada-status-ore"
            : ".ada-status-stardust",
      );
      const icon = iconSource?.cloneNode(true) as HTMLElement | undefined;
      if (icon) {
        for (const attribute of ["role", "aria-label"]) {
          icon.removeAttribute(attribute);
        }
        icon.setAttribute("aria-hidden", "true");
        icon.hidden = false;
      }
      if (kind === "aboard") {
        const details = options.aboardResource?.();
        if (!details) {
          return;
        }
        if (details.questId) {
          pause.openQuest(details.questId, "flight");
          return;
        }
        if (icon) {
          icon.dataset.kind = details.kind;
        }
        resource.open(details.title, details.text, origin, {
          ...(icon ? { icon } : {}),
        });
      } else {
        resource.open(CONTENT.labels[kind], RESOURCE_DESCRIPTIONS[kind], origin, {
          ...(icon ? { icon } : {}),
          ...(statusView ? { count: statusView[kind] } : {}),
        });
      }
    },
    onShield: (origin) => {
      if (!state.accepts() || !statusView) {
        return;
      }
      weaponDetail.open(
        upgradeableItemDetail({ id: "shield", kind: "equipment" }, statusView.level, {
          shieldHealth: statusView,
        }),
        origin,
      );
    },
    reducedMotion: () => reducedMotion,
    shieldLabel: options.shieldLabel,
    shieldLevelLabel: CONTENT.labels.shopLevel,
  });
  // After the status pill in the overlay, so Tab crosses the HUD's top row as it shows: pause,
  // the pill, then the weapons; the shield pill at the bottom follows them.
  const weapons = createWeaponSelector(settings.root, {
    labels: { ...options.weaponLabels, level: CONTENT.labels.shopLevel },
    onHold: (choice, origin) => {
      if (!state.accepts()) {
        return;
      }
      weaponDetail.open(
        upgradeableItemDetail({ id: choice.id, kind: "weapon" }, choice.level, {
          ammo: choice.ammo,
        }),
        origin,
      );
    },
    onSelect: (weapon) => state.accepts() && options.onWeaponSelect(weapon),
    reducedMotion: () => reducedMotion,
  });
  settings.root.append(status.shield);
  // The chip draws under the HUD controls: it goes first among them.
  const notices = createItemNotices(settings.root, {
    labels: options.noticeLabels,
    ...(options.paintSwatch ? { paintSwatch: options.paintSwatch } : {}),
    onArrive: (target) => {
      if (reducedMotion) {
        return;
      }
      if (target.kind === "cargo") {
        status.bumpCargo();
      } else if (target.kind === "weapon") {
        weapons.bump(target.weapon);
      } else if (target.kind === "shield") {
        status.bumpShield();
      }
    },
    reducedMotion: () => reducedMotion,
  });
  let weaponIds: readonly Weapon[] = [];
  let statusView: StatusView | undefined;
  let creatingUpdate = true;
  const update = options.update
    ? createUpdateCard(
        settings.root,
        host ?? settings.root,
        {
          loading: options.update.loading,
          onOpenChange() {
            // An already-visible offer opens during construction, before the scene owns Controls;
            // the modal stack's subscription follows every later change.
            if (creatingUpdate) {
              queueMicrotask(() => {
                if (!disposed && update?.isOpen()) {
                  syncModal();
                }
              });
            }
          },
          restore: options.update.restore,
          save: options.update.save,
          text: options.update.text,
        },
        options.update.offer,
      )
    : undefined;
  creatingUpdate = false;
  let followModals = false;
  const leaveModals = modals.stack.subscribe(() => {
    if (followModals) {
      syncModal();
    }
  });
  followModals = true;
  const stick = (kind: "aim" | "move") => ({
    knob: createTouchChrome(scene, options.rasterScale, "knob")?.setDepth(STICK_DEPTHS.knob),
    line: createSpeedLine(scene, options.rasterScale).setDepth(STICK_DEPTHS.line),
    ring: createTouchChrome(scene, options.rasterScale, kind)?.setDepth(STICK_DEPTHS.ring),
  });
  const sticks = { aim: stick("aim"), move: stick("move") };
  const stickParts = [sticks.move, sticks.aim]
    .flatMap(({ knob, line, ring }) => [ring, line, knob])
    .filter((part) => part !== undefined);
  for (const part of stickParts) {
    part.setScrollFactor(0).setVisible(false);
  }
  scene.cameras.main.ignore(stickParts);
  const stickSet = new Set<GameObjects.GameObject>(stickParts);
  // The sticks draw over the whole canvas, in logical px.
  const camera = scene.cameras.add();
  fitCanvasCamera(scene, camera);
  // The play area's view scale (src/ui/layout/core/viewScale.ts): the DOM UI's logical px, the safe
  // insets and the nine-slice edges, from the canvas's display size.
  let layout = view.update();
  // Keep each joystick's pointer target over its drawn rest ring, in logical canvas px.
  let placedTargets = "";
  let useLayout = useDiscLayout(canvasSize(sceneFit(scene)), layout.insets);
  const placeTargets = (): void => {
    const size = canvasSize(sceneFit(scene));
    const placement = JSON.stringify([size.width, size.height, layout.insets]);
    if (placement === placedTargets) {
      return;
    }
    placedTargets = placement;
    const targets = stickTargets(size, layout.insets);
    settings.joystickTargets.forEach((target, index) => {
      const rect = targets[index === 0 ? "move" : "aim"];
      target.style.left = units(rect.x);
      target.style.top = units(rect.y);
    });
    useLayout = useDiscLayout(size, layout.insets);
    useButton.style.left = units(useLayout.frame.x);
    useButton.style.top = units(useLayout.frame.y);
  };
  const fitControls = (): void => {
    camera.ignore(scene.children.list.filter((object) => !stickSet.has(object)));
    layout = view.update();
    placeTargets();
  };
  scene.events.on("prerender", fitControls);
  // Phaser's Scale.Events.RESIZE: the canvas refit applies the view properties at once, so the DOM
  // UI never draws at the old scale over the new view while the render loop waits or is stopped.
  scene.scale.on("resize", fitControls);
  fitControls();
  const raster = (scale: number): void => rasterTouchChrome(scene, scale);
  scene.events.on(RASTER_SCALE_EVENT, raster);
  const point = (event: Pick<PagePointerEvent, "clientX" | "clientY">) => {
    fitControls();
    return pageToGame(
      options.frameTurn(),
      canvas.getBoundingClientRect(),
      canvasSize(sceneFit(scene)),
      { x: event.clientX, y: event.clientY },
    );
  };
  const joystickTarget = (target: EventTarget | null) => {
    const found = target instanceof Element ? target.closest("[data-control]") : null;
    return found && settings.root.contains(found) ? found : null;
  };
  const resolveUsePointer = (
    event: Pick<PointerEvent, "clientX" | "clientY" | "target">,
  ): HTMLElement | null | undefined => {
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (target === null) {
      return null;
    }
    const capturedUse = event.target instanceof Node && useButton.contains(event.target);
    const native = useButton.contains(target);
    const surface = target === canvas || target === parent || joystickTarget(target) !== null;
    if (!native && (!surface || onPageControl(target))) {
      return capturedUse ? null : undefined;
    }
    if (useShown && state.accepts() && usePressed(useLayout, point(event))) {
      return useButton;
    }
    return native || capturedUse ? null : undefined;
  };
  const desktopBinding = bindDesktopInput(
    {
      accepts: acceptsDesktop,
      acceptsPointer: (event) => event.button === 2 || resolveUsePointer(event) !== useButton,
      onModeChange: () => state.reset(),
      onUse: () => state.requestUse(),
      point,
      surface: canvas,
    },
    desktop,
  );
  const stopDesktopScope = subscribePressScope(() => desktop.reset(), settings.root);
  actions.assertBound(useButton);
  // Where the item notice's chip and destinations sit now, in HUD rect px.
  const noticePlaces = (): NoticePlaces => {
    const view = canvasSize(sceneFit(scene));
    const hud = hudRect(HUD_AREA, layout.insets, view);
    const left = pauseButton.hidden ? STATUS_PILL.xAlone : STATUS_PILL.x;
    const ore = statusView?.ore ?? 0;
    const aboard = statusView?.aboard?.kind ?? null;
    // The pill's width as it draws now, from the counts it shows.
    const width = statusPillWidth(
      {
        ...(statusView?.charts ? { charts: `×${statusView.charts.count}` } : {}),
        ore: pillCount(ore),
        stardust: pillCount(statusView?.stardust ?? 0),
      },
      aboard,
    );
    const count = weaponIds.length;
    const target = (index: number) => hud.width + hudButtonTarget(count - 1 - index).x;
    return {
      cargo: aboard ? left + width - statusCargoInset(aboard) : null,
      leftmostTarget: count > 0 ? target(0) : null,
      pill: { left, width },
      right: hud.width,
      row: HUD_ROW.centre,
      shield: shieldIconCentre(layout.insets, view, statusView?.level ?? 1),
      weapons: new Map(
        weaponIds.map((id, index) => [id, target(index) + HUD_BUTTON.target / 2] as const),
      ),
    };
  };
  const release = (pointerId: number) => state.release(pointerId);
  const stopPointers = listenPagePresses(
    (event) =>
      state.accepts() &&
      resolveUsePointer(event) !== useButton &&
      (event.pointerType === "touch" || joystickTarget(event.target) !== null) &&
      !onPageControl(event.target) &&
      (event.target === canvas || event.target === parent || joystickTarget(event.target) !== null),
    {
      cancel: ({ pointerId }) => release(pointerId),
      down: ({ pointerId }, event) => {
        const at = point(event);
        state.down(at.x < canvasSize(sceneFit(scene)).width / 2 ? "move" : "aim", pointerId, at);
      },
      move: ({ pointerId }, event) => {
        state.move(pointerId, point(event));
      },
      up: ({ pointerId }) => release(pointerId),
    },
    window,
  );
  // Back and Escape close the innermost open card, innermost registered last; other cards join
  // through registerBack. The Kit's Back routing asks the update offer first (interceptPageBack):
  // while it shows or switches, no Back reaches this stack.
  const backStack = createBackStack();
  const leaveBack = [
    backStack.register({ back: resource.close, isOpen: resource.isOpen }),
    backStack.register({ back: weaponDetail.close, isOpen: weaponDetail.isOpen }),
    backStack.register({
      back: () => pause.close(),
      isOpen: () => pause.isOpen() && !pause.mapOpen() && !pause.shipOpen(),
    }),
    backStack.register({ back: () => pause.closeMap(), isOpen: () => pause.mapOpen() }),
    backStack.register({ back: () => pause.closeShip(), isOpen: () => pause.shipOpen() }),
    backStack.register({ back: () => cheats.close(), isOpen: () => cheats.isOpen() }),
    backStack.register({ back: () => achievements.close(), isOpen: () => achievements.isOpen() }),
    backStack.register({
      back: () => settings.close(),
      isOpen: () => settings.isOpen() && !settings.stepsOpen(),
    }),
    backStack.register({ back: () => settings.closeSteps(), isOpen: () => settings.stepsOpen() }),
  ];
  // Platform Back closes one layer before offering the current screen's action, once required
  // resources are ready. A Back the update offer takes (interceptPageBack) never arrives here.
  const onBack = () => {
    if (!requiredReady()) {
      return;
    }
    const onBareScreen =
      menuContext === "start" ? (options.onStartBack ?? openNavigation) : openNavigation;
    pressBack(backStack, true, onBareScreen);
  };
  const reset = () => {
    invalidatePressScope(settings.root);
    state.reset();
    desktop.reset();
  };
  const gameEscape = () => {
    if (
      disposed ||
      !foregroundRoot.isConnected ||
      foregroundRoot.closest("[hidden], [inert]") ||
      !requiredReady() ||
      document.hidden
    ) {
      return undefined;
    }
    return () => {
      if (!backStack.back()) {
        openNavigation();
      }
    };
  };
  const leaveEscape = registerGameEscape(document, gameEscape);
  const keyDown = (event: KeyboardEvent) => {
    if (!admitsShortcutEvent(DESKTOP_SHORTCUT_KEYS, event) || !requiredReady()) {
      return;
    }
    // Q exits from the bare start screen, wherever Exit shows, unless text entry has the key (the
    // Kit's default TEXT_ENTRY_RULES).
    if (
      isMenuExitKey(event) &&
      menuContext === "start" &&
      !backStack.anyOpen() &&
      admitsShortcutTarget({}, event) &&
      exit?.activate()
    ) {
      event.preventDefault();
    }
  };
  window.addEventListener(PAGE_BACK_EVENT, onBack);
  window.addEventListener("keydown", keyDown);
  // The touch layout's held keys; blur, a hidden page and disposal end every press.
  const stopKeys = bindHeldKeys({ view: window }, { ...state.keys, clear: reset });
  const draw = () => {
    cheats.refresh();
    const flightShown = enabled && !pause.mapOpen();
    const touch =
      !desktopBinding.active() &&
      (touchControlsActive(window, flightShown, false) ||
        (flightShown && desktopBinding.touchActive()));
    syncNavigationEntry();
    // Modal covers affect input eligibility, not the underlying scene paint.
    status.setShown(enabled && !pause.mapOpen());
    notices.update(now(), flightShown, noticePlaces());
    weapons.setShown(flightShown);
    weapons.updateFeedback(now(), flightShown);
    for (const target of settings.joystickTargets) {
      if (target.hidden === touch) {
        target.hidden = !touch;
      }
      target.inert = modalOpen();
    }
    useShown = useDiscShown(
      window,
      flightShown,
      context !== undefined,
      desktopBinding.touchActive(),
    );
    if (!useShown) {
      useHeld = false;
    }
    if (useButton.hidden === useShown) {
      useButton.hidden = !useShown;
    }
    useButton.inert = modalOpen();
    if (context) {
      // The Kit plays the pressed strip and holds its last frame until release; focus shows
      // Art's focus face. The refusal cue's tinted beats show the refused face and its shake
      // moves the disc.
      const refusal =
        useRefused === undefined
          ? null
          : refusalPose(REFUSAL_CUE, reducedMotion, now() - useRefused);
      use.setPressed(useHeld);
      use.setRefused(refusal?.tinted === true);
      useButton.style.left = units(useLayout.frame.x + (refusal?.shake ?? 0));
    }
    const size = canvasSize(sceneFit(scene));
    const views = stickViews(
      {
        height: size.height,
        insets: layout.insets,
        visibility,
        visible: touch,
        width: size.width,
      },
      state,
    );
    for (const side of ["move", "aim"] as const) {
      const view = views[side];
      const { knob, line, ring } = sticks[side];
      showSpeedLine(line, view?.line);
      if (ring) {
        ring.setVisible(view !== undefined);
        if (view) {
          showTouchChrome(ring, view.ringPose);
          ring.setPosition(view.ring.x, view.ring.y);
        }
      }
      if (knob) {
        knob.setVisible(view !== undefined);
        if (view) {
          showTouchChrome(knob, view.knobPose);
          knob.setPosition(view.knob.x, view.knob.y);
        }
      }
    }
  };
  scene.events.on("preupdate", draw);
  scene.events.on("pause", reset);
  scene.events.on("sleep", reset);
  canvas.addEventListener("webglcontextlost", settings.refreshGraphics);
  canvas.addEventListener("webglcontextrestored", settings.refreshGraphics);
  const controls: Controls = {
    canOpenGalaxyQuest: () => pause.canOpenGalaxyQuest(),
    closePause: () => pause.close(),
    closeSettings: () => {
      if (cheats.isOpen()) {
        const menuOpen = pause.menuOpen();
        returnToPause = undefined;
        if (menuOpen) {
          pause.close();
        }
        cheats.close();
      }
      settings.close();
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      leaveModals();
      stopKeys();
      leaveForeground();
      leaveEscape();
      actions.dispose();
      use.dispose();
      navigation.dispose();
      stopPointers();
      stopDesktopScope();
      desktopBinding.dispose();
      state.setEnabled(false);
      returnToPause = undefined;
      resource.dispose();
      weaponDetail.dispose();
      status.dispose();
      notices.dispose();
      weapons.dispose();
      cheats.dispose();
      update?.dispose();
      exit?.dispose();
      achievements.dispose();
      pause.dispose();
      canvas.removeEventListener("webglcontextlost", settings.refreshGraphics);
      canvas.removeEventListener("webglcontextrestored", settings.refreshGraphics);
      settings.dispose();
      modals.release();
      scene.events.off("prerender", fitControls);
      scene.scale.off("resize", fitControls);
      scene.events.off(RASTER_SCALE_EVENT, raster);
      view.dispose();
      scene.cameras.remove(camera);
      for (const part of stickParts) {
        part.destroy();
      }
      window.removeEventListener(PAGE_BACK_EVENT, onBack);
      for (const leave of leaveBack) {
        leave();
      }
      window.removeEventListener("keydown", keyDown);
      scene.events.off("preupdate", draw);
      scene.events.off("pause", reset);
      scene.events.off("sleep", reset);
      scene.events.off("shutdown", controls.dispose);
      canvas.style.touchAction = previousTouchAction;
      if (ownsPosition && parent.style.position === "relative") {
        parent.style.position = previousPosition;
      }
    },
    focusGalaxies: () => pause.focusGalaxies(),
    layout: () => layout,
    localMapOpen: () => pause.mapOpen(),
    navigationCovered,
    openAchievements: () => {
      syncAchievements();
      achievements.open();
    },
    openContextQuests,
    openGalaxyQuest: (id, restore) =>
      !disposed &&
      requiredReady() &&
      !document.hidden &&
      !navigationCovered() &&
      pause.openGalaxyQuest(id, restore),
    openLocalMap: () => pause.openMap(),
    openMarkerDetails(details, origin, use) {
      if (!state.accepts() || modalOpen()) {
        return;
      }
      const quests = details.quests;
      resource.open(details.title, details.description, origin, {
        ...(quests && {
          quests: {
            label: CONTENT.labels.quest,
            onOpen: () => {
              const current = quests();
              return current !== null && pause.openContextQuests(current, use);
            },
          },
        }),
        tracking: details.tracking,
        ...(use && { use }),
      });
    },
    openSettings: () => {
      cheats.close();
      settings.open();
    },
    overlay: settings.root,
    reducedMotion: () => reducedMotion,
    refuseUse() {
      useRefused = now();
    },
    registerBack: (layer) => backStack.register(layer),
    requestUse: () => state.requestUse(),
    reset,
    resetShieldOreSpent(total) {
      status.resetShieldOreSpent(total);
    },
    sample(frame) {
      if (!requiredReady()) {
        reset();
        return state.sample();
      }
      const touch = state.sample();
      const sample =
        frame &&
        !desktopBinding.touchActive() &&
        (desktopBinding.active() || !coarsePointer(window))
          ? { ...desktop.sample(frame), use: touch.use }
          : touch;
      return consumeContextQuestUse(
        () => options.contextQuestDetails?.() ?? null,
        openContextQuests,
        sample,
      );
    },
    setAchievements(read) {
      readAchievements = read;
      if (achievements.isOpen()) {
        syncAchievements();
      }
    },
    setContext(next) {
      state.setUseAvailable(next !== undefined);
      if (
        next?.action === context?.action &&
        next?.label === context?.label &&
        next?.glyph === context?.glyph
      ) {
        return;
      }
      context = next;
      use.setAction(next);
    },
    setEnabled(value) {
      const nextEnabled = value && requiredReady();
      if (enabled !== nextEnabled) {
        invalidatePressScope(settings.root);
        desktop.reset();
      }
      enabled = nextEnabled;
      state.setEnabled(nextEnabled);
      weapons.setEnabled(nextEnabled && !modalOpen());
    },
    setExitButton(shown) {
      if (exitButton) {
        if (!shown && !exitButton.hidden) {
          exit?.setPressed(false);
        }
        if (exitButton.hidden === shown) {
          exitButton.hidden = !shown;
        }
        settings.root.toggleAttribute(EXIT_SHOWN_ATTRIBUTE, shown);
      }
    },
    setGains(gains) {
      if (gains === null) {
        notices.clear();
        weapons.clearFeedback();
      } else {
        for (const gain of gains) {
          if (gain.kind === "ammo") {
            weapons.showAmmoGain(gain.weapon, gain.added);
          }
        }
        notices.push(gains);
      }
    },
    setPause(view) {
      pausable = view.navigation === undefined ? view.place !== null : view.navigation === "pause";
      menuContext = view.menuContext ?? "nonplay";
      pause.setState(view);
      resource.refreshUse();
      syncNavigationEntry();
    },
    setStatus(view) {
      statusView = view;
      status.setStatus(view, now());
      weapons.setLightField(view.lightField);
    },
    setWeapons(choices) {
      weaponIds = choices.map((choice) => choice.id);
      weapons.setWeapons(choices);
    },
  };
  scene.events.once("shutdown", controls.dispose);
  draw();
  return controls;
}
