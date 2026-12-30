import { hexColour, rgbBytes } from "@andornaut/game-kit/runtime/colour";
import {
  FORM_ROW_MIN_TARGET_CSS_PX,
  FORM_ROW_SPACING,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { FPS_COUNTER_TEXT } from "@andornaut/game-kit/runtime/ui/fpsCounter";
import { TOUCH_RING_OUTER_RADIUS } from "@andornaut/game-kit/runtime/ui/touchChrome";
import { focusRingDepth, focusRingProperties } from "@andornaut/game-kit/runtime/ui/uiTheme";
import type { InstallStepsText } from "@andornaut/game-kit/runtime/web/pwa/installSteps";
import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { createPageDivider } from "@andornaut/game-kit/runtime/web/ui/dom/controlPresentation";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { createFormRows } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { prefersReducedMotion } from "@andornaut/game-kit/runtime/web/ui/dom/reducedMotion";
import {
  type GraphicsContext,
  mountGraphicsStatus,
} from "@andornaut/game-kit/runtime/web/view/dom/graphicsStatus";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import { CONTENT } from "../../data/content.ts";
import type { Difficulty } from "../../data/difficulty.ts";
import { SETTINGS_STATE_LABELS } from "../../data/settingsCopy.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import type { InstallStepsKind } from "../../pwa/index.ts";
import { createFooterFace } from "../actionFooter.ts";
import { ADA_TEXT_BUTTON, applyAdaControlTheme } from "../buttonPresentation.ts";
import {
  type ControlVisibility,
  type DeviceSetting,
  type DeviceStorage,
  readDeviceSettings,
  readDifficulty,
  writeDifficulty,
  writeSetting,
} from "../deviceSettings.ts";
import { placeFormRows } from "../formRowPlacement.ts";
import { type InstallPort, startInstall, watchInstallRow } from "../installRow.ts";
import { createKitCard, presentedFooterActions } from "../kitCard.ts";
import {
  BUTTON_GAP,
  COLOURS,
  FOCUS_RING,
  font,
  fromHudEdge,
  hudButtonTarget,
  pixels,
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
import { CONTROL_ROW, readViewUnit, VIEW_SCALE_EVENT, WHOLE_PX_EDGES } from "../layoutDom/index.ts";
import { type ButtonRole, MODAL_STYLE, setFooterAction, TEXT_TOKENS } from "../modal.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
import { applyButtonSkin } from "../uiSkin.ts";
import { applyAdaUiTheme } from "../uiTheme.ts";
import {
  createDifficultyRow,
  DIFFICULTY_ROW_STYLE,
  type DifficultyLabels,
} from "./difficultyRow.ts";
import { settingsFormLayout } from "./settingsForm.ts";
import {
  SETTING_ICON_INK_TOP,
  SETTING_ICONS,
  settingsIcon,
  showIcon,
  stepsGlyphIcon,
} from "./settingsIcons.ts";
import { type SettingsLayoutSchema, type SettingsNative, settingsTree } from "./settingsTree.ts";

export const FONT_ROLES = { body: "font-body", heading: "font-title" } as const;

export interface SettingsLabels {
  readonly aimControls: string;
  readonly close: string;
  /** The Move and Aim controls rows' note: hiding a stick hides only its drawing. */
  readonly controlsNote: string;
  readonly difficulty: DifficultyLabels;
  readonly install: string;
  readonly motionNote: string;
  readonly moveControls: string;
  readonly music: string;
  readonly musicNote: string;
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
  readonly music: boolean;
  readonly reducedMotion: boolean;
  readonly sound: boolean;
}

export interface SettingsOptions {
  /** Creates the action root on the controls root, before any control on it binds. */
  readonly actions: (root: HTMLElement) => ActionRoot;
  // The build's version and commit (src/buildLabel.ts).
  readonly build: string;
  readonly fpsCounter: { readonly setVisible: (visible: boolean) => void };
  /** Read the active context on demand so restoration replaces a lost context. */
  readonly graphicsContext?: () => GraphicsContext | undefined;
  // The Install row's install functions and each menu browser's steps; without them no row.
  readonly install?: { readonly port: InstallPort; readonly steps: InstallStepsText } | undefined;
  readonly labels: SettingsLabels;
  /** Called with the device's difficulty at creation, then on each choice. */
  readonly onDifficultyChange?: ((difficulty: Difficulty) => void) | undefined;
  readonly onFeedbackChange?: (settings: FeedbackSettings) => void;
  readonly onOpenChange: (open: boolean) => void;
  readonly onVisibilityChange: (visibility: ControlVisibility) => void;
  // Where the device settings are read and written.
  readonly storage: DeviceStorage;
}

const DIAGNOSTICS_ACTION =
  '.ada-controls [data-dialog=settings] .ada-build-info .ui-standard-button[data-action="copy-graphics-diagnostics"]';

// The start screen while Exit shows: .ada-controls carries this attribute while it does.
export const EXIT_SHOWN_ATTRIBUTE = "data-exit-shown";

// A start-screen HUD disc's place at hudButtonTarget(index): its offsets from the HUD rect's
// right and top.
const navPlace = (index: number): string => {
  const target = hudButtonTarget(index);
  return `right:${fromHudEdge("right", -(target.x + target.width))};top:${fromHudEdge("top", target.y)}`;
};

// The room each Settings row keeps for its outset focus ring: the ring's depth, plus a base px at
// the sides, where the Kit list's whole-pixel row placement can overrun a column by under 1 px.
const ROW_PLACEMENT_SLACK = 1;
const RING_DEPTH = units(FOCUS_RING.outset);
const OUTLINE_PIXEL_STEP = pixels(1);
const FORCED_RING_DEPTH = `round(down, ${focusRingDepth()}, ${OUTLINE_PIXEL_STEP})`;
const SETTINGS_RING_SIDE = units(FOCUS_RING.outset + ROW_PLACEMENT_SLACK);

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
  pointer-events:none;
  /* The Kit's focus ring circles the Use ring's ink edge, r36.5 about the frame's centre. */
  --ui-focus-ring-edge:${units(TOUCH_RING_OUTER_RADIUS - USE_DISC.frame / 2)}
}

.ada-controls .ada-use-host{
  display:contents
}
/* Art's faces at the disc's display opacity (--ui-hud-disc-opacity); the refusal cue's tinted
   beats show the refused face over every other. */
.ada-controls .ada-use > .ui-hud-disc-face{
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

/* Settings keeps Ada's art and typography inside the Kit's form rows. */
.ada-controls [data-dialog=settings] .ada-row.ui-form-row{
  display:grid;
  align-items:center;
  gap:normal;
  min-width:${pixels(FORM_ROW_MIN_TARGET_CSS_PX)};
  min-height:max(${pixels(FORM_ROW_MIN_TARGET_CSS_PX)},calc(var(--ui-form-row-height) * var(--ui-form-length)));
  padding-block:calc(var(--ui-form-row-padding-top) * var(--ui-form-length))
}
@media (forced-colors: none){
  .ada-controls [data-dialog=settings] .ada-row.ui-form-row[role=switch]{
    ${Object.entries(focusRingProperties([{ colour: COLOURS.cream, width: FOCUS_RING.band }]))
      .map(([name, value]) => `${name}:${value};`)
      .join("\n    ")}
  }
}
@media (forced-colors: active){
  @supports (width:round(down, ${pixels(FOCUS_RING.outset)}, ${OUTLINE_PIXEL_STEP})){
    /* Pair the system ink with its canvas on both sides of the ring over the card art. */
    .ada-controls [data-dialog=settings] .ada-row.ui-form-row[role=switch]:focus-visible::after{
      forced-color-adjust:none;
      outline-color:transparent;
      box-shadow:
        0 0 0 ${units(FOCUS_RING.fringe)} Canvas,
        0 0 0 calc(${FORCED_RING_DEPTH} - ${units(FOCUS_RING.fringe)}) CanvasText,
        0 0 0 ${FORCED_RING_DEPTH} Canvas
    }
  }
}
.ada-controls [data-dialog=settings] .ui-form-row :is(.ui-form-row-label,.ada-setting-note,.ada-setting-state){
  font:${font(TYPE.body)}
}
/* The body scrolls, so it clips the first and last rows' rings. Its edges reach the ring's depth
   into the empty foot of the header and the gap above the footer, and equal pads keep the content
   in place. */
.ada-controls .ada-card.ui-modal-card[data-dialog=settings] > .ui-modal-body{
  top:calc(var(--ui-modal-body-y) * var(--ui-modal-length) - ${RING_DEPTH});
  height:calc(var(--ui-modal-body-height) * var(--ui-modal-length) + 2 * ${RING_DEPTH});
  padding-block:${RING_DEPTH}
}
.ada-controls .ada-card.ui-modal-card[data-dialog=settings] > .ui-modal-body > .ui-modal-content{
  gap:0
}
.ada-controls .ada-card.ui-modal-card[data-dialog=settings] > .ui-modal-body > .ui-modal-content >
  .ada-settings-rows{
  max-width:calc(100% + 2 * ${SETTINGS_RING_SIDE})
}
/* The rows scroll, so they clip. A pad of each row's ring room, cancelled by an equal negative
   margin, keeps each row's outset ring inside the clip without moving or narrowing the rows: the
   box stretches across the margins, an auto width in place of the Kit columns' 100%, and its cap
   above is the card content's width plus both side pads. Only scroll vertically, as the card
   body does, so incidental inline overflow cannot draw a scrollbar above the footer. */
.ada-controls [data-dialog=settings] .ada-settings-rows{
  box-sizing:border-box;
  width:auto;
  grid-auto-rows:max-content;
  align-self:stretch;
  min-height:0;
  margin:calc(-1 * ${RING_DEPTH}) calc(-1 * ${SETTINGS_RING_SIDE});
  padding:${RING_DEPTH} ${SETTINGS_RING_SIDE};
  overflow-x:hidden;
  overflow-y:auto;
  overscroll-behavior:contain
}

/* The card tree owns the columns; each persistent Kit list owns its row and value tracks. */
.ada-controls .ada-settings-columns > [data-settings-column]{
  align-self:start
}
.ada-controls .ada-settings-rows{
  row-gap:var(--settings-difficulty-gap)
}
.ada-controls .ada-settings-rows[data-columns="1"] > .ada-settings-columns{
  row-gap:var(--settings-column-stack-gap)
}
.ada-controls [data-dialog=settings] :is(.ada-settings-rows,.ada-settings-columns.ui-layout-stack){
  grid-template-columns:minmax(0,1fr)
}
.ada-controls .ada-settings-rows[data-columns="2"] > .ada-settings-columns > .ada-page-divider{
  grid-column:2;
  grid-row:1;
  justify-self:center;
  align-self:stretch;
  pointer-events:none
}
.ada-controls .ada-settings-rows[data-columns="1"] > .ada-settings-columns > .ada-page-divider{display:none}
${DIFFICULTY_ROW_STYLE}
.ada-controls .ada-install-icon{
  flex:none;
  width:${units(CONTROL_ROW.icon)};
  height:${units(CONTROL_ROW.icon)};
  forced-color-adjust:none;
  background:currentColor;
  mask:url('${uiIconUrl(SETTING_ICONS.install)}') center / contain no-repeat
}
/* The build label with Copy diagnostics, then the graphics line: one part each side of the
   footer's buttons in two columns, or both after the rows in one. */
.ada-controls [data-dialog=settings] .ada-build-info{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:center;
  column-gap:${units(SPACING.gap)};
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting}
}
.ada-controls [data-dialog=settings] .ada-build-info > .game-kit-graphics-status{
  display:contents
}
.ada-controls [data-dialog=settings] .ada-build-start{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:center
}
.ada-controls .ui-modal-card[data-dialog=settings] > .ada-build-info{
  position:absolute;
  top:calc(var(--ui-modal-footer-y) * var(--ui-modal-length));
  left:calc(var(--ui-modal-footer-x) * var(--ui-modal-length));
  width:calc(var(--ui-modal-footer-width) * var(--ui-modal-length));
  height:calc(var(--ui-modal-footer-height) * var(--ui-modal-length));
  flex-wrap:nowrap;
  justify-content:space-between;
  /* Over the footer's box, which would take the copy action's press. */
  z-index:1;
  pointer-events:none
}
.ada-controls .ui-modal-card[data-dialog=settings] > .ada-build-info :is(.ada-build-start,.ada-build-end){
  max-width:var(--settings-footer-side)
}
.ada-controls .ui-modal-card[data-dialog=settings] > .ada-build-info .ada-build-start{
  flex-direction:column;
  align-items:flex-start
}
.ada-controls .ui-modal-card[data-dialog=settings] > .ada-build-info .ada-build-end{
  text-align:end
}
.ada-controls .ui-modal-card[data-dialog=settings] > .ada-build-info [data-action="copy-graphics-diagnostics"]{
  margin-inline-start:${units(-SPACING.rowGap)};
  pointer-events:auto
}
/* The copy's message takes the graphics line's place while it shows. */
.ada-controls [data-dialog=settings] .ada-build-end > :first-child:has(+ :not(:empty)){
  display:none
}
.ada-controls [data-dialog=settings] .ada-settings-info textarea{
  box-sizing:border-box;
  width:100%;
  margin-top:${units(SPACING.gap)};
  font:inherit
}

/* The diagnostics link draws no sprite, so the Kit ring starts on its box, not past slice edges. */
${DIAGNOSTICS_ACTION},
${DIAGNOSTICS_ACTION}:is(:active,[data-ui-pressed]){
  --ui-focus-ring-edge-top:0px;
  --ui-focus-ring-edge-right:0px;
  --ui-focus-ring-edge-bottom:0px;
  --ui-focus-ring-edge-left:0px;
  min-width:0;
  min-height:${units(TYPE.body.lineHeight + SPACING.rowGap)};
  padding:${units(SPACING.rowGap / 2)} ${units(SPACING.rowGap)};
  border:0;
  border-image:none;
  background:none;
  color:${UNLISTED_COLOURS.settingsDiagnostics};
  font:inherit;
  white-space:nowrap;
  text-decoration:underline
}
${DIAGNOSTICS_ACTION}[data-ui-pressed]{
  color:${TEXT_TOKENS.title};
  text-decoration-thickness:${units(FOCUS_RING.band)}
}

.ada-controls .ada-build{
  margin:0;
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting};
  text-align:center
}

${MODAL_STYLE}

`;

const CARD_FACE_RGB = `rgb(${rgbBytes(hexColour(COLOURS.cardFace)).join(", ")})`;
const TRANSPARENT_COMPUTED_COLOUR = /^rgba\([^)]*,\s*0(?:\.0+)?\)$/u;

// Intrinsic browser text measurement keeps the card centred without shrinking its fonts.
export function createSettings(parent: HTMLElement, options: SettingsOptions) {
  const textMeasure = document.createElement("canvas").getContext?.("2d");
  const root = document.createElement("div");
  root.className = "ada-controls";
  applyAdaUiTheme(root);
  const actionRoot = options.actions(root);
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
    const action = actionRoot.button({
      appearance: ADA_TEXT_BUTTON,
      content: { kind: "text", label },
      getAction: () => (disposed ? null : { activate: run }),
      getState: (button) => ({
        availability: button.disabled ? { kind: "disabled" } : { kind: "available" },
      }),
    });
    const button = action.element;
    button.dataset.action = id;
    setButtonRole(role, button);
    return action;
  };
  const closeControl = (action: string, run: () => void) => {
    const close = createStandardCloseAction(root, action, options.labels.close, {
      current: () => !disposed,
      run,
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
  // joystick's drawing; Sound, Music and Reduced motion are switches with a note under the label.
  const { storage } = options;
  const settings = { ...readDeviceSettings(storage, prefersReducedMotion(window)) };
  const visibility = () => ({ aim: settings.aim, move: settings.move });
  const feedback = () => ({
    music: settings.music,
    reducedMotion: settings.reducedMotion,
    sound: settings.sound,
  });
  const switchImages = new Map<string, HTMLImageElement>();
  const switchRow = (setting: DeviceSetting, label: string, note?: string) => {
    const icon = settingsIcon(SETTING_ICONS[setting]);
    const kit = actionRoot.formRow({
      className: "ada-row",
      getAction: () =>
        disposed
          ? null
          : {
              activate: () => {
                settings[setting] = !settings[setting];
                refresh();
                writeSetting(storage, setting, settings[setting]);
                fitSettings();
                if (setting === "fpsCounter") {
                  options.fpsCounter.setVisible(settings.fpsCounter);
                } else if (setting === "aim" || setting === "move") {
                  options.onVisibilityChange(visibility());
                } else {
                  options.onFeedbackChange?.(feedback());
                }
              },
            },
      getState: () => {
        const checked = settings[setting];
        const value =
          setting === "aim" || setting === "move" || setting === "fpsCounter"
            ? checked
              ? (options.labels.stateShown ?? SETTINGS_STATE_LABELS.shown)
              : (options.labels.stateHidden ?? SETTINGS_STATE_LABELS.hidden)
            : checked
              ? (options.labels.stateOn ?? SETTINGS_STATE_LABELS.on)
              : (options.labels.stateOff ?? SETTINGS_STATE_LABELS.off);
        return { checked, value };
      },
      icon,
      label,
      ...(note === undefined ? {} : { note }),
      // The controls' pointer release presses the row (setPressed).
      pressFeedback: "manual",
      switch: true,
      switchStatusCanvas: {
        backdrop({ forcedColors }) {
          // Forced-colour rest uses a separate browser text backing.
          if (forcedColors && !row.hasAttribute("data-ui-pressed")) {
            return undefined;
          }
          for (let node: HTMLElement | null = row; node; node = node.parentElement) {
            const style = window.getComputedStyle(node);
            if (
              style.backgroundImage !== "none" ||
              style.opacity !== "1" ||
              style.filter !== "none" ||
              style.backdropFilter !== "none" ||
              style.mixBlendMode !== "normal"
            ) {
              return undefined;
            }
            const colour = style.backgroundColor;
            if (colour.startsWith("rgb(")) {
              return colour;
            }
            if (!TRANSPARENT_COMPUTED_COLOUR.test(colour)) {
              return undefined;
            }
            if (node === cardDialog) {
              break;
            }
          }
          // The skin is separate from the body. The authored nine-slice centre
          // is uniform and opaque.
          const skin = cardDialog.querySelector<HTMLElement>(":scope > .ada-card-skin");
          if (!skin) {
            return undefined;
          }
          const style = window.getComputedStyle(skin);
          // Both boxes already share page axes, including when the frame is turned.
          // The largest rim inset is conservative on either axis.
          const skinBox = skin.getBoundingClientRect();
          const rowBox = row.getBoundingClientRect();
          const rim = Math.max(
            parseFloat(style.borderTopWidth),
            parseFloat(style.borderRightWidth),
            parseFloat(style.borderBottomWidth),
            parseFloat(style.borderLeftWidth),
          );
          if (
            style.backgroundColor === CARD_FACE_RGB &&
            style.backgroundImage === "none" &&
            style.opacity === "1" &&
            style.filter === "none" &&
            style.mixBlendMode === "normal" &&
            /\/art\/ui\/sprites\/ui-settings-card\.png["']?\)$/u.test(style.borderImageSource) &&
            style.borderImageSlice === "2 fill" &&
            style.borderImageOutset === "0" &&
            style.borderImageRepeat === "stretch" &&
            rowBox.left >= skinBox.left + rim &&
            rowBox.right <= skinBox.right - rim &&
            rowBox.top >= skinBox.top + rim &&
            rowBox.bottom <= skinBox.bottom - rim
          ) {
            return style.backgroundColor;
          }
          return undefined;
        },
        trackImage({ checked, disabled }) {
          const key = `ui-switch-${checked ? "on" : "off"}${disabled ? "-disabled" : ""}`;
          let image = switchImages.get(key);
          if (!image) {
            image = document.createElement("img");
            image.src = uiIconUrl(key);
            switchImages.set(key, image);
          }
          return image;
        },
      },
    });
    const row = kit.element;
    row.dataset.setting = setting;
    actionBindings.push(kit);
    row.dataset.cardContents = "row";
    row.setAttribute("aria-label", label);
    kit.note.classList.add("ada-setting-note");
    kit.state.classList.add("ada-setting-state");
    const sprite = kit.switch!;
    sprite.classList.add("ada-switch");
    sprite.setAttribute("aria-hidden", "true");
    const refresh = () => kit.refresh();
    refresh();
    return { icon, iconInset: SETTING_ICON_INK_TOP.get(SETTING_ICONS[setting]) ?? 0, kit, sprite };
  };
  const switches = {
    aim: switchRow("aim", options.labels.aimControls, options.labels.controlsNote),
    fpsCounter: switchRow("fpsCounter", FPS_COUNTER_TEXT.label, FPS_COUNTER_TEXT.note),
    move: switchRow("move", options.labels.moveControls, options.labels.controlsNote),
    music: switchRow("music", options.labels.music, options.labels.musicNote),
    reducedMotion: switchRow(
      "reducedMotion",
      options.labels.reducedMotion,
      options.labels.motionNote,
    ),
    sound: switchRow("sound", options.labels.sound, options.labels.soundNote),
  };
  const difficulty = createDifficultyRow(actionRoot, {
    current: () => !disposed,
    initial: readDifficulty(storage),
    labels: options.labels.difficulty,
    onChange(chosen) {
      writeDifficulty(storage, chosen);
      fitSettings();
      options.onDifficultyChange?.(chosen);
    },
  });
  actionBindings.push(difficulty);
  const divider = createPageDivider(document, { clearance: true, orientation: "vertical" });
  divider.classList.add("ada-page-divider");
  divider.setAttribute("data-card-ink-skip", "");
  divider.hidden = true;
  const dismiss = textAction("settings-close", CONTENT.labels.questBack, "primary", () =>
    setOpen(false),
  );
  // Kit centers the footer's visible actions. Back is always present.
  const actions = settingsCard.footer;
  const dismissFace = createFooterFace(dismiss.element);
  setFooterAction("back", actions);
  const build = document.createElement("p");
  build.className = "ada-build";
  build.textContent = options.build;
  const buildInfo = document.createElement("div");
  buildInfo.className = "ada-build-info";
  const buildStart = document.createElement("div");
  buildStart.className = "ada-build-start";
  buildStart.append(build);
  buildInfo.append(buildStart);
  // The end of the body: the build line in one column, and the field a refused copy shows.
  const info = document.createElement("div");
  info.className = "ada-settings-info";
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
  if (graphics) {
    const buildEnd = document.createElement("div");
    buildEnd.className = "ada-build-end";
    buildEnd.append(graphics.summary, graphics.feedback);
    buildStart.append(graphics.copy);
    // The status element keeps the copy action, which its own focus check reads.
    graphics.element.replaceChildren(buildStart, buildEnd);
    info.append(graphics.manual);
  }
  // The button asks for the native prompt or opens the browser's steps in place of Settings. Its
  // Kit compound content is the install mark, then the label.
  const installIcon = document.createElement("span");
  installIcon.className = "ada-install-icon";
  installIcon.setAttribute("aria-hidden", "true");
  const installLabel = document.createElement("span");
  installLabel.className = "ui-control-label";
  installLabel.textContent = options.labels.install;
  const installKit = actionRoot.button({
    appearance: {
      className: "ada-button",
      contentClassName: "ada-button-content",
      layout: "caller",
    },
    content: { children: [installIcon, installLabel], kind: "compound" },
    getAction: () => (disposed ? null : { activate: () => requestInstall() }),
    getState: (button) => ({
      availability: button.disabled ? { kind: "disabled" } : { kind: "available" },
    }),
  });
  const installButton = installKit.element;
  installButton.dataset.action = "install";
  setButtonRole("secondary", installButton);
  const installAction = installKit;
  installButton.classList.add("ada-compact");
  const installFace = createFooterFace(installButton);
  installFace.classList.add("ada-install-row");

  const stepsParts = createKitCard(
    document,
    closeControl("close-install-steps", () => closeSteps()),
    { fontRole: FONT_ROLES.heading, id: "ada-card-install-steps", size: "small", title: "" },
    () => presentedFooterActions(stepsParts.footer),
  );
  const { body: stepsBody, card: stepsCard, frame: stepsFrame } = stepsParts;
  stepsFrame.hidden = true;
  stepsCard.dataset.dialog = "install-steps";
  // Chibi's steps glyphs: the browser's own button for the first step, then Install.
  const stepsLine = document.createElement("div");
  stepsLine.className = "ada-steps ada-prose";
  stepsLine.setAttribute("data-card-contents", "");
  // The kind's glyph replaces the Install glyph each time the steps open (openSteps).
  const stepsGlyph = settingsIcon(SETTING_ICONS.install);
  const stepsText = document.createElement("p");
  const stepsInstallGlyph = settingsIcon(SETTING_ICONS.install);
  stepsLine.append(stepsGlyph, stepsInstallGlyph, stepsText);
  const stepsClose = textAction("close-install-steps", CONTENT.labels.questBack, "secondary", () =>
    closeSteps(),
  );
  const stepsActions = stepsParts.footer;
  stepsActions.append(createFooterFace(stepsClose.element));
  actionBindings.push(dismiss, installAction, stepsClose);
  setFooterAction("back", stepsActions);
  stepsBody.append(stepsLine);
  options.onDifficultyChange?.(readDifficulty(storage));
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
  const left = createFormRows(document, settingsFormLayout(CONTROL_ROW.switch.width));
  const right = createFormRows(document, settingsFormLayout(CONTROL_ROW.switch.width));
  const leading = [switches.move, switches.aim, switches.sound];
  const trailing = [switches.music, switches.fpsCounter, switches.reducedMotion];
  const formRows = [...leading, ...trailing];
  const formLists = [
    { list: left, rows: leading },
    { list: right, rows: trailing },
  ];
  let pressedSwitch: (typeof formRows)[number]["kit"] | undefined;
  const setPressed = (element: HTMLElement | null) => {
    const next = open ? formRows.find(({ kit }) => kit.element === element)?.kit : undefined;
    if (next !== pressedSwitch) {
      pressedSwitch?.setPressed(false);
      next?.setPressed(true);
      pressedSwitch = next;
    }
  };
  left.element.dataset.settingsColumn = "left";
  right.element.dataset.settingsColumn = "right";
  left.element.append(...leading.map(({ kit }) => kit.element));
  right.element.append(...trailing.map(({ kit }) => kit.element));
  const nativeNodes: Readonly<Record<SettingsNative, HTMLElement>> = {
    actions: dismissFace,
    difficulty: difficulty.element,
    divider,
    info,
    left: left.element,
    right: right.element,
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
    settingsTree({ columns: arrangementColumns }),
  );
  let columns!: HTMLElement;
  let rows!: HTMLElement;
  const adoptArrangement = () => {
    columns = left.element.parentElement!;
    columns.classList.add("ada-settings-columns");
    rows = difficulty.element.parentElement!;
    rows.classList.add("ada-settings-rows");
    if (arrangementColumns === 2) {
      cardDialog.insertBefore(buildInfo, actions.parentElement);
    } else {
      info.insertBefore(buildInfo, info.firstElementChild);
    }
  };
  adoptArrangement();
  modal.append(cardFrame, stepsFrame);
  const updateArrangement = () => {
    const focused = document.activeElement as HTMLElement | null;
    arrangement.update(settingsTree({ columns: arrangementColumns }));
    adoptArrangement();
    if (focused && root.contains(focused) && focused !== document.activeElement) {
      focusTarget(focused);
    }
  };
  // Places the switch lists, then the Difficulty row above them at the gap between their rows. The
  // lists give up the room that row and its gap take.
  const placeRows = (
    measure: CanvasRenderingContext2D,
    layout: ReturnType<typeof settingsFormLayout>,
    room: number,
    unit: number,
  ): void => {
    const stacked = arrangementColumns === 1;
    const place = (listRoom: number) => {
      const stackGap = placeFormRows(
        { arrangement: stacked ? "stacked" : "paired", measure, room: listRoom, unit },
        formLists.map(({ list, rows }) => ({
          layout,
          list,
          rows: rows.map(({ iconInset, kit, sprite }) => ({
            kit,
            switch: { iconInset, sprite },
          })),
        })),
      );
      columns.style.setProperty(
        "--settings-column-stack-gap",
        pixels(stackGap ?? FORM_ROW_SPACING.rowGap * unit),
      );
    };
    const height = (element: HTMLElement) => layoutBorderBoxSize(element).height;
    const shown = stacked ? formRows : leading;
    const rowsHeight = () => shown.reduce((sum, { kit }) => sum + height(kit.element), 0);
    const rowGap = () =>
      Math.max(0, Math.floor((height(columns) - rowsHeight()) / (shown.length - 1) + 0.01));
    place(Infinity);
    const spare = room - height(difficulty.element);
    if (height(columns) + rowGap() > spare) {
      place(spare - Math.max(0, Math.floor((spare - rowsHeight()) / shown.length)));
    }
    rows.style.setProperty("--settings-difficulty-gap", pixels(rowGap()));
  };
  // Beside the centred buttons, each part ends SPACING.gap from the nearest one.
  const fitBuildInfo = (unit: number): void => {
    const widths = Array.from(
      actions.children,
      (face) => layoutBorderBoxSize(face as HTMLElement).width / unit,
    );
    const group = widths.reduce((sum, width) => sum + width, BUTTON_GAP * (widths.length - 1));
    const room = layoutBorderBoxSize(actions).width / unit;
    buildInfo.style.setProperty(
      "--settings-footer-side",
      units(Math.max(0, Math.floor((room - group) / 2 - SPACING.gap))),
    );
  };
  function fitSettings(): void {
    if (!open || disposed) {
      return;
    }
    const unit = readViewUnit(rows);
    const intrinsicWidth = (element: HTMLElement): number => {
      const previous = element.style.width;
      element.style.width = "max-content";
      const width = layoutBorderBoxSize(element).width / unit;
      element.style.width = previous;
      return width;
    };
    const track = Math.ceil(
      Math.max(CONTROL_ROW.switch.width, ...formRows.map(({ kit }) => intrinsicWidth(kit.state))),
    );
    const layout = settingsFormLayout(track);
    if (!textMeasure) {
      left.setLayout(layout);
      right.setLayout(layout);
    }
    const widths = formRows.map(
      ({ kit }) =>
        intrinsicWidth(kit.label) +
        CONTROL_ROW.icon +
        track +
        layout.columnGap +
        (layout.iconTextGap ?? layout.columnGap),
    );
    const style = getComputedStyle(modal);
    const availableWidth =
      (modal.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) / unit;
    const fitted = settingsColumns({ availableWidth }, widths);
    if (arrangementColumns !== fitted.columns) {
      arrangementColumns = fitted.columns;
      updateArrangement();
    }
    rows.dataset.columns = card.dataset.settingsColumns = String(fitted.columns);
    divider.hidden = fitted.columns !== 2;
    settingsCard.setSize(fitted.columns === 2 ? "large" : "medium");
    settingsCard.fit();
    const room = settingsCard.bodyRoom();
    // One column keeps the build line in the body, below the rows. In two, a refused copy's field
    // follows the rows and the body scrolls.
    const rowRoom =
      room === undefined
        ? Infinity
        : room * unit - (arrangementColumns === 1 ? layoutBorderBoxSize(info).height : 0);
    if (textMeasure) {
      placeRows(textMeasure, layout, rowRoom, unit);
    } else {
      rows.style.setProperty("--settings-difficulty-gap", pixels(FORM_ROW_SPACING.rowGap * unit));
    }
    if (room !== undefined) {
      // Reserve diagnostics and the footer. Scroll only the options when their content cannot fit.
      // The ring pad's negative margins return its two depths to the card.
      rows.style.maxHeight = units(
        Math.max(FORM_ROW_MIN_TARGET_CSS_PX / unit, rowRoom / unit) + 2 * FOCUS_RING.outset,
      );
    }
    settingsCard.fit();
    fitBuildInfo(unit);
    for (const { kit } of formRows) {
      kit.refreshSwitchStatusCanvas?.();
    }
  }
  const graphicsSize =
    graphics && typeof ResizeObserver !== "undefined" ? new ResizeObserver(fitSettings) : undefined;
  graphicsSize?.observe(buildInfo);
  graphicsSize?.observe(info);
  window.addEventListener("resize", fitSettings);
  window.addEventListener(VIEW_SCALE_EVENT, fitSettings);
  // The balanced steps text takes its longest drawn line's width, so the glyphs and the text
  // centre as one group.
  const fitSteps = (): void => {
    if (disposed || stepsFrame.hidden) {
      return;
    }
    stepsText.style.removeProperty("max-inline-size");
    stepsParts.fit();
    // Without line boxes to measure, the text keeps the body's full width.
    if (!document.createRange) {
      return;
    }
    const axis = readFrameTurn(document.documentElement) === 0 ? "width" : "height";
    const range = document.createRange();
    range.selectNodeContents(stepsText);
    const width = Math.max(0, ...Array.from(range.getClientRects(), (line) => line[axis]));
    if (width > 0) {
      const room = Math.ceil(width / readViewUnit(stepsText));
      stepsText.style.setProperty("max-inline-size", units(room));
      stepsParts.fit();
    }
  };
  window.addEventListener("resize", fitSteps);
  window.addEventListener(VIEW_SCALE_EVENT, fitSteps);
  const stepsOpen = () => !stepsFrame.hidden;
  const closeSteps = () => {
    if (stepsOpen()) {
      leaveStepsPressView?.();
      leaveStepsPressView = undefined;
      stepsFrame.hidden = true;
      cardFrame.hidden = false;
      graphics?.refresh();
      fitSettings();
      actionRoot.assertBound(cardFrame);
      leaveSettingsPressView = layer.open(
        {
          backdrop: modal,
          close: () => setOpen(false),
          focus: installButton.isConnected ? installButton : dismiss.element,
          foreground: { preserveKey: difficulty.ownsKey },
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
    const glyph = stepsGlyphIcon(kind);
    stepsGlyph.hidden = glyph === undefined;
    // Steps that start from the install button itself show it once.
    stepsInstallGlyph.hidden = glyph === undefined || glyph === SETTING_ICONS.install;
    if (glyph !== undefined) {
      showIcon(stepsGlyph, glyph);
    }
    leaveStepsPressView?.();
    leaveSettingsPressView?.();
    leaveSettingsPressView = undefined;
    cardFrame.hidden = true;
    stepsFrame.hidden = false;
    fitSteps();
    actionRoot.assertBound(stepsFrame);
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
        if (shown) {
          if (installFace.parentElement !== actions) {
            actions.insertBefore(installFace, dismissFace);
            fitSettings();
          }
        } else {
          const focused = document.activeElement === installButton;
          installFace.remove();
          fitSettings();
          if (focused) {
            focusTarget(dismiss.element);
          }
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
    if (!open) {
      setPressed(null);
    }
    modal.hidden = !open;
    if (open) {
      graphics?.refresh();
      fitSettings();
      previousFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
      actionRoot.assertBound(cardFrame);
      leaveSettingsPressView = layer.open(
        {
          backdrop: modal,
          close: () => setOpen(false),
          focus: closeButton,
          foreground: { preserveKey: difficulty.ownsKey },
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
    window.removeEventListener("resize", fitSteps);
    window.removeEventListener(VIEW_SCALE_EVENT, fitSteps);
    arrangement.dispose();
    settingsCard.dispose();
    stepsParts.dispose();
    root.remove();
  };
  try {
    actionRoot.assertBound(cardFrame);
    actionRoot.assertBound(stepsFrame);
    parent.append(root);
    options.fpsCounter.setVisible(settings.fpsCounter);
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
    setPressed,
    stepsOpen,
    useHost,
  };
}
