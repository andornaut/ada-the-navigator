import { HIT_RULE } from "@andornaut/game-kit/runtime/ui/hitAreas";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import {
  type GraphicsContext,
  mountGraphicsStatus,
} from "@andornaut/game-kit/runtime/web/view/graphicsStatus";

import { CONTENT } from "../../data/content.ts";
import { FPS_COUNTER_LABEL, SETTINGS_STATE_LABELS } from "../../data/settingsCopy.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import type { InstallStepsKind } from "../../pwa/index.ts";
import { createFooterFace } from "../actionFooter.ts";
import { assertAdaActionBindings, assertAdaActionMetadata } from "../actions/index.ts";
import { applyAdaControlTheme, createAdaPageDivider } from "../buttonPresentation.ts";
import {
  type ControlVisibility,
  type DeviceSetting,
  type DeviceStorage,
  prefersReducedMotion,
  readDeviceSettings,
  writeSetting,
} from "../deviceSettings.ts";
import { type InstallPort, startInstall, watchInstallRow } from "../installRow.ts";
import { createKitCard, presentedFooterActions } from "../kitCard.ts";
import {
  FOCUS_RING,
  font,
  fromHudEdge,
  hudButtonTarget,
  NAVIGATION_DISCS,
  SCROLL,
  SETTINGS_TITLE_INK_TOP,
  settingsColumns,
  SPACING,
  startNavOrder,
  TOUCH_STICK,
  TYPE,
  units,
  UNLISTED_COLOURS,
  USE_DISC,
  viewStyle,
} from "../layout/index.ts";
import {
  CONTROL_ROW,
  frameSize,
  measureFrame,
  readViewUnit,
  VIEW_SCALE_EVENT,
  WHOLE_PX_EDGES,
} from "../layoutDom/index.ts";
import {
  BUTTON_FACE,
  type ButtonRole,
  createSwitchRow,
  LEGACY_TEXT_BUTTON,
  MODAL_STYLE,
  setFooterAction,
  SETTINGS_INSTALL_BUTTON,
  STANDARD_CARD_TEXT_BUTTON,
  TEXT_TOKENS,
} from "../modal.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { createStandardTextAction } from "../standardTextAction.ts";
import { alignSwitchRowIcons, createInkMeasure } from "../switchRowInk.ts";
import { applyButtonSkin } from "../uiSkin.ts";
import { SETTING_ICONS, settingsIcon, showIcon, STEPS_GLYPHS } from "./settingsIcons.ts";
import { type SettingsLayoutSchema, type SettingsNative, settingsTree } from "./settingsTree.ts";

export type { ControlVisibility } from "../deviceSettings.ts";

export const FONT_ROLES = { body: "font-body", heading: "font-title" } as const;

export interface SettingsLabels {
  readonly aimControls: string;
  readonly close: string;
  /** The Move and Aim controls rows' note: hiding a stick hides only its drawing. */
  readonly controlsNote: string;
  readonly install: string;
  readonly motionNote: string;
  readonly moveControls: string;
  readonly reducedMotion: string;
  readonly settings: string;
  readonly sound: string;
  readonly soundNote: string;
  readonly stateHidden?: string;
  readonly stateOff?: string;
  readonly stateOn?: string;
  readonly stateShown?: string;
}

export interface FeedbackSettings {
  readonly reducedMotion: boolean;
  readonly sound: boolean;
}

export type InstallSteps = Readonly<
  Record<InstallStepsKind, { readonly steps: string; readonly title: string }>
>;

export interface SettingsOptions {
  // The build's version and commit (src/buildLabel.ts).
  readonly build: string;
  readonly fpsCounter: { readonly set: (on: boolean) => void };
  /** Read the active context on demand so restoration replaces a lost context. */
  readonly graphicsContext?: () => GraphicsContext | undefined;
  // The Install row's install functions and each menu browser's steps; without them no row.
  readonly install?: { readonly port: InstallPort; readonly steps: InstallSteps } | undefined;
  readonly labels: SettingsLabels;
  readonly onFeedbackChange?: (settings: FeedbackSettings) => void;
  readonly onOpenChange: (open: boolean) => void;
  readonly onVisibilityChange: (visibility: ControlVisibility) => void;
  // Where the device settings are read and written; undefined where site data is blocked.
  readonly storage: DeviceStorage | undefined;
}

const DIAGNOSTICS_BUTTON = '.ui-standard-button[data-action="copy-graphics-diagnostics"]';
const DIAGNOSTICS_ACTION = `.ada-controls [data-dialog=settings] .ada-build-info ${DIAGNOSTICS_BUTTON}`;

const DIAGNOSTICS_OUTSET = HIT_RULE.minTarget - TYPE.body.lineHeight - SPACING.rowGap;
const DIAGNOSTICS_BODY =
  ".ada-controls [data-dialog=settings][data-diagnostics-outset] > .ui-modal-body";

const DEFAULT_CONTROL_FOCUS = `.ada-controls button:focus-visible:not(:where(
  .ada-close,.ada-route-marker,.ada-use,.ada-row[role=switch],.ada-quest-endpoint,
  ${NAVIGATION_DISCS},${LEGACY_TEXT_BUTTON},${SETTINGS_INSTALL_BUTTON},${STANDARD_CARD_TEXT_BUTTON}
))`;

// The start screen while Exit shows: .ada-controls carries this attribute while it does.
export const EXIT_SHOWN_ATTRIBUTE = "data-exit-shown";

// A start-screen HUD disc's place at hudButtonTarget(index): its offsets from the HUD rect's
// right and top.
const navPlace = (index: number): string => {
  const target = hudButtonTarget(index);
  return `right:${fromHudEdge("right", -(target.x + target.width))};top:${fromHudEdge("top", target.y)}`;
};

export const SETTINGS_STYLE = `
${viewStyle(WHOLE_PX_EDGES)}

.ada-controls{
  position:absolute;
  inset:0;
  pointer-events:none;
  font:${font(TYPE.body)};
  color:${UNLISTED_COLOURS.controlsText};
  z-index:10
}

/* An open card covers the save status (z-index 21). */
.ada-controls.ada-modal-open{
  z-index:30
}

/* No button draws a focus outline or ring (art/controls.md "Buttons"): each shows keyboard focus
   in its face, label or icon in its own rules, the excluded ones at their own specificity. */
${DEFAULT_CONTROL_FOCUS}{
  outline:none;
  box-shadow:none
}

/* The start screen's Exit, where it shows (startNavOrder): the same HUD disc button alone at the
   far top right. Where it does not show it is never made, so it has no press area. */
.ada-controls .ada-exit-open{
  position:absolute;
  ${navPlace(startNavOrder(true).indexOf("exit"))}
}

/* Each joystick's pointer target, placed over its rest ring (touchControls.ts). */
.ada-controls [data-control]{
  position:absolute;
  width:${units(TOUCH_STICK.frame)};
  height:${units(TOUCH_STICK.frame)};
  pointer-events:auto;
  touch-action:none
}

/* The Use disc, a Game Kit HUD disc at its frame (touchControls.ts useDiscLayout) under the
   cards: it takes no pointer input, so a press there reaches the canvas, where the disc's press
   circle takes it, or the conversation box above the canvas where the two overlap. Its name is
   the action's; assistive technology activates it. */
.ada-controls .ada-use{
  position:absolute;
  box-sizing:border-box;
  width:${units(USE_DISC.frame)};
  height:${units(USE_DISC.frame)};
  min-width:0;
  min-height:0;
  margin:0;
  padding:0;
  border:0;
  border-radius:50%;
  font:inherit;
  color:inherit;
  background:transparent;
  pointer-events:none
}

.ada-controls .ada-use-host{
  display:contents
}
.ada-controls .ada-use:focus-visible{
  outline:none
}
/* Art's faces at the disc's display opacity; the refusal cue's tinted beats show the refused
   face over every other. */
.ada-controls .ada-use > .ui-hud-disc-face{
  opacity:var(--ada-hud-disc-opacity,1);
  image-rendering:auto
}
/* A single frame, so it drops a held press's strip geometry and animation. */
.ada-controls .ada-use[data-use-refused] > .ui-hud-disc-face{
  background-image:var(--ada-hud-disc-refused-image);
  background-position:center;
  background-size:100% 100%;
  animation:none
}
@media (forced-colors: active){
  /* The Kit drops face images for its theme fill and icon; Use is art alone, so it keeps Art's
     faces, a press showing the strip's held frame. */
  .ada-controls .ada-use > .ui-hud-disc-face{
    forced-color-adjust:none;
    background-image:var(--ui-hud-disc-image)
  }
  .ada-controls .ada-use:focus-visible > .ui-hud-disc-face{
    background-image:var(--ui-hud-disc-focus-image,var(--ui-hud-disc-image))
  }
  .ada-controls .ada-use[data-ui-pressed] > .ui-hud-disc-face{
    background-image:var(--ui-hud-disc-pressed-strip);
    background-position:100% center;
    background-size:calc(var(--ui-hud-disc-pressed-frames) * 100%) 100%
  }
  .ada-controls .ada-use[data-use-refused] > .ui-hud-disc-face{
    background-image:var(--ada-hud-disc-refused-image);
    background-position:center;
    background-size:100% 100%
  }
}

.ada-controls .ada-setting-state{
  flex:none;
  white-space:nowrap;
  text-align:center
}
/* Every Settings switch row: the switch over its current state, and the row icon
   level with the label's ink. */
.ada-controls .ada-setting-toggle{
  display:flex;
  flex:none;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  gap:${units(SPACING.rowGap)};
  align-self:center
}
.ada-controls [data-dialog=settings] .ada-row > .ada-icon,
.ada-controls .ada-row[role=switch] > .ada-icon{
  align-self:flex-start;
  margin-top:calc(
    var(--setting-title-ink-top,${units(SETTINGS_TITLE_INK_TOP)}) - var(--setting-icon-ink-top,0px)
  )
}
.ada-controls .ada-card.ui-modal-card[data-dialog=settings] > .ui-modal-body > .ui-modal-content{
  gap:${units(SPACING.rowGap)}
}
.ada-controls .ada-card.ui-modal-card[data-dialog=settings] > .ui-modal-body >
  .ui-modal-content:has(.ada-build-info [data-action="copy-graphics-diagnostics"]){
  gap:0
}
.ada-controls [data-dialog=settings] .ada-settings-rows{
  box-sizing:border-box;
  grid-auto-rows:max-content;
  align-self:stretch;
  min-height:0;
  overflow-y:auto;
  overscroll-behavior:contain
}

/* Keep the implicit track so long help can wrap inside each Kit stack. */
.ada-controls .ada-settings-rows > [data-settings-column]{
  grid-template-columns:none;
  align-content:start;
  align-items:normal;
  align-self:stretch;
  min-width:0
}
.ada-controls [data-dialog=settings] .ada-settings-rows.ui-layout-stack{
  grid-template-columns:minmax(0,1fr)
}
.ada-controls .ada-settings-rows[data-columns="2"] > .ada-page-divider{
  grid-column:2;
  grid-row:1;
  justify-self:center;
  align-self:stretch;
  pointer-events:none
}
.ada-controls .ada-settings-rows[data-columns="1"] > .ada-page-divider{display:none}
.ada-controls .ada-install-row{
  justify-content:flex-end;
  cursor:default
}
.ada-controls .ada-install-icon{
  flex:none;
  width:${units(CONTROL_ROW.icon)};
  height:${units(CONTROL_ROW.icon)};
  forced-color-adjust:none;
  background:currentColor;
  mask:url('${uiIconUrl(SETTING_ICONS.install)}') center / contain no-repeat
}
/* Keep the secondary skin on the Install Steps action. */
.ada-controls [data-dialog=install-steps] .ada-button.ui-standard-button{
  --ui-button-focus-fill:${BUTTON_FACE.secondary};
  --ui-button-focus-text:${TEXT_TOKENS.buttonLabel}
}
.ada-controls [data-dialog=settings] .ada-build-info{
  align-self:stretch;
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:center;
  gap:${units(SPACING.gap)};
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting}
}

/* Keep Kit's live confirmation in the metadata line. The manual fallback remains below it. */
.ada-controls [data-dialog=settings] .game-kit-graphics-status{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:flex-end;
  min-width:0
}
.ada-controls [data-dialog=settings] .game-kit-graphics-row{display:contents!important}
.ada-controls [data-dialog=settings] .game-kit-graphics-status [role=status]:not(:empty){
  margin-inline-end:${units(SPACING.gap)}
}
.ada-controls [data-dialog=settings] .game-kit-graphics-status textarea{
  order:2;
  flex-basis:100%
}

/* Where the footer has room beside Back, the button extends below the metadata line.
   Keep the line in flow and the full native target in front of the footer's empty space. */
${DIAGNOSTICS_BODY}{
  overflow:visible;
  z-index:1
}
${DIAGNOSTICS_ACTION},
${DIAGNOSTICS_ACTION}:is(:active,:focus-visible,[data-ui-pressed]){
  order:1;
  min-width:${units(HIT_RULE.minTarget)};
  min-height:${units(HIT_RULE.minTarget)};
  padding:${units(SPACING.rowGap / 2)} ${units(SPACING.rowGap)};
  border:0;
  border-image:none;
  background:none;
  color:${UNLISTED_COLOURS.settingsDiagnostics};
  font:inherit;
  text-decoration:underline
}
${DIAGNOSTICS_ACTION}:is(:focus-visible,[data-ui-pressed]){
  color:${TEXT_TOKENS.title};
  text-decoration-thickness:${units(FOCUS_RING.band)}
}

${DIAGNOSTICS_BODY} .ada-build-info ${DIAGNOSTICS_BUTTON}{
  align-items:flex-start;
  margin-block-end:${units(-DIAGNOSTICS_OUTSET)};
  padding-block-end:${units(DIAGNOSTICS_OUTSET + SPACING.rowGap / 2)}
}

.ada-controls .ada-build{
  margin:0;
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting};
  text-align:center
}

${MODAL_STYLE}

`;

// Intrinsic browser text measurement keeps the card centred without shrinking its fonts.
export function createSettings(parent: HTMLElement, options: SettingsOptions) {
  const textMeasure = createInkMeasure();
  const root = document.createElement("div");
  root.className = "ada-controls";
  applyAdaControlTheme(root);
  root.dataset.fontRole = FONT_ROLES.body;
  const joystickTargets = ["move", "aim"].map((side) => {
    const target = document.createElement("div");
    target.dataset.control = `${side}-joystick`;
    target.setAttribute("role", "group");
    target.setAttribute(
      "aria-label",
      side === "move" ? options.labels.moveControls : options.labels.aimControls,
    );
    return target;
  });
  const actionBindings: { dispose(): void }[] = [];
  const textAction = (id: string, label: string, role: ButtonRole, run: () => void) => {
    const action = createStandardTextAction(root, label, {
      availability: (button) => (button?.disabled ? { kind: "disabled" } : { kind: "available" }),
      current: () => !disposed,
      run,
    });
    const button = action.element;
    button.dataset.action = id;
    button.classList.toggle("ada-primary", role === "primary");
    setButtonRole(role, button);
    return action;
  };
  const closeControl = (action: string, run: () => void) => {
    const close = createStandardCloseAction(root, action, options.labels.close, {
      current: () => !disposed,
      run,
      slopPx: (button) => SCROLL.dragThreshold * readViewUnit(button),
      slopThreshold: SCROLL.dragThreshold,
    });
    actionBindings.push(close);
    return close.element;
  };
  const modal = document.createElement("div");
  modal.className = "ada-modal";
  modal.hidden = true;
  const closeButton = closeControl("close-settings", () => setOpen(false));
  const settingsCard = createKitCard(
    document,
    closeButton,
    {
      fontRole: FONT_ROLES.heading,
      id: "ada-card-settings",
      size: "large",
      title: options.labels.settings,
    },
    () => presentedFooterActions(settingsCard.footer),
  );
  // The frame shows Settings in place of the install steps; the card is the dialog.
  const { body: card, card: cardDialog, frame: cardFrame } = settingsCard;
  cardDialog.dataset.dialog = "settings";
  // Rows in Chibi's and Archie's order: Move controls and Aim controls show or hide each
  // joystick's drawing; Sound and Reduced motion are switches with a note under the label.
  // Install joins last, shown only while the game can be installed.
  const { storage } = options;
  const settings = { ...readDeviceSettings(storage, prefersReducedMotion(window)) };
  const visibility = () => ({ aim: settings.aim, move: settings.move });
  const feedback = () => ({ reducedMotion: settings.reducedMotion, sound: settings.sound });
  // A control row, as in Chibi: icon, label (and note) and switch; the whole row is the switch.
  const switchRow = (setting: DeviceSetting, label: string, note?: string) => {
    const control = createSwitchRow({
      align: "top",
      current: () => !disposed,
      icon: settingsIcon(SETTING_ICONS[setting]),
      id: setting,
      label,
      note,
      run: () => {
        settings[setting] = !settings[setting];
        update();
        writeSetting(storage, setting, settings[setting]);
        fitSettings();
        if (setting === "fpsCounter") {
          options.fpsCounter.set(settings.fpsCounter);
        } else if (setting === "aim" || setting === "move") {
          options.onVisibilityChange(visibility());
        } else {
          options.onFeedbackChange?.(feedback());
        }
      },
    });
    actionBindings.push(control);
    const { row, show } = control;
    row.dataset.setting = setting;
    const currentState = document.createElement("span");
    currentState.className = "ada-setting-state";
    // The switch's aria-checked already exposes its current state to assistive technology.
    currentState.setAttribute("aria-hidden", "true");
    const toggle = row.lastElementChild!;
    const toggleStack = document.createElement("span");
    toggleStack.className = "ada-setting-toggle";
    toggleStack.append(toggle, currentState);
    row.append(toggleStack);
    const update = (): void => {
      const on = settings[setting];
      show(on);
      currentState.textContent =
        setting === "aim" || setting === "move"
          ? on
            ? (options.labels.stateShown ?? SETTINGS_STATE_LABELS.shown)
            : (options.labels.stateHidden ?? SETTINGS_STATE_LABELS.hidden)
          : on
            ? (options.labels.stateOn ?? SETTINGS_STATE_LABELS.on)
            : (options.labels.stateOff ?? SETTINGS_STATE_LABELS.off);
    };
    update();
    return row;
  };
  const switches = {
    aim: switchRow("aim", options.labels.aimControls, options.labels.controlsNote),
    fpsCounter: switchRow("fpsCounter", FPS_COUNTER_LABEL),
    move: switchRow("move", options.labels.moveControls, options.labels.controlsNote),
    reducedMotion: switchRow(
      "reducedMotion",
      options.labels.reducedMotion,
      options.labels.motionNote,
    ),
    sound: switchRow("sound", options.labels.sound, options.labels.soundNote),
  };
  const divider = createAdaPageDivider(document);
  divider.hidden = true;
  const dismiss = textAction("settings-close", CONTENT.labels.questBack!, "primary", () =>
    setOpen(false),
  );
  // Back is the pinned footer's sole action; the layout tree places its face there.
  const actions = settingsCard.footer;
  const dismissFace = createFooterFace(dismiss.element);
  setFooterAction("back", actions);
  const build = document.createElement("p");
  build.className = "ada-build";
  build.textContent = options.build;
  const buildInfo = document.createElement("div");
  buildInfo.className = "ada-build-info";
  buildInfo.append(build);
  const graphics = options.graphicsContext
    ? mountGraphicsStatus(
        {
          createCopyAction: ({ activate, label }) =>
            textAction("copy-graphics-diagnostics", label, "secondary", activate),
          getContext: options.graphicsContext,
        },
        buildInfo,
      )
    : undefined;
  const diagnostics = graphics?.element.querySelector<HTMLButtonElement>(DIAGNOSTICS_BUTTON);
  // The button asks for the native prompt or opens the browser's steps in place of Settings.
  const installRow = document.createElement("div");
  installRow.className = "ada-row ada-install-row";
  installRow.hidden = true;
  const installAction = textAction("install", options.labels.install, "secondary", () =>
    requestInstall(),
  );
  const installButton = installAction.element;
  installButton.classList.add("ada-compact");
  const installIcon = document.createElement("span");
  installIcon.className = "ada-install-icon";
  installIcon.setAttribute("aria-hidden", "true");
  installButton.insertBefore(installIcon, installButton.firstChild);
  installRow.append(installButton);

  const stepsParts = createKitCard(
    document,
    closeControl("close-install-steps", () => closeSteps()),
    { fontRole: FONT_ROLES.heading, id: "ada-card-install-steps", size: "medium", title: "" },
    () => presentedFooterActions(stepsParts.footer),
  );
  const { body: stepsBody, card: stepsCard, frame: stepsFrame } = stepsParts;
  stepsFrame.hidden = true;
  stepsCard.dataset.dialog = "install-steps";
  // Chibi's steps glyphs: the browser's own button for the first step, then Install.
  const stepsLine = document.createElement("div");
  stepsLine.className = "ada-steps ada-prose";
  // The kind's glyph replaces the Install glyph each time the steps open (openSteps).
  const stepsGlyph = settingsIcon(SETTING_ICONS.install);
  const stepsText = document.createElement("p");
  const stepsInstallGlyph = settingsIcon(SETTING_ICONS.install);
  stepsLine.append(stepsGlyph, stepsInstallGlyph, stepsText);
  const stepsClose = textAction("close-install-steps", CONTENT.labels.questBack!, "secondary", () =>
    closeSteps(),
  );
  const stepsActions = stepsParts.footer;
  stepsActions.append(createFooterFace(stepsClose.element));
  actionBindings.push(dismiss, installAction, stepsClose);
  setFooterAction("back", stepsActions);
  stepsBody.append(stepsLine);
  options.onFeedbackChange?.(feedback());
  options.onVisibilityChange(visibility());
  // The Use disc mounts here, over the sticks and under the cards (src/ui/useDisc.ts).
  const useHost = document.createElement("div");
  useHost.className = "ada-use-host";
  root.append(...joystickTargets, useHost, modal);
  const layer = createModalLayer(modal);
  let disposed = false;
  let open = false;
  let leaveSettingsPressView: (() => void) | undefined;
  let leaveStepsPressView: (() => void) | undefined;
  let previousFocus: HTMLElement | undefined;
  let arrangementColumns: 1 | 2 = 1;
  let installVisible = false;
  const nativeNodes: Readonly<Record<SettingsNative, HTMLElement>> = {
    ...switches,
    actions: dismissFace,
    build: buildInfo,
    divider,
    install: installRow,
  };
  const arrangement = mountLayout<SettingsLayoutSchema>(
    {
      components: {
        native: {
          create: (name) => ({ dispose() {}, element: nativeNodes[name], slots: {}, update() {} }),
          slots: [],
        },
        settings: {
          create: () => ({
            dispose() {},
            element: cardDialog,
            slots: { body: card, footer: actions },
            update() {},
          }),
          slots: ["body", "footer"],
        },
      },
      host: cardFrame,
    },
    settingsTree({ columns: arrangementColumns, install: installVisible }),
  );
  let rows: HTMLElement;
  const bindRows = () => {
    const left = switches.move.parentElement!;
    const right = switches.fpsCounter.parentElement!;
    rows = left.parentElement!;
    rows.classList.add("ada-settings-rows");
    rows.dataset.inkTop = String((CONTROL_ROW.height - TYPE.body.lineHeight) / 2);
    rows.dataset.columns = String(arrangementColumns);
    left.dataset.settingsColumn = "left";
    right.dataset.settingsColumn = "right";
  };
  bindRows();
  modal.append(cardFrame, stepsFrame);
  const updateArrangement = () => {
    const focused = document.activeElement as HTMLElement | null;
    arrangement.update(settingsTree({ columns: arrangementColumns, install: installVisible }));
    bindRows();
    if (focused && root.contains(focused) && focused !== document.activeElement) {
      focusTarget(focused);
    }
  };
  function fitSettings(): void {
    if (!open || disposed) {
      return;
    }
    const unit = readViewUnit(rows);
    const stacks = [...rows.querySelectorAll<HTMLElement>(".ada-setting-toggle")];
    for (const stack of stacks) {
      stack.style.width = "max-content";
    }
    const stackWidth = Math.max(
      CONTROL_ROW.switch.width,
      ...stacks.map((stack) => frameSize(stack).width / unit),
    );
    for (const stack of stacks) {
      stack.style.width = units(stackWidth);
    }
    const switches = [...rows.querySelectorAll<HTMLElement>("[role=switch]")];
    const widths = switches.map((row) => {
      const text = row.querySelector<HTMLElement>(".ada-setting-text")!;
      const caption = text.firstElementChild as HTMLElement;
      const previous = caption.style.width;
      caption.style.width = "max-content";
      const label = frameSize(caption).width;
      caption.style.width = previous;
      const parts = [...row.children].filter((part) => part !== text);
      return (
        label +
        parts.reduce((sum, part) => sum + frameSize(part).width, 0) +
        parseFloat(getComputedStyle(row).columnGap) * parts.length
      );
    });
    const style = getComputedStyle(modal);
    const availableWidth =
      (modal.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) / unit;
    const fitted = settingsColumns(
      { availableWidth },
      widths.map((width) => width / unit),
    );
    if (arrangementColumns !== fitted.columns) {
      arrangementColumns = fitted.columns;
      updateArrangement();
    }
    rows.dataset.columns = card.dataset.settingsColumns = String(fitted.columns);
    divider.hidden = fitted.columns !== 2;
    settingsCard.setSize(fitted.columns === 2 ? "large" : "medium");
    settingsCard.fit();
    const room = settingsCard.bodyRoom();
    if (graphics && diagnostics && room !== undefined) {
      const frame = measureFrame(cardDialog);
      const copy = frame.box(diagnostics);
      const back = frame.box(dismiss.element);
      const outset = cardDialog.hasAttribute("data-diagnostics-outset") ? DIAGNOSTICS_OUTSET : 0;
      const fullMetadata = frameSize(buildInfo).height / unit + outset;
      const canOutset =
        fitted.columns === 2 &&
        copy.x >= back.x + back.width &&
        room >= fullMetadata + CONTROL_ROW.height &&
        !graphics.element.querySelector("textarea:not([hidden])");
      const changed = cardDialog.hasAttribute("data-diagnostics-outset") !== canOutset;
      if (changed) {
        cardDialog.toggleAttribute("data-diagnostics-outset", canOutset);
      }
      // Reserve the build and diagnostics group above Back. The options scroll on short screens.
      const metadataHeight = frameSize(buildInfo).height / unit;
      const height = units(Math.max(CONTROL_ROW.height, room - metadataHeight));
      if (rows.style.maxHeight !== height) {
        rows.style.maxHeight = height;
        settingsCard.fit();
      } else if (changed) {
        settingsCard.fit();
      }
    }
    alignSwitchRowIcons(textMeasure, rows.querySelectorAll<HTMLElement>(".ada-row"));
  }
  const graphicsSize =
    graphics && typeof ResizeObserver !== "undefined" ? new ResizeObserver(fitSettings) : undefined;
  graphicsSize?.observe(buildInfo);
  window.addEventListener("resize", fitSettings);
  window.addEventListener(VIEW_SCALE_EVENT, fitSettings);
  const stepsOpen = () => !stepsFrame.hidden;
  const closeSteps = () => {
    if (stepsOpen()) {
      leaveStepsPressView?.();
      leaveStepsPressView = undefined;
      stepsFrame.hidden = true;
      cardFrame.hidden = false;
      graphics?.refresh();
      fitSettings();
      assertAdaActionBindings(cardFrame);
      leaveSettingsPressView = layer.open(
        {
          backdrop: modal,
          close: () => setOpen(false),
          focus: installButton,
          isolation: "dialog",
          restore: () => previousFocus,
        },
        cardDialog,
      );
    }
  };
  const openSteps = (kind: InstallStepsKind) => {
    const words = options.install?.steps[kind];
    if (!words) {
      return;
    }
    stepsParts.setTitle(words.title);
    stepsText.textContent = words.steps;
    const glyph = STEPS_GLYPHS[kind];
    stepsGlyph.hidden = glyph === undefined;
    stepsInstallGlyph.hidden = glyph === undefined;
    if (glyph !== undefined) {
      showIcon(stepsGlyph, glyph);
    }
    leaveStepsPressView?.();
    leaveSettingsPressView?.();
    leaveSettingsPressView = undefined;
    cardFrame.hidden = true;
    stepsFrame.hidden = false;
    stepsParts.fit();
    assertAdaActionBindings(stepsFrame);
    leaveStepsPressView = layer.open(
      {
        backdrop: modal,
        close: closeSteps,
        focus: stepsClose.element,
        isolation: "dialog",
        restore: () => installButton,
      },
      stepsCard,
    );
  };
  const stopInstallRow = options.install
    ? watchInstallRow(options.install.port, (shown) => {
        installRow.hidden = !shown;
        installVisible = shown;
        updateArrangement();
        fitSettings();
        if (!shown) {
          closeSteps();
        }
      })
    : () => undefined;
  const requestInstall = () => {
    if (options.install) {
      void startInstall(options.install.port, openSteps, () => open && !disposed);
    }
  };
  const setOpen = (value: boolean) => {
    if (disposed || value === open) {
      return;
    }
    if (!value) {
      stepsFrame.hidden = true;
      cardFrame.hidden = false;
    }
    leaveStepsPressView?.();
    leaveStepsPressView = undefined;
    leaveSettingsPressView?.();
    leaveSettingsPressView = undefined;
    open = value;
    modal.hidden = !open;
    if (open) {
      graphics?.refresh();
      fitSettings();
      previousFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
      assertAdaActionBindings(cardFrame);
      leaveSettingsPressView = layer.open(
        {
          backdrop: modal,
          close: () => setOpen(false),
          focus: closeButton,
          isolation: "dialog",
          restore: () => previousFocus,
        },
        cardDialog,
      );
    } else if (previousFocus && document.activeElement !== previousFocus) {
      focusTarget(previousFocus);
    }
    options.onOpenChange(open);
  };
  const dispose = () => {
    if (disposed) {
      return;
    }
    setOpen(false);
    disposed = true;
    layer.dispose();
    graphicsSize?.disconnect();
    graphics?.dispose();
    for (const binding of actionBindings) {
      binding.dispose();
    }
    stopInstallRow();
    window.removeEventListener("resize", fitSettings);
    window.removeEventListener(VIEW_SCALE_EVENT, fitSettings);
    arrangement.dispose();
    settingsCard.dispose();
    stepsParts.dispose();
    root.remove();
  };
  try {
    // Controls installs the live action root after this factory returns.
    assertAdaActionMetadata(cardFrame);
    assertAdaActionMetadata(stepsFrame);
    parent.append(root);
    options.fpsCounter.set(settings.fpsCounter);
  } catch (error) {
    dispose();
    throw error;
  }
  void applyButtonSkin(root).catch(() => undefined);
  return {
    actions,
    card,
    close: () => setOpen(false),
    closeSteps,
    dispose,
    isOpen: () => open,
    joystickTargets,
    open: () => setOpen(true),
    refreshGraphics: () => {
      if (open && !stepsOpen()) {
        graphics?.refresh();
        fitSettings();
      }
    },
    root,
    stepsOpen,
    useHost,
  };
}
