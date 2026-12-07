import { type FrameTurn, pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import {
  listenPagePresses,
  onPageControl,
  type PagePointerEvent,
} from "@andornaut/game-kit/runtime/web/input/dom/pagePresses";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import type { GameObjects, Scene } from "phaser";

import { RASTER_SCALE_EVENT } from "../../art/index.ts";
import { BUILD_LABEL } from "../../buildLabel.ts";
import { CONTENT } from "../../data/content.ts";
import { RESOURCE_DESCRIPTIONS } from "../../data/resourceDescriptions.ts";
import type { Weapon } from "../../data/types.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { weaponDetailLines } from "../../data/weaponDetails.ts";
import {
  coarsePointer,
  type ControlSample,
  ControlState,
  DesktopControlState,
  type DesktopFrame,
  isMenuExitKey,
  touchControlsActive,
  useDiscShown,
} from "../../input/index.ts";
import type { RequiredReady } from "../../loading/index.ts";
import {
  type ContextQuestDetails,
  type ItemGain,
  type UseAction,
  weaponName,
} from "../../model/index.ts";
import { PHONE_BACK_PRESSED } from "../../pwa/back/index.ts";
import type { UpdateOffer } from "../../pwa/index.ts";
import {
  type AchievementEntry,
  type AchievementsLabels,
  createAchievementsCard,
} from "../../ui/achievements/index.ts";
import {
  assertAdaActionBindings,
  bindAdaActionRoot,
  currentView,
  foregroundPressGuard,
  inCurrentView,
  rootPressGuard,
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
  createContextQuestIcon,
  createHudNavigationButton,
  createNavigationButton,
  createStatusPill,
  createUpdateDialog,
  createUseDisc,
  createViewScaleBridge,
  createWeaponSelector,
  type DeviceStorage,
  type MarkerDetailUse,
  pillCount,
  type PlayLayout,
  pressBack,
  refusalPose,
  registerForegroundSurface,
  registerGameEscape,
  shieldDetails,
  type StatusView,
  STICK_DEPTHS,
  stickViews,
  type UpdateLabels,
  type WeaponChoice,
  type WeaponLabels,
} from "../../ui/index.ts";
import {
  HUD_BUTTON,
  HUD_ROW,
  hudButtonTarget,
  hudRect,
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
import { createMenuCard } from "../../ui/menu/index.ts";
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
import { canvasSize, fitCanvasCamera, sceneFit } from "../camera/index.ts";
import {
  createSpeedLine,
  createTouchChrome,
  rasterTouchChrome,
  showSpeedLine,
  showTouchChrome,
} from "../chrome/index.ts";
import { bindDesktopInput } from "./desktopDom.ts";
import { pauseWhenShown } from "./pauseViews.ts";

export interface ControlsOptions {
  readonly frameTurn: () => FrameTurn;
  /** The clock press, notice and feedback timing read, in milliseconds. */
  readonly now: () => number;
  /** Where the device settings are read and written; undefined where site data is blocked. */
  readonly storage: DeviceStorage | undefined;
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
  // The start screen's Exit where the game offers to leave (exitShown), or undefined where it
  // does not, which makes no Exit at all.
  readonly exit?: { readonly label: string; readonly onExit: () => void } | undefined;
  readonly onStartBack?: () => void;
  readonly fpsCounter: SettingsOptions["fpsCounter"];
  readonly install?: SettingsOptions["install"];
  readonly labels: SettingsLabels;
  readonly onFeedbackChange?: (settings: FeedbackSettings) => void;
  readonly onPauseChange?: (paused: boolean) => void;
  readonly pause: {
    readonly buttonLabel: string;
    readonly menuLabel?: string;
    readonly labels: Omit<PauseLabels, "achievements" | "cheats">;
    readonly paint?: PauseOptions["paint"];
    readonly shipFrame?: (heading: number) => string | undefined;
    readonly onBackToTitle: () => void;
    /** Return to Earth, which the Map offers. */
    readonly onGalaxies: () => void;
    readonly onTravel: (destination: string) => void;
    readonly questTracking?: PauseOptions["questTracking"];
    readonly mapTracking?: PauseOptions["mapTracking"];
  };
  // The scene's SVG raster scale when the controls are made; the scene emits
  // RASTER_SCALE_EVENT with each new one, and the touch chrome paints again at it.
  readonly rasterScale: number;
  // The in-session update offer, on any screen; its card pauses play while it shows.
  readonly update?: {
    readonly labels: UpdateLabels;
    readonly offer: UpdateOffer;
    // Focuses the current screen's default control as the offer closes.
    readonly restoreFocus: () => void;
  };
  // Returns whether the switch was refused.
  readonly onWeaponSelect: (weapon: Weapon) => boolean;
  // Player copy for the item notices (src/ui/flightFeedback/itemNotice.ts).
  readonly noticeLabels: Readonly<Record<string, string>>;
  // Each paint scheme's shop swatch, the paint notice's icon.
  readonly paintSwatch?: PaintSwatch;
  readonly shieldLabel: string;
  readonly weaponLabels: WeaponLabels;
}

/** What Use does here and the action's name, the Use disc's accessible name. */
export interface UseContext {
  readonly action: UseAction;
  readonly questIcon?: string;
  readonly label: string;
}

export type { MarkerDetailUse } from "../../ui/index.ts";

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
  openMarkerDetails(
    details:
      | ContextQuestDetails
      | {
          readonly title: string;
          readonly description: string;
          readonly tracking?: {
            readonly label: () => string | null;
            readonly toggle: () => boolean;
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
  setAchievements(entries: readonly AchievementEntry[], unlockedPercent: number): void;
  // What Use does here and its name, or undefined with nothing in reach.
  setContext(context: UseContext | undefined): void;
  // Plays the refusal cue on the Use disc; a repeat while it plays restarts it.
  refuseUse(): void;
  setEnabled(enabled: boolean): void;
  // Shows the start screen's Exit where the game offers to leave.
  setExitButton(shown: boolean): void;
  setPause(state: PauseState): void;
  navigationCovered(): boolean;
  // The status pill's shield and Stardust count.
  resetShieldOreSpent(total?: number): void;
  setStatus(view: StatusView): void;
  // Queues item notices for gains; null clears them, as on leaving flight.
  setGains(gains: readonly ItemGain[] | null): void;
  setWeapons(weapons: readonly WeaponChoice[]): void;
}

const CONTROL_KEYS = new Set([
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "KeyA",
  "KeyD",
  "KeyS",
  "KeyW",
  "Space",
]);

// The controls Tab can reach, as the foreground router reads them.
const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]';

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
  const previousPosition = parent.style.position;
  const ownsPosition = getComputedStyle(parent).position === "static";
  if (ownsPosition) {
    parent.style.position = "relative";
  }
  const previousTouchAction = canvas.style.touchAction;
  canvas.style.touchAction = "none";
  const state = new ControlState();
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
  let returnToMenu: (() => void) | undefined;
  let returnToPause: "achievements" | "cheats" | "settings" | undefined;
  let returningToParent = false;
  function restoreParent(parent: () => void): void {
    returningToParent = true;
    queueMicrotask(() => {
      if (disposed) {
        returningToParent = false;
        return;
      }
      parent();
      returningToParent = false;
      syncModal();
    });
  }
  let menuContext: "start" | "nonplay" = "nonplay";
  const settings = createSettings(parent, {
    build: BUILD_LABEL,
    fpsCounter: options.fpsCounter,
    graphicsContext: () => {
      const renderer = scene.game.renderer;
      return renderer && ("gl" in renderer ? renderer.gl : renderer.gameContext);
    },
    install: options.install,
    labels: options.labels,
    onFeedbackChange(value) {
      reducedMotion = value.reducedMotion;
      options.onFeedbackChange?.(value);
    },
    onOpenChange(open) {
      if (!open && returnToMenu) {
        const reopen = returnToMenu;
        returnToMenu = undefined;
        restoreParent(reopen);
      } else if (!open && returnToPause === "settings") {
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
  let pressedStoryButton: HTMLElement | undefined;
  const navigationPresentation: {
    showPress?: (element: HTMLElement | null) => void;
  } = {};
  const actionRoot = bindAdaActionRoot(
    {
      allowNonPrimaryTouch: true,
      guard: rootPressGuard(settings.root),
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
      requiredReady,
      subscribeRequired: options.subscribeRequired ?? (() => () => {}),
    },
    settings.root,
  );
  const use = createUseDisc(settings.root, settings.useHost, {
    available: () => state.accepts() && context !== undefined && useShown,
    beforeClick: (event, button) => event.detail === 0 || resolveUsePointer(event) === button,
    current: () => !disposed,
    name: CONTENT.labels.use ?? "Use",
    run: () => state.requestUse(),
  });
  const useButton = use.button;
  // The router gives a page-layer key to the visible surface registered last, so the app surface
  // registers before the views inside it (the local map) and they outrank it while shown.
  const foregroundRoot = settings.root;
  const foregroundGuard = foregroundPressGuard(foregroundRoot);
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
    ...(foregroundGuard === undefined ? {} : { guard: foregroundGuard }),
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
      if (!open && returnToMenu) {
        const reopen = returnToMenu;
        returnToMenu = undefined;
        restoreParent(reopen);
      } else if (!open && returnToPause === "cheats") {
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
    },
    onAchievements: () => {
      returnToPause = "achievements";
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
    onOpenChange: () => syncModal(),
    onSettings: () => {
      returnToPause = "settings";
      settings.open();
    },
    onTravel: (destination) => options.pause.onTravel(destination),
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
      if (!open && returnToMenu) {
        const reopen = returnToMenu;
        returnToMenu = undefined;
        restoreParent(reopen);
      } else if (!open && returnToPause === "achievements") {
        returnToPause = undefined;
        pause.restorePaused("achievements");
      }
      syncModal();
    },
  });
  settings.root.classList.add("ada-no-settings-button");
  const menu = createMenuCard(settings.root, {
    closeLabel: options.pause.labels.close,
    labels: {
      achievements: options.achievements.title,
      backToTitle: options.pause.labels.backToTitle,
      cheats: options.cheats.labels.title,
      settings: options.pause.labels.settings,
    },
    onAction: (action, reopen) => {
      if (action === "backToTitle") {
        returnToMenu = undefined;
        options.pause.onBackToTitle();
        return;
      }
      returnToMenu = reopen;
      if (action === "cheats") {
        cheats.open();
      } else if (action === "settings") {
        settings.open();
      } else {
        achievements.open({
          intent: "back",
          label: options.pause.labels.mapScreen.questBack ?? options.pause.labels.close,
        });
      }
    },
    onOpenChange: () => syncModal(),
    title: options.pause.menuLabel ?? "Menu",
  });
  const openNavigation = () =>
    activateNavigation(
      {
        mapOpen: pause.mapOpen(),
        menu: menu.open,
        pausable,
        pause: () => pause.open(),
      },
      pauseButton,
    );
  const navigation = createNavigationButton(
    settings.root,
    {
      menu: options.pause.menuLabel ?? "Menu",
      pause: options.pause.buttonLabel,
    },
    openNavigation,
  );
  const pauseButton = navigation.button;
  // Mount the optional Start Exit immediately after Menu to keep the tab order.
  const exit = options.exit
    ? createHudNavigationButton(
        settings.root,
        {
          action: "exit",
          current: (button) => !disposed && inCurrentView(settings.root, button),
        },
        options.exit.label,
        () => options.exit?.onExit(),
      )
    : undefined;
  const exitButton = exit?.button;
  navigationPresentation.showPress = (element) => {
    navigation.setPressed(element === pauseButton);
    exit?.setPressed(element === exitButton);
  };
  const navigationCovered = (): boolean =>
    returningToParent ||
    Boolean(returnToMenu || returnToPause) ||
    menu.isOpen() ||
    settings.isOpen() ||
    cheats.isOpen() ||
    achievements.isOpen() ||
    resource.isOpen() ||
    weaponDetail.isOpen() ||
    (update?.isOpen() ?? false);
  const modalOpen = (): boolean => navigationCovered() || pause.isOpen();
  const syncNavigationEntry = () => {
    navigation.setMode(pausable && !pause.mapOpen() ? "pause" : "menu");
    pauseButton.hidden = false;
    pauseButton.inert = modalOpen() || !inCurrentView(settings.root, pauseButton);
    if (exitButton) {
      exitButton.inert = modalOpen();
    }
  };
  function syncModal(): void {
    const open = modalOpen();
    syncNavigationEntry();
    const active = document.activeElement;
    const foreground =
      active instanceof HTMLElement ? active.closest<HTMLElement>(".ada-modal") : null;
    if (
      foreground &&
      !foreground.hidden &&
      foreground.parentElement === settings.root &&
      foreground !== settings.root.lastElementChild
    ) {
      settings.root.append(foreground);
      focusTarget(active as HTMLElement);
    }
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
      const iconSource =
        kind === "aboard"
          ? origin
          : origin
              .closest(".ada-status")
              ?.querySelector<HTMLElement>(
                kind === "ore" ? ".ada-status-ore" : ".ada-status-stardust",
              );
      const icon = iconSource?.cloneNode(true) as HTMLElement | undefined;
      if (icon) {
        for (const attribute of [
          "tabindex",
          "role",
          "aria-label",
          "aria-haspopup",
          "data-action",
        ]) {
          icon.removeAttribute(attribute);
        }
        icon.classList.remove("ada-resource-target");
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
        resource.open(CONTENT.labels[kind] ?? "", RESOURCE_DESCRIPTIONS[kind], origin, {
          ...(icon ? { icon } : {}),
          ...(statusView ? { count: statusView[kind] } : {}),
        });
      }
    },
    onShield: (origin) => {
      if (!state.accepts() || !statusView) {
        return;
      }
      const details = shieldDetails(options.shieldLabel, statusView);
      const icon = document.createElement("span");
      icon.className = "ada-detail-unlimited-icon";
      icon.style.setProperty("--glyph", `url('${uiIconUrl("shield")}')`);
      icon.setAttribute("aria-hidden", "true");
      resource.open(details.title, details.text, origin, {
        icon,
        level: statusView.level,
        quantity: details.quantity,
      });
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
        weaponName(CONTENT.labels, choice.id),
        weaponDetailLines(choice.id, choice.level),
        origin,
        {
          ammo: choice.ammo,
          ammoLabel: CONTENT.labels.ammo ?? "",
          id: choice.id,
          level: choice.level,
        },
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
    ? createUpdateDialog(
        settings.root,
        host ?? settings.root,
        options.update.labels,
        options.update.offer,
        options.update.restoreFocus,
        () => {
          if (!creatingUpdate) {
            syncModal();
          } else {
            // An already-visible offer replays during construction, before the scene owns Controls.
            queueMicrotask(() => {
              if (!disposed && update?.isOpen()) {
                syncModal();
              }
            });
          }
        },
      )
    : undefined;
  creatingUpdate = false;
  const stick = (kind: "aim" | "move") => ({
    knob: createTouchChrome(scene, options.rasterScale, "knob")?.setDepth(STICK_DEPTHS.knob),
    line: createSpeedLine(scene, options.rasterScale).setDepth(STICK_DEPTHS.line),
    ring: createTouchChrome(scene, options.rasterScale, kind)?.setDepth(STICK_DEPTHS.ring),
  });
  const sticks = { aim: stick("aim"), move: stick("move") };
  const questUseIcon = createContextQuestIcon(useButton);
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
  const view = createViewScaleBridge(host ?? parent, scene.scale.displaySize);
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
  assertAdaActionBindings(useButton);
  // Where the item notice's chip and destinations sit now, in HUD rect px.
  const noticePlaces = (): NoticePlaces => {
    const view = canvasSize(sceneFit(scene));
    const hud = hudRect(layout.insets, view);
    const left = pauseButton.hidden ? STATUS_PILL.xAlone : STATUS_PILL.x;
    const ore = statusView?.ore ?? 0;
    const aboard = statusView?.aboard?.kind ?? null;
    // The pill's width as it draws now, from the counts it shows.
    const width = statusPillWidth(
      { ore: pillCount(ore), stardust: pillCount(statusView?.stardust ?? 0) },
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
  // through registerBack.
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
    backStack.register({ back: menu.close, isOpen: menu.isOpen }),
    backStack.register({ back: () => cheats.close(), isOpen: () => cheats.isOpen() }),
    backStack.register({ back: () => achievements.close(), isOpen: () => achievements.isOpen() }),
    backStack.register({
      back: () => settings.close(),
      isOpen: () => settings.isOpen() && !settings.stepsOpen(),
    }),
    backStack.register({ back: () => settings.closeSteps(), isOpen: () => settings.stepsOpen() }),
  ];
  if (update) {
    leaveBack.push(backStack.register({ back: update.defer, isOpen: update.isOpen }));
  }
  // Platform Back closes one layer before offering the current screen's action.
  const onBack = () => {
    if (!requiredReady()) {
      return;
    }
    const onBareScreen =
      menuContext === "start" ? (options.onStartBack ?? openNavigation) : openNavigation;
    pressBack(backStack, true, onBareScreen);
  };
  const reset = () => {
    actionRoot.invalidate();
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
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.isComposing ||
      !requiredReady()
    ) {
      return;
    }
    // Q exits from the bare start screen, wherever Exit shows.
    if (
      isMenuExitKey(event) &&
      menuContext === "start" &&
      !backStack.anyOpen() &&
      !(
        event.target instanceof Element &&
        (event.target.closest("input,textarea,select") ||
          (event.target instanceof HTMLElement && event.target.isContentEditable))
      ) &&
      exit?.activate()
    ) {
      event.preventDefault();
      return;
    }
    if (!state.accepts() || !CONTROL_KEYS.has(event.code)) {
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest(
        "input,textarea,select,button,a,[contenteditable]:not([contenteditable=false])",
      )
    ) {
      return;
    }
    event.preventDefault();
    if (!desktopBinding.active() && coarsePointer(window)) {
      state.keyDown(event.code, event.repeat);
    }
  };
  const keyUp = (event: KeyboardEvent) => state.keyUp(event.code);
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      reset();
    }
  };
  window.addEventListener(PHONE_BACK_PRESSED, onBack);
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", reset);
  window.addEventListener("pagehide", reset);
  document.addEventListener("visibilitychange", onVisibility);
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
      target.hidden = !touch;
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
    useButton.hidden = !useShown;
    useButton.inert = modalOpen();
    if (context) {
      // The Kit plays the pressed strip and holds its last frame until release; focus shows
      // Art's focus face. The refusal cue's tinted beats show the refused face and its shake
      // moves the disc.
      const refusal =
        useRefused === undefined ? null : refusalPose(reducedMotion, now() - useRefused);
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
    closePause: () => pause.close(),
    closeSettings: () => {
      if (cheats.isOpen()) {
        returnToMenu = undefined;
        returnToPause = undefined;
        menu.close();
        cheats.close();
      }
      settings.close();
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      leaveForeground();
      leaveEscape();
      actionRoot.dispose();
      use.dispose();
      navigation.dispose();
      stopPointers();
      stopDesktopScope();
      desktopBinding.dispose();
      state.setEnabled(false);
      returnToMenu = undefined;
      returnToPause = undefined;
      returningToParent = false;
      menu.dispose();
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
      scene.events.off("prerender", fitControls);
      scene.scale.off("resize", fitControls);
      scene.events.off(RASTER_SCALE_EVENT, raster);
      view.dispose();
      scene.cameras.remove(camera);
      for (const part of stickParts) {
        part.destroy();
      }
      window.removeEventListener(PHONE_BACK_PRESSED, onBack);
      for (const leave of leaveBack) {
        leave();
      }
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", reset);
      window.removeEventListener("pagehide", reset);
      document.removeEventListener("visibilitychange", onVisibility);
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
    navigationCovered,
    openAchievements: () => achievements.open(),
    openContextQuests,
    openMarkerDetails(details, origin, use) {
      if (!state.accepts() || modalOpen()) {
        return;
      }
      if ("quests" in details) {
        pause.openContextQuests(details, use);
      } else {
        resource.open(details.title, details.description, origin, {
          ...(details.tracking && { tracking: details.tracking }),
          ...(use && { use }),
        });
      }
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
    setAchievements: (entries, percent) => achievements.setEntries(entries, percent),
    setContext(next) {
      state.setUseAvailable(next !== undefined);
      if (
        next?.action === context?.action &&
        next?.label === context?.label &&
        next?.questIcon === context?.questIcon
      ) {
        return;
      }
      context = next;
      questUseIcon.set(next?.questIcon ?? null);
      use.setAction(
        next && { action: next.action, label: next.label, quest: Boolean(next.questIcon) },
      );
    },
    setEnabled(value) {
      const nextEnabled = value && requiredReady();
      if (enabled !== nextEnabled) {
        actionRoot.invalidate();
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
        exitButton.hidden = !shown;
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
      menu.setContext(menuContext);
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
