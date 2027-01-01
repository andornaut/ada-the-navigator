import { clamp01 } from "@andornaut/game-kit/runtime/numbers";
import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { writeHidden } from "@andornaut/game-kit/runtime/web/ui/dom/domWrite";
import { focusDefault } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { REFUSAL_ATTRIBUTES } from "@andornaut/game-kit/runtime/web/ui/dom/refusalCue";

import { isCapitalCaptain } from "../../data/capitalCaptains.ts";
import {
  castFrames,
  type CastKey,
  castPortrait,
  type CastPortraitSheet,
  SPEAKER_CAST,
} from "../../data/cast.ts";
import { CONTENT } from "../../data/content.ts";
import { CONTROL_WORDS } from "../../data/controlWords.ts";
import {
  conversationWording,
  type LineSound,
  type Mood,
  type Speaker,
} from "../../data/conversations.ts";
import type { DialogueText } from "../../data/dialogueText.ts";
import { EMERGENCY_RETURN } from "../../data/emergencyReturn.ts";
import { SPACING } from "../../data/layout.ts";
import { NOTICE_TIMING } from "../../data/noticeTiming.ts";
import { SCREEN } from "../../data/screen.ts";
import { STORY_CALLS } from "../../data/storyCalls.ts";
import type { DialogueCategory } from "../../data/taskCategories.ts";
import { COLOURS, UNLISTED_COLOURS } from "../../data/uiColours.ts";
import {
  activityOfferName,
  conversationRead,
  type DialogueState,
  type InteractionContext,
  InteractionConversation,
  interactionCopy,
  type PlaceTag,
} from "../../model/index.ts";
import { adaActions, invalidatePressScope, ownDismissTouch } from "../actions/index.ts";
import { ADA_TEXT_BUTTON } from "../buttonPresentation.ts";
import { showDialogueChoiceStatus, showStoryRoute } from "../dialogueChoice.ts";
import {
  createDialoguePaging,
  createDialoguePanel,
  DIALOGUE_PANEL_STYLE,
  type DialoguePageAction,
  type DialoguePaging,
} from "../dialoguePanel.ts";
import {
  COMPACT_PORTRAITS,
  portraitBackground,
  portraitFrame,
  selectPortraitCrop,
  TAB_COLOURS,
} from "../dialoguePortraits.ts";
import { matchingDialogueText, setDialogueText } from "../dialogueText.ts";
import { heldInputReleased } from "../foregroundInput.ts";
import { createStandardCloseAction } from "../modalClose.ts";
import { createModalLayer } from "../modalLayer.ts";
export {
  COMPACT_PORTRAITS,
  portraitFrame,
  SPEAKING_FRAME_MS,
  TAB_COLOURS,
} from "../dialoguePortraits.ts";
import { controlHelpText, createControlHelp } from "../controlHelp/index.ts";
import {
  CARD_CLOSE,
  CONVERSATION_BOX,
  edgeOffset,
  font,
  FRAME_LINE,
  fromAreaLeft,
  hudButtonTarget,
  noEntryGlyphStyle,
  safeEdge,
  STORY_PANEL_TOP,
  STORY_SKIP,
  units,
  VIEW_HOST_ID,
  VIEW_PROPERTIES,
} from "../layout/index.ts";
import { TEXT_TOKENS } from "../modal.ts";
import { ACHIEVEMENT_TROPHY_MASK, CONVERSATION_SLOT, PANEL_BACKGROUND } from "../notice.ts";
import { refuse } from "../refusal.ts";
import { createRepeatableMark } from "../repeatableMark.ts";
import { PLACE_TAG_STYLE, placeTag } from "./placeTag.ts";

// The in-flight conversation box (layout/conversationBox.ts): one line at a time with the
// speaker's name tab and portrait, over the play view and under the HUD controls and cards. The
// panel and the name tab are one press area: a tap or click moves to the next line.

export interface ConversationLineView {
  readonly achievement?: true;
  readonly discoveryFadeEnd?: number;
  /** Seconds the line has shown. */
  readonly elapsed: number;
  /** Changes with each line. */
  readonly key: string;
  readonly inlineText?: DialogueText;
  readonly mood: Mood;
  readonly name: string;
  /** Whether Archie's tab reads his name. */
  readonly named: boolean;
  readonly side: "left" | "right";
  readonly speaker: Speaker;
  readonly text: string;
  readonly desktop?: string;
  readonly opacity?: number;
  /** The marked place the line sends Ada to (gameplay/rules.md "Place tags"). */
  readonly place?: PlaceTag;
  readonly portrait?: CastKey;
  /** Astra's answer to a refused press, which shows over the maps and cards. */
  readonly refusal?: true;
  readonly quest?: {
    readonly category: DialogueCategory;
    readonly icon?: string;
    readonly reward?: { readonly icon: string; readonly label: string };
  };
}

const { name: label, padding, panel, portrait, tab, text } = CONVERSATION_BOX;
const REFUSAL_BORDER = { band: 2, fringe: FRAME_LINE } as const;
const REFUSAL_NAME = ".ada-conversation[data-refusal] .ada-conversation-name";
const textInset = 12;

// Each speaker's compact portrait sheet (art/conversation.md) and its frames. Astra and
// Archie loop their speaking frames while their line shows, Archie's unknown set until his
// tab reads his name, then his named set; Ada and Penny have no loop and show the line's mood.
// Idle frames are for a silent speaker on screen; the box and the storybook panel show only the
// one speaking, so neither shows them.
// The cast speakers' compact sheets (data/cast.ts), each its one neutral frame.
const CAST_COMPACT = Object.fromEntries(
  Object.entries(SPEAKER_CAST).map(([speaker, key]) => [speaker, castPortrait(key, true)]),
) as Readonly<Record<string, CastPortraitSheet>>;

// Each speaker's sheet, sized so one frame fills the portrait; portraitFrame picks the frame.
const PORTRAIT_RULES = Object.entries({ ...COMPACT_PORTRAITS, ...CAST_COMPACT })
  .map(
    ([speaker, sheet]) => `
.ada-conversation-portrait[data-speaker="${speaker}"]{
  background:${portraitBackground(sheet, portrait.art)}
}`,
  )
  .join("");

const TAB_RULES = Object.entries(TAB_COLOURS)
  .map(([speaker, colour]) =>
    speaker === "archieNamed"
      ? `
.ada-conversation[data-speaker="archie"][data-named] .ada-conversation-name{
  background:${colour}
}`
      : `
.ada-conversation[data-speaker="${speaker}"] .ada-conversation-name{
  background:${colour}
}`,
  )
  .join("");

/**
 * The Interaction card's HUD row (art/layout.md "Storybook page"): the close X takes the story
 * page's Settings slot, its press area the Settings target and its face centred in it on the HUD
 * row's centre line, and Skip keeps its place beside Settings. Rects are relative to the HUD
 * rect's top-right corner, x growing rightward; skipRight is Skip's offset in from its right.
 */
export function interactionHudRow(): {
  readonly close: Rect;
  readonly closeFace: Rect;
  readonly skipRight: number;
} {
  const close = hudButtonTarget(0);
  const { height, width } = CARD_CLOSE.art;
  return {
    close,
    closeFace: {
      height,
      width,
      x: close.x + (close.width - width) / 2,
      y: close.y + (close.height - height) / 2,
    },
    skipRight: STORY_SKIP.right.besideSettings,
  };
}

const INTERACTION_ROW = interactionHudRow();
const closeHudOffsets = {
  right: -(INTERACTION_ROW.close.x + INTERACTION_ROW.close.width),
  top: INTERACTION_ROW.close.y,
};
// Keep the outboard Close hit area within the inset, and move the whole row and panel cap together.
const interactionHudEdge = (
  side: "top" | "right",
  offset: number,
  reserve = -closeHudOffsets[side],
) => {
  const safeAnchor = `calc(${edgeOffset(side)} + ${units(reserve)})`;
  return `calc(max(var(${VIEW_PROPERTIES.hud(side)}), ${safeAnchor}) + ${units(offset)})`;
};
const areaBottom = `calc(var(${VIEW_PROPERTIES.areaBottom}) + ${units(SPACING.pageInset)})`;
const areaRight = `calc(100% - ${fromAreaLeft(SCREEN.width - SPACING.pageInset)})`;
const interactionBottom = `max(${areaBottom}, ${safeEdge("bottom", SPACING.pageInset)})`;
const interactionHeight = (top: string) => `calc(100% - ${top} - ${interactionBottom})`;
// Without Skip, keep the default panel cap unless the Close target and its gap need more room.
const closeClearance = closeHudOffsets.top + INTERACTION_ROW.close.height + SPACING.gap;
const originalPanelTop = interactionHudEdge("top", STORY_PANEL_TOP, 0);
const panelTopWithoutSkip = `max(${originalPanelTop}, ${interactionHudEdge("top", closeClearance)})`;

// Only the full-screen interaction positions its controls against the HUD.
export const INTERACTION_STYLE = `${DIALOGUE_PANEL_STYLE}
.ada-controls .ada-interaction-modal > .ada-dialogue-frame > .ada-dialogue-panel{
  left:max(${fromAreaLeft(SPACING.pageInset)}, ${safeEdge("left", SPACING.pageInset)});
  right:max(${areaRight}, ${safeEdge("right", SPACING.pageInset)});
  bottom:${interactionBottom};
  width:auto;
  max-height:${interactionHeight(interactionHudEdge("top", STORY_PANEL_TOP))};
  transform:none
}
.ada-controls .ada-interaction-modal > .ada-dialogue-frame:has(> .ada-story-skip[hidden]) > .ada-dialogue-panel{
  max-height:${interactionHeight(panelTopWithoutSkip)}
}
.ada-controls .ada-interaction-modal .ada-dialogue-panel[data-choice-page] .ada-story-choices{
  overflow-x:hidden;
  padding-bottom:${units(SPACING.rowGap)}
}
.ada-controls .ada-interaction-modal > .ada-dialogue-frame > .ada-close{
  top:${interactionHudEdge("top", closeHudOffsets.top)};
  right:${interactionHudEdge("right", closeHudOffsets.right)};
  width:${units(INTERACTION_ROW.close.width)};
  height:${units(INTERACTION_ROW.close.height)}
}
.ada-controls .ada-interaction-modal > .ada-dialogue-frame:has(> .ada-close:not([hidden])) > .ada-story-skip{
  top:${interactionHudEdge("top", STORY_SKIP.top)};
  right:${interactionHudEdge("right", INTERACTION_ROW.skipRight)}
}
`;

// Astra's press refusal shows over the controls layer, which an open card raises to 30.
const REFUSAL_LAYER = 31;

export const CONVERSATION_STYLE = `
.ada-conversation{${CONVERSATION_SLOT};
  background:${PANEL_BACKGROUND};
  z-index:5;
  height:auto;
  padding:${units(padding)} ${units(textInset)};
  gap:${units(textInset)};
  margin:0;
  border:0;
  min-height:${units(CONVERSATION_BOX.height)};
  border-radius:0;
  overflow:visible;
  text-align:left;
  cursor:pointer;
  pointer-events:auto;
  touch-action:manipulation
}

.ada-conversation[data-refusal]{
  box-shadow:0 0 0 ${units(REFUSAL_BORDER.band)} ${COLOURS.refusalRed},
    0 0 0 ${units(REFUSAL_BORDER.band + REFUSAL_BORDER.fringe)} ${panel.ink};
  z-index:${REFUSAL_LAYER}
}

@media (forced-colors:active){
  .ada-conversation[data-refusal]{
    outline:${units(REFUSAL_BORDER.band + REFUSAL_BORDER.fringe)} solid CanvasText
  }
}

${noEntryGlyphStyle(tab.height - 2 * tab.edge, REFUSAL_NAME)}
${REFUSAL_NAME}::before{
  margin-inline-start:${units(SPACING.markGap)}
}

.ada-conversation[data-emergency]{
  z-index:${EMERGENCY_RETURN.layers.dialogue}
}

.ada-conversation-quest-icon,
.ada-conversation-reward img{
  width:1em;
  height:1em;
  object-fit:contain
}

.ada-conversation-quest-icon{
  vertical-align:-0.15em;
  margin-inline-end:${units(SPACING.rowGap)};
  box-sizing:border-box;
  border-radius:50%;
  padding:${units(FRAME_LINE)};
  background:${TEXT_TOKENS.label}
}

.ada-conversation-reward{
  display:flex;
  align-items:center;
  gap:${units(SPACING.rowGap)};
  font:${font(text)}
}

.ada-conversation-reward[hidden]{
  display:none
}

.ada-conversation[hidden]{
  display:none
}

.ada-conversation[data-side="right"]{
  flex-direction:row-reverse
}

.ada-conversation[data-side="left"]:not([data-transmission]){
  padding-left:0
}
.ada-conversation[data-side="right"]:not([data-transmission]){
  padding-right:0
}

.ada-conversation-frame{
  flex:none;
  box-sizing:border-box;
  width:${units(portrait.frame)};
  height:${units(portrait.frame)};
  display:flex;
  align-items:center;
  justify-content:center;
  border:${units(portrait.edge)} solid ${panel.ink};
  background:${portrait.face}
}

.ada-conversation[data-transmission] .ada-conversation-frame{
  display:none
}

.ada-conversation-portrait{
  width:${units(portrait.art)};
  height:${units(portrait.art)};
  image-rendering:pixelated
}
${PORTRAIT_RULES}

/* Vertically centre the speech independently of the portrait's frame height. */
.ada-conversation-text{
  flex:1;
  min-width:0;
  align-self:stretch;
  display:flex;
  flex-direction:column;
  justify-content:center;
  padding-block:${units(textInset - padding)}
}

.ada-conversation-line{
  margin:0;
  font:${font(text)};
  white-space:normal;
  overflow-wrap:break-word
}

/* The tab overhangs the panel's top at its left end, just past Ada's left portrait frame or
   aligned with the first text column; a press on it is a press on the box. */
.ada-conversation-name{
  position:absolute;
  top:${units(-tab.overhang)};
  left:${units(textInset)};
  box-sizing:border-box;
  height:${units(tab.height)};
  padding:0 ${units(tab.labelInset - tab.edge)};
  border:${units(tab.edge)} solid ${panel.ink};
  border-radius:${units(tab.radius)};
  font:${font(label)};
  line-height:${units(tab.height - 2 * tab.edge)};
  white-space:nowrap;
  color:${panel.ink}
}

.ada-conversation[data-side="left"]:not([data-transmission]) .ada-conversation-name{
  left:${units(portrait.frame + textInset)}
}

${TAB_RULES}
${PLACE_TAG_STYLE}
.ada-conversation[data-achievement]{
  box-shadow:inset 0 0 0 ${units(FRAME_LINE)} ${UNLISTED_COLOURS.achievementAccent};
  background:${UNLISTED_COLOURS.achievementPanel}d9;
  color:${UNLISTED_COLOURS.achievementText}
}

.ada-conversation[data-achievement] .ada-conversation-name{
  background:${UNLISTED_COLOURS.achievementAccent}
}

.ada-conversation[data-achievement] .ada-conversation-name::before{
  content:"";
  display:inline-block;
  width:1em;
  height:1em;
  margin-inline-end:${units(SPACING.markGap)};
  vertical-align:-0.12em;
  background:currentColor;
  mask:${ACHIEVEMENT_TROPHY_MASK}
}
${INTERACTION_STYLE}
`;

export interface ConversationBox {
  dispose(): void;
  /** Shows line, or hides the box for null; call it every frame so a speaking loop runs. */
  render(line: ConversationLineView | null, desktop: boolean, reducedMotion: boolean): void;
}

/** A tap on the box (its name tab included) calls onDismiss, which ends the whole conversation. */
export function createConversationBox(onDismiss: () => void): ConversationBox {
  const host = document.getElementById(VIEW_HOST_ID);
  if (!host) {
    throw new Error("The conversation box needs the view host");
  }
  let disposed = false;
  let lineKey: string | null = null;
  // Each showing of a line is its own action, so a press on one line never dismisses the next,
  // nor the same line shown again after it hid.
  let generation = {};
  const kit = adaActions(host).button({
    appearance: { layout: "caller" },
    content: { kind: "text", label: "Conversation" },
    getAction: (button) =>
      !disposed && lineKey !== null && button.isConnected && !button.closest("[hidden], [inert]")
        ? { activate: onDismiss, identity: generation }
        : null,
    getState: (button) => ({
      availability: button.hidden
        ? { kind: "omitted" }
        : button.disabled
          ? { kind: "disabled" }
          : { kind: "available" },
    }),
    pressFeedback: "manual",
  });
  const root = kit.element;
  // The notice supplies its own face; the Kit's classes stay for its focus ring.
  root.classList.add("ada-conversation");
  root.dataset.action = "conversation";
  root.hidden = true;
  root.setAttribute("aria-live", "polite");
  const frame = document.createElement("span");
  frame.className = "ada-conversation-frame";
  frame.setAttribute("aria-hidden", "true");
  const face = document.createElement("span");
  face.className = "ada-conversation-portrait";
  frame.append(face);
  const column = document.createElement("span");
  column.className = "ada-conversation-text";
  const words = document.createElement("span");
  words.className = "ada-conversation-line";
  const reward = document.createElement("span");
  reward.className = "ada-conversation-reward";
  reward.hidden = true;
  column.append(words, reward);
  const name = document.createElement("span");
  name.className = "ada-conversation-name";
  // The line and speaker provide the accessible name through the button's contents.
  root.replaceChildren(frame, column, name);
  // Kit activates in capture and stops a click it refuses. Keep an accepted native click out of
  // flight input.
  const stopClick = (event: Event) => event.stopPropagation();
  root.addEventListener("click", stopClick);
  const releaseTouch = ownDismissTouch(root);
  const release = () => {
    kit.dispose();
    root.removeEventListener("click", stopClick);
    releaseTouch();
  };
  try {
    host.append(root);
  } catch (error) {
    release();
    root.remove();
    throw error;
  }
  let shown = "";
  let shownFrame = -1;
  let keeperFrame: number | undefined;
  return {
    dispose: () => {
      disposed = true;
      selectPortraitCrop(face, undefined);
      release();
      root.remove();
    },
    render(line, desktop, reducedMotion) {
      if (disposed) {
        return;
      }
      const nextLine = line?.key ?? null;
      if (nextLine !== lineKey) {
        lineKey = nextLine;
        generation = {};
      }
      const key = line
        ? `${line.key}:${desktop}:${line.name}:${line.achievement === true}:${line.place?.place.identified}`
        : "";
      if (key !== shown) {
        shown = key;
        root.hidden = line === null;
        root.toggleAttribute("data-achievement", line?.achievement === true);
        root.toggleAttribute("data-emergency", line?.key === EMERGENCY_RETURN.key);
        root.toggleAttribute("data-refusal", line?.refusal === true);
        if (line?.quest) {
          root.dataset.quest = line.quest.category;
        } else {
          delete root.dataset.quest;
        }
        const earned = line?.quest?.reward;
        reward.hidden = earned === undefined;
        reward.replaceChildren();
        if (line) {
          root.dataset.side = line.side;
          root.dataset.speaker = line.speaker;
          root.toggleAttribute("data-named", line.named);
          root.toggleAttribute("data-transmission", isCapitalCaptain(line.speaker));
          face.dataset.speaker = line.speaker;
          const keeper = line.portrait ? castPortrait(line.portrait, true) : undefined;
          keeperFrame = line.portrait ? castFrames(line.portrait).neutral : undefined;
          face.style.background = keeper
            ? portraitBackground(keeper, portrait.art, keeperFrame)
            : "";
          selectPortraitCrop(face, keeper ?? CAST_COMPACT[line.speaker]);
          name.textContent = line.name;
          if (line.place) {
            name.append(placeTag(line.place));
          }
          // Keyboard wording is words alone; touch wording follows each named control with its icon.
          const wording = conversationWording(line, desktop);
          const inline = matchingDialogueText(wording, line.inlineText);
          const labelsOnly = desktop && !wording.includes("{useIcon}");
          if (typeof inline !== "string") {
            setDialogueText(words, inline, (text) =>
              labelsOnly
                ? [controlHelpText(CONTROL_WORDS, text, true)]
                : createControlHelp(document, CONTROL_WORDS, text, true),
            );
          } else if (labelsOnly) {
            words.textContent = controlHelpText(CONTROL_WORDS, wording, true);
          } else {
            words.replaceChildren(...createControlHelp(document, CONTROL_WORDS, wording, true));
          }
          const questIcon = line.quest?.icon;
          if (questIcon) {
            const icon = document.createElement("img");
            icon.className = "ada-conversation-quest-icon";
            icon.alt = "";
            icon.src = questIcon;
            words.prepend(icon);
          }
          if (earned) {
            const icon = document.createElement("img");
            icon.alt = "";
            icon.src = earned.icon;
            const amount = document.createElement("span");
            amount.textContent = earned.label;
            reward.append(icon, amount);
          }
        } else {
          selectPortraitCrop(face, undefined);
        }
        shownFrame = -1;
      }
      let opacity = line?.opacity === undefined || line.opacity === 1 ? "" : String(line.opacity);
      if (line?.discoveryFadeEnd !== undefined) {
        const fade = (reducedMotion ? NOTICE_TIMING.reducedFadeMs : NOTICE_TIMING.fadeMs) / 1000;
        const remaining = line.discoveryFadeEnd - line.elapsed;
        opacity = String(clamp01(remaining / fade));
      }
      if (root.style.opacity !== opacity) {
        root.style.opacity = opacity;
      }
      const frame = line ? (keeperFrame ?? portraitFrame(reducedMotion, line)) : -1;
      if (frame !== shownFrame) {
        shownFrame = frame;
        face.dataset.frame = String(frame);
        face.style.backgroundPositionX = frame > 0 ? units(-frame * portrait.art) : "0px";
      }
    },
  };
}

/**
 * The page's heading: an activity's Talk offer names the activity, the Repeatable mark after it
 * (gameplay/quests.md "Repeatable activities"); every other page has none.
 */
function showActivityHeading(name: string | null, title: HTMLElement): void {
  title.replaceChildren();
  title.hidden = name === null;
  title.classList.toggle("ada-activity-heading", name !== null);
  if (name !== null) {
    const text = title.ownerDocument.createElement("span");
    text.textContent = name;
    title.append(text, createRepeatableMark(title.ownerDocument, CONTENT.labels.repeatable));
  }
}

/** A Use dialogue in the established story panel. The caller owns pausing and every outcome. */
export function createInteractionCard(
  parent: HTMLElement,
  options: {
    choose(id: string): void;
    close(): void;
    /** The label that leaves a finished story conversation, else Done. */
    nextStep?(): string | undefined;
    /** Plays a line's own sound as its page opens. */
    playLine?(sound: LineSound): void;
    /** Keeps the ids of the topics read in a conversation. */
    readTopics?(context: string, topics: readonly string[]): void;
    reducedMotion(): boolean;
    skip(): void;
    /** Keeps the page a story call shows. */
    turnCallPage?(page: number): void;
  },
) {
  const actionRoot = adaActions(parent);
  const modal = document.createElement("div");
  modal.className = "ada-modal ada-interaction-modal";
  modal.hidden = true;
  let disposed = false;
  const state = new InteractionConversation();
  let context: InteractionContext;
  // A story call opens by itself, so a press meant for flight must not turn its first page.
  let pressable = () => true;
  const guardPresses = () => {
    const released = heldInputReleased(parent.ownerDocument);
    const openedAt = performance.now();
    pressable = () => {
      if (performance.now() - openedAt < STORY_CALLS.guardSeconds * 1000 || !released()) {
        return false;
      }
      pressable = () => true;
      return true;
    };
  };
  const skipAction = actionRoot.button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: CONTENT.labels.skip },
    getAction: () =>
      !disposed && state.canSkip && pressable()
        ? {
            activate: () => {
              if (!state.canSkip) {
                return;
              }
              state.skip(options.skip);
              draw();
            },
          }
        : null,
    getState: (button) => ({
      availability: button.disabled ? { kind: "disabled" } : { kind: "available" },
    }),
  });
  const skip = skipAction.element;
  skip.classList.add("ada-compact", "ada-story-skip");
  skip.dataset.action = "dialogue-skip";
  skip.hidden = true;
  const closeAction = createStandardCloseAction(
    parent,
    "conversation-close",
    CONTENT.labels.close,
    {
      current: (button) => !disposed && button.isConnected,
      run: () => close(),
    },
  );
  let paging: DialoguePaging;
  try {
    paging = createDialoguePaging({ appearance: ADA_TEXT_BUTTON, next: "primary" }, parent);
  } catch (error) {
    skipAction.dispose();
    closeAction.dispose();
    throw error;
  }
  let card: ReturnType<typeof createDialoguePanel>;
  try {
    card = createDialoguePanel({
      close: closeAction.element,
      paging,
      skip,
      title: "",
    });
  } catch (error) {
    skipAction.dispose();
    closeAction.dispose();
    paging.dispose();
    throw error;
  }
  card.card.dataset.dialog = "conversation";
  modal.append(card.frame);
  let actions: { dispose(): void }[] = [];
  let leaveView: (() => void) | undefined;
  let returnFocus: HTMLElement | null = null;
  let signature = "";
  let presentation: DialogueState["presentation"];
  let checkedAttached = false;
  /** The page the live story call holds. */
  let keptPage: number | undefined;
  /** The line whose own sound has played, until the card closes. */
  let shownLine: InteractionConversation["line"] = null;
  const hide = (waiting = false) => {
    writeHidden(true, modal);
    leaveView?.();
    leaveView = undefined;
    returnFocus = null;
    if (!waiting) {
      shownLine = null;
      state.hide();
    }
    signature = "";
  };
  const disposePageActions = () => {
    for (const action of actions) {
      action.dispose();
    }
    actions = [];
  };
  const rejectPage = () => {
    hide();
    disposePageActions();
    card.setChoices([]);
    paging.show({});
  };
  // Focus starts on a finished list's Done, else the first choice, else Next, else Previous.
  const defaultFocus = (): HTMLButtonElement | null =>
    (state.canFinish && !paging.next.hidden ? paging.next : null) ??
    card.choices.querySelector<HTMLButtonElement>("button") ??
    [paging.next, paging.previous].find((button) => !button.hidden) ??
    null;
  const draw = (reveal = false): void => {
    state.commitEnd(() => options.choose("continue"));
    const read = state.takeReadTopics();
    if (read) {
      options.readTopics?.(read.context, read.topics);
    }
    const { callPage } = state;
    if (callPage !== undefined && callPage !== keptPage) {
      keptPage = callPage;
      options.turnCallPage?.(callPage);
    }
    const nextActions: typeof actions = [];
    const choices: HTMLButtonElement[] = [];
    // The page's Previous and Next, on the panel's stable buttons.
    const navigation: { next?: DialoguePageAction; previous?: DialoguePageAction } = {};
    const page = (label: string, callback: () => void): DialoguePageAction => ({
      activate: () => {
        callback();
        draw();
      },
      current: (element) => !disposed && element.isConnected && pressable(),
      label,
    });
    // Refused outcomes keep the current page and the original button while the cue plays.
    const add = (
      label: string,
      callback: (() => void) | null,
      primary = false,
      status?: "completed" | "quest",
      route = false,
    ) => {
      let stopRefusal: (() => void) | undefined;
      const run = () => {
        if (!callback) {
          if (
            !button.hasAttribute(REFUSAL_ATTRIBUTES.red) &&
            !button.hasAttribute(REFUSAL_ATTRIBUTES.shake)
          ) {
            stopRefusal = refuse(button, options.reducedMotion());
          }
          return;
        }
        callback();
        draw();
      };
      const action = actionRoot.button({
        appearance: ADA_TEXT_BUTTON,
        content: { kind: "text", label },
        getAction: (element) =>
          !disposed && element.isConnected && pressable() ? { activate: run } : null,
        getState: (element) => ({
          availability: element.disabled ? { kind: "disabled" } : { kind: "available" },
        }),
      });
      const { element: button } = action;
      button.classList.add("ada-story-button");
      setButtonRole(primary ? "primary" : "secondary", button);
      if (route) {
        showStoryRoute(button);
      }
      button.hidden = true;
      if (status) {
        showDialogueChoiceStatus(button, label, status);
      }
      nextActions.push({
        dispose() {
          action.dispose();
          stopRefusal?.();
        },
      });
      actionRoot.assertBound(button);
      choices.push(button);
    };
    try {
      if (state.hasPrevious) {
        navigation.previous = page(CONTENT.labels.previous, () => state.previous());
      }
      for (const topic of state.topics) {
        add(
          topic.label,
          state.topicAction(topic.id),
          false,
          state.completedTopic(topic.id) ? "completed" : undefined,
        );
      }
      if (state.topicExitLabel) {
        const completed = state.completedTopicExit;
        add(
          state.topicExitLabel,
          state.topicExitAction(),
          !completed,
          completed ? "completed" : undefined,
          state.routeTopicExit,
        );
        if (state.canFinish) {
          navigation.next = {
            activate: () => close(),
            current: (element) => !disposed && element.isConnected,
            label:
              (state.category === "story" ? options.nextStep?.() : undefined) ??
              CONTENT.labels.done,
            leaves: true,
            route: state.category === "story",
          };
        }
      } else if (state.nextAction === "page") {
        navigation.next = {
          ...page(CONTENT.labels[state.forwardLabel!], () => state.advance()),
          route: state.routeForward,
        };
      } else if (state.nextAction === "continue") {
        navigation.next = {
          ...page(CONTENT.labels[state.forwardLabel!], () =>
            state.choose("continue", () => options.choose("continue")),
          ),
          leaves: state.forwardLabel === "done",
          route: state.routeForward,
        };
      } else if (state.callAction) {
        const { id, label } = state.callAction;
        navigation.next = {
          ...page(label, () => state.choose(id, () => options.choose(id))),
          route: state.routeForward,
        };
      } else {
        for (const choice of state.choices) {
          add(
            choice.label,
            choice.refused || !state.canReplayChoice(choice.id)
              ? null
              : () => state.choose(choice.id, () => options.choose(choice.id)),
            state.choices.length === 1,
            !choice.refused && state.questChoice(choice.id, context) ? "quest" : undefined,
            state.routeChoice(choice.id),
          );
        }
      }
      // A touch release can redraw the row before its native click finds a different button.
      invalidatePressScope(parent);
      disposePageActions();
      card.setChoices(choices);
      paging.show(navigation);
      if (modal.isConnected) {
        for (const button of [...choices, paging.previous, paging.next]) {
          actionRoot.assertBound(button);
        }
      } else {
        checkedAttached = false;
      }
    } catch (error) {
      for (const action of nextActions) {
        action.dispose();
      }
      rejectPage();
      throw error;
    }
    actions = nextActions;
    for (const button of choices) {
      button.hidden = false;
    }
    card.card.toggleAttribute("data-topic-page", state.topicExitLabel !== undefined);
    card.card.toggleAttribute("data-choice-page", state.atChoice || state.topics.length > 0);
    const line = state.line;
    card.showLine(
      presentation?.speaker ?? line?.speaker,
      matchingDialogueText(line?.text ?? "", line?.inlineText),
      state.category,
      line?.mood,
    );
    if (line !== shownLine) {
      shownLine = line;
      if (line?.sound) {
        options.playLine?.(line.sound);
      }
    }
    skip.hidden = !state.canSkip;
    closeAction.element.hidden = state.isCall;
    if (reveal) {
      modal.hidden = false;
    }
    card.fit();
    const target = defaultFocus();
    if (target) {
      focusDefault(target);
    }
  };
  const close = (): void => {
    options.close();
    draw();
  };
  // A story call has no way out but its last page, so Back turns to the page before.
  const back = (): void => {
    if (!state.isCall) {
      close();
    } else if (state.hasPrevious && pressable()) {
      state.previous();
      draw();
    }
  };
  try {
    actionRoot.assertBound(modal);
    parent.append(modal);
    if (modal.isConnected) {
      actionRoot.assertBound(modal);
      checkedAttached = true;
    }
  } catch (error) {
    skipAction.dispose();
    closeAction.dispose();
    paging.dispose();
    card.dispose();
    modal.remove();
    throw error;
  }
  const layer = createModalLayer(modal);
  return {
    back,
    dispose() {
      disposed = true;
      skipAction.dispose();
      closeAction.dispose();
      paging.dispose();
      disposePageActions();
      returnFocus = null;
      layer.dispose();
      leaveView = undefined;
      card.dispose();
      modal.remove();
    },
    isOpen: () => !modal.hidden,
    /** `waiting` hides the card under a story scene its conversation opened, and keeps its pages. */
    show(
      nextContext: InteractionContext,
      panel: DialogueState | null,
      continues = false,
      waiting = false,
    ) {
      if (disposed) {
        return;
      }
      state.setDocked(typeof nextContext === "number" ? undefined : nextContext.docked);
      if (panel && !leaveView) {
        returnFocus =
          document.activeElement instanceof (document.defaultView?.HTMLElement ?? HTMLElement)
            ? document.activeElement
            : null;
      }
      if (!panel) {
        hide(waiting);
        return;
      }
      if (!checkedAttached && modal.isConnected) {
        try {
          actionRoot.assertBound(modal);
          checkedAttached = true;
        } catch (error) {
          rejectPage();
          throw error;
        }
      }
      context = nextContext;
      presentation = panel.presentation;
      if (!state.shows(panel)) {
        state.show(
          interactionCopy(context, panel),
          panel,
          continues,
          conversationRead(context, panel.context),
        );
      }
      const next = JSON.stringify({ ...panel, page: undefined });
      if (signature !== next) {
        signature = next;
        keptPage = panel.page;
        if (state.isCall) {
          guardPresses();
        }
        showActivityHeading(
          activityOfferName(typeof context === "number" ? context : context.galaxy, panel.context),
          card.title,
        );
        card.frame.setAttribute("aria-label", state.party);
        draw(true);
      } else {
        modal.hidden = false;
      }
      if (!card.frame.isConnected) {
        return;
      }
      leaveView ??= layer.open(
        {
          backdrop: modal,
          besidePlay: true,
          close: back,
          focus: defaultFocus() ?? closeAction.element,
          foreground: { skip: () => actionRoot.resolveForeground(skip) },
          isolation: "dialog",
          restore: () => returnFocus,
        },
        card.frame,
      );
    },
  };
}
